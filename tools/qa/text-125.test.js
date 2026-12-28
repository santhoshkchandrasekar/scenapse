// The phone app with the phone's text set larger. Android hands the web view the system font size and the app follows
// it up to 125% (MainActivity.applyTextZoom), so every word is a quarter wider than the screens were drawn for.
// CSS cannot see that setting, which is how these slipped through: this test is the larger-text setup for good.
// Checks, signed in on three Android sizes at 125% text: the Room's question is whole on one line and stops before
// the lamp; every link of the avatar sheet is inside the sheet; no name in the Ready to WIRE panel breaks word by
// word and each state stays in its row, its title is whole while open and a long email address stays inside it; the Cassette page's cassette starts under the Back line; in Before you watch
// no film name is shortened and the Runs lines are level; no page is wider than the screen; in the ticket's window the
// film name keeps its tails, the month is on one line and every date sits in the middle of its cell under its weekday;
// full screen, the cassette's canvas is larger than its box so a turning cassette is not cut by a rectangle, and the
// resting cassette is still fitted to the box.
// The stand-in for the setting is text-size-adjust on a top page (it does nothing inside the kept-alive frame).
// Run: node text-125.test.js <app www folder>   (needs the backend's Python packages and `npm install` in android/)
const pw=require('playwright'),{spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
const WWW=path.resolve(process.argv[2]||path.join(__dirname,'../../android/www')),PORT=8797,B='http://127.0.0.1:'+PORT;
const CAPB=process.env.CAP_BRIDGE||path.join(__dirname,'../../android/node_modules/@capacitor/android/capacitor/src/main/assets/native-bridge.js');
const fake=fs.readFileSync(path.join(__dirname,'app-fake-android.js'),'utf8').replace('/*BRIDGE*/',fs.readFileSync(CAPB,'utf8'));
const SEEN=JSON.stringify({wireup:1,rack:1,critaique:1,splice:1,world:1,wire:1,reelview:1,wind:1});
let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const J=async(p,body)=>{const r=await fetch(B+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return r.json()};
(async()=>{
const data=fs.mkdtempSync(path.join(os.tmpdir(),'sc-'));
const srv=spawn('python3',['-m','uvicorn','app:app','--port',String(PORT)],{cwd:path.join(__dirname,'../../backend'),env:Object.assign({},process.env,{SCENAPSE_DATA:data,SCENAPSE_LANDING:WWW}),stdio:'ignore'});
for(let i=0;i<80;i++){try{await fetch(B+'/api/health');break}catch(e){await new Promise(r=>setTimeout(r,300))}}
await J('/api/signup',{name:'S',watcher_name:'tx.s',email:'tx@x.io',password:'longenough'});
const phone=(await J('/api/signin',{who:'tx.s',password:'longenough',device:'phone',label:'Galaxy S'})).token;
const b=await pw.chromium.launch();
const open=async(w,h,url,samples)=>{const c=await b.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true});await c.addInitScript(fake);
 await c.addInitScript(([seen,tok,server,samples])=>{try{localStorage.setItem('scenapse-seen',seen);if(samples)localStorage.setItem('scenapse-samples','{"rack":1,"splices":1,"ask":1,"mix":1,"call":1}');
   if(!localStorage.getItem('scenapse-app'))localStorage.setItem('scenapse-app',JSON.stringify({server,token:tok,name:'S',watcher_name:'tx.s'}))}catch(e){}
  const add=()=>{const s=document.createElement('style');s.textContent='.cns-ov,.sc-hint{display:none!important}html{-webkit-text-size-adjust:125%!important;text-size-adjust:125%!important}';document.documentElement.appendChild(s)};
  if(document.documentElement)add();else new MutationObserver((m,o)=>{if(document.documentElement){o.disconnect();add()}}).observe(document,{childList:true})},[SEEN,phone,B,samples]);
 const p=await c.newPage();const s=await c.newCDPSession(p);await s.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:36,bottom:48,left:0,right:0}});
 await p.goto(B+url);await p.waitForTimeout(4000);return [c,p]};
for(const [w,h] of [[384,832],[360,780],[412,915]]){const tag=w+'x'+h+' at 125%: ';
 // the Room
 let [c,p]=await open(w,h,'/room.html',true);
 let r=await p.evaluate(()=>{const h=document.getElementById('nxq'),g=document.createRange();g.selectNodeContents(h);const rs=[...g.getClientRects()].filter(q=>q.width>1),q=g.getBoundingClientRect(),l=document.querySelector('.rp-hang'),lr=l&&l.getBoundingClientRect();
  return {text:h.textContent.replace(/\s+/g,' ').trim(),lines:new Set(rs.map(q=>Math.round(q.top))).size,right:q.right,lamp:lr&&lr.width?lr.left:innerWidth,wide:document.documentElement.scrollWidth,iw:innerWidth}});
 ok(r.lines===1,tag+'Room: "'+r.text+'" is on one line ('+r.lines+')');
 ok(r.right<=r.lamp-4,tag+'Room: the question stops before the lamp ('+Math.round(r.right)+' of '+Math.round(r.lamp)+')');
 ok(r.wide<=r.iw+1,tag+'Room: the page is no wider than the screen ('+r.wide+' on '+r.iw+')');
 // the ticket's window: a film picked, the WHEN step with the calendar
 await p.route('**/api/film-search*',q=>q.fulfill({json:{films:[{ref:'tmdb:1',title:'Avengers: Doomsday',year:2026,poster:'',places:[]}]}}));
 await p.route('**/api/film-places*',q=>q.fulfill({json:{places:{stream:[{name:'Netflix',logo:''}],rent:[],buy:[]}}}));
 await p.locator('.sw-line input').first().fill('aven');await p.waitForTimeout(900);await p.locator('.sw-opt').first().click();await p.waitForTimeout(1000);
 await p.locator('.sw-pane .sw-opt2').first().click();await p.waitForTimeout(600);await p.locator('.sw-pane .sw-pl').first().click();await p.waitForTimeout(600);
 await p.locator('.sw-st').nth(2).click().catch(()=>{});await p.waitForTimeout(500);
 if(!await p.locator('.sw-cal2').count()){await p.locator('.sw-pane [data-now="0"]').click();await p.waitForTimeout(600)}
 r=await p.evaluate(()=>{const w=document.querySelector('.sw-win'),h2=w.querySelector('.sw-hd h2'),tx=e=>{const g=document.createRange();g.selectNodeContents(e);return g.getBoundingClientRect()},mb=w.querySelector('.sw-mh b'),wd=[...w.querySelectorAll('.sw-wd')];
  const off=[...w.querySelectorAll('.sw-cal2 button')].map(b=>{const a=b.getBoundingClientRect(),t=tx(b);return Math.abs((a.left+a.right)/2-(t.left+t.right)/2)});
  const days=[...w.querySelectorAll('.sw-cal2 button')],d7=days.slice(-7).map(b=>{const t=tx(b);return (t.left+t.right)/2}),col=wd.map(e=>{const t=tx(e);return (t.left+t.right)/2});
  return {cut:h2.scrollHeight-h2.clientHeight,lines:Math.round(mb.getBoundingClientRect().height/parseFloat(getComputedStyle(mb).lineHeight)),mw:[Math.round(tx(mb).right),Math.round(w.querySelector('.sw-nav').getBoundingClientRect().left)],off:Math.max.apply(0,off),n:days.length,col:col.length,d7:d7.map(x=>Math.round(x)),wide:document.documentElement.scrollWidth,iw:innerWidth}});
 ok(r.cut<=2,tag+'ticket: the film name keeps its tails ('+r.cut+' px hidden)');
 ok(r.lines===1&&r.mw[0]<=r.mw[1]-2,tag+'ticket: the month is on one line and stops before its keys ('+r.lines+' line, ends '+r.mw[0]+' of '+r.mw[1]+')');
 ok(r.n>=28&&r.off<=1.5,tag+'ticket: every date sits in the middle of its cell (furthest off '+r.off.toFixed(1)+' px)');
 ok(r.wide<=r.iw+1,tag+'ticket: the window is no wider than the screen');
 await p.locator('.sw-x,.sw-win [aria-label="Close"]').first().click().catch(()=>p.keyboard.press('Escape'));await p.waitForTimeout(500);
 await p.locator('.sc-more').click();await p.waitForTimeout(700);
 r=await p.evaluate(()=>{const s=document.querySelector('.sc-end'),b=s.getBoundingClientRect();return [...s.querySelectorAll('.cns-m a')].filter(a=>{const q=a.getBoundingClientRect();return q.width>0&&(q.left<b.left+4||q.right>b.right-4)}).map(a=>a.textContent)});
 ok(!r.length,tag+'avatar sheet: every link is inside the sheet'+(r.length?' (outside: '+r.join(', ')+')':''));
 await p.keyboard.press('Escape');await p.reload();await p.waitForTimeout(3500);
 await p.locator('.ap-wh').click();await p.waitForTimeout(800);
 r=await p.evaluate(()=>{const o=[];document.querySelectorAll('.ap-wl li').forEach(li=>{const b=li.querySelector('.ap-nm b'),e=li.querySelector('em');if(!b)return;const lh=parseFloat(getComputedStyle(b).lineHeight)||20,q=li.getBoundingClientRect();
   if(b.getBoundingClientRect().height>lh*2.5)o.push(b.textContent+' breaks over '+Math.round(b.getBoundingClientRect().height/lh)+' lines');
   if(e&&e.getBoundingClientRect().width>0){const x=e.getBoundingClientRect();if(x.left<q.left-1||x.right>q.right+1)o.push(b.textContent+': its state leaves the row')}});return o});
 ok(!r.length,tag+'Ready to WIRE panel: names and states whole'+(r.length?' ('+r.join('; ')+')':''));
 // the panel's title is whole while it is open, and the line under Send it to my laptop keeps a long address inside the panel
 await p.route('**/api/me/send-extension',q=>q.fulfill({json:{sent:true,to:'a.viewer.with.a.long.name@example-mail.com'}}));
 await p.locator('.ap-wsend').first().click();await p.waitForTimeout(600);
 r=await p.evaluate(()=>{const tx=e=>{const g=document.createRange();g.selectNodeContents(e);return g.getBoundingClientRect()},t=document.querySelector('.ap-wt'),y=document.querySelector('.ap-wsay'),w=document.querySelector('.ap-wire').getBoundingClientRect();
  return {title:t.textContent,over:tx(t).width-t.getBoundingClientRect().width,size:parseFloat(getComputedStyle(t).fontSize),say:y.textContent.replace(/\u200B/g,''),rows:[...y.children].map(l=>{const q=tx(l);return [Math.round(q.top),Math.round(q.bottom)]}),right:Math.round(tx(y).right),edge:Math.round(w.right)}});
 ok(r.over<=.25&&r.size>=13,tag+'Ready to WIRE panel: "'+r.title+'" is whole while open, at '+r.size+' ('+r.over.toFixed(1)+' px over)');
 ok(/a\.viewer\.with\.a\.long\.name@example-mail\.com/.test(r.say)&&r.right<=r.edge-8,tag+'Ready to WIRE panel: the address is whole and inside the panel (ends '+r.right+' of '+r.edge+')');
 ok(r.rows.length===2&&r.rows[1][0]>=r.rows[0][1]-2,tag+'Ready to WIRE panel: "Open it on your laptop." starts its own line under the address ('+JSON.stringify(r.rows)+')');
 await p.locator('.ap-wh').click();await p.waitForTimeout(500);
 r=await p.evaluate(()=>{const t=document.querySelector('.ap-wt'),g=document.createRange();g.selectNodeContents(t);return g.getBoundingClientRect().width-t.getBoundingClientRect().width});
 ok(r<=.25,tag+'Ready to WIRE bar: its words are whole once closed again ('+r.toFixed(1)+' px over)');await c.close();
 // the Cassette page
 [c,p]=await open(w,h,'/cassette.html',true);
 r=await p.evaluate(()=>{const a=document.querySelector('#back span').getBoundingClientRect(),s=document.getElementById('stage').getBoundingClientRect();return [Math.round(a.bottom),Math.round(s.top)]});
 ok(r[1]>=r[0],tag+'Cassette page: the cassette starts under the Back line (line ends '+r[0]+', cassette from '+r[1]+')');
 r=await p.evaluate(()=>{const s=document.getElementById('stage'),h=document.getElementById('c3d'),a=document.querySelector('#back span').getBoundingClientRect(),e=document.elementFromPoint(a.left+a.width/2,a.top+a.height/2);
  return {k:h.offsetWidth/s.offsetWidth,pad:window.__scOpts&&window.__scOpts.pad?(1-window.__scOpts.pad.x)*h.offsetWidth/s.offsetWidth:0,back:!!(e&&e.closest('#back'))}});
 ok(r.k>=1.25,tag+'Cassette page: the canvas is larger than the cassette\'s box, so a turn is not cut ('+r.k.toFixed(2)+' times)');
 ok(Math.abs(r.pad-0.96)<0.005,tag+'Cassette page: the resting cassette is still fitted to its box ('+r.pad.toFixed(3)+')');
 ok(r.back,tag+'Cassette page: the Back line can still be pressed');
 // the Reel stays in the window on every letter, so a turn that passes side B never shows an empty window
 r=[];for(const k of ['w','e','r','w']){await p.locator('#wire [data-k="'+k+'"]').click();await p.waitForTimeout(700);
  const op=await p.evaluate(()=>{const s=document.querySelector('#c3d .s3d-slot');return s?getComputedStyle(s).opacity:'none'});if(op!=='1')r.push(k.toUpperCase()+' '+op)}
 ok(!r.length,tag+'Cassette page: the Reel is lit in the window on every letter'+(r.length?' (not on '+r.join(', ')+')':''));await c.close();
 // the Booth, Before you watch
 [c,p]=await open(w,h,'/house.html#booth',true);
 await p.evaluate(()=>{const k=[...document.querySelectorAll('#booth button')].find(x=>/Before you watch/.test(x.textContent));if(k)k.click()});await p.waitForTimeout(900);
 r=await p.evaluate(()=>{const li=[...document.querySelectorAll('#b-prog li:not(.cp-e)')].filter(l=>l.getBoundingClientRect().width>0);
  return {n:li.length,cut:li.map(l=>l.querySelector('.b-pof')).filter(f=>f&&(f.scrollWidth>f.clientWidth+1||f.scrollHeight>f.clientHeight+2)).map(f=>f.textContent),runs:[...new Set(li.map(l=>l.querySelector('.b-pom')).filter(Boolean).map(m=>Math.round(m.getBoundingClientRect().bottom)))],wide:document.documentElement.scrollWidth,iw:innerWidth}});
 if(r.n){ok(!r.cut.length,tag+'Before you watch: no film name shortened'+(r.cut.length?' ('+r.cut.join(', ')+')':''));ok(r.runs.length===1,tag+'Before you watch: the Runs lines are level ('+r.runs.join(', ')+')')}
 else console.log('NOTE '+tag+'Before you watch showed no posters (the scrolling Booth on this size)');
 ok(r.wide<=r.iw+1,tag+'Booth: the page is no wider than the screen ('+r.wide+' on '+r.iw+')');await c.close();
}
await b.close();srv.kill();console.log(fail?fail+' FAILED':'ALL PASS');process.exit(fail?1:0)})();
