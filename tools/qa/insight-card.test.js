// The CritAIque card above the Rack on phones (APP-54): one sentence, the count drawn with the films' posters.
// Sample page in both lights at the phone the fault reports come from (384 x 832, text at 125%), then the same card
// fed the lines the agents can send: a count across films, a count inside one film, a line stored before the card
// existed, and markup in a line. Laptops keep the older line.
// Run: node insight-card.test.js [web folder]   (exit 0 = pass)
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(process.argv.slice(2).find(a => !a.startsWith('-')) || path.join(__dirname, '../../web'));
const T = { html: 'text/html', js: 'text/javascript', css: 'text/css', jpg: 'image/jpeg', png: 'image/png', svg: 'image/svg+xml', woff2: 'font/woff2', json: 'application/json', webp: 'image/webp' };
const SEEN = JSON.stringify({ wireup: 1, rack: 1, critaique: 1, splice: 1, world: 1, wire: 1, reelview: 1, wind: 1 });
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
(async () => {
  const srv = http.createServer((q, r) => {
    const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, { 'content-type': T[f.split('.').pop()] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
  }).listen(0);
  const B = 'http://localhost:' + srv.address().port + '/', b = await chromium.launch();
  const open = async (w, lights) => {
    const c = await b.newContext({ viewport: { width: w, height: 832 }, hasTouch: w < 700, isMobile: w < 700 });
    await c.addInitScript(([l, seen]) => { try { localStorage.setItem('scenapse-seen', seen); localStorage.setItem('scenapse-rk-hint', '1'); if (l) localStorage.setItem('scenapse-lights', '1'); } catch (e) {} }, [lights, SEEN]);
    const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(B + 'room.html?peek=1'); await p.addStyleTag({ content: 'html{text-size-adjust:125%;-webkit-text-size-adjust:125%}' });
    await p.waitForTimeout(3600); await p.evaluate(() => document.querySelectorAll('.sc-hint').forEach(e => e.remove()));
    return { c, p, errs };
  };
  const read = p => p.evaluate(() => {
    const c = document.getElementById('ins2'), old = document.querySelector('#racksec .insight'), q = c.getBoundingClientRect(), cs = getComputedStyle(c);
    const vis = e => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && getComputedStyle(e).visibility !== 'hidden'; };
    const cut = []; c.querySelectorAll('.i2-line,.i2-cap,.i2-ct').forEach(e => { const r = e.getBoundingClientRect(); if (r.right > q.right - 8 || r.left < q.left + 8 || e.scrollWidth > e.clientWidth + 1) cut.push(e.textContent); });
    return { shown: cs.display !== 'none' && q.height > 0, h: Math.round(q.height), oldSeen: vis(old), line: (c.querySelector('.i2-line') || {}).textContent || '', em: (c.querySelector('.i2-line em') || {}).textContent || '',
      lit: c.querySelectorAll('.i2-ps i:not(.off)').length, off: c.querySelectorAll('.i2-ps i.off').length, cap: (c.querySelector('.i2-cap') || {}).textContent || '', ct: (c.querySelector('.i2-ct') || {}).textContent || '',
      bg: cs.backgroundColor, border: cs.borderTopWidth, cut, wide: document.documentElement.scrollWidth > innerWidth, imgs: c.querySelectorAll('img,script').length, label: c.getAttribute('aria-label') || '',
      gap: Math.round(document.querySelector('#rack .spine').getBoundingClientRect().top - q.bottom) };
  });
  for (const lights of [0, 1]) {
    const L = lights ? 'Lights On' : 'Lights Off', { c, p, errs } = await open(384, lights), m = await read(p);
    ok(m.shown && !m.oldSeen, L + ': the card stands in the older line\'s place (' + m.h + ' px tall)');
    ok(m.line === 'Songs hold you longer than anything else.' && m.em === 'Songs', L + ': one sentence, its key word lit');
    ok(m.lit === 3 && m.off === 1 && m.cap === '3 of 4 films', L + ': three posters lit, one faded, "3 of 4 films" beside them');
    ok(!m.cut.length && !m.wide, L + ': nothing cut, the page no wider than the screen ' + JSON.stringify(m.cut));
    ok(m.bg === (lights ? 'rgb(255, 255, 255)' : 'rgb(38, 11, 12)') && m.border === '0px', L + ': the card\'s own tone, no outline (' + m.bg + ')');
    ok(m.gap >= 8, L + ': clear of the first cassette (' + m.gap + ' px)');
    ok(/3 of 4 films/.test(m.label) && /CritAIque/.test(m.label), L + ': read aloud with its count');
    ok(!errs.length, L + ': no page errors ' + errs.join(' | '));
    if (!lights) {
      // the lines a signed-in Rack can bring
      const feed = (ln) => p.evaluate((ln) => { const ins = document.querySelector('#racksec .insight'), rows = document.querySelectorAll('#rack .spine');
        ['lw1', 'lw2', 'lw3', 'lw4'].forEach((id, i) => rows[i].dataset.id = id); document.documentElement.classList.add('lvl');
        ins.__line = ln; ins.hidden = !ln; document.dispatchEvent(new CustomEvent('scenapse-insight')); }, ln).then(() => p.waitForTimeout(250)).then(() => read(p));
      let x = await feed({ line: 'The scare never gets you. The wait before it does.', key: 'The wait before it', stat: '5', unit: 'scares', count: { n: 5, of: 6, what: 'scares' }, evidence: [{ watch_id: 1 }, { watch_id: 1 }], missed: [] });
      ok(x.shown && x.lit === 1 && x.off === 0 && /^5of 6scares$/.test(x.ct) && x.em === 'The wait before it' && !x.cut.length, 'a count inside one film: its poster and "5 of 6" in the film font (' + x.ct + ')');
      x = await feed({ line: 'An ending held you in most of your films.', key: 'ending', stat: '3', unit: 'films', count: { n: 3, of: 4, what: 'films' }, evidence: [{ watch_id: 1 }, { watch_id: 2 }, { watch_id: 3 }], missed: [4, 2, 9] });
      ok(x.lit === 3 && x.off === 1 && x.cap === '3 of 4 films', 'a count across films: lit where it happened, faded where it did not, nothing for a Watch not on the Rack');
      x = await feed({ line: 'The move held you longest.', stat: '10', unit: 'minutes each', evidence: [{ watch_id: 2 }] });
      ok(x.shown && x.lit === 1 && x.cap === '10 minutes each' && !x.ct && !x.em, 'a line stored before the card existed keeps its number and words');
      x = await feed({ line: 'A <img src=x onerror=alert(1)> line', key: '<img', stat: '<b>1</b>', unit: 'x', evidence: [] });
      ok(x.imgs === 0 && x.line.includes('<img'), 'markup in a line stays text');
      x = await feed(null);
      ok(!x.shown, 'no line: no card');
      await feed({ line: 'Songs hold you.', count: { n: 2, of: 3, what: 'films' }, evidence: [{ watch_id: 1 }, { watch_id: 2 }], missed: [3] });
      await p.evaluate(() => document.getElementById('ins2').scrollIntoView({ block: 'center' }));
      await Promise.all([p.waitForURL(/house\.html#critique/, { timeout: 5000 }).catch(() => {}), p.tap('#ins2')]);
      ok(/house\.html#critique/.test(p.url()), 'one tap opens CritAIque (' + p.url().split('/').pop() + ')');
    }
    await c.close();
  }
  { const { c, p } = await open(1280, 0), m = await read(p); ok(!m.shown && m.oldSeen, 'laptops keep the older line'); await c.close(); }
  await b.close(); srv.close();
  console.log(fail ? fail + ' FAILED' : 'ALL PASS'); process.exit(fail ? 1 : 0);
})();
