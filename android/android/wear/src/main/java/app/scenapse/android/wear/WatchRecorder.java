package app.scenapse.android.wear;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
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
import com.google.android.gms.wearable.Node;
import com.google.android.gms.wearable.Wearable;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.List;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.TimeUnit;

/**
 * Watch side recorder: pulse (wake-up heart-rate sensor, so it keeps coming with the screen off, as
 * Samsung's Galaxy Watch guide recommends) and wrist motion (accelerometer, 50 Hz) for the AI core's
 * wrist reactions (jolt, hand to face, clap, tapping along, reach). Every 30 s each stream becomes a
 * CSV chunk that is saved on the watch and sent to the phone.
 *
 * Built to lose nothing (Dec 7 2026 hardening):
 *   - a chunk is deleted only after the phone has answered /wire/ack for it (Wear OS messages are best
 *     effort with no retry); an unanswered chunk is sent again every minute, also after a restart.
 *   - chunks are numbered by one counter that never restarts, so a watch app that was killed and came
 *     back can never overwrite an earlier chunk on the server.
 *   - sending runs on its own thread: a phone out of reach cannot hold up a sensor reading.
 *   - a chunk stays under the 100 KB that a Wear OS message can carry (it is cut early when it grows).
 *   - a write that fails keeps the readings in memory; a restart by Android (START_STICKY) carries on.
 *   - the phone's heartbeat (/wire/start every 30 s) starts a watch that missed the first message; a
 *     watch that hears nothing from the phone for 30 minutes stops by itself.
 */
public class WatchRecorder extends Service implements SensorEventListener {

    static final String ACTION_START = "app.scenapse.android.wear.START";
    static final String ACTION_STOP = "app.scenapse.android.wear.STOP";
    static final String EXTRA_TAKE = "take";
    static final String PATH_CHUNK = "/wire/chunk";
    static final String PATH_PULSE = "/wire/pulse";
    private static final long FLUSH_MS = 30_000;
    private static final int MAX_CHUNK_CHARS = 60_000;          // a Wear OS message carries less than 100 KB
    private static final long RESEND_MS = 60_000;
    private static final long PHONE_SILENT_MS = 30 * 60_000;
    private static final long MAX_RUN_MS = (long) (4.5 * 3600_000);
    private static final String PREFS = "wire";

    static volatile boolean on;
    static volatile int lastBpm;
    static volatile String lastNote = "";
    /** elapsedRealtime of the last word from the phone (start heartbeat or an acknowledgement). */
    static volatile long lastPhoneAt;
    private static volatile WatchRecorder self;

    private SensorManager sm;
    private Sensor hrS, accS;
    private PowerManager.WakeLock lock;
    private HandlerThread thread, sendThread;
    private Handler h;      // sensors and files
    private Handler send;   // talking to the phone
    private long bootToEpoch;
    private long tsFixNs = Long.MIN_VALUE;
    private long startedAt;
    private volatile long lastAccAt;
    private long lastWristTry;

    private final StringBuilder hrBuf = new StringBuilder();
    private final StringBuilder wrBuf = new StringBuilder();
    private long hrStart = -1, hrEnd, wrStart = -1, wrEnd;
    private int hrRows, wrRows;
    private long lastPulseSent;
    private final Map<String, Long> sentAt = new HashMap<>();   // send thread only

    @Override public IBinder onBind(Intent i) { return null; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            if (h != null && on) h.post(this::finish);
            else { getSharedPreferences(PREFS, MODE_PRIVATE).edit().putBoolean("on", false).apply(); stopSelf(); }
            return START_NOT_STICKY;
        }
        if (on) return START_STICKY;
        if (intent == null) {
            // Android restarted the service after killing the app: carry on only if a recording was running
            android.content.SharedPreferences p = getSharedPreferences(PREFS, MODE_PRIVATE);
            if (!p.getBoolean("on", false) || System.currentTimeMillis() - p.getLong("since", 0) > MAX_RUN_MS) { stopSelf(); return START_NOT_STICKY; }
        }
        try {
            foreground();
        } catch (Exception refused) {
            // Started from the background without background body-sensor access: ask for a tap instead
            PhoneListener.askForTap(this);
            stopSelf();
            return START_NOT_STICKY;
        }
        begin(intent == null);
        return START_STICKY;
    }

    private void foreground() {
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm.getNotificationChannel("wire") == null)
            nm.createNotificationChannel(new NotificationChannel("wire", "WIREd recording", NotificationManager.IMPORTANCE_LOW));
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, WireActivity.class), PendingIntent.FLAG_IMMUTABLE);
        Notification n = new Notification.Builder(this, "wire")
            .setSmallIcon(R.drawable.ic_wire)
            .setContentTitle("WIREd · Recording")
            .setContentText("Pulse and wrist")
            .setOngoing(true)
            .setContentIntent(open)
            .build();
        if (Build.VERSION.SDK_INT >= 34) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_HEALTH);
        else startForeground(1, n);
    }

    private void begin(boolean restarted) {
        on = true;
        self = this;
        lastNote = "";
        thread = new HandlerThread("wire-watch");
        thread.start();
        h = new Handler(thread.getLooper());
        sendThread = new HandlerThread("wire-watch-send");
        sendThread.start();
        send = new Handler(sendThread.getLooper());
        lock = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "scenapse:watch");
        lock.setReferenceCounted(false);
        lock.acquire(4 * 60 * 60 * 1000L);
        bootToEpoch = System.currentTimeMillis() - SystemClock.elapsedRealtime();
        startedAt = SystemClock.elapsedRealtime();
        lastPhoneAt = startedAt;
        lastAccAt = startedAt;
        android.content.SharedPreferences p = getSharedPreferences(PREFS, MODE_PRIVATE);
        if (!restarted) p.edit().putBoolean("on", true).putLong("since", System.currentTimeMillis()).apply();
        sm = getSystemService(SensorManager.class);
        // the wake-up variant keeps delivering with the screen off; fall back to the normal one
        hrS = sm.getDefaultSensor(Sensor.TYPE_HEART_RATE, true);
        if (hrS == null) hrS = sm.getDefaultSensor(Sensor.TYPE_HEART_RATE);
        accS = sm.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
        if (hrS == null) lastNote = "No heart-rate sensor on this watch";
        if (!pulseOk(this)) { hrS = null; lastNote = "Pulse is off (your choice). Recording motion only."; }
        register();
        h.postDelayed(tick, FLUSH_MS);
        h.postDelayed(watchdog, 5_000);
        send.post(this::sendPending);   // anything an earlier Watch left behind
    }

    private void register() {
        if (hrS != null) sm.registerListener(this, hrS, SensorManager.SENSOR_DELAY_NORMAL, 0, h);
        if (accS != null) sm.registerListener(this, accS, 20_000, 0, h); // 50 Hz
    }

    private final Runnable tick = new Runnable() {
        @Override public void run() {
            if (!on) return;
            flush();
            send.post(WatchRecorder.this::sendPending);
            if (lock != null && !lock.isHeld()) lock.acquire(4 * 60 * 60 * 1000L);
            long up = SystemClock.elapsedRealtime();
            if (up - startedAt > MAX_RUN_MS || up - lastPhoneAt > PHONE_SILENT_MS) { finish(); return; }
            h.postDelayed(this, FLUSH_MS);
        }
    };

    /** The wrist sensor went quiet for 5 s: register again. */
    private final Runnable watchdog = new Runnable() {
        @Override public void run() {
            if (!on) return;
            long up = SystemClock.elapsedRealtime();
            if (accS != null && up - lastAccAt > 5_000) {
                try { sm.unregisterListener(WatchRecorder.this); register(); } catch (Exception ignored) { }
                lastAccAt = up;
            }
            h.postDelayed(this, 5_000);
        }
    };

    @Override
    public void onSensorChanged(SensorEvent e) {
        if (tsFixNs == Long.MIN_VALUE) {
            long d = SystemClock.elapsedRealtimeNanos() - e.timestamp;
            tsFixNs = Math.abs(d) < 5_000_000_000L ? 0 : d;   // a watch that stamps readings with another clock
        }
        long ms = (e.timestamp + tsFixNs) / 1_000_000L + bootToEpoch;
        if (e.sensor.getType() == Sensor.TYPE_HEART_RATE) {
            int bpm = Math.round(e.values[0]);
            if (bpm <= 0) return; // 0 = not worn or no reading yet
            if (hrStart < 0) hrStart = ms;
            hrEnd = ms;
            hrBuf.append(ms).append(',').append(bpm).append(",,").append(e.accuracy).append('\n');
            hrRows++;
            lastBpm = bpm;
            if (ms - lastPulseSent > 10_000) { lastPulseSent = ms; sendPulse(bpm); }
        } else if (e.sensor.getType() == Sensor.TYPE_ACCELEROMETER) {
            if (wrStart < 0) wrStart = ms;
            wrEnd = ms;
            wrBuf.append(ms).append(',').append(f3(e.values[0])).append(',').append(f3(e.values[1])).append(',').append(f3(e.values[2])).append('\n');
            wrRows++;
            lastAccAt = SystemClock.elapsedRealtime();
            if (wrBuf.length() > MAX_CHUNK_CHARS && lastAccAt - lastWristTry > 2_000) { lastWristTry = lastAccAt; flushWrist(); } // a watch that samples faster than asked
        }
    }

    @Override public void onAccuracyChanged(Sensor s, int a) {}

    private static String f3(float v) { return String.format(Locale.US, "%.3f", v); }

    private File dir() { File d = new File(getFilesDir(), "wire-out"); if (!d.exists()) d.mkdirs(); return d; }

    /** Same pulse columns as the phone's Bluetooth stream (accuracy goes where sensor contact goes). */
    private void flush() {
        if (hrRows > 0 && save("-whr", "epoch_ms,hr_bpm,rr_ms,sensor_contact\n" + hrBuf, hrRows, hrStart, hrEnd)) { hrBuf.setLength(0); hrRows = 0; hrStart = -1; }
        flushWrist();
    }

    private void flushWrist() {
        if (wrRows > 0 && save("-wrist", "epoch_ms,ax,ay,az\n" + wrBuf, wrRows, wrStart, wrEnd)) { wrBuf.setLength(0); wrRows = 0; wrStart = -1; }
        else if (wrBuf.length() > 8 * MAX_CHUNK_CHARS * 8) {
            // the watch's storage has refused writes for about ten minutes: let the oldest half go
            int cut = wrBuf.indexOf("\n", wrBuf.length() / 2) + 1;
            int lost = 0;
            for (int i = 0; i < cut; i++) if (wrBuf.charAt(i) == '\n') lost++;
            wrBuf.delete(0, cut);
            wrRows -= lost;
            int c = wrBuf.indexOf(",");
            try { wrStart = Long.parseLong(wrBuf.substring(0, c)); } catch (Exception ignored) { }
            lastNote = "Watch storage is full";
        }
    }

    /** One counter for every chunk this watch ever writes: it survives restarts, so no number is used twice. */
    private synchronized int nextIdx() {
        android.content.SharedPreferences p = getSharedPreferences(PREFS, MODE_PRIVATE);
        int n = p.getInt("idx", 0);
        p.edit().putInt("idx", n + 1).commit();
        return n;
    }

    /** idx_suffix_start_end_rows.csv, written whole or not at all. @return false = keep the readings in memory. */
    private boolean save(String suffix, String csv, int rows, long start, long end) {
        String name = String.format(Locale.US, "%05d_%s_%d_%d_%d.csv", nextIdx(), suffix, start, end, rows);
        File tmp = new File(dir(), name + ".tmp");
        try (FileOutputStream o = new FileOutputStream(tmp)) { o.write(csv.getBytes(StandardCharsets.UTF_8)); o.flush(); }
        catch (Exception ex) { tmp.delete(); return false; }
        if (!tmp.renameTo(new File(dir(), name))) { tmp.delete(); return false; }
        return true;
    }

    /** Send thread. Sends every chunk the phone has not acknowledged (again after a minute). Deletes nothing. */
    private void sendPending() {
        File[] files = dir().listFiles((d, n) -> n.endsWith(".csv"));
        if (files == null || files.length == 0) return;
        Arrays.sort(files);
        List<Node> nodes;
        try { nodes = com.google.android.gms.tasks.Tasks.await(Wearable.getNodeClient(this).getConnectedNodes(), 10, TimeUnit.SECONDS); }
        catch (Exception ex) { lastNote = "Phone not reachable. Saving on the watch."; return; }
        if (nodes.isEmpty()) { lastNote = "Phone not reachable. Saving on the watch."; return; }
        long up = SystemClock.elapsedRealtime();
        for (File f : files) {
            Long at = sentAt.get(f.getName());
            if (at != null && up - at < RESEND_MS) continue;   // on its way: wait for the answer
            try {
                String[] p = f.getName().replace(".csv", "").split("_");
                byte[] csv = readAll(f);
                if (csv.length > 90_000) { split(f, p[1], new String(csv, StandardCharsets.UTF_8)); continue; } // the pieces go on the next pass
                byte[] sfx = p[1].getBytes(StandardCharsets.UTF_8);
                ByteBuffer b = ByteBuffer.allocate(4 + 8 + 8 + 4 + 2 + sfx.length + csv.length);
                b.putInt(Integer.parseInt(p[0])).putLong(Long.parseLong(p[2])).putLong(Long.parseLong(p[3])).putInt(Integer.parseInt(p[4]));
                b.putShort((short) sfx.length).put(sfx).put(csv);
                com.google.android.gms.tasks.Tasks.await(Wearable.getMessageClient(this).sendMessage(nodes.get(0).getId(), PATH_CHUNK, b.array()), 15, TimeUnit.SECONDS);
                sentAt.put(f.getName(), up);
                lastNote = "";
            } catch (NumberFormatException | ArrayIndexOutOfBoundsException bad) {
                // not a name we wrote: leave the file, skip it
            } catch (Exception ex) {
                lastNote = "Phone not reachable. Saving on the watch.";
                return;
            }
        }
    }

    /** A chunk too big for one Wear OS message (written after a long storage failure): cut it into pieces
     *  that fit, each a whole chunk with its own number, then remove the big one. */
    private void split(File big, String suffix, String csv) {
        int nl = csv.indexOf('\n');
        if (nl < 0) return;
        String header = csv.substring(0, nl + 1);
        int from = nl + 1;
        while (from < csv.length()) {
            int to = Math.min(csv.length(), from + MAX_CHUNK_CHARS);
            if (to < csv.length()) { to = csv.lastIndexOf('\n', to) + 1; if (to <= from) to = csv.indexOf('\n', from) + 1; if (to <= 0) to = csv.length(); }
            String part = csv.substring(from, to);
            int rows = 0;
            for (int i = 0; i < part.length(); i++) if (part.charAt(i) == '\n') rows++;
            long start, end;
            try {
                start = Long.parseLong(part.substring(0, part.indexOf(',')));
                int lastLine = part.lastIndexOf('\n', part.length() - 2) + 1;
                end = Long.parseLong(part.substring(lastLine, part.indexOf(',', lastLine)));
            } catch (Exception ex) { return; }   // not our format: leave the big file alone
            if (!save(suffix, header + part, rows, start, end)) return;   // no room: try again later, the big file stays
            from = to;
        }
        big.delete();   // every reading in it now lives in a piece
    }

    /** The phone has this chunk safely on its disk: now, and only now, the watch lets go of it. */
    static void acked(android.content.Context c, String name) {
        lastPhoneAt = SystemClock.elapsedRealtime();
        if (name == null || !name.matches("\\d{5,10}_-[a-z]{1,10}_\\d+_\\d+_\\d+\\.csv")) return;
        new File(new File(c.getFilesDir(), "wire-out"), name).delete();
    }

    /** The phone said "recording" again (its heartbeat). */
    static void heard() { lastPhoneAt = SystemClock.elapsedRealtime(); }

    private void sendPulse(int bpm) {
        // [int bpm][utf-8 versionName]: the name lets the phone report which watch build recorded (docs/VERSIONS.md).
        // Phone apps from before Dec 13 2026 read only the first 4 bytes, so they keep working.
        byte[] v = versionName().getBytes(StandardCharsets.UTF_8);
        byte[] msg = ByteBuffer.allocate(4 + v.length).putInt(bpm).put(v).array();
        Wearable.getNodeClient(this).getConnectedNodes().addOnSuccessListener(nodes -> {
            for (Node n : nodes) Wearable.getMessageClient(this).sendMessage(n.getId(), PATH_PULSE, msg);
        });
    }

    private String verName;
    /** This watch app's versionName, e.g. "1.0 (2026121306)" (CI stamps it; at most 40 characters are sent). */
    private String versionName() {
        if (verName == null) {
            try { verName = getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Exception e) { verName = ""; }
            if (verName == null || verName.length() > 40) verName = "";
        }
        return verName;
    }

    private static byte[] readAll(File f) throws Exception {
        try (InputStream in = new FileInputStream(f)) {
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            byte[] t = new byte[16384];
            int n;
            while ((n = in.read(t)) > 0) o.write(t, 0, n);
            return o.toByteArray();
        }
    }

    /** Sensor thread. */
    private void finish() {
        if (!on) return;
        on = false;
        getSharedPreferences(PREFS, MODE_PRIVATE).edit().putBoolean("on", false).apply();
        if (sm != null) sm.unregisterListener(this);
        h.removeCallbacksAndMessages(null);
        flush();
        // send what is left, wait a little for the phone's answers, then go
        send.post(() -> {
            sendPending();
            try { Thread.sleep(4_000); } catch (InterruptedException ignored) { }
            if (lock != null && lock.isHeld()) lock.release();
            stopForeground(STOP_FOREGROUND_REMOVE);
            stopSelf();
            thread.quitSafely();
            sendThread.quitSafely();
        });
    }

    @Override
    public void onDestroy() {
        // Killed mid-Watch: save what is in memory. "on" stays set in the prefs so the restart carries on.
        if (on) { on = false; if (sm != null) sm.unregisterListener(this); try { flush(); } catch (Exception ignored) { } }
        if (self == this) self = null;
        if (lock != null && lock.isHeld()) lock.release();
        super.onDestroy();
    }

    static boolean pulseOk(Context c) { return c.getSharedPreferences(PREFS, MODE_PRIVATE).getBoolean("pulse", true); }
    static void setPulse(Context c, boolean on) { c.getSharedPreferences(PREFS, MODE_PRIVATE).edit().putBoolean("pulse", on).apply(); }

    static void start(Context c) { c.startForegroundService(new Intent(c, WatchRecorder.class).setAction(ACTION_START)); }
    static void stop(Context c) { c.startService(new Intent(c, WatchRecorder.class).setAction(ACTION_STOP)); }
}
