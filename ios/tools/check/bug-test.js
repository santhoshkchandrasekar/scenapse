// iOS "Report a bug": the row in Settings and after a Watch open the shared sheet, which carries the app's
// scBugInfo (model, iOS, build) and posts to /api/feedback with a picked screenshot.
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const B='http://localhost:8000', APP='http://localhost:8790/';
let fails=0; function check(n,ok,x){ console.log((ok?'PASS ':'FAIL ')+n+(x!==undefined?'  '+JSON.stringify(x):'')); if(!ok) fails++; }
async function j(path, body, tok){ const r=await fetch(B+path,{method:body?'POST':'GET',headers:Object.assign({'Content-Type':'application/json'},tok?{Authorization:'Bearer '+tok}:{}),body:body?JSON.stringify(body):undefined}); return r.json(); }
(async()=>{
  const vn='bug'+Date.now()%100000; await j('/api/signup',{name:vn,viewer_name:vn,email:vn+'@x.io',password:'longenough'});
  const tok=(await j('/api/signin',{who:vn,password:'longenough',device:'phone'})).token;
  await j('/api/me/consent',{grants:{terms:true,age18:true,motion:true},surface:'ios'},tok);
  const b=await chromium.launch({args:['--no-sandbox']}), ctx=await b.newContext({viewport:{width:390,height:844}});
  await ctx.addInitScript(({tok,vn})=>{ if(window.top!==window) return;
    // what WebShell.bugInfoScript() puts in every app page
    window.scBugInfo=Object.assign({device:'iPhone (iPhone17,1)',os:'iOS 26.1',version:'app 1.0 (1), screens V3 2026-12-08 5470378d',surface:'ios'},window.scBugInfo||{});
    localStorage.setItem('scenapse-app',JSON.stringify({server:'http://localhost:8000',token:tok,who:vn}));
    window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'ios',Plugins:{WireRecorder:{status:()=>Promise.resolve({on:false}),batteryStatus:()=>Promise.resolve({level:80}),bodySources:()=>Promise.resolve({watch:{}}),takeLaunchLink:()=>Promise.resolve({url:''}),setConsent:()=>Promise.resolve(null),addListener:()=>Promise.resolve({remove(){}})},WireSpeech:{addListener:()=>Promise.resolve({remove(){}})}}}; },{tok,vn});
  const p=await ctx.newPage(); p.on('pageerror',e=>{console.log('PAGEERR',e.message);fails++;});
  await p.goto(APP+'app-record.html'); await p.waitForTimeout(1500);
  await p.click('.setrow[data-bug]'); await p.waitForTimeout(500);
  check('Settings row opens the bug sheet', await p.isVisible('#bug-t'));
  check('Settings rows still open server pages, bug row does not navigate', p.url().endsWith('app-record.html'));
  await p.screenshot({path:'/home/user/ios/check/flow/b1-sheet.png'});
  const shown=await p.textContent('.bug-sh'); check('sheet shows iPhone model, iOS and build', /iPhone17,1/.test(shown) && /iOS 26\.1/.test(shown) && /screens V3/.test(shown) && /builder/.test(shown), shown.slice(0,300));
  await p.fill('#bug-t','The pulse pill stayed on Waiting');
  await p.setInputFiles('#bug-f','/home/user/ios/check/flow/c1-consent.png'); await p.waitForTimeout(1200);
  check('screenshot attached', !(await p.isHidden('#bug-th')));
  const [resp]=await Promise.all([p.waitForResponse(r=>/\/api\/feedback$/.test(r.url())), p.click('#bug-go')]);
  const body=JSON.parse(resp.request().postData()||'{}');
  check('report posted', resp.status()===200, resp.status());
  check('report carries surface ios, device, os, version, screenshot, page', body.surface==='ios' && /iPhone17,1/.test(body.device) && body.os==='iOS 26.1' && /app 1\.0/.test(body.version) && /^data:image\/jpeg/.test(body.screenshot||'') && body.page==="settings", {surface:body.surface,device:body.device,os:body.os,version:body.version,page:body.page,shot:(body.screenshot||'').length});
  check('signed in with the phone token', resp.request().headers()['authorization']==='Bearer '+tok);
  await p.waitForTimeout(500); check('Sent. Thank you.', /Sent/.test(await p.textContent('.bug-sh')));
  await p.click('#bug-ok');
  console.log(fails?fails+' FAILED':'ALL PASS'); await b.close(); process.exit(fails?1:0);
})();
