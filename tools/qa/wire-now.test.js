// "I want to watch" with WHEN on Now (APP-29): the ticket ends on WIRE up, books nothing, and opens the WIRE up window
// with the ticket's choices. Run: node wire-now.test.js   (needs the backend's Python packages; exit 0 = pass)
const pw=require('playwright'),{spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
const PORT=8792,B='http://127.0.0.1:'+PORT;let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const J=async(p,body,tok)=>{const r=await fetch(B+p,{method:body?'POST':'GET',headers:Object.assign({'Content-Type':'application/json'},tok?{Authorization:'Bearer '+tok}:{}),body:body?JSON.stringify(body):undefined});return r.json()};
(async()=>{
const data=fs.mkdtempSync(path.join(os.tmpdir(),'sc-'));
const srv=spawn('python3',['-m','uvicorn','app:app','--port',String(PORT)],{cwd:path.join(__dirname,'../../backend'),env:Object.assign({},process.env,{SCENAPSE_DATA:data,SCENAPSE_LANDING:path.join(__dirname,'../../web')}),stdio:'ignore'});
for(let i=0;i<60;i++){try{await fetch(B+'/api/health');break}catch(e){await new Promise(r=>setTimeout(r,300))}}
const web=(await J('/api/signup',{name:'S',watcher_name:'nw.s',email:'nw@x.io',password:'longenough'})).token;
const ext=(await J('/api/signin',{who:'nw.s',password:'longenough',device:'ext',label:'Chrome on Windows'})).token;
const b=await pw.chromium.launch();
for(const [w,h,tag] of [[1366,900,'d'],[390,800,'p']]){
const pg=await b.newPage({viewport:{width:w,height:h},deviceScaleFactor:2});pg.on('pageerror',e=>{console.log('ERR',e.message);fail++});
await pg.addInitScript(([t])=>{sessionStorage.setItem('scenapse-web-token',t);document.addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent='.cns-ov{display:none!important}';document.head.appendChild(s)})},[web]);
await pg.goto(B+'/room.html');await pg.waitForTimeout(3500);
await pg.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='Not now'&&x.offsetParent);if(b)b.click()});
await pg.evaluate(()=>ScenapsePlan.open({title:'Sinners',year:2025,runtime_s:8220}));await pg.waitForTimeout(900);
const T=()=>pg.evaluate(()=>document.querySelector('.sw-win').innerText.replace(/\s+/g,' '));
await pg.click('[data-how=streaming]');await pg.waitForTimeout(700);
{const c=await pg.evaluate(()=>{const g=k=>{const b=document.querySelector('.sw-st[data-s="'+k+'"]');return{t:b.querySelector('.sw-lab span').textContent,ok:b.classList.contains('ok'),solid:getComputedStyle(b).opacity==='1'}};return{where:g('where'),when:g('when'),who:g('who'),foot:(document.querySelector('.sw-foot')||document.querySelector('.sw-win')).innerText}});
ok(c.where.t==='Pick'&&c.when.t===''&&!c.when.ok,tag+' on WHERE the chain says Pick, and WHEN says nothing yet (was "Now" twice)');ok(c.when.solid&&c.who.solid,tag+' steps ahead stay solid, so the tape never shows through their words');}
await pg.evaluate(()=>document.querySelector('.sw-pl[data-p]').click());await pg.waitForTimeout(700);
let t=await T();ok(/When\?/.test(t)&&/Now WIRE up right away/.test(t)&&/Later Pick a day and time/.test(t),tag+' WHEN shows Now and Later');
ok(await pg.evaluate(()=>document.querySelector('[data-now="1"]').getAttribute('aria-pressed')==='true'&&!document.querySelector('.sw-cal2')),tag+' Now is chosen first, no calendar');

await pg.click('[data-now="0"]');await pg.waitForTimeout(300);ok(await pg.evaluate(()=>!!document.querySelector('.sw-cal2')),tag+' Later brings the calendar back');
await pg.click('[data-now="1"]');await pg.waitForTimeout(700);
await pg.click('[data-mode=single]');await pg.waitForTimeout(700);t=await T();
ok(/Ready to WIRE up/.test(t)&&/When Now/i.test(t)&&!/Remind me/.test(t),tag+' last step: no reminders or calendar');
ok((await pg.evaluate(()=>document.querySelector('.sw-book').textContent))==='WIRE up',tag+' the last key is WIRE up');

await pg.click('.sw-book');await pg.waitForTimeout(1200);
ok(await pg.evaluate(()=>!document.querySelector('.sw-win')&&!document.querySelector('.wst').hidden),tag+' the ticket closes and the WIRE up window opens');
const d=await J('/api/wire/start',null,web);ok(d.start&&d.start.title==='Sinners'&&d.start.how==='single',tag+' the press carries the ticket choices');
ok((await J('/api/plans',null,web)).plans.length===0,tag+' nothing was booked');
await pg.evaluate(()=>ScenapseStart.close());await pg.close()}
await b.close();srv.kill();console.log(fail?fail+' FAILED':'ALL PASS');process.exit(fail?1:0)})();
