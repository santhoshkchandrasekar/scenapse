/* Scenapse live: the site reads the viewer's real Watches from a Scenapse server.
   On only when this tab is signed in to a server:
     sessionStorage "scenapse-web-token" (a website sign-in) and "scenapse-web-server" (its address; the page's own
     origin when the server serves the site). Inside the phone apps the token can arrive a moment after load, as the
     window event "scenapse-web-token" {token, server}; on a 401, window.ScenapseApp.refreshWebToken() gets a new one.
   Off (no token, an error, no server): nothing here changes the page, and every sample stays as it is.
   What it does when on:
     - ScenapseWatches.list/get/cat/prime also know the real Watches (ids "lw<id>"), so the Rack and the cassette page
       show them the way they show a Watch recorded in this browser. Each one's Reel is the body the server read.
     - Room hook: real Splice Watches get their Splice mark and "with" line; once there is a real Watch, the samples leave.
     - Cassette hook: a real Splice Watch opens as a Splice cassette (SpliceCast on its I side, shared/splicecast.js);
       ?watch=ID from the app's end screen opens that Watch.
     - Room: an open Watch on the server shows in the Watch window, on the film clock the server reads.
   Cache: localStorage "scenapse-live:<server>", so a page draws the last known Rack at once and corrects itself after.
   ScenapseLive = { on, ready(fn), api(path, opt), room(FILMS, SPL, META), cassette(FILMS), refresh(), rec(id), splice(id) } */
(function (W) {
"use strict";
var D = document, WS = W.ScenapseWatches;
var api0 = { on: false, ready: function () {}, room: function () {}, cassette: function () {}, refresh: function () {}, rec: function () { return null; }, splice: function () { return null; }, api: function () { return Promise.reject(new Error("off")); } };
function ss(k) { try { return W.sessionStorage.getItem(k) || ""; } catch (e) { return ""; } }
var inApp = !!W.ScenapseApp;
/* the apps name their server before any page script runs (ScenapseApp.server). Without it a cold open looked for the
   saved Rack under the page's own address (capacitor://localhost), found none and drew the samples (Dec 14 2026) */
var TOK = ss("scenapse-web-token"), SRV = (ss("scenapse-web-server") || (inApp && W.ScenapseApp.server) || (/^https?:$/.test(location.protocol) ? location.origin : "")).replace(/\/+$/, "");
/* a Sneak Peek (shared/peek.js) is the signed-out sample app, in the apps too: nothing here runs */
if ((W.ScenapsePeek && W.ScenapsePeek.on) || (!TOK && !inApp)) { W.ScenapseLive = api0; return; }
WS = WS || null;

var KEY = "scenapse-live:" + SRV, C = null, waiters = [], t0 = Date.now();
try { C = JSON.parse(W.localStorage.getItem(KEY) || "null"); } catch (e) { C = null; }
if (!C || !Array.isArray(C.list)) C = null;
/* signed in (a token in this tab, or the app, which only opens these pages once signed in): the samples never show.
   A cache left by another sign-in in this tab is not drawn: the landing page clears it on every sign-in, and the
   token it was read with is kept beside it (a short hash, never the token). */
var SIGNED = true;
if (C && TOK && C.tk !== hash(TOK).toString(36)) C = null;   /* no mark (an older cache) or another sign-in: read afresh */
/* in the apps the page loads before its web sign-in, so the cache also carries a mark of the app's own sign-in: a Rack
   saved by the account signed in before this one is never drawn (Dec 14 2026) */
function appMark() { try { var a = JSON.parse(W.localStorage.getItem("scenapse-app") || "{}"); return a.token ? hash(String(a.token)).toString(36) : ""; } catch (e) { return ""; } }
var PK = inApp ? appMark() : "";
if (C && PK && C.pk && C.pk !== PK) C = null;
/* names saved before a clean-up existed (a "File:" name, a year in brackets) are tidied as the page loads, so a saved
   Rack never shows them and nothing has to reload for it */
if (C) C.list.forEach(function (r) { if (!r || !r.t) return; var y = yearOf(r.t), t = nice(r.t); if (t !== r.t) { r.t = t; if (!r.y && y) r.y = y; } });
var DRAWN = C ? C.list.length : 0;
/* the "You" avatar in samples shows the signed-in viewer's own initial (signed out it stays the sample's) */
function youA(m) { var n = String((m && (m.name || m.viewer_name)) || "").trim(); if (n) W.__youA = n.charAt(0).toUpperCase(); }
if (C && C.me) youA(C.me);   /* what this page drew from the cache: an empty Rack that stays empty needs no reload */
function keep() { try { W.localStorage.setItem(KEY, JSON.stringify(C)); } catch (e) {} }

/* ---------- the server ---------- */
function api(path, opt) {
 opt = opt || {};
 var go = function (retry) {
  if (!TOK) return Promise.reject(Object.assign(new Error("Not signed in"), { status: 401 }));
  var h = { Authorization: "Bearer " + TOK };
  if (opt.json) h["Content-Type"] = "application/json"; else if (opt.type) h["Content-Type"] = opt.type;
  return fetch(SRV + path, { method: opt.method || (opt.json || opt.body ? "POST" : "GET"), headers: h, body: opt.json ? JSON.stringify(opt.json) : opt.body })
   .then(function (r) {
    if (r.status === 401 && retry && W.ScenapseApp && W.ScenapseApp.refreshWebToken) {
     return Promise.resolve(W.ScenapseApp.refreshWebToken()).then(function (t) { if (!t) throw Object.assign(new Error("Signed out"), { status: 401 }); TOK = t; return go(false); });
    }
    return r.json().catch(function () { return null; }).then(function (d) {
     if (!r.ok) throw Object.assign(new Error((d && (d.error || (typeof d.detail === "string" ? d.detail : ""))) || ("The server said " + r.status)), { status: r.status });
     return d;
    });
   });
 };
 return go(true);
}

/* ---------- a server Watch as a Rack cassette ---------- */
var SH = [["#5A0F1A", "#FFB08E"], ["#12343B", "#F47C6A"], ["#1D1916", "#C2A05A"], ["#20264A", "#D8B65C"], ["#6B3420", "#E2B27A"], ["#5E5226", "#DCCB8A"], ["#36423F", "#AEBDB5"]];
function hash(s) { var h = 7; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
var DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function day(ms) { var d = new Date(ms); return DAYS[d.getDay()] + " " + d.getDate() + " " + MON[d.getMonth()]; }
function hour(ms) { var d = new Date(ms), h = d.getHours(), m = d.getMinutes(); return (h % 12 || 12) + ":" + ("0" + m).slice(-2) + (h < 12 ? " AM" : " PM"); }
/* movement per film minute, 0..1, from the server's 10 s bins (spread of acceleration, m/s2): still reads near 0, a jolt near 1 */
function bodyOf(b, min) {
 var mv = [], pu = [], n = [], m;
 for (m = 0; m <= min; m++) { mv.push(0); pu.push(-1); n.push(0); }
 ((b && b.movement) || []).forEach(function (x) { var k = Math.min(min, Math.floor(x[0] / 60)); mv[k] += x[1]; n[k]++; });
 for (m = 0; m <= min; m++) mv[m] = n[m] ? 1 - Math.exp(-(mv[m] / n[m]) / .5) : 0;
 return { mv: mv, pu: pu };
}
/* a title that is a file's name (a film watched from a file page, such as "File:Tears of Steel 1080p.webm") reads as the film:
   the "File:" label, the file ending and the picture-size words come off. The server keeps what the page said. */
function nice0(t) {
 var s = String(t == null ? "" : t).trim(), o = s;
 s = s.replace(/^file\s*:\s*/i, "");
 var ext = /\.(webm|mp4|m4v|mkv|mov|avi|ogv|ogg|wmv|flv|mpe?g)$/i.test(s);
 if (ext || s !== o) {
  s = s.replace(/\.(webm|mp4|m4v|mkv|mov|avi|ogv|ogg|wmv|flv|mpe?g)$/i, "");
  if (!/\s/.test(s)) s = s.replace(/[._]+/g, " "); else s = s.replace(/_+/g, " ");
  s = s.replace(/[\s\-([]*\b(2160p|1440p|1080p|720p|480p|360p|4k|uhd|hdr|x26[45]|h\.?26[45]|hevc|av1|vp9|web-?dl|webrip|bluray|brrip|dvdrip)\b[\])]*/ig, " ");
  s = s.replace(/\s{2,}/g, " ").replace(/[\s\-–:,.]+$/, "").trim();
 }
 return s || o;
}
/* the name shown: as above, and a release year in brackets at the end ("Lights Out (2013)") is the year, not the name */
function nice(t) {
 var s = nice0(t), o = s;
 s = s.replace(/\s*[([]\s*(1[89]\d\d|20\d\d)\s*[)\]]\s*$/, "").trim();
 return s || o;
}
function yearOf(t) { var m = /[([]\s*(1[89]\d\d|20\d\d)\s*[)\]]\s*$/.exec(String(t || "").trim()); return m ? m[1] : ""; }
/* which gadgets sent a recording for this Watch, read from its cassette: the phone, a watch, earbuds, and the
   laptop when the extension kept the film's clock. null until the cassette has been read */
function gadgets(cas) {
 var rc = cas && cas.record; if (!rc) return null;
 var u = rc.unspoken || {}, by = (rc.clock_quality && rc.clock_quality.by_source) || {}, has = function (a) { return !!(a && a.length); };
 return { phone: has(u.phone), watch: has(u.watch), earbuds: has(u.earbuds), laptop: !!by.extension };
}
function record(w, rk, cas, sp, meName) {
 var yr = w && yearOf(w.title), hk = w && w.title ? nice0(w.title) : "";
 if (w && w.title) { var nt = nice(w.title); if (nt !== w.title) w = Object.assign({}, w, { title: nt }); }
 /* the shell colour is chosen from the name as seq 136 read it (no year rule), so no cassette changes colour now */
 var c = (WS && WS.cat(w.title)) || null, h = hash(String(hk || w.title || w.id)), sh = SH[h % SH.length];
 var pl = (cas && cas.record && cas.record.played) || {}, body = cas && cas.record && cas.record.body;
 var endS = Math.max((body && body.film_end_s) || 0, pl.played_s || 0, w.duration_s || 0, (rk && rk.played_s) || 0, 60);
 var min = w.open && !(body && body.film_end_s) ? Math.max((c && c.min) || 120, Math.round(endS / 60) + 30) : Math.max(1, Math.round(endS / 60)), seen = (pl.spans || []).map(function (s) { return [Math.max(0, s.media_from_s / 60 / min), Math.min(1, s.media_to_s / 60 / min)]; }).filter(function (s) { return s[1] - s[0] > .002; });
 var said = (cas && cas.record && cas.record.spoken && cas.record.spoken.answers || []).map(function (a) { return { t: a.at_s != null ? a.at_s / 60 / min : null, q: a.answer, by: a.asker && a.asker.name }; });
 var mates = sp ? sp.members.filter(function (m) { return !m.you; }).map(function (m) { return m.name; }) : [];
 /* what the viewer corrected in the cassette's menu (Edit details) stands in for the recorded facts; the recording keeps its own */
 var dt = w.details || {}, at = dt.shown_ms || w.started_ms, mode = dt.mode || w.mode, svc = dt.place != null ? dt.place : (dt.mode && dt.mode !== w.mode ? "" : w.service || "");
 if (!sp && dt.company && dt.company.length) mates = dt.company.slice();
 var r = {
  id: "lw" + w.id, t: w.title || "A film", y: (rk && rk.year) || (c && c.y) || yr || "", c1: (c && c.c1) || sh[0], ac: (c && c.ac) || sh[1], p: (rk && rk.poster) || (c && c.p) || "",
  min: min, at: at, date: day(at), time: hour(at), service: svc, mode: mode === "theatre" ? "Theatre" : "Streaming",
  place: mode === "theatre" ? (dt.place || "Cinema") : (svc || "Home"), watched: Math.round((pl.played_s || 0) / 60), seen: seen.length ? seen : [[0, 1]], worn: false, gad: gadgets(cas),
  /* left: the film was left unfinished at this second and its Watch can carry on (BE-23); 0 for every other cassette */
  left: (w && w.left_s) || 0, scenes: [], need: said.length ? "" : "introspect", said: said, kind: sp ? "splice" : "single", with: mates, me: meName || "You",
  live: { watch: w.id, splice: w.splice_id || null, open: !!w.open, host: sp ? !!sp.you_are_host : false, hid: !!w.rack_hidden, at: w.started_ms, mode: w.mode, service: w.service || "", edited: !!w.details, ref: w.film_ref || null, undo: !!w.undo },
  body: body && body.movement && body.movement.length ? bodyOf(body, min) : null
 };
 return r;
}
function reg(r) {
 if (!r || !W.ReelMini || !W.ReelMini.register) return;
 var b = r.body || { mv: [], pu: [] }, m, mv = [], pu = [];
 for (m = 0; m <= r.min; m++) { mv.push(b.mv[m] || 0); pu.push(b.pu[m] != null ? b.pu[m] : -1); }   /* no phone: a flat, quiet line */
 try { return W.ReelMini.register(r.id, { min: r.min, arcs: [Math.round(r.min * .27), Math.round(r.min * .72)], beats: [], f: [], seen: r.seen, quotes: r.said.filter(function (q) { return q.t != null; }), body: { mv: mv, pu: pu } }); } catch (e) {}
}
function list() { return C ? C.list : []; }
function rec(id) { var a = list(); for (var i = 0; i < a.length; i++) if (a[i].id === id || a[i].live.watch === +id) return a[i]; return null; }
list().forEach(reg);
/* each real cassette wears its own poster's colours (shared/palette.js) */
function pal() { try { if (W.ScenapsePalette && W.ScenapsePalette.learn) W.ScenapsePalette.learn(list()); } catch (e) {} }
pal();

/* ScenapseWatches learns the real Watches (the store in this browser stays as it is) */
var GL = WS ? WS.get : function () { return null; };
/* a Watch recorded in this browser (not on the server) belongs to the account that recorded it: it carries that viewer's
   id. A signed-in viewer never sees another account's, nor one played with the samples while signed out (Dec 14 2026) */
function meId() { return C && C.me ? C.me.id : null; }
function mark() { return PK || (TOK ? hash(TOK).toString(36) : ""); }
function mineL(w) { return !!w && (/^lw\d+$/.test(String(w.id)) || (w.vid != null && w.vid === meId()) || (!!w.vtk && w.vtk === mark())); }
function G0(id) { var w = GL(id); return mineL(w) ? w : null; }
if (WS) {
var L0 = WS.list, CAT0 = WS.cat, PR0 = WS.prime;
/* an Introspect answered on this device is kept here (the server has no Introspect store yet): it rides on the real Watch */
function merged(r) { var l = G0(r.id); return l ? Object.assign({}, r, { need: l.need, said: l.said && l.said.length ? l.said : r.said, step: l.step }) : r; }
WS.list = function () { var a = L0().filter(function (w) { return !/^lw\d+$/.test(w.id) && mineL(w); }); return list().filter(function (r) { return !r.live.open && !r.live.hid; }).map(merged).concat(a).sort(function (x, y) { return (y.at || 0) - (x.at || 0); }); };
WS.get = function (id) { var r = /^lw\d+$/.test(id) && rec(id); return r ? merged(r) : G0(id); };
var PA0 = WS.patch; WS.patch = function (id, o) { if (!/^lw\d+$/.test(id) || !rec(id)) return PA0(id, o); var w = WS.get(id); Object.assign(w, o); return WS.save(w); };
var SV0 = WS.save; WS.save = function (w) { if (w && !/^lw\d+$/.test(String(w.id)) && w.vid == null) { if (meId() != null) w.vid = meId(); else if (mark()) w.vtk = mark(); } var o = SV0(w); var r = w && /^lw\d+$/.test(w.id) && rec(w.id); if (r) reg(r); return o; };
WS.cat = function (id) { return (/^lw\d+$/.test(String(id)) && rec(String(id))) || CAT0(id); };
WS.prime = function (id) { var r = /^lw\d+$/.test(String(id)) && rec(String(id)); return r ? reg(r) : PR0(id); };
}

/* ---------- reading the server ---------- */
var busy = null;
/* a read cut off half way (the page, or the hidden tab behind it, was leaving) answers null. It must never be saved as an
   empty Rack: the next page drew nothing and loaded a second time, as after a delete (Dec 14 2026) */
function whole(p, ok) { return p.then(function (d) { if (!ok(d)) throw Object.assign(new Error("The read was cut off"), { status: 0 }); return d; }); }
function pull() {
 if (busy) return busy;
 busy = Promise.all([whole(api("/api/me"), function (d) { return !!d && typeof d === "object"; }), whole(api("/api/watches"), Array.isArray),
  api("/api/rack?limit=48").catch(function () { return { items: [] }; }),
  api("/api/me/profile").catch(function () { return null; })]).then(function (a) {
  var me = a[0] && a[0].viewer, devs = (a[0] && a[0].devices) || null, prof = a[3] || null, ws = (a[1] || []).slice(0, 48), rk = {};
  ((a[2] && a[2].items) || []).forEach(function (x) { rk[x.id] = x; });
  var old = {}; list().forEach(function (r) { old[r.live.watch] = r; });
  /* a closed Watch's cassette doesn't change much: read it once, then again only for one that was still open */
  return Promise.all(ws.map(function (w) {
   var o = old[w.id];
   if (o && o.gad !== undefined && !o.live.open && !w.open && o._sig === sig1(w)) return Promise.resolve(o);
   return Promise.all([w.open ? Promise.resolve(null) : api("/api/watches/" + w.id + "/cassette").catch(function () { return null; }),
    w.splice_id ? api("/api/splices/" + w.splice_id).catch(function () { return null; }) : Promise.resolve(null)])
    .then(function (x) { var r = record(w, rk[w.id], x[0], x[1], me && (me.name || "").split(" ")[0]); r._sig = sig1(w); return r; });
  })).then(function (recs) {
   var sig = recs.map(function (r) { return r.id + ":" + r._sig + ":" + r.need; }).join("|"), was = C && C.sig;
   var vid = me ? me.id : null, other = !!(C && C.vid != null && vid != null && C.vid !== vid);
   C = { sig: sig, at: Date.now(), vid: vid, tk: TOK ? hash(TOK).toString(36) : (C && C.tk) || "", pk: PK || undefined,
    me: me ? { id: me.id, name: me.name, viewer_name: me.viewer_name || me.watcher_name, taste: me.taste || {}, notify: !!me.notify,
     email: me.email, avatar: prof && prof.avatar ? (/^https?:/.test(prof.avatar) ? prof.avatar : SRV + prof.avatar) : null, devices: devs } : null, list: recs };
   keep(); recs.forEach(reg); youA(C.me);
   busy = null; W.ScenapseLive.on = true;
   try { W.dispatchEvent(new CustomEvent("scenapse-live-me", { detail: C.me })); } catch (e) {}
   return { changed: sig !== was || other, first: !was, recs: recs };
  });
 }, function (e) {
  busy = null;
  if (e.status === 401) { C = null; try { W.localStorage.removeItem(KEY); } catch (x) {} }
  throw e;
 });
 return busy;
}
function sig1(w) { return [w.id, w.title, w.ended_ms || "", w.splice_id || "", w.open ? 1 : 0, w.left_s ? "l" + w.left_s : "", w.undo ? "u" : ""].concat(w.rack_hidden ? ["h"] : []).concat(w.details ? ["d" + JSON.stringify(w.details)] : []).join(","); }
function ready(fn) { if (W.ScenapseLive.on) fn(); else waiters.push(fn); }
function fire() { var f = waiters.splice(0); f.forEach(function (x) { try { x(); } catch (e) {} }); }

/* the first read: a page drawn from an older Rack (or from samples) reloads once while it is still new */
var TOUCHED = false;
["pointerdown", "keydown", "wheel"].forEach(function (k) { W.addEventListener(k, function () { TOUCHED = true; }, { capture: true, once: true, passive: true }); });
function first() {
 return pull().then(function (o) {
  pal(); fire();
  /* a page that drew only the samples reloads onto the viewer's own Rack however long the server took, as long as nothing
     was touched yet (Dec 14 2026: on a slow first open the sample stayed beside the real cassette until the next visit) */
  if (o.changed && (DRAWN || o.recs.length) && (Date.now() - t0 < 6000 || (!DRAWN && !TOUCHED)) && !ss("scenapse-live-once")) { try { W.sessionStorage.setItem("scenapse-live-once", "1"); } catch (e) {} reloadWanted(); return; }
  if (o.changed) refreshRack(o.recs);
  try { W.sessionStorage.removeItem("scenapse-live-once"); } catch (e) {}
  follow();
 }).catch(function () { /* any error: the page stays as it is */ });
}
/* a Watch that ended while the Room was open: its cassette goes on top of the Rack, as it does in the sample */
function refreshRack(recs) {
 if (!W.scRack || !W.scRack.add) return;
 recs.filter(function (r) { return !r.live.open && !D.querySelector('.rack .spine[data-id="' + r.id + '"]'); }).reverse().forEach(function (r) { try { W.scRack.add(r); } catch (e) {} });
}

/* ---------- the Watch window, on the server's clock ---------- */
var FT = 0, shown = {};
function follow() {
 clearTimeout(FT);
 if (!W.ScenapseWatch || !W.ScenapseWatch.follow || PAGE !== "room") return;
 if (D.hidden) { FT = setTimeout(follow, 5000); return; }
 api("/api/watches/current").then(function (d) {
  var cw = d && d.current_watch;
  if (!cw || !cw.open) { W.ScenapseWatch.follow(null); if (cw === null && W.ScenapseWatch.state() === null) {} }
  else {
   var id = "lw" + cw.id;
   if (!rec(id)) { C = C || { sig: "", list: [] }; C.list.push(record(cw, null, null, cw.splice || null, C.me && C.me.name)); reg(rec(id)); }
   rec(id).live.open = true;
   var pos = cw.media_now_s != null ? cw.media_now_s : (cw.last_event && cw.last_event.media_s) || 0;
   W.ScenapseWatch.follow({ id: id, watch: cw.id, min: pos / 60, playing: !!cw.playing, show: !shown[cw.id],
    stop: function () { return api("/api/watches/" + cw.id + "/events", { json: { kind: "end", media_s: pos } }); } });
   shown[cw.id] = 1;
  }
  var wasOpen = list().some(function (r) { return r.live.open; }) && !(cw && cw.open);
  if (wasOpen) pull().then(function (o) { refreshRack(o.recs); }).catch(function () {});
  FT = setTimeout(follow, cw && cw.open ? 2500 : 8000);
 }).catch(function () { FT = setTimeout(follow, 15000); });
}
D.addEventListener("visibilitychange", function () { if (!D.hidden && W.ScenapseLive.on) follow(); });

/* ---------- page hooks ---------- */
var PAGE = /(^|\/)house(\.html)?$/.test(location.pathname) ? "house" : /(^|\/)cassette(\.html)?$/.test(location.pathname) ? "cassette" : "room";
function room(FILMS, SPL, META) {
 /* a Splice cassette taken out of the Rack (live.hid) is not in the Room; its Splice in the House still opens it */
 var recs = list().filter(function (r) { return !r.live.open && !r.live.hid; });
 if (!recs.length && !SIGNED) return;
 /* the real Rack: the viewer's own cassettes, plus any recorded in this browser; the samples step aside.
    One sample stays, marked Sample (The Conjuring), until the viewer's first own cassette lands (Santhosh, Dec 8) */
 for (var i = FILMS.length - 1; i >= 0; i--) { var f = FILMS[i]; if (!/^lw\d+$/.test(f.id) && !G0(f.id) && f.id !== "filmx") FILMS.splice(i, 1); }
 if (FILMS.some(function (x) { return x.id !== "filmx"; })) { for (var j = FILMS.length - 1; j >= 0; j--) if (FILMS[j].id === "filmx" && !G0("filmx")) FILMS.splice(j, 1); }
 recs.forEach(function (r) {
  META[r.id] = [r.date, r.kind === "splice" ? r.time : r.time];
  if (r.kind === "splice") SPL[r.id] = { date: r.date, place: r.place, people: ["You"].concat(r.with) };
 });
}
function cassette(FILMS) {
 /* the app's end screen: cassette.html?watch=ID&splice=ID#<film>-introspect */
 var q = location.search.match(/[?&]watch=(\d+)/), r0 = q ? rec(q[1]) : null;
 if (q && r0) { var k = (location.hash.match(/-(watch|introspect|retrospect|explore)$/) || [])[1] || "introspect"; try { history.replaceState(history.state, "", location.pathname + location.search + "#" + r0.id + "-" + k); } catch (e) {} }
 list().forEach(function (r) {
  var f = FILMS[r.id]; if (!f) return;
  f.place = r.mode; f.placeS = r.service || (r.mode === "Theatre" ? "Cinema" : "");
  f.dev = false; f.gad = r.gad || null;
  f.date = r.date; f.time = r.time;
  if (r.kind !== "splice" && r.with.length) f.withN = r.with.slice();
  if (r.kind === "splice") { f.kind = "splice"; f.withN = r.with.slice(); f.who = [(r.me || "Y")[0]].concat(r.with.map(function (n) { return n[0]; })); f.splice = r.live.splice; f.liveWatch = r.live.watch; }
 });
 if (q && !r0) openWait(q[1]);
 /* a link to a real Watch (#lw<number>-...) this browser has not read yet, such as a first visit in a new browser:
    the same cover, never the sample under the viewer's own link */
 else if (!q) { var hw = location.hash.match(/^#lw(\d+)(?:-|$)/); if (hw && !rec(hw[1])) { WANT = location.hash; openWait(hw[1]); } }
}
/* the cassette page puts its sample's name in the address when it does not know the film: a reload must go back to the
   link the viewer came with */
var WANT = "";
function reloadWanted() { if (WANT) try { history.replaceState(history.state, "", location.pathname + location.search + WANT); } catch (e) {} location.reload(); }
/* ?watch=ID for a Watch this page does not know yet (it has just ended, or the sign-in is still on its way): the sample
   cassette must never stand in for it, or its Introspect would be answered into the sample and never reach the server.
   A plain cover says so, the Rack is read again every 2 s, and the page reloads onto the real Watch once it is there. */
function openWait(id) {
 var cv = D.createElement("div"); cv.id = "lv-open"; cv.setAttribute("role", "status"); cv.setAttribute("aria-live", "polite");
 cv.style.cssText = "position:fixed;inset:0;z-index:2147483600;display:grid;place-items:center;align-content:center;gap:20px;padding:32px;text-align:center;" +
  "background:" + (D.documentElement.classList.contains("lights") ? "#7A1422" : "#130102") + ";color:#F3E3E0;font:600 18px/1.4 var(--body,\"Instrument Sans\",system-ui,sans-serif)";
 cv.innerHTML = '<p id="lv-open-t" style="margin:0">Opening your Watch…</p><div id="lv-open-k" style="display:none;gap:12px;flex-wrap:wrap;justify-content:center">' +
  '<button type="button" id="lv-open-r" style="min-height:48px;padding:0 22px;border:0;border-radius:99px;background:#C8283E;color:#FFF4F1;font:700 16px/1 inherit;font-family:inherit;cursor:pointer">Try again</button>' +
  '<a href="room.html" style="display:inline-flex;align-items:center;min-height:48px;padding:0 22px;border-radius:99px;background:#F3E3E0;color:#2A0A10;font:700 16px/1 inherit;font-family:inherit;text-decoration:none">Back to your Room</a></div>';
 (D.body || D.documentElement).appendChild(cv);
 if (!D.body) D.addEventListener("DOMContentLoaded", function () { D.body.appendChild(cv); });
 cv.querySelector("#lv-open-r").addEventListener("click", function () { location.reload(); });
 var n = 0;
 function fail() { cv.querySelector("#lv-open-t").textContent = "This Watch isn’t ready yet."; cv.querySelector("#lv-open-k").style.display = "flex"; }
 function again() { if (++n > 20) return fail(); setTimeout(tick, 2000); }
 function tick() {
  if (rec(id)) { reloadWanted(); return; }
  if (!TOK) return again();   /* the app's sign-in for these pages has not arrived yet */
  pull().then(function () { if (rec(id)) reloadWanted(); else again(); }, again);
 }
 tick();
}

/* House: the real Splices sit above the sample ones, each with its SpliceCast key */
function house() {
 var h1 = D.querySelector("#splices .sc-h"); if (!h1) return;
 var sp = list().filter(function (r) { return r.kind === "splice" && !r.live.open; });
 var old = D.getElementById("lv-spl"); if (old) old.remove();
 /* the House draws a real Splice as the card the samples taught: its tab with the poster, the film's colour, the Reel (house.html, ScenapseHouse).
    The list below is only for a page without that card. */
 if (W.ScenapseHouse && W.ScenapseHouse.real) { try { W.ScenapseHouse.real(sp); return; } catch (e) {} }
 if (!sp.length) return;
 if (!D.getElementById("lv-css")) { var st = D.createElement("style"); st.id = "lv-css"; st.textContent =
  "#lv-spl{display:grid;gap:8px;margin:0 0 16px;padding:0;list-style:none}" +
  "#lv-spl li{display:flex;align-items:center;gap:14px;min-height:64px;padding:8px 8px 8px 8px;border-radius:16px;background:var(--lo-card-bg,var(--lo-raise,#260B0C));box-shadow:inset 0 0 0 1px rgba(243,227,224,.14);color:#F3E3E0}" +
  ":root.lights #lv-spl li{background:#FFF9F5;box-shadow:inset 0 0 0 1px rgba(122,20,34,.16);color:#2A0A10}" +
  "#lv-spl .lv-t{display:grid;gap:4px;min-width:0;flex:1}#lv-spl b{font:600 17px/1.2 var(--display);overflow-wrap:anywhere}#lv-spl small{font:400 13px/1.35 var(--body);color:rgba(243,227,224,.72)}:root.lights #lv-spl small{color:#6E4A43}" +
  "#lv-spl .lv-p{position:relative;flex:none;width:36px;height:54px;border-radius:5px;overflow:hidden;display:grid;place-items:center;background:var(--c1)}#lv-spl .lv-p img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}#lv-spl .lv-p b{font:italic 400 22px/1 'Instrument Serif',serif!important;color:#F3E3E0}" +
  "#lv-spl a{flex:none;display:inline-flex;align-items:center;gap:8px;min-height:44px}";
  D.head.appendChild(st); }
 var ul = D.createElement("ul"); ul.id = "lv-spl"; ul.setAttribute("aria-label", "Your Splice Watches");
 ul.innerHTML = sp.map(function (r) {
  var w = r.with.length > 1 ? r.with.slice(0, -1).join(", ") + " and " + r.with[r.with.length - 1] : (r.with[0] || "");
  var pc = '<span class="lv-p" aria-hidden="true" style="--c1:' + esc(r.c1 || "#5A0F1A") + '">' + (r.p ? '<img src="' + esc(r.p) + '" alt="" decoding="async">' : "<b>" + esc((r.t || "A").replace(/^(the|a|an)\s+/i, "")[0]) + "</b>") + "</span>";
  return '<li>' + pc + '<span class="lv-t"><b>' + esc(r.t) + "</b><small>" + esc((w ? "With " + w + " · " : "") + r.date) + '</small></span><a class="sc-btn sm" href="cassette.html#' + r.id + '-introspect" data-from="house">' + (W.ScenapseKit ? ScenapseKit.icon("splice") : "") + "SpliceCast</a></li>";
 }).join("");
 h1.after(ul);
}
function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
if (PAGE === "house") { var hb = function () { house(); ready(house); }; if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", hb); else setTimeout(hb, 0); }

function meNow() { return C && C.me ? C.me : null; }
W.ScenapseLive = { on: !!C, signed: SIGNED, me: meNow, ready: ready, api: api, room: room, cassette: cassette, refresh: pull, rec: rec, list: list, splice: function (id) { return api("/api/splices/" + id); }, server: function () { return SRV; } };

function boot() { if (TOK) first(); }
if (TOK) boot();
else W.addEventListener("scenapse-web-token", function (e) { var d = e.detail || {}; if (!d.token) return; TOK = d.token; if (d.server) SRV = String(d.server).replace(/\/+$/, ""); KEY = "scenapse-live:" + SRV; boot(); });
})(window);
