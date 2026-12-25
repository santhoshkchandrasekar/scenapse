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
 ok(s.st&&s.st.Zt===0&&s.st.scenes>=12&&s.st.arcs===3&&/The clapping game had you/.test(s.headTxt),tag+'it opens on the whole Reel under the Main View, with every scene and three Arcs');
 // a phone tall enough keeps the top row and the cassette whole above the Reel: the page does not move
 if(w<700&&h>=780){const t=await pg.evaluate(()=>{const R=e=>e.getBoundingClientRect(),top=R(document.querySelector('.st-top')||document.querySelector('.sc-bar')),cas=R(document.querySelector('#c3d'));return{y:Math.round(scrollY),top:Math.round(top.top),cas:Math.round(cas.top),row:Math.round(top.bottom)}});
  ok(t.y<=1&&t.top>=0&&t.cas>=t.row-2,tag+'the top row and the cassette stay whole on screen (page at '+t.y+', cassette at '+t.cas+')')}
 // Play from the whole Reel goes in on the first scene
 await pg.click('#rf-play');await pg.waitForTimeout(500);s=await look(pg);ok(s.st.Zt===4&&s.st.cur===0&&s.st.playing,tag+'Play from the whole Reel moves in on the first scene');await pg.click('#rf-play');await pg.waitForTimeout(200);
 ok(lights?s.ink==='#2A0A10':s.ink==='#F3E3E0',tag+'the ink follows the lights ('+s.ink+')');
 // out to the whole Reel: the headline is the Main View; one step in is the Arc level
 await pg.evaluate(()=>window.__wind.x.us().flat.zoom(0));await pg.waitForTimeout(500);s=await look(pg);
 ok(/The clapping game had you/.test(s.headTxt),tag+'zoomed out, the headline is the Main View');
 await pg.evaluate(()=>window.__wind.x.us().flat.zoom(1));await pg.waitForTimeout(500);s=await look(pg);
 ok(/^ARC \d OF 3$/.test(s.arc)&&s.arcOn,tag+'one step in is the Arc level ('+s.arc+')');
 await pg.evaluate(()=>window.__wind.x.us().flat.zoom(4));await pg.waitForTimeout(500);const flat=await look(pg);
 // the flip: upright, and the View and the keys do not move, also while the list is scrolled
 await pg.click('#rf-list');await pg.waitForTimeout(900);let up=await look(pg);
 ok(up.flip&&up.keys,tag+'the flip turns the Reel upright and the keys stay uncovered');
 if(phone)ok(same(up.play,flat.play)&&same(up.head.slice(0,2),flat.head.slice(0,2)),tag+'upright, the View and the keys are where they were ('+flat.play+' / '+up.play+')');
 await pg.evaluate(()=>document.querySelector('#rf-vert').scrollBy(0,400));await pg.waitForTimeout(300);const sc=await look(pg);
 ok(same(sc.play,up.play)&&same(sc.head,up.head)&&sc.keys,tag+'scrolling the upright Reel moves neither the View nor the keys');
 // real fingers and the wheel: nothing moves the page under the Reel, and the list keeps the wheel to itself
 {const y0=await pg.evaluate(()=>scrollY);await pg.mouse.move(w/2,(up.head[3]+up.play[1])/2);for(let i=0;i<6;i++){await pg.mouse.wheel(0,600);await pg.waitForTimeout(60)}
  const y1=await pg.evaluate(()=>scrollY);ok(y1===y0,tag+'a wheel over the upright list does not move the page ('+(y1-y0)+')');await pg.evaluate(y=>scrollTo(0,y),y0);
  if(phone){const cdp=await c.newCDPSession(pg),tt=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts}),
   drag=async(x,ya,yb)=>{await tt('touchStart',[{x,y:ya}]);for(let i=1;i<=6;i++){await tt('touchMove',[{x,y:ya+(yb-ya)*i/6}]);await pg.waitForTimeout(20)}await tt('touchEnd',[]);await pg.waitForTimeout(300)};
   const vr=await pg.evaluate(()=>{const b=document.querySelector('#rf-vert').getBoundingClientRect();return[b.left+b.width/2,b.top+b.height*.8,b.top+b.height*.15]});
   for(let i=0;i<5;i++)await drag(vr[0],vr[1],vr[2]);await drag((up.head[0]+up.head[2])/2,up.head[3]-5,up.head[3]-150);await drag(up.play[0]-50,up.play[1]+20,up.play[1]-150);
   const a=await look(pg);ok(a.keys&&same(a.play,up.play)&&same(a.head,up.head)&&await pg.evaluate(()=>scrollY)===y0,tag+'fingers dragged on the list, the View and the keys move none of them');
   await pg.click('#rf-list');await pg.waitForTimeout(900);const g=await look(pg),sb=await pg.evaluate(()=>{const b=document.querySelector('#rf-stage').getBoundingClientRect();return[b.left+b.width/2,b.top+b.height/2]});
   await drag(sb[0],sb[1]+40,sb[1]-140);
   // two fingers apart, one above the other, then a double tap: the Reel's own zoom answers, the box is never scaled
   await pg.evaluate(()=>window.__wind.x.us().flat.zoom(1));await pg.waitForTimeout(500);
   await tt('touchStart',[{x:sb[0],y:sb[1]-10,id:1},{x:sb[0],y:sb[1]+10,id:2}]);for(let i=1;i<=6;i++){await tt('touchMove',[{x:sb[0],y:sb[1]-10-i*12,id:1},{x:sb[0],y:sb[1]+10+i*12,id:2}]);await pg.waitForTimeout(20)}await tt('touchEnd',[]);await pg.waitForTimeout(700);
   for(let i=0;i<2;i++){await tt('touchStart',[{x:sb[0],y:sb[1]}]);await tt('touchEnd',[]);await pg.waitForTimeout(90)}await pg.waitForTimeout(500);
   const z=await look(pg),box=await pg.evaluate(()=>{const e=document.querySelector('.rvbox'),t=getComputedStyle(e).transform,r=document.querySelector('.rf').getBoundingClientRect();return{t,w:Math.round(r.width)}});
   ok(z.st.Zt>1&&(box.t==='none'||/^matrix\(1, 0, 0, 1,/.test(box.t))&&box.w<=w&&z.keys&&same(z.play,g.play)&&await pg.evaluate(()=>scrollY)===y0,tag+'a finger on the tape, a pinch apart and a double tap zoom the Reel and leave the box and the page alone (zoom '+z.st.Zt+', '+box.t+')');
   await pg.evaluate(()=>window.__wind.x.us().flat.zoom(4));await pg.waitForTimeout(500)}
  else{await pg.click('#rf-list');await pg.waitForTimeout(900)}}
 // Overdub on the scene we are on
 await pg.click('#rf-dub');await pg.waitForTimeout(500);
 const inp=await pg.$('#rf-sayit');ok(!!inp,tag+'Overdub opens a field on the scene');
 if(inp){await inp.fill('Too <quiet> & tense');await pg.click('.rf .lay');await pg.waitForTimeout(400);
  const q=await pg.evaluate(()=>{const e=[...document.querySelectorAll('.rf .col.dn .quote')].find(x=>getComputedStyle(x.closest('.col')).visibility==='visible');return e?e.textContent:''});
  ok(/Too <quiet> & tense/.test(q),tag+'the words are laid on the scene, as typed ('+q.trim()+')')}
 // play and pause
 await pg.click('#rf-play');await pg.waitForTimeout(1600);s=await look(pg);ok(s.st.playing&&s.st.cur>=1,tag+'play moves along the Reel (scene '+s.st.cur+')');
 await pg.click('#rf-play');await pg.waitForTimeout(200);s=await look(pg);ok(!s.st.playing,tag+'and stops');
 // the phone's Back closes the upright Reel before it leaves the page
 if(phone){await pg.click('#rf-list');await pg.waitForTimeout(700);const used=await pg.evaluate(()=>window.ScenapseBack()),fl=(await look(pg)).flip;ok(used===true&&!fl&&/cassette/.test(pg.url()),tag+'Back turns the upright Reel flat and stays on the page');await pg.waitForTimeout(600)}
 // Spool back takes it away
 await pg.click('#open2');await pg.waitForTimeout(2600);
 const back=await pg.evaluate(()=>({rf:!!document.querySelector('.rf'),below:document.querySelector('#stage').classList.contains('rv-below'),key:document.querySelector('#open2').textContent.trim()}));
 ok(!back.rf&&!back.below&&back.key==='Unspool',tag+'Spool back winds it into the cassette again');
 await c.close()}
// once with motion on: the Reel pays out and waits whole under the Main View; Play moves in; an Arc held opens for a finger; a tap on the cassette spools it back; the second Unspool is quick
if(!ONE){const [pg,c]=await open(384,832,false,false,true);
 const key=re=>pg.waitForFunction(src=>{const o=document.querySelector('#open2');return new RegExp(src).test(o.textContent.trim())&&!o.disabled},re,{timeout:20000}).then(()=>true).catch(()=>false);
 await pg.click('#wind2');await pg.waitForFunction(()=>/Rewind/.test(document.querySelector('#wind2').textContent)&&!document.querySelector('#wind2').classList.contains('wnd-busy'),null,{timeout:30000});await key('^Unspool$');
 let t0=Date.now();await pg.click('#open2');await key('Spool back');const first=Date.now()-t0;await pg.waitForTimeout(1800);
 let s=await look(pg);ok(!!s&&s.on&&s.st.Zt===0&&s.st.Z<.05&&/The clapping game had you/.test(s.headTxt)&&s.keys,'motion: the tape pays out and the Reel waits whole under the Main View');
 await pg.click('#rf-play');await pg.waitForTimeout(2300);s=await look(pg);ok(s.st.Zt===4&&s.st.Z>3.95&&s.st.cur===0,'motion: Play moves in on the first scene (zoom '+s.st.Z.toFixed(2)+')');await pg.click('#rf-play');
 // hold the second Arc, drag along it
 const cdp=await c.newCDPSession(pg),touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y,id:1}]});
 const arc=await pg.evaluate(()=>{const r=document.querySelectorAll('#rf-segs button.arc')[1].getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2]});
 await touch('touchStart',arc[0],arc[1]);await pg.waitForTimeout(1100);
 const held=await pg.evaluate(()=>{const k=document.querySelectorAll('#rf-segs button.arc')[1],l=document.querySelector('#rf-scrub');return{wide:Math.round(k.getBoundingClientRect().width),lab:l.classList.contains('on')?l.textContent:'',cur:window.__wind.x.us().flat.state().cur}});
 const seen=new Set([held.cur]);for(let x=60;x<=330;x+=18){await touch('touchMove',x,arc[1]);await pg.waitForTimeout(60);seen.add(await pg.evaluate(()=>window.__wind.x.us().flat.state().cur))}
 await touch('touchEnd',0,0);await pg.waitForTimeout(500);
 const let_go=await pg.evaluate(()=>({wide:Math.round(document.querySelectorAll('#rf-segs button.arc')[1].getBoundingClientRect().width),lab:document.querySelector('#rf-scrub').classList.contains('on')}));
 ok(held.wide>180&&!!held.lab&&seen.size>=3&&let_go.wide<held.wide&&!let_go.lab,'motion: an Arc held on the small Reel opens out, and a finger dragged along it moves scene to scene ('+held.wide+' px wide, '+seen.size+' scenes, "'+held.lab+'")');
 // a tap on the cassette spools back at once
 t0=Date.now();await pg.tap('#c3d');const home=await key('^Unspool$'),backMs=Date.now()-t0;
 const back=await pg.evaluate(()=>({rf:!!document.querySelector('.rf'),key:document.querySelector('#open2').textContent.trim(),open:document.documentElement.classList.contains('rf-open')}));
 ok(home&&!back.rf&&!back.open&&backMs<2500,'motion: a tap on the cassette spools the Reel back at once ('+backMs+' ms)');
 await pg.waitForTimeout(500);t0=Date.now();await pg.click('#open2');await key('Spool back');const second=Date.now()-t0;
 ok(second<first*.6&&second<2500,'motion: the second Unspool is quick ('+second+' ms after '+first+' ms)');
 await pg.waitForTimeout(1500);s=await look(pg);const pos=await pg.evaluate(()=>({y:Math.round(scrollY),top:Math.round((document.querySelector('.st-top')||document.querySelector('.sc-bar')).getBoundingClientRect().top)}));
 ok(!!s&&s.on&&s.keys&&pos.y<=1&&pos.top>=0,'motion: it lands the same the second time, with the top row on screen');
 // a swipe down the page does the same
 await touch('touchStart',190,200);for(let y=200;y<=360;y+=20)await touch('touchMove',190,y);await touch('touchEnd',0,0);
 ok(await key('^Unspool$'),'motion: a swipe down the page spools it back');await c.close()}
await b.close();srv.kill();console.log(fail?fail+' failed':'all passed');process.exit(fail?1:0)})();
