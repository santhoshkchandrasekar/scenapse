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
        new Thread(() -> live().check(), "live-update").start(); // a newer bundle starts on the next launch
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
        applyTextZoom(); // the font size setting can change while the app is in the background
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
