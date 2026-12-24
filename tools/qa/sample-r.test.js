// A sample cassette with no REelVIEW says so in R and points at the one that has it (CAS-05). The card under the
// cassette held only a Sample mark, which the page hides, so it stood empty on every sample but The Conjuring.
// Checks, on a phone, a phone with larger text and a laptop, in both lights: each such sample's R card shows its one
// line and the button to The Conjuring, whole, on screen and clear of the share button; The Conjuring keeps its REelVIEW.
// Run: node sample-r.test.js   (needs the backend's Python packages; exit 0 = pass)
const pw=require('playwright'),{spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
const PORT=8807,B='http://127.0.0.1:'+PORT;let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
(async()=>{
const data=fs.mkdtempSync(path.join(os.tmpdir(),'sc-'));
const srv=spawn('python3',['-m','uvicorn','app:app','--port',String(PORT)],{cwd:path.join(__dirname,'../../backend'),env:Object.assign({},process.env,{SCENAPSE_DATA:data,SCENAPSE_LANDING:path.join(__dirname,'../../web')}),stdio:'ignore'});
for(let i=0;i<60;i++){try{await fetch(B+'/api/health');break}catch(e){await new Promise(r=>setTimeout(r,300))}}
const b=await pw.chromium.launch();
const SAMPLES=['rockon','whiplash','lalaland','almost','singstreet','llewyn'];
for(const [w,h,phone,big] of [[390,844,true,false],[384,832,true,true],[1366,900,false,false]]){
 for(const lights of [true,false]){
  const tag=(phone?(big?'phone, larger text':'phone'):'laptop')+', Lights '+(lights?'On':'Off')+': ';
  const c=await b.newContext({viewport:{width:w,height:h},isMobile:phone,hasTouch:phone});
  await c.addInitScript(([l,big])=>{try{localStorage.setItem('scenapse-lights',l?'1':'0')}catch(e){}
   document.addEventListener('DOMContentLoaded',()=>{const st=document.createElement('style');st.textContent='.cns-ov{display:none!important}'+(big?'html{font-size:125%}':'');document.head.appendChild(st)})},[lights,big]);
  // all six in Lights On; in Lights Off the first alone stands for the rest, to keep the run short
  const ids=lights?SAMPLES:SAMPLES.slice(0,1);
  for(const id of ids){
   const pg=await c.newPage();pg.on('pageerror',e=>{console.log('ERR',e.message);fail++});
   await pg.goto(B+'/cassette.html#'+id+'-retrospect');await pg.waitForSelector('#card .na-r',{timeout:8000}).catch(()=>{});await pg.waitForTimeout(1200);
   const r=await pg.evaluate(()=>{const box=e=>{if(!e)return null;const r=e.getBoundingClientRect();let v=r.width>0&&r.height>0;for(let p=e;p&&v;p=p.parentElement){const cs=getComputedStyle(p);if(cs.display==='none'||cs.visibility==='hidden')v=false}return v?{l:r.left,t:r.top,r:r.right,b:r.bottom}:null};
    const p=document.querySelector('#card .na-r p'),a=document.querySelector('#card .na-r a'),card=document.querySelector('#card'),sk=document.querySelector('#card .sc-shk');
    const rg=p?document.createRange():null;if(rg)rg.selectNodeContents(p);const tr=rg?rg.getBoundingClientRect():null;
    return{line:p?p.textContent:'',p:box(p),text:tr&&{l:tr.left,t:tr.top,r:tr.right,b:tr.bottom},a:box(a),href:a?a.getAttribute('href'):'',card:box(card),share:sk&&!sk.hidden?box(sk):null,vw:innerWidth,sw:document.documentElement.scrollWidth,title:document.querySelector('#title').textContent}});
   ok(!!r.p&&r.line===r.title+' has no REelVIEW here.',tag+id+': the card says "'+r.line+'"');
   ok(!!r.a&&/^cassette\.html#filmx-retrospect$/.test(r.href),tag+id+': with the button to The Conjuring');
   const inside=x=>x&&r.card&&x.l>=r.card.l-0.5&&x.r<=r.card.r+0.5&&x.l>=0&&x.r<=r.vw+0.5;
   ok(inside(r.text)&&inside(r.a)&&r.sw<=r.vw+1,tag+id+': line and button whole, inside the card, page no wider than the screen');
   const s=r.share,t=r.text,hit=s&&t&&!(t.r<=s.l||t.l>=s.r||t.b<=s.t||t.t>=s.b);
   ok(!hit,tag+id+': the line is clear of the share button');
   await pg.close()}
  if(lights){const pg=await c.newPage();await pg.goto(B+'/cassette.html#filmx-retrospect');await pg.waitForTimeout(4200);
   ok(await pg.evaluate(()=>!document.querySelector('#card .na-r')&&!!document.querySelector('#card #rv-chapter')&&/\S/.test(document.querySelector('#card').textContent)),tag+'The Conjuring keeps its REelVIEW');await pg.close()}
  await c.close()}}
await b.close();srv.kill();
console.log(fail?fail+' FAILED':'ALL PASS');process.exit(fail?1:0)})();
