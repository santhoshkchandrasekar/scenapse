// The Rack and Mixtapes icons (UI-30). On a phone and a laptop, in both lights: the Rack's icon is drawn wherever it
// shows on the Room and the House (a cassette with one behind it: one box, two hubs, one edge), the Booth's Mixtapes
// heading carries the reel of pieces and no cassette, each icon's ink stays inside its own box, and no place still
// draws the old ones.
// Run: node kit-icons.test.js [web folder]   (exit 0 = pass)
const pw=require('playwright'),http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(process.argv[2]||path.join(__dirname,'../../web'));let fail=0;const ok=(c,m)=>{if(!c){console.log('FAIL '+m);fail++}};
const T={html:'text/html',js:'text/javascript',css:'text/css',jpg:'image/jpeg',png:'image/png',svg:'image/svg+xml',woff2:'font/woff2',json:'application/json',webp:'image/webp'};
const SEEN=JSON.stringify({wireup:1,rack:1,critaique:1,splice:1,world:1,wire:1,reelview:1,wind:1});
(async()=>{
const srv=http.createServer((q,r)=>{const f=path.join(ROOT,decodeURIComponent(q.url.split('?')[0]));if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);r.end();return}
 r.writeHead(200,{'content-type':T[f.split('.').pop()]||'application/octet-stream'});fs.createReadStream(f).pipe(r)}).listen(0);
const B='http://localhost:'+srv.address().port+'/',b=await pw.chromium.launch();let ran=0;
const read=()=>{const vis=e=>{const r=e.getBoundingClientRect();if(!(r.width>0&&r.height>0))return false;for(let q=e;q;q=q.parentElement){const c=getComputedStyle(q);if(c.display==='none'||c.visibility==='hidden')return false}return true};
 const kind=s=>{const h=s.innerHTML;return h.indexOf('M4 4.5h16M4 19.5h16')>=0||h.indexOf('M8.6 13.9h6.8M7 18.5')>=0?'old':h.indexOf('M6.2 4.6h13.2')>=0?'rack':h.indexOf('a8.2 8.2 0 0 1 5.9 5.2')>=0?'mix':''};
 return [...document.querySelectorAll('svg.sc-ic')].map(s=>{const k=kind(s);if(!k)return null;const r=s.getBoundingClientRect();let inside=true;
   if(vis(s))for(const g of s.children){const q=g.getBoundingClientRect();if(q.left<r.left-.6||q.right>r.right+.6||q.top<r.top-.6||q.bottom>r.bottom+.6)inside=false}
   return {k,vis:vis(s),w:r.width,h:r.height,inside,rects:s.querySelectorAll('rect').length,circles:s.querySelectorAll('circle').length,
    at:(s.closest('h1,h2,button,[data-ic]')||s.parentElement).textContent.trim().slice(0,16),head:!!s.closest('#rackh'),mixhead:!!s.closest('#b-mx-t')}}).filter(Boolean)};
for(const [w,h,m] of [[384,832,true],[1280,800,false]])for(const L of [0,1]){ran++;const tag=w+(L?' lights on':' lights off')+', ';
 const c=await b.newContext({viewport:{width:w,height:h},isMobile:m,hasTouch:m});
 await c.addInitScript(([l,seen])=>{try{localStorage.setItem('scenapse-seen',seen);if(l)localStorage.setItem('scenapse-lights','1')}catch(e){}},[L,SEEN]);
 for(const [name,url] of [['Room','room.html'],['House','house.html'],['Booth','house.html#mixtapes']]){
  const p=await c.newPage();p.on('pageerror',e=>ok(false,tag+name+': page error '+e.message));await p.goto(B+url);await p.waitForTimeout(3500);
  const ic=await p.evaluate(read),seen=ic.filter(i=>i.vis);
  ok(!ic.some(i=>i.k==='old'),tag+name+': an old icon is still drawn');
  for(const i of seen){ok(i.inside,tag+name+': the '+i.k+' icon by "'+i.at+'" runs outside its box');ok(i.w>=15&&Math.abs(i.w-i.h)<.6,tag+name+': the '+i.k+' icon by "'+i.at+'" is '+i.w+' x '+i.h)}
  for(const i of ic.filter(i=>i.k==='rack'))ok(i.rects===1&&i.circles===2,tag+name+': the Rack icon is not one cassette with two hubs');
  for(const i of ic.filter(i=>i.k==='mix'))ok(i.rects===0&&i.circles===1,tag+name+': the Mixtapes icon draws a cassette');
  if(name==='Room')ok(seen.some(i=>i.k==='rack'&&i.head),tag+'Room: no icon beside the Rack heading');
  if(name==='Booth')ok(seen.some(i=>i.k==='mix'&&i.mixhead),tag+'Booth: no icon beside the Mixtapes heading');
  await p.close()}
 await c.close()}
await b.close();srv.close();console.log(fail?fail+' failed':'kit-icons: '+ran+' set-ups pass');process.exit(fail?1:0)})();
