// The hold on the phone ends the Watch, and the laptop lets go of it by itself (BE-22, EXT-21). The real extension
// in a real Chromium, a real local server, a five minute film on a local page. The phone's part is the one call its
// recording screen makes, POST /api/watches/{id}/end, with a phone sign-in.
// Twice: with the film playing (the laptop hears it on its next film event) and with the film paused (on its ping).
// The film has its sound on: a muted film on a site without film ids counts as a preview and is never asked about.
// Each time the WIREd mark must go, the film must not be asked about again, and no second Watch may appear.
//   node tools/qa/ext-phone-end.test.js      (needs Playwright's Chromium and the backend's Python packages; about 2 min)
const pw = require("playwright"), { spawn } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path"), http = require("http");
const ROOT = path.join(__dirname, "..", ".."), PORT = 8795, FILM_PORT = 8796, B = "http://127.0.0.1:" + PORT, F = "http://127.0.0.1:" + FILM_PORT;
let fail = 0; const ok = (c, m, why) => { console.log((c ? "PASS " : "FAIL ") + m + (c || !why ? "" : "\n     " + why)); if (!c) fail++; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const J = async (p, body, tok) => { const r = await fetch(B + p, { method: body ? "POST" : "GET", headers: Object.assign({ "Content-Type": "application/json" }, tok ? { Authorization: "Bearer " + tok } : {}), body: body ? JSON.stringify(body) : undefined }); return { status: r.status, d: await r.json().catch(() => null) }; };

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sc-phone-end-"));
  const ext = path.join(tmp, "ext"); fs.cpSync(process.env.SC_EXT || path.join(ROOT, "extension"), ext, { recursive: true });
  const mf = JSON.parse(fs.readFileSync(path.join(ext, "manifest.json"), "utf8")); mf.host_permissions.push("*://127.0.0.1/*");
  fs.writeFileSync(path.join(ext, "manifest.json"), JSON.stringify(mf));
  const film = fs.readFileSync(path.join(__dirname, "fixtures", "film-5min.webm"));
  const site = http.createServer((q, s) => {
    if (q.url.indexOf("/film.webm") === 0) { s.writeHead(200, { "Content-Type": "video/webm", "Content-Length": film.length }); return s.end(film); }
    s.writeHead(200, { "Content-Type": "text/html" });
    s.end('<!doctype html><title>Held Down</title><body style="margin:0;background:#111"><video id="v" src="/film.webm" autoplay playsinline style="width:640px;height:360px"></video></body>');
  }).listen(FILM_PORT, "127.0.0.1");
  const srv = spawn("python3", ["-m", "uvicorn", "app:app", "--port", String(PORT)], { cwd: path.join(ROOT, "backend"),
    env: Object.assign({}, process.env, { SCENAPSE_DATA: path.join(tmp, "data") }), stdio: "ignore" });
  let ctx = null;
  const done = async () => { try { if (ctx) await ctx.close(); } catch (e) {} srv.kill(); site.close(); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {} console.log(fail ? fail + " FAILED" : "ALL PASS"); process.exit(fail ? 1 : 0); };
  try {
    for (let i = 0; i < 80; i++) { try { await fetch(B + "/api/health"); break; } catch (e) { await wait(300); } }
    const web = (await J("/api/signup", { name: "S", viewer_name: "held.down", email: "held@x.io", password: "longenough" })).d.token;
    const tok = async d => (await J("/api/signin", { who: "held.down", password: "longenough", device: d, label: d })).d.token;
    const extTok = await tok("ext"), phone = await tok("phone");

    ctx = await pw.chromium.launchPersistentContext(path.join(tmp, "profile"), { channel: "chromium", headless: true,
      args: ["--disable-extensions-except=" + ext, "--load-extension=" + ext, "--autoplay-policy=no-user-gesture-required"] });
    const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent("serviceworker", { timeout: 15000 });
    const id = new URL(sw.url()).host;
    const own = await ctx.newPage(); await own.goto("chrome-extension://" + id + "/popup/popup.html");
    const X = (fn, arg) => own.evaluate(fn, arg);
    await X(o => chrome.storage.local.set({ server: o.B, token: o.t, who: "held.down", name: "S", minMinutes: 1, consent: { complete: true, at: Date.now() } }), { B, t: extTok });
    await X(() => new Promise(r => chrome.runtime.sendMessage({ sc: "setSite", id: "local", on: true, custom: { name: "Local", matches: ["*://127.0.0.1/*"] } }, r)));
    const live = () => X(() => chrome.storage.session.get({ live: null }).then(o => o.live));

    // one round: a WIREd film (playing, or paused by the viewer), then the hold on the phone
    const round = async (label, paused, limitS) => {
      const page = await ctx.newPage(); await page.goto(F + "/hold.html"); await page.evaluate(() => document.getElementById("v").pause());
      const tabId = await X(u => chrome.tabs.query({}).then(ts => (ts.find(t => (t.url || "").indexOf(u) === 0) || {}).id), F);
      const w = (await J("/api/watches", { title: "Held Down", service: "Local", duration_s: 300, media_s: 0, wall_ms: Date.now(), mode: "streaming", screen: "browser", identified_by: "extension" }, extTok)).d;
      await X(o => chrome.storage.session.set({ live: { id: o.id, tab: o.tab, title: "Held Down", playing: false } }), { id: w.id, tab: tabId });
      await page.goto(F + "/film.html");
      const mark = () => page.evaluate(() => !!document.querySelector("scenapse-wire"));
      const filmAt = () => page.evaluate(() => { const v = document.getElementById("v"); return { t: v.currentTime, paused: v.paused }; });
      await wait(18000);
      let d = (await J("/api/watches/" + w.id, null, web)).d;
      ok(d.events.some(e => e.kind === "play") && await mark(), label + ": the film is WIREd and its mark is on the film");
      if (paused) { await page.evaluate(() => document.getElementById("v").pause()); await wait(2500); }
      const before = await filmAt();

      const r = await J("/api/watches/" + w.id + "/end", {}, phone);       // the hold on the phone
      ok(r.status === 200 && r.d.ok, label + ": the phone ends the Watch");
      let gone = false, took = 0; for (; took < limitS && !gone; took++) { await wait(1000); gone = (await live()) === null && !(await mark()); }
      ok(gone, label + ": the laptop lets go and the mark leaves by itself (" + took + " s)", "still WIREd after " + limitS + " s");
      await wait(8000);
      const now = await filmAt();      ok(!(await mark()), label + ": the film is not asked about again");
      if (!paused) ok(!now.paused && now.t > before.t + 5, label + ": the film plays on untouched (" + before.t.toFixed(0) + " s, now " + now.t.toFixed(0) + " s)");
      d = (await J("/api/watches/" + w.id, null, web)).d;
      const ends = d.events.filter(e => e.kind === "end");
      ok(d.ended_ms !== null && ends.length === 1 && ends[0].device === "phone", label + ": one end, written by the phone, at " + (ends[0] && ends[0].media_s) + " s of film");
      ok(ends[0] && Math.abs(ends[0].media_s - before.t) <= 6, label + ": the end sits where the film was", "film at " + before.t.toFixed(1) + " s");
      const cur = (await J("/api/watches/current", null, web)).d.current_watch;
      ok(cur === null, label + ": no Watch is open afterwards");
      await page.close();
      return w.id;
    };
    const a = await round("playing", false, 25);       // heard on the next 15 s film clock event
    const b = await round("paused", true, 45);         // heard on the 30 s ping
    const list = (await J("/api/watches", null, web)).d;
    ok(list.length === 2 && list.every(x => x.id === a || x.id === b), "two films WIREd, two Watches: nothing was started behind the viewer's back");
  } catch (e) { ok(false, "test run", String(e && e.stack || e).split("\n").slice(0, 3).join(" | ")); }
  await done();
})();
