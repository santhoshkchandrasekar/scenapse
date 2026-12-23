/* Scenapse · Report a bug. One file for the website, the V3 screens inside both apps, and the extension popup.

   Load it as a file of its own, after guard.js:   <script src="shared/bugreport.js"></script>
   Open the sheet from any button or link:         window.scBug.open()      or give the element   data-bug
   A small button on every screen (testing only):  <script src="shared/bugreport.js" data-float></script>
   Hide that button for a while (a recording):     window.scBug.hide(true)   then   window.scBug.hide(false)

   What a report holds: what the tester typed, an optional screenshot they pick, and, so they do not have to type it,
   the screen they were on, the device and system, the build, the size of the screen, and the problems guard.js saw on
   this page (window.scGuard.problems). Never: the sign-in token, what they typed elsewhere, query strings.
   The sheet shows exactly what will be sent before it is sent.

   It goes to POST <server>/api/feedback with kind "bug". The team gets it by email and on the ops page.

   A host can fill in what the page cannot know:   window.scBugInfo = { device, os, version, server, token, surface }
   (the apps set device, os and version from native; the extension sets server, token and its version). */
(function (W) {
"use strict";
if (W.scBug) return;
var D = W.document, shot = null, open_ = false, last = null;

function ss(k) { try { return W.sessionStorage.getItem(k) || ""; } catch (e) { return ""; } }
function info() { return W.scBugInfo || {}; }
function surface() {
 if (info().surface) return info().surface;
 if (W.scGuard && W.scGuard.surface) return W.scGuard.surface === "ext" ? "extension" : W.scGuard.surface;
 return /^(chrome|moz)-extension:$/.test(location.protocol) ? "extension" : "web";
}
function server() {
 var s = info().server || ss("scenapse-web-server") || W.SCENAPSE_SERVER || "";
 if (!s && surface() === "web" && /^https?:$/.test(location.protocol)) s = location.origin;
 return String(s).replace(/\/+$/, "");
}
function token() { return info().token || ss("scenapse-web-token"); }
function page() {
 var p = (location.pathname.split("/").pop() || "index.html").slice(0, 80), h = (location.hash || "").replace(/[=?&].*$/, "").slice(0, 40);
 return p + (/^#[a-z0-9_-]+$/i.test(h) ? h : "");
}
function system() {
 var u = navigator.userAgent || "", m, dev = "", os = "";
 if ((m = u.match(/Android ([\d.]+)(?:; ([^;)]+?))?(?: Build|\)|;)/))) { os = "Android " + m[1]; dev = (m[2] || "").trim(); if (/^(K|wv)$/.test(dev)) dev = "Android phone"; }
 else if ((m = u.match(/(iPhone|iPad|iPod).*? OS ([\d_]+)/))) { dev = m[1]; os = "iOS " + m[2].replace(/_/g, "."); }
 else if (/Windows NT/.test(u)) { dev = "Windows computer"; os = "Windows"; }
 else if ((m = u.match(/Mac OS X ([\d_]+)/))) { dev = "Mac"; os = "macOS " + m[1].replace(/_/g, "."); }
 else if (/CrOS/.test(u)) { dev = "Chromebook"; os = "ChromeOS"; }
 else if (/Linux/.test(u)) { dev = "Linux computer"; os = "Linux"; }
 var b = (u.match(/(Edg|OPR|Firefox|Chrome|CriOS|FxiOS)\/(\d+)/) || u.match(/Version\/(\d+).*(Safari)/) || []);
 var br = b.length ? (b[2] === "Safari" ? "Safari " + b[1] : ({ Edg: "Edge", OPR: "Opera", CriOS: "Chrome", FxiOS: "Firefox" }[b[1]] || b[1]) + " " + b[2]) : "";
 return { device: info().device || dev, os: (info().os || os) + (br && surface() !== "android" && surface() !== "ios" ? ", " + br : "") };
}
function version() {
 /* the one version line (shared/version.js), then what the host knows beyond it (the app's screens bundle) */
 var line = (W.scVersion && W.scVersion.line) || "", host = info().version ? String(info().version) : "";
 if (line) return host && !/^extension /.test(host) ? line + " | " + host : line;
 if (host) return host;
 try { if (W.chrome && chrome.runtime && chrome.runtime.getManifest) return "extension " + chrome.runtime.getManifest().version; } catch (e) { }
 var m = D.querySelector('meta[name="scenapse-build"]');
 return (m && m.content) || W.SCENAPSE_BUILD || "";
}
function errors() {
 var ps = (W.scGuard && W.scGuard.problems) || [];
 return ps.slice(-20).map(function (p) { return (p.kind + ": " + p.message + (p.detail ? " | " + p.detail : "")).slice(0, 500); });
}
function gather() {
 var s = system(), l = D.documentElement.classList.contains("lights") || D.documentElement.getAttribute("data-lights") === "on";
 return { page: page(), surface: surface(), device: s.device, os: s.os, version: version(),
  viewport: W.innerWidth + "x" + W.innerHeight + "@" + (Math.round((W.devicePixelRatio || 1) * 10) / 10), lights: l ? "on" : "off", errors: errors() };
}

function css() {
 if (D.getElementById("bug-css")) return;
 var st = D.createElement("style"); st.id = "bug-css";
 st.textContent =
  ".bug-ov{position:fixed;inset:0;z-index:2147483640;display:grid;place-items:end center;padding:16px;background:rgba(10,4,5,.78);overflow:auto}" +
  "@media (min-width:641px){.bug-ov{place-items:center}}" +
  ".bug-sh{box-sizing:border-box;width:min(480px,100%);max-height:calc(100dvh - 32px);overflow:auto;padding:24px;border-radius:24px;background:var(--card-bg,var(--lo-float,#321112));color:#F3E3E0;" +
  "box-shadow:0 0 0 1px var(--lo-float-ring,rgba(243,227,224,.2)),0 40px 80px -30px #000;font:400 15px/1.45 \"Instrument Sans\",system-ui,-apple-system,\"Segoe UI\",sans-serif;text-align:left}" +
  ":root.lights .bug-sh,:root[data-lights=on] .bug-sh{background:#FBEFE9;color:#2A1114;box-shadow:0 0 0 1px rgba(42,17,20,.14),0 40px 80px -30px rgba(0,0,0,.5)}" +
  ".bug-sh *{box-sizing:border-box}.bug-sh h2{margin:0 0 4px;font:600 20px/1.25 inherit;font-family:inherit}.bug-sh p{margin:0}" +
  ".bug-sub{opacity:.72}" +
  ".bug-sh label{display:block;margin:16px 0 8px;font-weight:600}" +
  ".bug-sh textarea{display:block;width:100%;min-height:112px;resize:vertical;padding:12px 16px;border-radius:16px;border:1px solid rgba(128,128,128,.45);background:rgba(128,128,128,.12);color:inherit;font:inherit}" +
  ".bug-sh textarea:focus-visible,.bug-sh button:focus-visible,.bug-fab:focus-visible{outline:3px solid #FF8E9B;outline-offset:2px}" +
  ".bug-row{display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin-top:12px}" +
  ".bug-pick,.bug-no{min-height:44px;padding:0 16px;border-radius:999px;border:1px solid rgba(128,128,128,.5);background:none;color:inherit;font:600 15px/1 inherit;font-family:inherit;cursor:pointer}" +
  ".bug-no{border-color:transparent;text-decoration:underline;text-underline-offset:3px;padding:0 8px}" +
  ".bug-th{display:flex;align-items:center;gap:8px;font-size:14px}.bug-th img{width:44px;height:44px;object-fit:cover;border-radius:8px;box-shadow:0 0 0 1px rgba(128,128,128,.4)}" +
  ".bug-what{margin-top:16px;padding:12px 16px;border-radius:16px;background:rgba(128,128,128,.12);font-size:13.5px;line-height:1.5}" +
  ".bug-what summary{cursor:pointer;font-weight:600;min-height:24px}.bug-what dl{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;margin:8px 0 0}.bug-what dt{opacity:.65}.bug-what dd{margin:0;overflow-wrap:anywhere}" +
  ".bug-go{min-height:48px;padding:0 24px;border:0;border-radius:999px;background:#C8202A;color:#fff;font:600 16px/1 inherit;font-family:inherit;cursor:pointer}.bug-go[disabled]{opacity:.55}" +
  ".bug-msg{min-height:20px;margin-top:8px!important;font-weight:500}.bug-msg.bad{color:#FF9A6B}:root.lights .bug-msg.bad,:root[data-lights=on] .bug-msg.bad{color:#A73C00}" +
  ".bug-fab{position:fixed;z-index:60;right:max(12px,var(--sai-right,env(safe-area-inset-right,0px)));bottom:calc(max(12px,var(--sai-bottom,env(safe-area-inset-bottom,0px))) + var(--bug-lift,0px));opacity:.86;transition:opacity .18s ease,bottom .18s ease;display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 16px 0 12px;" +
  "border-radius:999px;border:1px solid rgba(243,227,224,.22);background:rgba(26,13,15,.86);color:#F3E3E0;font:600 14px/1 \"Instrument Sans\",system-ui,sans-serif;cursor:pointer;-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);box-shadow:0 8px 24px -8px rgba(0,0,0,.6)}" +
  ":root.lights .bug-fab,:root[data-lights=on] .bug-fab{background:rgba(251,239,233,.9);color:#2A1114;border-color:rgba(42,17,20,.2)}" +
  ".bug-fab svg{width:20px;height:20px;flex:none}" +
  /* phones: a round icon that sits above the tab bar, never on it */
  ".bug-fab.away{opacity:0;pointer-events:none}@media print{.bug-fab{display:none}}" +
  "@media (prefers-reduced-motion:reduce){.bug-fab{transition:none}}" +
  "@media (max-width:640px){.bug-fab{width:44px;padding:0;justify-content:center}.bug-fab span{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}}" +
  "@media (prefers-reduced-motion:no-preference){.bug-sh{animation:bug-in .22s cubic-bezier(.2,.7,.2,1)}@keyframes bug-in{from{transform:translateY(16px);opacity:0}}}";
 D.head.appendChild(st);
}
var ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 9a4 4 0 0 1 8 0v6a4 4 0 0 1-8 0z"/><path d="M12 13v6M9 5.5 7.5 4M15 5.5 16.5 4M8 11H4.5M19.5 11H16M8 15l-3 2M16 15l3 2"/></svg>';
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

// A picked picture is drawn small enough to send: longest side 1600 px, JPEG.
function shrink(file, done) {
 var img = new Image(), url = URL.createObjectURL(file);
 img.onload = function () {
  var k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight)), c = D.createElement("canvas");
  c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
  var q = 0.82, out = c.toDataURL("image/jpeg", q);
  while (out.length > 2400000 && q > 0.4) { q -= 0.12; out = c.toDataURL("image/jpeg", q); }
  done(out.length <= 2400000 ? out : null);
 };
 img.onerror = function () { URL.revokeObjectURL(url); done(null); };
 img.src = url;
}

function close() {
 var ov = D.getElementById("bug-ov"); if (ov) ov.remove();
 open_ = false; shot = null; D.removeEventListener("keydown", keys, true);
 show();
 if (last && last.focus) try { last.focus(); } catch (e) { }
}
function keys(e) {
 var ov = D.getElementById("bug-ov"); if (!ov) return;
 if (e.key === "Escape") { e.stopPropagation(); close(); return; }
 if (e.key !== "Tab") return;
 var f = ov.querySelectorAll("textarea,button,summary,input:not([hidden])"), a = f[0], z = f[f.length - 1];
 if (e.shiftKey && D.activeElement === a) { e.preventDefault(); z.focus(); }
 else if (!e.shiftKey && D.activeElement === z) { e.preventDefault(); a.focus(); }
}

function open(opts) {
 if (open_) return; open_ = true; css(); last = D.activeElement; show();
 var g = gather(), n = g.errors.length;
 if (opts && opts.from) g.page = String(opts.from).slice(0, 80);
 var ov = D.createElement("div"); ov.className = "bug-ov"; ov.id = "bug-ov"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-labelledby", "bug-h");
 var rows = [["Screen", g.page], ["Device", [g.device, g.os].filter(Boolean).join(", ")], ["Build", g.version], ["Screen size", g.viewport + ", Lights " + g.lights]]
  .filter(function (r) { return r[1]; }).map(function (r) { return "<dt>" + r[0] + "</dt><dd>" + esc(r[1]) + "</dd>"; }).join("");
 if (n) rows += "<dt>Errors</dt><dd>" + g.errors.map(esc).join("<br>") + "</dd>";
 ov.innerHTML = '<div class="bug-sh"><h2 id="bug-h">Report a bug</h2><p class="bug-sub">It goes straight to the builder.</p>' +
  '<label for="bug-t">What went wrong?</label><textarea id="bug-t" maxlength="4000" placeholder="What you did, and what happened instead"></textarea>' +
  '<div class="bug-row"><button type="button" class="bug-pick" id="bug-pick">Add a screenshot</button><span class="bug-th" id="bug-th" hidden></span><input type="file" id="bug-f" accept="image/*" hidden></div>' +
  '<details class="bug-what"><summary>Sent with it: this screen, your device' + (n ? ", " + n + " recent error" + (n > 1 ? "s" : "") : "") + '</summary><dl>' + rows + '</dl></details>' +
  '<p class="bug-msg" id="bug-m" role="status" aria-live="polite"></p>' +
  '<div class="bug-row"><button type="button" class="bug-go" id="bug-go">Send report</button><button type="button" class="bug-no" id="bug-no">Cancel</button></div></div>';
 D.body.appendChild(ov);
 var $ = function (i) { return D.getElementById(i); }, msg = function (t, bad) { $("bug-m").textContent = t; $("bug-m").className = "bug-msg" + (bad ? " bad" : ""); };
 ov.addEventListener("click", function (e) { if (e.target === ov) close(); });
 D.addEventListener("keydown", keys, true);
 $("bug-no").onclick = close;
 $("bug-pick").onclick = function () { if (shot) { shot = null; $("bug-th").hidden = true; this.textContent = "Add a screenshot"; $("bug-f").value = ""; } else $("bug-f").click(); };
 $("bug-f").onchange = function () {
  var f = this.files && this.files[0]; if (!f) return;
  msg("Preparing the picture…");
  shrink(f, function (d) {
   if (!d) return msg("That picture could not be read. The report can still be sent without it.", true);
   shot = d; msg(""); $("bug-th").innerHTML = '<img alt="Your screenshot" src="' + d + '">Attached'; $("bug-th").hidden = false; $("bug-pick").textContent = "Remove screenshot";
  });
 };
 $("bug-go").onclick = function () {
  var t = $("bug-t").value.trim(), b = this;
  if (t.length < 2) { msg("Tell us in a few words what went wrong.", true); $("bug-t").focus(); return; }
  var srv = server(); if (!srv && surface() !== "web") return msg("Scenapse is not connected to its server here. Write to scenapse.studio@gmail.com instead.", true);
  var body = { text: t, kind: "bug", page: g.page, surface: g.surface, device: g.device, os: g.os, version: g.version, viewport: g.viewport, lights: g.lights, errors: g.errors };
  if (shot) body.screenshot = shot;
  var h = { "Content-Type": "application/json" }, tk = token(); if (tk) h.Authorization = "Bearer " + tk;
  b.disabled = true; msg("Sending…");
  fetch(srv + "/api/feedback", { method: "POST", headers: h, body: JSON.stringify(body) }).then(function (r) {
   if (r.status === 429) throw new Error("That is a lot of reports in one hour. Try again a little later.");
   if (!r.ok) throw new Error("It did not send (" + r.status + "). Try again, or write to scenapse.studio@gmail.com.");
   return r.json();
  }).then(function () {
   ov.querySelector(".bug-sh").innerHTML = '<h2 id="bug-h">Sent. Thank you.</h2><p class="bug-sub">We read every report. If we need more, we will write to your account email.</p><div class="bug-row"><button type="button" class="bug-go" id="bug-ok">Done</button></div>';
   $("bug-ok").onclick = close; $("bug-ok").focus();
   try { D.dispatchEvent(new CustomEvent("scenapse:bug-sent")); } catch (e) { }
  }, function (er) { b.disabled = false; msg(er.message && !/Failed to fetch|NetworkError|Load failed/.test(er.message) ? er.message : "No connection. Your words are still here; try again in a moment.", true); });
 };
 setTimeout(function () { var t = $("bug-t"); if (t) t.focus(); }, 30);
}

/* The floating button must never sit on, or steal a tap from, anything else.
   - Layer: z-index 60, one below the tab bar (61), so every sheet, menu and overlay of the site covers it.
   - Place: it looks at everything else pinned to the screen where it wants to sit, things that ignore taps included (tab bar, the "more" button, the WIRE
     bar, the app download pill) and rests 12 px above the highest of them. Checked again after every tap and resize.
   - Away: while the page scrolls, while someone types (the keyboard), in full screen, while its own sheet is open,
     whenever a host says so (scBug.hide(true), e.g. during a recording), and if no clear spot exists.
   It still floats over scrolling content when the page is at rest, as the tab bar does; scrolling moves that content out. */
var fabEl = null, hostHide = false, scrolling = false, scrollT = 0, placeT = 0;
var pins = [], pinsAt = 0;
function scan() {                           // everything pinned to the screen, found by walking the page (a few ms)
 pins = []; pinsAt = Date.now();
 var all = D.body.getElementsByTagName("*");
 for (var i = 0; i < all.length; i++) {
  var e = all[i]; if (e === fabEl || e.id === "bug-ov") continue;
  var p = W.getComputedStyle(e).position;
  if (p === "fixed" || p === "sticky") pins.push(e);
 }
}
function blockers(x, y, w, h) {             // the top edge of the highest pinned thing touching a w x h box at x, y
 var top = null, area = W.innerWidth * W.innerHeight;
 for (var i = 0; i < pins.length; i++) {
  var e = pins[i]; if (!e.isConnected) continue;
  var r = e.getBoundingClientRect();
  if (!r.width || !r.height || r.width * r.height > area * 0.5) continue;      // nothing there, or a backdrop
  if (r.left >= x + w || r.right <= x || r.top >= y + h || r.bottom <= y) continue;
  var cs = W.getComputedStyle(e);
  if (cs.display === "none" || cs.visibility === "hidden" || +cs.opacity === 0) continue;
  if (top === null || r.top < top) top = r.top;
 }
 return top;                                // null = clear
}
function place(fresh) {
 if (!fabEl) return;
 if (fresh === true || Date.now() - pinsAt > 6000) scan();
 var w = fabEl.offsetWidth || 44, h = fabEl.offsetHeight || 44, base = 12, lift = 0, ok = false;
 var x = fabEl.getBoundingClientRect().left;
 for (var n = 0; n < 6; n++) {
  var y = W.innerHeight - base - lift - h;
  if (y < W.innerHeight * 0.4) break;        // never climb into the middle of the screen
  var top = blockers(x, y - 8, w, h + 16);   // 8 px of air above and below
  if (top === null) { ok = true; break; }
  lift = Math.max(lift + 8, W.innerHeight - top + 12 - base);
 }
 fabEl.style.setProperty("--bug-lift", lift + "px");
 fabEl.dataset.clear = ok ? "1" : "0";
 show();
}
function typing() { var a = D.activeElement; return !!a && a !== fabEl && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && !/^(checkbox|radio|button|submit|range|file)$/.test(a.type || "") || a.isContentEditable); }
function show() {
 if (!fabEl) return;
 var away = hostHide || scrolling || open_ || typing() || !!(D.fullscreenElement || D.webkitFullscreenElement) || fabEl.dataset.clear === "0";
 fabEl.classList.toggle("away", away);
 fabEl.tabIndex = away ? -1 : 0; fabEl.setAttribute("aria-hidden", away ? "true" : "false");
}
function later(ms) { clearTimeout(placeT); placeT = setTimeout(function () { place(true); }, ms); }
function fab() {
 if (D.getElementById("bug-fab") || !D.body) return; css();
 var b = D.createElement("button"); b.type = "button"; b.id = "bug-fab"; b.className = "bug-fab away"; b.dataset.clear = "0"; b.innerHTML = ICON + "<span>Report a bug</span>";
 b.setAttribute("aria-label", "Report a bug"); b.onclick = function () { open(); }; D.body.appendChild(b); fabEl = b;
 W.addEventListener("scroll", function () { scrolling = true; show(); clearTimeout(scrollT); scrollT = setTimeout(function () { scrolling = false; place(true); }, 500); }, { passive: true, capture: true });
 W.addEventListener("resize", function () { later(150); }, { passive: true });
 ["click", "touchend", "keyup", "focusin", "focusout", "fullscreenchange", "webkitfullscreenchange", "hashchange", "popstate"].forEach(function (ev) {
  D.addEventListener(ev, function () { show(); later(380); }, { passive: true, capture: true });
  if (ev === "hashchange" || ev === "popstate") W.addEventListener(ev, function () { later(380); });
 });
 [60, 1200, 3500].forEach(function (ms) { setTimeout(function () { place(true); }, ms); });      // the tab bar and pills arrive a little after load
 // hints and pills come and go on their own: look again every second and a half while the page is in front
 setInterval(function () { if (!D.hidden && !scrolling && !open_ && !hostHide) place(); }, 1500);
}
function hide(yes) { hostHide = !!yes; show(); if (!yes) later(60); }
D.addEventListener("click", function (e) {
 var t = e.target && e.target.closest && e.target.closest("[data-bug]"); if (!t) return;
 e.preventDefault(); open({ from: t.getAttribute("data-bug") || undefined });
});
W.scBug = { open: open, close: close, gather: gather, float: fab, hide: hide, place: place, icon: ICON };
var me = D.currentScript;
if (me && me.hasAttribute("data-float")) { if (D.body) fab(); else D.addEventListener("DOMContentLoaded", fab); }
})(window);
