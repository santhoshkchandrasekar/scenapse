/* Scenapse app kit (full build v1.1): two small behaviours every app page shares.
   1. INFO   <button class="sc-i" data-i="One or two plain sentences."></button>
             A small "i". Tap or hover opens one popover with the text. Explanations live here, never on the page.
             Optional data-i-title="Syncs". Rendered text only (textContent), no HTML.
   2. ICONS  ScenapseKit.icon('rack'|'single'|'splice'|'world'|'mixtape'|'call'|'ask'|'room'|'open'|'back'|'play'|'lock'|'mic') -> svg string;
             or <span data-ic="rack"></span> / any element with data-ic gets the icon prepended.
   3. ORIGIN Links into another page remember where the viewer came from, so Back returns there.
             Any <a data-from="room|house|booth"> click stores the origin (+ optional data-from-hash).
             ScenapseKit.back() -> {href,label} for the page that sent the viewer here.
   Loads as a classic script; safe from file:// and inside the artifact frame. */
(function () {
  'use strict';
  var css = '' +
    '.sc-i{all:unset;box-sizing:border-box;display:inline-grid;place-items:center;width:22px;height:22px;border-radius:50%;' +
    'font:700 12px/1 "Instrument Serif",Georgia,serif;font-style:italic;cursor:pointer;vertical-align:middle;margin-left:8px;' +
    'color:currentColor;opacity:.62;box-shadow:inset 0 0 0 1.25px currentColor;position:relative;flex:none;transition:opacity .18s}' +
    '.sc-i::before{content:"i";font-size:14px;transform:translateY(-.5px)}' +
    '.sc-i::after{content:"";position:absolute;inset:-11px}' +
    '.sc-i:hover,.sc-i[aria-expanded="true"]{opacity:1}' +
    '.sc-i:focus-visible{outline:2px solid currentColor;outline-offset:3px}' +
    '.sc-ipop{position:fixed;z-index:90;max-width:min(300px,calc(100vw - 24px));padding:13px 16px 14px;border-radius:14px;' +
    'background:var(--card-bg,var(--lo-float,#321112));color:#F3E3E0;font:400 14.5px/1.45 "Instrument Sans",system-ui,sans-serif;' +
    'box-shadow:0 0 0 1px var(--lo-float-ring,rgba(243,227,224,.2)),0 14px 34px -12px rgba(0,0,0,.55);opacity:0;transform:translateY(4px);' +
    'transition:opacity .16s,transform .16s;pointer-events:none}' +
    '.sc-ipop.on{opacity:1;transform:none;pointer-events:auto}' +
    '.sc-ipop b{display:block;font:700 11px/1 "Space Mono",ui-monospace,monospace;letter-spacing:.14em;text-transform:uppercase;color:#FFB08E;margin-bottom:7px}' +
    ':root.lights .sc-ipop{background:#FFFDFB;color:#2A0A10;box-shadow:0 0 0 1px rgba(42,10,16,.12),0 14px 34px -14px rgba(42,10,16,.4)}' +
    ':root.lights .sc-ipop b{color:#B5481F}' +
    '@media (prefers-reduced-motion:reduce){.sc-ipop{transition:none}}';
  var st = document.createElement('style'); st.id = 'sc-kit-css'; st.textContent = css; document.head.appendChild(st);

  var pop, cur, hideT;
  function ensure() {
    if (pop) return pop;
    pop = document.createElement('div'); pop.className = 'sc-ipop'; pop.setAttribute('role', 'tooltip'); pop.id = 'sc-ipop';
    document.body.appendChild(pop);
    pop.addEventListener('pointerenter', function () { clearTimeout(hideT); });
    pop.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') close(); });
    return pop;
  }
  function place(btn) {
    var r = btn.getBoundingClientRect(), p = ensure(), pw = p.offsetWidth, ph = p.offsetHeight, m = 12;
    var x = Math.min(Math.max(m, r.left + r.width / 2 - pw / 2), innerWidth - pw - m);
    var y = r.bottom + 10; if (y + ph > innerHeight - m) y = Math.max(m, r.top - ph - 10);
    p.style.left = x + 'px'; p.style.top = y + 'px';
  }
  function open(btn) {
    clearTimeout(hideT);
    if (cur && cur !== btn) cur.setAttribute('aria-expanded', 'false');
    var p = ensure(); p.textContent = '';
    var t = btn.getAttribute('data-i-title');
    if (t) { var b = document.createElement('b'); b.textContent = t; p.appendChild(b); }
    p.appendChild(document.createTextNode(btn.getAttribute('data-i') || ''));
    cur = btn; btn.setAttribute('aria-expanded', 'true'); btn.setAttribute('aria-describedby', 'sc-ipop');
    place(btn); p.classList.add('on');
  }
  function close() {
    if (!cur) return; cur.setAttribute('aria-expanded', 'false'); cur = null; if (pop) pop.classList.remove('on');
  }
  function prep(root) {
    (root || document).querySelectorAll('.sc-i:not([data-sc-i])').forEach(function (b) {
      b.setAttribute('data-sc-i', ''); b.setAttribute('type', 'button'); b.setAttribute('aria-expanded', 'false');
      if (!b.getAttribute('aria-label')) b.setAttribute('aria-label', 'What is ' + (b.getAttribute('data-i-title') || 'this') + '?');
      if (!b.hasAttribute('tabindex')) b.setAttribute('tabindex', '0');
    });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.sc-i');
    if (b) { e.preventDefault(); e.stopPropagation(); if (cur === b) close(); else open(b); return; }
    if (cur && !(e.target.closest && e.target.closest('.sc-ipop'))) close();
  }, true);
  document.addEventListener('pointerover', function (e) {
    if (e.pointerType !== 'mouse') return;
    var b = e.target.closest && e.target.closest('.sc-i'); if (b) open(b);
  });
  document.addEventListener('pointerout', function (e) {
    if (e.pointerType !== 'mouse') return;
    var b = e.target.closest && e.target.closest('.sc-i'); if (b) { clearTimeout(hideT); hideT = setTimeout(close, 220); }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') close();
    if ((e.key === 'Enter' || e.key === ' ') && document.activeElement && document.activeElement.classList.contains('sc-i')) {
      e.preventDefault(); if (cur === document.activeElement) close(); else open(document.activeElement);
    }
  });
  addEventListener('scroll', close, { passive: true, capture: true });
  addEventListener('resize', close);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { prep(); }); else prep();
  if (window.MutationObserver) new MutationObserver(function () { prep(); }).observe(document.documentElement, { childList: true, subtree: true });

  /* ---- origin ---- */
  var KEY = 'scenapse-from';
  var PAGES = {
    room: { href: 'room.html#rack', label: 'Rack' },
    house: { href: 'house.html', label: 'House' },
    booth: { href: 'house.html#booth', label: 'Booth' },
    landing: { href: 'index.html#sample', label: 'Back' }
  };
  function setFrom(page, hash) {
    try { sessionStorage.setItem(KEY, JSON.stringify({ p: page, h: hash || '' })); } catch (e) { }
  }
  function back() {
    var v = null;
    try { v = JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (e) { }
    if (!v || !PAGES[v.p]) {
      var m = /[?&]from=(room|house|booth)/.exec(location.search || '');
      var ref = document.referrer || '';
      if (m) v = { p: m[1], h: '' };
      else if (/\/house(\.html)?(\?[^#]*)?#booth/.test(ref)) v = { p: 'booth', h: '' };
      else if (/\/house(\.html)?([?#]|$)/.test(ref)) v = { p: 'house', h: '' };
      else v = { p: 'room', h: '' };
    }
    var base = PAGES[v.p];
    var href = v.h ? base.href.split('#')[0] + '#' + String(v.h).replace(/[^A-Za-z0-9-]/g, '') : base.href;
    return { page: v.p, href: href, label: base.label };
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-from]');
    if (a) setFrom(a.getAttribute('data-from'), a.getAttribute('data-from-hash'));
  }, true);

  /* ---- icons: one family, 24px, 1.6 stroke, round caps ---- */
  var IC = {
    /* Rack: one cassette with another behind it (UI-30) */
    rack: '<rect x="2.8" y="8" width="15.4" height="11.4" rx="2"/><circle cx="7.7" cy="13.7" r="1.7"/><circle cx="13.3" cy="13.7" r="1.7"/><path d="M6.2 4.6h13.2a1.8 1.8 0 0 1 1.8 1.8v9.4"/>',
    single: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.2"/>',
    splice: '<path d="M3 8.5h5.5c3 0 4 7 7 7H21M3 15.5h5.5c1.2 0 2-1 2.8-2.2M21 8.5h-5.5c-1 0-1.8.8-2.5 1.8"/>',
    world: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.6 3.6 5.3 3.6 8.5s-1 5.9-3.6 8.5c-2.6-2.6-3.6-5.3-3.6-8.5s1-5.9 3.6-8.5z"/>',
    /* Mixtape: a reel whose tape is cut into pieces, the end running off (UI-30). Never a cassette: the Rack owns that */
    mixtape: '<circle cx="11.5" cy="11.2" r="2.1"/><path d="M13.2 3.2a8.2 8.2 0 0 1 5.9 5.2M19.7 11.9a8.2 8.2 0 0 1-2.6 5.3M8.6 3.5a8.2 8.2 0 0 0-5.2 6.4M3.6 13.4a8.2 8.2 0 0 0 7.9 6h9.7"/>',
    call: '<path d="M4 18.5 9.5 6l3 7 2.5-4 5 9.5" stroke-dasharray="2.2 2.6"/>',
    /* CritAIque: a magnifying glass over one reel. Outside the lens the reel is tape; inside it, the tape reads as words */
    ask: '<path class="crq-tape" d="M8.29 5.83A5 5 0 1 0 8.29 15.17M7.14 7.57A3 3 0 1 0 7.14 13.43" stroke-width="1.15"/><path class="crq-word" d="M8.29 5.83A5 5 0 0 1 8.29 15.17" stroke-width="1.5" stroke-dasharray="2.1 1.25 1.1 1.25 2.9 1.25 1.5 1.25"/><path class="crq-word" d="M7.14 7.57A3 3 0 0 1 7.14 13.43" stroke-width="1.5" stroke-dasharray="1.5 1.2 2.4 1.2 1 1.2"/><circle cx="6.5" cy="10.5" r=".95" fill="currentColor" stroke="none"/><circle cx="13.5" cy="10.5" r="7"/><path d="m18.7 15.5 3.5 3.6" stroke-width="2.2"/>',
    room: '<path d="M8 20.5V12M5 12h6l-1.4-6.5H6.4L5 12zM14 20.5h6M17 20.5v-5M14.5 15.5h5"/>',
    open: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    back: '<path d="M15 5 8 12l7 7"/>',
    play: '<path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none"/>',
    lock: '<rect x="5.5" y="10.5" width="13" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
    mic: '<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5"/>'
  };
  function icon(name, cls) {
    return '<svg class="sc-ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (IC[name] || '') + '</svg>';
  }
  function hydrateIcons(root) {
    (root || document).querySelectorAll('[data-ic]:not([data-ic-done])').forEach(function (el) {
      el.setAttribute('data-ic-done', ''); el.insertAdjacentHTML('afterbegin', icon(el.getAttribute('data-ic')));
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { hydrateIcons(); }); else hydrateIcons();

  /* ---- tab motion: pages slide in the direction of travel (ROOM < HOUSE < BOOTH); a cassette rises as the next window ---- */
  var ORDER = { room: 0, house: 1, booth: 2 }, NAVKEY = 'scenapse-nav';
  function where(url) {
    var u; try { u = new URL(url, location.href); } catch (e) { return 'room'; }
    if (/(^|\/)cassette(\.html)?$/.test(u.pathname)) return 'cassette';
    if (/(^|\/)house(\.html)?$/.test(u.pathname)) return /^#(booth|ask|critique|mix|call|saved)/.test(u.hash) ? 'booth' : 'house';
    if (/(^|\/)room(\.html)?$/.test(u.pathname)) return 'room';
    return 'other';
  }
  function dirOf(a, b) {
    if (b === 'cassette' && a !== 'cassette') return 'sc-in';
    if (a === 'cassette' && b !== 'cassette') return 'sc-out';
    if (a in ORDER && b in ORDER && a !== b) return ORDER[b] > ORDER[a] ? 'sc-fwd' : 'sc-back';
    return '';
  }
  addEventListener('pageswap', function (e) {
    if (!e.viewTransition) return;
    var vt0 = e.viewTransition, q0 = function () { }; try { vt0.ready.catch(q0); vt0.finished.catch(q0); vt0.updateCallbackDone.catch(q0); } catch (x) { }
    var to = e.activation && e.activation.entry && e.activation.entry.url; if (!to) return;
    var d = dirOf(where(location.href), where(to));
    try { sessionStorage.setItem(NAVKEY, d); } catch (x) { }
    if (d) try { e.viewTransition.types.add(d); } catch (x) { }
  });
  addEventListener('pagereveal', function (e) {
    if (!e.viewTransition) return;
    var vt = e.viewTransition, q = function () { }; try { vt.ready.catch(q); vt.finished.catch(q); vt.updateCallbackDone.catch(q); } catch (x) { }
    var d = ''; try { d = sessionStorage.getItem(NAVKEY) || ''; sessionStorage.removeItem(NAVKEY); } catch (x) { }
    if (d) try { e.viewTransition.types.add(d); } catch (x) { }
  });
  /* same-document switch (House <-> Booth inside house.html): ScenapseKit.slide('house','booth', updateFn) */
  function slide(from, to, update) {
    var d = dirOf(from, to);
    if (!document.startViewTransition || !d || matchMedia('(prefers-reduced-motion:reduce)').matches) { update(); return; }
    try { var q = document.startViewTransition({ update: update, types: [d] }); [q.ready, q.finished, q.updateCallbackDone].forEach(function (z) { z && z.catch && z.catch(function () {}); }); }
    catch (x) { try { document.documentElement.setAttribute('data-sc-dir', d); var t = document.startViewTransition(update); t.ready && t.ready.catch(function () {}); t.finished.catch(function () {}).finally(function () { document.documentElement.removeAttribute('data-sc-dir'); }); } catch (y) { update(); } }
  }

  /* ---- saved critiques (Booth saves, Room shows) ---- */
  var CKEY = 'scenapse-critiques';
  /* the two sample answers the preview seeds (each marked Sample) stay for a signed-in viewer until their own first one */
  function signedIn() { var L = window.ScenapseLive; return !!(L && L.signed); }
  /* each saved answer carries the viewer who saved it (vid), so on a shared phone or laptop the next account never sees the
     last one's (Dec 14 2026). Answers saved before that carry none: the first signed-in viewer here takes them over.
     Until the viewer is known (a first open, before the server answers) only the samples show. */
  function vidNow() { var L = window.ScenapseLive, m = L && L.me && L.me(); return m && m.id != null ? m.id : null; }
  function readAll() { var a; try { a = JSON.parse(localStorage.getItem(CKEY) || '[]') || []; } catch (e) { a = []; } return a; }
  function critiques() { var a = readAll();
    if (!signedIn()) return a.filter(function (c) { return c && (c.sample || c.vid == null); });
    var v = vidNow(), samples = a.filter(function (c) { return c && c.sample; });
    if (v == null) return samples;
    var took = false;
    a.forEach(function (c) { if (c && !c.sample && c.vid == null) { c.vid = v; took = true; } });
    if (took) try { localStorage.setItem(CKEY, JSON.stringify(a)); } catch (e) { }
    var own = a.filter(function (c) { return c && !c.sample && c.vid === v; });
    return own.length ? own : samples; }
  /* writes keep every other viewer's answers as they are, and change only this viewer's */
  function store(mine) { var v = signedIn() ? vidNow() : null;
    var rest = readAll().filter(function (c) { return c && !c.sample && (signedIn() ? c.vid !== v : c.vid != null); });
    try { localStorage.setItem(CKEY, JSON.stringify(mine.concat(rest))); } catch (e) { } }
  function saveCritique(c) {
    var a = critiques(); c.id = c.id || 'c' + Date.now().toString(36); c.ts = c.ts || Date.now();
    if (signedIn() && vidNow() != null) c.vid = vidNow();
    a = a.filter(function (x) { return x.id !== c.id && !(x.q === c.q && x.film === c.film); }); a.unshift(c);
    store(a.slice(0, 24));
    return c;
  }
  /* browsers send "storage" only to other tabs: the Booth repaints its Save key on that event, so a removal on this page announces itself here too */
  function removeCritique(id) { var a = critiques().filter(function (x) { return x.id !== id; }); store(a);
    try { dispatchEvent(new StorageEvent("storage", { key: CKEY })); } catch (e) { }
    return a; }
  /* the viewer becomes known after the page drew: the places that show saved answers paint again */
  addEventListener("scenapse-live-me", function () { try { dispatchEvent(new StorageEvent("storage", { key: CKEY })); } catch (e) { } });
  /* ---- zoom: any unspooled Reel can be zoomed and panned. view = the box that clips, target = what is scaled (CSS transform: SVG and
     type are redrawn sharp at the new size). Pinch, the wheel over the Reel, the keys of the little pill (shown only once zoomed, never on phones), double tap or double click;
     drag to pan once zoomed; one finger still scrolls the page at rest, and at the top or bottom edge of a zoomed Reel. ---- */
  (function () {
    var st = document.createElement('style'); st.textContent =
      '.sc-zoomed{overflow:clip!important}.sc-zt{transform-origin:0 0;will-change:auto}.sc-zt.sc-za{transition:transform .28s cubic-bezier(.2,.7,.2,1)}' +
      '.sc-zlive .sc-zt{touch-action:pan-x pan-y}.sc-zoomed .sc-zt{cursor:grab;touch-action:none}.sc-zoomed .sc-zt.sc-zg{cursor:grabbing}' +
      '.sc-zoom{position:absolute;top:10px;right:10px;z-index:8;display:inline-flex;align-items:center;gap:2px;padding:4px;border-radius:99px;background:var(--a-surface,var(--card,#241418));box-shadow:inset 0 0 0 1px color-mix(in srgb,currentColor 16%,transparent),0 10px 24px -12px rgba(8,1,3,.6);color:var(--a-fg,var(--tx,#F3E3E0));font:700 13px/1 var(--mono,"Space Mono",monospace)}' +
      '.sc-zoom.rest{display:none}@media (pointer:coarse),(max-width:640px){.sc-zoom{display:none!important}}' +
      '.sc-zoom[hidden]{display:none}.sc-zoom.stick{position:sticky;top:calc(var(--bar,56px) + 10px);float:right;margin:10px 10px -54px 0}' +
      '.sc-zoom button{all:unset;box-sizing:border-box;width:36px;height:36px;border-radius:50%;display:grid;place-items:center;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:background-color .15s,transform .15s}' +
      '.sc-zoom button svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round}' +
      '@media (hover:hover){.sc-zoom button:hover{background:color-mix(in srgb,currentColor 12%,transparent)}}.sc-zoom button:active{transform:scale(.92)}.sc-zoom button:focus-visible{outline:2px solid currentColor;outline-offset:-2px}' +
      '.sc-zoom button:disabled{opacity:.35;cursor:default}.sc-zoom .zr{width:auto;min-width:46px;padding:0 6px;border-radius:99px;letter-spacing:.04em}' +
      '@media (pointer:coarse){.sc-zoom button{width:42px;height:42px}}';
    (document.head || document.documentElement).appendChild(st);
  })();
  function zoom(view, getTarget, o) {
    o = o || {}; var MAX = o.max || 4, s = 1, x = 0, y = 0, live = false, t = null, ui, bOut, bIn, bR;
    function tg() { return typeof getTarget === 'function' ? getTarget() : getTarget; }
    function apply(anim) {
      t = tg(); if (!t) return;
      var w = t.offsetWidth || t.getBoundingClientRect().width / s, h = t.offsetHeight || t.getBoundingClientRect().height / s;
      s = Math.max(1, Math.min(MAX, s)); x = Math.min(0, Math.max(w * (1 - s), x)); y = Math.min(0, Math.max(h * (1 - s), y));
      t.classList.add('sc-zt'); t.classList.toggle('sc-za', !!anim);
      t.style.transform = s > 1.001 ? 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) scale(' + s.toFixed(3) + ')' : '';
      view.classList.toggle('sc-zoomed', s > 1.001);
      if (ui) { bOut.disabled = s <= 1.001; bIn.disabled = s >= MAX - .001; bR.textContent = Math.round(s * 100) + '%'; bR.disabled = s <= 1.001; ui.classList.toggle('rest', s <= 1.001); }
    }
    function local(cx, cy) { var r = t.getBoundingClientRect(); return [(cx - r.left) / s, (cy - r.top) / s, r]; }
    function at(k, cx, cy, anim) {
      t = tg(); if (!t) return; var r = t.getBoundingClientRect();
      if (cx == null) { var v = view.getBoundingClientRect(); cx = Math.max(r.left, v.left, 0) / 2 + Math.min(r.right, v.right, innerWidth) / 2; cy = Math.max(r.top, v.top, 0) / 2 + Math.min(r.bottom, v.bottom, innerHeight) / 2; }
      var lx = (cx - r.left) / s, ly = (cy - r.top) / s, n = Math.max(1, Math.min(MAX, k));
      x += lx * (s - n); y += ly * (s - n); s = n; apply(anim);
    }
    function reset(anim) { s = 1; x = 0; y = 0; apply(anim !== false); }
    /* wheel over the Reel zooms toward the pointer (his ask). At full view a wheel out is left alone, so the page still scrolls on past it. */
    function onWheel(e) { if (!live) return; t = tg(); if (!t || !t.contains(e.target)) return; var pinch = e.ctrlKey || e.metaKey; if (!pinch && (Math.abs(e.deltaX) > Math.abs(e.deltaY) || (s <= 1.001 && e.deltaY > 0))) return; e.preventDefault(); at(s * Math.exp(-e.deltaY * (e.deltaMode ? .05 : .01)), e.clientX, e.clientY); }
    /* mouse: drag pans once zoomed; a drag never counts as a click on what is under it */
    var md = null, dragged = false;
    function onDown(e) { if (!live || e.pointerType !== 'mouse' || e.button || s <= 1.001) return; md = { x: e.clientX, y: e.clientY, x0: x, y0: y }; dragged = false; }
    function onMove(e) { if (!md) return; var dx = e.clientX - md.x, dy = e.clientY - md.y; if (!dragged && Math.abs(dx) + Math.abs(dy) < 5) return; dragged = true; t.classList.add('sc-zg'); x = md.x0 + dx; y = md.y0 + dy; apply(); }
    function onUp() { if (md && t) t.classList.remove('sc-zg'); md = null; }
    function onClick(e) { if (dragged) { e.stopPropagation(); e.preventDefault(); dragged = false; } }
    function onDbl(e) { if (!live || (e.target.closest && e.target.closest('button,a,.sc-zoom'))) return; e.preventDefault(); if (s > 1.001) reset(); else at(2, e.clientX, e.clientY, true); }
    /* touch: two fingers pinch and pan; one finger pans a zoomed Reel and hands the rest of a vertical drag to the page */
    var tp = null, lastTap = 0, tapXY = null;
    function mid(a, b) { return [(a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)]; }
    function onTS(e) {
      if (!live) return; t = tg();
      if (e.touches.length === 2) { var m = mid(e.touches[0], e.touches[1]); tp = { two: true, d: m[2] || 1, s0: s, mx: m[0], my: m[1] }; e.preventDefault(); }
      else if (e.touches.length === 1) { tp = { two: false, x: e.touches[0].clientX, y: e.touches[0].clientY, moved: false }; }
    }
    function onTM(e) {
      if (!live || !tp) return;
      if (e.touches.length === 2) {
        e.preventDefault(); var m = mid(e.touches[0], e.touches[1]);
        if (!tp.two) tp = { two: true, d: m[2] || 1, s0: s, mx: m[0], my: m[1] };
        x += m[0] - tp.mx; y += m[1] - tp.my; tp.mx = m[0]; tp.my = m[1];
        at(tp.s0 * m[2] / tp.d, m[0], m[1]);
      } else if (e.touches.length === 1 && !tp.two && s > 1.001) {
        var c = e.touches[0], dx = c.clientX - tp.x, dy = c.clientY - tp.y; tp.x = c.clientX; tp.y = c.clientY; tp.moved = true;
        if (e.cancelable) e.preventDefault();
        var y1 = y + dy; x += dx; y = y1; apply(); if (Math.abs(y1 - y) > .5) window.scrollBy(0, -(y1 - y));
      } else if (e.touches.length === 1 && !tp.two) { tp.moved = true; }
    }
    function onTE(e) {
      if (!live || !tp) return;
      if (e.touches.length === 0) {
        if (!tp.two && !tp.moved) { var n = Date.now(), c = e.changedTouches[0];
          if (n - lastTap < 320 && tapXY && Math.hypot(c.clientX - tapXY[0], c.clientY - tapXY[1]) < 32) { e.preventDefault(); lastTap = 0; if (s > 1.001) reset(); else at(2.2, c.clientX, c.clientY, true); }
          else { lastTap = n; tapXY = [c.clientX, c.clientY]; } }
        tp = null;
      } else if (e.touches.length === 1) { tp = { two: false, x: e.touches[0].clientX, y: e.touches[0].clientY, moved: true }; }
    }
    function mkUI() {
      ui = document.createElement('div'); ui.className = 'sc-zoom' + (o.stick ? ' stick' : ''); ui.setAttribute('role', 'group'); ui.setAttribute('aria-label', 'Zoom'); ui.hidden = true;
      ui.innerHTML = '<button type="button" aria-label="Zoom out"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10"/></svg></button><button type="button" class="zr" aria-label="Back to full view">100%</button><button type="button" aria-label="Zoom in"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M8 3v10"/></svg></button>';
      var b = ui.querySelectorAll('button'); bOut = b[0]; bR = b[1]; bIn = b[2];
      bOut.onclick = function () { at(s / 1.5, null, null, true); }; bIn.onclick = function () { at(s * 1.5, null, null, true); }; bR.onclick = function () { reset(); };
      var host = o.ui || view; if (o.stick) host.insertBefore(ui, host.firstChild); else host.appendChild(ui);
    }
    view.addEventListener('wheel', onWheel, { passive: false });
    view.addEventListener('pointerdown', onDown); addEventListener('pointermove', onMove); addEventListener('pointerup', onUp); addEventListener('pointercancel', onUp);
    view.addEventListener('click', onClick, true); view.addEventListener('dblclick', onDbl);
    view.addEventListener('touchstart', onTS, { passive: false }); view.addEventListener('touchmove', onTM, { passive: false }); view.addEventListener('touchend', onTE, { passive: false }); view.addEventListener('touchcancel', function () { tp = null; });
    addEventListener('resize', function () { if (live && s > 1.001) apply(); });
    mkUI();
    return {
      on: function () { live = true; ui.hidden = false; view.classList.add('sc-zlive'); apply(); },
      off: function () { if (s > 1.001) reset(false); live = false; ui.hidden = true; view.classList.remove('sc-zoomed', 'sc-zlive'); var e = tg(); if (e) { e.style.transform = ''; e.classList.remove('sc-za'); } },
      reset: reset, get scale() { return s; }, set: function (k) { at(k, null, null, false); }
    };
  }
  /* ---- v2, phones: Scenapse's own words arrive one at a time. Each is introduced once, in a line, at the place the viewer first
     meets it, and never again (localStorage "scenapse-seen"). One hint shows at a time; a tap anywhere (it also goes through to
     whatever is under the hint), a scroll past it or eight seconds puts it away. Nothing is removed: the "i" keys still hold the full explanations. ---- */
  (function () {
    var PHONE = window.matchMedia ? matchMedia('(max-width:640px)') : null; if (!PHONE) return;
    var KEY = 'scenapse-seen', seen = {}; try { seen = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { }
    function txt(re) { return function () { var b = document.querySelectorAll('button,a'), i; for (i = 0; i < b.length; i++) if (b[i].offsetWidth && re.test((b[i].textContent || '').trim())) return b[i]; return null; }; }
    var HINTS = [
      [function () { var f = document.querySelectorAll('.kcta'), i; for (i = 0; i < f.length; i++) if (f[i].offsetWidth && /WIRE up/.test(f[i].textContent)) { var q = f[i].getBoundingClientRect(); if (q.left >= 0 && q.right <= innerWidth) return f[i]; } return txt(/^WIRE up$/)(); }, 'wireup', 'WIRE up', 'Press it when your film starts. Your phone records the Watch from your pocket.'],
      ['#rackh', 'rack', 'Rack', 'Every film you WIRE is kept here as a cassette. Tap one to look inside.'],
      ['#rcrq', 'critaique', 'CritAIque', 'Ask the AI about your own Watches.'],
      ['h1.sc-h', 'splice', 'Splice', 'A film you watched together, everyone’s Reels on one joined reel.'],
      ['#h-wv-t', 'world', 'World’s View', 'How everyone who WIREd a film reacted to it.'],
      ['#wire', 'wire', 'W I R E', 'The four sides of a cassette: Watch, Introspect, Retrospect, Explore.'],
      ['#card .rvx-k .rv-tag', 'reelview', 'REelVIEW', 'Your review of the film, drawn as a reel: what your body did and what you said.'],
      ['#wind2', 'wind', 'Wind up', 'Plays your Reel through the film, start to end.']
    ];
    var st = document.createElement('style'); st.textContent =
      '.sc-hint{position:absolute;z-index:58;left:12px;right:12px;margin:0 auto;width:max-content;max-width:min(320px,calc(100vw - 24px));box-sizing:border-box;padding:12px 16px 13px;border-radius:16px;' +
      'background:#F3E3E0;color:#2A0A10;font:500 14.5px/1.4 "Instrument Sans",system-ui,sans-serif;text-align:left;box-shadow:0 18px 40px -14px rgba(8,1,3,.7);' +
      'opacity:0;transform:translateY(6px) scale(.98);transition:opacity .25s,transform .3s cubic-bezier(.2,.7,.2,1);pointer-events:none}' +
      '.sc-hint.on{opacity:1;transform:none;pointer-events:none}' +
      '.sc-hint b{display:block;margin-bottom:2px;font:700 11px/1.3 "Space Mono",ui-monospace,monospace;letter-spacing:.16em;text-transform:uppercase;color:#B01E34}' +
      '.sc-hint::before{content:"";position:absolute;left:var(--ax,50%);width:12px;height:12px;margin-left:-6px;background:#F3E3E0;transform:rotate(45deg);border-radius:2px}' +
      '.sc-hint.below::before{top:-5px}.sc-hint.above::before{bottom:-5px}' +
      ':root.lights .sc-hint{background:#2A0A10;color:#F3E3E0;box-shadow:0 18px 40px -16px rgba(42,10,16,.6)}:root.lights .sc-hint::before{background:#2A0A10}:root.lights .sc-hint b{color:#FFB08E}' +
      '@media (prefers-reduced-motion:reduce){.sc-hint{transition:none}}';
    (document.head || document.documentElement).appendChild(st);
    var cur = null, curEl = null, timer = 0, born = Date.now();
    function el(h) { return typeof h[0] === 'function' ? h[0]() : document.querySelector(h[0]); }
    function save(k) { seen[k] = 1; try { localStorage.setItem(KEY, JSON.stringify(seen)); } catch (e) { } }
    function put() { if (!cur) return; var n = cur; cur = null; curEl = null; clearTimeout(timer); n.classList.remove('on'); setTimeout(function () { n.remove(); }, 320); }
    function blocked() { var r = document.documentElement; return !PHONE.matches || r.classList.contains('embed') || r.classList.contains('sc-embed') || r.classList.contains('imm-ui') || r.classList.contains('sc-more-on') || r.classList.contains('sc-asleep') || r.classList.contains('enter') || !!window.__scAsleep || (function(){try{var f=window.frameElement;return !!(f&&f.id==='sc-tab'&&!parent.document.documentElement.classList.contains('sc-tabon'))}catch(e){return false}})() || !!document.querySelector('.ww.on,.sc-ipop.on,.sc-shs.on,.sc-cover:not(.done)') ; }
    /* what a hint at x, y would sit on: 0 nothing, 1 a button or a link, 2 a WIRE up key */
    function covers(x, y, w, h, t) {
      var k = document.querySelectorAll('button,a[href],input,textarea,select,[role="button"],.kcta,.b-wire'), i, q, m = 0;
      for (i = 0; i < k.length; i++) { if (t.contains(k[i]) || k[i].contains(t)) continue; q = k[i].getBoundingClientRect();
        if (q.width && q.height && q.right > x && q.left < x + w && q.bottom > y && q.top < y + h) { if (k[i].closest('.kcta,.b-wire')) return 2; m = 1; } }
      return m;
    }
    function show(h, e) {
      var r = e.getBoundingClientRect(), n = document.createElement('div'); n.className = 'sc-hint'; n.setAttribute('role', 'status');
      n.innerHTML = '<b></b><span></span>'; n.firstChild.textContent = h[2]; n.lastChild.textContent = h[3];
      document.body.appendChild(n);
      var hh = n.offsetHeight, w = n.offsetWidth, below = r.top < hh + 84;
      var left = Math.max(12, Math.min(innerWidth - w - 12, r.left + r.width / 2 - w / 2));
      /* a hint keeps off keys: when this side covers more (a WIRE up key above all) than the other side, and the other side
         fits, it takes the other side. Taps go through a hint in any case (pointer-events none), and still put it away */
      var at = function (b) { return b ? r.bottom + 12 : r.top - hh - 12; }, other = !below, fits = other ? r.bottom + 12 + hh <= innerHeight - 8 : r.top >= hh + 84;
      var c0 = covers(left, at(below), w, hh, e); if (c0 && fits && covers(left, at(other), w, hh, e) < c0) below = other;
      n.style.right = 'auto'; n.style.left = left + 'px'; n.style.top = (scrollY + (below ? r.bottom + 12 : r.top - hh - 12)) + 'px';
      n.style.setProperty('--ax', Math.max(18, Math.min(w - 18, r.left + r.width / 2 - left)) + 'px'); n.classList.add(below ? 'below' : 'above');
      cur = n; curEl = e; save(h[1]); requestAnimationFrame(function () { n.classList.add('on'); });
      timer = setTimeout(put, 8000);
    }
    function scan() {
      if (cur) { var c = curEl.getBoundingClientRect(); if (c.bottom < 0 || c.top > innerHeight || !curEl.offsetWidth) put(); return; }
      if (Date.now() - born < 1400 || blocked()) return;
      for (var i = 0; i < HINTS.length; i++) { var h = HINTS[i]; if (seen[h[1]]) continue; var e = el(h); if (!e || !e.offsetWidth) continue;
        var r = e.getBoundingClientRect(); if (r.top > 70 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth && (r.bottom < innerHeight - 96 || getComputedStyle(e).position === 'fixed')) { show(h, e); return; } }
    }
    var sq = 0; function later() { clearTimeout(sq); sq = setTimeout(scan, 420); }
    addEventListener('scroll', later, { passive: true }); addEventListener('resize', later); addEventListener('hashchange', function () { put(); later(); });
    document.addEventListener('click', function () { if (cur && Date.now() - born > 0) put(); later(); }, true);
    setTimeout(scan, 1600); setInterval(function () { if (!cur) scan(); }, 2500);
  })();
  window.ScenapseKit = { slide: slide, where: where, critiques: critiques, saveCritique: saveCritique, removeCritique: removeCritique, icon: icon, icons: hydrateIcons, info: { open: open, close: close, prep: prep }, setFrom: setFrom, back: back, zoom: zoom };
})();
