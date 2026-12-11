const { chromium } = require('/opt/node22/lib/node_modules/playwright');
(async()=>{ const bt=await chromium.launch({args:['--no-sandbox']});
 async function ctx(native){ const c=await bt.newContext({viewport:{width:390,height:844}}); if(native) await c.addInitScript(()=>{ if(window.top!==window) return; window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'ios',Plugins:{WireRecorder:{status:()=>Promise.resolve({on:false}),addListener:()=>Promise.resolve({remove(){}})}}}; localStorage.setItem('scenapse-calm','1'); }); return c.newPage(); }
 const Q=()=>{var g=document.querySelectorAll('#getit .dl-g');return {app:document.documentElement.classList.contains('sc-app'),cols:[].map.call(g,x=>getComputedStyle(x).display),iosx:getComputedStyle(document.getElementById('iosx')).display}};
 let p=await ctx(false); await p.goto('http://localhost:8790/landing.html'); await p.waitForTimeout(2500); console.log('web',JSON.stringify(await p.evaluate(Q)));
 p=await ctx(true); await p.goto('http://localhost:8790/landing.html#getit'); await p.waitForTimeout(3000); console.log('app main',JSON.stringify(await p.evaluate(Q)));
 await p.evaluate(()=>document.getElementById('getit').scrollIntoView()); await p.waitForTimeout(1500); await p.screenshot({path:'/tmp/getit.png'});
 p=await ctx(true); await p.goto('http://localhost:8790/app-welcome.html'); await p.waitForTimeout(3000); await p.click('#bWhat'); await p.waitForTimeout(4000);
 const f=p.frames().find(x=>/landing/.test(x.url())); console.log('app frame',f?JSON.stringify(await f.evaluate(Q)):'no frame');
 await bt.close(); })();
