/* Scenapse live Booth: the Booth's three places read the server for a signed-in viewer with a real Rack.
   Contract: backend/AI.md, "Booth".
     Ask:      POST /api/booth/asks {question, scope: "watch" | "rack", watch_id?} (waits up to 30 s), GET /api/booth/asks/{id},
               POST /api/booth/asks/{id}/save {saved}. decline is a real answer; withheld shows the Booth's own plain line.
     Mixtapes: GET /api/booth/mixtapes -> {status, watches, tapes: [{id, title, tracks: [{film, title, a, b, at, scene, did, quote}]}]}
     Call:     GET /api/booth/call?title= -> {status, marks: [{k, a, b, c, basis}], reason}
   Nothing here writes a line: every sentence shown is the server's, or a plain state. A place the server leaves empty stays empty.
   house.html's Booth script asks this file through window.ScenapseLiveBooth when .on is true; sample mode never gets here.
   Cache: localStorage "scenapse-booth:<server>" (Mixtapes and calls), so the Booth draws the last known ones at once. */
(function (W) {
"use strict";
var L = W.ScenapseLive, D = document;
if (!L || !L.server) return;
function recs() { try { return (L.list ? L.list() : []).filter(function (w) { return /^lw\d+$/.test(w.id); }); } catch (e) { return []; } }
if (!recs().length) return;   /* no real Watch yet: the Booth is the sample */
var KEY = "scenapse-booth:" + L.server(), C = {};
try { C = JSON.parse(W.localStorage.getItem(KEY) || "{}") || {}; } catch (e) { C = {}; }
if (!C.call) C.call = {};
function keep() { try { W.localStorage.setItem(KEY, JSON.stringify(C)); } catch (e) {} }
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
function has(v) { return v != null && String(v).trim() !== ""; }
function norm(t) { return String(t || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }
function clock(v) { if (typeof v !== "number" || !isFinite(v)) return has(v) ? String(v) : ""; var s = Math.round(v), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h + ":" + ("0" + m).slice(-2) + ":" + ("0" + s % 60).slice(-2); }

/* ---------- the viewer's films ---------- */
function film(id) { var r = /^lw\d+$/.test(String(id)) && L.rec ? L.rec(String(id)) : null; return r ? { id: r.id, title: esc(r.t), t: String(r.t || ""), min: r.min } : (STAND[id] || null); }
function byTitle(t) {
 var n = norm(t), a = recs(), i; if (!n) return null;
 for (i = 0; i < a.length; i++) if (norm(a[i].t) === n) return a[i].id;
 for (i = 0; i < a.length; i++) { var m = norm(a[i].t); if (m && (m.indexOf(n) >= 0 || n.indexOf(m) >= 0)) return a[i].id; }
 return null;
}
/* a track whose film is not on this device's Rack list still plays: a plain Reel of the right length stands in for it */
var STAND = {};
function stand(title, min) {
 var id = "lt" + norm(title).replace(/ /g, ""); if (STAND[id]) { if (min > STAND[id].min) STAND[id].min = min; return id; }
 STAND[id] = { id: id, title: esc(title), t: String(title || ""), min: Math.max(1, Math.round(min)) };
 var RMi = W.ReelMini, n = STAND[id].min, mv = [], pu = [], m;
 for (m = 0; m <= n; m++) { mv.push(0); pu.push(-1); }
 try { if (RMi && RMi.register) RMi.register(id, { min: n, arcs: [Math.round(n * .27), Math.round(n * .72)], beats: [], f: [], seen: [[0, 1]], quotes: [], body: { mv: mv, pu: pu } }); } catch (e) {}
 return id;
}

/* ---------- Ask ---------- */
function first(att) {
 var f = att ? film(att) : null;
 return { head: f ? "Ask about this Watch." : "Ask about your Rack.", sub: "Every answer comes only from your own cassettes.", rows: [], idle: 1 };
}
function plain(head, sub) { return { head: head, sub: sub || "", rows: [], no: 0 }; }
function shape(ask, att) {
 if (!ask) return plain("That did not go through.", "Ask again.");
 if (ask.status === "withheld") return Object.assign(plain("The Booth has nothing it can stand behind for that one."), { no: 1 });
 if (ask.status !== "answered" || !ask.answer) return plain("That did not go through.", "Ask again.");
 var an = ask.answer, rows = (an.evidence || []).map(function (e) {
  var wid = e.watch_id != null && film("lw" + e.watch_id) ? "lw" + e.watch_id : null, id = wid || att || (e.watch_id === undefined ? byTitle(e.film) : null), f = id ? film(id) : null;
  return { live: 1, f: id || norm(e.film), title: f ? f.title : esc(e.film || ""), scene: esc(e.scene || ""), at: clock(e.at), did: esc(e.what || ""), href: id && /^lw/.test(id) ? "cassette.html#" + id + "-retrospect" : "" };
 });
 var a = { head: has(an.line) ? String(an.line) : "", sub: has(an.note) ? String(an.note) : "", rows: rows, no: an.action === "decline" ? 1 : 0, askId: ask.id };
 if (has(an.stat) && has(an.unit)) a.ev = { stat: String(an.stat), unit: String(an.unit), line: a.head };
 return a;
}
function wait(id, until) {
 return L.api("/api/booth/asks/" + id).then(function (k) {
  if ((k.status === "queued" || k.status === "running") && Date.now() < until) return new Promise(function (r) { setTimeout(r, 2500); }).then(function () { return wait(id, until); });
  return k;
 });
}
var PK = "scenapse-booth-wait";
function hold(o) { try { if (o) W.localStorage.setItem(PK, JSON.stringify(o)); else W.localStorage.removeItem(PK); } catch (e) {} }
function held() { try { return JSON.parse(W.localStorage.getItem(PK) || "null"); } catch (e) { return null; } }
/* an answer that was still being written when the viewer left: hand it over, once, the next time the Booth opens */
function pending() {
 var p = held(); if (!p || p.id == null) return Promise.resolve(null);
 if (Date.now() - (p.t || 0) > 864e5) { hold(null); return Promise.resolve(null); }
 return L.api("/api/booth/asks/" + p.id).then(function (k) {
  if (!k || k.status === "queued" || k.status === "running") return null;
  hold(null);
  if (k.status !== "answered") return null;
  return { q: p.q, a: shape(k, p.att || null) };
 }, function () { return null; });
}
function ask(q, att) {
 var wid = att && /^lw\d+$/.test(att) ? +att.slice(2) : null, j = { question: q, scope: wid ? "watch" : "rack" };
 if (wid) j.watch_id = wid;
 return L.api("/api/booth/asks", { json: j }).then(function (k) {
  if (!(k && (k.status === "queued" || k.status === "running"))) return k;
  hold({ id: k.id, q: q, att: wid ? att : null, t: Date.now() });
  return wait(k.id, Date.now() + 210000);
 }).then(function (k) {
  if (k && (k.status === "queued" || k.status === "running")) return plain("This one is taking longer.", "The answer will be here in the Booth when it is ready.");
  hold(null);
  return shape(k, wid ? att : null);
 }, function (e) {
  var s = e && e.status;
  if (s === 503) return plain("Scenapse cannot write right now.", "Your Watches are safe.");
  if (s === 429) return plain(e.message || "That is enough questions for today.");
  if (s === 422) return plain("Nothing to ask about yet.", e.message || "");
  return plain("That did not go through.", "Ask again.");
 });
}
function row(r, i) {
 var d = 'style="--d:' + (i || 0) * 70 + 'ms"', meta = [r.at, r.scene].filter(has).join(" · ");
 var body = '<span class="b-evt"><span class="b-evf">' + r.title + "</span>" + (meta ? '<span class="b-evm">' + meta + "</span>" : "") + (has(r.did) ? '<span class="b-evd">' + r.did + "</span>" : "") + "</span>";
 return '<li class="b-ev" ' + d + ">" + (r.href ? '<a class="b-evc b-nop" href="' + r.href + '" data-from="booth" data-from-hash="ask">' + body + "</a>" : '<span class="b-evc b-nop">' + body + "</span>") + "</li>";
}
function save(id, on) { if (id == null) return; L.api("/api/booth/asks/" + id + "/save", { json: { saved: on !== false } }).catch(function () {}); }

/* ---------- Mixtapes ---------- */
var TSTATE = { too_few: "Mixtapes need two Watches of films with a scene map.", queued: "Cutting your Mixtapes" };
function tapes() {
 var m = C.mix || {};
 return (m.tapes || []).map(function (t) {
  var tracks = (t.tracks || []).filter(function (x) { return x && isFinite(x.a) && isFinite(x.b); }).map(function (x) {
   var id = (x.watch_id != null && film("lw" + x.watch_id) ? "lw" + x.watch_id : null) || byTitle(x.title) || stand(x.title || x.film, Math.max(x.b, x.at || 0) + 10), o = { f: id, a: Math.max(0, Math.round(x.a)), b: Math.round(x.b), did: esc(x.did || ""), quote: has(x.quote) ? String(x.quote) : null, scene: esc(x.scene || ""), stand: !/^lw/.test(id) };
   if (x.at != null && isFinite(x.at)) o.at = Math.round(x.at);
   var f = film(id); if (f && o.b > f.min - 1) o.b = Math.max(o.a, f.min - 1);
   return o;
  });
  return { id: t.id, title: esc(t.title || ""), tracks: tracks };
 }).filter(function (t) { return t.tracks.length > 1 && has(t.title); });
}
function tapeState() { var m = C.mix || {}; return tapes().length ? "" : (TSTATE[m.status] || ""); }
var mixN = 0;
function pullTapes() {
 var was = JSON.stringify(C.mix || null);
 L.api("/api/booth/mixtapes").then(function (s) {
  if (!s) return;
  C.mix = { status: s.status, watches: s.watches, tapes: s.tapes || [] }; keep();
  if (JSON.stringify(C.mix) !== was && api.onTapes) try { api.onTapes(); } catch (e) {}
  if (s.status === "queued" && mixN++ < 12) setTimeout(pullTapes, 5000);
 }, function () {});
}

/* ---------- Before you watch ---------- */
var CSTATE = { reading_film: "Reading the film", no_scenes: "No scene map for this film yet", queued: "Marking it up" };
function callOf(title) { return C.call[norm(title)] || null; }
function callState(title) { var c = callOf(title); if (!c) return "Marking it up"; if ((c.marks || []).length) return ""; return CSTATE[c.status] || (has(c.reason) ? esc(String(c.reason).charAt(0).toUpperCase() + String(c.reason).slice(1) + ".") : ""); }
function callMarks(title, run) {
 var c = callOf(title);
 return ((c && c.marks) || []).filter(function (m) { return m && isFinite(m.a) && isFinite(m.b) && has(m.c); }).map(function (m) {
  var b = m.basis || {}, why = has(b.held_in) && has(b.of) ? b.held_in + " of " + b.of + " films" + ((b.places || []).length ? ": " + b.places.map(function (p) { return (p.scene || "") + (p.film ? " (" + p.film + ")" : ""); }).join(", ") : "") : "";
  return { k: m.k, a: Math.round(m.a), b: Math.min(Math.round(m.b), run || Math.round(m.b)), c: esc(m.c), why: why };
 });
}
var callN = {};
function pullCall(title, done) {
 var k = norm(title), was = JSON.stringify(C.call[k] || null);
 L.api("/api/booth/call?title=" + encodeURIComponent(title)).then(function (s) {
  if (!s) return;
  C.call[k] = { status: s.status, marks: s.marks || [], reason: s.reason || null }; keep();
  if (JSON.stringify(C.call[k]) !== was && done) try { done(); } catch (e) {}
  if ((s.status === "queued" || s.status === "reading_film") && (callN[k] = (callN[k] || 0) + 1) < 12) setTimeout(function () { pullCall(title, done); }, 6000);
 }, function () { if (!C.call[k]) { C.call[k] = { status: "off", marks: [], reason: null }; if (done) try { done(); } catch (e) {} } });
}

var api = { on: true, film: film, first: first, ask: ask, pending: pending, row: row, save: save, tapes: tapes, tapeState: tapeState, onTapes: null,
 start: function () { L.ready(pullTapes); }, callMarks: callMarks, callState: callState, pullCall: function (t, d) { L.ready(function () { pullCall(t, d); }); } };
W.ScenapseLiveBooth = api;
})(window);
