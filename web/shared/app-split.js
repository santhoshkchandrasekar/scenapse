/* Phone apps: the House and the Booth as fixed split screens (APP-25). Styles: shared/app-split.css.
   On in the installed apps. In a phone browser, add ?split=1 to the address once to try it (?split=0 turns it off). */
(function(){
 var W=window,D=document,R=D.documentElement;
 if(!matchMedia("(max-width:640px)").matches)return;
 var KEY="scenapse-split",q=/[?&]split=([01])/.exec(location.search);
 try{if(q){if(q[1]==="1")localStorage.setItem(KEY,"1");else localStorage.removeItem(KEY)}}catch(e){}
 function inApp(){if(W.ScenapseApp)return true;try{return W.parent!==W&&!!W.parent.ScenapseApp}catch(e){return false}}
 function wanted(){try{return localStorage.getItem(KEY)==="1"}catch(e){return false}}
 if(!inApp()&&!wanted())return;
 if(!D.getElementById("splices")||!D.getElementById("b-stage"))return;
 R.classList.add("apx");
 var ON=true;   /* false while this phone cannot hold the split screens (see the fit, below): the pages then scroll as before */
 /* what this file adds to the page is nothing outside the split, whatever stylesheet is or is not in force */
 var base=D.createElement("style");base.textContent=".apx-th,.apx-dd,.apx-back{display:none}";(D.head||R).appendChild(base);

 var ARROW='<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3 5 8l5 5"/></svg>';
 var GLASS='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg>';
 function el(t,c){var e=D.createElement(t);if(c)e.className=c;return e}
 var mine=false;
 function kick(){setTimeout(function(){mine=true;try{dispatchEvent(new Event("resize"))}finally{mine=false}},30)}

 /* ---- windows: one at a time, over everything, and the phone's Back closes it ---- */
 var cur="",pushed=false,hosts={};
 function shut(){if(!cur)return;R.classList.remove(cur);if(hosts[cur])hosts[cur].scrollTop=0;cur="";pushed=false;kick();fit()}
 function close(){if(!cur)return;if(pushed){pushed=false;try{history.back();return}catch(e){}}shut()}
 function open(cls){if(!ON||cur===cls)return;if(cur)shut();cur=cls;R.classList.add(cls);if(hosts[cls])hosts[cls].scrollTop=0;
  try{history.pushState({apx:cls},"");pushed=true}catch(e){pushed=false}kick();heads()}
 function back(host,cls,label){hosts[cls]=host;var b=el("button","apx-back");b.type="button";b.setAttribute("aria-label","Back to the "+label);b.innerHTML=ARROW;
  b.addEventListener("click",function(e){e.stopPropagation();e.preventDefault();close()});host.appendChild(b)}
 addEventListener("popstate",function(){if(cur){pushed=false;shut()}});
 /* the phone's Back (shared/tabs.js): the suggestions first; a window only when asked for more than those */
 W.__apxBack=function(only){if(R.classList.contains("apx-ddon")){R.classList.remove("apx-ddon");return true}if(only||!cur)return false;close();return true};
 /* Escape closes a window, unless a sheet or dialog is open on top of it: that one takes the key */
 addEventListener("keydown",function(e){if(e.code==="Escape"&&cur&&!(W.__scOverlay&&W.__scOverlay()))close()},true);

 /* ---- House: Splices on top, the World below ---- */
 var sp=D.getElementById("splices"),rack=D.getElementById("h-rack"),scr=D.getElementById("h-screen");
 if(sp&&rack&&scr){back(sp,"apx-w-splice","House");
  rack.addEventListener("click",function(e){if(e.target.closest(".h-spine")&&cur!=="apx-w-splice")open("apx-w-splice")});
  scr.addEventListener("click",function(e){if(!ON||cur==="apx-w-splice")return;e.preventDefault();e.stopPropagation();open("apx-w-splice")},true)}
 var wv=D.getElementById("worlds-view"),wl=D.getElementById("h-wvl");
 if(wv&&wl){back(wv,"apx-w-world","House");
  wl.addEventListener("click",function(e){var li=e.target.closest(".h-wv-it");if(!ON||!li||cur==="apx-w-world")return;e.stopPropagation();e.preventDefault();open("apx-w-world");
   setTimeout(function(){if(!li.classList.contains("on")){var r=li.querySelector(".h-wv-row");if(r)r.click()}li.scrollIntoView({block:"center"})},80)},true)}

 /* ---- Booth: CritAIque and what you saved on top; Mixtapes and Before you watch share the rest ---- */
 var booth=D.getElementById("booth"),st=D.getElementById("b-stage"),mx=D.getElementById("b-mixtapes"),cl=D.getElementById("b-call");
 var pick=function(){},boothFit=function(){return true};
 if(booth&&st&&mx&&cl){
  var hero=el("div","apx-hero"),two=el("div","apx-two"),th=el("div","apx-th"),tabs=el("div","apx-tabs"),cnt=el("span","apx-cnt");
  booth.insertBefore(hero,st);hero.appendChild(st);booth.appendChild(two);
  /* the i of the part that shows rides beside the switch: its heading is hidden here, and its words still need saying */
  var tip=el("button","sc-i apx-i");tip.type="button";
  tabs.setAttribute("role","group");th.appendChild(tabs);th.appendChild(tip);th.appendChild(cnt);two.appendChild(th);two.appendChild(mx);two.appendChild(cl);
  var tipFor=function(i){var s=D.querySelector(i?"#b-call-t .sc-hi":"#b-mx-t .sc-hi");tip.hidden=!s;if(!s)return;
   ["data-i","data-i-title","aria-label"].forEach(function(a){tip.setAttribute(a,s.getAttribute(a)||"")});tip.setAttribute("data-k",i?"call":"mix");
   if(tip.getAttribute("aria-expanded")==="true")D.body.click()};
  /* the saved row is made by the phone layer a moment later: it belongs with CritAIque */
  var adopt=function(){var s=D.getElementById("ap-saved");if(s&&s.parentNode!==hero)hero.appendChild(s)};
  adopt();new MutationObserver(adopt).observe(booth,{childList:true,subtree:true});
  var secs=[mx,cl],lists=["#b-shelf>li","#b-prog>li"],words=[["tape","tapes"],["film","films"]],on=0;
  var count=function(){var n=[].filter.call(D.querySelectorAll(lists[on]),function(li){return !li.querySelector(".b-blank")}).length;   /* the New tape slot is not a tape */var t=n?n+" "+words[on][n===1?0:1]:"";if(cnt.textContent!==t)cnt.textContent=t};
  pick=function(i){on=i;secs.forEach(function(s,j){if(j===i)s.removeAttribute("data-off");else s.setAttribute("data-off","")});
   [].forEach.call(tabs.children,function(x,j){x.setAttribute("aria-pressed",j===i?"true":"false")});tipFor(i);count();kick()};
  [["b-mx-t"],["b-call-t"]].forEach(function(p,i){var h=D.getElementById(p[0]),bt=el("button"),c=el("span","sc-h");bt.type="button";
   c.innerHTML=h?h.innerHTML:"";[].forEach.call(c.querySelectorAll("button"),function(x){x.remove()});bt.appendChild(c);tabs.appendChild(bt);
   bt.addEventListener("click",function(){pick(i)})});
  pick(0);new MutationObserver(function(){count();fit()}).observe(booth,{childList:true,subtree:true});
  var zoom=function(){R.style.setProperty("--apx-cz",((Math.min(innerWidth,booth.clientWidth||innerWidth)-48)/2/260).toFixed(4))};
  zoom();addEventListener("resize",zoom);

  /* an ask, however it starts (typed, picked, spoken), opens the answer in its window */
  back(st,"apx-w-ask","Booth");
  var form=D.getElementById("b-form"),fld=D.getElementById("b-fld"),qs=D.getElementById("b-qs"),ans=D.getElementById("b-ans");
  var armed=0,arm=function(){armed=Date.now()},mic=D.getElementById("b-mic");
  if(form)form.addEventListener("submit",arm,true);if(qs)qs.addEventListener("click",arm,true);
  if(mic)["pointerdown","pointerup","click"].forEach(function(t){mic.addEventListener(t,arm,true)});
  if(form)new MutationObserver(function(){if(form.classList.contains("is-run")&&!booth.hidden&&Date.now()-armed<20000)open("apx-w-ask")}).observe(form,{attributes:true,attributeFilter:["class"]});
  /* an answer that finished while the viewer was away is shown when the Booth is next on screen */
  var fresh=function(){if(ans&&ans.querySelector(".b-new")&&!booth.hidden&&!cur)open("apx-w-ask")};
  if(ans)new MutationObserver(fresh).observe(ans,{childList:true});

  /* suggestions drop from the box and narrow as you type */
  if(form&&fld&&qs){
   var dd=el("ul","apx-dd");dd.setAttribute("role","listbox");dd.setAttribute("aria-label","Suggestions");form.appendChild(dd);
   var hide=function(){R.classList.remove("apx-ddon")};
   var text=function(c){return (c.getAttribute("data-q")||c.textContent||"").trim()};
   var fill=function(){if(!ON)return;var raw=fld.value.trim().toLowerCase(),chips=[].filter.call(qs.querySelectorAll("button"),function(c){return !c.hasAttribute("data-go")&&text(c)});
    var same=chips.some(function(c){return text(c).toLowerCase()===raw}),v=same?"":raw,n=0;dd.textContent="";
    chips.forEach(function(c){var t=text(c),k=t.toLowerCase().indexOf(v);if(k<0||(same&&t.toLowerCase()===raw))return;
     var li=el("li"),b=el("button"),s=el("span");b.type="button";b.setAttribute("role","option");b.innerHTML=GLASS;
     if(v){s.appendChild(D.createTextNode(t.slice(0,k)));var m=el("b");m.textContent=t.slice(k,k+v.length);s.appendChild(m);s.appendChild(D.createTextNode(t.slice(k+v.length)))}else s.textContent=t;
     b.appendChild(s);b.addEventListener("click",function(){hide();fld.blur();c.click()});li.appendChild(b);dd.appendChild(li);n++});
    R.classList.toggle("apx-ddon",n>0);room()};
   /* the list never runs under the keyboard: it is as tall as the screen still showing below the box, and scrolls */
   var room=function(){if(!R.classList.contains("apx-ddon"))return;var v=vv,h=v?v.height+(v.offsetTop||0):innerHeight;dd.style.maxHeight=Math.max(58,Math.round(h-dd.getBoundingClientRect().top-10))+"px"};
   var vv=null;try{vv=W.top.visualViewport}catch(e){}vv=vv||W.visualViewport;
   if(vv){vv.addEventListener("resize",room);addEventListener("pagehide",function(){vv.removeEventListener("resize",room)})}
   addEventListener("resize",function(){setTimeout(room,60)});
   dd.addEventListener("pointerdown",function(e){e.preventDefault()});
   fld.addEventListener("focus",fill);fld.addEventListener("input",fill);fld.addEventListener("click",fill);
   fld.addEventListener("blur",function(){setTimeout(hide,120)});
   fld.addEventListener("keydown",function(e){if(e.code==="Escape"){hide();e.stopPropagation()}});
   form.addEventListener("submit",hide,true);
  }

  /* the Booth's fit. Steps: tighter gaps, then the saved cards lose their film row, then their second line; on a small
     phone the saved question is one line and the small line under each cassette and poster goes. The row of posters
     goes four across before a step is taken for it. Both shelves are measured, so the switch never moves. */
  var BL=["apx-b1","apx-b2","apx-b3","apx-b4"];
  var show=function(i){secs.forEach(function(s,j){if(j===i)s.removeAttribute("data-off");else s.setAttribute("data-off","")})};
  var need=function(i){show(i);var l=D.querySelector(i?"#b-prog":"#b-shelf"),m=0;if(!l)return 0;
   [].forEach.call(l.querySelectorAll("*"),function(e){var r=e.getBoundingClientRect();if(r.width>0&&r.height>0&&r.bottom>m)m=r.bottom});return m};
  /* the row gives way in steps: tab icons, then the count, then the Sample key's cross and its word, then the i. The i keeps 12 px clear of whatever sits after it
     (the count, or the Sample key from shared/clean.js), so its tap area never reaches a neighbour. */
  var rowFit=function(){R.classList.remove("apx-t1","apx-t2","apx-t3");
   var over=function(){var a=th.getBoundingClientRect(),b=tabs.getBoundingClientRect(),t=tip.getBoundingClientRect(),end=t.width>0?t.right+4:b.right,bad=end>a.right+.5;
    [].forEach.call(th.children,function(x){if(x===tabs||x===tip)return;var c=x.getBoundingClientRect();if(c.width>0&&(c.right>a.right+.5||end+(x.tagName==="BUTTON"||!t.width?8:4)>c.left))bad=true});return bad};
   var key=th.querySelector(".cp-hide");if(key)key.classList.remove("cp-t1","cp-t2");
   var steps=[function(){R.classList.add("apx-t1")},function(){R.classList.add("apx-t2")}];
   if(key)steps.push(function(){key.classList.add("cp-t1")},function(){key.classList.add("cp-t2")});
   steps.push(function(){R.classList.add("apx-t3")});
   for(var i=0;i<steps.length&&over();i++)steps[i]()};
  W.ScenapseApxRow=rowFit;
  boothFit=function(){
   if(booth.hidden)return true;
   var ok=false,lim=0,n0=0,n1=0,lv;
   BL.concat("apx-p4").forEach(function(c){R.classList.remove(c)});R.style.setProperty("--apx-air","0px");rowFit();
   for(lv=0;lv<=BL.length&&!ok;lv++){
    if(lv)R.classList.add(BL[lv-1]);
    lim=two.getBoundingClientRect().bottom-6;n0=need(0);n1=need(1);
    /* three posters across while they fit; four once the gaps have already closed up */
    if(n1>lim&&lv){R.classList.add("apx-p4");n1=need(1)}
    ok=n0<=lim&&n1<=lim}
   /* a tall phone: the room left over goes between the parts, not all under the last one */
   if(ok&&!R.classList.contains("apx-b1"))R.style.setProperty("--apx-air",Math.max(0,Math.min(44,(lim-Math.max(n0,n1)-10)/2.5)).toFixed(1)+"px");
   show(on);return ok};
 }

 /* ---- the fit: nothing is ever cut. Each screen gives up its least important parts, one step at a time, until all of
    it shows; a phone too short even then keeps the scrolling pages. It is measured on the phone itself, so a larger
    text size or an unusual screen gets the same care as the sizes that were tried. ---- */
 var HL=["apx-h1","apx-h2","apx-h3","apx-h4","apx-h5"],HMIN=[84,84,76,64,56,0],fitT=0,nofit="";
 /* the count in the Splice card ("3 Syncs 2 Asyncs") shares its row with the viewers: when it is too wide it gives way in steps, and is never cut */
 var CL=["apx-c1","apx-c2","apx-c3"];
 function countFit(){var c=D.getElementById("h-count"),i;CL.forEach(function(x){R.classList.remove(x)});
  if(!c||!c.offsetWidth)return;for(i=0;i<CL.length&&c.scrollWidth>c.clientWidth+.5;i++)R.classList.add(CL[i])}
 function houseFit(){
  var hs=D.getElementById("house"),w=D.getElementById("worlds-view"),i,svg;
  if(!hs||hs.hidden||!w)return true;
  HL.forEach(function(c){R.classList.remove(c)});countFit();
  /* a viewer with Splices of their own: live.js lists them and the sample card is gone (shared/live-own.js). The list
     scrolls inside its part, so the fit only makes sure the part is worth having: two rows, or one on a small phone */
  var own=D.getElementById("lv-spl");
  if(own&&own.offsetHeight&&!(scr&&scr.offsetHeight)){
   var room=function(n){return own.clientHeight>=n&&w.getBoundingClientRect().bottom<=hs.getBoundingClientRect().bottom+1};
   if(room(150))return true;R.classList.add("apx-h1","apx-h2");return room(72)}
  svg=D.querySelector("#h-reelm svg");if(!svg)return true;   /* not drawn yet: the next pass measures it */
  /* the order things give way: the line under the reel to one line, the headings closer, the line gone, the date
     gone, and on a small phone the card itself */
  for(i=0;i<=HL.length;i++){
   if(i)R.classList.add(HL[i-1]);
   /* the last step is the small phone's: the Splice is its tabs and its viewers, nothing else (the reel is not shown small, it waits in the window) */
   if(svg.getBoundingClientRect().height>=HMIN[i]&&w.getBoundingClientRect().bottom<=hs.getBoundingClientRect().bottom+1&&
      (!scr||!sp||scr.getBoundingClientRect().bottom<=sp.getBoundingClientRect().bottom+1))return true}
  return false}
 /* a heading that has no room for its small Sample mark lets the mark go, never the name */
 function heads(){[].forEach.call(D.querySelectorAll("#splices .sc-wrap>h1.sc-h,#h-wv-t,#b-ask-t"),function(h){
  h.classList.remove("apx-nt");var t=h.querySelector(".sc-tag");if(!t||!t.offsetWidth)return;
  var r=h.getBoundingClientRect(),c=getComputedStyle(h);var lamp=h.id==="b-ask-t"?D.querySelector("#b-stage .b-lamp"):null,lim=r.right-parseFloat(c.paddingRight);
  if(lamp&&lamp.offsetWidth)lim=Math.min(lim,lamp.getBoundingClientRect().left-4);   /* the projector sits at the end of the CritAIque row */
  if(t.getBoundingClientRect().right>lim+.5)h.classList.add("apx-nt")})}
 function off(){if(!ON)return;if(cur)shut();ON=false;
  ["apx","apx-ddon","apx-p4","apx-t1","apx-t2","apx-t3","apx-b1","apx-b2","apx-b3","apx-b4"].concat(HL,CL).forEach(function(c){R.classList.remove(c)});R.style.removeProperty("--apx-air");kick()}
 /* a keyboard makes the screen short for a moment (Android): that is not a new phone, so nothing is measured while a field has the caret */
 function typing(){var a=D.activeElement;return !!a&&/^(INPUT|TEXTAREA)$/.test(a.tagName)}
 function fit(){clearTimeout(fitT);fitT=setTimeout(function(){
  if(typing())return;
  if(!matchMedia("(max-width:640px)").matches){off();return}
  var size=innerWidth+"x"+innerHeight;if(nofit&&nofit!==size)nofit="";   /* a size that could not fit is not tried again */
  if(nofit){off();return}
  if(!ON){ON=true;R.classList.add("apx");kick()}
  heads();
  if(cur)return;   /* a window is open: the fit runs when it closes */
  if(!(houseFit()&&boothFit())){nofit=size;off()}},40)}
 addEventListener("resize",function(){if(!mine)fit()});addEventListener("load",fit);addEventListener("pageshow",fit);
 D.addEventListener("visibilitychange",function(){if(!D.hidden)fit()});D.addEventListener("focusout",function(){setTimeout(fit,300)});
 if(D.fonts&&D.fonts.ready)D.fonts.ready.then(fit);
 var reelHost=D.getElementById("h-reelm");if(reelHost)new MutationObserver(fit).observe(reelHost,{childList:true});
 /* the viewer's own Splices arrive after the page (live.js), and the samples step aside a moment later (live-own.js) */
 var spw=D.querySelector("#splices>.sc-wrap");if(spw)new MutationObserver(fit).observe(spw,{childList:true});
 var own=function(){return (R.classList.contains("lo-hasspl")?"o":"")+(R.classList.contains("lv-real")?"r":"")},hadOwn=own();
 new MutationObserver(function(){var n=own();if(n!==hadOwn){hadOwn=n;fit()}}).observe(R,{attributes:true,attributeFilter:["class"]});
 fit();

 /* ---- links into the House and the Booth land in the right place ---- */
 function land(h,changed){h=h||"";
  if(changed&&cur)shut();
  if(/^(splice|world)-[a-z0-9]+$/.test(h))open("apx-w-splice");
  else if(/^critique-[\w-]+$/.test(h))open("apx-w-ask");
  else if(/^(mixtapes|mix-[\w-]+)$/.test(h))pick(0);
  else if(/^(call|call-[\w-]+)$/.test(h))pick(1);
  if(typeof fresh==="function")fresh()}
 addEventListener("hbview",function(e){var d=e.detail||{};land(d.hash,d.changed);fit()});
 land(decodeURIComponent(location.hash.replace(/^#/,"")),false);
})();
