// Runs the live-update loader against a local server. From the repository root:
//   node tools/build-app-bundle.js 1000
//   (cd web && python3 -m http.server 8791 &)
//   javac -d /tmp/lu android/android/app/src/main/java/app/scenapse/android/LiveUpdate.java android/tools/test/LiveUpdateTest.java
//   java -cp /tmp/lu LiveUpdateTest http://localhost:8791/app-bundle/android web/app-bundle/android
import app.scenapse.android.LiveUpdate;
import java.io.File;
import java.nio.file.*;

public class LiveUpdateTest {
    static int fails = 0;
    static void ok(boolean c, String what) { System.out.println((c ? "PASS " : "FAIL ") + what); if (!c) fails++; }
    static void setVersion(Path man, long v, int min) throws Exception {
        java.util.List<String> l = Files.readAllLines(man); l.set(0, "scenapse-bundle 1 " + v + " " + min); Files.write(man, l);
    }
    public static void main(String[] a) throws Exception {
        String url = a[0]; Path served = Paths.get(a[1]); Path man = served.resolve("manifest.txt");
        File base = Files.createTempDirectory("live").toFile();
        setVersion(man, 1000, 1);

        LiveUpdate u = new LiveUpdate(base, url, 1, 500);
        ok(u.activeDir() == null, "fresh app serves its built-in screens");
        ok(u.check(), "newer bundle is staged");
        ok(!u.check(), "same bundle is not fetched twice");
        File d = new LiveUpdate(base, url, 1, 500).activeDir();
        ok(d != null && new File(d, "room.html").isFile() && new File(d, "shared").isDirectory(), "next launch serves the live folder");
        u.markGood();
        for (int i = 0; i < 5; i++) new LiveUpdate(base, url, 1, 500).activeDir();
        ok(new LiveUpdate(base, url, 1, 500).activeDir() != null, "a bundle marked good stays");

        setVersion(man, 2000, 2);
        ok(!new LiveUpdate(base, url, 1, 500).check(), "bundle that needs a newer native level is refused");
        ok(new LiveUpdate(base, url, 2, 500).check(), "and taken once the app has that level");
        LiveUpdate v = new LiveUpdate(base, url, 2, 500);
        v.activeDir(); v.activeDir();
        ok(v.activeDir() == null, "a bundle that never loads is dropped after two launches");
        ok(!v.check(), "and is not fetched again");

        setVersion(man, 3000, 1);
        Path f = served.resolve("files/room.html"); byte[] keep = Files.readAllBytes(f);
        Files.write(f, "tampered".getBytes());
        ok(!new LiveUpdate(base, url, 2, 500).check(), "a file that does not match its sha256 stops the whole update");
        Files.write(f, keep);
        ok(new LiveUpdate(base, url, 2, 500).check(), "intact bundle goes through");
        ok(new LiveUpdate(base, url, 2, 5000).activeDir() == null, "a newer app binary wins over an older live bundle");
        ok(!new LiveUpdate(base, "http://example.com/x", 1, 0).check(), "plain http to a real host is refused");
        setVersion(man, 1000, 1);
        System.out.println(fails == 0 ? "ALL PASS" : fails + " FAILED"); System.exit(fails == 0 ? 0 : 1);
    }
}
