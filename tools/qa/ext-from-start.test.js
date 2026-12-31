// A player that cannot be wound back (Netflix): the Watch takes the film from its beginning all the same (EXT-28).
// The real extension in a real Chromium, a local server, and a local site that is given Netflix's `norewind` for the
// run. A film that ran before the double tap: the pill says "Play it from the beginning" with a Why?, the tap stops
// the film and starts nothing, and the Watch starts once the film is back at its start.
//   node tools/qa/ext-from-start.test.js [folder for pictures]   (needs Playwright's Chromium and the backend's Python packages)
const pw = require("playwright"), { spawn } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path"), http = require("http");
const ROOT = path.join(__dirname, "..", ".."), PORT = 8793, FILM_PORT = 8794, B = "http://127.0.0.1:" + PORT, F = "http://127.0.0.1:" + FILM_PORT, SHOTS = process.argv[2] || "";
const STILL = SHOTS ? "data:image/jpeg;base64," + fs.readFileSync(path.join(ROOT, "web", "img", "p-madmax-wide.jpg")).toString("base64") : "";
let fail = 0; const ok = (c, m, why) => { console.log((c ? "PASS " : "FAIL ") + m + (c || !why ? "" : "\n     " + why)); if (!c) fail++; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const J = async (p, body, tok) => { const r = await fetch(B + p, { method: body ? "POST" : "GET", headers: Object.assign({ "Content-Type": "application/json" }, tok ? { Authorization: "Bearer " + tok } : {}), body: body ? JSON.stringify(body) : undefined }); let d = null; try { d = await r.json(); } catch (e) {} return { s: r.status, d }; };

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sc-start-"));
  const ext = path.join(tmp, "ext"); fs.cpSync(path.join(ROOT, "extension"), ext, { recursive: true });
  const mf = JSON.parse(fs.readFileSync(path.join(ext, "manifest.json"), "utf8")); mf.host_permissions.push("*://127.0.0.1/*");
  fs.writeFileSync(path.join(ext, "manifest.json"), JSON.stringify(mf));
  const fj = path.join(ext, "content", "film.js"); let src = fs.readFileSync(fj, "utf8");
  if (!/norewind: true/.test(fs.readFileSync(path.join(ext, "sites.js"), "utf8")) || src.split("!!(SITE && SITE.norewind)").length !== 2) { console.log("FAIL Netflix is marked norewind and film.js reads it"); process.exit(1); }
  src = src.split('attachShadow({ mode: "closed" })').join('attachShadow({ mode: "open" })').replace("!!(SITE && SITE.norewind)", "true");   // the local site cannot be wound back either
  fs.writeFileSync(fj, src);
  const film = fs.readFileSync(path.join(__dirname, "fixtures", "film-5min.webm"));
  const site = http.createServer((q, s) => {
    if (q.url.indexOf("/film.webm") === 0) {
      const m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || ""), a = m ? +m[1] : 0, z = m && m[2] ? +m[2] : film.length - 1;
      s.writeHead(m ? 206 : 200, Object.assign({ "Content-Type": "video/webm", "Accept-Ranges": "bytes", "Content-Length": z - a + 1 }, m ? { "Content-Range": "bytes " + a + "-" + z + "/" + film.length } : {}));
      return s.end(film.subarray(a, z + 1));
    }
    s.writeHead(200, { "Content-Type": "text/html" });
    s.end("<!doctype html><title>" + (/whip/.test(q.url) ? "Whiplash" : "Mad Max: Fury Road") + '</title><body style="margin:0;background:#141414;color:#aaa;font:14px system-ui"><div style="height:56px"></div>' +
      '<div id="player" style="position:relative;width:768px;height:432px;margin-left:128px;background:#000"><video id="v" src="/film.webm" playsinline style="width:100%;height:100%;display:block"></video>' +
      (STILL ? '<img alt="" src="' + STILL + '" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none">' : "") + "</div></body>");
  }).listen(FILM_PORT, "127.0.0.1");
  const srv = spawn("python3", ["-m", "uvicorn", "app:app", "--port", String(PORT)], { cwd: path.join(ROOT, "backend"), env: Object.assign({}, process.env, { SCENAPSE_DATA: path.join(tmp, "data") }), stdio: "ignore" });
  let ctx = null, beat = null;
  const done = async () => { clearInterval(beat); try { if (ctx) await ctx.close(); } catch (e) {} srv.kill(); site.close(); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {} console.log(fail ? fail + " FAILED" : "ALL PASS"); process.exit(fail ? 1 : 0); };
  try {
    for (let i = 0; i < 80; i++) { try { await fetch(B + "/api/health"); break; } catch (e) { await wait(300); } }
    const web = (await J("/api/signup", { name: "S", viewer_name: "host.s", email: "host.s@x.io", password: "longenough" })).d.token;
    const tok = async d => (await J("/api/signin", { who: "host.s", password: "longenough", device: d, label: d })).d.token;
    const host = { web, ext: await tok("ext"), phone: await tok("phone") };
    await J("/api/devices/ping", {}, host.phone); beat = setInterval(() => { J("/api/devices/ping", {}, host.phone).catch(() => {}); }, 4000);
    ctx = await pw.chromium.launchPersistentContext(path.join(tmp, "profile"), { channel: "chromium", headless: true, viewport: { width: 1024, height: 576 }, deviceScaleFactor: SHOTS ? 2 : 1,
      args: ["--disable-extensions-except=" + ext, "--load-extension=" + ext, "--autoplay-policy=no-user-gesture-required"] });
    const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent("serviceworker", { timeout: 15000 });
    const own = await ctx.newPage(); await own.goto("chrome-extension://" + new URL(sw.url()).host + "/popup/popup.html");
    await own.evaluate(o => chrome.storage.local.set({ server: o.B, token: o.t, who: "host.s", name: "S", minMinutes: 1, consent: { complete: true, at: Date.now() } }), { B, t: host.ext });
    await own.evaluate(() => new Promise(r => chrome.runtime.sendMessage({ sc: "setSite", id: "local", on: true, custom: { name: "Local", matches: ["*://127.0.0.1/*"] } }, r)));
    const Q = (page, fn, arg) => page.evaluate(new Function("a", "var h=document.querySelector('scenapse-wire'),r=h&&h.shadowRoot;if(!r)return null;return (" + fn.toString() + ")(r,a)"), arg);
    const text = (page, sel) => Q(page, (r, s) => { const n = r.querySelector(s); return n ? n.textContent.trim() : null; }, sel);
    const press = (page, a) => Q(page, (r, k) => { r.querySelector('[data-a="' + k + '"]').click(); return true; }, a);
    const until = async (fn, n) => { for (let i = 0; i < (n || 40); i++) { const v = await fn(); if (v) return v; await wait(250); } return null; };
    const shot = async (page, name) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); await wait(500); await page.screenshot({ path: path.join(SHOTS, name) }); };
    const vid = page => page.evaluate(() => { const v = document.getElementById("v"); return { paused: v.paused, t: v.currentTime }; });
    const current = async () => (await J("/api/watches/current", null, host.web)).d.current_watch;
    const started = page => Q(page, r => !!r.querySelector(".ldr") || !!r.querySelector(".chip"));
    const fits = page => Q(page, r => { const n = r.querySelector(".ng"), b = n.querySelector("b"), w = n.querySelector(".wy"), q = n.getBoundingClientRect(), wq = w ? w.getBoundingClientRect() : null;
      return { whole: b.scrollWidth <= b.clientWidth + 1, inside: q.right <= innerWidth && q.left >= 0, why: wq ? { w: Math.round(wq.width), h: Math.round(wq.height), fs: parseFloat(getComputedStyle(w).fontSize) } : null }; });

    // ---- the film ran before the tap ----
    let page = await ctx.newPage(); await page.goto(F + "/fury.html");
    await until(async () => (await text(page, ".ng b")) === "WIRE up?");
    await press(page, "yes");
    ok(await until(async () => (await text(page, ".ng b")) === "Pocket your phone, tap it twice"), "Yes at the film's start: the usual line, no instruction", "it says: " + await text(page, ".ng b"));
    const w1 = await until(current);
    await page.mouse.click(400, 500); await page.evaluate(() => document.getElementById("v").play());
    ok(await until(async () => (await text(page, ".ng b")) === "Play it from the beginning", 40), "the film runs with no tap: the pill says Play it from the beginning", "it says: " + await text(page, ".ng b"));
    let f = await fits(page);
    ok((await text(page, ".ng .wy")) === "Why?" && f.whole && f.inside && f.why && f.why.fs >= 13 && f.why.h >= 28, "with a Why? beside it, the words whole (" + JSON.stringify(f) + ")");
    ok(!(await vid(page)).paused, "the film is not stopped for it: it is his to take back");
    await shot(page, "from-start-1-instruction.png");
    await press(page, "why");
    ok(await until(async () => (await text(page, ".ng b")) === "Netflix won\u2019t let Scenapse rewind it", 12) && (await text(page, ".ng .wy")) === "Got it", "Why? shows the reason, and only then", "it says: " + await text(page, ".ng b"));
    f = await fits(page); ok(f.whole && f.inside, "the reason is whole and on the screen");
    await shot(page, "from-start-2-why.png");
    await press(page, "why");
    ok(await until(async () => (await text(page, ".ng b")) === "Play it from the beginning", 12), "pressed again it is the instruction again");
    await wait(15000);
    ok((await text(page, ".ng b")) === "Play it from the beginning" && !(await Q(page, r => r.querySelector(".ng").classList.contains("small"))), "it stays as it is: it does not shrink away while the film is past its start");
    // the double tap while the film is past its start
    const before = (await vid(page)).t;
    const go = (await J("/api/watches/" + w1.id + "/arm", {}, host.phone)).d;
    ok(go && go.release === true, "the phone is tapped twice");
    await wait(2500);
    let v = await vid(page);
    ok(v.paused && Math.abs(v.t - before) < 2.5 && !(await started(page)), "the film stops where it is and nothing starts: no leader, no WIREd (film at " + v.t.toFixed(0) + " s)");
    ok((await text(page, ".ng b")) === "Play it from the beginning", "the pill still says Play it from the beginning");
    await shot(page, "from-start-3-tapped.png");
    await wait(2000); ok((await vid(page)).paused && !(await started(page)), "and it waits");
    // he takes the film back himself
    await page.evaluate(() => { document.getElementById("v").currentTime = 0; });
    ok(await until(() => started(page), 40), "the film is taken back to its beginning: the leader counts in");
    ok(await until(async () => (await text(page, ".chip b")) === "WIREd", 60), "then it is WIREd");
    await wait(1500); v = await vid(page);
    ok(!v.paused && v.t < 8, "and the film plays from its beginning (" + v.t.toFixed(1) + " s in)");
    await wait(6000); await J("/api/watches/" + w1.id + "/end", {}, host.phone); await wait(1200);
    const ev = (await J("/api/watches/" + w1.id + "/summary", null, host.web)).d; console.log("  summary: " + JSON.stringify(ev).slice(0, 420));
    ok(ev && Array.isArray(ev.seen) && ev.seen.length && ev.seen[0][0] <= 3 && !ev.seen.some(x => x[0] > 10 && x[0] < before + 5), "the Watch holds the film from its beginning and nothing that played before (" + JSON.stringify(ev && ev.seen) + ")");
    await page.close();

    // ---- tapped before the film ran: nothing changes ----
    page = await ctx.newPage(); await page.goto(F + "/whip.html");
    await until(async () => (await text(page, ".ng b")) === "WIRE up?");
    await press(page, "yes");
    await until(async () => (await text(page, ".ng b")) === "Pocket your phone, tap it twice");
    const w2 = await until(async () => { const c = await current(); return c && c.id !== w1.id ? c : null; });
    await J("/api/watches/" + w2.id + "/arm", {}, host.phone);
    ok(await until(() => started(page), 40), "tapped before the film ran: the leader counts in at once, no instruction");
    await page.close();
  } catch (e) { ok(false, "the test ran through", String(e && e.stack || e)); }
  await done();
})();
