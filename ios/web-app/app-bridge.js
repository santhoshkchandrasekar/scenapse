/* Scenapse app bridge. Only acts inside the Scenapse phone apps (Android through Capacitor, iPhone through its WireRecorder shim); on the web it does nothing.
   Adds "Record from your pocket" to the Ready to WIRE sheet, and shows a live line while recording. */
(function () {
  var D = document;
  // Inside the app there is nothing to download: the landing's Download key and its "On your phone" column
  // (Download for Android, Use it on iPhone, App coming soon, QR) are hidden; "In your browser" stays.
  function appOnly() {
    D.documentElement.classList.add("sc-app");
    var st = D.createElement("style");
    st.textContent = "html.sc-app #getapp{display:none!important}html.sc-app #getit .dl-g:has(.dl-store),html.sc-app #iosx{display:none!important}";
    D.head.appendChild(st);
  }
  var C = window.Capacitor;
  // The landing also opens inside the app's welcome screen ("What is Scenapse") as a frame of the same origin,
  // where the native shim may or may not be injected (Android injects Capacitor into frames too): the parent page
  // says whether this is the app, and the frame only hides the download bits, never polls or redirects itself.
  // (Only the landing: the Room and House tab frames still run the full bridge.)
  if (window.parent !== window && /landing\.html$/.test(location.pathname)) {
    var P = null; try { P = window.parent.Capacitor; } catch (e) { }
    if (P && P.isNativePlatform && P.isNativePlatform()) appOnly();
    return;
  }
  if (!C || !C.isNativePlatform || !C.isNativePlatform()) return;
  var R = C.Plugins.WireRecorder;
  // A page kept alive behind a tab is a frame (shared/tabs.js): the recorder always opens as the whole screen.
  var TOP = window; try { if (window.top !== window && window.top.location.origin === location.origin) TOP = window.top; } catch (e) { TOP = window; }
  appOnly();

  // Status and navigation bar icons follow House lights: light icons on Lights off, dark icons on Lights on.
  var SB = C.Plugins.SystemBars;
  function bars() {
    if (!SB || !SB.setStyle) return;
    var on = D.documentElement.classList.contains("lights");
    SB.setStyle({ style: on ? "LIGHT" : "DARK" }).catch(function () { });
  }
  bars();
  new MutationObserver(bars).observe(D.documentElement, { attributes: true, attributeFilter: ["class"] });

  function addRow(tries) {
    var list = D.querySelector(".ap-wl");
    if (!list) { if (tries < 40) setTimeout(function () { addRow(tries + 1); }, 150); return; }
    if (list.querySelector(".ap-rec")) return;
    // In the app, the sheet's phone row becomes the way into the pocket recorder (no second phone row).
    var li = [].slice.call(list.children).filter(function (x) { var b = x.querySelector("b"); return b && /phone/i.test(b.textContent); })[0];
    if (!li) {
      li = D.createElement("li");
      li.innerHTML = '<i class="ap-ic"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5" fill="currentColor" stroke="none"/></svg></i><span class="ap-nm"><b></b><small></small></span><em></em>';
      list.insertBefore(li, list.firstChild);
    }
    li.classList.add("ap-rec");
    li.setAttribute("role", "link"); li.tabIndex = 0; li.style.cursor = "pointer";
    li.querySelector("b").textContent = "This phone";
    var sm = li.querySelector("small"); if (sm) sm.textContent = "Record the Unspoken from your pocket";
    var em = li.querySelector("em"); if (em) { em.textContent = "Open \u203A"; em.style.cssText = "padding:9px 14px;border-radius:99px;background:#C8283E;color:#FFF3EF;font-weight:700"; em.className = "ap-go"; }
    function go() { TOP.location.href = "app-record.html"; }
    li.addEventListener("click", go);
  }
  if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", function () { addRow(0); }); else addRow(0);

  // While a recording runs, any page shows a thin line that leads back to the recorder.
  function live(s) {
    var b = D.getElementById("ap-live");
    if (!s || !s.on) { if (b) b.remove(); return; }
    if (!b) {
      b = D.createElement("a"); b.id = "ap-live"; b.href = "app-record.html"; b.target = "_top";
      b.style.cssText = "position:fixed;left:50%;transform:translateX(-50%);top:calc(var(--sai-top,env(safe-area-inset-top,0px)) + 6px);z-index:9999;" +
        "font:500 12px/1 'Instrument Sans',system-ui,sans-serif;letter-spacing:.04em;color:#F3E3E0;background:rgba(18,8,9,.86);" +
        "border:0;border-radius:999px;padding:7px 12px;text-decoration:none";
      D.body.appendChild(b);
    }
    b.innerHTML = '<span style="color:#FFB08E">\u25CF</span> WIREd \u00B7 Recording';
  }
  if (R) {
    R.status().then(live).catch(function () {});
    R.addListener("status", live);
  }

  // Opening the app during an open Watch lands on Watch detected, from any screen (Dec 7 flows).
  // And a scenapse://join/CODE link (the Splice QR) opens the join screen.
  if (/app-record\.html$/.test(location.pathname)) return;
  if (window.top !== window) return;   // the top page does this watching; a tab frame would only repeat it
  var S = {}; try { S = JSON.parse(localStorage.getItem("scenapse-app") || "{}"); } catch (e) {}
  function toRecord(hash) { location.href = "app-record.html" + (hash || ""); }
  function link(u) {
    var m = /^scenapse:\/\/join\/([A-Za-z]{4})/.exec(u || "");
    if (m) toRecord("#join=" + m[1].toUpperCase());
  }
  if (R && R.takeLaunchLink) {
    R.takeLaunchLink().then(function (l) { if (l && l.url) link(l.url); }).catch(function () {});
    R.addListener("link", function (e) { link(e && e.url); });
  }
  if (!S.token || !S.server) return;
  var busy = false;
  function check() {
    if (busy || D.hidden) return;
    busy = true;
    fetch(S.server.replace(/\/+$/, "") + "/api/devices/ping", { method: "POST", headers: { Authorization: "Bearer " + S.token } })
      .then(function (r) {
        // a revoked token (password reset, account deleted): the recorder page stops, forgets it and goes to sign-in
        if (r.status === 401 && window.top === window && !/app-record|app-welcome/.test(location.pathname)) { location.replace("app-record.html"); return null; }
        return r.ok ? r.json() : null;
      })
      .then(function (d) {
        var w = d && d.current_watch;
        if (w && w.open && w.needs_arm && (S.dismissed || []).indexOf(w.id) < 0) toRecord();
        alerts(d);
      })
      .catch(function () {})
      .then(function () { busy = false; });
  }
  // "Your REelVIEW is ready" / "Your Splice is ready" (Dec 7): the ping lists unseen alerts only for a viewer who
  // opted in at sign-up (notify), so a phone notification is never one they did not ask for. Each alert id is handed
  // to the app once; the app posts it (iPhone: a local notification, asked for permission on the first one).
  // The alert stays on the Rack until its cassette or Splice is opened. Old servers send neither field: nothing happens.
  var AK = "scenapse-alerted", told = {};
  try { (JSON.parse(localStorage.getItem(AK) || "[]") || []).forEach(function (id) { told[id] = 1; }); } catch (e) {}
  function alerts(d) {
    if (!R || !R.postAlert || window.top !== window || !d || d.notify !== true || !Array.isArray(d.alerts)) return;
    d.alerts.slice(0, 5).forEach(function (a) {
      if (!a || a.id == null || told[a.id]) return;
      told[a.id] = 1;
      try { localStorage.setItem(AK, JSON.stringify(Object.keys(told).slice(-100))); } catch (e) {}
      var splice = a.kind === "splice_ready";
      R.postAlert({ id: String(a.id), title: splice ? "Your Splice is ready" : "Your REelVIEW is ready",
        body: a.title ? String(a.title) : "", page: "room.html" }).catch(function () {});
    });
  }
  check();
  setInterval(check, 3000);
  D.addEventListener("visibilitychange", function () { if (!D.hidden) check(); });
})();
