/* Scenapse app, loaded first on every page (before the page's own scripts).
   Neither app web view gives a working Web Speech API, so Booth's hold to talk would say "needs the Scenapse phone app"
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
  SR.prototype.start = function () {
    if (live) throw new Error("already started");
    listen(); live = this;
    P.start({ lang: this.lang || "en-US" }).catch(function () { var r = live; live = null; if (r && r.onend) r.onend({}); });
  };
  SR.prototype.stop = function () { P.stop().catch(function () { }); };
  SR.prototype.abort = function () { P.abort().catch(function () { }); };
  window.SpeechRecognition = window.webkitSpeechRecognition = SR;
})();

/* The website sign-in for the V3 pages inside the app (Dec 7). The phone token is write-only, so the app
   trades it for a web token: POST /api/app/web-token -> { token, idle_ms }. Pages read it from
   sessionStorage "scenapse-web-token" (server in "scenapse-web-server"), or wait for the window event
   "scenapse-web-token". On a 401 a page calls ScenapseApp.refreshWebToken(), which returns the new token
   (or "" when the phone is not signed in). The token never goes to localStorage. */
(function () {
  var C = window.Capacitor;
  if (!C || !C.isNativePlatform || !C.isNativePlatform()) return;
  var A = {}; try { A = JSON.parse(localStorage.getItem("scenapse-app") || "{}"); } catch (e) {}
  var server = (A.server || "").replace(/\/+$/, "");
  var KEY = "scenapse-web-token", SKEY = "scenapse-web-server", inflight = null;
  function put(t) {
    try {
      if (t) { sessionStorage.setItem(KEY, t); sessionStorage.setItem(SKEY, server); }
      else { sessionStorage.removeItem(KEY); sessionStorage.removeItem(SKEY); }
    } catch (e) {}
    try { window.dispatchEvent(new CustomEvent("scenapse-web-token", { detail: { token: t || "", server: t ? server : "" } })); } catch (e) {}
    return t || "";
  }
  function refresh() {
    if (!A.token || !server) return Promise.resolve(put(""));
    if (inflight) return inflight;
    inflight = fetch(server + "/api/app/web-token", { method: "POST", headers: { Authorization: "Bearer " + A.token } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { return put(d && d.token); })
      .catch(function () { return put(""); })
      .then(function (t) { inflight = null; return t; });
    return inflight;
  }
  window.ScenapseApp = {
    server: server,
    webToken: function () { try { return sessionStorage.getItem(KEY) || ""; } catch (e) { return ""; } },
    refreshWebToken: refresh
  };
  // A phone signed in to a different server (or signed out) must not reuse an old web token.
  var have = "", haveSrv = "";
  try { have = sessionStorage.getItem(KEY) || ""; haveSrv = sessionStorage.getItem(SKEY) || ""; } catch (e) {}
  if (!A.token) put("");
  else if (!have || haveSrv !== server) refresh();
})();
