/* Scenapse loading.
   Pages: a skeleton. The cover at the very top of <body> draws the page's own blocks as quiet placeholders
   (the shapes are measured from the real page the last time it was open at this width; a built-in set covers the first visit),
   and the finished page replaces them in one short fade. No spinner on a page.
   Small waits inside a control (Wind up, pairing): one reel turning. ScenapseLoader.html(px, label, cls) gives that markup.
   ScenapseLoader.hold() keeps the skeleton up for something slower, ScenapseLoader.done() lets it go.
   "sc:ready" fires on window once the page is showing. */
(function () {
  var D = document, R = D.documentElement, W = window;

  /* ---- the small busy mark: one reel, three holes, a hub ---- */
  function reel() {
    var d = "", k, a;
    for (k = 0; k < 3; k++) { a = k * Math.PI * 2 / 3 - Math.PI / 2; d += '<circle cx="' + (12 + 5.4 * Math.cos(a)).toFixed(2) + '" cy="' + (12 + 5.4 * Math.sin(a)).toFixed(2) + '" r="2.1"/>'; }
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><g class="scl-h"><circle cx="12" cy="12" r="10.2"/>' + d + '<circle cx="12" cy="12" r="1.1" class="scl-d"/></g></svg>';
  }
  var CSS = ".sc-load{--scl:#FFB08E;display:inline-flex;flex-direction:column;align-items:center;gap:8px;color:var(--scl);vertical-align:middle}" +
    ":root.lights .sc-load,.sc-load.on{--scl:#B01E34}.sc-load.off{--scl:#FFB08E}" +
    ".sc-load svg{display:block;width:var(--scl-w,24px);height:var(--scl-w,24px);overflow:visible;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round}" +
    ".sc-load .scl-h{transform-origin:12px 12px;animation:sclspin 1.1s cubic-bezier(.5,.15,.5,.85) infinite}.sc-load .scl-d{fill:currentColor;stroke:none}" +
    ".sc-load small{font:500 13px/1 'Instrument Sans',system-ui,sans-serif;opacity:.85}" +
    ".sc-load.sm{flex-direction:row;gap:8px}" +
    "@keyframes sclspin{to{transform:rotate(360deg)}}" +
    "@media (prefers-reduced-motion:reduce){.sc-load .scl-h{animation-duration:4s}}" +
    /* skeleton lines for content that is on its way inside a page (an answer, a preview) */
    ".sc-skl{display:grid;gap:12px;align-content:start;width:100%}.sc-skl i{display:block;height:16px;border-radius:8px;background:rgba(243,227,224,.09);animation:scskp 1.3s ease-in-out infinite alternate}" +
    ".sc-skl i.h{height:40px;width:38%;border-radius:10px}.sc-skl i.w8{width:82%}.sc-skl i.w6{width:61%}.sc-skl i.w4{width:44%}.sc-skl i.b{height:auto;aspect-ratio:16/9;border-radius:16px}" +
    ":root.lights .sc-skl i{background:rgba(90,15,26,.09)}@keyframes scskp{from{opacity:.55}to{opacity:1}}" +
    "@media (prefers-reduced-motion:reduce){.sc-skl i{animation:none}}";
  var st = D.createElement("style"); st.id = "sc-load-css"; st.textContent = CSS; (D.head || R).appendChild(st);
  /* px was the width of the old two-reel drawing; the single reel takes a little under half of it, never below 16 */
  function html(px, label, cls) {
    var s = Math.max(16, Math.min(40, Math.round((px || 48) * .55)));
    return '<span class="sc-load' + (cls ? " " + cls : "") + '" role="status" style="--scl-w:' + s + 'px">' + reel() + (label ? "<small>" + label + "</small>" : '<span style="position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)">Loading</span>') + "</span>";
  }
  function lines(kind) {
    return '<span class="sc-skl" role="status" aria-label="Loading">' + (kind === "block" ? '<i class="b"></i>' : '<i class="h"></i><i class="w8"></i><i class="w6"></i>') + "</span>";
  }

  /* ---- what each page's skeleton is made of: [selector, kind]. c = a panel (faint), b = a block, p = a control, t = a line of text, o = a round key ---- */
  var CHROME = [[".sc-bar .sc-mark", "t"], [".sc-bar .sc-tabs", "c"], [".sc-bar .sc-tabs a[aria-current]", "p"], [".sc-bar .sc-more", "o"], [".sc-bar .sc-rdy", "p"], [".sc-bar .sc-me", "o"], [".ap-wire", "p"]];
  var SK = {
    room: [[".nxh h2", "t"], ["#wireup", "b"], [".ap-shelf .kas:not(#wireup)", "b"], [".nextgrid .ksm", "b"], ["#rackh", "t"], ["#rcrq", "p"], ["#rslot button", "p"], ["#racksec .insight", "c"], ["#rack .spine", "b"], ["#rdeck", "c"]],
    house: [["#house h1.sc-h", "t"], [".h-spine", "b"], ["#h-screen", "c"], ["#h-title", "t"], [".h-id .h-sub,.h-id p", "t"], [".h-ctl > *", "p"], ["#h-wind button", "p"], ["#h-insight", "t"]],
    booth: [["#b-ask-t", "t"], ["#b-src", "p"], ["#b-obj", "c"], ["#b-form", "p"], ["#b-qs li", "p"], ["#b-ans", "c"], ["#b-ans .ap-ev,#b-ans .ad-ev", "t"], ["#b-ans .b-evc,#b-ans .b-ev", "b"]],
    cassette: [[".st-top .back", "t"], [".st-top h1.ttl", "t"], ["#crit", "p"], ["#stage", "b"], ["#wire", "p"], ["#card", "c"]]
  };
  var bare = /(^|-)embed$|filmx-sample/.test(location.hash.slice(1));
  var skPage = "";
  function pageKey() { var c = D.querySelector("[data-sk]"); if (c) skPage = c.getAttribute("data-sk") || ""; var p = skPage; if (p === "house" && D.body && D.body.dataset.view === "booth") p = "booth"; return p; }
  function seen(e) {
    for (var n = e; n && n.nodeType === 1; n = n.parentElement) { var cs = getComputedStyle(n); if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) < .05) return false; if (n.hidden) return false; }
    return true;
  }
  /* measure the finished page (only at the top of the page, where a fresh load starts) */
  function capture() {
    var p = pageKey(); if (!p || !SK[p] || bare) return null; if ((W.scrollY || 0) > 2) return null;
    var VW = W.innerWidth, VH = W.innerHeight, out = [], list = CHROME.concat(SK[p]);
    for (var i = 0; i < list.length; i++) {
      var els = D.querySelectorAll(list[i][0]), k = list[i][1];
      for (var j = 0; j < els.length && j < 8; j++) {
        var e = els[j]; if (e.closest(".sc-loadpage,#sc-cover") || !seen(e)) continue;
        var r = e.getBoundingClientRect(), rad = parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0;
        if (k === "t") {   /* text: one bar a line, as wide as the words */
          var cs = getComputedStyle(e), fs = parseFloat(cs.fontSize) || 16, lh = parseFloat(cs.lineHeight) || fs * 1.2;
          try { var rg = D.createRange(); rg.selectNodeContents(e); var q = rg.getBoundingClientRect(); if (q.width > 4 && q.height > 4) r = { left: q.left, top: q.top, width: q.width, height: q.height }; } catch (x) { }
          var n = Math.max(1, Math.min(3, Math.round(r.height / lh))), bh = Math.max(8, Math.round(fs * .62)), step = r.height / n;
          for (var li = 0; li < n; li++) {
            var ty = r.top + li * step + (step - bh) / 2, tw = r.width * (n > 1 && li === n - 1 ? .72 : 1);
            if (tw < 6 || ty >= VH || ty + bh <= 0 || r.left >= VW) continue;
            out.push([Math.round(r.left), Math.round(ty), Math.round(tw), bh, Math.min(8, Math.round(bh / 2)), "t", 0]);
          }
          continue;
        }
        if (r.width < 6 || r.height < 6 || r.top >= VH || r.top + r.height <= 0 || r.left >= VW || r.left + r.width <= 0) continue;
        var fixed = false; for (var n = e; n && n.nodeType === 1; n = n.parentElement) if (getComputedStyle(n).position === "fixed") { fixed = true; break; }
        out.push([Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height), Math.round(Math.min(rad, r.height / 2, 999)), k, fixed && r.top > VH / 2 ? 1 : 0]);
        if (out.length >= 60) break;
      }
    }
    return out.length ? { w: VW, h: VH, b: out } : null;
  }
  function remember() {
    try {
      var s = capture(); if (!s) return; var p = pageKey(), key = "sc-sk:" + p, m = {};
      try { m = JSON.parse(localStorage.getItem(key) || "{}") || {}; } catch (e) { m = {}; }
      m[s.w] = { h: s.h, b: s.b, t: Date.now() };
      var ks = Object.keys(m); if (ks.length > 4) { ks.sort(function (a, b) { return (m[a].t || 0) - (m[b].t || 0); }); delete m[ks[0]]; }
      localStorage.setItem(key, JSON.stringify(m));
    } catch (e) { }
  }

  var page = null, holds = 0, loaded = false, gone = false;
  function let_go() {
    if (!page || holds > 0 || !loaded) return;
    var p = page; page = null;
    requestAnimationFrame(function () {
      remember();
      p.classList.add("out"); setTimeout(function () { p.remove(); }, 220);
      gone = true; api.ready = true; try { W.dispatchEvent(new CustomEvent("sc:ready")); } catch (e) { }
    });
  }
  function cover() {
    if (page || !D.body) return;
    page = D.getElementById("sc-cover");
    if (!page) { gone = true; api.ready = true; return; }
    pageKey(); page.removeAttribute("id"); page.classList.add("sc-loadpage");
    function domdone() { /* the page is built; give late pictures a moment, never the whole wait */ if (D.readyState === "complete") { loaded = true; let_go(); } else { addEventListener("load", function () { loaded = true; let_go(); }); setTimeout(function () { loaded = true; let_go(); }, 900); } }
    if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", domdone); else domdone();
    setTimeout(function () { holds = 0; loaded = true; let_go(); }, 8000);   /* never trap the page behind its skeleton */
  }
  var api = W.ScenapseLoader = { html: html, lines: lines, cover: cover, capture: capture, ready: false, hold: function () { holds++; }, done: function () { holds = Math.max(0, holds - 1); let_go(); } };
  if (D.currentScript && D.currentScript.hasAttribute("data-cover")) cover();
})();

/* Touch phones have no hover: a tap leaves :hover stuck on the control until the next tap (a lifted key, a lit button).
   On hover-less devices the :hover half of every rule is taken out. Tooltips drawn in ::before/::after stay (a tap is how they open). */
(function(){"use strict";
if(!window.matchMedia||!matchMedia("(hover:none)").matches)return;
function parts(s){var o=[],d=0,c="";for(var i=0;i<s.length;i++){var ch=s[i];if(ch==="("||ch==="[")d++;else if(ch===")"||ch==="]")d--;if(ch===","&&d===0){o.push(c);c=""}else c+=ch}o.push(c);return o}
function walk(list){for(var i=list.length-1;i>=0;i--){var r=list[i];
  if(r.cssRules&&r.type!==1){try{walk(r.cssRules)}catch(e){}continue}
  var t=r.selectorText;if(!t||t.indexOf(":hover")<0)continue;
  var keep=parts(t).filter(function(p){return p.indexOf(":hover")<0||/::?(before|after)/.test(p)});
  try{if(!keep.length)r.parentStyleSheet&&(r.parentRule||r.parentStyleSheet).deleteRule(i);else if(keep.length!==parts(t).length)r.selectorText=keep.join(",")}catch(e){}}}
function run(){for(var i=0;i<document.styleSheets.length;i++){var s=document.styleSheets[i];if(s.__nh)continue;try{walk(s.cssRules);s.__nh=1}catch(e){}}}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",run);else run();
addEventListener("load",function(){run();setTimeout(run,1500)});
})();
