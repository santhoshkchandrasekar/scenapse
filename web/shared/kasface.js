/* Scenapse · the face of a shelf cassette (APP-53, 2026-12-30). See shared/kasface.css for the drawing.

   Three jobs, for every .kas on the page, again whenever one changes its film, its booking or its size:
   - hubs: the window gets its two hubs, the Rack cassette's own (ReelMini.geo.hubPath), and nothing else.
   - shade: the poster runs under the words, so the pixels under the label row and the marks row are read and the shade
     behind the words is set only as strong as this poster needs for 4.5 to 1. Light ink over the shell's dark tone, or
     dark ink over the poster's pale tone when that needs clearly less shade. A poster that cannot be read keeps the
     shade the stylesheet starts with.
   - fit: a name too long for its line beside the mark steps down in size, then takes two lines, then the whole line without
     the mark; only a name too long for all of that ends in an ellipsis.

   ScenapseKas = { paint(), state(k) }   state: the shade's kind and strength, the name's step, and the worst pixel read
   under the words (what the tests check the contrast against) */
(function (W) {
"use strict";
var D = W.document;
var NS = "http://www.w3.org/2000/svg", INK = [243, 227, 224], PIX = {}, WAIT = {};

/* ---------- hubs ---------- */
function hub(right) {
 var g = W.ReelMini && W.ReelMini.geo; if (!g || !g.hubPath) return null;
 var s = D.createElementNS(NS, "svg");
 s.setAttribute("viewBox", "200 200 100 100"); s.setAttribute("class", "khub " + (right ? "hr" : "hl")); s.setAttribute("aria-hidden", "true");
 s.innerHTML = '<circle cx="250" cy="250" r="49.4" fill="#120708"/><g><path fill-rule="evenodd" d="' + g.hubPath(right ? 1.2 : -1.9) + '" fill="#F3E3E0"/></g>';
 return s;
}
function hubs(k) {
 var w = k.querySelector(".kwin"); if (!w || w.querySelector(".khub")) return;
 var l = hub(false), r = hub(true); if (!l || !r) return;
 w.textContent = ""; w.appendChild(l); w.appendChild(r);
}

/* ---------- colours ---------- */
function lum(c) { function f(v) { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); } return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); }
function ratio(a, b) { var x = Math.max(a, b), y = Math.min(a, b); return (x + .05) / (y + .05); }
function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
var CX = null;
function rgb(v, fallback) {
 v = String(v || "").trim(); if (!v) return fallback;
 try {
  if (!CX) CX = D.createElement("canvas").getContext("2d");
  CX.fillStyle = "#000"; CX.fillStyle = v; var s = CX.fillStyle, m;
  if ((m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(s))) return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
  if ((m = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(s))) return [+m[1], +m[2], +m[3]];
 } catch (e) {}
 return fallback;
}
function say(c) { return c.map(Math.round).join(" "); }

/* ---------- the poster's pixels under the words ---------- */
function src(k) { var m = /url\(\s*(["']?)(.*?)\1\s*\)/.exec(getComputedStyle(k).getPropertyValue("--img") || ""); return m && m[2] ? m[2] : ""; }
/* how far down the poster is held (the second word of --pos): "center" is the middle */
function posY(k) {
 var p = (getComputedStyle(k).getPropertyValue("--pos") || "").trim().split(/\s+/), y = p[1] || "", m = /^(-?[\d.]+)%$/.exec(y);
 return m ? Math.max(0, Math.min(100, +m[1])) : y === "top" ? 0 : y === "bottom" ? 100 : 50;
}
function read(url, y, done) {
 var id = url + "|" + y; if (PIX[id] !== undefined) { done(PIX[id]); return; }
 if (WAIT[id]) { WAIT[id].push(done); return; }
 WAIT[id] = [done];
 var end = function (v) { PIX[id] = v; var q = WAIT[id] || []; delete WAIT[id]; q.forEach(function (f) { f(v); }); };
 var im = new Image(), abs;
 try { abs = new URL(url, D.baseURI); if (abs.origin !== W.location.origin) im.crossOrigin = "anonymous"; } catch (e) {}
 im.decoding = "async"; im.referrerPolicy = "no-referrer";
 im.onerror = function () { end(null); };
 im.onload = function () {
  try {
   /* the face at 100 x 62.5 with the poster laid on it as the stylesheet's cover does */
   var FW = 100, FH = 62.5, c = D.createElement("canvas"); c.width = FW; c.height = 63;
   var x = c.getContext("2d", { willReadFrequently: true }), s = Math.max(FW / im.naturalWidth, FH / im.naturalHeight), w = im.naturalWidth * s, h = im.naturalHeight * s;
   x.drawImage(im, (FW - w) / 2, (FH - h) * y / 100, w, h);
   /* under the label row (3 to 15 down) and under the marks row (43 to 50 down) */
   var L = [];
   [[9, 3, 82, 12], [11, 43, 78, 7]].forEach(function (r) { var d = x.getImageData(r[0], r[1], r[2], r[3]).data, i; for (i = 0; i < d.length; i += 4) L.push([lum([d[i], d[i + 1], d[i + 2]]), d[i], d[i + 1], d[i + 2]]); });
   L.sort(function (a, b) { return a[0] - b[0]; });
   end({ hi: L[Math.floor(L.length * .97)].slice(1), lo: L[Math.floor(L.length * .03)].slice(1) });
  } catch (e) { end(null); }
 };
 im.src = url;
}
/* the least shade of colour sc over the worst pixel that lets every ink pass 4.5 to 1 */
function need(inks, sc, worst) {
 for (var a = 0; a <= .92; a += .02) { var bg = lum(mix(worst, sc, a)), ok = true, i; for (i = 0; i < inks.length; i++) if (ratio(lum(inks[i]), bg) < 4.5) ok = false; if (ok) return a; }
 return .92;
}
function shade(k) {
 var cs = getComputedStyle(k), c1 = rgb(cs.getPropertyValue("--c1"), [42, 13, 7]), booked = k.classList.contains("sw-booked");
 var acc = booked ? [255, 210, 63] : rgb(cs.getPropertyValue("--ac"), [255, 176, 142]), url = src(k), y = posY(k), want = url + "|" + y + "|" + c1.join() + "|" + acc.join();
 if (k.__ksh === want) return; k.__ksh = want;
 var sd = mix(c1, [0, 0, 0], .5);
 function set(a, sc, tx, kx, how, worst) {
  if (k.__ksh !== want) return;
  k.__kw = worst || null;
  k.style.setProperty("--sa", a.toFixed(2)); k.style.setProperty("--sc", say(sc)); k.style.setProperty("--tx", tx); k.style.setProperty("--kx", kx); k.dataset.shade = how;
 }
 var hexAcc = "rgb(" + say(acc).replace(/ /g, ",") + ")";
 /* no poster: the shell's own colour is the face, so the worst pixel is the shell */
 if (!url) { set(need([INK, acc], sd, c1), sd, "#F3E3E0", hexAcc, "light", c1); return; }
 read(url, y, function (px) {
  if (!px) { set(.6, sd, "#F3E3E0", hexAcc, "unread"); return; }
  var aL = need([INK, acc], sd, px.hi), pale = mix(c1, [255, 255, 255], .86), inkD = mix(c1, [0, 0, 0], .72), aD = need([inkD], pale, px.lo), dark = aD + .2 < aL, d = "rgb(" + say(inkD).replace(/ /g, ",") + ")";
  if (dark) set(aD, pale, d, d, "dark", px.lo); else set(aL, sd, "#F3E3E0", hexAcc, "light", px.hi);
 });
}

/* ---------- the name fits its line ---------- */
function textW(t) { var r = D.createRange(); r.selectNodeContents(t); return r.getBoundingClientRect().width; }
function textH(t) { var r = D.createRange(); r.selectNodeContents(t); return r.getBoundingClientRect().height; }
function fit(k) {
 var t = k.querySelector(".kt"), box = k.querySelector(".ktxt"), kk = k.querySelector(".kk"); if (!t || !box || !box.clientWidth) return;
 var want = t.textContent + "|" + (kk ? kk.textContent : "") + "|" + box.clientWidth + "|" + getComputedStyle(t).fontFamily;
 if (k.__kft === want) return; k.__kft = want;
 var s = 1; k.classList.remove("k2l", "k1"); k.style.setProperty("--fs", "1"); k.style.removeProperty("--lr");
 /* the mark taller than the row (two lines at the phone's larger text): the row takes the mark's height */
 var kh = kk ? kk.getBoundingClientRect().height : 0; if (kh > box.clientHeight + .5) k.style.setProperty("--lr", Math.ceil(kh) + "px");
 var room = box.clientWidth - (kk ? kk.getBoundingClientRect().width : 0) - (parseFloat(getComputedStyle(box).columnGap) || 0) - 2;
 while (s > .72 && textW(t) > room) { s -= .04; k.style.setProperty("--fs", s.toFixed(2)); }
 if (textW(t) <= room) return;
 /* two lines: step down until both sit inside the row; the stylesheet's two line clamp ends a name still too long */
 s = 1; k.classList.add("k2l"); k.style.setProperty("--fs", "1");
 while (s > .6 && textH(t) > box.clientHeight) { s -= .04; k.style.setProperty("--fs", s.toFixed(2)); }
 if (textH(t) <= box.clientHeight + 1) return;
 /* a row too low for two lines: the kind makes way and the name has the whole line, with an ellipsis at the very end */
 s = 1; k.classList.remove("k2l"); k.classList.add("k1"); k.style.setProperty("--fs", "1"); room = box.clientWidth - 2;
 while (s > .72 && textW(t) > room) { s -= .04; k.style.setProperty("--fs", s.toFixed(2)); }
}

/* ---------- all of them, and again when one changes ---------- */
function paint() { [].forEach.call(D.querySelectorAll(".kas"), function (k) { hubs(k); shade(k); fit(k); }); }
var due = 0;
function soon() { if (due) return; due = W.requestAnimationFrame(function () { due = 0; paint(); }); }
function refit() { [].forEach.call(D.querySelectorAll(".kas"), function (k) { k.__kft = ""; }); soon(); }
function start() {
 paint();
 if (W.MutationObserver) new MutationObserver(function (ms) {
  for (var i = 0; i < ms.length; i++) {
   var m = ms[i], t = m.target, e = t && t.nodeType === 1 ? t : t && t.parentElement;
   if (m.type === "attributes") { if (e && e.classList && e.classList.contains("kas")) { soon(); return; } continue; }
   if (e && e.closest && e.closest(".kas")) { soon(); return; }
   for (var j = 0; j < m.addedNodes.length; j++) { var n = m.addedNodes[j]; if (n.nodeType === 1 && (n.classList.contains("kas") || n.querySelector(".kas"))) { soon(); return; } }
  }
 }).observe(D.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["style", "class"] });
 W.addEventListener("resize", soon);
 if (D.fonts && D.fonts.ready) D.fonts.ready.then(refit, refit);
 W.setTimeout(refit, 700);
}
W.ScenapseKas = { paint: paint, state: function (k) { return { shade: k.dataset.shade || "", alpha: +k.style.getPropertyValue("--sa") || 0, step: +k.style.getPropertyValue("--fs") || 1, worst: k.__kw || null }; } };
if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", start); else start();
})(window);
