// Runs only on the Scenapse /connect page. The page signs the viewer in, then posts a one-time code
// here; this hands it to the extension, which trades it for its own sign-in. Nothing else is read.
(function () {
  window.addEventListener("message", function (e) {
    if (e.source !== window || e.origin !== location.origin) return;
    var d = e.data;
    if (!d || d.scenapse !== "ext-code" || typeof d.code !== "string") return;
    chrome.runtime.sendMessage({ sc: "claim", code: d.code }, function (r) {
      void chrome.runtime.lastError;
      window.postMessage({ scenapse: "ext-linked", ok: !!(r && r.ok), who: r && r.who, error: r && r.error }, location.origin);
    });
  });
  // let the page know the extension is here (so it can say "Connect the extension" instead of "Install it")
  function hello() { window.postMessage({ scenapse: "ext-here" }, location.origin); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", hello); else hello();
  window.addEventListener("message", function (e) { if (e.source === window && e.data && e.data.scenapse === "ext-ping") hello(); });
})();
