/* Scenapse3D stub: a flat, honest placeholder with the same API as the real WebGL cassette (CONTRACT section 1).
   A velvet card in CSS 3D with a dark window and the 1060 x 500 slot box. It is replaced by shared/cassette3d.js when that file exists.
   Nothing here is meant to look final: no light, no bevels, no shadows beyond one soft contact patch. */
(function(){
"use strict";
if(window.Scenapse3D)return;
var MM_W=100.4,MM_H=63.8,MM_D=12,UPM=1060/80.43; /* slot units per mm */
var WIN={x:24,y:20,w:1012,h:460,r:46};
var EASE="cubic-bezier(.45,0,.25,1)";
var css=".s3{position:absolute;inset:0;overflow:hidden;perspective:2200px;touch-action:pan-y;user-select:none;-webkit-user-select:none}"+
".s3 *{box-sizing:border-box}"+
".s3-shadow{position:absolute;left:50%;top:50%;width:70%;height:10%;margin:0;border-radius:50%;background:radial-gradient(closest-side,rgba(0,0,0,.45),rgba(0,0,0,0));transform:translate(-50%,0);pointer-events:none;transition:opacity .8s}"+
".s3-obj{position:absolute;left:50%;top:50%;transform-style:preserve-3d;will-change:transform}"+
".s3-f{position:absolute;left:50%;top:50%;backface-visibility:hidden;-webkit-backface-visibility:hidden;background:var(--s3-shell);transition:background-color .8s;overflow:hidden}"+
".s3-f.edge{background:var(--s3-edge)}"+
".s3-lab{position:absolute;display:flex;align-items:baseline;gap:.9em;white-space:nowrap;color:#F3E3E0;font:600 11px/1 'Instrument Sans',system-ui,sans-serif;letter-spacing:0;text-transform:none}"+
".s3-lab i{font:700 2.6em/1 'Big Shoulders Display','Instrument Sans',sans-serif;font-style:normal;letter-spacing:0;text-transform:none;color:#F3E3E0}"+
".s3-paper{position:absolute;background:var(--s3-paper);border-radius:.6em;transition:background-color .8s}"+
".s3-win{position:absolute;overflow:hidden}"+
".s3-slot{position:absolute;left:0;top:0;width:1060px;height:500px;transform-origin:0 0;background:#1A0709;clip-path:inset(20px 24px 20px 24px round 46px)}"+
".s3-pack{position:absolute;border-radius:50%}"+
".s3-edgetxt{position:absolute;inset:0;display:grid;place-items:center;color:#F3E3E0;opacity:.82;font:600 9px/1 'Instrument Sans',system-ui,sans-serif;letter-spacing:0;text-transform:none;white-space:nowrap}"+
".s3-head{position:absolute;display:flex;justify-content:center;align-items:center;gap:6%}"+
".s3-head b{display:block;background:rgba(0,0,0,.45);border-radius:2px}"+
".s3-screw{position:absolute;border-radius:50%;background:rgba(0,0,0,.4)}"+
".s3-spin .s3-pack{animation:s3spin 3s linear infinite}@keyframes s3spin{to{transform:rotate(360deg)}}"+
"@media (prefers-reduced-motion:reduce){.s3-spin .s3-pack{animation:none}}";
function injectCss(){if(document.getElementById("s3-css"))return;var s=document.createElement("style");s.id="s3-css";s.textContent=css;document.head.appendChild(s)}
function el(tag,cls,parent,style){var e=document.createElement(tag);if(cls)e.className=cls;if(style)e.style.cssText=style;if(parent)parent.appendChild(e);return e}

function cassette(host,opts){
  opts=opts||{};injectCss();
  var handlers={},faceNow=null,lights=!!opts.lights,interactive=opts.interactive!==false,disposed=false,frameMode="object";
  var root=el("div","s3",host);
  var shadow=el("div","s3-shadow",root);
  var obj=el("div","s3-obj",root);
  var faceB=el("div","s3-f s3-b",obj),faceA=el("div","s3-f s3-a",obj),top=el("div","s3-f edge s3-t",obj),bot=el("div","s3-f edge s3-d",obj),lft=el("div","s3-f edge s3-l",obj),rgt=el("div","s3-f edge s3-r",obj);
  /* side B: label band, window with the live slot, head opening */
  var paperB=el("div","s3-paper",faceB),labB=el("div","s3-lab",faceB),win=el("div","s3-win",faceB),slot=el("div","s3-slot",win);
  var headB=el("div","s3-head",faceB);el("b","",headB);el("b","",headB);el("b","",headB);
  var screws=[0,1,2,3].map(function(){return el("i","s3-screw",faceB)});
  /* side A: label band, a plain window with two packs */
  var paperA=el("div","s3-paper",faceA),labA=el("div","s3-lab",faceA),winA=el("div","s3-win",faceA,"background:#1A0709;border-radius:3.5px");
  var packL=el("div","s3-pack",winA),packR=el("div","s3-pack",winA);
  var topTxt=el("div","s3-edgetxt",top),botTxt=el("div","s3-edgetxt",bot);
  var geo={};
  var pose={yaw:-20,pitch:-12,sc:1,tx:0,ty:0},label=opts.label||{};

  function emit(n,a){(handlers[n]||[]).slice().forEach(function(f){try{f(a)}catch(e){}})}
  function shellColors(){
    var base=lights?(opts.shellOn||"#F3E3E0"):(opts.shell||"#7A1422");
    root.style.setProperty("--s3-shell",base);
    root.style.setProperty("--s3-edge","color-mix(in srgb,"+base+" 82%,#000)");
    root.style.setProperty("--s3-paper","rgba(26,7,9,.22)");
  }
  function drawLabels(){
    var L=label,t=L.title||"";
    labB.innerHTML="<span>"+(L.b?L.b.side+" · "+L.b.name:"")+"</span><i>"+t+"</i>";
    labA.innerHTML="<span>"+(L.a?L.a.side+" · "+L.a.name:"")+"</span><i>"+t+"</i>";
    topTxt.textContent=L.top?L.top.text:"";botTxt.textContent=L.bottom?L.bottom.text:"";
  }
  function layout(){
    var bw=host.clientWidth||320,bh=host.clientHeight||240;
    var k=Math.min(bw*0.74/MM_W,bh*0.8/MM_H); /* px per mm at rest */
    var W=MM_W*k,H=MM_H*k,D=MM_D*k;geo={k:k,W:W,H:H,D:D,bw:bw,bh:bh};
    function box(e,w,h,t){e.style.width=w+"px";e.style.height=h+"px";e.style.marginLeft=-w/2+"px";e.style.marginTop=-h/2+"px";e.style.transform=t}
    obj.style.width=0;obj.style.height=0;
    box(faceB,W,H,"translateZ("+D/2+"px)");box(faceA,W,H,"rotateY(180deg) translateZ("+D/2+"px)");
    box(top,W,D,"rotateX(90deg) translateZ("+H/2+"px)");box(bot,W,D,"rotateX(-90deg) translateZ("+H/2+"px)");
    box(lft,D,H,"rotateY(-90deg) translateZ("+W/2+"px)");box(rgt,D,H,"rotateY(90deg) translateZ("+W/2+"px)");
    var s=(80.43*k)/1060,sx=(W-80.43*k)/2,sy=11.4*k;
    slot.style.transform="scale("+s+")";
    win.style.left=sx+"px";win.style.top=sy+"px";win.style.width=1060*s+"px";win.style.height=500*s+"px";
    geo.s=s;geo.sx=sx;geo.sy=sy;
    var fs=Math.max(7,k*0.62);
    [labB,labA].forEach(function(l){l.style.left=sx+"px";l.style.top=k*3.4+"px";l.style.fontSize=fs+"px"});
    [paperB,paperA].forEach(function(p){p.style.left=sx-k*1.4+"px";p.style.top=k*1.6+"px";p.style.width=W-2*(sx-k*1.4)+"px";p.style.height=sy-k*1.6+k*38/UPM*0+"px"});
    winA.style.left=sx+"px";winA.style.top=sy+"px";winA.style.width=80.43*k+"px";winA.style.height=37.94*k+"px";
    var pr=k*8;[packL,packR].forEach(function(p,i){p.style.width=p.style.height=pr+"px";p.style.left=(i?80.43*k*810/1060:80.43*k*250/1060)-pr/2+"px";p.style.top=37.94*k*250/500-pr/2+"px";p.style.background=i?"#F3E3E0":"#FFB08E";p.style.opacity=".9"});
    headB.style.left=W*0.28+"px";headB.style.width=W*0.44+"px";headB.style.top=H-k*10+"px";headB.style.height=k*6+"px";
    [].forEach.call(headB.children,function(b){b.style.width=k*4+"px";b.style.height=k*4+"px"});
    var sc=[[k*4,k*4],[W-k*4-k*2,k*4],[k*4,H-k*4-k*2],[W-k*4-k*2,H-k*4-k*2]];
    screws.forEach(function(s2,i){s2.style.width=s2.style.height=k*2+"px";s2.style.left=sc[i][0]+"px";s2.style.top=sc[i][1]+"px"});
    top.firstChild&&(top.firstChild.style.fontSize=Math.max(7,k*.6)+"px");bot.firstChild&&(bot.firstChild.style.fontSize=Math.max(7,k*.6)+"px");
    shadow.style.top=(bh/2+H/2+D*0.4)+"px";shadow.style.width=W*1.05+"px";shadow.style.height=Math.max(14,k*3)+"px";
    apply(true);
  }
  function target(face,frame){
    var P={rest:{yaw:-20,pitch:-12},a:{yaw:180,pitch:0},b:{yaw:0,pitch:0},top:{yaw:0,pitch:-74},bottom:{yaw:0,pitch:74}}[face]||{yaw:-20,pitch:-12};
    var sc=1,tx=0,ty=0;
    if(face==="b"&&frame==="window"){
      var k=geo.k,rx0=geo.sx-k*2,rx1=geo.sx+80.43*k+k*2,ry0=k*2,ry1=geo.sy+37.94*k+k*2.5;
      sc=Math.min(geo.bw*0.96/(rx1-rx0),geo.bh*0.96/(ry1-ry0));
      tx=-((rx0+rx1)/2-geo.W/2)*sc;ty=-((ry0+ry1)/2-geo.H/2)*sc;
    }
    return{yaw:P.yaw,pitch:P.pitch,sc:sc,tx:tx,ty:ty};
  }
  function apply(instant,ms){
    obj.style.transition=instant?"none":"transform "+(ms==null?1000:ms)+"ms "+EASE;
    obj.style.transform="translate("+pose.tx+"px,"+pose.ty+"px) scale("+pose.sc+") rotateX("+pose.pitch+"deg) rotateY("+pose.yaw+"deg)";
    var up=Math.abs(pose.pitch)<20;shadow.style.opacity=up?1:.35;
  }
  var timer=0;
  function turnTo(face,o){
    o=o||{};var ms=o.ms==null?1000:o.ms,fr=o.frame||"object";
    var T=target(face,fr);emit("turn",face);faceNow=null;
    if(fr!==frameMode){frameMode=fr;emit("frame",fr)}
    pose=T;apply(ms===0,ms);
    clearTimeout(timer);
    return new Promise(function(res){
      function done(){faceNow=face;emit("face",face);res(face)}
      if(ms===0){done()}else{timer=setTimeout(done,ms+30)}
    });
  }
  /* drag to turn */
  var drag=null;
  function down(e){if(!interactive||(e.button&&e.button!==0))return;drag={x:e.clientX,y:e.clientY,yaw:pose.yaw,pitch:pose.pitch,moved:false};try{root.setPointerCapture(e.pointerId)}catch(x){}}
  function move(e){if(!drag)return;var dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(!drag.moved&&Math.abs(dx)+Math.abs(dy)<6)return;
    if(!drag.moved){drag.moved=true;faceNow=null;emit("turn",null)}
    pose={yaw:drag.yaw+dx*0.4,pitch:Math.max(-85,Math.min(85,drag.pitch+dy*0.3)),sc:1,tx:0,ty:0};apply(true)}
  function up(){if(!drag)return;var d=drag;drag=null;if(!d.moved)return;
    var y=((pose.yaw%360)+540)%360-180,p=pose.pitch,f;
    if(p<-37)f="top";else if(p>37)f="bottom";else f=Math.abs(y)>90?"a":"b";
    /* land on the nearest turn of the same face so it never spins the long way */
    var T=target(f,"object");var base=Math.round((pose.yaw-T.yaw)/360)*360;T.yaw+=base;pose=T;
    emit("turn",f);apply(false,700);clearTimeout(timer);timer=setTimeout(function(){faceNow=f;emit("face",f)},730)}
  root.addEventListener("pointerdown",down);root.addEventListener("pointermove",move);root.addEventListener("pointerup",up);root.addEventListener("pointercancel",up);
  var ro=typeof ResizeObserver!=="undefined"?new ResizeObserver(function(){if(!disposed)layout()}):null;if(ro)ro.observe(host);

  label=opts.label||{};shellColors();drawLabels();
  var f0=opts.face||"rest";pose=target(f0,"object");layout();faceNow=f0;
  var api={
    slot:slot,
    get windowRect(){return{x:WIN.x,y:WIN.y,w:WIN.w,h:WIN.h,r:WIN.r}},
    get face(){return faceNow},
    turnTo:turnTo,
    open:function(p,o){var ms=o&&o.ms;var v=Math.max(0,Math.min(1,p||0));[faceB,faceA,top,bot,lft,rgt].forEach(function(f){f.style.transition="opacity "+(ms==null?0:ms)+"ms "+EASE+",background-color .8s";f.style.opacity=1-v});emit("open",v);return Promise.resolve()},
    spin:function(on){root.classList.toggle("s3-spin",!!on)},
    setLights:function(on){lights=!!on;shellColors()},
    setLabel:function(l){label=l||{};drawLabels();layout()},
    setInteractive:function(on){interactive=!!on;root.style.cursor=on?"grab":"default"},
    refreshBack:function(){},
    on:function(n,f){(handlers[n]=handlers[n]||[]).push(f);return api},
    off:function(n,f){handlers[n]=(handlers[n]||[]).filter(function(x){return x!==f});return api},
    dispose:function(){disposed=true;clearTimeout(timer);if(ro)ro.disconnect();if(root.parentNode)root.parentNode.removeChild(root);handlers={}}
  };
  api.setInteractive(interactive);
  return api;
}
window.Scenapse3D={cassette:cassette,stub:true};
})();
