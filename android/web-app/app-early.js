/* Scenapse app, loaded first on every page (before the page's own scripts).
   Android WebView has no Web Speech API, so Booth's hold to talk would say "needs the Scenapse phone app"
   inside the app itself. Here the app supplies window.SpeechRecognition, backed by the phone's own
   recognizer (WireSpeech plugin). Same shape the page already uses: start(), stop(), onresult, onend. */
/* A page kept alive behind a tab (shared/tabs.js, UI-29) is a frame, and the phone answers the top page only:
   Android drops a plugin call that comes from a frame, and the iPhone shim exists in the top page alone. So a tab
   frame talks through the top page: its plugins, and its fetch and XMLHttpRequest where the app routes those through
   the phone (Android). Without this a page behind a tab could not hear the mic, see the recorder, or send anything
   to the server. This block must stay first in the file. */
(function () {
  var T = null;
  try {
    if (window.top !== window && window.name === "sc-tab" && window.top.Capacitor &&
        window.top.Capacitor.isNativePlatform && window.top.Capacitor.isNativePlatform()) T = window.top;
  } catch (e) { T = null; }
  if (!T) return;
  try { window.Capacitor = T.Capacitor; } catch (e) {}
  if (!T.CapacitorWebFetch) return;   // only where the app has replaced fetch
  try {
    window.fetch = function (input, init) {
      // an address written relative to this page stays relative to this page, and reaches the top page as plain
      // text (its own URL type is not this page's). What these pages send is text, which crosses as it is.
      if (input && typeof input === "object" && typeof input.href === "string") input = input.href;
      if (typeof input === "string") { try { input = new URL(input, document.baseURI).href; } catch (e) {} }
      return T.fetch(input, init);
    };
    window.XMLHttpRequest = T.XMLHttpRequest;
  } catch (e) {}
})();

(function () {
  var C = window.Capacitor;
  if (!C || !C.isNativePlatform || !C.isNativePlatform()) return;
  var P = C.Plugins && C.Plugins.WireSpeech;
  // WebView defines webkitSpeechRecognition but it never hears anything there, so the app always supplies its own.
  if (!P) return;
  var live = null; // one recognizer at a time, like the phone's
  var subscribed = false;
  function listen() {
    if (subscribed) return;
    subscribed = true;
    P.addListener("result", function (d) {
      if (!live || !d || !d.text) return;
      var alt = [{ transcript: d.text, confidence: 1 }]; alt.isFinal = true;
      if (live.onresult) live.onresult({ results: [alt], resultIndex: 0 });
    });
    P.addListener("error", function (d) {
      if (live && live.onerror) live.onerror({ error: (d && d.code) || "error", message: d && d.message });
    });
    P.addListener("end", function () {
      var r = live; live = null;
      if (r && r.onend) r.onend({});
    });
  }
  function SR() { this.lang = "en-US"; this.interimResults = false; this.continuous = false; this.maxAlternatives = 1; }
  // Voice consent (consent step, Dec 8): the microphone is never asked for unless the viewer said yes to voice.
  // app-record.html keeps the latest answer in localStorage "scenapse-consent"; no record = not asked yet.
  function voiceOk() { try { var c = JSON.parse(localStorage.getItem("scenapse-consent") || "null"); return !c || c.voice !== false; } catch (e) { return true; } }
  SR.prototype.start = function () {
    if (live) throw new Error("already started");
    if (!voiceOk()) {
      var me = this;
      setTimeout(function () {
        if (me.onerror) me.onerror({ error: "not-allowed", message: "Voice is off. Turn it on in Settings, Account and data." });
        if (me.onend) me.onend({});
      }, 0);
      return;
    }
    listen(); live = this;
    P.start({ lang: this.lang || "en-US" }).catch(function () { var r = live; live = null; if (r && r.onend) r.onend({}); });
  };
  SR.prototype.stop = function () { P.stop().catch(function () { }); };
  SR.prototype.abort = function () { P.abort().catch(function () { }); };
  window.SpeechRecognition = window.webkitSpeechRecognition = SR;
})();

/* The website sign-in for the V3 pages inside the app (Dec 7, tightened Dec 8). The phone token is write-only,
   so the app trades it for a web token: POST /api/app/web-token -> { token, idle_ms, expires_ms }. The server
   keeps ONE web token per phone sign-in (asking again ends the previous one), lives at most an hour, and drops
   it at sign-out. So: only the top window ever asks (frames borrow the top's ScenapseApp), a fresh one is asked
   on every app start (sessionStorage dies with the web view), again 5 minutes before it expires, and on a 401
   (pages call ScenapseApp.refreshWebToken()). A 401 that lands just after another page refreshed takes the new
   token instead of asking again, so two pages never knock each other's token out. Never on disk. */
(function () {
  var C = window.Capacitor;
  if (!C || !C.isNativePlatform || !C.isNativePlatform()) return;
  try {
    if (window.top !== window && window.top.ScenapseApp && window.top.ScenapseApp.refreshWebToken) {
      window.ScenapseApp = window.top.ScenapseApp;    // same origin: one token, one refresher
      return;
    }
  } catch (e) {}
  var A = {}; try { A = JSON.parse(localStorage.getItem("scenapse-app") || "{}"); } catch (e) {}
  var server = (A.server || "").replace(/\/+$/, "");
  var KEY = "scenapse-web-token", SKEY = "scenapse-web-server", XKEY = "scenapse-web-exp", AKEY = "scenapse-web-at";
  var inflight = null, timer = null;
  function get(k) { try { return sessionStorage.getItem(k) || ""; } catch (e) { return ""; } }
  function put(t, exp) {
    try {
      if (t) {
        sessionStorage.setItem(KEY, t); sessionStorage.setItem(SKEY, server);
        sessionStorage.setItem(XKEY, String(exp || 0)); sessionStorage.setItem(AKEY, String(Date.now()));
      } else { [KEY, SKEY, XKEY, AKEY].forEach(function (k) { sessionStorage.removeItem(k); }); }
    } catch (e) {}
    clearTimeout(timer);
    if (t) {   // ask again 5 minutes before the hour runs out (the server's clock gives the length, not the moment)
      var left = exp ? exp - Date.now() : 55 * 60000;
      timer = setTimeout(function () { refresh(true); }, Math.max(30000, left - 5 * 60000));
    }
    try { window.dispatchEvent(new CustomEvent("scenapse-web-token", { detail: { token: t || "", server: t ? server : "" } })); } catch (e) {}
    return t || "";
  }
  // Everything this account left in the web view goes with its sign-in (Dec 14 2026): the saved Rack
  // ("scenapse-live:<server>", shared/live.js), the voice answer and the history import kept for this tab. Otherwise the
  // next account to sign in on this phone saw the last one's Rack, name and photo until the server answered.
  function forget() {
    try {
      for (var i = localStorage.length - 1; i >= 0; i--) { var k = localStorage.key(i); if (k && k.indexOf("scenapse-live:") === 0) localStorage.removeItem(k); }
      localStorage.removeItem("scenapse-consent"); sessionStorage.removeItem("scenapse-history"); sessionStorage.removeItem("scenapse-live-once");
    } catch (e) {}
  }
  // The phone's own sign-in was ended somewhere else (Profile > Signed in on > Sign out, a password reset, the account
  // deleted): the server answers 401. The app then shows its sign-in screen instead of a Room that can no longer
  // load anything. Never over the recorder, and never while a Watch is recording.
  function revoked() {
    if (window.top !== window || /app-record\.html$/.test(location.pathname)) return;
    var R0 = C.Plugins && C.Plugins.WireRecorder;
    var on = R0 && R0.status ? R0.status().then(function (st) { return !!(st && st.on); }, function () { return false; }) : Promise.resolve(false);
    on.then(function (rec) {
      if (rec) return;
      try { localStorage.setItem("scenapse-app", JSON.stringify({ server: A.server || server })); } catch (e) {}
      if (R0 && R0.pushOff) R0.pushOff().catch(function () {});   // no wakes for an account that is no longer on this phone
      A = {}; forget();
      window.location.replace("app-welcome.html#signin");
    });
  }
  function refresh(force) {
    if (!A.token || !server) return Promise.resolve(put(""));
    if (inflight) return inflight;
    var at = +get(AKEY) || 0, have = get(KEY);
    if (!force && have && Date.now() - at < 10000) return Promise.resolve(have);   // someone just refreshed
    var asked = Date.now();
    inflight = fetch(server + "/api/app/web-token", { method: "POST", headers: { Authorization: "Bearer " + A.token } })
      .then(function (r) { if (r.status === 401) { revoked(); return null; } return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d || !d.token) return put("");
        var life = d.idle_ms || 3600000;   // expires_ms is the server's clock: use it only as a length from now
        if (d.expires_ms && d.server_ms) life = Math.min(life, d.expires_ms - d.server_ms);
        return put(d.token, asked + life);
      })
      .catch(function () { return put(""); })
      .then(function (t) { inflight = null; return t; });
    return inflight;
  }
  var R = C.Plugins && C.Plugins.WireRecorder;
  window.ScenapseApp = {
    server: server,
    webToken: function () { return get(KEY); },
    refreshWebToken: function () { return refresh(false); },
    // Sign the phone out (Profile sheet, Dec 8): the server forgets the phone token, the app forgets it too and goes
    // back to its own sign-in screen. Refused while a Watch is recording (same as iOS), so nothing is cut short.
    signOut: function () {
      var a = {}; try { a = JSON.parse(localStorage.getItem("scenapse-app") || "{}"); } catch (e) {}
      var srv = (a.server || server).replace(/\/+$/, ""), tok = a.token || A.token;
      var on = R && R.status ? R.status().then(function (st) { return !!(st && st.on); }, function () { return false; }) : Promise.resolve(false);
      return on.then(function (rec) {
        if (rec) throw new Error("Scenapse is recording a Watch. End it first, then sign out.");
      var bye = tok && srv ? fetch(srv + "/api/signout", { method: "POST", headers: { Authorization: "Bearer " + tok } }).catch(function () {}) : Promise.resolve();
      return bye.then(function () {
        try { localStorage.setItem("scenapse-app", JSON.stringify({ server: a.server || server })); } catch (e) {}
        if (R && R.pushOff) R.pushOff().catch(function () {});
        A = {}; put(""); forget();
        window.location.replace("app-welcome.html#signin");
      });
      });
    }
  };
  // Open a page in the phone's own browser, not in the app (needs an APK with WireRecorder.openExternal; older
  // ones leave it undefined so the page shows its Copy link instead). https only.
  if (R && typeof R.openExternal === "function") window.ScenapseApp.openExternal = function (url) {
    if (!/^https:\/\//i.test(String(url || ""))) return Promise.reject(new Error("https links only"));
    return R.openExternal({ url: String(url) });
  };
  // A phone signed in to a different server (or signed out) must not reuse an old web token.
  var have = get(KEY), haveSrv = get(SKEY), exp = +get(XKEY) || 0;
  // Cold start (Dec 12): name the server at once, before the page scripts run. shared/live.js keys its saved Rack by
  // this server; without it the first page drew the samples, then reloaded itself once the sign-in arrived.
  if (A.token && server && !haveSrv) { try { sessionStorage.setItem(SKEY, server); } catch (e) {} }
  if (!A.token) put("");
  else if (!have || haveSrv !== server || (exp && exp - Date.now() < 5 * 60000)) refresh(true);
  else put(have, exp);   // a page load inside the same app run: keep it, re-arm the timer
})();

/* "Report a bug" (Dec 8): the sheet (shared/bugreport.js) reads window.scBugInfo for what a page cannot know.
   Set now so it is there before the screens load; the native details fill in a moment later. */
(function () {
  var C = window.Capacitor;
  if (!C || !C.isNativePlatform || !C.isNativePlatform()) return;
  var I = window.scBugInfo = window.scBugInfo || {};
  I.surface = "android";
  var R = C.Plugins && C.Plugins.WireRecorder, app = "", screens = "";
  function ver() { I.version = "app " + (app || "?") + (screens ? ", screens " + screens : ""); }
  ver();
  if (R && R.appInfo) R.appInfo().then(function (a) {
    if (a.device) I.device = a.device;
    if (a.os) I.os = a.os;
    // builds from Dec 13 2026 are named "1.0 (2026121306)": the code is already in the name, so it is not added twice
    var n = String(a.versionName || "?"), c = String(a.versionCode || "?");
    app = n.indexOf(c) >= 0 ? n : n + " (" + c + ")"; ver();
  }).catch(function () {});
  try {
    fetch("bundle-version.txt").then(function (r) { return r.ok ? r.text() : ""; })
      .then(function (t) { t = (t || "").trim(); if (/^\d{1,20}$/.test(t)) { screens = t; ver(); } }).catch(function () {});
  } catch (e) {}
})();

/* "Update available" (Santhosh, Dec 10). Pages update themselves (live bundle). The app itself can't, so on open the
   top window asks the server which app build is current: GET <server>/api/app/latest ->
   { android: { version_code, version_name, url } }. When this app's versionCode is lower, a slim bar offers
   "Update available / A newer Scenapse app is out." with Get it (opens <server>/get/android in the phone's
   browser) and an X that hides it for a day (wording agreed with the iOS app). Asked at most every 6 hours. Old servers (404) and old APKs (no appInfo) show nothing. */
(function () {
  var C = window.Capacitor;
  if (!C || !C.isNativePlatform || !C.isNativePlatform() || window.top !== window) return;
  var R = C.Plugins && C.Plugins.WireRecorder;
  if (!R || !R.appInfo || !R.openExternal) return;
  if (/app-record\.html$/.test(location.pathname)) return;          // never over the recorder
  var A = {}; try { A = JSON.parse(localStorage.getItem("scenapse-app") || "{}"); } catch (e) {}
  var srv = String(A.server || window.SCENAPSE_SERVER || "").replace(/\/+$/, "");
  if (!/^https:\/\//.test(srv)) return;
  var K = "scenapse-update", st = {}; try { st = JSON.parse(localStorage.getItem(K) || "{}") || {}; } catch (e) {}
  var now = Date.now();
  if (st.later && now < st.later) return;
  function show(L) {
    if (document.getElementById("sc-upd")) return;
    var b = document.createElement("div"); b.id = "sc-upd"; b.setAttribute("role", "status");
    b.style.cssText = "position:fixed;left:12px;right:12px;bottom:calc(env(safe-area-inset-bottom) + 12px);z-index:99999;display:flex;align-items:center;gap:10px;" +
      "padding:10px 12px 10px 16px;border-radius:16px;background:#1C0E11;color:#F3E3E0;border:1px solid rgba(243,227,224,.18);box-shadow:0 8px 30px rgba(0,0,0,.45);font:500 15px/1.3 system-ui,sans-serif";
    var t = document.createElement("span"); t.style.flex = "1";
    var t1 = document.createElement("b"); t1.textContent = "Update available"; t1.style.display = "block";
    var t2 = document.createElement("small"); t2.textContent = "A newer Scenapse app is out."; t2.style.cssText = "display:block;opacity:.7;font-size:13px";
    t.appendChild(t1); t.appendChild(t2);
    var go = document.createElement("button"); go.type = "button"; go.textContent = "Get it";
    go.style.cssText = "border:0;border-radius:999px;padding:9px 16px;background:#C8283E;color:#F3E3E0;font:600 15px system-ui,sans-serif";
    var no = document.createElement("button"); no.type = "button"; no.textContent = "\u00d7"; no.setAttribute("aria-label", "Dismiss");
    no.style.cssText = "border:0;background:none;color:rgba(243,227,224,.7);font:400 24px/1 system-ui,sans-serif;padding:6px 8px";
    go.onclick = function () { var u = "/get/android"; if (u.charAt(0) === "/") u = srv + u; R.openExternal({ url: u }).catch(function () {}); };
    no.onclick = function () { st.later = Date.now() + 24 * 3600e3; try { localStorage.setItem(K, JSON.stringify(st)); } catch (e) {} b.remove(); };
    b.appendChild(t); b.appendChild(go); b.appendChild(no);
    (document.body || document.documentElement).appendChild(b);
  }
  function check(L, mine) { if (L && +L.version_code > +mine) { if (document.body) show(L); else document.addEventListener("DOMContentLoaded", function () { show(L); }); } }
  R.appInfo().then(function (a) {
    var mine = +a.versionCode || 0;
    if (st.L && now - (st.at || 0) < 6 * 3600e3) return check(st.L, mine);
    // Second trigger (agreed with iOS): the live screens need native code this app lacks (min_native above
    // LiveUpdate.NATIVE_LEVEL, 1 in this build).
    var NATIVE = 1;
    var man = fetch(srv + "/app-bundle/android/manifest.txt", { headers: { Range: "bytes=0-199" } })
      .then(function (r) { return r.ok || r.status === 206 ? r.text() : ""; })
      .then(function (t) { var h = String(t || "").split("\n")[0].trim().split(" "); return h[0] === "scenapse-bundle" ? +h[3] || 0 : 0; })
      .catch(function () { return 0; });
    return Promise.all([fetch(srv + "/api/app/latest").then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }), man]).then(function (x) {
      var d = x[0], min = x[1];
      var L = d && d.android;
      if (min > NATIVE) L = { version_code: Math.max(+(L && L.version_code) || 0, mine + 1) };
      if (!L) return;
      st.L = L; st.at = Date.now(); try { localStorage.setItem(K, JSON.stringify(st)); } catch (e) {}
      check(L, mine);
    });
  }).catch(function () {});
})();

/* Status bar icons from the first frame (Dec 12): before the page has painted, guess from the saved House lights
   (Lights on = light page = dark icons). app-bridge.js then reads the real colours under the bars. */
(function () {
  var C = window.Capacitor;
  if (!C || !C.isNativePlatform || !C.isNativePlatform() || window.top !== window) return;
  var SB = C.Plugins && C.Plugins.SystemBars; if (!SB || !SB.setStyle) return;
  var on = false; try { on = localStorage.getItem("scenapse-lights") === "1"; } catch (e) {}
  SB.setStyle({ style: on ? "LIGHT" : "DARK" }).catch(function () {});
})();
