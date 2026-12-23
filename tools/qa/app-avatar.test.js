// The avatar key of the phone apps (APP-35): the three dots are not part of the tab line. On six phone sizes, in both
// lights: the tab bar is solid and takes the full width, the avatar sits beside Ready to WIRE at the bar's own height
// with nothing round it, the Room's pendant hangs from its middle, the bar's words are never cut, a tap drops the sheet
// from the avatar and a second tap puts it away.
//   node android/tools/copy-web.js web && node tools/qa/app-avatar.test.js android/www
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(process.argv[2]||'android/www');
const CAPB=[process.env.CAP_BRIDGE,path.join(__dirname,'../../android/node_modules/@capacitor/android/capacitor/src/main/assets/native-bridge.js')].find(f=>f&&fs.existsSync(f));
if(!CAPB){console.log("Capacitor's native-bridge.js was not found. Run npm install in android/ first, or set CAP_BRIDGE to that file.");process.exit(2)}
const fake=fs.readFileSync(__dirname+'/app-fake-android.js','utf8').replace('/*BRIDGE*/',fs.readFileSync(CAPB,'utf8'));
const T={html:'text/html',js:'text/javascript',css:'text/css',jpg:'image/jpeg',png:'image/png',svg:'image/svg+xml',woff2:'font/woff2',json:'application/json',webp:'image/webp',ico:'image/x-icon'};
const SEEN=JSON.stringify({wireup:1,rack:1,critaique:1,splice:1,world:1,wire:1,reelview:1,wind:1});
const SIZES=[[320,568],[344,882],[360,780],[384,854],[412,915],[480,1040]];
(async()=>{const srv=http.createServer((q,r)=>{const f=path.join(ROOT,decodeURIComponent(q.url.split('?')[0]));
  if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);r.end();return}
  r.writeHead(200,{'content-type':T[f.split('.').pop()]||'application/octet-stream'});fs.createReadStream(f).pipe(r)}).listen(0);
 const B='http://localhost:'+srv.address().port+'/',b=await chromium.launch();let bad=0,ran=0;
 for(const [w,h] of SIZES)for(const lights of [0,1]){ran++;const fails=[];
  const c=await b.newContext({viewport:{width:w,height:h},hasTouch:true,isMobile:true});await c.addInitScript(fake);
  await c.addInitScript(([l,seen])=>{try{localStorage.setItem('scenapse-seen',seen);if(l)localStorage.setItem('scenapse-lights','1')}catch(e){}},[lights,SEEN]);
  const p=await c.newPage();await p.goto(B+'room.html');
  await p.waitForFunction(()=>document.documentElement.classList.contains('ap-av'),null,{timeout:15000}).catch(()=>fails.push('the avatar key never came'));
  await p.waitForTimeout(1200);await p.evaluate(()=>document.querySelectorAll('.sc-hint').forEach(e=>e.remove()));
  if(!fails.length){
   const m=await p.evaluate(async()=>{const q=s=>document.querySelector(s),R=s=>q(s).getBoundingClientRect(),o=[];
    const tabs=q('.sc-tabs'),tr=R('.sc-tabs'),more=R('.sc-more'),av=R('.sc-mav'),bar=R('.ap-wire'),cs=getComputedStyle(tabs),ms=getComputedStyle(q('.sc-more'));
    const solid=v=>{const a=/rgba\(([^)]+)\)/.exec(v);return !a||parseFloat(a[1].split(',')[3])===1};
    if(!solid(cs.backgroundColor))o.push('the tab bar is see-through: '+cs.backgroundColor);
    if(cs.backdropFilter&&cs.backdropFilter!=='none')o.push('the tab bar blurs the page behind it');
    if(Math.abs(tr.left-(innerWidth-tr.right))>1.5)o.push('the tab bar is not the full width: left '+tr.left+', right '+(innerWidth-tr.right));
    if(more.top<tr.bottom&&more.bottom>tr.top)o.push('the key is still on the tab line');
    if(Math.abs(av.height-bar.height)>1||Math.abs(av.width-av.height)>1)o.push('the avatar is '+av.width+' by '+av.height+', the bar is '+bar.height+' tall');
    if(Math.abs((av.top+av.bottom)/2-(bar.top+bar.bottom)/2)>1)o.push('the avatar is not level with the bar');
    if(av.left<bar.right+4)o.push('the avatar touches the bar');if(av.right>innerWidth-8)o.push('the avatar runs off the screen');
    if(ms.backgroundColor!=='rgba(0, 0, 0, 0)'||ms.boxShadow!=='none')o.push('something is drawn round the avatar: '+ms.backgroundColor+' '+ms.boxShadow);
    if(getComputedStyle(q('.sc-mav')).backgroundColor!=='rgb(122, 20, 34)')o.push('the avatar is not velvet');
    if(!q('.sc-mav').textContent.trim())o.push('the avatar has no letter');
    const lamp=q('.rp-hang');if(lamp&&lamp.offsetWidth){const l=lamp.getBoundingClientRect();if(Math.abs((l.left+l.right)/2-(av.left+av.right)/2)>1)o.push('the lamp hangs '+((l.left+l.right)/2-(av.left+av.right)/2)+' px off the middle of the avatar')}else o.push('no pendant on the Room');
    const t=q('.ap-wt');for(const say of ['Ready to WIRE','Checking gadgets']){t.textContent=say;await new Promise(r=>setTimeout(r,200));if(t.scrollWidth>t.clientWidth+1)o.push('"'+say+'" is cut')
     else if(innerWidth>370&&getComputedStyle(q('.ap-devs')).display==='none')o.push('"'+say+'" sent the gadget icons away')}
    return o});m.forEach(x=>fails.push(x));
   await p.locator('.sc-more').tap();await p.waitForTimeout(450);
   const open=await p.evaluate(()=>{const o=[],e=document.querySelector('.sc-end'),r=e.getBoundingClientRect(),a=document.querySelector('.sc-mav').getBoundingClientRect(),s=getComputedStyle(e);
    if(s.visibility!=='visible'||+s.opacity<.99)return ['a tap on the avatar did not open the sheet'];
    if(r.top<a.bottom)o.push('the sheet covers the avatar');if(r.top>a.bottom+24)o.push('the sheet does not drop from the avatar');
    if(r.left<0||r.right>innerWidth||r.bottom>innerHeight)o.push('the sheet runs off the screen');
    if(!e.querySelector('.sc-lproj')||!e.querySelector('.sc-who'))o.push('the sheet lost the house lights or Signed in');return o});open.forEach(x=>fails.push(x));
   await p.locator('.sc-more').tap();await p.waitForTimeout(450);
   if(await p.evaluate(()=>getComputedStyle(document.querySelector('.sc-end')).visibility==='visible'))fails.push('a second tap did not put the sheet away')}
  console.log((fails.length?'FAIL':'PASS')+'  '+w+'x'+h+(lights?'-on':'')+(fails.length?'\n   '+fails.join('\n   '):''));if(fails.length)bad++;await c.close()}
 await b.close();srv.close();console.log('\n'+(ran-bad)+' of '+ran+' set-ups clean');process.exit(bad?1:0)})();
