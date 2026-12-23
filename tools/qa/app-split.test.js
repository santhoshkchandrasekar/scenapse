// The split House and Booth of the phone apps (APP-25), walked on many phone sizes. Every screen is measured by
// app-split-measure.js: each text and control must show whole, on screen, with nothing over it. Also checks the tabs
// that stay alive (UI-29) and the phone's Back (APP-26).
//   node android/tools/copy-web.js web && node tools/qa/app-split.test.js android/www android
//   node ios/tools/copy-web.js web && node tools/qa/app-split.test.js ios/Scenapse/www ios
//   node tools/qa/app-split.test.js web web          a phone browser with ?split=1
// Optional: a size to run alone (360x780), and --shots for screenshots of every screen.
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(process.argv[2]),PLAT=process.argv[3]||'android',ONLY=(process.argv[4]&&!/^--/.test(process.argv[4]))?process.argv[4]:'',SHOTS=process.argv.includes('--shots');
const CAPB=[process.env.CAP_BRIDGE,path.join(__dirname,'../../android/node_modules/@capacitor/android/capacitor/src/main/assets/native-bridge.js')].find(f=>f&&fs.existsSync(f));
const needBridge=()=>{if(!CAPB){console.log("Capacitor's native-bridge.js was not found. Run npm install in android/ first, or set CAP_BRIDGE to that file.");process.exit(2)}return fs.readFileSync(CAPB,'utf8')};
const OUT=path.join(require('os').tmpdir(),'app-split-shots');
const T={html:'text/html',js:'text/javascript',css:'text/css',jpg:'image/jpeg',png:'image/png',svg:'image/svg+xml',woff2:'font/woff2',json:'application/json',webp:'image/webp',ico:'image/x-icon',txt:'text/plain'};
const serve=()=>new Promise(res=>{const s=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p.endsWith('/'))p+='index.html';const f=path.join(ROOT,p);
  if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);r.end();return}
  r.writeHead(200,{'content-type':T[f.split('.').pop()]||'application/octet-stream','cache-control':'max-age=600'});fs.createReadStream(f).pipe(r)}).listen(0,()=>res(s))});
const fake=PLAT==='ios'?fs.readFileSync(__dirname+'/app-fake-ios.js','utf8'):PLAT==='android'?fs.readFileSync(__dirname+'/app-fake-android.js','utf8').replace('/*BRIDGE*/',needBridge()):'';
const SEEN=JSON.stringify({wireup:1,rack:1,critaique:1,splice:1,world:1,wire:1,reelview:1,wind:1});
// name, width, height, status bar, gesture bar
const PHONES=[
 ['iPhone SE 1 / zoomed','ios',320,568,20,0],['iPhone SE 2-3','ios',375,667,20,0],['iPhone 13 mini','ios',375,812,50,34],['iPhone 14','ios',390,844,47,34],['iPhone 16','ios',393,852,59,34],['iPhone 16 Pro Max','ios',440,956,62,34],
 ['small Android, 3 keys','android',360,640,24,48],['Galaxy A, gestures','android',360,780,32,24],['Fold cover','android',344,882,36,24],['Galaxy S','android',384,854,36,24],['Pixel 8','android',412,915,48,24],['big Android','android',480,1040,36,24],['small tablet / fold open','android',600,960,24,24]];
const CONFIGS=[];
for(const [n,pl,w,h,t,bt] of PHONES){if(PLAT!=='web'&&pl!==PLAT)continue;
 CONFIGS.push({n,w,h,top:t,bottom:bt,lights:0,zoom:100});
 if(pl==='android')CONFIGS.push({n,w,h,top:t,bottom:bt,lights:0,zoom:125});
 if([320,390,360,412].includes(w)&&h!==640)CONFIGS.push({n,w,h,top:t,bottom:bt,lights:1,zoom:100})}
const tag=c=>`${c.w}x${c.h}${c.lights?'-on':''}${c.zoom!==100?'-t'+c.zoom:''}`;
(async()=>{const srv=await serve(),B='http://localhost:'+srv.address().port+'/';const b=await chromium.launch();let bad=0,ran=0;const lines=[];
const run=async cfg=>{const id=tag(cfg),fails=[],note=[];const add=(where,list)=>list.forEach(x=>fails.push(where+': '+x));
 const c=await b.newContext({viewport:{width:cfg.w,height:cfg.h},hasTouch:true,isMobile:true,deviceScaleFactor:1});
 if(fake)await c.addInitScript(fake);
 // the samples are switched on (APP-38 hides them for a signed-in viewer): this suite measures the full House and Booth
 await c.addInitScript(([l,z,seen,web])=>{try{localStorage.setItem('scenapse-seen',seen);localStorage.setItem('scenapse-samples','{"rack":1,"splices":1,"ask":1,"mix":1,"call":1}');if(l)localStorage.setItem('scenapse-lights','1');if(web)localStorage.setItem('scenapse-split','1')}catch(e){}
   if(z!==100){const add=()=>{const s=document.createElement('style');s.textContent='html{-webkit-text-size-adjust:'+z+'%!important;text-size-adjust:'+z+'%!important}';document.documentElement.appendChild(s)};
    if(document.documentElement)add();else new MutationObserver((m,o)=>{if(document.documentElement){o.disconnect();add()}}).observe(document,{childList:true})}},[cfg.lights,cfg.zoom,SEEN,PLAT==='web']);
 const p=await c.newPage();const errs=[];p.on('pageerror',e=>{if(!/Transition was aborted|ViewTransition/.test(e.message))errs.push(e.message.slice(0,120))});
 const s=await c.newCDPSession(p);await s.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:cfg.top,bottom:cfg.bottom,left:0,right:0}});
 const INS={top:cfg.top,bottom:cfg.bottom};const shot=async k=>{if(SHOTS)await p.screenshot({path:path.join(OUT,id+'-'+k+'.png')})};
 try{
 const TOPM=cfg.zoom!==100;   // larger text is tried with the House as the first page: the text-size stand-in only works in a top page
 await p.goto(B+(TOPM?'house.html':'room.html'));await p.waitForFunction(()=>window.__scTabs&&window.__scTabs.state().ok,null,{timeout:20000}).catch(()=>note.push('the page behind never got ready'));await p.waitForTimeout(1200);
 const st0=await p.evaluate(()=>window.__scTabs.state());if(st0.off)fails.push('tabs: the kept-alive page is off');
 let cut=0;if(!TOPM){const t0=Date.now();await p.locator('.sc-tabs a[data-k=house]').tap();await p.waitForFunction(()=>window.__scTabs.state().vis==='house',null,{timeout:5000}).catch(()=>fails.push('tabs: the House did not show'));cut=Date.now()-t0;
 if(p.url().indexOf('room')<0&&p.frames().length<2)fails.push('tabs: Room to House was a page load')}
 await p.waitForTimeout(900);
 const f=TOPM?p.mainFrame():p.frames().find(x=>x.name()==='sc-tab');if(!f){fails.push('no kept-alive frame');throw new Error('stop')}
 await f.addScriptTag({path:__dirname+'/app-split-measure.js'});await f.evaluate(z=>{window.__m.Z=z},cfg.zoom/100);await f.evaluate(()=>document.fonts&&document.fonts.ready.then(()=>1));
 for(const fr of p.frames())await fr.evaluate(()=>document.querySelectorAll('.sc-hint').forEach(e=>e.remove())).catch(()=>{});
 await p.waitForTimeout(300);const apx=await f.evaluate(()=>document.documentElement.className);
 if(!/(^|\s)apx(\s|$)/.test(apx)){ // too short for the split: the phone must get the plain scrolling pages, whole
  const fb=await f.evaluate(()=>{const o=[],sh=e=>{if(!e)return false;const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(e).display!=='none'};
   if(/apx-/.test(document.documentElement.className))o.push('split classes left behind: '+document.documentElement.className);
   ['.apx-th','.apx-dd','.apx-back'].forEach(s=>{if([...document.querySelectorAll(s)].some(sh))o.push(s+' shows on the scrolling page')});
   if(document.documentElement.scrollHeight<=innerHeight+40)o.push('the scrolling page does not scroll');
   if(document.documentElement.scrollWidth>innerWidth+1)o.push('the scrolling page is wider than the screen');
   return o.concat(window.__m.scan(document.getElementById('house')).filter(x=>!/buried/.test(x)).map(x=>'scrolling House: '+x))});
  fb.forEach(x=>fails.push(x));await shot('1house-scroll');
  await f.locator('.sc-tabs a[data-k=booth]').tap();await p.waitForTimeout(1200);await shot('4booth-scroll');
  const fb2=await f.evaluate(()=>{const o=[];if(document.getElementById('booth').hidden)o.push('the Booth did not open');['.apx-th','.apx-dd','.apx-back'].forEach(s=>{if([...document.querySelectorAll(s)].some(e=>e.getBoundingClientRect().height>0))o.push(s+' shows on the scrolling Booth')});return o});
  fb2.forEach(x=>fails.push(x));note.push('TOO SHORT FOR THE SPLIT: scrolling pages');throw new Error('stop')}
 note.push(apx.split(/\s+/).filter(x=>/^apx-[hbtp]\d/.test(x)).join(' ')||'full');
 const sai=await f.evaluate(()=>document.documentElement.style.getPropertyValue('--sai-top')+'/'+document.documentElement.style.getPropertyValue('--sai-bottom'));
 if(!TOPM&&sai!==cfg.top+'px/'+cfg.bottom+'px')fails.push('the frame was handed '+sai+', not '+cfg.top+'/'+cfg.bottom);
 add('House',await f.evaluate(i=>__m.house(i),INS));await shot('1house');
 // Splice window: opened by a tap on the card, closed by the phone's Back
 await f.locator('#h-screen').tap();await p.waitForTimeout(700);add('Splice window',await f.evaluate(i=>__m.win('splice',i),INS));await shot('2splice');
 const b1=await p.evaluate(()=>window.ScenapseBack());await p.waitForTimeout(600);
 if(b1!==true||await f.evaluate(()=>document.documentElement.classList.contains('apx-w-splice')))fails.push('Splice window: the phone Back did not close it ('+b1+')');
 // a Splice in the strip opens the window too
 await f.locator('#h-rack .h-spine').nth(1).tap().catch(()=>{});await p.waitForTimeout(600);
 if(!await f.evaluate(()=>document.documentElement.classList.contains('apx-w-splice')))fails.push('Splice strip: a tap did not open the window');
 await f.locator('#splices .apx-back').tap();await p.waitForTimeout(600);
 if(await f.evaluate(()=>document.documentElement.classList.contains('apx-w-splice')))fails.push('Splice window: the back arrow did not close it');
 add('House after the window',await f.evaluate(i=>__m.house(i),INS));
 // World window: opened by a film, closed by its arrow
 await f.locator('#h-wvl .h-wv-it').first().tap();await p.waitForTimeout(900);add('World window',await f.evaluate(i=>__m.win('world',i),INS));await shot('3world');
 if(!await f.evaluate(()=>!!document.querySelector('#h-wvl .h-wv-it.on')))fails.push('World window: the tapped film is not open');
 await f.locator('#worlds-view .apx-back').tap();await p.waitForTimeout(600);
 if(await f.evaluate(()=>document.documentElement.classList.contains('apx-w-world')))fails.push('World window: the back arrow did not close it');
 // the plain list of own Splices (what a page without the card falls back to): it scrolls inside its part, one Splice and then six
 for(const n of [1,6]){await f.evaluate(k=>__m.own(k),n);await p.waitForTimeout(700);add('Own Splices ('+n+')',await f.evaluate(i=>__m.ownCheck(i),INS));if(n===6)await shot('3own');await f.evaluate(()=>__m.ownOff());await p.waitForTimeout(600)}
 add('House after the own Splices',await f.evaluate(i=>__m.house(i),INS));
 // the viewer's own Splices in the card: lines ready, being built (the viewer hosts), no scene map. Small view, then the window
 for(const [what,id] of [['ready','lw101'],['building','lw103'],['nomap','lw104']]){
  await f.evaluate(k=>__m.real(k),id);await p.waitForTimeout(900);
  add('Own Splice card ('+what+')',(await f.evaluate(w=>__m.realCheck(w,false),what)).concat(await f.evaluate(i=>__m.house(i),INS)));if(what==='ready')await shot('3real');
  if(what!=='nomap'){await f.locator('#h-screen').tap();await p.waitForTimeout(700);
   add('Own Splice window ('+what+')',(await f.evaluate(w=>__m.realCheck(w,true),what)).concat(await f.evaluate(i=>__m.win('splice',i),INS)));if(what==='ready')await shot('3realwin');
   await f.locator('#splices .apx-back').tap();await p.waitForTimeout(600)}
  await f.evaluate(()=>__m.realOff());await p.waitForTimeout(700)}
 add('House after the own Splice cards',await f.evaluate(i=>__m.house(i),INS));
 // Booth
 await f.locator('.sc-tabs a[data-k=booth]').tap();await p.waitForTimeout(1300);
 note.push((await f.evaluate(()=>document.documentElement.className)).split(/\s+/).filter(x=>/^apx-[bpt]\d/.test(x)).join(' ')||'booth full');
 add('Booth',await f.evaluate(i=>__m.booth(i,0),INS));await shot('4booth');
 await f.locator('.apx-tabs>button').nth(1).tap();await p.waitForTimeout(500);add('Booth, Before you watch',await f.evaluate(i=>__m.booth(i,1),INS));await shot('5call');
 await f.locator('.apx-tabs>button').nth(0).tap();await p.waitForTimeout(300);
 await f.locator('#b-fld').tap();await p.waitForTimeout(450);add('Dropdown',await f.evaluate(i=>__m.dd(i),INS));await shot('6dd');
 await f.locator('#b-fld').pressSequentially('pul');await p.waitForTimeout(350);add('Dropdown, typed',await f.evaluate(i=>__m.dd(i,'pul'),INS));
 // the keyboard comes up (Android makes the screen shorter): the split stays, the rows stay on screen, the tab bar is out of the way
 await p.setViewportSize({width:cfg.w,height:cfg.h-Math.round(Math.min(300,cfg.h*.45))});   // a keyboard takes up to about 45% of a phoneawait p.waitForTimeout(700);
 {const k=await f.evaluate(()=>{const o=[],de=document.documentElement,dd=document.querySelector('.apx-dd'),bar=document.querySelector('.sc-tabs');
   if(!de.classList.contains('apx'))o.push('the split screens turned off');if(!de.classList.contains('apx-ddon'))o.push('the suggestions closed');
   const r=dd.getBoundingClientRect();if(r.bottom>innerHeight+1)o.push('the suggestions run '+Math.round(r.bottom-innerHeight)+' px under the keyboard');
   if(bar&&getComputedStyle(bar).visibility!=='hidden'&&bar.getBoundingClientRect().top<r.bottom)o.push('the tab bar covers the suggestions');
   const rows=[...dd.querySelectorAll('li button')];if(!rows.length)o.push('no rows');else{const x=rows[0].getBoundingClientRect();if(x.bottom>innerHeight)o.push('not even one row shows')}
   const fl=document.getElementById('b-fld').getBoundingClientRect();if(fl.bottom>innerHeight||fl.top<0)o.push('the ask box is off screen');return o});
  add('Keyboard up',k);await shot('6kb')}
 await p.setViewportSize({width:cfg.w,height:cfg.h});await p.waitForTimeout(500);
 const b2=await p.evaluate(()=>window.ScenapseBack());await p.waitForTimeout(300);
 if(b2!==true||await f.evaluate(()=>document.documentElement.classList.contains('apx-ddon')))fails.push('Dropdown: the phone Back did not close it');
 await f.locator('#b-fld').tap();await p.waitForTimeout(400);await f.locator('.apx-dd li button').first().tap();await p.waitForTimeout(250);add('Ask window, waiting',await f.evaluate(()=>__m.waiting()));await p.waitForTimeout(1350);
 add('Ask window',await f.evaluate(i=>__m.win('ask',i),INS));await shot('7ask');
 if(!await f.evaluate(()=>{const a=document.getElementById('b-ans');return !!a&&a.getBoundingClientRect().height>40}))note.push('ask window: no answer card yet');
 await p.evaluate(()=>history.back());await p.waitForTimeout(700);
 if(await f.evaluate(()=>document.documentElement.classList.contains('apx-w-ask')))fails.push('Ask window: going back in history did not close it');
 if(await p.evaluate(()=>window.__scTabs.state().vis)!=='booth')fails.push('Ask window: going back left the Booth');
 // typed ask
 await f.locator('#b-fld').tap();await f.locator('#b-fld').fill('why did my pulse jump');await f.locator('#b-fld').press('Enter');await p.waitForTimeout(1200);
 if(!await f.evaluate(()=>document.documentElement.classList.contains('apx-w-ask')))fails.push('Typed ask: the window did not open');
 await f.locator('#b-stage .apx-back').tap();await p.waitForTimeout(600);
 add('Booth after the window',await f.evaluate(i=>__m.booth(i,0),INS));
 // the phone's Back from the Booth goes to the Room, and on the Room it lets the app leave
 const b3=await p.evaluate(()=>window.ScenapseBack());await p.waitForTimeout(700);
 /* a tab change in flight reports no page for a moment: wait for it to land, two seconds at most */
 await p.waitForFunction(()=>!!window.__scTabs.state().vis,null,{timeout:2000}).catch(()=>{});const v=await p.evaluate(()=>window.__scTabs.state().vis);
 if(b3!==true||v!=='room')fails.push('Back from the Booth: '+b3+', now on '+v);
 const b4=await p.evaluate(()=>window.ScenapseBack());if(b4!==false)fails.push('Back on the Room answered '+b4);
 note.push('tab cut '+cut+' ms');
 }catch(e){if(e.message!=='stop')fails.push('test crashed: '+String(e.message).split('\n')[0].slice(0,140))}
 if(errs.length)fails.push('script errors: '+[...new Set(errs)].join(' | '));
 await c.close();ran++;if(fails.length)bad++;
 lines.push((fails.length?'FAIL  ':'PASS  ')+id.padEnd(16)+cfg.n+'  ('+note.join(', ')+')'+fails.map(x=>'\n        '+x).join(''));console.log(lines[lines.length-1])};
if(SHOTS){fs.mkdirSync(OUT,{recursive:true});console.log('screenshots: '+OUT)};
const todo=CONFIGS.filter(c=>!ONLY||tag(c).indexOf(ONLY)>=0);
const workers=[0,1,2].map(async()=>{while(todo.length)await run(todo.shift())});await Promise.all(workers);
await b.close();srv.close();console.log('\n'+PLAT+': '+(ran-bad)+' of '+ran+' phone set-ups clean');process.exit(bad?1:0)})();
