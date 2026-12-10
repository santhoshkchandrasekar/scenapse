/* Scenapse · phones: swipe sideways to change tabs, Room, House, Booth, in that order.
   A clear sideways swipe (about a quarter of the screen, or a quick flick) changes the tab at once and the new
   one fades in; anything shorter does nothing. The page itself never moves sideways. The change itself is the same one the tab
   keys make (tabs.js), so history, the kept-alive page and the Booth's own view all behave as they do on a tap.
   A swipe is left alone when it starts on something that moves sideways by itself (a row that scrolls, a cassette
   that turns, a slider, a text field), inside an open sheet, or within 24 px of a screen edge (the system's own
   back gesture). Desktop and tablets are untouched. */
(function () {
"use strict";
var W = window, D = document, R = D.documentElement;
var PH = W.matchMedia("(max-width:860px) and (pointer:coarse)"), RM = W.matchMedia("(prefers-reduced-motion:reduce)");
var ORDER = ["room", "house", "booth"], BOOTH = /^#(booth|ask|mixtapes|mix-[\w-]+|call|call-[\w-]+|critique-[\w-]+|critique|saved)$/;
var HOUSE = /(^|\/)house(\.html)?$/.test(location.pathname);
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

/* Nothing on the page moves sideways with the finger. A page pushed off to the side widens the document on Android,
   and the fixed bars and every row then lay themselves out against that wider page: the half state seen on a Samsung.
   So the swipe is only read; when it is clearly a swipe the tab changes at once and the new one fades in, in place. */
var g = null;
function clear(el) { el.style.transition = ""; el.style.transform = ""; el.style.opacity = ""; el.style.willChange = ""; }
function enter() {
 var el = sheet(); if (!el) return;
 clear(el); if (RM.matches || !el.animate) return;
 try { el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: "ease-out" }); } catch (e) {}
}
W.__scSwipeIn = enter;
function go(k, dir) {
 var a = D.querySelector('.sc-tabs a[data-k="' + k + '"]'), same = HOUSE && k !== "room";
 if (!a) return;
 if (!same) {
  try { sessionStorage.setItem("sc-swipe-in", dir + ":" + Date.now()); } catch (e) {}
  var o = other(); try { if (o && o.__scSwipeIn) o.__scSwipeIn(dir); } catch (e) {}
 }
 a.click();
 if (same) { W.scrollTo(0, 0); enter(); }
 else setTimeout(function () { try { sessionStorage.removeItem("sc-swipe-in"); } catch (e) {} }, 450);
}
function start(e) {
 if (g || !PH.matches || e.touches.length !== 1 || W.__scAsleep) return;
 var t = e.touches[0], w = W.innerWidth;
 if (t.clientX < 24 || t.clientX > w - 24) return;
 if (!sheet() || taken(e.target)) return;
 var i = ORDER.indexOf(key()); if (i < 0) return;
 g = { w: w, x: t.clientX, y: t.clientY, i: i, lock: 0, dx: 0, lx: t.clientX, lt: Date.now(), v: 0 };
}
function move(e) {
 if (!g) return;
 if (e.touches.length !== 1) { g = null; return; }
 var t = e.touches[0], dx = t.clientX - g.x, dy = t.clientY - g.y, now = Date.now();
 if (!g.lock) {
  if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) { g = null; return; }
  if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
  g.lock = 1;
 }
 if (e.cancelable) e.preventDefault();      /* it is a sideways swipe: the page does not also scroll */
 if (now > g.lt) g.v = (t.clientX - g.lx) / (now - g.lt);
 g.lx = t.clientX; g.lt = now; g.dx = dx;
}
function end(cancel) {
 if (!g) return;
 var s = g; g = null; if (!s.lock || cancel === true) return;
 var dx = s.dx, has = dx < 0 ? s.i < ORDER.length - 1 : s.i > 0;
 var far = Math.abs(dx) > Math.min(110, s.w * .28) || (Math.abs(s.v) > .4 && Math.abs(dx) > 40 && (s.v < 0) === (dx < 0));
 if (!has || !far) return;
 var dir = dx < 0 ? 1 : -1; go(ORDER[s.i + dir], dir);
}
/* belt and braces: on phones nothing may widen the page sideways */
try { var st = D.createElement("style"); st.textContent = "@media (max-width:860px) and (pointer:coarse){html{overflow-x:clip}}"; (D.head || R).appendChild(st); var sh = sheet(); if (sh) clear(sh); } catch (e) {}
D.addEventListener("touchstart", start, { passive: true });
D.addEventListener("touchmove", move, { passive: false });
D.addEventListener("touchend", function () { end(false); }, { passive: true });
D.addEventListener("touchcancel", function () { end(true); }, { passive: true });
/* a swipe that had to load the next page: it still comes in from its side */
try {
 var m = /^(-?1):(\d+)$/.exec(sessionStorage.getItem("sc-swipe-in") || "");
 if (m && Date.now() - +m[2] < 4000 && W.name !== "sc-tab") { sessionStorage.removeItem("sc-swipe-in"); var run = function () { enter(); }; if (W.ScenapseLoader && W.ScenapseLoader.ready) run(); else addEventListener("sc:ready", run, { once: true }); }
} catch (e) {}
})();
