// Regression test: "Stop WIREing" in the popup must end the Watch even when the film tab's script
// is alive but no longer in its live phase (tab reloaded, or moved to another page of the site).
// Run: node ext-stop.test.js <path-to-extension-folder>   (exit 0 = pass)
const fs=require('fs'),vm=require('vm'),path=require('path');
const ext=path.resolve(process.argv[2]||'.');
const posted=[];let listener;
const store={local:{token:'t',server:'https://x.test'},session:{live:{id:42,tab:7,playing:true}}};
const area=k=>({get:async d=>{const o={};if(typeof d==='string')o[d]=store[k][d];else if(Array.isArray(d))d.forEach(x=>o[x]=store[k][x]);else for(const x in d)o[x]=x in store[k]?store[k][x]:d[x];return JSON.parse(JSON.stringify(o))},set:async o=>{Object.assign(store[k],JSON.parse(JSON.stringify(o)))}});
const chrome={storage:{local:area('local'),session:area('session')},action:{setBadgeText(){},setBadgeBackgroundColor(){},setBadgeTextColor(){}},
 runtime:{getURL:()=>'chrome-extension://abc/',onMessage:{addListener:f=>listener=f},onStartup:{addListener(){}},onInstalled:{addListener(){}},sendMessage:async()=>{}},
 alarms:{create(){},onAlarm:{addListener(){}}},permissions:{contains:async()=>true,remove:async()=>{}},scripting:{getRegisteredContentScripts:async()=>[],unregisterContentScripts:async()=>{},registerContentScripts:async()=>{},executeScript:async()=>{}},
 // the film tab exists and has a listener, but its script is idle: Chrome resolves with undefined
 tabs:{sendMessage:async()=>(process.env.FILM_LIVE?{ended:true}:undefined),create(){},query:async()=>[]}};
const ctx={chrome,console,URL,setTimeout,clearTimeout,Date,Math,JSON,Promise,navigator:{platform:'Linux'},btoa:s=>Buffer.from(s,'binary').toString('base64'),
 fetch:async(u,o)=>{posted.push({u,body:o&&o.body?JSON.parse(o.body):null});return {ok:true,status:200,json:async()=>({server_ms:Date.now(),devices:{},current_watch:null})}},
 importScripts:f=>vm.runInContext(fs.readFileSync(path.join(ext,f),'utf8'),ctx)};
vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(ext,'background.js'),'utf8'),ctx);
(async()=>{const reply=await new Promise(res=>listener({sc:'stopFromPopup'},{url:'chrome-extension://abc/popup/popup.html'},res));
 await new Promise(r=>setTimeout(r,300));
 const ended=posted.some(p=>/\/api\/watches\/42\/events$/.test(p.u)&&p.body&&p.body.kind==='end');
 const live=store.session.live;
 console.log('reply',JSON.stringify(reply),'| end event sent:',ended,'| live cleared:',live===null);
 if(process.env.FILM_LIVE){if(ended){console.error('FAIL: the film tab already ended it, the worker must not end it twice');process.exit(1)}console.log('PASS (live film tab ends it itself)');return}
 if(!ended||live!==null){console.error('FAIL: the Watch was not ended');process.exit(1)}console.log('PASS')})();
