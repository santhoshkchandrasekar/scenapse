/* Scenapse app, loaded first on every page (before the page's own scripts).
   Android WebView has no Web Speech API, so Booth's hold to talk would say "needs the Scenapse phone app"
   inside the app itself. Here the app supplies window.SpeechRecognition, backed by the phone's own
   recognizer (WireSpeech plugin). Same shape the page already uses: start(), stop(), onresult, onend. */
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
  function refresh(force) {
    if (!A.token || !server) return Promise.resolve(put(""));
    if (inflight) return inflight;
    var at = +get(AKEY) || 0, have = get(KEY);
    if (!force && have && Date.now() - at < 10000) return Promise.resolve(have);   // someone just refreshed
    var asked = Date.now();
    inflight = fetch(server + "/api/app/web-token", { method: "POST", headers: { Authorization: "Bearer " + A.token } })
      .then(function (r) { return r.ok ? r.json() : null; })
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
        A = {}; put("");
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
    app = (a.versionName || "?") + " (" + (a.versionCode || "?") + ")"; ver();
  }).catch(function () {});
  try {
    fetch("bundle-version.txt").then(function (r) { return r.ok ? r.text() : ""; })
      .then(function (t) { t = (t || "").trim(); if (/^\d{1,20}$/.test(t)) { screens = t; ver(); } }).catch(function () {});
  } catch (e) {}
})();
