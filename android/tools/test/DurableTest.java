package app.scenapse.android;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.List;
import java.util.Map;

/** Off-device tests for the durability helpers: Journal, ChunkName, Session, GapMeter, HealthLog. */
public class DurableTest {
    static int fails;
    static void check(String name, boolean ok) { System.out.println((ok ? "ok   " : "FAIL ") + name); if (!ok) fails++; }
    static final String H = "epoch_ms,ax,ay,az\n";
    static long seqN;
    static final Journal.Seq SEQ = s -> ++seqN;

    static File tmp() throws IOException { return Files.createTempDirectory("wire").toFile(); }
    static List<String> lines(File f) throws IOException { return Files.readAllLines(f.toPath(), StandardCharsets.UTF_8); }

    public static void main(String[] a) throws Exception {
        // ---- ChunkName ----
        ChunkName n = new ChunkName("abc123xyz-hr", 7, 1000, 2000, 30, 42, "watch", 9);
        ChunkName b = ChunkName.parse(n.fileName());
        check("name round trip", b != null && b.take.equals("abc123xyz-hr") && b.idx == 7 && b.start == 1000 && b.end == 2000 && b.rows == 30 && b.wid == 42 && b.source.equals("watch") && b.seq == 9);
        check("name old 6 fields", ChunkName.parse("abc123_00001_1_2_3_-1.csv") != null && ChunkName.parse("abc123_00001_1_2_3_-1.csv").source.equals("phone"));
        check("name garbage is null, not a crash", ChunkName.parse("a_b_c_d_e_f_g_h.csv") == null && ChunkName.parse("x.csv") == null && ChunkName.parse(null) == null && ChunkName.parse("abc123_1_1_2_3_-1_phone_zz.csv") == null);
        check("name big idx", ChunkName.parse(new ChunkName("t12345", 123456, 1, 2, 3, -1, "watch", 1).fileName()).idx == 123456);

        // ---- Journal: normal 30 s cycle ----
        File dir = tmp(), open = new File(dir, "open");
        Journal j = new Journal(open, dir, "phone", "", H);
        j.open("take01abc", 0);
        for (int i = 0; i < 200; i++) j.row(1000 + i * 10, "0.1,0.2,9.8");
        check("sync ok", j.sync());
        File part = new File(open, "take01abc_0_phone.part");
        check("part on disk after sync with header + 200 rows", part.isFile() && lines(part).size() == 201 && lines(part).get(0).equals("epoch_ms,ax,ay,az"));
        for (int i = 200; i < 300; i++) j.row(1000 + i * 10, "0.1,0.2,9.8");
        File c = j.rotate(55, SEQ);
        ChunkName cn = ChunkName.parse(c.getName());
        check("rotate names the chunk", cn != null && cn.rows == 300 && cn.start == 1000 && cn.end == 1000 + 299 * 10 && cn.idx == 0 && cn.wid == 55 && cn.seq == 1);
        check("chunk has every row once", lines(c).size() == 301 && !part.exists());
        check("empty rotate gives nothing and burns no seq", j.rotate(55, SEQ) == null && seqN == 1 && j.idx() == 1);

        // ---- Journal: the process dies (no rotate, torn last line) ----
        for (int i = 0; i < 150; i++) j.row(5000 + i * 10, "1,2,3");
        j.sync();
        for (int i = 150; i < 170; i++) j.row(5000 + i * 10, "1,2,3"); // these 0.2 s were still in memory: lost with the process
        File dead = new File(open, "take01abc_1_phone.part");
        try (FileOutputStream o = new FileOutputStream(dead, true)) { o.write("6500,1,".getBytes()); } // torn write
        Map<String, Integer> next = Journal.recover(open, dir, SEQ, "take01abc", 77);
        File rec = null;
        for (File f : dir.listFiles()) if (f.getName().startsWith("take01abc_00001_")) rec = f;
        ChunkName rn = rec == null ? null : ChunkName.parse(rec.getName());
        check("recover makes a chunk from the part", rn != null && rn.rows == 150 && rn.start == 5000 && rn.end == 5000 + 149 * 10 && rn.wid == 77 && rn.seq == 2);
        check("torn line cut, file ends with newline", lines(rec).size() == 151 && new String(Files.readAllBytes(rec.toPath())).endsWith("3\n"));
        check("recover reports next idx", next.get("take01abc") == 2 && open.listFiles().length == 0);

        // a part from another take gets no watch id; a header-only part is removed; foreign files stay
        Files.write(new File(open, "othertake-hr_4_watch.part").toPath(), "epoch_ms,hr_bpm,rr_ms,sensor_contact\n9000,70,,\n".getBytes());
        Files.write(new File(open, "emptytake_0_phone.part").toPath(), H.getBytes());
        Files.write(new File(open, "notes.txt").toPath(), "x".getBytes());
        Files.write(new File(open, "bad name.part").toPath(), "x".getBytes());
        next = Journal.recover(open, dir, SEQ, "take01abc", 77);
        boolean other = false;
        for (File f : dir.listFiles()) { ChunkName k = ChunkName.parse(f.getName()); if (k != null && k.take.equals("othertake-hr")) other = k.wid == -1 && k.rows == 1 && k.source.equals("watch") && k.idx == 4; }
        check("other take recovered without watch id", other && next.get("othertake-hr") == 5);
        check("empty part removed, foreign files untouched", !new File(open, "emptytake_0_phone.part").exists() && new File(open, "notes.txt").exists() && new File(open, "bad name.part").exists());

        // ---- Journal: the disk refuses writes (full), then comes back ----
        File d2 = tmp();
        final boolean[] full = { true };
        Journal fj = new Journal(new File(d2, "open"), d2, "phone", "", H) {
            @Override void append(File f, byte[] bytes) throws IOException { if (full[0]) throw new IOException("ENOSPC"); super.append(f, bytes); }
        };
        fj.open("take02abc", 3);
        for (int i = 0; i < 100; i++) fj.row(100 + i, "a");
        check("sync reports the failure", !fj.sync() && fj.lastError().contains("ENOSPC"));
        check("rotate keeps the rows when the disk is full", fj.rotate(1, SEQ) == null && fj.rows() == 100 && fj.idx() == 3);
        for (int i = 100; i < 150; i++) fj.row(100 + i, "a");
        full[0] = false;
        File fc = fj.rotate(1, SEQ);
        check("after space returns, one chunk holds all 150 rows", fc != null && lines(fc).size() == 151 && ChunkName.parse(fc.getName()).rows == 150 && ChunkName.parse(fc.getName()).start == 100);

        // half-written append is rolled back so the retry does not duplicate rows
        File d3 = tmp();
        final int[] mode = { 1 };
        Journal hj = new Journal(new File(d3, "open"), d3, "phone", "", H) {
            @Override void append(File f, byte[] bytes) throws IOException {
                if (mode[0] == 1) {
                    try (java.io.RandomAccessFile raf = new java.io.RandomAccessFile(f, "rw")) {
                        long len = raf.length(); raf.seek(len); raf.write(bytes, 0, bytes.length / 2); raf.setLength(len);
                    }
                    throw new IOException("ENOSPC");
                }
                super.append(f, bytes);
            }
        };
        hj.open("take03abc", 0);
        for (int i = 0; i < 40; i++) hj.row(i + 1, "b");
        hj.sync(); mode[0] = 0;
        File hc = hj.rotate(-1, SEQ);
        check("no duplicate rows after a failed half write", lines(hc).size() == 41);

        // ---- Journal: buffer cap ----
        File d4 = tmp();
        Journal cj = new Journal(new File(d4, "open"), d4, "phone", "", H) {
            @Override void append(File f, byte[] bytes) throws IOException { throw new IOException("ENOSPC"); }
        };
        cj.open("take04abc", 0);
        String fat = new String(new char[1000]).replace('\0', 'x');
        for (int i = 0; i < 20000; i++) cj.row(i + 1, fat);
        check("buffer capped, oldest dropped and counted", cj.dropped() > 0 && cj.rows() + cj.dropped() == 20000 && cj.rows() > 0);

        // ---- concurrency: rows from one thread, sync from another, nothing lost or doubled ----
        File d5 = tmp();
        Journal tj = new Journal(new File(d5, "open"), d5, "phone", "", H);
        tj.open("take05abc", 0);
        Thread w = new Thread(() -> { for (int i = 1; i <= 200000; i++) tj.row(i, "c"); });
        w.start();
        int chunks = 0; long total = 0, lastEnd = 0; boolean ordered = true;
        while (w.isAlive() || tj.rows() > 0) {
            tj.sync();
            File f = tj.rotate(-1, SEQ);
            if (f != null) { ChunkName k = ChunkName.parse(f.getName()); chunks++; total += k.rows; if (k.start != lastEnd + 1) ordered = false; lastEnd = k.end; if (lines(f).size() != k.rows + 1) ordered = false; }
        }
        check("200000 rows across " + chunks + " chunks, none lost, none doubled, in order", total == 200000 && ordered);

        // ---- Session ----
        File sf = new File(tmp(), "nb/session.properties");
        Session s = new Session();
        s.active = true; s.take = "take06abc"; s.server = "https://x.example"; s.token = "tok=with spaces&:#!"; s.fixedWatchId = -1; s.liveWatchId = 31;
        s.startedMs = 111; s.lastAliveMs = 1_000_000; s.bootToEpoch = 999; s.sawWatch = true; s.armed = true; s.resumes = 2; s.idx.put("", 14); s.idx.put("-hr", 13);
        check("session saves", s.save(sf));
        Session l = Session.load(sf);
        check("session round trip", l != null && l.active && l.take.equals("take06abc") && l.token.equals("tok=with spaces&:#!") && l.watchId() == 31 && l.idx.get("") == 14 && l.idx.get("-hr") == 13 && l.armed && l.sawWatch && l.resumes == 2 && l.bootToEpoch == 999);
        check("fresh session resumes, stale or future one does not", l.resumable(1_000_000 + 60_000) && !l.resumable(1_000_000 + Session.RESUME_MAX_MS + 1) && !l.resumable(1_000_000 - 120_000));
        Files.write(sf.toPath(), "active=true\ntake=\u0000\u0001garbage".getBytes());
        check("corrupt session loads as null", Session.load(sf) == null && Session.load(new File("/nonexistent/x")) == null);
        s.save(sf); Files.write(new File(sf.getPath() + ".tmp").toPath(), "half".getBytes());
        check("a torn temp file does not hurt the saved one", Session.load(sf) != null);
        Session.clear(sf);
        check("clear removes it", Session.load(sf) == null);

        // ---- GapMeter ----
        GapMeter g = new GapMeter(250);
        long t = 0; long hole = 0;
        for (int i = 0; i < 1000; i++) { t += 10; hole += g.feed(t); }
        t += 4000; hole += g.feed(t);                       // a 4 s stall
        for (int i = 0; i < 1000; i++) { t += 10; g.feed(t); }
        t += 300; g.feed(t);                                // a short one
        check("gaps counted", g.gaps() == 2 && g.totalMs() == 4300 && g.maxMs() == 4000 && hole == 4000);
        check("rate ignores the holes", Math.abs(g.hz() - 100) < 1);
        g.feed(t - 5000);
        check("backward clock step noticed", g.backSteps() == 1);

        // ---- HealthLog ----
        File hf = new File(tmp(), "health.csv");
        HealthLog hl = new HealthLog(hf);
        hl.add(1, "sensor-stall", "3200 ms, restart 1");
        check("health line, commas made safe", lines(hf).size() == 2 && lines(hf).get(1).equals("1,sensor-stall,3200 ms; restart 1"));
        for (int i = 0; i < 20000; i++) hl.add(i, "tick", "xxxxxxxxxxxxxxxxxxxxxxxx");
        List<String> hlines = lines(hf);
        check("health log stays capped and well formed", hf.length() < HealthLog.MAX + 4096 && hlines.get(0).equals("t_ms,event,detail") && hlines.get(hlines.size() - 1).startsWith("19999,tick"));
        check("tail starts on a whole line", hl.tail(500).startsWith(HealthLog.HEADER) && hl.tail(500).endsWith("\n"));

        System.out.println(fails == 0 ? "ALL PASS" : fails + " FAILED");
        if (fails != 0) System.exit(1);
    }
}
