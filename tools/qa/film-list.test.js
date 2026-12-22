// The film list under "I want to watch" in the Room: a whole shape on every screen. It may never be cut straight across a
// row (the stage it hangs in used to cut it where the Rack begins), it ends on a whole row above the keyboard and the
// phone's tab bar, and it scrolls inside itself when there are more films than fit.
//   node tools/qa/film-list.test.js web            the site, phone and laptop sizes
//   node android/tools/copy-web.js web && node tools/qa/film-list.test.js android/www android
// Optional: --shots for a screenshot of every set-up (in the system temp folder, film-list-shots).
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(process.argv[2]||'web'),PLAT=process.argv[3]||'web',SHOTS=process.argv.includes('--shots');
const OUT=path.join(require('os').tmpdir(),'film-list-shots');if(SHOTS)fs.mkdirSync(OUT,{recursive:true});
const CAPB=[process.env.CAP_BRIDGE,path.join(__dirname,'../../android/node_modules/@capacitor/android/capacitor/src/main/assets/native-bridge.js')].find(f=>f&&fs.existsSync(f));
if(PLAT==='android'&&!CAPB){console.log("Capacitor's native-bridge.js was not found. Run npm install in android/ first, or set CAP_BRIDGE to that file.");process.exit(2)}
const fake=PLAT==='android'?fs.readFileSync(__dirname+'/app-fake-android.js','utf8').replace('/*BRIDGE*/',fs.readFileSync(CAPB,'utf8')):'';
const T={html:'text/html',js:'text/javascript',css:'text/css',jpg:'image/jpeg',png:'image/png',svg:'image/svg+xml',woff2:'font/woff2',json:'application/json',webp:'image/webp',ico:'image/x-icon',txt:'text/plain'};
const serve=()=>new Promise(res=>{const s=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p.endsWith('/'))p+='index.html';const f=path.join(ROOT,p);
  if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);r.end();return}
  r.writeHead(200,{'content-type':T[f.split('.').pop()]||'application/octet-stream','cache-control':'max-age=600'});fs.createReadStream(f).pipe(r)}).listen(0,()=>res(s))});
const hash=s=>{let h=7;for(let i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))>>>0;return h};
const NAMES=['Parasite|2019','Parasite|1982','Making Parasite|2020','Parasite Choon|2021','Parasite Eve|1997','Parasite in Love|2021','The Parasite Doctor Suzune: Genesis|2011','Parasite Dolls|2003'];
const films=n=>NAMES.slice(0,n).map((x,i)=>({ref:'t'+i,title:x.split('|')[0],year:+x.split('|')[1],poster:'',places:i<2?[{name:'K',logo:''},{name:'P',logo:''},{name:'A',logo:''}]:[],more:i<2?4:0}));
// width, height, lights, films, keyboard
const PHONES=[[320,568,0,8,0],[360,640,0,8,0],[360,780,0,8,0],[360,780,0,8,1],[360,780,1,4,0],[390,844,0,8,0],[390,844,1,8,1],[412,915,0,8,0],[412,915,0,2,0],[480,1040,0,8,0]];
const DESK=[[1440,900,0,8,0],[1440,900,1,8,0],[1280,640,0,8,0],[1024,700,0,8,0],[1920,1080,0,3,0]];
const SETS=PLAT==='web'?PHONES.concat(DESK):PHONES;
(async()=>{const srv=await serve(),B='http://localhost:'+srv.address().port,SRV=PLAT==='web'?B:'https://scenapse.test';const b=await chromium.launch();let clean=0;
 for(const [w,h,lights,n,kb] of SETS){const id=`${w}x${h}${lights?'-on':''}${kb?'-kb':''}-${n}`,fails=[],mob=w<700;
  const c=await b.newContext({viewport:{width:w,height:h},hasTouch:mob,isMobile:mob,deviceScaleFactor:1});
  if(fake)await c.addInitScript(fake);
  const rec=(k,t,min)=>({id:'lw'+k,t,y:2014,c1:'#5A0F1A',ac:'#FFB08E',p:'',min,date:'Sat 19 Dec',place:'',with:[],me:'S',kind:'watch',said:[],seen:[[0,1]],live:{watch:k},body:{mv:Array(min+1).fill(.2),pu:Array(min+1).fill(-1)}});
  const cache={sig:'x',at:Date.now(),vid:1,tk:hash('web1').toString(36),pk:PLAT==='web'?undefined:hash('phone').toString(36),list:[rec(1,'Whiplash',106),rec(2,'Past Lives',105)],me:{name:'S',viewer_name:'s'}};
  await c.addInitScript(([srv,cache,app,l])=>{try{localStorage.setItem('scenapse-seen',JSON.stringify({wireup:1,rack:1,critaique:1,splice:1,world:1,wire:1,reelview:1,wind:1}));if(l)localStorage.setItem('scenapse-lights','1');
    if(app)localStorage.setItem('scenapse-app',JSON.stringify({server:srv,token:'phone'}));else sessionStorage.setItem('scenapse-web-token','web1');
    localStorage.setItem('scenapse-live:'+srv,JSON.stringify(cache))}catch(e){}},[SRV,cache,PLAT!=='web',lights]);
  const answer=(r,u)=>{const j=(o,s)=>r.fulfill({status:s||200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(o)});
   if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'}});
   if(u.pathname==='/api/app/web-token')return j({token:'web1',idle_ms:3600000});
   if(u.pathname==='/api/film-search')return j({films:films(n)});
   return j({detail:'no'},404)};
  await c.route(SRV+'/api/**',r=>answer(r,new URL(r.request().url())));
  // in the Android app a GET to the server leaves through the phone's own address
  await c.route('**/_capacitor_http_interceptor_**',r=>answer(r,new URL(new URL(r.request().url()).searchParams.get('u'))));
  const p=await c.newPage();const errs=[];p.on('pageerror',e=>{if(!/Transition was aborted|ViewTransition/.test(e.message))errs.push(e.message.slice(0,120))});
  if(mob){const s=await c.newCDPSession(p);await s.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:36,bottom:24,left:0,right:0}})}
  try{
   await p.goto(B+'/room.html');await p.waitForSelector('.sw-line input',{timeout:15000});await p.waitForTimeout(1500);
   await p.evaluate(()=>document.querySelectorAll('.sc-hint').forEach(e=>e.remove()));
   const inp=p.locator('.sw-line input');if(mob)await inp.tap();else await inp.click();await inp.pressSequentially('Parasite',{delay:15});
   await p.waitForFunction(()=>{const x=document.getElementById('sw-sugg');return x&&!x.hidden&&x.querySelector('.sw-opt')},null,{timeout:8000});
   if(kb){await p.setViewportSize({width:w,height:h-Math.round(Math.min(300,h*.45))});await p.waitForTimeout(700)}
   await p.waitForTimeout(400);
   const measure=()=>p.evaluate(()=>{const o=[],box=document.getElementById('sw-sugg'),R=e=>e.getBoundingClientRect(),b=R(box),cs=getComputedStyle(box),rows=[...box.querySelectorAll('.sw-opt')];
    const vv=window.visualViewport,vh=vv?vv.height+vv.offsetTop:innerHeight,px=x=>Math.round(x*10)/10;
    if(b.left<-0.5||b.right>innerWidth+0.5)o.push('the list runs off the side: '+px(b.left)+' to '+px(b.right)+' of '+innerWidth);
    if(b.bottom>vh+0.5)o.push('the list runs '+px(b.bottom-vh)+' px past the bottom of the screen');
    if(b.top<0)o.push('the top of the list is off the screen');
    ['borderTopLeftRadius','borderTopRightRadius','borderBottomLeftRadius','borderBottomRightRadius'].forEach(k=>{if(parseFloat(cs[k])<12)o.push(k+' is '+cs[k]+', not round')});
    // the shape itself must show whole: its four edges and its two lower corners are the list, not something laid over it or a cut
    const own=(x,y)=>{const t=document.elementFromPoint(x,y);return !!t&&(t===box||box.contains(t))};
    [[b.left+b.width/2,b.top+3,'top edge'],[b.left+b.width/2,b.bottom-3,'bottom edge'],[b.left+3,b.top+b.height/2,'left edge'],[b.right-3,b.top+b.height/2,'right edge'],[b.left+24,b.bottom-3,'lower left'],[b.right-24,b.bottom-3,'lower right']]
     .forEach(q=>{if(q[1]>=0&&q[1]<=vh&&!own(q[0],q[1]))o.push('the '+q[2]+' of the list is cut or covered')});
    const tb=document.querySelector('.sc-tabs');if(tb){const t=R(tb),tc=getComputedStyle(tb);if(tc.position==='fixed'&&tc.visibility!=='hidden'&&t.height>0&&t.top<vh&&t.top>b.top&&b.bottom>t.top+0.5)o.push('the list runs '+px(b.bottom-t.top)+' px under the tab bar')}
    // rows: each one whole inside the list's window, or wholly outside it (scrolled away); never a part of one
    let whole=0,part=[];rows.forEach((r,i)=>{const q=R(r);if(q.bottom<=b.top+1||q.top>=b.bottom-1)return;if(q.top<b.top-1||q.bottom>b.bottom+1)part.push(i+1);else whole++});
    if(part.length)o.push('row '+part.join(', ')+' is cut by the edge of the list');
    if(whole<Math.min(2,rows.length))o.push('only '+whole+' whole row'+(whole===1?'':'s')+' of '+rows.length+' showing');
    if(whole<rows.length){if(!/auto|scroll/.test(cs.overflowY))o.push('rows are hidden and the list cannot scroll');if(box.scrollHeight<=box.clientHeight+1)o.push('rows are hidden but there is nothing to scroll')}
    else if(box.scrollHeight>box.clientHeight+1)o.push('every row shows yet the list scrolls by '+(box.scrollHeight-box.clientHeight)+' px');
    rows.forEach((r,i)=>{const q=R(r);if(q.top<b.top-1||q.bottom>b.bottom+1)return;const t=r.querySelector('.sw-ot b');if(t){const k=R(t);if(k.right>b.right+0.5||k.left<b.left-0.5)o.push('row '+(i+1)+': the name runs out of the list')}});
    if(document.documentElement.scrollWidth>innerWidth+1)o.push('the page became '+(document.documentElement.scrollWidth-innerWidth)+' px wider than the screen');
    return {o,whole,rows:rows.length}});
   let m=await measure();m.o.forEach(x=>fails.push(x));
   if(SHOTS)await p.screenshot({path:path.join(OUT,PLAT+'-'+id+'.png')});
   // more films than fit: the rest are reached by scrolling inside the list, and the last one shows whole
   if(m.whole<m.rows){await p.evaluate(()=>{const x=document.getElementById('sw-sugg');x.scrollTop=x.scrollHeight});await p.waitForTimeout(200);
    const last=await p.evaluate(()=>{const box=document.getElementById('sw-sugg'),b=box.getBoundingClientRect(),r=[...box.querySelectorAll('.sw-opt')].pop().getBoundingClientRect();return r.top>=b.top-1&&r.bottom<=b.bottom+1});
    if(!last)fails.push('scrolled to the end, the last film is not whole');
    await p.evaluate(()=>{document.getElementById('sw-sugg').scrollTop=0})}
   // a pick closes it, and the page is not left wider or with the list open
   if(kb)await p.setViewportSize({width:w,height:h});
   await p.keyboard.press('Escape');await p.waitForTimeout(200);
   if(!await p.evaluate(()=>document.getElementById('sw-sugg').hidden))fails.push('Escape did not close the list');
   if(await p.evaluate(()=>getComputedStyle(document.getElementById('stage')).overflowX==='visible'))fails.push('the stage stayed open at the sides after the list closed');
   errs.forEach(e=>fails.push('script error: '+e));
  }catch(e){fails.push('stopped: '+String(e.message||e).split('\n')[0].slice(0,160))}
  console.log((fails.length?'FAIL ':'ok   ')+id);fails.forEach(x=>console.log('        '+x));if(!fails.length)clean++;
  await c.close()}
 console.log('\n'+PLAT+': '+clean+' of '+SETS.length+' set-ups clean');await b.close();srv.close();process.exit(clean===SETS.length?0:1)})();
