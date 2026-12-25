// The cassette's own menu (CAS-24): the three dots at the end of the Cassette page's top row.
// Against a real local server, on two phones (one with larger text and a status bar, as the Android app draws it) and a
// laptop, in both lights:
//   - the top row holds Rack, CritAIque, full screen (phones) and the dots, in that order, whole and on screen, clear of
//     the status bar; the film's name is in the row on Watch and Explore, whole, and off it on Introspect and
//     Retrospect, where the cassette's label says it (still the page's heading for a screen reader)
//   - the app's own dots are gone from the foot of the phone page and W I R E takes the whole foot
//   - a sample film gets Share and Something's wrong only (and Watch it again when signed in); a real Watch gets Watch it again, Edit details,
//     Something's wrong and Delete cassette, Delete last (Share joins once it has a REelVIEW)
//   - the menu is whole, on screen, under its key; Escape and a tap outside close it; arrow keys walk it
//   - each row does its job: the share sheet, a ticket with the film filled in, the report tagged with film and side,
//     Edit details saved and shown on the ticket and put back as recorded, Delete asks first and leaves for the Rack
// Run: node cassette-menu.test.js [--shots] [390x844]   (needs the backend's Python packages; exit 0 = pass)
const pw=require('playwright'),{spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
const PORT=8815,B='http://127.0.0.1:'+PORT;let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const SHOTS=process.argv.includes('--shots'),OUT=process.env.SHOTS_DIR||os.tmpdir();
const J=async(p,body,tok)=>{const r=await fetch(B+p,{method:body?'POST':'GET',headers:Object.assign({'Content-Type':'application/json'},tok?{Authorization:'Bearer '+tok}:{}),body:body?JSON.stringify(body):undefined});return r.json()};
(async()=>{
const data=fs.mkdtempSync(path.join(os.tmpdir(),'sc-'));
const srv=spawn('python3',['-m','uvicorn','app:app','--port',String(PORT)],{cwd:path.join(__dirname,'../../backend'),env:Object.assign({},process.env,{SCENAPSE_DATA:data,SCENAPSE_LANDING:path.join(__dirname,'../../web')}),stdio:'ignore'});
for(let i=0;i<60;i++){try{await fetch(B+'/api/health');break}catch(e){await new Promise(r=>setTimeout(r,300))}}
const web=(await J('/api/signup',{name:'S',watcher_name:'cm.s',viewer_name:'cm.s',email:'cm@x.io',password:'longenough'})).token;
const ext=(await J('/api/signin',{who:'cm.s',password:'longenough',device:'ext',label:'Chrome on Windows'})).token;
const watch=async title=>{await J('/api/watches',{title,service:'Netflix',duration_s:6400,media_s:0,wall_ms:Date.now()-400000},ext);
 const id=(await J('/api/watches/current',null,ext)).current_watch.id;await J('/api/watches/'+id+'/events',{kind:'end',wall_ms:Date.now()},ext);return id};
const b=await pw.chromium.launch();
// leaving for the Rack cuts the page's own view transition short, which the browser reports on the page being left: not a fault
const gone=e=>{if(/Transition was aborted/.test(e.message))return;console.log('ERR',e.message);fail++};
const SETS=[['phone',390,844,true,false],['phone app, larger text',384,832,true,true],['laptop',1366,800,false,false]];
const boxes=pg=>pg.evaluate(()=>{const bx=s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect(),c=getComputedStyle(e);return r.width>0&&c.display!=='none'&&c.visibility!=='hidden'&&+c.opacity>0?{l:r.left,t:r.top,r:r.right,b:r.bottom,w:r.width,h:r.height}:null};
 const t=document.querySelector('.st-top .ttl'),tr=t.getBoundingClientRect(),ti=document.querySelector('#title'),ir=ti.getBoundingClientRect();
 return{back:bx('#back'),crit:bx('#crit'),xp:bx('#xp'),cm:bx('#cm'),wire:bx('#wire'),more:bx('.sc-bar .sc-more'),pop:bx('#cm-pop'),stage:bx('#stage'),
  name:{text:ti.textContent,h1:t.tagName,seen:tr.height>2&&+getComputedStyle(t).opacity>0,l:ir.left,r:ir.right,cut:ti.scrollWidth>ti.clientWidth+1,fs:parseFloat(getComputedStyle(ti).fontSize)},
  sai:parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sai-top'))||0,vw:innerWidth,vh:innerHeight,sw:document.documentElement.scrollWidth,
  rows:[...document.querySelectorAll('#cm-pop button')].map(x=>({k:x.dataset.k,t:x.textContent,l:x.getBoundingClientRect().left,r:x.getBoundingClientRect().right,h:x.getBoundingClientRect().height,cut:x.scrollWidth>x.clientWidth+1}))}});
const openMenu=async pg=>{if(!await pg.$('#cm-pop')){await pg.click('#cm');await pg.waitForTimeout(350)}};
const ONLY=process.argv.find(a=>/^\d+x\d+$/.test(a));   // one size alone, such as 390x844
for(const [name,w,h,phone,app] of SETS){
 if(ONLY&&ONLY!==w+'x'+h)continue;
 for(const lights of [false,true]){
  const tag=name+', Lights '+(lights?'On':'Off')+': ';
  const wid=await watch('Whiplash');
  const c=await b.newContext({viewport:{width:w,height:h},isMobile:phone,hasTouch:phone});
  await c.addInitScript(([l,t,app])=>{try{localStorage.setItem('scenapse-lights',l?'1':'0');if(t)sessionStorage.setItem('scenapse-web-token',t)}catch(e){}
   if(app)window.ScenapseApp={server:location.origin,refreshWebToken(){}};
   document.addEventListener('DOMContentLoaded',()=>{const st=document.createElement('style');st.textContent='.cns-ov{display:none!important}'+(app?':root{--sai-top:36px;--sai-bottom:24px}html{font-size:125%}':'');document.head.appendChild(st)})},[lights,null,app]);
  // ---- a sample film, signed out ----
  let pg=await c.newPage();pg.on('pageerror',gone);
  await pg.goto(B+'/cassette.html#filmx-retrospect');await pg.waitForTimeout(4200);
  if(phone&&await pg.evaluate(()=>document.documentElement.classList.contains('imm-ui'))){await pg.click('#dn');await pg.waitForTimeout(1500)}
  let r=await boxes(pg);
  const order=[r.back,r.crit,phone?r.xp:null,r.cm].filter(Boolean),inRow=order.every((x,i)=>x&&x.l>=-0.5&&x.r<=r.vw+0.5&&(!i||x.l>=order[i-1].r-0.5));
  ok(!!r.back&&!!r.crit&&!!r.cm&&(!phone||!!r.xp)&&inRow,tag+'the row is Rack, CritAIque'+(phone?', full screen':'')+' and the dots, in order, whole');
  ok(r.cm&&r.cm.w>=44&&r.cm.h>=44&&(!phone||(r.xp&&r.xp.w>=44)),tag+'the dots'+(phone?' and the full screen key are':' are')+' at least 44 across');
  ok(!r.name.seen&&r.name.h1==='H1'&&r.name.text==='The Conjuring',tag+'on Retrospect the film\'s name is off the row (the cassette says it) and still the page\'s heading');
  for(const side of ['w','e','i']){await pg.click('#wire [data-k="'+side+'"]');await pg.waitForTimeout(900);const q=await boxes(pg);
   if(side==='i')ok(!q.name.seen,tag+'on Introspect it is off the row too');
   else ok(q.name.seen&&!q.name.cut&&q.name.fs>=18&&q.name.l>=q.back.r-0.5&&q.name.r<=q.crit.l+0.5&&[q.crit,phone?q.xp:null,q.cm].filter(Boolean).every(x=>x.r<=q.vw+0.5),tag+'on '+(side==='w'?'Watch':'Explore')+' the name is in the row, whole ('+q.name.fs+' px), between Rack and the keys')}
  await pg.click('#wire [data-k="r"]');await pg.waitForTimeout(900);
  ok(r.sw<=r.vw+1,tag+'the page is no wider than the screen');
  if(app)ok(r.back.t>=r.sai&&r.cm.t>=r.sai,tag+'the row starts under the status bar ('+Math.round(r.cm.t)+' under '+r.sai+')');
  if(phone){ok(!r.more,tag+'the app\'s dots are gone from the foot');ok(r.wire&&r.wire.l<=13&&r.wire.r>=r.vw-13,tag+'W I R E takes the whole foot')}
  await openMenu(pg);r=await boxes(pg);
  // the app's page is signed in, so it can book the sample film too
  ok(r.rows.map(x=>x.k).join()===(app?'share,again,wrong':'share,wrong'),tag+'a sample film gets '+r.rows.map(x=>x.t).join(', ')+', no Edit and no Delete');
  ok(!!r.pop&&r.pop.l>=11.5&&r.pop.r<=r.vw-11.5&&r.pop.b<=r.vh-11.5&&r.pop.t>=r.cm.b&&Math.abs(r.pop.r-(r.cm.r-11))<1.5,tag+'the menu drops from the dots, on screen, its edge on the dots\' edge');
  ok(r.rows.every(x=>x.h>=48&&!x.cut&&x.l>=r.pop.l&&x.r<=r.pop.r),tag+'every row is 48 high or more with its words whole');
  if(SHOTS)await pg.screenshot({path:path.join(OUT,'cm-sample-'+name.replace(/\W+/g,'-')+(lights?'-on':'-off')+'.png')});
  await pg.keyboard.press('Escape');await pg.waitForTimeout(300);
  ok(!(await pg.$('#cm-pop'))&&await pg.evaluate(()=>document.activeElement.id==='cm'&&document.querySelector('#cm').getAttribute('aria-expanded')==='false'),tag+'Escape closes it and gives the dots the focus back');
  await openMenu(pg);await pg.mouse.click(8,r.vh/2);await pg.waitForTimeout(300);ok(!(await pg.$('#cm-pop')),tag+'a tap outside closes it');
  if(!phone){await pg.focus('#cm');await pg.keyboard.press('Enter');await pg.waitForTimeout(300);await pg.keyboard.press('ArrowDown');
   ok(await pg.evaluate(()=>document.activeElement.dataset.k==='wrong'),tag+'opened by the keyboard it starts on the first row and the arrow moves down');await pg.keyboard.press('Escape');await pg.waitForTimeout(250)}
  await openMenu(pg);await pg.click('#cm-pop [data-k="share"]');await pg.waitForTimeout(700);
  ok(await pg.evaluate(()=>!!document.querySelector('.sc-share .ss-card')&&!document.querySelector('#card .sc-shk')),tag+'Share opens the share sheet, and the card carries no Share key');
  await pg.keyboard.press('Escape');await pg.waitForTimeout(400);
  await openMenu(pg);await pg.click('#cm-pop [data-k="wrong"]');await pg.waitForTimeout(500);
  const sent=await pg.evaluate(()=>{const dd=[...document.querySelectorAll('#bug-ov dl dt')].find(x=>x.textContent==='Screen');return dd?dd.nextElementSibling.textContent:''});
  ok(/^Cassette · The Conjuring · Retrospect · \d+:\d\d/.test(sent),tag+'Something\'s wrong opens the report tagged "'+sent+'"');
  await pg.close();
  // ---- a real Watch, signed in ----
  await c.addInitScript(t=>{try{sessionStorage.setItem('scenapse-web-token',t)}catch(e){}},web);
  pg=await c.newPage();pg.on('pageerror',gone);
  await pg.goto(B+'/cassette.html#lw'+wid+'-watch');await pg.waitForTimeout(4200);
  if(phone&&await pg.evaluate(()=>document.documentElement.classList.contains('imm-ui'))){await pg.click('#dn');await pg.waitForTimeout(1500)}
  await openMenu(pg);r=await boxes(pg);
  ok(r.rows.map(x=>x.k).join()==='again,edit,wrong,del',tag+'a real Watch gets '+r.rows.map(x=>x.t).join(', '));
  ok(!!r.pop&&r.pop.l>=11.5&&r.pop.r<=r.vw-11.5&&r.rows.every(x=>!x.cut&&x.h>=48),tag+'all of it on screen, words whole');
  if(SHOTS)await pg.screenshot({path:path.join(OUT,'cm-watch-'+name.replace(/\W+/g,'-')+(lights?'-on':'-off')+'.png')});
  // Watch it again: a ticket with the film filled in
  await pg.click('#cm-pop [data-k="again"]');await pg.waitForSelector('.sw-win',{timeout:6000}).catch(()=>{});await pg.waitForTimeout(600);
  ok(await pg.evaluate(()=>{const w=document.querySelector('.sw-win');return !!w&&/Whiplash/.test(w.querySelector('h2').textContent)}),tag+'Watch it again opens a ticket for Whiplash');
  await pg.click('.sw-win .sw-close').catch(()=>{});await pg.waitForTimeout(500);
  // Edit details
  await openMenu(pg);await pg.click('#cm-pop [data-k="edit"]');await pg.waitForTimeout(500);
  let ed=await pg.evaluate(()=>{const e=document.querySelector('#cm-ed .cm-card');if(!e)return null;const r=e.getBoundingClientRect();
   const kids=[...e.querySelectorAll('input,button,legend,h3')].filter(x=>!x.hidden&&x.getBoundingClientRect().width>0).map(x=>x.getBoundingClientRect());
   return{l:r.left,r:r.right,t:r.top,b:r.bottom,vw:innerWidth,vh:innerHeight,in:kids.every(k=>k.left>=r.left-0.5&&k.right<=r.right+0.5),place:e.querySelector('#cm-p').value,reset:!e.querySelector('[data-a="reset"]').hidden,lines:[...e.querySelectorAll('p')].filter(p=>p.textContent.length>60).length}});
  ok(!!ed&&ed.l>=-0.5&&ed.r<=ed.vw+0.5&&ed.t>=0&&ed.b<=ed.vh+0.5&&ed.in&&ed.place==='Netflix'&&!ed.reset&&!ed.lines,tag+'Edit details opens whole, on screen, filled with what was recorded, no paragraph in it');
  if(SHOTS)await pg.screenshot({path:path.join(OUT,'cm-edit-'+name.replace(/\W+/g,'-')+(lights?'-on':'-off')+'.png')});
  await pg.fill('#cm-d','2026-12-20');await pg.fill('#cm-t','19:30');await pg.click('#cm-ed [data-m="theatre"]');await pg.fill('#cm-p','Coolidge Corner');
  await pg.fill('#cm-n','Asha');await pg.keyboard.press('Enter');await pg.fill('#cm-n','Ravi');
  await Promise.all([pg.waitForNavigation({timeout:9000}).catch(()=>{}),pg.click('#cm-ed .cm-b.main')]);await pg.waitForTimeout(4200);
  if(phone&&await pg.evaluate(()=>document.documentElement.classList.contains('imm-ui'))){await pg.click('#dn');await pg.waitForTimeout(1500)}
  const tix=await pg.evaluate(()=>(document.querySelector('#card .facts')||{innerText:''}).innerText.replace(/\s+/g,' '));
  ok(/Sun 20 Dec/.test(tix)&&/7:30 PM/.test(tix)&&/Theatre/.test(tix)&&/Coolidge Corner/.test(tix)&&/With\s*A\s*R/.test(tix),tag+'saved: the ticket says '+tix);
  const srvW=(await J('/api/watches',null,web)).find(x=>x.id===wid);if(process.env.DEBUG)console.log(JSON.stringify(srvW),await pg.evaluate(()=>document.querySelector('#cm-ed .cm-msg')?document.querySelector('#cm-ed .cm-msg').textContent:'closed'));
  ok(srvW&&srvW.mode==='streaming'&&srvW.service==='Netflix'&&srvW.details&&srvW.details.mode==='theatre',tag+'the recording itself is untouched on the server');
  await openMenu(pg);await pg.click('#cm-pop [data-k="edit"]');await pg.waitForTimeout(500);
  ok(await pg.evaluate(()=>{const e=document.querySelector('#cm-ed');return !!e&&!e.querySelector('[data-a="reset"]').hidden&&e.querySelectorAll('.cm-chip').length===2&&e.querySelector('#cm-p').value==='Coolidge Corner'}),tag+'opened again it shows the saved facts and offers As recorded');
  await Promise.all([pg.waitForNavigation({timeout:9000}).catch(()=>{}),pg.click('#cm-ed [data-a="reset"]')]);await pg.waitForTimeout(4200);
  if(phone&&await pg.evaluate(()=>document.documentElement.classList.contains('imm-ui'))){await pg.click('#dn');await pg.waitForTimeout(1500)}
  const tix2=await pg.evaluate(()=>(document.querySelector('#card .facts')||{innerText:''}).innerText.replace(/\s+/g,' '));
  ok(/Streaming/.test(tix2)&&/Netflix/.test(tix2)&&/Just you/.test(tix2)&&!/Coolidge/.test(tix2),tag+'As recorded puts the recording\'s facts back');
  // Delete cassette: asks first, Keep it keeps it, Delete leaves for the Rack
  await openMenu(pg);await pg.click('#cm-pop [data-k="del"]');await pg.waitForTimeout(400);
  ok(/Delete this cassette\?/.test(await pg.evaluate(()=>(document.querySelector('.sc-binq')||{innerText:''}).innerText)),tag+'Delete cassette asks first');
  await pg.click('.sc-binq .bq-no');await pg.waitForTimeout(300);
  ok((await J('/api/watches',null,web)).some(x=>x.id===wid),tag+'Keep it keeps it');
  await openMenu(pg);await pg.click('#cm-pop [data-k="del"]');await pg.waitForTimeout(300);
  await Promise.all([pg.waitForNavigation({timeout:9000}).catch(()=>{}),pg.click('.sc-binq .bq-yes')]);await pg.waitForTimeout(1500);
  ok(/room(\.html)?(#rack)?$/.test(pg.url())&&!(await J('/api/watches',null,web)).some(x=>x.id===wid),tag+'Delete erases it and leaves for the Rack ('+pg.url().replace(B,'')+')');
  await c.close()}}
await b.close();srv.kill();
console.log(fail?fail+' FAILED':'ALL PASS');process.exit(fail?1:0)})();
