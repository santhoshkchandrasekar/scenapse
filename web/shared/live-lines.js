/* Scenapse live lines: the agents' one line above the Rack (Room) and the lines of each real Splice (House),
   for a signed-in viewer with a real Rack. Contract: backend/AI.md, "Room and House".
     Room:  GET /api/rack/line -> {status, watches, line: {line, stat, unit} | null}. With one Watch the line is that
            Watch's playback.rack_line. No line (too few Watches, withheld, off): the place stays empty, never the sample.
            Signed in with no real Watch at all (a sample Watch kept in this browser does not count): empty as well.
     House: GET /api/splices/{id}/lines -> {status, lines: {headline, syncs: [{at, line}], asyncs: [{at, line}]}}.
   Sample mode (no token) never reaches this file's work.
   Cache: localStorage "scenapse-lines:<server>", so a page draws the last known lines at once and corrects itself after. */
(function (W) {
"use strict";
var L = W.ScenapseLive, D = document, R = D.documentElement;
if (!L || !L.server) return;
var KEY = "scenapse-lines:" + L.server(), C = {};
try { C = JSON.parse(W.localStorage.getItem(KEY) || "{}") || {}; } catch (e) { C = {}; }
if (!C.sp) C.sp = {};
function keep() { try { W.localStorage.setItem(KEY, JSON.stringify(C)); } catch (e) {} }
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
function has(v) { return v != null && String(v).trim() !== ""; }
function recs() { var WS = W.ScenapseWatches; try { return WS ? WS.list().filter(function (w) { return /^lw\d+$/.test(w.id); }) : []; } catch (e) { return []; } }
function css() {
 if (D.getElementById("lvl-css")) return;
 var st = D.createElement("style"); st.id = "lvl-css"; st.textContent =
  ".lvl-st,.lvl-ln{display:flex;align-items:baseline;gap:8px;margin:4px 0 20px;font:500 15px/1.4 \"Instrument Sans\",system-ui,sans-serif;color:var(--a-mut,rgba(243,227,224,.72))}" +
  ".lvl-ln{font-weight:600;font-size:17px;color:var(--a-fg,#F3E3E0)}" +
  "html.lvl #racksec#racksec#racksec .insight .ap-pr{display:none!important}html.lvl #racksec .insight.insight[hidden]{display:none!important}" +
  "#lv-spl li{align-items:flex-start}#lv-spl li>a{align-self:center}" +
  "#lv-spl .lvl-h{font:500 15px/1.4 \"Instrument Sans\",system-ui,sans-serif;overflow-wrap:anywhere}" +
  "#lv-spl .lvl-tag{font:500 13px/1.35 \"Instrument Sans\",system-ui,sans-serif;opacity:.72}" +
  "#lv-spl .lvl-r{display:grid;grid-template-columns:auto auto 1fr;gap:0 8px;align-items:baseline;font:400 13px/1.45 \"Instrument Sans\",system-ui,sans-serif}" +
  "#lv-spl .lvl-r b{font:600 12px/1.45 \"Instrument Sans\",system-ui,sans-serif;opacity:.72}#lv-spl .lvl-r i{font-style:normal;font-variant-numeric:tabular-nums;opacity:.72}" +
  "#lv-spl .lvl-left{display:block;margin-top:6px}" +
  "#lv-spl .lvl-w{font:400 13px/1.35 \"Instrument Sans\",system-ui,sans-serif;opacity:.72}";
 D.head.appendChild(st);
}

/* ---------- Room: the one line above the Rack ---------- */
var WAIT = { queued: 1 };
/* a signed-in viewer with no real Watch has no line of their own: the sample line never stands in for one (APP-34).
   A sample Watch kept in this browser is not grounds for a line either. */
function roomNone(on) {
 if (on && !D.getElementById("lvl-none-css")) { var st = D.createElement("style"); st.id = "lvl-none-css"; st.textContent = "html.lvl-none #racksec#racksec#racksec .insight.insight.insight{display:none!important}"; D.head.appendChild(st); }
 R.classList.toggle("lvl-none", !!on);
}
function roomDraw() {
 var ins = D.querySelector("#racksec .insight"), own = recs().length;
 roomNone(!!ins && !own && !!L.signed);
 if (!ins || !own) return false;   /* no real Watch: signed out the page is the sample, signed in the place stays empty */
 css(); R.classList.add("lvl");
 var it = ins.querySelector(".ins-t"), st = C.room || {}, ln = st.line && has(st.line.line) ? st.line : null;
 var old = D.getElementById("lvl-room"); if (old) old.remove();
 if (ln && has(ln.stat) && it) {
  /* the card the Room already has: number, what it counts, and the line */
  it.dataset.stat = String(ln.stat); it.dataset.unit = has(ln.unit) ? String(ln.unit) : ""; it.dataset.line = String(ln.line); it.textContent = String(ln.line);
  ins.__line = ln; ins.hidden = false; try { D.dispatchEvent(new CustomEvent("scenapse-insight")); } catch (e) {} return true;
 }
 ins.hidden = true;
 var p = null;
 if (ln) { p = D.createElement("p"); p.className = "lvl-ln"; p.textContent = String(ln.line); }
 else if (WAIT[st.status]) { p = D.createElement("p"); p.className = "lvl-st"; p.textContent = "Reading your Rack"; }
 if (p) { p.id = "lvl-room"; ins.parentNode.insertBefore(p, ins); }
 return true;
}
function roomCap() {
 /* the card's caption counted the sample's four Watches */
 var ins = D.querySelector("#racksec .insight"); if (!ins || !W.MutationObserver) return;
 var want = 'Crit<b class="ai">AI</b>que, from your Rack';
 var fix = function () { var c = ins.querySelector(".ap-cap"); if (c && c.innerHTML !== want) c.innerHTML = want; };
 fix(); new MutationObserver(fix).observe(ins, { childList: true, subtree: true });
}
var roomN = 0;
function roomPull() {
 var shown = JSON.stringify((C.room && C.room.line) || null);
 return L.api("/api/rack/line").then(function (s) {
  var one = recs();
  if (s && s.status === "too_few" && !s.line && one.length === 1) {
   var wid = +String(one[0].id).slice(2);
   return L.api("/api/watches/" + wid + "/reelview").then(function (v) { var rl = v && v.playback && v.playback.rack_line; return { status: rl ? "ready" : "too_few", watches: 1, line: rl || null }; }, function () { return s; });
  }
  return s;
 }).then(function (s) {
  if (!s) return;
  var line = s.status === "withheld" ? null : (s.line || null);
  C.room = { status: s.status, watches: s.watches, line: line }; keep();
  var now = JSON.stringify(line), card = line && has(line.stat);
  if (now !== shown && card) {
   /* the card is built once by the page: a new line for it means one reload */
   var k = "scenapse-lines-rl", seen = ""; try { seen = W.sessionStorage.getItem(k) || ""; } catch (x) {}
   if (seen !== now) { try { W.sessionStorage.setItem(k, now); } catch (x) {} location.reload(); return; }
  }
  roomDraw();
  if (WAIT[s.status] && roomN++ < 12) setTimeout(roomPull, 5000);
 }, function () { /* any error: the place stays as it is */ });
}

/* ---------- House: each real Splice's lines ---------- */
var STATE = { recording: "Still recording", queued: "Your Splice is being built. Everyone gets it together.", building: "Your Splice is being built. Everyone gets it together.", no_scenes: "No scene map for this film yet" };
function spliceOf(li) { var a = li.querySelector('a[href*="cassette.html#lw"]'), m = a && /#(lw\d+)/.exec(a.getAttribute("href")), r = m && L.rec ? L.rec(m[1]) : null; return r && r.live ? r.live.splice : null; }
function spliceHtml(st) {
 if (!st) return "";
 var l = st.lines || {}, h = "", hd = l.headline;
 if (hd && has(hd.line)) h += '<span class="lvl-h">' + esc(hd.line) + "</span>" + (has(hd.stat) ? '<span class="lvl-tag">' + esc(hd.stat) + (has(hd.unit) ? " " + esc(hd.unit) : "") + "</span>" : "");
 var row = function (name) { return function (x) { return x && has(x.line) ? '<span class="lvl-r"><b>' + name + "</b><i>" + esc(has(x.at) ? x.at : "") + "</i><span>" + esc(x.line) + "</span></span>" : ""; }; };
 h += (l.syncs || []).map(row("Sync")).join("") + (l.asyncs || []).map(row("Async")).join("");
 if (!h && STATE[st.status]) h = '<span class="lvl-w">' + STATE[st.status] + "</span>";
 /* someone came off this Splice: the ones still on it are told here, once for each person */
 (st.left || []).forEach(function (g) { if (g && has(g.name)) h += '<span class="lvl-w lvl-left">' + esc(g.name) + " left this Splice." + (g.dropped > 0 ? " The Syncs and Asyncs that named " + esc(g.name) + " went too." : "") + "</span>"; });
 return h;
}
function spliceDraw(li, sid) {
 var t = li.querySelector(".lv-t"); if (!t) return;
 [].slice.call(t.querySelectorAll(".lvl-h,.lvl-tag,.lvl-r,.lvl-w,.lvl-rel")).forEach(function (e) { e.remove(); });
 var st = C.sp[sid], h = spliceHtml(st); if (h) t.insertAdjacentHTML("beforeend", h);
 /* the host can let everyone have it now; otherwise it is released when all are ready, or 30 minutes after the film */
 if (st && st.status === "building" && hostOf(li)) {
  var b = D.createElement("button"); b.type = "button"; b.className = "lvl-rel"; b.textContent = "Release now";
  b.style.cssText = "display:inline-block;margin:8px 0 0;padding:8px 16px;border-radius:999px;border:1px solid currentColor;background:none;color:inherit;font:600 14px/1.2 \"Instrument Sans\",system-ui,sans-serif;cursor:pointer";
  b.onclick = function (e) { e.preventDefault(); e.stopPropagation(); b.disabled = true; b.textContent = "Releasing";
   L.api("/api/splices/" + sid + "/release", { method: "POST" }).then(function () { tries[sid] = 0; splicePull(sid); }, function (er) { b.disabled = false; b.textContent = er && er.status === 409 ? "The film is still running" : "Try again"; }); };
  t.appendChild(b);
 }
}
function hostOf(li) { var a = li.querySelector('a[href*="cassette.html#lw"]'), m = a && /#(lw\d+)/.exec(a.getAttribute("href")), r = m && L.rec ? L.rec(m[1]) : null; return !!(r && r.live && r.live.host); }
var asked = {}, tries = {};
function splicePull(sid) {
 L.api("/api/splices/" + sid + "/lines").then(function (s) {
  if (!s) return;
  C.sp[sid] = { status: s.status, lines: s.lines || null, left: (C.sp[sid] || {}).left || null }; keep(); houseDraw(true);
  if ((s.status === "queued" || s.status === "recording" || s.status === "building") && (tries[sid] = (tries[sid] || 0) + 1) < (s.status === "building" ? 80 : 12)) setTimeout(function () { splicePull(sid); }, s.status === "queued" ? 5000 : 30000);
 }, function () {});
}
function leftPull(sid) {
 L.api("/api/splices/" + sid + "/left").then(function (s) {
  var l = s && s.left && s.left.length ? s.left : null; if (!C.sp[sid] && !l) return;
  C.sp[sid] = C.sp[sid] || { status: null, lines: null }; C.sp[sid].left = l; keep(); houseDraw(true);
 }, function () { /* an older server: no note */ });
}
function houseDraw(noPull) {
 /* the House card (house.html, ScenapseHouse) reads each Splice's lines through state() and is told when they change */
 var H = W.ScenapseHouse, real = H && H.sids ? H.sids() : [];
 if (real.length) {
  real.forEach(function (sid) { if (!noPull && !asked[sid]) { asked[sid] = 1; L.ready(function () { splicePull(sid); leftPull(sid); }); } });
  if (noPull && H.lines) H.lines();
  return;
 }
 var ul = D.getElementById("lv-spl"); if (!ul) return;
 css();
 [].slice.call(ul.children).forEach(function (li) {
  var sid = spliceOf(li); if (!sid) return;
  spliceDraw(li, sid);
  if (!noPull && !asked[sid]) { asked[sid] = 1; L.ready(function () { splicePull(sid); leftPull(sid); }); }
 });
}

var path = location.pathname;
if (/(^|\/)house(\.html)?$/.test(path)) {
 var start = function () {
  houseDraw();
  /* live.js redraws its list when the Rack arrives: dress the new one too */
  var host = D.getElementById("splices");
  if (host && W.MutationObserver) new MutationObserver(function (ms) { for (var i = 0; i < ms.length; i++) for (var j = 0; j < ms[i].addedNodes.length; j++) if (ms[i].addedNodes[j].id === "lv-spl") { houseDraw(); return; } }).observe(host, { childList: true, subtree: true });
 };
 if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", function () { setTimeout(start, 0); }); else setTimeout(start, 0);
} else if (!/(^|\/)cassette(\.html)?$/.test(path)) {
 if (roomDraw()) { if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", roomCap); else roomCap(); L.ready(roomPull); }
 else L.ready(function () { if (recs().length && roomDraw()) { roomCap(); roomPull(); } });
}
W.ScenapseLiveLines = { room: roomDraw, house: houseDraw,
 state: function (sid) { return C.sp[sid] || null; },
 release: function (sid) { return L.api("/api/splices/" + sid + "/release", { method: "POST" }).then(function () { tries[sid] = 0; splicePull(sid); }); } };
})(window);
