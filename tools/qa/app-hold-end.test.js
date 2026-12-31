// "Press and hold to end the Watch" on the phone's recording screen ends the Watch on the server, not only the
// phone's recording (BE-22). The real page (android/web-app/app-record.html) against a real local server, with a
// stand-in for the native recorder. Twice: with signal, and with the first try lost (the end is kept and sent again).
//   node tools/qa/app-hold-end.test.js      (needs Playwright's Chromium and the backend's Python packages; about 40 s)
const pw = require("playwright"), { spawn } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path"), http = require("http");
const ROOT = path.join(__dirname, "..", ".."), PORT = 8797, APP_PORT = 8798, B = "http://127.0.0.1:" + PORT, A = "http://127.0.0.1:" + APP_PORT;
const SLOT = "scenapse-app";      // where the page keeps its sign-in and what it still owes the server
let fail = 0; const ok = (c, m, why) => { console.log((c ? "PASS " : "FAIL ") + m + (c || !why ? "" : "\n     " + why)); if (!c) fail++; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const J = async (p, body, tok) => { const r = await fetch(B + p, { method: body ? "POST" : "GET", headers: Object.assign({ "Content-Type": "application/json" }, tok ? { Authorization: "Bearer " + tok } : {}), body: body ? JSON.stringify(body) : undefined }); return { status: r.status, d: await r.json().catch(() => null) }; };
// the native recorder as the page sees it (WireRecorderPlugin): start, stop, status, the double tap
const NATIVE = `(function(){ if(window.top!==window) return; var L={}, st={on:false,armed:false,knockWaiting:false,knockPeaks:"",rows:0,sent:0,pending:0,elapsedMs:0};
 function emit(e,d){(L[e]||[]).forEach(function(f){f(d)})} window.__stops=0;
 var R={ start:function(o){st.on=true;st.rows=1200;st.elapsedMs=12000;emit('status',st);return Promise.resolve(st)},
  stop:function(){window.__stops++;st.on=false;emit('status',st);return Promise.resolve(st)}, status:function(){return Promise.resolve(Object.assign({},st))},
  armKnock:function(o){st.knockWaiting=true;emit('status',st);return Promise.resolve(st)}, disarmKnock:function(){st.knockWaiting=false;return Promise.resolve(st)},
  setArmed:function(){st.armed=true;st.knockWaiting=false;emit('status',st);return Promise.resolve(st)},
  takeLaunchLink:function(){return Promise.resolve({url:""})}, batteryStatus:function(){return Promise.resolve({unrestricted:true,maker:'x'})}, bodySources:function(){return Promise.resolve({})},
  addListener:function(e,f){(L[e]=L[e]||[]).push(f);return Promise.resolve({remove:function(){}})} };
 window.__knock=function(){st.armed=true;st.knockWaiting=false;emit('knock',{peaks:[],how:'knock'});emit('status',st)};
 window.Capacitor={isNativePlatform:function(){return true},Plugins:{WireRecorder:R}}; })();`;
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png" };

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sc-hold-"));
  // the app's screens: its own files first, then the site's (as android/tools/copy-web.js lays them out in the app)
  const app = http.createServer((q, s) => {
    const rel = decodeURIComponent(q.url.split("?")[0]).replace(/\.\.+/g, "");
    const f = [path.join(ROOT, "android", "web-app", rel), path.join(ROOT, "web", rel)].find(x => fs.existsSync(x) && fs.statSync(x).isFile());
    if (!f) { s.writeHead(404); return s.end(); }
    s.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); s.end(fs.readFileSync(f));
  }).listen(APP_PORT, "127.0.0.1");
  const srv = spawn("python3", ["-m", "uvicorn", "app:app", "--port", String(PORT)], { cwd: path.join(ROOT, "backend"),
    env: Object.assign({}, process.env, { SCENAPSE_DATA: path.join(tmp, "data") }), stdio: "ignore" });
  let br = null;
  const done = async () => { try { if (br) await br.close(); } catch (e) {} srv.kill(); app.close(); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {} console.log(fail ? fail + " FAILED" : "ALL PASS"); process.exit(fail ? 1 : 0); };
  try {
    for (let i = 0; i < 80; i++) { try { await fetch(B + "/api/health"); break; } catch (e) { await wait(300); } }
    const web = (await J("/api/signup", { name: "S", viewer_name: "hold.end", email: "hold@x.io", password: "longenough" })).d.token;
    const tok = async d => (await J("/api/signin", { who: "hold.end", password: "longenough", device: d, label: d })).d.token;
    const extTok = await tok("ext"), phone = await tok("phone");
    const legal = (await J("/api/legal")).d, yes = {}; legal.consents.forEach(k => { yes[k.id] = true; });       // the viewer agreed at sign-up
    await J("/api/me/consent", { grants: yes, surface: "android" }, web);
    br = await pw.chromium.launch();

    const round = async (label, loseFirst) => {
      const w = (await J("/api/watches", { title: "Held Down", media_s: 0, duration_s: 7200, wall_ms: Date.now() - 600000 }, extTok)).d;
      await J("/api/watches/" + w.id + "/events", { kind: "play", media_s: 0, wall_ms: Date.now() - 599000 }, extTok);
      const ctx = await br.newContext({ viewport: { width: 384, height: 832 } });
      await ctx.addInitScript(o => { if (window.top !== window) return; localStorage.setItem(o.slot, JSON.stringify({ server: o.B, token: o.tok, who: "hold.end" })); (0, eval)(o.native); }, { slot: SLOT, B, tok: phone, native: NATIVE });
      const pg = await ctx.newPage(); const errs = []; pg.on("pageerror", e => errs.push(e.message));
      let lost = 0;
      if (loseFirst) await pg.route("**/api/watches/*/end", r => { if (lost++ < 1) return r.abort("internetdisconnected"); return r.continue(); });
      await pg.goto(A + "/app-record.html");      await pg.waitForSelector("#vDetect:not([hidden])", { timeout: 15000 }); await wait(1500);
      await pg.evaluate(() => window.__knock());                       // the double tap, heard by the recorder
      await pg.waitForSelector("#pocket:not([hidden])", { timeout: 10000 });
      ok(true, label + ": the phone is recording this Watch (the recording screen is up)");
      const box = await pg.locator("#hold").boundingBox();
      await pg.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await pg.mouse.down(); await wait(1000); await pg.mouse.up();
      await wait(1500);
      ok((await J("/api/watches/current", null, web)).d.current_watch !== null && await pg.evaluate(() => window.__stops) === 0, label + ": a hold let go after one second ends nothing");
      await pg.mouse.down(); await wait(2300); await pg.mouse.up();
      ok(await pg.evaluate(() => window.__stops) === 1, label + ": the hold stops the phone's recording");
      let ended = null; for (let i = 0; i < 12 && !ended; i++) { await wait(500); const d = (await J("/api/watches/" + w.id, null, web)).d; if (d.ended_ms) ended = d; }
      ok(!!ended, label + ": and ends the Watch on the server" + (loseFirst ? " once the signal is back (first try lost)" : ""));
      const ends = ended ? ended.events.filter(e => e.kind === "end") : [];
      ok(ends.length === 1 && ends[0].device === "phone" && ends[0].media_s > 590 && ends[0].media_s < 615, label + ": one end, the phone's, ten minutes into the film (" + (ends[0] && ends[0].media_s) + " s)");
      ok(await pg.evaluate(() => !document.getElementById("vDone").hidden && document.getElementById("pocket").hidden), label + ": the phone shows the cassette with Introspect now");
      await wait(2500);
      ok(await pg.evaluate(k => !JSON.parse(localStorage.getItem(k)).endDue, SLOT), label + ": nothing is left waiting to be sent");
      ok(!errs.length, label + ": no page errors", errs.join(" | "));
      await ctx.close();
    };
    await round("with signal", false);
    await round("signal lost", true);
  } catch (e) { ok(false, "test run", String(e && e.stack || e).split("\n").slice(0, 3).join(" | ")); }
  await done();
})();
