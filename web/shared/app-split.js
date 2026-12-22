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

 var ARROW='<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3 5 8l5 5"/></svg>';
 var GLASS='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg>';
 function el(t,c){var e=D.createElement(t);if(c)e.className=c;return e}
 function kick(){setTimeout(function(){dispatchEvent(new Event("resize"))},30)}

 /* ---- windows: one at a time, over everything, and the phone's Back closes it ---- */
 var cur="",pushed=false,hosts={};
 function shut(){if(!cur)return;R.classList.remove(cur);if(hosts[cur])hosts[cur].scrollTop=0;cur="";pushed=false;kick()}
 function close(){if(!cur)return;if(pushed){pushed=false;try{history.back();return}catch(e){}}shut()}
 function open(cls){if(cur===cls)return;if(cur)shut();cur=cls;R.classList.add(cls);if(hosts[cls])hosts[cls].scrollTop=0;
  try{history.pushState({apx:cls},"");pushed=true}catch(e){pushed=false}kick()}
 function back(host,cls,label){hosts[cls]=host;var b=el("button","apx-back");b.type="button";b.setAttribute("aria-label","Back to the "+label);b.innerHTML=ARROW;
  b.addEventListener("click",function(e){e.stopPropagation();e.preventDefault();close()});host.appendChild(b)}
 addEventListener("popstate",function(){if(cur){pushed=false;shut()}});
 W.__apxBack=function(){if(R.classList.contains("apx-ddon")){R.classList.remove("apx-ddon");return true}if(!cur)return false;close();return true};   /* the phone's Back (shared/tabs.js) */
 D.addEventListener("keydown",function(e){if(e.code==="Escape"&&cur)close()});

 /* ---- House: Splices on top, the World below ---- */
 var sp=D.getElementById("splices"),rack=D.getElementById("h-rack"),scr=D.getElementById("h-screen");
 if(sp&&rack&&scr){back(sp,"apx-w-splice","House");
  rack.addEventListener("click",function(e){if(e.target.closest(".h-spine")&&cur!=="apx-w-splice")open("apx-w-splice")});
  scr.addEventListener("click",function(e){if(cur==="apx-w-splice")return;e.preventDefault();e.stopPropagation();open("apx-w-splice")},true)}
 var wv=D.getElementById("worlds-view"),wl=D.getElementById("h-wvl");
 if(wv&&wl){back(wv,"apx-w-world","House");
  wl.addEventListener("click",function(e){var li=e.target.closest(".h-wv-it");if(!li||cur==="apx-w-world")return;e.stopPropagation();e.preventDefault();open("apx-w-world");
   setTimeout(function(){if(!li.classList.contains("on")){var r=li.querySelector(".h-wv-row");if(r)r.click()}li.scrollIntoView({block:"center"})},80)},true)}

 /* ---- Booth: CritAIque and what you saved on top; Mixtapes and Before you watch share the rest ---- */
 var booth=D.getElementById("booth"),st=D.getElementById("b-stage"),mx=D.getElementById("b-mixtapes"),cl=D.getElementById("b-call");
 var pick=function(){};
 if(booth&&st&&mx&&cl){
  var hero=el("div","apx-hero"),two=el("div","apx-two"),th=el("div","apx-th"),tabs=el("div","apx-tabs"),cnt=el("span","apx-cnt");
  booth.insertBefore(hero,st);hero.appendChild(st);booth.appendChild(two);
  tabs.setAttribute("role","group");th.appendChild(tabs);th.appendChild(cnt);two.appendChild(th);two.appendChild(mx);two.appendChild(cl);
  /* the saved row is made by the phone layer a moment later: it belongs with CritAIque */
  var adopt=function(){var s=D.getElementById("ap-saved");if(s&&s.parentNode!==hero)hero.appendChild(s)};
  adopt();new MutationObserver(adopt).observe(booth,{childList:true,subtree:true});
  var secs=[mx,cl],lists=["#b-shelf>li","#b-prog>li"],words=[["tape","tapes"],["film","films"]],on=0;
  var count=function(){var n=D.querySelectorAll(lists[on]).length;var t=n?n+" "+words[on][n===1?0:1]:"";if(cnt.textContent!==t)cnt.textContent=t};
  pick=function(i){on=i;secs.forEach(function(s,j){if(j===i)s.removeAttribute("data-off");else s.setAttribute("data-off","")});
   [].forEach.call(tabs.children,function(x,j){x.setAttribute("aria-pressed",j===i?"true":"false")});count();kick()};
  [["b-mx-t"],["b-call-t"]].forEach(function(p,i){var h=D.getElementById(p[0]),bt=el("button"),c=el("span","sc-h");bt.type="button";
   c.innerHTML=h?h.innerHTML:"";[].forEach.call(c.querySelectorAll("button"),function(x){x.remove()});bt.appendChild(c);tabs.appendChild(bt);
   bt.addEventListener("click",function(){pick(i)})});
  pick(0);new MutationObserver(count).observe(two,{childList:true,subtree:true});
  var fit=function(){R.style.setProperty("--apx-cz",((Math.min(innerWidth,booth.clientWidth||innerWidth)-48)/2/260).toFixed(4))};
  fit();addEventListener("resize",fit);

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
   var fill=function(){var raw=fld.value.trim().toLowerCase(),chips=[].filter.call(qs.querySelectorAll("button"),function(c){return !c.hasAttribute("data-go")&&text(c)});
    var same=chips.some(function(c){return text(c).toLowerCase()===raw}),v=same?"":raw,n=0;dd.textContent="";
    chips.forEach(function(c){var t=text(c),k=t.toLowerCase().indexOf(v);if(k<0||(same&&t.toLowerCase()===raw))return;
     var li=el("li"),b=el("button"),s=el("span");b.type="button";b.setAttribute("role","option");b.innerHTML=GLASS;
     if(v){s.appendChild(D.createTextNode(t.slice(0,k)));var m=el("b");m.textContent=t.slice(k,k+v.length);s.appendChild(m);s.appendChild(D.createTextNode(t.slice(k+v.length)))}else s.textContent=t;
     b.appendChild(s);b.addEventListener("click",function(){hide();fld.blur();c.click()});li.appendChild(b);dd.appendChild(li);n++});
    R.classList.toggle("apx-ddon",n>0)};
   dd.addEventListener("pointerdown",function(e){e.preventDefault()});
   fld.addEventListener("focus",fill);fld.addEventListener("input",fill);fld.addEventListener("click",fill);
   fld.addEventListener("blur",function(){setTimeout(hide,120)});
   fld.addEventListener("keydown",function(e){if(e.code==="Escape"){hide();e.stopPropagation()}});
   form.addEventListener("submit",hide,true);
  }
 }

 /* ---- links into the House and the Booth land in the right place ---- */
 function land(h,changed){h=h||"";
  if(changed&&cur)shut();
  if(/^(splice|world)-[a-z0-9]+$/.test(h))open("apx-w-splice");
  else if(/^critique-[\w-]+$/.test(h))open("apx-w-ask");
  else if(/^(mixtapes|mix-[\w-]+)$/.test(h))pick(0);
  else if(/^(call|call-[\w-]+)$/.test(h))pick(1);
  if(typeof fresh==="function")fresh()}
 addEventListener("hbview",function(e){var d=e.detail||{};land(d.hash,d.changed)});
 land(decodeURIComponent(location.hash.replace(/^#/,"")),false);
})();
