// The controls drawn 40 high take a 44 tap area (UI-23, seq 209), and small labels are 13; Rack dates stay whole (seq 211); the Tested figures' labels are 13 (seq 212).
// Signed out with the sample data, on a phone (390 wide) and a touch tablet (840 wide), each named control is probed
// outward from its centre: the finger must reach it across 44 up and down, and the control itself must be what
// answers at its centre. That second check is the one that matters when a tap area is grown with an unseen
// extension: an extension that loses its anchor fills a whole card and lies over its neighbours.
// Run: node tap-44.test.js [web folder]   (Node and Playwright with Chromium; serves the folder itself)
const pw = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const WEB = path.resolve(process.argv[2] || path.join(__dirname, '../../web')), PORT = 8817, B = 'http://127.0.0.1:' + PORT;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => { const f = path.join(WEB, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(WEB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };

// [page, width, height, what to bring on screen first, [name, selector, at least how many]]
const TAPS = [
  ['house', 390, 844, null, [['Us / World', '#h-segu,#h-segw', 2], ['Wind up', '#h-wind .sc-btn.sm', 1], ['the i beside Splices', '#splices .sc-h .sc-hi', 1]]],
  ['house', 840, 1120, null, [['Us / World', '#h-segu,#h-segw', 2], ['Wind up', '#h-wind .sc-btn.sm', 1], ['Sync and Async chips', '#h-chips .sc-chip', 4], ['the tabs', 'nav.sc-tabs a', 3], ['Ready to WIRE', '.sc-bar .sc-rdy', 1]]],
  ['room', 390, 844, '#rackh', [['the i beside Rack', '#rackh .sc-hi', 1]]],
  ['room', 840, 1120, '#rslot', [['All / Single / Splice', '#rslot .sc-seg button', 3]]],
  ['room', 840, 1120, null, [['the tabs', 'nav.sc-tabs a', 3], ['Ready to WIRE', '.sc-bar .sc-rdy', 1]]],
  ['cassette', 840, 1120, null, [['CritAIque', '#crit', 1], ['the tabs', 'nav.sc-tabs a', 3]]],
  // phones have no section links row since LND-18
  ['index', 390, 844, '.rv-cap', [['Sign in', '#signin', 1], ['the pronounce line', '.rv-cap .rv-tag.pr-w', 1]]],
];
// [page, width, height, what to bring on screen first, name, selector]
const TEXTS = [
  ['house', 390, 844, null, 'dates under a Splice\u2019s name', '#h-rack .h-spine small'],
  ['index', 390, 844, '.g-key', 'Unspoken and Spoken above the sample', '.g-key span'],
  ['index', 1200, 800, '#gCard', 'Unspoken and Spoken in the sample card', '#gCard .g-two i'],
  ['cassette', 390, 844, null, '"Drag to turn it"', '#fgd span'],
  ['room', 1200, 800, '.kas.ksm', 'WIRE up on the small shelf cassettes', '.kas.ksm .kcta b'],
  ['room', 844, 390, '.kas.ksm', 'film names on the small shelf cassettes, phone held sideways', '.kas.ksm .kt'],
  ['cassette', 1200, 800, null, 'the zoom readout', '.sc-zoom .zr'],
];

(async () => {
  await new Promise(r => server.listen(PORT, '127.0.0.1', r));
  const b = await pw.chromium.launch();
  const open = async (page, w, h, into) => { const touch = w < 1000, c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, reducedMotion: 'reduce' });
    await c.route('**/api/**', q => q.fulfill({ status: 401, contentType: 'application/json', body: '{}' }));
    const p = await c.newPage(); await p.goto(B + '/' + page + '.html'); await p.addStyleTag({ content: '.sc-hint,.cns-ov{display:none!important}' }); await p.waitForTimeout(2500);
    if (into) await p.evaluate(async s => { const e = document.querySelector(s); if (e) e.scrollIntoView({ block: 'center' }); await new Promise(r => setTimeout(r, 400)); }, into);
    return [c, p]; };
  for (const [page, w, h, into, list] of TAPS) { const [c, p] = await open(page, w, h, into);
    for (const [name, sel, least] of list) {
      const r = await p.evaluate(sel => [...document.querySelectorAll(sel)].map(e => { const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || getComputedStyle(e).visibility === 'hidden') return null;
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2; if (cx < 0 || cx >= innerWidth || cy < 0 || cy >= innerHeight) return null;
        const mine = (x, y) => { const t = document.elementFromPoint(x, y); return !!t && (t === e || e.contains(t)); };
        if (!mine(cx, cy)) return { covered: true }; let u = 0, d = 0, l = 0, rt = 0;
        while (u < 30 && mine(cx, cy - u - 1)) u++; while (d < 30 && mine(cx, cy + d + 1)) d++; while (l < 30 && mine(cx - l - 1, cy)) l++; while (rt < 30 && mine(cx + rt + 1, cy)) rt++;
        return { h: u + d + 1, w: l + rt + 1, drawn: Math.round(r.height) }; }).filter(Boolean), sel);
      const tag = page + ' at ' + w + ': ' + name;
      ok(r.length >= least, tag + ' is on the screen (' + r.length + ' of ' + least + ')');
      ok(!r.some(x => x.covered), tag + ' answers at its own centre');
      const m = r.filter(x => !x.covered); ok(m.length > 0 && m.every(x => x.h >= 44), tag + ' can be tapped across 44 up and down (' + m.map(x => x.h).join(', ') + ')');
      if (/the i beside/.test(name)) ok(m.every(x => x.w >= 44), tag + ' can be tapped across 44 side to side (' + m.map(x => x.w).join(', ') + ')');
    }
    // growing a tap area must not lay it over a neighbour: the House's viewer letters still answer for themselves
    if (page === 'house') ok(await p.evaluate(() => [...document.querySelectorAll('#h-cast b')].every(e => { const r = e.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return t === e || e.contains(t); })), 'house at ' + w + ': every viewer letter answers at its own centre');
    await c.close(); }
  for (const [page, w, h, into, name, sel] of TEXTS) { const [c, p] = await open(page, w, h, into);
    const r = await p.evaluate(sel => [...document.querySelectorAll(sel)].filter(e => e.getBoundingClientRect().width > 1).map(e => parseFloat(getComputedStyle(e).fontSize)), sel);
    ok(r.length > 0 && r.every(x => x >= 12.99), page + ' at ' + w + ': ' + name + ' is 13 or more (' + [...new Set(r.map(x => +x.toFixed(1)))].join(', ') + ')'); await c.close(); }
  // a Rack date that does not fit drops its weekday and is never cut (seq 211)
  for (const [w, h] of [[320, 568], [360, 780], [390, 844]]) { const [c, p] = await open('room', w, h, '#rack');
    const r = await p.evaluate(() => [...document.querySelectorAll('#rack .rk-l2 small')].map(e => [e.scrollWidth > e.clientWidth + 1, /\d/.test(e.innerText)]));
    ok(r.length > 0 && r.every(x => !x[0] && x[1]), 'room at ' + w + ': every Rack date is whole (' + r.length + ' dates)'); await c.close(); }
  // the landing's Tested figures: every label drawn at 13, none meeting another, none outside its figure (seq 212)
  for (const [w, h] of [[320, 568], [390, 844], [840, 1100], [1200, 800]]) { const [c, p] = await open('index', w, h, '#tested .ft-row'); await p.waitForTimeout(600);
    const r = await p.evaluate(() => [...document.querySelectorAll('#tested svg.ft-ch')].map(s => { const tx = [...s.querySelectorAll('text')], ts = tx.map(t => t.getBoundingClientRect()), sr = s.getBoundingClientRect(); let meet = 0;
      for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length; j++) { const a = ts[i], b = ts[j]; if (a.left < b.right - .5 && b.left < a.right - .5 && a.top < b.bottom - .5 && b.top < a.bottom - .5) meet++; }
      return { n: tx.length, small: tx.filter(t => parseFloat(getComputedStyle(t).fontSize) * t.getScreenCTM().a < 12.9).length, meet, out: ts.filter(q => q.left < sr.left - 1 || q.right > sr.right + 1 || q.top < sr.top - 1 || q.bottom > sr.bottom + 1).length }; }));
    ok(r.length === 4 && r.every(x => x.n > 0 && !x.small && !x.meet && !x.out), 'index at ' + w + ': the Tested figures\u2019 labels are 13, apart and inside (' + r.map(x => x.small + '/' + x.meet + '/' + x.out).join(' ') + ')'); await c.close(); }
  await b.close(); server.close(); console.log(fail ? fail + ' FAILED' : 'ALL PASS'); process.exit(fail ? 1 : 0);
})();
