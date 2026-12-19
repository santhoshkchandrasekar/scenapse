/* Notifications (Dec 19 2026). Signed-in viewers only.
   - The Notifications page inside the Profile sheet: this gadget's permission, one switch per kind, and the reminder
     times a booked Watch starts with (GET and POST /api/me/notifications, backend/notify_api.py).
   - Telling: about once a minute the page asks what is new (POST /api/devices/ping) and posts what the viewer switched
     on. A browser shows it while a Scenapse tab is open and not in front; the phone apps post a local notification.
     The apps also keep booked Watch reminders on the phone's own clock, so those arrive with Scenapse closed
     (WireRecorder.scheduleAlerts, where the installed app has it).
   - One question, once, after a first Watch: "Want a tap when the credits roll?" (POST /api/me/notifications/asked).
   Nothing is told twice, and nothing here runs for a signed-out page. */
(function () {
"use strict";
var W = window, D = document, LV = W.ScenapseLive;
if (!LV || !LV.signed || !LV.api || !LV.ready || (W.ScenapsePeek && W.ScenapsePeek.on) || D.documentElement.classList.contains("embed") || W.top !== W) return;
if (W.ScenapseNotify) return;

var APP = W.ScenapseApp || null;
var R = (W.Capacitor && W.Capacitor.Plugins && W.Capacitor.Plugins.WireRecorder) || null;
var IOS = D.documentElement.classList.contains("sc-ios") || (W.Capacitor && W.Capacitor.getPlatform && W.Capacitor.getPlatform() === "ios");
var S = { prefs: null, times: [120, 10], asked: true, limits: { max_times: 4, max_lead_min: 20160 }, always: [], perm: "unknown" };
var PRESETS = [10, 120, 1440], extra = [], ed = { open: false, n: 30, u: "min" }, panel = null, backTo = null;
var MIN = { min: 1, hr: 60, day: 1440 }, STEP = { min: 5, hr: 1, day: 1 }, MAXN = { min: 55, hr: 23, day: 14 };
var TOLD_KEY = "scenapse-notified", told = {};
try { (JSON.parse(localStorage.getItem(TOLD_KEY) || "[]") || []).forEach(function (id) { told[id] = 1; }); } catch (e) {}

var IC = {
 back: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3L5 8l5 5"/></svg>',
 phone: '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><rect x="4.5" y="1.5" width="7" height="13" rx="2"/><path d="M7.5 12h1"/></svg>',
 lap: '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><rect x="2.5" y="3" width="11" height="7.5" rx="1.5"/><path d="M1 13h14"/></svg>',
 lock: '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><rect x="3.5" y="7" width="9" height="6.500" rx="1.800"/><path d="M5.500 7V5.200a2.500 2.500 0 015 0V7"/></svg>'
};
var ROWS = [
 ["Your booked Watches", [["remind", "Watch reminders", "Before every booked Watch"], ["seat", "A seat kept for you", "When someone books a Splice with you"], ["seat_answer", "Seat answers", "When a guest takes or passes on a seat"]]],
 ["After a Watch", [["introspect", "Introspect waiting", "Once, when the credits roll"], ["reelview", "REelVIEW ready", "Once for each Watch"], ["splice", "Splice ready", "Once for each Splice"]]]
];

function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
function lead(m) {
 if (!m) return "At the start";
 if (m % 1440 === 0) return m / 1440 + (m === 1440 ? " day" : " days") + " before";
 if (m % 60 === 0) return m / 60 + (m === 60 ? " hour" : " hours") + " before";
 return m + " min before";
}
function inLead(m) {
 if (!m) return "now";
 if (m % 1440 === 0) return m === 1440 ? "tomorrow" : "in " + m / 1440 + " days";
 if (m % 60 === 0) return "in " + m / 60 + (m === 60 ? " hour" : " hours");
 return "in " + m + " min";
}

var css = D.createElement("style"); css.id = "nt-css";
css.textContent = [
 ".nt{position:absolute;inset:0;z-index:3;display:flex;flex-direction:column;background:var(--pf-bg);color:var(--pf-fg);border-radius:inherit;font:400 15px/1.4 var(--body,\"Instrument Sans\",system-ui,sans-serif)}",
 ".nt-top{flex:none;display:flex;align-items:center;gap:6px;padding:10px 14px 8px 8px;border-bottom:1px solid var(--pf-ln)}",
 ".nt-back{display:grid;place-items:center;width:44px;height:44px;border:0;border-radius:50%;background:none;color:inherit;cursor:pointer}",
 ".nt-tt{margin:0;font:700 20px/1.2 var(--body,\"Instrument Sans\",system-ui,sans-serif);letter-spacing:-.01em}",
 ".nt-body{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;padding:16px 20px calc(24px + env(safe-area-inset-bottom,0px))}",
 ".nt-dev{display:flex;align-items:center;gap:14px;min-height:60px;padding:8px 12px 8px 16px;border-radius:18px;background:var(--pf-in);box-shadow:inset 0 0 0 1px var(--pf-ln)}",
 ":root.lights .nt-dev{background:#fff}",
 ".nt-dev>span{flex:1;min-width:0;display:grid;gap:3px}.nt-dev b{font-weight:600;font-size:16px;line-height:1.2}",
 ".nt-st{display:flex;align-items:center;gap:7px;font-size:13.5px;line-height:1.25;color:var(--pf-mu)}",
 ".nt-st i{flex:none;width:8px;height:8px;border-radius:50%;background:#F5B83D}.nt-st.ok i{background:#6FCF7F}",
 ":root.lights .nt-st i{background:#B26A00}:root.lights .nt-st.ok i{background:#17603A}",
 ".nt-on{flex:none;min-height:44px;padding:0 18px;border:0;border-radius:22px;background:var(--pf-ch);color:var(--pf-chf);font:700 15px/1 var(--body,\"Instrument Sans\",system-ui,sans-serif);cursor:pointer}",
 ".nt-h{margin:20px 4px 8px;font:700 14px/1.3 var(--body,\"Instrument Sans\",system-ui,sans-serif);color:var(--pf-hd)}",
 ".nt-card{border-radius:18px;background:var(--pf-cd);overflow:hidden}",
 ".nt-row{display:flex;align-items:center;gap:14px;min-height:56px;padding:7px 16px;border-top:1px solid var(--pf-ln)}",
 ".nt-card>.nt-row:first-child{border-top:0}",
 ".nt-row>span{flex:1;min-width:0;display:grid;gap:3px}.nt-row b{font-weight:600;font-size:16px;line-height:1.2}.nt-row small{font-size:13.5px;line-height:1.25;color:var(--pf-mu)}",
 ".nt-row>svg{flex:none;color:var(--pf-mu)}",
 ".nt-sw{flex:none;appearance:none;-webkit-appearance:none;position:relative;width:48px;height:28px;margin:0;border:0;border-radius:99px;background:var(--pf-ir);cursor:pointer;transition:background .2s}",
 ".nt-sw::after{content:\"\";position:absolute;top:3px;left:3px;width:22px;height:22px;border-radius:50%;background:#fff;transition:transform .2s}",
 ".nt-sw[aria-checked=true]{background:var(--pf-b)}.nt-sw[aria-checked=true]::after{transform:translateX(20px)}",
 ".nt-times{padding:2px 16px 14px}.nt-times[hidden]{display:none}",
 ".nt-chips{display:flex;flex-wrap:wrap;gap:8px}",
 ".nt-c{min-height:40px;padding:0 14px;border:0;border-radius:20px;background:none;box-shadow:inset 0 0 0 1px var(--pf-ir);color:var(--pf-fg);font:600 14px/1 var(--body,\"Instrument Sans\",system-ui,sans-serif);cursor:pointer;white-space:nowrap}",
 ".nt-c[aria-pressed=true]{background:var(--pf-ch);color:var(--pf-chf);box-shadow:none}",
 ".nt-c.nt-more{box-shadow:none;border:1px dashed var(--pf-ir)}",
 ".nt-ed{display:flex;align-items:center;gap:6px;margin-top:12px;padding:8px;border-radius:14px;background:var(--pf-t2)}.nt-ed[hidden]{display:none}",
 ".nt-ed button{min-height:40px;margin:0;text-align:center;border:0;border-radius:12px;font:600 14px/1 var(--body,\"Instrument Sans\",system-ui,sans-serif);cursor:pointer}",
 ".nt-step{flex:none;width:40px;background:var(--pf-ln);color:var(--pf-fg);font-size:20px!important}",
 ".nt-n{flex:none;width:30px;text-align:center;font-weight:700;font-size:18px;font-variant-numeric:tabular-nums}",
 ".nt-u{flex:1;min-width:0;display:flex;padding:3px;border-radius:12px;background:var(--pf-ln)}",
 ".nt-u button{flex:1 1 0;width:0;min-width:0;min-height:34px;margin:0;padding:0;border-radius:9px;background:none;color:var(--pf-fg);font-size:12.5px;text-align:center}",
 ".nt-u button[aria-pressed=true]{background:var(--pf-ch);color:var(--pf-chf)}",
 ".nt-add{flex:none;padding:0 14px;background:var(--pf-b);color:var(--pf-bf);font-weight:700!important}",
 ".nt-say{margin:10px 0 0;min-height:0;font-size:13.5px;color:var(--pf-bad)}.nt-say:empty{display:none}",
 ".nt-foot{margin:18px 4px 0;text-align:center;font:400 12.5px/1.4 var(--mono,\"Courier Prime\",ui-monospace,monospace);color:var(--pf-mu)}",
 ".nt-ask{position:fixed;left:0;right:0;bottom:0;z-index:2147482000;display:flex;justify-content:center;padding:0 12px calc(12px + env(safe-area-inset-bottom,0px));pointer-events:none}",
 ".nt-askc{pointer-events:auto;width:min(420px,100%);padding:18px 18px 14px;border-radius:22px;background:var(--lo-float,#2E1C21);color:#F3E3E0;box-shadow:0 0 0 1px rgba(243,227,224,.2),0 24px 60px rgba(0,0,0,.5);font:400 15px/1.4 var(--body,\"Instrument Sans\",system-ui,sans-serif)}",
 ":root.lights .nt-askc{background:#fff;color:#2A0A10;box-shadow:0 0 0 1px rgba(42,10,16,.14),0 24px 60px rgba(42,10,16,.25)}",
 ".nt-askc b{display:block;font-weight:700;font-size:17px;line-height:1.25}.nt-askc small{display:block;margin-top:4px;font-size:14px;opacity:.78}",
 ".nt-askr{display:flex;gap:10px;margin-top:14px}",
 ".nt-askr button{flex:1;min-height:46px;margin:0;text-align:center;border:0;border-radius:23px;font:700 15px/1 var(--body,\"Instrument Sans\",system-ui,sans-serif);cursor:pointer}",
 ".nt-no{background:rgba(243,227,224,.12);color:inherit}:root.lights .nt-no{background:#F1E2DA}",
 ".nt-yes{background:#C8283E;color:#FFF4F1}",
 "@media (prefers-reduced-motion:reduce){.nt-sw,.nt-sw::after{transition:none}}"
].join("\n");
D.head.appendChild(css);

/* ---------- this gadget's permission ---------- */
function hasN() { return typeof W.Notification === "function"; }
function perm() {
 if (APP) {
  if (R && R.alertPermission) return R.alertPermission().then(function (r) { return (r && r.state) || "unknown"; }, function () { return "unknown"; });
  return Promise.resolve("unknown");
 }
 if (!hasN()) return Promise.resolve("none");
 return Promise.resolve(W.Notification.permission === "granted" ? "granted" : W.Notification.permission === "denied" ? "denied" : "ask");
}
function askPerm() {
 if (APP) {
  if (R && R.requestAlertPermission) return R.requestAlertPermission().then(function (r) { return (r && r.state) || "unknown"; }, function () { return "unknown"; });
  return Promise.resolve("unknown");
 }
 if (!hasN()) return Promise.resolve("none");
 try {
  var p = W.Notification.requestPermission();
  if (p && p.then) return p.then(function () { return perm(); });
 } catch (e) {}
 return perm();
}
function devSay(p) {
 if (p === "granted") return APP ? "Notifications allowed" : "Allowed while Scenapse is open in a tab";
 if (p === "denied") return APP ? "Off in your phone's settings" : "Blocked in this browser's settings";
 if (p === "none") return "This browser cannot show notifications";
 if (p === "unknown") return "Set in your phone's settings";
 return "Notifications are off here";
}

/* ---------- the page inside the Profile sheet ---------- */
function shown() { var s = S.times.slice(); PRESETS.concat(extra).forEach(function (m) { if (s.indexOf(m) < 0) s.push(m); }); return s.sort(function (a, b) { return a - b; }); }
function draw() {
 if (!panel) return;
 var p = S.prefs || {}, h = "";
 h += '<div class="nt-dev">' + (APP ? IC.phone : IC.lap) + '<span><b>' + (APP ? "This phone" : "This browser") + '</b><span class="nt-st' + (S.perm === "granted" ? " ok" : "") + '"><i></i>' + esc(devSay(S.perm)) + '</span></span>' +
  (S.perm === "ask" || (S.perm === "denied" && APP && R && R.requestAlertPermission) ? '<button class="nt-on" type="button" data-allow>Turn on</button>' : "") + '</div>';
 ROWS.forEach(function (g) {
  h += '<p class="nt-h" role="heading" aria-level="3">' + g[0] + '</p><div class="nt-card">';
  g[1].forEach(function (r) {
   h += '<div class="nt-row"><span><b>' + r[1] + '</b><small>' + r[2] + '</small></span><button class="nt-sw" type="button" role="switch" aria-checked="' + (p[r[0]] ? "true" : "false") + '" aria-label="' + r[1] + '" data-k="' + r[0] + '"></button></div>';
   if (r[0] === "remind") {
    h += '<div class="nt-times"' + (p.remind ? "" : " hidden") + '><div class="nt-chips">';
    shown().forEach(function (m) { h += '<button class="nt-c" type="button" aria-pressed="' + (S.times.indexOf(m) >= 0 ? "true" : "false") + '" data-m="' + m + '">' + lead(m) + '</button>'; });
    h += '<button class="nt-c nt-more" type="button" data-more aria-expanded="' + (ed.open ? "true" : "false") + '">' + (ed.open ? "Close" : "Other time") + '</button></div>' +
     '<div class="nt-ed"' + (ed.open ? "" : " hidden") + '><button class="nt-step" type="button" data-step="-1" aria-label="Less">&minus;</button><span class="nt-n" aria-live="polite">' + ed.n + '</span><button class="nt-step" type="button" data-step="1" aria-label="More">+</button>' +
     '<span class="nt-u" role="group" aria-label="Unit">' + [["min", "Min"], ["hr", "Hrs"], ["day", "Days"]].map(function (u) { return '<button type="button" aria-pressed="' + (ed.u === u[0] ? "true" : "false") + '" data-u="' + u[0] + '">' + u[1] + '</button>'; }).join("") + '</span>' +
     '<button class="nt-add" type="button" data-add>Add</button></div><p class="nt-say" role="status" aria-live="polite"></p></div>';
   }
  });
  h += '</div>';
 });
 h += '<p class="nt-h" role="heading" aria-level="3">Always sent</p><div class="nt-card">';
 (S.always || []).forEach(function (a) { h += '<div class="nt-row"><span><b>' + esc(a.title) + '</b><small>' + esc(a.note) + '</small></span>' + IC.lock + '</div>'; });
 h += '</div><p class="nt-foot">No nudges. No streaks. No marketing.</p>';
 var body = panel.querySelector(".nt-body"), y = body.scrollTop;
 body.innerHTML = h; body.scrollTop = y;
}
function take(d) {
 if (!d || !d.prefs) return;
 S.prefs = d.prefs; S.times = Array.isArray(d.times) ? d.times : S.times; S.asked = !!d.asked_introspect;
 if (d.limits) S.limits = d.limits; if (d.always) S.always = d.always;
 var m = LV.me && LV.me(); if (m) m.notify = !!(S.prefs.reelview || S.prefs.splice);
 try { W.dispatchEvent(new CustomEvent("scenapse-notify", { detail: { prefs: S.prefs, times: S.times.slice() } })); } catch (e) {}
}
function save(change, undo) {
 draw();
 return LV.api("/api/me/notifications", { json: change }).then(function (d) { take(d); draw(); sync(); }, function (er) {
  undo(); draw();
  var say = panel && panel.querySelector(".nt-say"); if (say) say.textContent = (er && er.message) || "Couldn't save that just now.";
 });
}
function setTimes(next) {
 var was = S.times.slice();
 if (next.length > S.limits.max_times) { var say = panel.querySelector(".nt-say"); if (say) say.textContent = "Keep up to " + S.limits.max_times + " reminder times."; return; }
 S.times = next.slice().sort(function (a, b) { return b - a; });
 save({ times: S.times }, function () { S.times = was; });
}
function clicks(e) {
 var t = e.target.closest ? e.target.closest("button") : null; if (!t || !panel.contains(t)) return;
 if (t.hasAttribute("data-back")) { close(); return; }
 if (t.hasAttribute("data-allow")) { askPerm().then(function (p) { S.perm = p; draw(); sync(); }); return; }
 var k = t.getAttribute("data-k");
 if (k) {
  var on = !(S.prefs && S.prefs[k]), ch = {}; ch[k] = on; S.prefs[k] = on;
  save(ch, function () { S.prefs[k] = !on; });
  if (on && (S.perm === "ask")) askPerm().then(function (p) { S.perm = p; draw(); });
  return;
 }
 if (t.hasAttribute("data-m")) {
  var m = +t.getAttribute("data-m"), i = S.times.indexOf(m), next = S.times.slice();
  if (i >= 0) next.splice(i, 1); else next.push(m);
  if (PRESETS.indexOf(m) < 0 && extra.indexOf(m) < 0) extra.push(m);      /* a time just switched off stays as a chip */
  setTimes(next); return;
 }
 if (t.hasAttribute("data-more")) { ed.open = !ed.open; draw(); return; }
 if (t.hasAttribute("data-step")) { var s = STEP[ed.u] * (+t.getAttribute("data-step")); ed.n = Math.max(STEP[ed.u], Math.min(MAXN[ed.u], ed.n + s)); draw(); return; }
 if (t.hasAttribute("data-u")) { ed.u = t.getAttribute("data-u"); ed.n = ed.u === "min" ? 30 : 1; draw(); return; }
 if (t.hasAttribute("data-add")) {
  var v = ed.n * MIN[ed.u]; ed.open = false;
  if (S.times.indexOf(v) >= 0) { draw(); return; }
  if (PRESETS.indexOf(v) < 0 && extra.indexOf(v) < 0) extra.push(v);
  setTimes(S.times.concat([v])); return;
 }
}
function open() {
 var sheet = D.querySelector("#pf .pf-sh");
 if (!sheet || D.getElementById("pf").hidden) {
  if (W.ScenapseProfile && W.ScenapseProfile.open) { W.ScenapseProfile.open(); sheet = D.querySelector("#pf .pf-sh"); }
  if (!sheet) return;
 }
 if (panel) panel.remove();
 backTo = D.activeElement;
 panel = D.createElement("div"); panel.className = "nt"; panel.setAttribute("role", "group"); panel.setAttribute("aria-labelledby", "nt-t");
 panel.innerHTML = '<div class="nt-top"><button class="nt-back" type="button" data-back aria-label="Back to Profile">' + IC.back + '</button><div class="nt-tt" id="nt-t" role="heading" aria-level="2">Notifications</div></div><div class="nt-body"></div>';
 panel.addEventListener("click", clicks);
 panel.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.stopPropagation(); close(); } });
 sheet.appendChild(panel);
 ed.open = false;
 if (S.prefs) draw();
 perm().then(function (p) { S.perm = p; if (S.prefs) draw(); });
 LV.api("/api/me/notifications").then(function (d) { take(d); draw(); }, function () {});
 setTimeout(function () { var b = panel && panel.querySelector(".nt-back"); if (b) b.focus({ preventScroll: true }); }, 30);
}
function close() {
 if (!panel) return;
 panel.remove(); panel = null;
 if (backTo && backTo.focus && D.contains(backTo)) backTo.focus({ preventScroll: true });
}

/* ---------- telling ---------- */
function remember(id) { told[id] = 1; try { localStorage.setItem(TOLD_KEY, JSON.stringify(Object.keys(told).slice(-200))); } catch (e) {} }
function post(id, title, body, page) {
 if (told[id]) return;
 if (APP) {
  if (!R || !R.postAlert) return;                       /* an older Android app: it has no way to post one from a page */
  remember(id);
  R.postAlert({ id: String(id), title: title, body: body || "", page: page || "room.html" }).catch(function () {});
  return;
 }
 if (!hasN() || W.Notification.permission !== "granted") return;
 remember(id);
 try {
  var n = new W.Notification(title, { body: body || "", tag: "scenapse-" + id, icon: "/favicon-192.png" });
  n.onclick = function () { try { W.focus(); n.close(); if (page && !new RegExp(page.replace(".", "\\.") + "$").test(location.pathname)) location.href = page; } catch (e) {} };
 } catch (e) {}
}
function tell(d) {
 if (!d || !D.hidden) return;                            /* in front of the viewer the page itself shows it */
 var p = d.notify_prefs || S.prefs || {};
 (d.watch_alerts || []).forEach(function (a) { if (a.kind === "introspect_waiting") post(a.id, "The credits rolled", (a.title ? a.title + ". " : "") + "What stayed with you?", "room.html"); });
 (d.plan_alerts || []).forEach(function (a) {
  if (a.kind === "watch_due") { if (!(APP && R && R.scheduleAlerts)) post(a.id, a.title + " starts " + inLead(a.lead_min), a.place || "Your booked Watch", "room.html"); }
  else if (a.kind === "watch_invite") post(a.id, "A seat kept for you", a.title, "room.html");
  else if (a.kind === "seat_answer") post(a.id, a.viewer_name + (a.going ? " took the seat" : " passed on the seat"), a.title, "room.html");
 });
 if (!APP) (d.alerts || []).forEach(function (a) {       /* the apps post these two themselves (app-bridge.js) */
  if (a.kind === "reelview_ready" && p.reelview) post("a" + a.id, "Your REelVIEW is ready", a.title || "", "room.html");
  else if (a.kind === "splice_ready" && p.splice) post("a" + a.id, "Your Splice is ready", a.title || "", "house.html");
 });
}
/* A tab left open must not keep a website sign-in alive for ever: it stops asking 12 hours after the viewer last
   touched the page, the same stretch after which an unused website sign-in ends. */
var busy = false, touched = Date.now();
["pointerdown", "keydown"].forEach(function (ev) { W.addEventListener(ev, function () { touched = Date.now(); }, { passive: true, capture: true }); });
function check() {
 if (busy || (!APP && Date.now() - touched > 12 * 3600000)) return; busy = true;
 LV.api("/api/devices/ping", { method: "POST" }).then(function (d) {
  if (d && d.notify_prefs && !panel) { S.prefs = d.notify_prefs; if (Array.isArray(d.remind_times)) S.times = d.remind_times; }
  tell(d);
 }, function () {}).then(function () { busy = false; });
}

/* booked Watch reminders on the phone's own clock (the apps): the whole list is handed over each time, so a moved or
   called-off Watch drops its old ones. */
function sync() {
 if (!APP || !R || !R.scheduleAlerts) return;
 var plans = (W.ScenapsePlan && W.ScenapsePlan.plans && W.ScenapsePlan.plans()) || [], now = Date.now(), out = [];
 if (!S.prefs || S.prefs.remind) plans.forEach(function (p) {
  if (p.my_state !== "host" && p.my_state !== "in") return;
  (p.remind_mins || (p.remind_min != null ? [p.remind_min] : [])).forEach(function (m) {
   var at = p.at_ms - m * 60000;
   if (at > now + 5000) out.push({ id: "plan-" + p.id + "-" + m, title: p.title + " starts " + inLead(m), body: p.place || "Your booked Watch", atMs: at, page: "room.html" });
  });
 });
 R.scheduleAlerts({ alerts: out.slice(0, 40) }).catch(function () {});
}

/* ---------- the one question after a first Watch ---------- */
function ask() {
 if (S.asked || D.querySelector(".nt-ask") || !/(^|\/)(room|house)(\.html)?$/.test(location.pathname)) return;
 var seen = 0; try { seen = (LV.list && LV.list() || []).length; } catch (e) {}
 if (!seen) return;
 if (!APP && !hasN()) return;                            /* a browser that cannot show one is not asked */
 var w = D.createElement("div"); w.className = "nt-ask";
 w.innerHTML = '<div class="nt-askc" role="dialog" aria-labelledby="nt-aq"><b id="nt-aq">Want a tap when the credits roll?</b><small>One notification when a Watch ends. Nothing after.</small>' +
  '<div class="nt-askr"><button class="nt-no" type="button">Not now</button><button class="nt-yes" type="button">Yes, tell me</button></div></div>';
 function done(on) {
  w.remove(); S.asked = true;
  LV.api("/api/me/notifications/asked", { json: { on: on } }).then(take, function () {});
  if (on) askPerm().then(function (p) { S.perm = p; });
 }
 w.querySelector(".nt-no").addEventListener("click", function () { done(false); });
 w.querySelector(".nt-yes").addEventListener("click", function () { done(true); });
 D.body.appendChild(w);
}

function go() {
 LV.api("/api/me/notifications").then(function (d) { take(d); sync(); setTimeout(ask, 2500); }, function () {});
 perm().then(function (p) { S.perm = p; });
 setTimeout(check, 4000);
 setInterval(check, 60000);
 D.addEventListener("visibilitychange", function () { if (D.hidden) check(); else touched = Date.now(); });
}
W.ScenapseNotify = { open: open, close: close, sync: sync, times: function () { return S.times.slice(); }, prefs: function () { return S.prefs; }, lead: lead };
var begun = false;
function boot() { var f = function () { setTimeout(function () { LV.ready(function () { if (begun) return; begun = true; go(); }); }, 0); }; if (D.readyState === "complete") f(); else W.addEventListener("load", f); }
boot();
})();
