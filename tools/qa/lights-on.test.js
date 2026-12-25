// Lights On: nothing sinks into the cream (BRD-23). On a laptop and a phone, with the lights on:
// the Share key beside Spool back keeps a dark mark once the tape is unspooled; the W I R E bar is a light bar
// with dark letters and a red lit letter, and stays dark in Lights Off; while the tape is unspooled on a laptop
// the poster sits behind a cream veil, and the way back and the film's name ride a white bar; small labels are not
// dimmed a second time.
// Run: node lights-on.test.js   (needs the backend's Python packages; exit 0 = pass)
const pw=require('playwright'),{spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
const PORT=8793,B='http://127.0.0.1:'+PORT;let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
// relative luminance and contrast of two css colours, drawn over a ground when see-through
const lum=c=>{const f=v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)};return .2126*f(c[0])+.7152*f(c[1])+.0722*f(c[2])};
const cr=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
const rgb=s=>{const m=/rgba?\(([^)]+)\)/.exec(s||'');if(!m)return null;const p=m[1].split(/[ ,\/]+/).map(parseFloat);return [p[0],p[1],p[2],p.length>3&&!isNaN(p[3])?p[3]:1]};
const over=(f,g)=>[0,1,2].map(k=>f[k]*f[3]+g[k]*(1-f[3]));
(async()=>{
const data=fs.mkdtempSync(path.join(os.tmpdir(),'sc-'));
const srv=spawn('python3',['-m','uvicorn','app:app','--port',String(PORT)],{cwd:path.join(__dirname,'../../backend'),env:Object.assign({},process.env,{SCENAPSE_DATA:data,SCENAPSE_LANDING:path.join(__dirname,'../../web')}),stdio:'ignore'});
for(let i=0;i<60;i++){try{await fetch(B+'/api/health');break}catch(e){await new Promise(r=>setTimeout(r,300))}}
const b=await pw.chromium.launch();
const open=async(w,h,phone,url,lights)=>{const c=await b.newContext({viewport:{width:w,height:h},isMobile:phone,hasTouch:phone,reducedMotion:'reduce'});
 await c.addInitScript(([on,phone])=>{try{localStorage.setItem('scenapse-lights',on?'1':'0');if(phone)localStorage.setItem('scenapse-split','1')}catch(e){}
  document.addEventListener('DOMContentLoaded',()=>{const st=document.createElement('style');st.textContent='.cns-ov{display:none!important}';document.head.appendChild(st)})},[lights,phone]);
 const pg=await c.newPage();pg.on('pageerror',e=>{console.log('ERR',e.message);fail++});await pg.goto(B+url);await pg.waitForTimeout(4000);return pg};
// the colours of one element: its ink, its own fill, the opacity it is drawn at
const look=(pg,sel)=>pg.evaluate(s=>{const e=[...document.querySelectorAll(s)].find(x=>x.getBoundingClientRect().width>0);if(!e)return null;const c=getComputedStyle(e);let op=1;for(let p=e;p&&p.nodeType===1;p=p.parentElement)op*=parseFloat(getComputedStyle(p).opacity);return {ink:c.color,fill:c.backgroundColor,op}},sel);
const CREAM=[250,241,235],CARD=[251,242,236];
for(const [w,h,phone] of [[1440,900,false],[390,844,true]]){
 const tag=phone?'phone: ':'laptop: ';
 // the W I R E bar in both lights
 let pg=await open(w,h,phone,'/cassette.html#filmx-retrospect',true);
 let bar=await look(pg,'#wire'),let_=await look(pg,'#wire button:not([aria-current="true"])'),lit=await look(pg,'#wire button[aria-current="true"]');
 ok(!!bar&&lum(rgb(bar.fill))>.8,tag+'Lights On, the W I R E bar is a light bar'+(bar?' ('+bar.fill+')':''));
 ok(!!let_&&cr(over(rgb(let_.ink),rgb(bar.fill)),rgb(bar.fill))>=4.5,tag+'its letters are dark enough to read');
 ok(!!lit&&cr(rgb(lit.ink),rgb(lit.fill))>=4.5&&lum(rgb(lit.fill))<.2,tag+'the lit letter is a filled key with words that read');
 if(!phone){const hb=await look(pg,'.st-top'),ti=await look(pg,'.st-top #title'),bk0=await look(pg,'.st-top a.back span');
  ok(!!hb&&lum(rgb(hb.fill))>.9&&!!ti&&cr(rgb(ti.ink),[255,255,255])>=7&&!!bk0&&cr(rgb(bk0.ink),[255,255,255])>=4.5,tag+'over a poster the way back and the film\'s name ride a white bar in dark ink')}
 // Wind up, then Unspool: the Share key beside Spool back
 await pg.click('#wind2');await pg.waitForTimeout(11000);await pg.click('#open2');await pg.waitForTimeout(13000);
 const below=await pg.evaluate(()=>document.querySelector('#stage').classList.contains('rv-below'));ok(below,tag+'the tape is unspooled');
 const sh=await look(pg,'#card .rvx-acts .sc-shk');
 // on a phone the unspooled foot is one quiet row (CAS-23): Spool back wears the W I R E bar's surface beside it, and Share waits for Spool back
 if(phone){const sp=await look(pg,'#open2'),wr=await look(pg,'#wire'),shown=await pg.evaluate(()=>{const e=document.querySelector('#card .rvx-acts .sc-shk');return !!e&&getComputedStyle(e).display!=='none'});
  ok(!!sp&&!!wr&&!shown&&cr(rgb(sp.ink),rgb(sp.fill))>=4.5&&lum(rgb(sp.fill))>.9,tag+'Spool back reads on its own white pill beside W I R E, with no Share key in the row'+(sp?' ('+sp.ink+' on '+sp.fill+')':''))}
 else{ok(!!sh&&sh.op===1&&cr(over(rgb(sh.ink),CARD),CARD)>=7,tag+'the Share key keeps the card\'s dark ink beside Spool back'+(sh?' ('+sh.ink+')':''));
  const veil=await pg.evaluate(()=>{const e=document.querySelector('#ad-pbg .s');if(!e)return null;const c=getComputedStyle(e);return {op:+c.opacity,bg:c.backgroundColor}});
  ok(!!veil&&veil.op>=.8&&lum(rgb(veil.bg))>.8,tag+'the poster sits behind a cream veil while the tape is out'+(veil?' ('+veil.op+')':''));
  const bk=await look(pg,'.st-top a.back');ok(!!bk&&cr(rgb(bk.ink),over(rgb(bk.fill),CREAM))>=7,tag+'the Back link reads on its key')}
 await pg.context().close();
 pg=await open(w,h,phone,'/cassette.html#filmx-retrospect',false);bar=await look(pg,'#wire');
 ok(!!bar&&lum(rgb(bar.fill))<.1,tag+'Lights Off, the W I R E bar stays dark');
 if(!phone){const veil=await pg.evaluate(()=>{const e=document.querySelector('#ad-pbg .s');return e?getComputedStyle(e).opacity:null});ok(veil==='1',tag+'Lights Off keeps its own poster scrim')}
 await pg.context().close();
 // labels are dimmed once
 pg=await open(w,h,phone,'/room.html',true);
 for(const [sel,what] of phone?[['.sc-app .prow .pl','the Room\'s small labels'],['#racksec .insight .ap-cap','the CritAIque line\'s caption']]:[['.sc-seg button:not([aria-pressed="true"]) i','the Rack filter\'s counts']]){
  const l=await look(pg,sel);ok(!l||(l.op>=.99&&cr(over(rgb(l.ink),[255,255,255]),[255,255,255])>=4.5),tag+what+' keep the muted ink at full'+(l?' ('+l.ink+' at '+l.op+')':' (not on this screen)'))}
 await pg.context().close();
 pg=await open(w,h,phone,'/cassette.html#filmx-explore',true);
 const wl=await look(pg,'#e-world .k b');ok(!wl||cr(rgb(wl.ink),[241,226,218])>=4.5,tag+'the World label reads on its tile'+(wl?' ('+wl.ink+')':' (not on this screen)'));
 await pg.context().close();
}
await b.close();srv.kill();console.log(fail?fail+' FAILED':'ALL PASS');process.exit(fail?1:0)})();
