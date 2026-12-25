/* Scenapse · the Room's "Take one for a spin" shelf stays fresh (APP-44, 2026-12-24).
   His words: "if a person has seen the films present in the Take a spin, they should be updated with new films".

   The shelf's four cassettes are written in room.html. For a signed-in viewer the server says which of them the viewer
   already has (a Watch in the Rack, a booked Watch, a film brought into Seen before) and sends fresh films for their
   places: the most watched this week that are out now and that the viewer does not have (GET /api/shelf, no AI).
   A Watch kept only on this device (shared/watches.js) counts too.

   - Only a seen cassette changes. The others keep their place, so the shelf never shuffles.
   - A fresh film stays in its place until the viewer has seen that one too; then the next takes over.
   - The answer is kept on the device, so the next visit paints the fresh films at once and corrects them after.
   - Nothing fresh to give (no catalogue answer): the cassette stays as it is, never an empty place.
   - Signed out and in a Sneak Peek the sample shelf is untouched.
   - The big cassette carries a booked Watch when there is one (shared/plan.js): the shelf leaves it alone until the
     booking is gone.

   ScenapseShelf = { refresh(), state() } */
(function (W) {
"use strict";
var D = W.document, R = D.documentElement, LV = W.ScenapseLive;
if (!LV || !LV.signed || !LV.api || (W.ScenapsePeek && W.ScenapsePeek.on)) return;
var KEY = "scenapse-shelf", TINT = ["#5A0F1A", "#12343B", "#20264A", "#6B3420", "#36423F", "#5E5226", "#4A1A22"];

function hash(s) { var h = 7; s = String(s || ""); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
function low(s) { return String(s || "").trim().toLowerCase(); }
/* whose shelf this is: a short hash of the sign-in, never the sign-in itself (as shared/live.js marks its saved Rack) */
function mark() {
 var t = ""; try { t = W.sessionStorage.getItem("scenapse-web-token") || ""; } catch (e) {}
 if (!t) try { t = String((JSON.parse(W.localStorage.getItem("scenapse-app") || "{}") || {}).token || ""); } catch (e) {}
 return t ? hash(t).toString(36) : "";
}
function okFilm(f) { return !!(f && typeof f.title === "string" && f.title && (f.wide || f.poster)); }
function okUrl(u) { return typeof u === "string" && /^(https:\/\/|\/|img\/)[^"'()\\\s]+$/.test(u); }
function load() {
 try {
  var c = JSON.parse(W.localStorage.getItem(KEY) || "null"), m = mark();
  if (!c || typeof c.put !== "object" || !c.put || (m && c.tk !== m)) return { put: {} };
  Object.keys(c.put).forEach(function (k) { if (!okFilm(c.put[k])) delete c.put[k]; });
  return { put: c.put };
 } catch (e) { return { put: {} }; }
}
function save() { try { W.localStorage.setItem(KEY, JSON.stringify({ tk: mark(), put: S.put })); } catch (e) {} }
var S = load();

/* ---------- the cassettes ---------- */
function slots() { return [].slice.call(D.querySelectorAll("#wireup, .kas.ksm:not(.sw-own), .kas.ap-k2")); }
function parts(k) { return { kk: k.querySelector(".kk"), kt: k.querySelector(".kt") }; }
/* what room.html wrote on this cassette, read once, before anything here changes it */
function own(k) {
 if (k.__sf) return k.__sf;
 var p = parts(k); if (!p.kk || !p.kt || booked(k)) return null;      /* a booked cassette shows the booking, not its own film */
 var c = W.ScenapseWatches && W.ScenapseWatches.cat && W.ScenapseWatches.cat(p.kt.textContent);
 k.__sf = { kk: p.kk.textContent, kt: p.kt.textContent, al: k.getAttribute("aria-label") || "", css: k.style.cssText, y: (c && c.y) || 0 };
 return k.__sf;
}
function booked(k) { return k.classList.contains("sw-booked"); }
function shell(k, f) {
 var P = W.ScenapsePalette; if (!P || !P.forPoster || !f.poster) return;
 P.forPoster(f.poster, function (c) {
  if (!c || k.__sfT !== f.title) return;
  k.style.setProperty("--c1", "color-mix(in srgb," + c[1] + " 60%," + c[0] + ")");
  k.style.setProperty("--sh", "radial-gradient(90% 120% at 100% 0%," + c[2] + ",transparent 60%),radial-gradient(90% 130% at 0% 100%," + c[0] + ",transparent 62%)," + c[1]);
  k.style.setProperty("--sh-a", c[0]); k.style.setProperty("--sh-b", c[1]); k.style.setProperty("--sh-c", c[2]);
 });
}
function wear(k, f) {
 var p = parts(k), o = own(k); if (!o || booked(k)) return;
 if (k.__sfT === f.title) return;
 var img = okUrl(f.wide) ? f.wide : okUrl(f.poster) ? f.poster : "";
 k.__sfT = f.title; k.style.cssText = o.css;
 ["--sh", "--sh-spine", "--sh-a", "--sh-b", "--sh-c"].forEach(function (v) { k.style.removeProperty(v); });
 k.style.setProperty("--c1", TINT[hash(f.title) % TINT.length]);
 k.style.setProperty("--img", img ? 'url("' + img + '")' : "none");
 k.style.setProperty("--pos", img === f.wide ? "center" : "center 22%");
 p.kk.textContent = f.genre || "Film"; p.kt.textContent = f.title;
 k.setAttribute("aria-label", "WIRE up " + f.title);
 if (f.ref) k.dataset.ref = String(f.ref); else delete k.dataset.ref;
 k.dataset.fresh = "1";
 shell(k, f);
}
function back(k) {
 var p = parts(k), o = k.__sf; if (!o || !k.__sfT || booked(k)) return;
 k.__sfT = ""; k.style.cssText = o.css; p.kk.textContent = o.kk; p.kt.textContent = o.kt; k.setAttribute("aria-label", o.al);
 delete k.dataset.ref; delete k.dataset.fresh;
 if (k.id === "wireup" && R.classList.contains("ap") && /blank cassette/i.test(p.kk.textContent)) p.kk.textContent = "Horror";   /* as shared/app-phone.js names it */
 var c = W.ScenapseWatches && W.ScenapseWatches.cat && W.ScenapseWatches.cat(o.kt);
 if (c && W.ScenapsePalette) W.ScenapsePalette.paint(k, c.id);
}
/* every cassette wears what the kept answer says: its fresh film, or its own */
function paint() {
 slots().forEach(function (k) {
  var o = own(k); if (!o) return;
  var f = S.put[o.kt]; if (okFilm(f)) wear(k, f); else back(k);
 });
}

/* ---------- the answer ---------- */
function mine() { try { return (W.ScenapseWatches.list() || []).map(function (w) { return low(w.t || w.title); }); } catch (e) { return []; } }
var busy = false, at = 0;
function refresh() {
 var ks = slots().filter(own); if (!ks.length || busy) return;
 var own4 = ks.map(function (k) { return k.__sf; }), fresh = own4.map(function (o) { return S.put[o.kt] || null; });
 /* asked about: the shelf's own films, then the fresh ones standing in for them */
 var q = [], ask = function (t, y) { q.push("t=" + encodeURIComponent(t)); q.push("y=" + (+y || 0)); };
 own4.forEach(function (o) { ask(o.kt, o.y); });
 var asked = fresh.filter(Boolean); asked.forEach(function (f) { ask(f.title, f.year); });
 busy = true; at = Date.now();
 LV.api("/api/shelf?" + q.join("&")).then(function (d) {
  busy = false; if (!d || !Array.isArray(d.seen)) return;
  var dev = mine(), pool = (Array.isArray(d.films) ? d.films : []).filter(okFilm), put = {}, n = own4.length;
  var seenOwn = function (i) { return !!d.seen[i] || dev.indexOf(low(own4[i].kt)) >= 0; };
  var seenFresh = function (f) { var j = asked.indexOf(f); return !!d.seen[n + j] || dev.indexOf(low(f.title)) >= 0; };
  var used = {};
  own4.forEach(function (o, i) {
   if (!seenOwn(i)) return;                                   /* not seen: the cassette is its own film again */
   var f = fresh[i];
   if (f && !seenFresh(f)) { put[o.kt] = f; used[low(f.title)] = 1; return; }      /* its fresh film still waits to be watched */
   put[o.kt] = null;
  });
  own4.forEach(function (o) {
   if (put[o.kt] !== null) return;
   var f = null; while (pool.length && !f) { var x = pool.shift(); if (!used[low(x.title)] && dev.indexOf(low(x.title)) < 0) f = x; }
   if (f) { used[low(f.title)] = 1; put[o.kt] = { title: f.title, year: f.year || 0, ref: f.ref || "", poster: f.poster || "", wide: f.wide || "", genre: f.genre || "" }; }
   else if (S.put[o.kt]) put[o.kt] = S.put[o.kt];              /* nothing fresh to give: what stands there stays */
   else delete put[o.kt];
  });
  S.put = put; save(); paint();
 }, function () { busy = false; });
}

paint();
function start() { paint(); refresh(); }
if (LV.ready) LV.ready(start); else start();
D.addEventListener("DOMContentLoaded", paint);
W.addEventListener("load", function () {
 paint();
 /* a booking takes the big cassette and gives it back (shared/plan.js): the shelf's film returns with it */
 var big = D.getElementById("wireup");
 if (big && W.MutationObserver) new MutationObserver(function () { if (!booked(big)) { big.__sfT = big.__sfT && parts(big).kt.textContent === big.__sfT && big.dataset.ref ? big.__sfT : ""; paint(); } }).observe(big, { attributes: true, attributeFilter: ["class"] });
});
/* back on the page after a Watch: ask again, at most once a minute */
function again() { if (D.visibilityState !== "hidden" && Date.now() - at > 60000) refresh(); }
D.addEventListener("visibilitychange", again); W.addEventListener("pageshow", again);
W.ScenapseShelf = { refresh: refresh, state: function () { return JSON.parse(JSON.stringify(S.put)); } };
})(window);
