// The CritAIque line above the Rack is never the sample for a signed-in viewer (APP-34): with only a sample Watch kept
// on the device, and with a real Watch that has no line yet, the place is empty. Signed out, the sample page keeps it.
// Run: node room-line.test.js   (needs the backend's Python packages; exit 0 = pass)
const pw=require('playwright'),{spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
const PORT=8794,B='http://127.0.0.1:'+PORT;let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const J=async(p,body,tok)=>{const r=await fetch(B+p,{method:body?'POST':'GET',headers:Object.assign({'Content-Type':'application/json'},tok?{Authorization:'Bearer '+tok}:{}),body:body?JSON.stringify(body):undefined});return r.json()};
(async()=>{
const data=fs.mkdtempSync(path.join(os.tmpdir(),'sc-'));
const srv=spawn('python3',['-m','uvicorn','app:app','--port',String(PORT)],{cwd:path.join(__dirname,'../../backend'),env:Object.assign({},process.env,{SCENAPSE_DATA:data,SCENAPSE_LANDING:path.join(__dirname,'../../web')}),stdio:'ignore'});
for(let i=0;i<60;i++){try{await fetch(B+'/api/health');break}catch(e){await new Promise(r=>setTimeout(r,300))}}
const web=(await J('/api/signup',{name:'S',watcher_name:'rl.s',email:'rl@x.io',password:'longenough'})).token;
const ext=(await J('/api/signin',{who:'rl.s',password:'longenough',device:'ext',label:'Chrome on Windows'})).token;
const me=(await J('/api/me',null,web));const vid=(me.viewer||me).id;
const sample={id:'obsession',t:'Sinners',y:2025,c1:'#2A0D07',ac:'#F4C411',p:'img/sinners.jpg',min:137,at:Date.now()-3600000,date:'Tue 22 Dec',time:'12:42 PM',service:'HBO Max',mode:'Streaming',place:'Home',seen:[[0,.06]],need:'introspect',said:[],kind:'single',vid};
const b=await pw.chromium.launch();
// every piece of text on screen in the Rack's CritAIque place, and whether the sample's words are among them
const seen=pg=>pg.evaluate(()=>{const sec=document.querySelector('#racksec'),out=[];if(!sec)return null;
 sec.querySelectorAll('.insight,#lvl-room,#ins2').forEach(box=>{const w=document.createTreeWalker(box,NodeFilter.SHOW_TEXT);let n;while(n=w.nextNode()){const t=n.textContent.trim(),e=n.parentElement;if(!t||!e)continue;const r=e.getBoundingClientRect();let v=r.width>0&&r.height>0;for(let p=e;p&&v;p=p.parentElement){const c=getComputedStyle(p);if(c.display==='none'||c.visibility==='hidden')v=false}if(v)out.push(t)}});return out.join(' ')});
const open=async(w,h,app,tok,seed)=>{const pg=await b.newPage({viewport:{width:w,height:h}});pg.on('pageerror',e=>{console.log('ERR',e.message);fail++});
 await pg.addInitScript(([t,app,s])=>{if(t)sessionStorage.setItem('scenapse-web-token',t);if(s)localStorage.setItem('scenapse-watches',JSON.stringify([s]));
  document.addEventListener('DOMContentLoaded',()=>{const st=document.createElement('style');st.textContent='.cns-ov{display:none!important}';document.head.appendChild(st)});if(app)window.ScenapseApp={server:location.origin,refreshWebToken(){}}},[tok,app,seed]);
 await pg.goto(B+'/room.html');await pg.waitForTimeout(3000);await pg.reload();await pg.waitForTimeout(3500);return pg};   // the second load draws from the saved Rack, as a phone does
const SAMPLE=/Conjuring|Whiplash|Sing Street|still stretches/;
let pg=await open(1366,900,false,null,null);let t=await seen(pg);ok(SAMPLE.test(t),'signed out: the sample page keeps its sample line');await pg.close();
for(const [w,h,app] of [[390,844,true],[1366,900,false]]){
 const tag=app?'phone app: ':'laptop: ';
 pg=await open(w,h,app,web,null);t=await seen(pg);ok(t==='' ,tag+'signed in, empty Rack: no line');await pg.close();
 pg=await open(w,h,app,web,sample);t=await seen(pg);
 ok(await pg.evaluate(()=>!!document.querySelector('.rack .spine[data-id="obsession"]')),tag+'the sample Watch kept on the device is in the Rack');
 ok(t==='',tag+'and it brings no sample line with it'+(t?' (saw: '+t.slice(0,80)+')':''));await pg.close();
}
// a real Watch, ended, nothing written about it yet
await J('/api/watches',{title:'Whiplash',service:'Netflix',duration_s:6400,media_s:0,wall_ms:Date.now()-400000},ext);
const wid=(await J('/api/watches/current',null,ext)).current_watch.id;await J('/api/watches/'+wid+'/events',{kind:'end',wall_ms:Date.now()},ext);
for(const [w,h,app] of [[390,844,true],[1366,900,false]]){
 pg=await open(w,h,app,web,sample);t=await seen(pg);ok(!SAMPLE.test(t.replace(/Reading your Rack/,'')),(app?'phone app: ':'laptop: ')+'a real Watch with no line yet: still no sample line'+(t?' (saw: '+t.slice(0,80)+')':''));await pg.close();
}
await b.close();srv.kill();console.log(fail?fail+' FAILED':'ALL PASS');process.exit(fail?1:0)})();
