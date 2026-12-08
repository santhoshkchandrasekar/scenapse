/* Scenapse · phones: swipe sideways to change tabs, Room, House, Booth, in that order.
   The page follows the finger. Past a third of the screen (or a quick flick) it leaves and the next tab comes in
   from the side it was pulled from; short of that it settles back. The change itself is the same one the tab
   keys make (tabs.js), so history, the kept-alive page and the Booth's own view all behave as they do on a tap.
   A swipe is left alone when it starts on something that moves sideways by itself (a row that scrolls, a cassette
   that turns, a slider, a text field), inside an open sheet, or within 24 px of a screen edge (the system's own
   back gesture). Desktop and tablets are untouched. */
(function () {
"use strict";
var W = window, D = document, R = D.documentElement;
var PH = W.matchMedia("(max-width:860px) and (pointer:coarse)"), RM = W.matchMedia("(prefers-reduced-motion:reduce)");
var ORDER = ["room", "house", "booth"], BOOTH = /^#(booth|ask|mixtapes|mix-[\w-]+|call|call-[\w-]+|critique-[\w-]+|critique|saved)$/;
var HOUSE = /(^|\/)house\.html$/.test(location.pathname);
function key() { return !HOUSE ? "room" : ((D.body && D.body.dataset.view) || (BOOTH.test(location.hash) ? "booth" : "house")); }
function sheet() { return D.getElementById("wrap") || D.querySelector("main.hb") || D.querySelector("main"); }
function other() { try { var f = D.getElementById("sc-tab"); if (f && f.contentWindow && f.contentWindow !== W) return f.contentWindow; if (W.name === "sc-tab" && W.parent !== W) return W.parent; } catch (e) {} return null; }

/* does this touch belong to something else? */
function taken(el) {
 if (R.classList.contains("sc-more-on") || R.style.overflow === "hidden" || (D.body && D.body.style.overflow === "hidden")) return true;
 for (var n = el; n && n.nodeType === 1 && n !== D.body && n !== R; n = n.parentElement) {
  var t = n.tagName;
  if (t === "INPUT" || t === "TEXTAREA" || t === "SELECT" || t === "CANVAS" || t === "VIDEO" || t === "IFRAME" || n.isContentEditable) return true;
  if (n.hasAttribute("data-noswipe") || n.getAttribute("role") === "dialog" || n.getAttribute("role") === "slider" || n.getAttribute("aria-modal") === "true" || n.hasAttribute("draggable")) return true;
  var cs = getComputedStyle(n), ta = cs.touchAction || "auto";
  if (ta !== "auto" && ta !== "manipulation" && !/pan-x/.test(ta)) return true;           /* it handles sideways drags itself */
  if (/(auto|scroll)/.test(cs.overflowX) && n.scrollWidth > n.clientWidth + 4) return true; /* a row that scrolls sideways */
  if (cs.position === "fixed" && n.id !== "wrap") return true;                             /* bars, sheets and overlays */
 }
 return false;
}

var g = null;
function place(dx, live) {
 var el = g.el, w = g.w;
 el.style.transition = live ? "none" : "transform .22s cubic-bezier(.2,.8,.2,1),opacity .22s ease";
 el.style.transform = dx ? "translate3d(" + dx.toFixed(1) + "px,0,0)" : "";
 el.style.opacity = dx ? String(Math.max(.25, 1 - Math.abs(dx) / w * .75)) : "";
}
function clear(el) { el.style.transition = ""; el.style.transform = ""; el.style.opacity = ""; el.style.willChange = ""; }
function enter(dir) {
 var el = sheet(); if (!el || RM.matches || !el.animate) return;
 clear(el);
 try { el.animate([{ transform: "translate3d(" + (dir * W.innerWidth * .42).toFixed(0) + "px,0,0)", opacity: .2 }, { transform: "translate3d(0,0,0)", opacity: 1 }], { duration: 300, easing: "cubic-bezier(.2,.8,.2,1)" }); } catch (e) {}
}
W.__scSwipeIn = enter;
function go(k, dir) {
 var a = D.querySelector('.sc-tabs a[data-k="' + k + '"]'), el = g ? g.el : sheet(), same = HOUSE && k !== "room";
 if (!a) { if (el) clear(el); return; }
 if (!same) {
  try { sessionStorage.setItem("sc-swipe-in", dir + ":" + Date.now()); } catch (e) {}
  var o = other(); try { if (o && o.__scSwipeIn) o.__scSwipeIn(dir); } catch (e) {}
 }
 a.click();
 if (same) { W.scrollTo(0, 0); enter(dir); }
 else setTimeout(function () { if (el) clear(el); try { sessionStorage.removeItem("sc-swipe-in"); } catch (e) {} }, 450);
}
function start(e) {
 if (g || !PH.matches || e.touches.length !== 1 || W.__scAsleep) return;
 var t = e.touches[0], w = W.innerWidth;
 if (t.clientX < 24 || t.clientX > w - 24) return;
 var el = sheet(); if (!el || taken(e.target)) return;
 var i = ORDER.indexOf(key()); if (i < 0) return;
 g = { el: el, w: w, x: t.clientX, y: t.clientY, t: Date.now(), i: i, lock: 0, dx: 0, lx: t.clientX, lt: Date.now(), v: 0 };
}
function move(e) {
 if (!g) return;
 if (e.touches.length !== 1) { end(true); return; }
 var t = e.touches[0], dx = t.clientX - g.x, dy = t.clientY - g.y, now = Date.now();
 if (!g.lock) {
  if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) { g = null; return; }
  if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
  g.lock = 1; g.el.style.willChange = "transform,opacity"; g.x = t.clientX - (dx > 0 ? 12 : -12); dx = t.clientX - g.x;
 }
 if (e.cancelable) e.preventDefault();
 var has = dx < 0 ? g.i < ORDER.length - 1 : g.i > 0;
 if (!has) dx *= .22;                       /* nothing on that side: it gives a little and comes back */
 if (now > g.lt) g.v = (t.clientX - g.lx) / (now - g.lt);
 g.lx = t.clientX; g.lt = now; g.dx = dx; g.has = has;
 if (RM.matches) return;
 place(dx, true);
}
function end(cancel) {
 if (!g) return;
 var s = g; if (!s.lock) { g = null; return; }
 var dx = s.dx, far = Math.abs(dx) > s.w * .3 || (Math.abs(s.v) > .45 && Math.abs(dx) > 36 && (s.v < 0) === (dx < 0));
 if (cancel === true || !s.has || !far) { if (!RM.matches) place(0, false); setTimeout(function () { clear(s.el); }, 240); g = null; return; }
 var dir = dx < 0 ? 1 : -1, k = ORDER[s.i + dir];
 if (RM.matches) { g = null; go(k, dir); return; }
 s.el.style.transition = "transform .16s ease-out,opacity .16s ease-out"; s.el.style.transform = "translate3d(" + (-dir * s.w) + "px,0,0)"; s.el.style.opacity = "0";
 setTimeout(function () { go(k, dir); g = null; }, 150);
}
D.addEventListener("touchstart", start, { passive: true });
D.addEventListener("touchmove", move, { passive: false });
D.addEventListener("touchend", function () { end(false); }, { passive: true });
D.addEventListener("touchcancel", function () { end(true); }, { passive: true });
/* a swipe that had to load the next page: it still comes in from its side */
try {
 var m = /^(-?1):(\d+)$/.exec(sessionStorage.getItem("sc-swipe-in") || "");
 if (m && Date.now() - +m[2] < 4000 && W.name !== "sc-tab") { sessionStorage.removeItem("sc-swipe-in"); var run = function () { enter(+m[1]); }; if (W.ScenapseLoader && W.ScenapseLoader.ready) run(); else addEventListener("sc:ready", run, { once: true }); }
} catch (e) {}
})();
