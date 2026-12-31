// SpliceCast as the Couch (APP-55, BE-25): the I side of a Splice cassette.
// Against a real local server with a three-person Splice whose film has ended, two of them on phones (384 x 832):
//   - the couch opens over the page with a seat each; the one away is marked; nothing runs off the screen
//   - a question block is exactly the cassette's window; only the viewer whose turn it is can pull one down
//   - pull, then hold the cassette: the question waits on the other phone, and the turn moves on
//   - the other phone holds its cassette to answer, swipes down to send; the answer drops into the Script on both
//   - the Reel in the window is the viewer's own, lit only by a question asked to them
//   - ChitChat by typing; the Script lists every line; Done with nothing said offers no carry over
//   - "Use these as my Introspect" closes the Introspect (the REelVIEW no longer waits for ever on a Splice cassette)
// Run: node splicecast-couch.test.js [--shots] [--lights-on]   (needs the backend's Python packages; exit 0 = pass)
const pw=require('playwright'),{spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
const PORT=8823,B='http://127.0.0.1:'+PORT;let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const SHOTS=process.argv.includes('--shots'),LIGHTS=process.argv.includes('--lights-on'),OUT=process.env.SHOTS_DIR||os.tmpdir();
const J=async(p,body,tok)=>{const r=await fetch(B+p,{method:body?'POST':'GET',headers:Object.assign({'Content-Type':'application/json'},tok?{Authorization:'Bearer '+tok}:{}),body:body?JSON.stringify(body):undefined});return r.json()};
const csv=(t0,t1,bursts)=>{const rows=['epoch_ms,ax,ay,az,gx,gy,gz,rot_alpha,rot_beta,rot_gamma'];for(let t=t0,k=0;t<t1;t+=50,k++){const j=bursts.some(b=>Math.abs(t-b)<8000),a=j?2.5*Math.sin(k*1.7):.01*Math.sin(k*3.1);rows.push(t+','+a.toFixed(3)+',0.1,'+(9.8+a).toFixed(3)+',0,0,0,0,0,0')}return rows.join('\n')+'\n'};
const upload=async(tok,wid,t0,t1,bursts,take)=>{const f=new FormData();Object.entries({take,idx:0,start_ms:t0,end_ms:t1,rows:1,watch_id:wid}).forEach(([k,v])=>f.append(k,String(v)));f.append('file',new Blob([csv(t0,t1,bursts)],{type:'text/csv'}),'c.csv');return (await fetch(B+'/api/recordings',{method:'POST',headers:{Authorization:'Bearer '+tok},body:f})).status};
// the phone's recognizer, played by a script: it hears one sentence, a word at a time
const HEAR=()=>{class R{start(){const w='I knew it was coming and I still grabbed the armrest'.split(' ');let i=0;this.t=setInterval(()=>{if(i<w.length){i++;this.onresult&&this.onresult({results:[[{transcript:w.slice(0,i).join(' ')}]]})}},60)}stop(){clearInterval(this.t);setTimeout(()=>this.onend&&this.onend(),20)}}window.SpeechRecognition=R;window.webkitSpeechRecognition=R};
let srv;(async()=>{
const data=fs.mkdtempSync(path.join(os.tmpdir(),'sc-'));
srv=spawn('python3',['-m','uvicorn','app:app','--port',String(PORT)],{cwd:path.join(__dirname,'../../backend'),env:Object.assign({},process.env,{SCENAPSE_DATA:data,SCENAPSE_AI_FAKE:'1',SCENAPSE_LANDING:path.join(__dirname,'../../web')}),stdio:'ignore'});
for(let i=0;i<60;i++){try{await fetch(B+'/api/health');break}catch(e){await new Promise(r=>setTimeout(r,300))}}
const person=async(n,v)=>({web:(await J('/api/signup',{name:n,viewer_name:v,watcher_name:v,email:v+'@x.io',password:'longenough'})).token,ext:(await J('/api/signin',{who:v,password:'longenough',device:'ext'})).token,ph:(await J('/api/signin',{who:v,password:'longenough',device:'phone'})).token});
const now=Date.now(),LEN=734,t0=now-(LEN+60)*1000,end=t0+LEN*1000,at=s=>t0+s*1000;
const s=await person('S','couch.s'),m=await person('M','couch.m'),r=await person('R','couch.r');
const host=await J('/api/watches',{title:'Tears of Steel',service:'YouTube',media_s:0,wall_ms:t0},s.ext);
const sp=await J('/api/splices',{watch_id:host.id},s.ph);
const mw=(await J('/api/splices/join',{code:sp.code,consent:true},m.ph)).current_watch,rw=(await J('/api/splices/join',{code:sp.code,consent:true},r.ph)).current_watch;
for(const [w,p] of [[host,s.ph],[mw,m.ph],[rw,r.ph]])await J('/api/watches/'+w.id+'/arm',{},p);
await upload(s.ph,host.id,t0,end,[at(150),at(505),at(640)],'take-s1');await upload(m.ph,mw.id,t0,end,[at(150),at(330),at(640)],'take-m1');await upload(r.ph,rw.id,t0,end,[at(425),at(640)],'take-r1');
await J('/api/watches/'+host.id+'/events',{kind:'end',media_s:LEN,wall_ms:end},s.ext);

const b=await pw.chromium.launch();
const open=async(tok,name,wid)=>{const c=await b.newContext({viewport:{width:384,height:832},isMobile:true,hasTouch:true,colorScheme:LIGHTS?'light':'dark',deviceScaleFactor:SHOTS?2:1});const pg=await c.newPage();
 pg.on('pageerror',e=>{if(/Transition was aborted/.test(e.message))return;console.log('ERR',name,e.message);fail++});
 await pg.addInitScript(HEAR);
 await pg.addInitScript(([t,l])=>{try{sessionStorage.setItem('scenapse-web-token',t);localStorage.setItem('scenapse-split','1');localStorage.setItem('scenapse-lights',l?'1':'0')}catch(e){}
  document.addEventListener('DOMContentLoaded',()=>{const st=document.createElement('style');st.textContent='.cns-ov{display:none!important}';document.head.appendChild(st)})},[tok,LIGHTS]);
 await pg.goto(B+'/cassette.html#lw'+wid+'-introspect');await pg.waitForSelector('.sco.on',{timeout:30000});await pg.waitForSelector('canvas.sco-fr',{timeout:30000}).catch(()=>{});return pg};
const st=pg=>pg.evaluate(()=>{const q=x=>document.querySelector(x),bx=x=>{const e=q(x);if(!e)return null;const r=e.getBoundingClientRect();return{l:r.left,t:r.top,r:r.right,b:r.bottom,w:r.width,h:r.height}};
 return{foot:q('.sco-foot').textContent,wl:q('.sco-wl').textContent,wt:q('.sco-wt').textContent,cards:[...document.querySelectorAll('.sco-q:not(.own) em')].map(e=>e.textContent),mic:q('.sco').classList.contains('mic'),
  seats:[...document.querySelectorAll('.sco-seat')].map(x=>({n:x.querySelector('b').textContent,c:x.className,l:x.querySelector('small').textContent,p:x.querySelectorAll('u i.on').length,box:(()=>{const r=x.querySelector('b').getBoundingClientRect();return{l:r.left,r:r.right,t:r.top}})()})),
  script:q('.sco-script i').textContent,drop:q('.sco-drop').className,block:bx('.sco-q'),win:bx('.sco-bk'),cas:bx('.sco-cas'),bar:bx('.sco-script'),top:bx('.sco-top'),fr:q('.sco-fr').tagName,
  reel:!!q('.sco-reel svg'),lit:q('.sco-reel').innerHTML.length,sw:document.documentElement.scrollWidth,vw:innerWidth,vh:innerHeight,pageHidden:getComputedStyle(document.documentElement).overflow}});
const mid=async(pg,x)=>{const r=await pg.locator(x).first().boundingBox();return{x:r.x+r.width/2,y:r.y+r.height/2}};
const drag=async(pg,x,dx,dy,oy)=>{const c=await mid(pg,x);c.y+=oy||0;await pg.mouse.move(c.x,c.y);await pg.mouse.down();for(let i=1;i<=8;i++){await pg.mouse.move(c.x+dx*i/8,c.y+dy*i/8);await pg.waitForTimeout(15)}await pg.mouse.up()};
const hold=async(pg,ms)=>{const c=await mid(pg,'.sco-cas');await pg.mouse.move(c.x,c.y+70);await pg.mouse.down();await pg.waitForTimeout(ms)};
const until=async(pg,fn,ms)=>{for(let t=0;t<(ms||9000);t+=150){try{if(await pg.evaluate(fn))return true}catch(e){}await pg.waitForTimeout(150)}return false};
const shot=async(pg,n)=>{if(SHOTS)await pg.screenshot({path:path.join(OUT,'couch-'+n+'.png')})};

const S=await open(s.web,'S',host.id),M=await open(m.web,'M',mw.id);
await until(S,()=>[...document.querySelectorAll('.sco-seat')].filter(x=>!/away/.test(x.className)).length===2);
let a=await st(S),z=await st(M);await shot(S,'1-couch');
ok(a.seats.length===3&&a.seats.map(x=>x.n).join('')==='SMR','the couch seats all three, in the order they joined');
ok(/away/.test(a.seats[2].c)&&a.seats[2].l==='away'&&!/away/.test(a.seats[1].c),'the one who is not here is marked away, the one who is here is not');
ok(/turn/.test(a.seats[0].c)&&a.seats[0].l==='Your turn'&&z.seats[0].l==='asking','the host asks first, and the other phone says so');
ok(a.fr==='CANVAS'&&a.reel,'the cassette is the film\'s own, with the viewer\'s Reel in its window');
ok(Math.abs(a.block.w-a.win.w)<1.5&&Math.abs(a.block.h-a.win.h)<1.5&&Math.abs(a.block.l-a.win.l)<1.5,'a question block is exactly the window it lowers into ('+a.block.w.toFixed(0)+' x '+a.block.h.toFixed(0)+')');
ok(a.sw<=a.vw&&a.bar.b<=a.vh&&a.cas.r<=a.vw&&a.top.t>=0&&a.seats.every(x=>x.box.l>=0&&x.box.r<=a.vw)&&a.pageHidden==='hidden','nothing runs off the screen and the page behind does not scroll');
ok(a.cards.length>=1&&!a.cards.includes('For S')&&!z.cards.includes('For M'),'nobody holds a question about themselves');
ok(a.foot==='Pull a question down'&&z.foot==='S is next to ask','one quiet line says what to do next');

// out of turn: M pulls and nothing loads
await drag(M,'.sco-q',0,260);await M.waitForTimeout(500);z=await st(M);
ok(z.wl===''&&z.foot==='S is next to ask','a pull out of turn loads nothing');

// S pulls the question for M down and holds the cassette to ask it
const iM=a.cards.indexOf('For M');for(let i=0;i<iM;i++){await drag(S,'.sco-mid',-120,0);await S.waitForTimeout(400)}
await drag(S,'.sco-q:not(.off)',0,260);await S.waitForTimeout(500);a=await st(S);await shot(S,'2-loaded');
ok(a.wl==='For M'&&a.wt.length>8&&a.foot==='Hold the cassette to ask','the pulled block sits in the cassette\'s window');
await hold(S,900);a=await st(S);await shot(S,'3-mic');ok(a.mic,'held, the cassette turns into the mic');
await S.mouse.up();
ok(await until(S,()=>document.querySelector('.sco-wl').textContent==='M is answering'),'let go, the question is on its way: "M is answering"');
ok(await until(M,()=>document.querySelector('.sco-wl').textContent==='S asks you'),'it lands on M\'s cassette: "S asks you"');
z=await st(M);await shot(M,'4-asked');
const cast=await J('/api/splices/'+sp.id+'/cast',null,m.web);
ok(cast.incoming.length===1&&cast.turn===cast.you,'the turn has moved on to M');

// M holds to answer, checks the words, swipes down to send
const litBefore=z.lit;
await hold(M,1100);z=await st(M);ok(z.mic&&z.seats[1].l==='You','M holds the cassette and it listens');
await M.mouse.up();await M.waitForTimeout(400);z=await st(M);await shot(M,'5-words');
ok(z.wl==='Your words'&&/armrest$/.test(z.wt)&&z.foot==='Swipe down to send','the words are shown before they go');
await drag(M,'.sco-cas',0,80,70);
ok(await until(M,()=>document.querySelector('.sco-foot').textContent==='You answered',3000),'sent: "You answered"');
ok(await until(M,()=>document.querySelector('.sco-foot').textContent==='Saved to script',4000)&&(await st(M)).script==='1','it drops into the Script, which counts it on landing');
ok(await until(S,()=>/on/.test(document.querySelector('.sco-drop').className)&&document.querySelector('.sco-foot').textContent==='M answered',6000),'S sees the answer come out of the window: "M answered"');
await shot(S,'6-answer');
ok(await until(S,()=>document.querySelector('.sco-script i').textContent==='1'&&document.querySelector('.sco-drop').className==='sco-drop',6000),'and drop into the Script, leaving the window clear');
z=await st(M);ok(z.seats[1].p===1,'M\'s seat shows one answer');
await M.waitForTimeout(4500);
ok((await M.evaluate(()=>document.querySelector('.sco-reel').textContent)).includes('armrest')||(await st(M)).lit!==litBefore,'M\'s answer is on M\'s own Reel');
ok(!(await S.evaluate(()=>document.querySelector('.sco-reel').textContent)).includes('armrest'),'and not on S\'s');

// ChitChat by typing, the Script, Done
await S.locator('.sco-sw').click();await S.waitForTimeout(300);const c=await mid(S,'.sco-cas');await S.mouse.click(c.x,c.y+70);await S.waitForTimeout(300);
await S.keyboard.type('That ending was kind.');await S.keyboard.press('Enter');
ok(await until(S,()=>document.querySelectorAll('.sco-cl').length===1),'a ChitChat line, typed, is on the couch');await shot(S,'7-chitchat');
await S.locator('.sco-sw').click();await S.locator('.sco-script').click();await S.waitForTimeout(500);
const lines=await S.evaluate(()=>[...document.querySelectorAll('.sco-sheet .sco-ln')].map(x=>x.querySelector('i').textContent));await shot(S,'8-script');
ok(lines.length===2&&lines[0]==='(asked by you)'&&lines[1]==='(ChitChat)','the Script holds both lines, each with where it came from');
await S.locator('.sco-shx').click();
await M.locator('.sco-done').click();await M.waitForTimeout(300);await shot(M,'9-done');
ok((await M.evaluate(()=>[...document.querySelectorAll('.sco-opt b')].map(x=>x.textContent).join('|')))==='Use these as my Introspect|Introspect on my own','Done offers both ways on');
await M.locator('.sco-opt[data-k=carry]').click();
ok(await until(M,()=>!document.querySelector('.sco.on')&&/retrospect/.test(location.hash),8000),'"Use these as my Introspect" closes the couch and turns to Retrospect');
await M.waitForTimeout(1500);const rv=await M.evaluate(()=>(document.body||document.documentElement).innerText||'');await shot(M,'10-reelview');
ok(!/Complete Introspect/i.test(rv),'the Retrospect side no longer asks for an Introspect');
// a third who has said nothing has nothing to carry
const R=await open(r.web,'R',rw.id);await R.locator('.sco-done').click();await R.waitForTimeout(300);
ok((await R.evaluate(()=>document.querySelector('.sco-none b').textContent+'|'+[...document.querySelectorAll('.sco-opt b')].map(x=>x.textContent).join('|')))==='Nothing to carry over|Back to the couch|Introspect on my own','with nothing said, Done says so and offers the couch or a solo Introspect');
await shot(R,'11-nothing');

await b.close();srv.kill();
console.log(fail?fail+' FAILED':'all passed');process.exit(fail?1:0);
})().catch(e=>{console.error(e);try{srv&&srv.kill()}catch(x){}process.exit(1)});
