// The Cassette page on a phone: the hold on the wound Reel, and the line that says the cassette turns.
// 1. "Hold it to feel the beat" gave nothing on a second try. A hold only counted on the Reel's tape, a disc of about 110 px in a
//    window of 328: on the hub or anywhere else in the window nothing happened. Checks: a hold on the tape, on the hub and in the
//    window beside the Reel each pause the replay and beat; the first beat lands within half a second; the rings beat with it;
//    the replay goes on after the finger lifts and nothing beats then; a hold after the replay has ended beats too; a tap does not.
// 2. The line "Drag to turn it" hid the arrow that leaves full screen for about six seconds. Checks, on five phone setups: the
//    arrow is there and takes a tap while the line shows, the line does not touch it, and a tap on the arrow leaves full screen.
// Run: node cassette-hold.test.js [web folder]   (Node, Playwright with Chromium)
const pw=require('playwright'),http=require('http'),fs=require('fs'),path=require('path');
const WEB=path.resolve(process.argv[2]||path.join(__dirname,'../../web')),PORT=8813,B='http://127.0.0.1:'+PORT;
const TYPES={html:'text/html',js:'text/javascript',css:'text/css',json:'application/json',svg:'image/svg+xml',webp:'image/webp',jpg:'image/jpeg',png:'image/png',woff2:'font/woff2'};
let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const SEEN=JSON.stringify({wireup:1,rack:1,critaique:1,splice:1,world:1,wire:1,reelview:1,wind:1});
(async()=>{
const srv=http.createServer((q,r)=>{const f=path.join(WEB,decodeURIComponent(q.url.split(/[?#]/)[0]));if(!f.startsWith(WEB)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}
 r.writeHead(200,{'Content-Type':TYPES[path.extname(f).slice(1)]||'application/octet-stream'});fs.createReadStream(f).pipe(r)}).listen(PORT);
const b=await pw.chromium.launch();
const open=async(w,h,top,bottom,zoom,turned)=>{const c=await b.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true});
 await c.addInitScript(([seen,zoom,turned])=>{window.__v=[];navigator.vibrate=ms=>{window.__v.push([performance.now(),ms]);return true};
  try{localStorage.setItem('scenapse-seen',seen);if(turned)localStorage.setItem('scenapse-turned','1')}catch(e){}
  const add=()=>{const s=document.createElement('style');s.textContent='html{-webkit-text-size-adjust:'+zoom+'%!important;text-size-adjust:'+zoom+'%!important}';document.documentElement.appendChild(s)};
  if(document.documentElement)add();else new MutationObserver((m,o)=>{if(document.documentElement){o.disconnect();add()}}).observe(document,{childList:true})},[SEEN,zoom,turned]);
 const p=await c.newPage(),s=await c.newCDPSession(p);await s.send('Emulation.setSafeAreaInsetsOverride',{insets:{top,bottom,left:0,right:0}});
 await p.goto(B+'/cassette.html');return [c,p,s]};

// ---- 2. the line and the arrow
for(const [w,h,top,bottom,zoom] of [[384,832,36,48,125],[360,640,24,0,100],[320,568,20,0,125],[412,915,36,48,100],[390,844,47,34,100]]){const tag=w+'x'+h+' at '+zoom+'%: ';
 const [c,p]=await open(w,h,top,bottom,zoom,false);await p.waitForTimeout(2400);
 const q=await p.evaluate(()=>{const r=e=>{const q=e.getBoundingClientRect(),s=getComputedStyle(e);return{l:q.left,t:q.top,r:q.right,b:q.bottom,o:+s.opacity,pe:s.pointerEvents}},d=r(document.getElementById('dn')),e=document.getElementById('fgd'),g=e?r(e):null,
  hit=document.elementFromPoint((d.l+d.r)/2,(d.t+d.b)/2);return{d,g,hit:!!(hit&&hit.closest('#dn')),w:innerWidth}});
 ok(q.g&&q.g.o>.9,tag+'the line that says the cassette turns is showing');
 ok(q.d.o>.9&&q.d.pe!=='none'&&q.hit,tag+'the arrow is there and takes a tap while the line shows');
 ok(q.g&&(q.g.b<=q.d.t||q.g.t>=q.d.b||q.g.r<=q.d.l||q.g.l>=q.d.r),tag+'the line does not touch the arrow (line ends '+(q.g&&Math.round(q.g.b))+', arrow starts '+Math.round(q.d.t)+')');
 ok(q.g&&q.g.l>=0&&q.g.r<=q.w,tag+'the line is inside the screen');
 await p.tap('#dn');await p.waitForTimeout(1200);
 ok(await p.evaluate(()=>!document.documentElement.classList.contains('imm-ui')),tag+'a tap on the arrow leaves full screen at once');
 await c.close()}

// ---- 1. the hold
{const [c,p,cdp]=await open(384,832,36,48,100,true);await p.waitForTimeout(3000);
 await p.tap('#dn');await p.waitForTimeout(1500);await p.tap('#wire button:nth-child(3)');await p.waitForTimeout(2500);await p.tap('#wind2');
 for(let i=0;i<45;i++){await p.waitForTimeout(1000);if(/Rewind/.test(await p.evaluate(()=>document.getElementById('wind2').textContent)))break}
 await p.waitForTimeout(1500);
 const hub=()=>p.evaluate(()=>{const e=[...document.querySelectorAll('#csx text')].filter(e=>e.getAttribute('font-family')==='Space Mono'&&/:/.test(e.textContent))[0];return{t:e.textContent,o:+e.parentNode.getAttribute('opacity')}}),
  lit=()=>p.evaluate(()=>Math.max(...[...document.querySelectorAll('#csx .hbg stop')].map(s=>+s.getAttribute('stop-opacity')))),
  n=()=>p.evaluate(()=>window.__v.length),T=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
 const hold=async(x,y,tag,playing)=>{const n0=await n(),h0=await hub(),t0=await p.evaluate(()=>performance.now());await T('touchStart',[{x,y,id:1}]);
  let mx=0,mid=null;for(let i=0;i<15;i++){await p.waitForTimeout(200);mx=Math.max(mx,await lit());if(i===7)mid=await hub()}const end=await hub();await T('touchEnd',[]);
  const v=await p.evaluate(k=>window.__v.slice(k),n0);
  ok(v.length>=5,tag+': the phone beats while held ('+v.length+' pulses in 3 s)');
  ok(v.length&&v[0][0]-t0<500,tag+': the first beat lands within half a second ('+Math.round(v.length?v[0][0]-t0:-1)+' ms)');
  ok(v.every(q=>q[1]>=18),tag+': each pulse is long enough to feel');
  ok(mx>.3,tag+': the rings beat with it');
  ok(end.o>.9&&mid.t===end.t,tag+': the film clock shows and stands still ('+end.t+')');
  await p.waitForTimeout(1500);const n1=await n();await p.waitForTimeout(1500);const h1=await hub();
  ok(await n()===n1,tag+': nothing beats after the finger lifts');
  if(playing)ok(h1.o>.9&&h1.t!==h0.t,tag+': the replay goes on ('+h0.t+' to '+h1.t+')')};
 const r=await p.evaluate(()=>{const q=document.getElementById('csx').getBoundingClientRect();return[q.left+q.width/2,q.top+q.height/2]});
 await hold(r[0]+30,r[1],'a hold on the tape',true);
 await hold(r[0],r[1],'a second hold, on the hub',true);
 await hold(r[0]+110,r[1],'a third hold, in the window beside the Reel',true);
 for(let i=0;i<60&&(await hub()).o>.05;i++)await p.waitForTimeout(1000);
 await hold(r[0]-120,r[1]+40,'a hold after the replay has ended',false);
 const k=await n();await p.touchscreen.tap(r[0]+30,r[1]);await p.waitForTimeout(1500);
 ok(await n()===k&&(await hub()).o>.9,'a tap plays from there and does not beat');
 await c.close()}
await b.close();srv.close();
console.log(fail?fail+' FAILED':'all passed');process.exit(fail?1:0)})();
