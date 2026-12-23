// One set of gaps on every phone page. On six phone sizes, on the Room, the House and the Booth: a page's title row
// sits 2 above its first part, a section heading sits 8 above its part, and no fit step takes room from under a heading.
//   node android/tools/copy-web.js web && node tools/qa/heading-gap.test.js android/www
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(process.argv[2]||'android/www');
const CAPB=[process.env.CAP_BRIDGE,path.join(__dirname,'../../android/node_modules/@capacitor/android/capacitor/src/main/assets/native-bridge.js')].find(f=>f&&fs.existsSync(f));
if(!CAPB){console.log("Capacitor's native-bridge.js was not found. Run npm install in android/ first, or set CAP_BRIDGE to that file.");process.exit(2)}
const fake=fs.readFileSync(__dirname+'/app-fake-android.js','utf8').replace('/*BRIDGE*/',fs.readFileSync(CAPB,'utf8'));
const T={html:'text/html',js:'text/javascript',css:'text/css',jpg:'image/jpeg',png:'image/png',svg:'image/svg+xml',woff2:'font/woff2',json:'application/json',webp:'image/webp',ico:'image/x-icon'};
const SEEN=JSON.stringify({wireup:1,rack:1,critaique:1,splice:1,world:1,wire:1,reelview:1,wind:1});
const SIZES=[[320,568],[344,882],[360,640],[384,832],[412,915],[480,1040]];
// [page, address, [what, the heading's box, the part under it, the gap]]
const PAGES=[
 ['Room','room.html',[['the label and the cassettes','.ap-nxl','.ap-shelf',8],['Rack and its first row','.rhead','.rhead ~ *',8],['Your things and its tiles','#you .ap-yhd','#you .ap-yhd ~ *',8]]],
 ['House','house.html',[['Splices and its card','#splices .sc-wrap > h1.sc-h','#splices .sc-wrap > h1.sc-h ~ *',2],["World's View and its cards",'#h-wv-t','#h-wvl',8]]],
 ['Booth','house.html#booth',[['CritAIque and the ask bar','#booth .b-top','#b-form',2],['Saved and its cards','#ap-saved h2.sc-h','#ap-saved h2.sc-h ~ *',8]]]];
(async()=>{const srv=http.createServer((q,r)=>{const f=path.join(ROOT,decodeURIComponent(q.url.split('?')[0]));
  if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);r.end();return}
  r.writeHead(200,{'content-type':T[f.split('.').pop()]||'application/octet-stream'});fs.createReadStream(f).pipe(r)}).listen(0);
 const B='http://localhost:'+srv.address().port+'/',b=await chromium.launch();let bad=0,ran=0;
 for(const [w,h] of SIZES){ran++;const fails=[];
  for(const [name,url,pairs] of PAGES){
   const c=await b.newContext({viewport:{width:w,height:h},hasTouch:true,isMobile:true});await c.addInitScript(fake);
   await c.addInitScript(seen=>{try{localStorage.setItem('scenapse-seen',seen)}catch(e){}},SEEN);
   const p=await c.newPage();await p.goto(B+url);await p.waitForTimeout(2600);
   const m=await p.evaluate(pairs=>{const vis=e=>{const r=e.getBoundingClientRect(),c=getComputedStyle(e);return r.width>3&&r.height>3&&c.visibility!=='hidden'&&c.display!=='none'};
     return pairs.map(([what,a,z,want])=>{const h=[...document.querySelectorAll(a)].find(vis);if(!h)return what+': the heading is not showing';
      const n=[...document.querySelectorAll(z)].find(vis);if(!n)return what+': nothing shows under the heading';
      const gap=Math.round((n.getBoundingClientRect().top-h.getBoundingClientRect().bottom)*10)/10;
      return Math.abs(gap-want)>1?what+': '+gap+' px apart, not '+want:null}).filter(Boolean)},pairs);
   m.forEach(x=>fails.push(name+': '+x));await c.close()}
  const tag=w+'x'+h;if(fails.length){bad++;console.log('FAIL  '+tag);fails.forEach(x=>console.log('   '+x))}else console.log('PASS  '+tag)}
 await b.close();srv.close();console.log('\n'+(ran-bad)+' of '+ran+' set-ups clean');process.exit(bad?1:0)})();
