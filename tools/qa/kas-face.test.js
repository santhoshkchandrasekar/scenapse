// The face of a shelf cassette (APP-56): the What's next cassettes are the cassette opened from the Rack with the poster
// printed on all of it, and only the two hubs solid.
// Three phone sizes at 125% text and three laptop widths, in both lights, a new viewer and a viewer with a Splice booked
// on a service:
// - every cassette has the label row, one window with two hubs and nothing else in it, the foot and its WIRE up key;
// - the poster is on the face and the hubs are the only filled parts of the window;
// - the film's name is inside its label on one line, beside the mark, and is never under 13;
// - the words pass 4.5 to 1 over the shade measured for that poster (checked against the pixels kasface.js read);
// - no word is under 13, nothing in the label row or the marks row runs out of the panel, the key is inside the foot;
// - a booked cassette says its time on two lines, with the seats and the service in the marks row and not in the mark;
// - on a laptop a small cassette pointed at does not rise, so the first never covers "Take one for a spin";
// - a cancelled booking gives the big cassette its own film and the maker's mark back.
// Run: node kas-face.test.js   (needs the backend's Python packages; exit 0 = pass)
const pw=require('playwright'),{spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
const PORT=8807,B='http://127.0.0.1:'+PORT;let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const J=async(p,body,tok,method)=>{const r=await fetch(B+p,{method:method||(body?'POST':'GET'),headers:Object.assign({'Content-Type':'application/json'},tok?{Authorization:'Bearer '+tok}:{}),body:body?JSON.stringify(body):undefined});return r.json()};
(async()=>{
const data=fs.mkdtempSync(path.join(os.tmpdir(),'sc-'));
const srv=spawn('python3',['-m','uvicorn','app:app','--port',String(PORT)],{cwd:path.join(__dirname,'../../backend'),env:Object.assign({},process.env,{SCENAPSE_DATA:data,SCENAPSE_LANDING:path.join(__dirname,'../../web')}),stdio:'ignore'});
for(let i=0;i<60;i++){try{await fetch(B+'/api/health');break}catch(e){await new Promise(r=>setTimeout(r,300))}}
const b=await pw.chromium.launch();let N=0;
const viewer=async plan=>{const n='kf'+(++N);const tok=(await J('/api/signup',{name:'S',watcher_name:n+'.s',email:n+'@x.io',password:'longenough'})).token;
 const t=new Date();t.setDate(t.getDate()+1);t.setHours(11,30,0,0);if(plan)await J('/api/plans',Object.assign({at_ms:t.getTime()},plan),tok);return tok};
const open=async(w,h,phone,lights,tok)=>{const cx=await b.newContext({viewport:{width:w,height:h},hasTouch:phone,isMobile:phone});
 await cx.addInitScript(([t,l,ph])=>{sessionStorage.setItem('scenapse-web-token',t);localStorage.setItem('scenapse-wired','1');if(l)localStorage.setItem('scenapse-lights','1');
  document.addEventListener('DOMContentLoaded',()=>{const e=document.createElement('style');e.textContent='.cns-ov{display:none!important}'+(ph?'html{text-size-adjust:125%;-webkit-text-size-adjust:125%}':'');document.head.appendChild(e)});if(ph)window.ScenapseApp={server:location.origin,refreshWebToken(){}}},[tok,lights,phone]);
 const pg=await cx.newPage();pg.on('pageerror',e=>{console.log('ERR',e.message);fail++});await pg.goto(B+'/room.html');await pg.waitForTimeout(3400);return {cx,pg}};
// every cassette as it is drawn: its parts, its words and their sizes, and the contrast of each word over the shade
const read=pg=>pg.evaluate(()=>{
 const lum=c=>{const f=v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)};return .2126*f(c[0])+.7152*f(c[1])+.0722*f(c[2])};
 const rgb=s=>{const m=/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(s);return m?[+m[1],+m[2],+m[3]]:null};
 const shown=e=>e&&getComputedStyle(e).display!=='none'&&e.getBoundingClientRect().width>0;
 const inside=(e,p)=>{const a=e.getBoundingClientRect(),c=p.getBoundingClientRect();return a.left>=c.left-1&&a.right<=c.right+1&&a.top>=c.top-1&&a.bottom<=c.bottom+1};
 // the name's line (its box without the room the stylesheet leaves for tall and hanging letters) inside the panel
 const inkIn=(e,p)=>{const b=e.getBoundingClientRect(),c=p.getBoundingClientRect(),s=getComputedStyle(e),pt=parseFloat(s.paddingTop)||0,pb=parseFloat(s.paddingBottom)||0;return b.left>=c.left-1&&b.right<=c.right+1&&b.top+pt>=c.top-1&&b.bottom-pb<=c.bottom+1};
 const textIn=e=>{const r=document.createRange();r.selectNodeContents(e);const a=r.getBoundingClientRect(),c=e.getBoundingClientRect();return a.width<=c.width+1.5};
 return [].map.call(document.querySelectorAll('.kas'),k=>{
  const q=s=>k.querySelector(s),cs=getComputedStyle(k),t=q('.kt'),kk=q('.kk'),win=q('.kwin'),lab=q('.klab'),foot=q('.kfoot'),cta=q('.kcta'),ml=q('.kml'),rec=q('.recdot em'),mk=q('.kmk');
  const sa=parseFloat(cs.getPropertyValue('--sa')),sc=cs.getPropertyValue('--sc').trim().split(/\s+/).map(Number);
  const words=[t,shown(kk)?kk:null,shown(mk)?ml:null].filter(Boolean);
  // each word's ink against the worst pixel under the words (ScenapseKas.state) with the shade laid over it at its strength
  const inks=words.map(e=>rgb(getComputedStyle(e).color)),worst=(window.ScenapseKas.state(k).worst||[0,0,0]);
  return {t:t.textContent,kk:kk.textContent,kkOn:shown(kk),w:Math.round(k.getBoundingClientRect().width),shade:k.dataset.shade||'',sa,sc,
   img:/url\(/.test(getComputedStyle(q('.kin')).backgroundImage),hubs:win.querySelectorAll('svg.khub').length,winKids:win.children.length,
   hubFill:[].map.call(win.querySelectorAll('.khub path'),p=>p.getAttribute('fill')).join(),
   tSize:parseFloat(getComputedStyle(t).fontSize),tIn:inkIn(t,lab),tWhole:textIn(t),oneLine:t.getClientRects().length&&getComputedStyle(t).whiteSpace==='nowrap',
   small:words.concat(shown(rec)?[rec]:[],[q('.kcta b')]).map(e=>parseFloat(getComputedStyle(e).fontSize)).filter(v=>v<12.99).length,
   rowsIn:[q('.ktxt'),shown(mk)?mk:null].filter(Boolean).every(e=>inside(e,lab))&&(!shown(kk)||inside(kk,q('.ktxt')))&&(!shown(mk)||ml.getBoundingClientRect().right<=q('.recdot').getBoundingClientRect().left+1),
   ctaIn:inside(cta,foot),ml:ml.textContent,mkOn:shown(mk),seats:ml.querySelectorAll('.sw-kseats b').length,src:(ml.querySelector('.ksrc b')||{}).textContent||'',
   contrast:inks.map(c=>{const bg=[0,1,2].map(i=>worst[i]+(sc[i]-worst[i])*sa);return c?(Math.max(lum(c),lum(bg))+.05)/(Math.min(lum(c),lum(bg))+.05):0}),al:k.getAttribute('aria-label')}})});
const fresh=await viewer(null),booked=await viewer({title:'Knives Out',place:'Netflix',mode:'splice'});
for(const [w,h,phone] of [[384,832,1],[360,780,1],[320,568,1],[1440,900,0],[1280,720,0],[1180,700,0]])for(const lights of [0,1]){
 const tag=w+'x'+h+(lights?' Lights On: ':' Lights Off: ');
 let o=await open(w,h,!!phone,lights,fresh),ks=await read(o.pg);await o.cx.close();
 ok(ks.length===4&&ks.every(k=>k.img&&k.hubs===2&&k.winKids===2&&/^#F3E3E0,#F3E3E0$/i.test(k.hubFill)),tag+'four cassettes, the poster on each face, two hubs in each window and nothing else');
 ok(ks.every(k=>k.shade==='light'||k.shade==='dark'),tag+'each poster was read and its shade set ('+ks.map(k=>k.shade+' '+k.sa.toFixed(2)).join(', ')+')');
 ok(ks.every(k=>k.contrast.every(c=>c>=4.5)),tag+'every word passes 4.5 to 1 against its shade ('+ks.map(k=>Math.min.apply(0,k.contrast).toFixed(1)).join(', ')+')');
 ok(ks.every(k=>k.tIn&&k.tSize>=12.99&&!k.small),tag+'names are inside their labels and no word is under 13');
 ok(ks.every(k=>k.oneLine),tag+'every name is on one line');
 ok(ks.filter(k=>k.w>=230).every(k=>k.tWhole),tag+'on a cassette 230 wide or more no name is shortened ('+ks.map(k=>k.w).join(', ')+')');
 ok(ks.every(k=>k.rowsIn&&k.ctaIn),tag+'the label row and the marks row stay in the panel, the key in the foot');
 ok(ks.every(k=>!k.mkOn||k.ml===''),tag+'with nothing booked the marks row carries no word');
 ok(ks.every(k=>!k.kkOn),tag+'a film nobody booked shows no genre');
 o=await open(w,h,!!phone,lights,booked);ks=await read(o.pg);
 const bk=ks[0];
 ok(ks.length===5&&bk.t==='Knives Out'&&ks.filter(k=>k.t==='Sinners').length===1,tag+'booked: the booking is a cassette of its own and Sinners stays ('+ks.map(k=>k.t.slice(0,8)).join(', ')+')');
 ok(/^(Tomorrow|Today|Tonight),\n\d{1,2}:\d\d [AP]M$/.test(bk.kk)&&bk.kk.indexOf('Netflix')<0,tag+'booked: the mark is the time on two lines, without the service ('+JSON.stringify(bk.kk)+')');
 ok(bk.mkOn&&bk.seats===1&&bk.src==='Netflix',tag+'booked: the seats and the service sit in the marks row');
 ok(bk.tIn&&bk.tWhole&&bk.rowsIn&&bk.ctaIn&&!bk.small&&bk.contrast.every(c=>c>=4.5),tag+'booked: name whole, rows in the panel, nothing under 13, words pass 4.5 to 1');
 if(!phone){
  // pointed at, a small cassette does not move, so the first one never covers the shelf's label
  const first=o.pg.locator('.nxs .kas').first(),y0=(await first.boundingBox()).y;await first.hover();await o.pg.waitForTimeout(600);
  const hv=await o.pg.evaluate(()=>{const k=document.querySelector('.nxs .kas').getBoundingClientRect(),l=document.querySelector('.nxs .nxl').getBoundingClientRect();return {k:k.top,l:l.bottom}});
  ok(Math.abs(hv.k-y0)<.5&&hv.k>=hv.l,tag+'pointed at, the first small cassette stays put under the label ('+Math.round(hv.l)+' / '+Math.round(hv.k)+')');
  await o.pg.mouse.move(2,2);
 }
 if(!phone&&!lights){
  const id=(await J('/api/plans',null,booked)).plans[0].id;await J('/api/plans/'+id+'/cancel',{},booked);
  await o.pg.reload();await o.pg.waitForTimeout(3400);const back=await read(o.pg);
  ok(back.length===4&&back[0].t==='Sinners'&&back[0].ml===''&&!/\n/.test(back[0].kk),tag+'cancelled: the big cassette is Sinners again with no word in the marks row');
  const t=new Date();t.setDate(t.getDate()+1);t.setHours(11,30,0,0);await J('/api/plans',{title:'Knives Out',place:'Netflix',mode:'splice',at_ms:t.getTime()},booked);
 }
 await o.cx.close();
}
await b.close();srv.kill();
console.log(fail?fail+' FAILED':'ALL PASS');process.exit(fail?1:0);
})();
