// The layout floor: measurements no page may fall under, checked on every publish.
// Pages: landing, Room, House, Cassette, signed out with the sample data, as a new visitor sees them.
// Sizes: 360, 390 and 430 wide (phones), 844 x 390 (a phone on its side), 600 and 840 (tablets), 1200 (laptop).
// Lights Off at every size, Lights On at 390 and 1200. Every page is measured over its whole length.
// Limits:
//   tap    every tappable thing can be hit across 44 x 44 on touch sizes. The hit area is found by probing outward
//          from the control's centre, so an invisible extension counts and a neighbour lying over it does not
//   text   no rendered text under 13
//   wide   no page wider than its screen
//   cut    no text cut by its own box
//   and one more pass on the phone sizes with text at 125%, the largest the Android app applies
//   (MainActivity.MAX_TEXT_ZOOM), for wide and cut only.
// Text inside a figure is read at the size it is drawn, not the size it is written at.
// Two lists sit beside this file:
//   layout-floor.allow.json   things under a limit on purpose. Never reported.
//   layout-floor.known.json   faults known at the last accepted run. Listed, but they do not fail the run.
// The run fails only on a fault that is in neither list, so a publish is stopped by what it broke, not by old debt.
// A new fault is measured a second time before it fails the run, so a page caught mid-scroll does not stop a release.
// When a known fault is fixed, or a new one is accepted, write the list again with --write-known and commit it.
// Run:  node layout-floor.test.js [web folder] [--report out.md] [--write-known] [--only room] [--shots dir] [--css file]
// Needs Node and Playwright with Chromium. Serves the folder itself; no backend.
const pw = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');

const args = process.argv.slice(2), flag = n => args.includes(n), val = n => { const i = args.indexOf(n); return i < 0 ? null : args[i + 1]; };
const WEB = path.resolve(args.find((a, i) => !a.startsWith('--') && !(i && args[i - 1].startsWith('--') && !['--write-known'].includes(args[i - 1]))) || path.join(__dirname, '../../web'));
const ALLOW_FILE = path.join(__dirname, 'layout-floor.allow.json'), BASE_FILE = path.join(__dirname, 'layout-floor.known.json');
const TAP = 44, TEXT = 13, PORT = 8818, B = 'http://127.0.0.1:' + PORT;

const PAGES = [['landing', '/index.html'], ['room', '/room.html'], ['house', '/house.html'], ['cassette', '/cassette.html']];
// [width, height, name, touch, lights on too]
const SIZES = [[360, 780, '360', true, false], [390, 844, '390', true, true], [430, 932, '430', true, false], [844, 390, '844x390', true, false],
  [600, 960, '600', true, false], [840, 1120, '840', true, false], [1200, 800, '1200', false, true]];
const LARGE = [[360, 780, '360'], [390, 844, '390'], [430, 932, '430']];

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.webm': 'video/webm' };
const server = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  const f = path.join(WEB, p);
  if (!f.startsWith(WEB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(f).pipe(r);
});

// Runs in the page. Returns every fault found on it.
async function measure(o) {
  const out = [], sleep = ms => new Promise(r => setTimeout(r, ms));
  const clean = s => (s || '').replace(/\s+/g, ' ').trim();
  const shown = e => { if (!e.isConnected) return false; const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false;
    for (let n = e; n && n.nodeType === 1; n = n.parentElement) { const s = getComputedStyle(n); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity < 0.05) return false; } return true; };
  // a name a person would recognise, steady from run to run
  const name = e => { const t = clean(e.getAttribute('aria-label') || e.getAttribute('title') || e.innerText || e.value || e.getAttribute('alt') || '').slice(0, 48);
    const id = e.id ? '#' + e.id : '', c = typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).filter(x => !/^(on|is-|act|sel|cur|open|lit|show)/.test(x)).slice(0, 2).join('.') : '';
    return (t ? '"' + t + '" ' : '') + e.tagName.toLowerCase() + id + (id ? '' : c); };
  const where = e => { for (let n = e; n && n.nodeType === 1; n = n.parentElement) { if (n.id && n !== e) return '#' + n.id; if (/^(HEADER|NAV|FOOTER|MAIN|SECTION|DIALOG)$/.test(n.tagName) && n !== e) return n.tagName.toLowerCase() + (typeof n.className === 'string' && n.className ? '.' + n.className.trim().split(/\s+/)[0] : ''); } return 'page'; };

  // walk the whole page once so lazy parts draw
  const H = () => Math.max(document.documentElement.scrollHeight, document.body.scrollHeight);
  for (let y = 0; y < H(); y += innerHeight * 0.8) { scrollTo(0, y); await sleep(60); } scrollTo(0, 0); await sleep(120);

  // wide
  const sw = document.documentElement.scrollWidth;
  if (sw > innerWidth + 1) out.push({ kind: 'wide', what: 'page', where: 'page', is: sw + ' on a ' + innerWidth + ' screen' });

  // cut: a box that hides part of its own words
  for (const e of document.querySelectorAll('body *')) {
    if (!shown(e) || ![...e.childNodes].some(n => n.nodeType === 3 && n.nodeValue.trim().length > 1)) continue;
    const s = getComputedStyle(e); if (!/hidden|clip/.test(s.overflowX + s.overflowY) && s.textOverflow !== 'ellipsis' && !+s.webkitLineClamp) continue;
    const dx = e.scrollWidth - e.clientWidth, dy = e.scrollHeight - e.clientHeight;
    if (dx > 1 || dy > 3) out.push({ kind: 'cut', what: name(e), where: where(e), is: (dx > 1 ? dx + ' across' : dy + ' down') + ' hidden' });
  }

  // text: every run of words, at the size it is drawn
  if (o.text) { const seen = new Set(), w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode());) { const t = clean(n.nodeValue), p = n.parentElement; if (t.length < 2 || !p || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|TITLE|OPTION)$/.test(p.tagName) || p.closest('svg [aria-hidden="true"],[aria-hidden="true"] svg')) continue;
      if (!shown(p)) continue; const g = document.createRange(); g.selectNodeContents(n); const r = g.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
      let fs = parseFloat(getComputedStyle(p).fontSize); if (p.getScreenCTM && p.ownerSVGElement) { const m = p.getScreenCTM(); fs = +(fs * Math.hypot(m.a, m.b)).toFixed(1); } if (!(fs < o.TEXT - 0.01)) continue;
      const k = t.slice(0, 40) + '|' + fs; if (seen.has(k)) continue; seen.add(k);
      out.push({ kind: 'text', what: '"' + t.slice(0, 40) + '"', where: where(p), is: +fs.toFixed(1) }); } }

  // tap: probe outward from the centre of every tappable thing
  if (o.tap) { const sel = 'a[href],button,input:not([type=hidden]),select,textarea,summary,label[for],[role=button],[role=tab],[role=switch],[role=link],[role=menuitem],[role=checkbox],[role=radio],[onclick],[tabindex]:not([tabindex="-1"])';
    const all = [...document.querySelectorAll(sel)].filter(e => shown(e) && !e.disabled && getComputedStyle(e).pointerEvents !== 'none');
    const seen = new Set(), done = new Set();
    const nested = e => all.some(a => a !== e && a.contains(e) && a.tagName !== 'LABEL' && !/^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName) && e.getAttribute('tabindex') !== null && !e.matches('a[href],button,[role],[onclick]'));
    const probe = (e, last) => {
      const r = e.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      if (cx < 0 || cy < 0 || cx >= innerWidth || cy >= innerHeight) return false;      // not on screen here: try again further down
      if (!last && r.height <= innerHeight - 8 && (r.top < 4 || r.bottom > innerHeight - 4)) return false;   // half off the screen's edge here: a finger would scroll first
      for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) { if (a.scrollWidth > a.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(a).overflowX)) { const q = a.getBoundingClientRect(); if (r.left < q.left - 1 || r.right > q.right + 1) return false; break; } }   // half out of a row that scrolls sideways: measured once it is brought in
      const mine = (x, y) => { if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return false; const t = document.elementFromPoint(x, y); if (!t) return false;
        if (t === e || e.contains(t)) return true; const l = t.closest('label'); return !!(l && (l.control === e || l.contains(e))); };
      if (!mine(cx, cy) && !last) return false;   // under a bar that stays put while the page moves: judged once it is brought to the middle
      done.add(e);
      if (!mine(cx, cy)) { const t = document.elementFromPoint(cx, cy); out.push({ kind: 'covered', what: name(e), where: where(e), is: 'under ' + (t ? name(t) : 'nothing') }); return true; }   // covered at its centre: something else owns that spot, not a size fault
      const reach = (dx, dy) => { let d = 0; while (d < 40 && mine(cx + dx * (d + 1), cy + dy * (d + 1))) d++; return d; };
      const wHit = reach(-1, 0) + reach(1, 0) + 1, hHit = reach(0, -1) + reach(0, 1) + 1;
      if (wHit >= o.TAP && hHit >= o.TAP) return true;
      const nm = name(e), k = nm + '|' + where(e); if (seen.has(k)) return true; seen.add(k);
      out.push({ kind: 'tap', what: nm, where: where(e), is: wHit + ' x ' + hHit, drawn: Math.round(r.width) + ' x ' + Math.round(r.height) }); return true; };
    // down the page in steps, so a bar that shows only once the page has moved is measured where it shows
    for (let y = 0; y < H(); y += Math.max(120, innerHeight - 200)) { scrollTo(0, y); await sleep(80);
      for (const e of document.querySelectorAll(sel)) { if (done.has(e) || !shown(e) || e.disabled || getComputedStyle(e).pointerEvents === 'none') continue; if (!all.includes(e)) all.push(e); if (!nested(e)) probe(e); } }
    // what is left sits off to the side in a row that scrolls: bring each one in
    for (const e of all) { if (done.has(e) || nested(e) || !shown(e)) continue; e.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); await sleep(60); probe(e, true); }
    scrollTo(0, 0); }
  return out;
}

const load = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return []; } };
const key = f => [f.page, f.kind, f.what, f.where].join(' | ');

(async () => {
  await new Promise(r => server.listen(PORT, '127.0.0.1', r));
  const only = val('--only'), shots = val('--shots'); if (shots) fs.mkdirSync(shots, { recursive: true });
  const b = await pw.chromium.launch(), found = new Map(), errors = [];
  const add = (page, size, list) => { for (const f of list) { f.page = page; const k = key(f), g = found.get(k);
    if (g) { g.at.push(size); if (f.kind === 'tap' && f.is !== g.is && !g.also.includes(f.is)) g.also.push(f.is); } else { f.at = [size]; f.also = []; found.set(k, f); } } };
  const open = async (url, w, h, touch, lights, large) => {
    const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, reducedMotion: 'reduce' });
    await c.route('**/api/**', q => q.fulfill({ status: 401, contentType: 'application/json', body: '{"detail":"signed out"}' }));
    await c.addInitScript(([lights, large]) => { try { localStorage.setItem('scenapse-lights', lights ? '1' : '0'); } catch (e) {}
      if (large) { const put = () => { const s = document.createElement('style'); s.textContent = 'html{-webkit-text-size-adjust:125%!important;text-size-adjust:125%!important}'; document.documentElement.appendChild(s); };
        if (document.documentElement) put(); else new MutationObserver((m, ob) => { if (document.documentElement) { ob.disconnect(); put(); } }).observe(document, { childList: true }); } }, [lights, large]);
    const p = await c.newPage(); await p.goto(B + url, { waitUntil: 'load' }); if (val('--css')) await p.addStyleTag({ content: fs.readFileSync(val('--css'), 'utf8') }); await p.waitForTimeout(2500); return [c, p];
  };
  const run = async pages => { for (const [page, url] of PAGES) { if (!pages.includes(page)) continue;
    for (const [w, h, size, touch, both] of SIZES) for (const lights of both ? [false, true] : [false]) {
      const tag = size + (lights ? ' lights on' : ''); const [c, p] = await open(url, w, h, touch, lights, false);
      try { add(page, tag, await p.evaluate(measure, { tap: touch, text: true, TAP, TEXT })); if (shots) await p.screenshot({ path: path.join(shots, page + '-' + tag.replace(/ /g, '-') + '.png') }); }
      catch (e) { errors.push(page + ' at ' + tag + ': ' + e.message.split('\n')[0]); } await c.close(); }
    for (const [w, h, size] of LARGE) { const tag = size + ' text 125%'; const [c, p] = await open(url, w, h, true, false, true);
      try { add(page, tag, (await p.evaluate(measure, { tap: false, text: false, TAP, TEXT })).map(f => (f.large = true, f))); if (shots) await p.screenshot({ path: path.join(shots, page + '-' + size + '-large.png') }); }
      catch (e) { errors.push(page + ' at ' + tag + ': ' + e.message.split('\n')[0]); } await c.close(); }
    console.log('measured ' + page);
  } };
  await run(PAGES.map(x => x[0]).filter(x => !only || only === x));

  const allow = load(ALLOW_FILE), base = new Set(load(BASE_FILE).map(x => x.key));
  const allowed = f => allow.find(a => (!a.page || a.page === f.page) && (!a.kind || a.kind === f.kind) && (!a.what || f.what.includes(a.what)) && (!a.where || f.where === a.where));
  const all = [...found.values()], quiet = all.filter(allowed), live = all.filter(f => !allowed(f));
  if (flag('--write-known')) { fs.writeFileSync(BASE_FILE, JSON.stringify(live.map(f => ({ key: key(f), is: f.is, at: f.at })), null, 1) + '\n'); console.log('known list written: ' + live.length + ' known faults'); }
  const seen = new Set(all.map(key)), gone = [...base].filter(k => !seen.has(k));
  let fresh = flag('--write-known') ? [] : live.filter(f => !base.has(key(f)));
  if (fresh.length || errors.length) { // measure those pages once more: only what shows both times counts
    const again = [...new Set(fresh.map(f => f.page).concat(errors.map(e => e.split(' at ')[0])))], firstErr = new Set(errors);
    console.log('measuring again: ' + again.join(', ')); found.clear(); errors.length = 0; await run(again);
    fresh = fresh.filter(f => found.has(key(f)));
    for (let i = errors.length; i--;) if (!firstErr.has(errors[i])) errors.splice(i, 1);
  }
  await b.close(); server.close();
  const known = live.filter(f => !fresh.includes(f));

  const line = f => '| ' + [f.page, f.kind, f.what.replace(/\|/g, '/'), f.where, f.kind === 'tap' ? f.is + (f.also.length ? ' (also ' + f.also.join(', ') + ')' : '') + ', drawn ' + f.drawn : f.is, f.at.join(', ')].join(' | ') + ' |';
  const table = l => l.length ? '| Page | Limit | What | Where | Measured | Sizes |\n|---|---|---|---|---|---|\n' + l.map(line).join('\n') + '\n' : 'None.\n';
  const version = (() => { try { return (fs.readFileSync(path.join(WEB, 'index.html'), 'utf8').match(/scenapse-build" content="V3 seq (\d+)/) || [])[1] || '?'; } catch (e) { return '?'; } })();
  const md = '# Layout floor: latest run\n\nSite seq ' + version + ', measured ' + new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC. Limits: tap ' + TAP + ' x ' + TAP + ' on touch sizes, text ' + TEXT + ', no page wider than its screen, no cut text, and phones again at 125% text.\n\n' +
    '**' + fresh.length + ' new, ' + known.length + ' known, ' + gone.length + ' fixed since the last accepted run, ' + quiet.length + ' allowed on purpose.**\n\n' +
    '## New since the last accepted run\n\n' + table(fresh) + '\n## Known, still open\n\n' + table(known) + '\n## Fixed since the last accepted run\n\n' + (gone.length ? gone.map(k => '- ' + k).join('\n') + '\n' : 'None.\n') +
    '\n## Allowed on purpose\n\n' + table(quiet) + (errors.length ? '\n## Could not measure\n\n' + errors.map(e => '- ' + e).join('\n') + '\n' : '');
  if (val('--report')) fs.writeFileSync(val('--report'), md);
  for (const f of fresh) console.log('FAIL new: ' + key(f) + ' = ' + f.is + ' at ' + f.at.join(', '));
  for (const e of errors) console.log('FAIL could not measure ' + e);
  console.log(fresh.length + ' new, ' + known.length + ' known, ' + gone.length + ' fixed, ' + quiet.length + ' allowed');
  const bad = fresh.length + errors.length; console.log(bad ? bad + ' FAILED' : 'ALL PASS'); process.exit(bad ? 1 : 0);
})();
