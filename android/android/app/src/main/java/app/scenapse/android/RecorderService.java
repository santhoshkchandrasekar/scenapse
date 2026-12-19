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
 * It pings the backend and stops after the laptop ends the Watch and the phone has been set down.
 *
 * Built to lose nothing (Dec 7 2026 hardening; the failure table is in RELIABILITY.md):
 *   - three threads: sensors, disk, network. A slow or dead network can never hold up a reading.
 *   - every reading is on disk within 2 s (Journal); a killed app loses at most those 2 s.
 *   - the Watch itself is saved (Session): Android restarts the service (START_STICKY) or the viewer
 *     reopens the app, and the same take carries on with the next chunk number and the same clock.
 *   - a watchdog re-registers the sensors if they go quiet, and reconnects the heart-rate sensor.
 *   - nothing is ever deleted that the server has not taken; a full disk keeps rows in memory.
 *   - HealthLog keeps a diary of every stall, restart and loss for after the film.
 */
public class RecorderService extends Service implements SensorEventListener {

    public static final String ACTION_START = "app.scenapse.android.START";
    public static final String ACTION_STOP = "app.scenapse.android.STOP";
    public static final String ACTION_RESUME = "app.scenapse.android.RESUME";
    public static final String EXTRA_SERVER = "server";
    public static final String EXTRA_TOKEN = "token";
    public static final String EXTRA_WATCH = "watchId";

    static final String PREFS = "scenapse-recorder";
    static final int CONSENT_NEEDED = 4031;          // postChunk's code for a 403 whose body says consent_needed
    static final String PREF_PULSE = "pulseOk";      // the viewer's pulse consent: off means no heart-rate strap and a motion-only watch
    static boolean pulseOk(Context c) { return c.getSharedPreferences(PREFS, MODE_PRIVATE).getBoolean(PREF_PULSE, true); }
    static final String PREF_HR_ADDR = "hrAddress";
    static final String PREF_HR_NAME = "hrName";

    private static final String CHANNEL = "wire";
    private static final int NOTE_ID = 7;
    private static final int SAMPLE_US = 10_000; // 100 Hz asked for; the pulse method needs the 7 to 13 Hz band
    private static final long FLUSH_MS = 30_000;
    private static final long PING_MS = 10_000;
    private static final long SYNC_MS = 2_000;        // readings reach the disk this often
    private static final long WATCHDOG_MS = 5_000;
    private static final long STALL_MS = 3_000;       // no motion reading for this long = the sensors went quiet
    private static final long HR_SILENT_MS = 20_000;  // a connected heart-rate sensor that says nothing
    private static final long HR_RETRY_MS = 90_000;   // a lost one: tear the connection down and start again
    private static final long RESUME_SAME_START_MS = 10 * 60_000; // WIRE up again this soon after a kill = the same Watch
    private static final long LOW_STORAGE_MB = 200;
    private static final long MAX_RUN_MS = 5 * 60 * 60_000L;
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
        boolean consentNeeded;   // the server answered 403 consent_needed: chunks wait on the phone until the consent step is done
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
        // health of the recording
        int gaps;                // holes longer than 250 ms in the motion stream
        long gapMs, maxGapMs;
        double hz;               // readings per second really delivered (holes left out)
        int sensorRestarts;      // times the watchdog had to re-register the sensors
        int resumes;             // times this Watch was carried on after the app was killed
        long droppedRows;        // rows lost because the disk refused writes for too long
        long storageFreeMb = -1;
        int batteryPct = -1;
        boolean powerSave;       // Android battery saver is on
        boolean unrestricted;    // the app is exempt from battery optimisation
        String pocket = "";      // near | far | "" (no proximity sensor): far = out of the pocket
        boolean inCall;
    }

    static final String MOTION_HEADER = "epoch_ms,ax,ay,az,gx,gy,gz,rot_alpha,rot_beta,rot_gamma\n";
    static final String HR_HEADER = "epoch_ms,hr_bpm,rr_ms,sensor_contact\n";
    static final String HEAD_HEADER = "epoch_ms,rot_x,rot_y,rot_z,vel_x,vel_y,vel_z,discontinuity\n";

    private static volatile RecorderService self; // lets WearBridge hand in watch chunks

    private SensorManager sm;
    private PowerManager.WakeLock lock;
    private HandlerThread thread, ioThread, netThread;
    private Handler h;     // sensors: readings only, never the disk or the network
    private Handler io;    // disk: journal, chunks, session, watchdog
    private Handler net;   // network: ping, uploads, clock

    private volatile String server = "";
    private volatile String token = "";
    private volatile long fixedWatchId = -1;
    private volatile long liveWatchId = -1;
    private volatile boolean sawWatch;
    private boolean ending;              // network thread only
    private long closedAt;               // when the Watch was first seen closed (0 = open)
    private double gAvg;
    private Session sess = new Session();
    private HealthLog health;
    private final GapMeter gapMeter = new GapMeter(250);
    private final Journal.Seq seqs = src -> nextSeq(this, src);
    private Sensor accS, linS, gyrS;
    private volatile long lastAccelAt;   // elapsedRealtime of the last motion reading
    private int stallStreak;
    private long tsFixNs = Long.MIN_VALUE; // added to sensor timestamps on phones that stamp with another clock
    private int tick;
    private boolean lowStorageSaid, lowBatterySaid;
    private final Object hrLock = new Object();
    private volatile long lastHrAt, hrAttemptAt;
    private volatile long lastMoveMs = System.currentTimeMillis(); // time of the last reading with body micro-motion

    private Journal motion, hr, head;
    private List<Journal> streams = java.util.Collections.emptyList();

    private final float[] lin = new float[3];
    private final float[] gyr = new float[3];
    private boolean hasLin, hasGyr;
    private long bootToEpoch;
    /** bootToEpoch of the Watch being recorded (0 = none). Every time stamp of a Watch hangs off this one
     *  anchor, so a wall-clock correction in the middle of a film cannot bend the timeline. */
    static volatile long sessionBootToEpoch;

    /** Now, on the recording's own clock. */
    static long epochNow() {
        long b = sessionBootToEpoch;
        return b != 0 ? b + SystemClock.elapsedRealtime() : System.currentTimeMillis();
    }

    // ---------- the double tap ----------
    static volatile long knockUntil;          // listen until this wall time (0 = not listening)
    static volatile long knockWatchId = -1;
    private volatile Knock knock;
    private Sensor prox;
    private final java.util.ArrayDeque<String> peaks = new java.util.ArrayDeque<>();
    private final java.util.ArrayDeque<String> rawPeaks = new java.util.ArrayDeque<>();  // CSV lines of the spikes
    private FileWriter knockLog;

    private BluetoothGatt gatt;
    private Sensor headSensor;
    private SensorManager.DynamicSensorCallback dynCb;

    @Override
    public IBinder onBind(Intent intent) { return null; }

    static File sessionFile(Context ctx) { return new File(ctx.getNoBackupFilesDir(), "wire-session.properties"); }

    static File healthLogFile(Context ctx) {
        File dir = ctx.getExternalFilesDir(null);
        if (dir == null) dir = ctx.getFilesDir();
        return new File(dir, "wire-health.csv");
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? null : intent.getAction();
        if (ACTION_STOP.equals(action)) {
            if (io != null && status.on) io.post(() -> finish("stopped"));
            else { Session.clear(sessionFile(this)); stopSelf(); }
            return START_NOT_STICKY;
        }
        if (status.on) return START_STICKY;
        if (health == null) health = new HealthLog(healthLogFile(this));
        final long now = System.currentTimeMillis();
        Session saved = Session.load(sessionFile(this));
        boolean resume;
        if (intent == null || ACTION_RESUME.equals(action)) {
            // Android restarted the service after killing the app (intent == null), or the app was reopened
            if (saved == null || !saved.resumable(now)) { Session.clear(sessionFile(this)); stopSelf(); return START_NOT_STICKY; }
            resume = true;
        } else {
            String sv = trimSlash(intent.getStringExtra(EXTRA_SERVER));
            String tk = intent.getStringExtra(EXTRA_TOKEN);
            long w = intent.getLongExtra(EXTRA_WATCH, -1);
            if (sv.isEmpty() || tk == null || tk.isEmpty()) { stopSelf(); return START_NOT_STICKY; }
            // WIRE up pressed again minutes after a kill, for the same Watch: carry the same take on
            resume = saved != null && saved.resumable(now) && now - saved.lastAliveMs < RESUME_SAME_START_MS
                && saved.server.equals(sv) && (w <= 0 || saved.watchId() <= 0 || saved.watchId() == w);
            if (resume) { saved.token = tk; if (w > 0) saved.fixedWatchId = w; }
            else { saved = new Session(); saved.server = sv; saved.token = tk; saved.fixedWatchId = w; }
        }
        sess = saved;
        server = sess.server;
        token = sess.token;
        fixedWatchId = sess.fixedWatchId;
        liveWatchId = sess.liveWatchId;
        sawWatch = sess.sawWatch;
        try {
            goForeground();
        } catch (Exception refused) {
            // Android 12+ may refuse a foreground start from the background when the app is not exempt from
            // battery optimisation. The Watch stays saved; one tap on the notification carries it on.
            health.add(now, "resume-blocked", refused.getClass().getSimpleName());
            askToResume();
            stopSelf();
            return START_NOT_STICKY;
        }
        begin(resume);
        return START_STICKY;
    }

    /** Shown only when Android would not let the recording restart by itself. */
    private void askToResume() {
        try {
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm.getNotificationChannel("wire-alert") == null) {
                NotificationChannel ch = new NotificationChannel("wire-alert", "Recording needs you", NotificationManager.IMPORTANCE_HIGH);
                ch.setDescription("Shown if Android stopped a recording and Scenapse needs one tap to carry on.");
                nm.createNotificationChannel(ch);
            }
            Intent open = new Intent(this, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
            PendingIntent pOpen = PendingIntent.getActivity(this, 2, open, PendingIntent.FLAG_IMMUTABLE);
            nm.notify(8, new NotificationCompat.Builder(this, "wire-alert")
                .setSmallIcon(R.drawable.ic_wire)
                .setContentTitle("Recording stopped")
                .setContentText("Your phone closed Scenapse. Tap to carry on with this Watch.")
                .setAutoCancel(true)
                .setContentIntent(pOpen)
                .build());
        } catch (Exception ignored) { }
    }

    /** Called when the app comes to the screen: carry on a Watch that a kill interrupted. Never throws. */
    static void resumeIfInterrupted(Context ctx) {
        try {
            if (status.on) return;
            Session s = Session.load(sessionFile(ctx));
            if (s == null) return;
            if (!s.resumable(System.currentTimeMillis())) { Session.clear(sessionFile(ctx)); return; }
            androidx.core.content.ContextCompat.startForegroundService(ctx, new Intent(ctx, RecorderService.class).setAction(ACTION_RESUME));
            try { ctx.getSystemService(NotificationManager.class).cancel(8); } catch (Exception ignored) { }
        } catch (Exception ignored) { }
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

    private File openDir() { return new File(outDir(), "open"); }

    private void begin(boolean resume) {
        self = this;
        thread = new HandlerThread("wire-sensors");
        thread.start();
        h = new Handler(thread.getLooper());
        ioThread = new HandlerThread("wire-disk");
        ioThread.start();
        io = new Handler(ioThread.getLooper());
        netThread = new HandlerThread("wire-net", android.os.Process.THREAD_PRIORITY_BACKGROUND);
        netThread.start();
        net = new Handler(netThread.getLooper());

        PowerManager pm = getSystemService(PowerManager.class);
        lock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "scenapse:wire");
        lock.setReferenceCounted(false);
        lock.acquire(4 * 60 * 60 * 1000L);

        final long now = System.currentTimeMillis();
        final long freshBoot = now - SystemClock.elapsedRealtime();
        // parts left by a killed process become chunks before anything new is written
        java.util.Map<String, Integer> recovered = Journal.recover(openDir(), outDir(), seqs, sess.take, sess.watchId());
        if (resume) {
            boolean rebooted = SystemClock.elapsedRealtime() < sess.elapsedAtSave;
            // keep the Watch's own clock anchor unless the phone rebooted or the saved one is clearly off
            bootToEpoch = !rebooted && sess.bootToEpoch != 0 && Math.abs(freshBoot - sess.bootToEpoch) < 120_000 ? sess.bootToEpoch : freshBoot;
            sess.resumes++;
            health.add(now, "resume", "after " + (now - sess.lastAliveMs) + " ms" + (rebooted ? "; phone rebooted" : "") + "; take " + sess.take);
        } else {
            sess.take = Long.toString(now, 36) + UUID.randomUUID().toString().substring(0, 6);
            sess.startedMs = now;
            sess.idx.clear();
            sess.resumes = 0;
            sess.armed = false;
            sess.sawWatch = false;
            sawWatch = false;
            bootToEpoch = freshBoot;
            health.add(now, "start", "take " + sess.take);
        }
        sessionBootToEpoch = bootToEpoch;
        sess.bootToEpoch = bootToEpoch;
        sess.active = true;

        motion = new Journal(openDir(), outDir(), "phone", "", MOTION_HEADER);
        hr = new Journal(openDir(), outDir(), "watch", "-hr", HR_HEADER);
        head = new Journal(openDir(), outDir(), "earbuds", "-head", HEAD_HEADER);
        streams = Arrays.asList(motion, hr, head);
        for (Journal j : streams) {
            Integer saved = sess.idx.get(j.suffix), rec = recovered.get(sess.take + j.suffix);
            j.open(sess.take, Math.max(saved == null ? 0 : saved, rec == null ? 0 : rec));
        }
        Status s = new Status();
        s.on = true;
        s.take = sess.take;
        s.startedMs = sess.startedMs;
        s.pending = pendingFiles().length + rejectedFiles().length;
        s.hrName = getSharedPreferences(PREFS, MODE_PRIVATE).getString(PREF_HR_NAME, "");
        s.armed = resume && sess.armed;
        s.resumes = sess.resumes;
        status = s;
        ending = false;
        closedAt = 0;
        tsFixNs = Long.MIN_VALUE;
        saveSession();

        sm = getSystemService(SensorManager.class);
        accS = sm.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
        linS = sm.getDefaultSensor(Sensor.TYPE_LINEAR_ACCELERATION);
        gyrS = sm.getDefaultSensor(Sensor.TYPE_GYROSCOPE);
        if (accS == null) { status.lastError = "This phone has no accelerometer."; io.post(() -> finish("no sensor")); return; }
        lastAccelAt = SystemClock.elapsedRealtime();
        registerMotion();
        // In a pocket the proximity sensor reads "near". Kept on for the whole Watch: the double tap uses it,
        // and the diary notes when the phone leaves the pocket.
        prox = sm.getDefaultSensor(Sensor.TYPE_PROXIMITY, true);
        if (prox == null) prox = sm.getDefaultSensor(Sensor.TYPE_PROXIMITY);
        if (prox != null) sm.registerListener(this, prox, SensorManager.SENSOR_DELAY_NORMAL, h);

        if (!s.armed && knockUntil > System.currentTimeMillis()) h.post(this::knockOn);
        startHead();
        if (canBle()) io.post(this::connectHr);
        WearBridge.tellWatch(this, WearBridge.PATH_START, s.take + (pulseOk(this) ? "" : "\npulse=0"));

        io.postDelayed(syncTick, SYNC_MS);
        io.postDelayed(flushTick, FLUSH_MS);
        io.postDelayed(watchdog, WATCHDOG_MS);
        io.post(this::vitals);
        net.post(pingTick);
        net.post(this::uploadPending);   // chunks recovered from a kill, or left from an earlier Watch
        Plugins.emit();
    }

    private void registerMotion() {
        // maxReportLatency 0: no batching. A reading the phone holds back in its own buffer is a reading a kill can take.
        sm.registerListener(this, accS, SAMPLE_US, 0, h);
        if (linS != null) sm.registerListener(this, linS, SAMPLE_US, 0, h);
        if (gyrS != null) sm.registerListener(this, gyrS, SAMPLE_US, 0, h);
    }

    private void unregisterMotion() {
        sm.unregisterListener(this, accS);
        if (linS != null) sm.unregisterListener(this, linS);
        if (gyrS != null) sm.unregisterListener(this, gyrS);
    }

    private void saveSession() {
        sess.liveWatchId = liveWatchId;
        sess.fixedWatchId = fixedWatchId;
        sess.sawWatch = sawWatch;
        sess.armed = status.armed;
        sess.lastAliveMs = System.currentTimeMillis();
        sess.elapsedAtSave = SystemClock.elapsedRealtime();
        if (!sess.save(sessionFile(this))) health.add(sess.lastAliveMs, "session-save-failed", "");
    }

    /** Every 2 s: readings go from memory to the open part files. */
    private final Runnable syncTick = new Runnable() {
        @Override public void run() {
            if (!status.on) return;
            boolean ok = true;
            long dropped = 0;
            for (Journal j : streams) { ok &= j.sync(); dropped += j.dropped(); }
            if (!ok) storageTrouble();
            status.droppedRows = dropped;
            if (++tick % 5 == 0) saveSession();   // every 10 s: "still alive", and which Watch
            io.postDelayed(this, SYNC_MS);
        }
    };

    private void storageTrouble() {
        String msg = "The phone could not save readings (storage full?). Free some space; they are held in memory for now.";
        if (!msg.equals(status.lastError)) { status.lastError = msg; health.add(System.currentTimeMillis(), "disk-write-failed", motion.lastError()); Plugins.emit(); }
    }

    /** Every 30 s: each open part becomes a finished chunk and the uploader is woken. */
    private final Runnable flushTick = new Runnable() {
        @Override public void run() {
            if (!status.on) return;
            rotateAll();
            saveSession();
            vitals();
            if (System.currentTimeMillis() - sess.startedMs > MAX_RUN_MS) { finish("too long"); return; } // no film runs this long
            if (lock != null && !lock.isHeld()) { lock.acquire(4 * 60 * 60 * 1000L); health.add(System.currentTimeMillis(), "wakelock-reacquired", ""); }
            // a heartbeat for the watch: starts it if the first message was missed, and tells it the phone is still recording
            WearBridge.tellWatch(RecorderService.this, WearBridge.PATH_START, status.take + (pulseOk(RecorderService.this) ? "" : "\npulse=0"));
            net.post(RecorderService.this::uploadPending);
            if (!getSystemService(PowerManager.class).isInteractive()) status.screenOffSeen = true;
            Plugins.emit();
            io.postDelayed(this, FLUSH_MS);
        }
    };

    private void rotateAll() {
        long wid = fixedWatchId > 0 ? fixedWatchId : liveWatchId;
        boolean trouble = false;
        for (Journal j : streams) {
            File f = j.rotate(wid, seqs);
            sess.idx.put(j.suffix, j.idx());
            if (f == null && j.rows() > 0) trouble = true;
        }
        if (trouble) storageTrouble();
        else if (status.lastError.startsWith("The phone could not save")) status.lastError = "";
    }

    /** Every 5 s: are the sensors still talking? Is the heart-rate sensor? */
    private final Runnable watchdog = new Runnable() {
        @Override public void run() {
            if (!status.on) return;
            long nowUp = SystemClock.elapsedRealtime();
            long age = nowUp - lastAccelAt;
            if (age > STALL_MS) {
                stallStreak++;
                status.sensorRestarts++;
                PowerManager pm = getSystemService(PowerManager.class);
                health.add(System.currentTimeMillis(), "sensor-stall", age + " ms; restart " + status.sensorRestarts
                    + (pm.isInteractive() ? "; screen on" : "; screen off") + (pm.isDeviceIdleMode() ? "; doze" : "") + (pm.isPowerSaveMode() ? "; battery saver" : ""));
                if (lock != null && !lock.isHeld()) lock.acquire(4 * 60 * 60 * 1000L);
                h.post(() -> { try { unregisterMotion(); registerMotion(); } catch (Exception ignored) { } });
                lastAccelAt = nowUp;   // give the fresh registration its own 3 s
                if (stallStreak >= 3) status.lastError = "The motion sensors went quiet. Open Scenapse, and set Battery to Unrestricted for it in Settings.";
                Plugins.emit();
            } else if (stallStreak > 0) {
                health.add(System.currentTimeMillis(), "sensor-back", "after " + stallStreak + " restart(s)");
                stallStreak = 0;
                if (status.lastError.startsWith("The motion sensors went quiet")) status.lastError = "";
                Plugins.emit();
            }
            status.gaps = gapMeter.gaps();
            status.gapMs = gapMeter.totalMs();
            status.maxGapMs = gapMeter.maxMs();
            status.hz = Math.round(gapMeter.hz() * 10) / 10.0;
            watchHr(nowUp);
            io.postDelayed(this, WATCHDOG_MS);
        }
    };

    /** Storage, battery, battery saver, calls: noted for the viewer and the diary. Disk thread. */
    private void vitals() {
        long now = System.currentTimeMillis();
        try {
            android.os.StatFs fs = new android.os.StatFs(getFilesDir().getPath());
            long mb = fs.getAvailableBytes() / (1024 * 1024);
            status.storageFreeMb = mb;
            if (mb < LOW_STORAGE_MB && !lowStorageSaid) {
                lowStorageSaid = true;
                health.add(now, "storage-low", mb + " MB free");
                status.lastError = "Phone storage is almost full (" + mb + " MB left). Free some space so the recording can be saved.";
            }
        } catch (Exception ignored) { }
        try {
            Intent b = registerReceiver(null, new android.content.IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            if (b != null) {
                int level = b.getIntExtra(android.os.BatteryManager.EXTRA_LEVEL, -1), scale = b.getIntExtra(android.os.BatteryManager.EXTRA_SCALE, 100);
                boolean plugged = b.getIntExtra(android.os.BatteryManager.EXTRA_PLUGGED, 0) != 0;
                if (level >= 0 && scale > 0) {
                    status.batteryPct = level * 100 / scale;
                    if (status.batteryPct <= 10 && !plugged && !lowBatterySaid) { lowBatterySaid = true; health.add(now, "battery-low", status.batteryPct + "%"); }
                }
            }
        } catch (Exception ignored) { }
        try {
            PowerManager pm = getSystemService(PowerManager.class);
            boolean saver = pm.isPowerSaveMode();
            if (saver != status.powerSave) { status.powerSave = saver; health.add(now, saver ? "battery-saver-on" : "battery-saver-off", ""); }
            status.unrestricted = pm.isIgnoringBatteryOptimizations(getPackageName());
            android.media.AudioManager am = getSystemService(android.media.AudioManager.class);
            int mode = am == null ? android.media.AudioManager.MODE_NORMAL : am.getMode();
            boolean call = mode == android.media.AudioManager.MODE_IN_CALL || mode == android.media.AudioManager.MODE_IN_COMMUNICATION || mode == android.media.AudioManager.MODE_RINGTONE;
            if (call != status.inCall) { status.inCall = call; health.add(now, call ? "call-start" : "call-end", ""); }
        } catch (Exception ignored) { }
    }

    private final Runnable pingTick = new Runnable() {
        @Override public void run() {
            if (!status.on) return;
            if (System.currentTimeMillis() - clockAt > CLOCK_EVERY_MS) measureClock(server);
            ping();
            if (status.on) net.postDelayed(this, PING_MS);
        }
    };

    // ---------- sensors on the phone (and the earbuds' head tracker) ----------

    @Override
    public void onSensorChanged(SensorEvent e) {
        int t = e.sensor.getType();
        if (t == Sensor.TYPE_PROXIMITY) {
            boolean near = e.values[0] < e.sensor.getMaximumRange();
            Knock kn = knock;
            if (kn != null) kn.covered = near;
            String now = near ? "near" : "far";
            if (!now.equals(status.pocket)) {
                if (!status.pocket.isEmpty() && health != null) health.add(epochNow(), near ? "pocket-in" : "pocket-out", "");
                status.pocket = now;
                Plugins.emit();
            }
            return;
        }
        if (tsFixNs == Long.MIN_VALUE) {
            // Sensor time stamps should be on the elapsedRealtime clock. A few phones use another one:
            // measure the difference once and carry it, so the rows still land on the right second.
            long d = SystemClock.elapsedRealtimeNanos() - e.timestamp;
            tsFixNs = Math.abs(d) < 5_000_000_000L ? 0 : d;
            if (tsFixNs != 0 && health != null) health.add(epochNow(), "sensor-clock", "offset " + d / 1_000_000L + " ms");
        }
        long ms = (e.timestamp + tsFixNs) / 1_000_000L + bootToEpoch;
        if (t == Sensor.TYPE_LINEAR_ACCELERATION) { System.arraycopy(e.values, 0, lin, 0, 3); hasLin = true; return; }
        if (t == Sensor.TYPE_GYROSCOPE) { System.arraycopy(e.values, 0, gyr, 0, 3); hasGyr = true; return; }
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
        lastAccelAt = SystemClock.elapsedRealtime();
        long hole = gapMeter.feed(ms);
        if (hole > 1000 && health != null) health.add(ms, "gap", hole + " ms without motion readings");
        // A phone on a body never sits dead still: breathing and the pulse move it. On a table it does.
        double g = Math.sqrt(e.values[0] * e.values[0] + e.values[1] * e.values[1] + e.values[2] * e.values[2]);
        double spin = hasGyr ? Math.sqrt(gyr[0] * gyr[0] + gyr[1] * gyr[1] + gyr[2] * gyr[2]) : 0;
        // Compare with a slow average, not 9.81: phone accelerometers carry a fixed bias of a few hundredths of g.
        if (knock != null) feedKnock(ms, gAvg == 0 ? 0 : Math.abs(g - gAvg));
        gAvg = gAvg == 0 ? g : gAvg + (g - gAvg) * 0.01;
        if (Math.abs(g - gAvg) > 0.06 || spin > 0.03) lastMoveMs = ms;
    }

    @Override public void onAccuracyChanged(Sensor sensor, int accuracy) {}

    /** Start listening for the double tap (worker thread). The window is set by armKnock. */
    private void knockOn() {
        if (knock != null || status.armed) return;
        final Knock[] box = new Knock[1];
        Knock kn = new Knock((ms, ev, pk, d, g, dec) -> logKnock(Knock.fmt(ms, ev, pk, d, g, dec, box[0] == null ? null : box[0].covered)));
        box[0] = kn;
        kn.reset(System.currentTimeMillis());
        knock = kn;
        status.knockWaiting = true;
        // Out on a table the proximity sensor reads "far", and a tap there is not the start.
        if ("near".equals(status.pocket)) kn.covered = true; else if ("far".equals(status.pocket)) kn.covered = false;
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
        status.knockWaiting = false;
        if (knockLog != null) { try { knockLog.close(); } catch (Exception ignored) {} knockLog = null; }
        WireRecorderPlugin p = Plugins.recorder;
        if (reason != null && p != null) p.pushKnockEnd(reason);
        Plugins.emit();
    }

    private void feedKnock(long ms, double v) {
        Knock kn = knock;   // the Watch can end on another thread while a reading is in flight
        if (kn == null || !kn.feed(ms, v)) return;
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

    /** Opens a fresh connection to the saved sensor, closing any old one first. Disk thread. */
    @SuppressLint("MissingPermission") // checked in canBle()
    private void connectHr() {
        synchronized (hrLock) {
            hrAttemptAt = SystemClock.elapsedRealtime();
            if (gatt != null) { try { gatt.disconnect(); gatt.close(); } catch (Exception ignored) { } gatt = null; }
            if (!status.on || !canBle()) return;
            BluetoothManager bm = getSystemService(BluetoothManager.class);
            BluetoothAdapter ad = bm == null ? null : bm.getAdapter();
            if (ad == null || !ad.isEnabled()) {
                if (!"lost".equals(status.hrState)) health.add(System.currentTimeMillis(), "hr-bluetooth-off", "");
                status.hrState = "lost";
                status.lastError = "Bluetooth is off, so the heart-rate sensor is not recording.";
                return;   // the watchdog tries again every 90 s, so turning Bluetooth back on is enough
            }
            try {
                BluetoothDevice d = ad.getRemoteDevice(hrAddress());
                status.hrState = "connecting";
                // autoConnect=true: Android reconnects by itself if the sensor drops out mid-film
                gatt = d.connectGatt(this, true, hrCb, BluetoothDevice.TRANSPORT_LE);
            } catch (Exception ex) {
                status.hrState = "lost";
            }
        }
    }

    /** Called by the watchdog. A sensor that is connected but silent, or lost for too long, gets a fresh connection. */
    private void watchHr(long nowUp) {
        if (hrAddress().isEmpty() || !canBle() || !pulseOk(this)) return;
        boolean on = "on".equals(status.hrState);
        if (on && nowUp - lastHrAt > HR_SILENT_MS) {
            health.add(System.currentTimeMillis(), "hr-silent", (nowUp - lastHrAt) + " ms; reconnecting");
            status.hrState = "lost";
            connectHr();
            Plugins.emit();
        } else if (!on && nowUp - hrAttemptAt > HR_RETRY_MS) {
            health.add(System.currentTimeMillis(), "hr-retry", "state " + status.hrState);
            connectHr();
            Plugins.emit();
        }
        if (status.lastError.startsWith("Bluetooth is off") && on) status.lastError = "";
    }

    private final BluetoothGattCallback hrCb = new BluetoothGattCallback() {
        @SuppressLint("MissingPermission")
        @Override public void onConnectionStateChange(BluetoothGatt g, int st, int newState) {
            if (g != gatt) return;   // an old connection that was already replaced
            if (newState == BluetoothProfile.STATE_CONNECTED) { status.hrState = "connecting"; g.discoverServices(); }
            else if (newState == BluetoothProfile.STATE_DISCONNECTED) {
                if (status.on && health != null) health.add(System.currentTimeMillis(), "hr-lost", "status " + st);
                status.hrState = status.on ? "lost" : "off";
            }
            Plugins.emit();
        }

        @SuppressLint("MissingPermission")
        @SuppressWarnings("deprecation")
        @Override public void onServicesDiscovered(BluetoothGatt g, int st) {
            if (g != gatt) return;
            if (st != BluetoothGatt.GATT_SUCCESS) { status.hrState = "lost"; Plugins.emit(); return; } // a glitch: the watchdog retries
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
        final long ms = epochNow();
        final int[] parsed = HrParse.bpm(v);
        final List<Integer> rr = HrParse.rrMs(v);
        final Handler hh = h;
        if (hh == null || !status.on) return;
        lastHrAt = SystemClock.elapsedRealtime();
        hh.post(() -> {
            int bpm = parsed[0];
            String contact = parsed[1] == 2 ? "1" : parsed[1] == 1 ? "0" : "";
            if (rr.isEmpty()) hr.row(ms, bpm + ",," + contact);
            else for (int x : rr) hr.row(ms, bpm + "," + x + "," + contact); // one row per beat interval
            status.hrBpm = bpm;
            status.hrRows++;
            if (!"on".equals(status.hrState)) { status.hrState = "on"; if (health != null) health.add(ms, "hr-on", bpm + " bpm"); Plugins.emit(); }
        });
    }

    // ---------- watch chunks handed in by WearBridge ----------

    /**
     * Called with a ready CSV from the Wear OS app; saved as a pending chunk and sent at the next flush.
     * @return true once the chunk is safely on the phone's disk. Only then does the watch delete its copy.
     */
    static boolean acceptWatchChunk(Context ctx, String suffix, int idx, byte[] csv, int rows, long start, long end) {
        RecorderService rs = self;
        String take = status.take;
        long wid = rs == null ? -1 : (rs.fixedWatchId > 0 ? rs.fixedWatchId : rs.liveWatchId);
        if (take.isEmpty()) {
            // the phone is not recording right now (the app was killed, or the Watch already ended):
            // file it under the saved Watch if there is one, else under a take of its own
            Session s = Session.load(sessionFile(ctx));
            if (s != null && s.active) { take = s.take; wid = s.watchId(); }
            else take = "w" + Long.toString(start, 36);
        }
        File dir = new File(ctx.getFilesDir(), "wire-out");
        if (!dir.exists()) dir.mkdirs();
        // The watch numbers its chunks with one counter that never restarts, so take+idx is unique whatever happens.
        File tmp = new File(dir, "in-" + suffix.substring(1) + "-" + idx + ".tmp");
        try (FileOutputStream o = new FileOutputStream(tmp)) { o.write(csv); o.flush(); o.getFD().sync(); }
        catch (Exception ex) { tmp.delete(); return false; }
        // the same chunk again (our acknowledgement was lost): the server drops the copy by its content
        long seq = nextSeq(ctx, "watch");
        File to = new File(dir, new ChunkName(take + suffix, idx, start, end, rows, wid, "watch", seq).fileName());
        if (!tmp.renameTo(to)) { tmp.delete(); return false; }
        if (suffix.equals("-wrist")) status.wristRows += rows;
        lastWatchMs = System.currentTimeMillis();
        status.pending++;
        Plugins.emit();
        return true;
    }

    static void noteWatchPulse(int bpm) { status.watchBpm = bpm; lastWatchMs = System.currentTimeMillis(); Plugins.emit(); }

    /** Last time the Wear OS app was heard from (pulse or chunk). */
    static volatile long lastWatchMs;

    /** The Wear OS app's versionName, from its pulses (watch apps built from Dec 13 2026 send it). Empty until heard. */
    static volatile String watchVersion = "";
    static void noteWatchVersion(String v) { if (v != null && v.matches("[\\w .()+-]{1,40}")) watchVersion = v; }

    private String appVersionLine;
    /** "app 1.0 (2026121306)": sent with each ping so the server keeps which build recorded each Watch (docs/VERSIONS.md). */
    private String appVersion() {
        if (appVersionLine == null) {
            try { appVersionLine = "app " + getPackageManager().getPackageInfo(getPackageName(), 0).versionName; }
            catch (Exception e) { appVersionLine = "app ?"; }
        }
        return appVersionLine;
    }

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
            b.put("version", appVersion());
            if (wearLive && !watchVersion.isEmpty()) b.put("watch_version", "watch " + watchVersion);
            return b.toString();
        } catch (Exception e) { return "{}"; }
    }

    // ---------- chunks on disk ----------

    /** The account's tokens were all revoked: chunks waiting to upload can never go, so they are dropped
     *  (spec consumer-ready/specs/apps-android-ios.md item 6). Returns how many files went. */
    static int dropPending(Context ctx) {
        int n = 0;
        File d = new File(ctx.getFilesDir(), "wire-out");
        for (File dir : new File[] { d, new File(d, "rejected") }) {
            File[] fs = dir.listFiles((x, name) -> name.endsWith(".csv"));
            if (fs != null) for (File f : fs) if (f.delete()) n++;
        }
        status.pending = 0; status.consentNeeded = false; status.lastError = "";
        return n;
    }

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

    /** Network thread. One pass over the folder, oldest first. Nothing is deleted before the server says 200. */
    private void uploadPending() {
        if (server.isEmpty()) return;
        for (File f : pendingFiles()) {
            ChunkName n = ChunkName.parse(f.getName());
            if (n == null) { park(f); continue; }   // not a name we wrote: set it aside, never delete
            try {
                int code = postChunk(server, token, f, n.take, String.valueOf(n.idx), String.valueOf(n.start), String.valueOf(n.end), String.valueOf(n.rows), n.wid, n.source, n.seq);
                if (code == 200) { f.delete(); status.sent++; status.consentNeeded = false; if (isUploadNote(status.lastError)) status.lastError = ""; }
                else if (code == CONSENT_NEEDED) { status.consentNeeded = true; status.lastError = "Finish the consent step in Scenapse. Your recording is kept on the phone."; break; }
                else if (code == 401) { status.lastError = "Signed out. Sign in again; your recording is kept on the phone."; break; }
                else if (code >= 400 && code < 500 && code != 408 && code != 429) {
                    // Never delete a recording. Park it and retry later without the Watch id (the server attaches by time).
                    status.lastError = "Server refused a chunk (" + code + "). It is kept on the phone.";
                    if (health != null) health.add(System.currentTimeMillis(), "chunk-refused", code + " " + f.getName());
                    if (!park(f)) break;
                }
                else { status.lastError = "Server busy (" + code + "). Will retry."; break; }
            } catch (Exception ex) {
                status.lastError = "Offline. Chunks are kept and sent when the connection is back.";
                break;
            }
        }
        retryRejected();
        status.pending = pendingFiles().length + rejectedFiles().length;
        Plugins.emit();
    }

    private static boolean isUploadNote(String e) {
        return e.startsWith("Finish the consent") || e.startsWith("Offline") || e.startsWith("Server busy") || e.startsWith("Server refused") || e.startsWith("Signed out");
    }

    private boolean park(File f) {
        File rj = new File(outDir(), "rejected");
        rj.mkdirs();
        return f.renameTo(new File(rj, f.getName()));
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
            ChunkName n = ChunkName.parse(f.getName());
            if (n == null) continue;
            try {
                int code = postChunk(server, token, f, n.take, String.valueOf(n.idx), String.valueOf(n.start), String.valueOf(n.end), String.valueOf(n.rows), -1, n.source, n.seq);
                if (code == 200) { f.delete(); status.sent++; }
                else if (code == CONSENT_NEEDED || code == 401 || code >= 500 || code == 408 || code == 429) break;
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
                long t0 = epochNow();
                int code = c.getResponseCode();
                ByteArrayOutputStream bo = new ByteArrayOutputStream();
                try (InputStream in = c.getInputStream()) {
                    byte[] tmp = new byte[512];
                    int n;
                    while ((n = in.read(tmp)) > 0) bo.write(tmp, 0, n);
                }
                long t1 = epochNow();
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
        if (code == 403) {   // consent enforcement: keep the chunk, it goes once the consent step is done
            try (InputStream es = c.getErrorStream()) {
                if (es != null) {
                    ByteArrayOutputStream eb = new ByteArrayOutputStream();
                    byte[] t = new byte[2048]; int k;
                    while ((k = es.read(t)) > 0 && eb.size() < 8192) eb.write(t, 0, k);
                    if (eb.toString("UTF-8").contains("consent_needed")) code = CONSENT_NEEDED;
                }
            } catch (Exception ignored) { }
        }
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
            Alerts.handle(this, d);   // "Your REelVIEW is ready": only when the viewer opted in (server and client both check)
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
                if ((closedFor > END_MIN_MS && setDown) || closedFor > END_MAX_MS) io.post(() -> finish("film ended"));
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
        synchronized (hrLock) {
            if (gatt != null) { try { gatt.disconnect(); gatt.close(); } catch (Exception ignored) {} gatt = null; }
        }
        status.headOn = false;
        status.hrState = "off";
        knock = null; prox = null; knockUntil = 0; status.knockWaiting = false;
        if (knockLog != null) { try { knockLog.close(); } catch (Exception ignored) {} knockLog = null; }
    }

    /** The Watch is over (the viewer ended it, or the film did). Disk thread. */
    private void finish(String why) {
        if (!status.on) return;
        status.on = false;
        closeExtras();
        WearBridge.tellWatch(this, WearBridge.PATH_STOP, status.take);
        h.removeCallbacksAndMessages(null);
        io.removeCallbacksAndMessages(null);
        net.removeCallbacksAndMessages(null);
        rotateAll();
        sess.active = false;
        Session.clear(sessionFile(this));   // ended on purpose: nothing to resume
        sessionBootToEpoch = 0;
        health.add(System.currentTimeMillis(), "end", why + "; " + status.rows + " rows; " + gapMeter.gaps() + " gaps, " + gapMeter.totalMs() + " ms; "
            + status.sensorRestarts + " sensor restarts; " + status.resumes + " resumes; " + String.format(Locale.US, "%.1f", gapMeter.hz()) + " Hz");
        Plugins.emit();
        // give the watch a few seconds to send its last chunk, then upload everything
        io.postDelayed(() -> net.post(() -> {
            uploadPending();
            Plugins.emit();
            if (lock != null && lock.isHeld()) lock.release();
            ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
            stopSelf();
            thread.quitSafely();
            ioThread.quitSafely();
            netThread.quitSafely();
        }), 6_000);
    }

    @Override
    public void onDestroy() {
        if (status.on) {
            // Android is taking the service away mid-Watch. Put every reading on disk and leave the Watch
            // saved: the restart (or the next time the app opens) carries the same take on.
            try { for (Journal j : streams) j.sync(); } catch (Exception ignored) { }
            try { saveSession(); } catch (Exception ignored) { }
            if (health != null) health.add(System.currentTimeMillis(), "service-destroyed", "mid-Watch");
            closeExtras();
            status.on = false;
            sessionBootToEpoch = 0;
            Plugins.emit();
            if (thread != null) thread.quitSafely();
            if (ioThread != null) ioThread.quitSafely();
            if (netThread != null) netThread.quitSafely();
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
