/* I want to watch (Dec 19 2026). Signed-in viewers only; sample pages are left alone.
   - Room: a line under What's next, "I want to watch ____". Typing a film lists films with the places they play
     (GET /api/film-search). Picking one opens the film window: where to watch it (GET /api/film-places) and the
     booking as one chain down the left: HOW (streaming or a theatre), WHERE (a service, or a typed theatre), WHEN (a whole
     calendar, then the time), WHO (Single, or Splice with seats by ViewerName, GET /api/viewers/search) and BOOK
     (reminders, calendar).
   - Booking it (POST /api/plans) plays the cassette: it winds a strip of paper that opens into the ticket. The next booked Watch then hangs from Ready to WIRE on every
     page that loads this file, and labels the What's next cassette in the Room.
   - A seat someone gave this viewer shows on the same tab; the ticket takes or declines it (POST /api/plans/{id}/answer).
   Styles: shared/plan.css. The server side: backend/plan_api.py. Nothing here runs for a signed-out page. */
(function () {
"use strict";
var W = window, D = document, LV = W.ScenapseLive;
if (!LV || !LV.signed || !LV.api || !LV.ready || (W.ScenapsePeek && W.ScenapsePeek.on) || D.documentElement.classList.contains("embed")) return;
if (W.ScenapsePlan) return;

var S = { plans: [], alerts: [], skew: 0 }, WIN = null, TKW = null, lastFocus = null;
var DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
var MONL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
var TINT = ["#5A0F1A", "#12343B", "#20264A", "#6B3420", "#36423F", "#5E5226", "#4A1A22"];
var IC = {
 ask: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M8.29 5.83A5 5 0 1 0 8.29 15.17M7.14 7.57A3 3 0 1 0 7.14 13.43" stroke-width="1.15"/><path d="M8.29 5.83A5 5 0 0 1 8.29 15.17" stroke-width="1.5" stroke-dasharray="2.1 1.25 1.1 1.25 2.9 1.25 1.5 1.25"/><path d="M7.14 7.57A3 3 0 0 1 7.14 13.43" stroke-width="1.5" stroke-dasharray="1.5 1.2 2.4 1.2 1 1.2"/><circle cx="6.5" cy="10.5" r=".95" fill="currentColor" stroke="none"/><circle cx="13.5" cy="10.5" r="7"/><path d="m18.7 15.5 3.5 3.6" stroke-width="2.2"/></svg>',
 stub: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h15A1.5 1.5 0 0 1 21 7.5V10a2 2 0 0 0 0 4v2.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 16.5V14a2 2 0 0 0 0-4Z"/><path d="M15 6v12" stroke-dasharray="2 2.2"/></svg>',
 x: '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3 3l10 10M13 3L3 13"/></svg>',
 xs: '<svg aria-hidden="true" width="10" height="10" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M3 3l10 10M13 3L3 13"/></svg>',
 tk: '<svg aria-hidden="true" width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><path d="M2 5.5V4h12v1.5a1.8 1.8 0 000 3.6V12H2V9.1a1.8 1.8 0 000-3.6z"/><path d="M10 4.5v7" stroke-dasharray="1.4 1.6"/></svg>',
 one: '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="8" cy="8" r="5.5"/><circle cx="8" cy="8" r="1.6" fill="currentColor"/></svg>',
 two: '<svg aria-hidden="true" width="18" height="16" viewBox="0 0 18 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M1.5 4.5h3c4 0 5 7 9 7h3M1.5 11.5h3c1.200 0 2.100-.6 2.900-1.500M10.600 6c.8-.9 1.700-1.500 2.900-1.500h3"/></svg>',
 bell: '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11V7.500a4 4 0 018 0V11l1.200 1.500H2.800z"/><path d="M6.800 14h2.400"/></svg>',
 cal: '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><rect x="2.500" y="3.500" width="11" height="10" rx="2"/><path d="M2.500 6.500h11M5.500 2v3M10.500 2v3"/></svg>',
 go: '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3l5 5-5 5"/></svg>'
};

/* ---------- small things ---------- */
function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
function el(tag, cls, html) { var e = D.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
function hash(s) { var h = 7; s = String(s || ""); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
function tint(s) { return TINT[hash(s) % TINT.length]; }
function first(t) { return (String(t || "?").replace(/^(the|a|an)\s+/i, "").charAt(0) || "?").toUpperCase(); }
function now() { return Date.now() + S.skew; }
function region() { var m = /[-_]([A-Za-z]{2})\b/.exec(navigator.language || ""); return m ? m[1].toUpperCase() : "US"; }
function zone() { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) { return ""; } }
function me() { var m = LV.me && LV.me(); return (m && (m.viewer_name || m.watcher_name)) || ""; }
function inApp() { return !!W.ScenapseApp; }
function day0(t) { var d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); }
function clock(t) { var d = new Date(t), h = d.getHours(), m = d.getMinutes(); return (h % 12 || 12) + ":" + (m < 10 ? "0" : "") + m + " " + (h < 12 ? "AM" : "PM"); }
function mclock(m) { var h = Math.floor(m / 60), n = m % 60; return (h % 12 || 12) + ":" + (n < 10 ? "0" : "") + n + " " + (h < 12 ? "AM" : "PM"); }
function dateOf(t) { var d = new Date(t); return DAYS[d.getDay()] + " " + d.getDate() + " " + MON[d.getMonth()]; }
/* "Tonight 8:30 PM", "Tomorrow 2:00 PM", "Sat 19 Dec 8:30 PM" */
function when(t, comma) {
 var n = Math.round((day0(t) - day0(now())) / 86400000), c = clock(t), sep = comma ? ", " : " ";
 if (n === 0) return (new Date(t).getHours() >= 17 ? "Tonight" : "Today") + sep + c;
 if (n === 1) return "Tomorrow" + sep + c;
 return dateOf(t) + sep + c;
}
function leadSay(m) { return !m ? "at the start" : m % 1440 === 0 ? m / 1440 + (m === 1440 ? " day" : " days") + " before" : m % 60 === 0 ? m / 60 + (m === 60 ? " hour" : " hours") + " before" : m + " min before"; }
function leadsOf(p) { return p ? (Array.isArray(p.remind_mins) ? p.remind_mins.slice() : (p.remind_min != null ? [p.remind_min] : [])) : []; }
function remindSay(l) { l = (l || []).slice().sort(function (a, b) { return b - a; }); return !l.length ? "No reminder" : (l.length === 1 ? "Reminder " : "Reminders ") + l.map(leadSay).join(", "); }
/* the reminder times a new booking starts with: the viewer's own (Profile, Notifications), none when reminders are off */
function myLeads() { var N = W.ScenapseNotify, pr = N && N.prefs && N.prefs(); if (pr && pr.remind === false) return []; var t = N && N.times ? N.times() : null; return t ? t : [15]; }
function tellPhone() { try { if (W.ScenapseNotify) W.ScenapseNotify.sync(); } catch (e) {} }
function run(s) { if (!s) return ""; var m = Math.round(s / 60); return Math.floor(m / 60) + "h " + (m % 60 < 10 ? "0" : "") + (m % 60) + "m"; }

/* a poster or a logo: the picture when it loads, the letter on a tint when it does not */
function pic(cls, src, name, alt) {
 var s = el("span", cls); s.style.setProperty("--c", tint(name)); s.textContent = first(name);
 if (alt) { s.setAttribute("role", "img"); s.setAttribute("aria-label", alt); s.title = alt; } else s.setAttribute("aria-hidden", "true");
 if (src && /^(https:\/\/image\.tmdb\.org\/|\/film-art\/)/.test(src)) {
  var i = new Image(); i.alt = ""; i.decoding = "async"; i.referrerPolicy = "no-referrer";
  i.onload = function () { s.appendChild(i); }; i.src = src.charAt(0) === "/" ? LV.server() + src : src;
 }
 return s;
}
/* the ticket and the tab are printed things: the desktop layer's label sweep (shared/app-desk.js) leaves their type alone */
function printed(root) { if (!root) return; root.__ad = 1; [].forEach.call(root.getElementsByTagName("*"), function (e) { e.__ad = 1; }); }
function debounce(fn, ms) { var t; return function () { var a = arguments; clearTimeout(t); t = setTimeout(function () { fn.apply(null, a); }, ms); }; }

/* ---------- the booked Watches ---------- */
function load() {
 return LV.api("/api/plans").then(function (d) {
  if (!d || !d.plans) return;
  S.plans = d.plans; S.alerts = d.alerts || []; if (d.now_ms) S.skew = d.now_ms - Date.now();
  paint(); tellPhone();
 }, function () {});
}
function upsert(p) { var i; for (i = 0; i < S.plans.length; i++) if (S.plans[i].id === p.id) break; S.plans[i] = p; S.plans.sort(function (a, b) { return a.at_ms - b.at_ms || a.id - b.id; }); paint(); tellPhone(); }
function drop(id) { S.plans = S.plans.filter(function (p) { return p.id !== id; }); paint(); tellPhone(); }
function asked() { return S.plans.filter(function (p) { return p.my_state === "invited"; })[0] || null; }
function next() { return S.plans.filter(function (p) { return (p.my_state === "host" || p.my_state === "in") && p.at_ms > now() - 4 * 3600000; })[0] || null; }
function paint() { tab(); cassette(); }

/* ---------- the tab on Ready to WIRE ---------- */
var TAB = null;
function tab() {
 var p = asked() || next(), bar = D.getElementById("appbar") || D.querySelector(".sc-bar");
 if (!p || !bar) { if (TAB) { TAB.remove(); TAB = null; } D.documentElement.classList.remove("sw-tabbed"); return; }
 var phone = D.documentElement.classList.contains("ap"), wire = bar.querySelector(".ap-wire"), rdw = bar.querySelector(".sc-rdw");
 /* phones: the ticket hangs where there is room for it, over What's next in the Room */
 if (phone && !D.querySelector(".nxh")) { if (TAB) { TAB.remove(); TAB = null; } return; }
 if (phone ? !wire : !rdw) { setTimeout(tab, 300); return; }
 if (!TAB) {
  TAB = el("button", "sw-tab", "<em></em><span></span>" + IC.go); TAB.type = "button";
  TAB.addEventListener("click", function () { var q = asked() || next(); if (q) ticket(q, TAB); }); printed(TAB);
 }
 if (phone) { if (TAB.parentNode !== bar) bar.appendChild(TAB); TAB.style.setProperty("--sw-wh", (wire.querySelector(".ap-wh") || wire).offsetHeight + "px"); room(); }
 else if (TAB.nextSibling !== rdw) rdw.parentNode.insertBefore(TAB, rdw);
 var seat = p.my_state === "invited", due = !seat && (p.due || p.at_ms <= now());
 TAB.className = "sw-tab" + (seat ? " seat" : due ? " due" : "");
 TAB.firstChild.textContent = seat ? "SEAT" : due ? "NOW" : "NEXT";
 TAB.children[1].textContent = p.title + " \u00b7 " + when(p.at_ms);
 TAB.setAttribute("aria-label", (seat ? p.host.viewer_name + " kept you a seat: " : due ? "Starting now: " : "Your next Watch: ") + p.title + ", " + when(p.at_ms));
}
/* phones: the page starts a little lower while a ticket hangs from the bar */
function room() { D.documentElement.classList.add("sw-tabbed"); }

/* ---------- the What's next cassette carries the booking ---------- */
var K0 = null;
function cassette() {
 var k = D.getElementById("wireup"); if (!k) return;
 var kk = k.querySelector(".kk"), kt = k.querySelector(".kt"), p = next(), old = k.querySelector(".sw-kseats");
 if (!kk || !kt) return;
 if (old) old.remove();
 if (!p) { if (K0) { kk.textContent = K0.kk; kt.textContent = K0.kt; k.setAttribute("aria-label", K0.al); k.style.cssText = K0.css; k.classList.remove("sw-booked"); delete k.dataset.how; delete k.dataset.service; delete k.dataset.ref; delete k.dataset.theatre; delete k.dataset.plan; K0 = null; } return; }
 if (!K0) K0 = { kk: kk.textContent, kt: kt.textContent, al: k.getAttribute("aria-label") || "", css: k.style.cssText };
 var img = p.wide || p.poster, same = K0.kt.trim().toLowerCase() === p.title.trim().toLowerCase();
 k.classList.add("sw-booked");
 /* WIRE up on it starts with the booking's own choices (shared/wirestart.js, APP-29) */
 k.dataset.how = p.mode === "splice" ? "splice" : "single"; k.dataset.service = p.place_kind === "streaming" ? (p.place || "") : ""; k.dataset.ref = p.film_ref || ""; k.dataset.theatre = p.place_kind === "theatre" ? "1" : ""; k.dataset.plan = p.my_state === "host" ? p.id : "";
 kk.textContent = when(p.at_ms, true) + (p.place ? " \u00b7 " + p.place : "");
 kt.textContent = p.title; k.setAttribute("aria-label", "WIRE up " + p.title);
 if (!same) { k.style.setProperty("--c1", tint(p.title)); k.style.setProperty("--img", img ? 'url("' + img.replace(/["\\\n]/g, "") + '")' : "none"); k.style.setProperty("--pos", p.wide ? "center" : "center 22%"); }
 if (p.mode === "splice") {
  var s = el("span", "sw-kseats"), who = [p.host].concat(p.seats.filter(function (x) { return x.state !== "out"; }));
  s.setAttribute("aria-label", who.length + " seats"); s.innerHTML = who.map(function (x) { return "<b>" + esc(x.letter) + "</b>"; }).join("");
  kt.insertAdjacentElement("afterend", s);
 }
}

/* ---------- the line ---------- */
function line() {
 var nxh = D.querySelector(".nxh"); if (!nxh || D.querySelector(".sw-line")) return;
 var phone = D.documentElement.classList.contains("ap");
 var L = el("div", "sw-line", '<div class="sw-bar"><span class="sw-lstub">' + IC.stub + '</span><label class="sw-body"><span class="sw-say">I want to watch</span><span class="sw-field"><input type="text" inputmode="search" enterkeyhint="search" autocomplete="off" autocapitalize="words" spellcheck="false" maxlength="80" placeholder="I want to watch\u2026" aria-label="I want to watch: film name" role="combobox" aria-expanded="false" aria-controls="sw-sugg" aria-autocomplete="list"><button type="button" class="sw-x" aria-label="Clear">' + IC.x + '</button></span></label><button type="button" class="sw-ask" aria-label="Suggest my next, by CritAIque" aria-expanded="false" aria-controls="sw-next">' + IC.ask + '<b>Suggest</b></button></div><div class="sw-sugg" id="sw-sugg" role="listbox" aria-label="Films" hidden></div>');
 if (phone) nxh.insertAdjacentElement("afterend", L); else nxh.appendChild(L);
 printed(L);
 suggest(L, phone);
 var inp = L.querySelector("input"), box = L.querySelector(".sw-sugg"), seq = 0, at = -1, rows = [];
 function close() { box.hidden = true; inp.setAttribute("aria-expanded", "false"); at = -1; }
 /* the extension's "I want to watch" line lands here with the film already typed (#want=Sinners, EXT-18) */
 function carried() {
  var m = /^#want(?:=(.*))?$/.exec(location.hash); if (!m) return;
  var q = ""; try { q = decodeURIComponent(m[1] || "").slice(0, 80); } catch (e) {}
  try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
  setTimeout(function () { inp.value = q; try { L.scrollIntoView({ block: "center" }); inp.focus({ preventScroll: true }); } catch (e) {} inp.dispatchEvent(new Event("input", { bubbles: true })); }, 350);
 }
 W.addEventListener("hashchange", carried); setTimeout(carried, 0);
 /* the list is a whole shape (Santhosh, 2026-12-22: "I dont like the dropdown getting cut abruptly"): it ends on a whole row,
    above the keyboard and the phone's tab bar, and scrolls inside itself when there are more films than fit */
 function room() {
  if (box.hidden) return;
  box.style.maxHeight = "";
  if (!rows.length) return;
  var vv = W.visualViewport, end = (vv ? vv.height + vv.offsetTop : W.innerHeight) - 10, tb = D.querySelector(".sc-tabs");
  var b0 = box.getBoundingClientRect(), top = b0.top;
  if (tb) { var r = tb.getBoundingClientRect(), cs = getComputedStyle(tb); if (cs.position === "fixed" && cs.visibility !== "hidden" && r.height > 0 && r.top > top && r.top < end) end = r.top - 10; }
  if (b0.bottom <= end) return;
  /* where each row ends, from the top of the list (a long name makes a taller row) */
  var sy = box.scrollTop, ends = rows.map(function (x) { return x.getBoundingClientRect().bottom - top + sy; }), need = ends[Math.min(3, rows.length) - 1], short = top + need - end;
  /* too little room under the line (it sits low on the screen): the page moves up by what three rows need, where it can */
  if (short > 0) { var y0 = W.scrollY; W.scrollBy(0, Math.ceil(short)); top -= W.scrollY - y0; }
  /* a list that scrolls ends flush on a row: the space under the last row belongs to the end of the list, not to this edge */
  var fit = ends.filter(function (e) { return top + e <= end; }).length;
  if (fit >= rows.length) return;   /* every row fits: the list keeps its own end */
  box.style.maxHeight = Math.ceil(ends[Math.max(Math.min(2, rows.length), fit) - 1]) + "px";
 }
 if (W.visualViewport) W.visualViewport.addEventListener("resize", room);
 W.addEventListener("resize", function () { setTimeout(room, 60); });
 function note(t) { rows = []; box.innerHTML = ""; box.style.maxHeight = ""; box.appendChild(el("p", "sw-note", esc(t))); box.hidden = false; inp.setAttribute("aria-expanded", "true"); }
 function mark(i) { at = i; rows.forEach(function (r, j) { r.classList.toggle("on", j === i); r.setAttribute("aria-selected", j === i ? "true" : "false"); }); if (rows[i]) rows[i].scrollIntoView({ block: "nearest" }); }
 function show(films) {
  box.innerHTML = ""; rows = [];
  films.forEach(function (f) {
   var b = el("button", "sw-opt"); b.type = "button"; b.setAttribute("role", "option");
   b.appendChild(pic("sw-po", f.poster, f.title));
   b.appendChild(el("span", "sw-ot", "<b>" + esc(f.title) + "</b>" + (f.year ? "<small>" + f.year + "</small>" : "")));
   var t = el("span", "sw-tiles");
   var pl = f.places || [], extra = (f.more || 0) + Math.max(0, pl.length - 3);
   pl.slice(0, 3).forEach(function (p) { t.appendChild(pic("sw-pt", p.logo, p.name, p.name)); });
   if (extra) t.appendChild(el("span", "sw-more", "+" + extra));
   if (f.in_theatres) { var th = el("span", "sw-pt th", IC.tk); th.setAttribute("role", "img"); th.setAttribute("aria-label", "In theatres"); th.title = "In theatres"; t.appendChild(th); }
   b.appendChild(t);
   b.addEventListener("click", function () { close(); film(f, inp); });
   box.appendChild(b); rows.push(b);
  });
  box.hidden = false; inp.setAttribute("aria-expanded", "true"); at = -1; box.scrollTop = 0; room();
 }
 var ask = debounce(function (q) {
  var my = ++seq;
  LV.api("/api/film-search?q=" + encodeURIComponent(q) + "&region=" + region()).then(function (d) {
   if (my !== seq) return;
   if (d && d.films && d.films.length) show(d.films); else note("No film by that name.");
  }, function (e) { if (my === seq) note(e && e.status === 429 ? "Slow down a moment, then try again." : (e && e.message) || "The film list could not be reached."); });
 }, 240);
 inp.addEventListener("input", function () {
  var q = inp.value.replace(/\s+/g, " ").trim(); L.classList.toggle("has", !!inp.value);
  if (q.length < 2) { seq++; close(); return; }
  ask(q);
 });
 inp.addEventListener("keydown", function (e) {
  if (e.key === "Escape") { if (!box.hidden) { close(); e.stopPropagation(); } else inp.blur(); return; }
  if (box.hidden || !rows.length) return;
  if (e.key === "ArrowDown") { e.preventDefault(); mark((at + 1) % rows.length); }
  else if (e.key === "ArrowUp") { e.preventDefault(); mark((at - 1 + rows.length) % rows.length); }
  else if (e.key === "Enter") { e.preventDefault(); rows[at < 0 ? 0 : at].click(); }
 });
 inp.addEventListener("focus", function () { if (rows.length && inp.value.trim().length > 1) { box.hidden = false; inp.setAttribute("aria-expanded", "true"); room(); } });
 L.querySelector(".sw-x").addEventListener("click", function () { inp.value = ""; L.classList.remove("has"); seq++; rows = []; close(); inp.focus(); });
 D.addEventListener("pointerdown", function (e) { if (!L.contains(e.target)) close(); }, true);
 /* the Room's cord leaves from under the line now: let the page measure again */
 try { W.dispatchEvent(new Event("resize")); } catch (e) {}
}

/* ---------- Suggest my next (CritAIque, seq 148). GET /api/suggest-next ->
   {state: ready|queued|too_few|off|failed, have, need, source: rack|trending|scenapse, films:[{ref,title,year,poster,reason}]}.
   ready: the viewer's own picks with a reason code wrote. too_few: how many REelVIEWs so far, then the films watched most now. ---------- */
var SHELF = { trending: "Most watched this week", scenapse: "Watched most on Scenapse" };
function suggest(L, phone) {
 var btn = L.querySelector(".sw-ask"), box = el("div", "sw-next"), scrimEl = null, seq = 0, poll = null, tries = 0;
 box.id = "sw-next"; box.hidden = true; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "Suggest my next");
 if (phone) D.body.appendChild(box); else L.appendChild(box);
 function head(t) { return '<div class="sw-nh">' + IC.ask + "<span>" + esc(t) + "</span></div>"; }
 function skel() { var h = ""; for (var i = 0; i < 3; i++) h += '<div class="sw-nr sk" aria-hidden="true"><span class="sw-po"></span><span class="sw-nt"><i style="width:70%"></i><i style="width:45%"></i></span></div>'; return h; }
 function rowsOf(films, ranked) {
  return films.slice(0, 3).map(function (f, i) {
   var line = ranked ? (f.year ? String(f.year) : "") : (f.reason || "");
   return '<button type="button" class="sw-nr" data-i="' + i + '">' + (ranked ? '<span class="sw-rk">' + (i + 1) + "</span>" : "") + '<span class="sw-po-slot"></span><span class="sw-nt"><b>' + esc(f.title) + "</b>" + (line ? "<small>" + esc(line) + "</small>" : "") + '</span><span class="sw-np" aria-hidden="true">Plan</span></button>';
  }).join("");
 }
 function block(lead, title, line) { return '<div class="sw-few">' + lead + "<span><b>" + esc(title) + "</b><small>" + esc(line) + "</small></span></div>"; }
 function draw(d) {
  var films = (d && d.films) || [], st = d && d.state, h = "";
  if (st === "ready" && films.length) h = head("CritAIque \u00b7 from your Rack") + rowsOf(films, false);
  else {
   if (st === "too_few") {
    var need = d.need || 3, have = Math.max(0, Math.min(need, d.have || 0)), dots = "";
    for (var i = 0; i < need; i++) dots += i < have ? '<i class="on"></i>' : "<i></i>";
    h = block('<span class="sw-dots" aria-hidden="true">' + dots + "</span>", have + " of " + need + " REelVIEWs", (need - have) + " more and CritAIque picks for you");
   } else if (st === "no_pattern") h = block('<span class="sw-dots" aria-hidden="true"><i class="on"></i><i class="on"></i><i class="on"></i></span>', "Nothing repeats yet", "No kind of scene has held you twice");
   else if (st === "queued") h = block('<span class="sw-dots sw-spin" aria-hidden="true"><i class="on"></i><i></i><i></i></span>', "CritAIque is picking", "Your picks land here in a moment");
   h = head("CritAIque") + h;
   if (films.length) h += '<div class="sw-nsub">' + esc(SHELF[d.source] || SHELF.trending) + "</div>" + rowsOf(films, true) + (d.source === "scenapse" ? "" : '<p class="sw-cred">Trending from TMDB</p>');
   else if (st !== "too_few" && st !== "no_pattern" && st !== "queued") h += '<p class="sw-note">No picks right now. Try again soon.</p>';
  }
  box.innerHTML = h; printed(box);
  [].forEach.call(box.querySelectorAll(".sw-nr[data-i]"), function (b) {
   var f = films[+b.getAttribute("data-i")];
   b.replaceChild(pic("sw-po", f.poster, f.title), b.querySelector(".sw-po-slot"));
   b.setAttribute("aria-label", "Plan " + f.title);
   b.addEventListener("click", function () { close(); film({ ref: f.ref || null, title: f.title, year: f.year || null, poster: f.poster || null }, btn); });
  });
  if (st === "queued" && tries < 10) { tries++; poll = setTimeout(ask, 3000); }
 }
 function ask() {
  var my = ++seq;
  LV.api("/api/suggest-next?region=" + region()).then(function (d) { if (my === seq && !box.hidden) draw(d); },
   function (e) { if (my === seq && !box.hidden) draw({ state: e && e.status === 404 ? "off" : "failed" }); });
 }
 function open() {
  clearTimeout(poll); tries = 0; box.innerHTML = head("CritAIque") + skel(); printed(box);
  box.hidden = false; btn.setAttribute("aria-expanded", "true");
  if (phone) {
   scrimEl = el("div", "sw-nscrim"); scrimEl.addEventListener("click", close); D.body.insertBefore(scrimEl, box);
   box.classList.add("off"); requestAnimationFrame(function () { requestAnimationFrame(function () { if (scrimEl) scrimEl.classList.add("in"); box.classList.remove("off"); }); });
  }
  ask(); box.setAttribute("tabindex", "-1"); box.focus({ preventScroll: true });
 }
 function close() {
  if (box.hidden) return; seq++; clearTimeout(poll); btn.setAttribute("aria-expanded", "false");
  if (phone) { var sc = scrimEl; scrimEl = null; box.classList.add("off"); if (sc) sc.classList.remove("in"); setTimeout(function () { box.hidden = true; if (sc) sc.remove(); }, 260); }
  else box.hidden = true;
 }
 btn.addEventListener("click", function () { if (box.hidden) open(); else close(); });
 box.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.preventDefault(); close(); btn.focus(); } });
 D.addEventListener("pointerdown", function (e) { if (!phone && !box.hidden && !box.contains(e.target) && !btn.contains(e.target)) close(); }, true);
}

/* ---------- overlays ---------- */
function scrim(onClose) {
 var s = el("div", "sw-scrim"); s.addEventListener("click", onClose); D.body.appendChild(s);
 requestAnimationFrame(function () { s.classList.add("in"); }); return s;
}
function trap(box, onClose) {
 return function (e) {
  if (e.key === "Escape") { e.preventDefault(); onClose(); return; }
  if (e.key !== "Tab") return;
  var f = [].filter.call(box.querySelectorAll("button,input,a[href]"), function (x) { return !x.disabled && x.offsetParent !== null; });
  if (!f.length) return; var a = f[0], z = f[f.length - 1];
  if (e.shiftKey && D.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && D.activeElement === z) { e.preventDefault(); a.focus(); }
 };
}
function shut() {
 [WIN, TKW].forEach(function (o) { if (!o) return; D.removeEventListener("keydown", o.key, true); o.box.remove(); if (o.scrim) o.scrim.remove(); });
 WIN = TKW = null; D.documentElement.style.overflow = "";
 if (lastFocus && lastFocus.isConnected) { try { lastFocus.focus({ preventScroll: true }); } catch (e) {} } lastFocus = null;
}

/* ---------- the film window: one chain, HOW, WHERE, WHEN, WHO, BOOK ---------- */
/* f: a film from the search, or (changing a booked Watch) the plan's own film; plan: the booked Watch being changed.
   The steps hang down the left like a strip of tape; each shows what was picked. A new booking opens on HOW;
   a change opens on BOOK with every step already filled. */
var STEPS = ["how", "where", "when", "who", "book"], SAY = { how: "How", where: "Where", when: "When", who: "Who", book: "Book" };
var SIC = {
 how: '<rect x="2" y="3.5" width="12" height="8" rx="1.5"/><path d="M5.5 14h5"/>',
 where: '<path d="M8 14.5s5-4.3 5-8.2a5 5 0 00-10 0c0 3.9 5 8.2 5 8.2z"/><circle cx="8" cy="6.3" r="1.7"/>',
 when: '<rect x="2" y="3" width="12" height="11" rx="2"/><path d="M2 6.5h12M5.5 1.5v3M10.5 1.5v3"/>',
 who: '<circle cx="6" cy="5.5" r="2.4"/><path d="M1.8 13.5c.5-2.4 2.2-3.6 4.2-3.6s3.7 1.2 4.2 3.6M11 3.4a2.3 2.3 0 010 4.3M12.4 9.9c1 .5 1.6 1.6 1.8 3.6"/>',
 book: '<path d="M2 5.5V4h12v1.5a1.8 1.8 0 000 3.6V12H2V9.1a1.8 1.8 0 000-3.6z"/><path d="M10 4.5v7" stroke-dasharray="1.4 1.6"/>',
 ok: '<path d="M3.5 8.4l3 3 6-6.4"/>',
 tv: '<rect x="2" y="3.5" width="12" height="8" rx="1.5"/><path d="M5.5 14h5"/>',
 th: '<path d="M1.5 4h13v2.4a1.6 1.6 0 000 3.2V12h-13V9.6a1.6 1.6 0 000-3.2z"/><path d="M6 4v8" stroke-dasharray="1.4 1.3"/>',
 one: '<circle cx="8" cy="5.5" r="2.6"/><path d="M3.2 14c.6-2.8 2.5-4.2 4.8-4.2s4.2 1.4 4.8 4.2"/>',
 plus: '<path d="M8 3v10M3 8h10"/>',
 up: '<path d="M4 10l4-4 4 4"/>', dn: '<path d="M4 6l4 4 4-4"/>', lt: '<path d="M10 3L5 8l5 5"/>', rt: '<path d="M6 3l5 5-5 5"/>',
 lock: '<rect x="3" y="7" width="10" height="7" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 015 0v2"/>',
 find: '<circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5L14 14"/>'
};
function sv(k, w) { return '<svg aria-hidden="true" width="' + (w || 16) + '" height="' + (w || 16) + '" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + SIC[k] + "</svg>"; }
var REM0 = [10, 120, 1440];
var TIMES = [1080, 1110, 1140, 1170, 1200, 1230, 1260, 1290];
/* theatres this viewer named before: the booked Watches, and a short list kept in this browser */
var THK = "scenapse-theatres";
function theatres() {
 var out = [], seen = {}, kept = [];
 try { kept = JSON.parse(localStorage.getItem(THK) || "[]") || []; } catch (e) { kept = []; }
 S.plans.filter(function (p) { return p.place_kind === "theatre" && p.place; }).map(function (p) { return p.place; }).concat(kept).forEach(function (n) {
  if (typeof n !== "string") return; var k = n.trim().toLowerCase(); if (k && !seen[k]) { seen[k] = 1; out.push(n.trim()); }
 });
 return out.slice(0, 12);
}
function keepTheatre(n) {
 if (!n) return; var kept = []; try { kept = JSON.parse(localStorage.getItem(THK) || "[]") || []; } catch (e) {}
 kept = [n].concat(kept.filter(function (x) { return typeof x === "string" && x.toLowerCase() !== n.toLowerCase(); })).slice(0, 12);
 try { localStorage.setItem(THK, JSON.stringify(kept)); } catch (e) {}
}
var CALK = "scenapse-cal";
function calPick() { var v = ""; try { v = localStorage.getItem(CALK) || ""; } catch (e) {} if (v === "file" && inApp()) v = ""; return v === "file" || v === "none" ? v : "google"; }

function film(f, from, plan) {
 shut(); lastFocus = from || D.activeElement;
 var t0 = now(), dflt = new Date(t0); dflt.setHours(20, 30, 0, 0);
 if (dflt.getTime() < t0 + 10 * 60000) { dflt = new Date(t0 + 40 * 60000); dflt.setMinutes(dflt.getMinutes() < 30 ? 30 : 60, 0, 0); }
 var d0 = plan ? new Date(plan.at_ms) : dflt;
 var DR = { step: plan ? "book" : "how", mode: plan ? plan.mode : null, kind: plan ? plan.place_kind : null, place: plan ? (plan.place || "") : null,
  day: day0(d0.getTime()), min: d0.getHours() * 60 + d0.getMinutes(), month: null, timed: !!plan, now: !plan && !!W.ScenapseStart,   /* WHEN opens on Now (APP-29) */
  reminds: plan ? leadsOf(plan) : myLeads(), extra: [], ed: { open: false, n: 30, u: "min" }, cal: calPick(), seats: plan ? plan.seats.slice() : [], places: [], loaded: false, busy: false, other: false, thq: plan && plan.place_kind === "theatre" ? plan.place || "" : "", thOpen: false, thAt: -1 };
 var m0 = new Date(DR.day); DR.month = new Date(m0.getFullYear(), m0.getMonth(), 1).getTime();
 var box = el("div", "sw-win"); box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", f.title);
 box.innerHTML =
  '<button type="button" class="sw-close" aria-label="Close">' + IC.x + '</button>' +
  '<aside class="sw-side"><header class="sw-head"><div class="sw-hd"><h2></h2><span class="sw-meta"></span><div class="sw-cnt" hidden></div></div></header>' +
  '<ol class="sw-chain" aria-label="Steps"><li class="sw-tape" aria-hidden="true"><i></i></li></ol><p class="sw-credit" hidden></p></aside>' +
  '<div class="sw-main"><div class="sw-pane"></div><div class="sw-foot"><span class="sw-sum" role="status"></span><button type="button" class="sw-book"></button></div></div>';
 var q = function (s) { return box.querySelector(s); }, pane = q(".sw-pane"), chain = q(".sw-chain");
 q(".sw-head").insertBefore(pic("sw-po", f.poster, f.title), q(".sw-hd"));
 var h2 = q("h2"); h2.textContent = f.title; if (f.title.length > 14) h2.className = "l";
 q(".sw-meta").textContent = [f.year, run(f.runtime_s)].filter(Boolean).join(" \u00b7 ");
 STEPS.forEach(function (k) {
  var li = el("li"), b = el("button", "sw-st", '<span class="sw-node">' + sv(k) + '</span><span class="sw-lab"><b>' + SAY[k] + '</b><span></span></span>');
  b.type = "button"; b.setAttribute("data-s", k); b.addEventListener("click", function () { go(k); }); li.appendChild(b); chain.appendChild(li);
 });
 printed(chain);   /* HOW, WHERE, WHEN, WHO, BOOK stay printed in capitals: the desktop label sweep leaves them alone */
 function close() { shut(); }
 q(".sw-close").addEventListener("click", close);

 /* ---- what each step holds ---- */
 function at() { return DR.day + DR.min * 60000; }
 function held() { return DR.seats.filter(function (s) { return s.state !== "out"; }); }
 function placeSay() { return DR.kind === "theatre" ? (DR.place || "") : DR.place || (DR.place === "" ? "At home" : ""); }
 function val(k) {
  if (k === "how") return DR.kind === "theatre" ? "Theatre" : DR.kind === "streaming" ? "Streaming" : "";
  if (k === "where") return done("where") ? placeSay() : "";
  if (k === "when") return DR.now ? (DR.whenSeen ? "Now" : "") : DR.timed ? dateOf(at()) + ", " + clock(at()) : "";
  if (k === "who") { var n = held().length + 1; return DR.mode === "single" ? "Just me" : DR.mode === "splice" ? "Splice, " + n + (n === 1 ? " seat" : " seats") : ""; }
  return "";
 }
 function done(k) {
  if (k === "how") return !!DR.kind;
  if (k === "where") return DR.kind === "theatre" ? !!(DR.place || "").trim() : DR.kind === "streaming" && DR.place != null;
  if (k === "when") return (DR.now && DR.whenSeen) || (!DR.now && DR.timed && at() >= now() - 60000);     /* Now counts once WHEN has been looked at, not before */
  if (k === "who") return !!DR.mode;
  return false;
 }
 function open(k) { for (var i = 0; i < STEPS.indexOf(k); i++) if (!done(STEPS[i])) return false; return true; }
 function go(k) { if (!open(k)) return; DR.step = k; if (k === "when") DR.whenSeen = true; DR.thOpen = false; draw(true); }
 function after(k) { setTimeout(function () { if (WIN && WIN.box === box && DR.step === k) go(STEPS[STEPS.indexOf(k) + 1]); }, 260); }

 /* ---- the chain ---- */
 function drawChain() {
  var last = -1;
  [].forEach.call(chain.querySelectorAll(".sw-st"), function (b, i) {
   var k = b.getAttribute("data-s"), on = DR.step === k, ok = done(k) && !on, can = open(k), v = val(k);
   b.className = "sw-st" + (on ? " on" : "") + (ok ? " ok" : "") + (can ? "" : " no");
   b.disabled = !can; if (on) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current");
   b.querySelector(".sw-node").innerHTML = sv(ok ? "ok" : k);
   b.querySelector(".sw-lab span").textContent = v || (on ? "Pick" : "");
   b.setAttribute("aria-label", SAY[k] + (v ? ": " + v : on ? ", this step" : ""));
   if (done(k)) last = i;
  });
  requestAnimationFrame(function () {
   var bs = chain.querySelectorAll(".sw-node"), tape = chain.querySelector(".sw-tape i"); if (!bs.length || !tape) return;
   var c = chain.getBoundingClientRect(), a = bs[0].getBoundingClientRect(), z = bs[Math.min(last + 1, 4)].getBoundingClientRect();
   tape.style.top = (a.top + a.height / 2 - c.top) + "px"; tape.style.height = last < 0 ? "0px" : Math.max(0, z.top - a.top) + "px";
  });
 }

 /* ---- the panes ---- */
 function head(t, s) { return '<h3 class="sw-h3" tabindex="-1">' + t + '</h3>' + (s ? '<p class="sw-lede">' + s + "</p>" : ""); }
 function opt(attr, on, icon, t, s) { return '<button type="button" class="sw-opt2" ' + attr + ' aria-pressed="' + (on ? "true" : "false") + '"><span class="sw-oi">' + sv(icon, 22) + "</span><b>" + t + "</b><span>" + s + "</span></button>"; }
 function paneHow() {
  return head("How will you watch?", "Pick one") + '<div class="sw-opts">' +
   opt('data-how="streaming"', DR.kind === "streaming", "tv", "Streaming", "At home, on a service") +
   opt('data-how="theatre"', DR.kind === "theatre", "th", "Theatre", "On the big screen") + "</div>";
 }
 function prow(p, tag) {
  var on = DR.kind === "streaming" && DR.place === p.name;
  return '<button type="button" class="sw-pl" data-p="' + esc(p.name) + '" aria-pressed="' + on + '"><span class="sw-pt" data-logo="' + esc(p.logo || "") + '"></span><b>' + esc(p.name) + "</b><small>" + tag + "</small></button>";
 }
 function paneWhere() {
  if (DR.kind === "theatre") {
   return head("Which theatre?", "Type its name") +
    '<label class="sw-k" for="sw-thq">Theatre name</label><div class="sw-field2"><span>' + sv("where", 18) + '</span><input id="sw-thq" class="sw-thq" type="text" maxlength="80" autocomplete="off" placeholder="The theatre\u2019s name" role="combobox" aria-expanded="false" aria-controls="sw-thl" aria-autocomplete="list"></div>' +
    '<div class="sw-dd" id="sw-thl" role="listbox" aria-label="Theatres" hidden></div>' +
    '<div class="sw-picked" hidden></div>' +
    '<p class="sw-hint">' + sv("when", 14) + "Pick your showtime next</p>";
  }
  if (!DR.loaded) return head("Where are you streaming it?", "") + '<p class="sw-note">Finding where it plays</p>';
  var P = DR.P || { stream: [], rent: [], buy: [] }, h = head("Where are you streaming it?", DR.places.length ? "Services that have it" : "No services found for it here");
  var buy = {}; P.buy.forEach(function (p) { buy[p.name] = 1; });
  if (P.stream.length) h += '<span class="sw-k">Stream</span><div class="sw-pls">' + P.stream.map(function (p) { return prow(p, "Included"); }).join("") + "</div>";
  var rb = P.rent.concat(P.buy.filter(function (p) { return !P.rent.some(function (r) { return r.name === p.name; }); }));
  if (rb.length) h += '<span class="sw-k">Rent or buy</span><div class="sw-pls">' + rb.map(function (p) { var r = P.rent.some(function (x) { return x.name === p.name; }); return prow(p, r && buy[p.name] ? "Rent or buy" : r ? "Rent" : "Buy"); }).join("") + "</div>";
  h += '<span class="sw-k">Other</span><div class="sw-pls"><button type="button" class="sw-pl" data-p="" aria-pressed="' + (DR.kind === "streaming" && DR.place === "") + '"><span class="sw-pt th" aria-hidden="true">' + sv("tv", 16) + "</span><b>At home, another way</b><small>Any</small></button></div>";
  return h;
 }
 function paneWhen() {
  var mo = new Date(DR.month), y = mo.getFullYear(), m = mo.getMonth(), lead = (new Date(y, m, 1).getDay() + 6) % 7, n = new Date(y, m + 1, 0).getDate(), t = day0(now());
  var minM = new Date(new Date(t).getFullYear(), new Date(t).getMonth(), 1).getTime(), maxT = t + 365 * 86400000;
  var cal = '<div class="sw-cal2" role="group" aria-label="' + MONL[m] + " " + y + '">' + ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map(function (d) { return '<span class="sw-wd" aria-hidden="true">' + d + "</span>"; }).join("");
  for (var i = 0; i < lead; i++) cal += "<span></span>";
  for (var d = 1; d <= n; d++) { var dt = new Date(y, m, d).getTime(), past = dt < t || dt > maxT; cal += '<button type="button" data-day="' + dt + '" class="' + (dt === t ? "td" : "") + '" aria-pressed="' + (DR.timed && dt === DR.day) + '" aria-label="' + dateOf(dt) + '"' + (past ? " disabled" : "") + ">" + d + "</button>"; }
  cal += "</div>";
  var where = DR.kind === "theatre" ? sv("th", 14) + esc(DR.place) : sv("tv", 14) + esc(DR.place ? DR.place + ", at home" : "At home");
  var today = DR.day === t, nm = (now() - t) / 60000, slots = TIMES.filter(function (x) { return !today || x > nm + 5; });
  if (today && slots.length < 4) { slots = []; for (i = Math.ceil((nm + 10) / 30) * 30; i < 1440 && slots.length < 6; i += 30) slots.push(i); }
  var times = slots.map(function (x) { return '<button type="button" class="sw-chip m" data-min="' + x + '" aria-pressed="' + (DR.timed && !DR.other && x === DR.min) + '">' + mclock(x) + "</button>"; }).join("");
  var hh = Math.floor(DR.min / 60), mm = DR.min % 60;
  var spin = DR.other ? '<div class="sw-spin" role="group" aria-label="Pick a time"><span class="sw-sp1"><button type="button" data-adj="60" aria-label="One hour later">' + sv("up", 14) + '</button><b>' + (hh % 12 || 12) + '</b><button type="button" data-adj="-60" aria-label="One hour earlier">' + sv("dn", 14) + '</button></span><i>:</i><span class="sw-sp1"><button type="button" data-adj="5" aria-label="Five minutes later">' + sv("up", 14) + '</button><b>' + (mm < 10 ? "0" : "") + mm + '</b><button type="button" data-adj="-5" aria-label="Five minutes earlier">' + sv("dn", 14) + '</button></span><span class="sw-ap"><button type="button" data-ap="0" aria-pressed="' + (hh < 12) + '">AM</button><button type="button" data-ap="1" aria-pressed="' + (hh >= 12) + '">PM</button></span></div>' : "";
  /* Now first: watching right away, or starting the Watch from the phone. Later keeps the calendar. */
  var pick = plan || !W.ScenapseStart ? "" : '<div class="sw-opts sw-nowp">' + opt('data-now="1"', DR.now, "tv", "Now", "WIRE up right away") + opt('data-now="0"', !DR.now, "when", "Later", "Pick a day and time") + "</div>";
  if (DR.now) return head("When?", "") + '<span class="sw-where2">' + where + "</span>" + pick;
  return head("When?", "") + '<span class="sw-where2">' + where + "</span>" + pick +
   '<div class="sw-when"><div><div class="sw-mh"><b>' + MONL[m] + " " + y + '</b><button type="button" class="sw-nav" data-mo="-1" aria-label="Previous month"' + (DR.month <= minM ? " disabled" : "") + ">" + sv("lt") + '</button><button type="button" class="sw-nav" data-mo="1" aria-label="Next month"' + (new Date(y, m + 1, 1).getTime() > maxT ? " disabled" : "") + ">" + sv("rt") + "</button></div>" + cal + "</div>" +
   '<div><span class="sw-k">' + (DR.kind === "theatre" ? "Your showtime" : "Start at") + '</span><div class="sw-times2">' + times +
   '<button type="button" class="sw-chip m dash" data-other aria-pressed="' + DR.other + '">Other time</button></div>' + spin + "</div></div>";
 }
 function paneWho() {
  var h = head("Who\u2019s watching?", "") + '<div class="sw-opts">' +
   opt('data-mode="single"', DR.mode === "single", "one", "Single", "Just me") +
   opt('data-mode="splice"', DR.mode === "splice", "who", "Splice", "Up to five seats") + "</div>";
  if (DR.mode === "splice") h += '<div class="sw-sp"><ul class="sw-seats"></ul><label class="sw-k" for="sw-vn">Give a seat by ViewerName</label><div class="sw-field2"><span>' + sv("find", 18) + '</span><input id="sw-vn" class="sw-vn" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="20" placeholder="ViewerName"></div><div class="sw-hits"></div><p class="sw-say2" role="status"></p>' +
   '<span class="sw-k">Or let friends scan in</span><button type="button" class="sw-qr" data-qr><i>' + QRI + '</i><span><b>Share a QR</b><small>' + (soon() ? "Starting soon: this reaches them first" : "Book now, seats fill later") + "</small></span>" + sv("rt") + "</button></div>";
  return h;
 }
 function remChips() {
  var all = REM0.concat(myLeads(), DR.reminds, DR.extra).filter(function (x, i, a) { return a.indexOf(x) === i; }).sort(function (a, b) { return a - b; });
  return all.map(function (x) { var l = leadSay(x); l = l.charAt(0).toUpperCase() + l.slice(1); return '<button type="button" class="sw-chip" data-rem="' + x + '" aria-pressed="' + (DR.reminds.indexOf(x) >= 0) + '">' + l + "</button>"; }).join("") +
   '<button type="button" class="sw-chip dash" data-ed aria-expanded="' + DR.ed.open + '">' + (DR.ed.open ? "Close" : "Other time") + "</button>";
 }
 function paneBook() {
  var rec = [["how", "How"], ["where", "Where"], ["when", "When"], ["who", "Who"]].map(function (r) { return '<button type="button" data-go="' + r[0] + '"><span>' + r[1] + "</span><b>" + esc(val(r[0])) + "</b></button>"; }).join("");
  var ed = DR.ed.open ? '<div class="sw-ed"><button type="button" class="sw-stp" data-n="-1" aria-label="Less">&minus;</button><b aria-live="polite">' + DR.ed.n + '</b><button type="button" class="sw-stp" data-n="1" aria-label="More">+</button><span class="sw-u" role="group" aria-label="Unit">' +
   [["min", "Min"], ["hr", "Hrs"], ["day", "Days"]].map(function (u) { return '<button type="button" data-u="' + u[0] + '" aria-pressed="' + (DR.ed.u === u[0]) + '">' + u[1] + "</button>"; }).join("") + '</span><button type="button" class="sw-add" data-add>Add</button></div>' : "";
  var cals = [["google", "Google Calendar"], ["file", "Calendar file"], ["none", "None"]].filter(function (c) { return !(c[0] === "file" && inApp()); });
  if (DR.now) return head("Ready to WIRE up", "") + '<div class="sw-recap">' + rec + "</div>";
  return head(plan ? "Change the Watch" : "Book the Watch", "") + '<div class="sw-recap">' + rec + "</div>" +
   '<span class="sw-k">Remind me</span><div class="sw-chips">' + remChips() + "</div>" + ed + '<p class="sw-say2 sw-rsay" role="status"></p>' +
   (plan ? "" : '<span class="sw-k">Add to calendar</span><div class="sw-chips">' + cals.map(function (c) { return '<button type="button" class="sw-chip" data-cal="' + c[0] + '" aria-pressed="' + (DR.cal === c[0]) + '">' + (c[0] !== "none" ? sv("when", 15) : "") + c[1] + "</button>"; }).join("") + "</div>");
 }
 var PANES = { how: paneHow, where: paneWhere, when: paneWhen, who: paneWho, book: paneBook }, shown = null;
 function draw(fresh) {
  box.setAttribute("data-step", DR.step);
  var keep = fresh || shown !== DR.step ? 0 : pane.scrollTop;
  pane.innerHTML = PANES[DR.step]();
  logos(pane);
  if (DR.step === "who" && DR.mode === "splice") seats();
  if (DR.step === "where" && DR.kind === "theatre") theatreBox();
  if (DR.step === "who" && DR.mode === "splice") seatFind();
  pane.scrollTop = keep;
  if (fresh || shown !== DR.step) { shown = DR.step; pane.scrollTop = 0; var h3 = pane.querySelector(".sw-h3"); if (h3 && fresh) try { h3.focus({ preventScroll: true }); } catch (e) {} }
  drawChain(); foot();
 }
 function logos(root) {
  [].forEach.call(root.querySelectorAll(".sw-pt[data-logo]"), function (s) {
   var b = s.closest("[data-p]"), n = b ? b.getAttribute("data-p") : ""; var p = pic("sw-pt", s.getAttribute("data-logo"), n); s.replaceWith(p);
  });
 }
 function problem() {
  if (DR.step !== "book") return "";
  if (DR.now) return DR.kind === "theatre" && !(DR.place || "").trim() ? "Name the theatre" : "";
  if (at() < now() - 60000) return "That time has passed";
  if (DR.kind === "theatre" && !(DR.place || "").trim()) return "Name the theatre";
  return "";
 }
 function foot(msg) {
  var s = q(".sw-sum"), b = q(".sw-book"), bad = msg || problem(), i = STEPS.indexOf(DR.step), nx = STEPS[i + 1];
  s.classList.toggle("bad", !!bad);
  s.textContent = bad || STEPS.slice(0, 4).map(val).filter(Boolean).join(" \u00b7 ") || "Nothing picked yet";
  if (DR.step === "book") { b.textContent = plan ? "Save changes" : DR.now ? "WIRE up" : "Book the Watch"; b.disabled = DR.busy || (!msg && !!bad); b.hidden = false; }
  else { b.textContent = "Next: " + SAY[nx]; b.disabled = !done(DR.step); b.hidden = DR.step === "how"; }
 }

 /* ---- theatre: a typed name with a dropdown of the ones named before ---- */
 function theatreBox() {
  var inp = q(".sw-thq"), dd = q(".sw-dd"), pk = q(".sw-picked"), rows = [];
  inp.value = DR.thq;
  function picked() { pk.hidden = !(DR.place || "").trim() || DR.thOpen; if (!pk.hidden) pk.innerHTML = '<span class="sw-pi">' + sv("th", 18) + "</span><span><b>" + esc(DR.place) + "</b><small>Your theatre</small></span>"; }
  function list() {
   var v = inp.value.replace(/\s+/g, " ").trim(), lv = v.toLowerCase(), all = theatres(), got = all.filter(function (n) { return !lv || n.toLowerCase().indexOf(lv) >= 0; }).slice(0, 6), h = "";
   rows = [];
   got.forEach(function (n) { var j = n.toLowerCase().indexOf(lv), nm = lv && j >= 0 ? esc(n.slice(0, j)) + "<mark>" + esc(n.slice(j, j + v.length)) + "</mark>" + esc(n.slice(j + v.length)) : esc(n); rows.push(n); h += '<button type="button" role="option" data-th="' + (rows.length - 1) + '"><span class="sw-pi">' + sv("where", 16) + "</span><span><b>" + nm + "</b><small>Named before</small></span></button>"; });
   if (v && !all.some(function (n) { return n.toLowerCase() === lv; })) { rows.push(v); h += '<button type="button" role="option" data-th="' + (rows.length - 1) + '"><span class="sw-pi">' + sv("plus", 16) + "</span><span><b>Use \u201c" + esc(v) + "\u201d</b><small>As you typed it</small></span></button>"; }
   if (!h) h = '<p class="sw-note">Type the theatre\u2019s name</p>';
   dd.innerHTML = h; DR.thAt = -1;
   dd.hidden = !DR.thOpen; inp.setAttribute("aria-expanded", DR.thOpen ? "true" : "false"); picked();
  }
  function take(n) { DR.place = n; DR.thq = n; inp.value = n; DR.thOpen = false; keepTheatre(n); list(); drawChain(); foot(); after("where"); }
  inp.addEventListener("focus", function () { DR.thOpen = true; list(); });
  inp.addEventListener("input", function () { DR.thq = inp.value; DR.place = ""; DR.thOpen = true; list(); drawChain(); foot(); });
  inp.addEventListener("keydown", function (e) {
   var bs = dd.querySelectorAll("button");
   if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (!bs.length) return; DR.thAt = (DR.thAt + (e.key === "ArrowDown" ? 1 : -1) + bs.length) % bs.length; [].forEach.call(bs, function (b, j) { b.classList.toggle("on", j === DR.thAt); b.setAttribute("aria-selected", j === DR.thAt ? "true" : "false"); }); }
   else if (e.key === "Enter") { e.preventDefault(); var b = bs[DR.thAt < 0 ? 0 : DR.thAt]; if (b) b.click(); }
   else if (e.key === "Escape" && DR.thOpen) { e.preventDefault(); e.stopPropagation(); DR.thOpen = false; list(); }
  });
  dd.addEventListener("click", function (e) { var b = e.target.closest("button[data-th]"); if (b) take(rows[+b.getAttribute("data-th")]); });
  box.addEventListener("pointerdown", function (e) { if (DR.thOpen && !e.target.closest(".sw-field2,.sw-dd") && q(".sw-thq")) { DR.thOpen = false; list(); } });
  list();
  if (!DR.place) setTimeout(function () { try { inp.focus({ preventScroll: true }); } catch (e) {} }, 60);
 }

 /* ---- seats ---- */
 function told(t, bad) { var s = pane.querySelector(".sw-sp .sw-say2"); if (s) { s.textContent = t || ""; s.classList.toggle("bad", !!bad); } }
 function seats() {
  var ul = pane.querySelector(".sw-seats"); if (!ul) return;
  var h = held(), i, li; ul.innerHTML = "";
  li = el("li", "sw-seat f you", "<i><b>" + esc(first(me())) + "</b></i>You"); ul.appendChild(li);
  h.forEach(function (s) {
   li = el("li", "sw-seat f", "<i><b>" + esc(s.letter) + "</b></i>" + (s.state === "in" ? "Coming" : plan ? "Invited" : "Held"));
   var x = el("button", "", IC.xs); x.type = "button"; x.setAttribute("aria-label", "Take back the seat from " + s.viewer_name); x.title = s.viewer_name;
   x.addEventListener("click", function () { unseat(s); }); li.firstChild.appendChild(x); ul.appendChild(li);
  });
  for (i = h.length; i < 4; i++) ul.appendChild(el("li", "sw-seat", "<i></i>Open"));
  var find = pane.querySelector(".sw-vn"); if (find) { find.disabled = h.length >= 4; find.placeholder = h.length >= 4 ? "All five seats are taken" : "ViewerName"; }
 }
 function unseat(s) {
  if (!plan) { DR.seats = DR.seats.filter(function (x) { return x !== s; }); seats(); told(""); drawChain(); foot(); return; }
  LV.api("/api/plans/" + plan.id + "/seats/remove", { json: { viewer_name: s.viewer_name } }).then(function (d) { plan = d.plan; DR.seats = plan.seats.slice(); upsert(plan); seats(); told(""); drawChain(); foot(); }, function (e) { told(e.message, true); });
 }
 function give(v) {
  var hits = pane.querySelector(".sw-hits"), find = pane.querySelector(".sw-vn"); if (hits) hits.innerHTML = ""; if (find) find.value = "";
  if (!plan) { if (held().length < 4 && !DR.seats.some(function (s) { return s.viewer_name === v.viewer_name; })) DR.seats.push({ viewer_name: v.viewer_name, letter: v.letter, state: "invited" }); seats(); told(""); drawChain(); foot(); if (find && !find.disabled) find.focus(); return; }
  LV.api("/api/plans/" + plan.id + "/invite", { json: { viewer_name: v.viewer_name } }).then(function (d) { plan = d.plan; DR.seats = plan.seats.slice(); upsert(plan); seats(); told("Seat held for " + v.viewer_name); drawChain(); foot(); }, function (e) { told(e.message, true); });
 }
 var fseq = 0;
 function seatFind() {
  var find = pane.querySelector(".sw-vn"), hits = pane.querySelector(".sw-hits");
  var seek = debounce(function (v) {
   var my = ++fseq;
   LV.api("/api/viewers/search?q=" + encodeURIComponent(v)).then(function (d) {
    if (my !== fseq || !hits.isConnected) return; hits.innerHTML = "";
    var got = ((d && d.viewers) || []).filter(function (x) { return !held().some(function (s) { return s.viewer_name === x.viewer_name; }); }).slice(0, 3);
    got.forEach(function (x) {
     var r = el("div", "sw-hit", "<b>" + esc(x.letter) + "</b><span>" + esc(x.viewer_name) + '</span><button type="button">Give a seat</button>');
     r.querySelector("button").addEventListener("click", function () { give(x); }); hits.appendChild(r);
    });
    told(got.length ? "" : "No viewer by that name");
   }, function (e) { if (my === fseq && hits.isConnected) { hits.innerHTML = ""; told(e && e.status === 429 ? "Slow down a moment, then try again" : e.message, true); } });
  }, 260);
  find.addEventListener("input", function () { var v = find.value.trim().replace(/^@/, ""); fseq++; hits.innerHTML = ""; told(""); if (v.length >= 2) seek(v); });
  find.addEventListener("keydown", function (e) { if (e.key === "Enter") { var b = hits.querySelector("button"); if (b) { e.preventDefault(); b.click(); } } });
 }

 /* ---- the Splice's own code: one QR and one link, shown before the Watch is booked or after (shared with the ticket) ---- */
 function soon() { return at() - now() < 30 * 60000; }
 pane.addEventListener("click", function (e) {
  if (!e.target.closest("[data-qr]")) return;
  var open = 4 - held().length;
  if (plan && plan.code) { qrSheet({ title: f.title, at_ms: at(), open: open, code: plan.code, url: plan.join_url, plan: plan, fresh: function (np) { plan = np; upsert(np); } }); return; }
  if (DR.code) { qrSheet({ title: f.title, at_ms: at(), open: open, code: DR.code, url: DR.codeUrl, draft: true }); return; }
  LV.api("/api/plan-codes", { json: {} }).then(function (d) { DR.code = d.code; DR.codeUrl = d.join_url; qrSheet({ title: f.title, at_ms: at(), open: open, code: d.code, url: d.join_url, draft: true }); }, function (er) { told((er && er.message) || "The QR could not be made. Try again.", true); });
 });

 /* ---- one listener for every pick in the pane ---- */
 var STEP = { min: 5, hr: 1, day: 1 }, MAXN = { min: 55, hr: 23, day: 14 }, MIN = { min: 1, hr: 60, day: 1440 };
 pane.addEventListener("click", function (e) {
  var b = e.target.closest("button"); if (!b || b.disabled) return;
  var a = function (n) { return b.getAttribute(n); };
  if (a("data-how")) { var k = a("data-how"); if (DR.kind !== k) { DR.kind = k; DR.place = k === "theatre" ? (DR.thq || "") : null; if (k === "theatre" && !DR.place) DR.place = ""; } draw(); after("how"); return; }
  if (a("data-p") != null && b.classList.contains("sw-pl")) { DR.kind = "streaming"; DR.place = a("data-p"); draw(); after("where"); return; }
  if (a("data-now")) { DR.now = a("data-now") === "1"; draw(); if (DR.now) after("when"); return; }
  if (a("data-mo")) { var mo = new Date(DR.month); DR.month = new Date(mo.getFullYear(), mo.getMonth() + (+a("data-mo")), 1).getTime(); draw(); return; }
  if (a("data-day")) { DR.day = +a("data-day"); DR.timed = true; var nm = (now() - day0(now())) / 60000; if (DR.day === day0(now()) && DR.min < nm + 5) DR.min = Math.ceil((nm + 10) / 30) * 30 % 1440; draw(); return; }
  if (a("data-min")) { DR.min = +a("data-min"); DR.other = false; DR.timed = true; draw(); return; }
  if (b.hasAttribute("data-other")) { DR.other = !DR.other; if (DR.other) DR.timed = true; draw(); return; }
  if (a("data-adj")) { DR.min = (DR.min + (+a("data-adj")) + 1440) % 1440; DR.timed = true; draw(); return; }
  if (a("data-ap")) { var pm = a("data-ap") === "1"; if (pm && DR.min < 720) DR.min += 720; if (!pm && DR.min >= 720) DR.min -= 720; draw(); return; }
  if (a("data-mode")) { DR.mode = a("data-mode"); draw(); if (DR.mode === "single") after("who"); else setTimeout(function () { var i = pane.querySelector(".sw-vn"); if (i) try { i.focus({ preventScroll: true }); } catch (er) {} }, 40); return; }
  if (a("data-go")) { go(a("data-go")); return; }
  if (a("data-rem")) {
   var m = +a("data-rem"), i = DR.reminds.indexOf(m), rs;
   if (i >= 0) DR.reminds.splice(i, 1); else if (DR.reminds.length < 4) DR.reminds.push(m); else { draw(); rs = pane.querySelector(".sw-rsay"); if (rs) rs.textContent = "Up to four reminders"; return; }
   draw(); return;
  }
  if (b.hasAttribute("data-ed")) { DR.ed.open = !DR.ed.open; draw(); return; }
  if (a("data-n")) { DR.ed.n = Math.max(STEP[DR.ed.u], Math.min(MAXN[DR.ed.u], DR.ed.n + STEP[DR.ed.u] * (+a("data-n")))); draw(); return; }
  if (a("data-u")) { DR.ed.u = a("data-u"); DR.ed.n = DR.ed.u === "min" ? 30 : DR.ed.u === "hr" ? 3 : 2; draw(); return; }
  if (b.hasAttribute("data-add")) {
   var v = DR.ed.n * MIN[DR.ed.u]; DR.ed.open = false;
   if (DR.extra.indexOf(v) < 0 && REM0.indexOf(v) < 0) DR.extra.push(v);
   if (DR.reminds.indexOf(v) < 0 && DR.reminds.length < 4) DR.reminds.push(v);
   draw(); return;
  }
  if (a("data-cal")) { DR.cal = a("data-cal"); try { localStorage.setItem(CALK, DR.cal); } catch (er) {} draw(); return; }
 });

 /* ---- where it plays ---- */
 function places(d) {
  var P = (d && d.places) || { stream: [], rent: [], buy: [] }, seen = {}; DR.P = P; DR.places = [];
  P.stream.concat(P.rent, P.buy).forEach(function (p) { if (!seen[p.name]) { seen[p.name] = 1; DR.places.push(p); } });
  if (d && d.counts) { var c = q(".sw-cnt"); c.hidden = false; c.innerHTML = "<span><b>" + d.counts.cassetted + "</b> Cassetted</span><span><b>" + d.counts.spliced + "</b> Spliced</span>"; }
  var cr = q(".sw-credit");
  if (d && d.credit) { cr.hidden = false; cr.innerHTML = "Places by JustWatch, through TMDB" + (d.link ? ' \u00b7 <a target="_blank" rel="noopener noreferrer"></a>' : ""); if (d.link) { cr.querySelector("a").href = d.link; cr.querySelector("a").textContent = "More"; } }
  DR.loaded = true; draw();
 }
 if (f.ref) LV.api("/api/film-places?ref=" + encodeURIComponent(f.ref) + "&region=" + region() + "&title=" + encodeURIComponent(f.title)).then(function (d) { if (WIN && WIN.box === box) { if (d.wide) f.wide = d.wide; places(d); } }, function () { if (WIN && WIN.box === box) places(null); });
 else places(null);

 /* ---- next, and book ---- */
 q(".sw-book").addEventListener("click", function () {
  if (DR.step !== "book") { var nx = STEPS[STEPS.indexOf(DR.step) + 1]; go(nx); return; }
  if (DR.busy || problem()) { foot(); return; }
  if (DR.now && !plan && W.ScenapseStart) {       /* Now: no booking, straight into the one WIRE up route */
   var o = { title: f.title, how: DR.mode === "splice" ? "splice" : "single", service: DR.kind === "streaming" ? (DR.place || "") : "", film_ref: f.ref || null, theatre: DR.kind === "theatre" };
   close(); W.ScenapseStart.open(o);
   var inp = D.querySelector(".sw-line input"); if (inp) { inp.value = ""; inp.dispatchEvent(new Event("input")); }
   return;
  }
  DR.busy = true; foot();
  var body = { mode: DR.mode, place_kind: DR.kind, place: (DR.place || "").trim(), at_ms: at(), tz: zone() }, call;
  if (plan) { if (!DR.reminds.length) body.remind_off = true; else body.remind_mins = DR.reminds.slice(); call = LV.api("/api/plans/" + plan.id, { json: body }); }
  else {
   body.title = f.title; body.year = f.year || null; body.film_ref = f.ref || null; body.poster = f.poster || null; body.wide = f.wide || null; body.runtime_s = f.runtime_s || null;
   if (DR.reminds.length) body.remind_mins = DR.reminds.slice(); else body.remind_off = true;
   body.invite = DR.mode === "splice" ? held().map(function (s) { return s.viewer_name; }) : [];
   if (DR.mode === "splice" && DR.code) body.code = DR.code;
   call = LV.api("/api/plans", { json: body });
  }
  call.then(function (d) {
   upsert(d.plan); var missed = d.missed || [];
   if (DR.kind === "theatre") keepTheatre(body.place);
   ticket(d.plan, lastFocus, { fresh: !plan, wind: !plan, cal: plan ? "" : DR.cal, said: missed.length ? "No seat for " + missed.join(", ") + ": no such viewer" : "" });
   var i = D.querySelector(".sw-line input"); if (i && !plan) { i.value = ""; i.dispatchEvent(new Event("input")); }
  }, function (e) { DR.busy = false; foot((e && e.message) || "That did not go through. Try again."); });
 });

 var sc = scrim(close), key = trap(box, close);
 D.body.appendChild(box); D.addEventListener("keydown", key, true); D.documentElement.style.overflow = "hidden";
 WIN = { box: box, scrim: sc, key: key };
 draw(); requestAnimationFrame(function () { box.classList.add("in"); drawChain(); });
 W.addEventListener("resize", function rz() { if (!WIN || WIN.box !== box) { W.removeEventListener("resize", rz); return; } drawChain(); });
 setTimeout(function () { try { (pane.querySelector(".sw-h3") || q(".sw-close")).focus({ preventScroll: true }); } catch (e) {} }, 30);
}

/* ---------- seats by code: the QR sheet and the seat sheet (invite_api.py, APP-30) ---------- */
var QRI = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="4.5" height="4.5" rx=".8"/><rect x="9.5" y="2" width="4.5" height="4.5" rx=".8"/><rect x="2" y="9.5" width="4.5" height="4.5" rx=".8"/><path d="M9.5 9.5h2v2h-2zM13 13h1v1h-1zM13 9.5h1M9.5 13.5v.5"/></svg>';
/* who sits where on a ticket: the host, each seat as its letter, then every open seat; the host can tap a seat */
function tks(p, say) {
 var host = p.my_state === "host", who = p.seats.filter(function (s) { return host || s.state === "in" || s.me; });
 var h = '<b class="h" title="' + esc(p.host.viewer_name) + '">' + esc(p.host.letter) + "</b>" + who.map(function (s) {
  return '<b class="' + s.state + '" title="' + esc(s.viewer_name) + '"' + (host && s.state !== "out" ? ' data-vn="' + esc(s.viewer_name) + '" role="button" tabindex="0" aria-label="' + esc(s.viewer_name) + (s.state === "in" ? ", in" : ", invited") + '. Open this seat"' : "") + ">" + esc(s.letter) + "</b>"; }).join("");
 if (host) {
  var held = p.seats.filter(function (s) { return s.state !== "out"; }), inN = held.filter(function (s) { return s.state === "in"; }).length, open = Math.max(0, 4 - held.length), parts = [];
  for (var i = 0; i < open; i++) h += '<b class="open" aria-hidden="true"></b>';
  if (inN) parts.push(inN + " in"); if (held.length - inN) parts.push((held.length - inN) + " invited"); if (open) parts.push(open + " open");
  say = parts.join(" \u00b7 ");
 }
 return h + "<span>" + esc(say || "") + "</span>";
}
var SH = null;
function sheet(label, html) {
 if (SH) SH.close();
 var sc = el("div", "sw-shs"), box = el("div", "sw-sh", '<i class="sw-shh" aria-hidden="true"></i>' + html), last = D.activeElement;
 box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", label);
 function close() { if (SH !== me1) return; SH = null; D.removeEventListener("keydown", key, true); sc.remove(); box.remove(); try { if (last && last.isConnected) last.focus({ preventScroll: true }); } catch (e) {} }
 function key(e) {
  if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); return; }
  if (e.key !== "Tab") return;
  var fs = [].filter.call(box.querySelectorAll("button,a[href]"), function (x) { return !x.disabled; }); if (!fs.length) return;
  e.stopPropagation();
  if (!box.contains(D.activeElement)) { e.preventDefault(); fs[0].focus(); }
  else if (e.shiftKey && D.activeElement === fs[0]) { e.preventDefault(); fs[fs.length - 1].focus(); }
  else if (!e.shiftKey && D.activeElement === fs[fs.length - 1]) { e.preventDefault(); fs[0].focus(); }
 }
 var me1 = SH = { box: box, close: close };
 sc.addEventListener("click", close); D.addEventListener("keydown", key, true);
 D.body.appendChild(sc); D.body.appendChild(box); printed(box);
 requestAnimationFrame(function () { sc.classList.add("in"); box.classList.add("in"); });
 setTimeout(function () { var b = box.querySelector("button"); try { if (b) b.focus({ preventScroll: true }); } catch (e) {} }, 40);
 return me1;
}
/* o: {title, at_ms, open, code, url, draft, plan, fresh(plan)} */
function qrSheet(o) {
 var s = sheet("The QR for this Watch",
  '<h3>Scan to take a seat</h3><p class="sw-shm"></p><div class="sw-qrc"><img alt="QR code for this Watch" width="212" height="212"></div>' +
  '<p class="sw-shc">' + sv("who", 16) + "<span></span></p>" +
  '<div class="sw-shk"><button type="button" class="k1" data-send>Send the link</button>' + (o.plan ? '<button type="button" class="k2" data-new>New code</button>' : "") + "</div>" +
  '<p class="sw-shn" role="status">' + (o.draft ? "Friends get in once you book" : "Works until the film ends") + '</p><button type="button" class="k3" data-done>Done</button>');
 var q = function (x) { return s.box.querySelector(x); }, note = q(".sw-shn");
 function draw() {
  q(".sw-shm").textContent = o.title + " \u00b7 " + when(o.at_ms);
  q("img").src = LV.server() + "/api/qr.svg?d=" + encodeURIComponent(o.url);
  q(".sw-shc span").textContent = o.open > 0 ? o.open + (o.open === 1 ? " seat open" : " seats open") : "Every seat is taken";
 }
 draw();
 q("[data-done]").addEventListener("click", s.close);
 q("[data-send]").addEventListener("click", function () {
  var text = "A seat for you: " + o.title + ", " + when(o.at_ms);
  if (navigator.share) { navigator.share({ title: "Scenapse", text: text, url: o.url }).catch(function () {}); return; }
  var done = function () { note.textContent = "Link copied"; };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(o.url).then(done, function () { note.textContent = o.url; }); else note.textContent = o.url;
 });
 var nw = q("[data-new]");
 if (nw) nw.addEventListener("click", function () {
  if (!nw.getAttribute("data-sure")) { nw.setAttribute("data-sure", "1"); nw.textContent = "End the old QR?"; return; }
  nw.disabled = true;
  LV.api("/api/plans/" + o.plan.id + "/code", { json: { fresh: true } }).then(function (d) {
   o.plan = d.plan; o.code = d.plan.code; o.url = d.plan.join_url; nw.disabled = false; nw.removeAttribute("data-sure"); nw.textContent = "New code"; draw(); note.textContent = "New code. The old QR and link are off"; if (o.fresh) o.fresh(d.plan);
  }, function (e) { nw.disabled = false; note.textContent = (e && e.message) || "That did not go through. Try again."; });
 });
}
function seatSheet(p, seat, done) {
 var how = seat.state === "in" ? (seat.via === "code" ? "In, by QR or link" : "In") : "Invited, not answered yet";
 var s = sheet("The seat of " + seat.viewer_name,
  '<div class="sw-shw"><b>' + esc(seat.letter) + "</b><span><strong>" + esc(seat.viewer_name) + "</strong><small>" + how + "</small></span></div>" +
  '<button type="button" class="sw-shr" data-back>' + IC.xs + "<span><b>Take back the seat</b><small>" + (seat.via === "code" ? "The QR will not let them back in" : "The seat opens again") + "</small></span></button>" +
  '<p class="sw-shn" role="status"></p><button type="button" class="k3" data-done>Close</button>');
 s.box.querySelector("[data-done]").addEventListener("click", s.close);
 s.box.querySelector("[data-back]").addEventListener("click", function () {
  LV.api("/api/plans/" + p.id + "/seats/remove", { json: { viewer_name: seat.viewer_name } }).then(function (d) { s.close(); done(d.plan); }, function (e) { s.box.querySelector(".sw-shn").textContent = (e && e.message) || "That did not go through. Try again."; });
 });
}
/* a seat taken from the QR or the link before signing in (seat.html keeps the code): taken on arrival, ticket up */
function arrive() {
 var c = ""; try { c = W.sessionStorage.getItem("scenapse-seat") || ""; W.sessionStorage.removeItem("scenapse-seat"); } catch (e) {}
 if (!/^[A-Z]{6}$/.test(c)) return;
 LV.api("/api/seat/" + c + "/take", { json: { remind_mins: myLeads() } }).then(function (d) { if (!d || !d.plan) return; upsert(d.plan); ticket(d.plan, null, { said: d.plan.my_state === "host" ? "" : "You are in" }); },
  function (e) { var s = sheet("Your seat", "<h3>No seat this time</h3><p class=\"sw-shm\"></p><button type=\"button\" class=\"k3\" data-done>Close</button>"); s.box.querySelector(".sw-shm").textContent = (e && e.message) || "That code did not work."; s.box.querySelector("[data-done]").addEventListener("click", s.close); });
}

/* ---------- the ticket ---------- */
/* The film's own colours (shared/palette.js reads them off the poster) paint the cassette and the ticket's stub. */
function shell(root, p) {
 var P = W.ScenapsePalette, set = function (c) {
  if (!c) return;
  root.style.setProperty("--sh", "radial-gradient(90% 120% at 100% 0%," + c[2] + ",transparent 60%),radial-gradient(90% 130% at 0% 100%," + c[0] + ",transparent 62%)," + c[1]);
  root.style.setProperty("--sh-band", "linear-gradient(98deg," + c[0] + " 0%," + c[1] + " 46%," + c[1] + " 68%," + c[2] + " 128%)");
 };
 var c0 = P && P._sh ? P._sh(tint(p.title), null) : null; set(c0 || ["#3A0A12", "#7A1422", "#B5481F"]);
 if (P && P.forPoster && p.poster) P.forPoster(p.poster, function (c) { if (c) set(c); });
}
function barcode(s) { var h = hash(s), o = ""; for (var j = 0; j < 28; j++) { h = (h * 9301 + 49297) % 233280; o += '<i style="width:' + (1 + h % 3) + 'px"></i>'; } return o; }
function ticket(p, from, o) {
 o = o || {}; var keep = lastFocus;
 /* the booking window steps back instead of vanishing */
 if (o.wind && WIN) { var old = WIN; WIN = null; D.removeEventListener("keydown", old.key, true); old.scrim.remove(); old.box.classList.remove("in"); old.box.classList.add("out"); setTimeout(function () { old.box.remove(); }, 400); }
 shut(); lastFocus = from || keep || D.activeElement;
 var host = p.my_state === "host", asked1 = p.my_state === "invited", who = [p.host].concat(p.seats.filter(function (s) { return host || s.state === "in" || s.me; }));
 var box = el("div", "sw-tkw"); box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", (asked1 ? "A seat for you: " : "Your ticket: ") + p.title);
 var sent = p.seats.filter(function (s) { return s.state === "invited"; }).length, n = p.mode === "splice" ? p.seat_count : 1;
 var seatsSay = host ? (sent ? (o.fresh ? "Invites sent" : sent + " not answered yet") : p.seats.length ? "Everyone answered" : "") : asked1 ? p.host.viewer_name + " kept you a seat" : "Hosted by " + p.host.viewer_name;
 var no = ("0" + (new Date(p.at_ms).getMonth() + 1)).slice(-2) + ("0" + new Date(p.at_ms).getDate()).slice(-2) + "\u2011" + p.id;
 box.innerHTML =
  '<div class="sw-tk"><div class="sw-tkp"></div><div class="sw-tkt"><div class="sw-tkr"><span>Scenapse \u00b7 A Watch</span><span>' + (p.place_kind === "theatre" ? "Theatre" : "Streaming") + '</span></div><h2></h2>' +
  '<div class="sw-tkg"><div><span>Date</span><b>' + esc(dateOf(p.at_ms)) + '</b></div><div><span>Time</span><b>' + esc(clock(p.at_ms)) + '</b></div><div><span>Where</span><b class="sw-pl2"></b></div><div><span>Watch</span><b>' + (p.mode !== "splice" ? "Single" : asked1 ? "Splice" : "Splice, " + p.seat_count + (p.seat_count === 1 ? " seat" : " seats")) + '</b></div></div>' +
  (p.mode === "splice" ? '<div class="sw-tks">' + tks(p, seatsSay) + "</div>" : "") +
  '<div class="sw-stub"></div></div><div class="sw-tkst"><span class="sw-adm">Admit ' + n + '</span><span class="sw-bars" aria-hidden="true">' + barcode(no + p.title) + '</span><span class="sw-no">No. ' + no + "</span></div>" +
  (o.fresh ? '<span class="sw-stamp" aria-hidden="true">Booked<br>' + esc(dateOf(p.at_ms).replace(/^\w+ /, "")) + "</span>" : "") + "</div>" +
  '<p class="sw-tkm" role="status"></p><div class="sw-tkb"></div>';
 var q = function (s) { return box.querySelector(s); }, h2 = q("h2"), tk = q(".sw-tk");
 h2.textContent = p.title; if (p.title.length > 14) h2.className = "l";
 q(".sw-pl2").textContent = p.place || "At home";
 q(".sw-tkp").appendChild(pic("sw-po", p.poster, p.title, p.title + " poster"));
 shell(box, p);
 var stub = q(".sw-stub"), btns = q(".sw-tkb"), msg = q(".sw-tkm"); msg.textContent = o.said || "";
 function close() { shut(); }
 function btn(cls, label, fn) { var b = el("button", cls, label); b.type = "button"; b.addEventListener("click", fn); return b; }
 function fail(e) { msg.textContent = (e && e.message) || "That did not go through. Try again."; }
 if (!asked1) {
  stub.appendChild(el("div", "", IC.bell + "<span>" + remindSay(leadsOf(p)) + "</span>"));
  var cal = o.cal || "both";
  if (cal !== "none") {
   var c = el("div", "", IC.cal);
   if (cal !== "file") { var a = el("a", "", "Google Calendar"); a.target = "_blank"; a.rel = "noopener noreferrer"; a.href = p.calendar.google; c.appendChild(a); }
   if (cal !== "google" && !inApp()) { if (cal === "both") c.appendChild(el("i", "", "\u00b7")); c.appendChild(btn("", "Calendar file", function () { file(p).catch(fail); })); }
   if (c.children.length > 1) stub.appendChild(c);
  }
 } else stub.appendChild(el("div", "", IC.bell + "<span>" + (myLeads().length ? "Taking it sets your " + (myLeads().length === 1 ? "reminder" : "reminders") : "Taking it sets no reminder") + "</span>"));
 /* taking a seat is the one agreement: on the night the friend's phone is let into the Splice with no code (plan_seats.consent_ms) */
 /* a booked Splice is for one room (APP-32); the server says so, so one switch there changes it everywhere */
 if (p.mode === "splice" && p.same_room) stub.appendChild(el("div", "", sv("who", 16) + "<span>Watched together, in the same room</span>"));
 if (asked1 && p.mode === "splice") stub.appendChild(el("div", "", IC.tk + "<span>Taking it shares your Reel with this Splice</span>"));
 if (host && p.mode === "splice" && p.code) {
  var qr = el("div", "", QRI); qr.appendChild(btn("", "Show the QR", function () { qrSheet({ title: p.title, at_ms: p.at_ms, open: 4 - p.seats.filter(function (s) { return s.state !== "out"; }).length, code: p.code, url: p.join_url, plan: p, fresh: function (np) { p = np; upsert(np); } }); }));
  stub.appendChild(qr);
  /* the seats fill in while the ticket is open; a seat is tapped to take it back */
  var seatTap = function () {
   [].forEach.call(box.querySelectorAll(".sw-tks b[data-vn]"), function (b) {
    var go = function () { var s = p.seats.filter(function (x) { return x.viewer_name === b.getAttribute("data-vn"); })[0]; if (s) seatSheet(p, s, function (np) { p = np; upsert(np); redo(""); }); };
    b.addEventListener("click", go); b.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
   });
  };
  var redo = function (said) { var t = q(".sw-tks"); if (!t) return; t.innerHTML = tks(p, ""); printed(t); seatTap(); if (said != null) msg.textContent = said; };
  seatTap();
  var sig = function (x) { return x.seats.map(function (s) { return s.viewer_name + ":" + s.state; }).join(","); };
  var poll = setInterval(function () {
   if (!box.isConnected) { clearInterval(poll); return; }
   if (D.hidden) return;
   LV.api("/api/plans").then(function (d) {
    var np = ((d && d.plans) || []).filter(function (x) { return x.id === p.id; })[0]; if (!np || !box.isConnected || sig(np) === sig(p)) return;
    var came = np.seats.filter(function (s) { return s.state === "in" && !p.seats.some(function (o2) { return o2.viewer_name === s.viewer_name && o2.state === "in"; }); })[0];
    p = np; upsert(np); redo(came ? came.viewer_name + " took a seat" : null);
   }, function () {});
  }, 6000);
 }
 if (host) {
  btns.appendChild(btn("sw-b2", "Change it", function () { film({ title: p.title, year: p.year, ref: p.film_ref, poster: p.poster, wide: p.wide, runtime_s: p.runtime_s }, lastFocus, p); }));
  btns.appendChild(btn("sw-b1", "Done", close));
  var off = btn("sw-b3", "Call it off", function () {
   if (off.getAttribute("data-sure")) { LV.api("/api/plans/" + p.id + "/cancel", { json: {} }).then(function () { drop(p.id); close(); }, fail); return; }
   off.setAttribute("data-sure", "1"); off.textContent = "Call off this Watch? Press again"; });
  box.appendChild(off);
 } else if (asked1) {
  btns.appendChild(btn("sw-b2", "Not this time", function () { LV.api("/api/plans/" + p.id + "/answer", { json: { going: false } }).then(function () { drop(p.id); close(); }, fail); }));
  btns.appendChild(btn("sw-b1", "Take the seat", function () { LV.api("/api/plans/" + p.id + "/answer", { json: { going: true, remind_mins: myLeads(), consent: p.mode === "splice" } }).then(function (d) { upsert(d.plan); ticket(d.plan, lastFocus, { said: "You are in" }); }, fail); }));
 } else {
  btns.appendChild(btn("sw-b2", "Give up my seat", function () { LV.api("/api/plans/" + p.id + "/answer", { json: { going: false } }).then(function () { drop(p.id); close(); }, fail); }));
  btns.appendChild(btn("sw-b1", "Done", close));
 }
 var rest = S.plans.filter(function (x) { return x.id !== p.id; });
 if (rest.length && !o.fresh) {
  var ul = el("ul", "sw-also"); ul.setAttribute("aria-label", "Also booked");
  rest.slice(0, 4).forEach(function (x) { var li = el("li"), b = btn("", (x.my_state === "invited" ? "<em>SEAT</em>" : "") + "<b>" + esc(x.title) + "</b><small>" + esc(when(x.at_ms)) + "</small>", function () { ticket(x, lastFocus); }); li.appendChild(b); ul.appendChild(li); });
  box.appendChild(ul);
 }
 printed(tk);
 var sc = scrim(close), key = trap(box, close);
 box.addEventListener("click", function (e) { if (e.target === box) close(); });
 D.body.appendChild(box); D.addEventListener("keydown", key, true); D.documentElement.style.overflow = "hidden";
 /* a title longer than two lines ends in three dots by its words: the lines a clamp hides would show their tops in the
    room the letters' tails need under the last line */
 (function () {
  var r = D.createRange(), lh = parseFloat(getComputedStyle(h2).lineHeight) || 0, w = p.title.split(" "), n = 0;
  var tall = function () { r.selectNodeContents(h2); return r.getBoundingClientRect().height > lh * 2.5; };
  while (lh && w.length > 1 && n++ < 60 && tall()) { w.pop(); h2.textContent = w.join(" ").replace(/[\s,;:.\u2013-]+$/, "") + "\u2026"; }
 })();
 var me1 = TKW = { box: box, scrim: sc, key: key };
 function land() {
  var b = box.querySelector(".sw-b1"); try { if (b) b.focus({ preventScroll: true }); } catch (e) {}
 }
 var calm = W.matchMedia && W.matchMedia("(prefers-reduced-motion: reduce)").matches;
 if (o.wind && !calm && tk.animate) { box.classList.add("in", "winding"); sc.classList.add("deep"); wind(box, p, function () { return TKW === me1; }, land); }
 else { requestAnimationFrame(function () { box.classList.add("in"); }); setTimeout(land, 30); }
 if (S.alerts.some(function (a) { return a.plan_id === p.id; })) LV.api("/api/plans/seen", { json: { plan_id: p.id } }).then(function (d) { if (d && d.alerts) S.alerts = d.alerts; }, function () {});
}

/* ---------- booking it: the cassette winds the ticket ----------
   The cassette rises in the film's colours, its empty reels turn, a strip of paper printed with the Watch slides in
   from one side, winds onto both reels and out the other, then opens into the ticket while the cassette shrinks to
   the top. Reduce Motion skips all of it (the ticket just appears). */
function wind(box, p, alive, end) {
 var tk = box.querySelector(".sw-tk"), rest = [].filter.call(box.children, function (x) { return x !== tk; });
 var phone = innerWidth <= 760, cw = Math.round(Math.min(phone ? 300 : 440, innerWidth * .8)), sw = Math.max(18, Math.round(cw * .07));
 var line = (p.title + " \u00b7 " + dateOf(p.at_ms) + " \u00b7 " + clock(p.at_ms) + " \u00b7 " + (p.place || "At home") + " \u00b7 Admit " + (p.mode === "splice" ? p.seat_count : 1) + " \u00b7 ").toUpperCase();
 var st = el("div", "sw-stage"); st.setAttribute("aria-hidden", "true"); st.style.setProperty("--cw", cw + "px"); st.style.setProperty("--sw", sw + "px");
 var strip = function () { var s = el("div", "sw-strip"), t = el("span"); t.textContent = line + line + line + line; s.appendChild(t); return s; };
 var sIn = strip(), sOut = strip(), cas = el("div", "sw-cas"), cue = el("div", "sw-cue", "Winding your ticket");
 function hub(cx) {
  var cy = 34, g = '<g class="sp" style="transform-origin:' + cx + "px " + cy + 'px;transform-box:view-box;transform:scale(var(--k,.4))">';
  for (var r = 13; r <= 33; r += 1.25) g += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' + ((r * 4) % 10 < 5 ? "#F1E0DB" : "#E2CBC4") + '"/>';
  g += '</g><g class="hb" style="transform-origin:' + cx + "px " + cy + 'px;transform-box:view-box"><circle cx="' + cx + '" cy="' + cy + '" r="13" fill="#2A0F12" stroke="rgba(243,227,224,.55)" stroke-width="1.2"/><circle cx="' + cx + '" cy="' + cy + '" r="5.6" fill="#0D0405" stroke="rgba(243,227,224,.65)" stroke-width="1"/>';
  for (var k = 0; k < 6; k++) g += '<rect x="' + (cx - 1.1) + '" y="' + (cy - 6.4) + '" width="2.2" height="2.8" fill="rgba(243,227,224,.85)" transform="rotate(' + k * 60 + " " + cx + " " + cy + ')"/>';
  for (var j = 0; j < 3; j++) g += '<rect x="' + (cx - 1.4) + '" y="' + (cy - 12.2) + '" width="2.8" height="4.2" rx="1" fill="rgba(243,227,224,.5)" transform="rotate(' + (j * 120 + 30) + " " + cx + " " + cy + ')"/>';
  return g + "</g>";
 }
 cas.innerHTML = '<div class="sw-cl"><div class="sw-ct"><b></b><small></small></div><div class="sw-cb"></div></div>' +
  '<div class="sw-cw"><svg viewBox="0 0 240 72" preserveAspectRatio="xMidYMid meet">' +
  '<rect class="s1" x="-8" y="65" width="68" height="5" fill="#F3E3E0" style="transform-origin:-8px 67px;transform-box:view-box;transform:scaleX(0)"/>' +
  '<rect class="s2" x="60" y="65" width="120" height="5" fill="#F3E3E0" style="transform-origin:60px 67px;transform-box:view-box;transform:scaleX(0)"/>' +
  '<rect class="s3" x="180" y="65" width="68" height="5" fill="#F3E3E0" style="transform-origin:180px 67px;transform-box:view-box;transform:scaleX(0)"/>' +
  hub(60) + hub(180) + "</svg></div>" +
  '<div class="sw-ch"><i></i><i></i></div><i class="sw-sc a"></i><i class="sw-sc b"></i><i class="sw-sc c"></i><i class="sw-sc d"></i>';
 var cb = cas.querySelector(".sw-ct b"); cb.textContent = p.title; if (p.title.length > 13) cb.className = "l";
 cas.querySelector(".sw-ct small").textContent = dateOf(p.at_ms).toUpperCase();
 st.appendChild(sIn); st.appendChild(sOut); st.appendChild(cas); st.appendChild(cue);
 box.insertBefore(st, box.firstChild);
 rest.forEach(function (x) { x.style.opacity = "0"; }); tk.style.opacity = "0";
 var A = function (e, k, o) { return e.animate(k, Object.assign({ fill: "forwards", easing: "cubic-bezier(.2,.7,.2,1)" }, o)); };
 var T = []; function later(ms, f) { T.push(setTimeout(function () { if (alive()) f(); }, ms)); }
 var sp = cas.querySelectorAll(".sp"), hb = cas.querySelectorAll(".hb"), seg = [".s1", ".s2", ".s3"].map(function (s) { return cas.querySelector(s); }), spin = [], rate = .25, ramp, H = innerHeight, Wd = innerWidth;
 function grow(e, to, ms) { var t0 = performance.now(), from = parseFloat(e.style.getPropertyValue("--k")) || .4; (function f(t) { var k = Math.min(1, (t - t0) / ms), v = 1 - Math.pow(1 - k, 2); e.style.setProperty("--k", from + (to - from) * v); if (k < 1 && alive()) requestAnimationFrame(f); })(t0); }
 var cr, y, feedW, outX, outW;
 /* 1 the cassette rises to the middle */
 A(cas, [{ opacity: 1, transform: "perspective(900px) translateY(" + H * .75 + "px) rotateX(38deg) rotate(-8deg) scale(.86)" }, { opacity: 1, transform: "perspective(900px) translateY(-16px) rotateX(-6deg) rotate(1.2deg) scale(1.02)", offset: .7 }, { opacity: 1, transform: "perspective(900px) translateY(2px) rotateX(1deg) scale(.995,.985)", offset: .86 }, { opacity: 1, transform: "perspective(900px) translateY(0) scale(1)" }], { duration: 1050, delay: 150, easing: "cubic-bezier(.18,.8,.25,1)" });
 /* 2 the empty reels turn together */
 later(1150, function () {
  hb.forEach(function (h) { spin.push(h.animate([{ transform: "rotate(0deg)" }, { transform: "rotate(-360deg)" }], { duration: 1100, iterations: Infinity })); });
  ramp = setInterval(function () { rate = Math.min(rate + .12, 2.4); spin.forEach(function (a) { a.playbackRate = rate; }); }, 60);
  cr = cas.getBoundingClientRect(); cue.style.top = (cr.bottom + 26) + "px"; A(cue, [{ opacity: 0 }, { opacity: 1 }], { duration: 400 });
 });
 /* 3 a strip of paper slides in from the side */
 later(1670, function () {
  var wr = cas.querySelector(".sw-cw").getBoundingClientRect(); y = wr.top + wr.height * (67 / 72) - sw / 2; feedW = cr.left + cw * .3;
  sIn.style.top = y + "px"; sIn.style.left = "0px"; sIn.style.opacity = "1";
  A(sIn, [{ width: "0px" }, { width: feedW + "px" }], { duration: 700, easing: "cubic-bezier(.5,0,.3,1)" });
  sIn.firstChild.animate([{ transform: "translateX(0)" }, { transform: "translateX(-600px)" }], { duration: 2600, iterations: Infinity });
 });
 /* 4 it winds onto the left reel, across, onto the right reel */
 later(2230, function () { A(seg[0], [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: 260, easing: "linear" }); });
 later(2470, function () { grow(sp[0], .97, 1500); });
 later(2890, function () { A(seg[1], [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: 360, easing: "linear" }); });
 later(3220, function () { grow(sp[1], .95, 1300); });
 /* 5 the tail is pulled in, and out the far side it comes */
 later(3780, function () {
  A(sIn, [{ width: feedW + "px", left: "0px" }, { width: "0px", left: feedW + "px" }], { duration: 900, easing: "cubic-bezier(.5,0,.4,1)" });
  A(seg[2], [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: 240, easing: "linear" });
 });
 later(4000, function () {
  outX = cr.right - cw * .3; outW = Math.min(Wd - outX, phone ? Wd * .6 : Wd * .42);
  sOut.style.top = y + "px"; sOut.style.left = outX + "px"; sOut.style.opacity = "1";
  sOut.firstChild.animate([{ transform: "translateX(-600px)" }, { transform: "translateX(0)" }], { duration: 2600, iterations: Infinity });
  A(sOut, [{ width: "0px" }, { width: outW + "px" }], { duration: 900, easing: "cubic-bezier(.3,.6,.3,1)" });
 });
 /* 6 the cassette goes small at the top; the paper comes to the front and opens into the ticket */
 later(5000, function () {
  A(cue, [{ opacity: 1 }, { opacity: 0 }], { duration: 300 });
  var top = (phone ? 50 : 70) - (cr.top + cr.height / 2);
  A(cas, [{ transform: "perspective(900px) translateY(0) scale(1)" }, { transform: "perspective(900px) translateY(" + top + "px) scale(" + (phone ? .3 : .3) + ")" }], { duration: 900, easing: "cubic-bezier(.6,0,.2,1)" });
  A(sOut, [{ transform: "translate(0,0) rotate(0)", opacity: 1 }, { transform: "translate(" + (Wd / 2 - outX - outW / 2) + "px," + (H * .5 - y) + "px) rotate(-4deg)", opacity: 1, offset: .55 }, { transform: "translate(" + (Wd / 2 - outX - outW / 2) + "px," + (H * .5 - y) + "px) rotate(0)", opacity: 0 }], { duration: 820, easing: "cubic-bezier(.5,0,.3,1)" });
  clearInterval(ramp); var slow = setInterval(function () { rate = Math.max(rate * .9, 0); spin.forEach(function (a) { a.playbackRate = rate; }); if (rate < .02 || !alive()) { clearInterval(slow); spin.forEach(function (a) { a.pause(); }); } }, 60);
 });
 later(5420, function () {
  tk.style.opacity = "";
  A(tk, [{ opacity: 1, transform: "perspective(1100px) rotateX(78deg) scale(.62,.08)" }, { opacity: 1, transform: "perspective(1100px) rotateX(-12deg) scale(1.04)", offset: .62 }, { opacity: 1, transform: "perspective(1100px) rotateX(4deg) scale(.995)", offset: .82 }, { opacity: 1, transform: "perspective(1100px) rotateX(0) scale(1)" }], { duration: 1150, easing: "cubic-bezier(.2,.8,.2,1)" });
 });
 later(6350, function () {
  var s = tk.querySelector(".sw-stamp"); if (s) A(s, [{ opacity: 0, transform: "rotate(-30deg) scale(2.2)" }, { opacity: .95, transform: "rotate(-14deg) scale(.94)", offset: .7 }, { opacity: .9, transform: "rotate(-14deg) scale(1)" }], { duration: 380, easing: "cubic-bezier(.5,0,.6,1.4)" });
  rest.forEach(function (x) { if (x === st) return; x.style.opacity = ""; x.animate([{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: 380, easing: "ease-out" }); });
  box.classList.remove("winding"); end();
 });
 /* a close or Escape during the show stops it */
 var stop = setInterval(function () { if (!alive()) { clearInterval(stop); clearInterval(ramp); T.forEach(clearTimeout); } }, 200);
 setTimeout(function () { clearInterval(stop); }, 8000);
}

/* the calendar file needs the sign-in, so it is fetched and handed over as a download */
function file(p) {
 var tok = ""; try { tok = W.sessionStorage.getItem("scenapse-web-token") || ""; } catch (e) {}
 return fetch(LV.server() + "/api/plans/" + p.id + "/calendar.ics", { headers: { Authorization: "Bearer " + tok } }).then(function (r) { if (!r.ok) throw new Error("The calendar file could not be made."); return r.blob(); }).then(function (b) {
  var a = D.createElement("a"), u = URL.createObjectURL(b); a.href = u; a.download = "scenapse-watch-" + p.id + ".ics"; D.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
 });
}

/* ---------- start ---------- */
function start() {
 line(); load().then(arrive, arrive);
 D.addEventListener("visibilitychange", function () { if (!D.hidden) load(); });
 setInterval(function () { if (!D.hidden) { if (S.plans.length) load(); } }, 60000);
}
/* the phone layer (shared/app-phone.js, deferred) moves What's next first: mount after it */
var begun = false;
function go() { if (begun) return; begun = true; start(); }
/* live.js says when the sign-in is usable (in the apps the page loads before its web sign-in) */
function boot() { var f = function () { setTimeout(function () { LV.ready(go); }, 0); }; if (D.readyState === "complete") f(); else W.addEventListener("load", f); }
boot();
W.ScenapsePlan = { open: function (f) { film(f); }, refresh: load, plans: function () { return S.plans.slice(); },
 /* the hub opens a booked Watch by its id */
 ticket: function (id, from) { var go = function () { var p = S.plans.filter(function (x) { return x.id === id; })[0]; if (p) ticket(p, from || null); return !!p; }; if (!go()) load().then(go); } };
})();
