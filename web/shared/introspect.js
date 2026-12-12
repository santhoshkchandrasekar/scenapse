/* Scenapse Introspect: the conversation after a Watch, on the Cassette page.
   The viewer speaks first. Then at most five questions, each one about a scene and what the body did there.
   The cassette's right reel is the film's timeline: a marker moves to the scene in question, and every answer is
   pinned onto that reel where it belongs. Typed, or spoken with the mic.
   ScenapseIntro.mount({host, id, redraw(opts) -> svg, done()}) -> {chapter(k)}
   Needs shared/reelmini.js and shared/watches.js. */
(function (root) {
"use strict";
var D = document, RM = matchMedia("(prefers-reduced-motion:reduce)");
var RMi = root.ReelMini, G = RMi && RMi.geo, WS = root.ScenapseWatches;
if (!G || !WS) return;
var NS = "http://www.w3.org/2000/svg";
var MIC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5"/></svg>';
var SEND = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
var CSS = [
".in{display:grid;grid-template-columns:minmax(0,1fr);gap:18px;max-width:720px;margin:0 auto;padding:4px 0 6px}",
".in-dots{display:flex;justify-content:center;gap:7px}",
".in-dots i{width:22px;height:4px;border-radius:4px;background:var(--line)}",
".in-dots i.on{background:var(--un)}.in-dots i.cur{background:var(--tx)}",
".in-q{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;justify-items:center;text-align:center;min-height:118px;align-content:center}",
".in-q.sw{animation:inq .45s cubic-bezier(.2,.9,.2,1) both}",
"@keyframes inq{0%{opacity:0;transform:translateY(8px)}100%{opacity:1;transform:none}}",
".in-k{font:400 11px/1 var(--mono);letter-spacing:.16em;text-transform:uppercase;color:var(--mut)}",
".in-b{font:600 16px/1.3 var(--body);color:var(--un)}",
".in-h{margin:0;font:italic 400 clamp(28px,3.4vw,40px)/1.08 var(--serif);color:var(--tx);text-wrap:balance}",
".in-bar{display:flex;align-items:center;gap:6px;padding:6px;border-radius:99px;background:var(--well);box-shadow:inset 0 0 0 1.5px var(--line);transition:box-shadow .2s}",
".in-bar:focus-within{box-shadow:inset 0 0 0 2px var(--tx)}",
".in-bar input{flex:1;min-width:0;height:48px;padding:0 10px;border:0;background:none;color:var(--tx);font:500 17px/1 var(--body);outline:none}",
".in-bar input::placeholder{color:var(--mut)}",
".in-mic,.in-send{flex:none;width:48px;height:48px;border-radius:50%;border:0;display:grid;place-items:center;cursor:pointer;color:var(--tx);background:none}",
".in-mic svg,.in-send svg{width:22px;height:22px}",
".in-mic:hover{background:var(--chip)}",
".in-mic.live{background:var(--un);color:#2A0A10;animation:inmic 1.2s ease-out infinite}",
":root.lights .in-mic.live{color:#FFF9F5}",
"@keyframes inmic{0%{box-shadow:0 0 0 0 color-mix(in srgb,var(--un) 60%,transparent)}100%{box-shadow:0 0 0 14px transparent}}",
".in-send{background:var(--btn);color:var(--btn-fg)}",
".in-send:disabled{opacity:.35;cursor:default}",
".in-row{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:40px;margin-top:-8px;padding:0 10px}",
".in-hint{font:400 13px/1.3 var(--body);color:var(--mut)}",
".in-skip{min-height:40px;padding:0 12px;border:0;border-radius:99px;background:none;color:var(--mut);font:400 12px/1 var(--mono);letter-spacing:.14em;text-transform:uppercase;cursor:pointer}",
".in-skip:hover{color:var(--tx);box-shadow:inset 0 0 0 1px var(--line)}",
".in-log{list-style:none;margin:0;padding:0;display:grid;gap:8px}",
".in-log li{display:grid;grid-template-columns:52px minmax(0,1fr);gap:0 12px;align-items:start;animation:inq .45s cubic-bezier(.2,.9,.2,1) both}",
".in-log time{padding-top:15px;font:400 12px/1 var(--mono);letter-spacing:.04em;color:var(--mut);text-align:right}",
".in-log div{padding:12px 18px 13px;border-radius:22px 22px 22px 6px;background:var(--well)}",
".in-log q{display:block;quotes:\"\\201C\" \"\\201D\";font:italic 400 clamp(20px,2.3vw,25px)/1.15 var(--serif);color:var(--sp)}",
".in-log small{display:block;margin-top:6px;font:400 11px/1 var(--mono);letter-spacing:.14em;text-transform:uppercase;color:var(--mut)}",
".in-log li.none div{background:none;box-shadow:inset 0 0 0 1.5px var(--line)}",
".in-log li.none small{margin:0}",
".in-end{display:flex;justify-content:center;gap:10px;flex-wrap:wrap}",
/* on the reel */
".in-mk{pointer-events:none}",
".in-mk .tk{fill:var(--rm-bg,#2A1317);stroke:currentColor;stroke-opacity:.8;stroke-width:1.6}",
".in-mk .tk.on{fill:currentColor;fill-opacity:.9}",
".in-mk .hd .d{fill:var(--c-u)}",
".in-mk .hd .r{fill:none;stroke:var(--c-u);stroke-width:2;transform-box:fill-box;transform-origin:center;animation:inring 1.6s ease-out infinite}",
"@keyframes inring{0%{transform:scale(.5);opacity:.9}100%{transform:scale(2.2);opacity:0}}",
"@media (prefers-reduced-motion:reduce){.in-q.sw,.in-log li,.in-mic.live,.in-mk .hd .r{animation:none}}",
"@media (max-width:600px){.in-log li{grid-template-columns:44px minmax(0,1fr)}.in-bar input{font-size:16px}}"
].join("\n");
function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
function inSeen(w, u) { return (w.seen || [[0, 1]]).some(function (iv) { return u >= iv[0] && u <= iv[1]; }); }
var NUM = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];

/* the questions: read from the same body data the Reel is drawn from */
/* How each scene is named inside a sentence ("during the standoff at the door"). In the product the Film Reader returns this with its scene map;
   these are stand-ins for the catalog films, keyed by title. A name that already reads well mid-sentence needs no entry. */
var SCENEREF = {
 "Obsession": { hall: "the hallway scene" },
 "Sinners": { home: "the homecoming", mill: "the sawmill deal", juke: "the opening-night party", song: "Sammie’s song", door: "the standoff at the door", dawn: "the last stand at dawn" },
 "Mad Max: Fury Road": { canyon: "the canyon run" },
 "Knives Out": { will: "the will scene" },
 "Across the Spider-Verse": { gwen: "Gwen’s gig", spot: "the fight with the Spot" }
};
function sref(c, name, sk) {
 var R = (c && SCENEREF[c.t]) || {};
 return R[sk] || String(name || "").replace(/^(The|A|An) /, function (x) { return x.toLowerCase(); });
}
function prompts(w) {
 var c = WS.cat(w.id), F = RMi.film(w.id), list = [], j;
 if (!c || !F || !F.B) return list;
 c.scenes.forEach(function (s) {
  var m = s[0], v = 0, p = 0, k;
  if (!inSeen(w, m / F.min)) return;
  for (k = -2; k <= 2; k += .5) { v = Math.max(v, G.at(F.B.mv, m + k)); p = Math.max(p, G.at(F.B.pu, m + k)); }
  var type = v > .78 ? "jolt" : (w.worn !== false && p >= v ? "pulse" : "move");
  list.push({ m: m, scene: s[1], key: s[2], type: type, s: Math.max(v, p) });
 });
 list.sort(function (a, b) { return b.s - a.s; }); list = list.slice(0, 4);
 var run = 0, best = [0, 0];
 for (j = 0; j <= F.min; j++) { if (F.B.mv[j] <= .031 && inSeen(w, j / F.min)) { run++; if (run > best[1]) best = [j - run + 1, run]; } else run = 0; }
 if (best[1] >= 5) {
  var pi = -1; c.scenes.forEach(function (s, i) { if (s[0] <= best[0]) pi = i; });
  var prev = pi >= 0 ? c.scenes[pi] : null, nx = pi + 1 < c.scenes.length ? c.scenes[pi + 1][0] : F.min;
  list.push({ m: best[0], n: best[1], scene: prev ? prev[1] : "The opening minutes", sk: prev ? prev[2] : "", late: !!prev && best[0] - prev[0] > (nx - prev[0]) / 2, type: "still", key: "\u0000" });
 }
 list.sort(function (a, b) { return a.m - b.m; });
 var ASK = ["What do you remember about %s?", "What was going through your head during %s?", "Anything about %s you want to say?", "What stood out to you in %s?"], k = 0;
 return list.slice(0, 5).map(function (q, i, arr) {
  var s = q.ref = sref(c, q.scene, q.type === "still" ? q.sk : q.key), prev = i ? arr[i - 1] : null;
  q.b = "";
  q.h = q.type !== "still" ? ASK[k++ % ASK.length].replace("%s", s)
   : prev && prev.scene === q.scene && q.m - prev.m <= 8 ? "And in the minutes after that, where was your mind?"
   : "Where was your mind " + (q.late ? "toward the end of " : "during ") + s + "?";
  q.t = q.m / F.min; q.at = WS.clock(q.m); return q;
 });
}

/* ----- waves on the Spoken reel (Santhosh, Dec 12 2026): nothing is pinned to a scene while the Introspect runs. Each
   word sends one wave from the middle of the tape, where the two reels meet, round the Spoken reel to its hub: small
   ones while the answer is typed or spoken, a fuller set when it is sent. One fixed, slow speed; nothing is left behind
   that could add up to a total. env: svg() -> the reel's svg or null, refresh() repaints the cassette window, on() -> the
   Introspect is the chapter in view. ----- */
function waves(env) {
 var WV = [], raf = 0, RT = null, RTsvg = null, wn = 0, last = 0, STEP = 4, DUR = 3800, PK = 170;
 function near(p, q) { return Math.hypot(p[0] - q[0], p[1] - q[1]); }
 function route(sv) {
  var raw = [], c = [530, 250], tp = [].slice.call(sv.querySelectorAll("g.rm-R > path.rm-tp")), k;
  function ends(el) { var L = el.getTotalLength(), a = el.getPointAtLength(0), b = el.getPointAtLength(L); return Math.min(near([a.x, a.y], c), near([b.x, b.y], c)); }
  tp.sort(function (a, b) { return ends(a) - ends(b); });
  tp.forEach(function (el) {
   var L = el.getTotalLength(), a = [], i, pt; for (i = 0; i <= 24; i++) { pt = el.getPointAtLength(L * i / 24); a.push([pt.x, pt.y]); }
   var from = raw.length ? raw[raw.length - 1] : c; if (near(a[a.length - 1], from) < near(a[0], from)) a.reverse(); raw = raw.concat(a);
  });
  for (k = 600; k >= 0; k--) raw.push(G.flip(G.xy(k / 600)));
  /* the same line again in even steps, so a wave moves at one speed */
  var out = [raw[0]], d = 0, need = STEP, a0, b0, seg, f;
  for (k = 1; k < raw.length; k++) { a0 = raw[k - 1]; b0 = raw[k]; seg = near(a0, b0); while (seg > 0 && d + seg >= need) { f = (need - d) / seg; a0 = [a0[0] + (b0[0] - a0[0]) * f, a0[1] + (b0[1] - a0[1]) * f]; out.push(a0); seg = near(a0, b0); d = 0; need = STEP; } d += seg; }
  RT = out; RTsvg = sv;
 }
 function wave(amp, gap) {
  if (RM.matches || !env.on() || !env.svg() || WV.length >= 6) return;
  var now = performance.now(); if (now - last < gap) return; last = now;
  WV.push([now, amp]); if (!raf) raf = requestAnimationFrame(tick);
 }
 function tick(now) {
  raf = 0;
  var sv = env.on() ? env.svg() : null; if (!sv) { WV = []; return; }
  if (RTsvg !== sv || !RT) try { route(sv); } catch (e) { WV = []; return; }
  var el = sv.querySelector(".in-wv");
  if (!el) { el = D.createElementNS(NS, "path"); el.setAttribute("class", "rm-s in-wv"); el.setAttribute("fill", "none"); el.setAttribute("stroke-width", "2.6"); el.setAttribute("stroke-linecap", "round"); el.setAttribute("stroke-linejoin", "round"); sv.appendChild(el); }
  var N = RT.length, half = PK / STEP / 2, d = "";
  WV = WV.filter(function (w) { return now - w[0] < DUR; });
  WV.forEach(function (w) {
   var x = (now - w[0]) / DUR, mid = -half + (N + 2 * half) * x, i, a, b, p, nx, ny, l, u, amp, first = true;
   for (i = Math.max(1, Math.ceil(mid - half)); i <= Math.min(N - 2, Math.floor(mid + half)); i++) {
    a = RT[i - 1]; b = RT[i + 1]; p = RT[i]; nx = -(b[1] - a[1]); ny = b[0] - a[0]; l = Math.hypot(nx, ny) || 1; u = (i - mid) / half;
    amp = w[1] * Math.pow(Math.cos(u * Math.PI / 2), 2) * Math.sin(u * Math.PI * 3.5) * (1 - .35 * x);
    d += (first ? "M" : "L") + (p[0] + nx / l * amp).toFixed(1) + " " + (p[1] + ny / l * amp).toFixed(1); first = false;
   }
  });
  el.setAttribute("d", d || "M0 0");
  if (env.refresh) try { env.refresh(); } catch (e) {}
  if (WV.length) raf = requestAnimationFrame(tick);
 }
 return {
  /* while the answer is being given: one small wave for each new word (typed: each finished word), never more than one a second */
  words: function (v, spoken) { var n = spoken ? (String(v).trim().match(/\S+/g) || []).length : (String(v).match(/\S+\s/g) || []).length; if (n > wn) wave(4.5, 1000); wn = n; },
  /* the answer as sent: about one wave for every four words, six at most; none for a skip */
  sent: function (text) { wn = 0; var k, n = text ? Math.min(6, Math.ceil((String(text).trim().match(/\S+/g) || []).length / 4)) : 0; for (k = 0; k < n; k++) setTimeout(function () { wave(9, 400); }, 150 + k * 620); }
 };
}

function mount(o) {
 var w = WS.get(o.id), host = o.host; if (!w || !host) return null;
 if (!D.getElementById("in-css")) { var st = D.createElement("style"); st.id = "in-css"; st.textContent = CSS; D.head.appendChild(st); }
 var c = WS.cat(w.id), F = RMi.film(w.id), Q = prompts(w), said = (w.said || []).slice(), step = w.need ? (w.step || 0) : Q.length + 1;
 var svg = null, mk = null, headT = 0, anim = 0, active = false, rec = null, listening = false;
 /* step 0 = the viewer speaks first; steps 1..n = Q[step-1]; past that = done */
 function cur() { return step >= 1 && step <= Q.length ? Q[step - 1] : null; }
 function answered(q) { return said.some(function (s) { return s.m === q.m && s.q; }); }

 /* ----- the reel in the cassette window ----- */
 function pos(t) { return G.flip(G.xy(t)); }
 function reel() {
  /* while the Introspect runs the Spoken reel is whole and bare; what was said goes on the reel once it is over */
  var open = active && step <= Q.length;
  svg = o.redraw({ quotes: open ? [] : said.filter(function (s) { return s.t != null && s.q; }).map(function (s) { return { t: s.t, q: s.q }; }), focus: active ? "both" : "s", lit: null });
  mk = null;
 }
 var WVS = waves({ svg: function () { return svg; }, refresh: o.refresh, on: function () { return active; } });
 function place(t) { if (!mk) return; var a = pos(t), hd = mk.querySelector(".hd"); if (hd) hd.setAttribute("transform", "translate(" + a[0].toFixed(1) + " " + a[1].toFixed(1) + ")"); }
 function glide(to) { /* the marker runs along the timeline to the scene */
  cancelAnimationFrame(anim); var from = headT, t0 = performance.now(), dur = RM.matches ? 0 : 900;
  if (!dur) { headT = to; place(to); return; }
  (function f(now) { var x = Math.min(1, (now - t0) / dur), e = x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2; headT = from + (to - from) * e; place(headT); if (x < 1) anim = requestAnimationFrame(f); })(t0);
 }

 /* ----- the card ----- */
 function logHTML() {
  return said.map(function (s) {
   if (!s.q) return '<li class="none"><time>' + esc(s.at || "") + "</time><div><small>Nothing said · " + esc(s.scene || "") + "</small></div></li>";
   return "<li><time>" + esc(s.at || "") + "</time><div><q>" + esc(s.q) + "</q>" + (s.scene ? "<small>" + esc(s.scene) + "</small>" : "") + "</div></li>";
  }).reverse().join("");
 }
 function draw(sw) {
  var q = cur(), done = step > Q.length, n = Q.length, dots = "";
  for (var i = 0; i <= n; i++) dots += '<i class="' + (i < step ? "on" : i === step ? "cur" : "") + '"></i>';
  var head = done ? '<span class="in-k">Side A · recorded</span><h3 class="in-h">Your words are on the reel.</h3>'
   : q ? '<span class="in-k">' + esc(q.at + " · " + q.scene) + '</span>' + (q.b ? '<p class="in-b">' + esc(q.b) + '</p>' : "") + '<h3 class="in-h">' + esc(q.h) + "</h3>"
   : '<span class="in-k">' + esc(w.t + " · " + WS.dur(w.watched || F.min) + " watched") + '</span><h3 class="in-h">What stayed with you?</h3>';
  host.innerHTML = '<div class="in">' + (done ? "" : '<div class="in-dots" role="img" aria-label="Question ' + (step + 1) + " of " + (n + 1) + '">' + dots + "</div>") +
   '<div class="in-q' + (sw ? " sw" : "") + '" aria-live="polite">' + head + "</div>" +
   (done ? '<div class="in-end"><button type="button" class="sc-btn in-go">Retrospect</button></div>'
    : '<div class="in-bar"><button type="button" class="in-mic" aria-label="Speak" aria-pressed="false">' + MIC + '</button><input type="text" autocomplete="off" maxlength="160" placeholder="Say it, or type" aria-label="Your answer"><button type="button" class="in-send" aria-label="Send" disabled>' + SEND + "</button></div>" +
     '<div class="in-row"><span class="in-hint" role="status"></span>' + (q ? '<button type="button" class="in-skip">Skip</button>' : "<span></span>") + "</div>") +
   (said.length ? '<ol class="in-log" aria-label="What you said">' + logHTML() + "</ol>" : "") + "</div>";
  var inp = host.querySelector("input"), send = host.querySelector(".in-send"), mic = host.querySelector(".in-mic"), skip = host.querySelector(".in-skip"), goB = host.querySelector(".in-go");
  if (inp) {
   inp.oninput = function () { send.disabled = !inp.value.trim(); WVS.words(inp.value); };
   inp.onkeydown = function (e) { if (e.key === "Enter" && inp.value.trim()) answer(inp.value.trim()); };
   send.onclick = function () { if (inp.value.trim()) answer(inp.value.trim()); };
   mic.onclick = function () { listening ? stopMic() : startMic(inp, mic, send); };
   /* no speech recognition here (some in-app browsers): the mic is not offered, typing stays */
   if (!(root.SpeechRecognition || root.webkitSpeechRecognition)) { mic.style.display = "none"; inp.placeholder = "Type your answer"; inp.style.paddingLeft = "20px"; }
  }
  if (skip) skip.onclick = function () { answer(""); };
  if (goB) goB.onclick = function () { if (o.done) o.done(); };
 }
 function hint(t) { var h = host.querySelector(".in-hint"); if (h) h.textContent = t || ""; }
 function answer(text) {
  stopMic();
  var q = cur();
  if (q) said.push({ t: text ? q.t : null, m: q.m, at: q.at, scene: q.scene, q: text });
  else {
   /* the first answer: if it is about a scene Scenapse was going to ask about, it is pinned there and that question is dropped */
   var low = text.toLowerCase(), hit = null;
   c.scenes.forEach(function (sc) { if (!hit && inSeen(w, sc[0] / F.min) && (low.indexOf(sc[2]) >= 0 || low.indexOf(sc[1].toLowerCase().replace(/^the /, "")) >= 0)) hit = { t: sc[0] / F.min, m: sc[0], at: WS.clock(sc[0]), scene: sc[1] }; });
   if (hit) { said.push({ t: hit.t, m: hit.m, at: hit.at, scene: hit.scene, q: text }); Q = Q.filter(function (p) { return p.m !== hit.m; }); }
   else said.push({ t: null, m: -1, at: "", scene: "In your words", q: text });
  }
  step++;
  var done = step > Q.length;
  w = WS.patch(w.id, { said: said, step: step, need: done ? null : "introspect" }) || w;
  draw(true); reel(); WVS.sent(text);
  var inp = host.querySelector("input"); if (inp) try { inp.focus({ preventScroll: true }); } catch (e) {}
  reveal();
 }
 /* the question and its answer box stay in view under the cassette */
 function reveal() {
  var row = host.querySelector(".in-row") || host.querySelector(".in-end"); if (!row) return;
  var b = row.getBoundingClientRect(), over = b.bottom + 18 - innerHeight;
  if (over > 0) scrollBy({ top: over, behavior: RM.matches ? "auto" : "smooth" });
 }
 /* ----- the mic: the browser's own speech recognition, when it has one ----- */
 function startMic(inp, mic, send) {
  var SR = root.SpeechRecognition || root.webkitSpeechRecognition;
  if (!SR) { hint("No mic in this browser. Type instead."); return; }
  try {
   rec = new SR(); rec.lang = document.documentElement.lang || navigator.language || "en-US"; rec.interimResults = true; rec.continuous = false;
   rec.onresult = function (e) { var t = ""; for (var i = 0; i < e.results.length; i++) t += e.results[i][0].transcript; inp.value = t; send.disabled = !t.trim(); WVS.words(t, true); };
   rec.onerror = function (e) { hint(e.error === "not-allowed" || e.error === "service-not-allowed" ? "The mic is blocked here. Type instead." : e.error === "no-speech" ? "Nothing heard. Try again, or type." : "The mic did not work. Type instead."); };
   rec.onend = function () { listening = false; mic.classList.remove("live"); mic.setAttribute("aria-pressed", "false"); if (host.querySelector(".in-hint") && host.querySelector(".in-hint").textContent === "Listening") hint(""); };
   rec.start(); listening = true; mic.classList.add("live"); mic.setAttribute("aria-pressed", "true"); hint("Listening");
  } catch (e) { hint("The mic did not work. Type instead."); }
 }
 function stopMic() { if (rec && listening) try { rec.stop(); } catch (e) {} listening = false; }

 draw(false);
 var q0 = cur(); headT = q0 ? q0.t : 0;
 return {
  chapter: function (k) { var a = k === "i"; if (a === active && svg) return; active = a; if (a) { reel(); var q = cur(); if (q) { headT = Math.max(0, q.t - .12); place(headT); glide(q.t); } if (step <= Q.length) setTimeout(reveal, 900); } else { stopMic(); if (mk && mk.parentNode) mk.parentNode.removeChild(mk); svg = o.redraw({ focus: k === "w" ? "u" : "both", lit: null, quotes: said.filter(function (s) { return s.t != null && s.q; }).map(function (s) { return { t: s.t, q: s.q }; }) }); } },
  pending: function () { return step <= Q.length; }
 };
}
/* a recorded, introspected Watch as the Reelview engine reads it (window.SCREEL_DATA): the same body data,
   the Beats the questions were about, the viewer's own words, and one View a scene */
function hms(m) { var x = Math.max(0, Math.round(m * 60)), h = Math.floor(x / 3600), mi = Math.floor(x % 3600 / 60), se = x % 60; return h + ":" + ("0" + mi).slice(-2) + ":" + ("0" + se).slice(-2); }
function reelData(id) {
 var w = WS.get(id), c = WS.cat(id), F = w && RMi.film(id); if (!w || !c || !F || !F.B || w.need) return null;
 var mv = F.B.mv.slice(), pu = F.B.pu.slice(), j, said = w.said || [];
 for (j = 0; j < mv.length; j++) { if (!inSeen(w, j / F.min)) { mv[j] = 0; pu[j] = -1; } if (w.worn === false) pu[j] = -1; }
 var PQ = prompts(w), turn = {}, beats = [], used = {};
 function pick(L, k) { var i = turn[k] = (turn[k] || 0) + 1; return L[(i - 1) % L.length]; }
 /* a Beat is one moment: what the body did at its mark, placed by the scene it falls in. A Beat that carries the viewer's quote gets the short form (it is drawn on the quote's path). */
 var EV = { jolt: ["A flinch", "A quick recoil", "One sharp jolt"], pulse: ["Your heart picks up", "A quicker heartbeat", "Your heartbeat quickens"], move: ["You fidget", "You readjust", "Some wriggling"] },
  AT = ["going into %s", "at the start of %s", "early in %s", "just into %s"],
  BRIEF = { jolt: ["A flinch.", "A quick recoil.", "One sharp jolt."], pulse: ["Your heart picks up.", "A quicker heartbeat.", "Your heartbeat quickens."], move: ["You fidget.", "You readjust.", "Some wriggling."], still: ["Barely a twitch.", "Hardly a fidget.", "You sit tight."], even: ["An even stretch.", "Nothing sharp here.", "A smooth line."] },
  TAG = { jolt: "jolt", pulse: "pulse up", move: "busy", still: "still", even: "even" };
 function beatView(q, brief) {
  if (q.type === "still") return brief ? "Nothing pulled you away." : q.scene === "The opening minutes" ? "Nothing pulled you away, right from the start." : (q.late ? "Late in " : "In ") + q.ref + ", nothing pulled you away.";   /* the count lives in the tag, never in the line */
  if (brief) return pick(BRIEF[q.type], "b" + q.type);
  var ev = pick(EV[q.type], "e" + q.type), at = pick(AT, "at").replace("%s", q.ref);
  return (turn.lead = (turn.lead || 0) + 1) % 2 ? ev + " " + at + "." : at.charAt(0).toUpperCase() + at.slice(1) + ", " + ev.charAt(0).toLowerCase() + ev.slice(1) + ".";
 }
 function kindAt(m) {
  var v = 0, p = 0, k; for (k = -2; k <= 2; k++) { v = Math.max(v, mv[Math.round(m + k)] || 0); p = Math.max(p, pu[Math.round(m + k)] || 0); }
  return v > .78 ? "jolt" : w.worn !== false && p > .6 && p >= v ? "pulse" : v > .2 ? "move" : v < .07 ? "still" : "even";
 }
 PQ.forEach(function (q) {
  var a = said.filter(function (x) { return x.m === q.m && x.q; })[0]; used[q.m] = 1;
  beats.push({ m: q.type === "still" ? q.m + q.n / 2 : q.m, why: q.type === "still" ? "still · " + q.n + " min" : TAG[q.type], q: a ? esc(a.q) : undefined, guess: a ? undefined : "Left unsaid", v: esc(beatView(q, !!a)), k: "Scene view" });
 });
 said.forEach(function (x) { if (x.q && x.t != null && x.m >= 0 && !used[x.m]) { used[x.m] = 1; var kk = kindAt(x.m); beats.push({ m: x.m, why: TAG[kk], q: esc(x.q), v: esc(pick(BRIEF[kk], "b" + kk)), k: "Scene view" }); } });
 beats.sort(function (a, b) { return a.m - b.m; });
 for (j = 1; j < beats.length; j++) if (beats[j].m - beats[j - 1].m < 4) beats[j].m = beats[j - 1].m + 4;
 beats = beats.filter(function (b) { return b.m < F.min - 2; }).map(function (b) { b.t = hms(b.m); return b; });
 /* What each scene is, film-side: a stand-in for the Film Reader's scene map, which writes these from the film's own subtitles in the real product. The words carry the film; the Reel and the rows carry the body. */
 var FILMTXT = {
  "Obsession": { open: "Bear can\u2019t work up the nerve to ask Nikki out.", wish: "He makes his wish on the One Wish Willow.", night: "Suddenly Nikki can\u2019t stop thinking about him.", dinner: "Her world shrinks to one person.", hall: "Bear goes looking for a way to undo it.", end: "The wish turns on Bear." },
  "Sinners": { open: "Sammie comes back to his father\u2019s church with a broken guitar.", home: "Smoke and Stack come home to Clarksdale with Chicago money.", mill: "They buy a sawmill from Hogwood to turn into a juke joint.", juke: "The juke joint opens its doors at sunset.", song: "Sammie plays, and spirits from the past and future join the party.", door: "Remmick asks to be let in, and Smoke says no.", dawn: "At sunrise the vampires burn, and Hogwood\u2019s men arrive." },
  "Mad Max: Fury Road": { open: "Max is captured and hauled to the Citadel.", escape: "Furiosa turns the War Rig off its route.", storm: "She drives into a sandstorm to shake off the pursuit.", canyon: "Bikers hold the canyon the Rig has to cross.", back: "Max talks them into heading back the way they came.", chase: "Joe\u2019s whole army catches them on the road home." },
  "Knives Out": { open: "Harlan Thrombey is found dead the morning after his birthday.", interview: "The family gives statements to the police, one by one.", marta: "That night again, told from Marta\u2019s side.", will: "The lawyer reads Harlan\u2019s will to the family.", chase: "Marta and Ransom flee the police in her car.", doughnut: "Blanc lays out his doughnut theory of the case." },
  "Across the Spider-Verse": { open: "Gwen narrates, from her own Earth.", gwen: "She drums with her band, the Mary Janes.", spot: "Miles runs into the Spot robbing an ATM.", mumbattan: "He lands in Mumbattan and meets Pavitr.", canon: "Miguel explains canon events.", chase: "The whole Spider-Society chases Miles." }
 }, FT = FILMTXT[c.t] || {};
 var list = [[0, "The opening", "open"]].concat(c.scenes.filter(function (x) { return x[0] > 3; }));
 var rowsS = list.map(function (x, i) {
  var m0 = x[0], m1 = i < list.length - 1 ? list[i + 1][0] : F.min, sum = 0, n = 0, pk = 0, k;
  for (k = m0; k < m1; k++) { sum += mv[k] || 0; n++; pk = Math.max(pk, pu[k] || 0); }
  return { m0: m0, name: x[1], sk: x[2], avg: n ? sum / n : 0, pk: pk, seen: inSeen(w, (m0 + 1) / F.min),
   st: PQ.filter(function (q) { return q.type !== "still" && q.m === m0; })[0], sr: PQ.filter(function (q) { return q.type === "still" && q.m >= m0 && q.m < m1; })[0] };
 });
 var seenR = rowsS.filter(function (r) { return r.seen; }), byPk = seenR.slice().sort(function (a, b) { return b.pk - a.pk; }), byAvg = seenR.slice().sort(function (a, b) { return b.avg - a.avg; });
 /* the row is the scene's body data in the Reel's notation, and it agrees with the Beat at the scene's start and any still stretch inside it */
 var FIRST = { jolt: "jolt", pulse: "pulse up", move: "busy at first" }, LEVEL = { still: "still", move: "busy", pulse: "pulse up", even: "even" };
 var scenes = rowsS.map(function (r) {
  if (!r.seen) return { t: hms(r.m0), n: esc(r.name), v: "Not watched.", r: "nothing recorded" };
  var kind = r.avg < .07 ? "still" : (r.avg > .2 && byAvg.indexOf(r) < 2) ? "move" : (w.worn !== false && r.pk > .6 && byPk.indexOf(r) < 2) ? "pulse" : "even";
  var s = r.st ? r.st.type : "", rr;
  if (r.sr) rr = (s ? FIRST[s] + " · then " : "") + "still · " + r.sr.n + " min";
  else if (!s) rr = LEVEL[kind];
  else if (s === "move" && kind === "move") rr = "busy";
  else if (kind === "even" || s === kind) rr = FIRST[s] + (kind === "even" ? " · then even" : "");
  else rr = FIRST[s] + " · then " + LEVEL[kind];
  return { t: hms(r.m0), n: esc(r.name), v: esc(FT[r.sk] || ""), r: rr };
 });
 var bill = '<p class="bb"><span>Scenapse</span> <i>presents</i> <span>your Watch</span> <i>of</i> <span>&ldquo;' + esc(w.t) + '&rdquo;</span></p>' +
  '<p class="bb"><i>movement<br>by</i> <span>your phone</span> ' + (w.worn !== false ? '<i>pulse<br>by</i> <span>your smartwatch</span> ' : "") + '<i>words<br>by</i> <span>you</span> <i>views<br>by</i> <span>Scenapse</span></p>' +
  '<p class="bb"><span>' + scenes.length + '</span> <i>scenes</i> <span>' + beats.length + '</span> <i>beats</i> <span>3</span> <i>arcs</i> <i>running<br>time</i> <span>' + esc(WS.dur(F.min)) + '</span></p>' +
  '<p class="bdate">Now playing in your Room</p><p class="fine">A sample Watch. The scene names and timings are placeholders.</p>';
 /* the headline names only what the rows below agree with: a flat scene whose row is still or even, a busy scene whose row says busy */
 var rowOf = function (r) { return scenes[rowsS.indexOf(r)].r; };
 var flat = seenR.filter(function (r) { return /^(still|even)/.test(rowOf(r)); }).sort(function (a, b) { return a.avg - b.avg; })[0],
  busy = byAvg[0] && /busy/.test(rowOf(byAvg[0])) ? byAvg[0] : null, spread = byAvg.length > 1 && byAvg[0].avg - byAvg[byAvg.length - 1].avg >= .04;
 var head = !spread ? "An even Reel from start to finish." : flat && busy && flat !== busy ? "Flattest in " + sref(c, flat.name, flat.sk) + ", busiest in " + sref(c, busy.name, busy.sk) + "." : busy ? "Busiest in " + sref(c, busy.name, busy.sk) + "." : flat ? "Flattest in " + sref(c, flat.name, flat.sk) + "." : "An even Reel from start to finish.";
 return { id: id, head: head, title: esc(w.t), min: F.min, arcs: [list[2] ? list[2][0] : Math.round(F.min * .3), list[4] ? list[4][0] : Math.round(F.min * .7)], mv: mv, pu: pu, beats: beats, scenes: scenes, bill: bill, counts: scenes.length + " scenes · " + beats.length + " beats · 3 arcs · " + WS.dur(F.min) };
}
root.ScenapseIntro = { waves: waves, mount: mount, prompts: prompts, reelData: reelData };
})(window);
