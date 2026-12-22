// One route for WIRE up (APP-29), the extension's part: a press on a cassette reaches the worker, which opens the
// film's page when asked, says which film it sees, and hands the film card the choices already made.
// Run: node ext-start.test.js <path-to-extension-folder>   (exit 0 = pass)
const fs=require('fs'),vm=require('vm'),path=require('path');
const ext=path.resolve(process.argv[2]||'.');
let listener,fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const store={local:{token:'t',server:'https://x.test'},session:{}};
const area=k=>({get:async d=>{const o={};for(const x in d)o[x]=x in store[k]?store[k][x]:d[x];return JSON.parse(JSON.stringify(o))},set:async o=>{Object.assign(store[k],JSON.parse(JSON.stringify(o)))}});
const made=[],told=[],posted=[];let srv={start:null,film:null,watch:null},tabsOpen={7:1};
const view=()=>JSON.parse(JSON.stringify(srv));
const chrome={storage:{local:area('local'),session:area('session')},action:{setBadgeText(){},setBadgeBackgroundColor(){},setBadgeTextColor(){}},
 runtime:{getURL:()=>'chrome-extension://abc/',getManifest:()=>({version:'0.3.25'}),onMessage:{addListener:f=>listener=f},onStartup:{addListener(){}},onInstalled:{addListener(){}},sendMessage:async()=>{}},
 alarms:{create(){},onAlarm:{addListener(){}}},permissions:{contains:async()=>true,remove:async()=>{}},scripting:{getRegisteredContentScripts:async()=>[],unregisterContentScripts:async()=>{},registerContentScripts:async()=>{}},
 windows:{update:async()=>{}},
 tabs:{sendMessage:async(id,m)=>{told.push({id,m})},create:async o=>{made.push(o.url);return {id:9}},query:async()=>[],get:async id=>{if(!tabsOpen[id])throw new Error('gone');return {id}},update:async id=>({id,windowId:1})}};
const ctx={chrome,console,URL,setTimeout,clearTimeout,Date,Math,JSON,Promise,encodeURIComponent,navigator:{platform:'Win32'},btoa:s=>Buffer.from(s,'binary').toString('base64'),
 fetch:async(u,o)=>{const p=u.replace('https://x.test',''),b=o&&o.body?JSON.parse(o.body):null;posted.push({p,b});
  if(p==='/api/wire/start/seen'&&srv.start){if(b.opened)srv.start.opened=true;if(b.cant_open)srv.start.cant_open=true;srv.film=b.open?{title:b.title,service:b.service,match:!b.title||b.title.toLowerCase().includes(srv.start.title.toLowerCase())}:null}
  return {ok:true,status:200,json:async()=>p.startsWith('/api/wire/start')?view():({server_ms:Date.now(),devices:{},current_watch:null,wire_start:srv.start})}},
 importScripts:f=>vm.runInContext(fs.readFileSync(path.join(ext,f),'utf8'),ctx)};
vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(ext,'background.js'),'utf8'),ctx);
const send=(m,sender)=>new Promise(res=>listener(m,sender,res));
const SITE={url:'https://x.test/room.html',tab:{id:3}},FILM={url:'https://www.netflix.com/watch/1',tab:{id:7}};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 ok(vm.runInContext('[siteOf("Netflix"),siteOf("Amazon Prime Video"),siteOf("Disney Plus"),siteOf("Apple TV Plus"),siteOf("HBO Max"),siteOf("Some Cinema"),siteOf("")].join()',ctx)==='netflix,prime,disney,appletv,max,,','the ticket\'s service names map to the streaming list');
 // a page that is not Scenapse may not drive it
 let r=await send({sc:'startNow'},{url:'https://evil.example/x',tab:{id:5}});ok(r&&r.error,'only the Scenapse site may say WIRE up was pressed');
 // pressed, nothing asked to open: nothing opens
 srv.start={title:'Sinners',how:'splice',service:'Netflix',open_asked:false,opened:false,cant_open:false};
 r=await send({sc:'startNow'},SITE);ok(made.length===0&&store.session.start&&store.session.start.how==='splice','a press is remembered, and no page opens by itself');
 // "Open it in Chrome": the service's own search for the film
 srv.start.open_asked=true;await send({sc:'startNow'},SITE);
 ok(made.length===1&&made[0]==='https://www.netflix.com/search?q=Sinners','asked to open: Netflix\'s search for the film opens');
 ok(posted.some(x=>x.p==='/api/wire/start/seen'&&x.b.opened),'and the server hears it was opened');
 await send({sc:'startNow'},SITE);ok(made.length===1,'it opens once, not on every check');
 // the film script sees another film, then the right one
 r=await send({sc:'filmSeen',title:'Whiplash',service:'Netflix'},FILM);ok(!r.start,'another film: the card keeps its own question');
 r=await send({sc:'filmSeen',title:'Sinners',service:'Netflix'},FILM);ok(r.start&&r.start.how==='splice','the right film: the card gets the choices already made');
 await send({sc:'startNow'},SITE);ok(told.some(x=>x.id===7&&x.m.scenapseStart&&x.m.scenapseStart.how==='splice'),'a film already waiting at its question is told too');
 r=await send({sc:'startGoto'},SITE);ok(r.ok,'Go to the film brings its tab forward');
 // a service the extension has no address for
 made.length=0;srv={start:{title:'Sinners',how:'single',service:'Corner Cinema',open_asked:true,opened:false,cant_open:false},film:null,watch:null};tabsOpen={};
 await send({sc:'startNow'},SITE);ok(made.length===0&&srv.start.cant_open,'an unknown service: nothing opens, and it says so');
 // the press is gone (cancelled or the Watch opened): forgotten
 srv={start:null,film:null,watch:null};await send({sc:'startNow'},SITE);ok(store.session.start===null,'a finished press is forgotten');
 await wait(50);console.log(fail?fail+' FAILED':'ALL PASS');process.exit(fail?1:0)})();
