package app.scenapse.android;

import java.io.File;
import java.io.FileOutputStream;
import java.io.RandomAccessFile;
import java.nio.charset.StandardCharsets;

/**
 * A small diary of what went wrong (and recovered) during a Watch: sensor stalls, restarts, lost
 * Bluetooth, full storage, calls, low battery. One CSV line per event: t_ms,event,detail.
 * Kept on the phone, shared from the app like the double tap log, and capped at MAX bytes
 * (the older half is dropped). Plain Java: unit-tested off device.
 */
final class HealthLog {
    static final int MAX = 256 * 1024;
    static final String HEADER = "t_ms,event,detail\n";
    private final File file;

    HealthLog(File file) { this.file = file; }

    synchronized void add(long ms, String event, String detail) {
        try {
            boolean fresh = !file.exists() || file.length() == 0;
            if (!fresh && file.length() > MAX) trim();
            try (FileOutputStream o = new FileOutputStream(file, true)) {
                if (fresh) o.write(HEADER.getBytes(StandardCharsets.UTF_8));
                String d = detail == null ? "" : detail.replace(',', ';').replace('\n', ' ');
                o.write((ms + "," + event + "," + d + "\n").getBytes(StandardCharsets.UTF_8));
            }
        } catch (Exception ignored) {
            // the diary must never be the thing that breaks a recording
        }
    }

    private void trim() throws Exception {
        byte[] keep;
        try (RandomAccessFile raf = new RandomAccessFile(file, "r")) {
            long from = raf.length() / 2;
            raf.seek(from);
            keep = new byte[(int) (raf.length() - from)];
            raf.readFully(keep);
        }
        int nl = 0;
        while (nl < keep.length && keep[nl] != '\n') nl++;
        try (FileOutputStream o = new FileOutputStream(file, false)) {
            o.write(HEADER.getBytes(StandardCharsets.UTF_8));
            if (nl + 1 < keep.length) o.write(keep, nl + 1, keep.length - nl - 1);
        }
    }

    synchronized String tail(int maxBytes) {
        try (RandomAccessFile raf = new RandomAccessFile(file, "r")) {
            long from = Math.max(0, raf.length() - maxBytes);
            raf.seek(from);
            byte[] b = new byte[(int) (raf.length() - from)];
            raf.readFully(b);
            String s = new String(b, StandardCharsets.UTF_8);
            if (from > 0) { int nl = s.indexOf('\n'); s = HEADER + (nl >= 0 ? s.substring(nl + 1) : ""); }
            return s;
        } catch (Exception e) {
            return "";
        }
    }
}
