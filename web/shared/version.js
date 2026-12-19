/* Scenapse · the one version line (docs/VERSIONS.md, Dec 13 2026).

   Every surface shows and reports the same line, built from real numbers, never typed:
     website            Scenapse 1.0 · site 137
     Android / iPhone   Scenapse 1.0 · site 137 · app 1.0 (2026121306)   (site = the screens this app is running)
     extension popup    Scenapse 1.0 · site 137 · ext 0.3.19             (site = what the server serves)

   Where the numbers come from:
     product, site   version.json next to the screens (CI writes it, tools/versions.py), else GET <server>/api/version
     app             Android: WireRecorder.appInfo() versionName "1.0 (2026121306)"; iPhone: the "app 1.0 (2026121306)" the shell puts in scBugInfo
     ext             chrome.runtime.getManifest().version

   Loaded by shared/guard.js on every page, or as its own script (the extension popup).
   window.scVersion = { line, title, detail, parts, ready(fn), fill() }   line is "" until known; ready(fn) calls fn(line, parts) once it is.
   On screen (any element with data-version-line) people see two lines, the usual way apps show it:
     "Version 1.0 (2026121306)" (span.v-ttl) and, small, "Site 137" (span.v-det). Reports carry the full line.
   Extension only: when the server serves a newer extension than the one installed (unpacked installs never update
   themselves), the small line becomes a link, "Update to 0.3.20", to <server>/get/extension.
   Fills any element with data-version-line (present at load, or call scVersion.fill() after adding one). Bug reports (bugreport.js) and problem reports (guard.js) carry the line. */
(function (W) {
"use strict";
if (W.scVersion) return;
var D = W.document, C = W.Capacitor, waiting = [], native = "", ext = "";
try { if (C && C.isNativePlatform && C.isNativePlatform()) native = C.getPlatform && C.getPlatform() === "ios" ? "ios" : "android"; } catch (e) { }
try { if (/^(chrome|moz)-extension:$/.test(location.protocol) && W.chrome && chrome.runtime && chrome.runtime.getManifest) ext = String(chrome.runtime.getManifest().version || "").split(".").slice(0, 3).join("."); } catch (e) { }

var V = W.scVersion = { line: "", parts: {}, update: "", ready: function (fn) { if (V.line) fn(V.line, V.parts); else waiting.push(fn); } };
var got = { base: null, device: !native && !ext ? "" : null };

function ss(k) { try { return W.sessionStorage.getItem(k) || ""; } catch (e) { return ""; } }
function server() {
 var s = (W.scBugInfo && W.scBugInfo.server) || (W.ScenapseLive && W.ScenapseLive.server && W.ScenapseLive.server()) ||
  ss("scenapse-web-server") || W.SCENAPSE_SERVER || "";
 if (!s && !native && !ext && /^https?:$/.test(location.protocol)) s = location.origin;
 return String(s).replace(/\/+$/, "");
}
function getJSON(url, ms) {
 return new Promise(function (ok, no) {
  var t = setTimeout(function () { no(new Error("slow")); }, ms);
  fetch(url, { credentials: "omit", cache: "no-cache" }).then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); })
   .then(function (j) { clearTimeout(t); ok(j); }, function (e) { clearTimeout(t); no(e); });
 });
}
function newer(a, b) {      /* "0.3.20" is newer than "0.3.19" */
 var x = String(a || "").split("."), y = String(b || "").split(".");
 for (var i = 0; i < Math.max(x.length, y.length); i++) { var d = (+x[i] || 0) - (+y[i] || 0); if (d) return d > 0; }
 return false;
}
function done() {
 if (got.base === null || got.device === null) return;
 var b = got.base || {}, bits = ["Scenapse" + (b.product ? " " + b.product : "")];   /* unknown parts are left out, never guessed */
 if (b.site != null) bits.push("site " + b.site);
 if (got.device) bits.push(got.device);
 V.line = bits.join(" · ");
 V.parts = { product: b.product || "", site: b.site != null ? b.site : null, commit: b.commit || "", ai: b.ai || "",
  device: got.device || "", surface: native || (ext ? "extension" : "web") };
 /* what people see, the way apps usually show it: "Version 1.0.142", the details small under it (for us) */
 var own = got.device ? got.device.replace(/^(app|ext) /, "") : (b.product || ""), det = [];
 if (ext && b.product) det.push("Scenapse " + b.product);
 if (b.site != null) det.push((det.length ? "site " : "Site ") + b.site);
 if (!native && !ext && b.commit) det.push(b.commit);
 V.title = own && own !== "?" ? "Version " + own : "";
 V.detail = det.join(" \u00b7 ");
 V.update = ext && b.ext && /^\d+(\.\d+)*$/.test(String(b.ext)) && newer(b.ext, ext) ? String(b.ext) : "";
 fill();
 var w = waiting.splice(0); w.forEach(function (fn) { try { fn(V.line, V.parts); } catch (e) { } });
}
function fill() {
 if (!V.line) return;
 var els = D.querySelectorAll("[data-version-line]");
 for (var i = 0; i < els.length; i++) {
  var el = els[i];
  if (el.getAttribute("data-version-done") === V.line) continue;
  el.textContent = "";
  [["v-ttl", V.title || V.line], ["v-det", V.title && !V.update ? V.detail : ""]].forEach(function (x) {
   if (!x[1]) return;
   var s = D.createElement("span"); s.className = x[0]; s.textContent = x[1]; el.appendChild(s);
  });
  if (V.update && server()) {     /* the extension is older than the one the server gives out */
   var a = D.createElement("a"); a.className = "v-up"; a.textContent = "Update to " + V.update;
   a.href = server() + "/get/extension"; a.target = "_blank"; a.rel = "noopener"; el.appendChild(a);
  }
  el.setAttribute("data-version-done", V.line);
 }
}

/* product and site. Inside the apps the screens' own version.json says which site build they are (a live update can
   be newer or older than the server). On the web and in the extension, ask the server. Each falls back to the other. */
function viaServer() {
 /* the extension popup learns its server a moment after load (popup.js sets scBugInfo.server): wait up to 3 s for it */
 return new Promise(function (ok, no) {
  var n = 0;
  (function look() { var s = server(); if (s) ok(s); else if (++n > 20) no("no server"); else setTimeout(look, 150); })();
 }).then(function (s) { return getJSON(s + "/api/version", 6000); });
}
function viaFile() { return getJSON("version.json", 3000); }
(native ? viaFile().catch(viaServer) : viaServer().catch(ext ? function (e) { return Promise.reject(e); } : viaFile))
 .then(function (j) { got.base = j || {}; }, function () {
  var m = D.querySelector('meta[name="scenapse-build"]'), s = m && /seq (\d+)/.exec(m.content || "");
  got.base = { product: "", site: s ? +s[1] : null };
 }).then(done);

/* the device's own part */
if (ext) { got.device = "ext " + ext; }
else if (native === "android") {
 var R = C.Plugins && C.Plugins.WireRecorder;
 if (R && R.appInfo) R.appInfo().then(function (a) { got.device = a && a.versionName && a.versionName !== "?" ? "app " + a.versionName : "app ?"; done(); },
  function () { got.device = "app ?"; done(); });
 else got.device = "app ?";
} else if (native === "ios") {
 /* the shell injects scBugInfo.version = "app 1.0 (2026121006), screens ..." before the page's scripts run */
 var tries = 0;
 (function look() {
  var v = String((W.scBugInfo && W.scBugInfo.version) || ""), m = /^app ([^,]+)/.exec(v);
  if (m) { got.device = "app " + m[1].trim(); done(); }
  else if (++tries > 20) { got.device = "app ?"; done(); }
  else setTimeout(look, 150);
 })();
}

if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", fill);
V.fill = fill;      /* for elements added later: the Profile sheet calls scVersion.ready(scVersion.fill) when it opens */
})(window);
