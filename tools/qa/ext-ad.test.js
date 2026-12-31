// An ad plays, the film that follows it waits for the pill, and a closed pill can be brought back on the film (EXT-27).
// The real extension in a real Chromium on local pages that behave like Prime Video: the ad and the film in ONE video
// with the service's ad timer on screen (no new play event when the ad ends), and the ad in a video of its own that
// hands over to the film. The local site is given Prime's ad marks and its corner offset for the run.
//   node tools/qa/ext-ad.test.js [folder for pictures]   (needs Playwright's Chromium and the backend's Python packages)
const pw = require("playwright"), { spawn } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path"), http = require("http");
const ROOT = path.join(__dirname, "..", ".."), PORT = 8791, FILM_PORT = 8792, B = "http://127.0.0.1:" + PORT, F = "http://127.0.0.1:" + FILM_PORT;
const SHOTS = process.argv[2] || "", EXT = process.env.SC_EXT || path.join(ROOT, "extension"), AD_MS = 5000, CLIP = process.env.SC_CLIP || "";   // SC_CLIP=folder saves the first walk as frames for a clip (with a pictures folder, so the player wears a still)
const STILL = SHOTS ? "data:image/jpeg;base64," + fs.readFileSync(path.join(ROOT, "web", "img", "p-madmax-wide.jpg")).toString("base64") : "";
let fail = 0; const ok = (c, m, why) => { console.log((c ? "PASS " : "FAIL ") + m + (c || !why ? "" : "\n     " + why)); if (!c) fail++; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const J = async (p, body, tok) => { const r = await fetch(B + p, { method: body ? "POST" : "GET", headers: Object.assign({ "Content-Type": "application/json" }, tok ? { Authorization: "Bearer " + tok } : {}), body: body ? JSON.stringify(body) : undefined }); let d = null; try { d = await r.json(); } catch (e) {} return { s: r.status, d }; };

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sc-ad-"));
  const ext = path.join(tmp, "ext"); fs.cpSync(EXT, ext, { recursive: true });
  const mf = JSON.parse(fs.readFileSync(path.join(ext, "manifest.json"), "utf8")); mf.host_permissions.push("*://127.0.0.1/*");
  fs.writeFileSync(path.join(ext, "manifest.json"), JSON.stringify(mf));
  const fj = path.join(ext, "content", "film.js"); let src = fs.readFileSync(fj, "utf8");
  const sites = fs.readFileSync(path.join(ext, "sites.js"), "utf8"), marks = /ad: (\[.*\]), dy: (\d+)/.exec(sites), nf = /ad: (\["\[data-uia[^\n]*?'\]"\])/.exec(sites);
  if (!marks || !nf) { console.log("FAIL Prime has its ad marks in sites.js"); process.exit(1); }
  const swap = (a, b, n) => { if (src.split(a).length - 1 !== n) { console.log("FAIL film.js has " + a); process.exit(1); } src = src.split(a).join(b); };
  swap('attachShadow({ mode: "closed" })', 'attachShadow({ mode: "open" })', 2);
  swap("var m = SITE && SITE.ad,", "var m = " + marks[1] + ".concat(" + nf[1] + "),", 1);          // the local site wears Prime's own marks
  swap("((SITE && SITE.dy) || 0)", marks[2], 2);
  fs.writeFileSync(fj, src);
  const film = fs.readFileSync(path.join(__dirname, "fixtures", "film-5min.webm"));
  const head = t => "<!doctype html><title>" + t + '</title><body style="margin:0;background:#0f171e;color:#aaa;font:14px system-ui"><div style="height:56px"></div>';
  // the player's own keys in its top right corner, as on Prime
  const keys = '<div style="position:absolute;top:18px;right:20px;display:flex;gap:22px;z-index:3">' + [0, 1, 2, 3].map(() => '<i style="width:26px;height:26px;border-radius:6px;background:rgba(255,255,255,.82)"></i>').join("") + "</div>" +
    '<div style="position:absolute;top:20px;left:24px;z-index:3;color:#fff;font:600 20px system-ui" class="atvwebplayersdk-title-text">Mad Max: Fury Road</div>';
  const box = inner => '<div id="player" style="position:relative;width:768px;height:432px;margin-left:128px;background:#000">' + inner + (STILL ? '<img alt="" src="' + STILL + '" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none">' : "") + keys + "</div>";
  const vtag = (id, extra) => '<video id="' + id + '" src="/film.webm" playsinline ' + (extra || "") + ' style="width:100%;height:100%;display:block"></video>';
  const lab = 'position:absolute;left:24px;bottom:24px;z-index:3;color:#fff;font:600 16px system-ui';
  // what each kind of player shows while an ad runs: Netflix's own label, and four players known only by their words
  const LABELS = { netflix: '<div id="adt" data-uia="ads-info-container" style="' + lab + '"><span data-uia="ads-info-text">Ad</span> <span data-uia="ads-info-time">5</span></div>',
    count: '<div id="adt" class="x9" style="' + lab + '"><span>Ad 1 of 2</span></div>', split: '<div id="adt" class="x9" style="' + lab + '"><span>Ad</span><span>0:05</span></div>',
    resume: '<div id="adt" class="x9" style="' + lab + '">Your video will resume in 5 seconds</div>', brk: '<div id="adt" class="x9" style="' + lab + '">Your show resumes after the break</div>' };
  const timer = '<div id="adt" class="atvwebplayersdk-ad-timer-text" style="position:absolute;left:24px;bottom:24px;z-index:3;color:#fff;font:600 16px system-ui">Ad 0:05</div>';
  const site = http.createServer((q, s) => {
    if (q.url.indexOf("/film.webm") === 0) {
      const m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || ""), a = m ? +m[1] : 0, z = m && m[2] ? +m[2] : film.length - 1;
      s.writeHead(m ? 206 : 200, Object.assign({ "Content-Type": "video/webm", "Accept-Ranges": "bytes", "Content-Length": z - a + 1 }, m ? { "Content-Range": "bytes " + a + "-" + z + "/" + film.length } : {}));
      return s.end(film.subarray(a, z + 1));
    }
    s.writeHead(200, { "Content-Type": "text/html" });
    // ad and film in one video: the ad timer goes, the film just runs on
    if (q.url.indexOf("/one/") === 0) return s.end(head("Local Films") + box(vtag("v", "autoplay") + (LABELS[(/k=(\w+)/.exec(q.url) || [])[1]] || timer)) +
      "<script>setTimeout(function(){window.adEnd=performance.now();window.adT=document.getElementById('v').currentTime;document.getElementById('adt').remove()}," + AD_MS + ")</script></body>");
    // the ad in a video of its own, then the film's video starts
    if (q.url.indexOf("/two/") === 0) return s.end(head("Local Films") + box(vtag("ad", "autoplay") + timer) +
      "<script>setTimeout(function(){var a=document.getElementById('ad'),v=document.createElement('video');v.id='v';v.src='/film.webm';v.playsInline=true;v.style.cssText='width:100%;height:100%;display:block';" +
      "window.adEnd=performance.now();window.adT=0;document.getElementById('adt').remove();a.replaceWith(v);v.play()}," + AD_MS + ")</script></body>");
    // an ad break in the middle: the film runs 6 s, the ad timer shows for 3 s, the film goes on
    if (q.url.indexOf("/mid/") === 0) return s.end(head("Local Films") + box(vtag("v", "")) +
      "<script>window.brk=function(){var d=document.createElement('div');d.id='adt';d.className='atvwebplayersdk-ad-timer-text';d.textContent='Ad 0:03';d.style.cssText='position:absolute;left:24px;bottom:24px;color:#fff';document.getElementById('player').appendChild(d);setTimeout(function(){d.remove();window.brkEnd=1},3000)}</script></body>");
    // not an ad: a film whose name starts with "Ad", with its clock
    if (q.url.indexOf("/astra/") === 0) return s.end(head("Ad Astra") + box(vtag("v", "autoplay") + '<div style="' + lab + '"><span>Ad Astra</span> <span>0:00 / 2:03:00</span></div>') + "</body>");
    s.end(head("Local Films") + box(vtag("v", "")) + "</body>");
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
    const until = async (fn, n) => { for (let i = 0; i < (n || 60); i++) { const v = await fn(); if (v) return v; await wait(100); } return null; };
    const Q = (page, fn, arg) => page.evaluate(new Function("a", "var h=document.querySelector('scenapse-wire'),r=h&&h.shadowRoot;if(!r)return null;return (" + fn.toString() + ")(r,a)"), arg);
    const vid = (p, id) => p.evaluate(i => { const v = document.getElementById(i); return v ? { paused: v.paused, t: v.currentTime } : null; }, id || "v");
    const pill = p => Q(p, r => { const n = r.querySelector(".ng"), b = n && n.querySelector("b"), d = r.querySelector(".dm"); return n ? { text: b ? b.textContent.trim() : "", held: n.classList.contains("held"), top: Math.round(n.getBoundingClientRect().top), dim: !!d && d.classList.contains("on"), whole: !!b && b.scrollWidth <= b.clientWidth + 1, dimW: d ? Math.round(d.getBoundingClientRect().width) : 0 } : null; });
    const shot = async (p, name) => { if (!SHOTS || CLIP) return; fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: path.join(SHOTS, name + ".png") }); };
    const back = p => p.evaluate(() => { const h = document.querySelector("scenapse-back"), b = h && h.shadowRoot && h.shadowRoot.querySelector("button"); if (!b) return null; const q = b.getBoundingClientRect(); return { on: b.classList.contains("on"), top: Math.round(q.top), right: Math.round(innerWidth - q.right), w: Math.round(q.width), h: Math.round(q.height) }; });

    const afterAd = async (name, url, adId) => {
      const p = await ctx.newPage(); await p.goto(F + url, { waitUntil: "commit" });
      await wait(AD_MS - 1500);
      const a = await vid(p, adId), pl = await pill(p);
      ok(a && !a.paused && a.t > 2 && !pl, name + ": the ad plays, nothing stops it and no pill covers it (ad at " + (a ? a.t.toFixed(1) : "?") + " s)");
      if (SHOTS) await shot(p, "ad-1-" + name.replace(/\W+/g, "-") + "-ad-plays");
      // SC_CLIP: the player, frame after frame with each frame's own time, from here until the pill has dimmed
      let rec = !!CLIP; const frames = [], loop = (async () => { fs.mkdirSync(CLIP || tmp, { recursive: true }); while (rec) { const t = Date.now(), fp = path.join(CLIP, "f" + String(frames.length).padStart(4, "0") + ".jpg"); await p.screenshot({ path: fp, type: "jpeg", quality: 92, clip: { x: 128, y: 56, width: 768, height: 432 } }); frames.push([fp, t]); } })();
      const up = await until(async () => { const x = await pill(p); return x && x.text === "WIRE up?" ? x : null; }, 60);
      await wait(1200);
      const v = await vid(p), ad = await p.evaluate(() => ({ t: window.adT })), x = await pill(p);
      ok(!!up, name + ": the pill comes when the ad ends");
      ok(v && v.paused && v.t - ad.t <= 0.6, name + ": the film is stopped as it starts (" + (v ? (v.t - ad.t).toFixed(2) : "?") + " s of film ran, " + (v && v.paused ? "still" : "running") + ")");
      ok(x && x.whole, name + ": the pill's words are whole");
      ok(x && x.held && x.dim && x.dimW === 768, name + ": while it waits the pill pulses and the film is dimmed");
      ok(x && x.top === 56 + 12 + 60, name + ": the pill sits under the player's own keys (top " + (x && x.top) + ")");
      if (SHOTS) await shot(p, "ad-2-" + name.replace(/\W+/g, "-") + "-film-waits");
      await wait(1500); const still = await vid(p);
      ok(still.paused && still.t === v.t, name + ": it stays stopped");
      await p.mouse.click(512, 300); await p.evaluate(() => document.getElementById("v").play()); await wait(1500);
      const go = await vid(p), y = await pill(p);
      ok(!go.paused && go.t > v.t + 0.8 && y && y.text === "WIRE up?" && y.whole && !y.held && !y.dim, name + ": his own press on play plays it, the pill stays, the dimming and the pulse go");
      if (SHOTS && !CLIP && adId === "v") for (let i = 0; i < 12; i++) { await p.screenshot({ path: path.join(SHOTS, "shrink-" + String(i).padStart(2, "0") + ".png"), clip: { x: 696, y: 110, width: 200, height: 64 } }); await wait(40); }
      await wait(4000); const z = await Q(p, r => { const n = r.querySelector(".ng"); return n ? { small: n.classList.contains("small"), op: +getComputedStyle(n).opacity } : null; });
      ok(z && z.small && z.op > 0.4 && z.op < 0.6, name + ": while the film plays the pill is the mark alone, dimmed (" + JSON.stringify(z) + ")");
      if (SHOTS) await shot(p, "ad-3-" + name.replace(/\W+/g, "-") + "-playing");
      if (CLIP) { rec = false; await loop; fs.writeFileSync(path.join(CLIP, "frames.txt"), frames.map((x, i) => "file '" + x[0] + "'\nduration " + (((frames[i + 1] || [0, x[1] + 60])[1] - x[1]) / 1000).toFixed(3)).join("\n") + "\n"); }
      return p;
    };
    let p = await afterAd("one video", "/one/fury", "v");
    if (CLIP) { await p.close(); return await done(); }
    // the way back: No, the goodbye line, then the cassette mark on the corner
    await p.mouse.move(820, 150); await wait(500);
    await Q(p, r => { r.querySelector('[data-a="no"]').click(); return true; });
    await wait(4200);
    ok(!(await pill(p)), "No: the pill is gone after its line");
    let b = await back(p);
    ok(b && !b.on, "the cassette mark is not on the film while nothing moves");
    await p.mouse.move(400, 300); await p.mouse.move(420, 310); await wait(800); b = await back(p);
    ok(b && b.on && b.top === 138 && b.w === 36 && b.h === 24, "the pointer moves: the cassette mark shows at the film's top right, under the player's keys (" + JSON.stringify(b) + ")");
    if (SHOTS) await shot(p, "back-1-mark");
    await wait(3800); b = await back(p);
    ok(b && !b.on, "three seconds without a move: it is gone again");
    await p.mouse.move(500, 320); await p.mouse.move(520, 330); await wait(800);
    const before = await vid(p);
    await p.mouse.click(1024 - 128 - 12 - 28, 128 + 22); await wait(900);
    const again = await pill(p), after = await vid(p);
    ok(again && again.text === "WIRE up?", "one press on the mark brings WIRE up? back");
    ok(!after.paused && after.t > before.t && !again.held, "and the film he is watching is not stopped for it");
    ok(!(await back(p)), "the mark is gone while the pill is up");
    if (SHOTS) await shot(p, "back-2-pill-again");
    await p.close();
    p = await afterAd("ad in its own video", "/two/fury", "ad"); await p.close();
    for (const k of ["netflix", "count", "split", "resume", "brk"]) { p = await afterAd({ netflix: "Netflix's label", count: "a player that says Ad 1 of 2", split: "a player that says Ad and 0:05 side by side", resume: "a player that says Your video will resume in", brk: "a player that says resumes after the break" }[k], "/one/fury?k=" + k, "v"); await p.close(); }
    // the way back in full screen: the player fills the screen, the pill is closed, the mark still comes and works
    p = await ctx.newPage(); await p.goto(F + "/film/fury", { waitUntil: "commit" });
    await until(async () => { const x = await pill(p); return x && x.text === "WIRE up?"; }, 60);
    await p.evaluate(() => document.addEventListener("keydown", () => document.getElementById("player").requestFullscreen(), { once: true }));
    await p.keyboard.press("f"); await wait(800);
    const fs1 = await p.evaluate(() => !!document.fullscreenElement && document.fullscreenElement.id === "player");
    await p.mouse.click(400, 400); await p.evaluate(() => document.getElementById("v").play()); await wait(600);
    await p.mouse.move(900, 90); await wait(500); await Q(p, r => { r.querySelector('[data-a="no"]').click(); return true; }); await wait(4200);
    await p.mouse.move(400, 300); await p.mouse.move(420, 310); await wait(800);
    const fb = await p.evaluate(() => { const h = document.querySelector("scenapse-back"), b = h && h.shadowRoot.querySelector("button"); if (!b) return null; const q = b.getBoundingClientRect(), top = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
      return { inside: h.parentNode === document.fullscreenElement, on: b.classList.contains("on"), hit: top === h, x: Math.round(q.left + q.width / 2), y: Math.round(q.top + q.height / 2), right: Math.round(innerWidth - q.right), op: +getComputedStyle(b).opacity }; });
    ok(fs1 && fb && fb.inside && fb.on && fb.hit && fb.right <= 40, "full screen: the cassette mark shows inside the full screen player, at its top right, and can be pressed (" + JSON.stringify(fb) + ")");
    if (SHOTS && !CLIP) await shot(p, "back-3-full-screen");
    if (fb) await p.mouse.click(fb.x, fb.y); await wait(900);
    const fp = await pill(p), still = await p.evaluate(() => ({ fs: !!document.fullscreenElement, inside: (document.querySelector("scenapse-wire") || {}).parentNode === document.fullscreenElement, playing: !document.getElementById("v").paused }));
    ok(fp && fp.text === "WIRE up?" && still.fs && still.inside && still.playing, "full screen: one press brings WIRE up? back, still in full screen, the film still playing (" + JSON.stringify(still) + ")");
    await p.close();
    p = await ctx.newPage(); await p.goto(F + "/astra/film", { waitUntil: "commit" });
    const au = await until(async () => { const x = await pill(p); return x && x.text === "WIRE up?" ? x : null; }, 40);
    ok(!!au, "a film called Ad Astra is not taken for an ad: its pill comes at once"); await p.close();
    // an ad break in the middle of a film he is watching, pill never answered: the film is not stopped after it
    p = await ctx.newPage(); await p.goto(F + "/mid/fury", { waitUntil: "commit" });
    await until(async () => { const x = await pill(p); return x && x.text === "WIRE up?"; }, 60);
    await p.mouse.click(512, 300); await p.evaluate(() => document.getElementById("v").play()); await wait(6000);
    await p.evaluate(() => window.brk()); await until(() => p.evaluate(() => window.brkEnd === 1), 50); await wait(1800);
    const mv = await vid(p), mp = await pill(p);
    ok(!mv.paused && mv.t > 9 && mp && !mp.held && !mp.dim, "an ad break in the middle of the film: the film goes on after it, nothing is stopped or dimmed (" + mv.t.toFixed(1) + " s, " + (mv.paused ? "still" : "running") + ")");
    await p.close();
  } catch (e) { ok(false, "the test ran through", String(e && e.stack || e)); }
  await done();
})();
