// iOS consumer-ready test: consent step before the first WIRE up, pulse choice reaching the recorder, Settings rows,
// consent_needed from the recorder, and the 401 path. Real backend with SCENAPSE_REQUIRE_CONSENT=1 (rerun-be-consent.sh),
// www from proj/Scenapse/www on :8790, mock of WireBridge.swift's WireRecorder.
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const B='http://localhost:8000', APP='http://localhost:8790/', OUT='/home/user/ios/check/flow/';
async function j(path, body, tok, method){ const r=await fetch(B+path,{method:method||(body?'POST':'GET'),headers:Object.assign({'Content-Type':'application/json'},tok?{Authorization:'Bearer '+tok}:{}),body:body?JSON.stringify(body):undefined}); const t=await r.text(); if(!r.ok) throw new Error(path+' '+r.status+' '+t); return t?JSON.parse(t):null; }
async function person(vn){ const pw='longenough'; await j('/api/signup',{name:vn,viewer_name:vn,email:vn+'@x.io',password:pw}).catch(e=>console.log('signup',e.message));
  return {phone:(await j('/api/signin',{who:vn,password:pw,device:'phone'})).token, vn}; }
const MOCK = `(function(){ if(window.top!==window) return; var L={}, st={on:false,armed:false,rows:0,sent:0,pending:0,elapsedMs:0,pausedMs:0};
 window.__calls=[]; function emit(e,d){(L[e]||[]).forEach(function(f){f(d)})}
 function pub(){ var o=Object.assign({},st); emit('status',o); return o; }
 function rec(m,a){ window.__calls.push([m,a||null]); try{ sessionStorage.setItem('calls', JSON.stringify((JSON.parse(sessionStorage.getItem('calls')||'[]')).concat([[m,a||null]]))); }catch(e){} }
 var R={ start:function(o){rec('start',o);st.on=true;return Promise.resolve(pub())}, stop:function(){rec('stop');st.on=false;return Promise.resolve(pub())},
  status:function(){return Promise.resolve(Object.assign({},st))}, armKnock:function(){return Promise.resolve(null)}, disarmKnock:function(){return Promise.resolve(null)},
  setArmed:function(){return Promise.resolve(null)}, takeLaunchLink:function(){return Promise.resolve({url:''})}, knockLog:function(){return Promise.resolve({text:''})}, shareKnockLog:function(){return Promise.resolve(null)},
  batteryStatus:function(){return Promise.resolve({level:80})}, bodySources:function(){return Promise.resolve({hrName:'',headTracker:false,headTrackerSupported:true,watch:{paired:true,installed:true,live:false}})},
  scanHeartRate:function(){rec('scanHeartRate');return Promise.resolve({devices:[]})}, forgetHeartRate:function(){return Promise.resolve(null)},
  setConsent:function(a){rec('setConsent',a);return Promise.resolve(null)}, signedOut:function(){rec('signedOut');st.on=false;return Promise.resolve(null)},
  postAlert:function(){return Promise.resolve({posted:false})},
  addListener:function(e,f){(L[e]=L[e]||[]).push(f);return Promise.resolve({remove:function(){}})} };
 window.__set=function(o){ Object.assign(st,o); pub(); };
 window.Capacitor={isNativePlatform:function(){return true},getPlatform:function(){return 'ios'},Plugins:{WireRecorder:R,WireSpeech:{available:function(){return Promise.resolve({available:false})},addListener:function(){return Promise.resolve({remove:function(){}})}}}}; })();`;
const vis = p => p.evaluate(()=>[...document.querySelectorAll('section')].filter(s=>!s.hidden).map(s=>s.id).join());
const calls = p => p.evaluate(()=>JSON.parse(sessionStorage.getItem('calls')||'[]'));
let fails=0; function check(name, ok, extra){ console.log((ok?'PASS ':'FAIL ')+name+(extra!==undefined?'  '+JSON.stringify(extra):'')); if(!ok) fails++; }
(async()=>{
  const t=Date.now()%100000, b=await chromium.launch({args:['--no-sandbox']});
  async function phone(p){ const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2});
    await ctx.addInitScript(({tok,who,mock})=>{ if(window.top!==window) return; if(location.port==='8790'&&!sessionStorage.getItem('seed')){sessionStorage.setItem('seed',1);localStorage.setItem('scenapse-app',JSON.stringify({server:'http://localhost:8000',token:tok,who:who}));} if(location.port==='8790') eval(mock); },{tok:p.phone,who:p.vn,mock:MOCK});
    const pg=await ctx.newPage(); pg.on('pageerror',e=>{console.log('PAGEERR '+e.message); fails++;}); await pg.goto(APP+'app-record.html'); await pg.waitForTimeout(1500); return pg; }
  // A: the consent step before the first WIRE up
  const a=await person('cona'+t), A=await phone(a);
  check('signed-in viewer lands on Ready', await vis(A)==='vReady');
  await A.click('#arm'); await A.waitForTimeout(1200);
  const boxes=await A.$$eval('#cBoxes input',x=>x.map(i=>i.dataset.k+':'+i.checked));
  check('WIRE up shows the consent step first, nothing pre-ticked', await vis(A)==='vConsent' && boxes.length>=4 && boxes.every(x=>/:false$/.test(x)), boxes);
  check('Continue waits for the needed boxes', await A.isDisabled('#cGo'));
  await A.screenshot({path:OUT+'c1-consent.png', fullPage:true});
  for (const k of ['terms','age18']) await A.check('#cBoxes input[data-k="'+k+'"]');
  check('still waiting without motion', await A.isDisabled('#cGo'));
  await A.check('#cBoxes input[data-k="motion"]');
  check('Continue opens with terms, age and motion', !(await A.isDisabled('#cGo')));
  await A.click('#cGo'); await A.waitForTimeout(1500);
  let c=await calls(A);
  const st=c.find(x=>x[0]==='start'), sc=c.find(x=>x[0]==='setConsent');
  check('recorder starts after consent, pulse off', !!st && st[1].pulse===false, st);
  check('pulse choice handed to the app', !!sc && sc[1].pulse===false, sc);
  const srv=await j('/api/me/consent',null,a.phone);
  check('server has the grants, surface ios', srv.complete && srv.grants.motion && !srv.grants.pulse, srv.grants);
  check('back on Ready after Continue', await vis(A)==='vReady');
  // B: strap needs pulse consent first
  await A.evaluate(()=>window.__set({on:false})); await A.waitForTimeout(400);
  if (await vis(A)==='vDone') await A.click('#again');
  await A.click('#hrBtn'); await A.waitForTimeout(800);
  c=await calls(A);
  check('strap Add says pulse is off, no Bluetooth scan', /Pulse is off/.test(await A.textContent('#hrList')) && !c.some(x=>x[0]==='scanHeartRate'));
  await A.screenshot({path:OUT+'c2-ready-settings.png', fullPage:true});
  // C: Settings rows
  const rows=await A.$$eval('.setrow[data-go]',x=>x.map(r=>r.dataset.go));
  check('Settings rows', JSON.stringify(rows)===JSON.stringify(['/account','/privacy','/terms','/support?surface=ios']), rows);
  await A.click('.setrow[data-go="/account"]'); await A.waitForURL(/\/account/,{timeout:8000}).catch(()=>{}); await A.waitForTimeout(800);
  const acc=await A.evaluate(()=>({u:location.href, wt:(sessionStorage.getItem('scenapse-web-token')||'').length}));
  check('Account and data opens /account?app=ios signed in, token out of the address', /\/account\?app=ios$/.test(acc.u) && acc.wt>=20, acc);
  // D: the recorder reports chunks held for consent
  const d=await person('conb'+t), D=await phone(d);
  await D.evaluate(()=>window.__set({on:false, consentNeeded:true})); await D.waitForTimeout(1500);
  check('consent_needed from the recorder shows the step with the kept note', await vis(D)==='vConsent' && /kept on this iPhone/.test(await D.textContent('#cErr')), await D.textContent('#cErr'));
  // E: 401 on the page's poll (token revoked)
  const e=await person('cone'+t), E=await phone(e);
  await j('/api/signout',{},e.phone);
  await E.waitForURL(/app-welcome\.html#signin/,{timeout:8000}).catch(()=>{});
  const left=await E.evaluate(()=>({u:location.href, s:localStorage.getItem('scenapse-app'), c:JSON.parse(sessionStorage.getItem('calls')||'[]').map(x=>x[0])}));
  check('401 on the poll: recorder told, token gone, sign-in shown', /app-welcome\.html#signin/.test(left.u) && !/token/.test(left.s||'') && left.c.includes('signedOut'), left);
  // F: 401 seen by the native recorder's ping
  const f=await person('conf'+t), F=await phone(f);
  await F.evaluate(()=>window.__set({on:false, signedOut:true}));
  await F.waitForURL(/app-welcome\.html#signin/,{timeout:6000}).catch(()=>{});
  check('signedOut from the recorder goes to sign-in', /app-welcome\.html#signin/.test(F.url()), F.url());
  console.log(fails? fails+' FAILED' : 'ALL PASS'); await b.close(); process.exit(fails?1:0);
})();
