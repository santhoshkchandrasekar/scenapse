package app.scenapse.android;

import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothGatt;
import android.bluetooth.BluetoothGattCallback;
import android.bluetooth.BluetoothGattCharacteristic;
import android.bluetooth.BluetoothGattDescriptor;
import android.bluetooth.BluetoothGattService;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothProfile;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.PowerManager;
import android.os.SystemClock;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.FileWriter;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.json.JSONObject;

/**
 * The pocket recorder. A foreground service so the sensors keep reporting with the screen off and
 * the phone in a pocket, which a browser page cannot do.
 *
 * Streams (each becomes its own CSV chunk every 30 s, uploaded to POST /api/recordings):
 *   phone   : accelerometer 100 Hz + linear acceleration + gyroscope (same columns as the web recorder)
 *   watch   : heart rate from a Bluetooth heart-rate sensor (chest strap, or a watch that broadcasts
 *             heart rate), with beat-to-beat intervals when the sensor sends them
 *   watch   : pulse + wrist motion from the Scenapse Wear OS app (arrives through WearBridge)
 *   earbuds : head movement, only if the earbuds expose an Android head-tracker sensor (Android 13+)
 * Chunks are saved on the phone first and retried, so a dropped connection loses nothing.
 * It pings the backend and stops 15 s after the laptop ends the Watch.
 */
public class RecorderService extends Service implements SensorEventListener {

    public static final String ACTION_START = "app.scenapse.android.START";
    public static final String ACTION_STOP = "app.scenapse.android.STOP";
    public static final String EXTRA_SERVER = "server";
    public static final String EXTRA_TOKEN = "token";
    public static final String EXTRA_WATCH = "watchId";

    static final String PREFS = "scenapse-recorder";
    static final String PREF_HR_ADDR = "hrAddress";
    static final String PREF_HR_NAME = "hrName";

    private static final String CHANNEL = "wire";
    private static final int NOTE_ID = 7;
    private static final int SAMPLE_US = 10_000; // 100 Hz asked for; the pulse method needs the 7 to 13 Hz band
    private static final long FLUSH_MS = 30_000;
    private static final long PING_MS = 10_000;
    // After the laptop closes the Watch, keep recording: the viewer may resume after the credits,
    // or the laptop may have said "ended" early. Stop only once the phone has been set down
    // (dead still, no pocket micro-motion) for SET_DOWN_MS after at least END_MIN_MS, or after END_MAX_MS.
    private static final long END_MIN_MS = 5 * 60_000;
    private static final long SET_DOWN_MS = 2 * 60_000;
    private static final long END_MAX_MS = 20 * 60_000;

    static final UUID HR_SERVICE = UUID.fromString("0000180d-0000-1000-8000-00805f9b34fb");
    static final UUID HR_MEASUREMENT = UUID.fromString("00002a37-0000-1000-8000-00805f9b34fb");
    static final UUID CCCD = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb");

    /** Read by the plugin for status(); written on the worker thread. */
    static volatile Status status = new Status();

    static final class Status {
        boolean on;
        String take = "";
        long startedMs;
        long rows;
        int sent;
        int pending;
        String lastError = "";
        boolean watchOpen;
        boolean wirePaused;      // the viewer paused WIREing on the laptop (film plays on; server drops that span)
        String watchTitle = "";
        boolean screenOffSeen;
        // extra body sources
        String hrName = "";      // Bluetooth heart-rate sensor, if one is set
        String hrState = "off";  // off | connecting | on | lost
        int hrBpm;
        long hrRows;
        boolean headOn;          // earbud head tracker found and recording
        long headRows;
        long wristRows;          // rows that arrived from the Wear OS app
        int watchBpm;            // last pulse the Wear OS app reported
        // the double tap that starts the Watch
        boolean knockWaiting;    // listening for the double tap now
        boolean armed;           // this viewer is ready (double tap or Start now)
        int knockHits;
        String knockPeaks = "";  // the last spikes, newest last, for tuning on the phone
    }

    /** One CSV stream. */
    static final class Stream {
        final String source, suffix, header;
        StringBuilder buf = new StringBuilder(1 << 18);
        long start = -1, end = -1;
        int rows, idx;
        Stream(String source, String suffix, String header) { this.source = source; this.suffix = suffix; this.header = header; }
        void row(long ms, String rest) {
            if (start < 0) start = ms;
            end = ms;
            buf.append(ms).append(',').append(rest).append('\n');
            rows++;
        }
    }

    static final String MOTION_HEADER = "epoch_ms,ax,ay,az,gx,gy,gz,rot_alpha,rot_beta,rot_gamma\n";
    static final String HR_HEADER = "epoch_ms,hr_bpm,rr_ms,sensor_contact\n";
    static final String HEAD_HEADER = "epoch_ms,rot_x,rot_y,rot_z,vel_x,vel_y,vel_z,discontinuity\n";

    private static volatile RecorderService self; // lets WearBridge hand in watch chunks

    private SensorManager sm;
    private PowerManager.WakeLock lock;
    private HandlerThread thread;
    private Handler h;

    private String server = "";
    private String token = "";
    private long fixedWatchId = -1;
    private long liveWatchId = -1;
    private boolean sawWatch;
    private boolean ending;
    private long closedAt;               // when the Watch was first seen closed (0 = open)
    private double gAvg;
    private volatile long lastMoveMs = System.currentTimeMillis(); // last sample with body micro-motion

    private final Stream motion = new Stream("phone", "", MOTION_HEADER);
    private final Stream hr = new Stream("watch", "-hr", HR_HEADER);
    private final Stream head = new Stream("earbuds", "-head", HEAD_HEADER);
    private final List<Stream> streams = Arrays.asList(motion, hr, head);

    private final float[] lin = new float[3];
    private final float[] gyr = new float[3];
    private boolean hasLin, hasGyr;
    private long bootToEpoch;

    // ---------- the double tap ----------
    static volatile long knockUntil;          // listen until this wall time (0 = not listening)
    static volatile long knockWatchId = -1;
    private Knock knock;
    private Sensor prox;
    private final java.util.ArrayDeque<String> peaks = new java.util.ArrayDeque<>();
    private final java.util.ArrayDeque<String> rawPeaks = new java.util.ArrayDeque<>();  // CSV lines of the spikes
    private FileWriter knockLog;

    private BluetoothGatt gatt;
    private Sensor headSensor;
    private SensorManager.DynamicSensorCallback dynCb;

    @Override
    public IBinder onBind(Intent intent) { return null; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? null : intent.getAction();
        if (ACTION_STOP.equals(action)) {
            if (h != null) h.post(() -> finish("stopped"));
            else stopSelf();
            return START_NOT_STICKY;
        }
        if (status.on) return START_NOT_STICKY;
        server = trimSlash(intent.getStringExtra(EXTRA_SERVER));
        token = intent.getStringExtra(EXTRA_TOKEN);
        fixedWatchId = intent.getLongExtra(EXTRA_WATCH, -1);
        goForeground();
        begin();
        return START_NOT_STICKY;
    }

    private boolean canBle() {
        if (hrAddress().isEmpty()) return false;
        if (Build.VERSION.SDK_INT >= 31) return checkSelfPermission(android.Manifest.permission.BLUETOOTH_CONNECT) == PackageManager.PERMISSION_GRANTED;
        return true;
    }

    private String hrAddress() { return getSharedPreferences(PREFS, MODE_PRIVATE).getString(PREF_HR_ADDR, ""); }

    private void goForeground() {
        Notification n = buildNote();
        int type = 0;
        if (Build.VERSION.SDK_INT >= 34) {
            type = ServiceInfo.FOREGROUND_SERVICE_TYPE_HEALTH;
            // a Bluetooth heart-rate sensor also makes this a connected-device service
            if (canBle()) type |= ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE;
        }
        ServiceCompat.startForeground(this, NOTE_ID, n, type);
    }

    /** Refresh the ongoing notification (WIRE paused / recording). */
    private void note() {
        try { getSystemService(NotificationManager.class).notify(NOTE_ID, buildNote()); } catch (Exception ignored) { }
    }

    private Notification buildNote() {
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm.getNotificationChannel(CHANNEL) == null) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "WIREd recording", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("Shown while Scenapse records a Watch from your pocket.");
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        }
        Intent open = new Intent(this, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pOpen = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE);
        Intent stop = new Intent(this, RecorderService.class).setAction(ACTION_STOP);
        PendingIntent pStop = PendingIntent.getService(this, 1, stop, PendingIntent.FLAG_IMMUTABLE);
        return new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_wire)
            .setContentTitle(status.wirePaused ? "WIRE paused" : "WIREd · Recording")
            .setContentText(status.wirePaused ? "Paused on your laptop. The film plays on; these minutes stay out of your Reel."
                                              : "Your phone is listening to the Unspoken. Audio is never recorded.")
            .setOngoing(true)
            .setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setContentIntent(pOpen)
            .addAction(0, "End Watch", pStop)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .build();
    }

    private void begin() {
        self = this;
        thread = new HandlerThread("wire-recorder");
        thread.start();
        h = new Handler(thread.getLooper());

        PowerManager pm = getSystemService(PowerManager.class);
        lock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "scenapse:wire");
        lock.acquire(4 * 60 * 60 * 1000L);

        Status s = new Status();
        s.on = true;
        s.take = Long.toString(System.currentTimeMillis(), 36) + UUID.randomUUID().toString().substring(0, 6);
        s.startedMs = System.currentTimeMillis();
        s.pending = pendingFiles().length;
        s.hrName = getSharedPreferences(PREFS, MODE_PRIVATE).getString(PREF_HR_NAME, "");
        s.armed = status.armed && status.on;
        status = s;
        bootToEpoch = System.currentTimeMillis() - SystemClock.elapsedRealtime();

        sm = getSystemService(SensorManager.class);
        Sensor acc = sm.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
        Sensor la = sm.getDefaultSensor(Sensor.TYPE_LINEAR_ACCELERATION);
        Sensor gy = sm.getDefaultSensor(Sensor.TYPE_GYROSCOPE);
        if (acc == null) { status.lastError = "This phone has no accelerometer."; finish("no sensor"); return; }
        sm.registerListener(this, acc, SAMPLE_US, 0, h);
        if (la != null) sm.registerListener(this, la, SAMPLE_US, 0, h);
        if (gy != null) sm.registerListener(this, gy, SAMPLE_US, 0, h);

        if (knockUntil > System.currentTimeMillis()) h.post(this::knockOn);
        startHead();
        if (canBle()) connectHr();
        WearBridge.tellWatch(this, WearBridge.PATH_START, s.take);

        h.postDelayed(flushTick, FLUSH_MS);
        h.post(pingTick);
        Plugins.emit();
    }

    private final Runnable flushTick = new Runnable() {
        @Override public void run() {
            for (Stream st : streams) writeChunk(st);
            uploadPending();
            if (!getSystemService(PowerManager.class).isInteractive()) status.screenOffSeen = true;
            Plugins.emit();
            if (status.on) h.postDelayed(this, FLUSH_MS);
        }
    };

    private final Runnable pingTick = new Runnable() {
        @Override public void run() {
            if (System.currentTimeMillis() - clockAt > CLOCK_EVERY_MS) measureClock(server);
            ping();
            if (status.on) h.postDelayed(this, PING_MS);
        }
    };

    // ---------- sensors on the phone (and the earbuds' head tracker) ----------

    @Override
    public void onSensorChanged(SensorEvent e) {
        int t = e.sensor.getType();
        long ms = e.timestamp / 1_000_000L + bootToEpoch;
        if (t == Sensor.TYPE_LINEAR_ACCELERATION) { System.arraycopy(e.values, 0, lin, 0, 3); hasLin = true; return; }
        if (t == Sensor.TYPE_GYROSCOPE) { System.arraycopy(e.values, 0, gyr, 0, 3); hasGyr = true; return; }
        if (t == Sensor.TYPE_PROXIMITY) { if (knock != null) knock.covered = e.values[0] < e.sensor.getMaximumRange(); return; }
        if (Build.VERSION.SDK_INT >= 33 && t == Sensor.TYPE_HEAD_TRACKER) {
            // values: rotation vector x,y,z (rad), angular velocity x,y,z (rad/s), discontinuity count
            float[] v = e.values;
            if (v.length < 6) return;
            head.row(ms, f3(v[0]) + "," + f3(v[1]) + "," + f3(v[2]) + "," + f3(v[3]) + "," + f3(v[4]) + "," + f3(v[5]) + "," + (v.length > 6 ? (int) v[6] : 0));
            status.headRows++;
            return;
        }
        if (t != Sensor.TYPE_ACCELEROMETER) return;
        // Same columns as the web recorder: accelerationIncludingGravity, acceleration, rotationRate (deg/s);
        // rotationRate alpha/beta/gamma are about the z, x and y axes.
        StringBuilder r = new StringBuilder(80);
        r.append(f3(e.values[0])).append(',').append(f3(e.values[1])).append(',').append(f3(e.values[2])).append(',');
        if (hasLin) r.append(f3(lin[0])).append(',').append(f3(lin[1])).append(',').append(f3(lin[2])).append(',');
        else r.append(",,,");
        if (hasGyr) r.append(f3(Math.toDegrees(gyr[2]))).append(',').append(f3(Math.toDegrees(gyr[0]))).append(',').append(f3(Math.toDegrees(gyr[1])));
        else r.append(",,");
        motion.row(ms, r.toString());
        status.rows++;
        // A phone on a body never sits dead still: breathing and the pulse move it. On a table it does.
        double g = Math.sqrt(e.values[0] * e.values[0] + e.values[1] * e.values[1] + e.values[2] * e.values[2]);
        double spin = hasGyr ? Math.sqrt(gyr[0] * gyr[0] + gyr[1] * gyr[1] + gyr[2] * gyr[2]) : 0;
        // Compare with a slow average, not 9.81: phone accelerometers carry a fixed bias of a few hundredths of g.
        if (knock != null) feedKnock(ms, gAvg == 0 ? 0 : Math.abs(g - gAvg));
        gAvg = gAvg == 0 ? g : gAvg + (g - gAvg) * 0.01;
        if (Math.abs(g - gAvg) > 0.06 || spin > 0.03) lastMoveMs = System.currentTimeMillis();
    }

    @Override public void onAccuracyChanged(Sensor sensor, int accuracy) {}

    /** Start listening for the double tap (worker thread). The window is set by armKnock. */
    private void knockOn() {
        if (knock != null || status.armed) return;
        knock = new Knock((ms, ev, pk, d, g, dec) -> logKnock(Knock.fmt(ms, ev, pk, d, g, dec, knock == null ? null : knock.covered)));
        knock.reset(System.currentTimeMillis());
        status.knockWaiting = true;
        // In a pocket the proximity sensor reads "near". Out on a table it reads "far", and a tap there is not the start.
        prox = sm.getDefaultSensor(Sensor.TYPE_PROXIMITY, true);
        if (prox == null) prox = sm.getDefaultSensor(Sensor.TYPE_PROXIMITY);
        if (prox != null) sm.registerListener(this, prox, SensorManager.SENSOR_DELAY_NORMAL, h);
        logKnock(System.currentTimeMillis() + ",listen,0,0,0,window-" + Math.max(0, knockUntil - System.currentTimeMillis()) + "ms," + (prox == null ? "no-prox" : ""));
        h.postDelayed(knockTimeout, Math.max(1000, knockUntil - System.currentTimeMillis()));
        Plugins.emit();
    }

    private final Runnable knockTimeout = new Runnable() {
        @Override public void run() {
            if (knock == null) return;
            if (System.currentTimeMillis() < knockUntil) { h.postDelayed(this, knockUntil - System.currentTimeMillis()); return; }
            logKnock(System.currentTimeMillis() + ",listen,0,0,0,window-ended,");
            knockOff("timeout");
        }
    };

    /** @param reason "timeout" or "stopped" fires knockEnd so the page can fall back to Start now; null = a hit. */
    private void knockOff(String reason) {
        knock = null;
        knockUntil = 0;
        if (prox != null && sm != null) { sm.unregisterListener(this, prox); prox = null; }
        status.knockWaiting = false;
        if (knockLog != null) { try { knockLog.close(); } catch (Exception ignored) {} knockLog = null; }
        WireRecorderPlugin p = Plugins.recorder;
        if (reason != null && p != null) p.pushKnockEnd(reason);
        Plugins.emit();
    }

    private void feedKnock(long ms, double v) {
        if (!knock.feed(ms, v)) return;
        status.knockHits++;
        status.armed = true;
        buzz(120);
        final long wid = knockWatchId > 0 ? knockWatchId : (fixedWatchId > 0 ? fixedWatchId : liveWatchId);
        final List<String> peaksNow;
        synchronized (peaks) { peaksNow = new java.util.ArrayList<>(rawPeaks); }
        knockOff(null);
        WireRecorderPlugin p = Plugins.recorder;
        if (p != null) p.pushKnock(peaksNow);
        // The page may be asleep with the screen off, so the service tells the server itself.
        // The server keeps the first arm only, so the page posting it again does no harm.
        if (wid > 0) new Thread(() -> postArm(server, token, wid, "knock"), "wire-arm").start();
    }

    private void buzz(long ms) {
        try {
            Vibrator v = Build.VERSION.SDK_INT >= 31 ? getSystemService(VibratorManager.class).getDefaultVibrator() : getSystemService(Vibrator.class);
            if (v != null) v.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
        } catch (Exception ignored) { }
    }

    private void logKnock(String line) {
        synchronized (peaks) {
            if (line.contains(",spike,") || line.contains(",pair,")) {
                String[] f = line.split(",");
                peaks.addLast(f[1] + " " + f[2] + " " + f[3] + "ms gap " + f[4] + " " + f[5] + (f.length > 6 && !f[6].isEmpty() ? " " + f[6] : ""));
                while (peaks.size() > 8) peaks.removeFirst();
                if (line.contains(",spike,")) { rawPeaks.addLast(line); while (rawPeaks.size() > 8) rawPeaks.removeFirst(); }
                status.knockPeaks = String.join("\n", peaks);
            }
        }
        try {
            if (knockLog == null) {
                File f = knockLogFile(this);
                boolean fresh = !f.exists();
                knockLog = new FileWriter(f, true);
                if (fresh) knockLog.write("t_ms,event,peak,dur_ms,gap_ms,decision,prox\n");
            }
            knockLog.write(line + "\n");
            knockLog.flush();
        } catch (Exception ignored) { }
        Plugins.emit();
    }

    static File knockLogFile(Context ctx) {
        File dir = ctx.getExternalFilesDir(null);
        if (dir == null) dir = ctx.getFilesDir();
        return new File(dir, "knock-log.csv");
    }

    static int postArm(String server, String token, long wid, String how) {
        for (int i = 0; i < 4; i++) {
            try {
                HttpURLConnection c = (HttpURLConnection) new URL(trimSlash(server) + "/api/watches/" + wid + "/arm").openConnection();
                c.setConnectTimeout(8_000);
                c.setReadTimeout(8_000);
                c.setRequestMethod("POST");
                c.setRequestProperty("Authorization", "Bearer " + token);
                c.setRequestProperty("Content-Type", "application/json");
                c.setDoOutput(true);
                byte[] body = ("{\"how\":\"" + how + "\"}").getBytes(StandardCharsets.UTF_8);
                c.setFixedLengthStreamingMode(body.length);
                try (OutputStream o = c.getOutputStream()) { o.write(body); }
                int code = c.getResponseCode();
                c.disconnect();
                if (code < 500) return code;   // 200, or a 4xx that a retry cannot fix (Watch ended)
            } catch (Exception ignored) { }
            try { Thread.sleep(2000L << i); } catch (InterruptedException e) { return -1; }
        }
        return -1;
    }

    /** From the plugin: listen for the double tap for windowMs. Starts when the service is running. */
    static void armKnock(long windowMs, long watchId) {
        knockUntil = System.currentTimeMillis() + windowMs;
        knockWatchId = watchId;
        status.armed = false;
        RecorderService s = self;
        if (s != null && s.h != null && status.on) s.h.post(() -> { if (s.knock == null) s.knockOn(); });
    }

    static void disarmKnock() {
        knockUntil = 0;
        RecorderService s = self;
        if (s != null && s.h != null) s.h.post(() -> { if (s.knock != null) { s.logKnock(System.currentTimeMillis() + ",listen,0,0,0,disarmed,"); s.knockOff("stopped"); } });
    }

    /** Start now: the page armed this viewer with the button. */
    static void markArmed() {
        status.armed = true;
        disarmKnock();
    }

    /** Earbuds: Android 13 added a head-tracker sensor type that compatible earbuds expose over Bluetooth.
     *  Not all earbuds do, and a phone may not show it to apps; then this stays off and nothing breaks. */
    private void startHead() {
        if (Build.VERSION.SDK_INT < 33) return;
        List<Sensor> found = sm.getDynamicSensorList(Sensor.TYPE_HEAD_TRACKER);
        if (!found.isEmpty()) useHead(found.get(0));
        dynCb = new SensorManager.DynamicSensorCallback() {
            @Override public void onDynamicSensorConnected(Sensor s) {
                if (s.getType() == Sensor.TYPE_HEAD_TRACKER && headSensor == null) useHead(s);
            }
            @Override public void onDynamicSensorDisconnected(Sensor s) {
                if (s.equals(headSensor)) { headSensor = null; status.headOn = false; Plugins.emit(); }
            }
        };
        sm.registerDynamicSensorCallback(dynCb, h);
    }

    private void useHead(Sensor s) {
        headSensor = s;
        status.headOn = sm.registerListener(this, s, 20_000, 0, h); // about 50 Hz
        Plugins.emit();
    }

    /** True when earbuds with an app-visible head tracker are connected right now. */
    static boolean headTrackerPresent(Context ctx) {
        if (Build.VERSION.SDK_INT < 33) return false;
        SensorManager m = ctx.getSystemService(SensorManager.class);
        return m != null && !m.getDynamicSensorList(Sensor.TYPE_HEAD_TRACKER).isEmpty();
    }

    // ---------- Bluetooth heart rate (standard GATT Heart Rate service 0x180D) ----------

    @SuppressLint("MissingPermission") // checked in canBle()
    private void connectHr() {
        BluetoothManager bm = getSystemService(BluetoothManager.class);
        BluetoothAdapter ad = bm == null ? null : bm.getAdapter();
        if (ad == null || !ad.isEnabled()) { status.hrState = "lost"; status.lastError = "Bluetooth is off, so the heart-rate sensor is not recording."; return; }
        try {
            BluetoothDevice d = ad.getRemoteDevice(hrAddress());
            status.hrState = "connecting";
            // autoConnect=true: Android reconnects by itself if the sensor drops out mid-film
            gatt = d.connectGatt(this, true, hrCb, BluetoothDevice.TRANSPORT_LE);
        } catch (Exception ex) {
            status.hrState = "lost";
        }
    }

    private final BluetoothGattCallback hrCb = new BluetoothGattCallback() {
        @SuppressLint("MissingPermission")
        @Override public void onConnectionStateChange(BluetoothGatt g, int st, int newState) {
            if (newState == BluetoothProfile.STATE_CONNECTED) { status.hrState = "connecting"; g.discoverServices(); }
            else if (newState == BluetoothProfile.STATE_DISCONNECTED) { status.hrState = status.on ? "lost" : "off"; }
            Plugins.emit();
        }

        @SuppressLint("MissingPermission")
        @SuppressWarnings("deprecation")
        @Override public void onServicesDiscovered(BluetoothGatt g, int st) {
            BluetoothGattService svc = g.getService(HR_SERVICE);
            BluetoothGattCharacteristic c = svc == null ? null : svc.getCharacteristic(HR_MEASUREMENT);
            if (c == null) { status.hrState = "lost"; status.lastError = "That device does not send standard heart rate."; Plugins.emit(); return; }
            g.setCharacteristicNotification(c, true);
            BluetoothGattDescriptor d = c.getDescriptor(CCCD);
            if (d != null) {
                if (Build.VERSION.SDK_INT >= 33) g.writeDescriptor(d, BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE);
                else { d.setValue(BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE); g.writeDescriptor(d); }
            }
        }

        // API 33+
        @Override public void onCharacteristicChanged(BluetoothGatt g, BluetoothGattCharacteristic c, byte[] value) {
            if (HR_MEASUREMENT.equals(c.getUuid())) onHr(value);
        }

        // API 32 and lower
        @SuppressWarnings("deprecation")
        @Override public void onCharacteristicChanged(BluetoothGatt g, BluetoothGattCharacteristic c) {
            if (Build.VERSION.SDK_INT < 33 && HR_MEASUREMENT.equals(c.getUuid())) onHr(c.getValue());
        }
    };

    private void onHr(byte[] v) {
        final long ms = System.currentTimeMillis();
        final int[] parsed = HrParse.bpm(v);
        final List<Integer> rr = HrParse.rrMs(v);
        if (h == null) return;
        h.post(() -> {
            int bpm = parsed[0];
            String contact = parsed[1] == 2 ? "1" : parsed[1] == 1 ? "0" : "";
            if (rr.isEmpty()) hr.row(ms, bpm + ",," + contact);
            else for (int x : rr) hr.row(ms, bpm + "," + x + "," + contact); // one row per beat interval
            status.hrBpm = bpm;
            status.hrRows++;
            if (!"on".equals(status.hrState)) { status.hrState = "on"; Plugins.emit(); }
        });
    }

    // ---------- watch chunks handed in by WearBridge ----------

    /** Called with a ready CSV from the Wear OS app; saved as a pending chunk and sent at the next flush. */
    static void acceptWatchChunk(Context ctx, String suffix, int idx, byte[] csv, int rows, long start, long end) {
        RecorderService rs = self;
        String take = status.take.isEmpty() ? Long.toString(System.currentTimeMillis(), 36) : status.take;
        File dir = new File(ctx.getFilesDir(), "wire-out");
        if (!dir.exists()) dir.mkdirs();
        long wid = rs == null ? -1 : (rs.fixedWatchId > 0 ? rs.fixedWatchId : rs.liveWatchId);
        long seq = nextSeq(ctx, "watch");
        String name = String.format(Locale.US, "%s%s_%05d_%d_%d_%d_%d_watch_%d.csv", take, suffix, idx, start, end, rows, wid, seq);
        try (OutputStream o = new FileOutputStream(new File(dir, name))) { o.write(csv); }
        catch (Exception ignored) { return; }
        if (suffix.equals("-wrist")) status.wristRows += rows;
        lastWatchMs = System.currentTimeMillis();
        status.pending++;
        Plugins.emit();
    }

    static void noteWatchPulse(int bpm) { status.watchBpm = bpm; lastWatchMs = System.currentTimeMillis(); Plugins.emit(); }

    /** Last time the Wear OS app was heard from (pulse or chunk). */
    static volatile long lastWatchMs;

    /** Ping body for the extension's Ready to WIRE pill: what records now and which gadgets are live. */
    private String pingBody() {
        try {
            boolean wearLive = System.currentTimeMillis() - lastWatchMs < 30_000;
            boolean hrLive = "on".equals(status.hrState);
            boolean watch = wearLive || hrLive;
            JSONObject b = new JSONObject();
            b.put("recording", status.on);
            long wid = fixedWatchId > 0 ? fixedWatchId : liveWatchId;
            b.put("watch_id", wid > 0 ? (Object) wid : JSONObject.NULL);
            org.json.JSONArray st = new org.json.JSONArray();
            if (status.on) {
                st.put("phone");
                if (watch) st.put("watch");
                if (status.headOn) st.put("earbuds");
            }
            b.put("streams", st);
            JSONObject g = new JSONObject();
            g.put("watch", watch);
            g.put("earbuds", status.headOn);
            b.put("gadgets", g);
            return b.toString();
        } catch (Exception e) { return "{}"; }
    }

    // ---------- chunks on disk ----------

    private File outDir() {
        File d = new File(getFilesDir(), "wire-out");
        if (!d.exists()) d.mkdirs();
        return d;
    }

    private File[] pendingFiles() {
        File[] f = outDir().listFiles((dir, name) -> name.endsWith(".csv"));
        if (f == null) return new File[0];
        Arrays.sort(f);
        return f;
    }

    /** File name: take+suffix _ idx _ start _ end _ rows _ watchId _ source .csv */
    private void writeChunk(Stream st) {
        if (st.rows == 0) return;
        long wid = fixedWatchId > 0 ? fixedWatchId : liveWatchId;
        long seq = nextSeq(this, st.source);
        String name = String.format(Locale.US, "%s%s_%05d_%d_%d_%d_%d_%s_%d.csv", status.take, st.suffix, st.idx++, st.start, st.end, st.rows, wid, st.source, seq);
        try (OutputStream o = new FileOutputStream(new File(outDir(), name))) {
            o.write(st.header.getBytes(StandardCharsets.UTF_8));
            o.write(st.buf.toString().getBytes(StandardCharsets.UTF_8));
        } catch (Exception ex) {
            status.lastError = "Could not save a chunk: " + ex.getMessage();
        }
        st.buf = new StringBuilder(1 << 18);
        st.start = st.end = -1;
        st.rows = 0;
    }

    private void uploadPending() {
        for (File f : pendingFiles()) {
            String[] p = f.getName().replace(".csv", "").split("_");
            if (p.length < 6 || p.length > 8) { f.delete(); continue; }
            String source = p.length >= 7 ? p[6] : "phone";
            long seq = p.length == 8 ? Long.parseLong(p[7]) : 0;
            try {
                int code = postChunk(server, token, f, p[0], p[1], p[2], p[3], p[4], Long.parseLong(p[5]), source, seq);
                if (code == 200) { f.delete(); status.sent++; status.lastError = ""; }
                else if (code == 401) { status.lastError = "Signed out. Sign in again; your recording is kept on the phone."; break; }
                else if (code >= 400 && code < 500 && code != 408 && code != 429) {
                    // Never delete a recording. Park it and retry later without the Watch id (the server attaches by time).
                    status.lastError = "Server refused a chunk (" + code + "). It is kept on the phone.";
                    File rj = new File(outDir(), "rejected");
                    rj.mkdirs();
                    if (!f.renameTo(new File(rj, f.getName()))) break;
                }
                else { status.lastError = "Server busy (" + code + "). Will retry."; break; }
            } catch (Exception ex) {
                status.lastError = "Offline. Chunks are kept and sent when the connection is back.";
                break;
            }
        }
        retryRejected();
        status.pending = pendingFiles().length + rejectedFiles().length;
    }

    private long rejectedTry;

    private File[] rejectedFiles() {
        File[] f = new File(outDir(), "rejected").listFiles((dir, name) -> name.endsWith(".csv"));
        if (f == null) return new File[0];
        Arrays.sort(f);
        return f;
    }

    /** Parked chunks: at most every 5 minutes, sent again with no Watch id. They stay until the server takes them. */
    private void retryRejected() {
        long now = System.currentTimeMillis();
        if (now - rejectedTry < 5 * 60_000) return;
        rejectedTry = now;
        for (File f : rejectedFiles()) {
            String[] p = f.getName().replace(".csv", "").split("_");
            if (p.length < 6 || p.length > 8) continue;
            String source = p.length >= 7 ? p[6] : "phone";
            long seq = p.length == 8 ? Long.parseLong(p[7]) : 0;
            try {
                int code = postChunk(server, token, f, p[0], p[1], p[2], p[3], p[4], -1, source, seq);
                if (code == 200) { f.delete(); status.sent++; }
                else if (code == 401 || code >= 500 || code == 408 || code == 429) break;
            } catch (Exception ex) { break; }
        }
    }

    // ---------- upload contract v1: per-stream seq that survives restarts, plus the server clock ----------

    private static final long CLOCK_EVERY_MS = 5 * 60_000;
    static volatile long clockOffset, clockRtt = -1, clockAt;

    /** Next seq for a server stream (phone, watch, earbuds). Starts at 1, never repeats on this install. */
    static synchronized long nextSeq(Context ctx, String stream) {
        android.content.SharedPreferences sp = ctx.getSharedPreferences(PREFS, MODE_PRIVATE);
        long n = sp.getLong("seq-" + stream, 0) + 1;
        sp.edit().putLong("seq-" + stream, n).commit(); // commit, not apply: must be on disk before the chunk is
        return n;
    }

    /** NTP-style: shortest of 5 round trips to GET /api/time; offset = server minus our midpoint. Off the main thread. */
    static void measureClock(String server) {
        long best = Long.MAX_VALUE, off = 0;
        for (int i = 0; i < 5; i++) {
            try {
                HttpURLConnection c = (HttpURLConnection) new URL(server + "/api/time").openConnection();
                c.setConnectTimeout(5_000);
                c.setReadTimeout(5_000);
                c.setUseCaches(false);
                long t0 = System.currentTimeMillis();
                int code = c.getResponseCode();
                ByteArrayOutputStream bo = new ByteArrayOutputStream();
                try (InputStream in = c.getInputStream()) {
                    byte[] tmp = new byte[512];
                    int n;
                    while ((n = in.read(tmp)) > 0) bo.write(tmp, 0, n);
                }
                long t1 = System.currentTimeMillis();
                c.disconnect();
                if (code != 200) continue;
                double server_ms = new JSONObject(bo.toString("UTF-8")).getDouble("server_ms");
                long rtt = t1 - t0;
                if (rtt < best) { best = rtt; off = Math.round(server_ms - (t0 + t1) / 2.0); }
            } catch (Exception ignored) { }
        }
        clockAt = System.currentTimeMillis();
        if (best != Long.MAX_VALUE) { clockOffset = off; clockRtt = best; }
    }

    static int postChunk(String server, String token, File f, String take, String idxS, String start, String end, String rows, long wid, String source, long seq) throws Exception {
        String b = "----scenapse" + UUID.randomUUID().toString().replace("-", "");
        HttpURLConnection c = (HttpURLConnection) new URL(server + "/api/recordings").openConnection();
        c.setConnectTimeout(10_000);
        c.setReadTimeout(20_000);
        c.setDoOutput(true);
        c.setRequestMethod("POST");
        c.setRequestProperty("Authorization", "Bearer " + token);
        c.setRequestProperty("Content-Type", "multipart/form-data; boundary=" + b);
        ByteArrayOutputStream body = new ByteArrayOutputStream();
        field(body, b, "take", take);
        field(body, b, "idx", String.valueOf(Integer.parseInt(idxS)));
        field(body, b, "start_ms", start);
        field(body, b, "end_ms", end);
        field(body, b, "rows", rows);
        if (wid > 0) field(body, b, "watch_id", String.valueOf(wid));
        if (!"phone".equals(source)) field(body, b, "source", source);
        if (seq > 0) {
            field(body, b, "v", "1");
            field(body, b, "seq", String.valueOf(seq));
            if (clockRtt >= 0) {
                field(body, b, "clock_offset_ms", String.valueOf(clockOffset));
                field(body, b, "clock_rtt_ms", String.valueOf(clockRtt));
            }
        }
        body.write(("--" + b + "\r\nContent-Disposition: form-data; name=\"file\"; filename=\"chunk.csv\"\r\nContent-Type: text/csv\r\n\r\n").getBytes(StandardCharsets.UTF_8));
        try (InputStream in = new FileInputStream(f)) {
            byte[] tmp = new byte[64 * 1024];
            int n;
            while ((n = in.read(tmp)) > 0) body.write(tmp, 0, n);
        }
        body.write(("\r\n--" + b + "--\r\n").getBytes(StandardCharsets.UTF_8));
        c.setFixedLengthStreamingMode(body.size());
        try (OutputStream o = c.getOutputStream()) { body.writeTo(o); }
        int code = c.getResponseCode();
        c.disconnect();
        return code;
    }

    private static void field(ByteArrayOutputStream o, String b, String name, String v) throws Exception {
        o.write(("--" + b + "\r\nContent-Disposition: form-data; name=\"" + name + "\"\r\n\r\n" + v + "\r\n").getBytes(StandardCharsets.UTF_8));
    }

    private static String f3(double v) { return String.format(Locale.US, "%.3f", v); }

    // ---------- the laptop's film clock ----------

    private void ping() {
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(server + "/api/devices/ping").openConnection();
            c.setConnectTimeout(8_000);
            c.setReadTimeout(8_000);
            c.setRequestMethod("POST");
            c.setRequestProperty("Authorization", "Bearer " + token);
            c.setDoOutput(true);
            byte[] body = pingBody().getBytes(StandardCharsets.UTF_8);
            c.setRequestProperty("Content-Type", "application/json");
            c.setFixedLengthStreamingMode(body.length);
            try (OutputStream po = c.getOutputStream()) { po.write(body); }
            if (c.getResponseCode() != 200) { c.disconnect(); return; }
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            try (InputStream in = c.getInputStream()) {
                byte[] tmp = new byte[8192];
                int n;
                while ((n = in.read(tmp)) > 0) bo.write(tmp, 0, n);
            }
            c.disconnect();
            JSONObject d = new JSONObject(bo.toString("UTF-8"));
            JSONObject w = d.optJSONObject("current_watch");
            boolean open = w != null && w.optBoolean("open", true);
            status.watchOpen = open;
            boolean paused = open && w.optBoolean("wire_paused", false);
            if (paused != status.wirePaused) { status.wirePaused = paused; note(); }
            status.watchTitle = open ? w.optString("title", "") : "";
            long now = System.currentTimeMillis();
            if (open) { liveWatchId = w.optLong("id", -1); sawWatch = true; ending = false; closedAt = 0; }
            else if (sawWatch) {
                if (!ending) { ending = true; closedAt = now; } // the film ended on the laptop; keep recording for now
                long closedFor = now - closedAt;
                boolean setDown = now - lastMoveMs > SET_DOWN_MS;
                if ((closedFor > END_MIN_MS && setDown) || closedFor > END_MAX_MS) finish("film ended");
            }
            Plugins.emit();
        } catch (Exception ignored) {
            // offline: keep recording; chunks wait on the phone
        }
    }

    // ---------- stop ----------

    @SuppressLint("MissingPermission")
    private void closeExtras() {
        if (sm != null) {
            sm.unregisterListener(this);
            if (dynCb != null && Build.VERSION.SDK_INT >= 33) sm.unregisterDynamicSensorCallback(dynCb);
        }
        if (gatt != null) { try { gatt.disconnect(); gatt.close(); } catch (Exception ignored) {} gatt = null; }
        status.headOn = false;
        status.hrState = "off";
        knock = null; prox = null; knockUntil = 0; status.knockWaiting = false;
        if (knockLog != null) { try { knockLog.close(); } catch (Exception ignored) {} knockLog = null; }
    }

    private void finish(String why) {
        if (!status.on) return;
        closeExtras();
        WearBridge.tellWatch(this, WearBridge.PATH_STOP, status.take);
        if (h != null) h.removeCallbacksAndMessages(null);
        for (Stream st : streams) writeChunk(st);
        status.on = false;
        Plugins.emit();
        // give the watch a few seconds to send its last chunk, then upload everything
        if (h != null) h.postDelayed(() -> {
            uploadPending();
            Plugins.emit();
            if (lock != null && lock.isHeld()) lock.release();
            ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
            stopSelf();
            if (thread != null) thread.quitSafely();
        }, 6_000);
    }

    @Override
    public void onDestroy() {
        if (status.on) {
            // killed by the system: keep what we have
            closeExtras();
            for (Stream st : streams) writeChunk(st);
            status.on = false;
            Plugins.emit();
        }
        if (self == this) self = null;
        if (lock != null && lock.isHeld()) lock.release();
        super.onDestroy();
    }

    private static String trimSlash(String s) {
        if (s == null) return "";
        s = s.trim();
        while (s.endsWith("/")) s = s.substring(0, s.length() - 1);
        return s;
    }

    static void start(Context ctx, String server, String token, long watchId) {
        Intent i = new Intent(ctx, RecorderService.class).setAction(ACTION_START)
            .putExtra(EXTRA_SERVER, server).putExtra(EXTRA_TOKEN, token).putExtra(EXTRA_WATCH, watchId);
        androidx.core.content.ContextCompat.startForegroundService(ctx, i);
    }

    static void stop(Context ctx) {
        ctx.startService(new Intent(ctx, RecorderService.class).setAction(ACTION_STOP));
    }
}
