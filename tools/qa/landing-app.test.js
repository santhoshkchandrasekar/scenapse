// "What is Scenapse" inside the phone apps. The app shows the landing page in a frame over its sign-in screen, and a
// framed page cannot see the screen's safe area, so the page asks the one that holds it (--sai-top and the rest).
// On four phone sizes at 125% text: the frame was handed the screen's insets, the logo and Sign in stand below the
// status bar, "Scroll to know more" stands above the phone's own keys, and neither it nor the Download key touches
// the app's Back key. Clear the screen (LND-18): no links row, no Download key and no floating Back key in the app, the
// four steps at the page's full width in the order name, words, picture, no line round any box, and Sign in on the
// page's bar returns to the app's ticket. Opened as a website (no frame), the page keeps reading the screen itself.
//   node android/tools/copy-web.js web && node tools/qa/landing-app.test.js android/www
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(process.argv[2]||'android/www');
const CAPB=[process.env.CAP_BRIDGE,path.join(__dirname,'../../android/node_modules/@capacitor/android/capacitor/src/main/assets/native-bridge.js')].find(f=>f&&fs.existsSync(f));
let fake=fs.readFileSync(__dirname+'/app-fake-android.js','utf8');if(CAPB)fake=fake.replace('/*BRIDGE*/',fs.readFileSync(CAPB,'utf8'));
const T={html:'text/html',js:'text/javascript',css:'text/css',jpg:'image/jpeg',png:'image/png',svg:'image/svg+xml',woff2:'font/woff2',json:'application/json',webp:'image/webp',ico:'image/x-icon',mp4:'video/mp4'};
const SIZES=[[320,568,24,0],[360,780,28,24],[384,832,36,48],[412,915,48,34]];
(async()=>{const srv=http.createServer((q,r)=>{const f=path.join(ROOT,decodeURIComponent(q.url.split('?')[0]));
  if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);r.end();return}
  r.writeHead(200,{'content-type':T[f.split('.').pop()]||'application/octet-stream'});fs.createReadStream(f).pipe(r)}).listen(0);
 const B='http://localhost:'+srv.address().port+'/',b=await chromium.launch();let bad=0,ran=0;
 for(const [w,h,top,bottom] of SIZES){ran++;const fails=[];
  const c=await b.newContext({viewport:{width:w,height:h},hasTouch:true,isMobile:true,reducedMotion:'reduce'});await c.addInitScript(fake);
  await c.addInitScript(()=>{if(window.top===window)document.addEventListener('DOMContentLoaded',()=>{document.documentElement.style.textSizeAdjust='125%';document.documentElement.style.webkitTextSizeAdjust='125%'})});
  const p=await c.newPage();const s=await c.newCDPSession(p);await s.send('Emulation.setSafeAreaInsetsOverride',{insets:{top,bottom,left:0,right:0}});
  await p.goto(B+'app-welcome.html');await p.waitForTimeout(1200);await p.click('#bWhat');await p.waitForTimeout(2600);
  const f=p.frames().find(x=>/landing\.html/.test(x.url()));
  if(!f)fails.push('the landing page did not open in its frame');
  else{
   await f.evaluate(()=>{const k=document.querySelector('.th-skip');if(k&&k.getBoundingClientRect().width)k.click()});await p.waitForTimeout(2200);
   await f.evaluate(()=>{const st=document.querySelector('header.stage').getBoundingClientRect();scrollTo({top:scrollY+st.bottom-innerHeight,behavior:'instant'})});await p.waitForTimeout(900);
   const back=await p.evaluate(()=>{const r=document.querySelector('#site .bk').getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom}});
   const m=await f.evaluate(()=>{const R=document.documentElement,box=q=>{const e=document.querySelector(q);if(!e)return null;const r=e.getBoundingClientRect(),cs=getComputedStyle(e);return r.width&&cs.display!=='none'&&cs.visibility!=='hidden'?{l:r.left,t:r.top,r:r.right,b:r.bottom}:null};
     return {sai:['top','bottom'].map(k=>R.style.getPropertyValue('--sai-'+k)).join('/'),inapp:R.classList.contains('inapp'),mark:box('#bar .mark'),sign:box('#bar .signin'),bar:box('#bar'),h1:box('.stage h1'),cue:box('.hero-cue'),get:box('.getapp:not(.away)'),wide:R.scrollWidth}});
   if(m.sai!==top+'px/'+bottom+'px')fails.push('the frame was handed '+(m.sai||'nothing')+', not '+top+'/'+bottom);
   if(!m.inapp)fails.push('the page does not know the app\'s Back key lies over it');
   for(const [n,e] of [['the logo',m.mark],['Sign in',m.sign]]){if(!e)fails.push(n+' is not showing');else if(e.t<top-.5)fails.push(n+' starts at '+Math.round(e.t)+', under the status bar ('+top+')')}
   if(m.bar&&m.h1&&m.h1.t-m.bar.b<24)fails.push('the headline starts '+Math.round(m.h1.t-m.bar.b)+' under the bar: it needs the room it has on the website');
   const hit=(a,z)=>a&&z&&a.l<z.r&&a.r>z.l&&a.t<z.b&&a.b>z.t;
   if(!m.cue)fails.push('"Scroll to know more" is not showing');
   else{if(m.cue.b>h-bottom+.5)fails.push('"Scroll to know more" ends at '+Math.round(m.cue.b)+', under the phone\'s keys ('+(h-bottom)+')');if(hit(m.cue,back))fails.push('"Scroll to know more" touches the Back key');if(m.cue.r>w)fails.push('"Scroll to know more" runs off the screen')}
   if(hit(m.get,back))fails.push('the Download key touches the Back key');
   if(m.get&&m.get.b>h-bottom+.5)fails.push('the Download key is under the phone\'s keys');
   if(m.wide>w+1)fails.push('the page is '+m.wide+' wide on a '+w+' screen');
   // further down, where the Download key is out: it still clears the Back key
   await f.evaluate(()=>scrollTo({top:scrollY+innerHeight*1.6,behavior:'instant'}));await p.waitForTimeout(900);
   const g=await f.evaluate(()=>{const e=document.querySelector('.getapp');if(!e)return null;const r=e.getBoundingClientRect(),cs=getComputedStyle(e);return e.classList.contains('away')||cs.display==='none'?null:{l:r.left,t:r.top,r:r.right,b:r.bottom}});
   if(hit(g,back))fails.push('down the page, the Download key touches the Back key');
   if(g&&g.b>h-bottom+.5)fails.push('down the page, the Download key is under the phone\'s keys');
   // Clear the screen (LND-18): one bar on top, nothing of the app's or the page's floating over the words
   if(back.r-back.l>1)fails.push('the app\'s Back key still floats over the page');
   const cl=await f.evaluate(()=>{const R=document.documentElement,shown=q=>[...document.querySelectorAll(q)].some(e=>{const r=e.getBoundingClientRect(),cs=getComputedStyle(e);return r.width>1&&r.height>1&&cs.display!=='none'&&cs.visibility!=='hidden'});
     const gut=parseFloat(getComputedStyle(document.querySelector('#wire .wrap')).paddingLeft),full=innerWidth-2*gut,W=q=>{const e=document.querySelector(q);return e?e.getBoundingClientRect().width:0};
     const ring=[...document.querySelectorAll('.w-gate,.gate,#tested .ft-c,.mc,.s-gate,.d-gate .tier')].filter(e=>/inset/.test(getComputedStyle(e).boxShadow)).map(e=>e.className.split(' ').slice(0,2).join('.'));
     const steps=[...document.querySelectorAll('.w-gate .div')].map(d=>{const k=d.querySelector('.slot').getBoundingClientRect(),n=d.querySelector('h2').getBoundingClientRect(),t=d.querySelector('p').getBoundingClientRect(),i=d.querySelector('.tile').getBoundingClientRect();const floor=el=>{const m=document.createElement('span');m.style.cssText='display:inline-block;width:0;height:0;vertical-align:baseline';el.appendChild(m);const y=m.getBoundingClientRect().bottom;m.remove();return y};return {id:d.id,order:k.top<t.top&&n.top<t.top&&t.bottom<=i.top+1,words:t.width,pic:i.width,floor:Math.abs(floor(d.querySelector('.slot'))-floor(d.querySelector('h2')))}});
     return {own:R.classList.contains('own'),links:shown('.snav'),get:shown('.getapp'),getit:shown('#getit'),full,steps,ring,body:parseFloat(getComputedStyle(document.querySelector('#watch p')).fontSize),wide:R.scrollWidth}});
   if(!cl.own)fails.push('the page was not let to bring the viewer back itself');
   if(cl.links)fails.push('the section links row still shows under the bar');
   if(cl.get)fails.push('a Download key shows inside the app');
   if(cl.getit)fails.push('"How do I get it?" shows inside the app');
   for(const st of cl.steps){if(st.floor>1)fails.push(st.id+': its name stands '+Math.round(st.floor)+' off the floor of its letter');if(!st.order)fails.push(st.id+': the letter and name, the words and the picture are not in that order');if(st.words<cl.full-2)fails.push(st.id+': its words are '+Math.round(st.words)+' wide, the page gives '+Math.round(cl.full));if(st.pic<cl.full-2)fails.push(st.id+': its picture is '+Math.round(st.pic)+' wide, the page gives '+Math.round(cl.full))}
   if(cl.ring.length)fails.push('a line is drawn round '+[...new Set(cl.ring)].join(', '));
   if(cl.body<17)fails.push('the steps\' words are '+cl.body+', under 17');
   if(cl.wide>w+1)fails.push('the page is '+cl.wide+' wide on a '+w+' screen');
   // Sign in on the page's bar closes the page and opens the app's own ticket
   await f.evaluate(()=>scrollTo({top:0,behavior:'instant'}));await p.waitForTimeout(400);
   await f.evaluate(()=>document.getElementById('signin').click()).catch(()=>{});await p.waitForTimeout(700);
   const home=await p.evaluate(()=>({site:document.getElementById('site').classList.contains('open'),pane:document.getElementById('pIn').classList.contains('on')&&document.getElementById('sheet').classList.contains('open')}));
   if(home.site||!home.pane)fails.push('Sign in on the page did not bring the viewer back to the app\'s ticket');
   // opened again, the page is whole and the Back key stays aside
   await p.evaluate(()=>history.back());await p.waitForTimeout(600);
   await p.click('#bWhat').catch(()=>fails.push('What is Scenapse could not be opened a second time'));await p.waitForTimeout(2200);
   const again=await p.evaluate(()=>({open:document.getElementById('site').classList.contains('open'),bk:document.querySelector('#site .bk').getBoundingClientRect().width}));
   if(!again.open)fails.push('the page did not open a second time');else if(again.bk>1)fails.push('opened a second time, the Back key floats over the page')}
  await c.close();
  // the website itself: no frame, nothing handed down
  const c2=await b.newContext({viewport:{width:w,height:h},hasTouch:true,isMobile:true,reducedMotion:'reduce'});const p2=await c2.newPage();
  await p2.goto(B+'landing.html');await p2.waitForTimeout(900);
  const web=await p2.evaluate(()=>{const shown=q=>[...document.querySelectorAll(q)].some(e=>{const r=e.getBoundingClientRect(),cs=getComputedStyle(e);return r.width>1&&r.height>1&&cs.display!=='none'&&cs.visibility!=='hidden'});return {sai:document.documentElement.style.getPropertyValue('--sai-top'),inapp:document.documentElement.classList.contains('inapp'),links:shown('.snav'),getit:shown('#getit'),sign:shown('#bar .signin')}});
  if(web.sai||web.inapp)fails.push('opened as a website, the page still acts as if it were in the app');
  if(web.links)fails.push('website on a phone: the section links row still shows');
  if(!web.getit)fails.push('website on a phone: "How do I get it?" is missing');
  if(!web.sign)fails.push('website on a phone: Sign in is missing from the bar');
  await c2.close();
  const tag=w+'x'+h;if(fails.length){bad++;console.log('FAIL  '+tag);[...new Set(fails)].forEach(x=>console.log('   '+x))}else console.log('PASS  '+tag)}
 await b.close();srv.close();console.log('\n'+(ran-bad)+' of '+ran+' set-ups clean');process.exit(bad?1:0)})();
