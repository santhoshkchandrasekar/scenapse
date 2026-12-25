/* Scenapse · a signed-in viewer sees their own things, never the samples (Dec 8 2026).
   On only when shared/live.js says this tab is signed in (ScenapseLive.signed). It reads the viewer from live.js
   (ScenapseLive.me(), refreshed after every server read: window event "scenapse-live-me") and paints:
     - the bar: the viewer's initial (or photo) and ViewerName;
     - Room: the welcome line and the Rack's one sample cassette marked Sample (gadgets are Ready to WIRE's to
       show, taste and services are Profile's: Your things left the Room, APP-43);
     - House and Booth: the samples stay, each marked Sample, until the viewer's own fills that place (a real
       Splice; a real Watch for the CritAIque box, which shared/live-booth.js then takes over).
   Since Dec 22 the samples step aside until asked for: shared/clean.js hides each one behind its own empty object
   and a "See a sample" key (APP-38). This file still marks and words every sample. A missing gadget is the Ready to WIRE strip's to say (shared/live-setup.js,
   shared/app-phone.js), with "Send it to my laptop" there. What's next and World's View stay as they are.
   ScenapseOwn = { rackEmpty(el), sendLaptop(button, say), me(), paint() } */
(function (W) {
"use strict";
var D = W.document, L = W.ScenapseLive, R = D.documentElement;
if (!L || !L.signed) return;
R.classList.add("lo-signed");
var PAGE = /(^|\/)house(\.html)?$/.test(location.pathname) ? "house" : /(^|\/)cassette(\.html)?$/.test(location.pathname) ? "cassette" : "room";
var HAND = !W.matchMedia("(min-width:861px) and (hover:hover)").matches;   /* a phone or tablet in the hand */
function $(id) { return D.getElementById(id); }
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
function icon(k) { return W.ScenapseKit && W.ScenapseKit.icon ? W.ScenapseKit.icon(k) : ""; }
function me() { return L.me ? L.me() : null; }
function vname(m) { return (m && (m.viewer_name || m.name)) || ""; }
function first(m) { var n = String((m && m.name) || "").trim().split(/\s+/)[0]; return n || vname(m); }
function initial(m) { var n = String((m && (m.name || m.viewer_name)) || "").trim(); return n ? n.charAt(0).toUpperCase() : "S"; }
function addr() { var s = (L.server && L.server()) || location.origin || "https://scenapse.fly.dev"; return s.replace(/^https?:\/\//, "") + "/get"; }

var css = D.createElement("style"); css.id = "lo-css";
css.textContent = [
 "html.lo-signed #rackh .sc-tag{display:none!important}",
 "html.rk-none #rslot#rslot#rslot,html.rk-none #deckcol#deckcol#deckcol,html.rk-none #racksec#racksec#racksec .insight.insight.insight{display:none!important}",
 "html.rk-none #racksec .rackrow{display:block}",
 /* the one sample cassette: the CritAIque line over the Rack speaks of the whole sample Rack, so it waits for the viewer's own */
 "html.lo-rks #racksec#racksec#racksec .insight.insight.insight{display:none!important}",
 /* the viewer's own Splices: the sample ones step aside */
 "html.lo-hasspl:not(.lv-real) #splices #h-deck,html.lo-hasspl #splices h1 .sc-tag{display:none!important}",
 ".lo-stag{vertical-align:middle}",
 /* Sample marks: the app layers keep the word off the signed-out preview; a signed-in viewer sees it on every sample */
 "html.lo-signed:not(.lo-hasspl) #splices#splices h1 .sc-tag,html.lo-signed #b-ask-t#b-ask-t .lo-stag,html.lo-signed #b-mx-t#b-mx-t .lo-stag,html.lo-signed #b-call-t#b-call-t .lo-stag,html.lo-signed #crow#crow .crit .ct .sc-tag,html.lo-signed .ap-crit .ap-tag.ap-tag.ap-tag,html.lo-signed .sc-tag.sc-tag.sc-smp.sc-smp{display:inline-flex!important}",
 /* the Rack with only its sample: the cassette keeps its own height and a dashed slot below says where theirs will land */
 "html.lo-signed #rack{align-content:start}",
 ".lo-slot{display:flex;align-items:center;gap:20px;min-height:64px;padding:12px 20px 12px 30px;border-radius:6px;background:var(--lo-card-bg,var(--lo-raise,#260B0C));color:#C9B3AF;font:500 15px/1.4 var(--f-body,var(--body,inherit));text-align:left}",
 "@media (max-width:840px){.lo-slot{gap:12px;padding:12px 14px 12px 20px}}",
 ".lo-smp{font-weight:650;color:#FFB08E}",
 /* wide screens: the Rack stands beside the cassette preview, so the slot fills the column with the three steps to a first cassette */
 ".lo-steps{display:none}",
 ".lo-sh{margin:0;font:inherit;color:inherit}.lo-p,.lo-win{display:none}",
 "@media (max-width:1100px){.lo-slot.lo-next{display:none}}",
 "@media (min-width:1101px){html.lo-slotted #rack{display:flex;flex-direction:column}html.lo-slotted #rack .lo-slot{flex:1 1 auto}",
 " #rack .lo-slot{display:grid;grid-template-columns:40px minmax(0,1fr);align-content:center;align-items:center;column-gap:14px;row-gap:22px;padding:28px 34px}",
 " #rack .lo-steps{grid-column:2}",
 " .lo-sh{display:flex;align-items:center;gap:14px;margin:0;font:600 19px/1.3 var(--f-body,var(--body,inherit));color:#F3E3E0}",
 " :root.lights .lo-sh{color:#2A0A10}",
 " .lo-steps{display:grid;gap:14px;margin:0;padding:0;list-style:none}",
 " .lo-steps li{display:flex;align-items:center;gap:14px;font:500 15px/1.4 var(--f-body,var(--body,inherit))}",
 " .lo-steps b{display:grid;place-items:center;flex:none;width:30px;height:30px;border-radius:50%;box-shadow:inset 0 0 0 1.5px currentColor;font:700 13px/1 var(--f-body,var(--body,inherit))}}",
 ".lo-sh svg{width:22px;height:22px;flex:none}",
 ":root.lights .lo-slot{background:#FFFFFF;color:#6E4A43}",
 ".lo-slot svg{width:22px;height:22px;flex:none}",
 ".lo-slot>span:first-child{display:grid;place-items:center;width:40px;flex:none}",
 ".lo-empty{display:flex;align-items:center;gap:16px;max-width:680px;margin:0 0 8px;padding:20px 22px;border-radius:20px;background:var(--lo-card-bg,var(--lo-raise,#260B0C));box-shadow:inset 0 0 0 1px rgba(243,227,224,.14);color:#F3E3E0;text-align:left}",
 ":root.lights .lo-empty{background:#FFF9F5;box-shadow:inset 0 0 0 1px rgba(122,20,34,.16);color:#2A0A10}",
 ".lo-ic{flex:none;width:44px;height:44px;border-radius:50%;display:grid;place-items:center;background:rgba(243,227,224,.1)}",
 ":root.lights .lo-ic{background:rgba(122,20,34,.08)}",
 ".lo-ic svg{width:22px;height:22px}",
 ".lo-tx{display:grid;gap:4px;min-width:0}",
 ".lo-tx b{font:600 17px/1.25 var(--f-display,var(--display,inherit))}",
 ".lo-tx span{font:400 14px/1.45 var(--f-body,var(--body,inherit));opacity:.78}",
 ".rk-empty{width:100%}",
 ".lo-toast{position:fixed;left:50%;bottom:calc(var(--sai-bottom,env(safe-area-inset-bottom,0px)) + 96px);z-index:70;transform:translateX(-50%);max-width:calc(100vw - 32px);padding:12px 18px;border-radius:14px;background:var(--card-bg,var(--lo-float,#321112));color:#F3E3E0;font:500 14px/1.4 var(--f-body,var(--body,inherit));box-shadow:0 0 0 1px var(--lo-float-ring,rgba(243,227,224,.2)),0 12px 32px rgba(0,0,0,.45)}",
 ":root.lights .lo-toast{background:#FBF2EE;color:#2A0E14;box-shadow:0 12px 32px rgba(90,15,26,.18)}",
 ".sc-me.lo-ph{background-size:cover;background-position:center;color:transparent}"
].join("\n");
D.head.appendChild(css);

function card(ic, head, line, id) {
 var e = D.createElement("div"); e.className = "lo-empty"; if (id) e.id = id; e.setAttribute("role", "status");
 e.innerHTML = '<span class="lo-ic" aria-hidden="true">' + icon(ic) + '</span><span class="lo-tx"><b>' + esc(head) + "</b>" + (line ? "<span>" + esc(line) + "</span>" : "") + "</span>";
 return e;
}
var tt = 0;
function toast(t) {
 var e = D.querySelector(".lo-toast"); if (!e) { e = D.createElement("div"); e.className = "lo-toast"; e.setAttribute("role", "status"); D.body.appendChild(e); }
 e.textContent = t; clearTimeout(tt); tt = setTimeout(function () { if (e.parentNode) e.parentNode.removeChild(e); }, 3200);
}

/* ---------- the bar: who is signed in ---------- */
function bar(m) {
 var who = D.querySelector(".sc-who"); if (!who || !m) return;
 var c = who.querySelector(".sc-me"), l = who.querySelector(".sc-wl"), vn = vname(m);
 if (c) {
  if (m.avatar) { c.classList.add("lo-ph"); c.style.backgroundImage = "url(" + JSON.stringify(m.avatar) + ")"; c.textContent = initial(m); }
  else { c.classList.remove("lo-ph"); c.style.backgroundImage = ""; c.textContent = initial(m); }
  c.title = vn ? "Signed in as " + vn : "Signed in";
 }
 if (l && vn) l.textContent = vn;
 var yt = D.querySelector(".ap-yt small"); if (yt && vn) yt.textContent = "Signed in as " + vn;
}

/* ---------- Room ---------- */
function welcome(m) {
 var w = D.querySelector(".welcome > span"); if (!w || !m || w.__lo === first(m)) return;
 w.__lo = first(m);
 var br = w.querySelector("br") ? "<br>" : " ";
 w.innerHTML = "Welcome " + esc(first(m)) + "," + br + "let&rsquo;s get <b>WIREd</b> up";
}
var rackEl = null;
function rackEmpty(e) {
 rackEl = e || rackEl; if (!rackEl) return;
 var ready = !!L.on;
 rackEl.textContent = "";
 rackEl.appendChild(ready ? card("rack", "Your Rack is empty", "Every film you WIRE lands here as a cassette.") : card("rack", "Getting your Rack", ""));
}
/* the Rack's one sample cassette (shared/live.js keeps The Conjuring until the viewer's own first cassette) */
function rackSample() {
 var on = !!D.querySelector('#rack .spine[data-id="filmx"]'), r = $("rack"), sl = $("lo-slot"), m = me();
 var own = D.querySelectorAll('#rack .spine:not([data-id="filmx"])').length, want = on || (own > 0 && own < 4);
 R.classList.toggle("lo-rks", on);
 R.classList.toggle("lo-slotted", want);
 var i = D.querySelector("#rackh .sc-tag .sc-i");
 if (on && i) i.setAttribute("data-i", "The Conjuring is a sample cassette, so you can see what a cassette holds. It leaves when your first own cassette lands.");
 /* the mark sits on the sample cassette itself */
 var sm = D.querySelector('#rack .spine[data-id="filmx"] .st small');
 if (sm && !sm.querySelector(".lo-smp")) { var k = D.createElement("b"); k.className = "lo-smp"; k.textContent = "Sample"; sm.insertBefore(D.createTextNode(" · "), sm.firstChild); sm.insertBefore(k, sm.firstChild); }
 /* the slot: under the sample it says where the first cassette lands (with the steps on wide screens); beside a short
    Rack of the viewer's own (under 4) it fills the column on wide screens with where the next one lands */
 if (want && r) {
  var k2 = on ? "first" : "next";
  if (!sl) { sl = D.createElement("div"); sl.id = "lo-slot"; sl.setAttribute("role", "note"); }
  if (sl.__k !== k2) {
   sl.__k = k2; sl.className = "lo-slot" + (on ? "" : " lo-next");
   sl.innerHTML = '<span aria-hidden="true">' + icon("rack") + '</span><p class="lo-sh"><span>' + (on ? '<span class="lo-w">Your first WIREd film lands here as a cassette.</span><span class="lo-p"><b>Your first cassette</b><small>WIRE a film to fill it</small></span>' : "Your next WIREd film lands here.") + '</span></p>' +
    (on ? '<span class="lo-win" aria-hidden="true"><svg viewBox="0 0 116 50" fill="none" aria-hidden="true"><g stroke="currentColor" stroke-width="1.2" opacity=".5"><circle cx="30" cy="25" r="15"/><circle cx="86" cy="25" r="15"/></g><g fill="currentColor" opacity=".7"><circle cx="30" cy="25" r="5"/><circle cx="86" cy="25" r="5"/></g></svg></span>' : "") +
    (on ? '<ol class="lo-steps"><li><b>1</b>Press WIRE up when your film starts.</li><li><b>2</b>Pocket your phone and watch.</li><li><b>3</b>Introspect after the film. Your cassette lands here.</li></ol>' : "");
  }
  if (sl.parentNode !== r || sl !== r.lastElementChild) r.appendChild(sl);
 } else if (sl && sl.parentNode) sl.parentNode.removeChild(sl);
 /* the You bubble on the viewer's own Splice cassette is their initial (the first one, before the friends).
    The sample keeps its sample member S: the viewer was not at that Splice */
 if (m) { var a = initial(m); [].forEach.call(D.querySelectorAll("#rack .spine .ws b:first-child"), function (b) { var sp = b.closest(".spine"); if (sp && /^lw\d+$/.test(sp.getAttribute("data-id") || "") && b.textContent !== a) b.textContent = a; }); }
}
/* a Sample mark on a heading whose place still shows the sample */
function stag(h, on, info) {
 if (!h) return;
 var t = h.querySelector(".lo-stag");
 if (!on) { if (t) t.parentNode.removeChild(t); return; }
 if (!t) {
  t = D.createElement("span"); t.className = "sc-tag lo-stag";
  t.innerHTML = 'Sample<button type="button" class="sc-i" data-i-title="Sample" aria-label="What is Sample?"></button>';
  h.appendChild(document.createTextNode(" ")); h.appendChild(t);
 }
 t.querySelector(".sc-i").setAttribute("data-i", info);
}

/* "Send it to my laptop": the extension link goes to the viewer's own email (backend: POST /api/me/send-extension) */
function sendLaptop(b, say, stEl) {
 var t0 = b ? b.textContent : "", a = addr();
 if (b) { b.disabled = true; b.textContent = "Sending"; }
 if (stEl) stEl.textContent = "Sending";
 return L.api("/api/me/send-extension", { json: {} }).then(function (d) {
  if (d && d.sent) { say("Sent to " + (d.to || "your email") + ". Open it on your laptop."); if (b) { b.textContent = "Send again"; b.classList.add("q"); } if (stEl) stEl.textContent = "Sent"; }
  else { say("Email isn't set up yet. On your laptop, open " + a + "."); if (b) b.textContent = t0; if (stEl) stEl.textContent = "Add"; }
 }, function (er) {
  say(er && er.status === 429 ? "Sent already. Check your inbox, or open " + a + " on your laptop." : "Couldn't send just now. On your laptop, open " + a + ".");
  if (b) b.textContent = t0; if (stEl) stEl.textContent = "Add";
 }).then(function () { if (b) b.disabled = false; });
}

/* ---------- House and Booth ---------- */
function realCount() { try { return (L.list ? L.list() : []).filter(function (r) { return /^lw\d+$/.test(r.id) && !(r.live && r.live.open); }).length; } catch (e) { return 0; } }
function house() {
 /* Splices: the samples stay, marked (the heading's own Sample tag), until the viewer's first real Splice */
 var spl = !!$("lv-spl") || R.classList.contains("lv-real");   /* lv-real: the deck holds the viewer's own Splices (house.html) */
 R.classList.toggle("lo-hasspl", spl);
 var si = D.querySelector("#splices h1 .sc-tag .sc-i");
 if (si && !spl) si.setAttribute("data-i", "Made-up people and Watches, so you can see how a Splice Watch reads. These samples disappear once you finish your first Splice.");
 /* Booth: every sample stays, marked. The CritAIque box turns real with the viewer's first Watch (shared/live-booth.js);
    Mixtapes and Before you watch are not cut from real Watches yet, so they stay samples */
 stag($("b-ask-t"), !realCount(), "Sample answers from a made-up Rack, so you can see how CritAIque reads. It reads your own Rack after your first Watch.");
 stag($("b-mx-t"), true, "Made-up Mixtapes, so you can see how scenes are cut across films. Yours are cut from your own cassettes.");
 stag($("b-call-t"), true, "A made-up guess, so you can see how a pencil call reads. Yours come from your own Rack.");
}

/* ---------- paint ---------- */
function paint() {
 var m = me();
 bar(m);
 if (PAGE === "room") { welcome(m); rackEmpty(); rackSample(); }
 if (PAGE === "house") house();
}
function go() { paint(); W.addEventListener("load", paint); setTimeout(paint, 1200); }
try { bar(me()); } catch (e) {}   /* the bar is already drawn (appbar.js runs first): put the viewer in it before the first paint */
if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", go); else go();
W.addEventListener("scenapse-live-me", paint);
/* the Ready to WIRE strip reads the devices again while one is missing (shared/live-setup.js): the gadget tiles follow */

W.ScenapseOwn = { rackEmpty: rackEmpty, sendLaptop: sendLaptop, me: me, paint: paint };
})(window);
