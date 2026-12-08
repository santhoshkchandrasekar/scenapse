// Scenapse V3 phone regression tests (Chromium phone emulation, Playwright).
// Run: node web-regress.js <site folder> [only]     exit 0 = all pass
// Each test was written from a bug found in the Dec 7 2026 QA sweep and fails on V3 seq 66.
const path=require('path'),fs=require('fs'),http=require('http');
let pw;try{pw=require('playwright')}catch(e){pw=require(path.join(process.env.PW_DIR||'/home/user/qa/harness','node_modules/playwright'))}
const {chromium,devices}=pw;
const ROOT=path.resolve(process.argv[2]||'.'),ONLY=process.argv[3]||'';
const T={html:'text/html',js:'text/javascript',css:'text/css',jpg:'image/jpeg',png:'image/png',svg:'image/svg+xml',woff2:'font/woff2',json:'application/json',webp:'image/webp',ico:'image/x-icon',webmanifest:'application/manifest+json'};
const serve=()=>new Promise(res=>{const s=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p.endsWith('/'))p+='index.html';const f=path.join(ROOT,p);if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[f.split('.').pop()]||'application/octet-stream'});fs.createReadStream(f).pipe(r)});s.listen(0,()=>res(s))});
const SEEN=JSON.stringify({wireup:1,rack:1,critaique:1,splice:1,world:1,wire:1,reelview:1,wind:1});
const results=[];const ok=(name,pass,detail)=>{results.push({name,pass,detail});console.log((pass?'PASS  ':'FAIL  ')+name+(detail?'  ['+detail+']':''))};
(async()=>{const srv=await serve(),B='http://localhost:'+srv.address().port+'/';const b=await chromium.launch();
const phone=async(w,h,init)=>{const ctx=await b.newContext({...devices['iPhone 13'],viewport:{width:w,height:h}});await ctx.addInitScript(s=>{try{localStorage.setItem('scenapse-seen',s)}catch(e){}},SEEN);if(init)await ctx.addInitScript(init);return ctx};
const tests={
 // W3: landing top bar, Sign in must be fully on screen on narrow phones (iPhone Display Zoom = 320, Fold cover = 344)
 async signin(){for(const w of [320,344,360,390]){const ctx=await phone(w,700);const pg=await ctx.newPage();await pg.goto(B+'index.html');await pg.waitForTimeout(1200);await pg.locator('text=Skip').first().tap({timeout:1500}).catch(()=>{});await pg.waitForTimeout(2500);
   const r=await pg.evaluate(()=>{const q=id=>{const r=document.getElementById(id).getBoundingClientRect();return [r.left,r.right]};const s=q('signin'),l=q('lights'),m=document.querySelector('#bar .mark').getBoundingClientRect();return {right:Math.round(s[1]),gapL:Math.round(s[0]-l[1]),gapM:Math.round(l[0]-m.right),w:innerWidth}});
   ok('landing Sign in on screen at '+w+' px',r.right<=r.w-8&&r.gapL>=4&&r.gapM>=0,'right edge '+r.right+' of '+r.w+', gaps '+r.gapM+'/'+r.gapL);await ctx.close()}},
 // W4: Booth, removing a saved answer must clear "Saved" on the answer above it
 async boothSaved(){const ctx=await phone(390,844);const pg=await ctx.newPage();await pg.goto(B+'house.html#booth');await pg.waitForTimeout(3000);
   const st=()=>pg.evaluate(()=>({sv:(document.querySelector('#b-sv')||{innerText:''}).innerText.trim().split('\n')[0],n:document.querySelectorAll('.ap-rm').length}));
   let s=await st();if(!/Saved/.test(s.sv)){await pg.locator('#b-sv button, #b-sv').first().tap();await pg.waitForTimeout(800);s=await st()}
   await pg.locator('.ap-rm').first().tap();await pg.waitForTimeout(1000);const a=await st();
   ok('Booth: answer no longer says Saved after its saved copy is removed',a.n===s.n-1&&!/^Saved/.test(a.sv),'saved '+s.n+' to '+a.n+', key reads "'+a.sv+'"');await ctx.close()},
 // W1: Rack, Open: the full-screen cassette must be full size as soon as it settles, every time (it sometimes stayed at 39% until the next resize)
 async rackOpen(){const {execFileSync}=require('child_process');const runs=[];
   for(let k=0;k<5;k++){const ctx=await phone(390,844,()=>{if(/cassette\.html/.test(location.pathname)){const t0=performance.now();(function f(){const h=document.querySelector('#c3d');if(h)h.getBoundingClientRect();if(performance.now()-t0<6000)requestAnimationFrame(f)})()}});
    const pg=await ctx.newPage();await pg.goto(B+'room.html');await pg.waitForTimeout(3000);
    await pg.locator('button.spine',{hasText:'Whiplash'}).first().tap();await pg.waitForTimeout(1500);await pg.locator('a,button',{hasText:'Open'}).locator('visible=true').last().tap();await pg.waitForTimeout(4500);
    // the page loader can still be fading on a slow machine: wait for it to leave before measuring
    await pg.waitForFunction(()=>!document.querySelector('.sc-loadpage'),null,{timeout:10000}).catch(()=>{});await pg.waitForTimeout(600);
    const f=path.join(require('os').tmpdir(),'sc-rack-'+k+'.png');await pg.screenshot({path:f});
    // width of the gold Whiplash shell as a share of the screen
    const pct=+execFileSync('python3',['-c',"import sys\nfrom PIL import Image\nim=Image.open(sys.argv[1]).convert('RGB');W,H=im.size;px=im.load()\nxs=[x for x in range(0,W,2) for y in range(int(H*.1),int(H*.8),8) if px[x,y][0]>110 and px[x,y][1]>70 and px[x,y][2]<120]\nprint((max(xs)-min(xs))*100//W if xs else 0)",f]).toString().trim();runs.push(pct);await ctx.close()}
   ok('Rack cassette opens full size (5 opens)',runs.every(p=>p>=80),'cassette width per open: '+runs.join('%, ')+'%')},
 // W2 (seq 72 flow): on phones the landing sample opens the Film X cassette full screen. It must be full size,
 // show Back, and Back must return to the landing with the sample where it was.
 async samplePick(){for(const [w,h] of [[320,568],[360,640],[390,844]]){const ctx=await phone(w,h);const pg=await ctx.newPage();await pg.goto(B+'index.html');await pg.waitForTimeout(1200);await pg.locator('text=Skip').first().tap({timeout:1500}).catch(()=>{});await pg.waitForTimeout(2500);
   await pg.evaluate(()=>{const g=document.getElementById('sGate');scrollTo(0,g.getBoundingClientRect().top+scrollY-(innerHeight-g.offsetHeight)/2)});await pg.waitForTimeout(5000);
   const top=()=>pg.evaluate(()=>{const e=document.getElementById('sPick')||document.getElementById('sGate');return e?Math.round(e.getBoundingClientRect().top):null});
   const t0=await top();await pg.locator('#sPick').tap();await pg.waitForTimeout(5000);
   await pg.waitForFunction(()=>!document.querySelector('.sc-loadpage'),null,{timeout:10000}).catch(()=>{});await pg.waitForTimeout(600);
   const full=/cassette\.html#filmx/.test(pg.url());
   const c=full?await pg.evaluate(()=>{const b=document.querySelector('#back'),r=b&&b.getBoundingClientRect(),cs=b&&getComputedStyle(b);return {back:!!b&&r.width>0&&r.top>=0&&r.bottom<innerHeight&&cs.visibility!=='hidden'&&+cs.opacity>.2,label:b?b.innerText.trim():''}}):{};
   let pct=0;if(full){const f=path.join(require('os').tmpdir(),'sc-pick-'+w+'.png');await pg.screenshot({path:f});
    // width of the red Film X shell as a share of the screen, read across its middle band
    pct=+require('child_process').execFileSync('python3',['-c',"import sys\nfrom PIL import Image\nim=Image.open(sys.argv[1]).convert('RGB');W,H=im.size;px=im.load()\nxs=[x for x in range(0,W,2) for y in range(int(H*.35),int(H*.6),8) if px[x,y][0]>95 and px[x,y][0]>px[x,y][1]*2.2]\nprint((max(xs)-min(xs))*100//W if xs else 0)",f]).toString().trim()}
   ok('landing sample opens full screen with Back at '+w+' px',full&&c.back&&pct>=60,'url '+pg.url().split('/').pop()+', Back visible '+c.back+' ("'+c.label+'"), cassette '+pct+'% of width');
   if(full){await pg.locator('#back').tap();await pg.waitForTimeout(3500);const t1=await top();
    ok('Back returns to the landing sample at '+w+' px',/index\.html|\/$/.test(pg.url().split('#')[0])&&t1!==null&&Math.abs(t1-t0)<=40,'sample top before '+t0+', after '+t1)}
   await ctx.close()}},
 // W5: a full-screen cassette must offer a visible way back
 async cassetteBack(){const ctx=await phone(390,844);const pg=await ctx.newPage();await pg.goto(B+'cassette.html#whiplash');await pg.waitForTimeout(3500);
   const r=await pg.evaluate(()=>{const vis=e=>{const r=e.getBoundingClientRect(),c=getComputedStyle(e);return r.width>0&&r.bottom>0&&r.top<innerHeight&&c.visibility!=='hidden'&&+c.opacity>.2};return {imm:document.documentElement.classList.contains('imm'),back:[...document.querySelectorAll('#back,a[href*="room.html"],[aria-label*="Back"],[aria-label*="Rack"]')].filter(vis).length}});
   ok('full-screen cassette shows a way back to the Rack',!r.imm||r.back>0,'full screen '+r.imm+', visible back links '+r.back);await ctx.close()},
};
for(const k of Object.keys(tests)){if(ONLY&&k!==ONLY)continue;try{await tests[k]()}catch(e){ok(k+' (test crashed)',false,String(e.message).split('\n')[0].slice(0,160))}}
await b.close();srv.close();const f=results.filter(r=>!r.pass).length;console.log('\n'+(results.length-f)+' passed, '+f+' failed');process.exit(f?1:0)})();
