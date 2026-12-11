// iOS: the V3 Profile sheet's "Open Scenapse on the web" and Sign out go through ScenapseApp.openExternal / signOut
// (app-early.js) to the app (WireRecorder.openExternal / signOut in WireBridge.swift). Real backend, mock native.
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const B='http://localhost:8000', APP='http://localhost:8790/';
let fails=0; function check(n,ok,x){ console.log((ok?'PASS ':'FAIL ')+n+(x!==undefined?'  '+JSON.stringify(x):'')); if(!ok) fails++; }
async function j(path, body, tok){ const r=await fetch(B+path,{method:'POST',headers:Object.assign({'Content-Type':'application/json'},tok?{Authorization:'Bearer '+tok}:{}),body:JSON.stringify(body||{})}); return {status:r.status, d:await r.json().catch(()=>null)}; }
(async()=>{
  const vn='prof'+Date.now()%100000; await j('/api/signup',{name:vn,viewer_name:vn,email:vn+'@x.io',password:'longenough'});
  const tok=(await j('/api/signin',{who:vn,password:'longenough',device:'phone'})).d.token;
  await j('/api/me/consent',{grants:{terms:true,age18:true,motion:true},surface:'ios'},tok);
  const b=await chromium.launch({args:['--no-sandbox']}), ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  await ctx.addInitScript(({tok,vn})=>{ if(window.top!==window) return;
    if(!sessionStorage.getItem('seed')){ sessionStorage.setItem('seed',1); localStorage.setItem('scenapse-app',JSON.stringify({server:'http://localhost:8000',token:tok,who:vn})); }
    function rec(m,a){ var c=JSON.parse(sessionStorage.getItem('calls')||'[]'); c.push([m,a||null]); sessionStorage.setItem('calls',JSON.stringify(c)); }
    window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'ios',Plugins:{WireRecorder:{status:()=>Promise.resolve({on:false}),addListener:()=>Promise.resolve({remove(){}}),
      openExternal:a=>{rec('openExternal',a);return Promise.resolve(null)}, signOut:()=>{rec('signOut');return Promise.resolve({waiting:0})}},
      WireSpeech:{addListener:()=>Promise.resolve({remove(){}})}}}; },{tok,vn});
  const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>{ if(!/Transition was aborted/.test(e.message)) errs.push(e.message); });
  await p.goto(APP+'room.html'); await p.waitForTimeout(3500);
  const api=await p.evaluate(()=>({o:typeof (window.ScenapseApp||{}).openExternal, s:typeof (window.ScenapseApp||{}).signOut, prof:!!window.ScenapseProfile}));
  check('ScenapseApp has openExternal and signOut', api.o==='function' && api.s==='function' && api.prof, api);
  const bad=await p.evaluate(()=>ScenapseApp.openExternal('javascript:alert(1)').then(()=>'opened',e=>e.message));
  check('openExternal refuses anything but https', bad==='Not a web address.', bad);
  await p.evaluate(()=>ScenapseApp.openExternal('https://scenapse.fly.dev/open#c=ABC'));
  let calls=await p.evaluate(()=>JSON.parse(sessionStorage.getItem('calls')||'[]'));
  check('https link goes to the app (Safari)', calls.some(c=>c[0]==='openExternal' && c[1].url==='https://scenapse.fly.dev/open#c=ABC'), calls);
  await p.evaluate(()=>ScenapseProfile.open()); await p.waitForTimeout(1500);
  check('Profile shows Open on the web and Sign out in the app', await p.isVisible('#pf-web') && await p.isVisible('#pf-out'));
  await p.screenshot({path:'/home/user/ios/check/flow/p1-profile.png'});
  const [link]=await Promise.all([p.waitForResponse(r=>/\/api\/me\/web-link$/.test(r.url())), p.click('#pf-web')]);
  const ld=await link.json().catch(()=>({}));
  check('web-link made for the sign-in', link.status()===200 && /\/open#c=/.test(ld.url||''), ld);
  await p.click('#pf-out'); await p.waitForURL(/app-welcome\.html#signin/,{timeout:8000}).catch(()=>{});
  const after=await p.evaluate(()=>({u:location.href, s:localStorage.getItem('scenapse-app'), w:sessionStorage.getItem('scenapse-web-token'), c:JSON.parse(sessionStorage.getItem('calls')||'[]').map(x=>x[0])}));
  check('Sign out: app told, token gone, back to sign-in', /app-welcome\.html#signin/.test(after.u) && !/token/.test(after.s||'') && !after.w && after.c.includes('signOut'), after);
  const dead=await fetch(B+'/api/devices/ping',{method:'POST',headers:{Authorization:'Bearer '+tok}});
  check('server ended the phone sign-in', dead.status===401, dead.status);
  check('no page errors', errs.length===0, errs);
  console.log(fails?fails+' FAILED':'ALL PASS'); await b.close(); process.exit(fails?1:0);
})();
