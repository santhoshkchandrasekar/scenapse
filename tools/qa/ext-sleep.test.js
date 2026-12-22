// A laptop that sleeps mid-film keeps one whole Watch (BE-17, EXT-17). The real extension in a real Chromium,
// a real local server, a five minute film on a local page. "Sleep" is every browser process stopped (SIGSTOP),
// which is what a closed lid is to Chrome: no pause event, no timers, the film just stands still while the wall
// clock runs on. Meanwhile the server, hearing nothing, closes the Watch (the quiet limit is 30 s here, not 20 min).
// Then the browser wakes and the film plays on.
//   node tools/qa/ext-sleep.test.js      (Linux or macOS; needs Playwright's Chromium and the backend's Python packages; about 3 min)
const pw = require("playwright"), { spawn, execSync } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path"), http = require("http");
const ROOT = path.join(__dirname, "..", ".."), PORT = 8793, FILM_PORT = 8794, B = "http://127.0.0.1:" + PORT, F = "http://127.0.0.1:" + FILM_PORT;
const SLEEP_S = 75, QUIET_MIN = 0.5;
let fail = 0; const ok = (c, m, why) => { console.log((c ? "PASS " : "FAIL ") + m + (c || !why ? "" : "\n     " + why)); if (!c) fail++; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const J = async (p, body, tok) => { const r = await fetch(B + p, { method: body ? "POST" : "GET", headers: Object.assign({ "Content-Type": "application/json" }, tok ? { Authorization: "Bearer " + tok } : {}), body: body ? JSON.stringify(body) : undefined }); return { status: r.status, d: await r.json().catch(() => null) }; };

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sc-sleep-"));
  // the extension as shipped, plus leave to run on the local film page (on a real site the viewer grants that in the popup)
  const ext = path.join(tmp, "ext"); fs.cpSync(path.join(ROOT, "extension"), ext, { recursive: true });
  const mf = JSON.parse(fs.readFileSync(path.join(ext, "manifest.json"), "utf8")); mf.host_permissions.push("*://127.0.0.1/*");
  fs.writeFileSync(path.join(ext, "manifest.json"), JSON.stringify(mf));
  const film = fs.readFileSync(path.join(__dirname, "fixtures", "film-5min.webm"));
  const site = http.createServer((q, s) => {
    if (q.url.indexOf("/film.webm") === 0) { s.writeHead(200, { "Content-Type": "video/webm", "Content-Length": film.length }); return s.end(film); }
    s.writeHead(200, { "Content-Type": "text/html" });
    s.end('<!doctype html><title>Lid Down</title><body style="margin:0;background:#111"><video id="v" src="/film.webm" muted autoplay playsinline style="width:640px;height:360px"></video></body>');
  }).listen(FILM_PORT, "127.0.0.1");
  const srv = spawn("python3", ["-m", "uvicorn", "app:app", "--port", String(PORT)], { cwd: path.join(ROOT, "backend"),
    env: Object.assign({}, process.env, { SCENAPSE_DATA: path.join(tmp, "data"), SCENAPSE_STALE_MIN: String(QUIET_MIN) }), stdio: "ignore" });
  let ctx = null;
  const done = async () => { try { if (ctx) await ctx.close(); } catch (e) {} srv.kill(); site.close(); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {} console.log(fail ? fail + " FAILED" : "ALL PASS"); process.exit(fail ? 1 : 0); };
  try {
    for (let i = 0; i < 80; i++) { try { await fetch(B + "/api/health"); break; } catch (e) { await wait(300); } }
    const web = (await J("/api/signup", { name: "S", viewer_name: "lid.down", email: "lid@x.io", password: "longenough" })).d.token;
    const tok = async d => (await J("/api/signin", { who: "lid.down", password: "longenough", device: d, label: d })).d.token;
    const extTok = await tok("ext"), phone = await tok("phone");

    const profile = path.join(tmp, "profile");
    ctx = await pw.chromium.launchPersistentContext(profile, { channel: "chromium", headless: true,
      args: ["--disable-extensions-except=" + ext, "--load-extension=" + ext, "--autoplay-policy=no-user-gesture-required"] });
    const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent("serviceworker", { timeout: 15000 });
    const id = new URL(sw.url()).host;
    const own = await ctx.newPage(); await own.goto("chrome-extension://" + id + "/popup/popup.html");
    const X = (fn, arg) => own.evaluate(fn, arg);                      // an extension page: reaches chrome.* even while the worker naps
    await X(o => chrome.storage.local.set({ server: o.B, token: o.t, who: "lid.down", name: "S", minMinutes: 1, consent: { complete: true, at: Date.now() } }), { B, t: extTok });
    await X(() => new Promise(r => chrome.runtime.sendMessage({ sc: "setSite", id: "local", on: true, custom: { name: "Local", matches: ["*://127.0.0.1/*"] } }, r)));

    // the Watch, opened the way "WIRE up" opens it, and held by the film's tab
    const page = await ctx.newPage(); await page.goto(F + "/hold.html"); await page.evaluate(() => document.getElementById("v").pause());
    const tabId = await X(u => chrome.tabs.query({}).then(ts => (ts.find(t => (t.url || "").indexOf(u) === 0) || {}).id), F);
    ok(!!tabId, "the film tab is found");
    const w = (await J("/api/watches", { title: "Lid Down", service: "Local", duration_s: 300, media_s: 0, wall_ms: Date.now(), mode: "streaming", screen: "browser", identified_by: "extension" }, extTok)).d;
    await X(o => chrome.storage.session.set({ live: { id: o.id, tab: o.tab, title: "Lid Down", playing: false } }), { id: w.id, tab: tabId });
    await page.goto(F + "/film.html");                                 // the film script returns to its Watch, the film plays
    const full = async () => (await J("/api/watches/" + w.id, null, web)).d;
    const live = () => X(() => chrome.storage.session.get({ live: null }).then(o => o.live));
    const filmAt = () => page.evaluate(() => { const v = document.getElementById("v"); return { t: v.currentTime, paused: v.paused }; });

    await wait(22000);
    let d = await full(), kinds = d.events.map(e => e.kind);
    ok(kinds.includes("play") && kinds.includes("sync"), "the film plays and the extension keeps its clock (" + kinds.join(", ") + ")");
    ok(await page.evaluate(() => !!document.querySelector("scenapse-wire")), "the chip is on the film");
    const before = await filmAt();

    // ---- the lid goes down ----
    const pids = () => { const all = execSync("ps -eo pid=,ppid=,args=").toString().split("\n").map(l => l.trim().match(/^(\d+)\s+(\d+)\s+(.*)$/)).filter(Boolean);
      const mine = new Set(all.filter(m => m[3].indexOf(profile) >= 0).map(m => m[1])); let grew = true;
      while (grew) { grew = false; for (const m of all) if (mine.has(m[2]) && !mine.has(m[1])) { mine.add(m[1]); grew = true; } }
      return [...mine]; };
    const frozen = pids(); execSync("kill -STOP " + frozen.join(" "));
    const t0 = Date.now(); console.log("  asleep: " + frozen.length + " browser processes stopped for " + SLEEP_S + " s");
    await wait((QUIET_MIN * 60 + 8) * 1000);
    const pp = (await J("/api/devices/ping", { recording: false, watch_id: null }, phone)).d;     // the phone checks in meanwhile
    d = await full();
    ok(pp.current_watch === null && d.ended_ms !== null, "asleep past the quiet limit: the server closes the Watch (this is where the rest of the film used to be lost)");
    await wait(Math.max(0, SLEEP_S * 1000 - (Date.now() - t0)));
    execSync("kill -CONT " + frozen.join(" "));
    // ---- the lid comes up, the film plays on ----
    let open = false; for (let i = 0; i < 45 && !open; i++) { await wait(1000); open = (await full()).ended_ms === null; }
    ok(open, "awake: the film carries on and the same Watch is open again");
    await wait(20000);
    d = await full(); const now = await filmAt(), l = await live();
    const list = (await J("/api/watches", null, web)).d;
    ok(list.length === 1 && list[0].id === w.id, "one Watch, not two");
    ok(!now.paused && now.t > before.t + 5, "the film is playing (" + before.t.toFixed(0) + " s before the sleep, " + now.t.toFixed(0) + " s now)");
    const sv = d.events.filter(e => e.device === "server").map(e => e.kind);
    ok(sv.includes("stall") && !sv.includes("end"), "the sleep is written as a stall, and the server's own end is gone (server events: " + sv.join(", ") + ")");
    ok(now.t < before.t + 60, "the film stood still while asleep, as under a closed lid", "the player ran on through the stop: this run does not stand for a sleep");
    const cur = (await J("/api/watches/current", null, web)).d.current_watch, at = (await filmAt()).t, wall = (Date.now() - d.started_ms) / 1000;
    ok(cur && Math.abs(cur.media_now_s - at) <= 4, "the server's film clock says " + (cur && cur.media_now_s) + " s, the player says " + at.toFixed(1) + " s", "the two should agree within a few seconds");
    const stalled = d.summary.stalls.reduce((a, x) => a + x.length_s, 0);
    ok(Math.abs(stalled - SLEEP_S) <= 20, "the " + SLEEP_S + " s asleep are a " + stalled.toFixed(0) + " s stall, not film played (" + at.toFixed(0) + " s of film in " + wall.toFixed(0) + " s on the wall clock)");
    ok(l && l.id === w.id && !l.asleep, "the extension still follows the Watch");
    ok(await page.evaluate(() => !!document.querySelector("scenapse-wire")), "the chip is still on the film");
    const late = d.events.filter(e => e.device === "ext" && e.wall_ms > t0 + SLEEP_S * 1000).length;
    ok(late >= 2, "film events after the sleep are kept (" + late + ")");

    // ---- a Watch that is really over is never opened again, and the extension says so ----
    await J("/api/watches/" + w.id + "/events", { kind: "end", media_s: now.t, wall_ms: Date.now() }, extTok);     // ended by the viewer, elsewhere
    let gone = false; for (let i = 0; i < 50 && !gone; i++) { await wait(1000); gone = (await live()) === null; }
    ok(gone, "ended for good: the extension lets go of it");
    await wait(17000);
    d = await full();
    ok(d.ended_ms !== null, "and it stays ended while the film plays on");
  } catch (e) { ok(false, "test run", String(e && e.stack || e).split("\n").slice(0, 3).join(" | ")); }
  await done();
})();
