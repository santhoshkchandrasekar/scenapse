/* Scenapse SpliceCast: the I side of a Splice cassette.
   After a Splice Watch everyone holds cards about the others ("Dev, at 9:00 you shifted again..."). You read a card
   out, hold it while they answer, and their answer goes on the Splice as words (transcribed on this device: the
   phone's recognizer inside the app, Web Speech on a desktop; audio never leaves). Asked cards become the dialogue.
   Takes over ScenapseIntro.mount for a real Splice Watch (shared/live.js) or whenever the page has ?splice=ID.
   Server: GET /api/splices/{id}, GET .../cards, GET/POST .../turns. */
(function (W) {
"use strict";
var D = document, RM = matchMedia("(prefers-reduced-motion:reduce)"), PH = matchMedia("(max-width:640px)");
var SR = W.SpeechRecognition || W.webkitSpeechRecognition || null;
var MIC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5"/></svg>';
var CSS = [
".scx{display:grid;grid-template-columns:minmax(0,1fr);gap:24px;max-width:760px;margin:0 auto;padding:4px 0 8px}",
".scx-head{display:grid;gap:8px;justify-items:center;text-align:center}",
".scx-k{margin:0;font:600 13px/1.2 var(--body);color:var(--un)}",
".scx-h{margin:0;font:700 clamp(24px,3vw,32px)/1.1 var(--display);color:var(--tx);text-wrap:balance}",
".scx-s{margin:0;max-width:44ch;font:400 15px/1.45 var(--body);color:var(--mut);text-wrap:pretty}",
".scx-deck{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}",
".scx-deck>.scx-card:last-child:nth-child(odd){grid-column:1/-1}",
".scx-card{position:relative;display:grid;gap:12px;align-content:start;padding:16px;border-radius:16px;background:var(--card-bg,var(--card));box-shadow:inset 0 0 0 1px var(--line);transition:transform .25s cubic-bezier(.2,.9,.2,1),box-shadow .25s}",
".scx-card.rec{transform:scale(1.02);box-shadow:inset 0 0 0 2px var(--un),0 16px 36px -16px rgba(0,0,0,.6)}",
".scx-card.done{opacity:.72}",
".scx-ct{display:flex;align-items:center;gap:8px;min-width:0;font:400 13px/1.2 var(--body);color:var(--mut)}",
".scx-ct b{font:600 15px/1.2 var(--body);color:var(--tx)}",
".scx-av{flex:none;display:grid;place-items:center;width:28px;height:28px;border-radius:50%;font:700 12px/1 var(--display);color:var(--tx);background:var(--chip,rgba(243,227,224,.12));box-shadow:inset 0 0 0 1.5px var(--spl,var(--un))}",
".scx-q{margin:0;font:600 17px/1.35 var(--body);color:var(--tx);text-wrap:pretty}",
".scx-hold{display:flex;align-items:center;justify-content:center;gap:8px;min-height:48px;padding:0 16px;border:0;border-radius:99px;background:var(--btn);color:var(--btn-fg);font:600 15px/1 var(--body);cursor:pointer;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}",
".scx-hold svg{width:20px;height:20px;flex:none}",
".scx-card.rec .scx-hold{background:var(--un);color:#2A0A10;animation:scxp 1.2s ease-out infinite}",
"@keyframes scxp{0%{box-shadow:0 0 0 0 color-mix(in srgb,var(--un) 55%,transparent)}100%{box-shadow:0 0 0 14px transparent}}",
".scx-type{display:none;gap:8px}",
".scx-card.typing .scx-type{display:flex}",
".scx-type input{flex:1;min-width:0;height:48px;padding:0 16px;border:0;border-radius:99px;background:var(--well,rgba(243,227,224,.06));box-shadow:inset 0 0 0 1.5px var(--line);color:var(--tx);font:500 16px/1 var(--body);outline:none}",
".scx-type input:focus{box-shadow:inset 0 0 0 2px var(--tx)}",
".scx-type button,.scx-alt{min-height:48px;padding:0 16px;border:0;border-radius:99px;background:var(--btn);color:var(--btn-fg);font:600 15px/1 var(--body);cursor:pointer}",
".scx-alt{min-height:40px;background:none;color:var(--mut);font-weight:500;font-size:13px;justify-self:center}",
".scx-said{margin:0;font:400 15px/1.45 var(--mono);color:var(--tx)}",
".scx-said:empty{display:none}",
".scx-said.wait{color:var(--mut)}",
".scx-err{margin:0;font:400 13px/1.35 var(--body);color:var(--un)}.scx-err:empty{display:none}",
".scx-sec{display:grid;gap:12px}",
".scx-own{display:grid;gap:12px;padding:16px;border-radius:16px;box-shadow:inset 0 0 0 1px var(--line)}",
".scx-own .scx-ppl{display:flex;flex-wrap:wrap;gap:8px}",
".scx-own .scx-ppl button{min-height:40px;padding:0 16px;border:0;border-radius:99px;background:none;box-shadow:inset 0 0 0 1.5px var(--line);color:var(--tx);font:500 15px/1 var(--body);cursor:pointer}",
".scx-own .scx-ppl button[aria-pressed=true]{background:var(--btn);color:var(--btn-fg);box-shadow:none}",
".scx-own input.scx-qin{height:48px;padding:0 16px;border:0;border-radius:99px;background:var(--well,rgba(243,227,224,.06));box-shadow:inset 0 0 0 1.5px var(--line);color:var(--tx);font:500 16px/1 var(--body);outline:none}",
".scx-own input.scx-qin:focus{box-shadow:inset 0 0 0 2px var(--tx)}",
".scx-dlg{display:grid;gap:16px;padding:16px 16px 20px;border-radius:16px;background:var(--well,rgba(243,227,224,.05))}",
".scx-ln{display:grid;gap:4px;justify-items:center;text-align:center;font-family:var(--mono)}",
".scx-ln b{font:700 14px/1.2 var(--mono);color:var(--tx)}",
".scx-ln i{font:400 13px/1.3 var(--mono);font-style:normal;color:var(--mut)}",
".scx-ln p{margin:0;max-width:34ch;font:400 15px/1.45 var(--mono);color:var(--tx);text-wrap:pretty}",
".scx-none{margin:0;text-align:center;font:400 15px/1.45 var(--body);color:var(--mut)}",
".scx-in{animation:scxin .45s cubic-bezier(.2,.9,.2,1) both}",
"@keyframes scxin{0%{opacity:0;transform:translateY(8px)}100%{opacity:1;transform:none}}",
"@media (max-width:640px){.scx{gap:20px}.scx-deck{display:flex;gap:12px;margin:0 -16px;padding:0 16px 4px;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none}.scx-deck::-webkit-scrollbar{display:none}.scx-card{flex:0 0 min(84%,320px);scroll-snap-align:center}}",
"@media (prefers-reduced-motion:reduce){.scx-in,.scx-card.rec .scx-hold{animation:none}.scx-card{transition:none}}"
].join("\n");
function css() { if (D.getElementById("scx-css")) return; var s = D.createElement("style"); s.id = "scx-css"; s.textContent = CSS; D.head.appendChild(s); }
function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
function clock(t) { t = Math.max(0, Math.round(t || 0)); var h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = t % 60; return (h ? h + ":" + ("0" + m).slice(-2) : m) + ":" + ("0" + s).slice(-2); }
var KIND = { moved: "Moved", still: "Still", open: "Open question" };

/* which Splice this cassette belongs to: a real Splice Watch, or the app's ?splice=ID */
function spliceFor(id) {
 var q = location.search.match(/[?&]splice=(\d+)/);
 if (q) return +q[1];
 var L = W.ScenapseLive, r = L && L.rec ? L.rec(id) : null;
 return r && r.live && r.live.splice ? r.live.splice : null;
}

/* one recognizer turn: hold to listen, let go to stop; resolves with the words it heard */
function listen(onPart) {
 var r = new SR(), heard = "", done, p = new Promise(function (res, rej) { done = { res: res, rej: rej }; });
 r.lang = D.documentElement.lang || "en-US"; r.interimResults = true; r.continuous = true;
 r.onresult = function (e) { var t = ""; for (var i = 0; i < e.results.length; i++) t += e.results[i][0].transcript; heard = t.trim(); if (onPart) onPart(heard); };
 r.onerror = function (e) { if (e && (e.error === "not-allowed" || e.error === "service-not-allowed")) done.rej(new Error("The mic is off for this page.")); };
 r.onend = function () { done.res(heard); };
 try { r.start(); } catch (e) { done.rej(e); }
 return { stop: function () { try { r.stop(); } catch (e) { done.res(heard); } return p; }, p: p };
}

function mount(o, sid) {
 css();
 var host = o.host, L = W.ScenapseLive, S = { sp: null, cards: [], turns: [], to: null, poll: 0 };
 if (!host) return { chapter: function () {} };
 host.innerHTML = '<div class="scx"><div class="scx-head"><p class="scx-k">SpliceCast</p><h3 class="scx-h">Ask what their bodies did</h3>' +
  '<p class="scx-s">Read a card out, then hold it while they answer. Their words go on this Splice, and only this Splice.</p></div>' +
  '<div class="scx-body"><p class="scx-none">Getting your cards.</p></div></div>';
 var body = host.querySelector(".scx-body");
 if (!L || !L.api) { body.innerHTML = '<p class="scx-none">Sign in to Scenapse on this device to SpliceCast.</p>'; return { chapter: function () {} }; }

 function load() {
  return Promise.all([L.api("/api/splices/" + sid), L.api("/api/splices/" + sid + "/cards"), L.api("/api/splices/" + sid + "/turns")]).then(function (a) {
   S.sp = a[0]; S.open = !!(a[1] && a[1].open); S.cards = (a[1] && a[1].cards) || []; S.turns = a[2] || []; draw();
  }, function (e) {
   body.innerHTML = '<p class="scx-none">' + esc(e && e.status === 404 ? "This Splice is no longer here." : e && e.status === 403 ? "You are not on this Splice." : "SpliceCast could not reach Scenapse. Try again in a moment.") + "</p>";
  });
 }
 function youId() { var m = ((S.sp && S.sp.members) || []).filter(function (x) { return x.you; })[0]; return m ? m.viewer_id : null; }
 function mates() { return ((S.sp && S.sp.members) || []).filter(function (m) { return !m.you; }); }
 function draw() {
  clearTimeout(S.poll);
  if (!S.open) {
   body.innerHTML = '<p class="scx-none">SpliceCast opens when the film ends.</p>';
   S.poll = setTimeout(load, 10000); return;
  }
  var fresh = S.cards.filter(function (c) { return !c.asked; }), old = S.cards.filter(function (c) { return c.asked; });
  var h = '<div class="scx-sec"><div class="scx-deck" role="list" aria-label="Your cards">' + fresh.concat(old).map(card).join("") + "</div></div>";
  if (mates().length) {
   h += '<div class="scx-own"><p class="scx-k">Ask your own</p><div class="scx-ppl" role="group" aria-label="Who answers">' +
    mates().map(function (m, i) { return '<button type="button" data-v="' + m.viewer_id + '" aria-pressed="' + (i === 0) + '">' + esc(m.name) + "</button>"; }).join("") +
    '</div><input class="scx-qin" type="text" maxlength="200" placeholder="Your question" aria-label="Your question">' +
    '<div class="scx-card scx-ownc" data-own="1" style="padding:0;background:none;box-shadow:none">' + holdHTML(mates()[0].name) + "</div></div>";
  }
  h += dialogue();
  body.innerHTML = h;
  [].forEach.call(body.querySelectorAll(".scx-card"), wire);
  var ppl = body.querySelector(".scx-ppl");
  if (ppl) ppl.addEventListener("click", function (e) { var b = e.target.closest("button"); if (!b) return; [].forEach.call(ppl.children, function (x) { x.setAttribute("aria-pressed", x === b); }); var oc = body.querySelector(".scx-ownc"), n = b.textContent; oc.querySelector(".scx-hold span").textContent = "Hold while " + n + " answers"; var ti = oc.querySelector(".scx-type input"); if (ti) ti.placeholder = "What " + n + " said"; });
 }
 function holdHTML(name) {
  return (SR ? '<button class="scx-hold" type="button">' + MIC + "<span>Hold while " + esc(name) + " answers</span></button>" : "") +
   '<div class="scx-type"><input type="text" maxlength="600" placeholder="What ' + esc(name) + ' said" aria-label="Their answer"><button type="button" class="scx-send">Send</button></div>' +
   (SR ? '<button class="scx-alt" type="button">Type it instead</button>' : "") + '<p class="scx-said" aria-live="polite"></p><p class="scx-err" role="alert"></p>';
 }
 function card(c) {
  var who = c.about && c.about.name || "", at = c.at_s != null ? " · " + clock(c.at_s) : "", t = S.turns.filter(function (x) { return x.card_id === c.id; })[0];
  return '<div class="scx-card' + (c.asked ? " done" : "") + (SR ? "" : " typing") + '" role="listitem" data-id="' + c.id + '"><div class="scx-ct"><i class="scx-av" aria-hidden="true">' + esc(who.charAt(0)) + "</i><b>" + esc(who) + "</b><span>" + esc(KIND[c.kind] || "") + esc(at) + "</span></div>" +
   '<p class="scx-q">' + esc(c.text) + "</p>" + (c.asked ? '<p class="scx-said">' + esc(t ? t.answer : "Answered") + "</p>" : holdHTML(who)) + "</div>";
 }
 function dialogue() {
  if (!S.turns.length) return "";
  return '<div class="scx-sec"><p class="scx-k" style="text-align:center">Said in the room</p><div class="scx-dlg">' + S.turns.map(function (t) {
   return '<div class="scx-ln scx-in"><b>' + esc(t.answerer && t.answerer.name) + "</b><i>(" + esc("asked by " + (t.asker && t.asker.viewer_id === youId() ? "you" : t.asker && t.asker.name) + (t.at_s != null ? ", at " + clock(t.at_s) : "")) + ")</i><p>" + esc(t.answer) + "</p></div>";
  }).join("") + "</div></div>";
 }
 /* one card: hold to listen (or type), and the answer goes up */
 function wire(el) {
  if (el.classList.contains("done")) return;
  var hold = el.querySelector(".scx-hold"), said = el.querySelector(".scx-said"), err = el.querySelector(".scx-err"), alt = el.querySelector(".scx-alt"), ti = el.querySelector(".scx-type input"), send = el.querySelector(".scx-send"), rec = null, t0 = 0;
  function post(text) {
   text = (text || "").trim(); if (!text) { err.textContent = "Nothing was heard. Hold again, or type it."; return; }
   err.textContent = ""; said.className = "scx-said wait"; said.textContent = text;
   var own = el.dataset.own, q = own ? body.querySelector(".scx-qin") : null, who = own ? body.querySelector('.scx-ppl [aria-pressed="true"]') : null;
   if (own && (!q.value.trim() || !who)) { err.textContent = "Write your question first."; said.textContent = ""; return; }
   var j = own ? { answerer_id: +who.dataset.v, question_text: q.value.trim(), answer_text: text } : { card_id: +el.dataset.id, answer_text: text };
   if (t0) { j.started_ms = t0; j.ended_ms = Date.now(); }
   L.api("/api/splices/" + sid + "/turns", { json: j }).then(function () { return load(); }, function (e) { said.textContent = ""; err.textContent = e && e.message ? e.message : "That did not send. Try again."; });
  }
  if (hold) {
   var down = function (e) { if (rec || (e.button != null && e.button !== 0)) return; e.preventDefault(); err.textContent = ""; t0 = Date.now(); el.classList.add("rec"); said.className = "scx-said wait"; said.textContent = "Listening";
    try { hold.setPointerCapture(e.pointerId); } catch (x) {}
    try { rec = listen(function (t) { said.textContent = t || "Listening"; }); } catch (x) { el.classList.remove("rec"); rec = null; el.classList.add("typing"); err.textContent = "The mic is not available here. Type it instead."; } };
   var up = function () { if (!rec) return; var r = rec; rec = null; el.classList.remove("rec"); said.textContent = "";
    r.stop().then(post, function (x) { err.textContent = x.message; el.classList.add("typing"); }); };
   hold.addEventListener("pointerdown", down); hold.addEventListener("pointerup", up); hold.addEventListener("pointercancel", up); hold.addEventListener("lostpointercapture", up);
   hold.addEventListener("contextmenu", function (e) { e.preventDefault(); });
   hold.addEventListener("keydown", function (e) { if ((e.key === " " || e.key === "Enter") && !e.repeat && !rec) { e.preventDefault(); down({ preventDefault: function () {}, pointerId: 0 }); } });
   hold.addEventListener("keyup", function (e) { if (e.key === " " || e.key === "Enter") up(); });
  }
  if (alt) alt.onclick = function () { el.classList.toggle("typing"); if (el.classList.contains("typing") && ti) ti.focus(); };
  if (send) send.onclick = function () { t0 = 0; post(ti.value); };
  if (ti) ti.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); t0 = 0; post(ti.value); } });
 }
 load();
 return { chapter: function () {} };
}

/* take over the I side of a Splice cassette */
function hook() {
 var I = W.ScenapseIntro; if (!I || I.__scx) return;
 var M = I.mount;
 I.mount = function (o) { var sid = o && spliceFor(o.id); return sid ? mount(o, sid) : M.apply(I, arguments); };
 I.__scx = 1;
}
hook();
W.ScenapseSpliceCast = { mount: mount, spliceFor: spliceFor };
})(window);
