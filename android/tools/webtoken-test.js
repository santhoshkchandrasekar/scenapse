const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const B='http://localhost:8000';
async function j(p,b,t){const r=await fetch(B+p,{method:b?'POST':'GET',headers:Object.assign({'Content-Type':'application/json'},t?{Authorization:'Bearer '+t}:{}),body:b?JSON.stringify(b):undefined});return [r.status,await r.json().catch(()=>null)];}
(async()=>{const vn='tok'+Date.now()%100000;
 await j('/api/signup',{name:'Tok T',viewer_name:vn,email:vn+'@x.io',password:'longenough'});
 const phone=(await j('/api/signin',{who:vn,password:'longenough',device:'phone'}))[1].token;
 console.log('phone token reading /api/watches:', (await j('/api/watches',null,phone))[0]);
 const b=await chromium.launch({args:['--no-sandbox']}); const ctx=await b.newContext();
 await ctx.addInitScript(({tok})=>{ if(window.top!==window) return; localStorage.setItem('scenapse-app',JSON.stringify({server:'http://localhost:8000',token:tok,who:'t'}));
   window.Capacitor={isNativePlatform:()=>true,Plugins:{WireSpeech:{addListener(){}},WireRecorder:{status:()=>Promise.resolve({}),addListener(){},takeLaunchLink:()=>Promise.resolve({url:''})}}}; },{tok:phone});
 const pg=await ctx.newPage(); pg.on('pageerror',e=>console.log('ERR',e.message));
 await pg.goto('http://localhost:8790/room.html'); await pg.waitForTimeout(2500);
 const t=await pg.evaluate(()=>[sessionStorage.getItem('scenapse-web-token'),sessionStorage.getItem('scenapse-web-server')]);
 console.log('web token set:', !!t[0], t[1]);
 console.log('web token reading /api/watches:', (await j('/api/watches',null,t[0]))[0]);
 const t2=await pg.evaluate(()=>ScenapseApp.refreshWebToken()); console.log('refresh gives new:', !!t2 && t2!==t[0]);
 await pg.goto('http://localhost:8790/house.html'); await pg.waitForTimeout(1500);
 console.log('kept across pages:', await pg.evaluate(()=>sessionStorage.getItem('scenapse-web-token'))===t2);
 await b.close();})();
