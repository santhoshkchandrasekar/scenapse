/* Scenapse Room: the CritAIque card above the Rack on phones (APP-54).
   One sentence about the viewer, and under it the count that backs it, drawn with the films' own posters:
   lit where it happened, faded where it did not. A count inside one film is that film's poster and "5 of 6" in the film font.
   Data: the sample page carries its own; a signed-in Rack takes the line the agents wrote (live-lines.js sets ins.__line,
   contract in backend/AI.md). The card shows only where the page's older line would show, so every rule that hides that line
   (no Watch yet, a sample shown in a signed-in Rack, a clean page) hides this card too. One tap opens CritAIque on the Rack. */
(function (W) {
"use strict";
var D = document, R = D.documentElement;
var MARK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="9.5" cy="11" r="5.2"/><circle cx="13.5" cy="11" r="5.2"/><path d="M17.6 15.4 21 19"/></svg>';
var SAMPLE = { line: "Songs hold you longer than anything else.", key: "Songs", count: { n: 3, of: 4, what: "films" }, on: ["whiplash", "rockon", "lalaland"], off: ["almost"] };
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
function poster(id) {
 var r = D.querySelector('#rack .spine[data-id="' + String(id).replace(/[^\w-]/g, "") + '"]'), p = r && r.querySelector(".rk-po"), u = p ? p.style.backgroundImage : "";
 return /^url\(/.test(u) ? u : "";
}
/* what the card draws, from the line the agents wrote */
function fromLine(ln) {
 var on = [], off = [];
 (ln.evidence || []).forEach(function (e) { var id = e && e.watch_id ? "lw" + e.watch_id : ""; if (id && on.indexOf(id) < 0) on.push(id); });
 (ln.missed || []).forEach(function (w) { var id = "lw" + w; if (on.indexOf(id) < 0 && off.indexOf(id) < 0) off.push(id); });
 var c = ln.count && ln.count.n > 0 && ln.count.of >= ln.count.n ? ln.count : null;
 return { line: String(ln.line || ""), key: ln.key || "", count: c, on: on, off: off, stat: ln.stat, unit: ln.unit };
}
function html(d) {
 var line = esc(d.line), k = d.key ? esc(d.key) : "";
 if (k && line.indexOf(k) >= 0) line = line.replace(k, "<em>" + k + "</em>");
 var c = d.count, films = c && d.on.length === c.n && d.on.length + d.off.length <= 6;
 var on = d.on.slice(0, films ? 6 : 3), off = films ? d.off.slice(0, c.of - c.n) : [], ps = "";
 on.forEach(function (id) { var u = poster(id); if (u) ps += '<i style="background-image:' + esc(u) + '"></i>'; });
 off.forEach(function (id) { var u = poster(id); if (u) ps += '<i class="off" style="background-image:' + esc(u) + '"></i>'; });
 var tail = "";
 if (c && films) tail = '<span class="i2-cap">' + c.n + " of " + c.of + " " + esc(c.what) + "</span>";
 else if (c) tail = '<span class="i2-ct">' + c.n + "<u>of " + c.of + "</u><small>" + esc(c.what) + "</small></span>";
 else if (d.stat != null && String(d.stat).trim() !== "") tail = '<span class="i2-cap">' + esc(d.stat) + (d.unit ? " " + esc(d.unit) : "") + "</span>";
 return '<span class="i2-top">' + MARK + '<span>Crit<i>AI</i>que</span><b aria-hidden="true">\u2192</b></span>' +
  '<span class="i2-line">' + line + "</span>" +
  (ps || tail ? '<span class="i2-proof">' + (ps ? '<span class="i2-ps" aria-hidden="true">' + ps + "</span>" : "") + tail + "</span>" : "");
}
function say(d) {
 var c = d.count, t = d.line;
 if (c) t += " " + c.n + " of " + c.of + " " + c.what + ".";
 return t + " Ask CritAIque about your Rack";
}
var card = null, last = "";
function draw() {
 var ins = D.querySelector("#racksec .insight"), rack = D.getElementById("rack");
 if (!ins || !rack) return;
 R.classList.add("i2");
 if (!card) {
  card = D.createElement("button"); card.type = "button"; card.id = "ins2";
  card.addEventListener("click", function () { (W.__scNav || function (u) { location.href = u; })("house.html#critique"); });
  ins.parentNode.insertBefore(card, ins);
 }
 var live = R.classList.contains("lvl") || R.classList.contains("lvl-none"), d = null;
 if (live) { if (ins.__line) d = fromLine(ins.__line); }
 else if (!(W.ScenapseLive && W.ScenapseLive.signed)) d = SAMPLE;
 var cs = getComputedStyle(ins), show = !!d && !!d.line && !ins.hidden && cs.display !== "none";
 if (show) { var h = html(d); if (h !== last) { card.innerHTML = h; last = h; card.setAttribute("aria-label", say(d)); } }
 card.classList.toggle("i2-on", show);
}
var tm = 0;
function soon() { clearTimeout(tm); tm = setTimeout(draw, 30); }
function start() {
 draw();
 if (W.MutationObserver) {
  var mo = new MutationObserver(soon), ins = D.querySelector("#racksec .insight"), rack = D.getElementById("rack");
  mo.observe(R, { attributes: true, attributeFilter: ["class"] });
  if (ins) mo.observe(ins, { attributes: true, attributeFilter: ["hidden", "class", "style"] });
  if (rack) mo.observe(rack, { childList: true });
 }
 D.addEventListener("scenapse-insight", soon);
 D.addEventListener("scenapse-palette", soon);
 W.addEventListener("pageshow", soon);
 [300, 1200, 3000].forEach(function (t) { setTimeout(draw, t); });
}
if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", start); else start();
})(window);
