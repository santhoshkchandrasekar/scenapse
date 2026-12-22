// Stand-in for the Android side of Capacitor 9, for tests. Runs at document start in EVERY frame, as
// WebViewCompat.addDocumentStartJavaScript does, and follows MessageHandler.java: a message from a frame that is not
// the main frame is dropped ("Plugin execution is allowed in Main Frame only"); answers go to the main frame.
(function () {
  var MAIN = window.top === window;
  var topw = window.top;
  if (MAIN) { window.__native = { calls: [], dropped: [], listeners: {}, bars: [] }; }
  var N = topw.__native;
  function reply(o) { setTimeout(function () { topw.androidBridge.onmessage({ data: JSON.stringify(o) }); }, 5); }
  function emit(plugin, event, data) {
    (N.listeners[plugin + "." + event] || []).forEach(function (id) {
      reply({ save: true, callbackId: id, pluginId: plugin, methodName: "addListener", success: true, data: data });
    });
  }
  if (MAIN) N.emit = emit;
  function native(m) {
    N.calls.push(m.pluginId + "." + m.methodName);
    var ok = function (data, save) { reply({ save: !!save, callbackId: m.callbackId, pluginId: m.pluginId, methodName: m.methodName, success: true, data: data }); };
    var o = m.options || {};
    if (m.methodName === "addListener") { var k = m.pluginId + "." + o.eventName; (N.listeners[k] = N.listeners[k] || []).push(m.callbackId); return; }
    if (m.methodName === "removeListener" || m.methodName === "removeAllListeners") return;
    if (m.pluginId === "CapacitorHttp") {
      // the phone makes the request itself; here the top page's own untouched fetch stands in for it
      var init = { method: o.method || "GET", headers: o.headers || {} };
      if (o.data != null && !/^(GET|HEAD)$/i.test(init.method)) init.body = typeof o.data === "string" ? o.data : JSON.stringify(o.data);
      topw.CapacitorWebFetch.call(topw, o.url, init).then(function (r) {
        return r.text().then(function (t) {
          var h = {}; r.headers.forEach(function (v, kk) { h[kk] = v; });
          var d = t; if (/json/.test(h["content-type"] || "")) { try { d = JSON.parse(t); } catch (e) {} }
          ok({ status: r.status, headers: h, url: o.url, data: d });
        });
      }).catch(function (e) { reply({ callbackId: m.callbackId, pluginId: m.pluginId, methodName: m.methodName, success: false, error: { message: String(e) } }); });
      return;
    }
    if (m.pluginId === "WireSpeech") {
      if (m.methodName === "start") { ok({}); setTimeout(function () { emit("WireSpeech", "result", { text: "which film made my pulse jump" }); emit("WireSpeech", "end", {}); }, 300); return; }
      return ok({});
    }
    if (m.pluginId === "SystemBars") { N.bars.push(o); return ok({}); }
    if (m.pluginId === "WireRecorder") {
      if (m.methodName === "status") return ok({ on: !!N.recording, rows: 0, sent: 0, pending: 0, elapsedMs: 0 });
      if (m.methodName === "takeLaunchLink") return ok({ url: "" });
      if (m.methodName === "appInfo") return ok({ versionName: "1.0 (2026122015)", versionCode: 2026122015, device: "Test phone", os: "Android 16" });
      return ok({});
    }
    ok({});
  }
  window.androidBridge = {
    postMessage: function (json) {
      var m = JSON.parse(json);
      if (!MAIN) { N.dropped.push((m.pluginId || m.type) + "." + (m.methodName || "")); return; }   // MessageHandler.java
      if (m.type && m.type !== "message") return;
      native(m);
    }
  };
  window.CapacitorHttpAndroidInterface = { isEnabled: function () { return true; } };
  window.WEBVIEW_SERVER_URL = location.origin;
  window.Capacitor = { DEBUG: false, isLoggingEnabled: false, Plugins: {} };
  window.CapacitorNativeConfig = { cookiesEnabled: false, httpEnabled: true };
})();
/*BRIDGE*/
// what JSExport.getPluginJS writes for each plugin
(function (w) {
  var defs = {
    WireRecorder: ["status", "start", "stop", "takeLaunchLink", "appInfo", "openExternal", "batteryStatus", "bodySources"],
    WireSpeech: ["start", "stop", "abort"],
    SystemBars: ["setStyle", "show", "hide"],
    CapacitorHttp: ["request"]
  };
  var a = (w.Capacitor = w.Capacitor || {}), p = (a.Plugins = a.Plugins || {});
  Object.keys(defs).forEach(function (id) {
    var t = (p[id] = {});
    t.addListener = function (eventName, callback) { return w.Capacitor.addListener(id, eventName, callback); };
    defs[id].forEach(function (name) { t[name] = function (_options) { return w.Capacitor.nativePromise(id, name, _options); }; });
  });
})(window);
