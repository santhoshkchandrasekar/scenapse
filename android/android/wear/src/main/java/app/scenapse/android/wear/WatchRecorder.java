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
import java.util.Locale;

/**
 * Watch side recorder: pulse (wake-up heart-rate sensor, so it keeps coming with the screen off, as
 * Samsung's Galaxy Watch guide recommends) and wrist motion (accelerometer, 50 Hz) for the AI core's
 * wrist reactions (jolt, hand to face, clap, tapping along, reach). Every 30 s each stream becomes a
 * CSV chunk that is saved on the watch and sent to the phone; a chunk is deleted only once sent.
 */
public class WatchRecorder extends Service implements SensorEventListener {

    static final String ACTION_START = "app.scenapse.android.wear.START";
    static final String ACTION_STOP = "app.scenapse.android.wear.STOP";
    static final String EXTRA_TAKE = "take";
    static final String PATH_CHUNK = "/wire/chunk";
    static final String PATH_PULSE = "/wire/pulse";
    private static final long FLUSH_MS = 30_000;

    static volatile boolean on;
    static volatile int lastBpm;
    static volatile String lastNote = "";

    private SensorManager sm;
    private PowerManager.WakeLock lock;
    private HandlerThread thread;
    private Handler h;
    private long bootToEpoch;

    private final StringBuilder hrBuf = new StringBuilder();
    private final StringBuilder wrBuf = new StringBuilder();
    private long hrStart = -1, hrEnd, wrStart = -1, wrEnd;
    private int hrRows, wrRows, idx;
    private long lastPulseSent;

    @Override public IBinder onBind(Intent i) { return null; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            if (h != null) h.post(this::finish); else stopSelf();
            return START_NOT_STICKY;
        }
        if (on) return START_NOT_STICKY;
        try {
            foreground();
        } catch (Exception refused) {
            // Started from the background without background body-sensor access: ask for a tap instead
            PhoneListener.askForTap(this);
            stopSelf();
            return START_NOT_STICKY;
        }
        begin();
        return START_NOT_STICKY;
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

    private void begin() {
        on = true;
        lastNote = "";
        thread = new HandlerThread("wire-watch");
        thread.start();
        h = new Handler(thread.getLooper());
        lock = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "scenapse:watch");
        lock.acquire(4 * 60 * 60 * 1000L);
        bootToEpoch = System.currentTimeMillis() - SystemClock.elapsedRealtime();
        sm = getSystemService(SensorManager.class);
        // the wake-up variant keeps delivering with the screen off; fall back to the normal one
        Sensor hr = sm.getDefaultSensor(Sensor.TYPE_HEART_RATE, true);
        if (hr == null) hr = sm.getDefaultSensor(Sensor.TYPE_HEART_RATE);
        Sensor acc = sm.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
        if (hr != null) sm.registerListener(this, hr, SensorManager.SENSOR_DELAY_NORMAL, 0, h);
        else lastNote = "No heart-rate sensor on this watch";
        if (acc != null) sm.registerListener(this, acc, 20_000, 0, h); // 50 Hz
        h.postDelayed(tick, FLUSH_MS);
    }

    private final Runnable tick = new Runnable() {
        @Override public void run() {
            flush();
            sendPending();
            if (on) h.postDelayed(this, FLUSH_MS);
        }
    };

    @Override
    public void onSensorChanged(SensorEvent e) {
        long ms = e.timestamp / 1_000_000L + bootToEpoch;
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
        }
    }

    @Override public void onAccuracyChanged(Sensor s, int a) {}

    private static String f3(float v) { return String.format(Locale.US, "%.3f", v); }

    private File dir() { File d = new File(getFilesDir(), "wire-out"); if (!d.exists()) d.mkdirs(); return d; }

    /** Same pulse columns as the phone's Bluetooth stream (accuracy goes where sensor contact goes). */
    private void flush() {
        if (hrRows > 0) { save("-whr", "epoch_ms,hr_bpm,rr_ms,sensor_contact\n" + hrBuf, hrRows, hrStart, hrEnd); hrBuf.setLength(0); hrRows = 0; hrStart = -1; }
        if (wrRows > 0) { save("-wrist", "epoch_ms,ax,ay,az\n" + wrBuf, wrRows, wrStart, wrEnd); wrBuf.setLength(0); wrRows = 0; wrStart = -1; }
    }

    /** idx_suffix_start_end_rows.csv */
    private void save(String suffix, String csv, int rows, long start, long end) {
        String name = String.format(Locale.US, "%05d_%s_%d_%d_%d.csv", idx++, suffix, start, end, rows);
        try (OutputStream o = new FileOutputStream(new File(dir(), name))) { o.write(csv.getBytes(StandardCharsets.UTF_8)); }
        catch (Exception ignored) {}
    }

    private void sendPending() {
        File[] files = dir().listFiles((d, n) -> n.endsWith(".csv"));
        if (files == null || files.length == 0) return;
        Arrays.sort(files);
        List<Node> nodes;
        try { nodes = com.google.android.gms.tasks.Tasks.await(Wearable.getNodeClient(this).getConnectedNodes()); }
        catch (Exception ex) { lastNote = "Phone not reachable. Saving on the watch."; return; }
        if (nodes.isEmpty()) { lastNote = "Phone not reachable. Saving on the watch."; return; }
        for (File f : files) {
            try {
                String[] p = f.getName().replace(".csv", "").split("_");
                byte[] csv = readAll(f);
                byte[] sfx = p[1].getBytes(StandardCharsets.UTF_8);
                ByteBuffer b = ByteBuffer.allocate(4 + 8 + 8 + 4 + 2 + sfx.length + csv.length);
                b.putInt(Integer.parseInt(p[0])).putLong(Long.parseLong(p[2])).putLong(Long.parseLong(p[3])).putInt(Integer.parseInt(p[4]));
                b.putShort((short) sfx.length).put(sfx).put(csv);
                com.google.android.gms.tasks.Tasks.await(Wearable.getMessageClient(this).sendMessage(nodes.get(0).getId(), PATH_CHUNK, b.array()));
                f.delete();
                lastNote = "";
            } catch (Exception ex) {
                lastNote = "Phone not reachable. Saving on the watch.";
                return;
            }
        }
    }

    private void sendPulse(int bpm) {
        Wearable.getNodeClient(this).getConnectedNodes().addOnSuccessListener(nodes -> {
            for (Node n : nodes) Wearable.getMessageClient(this).sendMessage(n.getId(), PATH_PULSE, ByteBuffer.allocate(4).putInt(bpm).array());
        });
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

    private void finish() {
        if (!on) return;
        on = false;
        if (sm != null) sm.unregisterListener(this);
        h.removeCallbacksAndMessages(null);
        flush();
        sendPending();
        if (lock != null && lock.isHeld()) lock.release();
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
        thread.quitSafely();
    }

    @Override
    public void onDestroy() {
        if (on) { on = false; if (sm != null) sm.unregisterListener(this); flush(); }
        if (lock != null && lock.isHeld()) lock.release();
        super.onDestroy();
    }

    static void start(Context c) { c.startForegroundService(new Intent(c, WatchRecorder.class).setAction(ACTION_START)); }
    static void stop(Context c) { c.startService(new Intent(c, WatchRecorder.class).setAction(ACTION_STOP)); }
}
