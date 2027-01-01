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

  // Status and navigation bar icons (Dec 12, after white icons were seen on a white bar). The page draws behind both
  // bars (edge to edge), so the icons must contrast with whatever is actually under them, not with a guess:
  // read the colour painted at the top (status bar) and at the bottom (navigation bar), looking through same-origin
  // frames (the Room and House tabs live in frames), and pick dark icons on a light colour, light icons on a dark one.
  // Only the top window decides; frames used to set the style from their own html class and could undo it.
  // SystemBars "LIGHT" = dark icons for a light background, "DARK" = light icons (Capacitor SystemBars.java).
  var SB = C.Plugins.SystemBars;
  function rgba(c) { var m = /rgba?\(([^)]+)\)/.exec(c || ""); if (!m) return null; var p = m[1].split(/[ ,\/]+/).filter(Boolean).map(parseFloat); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; }
  function lum(c) { function f(v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); } return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); }
  function paintAt(doc, x, y, depth) {
    var el = doc.elementFromPoint(x, y);
    if (el && el.tagName === "IFRAME" && depth < 3) {
      try { var r = el.getBoundingClientRect(), fd = el.contentDocument; if (fd) { var got = paintAt(fd, x - r.left, y - r.top, depth + 1); if (got) return got; } } catch (e) { }
    }
    for (var n = el; n && n.nodeType === 1; n = n.parentElement) {
      var cs = doc.defaultView.getComputedStyle(n), c = rgba(cs.backgroundColor);
      if (c && c.a >= 0.5) return c;
      if (cs.backgroundImage && cs.backgroundImage !== "none") break;   // an image or gradient: fall back to the page theme
    }
    var root = rgba(doc.defaultView.getComputedStyle(doc.body || doc.documentElement).backgroundColor);
    return root && root.a >= 0.5 ? root : null;
  }
  var lastS = "", lastN = "";
  function bars() {
    if (!SB || !SB.setStyle || window.top !== window) return;
    var on = D.documentElement.classList.contains("lights"), guess = on ? "LIGHT" : "DARK";
    // Five points across the bar, majority wins, so one pill or picture under the middle cannot flip it.
    // 0.18 is where dark and light icons give equal contrast (WCAG luminance).
    function pick(y) {
      var light = 0, dark = 0;
      [0.08, 0.3, 0.5, 0.7, 0.92].forEach(function (f) {
        var c = null; try { c = paintAt(D, Math.round(innerWidth * f), y, 0); } catch (e) { }
        if (c) { if (lum(c) > 0.18) light++; else dark++; }
      });
      return light + dark === 0 ? guess : (light > dark ? "LIGHT" : "DARK");
    }
    var s = pick(2), n = pick(innerHeight - 2);
    if (s !== lastS) { lastS = s; SB.setStyle({ style: s, bar: "StatusBar" }).catch(function () { }); }
    if (n !== lastN) { lastN = n; SB.setStyle({ style: n, bar: "NavigationBar" }).catch(function () { }); }
  }
  var bt = 0;
  function soon() { clearTimeout(bt); bt = setTimeout(bars, 60); }
  if (window.top === window) {
    bars();
    new MutationObserver(soon).observe(D.documentElement, { attributes: true, attributeFilter: ["class", "style"] });
    addEventListener("load", soon); addEventListener("hashchange", soon); addEventListener("resize", soon);
    addEventListener("scroll", soon, { passive: true, capture: true });   // also scrolls inside panels
    addEventListener("transitionend", soon, true); addEventListener("animationend", soon, true);
    setInterval(bars, 1500);   // frames, sheets and tab changes that fire none of the above
  }

  function addRow(tries) {
    var list = D.querySelector(".ap-wl");
    if (!list) { if (tries < 40) setTimeout(function () { addRow(tries + 1); }, 150); return; }
    if (list.querySelector(".ap-rec")) return;
    // Sneak Peek (V3 seq 113): a signed-out tour keeps the sample sheet as it is; peek.js answers its taps.
    var peek = "", signed = false;
    try { peek = sessionStorage.getItem("scenapse-peek") || ""; signed = !!(JSON.parse(localStorage.getItem("scenapse-app") || "{}") || {}).token; } catch (e) {}
    if (peek === "1" && !signed) return;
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
  // Push (Dec 31 2026): the app keeps this sign-in for wakes and tells the server where this install can be woken, so a
  // seat, an answer or "The credits rolled" reaches the phone's bar with Scenapse closed. An app without it is unchanged.
  if (R && R.pushOn) R.pushOn({ server: S.server, token: S.token }).catch(function () {});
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
      })
      .catch(function () {})
      .then(function () { busy = false; });
  }
  check();
  setInterval(check, 3000);
  D.addEventListener("visibilitychange", function () { if (!D.hidden) check(); });
})();
