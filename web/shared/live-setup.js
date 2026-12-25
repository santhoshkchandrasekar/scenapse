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
var KEYS = ["ext", "phone", "watch", "earbuds"], OPT = { watch: 1, earbuds: 1 };   /* optional gadgets: missing is never a warning (APP-43) */
var TXT = { ext: ["On the laptop you watch on", "Not added yet", "Connected", "Not connected"], phone: ["Signed in to this account", "Not signed in yet", "Connected", "Not connected"], watch: ["Adds pulse", "Optional, adds pulse", "Paired", "Pair"], earbuds: ["Paired through the phone", "Optional", "Paired", "Pair"] };
var NEED = false;
/* the gadget this page runs on (Santhosh, Dec 19 2026, "Pinned"): its row moves to the top under its own heading
   (This phone, This browser) and the others follow under "Your other gadgets". The phone apps say who they are
   (ScenapseApp). A laptop browser knows once the Scenapse extension in it says hello (extension 0.3.22 on, content/
   here.js) and that extension is signed in to this same account (its ViewerName, EXT, matches the page's, ME).
   Rows are found by data-k, since their order changes; the row marked is-here is the one the phone strip pins too. */
var EXT = "", ME = "", HERE = "", HEAD = { phone: "This phone", ext: "This browser" };
function vn(v) { return v ? String(v.viewer_name || v.watcher_name || "").toLowerCase() : ""; }
function rowsOf(pop) {
 var r = pop.querySelectorAll(".sc-row"), out = [], i, x;
 for (i = 0; i < r.length && i < KEYS.length; i++) if (!r[i].getAttribute("data-k")) r[i].setAttribute("data-k", KEYS[i]);
 for (i = 0; i < KEYS.length; i++) { x = pop.querySelector('.sc-row[data-k="' + KEYS[i] + '"]'); if (x) out.push(x); }
 return out;
}
function mark(pop) {
 HERE = W.ScenapseApp ? "phone" : EXT && EXT === ME ? "ext" : "";
 var rows = rowsOf(pop), at = pop.querySelector(":scope > p"), h1 = pop.querySelector(".sc-wsec1"), h2 = pop.querySelector(".sc-wsec2"), top = null, seq, i;
 if (!at || rows.length < 3) return;
 for (i = 0; i < rows.length; i++) { var on = rows[i].getAttribute("data-k") === HERE; rows[i].classList.toggle("is-here", on); if (on) top = rows[i]; }
 if (top) {
  if (!h1) { h1 = D.createElement("div"); h1.className = "sc-wsec sc-wsec1"; }
  if (!h2) { h2 = D.createElement("div"); h2.className = "sc-wsec sc-wsec2"; h2.textContent = "Your other gadgets"; }
  if (h1.textContent !== HEAD[HERE]) h1.textContent = HEAD[HERE];
  seq = [h1, top, h2];
  for (i = 0; i < rows.length; i++) if (rows[i] !== top) seq.push(rows[i]);
 } else {
  if (h1) h1.parentNode.removeChild(h1);
  if (h2) h2.parentNode.removeChild(h2);
  seq = rows;
 }
 /* moved only when out of place, so a redraw every 20 s leaves the panel alone */
 for (i = 0; i < seq.length; i++) { if (at.nextSibling !== seq[i]) pop.insertBefore(seq[i], at.nextSibling); at = seq[i]; }
}
if (L.signed && !D.getElementById("ls-css")) {
 var css = D.createElement("style"); css.id = "ls-css";
 css.textContent =
  /* the bar key: an amber warning before the reels while a gadget is missing (never during a live Watch) */
  ".sc-bar .sc-rdy.lo-need:not(.wwlive)::before{content:\"!\";display:grid;place-items:center;flex:none;width:18px;height:18px;margin-right:6px;border-radius:50%;background:#F5B83D;color:#1A0B0E;font:800 12px/1 \"Instrument Sans\",system-ui,sans-serif;letter-spacing:0;text-transform:none}" +
  ":root.lights .sc-bar .sc-rdy.lo-need:not(.wwlive)::before{background:#B86E00;color:#fff}" +
  "@media (min-width:901px){.sc-bar .sc-rdy.lo-need:not(.wwlive)::before{margin-right:0}}" +
  /* the panel row of a missing gadget: its state as an amber pill */
  ".sc-row.lo-need em{padding:5px 9px;border-radius:99px;background:#F5B83D;color:#1A0B0E!important;opacity:1!important}" +
  ":root.lights .sc-row.lo-need em{background:#B86E00;color:#fff!important}" +
  /* this device first, under its own heading; the rest under "Your other gadgets", past a hairline */
  ".sc-pop .sc-wsec{margin:0 2px 8px;font:700 12.5px/1.2 \"Instrument Sans\",system-ui,sans-serif;letter-spacing:.03em;text-transform:none;color:#FFB08E}" +
  ".sc-pop .sc-wsec2{margin-top:14px;padding-top:14px}" +
  ":root.lights .sc-pop .sc-wsec{color:#7A1422}" +
  ":root.lights .sc-pop .sc-wsec2{border-top-color:#EBD9D3}";
 (D.head || D.documentElement).appendChild(css);
}
/* an optional gadget that is missing: its state is a Pair key (the bar answers the press, shared/appbar.js) */
function pairKey(e, on) {
 e.classList.toggle("sc-pair", on);
 if (on) { e.setAttribute("role", "button"); e.setAttribute("tabindex", "0"); } else { e.removeAttribute("role"); e.removeAttribute("tabindex"); }
}
function draw(devs) {
 var pop = D.getElementById("sc-pop"); if (!pop) return;
 var rows = rowsOf(pop), on = {}, i;
 for (i = 0; i < rows.length; i++) {
  var k = rows[i].getAttribute("data-k"), d = devs && devs[k], ok = !!d && d.state === "ready", t = TXT[k], s = rows[i].querySelector("small"), e = rows[i].querySelector("em");
  on[k] = ok;
  rows[i].setAttribute("data-ok", ok ? "1" : "0");
  /* checked in with the server in the last 90 s (the server's "online"): the phone strip adds a small green dot */
  if (ok && d.online) rows[i].setAttribute("data-live", "1"); else rows[i].removeAttribute("data-live");
  rows[i].classList.toggle("lo-need", !ok && !OPT[k]);
  if (s) s.textContent = ok && d.label ? d.label : t[ok ? 0 : 1];
  if (e) { e.textContent = t[ok ? 2 : 3]; e.style.opacity = ""; pairKey(e, !ok && !!OPT[k]); }
 }
 mark(pop);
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
  l.style.cssText = "display:flex;align-items:center;gap:12px;margin-top:16px;padding-top:16px;font-weight:500;cursor:pointer";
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
 var pull = function () { L.api("/api/me").then(function (d) { var devs = d && d.devices; ME = vn(d && d.viewer) || ME; draw(devs); notify(d && d.viewer); share(devs); }, function () {}); };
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
 var rows = rowsOf(pop), i;
 for (i = 0; i < rows.length; i++) {
  var k = rows[i].getAttribute("data-k"), s = rows[i].querySelector("small"), e = rows[i].querySelector("em");
  rows[i].setAttribute("data-ok", "?"); rows[i].removeAttribute("data-live");
  rows[i].classList.remove("lo-need");
  if (s) s.textContent = TXT[k][0]; if (e) { e.textContent = "Checking"; e.style.opacity = ".6"; pairKey(e, false); }
 }
 mark(pop);
 var h = pop.querySelector("h3"), p = pop.querySelector("p"), b = D.querySelector(".sc-rdy b"), btn = D.querySelector(".sc-rdy");
 if (h) h.textContent = "Checking gadgets"; if (p) p.textContent = "One moment while your gadgets check in.";
 if (b) b.textContent = "Checking gadgets"; if (btn) { btn.setAttribute("aria-label", "Checking gadgets"); btn.classList.remove("lo-need"); }
}
function early() { if (!L.signed) return; var m = L.me && L.me(); if (m) ME = vn(m); if (m && m.devices) draw(m.devices); else wait(); }
/* the extension in this browser says hello on Scenapse pages, with the ViewerName it is signed in as ("" when signed
   out), at load, on "ext-ping" and when it signs in or out. Its row is this device only for this same account. The
   bar's own text is set again so the phone strip (shared/app-phone.js), which follows that text, pins the same row. */
if (!W.ScenapseApp && L.signed) {
 W.addEventListener("message", function (e) {
  var d = e.data, who;
  if (e.source !== W || !d || d.scenapse !== "ext-here") return;
  who = typeof d.who === "string" ? d.who.toLowerCase() : "";
  if (who === EXT) return;
  EXT = who;
  var pop = D.getElementById("sc-pop"), b = D.querySelector(".sc-rdy b");
  if (pop) mark(pop);
  if (b) b.textContent = b.textContent;
 });
 try { W.postMessage({ scenapse: "ext-ping" }, "*"); } catch (e) {}
}
if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", early); else early();
L.ready(function () { if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", start); else start(); });
})(window);
