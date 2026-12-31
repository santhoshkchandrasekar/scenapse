// Scenapse extension, background worker (Manifest V3).
// Holds the sign-in, the list of streaming sites to watch, the clock offset to the server,
// and turns what the film page reports into Watch events, viewing signals and pre-film answers.
// The service worker can be stopped at any time, so everything that matters lives in storage.
importScripts("sites.js");
importScripts("qrcode.js");      // QR Code Generator, Kazuhiko Arase, MIT: the Splice code on the film card

// v3 = the Scenapse website the extension links to (V3, published as an Artifact until it has its own address)
// Scenapse is hosted: site and server share one address. Both stay settable for local development.
var LIVE = "https://scenapse.fly.dev";
var V3 = LIVE;
var DEFAULTS = { server: LIVE, site: "", v3: V3, token: "", who: "", name: "", minMinutes: 10, sites: [], custom: [], acct: null, unsent: [], lights: false, consent: null };
var cfg = function () { return chrome.storage.local.get(DEFAULTS); };
var sess = function () { return chrome.storage.session.get({ offset: 0, offsetRtt: null, offsetAt: 0, live: null, start: null, seen: null, yes: null }); };
var setSess = function (o) { return chrome.storage.session.set(o); };
function base(c) { return (c.server || DEFAULTS.server).replace(/\/+$/, ""); }
function siteBase(c) { return (c.site || c.server || DEFAULTS.server).replace(/\/+$/, ""); }

async function api(path, opt) {
  var c = await cfg(); opt = opt || {};
  var h = { "Content-Type": "application/json" };
  if (c.token && !opt.noAuth) h.Authorization = "Bearer " + c.token;
  var r = await fetch(base(c) + path, { method: opt.method || (opt.body ? "POST" : "GET"), headers: h, body: opt.body ? JSON.stringify(opt.body) : undefined });
  var d = null; try { d = await r.json(); } catch (e) {}
  if (!r.ok) {
    // 401 = the token was revoked (password reset, signed out everywhere, account deleted): sign out cleanly
    if (r.status === 401 && c.token && !opt.noAuth) await droppedOut();
    var e = new Error((d && (d.error || (typeof d.detail === "string" && d.detail) || (d.detail && d.detail[0] && d.detail[0].msg))) || "Server said " + r.status);
    e.status = r.status; e.code = (d && (d.code || (d.detail && d.detail.code))) || ""; throw e;
  }
  return d;
}

async function droppedOut() {
  await chrome.storage.local.set({ token: "", who: "", name: "", consent: null, acct: null }); await setSess({ live: null });
  statusCache = { at: 0, d: null }; alertCount = 0; badge();
  chrome.runtime.sendMessage({ scenapseSignedOut: true }).catch(function () {});
}

// Consent: the website holds the choices; the extension only asks whether the needed ones are done.
// A server without the account module answers 404: treat that as done, so nothing is blocked.
async function checkConsent() {
  var ok = true;
  try { var d = await api("/api/me/consent"); ok = !(d && d.complete === false); }
  catch (e) { if (e.status === 401) return null; ok = true; }
  await chrome.storage.local.set({ consent: { complete: ok, at: Date.now() } });
  return ok;
}
function consentErr() { var e = new Error("Finish setting up on Scenapse"); e.status = 403; e.code = "consent_needed"; return e; }

// ---------- clock: measured against the server, never trusted ----------
// Eight round trips, keep the one with the shortest round trip: offset = server - midpoint.
async function syncClock() {
  var best = null;
  for (var i = 0; i < 8; i++) {
    try {
      var t0 = Date.now(), d = await api("/api/time", { noAuth: true }), t1 = Date.now();
      var rtt = t1 - t0, off = d.server_ms - (t0 + t1) / 2;
      if (!best || rtt < best.rtt) best = { rtt: rtt, off: off };
    } catch (e) { break; }
  }
  if (best) await setSess({ offset: Math.round(best.off), offsetRtt: best.rtt, offsetAt: Date.now() });
  return best;
}
// film clock events carry this device's next seq, schema v1 and the measured clock, so a retry is ignored
async function stamp(body) {
  var n = ((await chrome.storage.local.get("evSeq")).evSeq || 0) + 1, s = await sess();
  await chrome.storage.local.set({ evSeq: n });
  body.seq = n; body.v = 1; body.clock = { offset_ms: s.offset || 0, rtt_ms: s.offsetRtt || null };
  return body;
}
async function nextSig() { var n = ((await chrome.storage.local.get("sigSeq")).sigSeq || 0) + 1; await chrome.storage.local.set({ sigSeq: n }); return n; }
async function serverNow(ms) { var s = await sess(); return Math.round((ms || Date.now()) + (s.offset || 0)); }

// ---------- outbox: events are never dropped on a network blip ----------
// One in-memory array, mirrored to local storage so a restarted worker, or a restarted browser,
// picks up where it left off. Signed out (401) it is held, and sent after the next sign-in.
var OUT = null, flushing = null, OUT_MAX = 5000;
async function outbox() { if (!OUT) OUT = (await chrome.storage.local.get({ outbox: [] })).outbox || []; return OUT; }
function saveOut() { if (OUT.length > OUT_MAX) OUT.splice(0, OUT.length - OUT_MAX); return chrome.storage.local.set({ outbox: OUT.slice() }); }
async function post(path, body) {
  (await outbox()).push({ path: path, body: body });
  await saveOut();
  flush();
}
function flush() {
  if (flushing) return flushing;
  flushing = (async function () {
    var q = await outbox();
    if (!(await cfg()).token) return;                                              // signed out: hold everything
    while (q.length) {
      try { await api(q[0].path, { body: q[0].body }); }
      catch (e) {
        if (!e.status || e.status >= 500 || e.status === 429 || e.status === 401) break;   // keep it, try again later; another 4xx is dropped
        // 409 on a film clock event: the server will not take this Watch any further (it was ended, or replaced).
        // A Watch that was only closed while the laptop slept is opened again by the server, so this is final.
        var m = e.status === 409 && /^\/api\/watches\/(\d+)\/events$/.exec(q[0].path);
        if (m) await watchOver(+m[1]);
      }
      q.shift(); await saveOut();
    }
  })().finally(function () { flushing = null; });
  return flushing;
}
// The Watch this browser was following is over for good: forget it and tell its tab, so the chip never claims
// to be WIREing a Watch that takes nothing more. The film page may then ask again.
// by: who ended it, "viewer" (the hold on their phone) or "server". After a viewer's end the film is not asked about
// again in that tab, as after Stop here (EXT-21). When the caller does not know, the server is asked once.
async function watchOver(id, by) {
  var s = await sess(); if (!s.live || s.live.id !== id) return;
  var tab = s.live.tab;
  await setSess({ live: null }); statusCache = { at: 0, d: null }; badge();
  if (!by) {
    try { var d = await api("/api/devices/ping", { body: { recording: false, watch_id: id, version: "ext " + extVersion() } }); by = d.held_watch && d.held_watch.id === id && d.held_watch.ended_by; } catch (e) {}
  }
  if (tab) chrome.tabs.sendMessage(tab, { scenapseOver: id, stands: by === "viewer" }).catch(function () {});
}

// ---------- the live Watch ----------
async function badge() {
  var c = await cfg(), s = await sess();
  var off = s.live && s.live.wireOff;
  // a WIREd film always wins the badge; otherwise a quiet count of ready cassettes (the Rack alert, never a notification)
  var text = !c.token ? "" : s.live ? (off ? "OFF" : s.live.playing && !s.live.asleep ? "REC" : "II") : alertCount ? String(alertCount) : "";
  chrome.action.setBadgeText({ text: text });
  chrome.action.setBadgeBackgroundColor({ color: off ? "#6E4A43" : s.live && s.live.playing ? "#C8283E" : !s.live && alertCount ? "#B5481F" : "#7A1422" });
  try { chrome.action.setBadgeTextColor({ color: "#FFFFFF" }); } catch (e) {}
}

var statusCache = { at: 0, d: null }, alertCount = 0;
function extVersion() { try { return String(chrome.runtime.getManifest().version || "?").split(".").slice(0, 3).join("."); } catch (e) { return "?"; } }
async function status(force) {
  var c = await cfg();
  if (!c.token) { alertCount = 0; return { signedIn: false, server: base(c) }; }
  if (!force && statusCache.d && Date.now() - statusCache.at < 2500) return statusCache.d;
  var s = await sess();
  // the ping doubles as the Watch heartbeat, so a Watch with the film paused for a long break stays open
  // "version" lets the server keep which extension build took part in each Watch (docs/VERSIONS.md)
  var d = await api("/api/devices/ping", { body: { recording: !!(s.live && s.live.playing), watch_id: s.live ? s.live.id : null, version: "ext " + extVersion() } });
  if (s.live && (!d.current_watch || d.current_watch.id !== s.live.id)) {
    // The server no longer has our Watch open. If it only closed it for silence (this laptop slept or was offline)
    // it says so, and the next film event opens it again: keep following. Anything else is the end.
    var h = d.held_watch;
    if (h && h.id === s.live.id && h.resumable) { if (!s.live.asleep) { s.live.asleep = true; await setSess({ live: s.live }); badge(); } }
    else { await watchOver(s.live.id, (h && h.id === s.live.id && h.ended_by) || "server"); s.live = null; }
  } else if (s.live && s.live.asleep) { s.live.asleep = false; await setSess({ live: s.live }); badge(); }
  // Rack alerts (a REelVIEW or a Splice is ready). The website clears them when the viewer opens the cassette.
  if (d.wire_start) startHeard(d.wire_start); else if ((await sess()).start) await setSess({ start: null });
  var alerts = Array.isArray(d.alerts) ? d.alerts.slice(0, 5) : [];
  if (alerts.length !== alertCount) { alertCount = alerts.length; badge(); }
  var cs = (await cfg()).consent;
  if (!cs || Date.now() - cs.at > 300000 || (cs.complete === false && Date.now() - cs.at > 15000)) { await checkConsent(); cs = (await cfg()).consent; }
  statusCache = { at: Date.now(), d: { signedIn: true, consent: !(cs && cs.complete === false), who: c.who, name: c.name, server: base(c), site: siteBase(c), devices: d.devices, watch: d.current_watch, live: s.live, alerts: alerts } };
  return statusCache.d;
}

// This extension's own id (Dec 14 2026). Kept across sign-outs, so signing in again replaces its older sign-in on the
// server instead of listing "Browser extension" twice in Profile.
async function installId() {
  var o = await chrome.storage.local.get({ install: "" });
  if (o.install) return o.install;
  var id = "ext:" + Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(12)), function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
  await chrome.storage.local.set({ install: id });
  return id;
}

function label() {
  var p = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || "";
  return "Chrome on " + (/win/i.test(p) ? "Windows" : /mac/i.test(p) ? "Mac" : /cros/i.test(p) ? "ChromeOS" : /linux/i.test(p) ? "Linux" : "computer");
}

// The last few service worker problems, for "Report a bug" in the popup (never tokens or page addresses)
async function noteProblem(kind, message, detail) {
  try {
    var o = await chrome.storage.session.get({ problems: [] }), ps = o.problems || [];
    ps.push({ kind: kind, message: String(message || "").slice(0, 300), detail: String(detail || "").slice(0, 120), at: Date.now() });
    await chrome.storage.session.set({ problems: ps.slice(-8) });
  } catch (x) {}
}
if (typeof self !== "undefined" && self.addEventListener) self.addEventListener("error", function (e) { noteProblem("worker", e.message, (e.filename || "").split("/").pop() + ":" + (e.lineno || "")); });
if (typeof self !== "undefined" && self.addEventListener) self.addEventListener("unhandledrejection", function (e) { noteProblem("worker", e.reason && (e.reason.message || String(e.reason)), "promise"); });

// ---------- one route for WIRE up (APP-29) ----------
// Where each service's own search lives. The extension opens the search for the film's name: it cannot know the
// film's page on a service, and it never signs in or presses play. (Addresses as of Dec 2026; a service that moves
// its search still lands on its own site.)
var FIND = {
  netflix: "https://www.netflix.com/search?q=", prime: "https://www.primevideo.com/search/?phrase=", disney: "https://www.disneyplus.com/browse/search?q=",
  max: "https://play.max.com/search?q=", hulu: "https://www.hulu.com/search?q=", appletv: "https://tv.apple.com/search?term=",
  youtube: "https://www.youtube.com/results?search_query=", hotstar: "https://www.hotstar.com/in/explore?search_query=", mubi: "https://mubi.com/en/search/films?query=",
  crunchyroll: "https://www.crunchyroll.com/search?q=", peacock: "https://www.peacocktv.com/watch/search?q=", paramount: "https://www.paramountplus.com/search/?q=",
  googleplay: "https://play.google.com/store/search?c=movies&q="
};
// the service as the ticket names it ("Amazon Prime Video", "Disney Plus", "Apple TV Plus") to this list's id
function siteOf(name) {
  var n = String(name || "").toLowerCase().replace(/[^a-z0-9+]+/g, " ").trim(); if (!n) return "";
  var keys = [["netflix", "netflix"], ["prime", "prime"], ["amazon", "prime"], ["disney", "disney"], ["hbo", "max"], ["max", "max"], ["hulu", "hulu"], ["apple", "appletv"], ["youtube", "youtube"], ["google play", "googleplay"],
    ["hotstar", "hotstar"], ["mubi", "mubi"], ["crunchyroll", "crunchyroll"], ["peacock", "peacock"], ["paramount", "paramount"]];
  for (var i = 0; i < keys.length; i++) if ((" " + n + " ").indexOf(" " + keys[i][0] + " ") >= 0 || n.indexOf(keys[i][0]) === 0) return keys[i][1];
  return "";
}
async function ownSite(sender) {
  var c = await cfg(), o = ""; try { o = new URL(sender.url).origin; } catch (e) {}
  if (!o || (o !== new URL(base(c)).origin && o !== new URL(siteBase(c)).origin)) throw new Error("This page is not your Scenapse server.");
}
async function tellSeen(seen, extra) {
  var body = { title: (seen && seen.title) || "", service: (seen && seen.service) || "", open: !!seen };
  if (extra) for (var k in extra) body[k] = extra[k];
  try { return await api("/api/wire/start/seen", { body: body }); } catch (e) { return null; }
}
// is the film we remember still open? A closed tab, or one that moved on long ago, is forgotten.
async function seenNow() {
  var s = await sess(), x = s.seen; if (!x || !x.tab) return null;
  try { await chrome.tabs.get(x.tab); } catch (e) { await setSess({ seen: null }); return null; }
  return x;
}
var startTimer = null, startBusy = false;
function startHeard(st) { setSess({ start: st }).then(function () { if (!startTimer) startTimer = setTimeout(startLoop, 50); }); }
// While a pressed WIRE up waits, ask every 3 seconds (the 30 second ping is too slow for "Open it in Chrome").
async function startLoop() {
  startTimer = null;
  var v = await startPull(false);
  if (v && v.start && !v.done) startTimer = setTimeout(startLoop, 3000);
}
async function startPull(fromSite) {
  if (startBusy) return { busy: true }; startBusy = true;
  try {
    var c = await cfg(); if (!c.token) return { signedIn: false };
    var seen = await seenNow(), v;
    try { v = seen ? await tellSeen(seen) : await api("/api/wire/start"); } catch (e) { return { error: e.message }; }
    if (!v || !v.start || v.done) { await setSess({ start: null }); return v || {}; }
    await setSess({ start: v.start });
    if (v.start.open_asked && !v.start.opened && !v.start.cant_open) {
      if (seen && v.film && v.film.match) v = await tellSeen(seen, { opened: true }) || v;      // already open: nothing to open
      else {
        var id = siteOf(v.start.service), u = id && FIND[id];
        // Continue on an unfinished cassette: the film's own page, where the Watch was left (EXT-22)
        if (/^https:\/\//.test(v.start.url || "")) { await chrome.tabs.create({ url: v.start.url, active: true }); v = await tellSeen(seen, { opened: true }) || v; }
        else if (!u) v = await tellSeen(seen, { cant_open: true }) || v;
        else { await chrome.tabs.create({ url: u + encodeURIComponent(v.start.title), active: true }); v = await tellSeen(seen, { opened: true }) || v; }
      }
    }
    // the film is open and waiting at its question: hand it the choices, so it asks nothing twice
    if (seen && v.film && v.film.match && !v.watch) chrome.tabs.sendMessage(seen.tab, { scenapseStart: v.start }).catch(function () {});
    if (fromSite && !startTimer) startTimer = setTimeout(startLoop, 3000);
    return v;
  } finally { startBusy = false; }
}

var handlers = {
  // Report a bug in the popup: where to send it, as whom, and what went wrong lately in the worker
  bugInfo: async function () { var c = await cfg(), o = await chrome.storage.session.get({ problems: [] }); return { server: base(c), token: c.token || "", problems: o.problems || [] }; },
  status: function (m) { return status(m.force); },
  config: async function () { var c = await cfg(); return { server: base(c), site: siteBase(c), v3: c.v3 || V3, minMinutes: c.minMinutes, signedIn: !!c.token, who: c.who, name: c.name, lights: !!c.lights, consent: !(c.consent && c.consent.complete === false) }; },
  setLights: async function (m) { await chrome.storage.local.set({ lights: !!m.on }); return { ok: true }; },
  // the Rack: what one Watch recorded so far, for the popup's detail view
  summary: function (m) { return api("/api/watches/" + encodeURIComponent(+m.id) + "/summary"); },
  // Pause or resume WIREing: the film plays on, readings in between are left out. From the chip or the popup.
  wire: async function (m) {
    var s = await sess(); if (!s.live) return { ok: false };
    s.live.wireOff = !!m.off; await setSess({ live: s.live }); badge();
    await post("/api/watches/" + s.live.id + "/signals", { items: [{ kind: m.off ? "wire_pause" : "wire_resume", wall_ms: await serverNow(m.wall_ms), media_s: m.media_s == null ? null : m.media_s, seq: await nextSig() }],
      clock: { offset_ms: s.offset || 0, rtt_ms: s.offsetRtt || null } });
    if (s.live.tab) chrome.tabs.sendMessage(s.live.tab, { scenapseWire: !!m.off }).catch(function () {});
    statusCache = { at: 0, d: null };
    return { ok: true, off: !!m.off };
  },
  stopFromPopup: async function () {
    var s = await sess(); if (!s.live) return { ok: false };
    // the film tab ends it, so the end event carries the film position; if that tab is gone, or its script
    // is no longer following this Watch (page reloaded or moved on), it does not answer and the Watch ends here
    if (s.live.tab) { try { var r = await chrome.tabs.sendMessage(s.live.tab, { scenapseStop: true }); if (r && r.ended) return { ok: true }; } catch (e) {} }
    return handlers.ev({ kind: "end", wall_ms: Date.now() });
  },

  // sign-in handoff: the /connect page gives the bridge a one-time code
  claim: async function (m, sender) {
    var c = await cfg();
    var origin = new URL(sender.url).origin;
    if (origin !== new URL(base(c)).origin && origin !== new URL(siteBase(c)).origin) throw new Error("This page is not your Scenapse server.");
    var d = await api("/api/ext/claim", { body: { code: m.code, label: label(), install: await installId() }, noAuth: true });
    // ViewerName (V3's name for it); older servers still send watcher_name
    var viewerName = d.viewer.viewer_name || d.viewer.watcher_name || "";
    await chrome.storage.local.set({ token: d.token, who: viewerName, name: d.viewer.name, acct: null });
    pullSites().catch(function () {});
    statusCache = { at: 0, d: null }; badge(); syncClock(); flush();
    await checkConsent();
    chrome.runtime.sendMessage({ scenapseSignedIn: true }).catch(function () {});
    return { ok: true, who: viewerName };
  },
  openConnect: async function (m) {
    var c = await cfg();
    await chrome.storage.local.set({ server: m.server || c.server });
    c = await cfg();
    chrome.tabs.create({ url: base(c) + "/connect?from=extension&mode=" + (m.mode === "signup" ? "signup" : "signin") });
    return { ok: true };
  },
  signout: async function () {
    try { await api("/api/signout", { method: "POST" }); } catch (e) {}
    await chrome.storage.local.set({ token: "", who: "", name: "", consent: null, acct: null, unsent: [] }); await setSess({ live: null }); statusCache = { at: 0, d: null }; badge();
    return { ok: true };
  },
  rack: function () { return api("/api/rack?limit=9"); },
  openSite: async function (m) {
    // The website is V3, served by the same host as the server. An old preview link (old setting) has no deep links.
    var c = await cfg(), v3 = c.v3 || V3;
    if (/\/artifact\//.test(v3)) { chrome.tabs.create({ url: v3 }); return { ok: true }; }
    var p = typeof m.path === "string" && /^\/(?!\/)[\w\-./?=&#%]*$/.test(m.path) ? m.path : "/room.html";
    chrome.tabs.create({ url: v3.replace(/\/+$/, "") + p }); return { ok: true };
  },

  // the film page
  // the film's real name arrived after the Watch opened (Netflix hides it with its controls)
  retitle: async function (m) {
    var s = await sess();
    if (s.live && s.live.id === +m.id) { s.live.title = m.title; await setSess({ live: s.live }); statusCache = { at: 0, d: null }; }
    try { return await api("/api/watches/" + encodeURIComponent(+m.id) + "/title", { body: { title: m.title, film_ref: m.film_ref || null, service: m.service || "", service_id: m.service_id || "" } }); }
    catch (e) { return { ok: false, status: e.status }; }   // an older server has no rename: the Watch keeps its first name
  },
  film: function (m) { return api("/api/films/resolve", { body: { title: m.title, service: m.service, service_id: m.service_id || "", url: m.url, duration_s: m.duration_s } }); },
  // poster art for the card: fetched here so the streaming page's own rules never block it
  art: async function (m) {
    if (!m.src) return {};
    var c = await cfg(), u;
    try { u = new URL(m.src, base(c) + "/"); } catch (e) { return {}; }
    // only our own server and the film catalogue's image host: the worker never fetches for a page
    var ok = [new URL(base(c)).origin, new URL(siteBase(c)).origin, "https://image.tmdb.org"];
    if (ok.indexOf(u.origin) < 0) return {};
    try {
      var r = await fetch(u.href, { credentials: "omit", redirect: "error" }); if (!r.ok) return {};
      var b = await r.blob(); if (b.size > 900000 || !/^image\//.test(b.type)) return {};
      var buf = new Uint8Array(await b.arrayBuffer()), bin = "";
      for (var i = 0; i < buf.length; i += 32768) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 32768));
      return { data: "data:" + b.type + ";base64," + btoa(bin) };
    } catch (e) { return {}; }
  },
  // a Watch of this film the viewer left unfinished (EXT-22); an older server has no such route and answers nothing
  left: async function (m) {
    try { return await api("/api/watches/left", { body: { title: String(m.title || "").slice(0, 300), film_ref: m.film_ref || null, duration_s: m.duration_s || null } }); }
    catch (e) { return {}; }
  },
  filmPoll: function (m) { return api("/api/films/" + encodeURIComponent(m.key)); },
  // The double tap: who in this Watch (or Splice) has armed their phone, and whether the film may roll.
  go: async function () {
    var s = await sess(); if (!s.live) return { error: "No Watch" };
    try { return await api("/api/watches/" + s.live.id + "/go"); } catch (e) { return { error: e.message, status: e.status }; }
  },
  // Full screen on the phone's double tap (EXT-23). The tap is not a click in the film's tab, so the page cannot ask
  // for full screen itself: the browser window is put in full screen instead, and put back as it was afterwards.
  fullscreen: async function (m, sender) {
    try {
      var id = sender && sender.tab && sender.tab.windowId; if (id == null) return { ok: false };
      var w = await chrome.windows.get(id), s = await sess();
      if (m.ask) return { ok: true, state: w.state };
      if (m.on) {
        if (w.state === "fullscreen") return { ok: true, state: w.state, was: true };
        await setSess({ fsWas: { id: id, state: w.state } });
        await chrome.windows.update(id, { state: "fullscreen" });
        return { ok: true, state: "fullscreen" };
      }
      if (s.fsWas && s.fsWas.id === id && w.state === "fullscreen") await chrome.windows.update(id, { state: s.fsWas.state === "minimized" ? "normal" : s.fsWas.state });
      await setSess({ fsWas: null });
      return { ok: true };
    } catch (e) { return { ok: false }; }
  },
  arm: async function (m, sender) {
    // Yes, WIRE up: open the Watch now (the film is held), so the phone can see it and start.
    if (!(sender && sender.url && sender.url.indexOf(OWN) === 0) && await otherTab(await sess(), sender)) { var b = new Error("A film is already WIREd in another tab."); b.status = 409; b.code = "busy_elsewhere"; throw b; }
    syncClock();
    // no Watch until the needed consent is in; check again first, the viewer may have just finished it
    var cs = (await cfg()).consent;
    if (cs && cs.complete === false && !(await checkConsent())) throw consentErr();
    var w;
    try { w = await api("/api/watches", { body: { title: m.title, url: m.url, service: m.service, duration_s: m.duration_s, media_s: m.media_s,
      wall_ms: await serverNow(m.wall_ms), mode: "streaming", screen: "browser", identified_by: "extension", film_ref: m.film_ref || null,
      continue_id: m.continue_id || undefined } }); }
    catch (e) { if (e.code === "consent_needed") { await chrome.storage.local.set({ consent: { complete: false, at: Date.now() } }); statusCache = { at: 0, d: null }; } throw e; }
    await api("/api/watches/" + w.id + "/events", { body: await stamp({ kind: "pause", media_s: m.media_s, wall_ms: await serverNow(m.wall_ms) + 1, source: "extension" }) });
    var live = { id: w.id, tab: sender.tab && sender.tab.id, title: m.title, key: m.key, service: m.service, playing: false, armed: true };
    await setSess({ live: live }); statusCache = { at: 0, d: null }; badge();
    return { ok: true, watch: w };
  },
  ev: async function (m) {
    var s = await sess(); if (!s.live) return { ok: false, over: true };   // no Watch here any more: the film page stops following
    if (["start", "play", "resume", "pause", "stall", "seek", "sync", "end"].indexOf(m.kind) < 0) return { ok: false };
    var body = { kind: m.kind === "start" ? "play" : m.kind, media_s: m.media_s, wall_ms: await serverNow(m.wall_ms), from_s: m.from_s, rate: m.rate, source: "extension" };
    if (m.kind === "play" || m.kind === "resume" || m.kind === "start") s.live.playing = true, s.live.armed = false;
    if (m.kind === "pause" || m.kind === "stall") s.live.playing = false;
    var id = s.live.id;
    if (m.kind === "end") s.live = null; else s.live.asleep = false;      // the film carries on: the server opens the Watch again
    await setSess({ live: s.live }); badge();
    await post("/api/watches/" + id + "/events", await stamp(body));
    return { ok: true };
  },
  sig: async function (m) {
    var s = await sess(); if (!s.live) return { ok: false };
    // each signal gets this device's next seq, so a retried batch can never be counted twice
    var items = [];
    for (var i = 0; i < m.items.length; i++) { var x = m.items[i]; x.wall_ms = await serverNow(x.wall_ms); x.seq = await nextSig(); items.push(x); }
    await post("/api/watches/" + s.live.id + "/signals", { items: items, clock: { offset_ms: s.offset || 0, rtt_ms: s.offsetRtt || null } });
    return { ok: true };
  },
  // subtitle lines the viewer had on screen, with film time: the film's own words, for the scene map
  captions: async function (m) {
    var s = await sess(); if (!s.live || !Array.isArray(m.items)) return { ok: false };
    var items = m.items.slice(0, 200).map(function (x) { return { media_s: +x.media_s || 0, text: String(x.text || "").slice(0, 300) }; }).filter(function (x) { return x.text; });
    if (items.length) await post("/api/watches/" + s.live.id + "/captions", { items: items });
    return { ok: true };
  },
  pre: async function (m) {
    var s = await sess(); if (!s.live) return { ok: false };
    await post("/api/watches/" + s.live.id + "/prewatch", { items: m.items });
    return { ok: true };
  },
  // Splice, chosen on the film card: open it on this Watch and hand back the code and its QR (the same
  // address the phone app shows). Just me, chosen again before anyone has joined, takes it back.
  splice: async function () {
    var s = await sess(); if (!s.live) return { error: "No Watch" };
    try {
      var sp = await api("/api/splices", { body: { watch_id: s.live.id } });
      var q = qrcode(0, "M"); q.addData(base(await cfg()) + sp.join_path); q.make();
      var n = q.getModuleCount(), d = [];
      for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (q.isDark(r, c)) d.push("M" + c + " " + r + "h1v1h-1z");
      return { id: sp.id, code: sp.code, n: n, path: d.join("") };
    } catch (e) { return { error: e.message, status: e.status }; }
  },
  unsplice: async function (m) {
    try { await api("/api/splices/" + m.id + "/undo", { body: {} }); return { ok: true }; }
    catch (e) { return { error: e.message, status: e.status }; }
  },
  cancel: async function (m) {
    // the viewer closed the setup before the film started: end the empty Watch
    var s = await sess(); if (!s.live) return { ok: true };
    var id = s.live.id; await setSess({ live: null }); badge();
    await post("/api/watches/" + id + "/events", await stamp({ kind: "end", wall_ms: await serverNow(), source: "extension" }));
    return { ok: true };
  },
  stop: async function () { return handlers.ev({ kind: "end", wall_ms: Date.now() }); },
  // only the tab that holds the Watch may pick it up after a reload; another tab may once that tab is gone
  live: async function (m, sender) { var s = await sess(); return { live: s.live, here: s.live ? !(await otherTab(s, sender)) : null }; },
  // one Watch at a time: a film in another tab is not asked about while this one is WIREd
  busy: async function (m, sender) { var s = await sess(); return { busy: await otherTab(s, sender) }; },
  // a player in its own frame reads the tab's address and title (the film's id and name are there)
  top: async function (m, sender) { return topOf(sender) || {}; },
  // a press on the page around a player in a frame (EXT-25): told to that tab's frames, so the held film knows it was his
  touch: async function (m, sender) { if (sender && sender.tab) chrome.tabs.sendMessage(sender.tab.id, { scenapseTouch: true }).catch(function () {}); return {}; },

  // The film script found the page's player in a frame from another address. When that address is not allowed
  // yet, this tab's icon gets a mark; the popup's "Allow this page's player" takes it off.
  playerFrame: async function (m, sender) {
    var k = await frameNeed(m, sender); if (!k) return { ok: false };
    if (!k.fr.length) return { ok: true, allowed: true };
    if (await chrome.permissions.contains({ origins: k.fr })) { await frameIn(k); return { ok: true, allowed: true }; }   // allowed some other way: just use it
    try { chrome.action.setBadgeText({ tabId: k.tab.id, text: "!" }); chrome.action.setBadgeBackgroundColor({ tabId: k.tab.id, color: "#B5481F" }); } catch (e) {}
    // found from inside a frame (a player two frames deep): the page on top is the one that can ask
    if (sender.frameId) { try { chrome.tabs.sendMessage(k.tab.id, { scenapseFrame: k.host }, { frameId: 0 }, function () { void chrome.runtime.lastError; }); } catch (e) {} }
    return { ok: true, allowed: false };
  },
  // "Allow the player?" was answered Yes on the page: Chrome's own question for that one address, asked while the
  // click still counts as the viewer's. Allowed, the address is kept on the site's entry and the script goes in.
  allowFrame: function (m, sender) {
    // Chrome's question goes out first, before anything is awaited, or the click no longer counts
    var host = String(m.host || "").toLowerCase(); if (!/^[a-z0-9.-]+$/.test(host)) return Promise.resolve({ ok: false });
    var asked = chrome.permissions.request({ origins: siteScope(host).matches });
    return asked.then(function (ok) {
      if (!ok) return { ok: true, allowed: false };
      return setSess({ yes: { tab: sender && sender.tab && sender.tab.id, at: Date.now() } }).then(function () { return allowDone(m, sender); });
    }, function (e) { return { ok: false, error: String(e && e.message || e) }; });
  },
  yesTaken: async function () { await setSess({ yes: null }); return { ok: true }; },
  siteFor: async function (m, sender) {
    // The film script only wakes up when the TAB is on a switched-on streaming site. A script in a frame
    // (a YouTube embed on a blog, a player on a sibling host) stays asleep unless the page around it is one
    // of those sites too, so no other website is ever touched.
    var c = await cfg(), all = SITES.concat(c.custom), on = all.filter(function (s) { return c.sites.indexOf(s.id) >= 0; });
    var here = null, top = null;
    try { here = new URL(m.url).hostname; } catch (e) {}
    // a frame with no address of its own (about:blank, srcdoc, blob:) belongs to the page that made it
    if (!here && sender && sender.origin) { try { here = new URL(sender.origin).hostname; } catch (e) {} }
    try { top = new URL(sender && sender.tab && sender.tab.url ? sender.tab.url : m.url).hostname; } catch (e) {}
    // a site added as one page (EXT-19) counts only while the tab is on that page
    var topUrl = sender && sender.tab && sender.tab.url ? sender.tab.url : m.url;
    on = on.filter(function (s) { return siteCovers(s, topUrl); });
    var hit = here && top ? on.find(function (s) { return hostMatches(here, s.matches) && hostMatches(top, s.matches); }) : null;
    if (!hit && here && top && sender && sender.frameId) {
      // a player in a frame: the tab must be on a switched-on site; the frame's host is that site's own player host
      // (kept on the entry as "frames"), or another switched-on site
      var tops = on.filter(function (s) { return hostMatches(top, s.matches); });
      hit = tops.find(function (s) { return hostMatches(here, s.frames || []); }) || (tops.length && on.find(function (s) { return hostMatches(here, s.matches); })) || null;
    }
    // one page of a service on the list still reads its title and id the way that service needs
    if (hit && hit.page) { var base = SITES.find(function (s) { return hostMatches(top, s.matches); }); if (base) hit = Object.assign({}, base, { id: hit.id, page: hit.page }); }
    // the viewer said Yes on the page's pill before this player frame could be read (allowFrame): the frame carries it on
    var yes = false;
    if (hit && sender && sender.frameId && sender.tab) { var y = (await sess()).yes; yes = !!(y && y.tab === sender.tab.id && Date.now() - y.at < 120000); }
    return { site: hit || null, minMinutes: c.minMinutes, signedIn: !!c.token, top: topOf(sender), yes: yes };
  },

  // ---- one route for WIRE up (APP-29): the press on a cassette, on the website or the phone, reaches here ----
  // the film script found a film in its tab (or its name arrived): remember it, and say whether a pressed WIRE up waits
  filmSeen: async function (m, sender) {
    var seen = { tab: sender && sender.tab && sender.tab.id, title: String(m.title || "").slice(0, 200), service: String(m.service || "").slice(0, 80), at: Date.now() };
    await setSess({ seen: seen });
    var s = await sess(); if (!s.start) return {};
    var v = await tellSeen(seen);
    return v && v.start && v.film && v.film.match ? { start: v.start } : {};
  },
  // the Scenapse website in this browser pressed WIRE up, or one of its two keys: no waiting for the next ping
  startNow: async function (m, sender) { await ownSite(sender); return startPull(true); },
  startGoto: async function (m, sender) {
    await ownSite(sender);
    var s = await sess(); if (!s.seen || !s.seen.tab) return { ok: false };
    try { var t = await chrome.tabs.update(s.seen.tab, { active: true }); await chrome.windows.update(t.windowId, { focused: true }); return { ok: true }; } catch (e) { return { ok: false }; }
  },

  // streaming list
  sites: async function (m) {
    // the list follows the account (EXT-20): look once when the popup opens, never keep it waiting on a slow line
    if (m && m.fresh) { try { await Promise.race([pullSites(), new Promise(function (r) { setTimeout(r, 2500); })]); } catch (e) {} }
    var c = await cfg(), a = c.acct || { on: [], custom: [] };
    // on in the account, not yet in this browser: shown in the list, one tap (Chrome's own question) switches each on
    // (a site switched off here while offline is not offered back before that change has been sent)
    var waiting = a.on.filter(function (id) { return c.sites.indexOf(id) < 0 && !(c.unsent || []).some(function (x) { return x.id === id && !x.on; }); });
    return { sites: SITES, on: c.sites, custom: c.custom, minMinutes: c.minMinutes, waiting: waiting,
      account: a.custom.filter(function (x) { return waiting.indexOf(x.id) >= 0 && !c.custom.some(function (y) { return y.id === x.id; }); }) };
  },
  setSite: async function (m) {
    var before = (await cfg()).sites.slice();
    await applySite(m.id, m.on, m.custom);
    await pushSites(before);
    return handlers.sites();
  },
  setMin: async function (m) {
    var n = Math.max(1, Math.min(60, +m.minMinutes || 10));
    await chrome.storage.local.set({ minMinutes: n });
    try { await keepAcct(await api("/api/me/sites", { body: { set: [], min_minutes: n } })); } catch (e) {}
    return { ok: true };
  }
};

// Handlers that read and write the live Watch or the outbox run one at a time, in arrival order,
// so two quick events (a seek and the play after it) can never overwrite each other.
var SERIAL = { playerFrame: 1, arm: 1, retitle: 1, ev: 1, sig: 1, pre: 1, cancel: 1, stop: 1, claim: 1, signout: 1, setSite: 1, wire: 1, stopFromPopup: 1 };
var chain = Promise.resolve();
// Sign-in, sign-out and settings only answer the extension's own pages (popup, welcome), never a
// content script running inside a streaming page.
var PRIVATE = { bugInfo: 1, openConnect: 1, signout: 1, setSite: 1, setMin: 1, config: 1, sites: 1, rack: 1, summary: 1, setLights: 1, stopFromPopup: 1 };
var OWN = chrome.runtime.getURL("");
// Is the live Watch held by a different tab that is still open? Then a content script in this tab must not
// write to it (two films WIREd at once would mix their clocks into one Watch).
async function otherTab(s, sender) {
  if (!s || !s.live || !s.live.tab || !sender || !sender.tab || sender.tab.id === s.live.tab) return false;
  try { await chrome.tabs.get(s.live.tab); return true; } catch (e) { return false; }
}
function topOf(sender) { return sender && sender.frameId && sender.tab ? { url: sender.tab.url || "", title: sender.tab.title || "" } : null; }
var TAB_BOUND = { ev: 1, sig: 1, captions: 1, pre: 1, cancel: 1, wire: 1, retitle: 1, go: 1, stop: 1, splice: 1, unsplice: 1 };
chrome.runtime.onMessage.addListener(function (m, sender, reply) {
  if (!m || !m.sc || !handlers[m.sc]) return;
  if (PRIVATE[m.sc] && !(sender && sender.url && sender.url.indexOf(OWN) === 0)) { reply({ error: "Not allowed here." }); return; }
  var run = async function () {
    if (TAB_BOUND[m.sc] && sender && sender.tab && !(sender.url && sender.url.indexOf(OWN) === 0) && await otherTab(await sess(), sender)) return { ok: false, error: "Another tab holds the Watch." };
    return handlers[m.sc](m, sender);
  };
  var p = SERIAL[m.sc] ? (chain = chain.then(run, run)) : run();
  p.then(reply, function (e) { if (!e.status || e.status >= 500) noteProblem("handler", e.message || String(e), m.sc); reply({ error: e.message || String(e), status: e.status || 0, code: e.code || "" }); });
  return true;
});

// A player frame on a site the viewer added: which entry the tab is on, and the patterns for the frame's address
// that the entry does not hold yet. Only for the viewer's own entries, never a service on the built-in list.
async function frameNeed(m, sender) {
  var tab = sender && sender.tab; if (!tab || !tab.url) return null;
  var host = String(m.host || "").toLowerCase(); if (!/^[a-z0-9.-]+$/.test(host)) return null;
  var c = await cfg(), th = ""; try { th = new URL(tab.url).hostname; } catch (e) { return null; }
  var site = c.custom.find(function (s) { return c.sites.indexOf(s.id) >= 0 && siteCovers(s, tab.url) && hostMatches(th, s.matches); });
  if (!site) return null;
  var fr = frameScope([host], site).filter(function (p) { return (site.frames || []).indexOf(p) < 0; });
  return { tab: tab, site: site, host: host, fr: fr };
}
async function allowDone(m, sender) {
  var k = await frameNeed(m, sender); if (!k) return { ok: false };
  if (k.fr.length) await frameIn(k);
  return { ok: true, allowed: true };
}
async function frameIn(k) {
  var before = (await cfg()).sites.slice();
  await applySite(k.site.id, true, { name: k.site.name, matches: k.site.matches, page: k.site.page, scripts: k.site.scripts, frames: k.fr });
  try { await pushSites(before); } catch (e) {}
  try { chrome.tabs.sendMessage(k.tab.id, { scenapseFrameOk: 1 }, { frameId: 0 }, function () { void chrome.runtime.lastError; }); } catch (e) {}
}

// ---------- which sites the film script runs on ----------
// Each service is opt-in. The popup asks Chrome for that site's permission, then the film script
// is registered for it, and added at once to tabs already open there.
async function applySite(id, on, custom) {
  var c = await cfg(), list = c.sites.slice(), cust = c.custom.slice();
  var def = SITES.find(function (s) { return s.id === id; });
  if (!def && custom) {
    def = { id: id, name: custom.name, matches: custom.matches };
    if (custom.page) { def.page = custom.page; def.scripts = custom.scripts; }
    var had = cust.find(function (x) { return x.id === id; });
    if (on && !had) cust.push(def); else if (had) def = had;
    // the host of this site's player frame, allowed by the viewer in the popup (also later, for a site already on)
    if (on && custom.frames && custom.frames.length) def.frames = (def.frames || []).concat(custom.frames.filter(function (f) { return (def.frames || []).indexOf(f) < 0; }));
  }
  if (!def) def = cust.find(function (x) { return x.id === id; });
  if (!def) throw new Error("Unknown site.");
  if (on && list.indexOf(id) < 0) list.push(id);
  if (!on) { list = list.filter(function (x) { return x !== id; }); if (!SITES.some(function (s) { return s.id === id; })) cust = cust.filter(function (x) { return x.id !== id; }); }
  // the whole site switched on: its single pages added earlier are covered now, so they leave the list
  if (on && !def.page) {
    var gone = cust.filter(function (x) { return x.page && hostMatches(x.page.host, def.matches); }).map(function (x) { return x.id; });
    cust = cust.filter(function (x) { return gone.indexOf(x.id) < 0; }); list = list.filter(function (x) { return gone.indexOf(x) < 0; });
  }
  await chrome.storage.local.set({ sites: list, custom: cust });
  await syncScripts();
  if (on) {
    var tabs = await chrome.tabs.query({ url: def.matches });
    for (var i = 0; i < tabs.length; i++) {
      if (!siteCovers(def, tabs[i].url)) continue;
      try { chrome.action.setBadgeText({ tabId: tabs[i].id, text: null }); } catch (e) { try { chrome.action.setBadgeText({ tabId: tabs[i].id, text: "" }); } catch (e2) {} }
      try { await chrome.scripting.executeScript({ target: { tabId: tabs[i].id, allFrames: true }, files: ["content/film.js"] }); } catch (e) {}
    }
  } else {
    // give back only what no other switched-on entry still needs (two pages of one site share its permission)
    var kept = SITES.concat(cust).filter(function (s) { return list.indexOf(s.id) >= 0; });
    var free = siteHosts(def).filter(function (p) {
      var h = p.split("://")[1].split("/")[0].replace(/^\*\./, "");
      return !kept.some(function (s) { return hostMatches(h, siteHosts(s)); });
    });
    if (free.length) { try { await chrome.permissions.remove({ origins: free }); } catch (e) {} }
  }
}
async function syncScripts() {
  var c = await cfg();
  var all = SITES.concat(c.custom), want = [];
  for (var i = 0; i < all.length; i++) {
    var s = all[i];
    if (c.sites.indexOf(s.id) < 0) continue;
    if (!(await chrome.permissions.contains({ origins: s.matches }))) continue;   // permission taken away in Chrome settings
    // a site added as one page gets the script on that address only (s.scripts), never on the rest of the site
    // (a page told apart only by what follows "?" or "#" has none: the tab watcher below puts the script in)
    var pats = s.page && s.scripts ? s.scripts : s.matches;
    // a frame with no address of its own (srcdoc, about:blank, blob:) gets the script too; Chrome takes that only for whole-site patterns
    var whole = pats.every(function (m) { return /^[^/]+:\/\/[^/]+\/\*$/.test(m); });
    if (pats.length) want.push({ id: "film-" + s.id, matches: pats, js: ["content/film.js"], allFrames: true, matchOriginAsFallback: whole, runAt: "document_start", persistAcrossSessions: true });
    // its player frame's host: the script loads there and stays asleep unless the tab is on this site or page (siteFor)
    if (s.frames && s.frames.length && await chrome.permissions.contains({ origins: s.frames }))
      want.push({ id: "film-" + s.id + "-frames", matches: s.frames, js: ["content/film.js"], allFrames: true, matchOriginAsFallback: true, runAt: "document_start", persistAcrossSessions: true });
  }
  var have = (await chrome.scripting.getRegisteredContentScripts()).map(function (x) { return x.id; }).filter(function (x) { return x.indexOf("film-") === 0; });
  if (have.length) await chrome.scripting.unregisterContentScripts({ ids: have });
  if (want.length) await chrome.scripting.registerContentScripts(want);
}

// ---------- the list follows the account (EXT-20) ----------
// The server keeps which sites are switched on and the sites the viewer added. A change here is sent one site at a
// time; another browser picks it up. The Chrome permission stays with each browser: a site that is on in the account
// is switched on here by itself only when this browser was already allowed it, otherwise it waits for one tap.
var lastPull = 0;
async function keepAcct(d) {
  if (!d || !Array.isArray(d.on)) return null;
  var a = { rev: d.rev || 0, on: d.on.filter(function (x) { return typeof x === "string"; }),
    custom: (d.custom || []).map(cleanSite).filter(Boolean), min: d.min_minutes || null };
  // an id that is neither on the built-in list nor a site that passed the check is not kept
  a.on = a.on.filter(function (id) { return SITES.some(function (s) { return s.id === id; }) || a.custom.some(function (x) { return x.id === id; }); });
  await chrome.storage.local.set({ acct: a });
  return a;
}
function defOf(c, id) { return SITES.find(function (s) { return s.id === id; }) || c.custom.find(function (x) { return x.id === id; }); }
function asCustom(def) { return SITES.some(function (s) { return s.id === def.id; }) ? undefined : { name: def.name, matches: def.matches, page: def.page, scripts: def.scripts, frames: def.frames }; }
// after a change made in this browser: tell the account what went on and what went off
async function pushSites(before) {
  var c = await cfg(); if (!c.token) return;
  var set = [];
  c.sites.forEach(function (id) { var d = defOf(c, id); if (d && (before.indexOf(id) < 0 || d.frames)) set.push({ id: id, on: true, custom: asCustom(d) }); });
  before.forEach(function (id) { if (c.sites.indexOf(id) < 0) set.push({ id: id, on: false }); });
  if (!set.length) return;
  await sendSites(set);
}
// One change per site goes to the account. With no connection it waits in "unsent" (the newest word per site) and
// goes first the next time the account is looked at, so a switch-off made offline is not undone by the account.
// A server that has no list (404) or refuses the change is not asked again.
async function sendSites(set) {
  var c = await cfg(), all = (c.unsent || []).filter(function (x) { return !set.some(function (y) { return y.id === x.id; }); }).concat(set);
  try {
    var d = await api("/api/me/sites", { body: { set: all } });
    await chrome.storage.local.set({ unsent: [] });
    await keepAcct(d); return d;
  } catch (e) {
    await chrome.storage.local.set({ unsent: e && e.status ? [] : all.slice(-80) });
    return null;
  }
}
async function pullSites() {
  var c = await cfg(); if (!c.token) return;
  lastPull = Date.now();
  if ((c.unsent || []).length && !(await sendSites([]))) { if (((await cfg()).unsent || []).length) return; }     // still offline: nothing is taken from the account yet
  var d; try { d = await api("/api/me/sites"); } catch (e) { return; }
  if (!d || !Array.isArray(d.on)) return;
  var known = c.acct ? c.acct.on : null, up = [], i;
  for (i = 0; i < c.sites.length; i++) {
    var id = c.sites[i];
    if (d.on.indexOf(id) >= 0) continue;
    // on here, not in the account: switched off in another browser (the account knew it), or not sent yet
    if (known && known.indexOf(id) >= 0) { try { await applySite(id, false); } catch (e) {} }
    else { var def = defOf(c, id); if (def) up.push({ id: id, on: true, custom: asCustom(def) }); }
  }
  if (up.length) { d = (await sendSites(up)) || d; }
  var a = await keepAcct(d); if (!a) return;
  c = await cfg();
  for (i = 0; i < a.on.length; i++) {
    if (c.sites.indexOf(a.on[i]) >= 0) continue;
    var s = SITES.find(function (x) { return x.id === a.on[i]; }) || a.custom.find(function (x) { return x.id === a.on[i]; });
    if (!s) continue;
    var ok = false; try { ok = await chrome.permissions.contains({ origins: s.matches }); } catch (e) {}
    if (ok) { try { await applySite(s.id, true, asCustom(s)); } catch (e) {} }
  }
  if (a.min && a.min !== c.minMinutes) await chrome.storage.local.set({ minMinutes: a.min });
}

// A site added as one page (EXT-19): some sites change films without loading a new page, so the registration above
// never fires when the viewer arrives at that page from elsewhere on the site. The tab's address is watched instead
// (Chrome shows it only for sites the viewer allowed), and the film script is put in when it becomes that page.
// The script refuses to load twice, so a normal page load is not doubled.
if (chrome.tabs.onUpdated) chrome.tabs.onUpdated.addListener(async function (tabId, ch, tab) {
  if (!(ch.url || ch.status === "complete") || !tab || !tab.url || !/^https?:/.test(tab.url)) return;
  var c = await cfg();
  var hit = c.custom.some(function (s) { return s.page && c.sites.indexOf(s.id) >= 0 && pageMatches(tab.url, s.page); });
  if (!hit) return;
  try { await chrome.scripting.executeScript({ target: { tabId: tabId, allFrames: true }, files: ["content/film.js"] }); } catch (e) {}
});

// ---------- keep checked in; retry the outbox ----------
chrome.alarms.create("tick", { periodInMinutes: 0.5 });
chrome.alarms.onAlarm.addListener(async function (a) {
  if (a.name !== "tick") return;
  var c = await cfg(); if (!c.token) return;
  try { await status(true); } catch (e) {}
  if (Date.now() - lastPull > 5 * 60 * 1000) pullSites().catch(function () {});     // what another browser changed
  flush();
  var s = await sess(); if (s.live && Date.now() - s.offsetAt > 10 * 60 * 1000) syncClock();
});
// Before 0.3.18, "Add this site" on shared hosting switched on the whole hosting service ("*.github.io",
// "*.vercel.app"): every site hosted there got the film script. Those entries are taken off; the viewer can
// add the one host again from the popup, and now it is that host alone.
async function narrowSites() {
  var c = await cfg(), bad = c.custom.filter(function (x) {
    return (x.matches || []).some(function (p) { var h = p.split("://")[1].split("/")[0]; return h === "*" || (h.indexOf("*.") === 0 && sharedHost(h.slice(2))); });
  });
  if (!bad.length) return;
  var ids = bad.map(function (x) { return x.id; });
  await chrome.storage.local.set({ custom: c.custom.filter(function (x) { return ids.indexOf(x.id) < 0; }), sites: c.sites.filter(function (x) { return ids.indexOf(x) < 0; }) });
  for (var i = 0; i < bad.length; i++) { try { await chrome.permissions.remove({ origins: bad[i].matches }); } catch (e) {} }
}
chrome.runtime.onStartup.addListener(function () { badge(); narrowSites().then(syncScripts, syncScripts).then(pullSites).catch(function () {}); });
chrome.runtime.onInstalled.addListener(function (d) {
  badge(); narrowSites().then(syncScripts, syncScripts);
  // first run: ask "sign in or create an account" in a tab, the same screen the toolbar button shows
  if (d.reason === "install") chrome.tabs.create({ url: "popup/popup.html?welcome=1" });
  // 0.3.2 moved the default from a local server to the hosted one. A copy still on the old default
  // (localhost:8000 or the old V3 preview link) follows it; the sign-in belonged to the old server, so it is cleared.
  if (d.reason === "update") chrome.storage.local.get(["server", "v3"]).then(function (c) {
    var ch = {};
    if (c.server === "http://localhost:8000") { ch.server = LIVE; ch.token = ""; ch.who = ""; ch.name = ""; }
    if (/\/artifact\//.test(c.v3 || "")) ch.v3 = LIVE;
    if (Object.keys(ch).length) chrome.storage.local.set(ch).then(function () { statusCache = { at: 0, d: null }; badge(); });
  });
});
