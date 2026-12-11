const { chromium, webkit } = require('/opt/node22/lib/node_modules/playwright');
(async()=>{
 let bt; try{ bt=await webkit.launch(); console.log('engine webkit'); }catch(e){ bt=await chromium.launch({args:['--no-sandbox']}); console.log('engine chromium'); }
 const ctx=await bt.newContext({viewport:{width:390,height:844},locale:'en-IN'}); const pg=await ctx.newPage();
 pg.on('pageerror',e=>console.log('PAGEERR',e.message));
 await ctx.addInitScript(()=>{ var L={}; window.__starts=[];
  function emit(e,d){(L[e]||[]).forEach(function(f){f(d)})}
  var SP={available:()=>Promise.resolve({available:true}),start:function(o){__starts.push(o.lang);setTimeout(function(){emit('result',{text:'The ending broke me',final:true});emit('end',{})},400);return Promise.resolve(null)},
   stop:()=>Promise.resolve(null),abort:()=>Promise.resolve(null),addListener:function(e,f){(L[e]=L[e]||[]).push(f);return Promise.resolve({remove(){}})}};
  var R={status:()=>Promise.resolve({on:false}),addListener:()=>Promise.resolve({remove(){}})};
  window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'ios',Plugins:{WireSpeech:SP,WireRecorder:R}};
  localStorage.setItem('scenapse-seen',JSON.stringify({all:1}));
  if(!localStorage.getItem('scenapse-watches'))localStorage.setItem('scenapse-watches',JSON.stringify([{id:'madmax',t:'Mad Max: Fury Road',y:2015,c1:'#6A4420',ac:'#F2C14E',p:'img/p-madmax.jpg',min:120,at:Date.now(),date:'Dec 7',time:'8:00 PM',service:'Netflix',mode:'Streaming',place:'Home',watched:118,seen:[[0,0.98]],worn:false,need:'introspect',said:[]}]));
 });
 await pg.goto('http://localhost:8790/cassette.html#madmax-introspect'); await pg.waitForTimeout(9000);
 const st=await pg.evaluate(()=>{var m=document.querySelector('.in-mic');return {mic:!!m,shown:m&&getComputedStyle(m).display!=='none',SR:typeof window.SpeechRecognition}});
 console.log('before',JSON.stringify(st));
 if(st.shown){ await pg.evaluate(()=>document.querySelector('.in-mic').click()); await pg.waitForTimeout(1200);
  const v=await pg.evaluate(()=>({val:document.querySelector('.in-bar input').value,send:!document.querySelector('.in-send').disabled,live:document.querySelector('.in-mic').classList.contains('live'),starts:__starts,q:(document.querySelector('.in-q')||{}).textContent}));
  console.log('after mic',JSON.stringify(v));
  await pg.evaluate(()=>document.querySelector('.in-send').click()); await pg.waitForTimeout(1500);
  console.log('after send',JSON.stringify(await pg.evaluate(()=>({log:[].map.call(document.querySelectorAll('.in-log li'),l=>l.textContent.slice(0,80)),val:(document.querySelector('.in-bar input')||{}).value}))));
  await pg.screenshot({path:'/tmp/mic.png'});
 }
 await bt.close();
})();
