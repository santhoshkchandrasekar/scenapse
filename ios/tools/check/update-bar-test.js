// iOS "Update available" (app-early.js, last block): the server's /api/app/latest and /app-bundle/ios/manifest.txt
// are answered here (Playwright routes), the app build comes from a mock WireRecorder.appInfo.
// Checks: behind -> bar with Get it opening /get/ios; same build -> no bar; min_native above the app -> bar;
// X hides it for a day; never on app-record; a 404 shows nothing.
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const APP='http://localhost:8790/', SRV='https://scenapse.fly.dev';
let fails=0; function check(n,ok,x){ console.log((ok?'PASS ':'FAIL ')+n+(x!==undefined?'  '+JSON.stringify(x):'')); if(!ok) fails++; }
async function run(b, o){
  const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'});
  // the catch-all first: Playwright tries the routes added last first
  await ctx.route(SRV+'/**', r=> r.fulfill({status:404,headers:{'Access-Control-Allow-Origin':'*'},body:''}));
  await ctx.route(SRV+'/api/app/latest', r=> o.latest===404 ? r.fulfill({status:404,body:'no'}) : r.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify(o.latest)}));
  await ctx.route(SRV+'/app-bundle/ios/manifest.txt', r=> r.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'*'},body:'scenapse-bundle 1 1796884999 '+(o.need||1)+'\nabc 1 index.html\n'}));
  await ctx.addInitScript((o)=>{ if(window.top!==window) return;
    localStorage.setItem('scenapse-app',JSON.stringify(Object.assign({server:'https://scenapse.fly.dev',who:'x'},o.page?{token:'t'}:{})));
    if(o.later) localStorage.setItem('scenapse-update',JSON.stringify({later:Date.now()+3600e3}));
    window.__opened=[];
    window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'ios',Plugins:{WireRecorder:{status:()=>Promise.resolve({on:false}),addListener:()=>Promise.resolve({remove(){}}),
      appInfo:()=>Promise.resolve({versionCode:2026121007,versionName:'1.0',nativeLevel:1}), openExternal:a=>{window.__opened.push(a.url);return Promise.resolve(null)}},
      WireSpeech:{addListener:()=>Promise.resolve({remove(){}})}}}; }, o);
  const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>{ if(!/Transition was aborted/.test(e.message)) errs.push(e.message); });
  await p.goto(APP+(o.page||'room.html')); await p.waitForTimeout(3500);
  const bar=await p.evaluate(()=>{ const b=document.getElementById('sc-upd'); return b?b.innerText.replace(/\s+/g,' '):null; });
  let opened=null, after=null;
  if(bar && o.tap){ await p.tap('#sc-upd button'); await p.waitForTimeout(300); opened=await p.evaluate(()=>window.__opened); }
  if(bar && o.dismiss){ await p.tap('#sc-upd button[aria-label=Dismiss]'); await p.waitForTimeout(300); after=await p.evaluate(()=>({gone:!document.getElementById('sc-upd'), later:(JSON.parse(localStorage.getItem('scenapse-update')||'{}').later||0)-Date.now()})); }
  const url=p.url(); await ctx.close(); return {bar, opened, after, errs, url};
}
(async()=>{ const b=await chromium.launch({args:['--no-sandbox']});
  let r=await run(b,{latest:{ios:{build:2026121109,version:'2026.12.11',url:'/get/ios'}}, tap:true});
  check('a newer build on the server shows the bar', r.bar && /Update available/.test(r.bar) && /A newer Scenapse app is out/.test(r.bar), r.bar);
  check('Get it opens /get/ios in Safari', r.opened && r.opened[0]===SRV+'/get/ios', r.opened);
  check('no page errors', r.errs.length===0, r.errs);
  r=await run(b,{latest:{ios:{build:2026121007}}});
  check('the same build shows nothing', !r.bar, r.bar);
  r=await run(b,{latest:{ios:{build:2026121007}}, need:2});
  check('screens that need newer native code show the bar', !!r.bar, r.bar);
  r=await run(b,{latest:404});
  check('an older server (404) shows nothing', !r.bar, r.bar);
  r=await run(b,{latest:{ios:{build:2026121109}}, dismiss:true});
  check('X hides it for a day', r.after && r.after.gone && r.after.later>23*3600e3, r.after);
  r=await run(b,{latest:{ios:{build:2026121109}}, later:true});
  check('and it stays hidden meanwhile', !r.bar, r.bar);
  r=await run(b,{latest:{ios:{build:2026121109}}, page:'app-record.html'});
  check('never over the recorder', /app-record/.test(r.url) && !r.bar, {bar:r.bar, url:r.url});
  console.log(fails?fails+' FAILED':'ALL PASS'); await b.close(); process.exit(fails?1:0); })();
