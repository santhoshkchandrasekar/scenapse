// The Reel's keys, W I R E and the Reel itself must always agree (CAS-23). His report, Dec 25: after Unspool, some play, another tab and
// back to R there was no Unspool key and W I R E stayed narrow, also in full screen. This walks the Cassette page the way a hand does:
//   1. his own path, tap for tap;
//   2. every action from every resting state (at rest, wound, unspooled, playing, upright, full screen at rest, full screen wound);
//   3. the same actions pressed in the middle of each move (wind, unspool, spool back, rewind, full screen up and down), a first visit
//      with the long wind and Speed up, reduced motion, and the sample frame on the landing page;
//   4. long random walks from numbered seeds, some taps landing mid move.
// After every step that is given time to finish, one set of rules is checked: the right keys are there and can be pressed, W I R E has
// the right width, nothing is left busy, locked, covered or wider than the screen, and no tab but R shows anything of the Reel.
// Run: node reel-walk.test.js [quick] [WxH] [seeds=N] [steps=N] [seed=N] [real] [lights] [big] [first] [calm] [laptop]
//   quick = his phone with the flat stand-in cassette, as the pipeline runs it; real = the WebGL cassette (slow without a GPU).
//   A failure prints the seed and the last taps; "seed=N" replays that walk alone. Exit 0 = pass.
const pw=require('playwright'),{spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
const ARG=process.argv.slice(2),has=k=>ARG.includes(k),num=(k,d)=>{const a=ARG.find(x=>x.startsWith(k+'='));return a?+a.split('=')[1]:d};
const QUICK=has('quick'),SIZE=(ARG.find(x=>/^\d+x\d+$/.test(x))||(has('laptop')?'1366x768':'384x832')).split('x').map(Number),W=SIZE[0],H=SIZE[1],PHONE=W<700;
const SEEDS=num('seeds',QUICK?4:8),STEPS=num('steps',QUICK?45:70),ONE=num('seed',0),REAL=has('real')&&!QUICK;
const PORT=num('port',8798),B='http://127.0.0.1:'+PORT,URL=B+'/cassette.html#filmx-retrospect';let fail=0,passed=0;
(async()=>{
const data=fs.mkdtempSync(path.join(os.tmpdir(),'sc-'));
const srv=spawn('python3',['-m','uvicorn','app:app','--port',String(PORT)],{cwd:path.join(__dirname,'../../backend'),env:Object.assign({},process.env,{SCENAPSE_DATA:data,SCENAPSE_LANDING:path.join(__dirname,'../../web')}),stdio:'ignore'});
for(let i=0;i<60;i++){try{await fetch(B+'/api/health');break}catch(e){await new Promise(r=>setTimeout(r,300))}}
const b=await pw.chromium.launch();
const open=async o=>{o=o||{};const c=await b.newContext({viewport:{width:W,height:H},isMobile:PHONE,hasTouch:PHONE,reducedMotion:o.calm?'reduce':'no-preference'});
 await c.addInitScript(([on,phone,big,second])=>{try{localStorage.setItem('scenapse-lights',on?'1':'0');if(phone)localStorage.setItem('scenapse-split','1');localStorage.setItem('scenapse-turned','1');if(second&&!sessionStorage.getItem('__w')){localStorage.setItem('scenapse-wound',JSON.stringify({filmx:7,embed:7}));sessionStorage.setItem('__w','1')}}catch(e){}
  document.addEventListener('DOMContentLoaded',()=>{const st=document.createElement('style');st.textContent='.cns-ov{display:none!important}'+(big?'html{text-size-adjust:125%;-webkit-text-size-adjust:125%}':'');document.head.appendChild(st)})},[has('lights'),PHONE,has('big'),!has('first')&&!o.first]);
 if(!REAL)await c.route('**/cassette3d.js',r=>r.abort());       /* the page falls back to its flat stand-in cassette: same keys, same states, no WebGL */
 const pg=await c.newPage();pg.errs=[];pg.on('pageerror',e=>{if(!/ViewTransition|Transition was aborted/.test(e.message))pg.errs.push(e.message)});pg.trail=[];pg.cdp=await c.newCDPSession(pg);
 await pg.goto(o.url||URL);await pg.waitForTimeout(REAL?3500:1800);return pg};
// ---- what the page shows
const snap=pg=>pg.evaluate(()=>{const q=s=>document.querySelector(s),h=document.documentElement,R=e=>e?e.getBoundingClientRect():null,
 vis=e=>{if(!e)return false;const b=R(e);return !!b.width&&!!b.height&&e.checkVisibility({opacityProperty:true,visibilityProperty:true})},
 hit=e=>{if(!vis(e))return false;const b=R(e);if(b.left<-1||b.right>innerWidth+1||b.top<-1||b.bottom>innerHeight+1)return false;const t=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);return !!t&&(t===e||e.contains(t))},
 X=(a,b)=>!!(a&&b&&a.width&&b.width&&a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1),
 w=q('#wind2'),o=q('#open2'),st=q('#stage'),wire=q('#wire'),rf=q('.rf'),a=q('#card .rvx-acts'),c3=q('#c3d'),box=q('.rvbox'),f=q('#fast2'),cm=q('#cm');
 if(!st||!wire)return null;
 const key=e=>e?{t:e.textContent.trim(),vis:vis(e),hit:hit(e),stuck:e.disabled||e.classList.contains('wnd-busy')}:{t:'',vis:false,hit:false,stuck:false};
 return{side:q('#cas').getAttribute('data-side'),lit:(q('#wire button[aria-current="true"]')||{dataset:{}}).dataset.k||null,stage:st.className.split(/\s+/).filter(x=>/^rv-/.test(x)).sort().join(' '),
  html:h.className.split(/\s+/).filter(x=>/^(rf-|imm)/.test(x)).sort().join(' '),hold:!!window.__rfHold,wind:key(w),open:key(o),fast:vis(f),
  wireW:Math.round(R(wire).width),wireHit:[...wire.querySelectorAll('button')].every(hit),rfOn:!!rf&&rf.classList.contains('on'),rfKeys:['dub','prev','play','next','list'].every(k=>hit(q('#rf-'+k))),typing:!!q('.rf.rf-typing'),
  sy:Math.round(scrollY),over:X(R(w),R(wire))||X(R(o),R(wire))||X(R(w),R(o))||X(R(f),R(o))||X(R(f),R(w)),sw:h.scrollWidth,iw:innerWidth,none:!!q('#card .rv-none'),embed:h.classList.contains('embed'),
  actsAt:a?(a.style.left||'')+(a.style.top||''):'',c3:c3?(c3.style.transform||'')+(c3.style.height||''):'',ghost:!!q('.rvw-ghost'),box:!!box&&box.classList.contains('on'),menu:!!cm&&cm.getAttribute('aria-expanded')==='true',xp:hit(q('#xp')),dn:hit(q('#dn')),
  moving:document.getAnimations().filter(n=>n.playState==='running'&&n.effect&&n.effect.getTiming().iterations!==Infinity&&n.effect.target&&!n.effect.target.closest('.rf')).length}});
const settle=async pg=>{let last='',same=0,s=null;const t0=Date.now();while(Date.now()-t0<(has('first')?45000:REAL?22000:14000))       /* a first wind plays the whole film through */{await pg.waitForTimeout(REAL?250:140);s=await snap(pg);if(!s)return null;const j=JSON.stringify(s);if(!s.wind.stuck&&!s.open.stuck&&!s.moving&&j===last){if(++same>=2)return s}else same=0;last=j}return s};
// ---- the rules. want (optional) is what the step should have led to: {reel:'rest'|'wound'|'out', imm:true|false, side:'r'}
const rules=async(pg,tag,want)=>{const s=await settle(pg);if(!s){return null}const reel=/rv-below/.test(s.stage)?'out':/rv-in/.test(s.stage)?'wound':'rest',imm=/(^| )imm( |$)/.test(s.html),immk=/immk-on/.test(s.html),bad=[],E=(c,m)=>{if(!c)bad.push(m)};
 pg.errs.splice(0).forEach(m=>bad.push('page error: '+m));
 E(s.sw<=s.iw,'the page is wider than the screen ('+s.sw+' in '+s.iw+')');E(!s.wind.stuck,'the Wind key is left busy');E(!s.open.stuck,'the Unspool key is left busy');E(!s.fast,'Speed up is left showing');E(!s.over,'keys lie over each other or over W I R E');
 E(s.lit===s.side||(imm&&s.lit===null),'the lit W I R E key ('+s.lit+') is not the open tab ('+s.side+')');
 if(!s.embed&&!s.none){
  if(reel!=='out'){E(!/rf-open/.test(s.html),'the foot row is left on');E(!s.hold,'the foot row is still held');E(!/rf-lock/.test(s.html),'the page is left locked');E(!s.rfOn,'the sideways Reel is left on');E(!/rv-(out|up|keep)/.test(s.stage),'the cassette keeps an unspooled class ('+s.stage+')');
   if(PHONE)E(s.wireW>s.iw*.8,'W I R E is narrow ('+s.wireW+')');E(!s.c3,'the cassette keeps a move or a height ('+s.c3+')');E(!s.ghost,'bare hubs are left in the window');E(!s.box,'the Reel is left out of the cassette');
   if(!s.typing&&!s.menu)E(s.wireHit,'a W I R E key is covered or off screen')}
  const keysHere=s.side==='r'&&(!imm||immk);
  if(reel==='rest'&&keysHere){E(s.wind.t==='Wind up'&&s.wind.hit,'Wind up is missing or covered');E(!s.open.vis,'Unspool shows at rest')}
  if(reel==='wound'){E(s.side==='r','wound away from R');E(s.wind.t==='Rewind'&&s.wind.hit,'Rewind is missing or covered');E(s.open.t==='Unspool'&&s.open.hit,'Unspool is missing or covered')}
  if(reel==='out'){E(s.side==='r','unspooled away from R');E(!imm,'unspooled in full screen');E(s.open.t==='Spool back'&&(s.open.hit||s.typing||(!PHONE&&s.open.vis)),'Spool back is missing or covered')       /* on a laptop it is in the page under the Reel, a scroll away on a short window */;E(s.rfOn,'the sideways Reel is not on');E(s.hold,'the foot row is not held');
   if(PHONE){E(/rf-open/.test(s.html),'the foot row is not formed');E(s.wireW<s.iw*.7,'W I R E is not narrowed beside Spool back ('+s.wireW+')')}if(!s.typing)E(s.rfKeys,'one of the Reel\'s five keys is covered')}
  if(s.side!=='r'&&!immk)E(!s.wind.vis&&!s.open.vis,'the Reel\'s keys show on another tab');
  if(PHONE){if(imm){E(s.dn,'full screen has no way down');if(s.side==='r')E(immk&&s.wind.hit,'full screen on R has no key row')}else{E(!immk,'the full screen key row is left on');E(!s.actsAt,'the key row keeps its full screen place');if(reel!=='out'&&!s.menu&&s.sy<2)E(s.xp,'the full screen key is covered')}}
  else E(!imm&&!/rf-open/.test(s.html),'a laptop took a phone state')}
 if(want){if(want.reel)E(reel===want.reel,'expected the Reel '+want.reel+', found '+reel);if(want.imm!=null)E(imm===want.imm,'expected full screen '+(want.imm?'on':'off'));if(want.side)E(s.side===want.side,'expected tab '+want.side+', found '+s.side)}
 if(bad.length){fail++;console.log('FAIL '+tag+': '+bad.join('; ')+'\n     last taps: '+pg.trail.slice(-12).join(' > '))}else passed++;
 return{reel,imm,side:s.side}};
// ---- a hand
const mid=(pg,sel)=>pg.evaluate(s=>{const e=document.querySelector(s);if(!e)return null;const b=e.getBoundingClientRect();return b.width&&b.height&&getComputedStyle(e).visibility!=='hidden'?[b.left+b.width/2,b.top+b.height/2]:null},sel);
const at=async(pg,x,y)=>{if(x<0||y<0||x>W||y>H)return false;PHONE?await pg.touchscreen.tap(x,y):await pg.mouse.click(x,y);return true};
const tap=async(pg,sel)=>{const p=await mid(pg,sel);return p?at(pg,p[0],p[1]):false};
const ACT={
 W:pg=>tap(pg,'#wire button[data-k="w"]'),I:pg=>tap(pg,'#wire button[data-k="i"]'),R:pg=>tap(pg,'#wire button[data-k="r"]'),E:pg=>tap(pg,'#wire button[data-k="e"]'),
 wind:pg=>tap(pg,'#wind2'),open:pg=>tap(pg,'#open2'),fast:pg=>tap(pg,'#fast2'),play:pg=>tap(pg,'#rf-play'),next:pg=>tap(pg,'#rf-next'),prev:pg=>tap(pg,'#rf-prev'),flip:pg=>tap(pg,'#rf-list'),dub:pg=>tap(pg,'#rf-dub'),
 scene:async(pg,r)=>{const p=await pg.evaluate(()=>{const e=document.querySelector('#rf-stage');if(!e)return null;const b=e.getBoundingClientRect();return b.width?[b.left,b.top,b.width,b.height]:null});return p?at(pg,p[0]+p[2]*(.1+.8*(r==null?.5:r)),p[1]+p[3]*.5):false},
 zoom:(pg,r)=>pg.evaluate(z=>{const x=window.__wind&&window.__wind.x,u=x&&x.us&&x.us();if(u&&u.flat&&u.T>=u.TT){u.flat.zoom(z);return true}return false},Math.floor((r==null?.5:r)*5)),
 type:async pg=>{if(!await pg.evaluate(()=>{const a=document.activeElement;return !!a&&/INPUT|TEXTAREA/.test(a.tagName)}))return false;await pg.keyboard.type('ok');await pg.keyboard.press('Enter');return true},
 expand:pg=>tap(pg,'#xp'),down:pg=>tap(pg,'#dn'),cassette:pg=>tap(pg,'#c3d'),
 menu:async pg=>{if(!await tap(pg,'#cm'))return false;await pg.waitForTimeout(350);await pg.keyboard.press('Escape');await pg.waitForTimeout(200);if(await pg.evaluate(()=>document.querySelector('#cm').getAttribute('aria-expanded')==='true'))await tap(pg,'#cm');return true},
 away:async pg=>{await pg.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>'hidden'});document.dispatchEvent(new Event('visibilitychange'))});await pg.waitForTimeout(250);await pg.evaluate(()=>{delete document.hidden;delete document.visibilityState;document.dispatchEvent(new Event('visibilitychange'))});return true},
 turn:async pg=>{await pg.setViewportSize({width:H,height:W});await pg.waitForTimeout(500);await pg.setViewportSize({width:W,height:H});return true},
 swipe:async pg=>{if(!PHONE)return false;const t=(type,pts)=>pg.cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts}),x=W/2,y=H*.25;await t('touchStart',[{x,y}]);for(let i=1;i<=5;i++)await t('touchMove',[{x,y:y+i*30}]);await t('touchEnd',[]);return true},
 wheel:async(pg,r)=>{await pg.mouse.move(W/2,H/2);await pg.mouse.wheel(0,r>.5?300:-300);return true},
 reload:async pg=>{await pg.reload();await pg.waitForTimeout(REAL?3200:1600);return true},
 rack:async pg=>{await pg.goto(B+'/room.html#rack');await pg.waitForTimeout(700);await pg.goto(URL);await pg.waitForTimeout(REAL?3200:1600);return true}};
// a tab change that arrives at this very instant, wherever the key is on its way to (a tap would chase a moving key)
const poke=async(pg,k)=>{await pg.evaluate(k=>{const e=document.querySelector('#wire button[data-k="'+k+'"]');if(e)e.click()},k.toLowerCase());pg.trail.push(k+'!')};
const act=async(pg,k,r)=>{let ok=false;try{ok=await ACT[k](pg,r)}catch(e){if(!/closed|destroyed|navigat/i.test(e.message))throw e}if(ok)pg.trail.push(k);return ok};
const home=async pg=>{if(!/cassette/.test(pg.url())||!(await snap(pg))){pg.trail.push('(left the page, opened it again)');await pg.goto(URL);await pg.waitForTimeout(REAL?3200:1600)}};
// to a known resting state, from anywhere: another tab and back puts the Reel away
const STATES={
 rest:async pg=>{},wound:async pg=>{await act(pg,'wind')},out:async pg=>{await act(pg,'wind');await settle(pg);await act(pg,'open')},
 playing:async pg=>{await STATES.out(pg);await settle(pg);await act(pg,'play');await pg.waitForTimeout(500);await act(pg,'next')},
 upright:async pg=>{await STATES.out(pg);await settle(pg);await act(pg,'flip')},
 'full screen':async pg=>{await act(pg,'expand')},'full screen wound':async pg=>{await act(pg,'wind');await settle(pg);await act(pg,'expand')}};
const WANT={rest:{reel:'rest',imm:false},wound:{reel:'wound',imm:false},out:{reel:'out',imm:false},playing:{reel:'out',imm:false},upright:{reel:'out',imm:false},'full screen':{reel:'rest',imm:true},'full screen wound':{reel:'wound',imm:true}};
const reach=async(pg,st)=>{await home(pg);let s=await settle(pg);if(s&&/(^| )imm( |$)/.test(s.html)){await act(pg,'down');s=await settle(pg)}if(!s||s.side!=='r'||s.stage||s.html||s.menu||s.typing){await act(pg,'W');await settle(pg);await act(pg,'R');await settle(pg)}await STATES[st](pg);return rules(pg,'reaching "'+st+'"',Object.assign({side:'r'},WANT[st]))};
const names=PHONE?Object.keys(STATES):['rest','wound','out','playing','upright'];

const jobs=[];
if(!ONE){
// 1. his path
jobs.push(async()=>{const pg=await open();await act(pg,'wind');await settle(pg);await act(pg,'open');await rules(pg,'his path: unspooled',{reel:'out',side:'r'});
 await act(pg,'play');await pg.waitForTimeout(700);await act(pg,'next');await act(pg,'next');await act(pg,'scene',.3);await pg.waitForTimeout(300);await act(pg,'scene',.7);
 for(const k of ['W','I','E']){await act(pg,k);await rules(pg,'his path: on tab '+k+' after the Reel was out',{reel:'rest',side:k.toLowerCase()})}
 await act(pg,'R');const s=await rules(pg,'his path: back on R, Wind up is there and W I R E is whole',{reel:'rest',side:'r'});
 if(PHONE){await act(pg,'expand');await rules(pg,'his path: full screen after it',{reel:'rest',imm:true});await act(pg,'wind');await rules(pg,'his path: wound in full screen',{reel:'wound',imm:true});
  await act(pg,'open');await rules(pg,'his path: Unspool from full screen sets the cassette down and lays the Reel out',{reel:'out',imm:false});await act(pg,'open');await rules(pg,'his path: spooled back',{reel:'wound',imm:false})}
 await pg.context().close()});
// 2. every action from every resting state
{
 const after={W:()=>({reel:'rest',side:'w'}),I:()=>({reel:'rest',side:'i'}),E:()=>({reel:'rest',side:'e'}),R:w=>w,menu:w=>w,away:w=>w,wheel:null,swipe:null,cassette:null,turn:null,reload:()=>({reel:'rest',imm:false}),rack:()=>({reel:'rest',imm:false}),
  wind:w=>w.reel==='rest'?{reel:'wound',imm:w.imm}:w.reel==='wound'?{reel:'rest',imm:w.imm}:w,open:w=>w.reel==='wound'?{reel:'out',imm:false}:w.reel==='out'?{reel:'wound',imm:false}:w,
  expand:w=>PHONE&&w.reel!=='out'?{reel:w.reel,imm:true}:w,down:w=>({reel:w.reel,imm:false}),play:w=>w,next:w=>w,flip:w=>w,dub:w=>w,scene:w=>w};
 const ks=QUICK?['W','I','E','wind','open','expand','down','turn','reload']:Object.keys(after);
 for(const st of names)jobs.push(async()=>{const pg=await open();for(const k of ks){const got=await reach(pg,st);if(!got)continue;if(!await act(pg,k,.6))continue;const f=after[k];await rules(pg,'"'+k+'" from "'+st+'"',f?f(WANT[st]):null)}
  await pg.context().close();console.log('done: every action from "'+st+'"')})}
// 3. the same, pressed in the middle of each move
{const moves=[['rest','wind'],['wound','open'],['out','open'],['wound','wind']].concat(PHONE?[['rest','expand'],['full screen','down'],['full screen wound','open']]:[]);
 for(const [st,mv] of moves)jobs.push(async()=>{const pg=await open();for(const ms of QUICK?[120,600]:[0,120,500,1100])for(const k of QUICK?['W','open','wind','down']:['W','open','wind','expand','down','away']){if(!PHONE&&(k==='expand'||k==='down'))continue;
  if(!await reach(pg,st))continue;await act(pg,mv);await pg.waitForTimeout(ms);if(k==='W')await poke(pg,k);else await act(pg,k);if(k==='W'){await pg.waitForTimeout(Math.max(ms,450));/* W I R E widens again over a moment: a hand waits for the key to stop before it taps it */await act(pg,'R')}await rules(pg,'"'+k+'" '+ms+' ms into "'+mv+'" from "'+st+'"',k==='W'?{reel:'rest',side:'r'}:null)}
  await pg.context().close();console.log('done: every action in the middle of "'+mv+'" from "'+st+'"')})}
// 3b. a first visit (the long wind and Speed up) and reduced motion
for(const o of [{first:true},{calm:true}])jobs.push(async()=>{const pg=await open(o),tg=o.first?'first visit: ':'reduced motion: ';
 await act(pg,'wind');await pg.waitForTimeout(600);if(o.first){await act(pg,'fast');await pg.waitForTimeout(300)}await poke(pg,'W');await rules(pg,tg+'another tab while it winds',{reel:'rest',side:'w'});
 await act(pg,'R');await act(pg,'wind');await pg.waitForTimeout(400);if(o.first)await act(pg,'fast');await rules(pg,tg+'wound',{reel:'wound'});await act(pg,'open');await pg.waitForTimeout(300);await poke(pg,'I');await rules(pg,tg+'another tab while it unspools',{reel:'rest',side:'i'});
 await act(pg,'R');await act(pg,'wind');await settle(pg);await act(pg,'open');await rules(pg,tg+'unspooled',{reel:'out'});await act(pg,'open');await pg.waitForTimeout(200);await poke(pg,'E');await rules(pg,tg+'another tab while it spools back',{reel:'rest',side:'e'});
 await act(pg,'R');await act(pg,'wind');await settle(pg);await act(pg,'wind');await pg.waitForTimeout(200);await poke(pg,'W');await pg.waitForTimeout(500);await act(pg,'R');await rules(pg,tg+'away and back while it rewinds',{reel:'rest',side:'r'});await pg.context().close()})
// 3c. the sample frame on the landing page (the same cassette, its own W I R E keys on the stage)
jobs.push(async()=>{const pg=await open({url:B+'/cassette.html#embed'}),ew=k=>tap(pg,'#ew button[data-k="'+k+'"]'),tidy=async(tag,rest)=>{const s=await settle(pg),bad=[];if(!s){fail++;console.log('FAIL sample frame: '+tag+': no cassette');return}
  if(s.wind.stuck||s.open.stuck)bad.push('a key is left busy');if(s.sw>s.iw)bad.push('wider than the frame');
  if(rest){if(s.hold||/rf-open|rf-lock/.test(s.html))bad.push('a foot row state is left on');if(s.stage)bad.push('the cassette keeps '+s.stage);if(s.box||s.ghost||s.c3)bad.push('the Reel is left out');if(s.open.vis)bad.push('Unspool shows at rest')}
  pg.errs.splice(0).forEach(m=>bad.push('page error: '+m));if(bad.length){fail++;console.log('FAIL sample frame: '+tag+': '+bad.join('; '))}else passed++};
 await tidy('opened',true);await tap(pg,'#wind2');await tidy('wound');await tap(pg,'#open2');await tidy('unspooled');await ew('w');await tidy('W after the Reel was out',true);await ew('r');await tidy('back on R',true);
 await tap(pg,'#wind2');await settle(pg);await tap(pg,'#open2');await pg.waitForTimeout(300);await ew('i');await settle(pg);await ew('i');/* the frame's keys move as the Reel leaves: if the first tap met the moving row, the second lands */await tidy('I while it unspools',true);await ew('r');await tap(pg,'#wind2');await settle(pg);await tap(pg,'#open2');await settle(pg);await tap(pg,'#open2');await pg.waitForTimeout(250);await ew('e');await settle(pg);await ew('e');await tidy('E while it spools back',true);
 await pg.context().close()});
}
// 4. random walks
const bag=[];{const wt={W:3,I:3,R:8,E:3,wind:10,open:12,fast:2,play:4,next:3,prev:2,flip:3,dub:2,scene:4,zoom:2,type:2,expand:5,down:5,cassette:2,menu:2,away:2,turn:1,swipe:1,wheel:2,reload:1,rack:1};for(const k in wt)for(let i=0;i<wt[k];i++)bag.push(k)}
for(const seed of ONE?[ONE]:Array.from({length:SEEDS},(_,i)=>i+1))jobs.push(async()=>{let sd=seed;const rnd=()=>{sd=(sd*1664525+1013904223)>>>0;return sd/4294967296};const pg=await open(),f0=fail;
 for(let i=0;i<STEPS;i++){await home(pg);const k=bag[Math.floor(rnd()*bag.length)],r=rnd(),quick=rnd()<.45,ms=Math.floor(rnd()*rnd()*1400);if(!await act(pg,k,r))continue;if(quick){pg.trail[pg.trail.length-1]+='~'+ms;await pg.waitForTimeout(ms)}else await rules(pg,'walk '+seed+', step '+i+' ("'+k+'")')}
 await home(pg);await rules(pg,'walk '+seed+', the end');console.log((fail===f0?'PASS ':'FAIL ')+'random walk, seed '+seed+': '+pg.trail.length+' taps');await pg.context().close()});
{let n=0;const run=async()=>{while(n<jobs.length){const j=jobs[n++];try{await j()}catch(e){fail++;console.log('FAIL a walk stopped: '+String(e&&e.message).split('\n')[0])}}};await Promise.all(Array.from({length:num('jobs',3)},run))}
console.log(passed+' checks passed, '+fail+' failed'+(fail?'':'  ALL PASS'));
await b.close();srv.kill();process.exit(fail?1:0)})().catch(e=>{console.log('ERR',e);process.exit(2)});
