// The booked Watch's strip on phones: it sits in the place of the shelf's label ("Take one for a spin") while the
// first cassette is in front, and trades places with the label as the shelf is swiped; it never covers the Room's
// question or the lamp, the shelf does not move. It is a small strip on the left with a ticket mark, the
// words "Coming up in 13 hours" and an arrow. The booking is an extra cassette in front of the shelf; no film leaves.
// Five phone sizes at 125% text, both lights. Run: node booked-strip.test.js   (needs the backend's Python packages)
const pw=require('playwright'),{spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
const PORT=8789,B='http://127.0.0.1:'+PORT;let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const J=async(p,body,tok,method)=>{const r=await fetch(B+p,{method:method||(body?'POST':'GET'),headers:Object.assign({'Content-Type':'application/json'},tok?{Authorization:'Bearer '+tok}:{}),body:body?JSON.stringify(body):undefined});return r.json()};
(async()=>{
const data=fs.mkdtempSync(path.join(os.tmpdir(),'sc-'));
const srv=spawn('python3',['-m','uvicorn','app:app','--port',String(PORT)],{cwd:path.join(__dirname,'../../backend'),env:Object.assign({},process.env,{SCENAPSE_DATA:data,SCENAPSE_LANDING:path.join(__dirname,'../../web')}),stdio:'ignore'});
for(let i=0;i<60;i++){try{await fetch(B+'/api/health');break}catch(e){await new Promise(r=>setTimeout(r,300))}}
const b=await pw.chromium.launch();let N=0;
const viewer=async title=>{const n='bs'+(++N);const tok=(await J('/api/signup',{name:'S',watcher_name:n+'.s',email:n+'@x.io',password:'longenough'})).token;
 const t=new Date();t.setDate(t.getDate()+1);t.setHours(11,30,0,0);if(title)await J('/api/plans',{title,at_ms:t.getTime(),place:'Netflix'},tok);return tok};
const open=async(w,h,lights,tok)=>{const cx=await b.newContext({viewport:{width:w,height:h},hasTouch:true,isMobile:true});
 await cx.addInitScript(([t,l])=>{sessionStorage.setItem('scenapse-web-token',t);localStorage.setItem('scenapse-wired','1');if(l)localStorage.setItem('scenapse-lights','1');
  document.addEventListener('DOMContentLoaded',()=>{const e=document.createElement('style');e.textContent='.cns-ov{display:none!important}html{text-size-adjust:125%;-webkit-text-size-adjust:125%}';document.head.appendChild(e)});window.ScenapseApp={server:location.origin,refreshWebToken(){}}},[tok,lights]);
 const pg=await cx.newPage();pg.on('pageerror',e=>{console.log('ERR',e.message);fail++});await pg.goto(B+'/room.html');await pg.waitForTimeout(3200);return {cx,pg}};
const read=pg=>pg.evaluate(()=>{const r=e=>{if(!e)return null;const b=e.getBoundingClientRect();return {l:b.left,t:b.top,r:b.right,b:b.bottom}},q=s=>document.querySelector(s),t=q('.sw-tab'),l=q('.ap-nxl');
 return {tab:r(t),op:t?+getComputedStyle(t).opacity:null,vis:t?getComputedStyle(t).visibility:null,name:t&&[t.children[1].scrollWidth,t.children[1].clientWidth],time:t&&r(t.children[2]),timeCut:t&&t.children[2].scrollWidth>t.children[2].clientWidth+1,
  words:t?[].filter.call(t.querySelectorAll('em,b,span'),e=>getComputedStyle(e).display!=='none').map(e=>e.textContent).join(''):'',kw:(q('.ap-shelf')||{}).firstElementChild?q('.ap-shelf').firstElementChild.getBoundingClientRect().width:0,kl:q('.ap-shelf')?q('.ap-shelf').firstElementChild.getBoundingClientRect().left:0,tl:t?Math.min.apply(0,[].filter.call(t.children,e=>e.getBoundingClientRect().width).map(e=>e.getBoundingClientRect().left)):0,tr:t?Math.max.apply(0,[].filter.call(t.children,e=>e.getBoundingClientRect().width).map(e=>e.getBoundingClientRect().right)):0,lab:r(l),lop:l?+getComputedStyle(l).opacity:null,h:r(q('.nxh .sc-h')),line:r(q('.sw-line')),shelf:r(q('.ap-shelf')),films:[].map.call(document.querySelectorAll('.ap-shelf .kas .kt'),e=>e.textContent),dots:document.querySelectorAll('.ap-dots i').length,dot:[].findIndex.call(document.querySelectorAll('.ap-dots i'),e=>e.classList.contains('on')),ids:document.querySelectorAll('#wireup').length,mark:t?[].filter.call(t.querySelectorAll('svg'),e=>e.getBoundingClientRect().width>4).length:0,wide:document.documentElement.scrollWidth>innerWidth+1}});
const slide=(pg,x)=>pg.evaluate(async x=>{const s=document.querySelector('.ap-shelf');s.style.scrollSnapType='none';s.scrollLeft=x;await new Promise(r=>setTimeout(r,250))},x);
const LONG='The Long Night Ferry to the Far Side of Nowhere';
const plain=await viewer(null),short=await viewer('Digger'),long=await viewer(LONG);
for(const [w,h] of [[384,832],[360,780],[412,915],[390,844],[320,568]])for(const lights of [0,1]){
 const tag=w+'x'+h+(lights?' Lights On: ':' Lights Off: ');
 let o=await open(w,h,lights,plain);const a=await read(o.pg);await o.cx.close();
 ok(!a.tab&&a.lab&&a.lop===1&&a.films.length===4&&a.films[0]==='Sinners'&&a.dots===4,tag+'nothing booked: the label shows, no strip, four cassettes');
 for(const [tok,title] of [[short,'Digger'],[long,LONG]]){const nm=title.length>10?'long name':'short name';
  o=await open(w,h,lights,tok);let m=await read(o.pg);
  ok(m.tab&&m.op===1&&m.lop===0,tag+nm+': the strip stands in the label\'s place');
  ok(m.tab&&m.tab.t>=m.line.b&&m.tab.t>=m.h.b,tag+nm+': the strip is below the question and the ticket bar');
  ok(m.tab&&m.tab.b<=m.shelf.t-2&&m.tab.l>=m.lab.l-1&&m.tab.r<=w-15,tag+nm+': it sits on the cards\' left line, clear of the shelf and inside the screen');
  ok(m.tab&&!m.timeCut&&m.time.r<=m.tab.r&&m.name[0]<=m.name[1]+1&&/^Coming upin \d+ hours?$/.test(m.words)&&m.words.indexOf(title)<0,tag+nm+': it says how long until the Watch, every word whole, and not the film again ('+m.words+')');
  ok(m.tab.b-m.tab.t<=34&&m.tab.r-m.tab.l<=m.kw,tag+nm+': a small strip, slim and shorter than the cassette ('+Math.round(m.tab.r-m.tab.l)+' / '+Math.round(m.kw)+')');
  ok(Math.abs(m.shelf.t-a.shelf.t)<1&&Math.abs(m.h.t-a.h.t)<1,tag+nm+': the question and the shelf are where they are with nothing booked');
  ok(!m.wide,tag+nm+': the page is no wider than the screen');
  ok(m.films.length===5&&m.films[0]===title&&m.films[1]==='Sinners'&&m.dots===5&&m.dot===0&&m.ids===1,tag+nm+': the booking is an extra cassette in front, Sinners and the rest stay, five dots ('+m.films.map(x=>x.slice(0,10)).join(', ')+')');
  ok(m.mark===2&&m.tab.l<=m.lab.l+1,tag+nm+': the strip starts on the left line with the ticket mark and an arrow');
  await slide(o.pg,40);const mid=await read(o.pg);
  ok(mid.op<1&&mid.op>0&&mid.lop===0&&Math.abs(mid.shelf.t-m.shelf.t)<1,tag+nm+': a short swipe dims the strip, the label waits, the shelf does not move');
  await slide(o.pg,Math.round(w*.72));const far=await read(o.pg);
  ok(far.vis==='hidden'&&far.lop===1&&Math.abs(far.shelf.t-m.shelf.t)<1,tag+nm+': on the next film the label shows and the strip is gone');
  await slide(o.pg,0);const back=await read(o.pg);ok(back.op===1&&back.lop===0,tag+nm+': back on the first cassette the strip returns');
  if(title==='Digger'&&w===384&&!lights){await o.pg.locator('.sw-tab').tap();await o.pg.waitForTimeout(700);ok(await o.pg.evaluate(()=>!!document.querySelector('.sw-tkw,.sw-win')),tag+'a tap on the strip opens the ticket')}
  await o.cx.close()}}
// the countdown's words
{const say=async ms=>{const tok=await viewer(null);await J('/api/plans',{title:'Digger',at_ms:Date.now()+ms+20000,place:'Netflix'},tok);
  const o=await open(384,832,0,tok),m=await read(o.pg);await o.cx.close();return m.words};
 let w=await say(25*60000);ok(w==='Coming upin 25 min','25 minutes away: "'+w+'"');
 w=await say(3600000);ok(w==='Coming upin 1 hour','an hour away: "'+w+'"');
 w=await say(13*3600000);ok(w==='Coming upin 13 hours','13 hours away: "'+w+'"');
 w=await say(5*86400000);ok(w==='Coming upin 5 days','five days away: "'+w+'"');}
// the booking is cancelled: the label is back as it was
{const tok=await viewer('Digger'),o=await open(384,832,0,tok);const id=(await J('/api/plans',null,tok)).plans[0].id;
 await o.pg.evaluate(async([id,t])=>{await fetch('/api/plans/'+id+'/cancel',{method:'POST',headers:{Authorization:'Bearer '+t}})},[id,tok]);
 await o.pg.reload();await o.pg.waitForTimeout(3000);const m=await read(o.pg);ok(!m.tab&&m.lop===1&&m.films.length===4&&m.films[0]==='Sinners'&&m.dots===4,'cancelled: no strip, the label shows, four cassettes again');await o.cx.close()}
// laptops: the booking takes the big cassette and its film heads the small ones, four in the place of three; nothing overlaps or runs off
for(const [w,h] of [[1440,900],[1280,720],[1000,800],[760,900]]){const tok=await viewer('Digger');
 const cx=await b.newContext({viewport:{width:w,height:h}});await cx.addInitScript(([t])=>{sessionStorage.setItem('scenapse-web-token',t);localStorage.setItem('scenapse-wired','1');document.addEventListener('DOMContentLoaded',()=>{const e=document.createElement('style');e.textContent='.cns-ov{display:none!important}';document.head.appendChild(e)})},[tok]);
 const pg=await cx.newPage();pg.on('pageerror',e=>{console.log('ERR',e.message);fail++});await pg.goto(B+'/room.html');await pg.waitForTimeout(3200);
 const see=()=>pg.evaluate(()=>{const ks=[].map.call(document.querySelectorAll('.nx .kas'),k=>{const r=k.getBoundingClientRect(),t=k.querySelector('.kt'),tr=t.getBoundingClientRect();return {t:t.textContent,kk:k.querySelector('.kk').textContent,l:r.left,t0:r.top,r:r.right,b:r.bottom,in:tr.right<=r.right+1&&tr.left>=r.left-1}});
  const hit=(a,b)=>a.l<b.r-1&&b.l<a.r-1&&a.t0<b.b-1&&b.t0<a.b-1;let over=0;for(let i=0;i<ks.length;i++)for(let j=i+1;j<ks.length;j++)if(hit(ks[i],ks[j]))over++;
  return {ks,over,wide:document.documentElement.scrollWidth>innerWidth+1,sizes:[...new Set(ks.slice(1).map(k=>Math.round(k.r-k.l)+'x'+Math.round(k.b-k.t0)))]}});
 let m=await see();const tag='laptop '+w+': ';
 ok(m.ks.length===5&&m.ks[0].t==='Digger'&&m.ks[1].t==='Sinners'&&m.ks[1].kk==='Horror',tag+'the booking is on the big cassette and Sinners heads the small ones ('+m.ks.map(k=>k.t.slice(0,8)).join(', ')+')');
 ok(!m.over&&!m.wide&&m.sizes.length===1&&m.ks.every(k=>k.in&&k.r<=w),tag+'four small cassettes of one size ('+m.sizes[0]+'), none overlapping, names inside, page no wider than the screen');
 const sent=await pg.evaluate(()=>{let got=null;const S=window.ScenapseStart,o=S.open;S.open=a=>{got=a;return true};document.querySelector('.nxs .kas.sw-own').click();S.open=o;return got});
 ok(sent&&sent.title==='Sinners'&&!sent.plan_id,tag+'WIRE up on Sinners starts Sinners, not the booking');
 const id=(await J('/api/plans',null,tok)).plans[0].id;await J('/api/plans/'+id+'/cancel',{},tok);await pg.reload();await pg.waitForTimeout(3000);m=await see();
 ok(m.ks.length===4&&m.ks[0].t==='Sinners'&&!m.over,tag+'cancelled: Sinners is back on the big cassette, three small ones');await cx.close()}
await b.close();srv.kill();console.log(fail?fail+' FAILED':'ALL PASS');process.exit(fail?1:0)})();
