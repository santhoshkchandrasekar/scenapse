// The booking window on a phone: the tape that joins the steps never runs through a step's words, and the film's name
// at the top is whole. Signed in at 384 x 832 with 125% text and at two more phone sizes, in both lights, for a short
// name with tails ("Digger") and a long one: every drawn piece of the tape sits clear of HOW, WHERE, WHEN, WHO and
// their values, each pair of steps is still joined, no tail of g, j, p, q, y falls outside the name's box, and BOOK's heading ("Change the Watch") is on one line.
// Starts the backend itself.
//   node tools/qa/booking-rail.test.js
const {chromium}=require('playwright'),{spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
const PORT=8793,A='http://127.0.0.1:'+PORT;let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const SEEN=JSON.stringify({wireup:1,rack:1,critaique:1,splice:1,world:1,wire:1,reelview:1,wind:1});
(async()=>{const data=fs.mkdtempSync(path.join(os.tmpdir(),'sc-'));
 const be=spawn('python3',['-m','uvicorn','app:app','--port',String(PORT)],{cwd:path.join(__dirname,'../../backend'),env:Object.assign({},process.env,{SCENAPSE_DATA:data,SCENAPSE_LANDING:path.join(__dirname,'../../web')}),stdio:'ignore'});
 try{
  for(let i=0;i<60;i++){try{await fetch(A+'/api/version');break}catch(e){await new Promise(r=>setTimeout(r,500))}}
  const J=async(p,body,tok)=>(await fetch(A+p,{method:'POST',headers:Object.assign({'Content-Type':'application/json'},tok?{Authorization:'Bearer '+tok}:{}),body:JSON.stringify(body)})).json();
  const tok=(await J('/api/signup',{name:'S',watcher_name:'br.s',email:'br@x.io',password:'longenough'})).token;
  const ids=[];for(const [title,h] of [['Digger',20],['Paying gypsy guys jogging quietly beyond every grey quay again',70]]){
   const d=await J('/api/plans',{mode:'single',place_kind:'streaming',place:'',at_ms:Date.now()+h*3600e3,tz:'America/New_York',title,year:2026,runtime_s:7740,remind_off:true,invite:[]},tok);
   if(!d.plan){console.log('could not book: '+JSON.stringify(d).slice(0,200));fail++}else ids.push([title,d.plan.id])}
  const b=await chromium.launch();
  for(const [w,h,zoom] of [[384,832,125],[360,740,100],[430,932,100]])for(const lights of [0,1]){
   const c=await b.newContext({viewport:{width:w,height:h},hasTouch:true,isMobile:true,deviceScaleFactor:2});
   await c.addInitScript(([t,l,seen,z])=>{sessionStorage.setItem('scenapse-web-token',t);localStorage.setItem('scenapse-seen',seen);localStorage.setItem('scenapse-split','1');if(l)localStorage.setItem('scenapse-lights','1');
    document.addEventListener('DOMContentLoaded',()=>{const st=document.createElement('style');st.textContent='.cns-ov{display:none!important}html{text-size-adjust:'+z+'%;-webkit-text-size-adjust:'+z+'%}';document.head.appendChild(st)})},[tok,lights,SEEN,zoom]);
   const p=await c.newPage();p.on('pageerror',e=>{console.log('ERR',e.message);fail++});await p.goto(A+'/room.html');await p.waitForTimeout(4000);
   for(const [title,id] of ids){const tag=w+' x '+h+(zoom>100?', '+zoom+'% text':'')+(lights?', lights on, ':', lights off, ')+(title.length>10?'a long name: ':'"'+title+'": ');
    await p.evaluate(i=>window.ScenapsePlan.ticket(i),id);await p.waitForTimeout(1200);
    await p.evaluate(()=>{const k=[...document.querySelectorAll('.sw-tkw button')].find(e=>/^Change it$/.test(e.textContent.trim()));if(k)k.click()});await p.waitForTimeout(1200);
    const m=await p.evaluate(async()=>{const o={rail:[],name:[]},win=document.querySelector('.sw-win');if(!win)return {rail:['no booking window'],name:[]};await document.fonts.ready;
     const tape=win.querySelector('.sw-tape i'),tr=tape.getBoundingClientRect(),cs=getComputedStyle(tape),img=cs.backgroundImage;
     // the drawn pieces of the tape, top to bottom, in page pixels
     let runs=[];if(img&&img!=='none'){const stops=[...img.matchAll(/(rgba?\([^)]*\)|transparent)\s+(-?[\d.]+)px/g)].map(x=>[!/transparent|,\s*0\)$/.test(x[1]),parseFloat(x[2])]);
       for(let i=0;i+1<stops.length;i++)if(stops[i][0]&&stops[i+1][0]&&stops[i+1][1]>stops[i][1])runs.push([tr.top+stops[i][1],Math.min(tr.bottom,tr.top+stops[i+1][1])])}
     else if(!/, 0\)$|transparent/.test(cs.backgroundColor))runs.push([tr.top,tr.bottom]);
     runs=runs.filter(r=>r[1]>r[0]);
     const steps=[...win.querySelectorAll('.sw-st')];
     steps.forEach(st=>{const solid=!/, 0\)$|transparent/.test(getComputedStyle(st).backgroundColor);
      st.querySelectorAll('.sw-lab b,.sw-lab span').forEach(e=>{const r=document.createRange();r.selectNodeContents(e);[...r.getClientRects()].forEach(q=>{if(q.width<1||q.left>tr.right||q.right<tr.left)return;
       if(!solid&&runs.some(u=>u[0]<q.bottom-.5&&u[1]>q.top+.5))o.rail.push('the tape runs through "'+e.textContent+'"')})})});
     // every pair of done steps is still joined: a piece of tape between a step's words and the next disc
     const nodes=[...win.querySelectorAll('.sw-node')];
     for(let i=0;i<4;i++){const lab=steps[i].querySelector('.sw-lab').getBoundingClientRect(),nx=nodes[i+1].getBoundingClientRect();
      const got=runs.reduce((s,u)=>s+Math.max(0,Math.min(u[1],nx.top+1)-Math.max(u[0],lab.bottom)),0);if(got<8)o.rail.push('steps '+(i+1)+' and '+(i+2)+' are not joined ('+got.toFixed(0)+' px of tape)')}
     if(Math.abs((tr.left+tr.right)/2-(nodes[0].getBoundingClientRect().left+nodes[0].getBoundingClientRect().right)/2)>1.5)o.rail.push('the tape is off the discs\' centre');
     const hh=win.querySelector('.sw-hd h2'),hs=getComputedStyle(hh),fsz=parseFloat(hs.fontSize),lh=parseFloat(hs.lineHeight),box=hh.getBoundingClientRect(),r=document.createRange();r.selectNodeContents(hh);
     const tops=[...new Set([...r.getClientRects()].filter(q=>q.width>1).map(q=>Math.round(q.top)))],shown=Math.min(tops.length,parseInt(hs.webkitLineClamp)||tops.length);
     const x=document.createElement('canvas').getContext('2d');x.font=hs.fontWeight+' '+fsz+'px '+hs.fontFamily.split(',')[0];const mt=x.measureText('gjpqy');
     const content=mt.fontBoundingBoxAscent+mt.fontBoundingBoxDescent,ink=box.top+(shown-1)*lh+(lh-content)/2+mt.fontBoundingBoxAscent+mt.actualBoundingBoxDescent;
     if(ink>box.bottom+.5)o.name.push('the tails are cut by '+(ink-box.bottom).toFixed(1)+' px');
     // a name cut to its lines keeps the next line out of sight: the room made for the tails must stop above that line's ink
     if(tops.length>shown){const up=x.measureText(hh.textContent).actualBoundingBoxAscent,next=box.top+shown*lh+(lh-content)/2+mt.fontBoundingBoxAscent-up;if(next<box.bottom-.5)o.name.push('the hidden line shows by '+(box.bottom-next).toFixed(1)+' px')}
     const nx=hh.nextElementSibling;if(nx&&nx.getBoundingClientRect().top<ink+1)o.name.push('the line below touches the name');
     if(box.right>win.querySelector('.sw-close').getBoundingClientRect().left+1)o.name.push('the name runs under the close key');
     const h3=win.querySelector('.sw-h3'),hr=document.createRange();hr.selectNodeContents(h3);const hl=[...new Set([...hr.getClientRects()].filter(q=>q.width>1).map(q=>Math.round(q.top)))];
     o.head=hl.length>1?'"'+h3.textContent+'" takes '+hl.length+' lines':h3.scrollWidth>h3.clientWidth+1?'"'+h3.textContent+'" is wider than its pane':'';
     return o});
    ok(!m.head,tag+'the step\'s heading is on one line'+(m.head?'\n   '+m.head:''));
    ok(!m.rail.length,tag+'the tape is clear of the steps\' words'+(m.rail.length?'\n   '+[...new Set(m.rail)].join('\n   '):''));
    ok(!m.name.length,tag+'the film name is whole at the top'+(m.name.length?'\n   '+m.name.join('\n   '):''));
    if(process.argv.includes('--shots'))await p.screenshot({path:path.join(os.tmpdir(),'rail-'+w+(title.length>10?'-long':'-short')+(lights?'-on':'')+'.png')});
    await p.evaluate(()=>{const k=document.querySelector('.sw-win .sw-close');if(k)k.click()});await p.waitForTimeout(500)}
   await c.close()}
  await b.close();
 }finally{be.kill()}
 console.log(fail?fail+' FAILED':'ALL PASS');process.exit(fail?1:0)})();
