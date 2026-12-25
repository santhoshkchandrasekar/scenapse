// The House and the Booth stay on screen for a signed-in viewer. The Notifications panel (shared/hub.js) styled the bare
// class "hb", which is also the class of the House page's main area, so the whole page was drawn as a hidden side panel.
// The panel's styles now name its own element. The panel itself must still open from Your things in the Room.
// Run: node house-shows.test.js   (needs the backend's Python packages; exit 0 = pass)
const pw=require('playwright'),{spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
const PORT=8797,B='http://127.0.0.1:'+PORT;let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const J=async(p,body,tok)=>{const r=await fetch(B+p,{method:body?'POST':'GET',headers:Object.assign({'Content-Type':'application/json'},tok?{Authorization:'Bearer '+tok}:{}),body:body?JSON.stringify(body):undefined});return r.json()};
(async()=>{
const data=fs.mkdtempSync(path.join(os.tmpdir(),'sc-'));
const srv=spawn('python3',['-m','uvicorn','app:app','--port',String(PORT)],{cwd:path.join(__dirname,'../../backend'),env:Object.assign({},process.env,{SCENAPSE_DATA:data,SCENAPSE_LANDING:path.join(__dirname,'../../web')}),stdio:'ignore'});
for(let i=0;i<60;i++){try{await fetch(B+'/api/health');break}catch(e){await new Promise(r=>setTimeout(r,300))}}
const web=(await J('/api/signup',{name:'S',watcher_name:'hs.s',email:'hs@x.io',password:'longenough'})).token;
const b=await pw.chromium.launch();
const open=async(w,h,phone,url)=>{const c=await b.newContext({viewport:{width:w,height:h},isMobile:phone,hasTouch:phone});const pg=await c.newPage();pg.on('pageerror',e=>{console.log('ERR',e.message);fail++});
 await pg.addInitScript(([t,phone])=>{sessionStorage.setItem('scenapse-web-token',t);if(phone)localStorage.setItem('scenapse-split','1');
  document.addEventListener('DOMContentLoaded',()=>{const st=document.createElement('style');st.textContent='.cns-ov{display:none!important}';document.head.appendChild(st)})},[web,phone]);
 await pg.goto(B+url);await pg.waitForTimeout(4000);return pg};
// the page's main area: drawn, opaque, in the page flow, as wide as the screen allows
const main=pg=>pg.evaluate(()=>{const m=document.querySelector('main.hb');if(!m)return null;const s=getComputedStyle(m),r=m.getBoundingClientRect();return {op:+s.opacity,pos:s.position,w:Math.round(r.width),tf:s.transform,vw:innerWidth}});
for(const [w,h,phone] of [[390,844,true],[1366,900,false]]){
 const tag=phone?'phone: ':'laptop: ';
 for(const [name,url] of [['House','/house.html'],['Booth','/house.html#booth']]){
  const pg=await open(w,h,phone,url);const m=await main(pg);
  ok(!!m&&m.op===1&&m.pos!=='fixed'&&m.tf==='none',tag+'signed in, the '+name+' is drawn in the page'+(m?' (opacity '+m.op+', '+m.pos+')':''));
  ok(!!m&&m.w>=Math.min(m.vw,1366)*.8,tag+'and it is as wide as the screen'+(m?' ('+m.w+' of '+m.vw+')':''));
  const head=await pg.evaluate(k=>{const e=document.querySelector(k);if(!e)return false;const r=e.getBoundingClientRect();return r.width>0&&r.height>0},name==='House'?'#splices h1':'#b-stage');
  ok(head,tag+'its first part is on screen');await pg.context().close();
 }
 // the Notifications panel still opens and still looks like a panel
 const pg=await open(w,h,phone,'/room.html');
 // since APP-43 the way in is the avatar: its sheet on a phone, its menu on a laptop
 await pg.click(phone?'#appbar .sc-more':'#appbar .sc-me');await pg.waitForTimeout(500);
 const row=await pg.$(phone?'.hb-srow':'.hb-menu button');ok(!!row,tag+'the avatar has the Notifications row');
 if(row){await row.click();await pg.waitForTimeout(700);
  const p=await pg.evaluate(()=>{const e=document.querySelector('div.hb');if(!e)return null;const s=getComputedStyle(e);return {op:+s.opacity,pos:s.position,inn:e.classList.contains('in')}});
  ok(!!p&&p.inn&&p.op===1&&p.pos==='fixed',tag+'the Notifications panel opens as a panel'+(p?' (opacity '+p.op+', '+p.pos+')':''))}
 await pg.context().close();
}
await b.close();srv.kill();console.log(fail?fail+' FAILED':'ALL PASS');process.exit(fail?1:0)})();
