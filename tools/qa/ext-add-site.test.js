// Add a site by its link (EXT-19): a link to a site's front door adds the site; a link to one page asks first,
// every film on that site or just this page. A page added alone gets the film script on that address only.
// Run: node ext-add-site.test.js [--shots]   (exit 0 = pass)
const fs=require('fs'),vm=require('vm'),path=require('path'),http=require('http'),os=require('os');
const EXT=path.join(__dirname,'../../extension');let fail=0;const ok=(c,m,why)=>{console.log((c?'PASS ':'FAIL ')+m+(c||!why?'':'\n     '+why));if(!c)fail++};
const shots=process.argv.includes('--shots');
(async()=>{
// ---- 1. reading a link ----
const sx={URL,URLSearchParams};sx.self=sx;vm.createContext(sx);vm.runInContext(fs.readFileSync(path.join(EXT,'sites.js'),'utf8'),sx);
const P=s=>sx.parseLink(s),pg=s=>sx.pageOf(P(s));
ok(P('example.com')&&P('example.com').hostname==='example.com','a bare "example.com" is read as a link');
ok(!P('watch this film')&&!P('')&&!P('ftp://example.com/x')&&!P('javascript:alert(1)')&&!P('https://a:b@example.com/'),'a sentence, an empty field and odd schemes are not links');
ok(pg('https://example.com/')===null&&pg('https://example.com/?utm_source=x')===null,'a front door (also with tracking words) is the whole site, no question');
ok(pg('https://www.example.com/film/the-conjuring/').path==='/film/the-conjuring','a film link is one page');
const yt=sx.pageScope(P('https://www.video.example/watch?v=abc123&t=90'));
ok(sx.pageMatches('https://video.example/watch?t=5&v=abc123',yt.page)&&!sx.pageMatches('https://video.example/watch?v=zzz',yt.page)&&!sx.pageMatches('https://video.example/watch',yt.page),'a page told apart by ?v= is that film only, at any start time, with or without www');
const one=sx.pageScope(P('https://example.com/film/the-conjuring'));
ok(!sx.pageMatches('https://example.com/film/the-conjuring-2',one.page)&&!sx.pageMatches('https://example.com/',one.page)&&sx.pageMatches('https://www.example.com/film/the-conjuring/#t',one.page),'the next film on the same site is not that page');
ok(one.scripts.join()==='*://example.com/film/the-conjuring*,*://www.example.com/film/the-conjuring*'&&one.matches.every(m=>!/\*\./.test(m)),'the film script is registered for that address, never "*.site"');
const tk=sx.pageScope(P('https://example.com/film/9?token=abc&session=1&autoplay=1'));
ok(tk.page.q.length===0&&sx.pageMatches('https://example.com/film/9?token=zzz',tk.page)&&pg('https://example.com/?session=1')===null,'words after "?" that change each visit (a session token) are not part of the page');
const hs=sx.pageScope(P('https://example.com/#/film/9'));
ok(hs.page.hash==='#/film/9'&&pg('https://example.com/#reviews')===null&&sx.pageMatches('https://www.example.com/#/film/9?x=1',hs.page)&&!sx.pageMatches('https://example.com/#/film/10',hs.page)&&!sx.pageMatches('https://example.com/',hs.page),'a film kept after "#" is one page; a jump mark like #reviews is not');
ok(hs.scripts.length===0&&sx.pageScope(P('https://example.com/?v=abc')).scripts.length===0&&hs.id!==sx.pageScope(P('https://example.com/#/film/10')).id,'a page told apart only after "?" or "#" is never registered for the whole site');
ok(P('https://youtu.be/dQw4w9WgXcQ?t=4').href==='https://www.youtube.com/watch?v=dQw4w9WgXcQ'&&sx.shortLink(P('https://bit.ly/3abc'))&&!sx.shortLink(P('https://example.com/x')),'youtu.be is read as its YouTube film; other short links are told apart');
const sh=u=>{const x=sx.showOf(P(u));return x&&x.path};
ok(sh('https://tv.example/show/dark/season-1/episode-3')==='/show/dark'&&sh('https://tv.example/dark/s01e03')==='/dark'&&sh('https://tv.example/series/dark/ep/3')==='/series/dark'&&sh('https://tv.example/watch/dark/2x05')==='/watch/dark'&&sh('https://tv.example/dark/season/2/episode/1')==='/dark','an episode link names its show');
ok(sh('https://tv.example/film/the-conjuring')===null&&sh('https://tv.example/season-1/episode-3')===null&&sh('https://tv.example/film/episodes')===null&&sh('https://tv.example/film/series-of-unfortunate-events')===null,'a film link, or an episode with no show before it, offers no show');
const dk=sx.pageScope(P('https://tv.example/show/dark/season-1/episode-3'),sx.showOf(P('https://tv.example/show/dark/season-1/episode-3')));
ok(sx.pageMatches('https://www.tv.example/show/dark/season-2/episode-8?t=3',dk.page)&&sx.pageMatches('https://tv.example/show/dark',dk.page)&&!sx.pageMatches('https://tv.example/show/darker/season-1/episode-1',dk.page)&&!sx.pageMatches('https://tv.example/show/other/season-1/episode-3',dk.page)&&dk.scripts[0]==='*://tv.example/show/dark*'&&dk.id!==sx.pageScope(P('https://tv.example/show/dark')).id,'a show is every episode under its path and no other show');
const gh=sx.pageScope(P('https://someone.github.io/cinema/film.html'));
ok(gh.matches.join()==='*://someone.github.io/*','on shared hosting a page stays on its own host');

// ---- 2. the worker ----
const store={local:{token:'t',server:'https://x.test'},session:{}};
const area=k=>({get:async d=>{const o={};for(const x in d)o[x]=x in store[k]?store[k][x]:d[x];return JSON.parse(JSON.stringify(o))},set:async o=>{Object.assign(store[k],JSON.parse(JSON.stringify(o)))}});
let listener,reg=[],removed=[],injected=[],open=[];
const chrome={storage:{local:area('local'),session:area('session')},action:{setBadgeText(){},setBadgeBackgroundColor(){},setBadgeTextColor(){}},
 runtime:{getURL:()=>'chrome-extension://abc/',getManifest:()=>({version:'0'}),onMessage:{addListener:f=>listener=f},onStartup:{addListener(){}},onInstalled:{addListener(){}},sendMessage:async()=>{}},
 alarms:{create(){},onAlarm:{addListener(){}}},permissions:{contains:async()=>true,remove:async o=>{removed.push(...o.origins)}},
 scripting:{getRegisteredContentScripts:async()=>reg.slice(),unregisterContentScripts:async o=>{reg=reg.filter(x=>o.ids.indexOf(x.id)<0)},registerContentScripts:async a=>{reg.push(...a)},executeScript:async o=>{injected.push(o.target.tabId)}},
 windows:{update:async()=>{}},tabs:{sendMessage:async()=>{},create:async()=>({id:9}),query:async()=>open,get:async id=>({id}),update:async id=>({id})}};
const ctx={chrome,console,URL,URLSearchParams,setTimeout,clearTimeout,Date,Math,JSON,Promise,Object,encodeURIComponent,navigator:{platform:'Win32'},btoa:s=>Buffer.from(s,'binary').toString('base64'),
 fetch:async()=>({ok:true,status:200,json:async()=>({server_ms:Date.now(),devices:{},current_watch:null})}),importScripts:f=>vm.runInContext(fs.readFileSync(path.join(EXT,f),'utf8'),ctx)};
vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(EXT,'background.js'),'utf8'),ctx);
const POP={url:'chrome-extension://abc/popup/popup.html'};
const send=(m,sender)=>new Promise(res=>listener(m,sender||POP,res));
const cust=s=>({name:s.dom,matches:s.matches,page:s.page,scripts:s.scripts});
const at=u=>send({sc:'siteFor',url:u},{url:u,tab:{id:4,url:u},frameId:0}).then(r=>r&&r.site);
const two=sx.pageScope(P('https://example.com/film/sinners'));
open=[{id:1,url:'https://example.com/film/the-conjuring'},{id:2,url:'https://example.com/film/sinners'},{id:3,url:'https://example.com/'}];
let r=await send({sc:'setSite',id:one.id,on:true,custom:cust(one)});
ok(r&&r.on&&r.on.indexOf(one.id)>=0&&r.custom.length===1,'Just this page is kept on the list');
ok(reg.length===1&&reg[0].matches.join()===one.scripts.join(),'the film script is registered on that page alone ('+(reg[0]&&reg[0].matches.join(' '))+')');
ok(injected.join()==='1','of three open tabs on the site, only the one on that page gets the script now');
ok(!!(await at('https://example.com/film/the-conjuring'))&&!(await at('https://example.com/film/sinners'))&&!(await at('https://example.com/')),'the worker answers for that page and for no other page of the site');
await send({sc:'setSite',id:two.id,on:true,custom:cust(two)});
ok(!!(await at('https://example.com/film/sinners'))&&reg.length===2,'a second page of the same site is added beside it');
removed=[];await send({sc:'setSite',id:two.id,on:false});
ok(removed.length===0&&!(await at('https://example.com/film/sinners'))&&!!(await at('https://example.com/film/the-conjuring')),'switching one page off leaves the other working, with the site permission kept');
injected=[];r=await send({sc:'setSite',id:'c-example.com',on:true,custom:{name:'example.com',matches:['*://*.example.com/*']}});
ok(r.custom.length===1&&r.custom[0].id==='c-example.com'&&reg.length===1&&reg[0].matches.join()==='*://*.example.com/*','Every film on the site replaces its single pages');
ok(!!(await at('https://example.com/film/sinners'))&&!!(await at('https://www.example.com/')),'and the whole site answers');
removed=[];await send({sc:'setSite',id:'c-example.com',on:false});ok(removed.join()==='*://*.example.com/*'&&reg.length===0,'switched off, the site and its permission are gone');
const nf=sx.pageScope(P('https://www.netflix.com/watch/80100172'));
await send({sc:'setSite',id:nf.id,on:true,custom:{name:'Netflix',matches:nf.matches,page:nf.page,scripts:nf.scripts}});
r=await at('https://www.netflix.com/watch/80100172');
ok(r&&r.idRe&&r.name==='Netflix'&&r.page&&!(await at('https://www.netflix.com/watch/1')),'one page of a listed service still reads its title the service\'s way, and only there');
// a page kept after "#": no registration, the worker answers on that route only
reg=[];await send({sc:'setSite',id:hs.id,on:true,custom:cust(hs)});
ok(!reg.some(x=>x.id==='film-'+hs.id)&&!!(await at('https://example.com/#/film/9'))&&!(await at('https://example.com/#/film/10'))&&!(await at('https://example.com/')),'a "#" page: nothing registered, the worker answers on that route and no other');
await send({sc:'setSite',id:hs.id,on:false});
// a player in a frame from another host
const fp=sx.pageScope(P('https://example.org/watch/7')),fr=sx.frameScope(['embed.vidhost.net'],fp);
ok(fr.join()==='*://*.vidhost.net/*'&&sx.frameScope(['www.example.org'],{matches:['*://*.example.org/*']}).length===0&&sx.frameScope(['a.github.io'],fp).join()==='*://a.github.io/*','the player frame\'s host is its own site (one host on shared hosting), never the page\'s own');
reg=[];await send({sc:'setSite',id:fp.id,on:true,custom:Object.assign(cust(fp),{frames:fr})});
const inFrame=(frame,tab)=>send({sc:'siteFor',url:frame},{url:frame,tab:{id:4,url:tab},frameId:2}).then(r=>r&&r.site);
ok(reg.some(x=>x.id==='film-'+fp.id+'-frames'&&x.matches.join()===fr.join()),'the player\'s host is registered beside the page');
ok(!!(await inFrame('https://embed.vidhost.net/e/7','https://example.org/watch/7')),'the player frame answers while the tab is on the added page');
ok(!(await inFrame('https://embed.vidhost.net/e/8','https://example.org/watch/8'))&&!(await inFrame('https://embed.vidhost.net/e/7','https://blog.example.net/post'))&&!(await at('https://embed.vidhost.net/e/7')),'the same player on another page of the site, on another website, or opened by itself stays asleep');
removed=[];await send({sc:'setSite',id:fp.id,on:false});ok(removed.indexOf('*://*.vidhost.net/*')>=0&&removed.indexOf('*://example.org/*')>=0&&!reg.some(x=>/frames$/.test(x.id)&&x.id.indexOf(fp.id)>=0),'switched off, the player host\'s permission goes with the page\'s');
r=await send({sc:'setSite',id:nf.id,on:true,custom:cust(nf)},{url:'https://evil.example/x',tab:{id:5}});ok(r&&r.error,'a web page cannot add a site');

// ---- 3. the popup ----
let pw;try{pw=require('playwright')}catch(e){pw=require(path.join(process.env.PW_DIR||'/home/user/qa/harness','node_modules/playwright'))}
const T={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',svg:'image/svg+xml',woff2:'font/woff2'};
const srv=await new Promise(res=>{const s=http.createServer((q,r)=>{const f=path.join(EXT,decodeURIComponent(q.url.split('?')[0]));if(!f.startsWith(EXT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[f.split('.').pop()]||'application/octet-stream'});fs.createReadStream(f).pipe(r)});s.listen(0,()=>res(s))});
const b=await pw.chromium.launch();
const popup=async sc=>{const p=await b.newPage({viewport:{width:400,height:600},deviceScaleFactor:shots?2:1});await p.addInitScript(s=>{window.__SC=s},sc);await p.addInitScript({path:path.join(__dirname,'ext-popup-stub.js')});
 await p.addInitScript(()=>{window.__sent=[];window.__asked=[];const t=setInterval(()=>{if(window.chrome&&chrome.runtime&&!chrome.runtime.__w){const o=chrome.runtime.sendMessage;chrome.runtime.sendMessage=m=>{window.__sent.push(m);return o(m)};const q=chrome.permissions.request;chrome.permissions.request=x=>{window.__asked.push(x.origins);return q(x)};chrome.runtime.__w=1;clearInterval(t)}},5)});
 await p.goto('http://localhost:'+srv.address().port+'/popup/popup.html');await p.waitForTimeout(900);await p.evaluate(()=>document.fonts.ready);await p.click('#tStream');await p.waitForTimeout(150);return p};
const shot=async(p,n)=>{if(shots)await p.screenshot({path:path.join(os.tmpdir(),'ext-add-'+n+'.png')})};
const whole=p=>p.evaluate(()=>{const cut=[...document.querySelectorAll('#pStream .addf input,#pStream .pick b,#pStream .pick small,#addMsg,#addSite')].filter(e=>e.offsetParent&&e.tagName!=='INPUT'&&e.scrollWidth>e.clientWidth+1).map(e=>e.textContent);return{cut,docH:document.documentElement.scrollHeight}});
const sets=p=>p.evaluate(()=>window.__sent.filter(m=>m.sc==='setSite'));
for(const lights of [0,1]){const L=lights?'Lights On':'Lights Off';
 let p=await popup({lights,tab:'chrome://newtab/'});
 let v=await p.evaluate(()=>{const f=document.getElementById('addForm').getBoundingClientRect(),l=document.getElementById('sites').getBoundingClientRect(),c=document.querySelector('#pStream .cap').getBoundingClientRect();return{seen:f.height>=44&&f.top>=c.bottom&&f.bottom<=l.top&&f.bottom<560,ph:document.getElementById('addQ').placeholder}});
 ok(v.seen&&/link/.test(v.ph),L+': the field sits above the list, in view without scrolling ("'+v.ph+'")');await shot(p,'field-'+lights);
 await p.fill('#addQ','not a link');await p.press('#addQ','Enter');await p.waitForTimeout(100);
 ok(await p.evaluate(()=>!document.getElementById('addMsg').hidden&&document.getElementById('addPick').hidden)&&(await sets(p)).length===0,L+': words that are no link get one short line, nothing is added');
 await p.fill('#addQ','https://www.cinema-example.com/');await p.press('#addQ','Enter');await p.waitForTimeout(250);
 let s=await sets(p),a=await p.evaluate(()=>window.__asked);
 ok(s.length===1&&s[0].id==='c-cinema-example.com'&&!s[0].custom.page&&a.length===1&&a[0].join()==='*://*.cinema-example.com/*',L+': a front door link adds the whole site at once, after Chrome\'s own question');
 ok(await p.evaluate(()=>{const li=document.querySelector('#sites li');return li.textContent.includes('cinema-example.com')&&li.querySelector('.row').getAttribute('aria-checked')==='true'&&document.getElementById('addQ').value===''}),L+': it lands first in the list, switched on, and the field empties');
 await p.fill('#addQ','www.film-example.com/film/the-conjuring?utm_source=mail');await p.press('#addQ','Enter');await p.waitForTimeout(150);
 v=await p.evaluate(()=>({open:!document.getElementById('addPick').hidden,a:document.getElementById('pickT').textContent,o:document.getElementById('pickOneT').textContent,n:[...document.querySelectorAll('#addPick .opt')].filter(e=>e.offsetParent).length}));
 ok(v.open&&v.n===2&&v.a==='Add film-example.com'&&v.o==='Asks only on /film/the-conjuring'&&(await sets(p)).length===1,L+': a film link asks, two options, and adds nothing yet ("'+v.a+'" / "'+v.o+'")');
 let w=await whole(p);ok(!w.cut.length&&w.docH<=600,L+': every word of the question whole, popup '+w.docH+' px');await shot(p,'ask-'+lights);
 await p.click('#pickOne');await p.waitForTimeout(250);s=await sets(p);a=await p.evaluate(()=>window.__asked);
 ok(s.length===2&&s[1].custom.page&&s[1].custom.page.path==='/film/the-conjuring'&&a[1].every(x=>!/\*\./.test(x)),L+': Just this page adds that one address');
 ok(await p.evaluate(()=>{const li=document.querySelector('#sites li');return /Only \/film\/the-conjuring/.test(li.textContent)&&document.getElementById('addPick').hidden}),L+': its row says "Only /film/the-conjuring"');await shot(p,'one-'+lights);
 await p.fill('#addQ','film-example.com/film/sinners');await p.press('#addQ','Enter');await p.waitForTimeout(150);await p.click('#pickAll');await p.waitForTimeout(250);s=await sets(p);
 ok(s.length===3&&s[2].id==='c-film-example.com'&&!s[2].custom.page,L+': Every film on the site adds the site');
 await p.fill('#addQ','film-example.com/film/whiplash');await p.press('#addQ','Enter');await p.waitForTimeout(150);
 ok(await p.evaluate(()=>document.getElementById('addMsg').textContent==='film-example.com is already on')&&(await sets(p)).length===3,L+': a link to a site already on says so');
 await p.fill('#addQ','https://bit.ly/3abc');await p.press('#addQ','Enter');await p.waitForTimeout(150);
 ok(await p.evaluate(()=>document.getElementById('addMsg').textContent==='Short link. Open it, then add it from its tab'&&document.getElementById('addPick').hidden),L+': a short link says what to do and adds nothing');
 let w2=await whole(p);ok(!w2.cut.length,L+': that line is whole');
 await p.fill('#addQ','other-example.com/#/film/9');await p.press('#addQ','Enter');await p.waitForTimeout(150);
 ok(await p.evaluate(()=>!document.getElementById('addPick').hidden&&document.getElementById('pickOneT').textContent==='Asks only on /#/film/9'),L+': a link with the film after "#" asks, "Asks only on /#/film/9"');
 await p.fill('#addQ','tv-example.com/show/dark/season-1/episode-3');await p.press('#addQ','Enter');await p.waitForTimeout(150);
 v=await p.evaluate(()=>({n:[...document.querySelectorAll('#addPick .opt')].filter(e=>e.offsetParent).map(e=>e.querySelector('b').textContent).join(' | '),t:document.getElementById('pickShowT').textContent,docH:document.documentElement.scrollHeight}));
 ok(v.n==='Every film on this site | Just this show | Just this page'&&v.t==='Asks on every episode under /show/dark',L+': an episode link offers three, "'+v.t+'"');
 w2=await whole(p);ok(!w2.cut.length&&v.docH<=600,L+': the three options whole, popup '+v.docH+' px');await shot(p,'show-'+lights);
 const nb=(await sets(p)).length;await p.click('#pickShow');await p.waitForTimeout(250);s=await sets(p);
 ok(s.length===nb+1&&s[nb].custom.page.prefix===true&&s[nb].custom.page.path==='/show/dark'&&await p.evaluate(()=>document.querySelector('#sites li small').textContent==='Every episode under /show/dark'),L+': Just this show adds the show, its row reads "Every episode under /show/dark"');
 await p.fill('#addQ','https://www.tv-example.com/show/dark/season-2/episode-1');await p.press('#addQ','Enter');await p.waitForTimeout(150);
 ok(await p.evaluate(()=>document.getElementById('addMsg').textContent==='That show is already on'),L+': another episode of a show already on says so');
 await p.fill('#addQ','netflix.com/watch/80100172');await p.press('#addQ','Enter');await p.waitForTimeout(150);
 ok(await p.evaluate(()=>document.getElementById('addMsg').textContent==='Netflix is already on'),L+': a link to a listed service that is on says so');
 await p.fill('#addQ','https://www.hulu.com/watch/abc');await p.press('#addQ','Enter');await p.waitForTimeout(150);await p.click('#pickAll');await p.waitForTimeout(250);s=await sets(p);
 ok(s[s.length-1].id==='hulu'&&!s[s.length-1].custom,L+': Every film on a listed service flips that service\'s own switch');
 await p.close();
 // the open tab's site: one press, the same question
 p=await popup({lights});
 v=await p.evaluate(()=>{const e=document.getElementById('addSite');return{t:e.textContent,seen:!e.hidden}});ok(v.seen&&/^Add .+, open in this tab$/.test(v.t),L+': the open tab\'s site is offered ("'+v.t+'")');
 w=await whole(p);ok(!w.cut.length,L+': that line is whole');
 await p.click('#addSite');await p.waitForTimeout(150);
 ok(await p.evaluate(()=>!document.getElementById('addPick').hidden&&/^Add example\.com$/.test(document.getElementById('pickT').textContent)&&document.getElementById('addSite').hidden),L+': pressing it on a film page asks the same question');
 w=await whole(p);ok(!w.cut.length&&w.docH<=600,L+': with a long site name the options stay whole, popup '+w.docH+' px');await shot(p,'tab-'+lights);
 await p.close();
 // the open tab's player sits in a frame from another host: one question from Chrome covers both
 p=await popup({lights,tab:'https://www.film-example.com/watch/7',player:'embed.vidhost.net'});await p.click('#addSite');await p.waitForTimeout(200);await p.click('#pickOne');await p.waitForTimeout(250);
 s=await sets(p);a=await p.evaluate(()=>window.__asked);
 ok(s.length===1&&s[0].custom.frames.join()==='*://*.vidhost.net/*'&&a.length===1&&a[0].indexOf('*://*.vidhost.net/*')>=0&&a[0].length===3,L+': added from the open tab, the page\'s player host is asked for in the same question');await p.close();
 // which frame is the player: the one that asks for full screen and is named like a player, not the larger advert
 p=await popup({lights,tab:'https://www.film-example.com/watch/7',frames:[{host:'bigads.example',score:0,area:900000},{host:'embed.vidhost.net',score:6,area:230400}]});await p.click('#addSite');await p.waitForTimeout(200);await p.click('#pickOne');await p.waitForTimeout(250);
 s=await sets(p);ok(s.length===1&&s[0].custom.frames.join()==='*://*.vidhost.net/*',L+': of two frames the player is taken, not the larger one');await p.close();
 // a player one frame deeper: the first host is allowed, the look now reaches inside it and finds the next
 const pd={id:'p-d',name:'film-example.com',matches:['*://film-example.com/*','*://www.film-example.com/*'],scripts:['*://film-example.com/watch/7*'],page:{host:'film-example.com',path:'/watch/7',q:[]},frames:['*://*.vidhost.net/*']};
 p=await popup({lights,tab:'https://www.film-example.com/watch/7',frames:[{host:'embed.vidhost.net',score:6,area:230400},{host:'cdn.deepplayer.io',score:4,area:230400}],custom:[pd],on:['p-d']});
 v=await p.evaluate(()=>{const e=document.getElementById('addSite');return{t:e.textContent,seen:!e.hidden}});ok(v.seen&&v.t==="Allow the player, cdn.deepplayer.io",L+': a player a frame deeper is offered next ("'+v.t+'")');
 await p.click('#addSite');await p.waitForTimeout(300);s=await sets(p);ok(s.length===1&&s[0].custom.frames.join()==='*://*.deepplayer.io/*',L+': one more press allows it');await p.close();
 p=await popup({lights,tab:'https://www.film-example.com/watch/7',frames:[{host:'embed.vidhost.net',score:6,area:230400},{film:true}],custom:[pd],on:['p-d']});
 ok(await p.evaluate(()=>document.getElementById('addSite').hidden),L+': once the film is found inside, nothing more is asked');await p.close();
 // a page added by a pasted link, opened later: the popup offers to allow its player
 const pe={id:'p-x',name:'film-example.com',matches:['*://film-example.com/*','*://www.film-example.com/*'],scripts:['*://film-example.com/watch/7*'],page:{host:'film-example.com',path:'/watch/7',q:[]}};
 p=await popup({lights,tab:'https://www.film-example.com/watch/7',player:'embed.vidhost.net',custom:[pe],on:['p-x']});
 v=await p.evaluate(()=>{const e=document.getElementById('addSite');return{t:e.textContent,seen:!e.hidden}});ok(v.seen&&v.t==="Allow the player, embed.vidhost.net",L+': "'+v.t+'"');
 v=await p.evaluate(()=>{const e=document.getElementById('addSite'),w=document.querySelector('#sites small.warn');return{cls:e.className,row:w&&w.textContent}});ok(/btn/.test(v.cls)&&v.row==='Needs one more OK for its player',L+': the ask is a button and the site\'s row says what is missing ("'+v.row+'")');await shot(p,'allow-'+(L==='Lights On'?1:0));
 w=await whole(p);ok(!w.cut.length&&w.docH<=600,L+': that line is whole');await shot(p,'player-'+lights);
 await p.click('#addSite');await p.waitForTimeout(300);s=await sets(p);a=await p.evaluate(()=>window.__asked);
 ok(s.length===1&&s[0].id==='p-x'&&s[0].custom.frames.join()==='*://*.vidhost.net/*'&&a[0].join()==='*://*.vidhost.net/*'&&await p.evaluate(()=>document.getElementById('addSite').hidden),L+': one press allows it and the line goes');
 await p.close()}
await b.close();srv.close();
// ---- 4. the real extension in a real Chromium: a page added alone gets the film card, its neighbours get nothing ----
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'sc-add-')),ext=path.join(tmp,'ext');fs.cpSync(EXT,ext,{recursive:true});
// leave to run on the local film site (on a real site the viewer grants that in the popup)
const mf=JSON.parse(fs.readFileSync(path.join(ext,'manifest.json'),'utf8'));mf.host_permissions.push('*://127.0.0.1/*','*://localhost/*','*://deep.test/*');fs.writeFileSync(path.join(ext,'manifest.json'),JSON.stringify(mf));
const film=fs.readFileSync(path.join(__dirname,'fixtures','film-5min.webm'));
const site=await new Promise(res=>{const s=http.createServer((q,r)=>{if(q.url.indexOf('/film.webm')===0){r.writeHead(200,{'Content-Type':'video/webm','Content-Length':film.length});return r.end(film)}
 r.writeHead(200,{'Content-Type':'text/html'});
 if(q.url.indexOf('/deep/')===0)return r.end('<!doctype html><title>Deep</title><body style="margin:0;background:#111"><iframe allow="autoplay" src="http://localhost:'+s.address().port+'/mid" style="width:640px;height:360px;border:0"></iframe></body>');
 if(q.url.indexOf('/mid')===0)return r.end('<!doctype html><title>Mid</title><body style="margin:0"><iframe allow="autoplay" src="http://deep.test:'+s.address().port+'/player" style="width:640px;height:360px;border:0"></iframe></body>');
 if(q.url.indexOf('/frame/')===0)return r.end('<!doctype html><title>Framed</title><body style="margin:0;background:#111"><iframe allow="autoplay" src="http://localhost:'+s.address().port+'/player" style="width:640px;height:360px;border:0"></iframe></body>');
 if(q.url.indexOf('/app')===0)return r.end('<!doctype html><title>One page site</title><body style="margin:0;background:#111"><video id="v" src="/film.webm" playsinline style="width:640px;height:360px"></video></body>');
 r.end('<!doctype html><title>The Conjuring</title><body style="margin:0;background:#111"><video id="v" src="/film.webm" autoplay playsinline style="width:640px;height:360px"></video></body>')});s.listen(0,'127.0.0.1',()=>res(s))});
const F='http://127.0.0.1:'+site.address().port;let cx=null;
try{cx=await pw.chromium.launchPersistentContext(path.join(tmp,'profile'),{channel:'chromium',headless:true,args:['--disable-extensions-except='+ext,'--load-extension='+ext,'--autoplay-policy=no-user-gesture-required','--host-resolver-rules=MAP deep.test 127.0.0.1']});
 const sw=cx.serviceWorkers()[0]||await cx.waitForEvent('serviceworker',{timeout:15000}),id=new URL(sw.url()).host;
 const own=await cx.newPage();await own.goto('chrome-extension://'+id+'/popup/popup.html');
 await own.evaluate(()=>chrome.storage.local.set({server:'http://127.0.0.1:9',token:'t',who:'a',name:'A',minMinutes:1,consent:{complete:true,at:Date.now()}}));
 const added=await own.evaluate(u=>{const sc=pageScope(parseLink(u));return new Promise(r=>chrome.runtime.sendMessage({sc:'setSite',id:sc.id,on:true,custom:{name:sc.dom,matches:sc.matches,page:sc.page,scripts:sc.scripts}},()=>chrome.scripting.getRegisteredContentScripts().then(x=>r(x.map(y=>y.matches.join(' '))))))},F+'/film/the-conjuring');
 ok(added.length===1&&/\/film\/the-conjuring\*$/.test(added[0]),'Chromium takes the one-page registration ('+added.join(' | ')+')');
 const card=async u=>{const p=await cx.newPage();await p.goto(F+u);await p.waitForTimeout(3500);const n=await p.evaluate(()=>document.querySelectorAll('scenapse-wire').length);await p.close();return n};
 const a1=await card('/film/the-conjuring'),a2=await card('/film/sinners'),a3=await card('/'),a4=await card('/film/the-conjuring?utm_source=mail');
 ok(a1===1&&a4===1,'on the added page a playing film gets the WIRE up card (also when the link carries tracking words)');
 ok(a2===0&&a3===0,'another film on the same site, and its front door, are left alone');
 // a site that changes films without a reload: arrive at the added page by the site's own navigation
 const add=(u,frames)=>own.evaluate(o=>{const sc=pageScope(parseLink(o.u));return new Promise(r=>chrome.runtime.sendMessage({sc:'setSite',id:sc.id,on:true,custom:{name:sc.dom,matches:sc.matches,page:sc.page,scripts:sc.scripts,frames:o.frames}},r))},{u,frames});
 await add(F+'/app/film/9');
 let sp=await cx.newPage();await sp.goto(F+'/app');await sp.evaluate(()=>document.getElementById('v').play());await sp.waitForTimeout(3000);
 const n0=await sp.evaluate(()=>document.querySelectorAll('scenapse-wire').length);
 await sp.evaluate(()=>{history.pushState({},'','/app/film/9')});await sp.waitForTimeout(4000);
 const n1=await sp.evaluate(()=>document.querySelectorAll('scenapse-wire').length);
 ok(n0===0&&n1===1,'no reload: nothing on the site\'s other page, the card once its address becomes the added page ('+n0+', '+n1+')');await sp.close();
 sp=await cx.newPage();await sp.goto(F+'/app/film/9');await sp.evaluate(()=>{history.pushState({},'','/app/film/10')});await sp.waitForTimeout(600);await sp.evaluate(()=>document.getElementById('v').play());await sp.waitForTimeout(3500);
 ok(await sp.evaluate(()=>document.querySelectorAll('scenapse-wire').length)===0,'no reload: moved on to the next film before playing, nothing is asked');await sp.close();
 // a site that keeps the film after "#"
 await add(F+'/#/film/9');
 const h1=await card('/#/film/9'),h2=await card('/#/film/10'),h3=await card('/');
 ok(h1===1&&h2===0&&h3===0,'a film kept after "#": the card on that route, nothing on the next film or the front door ('+[h1,h2,h3]+')');
 // the player in a frame from another host
 await add(F+'/frame/one',['*://localhost/*']);
 const framed=async u=>{const p=await cx.newPage();await p.goto(F+u);await p.waitForTimeout(1500);const f=p.frames().find(x=>/\/player/.test(x.url()));await f.evaluate(()=>document.getElementById('v').play());await p.waitForTimeout(3500);const n=await f.evaluate(()=>document.querySelectorAll('scenapse-wire').length);await p.close();return n};
 const f1=await framed('/frame/one'),f2=await framed('/frame/two');
 ok(f1===1,'a player in a frame from another host gets the card on the added page');ok(f2===0,'the same player on the site\'s next page is left alone');
 // a show: every episode, also reached without a reload; another show is left alone
 await own.evaluate(u=>{const sc=pageScope(parseLink(u),showOf(parseLink(u)));return new Promise(r=>chrome.runtime.sendMessage({sc:'setSite',id:sc.id,on:true,custom:{name:sc.dom,matches:sc.matches,page:sc.page,scripts:sc.scripts}},r))},F+'/show/dark/season-1/episode-3');
 const e1=await card('/show/dark/season-1/episode-3'),e2=await card('/show/dark/season-2/episode-8'),e3=await card('/show/other/season-1/episode-1');
 ok(e1===1&&e2===1&&e3===0,'a show: the card on two of its episodes, nothing on another show ('+[e1,e2,e3]+')');
 // a player two frames deep, each on another host
 await add(F+'/deep/one',['*://localhost/*','*://deep.test/*']);
 const deep=async u=>{const p=await cx.newPage();await p.goto(F+u);await p.waitForTimeout(2000);const f=p.frames().find(x=>/\/player/.test(x.url()));if(!f){await p.close();return -1}await f.evaluate(()=>document.getElementById('v').play());await p.waitForTimeout(3500);const n=await f.evaluate(()=>document.querySelectorAll('scenapse-wire').length);await p.close();return n};
 const d1=await deep('/deep/one'),d2=await deep('/deep/two');
 ok(d1===1&&d2===0,'a player two frames deep gets the card on the added page and nowhere else ('+[d1,d2]+')');
}catch(e){ok(false,'the real Chromium part ran',String(e&&e.message||e))}
try{if(cx)await cx.close()}catch(e){}site.close();try{fs.rmSync(tmp,{recursive:true,force:true})}catch(e){}
console.log(fail?'\n'+fail+' check(s) failed':'\nall pass');process.exit(fail?1:0)})();
