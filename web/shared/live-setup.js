/* Scenapse · the bar's "Ready to WIRE" panel for a signed-in viewer.
   The panel is drawn by appbar.js with sample devices. Here it reads the viewer's own devices from the server
   (GET /api/me -> devices {phone, ext, watch: {state: "ready" | ..., label}}), sets each row to match, and leads a
   viewer who left sign-up midway back to the gadgets step (index.html#setup). Sample pages are left as they are.
   Ready to WIRE is THE place for a gadget's status (Santhosh, Dec 8 2026): while the extension or the phone is
   missing, the title names it ("Extension not connected"), the bar key carries an amber warning, the row says
   Not connected, and the devices are read again every 20 s (while the page is in view) so the warning leaves on
   its own once the gadget checks in. Each row carries data-k (ext | phone | watch) and data-ok (1 | 0) for the
   phone strip (shared/app-phone.js), which mirrors this panel. Window event "scenapse-live-devices" {detail: devices}. */
(function (W) {
"use strict";
var D = W.document, L = W.ScenapseLive;
if (!L || !L.ready || !L.api) return;
var KEYS = ["ext", "phone", "watch"];
var TXT = { ext: ["On the laptop you watch on", "Not added yet", "Connected", "Not connected"], phone: ["Signed in to this account", "Not signed in yet", "Connected", "Not connected"], watch: ["Adds pulse", "Optional, adds pulse", "Paired", "Not paired"] };
var NEED = false;
if (L.signed && !D.getElementById("ls-css")) {
 var css = D.createElement("style"); css.id = "ls-css";
 css.textContent =
  /* the bar key: an amber warning before the reels while a gadget is missing (never during a live Watch) */
  ".sc-bar .sc-rdy.lo-need:not(.wwlive)::before{content:\"!\";display:grid;place-items:center;flex:none;width:18px;height:18px;margin-right:6px;border-radius:50%;background:#F5B83D;color:#1A0B0E;font:800 12px/1 \"Instrument Sans\",system-ui,sans-serif;letter-spacing:0;text-transform:none}" +
  ":root.lights .sc-bar .sc-rdy.lo-need:not(.wwlive)::before{background:#B86E00;color:#fff}" +
  "@media (min-width:901px){.sc-bar .sc-rdy.lo-need:not(.wwlive)::before{margin-right:0}}" +
  /* the panel row of a missing gadget: its state as an amber pill */
  ".sc-row.lo-need em{padding:5px 9px;border-radius:99px;background:#F5B83D;color:#1A0B0E!important;opacity:1!important}" +
  ":root.lights .sc-row.lo-need em{background:#B86E00;color:#fff!important}";
 (D.head || D.documentElement).appendChild(css);
}
function draw(devs) {
 var pop = D.getElementById("sc-pop"); if (!pop) return;
 var rows = pop.querySelectorAll(".sc-row"), on = {}, i;
 for (i = 0; i < rows.length && i < 3; i++) {
  var k = KEYS[i], d = devs && devs[k], ok = !!d && d.state === "ready", t = TXT[k], s = rows[i].querySelector("small"), e = rows[i].querySelector("em");
  on[k] = ok;
  rows[i].setAttribute("data-k", k); rows[i].setAttribute("data-ok", ok ? "1" : "0");
  /* checked in with the server in the last 90 s (the server's "online"): the phone strip adds a small green dot */
  if (ok && d.online) rows[i].setAttribute("data-live", "1"); else rows[i].removeAttribute("data-live");
  rows[i].classList.toggle("lo-need", !ok && k !== "watch");
  if (s) s.textContent = ok && d.label ? d.label : t[ok ? 0 : 1];
  if (e) { e.textContent = t[ok ? 2 : 3]; e.style.opacity = ok || k !== "watch" ? "" : ".6"; }
 }
 var head, line;
 if (on.ext && on.phone) { head = "Ready to WIRE"; line = "Start any film on your laptop and put your phone in your pocket."; }
 else if (!on.ext && !on.phone) { head = "Set up to WIRE"; line = "Add the browser extension and the phone app to WIRE a Watch."; }
 else if (!on.ext) { head = "Extension not connected"; line = "Add the Scenapse extension on the laptop you watch on."; }
 else { head = "Phone not connected"; line = "Get the Scenapse phone app and sign in to this account."; }
 var h = pop.querySelector("h3"), p = pop.querySelector("p"), b = D.querySelector(".sc-rdy b"), btn = D.querySelector(".sc-rdy");
 if (h) h.textContent = head; if (p) p.textContent = line; if (b) b.textContent = head; if (btn) btn.setAttribute("aria-label", head);
 var need = NEED = !(on.ext && on.phone), a = pop.querySelector(".rdy-fin");
 if (btn) btn.classList.toggle("lo-need", need);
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
/* the devices the strip just read go to the rest of the page (Room's gadget tiles) */
function share(devs) {
 if (!devs) return;
 var m = L.me && L.me(); if (m) m.devices = devs;
 try { W.dispatchEvent(new CustomEvent("scenapse-live-devices", { detail: devs })); } catch (e) {}
}
function start() {
 var pull = function () { L.api("/api/me").then(function (d) { var devs = d && d.devices; draw(devs); notify(d && d.viewer); share(devs); }, function () {}); };
 pull();
 D.addEventListener("visibilitychange", function () { if (!D.hidden) pull(); });
 /* while a gadget is missing: read again every 20 s, so the warning leaves once it checks in */
 setInterval(function () { if (NEED && !D.hidden) pull(); }, 20000);
}
/* a signed-in tab draws the last devices it knew (or none) at once, so the sample rows never show */
/* Nothing saved yet (a first open, or a cache that was cleared): the rows wait, neutral, for the first answer from the
   server. Drawing "none" here used to flash "Set up to WIRE" in amber for a second or two on every cold start, even
   when every gadget was connected (Santhosh, Dec 14). data-ok "?" = not known yet: no amber, no green, no warning. */
function wait() {
 var pop = D.getElementById("sc-pop"); if (!pop) return;
 var rows = pop.querySelectorAll(".sc-row"), i;
 for (i = 0; i < rows.length && i < 3; i++) {
  var k = KEYS[i], s = rows[i].querySelector("small"), e = rows[i].querySelector("em");
  rows[i].setAttribute("data-k", k); rows[i].setAttribute("data-ok", "?"); rows[i].removeAttribute("data-live");
  rows[i].classList.remove("lo-need");
  if (s) s.textContent = TXT[k][0]; if (e) { e.textContent = "Checking"; e.style.opacity = ".6"; }
 }
 var h = pop.querySelector("h3"), p = pop.querySelector("p"), b = D.querySelector(".sc-rdy b"), btn = D.querySelector(".sc-rdy");
 if (h) h.textContent = "Checking gadgets"; if (p) p.textContent = "One moment while your gadgets check in.";
 if (b) b.textContent = "Checking gadgets"; if (btn) { btn.setAttribute("aria-label", "Checking gadgets"); btn.classList.remove("lo-need"); }
}
function early() { if (!L.signed) return; var m = L.me && L.me(); if (m && m.devices) draw(m.devices); else wait(); }
if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", early); else early();
L.ready(function () { if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", start); else start(); });
})(window);
