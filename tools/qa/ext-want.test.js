// "I want to watch" in the extension popup (EXT-18): the Room's ticket line, which carries the film's name to the Room.
// Run: node ext-want.test.js [--shots]   (needs the backend's Python packages; exit 0 = pass)
const pw=require('playwright'),{spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path'),http=require('http');
const EXT=path.join(__dirname,'../../extension'),PORT=8793,B='http://127.0.0.1:'+PORT;let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const T={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',svg:'image/svg+xml',woff2:'font/woff2'};
(async()=>{
const shots=process.argv.includes('--shots');
const srv=await new Promise(res=>{const s=http.createServer((q,r)=>{const f=path.join(EXT,decodeURIComponent(q.url.split('?')[0]));if(!f.startsWith(EXT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[f.split('.').pop()]||'application/octet-stream'});fs.createReadStream(f).pipe(r)});s.listen(0,()=>res(s))});
const b=await pw.chromium.launch();
// ---- the popup ----
const popup=async sc=>{const pg=await b.newPage({viewport:{width:400,height:600},deviceScaleFactor:shots?2:1});await pg.addInitScript(s=>{window.__SC=s},sc);await pg.addInitScript({path:path.join(__dirname,'ext-popup-stub.js')});
 await pg.addInitScript(()=>{window.__sent=[];const t=setInterval(()=>{if(window.chrome&&chrome.runtime&&!chrome.runtime.__w){const o=chrome.runtime.sendMessage;chrome.runtime.sendMessage=m=>{window.__sent.push(m);return o(m)};chrome.runtime.__w=1;clearInterval(t)}},5);window.close=()=>{window.__closed=1}});
 await pg.goto('http://localhost:'+srv.address().port+'/popup/popup.html');await pg.waitForTimeout(1000);await pg.evaluate(()=>document.fonts.ready);return pg};
let pg=await popup({});
let r=await pg.evaluate(()=>{const f=document.getElementById('want'),w=document.getElementById('wire'),l=document.getElementById('lists'),q=document.getElementById('wantQ');const a=f.getBoundingClientRect();return{shown:a.height>30&&a.width>300,after:a.top>=w.getBoundingClientRect().bottom,before:a.bottom<=l.getBoundingClientRect().top,ph:q.placeholder,docH:document.documentElement.scrollHeight}});
ok(r.shown&&r.after&&r.before,'the line sits between Ready to WIRE and the Rack');ok(/^I want to watch/.test(r.ph),'it reads "I want to watch"');ok(r.docH<=600,'the popup still fits Chrome\'s 600 px ('+r.docH+')');
if(shots)await pg.screenshot({path:path.join(os.tmpdir(),'ext-want-off.png')});
await pg.fill('#wantQ','Mad Max: Fury Road');if(shots)await pg.screenshot({path:path.join(os.tmpdir(),'ext-want-typed.png')});
await pg.press('#wantQ','Enter');await pg.waitForTimeout(200);
let sent=await pg.evaluate(()=>window.__sent.filter(m=>m.sc==='openSite'));
ok(sent.length===1&&sent[0].path==='/room.html#want=Mad%20Max%3A%20Fury%20Road','Enter opens the Room with the film in the address ('+(sent[0]&&sent[0].path)+')');
ok(/^\/(?!\/)[\w\-./?=&#%]*$/.test(sent[0].path),'the address passes the background\'s own check');
ok(await pg.evaluate(()=>window.__closed===1),'and the popup closes');await pg.close();
pg=await popup({});await pg.click('.wgo');await pg.waitForTimeout(200);sent=await pg.evaluate(()=>window.__sent.filter(m=>m.sc==='openSite'));
ok(sent.length===1&&sent[0].path==='/room.html#want','with nothing typed, the arrow opens the Room on its line');await pg.close();
pg=await popup({live:1});ok(await pg.evaluate(()=>getComputedStyle(document.getElementById('want')).display==='none'),'while a film is WIREd the line steps away');await pg.close();
pg=await popup({lights:1});if(shots)await pg.screenshot({path:path.join(os.tmpdir(),'ext-want-on.png')});
r=await pg.evaluate(()=>{const c=getComputedStyle(document.querySelector('.wbody')).backgroundColor;return c});ok(r==='rgb(122, 20, 34)','Lights On: the velvet ticket, as in the Room ('+r+')');await pg.close();
// ---- the Room takes it ----
const data=fs.mkdtempSync(path.join(os.tmpdir(),'sc-'));
const api=spawn('python3',['-m','uvicorn','app:app','--port',String(PORT)],{cwd:path.join(__dirname,'../../backend'),env:Object.assign({},process.env,{SCENAPSE_DATA:data,SCENAPSE_LANDING:path.join(__dirname,'../../web')}),stdio:'ignore'});
for(let i=0;i<60;i++){try{await fetch(B+'/api/health');break}catch(e){await new Promise(r=>setTimeout(r,300))}}
const web=(await (await fetch(B+'/api/signup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'S',watcher_name:'wt.s',email:'wt@x.io',password:'longenough'})})).json()).token;
pg=await b.newPage({viewport:{width:1366,height:900},deviceScaleFactor:shots?2:1});pg.on('pageerror',e=>{console.log('ERR',e.message);fail++});
await pg.addInitScript(t=>{sessionStorage.setItem('scenapse-web-token',t);document.addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent='.cns-ov{display:none!important}';document.head.appendChild(s)})},web);
await pg.goto(B+'/room.html#want=Sinners');await pg.waitForTimeout(4500);
r=await pg.evaluate(()=>{const i=document.querySelector('.sw-line input'),s=document.querySelector('.sw-sugg');return{v:i&&i.value,focus:document.activeElement===i,hash:location.hash,list:!!s&&!s.hidden}});
ok(r.v==='Sinners','the Room\'s line holds the film ('+r.v+')');ok(r.focus,'the caret is in the line');ok(r.hash==='','the address is clean again');ok(r.list,'the film list is open under it');
if(shots)await pg.screenshot({path:path.join(os.tmpdir(),'ext-want-room.png')});
await b.close();srv.close();api.kill();console.log(fail?'\n'+fail+' FAILED':'\nALL PASS');process.exit(fail?1:0)})();
