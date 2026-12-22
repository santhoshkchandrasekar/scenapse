// A page kept alive behind a tab is a frame, and in the apps the phone answers the top page only (UI-29).
// This runs the app's own www folder under each phone's rule and checks that a framed House and Booth still reach
// the recorder, the mic and the server. Android: Capacitor's real native-bridge.js in every frame, with a stand-in
// for the phone's side that drops whatever a frame sends (app-fake-android.js). iPhone: the bridge exists in the top
// page alone (app-fake-ios.js).
//   node android/tools/copy-web.js web && node tools/qa/app-bridge.test.js android/www
//   node ios/tools/copy-web.js web && node tools/qa/app-bridge.test.js ios/Scenapse/www ios
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(process.argv[2]),IOS=process.argv[3]==='ios';
const CAPB=[process.env.CAP_BRIDGE,path.join(__dirname,'../../android/node_modules/@capacitor/android/capacitor/src/main/assets/native-bridge.js')].find(f=>f&&fs.existsSync(f));
const needBridge=()=>{if(!CAPB){console.log("Capacitor's native-bridge.js was not found. Run npm install in android/ first, or set CAP_BRIDGE to that file.");process.exit(2)}return fs.readFileSync(CAPB,'utf8')};
const T={html:'text/html',js:'text/javascript',css:'text/css',jpg:'image/jpeg',png:'image/png',svg:'image/svg+xml',woff2:'font/woff2',json:'application/json',webp:'image/webp',ico:'image/x-icon',txt:'text/plain'};
const serve=()=>new Promise(res=>{const s=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);
  if(p==='/_capacitor_http_interceptor_'){const u=new URL(q.url,'http://x').searchParams.get('u');fetch(u,{method:q.method,headers:{authorization:q.headers.authorization||''}}).then(async x=>{r.writeHead(x.status,{'content-type':x.headers.get('content-type')||'text/plain'});r.end(await x.text())}).catch(()=>{r.writeHead(502);r.end()});return}
  if(p.endsWith('/'))p+='index.html';const f=path.join(ROOT,p);
  if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);r.end();return}
  r.writeHead(200,{'content-type':T[f.split('.').pop()]||'application/octet-stream','cache-control':'no-store'});fs.createReadStream(f).pipe(r)}).listen(0,()=>res(s))});
const echo=()=>new Promise(res=>{const s=http.createServer((q,r)=>{let b='';q.on('data',d=>b+=d);q.on('end',()=>{r.writeHead(q.method==='OPTIONS'?204:200,{'content-type':'application/json','access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'});r.end(JSON.stringify({method:q.method,got:b,auth:q.headers.authorization||''}))})}).listen(0,()=>res(s))});
const out=[];const ok=(n,p,d)=>{out.push(p);console.log((p?'PASS  ':'FAIL  ')+n+(d?'  ['+d+']':''))};
(async()=>{const srv=await serve(),es=await echo(),B='http://localhost:'+srv.address().port+'/',E='http://localhost:'+es.address().port+'/echo';
const fake=IOS?fs.readFileSync(__dirname+'/app-fake-ios.js','utf8'):fs.readFileSync(__dirname+'/app-fake-android.js','utf8').replace('/*BRIDGE*/',needBridge());
const b=await chromium.launch();
const open=async(first)=>{const c=await b.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  await c.addInitScript(fake);const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message.slice(0,140)));
  const s=await c.newCDPSession(p);await s.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:36,bottom:24,left:0,right:0}});
  await p.goto(B+first);await p.waitForTimeout(5000);
  for(const f of p.frames())await f.evaluate(()=>document.querySelectorAll('.sc-hint').forEach(e=>e.remove())).catch(()=>{});
  return {c,p,errs,fr:()=>p.frames().find(f=>f.name()==='sc-tab')}};
const race=`const race=(pr,ms)=>Promise.race([pr,new Promise(r=>setTimeout(()=>r('__hung'),ms))]);`;

// 1. the app's normal start: the Room on top, the House and Booth kept alive behind it
{const {c,p,errs,fr}=await open('room.html');
 const st=await p.evaluate(()=>window.__scTabs&&window.__scTabs.state());
 ok('the kept-alive tab is on with a status bar inset',!!st&&st.off===false,JSON.stringify(st));
 await p.click('.sc-tabs a[data-k=house]');await p.waitForTimeout(1500);
 const f=fr();
 const a=await f.evaluate(()=>({cap:window.Capacitor===window.top.Capacitor,app:!!window.ScenapseApp&&window.ScenapseApp===window.top.ScenapseApp,apx:document.documentElement.classList.contains('apx'),sai:document.documentElement.style.getPropertyValue('--sai-top')}));
 ok('House frame: uses the top page\'s bridge and knows it is in the app',a.cap&&a.app,JSON.stringify(a));
 ok('House frame: split screens on by the real in-app test (no preview flag)',a.apx);
 ok('House frame: handed the status bar height',a.sai==='36px',a.sai);
 const r1=await f.evaluate(new Function(race+`return race(window.Capacitor.Plugins.WireRecorder.status().then(s=>'answered on='+s.on),2500)`));
 ok('House frame: the recorder answers',/^answered/.test(r1),r1);
 const r2=await f.evaluate(new Function('E',race+`return race(fetch(E,{method:'POST',body:'ask',headers:{'Content-Type':'text/plain',Authorization:'Bearer t'}}).then(r=>r.json()).then(j=>j.method+' '+j.got+' '+j.auth),2500)`),E);
 ok('House frame: a POST to the server comes back',r2==='POST ask Bearer t',r2);
 const r3=await f.evaluate(new Function('E',race+`return race(fetch(E).then(r=>r.json()).then(j=>j.method),2500)`),E);
 ok('House frame: a GET to the server comes back',r3==='GET',r3);
 const r4=await f.evaluate(new Function(race+`return race(fetch('version.json').then(r=>r.status+' '+r.url.split('/').pop()),2500)`));
 ok('House frame: a file of its own, by a relative address',/^200 version\.json/.test(r4),r4);
 await f.click('.sc-tabs a[data-k=booth]');await p.waitForTimeout(1200);
 const r5=await f.evaluate(new Function(race+`return race(new Promise(res=>{var R=new (window.SpeechRecognition)();var got='';R.onresult=function(e){got=e.results[0][0].transcript};R.onend=function(){res('heard: '+got)};R.onerror=function(e){res('error '+e.error)};R.start()}),3000)`));
 ok('Booth frame: the mic hears through the phone',/^heard: which film/.test(r5),r5);
 const n=await p.evaluate(()=>({dropped:window.__native.dropped,calls:[...new Set(window.__native.calls)]}));
 ok('nothing from the frame was dropped by the phone',n.dropped.filter(x=>!/^js\.error|^undefined/.test(x)).length===0,'dropped '+JSON.stringify(n.dropped)+' answered '+n.calls.join(','));
 ok('no script errors',errs.length===0,errs.join(' | '));
 // a recording starts: both pages show the way back to the recorder
 await p.evaluate(()=>{window.__native.recording=true;window.__native.emit('WireRecorder','status',{on:true,rows:1})});await p.waitForTimeout(500);
 const pill=await f.evaluate(()=>{const b=document.getElementById('ap-live');if(!b)return null;const r=b.getBoundingClientRect();return {top:Math.round(r.top),target:b.target}});
 ok('Booth frame: the Recording line sits under the status bar and opens the recorder as the whole screen',!!pill&&pill.top>=36&&pill.target==='_top',JSON.stringify(pill));
 await c.close()}

// 2. the other way round: the House opened first, the Room kept alive behind it
{const {c,p,errs,fr}=await open('house.html');
 await p.click('.sc-tabs a[data-k=room]');await p.waitForTimeout(1500);
 const f=fr();
 const a=await f.evaluate(()=>({cap:window.Capacitor===window.top.Capacitor,page:location.pathname.split('/').pop()}));
 ok('Room frame: uses the top page\'s bridge',a.cap&&a.page==='room.html',JSON.stringify(a));
 // the Ready to WIRE sheet: "This phone" must open the recorder as the whole screen, where the phone answers it
 const opened=await f.evaluate(()=>{const k=document.querySelector('#wirekey,.ap-wire,[data-wire],.wire-key');return k?k.outerHTML.slice(0,80):null});
 const row=await f.evaluate(()=>{const l=document.querySelector('.ap-wl .ap-rec');return l?l.textContent.trim().slice(0,60):null});
 if(row===null){await f.evaluate(()=>{const e=[...document.querySelectorAll('button,a')].find(x=>/ready to wire|wire up|set up to wire/i.test(x.textContent)&&x.offsetWidth);if(e)e.click()});await p.waitForTimeout(1200)}
 const row2=await f.evaluate(()=>{const l=document.querySelector('.ap-wl .ap-rec');return l?l.textContent.trim().slice(0,60):null});
 ok('Room frame: the sheet has the This phone row',!!row2,String(row2)+' (key '+opened+')');
 if(row2){await f.evaluate(()=>document.querySelector('.ap-wl .ap-rec').click());await p.waitForTimeout(1500);
  ok('Room frame: This phone opens the recorder as the whole screen (signed out, it hands on to the sign-in screen)',/app-(record|welcome)\.html$/.test(p.url().split('#')[0])&&p.frames().length===1,p.url().split('/').pop())}
 {const e2=errs.filter(x=>!/Transition was aborted/.test(x));ok('no script errors (House first)',e2.length===0,e2.join(' | '))}
 await c.close()}

// 3. the Cassette page answers the phone's Back (APP-26): the way back that page shows
{const c=await b.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});await c.addInitScript(fake);const p=await c.newPage();
 await p.goto(B+'cassette.html#whiplash');await p.waitForTimeout(2500);
 const at=p.url().split('/').pop(),r=await p.evaluate(()=>typeof window.ScenapseBack==='function'&&window.ScenapseBack());await p.waitForTimeout(2000);
 ok('Cassette page: the phone\'s Back takes the way back the page shows',/^cassette\.html/.test(at)&&r===true&&/room\.html/.test(p.url()),at+' then '+r+' then '+p.url().split('/').pop());await c.close()}
await b.close();srv.close();es.close();const f=out.filter(x=>!x).length;console.log('\n'+(out.length-f)+' passed, '+f+' failed');process.exit(f?1:0)})();
