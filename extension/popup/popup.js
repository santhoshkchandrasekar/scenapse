var $ = function (id) { return document.getElementById(id); };
var PAGE = /welcome=1/.test(location.search);
if (PAGE) document.body.classList.add("page");
function bg(sc, o) { o = o || {}; o.sc = sc; return chrome.runtime.sendMessage(o).then(function (r) { return r || {}; }, function (e) { return { error: e.message }; }); }
function esc(s) { var d = document.createElement("div"); d.textContent = s == null ? "" : s; return d.innerHTML; }
var server = "", site = "", live = null, detailId = null;

// film time as the tape counter shows it: 1:04:09 or 12:30
function tc(s) {
  s = Math.max(0, Math.floor(+s || 0));
  var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = String(s % 60).padStart(2, "0");
  return h ? h + ":" + String(m).padStart(2, "0") + ":" + x : m + ":" + x;
}
// a length in words: 45 s, 3 min, 1 h 12 min
function len(s) {
  s = Math.round(+s || 0);
  if (s < 60) return s + " s";
  var m = Math.round(s / 60); if (m < 60) return m + " min";
  return Math.floor(m / 60) + " h " + (m % 60 ? m % 60 + " min" : "");
}

// ---------- house lights: the V3 projector switch ----------
function lights(on) {
  document.documentElement.classList.toggle("lights", on);
  $("lights").setAttribute("aria-checked", on);
  $("lights").title = on ? "Lights on" : "Lights off";
}
$("lights").onclick = function () { var on = $("lights").getAttribute("aria-checked") !== "true"; lights(on); bg("setLights", { on: on }); };

// Report a bug (bugreport.js): who is sending, from which build, and the worker's recent problems
function bugInfo() {
  bg("bugInfo").then(function (b) {
    if (!b || b.error) return;
    window.scBugInfo = { server: b.server, token: b.token, surface: "extension", version: "extension " + chrome.runtime.getManifest().version };
    window.scGuard = { surface: "extension", problems: (b.problems || []).map(function (p) { return { kind: p.kind, message: p.message, detail: p.detail }; }) };
  });
}
async function paint() {
  var c = await bg("config"); bugInfo();
  server = c.server; site = c.site; lights(!!c.lights);
  if (!c.signedIn) { $("vOut").hidden = false; $("vIn").hidden = true; $("me").hidden = true; $("server").value = c.server || ""; return; }
  $("vOut").hidden = true; $("vIn").hidden = false;
  var nm = c.name || c.who || "";
  $("me").hidden = !nm; $("me").textContent = nm.trim().charAt(0).toUpperCase(); $("me").title = nm;
  $("whoLine").textContent = c.who ? "Signed in as " + c.who : "Signed in";
  $("setup").hidden = c.consent !== false;
  var sel = $("min");
  if (![].some.call(sel.options, function (o) { return +o.value === c.minMinutes; })) { var o = document.createElement("option"); o.value = c.minMinutes; o.textContent = c.minMinutes + " min"; sel.insertBefore(o, sel.firstChild); }
  sel.value = String(c.minMinutes);
  status(); rack(); sites();
}

// ---------- Ready to WIRE (the V3 component) and the film being WIREd ----------
var IC = {
  browser: '<svg viewBox="0 0 24 24"><rect x="3" y="4.5" width="18" height="15" rx="2.5"/><path d="M3 9h18M6.5 6.8h.01M9.5 6.8h.01"/></svg>',
  phone: '<svg viewBox="0 0 24 24"><rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/></svg>',
  watch: '<svg viewBox="0 0 24 24"><rect x="6.5" y="6.5" width="11" height="11" rx="3"/><path d="M9 6.5l.7-4h4.6l.7 4M9 17.5l.7 4h4.6l.7-4M12 10v2.2l1.5 1"/></svg>',
  buds: '<svg viewBox="0 0 24 24"><path d="M8.5 4.5a3.5 3.5 0 0 0-3.5 3.5v2.5a3.5 3.5 0 0 0 3 3.46V19.5h2v-15z"/><path d="M15.5 4.5A3.5 3.5 0 0 1 19 8v2.5a3.5 3.5 0 0 1-3 3.46V19.5h-2v-15z"/></svg>'
};
var clockBase = null;   // {s, at, playing}: the counter runs between server checks
async function status() {
  var s = await bg("status", { force: true });
  if (s.error && s.status === 401) return paint();
  if (s.error) { $("rT").textContent = "Can't reach Scenapse"; $("lt").className = "lt wait"; $("hdevs").innerHTML = ""; $("devs").innerHTML = row(IC.browser, "Scenapse server", "Check that it is running", "wait", "Offline"); $("now").hidden = true; setLive(null); return; }
  if (!s.signedIn) return paint();
  $("setup").hidden = s.consent !== false;
  var d = s.devices, p = d.phone, w = d.watch, e = d.earbuds || { state: "missing" }, cls, t;
  var wa = s.watch, off = !!(wa && (wa.wire_paused || (s.live && s.live.wireOff)));
  // while a film is WIREd the card above names it; this bar says what the gadgets are doing
  if (wa && p.recording) { cls = off ? "wait" : "rec"; t = "Phone recording"; }
  else if (wa) { cls = "wait"; t = p.online ? "Phone not recording" : "Phone not in reach"; }
  else if (p.recording) { cls = "rec"; t = "Phone recording"; }
  else if (p.state === "ready" && p.online) { cls = "ok"; t = "Ready to WIRE"; }
  else if (p.state === "ready") { cls = "wait"; t = "Phone not in reach"; }
  else { cls = "off"; t = "Not ready to WIRE"; }
  if (!wa && s.consent === false) { cls = "wait"; t = "Setup not finished"; }
  $("lt").className = "lt " + cls; $("rT").textContent = t;
  var pOn = p.state === "ready", wOn = w.state === "ready", eOn = e.state === "ready";
  $("hdevs").innerHTML = '<i class="hdev">' + IC.browser + '</i><i class="hdev' + (pOn ? "" : " no") + '">' + IC.phone + '</i><i class="hdev' + (wOn ? "" : " no") + '">' + IC.watch + "</i>" + (eOn ? '<i class="hdev">' + IC.buds + "</i>" : "");
  // this browser first under its own heading, the other gadgets under theirs ("Pinned", Santhosh, Dec 19 2026; as on the website)
  $("devs").innerHTML =
    '<li class="wsec">This browser</li>' +
    row(IC.browser, "Browser extension", hereName(), "", "Connected") +
    '<li class="wsec wsec2">Your other gadgets</li>' +
    row(IC.phone, "Phone app", p.recording ? "Recording in your pocket" : pOn ? (p.online ? "Signed in, in reach" : "Not seen lately") : "Get Scenapse on your phone", p.recording ? "rec" : pOn ? (p.online ? "" : "wait") : "no", p.recording ? "Recording" : pOn ? (p.online ? "Connected" : "Away") : "Not set up") +
    row(IC.watch, "Smartwatch", "Optional, adds pulse", wOn ? "" : "no", wOn ? "Paired" : w.state === "skipped" ? "Skipped" : "Not paired") +
    row(IC.buds, "Earbuds", "Optional, for a single Watch", eOn ? "" : "no", eOn ? "Paired" : "Not paired");
  alerts(s.alerts || []);
  setLive(wa ? { id: wa.id, title: wa.title, s: wa.media_now_s, playing: wa.playing, off: off, service: wa.service, from_start: wa.from_start, duration: wa.duration_s, phone: p.recording, go: wa.go, splice: wa.splice } : null);
}
// ---------- Rack alerts: "Your REelVIEW is ready" / "Your Splice is ready" ----------
var alertKey = "";
function alerts(list) {
  var k = list.map(function (a) { return a.id; }).join(",");
  if (k === alertKey) return; alertKey = k;
  $("alerts").hidden = !list.length;
  $("alerts").innerHTML = list.map(function (a) {
    var what = a.kind === "splice_ready" ? "Your Splice is ready" : "Your REelVIEW is ready";
    return '<li><button class="al" data-p="' + esc(a.splice_id ? "/cassette.html?splice=" + (+a.splice_id) : a.watch_id ? "/cassette.html?watch=" + (+a.watch_id) : "/room.html#rack") + '"><i class="lt ok"></i><span class="nm"><b>' + esc(what) + "</b><small>" + esc(a.title || "") + '</small></span><svg viewBox="0 0 16 16"><path d="M6 4l4 4-4 4"/></svg></button></li>';
  }).join("");
  $("alerts").querySelectorAll(".al").forEach(function (b) {
    b.onclick = function () { bg("openSite", { path: b.dataset.p }); /* the page it opens clears the alert */ window.close(); };
  });
}
// the name the website shows for this browser's row (background.js label(), sent with the sign-in)
function hereName() { var p = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || ""; return "Chrome on " + (/win/i.test(p) ? "Windows" : /mac/i.test(p) ? "Mac" : /cros/i.test(p) ? "ChromeOS" : /linux/i.test(p) ? "Linux" : "computer"); }
function row(ic, name, sub, cls, st) { return '<li><i class="ic">' + ic + '</i><span class="nm"><b>' + esc(name) + "</b><small>" + esc(sub) + '</small></span><em class="' + cls + '">' + esc(st) + "</em></li>"; }
$("ready").onclick = function () { var on = !$("wire").classList.contains("on"); $("wire").classList.toggle("on", on); $("ready").setAttribute("aria-expanded", on); };

function setLive(x) {
  live = x;
  var root = document.documentElement;
  root.classList.toggle("live", !!x && !!x.playing);
  root.classList.toggle("wireoff", !!x && x.off);
  $("now").hidden = !x || detailId != null;
  if (!x) { clockBase = null; return; }
  $("now").classList.toggle("off", x.off);
  $("nowLt").className = "lt " + (x.off ? "wait" : x.playing ? "live" : "off");
  $("nowState").textContent = x.off ? "WIRE paused, film still plays" : x.playing ? "WIREd" : "WIREd, film paused";
  $("nowTitle").textContent = x.title || "This film";
  // before the film rolls: who still has to tap their pocket twice (go comes from the server, Splice or solo)
  var g = x.go, wait = g && !g.release;
  var sp = x.splice && x.splice.members ? "Splice of " + x.splice.members.length : "";
  var tap = wait ? (g.total > 1 ? (g.armed || []).length + " of " + g.total + " phones ready" : "pocket your phone and tap it twice") : "";
  $("nowSub").textContent = [x.service, sp, tap || (x.duration ? tc(x.duration) + " long" : ""), !wait && x.phone ? "phone recording" : ""].filter(Boolean).join(" · ");
  $("nowFrom").hidden = !(wait && x.from_start);       // Netflix: the film is his to play from its beginning (EXT-28)
  $("pTx").textContent = x.off ? "Resume WIREing" : "Pause WIREing";
  $("pIc").innerHTML = x.off ? '<path d="M5 3.5l7 4.5-7 4.5z"/>' : '<path d="M5.5 3.5v9M10.5 3.5v9"/>';
  clockBase = { s: +x.s || 0, at: Date.now(), playing: x.playing };
  tick();
}
function tick() { if (clockBase) $("nowClock").textContent = tc(clockBase.s + (clockBase.playing ? (Date.now() - clockBase.at) / 1000 : 0)); }
setInterval(tick, 500);

$("wirePause").onclick = async function () {
  if (!live) return;
  var off = !live.off; live.off = off; setLive(live);          // feels instant; the next check confirms
  // no film position from here: the server reads it off the film clock at this moment, which is exact
  var r = await bg("wire", { off: off, media_s: null, wall_ms: Date.now() });
  if (!r || !r.ok) status();
};
$("wireStop").onclick = async function () {
  if (!live) return;
  var b = $("wireStop");
  if (!b.dataset.sure) { b.dataset.sure = "1"; b.lastChild.textContent = "Tap again to stop"; setTimeout(function () { delete b.dataset.sure; b.lastChild.textContent = "Stop WIREing"; }, 3000); return; }
  var id = live.id;
  await bg("stopFromPopup");
  setTimeout(function () { status(); rack(); openDetail(id); }, 600);
};
$("nowSee").onclick = function () { if (live) openDetail(live.id); };

// ---------- Rack: spines; each opens what that Watch recorded ----------
var TONES = ["#7A1422", "#8C2A1A", "#5E1838", "#9A4A1E", "#4E2A4A", "#A0283C"];
function tone(s) { var h = 0; s = s || ""; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return TONES[Math.abs(h) % TONES.length]; }
function poster(x, cls) {
  return x.poster ? '<img class="' + cls + '" alt="" src="' + esc(/^https?:/.test(x.poster) ? x.poster : server + x.poster) + '">' : '<span class="' + cls + '">' + esc((x.title || "?").charAt(0)) + "</span>";
}
async function rack() {
  var r = await bg("rack");
  if (r.error) { $("rack").innerHTML = ""; $("rackEmpty").hidden = false; $("rackEmpty").textContent = r.error; return; }
  var items = (r.items || []).slice(0, 5);
  $("nRack").textContent = r.total || items.length || "";
  $("rackEmpty").hidden = items.length > 0;
  $("rack").innerHTML = items.map(function (x) {
    var tag = x.status === "wiring" ? '<em class="live">WIREd</em>' : x.status === "introspect" ? "<em>Introspect</em>" : "<em></em>";
    var when = new Date(x.started_ms).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
    return '<li><button class="sp" style="--t:' + tone(x.title) + '" data-id="' + (+x.id) + '">' + poster(x, "po") + '<span class="nm"><b>' + esc(x.title) + "</b><small>" + esc(when) + "</small></span>" + tag + '<svg viewBox="0 0 16 16"><path d="M6 4l4 4-4 4"/></svg></button></li>';
  }).join("");
  $("rack").querySelectorAll(".sp").forEach(function (b) { b.onclick = function () { openDetail(+b.dataset.id); }; });
}
// I want to watch: the film is found and booked on the website; the popup only carries the name across (EXT-18)
$("want").onsubmit = function (e) {
  e.preventDefault();
  var q = $("wantQ").value.trim().slice(0, 80);
  bg("openSite", { path: "/room.html#want" + (q ? "=" + encodeURIComponent(q).replace(/[^\w\-.%]/g, function (c) { return "%" + c.charCodeAt(0).toString(16).toUpperCase(); }) : "") });
  window.close();
};
$("rackAll").onclick = function () { bg("openSite", { path: "/room.html#rack" }); window.close(); };

// ---------- one Watch: what it recorded so far, or in full. Facts in the viewer's own terms, no score ----------
var dTimer = null;
async function openDetail(id) {
  detailId = id;
  $("lists").hidden = true; $("wire").hidden = true; $("now").hidden = true; $("detail").hidden = false;
  $("dBody").innerHTML = '<p class="waiting"><span class="spin"></span>Reading this Watch</p>';
  await drawDetail();
  clearInterval(dTimer); dTimer = setInterval(function () { if (detailId && live && live.id === detailId) drawDetail(); }, 5000);
}
function closeDetail() {
  detailId = null; clearInterval(dTimer);
  $("detail").hidden = true; $("lists").hidden = false; $("wire").hidden = false; $("now").hidden = !live;
}
$("back").onclick = closeDetail;

function span(r) { return Array.isArray(r) ? { a: +r[0], b: +r[1] } : { a: +(r.from_s != null ? r.from_s : r.a), b: +(r.to_s != null ? r.to_s : r.b) }; }
async function drawDetail() {
  var id = detailId, w = await bg("summary", { id: id });
  if (id !== detailId) return;
  if (w.error || !w.id) { $("dBody").innerHTML = '<p class="empty">' + esc(w.error || "This Watch could not be read.") + "</p>"; return; }
  var open = w.status === "wiring";
  var seen = (w.seen || []).map(span), away = (w.away || []).map(span), off = (w.wire_off || []).map(span);
  var end = Math.max(w.duration_s || 0, 1, seen.reduce(function (m, r) { return Math.max(m, r.b); }, 0));
  var pct = function (s) { return Math.max(0, Math.min(100, s / end * 100)).toFixed(2) + "%"; };
  var bar = function (rs, cls) { return rs.filter(function (r) { return r.b > r.a; }).map(function (r) { return '<i class="' + cls + '" style="left:' + pct(r.a) + ";width:" + pct(r.b - r.a) + '"></i>'; }).join(""); };
  var pauses = (w.pauses || []).filter(function (p) { return p.at_s != null; });
  var back = (w.skips || []).filter(function (k) { return k.direction === "back"; }), fwd = (w.skips || []).filter(function (k) { return k.direction !== "back"; });
  var seenS = seen.reduce(function (t, r) { return t + Math.max(0, r.b - r.a); }, 0);
  var when = new Date(w.started_ms).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  var nowMark = open && live && live.id === w.id && clockBase ? '<i class="cur" style="left:' + pct(clockBase.s + (clockBase.playing ? (Date.now() - clockBase.at) / 1000 : 0)) + '"></i>' : "";

  var h = '<div class="dh">' + poster(w, "po") + '<div><b>' + esc(w.title) + (w.year ? " (" + esc(w.year) + ")" : "") + "</b><small>" +
    esc([w.service, when, open ? (w.wire_paused ? "WIRE paused" : "WIREing now, so far") : "Finished"].filter(Boolean).join(" · ")) + "</small></div></div>";
  h += '<div class="tl"><div class="bar" role="img" aria-label="Film timeline: ' + esc(len(seenS)) + ' seen of ' + esc(len(end)) + '">' +
    bar(seen, "seen") + bar(off, "off") + bar(away, "away") +
    pauses.map(function (p) { return '<i class="pz" style="left:' + pct(p.at_s) + '"></i>'; }).join("") +
    (w.skips || []).map(function (k) { return '<i class="sk" style="left:' + pct(k.from_s) + '"></i>'; }).join("") + nowMark +
    '</div><div class="axis"><span>0:00</span><span>' + tc(end / 2) + "</span><span>" + tc(end) + "</span></div>" +
    '<div class="key"><span><i style="background:#A01E34"></i>On screen</span><span><i style="background:repeating-linear-gradient(135deg,#FFB08E 0 2px,rgba(255,176,142,.35) 2px 4px)"></i>In another tab</span><span><i style="background:currentColor;width:2px"></i>Paused</span><span><i style="border-left:2px dashed var(--wait);width:2px;border-radius:0"></i>Rewind or skip</span>' + (off.length ? '<span><i style="background:var(--faint)"></i>WIRE paused</span>' : "") + "</div></div>";
  var stat = function (n, l) { return '<div class="st"><b>' + n + "</b><small>" + l + "</small></div>"; };
  h += '<div class="stats">' +
    stat(tc(seenS), "of the film on screen") +
    stat(pauses.length, pauses.length === 1 ? "pause" : "pauses") +
    stat(back.length, back.length === 1 ? "rewind" : "rewinds") +
    stat(fwd.length, fwd.length === 1 ? "skip ahead" : "skips ahead") +
    stat(w.tab_switches || 0, (w.tab_switches === 1 ? "tab switch" : "tab switches") + (w.away_s ? ", " + len(w.away_s) + " away" : "")) +
    stat((w.breaks || []).length, "breaks of 2 min or more") + "</div>";
  var list = function (title, rows) { return rows.length ? '<div class="dl"><h3>' + title + "</h3><ul>" + rows.join("") + "</ul></div>" : ""; };
  var li = function (a, b) { return "<li><span>" + a + "</span><span>" + b + "</span></li>"; };
  h += list("Pauses", pauses.slice(0, 12).map(function (p) { return li("At " + tc(p.at_s), p.length_s != null ? len(p.length_s) : "still paused"); }));
  h += list("Rewinds and skips", (w.skips || []).slice(0, 12).map(function (k) { return li((k.direction === "back" ? "Back from " : "Ahead from ") + tc(k.from_s) + " to " + tc(k.to_s), len(k.length_s)); }));
  h += list("Away in other tabs", away.slice(0, 12).map(function (r) { return li("From " + tc(r.a), len(r.b - r.a) + " of film"); }));
  var src = { phone: "Phone", watch: "Smartwatch", earbuds: "Earbuds" };
  h += list("What each device sent", [li("Browser", "Film clock and the signals above" + (w.caption_lines ? ", " + w.caption_lines + " subtitle lines" : ""))].concat((w.streams || []).map(function (s) { return li(esc(src[s.source] || s.source), len(s.seconds) + " recorded"); })));
  if (!(w.streams || []).length) h += '<p class="dnote">No phone readings yet. They arrive every 30 seconds while the phone app records.</p>';
  h += '<button class="ghost more" id="dSite">Open the Review Cassette on Scenapse</button>';
  $("dBody").innerHTML = h;
  $("dSite").onclick = function () { bg("openSite", { path: "/cassette.html?watch=" + w.id }); window.close(); };
}

// ---------- streaming list ----------
var sitesSeen = false, tabUrl = null, tabId = null, tabDo = null, ALL = [], ON = [], fresh = null;
async function sites() {
  var r = await bg("sites", { fresh: !sitesSeen }); sitesSeen = true;
  r.waiting = r.waiting || []; r.account = r.account || [];
  // sites that are on in the account and not yet in this browser stand in the list, off, one tap away
  r.custom = r.custom.concat(r.account);
  // sites the viewer added come first, newest on top, so a new one shows right under the field it was pasted in
  var all = r.custom.slice().reverse().filter(function (c) { return !r.sites.some(function (s) { return s.id === c.id; }); }).concat(r.sites);
  ALL = all; ON = r.on;
  $("nStream").textContent = r.on.length || "";
  var sub = function (s, on) { return !on ? (r.waiting.indexOf(s.id) >= 0 ? "On your account. Tap to switch on" : "Off") : s.page ? (s.page.prefix ? "Every episode under " + s.page.path : "Only " + pageLabel(s.page)) : "Asks when a film starts"; };
  $("sites").innerHTML = all.map(function (s) {
    var on = r.on.indexOf(s.id) >= 0;
    return "<li" + (s.id === fresh ? ' class="new"' : "") + '><button class="row" role="switch" aria-checked="' + on + '" data-id="' + esc(s.id) + '"><i class="ic">' + esc(s.name.replace(/^the /i, "").charAt(0).toUpperCase()) + '</i><span class="nm"><b>' + esc(s.name) + "</b><small>" + esc(sub(s, on)) + '</small></span><i class="sw"></i></button></li>';
  }).join("");
  fresh = null;
  $("sites").querySelectorAll(".row").forEach(function (b) {
    b.onclick = function () {
      var s = all.find(function (x) { return x.id === b.dataset.id; }), on = b.getAttribute("aria-checked") !== "true";
      // Chrome asks for the site permission here, while the click still counts as the viewer's own action
      var ask = on ? chrome.permissions.request({ origins: s.matches.concat(s.frames || []) }) : Promise.resolve(true);
      ask.then(function (ok) {
        if (!ok) return;
        r.waiting = r.waiting.filter(function (x) { return x !== s.id; });
        b.setAttribute("aria-checked", on); b.querySelector("small").textContent = sub(s, on);
        r.on = on ? r.on.concat(s.id) : r.on.filter(function (x) { return x !== s.id; }); ON = r.on; $("nStream").textContent = r.on.length || "";
        return bg("setSite", { id: s.id, on: on, custom: r.custom.find(function (c) { return c.id === s.id; }) });
      });
    };
  });
  // the current tab's site, when it is not in the list: one press puts its link through the same steps
  try {
    var t = (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
    var u = t && t.url && new URL(t.url);
    tabUrl = null; tabId = t && t.id; tabDo = null; $("addSite").hidden = true; $("addSite").className = "link";
    if (u && /^https?:$/.test(u.protocol)) {
      var mine = new URL(server).hostname === u.hostname;
      var here = all.find(function (s) { return r.on.indexOf(s.id) >= 0 && hostMatches(u.hostname, s.matches) && siteCovers(s, u.href); });
      var known = here || all.some(function (s) { return hostMatches(u.hostname, s.matches) && siteCovers(s, u.href); });
      if (!known && !mine) {
        tabUrl = u.href; $("addSite").textContent = "Add " + u.hostname.replace(/^www\./, "") + ", open in this tab"; $("addSite").hidden = false;
        tabDo = function () { $("addQ").value = tabUrl.replace(/^https?:\/\//, ""); playerKnown = []; playerOf(tabId).then(function (h) { addLink(tabUrl, h); }); };
      } else if (here && r.custom.some(function (c) { return c.id === here.id; })) {
        // a site the viewer added, whose player on this page sits in a frame from a host not allowed yet: one press allows it
        playerKnown = siteHosts(here);
        var h = await playerOf(tabId), fr = h ? frameScope([h], here) : [];
        fr = fr.filter(function (m) { return (here.frames || []).indexOf(m) < 0; });
        if (fr.length && !all.some(function (s) { return r.on.indexOf(s.id) >= 0 && hostMatches(h, s.matches); })) {
          tabUrl = u.href; $("addSite").textContent = "Allow the player, " + h.replace(/^www\./, ""); $("addSite").hidden = false; $("addSite").className = "btn need";
          var row = $("sites").querySelector('.row[data-id="' + here.id + '"] small'); if (row) { row.textContent = "Needs one more OK for its player"; row.className = "warn"; }
          tabDo = function () {
            chrome.permissions.request({ origins: fr }).then(function (ok) {
              if (ok) bg("setSite", { id: here.id, on: true, custom: { name: here.name, matches: here.matches, page: here.page, scripts: here.scripts, frames: fr } }).then(sites);
            });
          };
        }
      }
    }
  } catch (e) {}
}
// The host of the player frame on the open tab, when the page holds no film of its own. Opening the popup lets the
// extension look at that one tab; it reads the largest frame's address and nothing else.
function playerOf(id) {
  if (id == null || !chrome.scripting || !chrome.scripting.executeScript) return Promise.resolve("");
  // every frame this browser may look at is asked: the page, and a player frame allowed earlier. So a player that
  // sits a frame deeper is found on the next look, one level at a time.
  return chrome.scripting.executeScript({ target: { tabId: id, allFrames: true }, func: function () {
    var film = [].some.call(document.querySelectorAll("video"), function (v) { return v.offsetWidth >= 200 && isFinite(v.duration) && v.duration >= 60; });
    if (film) return { film: true };
    // which frame is the player: one that asks for what players ask for, or is named like one, before the largest;
    // never one that is named or hosted like an advert
    var AD = /(^|[^a-z])(ads?|adserver|advert\w*|banner|sponsor\w*|doubleclick|googlesyndication|adservice|adnxs|taboola|outbrain|criteo|pubmatic|rubicon|amazon-adsystem|popunder|promo)([^a-z]|$)/i;
    var best = null;
    [].forEach.call(document.querySelectorAll("iframe[src]"), function (f) {
      if (f.offsetWidth < 300 || f.offsetHeight < 160) return;
      var fu; try { fu = new URL(f.src, location.href); } catch (e) { return; }
      if (!/^https?:$/.test(fu.protocol) || fu.hostname === location.hostname) return;
      var words = [fu.hostname, fu.pathname, f.id, f.className, f.name, f.title].join(" ");
      if (AD.test(words)) return;
      var allow = (f.getAttribute("allow") || "") + (f.hasAttribute("allowfullscreen") ? " fullscreen" : "");
      var score = (/fullscreen/.test(allow) ? 2 : 0) + (/autoplay|encrypted-media|picture-in-picture/.test(allow) ? 2 : 0) + (/player|embed|video|stream|watch|movie|film/i.test(words) ? 2 : 0);
      var c = { host: fu.hostname, score: score, area: f.offsetWidth * f.offsetHeight };
      if (!best || c.score > best.score || (c.score === best.score && c.area > best.area)) best = c;
    });
    return best ? { host: best.host, score: best.score, area: best.area } : {};
  } }).then(function (x) {
    var rs = (x || []).map(function (y) { return y && y.result || {}; });
    if (rs.some(function (y) { return y.film; })) return "";
    // the deepest frame's candidate comes last in Chrome's answer: a player host not yet allowed is found there
    var cands = rs.filter(function (y) { return y.host; }), known = playerKnown || [];
    var open = cands.filter(function (y) { return !hostMatches(y.host, known); });
    var pick = (open.length ? open : cands).sort(function (p, q) { return q.score - p.score || q.area - p.area; })[0];
    return pick ? pick.host : "";
  }, function () { return ""; });
}
var playerKnown = [];

// ---------- add a site by its link (EXT-19) ----------
// A link to a site's front door adds the site. A link to one page asks first: every film on that site, or just this page.
function addSay(t) { $("addMsg").textContent = t || ""; $("addMsg").hidden = !t; }
function addClear() { addSay(""); $("addPick").hidden = true; $("addSite").hidden = !tabUrl; }
// the whole site a link belongs to: a service already on the list, or the site's own domain (one host on shared hosting)
function wholeOf(u) {
  var k = ALL.find(function (s) { return !s.page && hostMatches(u.hostname, s.matches); });
  if (k) return { id: k.id, name: k.name, matches: k.matches, custom: SITES.some(function (s) { return s.id === k.id; }) ? undefined : { name: k.name, matches: k.matches } };
  var sc = siteScope(u.hostname);
  return { id: "c-" + sc.dom, name: sc.dom, matches: sc.matches, custom: { name: sc.dom, matches: sc.matches } };
}
function addNow(e) {
  // Chrome asks for the site permission here, inside the viewer's own press
  chrome.permissions.request({ origins: e.matches.concat(e.custom && e.custom.frames || []) }).then(function (ok) {
    if (!ok) return;
    bg("setSite", { id: e.id, on: true, custom: e.custom }).then(function () { $("addQ").value = ""; addClear(); fresh = e.id; sites(); });
  });
}
// player: the host of the page's player frame, known only when the link is the open tab's (playerOf)
function addLink(raw, player) {
  addClear();
  var u = parseLink(raw);
  if (!u) { addSay("Paste a link, like example.com/film"); return; }
  try { if (bareHost(new URL(server).hostname) === bareHost(u.hostname)) { addSay("That is Scenapse itself"); return; } } catch (e) {}
  if (shortLink(u)) { addSay("Short link. Open it, then add it from its tab"); return; }
  var whole = wholeOf(u), pg = pageOf(u);
  if (ON.indexOf(whole.id) >= 0) { addSay(whole.name + " is already on"); return; }
  if (player && whole.custom) whole.custom.frames = frameScope([player], whole);
  if (!pg) { addNow(whole); return; }
  var sc = pageScope(u), one = { id: sc.id, name: whole.custom ? sc.dom : whole.name, matches: sc.matches };
  one.custom = { name: one.name, matches: sc.matches, page: sc.page, scripts: sc.scripts };
  if (player) one.custom.frames = frameScope([player], one);
  if (ON.indexOf(one.id) >= 0) { addSay("That page is already on"); return; }
  $("pickT").textContent = "Add " + whole.name;
  $("addSite").hidden = true;
  $("pickOneT").textContent = "Asks only on " + pageLabel(sc.page);
  // a link to one episode: the show it belongs to is offered too, every episode under its path
  var sh = showOf(u), show = null;
  if (sh) {
    var ss = pageScope(u, sh);
    show = { id: ss.id, name: one.name, matches: ss.matches, custom: { name: one.name, matches: ss.matches, page: ss.page, scripts: ss.scripts } };
    if (player) show.custom.frames = frameScope([player], show);
    if (ON.indexOf(show.id) >= 0) { addSay("That show is already on"); return; }
    $("pickShowT").textContent = "Asks on every episode under " + sh.path;
    $("pickShow").onclick = function () { addNow(show); };
  }
  $("pickShow").hidden = !show;
  $("pickAll").onclick = function () { addNow(whole); };
  $("pickOne").onclick = function () { addNow(one); };
  $("addPick").hidden = false;
}
$("addForm").onsubmit = function (e) { e.preventDefault(); addLink($("addQ").value); };
$("addQ").oninput = addClear;
$("addSite").onclick = function () { if (tabDo) tabDo(); };
$("min").onchange = function () { bg("setMin", { minMinutes: +$("min").value }); };

// ---------- tabs ----------
function tab(rackOn) {
  $("tRack").setAttribute("aria-selected", rackOn); $("tStream").setAttribute("aria-selected", !rackOn);
  $("pRack").hidden = !rackOn; $("pStream").hidden = rackOn;
}
$("tRack").onclick = function () { tab(true); };
$("tStream").onclick = function () { tab(false); };

// ---------- sign in / out ----------
function go(mode) { bg("openConnect", { mode: mode, server: $("server").value.trim() || undefined }); $("waitSite").hidden = false; }
$("up").onclick = function () { go("signup"); };
$("in").onclick = function () { go("signin"); };
$("out").onclick = async function () { await bg("signout"); paint(); };
$("setupGo").onclick = function () { bg("openSite", { path: "/account" }); window.close(); };
[].forEach.call(document.querySelectorAll(".legal [data-p]"), function (b) { b.onclick = function () { bg("openSite", { path: b.dataset.p }); window.close(); }; });
chrome.runtime.onMessage.addListener(function (m) { if (m && m.scenapseSignedOut) { paint(); return; } if (m && m.scenapseSignedIn) { $("waitSite").hidden = true; paint(); if (PAGE) tab(false); } });

paint();
setInterval(function () { if (!$("vIn").hidden) status(); }, 4000);

// "Play it from the beginning": the reason only when asked
document.getElementById("nowWhy").addEventListener("click", function () {
  var on = this.getAttribute("aria-expanded") !== "true"; this.setAttribute("aria-expanded", on ? "true" : "false");
  this.textContent = on ? "Got it" : "Why?"; document.getElementById("nowFromT").textContent = on ? "Netflix won\u2019t let Scenapse rewind it" : "Play it from the beginning";
});
