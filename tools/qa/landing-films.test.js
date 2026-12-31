// The landing page's closing films inside the phone apps (LND-17). The apps do not carry the films: they come from
// the site and are kept on the phone once fetched. Against the app's www and a stand-in for the site:
//   1. the app's folder holds no film file, and the page still ends with the films when the site is there;
//   2. scrolled through, both scroll scenes draw their frames and the six strip pictures show;
//   3. with the site gone and the films kept, the page still shows them, from the phone;
//   4. with the site gone and nothing kept, the section is left off, the page ends on its credits, nothing is
//      broken, and the films join the page once the site is back.
//   node android/tools/copy-web.js web && node tools/qa/landing-films.test.js android/www
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(process.argv[2]||'android/www'),SITE=path.resolve(__dirname,'../../web');
const T={html:'text/html',js:'text/javascript',css:'text/css',jpg:'image/jpeg',png:'image/png',svg:'image/svg+xml',woff2:'font/woff2',json:'application/json',webp:'image/webp',gif:'image/gif',mp4:'video/mp4'};
function serve(root,cors,gate){return http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]);
  if(gate&&!gate.up){q.socket.destroy();return}
  if(gate){gate.asked.push(u)}
  if(cors&&u==='/api/version'){r.writeHead(200,{'content-type':'application/json','access-control-allow-origin':'*'});r.end('{}');return}
  const f=path.join(root,u);
  if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);r.end();return}
  r.writeHead(200,Object.assign({'content-type':T[f.split('.').pop()]||'application/octet-stream'},cors?{'access-control-allow-origin':'*'}:{}));fs.createReadStream(f).pipe(r)}).listen(0)}
(async()=>{
 const fails=[],say=m=>{fails.push(m)};
 const left=[];(function walk(d){for(const e of fs.readdirSync(d,{withFileTypes:true})){const f=path.join(d,e.name);if(e.isDirectory())walk(f);else if(/img[\\/]closing[\\/]/.test(f))left.push(f)}})(ROOT);
 if(left.length)say('the app folder still holds '+left.length+' film files');
 const gate={up:true,asked:[]},app=serve(ROOT),site=serve(SITE,true,gate);
 const A='http://localhost:'+app.address().port+'/',S='http://localhost:'+site.address().port;
 const b=await chromium.launch();
 async function open(c){const p=await c.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));
  await p.goto(A+'landing.html');await p.waitForTimeout(1500);
  await p.evaluate(()=>{const k=document.querySelector('.th-skip');if(k&&k.getBoundingClientRect().width)k.click()});await p.waitForTimeout(1500);return p}
 const ctx=async()=>{const c=await b.newContext({viewport:{width:384,height:832},hasTouch:true,isMobile:true});
  await c.addInitScript(s=>{try{localStorage.setItem('scenapse-app',JSON.stringify({server:s}))}catch(e){}},S);return c};
 const state=p=>p.evaluate(()=>{const h=document.getElementById('closing'),R=h&&h.shadowRoot,ft=document.querySelector('footer.credits');
  const ink=cv=>{try{const d=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data;let n=0;for(let i=0;i<d.length;i+=4003)if(d[i]+d[i+1]+d[i+2]>24)n++;return n}catch(e){return -1}};
  return {there:!!R,end:Math.round(document.documentElement.scrollHeight-(ft?ft.getBoundingClientRect().bottom+scrollY:0)),
   lead:R?ink(R.querySelector('#lead canvas')):0,fin:R?ink(R.querySelector('#fin canvas')):0,
   pics:R?[].map.call(R.querySelectorAll('#strip img'),i=>(i.naturalWidth>1?'ok':'blank')+':'+i.src.slice(0,5)):[]}});
 async function walk(p,stop){const H=await p.evaluate(()=>document.documentElement.scrollHeight);let seen={lead:0,fin:0};
  const from=await p.evaluate(()=>{const h=document.getElementById('closing');return h?h.getBoundingClientRect().top+scrollY-900:0});
  for(let y=from;y<H;y+=700){await p.evaluate(y=>scrollTo({top:y,behavior:'instant'}),y);await p.waitForTimeout(260);const s=await state(p);seen.lead=Math.max(seen.lead,s.lead);seen.fin=Math.max(seen.fin,s.fin);seen.pics=s.pics}
  return seen}
 // 1 and 2: the site is there
 let c=await ctx(),p=await open(c),s=await state(p);
 if(!s.there)say('with the site there, the films are not on the page');
 else{const w=await walk(p);await p.waitForTimeout(2500);const w2=await walk(p);
  if(Math.max(w.lead,w2.lead)<20)say('the opening scene drew nothing');if(Math.max(w.fin,w2.fin)<20)say('the last scene drew nothing');
  const pics=w2.pics||[];if(pics.length!==6||pics.some(x=>x!=='ok:blob:'))say('the strip pictures: '+pics.join(' '));
  if(!gate.asked.some(u=>u.indexOf('/img/closing/bite/')===0))say('the frames did not come from the site');}
 const kept=await p.evaluate(()=>new Promise(d=>{const q=indexedDB.open('scenapse-films');q.onsuccess=()=>{const k=q.result.transaction('tags').objectStore('tags').getAllKeys();k.onsuccess=()=>d(k.result.length)}}));
 const all=Object.keys(JSON.parse(fs.readFileSync(path.join(ROOT,'closing-films.js'),'utf8').replace(/^[^{]*/,'').replace(/;\s*$/,'')).files).length;
 if(kept!==all)say('kept '+kept+' of '+all+' film files after a full scroll');
 if(p.errs.length)say('errors with the site there: '+p.errs.join(' | '));
 // 3: site gone, films kept (same phone)
 gate.up=false;gate.asked=[];await p.close();p=await open(c);await p.waitForTimeout(7000);s=await state(p);
 if(!s.there)say('with the films kept and no internet, the films are not on the page');
 else{const w=await walk(p);await p.waitForTimeout(1500);const w2=await walk(p);
  if(Math.max(w.lead,w2.lead)<20||Math.max(w.fin,w2.fin)<20)say('kept films drew nothing with no internet');
  if((w2.pics||[]).some(x=>x!=='ok:blob:'))say('kept strip pictures: '+w2.pics.join(' '));}
 if(p.errs.length)say('errors with kept films: '+p.errs.join(' | '));
 await c.close();
 // 4: a fresh phone with no internet, then the site returns
 c=await ctx();p=await open(c);await p.waitForTimeout(7000);s=await state(p);
 if(s.there)say('with no internet and nothing kept, the films section was built anyway');
 if(s.end>140)say('with no internet the page does not end on its credits ('+s.end+' px after them)');
 const broken=await p.evaluate(()=>[].filter.call(document.images,i=>i.complete&&!i.naturalWidth&&i.getAttribute('src')).length);
 if(broken)say(broken+' broken pictures with no internet');
 if(p.errs.length)say('errors with no internet: '+p.errs.join(' | '));
 gate.up=true;await p.waitForTimeout(17000);s=await state(p);
 if(!s.there)say('the films did not join the page after the site came back');
 await c.close();await b.close();app.close();site.close();
 console.log(fails.length?'FAIL\n - '+fails.join('\n - '):'PASS landing films: from the site, kept on the phone, tidy with no internet');process.exit(fails.length?1:0)})();
