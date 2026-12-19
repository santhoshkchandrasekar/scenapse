/* Scenapse guard: when a script breaks on someone's device, the team hears about it.
   Load it first on every page, as a file of its own: script src="shared/guard.js" (never pasted inline).

   What it sends (POST <server>/api/problems): the kind of problem, the page name, the error text, a short stack,
   which build of the screens is running, and the version line (shared/version.js, which this file loads). Never: who the viewer is, their token, anything they typed, query strings.
   At most 5 reports per page load, each distinct problem once. If the server is not a Scenapse server (a preview,
   a static host), the first failed send turns the guard off for that page.

   Other scripts can report too: window.scGuard.report("native", "recorder stalled", "no rows for 12 s").
   window.scGuard.problems holds what this page load has seen (tests read it). */
(function () {
  "use strict";
  if (window.scGuard) return;
  var MAX = 5, sent = 0, off = false, seen = {}, queue = [], busy = false, bundle = null, problems = [];
  var C = window.Capacitor, native = false, surface = "web";
  try {
    native = !!(C && C.isNativePlatform && C.isNativePlatform());
    if (native) surface = C.getPlatform && C.getPlatform() === "ios" ? "ios" : "android";
    else if (/^(chrome|moz)-extension:$/.test(location.protocol)) surface = "ext";
  } catch (e) { }

  // The one version line (docs/VERSIONS.md) lives in shared/version.js, next to this file: load it on every page this one is on.
  try {
    var me = document.currentScript && document.currentScript.src;
    if (me && !window.scVersion && !document.querySelector('script[src$="version.js"]')) {
      var vs = document.createElement("script"); vs.src = me.replace(/guard\.js(\?.*)?$/, "version.js"); vs.async = true;
      (document.head || document.documentElement).appendChild(vs);
    }
  } catch (e) { }

  function page() { return (location.pathname.split("/").pop() || "index.html").slice(0, 80); }
  function ss(k) { try { return sessionStorage.getItem(k) || ""; } catch (e) { return ""; } }

  function server() {
    var s = ss("scenapse-web-server") || window.SCENAPSE_SERVER || "";
    if (!s && !native && surface === "web" && /^https?:$/.test(location.protocol)) s = location.origin;
    return String(s).replace(/\/+$/, "");
  }

  // Inside the phone apps the server address and the screens' build number live in two small files next to the page.
  function prepare(done) {
    if (!native || bundle !== null) return done();
    bundle = "";
    var left = 2;
    function one() { if (--left === 0) done(); }
    try {
      fetch("bundle-version.txt").then(function (r) { return r.ok ? r.text() : ""; })
        .then(function (t) { bundle = String(t).trim().slice(0, 20); }).catch(function () { }).then(one);
    } catch (e) { one(); }
    if (server()) return one();
    var sc = document.createElement("script");
    sc.src = "app-config.js"; sc.onload = sc.onerror = one;
    (document.head || document.documentElement).appendChild(sc);
  }

  function pump() {
    if (busy || off || !queue.length) return;
    busy = true;
    prepare(function () {
      var srv = server(), batch = queue.splice(0, queue.length);
      if (!srv) { busy = false; off = true; return; }
      var ver = (window.scVersion && window.scVersion.line) || "";
      batch.forEach(function (p) { p.bundle = bundle || ""; if (ver) p.version = ver; });
      try {
        // text/plain keeps this a "simple" request: no preflight, works from the apps' own origin
        fetch(srv + "/api/problems", { method: "POST", body: JSON.stringify(batch), keepalive: true, mode: "cors",
          credentials: "omit", headers: { "Content-Type": "text/plain" } })
          .then(function (r) { if (r.status !== 204) off = true; }, function () { off = true; })
          .then(function () { busy = false; pump(); });
      } catch (e) { off = true; busy = false; }
    });
  }

  function report(kind, message, detail) {
    try {
      message = String(message || "").slice(0, 300);
      if (!message) return;
      // Noise that is nobody's bug: other origins' scripts, the browser's own layout warning, browser extensions.
      if (/^Script error\.?$/.test(message) || /ResizeObserver loop/.test(message)) return;
      // A page-to-page animation the browser skipped (the keyboard opened, the phone turned, the app went to the
      // background). The page itself is fine: the browser just shows the next page without the slide.
      if (/^(InvalidStateError|AbortError): (Transition was (aborted|skipped)|Skipping view transition)/.test(message)) return;
      message = message.replace(/\?[^\s"')]*/g, "");               // no query strings: sign-in codes ride in them
      detail = String(detail || "").replace(/\?[^\s"'):]*/g, "").slice(0, 1500);
      if (surface !== "ext" && /(chrome|moz|safari-web)-extension:\/\//.test(detail)) return;
      var key = kind + "|" + message;
      if (seen[key]) return;
      seen[key] = 1;
      var p = { kind: kind, surface: surface, page: page(), message: message, detail: detail };
      problems.push(p);
      if (off || sent >= MAX) return;
      sent++;
      queue.push(p);
      setTimeout(pump, 0);
    } catch (e) { }
  }

  window.addEventListener("error", function (ev) {
    var t = ev && ev.target;
    if (t && t !== window && t.tagName) {                       // a file that did not load
      var tag = t.tagName.toLowerCase();
      if (tag !== "script" && !(tag === "link" && /stylesheet/i.test(t.rel || ""))) return;
      if (t.hasAttribute && t.hasAttribute("onerror")) return;  // the page already expects this one to be optional
      var url = String(t.src || t.href || "").split("?")[0];
      return report("resource", "did not load: " + url.split("/").slice(-2).join("/"), tag);
    }
    var e = ev && ev.error;
    report("script", (e && e.name ? e.name + ": " : "") + ((e && e.message) || (ev && ev.message) || ""),
      (e && e.stack) || ((ev && ev.filename ? String(ev.filename).split("?")[0].split("/").pop() : "") + ":" + (ev && ev.lineno)));
  }, true);

  window.addEventListener("unhandledrejection", function (ev) {
    var r = ev && ev.reason;
    if (r && (r.name === "AbortError" || r.status === 401)) return;   // a cancelled request, a signed-out tab
    report("promise", r && r.message ? (r.name ? r.name + ": " : "") + r.message : String(r), r && r.stack);
  });

  window.scGuard = { report: report, problems: problems, surface: surface };
})();
