// The Rack answers the finger (APP-45). In the Android app shell at 384 x 832 with 125% text, with real touches:
// a cassette shows its press the moment the finger lands and lets go on a drag, a scroll and the lift; a tap whose
// finger slips a few pixels still opens the cassette; a real drag to the left shows the keys and opens nothing.
// Signed in with a sample shown, on a phone in both lights: the sample's second line is the word Sample, whole, and
// the card under it is a blank cassette with no second Rack symbol.
//   node android/tools/copy-web.js web && node tools/qa/rack-press.test.js [app www folder]
const {chromium}=require('playwright'),http=require('http'),{spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
const ROOT=path.resolve(process.argv.slice(2).find(a=>a[0]!=='-')||path.join(__dirname,'../../android/www'));
const CAPB=[process.env.CAP_BRIDGE,path.join(__dirname,'../../android/node_modules/@capacitor/android/capacitor/src/main/assets/native-bridge.js')].find(f=>f&&fs.existsSync(f));
if(!CAPB){console.log("Capacitor's native-bridge.js was not found. Run npm install in android/ first, or set CAP_BRIDGE to that file.");process.exit(2)}
const fake=fs.readFileSync(__dirname+'/app-fake-android.js','utf8').replace('/*BRIDGE*/',fs.readFileSync(CAPB,'utf8'));
const T={html:'text/html',js:'text/javascript',css:'text/css',jpg:'image/jpeg',png:'image/png',svg:'image/svg+xml',woff2:'font/woff2',json:'application/json',webp:'image/webp',ico:'image/x-icon'};
const SEEN=JSON.stringify({wireup:1,rack:1,critaique:1,splice:1,world:1,wire:1,reelview:1,wind:1});
let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
(async()=>{const srv=http.createServer((q,r)=>{const f=path.join(ROOT,decodeURIComponent(q.url.split('?')[0]));
  if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);r.end();return}
  r.writeHead(200,{'content-type':T[f.split('.').pop()]||'application/octet-stream'});fs.createReadStream(f).pipe(r)}).listen(0);
 const B='http://localhost:'+srv.address().port+'/',b=await chromium.launch();
 // ---- the press and the tap, with real touches
 const page=async()=>{const c=await b.newContext({viewport:{width:384,height:832},hasTouch:true,isMobile:true});await c.addInitScript(fake);
  await c.addInitScript(seen=>{try{localStorage.setItem('scenapse-seen',seen);localStorage.setItem('scenapse-rk-hint','1');sessionStorage.setItem('scenapse-peek','1')}catch(e){}},SEEN);
  const p=await c.newPage();await p.goto(B+'room.html?peek=1');await p.waitForTimeout(1500);await p.waitForFunction(()=>document.querySelectorAll('#rack .spine').length>1,null,{timeout:15000});await p.addStyleTag({content:'html{text-size-adjust:125%;-webkit-text-size-adjust:125%}'});await p.waitForTimeout(1500);
  const box=await p.evaluate(()=>{document.querySelectorAll('.sc-hint').forEach(e=>e.remove());const r=document.querySelectorAll('#rack .spine')[1];r.scrollIntoView({block:'center'});const q=r.getBoundingClientRect();return {x:q.left,y:q.top,w:q.width,h:q.height}});
  await p.waitForTimeout(400);const s=await c.newCDPSession(p);
  const touch=(type,X,Y)=>s.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:X,y:Y,id:1}]});
  const pressed=()=>p.evaluate(()=>{const r=document.querySelector('#rack .spine.rk-press');return r?getComputedStyle(r).transform:''});
  return {c,p,box,touch,pressed,x:box.x+box.w*.45,y:box.y+box.h/2}};
 {const t=await page();await t.touch('touchStart',t.x,t.y);await t.p.waitForTimeout(140);const tr=await t.pressed();
  ok(/matrix\(0\.9/.test(tr),'the cassette shows its press while the finger is down'+(tr?'':' (no press state)'));
  await t.touch('touchEnd');await t.p.waitForTimeout(900);ok(/cassette\.html/.test(t.p.url()),'and the tap opens it');await t.c.close()}
 for(const [dx,dy] of [[-9,3],[6,-4],[-11,2]]){const t=await page();await t.touch('touchStart',t.x,t.y);await t.p.waitForTimeout(70);await t.touch('touchMove',t.x+dx/2,t.y+dy/2);await t.p.waitForTimeout(70);await t.touch('touchMove',t.x+dx,t.y+dy);await t.p.waitForTimeout(70);
  await t.touch('touchEnd');await t.p.waitForTimeout(900);ok(/cassette\.html/.test(t.p.url()),'a tap that slips '+dx+', '+dy+' still opens the cassette');await t.c.close()}
 {const t=await page();await t.touch('touchStart',t.x+60,t.y);for(let i=1;i<=8;i++){await t.p.waitForTimeout(30);await t.touch('touchMove',t.x+60-i*14,t.y+1)}
  ok(!(await t.pressed()),'a drag lets the press go');await t.touch('touchEnd');await t.p.waitForTimeout(700);
  ok(await t.p.evaluate(()=>!!document.querySelector('#rack .spine.rk-out')&&/room\.html/.test(location.pathname)),'a real drag to the left shows the keys and opens nothing');await t.c.close()}
 {const t=await page();await t.touch('touchStart',t.x,t.y);for(let i=1;i<=6;i++){await t.p.waitForTimeout(30);await t.touch('touchMove',t.x+1,t.y-i*9)}
  ok(!(await t.pressed()),'a scroll lets the press go');await t.touch('touchEnd');await t.p.waitForTimeout(500);
  ok(/room\.html/.test(t.p.url())&&!(await t.p.evaluate(()=>!!document.querySelector('.rk-press'))),'and opens nothing, with no press left on');await t.c.close()}
 await b.close();srv.close();
 // ---- signed in, a sample shown
 const PORT=8799,A='http://127.0.0.1:'+PORT,data=fs.mkdtempSync(path.join(os.tmpdir(),'sc-'));
 const be=spawn('python3',['-m','uvicorn','app:app','--port',String(PORT)],{cwd:path.join(__dirname,'../../backend'),env:Object.assign({},process.env,{SCENAPSE_DATA:data,SCENAPSE_LANDING:path.join(__dirname,'../../web')}),stdio:'ignore'});
 try{
  for(let i=0;i<60;i++){try{await fetch(A+'/api/version');break}catch(e){await new Promise(r=>setTimeout(r,500))}}
  const tok=(await (await fetch(A+'/api/signup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'S',watcher_name:'rp.s',email:'rp@x.io',password:'longenough'})})).json()).token;
  const b2=await chromium.launch();
  for(const lights of [0,1]){const tag=lights?'lights on: ':'lights off: ';
   const c=await b2.newContext({viewport:{width:384,height:832},hasTouch:true,isMobile:true});
   await c.addInitScript(([t,l,seen])=>{sessionStorage.setItem('scenapse-web-token',t);localStorage.setItem('scenapse-seen',seen);localStorage.setItem('scenapse-rk-hint','1');localStorage.setItem('scenapse-split','1');if(l)localStorage.setItem('scenapse-lights','1');
    document.addEventListener('DOMContentLoaded',()=>{const st=document.createElement('style');st.textContent='.cns-ov{display:none!important}html{text-size-adjust:125%;-webkit-text-size-adjust:125%}';document.head.appendChild(st)})},[tok,lights,SEEN]);
   const p=await c.newPage();p.on('pageerror',e=>{console.log('ERR',e.message);fail++});await p.goto(A+'/room.html');await p.waitForTimeout(4200);
   await p.evaluate(()=>{const k=document.querySelector('#racksec .rhead .cp-see');if(k)k.click()});await p.waitForTimeout(1400);
   const m=await p.evaluate(()=>{const o=[],r=document.querySelector('#rack .spine[data-id="filmx"]');if(!r)return ['the sample is not in the Rack'];
    const sm=r.querySelector('.rk-l2 small'),k=sm&&sm.querySelector('.lo-smp');if(!k)o.push('no Sample mark');else{const q=k.getBoundingClientRect(),s=sm.getBoundingClientRect();if(q.width<20||q.right>s.right+.5)o.push('the Sample mark is cut');
     if(sm.scrollWidth>sm.clientWidth+1)o.push('the second line is cut ('+sm.scrollWidth+' in '+sm.clientWidth+')')}
    const t=r.querySelector('strong');if(t.scrollWidth>t.clientWidth+1||t.scrollHeight>t.clientHeight+1)o.push('the title is cut');
    const sl=document.getElementById('lo-slot');if(!sl||!sl.offsetWidth)o.push('no card under the sample');else{
     const vis=e=>{const q=e.getBoundingClientRect();return q.width>0&&q.height>0&&getComputedStyle(e).display!=='none'};
     if([...sl.querySelectorAll('span:first-child svg')].some(vis))o.push('the card still draws a Rack symbol');
     const words=[...sl.querySelectorAll('.lo-sh *')].filter(e=>!e.children.length&&vis(e)).map(e=>e.textContent.trim()).join(' | ');
     if(words!=='Your first cassette | WIRE a film to fill it')o.push('the card reads: '+words);
     [...sl.querySelectorAll('.lo-p b,.lo-p small')].forEach(e=>{if(e.scrollWidth>e.clientWidth+1)o.push('"'+e.textContent+'" is cut')});
     const w=sl.querySelector('.lo-win');if(!w||!vis(w))o.push('the blank cassette has no window');
     const a=sl.getBoundingClientRect(),q=r.getBoundingClientRect();if(Math.abs(a.left-q.left)>1||Math.abs(a.right-q.right)>1)o.push('the card and the cassette do not line up: '+[a.left,q.left,a.right,q.right].map(Math.round).join(' '));
     if(a.right>innerWidth)o.push('the card runs off the screen')}
    if(document.documentElement.scrollWidth>innerWidth+1)o.push('the page is wider than the screen');return o});
   ok(!m.length,tag+'a shown sample reads Sample, and the card under it is a blank cassette'+(m.length?'\n   '+m.join('\n   '):''));
   if(process.argv.includes('--shots')){await p.evaluate(()=>document.getElementById('rackh').scrollIntoView({block:'start'}));await p.waitForTimeout(300);await p.screenshot({path:path.join(os.tmpdir(),'rack-sample'+(lights?'-on':'')+'.png')})}
   await c.close()}
  await b2.close();
 }finally{be.kill()}
 console.log(fail?fail+' FAILED':'ALL PASS');process.exit(fail?1:0)})();
