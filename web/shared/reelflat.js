/* Scenapse: the unspooled Reel, run sideways (CAS-23). The tape lies in one line across the screen and the viewer moves along it:
   the whole Reel, an Arc, the scenes, one scene locked in. Play runs it like a song. The flip key turns it upright with every scene's
   words beside it. reelview.js mounts this over its own unspooled tape once the Reel has paid out, and hands it the Watch. */
(() => {
const HTML = `<div class="rf-in">
  <h1 class="rf-h" id="rf-head"><span></span></h1>
  <div id="rf-deck">
    <div id="rf-stage"><canvas id="rf-cv"></canvas><div id="rf-arcn"></div><div id="rf-arcv"></div></div>
    <div class="segs" id="rf-segs" role="group" aria-label="Scenes on the Reel"></div><div id="rf-scrub" aria-hidden="true"></div>
    <div id="rf-vert" aria-label="The whole Reel, upright"><div class="vin" id="rf-vin"><canvas id="rf-vcv"></canvas></div></div>
  </div>
  <div class="keys">
    <button type="button" class="k" id="rf-dub" aria-label="Overdub" aria-pressed="false"></button>
    <button type="button" class="k" id="rf-prev" aria-label="Scene before"><svg viewBox="0 0 18 18"><path d="M3 2.5h2.4v13H3zM15.5 2.5v13L6.5 9z"/></svg></button>
    <button type="button" class="k main" id="rf-play" aria-label="Play"></button>
    <button type="button" class="k" id="rf-next" aria-label="Scene after"><svg viewBox="0 0 18 18"><path d="M12.6 2.5H15v13h-2.4zM2.5 2.5v13l9-6.5z"/></svg></button>
    <button type="button" class="k" id="rf-list" aria-label="Turn the Reel upright" aria-pressed="false"><svg viewBox="0 0 18 18"><path d="M3 5h12M3 9h12M3 13h8"/></svg></button>
  </div>
  <div id="rf-hint" aria-live="polite">Tap a scene to overdub</div>
  <div class="sheet" id="rf-sheet" hidden></div>
  <div class="sheet end" id="rf-end" role="dialog" aria-label="End of the Reel"></div>
</div>`;
// Unspooled on a phone, the foot of the screen is one quiet row: W I R E as letters and the key beside it (CAS-23).
// The key that reads Unspool or Spool back makes ONE move between its place in the card and its place beside W I R E, in step with
// W I R E narrowing or widening (his words: "they change places abruptly ... unspool moves twice"). The row is asked for at the
// press on Unspool (window.__rfHold, set by the page) and let go once the Reel is back in the cassette.
function footRow(to, from) {
  const h = document.documentElement, was = h.classList.contains("rf-open"); if (to === was) return false;
  const w = document.getElementById("wire");
  if (w && to) { const r = w.getBoundingClientRect(), wide = Math.min(216, innerWidth * .56);       // four letters, 52 each, in the bar's padding
    h.style.setProperty("--rf-wb", Math.max(0, innerHeight - r.bottom) + "px"); h.style.setProperty("--rf-wh", "52px"); h.style.setProperty("--rf-wr", Math.round(innerWidth - r.left - wide) + "px"); h.style.setProperty("--rf-wl", Math.round(r.left + wide + 8) + "px"); }
  const key = document.getElementById("open2"), calm = matchMedia("(prefers-reduced-motion:reduce)").matches, r0 = from || (key && key.offsetWidth ? key.getBoundingClientRect() : null);
  h.classList.toggle("rf-open", to);
  if (key && r0 && !calm && key.animate) { const r1 = key.getBoundingClientRect();
    if (r1.width && (Math.abs(r1.left - r0.left) > 2 || Math.abs(r1.top - r0.top) > 2)) key.animate([{ transform: "translate(" + (r0.left - r1.left) + "px," + (r0.top - r1.top) + "px)" }, { transform: "none" }], { duration: 450, easing: "cubic-bezier(.3,.7,.2,1)" }); }
  return true;
}
window.ReelFlat = { footRow, mount(root, D) {
  root.classList.add("rf"); root.innerHTML = HTML;
  const $ = id => root.querySelector("#rf-" + id);

  const S1 = D.S1, ARCS = (D.arcs || []).filter(a => a > 0 && a < S1), mv = D.mv, pu = D.pu, at = D.at, M = mv.length, FITK = D.fitK || 1;
  const HM = ts => `${Math.floor(ts / 3600)}:${String(Math.floor(ts % 3600 / 60)).padStart(2, "0")}`;
  // The page hands over text that is already safe to place (the live loader escapes it). Only what the viewer types here is escaped, once, as it comes in.
  const esc = x => x == null ? "" : String(x), escU = x => String(x).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const ez3 = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
  const ac = new AbortController(), addEventListener = (t, f, o) => window.addEventListener(t, f, Object.assign({ signal: ac.signal }, typeof o === "object" ? o : {}));
  // Every stretch of the film is a stop on the Reel (CAS-23): a film whose map starts late gets a first stretch named by its time.
  const SCENES = D.scenes.map(c => ({ src: c, ts: c.ts, te: c.te, n: c.n || HM(c.ts), v: c.v || "", r: c.r || "" }));
  if (!SCENES.length || SCENES[0].ts > 30) { const te = SCENES.length ? SCENES[0].ts : S1; SCENES.unshift({ src: { ts: 0, od: (D.loose || []).filter(x => x.ts < te).map(x => x.words) }, ts: 0, te, n: HM(0), v: "", r: "" }); }
  // the moments: a Beat sits on the scene it falls in. A long scene lights only the stretch round the Beat.
  const MOMENTS = [];
  D.beats.forEach(b => { const sc = SCENES.find(s => b.ts >= s.ts && b.ts < s.te) || SCENES[SCENES.length - 1]; if (MOMENTS.some(m => m.sc === sc)) return; const long = sc.te - sc.ts > 300;
    MOMENTS.push({ ts: b.ts, a: long ? Math.max(sc.ts, b.ts - 100) : sc.ts, b: long ? Math.min(sc.te, b.ts + 100) : sc.te, why: b.why || "", v: b.v || "", q: b.q || "", ask: b.guess || "", sc }); });
  // words the viewer already laid on a scene that has no Beat
  SCENES.forEach(sc => { const c = sc.src; if (!c) return; const w = c.q || (c.od && c.od.length ? escU(c.od[c.od.length - 1]) : ""), m = MOMENTS.find(m => m.sc === sc); if (m) { if (!m.q && w) m.q = w; } else if (w) MOMENTS.push({ ts: sc.ts, a: sc.ts, b: sc.te, why: "", v: "", q: w, ask: "", sc }); });
  const canDub = () => true;          // every stretch of the film takes the viewer's words, with or without a line from the server
  // ---------- the Unsaid marks, drawn the way the tape draws the body: flat for still, a notch for a jolt, a shake for busy
  const ic = p => `<svg class="ic" viewBox="0 0 22 22" aria-hidden="true">${p}</svg>`;
  const BODY = {
    "still": ic('<path d="M3 11h16"/>'),
    "jolt": ic('<path d="M2 12h5l2.5-8 3 14 2.5-6h5"/>'),
    "busy": ic('<path d="M2 11c1.2-6 2.6-6 3.8 0s2.6 6 3.8 0 2.6-6 3.8 0 2.6 6 3.8 0"/>'),
    "even": ic('<path d="M2 12c3-3.5 5.5-3.5 9 0s6 3.5 9 0"/>'),
    "pulse": ic('<path d="M11 18.5S3.5 14 3.5 8.6A4.1 4.1 0 0 1 11 6.4a4.1 4.1 0 0 1 7.5 2.2C18.5 14 11 18.5 11 18.5Z"/>')
  };
  const MIC = ic('<rect x="8" y="3" width="6" height="10" rx="3"/><path d="M5 11a6 6 0 0 0 12 0M11 17v2.5"/>');
  const PLAY = '<svg viewBox="0 0 22 22"><path d="M6 3.5v15l12.5-7.5z"/></svg>', PAUSE = '<svg viewBox="0 0 22 22"><path d="M5 3.5h4.2v15H5zM12.8 3.5H17v15h-4.2z"/></svg>';

  // ---------- the rows: every scene of the film. A scene with a moment carries the viewer's words and a View.
  const ROWS = SCENES.map(sc => {
    const m = MOMENTS.find(m => m.sc === sc) || null;
    return { sc, m, a: sc.ts, b: sc.te, kind: "even", why: (m && m.why) || sc.r || "", w: 0 };       // w: how much this is the scene we are on (0 to 1), eased
  });

  // ---------- the camera. Z is the zoom (0 whole Reel, 4 one scene locked in); C is the film time under the middle of the screen.
  const stage = $("stage"), cv = $("cv"), ctx = cv.getContext("2d"), wrap = root, inner = root.firstElementChild;
  const S = { Z: 0, Zt: 0, C: S1 / 2, Ct: S1 / 2, cur: 0, playing: false, p: 0, ended: false, sp: 0, spT: 0, vt: 0, nudged: false, drag: null, saying: null, raf: 0, last: 0, W: 0, phone: true, col: {} };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), sm = (a, b, v) => { const x = clamp((v - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  let REEL_Y = 128, LOW = 164, FDH = 39.2; const BAND = 48;

  // the body, sampled finely so a magnified scene stays smooth
  const N = 3000, SMP = []; { let ph = 0; for (let i = 0; i <= N; i++) { const t = S1 * i / N; ph += .3; const p = at(pu, t), mo = MOMENTS.find(m => t >= m.a && t <= m.b); SMP.push({ t, r: Math.min(ROWS.length - 1, ROWS.findIndex(o => t < o.b) < 0 ? ROWS.length - 1 : ROWS.findIndex(o => t < o.b)), amp: Math.sin(ph) * Math.pow(at(mv, t), 1.1), w: p < -.35 ? 1 : 1.7 + 3.4 * Math.max(0, p), bt: mo ? (mo.q ? 2 : 1) : 0, mo }); } }

  // ---------- the words for each row
  // the View's mark: the synapse from the logo, where the Unsaid reel's tail and the Said reel's tail nearly touch
  const VM = `<svg class="vm" viewBox="0 0 22 22" aria-hidden="true"><g fill="none" stroke-width="2" stroke-linecap="round"><path d="M1.200 17.500c5.200 0 2.200-6.500 6.200-6.500" stroke="var(--un)"/><path d="M20.800 4.500c-5.200 0-2.200 6.500-6.200 6.500" stroke="var(--sp)"/></g><circle cx="7.400" cy="11" r="2.900" fill="var(--un)"/><circle cx="14.600" cy="11" r="2.900" fill="var(--sp)"/></svg>`;
  function saidHTML(o) {
    if (S.saying === o) return `<span class="say"><input type="text" id="rf-sayit" aria-label="Overdub" placeholder="${esc(o.m ? (o.m.q || o.m.ask) : "Your words for this scene")}" maxlength="90"><button type="button" class="lay">Lay it down</button></span>`;
    if (!o.m) return o.fail ? `<button type="button" class="ask">${MIC}Try again</button>` : "";
    if (o.m.q) return `<span class="quote">${MIC}“${esc(o.m.q)}”</span>`;
    return canDub(o) ? `<button type="button" class="ask">${MIC}${o.fail ? "Try again" : "Overdub"}</button>` : "";
  }
  function fillSaid(o) { o.hd = 0; { const was = root.classList.contains("rf-typing"); root.classList.toggle("rf-typing", !!S.saying); if (!S.saying) { inner.style.transform = ""; if (was) setTimeout(() => { if (!S.saying) { size(); dock(); if (sizeCb) sizeCb(); } }, 120); } }
    o.eQ.innerHTML = saidHTML(o);
    const ask = o.eQ.querySelector(".ask"), inp = o.eQ.querySelector("input");
    if (ask) ask.onclick = ev => { ev.stopPropagation(); stop(); const was = S.saying; S.saying = o; if (was) fillSaid(was); fillSaid(o); lockTo(ROWS.indexOf(o)); const i = $("sayit"); if (i) i.focus({ preventScroll: true }); };
    if (inp) {
      if (o.fail) inp.value = o.fail;
      const lay = () => { const raw = inp.value.trim(), v = escU(raw); if (!raw) { inp.focus(); return; } const made = !o.m, prev = o.m ? o.m.q : ""; o.fail = ""; if (!o.m) { o.m = { q: v, v: "", a: o.a, b: o.b, sc: o.sc, ask: "" }; MOMENTS.push(o.m); const r = ROWS.indexOf(o); SMP.forEach(q => { if (q.r === r) { q.mo = o.m; q.bt = 2; } }); } else { o.m.q = v; SMP.forEach(q => { if (q.mo === o.m) q.bt = 2; }); } S.saying = null; fillSaid(o); go();
        // the page saves it. A live Watch answers later: if the words did not lay over, the scene goes back to what it was and offers another try.
        const src = o.sc.src; let pr = null; if (src) { try { src.od.push(raw); if (D.overdub) pr = D.overdub(src, raw); } catch (e) {} }
        if (D.live && pr && pr.then) pr.then(r => { if (r !== null) return; const k = src.od.lastIndexOf(raw); if (k >= 0) src.od.splice(k, 1);
          if (made) { const m = o.m, i = MOMENTS.indexOf(m); if (i >= 0) MOMENTS.splice(i, 1); o.m = null; SMP.forEach(q => { if (q.mo === m) { q.mo = null; q.bt = 0; } }); } else { o.m.q = prev; SMP.forEach(q => { if (q.mo === o.m) q.bt = prev ? 2 : 1; }); }
          o.fail = raw; fillSaid(o); ui(); go(); }); };
      o.eQ.querySelector(".lay").onclick = ev => { ev.stopPropagation(); lay(); };
      ["pointerdown", "click"].forEach(n => inp.addEventListener(n, ev => ev.stopPropagation()));
      inp.addEventListener("keydown", e => { e.stopPropagation(); if (e.key === "Enter") lay(); if (e.key === "Escape") { S.saying = null; fillSaid(o); go(); } });
    }
  }
  ROWS.forEach((o, j) => {
    o.up = document.createElement("div"); o.up.className = "col up";
    o.up.innerHTML = `<span class="scene">${esc(o.sc.n)}</span><span class="fd">${o.sc.v}</span><span class="meas">${HM(o.sc.ts) + (o.why ? " · " + o.why : "")}</span><span class="un"></span><span class="bk"></span>`;
    o.dn = document.createElement("div"); o.dn.className = "col dn";
    o.dn.innerHTML = `<div class="q"></div><div class="view">${o.m && o.m.v ? VM + esc(o.m.v) : ""}</div>`;
    stage.append(o.up, o.dn);
    o.eH = o.up.querySelector(".scene"); o.eD = o.up.querySelector(".fd"); o.eU = o.up.querySelector(".un"); o.eM = o.up.querySelector(".meas"); o.eB = o.up.querySelector(".bk"); o.eQ = o.dn.querySelector(".q"); o.eV = o.dn.querySelector(".view");
    fillSaid(o);
    // a tap on a row takes you to it; a tap on the Unsaid word of the scene you are on shows its measurement
    o.eU.addEventListener("click", ev => { if (S.Zt === 4 && S.cur === j) { ev.stopPropagation(); o.eM.classList.toggle("show"); } });
    [o.up, o.dn].forEach(e => e.addEventListener("click", () => { if (!moved) { stop(); lockTo(j); } }));
  });

  // ---------- where things are
  const AR = [0, ...ARCS].map((a, i, l) => ({ a, b: i < l.length - 1 ? l[i + 1] : S1 })), arcAt = t => Math.max(0, AR.findIndex(x => t < x.b) < 0 ? AR.length - 1 : AR.findIndex(x => t < x.b));
  const arcMid = i => (AR[i].a + AR[i].b) / 2, ARMAX = Math.max(...AR.map(x => x.b - x.a));
  function scaleAt(Z) {                       // px per film second at each zoom level, eased between levels
    const fit = (S.W - 56) * FITK / S1, L = [fit, Math.max(fit * 1.15, (S.W - 84) / ARMAX), Math.max(fit * 2, 24 / 60), Math.max(fit * 2.6, 30 / 60), Math.max(fit * 3, 34 / 60)];
    const i = clamp(Math.floor(Z), 0, 3), u = Z - i; return L[i] * Math.pow(L[i + 1] / L[i], clamp(u, 0, 1));
  }
  let K = 1, LOCK = 0, CAM = 0, CUM = [], EX = [];
  function U(t, r) { const o = ROWS[r]; return K * t + CUM[r] + EX[r] * clamp((t - o.a) / (o.b - o.a), 0, 1); }
  const rowAt = t => { const i = ROWS.findIndex(o => t < o.b); return i < 0 ? ROWS.length - 1 : i; };
  const X = (t, r) => S.W / 2 + U(t, r === undefined ? rowAt(t) : r) - CAM;
  function measure() {
    K = scaleAt(S.Z); LOCK = sm(3, 4, S.Z);
    const target = Math.min(S.W * .64, 560); let acc = 0;
    ROWS.forEach((o, r) => { EX[r] = o.w * LOCK * Math.max(0, target - K * (o.b - o.a)); CUM[r] = acc; acc += EX[r]; });
    const total = K * S1 + acc, cu = U(S.C, rowAt(S.C)), lo = S.W / 2 - 28, hi = total - lo;
    CAM = (hi < lo ? total / 2 : clamp(cu, lo, hi)) * (1 - LOCK) + cu * LOCK;     // zoomed out, the Reel never leaves the screen; locked in, the scene sits in the middle
  }
  function timeAtX(x) { let lo = 0, hi = S1; for (let k = 0; k < 24; k++) { const mid = (lo + hi) / 2; if (X(mid) < x) lo = mid; else hi = mid; } return lo; }

  // ---------- one frame
  let COL = {}, arcShown = -1; const arcN = $("arcn"), arcV = $("arcv");
  function colours() { const cs = getComputedStyle(root); ["bg", "band", "raise", "un", "sp", "fg"].forEach(k => COL[k] = cs.getPropertyValue("--" + k).trim()); }
  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); }
  function frame() {
    measure();
    const W = S.W, H = stage.clientHeight, x0 = X(0, 0), x1 = X(S1, ROWS.length - 1);
    const SP = S.sp, bh = BAND + 22 * SP, GR = S.phone ? 13 : 22, RY = REEL_Y - 11 * SP, RYB = REEL_Y + 14 * SP;
    // while a scene plays, the tape behind the head is lit and the tape ahead waits
    const cur = ROWS[S.cur], prog = S.p > 0 && S.p < 1 && LOCK > .5, tp = cur.a + S.p * (cur.b - cur.a), hq = SMP[clamp(Math.round(tp / S1 * N), 0, N)];
    const kick = prog ? Math.abs(hq.amp) : 0;
    ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0); ctx.clearRect(0, 0, W, H);
    ctx.globalAlpha = S.small ? 1 - .5 * LOCK : 1; ctx.fillStyle = COL.band; rr(x0 - 14, REEL_Y - bh / 2, x1 - x0 + 28, bh, 12);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = "destination-out";
    ARCS.forEach(a => { const x = X(a); ctx.beginPath(); ctx.moveTo(x + 3, REEL_Y - bh / 2 - 1); ctx.lineTo(x + 8, REEL_Y - bh / 2 - 1); ctx.lineTo(x - 3, REEL_Y + bh / 2 + 1); ctx.lineTo(x - 8, REEL_Y + bh / 2 + 1); ctx.fill(); });
    ctx.globalCompositeOperation = "source-over";
    { const AL = S.open ? 0 : sm(.35, 1, S.Z) * (1 - sm(1, 1.75, S.Z)), q = AR[arcAt(S.C)]; if (AL > .01) { const xa = X(q.a), xb = X(q.b); ctx.globalAlpha = AL; ctx.fillStyle = COL.raise; rr(xa - 2, REEL_Y - bh / 2 - 10, xb - xa + 4, bh + 20, 16); } }
    { // one frame, not one per scene: between two scenes its edges travel from the old stretch to the new, so it glides instead of one fading out as another fades in
      let sw = 0, fa = 0, fb = 0; ROWS.forEach((o, r) => { if (o.w < .001) return; sw += o.w; fa += o.w * X(o.a, r); fb += o.w * X(o.b, r); });
      if (sw > 0 && LOCK > .01) { fa /= sw; fb /= sw; const wl = LOCK * Math.min(1, sw), h = bh + 2 * GR * wl + 10 * kick; ctx.globalAlpha = wl; ctx.fillStyle = COL.raise; const xa = Math.max(6, fa - 10 * wl), xb = Math.min(W - 6, fb + 10 * wl); if (xb > xa) rr(xa, REEL_Y - h / 2, xb - xa, h, 16); }
    }
    ctx.globalAlpha = 1;
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    let px = 0, py = 0, has = false;
    for (let i = 0; i <= N; i++) {
      const q = SMP[i], o = ROWS[q.r], wl = o.w * LOCK, x = X(q.t, q.r);
      if (x < -30 || x > W + 30) { has = false; continue; }
      const y = RY + q.amp * 15 * (1 + 1.25 * wl) * (1 - .25 * SP);
      if (has) {
        const rest = q.bt ? 1 : .42, calm = rest + (.26 - rest) * LOCK;         // locked in, the rest of the tape steps back
        ctx.globalAlpha = (calm + (1 - calm) * wl) * (prog && q.r === S.cur && q.t > tp ? .3 : 1); ctx.strokeStyle = q.bt === 2 ? COL.sp : COL.un; ctx.lineWidth = q.w * (1 + .6 * wl);
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(x, y); ctx.stroke();
      }
      px = x; py = y; has = true;
    }
    if (SP > .01) {                                   // B's Watch of the same film runs under yours, quieter
      ctx.strokeStyle = COL.fg; has = false;
      for (let i = 0; i <= N; i++) {
        const q = SMP[i], wl = ROWS[q.r].w * LOCK, x = X(q.t, q.r);
        if (x < -30 || x > W + 30) { has = false; continue; }
        const y = RYB + q.ampB * 10 * (1 + 1.1 * wl);
        if (has) { ctx.globalAlpha = SP * (.34 + .4 * wl); ctx.lineWidth = q.wB * (1 + .4 * wl); ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(x, y); ctx.stroke(); }
        px = x; py = y; has = true;
      }
    }
    if (prog) {                                       // the head rides the line, and swells with the pulse
      const wl = cur.w * LOCK, hx = X(tp, S.cur), hy = RY + hq.amp * 15 * (1 + 1.25 * wl) * (1 - .25 * SP), pr = 5 + 5 * Math.max(0, at(pu, tp));
      ctx.globalAlpha = 1; ctx.fillStyle = COL.raise; ctx.beginPath(); ctx.arc(hx, hy, pr + 3, 0, 7); ctx.fill();
      ctx.fillStyle = COL.un; ctx.beginPath(); ctx.arc(hx, hy, pr, 0, 7); ctx.fill();
    }
    { const q = AR[arcAt(cur.a)]; ASEG[arcAt(cur.a)].style.setProperty("--p", ((cur.a + (prog ? S.p : .5) * (cur.b - cur.a) - q.a) / (q.b - q.a)).toFixed(4)); }
    if (S.flip && VR.length) vdraw();
    // ----- the words. Each lane arrives at its own zoom level: Unsaid, then Said, then the Scene, then the View.
    const AL = S.open ? 0 : sm(.35, 1, S.Z) * (1 - sm(1, 1.75, S.Z)), ai = arcAt(S.C);       // how much we are at the Arc level, and which Arc is under the middle
    if (ai !== arcShown) { arcShown = ai; const vs = ROWS.map((o, j) => [o, j]).filter(([o]) => o.m && o.m.v && o.a >= AR[ai].a && o.a < AR[ai].b);
      arcN.textContent = "ARC " + (ai + 1) + " OF " + AR.length; arcV.innerHTML = vs.length ? "" : '<span class="an">No Views in this Arc yet</span>';
      vs.forEach(([o, j]) => { const k = document.createElement("button"); k.type = "button"; k.className = "av"; k.innerHTML = VM + esc(o.m.v); k.onclick = ev => { ev.stopPropagation(); stop(); lockTo(j); }; arcV.appendChild(k); }); }
    arcN.style.opacity = arcV.style.opacity = AL.toFixed(3); arcV.style.pointerEvents = AL > .5 ? "auto" : "none"; arcV.style.visibility = arcN.style.visibility = AL > .01 ? "visible" : "hidden";
    arcN.style.transform = `translate(${((X(AR[ai].a) + X(AR[ai].b)) / 2).toFixed(1)}px,${(REEL_Y - bh / 2 - 40).toFixed(1)}px) translateX(-50%)`; arcV.style.top = (REEL_Y + bh / 2 + 28) + "px";
    const oU = sm(1.3, 2, S.Z), oQ = sm(1.3, 2, S.Z), oH = sm(1.3, 2, S.Z), oV = sm(3.3, 4, S.Z);
    // after a fit the rows' widths are read once, together: reading them one by one between writes made the phone lay the page out again for every row
    if (S.needW) { S.needW = false; ROWS.forEach(o => { o.dn.style.width = (S.saying === o ? Math.min(W - 16, 440) : Math.min(300, W - 40)) + "px"; }); ROWS.forEach(o => { o.hu = o.up.offsetWidth / 2; o.hd = o.dn.offsetWidth / 2; }); }
    ROWS.forEach((o, r) => {
      let wl = o.w * LOCK, xc = (X(o.m ? o.m.a : o.a, r) + X(o.m ? o.m.b : o.b, r)) / 2, xs = (X(o.a, r) + X(o.b, r)) / 2, x = xc + (xs - xc) * LOCK;
      const sh = sm(.5, 1, o.w), dim = 1 - .62 * LOCK * (1 - o.w), base = o.m ? 1 : wl, lift = GR * wl;
      const up = Math.max(oU, oH) * base * dim, dn = o.m || S.saying === o ? oQ * (1 - LOCK * (1 - sh)) : 0, vis = x > -160 && x < W + 160;
      o.up.style.visibility = vis && up > .01 ? "visible" : "hidden"; o.dn.style.visibility = (vis && dn > .01) || S.saying === o ? "visible" : "hidden";
      if (!vis) return;
      // a scene that is partly on screen keeps its words whole: they slide in from the edge instead of being cut by it
      o.dn.style.width = (S.saying === o ? Math.min(W - 16, 440) : Math.min(300, W - 40)) + "px";
      const on = X(o.a, r) < W && X(o.b, r) > 0, hu = o.hu || (o.hu = o.up.offsetWidth / 2), hd = o.hd || (o.hd = o.dn.offsetWidth / 2), kx = (h, v) => on && 2 * h + 16 <= W ? Math.max(h + 8, Math.min(W - h - 8, v)) : v;
      const xd = kx(hd, x); x = kx(hu, x);
      o.up.style.transform = `translate(${x.toFixed(1)}px,${(REEL_Y - bh / 2 - 14 - lift).toFixed(1)}px) translate(-50%,-100%)`; o.up.style.setProperty("--nb", (1 - LOCK * (1 - o.w)).toFixed(2));
      o.dn.style.transform = `translate(${xd.toFixed(1)}px,${(REEL_Y + bh / 2 + 16 + lift).toFixed(1)}px) translateX(-50%)`;
      o.up.style.opacity = dim.toFixed(3); o.dn.style.opacity = dn.toFixed(3);
      o.eU.style.opacity = (oU * base).toFixed(3); o.eH.style.opacity = (oU * base).toFixed(3); o.eV.style.opacity = (oV * sh).toFixed(3); o._x = x; o._hu = hu; o._dim = dim;
      o.dn.style.pointerEvents = dn > .4 ? "auto" : "none"; o.up.style.pointerEvents = up > .4 ? "auto" : "none";
      o.eB.style.opacity = (wl * SP).toFixed(3); o.eB.style.display = SP > .01 ? "" : "none";
      if (wl < .5) o.eM.classList.remove("show");
      o.eD.style.height = (FDH * wl).toFixed(1) + "px"; o.eD.style.opacity = (sh * LOCK).toFixed(3); o.eD.style.marginBottom = (10 * wl).toFixed(1) + "px"; o.eH.style.marginBottom = (10 - 4 * wl).toFixed(1) + "px";
    });
    if (LOCK > .01) { const c = ROWS[S.cur]; if (c._hu) ROWS.forEach(o => { if (o === c || o.up.style.visibility === "hidden" || !o._hu) return; if (Math.abs(o._x - c._x) < o._hu + c._hu + 10) o.up.style.opacity = (o._dim * (1 - LOCK * (1 - o.w))).toFixed(3); }); }
    { const mk = (14 * (1 - LOCK)).toFixed(1); if (mk !== S.mk) { S.mk = mk; root.style.setProperty("--rf-mk", mk + "%"); } }       // locked in, the frame and the field reach the edges whole
  }

  // ---------- easing: everything moves toward its target a little each frame, so a change of mind mid-move stays smooth
  function go() { if (!S.raf) { S.last = performance.now(); S.raf = requestAnimationFrame(step); } }
  function step(now) {
    const dt = Math.min(50, now - S.last); S.last = now; let moving = false;
    const still = matchMedia("(prefers-reduced-motion:reduce)").matches, ease = (v, t, tau, eps) => { const d = t - v; if (Math.abs(d) < eps || still) return t; moving = true; return v + d * (1 - Math.exp(-dt / tau)); };
    if (S.open && (S.Zt !== 4 || S.drag || still)) S.open = null;
    if (S.open) { const u = (now - S.open.t0) / S.open.d; S.Z = S.open.z0 + (4 - S.open.z0) * ez3(u); if (S.open.z0 < .5) S.C = S.Ct; moving = true; if (u >= 1) S.open = null; }      // Play from the whole Reel: one even zoom into the scene
    else S.Z = ease(S.Z, S.Zt, 260, .002);
    if (S.drag && S.Zt === 4) S.cur = rowAt(S.C);
    if (S.tr && (S.drag || still)) S.tr = null;
    if (S.tr) { const u = clamp((now - S.tr.t0) / S.tr.d, 0, 1), e = u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; S.C = S.tr.c0 + (S.Ct - S.tr.c0) * e; ROWS.forEach((o, r) => { o.w = S.tr.w0[r] + ((r === S.cur ? 1 : 0) - S.tr.w0[r]) * e; }); moving = true; if (u >= 1) S.tr = null; }       // scene to scene: the strip slides one stop, eased at both ends
    else { if (!S.drag) S.C = ease(S.C, S.Ct, S.playing ? 420 : 240, .5);
      ROWS.forEach((o, r) => { o.w = ease(o.w, r === S.cur ? 1 : 0, S.playing ? 400 : 220, .003); }); }
    S.sp = ease(S.sp, S.spT, 260, .003);
    if (S.playing) {
      moving = true; const o = ROWS[S.cur];
      if ((o.m ? o.w > .9 && Math.abs(S.C - S.Ct) < 40 : o.w > .5) && S.Z > 3.9) { S.p = Math.max(.0001, S.p + dt / (o.m ? 5600 : 2600)); feel(o.a + S.p * (o.b - o.a), now); }
      if (S.p >= 1) { if (S.cur >= ROWS.length - 1) finish(); else setCur(S.cur + 1); }
    }
    try { frame(); } catch (e) { if (window.console) console.error(e); }
    S.raf = moving || S.drag ? requestAnimationFrame(step) : 0;
  }
  const mid = o => (o.a + o.b) / 2;
  function setCur(j) { j = clamp(j, 0, ROWS.length - 1); if (S.fold && S.fold.has(arcAt(ROWS[j].a))) { S.fold = new Set(AR.map((q, i) => i).filter(i => i !== arcAt(ROWS[j].a))); if (S.flip) applyFold(); } if (j !== S.cur) { S.p = 0; if (S.Z > 3.5 && S.Zt === 4 && !S.drag) S.tr = { t0: performance.now(), d: S.playing ? 640 : 460, c0: S.C, w0: ROWS.map(o => o.w) }; } S.cur = j; S.Ct = mid(ROWS[S.cur]); if (S.saying && S.saying !== ROWS[S.cur]) { const s = S.saying; S.saying = null; fillSaid(s); } ui(); go(); }
  function lockTo(j) { S.Zt = 4; setCur(j); if (S.pickDub) { dubOff(); if (canDub(ROWS[j])) openSay(ROWS[j]); } }
  // Overdub: on a scene it opens the field there; zoomed out it asks for a scene first
  const dubKey = $("dub"), hint = $("hint");
  function dubOff() { S.pickDub = false; hint.classList.remove("on"); dubKey.setAttribute("aria-pressed", "false"); }
  function openSay(o) { stop(); unflip(); const was = S.saying; S.saying = o; if (was && was !== o) fillSaid(was); fillSaid(o); lockTo(ROWS.indexOf(o)); o.dn.style.visibility = "visible"; const i = $("sayit"); if (i) { i.focus({ preventScroll: true }); seeField(); } }
  // a keyboard shortens the screen: the field you are typing in is brought back into it
  function seeField() { setTimeout(() => { const i = $("sayit"); inner.style.transform = ""; if (!i || !S.saying) return; const r = i.getBoundingClientRect(), vv = window.visualViewport, vh = vv ? vv.height + vv.offsetTop : innerHeight, over = r.bottom + 14 - vh; if (over > 0) { inner.style.transition = "transform .2s"; inner.style.transform = `translateY(${-Math.ceil(over)}px)`; } }, 320); }       // the Reel itself is lifted, so it works with the page locked
  if (window.visualViewport) visualViewport.addEventListener("resize", () => { if (S.saying) seeField(); }, { signal: ac.signal });
  dubKey.innerHTML = MIC;
  dubKey.onclick = ev => {
    ev.stopPropagation(); hideEnd();
    if (S.pickDub) { dubOff(); return; }
    if (S.saying) { const o = S.saying; S.saying = null; fillSaid(o); go(); return; }
    if (S.flip || S.Zt === 4) { if (canDub(ROWS[S.cur])) openSay(ROWS[S.cur]); return; }
    stop(); S.pickDub = true; hint.classList.add("on"); dubKey.setAttribute("aria-pressed", "true");
  };
  function zoomTo(z) { const raw = z; z = clamp(Math.round(z), 0, 4); if (z === 3) z = raw >= 3 ? 4 : 2; if (z === 4 && S.Zt < 4) S.cur = rowAt(S.C); if (z < 4) stop(); S.Zt = z; if (z === 4) S.Ct = mid(ROWS[S.cur]); if (z === 1) S.Ct = arcMid(arcAt(S.C)); ui(); go(); }
  function stop() { if (S.playing) { S.playing = false; ui(); } }
  // feel the scene: the phone buzzes with the body as the head passes over it. A jolt kicks; a raised pulse beats.
  function feel(t, now) {
    if (!navigator.vibrate || now - S.vt < 85) return;
    const env = Math.pow(at(mv, t), 1.1), beat = Math.max(0, at(pu, t));
    try { if (env > .22) { navigator.vibrate(Math.round(10 + 42 * env)); S.vt = now; } else if (beat > .35 && now - S.vt > 460) { navigator.vibrate(16); S.vt = now; } } catch (e) {}
  }
  // the ending: what is still unsaid, and one way to say it
  const endBox = $("end"), hideEnd = () => endBox.classList.remove("open");
  function finish() {
    S.playing = false; S.p = 0; S.ended = true; ui();
    const left = ROWS.filter(o => o.m && !o.m.q);
    endBox.innerHTML = `<b>${left.length ? left.length + (left.length === 1 ? " moment" : " moments") + " left unsaid" : "Every moment has your words"}</b><span class="row">${left.length ? `<button type="button" class="main" id="rf-endI">${MIC}Overdub</button>` : ""}<button type="button" id="rf-endP">Play again</button></span>`;
    endBox.classList.add("open");
    const i = $("endI"); if (i) i.onclick = ev => { ev.stopPropagation(); hideEnd(); const o = left[0], was = S.saying; S.saying = o; if (was) fillSaid(was); fillSaid(o); lockTo(ROWS.indexOf(o)); const f2 = $("sayit"); if (f2) f2.focus({ preventScroll: true }); };
    $("endP").onclick = ev => { ev.stopPropagation(); $("play").click(); };
  }
  // the headline: the Main View for the whole film; locked on a scene that has a View, that scene's View takes its place
  const headEl = $("head"), MICON = VM.replace('class="vm"', 'class="vm main"').replace('stroke-width="2"', 'stroke-width="2.9"').replace(/r="2\.900"/g, 'r="3.500"') , MAINV = (D.headParts && D.headParts.length ? D.headParts : [esc(D.head)]).map((p, i) => `<span class="ml">${i ? "" : MICON}${p}</span>`).join(" "); let headNow = MAINV, headT = 0; headEl.firstChild.innerHTML = MAINV;
  function head() {
    const o = ROWS[S.cur], want = S.Zt === 4 && !S.flip ? (o.m && o.m.v ? VM + esc(o.m.v) : "") : MAINV;      // where you were quiet, the film speaks: what happens in the scene, in a quieter ink
    if (want === headNow) return; headNow = want; clearTimeout(headT); headEl.classList.add("sw");
    headT = setTimeout(() => { headEl.firstChild.innerHTML = headNow; headEl.classList.remove("sw"); }, 200);
  }
  function ui() {
    head();
    $("play").innerHTML = S.playing ? PAUSE : PLAY; $("play").setAttribute("aria-label", S.playing ? "Pause" : "Play");
    const atArc = S.Zt === 1 && !S.flip; $("prev").disabled = atArc ? arcAt(S.Ct) === 0 : S.cur === 0; $("next").disabled = atArc ? arcAt(S.Ct) === AR.length - 1 : S.cur === ROWS.length - 1;
    { const ai = arcAt(ROWS[S.cur].a); ASEG.forEach((k, i) => k.classList.toggle("on", i === ai)); segDots(); }
    dubKey.disabled = (S.flip || S.Zt === 4) && !canDub(ROWS[S.cur]);
    ROWS.forEach((o, j) => { o.seg.classList.toggle("on", j === S.cur); o.pick.classList.toggle("on", j === S.cur); o.seg.classList.toggle("said", !!(o.m && o.m.q)); o.pick.querySelector(".d").classList.toggle("no", !(o.m && o.m.q)); });
    if (S.flip) { VR.forEach((e, j) => { e.classList.toggle("on", j === S.cur); e.classList.toggle("open", j === S.cur && !!S.vopen); }); vanim(); }
  }

  // ---------- the keys
  $("play").onclick = () => {
    if (S.playing) { stop(); return; }
    hideEnd(); shut();
    let j = S.Zt === 4 || S.Zt === 0 ? S.cur : S.Zt === 1 && !S.flip ? rowAt(AR[arcAt(S.C)].a) : rowAt(S.C);       // from the whole Reel, Play starts where you last were (the first scene at first)
    if (S.ended) { j = 0; S.ended = false; S.p = 0; }
    if (S.p >= 1) S.p = 0;
    if (S.Z < 3 && !S.flip) S.open = { t0: performance.now(), z0: S.Z, d: 1300 };
    S.playing = true; S.vopen = true; lockTo(j);
  };
  const arcStep = d => { const i = clamp(arcAt(S.Ct) + d, 0, AR.length - 1); S.Ct = arcMid(i); S.cur = rowAt(AR[i].a); ui(); go(); };       // at the Arc level, back and forward step Arc by Arc
  $("prev").onclick = () => { stop(); if (S.Zt === 1 && !S.flip) arcStep(-1); else setCur(S.cur - 1); };
  $("next").onclick = () => { stop(); if (S.Zt === 1 && !S.flip) arcStep(1); else setCur(S.cur + 1); };
  // the scene selector: the small Reel above the keys, and the list beside them
  const segs = $("segs"), sheet = $("sheet"), listKey = $("list");
  const ASEG = AR.map((q, i) => { const k = document.createElement("button"); k.type = "button"; k.className = "arc"; k.style.flex = (q.b - q.a) + " 0 0"; k.setAttribute("aria-label", "Arc " + (i + 1)); segs.appendChild(k);
    k.addEventListener("pointerdown", e => { clearTimeout(holdA); hx0 = e.clientX; holdA = setTimeout(() => scrubOn(i, e.clientX), 300); });
    k.onclick = () => { if (heldAt && performance.now() - heldAt < 500) return; stop(); dubOff(); S.Zt = 1; S.Ct = arcMid(i); if (arcAt(ROWS[S.cur].a) !== i) S.cur = rowAt(q.a); ui(); go(); }; return k; });
  let holdA = 0, hx0 = 0, heldAt = 0; const scrubL = $("scrub");
  function scrubOn(i, x) { stop(); dubOff(); if (S.flip) return; S.scrub = i; root.classList.add("scrubbing"); segs.classList.add("hold"); ASEG.forEach((b, n) => { b.classList.toggle("held", n === i); b.style.flex = n === i ? "1 1 0" : "0 0 14px"; }); segDots(); try { if (navigator.vibrate) navigator.vibrate(12); } catch (e) {} scrubTo(x, true); }
  function scrubTo(x, first) { const i = S.scrub, k = ASEG[i], r = k.getBoundingClientRect(), q = AR[i]; let u = clamp((x - r.left) / Math.max(1, r.width), 0, .9999);
    if (first) u = clamp((mid(ROWS[arcAt(ROWS[S.cur].a) === i ? S.cur : rowAt(q.a)]) - q.a) / (q.b - q.a), 0, .9999);       // it opens on the scene you are on, not under the finger
    const j = rowAt(q.a + u * (q.b - q.a)); if (j !== S.cur || S.Zt !== 4) { if (!first) { try { if (navigator.vibrate) navigator.vibrate(6); } catch (e) {} } lockTo(j); }
    const pr = segs.parentNode.getBoundingClientRect(); scrubL.textContent = ROWS[j].sc.n; scrubL.classList.add("on"); const hw = scrubL.offsetWidth / 2; scrubL.style.left = clamp(x - pr.left, hw + 8, pr.width - hw - 8) + "px"; scrubL.style.top = (segs.offsetTop - 30) + "px"; }
  function scrubOff() { clearTimeout(holdA); if (S.scrub == null) return; S.scrub = null; heldAt = performance.now(); root.classList.remove("scrubbing"); segs.classList.remove("hold"); scrubL.classList.remove("on"); ASEG.forEach((b, n) => { b.classList.remove("held"); b.style.flex = (AR[n].b - AR[n].a) + " 0 0"; }); segDots(); }
  addEventListener("pointermove", e => { if (S.scrub != null) { e.preventDefault(); scrubTo(e.clientX); } else if (holdA && Math.abs(e.clientX - hx0) > 12) { clearTimeout(holdA); holdA = 0; } }, { passive: false });
  addEventListener("pointerup", scrubOff); addEventListener("pointercancel", scrubOff);
  segs.addEventListener("contextmenu", e => e.preventDefault());
  function segDots() { ASEG.forEach(k => { k.innerHTML = ""; }); if (S.scrub != null) { const i = S.scrub, q = AR[i]; ROWS.forEach(o => { if (o.a > q.a + 1 && o.a < q.b) { const t = document.createElement("u"); t.style.left = ((o.a - q.a) / (q.b - q.a) * 100).toFixed(2) + "%"; ASEG[i].appendChild(t); } }); } ROWS.forEach((o, j) => { if (!o.m) return; const i = arcAt(o.a), d = document.createElement("b"); d.style.left = ((mid(o) - AR[i].a) / (AR[i].b - AR[i].a) * 100).toFixed(2) + "%"; if (o.m.q) d.className = "said"; if (j === S.cur) d.classList.add("on"); ASEG[i].appendChild(d); }); }
  const shut = () => { sheet.classList.remove("open"); listKey.setAttribute("aria-expanded", "false"); };
  ROWS.forEach((o, j) => {
    o.seg = document.createElement("button");
    o.pick = document.createElement("button"); o.pick.type = "button"; o.pick.innerHTML = `<span class="d"></span>`; sheet.appendChild(o.pick);
    o.pick.onclick = () => { shut(); stop(); lockTo(j); };
  });
  // the flip: the list key turns the Reel upright, with every scene's words beside it; a tap on a scene turns it back
  const deck = $("deck"), vert = $("vert"), vin = $("vin"), vcv = $("vcv"); let VR = [];
  let VAH = []; S.fold = new Set();
  function applyFold() { VR.forEach((e, j) => { e.style.display = S.fold.has(arcAt(ROWS[j].a)) ? "none" : ""; }); VAH.forEach((h, i) => { h.classList.toggle("shut", S.fold.has(i)); h.setAttribute("aria-expanded", !S.fold.has(i)); }); }
  function vbuild() {
    VR.forEach(e => e.remove()); VAH.forEach(e => e.remove()); VAH = [];
    VR = ROWS.map((o, j) => {
      const e = document.createElement("div"); if (j === 0 || ARCS.some(a => Math.abs(a - o.a) < 1)) {
        const i = arcAt(o.a), h = document.createElement("div"); h.className = "vah"; h.tabIndex = 0; h.setAttribute("role", "button");
        const vs = ROWS.filter(q => q.m && q.m.v && q.a >= AR[i].a && q.a < AR[i].b);
        h.innerHTML = `<span class="scene">ARC ${i + 1}<svg viewBox="0 0 10 10"><path d="M2 3.5l3 3 3-3"/></svg></span><div class="vav">${vs.length ? vs.map(q => `<div>${VM}${esc(q.m.v)}</div>`).join("") : '<span class="an">No Views in this Arc yet</span>'}</div>`;
        const tog = () => { if (S.fold.has(i)) S.fold.delete(i); else S.fold.add(i); applyFold(); vanim(); };
        h.onclick = tog; h.onkeydown = ev => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); ev.stopPropagation(); tog(); } };
        vin.appendChild(h); VAH.push(h);
      }
      e.className = "vr" + (o.m ? " mo" : "") + (j && ARCS.some(a => Math.abs(a - o.a) < 1) ? " arc" : ""); e.tabIndex = 0; e.setAttribute("role", "button");
      
      const said = o.m ? (o.m.q ? `<span class="quote">${MIC}“${esc(o.m.q)}”</span>` : canDub(o) ? `<div><button type="button" class="ask">${MIC}Overdub</button></div>` : "") : "";
      e.innerHTML = `<span class="scene">${esc(o.sc.n)}</span><div class="vb"><div class="vd"><div><div class="pad"><span class="fd">${o.sc.v}</span><span class="rfp">${HM(o.sc.ts) + (o.why ? " · " + o.why : "")}</span>${said}</div></div></div>${o.m && o.m.v ? `<div class="view">${VM}${esc(o.m.v)}</div>` : ""}</div>`;
      const pick = () => { S.vopen = !(S.cur === j && S.vopen); stop(); lockTo(j); };          // a tap opens the scene's frame; a second tap shuts it
      e.onclick = pick; e.onkeydown = ev => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); ev.stopPropagation(); pick(); } };
      const ask = e.querySelector(".ask"); if (ask) ask.onclick = ev => { ev.stopPropagation(); unflip(); const k = o.eQ.querySelector(".ask"); if (k) k.click(); else lockTo(j); };
      vin.appendChild(e); return e;
    });
    applyFold();
  }
  function vdraw() {                                  // the same tape, upright: each scene's stretch runs the height of its row
    const dpr = devicePixelRatio, H = vin.offsetHeight, c = vcv.getContext("2d"), cw = Math.round(52 * dpr), ch = Math.round(H * dpr); if (vcv.width !== cw || vcv.height !== ch) { vcv.style.height = H + "px"; vcv.width = cw; vcv.height = ch; }
    const cur = ROWS[S.cur], prog = S.p > 0 && S.p < 1, tp = cur.a + S.p * (cur.b - cur.a); let hx = 0, hy = 0, hd = 1e9;
    const G = VR.map((e, j) => { const o = ROWS[j], i = arcAt(o.a), h = VAH[i]; return S.fold.has(i) ? [h.offsetTop, h.offsetHeight, true, AR[i].a, AR[i].b, 1] : [e.offsetTop, e.offsetHeight, j === 0 || e.classList.contains("arc"), o.a, o.b, 0]; }), L = G.length;
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, 52, H); c.globalAlpha = 1; c.fillStyle = COL.band;
    G.forEach((g, j) => { if (j === S.cur && !g[5]) return; const t = g[5] || j === 0 || g[2] || j - 1 === S.cur ? 12 : 0, b = g[5] || j === L - 1 || G[j + 1][2] || j + 1 === S.cur ? 12 : 0; c.beginPath(); c.roundRect(2, g[0], 48, g[1], [t, t, b, b]); c.fill(); });
    c.lineCap = "round"; c.lineJoin = "round"; let px = 0, py = 0, pr = -1;
    for (let i = 0; i <= N; i++) {
      const q = SMP[i], o = ROWS[q.r], g = G[q.r], on = q.r === S.cur && !g[5], y = g[0] + 4 + (q.t - g[3]) / (g[4] - g[3]) * (g[1] - 8), x = 26 + Math.sin(y * .62) * Math.pow(at(mv, q.t), 1.1) * 15 * (on && S.vopen ? 1.3 : 1);
      if (prog && on && Math.abs(q.t - tp) < hd) { hd = Math.abs(q.t - tp); hx = x; hy = y; }
      if (pr === q.r) { c.globalAlpha = (q.bt ? 1 : .42) * (S.vopen && !on ? .55 : 1) * (prog && on && q.t > tp ? .3 : 1); c.strokeStyle = q.bt === 2 ? COL.sp : COL.un; c.lineWidth = q.w * (on && S.vopen ? 1.3 : 1); c.beginPath(); c.moveTo(px, py); c.lineTo(x, y); c.stroke(); }
      px = x; py = y; pr = q.r;
    }
    if (prog) { const r = 4.5 + 4 * Math.max(0, at(pu, tp)); c.globalAlpha = 1; c.fillStyle = COL.raise; c.beginPath(); c.arc(hx, hy, r + 2.5, 0, 7); c.fill(); c.fillStyle = COL.un; c.beginPath(); c.arc(hx, hy, r, 0, 7); c.fill(); }
  }
  let vraf = 0;
  function vanim() { const t0 = performance.now(); cancelAnimationFrame(vraf); const f = () => { vdraw(); if (performance.now() - t0 < 460) vraf = requestAnimationFrame(f); else vsee(true); }; f(); }   // the tape follows a frame as it opens
  function vsee(smooth) { const e = VR[S.cur]; if (!e || !e.offsetHeight) return; const t = e.offsetTop - (vert.clientHeight - e.offsetHeight) / 2; vert.scrollTo({ top: Math.max(0, t), behavior: smooth ? "smooth" : "auto" }); }
  function flip() { hideEnd(); S.flip = true; S.fold = new Set(AR.map((q, i) => i).filter(i => i !== arcAt(ROWS[S.cur].a))); S.vopen = S.playing; vbuild(); ui(); vdraw(); vsee(false); upH(); deck.classList.add("flip"); root.classList.add("up"); listKey.setAttribute("aria-pressed", "true"); listKey.setAttribute("aria-label", "Turn the Reel back"); }
  function unflip() { if (!S.flip) return; S.flip = false; head(); deck.classList.remove("flip"); root.classList.remove("up"); listKey.setAttribute("aria-pressed", "false"); listKey.setAttribute("aria-label", "Turn the Reel upright"); }
  listKey.onclick = ev => { ev.stopPropagation(); if (S.flip) { unflip(); lockTo(S.cur); } else flip(); };
  addEventListener("click", ev => { if (!ev.target.closest || !ev.target.closest("#rf-end")) hideEnd(); });
  addEventListener("keydown", e => { if (!live || e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA" || !(root.contains(e.target) || root.matches(":hover"))) return; if (e.key === (S.flip ? "ArrowDown" : "ArrowRight")) { e.preventDefault(); $("next").click(); } if (e.key === (S.flip ? "ArrowUp" : "ArrowLeft")) { e.preventDefault(); $("prev").click(); } if (e.key === " ") { e.preventDefault(); $("play").click(); } if (e.key === "Escape") { shut(); dubOff(); if (S.flip) { unflip(); lockTo(S.cur); } } });

  // ---------- moving along the Reel by hand: drag or swipe to move, pinch or the keys to zoom
  let moved = false; const PT = new Map(); let pinch = null, snapT = 0;
  stage.addEventListener("pointerdown", e => {
    if (e.target.closest("input")) return;
    PT.set(e.pointerId, [e.clientX, e.clientY]); moved = false;
    if (PT.size === 2) { const [a, b] = [...PT.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, z: S.Z }; S.drag = null; return; }       // the fingers may sit side by side or one above the other
    S.drag = { x: e.clientX, c: S.C };
  });
  addEventListener("pointermove", e => {
    if (!PT.has(e.pointerId)) return; PT.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch && PT.size === 2) { const [a, b] = [...PT.values()]; stop(); S.Zt = S.Z = clamp(pinch.z + Math.log2((Math.hypot(a[0] - b[0], a[1] - b[1]) || 1) / pinch.d) * 2.2, 0, 4); moved = true; go(); return; }
    if (!S.drag) return; const dx = e.clientX - S.drag.x;
    if (!moved && Math.abs(dx) < 6) return;
    if (!moved) { moved = true; stop(); stage.classList.add("drag"); try { stage.setPointerCapture(e.pointerId); } catch (err) {} }
    const kk = S.Zt === 4 ? Math.min(S.W * .64, 560) / (ROWS[S.cur].b - ROWS[S.cur].a) * .55 : K;         // locked in, one swipe is about one scene
    S.C = S.Ct = clamp(S.drag.c - dx / kk, 0, S1 - 1); go();
  });
  const up = e => {
    if (!PT.has(e.pointerId)) return; PT.delete(e.pointerId); stage.classList.remove("drag");
    if (pinch) { pinch = null; zoomTo(S.Z); S.drag = null; return; }
    const d = S.drag; S.drag = null; if (!d) return;
    if (moved) { if (S.Zt === 4) setCur(rowAt(S.C)); else { if (S.Zt === 1) S.Ct = arcMid(arcAt(S.C)); go(); } }
    else if (e.target === cv) { const r = rowAt(timeAtX(e.clientX - stage.getBoundingClientRect().left)); if (S.Z > 3.9 && r === S.cur) ROWS[r].eM.classList.toggle("show"); else { stop(); lockTo(r); } }      // a tap on the scene's own tape shows its proof
  };
  addEventListener("pointerup", up); addEventListener("pointercancel", up);
  // a wheel over the upright list moves the list and stops there: at either end it does not pass on to the page
  $("vert").addEventListener("wheel", e => { const v = e.currentTarget, d = e.deltaY; if ((d < 0 && v.scrollTop <= 0) || (d > 0 && v.scrollTop + v.clientHeight >= v.scrollHeight - 1)) e.preventDefault(); }, { passive: false });
  // a list that fits has nothing to scroll: a finger on it must not pull the page instead
  $("vert").addEventListener("touchmove", e => { const v = e.currentTarget; if (v.scrollHeight <= v.clientHeight + 1 && e.cancelable) e.preventDefault(); }, { passive: false });
  stage.addEventListener("wheel", e => {
    e.preventDefault();
    if (e.ctrlKey || Math.abs(e.deltaY) > Math.abs(e.deltaX)) {                    // the wheel, or a pinch on a trackpad, zooms; it settles on the nearest level
      stop(); S.Zt = clamp(S.Zt - e.deltaY * (e.ctrlKey ? .012 : .004), 0, 4); go(); clearTimeout(snapT); snapT = setTimeout(() => zoomTo(S.Zt), 200); return;
    } stop(); S.C = S.Ct = clamp(S.Ct + e.deltaX / K, 0, S1 - 1); go(); clearTimeout(snapT); snapT = setTimeout(() => { if (S.Zt === 4) setCur(rowAt(S.C)); }, 160);
  }, { passive: false });

  // ---------- the top keys, sizes, and the opening: the whole Reel first, then in to the first scene
  // Text can be larger than the page asked for (a phone's text setting), so what the words need is measured, never assumed:
  // the tape sits low enough for the tallest scene block, the headline's box takes its tallest line set, and its lines are shrunk to fit.
  function fit() {
    if (S.saying) return;       // a keyboard is up: nothing is measured against the shortened screen
    ROWS.forEach(o => { o.hu = o.hd = 0; }); S.needW = true;
    let fdh = 20, nameH = 0; ROWS.forEach(o => { o.eD.style.height = "auto"; }); ROWS.forEach(o => { fdh = Math.max(fdh, o.eD.offsetHeight); nameH = Math.max(nameH, o.eH.offsetHeight); });       // the film's line at its real height (two lines, larger with the phone's text setting)
    FDH = fdh; const top = nameH + 6 + fdh + 10;
    S.phone = phone() && innerWidth <= 640; S.small = S.phone; const GR = S.phone ? 13 : 22, ry = Math.max(S.phone ? 100 : 128, Math.ceil(top) + (S.phone ? 4 : 12) + 14 + GR + (BAND + 2 * GR) / 2 - (S.phone ? 0 : 11));
    let low = 164; if (phone()) { const cs = getComputedStyle(document.documentElement), topIn = (parseFloat(cs.getPropertyValue("--sai-top")) || 0) + 6, keysH = inner.offsetHeight - deck.offsetHeight - headEl.offsetHeight, at = innerWidth <= 640 ? Math.max(topIn, headEl.getBoundingClientRect().top + scrollY) : live ? Math.max(topIn, headEl.getBoundingClientRect().top) : topIn, room = innerHeight - at - (D.below ? D.below() : 24) - headEl.offsetHeight - keysH - ry - 42; low = Math.round(clamp(room, 92, 200)); }
    if (ry !== REEL_Y || low !== LOW) { REEL_Y = ry; LOW = low; root.style.setProperty("--rf-sh", (ry + low) + "px"); root.style.setProperty("--rf-dh", (ry + low + 42) + "px"); }
    // laid words: whole lines only, by the line height as drawn (text zoom makes it taller than the CSS says)
    let qp = root.querySelector(".rf-qp");
    if (!qp) { qp = document.createElement("span"); qp.className = "quote rf-qp"; qp.textContent = "Ag"; qp.style.cssText = "position:absolute;visibility:hidden;pointer-events:none;left:0;top:0"; inner.appendChild(qp); }
    const qlh = qp.offsetHeight || 22;
    { const n = Math.max(1, Math.floor((low - BAND / 2 - 16 - GR - 8) / qlh)); root.style.setProperty("--rf-qh", (n * qlh) + "px"); root.style.setProperty("--rf-qn", n); }
    const h1 = headEl, box = h1.firstChild, keep = box.innerHTML; h1.style.minHeight = "0"; root.style.removeProperty("--rf-fk");
    box.innerHTML = MAINV; let wide = 0; box.querySelectorAll(".ml").forEach(e => { wide = Math.max(wide, e.scrollWidth); });
    const room = h1.clientWidth - parseFloat(getComputedStyle(h1).paddingLeft) - parseFloat(getComputedStyle(h1).paddingRight);
    if (wide > room && room > 0) root.style.setProperty("--rf-fk", Math.max(.6, room / wide - .01).toFixed(3));
    // every scene's line is measured in one pass, in unseen copies of the headline, not by swapping the real one a line at a time
    let tall = h1.offsetHeight; { const w = h1.offsetWidth, hold = document.createElement("div"); hold.setAttribute("aria-hidden", "true"); hold.style.cssText = "position:absolute;left:0;top:0;visibility:hidden;pointer-events:none;width:" + w + "px";
      ROWS.forEach(o => { if (!(o.m && o.m.v)) return; const c = h1.cloneNode(false); c.removeAttribute("id"); c.style.cssText = "position:static;box-sizing:border-box;min-height:0;opacity:0;translate:none;width:" + w + "px"; const sp = document.createElement("span"); sp.innerHTML = VM + esc(o.m.v); c.appendChild(sp); hold.appendChild(c); });
      if (hold.firstChild) { h1.parentNode.appendChild(hold); for (const c of hold.children) tall = Math.max(tall, c.offsetHeight); hold.remove(); } }
    box.innerHTML = keep; h1.style.minHeight = tall + "px";
  }
  // a phone holds the Reel still: the page under it does not scroll while it is unspooled, only the upright list does
  // unspooled on a phone, the foot of the screen is one quiet row: W I R E as letters and Spool back beside it (CAS-23)
  const foot = on => { const to = (!!on || !!window.__rfHold) && phone(); if (!footRow(to)) return;
    setTimeout(() => { dock(); size(); if (sizeCb) sizeCb(); }, 60); };
  const phone = () => !!(D.pinned ? D.pinned() : innerWidth < 700), seen = e => { if (!e) return true; const r = e.getBoundingClientRect(); return r.height > 0 && r.top >= 0 && r.bottom <= innerHeight + 1; },
    lock = on => document.documentElement.classList.toggle("rf-lock", !!on && phone() && seen(D.spool));       // never while the way back (Spool back) is off the screen
  function size() { if (S.flip) setTimeout(vdraw, 0); fit(); if (S.flip) upH(); S.W = stage.clientWidth; cv.width = Math.round(S.W * devicePixelRatio); cv.height = Math.round(stage.clientHeight * devicePixelRatio); colours(); frame(); }
  addEventListener("resize", () => { foot(live); /* a window dragged from narrow to wide (or a turned tablet) lets go of the foot row, and takes it again the other way */ size(); dock(); if (S.flip) upH(); });
  // a locked phone page has one place to be: anything that nudges it (a focus, a browser's own scroll) is put back
  addEventListener("scroll", () => { if (S.home == null || !live || S.saying || !document.documentElement.classList.contains("rf-lock") || performance.now() - S.homeT < 900) return; if (Math.abs(scrollY - S.home) > 1) scrollTo(0, S.home); }, { passive: true });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && live) { size(); go(); } }, { signal: ac.signal });       // a phone may drop a hidden page's drawing
  if (window.ResizeObserver) new ResizeObserver(() => { if (stage.clientWidth !== S.W) size(); }).observe(stage);
  // the upright Reel takes the height the screen has left, so the View above and the keys below stay where they are
  function upH() { const top = deck.getBoundingClientRect().top + (document.scrollingElement ? document.scrollingElement.scrollTop : 0), below = (D.below ? D.below() : 24) + 74; const flat = stage.offsetHeight + 42; root.style.setProperty("--rf-up", (innerWidth <= 640 ? flat : Math.round(clamp(innerHeight - top - below, flat, 520))) + "px"); }
function dock() { root.style.setProperty("--rf-below", (D.below ? D.below() : 24) + "px"); }
  new MutationObserver(() => { colours(); frame(); if (S.flip) vdraw(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  let live = false, sizeCb = null, holdT = 0;
  if (window.ResizeObserver) new ResizeObserver(() => { if (sizeCb) sizeCb(); }).observe(inner);
  ui(); size();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => size());       // the room for words is measured again once the real faces are in
  const shown = { o: null, a: null, h: null };
  return {
    el: root,
    lineY: () => stage.getBoundingClientRect().top - root.getBoundingClientRect().top + REEL_Y,       // where the tape's line sits, from the top of the Reel's box
    height: () => inner.offsetHeight + (D.pad ? D.pad() : 0),       // on a phone the box runs down behind what is docked, so nothing of the page shows under the keys
    onSize(cb) { sizeCb = cb; },
    // the foot row (W I R E as letters, the key beside it) is held from the press on Unspool until the Reel is back in the cassette
    footHold() { foot(live); },
    show(a, ha) { if (ha == null) ha = a; /* written only when it changes: a custom property set again, even to the same value, makes the browser restyle every element of the Reel on that frame */ { const o = Math.max(a, ha) > 0 ? "1" : "0", va = a >= 1 ? "1" : a.toFixed(3), vh = ha >= 1 ? "1" : ha.toFixed(3); if (o !== shown.o) root.style.opacity = shown.o = o; if (va !== shown.a) root.style.setProperty("--rf-a", shown.a = va); if (vh !== shown.h) root.style.setProperty("--rf-ha", shown.h = vh); } const was = live; live = a >= 1; root.classList.toggle("on", live); if (live && !was && !S.saying) { inner.style.transform = ""; headEl.classList.remove("sw"); headEl.firstChild.innerHTML = headNow; } foot(live); if (live && !was) size(); if (live) dock(); if (a > 0 && !S.W) size(); },
    // unspooled: the Main View holds a moment, then one slow, even move into the first scene
    // on a short screen the page moves up just enough for the keys to clear what is docked at the bottom
  // on a laptop the Spool back row comes into view too, as long as the View stays on screen
  fitScreen() { dock(); const topIn = (parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--sai-top")) || 0) + 6, still = matchMedia("(prefers-reduced-motion:reduce)").matches;
    const put = () => { const need = inner.getBoundingClientRect().bottom - (innerHeight - (D.below ? D.below() : 24)), sp = D.spool && D.spool.getBoundingClientRect(), hy = headEl.getBoundingClientRect().top;
      if (phone()) { const to = Math.max(0, Math.min(scrollY + need, scrollY + hy - topIn)); S.home = to; S.homeT = performance.now(); if (Math.abs(to - scrollY) > 1) { const was = document.documentElement.classList.contains("rf-lock"); if (was) lock(false); scrollTo({ top: to, behavior: still ? "auto" : "smooth" }); } }
      else { const by = Math.min(Math.max(need, sp && sp.height ? sp.bottom + 16 - innerHeight : 0), hy - 70); if (by > 1) scrollBy({ top: by, behavior: still ? "auto" : "smooth" }); } };
    put(); lock(true); [450, 1100].forEach(ms => setTimeout(() => { if (!live || S.saying) return; if (phone()) { size(); put(); } setTimeout(() => { if (live) lock(true); }, 400); }, ms)); },
  opened() { clearTimeout(holdT); },
    // before it winds in: back out to the whole Reel
    toWhole(cb, quick) { S.home = null; lock(false); foot(false); clearTimeout(holdT); stop(); dubOff(); hideEnd(); unflip(); S.open = null; if (S.saying) { const o = S.saying; S.saying = null; fillSaid(o); } S.Zt = 0; ui(); go(); const t0 = performance.now(), w = () => { if (quick || S.Z < .04 || performance.now() - t0 > 2500) cb(); else requestAnimationFrame(w); }; w(); },
    back() { if (!live) return false; if (S.saying) { const o = S.saying; S.saying = null; fillSaid(o); ui(); go(); return true; } if (S.pickDub) { dubOff(); return true; } if (S.flip) { unflip(); return true; } return false; },
    state: () => ({ ry: REEL_Y, low: LOW, cur: S.cur, Zt: S.Zt, Z: S.Z, flip: !!S.flip, playing: S.playing, scenes: ROWS.length, arcs: AR.length }),
  zoom(z) { zoomTo(z); },
    restore(st) { if (!st) return; lock(true); S.Z = S.Zt = st.Zt; S.cur = clamp(st.cur, 0, ROWS.length - 1); ROWS.forEach((o, r) => o.w = r === S.cur ? 1 : 0); S.C = S.Ct = st.Zt === 1 ? arcMid(arcAt(mid(ROWS[S.cur]))) : mid(ROWS[S.cur]); ui(); size(); if (st.flip) flip(); },
    destroy() { lock(false); foot(false); clearTimeout(holdT); stop(); cancelAnimationFrame(S.raf); ac.abort(); root.classList.remove("rf", "on", "up"); root.innerHTML = ""; }
  };
}};
})();
