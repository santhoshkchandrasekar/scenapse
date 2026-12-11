// Booth (House, CritAIque) mic in the iPhone app setup, with a WireSpeech mock that behaves like the native one:
// start() is async (permission questions), words arrive only when the page lets go, stop() before the mic opened ends at once.
// Checks: a quick tap keeps listening and a second tap sends; holding still works; a touch taken by the system keeps listening;
// an error shows its own message; the mic never opens after the page let go.
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
let fails=0; function check(n,ok,x){ console.log((ok?'PASS ':'FAIL ')+n+(x!==undefined?'  '+JSON.stringify(x):'')); if(!ok) fails++; }
(async()=>{ const b=await chromium.launch({args:['--no-sandbox']});
 const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'});
 await c.addInitScript(()=>{ if(window.top!==window) return; var L={}; window.__sp={opened:0,lateOpen:0,mode:'ok'};
  function emit(e,d){(L[e]||[]).forEach(function(f){f(d)})}
  var req=false, gen=0;
  var SP={available:()=>Promise.resolve({available:true}),
   start:function(){ var me=++gen; setTimeout(function(){ if(me!==gen){ return; } if(__sp.mode==='deny'){ emit('error',{code:'not-allowed',message:'Microphone not allowed. Turn it on in Settings, Scenapse.'}); emit('end',{}); return; } req=true; __sp.opened++; },300); return Promise.resolve(null); },
   stop:function(){ if(!req){ gen++; emit('end',{}); return Promise.resolve(null); } req=false; setTimeout(function(){ emit('result',{text:'Which scene got me most',final:true}); emit('end',{}); },200); return Promise.resolve(null); },
   abort:function(){ gen++; req=false; emit('end',{}); return Promise.resolve(null); },
   addListener:function(e,f){(L[e]=L[e]||[]).push(f);return Promise.resolve({remove(){}})}};
  window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'ios',Plugins:{WireSpeech:SP,WireRecorder:{status:()=>Promise.resolve({on:false}),addListener:()=>Promise.resolve({remove(){}})}}};
  localStorage.setItem('scenapse-seen',JSON.stringify({all:1}));
 });
 const p=await c.newPage(); const errs=[]; p.on('pageerror',e=>{ if(!/Transition was aborted/.test(e.message)) errs.push(e.message); });
 const cdp=await c.newCDPSession(p);
 await p.goto('http://localhost:8790/house.html#booth'); await p.waitForTimeout(4000);
 const mic=await p.evaluate(()=>{ const m=document.querySelector('#booth .b-mic'); if(!m) return null; m.scrollIntoView({block:'center'}); const r=m.getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2}; });
 check('Booth mic is on the page', !!mic, mic); if(!mic){ await b.close(); process.exit(1); }
 await p.waitForTimeout(600);
 const pos=await p.evaluate(()=>{ const r=document.querySelector('#booth .b-mic').getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2}; });
 const st=()=>p.evaluate(()=>{ const m=document.querySelector('#booth .b-mic'); const f=document.querySelector('#booth .b-fld'); return {pressed:m.getAttribute('aria-pressed'), text:document.getElementById('booth').innerText.replace(/\s+/g,' '), fld:f?f.value:'', opened:__sp.opened}; });
 const down=()=>cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pos]});
 const up=()=>cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 const cancel=()=>cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
 // 1. quick tap
 await down(); await p.waitForTimeout(90); await up(); await p.waitForTimeout(900);
 let s=await st(); check('a quick tap keeps listening', s.pressed==='true' && /Tap the mic again/.test(s.text) && s.opened===1, {pressed:s.pressed, opened:s.opened, hint:/Tap the mic again/.test(s.text)});
 await down(); await p.waitForTimeout(80); await up(); await p.waitForTimeout(1500);
 s=await st(); check('a second tap sends what was said', s.pressed==='false' && /Which scene got me most/.test(s.text+s.fld), {pressed:s.pressed});
 await p.waitForTimeout(2500);
 // 2. hold
 await down(); await p.waitForTimeout(1500); await up(); await p.waitForTimeout(1500);
 s=await st(); check('holding and letting go still sends', s.pressed==='false' && s.opened===2, {pressed:s.pressed, opened:s.opened});
 await p.waitForTimeout(2500);
 // 3. touch taken away (first-use question)
 await down(); await p.waitForTimeout(150); await cancel(); await p.waitForTimeout(900);
 s=await st(); check('a touch the system takes keeps listening', s.pressed==='true' && s.opened===3, {pressed:s.pressed, opened:s.opened});
 await down(); await p.waitForTimeout(80); await up(); await p.waitForTimeout(1500);
 s=await st(); check('and a tap then sends', s.pressed==='false', {pressed:s.pressed});
 await p.waitForTimeout(2500);
 // 4. denied
 await p.evaluate(()=>{ __sp.mode='deny'; });
 await down(); await p.waitForTimeout(90); await up(); await p.waitForTimeout(900);
 s=await st(); check('a refusal shows its own message', s.pressed==='false' && /Microphone not allowed/.test(s.text), {pressed:s.pressed, msg:/Microphone not allowed/.test(s.text)});
 check('no page errors', errs.length===0, errs);
 console.log(fails?fails+' FAILED':'ALL PASS'); await b.close(); process.exit(fails?1:0); })();
