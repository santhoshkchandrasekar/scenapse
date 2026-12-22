// Stand-in for the iPhone app's shim (WireShim.source), for tests. The app injects it with forMainFrameOnly: true,
// so a frame gets nothing: this file does the same.
(function () {
  if (window.top !== window) return;
  var L = {}, N = window.__native = { calls: [], dropped: [], recording: false };
  function mk(name, methods) {
    var o = { addListener: function (e, c) { N.calls.push(name + ".addListener"); (L[name + "." + e] = L[name + "." + e] || []).push(c); return Promise.resolve({ remove: function () {} }); } };
    Object.keys(methods).forEach(function (m) { o[m] = function (a) { N.calls.push(name + "." + m); return Promise.resolve(methods[m](a)); }; });
    return o;
  }
  N.emit = function (p, e, d) { (L[p + "." + e] || []).forEach(function (c) { c(d); }); };
  var R = mk("WireRecorder", {
    status: function () { return { on: !!N.recording, rows: 0, sent: 0, pending: 0, elapsedMs: 0 }; },
    takeLaunchLink: function () { return { url: "" }; }, appInfo: function () { return { versionName: "1.0", versionCode: 1, device: "Test iPhone", os: "iOS 18" }; },
    openExternal: function () { return null; }, signOut: function () { return null; }, postAlert: function () { return null; }
  });
  var S = mk("WireSpeech", {
    start: function () { setTimeout(function () { N.emit("WireSpeech", "result", { text: "which film made my pulse jump" }); N.emit("WireSpeech", "end", {}); }, 300); return {}; },
    stop: function () { return {}; }, abort: function () { return {}; }
  });
  var B = mk("SystemBars", { setStyle: function () { return {}; } });
  window.Capacitor = { isNativePlatform: function () { return true; }, getPlatform: function () { return "ios"; }, Plugins: { WireRecorder: R, WireSpeech: S, SystemBars: B } };
})();
