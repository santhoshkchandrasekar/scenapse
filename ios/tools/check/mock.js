// Test-only stand-in for the iPhone app's WireRecorder (what WireBridge answers). Injected by the checker.
window.__errs=[];window.addEventListener("error",function(e){window.__errs.push(String(e.message||e.type)+" @"+(e.filename||"").split("/").pop()+":"+e.lineno)});window.addEventListener("unhandledrejection",function(e){window.__errs.push("rejection: "+(e.reason&&e.reason.message||e.reason))});
(function(){
  var L={}; var st={on:false,rows:0,sent:0,pending:0,elapsedMs:0,pausedMs:0};
  var R={
    status:function(){var o=Object.assign({},st);o.knockPeaks=window.__peaks||"";return Promise.resolve(o)},
    start:function(){st={on:true,rows:1,sent:0,pending:0,elapsedMs:0};return Promise.resolve(st)},
    stop:function(){st={on:false,rows:5400,sent:3,pending:0,elapsedMs:93*60000,pausedMs:0};(L.status||[]).forEach(function(c){c(st)});return Promise.resolve(st)},
    batteryStatus:function(){return Promise.resolve({unrestricted:true,maker:"Apple",level:window.__lvl||64,charging:false,lowPower:false})},
    bodySources:function(){return Promise.resolve(window.__src||{hrName:"Polar H10 8F2A1C",hrAddress:"x",headTracker:false,headTrackerSupported:true,watch:{paired:true,installed:true,live:true}})},
    scanHeartRate:function(){return Promise.resolve({devices:[{name:"Polar H10 8F2A1C",address:"A"},{name:"Wahoo TICKR X with a very long advertised name 2026",address:"B"}]})},
    setHeartRate:function(){return Promise.resolve()},forgetHeartRate:function(){return Promise.resolve()},
    openBatterySettings:function(){return Promise.resolve()},watchStatus:function(){return R.bodySources()},
    armKnock:function(){st.knockWaiting=true;st.knockSession=true;return Promise.resolve(null)},disarmKnock:function(){st.knockWaiting=false;return Promise.resolve(null)},
    setArmed:function(){st.armed=true;return Promise.resolve(null)},takeLaunchLink:function(){return Promise.resolve({url:""})},
    shareKnockLog:function(){return Promise.resolve(null)},knockLog:function(){return Promise.resolve({text:""})},
    addListener:function(e,c){(L[e]=L[e]||[]).push(c);return Promise.resolve({remove:function(){}})}
  };
  window.Capacitor={isNativePlatform:function(){return true},getPlatform:function(){return "ios"},Plugins:{WireRecorder:R}};
  document.documentElement.classList.add("sc-ios");
})();
// iPhone scrollbars overlay the page and take no width; desktop WebKitGTK's would shift full-bleed layers by 6 px.
(function(){var s=document.createElement("style");s.textContent="html ::-webkit-scrollbar,html::-webkit-scrollbar,::-webkit-scrollbar{width:0!important;height:0!important;display:none!important}";(document.head||document.documentElement).appendChild(s);})();
