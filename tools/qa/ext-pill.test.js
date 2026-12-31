// The WIRE up pill (EXT-23) and the host's tap as the go of a Splice (BE-24). The real extension in a real Chromium,
// a real local server, a five minute film that sits in a page with room around it. The film is never stopped to
// ask: a velvet pill is on its top right corner before play. No closes it with a line; Yes says what to do and
// speaks up when the film rolls untapped; the phone's double tap takes the film back to where play was pressed,
// puts the window in full screen and counts it in. In a Splice the card lists who is in and who has tapped, the
// pill keeps the count, and only the host's tap starts the film.
//   node tools/qa/ext-pill.test.js [folder for pictures]   (Linux or macOS; needs Playwright's Chromium and the backend's Python packages; about 2 min)
const pw = require("playwright"), { spawn } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path"), http = require("http");
const ROOT = path.join(__dirname, "..", ".."), PORT = 8797, FILM_PORT = 8798, B = "http://127.0.0.1:" + PORT, F = "http://127.0.0.1:" + FILM_PORT;
const SHOTS = process.argv[2] || "";
// pictures only: the test film is one flat colour, so the player wears a still from a film
const STILL = SHOTS ? "data:image/jpeg;base64," + fs.readFileSync(path.join(ROOT, "web", "img", "p-madmax-wide.jpg")).toString("base64") : "";
let fail = 0; const ok = (c, m, why) => { console.log((c ? "PASS " : "FAIL ") + m + (c || !why ? "" : "\n     " + why)); if (!c) fail++; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const J = async (p, body, tok) => { const r = await fetch(B + p, { method: body ? "POST" : "GET", headers: Object.assign({ "Content-Type": "application/json" }, tok ? { Authorization: "Bearer " + tok } : {}), body: body ? JSON.stringify(body) : undefined }); let d = null; try { d = await r.json(); } catch (e) {} return { s: r.status, d }; };

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sc-pill-"));
  const ext = path.join(tmp, "ext"); fs.cpSync(path.join(ROOT, "extension"), ext, { recursive: true });
  const mf = JSON.parse(fs.readFileSync(path.join(ext, "manifest.json"), "utf8")); mf.host_permissions.push("*://127.0.0.1/*");
  fs.writeFileSync(path.join(ext, "manifest.json"), JSON.stringify(mf));
  const fj = path.join(ext, "content", "film.js"); fs.writeFileSync(fj, fs.readFileSync(fj, "utf8").replace('attachShadow({ mode: "closed" })', 'attachShadow({ mode: "open" })'));
  const film = fs.readFileSync(path.join(__dirname, "fixtures", "film-5min.webm"));
  const site = http.createServer((q, s) => {
    if (q.url.indexOf("/film.webm") === 0) {
      const m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || ""), a = m ? +m[1] : 0, z = m && m[2] ? +m[2] : film.length - 1;
      s.writeHead(m ? 206 : 200, Object.assign({ "Content-Type": "video/webm", "Accept-Ranges": "bytes", "Content-Length": z - a + 1 }, m ? { "Content-Range": "bytes " + a + "-" + z + "/" + film.length } : {}));
      return s.end(film.subarray(a, z + 1));
    }
    const name = /fury/.test(q.url) ? "Mad Max: Fury Road" : /whip/.test(q.url) ? "Whiplash" : "Sinners";
    s.writeHead(200, { "Content-Type": "text/html" });
    // a watch page: the player has the page around it, and the film does not start by itself
    s.end("<!doctype html><title>" + name + '</title><body style="margin:0;background:#16171a;color:#aaa;font:14px system-ui"><div style="height:56px;padding:18px 24px">Local Films</div>' +
      '<div id="player" style="position:relative;width:768px;height:432px;margin-left:128px;background:#000"><video id="v" src="/film.webm" playsinline style="width:100%;height:100%;display:block"></video>' + (STILL ? '<img alt="" src="' + STILL + '" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">' : "") + '</div>' +
      '<p style="margin:16px 128px">' + name + "</p></body>");
  }).listen(FILM_PORT, "127.0.0.1");
  const srv = spawn("python3", ["-m", "uvicorn", "app:app", "--port", String(PORT)], { cwd: path.join(ROOT, "backend"), env: Object.assign({}, process.env, { SCENAPSE_DATA: path.join(tmp, "data") }), stdio: "ignore" });
  let ctx = null, beat = null;
  const done = async () => { clearInterval(beat); try { if (ctx) await ctx.close(); } catch (e) {} srv.kill(); site.close(); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {} console.log(fail ? fail + " FAILED" : "ALL PASS"); process.exit(fail ? 1 : 0); };
  try {
    for (let i = 0; i < 80; i++) { try { await fetch(B + "/api/health"); break; } catch (e) { await wait(300); } }
    const mk = async (name, vn) => { const web = (await J("/api/signup", { name, viewer_name: vn, email: vn + "@x.io", password: "longenough" })).d.token;
      const tok = async d => (await J("/api/signin", { who: vn, password: "longenough", device: d, label: d })).d.token; return { web, ext: await tok("ext"), phone: await tok("phone") }; };
    const host = await mk("S", "host.h"), asha = await mk("A", "friend.a");
    // the host's phone is set up and in reach the whole time
    await J("/api/devices/ping", {}, host.phone); beat = setInterval(() => { J("/api/devices/ping", {}, host.phone).catch(() => {}); }, 4000);

    ctx = await pw.chromium.launchPersistentContext(path.join(tmp, "profile"), { channel: "chromium", headless: true, viewport: { width: 1024, height: 576 }, deviceScaleFactor: SHOTS ? 2 : 1,
      args: ["--disable-extensions-except=" + ext, "--load-extension=" + ext, "--autoplay-policy=no-user-gesture-required"] });
    const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent("serviceworker", { timeout: 15000 });
    const own = await ctx.newPage(); await own.goto("chrome-extension://" + new URL(sw.url()).host + "/popup/popup.html");
    const X = (fn, arg) => own.evaluate(fn, arg);
    await X(o => chrome.storage.local.set({ server: o.B, token: o.t, who: "host.h", name: "S", minMinutes: 1, consent: { complete: true, at: Date.now() } }), { B, t: host.ext });
    await X(() => new Promise(r => chrome.runtime.sendMessage({ sc: "setSite", id: "local", on: true, custom: { name: "Local", matches: ["*://127.0.0.1/*"] } }, r)));
    const Q = (page, fn, arg) => page.evaluate(new Function("a", "var h=document.querySelector('scenapse-wire'),r=h&&h.shadowRoot;if(!r)return null;return (" + fn.toString() + ")(r,a)"), arg);
    const text = (page, sel) => Q(page, (r, s) => { const n = r.querySelector(s); return n ? n.textContent.trim() : null; }, sel);
    const press = (page, a) => Q(page, (r, k) => { r.querySelector('[data-a="' + k + '"]').click(); return true; }, a);
    const until = async (fn, n) => { for (let i = 0; i < (n || 40); i++) { const v = await fn(); if (v) return v; await wait(250); } return null; };
    const shot = async (page, name) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); await wait(500); await page.screenshot({ path: path.join(SHOTS, name) }); };
    const vid = page => page.evaluate(() => { const v = document.getElementById("v"), q = v.getBoundingClientRect(); return { paused: v.paused, t: v.currentTime, l: q.left, t0: q.top, r: q.right, b: q.bottom, w: q.width, h: q.height }; });
    const pillBox = page => Q(page, r => { const n = r.querySelector(".ng"); if (!n) return null; const q = n.getBoundingClientRect(), b = n.querySelector("b").getBoundingClientRect(), o = n.querySelector(".ot");
      return { l: q.left, t: q.top, r: q.right, b: q.bottom, w: q.width, h: q.height, words: b.width, keys: o ? o.getBoundingClientRect().width : 0, bg: getComputedStyle(n).backgroundColor, op: +getComputedStyle(n).opacity, small: n.classList.contains("small"),
        badge: n.querySelector(".al") ? getComputedStyle(n.querySelector(".al")).transform : "", mark: !!n.querySelector(".mk svg"), fs: parseFloat(getComputedStyle(n).fontSize) }; });
    const current = async () => (await J("/api/watches/current", null, host.web)).d.current_watch;
    const QUOTES = ["I\u2019ll be back.", "Tomorrow is another day.", "I\u2019ll be right here.", "So long, partner."];

    // ---- before play: the pill is there, the film is left alone ----
    let page = await ctx.newPage(); await page.goto(F + "/sinners.html");
    ok(await until(async () => (await text(page, ".ng b")) === "WIRE up?"), "a film on the page, not playing yet: the pill asks WIRE up?", "it says: " + await text(page, ".ng b"));
    await wait(800);
    let v = await vid(page), p = await pillBox(page);
    ok(v.paused && v.t === 0, "before play is pressed");
    ok(p && p.r <= v.r - 8 && p.r >= v.r - 24 && p.t >= v.t0 + 8 && p.t <= v.t0 + 24, "it sits on the film's own top right corner, not the page's", JSON.stringify([p, v]));
    ok(p.bg === "rgb(122, 20, 34)" && p.mark && Math.round(p.h) === 44 && p.fs >= 13, "a velvet pill with the cassette mark (" + p.bg + ")");
    ok(p.keys < 2, "Yes and No are tucked away until it is pointed at");
    ok(!(await text(page, ".sheet")), "no card is on the screen");
    await shot(page, "pill-before-play.png");
    await page.mouse.move(p.l + 30, p.t + 22); await wait(800);
    let open = await pillBox(page);
    const keys = await Q(page, r => [].map.call(r.querySelectorAll(".ng button"), n => n.textContent.trim() || n.getAttribute("aria-label")).join(" | "));
    ok(open.keys > 150 && keys === "Yes | No | Splice with friends | Open the card", "pointed at, it opens: " + keys);
    ok(open.r === p.r && open.l >= v.l, "it grows to the left and stays on the film");
    await shot(page, "pill-hover.png");
    await page.mouse.move(300, 520);
    // play: nothing stops it
    await page.mouse.click(400, 500); await page.evaluate(() => document.getElementById("v").play());   // his own press: a film that starts with no press waits for the pill (EXT-25)
    await wait(2500);
    v = await vid(page);
    ok(!v.paused && v.t > 1.5, "play is pressed and the film plays: nothing holds it (" + v.t.toFixed(1) + " s in)");
    ok((await current()) === null, "and no Watch is open");
    // the film plays: only the mark, and dimmed while the pointer is still
    await wait(4500); p = await pillBox(page);
    ok(p.small && p.words < 2 && p.op > 0.4 && p.op < 0.6, "once the film plays it shrinks to the mark and dims (" + JSON.stringify({ small: p.small, words: p.words, op: p.op }) + ")");
    await page.mouse.move(320, 500); await wait(900); p = await pillBox(page);
    ok(p.op > 0.9, "the pointer moves and it is back");
    // No: a line, then gone
    await page.mouse.move(p.l + 20, p.t + 22); await wait(700); await press(page, "no"); await wait(500);
    const bye = await text(page, ".ng b");
    ok(QUOTES.indexOf(bye) >= 0, "No closes it with a line from a film: " + bye);
    await shot(page, "pill-no.png");
    await wait(4000);
    ok(await page.evaluate(() => !document.querySelector("scenapse-wire") && !document.getElementById("v").paused), "then it is gone and the film plays on");
    await wait(2500);
    ok(await page.evaluate(() => !document.querySelector("scenapse-wire")), "and this film is not asked about again in this tab");
    ok((await current()) === null, "nothing was opened");
    await page.close();

    // ---- Yes, then the film rolls untapped ----
    page = await ctx.newPage(); await page.goto(F + "/sinners.html");
    await until(async () => (await text(page, ".ng b")) === "WIRE up?");
    await page.evaluate(() => { const v = document.getElementById("v"); v.currentTime = 20; });
    await press(page, "yes");
    ok(await until(async () => (await text(page, ".ng b")) === "Pocket your phone, tap it twice"), "Yes: the pill says Pocket your phone, tap it twice", "it says: " + await text(page, ".ng b"));
    const w1 = await until(current);
    ok(w1 && w1.needs_arm === true, "the Watch is open and waits for the phone's double tap");
    ok((await vid(page)).paused, "the film is still the viewer's to start");
    await shot(page, "pill-yes.png");
    await page.mouse.click(400, 500); await page.evaluate(() => document.getElementById("v").play());   // his own press: a film that starts with no press waits for the pill (EXT-25)
    ok(await until(async () => (await text(page, ".ng b")) === "Ah... excuse me", 20), "the film is started with no tap: Ah... excuse me", "it says: " + await text(page, ".ng b"));
    await shot(page, "pill-excuse-me.png");
    ok(await until(async () => (await text(page, ".ng b")) === "You\u2019re starting without me", 24), "then: You're starting without me");
    ok(await until(async () => (await text(page, ".ng b")) === "You haven\u2019t WIREd yet", 32), "then: You haven't WIREd yet");
    await shot(page, "pill-not-wired.png");
    await page.mouse.move(300, 520);
    ok(await until(async () => { const q = await pillBox(page); return q && q.small && q.words < 2 && q.op === 1 && /matrix\(1, 0, 0, 1/.test(q.badge); }, 40), "said once, it is only the mark with a badge on its corner, and it stays");
    p = await pillBox(page); ok(p.w <= 60 && !(await vid(page)).paused, "small (" + Math.round(p.w) + " wide) and the film was never stopped");
    await shot(page, "pill-badge.png");
    await page.mouse.move(p.l + 20, p.t + 22); await wait(900); open = await pillBox(page);
    ok(open.words > 100 && (await Q(page, r => r.querySelector(".ng .xb").getBoundingClientRect().width)) >= 32, "pointed at, the words and the cross are back");
    await page.mouse.move(300, 520);
    // the phone's double tap: back to where play was pressed, the window in full screen, the leader, WIREd
    const before = (await vid(page)).t;
    const go = (await J("/api/watches/" + w1.id + "/arm", {}, host.phone)).d;
    ok(go && go.release === true && go.host_go === false, "the phone is tapped twice: alone, that is the go");
    ok(await until(async () => await page.evaluate(() => !!document.querySelector("scenapse-wire")) && (await Q(page, r => !!r.querySelector(".ldr") || !!r.querySelector(".chip"))), 40), "the leader counts in");
    const held = await vid(page);
    ok(before > 30 && Math.abs(held.t - 20) < 1.5, "the film went back to where play was pressed (was at " + before.toFixed(0) + " s, now " + held.t.toFixed(1) + " s)");
    ok(await until(async () => (await text(page, ".chip b")) === "WIREd", 60), "then the pill is the WIREd chip, in the same corner");
    const st = await X(() => new Promise(r => chrome.windows.getAll(ws => r(ws.map(w => w.state).join()))));
    v = await vid(page); const vp = await page.evaluate(() => [innerWidth, innerHeight]);
    console.log("  window: " + st + ", film " + Math.round(v.w) + " x " + Math.round(v.h) + " in " + vp.join(" x "));
    ok(v.w >= vp[0] - 2 && v.h >= vp[1] - 2 && v.l <= 1 && v.t0 <= 1, "the film fills the window");
    ok(/fullscreen/.test(st), "and the browser window is in full screen", "window state: " + st + " (a headless browser may have no real window)");
    ok(!v.paused, "and it is playing");
    await shot(page, "pill-wired-full.png");
    await press(page, "stop"); await wait(1500);
    v = await vid(page);
    ok(v.w === 768 && v.h === 432, "Stop WIREing: the player is back in its place (" + v.w + " x " + v.h + ")");
    await page.close();

    // ---- Yes, then the cross after it spoke up ----
    page = await ctx.newPage(); await page.goto(F + "/whip.html");
    await until(async () => (await text(page, ".ng b")) === "WIRE up?");
    await press(page, "yes"); await until(async () => (await text(page, ".ng b")) === "Pocket your phone, tap it twice");
    await page.mouse.click(400, 500); await page.evaluate(() => document.getElementById("v").play());   // his own press: a film that starts with no press waits for the pill (EXT-25)
    await until(async () => (await text(page, ".ng b")) === "Ah... excuse me", 20);
    await press(page, "cancel"); await wait(400);
    ok((await text(page, ".ng b")) === "So close, yet so far. Bye.", "the cross on it says So close, yet so far. Bye.");
    await wait(4000);
    ok(await page.evaluate(() => !document.querySelector("scenapse-wire") && !document.getElementById("v").paused) && (await current()) === null, "then it goes, the Watch is called off and the film plays on");
    await page.close();

    // ---- Splice: the card lists who is in and who tapped, the pill keeps count, the host taps last ----
    page = await ctx.newPage(); await page.setViewportSize({ width: 1280, height: 720 }); await page.goto(F + "/fury.html");
    await until(async () => (await text(page, ".ng b")) === "WIRE up?");
    await press(page, "psplice");
    ok(await until(async () => await text(page, ".sheet .code"), 60), "the Splice key opens the card with the code to scan");
    const code = await text(page, ".sheet .code"), sheet = await Q(page, r => { const q = r.querySelector(".sheet").getBoundingClientRect(); return { r: q.right, t: q.top, b: q.bottom }; });
    v = await vid(page);
    ok(sheet.r <= v.r - 8 && sheet.t >= v.t0 + 8, "the card opens where the pill was");
    ok(await until(async () => /You tap last/.test(await text(page, ".hint") || "")), "it tells the host: " + await text(page, ".hint"));
    ok(await until(async () => (await text(page, ".h")) === "Friends tap first", 16), "and its headline asks the friends first: " + await text(page, ".h"));
    const w2 = await current();
    const joined = (await J("/api/splices/join", { code, consent: true }, asha.phone)).d;
    ok(joined && joined.current_watch, "a friend scans the code and is in");
    const rows = () => Q(page, r => [].map.call(r.querySelectorAll(".trk .tb"), b => b.querySelector("small").textContent + " > " + [].map.call(b.querySelectorAll(".tp"), n => n.querySelector("b").textContent + (n.classList.contains("on") ? " tapped" : " waiting")).join(", ")).join(" | "));
    ok(await until(async () => (await rows()) === "Friends, any order > A waiting | Host, last > You waiting", 30), "the card tracks who is in, friends first, the host last: " + await rows());
    ok((await text(page, ".hint")) === "0 of 1 tapped. You tap last.", "and says where things stand: " + await text(page, ".hint"));
    await shot(page, "splice-card.png");
    let g = (await J("/api/watches/" + joined.current_watch.id + "/arm", {}, asha.phone)).d;
    ok(g.release === false && g.host_go === true, "the friend taps: that says ready, the film does not start");
    ok(await until(async () => (await rows()) === "Friends, any order > A tapped | Host, last > You waiting", 30), "and the tracker shows it: " + await rows());
    ok((await Q(page, r => r.querySelector(".trk").classList.contains("rdy") && !!r.querySelector(".tp.on u svg"))) && (await text(page, ".hint")) === "Everyone\u2019s in. Your double tap starts the film.", "every friend has tapped: the host's turn is lit, " + await text(page, ".hint"));
    ok((await text(page, ".h")) === "Pocket your phone, tap it twice", "now the headline asks the host: " + await text(page, ".h"));
    const beds = await Q(page, r => { const q = n => n.getBoundingClientRect(), b = [].map.call(r.querySelectorAll(".trk .tb"), q), d = q(r.querySelector(".tg .tp i")), n = q(r.querySelector(".tg .tp b"));
      return { h: b.map(x => Math.round(x.height)), inside: d.top >= b[1].top && n.bottom <= b[1].bottom && d.left >= b[1].left && d.right <= b[1].right }; });
    ok(beds.h[0] === beds.h[1] && beds.h[1] >= 96 && beds.inside, "the friends' box and the host's box are one height and the host sits inside his (" + beds.h.join(" and ") + ")", JSON.stringify(beds));
    await shot(page, "splice-card-tapped.png");
    ok((await Q(page, r => { const s = r.querySelector(".sheet"); return s.getBoundingClientRect().bottom <= innerHeight && s.scrollHeight <= s.clientHeight + 1; })), "the card is whole on a 1280 x 720 laptop screen, nothing to scroll");
    await press(page, "fold");
    ok(await until(async () => (await text(page, ".ng b")) === "Everyone\u2019s in. Your double tap starts the film"), "closed, the pill keeps the tracker's words: " + await text(page, ".ng b"));
    ok((await Q(page, r => [].map.call(r.querySelectorAll(".ng .dt i"), n => n.className).join())) === "on,h", "and its dots: one friend lit, then the host's");
    await shot(page, "splice-pill.png");
    ok((await vid(page)).paused && (await J("/api/watches/" + w2.id + "/go", null, host.ext)).d.release === false, "the film waits for the host");
    g = (await J("/api/watches/" + w2.id + "/arm", {}, host.phone)).d;
    ok(g.release === true, "the host taps last: that is the go");
    ok(await until(async () => (await text(page, ".chip b")) === "WIREd", 80), "the film counts in and rolls, WIREd");
    ok(!(await vid(page)).paused, "it is playing");
    await press(page, "stop"); await wait(800);
  } catch (e) { ok(false, "the test ran through", e.stack || String(e)); }
  await done();
})();
