// The Room's question (APP-36): "What's first to WIRE up?" until the viewer has started a WIRE up, "What's next?" from
// then on, on a phone, a tablet and a laptop. The longer line must stay on its row: clear of the lamp, the ticket bar
// and the first cassette, and on the same left line as the Rack title's mark on a phone.
// Run: node room-first.test.js   (needs the backend's Python packages; exit 0 = pass)
const pw=require('playwright'),{spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
const PORT=8796,B='http://127.0.0.1:'+PORT;let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const J=async(p,body,tok)=>{const r=await fetch(B+p,{method:body?'POST':'GET',headers:Object.assign({'Content-Type':'application/json'},tok?{Authorization:'Bearer '+tok}:{}),body:body?JSON.stringify(body):undefined});return r.json()};
(async()=>{
const data=fs.mkdtempSync(path.join(os.tmpdir(),'sc-'));
const srv=spawn('python3',['-m','uvicorn','app:app','--port',String(PORT)],{cwd:path.join(__dirname,'../../backend'),env:Object.assign({},process.env,{SCENAPSE_DATA:data,SCENAPSE_LANDING:path.join(__dirname,'../../web')}),stdio:'ignore'});
for(let i=0;i<60;i++){try{await fetch(B+'/api/health');break}catch(e){await new Promise(r=>setTimeout(r,300))}}
const web=(await J('/api/signup',{name:'S',watcher_name:'rf.s',email:'rf@x.io',password:'longenough'})).token;
const b=await pw.chromium.launch();
const sample={id:'obsession',t:'Sinners',y:2025,c1:'#2A0D07',ac:'#F4C411',p:'img/sinners.jpg',min:137,at:Date.now()-3600000,date:'Tue 22 Dec',time:'12:42 PM',service:'HBO Max',mode:'Streaming',place:'Home',seen:[[0,.06]],need:'introspect',said:[],kind:'single'};
const open=async(w,h,app,seed,wired)=>{const c=await b.newContext({viewport:{width:w,height:h},hasTouch:w<700,isMobile:w<700});const pg=await c.newPage();pg.on('pageerror',e=>{if(/Transition|ViewTransition/.test(e.message))return;console.log('ERR',e.message);fail++});
 await pg.addInitScript(([t,app,s,wd])=>{sessionStorage.setItem('scenapse-web-token',t);if(wd&&!localStorage.getItem('rf-w')){localStorage.setItem('scenapse-wired','1');localStorage.setItem('rf-w','1')}
  try{localStorage.setItem('scenapse-seen',JSON.stringify({wireup:1,rack:1,critaique:1,splice:1,world:1,wire:1,reelview:1,wind:1}))}catch(e){}
  document.addEventListener('DOMContentLoaded',()=>{const st=document.createElement('style');st.textContent='.cns-ov{display:none!important}';document.head.appendChild(st)});if(app)window.ScenapseApp={server:location.origin,refreshWebToken(){}}},[web,app,seed,wired]);
 await pg.goto(B+'/room.html');await pg.waitForTimeout(3500);return pg};
const line=pg=>pg.evaluate(()=>document.getElementById('nxq').textContent.replace(/\s+/g,' ').trim());
// where the question's words are, against the things beside and under it
const fit=pg=>pg.evaluate(()=>{const h=document.getElementById('nxq'),rg=document.createRange();rg.selectNodeContents(h);const t=rg.getBoundingClientRect(),vis=e=>e&&e.getBoundingClientRect().width>0&&getComputedStyle(e).display!=='none'&&getComputedStyle(e).visibility!=='hidden';
 const hit=(a,e)=>{if(!vis(e))return false;const r=e.getBoundingClientRect();return a.left<r.right-1&&a.right>r.left+1&&a.top<r.bottom-1&&a.bottom>r.top+1};const o=[];
 const lamp=[...document.querySelectorAll('.rp-hang img,svg.rp-pend,svg.rp-lamp')].filter(vis);if(lamp.some(e=>hit(t,e)))o.push('over the lamp');
 if(hit(t,document.querySelector('.sw-bar')))o.push('over the ticket bar');if(hit(t,document.getElementById('wireup')))o.push('over the first cassette');
 if(t.right>innerWidth-8||t.left<8)o.push('off the screen');
 const ic=document.querySelector('#rackh .sc-ic,#rackh svg');return{o,left:Math.round(t.left),rack:ic?Math.round(ic.getBoundingClientRect().left):null,lines:Math.round(t.height/parseFloat(getComputedStyle(h).lineHeight)||1)}});
for(const [w,h,app,tag] of [[390,844,true,'phone app'],[320,568,true,'smallest phone'],[360,780,true,'Android phone'],[900,1000,false,'tablet'],[1366,900,false,'laptop'],[1920,1080,false,'wide laptop']]){
 let pg=await open(w,h,app,null,false);
 ok(await line(pg)==='What\u2019s first to WIRE up?',tag+': a new viewer is asked "What\u2019s first to WIRE up?"');
 let f=await fit(pg);ok(!f.o.length,tag+': the first question is clear of what is around it'+(f.o.length?' ('+f.o.join(', ')+')':''));
 if(w<=640)ok(f.rack!==null&&Math.abs(f.left-f.rack)<=1,tag+': it starts on the Rack title\u2019s left line ('+f.left+' and '+f.rack+')');
 // the shelf's one small label (APP-37): shown once, above the cassettes, on the same left line on a phone
 const lb=await pg.evaluate(()=>{const v=[...document.querySelectorAll('.nxl')].filter(e=>e.getBoundingClientRect().width>0&&getComputedStyle(e).display!=='none');if(v.length!==1)return{n:v.length};const r=v[0].getBoundingClientRect(),rg=document.createRange();rg.selectNodeContents(v[0]);const k=[...document.querySelectorAll('.ap-shelf>.kas,.nxs>.kas')].filter(e=>e.getBoundingClientRect().width>0)[0].getBoundingClientRect();const q=document.getElementById('nxq').getBoundingClientRect();return{n:1,t:v[0].textContent.trim(),above:r.bottom<=k.top+1,below:r.top>=q.top,left:Math.round(rg.getBoundingClientRect().left)}});
 ok(lb.n===1&&lb.t.length>0&&lb.t.length<=28&&lb.above,tag+': one small label sits above the suggestion cassettes'+(lb.n===1?' ("'+lb.t+'")':' ('+lb.n+' shown)'));
 if(w<=640)ok(lb.left===f.left,tag+': the label starts on the same left line as the question');
 // a WIRE up pressed: the question changes at once and stays changed
 await pg.evaluate(()=>window.scenapseWired());ok(await line(pg)==='What\u2019s next?',tag+': after a WIRE up starts it reads "What\u2019s next?"');
 f=await fit(pg);ok(!f.o.length,tag+': "What\u2019s next?" is clear of what is around it'+(f.o.length?' ('+f.o.join(', ')+')':''));
 await pg.reload();await pg.waitForTimeout(3000);ok(await line(pg)==='What\u2019s next?',tag+': it is still "What\u2019s next?" after the page is opened again');
 await pg.context().close()}
// a Watch kept on this device counts as started, with no mark yet
let pg=await open(390,844,true,null,false);await pg.evaluate(w=>{ScenapseWatches.save(w);localStorage.removeItem('scenapse-wired')},sample);await pg.reload();await pg.waitForTimeout(3500);   // saved the way the page saves it, so it carries its viewer
ok(await line(pg)==='What\u2019s next?','a Watch on the device: "What\u2019s next?"');
ok(await pg.evaluate(()=>localStorage.getItem('scenapse-wired')==='1'),'and the device remembers it');await pg.context().close();
// the practice Watch window is a WIRE up too
pg=await open(1366,900,false,null,false);await pg.evaluate(()=>{ScenapseWatch.open('obsession')});await pg.waitForTimeout(600);ok(await line(pg)==='What\u2019s next?','opening the Watch window turns the question');await pg.context().close();
// signing out forgets it, so the next viewer on this device starts at the first question
pg=await open(1366,900,false,null,true);ok(await line(pg)==='What\u2019s next?','a marked device: "What\u2019s next?"');
const src=fs.readFileSync(path.join(__dirname,'../../web/shared/profile.js'),'utf8');ok(/pf-out[\s\S]{0,300}removeItem\("scenapse-wired"\)/.test(src),'signing out clears the mark');await pg.context().close();
await b.close();srv.kill();console.log(fail?fail+' FAILED':'ALL PASS');process.exit(fail?1:0)})();
