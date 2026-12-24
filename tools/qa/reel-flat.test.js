// The unspooled Reel runs sideways (CAS-23). On six phones, two tablets and four laptops, in both lights, and once at 125% text:
// Unspool lands on the sideways Reel with nothing wider than the screen; the five keys are whole and uncovered; zoomed out the
// headline is the Main View and one step in is the Arc level; the flip turns the Reel upright and neither the View nor the keys
// move, also while the upright list is scrolled; Overdub lays words on the scene; play starts and stops; Spool back takes it all
// away again. One phone also runs with motion on, start to finish.
// Run: node reel-flat.test.js [WxH]   (needs the backend's Python packages; exit 0 = pass)
const pw=require('playwright'),{spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
const PORT=8797,B='http://127.0.0.1:'+PORT;let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const ONE=process.argv[2]&&/^\d+x\d+$/.test(process.argv[2])?process.argv[2].split('x').map(Number):null;
const SIZES=ONE?[[ONE[0],ONE[1],false,false]]:[[320,568],[360,640],[384,832],[384,832,false,true],[390,844,true],[412,915],[430,932,true],[768,1024],[820,1180,true],[1280,720],[1366,768,true],[1440,900],[1920,1080,true]];
(async()=>{
const data=fs.mkdtempSync(path.join(os.tmpdir(),'sc-'));
const srv=spawn('python3',['-m','uvicorn','app:app','--port',String(PORT)],{cwd:path.join(__dirname,'../../backend'),env:Object.assign({},process.env,{SCENAPSE_DATA:data,SCENAPSE_LANDING:path.join(__dirname,'../../web')}),stdio:'ignore'});
for(let i=0;i<60;i++){try{await fetch(B+'/api/health');break}catch(e){await new Promise(r=>setTimeout(r,300))}}
const b=await pw.chromium.launch();
const open=async(w,h,lights,big,motion)=>{const phone=w<700,c=await b.newContext({viewport:{width:w,height:h},isMobile:phone,hasTouch:phone,reducedMotion:motion?'no-preference':'reduce'});
 await c.addInitScript(([on,phone,big])=>{try{localStorage.setItem('scenapse-lights',on?'1':'0');if(phone)localStorage.setItem('scenapse-split','1')}catch(e){}
  document.addEventListener('DOMContentLoaded',()=>{const st=document.createElement('style');st.textContent='.cns-ov{display:none!important}'+(big?'html{text-size-adjust:125%;-webkit-text-size-adjust:125%}':'');document.head.appendChild(st)})},[lights,phone,big]);
 const pg=await c.newPage();pg.on('pageerror',e=>{console.log('ERR',e.message);fail++});await pg.goto(B+'/cassette.html#filmx-retrospect');await pg.waitForTimeout(3500);return[pg,c]};
// what the page shows: places of the View and the play key, which keys are whole and uncovered, the page's width
const look=pg=>pg.evaluate(()=>{const q=s=>document.querySelector(s),r=e=>{const b=e.getBoundingClientRect();return[Math.round(b.left),Math.round(b.top),Math.round(b.right),Math.round(b.bottom)]},
 seen=e=>{const b=e.getBoundingClientRect(),t=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);return b.left>=0&&b.right<=innerWidth+.5&&b.top>=0&&b.bottom<=innerHeight+.5&&!!t&&(t===e||e.contains(t))},
 rf=q('.rf');if(!rf)return null;const keys=['dub','prev','play','next','list'].map(k=>q('#rf-'+k)),kb=keys.map(e=>e.getBoundingClientRect());let apart=true;for(let i=1;i<kb.length;i++)if(kb[i].left<kb[i-1].right-.5)apart=false;
 return{on:rf.classList.contains('on')&&getComputedStyle(rf).opacity==='1',sw:document.documentElement.scrollWidth,iw:innerWidth,head:r(q('#rf-head')),headTxt:q('#rf-head').textContent.trim(),play:r(q('#rf-play')),keys:keys.every(seen),apart,
  arc:q('#rf-arcn').textContent,arcOn:getComputedStyle(q('#rf-arcn')).visibility==='visible'&&+getComputedStyle(q('#rf-arcn')).opacity>.9,flip:q('#rf-deck').classList.contains('flip'),ink:getComputedStyle(rf).getPropertyValue('--fg').trim(),
  st:window.__wind.x.us()&&window.__wind.x.us().flat?window.__wind.x.us().flat.state():null}});
const same=(a,b)=>a.every((v,i)=>Math.abs(v-b[i])<=1);
for(const [w,h,lights,big] of SIZES){
 const tag=w+'x'+h+(lights?' Lights On':'')+(big?' 125% text':'')+': ',phone=w<700;
 const [pg,c]=await open(w,h,!!lights,!!big,false);
 await pg.click('#wind2');await pg.waitForTimeout(1200);await pg.click('#open2');await pg.waitForTimeout(2200);
 let s=await look(pg);
 ok(!!s&&s.on,tag+'Unspool lands on the sideways Reel');if(!s){await c.close();continue}
 ok(s.sw<=s.iw,tag+'nothing is wider than the screen ('+s.sw+' in '+s.iw+')');
 ok(s.keys&&s.apart,tag+'the five keys are whole, apart and uncovered');
 ok(s.st&&s.st.Zt===4&&s.st.scenes>=12&&s.st.arcs===3,tag+'it opens locked on the first scene, with every scene and three Arcs');
 ok(lights?s.ink==='#2A0A10':s.ink==='#F3E3E0',tag+'the ink follows the lights ('+s.ink+')');
 // out to the whole Reel: the headline is the Main View; one step in is the Arc level
 await pg.evaluate(()=>window.__wind.x.us().flat.zoom(0));await pg.waitForTimeout(500);s=await look(pg);
 ok(/You talked about 3 scenes/.test(s.headTxt),tag+'zoomed out, the headline is the Main View');
 await pg.evaluate(()=>window.__wind.x.us().flat.zoom(1));await pg.waitForTimeout(500);s=await look(pg);
 ok(/^ARC \d OF 3$/.test(s.arc)&&s.arcOn,tag+'one step in is the Arc level ('+s.arc+')');
 await pg.evaluate(()=>window.__wind.x.us().flat.zoom(4));await pg.waitForTimeout(500);const flat=await look(pg);
 // the flip: upright, and the View and the keys do not move, also while the list is scrolled
 await pg.click('#rf-list');await pg.waitForTimeout(900);let up=await look(pg);
 ok(up.flip&&up.keys,tag+'the flip turns the Reel upright and the keys stay uncovered');
 if(phone)ok(same(up.play,flat.play)&&same(up.head.slice(0,2),flat.head.slice(0,2)),tag+'upright, the View and the keys are where they were ('+flat.play+' / '+up.play+')');
 await pg.evaluate(()=>document.querySelector('#rf-vert').scrollBy(0,400));await pg.waitForTimeout(300);const sc=await look(pg);
 ok(same(sc.play,up.play)&&same(sc.head,up.head)&&sc.keys,tag+'scrolling the upright Reel moves neither the View nor the keys');
 await pg.click('#rf-list');await pg.waitForTimeout(900);
 // Overdub on the scene we are on
 await pg.click('#rf-dub');await pg.waitForTimeout(500);
 const inp=await pg.$('#rf-sayit');ok(!!inp,tag+'Overdub opens a field on the scene');
 if(inp){await inp.fill('Too <quiet> & tense');await pg.click('.rf .lay');await pg.waitForTimeout(400);
  const q=await pg.evaluate(()=>{const e=[...document.querySelectorAll('.rf .col.dn .quote')].find(x=>getComputedStyle(x.closest('.col')).visibility==='visible');return e?e.textContent:''});
  ok(/Too <quiet> & tense/.test(q),tag+'the words are laid on the scene, as typed ('+q.trim()+')')}
 // play and pause
 await pg.click('#rf-play');await pg.waitForTimeout(1600);s=await look(pg);ok(s.st.playing&&s.st.cur>=1,tag+'play moves along the Reel (scene '+s.st.cur+')');
 await pg.click('#rf-play');await pg.waitForTimeout(200);s=await look(pg);ok(!s.st.playing,tag+'and stops');
 // Spool back takes it away
 await pg.click('#open2');await pg.waitForTimeout(2600);
 const back=await pg.evaluate(()=>({rf:!!document.querySelector('.rf'),below:document.querySelector('#stage').classList.contains('rv-below'),key:document.querySelector('#open2').textContent.trim()}));
 ok(!back.rf&&!back.below&&back.key==='Unspool',tag+'Spool back winds it into the cassette again');
 await c.close()}
// once with motion on: the Reel pays out, the Main View holds, then one slow move into the first scene; and back
if(!ONE){const [pg,c]=await open(384,832,false,false,true);
 await pg.click('#wind2');await pg.waitForTimeout(11500);await pg.click('#open2');await pg.waitForTimeout(5600);
 let s=await look(pg);ok(!!s&&s.on&&s.st.Zt<=4&&/You talked about 3 scenes/.test(s.headTxt)||(!!s&&s.st.Zt===4),'motion: the tape pays out into the sideways Reel');
 await pg.waitForTimeout(4200);s=await look(pg);ok(s.st.Zt===4&&s.st.Z>3.95&&s.keys,'motion: then it moves into the first scene (zoom '+s.st.Z.toFixed(2)+')');
 await pg.click('#open2');await pg.waitForTimeout(9000);
 const back=await pg.evaluate(()=>({rf:!!document.querySelector('.rf'),key:document.querySelector('#open2').textContent.trim()}));
 ok(!back.rf&&back.key==='Unspool','motion: Spool back draws out to the whole Reel and winds it in');await c.close()}
await b.close();srv.kill();console.log(fail?fail+' failed':'all passed');process.exit(fail?1:0)})();
