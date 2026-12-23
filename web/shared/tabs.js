/* Scenapse tabs: Room, House and Booth change at once.
   Room is one document, House and Booth another. Whichever opens first keeps the other alive behind it in a
   same-origin frame, so a tab change is a cut between two finished pages: nothing loads, nothing is rebuilt,
   and each tab keeps its own scroll. The page that is not on screen stops drawing (its animation frames wait,
   its CSS animations pause) until it is shown again.
   Wherever the frame cannot be used (a blocked frame, data saver, comment mode in the viewer) a tab is an
   ordinary page change, which the skeleton covers.
   A framed page cannot see the screen's safe area (the status bar, a notch, the gesture bar), so the page that
   opened first measures it and hands it down as --sai-top, --sai-right, --sai-bottom and --sai-left, which every
   stylesheet reads before env(). That is what lets the phone apps, which draw edge to edge, keep the frame. */
(function () {
  "use strict";
  var W = window, D = document, R = D.documentElement;
  var PAGE = /(^|\/)house(\.html)?$/.test(location.pathname) ? "house" : "room", OTHER = PAGE === "room" ? "house" : "room";
  var FILE = { room: "room.html", house: "house.html" };
  /* on the live site the pages answer at /room and /house: addresses this file writes or loads use those names there, and a
     link that says room.html or house.html still counts as the same page */
  var CLEAN = /^https?:$/.test(location.protocol) && /(^|\/)(room|house)$/.test(location.pathname);
  function addr(p) { return CLEAN ? p : FILE[p]; }
  var BOOTH = /^#(booth|ask|mixtapes|mix-[\w-]+|call|call-[\w-]+|critique-[\w-]+|critique|saved)$/;
  function pageOf(k) { return k === "room" ? "room" : "house"; }
  function urlOf(k) { return addr(pageOf(k)) + (k === "booth" ? "#booth" : ""); }
  function fileOf(u) { var f = (u.pathname || "").split("/").pop() || "index.html"; return /^(room|house)$/.test(f) ? f + ".html" : f; }
  var framed = false; try { framed = W.name === "sc-tab" && W.parent !== W && !!W.parent.__scTabs; } catch (e) { framed = false; }
  var bare = /(^|-)embed$|filmx-sample/.test(location.hash.slice(1));

  var css = D.createElement("style"); css.id = "sc-tabs-css";
  css.textContent = "#sc-tab{position:fixed;inset:0;width:100%;height:100%;border:0;margin:0;padding:0;z-index:2147483000;visibility:hidden;background:#130102}" +
    ":root.lights #sc-tab{background:#FAF1EB}html.sc-tabon #sc-tab{visibility:visible}html.sc-tabon.sc-tabbar{overflow:hidden!important}" +
    "html.sc-asleep *,html.sc-asleep *::before,html.sc-asleep *::after{animation-play-state:paused!important}" +
    "html.sc-framed{overscroll-behavior:contain}";
  (D.head || R).appendChild(css);

  /* ---- sleep: a page that is not on screen does no drawing work ---- */
  var asleep = false, q = [], nid = 0, raf = W.requestAnimationFrame.bind(W), caf = W.cancelAnimationFrame.bind(W);
  W.requestAnimationFrame = function (cb) { if (!asleep) return raf(cb); nid++; q.push([nid, cb]); return -nid; };
  W.cancelAnimationFrame = function (id) { if (id < 0) { for (var i = 0; i < q.length; i++) if (q[i][0] === -id) { q.splice(i, 1); break; } } else caf(id); };
  var napT = 0;
  function sleep(v) {
    v = !!v; if (asleep === v) return; asleep = v; W.__scAsleep = v; clearTimeout(napT);
    /* the frames stop at once; the CSS pause touches every element's style, so it lands after the cut has been painted */
    if (v) napT = setTimeout(function () { if (asleep) R.classList.add("sc-asleep"); }, 400);
    else { R.classList.remove("sc-asleep"); var qq = q; q = []; for (var i = 0; i < qq.length; i++) raf(qq[i][1]); }
  }
  /* something this page shows was changed from the other tab while it slept. Only the browser's own storage events count:
     a page that sends itself one to repaint (shared/kit.js, on every read of the server) changed nothing elsewhere, and
     a reload for it made the sleeping Room reload itself over and over on a slow server (Dec 14 2026) */
  /* sc-tl-: where the page line and the lit pill stand (shared/tabline.js writes them on every tab change; counting
     them reloaded the page behind on each change, Dec 22 2026). Only the device's own store can make a page stale. */
  var IGNORE = /^(scenapse-lights$|scenapse-seen$|sc-sk:|sc-bh:|sc-tl-)/, stale = false;
  addEventListener("storage", function (e) {
    if (!e.isTrusted || !asleep || !e.key || IGNORE.test(e.key)) return;
    try { if (e.storageArea && e.storageArea !== W.localStorage) return; } catch (x) { }
    /* a CritAIsism removed or saved in the Room: the Booth repaints its own Save mark, no reload (it would lose the answer) */
    if (PAGE === "house" && e.key === "scenapse-critiques") return;
    if (framed) { try { location.reload(); } catch (x) { } } else stale = true;
  });

  function ownKey() { return PAGE === "room" ? "room" : ((D.body && D.body.dataset.view) || (BOOTH.test(location.hash) ? "booth" : "house")); }
  /* House and Booth share a document: change its view without a history entry of its own */
  function ownView(k) {
    if (PAGE !== "house") return;
    try { history.replaceState(history.state, "", addr("house") + (k === "booth" ? "#booth" : "")); } catch (e) { }
    if (W.hbRoute) W.hbRoute();
  }

  /* ---- the phone's Back button (the Android app asks window.ScenapseBack before it leaves, APP-26) ----
     What is open on this page closes first, the topmost thing first: the suggestions under the ask box, then any
     sheet, menu or dialog (each already closes on Escape), then a window of the split screens. True means Back
     was used up here. */
  function shown(e) { try { var r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < W.innerHeight && c.visibility !== "hidden" && c.display !== "none" && +c.opacity !== 0; } catch (x) { return false; } }
  function overlay() {
    if (/(^|\s)(ap-mix|ap-call|ap-wire-on)(\s|$)/.test(R.className)) return true;
    if (D.querySelector(".sc-bar.more")) return true;
    var n = D.querySelectorAll('[role="dialog"],[aria-modal="true"],dialog[open]');
    for (var i = 0; i < n.length; i++) if (!n[i].hidden && shown(n[i])) return true;
    return false;
  }
  W.__scOverlay = overlay;
  function closeOwn() {
    try { if (W.__apxBack && W.__apxBack(true)) return true; } catch (e) { }
    if (!overlay()) { try { return !!(W.__apxBack && W.__apxBack()); } catch (e) { return false; } }
    var t = D.activeElement && D.activeElement !== D.body ? D.activeElement : D.body;
    ["keydown", "keyup"].forEach(function (tp) { try { t.dispatchEvent(new KeyboardEvent(tp, { key: "Escape", code: "Escape", keyCode: 27, which: 27, bubbles: true, cancelable: true })); } catch (e) { } });
    return true;
  }

  /* =================== the page inside the frame =================== */
  if (framed) {
    var P = W.parent.__scTabs;
    /* the viewer sandboxes this frame, so it may not move the page itself: ask the page to go */
    var nav = function (href) { try { W.parent.postMessage({ __scGo: String(href) }, location.origin === "null" ? "*" : location.origin); } catch (x) { W.parent.postMessage({ __scGo: String(href) }, "*"); } };
    W.__scNav = function (href) { nav(new URL(href, location.href).href); };
    R.classList.add("sc-framed");
    var go = function (u) {   /* leaving this tab's page: the top window goes, never the frame */
      var f = fileOf(u);
      if (u.origin === location.origin && f === FILE[OTHER] && !u.search && (!u.hash || u.hash === "#booth")) P.show(f === FILE.room ? "room" : (u.hash === "#booth" ? "booth" : "house"));
      else nav(u.href);
    };
    D.addEventListener("click", function (e) {
      if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target.closest && e.target.closest("a[href]"); if (!a) return;
      var k = a.closest(".sc-tabs") && a.getAttribute("data-k");
      if (k) {
        e.preventDefault(); e.stopPropagation();
        if (pageOf(k) !== PAGE) { P.show(k); return; }
        if (k === ownKey()) { W.scrollTo({ top: 0, behavior: "smooth" }); if (k === "house" && location.hash) { ownView(k); P.note(k, true); } return; }
        ownView(k); P.note(k); return;
      }
      if (a.target === "_blank" || a.hasAttribute("download")) return;
      var u; try { u = new URL(a.href, location.href); } catch (x) { return; }
      if (u.origin === location.origin && fileOf(u) === FILE[PAGE] && u.search === location.search) return;   /* a place on this same page */
      e.preventDefault(); go(u);
    }, true);
    /* scripts that set location themselves */
    try {
      if (W.navigation && W.navigation.addEventListener) W.navigation.addEventListener("navigate", function (e) {
        try {
          if (e.hashChange || e.downloadRequest || !e.cancelable || e.navigationType === "reload" || e.navigationType === "traverse" || e.destination.sameDocument) return;
          var u = new URL(e.destination.url);
          if (u.origin === location.origin && fileOf(u) === FILE[PAGE] && u.search === location.search) return;
          e.preventDefault(); go(u);
        } catch (x) { }
      });
    } catch (e) { }
    addEventListener("hashchange", function () { try { P.mirror(); } catch (e) { } });
    addEventListener("scenapse:lights", function (e) { try { W.parent.postMessage({ scenapseLights: !!(e.detail && e.detail.on) }, location.origin); } catch (x) { } });
    var SIDES = ["top", "right", "bottom", "left"];
    var inset = function () { try { var i = P.insets && P.insets(); if (!i) return; for (var s = 0; s < 4; s++) R.style.setProperty("--sai-" + SIDES[s], (+i[SIDES[s]] || 0) + "px"); } catch (e) { } };
    inset();
    W.__scTab = { page: PAGE, sleep: sleep, view: ownView, key: ownKey, inset: inset, back: closeOwn };
    var told = false, tell = function () {
      if (told) return; told = true;
      /* out of sight, the House page opens its Booth once so the Booth's own first-open measuring is already done */
      try { if (PAGE === "house" && ownKey() === "house" && !P.state().on && W.matchMedia("(min-width:641px)").matches) { ownView("booth"); ownView("house"); } } catch (e) { }
      try { P.childReady(); } catch (e) { }
    };
    if (W.ScenapseLoader && W.ScenapseLoader.ready) tell(); else { addEventListener("sc:ready", tell); addEventListener("load", function () { setTimeout(tell, 3000); }); }
    return;
  }

  /* =================== the page that opened first =================== */
  var fr = null, fw = null, on = false, childOK = false, off = bare, commenting = false, vis = null, want = null;
  var INS = null;
  function insets() {
    var o = { top: 0, right: 0, bottom: 0, left: 0 };
    try { var p = D.createElement("div"); p.style.cssText = "position:fixed;top:0;left:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)"; D.body.appendChild(p); var c = getComputedStyle(p); o = { top: parseFloat(c.paddingTop) || 0, right: parseFloat(c.paddingRight) || 0, bottom: parseFloat(c.paddingBottom) || 0, left: parseFloat(c.paddingLeft) || 0 }; p.remove(); } catch (e) { }
    return o;
  }
  /* the safe area changes when the phone turns or a bar hides: measure again and tell the page behind */
  function reinset() { if (!fr) return; INS = insets(); try { if (fw && fw.__scTab && fw.__scTab.inset) fw.__scTab.inset(); } catch (e) { } }
  var insT = 0; addEventListener("resize", function () { clearTimeout(insT); insT = setTimeout(reinset, 200); });
  function can() { return !off && !commenting; }
  function fail() {
    off = true; var was = on, k = vis;
    if (fr) { try { fr.remove(); } catch (e) { } fr = fw = null; }
    if (was) { setOn(false); location.replace(urlOf(k)); }
  }
  function make(k) {
    if (fr || !can() || !D.body) return;
    if (W.name === "sc-tab" && W.parent !== W) { off = true; return; }   /* already the page behind another: never nest */
    if (navigator.connection && navigator.connection.saveData) { off = true; return; }
    INS = insets();
    fr = D.createElement("iframe"); fr.id = "sc-tab"; fr.name = "sc-tab"; fr.title = "Scenapse";
    fr.setAttribute("allow", "microphone; clipboard-write; web-share"); fr.setAttribute("inert", ""); fr.setAttribute("aria-hidden", "true"); fr.tabIndex = -1;
    fr.src = urlOf(k || OTHER);
    fr.addEventListener("load", function () {
      var ok = false;
      try {
        fw = fr.contentWindow; ok = !!fw.__scTab;
        /* the framed page went somewhere else by itself (a browser without the Navigation API): follow it for real */
        if (!ok && fw.location.href !== "about:blank" && fileOf(fw.location) !== FILE[OTHER]) { location.href = fw.location.href; return; }
      } catch (e) { }
      if (!ok) fail();
    });
    D.body.appendChild(fr); fw = fr.contentWindow;
    setTimeout(function () { if (fr && !childOK) fail(); }, 15000);
  }
  var kept = [], inertT = 0;
  function setOn(v) {
    v = !!v; if (on === v) return; on = v;
    /* a window with a classic scrollbar would show two of them: only there does the page behind give its own up */
    if (v) R.classList.toggle("sc-tabbar", W.innerWidth - R.clientWidth > 0);
    R.classList.toggle("sc-tabon", v);
    if (fr) { if (v) { fr.removeAttribute("inert"); fr.removeAttribute("aria-hidden"); } else { fr.setAttribute("inert", ""); fr.setAttribute("aria-hidden", "true"); } }
    try { if (fw && fw.__scTab) fw.__scTab.sleep(!v); } catch (e) { }
    sleep(v);
    try { if (v) fw.focus(); else W.focus(); } catch (e) { }
    /* the page behind is taken out of the tab order once the cut is on screen (it costs a style pass, so not before) */
    clearTimeout(inertT); var i;
    if (v) inertT = setTimeout(function () { if (!on) return; var c = D.body.children; for (i = 0; i < c.length; i++) if (c[i] !== fr && !c[i].hasAttribute("inert") && !/^(SCRIPT|STYLE|LINK|META|TEMPLATE)$/.test(c[i].tagName)) { c[i].setAttribute("inert", ""); kept.push(c[i]); } }, 450);
    else { for (i = 0; i < kept.length; i++) kept[i].removeAttribute("inert"); kept = []; }
  }
  function put(k, replace) { try { if (replace) history.replaceState(history.state, "", urlOf(k)); else history.pushState(null, "", urlOf(k)); } catch (e) { } }
  /* show tab k. o.quiet: the address already says so (Back and Forward) */
  function show(k, o) {
    o = o || {};
    if (pageOf(k) === PAGE) {
      if (stale) { location.replace(urlOf(k)); return; }
      if (!o.quiet) put(k);
      if (PAGE === "house" && W.hbRoute) W.hbRoute();
      setOn(false); vis = k; return;
    }
    if (!can()) { location.href = urlOf(k); return; }
    if (!fr) { make(k); if (!fr) { location.href = urlOf(k); return; } }
    else { try { if (fw.__scTab) fw.__scTab.view(k); else { want = k; if (k === "booth") fw.location.hash = "#booth"; } } catch (e) { location.href = urlOf(k); return; } }
    if (!o.quiet) put(k);
    setOn(true); vis = k;
  }
  W.__scTabs = {
    show: show,
    note: function (k, replace) { vis = k; put(k, replace); },   /* House and Booth changed inside the frame */
    mirror: function () { if (!on || !fw) return; try { history.replaceState(history.state, "", addr(OTHER) + fw.location.hash); } catch (e) { } },
    childReady: function () {
      childOK = true; reinset();
      try { if (want && fw.__scTab) { fw.__scTab.view(want); } } catch (e) { } want = null;
      if (!on) setTimeout(function () { try { if (!on && fw && fw.__scTab) fw.__scTab.sleep(true); } catch (e) { } }, 1200);
    },
    insets: function () { return INS; },
    state: function () { return { page: PAGE, on: on, vis: vis, ok: childOK, off: off, asleep: asleep }; }
  };
  /* Back: close what is open on the tab in view; otherwise go to the Room; on the Room with nothing open, say no
     so the app leaves as any app does */
  W.ScenapseBack = function () {
    try { if (on) { if (fw && fw.__scTab && fw.__scTab.back && fw.__scTab.back()) return true; } else if (closeOwn()) return true; } catch (e) { }
    var k = "room"; try { k = on ? (fw && fw.__scTab ? fw.__scTab.key() : vis) : ownKey(); } catch (e) { }
    if (k === "room") return false;
    try { show("room"); } catch (e) { return false; }
    return true;
  };
  D.addEventListener("click", function (e) {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest(".sc-tabs a[data-k]"); if (!a) return;
    var k = a.getAttribute("data-k");
    if (pageOf(k) === PAGE) { if (PAGE === "room") { e.preventDefault(); e.stopPropagation(); W.scrollTo({ top: 0, behavior: "smooth" }); } return; }
    if (!can()) return;
    e.preventDefault(); e.stopPropagation(); show(k);
  }, true);
  addEventListener("popstate", function () {
    var f = fileOf(location), k = f === FILE.room ? "room" : (BOOTH.test(location.hash) ? "booth" : "house");
    if (pageOf(k) === PAGE) { setOn(false); vis = k; return; }
    if (!fr || !can()) { location.reload(); return; }
    try { if (fw.__scTab) fw.__scTab.view(k); } catch (e) { }
    setOn(true); vis = k;
  });
  /* the viewer's comment mode marks elements of the top page only: while it is on, every tab is the top page */
  addEventListener("message", function (e) {   /* a link pressed inside the tab frame: this page goes there */
    var g = e.data && e.data.__scGo; if (typeof g !== "string" || !fw || e.source !== fw) return;
    try { var u = new URL(g, location.href); if (u.origin === location.origin) location.href = u.href; } catch (x) { }
  });
  addEventListener("message", function (e) {
    if (W.parent === W || e.source !== W.parent) return;
    var m = e.data && e.data.__fc_mode; if (!m || typeof m !== "object") return;
    commenting = m.on === true;
    if (commenting && on) { try { sessionStorage.setItem("sc-tab-y", String(fw.scrollY || 0)); } catch (x) { } location.replace(urlOf(vis)); }
  });
  function ready() {
    vis = ownKey();
    try { var y = sessionStorage.getItem("sc-tab-y"); if (y != null) { sessionStorage.removeItem("sc-tab-y"); W.scrollTo(0, +y || 0); } } catch (e) { }
    (W.requestIdleCallback || function (f) { return setTimeout(f, 500); })(function () { make(); }, { timeout: 2000 });
  }
  if (W.ScenapseLoader && W.ScenapseLoader.ready) ready(); else addEventListener("sc:ready", ready);
})();
