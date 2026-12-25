// The ticket's film name is never cut (APP-22). Signed in on a phone at 384 x 832 with 125% text, in both lights,
// for a short name with tails ("Digger") and a name too long for two lines: no letter's ink falls outside the name's
// box (the tails of g, j, p, q, y were cut), a long name holds in two lines and is cut at a word with dots (APP-52),
// and the name sits clear of the row below. Starts the backend itself.
//   node tools/qa/ticket-title.test.js
const {chromium}=require('playwright'),{spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
const PORT=8797,A='http://127.0.0.1:'+PORT;let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const SEEN=JSON.stringify({wireup:1,rack:1,critaique:1,splice:1,world:1,wire:1,reelview:1,wind:1});
(async()=>{const data=fs.mkdtempSync(path.join(os.tmpdir(),'sc-'));
 const be=spawn('python3',['-m','uvicorn','app:app','--port',String(PORT)],{cwd:path.join(__dirname,'../../backend'),env:Object.assign({},process.env,{SCENAPSE_DATA:data,SCENAPSE_LANDING:path.join(__dirname,'../../web')}),stdio:'ignore'});
 try{
  for(let i=0;i<60;i++){try{await fetch(A+'/api/version');break}catch(e){await new Promise(r=>setTimeout(r,500))}}
  const J=async(p,body,tok)=>(await fetch(A+p,{method:'POST',headers:Object.assign({'Content-Type':'application/json'},tok?{Authorization:'Bearer '+tok}:{}),body:JSON.stringify(body)})).json();
  const tok=(await J('/api/signup',{name:'S',watcher_name:'tt.s',email:'tt@x.io',password:'longenough'})).token;
  const ids=[];for(const [title,h] of [['Digger',20],['Paying gypsy guys jogging quietly beyond every grey quay again',44]]){
   const d=await J('/api/plans',{mode:'single',place_kind:'streaming',place:'',at_ms:Date.now()+h*3600e3,tz:'America/New_York',title,year:2026,remind_off:true,invite:[]},tok);
   if(!d.plan){console.log('could not book: '+JSON.stringify(d).slice(0,200));fail++}else ids.push([title,d.plan.id])}
  const b=await chromium.launch();
  for(const lights of [0,1]){
   const c=await b.newContext({viewport:{width:384,height:832},hasTouch:true,isMobile:true,deviceScaleFactor:2});
   await c.addInitScript(([t,l,seen])=>{sessionStorage.setItem('scenapse-web-token',t);localStorage.setItem('scenapse-seen',seen);localStorage.setItem('scenapse-split','1');if(l)localStorage.setItem('scenapse-lights','1');
    document.addEventListener('DOMContentLoaded',()=>{const st=document.createElement('style');st.textContent='.cns-ov{display:none!important}html{text-size-adjust:125%;-webkit-text-size-adjust:125%}';document.head.appendChild(st)})},[tok,lights,SEEN]);
   const p=await c.newPage();p.on('pageerror',e=>{console.log('ERR',e.message);fail++});await p.goto(A+'/room.html');await p.waitForTimeout(4000);
   for(const [title,id] of ids){const tag=(lights?'lights on, ':'lights off, ')+(title.length>10?'a long name: ':'"'+title+'": ');
    await p.evaluate(i=>window.ScenapsePlan.ticket(i),id);await p.waitForTimeout(1500);
    const m=await p.evaluate(async()=>{const o=[],h=document.querySelector('.sw-tkw .sw-tk h2');if(!h)return ['no ticket'];await document.fonts.ready;
     const cs=getComputedStyle(h),fs=parseFloat(cs.fontSize),lh=parseFloat(cs.lineHeight),box=h.getBoundingClientRect(),r=document.createRange();r.selectNodeContents(h);
     const lines=[...r.getClientRects()].filter(q=>q.width>1),tops=[...new Set(lines.map(q=>Math.round(q.top)))];
     if(tops.length>2)o.push(tops.length+' lines: a name takes two at most');
     // where the ink of the tails ends: measured from the font, below the last line's baseline
     const x=document.createElement('canvas').getContext('2d');x.font=cs.fontWeight+' '+fs+'px '+cs.fontFamily.split(',')[0];const mt=x.measureText('gjpqy');
     const content=mt.fontBoundingBoxAscent+mt.fontBoundingBoxDescent,lastTop=box.top+(tops.length-1)*lh,base=lastTop+(lh-content)/2+mt.fontBoundingBoxAscent,ink=base+mt.actualBoundingBoxDescent;
     const pad=parseFloat(cs.paddingBottom)||0,clip=box.bottom;   /* overflow:hidden cuts at the padding edge, which is the box's bottom */
     if(ink>clip+.5)o.push('the tails are cut by '+(ink-clip).toFixed(1)+' px');
     const t=h.textContent,full=h.closest('.sw-tkw').getAttribute('aria-label').replace(/^[^:]*: /,'');if(full.length<=10&&t!==full)o.push('a short name is shortened: '+t);if(t!==full&&!/\S\u2026$/.test(t))o.push('a cut name does not end on a word with dots: '+t);
     if(Math.max(...lines.map(q=>q.right))>box.right+1||h.scrollWidth>h.clientWidth+1)o.push('the name is wider than its box');
     if(getComputedStyle(h).overflow!=='visible')o.push('the name can be clipped');
     const nx=h.nextElementSibling;if(nx&&nx.getBoundingClientRect().top<ink+2)o.push('the row below touches the name');
     const tk=document.querySelector('.sw-tkw .sw-tk').getBoundingClientRect();if(tk.right>innerWidth+1||tk.left<-1)o.push('the ticket runs off the screen');
     return o});
    ok(!m.length,tag+'the film name holds in two lines, cut at a word when too long, its tails whole'+(m.length?'\n   '+m.join('\n   '):''));
    if(process.argv.includes('--shots'))await p.screenshot({path:path.join(os.tmpdir(),'ticket-'+(title.length>10?'long':'short')+(lights?'-on':'')+'.png')});
    await p.evaluate(()=>{const k=[...document.querySelectorAll('.sw-tkw button')].find(e=>/^Done$/.test(e.textContent.trim()));if(k)k.click()});await p.waitForTimeout(600)}
   await c.close()}
  await b.close();
 }finally{be.kill()}
 console.log(fail?fail+' FAILED':'ALL PASS');process.exit(fail?1:0)})();
