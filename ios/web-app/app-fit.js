/* Scenapse app fit layer. Runs in the Android and iOS apps on every page (the app follows the phone's font size,
   up to 125%). Where a larger text size or an in-between width would make text collide or push a key off
   screen, it shrinks only that text, step by step, until it fits. Nothing is hidden or moved. */
(function () {
  var D = document;
  function px(e) { return parseFloat(getComputedStyle(e).fontSize) || 0; }
  // shrink el's font until ok() is true, at most to min x its size when the pass started
  function shrink(el, ok, min) {
    if (!el || ok()) return;
    if (!el.dataset.fitBase) { el.dataset.fitBase = px(el); el.dataset.fitInline = el.style.getPropertyValue("font-size"); }
    var base = +el.dataset.fitBase, f = 1;
    while (!ok() && f > min) { f -= 0.04; el.style.setProperty("font-size", (base * f).toFixed(2) + "px", "important"); }
  }
  function reset(el) {
    if (!el || !el.dataset.fitBase) return;
    if (el.dataset.fitInline) el.style.setProperty("font-size", el.dataset.fitInline, "important"); else el.style.removeProperty("font-size");
    delete el.dataset.fitBase; delete el.dataset.fitInline;
  }
  function R(e) { return e.getBoundingClientRect(); }
  // for composite pieces (a wordmark built of several spans): scale the whole piece with CSS zoom
  function zoomDown(el, ok, min) {
    if (!el) return;
    el.style.removeProperty("zoom");
    var z = 1;
    while (!ok() && z > min) { z -= 0.04; el.style.setProperty("zoom", z.toFixed(2)); }
  }

  var pass = function () {
    var W = innerWidth;
    // (Landing Sign in key: fixed in the site itself, V3 seq 70, QA W3.)
    // What's next cassettes: the film title stays between its genre line and the reel window.
    [].forEach.call(D.querySelectorAll(".klab"), function (k) {
      var t = k.querySelector(".kt"), w = k.querySelector(".kwin"), r = k.querySelector(".krow");
      if (!t || !w || !t.offsetWidth) return;
      reset(t);
      shrink(t, function () { var a = R(t), b = R(w); return a.bottom <= b.top - 4 && (!r || a.top >= R(r).bottom); }, 0.6);
    });
  };
  // Words that must not break: shrink until the longest word fits its box.
  function fitWords(sel, min) {
    [].forEach.call(D.querySelectorAll(sel), function (b) {
      if (!b.offsetWidth) return;
      reset(b);
      shrink(b, function () { return b.scrollWidth <= Math.min(b.clientWidth, b.parentElement.clientWidth) + 1; }, min);
    });
  }
  var _pass = pass;
  pass = function () { _pass(); fitWords(".facts .fact dd b", 0.7); };
  window.__appFit = function () { pass(); };

  // (Booth Saved key after Remove: fixed in the site itself, V3 seq 70 shared/kit.js, QA W4.)

  var q = 0;
  function soon() { if (q) return; q = requestAnimationFrame(function () { q = 0; pass(); }); }
  addEventListener("load", function () { pass(); setTimeout(pass, 600); });
  addEventListener("resize", soon);
  addEventListener("orientationchange", function () { setTimeout(pass, 250); });
  if (D.fonts && D.fonts.ready) D.fonts.ready.then(soon);
})();
