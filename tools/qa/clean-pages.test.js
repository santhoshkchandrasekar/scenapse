// A signed-in viewer's pages open clean and a sample shows only when asked for (APP-38), and each phone page has its
// line riding the tab bar (APP-39). Checks, on a phone and a laptop: no sample words on a new account's Room, House or
// Booth; each part shows its own empty object; "See a sample" brings the sample back with a way to hide it, and the
// choice is kept; World's View stays, marked Sample; signed out the pages are the sample as before; a real Watch takes
// the Rack and the Booth out of the empty state. The line's words and place for each tab: beside the lit tab on a phone, under the middle of the tabs on a laptop.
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
 ok(!(await shown(pg,'#b-ans')),tag+'Booth: no sample answer (the question ideas stay, seq 164)');
 ok(await shown(pg,'#b-shelf .cp-blank'),tag+'Booth: Mixtapes is a blank tape');
 ok(!(await shown(pg,'#b-shelf > li:not(.cp-e)')),tag+'Booth: the sample Mixtapes are not shown');
 t=(await words(pg,'#booth')).replace(/When do I go still\?/g,'');ok(!SAMPLE.test(t),tag+'Booth: no sample words'+(SAMPLE.test(t)?' (saw: '+t.match(SAMPLE)[0]+')':''));
 await pg.click('#b-shelf .cp-see');await pg.waitForTimeout(700);ok(await shown(pg,'#b-shelf > li:not(.cp-e)'),tag+'Booth: See a sample brings the sample Mixtapes');
 await pg.evaluate(()=>window.ScenapseSamples.set('mix',false));await pg.close();
 // the line on the tab bar
 for(const [k,url,words_,side] of [['room','/room.html','Your Space and Films','left'],['house','/house.html','Couch and Cinema','mid'],['booth','/house.html#booth','Review your REelVIEWs','right']]){
  pg=await open(c,url);const g=await pg.evaluate(()=>{const c=document.querySelector('.tl-cap'),tb=document.querySelector('.sc-tabs'),h=document.querySelector('.tl-hl'),a=tb&&tb.querySelector('a[aria-current="page"]');if(!c||c.hidden)return null;const r=c.getBoundingClientRect(),q=tb.getBoundingClientRect(),p=h.getBoundingClientRect(),l=a.getBoundingClientRect();return {t:c.textContent,l:Math.round(r.left),r:Math.round(r.right),top:Math.round(r.top),bl:Math.round(q.left),br:Math.round(q.right),bt:Math.round(q.top),pill:Math.abs(p.left-l.left)<2&&Math.abs(p.width-l.width)<2,vw:innerWidth}});
  // a laptop: the line hangs under the top bar, always under the middle of the tabs
  if(!phone){ok(!!g&&g.t===words_,tag+k+': the line reads "'+words_+'"'+(g?'':' (no line)'));
   if(g){ok(Math.abs((g.l+g.r)/2-(g.bl+g.br)/2)<=1,tag+k+': it sits under the middle of the tabs ('+g.l+'..'+g.r+' under '+g.bl+'..'+g.br+')');ok(g.top>g.bt,tag+k+': it hangs under the tabs');ok(g.pill,tag+k+': the white pill sits under the lit tab')}
   await pg.close();continue}
  ok(!!g&&g.t===words_,tag+k+': the line reads "'+words_+'"'+(g?'':' (no line)'));
  if(g){const at=side==='left'?Math.abs(g.l-g.bl)<=1:side==='right'?Math.abs(g.r-g.br)<=1:Math.abs((g.l+g.r)/2-(g.bl+g.br)/2)<=1;
   ok(at,tag+k+': it sits '+(side==='mid'?'in the centre of the bar':'flush with the bar\'s '+side+' edge')+' ('+g.l+'..'+g.r+' on a bar '+g.bl+'..'+g.br+')');
   ok(g.top<g.bt&&g.l>=0&&g.r<=g.vw,tag+k+': it rises above the bar and stays on screen');ok(g.pill,tag+k+': the white pill sits under the lit tab')}
  await pg.close()}
 await c.close();
}
// seq 164: a tab change never reloads the page behind (the line's own position notes did, on every change), the
// question ideas show before a first Watch and asking one never answers, and See a sample fills Saved on a device
// whose sample answers were removed
{const c=await b.newContext({viewport:{width:412,height:892},isMobile:true,hasTouch:true});
 await c.addInitScript(t=>{sessionStorage.setItem('scenapse-web-token',t);localStorage.setItem('scenapse-split','1');if(!sessionStorage.getItem('sd')){sessionStorage.setItem('sd','1');localStorage.setItem('scenapse-critiques','[]')}localStorage.setItem('scenapse-seen',JSON.stringify({wireup:1,rack:1,critaique:1,splice:1,world:1,wire:1,reelview:1,wind:1}));document.addEventListener('DOMContentLoaded',()=>{const st=document.createElement('style');st.textContent='.cns-ov{display:none!important}';document.head.appendChild(st)});},web);
 const pg=await c.newPage();await pg.goto(B+'/room.html');await pg.waitForFunction(()=>window.__scTabs&&window.__scTabs.state().ok,null,{timeout:20000}).catch(()=>{});await pg.waitForTimeout(1500);
 await pg.evaluate(()=>{window.__same=1});const fr=()=>pg.frames().find(x=>x.name()==='sc-tab');
 await pg.locator('.sc-tabs a[data-k=house]').tap();await pg.waitForTimeout(900);await fr().evaluate(()=>{window.__same=1});
 await fr().locator('.sc-tabs a[data-k=room]').tap();await pg.waitForTimeout(1500);
 ok(await pg.evaluate(()=>window.__same===1),'tabs: House to Room does not reload the Room');
 await pg.locator('.sc-tabs a[data-k=booth]').tap();await pg.waitForTimeout(1500);
 ok(await fr().evaluate(()=>window.__same===1).catch(()=>false),'tabs: Room to Booth does not reload the page behind');
 const f=fr();await f.locator('#b-fld').tap();await pg.waitForTimeout(700);
 ok(await f.locator('.apx-dd button').count()>0&&await f.evaluate(()=>document.documentElement.classList.contains('apx-ddon')),'Booth: the question ideas drop down before a first Watch');
 await f.locator('.apx-dd button').first().tap();await pg.waitForTimeout(700);
 ok(await f.locator('.cp-need').count()===1&&await f.evaluate(()=>document.getElementById('b-ans').offsetParent===null),'Booth: asking one says it needs a first Watch and shows no answer');
 await f.evaluate(()=>document.body.click());await pg.waitForTimeout(200);
 await f.locator('#ap-saved .cp-see').tap();await pg.waitForTimeout(1200);
 const sv=await f.evaluate(()=>[...document.querySelectorAll('#ap-saved .ap-crit')].filter(e=>e.offsetParent!==null).map(e=>(e.querySelector('.ap-tag')||{}).textContent||''));
 ok(sv.length===2&&sv.every(t=>t==='Sample'),'Booth: See a sample fills Saved with two marked samples where the device holds none ('+sv.length+')');
 await f.evaluate(()=>window.ScenapseSamples.set('ask',false));await c.close();
}
// phones with a fixed House (seq 164): the blank Splice card ends above the World's View with its rounded end and room
// under it, at a tall phone, a phone with larger text (the set-up that cut it) and a short phone
for(const [w,h,z] of [[412,892,100],[412,892,125],[360,640,100],[375,667,125]]){
 const c=await b.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true});
 await c.addInitScript(([t,z])=>{sessionStorage.setItem('scenapse-web-token',t);localStorage.setItem('scenapse-split','1');localStorage.setItem('scenapse-seen',JSON.stringify({wireup:1,rack:1,critaique:1,splice:1,world:1,wire:1,reelview:1,wind:1}));document.addEventListener('DOMContentLoaded',()=>{const st=document.createElement('style');st.textContent='.cns-ov{display:none!important}';document.head.appendChild(st)});
  if(z!==100){const add=()=>{const s=document.createElement('style');s.textContent='html{-webkit-text-size-adjust:'+z+'%!important;text-size-adjust:'+z+'%!important}';document.documentElement.appendChild(s)};if(document.documentElement)add();else new MutationObserver((m,o)=>{if(document.documentElement){o.disconnect();add()}}).observe(document,{childList:true})}},[web,z]);
 const pg=await c.newPage();await pg.goto(B+'/house.html');await pg.waitForTimeout(2600);
 const g=await pg.evaluate(()=>{const q=s=>document.querySelector(s),R=e=>e.getBoundingClientRect(),card=q('.cp-spl-card'),sec=q('#splices'),ft=q('.cp-spl-ft');if(!card||!document.documentElement.classList.contains('apx'))return null;return {gap:Math.round(R(sec).bottom-R(card).bottom),in:Math.round(R(card).bottom-R(ft).bottom)}});
 ok(!!g&&g.gap>=6&&g.in>=6,'phone '+w+'x'+h+(z!==100?' larger text':'')+': the blank Splice card ends inside its part, words inside the card'+(g?' (room under it '+g.gap+', under its words '+g.in+')':' (no fixed House)'));
 await pg.goto(B+'/house.html#booth');await pg.waitForTimeout(2600);
 const k=await pg.evaluate(()=>{const R=e=>e.getBoundingClientRect(),two=document.querySelector('.apx-two'),tabs=document.querySelector('.sc-tabs');if(!two||!document.documentElement.classList.contains('apx'))return null;let m=0;two.querySelectorAll('.cp-e,.cp-e *').forEach(e=>{const r=R(e);if(r.width>0&&r.height>0&&r.bottom>m)m=r.bottom});return {m:Math.round(m),lim:Math.round(R(tabs).top)}});
 ok(!!k&&k.m<=k.lim,'phone '+w+'x'+h+(z!==100?' larger text':'')+': the Booth keeps its fixed screen and its blank cards end above the tab bar'+(k?' ('+k.m+' of '+k.lim+')':' (no fixed Booth)'));
 await c.close();
}
// seq 167: the Sample key beside CritAIque always shows its cross and stops before the projector, at his phone's
// size with larger text (where it had lost the cross), a narrow phone and a wide one
for(const [w,h,z] of [[384,832,125],[360,640,125],[320,568,100],[412,892,100]]){
 const c=await b.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true});
 await c.addInitScript(([t,z])=>{sessionStorage.setItem('scenapse-web-token',t);localStorage.setItem('scenapse-split','1');localStorage.setItem('scenapse-samples','{"ask":1}');localStorage.setItem('scenapse-seen',JSON.stringify({wireup:1,rack:1,critaique:1,splice:1,world:1,wire:1,reelview:1,wind:1}));document.addEventListener('DOMContentLoaded',()=>{const st=document.createElement('style');st.textContent='.cns-ov{display:none!important}';document.head.appendChild(st)});
  if(z!==100){const add=()=>{const s=document.createElement('style');s.textContent='html{-webkit-text-size-adjust:'+z+'%!important;text-size-adjust:'+z+'%!important}';document.documentElement.appendChild(s)};if(document.documentElement)add();else new MutationObserver((m,o)=>{if(document.documentElement){o.disconnect();add()}}).observe(document,{childList:true})}},[web,z]);
 const pg=await c.newPage();await pg.goto(B+'/house.html#booth');await pg.waitForTimeout(2800);
 const k=await pg.evaluate(()=>{const k=document.querySelector('#b-ask-t .cp-hide');if(!k||!k.offsetParent)return null;const x=k.querySelector('svg').getBoundingClientRect();return {r:Math.round(k.getBoundingClientRect().right),x:x.width,lim:document.documentElement.clientWidth-76}});
 ok(!!k&&k.x>=8,'phone '+w+'x'+h+(z!==100?' larger text':'')+': the Sample key beside CritAIque shows its cross');
 ok(!!k&&k.r<=k.lim,'phone '+w+'x'+h+(z!==100?' larger text':'')+': the Sample key stops before the projector'+(k?' ('+k.r+' of '+k.lim+')':''));
 await c.close();
}
// the blank Splice card wears velvet into ember (seq 167), not the plain card shade
{const c=await ctx(1366,900,false,web);const pg=await open(c,'/house.html');const g=await pg.evaluate(()=>{const e=document.querySelector('.cp-spl .cp-spl-card');return e?getComputedStyle(e).backgroundImage:''});
 ok(/gradient/.test(g)&&/66, 16, 27/.test(g),'the blank Splice card is velvet into ember');await c.close()}
// seq 167: in the full World's View the seats stand at the foot, after the last film (they rode up into the middle of the list)
{const c=await b.newContext({viewport:{width:384,height:832},isMobile:true,hasTouch:true});
 await c.addInitScript(t=>{sessionStorage.setItem('scenapse-web-token',t);localStorage.setItem('scenapse-split','1');localStorage.setItem('scenapse-seen',JSON.stringify({wireup:1,rack:1,critaique:1,splice:1,world:1,wire:1,reelview:1,wind:1}));document.addEventListener('DOMContentLoaded',()=>{const st=document.createElement('style');st.textContent='.cns-ov{display:none!important}';document.head.appendChild(st)})},web);
 const pg=await c.newPage();await pg.goto(B+'/house.html');await pg.waitForTimeout(2800);await pg.locator('#h-wvl .h-wv-it').first().click();await pg.waitForTimeout(900);
 const k=await pg.evaluate(()=>{const w=document.getElementById('worlds-view'),h=document.getElementById('h-wvprop'),l=document.getElementById('h-wvl');if(!document.documentElement.classList.contains('apx-w-world'))return null;const a=h.getBoundingClientRect().top>=l.getBoundingClientRect().bottom-1;w.scrollTo(0,99999);return {a,end:Math.round(h.getBoundingClientRect().bottom),vh:innerHeight}});
 ok(!!k&&k.a,'full World\'s View: the seats start after the last film');ok(!!k&&Math.abs(k.end-k.vh)<=1,'full World\'s View: the seats end at the foot of the screen'+(k?' ('+k.end+' of '+k.vh+')':' (window did not open)'));await c.close()}
// seq 170 (BRD-22): in Lights Off a card wears velvet into ember; a film's Splice keeps its own colours; Lights On is plain
{const img=sel=>{const e=document.querySelector(sel);return e?getComputedStyle(e).backgroundImage:'missing'};
 let c=await ctx(1366,900,false,web);let pg=await open(c,'/room.html');
 ok(/66, 16, 27/.test(await pg.evaluate(img,'.cp-slot')),'Lights Off: the blank Rack slot wears velvet into ember');
 ok(/66, 16, 27/.test(await pg.evaluate(img,'.pstrip')),'Lights Off: the Your Room card wears velvet into ember');await c.close();
 c=await b.newContext({viewport:{width:1366,height:900}});await c.addInitScript(t=>{sessionStorage.setItem('scenapse-web-token',t);localStorage.setItem('scenapse-samples','{"splices":1}');localStorage.setItem('scenapse-seen',JSON.stringify({wireup:1,rack:1,critaique:1,splice:1,world:1,wire:1,reelview:1,wind:1}))},web);
 pg=await c.newPage();await pg.goto(B+'/house.html');await pg.waitForTimeout(4200);
 const f=await pg.evaluate(()=>{const e=document.getElementById('h-screen');if(!e||!e.offsetParent)return null;const cs=getComputedStyle(e);return {i:cs.backgroundImage,c:cs.backgroundColor}});
 ok(!!f&&!/66, 16, 27/.test(f.i)&&!/^rgb\((63, 19, 23|38, 11, 12)\)/.test(f.c),'Lights Off: a film\'s Splice keeps its own colours, not ember'+(f?' ('+f.c+')':' (no open Splice)'));await c.close();
 c=await b.newContext({viewport:{width:1366,height:900}});await c.addInitScript(t=>{sessionStorage.setItem('scenapse-web-token',t);localStorage.setItem('scenapse-lights','1');localStorage.setItem('scenapse-seen',JSON.stringify({wireup:1,rack:1,critaique:1,splice:1,world:1,wire:1,reelview:1,wind:1}))},web);
 pg=await c.newPage();await pg.goto(B+'/room.html');await pg.waitForTimeout(4200);
 const lo=await pg.evaluate(()=>document.documentElement.classList.contains('lights'));
 ok(lo&&!/66, 16, 27/.test(await pg.evaluate(img,'.pstrip'))&&!/66, 16, 27/.test(await pg.evaluate(img,'.cp-slot')),'Lights On: cards stay plain');await c.close();
 // phones: the Splice tab row runs to the screen's own edge (it stopped 32 px short and cut the second tab square)
 c=await b.newContext({viewport:{width:384,height:832},isMobile:true,hasTouch:true});await c.addInitScript(t=>{sessionStorage.setItem('scenapse-web-token',t);localStorage.setItem('scenapse-split','1');localStorage.setItem('scenapse-samples','{"splices":1}');localStorage.setItem('scenapse-seen',JSON.stringify({wireup:1,rack:1,critaique:1,splice:1,world:1,wire:1,reelview:1,wind:1}))},web);
 pg=await c.newPage();await pg.goto(B+'/house.html');await pg.waitForTimeout(3600);
 const r=await pg.evaluate(()=>{const e=document.getElementById('h-rack');return e?Math.round(e.getBoundingClientRect().right):0});
 ok(r>=384,'phone: the Splice tab row reaches the screen edge ('+r+' of 384)');await c.close()}
// seq 173 (BRD-22): the Cassette page's big card is back on its dark colour and the boxes inside it wear velvet into ember; Lights On stays plain
{for(const on of [0,1]){const c=await b.newContext({viewport:{width:1366,height:900}});await c.addInitScript(([t,on])=>{sessionStorage.setItem('scenapse-web-token',t);if(on)localStorage.setItem('scenapse-lights','1')},[web,on]);
 const pg=await c.newPage();await pg.goto(B+'/cassette.html');await pg.waitForTimeout(3600);
 const g=await pg.evaluate(()=>{const e=document.getElementById('card');if(!e)return null;const em=x=>/66, 16, 27/.test(getComputedStyle(x).backgroundImage);return {card:em(e),col:getComputedStyle(e).backgroundColor,in:[...e.querySelectorAll('*')].filter(x=>x.offsetWidth>80&&em(x)).length}});
 if(on)ok(g&&!g.card&&!g.in,'Lights On: the Cassette page card and its boxes stay plain');
 else{ok(g&&!g.card&&g.col==='rgb(38, 11, 12)','Lights Off: the Cassette page big card is on its dark colour ('+(g&&g.col)+')');ok(g&&g.in>0,'Lights Off: the boxes inside the Cassette card wear velvet into ember')}
 await c.close()}}
// seq 173 (BRD-22): panels that open over a page wear velvet into ember in Lights Off: avatar menu, Ready to WIRE panel, film list, ticket window
{for(const on of [0,1]){const c=await b.newContext({viewport:{width:384,height:832},isMobile:true,hasTouch:true});await c.addInitScript(([t,on])=>{sessionStorage.setItem('scenapse-web-token',t);if(on)localStorage.setItem('scenapse-lights','1')},[web,on]);
 await c.addInitScript(()=>document.addEventListener('DOMContentLoaded',()=>{const st=document.createElement('style');st.textContent='.cns-ov{display:none!important}';document.head.appendChild(st)}));
 await c.route('**/api/film-search*',r=>r.fulfill({json:{films:[{id:1,title:'Sinners',year:2025,poster:'',places:[]}]}}));
 const em=(pg,sel)=>pg.evaluate(sel=>{const e=[...document.querySelectorAll(sel)].find(x=>x.offsetWidth);return e?/66, 16, 27/.test(getComputedStyle(e).backgroundImage):null},sel);
 const say=(v,what)=>ok(on?v===false:v===true,(on?'Lights On: plain ':'Lights Off: ember ')+what);
 let pg=await c.newPage();await pg.goto(B+'/room.html');await pg.waitForTimeout(3200);
 await pg.locator('.sc-more').first().click();await pg.waitForTimeout(700);say(await em(pg,'.sc-end'),'avatar menu');
 await pg.close();pg=await c.newPage();await pg.goto(B+'/room.html');await pg.waitForTimeout(3200);
 await pg.locator('.ap-wire').first().click();await pg.waitForTimeout(700);say(await em(pg,'.ap-wire.on'),'Ready to WIRE panel');
 await pg.close();pg=await c.newPage();await pg.goto(B+'/room.html');await pg.waitForTimeout(3200);
 await pg.locator('input[placeholder*="want to watch"]').first().click();await pg.keyboard.type('Sinn',{delay:60});await pg.waitForTimeout(1400);say(await em(pg,'.sw-sugg'),'film list');
 await pg.locator('.sw-opt').first().click();await pg.waitForTimeout(1000);say(await em(pg,'.sw-win'),'ticket window');
 await c.close()}}
// a real Watch: the Rack and the Booth leave the empty state (the Booth is the server's from then on)
await J('/api/watches',{title:'Whiplash',service:'Netflix',duration_s:6400,media_s:0,wall_ms:Date.now()-400000},ext2);
const wid=(await J('/api/watches/current',null,ext2)).current_watch.id;await J('/api/watches/'+wid+'/events',{kind:'end',wall_ms:Date.now()},ext2);
{const c=await ctx(1366,900,false,web2);let pg=await open(c,'/room.html');await pg.reload();await pg.waitForTimeout(4200);
 ok(!(await shown(pg,'.cp-shelf')),'a real Watch: the Rack shows it, not the empty shelf');ok(await shown(pg,'#rack .spine'),'a real Watch: its cassette is in the Rack');await pg.close();
 pg=await open(c,'/house.html#booth');const f=await pg.evaluate(()=>{const c=document.documentElement.classList;return [c.contains('cp-e-ask'),c.contains('cp-e-mix'),c.contains('cp-e-call')]});
 ok(!f[0]&&!f[1]&&!f[2],'a real Watch: the Booth is the viewer\'s own, no empty objects');ok(!(await shown(pg,'#b-shelf .cp-blank')),'a real Watch: no blank tape');await c.close()}
await b.close();srv.kill();console.log(fail?fail+' FAILED':'ALL PASS');process.exit(fail?1:0)})();
