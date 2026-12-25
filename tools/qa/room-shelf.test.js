// The Room's "Take one for a spin" shelf stays fresh (APP-44): a film the viewer has seen makes way for a new one.
// A local server and a stand-in list of this week's films (the server here has no film catalogue key): the page asks
// the real /api/shelf for what the viewer has seen, and the test hands it the fresh films.
// Phone app and laptop: a new viewer keeps the four cassettes; a Watch in the Rack, a film brought into Seen before and a
// Watch kept on the device each change only their own cassette; the fresh film is whole (name, kind, picture, WIRE up
// carries its catalogue number); the next visit paints it at once; a fresh film that gets watched is changed too;
// nothing fresh to give leaves the cassette alone; signed out nothing changes.
// Run: node room-shelf.test.js   (needs the backend's Python packages; exit 0 = pass)
const pw=require('playwright'),{spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
const PORT=8797,B='http://127.0.0.1:'+PORT;let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const J=async(p,body,tok)=>{const r=await fetch(B+p,{method:body?'POST':'GET',headers:Object.assign({'Content-Type':'application/json'},tok?{Authorization:'Bearer '+tok}:{}),body:body?JSON.stringify(body):undefined});return r.json()};
const OWN=['Sinners','Mad Max: Fury Road','Knives Out','Across the Spider-Verse'];
const POOL=[['Paper Lanterns','Music','img/p-lalaland.jpg',901],['The Long Night Ferry to the Far Side of Nowhere','Thriller','img/p-llewyn.jpg',902],['Glass Harbor','Drama','img/p-almost.jpg',903],['Low Notes',null,'img/p-whiplash.jpg',904],['Backbeat','Comedy','img/p-sing.jpg',905]]
 .map(([title,genre,img,id])=>({tmdb_id:id,ref:'tmdb:'+id,title,year:2026,poster:img,wide:img,genre}));
(async()=>{
const data=fs.mkdtempSync(path.join(os.tmpdir(),'sc-'));
const srv=spawn('python3',['-m','uvicorn','app:app','--port',String(PORT)],{cwd:path.join(__dirname,'../../backend'),env:Object.assign({},process.env,{SCENAPSE_DATA:data,SCENAPSE_LANDING:path.join(__dirname,'../../web')}),stdio:'ignore'});
for(let i=0;i<60;i++){try{await fetch(B+'/api/health');break}catch(e){await new Promise(r=>setTimeout(r,300))}}
const b=await pw.chromium.launch();
let N=0;
const viewer=async()=>{const n='sf'+(++N);const web=(await J('/api/signup',{name:'S',watcher_name:n+'.s',email:n+'@x.io',password:'longenough'})).token;
 const ext=(await J('/api/signin',{who:n+'.s',password:'longenough',device:'ext',label:'Chrome on Windows'})).token;
 const me=(await J('/api/me',null,web));return {web,ext,vid:(me.viewer||me).id}};
const watch=async(v,title)=>{await J('/api/watches',{title,service:'Netflix',duration_s:6400,media_s:0,wall_ms:Date.now()-400000},v.ext);
 const wid=(await J('/api/watches/current',null,v.ext)).current_watch.id;await J('/api/watches/'+wid+'/events',{kind:'end',wall_ms:Date.now()},v.ext)};
// the shelf as a viewer sees it: each cassette's name, kind, picture, catalogue number, and whether it is whole on screen
const shelf=pg=>pg.evaluate(()=>[].slice.call(document.querySelectorAll('#wireup,.kas.ksm,.kas.ap-k2')).map(k=>{const r=k.getBoundingClientRect(),t=k.querySelector('.kt'),tr=t.getBoundingClientRect(),kr=k.querySelector('.kin').getBoundingClientRect();
 return {t:t.textContent,kk:k.querySelector('.kk').textContent,al:k.getAttribute('aria-label'),ref:k.dataset.ref||'',img:getComputedStyle(k).getPropertyValue('--img'),w:Math.round(r.width),h:Math.round(r.height),inside:tr.left>=kr.left-1&&tr.right<=kr.right+1&&tr.height>0}}));
const names=s=>s.map(x=>x.t);
// context: one device. pool = this week's films as the server would send them; less what the page says is on the shelf already
const device=async(w,h,app,v,opt)=>{opt=opt||{};const cx=await b.newContext({viewport:{width:w,height:h}});const st={pool:opt.pool||POOL,asks:0};
 await cx.addInitScript(([t,app,s])=>{if(t)sessionStorage.setItem('scenapse-web-token',t);if(s&&!localStorage.getItem('scenapse-watches'))localStorage.setItem('scenapse-watches',JSON.stringify([s]));
  document.addEventListener('DOMContentLoaded',()=>{const e=document.createElement('style');e.textContent='.cns-ov{display:none!important}';document.head.appendChild(e)});if(app)window.ScenapseApp={server:location.origin,refreshWebToken(){}}},[v&&v.web,app,opt.seed||null]);
 await cx.route('**/api/shelf*',async route=>{st.asks++;const r=await route.fetch(),d=await r.json(),u=new URL(route.request().url()),have=u.searchParams.getAll('t').map(x=>x.toLowerCase());
  d.films=st.pool.filter(f=>have.indexOf(f.title.toLowerCase())<0&&!(st.watched||[]).includes(f.title));st.q=u.searchParams.getAll('t');await route.fulfill({response:r,json:d})});
 const open=async(ms)=>{const pg=await cx.newPage();pg.on('pageerror',e=>{console.log('ERR',e.message);fail++});await pg.goto(B+'/room.html');await pg.waitForTimeout(ms||3200);return pg};
 return {cx,st,open}};

// signed out: the sample shelf, and the server is never asked
{const d=await device(1366,900,false,null);const pg=await d.open();const s=await shelf(pg);
 ok(names(s).join('|')===OWN.join('|')&&d.st.asks===0,'signed out: the four sample cassettes, nothing asked');await d.cx.close()}

for(const [w,h,app] of [[390,844,true],[384,832,true],[1366,900,false]]){
 const tag=(app?'phone app ':'laptop ')+w+': ';
 // a new viewer: nothing seen, nothing changes
 let v=await viewer(),d=await device(w,h,app,v),pg=await d.open(),s=await shelf(pg);
 ok(names(s).join('|')===OWN.join('|'),tag+'a new viewer keeps the four cassettes'+' ('+names(s).join(', ')+')');
 ok(d.st.asks>=1&&(d.st.q||[]).join('|')===OWN.join('|'),tag+'the page asked about its four films');
 const size0=s.map(x=>x.w+'x'+x.h).join(' ');await pg.close();
 // one Watch in the Rack, one film in Seen before
 await watch(v,'Mad Max: Fury Road');
 await J('/api/me/history',{source:'lb',items:[{title:'Knives Out',year:2019}]},v.web);
 pg=await d.open();s=await shelf(pg);
 ok(s[0].t==='Sinners'&&s[3].t==='Across the Spider-Verse',tag+'the two unseen cassettes keep their films and places');
 ok(s[1].t==='Paper Lanterns'&&s[2].t===POOL[1].title,tag+'the watched film and the Seen before film each made way ('+s[1].t+' / '+s[2].t.slice(0,18)+')');
 ok(s[1].kk==='Music'&&s[1].ref==='tmdb:901'&&s[1].al==='WIRE up Paper Lanterns'&&/p-lalaland/.test(s[1].img),tag+'a fresh cassette carries its kind, picture, label and catalogue number');
 ok(s.every(x=>x.inside)&&s.map(x=>x.w+'x'+x.h).join(' ')===size0,tag+'every name stays inside its cassette, a long one too, and no cassette changed size');
 ok(await pg.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),tag+'the page is no wider than the screen');
 // WIRE up on a fresh cassette starts that film by its catalogue number
 const sent=await pg.evaluate(()=>{let got=null;const S=window.ScenapseStart,o=S.open;S.open=a=>{got=a;return true};document.querySelectorAll('#wireup,.kas.ksm,.kas.ap-k2')[1].click();S.open=o;return got});
 ok(sent&&sent.title==='Paper Lanterns'&&sent.film_ref==='tmdb:901',tag+'WIRE up on it starts Paper Lanterns by its catalogue number');
 await pg.close();
 // the next visit: painted from what the device kept, before the server answers
 d.st.hold=true;await d.cx.unroute('**/api/shelf*');await d.cx.route('**/api/shelf*',()=>{});
 pg=await d.open(1500);s=await shelf(pg);ok(s[1].t==='Paper Lanterns'&&s[2].t===POOL[1].title,tag+'the next visit shows the fresh films at once, with no answer yet');await pg.close();
 await d.cx.close();
 // the fresh film gets watched: it makes way too; the other fresh film stays where it is
 d=await device(w,h,app,v);pg=await d.open();await pg.close();await watch(v,'Paper Lanterns');d.st.watched=['Paper Lanterns'];
 pg=await d.open();s=await shelf(pg);
 ok(s[1].t==='Glass Harbor'&&s[2].t===POOL[1].title&&s[0].t==='Sinners',tag+'a fresh film that was watched is changed, the rest stay ('+names(s).map(x=>x.slice(0,14)).join(', ')+')');
 ok(s[3].t==='Across the Spider-Verse',tag+'and the last cassette is still its own');await pg.close();
 // a fresh film with no kind
 d.st.watched=['Paper Lanterns','Glass Harbor'];await watch(v,'Glass Harbor');pg=await d.open();s=await shelf(pg);
 ok(s[1].t==='Low Notes'&&s[1].kk==='Film',tag+'a film with no kind is marked Film');await pg.close();await d.cx.close();
 // nothing fresh to give: the seen cassette stays, never an empty place
 v=await viewer();await watch(v,'Knives Out');d=await device(w,h,app,v,{pool:[]});pg=await d.open();s=await shelf(pg);
 ok(names(s).join('|')===OWN.join('|'),tag+'with nothing fresh to give the shelf is left whole');await pg.close();await d.cx.close();
 // a Watch kept only on this device counts as seen
 v=await viewer();const seed={id:'obsession',t:'Sinners',y:2025,c1:'#2A0D07',ac:'#F4C411',p:'img/sinners.jpg',min:137,at:Date.now()-3600000,date:'Tue 22 Dec',time:'12:42 PM',service:'HBO Max',mode:'Streaming',place:'Home',seen:[[0,.06]],need:'introspect',said:[],kind:'single',vid:v.vid};
 d=await device(w,h,app,v,{seed});pg=await d.open();s=await shelf(pg);
 ok(s[0].t==='Paper Lanterns'&&s[1].t==='Mad Max: Fury Road',tag+'a Watch kept on the device changes the big cassette');
 ok(s[0].inside&&s[0].kk==='Music',tag+'the big cassette wears the fresh film whole');
 // the answer is kept on this device for the next visit
 const kept=await pg.evaluate(()=>localStorage.getItem('scenapse-shelf'));ok(/Paper Lanterns/.test(kept||''),tag+'the answer is kept on the device');
 await pg.close();await d.cx.close();
}
await b.close();srv.kill();console.log(fail?fail+' FAILED':'ALL PASS');process.exit(fail?1:0)})();
