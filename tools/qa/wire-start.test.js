// One route for WIRE up (APP-29): the window on the website and in the phone app, against a real local server.
// The extension is played by calls with its own sign-in. Run: node wire-start.test.js   (needs the backend's Python packages; exit 0 = pass)
const pw=require('playwright'),{spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
const PORT=8791,B='http://127.0.0.1:'+PORT;let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const J=async(p,body,tok)=>{const r=await fetch(B+p,{method:body?'POST':'GET',headers:Object.assign({'Content-Type':'application/json'},tok?{Authorization:'Bearer '+tok}:{}),body:body?JSON.stringify(body):undefined});return r.json()};
(async()=>{
const data=fs.mkdtempSync(path.join(os.tmpdir(),'sc-'));
const srv=spawn('python3',['-m','uvicorn','app:app','--port',String(PORT)],{cwd:path.join(__dirname,'../../backend'),env:Object.assign({},process.env,{SCENAPSE_DATA:data,SCENAPSE_LANDING:path.join(__dirname,'../../web')}),stdio:'ignore'});
for(let i=0;i<60;i++){try{await fetch(B+'/api/health');break}catch(e){await new Promise(r=>setTimeout(r,300))}}
const web=(await J('/api/signup',{name:'S',watcher_name:'rt.s',email:'rt@x.io',password:'longenough'})).token;
const ext=(await J('/api/signin',{who:'rt.s',password:'longenough',device:'ext',label:'Chrome on Windows'})).token;
const b=await pw.chromium.launch();const shots=process.argv.includes('--shots');
const page=async(w,h,app,lights)=>{const pg=await b.newPage({viewport:{width:w,height:h},deviceScaleFactor:shots?2:1});pg.on('pageerror',e=>{console.log('ERR',e.message);fail++});
 await pg.addInitScript(([t,app,lights])=>{sessionStorage.setItem('scenapse-web-token',t);document.addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent='.cns-ov{display:none!important}';document.head.appendChild(s)});if(lights)localStorage.setItem('scenapse-lights','1');if(app)window.ScenapseApp={server:location.origin,refreshWebToken(){}}},[web,app,lights]);
 await pg.goto(B+'/room.html');await pg.waitForTimeout(3500);console.log('  at',pg.url());return pg};
const body=pg=>pg.evaluate(()=>{const e=document.querySelector('.wst');return e&&!e.hidden?e.querySelector('.wst-card').innerText.replace(/\s+/g,' '):''});
const shot=async(pg,n)=>{if(shots)await (await pg.$('.wst-card')).screenshot({path:path.join(os.tmpdir(),'wire-start-'+n+'.png')})};
const press=async pg=>{await pg.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='Not now'&&x.offsetParent);if(b)b.click()});await pg.waitForTimeout(400);await pg.evaluate(()=>document.querySelectorAll('.kas')[0].click());await pg.waitForTimeout(700)};
// ---- laptop website ----
let pg=await page(1366,900,false,false);
await press(pg);let t=await body(pg);ok(/WIRE up/.test(t)&&/Sinners/.test(t),'the cassette opens the WIRE up window, not the sample');
ok(!(await pg.evaluate(()=>{const w=document.querySelector('.ww');return w&&!w.hidden})),'the sample Watch window stays shut');
{const g=await pg.evaluate(()=>{const x=document.querySelector('.wst-x').getBoundingClientRect(),i=document.querySelector('.wst-x svg').getBoundingClientRect(),r=document.querySelector('.wst-st').getBoundingClientRect();return{dx:Math.abs((i.left+i.right)/2-(x.left+x.right)/2),dy:Math.abs((i.top+i.bottom)/2-(x.top+x.bottom)/2),edge:Math.abs(x.right-r.right)}});
ok(!/undefined/.test(t)&&!(await pg.evaluate(()=>/undefined/.test(document.querySelector('.wst-card').innerText))),'no disc prints "undefined" while it is still looking');ok(g.dx<0.6&&g.dy<0.6,'the close mark sits in the middle of its circle');ok(g.edge<0.6,'the circle ends where the rows end');}
ok(await pg.evaluate(()=>{ScenapseStart.close();return true}),'(reopen)');await press(pg);
await pg.waitForTimeout(2500);t=await body(pg);ok(/Extension Chrome on Windows/.test(t),'the extension is found, by name');
ok(/No phone app/.test(t)&&/Get the app/.test(t)&&/WIRE up without my phone/.test(t)&&!/Waiting for the film/.test(t),'extension but no phone app: said before the film step');await shot(pg,'0-nophone');
await pg.click('[data-a=nophone]');await pg.waitForTimeout(300);t=await body(pg);ok(/Without your phone/.test(t)&&/Film not open yet/.test(t),'without the phone: the route carries on');await shot(pg,'0-without');
await J('/api/signin',{who:'rt.s',password:'longenough',device:'phone',label:'Android phone'});await pg.waitForTimeout(2600);t=await body(pg);
ok(/Phone Android phone/.test(t)&&!/Without your phone/.test(t),'the phone signs in: the row turns to found, by name');
ok(/Open it in Chrome on Windows, on/.test(t)&&/Netflix/.test(t)&&/YouTube/.test(t)&&/I will open it myself/.test(t)&&/4 Follow the extension/.test(t),'no service on a plain cassette: it asks where, with the Open choices');await shot(pg,'1-where');
await pg.click('.wst-p:has-text("Netflix")');await pg.waitForTimeout(600);t=await body(pg);
{const q=await J('/api/devices/ping',{},ext);ok(q.wire_start&&q.wire_start.open===true&&q.wire_start.service==='Netflix','one tap on a service: the extension is told to open it there');ok(/Opening Netflix/.test(t),'and the window says so');}
await pg.evaluate(()=>ScenapseStart.close());await pg.waitForTimeout(300);await press(pg);await pg.waitForTimeout(2600);
await pg.click('[data-a=self]');await pg.waitForTimeout(300);t=await body(pg);ok(/Waiting for the film/.test(t),'"I will open it myself" waits for the film');
await pg.evaluate(()=>ScenapseStart.close());await pg.waitForTimeout(300);ok((await J('/api/wire/start',null,web)).start===null,'closing the window takes the press back');
// with a service: the two keys
await pg.evaluate(()=>ScenapseStart.open({title:'Sinners',how:'splice',service:'Netflix'}));await pg.waitForTimeout(2600);t=await body(pg);
ok(/Open it in Chrome on Windows/.test(t)&&/Extension opens the movie in Chrome on Windows/.test(t)&&/I will open it myself/.test(t),'two keys and the small line');await shot(pg,'2-keys');
await pg.click('[data-a=open]');await pg.waitForTimeout(500);
let p=await J('/api/devices/ping',{},ext);ok(p.wire_start&&p.wire_start.open===true&&p.wire_start.how==='splice','the extension hears: open it, and Splice was chosen');
await J('/api/wire/start/seen',{opened:true},ext);await pg.waitForTimeout(2300);t=await body(pg);ok(/Opened Netflix/.test(t),'says the page was opened');await shot(pg,'3-opened');
await J('/api/wire/start/seen',{title:'Whiplash',service:'Netflix',open:true},ext);await pg.waitForTimeout(2300);t=await body(pg);
ok(/Whiplash is playing/.test(t)&&/WIRE up Whiplash/.test(t)&&/Keep waiting for Sinners/.test(t),'another film: it asks');await shot(pg,'4-other');
await pg.click('[data-a=keep]');await pg.waitForTimeout(300);ok(/Opened Netflix/.test(await body(pg))&&!/Whiplash/.test(await body(pg)),'keep waiting');
await J('/api/wire/start/seen',{title:'Sinners',service:'Netflix',open:true},ext);await pg.waitForTimeout(2300);t=await body(pg);
ok(/Film found/.test(t)&&/Follow the extension/.test(t),'film found, follow the extension');await shot(pg,'5-found');
await J('/api/watches',{title:'Sinners',service:'Netflix',duration_s:8000,media_s:0,wall_ms:Date.now()},ext);await pg.waitForTimeout(2400);
ok(/Follow the extension It is on the film/.test(await body(pg)),'the Watch opened: done');await pg.waitForTimeout(4300);ok((await body(pg))==='','and the window closes by itself');
const wid=(await J('/api/watches/current',null,ext)).current_watch.id;await J('/api/watches/'+wid+'/events',{kind:'end',wall_ms:Date.now()},ext);await pg.close();
await J('/api/wire/start',{title:'x'},web);await J('/api/wire/start/seen',{open:false},ext);await J('/api/wire/start/cancel',{},web);
pg=await page(390,800,true,false);await press(pg);await pg.waitForTimeout(2400);await pg.evaluate(()=>ScenapseStart.close());
await pg.evaluate(()=>ScenapseStart.open({title:'Sinners',how:'single',service:'Netflix'}));await pg.waitForTimeout(2600);t=await body(pg);
ok(/Open it in Chrome on Windows/.test(t)&&/On your laptop/.test(t),'phone: the same checks and keys');await shot(pg,'6-phone-keys');
await J('/api/wire/start/seen',{title:'Sinners',service:'Netflix',open:true},ext);await pg.waitForTimeout(2300);t=await body(pg);
ok(/Follow the instructions on the extension/.test(t)&&/Chrome on Windows/.test(t),'phone: Follow the instructions on the extension');await shot(pg,'7-phone-follow');
await pg.evaluate(()=>ScenapseStart.close());await pg.close();
// ---- no extension ----
await J('/api/signout',{},ext);
pg=await page(1366,900,false,true);await press(pg);await pg.waitForTimeout(5200);t=await body(pg);
ok(/No extension here/.test(t)&&/Add the extension/.test(t)&&/Watching on a TV or in a cinema\?/.test(t),'no extension: add it, or the TV and cinema way');await shot(pg,'8-noext-light');
await pg.click('[data-a=tv]');await pg.waitForTimeout(300);ok(/Open Scenapse on your phone/.test(await body(pg)),'the TV and cinema steps');await shot(pg,'9-tv-light');await pg.close();
pg=await page(390,800,true,false);await press(pg);await pg.waitForTimeout(5200);t=await body(pg);ok(/No laptop found/.test(t)&&/Watching on a TV or in a cinema\?/.test(t),'phone, no laptop: says so');await shot(pg,'10-phone-nolaptop');await pg.close();
await b.close();srv.kill();console.log(fail?fail+' FAILED':'ALL PASS');process.exit(fail?1:0)})();
