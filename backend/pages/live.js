// Loaded only when the Scenapse backend serves the landing page.
// It gives the ticket counter a real sign up, sign in and device check-in.
(function () {
  var API = location.origin, KEY = "scenapse-web-token", tok = null, pollT = null, seen = {};
  try { tok = sessionStorage.getItem(KEY); } catch (e) {}
  function keep(t) { tok = t; try { sessionStorage.setItem(KEY, t); } catch (e) {} }

  async function call(path, body, method) {
    var h = { "Content-Type": "application/json" };
    if (tok) h.Authorization = "Bearer " + tok;
    var r = await fetch(API + path, { method: method || (body ? "POST" : "GET"), headers: h, body: body ? JSON.stringify(body) : undefined });
    var d = null; try { d = await r.json(); } catch (e) {}
    if (!r.ok) throw new Error((d && (d.error || (d.detail && d.detail[0] && d.detail[0].msg))) || "The server said " + r.status);
    return d;
  }

  function check(devs) {
    ["phone", "ext", "watch"].forEach(function (k) {
      var x = devs[k];
      if (x && x.state === "ready" && !seen[k] && window.scenapseCheckIn) { seen[k] = 1; window.scenapseCheckIn(k, x.label); }
    });
  }
  function poll() {
    if (!tok) return;
    call("/api/me").then(function (d) { check(d.devices); }).catch(function () {});
  }
  function startPolling() { clearInterval(pollT); pollT = setInterval(poll, 2000); poll(); }

  // The landing page's download buttons go to this server's download pages (get_api.py): one
  // address per thing, which later forwards to a store without the page changing.
  function wireDownloads() {
    var to = { ios: "/get/ios", android: "/get/android", extension: "/get/extension" };
    [].forEach.call(document.querySelectorAll("a.dlb[data-get]"), function (a) {
      var u = to[a.getAttribute("data-get")]; if (u) a.setAttribute("href", API + u);
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wireDownloads); else wireDownloads();

  function hint(row, nodes) {
    var box = row.querySelector(".live-hint");
    if (!box) { box = document.createElement("div"); box.className = "live-hint"; row.querySelector("span:nth-child(2)").appendChild(box); }
    box.textContent = ""; nodes.forEach(function (n) { box.appendChild(n); });
  }
  function p(t) { var e = document.createElement("small"); e.style.display = "block"; e.style.marginTop = "6px"; e.textContent = t; return e; }

  var css = document.createElement("style");
  css.textContent = ".live-hint img{display:block;width:132px;height:132px;margin-top:8px;border-radius:8px;background:#fff;padding:6px}.live-hint code{font:500 .78rem/1.3 'Space Mono',monospace;word-break:break-all}";
  document.head.appendChild(css);

  // ---- inside the Scenapse phone app (Dec 7): the app's welcome screen opens this page in a frame as /?app=1
  // so "Create account" is this same Ticket counter. The counter opens straight away, the new account also
  // gets a phone sign-in, and that is handed to the app (and only to the app: the frame's parent must be one
  // of the app's own addresses). Messages to the parent: ready, account {token, who}, signin, close, enter.
  var APP = /[?&]app=1\b/.test(location.search) && window.parent !== window, appPhone = false;
  function appOrigin() {
    var o = "";
    try { if (location.ancestorOrigins && location.ancestorOrigins.length) o = location.ancestorOrigins[0]; } catch (e) {}
    if (!o) { try { o = new URL(document.referrer).origin; } catch (e) {} }
    return /^(https?:\/\/localhost(:\d+)?|capacitor:\/\/localhost|scenapse:\/\/app)$/.test(o) ? o : "";
  }
  function tell(m) { var o = appOrigin(); if (!APP || !o) return; m.scenapseApp = m.type; try { window.parent.postMessage(m, o); } catch (e) {} }
  function appLabel() { var m = /[?&]label=([^&#]*)/.exec(location.search), l = ""; try { l = m ? decodeURIComponent(m[1]) : ""; } catch (e) {} return l.replace(/[^\w .-]/g, "").slice(0, 40) || "Scenapse app"; }
  function appPhoneToken(who, pw) {
    if (!APP || appPhone || !appOrigin()) return;
    appPhone = true;
    call("/api/signin", { who: who, password: pw, device: "phone", label: appLabel() })
      .then(function (d) { tell({ type: "account", token: d.token, who: (d.viewer && (d.viewer.viewer_name || d.viewer.watcher_name)) || who }); })
      .catch(function () { appPhone = false; });
  }
  function appStart() {
    if (!APP || !appOrigin()) return;
    var $ = function (i) { return document.getElementById(i); };
    var st = document.createElement("style");
    // The frame shows only the counter: the page behind it stays out of sight and cannot be reached.
    st.textContent = "#tk{background:#120809!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}html.lights #tk{background:#7A1422!important}";
    document.head.appendChild(st);
    if ($("signin")) $("signin").click();
    if ($("toCtr")) $("toCtr").click();
    // Leaving the counter returns to the app's own screens.
    if ($("tkX")) $("tkX").addEventListener("click", function (ev) { ev.stopImmediatePropagation(); tell({ type: "close" }); }, true);
    if ($("ctrBack")) $("ctrBack").addEventListener("click", function (ev) { if (/already have a ticket/i.test(this.textContent)) { ev.stopImmediatePropagation(); tell({ type: "signin" }); } }, true);
    var tkEl = $("tk"); if (tkEl) tkEl.addEventListener("mousedown", function (ev) { if (ev.target === tkEl || ev.target.classList.contains("tk-pane")) ev.stopImmediatePropagation(); }, true);
    addEventListener("keydown", function (ev) { if (ev["key"] === "Escape") { ev.stopImmediatePropagation(); tell({ type: "close" }); } }, true);
    // "Enter your Room" enters the app's own Room, not the website's copy inside this frame.
    if ($("ctrNext")) $("ctrNext").addEventListener("click", function (ev) { if (appPhone && /enter your room/i.test(this.textContent)) { ev.stopImmediatePropagation(); tell({ type: "enter" }); } }, true);
    tell({ type: "ready" });
  }

  window.scenapseLive = {
    token: function () { return tok; },
    ready: function () {
      [].forEach.call(document.querySelectorAll(".ctr-note"), function (n) { if (/simulated/.test(n.textContent)) n.textContent = "Live: each device checks in here as soon as you sign in on it."; });
      if (tok) startPolling();
      appStart();
    },
    signup: function (b) { b.device = "web"; return call("/api/signup", b).then(function (d) { keep(d.token); startPolling(); appPhoneToken(b.viewer_name || b.watcher_name, b.password); return d; }); },
    signin: function (who, pw) { return call("/api/signin", { who: who, password: pw, device: "web" }).then(function (d) { keep(d.token); return d; }); },
    taste: function (t) { if (tok) call("/api/me/taste", t).catch(function () {}); },
    skip: function (k) { if (tok) call("/api/devices/skip", { device: k }).catch(function () {}); },
    get: function (k, row) {
      startPolling();
      if (k === "phone") {
        var url = API + "/record";
        var img = document.createElement("img"); img.alt = "QR code for " + url; img.src = API + "/api/qr.svg?d=" + encodeURIComponent(url);
        var c = document.createElement("code"); c.textContent = url;
        var nodes = [p("Scan with your phone's camera, or open:"), c, img];
        if (!/^https:/.test(API)) nodes.push(p("Phones only allow motion sensors over https. Open this page through the https tunnel address (see README)."));
        hint(row, nodes);
      } else if (k === "ext") {
        var a = document.createElement("a"); a.href = API + "/download/extension.zip"; a.click();
        hint(row, [p("Unzip it, open chrome://extensions, turn on Developer mode, press Load unpacked and pick the folder. Then sign in from the Scenapse button in the toolbar.")]);
      } else if (k === "watch") {
        if (window.scenapseSkip) window.scenapseSkip("watch");
        row.querySelector("small").textContent = "The watch app is not built yet. Skipped for now.";
      }
    }
  };
})();
