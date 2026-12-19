/* I want to watch (Dec 19 2026). Signed-in viewers only; sample pages are left alone.
   - Room: a line under What's next, "I want to watch ____". Typing a film lists films with the places they play
     (GET /api/film-search). Picking one opens the film window: where to watch it (GET /api/film-places) and the
     booking: Single or Splice, seats by ViewerName (GET /api/viewers/search), place, day, time, reminder, calendar.
   - Booking it (POST /api/plans) prints a ticket. The next booked Watch then hangs from Ready to WIRE on every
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
var TINT = ["#5A0F1A", "#12343B", "#20264A", "#6B3420", "#36423F", "#5E5226", "#4A1A22"];
var IC = {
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
 if (!p) { if (K0) { kk.textContent = K0.kk; kt.textContent = K0.kt; k.setAttribute("aria-label", K0.al); k.style.cssText = K0.css; k.classList.remove("sw-booked"); K0 = null; } return; }
 if (!K0) K0 = { kk: kk.textContent, kt: kt.textContent, al: k.getAttribute("aria-label") || "", css: k.style.cssText };
 var img = p.wide || p.poster, same = K0.kt.trim().toLowerCase() === p.title.trim().toLowerCase();
 k.classList.add("sw-booked");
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
 var L = el("div", "sw-line", '<label><span class="sw-say">I want to watch</span><span class="sw-field"><input type="text" inputmode="search" enterkeyhint="search" autocomplete="off" autocapitalize="words" spellcheck="false" maxlength="80" placeholder="Whiplash" aria-label="Film name" role="combobox" aria-expanded="false" aria-controls="sw-sugg" aria-autocomplete="list"><button type="button" class="sw-x" aria-label="Clear">' + IC.x + '</button></span></label><div class="sw-sugg" id="sw-sugg" role="listbox" aria-label="Films" hidden></div>');
 if (phone) nxh.insertAdjacentElement("afterend", L); else nxh.appendChild(L);
 var inp = L.querySelector("input"), box = L.querySelector(".sw-sugg"), seq = 0, at = -1, rows = [];
 function close() { box.hidden = true; inp.setAttribute("aria-expanded", "false"); at = -1; }
 function note(t) { rows = []; box.innerHTML = ""; box.appendChild(el("p", "sw-note", esc(t))); box.hidden = false; inp.setAttribute("aria-expanded", "true"); }
 function mark(i) { at = i; rows.forEach(function (r, j) { r.classList.toggle("on", j === i); r.setAttribute("aria-selected", j === i ? "true" : "false"); }); if (rows[i]) rows[i].scrollIntoView({ block: "nearest" }); }
 function show(films) {
  box.innerHTML = ""; rows = [];
  films.forEach(function (f) {
   var b = el("button", "sw-opt"); b.type = "button"; b.setAttribute("role", "option");
   b.appendChild(pic("sw-po", f.poster, f.title));
   b.appendChild(el("span", "sw-ot", "<b>" + esc(f.title) + "</b>" + (f.year ? "<small>" + f.year + "</small>" : "")));
   var t = el("span", "sw-tiles");
   (f.places || []).forEach(function (p) { t.appendChild(pic("sw-pt", p.logo, p.name, p.name)); });
   if (f.more) t.appendChild(el("span", "sw-more", "+" + f.more));
   if (f.in_theatres) { var th = el("span", "sw-pt th", IC.tk); th.setAttribute("role", "img"); th.setAttribute("aria-label", "In theatres"); th.title = "In theatres"; t.appendChild(th); }
   b.appendChild(t);
   b.addEventListener("click", function () { close(); film(f, inp); });
   box.appendChild(b); rows.push(b);
  });
  box.hidden = false; inp.setAttribute("aria-expanded", "true"); at = -1;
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
 inp.addEventListener("focus", function () { if (rows.length && inp.value.trim().length > 1) { box.hidden = false; inp.setAttribute("aria-expanded", "true"); } });
 L.querySelector(".sw-x").addEventListener("click", function () { inp.value = ""; L.classList.remove("has"); seq++; rows = []; close(); inp.focus(); });
 D.addEventListener("pointerdown", function (e) { if (!L.contains(e.target)) close(); }, true);
 /* the Room's cord leaves from under the line now: let the page measure again */
 try { W.dispatchEvent(new Event("resize")); } catch (e) {}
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

/* ---------- the film window: where to watch, and the booking ---------- */
/* f: a film from the search, or (changing a booked Watch) the plan's own film; plan: the booked Watch being changed */
function film(f, from, plan) {
 shut(); lastFocus = from || D.activeElement;
 var t0 = now(), dflt = new Date(t0); dflt.setHours(20, 30, 0, 0);
 if (dflt.getTime() < t0 + 10 * 60000) { dflt = new Date(t0 + 40 * 60000); dflt.setMinutes(dflt.getMinutes() < 30 ? 30 : 60, 0, 0); }
 var d0 = plan ? new Date(plan.at_ms) : dflt;
 var DR = { mode: plan ? plan.mode : "single", kind: plan ? plan.place_kind : "streaming", place: plan ? plan.place : null, day: day0(d0.getTime()), min: d0.getHours() * 60 + d0.getMinutes(),
  reminds: plan ? leadsOf(plan) : myLeads(), cal: !plan, seats: plan ? plan.seats.slice() : [], places: [], busy: false };
 var box = el("div", "sw-win"); box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", f.title); box.setAttribute("data-tab", plan ? "when" : "where");
 box.innerHTML =
  '<button type="button" class="sw-close" aria-label="Close">' + IC.x + '</button>' +
  '<div class="sw-left"><header class="sw-head"><div class="sw-hd"><h2></h2><span class="sw-meta"></span><div class="sw-cnt" hidden></div></div></header>' +
  '<div class="sw-tabs" role="tablist"><button type="button" role="tab" data-t="where">Where to watch</button><button type="button" role="tab" data-t="when">Schedule</button></div>' +
  '<div class="sw-where"><p class="sw-note">Finding where it plays</p></div><p class="sw-credit" hidden></p>' +
  '<button type="button" class="sw-b1 sw-go">Schedule a Watch</button></div>' +
  '<div class="sw-right"><div class="sw-form">' +
  '<div class="sw-seg" role="group" aria-label="Kind of Watch"><button type="button" data-m="single">' + IC.one + 'Single</button><button type="button" data-m="splice">' + IC.two + 'Splice</button></div>' +
  '<div class="sw-sp" hidden><span class="sw-k">Seats</span><ul class="sw-seats"></ul><div class="sw-find"><i>@</i><input class="sw-in" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="20" placeholder="ViewerName" aria-label="Find a viewer by ViewerName"></div><div class="sw-hits"></div><p class="sw-say2" role="status"></p></div>' +
  '<span class="sw-k">Where</span><div class="sw-row sw-places"></div><input class="sw-in sw-th" type="text" maxlength="80" placeholder="Which theatre?" aria-label="Theatre name" hidden>' +
  '<span class="sw-k">When</span><div class="sw-row sw-days"></div><div class="sw-row sw-times" style="margin-top:8px"></div><input class="sw-time" type="time" tabindex="-1" aria-label="Start time">' +
  '<span class="sw-k">Remind me</span><div class="sw-row sw-rem"></div>' +
  '<div class="sw-cal"><span>' + IC.cal + ' &nbsp;Add to my calendar</span><button type="button" class="sw-sw" role="switch" aria-label="Add to my calendar"></button></div>' +
  '</div><div class="sw-foot"><span class="sw-sum" role="status"></span><button type="button" class="sw-book"></button></div></div>';
 var q = function (s) { return box.querySelector(s); };
 q(".sw-head").insertBefore(pic("sw-po", f.poster, f.title), q(".sw-hd"));
 q("h2").textContent = f.title; q(".sw-meta").textContent = [f.year, run(f.runtime_s)].filter(Boolean).join(" \u00b7 ");
 q(".sw-book").textContent = plan ? "Save changes" : "Book this Watch";
 if (plan) q(".sw-cal").hidden = true;
 function close() { shut(); }
 function setTab(t) { box.setAttribute("data-tab", t); [].forEach.call(box.querySelectorAll(".sw-tabs button"), function (b) { b.setAttribute("aria-selected", b.getAttribute("data-t") === t ? "true" : "false"); }); }
 setTab(box.getAttribute("data-tab"));
 box.querySelector(".sw-tabs").addEventListener("click", function (e) { var b = e.target.closest("button"); if (b) setTab(b.getAttribute("data-t")); });
 q(".sw-go").addEventListener("click", function () { setTab("when"); });
 q(".sw-close").addEventListener("click", close);

 /* where it plays */
 function places(d) {
  var wh = q(".sw-where"), P = (d && d.places) || { stream: [], rent: [], buy: [] }, seen = {}; wh.innerHTML = ""; DR.places = [];
  function group(label, list, tag) {
   if (!list.length) return; wh.appendChild(el("span", "sw-k", label));
   list.forEach(function (p) {
    var b = el("button", "sw-pl"); b.type = "button"; b.appendChild(pic("sw-pt", p.logo, p.name)); b.appendChild(el("b", "", esc(p.name))); b.appendChild(el("small", "", tag(p)));
    b.setAttribute("data-p", p.name); b.addEventListener("click", function () { DR.kind = "streaming"; DR.place = p.name; draw(); setTab("when"); });
    wh.appendChild(b); if (!seen[p.name]) { seen[p.name] = 1; DR.places.push(p); }
   });
  }
  var buy = {}; P.buy.forEach(function (p) { buy[p.name] = 1; });
  group("Stream", P.stream, function () { return "Included"; });
  group("Rent or buy", P.rent.concat(P.buy.filter(function (p) { return !P.rent.some(function (r) { return r.name === p.name; }); })), function (p) { var r = P.rent.some(function (x) { return x.name === p.name; }); return r && buy[p.name] ? "Rent or buy" : r ? "Rent" : "Buy"; });
  wh.appendChild(el("span", "sw-k", "Theatre"));
  var th = el("button", "sw-pl"); th.type = "button"; th.setAttribute("data-p", "\u0000theatre");
  th.innerHTML = '<span class="sw-pt th" aria-hidden="true">' + IC.tk + "</span><b>" + (d && d.in_theatres ? "In theatres" : "A theatre") + "</b><small>Name yours</small>";
  th.addEventListener("click", function () { DR.kind = "theatre"; if (plan && plan.place_kind === "theatre") DR.place = plan.place; else DR.place = ""; draw(); setTab("when"); setTimeout(function () { q(".sw-th").focus(); }, 60); });
  wh.appendChild(th);
  if (d && d.counts) { var c = q(".sw-cnt"); c.hidden = false; c.innerHTML = "<span><b>" + d.counts.cassetted + "</b> Cassetted</span><span><b>" + d.counts.spliced + "</b> Spliced</span>"; }
  var cr = q(".sw-credit");
  if (d && d.credit) { cr.hidden = false; cr.innerHTML = "Places by JustWatch, through TMDB" + (d.link ? ' \u00b7 <a target="_blank" rel="noopener noreferrer"></a>' : ""); if (d.link) { cr.querySelector("a").href = d.link; cr.querySelector("a").textContent = "More"; } }
  if (DR.place == null) { DR.place = DR.places.length ? DR.places[0].name : ""; DR.kind = "streaming"; }
  draw();
 }
 if (f.ref) LV.api("/api/film-places?ref=" + encodeURIComponent(f.ref) + "&region=" + region() + "&title=" + encodeURIComponent(f.title)).then(function (d) { if (WIN && WIN.box === box) { if (d.wide) f.wide = d.wide; places(d); } }, function () { if (WIN && WIN.box === box) places(null); });
 else places(null);

 /* the booking */
 function at() { return DR.day + DR.min * 60000; }
 function chip(cls, label, on, fn) { var b = el("button", cls, label); b.type = "button"; b.setAttribute("aria-pressed", on ? "true" : "false"); b.addEventListener("click", fn); return b; }
 function draw() {
  var i, n0 = now();
  [].forEach.call(box.querySelectorAll(".sw-seg button"), function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-m") === DR.mode ? "true" : "false"); });
  q(".sw-sp").hidden = DR.mode !== "splice"; if (DR.mode === "splice") seats();
  [].forEach.call(box.querySelectorAll(".sw-pl"), function (b) { var p = b.getAttribute("data-p"); b.setAttribute("aria-pressed", (DR.kind === "theatre" ? p === "\u0000theatre" : p === DR.place) ? "true" : "false"); });
  var pr = q(".sw-places"); pr.innerHTML = "";
  DR.places.forEach(function (p) { pr.appendChild(chip("sw-chip", esc(p.name), DR.kind === "streaming" && DR.place === p.name, function () { DR.kind = "streaming"; DR.place = p.name; draw(); })); });
  if (DR.kind === "streaming" && DR.place && !DR.places.some(function (p) { return p.name === DR.place; })) pr.appendChild(chip("sw-chip", esc(DR.place), true, function () {}));
  pr.appendChild(chip("sw-chip", "At home", DR.kind === "streaming" && !DR.place, function () { DR.kind = "streaming"; DR.place = ""; draw(); }));
  pr.appendChild(chip("sw-chip", IC.tk + "Theatre", DR.kind === "theatre", function () { if (DR.kind !== "theatre") { DR.kind = "theatre"; DR.place = plan && plan.place_kind === "theatre" ? plan.place : ""; } draw(); q(".sw-th").focus(); }));
  var th = q(".sw-th"); th.hidden = DR.kind !== "theatre"; if (DR.kind === "theatre" && D.activeElement !== th) th.value = DR.place || "";
  var dr = q(".sw-days"), t = day0(n0); dr.innerHTML = "";
  for (i = 0; i < 14; i++) (function (d) {
   var x = new Date(d), b = chip("sw-day", "<small>" + (i === 0 ? "Today" : DAYS[x.getDay()]) + "</small><b>" + x.getDate() + "</b>", d === DR.day, function () { DR.day = d; draw(); });
   b.setAttribute("aria-label", dateOf(d)); dr.appendChild(b);
  })(day0(t + i * 86400000 + 43200000) );
  var tr = q(".sw-times"), slots = [1140, 1200, 1230, 1260, 1290, 1320], today = DR.day === t, nm = (n0 - t) / 60000; tr.innerHTML = "";
  if (today) { slots = slots.filter(function (m) { return m > nm + 5; }); if (slots.length < 3) { slots = []; for (i = Math.ceil((nm + 10) / 30) * 30; i < 1440 && slots.length < 4; i += 30) slots.push(i); } }
  if (slots.indexOf(DR.min) < 0) { slots.push(DR.min); slots.sort(function (a, b) { return a - b; }); }
  slots.forEach(function (m) { tr.appendChild(chip("sw-chip m", mclock(m), m === DR.min, function () { DR.min = m; draw(); })); });
  var tm = q(".sw-time");
  tr.appendChild(chip("sw-chip m", "Other", false, function () { tm.value = ("0" + Math.floor(DR.min / 60)).slice(-2) + ":" + ("0" + DR.min % 60).slice(-2); tm.style.pointerEvents = "auto"; try { if (tm.showPicker) tm.showPicker(); else { tm.focus(); tm.click(); } } catch (e) { tm.focus(); } tm.style.pointerEvents = ""; }));
  var rr = q(".sw-rem"); rr.innerHTML = "";
  var opts = DR.reminds.concat(myLeads()); [60, 15, 0].forEach(function (m) { if (opts.length < 5) opts.push(m); });
  opts.filter(function (m, i) { return opts.indexOf(m) === i; }).sort(function (a, b) { return b - a; }).forEach(function (m) {
   var lbl = leadSay(m); lbl = lbl.charAt(0).toUpperCase() + lbl.slice(1);
   rr.appendChild(chip("sw-chip", lbl, DR.reminds.indexOf(m) >= 0, function () { var i = DR.reminds.indexOf(m); if (i >= 0) DR.reminds.splice(i, 1); else if (DR.reminds.length < 4) DR.reminds.push(m); draw(); }));
  });
  q(".sw-sw").setAttribute("aria-checked", DR.cal ? "true" : "false");
  sum();
  var on = dr.querySelector('[aria-pressed="true"]'); if (on && dr.scrollWidth > dr.clientWidth && (on.offsetLeft < dr.scrollLeft || on.offsetLeft + on.offsetWidth > dr.scrollLeft + dr.clientWidth)) dr.scrollLeft = on.offsetLeft - 24;
 }
 function problem() {
  if (at() < now() - 60000) return "That time has passed";
  if (DR.kind === "theatre" && !(DR.place || "").trim()) return "Name the theatre";
  return "";
 }
 function sum(msg) {
  var s = q(".sw-sum"), bad = msg || problem();
  s.classList.toggle("bad", !!bad);
  s.textContent = bad || [dateOf(at()), clock(at()), DR.kind === "theatre" ? DR.place : DR.place || "At home"].filter(Boolean).join(" \u00b7 ");
  q(".sw-book").disabled = DR.busy || (!msg && !!bad);
 }
 box.querySelector(".sw-seg").addEventListener("click", function (e) { var b = e.target.closest("button"); if (b) { DR.mode = b.getAttribute("data-m"); draw(); } });
 q(".sw-th").addEventListener("input", function () { DR.place = this.value.replace(/\s+/g, " ").replace(/^\s/, ""); sum(); });
 q(".sw-time").addEventListener("change", function () { var m = /^(\d\d):(\d\d)/.exec(this.value); if (m) { DR.min = +m[1] * 60 + +m[2]; draw(); } });
 q(".sw-sw").addEventListener("click", function () { DR.cal = !DR.cal; draw(); });
 q(".sw-cal span").addEventListener("click", function () { DR.cal = !DR.cal; draw(); });

 /* seats */
 var say = q(".sw-say2"), hits = q(".sw-hits"), find = q(".sw-find input"), fseq = 0;
 function told(t, bad) { say.textContent = t || ""; say.classList.toggle("bad", !!bad); }
 function held() { return DR.seats.filter(function (s) { return s.state !== "out"; }); }
 function seats() {
  var ul = q(".sw-seats"), h = held(), i, li; ul.innerHTML = "";
  li = el("li", "sw-seat f you", "<i><b>" + esc(first(me())) + "</b></i>You"); ul.appendChild(li);
  h.forEach(function (s) {
   li = el("li", "sw-seat f", "<i><b>" + esc(s.letter) + "</b></i>" + (s.state === "in" ? "Coming" : plan ? "Invited" : "Seat held"));
   var x = el("button", "", IC.xs); x.type = "button"; x.setAttribute("aria-label", "Take back the seat from " + s.viewer_name); x.title = s.viewer_name;
   x.addEventListener("click", function () { unseat(s); }); li.firstChild.appendChild(x); ul.appendChild(li);
  });
  for (i = h.length; i < 4; i++) ul.appendChild(el("li", "sw-seat", "<i></i>Open"));
  find.disabled = h.length >= 4; find.placeholder = h.length >= 4 ? "All five seats are taken" : "ViewerName";
 }
 function unseat(s) {
  if (!plan) { DR.seats = DR.seats.filter(function (x) { return x !== s; }); seats(); told(""); return; }
  LV.api("/api/plans/" + plan.id + "/seats/remove", { json: { viewer_name: s.viewer_name } }).then(function (d) { plan = d.plan; DR.seats = plan.seats.slice(); upsert(plan); seats(); told(""); }, function (e) { told(e.message, true); });
 }
 function give(v) {
  hits.innerHTML = ""; find.value = "";
  if (!plan) { if (held().length < 4 && !DR.seats.some(function (s) { return s.viewer_name === v.viewer_name; })) DR.seats.push({ viewer_name: v.viewer_name, letter: v.letter, state: "invited" }); seats(); told(""); find.focus(); return; }
  LV.api("/api/plans/" + plan.id + "/invite", { json: { viewer_name: v.viewer_name } }).then(function (d) { plan = d.plan; DR.seats = plan.seats.slice(); upsert(plan); seats(); told("Seat held for " + v.viewer_name); }, function (e) { told(e.message, true); });
 }
 var seek = debounce(function (v) {
  var my = ++fseq;
  LV.api("/api/viewers/search?q=" + encodeURIComponent(v)).then(function (d) {
   if (my !== fseq) return; hits.innerHTML = "";
   var got = ((d && d.viewers) || []).filter(function (x) { return !held().some(function (s) { return s.viewer_name === x.viewer_name; }); }).slice(0, 3);
   got.forEach(function (x) {
    var r = el("div", "sw-hit", "<b>" + esc(x.letter) + "</b><span>" + esc(x.viewer_name) + '</span><button type="button">Give a seat</button>');
    r.querySelector("button").addEventListener("click", function () { give(x); }); hits.appendChild(r);
   });
   told(got.length ? "" : "No viewer by that name");
  }, function (e) { if (my === fseq) { hits.innerHTML = ""; told(e && e.status === 429 ? "Slow down a moment, then try again" : e.message, true); } });
 }, 260);
 find.addEventListener("input", function () { var v = find.value.trim().replace(/^@/, ""); fseq++; hits.innerHTML = ""; told(""); if (v.length >= 2) seek(v); });
 find.addEventListener("keydown", function (e) { if (e.key === "Enter") { var b = hits.querySelector("button"); if (b) { e.preventDefault(); b.click(); } } });

 q(".sw-book").addEventListener("click", function () {
  if (DR.busy || problem()) { sum(); return; }
  DR.busy = true; sum();
  var body = { mode: DR.mode, place_kind: DR.kind, place: (DR.place || "").trim(), at_ms: at(), tz: zone() }, call;
  if (plan) { if (!DR.reminds.length) body.remind_off = true; else body.remind_mins = DR.reminds.slice(); call = LV.api("/api/plans/" + plan.id, { json: body }); }
  else {
   body.title = f.title; body.year = f.year || null; body.film_ref = f.ref || null; body.poster = f.poster || null; body.wide = f.wide || null; body.runtime_s = f.runtime_s || null;
   body.remind_mins = DR.reminds.slice(); body.invite = DR.mode === "splice" ? held().map(function (s) { return s.viewer_name; }) : [];
   call = LV.api("/api/plans", { json: body });
  }
  call.then(function (d) {
   upsert(d.plan); var cal = DR.cal && !plan, missed = d.missed || [];
   ticket(d.plan, lastFocus, { fresh: !plan, cal: cal, said: missed.length ? "No seat for " + missed.join(", ") + ": no such viewer" : "" });
   var i = D.querySelector(".sw-line input"); if (i && !plan) { i.value = ""; i.dispatchEvent(new Event("input")); }
  }, function (e) { DR.busy = false; sum((e && e.message) || "That did not go through. Try again."); });
 });

 var sc = scrim(close), key = trap(box, close);
 D.body.appendChild(box); D.addEventListener("keydown", key, true); D.documentElement.style.overflow = "hidden";
 WIN = { box: box, scrim: sc, key: key };
 draw(); requestAnimationFrame(function () { box.classList.add("in"); });
 setTimeout(function () { try { q(".sw-close").focus({ preventScroll: true }); } catch (e) {} }, 30);
}

/* ---------- the ticket ---------- */
function ticket(p, from, o) {
 o = o || {}; var keep = lastFocus; shut(); lastFocus = from || keep || D.activeElement;
 var host = p.my_state === "host", asked1 = p.my_state === "invited", who = [p.host].concat(p.seats.filter(function (s) { return host || s.state === "in" || s.me; }));
 var box = el("div", "sw-tkw"); box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", (asked1 ? "A seat for you: " : "Your ticket: ") + p.title);
 var sent = p.seats.filter(function (s) { return s.state === "invited"; }).length;
 var seatsSay = host ? (sent ? (o.fresh ? "Invites sent" : sent + " not answered yet") : p.seats.length ? "Everyone answered" : "") : asked1 ? p.host.viewer_name + " kept you a seat" : "Hosted by " + p.host.viewer_name;
 box.innerHTML =
  '<div class="sw-tk"><div class="sw-tkt"><div class="sw-tkr"><span>Scenapse</span><span>Admit ' + (p.mode === "splice" ? p.seat_count : 1) + '</span></div><h2></h2>' +
  '<div class="sw-tkg"><div><span>Date</span><b>' + esc(dateOf(p.at_ms)) + '</b></div><div><span>Time</span><b>' + esc(clock(p.at_ms)) + '</b></div><div><span>Place</span><b class="sw-pl2"></b></div><div><span>Watch</span><b>' + (p.mode !== "splice" ? "Single" : asked1 ? "Splice" : "Splice, " + p.seat_count + (p.seat_count === 1 ? " seat" : " seats")) + '</b></div></div>' +
  (p.mode === "splice" ? '<div class="sw-tks">' + who.map(function (s, i) { return '<b class="' + (i === 0 ? "h" : s.state) + '" title="' + esc(s.viewer_name) + '">' + esc(s.letter) + "</b>"; }).join("") + "<span>" + esc(seatsSay) + "</span></div>" : "") +
  '</div><div class="sw-perf"></div><div class="sw-stub"></div></div>' +
  '<p class="sw-tkm" role="status"></p><div class="sw-tkb"></div>';
 var q = function (s) { return box.querySelector(s); }, h2 = q("h2");
 h2.textContent = p.title; if (p.title.length > 16) h2.className = "l";
 q(".sw-pl2").textContent = p.place || "At home";
 var stub = q(".sw-stub"), btns = q(".sw-tkb"), msg = q(".sw-tkm"); msg.textContent = o.said || "";
 function close() { shut(); }
 function btn(cls, label, fn) { var b = el("button", cls, label); b.type = "button"; b.addEventListener("click", fn); return b; }
 function fail(e) { msg.textContent = (e && e.message) || "That did not go through. Try again."; }
 if (!asked1) {
  stub.appendChild(el("div", "", IC.bell + "<span>" + remindSay(leadsOf(p)) + "</span>"));
  var c = el("div", "", IC.cal + '<a target="_blank" rel="noopener noreferrer">Google Calendar</a>'); c.querySelector("a").href = p.calendar.google;
  if (!inApp()) { c.appendChild(el("i", "", "\u00b7")); c.appendChild(btn("", "Calendar file", function () { file(p).catch(fail); })); }
  stub.appendChild(c);
 } else stub.appendChild(el("div", "", IC.bell + "<span>" + (myLeads().length ? "Taking it sets your " + (myLeads().length === 1 ? "reminder" : "reminders") : "Taking it sets no reminder") + "</span>"));
 if (host) {
  btns.appendChild(btn("sw-b2", "Change it", function () { film({ title: p.title, year: p.year, ref: p.film_ref, poster: p.poster, wide: p.wide, runtime_s: p.runtime_s }, lastFocus, p); }));
  btns.appendChild(btn("sw-b1", "Done", close));
  var off = btn("sw-b3", "Call it off", function () {
   if (off.getAttribute("data-sure")) { LV.api("/api/plans/" + p.id + "/cancel", { json: {} }).then(function () { drop(p.id); close(); }, fail); return; }
   off.setAttribute("data-sure", "1"); off.textContent = "Call off this Watch? Press again"; });
  box.appendChild(off);
 } else if (asked1) {
  btns.appendChild(btn("sw-b2", "Not this time", function () { LV.api("/api/plans/" + p.id + "/answer", { json: { going: false } }).then(function () { drop(p.id); close(); }, fail); }));
  btns.appendChild(btn("sw-b1", "Take the seat", function () { LV.api("/api/plans/" + p.id + "/answer", { json: { going: true, remind_mins: myLeads() } }).then(function (d) { upsert(d.plan); ticket(d.plan, lastFocus, { said: "You are in" }); }, fail); }));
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
 printed(box.querySelector(".sw-tk"));
 var sc = scrim(close), key = trap(box, close);
 box.addEventListener("click", function (e) { if (e.target === box) close(); });
 D.body.appendChild(box); D.addEventListener("keydown", key, true); D.documentElement.style.overflow = "hidden";
 TKW = { box: box, scrim: sc, key: key };
 requestAnimationFrame(function () { box.classList.add("in"); });
 setTimeout(function () { var b = box.querySelector(".sw-b1"); try { if (b) b.focus({ preventScroll: true }); } catch (e) {} }, 30);
 if (S.alerts.some(function (a) { return a.plan_id === p.id; })) LV.api("/api/plans/seen", { json: { plan_id: p.id } }).then(function (d) { if (d && d.alerts) S.alerts = d.alerts; }, function () {});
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
 line(); load();
 D.addEventListener("visibilitychange", function () { if (!D.hidden) load(); });
 setInterval(function () { if (!D.hidden) { if (S.plans.length) load(); } }, 60000);
}
/* the phone layer (shared/app-phone.js, deferred) moves What's next first: mount after it */
var begun = false;
function go() { if (begun) return; begun = true; start(); }
/* live.js says when the sign-in is usable (in the apps the page loads before its web sign-in) */
function boot() { var f = function () { setTimeout(function () { LV.ready(go); }, 0); }; if (D.readyState === "complete") f(); else W.addEventListener("load", f); }
boot();
W.ScenapsePlan = { open: function (f) { film(f); }, refresh: load, plans: function () { return S.plans.slice(); } };
})();
