// The Watch card of the Cassette page (W). On three Android sizes with the phone's text at 125%, in both lights, for
// four sample cassettes: one arrangement on every cassette (the poster whole in the left column; When, Where and With
// beside it; Recorded by on one line under them), viewers as letters and never as names, gadgets as icons with no
// words, the time and the length each on a line of its own that does not break, one i (beside With), no kind line and
// no Unspoken block, and Sample under the card of the sample only. Then a real Watch: Recorded by shows the gadgets
// its cassette holds recordings from, and the laptop when the extension kept the film's clock.
// Run: node watch-card.test.js <app www folder>   (needs the backend's Python packages and `npm install` in android/)
const pw=require('playwright'),{spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
const WWW=path.resolve(process.argv[2]||path.join(__dirname,'../../android/www')),PORT=8811,B='http://127.0.0.1:'+PORT;
const CAPB=process.env.CAP_BRIDGE||path.join(__dirname,'../../android/node_modules/@capacitor/android/capacitor/src/main/assets/native-bridge.js');
const fake=fs.readFileSync(path.join(__dirname,'app-fake-android.js'),'utf8').replace('/*BRIDGE*/',fs.readFileSync(CAPB,'utf8'));
const SEEN=JSON.stringify({wireup:1,rack:1,critaique:1,splice:1,world:1,wire:1,reelview:1,wind:1});
let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const J=async(p,body,tok)=>{const r=await fetch(B+p,{method:body?'POST':'GET',headers:Object.assign({'Content-Type':'application/json'},tok?{Authorization:'Bearer '+tok}:{}),body:body?JSON.stringify(body):undefined});return r.json()};
const read=()=>{const t=document.querySelector('.tix');if(!t)return null;const q=e=>e.getBoundingClientRect(),c=q(t),g=e=>{const r=document.createRange();r.selectNodeContents(e);return new Set([...r.getClientRects()].filter(x=>x.width>1).map(x=>Math.round(x.top))).size};
 const facts=[...t.querySelectorAll('.fact')].map(f=>{const dt=f.querySelector('dt'),dd=f.querySelector('dd'),a=q(dt),b=q(dd);return {k:dt.textContent.trim(),v:dd.textContent.trim(),l:Math.round(a.left),t:Math.round(a.top),r:Math.round(Math.max(a.right,b.right)),b:Math.round(b.bottom),vl:Math.round(b.left),vt:Math.round(b.top),
   small:[...dd.querySelectorAll('small')].map(g),discs:[...dd.querySelectorAll('.who i')].map(i=>i.textContent),icons:dd.querySelectorAll('.devs svg').length,label:(dd.querySelector('.devs')||{getAttribute(){return ''}}).getAttribute('aria-label'),i:dt.querySelectorAll('.sc-i').length}});
 const s=t.querySelector('.stub'),p=q(s),smp=t.parentNode.querySelector('.tix-smp'),sr=smp&&q(smp);
 return {card:[Math.round(c.left),Math.round(c.top),Math.round(c.right),Math.round(c.bottom)],facts,poster:{w:p.width,h:p.height,l:Math.round(p.left),t:Math.round(p.top),b:Math.round(p.bottom)},
  is:t.querySelectorAll('.sc-i').length,old:document.querySelectorAll('.line-u,.tixh').length,text:t.textContent,smp:smp?{text:smp.textContent,gap:Math.round(sr.top-c.bottom),inCard:t.contains(smp)}:null,wide:document.documentElement.scrollWidth,iw:innerWidth}};
(async()=>{
const data=fs.mkdtempSync(path.join(os.tmpdir(),'sc-'));
const srv=spawn('python3',['-m','uvicorn','app:app','--port',String(PORT)],{cwd:path.join(__dirname,'../../backend'),env:Object.assign({},process.env,{SCENAPSE_DATA:data,SCENAPSE_LANDING:WWW}),stdio:'ignore'});
for(let i=0;i<80;i++){try{await fetch(B+'/api/health');break}catch(e){await new Promise(r=>setTimeout(r,300))}}
await J('/api/signup',{name:'S',watcher_name:'wc.s',email:'wc@x.io',password:'longenough'});
const phone=(await J('/api/signin',{who:'wc.s',password:'longenough',device:'phone',label:'Galaxy S'})).token;
const ext=(await J('/api/signin',{who:'wc.s',password:'longenough',device:'ext',label:'Chrome on Windows'})).token;
const b=await pw.chromium.launch();
const open=async(w,h,hash,lights,mock)=>{const c=await b.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true});await c.addInitScript(fake);
 await c.addInitScript(([seen,tok,server,lights])=>{try{localStorage.setItem('scenapse-seen',seen);localStorage.setItem('scenapse-lights',lights?'1':'0');localStorage.setItem('scenapse-samples','{"rack":1,"splices":1,"ask":1,"mix":1,"call":1}');
   if(!localStorage.getItem('scenapse-app'))localStorage.setItem('scenapse-app',JSON.stringify({server,token:tok,name:'S',watcher_name:'wc.s'}))}catch(e){}
  const add=()=>{const s=document.createElement('style');s.textContent='.cns-ov,.sc-hint{display:none!important}html{-webkit-text-size-adjust:125%!important;text-size-adjust:125%!important}';document.documentElement.appendChild(s)};
  if(document.documentElement)add();else new MutationObserver((m,o)=>{if(document.documentElement){o.disconnect();add()}}).observe(document,{childList:true})},[SEEN,phone,B,lights]);
 const p=await c.newPage();p.on('pageerror',e=>{console.log('ERR',e.message);fail++});
 if(mock)await p.route('**/api/watches/*/cassette',async r=>{const res=await r.fetch(),j=await res.json();mock(j);await r.fulfill({response:res,json:j})});
 const s=await c.newCDPSession(p);await s.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:36,bottom:48,left:0,right:0}});
 await p.goto(B+'/cassette.html#'+hash);await p.waitForTimeout(4000);return [c,p]};
const NAMES=/Meera|Riya,|Arjun|Kabir|Dev\b|Tara|Zoe|Rohan|Noor|Ike/;
for(const [w,h] of [[384,832],[360,780],[412,915]])for(const lights of [false,true]){
 const edges=[];
 for(const [id,withV,smalls] of [['filmx','SMRAK',2],['whiplash','DT',1],['almost','Just you',0],['rockon','Just you',2]]){
  const tag=w+'x'+h+' at 125%, Lights '+(lights?'On':'Off')+', '+id+': ';
  const [c,p]=await open(w,h,id+'-watch',lights);const r=await p.evaluate(read);await c.close();
  if(!r){ok(false,tag+'the Watch card is drawn');continue}
  const F=k=>r.facts.find(f=>f.k===k)||{small:[],discs:[]},when=F('When'),where=F('Where'),wi=F('With'),rec=F('Recorded by');
  ok(r.facts.map(f=>f.k).join()==='When,Where,With,Recorded by',tag+'four facts in order ('+r.facts.map(f=>f.k).join()+')');
  ok(when.small.length===smalls&&when.small.every(n=>n===1),tag+'the time and the length each keep one line of their own ('+when.small.join()+')');
  ok(wi.v===withV&&!NAMES.test(r.text),tag+'viewers are letters, no name is printed ("'+wi.v+'")');
  ok(rec.icons===2&&rec.v===''&&rec.label==='Phone and Watch',tag+'Recorded by is two icons and no words');
  ok(r.is===1&&wi.i===1&&!r.old,tag+'one i, beside With; no kind line, no Unspoken block');
  ok(Math.abs(r.poster.h/r.poster.w-1.5)<.02&&r.poster.w>=120,tag+'the poster is whole and large ('+Math.round(r.poster.w)+' by '+Math.round(r.poster.h)+')');
  ok(r.facts.every(f=>f.l>=r.card[0]+8&&f.r<=r.card[2]-8&&f.b<=r.card[3]-8),tag+'every fact is inside the card');
  ok(when.l===where.l&&where.l===wi.l&&when.l>r.poster.l+r.poster.w&&when.t===r.poster.t,tag+'When, Where and With share the edge beside the poster and start at its top');
  ok(rec.l===r.poster.l&&rec.t>=Math.max(wi.b,r.poster.b)+8&&Math.abs(rec.vt-rec.t)<12&&rec.vl>rec.l,tag+'Recorded by is one line under them, on the poster\'s edge');
  ok(id==='filmx'?!!r.smp&&r.smp.text==='Sample'&&!r.smp.inCard&&r.smp.gap>=2&&r.smp.gap<=10:!r.smp,tag+(id==='filmx'?'Sample sits under the card, close to it ('+(r.smp&&r.smp.gap)+')':'no Sample mark'));
  ok(r.wide<=r.iw+1,tag+'the page is no wider than the screen');
  edges.push([r.poster.l,when.l,rec.l].join());
 }
 ok(new Set(edges).size===1,w+'x'+h+', Lights '+(lights?'On':'Off')+': every cassette wears the same arrangement ('+[...new Set(edges)].join(' | ')+')');
}
// a real Watch: the gadgets come from its cassette
await J('/api/watches',{title:'Whiplash',service:'Netflix',duration_s:6400,media_s:0,wall_ms:Date.now()-400000},ext);
const wid=(await J('/api/watches/current',null,ext)).current_watch.id;await J('/api/watches/'+wid+'/events',{kind:'end',wall_ms:Date.now()},ext);
for(const [name,mock,label,n] of [['the laptop alone',null,'Laptop',1],['a phone, a watch and the laptop',j=>{j.record.unspoken.phone=[{device:'phone'}];j.record.unspoken.watch=[{device:'watch'}]},'Phone, Watch and Laptop',3]]){
 const [c,p]=await open(384,832,'lw'+wid+'-watch',false,mock||(()=>{}));await p.waitForTimeout(2500);const r=await p.evaluate(read);await c.close();
 const rec=r&&r.facts.find(f=>f.k==='Recorded by');
 ok(!!rec&&rec.icons===n&&rec.label===label,'a real Watch recorded by '+name+' says so ('+(rec?rec.icons+' icons, "'+rec.label+'"':'no row')+')');
 ok(!!r&&!r.smp&&r.facts[2].v==='Just you'&&r.facts.every(f=>f.r<=r.card[2]-8),'a real Watch recorded by '+name+': no Sample mark, With says Just you, all inside the card');
}
await b.close();srv.kill();console.log(fail?fail+' FAILED':'ALL PASS');process.exit(fail?1:0);
})();
