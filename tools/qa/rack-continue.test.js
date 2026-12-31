// A film left unfinished in the Rack (APP-53, BE-23). Signed in against a local server with one Watch left 47 minutes
// into The Conjuring yesterday and one film seen to the end. On phones (384 x 832 with 125% text, and 360 x 740) in
// both lights: the unfinished cassette wears no Introspect mark and keeps its Reel window; a drag to the left shows
// Continue, "It didn't work for me" and Delete, every word whole, the title whole, nothing past the screen's edge;
// the finished cassette keeps its usual keys. Continue opens the WIRE up window for that Watch and the server keeps the
// film's own address for the extension. "It didn't work for me" opens the Introspect. On a laptop the deck's key reads
// Continue and its line says where the film was left.
//   node tools/qa/rack-continue.test.js [folder for pictures]     (needs Playwright's Chromium and the backend's Python packages)
const { chromium } = require("playwright"), { spawn } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path");
const ROOT = path.join(__dirname, "..", ".."), PORT = 8797, A = "http://127.0.0.1:" + PORT, SHOTS = process.argv[2] || "", DAY = 104000000;
const SEEN = JSON.stringify({ wireup: 1, rack: 1, critaique: 1, splice: 1, world: 1, wire: 1, reelview: 1, wind: 1 });
let fail = 0; const ok = (c, m, why) => { console.log((c ? "PASS " : "FAIL ") + m + (c || !why ? "" : "\n     " + why)); if (!c) fail++; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const J = async (p, body, tok) => { const r = await fetch(A + p, { method: body ? "POST" : "GET", headers: Object.assign({ "Content-Type": "application/json" }, tok ? { Authorization: "Bearer " + tok } : {}), body: body ? JSON.stringify(body) : undefined }); return { status: r.status, d: await r.json().catch(() => null) }; };
(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), "sc-rc-"));
  const be = spawn("python3", ["-m", "uvicorn", "app:app", "--port", String(PORT)], { cwd: path.join(ROOT, "backend"), env: Object.assign({}, process.env, { SCENAPSE_DATA: data, SCENAPSE_LANDING: path.join(ROOT, "web") }), stdio: "ignore" });
  let b = null;
  try {
    for (let i = 0; i < 80; i++) { try { await fetch(A + "/api/version"); break; } catch (e) { await wait(400); } }
    const web = (await J("/api/signup", { name: "S", viewer_name: "rc.s", email: "rc@x.io", password: "longenough" })).d.token;
    const ext = (await J("/api/signin", { who: "rc.s", password: "longenough", device: "ext", label: "ext" })).d.token;
    const watch = async (title, url, len, upTo, ago) => {
      const t0 = Date.now() - ago;
      const w = (await J("/api/watches", { title, url, service: "Netflix", duration_s: len, media_s: 0, wall_ms: t0, mode: "streaming", screen: "browser", identified_by: "extension" }, ext)).d;
      await J("/api/watches/" + w.id + "/events", { kind: "play", media_s: 0, wall_ms: t0 + 1, source: "extension" }, ext);
      for (let i = 1; i <= 6; i++) await J("/api/watches/" + w.id + "/events", { kind: "sync", media_s: upTo * i / 6, wall_ms: t0 + upTo * i / 6 * 1000, source: "extension" }, ext);
      await J("/api/watches/" + w.id + "/events", { kind: "end", media_s: upTo, wall_ms: t0 + upTo * 1000 + 500, source: "extension" }, ext);
      return w;
    };
    const done = await watch("Sintel", "https://www.netflix.com/watch/1", 888, 880, 3 * DAY);
    const half = await watch("The Conjuring", "https://www.netflix.com/watch/70251894", 6720, 2820, DAY);
    const rk = (await J("/api/rack", null, ext)).d.items;
    ok(rk[0].status === "unfinished" && rk[0].left_s === 2820 && rk[1].status === "introspect", "the server: The Conjuring is unfinished at 47 min, Sintel is finished");

    b = await chromium.launch();
    const open = async (vw, vh, lights, big) => {
      const c = await b.newContext({ viewport: { width: vw, height: vh }, hasTouch: vw < 1101, isMobile: vw < 1101, deviceScaleFactor: SHOTS ? 2 : 1 });
      await c.addInitScript(([t, l, seen, big, shots]) => { sessionStorage.setItem("scenapse-web-token", t); localStorage.setItem("scenapse-seen", seen); localStorage.setItem("scenapse-rk-hint", "1"); if (l) localStorage.setItem("scenapse-lights", "1");
        document.addEventListener("DOMContentLoaded", () => { const st = document.createElement("style"); st.textContent = ".cns-ov,.sc-hint{display:none!important}" + (shots ? ".nt-ask{display:none!important}" : "") + (big ? "html{text-size-adjust:125%;-webkit-text-size-adjust:125%}" : ""); document.head.appendChild(st); }); }, [web, lights, SEEN, big, !!SHOTS]);
      const p = await c.newPage(); p.on("pageerror", e => { if (/ViewTransition|Transition was aborted/.test(e.message)) return; console.log("ERR", e.message); fail++; });
      await p.goto(A + "/room.html"); await p.waitForFunction(() => document.querySelectorAll("#rack .spine[data-id^=lw]").length >= 2, null, { timeout: 20000 }); await p.waitForTimeout(1800);
      return { c, p };
    };
    const shot = async (p, name, sel) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); const e = sel && await p.$(sel); await (e || p).screenshot({ path: path.join(SHOTS, name) }); };

    for (const [vw, vh, big] of [[384, 832, 1], [360, 740, 0]]) for (const lights of [0, 1]) {
      const tag = vw + " x " + vh + (big ? " at 125% text" : "") + (lights ? ", lights on: " : ", lights off: ");
      const { c, p } = await open(vw, vh, lights, big);
      const rest = await p.evaluate(id => { const r = document.querySelector('#rack .spine[data-id="lw' + id + '"]'); r.scrollIntoView({ block: "center" }); const w = r.querySelector(".rk-win"), t = r.querySelector("strong");
        return { left: r.getAttribute("data-left"), todo: !!r.querySelector(".todo"), win: w && w.offsetWidth, reel: !!(w && w.querySelector("svg")), cut: t.scrollHeight > t.clientHeight + 1 || t.scrollWidth > t.clientWidth + 1, right: r.getBoundingClientRect().right, vw: innerWidth }; }, half.id);
      ok(rest.left === "2820" && !rest.todo && rest.win > 60 && !rest.cut && rest.right <= rest.vw, tag + "at rest the unfinished cassette has its Reel window, no Introspect mark, and a whole title", JSON.stringify(rest));
      if (!lights && big) { await p.waitForTimeout(900); await shot(p, "rack-phone-rest.png", "#racksec"); }
      await p.evaluate(id => window.ScenapseRack.out(document.querySelector('#rack .spine[data-id="lw' + id + '"]')), half.id); await p.waitForTimeout(700);
      const m = await p.evaluate(id => { const o = [], r = document.querySelector('#rack .spine[data-id="lw' + id + '"]'), tr = document.querySelector(".rk-tray"), ks = [...tr.querySelectorAll(".rk-key")], q = e => e.getBoundingClientRect();
        const names = ks.map(k => k.innerText.replace(/\s+/g, " ").trim()).join(" | ");
        if (names !== "Continue | It didn't work for me | Delete") o.push("keys: " + names);
        const rr = q(r), t = r.querySelector("strong");
        if (t.scrollHeight > t.clientHeight + 1 || t.scrollWidth > t.clientWidth + 1) o.push("the title is cut");
        if (q(t).width < 70) o.push("the title has only " + Math.round(q(t).width) + " px");
        ks.forEach((k, i) => { const a = q(k), s = k.querySelector("span"), sb = q(s); if (a.left < rr.right - 1) o.push("key " + i + " is under the cassette"); if (a.right > innerWidth - 8) o.push("key " + i + " runs past the screen");
          if (a.width < 44 || a.height < 44) o.push("key " + i + " is under 44"); if (sb.left < a.left + 2 || sb.right > a.right - 2 || sb.top < a.top + 2 || sb.bottom > a.bottom - 2) o.push("key " + i + "'s words leave the key");
          if (i && a.left < q(ks[i - 1]).right + 4) o.push("key " + i + " touches the one before"); });
        return o; }, half.id);
      ok(!m.length, tag + "pulled out: Continue, It didn't work for me, Delete, whole and clear of the cassette and each other", m.join("; "));
      if (big) await shot(p, lights ? "rack-phone-keys-lights.png" : "rack-phone-keys.png", "#racksec");
      // the finished cassette keeps its keys
      await p.evaluate(id => window.ScenapseRack.out(document.querySelector('#rack .spine[data-id="lw' + id + '"]')), done.id); await p.waitForTimeout(500);
      const usual = await p.evaluate(() => [...document.querySelectorAll(".rk-tray .rk-key")].map(k => k.getAttribute("data-a")).join());
      ok(usual === "cq,del", tag + "a finished cassette keeps CritAIque and Delete (" + usual + ")");
      if (big && !lights) {
        await p.evaluate(id => window.ScenapseRack.out(document.querySelector('#rack .spine[data-id="lw' + id + '"]')), half.id); await p.waitForTimeout(500);
        await p.evaluate(() => document.querySelector('.rk-tray .rk-key[data-a="go"]').click()); await p.waitForTimeout(1500);
        const w = await p.evaluate(() => { const e = document.querySelector(".wst"); return e && !e.hidden ? e.querySelector(".wst-h").textContent : ""; });
        ok(w === "The Conjuring", "Continue opens the WIRE up window for the film (" + w + ")");
        const st = (await J("/api/wire/start", null, ext)).d.start;
        ok(st && st.url === "https://www.netflix.com/watch/70251894" && st.how === "single", "and the extension is handed the film's own page, not a search", JSON.stringify(st));
        await shot(p, "rack-phone-continue.png");
        await p.evaluate(() => window.ScenapseStart.close()); await p.waitForTimeout(300);
        await p.evaluate(id => window.ScenapseRack.out(document.querySelector('#rack .spine[data-id="lw' + id + '"]')), half.id); await p.waitForTimeout(500);
        await p.evaluate(() => document.querySelector('.rk-tray .rk-key[data-a="nw"]').click()); await p.waitForTimeout(1800);
        ok(new RegExp("cassette(\\.html)?#lw" + half.id + "-introspect").test(p.url()), "It didn't work for me opens the Introspect for what was seen (" + p.url().split("/").pop() + ")");
      }
      await c.close();
    }
    // a laptop: the deck beside the Rack
    { const { c, p } = await open(1366, 800, 0, 0);
      await p.hover('#rack .spine[data-id="lw' + half.id + '"]'); await p.waitForTimeout(900);
      const d = await p.evaluate(() => { const o = document.getElementById("dkopen"), n = document.querySelector("#rdeck .rv-need"), q = e => e.getBoundingClientRect(), dk = q(document.getElementById("rdeck"));
        return { key: o.textContent, line: n && !n.hidden ? n.textContent : "", inside: q(o).right <= dk.right && q(n).right <= dk.right + 1 && q(n).bottom <= dk.bottom + 1, todo: !!document.querySelector("#rack .spine[data-left] .todo") }; });
      ok(d.key === "Continue" && d.line === "Left at 47 min It didn't work for me" && d.inside && !d.todo, "laptop: the deck's key reads Continue and its line says where the film was left", JSON.stringify(d));
      await shot(p, "rack-laptop.png", "#racksec");
      await p.click("#dkopen"); await p.waitForTimeout(1200);
      ok(await p.evaluate(() => { const e = document.querySelector(".wst"); return !!e && !e.hidden && /room(\.html)?$/.test(location.pathname); }), "laptop: Continue opens the WIRE up window and stays in the Room");
      await p.evaluate(() => window.ScenapseStart.close());
      await p.hover('#rack .spine[data-id="lw' + done.id + '"]'); await p.waitForTimeout(700);
      ok(await p.evaluate(() => document.getElementById("dkopen").textContent) === "Introspect", "laptop: the finished film's key is Introspect as before");
      await c.close(); }
    // "It didn't work for me" was pressed and the Introspect begun: the cassette's own menu holds the way back
    { await J("/api/watches/" + half.id + "/introspect/next", {}, web);
      ok((await J("/api/rack", null, ext)).d.items[0].status === "introspect" && (await J("/api/watches/" + half.id, null, web)).d.undo === true, "once its Introspect is begun the film is no longer offered Continue, and the server says there is a way back");
      const { c, p } = await open(384, 832, "", true);
      await p.goto(A + "/cassette.html#lw" + half.id); await p.waitForTimeout(2500);
      await p.evaluate(() => { const k = document.querySelector("#cm button, #cm"); k.click(); }); await p.waitForTimeout(600);
      const rows = await p.evaluate(() => [].map.call(document.querySelectorAll("#cm-pop button"), x => ({ t: x.innerText.trim(), h: x.getBoundingClientRect().height, f: parseFloat(getComputedStyle(x.querySelector("span")).fontSize), in: x.getBoundingClientRect().right <= innerWidth })));
      const row = rows.find(x => x.t === "Changed my mind");
      ok(!!row && row.h >= 44 && row.f >= 13 && row.in, "the cassette's menu has Changed my mind, a full size row (" + rows.map(x => x.t).join(" | ") + ")");
      await shot(p, "menu-changed-my-mind.png");
      await p.evaluate(() => [].find.call(document.querySelectorAll("#cm-pop button"), x => x.dataset.k === "back").click());
      await p.waitForFunction(() => /room(\.html)?$/.test(location.pathname), null, { timeout: 15000 }); await p.waitForFunction(() => document.querySelectorAll("#rack .spine[data-id^=lw]").length >= 2, null, { timeout: 20000 });
      const st = (await J("/api/rack", null, ext)).d.items[0];
      ok(st.status === "unfinished" && st.left_s === 2820, "pressing it goes back to the Rack and the film is unfinished at 47 min again");
      ok(await p.waitForFunction(id => !!document.querySelector('#rack .spine[data-id="lw' + id + '"][data-left]'), half.id, { timeout: 15000 }).then(() => true, () => false), "its cassette offers Continue again");
      await p.waitForTimeout(1500);
      await p.goto(A + "/cassette.html#lw" + half.id); await p.waitForTimeout(2500);
      await p.evaluate(() => { const k = document.querySelector("#cm button, #cm"); k.click(); }); await p.waitForTimeout(600);
      ok(await p.evaluate(() => ![].some.call(document.querySelectorAll("#cm-pop button"), x => x.dataset.k === "back")), "and the row is gone from the menu");
      await c.close(); }
  } catch (e) { ok(false, "test run", String(e && e.stack || e).split("\n").slice(0, 3).join(" | ")); }
  try { if (b) await b.close(); } catch (e) {}
  be.kill(); try { fs.rmSync(data, { recursive: true, force: true }); } catch (e) {}
  console.log(fail ? fail + " FAILED" : "ALL PASS"); process.exit(fail ? 1 : 0);
})();
