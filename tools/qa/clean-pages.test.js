// A signed-in viewer's pages open clean and a sample shows only when asked for (APP-38), and each phone page has its
// line riding the tab bar (APP-39). Checks, on a phone and a laptop: no sample words on a new account's Room, House or
// Booth; each part shows its own empty object; "See a sample" brings the sample back with a way to hide it, and the
// choice is kept; World's View stays, marked Sample; signed out the pages are the sample as before; a real Watch takes
// the Rack and the Booth out of the empty state. Phone: the line's words and place for each tab, and none on a laptop.
// Run: node clean-pages.test.js   (needs the backend's Python packages; exit 0 = pass)
const pw=require('playwright'),{spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
const PORT=8798,B='http://127.0.0.1:'+PORT;let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const J=async(p,body,tok)=>{const r=await fetch(B+p,{method:body?'POST':'GET',headers:Object.assign({'Content-Type':'application/json'},tok?{Authorization:'Bearer '+tok}:{}),body:body?JSON.stringify(body):undefined});return r.json()};
(async()=>{
const data=fs.mkdtempSync(path.join(os.tmpdir(),'sc-'));
const srv=spawn('python3',['-m','uvicorn','app:app','--port',String(PORT)],{cwd:path.join(__dirname,'../../backend'),env:Object.assign({},process.env,{SCENAPSE_DATA:data,SCENAPSE_LANDING:path.join(__dirname,'../../web')}),stdio:'ignore'});
for(let i=0;i<60;i++){try{await fetch(B+'/api/health');break}catch(e){await new Promise(r=>setTimeout(r,300))}}
const web=(await J('/api/signup',{name:'S',watcher_name:'cp.s',email:'cp@x.io',password:'longenough'})).token;
const web2=(await J('/api/signup',{name:'T',watcher_name:'cp.t',email:'cp2@x.io',password:'longenough'})).token;
const ext2=(await J('/api/signin',{who:'cp.t',password:'longenough',device:'ext',label:'Chrome on Windows'})).token;
const b=await pw.chromium.launch();
const ctx=async(w,h,phone,tok)=>{const c=await b.newContext({viewport:{width:w,height:h},isMobile:phone,hasTouch:phone});
 await c.addInitScript(([t,phone])=>{if(t)sessionStorage.setItem('scenapse-web-token',t);if(phone)localStorage.setItem('scenapse-split','1');
  document.addEventListener('DOMContentLoaded',()=>{const st=document.createElement('style');st.textContent='.cns-ov{display:none!important}';document.head.appendChild(st)})},[tok,phone]);return c};
const open=async(c,url)=>{const pg=await c.newPage();pg.on('pageerror',e=>{console.log('ERR',e.message);fail++});await pg.goto(B+url);await pg.waitForTimeout(4200);return pg};
// is an element drawn (it and every ancestor), and the words drawn inside a part
const shown=(pg,sel)=>pg.evaluate(s=>[...document.querySelectorAll(s)].some(e=>{const r=e.getBoundingClientRect();if(!(r.width>0&&r.height>0))return false;for(let p=e;p;p=p.parentElement){const c=getComputedStyle(p);if(c.display==='none'||c.visibility==='hidden')return false}return true}),sel);
const words=(pg,sel)=>pg.evaluate(s=>{const out=[];document.querySelectorAll(s).forEach(box=>{const w=document.createTreeWalker(box,NodeFilter.SHOW_TEXT);let n;while(n=w.nextNode()){const t=n.textContent.trim(),e=n.parentElement;if(!t||!e)continue;const r=e.getBoundingClientRect();let v=r.width>0&&r.height>0;for(let p=e;p&&v;p=p.parentElement){const c=getComputedStyle(p);if(c.display==='none'||c.visibility==='hidden')v=false}if(v)out.push(t)}});return out.join(' ')},sel);
const SAMPLE=/Conjuring|Whiplash|Sing Street|La La Land|Dev and Tara|Meera|go still/;
for(const [w,h,phone] of [[390,844,true],[1366,900,false]]){
 const tag=phone?'phone: ':'laptop: ';
 // signed out: the sample pages, untouched
 let c=await ctx(w,h,phone,null),pg=await open(c,'/room.html');
 ok(!(await pg.evaluate(()=>document.documentElement.classList.contains('cp'))),tag+'signed out, the clean layer is off');
 ok(await shown(pg,'#rack .spine'),tag+'signed out, the sample Rack stands');await c.close();
 // a new account
 c=await ctx(w,h,phone,web);pg=await open(c,'/room.html');
 ok(await shown(pg,'.cp-shelf'),tag+'Room: the Rack is an empty shelf');
 ok(!(await shown(pg,'#rack .spine[data-id="filmx"]')),tag+'Room: the sample cassette is not shown');
 let t=await words(pg,'#racksec, #criticism, #ap-saved, #seenbefore');ok(!SAMPLE.test(t),tag+'Room: no sample words in the Rack, saved answers or Seen before'+(SAMPLE.test(t)?' (saw: '+t.match(SAMPLE)[0]+')':''));
 await pg.click('.cp-shelf .cp-see');await pg.waitForTimeout(700);
 ok(await shown(pg,'#rack .spine[data-id="filmx"]'),tag+'Room: See a sample brings the sample cassette');
 ok(!(await shown(pg,'.cp-shelf')),tag+'Room: and the empty shelf steps aside');
 ok(await shown(pg,'#rackh .cp-hide'),tag+'Room: with a way to hide it');
 await pg.reload();await pg.waitForTimeout(4200);ok(await shown(pg,'#rack .spine[data-id="filmx"]'),tag+'Room: the choice is kept after a reload');
 await pg.click('#rackh .cp-hide');await pg.waitForTimeout(700);
 ok(await shown(pg,'.cp-shelf')&&!(await shown(pg,'#rack .spine[data-id="filmx"]')),tag+'Room: hiding it brings the empty shelf back');await pg.close();
 pg=await open(c,'/house.html');
 ok(await shown(pg,'.cp-spl'),tag+'House: Splices is the empty Splice card');
 ok(!(await shown(pg,'#h-deck')),tag+'House: the sample Splices are not shown');
 ok(await shown(pg,'#h-wv-t .cp-tag'),tag+'House: World\'s View is marked Sample');
 ok(await shown(pg,'#h-wvl li, #h-wvl > *'),tag+'House: World\'s View still shows its films');
 await pg.click('.cp-spl .cp-see');await pg.waitForTimeout(700);ok(await shown(pg,'#h-deck'),tag+'House: See a sample brings the sample Splices');
 await pg.evaluate(()=>window.ScenapseSamples.set('splices',false));await pg.close();
 pg=await open(c,'/house.html#booth');
 ok(!(await shown(pg,'#b-qs'))&&!(await shown(pg,'#b-ans')),tag+'Booth: no sample questions or answers');
 ok(await shown(pg,'#b-shelf .cp-blank'),tag+'Booth: Mixtapes is a blank tape');
 ok(!(await shown(pg,'#b-shelf > li:not(.cp-e)')),tag+'Booth: the sample Mixtapes are not shown');
 t=await words(pg,'#booth');ok(!SAMPLE.test(t),tag+'Booth: no sample words'+(SAMPLE.test(t)?' (saw: '+t.match(SAMPLE)[0]+')':''));
 await pg.click('#b-shelf .cp-see');await pg.waitForTimeout(700);ok(await shown(pg,'#b-shelf > li:not(.cp-e)'),tag+'Booth: See a sample brings the sample Mixtapes');
 await pg.evaluate(()=>window.ScenapseSamples.set('mix',false));await pg.close();
 // the line on the tab bar
 for(const [k,url,words_,side] of [['room','/room.html','Your Space and Films','left'],['house','/house.html','Couch and Cinema','mid'],['booth','/house.html#booth','Review your REelVIEWs','right']]){
  pg=await open(c,url);const g=await pg.evaluate(()=>{const c=document.querySelector('.tl-cap'),tb=document.querySelector('.sc-tabs'),h=document.querySelector('.tl-hl'),a=tb&&tb.querySelector('a[aria-current="page"]');if(!c||c.hidden)return null;const r=c.getBoundingClientRect(),q=tb.getBoundingClientRect(),p=h.getBoundingClientRect(),l=a.getBoundingClientRect();return {t:c.textContent,l:Math.round(r.left),r:Math.round(r.right),top:Math.round(r.top),bl:Math.round(q.left),br:Math.round(q.right),bt:Math.round(q.top),pill:Math.abs(p.left-l.left)<2&&Math.abs(p.width-l.width)<2,vw:innerWidth}});
  if(!phone){ok(g===null,tag+k+': no line on a laptop');await pg.close();continue}
  ok(!!g&&g.t===words_,tag+k+': the line reads "'+words_+'"'+(g?'':' (no line)'));
  if(g){const at=side==='left'?Math.abs(g.l-g.bl)<=1:side==='right'?Math.abs(g.r-g.br)<=1:Math.abs((g.l+g.r)/2-(g.bl+g.br)/2)<=1;
   ok(at,tag+k+': it sits '+(side==='mid'?'in the centre of the bar':'flush with the bar\'s '+side+' edge')+' ('+g.l+'..'+g.r+' on a bar '+g.bl+'..'+g.br+')');
   ok(g.top<g.bt&&g.l>=0&&g.r<=g.vw,tag+k+': it rises above the bar and stays on screen');ok(g.pill,tag+k+': the white pill sits under the lit tab')}
  await pg.close()}
 await c.close();
}
// a real Watch: the Rack and the Booth leave the empty state (the Booth is the server's from then on)
await J('/api/watches',{title:'Whiplash',service:'Netflix',duration_s:6400,media_s:0,wall_ms:Date.now()-400000},ext2);
const wid=(await J('/api/watches/current',null,ext2)).current_watch.id;await J('/api/watches/'+wid+'/events',{kind:'end',wall_ms:Date.now()},ext2);
{const c=await ctx(1366,900,false,web2);let pg=await open(c,'/room.html');await pg.reload();await pg.waitForTimeout(4200);
 ok(!(await shown(pg,'.cp-shelf')),'a real Watch: the Rack shows it, not the empty shelf');ok(await shown(pg,'#rack .spine'),'a real Watch: its cassette is in the Rack');await pg.close();
 pg=await open(c,'/house.html#booth');const f=await pg.evaluate(()=>{const c=document.documentElement.classList;return [c.contains('cp-e-ask'),c.contains('cp-e-mix'),c.contains('cp-e-call')]});
 ok(!f[0]&&!f[1]&&!f[2],'a real Watch: the Booth is the viewer\'s own, no empty objects');ok(!(await shown(pg,'#b-shelf .cp-blank')),'a real Watch: no blank tape');await c.close()}
await b.close();srv.kill();console.log(fail?fail+' FAILED':'ALL PASS');process.exit(fail?1:0)})();
