// A Splice's list of who is in and who has tapped, on the phones (BE-24, EXT-23). The same answer the laptop card
// draws: the host's phone and a friend's phone must show the same people in the same states, tell the host to tap
// last, tell the friend whose tap starts the film, and stay whole on a small phone with the text set larger.
// Both phone pages are checked: the Android app's and the iPhone app's.
//   node tools/qa/app-splice-list.test.js [folder for pictures]   (needs Playwright's Chromium and the backend's Python packages)
const pw = require("playwright"), { spawn } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path"), http = require("http");
const ROOT = path.join(__dirname, "..", ".."), PORT = 8799, APP_PORT = 8800, B = "http://127.0.0.1:" + PORT, A = "http://127.0.0.1:" + APP_PORT;
const SHOTS = process.argv[2] || "";
let fail = 0; const ok = (c, m, why) => { console.log((c ? "PASS " : "FAIL ") + m + (c || !why ? "" : "\n     " + why)); if (!c) fail++; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const J = async (p, body, tok) => { const r = await fetch(B + p, { method: body ? "POST" : "GET", headers: Object.assign({ "Content-Type": "application/json" }, tok ? { Authorization: "Bearer " + tok } : {}), body: body ? JSON.stringify(body) : undefined }); let d = null; try { d = await r.json(); } catch (e) {} return { s: r.status, d }; };
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".jpg": "image/jpeg" };

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sc-list-"));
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
      // the viewer has given consent, as every real viewer has by now: otherwise the page may ask first, depending on which answer lands first
      const c = (await J("/api/me/consent", { grants: g, version: L.version, surface: "android" }, p)).d; if (!c || !c.complete) throw new Error("the test viewer's consent was not taken");
      return { vn, ext: await tok("ext"), phone: p }; };
    const host = await mk("S", "host.s"), asha = await mk("A", "friend.a"), dev = await mk("D", "friend.d");
    const w = (await J("/api/watches", { title: "Sinners", media_s: 0 }, host.ext)).d;
    const sp = (await J("/api/splices", { watch_id: w.id }, host.phone)).d;
    const aw = (await J("/api/splices/join", { code: sp.code, consent: true }, asha.phone)).d.current_watch;
    await J("/api/splices/join", { code: sp.code, consent: true }, dev.phone);
    await J("/api/watches/" + aw.id + "/arm", { how: "button" }, asha.phone);

    br = await pw.chromium.launch();
    const phone = async (who, dir) => {
      const ctx = await br.newContext({ viewport: { width: 384, height: 832 }, deviceScaleFactor: SHOTS ? 2 : 1 });
      await ctx.addInitScript(o => { if (!sessionStorage.getItem("seed")) { sessionStorage.setItem("seed", "1"); localStorage.setItem("scenapse-app", JSON.stringify({ server: o.B, token: o.t, who: o.who })); } }, { B, t: who.phone, who: who.vn });
      const pg = await ctx.newPage(); await pg.goto(A + "/" + dir + "/web-app/app-record.html"); return pg;
    };
    const rows = pg => pg.evaluate(() => [].map.call(document.querySelectorAll("#dPeople .tb"), b => b.querySelector("small").textContent + " > " + [].map.call(b.querySelectorAll(".tp"), n => n.querySelector("b").textContent + (n.classList.contains("on") ? " tapped" : " waiting")).join(", ")).join(" | "));
    const until = async (fn, n) => { for (let i = 0; i < (n || 40); i++) { const v = await fn(); if (v) return v; await wait(250); } return null; };
    const whole = pg => pg.evaluate(() => { const l = document.getElementById("dPeople"), q = l.getBoundingClientRect(); let bad = 0, low = 99;
      l.querySelectorAll("b,small,i").forEach(n => { const r = n.getBoundingClientRect(); if (r.right > innerWidth - 8 || r.left < 8 || n.scrollWidth > n.clientWidth + 1 && n.tagName === "SMALL") bad++; low = Math.min(low, parseFloat(getComputedStyle(n).fontSize)); });
      const bx = [].map.call(l.querySelectorAll(".tb"), n => n.getBoundingClientRect()), hd = l.querySelector(".tg .tp i").getBoundingClientRect(), hn = l.querySelector(".tg .tp b").getBoundingClientRect();
      if (Math.abs(bx[0].height - bx[1].height) > 1 || hd.top < bx[1].top || hn.bottom > bx[1].bottom) bad++;           // the host's box is as tall as the friends' and holds the host
      return { bad, low, w: q.width, sx: document.documentElement.scrollWidth <= innerWidth }; });
    for (const dir of ["android", "ios"]) {
      const H = await phone(host, dir);
      ok(await until(async () => (await rows(H)) === "Friends, any order > A tapped, D waiting | Host, last > You waiting", 60), dir + ", host's phone shows the tracker: " + await rows(H));
      ok((await H.textContent("#dCount")) === "1 of 2 tapped. You tap last", "and tells the host: " + await H.textContent("#dCount"));
      ok((await H.textContent("#vDetect .tapline")) === "Friends tap first.", "its headline asks the friends first");
      let m = await whole(H); ok(!m.bad && m.low >= 13 && m.sx, "the list is whole on a 384 wide phone, no text under 13 (smallest " + m.low + ")");
      if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await H.screenshot({ path: path.join(SHOTS, "phone-" + dir + "-host.png") }); }
      const F = await phone(dev, dir);                // a friend who has not tapped yet (a tapped phone is in a pocket, on its recording screen)
      ok(await until(async () => (await rows(F)) === "Friends, any order > A tapped, You waiting | Host, last > S waiting", 60), dir + ", a friend's phone shows the same tracker: " + await rows(F) + " (" + await F.evaluate(() => location.pathname + " showing " + [].map.call(document.querySelectorAll("[id^=v]:not([hidden])"), n => n.id).join(",") + " " + (document.getElementById("dCount") || {}).textContent) + ")");
      ok((await F.textContent("#dCount")) === "1 of 2 tapped. S taps last", "and says whose tap starts the film: " + await F.textContent("#dCount"));
      // the phone's text set larger (Android goes up to 125%)
      await F.evaluate(() => { document.documentElement.style.fontSize = "125%"; document.body.style.zoom = "1.25"; }); await wait(300);
      m = await whole(F); ok(!m.bad && m.sx, "still whole with the text at 125%");
      if (SHOTS) await F.screenshot({ path: path.join(SHOTS, "phone-" + dir + "-friend.png") });
      await H.context().close(); await F.context().close();
    }
  } catch (e) { ok(false, "the test ran through", e.stack || String(e)); }
  await done();
})();
