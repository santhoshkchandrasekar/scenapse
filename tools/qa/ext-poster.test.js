// The WIRE up pill on a film page whose player has not loaded the film yet (a poster with a play key, 0:00 / 0:00).
// The real extension in a real Chromium, a real local server, local pages on a site added by the viewer.
//   a poster page: the pill is there before play; a No before play stands when the film loads;
//   a Yes before play opens one Watch and the film that loads takes it over, asked once;
//   a short clip loads instead of a film: the unanswered pill leaves; the front door and a small player: no pill;
//   a player in a frame from an address not allowed yet: the Scenapse icon gets a mark;
//   a muted video: five minutes stays a preview, two hours is asked about.
//   node tools/qa/ext-poster.test.js [--shots]     (needs Playwright's Chromium and the backend's Python packages)
const pw = require("playwright"), { spawn } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path"), http = require("http");
const ROOT = path.join(__dirname, "..", ".."), PORT = 8797, FILM_PORT = 8798, B = "http://127.0.0.1:" + PORT, F = "http://127.0.0.1:" + FILM_PORT;
const SHOTS = process.argv.indexOf("--shots") >= 0;
let fail = 0; const ok = (c, m, why) => { console.log((c ? "PASS " : "FAIL ") + m + (c || !why ? "" : "\n     " + why)); if (!c) fail++; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const J = async (p, body, tok) => { const r = await fetch(B + p, { method: body ? "POST" : "GET", headers: Object.assign({ "Content-Type": "application/json" }, tok ? { Authorization: "Bearer " + tok } : {}), body: body ? JSON.stringify(body) : undefined }); let d = null; try { d = await r.json(); } catch (e) {} return { status: r.status, d }; };

const page = (title, w, h) => '<!doctype html><title>' + title + '</title><body style="margin:0;background:#0b0606;color:#eee;font:16px system-ui">' +
  '<div style="position:relative;width:' + w + 'px;height:' + h + 'px;margin:24px auto;background:linear-gradient(135deg,#3a1408,#0d0504)">' +
  '<video id="v" playsinline style="width:100%;height:100%"></video>' +
  '<button id="play" style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:84px;height:84px;border-radius:20px;border:0;background:rgba(255,255,255,.16);color:#fff;font-size:34px">&#9654;</button>' +
  '<div style="position:absolute;right:24px;bottom:16px">0:00 / 0:00</div></div>' +
  '<script>document.getElementById("play").onclick=function(){var v=document.getElementById("v");v.src="/film.webm";v.play();this.remove()}</script></body>';

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sc-poster-"));
  const ext = path.join(tmp, "ext"); fs.cpSync(process.env.SC_EXT || path.join(ROOT, "extension"), ext, { recursive: true });
  const mf = JSON.parse(fs.readFileSync(path.join(ext, "manifest.json"), "utf8")); mf.host_permissions.push("*://127.0.0.1/*");
  fs.writeFileSync(path.join(ext, "manifest.json"), JSON.stringify(mf));
  const film = fs.readFileSync(path.join(__dirname, "fixtures", "film-5min.webm"));
  const site = http.createServer((q, s) => {
    const u = q.url.split("?")[0];
    if (u === "/film.webm") { s.writeHead(200, { "Content-Type": "video/webm", "Content-Length": film.length }); return s.end(film); }
    s.writeHead(200, { "Content-Type": "text/html" });
    if (u === "/") return s.end(page("Local films", 960, 540));
    if (u === "/movies/small") return s.end(page("Watch Small Hours (2021) Online", 320, 180));
    if (u === "/movies/framed") return s.end('<!doctype html><title>Watch Far Shore (2020) Online</title><body style="margin:0;background:#111"><iframe src="http://deep.test:' + FILM_PORT + '/embed/1" style="width:960px;height:540px;border:0"></iframe></body>');
    // a muted film: its real five minutes, or (through MediaSource, which lets the page state the length) two hours
    if (u === "/movies/5-short-muted") return s.end('<!doctype html><title>Watch Low Tide (2017) Online</title><body style="margin:0;background:#111"><video id="v" src="/film.webm" muted autoplay playsinline style="width:960px;height:540px"></video></body>');
    if (u === "/movies/4-muted") return s.end('<!doctype html><title>Watch Silent Running Time (2022) Online</title><body style="margin:0;background:#111"><video id="v" muted playsinline style="width:960px;height:540px"></video>' +
      '<script>var v=document.getElementById("v"),ms=new MediaSource();v.src=URL.createObjectURL(ms);ms.addEventListener("sourceopen",function(){ms.duration=7200;var sb=ms.addSourceBuffer(\'video/webm; codecs="vp8,opus"\');' +
      'fetch("/film.webm").then(function(r){return r.arrayBuffer()}).then(function(b){sb.addEventListener("updateend",function(){v.play()});sb.appendBuffer(b)})})</script></body>');
    if (u.indexOf("/embed/") === 0) return s.end(page("Player", 900, 500));
    const names = { "/movies/1-odyssey": "Watch The Long Voyage (2026) Online", "/movies/2-no": "Watch Quiet Harbour (2019) Online", "/movies/3-clip": "Watch Paper Lanterns (2018) Online" };
    s.end(page(names[u] || "Watch Something (2020) Online", 960, 540));
  }).listen(FILM_PORT, "127.0.0.1");
  const srv = spawn("python3", ["-m", "uvicorn", "app:app", "--port", String(PORT)], { cwd: path.join(ROOT, "backend"),
    env: Object.assign({}, process.env, { SCENAPSE_DATA: path.join(tmp, "data") }), stdio: "ignore" });
  let ctx = null;
  const done = async () => { try { if (ctx) await ctx.close(); } catch (e) {} srv.kill(); site.close(); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {} console.log(fail ? fail + " FAILED" : "ALL PASS"); process.exit(fail ? 1 : 0); };
  try {
    for (let i = 0; i < 80; i++) { try { await fetch(B + "/api/health"); break; } catch (e) { await wait(300); } }
    const web = (await J("/api/signup", { name: "P", viewer_name: "poster.page", email: "poster@x.io", password: "longenough" })).d.token;
    const extTok = (await J("/api/signin", { who: "poster.page", password: "longenough", device: "ext", label: "ext" })).d.token;

    ctx = await pw.chromium.launchPersistentContext(path.join(tmp, "profile"), { channel: "chromium", headless: true, viewport: { width: 1280, height: 720 },
      args: ["--disable-extensions-except=" + ext, "--load-extension=" + ext, "--autoplay-policy=no-user-gesture-required", "--host-resolver-rules=MAP deep.test 127.0.0.1"] });
    const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent("serviceworker", { timeout: 15000 });
    const id = new URL(sw.url()).host;
    const own = await ctx.newPage(); await own.goto("chrome-extension://" + id + "/popup/popup.html");
    const X = (fn, arg) => own.evaluate(fn, arg);
    const set = o => X(o => chrome.storage.local.set(o), o);
    await set({ server: B, token: extTok, who: "poster.page", name: "P", minMinutes: 1, consent: { complete: true, at: Date.now() } });
    await X(() => new Promise(r => chrome.runtime.sendMessage({ sc: "setSite", id: "c-local", on: true, custom: { name: "Local", matches: ["*://127.0.0.1/*"] } }, r)));
    const open = async p => { const g = await ctx.newPage(); await g.goto(F + p); return g; };
    const pill = g => g.evaluate(() => document.querySelectorAll("scenapse-wire").length);
    const until = async (g, n, s) => { for (let i = 0; i < s * 2; i++) { if (await pill(g) === n) return true; await wait(500); } return false; };
    // the pill's keys are in a closed shadow root: reach them the way a keyboard does
    const press = async (g, nth) => {
      await g.mouse.click(5, 5);
      for (let i = 0; i < 12; i++) { await g.keyboard.press("Tab"); if (await g.evaluate(() => document.activeElement && document.activeElement.tagName === "SCENAPSE-WIRE")) break; }
      for (let i = 0; i < nth; i++) await g.keyboard.press("Tab");
      await g.keyboard.press("Enter");
    };
    const current = async () => (await J("/api/watches/current", null, web)).d.current_watch;

    // the front door and a small player: nothing
    let g = await open("/"); await wait(6000);
    ok(await pill(g) === 0, "the site's front door with an empty player: no pill"); await g.close();
    g = await open("/movies/small"); await wait(6000);
    ok(await pill(g) === 0, "a film page with only a small empty player: no pill"); await g.close();

    // a No before play stands for the film that loads
    g = await open("/movies/2-no");
    ok(await until(g, 1, 10), "a poster page: the pill is there before play");
    await press(g, 2); await wait(4500);
    ok(await pill(g) === 0, "No before play: the pill goes");
    await g.click("#play"); await wait(9000);
    const st = await g.evaluate(() => { const v = document.getElementById("v"); return { t: v.currentTime, d: v.duration }; });
    ok(st.d > 250 && st.t > 3 && await pill(g) === 0, "the film loads and plays: not asked again", JSON.stringify(st)); await g.close();

    // a short clip instead of a film: the unanswered pill leaves
    await set({ minMinutes: 10 });
    g = await open("/movies/3-clip");
    ok(await until(g, 1, 10), "a poster page (10 min floor): the pill is there before play");
    await g.click("#play");
    ok(await until(g, 0, 10), "a clip shorter than the floor loads: the pill leaves by itself");
    await wait(5000); ok(await pill(g) === 0, "and it does not come back"); await g.close();
    await set({ minMinutes: 1 });

    // a player in a frame from an address that is not allowed yet: the icon's mark
    g = await open("/movies/framed"); await wait(7000);
    const tabId = await X(u => chrome.tabs.query({}).then(ts => (ts.find(t => (t.url || "").indexOf(u) === 0) || {}).id), F + "/movies/framed");
    const badge = await X(t => chrome.action.getBadgeText({ tabId: t }), tabId);
    ok(badge === "!" && await pill(g) === 0, "a player frame not allowed yet: the icon is marked, nothing on the page", "badge " + JSON.stringify(badge)); await g.close();

    // muted: five minutes is a preview, two hours is a film
    g = await open("/movies/5-short-muted"); await wait(8000);
    ok(await pill(g) === 0, "a muted five minute video on an added site: still a preview, no pill"); await g.close();
    g = await open("/movies/4-muted");
    const up = await until(g, 1, 14), mv = await g.evaluate(() => { const v = document.getElementById("v"); return { muted: v.muted, d: v.duration, t: v.currentTime }; });
    ok(up && mv.muted && mv.d >= 7000, "a muted two hour film on an added site: the pill is there", JSON.stringify(mv));
    await press(g, 2); await wait(4500); await g.close();

    // a Yes before play: one Watch, taken over by the film that loads
    g = await open("/movies/1-odyssey");
    ok(await until(g, 1, 10), "a poster page: the pill is there before play");
    await wait(1500);
    if (SHOTS) await g.screenshot({ path: "/tmp/ext-poster-0.png" });
    ok(await current() === null, "no Watch is open before the answer");
    await press(g, 1); await wait(3500);
    let cur = await current();
    ok(cur && /Long Voyage/.test(cur.title || ""), "Yes before play: one Watch is open under the page's film name", JSON.stringify(cur && { id: cur.id, title: cur.title }));
    if (SHOTS) await g.screenshot({ path: "/tmp/ext-poster-1.png" });
    await g.click("#play"); await wait(9000);
    const cur2 = await current(), all = (await J("/api/watches", null, web)).d;
    const n = Array.isArray(all) ? all.length : (all && all.watches ? all.watches.length : -1);
    ok(cur && cur2 && cur2.id === cur.id && await pill(g) === 1, "the film loads: the same Watch, one pill, no second question", "watches " + n);
    ok(n === 1 || n === -1, "no second Watch was opened", "watches " + n);
    if (SHOTS) await g.screenshot({ path: "/tmp/ext-poster-2.png" });
    await g.close();
  } catch (e) { ok(false, "the test ran", String(e && e.stack || e)); }
  await done();
})();
