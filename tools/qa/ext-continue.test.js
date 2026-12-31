// A film left unfinished carries on in the same Watch another day (BE-23, EXT-22). The real extension in a real
// Chromium, a real local server, a five minute film on a local page. Yesterday's Watch is written straight into the
// server (the film played to 3:20, then the laptop was closed). Today the film plays again: the card must ask
// "Continue WIREing?" small in the top right corner, with where it was left and a Recap line; Yes must open that same Watch, and "Start a new
// Watch" must leave it alone. Then the browser is killed mid-film (no goodbye of any kind) and opened again: the
// Watch must still be remembered, from the last place the server heard of.
//   node tools/qa/ext-continue.test.js [folder for pictures]   (Linux or macOS; needs Playwright's Chromium and the backend's Python packages; about 3 min)
const pw = require("playwright"), { spawn, execSync } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path"), http = require("http");
const ROOT = path.join(__dirname, "..", ".."), PORT = 8795, FILM_PORT = 8796, B = "http://127.0.0.1:" + PORT, F = "http://127.0.0.1:" + FILM_PORT;
const SHOTS = process.argv[2] || "", DAY = 86400000, LEFT = 200, LEN = 300;
let fail = 0; const ok = (c, m, why) => { console.log((c ? "PASS " : "FAIL ") + m + (c || !why ? "" : "\n     " + why)); if (!c) fail++; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const J = async (p, body, tok) => { const r = await fetch(B + p, { method: body ? "POST" : "GET", headers: Object.assign({ "Content-Type": "application/json" }, tok ? { Authorization: "Bearer " + tok } : {}), body: body ? JSON.stringify(body) : undefined }); return { status: r.status, d: await r.json().catch(() => null) }; };

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sc-cont-"));
  // the extension as shipped, plus leave to run on the local film page, and a card the test can read (it is closed to pages)
  const ext = path.join(tmp, "ext"); fs.cpSync(path.join(ROOT, "extension"), ext, { recursive: true });
  const mf = JSON.parse(fs.readFileSync(path.join(ext, "manifest.json"), "utf8")); mf.host_permissions.push("*://127.0.0.1/*");
  fs.writeFileSync(path.join(ext, "manifest.json"), JSON.stringify(mf));
  const fj = path.join(ext, "content", "film.js"); fs.writeFileSync(fj, fs.readFileSync(fj, "utf8").replace('attachShadow({ mode: "closed" })', 'attachShadow({ mode: "open" })'));
  const film = fs.readFileSync(path.join(__dirname, "fixtures", "film-5min.webm"));
  const site = http.createServer((q, s) => {
    if (q.url.indexOf("/film.webm") === 0) {                           // byte ranges, or the player cannot jump to where the film was left
      const m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || ""), a = m ? +m[1] : 0, z = m && m[2] ? +m[2] : film.length - 1;
      s.writeHead(m ? 206 : 200, Object.assign({ "Content-Type": "video/webm", "Accept-Ranges": "bytes", "Content-Length": z - a + 1 }, m ? { "Content-Range": "bytes " + a + "-" + z + "/" + film.length } : {}));
      return s.end(film.subarray(a, z + 1));
    }
    s.writeHead(200, { "Content-Type": "text/html" });
    s.end('<!doctype html><title>' + (q.url.indexOf("other") > 0 ? "Some Other Film" : "The Conjuring") + '</title><body style="margin:0;background:#111"><video id="v" src="/film.webm" playsinline style="width:1024px;height:576px"></video>' +
      // a streaming site picks the film up where it was left; here the address says where
      '<script>var v=document.getElementById("v");v.addEventListener("loadedmetadata",function(){v.currentTime=+(new URLSearchParams(location.search).get("t"))||0;v.play()})</script></body>');
  }).listen(FILM_PORT, "127.0.0.1");
  const srv = spawn("python3", ["-m", "uvicorn", "app:app", "--port", String(PORT)], { cwd: path.join(ROOT, "backend"),
    env: Object.assign({}, process.env, { SCENAPSE_DATA: path.join(tmp, "data"), SCENAPSE_STALE_MIN: "0.5" }), stdio: "ignore" });
  let ctx = null;
  const done = async () => { try { if (ctx) await ctx.close(); } catch (e) {} srv.kill(); site.close(); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {} console.log(fail ? fail + " FAILED" : "ALL PASS"); process.exit(fail ? 1 : 0); };
  try {
    for (let i = 0; i < 80; i++) { try { await fetch(B + "/api/health"); break; } catch (e) { await wait(300); } }
    const web = (await J("/api/signup", { name: "S", viewer_name: "come.back", email: "back@x.io", password: "longenough" })).d.token;
    const tok = async d => (await J("/api/signin", { who: "come.back", password: "longenough", device: d, label: d })).d.token;
    const extTok = await tok("ext");

    // yesterday: the film played to 3:20, then nothing more was heard and the server closed the Watch
    const leave = async title => {
      const t0 = Date.now() - DAY;
      const w = (await J("/api/watches", { title, service: "Local", duration_s: LEN, media_s: 0, wall_ms: t0, mode: "streaming", screen: "browser", identified_by: "extension" }, extTok)).d;
      await J("/api/watches/" + w.id + "/events", { kind: "play", media_s: 0, wall_ms: t0 + 1, source: "extension" }, extTok);
      for (let s = 20; s <= LEFT; s += 20) await J("/api/watches/" + w.id + "/events", { kind: "sync", media_s: s, wall_ms: t0 + s * 1000, source: "extension" }, extTok);
      await J("/api/devices/ping", {}, extTok);
      return w;
    };
    const old = await leave("The Conjuring");
    const full = async id => (await J("/api/watches/" + id, null, web)).d;
    ok((await full(old.id)).ended_ms !== null, "yesterday's Watch is closed, 3:20 into a five minute film");
    const rk = (await J("/api/rack", null, extTok)).d.items[0];
    // what the film's own scene map says about the place it was left
    const map = JSON.parse(fs.readFileSync(path.join(ROOT, "backend", "films", "scenes", "the-conjuring.json"), "utf8")).scenes, sec = t => t.split(":").reduce((a, x) => a * 60 + +x, 0);
    const ci = map.findIndex(x => sec(x.t0) <= LEFT && LEFT < sec(x.t1)), CUR = map[ci].film_side, PREV = map.slice(0, ci).filter(x => x.source !== "silence" && x.film_side).pop().film_side;
    ok(rk.status === "unfinished" && rk.left_s === LEFT, "the Rack knows it is unfinished and where it stopped");

    const profile = path.join(tmp, "profile");
    let own = null;
    const open = async () => {
      ctx = await pw.chromium.launchPersistentContext(profile, { channel: "chromium", headless: true, viewport: { width: 1024, height: 576 }, deviceScaleFactor: SHOTS ? 2 : 1,
        args: ["--disable-extensions-except=" + ext, "--load-extension=" + ext, "--autoplay-policy=no-user-gesture-required"] });
      const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent("serviceworker", { timeout: 15000 });
      own = await ctx.newPage(); await own.goto("chrome-extension://" + new URL(sw.url()).host + "/popup/popup.html");
    };
    await open();
    const X = (fn, arg) => own.evaluate(fn, arg);
    await X(o => chrome.storage.local.set({ server: o.B, token: o.t, who: "come.back", name: "S", minMinutes: 1, consent: { complete: true, at: Date.now() } }), { B, t: extTok });
    await X(() => new Promise(r => chrome.runtime.sendMessage({ sc: "setSite", id: "local", on: true, custom: { name: "Local", matches: ["*://127.0.0.1/*"] } }, r)));
    const card = (page, sel) => page.evaluate(s => { const h = document.querySelector("scenapse-wire"), n = h && h.shadowRoot && h.shadowRoot.querySelector(s); return n ? n.textContent.trim() : null; }, sel);
    const press = (page, a) => page.evaluate(k => { const h = document.querySelector("scenapse-wire"); h.shadowRoot.querySelector('[data-a="' + k + '"]').click(); }, a);
    const until = async (fn, n) => { for (let i = 0; i < (n || 40); i++) { const v = await fn(); if (v) return v; await wait(250); } return null; };
    // pictures only: the test server has no poster service, so the picture wears the site's own poster of the film
    const ART = "data:image/jpeg;base64," + fs.readFileSync(path.join(ROOT, "web", "img", "p-conjuring.jpg")).toString("base64");
    const shot = async (page, name) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true });
      await page.evaluate(src => { const o = document.querySelector("scenapse-wire").shadowRoot.querySelector("span.po"); if (o) { const i = document.createElement("img"); i.className = "po"; i.alt = ""; i.src = src; o.replaceWith(i); } }, ART).catch(() => {});
      await wait(150); await page.screenshot({ path: path.join(SHOTS, name) }); };

    // ---- another film: the usual question ----
    let page = await ctx.newPage(); await page.goto(F + "/other.html");
    ok(await until(async () => (await card(page, ".ng b")) === "WIRE up?"), "another film gets the usual question, on the pill (EXT-23)");
    await wait(1500);
    ok((await card(page, ".ng b")) === "WIRE up?" && !(await card(page, ".recap")) && !(await card(page, ".cnh")), "and it stays the usual question, with no Recap");
    await page.close();

    // ---- today: the same film plays again ----
    page = await ctx.newPage(); await page.goto(F + "/film.html?t=" + LEFT);
    ok(await until(async () => (await card(page, ".cnh")) === "Continue WIREing?"), "the film left yesterday: a small card asks Continue WIREing?", "it says: " + await card(page, ".h"));
    const l2 = await card(page, ".cnl"), recap = await card(page, ".cnp");
    ok(l2 === "Left at 3 min, yesterday", "it says where and when it was left (" + l2 + ")");
    const rc = () => page.evaluate(() => { const p = document.querySelector("scenapse-wire").shadowRoot.querySelector(".cnp"); return p ? Math.round(p.getBoundingClientRect().height) : -1; });
    ok(!!recap && recap.length > 12 && (await rc()) === 0, "the Recap is one word until asked for (its line is folded away)");
    await page.evaluate(() => { const h = document.querySelector("scenapse-wire").shadowRoot.querySelector(".rc").getBoundingClientRect(); window.__rc = [h.left + h.width / 2, h.top + h.height / 2]; });
    const rcAt = await page.evaluate(() => window.__rc); await page.mouse.move(rcAt[0], rcAt[1]); await wait(600);
    ok((await rc()) >= 18, "pointing at Recap unfolds the line (" + recap + ")");
    ok(recap === PREV && recap !== CUR, "and it tells the scene before the one the film stopped in, never that one", "stopped in: " + CUR + " | before: " + PREV);
    await shot(page, "continue-recap.png");
    await page.mouse.move(40, 500); await wait(600);
    ok((await rc()) === 0, "it folds away again");
    ok(await page.evaluate(() => document.getElementById("v").paused), "the film is held while the question is up");
    const measure = () => page.evaluate(() => { const s = document.querySelector("scenapse-wire").shadowRoot.querySelector(".sheet"), r = s.getBoundingClientRect(), q = n => n.getBoundingClientRect();
      const keys = [].map.call(s.querySelectorAll("button"), n => n.textContent.trim() || n.getAttribute("aria-label"));
      const out = [].filter.call(s.querySelectorAll("button,p,h1,img,.po"), n => q(n).right > r.right + .5 || q(n).bottom > r.bottom + .5 || q(n).left < r.left - .5).length;
      return { w: r.width, h: r.height, right: innerWidth - r.right, top: r.top, fits: s.scrollHeight <= s.clientHeight + 1, out, keys: keys.join(" | "), low: Math.min.apply(null, [].map.call(s.querySelectorAll("button,p,h1,b"), n => parseFloat(getComputedStyle(n).fontSize) || 99)) }; });
    let box = await measure();
    ok(box.right <= 24 && box.top <= 24 && box.w <= 360 && box.h <= 160, "it sits small in the top right corner (" + Math.round(box.w) + " x " + Math.round(box.h) + ", " + Math.round(box.right) + " from the right edge)");
    ok(box.keys === "Close | Yes | Recap | More", "its keys are a cross, Yes, Recap and the arrow; no Not now (" + box.keys + ")");
    ok(box.fits && !box.out && box.low >= 13, "everything on it is whole and no text is under 13 (smallest " + box.low + ")");
    await shot(page, "continue-corner.png");
    // the arrow opens the whole card in the same corner
    await press(page, "w");
    ok(await until(async () => (await card(page, ".h")) === "Continue WIREing?"), "the arrow opens the whole card");
    box = await measure();
    ok(box.right <= 24 && box.fits && box.h <= 576 && !box.out && box.low >= 13 && !/Not now/.test(box.keys) && /Close/.test(box.keys) && /Start a new Watch/.test(box.keys), "in the same corner, whole on a 576 high screen, with a cross, Continue and Start a new Watch (" + box.keys + ")");
    await shot(page, "continue-open.png");
    // the cross is the no: the film plays on, no Watch opens, and the film is not asked about again in this tab
    await press(page, "no"); await wait(1200);
    ok(await page.evaluate(() => !document.getElementById("v").paused && !document.querySelector("scenapse-wire")), "the cross closes it and the film plays on");
    ok((await J("/api/watches/current", null, web)).d.current_watch === null && (await full(old.id)).ended_ms !== null, "and nothing was opened");
    await page.close(); page = await ctx.newPage(); await page.goto(F + "/film.html?t=" + LEFT);
    ok(await until(async () => (await card(page, ".cnh")) === "Continue WIREing?"), "opened again, the film is asked about again");

    await press(page, "yes");
    const cur = await until(async () => (await J("/api/watches/current", null, web)).d.current_watch);
    ok(cur && cur.id === old.id, "Continue opens yesterday's Watch again, under its own number");
    ok(cur && cur.needs_arm === true, "the phone is asked for its double tap again");
    await until(async () => await card(page, '[data-a="force"]')); await shot(page, "continue-pocket.png");
    await press(page, "force");                                                    // no phone here: Start without it
    ok(await until(async () => await page.evaluate(() => !document.getElementById("v").paused), 60), "the leader counts in and the film rolls");
    await wait(18000);
    let d = await full(old.id);
    const kinds = d.events.map(e => e.kind), today = d.events.filter(e => e.wall_ms > Date.now() - 600000);
    ok(d.ended_ms === null && !kinds.includes("end"), "the Watch is open and its old end is gone");
    ok(today.some(e => e.kind === "play") && today.some(e => e.kind === "sync"), "today's film clock lands in it (" + today.map(e => e.kind).join(", ") + ")");
    ok((await J("/api/watches", null, web)).d.length === 1, "one Watch, not two");
    ok(await page.evaluate(() => !!document.querySelector("scenapse-wire")), "the WIREd chip is on the film");
    await press(page, "stop"); await wait(1500);
    d = await full(old.id);
    ok(d.ended_ms !== null, "Stop WIREing ends it");
    ok(d.summary.played_s > LEFT + 5 && d.summary.played_s < LEFT + 60, "today's minutes are added and the day in between is not film played (" + d.summary.played_s + " s played)", "a day would be 86400 s");
    ok(d.events[d.events.length - 1].media_s > LEFT + 5, "the film went on from where it was left (" + d.events[d.events.length - 1].media_s + " s)");
    await page.close();

    // ---- stopped by the viewer, back again: asked again ----
    // this time the site starts the film from the top: Continue itself puts it back where it was left
    page = await ctx.newPage(); await page.goto(F + "/film.html");
    ok(await until(async () => (await card(page, ".cnh")) === "Continue WIREing?"), "after the viewer's own Stop, the film is asked about again");
    ok(/^Left at 4 min, today$/.test(await card(page, ".cnl")), "left today this time (" + await card(page, ".cnl") + ")");
    await press(page, "yes");
    await until(async () => await card(page, '[data-a="force"]')); await press(page, "force");
    ok(await until(async () => await page.evaluate(() => !document.getElementById("v").paused), 60), "Continue again: the film rolls");
    const back = await page.evaluate(() => document.getElementById("v").currentTime);
    ok(back > LEFT + 5 && back < LEFT + 45, "a film the site started from the top is put back where it was left (" + back.toFixed(0) + " s)");
    await wait(20000);
    const at = await page.evaluate(() => document.getElementById("v").currentTime);

    // ---- the browser dies mid-film: no pause, no end, no goodbye ----
    const all = execSync("ps -eo pid=,args=").toString().split("\n").map(l => l.trim().match(/^(\d+)\s+(.*)$/)).filter(m => m && m[2].indexOf(profile) >= 0).map(m => m[1]);
    execSync("kill -9 " + all.join(" ")); try { await ctx.close(); } catch (e) {} ctx = null;
    console.log("  killed: " + all.length + " browser processes, the film at " + at.toFixed(0) + " s");
    d = await full(old.id);
    ok(d.ended_ms === null && d.events[d.events.length - 1].kind !== "pause", "the server heard no goodbye: the Watch is still open");
    await wait(34000);                                                             // past the quiet limit (30 s here, 20 min live)
    await open();                                                                  // the browser is opened again: it remembers no Watch
    ok((await X(() => chrome.storage.session.get({ live: null }).then(o => o.live))) === null, "the reopened browser holds no Watch of its own");
    page = await ctx.newPage(); await page.goto(F + "/film.html?t=" + Math.floor(at));
    ok(await until(async () => (await card(page, ".cnh")) === "Continue WIREing?", 60), "the film is still remembered: Continue WIREing?", "it says: " + await card(page, ".h"));
    d = await full(old.id);
    const pos = d.events[d.events.length - 1].media_s;
    ok(d.ended_ms !== null && Math.abs(pos - at) <= 16, "it was left where the server last heard of it (" + pos + " s, the film died at " + at.toFixed(0) + " s)", "the film clock is sent every 15 s");

    // ---- and a new Watch stays possible ----
    await press(page, "w"); await until(async () => await card(page, '[data-a="fresh"]'));
    await press(page, "fresh");
    const fresh = await until(async () => (await J("/api/watches/current", null, web)).d.current_watch);
    ok(fresh && fresh.id !== old.id, "Start a new Watch opens another Watch");
    ok((await full(old.id)).ended_ms !== null, "and leaves the unfinished one as it was");
  } catch (e) { ok(false, "test run", String(e && e.stack || e).split("\n").slice(0, 3).join(" | ")); }
  await done();
})();
