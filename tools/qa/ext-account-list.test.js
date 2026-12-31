// The streaming list follows the account (EXT-20, BE-21): two browsers signed in to one account against a real
// local server. What one switches on waits in the other for one tap (Chrome's permission stays with each browser);
// what one switches off goes off in the other; a browser that already had sites adds them to the account.
// Run: node ext-account-list.test.js [--shots]   (needs the backend's Python packages; exit 0 = pass)
const fs=require('fs'),vm=require('vm'),path=require('path'),http=require('http'),os=require('os'),{spawn}=require('child_process');
const ROOT=path.join(__dirname,'../..'),EXT=path.join(ROOT,'extension'),PORT=8797,B='http://127.0.0.1:'+PORT;
let fail=0;const ok=(c,m,why)=>{console.log((c?'PASS ':'FAIL ')+m+(c||!why?'':'\n     '+why));if(!c)fail++};
const shots=process.argv.includes('--shots'),wait=ms=>new Promise(r=>setTimeout(r,ms));
const J=async(p,body,tok)=>{const r=await fetch(B+p,{method:body?'POST':'GET',headers:Object.assign({'Content-Type':'application/json'},tok?{Authorization:'Bearer '+tok}:{}),body:body?JSON.stringify(body):undefined});return{status:r.status,d:await r.json().catch(()=>null)}};
// one browser: the real worker in its own context, its own storage, its own Chrome permissions
function browser(token,local){
 const store={local:Object.assign({token,server:B},local||{}),session:{}};
 const area=k=>({get:async d=>{const o={};for(const x in d)o[x]=x in store[k]?store[k][x]:d[x];return JSON.parse(JSON.stringify(o))},set:async o=>{Object.assign(store[k],JSON.parse(JSON.stringify(o)))}});
 const me={store,reg:[],allowed:new Set(),removed:[],listener:null};
 const chrome={storage:{local:area('local'),session:area('session')},action:{setBadgeText(){},setBadgeBackgroundColor(){},setBadgeTextColor(){}},
  runtime:{getURL:()=>'chrome-extension://abc/',getManifest:()=>({version:'0'}),onMessage:{addListener:f=>me.listener=f},onStartup:{addListener(){}},onInstalled:{addListener(){}},sendMessage:async()=>{}},
  alarms:{create(){},onAlarm:{addListener(){}}},permissions:{contains:async o=>o.origins.every(x=>me.allowed.has(x)),remove:async o=>{o.origins.forEach(x=>{me.allowed.delete(x);me.removed.push(x)})}},
  scripting:{getRegisteredContentScripts:async()=>me.reg.slice(),unregisterContentScripts:async o=>{me.reg=me.reg.filter(x=>o.ids.indexOf(x.id)<0)},registerContentScripts:async a=>{me.reg.push(...a)},executeScript:async()=>{}},
  windows:{update:async()=>{}},tabs:{sendMessage:async()=>{},create:async()=>({id:9}),query:async()=>[],get:async id=>({id}),update:async id=>({id})}};
 const ctx={chrome,console,URL,URLSearchParams,setTimeout,clearTimeout,Date,Math,JSON,Promise,Object,Array,encodeURIComponent,navigator:{platform:'Win32'},btoa:s=>Buffer.from(s,'binary').toString('base64'),fetch:(u,o)=>me.offline?Promise.reject(new TypeError('Failed to fetch')):fetch(u,o),
  importScripts:f=>vm.runInContext(fs.readFileSync(path.join(EXT,f),'utf8'),ctx)};
 vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(EXT,'background.js'),'utf8'),ctx);
 me.ctx=ctx;me.send=m=>new Promise(res=>me.listener(m,{url:'chrome-extension://abc/popup/popup.html'},res));
 me.open=()=>me.send({sc:'sites',fresh:true});                                  // the popup opens
 me.tap=(s,on)=>{if(on)s.matches.concat(s.frames||[]).forEach(x=>me.allowed.add(x));return me.send({sc:'setSite',id:s.id,on,custom:s.custom})};   // the viewer's tap, with Chrome's yes
 return me}
(async()=>{
const data=fs.mkdtempSync(path.join(os.tmpdir(),'sc-list-'));
const srv=spawn('python3',['-m','uvicorn','app:app','--port',String(PORT)],{cwd:path.join(ROOT,'backend'),env:Object.assign({},process.env,{SCENAPSE_DATA:data}),stdio:'ignore'});
const done=()=>{srv.kill();try{fs.rmSync(data,{recursive:true,force:true})}catch(e){}console.log(fail?'\n'+fail+' check(s) failed':'\nall pass');process.exit(fail?1:0)};
try{
 for(let i=0;i<80;i++){try{await fetch(B+'/api/health');break}catch(e){await wait(300)}}
 await J('/api/signup',{name:'A',viewer_name:'two.browsers',email:'two@x.io',password:'longenough'});
 const tok=async()=>(await J('/api/signin',{who:'two.browsers',password:'longenough',device:'ext',label:'ext'})).d.token;
 const A=browser(await tok()),Bb=browser(await tok());
 const sx=A.ctx,P=s=>sx.parseLink(s);
 const NET={id:'netflix',matches:['*://*.netflix.com/*']};
 const pg=sx.pageScope(P('https://example.com/film/the-conjuring')),PAGE={id:pg.id,matches:pg.matches,custom:{name:pg.dom,matches:pg.matches,page:pg.page,scripts:pg.scripts,frames:['*://*.vidhost.net/*']},frames:['*://*.vidhost.net/*']};
 const whole={id:'c-cinema.example',matches:['*://*.cinema.example/*'],custom:{name:'cinema.example',matches:['*://*.cinema.example/*']}};

 // ---- one browser switches on, the other sees it waiting ----
 await A.open();await A.tap(NET,true);await A.tap(PAGE,true);
 let s=(await J('/api/me/sites',null,A.store.local.token)).d;
 ok(s.on.join()==='netflix,'+pg.id&&s.custom.length===1&&s.custom[0].page.path==='/film/the-conjuring','what the first browser switched on is on the account');
 let r=await Bb.open();
 ok(r.on.length===0&&r.waiting.join()==='netflix,'+pg.id&&r.account.length===1&&r.account[0].id===pg.id&&Bb.reg.length===0,'the second browser lists both as waiting and looks at neither site yet');
 await Bb.tap(NET,true);await Bb.tap(Object.assign({},PAGE,{custom:r.account[0]}),true);r=await Bb.open();
 ok(r.on.join()==='netflix,'+pg.id&&r.waiting.length===0&&Bb.reg.some(x=>x.id==='film-'+pg.id&&/\/film\/the-conjuring\*$/.test(x.matches[0]))&&Bb.reg.some(x=>x.id==='film-'+pg.id+'-frames'),'one tap each switches them on there, the page still as one page with its player host');
 // ---- already allowed in this browser: no tap needed ----
 await A.tap(whole,true);Bb.allowed.add('*://*.cinema.example/*');r=await Bb.open();
 ok(r.on.indexOf('c-cinema.example')>=0&&r.waiting.length===0,'a site this browser was already allowed switches on by itself');
 // ---- off in one, off in the other ----
 await A.tap({id:pg.id,matches:pg.matches},false);r=await Bb.open();
 ok(r.on.indexOf(pg.id)<0&&!r.custom.some(x=>x.id===pg.id)&&!Bb.reg.some(x=>x.id.indexOf(pg.id)>=0)&&Bb.removed.indexOf('*://example.com/*')>=0,'switched off in one browser, it goes off in the other, registration and permission with it');
 r=await A.open();ok(r.on.join()==='netflix,c-cinema.example'&&r.waiting.length===0,'and the first browser keeps the rest');
 // ---- the "longer than" setting ----
 await A.send({sc:'setMin',minMinutes:20});r=await Bb.open();ok(r.minMinutes===20,'"Ask for videos longer than" follows too');
 // ---- a browser that already had sites joins: nothing is lost on either side ----
 const C=browser(await tok(),{sites:['youtube','c-old.example'],custom:[{id:'c-old.example',name:'old.example',matches:['*://*.old.example/*']}]});
 r=await C.open();s=(await J('/api/me/sites',null,A.store.local.token)).d;
 ok(r.on.indexOf('youtube')>=0&&r.on.indexOf('c-old.example')>=0&&r.waiting.join()==='netflix,c-cinema.example'&&s.on.indexOf('youtube')>=0&&s.custom.some(x=>x.id==='c-old.example'),'a browser with its own list adds it to the account and keeps it; the account\'s sites wait for its tap');
 // ---- offline: a switch-off waits and is sent later, and the account does not bring the site back meanwhile ----
 r=await A.open();const had=r.on.slice();A.offline=true;
 await A.tap({id:'netflix',matches:NET.matches},false);r=await A.open();
 ok(r.on.indexOf('netflix')<0&&r.waiting.indexOf('netflix')<0&&A.store.local.unsent.length===1&&(await J('/api/me/sites',null,Bb.store.local.token)).d.on.indexOf('netflix')>=0,'offline, a switch-off holds in that browser and waits to be sent; it is not offered back');
 await A.tap(NET,true);await A.tap({id:'netflix',matches:NET.matches},false);ok(A.store.local.unsent.length===1&&A.store.local.unsent[0].on===false,'changing its mind offline keeps one word per site, the newest');
 A.offline=false;r=await A.open();s=(await J('/api/me/sites',null,Bb.store.local.token)).d;
 ok(s.on.indexOf('netflix')<0&&A.store.local.unsent.length===0&&r.on.indexOf('netflix')<0&&r.waiting.indexOf('netflix')<0&&had.filter(x=>x!=='netflix').every(x=>r.on.indexOf(x)>=0),'back online it is sent first: off on the account, the rest untouched');
 r=await Bb.open();ok(r.on.indexOf('netflix')<0,'and the other browser follows');
 // ---- signed out: the list is the browser's own again, and nothing is sent ----
 await C.send({sc:'signout'});const before=(await J('/api/me/sites',null,A.store.local.token)).d.rev;
 await C.tap({id:'hulu',matches:['*://*.hulu.com/*']},true);
 ok((await J('/api/me/sites',null,A.store.local.token)).d.rev===before&&C.store.local.acct===null,'signed out, a change stays in that browser');
 // ---- an older server without the list: the extension works as before ----
 const old=browser('t',{server:'http://127.0.0.1:9'});r=await old.open();await old.tap(NET,true);r=await old.send({sc:'sites'});
 ok(r.on.join()==='netflix'&&r.waiting.length===0,'with no list on the server, the browser keeps its own');
 // ---- what arrives from the account is checked again ----
 const bad=[{id:'c-x',name:'x',matches:['*://*/*']},{id:'c-x',name:'x',matches:['<all_urls>']},{id:'c-x',name:'x',matches:['*://*.com/*']},{id:'c-x',name:'x',matches:['*://*.github.io/*']},
  {id:'c-x',name:'x',matches:['*://example.com/*','https://*/*']},{id:'netflix',name:'x',matches:['*://example.com/*']},{id:'c-x',name:'',matches:['*://example.com/*']},
  {id:'p-x',name:'x',matches:['*://example.com/*']},{id:'p-x',name:'x',matches:['*://example.com/*'],page:{host:'other.com',path:'/a',q:[]}}];
 ok(bad.every(d=>sx.cleanSite(d)===null),'a site from the account that names every website, a whole shared host, or a page on another host is dropped');
 const sly=sx.cleanSite({id:'p-x',name:'x',matches:['*://example.com/*'],page:{host:'example.com',path:'/film/9',q:[]},scripts:['*://example.com/*','*://evil.example/film/9*','*://example.com/film/9*'],frames:['*://*/*','*://*.vidhost.net/*'],extra:1});
 ok(sly&&sly.scripts.join()==='*://example.com/film/9*'&&sly.frames.join()==='*://*.vidhost.net/*'&&!('extra' in sly),'a page from the account keeps only its own address and a real player host');
 const own=sx.cleanSite(Object.assign({id:pg.id},PAGE.custom));ok(own&&own.scripts.join()===pg.scripts.join()&&own.matches.join()===pg.matches.join()&&own.page.path===pg.page.path&&own.frames.length===1,'what the extension itself wrote passes whole');

 // ---- the popup ----
 let pw;try{pw=require('playwright')}catch(e){pw=require(path.join(process.env.PW_DIR||'/home/user/qa/harness','node_modules/playwright'))}
 const T={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',svg:'image/svg+xml',woff2:'font/woff2'};
 const web=await new Promise(res=>{const s=http.createServer((q,r)=>{const f=path.join(EXT,decodeURIComponent(q.url.split('?')[0]));if(!f.startsWith(EXT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[f.split('.').pop()]||'application/octet-stream'});fs.createReadStream(f).pipe(r)});s.listen(0,()=>res(s))});
 const b=await pw.chromium.launch();
 for(const lights of [0,1]){const L=lights?'Lights On':'Lights Off';
  const p=await b.newPage({viewport:{width:400,height:600},deviceScaleFactor:shots?2:1});
  await p.addInitScript(s=>{window.__SC=s},{lights,tab:'chrome://newtab/',waiting:['hulu','p-acct'],account:[{id:'p-acct',name:'film-example.com',matches:['*://film-example.com/*','*://www.film-example.com/*'],scripts:['*://film-example.com/film/the-conjuring*'],page:{host:'film-example.com',path:'/film/the-conjuring',q:[]}}]});
  await p.addInitScript({path:path.join(__dirname,'ext-popup-stub.js')});
  await p.addInitScript(()=>{window.__sent=[];window.__asked=[];const t=setInterval(()=>{if(window.chrome&&chrome.runtime&&!chrome.runtime.__w){const o=chrome.runtime.sendMessage;chrome.runtime.sendMessage=m=>{window.__sent.push(m);return o(m)};const q=chrome.permissions.request;chrome.permissions.request=x=>{window.__asked.push(x.origins);return q(x)};chrome.runtime.__w=1;clearInterval(t)}},5)});
  await p.goto('http://localhost:'+web.address().port+'/popup/popup.html');await p.waitForTimeout(900);await p.evaluate(()=>document.fonts.ready);await p.click('#tStream');await p.waitForTimeout(150);
  let v=await p.evaluate(()=>{const rows=[...document.querySelectorAll('#sites .row')].map(b=>({id:b.dataset.id,on:b.getAttribute('aria-checked'),t:b.querySelector('small').textContent,cut:b.querySelector('small').scrollWidth>b.querySelector('small').clientWidth+1}));return{first:rows[0],hulu:rows.find(x=>x.id==='hulu'),prime:rows.find(x=>x.id==='prime'),n:document.getElementById('nStream').textContent,docH:document.documentElement.scrollHeight}});
  ok(v.first.id==='p-acct'&&v.first.on==='false'&&v.first.t==='On your account. Tap to switch on'&&!v.first.cut&&v.hulu.t===v.first.t&&v.prime.t==='Off'&&v.docH<=600,L+': a site waiting from the account stands in the list, off, "'+v.first.t+'", whole');
  if(shots)await p.screenshot({path:path.join(os.tmpdir(),'ext-acct-'+lights+'.png')});
  await p.click('#sites .row[data-id="p-acct"]');await p.waitForTimeout(250);
  const sent=await p.evaluate(()=>window.__sent.filter(m=>m.sc==='setSite')),asked=await p.evaluate(()=>window.__asked);
  ok(sent.length===1&&sent[0].id==='p-acct'&&sent[0].on===true&&sent[0].custom.page.path==='/film/the-conjuring'&&asked.length===1&&asked[0].join()==='*://film-example.com/*,*://www.film-example.com/*',L+': one tap asks Chrome for that site and switches it on as the page it was');
  ok(await p.evaluate(()=>document.querySelector('#sites .row[data-id="p-acct"] small').textContent==='Only /film/the-conjuring'),L+': then it reads "Only /film/the-conjuring"');
  await p.close()}
 await b.close();web.close();
}catch(e){ok(false,'the test ran',String(e&&e.stack||e))}
done()})();
