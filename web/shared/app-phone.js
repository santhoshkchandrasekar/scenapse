/* V3 phone layer: small markup moves the phone layout needs. Phones only. */
(function(){
  var PQ=matchMedia("(max-width:640px)");
  if(!PQ.matches) return;
  /* rotating or widening past 640 px: the desktop layer owns that width, so reload once into it */
  if(PQ.addEventListener)PQ.addEventListener("change",function(m){if(!m.matches)location.reload()});
  var D=document; D.documentElement.classList.add("ap");
  /* PASS 16: the loading reels stay up until the phone layout has settled and the fonts are in, so nothing moves after the page appears (capped at 2.5 s) */
  if(window.ScenapseLoader&&ScenapseLoader.hold){ScenapseLoader.hold();var rel=false,release=function(){if(rel)return;rel=true;ScenapseLoader.done()};
    var ready=function(){var f=D.fonts&&D.fonts.ready?D.fonts.ready:Promise.resolve();f.then(function(){setTimeout(function(){requestAnimationFrame(function(){requestAnimationFrame(release)})},140)},release)};
    /* wait for the page's own pictures only briefly: the skeleton never stays up for a slow poster */
    var kicked=false,kick=function(){if(kicked)return;kicked=true;ready()};
    if(D.readyState==="complete")kick();else{addEventListener("load",kick);var late=function(){setTimeout(kick,900)};if(D.readyState==="loading")D.addEventListener("DOMContentLoaded",late);else late()}setTimeout(release,2500)}
  function go(){
    /* Room: name the row of other cassettes, and let the Rack's line sit above its filters */
    var nxs=D.querySelector(".nxs");
    if(nxs&&!D.querySelector(".ap-sub")){var h=D.createElement("h3");h.className="ap-sub";h.textContent="More to WIRE up";nxs.parentNode.insertBefore(h,nxs);}
    var slot=D.getElementById("rslot"),ins=D.querySelector("#racksec .insight");
    if(slot&&ins&&slot.parentNode.classList.contains("rhead"))ins.parentNode.insertBefore(slot,ins.nextSibling);
    couch();rdy(0);tabs();
    if(ins&&!ins.querySelector(".ap-cap")){var ic=ins.querySelector(".ins-ic"),n=D.querySelectorAll("#rack .spine").length,c=D.createElement("span");c.className="ap-cap";
      c.textContent=n?'From your '+n+' cassettes':'From your Rack';if(ic)ic.parentNode.insertBefore(c,ic.nextSibling);}
    /* the Rack's line is the CritAIque call: press shows "Ask CritAIque?", press again opens the Booth on the whole Rack */
    if(ins&&!ins.querySelector(".ap-ask")){
      var q=D.createElement("span");q.className="ap-ask";q.setAttribute("aria-hidden","true");
      q.innerHTML='<span>Ask Crit<b>AI</b>que?</span><svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8h10M9 4l4 4-4 4"/></svg>';
      ins.appendChild(q);ins.setAttribute("role","button");ins.setAttribute("tabindex","0");
      ins.setAttribute("aria-label",(ins.querySelector(".ins-t")||ins).textContent.trim()+" Ask CritAIque about your Rack");
      var act=function(){if(ins.classList.contains("ap-on")){(window.__scNav||function(u){location.href=u})("house.html#critique");return}ins.classList.add("ap-on")};
      ["pointerdown","pointerup","mousedown","mouseup","touchstart","touchend","contextmenu","click"].forEach(function(ev){
        D.addEventListener(ev,function(e){var inside=e.target.closest&&e.target.closest("#racksec .insight");
          if(inside){e.stopPropagation();if(ev==="click"){e.preventDefault();act()}if(ev==="contextmenu")e.preventDefault()}
          else if(ev==="click")ins.classList.remove("ap-on")},true)});
      ins.addEventListener("keydown",function(e){var k=e.code;if(k==="Enter"||k==="Space"){e.preventDefault();act()}else if(k==="Escape")ins.classList.remove("ap-on")});
    }
  }
  /* header: Ready to WIRE is a full-width bar that opens, in place, into its three statuses */
  function rdy(tries){
    var bar=D.getElementById("appbar"),src=bar&&bar.querySelector(".sc-rdy"),pop=bar&&bar.querySelector(".sc-pop");
    if(!src||!pop){if(tries<30)setTimeout(function(){rdy(tries+1)},100);return}
    if(D.querySelector(".ap-wire")||D.getElementById("c3d")||(window.ScenapsePeek&&ScenapsePeek.on))return;
    var rows=[].slice.call(pop.querySelectorAll(".sc-row"));
    /* in key order (ext, phone, watch), even when shared/live-setup.js has already pinned this device's row first */
    if(rows.length&&rows.every(function(r){return r.getAttribute("data-k")}))rows=["ext","phone","watch"].map(function(k){return pop.querySelector('.sc-row[data-k="'+k+'"]')}).filter(Boolean);
    var w=D.createElement("div");w.className="ap-wire";
    var icons=rows.map(function(r){var s=r.querySelector("svg");return '<i class="ap-dev">'+(s?s.outerHTML:"")+'</i>'}).join("");
    var lis=function(){return rows.map(function(r){var s=r.querySelector("svg"),n=r.querySelector("b"),m=r.querySelector("small"),st=r.querySelector("em");
      return '<li><i class="ap-ic">'+(s?s.outerHTML:"")+'</i><span class="ap-nm"><b>'+(n?n.textContent:"")+'</b><small>'+(m?m.textContent:"")+'</small></span><em>'+(st?st.textContent:"")+'</em></li>'}).join("")},list=lis();
    w.innerHTML='<button type="button" class="ap-wh" aria-expanded="false" aria-controls="ap-wbody"><span class="ap-lt"></span><b class="ap-wt">Ready to WIRE</b><span class="ap-devs">'+icons+'</span><svg class="ap-cv" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6l4 4 4-4"/></svg></button><div class="ap-wb" id="ap-wbody"><div><ul class="ap-wl">'+list+'</ul></div></div>';
    var sc=D.createElement("div");sc.className="ap-wscrim";
    var head=w.querySelector(".ap-wh"),title=w.querySelector(".ap-wt");
    /* a signed-in viewer: the title and the three rows are the viewer's own (shared/live-setup.js writes them into the bar's panel) */
    var LV=window.ScenapseLive,own=!!(LV&&LV.signed),ul=w.querySelector(".ap-wl"),devs=w.querySelectorAll(".ap-dev"),LI=ul?[].slice.call(ul.children):[],H1,H2;
    /* signed in: Ready to WIRE is where a missing gadget is said (Santhosh, Dec 8): the light turns into an amber
       warning, the gadget's icon is ringed, its row says Not connected and carries the fix. Rows change in place */
    var SRV=(LV&&LV.server&&LV.server())||"https://scenapse.fly.dev",AD=SRV.replace(/^https?:\/\//,"")+"/get";
    function okOf(r){var st=r.querySelector("em");return r.hasAttribute("data-ok")?r.getAttribute("data-ok")==="1":!!st&&/^(Connected|Paired)$/.test(st.textContent.trim())}
    function txt(e,t){if(e&&e.textContent!==t)e.textContent=t}
    function fix(li,k,need){var f=li.querySelector(".ap-wfix");
      if(!need||(k!=="ext"&&k!=="phone")){if(f)f.parentNode.removeChild(f);return}
      if(f)return;f=D.createElement("div");f.className="ap-wfix";
      if(k==="ext"){f.innerHTML='<button type="button" class="ap-wsend">Send it to my laptop</button><p class="ap-wsay" role="status" aria-live="polite">Or open <b></b> on your laptop.</p>';
        f.querySelector("b").textContent=AD;var sb=f.querySelector(".ap-wsend"),sy=f.querySelector(".ap-wsay");
        sb.addEventListener("click",function(e){e.stopPropagation();var O=window.ScenapseOwn;if(O&&O.sendLaptop)O.sendLaptop(sb,function(t){sy.textContent=t});else sy.textContent="On your laptop, open "+AD+"."})}
      else{var a=D.createElement("a");a.className="ap-wsend";a.textContent="Get the phone app";a.href=SRV+"/get";f.appendChild(a)}
      li.appendChild(f)}
    function sync(){var b2=src.querySelector("b"),live=src.classList.contains("wwlive");title.textContent=(live||own)&&b2?b2.textContent:"Ready to WIRE";w.classList.toggle("live",live);
      if(!own)return;var all=true;
      var waiting=false;
      rows.forEach(function(r,i){var un=r.getAttribute("data-ok")==="?",ok=!un&&okOf(r),k=r.getAttribute("data-k")||["ext","phone","watch"][i],need=!un&&k!=="watch"&&!ok,li=LI[i];if(need)all=false;if(un)waiting=true;
        /* lit = connected to this account (filled disc); a green dot = it checked in within the last 90 s; ringed amber = missing */
        if(devs[i]){devs[i].classList.toggle("ap-on",ok);devs[i].classList.toggle("ap-live",ok&&r.getAttribute("data-live")==="1");devs[i].classList.toggle("ap-off",!ok&&!need&&!un);devs[i].classList.toggle("ap-need",need)}
        if(!li)return;var n=r.querySelector("b"),m=r.querySelector("small"),st=r.querySelector("em");
        txt(li.querySelector(".ap-nm b"),n?n.textContent:"");txt(li.querySelector(".ap-nm small"),m?m.textContent:"");txt(li.querySelector("em"),st?st.textContent:"");
        li.classList.toggle("ap-need",need);li.classList.toggle("ap-opt",!ok&&!need);/* the gadget this page runs on (shared/live-setup.js marks its row is-here): no fix is offered for the device in hand */var hr=r.classList.contains("is-here");li.classList.toggle("ap-here",hr);fix(li,k,need&&!hr)});
      pin();w.classList.toggle("ap-unset",!all&&!live);w.classList.toggle("ap-wait",waiting&&!live)}
    /* this device first, under its own heading, and the others under "Your other gadgets", as in the panel (Dec 19 2026) */
    function pin(){if(!ul)return;var hi=-1,j,seq,hs=pop.querySelector(".sc-wsec1");
      for(j=0;j<rows.length;j++)if(rows[j].classList.contains("is-here"))hi=j;
      if(hi>=0&&LI[hi]){if(!H1){H1=D.createElement("li");H1.className="ap-wsec"}
        if(!H2){H2=D.createElement("li");H2.className="ap-wsec ap-wsec2";H2.textContent="Your other gadgets"}
        txt(H1,hs?hs.textContent:rows[hi].getAttribute("data-k")==="phone"?"This phone":"This browser");
        seq=[H1,LI[hi],H2];for(j=0;j<LI.length;j++)if(j!==hi)seq.push(LI[j])}
      else{if(H1&&H1.parentNode)H1.parentNode.removeChild(H1);if(H2&&H2.parentNode)H2.parentNode.removeChild(H2);seq=LI}
      for(j=0;j<seq.length;j++)if(ul.children[j]!==seq[j])ul.insertBefore(seq[j],ul.children[j]||null)}
    sync();new MutationObserver(sync).observe(src,{attributes:true,childList:true,subtree:true,characterData:true});
    /* A row whose name no longer fits one line beside its state (a narrow phone, or a phone set to larger text) puts the
       state under the name, so no name breaks word by word in a sliver of a column. Measured each time the panel opens. */
    function roomy(){var ul=w.querySelector(".ap-wl");if(!ul)return;[].forEach.call(ul.children,function(li){var b=li.querySelector(".ap-nm b");if(!b)return;li.classList.remove("ap-stk");
      var lh=parseFloat(getComputedStyle(b).lineHeight)||20;if(b.getBoundingClientRect().height>lh*1.5)li.classList.add("ap-stk")})}
    function set(on){w.classList.toggle("on",on);D.documentElement.classList.toggle("ap-wire-on",on);head.setAttribute("aria-expanded",on?"true":"false");if(on){roomy();requestAnimationFrame(roomy)}}
    head.addEventListener("click",function(){set(!w.classList.contains("on"))});
    sc.addEventListener("click",function(){set(false)});
    D.addEventListener("keydown",function(e){if(e.code==="Escape")set(false)});
    bar.appendChild(sc);bar.appendChild(w);
    /* the three dots leave the tab line (APP-35): with this bar up, the key is the viewer's own avatar at its end,
       and the same sheet drops from it. The letter follows the one live-own writes into the sheet */
    /* a status too long for the bar beside the avatar is never cut: the three small gadget icons step aside for it */
    var fit=function(){if(w.classList.contains("on"))return;w.classList.remove("ap-tight");if(title.clientWidth&&title.scrollWidth>title.clientWidth+1)w.classList.add("ap-tight")};
    new MutationObserver(fit).observe(title,{childList:true,characterData:true,subtree:true});
    if(window.ResizeObserver)new ResizeObserver(fit).observe(w);if(D.fonts&&D.fonts.ready)D.fonts.ready.then(fit);fit();
    var more=bar.querySelector(".sc-more"),me=bar.querySelector(".sc-me");
    if(more&&me&&!more.querySelector(".sc-mav")){var av=D.createElement("i");av.className="sc-mav";av.setAttribute("aria-hidden","true");more.appendChild(av);
      var letter=function(){var t=(me.textContent||"").trim().slice(0,2);if(av.textContent!==t)av.textContent=t};letter();
      new MutationObserver(letter).observe(me,{childList:true,characterData:true,subtree:true});
      more.setAttribute("aria-label","You and the house lights");D.documentElement.classList.add("ap-av")}
  }
  /* Splice tabs: scroll the open one flush to a panel edge and tell the panel which corner it owns */
  function tabs(){
    var rack=D.getElementById("h-rack"),deck=D.getElementById("h-deck");if(!rack||!deck)return;
    var SIV=Element.prototype.scrollIntoView;Element.prototype.scrollIntoView=function(o){if(this.closest&&this.closest('#h-rack')){clearTimeout(rack._apT);rack._apT=setTimeout(function(){place(true)},30);return}return SIV.apply(this,arguments)};
    function mute(){}
    function place(smooth){
      mute();
      var t=rack.querySelector('.h-spine[aria-pressed="true"]');if(!t)return;
      var li=t.parentNode,pl=parseFloat(getComputedStyle(rack).paddingLeft)||0,max=rack.scrollWidth-rack.clientWidth;
      var off=rack.scrollLeft+li.getBoundingClientRect().left-rack.getBoundingClientRect().left;
      var want=Math.max(0,Math.min(max,off-pl));
      var left=off-want,right=left+li.offsetWidth,edge=rack.clientWidth-(parseFloat(getComputedStyle(rack).paddingRight)||0);
      deck.classList.toggle("ap-jl",Math.abs(left-pl)<2);
      deck.classList.toggle("ap-jr",!(Math.abs(left-pl)<2)&&Math.abs(right-edge)<2);
      if(smooth!=="edge")rack.scrollTo({left:want,behavior:smooth?"smooth":"auto"});
    }
    mute();place(false);
    new MutationObserver(function(){place("edge");clearTimeout(rack._apT);rack._apT=setTimeout(function(){place(true)},90)}).observe(rack,{attributes:true,childList:true,subtree:true,attributeFilter:["aria-pressed"]});
    addEventListener("resize",function(){place(false)});
  }
  /* audience silhouette: one head per person on the Splice */
  var HEADS=[[0,13,0],[2,12,1],[-1,14,0],[1,12.5,2],[-2,13,0],[1,13,1]];
  function couch(){
    var scr=D.getElementById("h-screen"),wrap=D.querySelector(".h-stage .sc-wrap");if(!scr||!wrap)return;
    function draw(){
      var n=Math.max(1,Math.min(6,D.querySelectorAll("#h-cast b").length||3));
      var old=wrap.querySelector(".ap-couch");if(old)old.remove();
      var W=390,H=92,s='<svg class="ap-couch" viewBox="0 0 '+W+' '+H+'" aria-hidden="true">';
      var x0=62,x1=328,step=n>1?(x1-x0)/(n-1):0;
      for(var i=0;i<n;i++){var h=HEADS[i%6],cx=(n>1?x0+step*i:195)+h[0]*2,r=h[1]+2,cy=24-h[0]*1.5;
        s+='<circle cx="'+cx+'" cy="'+cy+'" r="'+r+'"/>';
        if(h[2]==1)s+='<circle cx="'+(cx+2)+'" cy="'+(cy-r-3)+'" r="6"/>';
        if(h[2]==2)s+='<path d="M'+(cx-r)+' '+(cy-2)+'q-6 12 -4 30h10z"/>';
        s+='<rect x="'+(cx-5)+'" y="'+(cy+r-4)+'" width="10" height="10"/>';
        s+='<path d="M'+(cx-31)+' '+H+'V'+(cy+r+16)+'q0-12 14-13h34q14 1 14 13V'+H+'z"/>';}
      s+='<path d="M0 '+H+'V64q0-8 8-8h6q7 0 8 7q2-5 9-5h328q7 0 9 5q1-7 8-7h6q8 0 8 8V'+H+'z"/></svg>';
      wrap.insertAdjacentHTML("beforeend",s);
    }
    draw();var c=D.getElementById("h-cast");
    new MutationObserver(draw).observe(scr,{childList:true,subtree:true,characterData:true});
  }
  if(D.readyState==="loading")D.addEventListener("DOMContentLoaded",go);else go();
})();

/* PASS 5: the approved phone screens (mockups, Dec 6). Phones only. */
(function(){
  if(!matchMedia("(max-width:640px)").matches) return;
  var D=document;
  function el(t,c,h){var e=D.createElement(t);if(c)e.className=c;if(h!=null)e.innerHTML=h;return e}
  /* Room: one What's next shelf, Rack title with its count, the CritAIque card, Your Room as a gadgets row */
  function room(){
    var nx=D.querySelector(".nx"),big=D.getElementById("wireup");
    if(nx&&big&&!D.querySelector(".ap-shelf")){
      var shelf=el("div","ap-shelf");big.parentNode.insertBefore(shelf,big);shelf.appendChild(big);
      /* the shelf's small label (APP-37): the same words as the laptop's, read from the page */
      var nl=D.querySelector(".nxs .nxl");if(nl&&nl.textContent.trim()){var lab=el("h3","nxl ap-nxl");lab.textContent=nl.textContent.trim();shelf.parentNode.insertBefore(lab,shelf)}
      [].slice.call(D.querySelectorAll(".nxs .kas")).forEach(function(k){k.classList.remove("ksm");k.classList.add("kbig","ap-k2");shelf.appendChild(k)});
      var n=shelf.children.length,dots=el("div","ap-dots");for(var i=0;i<n;i++)dots.appendChild(el("i",i?"":"on"));
      shelf.parentNode.insertBefore(dots,shelf.nextSibling);
      shelf.addEventListener("scroll",function(){var w=shelf.children[0].getBoundingClientRect().width+8,k=Math.round(shelf.scrollLeft/w);
        [].forEach.call(dots.children,function(d,j){d.classList.toggle("on",j===k)})},{passive:true});
      var sub=D.querySelector(".ap-sub");if(sub)sub.remove();
    }
    var rh=D.getElementById("rackh"),n2=D.querySelectorAll("#rack .spine").length,LV=window.ScenapseLive,smp=!!(LV&&LV.signed&&D.querySelector('#rack .spine[data-id="filmx"]')),n3=LV&&LV.signed?n2-(smp?1:0):(n2||7),nc=n3===1?"1 cassette":n3?n3+" cassettes":"No cassettes yet";
    if(rh&&!rh.querySelector(".ap-cnt")){var c=el("small","ap-cnt",nc);var tag=rh.querySelector(".sc-tag");rh.insertBefore(c,tag||null)}
    kinds();
    var ins=D.querySelector("#racksec .insight");
    if(ins){var cap=ins.querySelector(".ap-cap");if(cap&&!cap.querySelector(".ai"))cap.innerHTML='Crit<b class="ai">AI</b>que, from your '+(n3===1?"cassette":n3+" cassettes");
      if(!ins.querySelector(".ap-key"))ins.appendChild(el("span","ap-key",'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'));}
    var you=D.getElementById("you");
    if(you&&!you.querySelector(".ap-see")){
      var h=you.querySelector("h2"),see=el("button","ap-see","See all");see.type="button";
      var hd=el("div","ap-yhd");you.insertBefore(hd,h);hd.appendChild(h);hd.appendChild(see);
      var ps=you.querySelector(".pstrip"),sh=el("div","ap-yt",'<i class="ap-hdl"></i><b>Your things</b><small>Signed in</small>');if(ps)ps.insertBefore(sh,ps.firstChild);
      var sc=el("div","ap-yscrim");you.appendChild(sc);
      var open=function(v){D.documentElement.classList.toggle("ap-you",v);if(v)you.querySelector(".pstrip").scrollTop=0};
      see.addEventListener("click",function(){open(true)});sc.addEventListener("click",function(){open(false)});
      sh.addEventListener("click",function(){open(false)});
      D.addEventListener("keydown",function(e){if(e.code==="Escape")open(false)});
      if(/#you\b/.test(location.hash))setTimeout(function(){open(true)},300);
      window.__apYou=open;
    }
  }
  /* Rack: the count is the filter. "2 Single · 1 Splice" on the Rack line drives the All / Single / Splice buttons (their row is hidden);
     a tap shows one kind, a second tap shows all. Shown only when the Rack holds both kinds; one kind is a plain count; the sample alone, nothing. */
  function kinds(){
    var rh=D.getElementById("rackh"),rack=D.getElementById("rack"),seg=D.querySelector("#rslot .sc-seg");
    if(!rh||!rack||!seg||rh.querySelector(".ap-kinds"))return;
    D.documentElement.classList.add("ap-kf");
    var box=el("span","ap-kinds");box.setAttribute("role","group");box.setAttribute("aria-label","Show cassettes");rh.appendChild(box);
    var K=[["single","Single"],["splice","Splice"]];
    var btn=function(f){return seg.querySelector('button[data-f="'+f+'"]')};
    var on=function(){var b=seg.querySelector('button[aria-pressed="true"]');return b?b.getAttribute("data-f"):"all"};
    var draw=function(){
      var rows=[].slice.call(rack.querySelectorAll(".spine")),n={},LV=window.ScenapseLive,
        smp=!!(LV&&LV.signed&&rows.length&&rows.every(function(r){return r.getAttribute("data-id")==="filmx"}));
      K.forEach(function(k){n[k[0]]=rows.filter(function(r){return r.getAttribute("data-kind")===k[0]}).length});
      var both=n.single>0&&n.splice>0,f=on(),cnt=rh.querySelector(".ap-cnt");
      if(cnt)cnt.hidden=true;
      if(smp||!rows.length){box.innerHTML="";box.hidden=true;return}
      box.hidden=false;
      if(!both){var k=n.single?K[0]:K[1];box.innerHTML='<span class="ap-kn"><b>'+n[k[0]]+'</b>'+k[1]+'</span>';if(f!=="all"&&btn("all"))btn("all").click();return}
      box.classList.toggle("ap-kon",f!=="all");
      box.innerHTML=K.map(function(k){return '<button type="button" data-f="'+k[0]+'" aria-pressed="'+(f===k[0])+'" aria-label="'+n[k[0]]+" "+k[1]+(f===k[0]?", showing only these. Press again to show all":", show only these")+'"><b>'+n[k[0]]+'</b>'+k[1]+'</button>'}).join('<i aria-hidden="true">·</i>');
    };
    box.addEventListener("click",function(e){var b=e.target.closest("button[data-f]");if(!b)return;var f=b.getAttribute("data-f"),t=btn(on()===f?"all":f);if(t)t.click();draw();
      var nb=box.querySelector('button[data-f="'+f+'"]');if(nb)nb.focus()});
    draw();
    new MutationObserver(function(){clearTimeout(box._t);box._t=setTimeout(draw,30)}).observe(rack,{childList:true});
    new MutationObserver(draw).observe(seg,{attributes:true,subtree:true,attributeFilter:["aria-pressed"]});
  }
  /* three dots: Signed in opens Your things (on the Room as a sheet, elsewhere it goes there) */
  function who(t){
    var w=D.querySelector(".sc-who");if(!w){if(t<30)setTimeout(function(){who(t+1)},150);return}
    if(w.__ap)return;w.__ap=1;w.setAttribute("role","button");w.setAttribute("tabindex","0");w.style.cursor="pointer";
    w.addEventListener("click",function(){if(window.ScenapseProfile)return;var m=D.querySelector(".sc-more");if(window.__apYou){if(m&&D.documentElement.classList.contains("sc-more-on"))m.click();window.__apYou(true)}else location.href="room.html#you"});
  }
  function go(){room();who(0)}
  if(D.readyState==="loading")D.addEventListener("DOMContentLoaded",go);else go();
})();

/* PASS 5, House: Splice tabs carry the film and date only (the place lives in the panel) */
(function(){
  if(!matchMedia("(max-width:640px)").matches) return;
  var D=document;
  function trim(){[].forEach.call(D.querySelectorAll("#h-rack .h-spine small"),function(s){var t=s.textContent;if(t.indexOf(" · ")>0){s.title=t;s.textContent=t.split(" · ")[0]}})}
  function go(){var r=D.getElementById("h-rack");if(!r)return;trim();new MutationObserver(function(){trim()}).observe(r,{childList:true,subtree:true,characterData:true})}
  if(D.readyState==="loading")D.addEventListener("DOMContentLoaded",go);else go();
})();

/* PASS 5, Booth: Mixtape player and Before you watch open as sheets; Saved (CritAIsism) lives here */
(function(){
  if(!matchMedia("(max-width:640px)").matches) return;
  var D=document,R=D.documentElement;
  function el(t,c,h){var e=D.createElement(t);if(c)e.className=c;if(h!=null)e.innerHTML=h;return e}
  function sheet(panel,cls){
    if(!panel||panel.__ap)return;panel.__ap=1;panel.classList.add("ap-sheet");
    var sc=el("div","ap-scrim2");panel.parentNode.insertBefore(sc,panel);
    var set=function(v){R.classList.toggle(cls,v);if(v)panel.scrollTop=0};
    panel.addEventListener("click",function(e){if(R.classList.contains(cls)&&e.clientY-panel.getBoundingClientRect().top<32)set(false)});
    sc.addEventListener("click",function(){set(false)});
    D.addEventListener("keydown",function(e){if(e.code==="Escape")set(false)});
    return set;
  }
  var FIL={filmx:["The Conjuring","img/p-conjuring.jpg"],rockon:["Rock On!!","img/p-rockon.jpg"],whiplash:["Whiplash","img/p-whiplash.jpg"],lalaland:["La La Land","img/p-lalaland.jpg"],almost:["Almost Famous","img/p-almost.jpg"],singstreet:["Sing Street","img/p-sing.jpg"],llewyn:["Inside Llewyn Davis","img/p-llewyn.jpg"]};
  var esc=function(t){return String(t==null?"":t).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})};
  function saved(){
    var K=window.ScenapseKit,mix=D.getElementById("b-mixtapes");if(!K||!mix||!K.critiques)return;
    try{if(localStorage.getItem("scenapse-critiques")===null)localStorage.setItem("scenapse-critiques",JSON.stringify([
      {id:"sample-1",q:"When do I go still?",a:"Through songs and quiet talk.",sub:"",film:"",films:["filmx","whiplash","lalaland","singstreet"],src:"rack",ts:Date.now()-86400000,sample:true},
      {id:"sample-2",q:"Who do I sync with most?",a:"Dev, most of all.",sub:"",film:"whiplash",films:["whiplash","singstreet"],src:"splices",ts:Date.now()-172800000,sample:true}]))}catch(x){}
    var sec=D.getElementById("ap-saved");
    if(!sec){sec=el("section","sc-sec ap-saved",'<div class="sc-wrap"><h2 class="sc-h">Saved <small>Crit<b class="ai">AI</b>sism</small></h2><div class="ap-crow"></div></div>');sec.id="ap-saved";mix.parentNode.insertBefore(sec,mix);
      sec.addEventListener("click",function(ev){var b=ev.target.closest("button.ap-rm");if(!b)return;K.removeCritique(b.getAttribute("data-id"));draw()});}
    function draw(){
      var list=[];try{list=K.critiques()||[]}catch(x){}
      var host=sec.querySelector(".ap-crow");
      if(!list.length){host.innerHTML='<p class="ap-empty">Save an answer with the bookmark and it stays here.</p>';return}
      host.innerHTML=list.map(function(c){
        var ic=/splice/i.test(c.src||"")?"splice":/world/i.test(c.src||"")?"world":"rack";
        var films=(c.films||[]).filter(function(i){return FIL[i]}).slice(0,4).map(function(i){var f=FIL[i];return f[1]?'<img src="'+f[1]+'" alt="'+esc(f[0])+'">':'<b title="'+esc(f[0])+'">'+esc(f[0][0])+'</b>'}).join("");
        return '<article class="ap-crit"><div class="ap-ct"><span class="ap-src">'+(K.icon?K.icon(ic):"")+'</span>'+(c.sample?'<span class="ap-tag">Sample</span>':"")+'</div>'+
          '<blockquote>&ldquo;'+esc(c.q)+'&rdquo;</blockquote><p>'+esc(c.a)+'</p>'+
          '<div class="ap-cf"><span class="ap-cms">'+films+'</span><button type="button" class="ap-rm" data-id="'+esc(c.id)+'">Remove</button></div></article>'}).join("");
    }
    draw();window.__apSaved=draw;
    var sv=D.getElementById("b-sv");if(sv)sv.addEventListener("click",function(){setTimeout(draw,80)});
    addEventListener("storage",draw);
  }
  function go(){
    if(!D.getElementById("b-stage"))return;
    var mixSet=sheet(D.getElementById("b-decks"),"ap-mix"),callSet=sheet(D.getElementById("b-callbox"),"ap-call");
    var shelf=D.getElementById("b-shelf");
    if(shelf&&mixSet)shelf.addEventListener("click",function(e){var b=e.target.closest(".b-cs");if(!b||b.id==="b-blank")return;setTimeout(function(){mixSet(true)},60)});
    var prog=D.getElementById("b-prog");
    if(prog&&callSet)prog.addEventListener("click",function(e){if(!e.target.closest("li"))return;setTimeout(function(){callSet(true)},60)});
    saved();
  }
  if(D.readyState==="loading")D.addEventListener("DOMContentLoaded",function(){setTimeout(go,50)});else setTimeout(go,50);
})();

/* PASS 6 (voice revised in PASS 9: no serif on phones; your own words in the app sans, AI lines in the display sans), and Your Room is now Your things. Phones only. */
(function(){
  if(!matchMedia("(max-width:640px)").matches) return;
  var D=document;
  var out=D.createElement("style");out.id="ap-serif-ov";
  var seen={};
  function rules(list,acc){for(var i=0;i<list.length;i++){var r=list[i];
      if(r.cssRules&&!r.selectorText){try{rules(r.cssRules,acc)}catch(e){}continue}
      if(!r.selectorText||!r.style)continue;
      var body=r.cssText.slice(r.cssText.indexOf("{"));
      if(!/font[^;]*(Instrument Serif|var\(--serif\)|--ap-serif)/.test(body))continue;
      r.selectorText.split(/,(?![^(]*\))/).forEach(function(sel){sel=sel.trim();if(!sel||sel.indexOf("::")>-1||/:(before|after)\b/.test(sel)||seen[sel])return;seen[sel]=1;acc.push(":is("+sel+"):where(html.ap *)")});}}
  function build(only){var acc=[];if(only){try{rules(only.cssRules,acc)}catch(e){}}else for(var i=0;i<D.styleSheets.length;i++){var sh=D.styleSheets[i];if(sh.ownerNode===out)continue;try{rules(sh.cssRules,acc)}catch(e){}}
    if(!acc.length)return;var css="";
    for(var j=0;j<acc.length;j+=40)css+=acc.slice(j,j+40).join(",")+"{font-family:'Bricolage Grotesque',system-ui,sans-serif!important;font-style:normal!important;font-weight:600!important;letter-spacing:-.01em!important}\n";
    out.textContent+=css;if(!out.parentNode)D.body.appendChild(out);}
  function you(){var y=D.getElementById("you");if(!y)return;var h=y.querySelector("h2");if(!h)return;
    for(var n=h.firstChild;n;n=n.nextSibling)if(n.nodeType===3&&/Your Room/.test(n.nodeValue))n.nodeValue=n.nodeValue.replace("Your Room","Your things");}
  /* rules written with var() inside the font shorthand cannot be read back, so also sweep what is on screen */
  var busy=0,QSEL="q,blockquote,.b-evq,.cq,.bub q,.in-log q,.h-detail q,.rvx .sc q,.ap-crit blockquote";
  function sweep(){busy=0;var a=D.body.getElementsByTagName("*");for(var i=0;i<a.length;i++)one(a[i])}
  /* after the first pass only what was added is looked at, a few milliseconds at a time and never while this page
     stands behind the other tab: a walk over every element on each change stalled the tab change (Dec 22 2026) */
  var todo=[],run=0;
  function work(){run=0;if(window.__scAsleep){run=setTimeout(work,600);return}var t=performance.now();
    while(todo.length&&performance.now()-t<5){var n=todo.pop();if(!n.isConnected)continue;one(n);var k=n.children;for(var i=k.length-1;i>=0;i--)todo.push(k[i])}
    if(todo.length)run=setTimeout(work,30)}
  function added(m){for(var i=0;i<m.length;i++)for(var k=0;k<m[i].addedNodes.length;k++){var n=m[i].addedNodes[k];if(n.nodeType===1)todo.push(n)}if(todo.length&&!run)run=setTimeout(work,400)}
  function one(e){if(e.__apRs||e instanceof SVGElement||(e.closest&&e.closest(".b-po"))||e.tagName==="SCRIPT"||e.tagName==="STYLE")return;var c=getComputedStyle(e);
      var f=c.fontFamily;
      if(e.matches(QSEL)){if(/Serif|Bricolage/.test(f.split(",")[0])||c.fontStyle==="italic"){e.__apRs=1;e.style.setProperty("font-family","'Instrument Sans',system-ui,sans-serif","important");e.style.setProperty("font-style","normal","important");e.style.setProperty("font-weight","600","important");e.style.setProperty("letter-spacing","0","important")}}
      else if(/^"?(Instrument Serif|Source Serif 4)/.test(f)||(c.fontStyle==="italic"&&/^"?Bricolage/.test(f))){e.__apRs=1;e.style.setProperty("font-family","'Bricolage Grotesque',system-ui,sans-serif","important");e.style.setProperty("font-style","normal","important");if(parseFloat(c.fontWeight)<600)e.style.setProperty("font-weight","600","important");e.style.setProperty("letter-spacing","-.01em","important")}}
  function later(){if(!busy){busy=1;setTimeout(sweep,400)}}
  function go(){build();you();sweep();new MutationObserver(added).observe(D.body,{childList:true,subtree:true});}
  if(D.readyState==="loading")D.addEventListener("DOMContentLoaded",go);else go();
  addEventListener("load",function(){build();you();later()});
  new MutationObserver(function(m){for(var i=0;i<m.length;i++)for(var k=0;k<m[i].addedNodes.length;k++){var n=m[i].addedNodes[k];/* a style added later: only that sheet is read, not every sheet again */if(n.tagName==="STYLE"&&n!==out&&n.sheet)build(n.sheet)}}).observe(D.head,{childList:true});
})();

/* PASS 7: his six V3 comments. Phones only. */
(function(){
  if(!matchMedia("(max-width:640px)").matches) return;
  var D=document;
  function go(){
    /* What's next: the first cassette carries its genre like the others */
    var kk=D.querySelector("#wireup .kk");if(kk&&/blank cassette/i.test(kk.textContent))kk.textContent="Horror";
    /* Booth mixtapes: title and meta under each cassette, like every other shelf */
    var sh=D.getElementById("b-shelf");
    function caps(){if(!sh)return;sh.querySelectorAll(".b-cs").forEach(function(b){if(b.querySelector(".ap-mct"))return;var t=b.querySelector(".b-lab-t"),m=b.querySelector(".b-cs-m");if(!t||!m)return;var c=D.createElement("span");c.className="ap-mct";c.textContent=t.textContent;b.insertBefore(c,m)})}
    caps();if(sh)new MutationObserver(caps).observe(sh,{childList:true,subtree:true});
    /* Booth answer: the saved link points to Saved on this page */
    var sv=D.getElementById("b-sv");
    if(sv&&!sv.__ap){sv.__ap=1;sv.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest(".b-room");if(!a)return;var t=D.getElementById("ap-saved");if(!t)return;e.preventDefault();e.stopPropagation();t.scrollIntoView({behavior:"smooth",block:"start"})},true)}
  }
  if(D.readyState==="loading")D.addEventListener("DOMContentLoaded",go);else go();
  addEventListener("load",go);
})();

/* PASS 9: evidence first. The AI leads with a number and its proof, then one plain line. Phones only.
   Sample answers only: unknown answers fall back to their own words, never to an invented number. */
(function(){
  if(!matchMedia("(max-width:640px)").matches) return;
  var D=document;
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
  window.__apEV=EV;
  function esc(t){return String(t==null?"":t).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}
  /* a line only breaks between phrases (after a comma, colon or full stop), never mid-phrase */
  function ph(t){return String(t==null?"":t).replace(/([,:.])\s+/g,"$1\u0000").split("\u0000").map(function(x){return '<span class="ap-ph">'+esc(x)+'</span>'}).join(' ')}
  function block(e){return '<span class="ap-n">'+esc(e[0])+'</span><span class="ap-u">'+ph(e[1])+'</span><span class="ap-l">'+ph(e[2])+'</span>'}

  /* Rack: the Rack's longest stillness, with the four Watches it comes from */
  function rack(){
    var ins=D.querySelector("#racksec .insight");if(!ins||ins.querySelector(".ap-ev"))return;
    var ev=D.createElement("span");ev.className="ap-ev";var it=ins.querySelector(".ins-t"),dd=it?it.dataset:{};ev.innerHTML=block(dd.stat?[dd.stat,dd.unit||"",dd.line||""]:["10","minutes, your longest stillness","At Practice, in Whiplash."]);
    var pr=D.createElement("span");pr.className="ap-pr";pr.setAttribute("aria-hidden","true");
    pr.innerHTML='<img src="img/p-conjuring.jpg" alt=""><img src="img/p-whiplash.jpg" alt=""><img src="img/p-lalaland.jpg" alt=""><img src="img/p-sing.jpg" alt="">';
    var t=ins.querySelector(".ins-t");ins.insertBefore(ev,t?t.nextSibling:null);ins.insertBefore(pr,ev.nextSibling);
    ins.classList.add("ap-evon");
    if(window.__apSize)window.__apSize();   /* posters take their height in the same frame, under the skeleton */
    var cap=ins.querySelector(".ap-cap");if(cap)cap.innerHTML='Crit<b class="ai">AI</b>que, from 4 of your Watches';
  }
  /* Booth: redraw the evidence each time an answer lands */
  function booth(){
    var ans=D.getElementById("b-ans"),hd=D.getElementById("b-hd");if(!ans||!hd||ans.__apEv)return;ans.__apEv=1;
    var ev=D.createElement("div");ev.className="ap-ev";ev.setAttribute("aria-hidden","true");ans.insertBefore(ev,ans.firstChild);
    function paint(){var d=ans.dataset,e=d.stat?[d.stat,d.unit||"",d.line||""]:EV[(hd.textContent||"").trim()];
      if(e){ev.innerHTML=block(e);ans.classList.add("ap-evon")}else{ev.innerHTML="";ans.classList.remove("ap-evon")}}
    paint();ans.classList.add("ap-evok");new MutationObserver(paint).observe(hd,{childList:true,characterData:true,subtree:true});
  }
  setTimeout(function(){var a=D.getElementById("b-ans");if(a)a.classList.add("ap-evok")},3000);
  /* Saved: the same number in front of the saved answer */
  function saved(){
    var host=D.querySelector("#ap-saved .ap-crow");if(!host)return;
    function paint(){var C=[];try{C=JSON.parse(localStorage.getItem("scenapse-critiques")||"[]")}catch(x){}host.querySelectorAll(".ap-crit > p").forEach(function(p){if(p.__ap)return;var t=(p.textContent||"").trim(),c=C.filter(function(x){return x&&x.a===t&&x.ev&&x.ev.stat})[0],e=c?[c.ev.stat,c.ev.unit||"",c.ev.line||""]:EV[t];p.__ap=1;
      if(e)p.innerHTML='<b>'+esc(e[0])+'</b>'+ph(e[1])})}
    paint();new MutationObserver(paint).observe(host,{childList:true});
  }
  function go(){rack();booth();saved()}
  if(D.readyState==="loading")D.addEventListener("DOMContentLoaded",function(){setTimeout(go,80)});else setTimeout(go,80);
  addEventListener("load",function(){setTimeout(go,120)});
})();

/* PASS 10: World's View cards take their colour from each film's poster (the same blend as the Rack). Phones only. */
(function(){
  if(!matchMedia("(max-width:640px)").matches) return;
  var D=document;
  function go(){var P=window.ScenapsePalette;if(!P||!P.spine)return;
    D.querySelectorAll("#h-wvl .h-wv-it").forEach(function(li){if(li.style.getPropertyValue("--ap-wv"))return;li.style.setProperty("--ap-wv",P.spine(li.dataset.id))})}
  if(D.readyState==="loading")D.addEventListener("DOMContentLoaded",function(){setTimeout(go,60)});else setTimeout(go,60);
  addEventListener("load",function(){setTimeout(go,100)});
})();

/* PASS 14: Screenplay. Courier Prime replaces Space Mono on phones (so phones keep three fonts), and every
   dialogue pill is fitted to its ink: 12px of clear space on all four sides, measured to the letters. */
(function(){
  if(!matchMedia("(max-width:640px)").matches) return;
  var D=document;
  
  var cv=D.createElement("canvas").getContext("2d");
  function lines(p){var out=[],t=p.firstChild;if(!t||t.nodeType!==3)return out;var cs=getComputedStyle(p),f=cs.fontWeight+" "+cs.fontSize+" "+cs.fontFamily,cur=null;
    for(var i=0;i<t.length;i++){var r=D.createRange();r.setStart(t,i);r.setEnd(t,i+1);var b=r.getBoundingClientRect();if(!b.width&&!b.height)continue;
      if(!cur||Math.abs(b.top-cur.top)>4){cur={top:b.top,left:b.left,s:"",font:f};out.push(cur)}cur.s+=t.data[i]}return out}
  function fit(dl){if(!dl.offsetParent)return;var key=dl.textContent+"|"+dl.parentNode.clientWidth;if(dl.__apFit===key)return;
    var tx=dl.querySelector(".tx"),c=dl.querySelector(".c"),d=dl.querySelector(".d"),av=dl.querySelector(".ap-av");if(!tx||!c||!d||!av)return;
    tx.style.width="";dl.style.width="";dl.style.paddingRight="";dl.style.paddingBottom="";
    var L=lines(c).concat(lines(d));if(!L.length)return;var left=tx.getBoundingClientRect().left,ink=0,adv=0;
    for(var i=0;i<L.length;i++){cv.font=L[i].font;var s=L[i].s.replace(/\s+$/,""),m=cv.measureText(s);ink=Math.max(ink,L[i].left+m.actualBoundingBoxRight);adv=Math.max(adv,L[i].left+m.width)}
    var w=Math.ceil(adv-left+1);tx.style.width=w+"px";dl.style.width="fit-content";dl.style.paddingRight=(11.5-(w-(ink-left)))+"px";
    var last=L[L.length-1];cv.font=last.font;var dsc=Math.max(0,cv.measureText(last.s.trim()).actualBoundingBoxDescent);
    if(d.getBoundingClientRect().bottom+dsc>av.getBoundingClientRect().bottom)dl.style.paddingBottom=(11+dsc)+"px";
    dl.__apFit=dl.textContent+"|"+dl.parentNode.clientWidth}
  function fitAll(){var a=D.querySelectorAll(".ap-dl");for(var i=0;i<a.length;i++)fit(a[i])}
  /* literal Space Mono in page styles and scripts: swap what is on screen */
  function mono1(e){if(e.__apMono||e instanceof SVGElement||e.tagName==="SCRIPT"||e.tagName==="STYLE")return;
      var f=getComputedStyle(e).fontFamily;if(/^"?Space Mono/.test(f)){e.__apMono=1;e.style.setProperty("font-family","'Courier Prime',ui-monospace,monospace","important")}}
  function mono(){var a=D.body.getElementsByTagName("*");for(var i=0;i<a.length;i++)mono1(a[i])}
  /* after the first pass only what was added is looked at, in short turns, never while this page stands behind the other tab */
  var todo=[],run=0;
  function work(){run=0;if(window.__scAsleep){run=setTimeout(work,600);return}var t0=performance.now();
    while(todo.length&&performance.now()-t0<5){var n=todo.pop();if(!n.isConnected)continue;mono1(n);var k=n.children;for(var i=k.length-1;i>=0;i--)todo.push(k[i])}
    if(todo.length)run=setTimeout(work,30)}
  var t=0;function later(m){if(m&&m.length)for(var i=0;i<m.length;i++)for(var k=0;k<m[i].addedNodes.length;k++){var n=m[i].addedNodes[k];if(n.nodeType===1)todo.push(n)}
    if(todo.length&&!run)run=setTimeout(work,300);if(t)return;t=setTimeout(function(){t=0;if(window.__scAsleep)return;fitAll()},120)}
  function go(){mono();(D.fonts&&D.fonts.ready?D.fonts.ready:Promise.resolve()).then(fitAll);new MutationObserver(later).observe(D.body,{childList:true,subtree:true});addEventListener("resize",function(){later()})}
  if(D.readyState==="loading")D.addEventListener("DOMContentLoaded",go);else go();
  addEventListener("load",function(){mono();later()});
})();

/* PASS 15: Rack card posters as tall as the evidence beside them (number to the last line). */
(function(){
  if(!matchMedia("(max-width:640px)").matches) return;
  var D=document;
  function size(){var c=D.querySelector("#racksec .insight.ap-evon");if(!c)return;var ev=c.querySelector(".ap-ev");if(!ev)return;
    var n=ev.querySelector(".ap-n"),l=ev.querySelector(".ap-l");if(!n)return;
    /* number height + gap + last line height: independent of how the unit beside the number wraps, so it cannot feed back */
    /* never read the wrapped height of the line: the posters set how wide the text is, so that feeds back (a narrow phone collapsed to one word a line). Two lines of the line's own line-height instead. */
    var nr=n.getBoundingClientRect(),h=nr.height;if(l&&l.textContent){var lh=parseFloat(getComputedStyle(l).lineHeight)||20;h+=8+2*lh}h=Math.round(Math.min(h,100));if(h>40)c.style.setProperty("--ap-prh",h+"px")}
  window.__apSize=size;
  function go(){size();setTimeout(size,300);(D.fonts&&D.fonts.ready?D.fonts.ready:Promise.resolve()).then(size)}
  if(D.readyState==="loading")D.addEventListener("DOMContentLoaded",go);else go();
  addEventListener("load",size);addEventListener("resize",function(){setTimeout(size,50)});
})();

/* PASS 17: unspooled Reel on the Cassette page. The stage keeps a fixed tall box, so the title below sat ~90px under the last View. Pull the card up to 24px below the last View. */
(function(){
  if(!matchMedia("(max-width:640px)").matches) return;
  var D=document;
  function fit(){var st=D.getElementById("stage"),c=D.getElementById("card");if(!st||!c||!D.querySelector("main#cas"))return;
    if(!st.classList.contains("rv-out")){c.style.removeProperty("margin-top");return}
    var vs=st.querySelectorAll(".rv-tl .rv-view");if(!vs.length)return;var last=0;
    for(var i=0;i<vs.length;i++){var r=vs[i].getBoundingClientRect();if(r.height&&r.bottom>last)last=r.bottom}
    /* an open View's card (tap to read it in full, Overdub) sits below its View: the title waits below the card too, never over it */
    var oc=st.querySelector("#bl2.on");if(oc){var rc=oc.getBoundingClientRect();if(rc.height&&rc.bottom>last)last=rc.bottom}
    c.style.removeProperty("margin-top");var top=c.getBoundingClientRect().top,mt=parseFloat(getComputedStyle(c).marginTop)||0;
    var want=last+24,m=Math.round(mt-(top-want));if(m<mt)c.style.setProperty("margin-top",m+"px","important");
    /* the page only grew just now, so a card opened near the end gets its scroll again, once per opening */
    if(oc&&oc.firstChild!==seen){seen=oc.firstChild;oc.scrollIntoView({block:"nearest",behavior:"smooth"})}else if(!oc)seen=null}
  var seen=null,t=0;function later(){clearTimeout(t);t=setTimeout(fit,80)}
  function go(){var st=D.getElementById("stage");if(!st)return;new MutationObserver(later).observe(st,{attributes:true,attributeFilter:["class","style"],subtree:true});addEventListener("resize",later)}
  if(D.readyState==="loading")D.addEventListener("DOMContentLoaded",go);else go();
})();
