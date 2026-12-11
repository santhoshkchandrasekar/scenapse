// iOS Sneak Peek: from the app's welcome screen into the signed-out sample app. No server calls, no recorder,
// record keys ask for an account, and a join link while signed out ends on sign-in with the join kept.
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
let fails=0; function check(n,ok,x){ console.log((ok?'PASS ':'FAIL ')+n+(x!==undefined?'  '+JSON.stringify(x):'')); if(!ok) fails++; }
(async()=>{ const b=await chromium.launch({args:['--no-sandbox']}); const c=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 await c.addInitScript(()=>{ if(window.top!==window) return;
   function rec(m,a){ var x=JSON.parse(sessionStorage.getItem('calls')||'[]'); x.push([m,a||null]); sessionStorage.setItem('calls',JSON.stringify(x)); }
   var L={}; var R={}; ['start','armKnock','setArmed','postAlert','signOut','openExternal'].forEach(function(m){ R[m]=function(a){ rec(m,a); return Promise.resolve(null); }; });
   R.status=function(){return Promise.resolve({on:false})}; R.takeLaunchLink=function(){var u=sessionStorage.getItem('link')||'';sessionStorage.removeItem('link');return Promise.resolve({url:u})};
   R.addListener=function(e,f){(L[e]=L[e]||[]).push(f);return Promise.resolve({remove(){}})}; window.__emit=function(e,d){(L[e]||[]).forEach(function(f){f(d)})};
   window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'ios',Plugins:{WireRecorder:R,WireSpeech:{addListener:()=>Promise.resolve({remove(){}})}}}; });
 const p=await c.newPage(); const errs=[], server=[]; p.on('pageerror',e=>{ if(!/Transition was aborted/.test(e.message)) errs.push(e.message); });
 p.on('request',r=>{ if(/:8000\/|scenapse\.fly\.dev/.test(r.url())) server.push(r.method()+' '+r.url()); });
 await p.goto('http://localhost:8790/app-welcome.html'); await p.waitForTimeout(2500);
 check('welcome has the Sneak Peek key', await p.isVisible('#bPeek'));
 await p.screenshot({path:'/home/user/ios/check/flow/k1-welcome.png'});
 await p.click('#bPeek'); await p.waitForURL(/room\.html/,{timeout:8000}).catch(()=>{}); await p.waitForTimeout(3500);
 check('Sneak Peek opens the Room', /room\.html/.test(p.url()), p.url());
 check('peek is on', await p.evaluate(()=>!!(window.ScenapsePeek && window.ScenapsePeek.on)));
 await p.screenshot({path:'/home/user/ios/check/flow/k2-room.png'});
 await p.goto('http://localhost:8790/house.html'); await p.waitForTimeout(3000);
 check('no server calls while looking round', server.length===0, server.slice(0,5));
 const ask=await p.evaluate(()=>{ try{ ScenapsePeek.ask && ScenapsePeek.ask('record a Watch'); }catch(e){ return 'err '+e.message; } return document.body.innerText.match(/Create an account[^\n]*/)?.[0]||''; });
 check('a record key asks for an account', /Create an account/.test(ask), ask);
 // a Splice link while signed out
 await p.evaluate(()=>window.__emit('link',{url:'scenapse://join/ABCD'})); await p.waitForURL(/app-welcome\.html#signin/,{timeout:8000}).catch(()=>{});
 const st=await p.evaluate(()=>({u:location.href, a:JSON.parse(localStorage.getItem('scenapse-app')||'{}')}));
 check('join link while signed out lands on sign-in, join kept', /app-welcome\.html#signin/.test(st.u) && st.a.pendingJoin==='ABCD', st);
 const calls=await p.evaluate(()=>JSON.parse(sessionStorage.getItem('calls')||'[]').map(x=>x[0]));
 check('recorder never started or armed', !calls.some(m=>/start|armKnock|setArmed/.test(m)), calls);
 check('no page errors', errs.length===0, errs);
 console.log(fails?fails+' FAILED':'ALL PASS'); await b.close(); process.exit(fails?1:0); })();
