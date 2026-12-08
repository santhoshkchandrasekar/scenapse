package app.scenapse.android;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;
import java.util.Properties;

/**
 * The Watch being recorded, saved on disk so that a killed and restarted app carries on with the
 * same take, the same chunk numbers and the same clock instead of starting a second recording.
 * Saved in the no-backup folder (it holds the sign-in token). Plain Java: unit-tested off device.
 */
final class Session {
    /** A saved session older than this is not resumed: the film is over. */
    static final long RESUME_MAX_MS = 3 * 60 * 60_000L;

    boolean active;
    String take = "", server = "", token = "";
    long fixedWatchId = -1, liveWatchId = -1;
    long startedMs, lastAliveMs;
    long bootToEpoch;        // epoch ms at boot as fixed when the Watch began: every row uses it
    long elapsedAtSave;      // SystemClock.elapsedRealtime() at the last save: smaller now = the phone rebooted
    boolean sawWatch, armed;
    int resumes;
    final Map<String, Integer> idx = new HashMap<>();   // next chunk idx per stream suffix ("" = phone motion)

    long watchId() { return fixedWatchId > 0 ? fixedWatchId : liveWatchId; }

    boolean resumable(long nowMs) {
        return active && !take.isEmpty() && !server.isEmpty() && !token.isEmpty()
            && nowMs - lastAliveMs >= -60_000 && nowMs - lastAliveMs < RESUME_MAX_MS;
    }

    /** Written to a temp file, forced to disk, then renamed: a kill mid-save leaves the old file whole. */
    synchronized boolean save(File f) {
        Properties p = new Properties();
        p.setProperty("active", String.valueOf(active));
        p.setProperty("take", take);
        p.setProperty("server", server);
        p.setProperty("token", token);
        p.setProperty("fixedWatchId", String.valueOf(fixedWatchId));
        p.setProperty("liveWatchId", String.valueOf(liveWatchId));
        p.setProperty("startedMs", String.valueOf(startedMs));
        p.setProperty("lastAliveMs", String.valueOf(lastAliveMs));
        p.setProperty("bootToEpoch", String.valueOf(bootToEpoch));
        p.setProperty("elapsedAtSave", String.valueOf(elapsedAtSave));
        p.setProperty("sawWatch", String.valueOf(sawWatch));
        p.setProperty("armed", String.valueOf(armed));
        p.setProperty("resumes", String.valueOf(resumes));
        for (Map.Entry<String, Integer> e : idx.entrySet()) p.setProperty("idx." + e.getKey(), String.valueOf(e.getValue()));
        File tmp = new File(f.getPath() + ".tmp");
        try {
            File dir = f.getParentFile();
            if (dir != null && !dir.exists()) dir.mkdirs();
            try (FileOutputStream o = new FileOutputStream(tmp)) {
                p.store(o, null);
                o.flush();
                o.getFD().sync();
            }
            return tmp.renameTo(f);
        } catch (Exception e) {
            return false;
        }
    }

    /** @return null when there is no usable file. Never throws. */
    static Session load(File f) {
        if (f == null || !f.isFile()) return null;
        Properties p = new Properties();
        try (InputStream in = new FileInputStream(f)) { p.load(in); } catch (Exception e) { return null; }
        try {
            Session s = new Session();
            s.active = Boolean.parseBoolean(p.getProperty("active", "false"));
            s.take = p.getProperty("take", "");
            s.server = p.getProperty("server", "");
            s.token = p.getProperty("token", "");
            s.fixedWatchId = Long.parseLong(p.getProperty("fixedWatchId", "-1"));
            s.liveWatchId = Long.parseLong(p.getProperty("liveWatchId", "-1"));
            s.startedMs = Long.parseLong(p.getProperty("startedMs", "0"));
            s.lastAliveMs = Long.parseLong(p.getProperty("lastAliveMs", "0"));
            s.bootToEpoch = Long.parseLong(p.getProperty("bootToEpoch", "0"));
            s.elapsedAtSave = Long.parseLong(p.getProperty("elapsedAtSave", "0"));
            s.sawWatch = Boolean.parseBoolean(p.getProperty("sawWatch", "false"));
            s.armed = Boolean.parseBoolean(p.getProperty("armed", "false"));
            s.resumes = Integer.parseInt(p.getProperty("resumes", "0"));
            for (String k : p.stringPropertyNames())
                if (k.startsWith("idx.")) s.idx.put(k.substring(4), Integer.parseInt(p.getProperty(k)));
            if (!s.take.matches("[A-Za-z0-9]{6,40}")) return null;
            return s;
        } catch (NumberFormatException e) {
            return null;
        }
    }

    static void clear(File f) {
        if (f != null) { f.delete(); new File(f.getPath() + ".tmp").delete(); }
    }
}
