// Zoom on the cassette (CAS-22). The cassette at rest can be looked at closely, up to 3x.
// Laptop: a double click on the cassette's body goes to 2x at the pointer and the engine draws the canvas again at that size (sharp, not
// stretched); nothing of it shows outside the stage; a trackpad pinch (Ctrl and the wheel) goes further and stops at 3x without scrolling
// the page; zoomed, a scroll moves the cassette; the keys step out and back; a letter puts the whole cassette back; Wind up does too.
// Phone, full screen: a two-finger pinch zooms, two fingers move it, a double tap goes in and back out, the arrow puts it back.
// Run: node cassette-zoom.test.js [web folder]   (Node, Playwright with Chromium)
const pw=require('playwright'),http=require('http'),fs=require('fs'),path=require('path');
const WEB=path.resolve(process.argv[2]||path.join(__dirname,'../../web')),PORT=8814,B='http://127.0.0.1:'+PORT;
const TYPES={html:'text/html',js:'text/javascript',css:'text/css',json:'application/json',svg:'image/svg+xml',webp:'image/webp',jpg:'image/jpeg',png:'image/png',woff2:'font/woff2'};
let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const SEEN=JSON.stringify({wireup:1,rack:1,critaique:1,splice:1,world:1,wire:1,reelview:1,wind:1});
(async()=>{
const srv=http.createServer((q,r)=>{const f=path.join(WEB,decodeURIComponent(q.url.split(/[?#]/)[0]));if(!f.startsWith(WEB)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}
 r.writeHead(200,{'Content-Type':TYPES[path.extname(f).slice(1)]||'application/octet-stream'});fs.createReadStream(f).pipe(r)}).listen(PORT);
const b=await pw.chromium.launch();
const open=async o=>{const c=await b.newContext(o);await c.addInitScript(seen=>{try{localStorage.setItem('scenapse-seen',seen);localStorage.setItem('scenapse-turned','1')}catch(e){}},SEEN);
 const p=await c.newPage();await p.goto(B+'/cassette.html');await p.waitForTimeout(3500);return [c,p]};
const info=p=>p.evaluate(()=>{const h=document.getElementById('c3d'),cv=h.querySelector('canvas'),s=document.getElementById('stage'),r=s.getBoundingClientRect(),q=h.getBoundingClientRect(),u=document.querySelector('.sc-zoom.cz'),
  cp=h.style.clipPath,m=/inset\(([\d.-]+)px ([\d.-]+)px ([\d.-]+)px ([\d.-]+)px/.exec(cp||''),k=q.width/h.offsetWidth;
  /* what the clip leaves of the canvas's box, on the screen */
  const vis=m?{l:q.left+m[4]*k,t:q.top+m[1]*k,r:q.right-m[2]*k,b:q.bottom-m[3]*k}:{l:q.left,t:q.top,r:q.right,b:q.bottom};
  return{z:window.__zoom.z,drawn:window.__zoom.drawn,cw:cv.width,sw:s.offsetWidth,stage:{l:r.left,t:r.top,r:r.right,b:r.bottom},vis,y:scrollY,cls:s.className,
   ui:u&&!u.hidden&&getComputedStyle(u).display!=='none'?(e=>({l:e.left,t:e.top,r:e.right,b:e.bottom}))(u.getBoundingClientRect()):null,pct:u?u.querySelector('.zr').textContent:''}});
const inside=(a,s)=>a.l>=s.l-1.5&&a.t>=s.t-1.5&&a.r<=s.r+1.5&&a.b<=s.b+1.5;

// ---- laptop
{const [c,p]=await open({viewport:{width:1440,height:900}});
 let a=await info(p);const cw0=a.cw,S=a.stage,bx=S.l+(S.r-S.l)*.28,by=S.t+(S.b-S.t)*.12;   /* on the label strip, clear of the Reel's window */
 ok(a.z===1&&a.ui&&a.ui.t>=S.b&&a.ui.r<=S.r+1,'laptop: the zoom keys sit under the stage, clear of the cassette');
 await p.mouse.dblclick(bx,by);await p.waitForTimeout(900);a=await info(p);
 ok(Math.abs(a.z-2)<.01,'laptop: a double click on the cassette goes to 2x ('+a.z+')');
 /* at rest the canvas already reaches past the stage (cassette-turn.test.js), so the size is held against the stage's width */
 ok(a.drawn===a.z&&a.cw>=a.sw*1.9,'laptop: the cassette is drawn again at the new size, not stretched (stage '+a.sw+', canvas '+a.cw+' px)');
 ok(inside(a.vis,a.stage),'laptop: zoomed, nothing of the cassette shows outside the stage');
 ok(a.pct==='200%','laptop: the keys say 200% ('+a.pct+')');
 await p.mouse.move(bx+200,by+200);await p.keyboard.down('Control');for(let i=0;i<12;i++)await p.mouse.wheel(0,-20);await p.keyboard.up('Control');await p.waitForTimeout(600);a=await info(p);
 ok(Math.abs(a.z-3)<.01&&a.y===0,'laptop: a trackpad pinch goes on to 3x and stops there, and the page has not scrolled ('+a.z+', '+a.y+')');
 ok(inside(a.vis,a.stage),'laptop: at 3x it is still inside the stage');
 const v0=a.vis;await p.mouse.wheel(0,90);await p.waitForTimeout(400);a=await info(p);
 ok(a.y===0&&a.z===3,'laptop: zoomed, a scroll moves the cassette and not the page');
 await p.click('.sc-zoom.cz button[aria-label="Zoom out"]');await p.waitForTimeout(700);a=await info(p);ok(Math.abs(a.z-2)<.01&&a.drawn===a.z,'laptop: the minus key steps out ('+a.z+')');
 await p.click('#wire button[data-k="i"]');await p.waitForTimeout(1600);a=await info(p);
 ok(a.z===1&&a.drawn===1&&a.cw===cw0&&!/zm/.test(a.cls),'laptop: a letter puts the whole cassette back (canvas '+a.cw+')');
 await p.mouse.dblclick(bx,by);await p.waitForTimeout(900);a=await info(p);ok(a.z>1.9,'laptop: Side A zooms too ('+a.z+')');
 await p.click('.sc-zoom.cz .zr');await p.waitForTimeout(700);a=await info(p);ok(a.z===1&&a.cw===cw0,'laptop: the middle key goes back to 100%');
 await p.click('#wire button[data-k="r"]');await p.waitForTimeout(1600);await p.mouse.dblclick(bx,by);await p.waitForTimeout(900);
 await p.click('#wind2');await p.waitForTimeout(600);a=await info(p);ok(a.z===1&&!a.ui,'laptop: Wind up puts the whole cassette back and the keys step aside');
 await c.close()}

// ---- phone, full screen
{const [c,p]=await open({viewport:{width:384,height:832},isMobile:true,hasTouch:true});const cdp=await c.newCDPSession(p);
 const T=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
 const pinch=async(cx,cy,d0,d1,mx,my)=>{await T('touchStart',[{x:cx,y:cy-d0/2,id:1}]);await p.waitForTimeout(30);await T('touchStart',[{x:cx,y:cy-d0/2,id:1},{x:cx,y:cy+d0/2,id:2}]);
  for(let i=1;i<=10;i++){const d=d0+(d1-d0)*i/10,ox=(mx||0)*i/10,oy=(my||0)*i/10;await T('touchMove',[{x:cx+ox,y:cy+oy-d/2,id:1},{x:cx+ox,y:cy+oy+d/2,id:2}]);await p.waitForTimeout(16)}
  await T('touchEnd',[]);await p.waitForTimeout(600)};
 let a=await info(p);const cw0=a.cw;ok(a.z===1&&!a.ui,'phone: no zoom keys on a phone');
 await pinch(190,560,60,120);a=await info(p);
 ok(Math.abs(a.z-2)<.05&&a.drawn===a.z&&a.cw>cw0*1.5,'phone: a pinch zooms and the cassette is drawn again at that size ('+a.z.toFixed(2)+', canvas '+cw0+' to '+a.cw+')');
 const t0=await p.evaluate(()=>document.getElementById('c3d').style.translate);await pinch(190,400,100,100,40,-80);
 const t1=await p.evaluate(()=>document.getElementById('c3d').style.translate);a=await info(p);
 ok(t0!==t1&&Math.abs(a.z-2)<.05,'phone: two fingers move it without changing the zoom ('+t0+' to '+t1+')');
 await pinch(190,400,160,40);a=await info(p);ok(a.z===1&&a.cw===cw0,'phone: a pinch in puts the whole cassette back');
 const tap2=async()=>{await p.touchscreen.tap(330,300);await p.waitForTimeout(90);await p.touchscreen.tap(330,300);await p.waitForTimeout(800)};
 await tap2();a=await info(p);ok(Math.abs(a.z-2.2)<.01&&/imm/.test(await p.evaluate(()=>document.documentElement.className)),'phone: a double tap goes in ('+a.z+') and stays full screen');
 await tap2();a=await info(p);ok(a.z===1,'phone: a second double tap goes back out');
 await pinch(190,560,60,120);await p.tap('#dn');await p.waitForTimeout(1600);a=await info(p);
 ok(a.z===1&&a.drawn===1&&!(await p.evaluate(()=>document.getElementById('c3d').style.inset)),'phone: the arrow leaves full screen with the whole cassette');
 await c.close()}
await b.close();srv.close();
console.log(fail?fail+' FAILED':'all passed');process.exit(fail?1:0)})();
