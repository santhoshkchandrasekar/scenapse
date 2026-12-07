package app.scenapse.android;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.List;

/**
 * Live web updates: the app's screens (the www folder) can be replaced from the Scenapse host
 * without installing a new app. Plain Java on purpose (no Android classes), so it is unit tested
 * on any machine: tools/test/LiveUpdateTest.java.
 *
 * The host serves  <base>/manifest.txt  and  <base>/files/<path>.
 * manifest.txt:   line 1  "scenapse-bundle 1 <version> <min_native>"
 *                 then    "<sha256> <size> <path>"  per file
 * Rules:
 *  - a bundle is taken only if it is newer than both the screens inside the app and the live copy,
 *    and only if this app's native level is at least min_native (new screens that need new native
 *    code wait for the new app);
 *  - every file is checked against its sha256 before the bundle is switched in, all or nothing;
 *  - a new bundle starts on the next launch; if it fails to load twice it is dropped for good and
 *    the app goes back to the screens it shipped with.
 * Full contract: docs/UPDATES.md at the top of the repository.
 */
public final class LiveUpdate {
    /** Raise by one whenever the native side gains something the web screens start to rely on. */
    public static final int NATIVE_LEVEL = 1;

    private final File base;
    private final String url;
    private final int nativeLevel;
    private final long bundled;

    /** @param baseUrl e.g. https://host/app-bundle/android ; empty turns live updates off. */
    public LiveUpdate(File base, String baseUrl, int nativeLevel, long bundledVersion) {
        this.base = base;
        this.url = baseUrl == null ? "" : baseUrl.replaceAll("/+$", "");
        this.nativeLevel = nativeLevel;
        this.bundled = bundledVersion;
    }

    // state.txt: "<version> <launches without a good load> <good 0|1> <bad version>"
    private long[] state() {
        long[] s = {0, 0, 0, 0};
        try {
            String[] p = new String(Files.readAllBytes(new File(base, "state.txt").toPath()), StandardCharsets.UTF_8).trim().split(" ");
            for (int i = 0; i < 4 && i < p.length; i++) s[i] = Long.parseLong(p[i]);
        } catch (Exception ignored) { }
        return s;
    }

    private void save(long[] s) {
        try {
            base.mkdirs();
            File t = new File(base, "state.tmp");
            Files.write(t.toPath(), (s[0] + " " + s[1] + " " + s[2] + " " + s[3]).getBytes(StandardCharsets.UTF_8));
            if (!t.renameTo(new File(base, "state.txt"))) { new File(base, "state.txt").delete(); t.renameTo(new File(base, "state.txt")); }
        } catch (IOException ignored) { }
    }

    /** Call once per launch, before the web view starts. The folder to serve, or null for the built-in screens. */
    public synchronized File activeDir() {
        long[] s = state();
        if (s[0] == 0) return null;
        File d = new File(base, Long.toString(s[0]));
        boolean stale = s[0] <= bundled || !new File(d, "index.html").isFile();
        boolean failed = s[2] == 0 && s[1] >= 2;
        if (stale || failed) {
            if (failed) s[3] = s[0];
            s[0] = 0; s[1] = 0; s[2] = 0; save(s); wipe(d);
            return null;
        }
        if (s[2] == 0) { s[1]++; save(s); }
        return d;
    }

    /** Call when a page from the live folder finished loading. */
    public synchronized void markGood() {
        long[] s = state();
        if (s[0] != 0 && s[2] == 0) { s[2] = 1; s[1] = 0; save(s); }
    }

    public synchronized long version() { long[] s = state(); return Math.max(s[0], bundled); }

    /** Run on a background thread. True when a newer bundle is staged for the next launch. */
    public boolean check() {
        if (url.isEmpty()) return false;
        File tmp = null;
        try {
            String[] lines = new String(get(url + "/manifest.txt", 1 << 20), StandardCharsets.UTF_8).split("\n");
            String[] h = lines[0].trim().split(" ");
            if (h.length < 4 || !h[0].equals("scenapse-bundle") || !h[1].equals("1")) return false;
            long v = Long.parseLong(h[2]); int min = Integer.parseInt(h[3]);
            long[] s; synchronized (this) { s = state(); }
            if (v <= bundled || v <= s[0] || v == s[3] || min > nativeLevel) return false;
            File cur = s[0] == 0 ? null : new File(base, Long.toString(s[0]));
            tmp = new File(base, v + ".tmp"); wipe(tmp);
            List<String> seen = new ArrayList<>();
            for (int i = 1; i < lines.length; i++) {
                String ln = lines[i].trim(); if (ln.isEmpty()) continue;
                String[] p = ln.split(" ", 3);
                String sha = p[0], path = p[2]; long size = Long.parseLong(p[1]);
                if (!safe(path)) throw new IOException("bad path " + path);
                File out = new File(tmp, path); out.getParentFile().mkdirs();
                File old = cur == null ? null : new File(cur, path);
                if (old != null && old.isFile() && old.length() == size && sha.equals(sha256(old))) copy(old, out);
                else {
                    byte[] b = get(url + "/files/" + enc(path), size);
                    if (b.length != size) throw new IOException("size " + path);
                    try (OutputStream o = new FileOutputStream(out)) { o.write(b); }
                }
                if (!sha.equals(sha256(out))) throw new IOException("sha " + path);
                seen.add(path);
            }
            if (!seen.contains("index.html")) throw new IOException("no index.html");
            File fin = new File(base, Long.toString(v)); wipe(fin);
            if (!tmp.renameTo(fin)) throw new IOException("rename");
            synchronized (this) {
                long[] n = state(); long was = n[0];
                n[0] = v; n[1] = 0; n[2] = 0; save(n);
                // the folder in use this launch stays until the next check; older ones go
                File[] all = base.listFiles();
                if (all != null) for (File f : all)
                    if (f.isDirectory() && !f.getName().equals(Long.toString(v)) && !f.getName().equals(Long.toString(was))) wipe(f);
            }
            return true;
        } catch (Exception e) {
            if (tmp != null) wipe(tmp);
            return false;
        }
    }

    static boolean safe(String p) {
        if (p.isEmpty() || p.startsWith("/") || p.contains("\\") || p.contains(":")) return false;
        for (String part : p.split("/")) if (part.isEmpty() || part.equals(".") || part.equals("..")) return false;
        return true;
    }

    private static String enc(String path) throws IOException {
        StringBuilder b = new StringBuilder();
        for (String part : path.split("/")) {
            if (b.length() > 0) b.append('/');
            b.append(java.net.URLEncoder.encode(part, "UTF-8").replace("+", "%20"));
        }
        return b.toString();
    }

    private static byte[] get(String u, long max) throws IOException {
        URL x = new URL(u);
        boolean local = "localhost".equals(x.getHost()) || "127.0.0.1".equals(x.getHost());
        if (!"https".equals(x.getProtocol()) && !local) throw new IOException("https only");
        HttpURLConnection c = (HttpURLConnection) x.openConnection();
        c.setConnectTimeout(10000); c.setReadTimeout(30000); c.setInstanceFollowRedirects(false);
        try {
            if (c.getResponseCode() != 200) throw new IOException("http " + c.getResponseCode());
            try (InputStream in = c.getInputStream()) {
                java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream();
                byte[] buf = new byte[65536]; int n;
                while ((n = in.read(buf)) > 0) { o.write(buf, 0, n); if (o.size() > max) throw new IOException("too big"); }
                return o.toByteArray();
            }
        } finally { c.disconnect(); }
    }

    static String sha256(File f) throws Exception {
        MessageDigest d = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new FileInputStream(f)) { byte[] buf = new byte[65536]; int n; while ((n = in.read(buf)) > 0) d.update(buf, 0, n); }
        StringBuilder b = new StringBuilder();
        for (byte x : d.digest()) b.append(String.format("%02x", x));
        return b.toString();
    }

    private static void copy(File a, File b) throws IOException {
        try (InputStream in = new FileInputStream(a); OutputStream o = new FileOutputStream(b)) { byte[] buf = new byte[65536]; int n; while ((n = in.read(buf)) > 0) o.write(buf, 0, n); }
    }

    private static void wipe(File f) {
        if (f == null || !f.exists()) return;
        File[] k = f.listFiles();
        if (k != null) for (File c : k) wipe(c);
        f.delete();
    }
}
