/* Page-side measuring for the split House and Booth (APP-25). Every function returns a list of plain sentences,
   one per thing that is wrong; an empty list is a pass. INS = {top,bottom} in CSS px (status bar, gesture bar). */
(function () {
  var D = document, W = function () { return innerWidth; }, H = function () { return innerHeight; };
  function $(s, r) { return (r || D).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || D).querySelectorAll(s)); }
  function R(e) { return e.getBoundingClientRect(); }
  function cs(e) { return getComputedStyle(e); }
  function shown(e) {
    if (!e) return false; var r = R(e); if (r.width < 1 || r.height < 1) return false;
    for (var n = e; n && n.nodeType === 1; n = n.parentElement) { var c = cs(n); if (c.display === "none" || c.visibility === "hidden" || +c.opacity < 0.05) return false; }
    return true;
  }
  function name(e) {
    if (!e) return "(missing)"; var s = e.tagName.toLowerCase() + (e.id ? "#" + e.id : "") + (e.classList[0] ? "." + e.classList[0] : "");
    if (!e.id) { var p = e.closest("[id]"); if (p && p !== e) s = "#" + p.id + " " + s; }
    return s;
  }
  // the box an element can be seen through: the screen, cut by every ancestor that clips
  function clip(e) {
    var b = { l: 0, t: 0, r: W(), b: H() }, sx = false, sy = false;
    if (cs(e).position === "fixed") return { b: b, sx: sx, sy: sy };
    for (var n = e.parentElement; n; n = n.parentElement) {
      var c = cs(n), r = R(n);
      if (c.overflowX !== "visible") { if (/auto|scroll/.test(c.overflowX) && n.scrollWidth > n.clientWidth + 1) sx = true; b.l = Math.max(b.l, r.left); b.r = Math.min(b.r, r.right); }
      if (c.overflowY !== "visible") { if (/auto|scroll/.test(c.overflowY) && n.scrollHeight > n.clientHeight + 1) sy = true; b.t = Math.max(b.t, r.top); b.b = Math.min(b.b, r.bottom); }
      if (c.position === "fixed") break;
    }
    return { b: b, sx: sx, sy: sy };
  }
  function px(n) { return Math.round(n * 10) / 10; }
  // is the element wholly visible? "" = yes, otherwise what cuts it
  function whole(e, tol) {
    tol = tol == null ? 1.5 : tol;
    if (!e) return "missing";
    if (!shown(e)) return "not shown";
    var r = R(e), c = clip(e).b, o = [];
    if (r.left < c.l - tol) o.push("cut " + px(c.l - r.left) + " px on the left");
    if (r.right > c.r + tol) o.push("cut " + px(r.right - c.r) + " px on the right");
    if (r.top < c.t - tol) o.push("cut " + px(c.t - r.top) + " px at the top");
    if (r.bottom > c.b + tol) o.push("cut " + px(r.bottom - c.b) + " px at the bottom");
    return o.join(", ");
  }
  function textRects(e) {
    var out = [], w = D.createTreeWalker(e, NodeFilter.SHOW_TEXT), n;
    while ((n = w.nextNode())) { if (!n.nodeValue.trim()) continue; var g = D.createRange(); g.selectNodeContents(n); [].forEach.call(g.getClientRects(), function (r) { if (r.width > 0.5 && r.height > 0.5) out.push(r); }); }
    return out;
  }
  function hit(a, b, tol) { tol = tol || 0; return a.left < b.right - tol && b.left < a.right - tol && a.top < b.bottom - tol && b.top < a.bottom - tol; }
  function overlaps(a, b, tol) { if (!shown(a) || !shown(b)) return false; var rb = R(b), ra = R(a), cut = cs(a).overflowX !== "visible";
    return textRects(a).some(function (r) { if (cut) r = { left: Math.max(r.left, ra.left), right: Math.min(r.right, ra.right), top: r.top, bottom: r.bottom }; return r.right - r.left > 1 && hit(r, rb, tol == null ? 1 : tol); }); }
  function need(out, label, e, tol) { var w = whole(e, tol); if (w) out.push(label + " (" + name(e) + "): " + w); }

  // every piece of text on the screen: nothing cut by an edge, nothing buried where no scroll can reach it
  function scan(root, skip) {
    var out = [], seen = {};
    $$("*", root).forEach(function (e) {
      if (skip && e.closest(skip)) return;
      var own = [].some.call(e.childNodes, function (n) { return n.nodeType === 3 && n.nodeValue.trim(); });
      if (!own || !shown(e) || e.closest("svg") || e.clientWidth <= 2) return;
      var clamped = false; for (var a = e.parentElement; a && a !== root; a = a.parentElement) { var ac = cs(a).webkitLineClamp; if (ac && ac !== "none") { clamped = true; break; } }
      if (clamped) return;   // a line clamp above it hides the rest of the sentence on purpose   // drawings and screen-reader-only labels are not text on the screen
      var c = cs(e), k = clip(e), box = R(e), why = "", tolY = Math.max(2, 0.22 * parseFloat(c.fontSize));
      // the element's own cut: text longer than its box with no ellipsis and no line clamp
      if (c.overflowX !== "visible" && e.scrollWidth > e.clientWidth + 1 && c.textOverflow !== "ellipsis" && !/auto|scroll/.test(c.overflowX)) why = "its text is cut sideways with no ellipsis (" + e.scrollWidth + " in " + e.clientWidth + ")";
      var clamp = c.webkitLineClamp && c.webkitLineClamp !== "none";
      if (!why && c.overflowY !== "visible" && !clamp && !/auto|scroll/.test(c.overflowY) && e.scrollHeight > e.clientHeight + 3) why = "its text is cut at the bottom (" + e.scrollHeight + " in " + e.clientHeight + ")";
      if (!why) {
        // a box that clips its own text (a line clamp, an ellipsis) hides the rest on purpose: only what shows counts
        var own2 = c.overflowX !== "visible" || c.overflowY !== "visible";
        var rects = textRects(e).map(function (r) { return own2 ? { left: Math.max(r.left, box.left), right: Math.min(r.right, box.right), top: Math.max(r.top, box.top), bottom: Math.min(r.bottom, box.bottom) } : r; })
          .filter(function (r) { return r.right - r.left > 1 && r.bottom - r.top > 0.4 * parseFloat(c.fontSize); });
        for (var i = 0; i < rects.length && !why; i++) {
          var r = rects[i], b = k.b;
          var outX = r.right <= b.l + 1 || r.left >= b.r - 1, outY = r.bottom <= b.t + 1 || r.top >= b.b - 1;
          if (outX || outY) { if ((outX && !k.sx) || (outY && !k.sy && !outX)) why = "buried: it sits off the " + (outY ? (r.top >= b.b - 1 ? "bottom" : "top") : (r.left >= b.r - 1 ? "right" : "left")) + " where nothing scrolls to it"; continue; }
          if (!k.sx && (r.left < b.l - 1.5 || r.right > b.r + 1.5)) why = "cut sideways by " + px(Math.max(b.l - r.left, r.right - b.r)) + " px";
          else if (!k.sy && (r.top < b.t - tolY || r.bottom > b.b + tolY)) why = "cut " + (r.top < b.t - tolY ? "at the top" : "at the bottom") + " by " + px(Math.max(b.t - r.top, r.bottom - b.b)) + " px";
        }
      }
      if (why) { var id = name(e) + ": " + why; if (!seen[id]) { seen[id] = 1; out.push('"' + (e.textContent || "").trim().replace(/\s+/g, " ").slice(0, 28) + '" ' + id); } }
    });
    return out;
  }
  function page(out, view, INS) {
    var de = D.documentElement;
    if (de.scrollHeight > H() + 1 || (D.body && D.body.scrollHeight > H() + 1 && cs(D.body).overflowY !== "hidden")) out.push("the page itself can scroll down (" + de.scrollHeight + " in " + H() + ")");
    if (de.scrollWidth > W() + 1) out.push("the page is wider than the screen (" + de.scrollWidth + " in " + W() + ")");
    var r = R(view), bar = $(".sc-tabs");
    if (Math.abs(r.left) > 0.5 || Math.abs(r.right - W()) > 0.5 || Math.abs(r.top) > 0.5) out.push("the screen does not fill the phone: " + [px(r.left), px(r.top), px(r.right)].join(","));
    if (!shown(bar)) out.push("the tab bar is not shown");
    else { var br = R(bar); if (br.top < r.bottom - 1.5) out.push("the tab bar covers the bottom of the screen by " + px(r.bottom - br.top) + " px"); if (br.bottom > H() - INS.bottom + 1.5) out.push("the tab bar sits " + px(br.bottom - (H() - INS.bottom)) + " px into the gesture bar"); if (br.top - r.bottom > 30) out.push("empty band of " + px(br.top - r.bottom) + " px above the tab bar"); }
  }
  function fs(e) { return e ? parseFloat(cs(e).fontSize) : 0; }

  var M = window.__m = { scan: scan, whole: whole, name: name };

  M.house = function (INS) {
    var out = [], hs = $("#house"); if (!hs || hs.hidden) return ["the House is not on screen"];
    page(out, hs, INS);
    var t1 = $("#splices .sc-wrap>h1.sc-h"), t2 = $("#h-wv-t");
    need(out, "Splices title", t1); need(out, "World's View title", t2);
    if (t1 && R(t1).top < INS.top - 0.5) out.push("the Splices title starts under the status bar (" + px(R(t1).top) + " < " + INS.top + ")");
    if (t1 && textRects(t1).some(function (r) { return r.top < INS.top; })) out.push("the Splices title text is under the status bar");
    if (Math.abs(fs(t1) - fs(t2)) > 0.1) out.push("the two titles differ in size: " + fs(t1) + " and " + fs(t2));
    if (Math.abs(fs(t1) - 26 * (M.Z || 1)) > 0.1) out.push("the titles are " + fs(t1) + " px, not 26");
    var rack = $("#h-rack"), sp = $$("#h-rack .h-spine").filter(shown);
    need(out, "Splice strip", rack); if (!sp.length) out.push("no Splice in the strip"); else if (!sp.some(function (x) { return !whole(x); })) out.push("no Splice in the strip is wholly on screen");
    var scr = $("#h-screen"), cnt = $("#h-count"), ti = cnt && shown(cnt) ? cnt : $("#h-title"), cast = $("#h-cast"), reel = $("#h-reelm svg") || $("#h-screen .h-reel svg"), ins = $("#h-insight");
    /* a small phone (apx-h5): the Splice is its tabs and its viewers, nothing else */
    var small = document.documentElement.classList.contains("apx-h5");
    need(out, "Splice card", scr); if (!small) { need(out, "headline in the card", ti);
      if (cnt && !cnt.hidden && shown($("#h-title"))) out.push("the film name shows twice: in the tab and in the card");
      if (cnt && !cnt.hidden && !/^\d+Syncs?(\d+Asyncs?)?$|^\d+Asyncs?$|^(Being built|Recording|No scene map)$/.test(cnt.textContent)) out.push("the count reads " + cnt.textContent);
      if (shown($("#h-meta .h-md"))) out.push("the date shows twice: in the tab and in the card");
      /* the place sits under the viewers, and the pair is centred on the headline */
      var pl = $("#h-meta"); if (shown(pl) && shown(cast)) { var rc = R(cast), rp = R(pl), rt = R(ti);
        if (rp.top < rc.bottom - 1) out.push("the place is not under the viewers");
        if (Math.abs((rc.left + rc.right) / 2 - (rp.left + rp.right) / 2) > 2) out.push("the place is not centred under the viewers");
        if (Math.abs((rc.top + rp.bottom) / 2 - (rt.top + rt.bottom) / 2) > 3) out.push("the viewers and the place are not centred on the headline: " + px((rc.top + rp.bottom) / 2 - (rt.top + rt.bottom) / 2) + " px off");
        if (overlaps(ti, pl)) out.push("the place covers the headline"); }
      if (cnt && shown(cnt) && shown(cast)) { var last = cnt.lastElementChild, lr = last && R(last);
        if (lr && lr.right > R(cast).left - 4) out.push("the count runs into the viewers by " + px(lr.right - R(cast).left + 4) + " px");
        if (cnt.scrollWidth > cnt.clientWidth + 1) out.push("the count is wider than its side by " + px(cnt.scrollWidth - cnt.clientWidth) + " px"); } }
    if (shown(cast)) { need(out, "cast in the card", cast); if (ti && shown(ti) && overlaps(ti, cast)) out.push("the cast circles cover the film title"); }
    if (small) { if (!shown(cast)) out.push("small phone: the viewers are not shown");
      [ti, $("#h-title"), reel, ins, $("#h-meta")].forEach(function (e) { if (shown(e)) out.push("small phone: " + name(e) + " still shows in the Splice"); }); }
    else if (!shown(reel)) out.push("the Splice reel is not shown");
    else { need(out, "Splice reel", reel, 1); var rr = R(reel); if (rr.height < 40) out.push("the Splice reel is only " + px(rr.height) + " px tall");
      if (ins && shown(ins) && hit(rr, R(ins), 1)) out.push("the reel and the line under it overlap");
      if (ti && textRects(ti).some(function (r) { return hit(r, rr, 1); })) out.push("the reel overlaps the film title"); }
    if (shown(ins)) need(out, "line under the reel", ins);
    if (scr) { var sr = R(scr); [ti, cast, reel, ins].forEach(function (e) { if (shown(e)) { var r = R(e); if (r.left < sr.left - 1 || r.right > sr.right + 1 || r.top < sr.top - 1 || r.bottom > sr.bottom + 1) out.push(name(e) + " pokes out of the Splice card"); } }); }
    /* the couch belongs to the window; the small view has no room to pay for it */
    if (shown($("#splices .h-couch"))) out.push("the couch shows in the small view");
    var cards = $$("#h-wvl .h-wv-it").filter(function (e) { return R(e).width > 1; });
    if (!cards.length) out.push("no film in World's View");
    else { need(out, "first World film", cards[0]);
      ["hd", "rm", "ln", "ps"].forEach(function (k) { var e = $(".h-wv-" + k, cards[0]); if (e && shown(e)) { var a = R(e), b = R(cards[0]); if (a.left < b.left - 1 || a.right > b.right + 1 || a.top < b.top - 1 || a.bottom > b.bottom + 1) out.push("World film: ." + "h-wv-" + k + " pokes out of its card by " + px(Math.max(b.left - a.left, a.right - b.right, b.top - a.top, a.bottom - b.bottom)) + " px"); } });
      if (cards.length > 1 && R(cards[1]).left >= W() - 8) out.push("the next World film does not peek in, so the shelf does not look swipeable");
      var wb = R(cards[0]).bottom, hb = R(hs).bottom; if (hb - wb < 6) out.push("the World film touches the tab bar (" + px(hb - wb) + " px gap)"); }
    return out.concat(scan(hs));
  };

  /* A viewer with Splices of their own: shared/live.js lists them (#lv-spl) and shared/live-own.js takes the sample
     card away (html.lo-hasspl). There is no server in a test, so own(n) puts the same markup in by hand, and
     ownCheck measures it: the list scrolls inside its part and every row can be reached whole. ownOff undoes it. */
  M.own = function (n) {
    var films = ["Whiplash", "The Conjuring", "Sinners", "Mad Max: Fury Road", "Knives Out", "Past Lives"], st = D.createElement("style"); st.id = "t-own-css";
    st.textContent = "html.lo-hasspl #splices #h-deck,html.lo-hasspl #splices h1 .sc-tag{display:none!important}" +
      "#lv-spl{display:grid;gap:8px;margin:0 0 16px;padding:0;list-style:none}#lv-spl li{display:flex;align-items:center;gap:14px;min-height:64px;padding:8px;border-radius:16px;background:var(--lo-raise,#260B0C);color:#F3E3E0}" +
      "#lv-spl .lv-t{display:grid;gap:4px;min-width:0;flex:1}#lv-spl b{font:600 17px/1.2 var(--display);overflow-wrap:anywhere}#lv-spl small{font:400 13px/1.35 var(--body)}#lv-spl .lv-p{flex:none;width:36px;height:54px;border-radius:5px;background:#5A0F1A}";
    D.head.appendChild(st);
    var ul = D.createElement("ul"); ul.id = "lv-spl";
    ul.innerHTML = films.slice(0, n).map(function (f, i) { return '<li><span class="lv-p"></span><span class="lv-t"><b>' + f + "</b><small>With M and R · Dec " + (20 - i) + '</small></span><a class="sc-btn sm" href="cassette.html#lw' + i + '-introspect">SpliceCast</a></li>'; }).join("");
    $("#splices .sc-h").after(ul); D.documentElement.classList.add("lo-hasspl");
  };
  M.ownOff = function () { var u = $("#lv-spl"), c = $("#t-own-css"); if (u) u.remove(); if (c) c.remove(); D.documentElement.classList.remove("lo-hasspl"); };
  M.ownCheck = function (INS) {
    var out = [], hs = $("#house"), ul = $("#lv-spl"), t1 = $("#splices .sc-wrap>h1.sc-h"), t2 = $("#h-wv-t");
    if (!D.documentElement.classList.contains("apx")) return ["the split screens turned off for a viewer with their own Splices"];
    if (!ul) return ["no list of the viewer's own Splices"];
    page(out, hs, INS); need(out, "Splices title", t1); need(out, "World's View title", t2);
    if (shown($("#h-screen"))) out.push("the sample card still shows beside the viewer's own Splices");
    var rows = $$("#lv-spl>li"), lr = R(ul), over = ul.scrollHeight > ul.clientHeight + 1;
    if (lr.height < 70) out.push("the list of Splices is only " + px(lr.height) + " px tall");
    if (lr.bottom > R(t2).top + 1) out.push("the list of Splices runs into World's View");
    if (over && !/auto|scroll/.test(cs(ul).overflowY)) out.push("the list of Splices is cut and cannot be scrolled");
    ul.scrollTop = 0; var f = R(rows[0]); if (f.top < lr.top - 1 || f.bottom > lr.bottom + 1) out.push("the first Splice is not whole");
    rows.forEach(function (li, i) { li.scrollIntoView({ block: "nearest" }); var r = R(li), l2 = R(ul);
      if (r.top < l2.top - 1.5 || r.bottom > l2.bottom + 1.5) out.push("Splice " + (i + 1) + " cannot be brought whole into view");
      if (r.left < -0.5 || r.right > W() + 0.5) out.push("Splice " + (i + 1) + " runs off the side");
      var a = li.querySelector("a"), ar = R(a); if (ar.right > r.right + 0.5 || ar.width < 44 || ar.height < 40) out.push("Splice " + (i + 1) + ": the SpliceCast button is cut or too small"); });
    ul.scrollTop = 0;
    var cards = $$("#h-wvl .h-wv-it").filter(function (e) { return R(e).width > 1; }); if (!cards.length) out.push("no film in World's View"); else need(out, "first World film", cards[0]);
    return out;
  };

  /* ---- a viewer's own Splices in the card (house.html, ScenapseHouse.real). There is no server in a test, so the
     records and the agents' lines are handed in the shape shared/live.js and shared/live-lines.js give them.
     Four Splices: lines ready, one Sync and a person who left, being built (this viewer hosts), no scene map.
     real(first) puts that one first; realCheck measures what a real Splice must show; realOff brings the samples back. ---- */
  var REAL = null;
  M.real = function (first) {
    var mk = function (id, t, p, c1, ac, min, wth, date, sid, host) { return { id: "lw" + id, t: t, p: p, c1: c1, ac: ac, min: min, date: date, place: "Netflix", with: wth, me: "S", kind: "splice", said: [], seen: [[0, 1]], live: { watch: id, splice: sid, open: false, host: !!host } }; };
    var recs = [mk(101, "Whiplash", "img/p-whiplash.jpg", "#1D1916", "#C2A05A", 107, ["M", "R"], "Sat 20 Dec", 9, 1), mk(102, "La La Land", "img/p-lalaland.jpg", "#20264A", "#D8B65C", 128, ["K"], "Fri 12 Dec", 10, 0),
      mk(103, "Past Lives", "", "#5A0F1A", "#FFB08E", 106, ["M", "R", "A", "K"], "Sun 7 Dec", 11, 1), mk(104, "Sing Street", "img/p-sing.jpg", "#5E5226", "#DCCB8A", 106, ["T"], "Mon 1 Dec", 12, 0)];
    var ST = { 9: { status: "ready", lines: { headline: { line: "The last solo had all three of you up at once." }, syncs: [{ at: "0:21:40", line: "The first slap: you and M, together." }, { at: "0:58:05", line: "The car crash: all three of you." }, { at: "1:38:20", line: "The last solo: all three of you." }], asyncs: [{ at: "0:44:10", line: "The dinner table caught R and passed you by." }, { at: "1:12:30", line: "The walk out caught you and passed M by." }] }, left: null },
      10: { status: "ready", lines: { headline: { line: "The planetarium caught you both." }, syncs: [{ at: "0:52:00", line: "The planetarium: you and K, together." }], asyncs: [] }, left: [{ name: "T", dropped: 1 }] },
      11: { status: "building", lines: null, left: null }, 12: { status: "no_scenes", lines: null, left: null } };
    recs.forEach(function (r) { var mv = [], pu = [], s = r.live.watch * 7919, rnd = function () { return (s = (s * 16807) % 2147483647) / 2147483647; }, m;
      for (m = 0; m <= r.min; m++) { mv.push(Math.max(0, Math.sin(m / 9 + r.live.watch) * .4 + rnd() * .5 - .15)); pu.push(rnd() * .6); }
      window.ReelMini.register(r.id, { min: r.min, arcs: [Math.round(r.min * .27), Math.round(r.min * .72)], beats: [], f: [], seen: r.seen, quotes: [], body: { mv: mv, pu: pu } }); });
    if (first) { var i = recs.map(function (r) { return r.id; }).indexOf(first); recs.unshift(recs.splice(i, 1)[0]); }
    if (!REAL) REAL = { ll: window.ScenapseLiveLines, a: window.__youA };
    window.__youA = "S"; window.ScenapseLiveLines = { state: function (sid) { return ST[sid] || null; }, house: function () {}, release: function () { return Promise.resolve(); } };
    window.ScenapseHouse.real(recs); D.documentElement.classList.add("lo-hasspl");
    /* each cassette's colours are read from its poster, as shared/live.js asks (shared/palette.js): wait for them, a second at most */
    return new Promise(function (ok) { var n = 0, t = setTimeout(ok, 1500), on = function () { if (++n >= 3) { clearTimeout(t); setTimeout(ok, 120); } };
      window.addEventListener("scenapse-palette", on); try { window.ScenapsePalette.learn(recs); } catch (e) { clearTimeout(t); ok(); } });
  };
  M.realOff = function () { if (!REAL) return; window.ScenapseHouse.real([]); window.ScenapseLiveLines = REAL.ll; window.__youA = REAL.a; REAL = null; D.documentElement.classList.remove("lo-hasspl"); };
  /* what: "ready" | "building" | "nomap"; win: the Splice window is open */
  M.realCheck = function (what, win) {
    var out = [], de = D.documentElement, tabs = $$("#h-rack .h-spine"), deck = $("#h-deck"), cnt = $("#h-count"), small = de.classList.contains("apx-h5");
    if (!de.classList.contains("apx")) return ["the split screens turned off for a viewer with their own Splices"];
    if (!de.classList.contains("lv-real")) return ["the deck did not take the viewer's own Splices"];
    if ($("#lv-spl")) out.push("the plain list of Splices is back");
    if (!shown($("#h-screen"))) out.push("no Splice card for the viewer's own Splice");
    if (tabs.length !== 4 || tabs.some(function (t) { return !/^lw\d+$/.test(t.getAttribute("data-id")); })) out.push("the tabs are not the viewer's four Splices: " + tabs.map(function (t) { return t.getAttribute("data-id"); }).join(","));
    tabs.forEach(function (t) { var id = t.getAttribute("data-id"), im = t.querySelector(".hp img"), b = t.querySelector(".hp b");
      if (id === "lw103" ? !(b && b.textContent === "P") : !(im && im.naturalWidth > 0)) out.push("the tab of " + id + " has no poster" + (id === "lw103" ? " letter" : "")); });
    /* the film's own colour: the open tab and the card are one object, and no two films share a ground */
    if (!deck.classList.contains("h-film") || !deck.style.getPropertyValue("--a-surface")) out.push("the card did not take the film's colour");
    var PAL = window.ScenapsePalette, plain = PAL && PAL.of("no-such-film").join();
    tabs.forEach(function (t) { var id = t.getAttribute("data-id"); if (PAL && PAL.of(id).join() === plain) out.push(id + " wears the house colours, not its film's"); });
    var own = tabs[0] && cs(tabs[0]).backgroundColor, card = cs($("#h-screen")).backgroundColor;
    if (own && card && own !== card) out.push("the open tab (" + own + ") and its card (" + card + ") are not one colour");
    if (shown($("#h-screen .sc-seg"))) out.push("the Us and World switch shows for a real Splice");
    if (shown($("#h-wind"))) out.push("Wind up shows for a real Splice");
    if (shown($("#splices h1 .sc-tag"))) out.push("the Sample mark shows over the viewer's own Splices");
    var want = { ready: "3Syncs2Asyncs", building: "Being built", nomap: "No scene map" }[what], id = { ready: "lw101", building: "lw103", nomap: "lw104" }[what];
    if (cnt.textContent !== want) out.push("the card's headline reads " + cnt.textContent + ", not " + want);
    if (!win && !small && !shown(cnt)) out.push("the headline does not show in the small view");
    if (!small || win) { if (!shown($("#h-reelm svg"))) out.push("the viewer's Reel is not drawn"); }
    var ins = $("#h-insight"), line = { ready: "The last solo had all three of you up at once.", building: "Your Splice is being built. Everyone gets it together.", nomap: "No scene map for this film yet." }[what];
    if (ins.textContent !== line) out.push("the line under the Reel reads: " + ins.textContent);
    if ($("#h-cast").children.length !== { ready: 3, building: 5, nomap: 2 }[what]) out.push("the viewers are " + $("#h-cast").textContent);
    if (win) { var sc = $("#h-sc"), rows = $$("#h-chips .sc-chip"), rel = $("#h-chips .h-lvrel");
      if (!shown(sc) || sc.getAttribute("href") !== "cassette.html#" + id + "-introspect") out.push("SpliceCast does not open this Splice: " + sc.getAttribute("href"));
      if (shown($("#h-title")) && $("#h-title").textContent !== { ready: "Whiplash", building: "Past Lives", nomap: "Sing Street" }[what]) out.push("the window title is " + $("#h-title").textContent);
      if (rows.length !== (what === "ready" ? 5 : 0)) out.push(rows.length + " Sync and Async rows");
      rows.forEach(function (r) { if (!shown(r.querySelector(".n")) || !(r.querySelector(".n").textContent || "").trim()) out.push("a row does not show its line"); if (!/^\d+:\d\d$/.test(r.querySelector(".t").textContent)) out.push("a row's time reads " + r.querySelector(".t").textContent); });
      if ((what === "building") !== !!(rel && shown(rel))) out.push(what === "building" ? "the host has no Release now" : "Release now shows on a Splice that is not being built"); }
    return out;
  };
  M.win = function (kind, INS) {
    var out = [], de = D.documentElement, map = { splice: ["apx-w-splice", "#splices", "#splices .sc-wrap>h1.sc-h"], world: ["apx-w-world", "#worlds-view", "#h-wv-t"], ask: ["apx-w-ask", "#b-stage", "#b-ask-t"] }[kind];
    if (!de.classList.contains(map[0])) return ["the " + kind + " window did not open"];
    var host = $(map[1]), ti = $(map[2]), bk = $(map[1] + " .apx-back"), r = R(host);
    if (r.left > 0.5 || r.top > 0.5 || r.right < W() - 0.5 || r.bottom < H() - 0.5) out.push("the window does not cover the screen: " + [px(r.left), px(r.top), px(r.right), px(r.bottom)].join(","));
    if (shown($(".sc-tabs"))) out.push("the tab bar shows through the window");
    if (!shown(bk)) out.push("no back arrow");
    else { var b = R(bk); if (b.top < INS.top) out.push("the back arrow is under the status bar (" + px(b.top) + " < " + INS.top + ")"); if (b.width < 40 || b.height < 40) out.push("the back arrow is smaller than a finger: " + px(b.width) + " by " + px(b.height));
      var at = D.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); if (!at || !(at === bk || bk.contains(at))) out.push("something covers the back arrow: " + name(at));
      if (ti && textRects(ti).some(function (x) { return hit(x, b, 0.5); })) out.push("the title runs under the back arrow");
      if (ti && shown(ti)) { var tr = textRects(ti)[0]; if (tr && Math.abs((tr.top + tr.bottom) / 2 - (b.top + b.height / 2)) > 8) out.push("the title is not level with the back arrow (" + px((tr.top + tr.bottom) / 2 - (b.top + b.height / 2)) + " px off)"); } }
    if (ti) { need(out, "window title", ti); if (textRects(ti).some(function (x) { return x.top < INS.top; })) out.push("the window title is under the status bar"); if (Math.abs(fs(ti) - 26 * (M.Z || 1)) > 0.1) out.push("the window title is " + fs(ti) + " px, not 26"); }
    if (host.scrollWidth > host.clientWidth + 1) out.push("the window is wider than the screen (" + host.scrollWidth + " in " + host.clientWidth + ")");
    out = out.concat(scan(host));
    if (kind === "splice") {   /* the couch closes the window: scroll to it, look, scroll back */
      var co = $("#splices .h-couch"), was = host.scrollTop;
      if (!shown(co)) out.push("no couch at the end of the Splice window");
      else { host.scrollTop = host.scrollHeight; var c2 = R(co), card = $("#h-screen");
        if (c2.left < -0.5 || c2.right > W() + 0.5) out.push("window: the couch runs off the side");
        if (c2.bottom > H() + 1) out.push("window: the couch is cut at the bottom by " + px(c2.bottom - H()) + " px");
        if (card && (c2.top > R(card).bottom - 4 || c2.bottom < R(card).bottom + 10)) out.push("window: the heads do not sit over the card's lower edge");
        $$("#h-screen *").forEach(function (e) { if (e.children.length || !shown(e) || !(e.textContent || "").trim()) return; if (textRects(e).some(function (r) { return hit(r, c2, 0); })) out.push("window: the couch covers " + name(e)); });
        host.scrollTop = was; } }
    return out;
  };

  M.booth = function (INS, tab) {
    var out = [], bo = $("#booth"); if (!bo || bo.hidden) return ["the Booth is not on screen"];
    page(out, bo, INS);
    var ti = $("#b-ask-t"), form = $("#b-form"), fld = $("#b-fld");
    need(out, "CritAIque title", ti); if (ti && textRects(ti).some(function (r) { return r.top < INS.top; })) out.push("the CritAIque title is under the status bar");
    if (Math.abs(fs(ti) - 26 * (M.Z || 1)) > 0.1) out.push("the CritAIque title is " + fs(ti) + " px, not 26");
    need(out, "ask box", form); need(out, "ask field", fld);
    if (form) { var f = R(form); if (f.left < 11.5 || f.right > W() - 11.5) out.push("the ask box is closer than 12 px to an edge: " + px(f.left) + " and " + px(W() - f.right));
      $$("#b-mic,#b-go,#b-att", form).filter(shown).forEach(function (e) { var r = R(e); if (r.left < f.left - 1 || r.right > f.right + 1 || r.top < f.top - 1 || r.bottom > f.bottom + 1) out.push(name(e) + " pokes out of the ask box"); if (r.width < 36 || r.height < 36) out.push(name(e) + " is smaller than a finger: " + px(r.width) + " by " + px(r.height)); }); }
    if (shown($("#b-src"))) out.push("the Rack / Splices / World switch is showing");
    if (shown($("#b-qs"))) out.push("the suggestion chips are on the page");
    var sv = $("#ap-saved"), cards = $$("#ap-saved .ap-crit").filter(function (e) { return R(e).width > 1; });
    if (sv && shown(sv)) { need(out, "Saved heading", $("h2", sv));
      if (cards.length >= 2) { var a = R(cards[0]), b = R(cards[1]); need(out, "first saved card", cards[0]); need(out, "second saved card", cards[1]);
        if (Math.abs(a.width - b.width) > 1) out.push("the two saved cards differ in width: " + px(a.width) + " and " + px(b.width));
        if (Math.abs(a.height - b.height) > 1) out.push("the two saved cards differ in height: " + px(a.height) + " and " + px(b.height));
        if (Math.abs(a.left - (W() - b.right)) > 1.5) out.push("the saved pair is off centre: " + px(a.left) + " left, " + px(W() - b.right) + " right");
        if (cs(cards[0]).backgroundColor !== cs(cards[1]).backgroundColor) out.push("the saved cards differ in colour"); }
      else if (cards.length === 1) need(out, "saved card", cards[0]);
      cards.slice(0, 2).forEach(function (c, i) { $$("blockquote,p,.ap-rm,.ap-cf", c).filter(shown).forEach(function (e) { var r = R(e), k = R(c); if (r.bottom > k.bottom + 1 || r.right > k.right + 1 || r.left < k.left - 1) out.push("saved card " + (i + 1) + ": " + name(e) + " pokes out of the card"); }); });
      if (form && hit(R(form), R(sv), 1)) out.push("the ask box and Saved overlap"); }
    var two = $(".apx-two"), th = $(".apx-th"), tabs = $$(".apx-tabs>button"), cnt = $(".apx-cnt");
    need(out, "Mixtapes / Before you watch switch row", th);
    tabs.forEach(function (t, i) { need(out, "switch part " + (i + 1), t); var sp = $(".sc-h", t); if (sp && sp.scrollWidth > t.clientWidth + 1) out.push("switch part " + (i + 1) + " text does not fit"); });
    // the words sit in the middle of their pill, across and up and down (a phone showed them high and to the right)
    tabs.forEach(function (t, i) { var sp = $(".sc-h", t), b = R(t); if (!sp) return; var u = { l: 1e9, t: 1e9, r: -1e9, b: -1e9 };
      textRects(sp).concat($$("svg", sp).filter(shown).map(R)).forEach(function (r) { if (r.width < 0.5) return; u.l = Math.min(u.l, r.left); u.t = Math.min(u.t, r.top); u.r = Math.max(u.r, r.right); u.b = Math.max(u.b, r.bottom); });
      if (u.r < u.l) return; var dx = (u.l + u.r) / 2 - (b.left + b.right) / 2, dy = (u.t + u.b) / 2 - (b.top + b.bottom) / 2;
      if (Math.abs(dx) > 1.5) out.push("switch part " + (i + 1) + ": the words sit " + px(Math.abs(dx)) + " px " + (dx > 0 ? "right" : "left") + " of the middle of the pill");
      if (Math.abs(dy) > 1.5) out.push("switch part " + (i + 1) + ": the words sit " + px(Math.abs(dy)) + " px " + (dy > 0 ? "below" : "above") + " the middle of the pill"); });
    // the count is of tapes: the New tape slot is not one
    if (!tab && cnt && shown(cnt)) { var real = $$("#b-shelf>li").filter(function (li) { return !$(".b-blank", li); }).length, said = parseInt(cnt.textContent, 10);
      if (said !== real) out.push("the count says " + cnt.textContent.trim() + " for " + real + " tapes"); }
    // the card around the ask is gone on phones, so nothing of it may paint: its light showed as a square behind the bar's round corner
    { var ob = $("#b-obj"), bf = ob && getComputedStyle(ob, "::before"); if (bf && bf.content !== "none" && bf.display !== "none" && (bf.backgroundImage !== "none" || bf.backgroundColor !== "rgba(0, 0, 0, 0)")) out.push("the ask card paints a light behind the ask box (a square shows at its round corner)"); }
    if (tabs.length === 2 && cnt && shown(cnt) && hit(R(cnt), R($(".apx-tabs")), 0.5)) out.push("the count runs into the switch");
    // a shown sample carries its "Sample" key where the count stands (APP-38); a viewer's own tapes keep the count
    var smp = $(".apx-th .cp-hide");
    if (smp && shown(smp)) { if (hit(R(smp), R($(".apx-tabs")), 0.5)) out.push("the Sample key runs into the switch"); }
    else if (cnt && !D.documentElement.classList.contains("apx-t2")) need(out, "count", cnt);
    var lit = tabs.filter(function (t) { return t.getAttribute("aria-pressed") === "true"; })[0];
    if (!lit) out.push("no switch part is lit"); else if (cs(lit).backgroundColor !== "rgb(122, 20, 34)") out.push("the lit switch part is " + cs(lit).backgroundColor + ", not velvet");
    if (sv && shown(sv) && th && R(th).top < R(sv).bottom - 1) out.push("the switch row overlaps Saved by " + px(R(sv).bottom - R(th).top) + " px");
    var list = tab ? "#b-prog" : "#b-shelf", items = $$(list + ">li").filter(function (e) { return R(e).width > 1; }), want = tab ? 3 : 2, sh = $(list);
    if (!shown(sh)) out.push((tab ? "the posters" : "the cassettes") + " are not shown");
    else { if (items.length < want) out.push("only " + items.length + (tab ? " posters" : " cassettes"));
      var tr = R(two), thb = th ? R(th).bottom : tr.top;
      items.slice(0, want).forEach(function (li, i) {
        var u = { l: 1e9, t: 1e9, r: -1e9, b: -1e9 };
        [li].concat($$("*", li)).filter(shown).forEach(function (e) { var r = R(e); u.l = Math.min(u.l, r.left); u.t = Math.min(u.t, r.top); u.r = Math.max(u.r, r.right); u.b = Math.max(u.b, r.bottom); });
        var lab = (tab ? "poster " : "cassette ") + (i + 1);
        if (u.l < -1 || u.r > W() + 1) out.push(lab + " is cut sideways: " + px(u.l) + " to " + px(u.r) + " of " + W());
        if (u.t < thb - 1) out.push(lab + " rises " + px(thb - u.t) + " px into the switch row");
        if (u.b > tr.bottom + 1) out.push(lab + " is cut at the bottom by " + px(u.b - tr.bottom) + " px");
        if (u.b - u.t < (tab ? 90 : 70)) out.push(lab + " is only " + px(u.b - u.t) + " px tall");
      });
      if (items.length > want && R(items[want]).left >= W() - 4 && sh.scrollWidth <= sh.clientWidth + 1) out.push("more items exist but the shelf cannot scroll to them");
      var last = items.slice(0, want).reduce(function (m, li) { return Math.max(m, R(li).bottom); }, 0), gap = tr.bottom - last;
      if (gap > 150) out.push("empty band of " + px(gap) + " px under the " + (tab ? "posters" : "cassettes")); }
    return out.concat(scan(bo));
  };

  // the wait for an answer says something: words, or the outline of the answer (an empty card read as stuck)
  M.waiting = function () {
    var out = [], an = $("#b-ans"), ld = $("#b-ans .b-load"); if (!an || !an.classList.contains("is-wait")) return out;   // already answered: nothing to check
    if (!ld) return ["the wait has no load layer"];
    var w = $(".b-wt", ld), bars = $$("i", ld).filter(function (e) { var r = R(e); return r.width > 8 && r.height > 3; });
    if (w && shown(w) && w.textContent.trim()) { var r = R(w), k = R(an); if (r.left < k.left - 1 || r.right > k.right + 1 || r.top < k.top - 1 || r.bottom > k.bottom + 1) out.push("the waiting words poke out of the answer card"); if (r.right > W() + 1) out.push("the waiting words run off the screen"); }
    else if (!bars.length) out.push("the wait shows an empty card: no words and no outline");
    return out;
  };

  M.dd = function (INS, typed) {
    var out = [], dd = $(".apx-dd"), form = $("#b-form");
    if (!D.documentElement.classList.contains("apx-ddon") || !shown(dd)) return ["the suggestions did not drop"];
    var r = R(dd), f = R(form), rows = $$("li button", dd);
    if (!rows.length) out.push("the dropdown is empty");
    if (Math.abs(r.left - f.left) > 1 || Math.abs(r.right - f.right) > 1) out.push("the dropdown is not as wide as the box: " + px(r.left) + "," + px(r.right) + " and " + px(f.left) + "," + px(f.right));
    if (r.top < f.bottom) out.push("the dropdown covers the box");
    if (r.bottom > H() - INS.bottom + 1) out.push("the dropdown runs " + px(r.bottom - (H() - INS.bottom)) + " px past the bottom of the screen");
    if (cs(dd).backgroundColor !== cs($("#ap-saved .ap-crit") || dd).backgroundColor) out.push("the dropdown is " + cs(dd).backgroundColor + ", not the card colour " + cs($("#ap-saved .ap-crit")).backgroundColor);
    rows.forEach(function (b, i) { var x = R(b), s = $("span", b); if (x.left < r.left - 0.5 || x.right > r.right + 0.5) out.push("row " + (i + 1) + " is wider than the dropdown");
      if (x.height < 44) out.push("row " + (i + 1) + " is " + px(x.height) + " px tall, under a finger");
      if (s && textRects(s).some(function (t) { return t.right > x.right - 6 || t.bottom > x.bottom + 0.5 || t.top < x.top - 0.5; })) out.push("row " + (i + 1) + " text runs out of its row: " + s.textContent.trim().slice(0, 30));
      var at = D.elementFromPoint(x.left + x.width / 2, x.top + x.height / 2); if (!at || !b.contains(at)) out.push("row " + (i + 1) + " is covered by " + name(at)); });
    if (typed) { var bad = rows.filter(function (b) { return b.textContent.toLowerCase().indexOf(typed.toLowerCase()) < 0; }); if (bad.length) out.push(bad.length + " rows do not contain what was typed"); if (!$("b", dd)) out.push("the typed letters are not marked in the rows"); }
    return out;
  };
})();
