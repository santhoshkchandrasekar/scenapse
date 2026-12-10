/* Scenapse · Seen before (Dec 9 2026). The films a viewer saw before Scenapse, brought from a Letterboxd export (ZIP),
   an IMDb ratings export (CSV) or Netflix viewing activity (CSV).
   The files are read here, on the viewer's own device, and never leave it. Only the film lines go to their account
   (backend/history_api.py): title, year, a date, how often, their own rating and their own review.
   Signed out (the preview and a Sneak Peek) nothing is sent anywhere: the lines stay in this page and go with it.

   The Room gets a shelf, "Seen before": blank spines under the Rack, newest first. A review a viewer wrote elsewhere is
   the Spoken of that film, so its spine carries the Spoken mark. The whole list, the search and the sources open in a
   sheet. A signed-in viewer who has brought nothing yet sees the sample shelf, marked Sample, until theirs fills it.

   ScenapseHistory = { signed(), read(source, files, opt), save(source, items, step), forget(source), list(opt),
                       say(source, stats, saved), open(opt), shelf(), NAMES }
   Server: GET / POST / DELETE /api/me/history. */
(function (W) {
"use strict";
var D = W.document, R = D.documentElement;
var NAMES = { lb: "Letterboxd", im: "IMDb", nf: "Netflix" }, ORDER = ["lb", "im", "nf"];
var MAX_FILE = 60e6, MAX_LINES = 20000;

/* ---------- small things ---------- */
function ss(k) { try { return W.sessionStorage.getItem(k) || ""; } catch (e) { return ""; } }
function http() { return /^https?:$/.test(location.protocol); }
function peek() { return !!(W.ScenapsePeek && W.ScenapsePeek.on); }
function fail(msg, status) { var e = new Error(msg); e.said = true; if (status) e.status = status; return e; }
function pad(x) { x = String(x); return x.length < 2 ? "0" + x : x; }
function num(x) { return Number(x).toLocaleString("en-US"); }
function plural(x, a, b) { return num(x) + " " + (x === 1 ? a : b); }
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
function wait(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
function names(list) { var a = list.map(function (k) { return NAMES[k] || k; }); return a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]; }

/* ---------- the server ---------- */
function signed() {
 if (peek()) return false;
 var L = W.ScenapseLive;
 if (L && L.signed && L.api) return true;
 return !!ss("scenapse-web-token") && http();
}
function api(path, opt) {
 var L = W.ScenapseLive;
 if (L && L.signed && L.api) return L.api(path, opt);
 opt = opt || {};
 var tok = ss("scenapse-web-token"), srv = (ss("scenapse-web-server") || (http() ? location.origin : "")).replace(/\/+$/, "");
 if (!tok || !http()) return Promise.reject(fail("Not signed in", 401));
 var h = { Authorization: "Bearer " + tok };
 if (opt.json) h["Content-Type"] = "application/json";
 return fetch(srv + path, { method: opt.method || (opt.json ? "POST" : "GET"), headers: h, body: opt.json ? JSON.stringify(opt.json) : undefined })
  .then(function (r) {
   return r.json().catch(function () { return null; }).then(function (d) {
    if (!r.ok) throw fail((d && (d.error || (typeof d.detail === "string" ? d.detail : ""))) || ("The server said " + r.status), r.status);
    return d;
   });
  });
}

/* ---------- reading the files, on this device ---------- */
/* CSV rows, quotes respected (a review runs over several lines) */
function csv(t) {
 var out = [], cur = [], f = "", q = false, i, c;
 for (i = 0; i < t.length; i++) {
  c = t[i];
  if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
  else if (c === '"') q = true;
  else if (c === ",") { cur.push(f); f = ""; }
  else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; cur.push(f); f = ""; if (cur.length > 1 || cur[0]) out.push(cur); cur = []; }
  else f += c;
 }
 if (f || cur.length) { cur.push(f); out.push(cur); }
 return out;
}
function text(file) {
 var p = file.text ? file.text() : new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(String(r.result)); }; r.onerror = no; r.readAsText(file); });
 return p.then(function (t) { return t.replace(/^﻿/, ""); });
}
function cols(head) { var m = {}; (head || []).forEach(function (h, i) { var k = String(h).trim().toLowerCase(); if (!(k in m)) m[k] = i; }); return m; }
function cell(r, i) { return i == null || i < 0 || r[i] == null ? "" : String(r[i]).trim(); }
function iso(s) { var m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s || ""); return m ? m[1] + "-" + pad(m[2]) + "-" + pad(m[3]) : null; }
function yr(s) { var n = parseInt(s, 10); return n >= 1880 && n <= 2100 ? n : null; }
function words(s) {
 /* a review as plain words: markup out, the few entities people type back in */
 s = String(s || "").replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|blockquote|div)>/gi, "\n").replace(/<[^<>]{0,300}>/g, "");
 s = s.replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, "&");
 s = s.replace(/[ \t]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
 return s ? s.slice(0, 6000) : null;
}

/* a ZIP's central directory names its files; deflated ones open with the browser's own decompressor */
function unzip(buf) {
 var d = new DataView(buf), u8 = new Uint8Array(buf), e = -1, i, list = [], dec = new TextDecoder();
 for (i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 66000); i--) if (d.getUint32(i, true) === 0x06054b50) { e = i; break; }
 if (e < 0) throw fail("That file is not a ZIP. Add the file Letterboxd gave you, as it is.");
 var cnt = d.getUint16(e + 10, true), p = d.getUint32(e + 16, true);
 for (i = 0; i < cnt; i++) {
  if (p + 46 > buf.byteLength || d.getUint32(p, true) !== 0x02014b50) break;
  var nl = d.getUint16(p + 28, true), xl = d.getUint16(p + 30, true), cl = d.getUint16(p + 32, true);
  list.push({ name: dec.decode(u8.subarray(p + 46, p + 46 + nl)).toLowerCase(), m: d.getUint16(p + 10, true), cs: d.getUint32(p + 20, true), us: d.getUint32(p + 24, true), off: d.getUint32(p + 42, true) });
  p += 46 + nl + xl + cl;
 }
 /* the shallowest file whose path ends with the name, never one from the export's deleted or orphaned folders */
 function find(tail) {
  var best = null;
  list.forEach(function (z) {
   if (/(^|\/)(deleted|orphaned)\//.test(z.name)) return;
   if (z.name !== tail && z.name.slice(-tail.length - 1) !== "/" + tail) return;
   if (!best || z.name.split("/").length < best.name.split("/").length) best = z;
  });
  return best;
 }
 function open(z) {
  if (!z) return Promise.resolve(null);
  if (z.us > 80e6) return Promise.reject(fail("That file is larger than an export should be."));
  var lo = z.off, s = lo + 30 + d.getUint16(lo + 26, true) + d.getUint16(lo + 28, true), raw = u8.subarray(s, s + z.cs);
  if (z.m === 0) return Promise.resolve(dec.decode(raw));
  if (z.m !== 8 || !("DecompressionStream" in W)) return Promise.reject(fail("This browser cannot open a ZIP. Unzip it and add watched.csv, diary.csv, ratings.csv and reviews.csv instead."));
  return new Response(new Blob([raw]).stream().pipeThrough(new W.DecompressionStream("deflate-raw"))).text();
 }
 return { has: function (tail) { return !!find(tail); }, text: function (tail) { return open(find(tail)).then(function (t) { return t == null ? null : t.replace(/^﻿/, ""); }); } };
}

/* Letterboxd: watched.csv is every film; diary.csv has the days; ratings.csv the stars; reviews.csv the words; likes/films.csv the hearts */
function lbBuild(t) {
 var films = {}, order = [];
 function at(name, year) {
  var k = name.toLowerCase() + "|" + (year || "");
  if (!films[k]) { films[k] = { title: name.slice(0, 300), year: year, kind: "film", watches: 0, rating10: null, liked: false, review: null, ext_id: null, _w: "", _l: "", _rd: "", _vd: "" }; order.push(k); }
  return films[k];
 }
 function each(txt, fn) {
  if (!txt) return;
  var rs = csv(txt), c = cols(rs[0]), i, name;
  if (c.name == null) return;
  for (i = 1; i < rs.length && order.length < MAX_LINES; i++) { name = cell(rs[i], c.name); if (name) fn(rs[i], c, at(name, yr(cell(rs[i], c.year)))); }
 }
 function r10(s) { var x = parseFloat(s); return x >= 0.5 && x <= 5 ? Math.round(x * 2) : null; }
 each(t.watched, function (r, c, f) {
  var d = iso(cell(r, c.date)), u = cell(r, c["letterboxd uri"]);
  if (d && d > f._l) f._l = d;
  if (/^https?:\/\/boxd\.it\/[A-Za-z0-9]{1,20}$/.test(u)) f.ext_id = u;
 });
 each(t.diary, function (r, c, f) {
  var d = iso(cell(r, c["watched date"])) || iso(cell(r, c.date)) || "", s = r10(cell(r, c.rating));
  f.watches++;
  if (d > f._w) f._w = d;
  if (s && d >= f._rd) { f._rd = d; f.rating10 = s; }
 });
 each(t.ratings, function (r, c, f) { var s = r10(cell(r, c.rating)); if (s) f.rating10 = s; });
 each(t.reviews, function (r, c, f) {
  var d = iso(cell(r, c["watched date"])) || iso(cell(r, c.date)) || "", v = words(cell(r, c.review));
  if (v && d >= f._vd) { f._vd = d; f.review = v; }
  if (d > f._w) f._w = d;
 });
 each(t.likes, function (r, c, f) { f.liked = true; });
 var items = order.map(function (k) {
  var f = films[k];
  f.date = f._w || f._l || null; f.date_kind = f._w ? "watched" : "logged"; f.watches = Math.max(1, f.watches);
  delete f._w; delete f._l; delete f._rd; delete f._vd;
  return f;
 });
 if (!items.length) throw fail("That export has no films in it yet.");
 return { items: items, stats: { films: items.length, series: 0, rated: items.filter(function (f) { return f.rating10; }).length, reviewed: items.filter(function (f) { return f.review; }).length, left: 0 } };
}
function lbRead(files) {
 var zip = [].filter.call(files, function (f) { return /\.zip$/i.test(f.name) || /zip/.test(f.type); })[0];
 if (zip) {
  return zip.arrayBuffer().then(function (b) {
   var z = unzip(b);
   if (!z.has("watched.csv") && !z.has("diary.csv")) throw fail("That ZIP is not a Letterboxd export. Look for one named letterboxd, then your name and a date.");
   return Promise.all(["watched.csv", "diary.csv", "ratings.csv", "reviews.csv", "likes/films.csv"].map(function (n) { return z.text(n); }))
    .then(function (a) { return lbBuild({ watched: a[0], diary: a[1], ratings: a[2], reviews: a[3], likes: a[4] }); });
  });
 }
 /* the CSVs from an unzipped export: each one is known by its name, or failing that by its columns */
 return Promise.all([].map.call(files, function (f) { return text(f).then(function (t) { return { name: f.name.toLowerCase(), t: t }; }); })).then(function (a) {
  var got = {};
  a.forEach(function (x) {
   var c = cols(csv(x.t.slice(0, 400))[0]);
   if (c.name == null || c["letterboxd uri"] == null) return;
   var kind = /watchlist/.test(x.name) ? null : c.review != null ? "reviews" : c["watched date"] != null ? "diary" : c.rating != null ? "ratings" : /^films|likes/.test(x.name) ? "likes" : "watched";
   if (kind) got[kind] = x.t;
  });
  if (!got.watched && !got.diary && !got.ratings && !got.reviews) throw fail("Those are not Letterboxd files. Add the ZIP as it is, or its watched.csv and diary.csv.");
  return lbBuild(got);
 });
}

/* IMDb: Your ratings, exported. A line without a rating is a watchlist line and stays out; so do episodes and games */
function imRead(files) {
 return Promise.all([].map.call(files, text)).then(function (ts) {
  var items = [], left = 0, seen = {};
  ts.forEach(function (t) {
   var rs = csv(t), c = cols(rs[0]), i, r;
   if (c["const"] == null) throw fail("That CSV is not an IMDb export. It should start with a Const column.");
   var ti = c.title != null ? c.title : c["original title"];
   for (i = 1; i < rs.length && items.length < MAX_LINES; i++) {
    r = rs[i];
    var id = cell(r, c["const"]), title = cell(r, ti);
    if (!title) continue;
    var type = cell(r, c["title type"]).toLowerCase().replace(/[^a-z]/g, ""), rate = parseInt(cell(r, c["your rating"]), 10);
    var kind = /^(movie|tvmovie|short|video|tvspecial|tvshort|)$/.test(type) ? "film" : /^(tvseries|tvminiseries)$/.test(type) ? "series" : null;
    if (!kind || !(rate >= 1 && rate <= 10)) { left++; continue; }
    if (seen[id || title]) continue;
    seen[id || title] = 1;
    items.push({ title: title.slice(0, 300), year: yr(cell(r, c.year)), kind: kind, date: iso(cell(r, c["date rated"])), date_kind: "rated", watches: 1, rating10: rate, liked: false, review: null, ext_id: /^tt\d{5,10}$/.test(id) ? id : null });
   }
  });
  if (!items.length) throw fail(left ? "That file has no rated films in it. On IMDb, export Your ratings." : "That file is empty.");
  return { items: items, stats: { films: items.filter(function (f) { return f.kind === "film"; }).length, series: items.filter(function (f) { return f.kind === "series"; }).length, rated: items.length, reviewed: 0, left: left } };
 });
}

/* Netflix: Viewing activity, "Download all" (Title, Date), or the ViewingActivity.csv of a full account export.
   Episodes fold into their show. The short file writes its dates the way the account's country does, so the order of
   day and month is read from the whole file. */
var SEAS = /^(season|series|part|volume|vol\.?|book|chapter|limited series|collection|miniseries|mini-series)\b/i;
function show(title) { var p = title.split(": "), i; if (p.length >= 3) for (i = 1; i < p.length - 1; i++) if (SEAS.test(p[i]) || p[i].toLowerCase().indexOf(p[0].toLowerCase()) === 0) return p.slice(0, i).join(": "); return null; }
function secs(s) { var m = /^(\d+):(\d{2}):(\d{2})/.exec(s || ""); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : null; }
function dayOrder(raws) {
 var dmy = 0, mdy = 0;
 raws.forEach(function (s) { var m = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/.exec(s); if (!m) return; if (+m[1] > 12) dmy++; else if (+m[2] > 12) mdy++; });
 if (dmy || mdy) return dmy >= mdy ? "dmy" : "mdy";
 return /^(en-US|en-PH|es-US)/i.test(W.navigator.language || "") ? "mdy" : "dmy";
}
function day(s, ord) {
 var m = /^(\d{4})[\/.\-](\d{1,2})[\/.\-](\d{1,2})/.exec(s);
 if (m) return m[1] + "-" + pad(m[2]) + "-" + pad(m[3]);
 m = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/.exec(s);
 if (!m) return null;
 var y = +m[3], dd = ord === "dmy" ? +m[1] : +m[2], mm = ord === "dmy" ? +m[2] : +m[1];
 if (y < 100) y += y <= (new Date().getFullYear() % 100) + 1 ? 2000 : 1900;
 if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return null;
 return y + "-" + pad(mm) + "-" + pad(dd);
}
function nfRead(files, opt) {
 return Promise.all([].map.call(files, text)).then(function (ts) {
  var plays = [], who = {}, raws = [], left = 0;
  ts.forEach(function (t) {
   var rs = csv(t), c = cols(rs[0]), i, r, title;
   if (c["profile name"] != null && c["start time"] != null && c.title != null) {
    for (i = 1; i < rs.length; i++) {
     r = rs[i]; title = cell(r, c.title);
     if (!title) continue;
     if (cell(r, c["supplemental video type"])) { left++; continue; }
     var p = cell(r, c["profile name"]);
     who[p] = 1;
     plays.push({ who: p, title: title.replace(/ \((Episode|Chapter|Part) \d+\)$/i, ""), date: iso(cell(r, c["start time"])), s: secs(cell(r, c.duration)) });
    }
   } else if (c.title != null && c.date != null) {
    for (i = 1; i < rs.length; i++) { r = rs[i]; title = cell(r, c.title); if (!title) continue; var raw = cell(r, c.date); raws.push(raw); plays.push({ who: null, title: title, raw: raw, s: null }); }
   } else throw fail("That CSV is not Netflix viewing activity. It should have Title and Date columns.");
  });
  var people = Object.keys(who);
  if (people.length > 1 && !(opt && opt.profile)) { var e = fail("Which profile is you?"); e.pick = people.slice(0, 8); throw e; }
  if (opt && opt.profile) plays = plays.filter(function (p) { return p.who == null || p.who === opt.profile; });
  var ord = dayOrder(raws), pre = {};
  plays.forEach(function (p) { if (p.raw != null) p.date = day(p.raw, ord); });
  /* a show without season words still repeats its own name: three titles that open with it and run two parts on */
  plays.forEach(function (p) { var q = p.title.split(": "); if (q.length >= 3 && !show(p.title)) (pre[q[0]] = pre[q[0]] || {})[p.title] = 1; });
  var map = {}, order = [];
  plays.forEach(function (p) {
   var q = p.title.split(": "), s = show(p.title);
   if (!s && q.length >= 3 && Object.keys(pre[q[0]] || {}).length >= 3) s = q[0];
   var name = s || p.title, k = (s ? "s|" : "f|") + name.toLowerCase(), f = map[k];
   if (!f) { f = map[k] = { title: name.slice(0, 300), year: null, kind: s ? "series" : "film", date: null, date_kind: "played", watches: 0, rating10: null, liked: false, review: null, ext_id: null, _s: 0, _eps: {}, _days: {}, _timed: false }; order.push(k); }
   if (p.date && (!f.date || p.date > f.date)) f.date = p.date;
   if (p.s != null) { f._timed = true; f._s += p.s; }
   if (s) { if (p.s == null || p.s >= 300) f._eps[p.title] = 1; }
   else if (p.s == null) f.watches++;
   else if (p.s >= 1200) f._days[p.date || "?"] = 1;
  });
  var items = [];
  order.forEach(function (k) {
   var f = map[k];
   if (f.kind === "series") f.watches = Object.keys(f._eps).length;
   else if (f._timed) { if (f._s < 900) { left++; return; } f.watches = Math.max(1, Object.keys(f._days).length); }
   if (f.watches < 1) { left++; return; }
   delete f._s; delete f._eps; delete f._days; delete f._timed;
   if (items.length < MAX_LINES) items.push(f);
  });
  if (!items.length) throw fail("That file has nothing played in it yet.");
  return { items: items, stats: { films: items.filter(function (f) { return f.kind === "film"; }).length, series: items.filter(function (f) { return f.kind === "series"; }).length, rated: 0, reviewed: 0, left: left } };
 });
}

function read(source, files, opt) {
 if (!files || !files.length) return Promise.reject(fail("No file was added."));
 var big = [].some.call(files, function (f) { return f.size > MAX_FILE; });
 if (big) return Promise.reject(fail("That file is larger than an export should be."));
 var go = source === "lb" ? lbRead : source === "im" ? imRead : source === "nf" ? nfRead : null;
 if (!go) return Promise.reject(fail("That source is not one Scenapse reads."));
 return Promise.resolve().then(function () { return go(files, opt); }).catch(function (e) {
  if (e && e.said) throw e;
  throw fail("That file could not be read. Try the export again.");
 });
}
/* what a read found, in the row's own short words */
function say(source, st, saved) {
 var b = [];
 if (source === "lb") { b.push(plural(st.films, "film", "films")); if (st.rated) b.push(num(st.rated) + " rated"); if (st.reviewed) b.push(plural(st.reviewed, "review", "reviews")); }
 else if (source === "im") { b.push(plural(st.films, "rated film", "rated films")); if (st.series) b.push(num(st.series) + " series"); }
 else { b.push(plural(st.films, "film", "films")); if (st.series) b.push(num(st.series) + " series"); }
 var s = b.join(", ");
 if (saved && saved.full) s += ". Your shelf is full, so some stayed out";
 return s;
}
/* the same, from what the server keeps (a row that was brought on an earlier day) */
function sayKept(s) {
 var b = [];
 if (s.source === "lb") { b.push(plural(s.films, "film", "films")); if (s.rated) b.push(num(s.rated) + " rated"); if (s.reviewed) b.push(plural(s.reviewed, "review", "reviews")); }
 else if (s.source === "im") { b.push(plural(s.films - s.series, "rated film", "rated films")); if (s.series) b.push(num(s.series) + " series"); }
 else { b.push(plural(s.films - s.series, "film", "films")); if (s.series) b.push(num(s.series) + " series"); }
 return b.join(", ");
}

/* ---------- keeping them: the account when signed in, this page when not ---------- */
var mem = {}, listeners = [];
function changed() { listeners.forEach(function (f) { try { f(); } catch (e) {} }); }
function line(it) {
 return { title: String(it.title).slice(0, 300), year: it.year || null, kind: it.kind === "series" ? "series" : "film", date: it.date || null, date_kind: it.date ? it.date_kind : null,
  watches: it.watches || 1, rating10: it.rating10 || null, liked: !!it.liked, review: it.review ? String(it.review).slice(0, 6000) : null, ext_id: it.ext_id || null };
}
function save(source, items, step) {
 if (!NAMES[source]) return Promise.reject(fail("That source is not one Scenapse reads."));
 if (!signed()) { mem[source] = items.map(line); changed(); return Promise.resolve({ kept: items.length, added: items.length, updated: 0, full: false, local: true }); }
 var batches = [], cur = [], size = 0;
 items.forEach(function (it) {
  var o = line(it), s = JSON.stringify(o).length;
  if (cur.length >= 200 || (cur.length && size + s > 240000)) { batches.push(cur); cur = []; size = 0; }
  cur.push(o); size += s;
 });
 if (cur.length) batches.push(cur);
 var done = 0, last = null, full = false, i = 0;
 function post(b, tries) {
  return api("/api/me/history", { json: { source: source, items: b } }).catch(function (e) {
   if (e && e.status === 429 && tries < 4) return wait(4000 * (tries + 1)).then(function () { return post(b, tries + 1); });
   throw e;
  });
 }
 function next() {
  if (i >= batches.length) return Promise.resolve(last);
  var b = batches[i];
  return post(b, 0).then(function (r) { last = r; full = full || !!(r && r.full); done += b.length; i++; if (step) step(done, items.length); return next(); });
 }
 return next().then(function (r) { r = r || { kept: 0 }; r.full = full; changed(); return r; }, function (e) { if (done) changed(); throw e; });
}
function forget(source) {
 if (!signed()) { if (source) delete mem[source]; else mem = {}; changed(); return Promise.resolve({ removed: 0, sources: [] }); }
 return api("/api/me/history" + (source ? "?source=" + encodeURIComponent(source) : ""), { method: "DELETE" }).then(function (r) { changed(); return r; });
}
/* the same joining the server does, for lines that live only in this page */
function tkey(t) {
 var s = String(t).normalize ? String(t).normalize("NFKD") : String(t);
 return s.replace(/[̀-ͯ]/g, "").toLowerCase().replace(/&/g, " and ").replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
}
function joinLocal(store) {
 var films = {}, out = [];
 ORDER.forEach(function (src) { (store[src] || []).forEach(function (it) { if (it.year) ((films[tkey(it.title)] = films[tkey(it.title)] || {})[it.year] = (films[tkey(it.title)][it.year] || [])).push({ src: src, it: it }); }); });
 Object.keys(films).forEach(function (k) {
  var by = films[k], ys = Object.keys(by).map(Number).sort(function (a, b) { return a - b; }), i = 0;
  while (i < ys.length - 1) {
   var a = by[ys[i]], b = by[ys[i + 1]], clash = a.some(function (x) { return b.some(function (y) { return y.src === x.src; }); });
   if (ys[i + 1] - ys[i] === 1 && !clash) { by[ys[i]] = a.concat(b); delete by[ys[i + 1]]; ys.splice(i + 1, 1); } else i++;
  }
 });
 ORDER.forEach(function (src) { (store[src] || []).forEach(function (it) {
  if (it.year) return;
  var k = tkey(it.title), by = films[k] = films[k] || {}, ys = Object.keys(by), only = ys.length === 1 ? ys[0] : 0;
  (by[only] = by[only] || []).push({ src: src, it: it });
 }); });
 Object.keys(films).forEach(function (k) { Object.keys(films[k]).forEach(function (y) {
  var rs = films[k][y].slice().sort(function (a, b) { return ORDER.indexOf(a.src) - ORDER.indexOf(b.src); });
  var dated = rs.filter(function (r) { return r.it.date; }).sort(function (a, b) { return a.it.date < b.it.date ? 1 : -1; })[0];
  var rated = rs.filter(function (r) { return r.it.rating10; })[0], rev = rs.filter(function (r) { return r.it.review; })[0], srcs = [];
  rs.forEach(function (r) { if (srcs.indexOf(r.src) < 0) srcs.push(r.src); });
  out.push({ title: rs[0].it.title, year: (rs.filter(function (r) { return r.it.year; })[0] || { it: {} }).it.year || null,
   kind: rs.every(function (r) { return r.it.kind === "series"; }) ? "series" : "film",
   date: dated ? dated.it.date : null, date_kind: dated ? dated.it.date_kind : null,
   watches: Math.max.apply(null, rs.map(function (r) { return r.it.watches || 1; })),
   rating10: rated ? rated.it.rating10 : null, rated_by: rated ? rated.src : null, liked: rs.some(function (r) { return r.it.liked; }),
   sources: srcs, review: rev ? rev.it.review : null, review_by: rev ? rev.src : null });
 }); });
 out.sort(function (a, b) { return (b.date || "") < (a.date || "") ? -1 : (b.date || "") > (a.date || "") ? 1 : a.title.toLowerCase() < b.title.toLowerCase() ? -1 : 1; });
 return out;
}
var SAMPLE = [
 { title: "Parasite", year: 2019, kind: "film", date: "2026-11-02", date_kind: "watched", watches: 2, rating10: 10, rated_by: "lb", liked: true, sources: ["lb", "im"], review_by: "lb", review: "Everything in this film goes up or down a staircase. I only saw it on the walk home." },
 { title: "Past Lives", year: 2023, kind: "film", date: "2026-10-11", date_kind: "watched", watches: 1, rating10: 9, rated_by: "lb", liked: true, sources: ["lb"], review_by: "lb", review: "The longest wait for a taxi in cinema. I did not move until the credits ended." },
 { title: "Arrival", year: 2016, kind: "film", date: "2026-09-20", date_kind: "watched", watches: 3, rating10: 9, rated_by: "lb", liked: false, sources: ["lb", "nf"], review_by: "lb", review: "Cried at the ending, then again once I understood the beginning." },
 { title: "Get Out", year: 2017, kind: "film", date: "2026-08-15", date_kind: "rated", watches: 1, rating10: 8, rated_by: "im", liked: false, sources: ["im"], review_by: null, review: null },
 { title: "Moonlight", year: 2016, kind: "film", date: "2026-07-04", date_kind: "watched", watches: 1, rating10: 10, rated_by: "lb", liked: true, sources: ["lb"], review_by: "lb", review: "Three actors, one person. The diner scene undid me." },
 { title: "Spirited Away", year: 2001, kind: "film", date: "2026-05-23", date_kind: "played", watches: 4, rating10: 9, rated_by: "im", liked: false, sources: ["im", "nf"], review_by: null, review: null },
 { title: "The Grand Budapest Hotel", year: 2014, kind: "film", date: "2026-04-18", date_kind: "played", watches: 2, rating10: null, rated_by: null, liked: false, sources: ["nf"], review_by: null, review: null },
 { title: "Money Heist", year: null, kind: "series", date: "2026-02-08", date_kind: "played", watches: 22, rating10: null, rated_by: null, liked: false, sources: ["nf"], review_by: null, review: null }
];
function sampleSources() { return [{ source: "lb", name: "Letterboxd", films: 4, rated: 4, reviewed: 4, series: 0 }, { source: "im", name: "IMDb", films: 3, rated: 3, reviewed: 0, series: 0 }, { source: "nf", name: "Netflix", films: 4, rated: 0, reviewed: 0, series: 1 }]; }
function cut(all, opt) {
 var q = opt.q ? tkey(opt.q) : "", films = all.filter(function (f) { return (!q || tkey(f.title).indexOf(q) >= 0) && (!opt.source || f.sources.indexOf(opt.source) >= 0); });
 var off = opt.offset || 0, lim = opt.limit || 24;
 return { total: films.length, all: all.length, films: films.slice(off, off + lim), offset: off, more: off + lim < films.length };
}
/* one page of the shelf. sample: these are the sample films (nothing of the viewer's own is here yet) */
function list(opt) {
 opt = opt || {};
 function samples() { var d = cut(SAMPLE, opt); d.sources = sampleSources(); d.sample = true; return d; }
 if (!signed()) {
  var mine = ORDER.some(function (k) { return mem[k] && mem[k].length; });
  if (!mine) return Promise.resolve(samples());
  var d = cut(joinLocal(mem), opt);
  d.sources = ORDER.filter(function (k) { return mem[k] && mem[k].length; }).map(function (k) {
   var a = mem[k]; return { source: k, name: NAMES[k], films: a.length, rated: a.filter(function (f) { return f.rating10; }).length, reviewed: a.filter(function (f) { return f.review; }).length, series: a.filter(function (f) { return f.kind === "series"; }).length };
  });
  d.local = true;
  return Promise.resolve(d);
 }
 var p = [];
 if (opt.q) p.push("q=" + encodeURIComponent(opt.q));
 if (opt.source) p.push("source=" + encodeURIComponent(opt.source));
 if (opt.offset) p.push("offset=" + opt.offset);
 p.push("limit=" + (opt.limit || 24));
 return api("/api/me/history?" + p.join("&")).then(function (d) { if (!d.all && opt.sample !== false) return samples(); return d; });
}

/* ---------- words for one film ---------- */
function when(f, short) {
 if (!f.date) return "";
 var p = f.date.split("-"), d = new Date(+p[0], +p[1] - 1, +p[2]);
 var s = d.toLocaleDateString(undefined, short ? { day: "numeric", month: "short", year: "numeric" } : { day: "numeric", month: "long", year: "numeric" });
 if (short) return s;
 return (f.date_kind === "rated" ? "Rated " : f.date_kind === "played" ? "Played " : f.date_kind === "logged" ? "Added " : "Watched ") + s;
}
function stars(f) {
 if (!f.rating10) return "";
 if (f.rated_by === "im") return f.rating10 + " of 10";
 var w = Math.floor(f.rating10 / 2), h = f.rating10 % 2;
 return (w ? String(w) : "") + (h ? "½" : "") + " of 5";
}
function meta(f) {
 var b = [];
 if (f.year) b.push(String(f.year));
 if (f.kind === "series") b.push(f.watches > 1 ? num(f.watches) + " episodes" : "Series");
 if (f.rating10) b.push("Yours " + stars(f));
 if (f.date) b.push(when(f, true));
 return b.join(" · ");
}

/* ---------- looks ---------- */
var IC = {
 seen: '<svg class="sc-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.4"/><path d="M3.5 3.8v4.6h4.6M12 7.6V12l3 1.9"/></svg>',
 x: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
 find: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>',
 down: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>',
 lb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 3.5h11.500a2 2 0 0 1 2 2v15H7a2 2 0 0 1-2-2z"/><path d="M5 18.500a2 2 0 0 1 2-2h11.500M9 8h6M9 11.500h4"/></svg>',
 im: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.500l2.600 5.300 5.800.8-4.200 4.100 1 5.800L12 16.800l-5.200 2.700 1-5.800-4.200-4.100 5.800-.8z"/></svg>',
 nf: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.500" y="4.500" width="19" height="12.500" rx="2.200"/><path d="M8.500 20h7M10.300 8.300v4.900l4.200-2.450z"/></svg>',
 tr: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19.500 11a7.500 7.500 0 0 0-13.300-4.300L4.500 8.500M4.500 4v4.500H9M4.500 13a7.500 7.500 0 0 0 13.300 4.300l1.700-1.800M19.500 20v-4.500H15"/></svg>'
};
var FILM = 'var(--sc-film,"Big Shoulders Display","Instrument Sans",system-ui,sans-serif)', TXT = 'var(--sc-text,"Instrument Sans",system-ui,sans-serif)', HEAD = 'var(--sc-head,"Bagnard Sans","Instrument Sans",system-ui,sans-serif)';
var CSS = [
 /* Seen before: one row of Your Room, its films open on a press */
 ".hx-row[hidden],.hx-films[hidden]{display:none!important}",
 ".hx-row .hx-rc{align-items:center}",
 ".hx-row .pl{align-self:start;line-height:44px}",
 ".hx-row .hx-films{grid-column:-2/-1}",
 ".hx-tog svg.hx-tc{width:14px;height:14px;transition:transform .2s}",
 ".hx-tog[aria-expanded=\"true\"] svg.hx-tc{transform:rotate(180deg)}",
 ".hx-fc .hx-ft{max-width:22ch;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
 "@media (prefers-reduced-motion:reduce){.hx-tog svg.hx-tc{transition:none}}",
 /* the sheet: a drawer on a desk, a bottom sheet in the hand */
 ".hx{position:fixed;inset:0;z-index:900;--hx-bg:#1B0D0F;--hx-fg:#F3E3E0;--hx-mu:rgba(243,227,224,.72);--hx-ln:rgba(243,227,224,.14);--hx-cd:rgba(243,227,224,.05);--hx-in:#0B0506;--hx-ir:rgba(243,227,224,.26);--hx-b:#F3E3E0;--hx-bf:#7A1422;--hx-sp:#F3E3E0;--hx-bad:#FF9C8A;font:400 15px/1.45 " + TXT + ";color:var(--hx-fg)}",
 ":root.lights .hx{--hx-bg:#FBF2EC;--hx-fg:#2A0A10;--hx-mu:#6E4A43;--hx-ln:rgba(42,10,16,.14);--hx-cd:#FFF9F5;--hx-in:#FFFFFF;--hx-ir:rgba(42,10,16,.24);--hx-b:#7A1422;--hx-bf:#FFFFFF;--hx-sp:#2A0A10;--hx-bad:#A3210F}",
 ".hx[hidden]{display:none}",
 ".hx-scrim{position:absolute;inset:0;background:rgba(8,3,4,.72)}",
 ":root.lights .hx-scrim{background:rgba(42,10,16,.36)}",
 ".hx-sh{position:absolute;top:0;right:0;bottom:0;width:min(520px,100%);display:flex;flex-direction:column;background:var(--hx-bg);box-shadow:-24px 0 60px rgba(0,0,0,.45);transform:translateX(100%);transition:transform .28s cubic-bezier(.2,.8,.2,1)}",
 ".hx.in .hx-sh{transform:none}",
 "@media (max-width:640px){.hx-sh{top:auto;left:0;width:100%;height:calc(100% - env(safe-area-inset-top,0px) - 24px);border-radius:24px 24px 0 0;box-shadow:0 -20px 50px rgba(0,0,0,.45);transform:translateY(100%)}}",
 "@media (prefers-reduced-motion:reduce){.hx-sh{transition:none}}",
 ".hx-hdl{display:none}",
 "@media (max-width:640px){.hx-hdl{display:block;flex:none;width:40px;height:4px;margin:10px auto 0;border-radius:4px;background:var(--hx-ln)}}",
 ".hx-top{flex:none;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:16px 20px 12px}",
 ".hx-tt{margin:0;display:flex;align-items:center;gap:10px;font:700 22px/1.2 " + HEAD + ";letter-spacing:-.01em;color:var(--hx-fg)}",
 ".hx-tt .sc-ic{width:22px;height:22px}",
 ".hx-x{display:grid;place-items:center;width:44px;height:44px;margin:-6px -10px -6px 0;border:0;border-radius:50%;background:none;color:inherit;cursor:pointer}",
 ".hx-x:focus-visible,.hx-b:focus-visible,.hx-f:focus-visible,.hx-chip:focus-visible,.hx-q:focus-visible{outline:2px solid var(--hx-b);outline-offset:2px}",
 ".hx-find{flex:none;padding:0 20px 12px;border-bottom:1px solid var(--hx-ln)}",
 ".hx-qw{position:relative;display:block}",
 ".hx-qw svg{position:absolute;left:14px;top:50%;margin-top:-9px;color:var(--hx-mu);pointer-events:none}",
 ".hx-q{box-sizing:border-box;width:100%;height:48px;padding:0 14px 0 42px;border:0;border-radius:14px;background:var(--hx-in);color:var(--hx-fg);box-shadow:inset 0 0 0 1px var(--hx-ir);font:400 16px/1.2 " + TXT + ";-webkit-appearance:none;appearance:none}",
 ".hx-q::placeholder{color:var(--hx-mu)}",
 ".hx-q::-webkit-search-cancel-button{-webkit-appearance:none}",
 ".hx-chips{display:flex;gap:8px;margin:12px -20px 0;padding:0 20px;overflow-x:auto;scrollbar-width:none}",
 ".hx-chips::-webkit-scrollbar{display:none}",
 ".hx-chip{all:unset;box-sizing:border-box;flex:none;display:inline-flex;align-items:center;gap:6px;height:40px;padding:0 14px;border-radius:99px;font:600 14px/1 " + TXT + ";color:var(--hx-fg);box-shadow:inset 0 0 0 1px var(--hx-ir);cursor:pointer;white-space:nowrap;-webkit-tap-highlight-color:transparent}",
 ".hx-chip i{font-style:normal;font-weight:500;color:var(--hx-mu)}",
 ".hx-chip[aria-pressed=\"true\"]{background:var(--hx-b);color:var(--hx-bf);box-shadow:none}",
 ".hx-chip[aria-pressed=\"true\"] i{color:inherit}",
 "@media (max-width:640px){.hx-chip{height:44px}}",
 ".hx-body{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;padding:8px 20px calc(28px + env(safe-area-inset-bottom,0px))}",
 ".hx-say{margin:14px 0 0;color:var(--hx-mu)}",
 ".hx-list{margin:0;padding:0;list-style:none}",
 ".hx-list li{border-bottom:1px solid var(--hx-ln)}",
 ".hx-f{all:unset;box-sizing:border-box;display:grid;grid-template-columns:minmax(0,1fr) auto auto;align-items:center;column-gap:10px;row-gap:2px;width:100%;min-height:60px;padding:10px 0;cursor:pointer;-webkit-tap-highlight-color:transparent}",
 ".hx-f b{grid-column:1;min-width:0;font:700 21px/1.12 " + FILM + ";letter-spacing:.005em;overflow-wrap:anywhere}",
 ".hx-f small{grid-column:1;color:var(--hx-mu);font:500 13px/1.3 " + TXT + "}",
 ".hx-f .hx-tg{grid-column:2;grid-row:1/3;color:var(--hx-sp)}",
 ".hx-f .hx-cv{grid-column:3;grid-row:1/3;display:grid;place-items:center;width:28px;height:28px;color:var(--hx-mu);transition:transform .2s}",
 ".hx-f[aria-expanded=\"true\"] .hx-cv{transform:rotate(180deg)}",
 ".hx-d{padding:2px 0 18px}",
 ".hx-d[hidden]{display:none}",
 ".hx-d p{margin:0 0 6px;color:var(--hx-mu)}",
 ".hx-d p b{color:var(--hx-fg);font-weight:600}",
 ".hx-rv{margin:12px 0 10px;padding:14px 16px;border-radius:14px;background:var(--hx-cd);box-shadow:inset 0 0 0 1px var(--hx-ln)}",
 ".hx-rv span{display:block;margin:0 0 6px;font:600 13px/1.2 " + TXT + ";color:var(--hx-sp)}",
 ".hx-rv q{display:block;quotes:none;white-space:pre-line;overflow-wrap:anywhere;color:var(--hx-fg);font:400 16px/1.5 " + TXT + "}",
 ".hx-more{display:flex;justify-content:center;margin:16px 0 0}",
 ".hx-b{all:unset;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:0 18px;border-radius:99px;background:var(--hx-b);color:var(--hx-bf);font:600 14.5px/1 " + TXT + ";cursor:pointer;white-space:nowrap;-webkit-tap-highlight-color:transparent}",
 ".hx-b.q{background:none;color:var(--hx-fg);box-shadow:inset 0 0 0 1.5px var(--hx-ir)}",
 ".hx-b[disabled]{opacity:.5;cursor:default}",
 ".hx-h{margin:30px 0 4px;font:700 18px/1.25 " + HEAD + ";color:var(--hx-fg)}",
 ".hx-hp{margin:0 0 12px;color:var(--hx-mu)}",
 ".hx-src{margin:0;padding:0;list-style:none}",
 ".hx-s{padding:14px 16px;border-radius:18px;background:var(--hx-cd);box-shadow:inset 0 0 0 1px var(--hx-ln)}",
 ".hx-s + .hx-s{margin-top:10px}",
 ".hx-s.drag{box-shadow:inset 0 0 0 2px var(--hx-b)}",
 ".hx-sr{display:flex;align-items:center;flex-wrap:wrap;gap:10px 12px}",
 ".hx-sr .hx-si{flex:none;display:grid;place-items:center;width:40px;height:40px;border-radius:50%;box-shadow:inset 0 0 0 1px var(--hx-ir)}",
 ".hx-sr .hx-si svg{width:20px;height:20px}",
 ".hx-sr .hx-st{flex:1 1 150px;min-width:0}",
 ".hx-sr .hx-st b{display:block;font:600 16px/1.25 " + TXT + "}",
 ".hx-sr .hx-st small{display:block;color:var(--hx-mu);font:400 13.5px/1.35 " + TXT + "}",
 ".hx-s.err .hx-st small{color:var(--hx-bad)}",
 ".hx-sr .hx-sa{display:flex;align-items:center;flex-wrap:wrap;gap:8px}",
 ".hx-soon{display:inline-flex;align-items:center;height:28px;padding:0 12px;border-radius:99px;font:600 13px/1 " + TXT + ";color:var(--hx-mu);box-shadow:inset 0 0 0 1px var(--hx-ir)}",
 ".hx-how{margin:12px 0 0;padding:12px 0 0;border-top:1px solid var(--hx-ln);color:var(--hx-mu)}",
 ".hx-how[hidden]{display:none}",
 ".hx-how ol{margin:0 0 8px;padding:0 0 0 20px}",
 ".hx-how li{margin:0 0 4px}",
 ".hx-how b{color:var(--hx-fg);font-weight:600}",
 ".hx-how a{color:var(--hx-fg);font-weight:600;text-decoration:underline;text-underline-offset:3px}",
 ".hx-note{margin:16px 0 0;color:var(--hx-mu);font-size:13.5px}"
].join("\n");
function css() { if (D.getElementById("hx-css")) return; var s = D.createElement("style"); s.id = "hx-css"; s.textContent = CSS; D.head.appendChild(s); }

/* ---------- the sources: where the films come from, bring more, take one away ---------- */
var SRC = [
 { k: "lb", d: "Diary, ratings and reviews.", up: "Add the ZIP", accept: ".zip,.csv,application/zip,application/x-zip-compressed,text/csv,text/comma-separated-values", multi: true,
   how: '<ol><li>On <b>letterboxd.com</b> in a browser, open <b>Settings</b>, then the <b>Data</b> tab.</li><li>Choose <b>Export your data</b>. A ZIP file downloads.</li><li>Add that ZIP here as it is. No need to unzip it.</li></ol><a href="https://letterboxd.com/settings/data/" target="_blank" rel="noopener">Open Letterboxd settings</a>' },
 { k: "im", d: "The films and series you rated.", up: "Add the CSV", accept: ".csv,text/csv,text/comma-separated-values", multi: true,
   how: '<ol><li>On <b>imdb.com</b>, open your profile menu and choose <b>Your ratings</b>.</li><li>Open the menu at the top of the list and choose <b>Export</b>.</li><li>When it is ready, download the CSV from <b>Exports</b> and add it here.</li></ol><a href="https://www.imdb.com/list/ratings" target="_blank" rel="noopener">Open your IMDb ratings</a>' },
 { k: "nf", d: "Everything one profile has played.", up: "Add the CSV", accept: ".csv,text/csv,text/comma-separated-values", multi: true,
   how: '<ol><li>On <b>netflix.com</b> in a browser, open <b>Account</b>, then <b>Profiles</b>, and pick your profile.</li><li>Open <b>Viewing activity</b>, scroll to the bottom and choose <b>Download all</b>.</li><li>Add the CSV here. Each profile has its own file, so add only the one that is you.</li></ol><a href="https://www.netflix.com/viewingactivity" target="_blank" rel="noopener">Open Viewing activity</a>' }
];
function sourcesBlock(host, state) {
 /* state.sources: what is kept now; state.sample: nothing of the viewer's own yet */
 var kept = {};
 if (!state.sample) (state.sources || []).forEach(function (s) { kept[s.source] = s; });
 host.innerHTML = '<ul class="hx-src">' + SRC.map(function (s) {
  var has = kept[s.k];
  return '<li class="hx-s" data-src="' + s.k + '"><div class="hx-sr"><span class="hx-si">' + IC[s.k] + '</span><span class="hx-st"><b>' + NAMES[s.k] + '</b><small data-d="' + esc(s.d) + '">' + esc(has ? sayKept(has) : s.d) + '</small></span>' +
   '<span class="hx-sa">' + (has ? '<button class="hx-b q" type="button" data-act="up">Add a newer file</button><button class="hx-b q" type="button" data-act="rm">Remove</button>'
    : '<button class="hx-b q" type="button" data-act="how" aria-expanded="false">How</button><button class="hx-b" type="button" data-act="up">' + s.up + '</button>') + '</span></div>' +
   '<div class="hx-how" hidden>' + s.how + '</div><input type="file" accept="' + s.accept + '"' + (s.multi ? " multiple" : "") + ' hidden></li>';
 }).join("") +
 '<li class="hx-s"><div class="hx-sr"><span class="hx-si">' + IC.tr + '</span><span class="hx-st"><b>Trakt</b><small>Watched history and ratings.</small></span><span class="hx-sa"><span class="hx-soon">Coming soon</span></span></div></li></ul>' +
 '<p class="hx-note">' + (signed() ? "Your files are read on this device and never uploaded. Only the film lines are kept with your account: title, year, date, your rating and your review. Remove them here any time."
   : "Your files are read on this device and never uploaded. Signed out, nothing is kept: the films show here until you leave this page.") + '</p>';
}
function sourceBusy(li, msg) { li.classList.remove("err"); li.querySelector("small").textContent = msg; [].forEach.call(li.querySelectorAll("button"), function (b) { b.disabled = true; }); }
function sourceErr(li, msg) { li.classList.add("err"); li.querySelector("small").textContent = msg; [].forEach.call(li.querySelectorAll("button"), function (b) { b.disabled = false; }); }
function bringFiles(li, files, opt, after) {
 var k = li.getAttribute("data-src");
 sourceBusy(li, "Reading " + (files.length > 1 ? files.length + " files" : files[0].name) + "...");
 read(k, files, opt).then(function (p) {
  sourceBusy(li, "Keeping " + num(p.items.length) + (p.items.length === 1 ? " line" : " lines") + "...");
  return save(k, p.items, function (a, b) { li.querySelector("small").textContent = "Keeping " + num(a) + " of " + num(b) + "..."; }).then(function () { after(); });
 }).catch(function (e) {
  if (e && e.pick) {
   /* a full Netflix account export holds every profile: the viewer says which one is them */
   var sa = li.querySelector(".hx-sa"); li.classList.remove("err"); li.querySelector("small").textContent = "Which profile is you?"; sa.textContent = "";
   e.pick.forEach(function (name) { var b = D.createElement("button"); b.type = "button"; b.className = "hx-b q"; b.textContent = name; b.onclick = function () { bringFiles(li, files, { profile: name }, after); }; sa.appendChild(b); });
   return;
  }
  sourceErr(li, e && e.said ? e.message : e && e.status === 429 ? "That is a lot at once. Wait a minute and add the file again." : "That did not save. Check your connection and add the file again.");
 });
}
function wireSources(host, after) {
 host.addEventListener("click", function (e) {
  var b = e.target.closest("button[data-act]"); if (!b || b.disabled) return;
  var li = b.closest(".hx-s"), act = b.getAttribute("data-act"), k = li.getAttribute("data-src");
  if (act === "how") { var h = li.querySelector(".hx-how"), on = h.hidden; h.hidden = !on; b.setAttribute("aria-expanded", on ? "true" : "false"); return; }
  if (peek() && W.ScenapsePeek.ask) { W.ScenapsePeek.ask("save"); return; }
  if (act === "up") { li.querySelector("input[type=file]").click(); return; }
  if (act === "rm") {
   if (b.getAttribute("data-sure") !== "1") { b.setAttribute("data-sure", "1"); b.textContent = "Remove " + NAMES[k] + "?"; setTimeout(function () { if (b.isConnected) { b.removeAttribute("data-sure"); b.textContent = "Remove"; } }, 4000); return; }
   sourceBusy(li, "Removing...");
   forget(k).then(function () { after(); }, function () { sourceErr(li, "That did not go through. Try again."); });
  }
 });
 host.addEventListener("change", function (e) {
  var i = e.target; if (!i || i.type !== "file" || !i.files || !i.files.length) return;
  var files = [].slice.call(i.files); i.value = "";
  bringFiles(i.closest(".hx-s"), files, null, after);
 });
 ["dragover", "dragleave", "drop"].forEach(function (ev) {
  host.addEventListener(ev, function (e) {
   var li = e.target.closest && e.target.closest(".hx-s[data-src]"); if (!li) return;
   if (ev !== "dragleave") e.preventDefault();
   li.classList.toggle("drag", ev === "dragover");
   if (ev === "drop" && e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
    if (peek() && W.ScenapsePeek.ask) { W.ScenapsePeek.ask("save"); return; }
    bringFiles(li, [].slice.call(e.dataTransfer.files), null, after);
   }
  });
 });
}

/* ---------- the sheet ---------- */
var root = null, back = null, view = { q: "", source: "", only: "", films: [], total: 0, all: 0, more: false, sample: false, sources: [] }, seq = 0, qTimer = 0;
function buildSheet() {
 if (root) return root;
 css();
 root = D.createElement("div"); root.className = "hx"; root.id = "hx"; root.hidden = true;
 root.innerHTML = '<div class="hx-scrim" data-close></div>' +
  '<div class="hx-sh" role="dialog" aria-modal="true" aria-labelledby="hx-t"><i class="hx-hdl" aria-hidden="true"></i>' +
  '<div class="hx-top"><h2 class="hx-tt" id="hx-t">' + IC.seen + '<span>Seen before</span></h2><button class="hx-x" type="button" data-close aria-label="Close">' + IC.x + '</button></div>' +
  '<div class="hx-find" id="hx-find"><label class="hx-qw">' + IC.find + '<input class="hx-q" id="hx-q" type="search" placeholder="Find a film" aria-label="Find a film" autocomplete="off" enterkeyhint="search"></label><div class="hx-chips" id="hx-chips" role="group" aria-label="Show"></div></div>' +
  '<div class="hx-body" id="hx-body"><p class="hx-say" id="hx-say" role="status" aria-live="polite"></p><ul class="hx-list" id="hx-list"></ul><div class="hx-more" id="hx-more" hidden><button class="hx-b q" type="button" id="hx-mb">Show more</button></div>' +
  '<h3 class="hx-h" id="hx-sh">Where they come from</h3><p class="hx-hp" id="hx-sp"></p><div id="hx-src"></div></div></div>';
 D.body.appendChild(root);
 root.addEventListener("click", function (e) {
  if (e.target.closest("[data-close]")) { shut(); return; }
  var chip = e.target.closest(".hx-chip");
  if (chip) { view.source = chip.getAttribute("data-s") || ""; view.only = chip.getAttribute("data-o") || ""; load(true); return; }
  var f = e.target.closest(".hx-f");
  if (f) { var d = f.parentNode.querySelector(".hx-d"), on = d.hidden; d.hidden = !on; f.setAttribute("aria-expanded", on ? "true" : "false"); }
 });
 root.addEventListener("keydown", function (e) {
  if (e.key === "Escape") { e.preventDefault(); shut(); return; }
  if (e.key !== "Tab") return;
  var f = [].filter.call(root.querySelectorAll("button,a[href],input"), function (x) { return !x.disabled && x.offsetParent !== null && x.type !== "file"; });
  if (!f.length) return;
  if (e.shiftKey && D.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
  else if (!e.shiftKey && D.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
 });
 D.getElementById("hx-q").addEventListener("input", function () { var v = this.value.trim(); clearTimeout(qTimer); qTimer = setTimeout(function () { if (v !== view.q) { view.q = v; load(true); } }, 220); });
 D.getElementById("hx-mb").addEventListener("click", function () { load(false); });
 wireSources(D.getElementById("hx-src"), function () { view.q = ""; view.source = ""; view.only = ""; D.getElementById("hx-q").value = ""; load(true); });
 return root;
}
function filmRow(f, sample) {
 var bits = [];
 if (f.date) bits.push("<p><b>" + esc(when(f)) + "</b>" + (f.kind === "series" ? (f.watches > 1 ? ", " + num(f.watches) + " episodes" : "") : f.watches > 1 ? ", seen " + num(f.watches) + " times" : "") + "</p>");
 else if (f.kind === "series" && f.watches > 1) bits.push("<p><b>" + num(f.watches) + " episodes</b></p>");
 if (f.rating10) bits.push("<p>You gave it <b>" + stars(f) + "</b> on " + esc(NAMES[f.rated_by] || "") + (f.liked ? ", and a like" : "") + "</p>");
 else if (f.liked) bits.push("<p>You liked it on Letterboxd</p>");
 if (f.review) bits.push('<div class="hx-rv"><span>Spoken, on ' + esc(NAMES[f.review_by] || "Letterboxd") + '</span><q>' + esc(f.review) + '</q></div>');
 bits.push("<p>From " + esc(names(f.sources)) + ". " + (f.kind === "series" ? "" : f.review ? "Watch it again WIREd and the Unspoken joins what you said." : "Watch it again WIREd and it becomes a cassette.") + "</p>");
 return '<li><button class="hx-f" type="button" aria-expanded="false"><b>' + esc(f.title) + '</b><small>' + esc(meta(f)) + '</small>' +
  (f.review ? '<span class="hx-tg">Spoken</span>' : sample && signed() ? '<span class="hx-tg smp">Sample</span>' : "<span></span>") + '<span class="hx-cv">' + IC.down + '</span></button><div class="hx-d" hidden>' + bits.join("") + '</div></li>';
}
function chips() {
 var h = D.getElementById("hx-chips"), b = [], cur = view.only ? "o:" + view.only : view.source ? "s:" + view.source : "";
 function chip(id, attr, label, n) { b.push('<button class="hx-chip" type="button" ' + attr + ' aria-pressed="' + (cur === id ? "true" : "false") + '">' + label + (n != null ? " <i>" + num(n) + "</i>" : "") + "</button>"); }
 chip("", "", "All", view.all);
 (view.sources || []).forEach(function (s) { chip("s:" + s.source, 'data-s="' + s.source + '"', NAMES[s.source], null); });
 h.innerHTML = b.join("");
 h.hidden = (view.sources || []).length < 2;
}
function load(fresh) {
 var my = ++seq, list0 = D.getElementById("hx-list"), say0 = D.getElementById("hx-say");
 var off = fresh ? 0 : view.films.length;
 list({ q: view.q, source: view.source, offset: off, limit: 40 }).then(function (d) {
  if (my !== seq) return;
  view.films = fresh ? d.films : view.films.concat(d.films);
  view.total = d.total; view.all = d.all; view.more = d.more; view.sample = !!d.sample; view.sources = d.sources || []; view.local = !!d.local;
  var html = d.films.map(function (f) { return filmRow(f, view.sample); }).join("");
  if (fresh) { list0.innerHTML = html; D.getElementById("hx-body").scrollTop = 0; } else list0.insertAdjacentHTML("beforeend", html);
  D.getElementById("hx-more").hidden = !d.more;
  say0.textContent = view.sample ? (signed() ? "Nothing of yours is here yet. These are sample films, so you can see how yours will sit." : "Sample films. Bring your own below and they take this place.")
   : !d.total ? (view.q ? "Nothing under that name." : "Nothing here yet.")
   : view.q || view.source ? plural(d.total, "film", "films") + " of " + num(d.all)
   : things(d) + " you saw before Scenapse" + (view.local ? ", kept in this page only" : "");
  D.getElementById("hx-find").hidden = !view.q && !view.source && d.all < 9;
  chips();
  if (fresh || !D.getElementById("hx-src").firstChild) {
   sourcesBlock(D.getElementById("hx-src"), { sources: view.sources, sample: view.sample });
   D.getElementById("hx-sh").textContent = view.sample ? "Bring your own" : "Where they come from";
   D.getElementById("hx-sp").textContent = view.sample ? "Add a file from any of these. Your own films take the place of the samples." : "Add a newer file and it tops up what is here. Nothing is doubled.";
  }
  if (pendingFocus) { var want = pendingFocus; pendingFocus = null; focusFilm(want); }
 }, function (e) {
  if (my !== seq) return;
  say0.textContent = e && e.status === 401 ? "Sign in again to see your films." : "Your films could not be read just now. Try again in a minute.";
 });
}
var pendingFocus = null;
function focusFilm(want) {
 var rows = root.querySelectorAll(".hx-f"), i;
 for (i = 0; i < view.films.length && i < rows.length; i++) {
  if (view.films[i].title === want.title && (view.films[i].year || null) === (want.year || null)) {
   rows[i].click();
   try { rows[i].scrollIntoView({ block: "start" }); rows[i].focus({ preventScroll: true }); } catch (e) {}
   return;
  }
 }
}
function open(opt) {
 opt = opt || {};
 buildSheet();
 back = D.activeElement;
 view.q = ""; view.source = ""; view.only = ""; D.getElementById("hx-q").value = "";
 pendingFocus = opt.film || null;
 root.hidden = false;
 void root.offsetWidth;
 root.classList.add("in");
 load(true);
 setTimeout(function () {
  if (!root || root.hidden) return;
  if (opt.sources) { try { D.getElementById("hx-sh").scrollIntoView({ block: "start" }); } catch (e) {} }
  if (!pendingFocus) { try { root.querySelector(".hx-x").focus({ preventScroll: true }); } catch (e) {} }
 }, 320);
}
function shut() {
 if (!root || root.hidden) return;
 root.classList.remove("in");
 setTimeout(function () { if (root && !root.classList.contains("in")) root.hidden = true; }, 300);
 if (back && back.focus && D.contains(back)) { try { back.focus({ preventScroll: true }); } catch (e) {} }
}

/* ---------- the shelf in the Room ---------- */
var sec = null;
/* "27 films", or "27 films and series" when a source brought series too */
function things(d) { var ser = (d.sources || []).some(function (s) { return s.series > 0; }); return num(d.all) + (ser ? " films and series" : d.all === 1 ? " film" : " films"); }
var CHEV = '<svg class="hx-tc" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9.5l6 6 6-6"/></svg>';
function drawShelf(d) {
 if (!sec) return;
 var own = !d.sample, n = d.all, srcs = (d.sources || []).map(function (s) { return s.source; });
 var chips = sec.querySelector(".hx-rc"), films = sec.querySelector(".hx-films"), open_ = !films.hidden;
 var note = own ? "The films you saw before Scenapse, from " + names(srcs) + (d.local ? ". Kept in this page only." : ". What you wrote about them is their Spoken.")
  : signed() ? "Sample films, so you can see how this reads. Bring your own from Letterboxd, IMDb or Netflix and they take this place."
  : "The films you saw before Scenapse sit here, with what you said about them. Bring them from Letterboxd, IMDb or Netflix.";
 chips.innerHTML = '<button class="sc-chip chp hx-tog" type="button" aria-expanded="' + (open_ ? "true" : "false") + '" aria-controls="hx-films">' + IC.seen + '<span>' + esc(own ? things(d) : num(d.films.length) + " films") + '</span>' + CHEV + '</button>'
  + (!own && signed() ? '<span class="sc-tag sc-smp hx-smp">Sample</span>' : "")
  + '<button class="sc-chip chp add hx-add" type="button">+ ' + (own ? "Add a file" : "Bring your films") + '</button>'
  + '<button type="button" class="sc-i" data-i-title="Seen before" aria-label="About Seen before" data-i="' + esc(note) + '"></button>';
 films.innerHTML = d.films.slice(0, 8).map(function (f, i) {
  return '<button class="sc-chip chp hx-fc" type="button" data-i="' + i + '" aria-pressed="' + (f.review ? "true" : "false") + '"><span class="hx-ft">' + esc(f.title) + '</span>' + (f.year ? '<span class="st">' + esc(f.year) + '</span>' : "") + (f.review ? '<span class="dv">Spoken</span>' : "") + '</button>';
 }).join("") + (own && n > 8 ? '<button class="sc-chip chp add hx-more" type="button">All ' + num(n) + '</button>' : "");
 sec._films = d.films;
 sec._own = own;
 sec.hidden = false;
}

function refreshShelf() { if (!sec) return; list({ limit: 8 }).then(drawShelf, function () { if (!sec._films) sec.hidden = true; }); }
function shelf() {
 if (sec || !D.body) return;
 var strip = D.querySelector("#you .pstrip");
 if (!strip) return;
 css();
 sec = D.createElement("div"); sec.className = "prow hx-row"; sec.id = "seenbefore"; sec.hidden = true;
 sec.innerHTML = '<span class="pl">Seen before</span><div class="chips hx-rc"></div><div class="chips hx-films" id="hx-films" hidden></div>';
 var rows = strip.querySelectorAll(".prow"), last = rows[rows.length - 1];
 if (last) strip.insertBefore(sec, last.nextSibling); else strip.appendChild(sec);
 sec.addEventListener("click", function (e) {
  if (e.target.closest(".sc-i")) return;
  var t = e.target.closest(".hx-tog"), f = e.target.closest(".hx-fc");
  if (t) { var films = sec.querySelector(".hx-films"), on = films.hidden; films.hidden = !on; t.setAttribute("aria-expanded", on ? "true" : "false"); }
  else if (f) { var m = (sec._films || [])[+f.getAttribute("data-i")]; open({ film: m ? { title: m.title, year: m.year } : null }); }
  else if (e.target.closest(".hx-add")) open({ sources: true });
  else if (e.target.closest(".hx-more")) open({});
 });
 listeners.push(refreshShelf);
 refreshShelf();
}

/* Escape closes the sheet wherever the focus went (a removed key leaves it on the page) */
D.addEventListener("keydown", function (e) { if (e.key === "Escape" && !e.defaultPrevented && root && !root.hidden && root.classList.contains("in")) { e.preventDefault(); shut(); } });
W.ScenapseHistory = { NAMES: NAMES, signed: signed, read: read, save: save, forget: forget, list: list, say: say, sayKept: sayKept, open: open, close: shut, shelf: shelf,
 onChange: function (f) { listeners.push(f); } };

/* the Room draws its shelf once the page is there (and once the live data has said who is signed in) */
if (/(^|\/)room(\.html)?$/.test(location.pathname) || D.getElementById("racksec")) {
 var start = function () { var L = W.ScenapseLive; if (L && L.signed && L.ready) L.ready(shelf); else shelf(); };
 if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", start); else start();
}
})(window);
