// Every cassette of the Viewer's own in the Room can be deleted: a real Watch still waiting for its Introspect, and a
// sample Watch that lives in this browser only (no server call for that one). Against a real local server.
// Run: node room-delete.test.js   (needs the backend's Python packages; exit 0 = pass)
const pw=require('playwright'),{spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
const PORT=8793,B='http://127.0.0.1:'+PORT;let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const J=async(p,body,tok)=>{const r=await fetch(B+p,{method:body?'POST':'GET',headers:Object.assign({'Content-Type':'application/json'},tok?{Authorization:'Bearer '+tok}:{}),body:body?JSON.stringify(body):undefined});return r.json()};
(async()=>{
const data=fs.mkdtempSync(path.join(os.tmpdir(),'sc-'));
const srv=spawn('python3',['-m','uvicorn','app:app','--port',String(PORT)],{cwd:path.join(__dirname,'../../backend'),env:Object.assign({},process.env,{SCENAPSE_DATA:data,SCENAPSE_LANDING:path.join(__dirname,'../../web')}),stdio:'ignore'});
for(let i=0;i<60;i++){try{await fetch(B+'/api/health');break}catch(e){await new Promise(r=>setTimeout(r,300))}}
const web=(await J('/api/signup',{name:'S',watcher_name:'rd.s',email:'rd@x.io',password:'longenough'})).token;
const ext=(await J('/api/signin',{who:'rd.s',password:'longenough',device:'ext',label:'Chrome on Windows'})).token;
// a real Watch, ended, no Introspect yet
await J('/api/watches',{title:'Whiplash',service:'Netflix',duration_s:6400,media_s:0,wall_ms:Date.now()-400000},ext);
const wid=(await J('/api/watches/current',null,ext)).current_watch.id;await J('/api/watches/'+wid+'/events',{kind:'end',wall_ms:Date.now()},ext);
const me=(await J('/api/me',null,web));const vid=(me.viewer||me).id;
const b=await pw.chromium.launch();
const sample={id:'obsession',t:'Sinners',y:2025,c1:'#2A0D07',ac:'#F4C411',p:'img/sinners.jpg',min:137,at:Date.now()-3600000,date:'Tue 22 Dec',time:'12:42 PM',service:'HBO Max',mode:'Streaming',place:'Home',seen:[[0,.06]],need:'introspect',said:[],kind:'single',vid};
for(const [w,h,app] of [[390,844,true],[1366,900,false]]){
 const tag=app?'phone app: ':'laptop: ';
 const pg=await b.newPage({viewport:{width:w,height:h}});pg.on('pageerror',e=>{console.log('ERR',e.message);fail++});
 const calls=[];pg.on('request',r=>{if(r.method()==='DELETE')calls.push(r.url())});
 await pg.addInitScript(([t,app,s])=>{sessionStorage.setItem('scenapse-web-token',t);if(!sessionStorage.getItem('rd-seeded')){sessionStorage.setItem('rd-seeded','1');localStorage.setItem('scenapse-watches',JSON.stringify([s]))}
  document.addEventListener('DOMContentLoaded',()=>{const st=document.createElement('style');st.textContent='.cns-ov{display:none!important}';document.head.appendChild(st)});if(app)window.ScenapseApp={server:location.origin,refreshWebToken(){}}},[web,app,sample]);
 await pg.goto(B+'/room.html');await pg.waitForTimeout(3500);
 // a laptop points at a cassette and its key is on the deck; a phone pulls the cassette left and the key is behind it (APP-45)
 const wide=w>=1101,BIN=wide?'#rdeck .dk-acts>.sc-bin':'.rk-tray .rk-key.del';
 const pick=async id=>{if(wide)await pg.hover('.rack .spine[data-id="'+id+'"]');else await pg.evaluate(id=>{const r=document.querySelector('.rack .spine[data-id="'+id+'"]');r.scrollIntoView({block:'center'});window.ScenapseRack.out(r)},id);await pg.waitForTimeout(1200)};
 const bin=()=>pg.evaluate(s=>{const k=document.querySelector(s);if(!k||k.hidden)return null;const r=k.getBoundingClientRect();return {w:Math.round(r.width),h:Math.round(r.height),shown:r.width>0&&getComputedStyle(k).visibility!=='hidden'}},BIN);
 const spines=()=>pg.evaluate(()=>[...document.querySelectorAll('.rack .spine')].map(s=>s.dataset.id));
 let ids=await spines();ok(ids.includes('obsession')&&ids.includes('lw'+wid),tag+'both cassettes are in the Rack');
 // the sample Watch kept on this device
 await pick('obsession');let k=await bin();ok(k&&k.shown&&k.w>=40&&k.h>=40,tag+'a sample Watch kept on the device has the delete key');
 if(process.argv.includes('--shots'))await pg.screenshot({path:path.join(os.tmpdir(),'room-delete-'+(app?'phone':'laptop')+'.png')});
 await pg.click(BIN,{position:{x:12,y:12}});await pg.waitForTimeout(400);
 let q=await pg.evaluate(()=>{const e=document.querySelector('.sc-binq');return e?e.innerText.replace(/\s+/g,' '):''});
 ok(/Delete this cassette\?/.test(q)&&/Sinners, watched Tue 22 Dec/.test(q)&&/on this device only/.test(q),tag+'it asks first, and says it is on this device only');
 if(process.argv.includes('--shots'))await pg.screenshot({path:path.join(os.tmpdir(),'room-delete-ask-'+(app?'phone':'laptop')+'.png')});
 await pg.click('.sc-binq .bq-no');await pg.waitForTimeout(300);ok((await spines()).includes('obsession'),tag+'Keep it keeps it');
 await pick('obsession');await pg.click(BIN,{position:{x:12,y:12}});await pg.waitForTimeout(300);await pg.click('.sc-binq .bq-yes');await pg.waitForTimeout(4500);
 ids=await spines();ok(!ids.includes('obsession')&&ids.includes('lw'+wid),tag+'deleted: it is gone from the Rack, the real Watch stays');
 ok(calls.length===0,tag+'and the server was asked nothing');
 ok((await pg.evaluate(()=>localStorage.getItem('scenapse-watches')))==='[]',tag+'nothing of it is left on the device');
 // the real Watch still waiting for its Introspect
 await pick('lw'+wid);k=await bin();ok(k&&k.shown,tag+'a real Watch waiting for its Introspect has the delete key');
 if(!app){await pg.click(BIN,{position:{x:12,y:12}});await pg.waitForTimeout(300);await pg.click('.sc-binq .bq-yes');await pg.waitForTimeout(5500);
  ok(!(await spines()).includes('lw'+wid)&&calls.some(u=>u.endsWith('/api/watches/'+wid)),tag+'and it deletes on the server');}
 await pg.close();
}
await b.close();srv.kill();console.log(fail?fail+' FAILED':'ALL PASS');process.exit(fail?1:0)})();
