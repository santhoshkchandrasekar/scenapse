const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const B='http://localhost:8000', APP='http://localhost:8790/', OUT='/home/user/chk/flow/';
async function j(path, body, tok, method){ const r=await fetch(B+path,{method:method||(body?'POST':'GET'),headers:Object.assign({'Content-Type':'application/json'},tok?{Authorization:'Bearer '+tok}:{}),body:body?JSON.stringify(body):undefined}); const t=await r.text(); if(!r.ok) throw new Error(path+' '+r.status+' '+t); return JSON.parse(t); }
async function person(name, vn){ const pw='longenough'; await j('/api/signup',{name,viewer_name:vn,email:vn+'@x.io',password:pw}).catch(()=>{});
  const ext=(await j('/api/signin',{who:vn,password:pw,device:'ext'})).token, phone=(await j('/api/signin',{who:vn,password:pw,device:'phone'})).token; return {ext,phone,vn}; }
// mock of the native recorder: behaves like RecorderService (posts /arm itself on a knock)
const MOCK = (tok)=>`(function(){ if(window.top!==window) return; var L={}, st={on:false,armed:false,knockWaiting:false,knockPeaks:"",rows:0,sent:0,pending:0,elapsedMs:0}, cfg={};
 function emit(e,d){(L[e]||[]).forEach(function(f){f(d)})}
 var R={ start:function(o){cfg=o;st.on=true;st.rows=1200;st.elapsedMs=12000;emit('status',st);return Promise.resolve(st)},
  stop:function(){st.on=false;emit('status',st);return Promise.resolve(st)}, status:function(){return Promise.resolve(Object.assign({},st))},
  armKnock:function(o){cfg.knockWid=o.watchId;st.knockWaiting=true;st.armed=false;emit('status',st);return Promise.resolve(st)},
  disarmKnock:function(){st.knockWaiting=false;emit('knockEnd',{reason:'stopped'});return Promise.resolve(st)},
  setArmed:function(){st.armed=true;st.knockWaiting=false;emit('status',st);return Promise.resolve(st)},
  takeLaunchLink:function(){return Promise.resolve({url:window.__link||""})}, shareKnockLog:function(){return Promise.resolve()},
  batteryStatus:function(){return Promise.resolve({unrestricted:true,maker:'samsung'})}, bodySources:function(){return Promise.resolve({})},
  addListener:function(e,f){(L[e]=L[e]||[]).push(f);return Promise.resolve({remove:function(){}})} };
 window.__knock=function(){ st.knockWaiting=false; st.armed=true; st.knockPeaks="spike 4.10 20ms gap -1 first\\nspike 3.80 20ms gap 310 second\\npair 0.00 0ms gap 310 hit";
   fetch(cfg.server+'/api/watches/'+cfg.knockWid+'/arm',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+cfg.token},body:'{"how":"knock"}'});
   emit('knock',{peaks:[],how:'knock'}); emit('status',st); };
 window.__end=function(){ st.on=false; emit('status',st); };
 window.Capacitor={isNativePlatform:function(){return true},Plugins:{WireRecorder:R}}; })();`;
(async()=>{
  const t=Date.now()%100000;
  const host=await person('Santhosh K','santhosh'+t), dev=await person('Dev R','dev'+t);
  const w=await j('/api/watches',{title:'Sinners',media_s:0},host.ext);
  const b=await chromium.launch({args:['--no-sandbox']});
  async function phone(p, hash, link){ const ctx=await b.newContext({viewport:{width:+(process.env.VW||390),height:+(process.env.VH||844)},deviceScaleFactor:2});
    await ctx.addInitScript(({tok,who,mock,link})=>{ if(window.top!==window) return; if(!sessionStorage.getItem('seed')){sessionStorage.setItem('seed',1);localStorage.setItem('scenapse-app',JSON.stringify({server:'http://localhost:8000',token:tok,who:who}));} window.__link=link; eval(mock); },{tok:p.phone,who:p.vn,mock:MOCK(p.phone),link:link||""});
    const pg=await ctx.newPage(); pg.on('pageerror',e=>console.log('PAGEERR',e.message)); await pg.goto(APP+'app-record.html'+(hash||'')); return pg; }
  const H=await phone(host); await H.waitForTimeout(2500);
  console.log('host view:', await H.evaluate(()=>[...document.querySelectorAll('section')].filter(s=>!s.hidden).map(s=>s.id).join()), await H.textContent('#dListenT'));
  await H.screenshot({path:OUT+'1-host-detected.png'});
  await H.click('#dSplice'); await H.waitForTimeout(1500);
  const code=(await H.textContent('#sCode')).trim(); console.log('code',code, 'qr svg', await H.evaluate(()=>!!document.querySelector('#sQr svg')));
  await H.screenshot({path:OUT+'2-host-splice.png'});
  const F=await phone(dev,'',`scenapse://join/${code}`); await F.waitForTimeout(2000);
  console.log('friend view:', await F.evaluate(()=>[...document.querySelectorAll('section')].filter(s=>!s.hidden).map(s=>s.id).join()), await F.textContent('#jTitle'));
  await F.screenshot({path:OUT+'3-friend-join.png'});
  await F.click('#jGo'); await F.waitForTimeout(2500);
  console.log('friend after join:', await F.evaluate(()=>[...document.querySelectorAll('section')].filter(s=>!s.hidden).map(s=>s.id).join()), await F.textContent('#dKick'), '|', await F.textContent('#dCount'));
  await F.screenshot({path:OUT+'4-friend-detected.png'});
  await F.evaluate(()=>window.__knock()); await F.waitForTimeout(2500);
  console.log('friend pocket shown:', await F.evaluate(()=>!document.getElementById('pocket').hidden), await F.textContent('#pst'));
  await F.screenshot({path:OUT+'5-friend-pocket.png'});
  await H.waitForTimeout(2500); console.log('host count:', await H.textContent('#sCount'));
  await H.screenshot({path:OUT+'6-host-1of2.png'});
  await H.click('#sNow'); await H.waitForTimeout(2500);
  const go=await j(`/api/watches/${w.id}/go`,null,host.ext); console.log('go release', go.release, go.armed.map(a=>a.name+':'+a.how).join());
  console.log('host pocket shown:', await H.evaluate(()=>!document.getElementById('pocket').hidden));
  await j(`/api/watches/${w.id}/events`,{kind:'end',media_s:600},host.ext).catch(e=>console.log('end err',e.message));
  await F.evaluate(()=>window.__end()); await F.waitForTimeout(1500);
  console.log('friend done:', await F.evaluate(()=>[...document.querySelectorAll('section')].filter(s=>!s.hidden).map(s=>s.id).join()), await F.textContent('#eKey'), await F.textContent('#eMeta'));
  await F.screenshot({path:OUT+'7-friend-done.png'});
  // single watch: Not this time, and the bridge redirect from Room
  const solo=await person('Ana S','ana'+t); await j('/api/watches',{title:'Whiplash',media_s:0},solo.ext);
  const A=await phone(solo,''); await A.goto(APP+'room.html'); await A.waitForTimeout(5000);
  console.log('room redirected to:', A.url());
  await A.screenshot({path:OUT+'8-solo-detected.png'});
  await A.click('#dNot'); await A.waitForTimeout(800); console.log('after Not this time:', await A.evaluate(()=>[...document.querySelectorAll('section')].filter(s=>!s.hidden).map(s=>s.id).join()));
  await A.goto(APP+'room.html'); await A.waitForTimeout(5000); console.log('room stays:', A.url());
  await b.close();
})().catch(e=>{console.error(e);process.exit(1)});
