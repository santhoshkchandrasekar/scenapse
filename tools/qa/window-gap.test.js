// Windows keep the pages' gaps on phones (APP-42): a heading sits 8 above its part, parts sit 8 apart, a new group
// starts 24 down. Checked in the ticket window, the WIRE up window, Profile and Notifications on three phone sizes.
// Run: node window-gap.test.js   (needs the backend's Python packages; exit 0 = pass)
const pw=require('playwright'),{spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
const PORT=8797,B='http://127.0.0.1:'+PORT;let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const J=async(p,body)=>{const r=await fetch(B+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return r.json()};
(async()=>{
const data=fs.mkdtempSync(path.join(os.tmpdir(),'sc-'));
const srv=spawn('python3',['-m','uvicorn','app:app','--port',String(PORT)],{cwd:path.join(__dirname,'../../backend'),env:Object.assign({},process.env,{SCENAPSE_DATA:data,SCENAPSE_LANDING:path.join(__dirname,'../../web')}),stdio:'ignore'});
for(let i=0;i<60;i++){try{await fetch(B+'/api/health');break}catch(e){await new Promise(r=>setTimeout(r,300))}}
const web=(await J('/api/signup',{name:'S',watcher_name:'wg.s',email:'wg@x.io',password:'longenough'})).token;
const b=await pw.chromium.launch();
for(const [w,h] of [[320,568],[384,832],[480,1040]]){const tag=w+'x'+h;
const pg=await b.newPage({viewport:{width:w,height:h},hasTouch:true,isMobile:true});pg.on('pageerror',e=>{console.log('ERR',e.message);fail++});
await pg.addInitScript(([t])=>{sessionStorage.setItem('scenapse-web-token',t);document.addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent='.cns-ov{display:none!important}';document.head.appendChild(s)})},[web]);
const go=async()=>{await pg.goto(B+'/room.html');await pg.waitForTimeout(3200);await pg.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='Not now'&&x.offsetParent);if(b)b.click()})};
// the room between the first box matching a and the first one matching z, top to bottom
const gap=(a,z)=>pg.evaluate(([a,z])=>{const vis=e=>{const r=e.getBoundingClientRect();return r.width>3&&r.height>3};const A=[...document.querySelectorAll(a)].find(vis),Z=[...document.querySelectorAll(z)].find(vis);
 return A&&Z?Math.round(Z.getBoundingClientRect().top-A.getBoundingClientRect().bottom):null},[a,z]);
const is=async(a,z,want,what)=>{const g=await gap(a,z);ok(g!==null&&Math.abs(g-want)<=1,tag+' '+what+': '+g+' px, wants '+want)};
await go();await pg.evaluate(()=>ScenapsePlan.open({title:'Sinners',year:2025,runtime_s:8220}));await pg.waitForTimeout(900);
await is('.sw-lede','.sw-opts',8,'ticket, the heading and its first card');
await is('.sw-opt2','.sw-opt2+.sw-opt2',8,'ticket, two cards');
await pg.click('[data-how=streaming]');await pg.waitForTimeout(700);
await pg.evaluate(()=>document.querySelector('.sw-pl[data-p]').click());await pg.waitForTimeout(700);
await is('.sw-h3','.sw-where2',8,'ticket WHEN, the heading and the place');await is('.sw-where2','.sw-opts',8,'ticket WHEN, the place and the cards');
await pg.click('[data-mode=single],[data-now="1"]');await pg.waitForTimeout(700);
await pg.evaluate(()=>{const n=document.querySelector('[data-mode=single]');if(n)n.click()});await pg.waitForTimeout(700);
await is('.sw-h3','.sw-recap',8,'ticket last step, the heading and the recap');
await pg.evaluate(()=>{const x=document.querySelector('.sw-close');if(x)x.click()});
await go();await pg.evaluate(()=>document.querySelector('#wireup').click());await pg.waitForTimeout(1500);
await is('.wst-h','.wst-body',8,'WIRE up, the film and its first row');await is('.wst-st','.wst-b',8,'WIRE up, the row and the key');
await go();await pg.evaluate(()=>document.querySelector('.sc-me').click());await pg.waitForTimeout(1500);
await is('.pf-h','.pf-card',8,'Profile, a heading and its card');await is('.pf-card','.pf-card~.pf-h',24,'Profile, a card and the next heading');
await pg.evaluate(()=>document.querySelector('#pf-ntg').click());await pg.waitForTimeout(1500);
await is('.nt-h','.nt-card',8,'Notifications, a heading and its card');await is('.nt-card','.nt-card~.nt-h',24,'Notifications, a card and the next heading');
ok(await pg.evaluate(()=>Math.abs(document.querySelector('.nt-h').getBoundingClientRect().left-document.querySelector('.nt-card').getBoundingClientRect().left)<=1),tag+' Notifications headings start at the card edge');
await pg.close()}
await b.close();srv.kill();console.log(fail?fail+' FAILED':'ALL PASS');process.exit(fail?1:0)})();
