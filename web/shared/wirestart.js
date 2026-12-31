/* One route for WIRE up (Dec 22 2026, APP-29).
   WIRE up on any cassette, on the website or in the phone app, opens this one window. It runs three checks and then
   steps back: 1 the extension is found, 2 the film is open in the browser, 3 the extension gives the instructions.
   The press is kept on the server (POST /api/wire/start) with the choices already made (Just me or Splice, the
   service), so the extension starts with them and asks nothing twice.
     ScenapseStart.open({ title, how: "single"|"splice", service, film_ref, theatre })  -> true when it took the press
     continue_id (a Watch's number): Continue on an unfinished cassette (BE-23). The extension then opens the film's own
     page, where the Watch was left, and its card carries that Watch on.
   Signed out (the samples) it answers false and the caller keeps its sample. */
(function () {
"use strict";
var W = window, D = document, LV = function () { return W.ScenapseLive; };
var inApp = function () { try { return !!((W.top || W).ScenapseApp || W.ScenapseApp); } catch (e) { return !!W.ScenapseApp; } };
var el = null, S = null, timer = 0, extHere = false, lastFocus = null;
function esc(t) { return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
W.addEventListener("message", function (e) { if (e.source === W && e.data && e.data.scenapse === "ext-here") { extHere = true; if (S) draw(); } });
function say(what) { try { W.postMessage({ scenapse: what }, location.origin); } catch (e) {} }

var CSS = ".wst{position:fixed;inset:0;z-index:1500;display:grid;place-items:center;padding:16px;font:500 14px/1.35 'Instrument Sans',system-ui,sans-serif;color:var(--wst-fg);" +
 "--wst-g:#130102;--wst-c:#260B0C;--wst-t:#4C1A20;--wst-fg:#F3E3E0;--wst-mut:rgba(243,227,224,.7);--wst-ac:#FFB08E;--wst-wash:rgba(176,30,52,.5);--wst-ok:#1E8E4A}" +
 "html.lights .wst{--wst-g:#FAF1EB;--wst-c:#FFFFFF;--wst-t:#F1E2DA;--wst-fg:#2A0A10;--wst-mut:#6E4A43;--wst-ac:#B5481F;--wst-wash:rgba(255,176,142,.6)}" +
 ".wst[hidden]{display:none}.wst-sc{position:absolute;inset:0;background:rgba(10,2,4,.62)}" +
 ".wst-card{position:relative;width:min(420px,100%);max-height:100%;overflow:auto;border-radius:24px;padding:22px 20px 20px;background:radial-gradient(130% 150px at 50% 0,var(--wst-wash),transparent 72%),var(--wst-g)}" +
 ".wst-x{position:absolute;top:16px;right:20px;width:40px;height:40px;margin:0;padding:0;border:0;border-radius:50%;background:var(--wst-c);color:var(--wst-fg);cursor:pointer;display:grid;place-items:center}.wst-x svg{display:block;width:16px;height:16px}" +
 ".wst-k{font:700 12px/1 'Instrument Sans',system-ui,sans-serif;color:var(--wst-ac);margin:0 0 6px}.wst-k i{font-style:normal;color:var(--wst-fg)}" +
 ".wst-h{font:700 30px/1.05 var(--f-display,'Bagnard Sans','Instrument Sans',system-ui,sans-serif);margin:0 48px 14px 0;overflow-wrap:anywhere;color:var(--ws-fg);letter-spacing:0}" +
 ".wst-st{display:flex;align-items:center;gap:12px;background:var(--card-bg,var(--wst-c));border-radius:16px;padding:12px 14px;margin-top:8px;min-height:60px}" +
 ".wst-st.dim{opacity:.45}.wst-st.now{background:var(--wst-t)}" +
 ".wst-d{flex:none;width:30px;height:30px;border-radius:50%;background:var(--wst-t);display:grid;place-items:center;font:700 14px/1 'Instrument Sans',system-ui,sans-serif;color:var(--wst-mut)}" +
 ".wst-st.now .wst-d{background:var(--wst-g)}.wst-st .wst-d.ok{background:var(--wst-ok);color:#fff}.wst-st .wst-d.no{background:#C8283E;color:#fff}" +
 ".wst-d.sp{border:3px solid color-mix(in srgb,var(--wst-ac) 28%,transparent);border-top-color:var(--wst-ac);background:none;animation:wst-sp .9s linear infinite}" +
 "@keyframes wst-sp{to{transform:rotate(360deg)}}@media (prefers-reduced-motion:reduce){.wst-d.sp{animation:none}}" +
 ".wst-st b{display:block;font:650 15px/1.2 'Instrument Sans',system-ui,sans-serif}.wst-st small{display:block;font-size:13px;color:var(--wst-mut);margin-top:2px}" +
 ".wst-b{display:flex;align-items:center;justify-content:center;width:100%;min-height:48px;padding:0 18px;border:0;border-radius:99px;background:#C8283E;color:#FFF3EF;font:700 15px/1.1 'Instrument Sans',system-ui,sans-serif;margin-top:14px;cursor:pointer;text-decoration:none}" +
 ".wst-b.gh{background:var(--wst-t);color:var(--wst-fg);margin-top:8px}.wst-b:focus-visible,.wst-x:focus-visible,.wst-l:focus-visible{outline:2px solid var(--wst-ac);outline-offset:2px}" +
 ".wst-n{margin:7px 0 0;text-align:center;font:400 12.5px/1.3 'Instrument Sans',system-ui,sans-serif;color:var(--wst-mut)}" +
 ".wst-l{display:block;width:100%;margin-top:14px;padding:6px;border:0;background:none;text-align:center;font:600 13.5px/1.2 'Instrument Sans',system-ui,sans-serif;color:var(--wst-ac);cursor:pointer}" +
 ".wst-ps{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px}.wst-p{min-height:48px;padding:6px 12px;border:0;border-radius:14px;background:var(--wst-c);color:var(--wst-fg);font:650 14px/1.15 'Instrument Sans',system-ui,sans-serif;cursor:pointer;overflow-wrap:anywhere}" +
 ".wst-p:hover{background:var(--wst-t)}.wst-p:focus-visible{outline:2px solid var(--wst-ac);outline-offset:2px}.wst-q{margin:14px 2px 0;font:650 14px/1.2 'Instrument Sans',system-ui,sans-serif}" +
 ".wst-big{text-align:center;padding:34px 0 26px}.wst-ic{width:74px;height:74px;border-radius:50%;background:var(--wst-c);margin:0 auto 18px;display:grid;place-items:center;color:var(--wst-ac)}" +
 ".wst-big h3{font:700 25px/1.12 var(--f-display,'Bagnard Sans','Instrument Sans',system-ui,sans-serif);margin:0}.wst-big p{margin:10px 0 0;font-size:13.5px;color:var(--wst-mut)}" +
 "@media (max-width:640px){.wst{place-items:end center;padding:0}.wst-card{width:100%;border-radius:26px 26px 0 0;padding-bottom:calc(20px + var(--sai-bottom,env(safe-area-inset-bottom,0px)))}}";

function mk() {
 if (el) return;
 var st = D.createElement("style"); st.textContent = CSS; D.head.appendChild(st);
 el = D.createElement("div"); el.className = "wst"; el.hidden = true; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "WIRE up");
 el.innerHTML = '<div class="wst-sc"></div><div class="wst-card"><button type="button" class="wst-x" aria-label="Close"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9"/></svg></button><p class="wst-k">WIRE <i>up</i></p><h2 class="wst-h"></h2><div class="wst-body" aria-live="polite"></div></div>';
 D.body.appendChild(el);
 el.querySelector(".wst-sc").addEventListener("click", function () { close(); });
 el.querySelector(".wst-x").addEventListener("click", function () { close(); });
 el.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.stopPropagation(); close(); } });
 el.querySelector(".wst-body").addEventListener("click", act);
}
/* a service as a viewer would say it: the film list's "HBO Max Amazon Channel" is HBO Max inside Prime Video (the extension opens Prime Video for it) */
function plain(n) { n = String(n || ""); var m = /^(.+?) (Amazon|Apple TV|Roku Premium) Channel$/i.exec(n); return m ? m[1] + " on " + (/amazon/i.test(m[2]) ? "Prime Video" : /apple/i.test(m[2]) ? "Apple TV" : "Roku") : n; }
function row(cls, disc, b, small) { return '<div class="wst-st ' + cls + '"><div class="wst-d ' + (disc === "ok" ? "ok" : disc === "no" ? "no" : disc === "sp" ? "sp" : "") + '">' + (disc === "ok" ? "\u2713" : disc === "no" ? "!" : disc === "sp" ? "" : disc) + "</div><div><b>" + b + "</b>" + (small ? "<small>" + small + "</small>" : "") + "</div></div>"; }
var TV = '<button type="button" class="wst-l" data-a="tv">Watching on a TV or in a cinema?</button>';

function draw() {
 if (!S || !el) return;
 var v = S.v || {}, x = v.extension || {}, film = v.film, st = v.start || {}, app = inApp(), t = esc(S.title), h = "", keys = "";
 var last = app ? "3" : "4";     /* set before any row is drawn: the "looking" rows printed "undefined" in the disc */
 var found = !!x.found || (!app && extHere && !S.v), dev = esc(x.label || (app ? "your laptop" : "this browser")), svc = esc(plain(S.service));
 if (S.view === "tv") {
  el.querySelector(".wst-body").innerHTML = row("", "1", "Open Scenapse on your phone", "") + row("", "2", "Ready to WIRE, then This phone", "Press Open") + row("", "3", "Start as the film starts", "Then pocket the phone") +
   (S.theatre ? "" : '<button type="button" class="wst-b gh" data-a="back">Back</button>');
  return;
 }
 if (S.done) {
  if (app) h = '<div class="wst-big"><div class="wst-ic"><svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3" y="4.5" width="18" height="13" rx="2.5"/><path d="M1.5 20.5h21"/></svg></div><h3>Follow the instructions on the extension</h3><p>' + t + "<br>" + dev + "</p></div>";
  else h = row("", "ok", "Extension", dev) + row("", "ok", "Film found", t) + row("now", "ok", "Follow the extension", "It is on the film\u2019s tab") + (extHere ? '<button type="button" class="wst-b" data-a="goto">Go to the film</button>' : "");
  el.querySelector(".wst-body").innerHTML = h; return;
 }
 /* 1 the extension */
 if (!found) {
  var looking = Date.now() - S.at < 4500 && !(S.v && !app && !extHere);
  if (looking) h = row("now", "sp", "Extension", app ? "Looking for your laptop" : "Looking in this browser") + row("dim", "2", "Film", app ? "Open it on the laptop" : "Open it in a tab") + row("dim", last, "Follow the extension", "");
  else if (app) { h = row("now", "no", "No laptop found", "Open Chrome on your laptop"); keys = '<button type="button" class="wst-b gh" data-a="tv">Watching on a TV or in a cinema?</button>'; }
  else { h = row("now", "no", "No extension here", "This browser does not have it"); keys = '<a class="wst-b" href="/get/extension" target="_blank" rel="noopener">Add the extension</a>' + TV; }
  el.querySelector(".wst-body").innerHTML = h + keys; return;
 }
 h = row("", "ok", "Extension", dev);
 /* 2 the phone, on the website only (in the app the phone is the one asking). A viewer with the extension and no app
    hears it here, before the film, not at "Pocket your phone, tap it twice" */
 var ph = v.phone;
 if (!app && ph) {
  if (!ph.found && !S.nophone) {
   h += row("now", "no", "No phone app", "Your phone records your side of the Watch") + row("dim", "3", "Film", "") + row("dim", "4", "Follow the extension", "");
   keys = '<a class="wst-b" href="/get" target="_blank" rel="noopener">Get the app</a><button type="button" class="wst-b gh" data-a="nophone">WIRE up without my phone</button>';
   film = null; st = { halt: 1 };
  }
  else h += !ph.found ? row("", "no", "Without your phone", "Only the laptop records") : ph.online ? row("", "ok", "Phone", esc(ph.label || "Ready")) : row("", "no", "Open Scenapse on your phone", esc(ph.label || "It records your side"));
 }
 /* 3 the film */
 if (st.halt) { /* the phone question comes first */ }
 else if (film && film.match) {
  var where = [film.title || S.title, film.service].filter(Boolean).map(esc).join(" on ");
  if (app) h = '<div class="wst-big"><div class="wst-ic"><svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3" y="4.5" width="18" height="13" rx="2.5"/><path d="M1.5 20.5h21"/></svg></div><h3>Follow the instructions on the extension</h3><p>' + where + "<br>" + dev + "</p></div>";
  else { h += row("", "ok", "Film found", where + ", held at the start") + row("now", last, "Follow the extension", "It is waiting on the film\u2019s tab"); if (extHere) keys = '<button type="button" class="wst-b" data-a="goto">Go to the film</button>'; }
 } else if (film && film.title && S.skip !== film.title) {
  h += row("now", "no", esc(film.title) + " is playing", "Not " + t);
  keys = '<button type="button" class="wst-b" data-a="swap">WIRE up ' + esc(film.title) + '</button><button type="button" class="wst-b gh" data-a="keep">Keep waiting for ' + t + "</button>";
 } else if (st.open_asked && st.cant_open) {
  h += row("now", "no", "Open it yourself", "The extension has no address for " + (svc || "that service")) + row("dim", last, "Follow the extension", "");
 } else if (st.open_asked) {
  h += row("now", "sp", st.opened ? "Opened " + (svc || "it") : "Opening " + (svc || "it"), st.opened ? "Start " + t + " there" : "In " + dev) + row("dim", last, "Follow the extension", "It takes over on the film");
 } else if (!svc && !S.self) {
  /* no service known (a suggestion cassette, or "At home, another way"): ask where, and the answer opens it. His words,
     Dec 22 2026: "shouldn't it give me the option to click open it on chrome..?" */
  h += row("now", "sp", "Film not open yet", app ? "On your laptop" : "Looking through your tabs") + row("dim", last, "Follow the extension", "It takes over on the film");
  keys = '<p class="wst-q">Open it in ' + dev + ", on</p>" + '<div class="wst-ps">' + (S.places || []).map(function (n, i) { return '<button type="button" class="wst-p" data-a="place" data-i="' + i + '">' + esc(plain(n)) + "</button>"; }).join("") + "</div>" +
   '<button type="button" class="wst-b gh" data-a="self">I will open it myself</button>';
 } else if (S.self || !svc) {
  h += row("now", "sp", "Waiting for the film", "Open " + t + " in " + dev) + row("dim", last, "Follow the extension", "It takes over on the film");
 } else {
  h += row("now", "sp", "Film not open yet", app ? "On your laptop" : "Looking through your tabs") + row("dim", last, "Follow the extension", "It takes over on the film");
  keys = '<button type="button" class="wst-b" data-a="open">Open it in ' + dev + '</button><p class="wst-n">Extension opens the movie in ' + dev + '</p><button type="button" class="wst-b gh" data-a="self">I will open it myself</button>';
 }
 var body = el.querySelector(".wst-body"), html = h + keys;
 if (body.__h !== html) { var a = D.activeElement && D.activeElement.getAttribute && D.activeElement.getAttribute("data-a"); body.innerHTML = html; body.__h = html; if (a) { var f = body.querySelector('[data-a="' + a + '"]'); if (f) try { f.focus({ preventScroll: true }); } catch (e) {} } }
}
function api(path, json) { var L = LV(); return L.api(path, json === undefined ? undefined : { json: json }); }
function take(v) { if (!S || !v) return; S.v = v; if (v.done || (v.watch && !v.start)) { S.done = true; stop(); setTimeout(function () { if (S && S.done) close(true); }, inApp() ? 6000 : 4000); } draw(); }
function poll() { if (!S || S.done) return; api("/api/wire/start").then(take, function () {}); }
function stop() { clearInterval(timer); timer = 0; }
function act(e) {
 var b = e.target.closest("[data-a]"); if (!b || !S) return; var a = b.getAttribute("data-a");
 if (a === "open") { S.self = false; api("/api/wire/start/open", {}).then(function (v) { take(v); say("ext-start"); }, function () {}); }
 else if (a === "place") {
  S.service = (S.places || [])[+b.getAttribute("data-i")] || ""; if (!S.service) return; S.self = false;
  api("/api/wire/start", { title: S.title, how: S.how, service: S.service, film_ref: S.film_ref || null, plan_id: S.plan_id || null, continue_id: S.continue_id || null })
   .then(function () { return api("/api/wire/start/open", {}); }).then(function (v) { take(v); say("ext-start"); }, function () { draw(); });
 }
 else if (a === "self") { S.self = true; draw(); }
 else if (a === "nophone") { S.nophone = true; draw(); }
 else if (a === "goto") say("ext-goto");
 else if (a === "keep") { S.skip = S.v && S.v.film && S.v.film.title; S.self = true; draw(); }
 else if (a === "swap") { S.title = S.v.film.title; el.querySelector(".wst-h").textContent = S.title; press(); }
 else if (a === "back") { S.view = ""; el.querySelector(".wst-body").__h = ""; draw(); }
 else if (a === "tv") {
  if (inApp()) { api("/api/wire/start/cancel", {}).then(null, function () {}); try { (W.top || W).location.href = "app-record.html"; } catch (x) { location.href = "app-record.html"; } return; }
  S.view = "tv"; draw();
 }
}
/* where this film plays, for the question above: the film's own places (streaming first), else the services the extension can open */
var OPENS = ["Netflix", "Prime Video", "Disney+", "Max", "Hulu", "Apple TV", "YouTube", "Peacock"];
function places() {
 var mine = S, set = function (f) {
  if (S !== mine) return; var p = (f && f.places) || {}, out = [], seen = {};
  (Array.isArray(p) ? p : (p.stream || []).concat(p.rent || [], p.buy || [])).forEach(function (x) { var n = x && x.name; if (n && !seen[n.toLowerCase()] && out.length < 6) { seen[n.toLowerCase()] = 1; out.push(n); } });
  if (out.length) { S.places = out; if (f.ref && !S.film_ref) S.film_ref = f.ref; draw(); }
 };
 var byRef = function (ref) { return api("/api/film-places?ref=" + encodeURIComponent(ref) + "&title=" + encodeURIComponent(S.title)).then(set); };
 if (S.film_ref) return byRef(S.film_ref).then(null, function () {});
 api("/api/film-search?q=" + encodeURIComponent(S.title)).then(function (d) {
  if (S !== mine) return; var fs = (d && d.films) || [], t = S.title.toLowerCase(), f = fs.filter(function (x) { return (x.title || "").toLowerCase() === t; })[0];
  if (f) { set(f); if (f.ref) byRef(f.ref).then(null, function () {}); }
 }).then(null, function () {});
}
function press() {
 api("/api/wire/start", { title: S.title, how: S.how, service: S.service, film_ref: S.film_ref || null, plan_id: S.plan_id || null, continue_id: S.continue_id || null }).then(function (v) { take(v); say("ext-start"); try { ((W.top || W).scenapseWired || W.scenapseWired || function () {})(); } catch (e) {} }, function () { draw(); });
}
function fit() {
 if (!el) return; var vv = W.visualViewport, w = vv && vv.width, full = D.documentElement.clientWidth;
 if (w && full - w > 1) { el.style.right = "auto"; el.style.width = Math.round(w) + "px"; } else { el.style.right = ""; el.style.width = ""; }
}
W.addEventListener("resize", fit); if (W.visualViewport) W.visualViewport.addEventListener("resize", fit);
function open(o) {
 var L = LV(); if (!L || !L.signed || !o || !o.title) return false;
 if (o.theatre && inApp()) { try { (W.top || W).location.href = "app-record.html"; } catch (x) { location.href = "app-record.html"; } return true; }   /* a cinema has no browser: the phone records by itself */
 mk(); stop(); lastFocus = D.activeElement;
 S = { title: String(o.title), how: o.how === "splice" ? "splice" : "single", service: String(o.service || ""), film_ref: o.film_ref || null, plan_id: +o.plan_id || null, continue_id: +o.continue_id || null, nophone: false, places: OPENS.slice(), theatre: !!o.theatre, at: Date.now(), v: null, view: o.theatre ? "tv" : "", self: false, done: false, skip: "" };
 el.querySelector(".wst-h").textContent = S.title; el.querySelector(".wst-body").__h = ""; el.hidden = false; D.documentElement.style.overflow = "hidden"; fit();
 draw(); try { var c = el.querySelector(".wst-card"); c.tabIndex = -1; c.style.outline = "none"; c.focus({ preventScroll: true }); } catch (e) {}
 if (S.theatre) return true;
 say("ext-ping"); press(); if (!S.service) places();
 timer = setInterval(poll, 2000); setTimeout(draw, 4600);
 return true;
}
function close(quiet) {
 if (!S) return; var done = S.done; stop(); S = null; if (el) el.hidden = true; D.documentElement.style.overflow = "";
 if (!done && !quiet) try { api("/api/wire/start/cancel", {}).then(null, function () {}); } catch (e) {}
 if (lastFocus && lastFocus.focus) try { lastFocus.focus({ preventScroll: true }); } catch (e) {}
}
W.ScenapseStart = { open: open, close: close, isOpen: function () { return !!S; } };
})();
