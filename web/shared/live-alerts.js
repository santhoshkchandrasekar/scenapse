/* Scenapse · the Rack alert for a signed-in viewer.
   GET /api/alerts -> {alerts: [{id, kind: reelview_ready | splice_ready, watch_id, splice_id, title, at_ms}], count}.
   One mark per built thing: on its cassette in the Rack or its Splice in the House, and on the Room or House tab.
   Opening the cassette clears it everywhere (POST /api/alerts/seen {watch_id} or {splice_id}). Nothing here ever
   asks twice or reminds: Scenapse speaks only when it is opened. Sample pages are left as they are. */
(function (W) {
"use strict";
var D = W.document, L = W.ScenapseLive;
if (!L || !L.ready || !L.api) return;
var WORD = { reelview_ready: "REelVIEW ready", splice_ready: "Splice ready" }, list = [], t = 0;
function css() {
 if (D.getElementById("lal-css")) return;
 var st = D.createElement("style"); st.id = "lal-css";
 st.textContent = ".lal-tag{display:inline-flex;align-items:center;gap:8px;margin-left:12px;padding:4px 12px;border-radius:999px;background:#F3E3E0;color:#3A0D12;font:600 13px/1.4 \"Instrument Sans\",system-ui,sans-serif;white-space:nowrap;vertical-align:middle}" +
  ".lal-tag::before{content:\"\";width:8px;height:8px;border-radius:50%;background:#C8202A}" +
  ".spine .lal-tag{position:absolute;right:16px;top:8px;margin:0;z-index:2}" +
  "@media (max-width:840px){.spine .lal-tag{top:50%;right:12px;transform:translateY(-50%)}.spine:has(>.lal-tag)>:nth-last-child(2){visibility:hidden}}" +
  ".h-spine:has(>.lal-tag){position:relative}.h-spine>.lal-tag{position:absolute;right:8px;top:8px;margin:0;padding:0;gap:0;width:10px;height:10px;font-size:0;line-height:0;background:#FF9A6B;box-shadow:0 0 0 2px rgba(0,0,0,.35)}.h-spine>.lal-tag::before{content:none}" +
  ".sc-tabs a .lal-dot{position:absolute;right:8px;top:8px;width:8px;height:8px;border-radius:50%;background:#FF9A6B;box-shadow:0 0 0 2px rgba(0,0,0,.35)}";
 D.head.appendChild(st);
}
function tag(k) { var s = D.createElement("span"); s.className = "lal-tag"; s.textContent = WORD[k]; return s; }
function here() { var m = /#lw(\d+)/.exec(location.hash); return m && /(^|\/)cassette(\.html)?$/.test(location.pathname) ? +m[1] : null; }
function draw() {
 css();
 [].slice.call(D.querySelectorAll(".lal-tag,.lal-dot")).forEach(function (e) { e.remove(); });
 var room = 0, house = 0;
 list.forEach(function (a) {
  if (!WORD[a.kind]) return;
  if (a.kind === "splice_ready") house++; else room++;
  var id = a.watch_id != null ? "lw" + a.watch_id : null, sp = D.querySelector('.spine[data-id="' + id + '"]');
  if (id && sp && a.kind === "reelview_ready") sp.appendChild(tag(a.kind));
  if (a.kind === "splice_ready") [].slice.call(D.querySelectorAll('#lv-spl li a[href*="cassette.html#lw"]')).forEach(function (l) {
   var m = /#(lw\d+)/.exec(l.getAttribute("href")), r = m && L.rec ? L.rec(m[1]) : null;
   if (r && r.live && r.live.splice === a.splice_id && !l.parentNode.querySelector(".lal-tag")) { var h = l.parentNode.querySelector(".lv-t") || l.parentNode; h.appendChild(tag(a.kind)); }
  });
  /* the House card: the Splice's own tab carries a small mark, named for a screen reader */
  if (a.kind === "splice_ready") [].slice.call(D.querySelectorAll('#h-rack .h-spine[data-id^="lw"]')).forEach(function (b) {
   var r = L.rec ? L.rec(b.getAttribute("data-id")) : null;
   if (r && r.live && r.live.splice === a.splice_id && !b.querySelector(".lal-tag")) { var g = tag(a.kind); g.setAttribute("role", "img"); g.setAttribute("aria-label", WORD[a.kind]); b.appendChild(g); }
  });
 });
 var dot = function (k, n) { var e = D.querySelector('.sc-tabs a[data-k="' + k + '"]'); if (e && n) { var i = D.createElement("i"); i.className = "lal-dot"; i.setAttribute("role", "img"); i.setAttribute("aria-label", n === 1 ? "1 new" : n + " new"); e.appendChild(i); } };
 dot("room", room); dot("house", house);
}
function seen() {
 var wid = here(); if (!wid) return Promise.resolve();
 var r = L.rec ? L.rec("lw" + wid) : null, sid = r && r.live ? r.live.splice : null, jobs = [];
 list.forEach(function (a) {
  if (a.watch_id === wid && a.kind === "reelview_ready") jobs.push(L.api("/api/alerts/seen", { json: { watch_id: wid } }));
  else if (sid && a.splice_id === sid && a.kind === "splice_ready") jobs.push(L.api("/api/alerts/seen", { json: { splice_id: sid } }));
 });
 if (!jobs.length) return Promise.resolve();
 return Promise.all(jobs).then(function (x) { var last = x[x.length - 1]; if (last && last.alerts) list = last.alerts; }, function () {});
}
function pull() {
 clearTimeout(t);
 L.api("/api/alerts").then(function (d) { list = (d && d.alerts) || []; return seen(); }, function () {}).then(function () {
  draw();
  if (!D.hidden) t = setTimeout(pull, 45000);
 });
}
function start() {
 pull();
 D.addEventListener("visibilitychange", function () { if (!D.hidden) pull(); });
 /* the Rack and the House list are drawn after the server answers: dress the new ones too */
 var mo = 0, host = D.getElementById("racksec") || D.getElementById("splices");
 if (host && W.MutationObserver) new MutationObserver(function (m) {
  for (var i = 0; i < m.length; i++) { var n = m[i].addedNodes; for (var j = 0; j < n.length; j++) if (n[j].nodeType === 1 && !/lal-/.test(n[j].className || "")) { clearTimeout(mo); mo = setTimeout(draw, 120); return; } }
 }).observe(host, { childList: true, subtree: true });
}
L.ready(function () { if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", start); else start(); });
W.ScenapseLiveAlerts = { pull: pull };
})(window);
