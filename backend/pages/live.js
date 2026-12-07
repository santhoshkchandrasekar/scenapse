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

  function hint(row, nodes) {
    var box = row.querySelector(".live-hint");
    if (!box) { box = document.createElement("div"); box.className = "live-hint"; row.querySelector("span:nth-child(2)").appendChild(box); }
    box.textContent = ""; nodes.forEach(function (n) { box.appendChild(n); });
  }
  function p(t) { var e = document.createElement("small"); e.style.display = "block"; e.style.marginTop = "6px"; e.textContent = t; return e; }

  var css = document.createElement("style");
  css.textContent = ".live-hint img{display:block;width:132px;height:132px;margin-top:8px;border-radius:8px;background:#fff;padding:6px}.live-hint code{font:500 .78rem/1.3 'Space Mono',monospace;word-break:break-all}";
  document.head.appendChild(css);

  window.scenapseLive = {
    token: function () { return tok; },
    ready: function () {
      [].forEach.call(document.querySelectorAll(".ctr-note"), function (n) { if (/simulated/.test(n.textContent)) n.textContent = "Live: each device checks in here as soon as you sign in on it."; });
      if (tok) startPolling();
    },
    signup: function (b) { b.device = "web"; return call("/api/signup", b).then(function (d) { keep(d.token); startPolling(); return d; }); },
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
