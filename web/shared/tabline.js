/* Scenapse · a line for each page, riding the phone tab bar (APP-39, Dec 22 2026).
   Room "Your Space and Films", House "Couch and Cinema", Booth "Review your REelVIEWs": a small tab in the bar's own
   colour that rises above the bar. It sits flush with the bar's left edge in the Room, in the centre in the House and
   flush with the right edge in the Booth, and it travels with the lit pill when the tab changes.
   The pill glides too: one white pill element that moves from tab to tab (the lit tab's own highlight is switched off),
   and the new tab's word arrives with it. Movement is transform only, started in the same frame as the tab change.
   The phone apps keep the House behind the Room in a frame (shared/tabs.js) and each page draws its own bar, so a page
   that comes into view starts its line and pill where the last page left them (sessionStorage "sc-tl-x", "sc-tl-hl").
   Phones (html.ap, shared/app-phone.js): the line rises above the bottom bar. Laptops (html.ad, shared/app-desk.js): the
   tabs sit in the middle of the top bar, so the line hangs under the bar in the bar's own colour, always under the
   middle of the tabs (his word, Dec 22 2026); only the pill travels there. The line fades once the page scrolls and returns at the top. */
(function () {
"use strict";
var W = window, D = document, R = D.documentElement;
var LINES = { room: "Your Space and Films", house: "Couch and Cinema", booth: "Review your REelVIEWs" };
var EASE = "cubic-bezier(.22,.8,.24,1)", RISE = 26;
var css = D.createElement("style"); css.id = "tl-css";
css.textContent = [
 /* the line: its lower half runs down behind the bar, so at an edge its outer side meets the bar's rounded end as one shape */
 "html.tl .tl-cap{position:fixed;z-index:60;left:0;bottom:calc(var(--tabb) + var(--tabh) - " + RISE + "px);box-sizing:border-box;height:" + (RISE * 2) + "px;max-width:calc(100vw - 96px);margin:0;padding:0 14px;border-radius:14px 14px 0 0;background:var(--lo-float,#321112);color:#FFB08E;font:italic 400 15.5px/" + RISE + "px 'Instrument Serif',Georgia,serif;letter-spacing:.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none;transform:translate3d(var(--tl-x,0px),0,0);will-change:transform;transition:opacity .35s ease,transform .5s " + EASE + "}",
 ":root.lights.tl .tl-cap{background:#7A1422;color:#FFD9C8}",
 "html.tl .tl-cap.tl-gone{opacity:0;transform:translate3d(var(--tl-x,0px),8px,0)}",
 /* laptops: the line hangs from the top bar */
 "html.tl.ad .tl-cap{bottom:auto;top:var(--tl-top,56px);height:28px;max-width:none;padding:0 16px;border-radius:0 0 13px 13px;background:var(--tl-bg,#130102);color:var(--tl-ink,#FFB08E);font-size:16.5px;line-height:26px}",
 "html.tl.ad .tl-cap.tl-gone{transform:translate3d(var(--tl-x,0px),-8px,0)}",
 "html.tl.ad .sc-tabs{position:relative}",
 /* wherever the bar steps away, the line goes with it */
 "html.tl.ap-you .tl-cap,html.tl.ap-mix .tl-cap,html.tl.ap-call .tl-cap,html.tl.apx-w-splice .tl-cap,html.tl.apx-w-world .tl-cap,html.tl.apx-w-ask .tl-cap,html.tl.apx-ddon .tl-cap{visibility:hidden}",
 "html.tl.imm-ui .tl-cap{opacity:0;translate:0 140%}",
 /* the pill */
 "html.tl .sc-tabs .tl-hl{position:absolute;left:0;top:0;height:100%;border-radius:999px;background:#F3E3E0;box-shadow:0 1px 0 rgba(255,255,255,.5) inset,0 6px 14px -8px rgba(0,0,0,.7);pointer-events:none;transform:translate3d(var(--tl-hx,0px),var(--tl-hy,0px),0);will-change:transform,width;transition:transform .5s " + EASE + ",width .5s " + EASE + "}",
 "html.tl .sc-tabs a{position:relative;z-index:1}",
 "html.tl .sc-tabs a[aria-current=page]{background:transparent!important;box-shadow:none!important}",
 "html.tl .sc-tabs.tl-go a[aria-current=page]>*{animation:tl-word .5s ease both}",
 "@keyframes tl-word{0%,40%{opacity:0}100%{opacity:1}}",
 "@media (prefers-reduced-motion:reduce){html.tl .tl-cap,html.tl .sc-tabs .tl-hl{transition:none}html.tl .sc-tabs.tl-go a[aria-current=page]>*{animation:none}}"
].join("\n");

var cap = null, hl = null, tb = null, was = null, goT = 0;
function framed() { try { return W.name === "sc-tab" && W.parent !== W && !!W.parent.document; } catch (e) { return false; } }
/* is this page the one on screen (the Room stands behind the frame while the House or Booth shows) */
function vis() { try { var f = framed(), on = (f ? W.parent.document : D).documentElement.classList.contains("sc-tabon"); return f ? on : !on; } catch (e) { return true; } }
function mem(k, v) { try { if (v === undefined) return W.sessionStorage.getItem(k); W.sessionStorage.setItem(k, v); } catch (e) {} return null; }
function jump(e, fn) { e.style.transition = "none"; fn(); void e.offsetWidth; e.style.transition = ""; }
function lit() { return tb && tb.querySelector('a[aria-current="page"]'); }
var capW = 0;
function capPut(x) { cap.style.setProperty("--tl-x", x + "px"); }
/* laptops: the line takes the top bar's colour and hangs from its lower edge; ink that reads on that colour */
function desk() {
 if (!R.classList.contains("ad") || !cap) return; var bar = tb.closest("header") || tb.parentNode, c = W.getComputedStyle(bar).backgroundColor, m = /(\d+)[, ]+(\d+)[, ]+(\d+)/.exec(c || "");
 cap.style.setProperty("--tl-top", Math.round(bar.getBoundingClientRect().bottom) + "px"); if (!m) return;
 cap.style.setProperty("--tl-bg", c); cap.style.setProperty("--tl-ink", (+m[1] * 299 + +m[2] * 587 + +m[3] * 114) / 1000 > 150 ? "#8A1A2C" : "#FFB08E");
}
function hlPut(g) { hl.style.setProperty("--tl-hx", g[0] + "px"); hl.style.setProperty("--tl-hy", g[1] + "px"); hl.style.width = g[2] + "px"; hl.style.height = g[3] + "px"; }

/* where the line and the pill belong on this page right now */
function want() {
 var a = lit(), k = a && a.getAttribute("data-k"), t = k && LINES[k]; if (!t) return null;
 if (cap.textContent !== t) cap.textContent = t;
 var r = tb.getBoundingClientRect(), q = a.getBoundingClientRect(), cw = cap.offsetWidth; capW = cw;
 var mid = R.classList.contains("ad"), x = Math.round(!mid && k === "room" ? r.left : !mid && k === "booth" ? r.right - cw : (r.left + r.right) / 2 - cw / 2);   /* laptops: always under the middle of the tabs */
 return { x: x, cw: cw, hl: [Math.round(q.left - r.left - tb.clientLeft), Math.round(q.top - r.top - tb.clientTop), Math.round(q.width), Math.round(q.height)] };
}
/* put both in place. from: start where the last page on screen left them, then glide. still: no movement at all */
function place(from, still) {
 if (!cap || !tb) return; var w = want();
 if (!w) { cap.hidden = true; hl.hidden = true; return; }
 cap.hidden = false; hl.hidden = false;
 var moved = false;
 if (from) {
  var px = mem("sc-tl-x"), ph = (mem("sc-tl-hl") || "").split(",");
  if (px !== null && px !== "" && +px !== w.x) { var fx = Math.max(0, Math.min(R.clientWidth - w.cw, +px)); jump(cap, function () { capPut(fx); }); moved = true; }
  if (ph.length === 4 && +ph[0] !== w.hl[0]) { jump(hl, function () { hlPut([+ph[0], +ph[1], +ph[2], +ph[3]]); }); moved = true; }
 }
 if (still) { jump(cap, function () { capPut(w.x); }); jump(hl, function () { hlPut(w.hl); }); }
 else { capPut(w.x); hlPut(w.hl); }
 if (vis()) { mem("sc-tl-x", w.x); mem("sc-tl-hl", w.hl.join(",")); }
 return moved;
}
/* the new tab's word arrives with the pill */
function word() { if (!tb) return; tb.classList.remove("tl-go"); void tb.offsetWidth; tb.classList.add("tl-go"); clearTimeout(goT); goT = setTimeout(function () { if (tb) tb.classList.remove("tl-go"); }, 560); }

function build() {
 if (cap || !(R.classList.contains("ap") || R.classList.contains("ad"))) return !!cap;
 tb = D.querySelector(".sc-tabs"); if (!tb || !tb.querySelector("a[data-k]")) { tb = null; return false; }
 (D.head || R).appendChild(css);
 cap = D.createElement("p"); cap.className = "tl-cap"; cap.setAttribute("aria-hidden", "true");   /* the tabs already carry their names */
 hl = D.createElement("i"); hl.className = "tl-hl"; hl.setAttribute("aria-hidden", "true");
 tb.parentNode.insertBefore(cap, tb); tb.insertBefore(hl, tb.firstChild);
 R.classList.add("tl");
 desk();
 place(false, true); was = vis(); if (was && place(true)) word();
 try {
  /* the lit tab changes on this page (House and Booth share one page), or this page comes into view or steps behind
     the other. Coming into view, both start where the last page left them, whichever notice arrives first */
  var last = (lit() || tb).getAttribute("data-k"), turn = function () { var a = lit(), k = a && a.getAttribute("data-k"), v = vis(); desk(); if (v === was && k === last) return; var from = v && was === false; was = v; last = k; if (!v) return; place(from); word(); };
  new MutationObserver(turn).observe(tb, { attributes: true, attributeFilter: ["aria-current"], subtree: true });
  new MutationObserver(turn).observe(framed() ? W.parent.document.documentElement : R, { attributes: true, attributeFilter: ["class"] });
 } catch (e) {}
 /* a real change of size re-places both at once; a resize event with the same size (pages fire them to re-measure) must not cut a glide short */
 var vw = W.innerWidth, vh = W.innerHeight;
 /* laptops: a scrollbar arriving moves the tabs without a resize; keep the line under them */
 if (R.classList.contains("ad") && W.ResizeObserver) { var rw = R.clientWidth; try { new ResizeObserver(function () { if (R.clientWidth === rw) return; rw = R.clientWidth; place(false, true); }).observe(R); } catch (e) {} }
 W.addEventListener("resize", function () { if (W.innerWidth === vw && W.innerHeight === vh) return; vw = W.innerWidth; vh = W.innerHeight; desk(); place(false, true); });
 /* the serif can arrive after the first paint and change the line's width: whenever the width is not the one last
    measured, both are put in place again */
 if (W.ResizeObserver) { try { new ResizeObserver(function () { if (cap.offsetWidth !== capW) place(false, true); }).observe(cap); } catch (e) {} }
 else if (D.fonts && D.fonts.ready) D.fonts.ready.then(function () { if (cap.offsetWidth !== capW) place(false, true); });
 /* the line fades as the page scrolls and returns at the top */
 W.addEventListener("scroll", function () { var y = W.scrollY || 0; if (y > 24) cap.classList.add("tl-gone"); else if (y <= 8) cap.classList.remove("tl-gone"); }, { passive: true });
 return true;
}
/* shared/app-phone.js sets html.ap and shared/app-desk.js html.ad when they start; wait for one and for the bar */
function go() { if (build()) return; var n = 0, t = setInterval(function () { if (build() || ++n > 40) clearInterval(t); }, 150); }
if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", go); else go();
W.ScenapseTabLine = { place: function () { place(false, true); } };
})();
