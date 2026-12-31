// A cassette turned by hand on a laptop is never cut by the edge of its canvas.
// At rest the canvas reaches past the stage (the cassette keeps its size); the canvas takes the pointer only over the stage, so the keys
// and the card it reaches over still work; a press out there does not turn the cassette; wound up, the canvas is the stage's box again.
// Run: node cassette-turn.test.js [web folder]   (Node, Playwright with Chromium)
const pw=require('playwright'),http=require('http'),fs=require('fs'),path=require('path');
const WEB=path.resolve(process.argv[2]||path.join(__dirname,'../../web')),PORT=8816,B='http://127.0.0.1:'+PORT;
const TYPES={html:'text/html',js:'text/javascript',css:'text/css',json:'application/json',svg:'image/svg+xml',webp:'image/webp',jpg:'image/jpeg',png:'image/png',woff2:'font/woff2'};
let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const SEEN=JSON.stringify({wireup:1,rack:1,critaique:1,splice:1,world:1,wire:1,reelview:1,wind:1});
(async()=>{
const srv=http.createServer((q,r)=>{const f=path.join(WEB,decodeURIComponent(q.url.split(/[?#]/)[0]));if(!f.startsWith(WEB)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}
 r.writeHead(200,{'Content-Type':TYPES[path.extname(f).slice(1)]||'application/octet-stream'});fs.createReadStream(f).pipe(r)}).listen(PORT);
const b=await pw.chromium.launch();
/* the cassette's pixels in the canvas: how close the drawn cassette comes to each canvas edge (0 = it touches, so it is cut) */
const edges=p=>p.evaluate(()=>new Promise(res=>requestAnimationFrame(()=>{const cvs=[...document.querySelectorAll('#c3d canvas')];let m={t:1e9,b:1e9,l:1e9,r:1e9,n:0};
  for(const cv of cvs){const w=cv.width,h=cv.height,o=document.createElement('canvas');o.width=w;o.height=h;const x=o.getContext('2d',{willReadFrequently:true});x.drawImage(cv,0,0);const d=x.getImageData(0,0,w,h).data;
   let t=h,bt=-1,l=w,r=-1;for(let y=0;y<h;y+=2)for(let i=0;i<w;i+=2)if(d[(y*w+i)*4+3]>200){if(y<t)t=y;if(y>bt)bt=y;if(i<l)l=i;if(i>r)r=i}
   if(bt>=0){m.n++;m.t=Math.min(m.t,t);m.b=Math.min(m.b,h-1-bt);m.l=Math.min(m.l,l);m.r=Math.min(m.r,w-1-r)}}res(m)})));
for(const [w,h] of [[1440,900],[1366,768],[1920,1080],[1280,720]]){
 const c=await b.newContext({viewport:{width:w,height:h}});await c.addInitScript(seen=>{try{localStorage.setItem('scenapse-seen',seen);localStorage.setItem('scenapse-turned','1')}catch(e){}},SEEN);
 const p=await c.newPage();await p.goto(B+'/cassette.html');await p.waitForTimeout(4500);const T=w+'x'+h+': ';
 const S=await p.evaluate(()=>{const r=document.getElementById('stage').getBoundingClientRect(),q=document.getElementById('c3d').getBoundingClientRect();return{l:r.left,t:r.top,w:r.width,h:r.height,cw:q.width,ch:q.height,cx:q.left+q.width/2-(r.left+r.width/2),cy:q.top+q.height/2-(r.top+r.height/2)}});
 ok(S.cw>S.w*1.2&&S.ch>S.h*1.8&&Math.abs(S.cx)<1&&Math.abs(S.cy)<1,T+'at rest the canvas reaches past the stage on every side, around the same middle');
 const x=S.l+S.w*.3,y=S.t+S.h*.15;let worst=1e9,seen=0;
 await p.mouse.move(x,y);await p.mouse.down();
 for(const [dx,dy] of [[120,0],[220,0],[220,-120],[220,140],[330,60],[60,-200],[-150,180],[400,-160]]){await p.mouse.move(x+dx,y+dy,{steps:6});await p.waitForTimeout(350);const e=await edges(p);seen+=e.n;worst=Math.min(worst,e.t,e.b,e.l,e.r)}
 ok(seen>=8&&worst>=4,T+'turned by hand through eight positions, the cassette never touches the canvas edge (nearest '+worst+' px)');
 await p.mouse.up();await p.waitForTimeout(1800);
 /* the keys the canvas reaches over, with the pointer left where the turn ended */
 await p.click('#wire button[data-k="r"]');await p.waitForTimeout(1800);await p.mouse.move(S.l+S.w/2,S.t+S.h*.12,{steps:3});
 for(const s of ['.st-top .back','#crit','#wire button','#wind2']){
  ok(await p.evaluate(s=>{const e=document.querySelector(s);if(!e)return false;const r=e.getBoundingClientRect(),t=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return!!t&&e.contains(t)},s),T+s+' is not covered by the canvas')}
 /* a press on the canvas beside the stage turns nothing */
 /* the film's name on the label: it does not move unless the cassette does */
 const yaw=async()=>require('crypto').createHash('md5').update(await p.screenshot({clip:{x:S.l+S.w*.13,y:S.t+S.h*.07,width:S.w*.36,height:S.h*.13}})).digest('hex').slice(0,8);await p.mouse.move(S.l-200,S.t+S.h,{steps:2});await p.waitForTimeout(400);const e0=await yaw();
 const ox=S.l-Math.min(40,(S.cw-S.w)/4),oy=S.t+S.h/2;await p.mouse.move(ox,oy,{steps:3});
 ok(await p.evaluate(([x,y])=>{const t=document.elementFromPoint(x,y);return!!(t&&t.closest('#c3d'))},[ox,oy]),T+'(the point beside the stage is on the canvas)');
 await p.mouse.down();await p.mouse.move(ox+180,oy+120,{steps:6});await p.waitForTimeout(350);const e1=await yaw();await p.mouse.up();
 /* and the same drag from on the stage does turn it, so the check above can fail */
 await p.mouse.move(S.l+S.w*.3,S.t+S.h*.5,{steps:3});await p.mouse.down();await p.mouse.move(S.l+S.w*.3+180,S.t+S.h*.5+120,{steps:6});await p.waitForTimeout(350);const e2=await yaw();await p.mouse.up();await p.waitForTimeout(1800);
 ok(e0!==e2,T+'the same drag started on the stage turns it');
 ok(e0===e1,T+'a press on the canvas beside the stage does not turn the cassette ('+e0+' / '+e1+')');
 /* wound up: the canvas is the stage's own box */
 {await p.click('#wire button[data-k="r"]');await p.waitForTimeout(1800);await p.click('#wind2');await p.waitForTimeout(700);
  const q=await p.evaluate(()=>{const s=document.getElementById('stage'),h=document.getElementById('c3d');return[s.offsetWidth,h.offsetWidth,s.offsetHeight,h.offsetHeight,s.className]});
  ok(Math.abs(q[0]-q[1])<=1&&Math.abs(q[2]-q[3])<=1,T+'wound up, the canvas is the stage\'s own box ('+q.join(' ')+')')}
 await c.close()}
/* a phone is left as it was */
{const c=await b.newContext({viewport:{width:384,height:832},isMobile:true,hasTouch:true});const p=await c.newPage();await p.goto(B+'/cassette.html#filmx-retrospect');await p.waitForTimeout(3500);
 const q=await p.evaluate(()=>{const s=document.getElementById('stage'),h=document.getElementById('c3d');return[s.offsetWidth,h.offsetWidth,document.documentElement.className]});
 ok(/\bimm\b/.test(q[2])||Math.abs(q[0]-q[1])<=1,'phone: the canvas is as it was ('+q.join(' ')+')');await c.close()}
await b.close();srv.close();console.log(fail?fail+' FAILED':'all passed');process.exit(fail?1:0)})();
