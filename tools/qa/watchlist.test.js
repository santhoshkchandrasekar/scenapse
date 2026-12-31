// The Watchlist (APP-53): films waiting for a time. On the "I want to watch" bar a List key sits beside Suggest as a
// key of its own, with no count on it; it opens the list in the bar's dropdown, where the heading carries the count
// and each film has a Book key and a key to take it off. The film's window has "Add to Watchlist" on one line.
// A film on the list wears a small mark on its poster in the search results. A booked Watch that passed its time
// unwatched moves to the list. Phone sizes at 125% text and a laptop, both lights.
// Run: node watchlist.test.js [--shots dir]   (needs the backend's Python packages)
const pw=require('playwright'),{spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
const PORT=8793,B='http://127.0.0.1:'+PORT;let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const SH=process.argv.includes('--shots')?process.argv[process.argv.indexOf('--shots')+1]:null;if(SH)fs.mkdirSync(SH,{recursive:true});
const J=async(p,body,tok)=>{const r=await fetch(B+p,{method:body?'POST':'GET',headers:Object.assign({'Content-Type':'application/json'},tok?{Authorization:'Bearer '+tok}:{}),body:body?JSON.stringify(body):undefined});return r.json()};
(async()=>{
const data=fs.mkdtempSync(path.join(os.tmpdir(),'sc-'));
const srv=spawn('python3',['-m','uvicorn','app:app','--port',String(PORT)],{cwd:path.join(__dirname,'../../backend'),env:Object.assign({},process.env,{SCENAPSE_DATA:data,SCENAPSE_LANDING:path.join(__dirname,'../../web')}),stdio:'ignore'});
for(let i=0;i<60;i++){try{await fetch(B+'/api/health');break}catch(e){await new Promise(r=>setTimeout(r,300))}}
const b=await pw.chromium.launch();let N=0;
const viewer=async()=>{const n='wl'+(++N);return (await J('/api/signup',{name:'S',watcher_name:n+'.s',email:n+'@x.io',password:'longenough'})).token};
const FOUND=[{ref:'tmdb:1',title:'Sinners',year:2025,poster:null,places:[],runtime_s:8220},{ref:'tmdb:2',title:'Sing Street',year:2016,poster:null,places:[],runtime_s:6360}];
const open=async(w,h,lights,tok,phone,page)=>{const cx=await b.newContext(Object.assign({viewport:{width:w,height:h},deviceScaleFactor:SH?2:1},phone?{hasTouch:true,isMobile:true}:{}));
 await cx.addInitScript(([t,l,ph])=>{sessionStorage.setItem('scenapse-web-token',t);localStorage.setItem('scenapse-wired','1');if(l)localStorage.setItem('scenapse-lights','1');
  document.addEventListener('DOMContentLoaded',()=>{const e=document.createElement('style');e.textContent='.cns-ov{display:none!important}'+(ph?'html{text-size-adjust:125%;-webkit-text-size-adjust:125%}':'');document.head.appendChild(e)});if(ph)window.ScenapseApp={server:location.origin,refreshWebToken(){}}},[tok,lights,phone]);
 await cx.route('**/api/film-search**',r=>r.fulfill({json:{films:FOUND}}));
 if(SH)await cx.route('https://image.tmdb.org/**',r=>r.fulfill({path:path.join(__dirname,'../../web/img/p-madmax.jpg'),contentType:'image/jpeg'}));
 const pg=await cx.newPage();pg.on('pageerror',e=>{console.log('ERR',e.message);fail++});await pg.goto(B+'/'+(page||'room.html'));await pg.waitForTimeout(3200);
 await pg.evaluate(()=>{for(const e of document.querySelectorAll('body *')){if(e.children.length<6&&/^WIRE up\s*Press it when/.test(e.textContent.trim())&&getComputedStyle(e).position!=='static'){e.style.display='none'}}});
 return {cx,pg}};
const bar=pg=>pg.evaluate(()=>{const r=e=>{const b=e.getBoundingClientRect();return {l:b.left,t:b.top,r:b.right,b:b.bottom,w:b.width,h:b.height}},q=s=>document.querySelector(s),wl=q('.sw-wl'),as=q('.sw-ask'),box=q('.sw-sugg'),bd=q('.sw-body');
 const one=e=>{const g=document.createRange();g.selectNodeContents(e);return new Set([...g.getClientRects()].filter(x=>x.width>1).map(x=>Math.round(x.top))).size};
 return {wl:r(wl),as:r(as),bd:r(bd),ph:(()=>{const i=q('.sw-line input'),cs=getComputedStyle(i),x=document.createElement('canvas').getContext('2d');x.font=cs.fontWeight+' '+cs.fontSize+' '+cs.fontFamily;return x.measureText(i.placeholder).width+parseFloat(cs.paddingLeft)})(),lab:[wl,as].map(e=>getComputedStyle(e.querySelector('b')).display!=='none'&&e.querySelector('b').getBoundingClientRect().height>4),typing:q('.sw-line').classList.contains('sw-typing'),wlT:wl.textContent.trim(),asT:as.textContent.trim(),wlBg:getComputedStyle(wl).backgroundColor,bdBg:getComputedStyle(bd).backgroundColor,asBg:getComputedStyle(as).backgroundImage,
  open:!box.hidden,exp:wl.getAttribute('aria-expanded'),head:(box.querySelector('.sw-wlh')||{}).textContent||'',note:(box.querySelector('.sw-note')||{}).textContent||'',
  rows:[].map.call(box.querySelectorAll('.sw-wr'),x=>({t:x.querySelector('.sw-wro b').textContent,lines:Math.round(x.querySelector('.sw-wro b').getBoundingClientRect().height/parseFloat(getComputedStyle(x.querySelector('.sw-wro b')).lineHeight)),bk:r(x.querySelector('.sw-wrb')),rm:r(x.querySelector('.sw-wrx')),row:r(x)})),box:r(box),vw:innerWidth,
  found:[].map.call(box.querySelectorAll('.sw-opt'),x=>({t:x.querySelector('.sw-ot b').textContent,mark:!!x.querySelector('.sw-po>.sw-bm')}))}});
const tap=(pg,sel,phone)=>phone?pg.locator(sel).first().tap():pg.locator(sel).first().click();

for(const [w,h,phone] of [[384,832,1],[360,780,1],[320,568,1],[1366,820,0]])for(const lights of [0,1]){
 const tag=w+'x'+h+(lights?' Lights On: ':' Lights Off: '),tok=await viewer();
 let o=await open(w,h,lights,tok,phone),pg=o.pg,m=await bar(pg);
 ok(phone?(w<=340||(m.lab[0]&&m.lab[1])):(!m.lab[0]&&!m.lab[1]),tag+(phone?'at rest both keys show their words':'a laptop key is its mark alone'));
 ok(m.wlT==='List'&&m.asT==='Suggest'&&!/\d/.test(m.wlT)&&m.wl.r<=m.as.l-2&&m.wlBg!==m.bdBg&&Math.abs(m.wl.t-m.as.t)<1&&Math.abs(m.wl.h-m.as.h)<1,tag+'List and Suggest are two keys with a gap between them, no count on List, List in its own colour');
 ok((!phone||(m.wl.w>=44&&m.as.w>=44))&&m.as.r<=m.vw+1&&m.ph<=m.bd.w-4,tag+'both keys are wide enough to tap and the text box shows its words whole ('+Math.round(m.ph)+' in '+Math.round(m.bd.w)+')');
 await tap(pg,'.sw-wl',phone);await pg.waitForTimeout(500);m=await bar(pg);
 ok(m.open&&m.exp==='true'&&/^Your Watchlist$/.test(m.head.trim())&&m.note==='Nothing on it yet'&&!m.rows.length,tag+'an empty list opens and says so');
 await tap(pg,'.sw-wl',phone);await pg.waitForTimeout(300);ok(!(await bar(pg)).open,tag+'the key closes it again');
 // add from the film's window
 await pg.evaluate(()=>ScenapsePlan.open({title:'Mad Max: Fury Road',year:2015,runtime_s:7200,ref:'tmdb:76341'}));await pg.waitForTimeout(900);
 let k=await pg.evaluate(()=>{const e=document.querySelector('.sw-win .sw-wla'),s=e.lastChild,g=document.createRange();g.selectNodeContents(s);const b=e.getBoundingClientRect();
  return {t:e.textContent.trim(),hid:e.hidden,lines:new Set([...g.getClientRects()].map(x=>Math.round(x.top))).size,r:b.right,l:b.left,h:b.height,vw:innerWidth}});
 ok(k.t==='Add to Watchlist'&&!k.hid&&k.lines===1&&k.l>=0&&k.r<=k.vw+1&&k.h>=44,tag+'the window offers Add to Watchlist on one line');
 if(SH&&w===384&&!lights)await pg.screenshot({path:path.join(SH,'window.png')});
 await tap(pg,'.sw-win .sw-wla',phone);await pg.waitForTimeout(700);
 k=await pg.evaluate(()=>{const e=document.querySelector('.sw-win .sw-wla');return {t:e.textContent.trim(),on:e.getAttribute('aria-pressed')}});
 ok(k.t==='On your Watchlist'&&k.on==='true'&&(await J('/api/watchlist',null,tok)).films.map(f=>f.title).join()==='Mad Max: Fury Road',tag+'a tap adds the film and the key says so');
 await tap(pg,'.sw-win .sw-opt2',phone);await pg.waitForTimeout(500);
 ok(await pg.evaluate(()=>document.querySelector('.sw-win .sw-wla').hidden),tag+'the key steps aside once the booking is under way');
 await tap(pg,'.sw-win .sw-close',phone);await pg.waitForTimeout(500);
 await J('/api/watchlist',{title:'Sinners',year:2025,film_ref:'tmdb:1'},tok);await J('/api/watchlist',{title:'The Long Night Ferry to the Far Side of Nowhere'},tok);
 await tap(pg,'.sw-wl',phone);await pg.waitForTimeout(900);m=await bar(pg);
 ok(/Your Watchlist \u00b7 3$/.test(m.head.trim())&&m.rows.length===3&&m.rows[0].t.startsWith('The Long Night')&&m.rows[2].t==='Mad Max: Fury Road',tag+'the dropdown carries the count and the films, newest first');
 ok(m.rows.every(x=>x.lines<=2&&x.bk.r<=x.rm.l&&x.rm.r<=m.box.r+.5&&(!phone||(x.bk.h>=44&&x.rm.h>=44&&x.rm.w>=44)))&&m.box.r<=m.vw+1&&m.box.l>=-1,tag+'each film has Book and a key to take it off, inside the screen, a name in two lines at most');
 if(SH&&(w===384||!phone))await pg.screenshot({path:path.join(SH,(phone?'list':'laptop')+(lights?'-on':'')+'.png')});
 await tap(pg,'.sw-wrx',phone);await pg.waitForTimeout(800);m=await bar(pg);
 ok(m.rows.length===2&&/\u00b7 2$/.test(m.head.trim())&&(await J('/api/watchlist',null,tok)).films.length===2,tag+'the key takes a film off, and the count follows');
 // typing: the keys fold to their marks and the text box takes the room; they open again when the box is left empty
 {await pg.locator('.sw-line input').fill('');await tap(pg,'.sw-wl',phone).catch(()=>{});await pg.waitForTimeout(200);if((await bar(pg)).open){await tap(pg,'.sw-wl',phone);await pg.waitForTimeout(200)}
  await pg.evaluate(()=>document.activeElement&&document.activeElement.blur());await pg.waitForTimeout(700);const r0=await bar(pg);await pg.locator('.sw-line input').focus();await pg.locator('.sw-line input').pressSequentially('si',{delay:30});await pg.waitForTimeout(600);const r1=await bar(pg);
  ok(r1.typing&&!r1.lab[0]&&!r1.lab[1]&&r1.wl.w<=44.5&&r1.as.w<=44.5&&(!phone||r1.wl.w>=44)&&(w<=340||r1.bd.w>r0.bd.w+(phone?20:6))&&r1.as.r<=r1.vw+1,tag+'typing folds both keys to their marks and the text box grows ('+Math.round(r0.bd.w)+' to '+Math.round(r1.bd.w)+')');
  await pg.locator('.sw-line input').fill('');await pg.evaluate(()=>document.querySelector('.sw-line input').blur());await pg.waitForTimeout(800);const r2=await bar(pg);
  ok(!r2.typing&&Math.abs(r2.bd.w-r0.bd.w)<1&&(!phone||w<=340||(r2.lab[0]&&r2.lab[1])),tag+'an empty box that is left opens the keys again')}
 // typing puts the search back; a film on the list wears the mark
 await pg.locator('.sw-line input').fill('sin');await pg.waitForTimeout(900);m=await bar(pg);
 ok(m.open&&!m.rows.length&&m.exp==='false'&&m.found.length===2&&m.found[0].mark&&!m.found[1].mark,tag+'typing shows the search, and the film on the list wears the mark on its poster');
 if(SH&&w===384&&!lights)await pg.screenshot({path:path.join(SH,'search.png')});
 await pg.locator('.sw-line input').fill('');await pg.waitForTimeout(300);
 await tap(pg,'.sw-wl',phone);await pg.waitForTimeout(700);await pg.locator('.sw-wrb').first()[phone?'tap':'click']();await pg.waitForTimeout(900);
 ok(await pg.evaluate(()=>{const w=document.querySelector('.sw-win');return !!w&&w.getAttribute('aria-label')==='Sinners'&&document.querySelector('.sw-sugg').hidden}),tag+'Book opens that film\u2019s window');
 await o.cx.close()}

// a booked Watch that passed its time moves to the list (the server moves it when the list is read)
{const tok=await viewer(),id=(await J('/api/plans',{title:'Club Kid',at_ms:Date.now()+3600000},tok)).plan.id;
 require('child_process').execFileSync('python3',['-c','import sqlite3,sys,time,glob,os\nfor f in glob.glob(os.path.join(sys.argv[1],"*.db"))+glob.glob(os.path.join(sys.argv[1],"*.sqlite*")):\n  c=sqlite3.connect(f)\n  try:\n    c.execute("update watch_plans set at_ms=? where id=?",(int(time.time()*1000)-5*3600000,int(sys.argv[2])));c.commit()\n  except Exception as e: pass\n',data,String(id)]);
 const o=await open(384,832,0,tok,1);await o.pg.locator('.sw-wl').tap();await o.pg.waitForTimeout(900);const m=await bar(o.pg);
 ok(m.rows.length===1&&m.rows[0].t==='Club Kid'&&!(await o.pg.$('.sw-tab')),'a booked Watch that passed its time is on the Watchlist, and off the line');await o.cx.close()}

// World's View and the Booth: a film on the list wears the mark on its poster
{const tok=await viewer();await J('/api/watchlist',{title:'Knives Out'},tok);
 const o=await open(384,832,0,tok,1,'house.html');await o.pg.waitForTimeout(1200);
 const m=await o.pg.evaluate(()=>[].map.call(document.querySelectorAll('.h-wv-it'),li=>[li.querySelector('.h-wv-hd strong').textContent,!!li.querySelector('.h-wv-ps>.sw-bm')]));
 ok(m.length>=4&&m.filter(x=>x[1]).map(x=>x[0]).join()==='Knives Out','World\u2019s View: only the film on the list wears the mark ('+m.filter(x=>x[1]).map(x=>x[0]).join()+')');
 if(SH){await o.pg.evaluate(()=>{const e=document.querySelector('.h-wv-ps>.sw-bm');if(e)e.closest('.h-wv-it').scrollIntoView({block:'center'})});await o.pg.waitForTimeout(400);await o.pg.screenshot({path:path.join(SH,'world.png')})}
 await o.cx.close()}
await b.close();srv.kill();console.log(fail?fail+' FAILED':'ALL PASS');process.exit(fail?1:0)})();
