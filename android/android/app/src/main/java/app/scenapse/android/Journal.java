package app.scenapse.android;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.RandomAccessFile;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

/**
 * One CSV stream that reaches the disk as it is recorded, so a killed app loses seconds, not a chunk.
 *
 *   row()     adds a reading to a small buffer in memory (sensor thread, never blocks on the disk)
 *   sync()    every 2 s: appends the buffer to an open ".part" file
 *   rotate()  every 30 s: closes the part and renames it to a finished chunk (see ChunkName)
 *   recover() at start: any part left by a killed process becomes a chunk
 *
 * A reading is dropped in one case only: the disk refuses writes for so long that the buffer passes
 * MAX_BUF (about 20 minutes of motion); the oldest rows go first and are counted in dropped.
 * Plain Java: unit-tested off device.
 */
class Journal {
    /** Hands out the per-stream upload seq. Called only when a chunk is really produced. */
    interface Seq { long next(String source); }

    static final int MAX_BUF = 16 << 20;

    final String source, suffix, header;
    private final File openDir, outDir;
    private String take = "";
    private int idx;
    private StringBuilder buf = new StringBuilder(1 << 16);
    private long start = -1, end = -1;   // of the whole open part: on disk plus in the buffer
    private int rows;
    private File part;
    private boolean partStarted;         // the header is on disk
    private volatile long dropped;
    private volatile String lastError = "";

    Journal(File openDir, File outDir, String source, String suffix, String header) {
        this.openDir = openDir; this.outDir = outDir;
        this.source = source; this.suffix = suffix; this.header = header;
    }

    synchronized void open(String take, int idx) {
        this.take = take;
        this.idx = idx;
        buf = new StringBuilder(1 << 16);
        start = end = -1; rows = 0;
        part = null; partStarted = false;
    }

    synchronized void row(long ms, String rest) {
        if (start < 0) start = ms;
        end = ms;
        buf.append(ms).append(',').append(rest).append('\n');
        rows++;
        if (buf.length() > MAX_BUF) {
            // the disk has been refusing writes for a long time: let the oldest half go, whole lines only
            int cut = buf.indexOf("\n", buf.length() / 2) + 1;
            int lost = 0;
            for (int i = 0; i < cut; i++) if (buf.charAt(i) == '\n') lost++;
            buf.delete(0, cut);
            rows -= lost;
            dropped += lost;
            start = partStarted ? start : firstMs(buf);
        }
    }

    private static long firstMs(CharSequence s) {
        int c = 0;
        while (c < s.length() && s.charAt(c) != ',') c++;
        try { return Long.parseLong(s.subSequence(0, c).toString()); } catch (NumberFormatException e) { return -1; }
    }

    synchronized int rows() { return rows; }
    synchronized int idx() { return idx; }
    long dropped() { return dropped; }
    String lastError() { return lastError; }

    /** The disk write. Overridden in tests to fail on purpose. */
    void append(File f, byte[] bytes) throws IOException {
        try (RandomAccessFile raf = new RandomAccessFile(f, "rw")) {
            long len = raf.length();
            try {
                raf.seek(len);
                raf.write(bytes);
            } catch (IOException e) {
                // a half-written tail would be recorded twice on the retry: cut it off again
                try { raf.setLength(len); } catch (IOException ignored) { }
                throw e;
            }
        }
    }

    /** Moves the buffer to the part file. @return false when the disk refused; the rows stay in memory. */
    synchronized boolean sync() {
        if (buf.length() == 0) return true;
        try {
            if (part == null) {
                if (!openDir.exists() && !openDir.mkdirs() && !openDir.exists()) throw new IOException("no folder");
                part = new File(openDir, take + suffix + "_" + idx + "_" + source + ".part");
            }
            String text = partStarted ? buf.toString() : header + buf;
            append(part, text.getBytes(StandardCharsets.UTF_8));
            partStarted = true;
            buf.setLength(0);
            lastError = "";
            return true;
        } catch (IOException | RuntimeException e) {
            lastError = String.valueOf(e.getMessage());
            return false;
        }
    }

    /**
     * Finishes the open part as a chunk file in outDir.
     * @return the chunk, or null when there was nothing to write or the disk refused (rows are kept).
     */
    synchronized File rotate(long wid, Seq seqs) {
        if (rows == 0) return null;
        if (!sync() || part == null) return null;
        if (!outDir.exists() && !outDir.mkdirs() && !outDir.exists()) { lastError = "no folder"; return null; }
        long seq = seqs.next(source);
        File to = new File(outDir, new ChunkName(take + suffix, idx, start, end, rows, wid, source, seq).fileName());
        if (!part.renameTo(to)) { lastError = "rename failed"; return null; }
        idx++;
        start = end = -1; rows = 0;
        part = null; partStarted = false;
        return to;
    }

    /**
     * Turns every part file left by a killed process into a chunk. A torn last line (the process died
     * mid-write) is cut off; nothing else is touched.
     * @return next free idx for each take+suffix that had a part, so a resumed Watch never reuses one.
     */
    static Map<String, Integer> recover(File openDir, File outDir, Seq seqs, String sessionTake, long sessionWid) {
        Map<String, Integer> next = new HashMap<>();
        File[] parts = openDir.listFiles((d, n) -> n.endsWith(".part"));
        if (parts == null) return next;
        if (!outDir.exists()) outDir.mkdirs();
        for (File f : parts) {
            String[] p = f.getName().substring(0, f.getName().length() - 5).split("_", -1);
            int idx;
            try { idx = p.length == 3 ? Integer.parseInt(p[1]) : -1; } catch (NumberFormatException e) { idx = -1; }
            if (idx < 0 || !p[0].matches("[A-Za-z0-9-]+") || !p[2].matches("[a-z]{1,12}")) continue; // not ours: leave it
            long first = -1, last = -1, good = 0;
            int rows = 0;
            boolean torn = false;
            try (BufferedReader r = new BufferedReader(new InputStreamReader(new FileInputStream(f), StandardCharsets.UTF_8), 1 << 16)) {
                StringBuilder line = new StringBuilder(128);
                long pos = 0;
                boolean headerSeen = false;
                int c;
                while ((c = r.read()) >= 0) {
                    pos += c < 0x80 ? 1 : (c < 0x800 ? 2 : 3);
                    if (c != '\n') { line.append((char) c); continue; }
                    if (!headerSeen) headerSeen = true;
                    else {
                        long ms = firstMs(line);
                        if (ms > 0) { if (first < 0) first = ms; last = ms; rows++; }
                    }
                    good = pos;
                    line.setLength(0);
                }
                torn = line.length() > 0;
            } catch (IOException e) {
                continue; // unreadable now: try again at the next start
            }
            if (rows == 0) { f.delete(); continue; } // a header at most: no readings in it
            if (torn) {
                try (RandomAccessFile raf = new RandomAccessFile(f, "rw")) { raf.setLength(good); }
                catch (IOException e) { continue; }
            }
            long wid = p[0].startsWith(sessionTake) && !sessionTake.isEmpty() ? sessionWid : -1;
            long seq = seqs.next(p[2]);
            File to = new File(outDir, new ChunkName(p[0], idx, first, last, rows, wid, p[2], seq).fileName());
            if (f.renameTo(to)) {
                Integer n = next.get(p[0]);
                if (n == null || n <= idx) next.put(p[0], idx + 1);
            }
        }
        return next;
    }
}
