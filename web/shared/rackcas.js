/* Scenapse · the Rack's cassettes (APP-45, Dec 24 2026). Look: shared/rackcas.css. Loaded by room.html after shared/bin.js.
   - Each cassette's window holds the Watch's own Reel (ReelMini), drawn when the cassette comes near the screen.
   - One tap or click opens a cassette (room.html asks eat() first, so a drag or a tap that closes the keys opens nothing).
   - Phones and tablets (under 1101 px): a drag to the left, a hold, or the Left arrow key lets the cassette's tail give way
     to its keys: CritAIque, Splice (a Splice Watch only) and Delete (a cassette of the Viewer's own only, shared/bin.js
     asks first). A tap anywhere else, Escape, or a drag back closes them. One cassette is open at a time.
   - The first time a Rack with a cassette is seen on a device, the top cassette leans out once (localStorage
     "scenapse-rk-hint").
   - A sideways drag that starts on a cassette is the cassette's (data-noswipe, shared/swipe.js): it never changes the tab.
   - A film left unfinished (data-left, APP-53): its keys are Continue, "It didn't work for me" and Delete. Continue opens
     the WIRE up window for that Watch (cont), so the film's page opens where it was left and the same cassette carries
     on. "It didn't work for me" opens the Introspect for the part that was seen, after which it is a cassette like any.
   ScenapseRack = { eat(row), out(row), shut(), cont(id) } */
(function () {
"use strict";
var W = window, D = document, rack = D.getElementById("rack");
if (!rack) return;
var wide = W.matchMedia("(min-width:1101px)"), calm = W.matchMedia("(prefers-reduced-motion:reduce)");
var BIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 7h15M9.5 7V5.2a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1V7M6.5 7l.8 11.3a1.6 1.6 0 0 0 1.6 1.5h6.2a1.6 1.6 0 0 0 1.6-1.5L17.5 7M10.2 10.8v5.4M13.8 10.8v5.4"/></svg>';
function ic(n) { return W.ScenapseKit && W.ScenapseKit.icon ? W.ScenapseKit.icon(n) : ""; }
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
function name(r) { var s = r.querySelector("strong"); return s ? s.textContent : ""; }
function nav(u) { try { if (W.ScenapseKit && W.ScenapseKit.setFrom) W.ScenapseKit.setFrom("room"); } catch (e) {} (W.__scNav || function (x) { location.href = x; })(u); }
function rows() { return [].slice.call(rack.querySelectorAll(".spine")); }
function mine(r) { try { return !!(W.ScenapseBin && W.ScenapseBin.mine(r.getAttribute("data-id"))); } catch (e) { return false; } }

/* ---------- the Reel in each cassette's window ---------- */
var io = W.IntersectionObserver ? new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); reel(e.target); } }); }, { rootMargin: "300px 0px" }) : null;
function reel(r) {
 var w = r.querySelector(".rk-win"); if (!w || w.firstChild || !W.ReelMini) return;
 try { W.ReelMini.mount(w, { film: r.getAttribute("data-id"), kind: r.getAttribute("data-kind"), focus: "both", frame: "reels", theme: "dark", px: 150 }); } catch (e) {}
}
function dress(r) { if (r.__rk) return; r.__rk = 1; r.setAttribute("data-noswipe", ""); if (io) io.observe(r); else reel(r); }
rows().forEach(dress);
new MutationObserver(function () { rows().forEach(dress); if (cur && (!rack.contains(cur) || cur.hidden)) shut(true); }).observe(rack, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });

/* ---------- the keys behind a cassette ---------- */
var tray = D.createElement("div"); tray.className = "rk-tray"; tray.setAttribute("role", "group"); rack.appendChild(tray);
var cur = null, TW = 0, ate = 0, SLIP = 12;
var PLAY = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8.2 5.6v12.8a.8.8 0 0 0 1.2.7l10.2-6.4a.8.8 0 0 0 0-1.4L9.4 4.9a.8.8 0 0 0-1.2.7z"/></svg>';
function cont(id) {
 var w = W.ScenapseWatches && W.ScenapseWatches.get(id), lv = (w && w.live) || {};
 if (w && W.ScenapseStart && W.ScenapseStart.open({ title: w.t, how: "single", service: lv.service || "", film_ref: lv.ref || null, continue_id: lv.watch })) return;
 nav("cassette.html#" + id);
}
function keys(r) {
 if (r.getAttribute("data-left")) {
  var n = esc(name(r));
  return '<button type="button" class="rk-key go" data-a="go" aria-label="Continue ' + n + '">' + PLAY + "<span>Continue</span></button>" +
   '<button type="button" class="rk-key nw" data-a="nw" aria-label="It didn\'t work for me, ' + n + '"><span>It didn\'t<br>work<br>for me</span></button>' +
   (mine(r) ? '<button type="button" class="rk-key del" data-a="del" aria-label="Delete ' + n + '">' + BIN + "<span>Delete</span></button>" : "");
 }
 var t = esc(name(r)), h = '<button type="button" class="rk-key cq" data-a="cq" aria-label="CritAIque ' + t + '">' + ic("ask") + "<span>Crit<b>AI</b>que</span></button>";
 if (r.getAttribute("data-kind") === "splice") h += '<button type="button" class="rk-key sp" data-a="sp" aria-label="Splice, ' + t + '">' + ic("splice") + "<span>Splice</span></button>";
 if (mine(r)) h += '<button type="button" class="rk-key del" data-a="del" aria-label="Delete ' + t + '">' + BIN + "<span>Delete</span></button>";
 return h;
}
/* the cassette's tail gives way: its right edge follows the finger, the head and the title stay put */
function pull(r, x) {
 var w = r.querySelector(".rk-win"), ww = w && w.offsetWidth ? w.offsetWidth + 12 : 0;
 r.style.setProperty("--rkx", (x || 0) + "px"); r.classList.toggle("rk-pulled", x > 70);
 if (w) { w.style.marginRight = x ? -Math.min(x, ww) + "px" : ""; w.style.opacity = x ? String(Math.max(0, 1 - x / (ww || 1))) : ""; }
}
function lay(r) {
 tray.innerHTML = keys(r); tray.setAttribute("aria-label", name(r));
 tray.style.top = r.offsetTop + "px"; tray.style.height = r.offsetHeight + "px"; tray.classList.add("on");
 TW = tray.offsetWidth + 6; cur = r;
}
function shut(now) {
 if (!cur) return; var r = cur; cur = null;
 r.classList.remove("rk-out"); r.removeAttribute("aria-expanded"); pull(r, 0);
 setTimeout(function () { if (!cur) { tray.classList.remove("on"); tray.innerHTML = ""; } }, now || calm.matches ? 0 : 340);
}
function out(r) {
 if (wide.matches || !r) return;
 if (cur && cur !== r) shut(true);
 lay(r); r.classList.add("rk-out"); r.setAttribute("aria-expanded", "true"); pull(r, TW);
}
tray.addEventListener("click", function (e) {
 var b = e.target.closest && e.target.closest(".rk-key"), r = cur; if (!b || !r) return;
 var id = r.getAttribute("data-id"), a = b.getAttribute("data-a");
 if (a === "go") { shut(); cont(id); }
 else if (a === "nw") nav("cassette.html#" + id + "-introspect");
 else if (a === "cq") nav("house.html#critique-" + id);
 else if (a === "sp") nav("house.html#splice-" + id);
 else if (a === "del" && W.ScenapseBin) { shut(); W.ScenapseBin.cassette(id); }
});

/* ---------- the drag and the hold ---------- */
var g = null, pr = null, prt = 0;
/* the press: a cassette answers the finger the moment it lands, and lets go on a drag, a scroll, a hold or the lift */
function press(r) { unpress(); pr = r; r.classList.add("rk-press"); }
function unpress(late) {
 clearTimeout(prt); var r = pr; if (!r) return;
 if (late) { prt = setTimeout(function () { if (pr === r) { r.classList.remove("rk-press"); pr = null; } }, 160); return; }
 r.classList.remove("rk-press"); pr = null;
}
rack.addEventListener("pointerdown", function (e) {
 if (wide.matches || (e.pointerType === "mouse" && e.button !== 0)) return;
 var r = e.target.closest && e.target.closest(".spine"); if (!r) return;
 if (cur && cur !== r) { shut(); ate = Date.now(); return; }
 g = { r: r, x: e.clientX, y: e.clientY, id: e.pointerId, lock: 0, base: cur === r ? -TW : 0, dx: 0, lx: e.clientX, lt: Date.now(), v: 0 };
 if (cur !== r) press(r);
 g.hold = setTimeout(function () { if (g && !g.lock && cur !== r) { unpress(); out(r); g.held = 1; try { if (navigator.vibrate) navigator.vibrate(12); } catch (x) {} } }, 480);
});
rack.addEventListener("pointermove", function (e) {
 if (!g || e.pointerId !== g.id) return;
 var dx = e.clientX - g.x, dy = e.clientY - g.y, now = Date.now();
 if (!g.lock) {
  if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) { clearTimeout(g.hold); unpress(); if (g.held) ate = now; g = null; return; }
  if (Math.abs(dx) < SLIP) return;                                                  /* a finger slips a little on a tap */
  if (dx > 0 && !g.base && !g.held) { clearTimeout(g.hold); g = null; return; }      /* a closed cassette does not go right */
  g.lock = 1; clearTimeout(g.hold); unpress(); if (g.held) g.base = -TW; if (cur !== g.r) lay(g.r); g.r.classList.add("rk-drag"); try { g.r.setPointerCapture(g.id); } catch (x) {}
 }
 var x = g.base + dx; if (x > 0) x = 0; if (x < -TW) x = -TW + (x + TW) * .22;
 if (now > g.lt) g.v = (e.clientX - g.lx) / (now - g.lt); g.lx = e.clientX; g.lt = now; g.dx = x;
 pull(g.r, -x);
});
function up(e) {
 if (!g || (e && e.pointerId !== g.id)) return;
 var s = g; g = null; clearTimeout(s.hold); unpress(!(e && e.type === "pointercancel"));
 if (s.held && !s.lock) { ate = Date.now(); return; }          /* the lift after a hold is not a tap */
 if (!s.lock) return;
 ate = Date.now(); s.r.classList.remove("rk-drag");
 if (s.v < -.35 ? true : s.v > .35 ? false : s.dx < -TW * .4) out(s.r); else { cur = s.r; shut(); }
}
rack.addEventListener("pointerup", up); rack.addEventListener("pointercancel", up);
rack.addEventListener("contextmenu", function (e) { if (!wide.matches && e.target.closest && e.target.closest(".spine")) e.preventDefault(); });
D.addEventListener("pointerdown", function (e) { if (cur && !rack.contains(e.target) && !(e.target.closest && e.target.closest(".sc-binq"))) shut(); }, true);
if (wide.addEventListener) wide.addEventListener("change", function () { shut(true); });
W.addEventListener("pagehide", function () { unpress(); }); W.addEventListener("pageshow", function () { unpress(); });

/* the keyboard's way to the same keys */
rack.addEventListener("keydown", function (e) {
 if (wide.matches) return;
 var r = e.target.closest && e.target.closest(".spine");
 if (r && e.key === "ArrowLeft") { e.preventDefault(); out(r); var k = tray.querySelector(".rk-key"); if (k) k.focus(); }
 else if (cur && (e.key === "Escape" || (e.key === "ArrowRight" && tray.contains(e.target)))) { e.preventDefault(); var b = cur; shut(); try { b.focus({ preventScroll: true }); } catch (x) {} }
});

/* does this tap belong to the keys? (a drag just ended, or a tap that closes an open cassette) */
function eat() {
 if (Date.now() - ate < 350) return true;
 if (cur && !cur.classList.contains("rk-out")) { shut(true); return false; }      /* only leaning out for the first look */
 if (cur) { shut(); return true; }
 return false;
}

/* first look: the top cassette leans out once, so the keys are found */
function hint() {
 if (wide.matches || calm.matches || cur || g) return;
 var r = rows().filter(function (x) { return x.offsetWidth > 0; })[0]; if (!r) return;
 try { if (localStorage.getItem("scenapse-rk-hint")) return; } catch (e) { return; }
 var b = r.getBoundingClientRect(); if (b.top < 0 || b.bottom > W.innerHeight) return;
 try { localStorage.setItem("scenapse-rk-hint", "1"); } catch (e) {}
 lay(r); pull(r, 56);
 setTimeout(function () { if (cur === r && !r.classList.contains("rk-out") && !g) shut(); }, 620);
}
var seen = W.IntersectionObserver ? new IntersectionObserver(function (es) { if (es.some(function (e) { return e.isIntersecting; })) setTimeout(hint, 900); }, { threshold: .9 }) : null;
function watch() { var r = rows()[0]; if (seen && r) seen.observe(r); }
if (D.readyState === "complete") watch(); else W.addEventListener("load", watch);

W.ScenapseRack = { eat: eat, out: out, shut: shut, cont: cont };
})();
