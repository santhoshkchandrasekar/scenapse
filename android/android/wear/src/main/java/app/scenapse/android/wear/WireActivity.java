package app.scenapse.android.wear;

import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/** One screen: WIRE up / End, the last pulse, and a note when the phone is out of reach. */
public class WireActivity extends Activity {

    private static final int VELVET = 0xFF7A1422, PEACH = 0xFFFFB08E, BLUSH = 0xFFF3E3E0, HOUSE = 0xFF120809;
    private Button btn;
    private TextView line, note, ver;
    private final Handler ui = new Handler(Looper.getMainLooper());

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(HOUSE);
        root.setPadding(24, 24, 24, 24);

        line = new TextView(this);
        line.setTextColor(BLUSH);
        line.setTextSize(14);
        line.setGravity(Gravity.CENTER);

        btn = new Button(this);
        btn.setAllCaps(false);
        btn.setTextColor(BLUSH);
        btn.setTextSize(16);
        btn.setTypeface(Typeface.DEFAULT_BOLD);
        GradientDrawable bg = new GradientDrawable();
        bg.setCornerRadius(999);
        bg.setColor(VELVET);
        btn.setBackground(bg);
        btn.setOnClickListener(v -> toggle());

        note = new TextView(this);
        note.setTextColor(Color.argb(150, 243, 227, 224));
        note.setTextSize(11);
        note.setGravity(Gravity.CENTER);

        root.addView(line);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 120);
        lp.topMargin = 12; lp.bottomMargin = 8;
        root.addView(btn, lp);
        root.addView(note);

        // the version, small, only while idle (docs/VERSIONS.md): the same name CI gives the phone app
        ver = new TextView(this);
        ver.setTextColor(Color.argb(110, 243, 227, 224));
        ver.setTextSize(9);
        ver.setGravity(Gravity.CENTER);
        try { ver.setText("v" + getPackageManager().getPackageInfo(getPackageName(), 0).versionName); } catch (Exception e) { ver.setText(""); }
        LinearLayout.LayoutParams vp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        vp.topMargin = 6;
        root.addView(ver, vp);
        setContentView(root);

        if (getIntent().getBooleanExtra("autostart", false) && !WatchRecorder.on) toggle();
        paint();
    }

    private String[] perms() {
        return Build.VERSION.SDK_INT >= 36
            ? new String[] { "android.permission.health.READ_HEART_RATE", Manifest.permission.POST_NOTIFICATIONS }
            : new String[] { Manifest.permission.BODY_SENSORS, Manifest.permission.POST_NOTIFICATIONS };
    }

    private boolean granted() {
        if (!WatchRecorder.pulseOk(this)) return true;   // pulse declined on the phone: no body-sensor permission is asked
        String p = perms()[0];
        return checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED;
    }

    private void toggle() {
        if (WatchRecorder.on) { WatchRecorder.stop(this); ui.postDelayed(this::paint, 400); return; }
        if (!granted()) { requestPermissions(perms(), 1); return; }
        WatchRecorder.start(this);
        ui.postDelayed(this::paint, 400);
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] p, int[] r) {
        if (granted()) { WatchRecorder.start(this); }
        else note.setText("Pulse needs the sensor permission.");
        paint();
    }

    private final Runnable loop = new Runnable() { @Override public void run() { paint(); ui.postDelayed(this, 2000); } };

    private void paint() {
        boolean on = WatchRecorder.on;
        btn.setText(on ? "End" : "WIRE up");
        if (ver != null) ver.setVisibility(on ? android.view.View.GONE : android.view.View.VISIBLE);
        line.setTextColor(on ? PEACH : BLUSH);
        line.setText(on ? ("WIREd · " + (WatchRecorder.lastBpm > 0 ? WatchRecorder.lastBpm + " bpm" : "finding pulse")) : "Scenapse");
        if (!WatchRecorder.lastNote.isEmpty()) note.setText(WatchRecorder.lastNote);
        else if (!on) note.setText("Starts with your phone");
        else note.setText("");
    }

    @Override protected void onResume() { super.onResume(); ui.post(loop); }
    @Override protected void onPause() { super.onPause(); ui.removeCallbacks(loop); }
}
