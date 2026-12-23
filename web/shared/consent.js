/* Scenapse · consent, and the links to the account pages. Only where a Scenapse server answers.
   Wording comes from GET /api/legal ({version, consents: [{id, required, title, text}]}), so the site and the apps
   never drift. Nothing is ever pre-ticked.
     - Ticket counter (index.html): the boxes sit under the password; "terms" and "age18" are needed to continue.
       Once the account exists the choices are sent: POST /api/me/consent {grants, version, surface: "web"}.
     - A signed-in viewer whose consent is not complete (GET /api/me/consent -> {complete, grants}) gets the same
       step once, as a sheet, before the Room.
     - Voice: the first press on a mic asks for "voice" there, then the mic works.
     - Links: Forgot password, Privacy, Terms, Support, Account and data, Send feedback (pages the server serves).
   If /api/legal is not there (an older server, the sample pages) none of this shows and nothing else changes. */
(function (W) {
"use strict";
var D = W.document, INDEX = !!D.getElementById("ctrNext"), LEGAL = null, STATE = null, sent = false, boxes = null;
function L() { var l = W.ScenapseLive; return l && l.on && l.api ? l : null; }
function base() { var l = L(); return l && l.server ? l.server() : ""; }
function tok() { try { return W.sessionStorage.getItem("scenapse-web-token") || ""; } catch (e) { return ""; } }
function call(path, body) {
 var l = L(); if (l) return l.api(path, body ? { json: body } : undefined);
 var t = tok(), h = {}; if (t) h.Authorization = "Bearer " + t; if (body) h["Content-Type"] = "application/json";
 return fetch(path, { method: body ? "POST" : "GET", headers: h, body: body ? JSON.stringify(body) : undefined }).then(function (r) {
  if (!r.ok) throw Object.assign(new Error("The server said " + r.status), { status: r.status }); return r.json(); });
}
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
function css() {
 if (D.getElementById("cns-css")) return;
 var st = D.createElement("style"); st.id = "cns-css";
 st.textContent = ".cns{display:grid;gap:4px;margin:16px 0 0;text-align:left}" +
  ".cns-r{display:flex;align-items:flex-start;gap:12px;min-height:44px;padding:8px 0;cursor:pointer;font:500 15px/1.4 \"Instrument Sans\",system-ui,sans-serif}" +
  ".cns-r input{flex:none;width:24px;height:24px;margin:0;accent-color:#C8202A}" +
  ".cns-r b{display:block;font-weight:600}.cns-r small{display:block;margin-top:4px;font-size:13.5px;line-height:1.45;opacity:.72}" +
  ".cns-r a{color:inherit;text-decoration:underline;text-underline-offset:3px}" +
  ".cns-k{margin:12px 0 0;font:600 13px/1.3 \"Instrument Sans\",system-ui,sans-serif;opacity:.6}" +
  ".cns-ov{position:fixed;inset:0;z-index:2147483600;display:grid;place-items:center;padding:16px;background:rgba(10,4,5,.78);overflow:auto}" +
  ".cns-sh{width:min(480px,100%);max-height:calc(100dvh - 32px);overflow:auto;padding:24px;border-radius:24px;background:var(--card-bg,var(--lo-float,#321112));color:#F3E3E0;box-shadow:0 0 0 1px rgba(243,227,224,.2),0 40px 80px -30px #000;font:400 15px/1.45 \"Instrument Sans\",system-ui,sans-serif}" +
  ":root.lights .cns-sh{background:#FBEFE9;color:#2A1114;box-shadow:0 0 0 1px rgba(42,17,20,.14),0 40px 80px -30px rgba(0,0,0,.5)}" +
  ".cns-sh h2{margin:0 0 8px;font:600 20px/1.25 \"Instrument Sans\",system-ui,sans-serif}.cns-sh p{margin:0}" +
  ".cns-acts{display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin-top:16px}" +
  ".cns-go{min-height:48px;padding:0 24px;border:0;border-radius:999px;background:#C8202A;color:#fff;font:600 16px/1 \"Instrument Sans\",system-ui,sans-serif;cursor:pointer}" +
  ".cns-go[aria-disabled=true]{opacity:.5}.cns-no{min-height:44px;padding:0 8px;border:0;background:none;color:inherit;font:600 15px/1 \"Instrument Sans\",system-ui,sans-serif;text-decoration:underline;text-underline-offset:3px;cursor:pointer}" +
  ".cns-err{min-height:20px;margin-top:8px!important;color:#FF9A6B;font-weight:500}:root.lights .cns-err{color:#A73C00}" +
  ".cns-lnk{display:flex;flex-wrap:nowrap;justify-content:space-between;gap:4px;margin-top:16px;padding-top:16px;font-size:clamp(10.5px,3.3vw,14px);white-space:nowrap}.cns-lnk a{color:inherit;text-decoration:underline;text-underline-offset:3px;padding:4px 0}.cns-m{display:none}@media (max-width:640px){.sc-end .cns-m{display:flex;margin-top:0;flex-wrap:wrap;justify-content:center;gap:2px 14px}}footer .cns-lnk{justify-content:center;gap:clamp(6px,2.4vw,24px);font-size:clamp(9.5px,2.7vw,12px);letter-spacing:.06em}";
 D.head.appendChild(st);
}
function legal() {
 if (LEGAL) return Promise.resolve(LEGAL);
 return call("/api/legal").then(function (d) { if (!d || !d.consents || !d.consents.length) throw new Error("no consents"); LEGAL = d; bug(d); return d; });
}
function title(c) {
 var t = esc(c.title);
 if (c.id === "terms") t = t.replace("Privacy Policy", '<a href="' + base() + '/privacy" target="_blank" rel="noopener">Privacy Policy</a>').replace("Terms", '<a href="' + base() + '/terms" target="_blank" rel="noopener">Terms</a>');
 return t;
}
function render(only) {
 css();
 var d = D.createElement("div"); d.className = "cns"; d.setAttribute("role", "group"); d.setAttribute("aria-label", "Your choices");
 var list = LEGAL.consents.filter(function (c) { return !only || only.indexOf(c.id) >= 0; }), opt = false;
 d.innerHTML = list.map(function (c) {
  var k = "";
  if (!c.required && !opt && !only) { opt = true; k = '<p class="cns-k">Your choice, each one can be changed later</p>'; }
  return k + '<label class="cns-r"><input type="checkbox" data-c="' + esc(c.id) + '"' + (c.required ? ' aria-required="true"' : "") + "><span><b>" + title(c) + "</b><small>" + esc(c.text) + "</small></span></label>";
 }).join("");
 return d;
}
/* the small "Report a bug" button: only while the server says so (bug_button), never over a full screen cassette or an embedded one,
   and never over an opening: the landing's opening and its first screen (html.opening, html.th-zone, as the bar and the Download tab)
   or the Room's entrance after sign-in (html.enter) */
function bug(d) {
 if (!d || d.bug_button !== true || !W.scBug || !W.scBug.float) return;
 if (!D.getElementById("bug-hide")) { var st = D.createElement("style"); st.id = "bug-hide"; st.textContent = "html.imm #bug-fab,html.embed #bug-fab,html.sc-rec #bug-fab,html.opening #bug-fab,html.th-zone #bug-fab,html.enter #bug-fab{display:none!important}"; D.head.appendChild(st); }
 W.scBug.float();
}
function read(el) { var g = {}; [].forEach.call(el.querySelectorAll("input[data-c]"), function (i) { g[i.getAttribute("data-c")] = !!i.checked; }); return g; }
function needOk(el) { var g = read(el); return LEGAL.consents.every(function (c) { return !c.required || g[c.id]; }); }
function post(grants) { return call("/api/me/consent", { grants: grants, version: LEGAL.version, surface: "web" }).then(function (s) { if (s && s.grants) STATE = s; else if (STATE) for (var k in grants) STATE.grants[k] = grants[k]; return s; }); }

/* ---------- a sheet over the page ---------- */
function sheet(o) {
 css();
 var ov = D.createElement("div"); ov.className = "cns-ov"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", o.head);
 var sh = D.createElement("div"); sh.className = "cns-sh";
 sh.innerHTML = "<h2>" + esc(o.head) + "</h2>" + (o.line ? "<p>" + esc(o.line) + "</p>" : "");
 var bx = render(o.only); sh.appendChild(bx);
 var er = D.createElement("p"); er.className = "cns-err"; er.setAttribute("role", "alert"); sh.appendChild(er);
 var acts = D.createElement("div"); acts.className = "cns-acts";
 var go = D.createElement("button"); go.type = "button"; go.className = "cns-go"; go.textContent = o.go || "Continue"; acts.appendChild(go);
 var no = null; if (o.no) { no = D.createElement("button"); no.type = "button"; no.className = "cns-no"; no.textContent = o.no; acts.appendChild(no); }
 sh.appendChild(acts); ov.appendChild(sh); D.body.appendChild(ov);
 var done = function (v) { ov.remove(); if (o.done) o.done(v); };
 var mark = function () { go.setAttribute("aria-disabled", o.ready(bx) ? "false" : "true"); }; bx.addEventListener("change", function () { er.textContent = ""; mark(); }); mark();
 go.onclick = function () {
  if (!o.ready(bx)) { er.textContent = o.early; return; }
  go.disabled = true;
  post(o.grants(bx)).then(function () { done(true); }, function (e) {
   go.disabled = false; er.textContent = e && e.status === 409 ? "The Terms changed. Reload the page and read them again." : "That did not save. Try again.";
   if (!no) { no = D.createElement("button"); no.type = "button"; no.className = "cns-no"; no.textContent = "Close for now"; no.onclick = function () { done(false); }; acts.appendChild(no); }
  });
 };
 if (no) no.onclick = function () { done(false); };
 setTimeout(function () { var f = sh.querySelector("input"); if (f) f.focus({ preventScroll: true }); }, 60);
}

/* ---------- the ticket counter ---------- */
function counter() {
 var er = D.getElementById("upErr"); if (!er || boxes) return;
 boxes = render(); er.parentNode.insertBefore(boxes, er);
 boxes.addEventListener("change", function () { if (/Tick the two boxes/.test(er.textContent)) er.textContent = ""; });
 var pw = D.getElementById("inPw"), f = D.getElementById("tkInF"), ie = D.getElementById("inErr");
 if (f && ie && !f.querySelector(".cns-fp")) { var a = D.createElement("a"); a.className = "ctr-lnk cns-fp"; a.href = "/reset"; a.textContent = "Forgot password?"; a.style.cssText = "display:inline-block;text-decoration:underline;text-underline-offset:3px"; ie.parentNode.insertBefore(a, ie); }
 var ft = D.querySelector("footer.credits");
 if (ft && !ft.querySelector(".cns-lnk")) { css(); var n = D.createElement("nav"); n.className = "cns-lnk"; n.setAttribute("aria-label", "Scenapse pages"); n.style.justifyContent = "center"; n.innerHTML = '<a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/support?from=landing">Support</a><a href="#" data-bug>Report a bug</a><a href="/account">Account</a>'; ft.appendChild(n); }
 /* the account is made by the counter itself: as soon as it exists, the choices go with it */
 var iv = setInterval(function () {
  if (sent) { clearInterval(iv); return; }
  var s = D.querySelector(".ctr-step.on"), n = s ? +s.getAttribute("data-step") : 0;
  if (n < 1 || !tok() || !needOk(boxes)) return;
  sent = true; post(read(boxes)).catch(function () { sent = false; });
 }, 400);
}

/* ---------- a signed-in viewer ---------- */
function links() {
 var pop = D.getElementById("sc-pop"); if (!pop || pop.querySelector(".cns-lnk")) return;
 css();
 var b = base(), pg = /(^|\/)house(\.html)?$/.test(location.pathname) ? (/#booth/.test(location.hash) ? "booth" : "house") : /(^|\/)cassette(\.html)?$/.test(location.pathname) ? "cassette" : "room";
 var n = D.createElement("nav"); n.className = "cns-lnk"; n.setAttribute("aria-label", "Account");
 n.innerHTML = '<a href="' + b + '/account">Account</a><a href="#" data-bug>Report a bug</a><a href="' + b + "/support?from=" + pg + '">Feedback</a><a href="' + b + '/privacy">Privacy</a><a href="' + b + '/terms">Terms</a>';
 n.addEventListener("click", function (e) { e.stopPropagation(); });
 /* phones: the More sheet has no Ready to WIRE panel, so the same row sits at the foot of the sheet */
 var end = pop.closest(".sc-end"); if (end && !end.querySelector(".cns-m")) { var m = n.cloneNode(true); m.className = "cns-lnk cns-m"; m.addEventListener("click", function (e) { e.stopPropagation(); }); end.appendChild(m); }
 pop.appendChild(n);
}
function signedIn() {
 call("/api/me/consent").then(function (s) {
  STATE = s && s.grants ? s : { complete: !!(s && s.complete), grants: {} };
  return legal().then(function () {
   links();
   if (STATE.complete || W.name === "sc-tab") return;
   sheet({ head: "We added a consent step.", line: "Please read and choose.", ready: needOk, early: "Tick the two boxes to continue.", grants: read });
  });
 }, function () {});
}
/* the first press on a mic asks for voice, there and then */
var MICS = ".in-mic,.scx-hold,#b-mic", asking = false;
function gate(e) {
 if (!STATE || !LEGAL || (STATE.grants && STATE.grants.voice)) return;
 var m = e.target.closest && e.target.closest(MICS); if (!m) return;
 e.preventDefault(); e.stopImmediatePropagation();
 /* a finger: the held back touchstart means no click follows, so the sheet opens as the finger lifts */
 if (asking || (e.type !== "click" && e.type !== "touchend")) return;
 asking = true;
 sheet({ head: "Answer by voice?", only: ["voice"], go: "Allow voice", no: "Type instead", early: "Tick the box to use the mic.",
  ready: function (bx) { return !!read(bx).voice; }, grants: function () { return { voice: true }; },
  done: function () { asking = false; try { m.focus({ preventScroll: true }); } catch (x) {} } });
}
["pointerdown", "mousedown", "touchstart", "touchend", "click"].forEach(function (t) { D.addEventListener(t, gate, { capture: true, passive: false }); });

W.ScenapseConsent = { send: function () { if (sent || !boxes || !LEGAL || !tok() || !needOk(boxes)) return Promise.resolve(); sent = true; return post(read(boxes)).catch(function () { sent = false; }); }, ok: function () { return !boxes || !LEGAL || needOk(boxes); }, early: "Tick the two boxes to continue.", state: function () { return STATE; } };
if (INDEX) {
 /* the landing page: only when this server's own sign-up is wired in (live.js is added by the server) */
 var boot = function () { if (W.scenapseLive && /^https?:$/.test(location.protocol)) legal().then(counter, function () {}); };
 if (D.readyState === "complete") setTimeout(boot, 0); else W.addEventListener("load", function () { setTimeout(boot, 0); });
} else if (W.ScenapseLive && W.ScenapseLive.ready) W.ScenapseLive.ready(signedIn);
})(window);
