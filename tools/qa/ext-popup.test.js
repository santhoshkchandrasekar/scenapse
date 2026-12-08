// Regression tests for the extension popup (rendered in Chromium with a stubbed chrome API).
// Run: node ext-popup.test.js <path-to-extension-folder>      exit 0 = all pass
// 1. The status line (Ready to WIRE, Phone recording, Phone not recording yet...) is never cut with "...".
// 2. The popup is never taller than 600 px, Chrome's limit, so the page itself never scrolls.
const path=require('path'),fs=require('fs'),http=require('http');
let pw;try{pw=require('playwright')}catch(e){pw=require(path.join(process.env.PW_DIR||'/home/user/qa/harness','node_modules/playwright'))}
const ROOT=path.resolve(process.argv[2]||'.');
const T={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',svg:'image/svg+xml',woff2:'font/woff2',webm:'video/webm'};
(async()=>{const srv=await new Promise(res=>{const s=http.createServer((q,r)=>{const f=path.join(ROOT,decodeURIComponent(q.url.split('?')[0]));if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[f.split('.').pop()]||'application/octet-stream'});fs.createReadStream(f).pipe(r)});s.listen(0,()=>res(s))});
const b=await pw.chromium.launch();let fail=0;
const sc={ready:{},live:{live:1,longTitle:1,longName:1,go:{release:false,total:5,armed:[1,2]},splice:{members:[1,2,3,4,5]}},wait:{live:1,norec:1},nophone:{nophone:1,lights:1},offline:{offline:1}};
for(const [k,v] of Object.entries(sc)){const pg=await b.newPage({viewport:{width:400,height:600}});await pg.addInitScript(s=>{window.__SC=s},v);await pg.addInitScript({path:path.join(__dirname,'ext-popup-stub.js')});
 await pg.goto('http://localhost:'+srv.address().port+'/popup/popup.html');await pg.waitForTimeout(1000);await pg.evaluate(()=>document.fonts.ready);
 const r=await pg.evaluate(()=>{const t=document.getElementById('rT');return {text:t.textContent,cut:t.scrollWidth>t.clientWidth+1||(getComputedStyle(t).overflowY!=='visible'&&t.scrollHeight>t.clientHeight+3),docH:document.documentElement.scrollHeight}});
 const p1=!r.cut,p2=r.docH<=600;if(!p1||!p2)fail++;
 console.log((p1?'PASS':'FAIL')+'  status "'+r.text+'" shown in full ('+k+')');console.log((p2?'PASS':'FAIL')+'  popup height '+r.docH+' px, limit 600 ('+k+')');await pg.close()}
await b.close();srv.close();console.log(fail?'\n'+fail+' state(s) failed':'\nall pass');process.exit(fail?1:0)})();
