// A booked Watch in the way of a new one (APP-50). Signed in with "Digger" booked for tomorrow at 11:30 AM (2h 09m, so
// it ends at 1:39 PM), on a phone at 384 x 832 with 125% text and on a laptop: booking another film for 1:00 PM names
// Digger and when it ends, and the Book key waits; "Move to" takes the next free start an hour after it ends (2:45 PM)
// and the warning leaves; "Keep" books both. A film at 6:00 PM, clear of Digger, is never warned, and changing Digger
// itself is not a clash with itself. With a second Watch at 3:00 PM the free start skips past that one too.
// Starts the backend itself.
//   node tools/qa/watch-clash.test.js
const {chromium}=require('playwright'),{spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
const PORT=8794,A='http://127.0.0.1:'+PORT,TZ='America/New_York';let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const SEEN=JSON.stringify({wireup:1,rack:1,critaique:1,splice:1,world:1,wire:1,reelview:1,wind:1});
(async()=>{const data=fs.mkdtempSync(path.join(os.tmpdir(),'sc-'));
 const be=spawn('python3',['-m','uvicorn','app:app','--port',String(PORT)],{cwd:path.join(__dirname,'../../backend'),env:Object.assign({},process.env,{SCENAPSE_DATA:data,SCENAPSE_LANDING:path.join(__dirname,'../../web')}),stdio:'ignore'});
 try{
  for(let i=0;i<60;i++){try{await fetch(A+'/api/version');break}catch(e){await new Promise(r=>setTimeout(r,500))}}
  const J=async(p,body,tok)=>(await fetch(A+p,{method:'POST',headers:Object.assign({'Content-Type':'application/json'},tok?{Authorization:'Bearer '+tok}:{}),body:JSON.stringify(body)})).json();
  const b=await chromium.launch();let n=0;
  for(const [w,h,phone] of [[384,832,1],[1280,800,0]]){
   const tok=(await J('/api/signup',{name:'S',watcher_name:'wc'+(++n)+'.s',email:'wc'+n+'@x.io',password:'longenough'})).token,tag=phone?'phone: ':'laptop: ';
   const c=await b.newContext(Object.assign({viewport:{width:w,height:h},timezoneId:TZ},phone?{hasTouch:true,isMobile:true,deviceScaleFactor:2}:{}));
   await c.addInitScript(([t,seen,ph])=>{sessionStorage.setItem('scenapse-web-token',t);localStorage.setItem('scenapse-seen',seen);localStorage.setItem('scenapse-split','1');
    document.addEventListener('DOMContentLoaded',()=>{const st=document.createElement('style');st.textContent='.cns-ov{display:none!important}'+(ph?'html{text-size-adjust:125%;-webkit-text-size-adjust:125%}':'');document.head.appendChild(st)})},[tok,SEEN,phone]);
   const p=await c.newPage();p.on('pageerror',e=>{console.log('ERR',e.message);fail++});await p.goto(A+'/room.html');await p.waitForTimeout(3500);
   // tomorrow, in the browser's own time zone
   const day=await p.evaluate(()=>{const d=new Date();d.setDate(d.getDate()+1);d.setHours(0,0,0,0);return d.getTime()}),at=(hh,mm)=>p.evaluate(([d,m])=>{const x=new Date(d);x.setHours(0,m,0,0);return x.getTime()},[day,hh*60+mm]);
   const book=async(title,hh,mm,run)=>J('/api/plans',{mode:'single',place_kind:'streaming',place:'',at_ms:await at(hh,mm),tz:TZ,title,year:2026,runtime_s:run,remind_off:true,invite:[]},tok);
   const dig=await book('Digger',11,30,7740);if(!dig.plan){console.log('could not book: '+JSON.stringify(dig).slice(0,200));fail++}
   await p.evaluate(()=>window.ScenapsePlan.refresh());await p.waitForTimeout(500);
   const tap=async s=>{await p.locator(s).first().click();await p.waitForTimeout(550)};
   // open the window for a film and walk it to BOOK at tomorrow, hh:mm
   const to=async(title,run,min)=>{await p.evaluate(([t,r])=>window.ScenapsePlan.open({title:t,year:2025,runtime_s:r}),[title,run]);await p.waitForTimeout(600);
    await tap('[data-how="streaming"]');await tap('.sw-pane .sw-pl');await tap('[data-now="0"]');if(!await p.locator('[data-day="'+day+'"]').count())await tap('[data-mo="1"]'); /* tomorrow can be in the next month */ await tap('[data-day="'+day+'"]');
    if(await p.locator('[data-min="'+min+'"]').count())await tap('[data-min="'+min+'"]');
    else{await tap('[data-other]');for(let i=0;i<60;i++){const m=await p.evaluate(()=>{const v=document.querySelectorAll('.sw-spin .sw-sp1 b'),pm=document.querySelector('.sw-ap [aria-pressed="true"]').textContent==='PM';return (+v[0].textContent%12+(pm?12:0))*60+ +v[1].textContent});
      if(m===min)break;const d=min-m;await p.locator('[data-adj="'+(Math.abs(d)>=60?(d>0?60:-60):(d>0?5:-5))+'"]').click();await p.waitForTimeout(60)}}
    await tap('.sw-book');await tap('[data-mode="single"]');await p.waitForTimeout(500)};
   const see=()=>p.evaluate(()=>{const c=document.querySelector('.sw-win .sw-clash'),k=document.querySelector('.sw-win .sw-book'),r=e=>e.getBoundingClientRect(),pane=document.querySelector('.sw-pane');
    return {box:c?c.innerText.replace(/\s+/g,' ').trim():'',off:k.disabled,sum:document.querySelector('.sw-sum').textContent,when:(document.querySelector('.sw-recap [data-go="when"] b')||{}).textContent,
     wide:c?[...c.querySelectorAll('*')].some(e=>r(e).right>r(c).right+1||r(e).left<r(c).left-1)||r(c).right>r(pane).right+1:false}});
   const shut=async()=>{await p.evaluate(()=>{const k=document.querySelector('.sw-win .sw-close');if(k)k.click();document.querySelectorAll('.sw-tkw button').forEach(e=>{if(/^Done$/.test(e.textContent.trim()))e.click()})});await p.waitForTimeout(500)};

   await to('Sinners',8220,780);let s=await see();
   ok(/Clashes with/i.test(s.box)&&/Digger/.test(s.box)&&/11:30 AM to 1:39 PM/.test(s.box),tag+'1:00 PM names Digger and when it ends'+(/1:39 PM/.test(s.box)?'':'\n   '+(s.box||'no warning')));
   ok(/Move to 2:45 PM/.test(s.box)&&/Keep 1:00 PM/.test(s.box),tag+'it offers 2:45 PM, an hour after Digger ends, or keeping 1:00 PM');
   ok(s.off&&/Digger/.test(s.sum),tag+'the Book key waits for the pick');
   ok(!s.wide,tag+'the warning sits inside its pane');
   if(process.argv.includes('--shots'))await p.screenshot({path:path.join(os.tmpdir(),'clash-'+(phone?'phone':'laptop')+'.png')});
   await tap('[data-clash="move"]');s=await see();
   ok(!s.box&&!s.off&&/2:45 PM/.test(s.when||''),tag+'"Move to" sets 2:45 PM and the warning leaves'+(s.box?'\n   '+s.box:''));
   await shut();

   await to('Sinners',8220,780);await tap('[data-clash="keep"]');s=await see();
   ok(!!s.box&&!s.off,tag+'"Keep" frees the Book key and the warning stays in sight');
   await tap('.sw-win .sw-book');await p.waitForTimeout(3500);
   const mine=(await (await fetch(A+'/api/plans',{headers:{Authorization:'Bearer '+tok}})).json()).plans.map(x=>x.title).sort().join(', ');
   ok(mine==='Digger, Sinners',tag+'both Watches are booked ('+mine+')');await shut();

   await to('Weapons',7680,1080);s=await see();
   ok(!s.box&&!s.off,tag+'6:00 PM, clear of both, is not warned'+(s.box?'\n   '+s.box:''));await shut();

   // an earlier start that runs into Digger; Sinners (1:00 to 3:17 PM) is in the way of 2:45 PM, so the free start is past it
   await to('Weapons',7680,600);s=await see();
   ok(/Digger/.test(s.box)&&/Move to 4:30 PM/.test(s.box),tag+'10:00 AM runs into Digger, and the free start skips Sinners too (4:30 PM)'+(/4:30 PM/.test(s.box)?'':'\n   '+(s.box||'no warning')));await shut();

   await p.evaluate(i=>window.ScenapsePlan.ticket(i),dig.plan.id);await p.waitForTimeout(1200);
   await p.evaluate(()=>{const k=[...document.querySelectorAll('.sw-tkw button')].find(e=>/^Change it$/.test(e.textContent.trim()));if(k)k.click()});await p.waitForTimeout(1200);s=await see();
   ok(/Sinners/.test(s.box)&&!/Clashes with Digger/.test(s.box.replace(/\s+/g,' ')),tag+'changing Digger warns about Sinners, never about itself'+('\n   '+s.box).repeat(/Sinners/.test(s.box)?0:1));await shut();
   await c.close()}
  await b.close();
 }finally{be.kill()}
 console.log(fail?fail+' FAILED':'ALL PASS');process.exit(fail?1:0)})();
