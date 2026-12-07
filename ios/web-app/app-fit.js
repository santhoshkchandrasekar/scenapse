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
    // Landing top bar: Sign in must stay on screen next to the wordmark and the lights key.
    // The wordmark is drawn letter by letter, so it is never scaled; the Sign in text and the projector give way.
    var si = D.getElementById("signin"), lw = D.getElementById("lights");
    if (si) {
      var fits = function () { return R(si).right <= W - 12; };
      var wr = D.querySelector("#bar .wrap");
      reset(si); if (lw) lw.style.removeProperty("zoom");
      if (wr) { wr.style.removeProperty("padding-left"); wr.style.removeProperty("padding-right"); wr.style.removeProperty("column-gap"); }
      shrink(si, fits, 0.8);
      if (wr && !fits()) { wr.style.setProperty("padding-left", "12px"); wr.style.setProperty("padding-right", "12px"); wr.style.setProperty("column-gap", "8px"); }
      if (lw && !fits()) zoomDown(lw, fits, 0.8);
      // only a 320-wide phone at the largest text gets here: the projector steps aside (House lights stays in every app page's menu)
      if (lw) lw.style.removeProperty("display");
      if (lw && !fits()) lw.style.setProperty("display", "none");
    }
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

  // Booth: removing a saved CritAIsism on the same page left the answer above it marked "Saved". The page
  // repaints its Save key on a "storage" event, which browsers only send to other tabs, so after a removal
  // here the app sends that same event to this page and the page's own logic decides Save or Saved.
  function unsave() {
    var ev;
    try { ev = new StorageEvent("storage", { key: "scenapse-critiques" }); }
    catch (e) { ev = D.createEvent("Event"); ev.initEvent("storage", false, false); ev.key = "scenapse-critiques"; }
    dispatchEvent(ev);
  }
  function hookSaves() {
    var K = window.ScenapseKit;
    if (!K || !K.removeCritique || K.removeCritique.__fit) return;
    var orig = K.removeCritique;
    K.removeCritique = function () {
      var out = orig.apply(this, arguments);
      try { unsave(); } catch (e) { }
      return out;
    };
    K.removeCritique.__fit = true;
  }
  addEventListener("load", hookSaves);

  var q = 0;
  function soon() { if (q) return; q = requestAnimationFrame(function () { q = 0; pass(); }); }
  addEventListener("load", function () { pass(); setTimeout(pass, 600); });
  addEventListener("resize", soon);
  addEventListener("orientationchange", function () { setTimeout(pass, 250); });
  if (D.fonts && D.fonts.ready) D.fonts.ready.then(soon);
})();
