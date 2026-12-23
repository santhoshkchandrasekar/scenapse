// Headings start where their cards start (phones). On six phone sizes, in both lights, on the Room, the House and the
// Booth: every heading that is showing begins on the same left line as the page's cards, and none runs off the screen.
//   node android/tools/copy-web.js web && node tools/qa/heading-edge.test.js android/www
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(process.argv[2]||'android/www');
const CAPB=[process.env.CAP_BRIDGE,path.join(__dirname,'../../android/node_modules/@capacitor/android/capacitor/src/main/assets/native-bridge.js')].find(f=>f&&fs.existsSync(f));
if(!CAPB){console.log("Capacitor's native-bridge.js was not found. Run npm install in android/ first, or set CAP_BRIDGE to that file.");process.exit(2)}
const fake=fs.readFileSync(__dirname+'/app-fake-android.js','utf8').replace('/*BRIDGE*/',fs.readFileSync(CAPB,'utf8'));
const T={html:'text/html',js:'text/javascript',css:'text/css',jpg:'image/jpeg',png:'image/png',svg:'image/svg+xml',woff2:'font/woff2',json:'application/json',webp:'image/webp',ico:'image/x-icon'};
const SEEN=JSON.stringify({wireup:1,rack:1,critaique:1,splice:1,world:1,wire:1,reelview:1,wind:1});
const SIZES=[[320,568],[344,882],[360,780],[384,832],[412,915],[480,1040]];
const PAGES=[['Room','room.html'],['House','house.html'],['Booth','house.html#booth']];
(async()=>{const srv=http.createServer((q,r)=>{const f=path.join(ROOT,decodeURIComponent(q.url.split('?')[0]));
  if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);r.end();return}
  r.writeHead(200,{'content-type':T[f.split('.').pop()]||'application/octet-stream'});fs.createReadStream(f).pipe(r)}).listen(0);
 const B='http://localhost:'+srv.address().port+'/',b=await chromium.launch();let bad=0,ran=0;
 for(const [w,h] of SIZES)for(const lights of [0,1]){ran++;const fails=[];
  for(const [name,url] of PAGES){
   const c=await b.newContext({viewport:{width:w,height:h},hasTouch:true,isMobile:true});await c.addInitScript(fake);
   await c.addInitScript(([l,seen])=>{try{localStorage.setItem('scenapse-seen',seen);if(l)localStorage.setItem('scenapse-lights','1')}catch(e){}},[lights,SEEN]);
   const p=await c.newPage();await p.goto(B+url);await p.waitForTimeout(2600);
   await p.evaluate(()=>document.querySelectorAll('.sc-hint').forEach(e=>e.remove()));
   // the page that is showing is the top page or the kept-alive frame with the same address
   let seen=0;
   for(const f of p.frames()){let m;try{m=await f.evaluate(()=>{
      if(!document.documentElement.classList.contains('ap'))return null;
      const vis=e=>{const r=e.getBoundingClientRect(),c=getComputedStyle(e);return r.width>3&&r.height>3&&c.visibility!=='hidden'&&c.display!=='none'&&r.right>0&&r.left<innerWidth};
      const hs=[...document.querySelectorAll('h1.sc-h,h2.sc-h,h3.ap-nxl')].filter(vis);if(!hs.length)return null;
      const out=[];for(const e of hs){const g=document.createRange();g.selectNodeContents(e);let l=g.getBoundingClientRect().left;const s=e.querySelector('svg');if(s&&s.getBoundingClientRect().width)l=Math.min(l,s.getBoundingClientRect().left);
        // the cards' line: the page's side padding, read from the heading's own box
        const box=e.getBoundingClientRect().left;const words=e.textContent.trim().slice(0,24);
        if(Math.abs(l-box)>1)out.push('"'+words+'" starts '+Math.round(l-box)+' px in from its cards');
        if(g.getBoundingClientRect().right>innerWidth+1&&getComputedStyle(e).whiteSpace==='nowrap')out.push('"'+words+'" runs off the screen')}
      const lefts=[...new Set(hs.map(e=>Math.round(e.getBoundingClientRect().left)))];
      const card=document.querySelector('.sw-bar,.h-card,.ap-card,#rack');
      if(card&&vis(card)&&lefts.some(x=>Math.abs(x-Math.round(card.getBoundingClientRect().left))>1))out.push('headings at '+lefts.join(', ')+' but the cards start at '+Math.round(card.getBoundingClientRect().left));
      return {n:hs.length,out}})}catch(e){continue}
    if(m){seen+=m.n;m.out.forEach(x=>fails.push(name+': '+x))}}
   if(!seen)fails.push(name+': no heading was found');
   await c.close()}
  const tag=w+'x'+h+(lights?'-on':'');if(fails.length){bad++;console.log('FAIL  '+tag);[...new Set(fails)].forEach(x=>console.log('   '+x))}else console.log('PASS  '+tag)}
 await b.close();srv.close();console.log('\n'+(ran-bad)+' of '+ran+' set-ups clean');process.exit(bad?1:0)})();
