// iOS: Your Room's "Seen before" (V3 seq 121, shared/history.js) in the app setup: signed in through the app's web token,
// the add key opens the file picker from a real tap, an IMDb ratings CSV is read on the device and saved to the server.
// Real backend on :8000 (check/rerun-be.sh), app www on :8790, mock native.
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const fs = require('fs');
const B='http://localhost:8000', APP='http://localhost:8790/';
let fails=0; function check(n,ok,x){ console.log((ok?'PASS ':'FAIL ')+n+(x!==undefined?'  '+JSON.stringify(x):'')); if(!ok) fails++; }
async function j(path, body, tok, method){ const r=await fetch(B+path,{method:method||'POST',headers:Object.assign({'Content-Type':'application/json'},tok?{Authorization:'Bearer '+tok}:{}),body:method==='GET'?undefined:JSON.stringify(body||{})}); return {status:r.status, d:await r.json().catch(()=>null)}; }
(async()=>{
  const vn='hist'+Date.now()%100000; await j('/api/signup',{name:vn,viewer_name:vn,email:vn+'@x.io',password:'longenough'});
  const tok=(await j('/api/signin',{who:vn,password:'longenough',device:'phone'})).d.token;
  await j('/api/me/consent',{grants:{terms:true,age18:true,motion:true},surface:'ios'},tok);
  const csv='/tmp/imdb-ratings.csv';
  fs.writeFileSync(csv,'Const,Your Rating,Date Rated,Title,Original Title,URL,Title Type,IMDb Rating,Runtime (mins),Year,Genres,Num Votes,Release Date,Directors\n'+
    'tt2582802,9,2024-03-02,Whiplash,Whiplash,https://www.imdb.com/title/tt2582802/,Movie,8.5,106,2014,"Drama, Music",1000000,2014-10-10,Damien Chazelle\n'+
    'tt1457767,7,2023-10-31,The Conjuring,The Conjuring,https://www.imdb.com/title/tt1457767/,Movie,7.5,112,2013,Horror,500000,2013-07-19,James Wan\n');
  const b=await chromium.launch({args:['--no-sandbox']}), ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'});
  await ctx.addInitScript(({tok,vn})=>{ if(window.top!==window) return;
    if(!sessionStorage.getItem('seed')){ sessionStorage.setItem('seed',1); localStorage.setItem('scenapse-app',JSON.stringify({server:'http://localhost:8000',token:tok,who:vn})); }
    window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'ios',Plugins:{WireRecorder:{status:()=>Promise.resolve({on:false}),addListener:()=>Promise.resolve({remove(){}})},WireSpeech:{addListener:()=>Promise.resolve({remove(){}})}}}; },{tok,vn});
  const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>{ if(!/Transition was aborted/.test(e.message)) errs.push(e.message); });
  await p.goto(APP+'room.html'); await p.waitForTimeout(4000);
  const st=await p.evaluate(()=>({H:!!window.ScenapseHistory, signed:window.ScenapseHistory&&window.ScenapseHistory.signed(), tok:!!sessionStorage.getItem('scenapse-web-token')}));
  check('history.js is in the bundle and sees the app sign-in', st.H && st.signed && st.tok, st);
  await p.evaluate(()=>window.ScenapseHistory.open()); await p.waitForTimeout(1200);
  const keys=await p.evaluate(()=>[...document.querySelectorAll('[data-act=up]')].map(b=>b.textContent));
  check('the sheet offers the add keys', keys.length>=3, keys);
  const btn=(await p.$$('[data-act=up]'))[1];
  const [chooser]=await Promise.all([p.waitForEvent('filechooser',{timeout:5000}).catch(()=>null), btn.tap()]);
  check('a tap on Add the CSV opens the file picker', !!chooser, chooser?{multiple:chooser.isMultiple()}:null);
  if(chooser){ await chooser.setFiles(csv); await p.waitForTimeout(4000); }
  const wt=await p.evaluate(()=>sessionStorage.getItem('scenapse-web-token'));
  const got=await j('/api/me/history',null,wt,'GET');   // phone tokens may not read it (scopes): ask with the page's web token
  const items=JSON.stringify(got.d||{});
  check('the films reach the server', got.status===200 && /Whiplash/.test(items) && /Conjuring/.test(items), {status:got.status, len:items.length});
  const shown=await p.evaluate(()=>document.body.innerText.includes('Whiplash'));
  check('and show in the sheet', shown);
  check('no page errors', errs.length===0, errs);
  console.log(fails?fails+' FAILED':'ALL PASS'); await b.close(); process.exit(fails?1:0); })();
