// Your things is not a part of the Room (APP-43). On three phones, three tablet widths and two laptops, in both lights, signed in:
// the Room holds no Your things; Ready to WIRE lists four gadgets with a Pair key on the ones that pair through the
// phone, and the phone bar's face keeps three icons; the avatar wears the count of new notifications with nothing
// round it; a phone's avatar sheet and a laptop's avatar menu open Notifications and Profile; reading the list clears
// the count; Profile holds Taste, Where you watch and Seen before with its "Bring your films" key, then the
// notification settings. Signed out, the Room has no Your things either and nothing breaks.
// Run: node things-move.test.js   (needs the backend's Python packages; exit 0 = pass)
const pw=require('playwright'),{spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
const PORT=8796,B='http://127.0.0.1:'+PORT;let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const J=async(p,body)=>{const r=await fetch(B+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return r.json()};
const NOW=Date.now();
const FEED={now_ms:NOW,new:2,items:[
 {id:1,kind:'watch_invite',viewer_name:'D',title:'Sinners',when_ms:NOW+3*3600e3,at_ms:NOW-12*60e3,new:true,can_answer:true,plan_id:1,my_state:''},
 {id:2,kind:'reelview_ready',title:'The Conjuring',watch_id:3,at_ms:NOW-2*3600e3,new:true},
 {id:3,kind:'splice_ready',title:'Whiplash',at_ms:NOW-3*86400e3}]};
const READ=Object.assign({},FEED,{new:0,items:FEED.items.map(x=>Object.assign({},x,{new:false}))});
(async()=>{
const data=fs.mkdtempSync(path.join(os.tmpdir(),'sc-'));
const srv=spawn('python3',['-m','uvicorn','app:app','--port',String(PORT)],{cwd:path.join(__dirname,'../../backend'),env:Object.assign({},process.env,{SCENAPSE_DATA:data,SCENAPSE_LANDING:path.join(__dirname,'../../web')}),stdio:'ignore'});
for(let i=0;i<60;i++){try{await fetch(B+'/api/health');break}catch(e){await new Promise(r=>setTimeout(r,300))}}
const web=(await J('/api/signup',{name:'S',watcher_name:'tm.s',email:'tm@x.io',password:'longenough'})).token;
const b=await pw.chromium.launch();
for(const [w,h,phone] of [[320,568,1],[384,832,1],[480,1040,1],[700,900,0],[768,1024,0],[860,900,0],[1280,720,0],[1440,900,0]])for(const lights of [0,1]){const tag=w+'x'+h+(lights?'-on ':' ');
 const c=await b.newContext({viewport:{width:w,height:h},hasTouch:!!phone,isMobile:!!phone});let seen=false;
 await c.route('**/api/me/feed',r=>r.fulfill({json:seen?READ:FEED}));
 await c.route('**/api/me/feed/seen',r=>{seen=true;r.fulfill({json:READ})});
 const pg=await c.newPage();pg.on('pageerror',e=>{console.log('ERR',e.message);fail++});
 await pg.addInitScript(([t,l])=>{sessionStorage.setItem('scenapse-web-token',t);if(l)localStorage.setItem('scenapse-lights','1');
  document.addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent='.cns-ov,.sc-hint{display:none!important}';document.head.appendChild(s)})},[web,lights]);
 await pg.goto(B+'/room.html');await pg.waitForTimeout(3400);
 await pg.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='Not now'&&x.offsetParent);if(b)b.click()});
 const tap=s=>phone?pg.locator(s).first().tap():pg.locator(s).first().click();
 // the Room
 ok(await pg.evaluate(()=>!document.querySelector('#you,.yousec,.pstrip,.hb-row')&&!/Your things/.test(document.body.innerText)),tag+'the Room holds no Your things');
 // Ready to WIRE: four gadgets, three icons on the bar's face, a Pair key
 const g=await pg.evaluate(()=>({rows:[...document.querySelectorAll('#sc-pop .sc-row')].map(r=>r.dataset.k).join(' '),face:document.querySelectorAll('.ap-devs>*').length,li:document.querySelectorAll('.ap-wl li').length}));
 ok(g.rows==='ext phone watch earbuds',tag+'Ready to WIRE lists the extension, the phone, the watch and the earbuds ('+g.rows+')');
 if(phone){ok(g.li===4,tag+'the phone list has the four ('+g.li+')');ok(g.face<=3,tag+'the bar keeps three icons at most ('+g.face+')')}
 await tap(phone?'.ap-wh':'#appbar .sc-rdy');await pg.waitForTimeout(500);
 const key=phone?'.ap-wl li em.ap-pair':'#sc-pop .sc-row[data-k=earbuds] em.sc-pair';
 const k=await pg.evaluate(s=>{const e=[...document.querySelectorAll(s)].pop();if(!e)return null;const r=e.getBoundingClientRect(),p=e.closest('li,.sc-row').getBoundingClientRect();
  return {w:r.width,h:r.height,inrow:r.left>=p.left-1&&r.right<=p.right+1,onscreen:r.right<=innerWidth&&r.left>=0,whole:e.scrollWidth<=e.clientWidth+1,txt:e.textContent.trim()}},key);
 ok(!!k&&k.txt==='Pair'&&k.h>=40&&k.inrow&&k.onscreen&&k.whole,tag+'the earbuds have a whole Pair key, 40 tall, in their row'+(k?' ('+Math.round(k.w)+' by '+Math.round(k.h)+')':''));
 if(k){await pg.evaluate(s=>[...document.querySelectorAll(s)].pop().click(),key);await pg.waitForTimeout(300);
  ok(await pg.evaluate(p=>/Pairs through the phone app/.test(([...document.querySelectorAll(p?'.ap-wl li':'#sc-pop .sc-row')].pop()||{}).textContent||''),phone),tag+'Pair says where pairing happens')}
 await tap(phone?'.ap-wh':'#appbar .sc-rdy');await pg.waitForTimeout(400);
 // the avatar wears the count, with nothing round it
 const host=phone?'#appbar .sc-more':'#appbar .sc-who',disc=phone?'#appbar .sc-mav':'#appbar .sc-me';
 const a=await pg.evaluate(([hs,ds])=>{const h=document.querySelector(hs),d=document.querySelector(ds),n=h&&h.querySelector('.hb-av');if(!h||!d||!n)return null;
  const r=n.getBoundingClientRect(),v=d.getBoundingClientRect(),s=getComputedStyle(d);
  return {t:n.textContent.trim(),shown:r.width>0&&!n.hidden,corner:r.right>=v.right-8&&r.top<=v.top+8&&r.left>v.left+v.width/2&&r.bottom<v.top+v.height/2+4,on:r.right<=innerWidth&&r.top>=0,
   bare:s.borderTopWidth==='0px'&&s.outlineStyle==='none'&&(s.boxShadow==='none'||!/\b[1-9]\d*px\b.*\b0px 0px\b/.test(s.boxShadow)),letter:d.textContent.trim()}},[host,disc]);
 ok(!!a&&a.shown&&a.t==='2',tag+'the avatar shows 2 new'+(a?' ("'+a.t+'")':''));
 ok(!!a&&a.corner&&a.on,tag+'the count sits on the avatar\'s top right corner, on screen');
 ok(!!a&&a.bare&&a.letter.length===1,tag+'nothing is drawn round the avatar and its letter is alone ("'+(a&&a.letter)+'")');
 // the way in: a phone's sheet, a laptop's menu
 await tap(phone?'#appbar .sc-more':'#appbar .sc-me');await pg.waitForTimeout(500);
 const rows=phone?['.hb-srow','.sc-end .sc-who']:['.hb-menu button:nth-of-type(1)','.hb-menu button:nth-of-type(2)'];
 const m=await pg.evaluate(rs=>rs.map(s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();
  return {t:e.innerText.replace(/\s+/g,' ').trim(),h:r.height,on:r.width>0&&r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight,
   cut:[...e.querySelectorAll('span,small,b')].some(x=>x.offsetWidth&&x.scrollWidth>x.clientWidth+1)}}),rows);
 ok(!!m[0]&&/^Notifications/.test(m[0].t)&&/2 new/.test(m[0].t)&&m[0].on&&!m[0].cut&&m[0].h>=44,tag+'the avatar opens a Notifications row with "2 new"'+(m[0]?' ("'+m[0].t+'")':''));
 ok(!!m[1]&&/Profile/.test(m[1].t)&&/Taste, where, seen before/.test(m[1].t)&&m[1].on&&!m[1].cut&&m[1].h>=44,tag+'and a Profile row'+(m[1]?' ("'+m[1].t+'")':''));
 if(m[0]){await tap(rows[0]);await pg.waitForTimeout(900);
  const p=await pg.evaluate(()=>{const e=document.querySelector('div.hb');if(!e)return null;const s=getComputedStyle(e);return {inn:e.classList.contains('in'),op:+s.opacity,n:e.querySelectorAll('.hb-it,[data-id]').length,t:e.innerText}});
  ok(!!p&&p.inn&&p.op===1&&/kept you a seat/.test(p.t)&&/REelVIEW ready/.test(p.t),tag+'Notifications opens with the list');
  await pg.evaluate(()=>window.ScenapseHub&&ScenapseHub.close());await pg.waitForTimeout(1900);
  ok(await pg.evaluate(hs=>{const n=document.querySelector(hs+' .hb-av');return !n||n.hidden||!n.getBoundingClientRect().width},host),tag+'once read, the count leaves the avatar')}
 // Profile
 await pg.evaluate(()=>{if(document.documentElement.classList.contains('sc-more-on'))document.querySelector('.sc-more').click()});await pg.waitForTimeout(300);
 await tap(phone?'#appbar .sc-more':'#appbar .sc-me');await pg.waitForTimeout(500);
 if(m[1]){await tap(rows[1]);await pg.waitForTimeout(1600);
  const f=await pg.evaluate(()=>{const top=s=>{const e=document.querySelector(s);return e&&e.getBoundingClientRect().width?e.getBoundingClientRect().top+scrollY:null};
   const hs=[...document.querySelectorAll('.pf-h')].filter(e=>e.offsetWidth).map(e=>e.textContent.trim()),k=document.querySelector('#pf-hist'),ks=k&&getComputedStyle(k);
   return {hs:hs.join(' | '),bring:k?k.textContent.trim():'',filled:!!ks&&ks.backgroundColor!=='rgba(0, 0, 0, 0)',kh:k?k.getBoundingClientRect().height:0,whole:!!k&&k.scrollWidth<=k.clientWidth+1,
    ntg:top('#pf-ntg'),hist:top('#pf-hist'),ntgT:(document.querySelector('#pf-ntg')||{}).innerText||''}});
  const want=['Taste','Where you watch','Seen before'],at=want.map(x=>f.hs.split(' | ').indexOf(x));
  ok(at[0]===0&&at[1]===1&&at[2]===2,tag+'Profile opens with Taste, Where you watch, Seen before ('+f.hs+')');
  ok(f.bring==='Bring your films'&&f.filled&&f.kh>=40&&f.whole,tag+'Seen before has a filled "Bring your films" key ('+f.bring+', '+Math.round(f.kh)+' tall)');
  ok(f.ntg!==null&&f.hist!==null&&f.ntg>f.hist&&/Notification settings/.test(f.ntgT),tag+'notification settings sit below, apart from the list')}
 ok(await pg.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),tag+'the page is no wider than the screen');
 await c.close()}
// signed out: the sample Room has no Your things and the bar still works
for(const [w,h,phone] of [[384,832,1],[1440,900,0]]){const tag=w+'x'+h+' signed out ';
 const c=await b.newContext({viewport:{width:w,height:h},hasTouch:!!phone,isMobile:!!phone});const pg=await c.newPage();pg.on('pageerror',e=>{console.log('ERR',e.message);fail++});
 await pg.goto(B+'/room.html');await pg.waitForTimeout(2600);
 ok(await pg.evaluate(()=>!document.querySelector('#you,.yousec,.pstrip')&&!/Your things/.test(document.body.innerText)),tag+'the Room holds no Your things');
 ok(await pg.evaluate(()=>[...document.querySelectorAll('#sc-pop .sc-row')].map(r=>r.dataset.k).join(' ')==='ext phone watch earbuds'),tag+'Ready to WIRE lists the four gadgets');
 ok(await pg.evaluate(()=>!document.querySelector('.hb-av:not([hidden])')),tag+'no count on the avatar');
 await c.close()}
await b.close();srv.kill();console.log(fail?fail+' FAILED':'ALL PASS');process.exit(fail?1:0)})();
