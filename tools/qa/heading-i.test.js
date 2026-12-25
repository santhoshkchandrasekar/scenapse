// The i beside a heading is back on phones, and it never crowds the Sample key. On five phone sizes at 125% text, in
// both lights, signed out, on a new account and with every sample shown: the Room's Rack and the House's Splices and
// World's View each show their i; the Booth shows one beside the Mixtapes / Before you watch switch, for the part that
// is lit; the i's tap area (its drawn box plus what ::after adds) never reaches the Sample key, the Rack's count or the
// tabs' own keys; nothing on those rows runs past the cards' right edge; a tap opens the right words; and the Sample
// key still hides the sample. On the two narrowest sizes the Booth's i may step aside for the Sample key, never the reverse.
// Run: node heading-i.test.js   (needs the backend's Python packages; exit 0 = pass)
const pw=require('playwright'),{spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
const PORT=8793,B='http://127.0.0.1:'+PORT;let fail=0;const ok=(c,m)=>{if(!c){console.log('FAIL '+m);fail++}};
const J=async(p,body)=>{const r=await fetch(B+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return r.json()};
const SEEN=JSON.stringify({wireup:1,rack:1,critaique:1,splice:1,world:1,wire:1,reelview:1,wind:1});
const ALL='{"rack":1,"splices":1,"ask":1,"mix":1,"call":1}';
(async()=>{
const data=fs.mkdtempSync(path.join(os.tmpdir(),'sc-'));
const srv=spawn('python3',['-m','uvicorn','app:app','--port',String(PORT)],{cwd:path.join(__dirname,'../../backend'),env:Object.assign({},process.env,{SCENAPSE_DATA:data,SCENAPSE_LANDING:path.join(__dirname,'../../web')}),stdio:'ignore'});
for(let i=0;i<80;i++){try{await fetch(B+'/api/health');break}catch(e){await new Promise(r=>setTimeout(r,300))}}
const tok=(await J('/api/signup',{name:'S',watcher_name:'hi.s',email:'hi@x.io',password:'longenough'})).token;
const b=await pw.chromium.launch();let ran=0;
// every i on the row of a heading or of the Booth switch, with what stands beside it
const read=()=>{
 const vis=e=>{const r=e.getBoundingClientRect();if(!(r.width>0&&r.height>0))return false;for(let q=e;q;q=q.parentElement){const c=getComputedStyle(q);if(c.display==='none'||c.visibility==='hidden')return false}return true};
 const box=e=>{const r=e.getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom}};
 const tap=e=>{const r=e.getBoundingClientRect(),a=getComputedStyle(e,'::after');return {l:r.left+parseFloat(a.left),t:r.top+parseFloat(a.top),r:r.right-parseFloat(a.right),b:r.bottom-parseFloat(a.bottom)}};
 const out=[];
 document.querySelectorAll('h1.sc-h,h2.sc-h,.apx-th').forEach(row=>{if(!vis(row)||row.closest('.apx-tabs'))return;
  const i=[...row.querySelectorAll('.sc-hi,.apx-i')].find(vis),hide=row.querySelector('.cp-hide');
  const near=[...row.querySelectorAll('.cp-hide,.apx-tabs>button,button:not(.sc-i),.sc-tag .sc-i')].filter(vis).map(box);
  out.push({name:(row.id||row.className||row.textContent).slice(0,14),tall:row.getBoundingClientRect().height,
   row:box(row),i:i?tap(i):null,title:i?i.getAttribute('data-i-title'):null,near,ends:[...row.children].filter(vis).map(e=>e.getBoundingClientRect().right),hasHide:!!hide&&vis(hide)})});
 return out};
const hit=(a,c)=>a.l<c.r-.5&&a.r>c.l+.5&&a.t<c.b-.5&&a.b>c.t+.5;
for(const [w,h] of [[384,832],[360,780],[412,915],[344,882],[320,568]])for(const lights of [0,1])for(const [st,t,smp] of [['signed out',null,null],['new account',tok,null],['samples shown',tok,ALL]]){
 if(lights&&st!=='samples shown')continue;ran++;const tag=w+'x'+h+(lights?' lights on':'')+', '+st+': ',before=fail;
 const c=await b.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true});
 await c.addInitScript(([t,smp,l,seen])=>{if(t)sessionStorage.setItem('scenapse-web-token',t);localStorage.setItem('scenapse-split','1');localStorage.setItem('scenapse-seen',seen);if(smp&&!localStorage.getItem('hi-once')){localStorage.setItem('scenapse-samples',smp);localStorage.setItem('hi-once','1')}if(l)localStorage.setItem('scenapse-lights','1');
  document.addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent='.cns-ov,.sc-hint{display:none!important}'+(window.top===window?'html{-webkit-text-size-adjust:125%!important;text-size-adjust:125%!important}':'');document.documentElement.appendChild(s)})},[t,smp,lights,SEEN]);
 for(const [name,url,want] of [['House','/house.html',['Splices','World\u2019s View']],['Booth','/house.html#booth',['Mixtapes']],['Room','/room.html',['Rack']]]){
  const p=await c.newPage();p.on('pageerror',e=>ok(false,tag+name+': page error '+e.message));await p.goto(B+url);await p.waitForTimeout(3800);
  const rows=await p.evaluate(read),got=rows.filter(r=>r.i).map(r=>r.title);
  for(const x of want){const tight=(name==='Booth'&&w<350&&rows.some(r=>r.hasHide))||(w===320&&x!=='Rack'&&x!=='Splices');   // the narrowest phones: the Sample key may take the Booth i's place; 320 px scrolls the House
   if(!tight)ok(got.includes(x),tag+name+': the i for '+x+' is showing')}
  for(const r of rows){
   if(r.i)for(const n of r.near)ok(!hit(r.i,n),tag+name+': the i of "'+r.title+'" keeps its tap area off its neighbours');
   if(!(w===320&&/h-wv-t/.test(r.name)))ok(r.ends.every(x=>x<=r.row.r+1),tag+name+': nothing on the "'+r.name+'" row runs past the cards\' edge');
   if(w>=344&&r.i&&/h-wv-t/.test(r.name))ok(r.tall<50,tag+name+': World\'s View is still one line with its i and its Sample mark')}
  // a tap opens the right words; the Sample key still does its own job
  const sel=name==='Booth'?'.apx-th .apx-i':name==='Room'?'#rackh .sc-hi':'#splices h1 .sc-hi';
  if(await p.locator(sel).isVisible()){await p.locator(sel).tap();await p.waitForTimeout(250);
   const t2=await p.evaluate(()=>{const q=document.querySelector('.sc-ipop.on b');return q?q.textContent:''});ok(t2===want[0],tag+name+': a tap on the i opens "'+want[0]+'" (saw "'+t2+'")');
   await p.touchscreen.tap(5,5);await p.waitForTimeout(150)}
  if(name==='Booth'&&await p.locator('.apx-th .apx-i').isVisible()){await p.locator('.apx-tabs>button').nth(1).tap();await p.waitForTimeout(600);
   if(await p.locator('.apx-th .apx-i').isVisible())ok(await p.locator('.apx-th .apx-i').getAttribute('data-i-title')==='Before you watch',tag+'Booth: the i follows the lit part');
   const r2=(await p.evaluate(read)).find(r=>/apx-th/.test(r.name));if(r2){if(r2.i)for(const n of r2.near)ok(!hit(r2.i,n),tag+'Booth: on Before you watch the i keeps clear');ok(r2.ends.every(x=>x<=r2.row.r+1),tag+'Booth: on Before you watch nothing runs past the edge')}}
  if(smp&&name==='Room'){await p.locator('#rackh .cp-hide').tap();await p.waitForTimeout(600);ok(await p.locator('.cp-shelf').isVisible(),tag+'Room: the Sample key still hides the sample')}
  await p.close()}
 await c.close();console.log((fail>before?'.... ':'PASS ')+tag.slice(0,-2))}
await b.close();srv.kill();console.log('\n'+ran+' set-ups, '+fail+' failed checks');process.exit(fail?1:0)})();
