/* V3 desktop layer (641px and wider): the phone system's type and voice on the desktop pages, layouts untouched.
   Reads what is on screen and restyles in place, so the desktop markup and its scripts stay exactly as they are. */
(function(){
  var MQ=matchMedia("(min-width:641px)");if(!MQ.matches)return;
  var D=document,R=D.documentElement;R.classList.add("ad");
  
  /* the loading reels stay up until the restyle has run and the fonts are in, so nothing changes after the page appears (capped at 2.5 s) */
  if(window.ScenapseLoader&&ScenapseLoader.hold){ScenapseLoader.hold();var rel=false,release=function(){if(rel)return;rel=true;ScenapseLoader.done()};
    var ready=function(){var f=D.fonts&&D.fonts.ready?D.fonts.ready:Promise.resolve();f.then(function(){setTimeout(function(){requestAnimationFrame(function(){requestAnimationFrame(release)})},140)},release)};
    /* wait for the page's own pictures only briefly: the skeleton never stays up for a slow poster */
    var kicked=false,kick=function(){if(kicked)return;kicked=true;ready()};
    if(D.readyState==="complete")kick();else{addEventListener("load",kick);var late=function(){setTimeout(kick,900)};if(D.readyState==="loading")D.addEventListener("DOMContentLoaded",late);else late()}setTimeout(release,2500)}

  var SANS="'Instrument Sans',system-ui,sans-serif",DISP="'Bricolage Grotesque',system-ui,sans-serif",MONO="'Courier Prime',ui-monospace,monospace";
  var QSEL="q,blockquote,.cq q,.b-evq,.h-wv-q,.rv-view i,.rvx .cq q";
  /* elements drawn into the 3D cassette, the share pictures and the wordmark keep their own type */
  var SKIP=".sc-mark,.rwm,.s3d-root,.b-lab,.klab .kt,.kcta,.sc-load,.sc-loadpage";
  function set(e,p,v){e.style.setProperty(p,v,"important")}
  function own(e){for(var n=e.firstChild;n;n=n.nextSibling)if(n.nodeType===3&&n.data.trim())return true;return false}
  function one(e){
    if(e.__ad||e instanceof SVGElement||e.tagName==="SCRIPT"||e.tagName==="STYLE")return;
    if(e.closest&&e.closest(SKIP))return;
    var c=getComputedStyle(e),f=c.fontFamily.split(",")[0].replace(/["']/g,"").trim(),fs=parseFloat(c.fontSize),ls=parseFloat(c.letterSpacing)||0;
    var tracked=c.textTransform==="uppercase"||(ls/fs>.05);
    if(f==="Space Mono"||(tracked&&own(e))){
      e.__ad=1;
      if(tracked){set(e,"font-family",SANS);set(e,"text-transform","none");set(e,"letter-spacing","0");set(e,"font-weight","500");if(fs<13)set(e,"font-size","13px");else set(e,"font-size",Math.round(fs)+"px");set(e,"font-style","normal")}
      else{set(e,"font-family",MONO);set(e,"letter-spacing","0");if(fs<12)set(e,"font-size","12px")}
      return}
    if(e.matches(QSEL)){if(/Serif/.test(f)||c.fontStyle==="italic"){e.__ad=1;set(e,"font-family",SANS);set(e,"font-style","normal");set(e,"font-weight","600");set(e,"letter-spacing","0")}return}
    if(/Serif/.test(f)||(c.fontStyle==="italic"&&own(e))){e.__ad=1;set(e,"font-family",/Serif/.test(f)?DISP:c.fontFamily);set(e,"font-style","normal");if(/Serif/.test(f)){if(parseFloat(c.fontWeight)<600)set(e,"font-weight","600");set(e,"letter-spacing","-.01em")}}
  }
  function sweep(root){var a=(root||D.body).getElementsByTagName("*");for(var i=0;i<a.length;i++)one(a[i]);
    var y=D.querySelectorAll("#rack .yr");for(var j=0;j<y.length;j++)y[j].classList.toggle("ad-hide",/^\s*Sample\s*$/.test(y[j].textContent))}

  /* ---- evidence first (sample answers only; anything else keeps its own words, never an invented number) ---- */
  var EV={
    "Through songs and quiet talk.":["6","still stretches across your 4 Watches","Mostly through songs and quiet talk. The longest ran 10 minutes."],
    "Near the end, mostly.":["3 of 4","Watches: your pulse rose in the last 10 minutes",""],
    "Four things, one in each Watch.":["4","things you said out loud, one in each Watch",""],
    "One biggest movement in each Watch.":["4","biggest movements, one in each Watch",""],
    "Dev, most of all.":["4","syncs: 3 in Whiplash, 1 in The Conjuring","Dev, most of all."],
    "Twice.":["2","asyncs: The Conjuring at 0:04, Sing Street at 0:11",""],
    "Dev, Tara and Rohan.":["3","people went still in the same stretch as you","Dev, Tara and Rohan."],
    "Nearly everyone rises at Caravan.":["1:35","in Whiplash, where nearly everyone rises","The same shape as the end of La La Land."],
    "Before the epilogue.":["6","minutes ahead of the World, at 1:50 in La La Land","You moved before the epilogue."]};
  window.__adEV=EV;
  /* the desk's question cards lead with the number their answer will show; a question without one keeps its source icon */
  function cards(){var ul=D.getElementById("b-qs");if(!ul||!window.__hbPreview)return;
    ul.querySelectorAll("button[data-k][data-q]").forEach(function(b){if(b.__ad)return;b.__ad=1;var n=b.querySelector(".b-qn");if(!n)return;
      var r=window.__hbPreview(b.dataset.k,b.dataset.q),e=r&&(r.ev&&r.ev.stat?[r.ev.stat]:EV[(r.head||"").trim()]);
      if(e&&e[0]){n.textContent=e[0];b.classList.add("b-qhasn")}})}
  function cardsOn(){var ul=D.getElementById("b-qs");if(!ul||ul.__adc)return;ul.__adc=1;cards();new MutationObserver(cards).observe(ul,{childList:true})}
  if(D.readyState==="loading")D.addEventListener("DOMContentLoaded",cardsOn);else cardsOn();
  function esc(t){return String(t==null?"":t).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}
  function ev(e){return '<span class="n">'+esc(e[0])+'</span><span class="u">'+esc(e[1])+'</span>'+(e[2]?'<span class="l">'+esc(e[2])+'</span>':"")}
  function rack(){var ins=D.querySelector("#racksec .insight");if(!ins||ins.querySelector(".ad-ev"))return;
    var s=D.createElement("span");s.className="ad-ev";var it=ins.querySelector(".ins-t"),dd=it?it.dataset:{};s.innerHTML=ev(dd.stat?[dd.stat,dd.unit||"",dd.line||""]:["10","minutes, your longest stillness","At Practice, in Whiplash."]);
    var t=ins.querySelector(".ins-t");ins.insertBefore(s,t?t.nextSibling:null);ins.classList.add("ad-evon");ins.setAttribute("aria-label",(s.textContent||"").replace(/\s+/g," ").trim())}
  function booth(){var ans=D.getElementById("b-ans"),hd=D.getElementById("b-hd");if(!ans||!hd||ans.__ad)return;ans.__ad=1;
    var s=D.createElement("div");s.className="ad-ev";var top=ans.querySelector(".b-sh-top");(top||ans).insertBefore(s,(top||ans).firstChild);
    function paint(){var d=ans.dataset,e=d.stat?[d.stat,d.unit||"",d.line||""]:EV[(hd.textContent||"").trim()];if(e){s.innerHTML=ev(e);ans.classList.add("ad-evon")}else{s.innerHTML="";ans.classList.remove("ad-evon")}}
    paint();ans.classList.add("ad-rdy");new MutationObserver(paint).observe(hd,{childList:true,characterData:true,subtree:true});new MutationObserver(paint).observe(ans,{attributes:true,attributeFilter:["data-stat","data-unit","data-line"]})}
  function crit(){var a=D.querySelectorAll(".crit");for(var i=0;i<a.length;i++){var p=a[i].querySelector("blockquote + p, .cq + p, p.ca");if(!p||p.__ad)continue;var C=[];try{C=JSON.parse(localStorage.getItem("scenapse-critiques")||"[]")||[]}catch(x){}var tx=(p.textContent||"").trim(),cc=C.filter(function(x){return x&&x.a===tx&&x.ev&&x.ev.stat})[0],e=cc?[cc.ev.stat,cc.ev.unit||"",cc.ev.line||""]:EV[tx];p.__ad=1;
      if(e)p.innerHTML='<b class="ad-n">'+esc(e[0])+'</b>'+esc(e[1])}}

  var busy=0;function later(){if(busy)return;busy=setTimeout(function(){busy=0;sweep();crit()},150)}
  /* the answer card shows only once its evidence line is in, so nothing in it moves after it appears */
  setTimeout(function(){var a=D.getElementById("b-ans");if(a)a.classList.add("ad-rdy")},3000);
  if(D.readyState!=="loading")booth();else D.addEventListener("DOMContentLoaded",booth);
  function go(){rack();booth();crit();sweep();new MutationObserver(later).observe(D.body,{childList:true,subtree:true,characterData:true})}
  if(D.readyState==="loading")D.addEventListener("DOMContentLoaded",function(){setTimeout(go,60)});else setTimeout(go,60);
  addEventListener("load",function(){setTimeout(function(){rack();booth();crit();sweep()},120)});
  /* moving from desktop to phone width in one session: the phone layer owns that, so reload once into it */
  if(MQ.addEventListener)MQ.addEventListener("change",function(m){if(!m.matches)location.reload()});
})();

/* V3 desktop: an opened cassette sits on its own film's poster. Sharp when the file is big enough for this screen;
   when it is not, the same poster is softened just enough that it never shows pixels. */
(function(){
  /* phones (his word, Dec 24): the same poster sits behind the top of the Cassette page and fades out before the words */
  var PH=!matchMedia("(min-width:641px)").matches;
  var D=document;
  /* the Rack's films (same files as cassette.html's FILMS, which is private to its script); Rock On!! has a large key art */
  var P={filmx:"img/p-conjuring.jpg",rockon:"img/poster.jpg",whiplash:"img/p-whiplash.jpg",lalaland:"img/p-lalaland.jpg",almost:"img/p-almost.jpg"};
  function film(){var m=location.hash.slice(1).toLowerCase().match(/^([a-z0-9]+)/),id=m?m[1]:"filmx",p=P[id];
    if(!p&&window.ScenapseWatches)try{var w=ScenapseWatches.get(id)||ScenapseWatches.cat(id);if(w&&w.p)p=w.p}catch(e){}
    return {id:id,p:p||"",pos:{rockon:"center 30%",whiplash:"center 22%",lalaland:"center 72%",almost:"center 30%",singstreet:"center 45%",llewyn:"80% 30%"}[id]||"center 22%"}}
  function paint(){
    if(!D.querySelector("main#cas")||D.documentElement.classList.contains("embed"))return;
    var f=film(),el=D.getElementById("ad-pbg");
    if(!f||!f.p){if(el)el.remove();D.documentElement.classList.remove("ad-pbg","ph-pbg");return}
    if(!el){el=D.createElement("div");el.id="ad-pbg";el.setAttribute("aria-hidden","true");el.innerHTML='<i class="f"></i><i class="s"></i>';var m=D.querySelector("main#cas");if(PH)m.insertBefore(el,m.firstChild);else D.body.insertBefore(el,D.body.firstChild)}
    if(el.dataset.p===f.p)return;el.dataset.p=f.p;
    var im=new Image();im.onload=function(){
      var need=innerWidth*(devicePixelRatio||1)*(PH?1.35:1),r=need/im.naturalWidth,b=Math.max(0,Math.min(PH?4.5:8,(r-1.5)*2.5));
      var fi=el.querySelector(".f");fi.style.backgroundImage='url("'+f.p+'")';fi.style.backgroundPosition=f.pos;
      fi.style.filter=b>0?"blur("+b.toFixed(1)+"px) saturate(1.08)":"none";fi.style.transform=b>0?"scale(1.06)":"none";
      D.documentElement.classList.add(PH?"ph-pbg":"ad-pbg");requestAnimationFrame(function(){el.classList.add("on")})};
    /* phones: a TMDB poster is asked for at 780 wide, so the backdrop is sharp; the stored size is the fallback */
    var big=PH?f.p.replace(/^(https:\/\/image\.tmdb\.org\/t\/p\/)w\d{2,3}\//,"$1w780/"):f.p;
    if(big!==f.p){var sm=f.p;f.p=big;im.onerror=function(){im.onerror=null;f.p=sm;im.src=sm}}
    im.src=f.p}
  function go(){paint();
    /* phones: the status bar strip is clear over the poster only while the page is at rest at its top */
    if(PH){var scr=function(){D.documentElement.classList.toggle("ph-scr",(window.scrollY||D.documentElement.scrollTop||0)>2)};addEventListener("scroll",scr,{passive:true});scr()}
    addEventListener("hashchange",paint);addEventListener("resize",function(){var el=D.getElementById("ad-pbg");if(el){el.dataset.p="";paint()}})}
  if(D.readyState==="loading")D.addEventListener("DOMContentLoaded",go);else go();
})();

/* V3 desktop: World's View cards take their colour from each film's poster, as on phones. */
(function(){
  /* phones (his word, Dec 24): the same poster sits behind the top of the Cassette page and fades out before the words */
  var PH=!matchMedia("(min-width:641px)").matches;
  var D=document;
  function go(){var P=window.ScenapsePalette;if(!P||!P.spine)return;
    D.querySelectorAll("#h-wvl .h-wv-it").forEach(function(li){if(li.style.getPropertyValue("--ap-wv"))return;li.style.setProperty("--ap-wv",P.spine(li.dataset.id))})}
  if(D.readyState==="loading")D.addEventListener("DOMContentLoaded",function(){setTimeout(go,60)});else setTimeout(go,60);
  addEventListener("load",function(){setTimeout(go,100)});
})();

/* V3 desktop (his comment): the projector throws its light onto the ask box. The beam's two edges run from the lens
   through the top and bottom of the ask field's rounded left end, so the field sits in the middle of the light.
   Same wedge, dust and card glow as before; only their angles are set from the real positions. */
(function(){
  if(!matchMedia("(min-width:641px)").matches) return;
  var D=document,raf=0;
  function dust(lamp,t,b){var box=D.getElementById("b-dusts");if(!box)return;var n=7,r=function(){n=(n*9301+49297)%233280;return n/233280},h="";
    var cnt=Math.max(5,Math.min(22,Math.round((lamp.querySelector(".b-beam")||box).offsetWidth/30)));for(var i=0;i<cnt;i++){var x=8+r()*84,top=50+(t-50)*x/100,bot=50+(b-50)*x/100,y=top+(.12+r()*.76)*(bot-top);
      h+='<i style="--x:'+x.toFixed(1)+'%;--y:'+y.toFixed(1)+'%;--s:'+(r()>.7?3:2)+'px;--t:'+(7+r()*8).toFixed(1)+'s;--dl:-'+(r()*12).toFixed(1)+'s;--o:'+(.3+r()*.5).toFixed(2)+'"></i>'}
    box.innerHTML=h}
  function aim(){raf=0;
    var lamp=D.querySelector("#booth .b-lamp"),lp=D.getElementById("b-lens-pt"),bm=D.querySelector("#booth .b-beam"),f=D.getElementById("b-form");
    if(!lamp||!lp||!bm||!f||!f.offsetWidth)return;
    if(/matrix\(-/.test(getComputedStyle(lamp).transform||"")){lamp.style.removeProperty("--bt");lamp.style.removeProperty("--bb");return}
    var a=lp.getBoundingClientRect(),B=f.getBoundingClientRect(),R=B.height/2,dx=B.left+R-a.left;
    if(dx<40||B.top>a.top+40||B.bottom<a.top-40){lamp.style.removeProperty("--bt");lamp.style.removeProperty("--bb");bm.style.width="";bm.style.right="";return}
    /* the throw ends where it lands: the beam is as long as lens to field */
    bm.style.right="auto";bm.style.width=Math.round(dx)+"px";
    var H=bm.offsetHeight;if(!H)return;
    var t=50+(B.top-a.top)/H*100,b=50+(B.bottom-a.top)/H*100;
    var ot=parseFloat(lamp.style.getPropertyValue("--bt")),ob=parseFloat(lamp.style.getPropertyValue("--bb"));
    if(Math.abs(ot-t)<.05&&Math.abs(ob-b)<.05)return;
    lamp.style.setProperty("--bt",t.toFixed(2)+"%");lamp.style.setProperty("--bb",b.toFixed(2)+"%");
    dust(lamp,t,b);var h=D.documentElement;h.classList.toggle("ad-aim")}
  function soon(){if(!raf)raf=requestAnimationFrame(aim)}
  function go(){soon();addEventListener("resize",soon);addEventListener("hashchange",function(){setTimeout(soon,60)});
    if(D.fonts&&D.fonts.ready)D.fonts.ready.then(soon);
    var f=D.getElementById("b-form");if(f&&window.ResizeObserver)new ResizeObserver(soon).observe(f)}
  if(D.readyState==="loading")D.addEventListener("DOMContentLoaded",go);else go();
  addEventListener("load",function(){setTimeout(soon,50)});
})();
