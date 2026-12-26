// The Rack's cassettes (APP-45). On four phone sizes (one at 125% text) in both lights: every cassette shows its poster,
// its title whole and its Reel in the window, and the page is no wider than the screen; a drag to the left lets the tail
// give way to the keys with the title still whole and every key's word whole; a sample cassette has no Delete; the tab
// does not change; a tap elsewhere closes the keys; a hold opens them and its lift opens nothing; one tap opens the
// cassette. On a laptop: pointing at a cassette puts it on the deck and it stays there, one click opens it.
//   node tools/qa/rack-cassette.test.js [web folder]
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(process.argv[2]||path.join(__dirname,'../../web'));
const T={html:'text/html',js:'text/javascript',css:'text/css',jpg:'image/jpeg',png:'image/png',svg:'image/svg+xml',woff2:'font/woff2',json:'application/json',webp:'image/webp',ico:'image/x-icon'};
const SEEN=JSON.stringify({wireup:1,rack:1,critaique:1,splice:1,world:1,wire:1,reelview:1,wind:1});
let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
(async()=>{const srv=http.createServer((q,r)=>{const f=path.join(ROOT,decodeURIComponent(q.url.split('?')[0]));
  if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);r.end();return}
  r.writeHead(200,{'content-type':T[f.split('.').pop()]||'application/octet-stream'});fs.createReadStream(f).pipe(r)}).listen(0);
 const B='http://localhost:'+srv.address().port+'/',b=await chromium.launch();
 for(const [w,h,big] of [[320,568,0],[360,780,0],[384,832,1],[412,915,0]])for(const lights of [0,1]){
  const tag=w+'x'+h+(big?' 125%':'')+(lights?' on':'')+': ';
  const c=await b.newContext({viewport:{width:w,height:h},hasTouch:true,isMobile:true});
  await c.addInitScript(([l,seen])=>{try{localStorage.setItem('scenapse-seen',seen);localStorage.setItem('scenapse-rk-hint','1');if(l)localStorage.setItem('scenapse-lights','1')}catch(e){}},[lights,SEEN]);
  const p=await c.newPage();p.on('pageerror',e=>{if(!/ViewTransition/.test(e.message)){console.log('ERR',e.message);fail++}});
  await p.goto(B+'room.html?peek=1');if(big)await p.addStyleTag({content:'html{text-size-adjust:125%;-webkit-text-size-adjust:125%}'});
  await p.waitForTimeout(3200);
  await p.evaluate(()=>{document.querySelectorAll('.sc-hint').forEach(e=>e.remove());const r=document.getElementById('rack');scrollTo(0,r.getBoundingClientRect().top+scrollY-120)});await p.waitForTimeout(700);
  const rest=await p.evaluate(()=>{const o=[],rows=[...document.querySelectorAll('#rack .spine')];if(rows.length<5)o.push('only '+rows.length+' cassettes');
   rows.forEach(r=>{const t=r.querySelector('strong'),n=t.textContent,po=r.querySelector('.rk-po'),wn=r.querySelector('.rk-win'),b=r.getBoundingClientRect();
    if(t.scrollHeight>t.clientHeight+1||t.scrollWidth>t.clientWidth+1)o.push(n+': title cut');
    if(!po||po.getBoundingClientRect().width<40||!/url\(/.test(getComputedStyle(po).backgroundImage))o.push(n+': no poster');
    if(innerWidth>350&&b.top<innerHeight&&(!wn||!wn.querySelector('svg')||wn.getBoundingClientRect().width<90))o.push(n+': no Reel in its window');
    if(b.right>innerWidth||b.left<0)o.push(n+': runs off the screen');
    const l2=r.querySelector('.rk-l2 small');if(!l2||!l2.textContent.trim()||l2.getBoundingClientRect().width<20||parseFloat(getComputedStyle(l2).fontSize)<8)o.push(n+': no words on its second line');
    if(!r.hasAttribute('data-noswipe'))o.push(n+': a drag on it would change the tab')});
   if(document.documentElement.scrollWidth>innerWidth+1)o.push('the page is wider than the screen');
   if(document.querySelector('#rack>.rdeck')&&getComputedStyle(document.querySelector('#rack>.rdeck')).display!=='none')o.push('the preview is under a cassette');return o});
  ok(!rest.length,tag+'cassettes at rest'+(rest.length?'\n   '+rest.join('\n   '):''));
  // drag the first cassette (a Splice Watch) to the left
  const cdp=await c.newCDPSession(p),box=await p.locator('#rack .spine').first().boundingBox(),y=box.y+box.height/2;
  const touch=(type,x,yy)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y:yy}]});
  await touch('touchStart',w-60,y);for(let x=w-70;x>=w-240;x-=15){await touch('touchMove',x,y);await p.waitForTimeout(16)}await touch('touchEnd');await p.waitForTimeout(600);
  const out=await p.evaluate(()=>{const o=[],r=document.querySelector('#rack .spine'),t=document.querySelector('.rk-tray'),st=r.querySelector('strong'),rb=r.getBoundingClientRect(),tb=t.getBoundingClientRect();
   if(!r.classList.contains('rk-out'))return ['the drag did not open the keys'];
   const ks=[...t.querySelectorAll('.rk-key')];if(ks.map(k=>k.dataset.a).join()!=='cq,sp')o.push('keys are '+ks.map(k=>k.dataset.a).join()+' (a sample Splice cassette has CritAIque and Splice, never Delete)');
   ks.forEach(k=>{const s=k.querySelector('span'),kb=k.getBoundingClientRect();if(s.scrollWidth>k.clientWidth+1)o.push(k.dataset.a+': word cut');if(kb.width<44||kb.height<44)o.push(k.dataset.a+': smaller than 44');if(kb.right>innerWidth+.5)o.push(k.dataset.a+': off the screen')});
   if(tb.left<rb.right+3)o.push('the keys touch the cassette');if(Math.abs(tb.top-rb.top)>1||Math.abs(tb.height-rb.height)>1)o.push('the keys are not level with the cassette');
   if(st.scrollHeight>st.clientHeight+1||st.scrollWidth>st.clientWidth+1)o.push('title cut while pulled');if(st.getBoundingClientRect().width<40)o.push('title squeezed away');
   if(!/room\.html/.test(location.pathname))o.push('the drag changed the page');if(document.documentElement.scrollWidth>innerWidth+1)o.push('the page is wider than the screen');return o});
  ok(!out.length,tag+'a drag to the left shows the keys'+(out.length?'\n   '+out.join('\n   '):''));
  if(process.argv.includes('--shots'))await p.screenshot({path:path.join(require('os').tmpdir(),'rack-'+w+(big?'-125':'')+(lights?'-on':'')+'.png')});
  await p.locator('#rack .spine').nth(2).tap();await p.waitForTimeout(600);
  ok(await p.evaluate(()=>!document.querySelector('.rk-out')&&/room\.html/.test(location.pathname)&&document.querySelector('#rack .spine').getBoundingClientRect().width>innerWidth-40),tag+'a tap elsewhere closes the keys and opens nothing');
  // a hold on a Single Watch
  const b2=await p.locator('#rack .spine[data-kind="single"]').first().boundingBox();
  await touch('touchStart',b2.x+90,b2.y+b2.height/2);await p.waitForTimeout(700);await touch('touchEnd');await p.waitForTimeout(600);
  ok(await p.evaluate(()=>{const r=document.querySelector('#rack .spine.rk-out');return !!r&&r.dataset.kind==='single'&&[...document.querySelectorAll('.rk-tray .rk-key')].map(k=>k.dataset.a).join()==='cq'&&/room\.html/.test(location.pathname)}),tag+'a hold shows the keys, and its lift opens nothing');
  await p.locator('#rackh').tap({position:{x:4,y:4}});await p.waitForTimeout(400);if(await p.evaluate(()=>!!document.querySelector('.rk-out'))){ok(false,tag+'a tap outside the Rack closes the keys')}await p.waitForTimeout(500);
  await p.locator('#rack .spine').nth(1).tap();await p.waitForTimeout(1800);
  ok(/cassette\.html#rockon/.test(p.url()),tag+'one tap opens the cassette'+(/cassette/.test(p.url())?'':' (at '+p.url().split('/').pop()+')'));
  await c.close()}
 // the first look: the top cassette leans out once, and only once
 {const c=await b.newContext({viewport:{width:384,height:1400},hasTouch:true,isMobile:true});await c.addInitScript(s=>{try{localStorage.setItem('scenapse-seen',s)}catch(e){}},SEEN);
  const p=await c.newPage();await p.goto(B+'room.html?peek=1');let lean=0;for(let i=0;i<80&&lean<=20;i++){await p.waitForTimeout(60);lean=await p.evaluate(()=>{const r=document.querySelector('#rack .spine');return r?innerWidth-32-r.getBoundingClientRect().width:0})}
  ok(lean>20,'first look: the top cassette leans out');await p.waitForTimeout(1500);
  ok(await p.evaluate(()=>document.querySelector('#rack .spine').getBoundingClientRect().width>innerWidth-40&&localStorage.getItem('scenapse-rk-hint')==='1'),'first look: and goes back, once');await c.close()}
 // laptop
 {const c=await b.newContext({viewport:{width:1366,height:800}});await c.addInitScript(s=>{try{localStorage.setItem('scenapse-seen',s)}catch(e){}},SEEN);
  const p=await c.newPage();p.on('pageerror',e=>{if(!/ViewTransition/.test(e.message)){console.log('ERR',e.message);fail++}});await p.goto(B+'room.html?peek=1');await p.waitForTimeout(3000);
  await p.evaluate(()=>{document.querySelectorAll('.sc-hint').forEach(e=>e.remove());scrollTo(0,document.getElementById('rack').getBoundingClientRect().top+scrollY-140)});await p.waitForTimeout(400);
  await p.locator('#rack .spine').nth(2).hover();await p.waitForTimeout(500);await p.locator('#dkcr').hover();await p.waitForTimeout(500);
  ok(await p.evaluate(()=>document.getElementById('dkt').textContent==='Whiplash'&&/critique-whiplash/.test(document.getElementById('dkcr').href)&&!document.querySelector('.rk-tray.on')),'laptop: the cassette pointed at stays on the deck with its keys');
  const lap=await p.evaluate(()=>[...document.querySelectorAll('#rack .spine')].filter(r=>{const t=r.querySelector('strong');return t.scrollWidth>t.clientWidth+1||!r.querySelector('.rk-win svg')||r.querySelector('.rk-po').getBoundingClientRect().width<40}).map(r=>r.dataset.id));
  ok(!lap.length,'laptop: every cassette has its poster, whole title and Reel'+(lap.length?' ('+lap.join()+')':''));
  await p.locator('#rack .spine').nth(2).click({position:{x:220,y:30}});await p.waitForTimeout(1800);ok(/cassette\.html#whiplash/.test(p.url()),'laptop: one click opens the cassette');await c.close()}
 await b.close();srv.close();console.log(fail?'\n'+fail+' FAILED':'\nALL PASS');process.exit(fail?1:0)})();
