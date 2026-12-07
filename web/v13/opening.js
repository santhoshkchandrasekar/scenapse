/* V1.3 opening, take 2. One continuous shot, everything a function of one clock t (seconds), so any frame can be drawn (?t=).
   World units: x-height 100, the centre of the n at 0,0. Left reel = the Unspoken (the body's beat), right reel = the Spoken (the voice).
   The reels never move on screen: the word is built round them, then the cassette, then the velvet ground becomes the screen
   of a theatre as the camera pulls back. After it, the first scroll carries the tagline and the cassette down onto the page. */
(function(){
"use strict";
var th=document.getElementById("open");if(!th)return;
var root=document.documentElement,NS="http://www.w3.org/2000/svg";
var svg=th.querySelector(".th-svg"),bg=th.querySelector(".th-bg"),scr=th.querySelector(".th-scr"),barsEl=th.querySelectorAll(".th-bars i"),tag=th.querySelector(".th-tag"),skipB=th.querySelector(".th-skip"),cue=th.querySelector(".th-cue");
var WDS=[].slice.call(tag.querySelectorAll(".ti"));
var reduce=matchMedia("(prefers-reduced-motion:reduce)").matches;
var Q=new URLSearchParams(location.search),FREEZE=Q.has("t")?parseFloat(Q.get("t")):null;
var WUN="#E0485A",UNC="#FFB08E",SPC="#F3E3E0",SHC="#F3E3E0",GND="#7A1422",DKU="#7A1422",DKS="#8E2C12";
function mixc(a,b,u){function h(s){return [parseInt(s.slice(1,3),16),parseInt(s.slice(3,5),16),parseInt(s.slice(5,7),16)]}var x=h(a),y=h(b);return "rgb("+x.map(function(v,i){return Math.round(v+(y[i]-v)*u)}).join(",")+")"}

/* ---------- geometry ---------- */
var R=58,r0=10,TURNS=3,PHI=2*Math.PI*TURNS,CX=-123.5,P=125*Math.PI/180,PY=-42;
var IMG={w:1672,h:941,x0:487,x1:1210,y0:319,y1:575};
function rr(ph){return ph<PHI?r0+(R-r0)*ph/PHI:R}
var EXTRA=4.6,US=[0],PH=[0];
(function(){var u=0,d=.002,dr=(R-r0)/PHI;for(var ph=d;ph<=PHI+EXTRA;ph+=d){var r=rr(ph-d/2),g=ph<PHI?dr:0;u+=Math.sqrt(r*r+g*g)*d;US.push(u);PH.push(ph)}})();
var UMAX=US[US.length-1],USTEP=.25,INV=[];
(function(){var j=0;for(var u=0;u<=UMAX;u+=USTEP){while(US[j+1]<u)j++;var f=(u-US[j])/(US[j+1]-US[j]||1);INV.push(PH[j]+(PH[j+1]-PH[j])*f)}})();
function phOf(u){if(u<=0)return 0;var x=u/USTEP,i=Math.floor(x);if(i>=INV.length-1)return INV[INV.length-1];return INV[i]+(INV[i+1]-INV[i])*(x-i)}
var SSP=(function(){for(var i=0;i<PH.length;i++)if(PH[i]>=PHI)return US[i];return UMAX})();
/* the loose end leaves the reel on the reel's own curve and relaxes into a larger arc, tip just short of the centre of the n */
var DGAP=19,LB=38,REACH=null;
function runReach(L,kr,n){var p=[CX+R*Math.cos(P),R*Math.sin(P)],h=P-Math.PI/2,k0=1/R,ds=L/n,pts=[[p[0],p[1],h]];
  for(var i=0;i<n;i++){var s=(i+.5)*ds,t=Math.min(s/LB,1);t=t*t*(3-2*t);var k=k0+(kr-k0)*t;h-=k*ds/2;p[0]+=Math.cos(h)*ds;p[1]+=Math.sin(h)*ds;h-=k*ds/2;pts.push([p[0],p[1],h])}
  return pts}
(function(){function F(v){var q=runReach(v[0],v[1],240),e=q[q.length-1];return [e[0]+DGAP*Math.cos(e[2]),e[1]+DGAP*Math.sin(e[2])]}
  var v=[150,1/90];for(var it=0;it<300;it++){var f=F(v);if(Math.abs(f[0])<1e-5&&Math.abs(f[1])<1e-5)break;
    var J=[[0,0],[0,0]],hs=[1e-3,1e-7];for(var j=0;j<2;j++){var w=v.slice();w[j]+=hs[j];var g=F(w);J[0][j]=(g[0]-f[0])/hs[j];J[1][j]=(g[1]-f[1])/hs[j]}
    var det=J[0][0]*J[1][1]-J[0][1]*J[1][0];if(!det)break;var s0=-(J[1][1]*f[0]-J[0][1]*f[1])/det,s1=-(-J[1][0]*f[0]+J[0][0]*f[1])/det;
    v[0]+=Math.max(-4,Math.min(4,s0));v[1]+=Math.max(-.0015,Math.min(.0015,s1))}
  REACH={L:v[0],pts:runReach(v[0],v[1],600)}})();
var LT=REACH.L,LTOT=SSP+LT;
function reachAt(s){var n=REACH.pts.length-1,x=Math.max(0,Math.min(1,s/LT))*n,i=Math.min(n-1,Math.floor(x)),f=x-i,a=REACH.pts[i],b=REACH.pts[i+1];return [a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,a[2]+(b[2]-a[2])*f]}
/* the tape comes in from far off: the free run leaves the reel on its tangent towards that point */
var AX=CX-3200,AY=-40,BETA=Math.atan2(AY,AX-CX),DA=Math.hypot(AX-CX,AY);
function tau(r){return BETA+Math.acos(r/DA)}
var DELTA=P-tau(R);while(DELTA<0)DELTA+=2*Math.PI;

/* ---------- what each tape carries ---------- */
function rnd(seed){var s=seed;return function(){s=(s*16807)%2147483647;return (s-1)/2147483646}}
function env(u){var a=Math.min(1,Math.max(0,(u-6)/18)),b=Math.min(1,Math.max(0,(SSP-26-u)/44));a=a*a*(3-2*a);b=b*b*(3-2*b);return a*b}
var WL=[],WLS=.6;
(function(){var r=rnd(11),beats=[],u=26;while(u<LTOT+80){var race=u>300&&u<420;beats.push([u,race?1:.55+.45*r()]);u+=race?30+8*r():50+22*r()}
  function g(x,s){return Math.exp(-x*x/(2*s*s))}
  function shape(x){return .12*g(x+15,3)-.3*g(x+3,.9)+1.25*g(x,1)-.55*g(x-2.8,1)+.26*g(x-14,4)}
  var bi=0;for(var x=0;x<=LTOT+2;x+=WLS){while(bi<beats.length-1&&beats[bi+1][0]<x-30)bi++;var v=0;for(var k=bi;k<beats.length&&beats[k][0]<x+30;k++)v+=beats[k][1]*shape(x-beats[k][0]);
    WL.push(v*env(x))}})();
var WRU=[],WRV=[],LAM=5.2;
(function(){var r=rnd(29),segs=[],u=40;while(u<SSP-30){var n=2+Math.floor(r()*3);for(var k=0;k<n;k++){var len=12+r()*14;segs.push([u,u+len,.5+.5*r()]);u+=len+1+r()*2}u+=16+r()*18}
  var i=0;for(var x=0;x<=LTOT+2;x+=LAM/2,i++){var e=0;for(var j=0;j<segs.length;j++){var s=segs[j];if(x>s[0]&&x<s[1]){var q=(x-s[0])/(s[1]-s[0]);e=s[2]*Math.pow(Math.sin(Math.PI*q),.5);break}}
    WRU.push(x);WRV.push((i%2?-1:1)*e*(.25+.75*Math.pow(r(),.6))*env(x))}})();
function wl(u){var x=u/WLS,i=Math.floor(x);if(i<0||i>=WL.length-1)return 0;return WL[i]+(WL[i+1]-WL[i])*(x-i)}
function sstep(x){x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)}
function tapePath(st,kind,flip,maxFree){
  var o=[],sg=flip?-1:1,aF=kind==="un"?26:21,aW=kind==="un"?4.6:4.3,rt,ta,T,dir,nrm;
  if(st.mode==="wind"){rt=rr(phOf(st.w));ta=tau(rt);T=[CX+rt*Math.cos(ta),rt*Math.sin(ta)];var dx=AX-T[0],dy=AY-T[1],dl=Math.hypot(dx,dy);dir=[dx/dl,dy/dl];nrm=[-dir[1],dir[0]]}
  function put(u,val){var x,y;
    if(u<=st.w&&st.w===0&&st.g>0)return true;
    if(u<=st.w){var ph=phOf(u),a=st.rho-ph,r=rr(ph)+val*aW;x=CX+r*Math.cos(a);y=r*Math.sin(a)}
    else if(st.mode==="wind"){var d=u-st.w+st.g;if(d>maxFree)return false;var m=sstep(d/46),A=aW+(aF-aW)*m;x=T[0]+d*dir[0]+nrm[0]*val*A;y=T[1]+d*dir[1]+nrm[1]*val*A}
    else{var q=reachAt(u-st.w);x=q[0];y=q[1]}
    o.push((sg*x).toFixed(1)+" "+(sg*y).toFixed(1));return true}
  if(kind==="un"){for(var u=0;u<=LTOT;u+=WLS)if(put(u,wl(u))===false)break}
  else{for(var i=0;i<WRU.length&&WRU[i]<=LTOT;i++)if(put(WRU[i],WRV[i])===false)break}
  return o.length?"M"+o.join("L"):""}

/* ---------- the clock ---------- */
var TW=3.3,TRD=.12,Q1,DQ;                 // wind, from the first frame
var TR0=3.55,TR1=4.75;                    // the loose ends reach
var TB0=4.35,TB1=5.05;                    // letterbox closes
var TL0=4.85;                             // the word forms round the reels
var TSH0=6.5,TSH1=7.5,SHS=.81;            // the cassette is drawn round the two reels while the word holds
var TH1=6.9;                              // hold, then the logo
var TX1=8.25;                             // cassette closed, word above it
var TS0=8.75;                             // the spark
var TG0=9.15,TG1=11.0;                    // the velvet becomes the screen, the room comes up
var TT0=8.85;                             // the tagline, lit by the spark
var WD=null;
var TEND=12.4;
function ez(x){x=Math.max(0,Math.min(1,x));return x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2}
function eo(x){x=Math.max(0,Math.min(1,x));return 1-Math.pow(1-x,3)}
function eo5(x){x=Math.max(0,Math.min(1,x));return 1-Math.pow(1-x,5)}
function es(x){x=Math.max(0,Math.min(1,x));return .5-.5*Math.cos(Math.PI*x)}
function eback(x){x=Math.max(0,Math.min(1,x));var c=1.5;return 1+(c+1)*Math.pow(x-1,3)+c*Math.pow(x-1,2)}
function lerp(a,b,t){return a+(b-a)*t}
function seg(t,a,b){return Math.max(0,Math.min(1,(t-a)/(b-a)))}
/* the winding: at speed from the first frame, easing only as the reel fills */
function wprof(x){x=Math.max(0,Math.min(1,x));return 1-Math.pow(1-x,1.8)}

/* ---------- the stage ---------- */
function el(n,a,p){var e=document.createElementNS(NS,n);for(var k in a)e.setAttribute(k,a[k]);(p||svg).appendChild(e);return e}
var cam=el("g",{});
var tL=el("path",{class:"tape t-un","stroke-width":4.2},cam),tR=el("path",{class:"tape t-sp","stroke-width":3.6},cam);
var NARCH="M-47 50L-47 -3A47 47 0 0 1 47 -3L47 50";
var ko=el("path",{class:"ko",d:NARCH,"stroke-width":19,opacity:0},cam),nA=el("path",{class:"ln",d:NARCH,"stroke-width":9},cam);
var forkL=el("g",{},cam),forkR=el("g",{},cam);
function mkFork(g,col){var parts=[];for(var i=0;i<3;i++){var a=el("path",{fill:"none","stroke-width":2.6,"stroke-linecap":"round"},g),b=el("circle",{r:0},g);a.style.stroke=col;b.style.fill=col;parts.push([a,b])}return parts}
var fkL=mkFork(forkL,"var(--cu)"),fkR=mkFork(forkR,"var(--cs)");
var hubL=el("circle",{cx:CX,cy:0,r:5.5,fill:"none","stroke-width":2.2},cam),hubR=el("circle",{cx:-CX,cy:0,r:5.5,fill:"none","stroke-width":2.2},cam);hubL.style.stroke="var(--cu)";hubR.style.stroke="var(--cs)";hubL.style.display=hubR.style.display="none";
var footSX=-CX+R-1.5,FOOT="M"+footSX+" -8C"+footSX+" 20 "+(footSX+1)+" 45.5 "+(footSX+15)+" 44.5";
var foot=el("path",{class:"tape",d:FOOT,"stroke-width":9,"stroke-linecap":"round",fill:"none"},cam);foot.style.stroke="var(--cs)";
var shellG=el("g",{},cam);
var shell=el("rect",{class:"shell",x:-235,y:-130,width:470,height:305,rx:33,"stroke-width":10},shellG);
var trap=el("path",{class:"shell",d:"M-142 175L-119 129H119L142 175","stroke-width":8},shellG);
var spark=el("g",{},cam),spCore=el("circle",{cx:0,cy:0,r:0},spark),spRings=[el("circle",{cx:0,cy:0,r:0,fill:"none","stroke-width":2},spark),el("circle",{cx:0,cy:0,r:0,fill:"none","stroke-width":1.4},spark)],spRays=[];spCore.style.fill="var(--sk)";spRings[0].style.stroke="var(--cs)";spRings[1].style.stroke="var(--cu)";
for(var i=0;i<8;i++){var ry_=el("path",{"stroke-width":2,"stroke-linecap":"round",fill:"none"},spark);ry_.style.stroke="var(--sk)";spRays.push(ry_)}
/* the signal that keeps running once the logo is up: out of one reel, across the gap, into the other */
var pulse=el("g",{},cam),puH=el("circle",{r:10,opacity:.22},pulse),puC=el("circle",{r:4.6},pulse);puH.style.fill=puC.style.fill="var(--pk)";pulse.style.display="none";
/* the wordmark becomes a lit sign above the screen */
var defs=el("defs",{}),neon=el("filter",{id:"th-neon",x:"-20%",y:"-80%",width:"140%",height:"260%"},defs);el("feGaussianBlur",{in:"SourceGraphic",stdDeviation:5,result:"b"},neon);var nct=el("feComponentTransfer",{in:"b",result:"g"},neon),nA_=el("feFuncA",{type:"linear",slope:0},nct);var nm=el("feMerge",{},neon);el("feMergeNode",{in:"g"},nm);el("feMergeNode",{in:"SourceGraphic"},nm);
var wG=el("g",{},cam);
var LET=[],WORD="scenapse",FS=196;
WORD.split("").forEach(function(ch){var t=el("text",{class:"lt","font-size":FS,x:0,y:0},wG);t.textContent=ch;LET.push(t)});
var ADV=[],STAGE=[],SLOT=[],KW=1,WFX=-210,WFY=-184,WFW=420,GAPL=13;
function measure(){ADV=LET.map(function(t){t.style.opacity=1;return t.getComputedTextLength()});
  var tot=ADV.reduce(function(a,b){return a+b},0);KW=WFW/tot;var x=WFX;SLOT=ADV.map(function(w){var s=x;x+=w*KW;return s});
  var sx=CX-R-GAPL;STAGE=[];STAGE[1]=sx-ADV[1];STAGE[0]=STAGE[1]-ADV[0];var px=-CX+R+GAPL+13;STAGE[5]=px;STAGE[6]=px+ADV[5];STAGE[7]=STAGE[6]+ADV[6]}
function wordBox(){return [STAGE[0]-4,STAGE[7]+ADV[7]+4]}


/* ---------- the room's light: the projector beam from behind the audience, dust in it, the screen's flicker, the sign's spill on the wall ---------- */
var lsv=document.createElementNS(NS,"svg");lsv.setAttribute("class","th-air");lsv.setAttribute("aria-hidden","true");th.querySelector(".th-clip").appendChild(lsv);
function le(n,a,p){var e=document.createElementNS(NS,n);for(var k in a)e.setAttribute(k,a[k]);p.appendChild(e);return e}
var ld=le("defs",{},lsv),bgr=le("linearGradient",{id:"th-beam",gradientUnits:"userSpaceOnUse"},ld);
le("stop",{offset:0,"stop-color":"#FFEBDA","stop-opacity":.2},bgr);le("stop",{offset:.6,"stop-color":"#FFD2B3","stop-opacity":.07},bgr);le("stop",{offset:1,"stop-color":"#FFB08E","stop-opacity":.015},bgr);
var bf=le("filter",{id:"th-soft",x:"-20%",y:"-20%",width:"140%",height:"140%"},ld),bfB=le("feGaussianBlur",{stdDeviation:10},bf);
var bcp=le("clipPath",{id:"th-bclip"},ld),bcpP=le("path",{},bcp);
var sgr=le("radialGradient",{id:"th-spill"},ld);le("stop",{offset:0,"stop-color":"#FFD3C2","stop-opacity":.42},sgr);le("stop",{offset:.5,"stop-color":"#F09A86","stop-opacity":.12},sgr);le("stop",{offset:1,"stop-color":"#F09A86","stop-opacity":0},sgr);
var bgr2=le("radialGradient",{id:"th-bounce"},ld);le("stop",{offset:0,"stop-color":"#FFB894","stop-opacity":.3},bgr2);le("stop",{offset:.6,"stop-color":"#E0705A","stop-opacity":.08},bgr2);le("stop",{offset:1,"stop-color":"#E0705A","stop-opacity":0},bgr2);
var airG=le("g",{},lsv),bounce=le("ellipse",{fill:"url(#th-bounce)"},airG),spill=le("ellipse",{fill:"url(#th-spill)"},airG),beam=le("path",{fill:"url(#th-beam)",filter:"url(#th-soft)"},airG),shG=le("g",{filter:"url(#th-soft)"},airG),flick=le("rect",{fill:"#FFF3E8"},airG),dustG=le("g",{"clip-path":"url(#th-bclip)"},airG);
var rnd2=rnd(7);
var SH=[],DU=[],AP=null,GL=0;
for(var i=0;i<6;i++)SH.push({n:le("path",{fill:"#FFE4CF"},shG),c:.08+.84*rnd2(),w:.025+.05*rnd2(),ph:rnd2()*6.28,f:.05+.08*rnd2()});
for(var i=0;i<54;i++)DU.push({n:le("circle",{fill:"#FFF2E6"},dustG),x:rnd2(),y:rnd2(),s:.5+1.4*rnd2(),ph:rnd2()*6.28,vx:(rnd2()-.5)*.006,vy:-.004-.01*rnd2(),tw:.4+rnd2()*.9});
function airLayout(){AP={x:SCR.cx,y:-VH*(VW<700?.35:.6)};var x0=SCR.x,x1=SCR.x+SCR.w,y0=SCR.y,y1=SCR.y+SCR.h;
  var d="M"+AP.x.toFixed(1)+" "+AP.y.toFixed(1)+"L"+x1.toFixed(1)+" "+y0.toFixed(1)+"L"+x1.toFixed(1)+" "+y1.toFixed(1)+"L"+x0.toFixed(1)+" "+y1.toFixed(1)+"L"+x0.toFixed(1)+" "+y0.toFixed(1)+"Z";
  beam.setAttribute("d",d);bcpP.setAttribute("d",d);bgr.setAttribute("x1",AP.x);bgr.setAttribute("y1",0);bgr.setAttribute("x2",SCR.cx);bgr.setAttribute("y2",y1);
  bfB.setAttribute("stdDeviation",Math.max(5,VW/150).toFixed(1));
  SH.forEach(function(h){var a=x0+SCR.w*(h.c-h.w/2),b=x0+SCR.w*(h.c+h.w/2),yb=y0+SCR.h*.92;h.n.setAttribute("d","M"+AP.x.toFixed(1)+" "+AP.y.toFixed(1)+"L"+b.toFixed(1)+" "+yb.toFixed(1)+"L"+a.toFixed(1)+" "+yb.toFixed(1)+"Z")});
  bounce.setAttribute("cx",SCR.cx);bounce.setAttribute("cy",(y1+SCR.h*.18).toFixed(1));bounce.setAttribute("rx",(SCR.w*.62).toFixed(1));bounce.setAttribute("ry",(SCR.h*.62).toFixed(1));
  flick.setAttribute("x",x0);flick.setAttribute("y",y0);flick.setAttribute("width",SCR.w);flick.setAttribute("height",SCR.h)}
function air(t,A){lsv.style.opacity=A.toFixed(3);if(A<=0)return;
  SH.forEach(function(h){h.n.setAttribute("opacity",(h.f*(.55+.45*Math.sin(t*.7+h.ph))).toFixed(3))});
  var fl=.012+.012*Math.sin(t*23.7)*Math.sin(t*7.3+1)+.008*Math.sin(t*41.1);flick.setAttribute("opacity",Math.max(0,fl).toFixed(3));bounce.setAttribute("opacity",(.85+fl*4).toFixed(3));
  var bx0=SCR.x-SCR.w*.35,bw=SCR.w*1.7,bh=SCR.y+SCR.h,ms=Math.max(.7,VW/1500);
  DU.forEach(function(m){var x=((m.x+m.vx*t)%1+1)%1,y=((m.y+m.vy*t)%1+1)%1;m.n.setAttribute("cx",(bx0+x*bw).toFixed(1));m.n.setAttribute("cy",(y*bh).toFixed(1));m.n.setAttribute("r",(m.s*ms).toFixed(2));
    m.n.setAttribute("opacity",(.18+.5*Math.max(0,Math.sin(t*m.tw+m.ph))).toFixed(3))});
  var bb=wG.getBoundingClientRect(),rb=th.getBoundingClientRect();if(bb.width>0){spill.setAttribute("cx",(bb.left-rb.left+bb.width/2).toFixed(1));spill.setAttribute("cy",(bb.top-rb.top+bb.height*.55).toFixed(1));spill.setAttribute("rx",(bb.width*.85).toFixed(1));spill.setAttribute("ry",(bb.height*1.5).toFixed(1))}
  spill.setAttribute("opacity",(GL*1.1).toFixed(3))}
/* ---------- layout: one camera, fixed reels ---------- */
var GAP=20,CAPOFF=.2,WM=1,WY=-184,VW=0,VH=0,K1=1,KF=1,S1=null,SF=null,SCR=null,S0=1,LBH=0;
function layout(){WD=null;var r=th.getBoundingClientRect();VW=r.width;VH=r.height;svg.setAttribute("viewBox","0 0 "+VW+" "+VH);
  var wb=wordBox();K1=Math.min(VW*.47/Math.max(-wb[0],wb[1]),.44*VH/260);
  S1={x:VW/2,y:VH/2+PY*K1};
  var cover=Math.max(VW/IMG.w,VH/IMG.h),sc=cover*(VW<700?1:1.32),sShow=VW/1330,sHide=VW/1224;sc=Math.max(sc,sHide);var iw=IMG.w*sc,ih=IMG.h*sc,scx=(IMG.x0+IMG.x1)/2,scy=(IMG.y0+IMG.y1)/2;
  var ox=Math.min(0,Math.max(VW-iw,VW/2-scx*sc)),oy=Math.min(0,Math.max(VH-ih,S1.y-scy*sc));
  bg.style.backgroundSize=iw.toFixed(1)+"px "+ih.toFixed(1)+"px";bg.style.backgroundPosition=ox.toFixed(1)+"px "+oy.toFixed(1)+"px";
  SCR={x:ox+IMG.x0*sc,y:oy+IMG.y0*sc,w:(IMG.x1-IMG.x0)*sc,h:(IMG.y1-IMG.y0)*sc};SCR.cx=SCR.x+SCR.w/2;SCR.cy=SCR.y+SCR.h/2;
  bg.style.transformOrigin=SCR.cx.toFixed(1)+"px "+SCR.cy.toFixed(1)+"px";
  S0=1.02*Math.max(SCR.cx/(SCR.w/2),(VW-SCR.cx)/(SCR.w/2),SCR.cy/(SCR.h/2),(VH-SCR.cy)/(SCR.h/2));
  KF=Math.min(SCR.h*.9/316,SCR.w*.9/480);SF={x:SCR.cx,y:SCR.cy-(22.5-PY)*KF};
  /* the wordmark sits in the dark band between the ceiling and the top of the screen; the gap above the screen equals the tagline's gap below it */
  var band=SCR.y-(oy+271*sc);GAP=band*.22;
  var hAv=band-2*GAP;WM=hAv/(145*KW*KF);WM=Math.min(WM,SCR.w*.5/(WFW*KF));if(VW<700){var wm2=VW*.44/(WFW*KF);if(wm2>WM){WM=wm2;GAP=Math.max(8,(band-145*KW*WM*KF)/2)}}
  if(VW>=700)WM=Math.min(WM,(band/2-.8*GAP)/(95*KW*KF));WY=(SCR.y-band/2+50*KW*WM*KF-SF.y)/KF+PY;
  LBH=Math.min(VH,VW/2.39);
  /* the tagline sits on the seats, halfway between the screen and the foot of the frame */
  tag.style.fontSize="";if(VW>860){var tw0=tag.offsetWidth,fs0=parseFloat(getComputedStyle(tag).fontSize);tag.style.fontSize=Math.max(30,Math.min(80,fs0*SCR.w*.7/tw0)).toFixed(1)+"px"}
  /* the tagline belongs to the screen: it hangs under it at a fixed share of the screen's height, its width about two thirds of the screen's */
  var sb=SCR.y+SCR.h,hh=tag.offsetHeight,fsz=parseFloat(getComputedStyle(tag).fontSize);tag.style.top=Math.min(sb+GAP-fsz*CAPOFF,VH-hh-Math.max(64,VH*.08)).toFixed(1)+"px";
  var D=Math.max(40,(S1.x/K1+CX)*1.03);DQ=D;Q1=D+LTOT+R*DELTA}
function camAt(t){var u=ez(seg(t,TG0,TG1));return {x:lerp(S1.x,SF.x,u),y:lerp(S1.y,SF.y,u),k:K1*Math.pow(KF/K1,u)}}

/* ---------- draw one frame ---------- */
function windState(t,delay){var q=Q1*wprof(seg(t,delay,delay+TW)),D=DQ;
  if(q<D)return {mode:"wind",w:0,g:D-q,rho:tau(r0)};
  if(q<=D+LTOT){var w=q-D;return {mode:"wind",w:w,g:0,rho:phOf(w)+tau(rr(phOf(w)))}}
  return {mode:"wind",w:LTOT,g:0,rho:phOf(LTOT)+tau(R)+(q-D-LTOT)/R}}
var DRAWN={};
function dash(n,key,f){var L=DRAWN[key]||(DRAWN[key]=n.getTotalLength());n.style.visibility=f>.002?"":"hidden";n.style.strokeDasharray=L;n.style.strokeDashoffset=(L*(1-f)).toFixed(1)}
function frame(t){
  var c=camAt(t);cam.setAttribute("transform","translate("+c.x.toFixed(2)+" "+c.y.toFixed(2)+") scale("+c.k.toFixed(4)+") translate(0 "+(-PY)+")");
  var maxFree=c.x/c.k+80;
  /* tapes */
  var ell=LT*ez(seg(t,TR0,TR1)),sts=[0,TRD].map(function(dl){return t<TR0?windState(t,dl):{mode:"reach",w:LTOT-ell,rho:phOf(LTOT-ell)+P}});
  tL.setAttribute("d",tapePath(sts[0],"un",false,maxFree));tR.setAttribute("d",tapePath(sts[1],"sp",true,maxFree));
  /* nerve endings bloom at the tips as they arrive */
  var b=eback(seg(t,TR1-.4,TR1+.25));
  [[fkL,1],[fkR,-1]].forEach(function(F){var tip=reachAt(ell),h=tip[2],sg=F[1];
    F[0].forEach(function(pp,i){var d=[-42,0,42][i]*Math.PI/180,L=(i===1?10:9)*b,x0=sg*tip[0],y0=sg*tip[1],a=h+d+(sg<0?Math.PI:0),x1=x0+L*Math.cos(a),y1=y0+L*Math.sin(a);
      pp[0].setAttribute("d",b>0&&t>=TR0?"M"+x0.toFixed(1)+" "+y0.toFixed(1)+"L"+x1.toFixed(1)+" "+y1.toFixed(1):"");pp[1].setAttribute("cx",x1.toFixed(1));pp[1].setAttribute("cy",y1.toFixed(1));pp[1].setAttribute("r",t>=TR0?(2.8*b).toFixed(2):0)})});
  /* letterbox, centred on the reels */
  var bh=Math.max(0,(VH-LBH)/2),bc=ez(seg(t,TB0,TB1))*(1-ez(seg(t,TH1,TH1+.8)));barsEl[0].style.height=barsEl[1].style.height=(bh*bc).toFixed(1)+"px";
  /* the n, drawn round the meeting point; gone once the cassette takes over */
  var nd=es(seg(t,TL0-.15,TL0+.6)),nout=1-es(seg(t,TH1+.05,TH1+.5));
  dash(nA,"n",nd);nA.style.opacity=nout;ko.setAttribute("opacity",0);dash(ko,"n",nd);
  dash(foot,"f",es(seg(t,TL0+.35,TL0+.8)));foot.style.opacity=1-es(seg(t,TSH0,TSH0+.4));
  /* letters rise in beside the reels, then lift, one after another, into the word above the cassette */
  var uW=ez(seg(t,TG0,TG1));
  LET.forEach(function(tx,i){var k=[0,1,5,6,7].indexOf(i),x,y,s,op;
    if(k>=0){var s0=TL0+.2+k*.08,a=eback(seg(t,s0,s0+.6)),mv=ez(seg(t,TH1+.05+k*.05,TH1+1.0+k*.05));
      x=lerp(STAGE[i],SLOT[i],mv);y=lerp(50+22*(1-a),WFY,mv);s=lerp(1,KW,mv);op=eo(seg(t,s0,s0+.35))}
    else{x=SLOT[i];y=WFY+10*(1-eo(seg(t,TX1-.4,TX1+.15)));s=KW;op=es(seg(t,TX1-.4,TX1+.1))}
    if(uW>0){var mm=1+(WM-1)*uW;x*=mm;s*=mm;y=lerp(y,WY,uW)}
    tx.setAttribute("transform","translate("+x.toFixed(2)+" "+y.toFixed(2)+") scale("+s.toFixed(4)+")");tx.style.opacity=op.toFixed(3);tx.style.fill=i>=4?"#FFB08E":"#F3E3E0"});
  /* the cassette closes round the reels */
  var sgq=seg(t,TH1+.6,TX1+.1),sg=eback(sgq);
  shellG.style.opacity=t>=TSH0?1:0;dash(shell,"s",es(seg(t,TSH0,TSH1)));shellG.setAttribute("transform","translate(0 22.5) scale("+lerp(SHS,1,sg).toFixed(4)+") translate(0 -22.5)");
  dash(trap,"t",es(seg(t,TX1-.45,TX1+.05)));
  /* the spark across the gap */
  drawSpark(seg(t,TS0,TS0+.85),1);pulse.style.display="none";
  /* the velvet becomes the screen: the camera pulls back into the theatre */
  var u=ez(seg(t,TG0,TG1)),sP=Math.pow(S0,1-u);
  var pw=SCR.w*sP+2,ph=SCR.h*sP+2;scr.style.left=Math.floor(SCR.cx-pw/2)+"px";scr.style.top=Math.floor(SCR.cy-ph/2)+"px";scr.style.width=Math.ceil(pw)+"px";scr.style.height=Math.ceil(ph)+"px";
  
  scr.style.opacity=0;svg.style.setProperty("--cu",UNC);svg.style.setProperty("--cs",SPC);svg.style.setProperty("--csh",SHC);svg.style.setProperty("--sk","#FFF6EE");svg.style.setProperty("--pk","#FFE7D6");bg.style.opacity=1;bg.style.transform="scale("+sP.toFixed(4)+")";bg.style.filter="brightness(.7) saturate(.92)";
  /* the tagline rises in, word by word */
  /* the tagline is lit by the spark: each word comes on as the spark's light reaches it, from the centre outward */
  /* it rides with the camera: just under the cassette while the screen fills the frame, settling under the screen as the room comes up */
  var tTop=parseFloat(tag.style.top)||0,tH=tag.offsetHeight,sbN=shell.getBoundingClientRect().bottom,tF=parseFloat(getComputedStyle(tag).fontSize),tG=sbN+tF*.45,ty=Math.max(lerp(tG,tTop,u),sbN+tF*.3),dy=Math.min(ty,VH-tH-Math.max(18,VH*.03))-tTop;
  if(!DONE||t<TEND)tag.style.transform=Math.abs(dy)<.5?"":"translateX(-50%) translateY("+dy.toFixed(1)+"px)";
  if(!WD){WD=WDS.map(function(w){var r=w.getBoundingClientRect();return Math.abs(r.left+r.width/2-innerWidth/2)/(innerWidth/2)})}
  WDS.forEach(function(w,i){var s0=TT0+WD[i]*.55,q=seg(t,s0,s0+.7),fl=Math.sin(Math.PI*seg(t,s0,s0+.45));
    w.style.transform=q<1?"translateY("+((1-eo(q))*.35).toFixed(3)+"em)":"none";w.style.opacity=eo(q).toFixed(3);w.style.filter="none";w.style.willChange=q<1?"transform,opacity":"auto"});
}

function drawSpark(sp,sc){spark.style.display=sp>0&&sp<1?"":"none";if(!(sp>0&&sp<1))return;
  spCore.setAttribute("r",(8*sc*Math.sin(Math.PI*Math.min(1,sp*2.4))).toFixed(2));
  spRings.forEach(function(rg,i){var q=seg(sp,i*.14,.8+i*.18);rg.setAttribute("r",(3+46*sc*eo(q)).toFixed(2));rg.setAttribute("opacity",(q>0?(1-q)*.95:0).toFixed(3))});
  spRays.forEach(function(ry,i){var a=(i*45+22.5)*Math.PI/180,q=seg(sp,0,.5),r1=(5+9*eo(q))*sc,r2=r1+12*sc*(1-q);ry.setAttribute("d","M"+(r1*Math.cos(a)).toFixed(2)+" "+(r1*Math.sin(a)).toFixed(2)+"L"+(r2*Math.cos(a)).toFixed(2)+" "+(r2*Math.sin(a)).toFixed(2));ry.setAttribute("opacity",(1-q).toFixed(3))})}
/* the sign switches on like a marquee (a stutter, then steady) and then breathes */
var GLOW_ON=TG1-.3;
function glow(t){var g=0;if(t>=GLOW_ON){var f=t-GLOW_ON;g=f<.7?[0,.85,.1,.6,.2,1,1][Math.floor(f/.7*6)]:.78+.22*Math.sin(2*Math.PI*(f-.7)/3.6-Math.PI/2)*-1}
  GL=g;nA_.setAttribute("slope",(2.4*g).toFixed(3));if(g>0)wG.setAttribute("filter","url(#th-neon)");else wG.removeAttribute("filter")}
/* after the opening: the sign keeps breathing and the signal keeps running through the cassette, every few seconds */
function idle(t){var tau=(t-TEND-.6)%4.8;if(t-TEND-.6<0)tau=-1;
  var q1=seg(tau,0,.8),q2=seg(tau,1.25,2.05),on1=tau>=0&&q1<1,on2=tau>=1.25&&q2<1;
  if(on1||on2){var s_=on1?LT*ez(q1):LT*(1-ez(q2)),p_=reachAt(s_),sg=on1?1:-1;pulse.style.display="";pulse.setAttribute("transform","translate("+(sg*p_[0]).toFixed(1)+" "+(sg*p_[1]).toFixed(1)+")")}else pulse.style.display="none";
  drawSpark(seg(tau,.72,1.4),.55)}
var IR=0,IT0=0;
function idleLoop(now){if(!IT0)IT0=now;if(scrollY<stTop())idle(TEND+(now-IT0)/1000);IR=requestAnimationFrame(idleLoop)}
/* ---------- run ---------- */
var t0=0,raf=0,DONE=false;
function finish(){if(DONE)return;DONE=true;cancelAnimationFrame(raf);frame(TEND);th.classList.add("done");root.classList.remove("opening");after();if(!reduce)IR=requestAnimationFrame(idleLoop)}
function tick(now){if(!t0)t0=now;var t=(now-t0)/1000;if(t>=TEND){finish();return}if(scrollY!==0)scrollTo({top:0,behavior:"instant"});frame(t);raf=requestAnimationFrame(tick)}
/* deep links (#home, a section, #signin) skip the opening and land where the link points; the bare page still plays it */
var HS=decodeURIComponent(location.hash.slice(1)),DEEP=!!HS&&FREEZE===null&&(HS==="home"||HS==="signin"||(/^[A-Za-z][\w-]*$/.test(HS)&&!!document.getElementById(HS)&&HS!=="open"));
function land(){function go_(){var y;if(HS==="home"||HS==="signin")y=stTop();else if(HS==="wire"){var sl=document.querySelector(".wire .slot");y=sl?sl.getBoundingClientRect().top+scrollY-innerHeight*.5:stTop()}else{var e=document.getElementById(HS);y=e?e.getBoundingClientRect().top+scrollY:stTop()}
    scrollTo({top:y,behavior:"instant"})}
  go_();requestAnimationFrame(go_);(document.fonts&&document.fonts.ready?document.fonts.ready:Promise.resolve()).then(function(){setTimeout(go_,60)});
  if(HS==="signin")setTimeout(function(){var b=document.getElementById("signin");if(b)b.click()},350)}
function start(){measure();layout();zone();
  if(FREEZE!==null){if(FREEZE>=TEND){DONE=true;frame(TEND);idle(FREEZE);th.classList.add("done");after()}else{frame(FREEZE);root.classList.add("opening")}return}
  var RY=0;try{var nv=performance.getEntriesByType&&performance.getEntriesByType("navigation")[0],ty=nv?nv.type:(performance.navigation&&performance.navigation.type===1?"reload":"");
    if(ty==="reload"||ty==="back_forward")RY=+sessionStorage.getItem("sc-y")||0}catch(e){}
  if(RY>0&&!DEEP&&!reduce){DONE=true;frame(TEND);th.classList.add("done");after();root.classList.remove("th-zone");
    var gy=function(){if(Math.abs(scrollY-RY)>2&&scrollY<40)scrollTo({top:RY,behavior:"instant"})};gy();requestAnimationFrame(gy);setTimeout(gy,300);zone();IR=requestAnimationFrame(idleLoop);return}
  if(reduce||DEEP){DONE=true;frame(TEND);th.classList.add("done");after();if(DEEP)land();else return;if(!reduce)IR=requestAnimationFrame(idleLoop);return}
  /* draw the first frame before the opening is revealed, so no painted frame ever shows it undrawn */
  frame(0);root.classList.add("opening");scrollTo({top:0,behavior:"instant"});raf=requestAnimationFrame(tick)}
function hold_(e){if(!DONE&&root.classList.contains("opening")&&e.cancelable)e.preventDefault()}addEventListener("touchmove",hold_,{passive:false});addEventListener("wheel",hold_,{passive:false});
if(skipB)skipB.addEventListener("click",function(e){e.stopPropagation();finish()});
addEventListener("keydown",function k(e){if(DONE){removeEventListener("keydown",k);return}if(e.key==="Escape"||e.key===" "||e.key==="Enter"){e.preventDefault();finish();removeEventListener("keydown",k)}});
addEventListener("resize",function(){if(!Q1)return;layout();if(DONE){frame(TEND);requestAnimationFrame(function(){placeFall();measureJump();move()})}});
var ready=document.fonts&&document.fonts.load?Promise.all([document.fonts.load('250 100px "Urbanist"'),document.fonts.load('700 40px "Bricolage Grotesque"')]):Promise.resolve();
Promise.race([ready,new Promise(function(r){setTimeout(r,1800)})]).then(function(){requestAnimationFrame(start)});

/* ---------- after the opening: page one to page two ---------- */
var stage=document.querySelector(".stage"),sh1=stage&&stage.querySelector("h1");
function stTop(){return stage?stage.offsetTop:VH}
function zone(){root.classList.toggle("th-zone",scrollY<stTop()-1)}
function after(){setupFall();measureJump();move();addEventListener("scroll",move,{passive:true});addEventListener("load",function(){placeFall();measureJump();move()});if(!reduce)setupSnap();setTimeout(function(){dispatchEvent(new Event("resize"))},30)}
function move(){zone();moveFall();moveJump()}

/* the tagline jumps from the seats onto the page, above the description */
var J=null;
function measureJump(){if(!sh1)return;var keep=tag.style.transform;tag.style.transform="";var a=tag.getBoundingClientRect(),b=sh1.getBoundingClientRect(),fa=parseFloat(getComputedStyle(tag).fontSize),fb=parseFloat(getComputedStyle(sh1).fontSize);tag.style.transform=keep;
  var sc=b.width/a.width,cx=a.left+a.width/2,cy=a.top+a.height/2,P=tag.querySelector(".w-un"),Q=sh1.querySelector(".w-un");
  if(P&&Q){tag.style.transform="";var pr=P.getBoundingClientRect(),qr=Q.getBoundingClientRect();tag.style.transform=keep;
    var px=pr.left+pr.width/2,py=pr.top+pr.height/2,qx=qr.left+qr.width/2,qy=qr.top+qr.height/2;J={dx:qx-(cx+sc*(px-cx)),dy:qy-(cy+sc*(py-cy)),s:sc}}
  else J={dx:(b.left+b.width/2)-cx,dy:(b.top+b.height/2)-cy,s:sc}}
function moveJump(){if(!J)return;var p=Math.max(0,Math.min(1,scrollY/stTop()));
  tag.style.setProperty("--tn","#F3E3E0");
  if(p<=0){tag.style.transform="";return}
  var x=J.dx*es(p),y=J.dy*p*p-Math.min(90,VH*.09)*Math.sin(Math.PI*p),s=1+(J.s-1)*es(p);
  tag.style.transform="translate(calc(-50% + "+x.toFixed(1)+"px),"+y.toFixed(1)+"px) scale("+s.toFixed(4)+")"}

/* the cassette falls from the screen onto the lap */
var fall=null,FG=null;
function setupFall(){if(reduce||fall||!stage)return;
  fall=document.createElementNS(NS,"svg");fall.setAttribute("class","th-fall on");fall.setAttribute("aria-hidden","true");fall.setAttribute("viewBox","-245 -140 490 325");
  fall.innerHTML=[tL,tR,forkL,forkR,hubL,hubR,shellG].map(function(n){return n.outerHTML}).join("");
  [].forEach.call(fall.querySelectorAll(".shell"),function(n){n.style.stroke="var(--csh)";n.setAttribute("fill","none")});
  [].forEach.call(fall.querySelectorAll(".t-un"),function(n){n.style.stroke="var(--cu)";n.setAttribute("fill","none");n.setAttribute("stroke-linecap","round")});
  [].forEach.call(fall.querySelectorAll(".t-sp"),function(n){n.style.stroke="var(--cs)";n.setAttribute("fill","none");n.setAttribute("stroke-linecap","round")});
  document.body.appendChild(fall);[tL,tR,forkL,forkR,hubL,hubR,shellG].forEach(function(n){n.style.visibility="hidden"});placeFall()}
var BQ=[[820,565],[1226,502],[1311,729],[848,786]],BB=[812,501,1315,791];
function homog(src,dst){var A=[],B=[];for(var i=0;i<4;i++){var x=src[i][0],y=src[i][1],u=dst[i][0],v=dst[i][1];A.push([x,y,1,0,0,0,-u*x,-u*y]);B.push(u);A.push([0,0,0,x,y,1,-v*x,-v*y]);B.push(v)}
  for(var c=0;c<8;c++){var m=c;for(var r=c+1;r<8;r++)if(Math.abs(A[r][c])>Math.abs(A[m][c]))m=r;var tA=A[c];A[c]=A[m];A[m]=tA;var tB=B[c];B[c]=B[m];B[m]=tB;
    for(var r2=c+1;r2<8;r2++){var f=A[r2][c]/A[c][c];for(var k=c;k<8;k++)A[r2][k]-=f*A[c][k];B[r2]-=f*B[c]}}
  var h=[];for(var r3=7;r3>=0;r3--){var sum=B[r3];for(var k2=r3+1;k2<8;k2++)sum-=A[r3][k2]*h[k2];h[r3]=sum/A[r3][r3]}
  return [h[0],h[1],h[2],h[3],h[4],h[5],h[6],h[7],1]}
function placeFall(){if(!fall)return;var cs=getComputedStyle(stage),k=KF,w=490*k,h=325*k;fall.style.width=w+"px";fall.style.height=h+"px";
  /* the shell's outer edge in the clone's own pixels, and where it sits on the screen at the end of the opening */
  var src=[[-240,-135],[240,-135],[240,180],[-240,180]].map(function(q){return [(q[0]+245)*k,(q[1]+140)*k]});
  var start=src.map(function(q){return [SF.x-245*k+q[0],SF.y+(-140-PY)*k+q[1]]});
  var hx=parseFloat(cs.getPropertyValue("--hx")),hy=parseFloat(cs.getPropertyValue("--hy")),hw=parseFloat(cs.getPropertyValue("--hw")),top=stTop(),end;
  if(hw>0){var s=hw/(BB[2]-BB[0]),x0=hx-BB[0]*s,y0=hy-BB[1]*s;end=BQ.map(function(q){return [x0+q[0]*s,top+y0+q[1]*s]})}
  else end=start.map(function(q){return [q[0],q[1]+top]});
  FG={src:src,start:start,end:end,sig:fsig()};moveFall()}
/* the page can move after the first measure (iPhone): what the fall was measured against is checked every frame, and where the page is comes from the stage's live place on screen */
function fsig(){return stage?stage.offsetTop+"|"+stage.offsetWidth+"|"+stage.offsetHeight:""}
function moveFall(){if(!fall||!FG)return;if(FG.sig!==fsig()){placeFall();return}var y=stage?stTop()-stage.getBoundingClientRect().top:scrollY,p=Math.max(0,Math.min(1,y/stTop())),e=p*p*(1.6-.6*p);
  var dst=FG.start.map(function(a,i){var b=FG.end[i];return [lerp(a[0],b[0],e),lerp(a[1],b[1],e)-y]}),H=homog(FG.src,dst);
  fall.style.transform="matrix3d("+[H[0],H[3],0,H[6],H[1],H[4],0,H[7],0,0,1,0,H[2],H[5],0,H[8]].map(function(v){return +v.toFixed(8)}).join(",")+")";
  var lt=es(seg(p,0,.35));fall.style.setProperty("--cu",UNC);fall.style.setProperty("--cs",SPC);fall.style.setProperty("--csh",SHC);fall.classList.toggle("landed",p>=.999)}

/* one scroll on page one carries the viewer to page two (and back up from the top of page two) */
var SN=null,GE=-1e9,TS=-1e9;
function go(to,dd){if(SN)return;var from=scrollY;if(Math.abs(to-from)<2)return;var d=dd||(to>from?1500:1150),s=0;
  function step(now){if(!s)s=now;var q=Math.min(1,(now-s)/d),e=q<.5?4*q*q*q:1-Math.pow(-2*q+2,3)/2;scrollTo({top:from+(to-from)*e,behavior:"instant"});if(fall||J)move();if(q<1)SN=requestAnimationFrame(step);else{SN=null;GE=performance.now()}}
  SN=requestAnimationFrame(step)}
function setupSnap(){
  function down(){return scrollY<stTop()-2}
  function upAt(){return scrollY>0&&scrollY<=stTop()+2}
  /* page two to "What is Scenapse?": one scroll carries the viewer there, so WIRE flies down in one clean move */
  function t2(){if(window.__wireT){var w=window.__wireT();if(w!==null)return w}var s=document.querySelector(".wire .slot");return s?Math.round(s.getBoundingClientRect().top+scrollY-innerHeight*.5):null}
  function down2(){var T=t2();return T!==null&&scrollY>=stTop()-2&&scrollY<T-2?T:null}
  function up2(){var T=t2();return T!==null&&scrollY>stTop()+2&&scrollY<=T+2}
  function snap(dir){if(dir>0){if(down()){go(stTop());return true}var T=down2();if(T!==null){go(T,1900);return true}}
    else{if(up2()){go(stTop(),1600);return true}if(upAt()){go(0);return true}}return false}
  addEventListener("wheel",function(e){if(SN){e.preventDefault();return}
    if(Math.abs(e.deltaY)<1)return;if(snap(e.deltaY>0?1:-1))e.preventDefault()},{passive:false});
  var ty=null;
  addEventListener("touchstart",function(e){ty=SN?null:e.touches[0].clientY;TS=performance.now()},{passive:true});
  addEventListener("touchmove",function(e){if(SN||performance.now()-GE<350){e.preventDefault();return}if(ty===null||TS<GE){if(e.cancelable&&(down()||up2()||upAt()||down2()!==null))e.preventDefault();return}var dy=ty-e.touches[0].clientY;
    var zd=down()||down2()!==null,zu=up2()||upAt();
    if(zd&&dy>0){e.preventDefault();if(dy>22){ty=null;snap(1)}}else if(zu&&dy<0){e.preventDefault();if(dy<-22){ty=null;snap(-1)}}},{passive:false});
  addEventListener("keydown",function(e){var tg=e.target&&e.target.tagName;if(tg==="INPUT"||tg==="TEXTAREA")return;
    var dn=e.key==="ArrowDown"||e.key==="PageDown"||(e.key===" "&&tg!=="BUTTON"),up=e.key==="ArrowUp"||e.key==="PageUp";
    if(SN&&(dn||up)){e.preventDefault();return}
    if((dn&&snap(1))||(up&&snap(-1)))e.preventDefault()});
  /* phones: a fling, a scroll the browser would not let us cancel, or the address bar changing size can leave the page resting between two stops,
     with the cassette mid-fall and W I R E mid-flight. Once scrolling has gone quiet and no finger is down, carry it on to the stop it was heading for. */
  if(matchMedia("(hover:none),(pointer:coarse)").matches){
    var held=false,stl=0,ly=scrollY,dir=0,at=null,rz=false,lt=0;
    function settle(){if(SN||held)return;var y=scrollY,a=stTop(),T=t2(),lo,hi;
      if(y>1&&y<a-1){lo=0;hi=a}else if(T!==null&&y>a+1&&y<T-1){lo=a;hi=T}
      else{at=y<=1?0:Math.abs(y-a)<=1?1:T!==null&&Math.abs(y-T)<=14?2:null;rz=false;dir=0;return}
      /* after the screen changed size, go back to the stop the viewer was resting on; otherwise on to where the scroll was heading */
      var fing=performance.now()-lt<1600&&TS>GE,to=rz&&at!==null?[0,a,T][at]:fing&&dir>0?hi:fing&&dir<0?lo:(y-lo<hi-y?lo:hi);rz=false;dir=0;go(to,Math.max(380,Math.min(1100,Math.abs(to-y)*1.7)))}
    function arm(){clearTimeout(stl);stl=setTimeout(settle,180)}
    addEventListener("scroll",function(){var y=scrollY;if(!SN&&Math.abs(y-ly)>.5)dir=y>ly?1:-1;ly=y;arm()},{passive:true});
    addEventListener("touchstart",function(){held=true;rz=false;lt=performance.now();clearTimeout(stl)},{passive:true});
    ["touchend","touchcancel"].forEach(function(n){addEventListener(n,function(e){lt=performance.now();held=e.touches&&e.touches.length>0;if(!held)arm()},{passive:true})});
    function rsz(){rz=true;arm()}addEventListener("resize",rsz);if(window.visualViewport)visualViewport.addEventListener("resize",rsz);
    arm()}
  if(cue)cue.addEventListener("click",function(){go(stTop())})}
var syT;addEventListener("scroll",function(){clearTimeout(syT);syT=setTimeout(function(){try{sessionStorage.setItem("sc-y",String(Math.round(scrollY)))}catch(e){}},250)},{passive:true});
addEventListener("pagehide",function(){try{sessionStorage.setItem("sc-y",String(Math.round(scrollY)))}catch(e){}});
window.__opening={frame:frame,finish:finish,TEND:TEND,go:go};
})();
