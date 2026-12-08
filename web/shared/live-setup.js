/* Scenapse · the bar's "Ready to WIRE" panel for a signed-in viewer.
   The panel is drawn by appbar.js with sample devices. Here it reads the viewer's own devices from the server
   (GET /api/me -> devices {phone, ext, watch: {state: "ready" | ..., label}}), sets each row to match, and leads a
   viewer who left sign-up midway back to the gadgets step (index.html#setup). Sample pages are left as they are. */
(function (W) {
"use strict";
var D = W.document, L = W.ScenapseLive;
if (!L || !L.ready || !L.api) return;
var KEYS = ["ext", "phone", "watch"];
var TXT = { ext: ["On the laptop you watch on", "Not added yet", "Connected", "Add"], phone: ["Signed in to this account", "Not signed in yet", "Connected", "Get it"], watch: ["Adds pulse", "Optional, adds pulse", "Paired", "Not paired"] };
function draw(devs) {
 var pop = D.getElementById("sc-pop"); if (!pop) return;
 var rows = pop.querySelectorAll(".sc-row"), on = {}, i;
 for (i = 0; i < rows.length && i < 3; i++) {
  var k = KEYS[i], d = devs && devs[k], ok = !!d && d.state === "ready", t = TXT[k], s = rows[i].querySelector("small"), e = rows[i].querySelector("em");
  on[k] = ok;
  if (s) s.textContent = ok && d.label ? d.label : t[ok ? 0 : 1];
  if (e) { e.textContent = t[ok ? 2 : 3]; e.style.opacity = ok ? "" : ".6"; }
 }
 var head, line;
 if (on.ext && on.phone) { head = "Ready to WIRE"; line = "Start any film on your laptop and put your phone in your pocket."; }
 else if (!on.ext && !on.phone) { head = "Set up to WIRE"; line = "Add the browser extension and the phone app to WIRE a Watch."; }
 else if (!on.ext) { head = "1 step left"; line = "Add the browser extension on the laptop you watch on."; }
 else { head = "1 step left"; line = "Get the phone app and sign in to this account."; }
 var h = pop.querySelector("h3"), p = pop.querySelector("p"), b = D.querySelector(".sc-rdy b"), btn = D.querySelector(".sc-rdy");
 if (h) h.textContent = head; if (p) p.textContent = line; if (b) b.textContent = head; if (btn) btn.setAttribute("aria-label", head);
 var need = !(on.ext && on.phone), a = pop.querySelector(".rdy-fin");
 if (need && !a) {
  a = D.createElement("a"); a.className = "rdy-fin"; a.href = "index.html#setup"; a.textContent = "Finish setting up";
  a.style.cssText = "display:inline-block;margin-top:16px;font-weight:600;color:inherit;text-decoration:underline;text-underline-offset:4px";
  pop.appendChild(a);
 } else if (!need && a) a.remove();
}
/* the opt-in from sign-up, changeable here: one alert on the phone when a REelVIEW is ready (viewer.notify) */
function notify(v) {
 var pop = D.getElementById("sc-pop"); if (!pop || !v) return;
 var l = pop.querySelector(".rdy-ntf");
 if (!l) {
  l = D.createElement("label"); l.className = "rdy-ntf";
  l.style.cssText = "display:flex;align-items:center;gap:12px;margin-top:16px;padding-top:16px;border-top:1px solid rgba(128,128,128,.28);font-weight:500;cursor:pointer";
  l.innerHTML = '<input type="checkbox" style="width:20px;height:20px;flex:none;accent-color:currentColor"><span>Tell me when a REelVIEW is ready</span>';
  var fin = pop.querySelector(".rdy-fin"); pop.insertBefore(l, fin || null);
  var c0 = l.querySelector("input");
  c0.addEventListener("change", function () { var on = c0.checked; L.api("/api/me/notify", { json: { on: on } }).then(function (r) { if (r && typeof r.notify === "boolean") c0.checked = r.notify; }, function () { c0.checked = !on; }); });
  l.addEventListener("click", function (e) { e.stopPropagation(); });
 }
 l.querySelector("input").checked = !!v.notify;
}
function start() {
 var pull = function () { L.api("/api/me").then(function (d) { draw(d && d.devices); notify(d && d.viewer); }, function () {}); };
 pull();
 D.addEventListener("visibilitychange", function () { if (!D.hidden) pull(); });
}
L.ready(function () { if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", start); else start(); });
})(window);
