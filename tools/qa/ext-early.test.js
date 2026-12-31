// The WIRE up pill is there before the film starts (EXT-25). The real extension in a real Chromium on local pages
// that behave like real sites: a film that plays by itself as the page opens, a heavy page that is still loading
// while its film already runs, a player whose video is only made when play is pressed, a site that changes page
// without a reload and starts the next film by itself, and a film that waits for play. For each, how much of the
// film had run when the pill came up is measured in the page itself, every animation frame.
//   node tools/qa/ext-early.test.js [folder for pictures]   (needs Playwright's Chromium and the backend's Python packages)
const pw = require("playwright"), { spawn } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path"), http = require("http");
const ROOT = path.join(__dirname, "..", ".."), PORT = 8787, FILM_PORT = 8788, B = "http://127.0.0.1:" + PORT, F = "http://127.0.0.1:" + FILM_PORT;
const SHOTS = process.argv[2] || "", EXT = process.env.SC_EXT || path.join(ROOT, "extension"), LIMIT = +(process.env.SC_LIMIT || 0.35);
// pictures only: the test film is one flat colour, so the player wears a still from a film
const STILL = SHOTS ? "data:image/jpeg;base64," + fs.readFileSync(path.join(ROOT, "web", "img", "p-madmax-wide.jpg")).toString("base64") : "";
let fail = 0; const ok = (c, m, why) => { console.log((c ? "PASS " : "FAIL ") + m + (c || !why ? "" : "\n     " + why)); if (!c) fail++; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const J = async (p, body, tok) => { const r = await fetch(B + p, { method: body ? "POST" : "GET", headers: Object.assign({ "Content-Type": "application/json" }, tok ? { Authorization: "Bearer " + tok } : {}), body: body ? JSON.stringify(body) : undefined }); let d = null; try { d = await r.json(); } catch (e) {} return { s: r.status, d }; };

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sc-early-"));
  const ext = path.join(tmp, "ext"); fs.cpSync(EXT, ext, { recursive: true });
  const mf = JSON.parse(fs.readFileSync(path.join(ext, "manifest.json"), "utf8")); mf.host_permissions.push("*://127.0.0.1/*");
  fs.writeFileSync(path.join(ext, "manifest.json"), JSON.stringify(mf));
  const fj = path.join(ext, "content", "film.js"); fs.writeFileSync(fj, fs.readFileSync(fj, "utf8").replace('attachShadow({ mode: "closed" })', 'attachShadow({ mode: "open" })'));
  const film = fs.readFileSync(path.join(__dirname, "fixtures", "film-5min.webm"));
  const head = t => "<!doctype html><title>" + t + '</title><body style="margin:0;background:#16171a;color:#aaa;font:14px system-ui"><div style="height:56px;padding:18px 24px">Local Films</div>';
  const box = inner => '<div id="player" style="position:relative;width:768px;height:432px;margin-left:128px;background:#000">' + inner + (STILL ? '<img alt="" src="' + STILL + '" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none">' : "") + "</div>";
  const vtag = extra => '<video id="v" src="/film.webm" playsinline ' + (extra || "") + ' style="width:100%;height:100%;display:block"></video>';
  const site = http.createServer((q, s) => {
    if (q.url.indexOf("/film.webm") === 0) {
      const m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || ""), a = m ? +m[1] : 0, z = m && m[2] ? +m[2] : film.length - 1;
      s.writeHead(m ? 206 : 200, Object.assign({ "Content-Type": "video/webm", "Accept-Ranges": "bytes", "Content-Length": z - a + 1 }, m ? { "Content-Range": "bytes " + a + "-" + z + "/" + film.length } : {}));
      return s.end(film.subarray(a, z + 1));
    }
    if (q.url.indexOf("/slow.js") === 0) return setTimeout(() => { s.writeHead(200, { "Content-Type": "text/javascript" }); s.end("window.slowDone=1"); }, 2500);   // the page is not "loaded" for 2.5 s
    s.writeHead(200, { "Content-Type": "text/html" });
    if (q.url.indexOf("/auto/") === 0) return s.end(head("Sinners") + box(vtag("autoplay")) + "</body>");
    if (q.url.indexOf("/heavy/") === 0) return s.end(head("Whiplash") + box(vtag("autoplay")) + '<script src="/slow.js"></script></body>');
    if (q.url.indexOf("/made/") === 0) return s.end(head("Mad Max: Fury Road") + box('<button id="go" style="position:absolute;inset:0;margin:auto;width:96px;height:96px;border-radius:50%;border:0;font-size:32px">&#9654;</button>') +
      "<script>document.getElementById('go').onclick=function(){var v=document.createElement('video');v.id='v';v.src='/film.webm';v.playsInline=true;v.style.cssText='width:100%;height:100%;display:block';this.replaceWith(v);v.play()}</script></body>");
    if (q.url.indexOf("/app") === 0) return s.end(head("Local Films") + '<a id="open" href="#">Parasite</a><div id="stage"></div>' +
      "<script>document.getElementById('open').onclick=function(e){e.preventDefault();history.pushState({},'','/app/watch/81');document.title='Parasite';" +
      "document.getElementById('stage').innerHTML='" + box(vtag("")).replace(/'/g, "\\'") + "';document.getElementById('v').play()}</script></body>");
    s.end(head("Oppenheimer") + box(vtag("")) + "</body>");
  }).listen(FILM_PORT, "127.0.0.1");
  const srv = spawn("python3", ["-m", "uvicorn", "app:app", "--port", String(PORT)], { cwd: path.join(ROOT, "backend"), env: Object.assign({}, process.env, { SCENAPSE_DATA: path.join(tmp, "data") }), stdio: "ignore" });
  let ctx = null;
  const done = async () => { try { if (ctx) await ctx.close(); } catch (e) {} srv.kill(); site.close(); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {} console.log(fail ? fail + " FAILED" : "ALL PASS"); process.exit(fail ? 1 : 0); };
  try {
    for (let i = 0; i < 80; i++) { try { await fetch(B + "/api/health"); break; } catch (e) { await wait(300); } }
    await J("/api/signup", { name: "S", viewer_name: "host.s", email: "host.s@x.io", password: "longenough" });
    const tok = (await J("/api/signin", { who: "host.s", password: "longenough", device: "ext", label: "ext" })).d.token;
    ctx = await pw.chromium.launchPersistentContext(path.join(tmp, "profile"), { channel: "chromium", headless: true, viewport: { width: 1024, height: 576 }, deviceScaleFactor: SHOTS ? 2 : 1,
      args: ["--disable-extensions-except=" + ext, "--load-extension=" + ext, "--autoplay-policy=no-user-gesture-required"] });
    const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent("serviceworker", { timeout: 15000 });
    const own = await ctx.newPage(); await own.goto("chrome-extension://" + new URL(sw.url()).host + "/popup/popup.html");
    await own.evaluate(o => chrome.storage.local.set({ server: o.B, token: o.t, who: "host.s", name: "S", minMinutes: 1, consent: { complete: true, at: Date.now() } }), { B, t: tok });
    await own.evaluate(() => new Promise(r => chrome.runtime.sendMessage({ sc: "setSite", id: "local", on: true, custom: { name: "Local", matches: ["*://127.0.0.1/*"] } }, r)));
    // In the page: every frame, note when the film first moved and how far it had run when the pill was first on screen.
    await ctx.addInitScript(() => {
      const M = window.__m = { pill: null, at: null, first: null, held: 0, t0: performance.now() };
      const tick = () => {
        const v = document.getElementById("v"), h = document.querySelector("scenapse-wire"), n = h && h.shadowRoot && h.shadowRoot.querySelector(".ng");
        if (v && M.first === null && v.currentTime > 0) M.first = performance.now() - M.t0;
        if (n && M.pill === null && n.getBoundingClientRect().width > 0 && +getComputedStyle(n).opacity > 0) { M.pill = performance.now() - M.t0; M.at = v ? v.currentTime : 0; M.paused = v ? v.paused : null; }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    const until = async (fn, n) => { for (let i = 0; i < (n || 60); i++) { const v = await fn(); if (v) return v; await wait(100); } return null; };
    const Q = (page, fn, arg) => page.evaluate(new Function("a", "var h=document.querySelector('scenapse-wire'),r=h&&h.shadowRoot;if(!r)return null;return (" + fn.toString() + ")(r,a)"), arg);
    const vid = p => p.evaluate(() => { const v = document.getElementById("v"); return v ? { paused: v.paused, t: v.currentTime } : null; });
    const pillUp = p => Q(p, r => { const n = r.querySelector(".ng b"); return n ? n.textContent.trim() : null; });
    const run = async (name, url, act) => {
      const p = await ctx.newPage(); await p.goto(F + url, { waitUntil: "commit" });
      if (act) await act(p);
      const m = await until(async () => { const x = await p.evaluate(() => window.__m); return x && x.pill !== null ? x : null; }, 80);
      if (!m) { ok(false, name + ": the pill came up", "never, in 8 s"); await p.close(); return null; }
      ok(m.at <= LIMIT, name + ": the pill is up before the film has run (film at " + m.at.toFixed(2) + " s when it showed)");
      if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await wait(700); await p.screenshot({ path: path.join(SHOTS, "early-" + name.replace(/\W+/g, "-") + ".png") }); }
      return { p, m };
    };
    // a film that started by itself waits at its first frame, pill up; his own press on play plays it and the pill stays
    const held = async (r, name) => {
      await wait(1500); let v = await vid(r.p);
      ok(v.paused && v.t <= LIMIT, name + ": the film waits at its first frame (" + v.t.toFixed(2) + " s, " + (v.paused ? "still" : "running") + ")");
      await r.p.mouse.click(512, 300); await r.p.evaluate(() => document.getElementById("v").play()); await wait(1500); v = await vid(r.p);
      ok(!v.paused && v.t > 0.8 && (await pillUp(r.p)) === "WIRE up?", name + ": his own press on play plays it, and the pill stays");
    };
    const rolls = async (p, n) => !!(await until(async () => { const v = await vid(p); return v && !v.paused && v.t > 1; }, n || 50));
    let r;
    r = await run("waits for play", "/film/oppenheimer");
    if (r) { ok(r.m.at === 0 && r.m.paused === true, "a film that waits for play has the pill before play is pressed");
      await r.p.mouse.click(512, 300); await r.p.evaluate(() => document.getElementById("v").play());
      ok(await rolls(r.p), "and his press on play plays it: a film that waits for play is never held"); await r.p.close(); }
    r = await run("plays by itself", "/auto/sinners"); if (r) { await held(r, "plays by itself"); await r.p.close(); }
    r = await run("plays by itself, No", "/auto/sinners");
    if (r) { await wait(800); await r.p.mouse.move(820, 80); await wait(400); await Q(r.p, x => { x.querySelector('[data-a="no"]').click(); return true; });
      ok(await rolls(r.p), "No lets the film go: it plays by itself again"); await r.p.close(); }
    r = await run("heavy page", "/heavy/whiplash"); if (r) { await held(r, "a page still loading"); await r.p.close(); }
    r = await run("video made on play", "/made/fury", async p => { await p.waitForSelector("#go"); await wait(1500); await p.click("#go"); }); if (r) { await held(r, "a player made on the press of play"); await r.p.close(); }
    r = await run("next film without a reload", "/app", async p => { await p.waitForSelector("#open"); await wait(2500); await p.click("#open"); }); if (r) { await held(r, "the next film without a reload"); await r.p.close(); }
    // a film he is in the middle of when the extension arrives is never stopped
    const mid = await ctx.newPage(); await own.evaluate(() => new Promise(r => chrome.runtime.sendMessage({ sc: "setSite", id: "local", on: false }, r)));
    await mid.goto(F + "/auto/parasite"); await wait(11000);
    await own.evaluate(() => new Promise(r => chrome.runtime.sendMessage({ sc: "setSite", id: "local", on: true, custom: { name: "Local", matches: ["*://127.0.0.1/*"] } }, r)));
    const up = await until(() => pillUp(mid), 80), mv = await vid(mid);
    ok(up === "WIRE up?" && !mv.paused && mv.t > 10, "switched on in the middle of a film: the pill comes, the film is not stopped (" + mv.t.toFixed(1) + " s, " + (mv.paused ? "still" : "running") + ")");
    await mid.close();
  } catch (e) { ok(false, "the test ran through", String(e && e.stack || e)); }
  await done();
})();
