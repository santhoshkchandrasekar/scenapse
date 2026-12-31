// "Play the film from the beginning" on the phones (EXT-28). A Watch on a player that cannot be wound back (Netflix)
// shows the one line with a Why? beside it on the Watch detected screen; the reason shows only when asked. A Watch on
// any other service shows nothing of it. Both phone pages are checked: the Android app's and the iPhone app's.
//   node tools/qa/app-from-start.test.js [folder for pictures]   (needs Playwright's Chromium and the backend's Python packages)
const pw = require("playwright"), { spawn } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path"), http = require("http");
const ROOT = path.join(__dirname, "..", ".."), PORT = 8795, APP_PORT = 8796, B = "http://127.0.0.1:" + PORT, A = "http://127.0.0.1:" + APP_PORT;
const SHOTS = process.argv[2] || "";
let fail = 0; const ok = (c, m, why) => { console.log((c ? "PASS " : "FAIL ") + m + (c || !why ? "" : "\n     " + why)); if (!c) fail++; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const J = async (p, body, tok) => { const r = await fetch(B + p, { method: body ? "POST" : "GET", headers: Object.assign({ "Content-Type": "application/json" }, tok ? { Authorization: "Bearer " + tok } : {}), body: body ? JSON.stringify(body) : undefined }); let d = null; try { d = await r.json(); } catch (e) {} return { s: r.status, d }; };
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".jpg": "image/jpeg" };

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sc-from-"));
  const site = http.createServer((q, s) => {
    const u = decodeURIComponent(q.url.split("?")[0]), f = path.join(ROOT, u);
    if (f.indexOf(ROOT) !== 0 || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); }
    s.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); s.end(fs.readFileSync(f));
  }).listen(APP_PORT, "127.0.0.1");
  const srv = spawn("python3", ["-m", "uvicorn", "app:app", "--port", String(PORT)], { cwd: path.join(ROOT, "backend"), env: Object.assign({}, process.env, { SCENAPSE_DATA: path.join(tmp, "data") }), stdio: "ignore" });
  let br = null;
  const done = async () => { try { if (br) await br.close(); } catch (e) {} srv.kill(); site.close(); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {} console.log(fail ? fail + " FAILED" : "ALL PASS"); process.exit(fail ? 1 : 0); };
  try {
    for (let i = 0; i < 80; i++) { try { await fetch(B + "/api/health"); break; } catch (e) { await wait(300); } }
    const mk = async (name, vn) => { await J("/api/signup", { name, viewer_name: vn, email: vn + "@x.io", password: "longenough" });
      const tok = async d => (await J("/api/signin", { who: vn, password: "longenough", device: d, label: d })).d.token; const p = await tok("phone"), L = (await J("/api/legal")).d, g = {}; L.consents.forEach(k => { g[k.id] = true; });
      const c = (await J("/api/me/consent", { grants: g, version: L.version, surface: "android" }, p)).d; if (!c || !c.complete) throw new Error("the test viewer's consent was not taken");
      return { vn, ext: await tok("ext"), phone: p }; };
    const s = await mk("S", "host.s"), a = await mk("A", "host.a");
    await J("/api/watches", { title: "Sinners", media_s: 0, service: "Netflix" }, s.ext);
    await J("/api/watches", { title: "Whiplash", media_s: 0, service: "Prime Video" }, a.ext);
    br = await pw.chromium.launch();
    const phone = async (who, dir) => {
      const ctx = await br.newContext({ viewport: { width: 384, height: 832 }, deviceScaleFactor: SHOTS ? 2 : 1 });
      await ctx.addInitScript(o => { if (!sessionStorage.getItem("seed")) { sessionStorage.setItem("seed", "1"); localStorage.setItem("scenapse-app", JSON.stringify({ server: o.B, token: o.t, who: o.who })); } }, { B, t: who.phone, who: who.vn });
      const pg = await ctx.newPage(); await pg.goto(A + "/" + dir + "/web-app/app-record.html"); return pg;
    };
    const until = async (fn, n) => { for (let i = 0; i < (n || 40); i++) { const v = await fn(); if (v) return v; await wait(250); } return null; };
    const line = pg => pg.evaluate(() => { const d = document.getElementById("vDetect"), l = document.getElementById("dFrom"), b = document.getElementById("dWhy"); if (!d || d.hidden) return null;
      const q = l.getBoundingClientRect(), bq = b.getBoundingClientRect();
      return { shown: !l.hidden && q.height > 0, text: document.getElementById("dFromT").textContent, why: b.textContent, inside: q.left >= 0 && q.right <= innerWidth + 1 && l.scrollWidth <= l.clientWidth + 1,
        fs: Math.min(parseFloat(getComputedStyle(l).fontSize), parseFloat(getComputedStyle(b).fontSize)), tap: Math.round(bq.height), paras: document.querySelectorAll("#dFrom p").length }; });
    for (const dir of ["android", "ios"]) {
      const N = await phone(s, dir);
      let m = await until(async () => { const x = await line(N); return x && x.shown ? x : null; });
      ok(m && m.text === "Play the film from the beginning" && m.why === "Why?", dir + ", a Netflix Watch: the phone says Play the film from the beginning, with a Why? beside it", JSON.stringify(m || await line(N)));
      ok(m && m.inside && m.fs >= 13 && m.tap >= 44, dir + ": the line is whole on a 384 wide phone, no text under 13, the key 44 tall (" + JSON.stringify(m) + ")");
      if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await N.screenshot({ path: path.join(SHOTS, "phone-" + dir + "-from-start.png") }); }
      await N.click("#dWhy"); m = await line(N);
      ok(m.text === "Netflix won\u2019t let Scenapse rewind it" && m.why === "Got it" && m.inside, dir + ": Why? shows the reason, and only then", JSON.stringify(m));
      if (SHOTS) await N.screenshot({ path: path.join(SHOTS, "phone-" + dir + "-from-start-why.png") });
      await N.click("#dWhy"); m = await line(N);
      ok(m.text === "Play the film from the beginning" && m.why === "Why?", dir + ": pressed again it is the instruction again");
      await N.evaluate(() => { document.documentElement.style.fontSize = "125%"; document.body.style.zoom = "1.25"; }); await wait(300); m = await line(N);
      ok(m.inside, dir + ": still whole with the text at 125%");
      await N.context().close();
      const O = await phone(a, dir);
      m = await until(() => line(O));
      ok(m && !m.shown, dir + ", a Watch on another service: nothing of it", JSON.stringify(m));
      await O.context().close();
    }
  } catch (e) { ok(false, "the test ran through", e.stack || String(e)); }
  await done();
})();
