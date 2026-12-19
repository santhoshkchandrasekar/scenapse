// Runs on Scenapse's own website (scenapse.fly.dev) and nowhere else. It says hello to the page, with the ViewerName
// this extension is signed in as ("" when signed out), so the page's Ready to WIRE can put this browser first when it
// is the same account. It reads nothing from the page and sends nothing to the extension.
(function () {
  if (window.__scHere) return; window.__scHere = 1;
  function hello() {
    try {
      chrome.storage.local.get({ who: "" }, function (s) {
        if (chrome.runtime.lastError) return;
        window.postMessage({ scenapse: "ext-here", who: (s && typeof s.who === "string") ? s.who : "" }, location.origin);
      });
    } catch (e) {} // the extension was updated or turned off while this page stayed open
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", hello); else hello();
  window.addEventListener("message", function (e) { if (e.source === window && e.data && e.data.scenapse === "ext-ping") hello(); });
  // signed in or out from the popup while this page is open: say hello again
  try { chrome.storage.onChanged.addListener(function (c, area) { if (area === "local" && c.who) hello(); }); } catch (e) {}
})();
