// iOS flow test: the shared app-record.html against the real backend, with a mock of the iPhone app's
// WireRecorder (same calls and events as WireBridge.swift). Pocket = what RootView would show:
// on && (armed || !knockSession).
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const B='http://localhost:8000', APP='http://localhost:8790/', OUT='/home/user/ios/check/flow/';
async function j(path, body, tok, method){ const r=await fetch(B+path,{method:method||(body?'POST':'GET'),headers:Object.assign({'Content-Type':'application/json'},tok?{Authorization:'Bearer '+tok}:{}),body:body?JSON.stringify(body):undefined}); const t=await r.text(); if(!r.ok) throw new Error(path+' '+r.status+' '+t); return JSON.parse(t); }
async function person(name, vn){ const pw='longenough'; await j('/api/signup',{name,viewer_name:vn,email:vn+'@x.io',password:pw}).catch(()=>{});
  const ext=(await j('/api/signin',{who:vn,password:pw,device:'ext'})).token, phone=(await j('/api/signin',{who:vn,password:pw,device:'phone'})).token; await j('/api/me/consent',{grants:{terms:true,age18:true,motion:true,pulse:true,voice:true},surface:'ios'},phone).catch(()=>{}); return {ext,phone,vn}; }
const MOCK = `(function(){ if(window.top!==window) return; var L={}, st={on:false,armed:false,knockWaiting:false,knockSession:false,rows:0,sent:0,pending:0,elapsedMs:0,pausedMs:0}, cfg={};
 function emit(e,d){(L[e]||[]).forEach(function(f){f(d)})}
 function pub(){ var o=Object.assign({},st); emit('status',o); return o; }
 var R={ start:function(o){cfg=o;if(!st.on){st={on:true,armed:false,knockWaiting:false,knockSession:false,rows:1200,sent:0,pending:0,elapsedMs:12000,pausedMs:0};}return Promise.resolve(pub())},
  stop:function(){st.on=false;st.knockWaiting=false;return Promise.resolve(pub())}, status:function(){var o=Object.assign({},st);o.knockPeaks=window.__peaks||"";return Promise.resolve(o)},
  armKnock:function(o){if(!st.on) return Promise.reject(new Error('Start the recorder first.'));cfg.knockWid=o.watchId;st.knockWaiting=true;st.armed=false;st.knockSession=true;pub();return Promise.resolve(null)},
  disarmKnock:function(){if(st.knockWaiting){st.knockWaiting=false;emit('knockEnd',{reason:'stopped'})}pub();return Promise.resolve(null)},
  setArmed:function(){st.knockWaiting=false;st.armed=true;pub();return Promise.resolve(null)},
  takeLaunchLink:function(){var u=window.__link||"";window.__link="";return Promise.resolve({url:u})}, shareKnockLog:function(){return Promise.resolve(null)}, knockLog:function(){return Promise.resolve({text:''})},
  batteryStatus:function(){return Promise.resolve({unrestricted:true,maker:'Apple',level:80,charging:false})}, bodySources:function(){return Promise.resolve({hrName:'',headTracker:false,headTrackerSupported:true,watch:{paired:true,installed:true,live:false}})},
  addListener:function(e,f){(L[e]=L[e]||[]).push(f);return Promise.resolve({remove:function(){}})} };
 window.__pocket=function(){return st.on&&(st.armed||!st.knockSession)};
 window.__knock=function(){ if(!st.knockWaiting) return 'not waiting'; st.knockWaiting=false; st.armed=true; window.__peaks="4.10 m/s² 20 ms first\\n3.80 m/s² 20 ms second, wait for calm";
   fetch(cfg.server+'/api/watches/'+cfg.knockWid+'/arm',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+cfg.token},body:'{"how":"knock"}'});
   emit('knock',{peaks:[],how:'knock'}); pub(); return 'ok'; };
 window.__end=function(){ st.on=false; st.knockWaiting=false; pub(); };
 var SL={}; function semit(e,d){(SL[e]||[]).forEach(function(f){f(d)})}
 var SP={available:function(){return Promise.resolve({available:true,mic:true})},start:function(){window.__heard=0;return Promise.resolve(null)},
  stop:function(){window.__heard=1;setTimeout(function(){semit('result',{text:'I froze when the door opened',final:true});semit('end',{})},200);return Promise.resolve(null)},
  abort:function(){semit('end',{});return Promise.resolve(null)},addListener:function(e,f){(SL[e]=SL[e]||[]).push(f);return Promise.resolve({remove:function(){}})}};
 window.Capacitor={isNativePlatform:function(){return true},getPlatform:function(){return 'ios'},Plugins:{WireRecorder:R,WireSpeech:SP}}; if(document.documentElement) document.documentElement.classList.add('sc-ios'); })();`;
const vis = p => p.evaluate(()=>[...document.querySelectorAll('section')].filter(s=>!s.hidden).map(s=>s.id).join());
let fails=0; function check(name, ok, extra){ console.log((ok?'PASS ':'FAIL ')+name+(extra!==undefined?'  '+JSON.stringify(extra):'')); if(!ok) fails++; }
(async()=>{
  const t=Date.now()%100000;
  const host=await person('Santhosh K','santhosh'+t), dev=await person('Dev R','dev'+t);
  const w=await j('/api/watches',{title:'Sinners',media_s:0},host.ext);
  const b=await chromium.launch({args:['--no-sandbox']});
  const lights = process.env.LIGHTS==='1';
  async function phone(p, hash, link){ const ctx=await b.newContext({viewport:{width:+(process.env.VW||390),height:+(process.env.VH||844)},deviceScaleFactor:2});
    await ctx.addInitScript(({tok,who,mock,link,lights})=>{ if(window.top!==window) return; if(!sessionStorage.getItem('seed')){sessionStorage.setItem('seed',1);localStorage.setItem('scenapse-app',JSON.stringify({server:'http://localhost:8000',token:tok,who:who}));localStorage.setItem('scenapse-lights',lights?'1':'0');} if(!sessionStorage.getItem('linked')){sessionStorage.setItem('linked',1);window.__link=link;} eval(mock); },{tok:p.phone,who:p.vn,mock:MOCK,link:link||"",lights});
    const pg=await ctx.newPage(); pg.on('pageerror',e=>{const benign=/Transition was aborted/.test(e.message); console.log((benign?'NOTE (V3 view transition cut short by the redirect) ':'PAGEERR ')+e.message); if(!benign) fails++;}); await pg.goto(APP+'app-record.html'+(hash||'')); return pg; }
  const sfx = lights?'-on':'-off';
  const H=await phone(host); await H.waitForTimeout(3000);
  check('host lands on Watch detected', await vis(H)==='vDetect', await H.textContent('#dListenT'));
  check('host is listening, black screen held back', !(await H.evaluate(()=>window.__pocket())));
  await H.screenshot({path:OUT+'1-host-detected'+sfx+'.png'});
  await H.click('#dSplice'); await H.waitForTimeout(1500);
  const code=(await H.textContent('#sCode')).trim();
  check('Splice code + QR', /^[A-Z]{4}$/.test(code) && await H.evaluate(()=>!!document.querySelector('#sQr svg')), code);
  await H.screenshot({path:OUT+'2-host-splice'+sfx+'.png'});
  const F=await phone(dev,'',`scenapse://join/${code}`); await F.waitForTimeout(2500);
  check('friend deep link opens Join preview', await vis(F)==='vJoin' && !(await F.isHidden('#jPrev')), await F.textContent('#jTitle'));
  await F.screenshot({path:OUT+'3-friend-join'+sfx+'.png'});
  await F.click('#jGo'); await F.waitForTimeout(3000);
  check('friend gets Watch detected', await vis(F)==='vDetect', [await F.textContent('#dKick'), await F.textContent('#dCount')]);
  await F.screenshot({path:OUT+'4-friend-detected'+sfx+'.png'});
  check('friend knock', (await F.evaluate(()=>window.__knock()))==='ok'); await F.waitForTimeout(2500);
  check('friend black screen after knock', await F.evaluate(()=>window.__pocket()));
  await H.waitForTimeout(2500); check('host sees 1 of 2 tapped', /1 of 2/.test(await H.textContent('#sCount')), await H.textContent('#sCount'));
  await H.screenshot({path:OUT+'5-host-1of2'+sfx+'.png'});
  await H.click('#sNow'); await H.waitForTimeout(2500);
  const go=await j(`/api/watches/${w.id}/go`,null,host.ext);
  check('go released, both armed', go.release===true, go.armed.map(a=>a.name+':'+a.how).join());
  check('host black screen after Start now', await H.evaluate(()=>window.__pocket()));
  await j(`/api/watches/${w.id}/events`,{kind:'end',media_s:600},host.ext).catch(e=>console.log('end err',e.message));
  await F.evaluate(()=>window.__end()); await F.waitForTimeout(1500);
  check('friend end screen offers SpliceCast', await vis(F)==='vDone' && (await F.textContent('#eKey')).trim()==='SpliceCast', await F.textContent('#eMeta'));
  await F.screenshot({path:OUT+'6-friend-done'+sfx+'.png'});
  await F.click('#eKey'); await F.waitForSelector('.scx-card',{timeout:15000}).catch(()=>{}); await F.waitForTimeout(1000);
  check('SpliceCast opens on the cassette page', /cassette\.html/.test(F.url()) && await F.evaluate(()=>!!document.querySelector('.scx-card')), [F.url().replace(APP,''), await F.evaluate(()=>document.querySelectorAll('.scx-card').length)]);
  check('in-app web token used', await F.evaluate(()=>!!sessionStorage.getItem('scenapse-web-token')));
  await F.screenshot({path:OUT+'7-friend-splicecast'+sfx+'.png'});
  console.log('buttons:', JSON.stringify(await F.evaluate(()=>[...document.querySelectorAll('button,a')].filter(b=>{var r=b.getBoundingClientRect();return r.width&&r.top>600&&r.top<760}).map(b=>(b.className||'')+'|'+(b.getAttribute('aria-label')||b.textContent.trim().slice(0,20))))));
  const hold = await F.$('.scx-hold');
  if (hold) {
    await F.click('button[aria-label="Show the details"]').catch(()=>{}); await F.waitForTimeout(2500);
    await hold.scrollIntoViewIfNeeded(); await F.waitForTimeout(1200);
    const bx = await hold.boundingBox(); const top = await F.evaluate(({x,y})=>{var e=document.elementFromPoint(x,y);return e&&e.closest('.scx-hold')?'scx-hold':(e?(e.className||e.tagName):'none')},{x:bx.x+bx.width/2,y:bx.y+bx.height/2});
    check('a real tap reaches the hold key after Show the details', top==='scx-hold', String(top).slice(0,60));
    await F.screenshot({path:OUT+'7b-hold-view'+sfx+'.png'});
    await F.mouse.move(bx.x+bx.width/2, bx.y+bx.height/2); await F.mouse.down(); await F.waitForTimeout(1500); await F.mouse.up();
    await F.waitForTimeout(3000); console.log('card state: '+JSON.stringify(await F.evaluate(()=>{var c=document.querySelector('.scx-hold').closest('.scx-card');return [c.className, (c.querySelector('.scx-said')||{}).textContent, (c.querySelector('.scx-err')||{}).textContent, window.__heard, typeof window.SpeechRecognition, String(window.SpeechRecognition).slice(0,40)]}))); }
  const spid = await F.evaluate(()=>JSON.parse(localStorage.getItem('scenapse-app')).last.splice);
  const wt = await F.evaluate(()=>sessionStorage.getItem('scenapse-web-token'));
  const turns = await j('/api/splices/'+spid+'/turns',null,wt).catch(e=>({err:e.message}));
  const tl = turns.turns || turns.items || turns;
  check('hold to talk posts a SpliceCast turn (app speech)', JSON.stringify(turns).includes('I froze when the door opened'), JSON.stringify(turns).slice(0,200));
  await F.screenshot({path:OUT+'8-friend-turn'+sfx+'.png'});
  const solo=await person('Ana S','ana'+t); await j('/api/watches',{title:'Whiplash',media_s:0},solo.ext);
  const A=await phone(solo,''); await A.goto(APP+'room.html'); await A.waitForTimeout(6000);
  check('Room redirects to Watch detected', /app-record\.html/.test(A.url()), A.url());
  await A.click('#dNot'); await A.waitForTimeout(1000);
  check('Not this time returns to Ready', await vis(A)==='vReady');
  await A.goto(APP+'room.html'); await A.waitForTimeout(6000); check('Room stays after Not this time', /room\.html/.test(A.url()), A.url());
  await A.goto(APP+'app-record.html'); await A.waitForTimeout(1500); await A.evaluate(()=>window.__end && 0);
  await b.close(); console.log(fails? fails+' FAILED':'ALL PASS'); process.exit(fails?1:0);
})().catch(e=>{console.log('ERR',e.message);process.exit(1)});
