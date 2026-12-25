/* Scenapse live AI: the agents' lines in V3's AI places, for a signed-in viewer (shared/live.js is on).
   Contract: backend/AI.md. Three rules it keeps:
     - a slot the server leaves empty stays empty (never sample text: it would read as the viewer's own);
     - a withheld line is never shown, the place stays empty;
     - every waiting status has a plain state.
   Sample mode (no token) never reaches this file's work: it returns at once.
   Cassette: GET /api/watches/{id}/reelview -> window.SCREEL_DATA for the Reelview engine (through ScenapseIntro.reelData),
             Overdub -> POST /api/watches/{id}/overdub. Introspect: POST introspect/next, /answer, /end.
   Cache: localStorage "scenapse-ai:<server>", so the cassette draws its last REelVIEW at once and corrects itself after. */
(function (W) {
"use strict";
var L = W.ScenapseLive, D = document;
if (!L || !L.server) return; /* sample mode: live.js is off */
var KEY = "scenapse-ai:" + (L.server ? L.server() : ""), C = {};
try { C = JSON.parse(W.localStorage.getItem(KEY) || "{}") || {}; } catch (e) { C = {}; }
if (!C.rv) C.rv = {};
function keep() { try { W.localStorage.setItem(KEY, JSON.stringify(C)); } catch (e) {} }
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
function tag(l) { return l && l.stat != null && l.stat !== "" ? String(l.stat) + (l.unit ? " " + l.unit : "") : ""; }
function widOf(id) { var m = /^lw(\d+)$/.exec(String(id || "")); return m ? +m[1] : null; }
function pageFilm() { var m = location.hash.slice(1).toLowerCase().match(/^([a-z0-9]+)/); return m ? m[1] : ""; }
function dur(min) { var h = Math.floor(min / 60), m = Math.round(min % 60); return h ? h + " h " + m + " min" : m + " min"; }

/* ---------- the REelVIEW as the Reelview engine reads it ---------- */
function reelData(id) {
 var wid = widOf(id), e = wid && C.rv[wid], pb = e && e.pb, RMi = W.ReelMini, F = RMi && RMi.film ? RMi.film(id) : null, r = L.rec ? L.rec(id) : null;
 if (!pb || !F || !F.B) return null;
 var min = F.min, title = (pb.film && pb.film.title) || (r && r.t) || "";
 var sceneOf = {}; (pb.scenes || []).forEach(function (s) { sceneOf[s.id] = s; });
 var beats = (pb.beats || []).filter(function (b) { return b.at_s < min * 60 - 20; }).map(function (b) {
  return { t: b.t, why: esc(tag(b)), q: b.kind === "quoted" && b.words ? esc(b.words) : undefined, guess: b.kind === "quoted" ? undefined : "Left unsaid", v: esc(b.line || ""), k: "Scene view", oid: b.overdub ? b.id : null, sid: b.scene_id };
 });
 var scenes = (pb.scenes || []).map(function (s) {
  var rd = s.reading, ub = (pb.beats || []).filter(function (b) { return b.scene_id === s.id && b.overdub; })[0];
  var said = (pb.spoken || []).filter(function (x) { return x.scene_id === s.id && x.words; }).map(function (x) { return x.words; });
  var bl = (pb.beats || []).filter(function (b) { return b.scene_id === s.id && b.line; })[0], ln = rd || bl || null;
  var quoted = (pb.beats || []).filter(function (b) { return b.scene_id === s.id && b.words; }).map(function (b) { return b.words; });
  return { t: s.t, n: esc(s.label || ""), v: esc(s.film_side || ""), r: ln ? esc(ln.line || "") + (tag(ln) ? " · " + esc(tag(ln)) : "") : "", oid: rd && rd.overdub ? rd.id : ub ? ub.id : null,
   od: said.filter(function (x) { return quoted.indexOf(x) < 0; }), sid: s.id };
 });
 if (!scenes.length) return null;
 var n = scenes.length, cut = function (f) { var s = (pb.scenes || [])[Math.max(1, Math.min(n - 1, Math.round(n * f)))]; return s ? s.t0_s / 60 : min * f; };
 /* the film's own arcs when the scene map names them (n is the film's number: never renumbered, one arc is never cut further); otherwise the cut at 30% and 70% */
 var pt = function (t) { var a = String(t).split(":").map(Number); return a.length === 3 ? a[0] * 3600 + a[1] * 60 + a[2] : a[0] * 60 + (a[1] || 0); };
 var arcs = [cut(.3), cut(.7)], arcAt = null;
 if (pb.arcs && pb.arcs.length) {
  arcAt = {};
  var starts = pb.arcs.map(function (a) { var s = sceneOf[(a.scene_ids || [])[0]], ts = s ? pt(s.t) : Math.round(a.t0_s || 0); arcAt[ts] = a.n; return ts; });
  arcs = starts.slice(1).map(function (x) { return x / 60; });
 }
 var notes = (pb.notes || []).map(esc).join(" · ");
 var bill = '<p class="bb"><span>Scenapse</span> <i>presents</i> <span>your Watch</span> <i>of</i> <span>&ldquo;' + esc(title) + '&rdquo;</span></p>' +
  '<p class="bb"><i>movement<br>by</i> <span>your phone</span> ' + (r && r.worn !== false ? '<i>pulse<br>by</i> <span>your smartwatch</span> ' : "") + '<i>words<br>by</i> <span>you</span> <i>views<br>by</i> <span>Scenapse</span></p>' +
  '<p class="bb"><span>' + n + '</span> <i>scenes</i> <span>' + beats.length + '</span> <i>beats</i> <i>running<br>time</i> <span>' + esc(dur(min)) + '</span></p>' +
  '<p class="bdate">Now playing in your Room</p>' + (notes ? '<p class="fine">' + notes + "</p>" : "");
 return { id: id, live: true, wid: wid, version: pb.version, head: pb.head && pb.head.line ? esc(pb.head.line) : "", title: esc(title), min: min, arcs: arcs, arcAt: arcAt,
  mv: F.B.mv.slice(), pu: F.B.pu.slice(), beats: beats, scenes: scenes, bill: bill, counts: n + " scenes · " + beats.length + " beats · " + dur(min) + (notes ? " · " + notes : ""),
  loose: (pb.spoken || []).filter(function (x) { return x.at_s != null && x.words; }).map(function (x) { return { ts: x.at_s, words: x.words }; }),   /* words laid on a stretch the scene map does not cover */
  /* a scene with a line has it written again; any other scene, or a stretch outside the map, keeps the words as they are */
  overdub: function (sc, words) { return sc && sc.oid ? overdub(wid, sc.oid, words) : keep(wid, sc, words); } };
}

/* ---------- the server's REelVIEW: fetch, keep, and show the waiting states ---------- */
var WAIT = { reading_film: "Reading the film", queued: "Writing your REelVIEW", running: "Writing your REelVIEW", updating: "Writing your REelVIEW" };
var CANNOT = "Scenapse cannot write right now. Your Watch is safe.";
var REELS = '<svg class="lai-reels" viewBox="0 0 96 40" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M20 36h56" opacity=".45"/><g class="lai-rl"><circle cx="20" cy="20" r="15"/><circle cx="20" cy="20" r="3.5"/><path d="M20 9v5M10.5 25.5l4.3-2.5M29.5 25.5l-4.3-2.5"/></g><g class="lai-rl r"><circle cx="76" cy="20" r="15"/><circle cx="76" cy="20" r="3.5"/><path d="M76 9v5M66.5 25.5l4.3-2.5M85.5 25.5l-4.3-2.5"/></g></svg>';
var PLAIN = { no_scenes: "No scene map for this film yet", no_body: "Nothing was recorded", no_recorded_scenes: "Nothing was recorded" };
var pollT = 0, last = null;
function stateHTML(v) {
 var s = v.status;
 if (s === "waiting_phone") return '<div class="lai-build" role="status">' + REELS + '<p class="rv-need big">Waiting for your phone</p><p class="lai-small">Your REelVIEW is built as soon as the recording arrives. It will be on your Rack when it is ready.</p></div>';
 if (v.later && (s === "off" || s === "none" || s === "no_scenes" || s === "failed")) return '<div class="lai-build" role="status">' + REELS + '<p class="rv-need big">Your <span class="rv-tag" aria-label="REelVIEW">RE<i>el</i>VIEW</span> is being built</p><p class="lai-small">' + (s === "off" ? CANNOT + " " : "") + 'It will be on your Rack when it is ready.</p></div>';
 if (WAIT[s]) return '<div class="lai-build" role="status">' + REELS + '<p class="rv-need big">Your <span class="rv-tag" aria-label="REelVIEW">RE<i>el</i>VIEW</span> is being built</p><p class="lai-stage lai-wait">' + WAIT[s] + '<i></i><i></i><i></i></p><p class="lai-small">This takes a few minutes. It will be on your Rack when it is ready.</p></div>';
 if (PLAIN[s]) return '<p class="rv-need big">' + PLAIN[s] + "</p>";
 if (s === "failed") return '<p class="rv-need big">' + (v.error === "no_credit" || v.error === "provider" ? CANNOT : "The REelVIEW could not be written.") + '</p><p><button type="button" class="sc-btn lai-again">Try again</button></p>';
 if (s === "none") return '<p class="rv-need big">' + esc(v.error || "No REelVIEW yet.") + '</p><p><button type="button" class="sc-btn lai-again">Write my REelVIEW</button></p>';
 if (s === "off") return '<p class="rv-need big">' + CANNOT + "</p>";
 if (s === "recording") return "";
 return null; /* waiting_introspect keeps the page's own "Complete Introspect" line */
}
function paint(v) {
 var box = D.querySelector("#sec-r .rv-none, .rv-none"); if (!box) return;
 var h = stateHTML(v); if (h === null || box.__lai === h) return;
 box.__lai = h; box.innerHTML = h;
 var b = box.querySelector(".lai-again");
 if (b) b.onclick = function () { b.disabled = true; L.api("/api/watches/" + v.watch_id + "/reelview", { method: "POST" }).then(function () { check(v.watch_id); }, function (e) { box.__lai = ""; box.innerHTML = '<p class="rv-need big">' + esc(e.message) + "</p>"; }); };
}
/* once per cassette, under its REelVIEW: who wrote it */
function aiLine(wid) {
 if (!(W.SCREEL_DATA && W.SCREEL_DATA.live && W.SCREEL_DATA.wid === wid)) return;
 var sec = D.getElementById("sec-r"), c = sec && sec.querySelector(".cred"); if (!c || sec.querySelector(".lai-by")) return;
 var p = D.createElement("p"); p.className = "lai-by"; p.textContent = "Written by AI from your Watch. It can be wrong.";
 p.style.cssText = "margin:8px 0 0;font:400 13.5px/1.45 var(--body);color:var(--mut)";
 c.parentNode.insertBefore(p, c.nextSibling);
}
function busyTyping() { var a = D.activeElement; return !!a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA") && !!a.value; }
function check(wid) {
 clearTimeout(pollT);
 return L.api("/api/watches/" + wid + "/reelview").then(function (v) {
  last = v;
  var e = C.rv[wid], had = e && e.pb ? e.pb.version : null, pb = v.playback;
  if (pb) { C.rv[wid] = { v: pb.version, st: v.status, pb: pb }; keep(); }
  else if (e && (v.status === "no_scenes" || v.status === "none")) { delete C.rv[wid]; keep(); }
  var shown = W.SCREEL_DATA && W.SCREEL_DATA.live && W.SCREEL_DATA.wid === wid ? W.SCREEL_DATA.version : null;
  if (pb && shown !== pb.version && pageFilm() === "lw" + wid) {
   var k = "scenapse-ai-rl", mark = wid + ":" + pb.version, seen = "";
   try { seen = W.sessionStorage.getItem(k) || ""; } catch (x) {}
   if (seen !== mark && !busyTyping()) { try { W.sessionStorage.setItem(k, mark); } catch (x) {} location.reload(); return v; }
  }
  if (!pb) paint(v);
  aiLine(wid);
  var s = v.status, wait = WAIT[s] ? 4000 : s === "waiting_introspect" ? 9000 : s === "waiting_phone" ? 15000 : v.later && !pb ? 30000 : s === "partial" && v.retry_at_ms ? Math.max(5000, Math.min(600000, v.retry_at_ms - Date.now() + 4000)) : 0;
  var ow = odWatch(wid, v); if (ow) wait = wait ? Math.min(wait, ow) : ow;
  if (wait && !D.hidden) pollT = setTimeout(function () { check(wid); }, wait);
  return v;
 }, function () { pollT = setTimeout(function () { check(wid); }, 15000); });
}
function keep(wid, sc, words) {
 if (!wid || !sc || !words || (!sc.sid && sc.ts == null)) return Promise.resolve(null);
 return L.api("/api/watches/" + wid + "/overdub", { json: sc.sid ? { scene_id: sc.sid, words: words } : { at_s: Math.round(sc.ts), words: words } }).then(function () { return { ok: true }; }, function () { return null; });
}
var od = null;
function overdub(wid, lineId, words) {
 if (!wid || !lineId || !words) return Promise.resolve(null);
 return new Promise(function (done) {
  var e = C.rv[wid];
  L.api("/api/watches/" + wid + "/overdub", { json: { line_id: lineId, words: words } }).then(function () {
   od = { wid: wid, v0: e && e.pb ? e.pb.version : null, t0: Date.now(), done: done };
   setTimeout(function () { check(wid); }, 2500);
  }, function () { done(null); });
 });
}
/* an Overdub is waiting: a new version reloads the page; no new version once the writing has stopped means it did not land */
function odWatch(wid, v) {
 if (!od || od.wid !== wid) return 0;
 var age = Date.now() - od.t0, ver = v.playback ? v.playback.version : null;
 if (ver !== od.v0) { od = null; return 0; }
 if ((v.status === "failed" || (!WAIT[v.status] && age > 9000)) || age > 240000) { var d = od.done; od = null; d(null); return 0; }
 return 3000;
}

/* ---------- the Introspect: the server's questions, one at a time ---------- */
var MIC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5"/></svg>';
var SEND = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
var CSS = ".lai-wait i{display:inline-block;width:5px;height:5px;margin-left:5px;border-radius:50%;background:currentColor;opacity:.25;animation:laid 1.2s ease-in-out infinite}.lai-wait i:nth-child(2){animation-delay:.2s}.lai-wait i:nth-child(3){animation-delay:.4s}@keyframes laid{0%,100%{opacity:.25}40%{opacity:1}}@media (prefers-reduced-motion:reduce){.lai-wait i{animation:none;opacity:.6}}.lai-note{margin:0;font:400 15px/1.45 var(--body);color:var(--mut);text-align:center}"
 + ".lai-build{display:grid;justify-items:center;gap:8px}.lai-build .rv-need{margin:8px 0 0}.lai-reels{width:96px;height:40px;color:var(--mut)}.lai-rl{transform-box:fill-box;transform-origin:center;animation:lairl 3.2s linear infinite}.lai-rl.r{animation-duration:2.4s}@keyframes lairl{to{transform:rotate(360deg)}}"
 + ".lai-stage,.lai-small{margin:0;font:400 15px/1.45 var(--body);color:var(--mut);text-align:center}.lai-small{font-size:14px;max-width:34ch}"
 + ".lai-typing{display:inline-flex;align-items:center;gap:6px;margin:0;padding:16px 20px;border-radius:24px;background:color-mix(in srgb,currentColor 8%,transparent)}.lai-typing i{margin-left:0;width:8px;height:8px}"
 + ".lai-fin{margin-top:8px;background:none;border:0;padding:8px 12px;font:500 15px/1.3 var(--body);color:var(--mut);text-decoration:underline;text-underline-offset:3px;cursor:pointer}"
 + "@media (prefers-reduced-motion:reduce){.lai-rl{animation:none}}";
var TYPING = '<p class="lai-typing lai-wait" role="status" aria-label="The next question is on its way"><i></i><i></i><i></i></p>';
function css() { if (D.getElementById("lai-css")) return; var st = D.createElement("style"); st.id = "lai-css"; st.textContent = CSS; D.head.appendChild(st); }
function introspect(o, wid, M, I) {
 var host = o.host, S = null, sending = false, rec = null, listening = false, pt = 0, err = "", slow = false, slowT = 0;
 css();
 /* the Introspect's own styles live inside its mount: draw it once off the page so they are there */
 try { if (!D.getElementById("in-css")) M.call(I, { host: D.createElement("div"), id: o.id, redraw: function () { return null; }, done: function () {} }); } catch (e) {}
 /* the waves on the Spoken reel, the same as on a sample Watch (shared/introspect.js) */
 var svgN = null, act = false, WVS = I.waves ? I.waves({ svg: function () { return svgN && svgN.isConnected ? svgN : (svgN = o.redraw ? o.redraw({}) : null); }, refresh: o.refresh, on: function () { return act; } }) : { words: function () {}, sent: function () {} };
 var base = "/api/watches/" + wid + "/introspect";
 function over() { return !!S && (S.done || S.status === "done" || S.status === "skipped"); }
 function log() {
  var t = (S && S.turns || []).filter(function (x) { return x.answered; });
  if (!t.length) return "";
  return '<ol class="in-log" aria-label="What you said">' + t.map(function (x) {
   return x.answer ? "<li><time></time><div><q>" + esc(x.answer) + "</q>" + (x.about ? "<small>" + esc(x.about) + "</small>" : "") + "</div></li>" : '<li class="none"><time></time><div><small>Nothing said' + (x.about ? " · " + esc(x.about) : "") + "</small></div></li>";
  }).reverse().join("") + "</ol>";
 }
 function draw(sw) {
  var t = S && S.turn, n = S ? S.of_at_most || 5 : 5, at = t ? t.n : S ? (S.turns || []).length + 1 : 1, dots = "", i;
  for (i = 1; i <= n; i++) dots += '<i class="' + (i < at ? "on" : i === at ? "cur" : "") + '"></i>';
  var h;
  if (err) h = '<div class="in-q"><p class="lai-note" role="alert">' + esc(err) + "</p></div>";
  else if (!S) h = '<div class="in-q">' + TYPING + "</div>";
  else if (S.status === "off" || S.ai === "off") h = '<div class="in-q"><p class="lai-note">The Introspect is not available right now.</p></div>';
  else if (over()) h = '<div class="in-q"><span class="in-k">Side A · ' + (S.status === "skipped" ? "skipped" : "recorded") + '</span><h3 class="in-h">' + (S.status === "skipped" ? "No words on this one." : "Your words are on the reel.") + '</h3></div><div class="in-end"><button type="button" class="sc-btn in-go">Retrospect</button></div>';
  else if (!t || t.answered) h = '<div class="in-dots" role="img" aria-label="Question ' + at + '">' + dots + '</div><div class="in-q">' + TYPING + (slow ? '<button type="button" class="lai-fin">Finish the Introspect here</button>' : "") + "</div>";
  else h = '<div class="in-dots" role="img" aria-label="Question ' + t.n + " of at most " + n + '">' + dots + "</div>" +
   '<div class="in-q' + (sw ? " sw" : "") + '" aria-live="polite">' + (t.about ? '<span class="in-k">' + esc(t.about) + "</span>" : "") + '<h3 class="in-h">' + esc(t.question) + "</h3></div>" +
   '<div class="in-bar"><button type="button" class="in-mic" aria-label="Speak" aria-pressed="false">' + MIC + '</button><input type="text" autocomplete="off" maxlength="2000" placeholder="Say it, or type" aria-label="Your answer"><button type="button" class="in-send" aria-label="Send" disabled>' + SEND + "</button></div>" +
   '<div class="in-row"><span class="in-hint" role="status"></span><button type="button" class="in-skip">' + (t.n === 1 ? "Skip the Introspect" : "Skip") + "</button></div>";
  host.innerHTML = '<div class="in">' + h + log() + "</div>";
  var inp = host.querySelector("input"), send = host.querySelector(".in-send"), mic = host.querySelector(".in-mic"), skip = host.querySelector(".in-skip"), goB = host.querySelector(".in-go");
  if (inp) {
   inp.oninput = function () { send.disabled = !inp.value.trim(); WVS.words(inp.value); };
   inp.onkeydown = function (e) { if (e.key === "Enter" && inp.value.trim()) answer(inp.value.trim()); };
   send.onclick = function () { if (inp.value.trim()) answer(inp.value.trim()); };
   mic.onclick = function () { listening ? stopMic() : startMic(inp, mic, send); };
   /* no speech recognition here (some in-app browsers): the mic is not offered, typing stays */
   if (!(W.SpeechRecognition || W.webkitSpeechRecognition)) { mic.style.display = "none"; inp.placeholder = "Type your answer"; inp.style.paddingLeft = "20px"; }
  }
  if (skip) skip.onclick = function () { if (t && t.n === 1) end(true); else answer(""); };
  var fin = host.querySelector(".lai-fin"); if (fin) fin.onclick = function () { fin.disabled = true; end(false); };
  /* a question that is slow to come: after 12 s the viewer can close the Introspect instead of looking at dots */
  var waitingQ = !!S && !err && !over() && S.status !== "off" && S.ai !== "off" && (!t || t.answered);
  if (!waitingQ) { clearTimeout(slowT); slowT = 0; slow = false; }
  else if (!slowT && !slow) slowT = setTimeout(function () { slowT = 0; slow = true; draw(); }, 12000);
  if (goB) goB.onclick = function () { if (o.done) o.done(); };
 }
 function hint(t) { var h = host.querySelector(".in-hint"); if (h) h.textContent = t || ""; }
 function take(s) { S = s; err = ""; draw(true); clearTimeout(pt); if (!over() && S.status !== "off" && (!S.turn || S.turn.answered)) pt = setTimeout(poll, 2500); if (over()) setTimeout(function () { check(wid); }, 1500); }
 function fail(e) { sending = false; if (e && e.status === 409) { err = "The Watch is still running."; draw(); } else if (e && (e.status === 429 || e.status === 503)) { err = e.status === 503 ? CANNOT : e.message; draw(); } else { hint("That did not go through. Try again."); var b = host.querySelector(".in-send"), i = host.querySelector("input"); if (b && i) b.disabled = !i.value.trim(); } }
 function poll() { L.api(base).then(take, function () { pt = setTimeout(poll, 6000); }); }
 function answer(text) {
  if (sending || !S || !S.turn) return; sending = true; stopMic();
  var n = S.turn.n; S.turn.answered = true; S.turn.answer = text; draw(); WVS.sent(text);
  L.api(base + "/answer", { json: { n: n, answer: text, declined: !text } }).then(function (s) { sending = false; take(s); }, function (e) { S.turn.answered = false; draw(); var i = host.querySelector("input"); if (i) { i.value = text; } fail(e); });
 }
 function end(skipped) { if (sending) return; sending = true; L.api(base + "/end", { json: { skipped: !!skipped } }).then(function (s) { sending = false; take(s); }, fail); }
 function startMic(inp, mic, send) {
  var SR = W.SpeechRecognition || W.webkitSpeechRecognition;
  if (!SR) { hint("No mic in this browser. Type instead."); return; }
  try {
   rec = new SR(); rec.lang = document.documentElement.lang || navigator.language || "en-US"; rec.interimResults = true; rec.continuous = false;
   rec.onresult = function (e) { var t = ""; for (var i = 0; i < e.results.length; i++) t += e.results[i][0].transcript; inp.value = t; send.disabled = !t.trim(); WVS.words(t, true); };
   rec.onerror = function (e) { hint(e.error === "not-allowed" || e.error === "service-not-allowed" ? "The mic is blocked here. Type instead." : e.error === "no-speech" ? "Nothing heard. Try again, or type." : "The mic did not work. Type instead."); };
   rec.onend = function () { listening = false; mic.classList.remove("live"); mic.setAttribute("aria-pressed", "false"); var h = host.querySelector(".in-hint"); if (h && h.textContent === "Listening") hint(""); };
   rec.start(); listening = true; mic.classList.add("live"); mic.setAttribute("aria-pressed", "true"); hint("Listening");
  } catch (e) { hint("The mic did not work. Type instead."); }
 }
 function stopMic() { if (rec && listening) try { rec.stop(); } catch (e) {} listening = false; }
 draw();
 L.ready(function () {
  L.api(base).then(function (s) { if (s.status === "not_started") return L.api(base + "/next", { method: "POST" }); return s; }).then(take, function (e) { if (e && e.status === 409) { err = "The Watch is still running."; draw(); } else if (e && e.status === 404) { err = "This Watch is not on the server."; draw(); } else { err = e && e.message ? e.message : "The Introspect could not open."; draw(); } });
 });
 return { chapter: function (k) { act = k === "i"; if (!act) stopMic(); }, pending: function () { return !over(); } };
}

/* ---------- take over the Introspect and the Reelview data for a server Watch ---------- */
function hook() {
 var I = W.ScenapseIntro; if (!I || I.__lai) return;
 var M = I.mount, RD = I.reelData;
 I.reelData = function (id) { return widOf(id) ? reelData(id) : RD.apply(I, arguments); };
 I.mount = function (o) {
  var wid = o && widOf(o.id), r = wid && L.rec ? L.rec(o.id) : null;
  if (!wid || !o.host || (r && r.live && r.live.splice) || /[?&]splice=/.test(location.search)) return M.apply(I, arguments);
  return introspect(o, wid, M, I);
 };
 I.__lai = 1;
}
hook();
var here = widOf(pageFilm());
if (here && /(^|\/)cassette(\.html)?$/.test(location.pathname)) L.ready(function () { css(); check(here); });
D.addEventListener("visibilitychange", function () { if (!D.hidden && here && last && (WAIT[last.status] || last.status === "waiting_introspect" || last.status === "waiting_phone" || last.later)) check(here); });
W.ScenapseLiveAI = { reelData: reelData, check: check, overdub: overdub, tag: tag };
})(window);
