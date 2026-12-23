/* Scenapse Sneak Peek (Santhosh, Dec 8 2026): look round the app with its samples before making an account.
   On when a page opens with ?peek=1, or when this tab already took a Sneak Peek (sessionStorage "scenapse-peek" = "1",
   set by the landing's Sneak Peek keys and by the apps' welcome screen). Off, and forgotten, the moment there is a
   sign-in: a web token in this tab, or the app's own sign-in in localStorage "scenapse-app".
   While on:
     - shared/live.js stays off, so every page shows its samples and nothing calls the server or the AI.
     - Ready to WIRE says Sneak Peek (the phone strip and the desktop bar key) and opens a short note with Create an
       account and Sign in. On desktop the bar's account spot is a Create an account key.
     - every key that would record, ask, save, share or set something up opens a card instead: "Create an account
       to ...", with Create an account, Keep looking and Sign in. Looking round still works: cassettes, Wind up,
       Splices, World's View, Mixtapes, Before you watch and the Booth's own sample questions.
   Create an account and Sign in go to the landing's counter and ticket (index.html#join, #signin), or in the apps
   to their welcome screen (app-welcome.html#create, #signin).
   Load before shared/live.js.   window.ScenapsePeek = { on, app, go(kind), ask(verb) } */
(function (W) {
"use strict";
var D = W.document, R = D.documentElement;
function ss(k) { try { return W.sessionStorage.getItem(k) || ""; } catch (e) { return ""; } }
function appSigned() { try { var a = JSON.parse(W.localStorage.getItem("scenapse-app") || "{}"); return !!(a.token && a.server); } catch (e) { return false; } }
var APP = !!(W.ScenapseApp || (W.Capacitor && W.Capacitor.isNativePlatform && W.Capacitor.isNativePlatform()));
var Q = /[?&]peek=1(&|$)/.test(location.search);
var SIGNED = !!ss("scenapse-web-token") || appSigned();
var ON = !SIGNED && (Q || ss("scenapse-peek") === "1");
try {
 if (SIGNED) W.sessionStorage.removeItem("scenapse-peek");
 else if (Q) {
  W.sessionStorage.setItem("scenapse-peek", "1");
  /* the flag is kept, so the address can lose its ?peek=1 */
  if (ss("scenapse-peek") === "1" && W.history && history.replaceState) history.replaceState(history.state, "", location.pathname + location.search.replace(/([?&])peek=1(&|$)/, function (m, a, b) { return b ? a : ""; }).replace(/[?&]$/, "") + location.hash);
 }
} catch (e) {}

function dest(kind) {
 if (APP) return "app-welcome.html#" + (kind === "signin" ? "signin" : "create");
 return "index.html#" + (kind === "signin" ? "signin" : "join");
}
function go(kind) {
 var u = dest(kind);
 try { W.top.location.href = u; } catch (e) { location.href = u; }
}
var api = { on: ON, app: APP, go: go, ask: function () {} };
W.ScenapsePeek = api;
if (!ON) return;
R.classList.add("pk");

/* a Room link that would start a Watch on arrival (room.html#wire-<film>) asks for an account instead */
var askOnLoad = "";
if (/^#wire[-=]/.test(location.hash)) {
 askOnLoad = "wire";
 try { history.replaceState(history.state, "", location.pathname + location.search); } catch (e) {}
}

var EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/></svg>';
var SAY = {
 peek: ["This is a Sneak Peek", "Everything here is a sample Watch, Splice or answer. Nothing you do here is recorded or saved."],
 wire: ["Create an account to WIRE up", "Your own Watch records to your own account. A Sneak Peek only plays samples."],
 ask: ["Create an account to ask your own", "Your questions read your own Rack. The sample questions here still play their sample answers."],
 overdub: ["Create an account to Overdub", "Overdubs are your own words on your own REelVIEW."],
 save: ["Create an account to keep it", "Nothing is saved in a Sneak Peek."],
 share: ["Create an account to share", "You share your own REelVIEWs. These are samples."],
 gadgets: ["Create an account to set up your gadgets", "Your phone, laptop and watch connect to your account."],
 taste: ["Create an account to save your taste", "Your taste and where you watch belong to your account."]
};

var CSS = [
/* phones: the Sneak Peek strip takes Ready to WIRE's place */
".ap-wire.pk-wire .pk-wh{display:flex;align-items:center;gap:6px;height:48px;padding:0 4px 0 2px}",
".pk-wtg{all:unset;box-sizing:border-box;flex:1;min-width:0;display:flex;align-items:center;gap:9px;height:44px;padding:0 6px 0 12px;border-radius:22px;cursor:pointer;-webkit-tap-highlight-color:transparent}",
".pk-wtg:focus-visible{outline:2px solid #FFB08E;outline-offset:2px}",
".pk-eye{display:grid;place-items:center;width:22px;height:22px;flex:none;color:#FFB08E}",
":root.lights .pk-eye{color:#B5481F}",
".pk-eye svg{width:20px;height:20px;display:block}",
".pk-wire .ap-wt{flex:none}",
".pk-sm{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:500 13px/1 \"Instrument Sans\",system-ui,sans-serif;opacity:.66}",
".ap-wire .pk-join,.sc-bar .pk-join{all:unset;box-sizing:border-box;position:relative;flex:none;display:inline-flex;align-items:center;justify-content:center;height:40px;padding:0 15px;border-radius:99px;background:#C8283E;color:#F7EDE9;font:600 14px/1 \"Instrument Sans\",system-ui,sans-serif;letter-spacing:0;text-transform:none;white-space:nowrap;cursor:pointer;-webkit-tap-highlight-color:transparent}",
".ap-wire .pk-join::after,.sc-bar .pk-join::after{content:\"\";position:absolute;inset:-4px -2px}",
":root.lights .ap-wire .pk-join{background:#7A1422}",
".ap-wire .pk-join:focus-visible,.sc-bar .pk-join:focus-visible{outline:2px solid #FFB08E;outline-offset:2px}",
".pk-wbody{padding:2px 18px 16px 45px;font:500 14px/1.45 \"Instrument Sans\",system-ui,sans-serif}",
".pk-wbody p{margin:0 0 10px;opacity:.82}",
".pk-wbody p.pk-alt{margin:0;opacity:1}",
".pk-wbody a{color:inherit;font-weight:650;text-decoration:underline;text-underline-offset:3px;display:inline-block;padding:10px 2px;margin:-10px -2px}",
".ap-wire.pk-wire .ap-wb>div{overflow:hidden;min-height:0}",
".ap-wire.pk-wire .pk-wbody{opacity:0;transition:opacity .25s}",
".ap-wire.pk-wire.on .pk-wbody{opacity:1}",
"@media (max-width:374px){.pk-sm{display:none}}",
"@media (max-width:339px){.pk-eye{display:none}.ap-wire .pk-join{padding:0 12px;font-size:13px}}",
/* desktop: the bar key and its note */
"html.pk .sc-bar .sc-rdy .pk-eye{width:20px;height:20px;color:#FFB08E}",
"html.pk .sc-bar .sc-rdy .pk-eye svg{width:18px;height:18px}",
"html.pk .sc-pop .pk-acts{margin-top:4px}",
"html.pk .sc-bar .sc-who .pk-join{height:36px;padding:0 16px}",
":root.lights.pk .sc-bar .sc-who .pk-join{background:#F3E3E0;color:#7A1422}",
/* phones: the sheet's Sneak Peek part already carries Create an account and Sign in, so the Signed in row steps aside */
"@media (max-width:640px){html.pk .sc-bar .sc-who{display:none!important}html.pk .sc-end .sc-pop .pk-acts{flex-direction:column}:root.lights.pk .sc-end .pk-yes{background:#7A1422}}",
/* the card */
".pk-ov{position:fixed;inset:0;z-index:1000;display:grid;place-items:center;padding:24px;background:rgba(8,1,3,.56);opacity:0;transition:opacity .2s}",
".pk-ov.on{opacity:1}",
".pk-ov[hidden]{display:none}",
":root.lights .pk-ov{background:rgba(42,10,16,.3)}",
".pk-card{width:min(420px,100%);box-sizing:border-box;padding:26px 24px 20px;border-radius:24px;background:var(--card-bg,var(--lo-float,#321112));color:#F3E3E0;box-shadow:0 30px 60px -20px rgba(0,0,0,.8),inset 0 0 0 1px rgba(243,227,224,.2);transform:translateY(10px);transition:transform .28s cubic-bezier(.2,.8,.2,1)}",
".pk-ov.on .pk-card{transform:none}",
":root.lights .pk-card{background:#FFFDFB;color:#2A0A10;box-shadow:0 30px 60px -24px rgba(42,10,16,.45),inset 0 0 0 1px rgba(42,10,16,.1)}",
".pk-k{margin:0 0 12px;display:flex;align-items:center;gap:8px;font:700 11px/1 var(--display,\"Instrument Sans\"),system-ui,sans-serif;letter-spacing:.16em;text-transform:uppercase;color:#FFB08E}",
":root.lights .pk-k{color:#B5481F}",
".pk-k .pk-eye{width:18px;height:18px;color:inherit}.pk-k .pk-eye svg{width:18px;height:18px}",
".pk-card h3{margin:0 0 8px;font:700 22px/1.15 var(--display,\"Instrument Sans\"),system-ui,sans-serif;letter-spacing:-.02em;text-wrap:balance}",
".pk-card .pk-p,.sc-pop .pk-p{margin:0 0 20px;font:500 15px/1.45 var(--body,\"Instrument Sans\"),system-ui,sans-serif;color:rgba(243,227,224,.74)}",
":root.lights .pk-card .pk-p,:root.lights .sc-pop .pk-p{color:#6E4A43}",
".pk-acts{display:flex;gap:10px;flex-wrap:wrap}",
".pk-acts>*{flex:1 1 auto}",
".pk-yes,.pk-no{all:unset;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:0 20px;border-radius:99px;font:600 15px/1 var(--body,\"Instrument Sans\"),system-ui,sans-serif;letter-spacing:0;text-transform:none;white-space:nowrap;cursor:pointer;text-align:center;-webkit-tap-highlight-color:transparent}",
".pk-yes{background:#C8283E;color:#F7EDE9}",
":root.lights .pk-yes{background:#7A1422;color:#F7EDE9}",
".pk-no{box-shadow:inset 0 0 0 1.5px rgba(243,227,224,.32);color:inherit}",
":root.lights .pk-no{box-shadow:inset 0 0 0 1.5px rgba(42,10,16,.24)}",
".pk-yes:focus-visible,.pk-no:focus-visible,.pk-alt a:focus-visible{outline:2px solid #FFB08E;outline-offset:2px}",
"@media (hover:hover){.pk-yes:hover{background:#D63049}:root.lights .pk-yes:hover{background:#8E1A2B}.pk-no:hover{box-shadow:inset 0 0 0 1.5px currentColor}}",
".pk-alt{margin:16px 0 0;text-align:center;font:500 14px/1.3 var(--body,\"Instrument Sans\"),system-ui,sans-serif}",
".pk-alt span{opacity:.72}",
".pk-alt a{color:inherit;font-weight:650;text-decoration:underline;text-underline-offset:3px;display:inline-block;padding:12px 4px;margin:-12px -4px}",
"@media (max-width:640px){.pk-ov{place-items:end center;padding:0 10px calc(10px + var(--sai-bottom,env(safe-area-inset-bottom,0px)))}.pk-card{border-radius:26px;padding:24px 20px 16px}.pk-acts{flex-direction:column}}",
"@media (prefers-reduced-motion:reduce){.pk-ov,.pk-card,.ap-wire.pk-wire .pk-wbody{transition:none}}"
].join("");

function css() {
 if (D.getElementById("pk-css")) return;
 var s = D.createElement("style"); s.id = "pk-css"; s.textContent = CSS;
 (D.head || R).appendChild(s);
}
css();

function el(t, c, h) { var e = D.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; }
function join(cls) { var a = el("a", "pk-join" + (cls ? " " + cls : ""), "Create an account"); a.href = dest("create"); a.setAttribute("data-pk", "create"); return a; }

/* ---------- the card ---------- */
var ov = null, back = null, lastAsk = 0;
function card() {
 if (ov) return ov;
 ov = el("div", "pk-ov");
 ov.hidden = true;
 ov.innerHTML = '<div class="pk-card" role="dialog" aria-modal="true" aria-labelledby="pk-h" aria-describedby="pk-p">' +
  '<p class="pk-k"><span class="pk-eye">' + EYE + '</span>Sneak Peek</p><h3 id="pk-h"></h3><p class="pk-p" id="pk-p"></p>' +
  '<div class="pk-acts"><a class="pk-yes" data-pk="create"></a><button type="button" class="pk-no">Keep looking</button></div>' +
  '<p class="pk-alt"><span>Have an account?</span> <a data-pk="signin">Sign in</a></p></div>';
 ov.querySelector(".pk-yes").textContent = "Create an account";
 ov.querySelector(".pk-yes").href = dest("create");
 ov.querySelector(".pk-alt a").href = dest("signin");
 ov.addEventListener("click", function (e) { if (e.target === ov || (e.target.closest && e.target.closest(".pk-no"))) shut(); });
 ov.addEventListener("keydown", function (e) {
  if (e.key === "Escape") { e.preventDefault(); shut(); return; }
  if (e.key !== "Tab") return;
  var f = [].slice.call(ov.querySelectorAll("a[href],button")), i = f.indexOf(D.activeElement);
  if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
  else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
 });
 D.body.appendChild(ov);
 return ov;
}
function ask(verb) {
 var now = Date.now(); if (now - lastAsk < 500) return; lastAsk = now;
 var t = SAY[verb] || SAY.peek;
 if (!D.body) return;
 card();
 ov.querySelector("#pk-h").textContent = t[0];
 ov.querySelector("#pk-p").textContent = t[1];
 back = D.activeElement;
 ov.hidden = false; void ov.offsetWidth; ov.classList.add("on");
 setTimeout(function () { var y = ov.querySelector(".pk-yes"); if (y) y.focus({ preventScroll: true }); }, 30);
}
function shut() {
 if (!ov || ov.hidden) return;
 ov.classList.remove("on");
 setTimeout(function () { if (!ov.classList.contains("on")) ov.hidden = true; }, 220);
 if (back && back.focus && D.contains(back)) { try { back.focus({ preventScroll: true }); } catch (e) {} }
}
api.ask = ask;

/* ---------- keys that need an account ---------- */
/* tap: acts on click. press: acts on press (hold to talk), so the press is held back too. field: typing. */
var RULES = [
 ["wire", ".kas,.b-wire,a[href*='#wire-'],a[href*='#wire='],.ap-rec,a[href*='app-record']", "tap"],
 ["ask", "#b-mic,.in-mic,#xmic,#imic", "press"],
 ["ask", "#b-go,#b-blank,.in-send,#xask", "tap"],
 ["ask", "#b-fld,.in-bar input", "field"],
 ["overdub", ".odb,.odf .lay", "tap"],
 ["overdub", ".odf textarea", "field"],
 ["save", ".b-save,.ap-rm,.cbtn.rm", "tap"],
 ["share", ".sc-shk", "tap"],
 ["gadgets", "#c-gad button", "tap"],
 ["taste", "#c-taste button,#c-where button", "tap"],
 ["taste", "#c-taste input,#c-where input", "field"]
];
function match(t) {
 if (!t || !t.closest || t.closest(".pk-ov")) return null;
 for (var i = 0; i < RULES.length; i++) { var e = t.closest(RULES[i][1]); if (e) return { v: RULES[i][0], k: RULES[i][2] }; }
 return null;
}
function hold(e) { e.stopImmediatePropagation(); }
W.addEventListener("click", function (e) {
 var t = e.target;
 /* the click of the same tap that opened the card (touch fires it after the card is up): it never closes or follows the card */
 if (ov && !ov.hidden && Date.now() - lastAsk < 450 && t && t.closest && t.closest(".pk-ov")) { e.preventDefault(); hold(e); return; }
 /* Create an account and Sign in, from anywhere in the Sneak Peek: the whole window goes (a tab frame too) */
 var a = t && t.closest && t.closest("[data-pk]");
 if (a) { e.preventDefault(); hold(e); shut(); go(a.getAttribute("data-pk")); return; }
 /* the account spot: no profile in a Sneak Peek */
 if (t && t.closest && t.closest(".sc-who")) { e.preventDefault(); hold(e); ask("peek"); return; }
 var m = match(t); if (!m) return;
 e.preventDefault(); hold(e); ask(m.v);
}, true);
["pointerdown", "mousedown", "touchstart"].forEach(function (ev) {
 W.addEventListener(ev, function (e) {
  var m = match(e.target); if (!m || m.k === "tap") return;
  hold(e);
  /* fields never take focus; a press key (the mic) on touch keeps its tap's click from landing on the card it opens */
  if ((m.k === "field" || ev === "touchstart") && e.cancelable) e.preventDefault();
  if (ev === "pointerdown" || (ev === "touchstart" && !W.PointerEvent)) ask(m.v);
 }, { capture: true, passive: false });
});
W.addEventListener("keydown", function (e) {
 var m = match(e.target); if (!m) return;
 if (m.k === "field") {
  if (e.key === "Tab" || e.key === "Escape" || e.key === "Shift" || e.key === "ArrowLeft" || e.key === "ArrowRight") return;
  e.preventDefault(); hold(e); ask(m.v); return;
 }
 if (e.key === "Enter" || e.key === " ") { e.preventDefault(); hold(e); ask(m.v); }
}, true);
["paste", "drop"].forEach(function (ev) { W.addEventListener(ev, function (e) { var m = match(e.target); if (m && m.k === "field") { e.preventDefault(); hold(e); ask(m.v); } }, true); });
W.addEventListener("submit", function (e) {
 var f = e.target; if (!f || !f.querySelector || !f.querySelector("#b-fld,.in-bar input,.odf textarea")) return;
 e.preventDefault(); hold(e); ask(f.querySelector(".odf textarea") ? "overdub" : "ask");
}, true);

/* ---------- the bar: Ready to WIRE says Sneak Peek, the account spot is Create an account ---------- */
function bar(tries) {
 var host = D.getElementById("appbar"), rdy = host && host.querySelector(".sc-rdy"), pop = host && host.querySelector(".sc-pop"), who = host && host.querySelector(".sc-who");
 if (!rdy || !pop || !who) { if (tries < 40) setTimeout(function () { bar(tries + 1); }, 100); return; }
 if (host.__pk) return; host.__pk = 1;
 rdy.innerHTML = '<span class="pk-eye">' + EYE + '</span><b>Sneak Peek</b>';
 rdy.setAttribute("aria-label", "Sneak Peek, samples only");
 pop.innerHTML = '<h3>Sneak Peek</h3><p class="pk-p"></p><div class="pk-acts"><a class="pk-yes" data-pk="create">Create an account</a><a class="pk-no" data-pk="signin">Sign in</a></div>';
 pop.querySelector(".pk-p").textContent = SAY.peek[1];
 pop.querySelector(".pk-yes").href = dest("create");
 pop.querySelector(".pk-no").href = dest("signin");
 who.innerHTML = "";
 who.appendChild(join());
 strip(host);
}
/* phones: the strip under the bar */
function strip(host) {
 if (!matchMedia("(max-width:640px)").matches || D.getElementById("c3d") || host.querySelector(".ap-wire")) return;
 var w = el("div", "ap-wire pk-wire"), sc = el("div", "ap-wscrim");
 w.innerHTML = '<div class="pk-wh"><button type="button" class="pk-wtg" aria-expanded="false" aria-controls="pk-wb"><span class="pk-eye">' + EYE + '</span><b class="ap-wt">Sneak Peek</b><small class="pk-sm">Samples only</small></button></div>' +
  '<div class="ap-wb" id="pk-wb"><div><div class="pk-wbody"><p></p><p class="pk-alt">Have an account? <a data-pk="signin">Sign in</a></p></div></div></div>';
 w.querySelector(".pk-wbody p").textContent = SAY.peek[1];
 w.querySelector(".pk-alt a").href = dest("signin");
 w.querySelector(".pk-wh").appendChild(join());
 var tg = w.querySelector(".pk-wtg");
 function set(on) { w.classList.toggle("on", on); R.classList.toggle("ap-wire-on", on); tg.setAttribute("aria-expanded", on ? "true" : "false"); }
 tg.addEventListener("click", function () { set(!w.classList.contains("on")); });
 sc.addEventListener("click", function () { set(false); });
 D.addEventListener("keydown", function (e) { if (e.key === "Escape") set(false); });
 host.appendChild(sc); host.appendChild(w);
}
function start() { bar(0); if (askOnLoad) setTimeout(function () { ask(askOnLoad); }, 400); }
if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", start); else start();
})(window);
