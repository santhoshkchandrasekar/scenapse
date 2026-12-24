/* Scenapse: the finger guide, and the room the Wind control needs in the sample frame.
   1. On a touch screen, a full-screen cassette (and the sample one on the landing page) shows one quiet line that says it turns
      by dragging. It leaves after the first real turn and is not shown again on this device (localStorage "scenapse-turned").
      It sits above the arrow that leaves full screen and never hides it: the arrow is there from the first moment.
   2. In the sample frame the Wind control floats above the W I R E keys. Its height is published as --rvxh so the wound-up
      cassette can sit clear of it on short frames (the rule is in cassette.html). */
(function () {
"use strict";
var D = document, R = D.documentElement, W = window;
var EMB = R.classList.contains("embed") || /^#(embed|filmx-sample)$/i.test(location.hash);
function ready(f) { if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", f); else f(); }

/* ---------- 2. the Wind control's height ---------- */
function pill() {
 var set = function () { var p = D.querySelector("body>.rvx"); if (!p) return; var h = Math.round(p.getBoundingClientRect().height); if (h > 20) R.style.setProperty("--rvxh", h + "px"); };
 set();
 if (W.MutationObserver) new MutationObserver(function () { requestAnimationFrame(set); }).observe(D.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
 addEventListener("resize", set);
}

/* ---------- 1. the finger guide ---------- */
var KEY = "scenapse-turned";
function seen() { try { return localStorage.getItem(KEY) === "1"; } catch (e) { return false; } }
function guide() {
 if (!W.matchMedia || !matchMedia("(pointer:coarse)").matches || seen()) return;
 var st = D.createElement("style");
 st.textContent =
  "#fgd{position:fixed;z-index:50;left:50%;transform:translateX(-50%);max-width:calc(100% - 24px);width:max-content;display:flex;align-items:center;gap:8px;padding:8px 14px 8px 10px;border-radius:999px;" +
  "background:rgba(18,8,9,.72);color:#F3E3E0;font:500 12.5px/1.3 \"Instrument Sans\",system-ui,sans-serif;text-align:left;box-shadow:inset 0 0 0 1px rgba(243,227,224,.16);" +
  "-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);pointer-events:none;opacity:0;transition:opacity .45s ease}" +
  "#fgd svg{flex:none;width:20px;height:20px}" +
  "#fgd.on{opacity:1}" +
  "html.embed #fgd{top:12px}" +
  "html.embed:has(#stage.rv-in) #fgd{opacity:0}" +
  "html:not(.embed) #fgd{bottom:calc(max(12px,var(--sai-bottom,env(safe-area-inset-bottom,0px))) + 72px);display:none}" +
  "html.imm-ui:not(.embed) #fgd{display:flex}" +
  "@media (prefers-reduced-motion:reduce){#fgd{transition:none}}";
 D.head.appendChild(st);
 var g = D.createElement("p"); g.id = "fgd"; g.setAttribute("role", "note");
 g.innerHTML = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10a7 7 0 0 1 12-5M17 10a7 7 0 0 1-12 5"/><path d="M15 2v3h-3M5 18v-3h3"/></svg><span>Drag to turn it. Each side is a letter of WIRE.</span>';
 D.body.appendChild(g);
 var shown = false, done = false, t = 0;
 /* the line never covers the arrow that leaves full screen: where the arrow sits in the middle, the line sits just above it */
 function place() { var a = D.getElementById("dn"); if (EMB || !a || !a.offsetWidth) return; var mid = a.offsetLeft + a.offsetWidth / 2, w = R.clientWidth;
  g.style.bottom = mid > w * .25 && mid < w * .75 ? Math.round(R.clientHeight - a.offsetTop + 8) + "px" : ""; }
 addEventListener("resize", place);
 function show() { if (done || shown) return; shown = true; place(); R.classList.add("fgd-on"); g.classList.add("on"); }
 function hide(keep) { if (done) return; done = true; clearTimeout(t); g.classList.remove("on"); R.classList.remove("fgd-on"); if (keep) try { localStorage.setItem(KEY, "1"); } catch (e) {} setTimeout(function () { g.remove(); }, 600); }
 /* the sample waits until it is picked up (the landing page lifts its veil then, and the frame takes focus) */
 if (EMB) { var up = function () { show(); }; addEventListener("focus", up); D.addEventListener("pointerdown", up, true); }
 else t = setTimeout(show, 900);
 /* a real turn: a drag of 40 px or more that began on the cassette */
 var p0 = null;
 D.addEventListener("pointerdown", function (e) { p0 = e.isTrusted && e.target && e.target.closest && e.target.closest("#c3d") ? { x: e.clientX, y: e.clientY } : null; }, true);
 D.addEventListener("pointermove", function (e) { if (p0 && e.isTrusted && Math.hypot(e.clientX - p0.x, e.clientY - p0.y) > 40) { p0 = null; hide(true); } }, true);
 D.addEventListener("pointerup", function () { p0 = null; }, true);
 /* leaving full screen puts it away for this visit only */
 var dn = D.getElementById("dn"); if (dn) dn.addEventListener("click", function () { hide(false); });
 if (!EMB) setTimeout(function () { if (shown && !done) { g.classList.remove("on"); R.classList.remove("fgd-on"); } }, 7000);
}
ready(function () { if (EMB) pill(); guide(); });
})();
