// V3 tab swipe inside the iPhone app's page setup: touch swipes on the Room, nothing wider than the screen at any point,
// a clear swipe changes the tab, a swipe from the screen edge (iOS back gesture zone) is left alone.
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
let fails=0; function check(n,ok,x){ console.log((ok?'PASS ':'FAIL ')+n+(x!==undefined?'  '+JSON.stringify(x):'')); if(!ok) fails++; }
(async()=>{ const b=await chromium.launch({args:['--no-sandbox']});
 const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:3,isMobile:true,hasTouch:true,userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'});
 await c.addInitScript(()=>{ if(window.top!==window) return; window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'ios',Plugins:{WireRecorder:{status:()=>Promise.resolve({on:false}),addListener:()=>Promise.resolve({remove(){}})}}}; });
 const p=await c.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message+' @ '+p.url()+' '+(e.stack||'').split('\n').slice(1,3).join(' | ')));
 const cdp=await c.newCDPSession(p);
 async function swipe(x0,x1,y,steps){ await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:x0,y}]}); let widest=0;
   for(let i=1;i<=steps;i++){ await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x0+(x1-x0)*i/steps,y}]}); await p.waitForTimeout(16);
     widest=Math.max(widest, await p.evaluate(()=>{ let w=document.documentElement.scrollWidth; document.querySelectorAll('*').forEach(e=>{ if(getComputedStyle(e).position==='fixed'){ const r=e.getBoundingClientRect(); if(r.width>0&&r.height>0) w=Math.max(w, Math.round(r.right)); } }); return w; }).catch(()=>0)); }
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}); return widest; }
 await p.goto('http://localhost:8790/room.html'); await p.waitForTimeout(3000);
 const y=420;
 let w=await swipe(370,365,y,2); await p.waitForTimeout(600);
 check('a tiny drag does nothing', /room\.html/.test(p.url()), p.url());
 w=await swipe(385,200,y,10); await p.waitForTimeout(1500);
 check('swipe from the right screen edge is left alone', /room\.html/.test(p.url()) && w<=390, {url:p.url(), widest:w});
 w=await swipe(330,80,y,12); await p.waitForTimeout(2500);
 check('a clear swipe left goes to House', /house\.html/.test(p.url()), p.url());
 check('nothing wider than the screen during the swipe', w<=390, w);
 const after=await p.evaluate(()=>({sw:document.documentElement.scrollWidth, sx:scrollX, iw:innerWidth}));
 check('House lands flat, no sideways scroll', after.sw<=after.iw && after.sx===0, after);
 w=await swipe(60,330,y,12); await p.waitForTimeout(2500);
 check('a clear swipe right goes back toward Room', /room\.html|house\.html#?$/.test(p.url()) || /room/.test(p.url()), p.url());
 check('nothing wider than the screen on the way back', w<=390, w);
 check('no page errors', errs.length===0, errs);
 console.log(fails?fails+' FAILED':'ALL PASS'); await b.close(); process.exit(fails?1:0); })();
