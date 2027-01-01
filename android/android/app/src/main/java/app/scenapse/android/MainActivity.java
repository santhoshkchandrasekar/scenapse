package app.scenapse.android;

import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.os.Bundle;
import android.webkit.WebSettings;
import java.io.File;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    /** Largest text size the layouts are checked at (the phone's "Font size" setting, as a percent). */
    static final int MAX_TEXT_ZOOM = 125;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(WireRecorderPlugin.class); // local plugins, registered before super.onCreate
        registerPlugin(WireSpeechPlugin.class);
        takeLink(getIntent());
        File liveDir = live().activeDir(); // newer screens pulled from the host, or null for the built-in ones
        super.onCreate(savedInstanceState);
        useScreens(liveDir);
        EdgeToEdge.enable(this);
        // Phones stay upright: a 360 dp tall landscape screen cannot hold the cassette and its WIRE keys.
        // Tablets and foldables (600 dp and wider) turn freely.
        if (getResources().getConfiguration().smallestScreenWidthDp < 600)
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
        applyTextZoom();
        listenForBack();
    }

    // ---------- the phone's Back button (docs/decisions/APP.md, APP-26) ----------
    /**
     * The screens decide first. window.ScenapseBack (web/shared/tabs.js) closes what is open, or goes to the Room,
     * and answers true. On the Room with nothing open, or on a screen that does not answer (the Cassette page, the
     * welcome screen), the app leaves as it always did.
     */
    private void listenForBack() {
        getOnBackPressedDispatcher().addCallback(this, new androidx.activity.OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() {
                android.webkit.WebView w = bridge == null ? null : bridge.getWebView();
                if (w == null) { leave(); return; }
                w.evaluateJavascript(
                        "(function(){try{return !!(window.ScenapseBack&&window.ScenapseBack())}catch(e){return false}})()",
                        answer -> { if (!"true".equals(answer)) leave(); });
            }
            private void leave() {
                setEnabled(false);
                getOnBackPressedDispatcher().onBackPressed();
                setEnabled(true);
            }
        });
    }

    // ---------- live web updates (LiveUpdate.java, docs/UPDATES.md) ----------
    private LiveUpdate live;

    private LiveUpdate live() {
        if (live == null) {
            long bundled = 0;
            try (java.io.InputStream in = getAssets().open("public/bundle-version.txt")) {
                byte[] b = new byte[32]; int n = in.read(b);
                bundled = Long.parseLong(new String(b, 0, Math.max(n, 0)).trim());
            } catch (Exception ignored) { }
            String host = getString(R.string.scenapse_host).trim();
            live = new LiveUpdate(new File(getFilesDir(), "live-web"),
                    host.isEmpty() ? "" : "https://" + host + "/app-bundle/android", LiveUpdate.NATIVE_LEVEL, bundled);
        }
        return live;
    }

    private void useScreens(File liveDir) {
        if (bridge == null) return;
        try {
            String now = bridge.getServerBasePath();
            if (liveDir != null) {
                if (!liveDir.getPath().equals(now)) bridge.setServerBasePath(liveDir.getPath());
                bridge.addWebViewListener(new com.getcapacitor.WebViewListener() {
                    @Override public void onPageLoaded(android.webkit.WebView v) { live().markGood(); }
                });
            } else if (now != null && now.contains("live-web")) {
                bridge.setServerAssetPath("public"); // a dropped or outdated live copy: back to the built-in screens
            }
        } catch (Exception ignored) { }
        checkLive();
    }

    // ---------- newer screens without waiting for a cold start (Dec 10) ----------
    // Android keeps the app's process for hours, so "the next launch" can be days away: a fresh install kept
    // showing the screens it shipped with. A staged bundle is now switched in at once when that is harmless:
    // within the first 90 s after the app starts (the viewer is on the welcome or Room screen), or when the app
    // comes back after 2 minutes or more away. Never while a Watch is recording. The check itself runs again on
    // return when the last one is 30 minutes old.
    private final long startedAt = android.os.SystemClock.elapsedRealtime();
    private volatile long lastCheck, pausedAt;
    private volatile boolean staged;

    private void checkLive() {
        lastCheck = android.os.SystemClock.elapsedRealtime();
        new Thread(() -> {
            if (!live().check()) return;
            staged = true;
            if (android.os.SystemClock.elapsedRealtime() - startedAt < 90_000) runOnUiThread(this::applyStaged);
        }, "live-update").start();
    }

    private void applyStaged() {
        if (!staged || bridge == null || RecorderService.status.on) return;
        staged = false;
        File d = live().activeDir();
        if (d == null) return;
        try {
            if (d.getPath().equals(bridge.getServerBasePath())) return;
            bridge.setServerBasePath(d.getPath()); // loads the start page from the new folder
            bridge.addWebViewListener(new com.getcapacitor.WebViewListener() {
                @Override public void onPageLoaded(android.webkit.WebView v) { live().markGood(); }
            });
        } catch (Exception ignored) { }
    }

    /** Scenapse is on the screen right now: a push wake then posts nothing, the page shows what is new (Push.java). */
    static volatile boolean inFront;

    @Override
    public void onPause() {
        super.onPause();
        inFront = false;
        pausedAt = android.os.SystemClock.elapsedRealtime();
    }

    /** scenapse://join/CODE from the QR page (or any scenapse:// link): the page picks it up. */
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        takeLink(intent);
    }

    private static void takeLink(Intent i) {
        if (i != null && Intent.ACTION_VIEW.equals(i.getAction()) && i.getData() != null) Plugins.link(i.getData().toString());
    }

    @Override
    public void onResume() {
        super.onResume();
        inFront = true;
        applyTextZoom(); // the font size setting can change while the app is in the background
        long t = android.os.SystemClock.elapsedRealtime();
        if (pausedAt > 0 && t - pausedAt >= 120_000) applyStaged();
        if (lastCheck > 0 && t - lastCheck >= 30 * 60_000) checkLive();
    }

    /**
     * WebView scales text with the system font size. Follow it (accessibility), but stop at the size
     * every screen was checked at, so larger settings cannot push words out of their boxes.
     */
    private void applyTextZoom() {
        if (bridge == null || bridge.getWebView() == null) return;
        float scale = getResources().getConfiguration().fontScale;
        int zoom = Math.round(Math.max(1f, Math.min(scale * 100f, MAX_TEXT_ZOOM)));
        WebSettings s = bridge.getWebView().getSettings();
        s.setTextZoom(zoom);
        s.setSupportZoom(false);
    }
}
