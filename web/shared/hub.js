/* Scenapse · the notification hub (Dec 22 2026, APP-31).
   Everything Scenapse told this viewer in the last 14 days, in one list: a seat kept for you (answered right here), a
   friend who took a seat or passed, a booked Watch about to start, an Introspect that is waiting, a REelVIEW or a
   Splice that is ready. It opens from the avatar (APP-43): a red count on the avatar while something is new; on
   phones a Notifications row in the avatar's sheet, on a laptop a two-row menu under the avatar (Notifications,
   Profile). Until Dec 24 2026 it was a row in the Room's Your things with a dot on the Room tab. The hub only lists: what may reach the phone as a notification is chosen on the
   Notifications page (shared/notify.js), which the key at the top opens.
   Server: GET /api/me/feed, POST /api/me/feed/seen (backend/invite_api.py). Signed-in pages only. */
(function () {
"use strict";
var W = window, D = document, LV = W.ScenapseLive;
if (!LV || !LV.signed || !LV.api || !LV.ready || (W.ScenapsePeek && W.ScenapsePeek.on) || D.documentElement.classList.contains("embed") || W.top !== W || W.ScenapseHub) return;
var S = { items: [], fresh: 0, skew: 0, open: false }, SROW = null, MENU = null, BOX = null, last = null;

var CSS =
 ".hb-t em{display:block;margin-top:3px;font:600 12px/1.2 \"Instrument Sans\",sans-serif;font-style:normal;color:#FFB08E}:root.lights .hb-t em{color:#8A1E2B}" +
 "div.hb :focus-visible,.hb-srow:focus-visible,.hb-menu :focus-visible{outline:2px solid #FFB08E;outline-offset:2px}" +
 "div.hb .hb-k:focus-visible{outline-offset:-4px}" +
 /* the count: one red disc. On the avatar it sits on the top right corner, with nothing round the avatar (APP-35, APP-43) */
 ".hb-n{flex:none;min-width:20px;height:20px;box-sizing:border-box;padding:0 5px;border-radius:10px;background:#C8283E;color:#fff;font:700 12px/20px 'Instrument Sans',sans-serif;text-align:center;font-style:normal;letter-spacing:0}" +
 ".hb-n[hidden]{display:none!important}" +
 ".hb-av{position:absolute;right:-2px;top:-2px;z-index:2;pointer-events:none}" +
 "@media (min-width:861px){.sc-bar .sc-who.hb-host{display:grid;position:relative}.sc-who>.hb-av{right:-5px;top:-5px}}" +
 "@media (max-width:860px){.sc-who>.hb-av{display:none}}" +
 /* phones: the Notifications row in the avatar's sheet, in the sheet's own type */
 ".hb-srow{display:none}" +
 "@media (max-width:860px){.hb-srow{display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;box-sizing:border-box;margin:0;min-height:48px;padding:14px 0 0;border:0;background:none;color:inherit;font:600 15px/1.2 var(--body,'Instrument Sans',system-ui,sans-serif);text-align:left;cursor:pointer;-webkit-tap-highlight-color:transparent}}" +
 ".hb-srow>span{flex:1;min-width:0}.hb-srow small{display:block;margin-top:4px;font:500 13px/1.2 var(--body,'Instrument Sans',system-ui,sans-serif);color:#FFB08E}:root.lights .hb-srow small{color:#B5481F}" +
 ".hb-srow>svg,.hb-menu button>svg{flex:none;opacity:.6}.hb-srow>svg[hidden],.hb-menu button>svg[hidden]{display:none}" +
 /* a laptop: the two-row menu under the avatar, on the Ready to WIRE panel's surface */
 ".hb-menu{position:fixed;z-index:120;width:340px;box-sizing:border-box;padding:12px;display:flex;flex-direction:column;gap:6px;border-radius:22px;background:var(--card-bg,var(--lo-float,#321112));color:#F3E3E0;box-shadow:0 30px 60px -24px rgba(0,0,0,.7),0 0 0 1px var(--lo-float-ring);opacity:0;transform:translateY(-6px);transition:opacity .16s,transform .2s cubic-bezier(.2,.7,.2,1)}" +
 ".hb-menu.in{opacity:1;transform:none}" +
 ":root.lights .hb-menu{background:#FFFDFB;color:#2A0A10;box-shadow:0 30px 60px -24px rgba(42,10,16,.45),0 0 0 1px rgba(42,10,16,.1)}" +
 ".hb-menu button{display:flex;align-items:center;gap:12px;width:100%;box-sizing:border-box;min-height:60px;margin:0;padding:10px 14px 10px 12px;border:0;border-radius:14px;background:rgba(243,227,224,.055);color:inherit;font-family:'Instrument Sans',system-ui,sans-serif;text-align:left;cursor:pointer}" +
 ":root.lights .hb-menu button{background:#FAF1EB}" +
 ".hb-menu i{flex:none;display:grid;place-items:center;width:40px;height:40px;border-radius:12px;background:#7A1422;color:#F3E3E0}" +
 ".hb-menu span{flex:1;min-width:0}.hb-menu b{display:block;font:600 15px/1.25 'Instrument Sans',sans-serif}" +
 ".hb-menu small{display:block;font:500 13px/1.3 'Instrument Sans',sans-serif;color:rgba(243,227,224,.6)}:root.lights .hb-menu small{color:#6E4A43}" +
 "@media (prefers-reduced-motion:reduce){.hb-menu{transition:none}}" +
 ".hb-s{position:fixed;inset:0;z-index:930;background:rgba(8,3,4,.66);opacity:0;transition:opacity .2s}.hb-s.in{opacity:1}:root.lights .hb-s{background:rgba(42,10,16,.4)}" +
 "div.hb{--hb-ink:#F3E3E0;--hb-dim:rgba(243,227,224,.74);--hb-row:#260B0C;--hb-new:#321112;--hb-well:rgba(243,227,224,.12);--hb-peach:#FFB08E;position:fixed;z-index:931;top:0;right:0;bottom:0;width:min(440px,100%);box-sizing:border-box;display:flex;flex-direction:column;background:#130102;color:var(--hb-ink);font-family:'Instrument Sans',system-ui,sans-serif;transform:translateX(24px);opacity:0;transition:transform .26s cubic-bezier(.2,.7,.2,1),opacity .2s}" +
 "div.hb.in{transform:none;opacity:1}" +
 ":root.lights div.hb{--hb-ink:#2A0A10;--hb-dim:#6E4A43;--hb-row:#FFFFFF;--hb-new:#F1E2DA;--hb-well:rgba(122,20,34,.09);--hb-peach:#B5481F;background:#FAF1EB}" +
 "@media (min-width:761px){div.hb{border-radius:28px 0 0 28px}}" +
 ".hb-hd{flex:none;display:flex;align-items:center;height:56px;padding:calc(env(safe-area-inset-top,0px) + 4px) 6px 0}" +
 ".hb-hd h2{flex:1;margin:0;font:600 22px/1 'Bagnard Sans',Georgia,serif;letter-spacing:0;text-transform:none;color:var(--hb-ink)}" +
 "div.hb button{margin:0;border:0;font-family:'Instrument Sans',system-ui,sans-serif;cursor:pointer;-webkit-tap-highlight-color:transparent}" +
 ".hb-k{display:grid;place-items:center;width:44px;height:44px;padding:0;border-radius:50%;background:none;color:var(--hb-ink)}" +
 ".hb-l{flex:1;min-height:0;overflow-y:auto;padding:0 14px calc(18px + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:8px}" +
 ".hb-g{margin:10px 4px 0;font:600 13.5px/1.2 'Instrument Sans',sans-serif;color:var(--hb-peach)}" +
 ".hb-i{border-radius:16px;background:var(--hb-row)}.hb-i.new{background:var(--hb-new)}" +
 ".hb-i>button{display:flex;align-items:center;gap:12px;width:100%;box-sizing:border-box;min-height:68px;padding:8px 14px;border-radius:16px;background:none;color:var(--hb-ink);text-align:left}" +
 ".hb-a{flex:none;display:grid;place-items:center;width:42px;height:42px;border-radius:50%;background:var(--c,#FFB08E);color:#2A0A10;font:700 17px/1 'Instrument Sans',sans-serif}" +
 ".hb-a.q{border-radius:12px;background:var(--hb-well);color:var(--hb-peach)}" +
 ".hb-t{flex:1;min-width:0;display:flex;flex-direction:column;gap:5px}" +
 ".hb-t b{font:600 15.5px/1.15 'Instrument Sans',sans-serif;overflow-wrap:anywhere}" +
 ".hb-t small{font:400 13px/1.2 'Instrument Sans',sans-serif;color:var(--hb-dim);overflow-wrap:anywhere}" +
 ".hb-w{flex:none;display:flex;align-items:center;gap:7px;font:400 12px/1 'Courier Prime',ui-monospace,monospace;color:var(--hb-dim)}" +
 ".hb-w i{width:8px;height:8px;border-radius:50%;background:#C8283E}" +
 ".hb-y{display:flex;gap:8px;padding:0 14px 14px 68px}" +
 ".hb-y button{flex:1;min-width:0;height:44px;padding:0 8px;border-radius:22px;font:700 14.5px/1 'Instrument Sans',sans-serif;text-align:center}" +
 ".hb-y .y1{background:#C8283E;color:#fff}.hb-y .y2{background:var(--hb-well);color:var(--hb-ink)}" +
 ".hb-e{margin:auto;padding:0 24px 60px;display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center}" +
 ".hb-e b{font:600 20px/1.2 'Bagnard Sans',Georgia,serif}.hb-e small{font:400 14px/1.3 'Instrument Sans',sans-serif;color:var(--hb-dim)}" +
 ".hb-m{min-height:17px;margin:0;padding:0 18px 6px;font:400 13px/1.3 'Instrument Sans',sans-serif;color:var(--hb-dim);text-align:center}" +
 "@media (prefers-reduced-motion:reduce){div.hb,.hb-s{transition:none}}";

function sv(p, w) { return '<svg aria-hidden="true" width="' + (w || 22) + '" height="' + (w || 22) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + p + "</svg>"; }
var IC = {
 bell: '<path d="M6 16v-5a6 6 0 0112 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 004 0"/>',
 me: '<circle cx="12" cy="8.5" r="3.6"/><path d="M4.5 20c.6-3.8 3.6-6 7.5-6s6.9 2.2 7.5 6"/>',
 go: '<path d="M9 5l7 7-7 7"/>', back: '<path d="M15 5l-7 7 7 7"/>',
 set: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
 clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>',
 wave: '<path d="M3 12h3l2-6 3.5 12L15 8l1.5 4H21"/>',
 reel: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="1.5"/><circle cx="12" cy="7.5" r="1.2"/><circle cx="7.8" cy="14" r="1.2"/><circle cx="16.2" cy="14" r="1.2"/>',
 two: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M16 5.2a3.2 3.2 0 010 5.6M18 14.5c1.8.9 3 2.7 3 5.5"/>'
};
function el(tag, cls, html) { var e = D.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
function now() { return Date.now() + S.skew; }
var DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function clock(t) { var d = new Date(t), h = d.getHours(), m = d.getMinutes(); return (h % 12 || 12) + ":" + (m < 10 ? "0" : "") + m + " " + (h < 12 ? "AM" : "PM"); }
function day(t) { var d = new Date(t), a = new Date(now()); a.setHours(0, 0, 0, 0); var n = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - a) / 86400000); return n === 0 ? "today" : n === 1 ? "tomorrow" : DAY[d.getDay()] + " " + d.getDate() + " " + MON[d.getMonth()]; }
function when(t) { return day(t) + ", " + clock(t); }
function ago(t) { var s = Math.max(0, now() - t) / 1000; if (s < 3600) return Math.max(1, Math.round(s / 60)) + "m"; if (s < 86400 && new Date(t).getDate() === new Date(now()).getDate()) return clock(t); if (s < 6 * 86400) return DAY[new Date(t).getDay()]; var d = new Date(t); return d.getDate() + " " + MON[d.getMonth()]; }
function inSay(ms) { var m = Math.round(ms / 60000); if (m < 1) return "now"; if (m < 60) return "in " + m + (m === 1 ? " minute" : " minutes"); var h = Math.round(m / 60); if (h < 24) return "in " + h + (h === 1 ? " hour" : " hours"); var d = Math.round(h / 24); return "in " + d + (d === 1 ? " day" : " days"); }
var TINT = ["#FFB08E", "#9FD0C4", "#C9B8F0", "#FFC94D", "#E8A9B4", "#B9D48B"];
function tint(n) { var h = 0; for (var i = 0; i < n.length; i++) h = (h * 31 + n.charCodeAt(i)) >>> 0; return TINT[h % TINT.length]; }

/* what one line says: {who | icon, title, sub, go()} */
function say(x) {
 var film = x.title || "A film", o = { title: "", sub: film };
 if (x.kind === "watch_invite") {
  o.who = x.viewer_name; o.title = x.viewer_name + " kept you a seat"; o.sub = film + " \u00b7 " + when(x.when_ms); o.state = x.my_state === "in" ? "You are in" : x.my_state === "out" ? "You passed" : "";
  o.plan = x.my_state !== "out";
 } else if (x.kind === "seat_answer") {
  o.who = x.viewer_name; o.title = x.viewer_name + (x.going ? " took a seat" : " can\u2019t make it"); o.sub = film + " \u00b7 " + when(x.when_ms); o.plan = true;
 } else if (x.kind === "watch_due") {
  o.icon = IC.clock; o.title = x.when_ms > now() ? "Starts " + inSay(x.when_ms - now()) : "Started at " + clock(x.when_ms); o.sub = film + (x.place ? " \u00b7 " + x.place : ""); o.plan = true;
 } else if (x.kind === "introspect_waiting") { o.icon = IC.wave; o.title = "Your Introspect is waiting"; o.href = "cassette.html?watch=" + x.watch_id + "#lw" + x.watch_id + "-introspect"; }
 else if (x.kind === "reelview_ready") { o.icon = IC.reel; o.title = "REelVIEW ready"; o.href = "cassette.html?watch=" + x.watch_id + "#lw" + x.watch_id + "-retrospect"; }
 else if (x.kind === "splice_ready") { o.icon = IC.two; o.title = "Splice ready"; o.href = "house.html"; }
 else return null;
 return o;
}

/* ---------- the signal: a red count on the avatar, and the way in from it (APP-43) ----------
   Phones: the avatar key carries the count and its sheet gets a Notifications row. A laptop: the avatar in the bar
   carries the count and drops a two-row menu, Notifications and Profile. */
function mark(e) { e.__ad = 1; [].forEach.call(e.getElementsByTagName("*"), function (x) { x.__ad = 1; }); return e; }
function badge(host) {
 if (!host) return null;
 var n = host.querySelector(":scope > .hb-av");
 if (!n) { n = el("em", "hb-n hb-av"); n.setAttribute("aria-hidden", "true"); n.__ad = 1; host.classList.add("hb-host"); host.appendChild(n); }
 return n;
}
function sheetShut() { var m = D.querySelector(".sc-more"); if (m && D.documentElement.classList.contains("sc-more-on")) m.click(); }
function signal() {
 var t = S.fresh > 9 ? "9+" : String(S.fresh), end = D.querySelector("#appbar .sc-end"), who = end && end.querySelector(".sc-who");
 [D.querySelector("#appbar .sc-more"), who].forEach(function (h) { var n = badge(h); if (n) { n.textContent = t; n.hidden = !S.fresh; } });
 if (who && !SROW) {
  SROW = mark(el("button", "hb-srow", '<span>Notifications<small></small></span><em class="hb-n" hidden></em>' + sv(IC.go, 18)));
  SROW.type = "button";
  SROW.addEventListener("click", function (e) { e.stopPropagation(); sheetShut(); open(SROW); });
 }
 if (SROW && who && SROW.nextSibling !== who) end.insertBefore(SROW, who);
 [SROW, MENU && MENU.querySelector('[data-k="n"]')].forEach(function (r) {
  if (!r) return;
  var n = r.querySelector(".hb-n"), go = r.querySelector(":scope > svg");
  n.hidden = !S.fresh; n.textContent = t; if (go) { if (S.fresh) go.setAttribute("hidden", ""); else go.removeAttribute("hidden"); }
  r.querySelector("small").textContent = S.fresh ? S.fresh + " new" : "Nothing new";
  r.setAttribute("aria-label", "Notifications" + (S.fresh ? ", " + S.fresh + " new" : ""));
 });
}
/* the menu under the avatar (a laptop). shared/profile.js sends the avatar's press here */
function menuShut(back) {
 if (!MENU) return;
 var m = MENU, from = m.__from; MENU = null; m.remove();
 D.removeEventListener("click", menuOut, true); D.removeEventListener("keydown", menuKey, true); W.removeEventListener("resize", menuShut);
 if (from) from.setAttribute("aria-expanded", "false");
 if (back === true) try { from.focus({ preventScroll: true }); } catch (e) {}
}
function menuOut(e) { if (MENU && !MENU.contains(e.target) && !(MENU.__from && MENU.__from.contains(e.target))) menuShut(); }
function menuKey(e) {
 if (!MENU) return;
 if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); menuShut(true); return; }
 if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
 var b = [].slice.call(MENU.querySelectorAll("button")), i = b.indexOf(D.activeElement);
 e.preventDefault(); b[(i + (e.key === "ArrowDown" ? 1 : b.length - 1)) % b.length].focus();
}
function menu(from) {
 if (MENU) { menuShut(true); return; }
 var m = mark(el("div", "hb-menu",
  '<button type="button" role="menuitem" data-k="n"><i>' + sv(IC.bell, 20) + '</i><span><b>Notifications</b><small></small></span><em class="hb-n" hidden></em>' + sv(IC.go, 18) + "</button>" +
  '<button type="button" role="menuitem" data-k="p"><i>' + sv(IC.me, 20) + "</i><span><b>Profile</b><small>Taste, where, seen before</small></span>" + sv(IC.go, 18) + "</button>"));
 m.setAttribute("role", "menu"); m.setAttribute("aria-label", "You");
 var r = from.getBoundingClientRect();
 m.style.top = Math.round(r.bottom + 14) + "px"; m.style.right = Math.max(16, Math.round(W.innerWidth - r.right - 4)) + "px";
 m.__from = from; from.setAttribute("aria-haspopup", "menu"); from.setAttribute("aria-expanded", "true");
 D.body.appendChild(m); MENU = m; signal();
 m.addEventListener("click", function (e) {
  var b = e.target.closest("button"); if (!b) return;
  var k = b.getAttribute("data-k"); menuShut();
  if (k === "n") open(from); else if (W.ScenapseProfile) W.ScenapseProfile.open();
 });
 D.addEventListener("click", menuOut, true); D.addEventListener("keydown", menuKey, true); W.addEventListener("resize", menuShut);
 requestAnimationFrame(function () { m.classList.add("in"); });
 setTimeout(function () { try { m.querySelector("button").focus({ preventScroll: true }); } catch (e) {} }, 40);
}
function load() {
 return LV.api("/api/me/feed").then(function (d) {
  if (!d || !d.items) return;
  S.items = d.items; S.fresh = d["new"] || 0; if (d.now_ms) S.skew = d.now_ms - Date.now();
  signal(); if (BOX) list();
 }, function () {});
}

/* ---------- the hub ---------- */
function list() {
 var l = BOX.querySelector(".hb-l"); l.innerHTML = "";
 var rows = S.items.map(function (x) { return { x: x, o: say(x) }; }).filter(function (r) { return r.o; });
 if (!rows.length) { l.appendChild(el("div", "hb-e", "<b>Nothing yet</b><small>Seats, reminders and ready Reels land here</small>")); return; }
 var fresh = rows.filter(function (r) { return r.x["new"] || BOX.__new[r.x.id]; }), old = rows.filter(function (r) { return fresh.indexOf(r) < 0; });
 function group(name, rs) {
  if (!rs.length) return;
  if (fresh.length && old.length) l.appendChild(el("p", "hb-g", name));
  rs.forEach(function (r) {
   var x = r.x, o = r.o, isNew = fresh.indexOf(r) >= 0, w = el("div", "hb-i" + (isNew ? " new" : ""));
   var b = el("button", "", (o.who ? '<span class="hb-a" style="--c:' + tint(o.who) + '"></span>' : '<span class="hb-a q">' + sv(o.icon, 21) + "</span>") + '<span class="hb-t"><b></b><small></small></span><span class="hb-w"></span>');
   b.type = "button";
   if (o.who) b.querySelector(".hb-a").textContent = o.who.charAt(0).toUpperCase();
   b.querySelector("b").textContent = o.title; b.querySelector("small").textContent = o.sub; if (o.state) { var st = el("em", ""); st.textContent = o.state; b.querySelector(".hb-t").appendChild(st); }
   b.querySelector(".hb-w").innerHTML = ago(x.at_ms) + (isNew ? '<i aria-label="New"></i>' : "");
   b.addEventListener("click", function () {
    if (o.href) { location.href = o.href; return; }
    if (o.plan && W.ScenapsePlan && W.ScenapsePlan.ticket) { var from = last; close(); W.ScenapsePlan.ticket(x.plan_id, from); }
   });
   w.appendChild(b);
   if (x.kind === "watch_invite" && x.can_answer) {
    var y = el("div", "hb-y", '<button type="button" class="y1">Take the seat</button><button type="button" class="y2">Not this time</button>');
    var answer = function (going) {
     [].forEach.call(y.querySelectorAll("button"), function (k) { k.disabled = true; });
     var N = W.ScenapseNotify, pr = N && N.prefs && N.prefs(), body = { going: going, consent: true };
     if (going) body.remind_mins = pr && pr.remind === false ? [] : (N && N.times ? N.times() : [15]);
     LV.api("/api/plans/" + x.plan_id + "/answer", { json: body }).then(function () { BOX.querySelector(".hb-m").textContent = ""; if (W.ScenapsePlan) W.ScenapsePlan.refresh(); load(); },
      function (e) { BOX.querySelector(".hb-m").textContent = (e && e.message) || "That did not go through. Try again."; [].forEach.call(y.querySelectorAll("button"), function (k) { k.disabled = false; }); });
    };
    y.querySelector(".y1").addEventListener("click", function () { answer(true); });
    y.querySelector(".y2").addEventListener("click", function () { answer(false); });
    w.appendChild(y);
   }
   l.appendChild(w);
  });
 }
 group("New", fresh); group("Earlier", old);
}
function key(e) {
 if (!BOX) return;
 if (D.querySelector(".sw-tkw,.sw-win,.sw-sh,#pf:not([hidden])")) return;      /* something opened over the hub has the keys */
 if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); return; }
 if (e.key !== "Tab") return;
 var fs = [].filter.call(BOX.querySelectorAll("button"), function (x) { return !x.disabled && x.offsetParent; }); if (!fs.length) return;
 if (!BOX.contains(D.activeElement)) { e.preventDefault(); fs[0].focus(); }
 else if (e.shiftKey && D.activeElement === fs[0]) { e.preventDefault(); fs[fs.length - 1].focus(); }
 else if (!e.shiftKey && D.activeElement === fs[fs.length - 1]) { e.preventDefault(); fs[0].focus(); }
}
function open(from) {
 if (BOX) return;
 last = from || D.activeElement;
 var sc = el("div", "hb-s"), box = el("div", "hb",
  '<div class="hb-hd"><button type="button" class="hb-k" data-x aria-label="Close">' + sv(IC.back, 20) + '</button><h2>Notifications</h2><button type="button" class="hb-k" data-set aria-label="Notification settings">' + sv(IC.set, 21) + "</button></div>" +
  '<p class="hb-m" role="status"></p><div class="hb-l"></div>');
 box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", "Notifications");
 box.__ad = 1; box.__sc = sc; box.__new = {};
 S.items.forEach(function (x) { if (x["new"]) box.__new[x.id] = 1; });           /* what was new when it opened stays marked until it closes */
 BOX = box; S.open = true;
 box.querySelector("[data-x]").addEventListener("click", close);
 var set = box.querySelector("[data-set]");
 if (!W.ScenapseNotify) set.hidden = true;
 set.addEventListener("click", function () { close(); if (W.ScenapseNotify) W.ScenapseNotify.open(); });
 sc.addEventListener("click", close); D.addEventListener("keydown", key, true);
 D.body.appendChild(sc); D.body.appendChild(box); list();
 [].forEach.call(box.getElementsByTagName("*"), function (e) { e.__ad = 1; });
 requestAnimationFrame(function () { sc.classList.add("in"); box.classList.add("in"); });
 setTimeout(function () { try { box.querySelector("[data-x]").focus({ preventScroll: true }); } catch (e) {} }, 40);
 load().then(function () {
  if (BOX !== box) return;
  S.items.forEach(function (x) { if (x["new"]) box.__new[x.id] = 1; }); list();
  if (S.fresh) LV.api("/api/me/feed/seen", { json: {} }).then(function (d) { if (d && d.items) { S.items = d.items; S.fresh = d["new"] || 0; signal(); } }, function () {});
 });
}
function close() {
 if (!BOX) return;
 var box = BOX; BOX = null; S.open = false;
 D.removeEventListener("keydown", key, true); box.__sc.remove(); box.remove();
 try { if (last && last.isConnected) last.focus({ preventScroll: true }); } catch (e) {}
}

function go() {
 if (!D.getElementById("hb-css")) { var st = el("style"); st.id = "hb-css"; st.textContent = CSS; D.head.appendChild(st); }
 load();
 signal(); setTimeout(signal, 1500);             /* the phone layer finishes the bar a little after load */
 D.addEventListener("visibilitychange", function () { if (!D.hidden) load(); });
 setInterval(function () { if (!D.hidden) load(); }, 60000);
 if (/#notifications\b/.test(location.hash)) setTimeout(function () { open(null); }, 400);
}
var begun = false;
function boot() { var f = function () { setTimeout(function () { LV.ready(function () { if (begun) return; begun = true; go(); }); }, 0); }; if (D.readyState === "complete") f(); else W.addEventListener("load", f); }
boot();
W.ScenapseHub = { open: open, close: close, menu: menu, refresh: load, fresh: function () { return S.fresh; } };
})();
