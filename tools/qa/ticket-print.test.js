// Booking a Watch prints the ticket (APP-22): the film's cassette sits still, feeds the ticket out from under its lower
// edge, then leaves. On two phones (one at 125% text), a short phone and a laptop, in both lights, for a short name, a
// name too long for two lines and a film with a poster: while printing, the cassette is whole on the screen and exactly
// as wide as the paper, the film's name is whole on its label and clear of the window, and the paper never runs off the
// bottom; afterwards nothing of the show is left and the ticket rests whole with its keys. Starts the backend itself.
//   node tools/qa/ticket-print.test.js [--shots]
const {chromium}=require('playwright'),{spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
const PORT=8796,A='http://127.0.0.1:'+PORT;let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const SEEN=JSON.stringify({wireup:1,rack:1,critaique:1,splice:1,world:1,wire:1,reelview:1,wind:1});
const SHOTS=process.argv.includes('--shots'),OUT=path.join(os.tmpdir(),'ticket-print');if(SHOTS)fs.mkdirSync(OUT,{recursive:true});
const ART='https://image.tmdb.org/t/p/w780/abcdEFGH1234.jpg';
(async()=>{const data=fs.mkdtempSync(path.join(os.tmpdir(),'sc-'));
 const be=spawn('python3',['-m','uvicorn','app:app','--port',String(PORT)],{cwd:path.join(__dirname,'../../backend'),env:Object.assign({},process.env,{SCENAPSE_DATA:data,SCENAPSE_LANDING:path.join(__dirname,'../../web')}),stdio:'ignore'});
 try{
  for(let i=0;i<60;i++){try{await fetch(A+'/api/version');break}catch(e){await new Promise(r=>setTimeout(r,500))}}
  const J=async(p,body,tok)=>(await fetch(A+p,{method:'POST',headers:Object.assign({'Content-Type':'application/json'},tok?{Authorization:'Bearer '+tok}:{}),body:JSON.stringify(body)})).json();
  const tok=(await J('/api/signup',{name:'S',watcher_name:'tp.s',email:'tp@x.io',password:'longenough'})).token;
  const ids=[];for(const [title,h,art] of [['Digger',20],['Dr. Strangelove or: How I Learned to Stop Worrying and Love the Bomb',44],['The Conjuring',68,1]]){
   const d=await J('/api/plans',Object.assign({mode:'single',place_kind:'streaming',place:'',at_ms:Date.now()+h*3600e3,tz:'America/New_York',title,year:2026,remind_off:true,invite:[]},art?{poster:ART,wide:ART}:{}),tok);
   if(!d.plan){console.log('could not book: '+JSON.stringify(d).slice(0,200));fail++}else ids.push([title,d.plan.id])}
  const b=await chromium.launch(),pic=fs.readFileSync(path.join(__dirname,'../../web/img/p-conjuring.jpg'));
  for(const [w,h,zoom,lights,name] of [[384,832,125,0,'phone 384 at 125% text'],[384,832,125,1,'phone 384 at 125% text, lights on'],[320,568,100,0,'short phone 320 x 568'],[412,915,100,0,'phone 412'],[1366,768,100,0,'laptop 1366 x 768']]){
   const ph=w<=760,c=await b.newContext(Object.assign({viewport:{width:w,height:h},deviceScaleFactor:SHOTS?2:1},ph?{hasTouch:true,isMobile:true}:{}));
   await c.route('https://image.tmdb.org/**',r=>r.fulfill({status:200,contentType:'image/jpeg',body:pic}));
   await c.addInitScript(([t,l,seen,z])=>{sessionStorage.setItem('scenapse-web-token',t);localStorage.setItem('scenapse-seen',seen);localStorage.setItem('scenapse-split','1');if(l)localStorage.setItem('scenapse-lights','1');
    document.addEventListener('DOMContentLoaded',()=>{const st=document.createElement('style');st.textContent='.cns-ov{display:none!important}html{text-size-adjust:'+z+'%;-webkit-text-size-adjust:'+z+'%}';document.head.appendChild(st)})},[tok,lights,SEEN,zoom]);
   const p=await c.newPage();p.on('pageerror',e=>{console.log('ERR',e.message);fail++});await p.goto(A+'/room.html');await p.waitForTimeout(4000);
   for(const [title,id] of ids){const tag=name+', '+(title.length>20?'the longest name':title)+': ',sn=name.replace(/[^a-z0-9]+/gi,'-')+'-'+title.slice(0,6).replace(/\W/g,'');
    await p.evaluate(i=>{window.__t0=performance.now();window.ScenapsePlan.ticket(i,null,{wind:true,fresh:true})},id);
    if(SHOTS){await p.waitForTimeout(700);await p.screenshot({path:path.join(OUT,sn+'-1.png')})}
    /* measured at the end of the feed, by the page's own clock */
    const m=await p.evaluate(async()=>{await new Promise(r=>setTimeout(r,Math.max(0,1700-(performance.now()-window.__t0))));const o=[],k=document.querySelector('.sw-kas'),t=document.querySelector('.sw-tkw .sw-tk');if(!k)return ['no cassette on the screen'];
     const kr=k.getBoundingClientRect(),tr=t.getBoundingClientRect(),W=innerWidth,H=innerHeight;
     if(kr.left<-1||kr.right>W+1||kr.top<-1||kr.bottom>H+1)o.push('the cassette runs off the screen');
     if(Math.abs(kr.width-tr.width)>1.5||Math.abs(kr.left-tr.left)>1.5)o.push('the cassette is '+kr.width.toFixed(0)+' wide and the paper '+tr.width.toFixed(0));
     if(tr.bottom>H+1)o.push('the paper runs '+(tr.bottom-H).toFixed(0)+' px off the bottom');
     if(tr.bottom<kr.bottom+40)o.push('no paper has come out');
     if(kr.width<150)o.push('the cassette is only '+kr.width.toFixed(0)+' px wide');
     const kt=k.querySelector('.sw-kt'),bx=k.querySelector('.sw-ktxt').getBoundingClientRect(),win=k.querySelector('.sw-kwin').getBoundingClientRect(),r=document.createRange();r.selectNodeContents(kt);
     const rs=[...r.getClientRects()].filter(q=>q.width>1),bot=Math.max(...rs.map(q=>q.bottom)),rt=Math.max(...rs.map(q=>q.right));
     if(bot>win.top+.5)o.push('the name runs into the window');if(rt>bx.right+1)o.push('the name runs off the label');
     if(/\u2026/.test(kt.textContent))o.push('the name is shortened on the cassette');
     if(parseFloat(getComputedStyle(kt).fontSize)<9)o.push('the name is under 9 px on the cassette');
     return o});
    ok(!m.length,tag+'while printing, the cassette and the paper are whole'+(m.length?'\n   '+m.join('\n   '):''));
    if(SHOTS)await p.screenshot({path:path.join(OUT,sn+'-2.png')});
    await p.waitForTimeout(1500);
    const e=await p.evaluate(()=>{const o=[],t=document.querySelector('.sw-tkw .sw-tk'),cs=getComputedStyle(t);
     if(document.querySelector('.sw-stage'))o.push('the stage is still there');if(document.querySelector('.sw-tkw.winding'))o.push('the window still says it is printing');
     if(cs.transform!=='none')o.push('the ticket is still moved: '+cs.transform);if(cs.clipPath!=='none')o.push('the ticket is still cut: '+cs.clipPath);
     const tr=t.getBoundingClientRect();if(tr.left<-1||tr.right>innerWidth+1)o.push('the ticket runs off the side');
     const d=[...document.querySelectorAll('.sw-tkw button')].find(x=>/^Done$/.test(x.textContent.trim()));
     if(!d)o.push('no Done key');else{const dr=d.getBoundingClientRect();if(getComputedStyle(d.parentNode).opacity!=='1')o.push('the keys are not shown');if(dr.top<tr.bottom-1)o.push('the keys sit on the ticket')}
     return o});
    ok(!e.length,tag+'afterwards the ticket rests with its keys'+(e.length?'\n   '+e.join('\n   '):''));
    if(SHOTS)await p.screenshot({path:path.join(OUT,sn+'-3.png')});
    await p.evaluate(()=>{const k=[...document.querySelectorAll('.sw-tkw button')].find(x=>/^Done$/.test(x.textContent.trim()));if(k)k.click()});await p.waitForTimeout(600)}
   await c.close()}
  await b.close();
 }finally{be.kill()}
 console.log(fail?fail+' FAILED':'ALL PASS');process.exit(fail?1:0)})();
