/* Scenapse share: a picture of one cassette's REelVIEW, Wound or Unwound, to send to someone.
   ScenapseShare.open({id, title, kind})     opens the sheet
   ScenapseShare.button(host, getFilm)       puts the small share key at the top right of host (absolute: nothing moves)
   The picture is drawn here (canvas), from the same ReelMini Reel the page shows (Wound = the two reels at rest; Unwound = the same line pulled flat with its Views) and the film's own poster blend.
   It carries the film, the Reel and the Scenapse mark; never the names of the people in a Splice. */
(function () {
  "use strict";
  var D = document, R = D.documentElement, W = 1600, H = 1250;
  var ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3.800M7.800 7.600 12 3.500l4.200 4.100"/><path d="M6.500 11.500H5.800a1.800 1.800 0 0 0-1.800 1.800v5.400a1.800 1.800 0 0 0 1.800 1.800h12.400a1.800 1.800 0 0 0 1.800-1.800v-5.400a1.800 1.800 0 0 0-1.800-1.800h-.700"/></svg>';
  var CSS =
    ".sc-shk{all:unset;box-sizing:border-box;position:absolute;top:14px;right:14px;z-index:6;width:40px;height:40px;border-radius:50%;display:grid;place-items:center;cursor:pointer;color:#F3E3E0;background:rgba(18,8,9,.46);box-shadow:inset 0 0 0 1px rgba(243,227,224,.26);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);-webkit-tap-highlight-color:transparent;transition:background-color .18s,transform .18s}" +
    ".sc-shk svg{width:19px;height:19px;display:block}.sc-shk[hidden]{display:none}.sc-shk.inl{top:-6px;right:0}" +
    ":root.lights .sc-shk.on-paper{color:#2A0A10;background:rgba(255,253,251,.7);box-shadow:inset 0 0 0 1px rgba(42,10,16,.2)}" +
    "@media (hover:hover){.sc-shk:hover{background:rgba(18,8,9,.72)}:root.lights .sc-shk.on-paper:hover{background:#FFFDFB}}" +
    ".sc-shk:active{transform:scale(.93)}.sc-shk:focus-visible{outline:2px solid #FFB08E;outline-offset:2px}" +
    "@media (pointer:coarse){.sc-shk{width:44px;height:44px}}" +
    ".sc-share{position:fixed;inset:0;z-index:1500;display:grid;place-items:center;padding:24px;background:rgba(10,3,5,.62);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);opacity:0;transition:opacity .22s ease}" +
    ".sc-share.in{opacity:1}" +
    ".ss-card{--ss-bg:var(--lo-float,#321112);--ss-fg:#F3E3E0;--ss-mut:rgba(243,227,224,.66);--ss-line:var(--lo-float-ring,rgba(243,227,224,.2));--ss-btn:#C8283E;--ss-btnfg:#F3E3E0;--ss-well:rgba(243,227,224,.07);" +
    "box-sizing:border-box;width:min(560px,100%);max-height:calc(100svh - 48px);overflow:auto;padding:22px;border-radius:26px;background:var(--ss-bg);color:var(--ss-fg);box-shadow:0 40px 80px -30px rgba(0,0,0,.8),0 0 0 1px var(--ss-line);transform:translateY(14px) scale(.985);transition:transform .28s cubic-bezier(.2,.7,.2,1)}" +
    ":root.lights .ss-card{--ss-bg:#FFFDFB;--ss-fg:#2A0A10;--ss-mut:#6E4A43;--ss-line:rgba(42,10,16,.12);--ss-btn:#7A1422;--ss-btnfg:#F7EDE9;--ss-well:#FAF1EB}" +
    ".sc-share.in .ss-card{transform:none}" +
    ".ss-top{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 0 14px}" +
    ".ss-top h3{margin:0;font:700 21px/1.15 var(--display,'Bricolage Grotesque',system-ui,sans-serif);letter-spacing:-.02em}" +
    ".ss-top h3 .rv i{font-style:normal;font-weight:300;color:#FFB08E}:root.lights .ss-top h3 .rv i{color:#B5481F}" +
    ".ss-x{all:unset;box-sizing:border-box;width:40px;height:40px;margin:-6px -8px -6px 0;border-radius:50%;display:grid;place-items:center;cursor:pointer;color:var(--ss-mut);transition:background-color .15s,color .15s}" +
    ".ss-x svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round}" +
    "@media (hover:hover){.ss-x:hover{background:var(--ss-well);color:var(--ss-fg)}}.ss-x:focus-visible,.ss-seg button:focus-visible,.ss-b:focus-visible{outline:2px solid currentColor;outline-offset:2px}" +
    ".ss-prev{position:relative;aspect-ratio:" + W + "/" + H + ";border-radius:16px;overflow:hidden;background:var(--ss-well);display:grid;place-items:center}" +
    ".ss-prev img{position:relative;display:block;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity .25s}.ss-prev img.on{opacity:1}" +
    ".ss-prev .ss-sk{position:absolute;inset:0;background:rgba(243,227,224,.08);animation:sssk 1.3s ease-in-out infinite alternate}:root.lights .ss-prev .ss-sk{background:rgba(90,15,26,.08)}@keyframes sssk{from{opacity:.45}to{opacity:1}}@media (prefers-reduced-motion:reduce){.ss-prev .ss-sk{animation:none}}" +
    ".ss-seg{display:grid;grid-template-columns:1fr 1fr;gap:4px;margin:14px 0 0;padding:4px;border-radius:99px;background:var(--ss-well)}" +
    ".ss-seg button{all:unset;box-sizing:border-box;height:40px;border-radius:99px;text-align:center;cursor:pointer;font:700 14px/40px var(--display,'Bricolage Grotesque',system-ui,sans-serif);color:var(--ss-mut);transition:background-color .18s,color .18s}" +
    ".ss-seg button[aria-pressed='true']{background:var(--ss-fg);color:var(--ss-bg)}" +
    "@media (hover:hover){.ss-seg button[aria-pressed='false']:hover{color:var(--ss-fg)}}" +
    ".ss-acts{display:grid;grid-template-columns:repeat(auto-fit,minmax(0,1fr));gap:8px;margin:12px 0 0}" +
    ".ss-b{all:unset;box-sizing:border-box;height:48px;padding:0 14px;border-radius:99px;display:inline-flex;align-items:center;justify-content:center;gap:8px;cursor:pointer;white-space:nowrap;font:700 15px/1 var(--display,'Bricolage Grotesque',system-ui,sans-serif);color:var(--ss-fg);box-shadow:inset 0 0 0 1.5px var(--ss-line);transition:transform .16s,background-color .16s,filter .16s}" +
    ".ss-b svg{width:18px;height:18px;flex:none}.ss-b.main{background:var(--ss-btn);color:var(--ss-btnfg);box-shadow:none}" +
    "@media (hover:hover){.ss-b:hover{background:var(--ss-well)}.ss-b.main:hover{background:var(--ss-btn);filter:brightness(1.12)}}.ss-b:active{transform:scale(.97)}.ss-b[hidden]{display:none}.ss-b:disabled{opacity:.5;cursor:progress}" +
    ".ss-note{min-height:18px;margin:10px 0 0;text-align:center;font:400 11px/1.5 var(--mono,'Space Mono',monospace);letter-spacing:.08em;text-transform:uppercase;color:var(--ss-mut)}" +
    "@media (max-width:640px){.sc-share{padding:0;place-items:end center}.ss-card{width:100%;max-height:calc(100svh - 28px);border-radius:26px 26px 0 0;padding:18px 16px calc(16px + var(--sai-bottom,env(safe-area-inset-bottom,0px)));transform:translateY(100%)}.ss-acts{grid-template-columns:1fr 1fr}.ss-acts [data-a='share']{grid-column:1/-1}}" +
    "@media (prefers-reduced-motion:reduce){.sc-share,.ss-card,.ss-prev img{transition:none}}";
  var st = D.createElement("style"); st.id = "sc-share-css"; st.textContent = CSS; (D.head || R).appendChild(st);

  /* ---- drawing ---- */
  var PROPS = ["fill", "stroke", "stroke-width", "opacity", "fill-opacity", "stroke-opacity", "stroke-dasharray", "stroke-dashoffset", "stroke-linecap", "stroke-linejoin", "font-family", "font-size", "font-weight", "font-style", "letter-spacing", "text-anchor", "display", "visibility"];
  function inline(src, dst) {
    var cs = getComputedStyle(src), i, v;
    for (i = 0; i < PROPS.length; i++) { v = cs.getPropertyValue(PROPS[i]); if (v) dst.style.setProperty(PROPS[i], v); }
    var a = src.children, b = dst.children;
    for (i = 0; i < a.length && i < b.length; i++) inline(a[i], b[i]);
  }
  function toImage(svgEl, w, h) {
    return new Promise(function (res, rej) {
      var c = svgEl.cloneNode(true); inline(svgEl, c);
      c.setAttribute("xmlns", "http://www.w3.org/2000/svg"); c.setAttribute("width", w); c.setAttribute("height", h); c.removeAttribute("class"); c.style.transition = "none";
      [].forEach.call(c.querySelectorAll("*"), function (e) { e.style.transition = "none"; e.style.animation = "none"; });
      var im = new Image(); im.onload = function () { res(im); }; im.onerror = function () { rej(new Error("reel")); };
      im.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(c));
    });
  }
  /* Wound: the two reels at rest in the window, as the cassette holds them. The words wait for the Unwound picture. */
  function reelImage(film) {
    var box = D.createElement("div"); box.style.cssText = "position:fixed;left:-9999px;top:0;width:1360px;height:642px;pointer-events:none;color:#F3E3E0"; box.setAttribute("aria-hidden", "true");
    D.body.appendChild(box);
    box.innerHTML = window.ReelMini ? ReelMini.svg({ film: film.id, kind: film.kind || "single", focus: "both", frame: "full", theme: "dark", px: 1360 }) : "";
    var s = box.querySelector("svg"); if (!s) { box.remove(); return Promise.resolve(null); }
    [].forEach.call(s.querySelectorAll("*"), function (e) { e.style.transition = "none"; });
    [].forEach.call(s.querySelectorAll(".rm-q"), function (e) { e.remove(); });
    [].forEach.call(s.querySelectorAll(".rm-fill"), function (e) { e.style.display = "inline"; });
    void box.offsetWidth;
    return toImage(s, 1360, 642).then(function (im) { box.remove(); return im; }, function () { box.remove(); return null; });
  }
  /* Unwound: the same Reel pulled out flat on the film's clock. The line frays where the body moved and thickens where the pulse rose;
     the Views sit on it at their Beats, large enough to read on a phone. Drawn into the window at (X0, Y0), 1360 x 642. */
  function strip(g, film, FD, FM) {
    if (!window.ReelMini || !ReelMini.model) return;
    var kind = film.kind || "single", M = ReelMini.model(film.id, kind), at = ReelMini.geo.at, X0 = 120, Y0 = 262, xa = X0 + 84, xb = X0 + 1360 - 84, L = xb - xa, cy = Y0 + 321;
    var ink = kind === "splice" ? "#FFC94D" : "#FFB08E", blush = "#F3E3E0", N = 1500, j, u, mm, v, p, ph = 0, x, y;
    function sm(q) { q = Math.max(0, Math.min(1, q)); return q * q * (3 - 2 * q); }
    function X(t) { return xa + L * t; }
    /* the Arcs: three quiet stretches of ground, numbered on the film's clock */
    var cuts = [0, M.arcs[0] / M.min, M.arcs[1] / M.min, 1], k;
    for (k = 0; k < 3; k++) {
      if (k === 1) { g.fillStyle = "rgba(243,227,224,.045)"; g.fillRect(X(cuts[1]), Y0, X(cuts[2]) - X(cuts[1]), 642); }
      g.font = "400 20px " + FM; g.fillStyle = "rgba(243,227,224,.5)"; spaced(g, "ARC " + (k + 1), X(cuts[k]) + (k ? 16 : 0), Y0 + 62, 6);
    }
    g.strokeStyle = "rgba(243,227,224,.2)"; g.lineWidth = 2; g.setLineDash([3, 9]);
    [1, 2].forEach(function (c) { g.beginPath(); g.moveTo(X(cuts[c]), Y0 + 30); g.lineTo(X(cuts[c]), Y0 + 612); g.stroke(); });
    g.setLineDash([]);
    /* the World, where there is one: how much of the crowd moved */
    if (M.world) {
      g.beginPath();
      for (j = 0; j <= 300; j++) { u = j / 300; y = 8 + 78 * at(M.world, u * M.min); j ? g.lineTo(X(u), cy - y) : g.moveTo(X(u), cy - y); }
      for (j = 300; j >= 0; j--) { u = j / 300; y = 8 + 78 * at(M.world, u * M.min); g.lineTo(X(u), cy + y); }
      g.closePath(); g.fillStyle = "rgba(166,140,136,.4)"; g.fill();
    }
    /* the Unspoken line */
    g.lineCap = "round"; g.lineJoin = "round"; g.strokeStyle = ink;
    var rails = kind === "splice" ? [1, -1] : [0], px0 = {}, lw;
    for (j = 0; j <= N; j++) {
      u = j / N; mm = u * M.min; v = Math.pow(sm((at(M.v, mm) - .16) / .6), 1.1); p = sm((at(M.p, mm) - .1) / .7); ph += .075 + .05 * v;
      rails.forEach(function (rl, ri) {
        x = X(u); y = cy + rl * (8 + 20 * v) + Math.sin(ph + ri * 1.3) * 78 * v * (rl ? .6 : 1);
        if (j) { lw = (rl ? 3 : 4) + 6 * p; g.lineWidth = lw; g.beginPath(); g.moveTo(px0[ri][0], px0[ri][1]); g.lineTo(x, y); g.stroke(); }
        px0[ri] = [x, y];
      });
    }
    /* start and end on the clock */
    g.font = "400 20px " + FM; g.fillStyle = "rgba(243,227,224,.5)";
    var hh = Math.floor(M.min / 60), mi = M.min % 60; spaced(g, "0:00", xa, Y0 + 596, 3); spaced(g, hh + ":" + (mi < 10 ? "0" : "") + mi, xb, Y0 + 596, 3, true);
    /* the Views: at most three, on their Beats, above and below in turn */
    var says = M.says.slice(0, 3), rows = [Y0 + 142, Y0 + 520];
    g.font = "700 34px " + FD;
    var used = [[], []];
    says.forEach(function (q, i) {
      var t = String(q.q); if (t.length > 34) t = t.slice(0, 32).replace(/\s+\S*$/, "") + "…";
      t = "“" + t.replace(/[.]$/, "") + "”";
      var w = g.measureText(t).width, bx = X(q.t), top = i % 2 === 0, tx = Math.max(xa, Math.min(xb - w, bx - w / 2));
      function free(r) { return used[r].every(function (z) { return tx > z[1] + 40 || tx + w < z[0] - 40; }); }
      if (!free(top ? 0 : 1)) { if (free(top ? 1 : 0)) top = !top; else return; }
      used[top ? 0 : 1].push([tx, tx + w]); var ty = rows[top ? 0 : 1];
      g.strokeStyle = "rgba(243,227,224,.55)"; g.lineWidth = 2; g.beginPath(); g.moveTo(bx, top ? ty + 18 : ty - 40); g.lineTo(bx, top ? cy - 96 : cy + 96); g.stroke();
      g.beginPath(); g.arc(bx, top ? cy - 96 : cy + 96, 5, 0, 7); g.fillStyle = blush; g.fill();
      g.fillStyle = blush; g.fillText(t, tx, ty);
    });
  }
  function markImage() {
    var m = D.querySelector(".sc-mark>svg"); if (!m) return Promise.resolve(null);
    var r = m.getBoundingClientRect(), k = 96 / (r.height || 28);
    return toImage(m, Math.round((r.width || 42) * k), 96).catch(function () { return null; });
  }
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function spaced(g, t, x, y, sp, right) {
    var w = 0, i; for (i = 0; i < t.length; i++) w += g.measureText(t[i]).width + sp; w -= sp;
    var cx = right ? x - w : x; for (i = 0; i < t.length; i++) { g.fillText(t[i], cx, y); cx += g.measureText(t[i]).width + sp; } return w;
  }
  function fonts() {
    if (!D.fonts || !D.fonts.load) return Promise.resolve();
    return Promise.all(['italic 400 120px "Instrument Serif"', '700 44px "Bricolage Grotesque"', '700 34px "Bricolage Grotesque"', '300 44px "Bricolage Grotesque"', '400 24px "Space Mono"', '300 84px Urbanist'].map(function (f) { return D.fonts.load(f).catch(function () { }); }));
  }
  function fam(v, fb) { var x = getComputedStyle(R).getPropertyValue(v).trim(); return x || fb; }
  function draw(film, wound) {
    return Promise.all([wound ? reelImage(film) : null, markImage(), fonts()]).then(function (a) {
      var c = D.createElement("canvas"); c.width = W; c.height = H; var g = c.getContext("2d");
      var FD = fam("--display", '"Bricolage Grotesque",system-ui,sans-serif'), FM = fam("--mono", '"Space Mono",ui-monospace,monospace'), FS = fam("--serif", '"Instrument Serif",Georgia,serif');
      var P = window.ScenapsePalette ? ScenapsePalette.of(film.id) : ["#3A0A12", "#7A1422", "#B5481F"], gr;
      g.fillStyle = P[1]; g.fillRect(0, 0, W, H);
      gr = g.createRadialGradient(W, 0, 0, W, 0, W * .95); gr.addColorStop(0, P[2]); gr.addColorStop(.62, P[2] + "00"); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      gr = g.createRadialGradient(0, H, 0, 0, H, W * .98); gr.addColorStop(0, P[0]); gr.addColorStop(.64, P[0] + "00"); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      /* the paper label */
      g.save(); g.shadowColor = "rgba(10,2,4,.45)"; g.shadowBlur = 50; g.shadowOffsetY = 22; rr(g, 70, 70, 1460, 930, 40); g.fillStyle = "#F3E3E0"; g.fill(); g.restore();
      /* title, shrunk to fit */
      var fs = 124, t = film.title || "Film"; g.fillStyle = "#1A0A0D"; g.textBaseline = "alphabetic";
      do { g.font = 'italic 400 ' + fs + 'px ' + FS; fs -= 6; } while (g.measureText(t).width > 880 && fs > 54);
      g.fillText(t, 122, 214);
      /* REelVIEW, with the state under it */
      var x = 1478, y = 172, seg = [["VIEW", 700, "#2A0A10"], ["el", 300, "#B5481F"], ["RE", 700, "#2A0A10"]];
      seg.forEach(function (s) { g.font = s[1] + ' 50px ' + FD; g.fillStyle = s[2]; var w = g.measureText(s[0]).width; g.fillText(s[0], x - w, y); x -= w + 1; });
      g.font = '400 22px ' + FM; g.fillStyle = "#6E4A43"; spaced(g, wound ? "WOUND" : "UNWOUND", 1478, 216, 6, true);
      /* the window */
      rr(g, 120, 262, 1360, 642, 44); g.fillStyle = "#170A0C"; g.fill();
      g.save(); rr(g, 120, 262, 1360, 642, 44); g.clip();
      gr = g.createRadialGradient(800, 583, 60, 800, 583, 760); gr.addColorStop(0, "rgba(122,20,34,.34)"); gr.addColorStop(1, "rgba(122,20,34,0)"); g.fillStyle = gr; g.fillRect(120, 262, 1360, 642);
      if (wound) { if (a[0]) g.drawImage(a[0], 120, 262, 1360, 642); } else strip(g, film, FD, FM);
      g.restore();
      g.lineWidth = 3; g.strokeStyle = "rgba(42,10,16,.5)"; rr(g, 120, 262, 1360, 642, 44); g.stroke();
      g.font = '400 20px ' + FM; g.fillStyle = "rgba(42,10,16,.5)"; spaced(g, "SCENAPSE", 124, 962, 8); spaced(g, "SIDE B", 1476, 962, 8, true);
      /* the foot: mark, name, the line */
      var mx = 100;
      if (a[1]) { var mh = 96, mw = a[1].width * mh / a[1].height; g.drawImage(a[1], mx, 1077, mw, mh); mx += mw + 30; }
      g.fillStyle = "#F3E3E0"; g.font = '300 84px Urbanist,system-ui,sans-serif'; g.fillText("scenapse", mx, 1152);
      /* the lead line, as on the landing: WIRE your Unspoken & Spoken, each layer in its own ink */
      g.font = '400 24px ' + FM;
      var tx = 1500; [["SPOKEN", "#F3E3E0"], [" & ", "rgba(185,164,160,.9)"], ["UNSPOKEN", "#FFB08E"], ["WIRE YOUR ", "rgba(185,164,160,.9)"]].forEach(function (q) { g.fillStyle = q[1]; tx -= spaced(g, q[0], tx, 1136, 5, true) + 5; });
      return c;
    });
  }
  function blobOf(c) { return new Promise(function (res) { c.toBlob ? c.toBlob(res, "image/png") : res(null); }); }
  function slug(s) { return String(s || "film").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "film"; }

  /* ---- the sheet ---- */
  var sheet = null, last = null;
  function close() {
    if (!sheet) return; var s = sheet; sheet = null; s.classList.remove("in"); setTimeout(function () { s.remove(); }, 260);
    D.removeEventListener("keydown", onKey, true); R.style.overflow = ""; if (last && last.focus) try { last.focus({ preventScroll: true }); } catch (e) { }
  }
  function onKey(e) {
    if (!sheet) return; var k = e["key"];
    if (k === "Escape") { e.stopPropagation(); close(); }
    else if (k === "Tab") { var f = sheet.querySelectorAll("button:not([hidden]):not(:disabled)"), a = f[0], z = f[f.length - 1]; if (e.shiftKey && D.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && D.activeElement === z) { e.preventDefault(); a.focus(); } }
  }
  function open(film) {
    if (sheet) close(); last = D.activeElement;
    var s = D.createElement("div"); s.className = "sc-share"; s.setAttribute("role", "dialog"); s.setAttribute("aria-modal", "true"); s.setAttribute("aria-label", "Share your REelVIEW of " + (film.title || "this film"));
    s.innerHTML = '<div class="ss-card"><div class="ss-top"><h3>Share your <span class="rv" aria-label="REelVIEW">RE<i>el</i>VIEW</span></h3><button type="button" class="ss-x" aria-label="Close"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.500 3.500l9 9M12.500 3.500l-9 9"/></svg></button></div>' +
      '<div class="ss-prev">' + '<i class="ss-sk" aria-hidden="true"></i>' + '<img alt=""></div>' +
      '<div class="ss-seg" role="group" aria-label="Which picture"><button type="button" data-w="1" aria-pressed="true">Wound</button><button type="button" data-w="0" aria-pressed="false">Unwound</button></div>' +
      '<div class="ss-acts"><button type="button" class="ss-b main" data-a="share" hidden>' + ICON + 'Share</button><button type="button" class="ss-b" data-a="save">Save picture</button><button type="button" class="ss-b" data-a="copy">Copy picture</button></div>' +
      '<p class="ss-note" role="status" aria-live="polite"></p></div>';
    D.body.appendChild(s); sheet = s; R.style.overflow = "hidden";
    var img = s.querySelector("img"), note = s.querySelector(".ss-note"), ld = s.querySelector(".ss-prev .sc-load"), bShare = s.querySelector('[data-a="share"]'), bSave = s.querySelector('[data-a="save"]'), bCopy = s.querySelector('[data-a="copy"]');
    var cur = { wound: true, blob: null, url: "", seq: 0 }, name = function () { return "scenapse-" + slug(film.title || film.id) + "-reelview-" + (cur.wound ? "wound" : "unwound") + ".png"; };
    var say = function (t) { note.textContent = t || ""; }, hold = "Press and hold the picture to save it";
    function file() { try { return new File([cur.blob], name(), { type: "image/png" }); } catch (e) { return null; } }
    function render() {
      var my = ++cur.seq; img.classList.remove("on"); if (ld) ld.hidden = false; cur.blob = null; say("");
      draw(film, cur.wound).then(function (c) {
        if (my !== cur.seq || sheet !== s) return;
        img.alt = "REelVIEW of " + (film.title || "the film") + (cur.wound ? ", wound" : ", unwound"); img.src = cur.url = c.toDataURL("image/png"); img.onload = function () { img.classList.add("on"); if (ld) ld.hidden = true; };
        return blobOf(c).then(function (b) { if (my !== cur.seq) return; cur.blob = b; var f = b && file(); bShare.hidden = !(f && navigator.canShare && navigator.canShare({ files: [f] })); if (bShare.hidden) bSave.classList.add("main"); else bSave.classList.remove("main"); });
      }).catch(function () { if (my === cur.seq) { if (ld) ld.hidden = true; say("The picture could not be drawn here"); } });
    }
    s.addEventListener("click", function (e) {
      var t = e.target;
      if (t === s || t.closest(".ss-x")) return close();
      var w = t.closest(".ss-seg button"); if (w) { cur.wound = w.dataset.w === "1"; [].forEach.call(s.querySelectorAll(".ss-seg button"), function (b) { b.setAttribute("aria-pressed", b === w ? "true" : "false"); }); return render(); }
      var a = t.closest(".ss-b"); if (!a || !cur.url) return;
      if (a.dataset.a === "share") { var f = file(); if (!f) return say(hold); navigator.share({ files: [f], title: (film.title || "A film") + ", my REelVIEW" }).then(function () { say("Shared"); }, function (er) { if (!er || er.name !== "AbortError") say(hold); }); }
      else if (a.dataset.a === "save") { try { var l = D.createElement("a"); l.href = cur.blob ? URL.createObjectURL(cur.blob) : cur.url; l.download = name(); D.body.appendChild(l); l.click(); setTimeout(function () { l.remove(); }, 400); say("Saved to your downloads. If nothing came, press and hold the picture"); } catch (er) { say(hold); } }
      else if (a.dataset.a === "copy") { try { if (!navigator.clipboard || !window.ClipboardItem || !cur.blob) throw 0; navigator.clipboard.write([new ClipboardItem({ "image/png": cur.blob })]).then(function () { say("Copied. Paste it anywhere"); }, function () { say(hold); }); } catch (er) { say(hold); } }
    });
    D.addEventListener("keydown", onKey, true);
    requestAnimationFrame(function () { s.classList.add("in"); try { s.querySelector(".ss-x").focus({ preventScroll: true }); } catch (e) { } });
    render();
  }
  function button(host, getFilm, cls) {
    if (!host || host.querySelector(":scope>.sc-shk")) return null;
    var b = D.createElement("button"); b.type = "button"; b.className = "sc-shk" + (cls ? " " + cls : ""); b.setAttribute("aria-label", "Share this REelVIEW"); b.title = "Share"; b.innerHTML = ICON;
    if (getComputedStyle(host).position === "static") host.style.position = "relative";
    b.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); var f = getFilm(); if (f) open(f); });
    host.appendChild(b); return b;
  }
  window.ScenapseShare = { open: open, button: button, draw: draw };
})();
