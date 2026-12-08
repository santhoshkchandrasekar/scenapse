/* The closing section of the landing page: one film scene you scroll through, a strip of six more, and a last scene that ends the page.
   It is built here, in its own shadow root, so its styles and the page's never meet. One hook in index.html: this script. */
(function(){
  if(window.__scClosing||!document.body.attachShadow)return;window.__scClosing=1;
  var D=document,H=D.documentElement,ft=D.querySelector("footer.credits"),after=ft?(ft.parentNode!==D.body?ft.parentNode:ft):null;
  var st=D.createElement("style");st.textContent="@font-face{font-family:\"Scenapse Closing\";font-weight:400;src:url(fonts/landing-400.woff2) format(\"woff2\");font-display:swap}@font-face{font-family:\"Scenapse Closing\";font-weight:700;src:url(fonts/landing.woff2) format(\"woff2\");font-display:swap}@font-face{font-family:\"Scenapse Closing Slug\";src:url(fonts/courier-prime-400.woff2) format(\"woff2\");font-display:swap}@font-face{font-family:\"Scenapse Closing Body\";font-weight:400 700;src:url(fonts/instrument-sans.woff2) format(\"woff2\");font-display:swap}";D.head.appendChild(st);
  var host=D.createElement("div");host.id="closing";host.style.cssText="display:block;position:relative";
  if(after&&after.parentNode)after.parentNode.insertBefore(host,after.nextSibling);else D.body.appendChild(host);
  var R=host.attachShadow({mode:"open"});
  R.innerHTML="<style>"+".cz{display:block;color:var(--fg);font-family:\"Scenapse Closing Body\",system-ui,sans-serif;font-size:16px;line-height:1.4;text-align:left;-webkit-font-smoothing:antialiased}\n:host{display:block;position:relative}\n\n.cz{--house:#120809;--film:#050203;--fg:#F3E3E0;--un:#FFB08E;--soft:rgba(243,227,224,.6);--h:clamp(200px,38vh,340px);--hole:rgba(243,227,224,.17)}\n*{box-sizing:border-box}\n.reel{position:relative}\n.stage{position:sticky;top:0;height:100vh;overflow:hidden;overflow:clip;display:flex;flex-direction:column;justify-content:center;gap:40px}\n.ttl{margin:0;padding:0 24px;text-align:center;font:italic 300 clamp(2rem,4.2vw,3.6rem)/1.08 \"Newsreader\",Georgia,serif;letter-spacing:-.01em}\n.ttl b{font-weight:600;color:var(--un)}\n.strip{display:flex;align-items:flex-start;will-change:transform}\n.card{flex:none;margin:0;cursor:pointer}\n.card.on{cursor:default}\n/* one frame of 35mm: warm brown stock, rounded perforations punched through to the page, edge print in the rebate */\n.cell{position:relative;padding:44px 8px;background:linear-gradient(#6A1120,#560D18 50%,#6A1120);box-shadow:inset 0 1px 0 rgba(255,190,180,.1),inset 0 -1px 0 rgba(0,0,0,.5)}\n.cell::before,.cell::after{content:\"\";position:absolute;left:0;right:0;height:16px;\n  background:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='32' height='16'%3E%3Crect x='9.5' y='.5' width='13' height='15' rx='3' fill='%23120809' stroke='%23000' stroke-opacity='.55'/%3E%3C/svg%3E\") 0 0/32px 16px repeat-x}\n.cell::before{top:17px}.cell::after{bottom:17px}\n.edge{position:absolute;left:12px;right:12px;display:flex;justify-content:space-between;font:400 9px/1 \"Scenapse Closing Slug\",\"Courier New\",monospace;letter-spacing:.08em;color:#F3B9A6;opacity:.7;white-space:nowrap;pointer-events:none}\n.edge.t{top:5px}.edge.b{bottom:5px}\n.pic{position:relative;display:block}\n.pic img,.pic .ph,.pic canvas{position:relative;display:block;height:var(--h);width:auto;border-radius:2px;background:#0A0405;filter:brightness(.6);transition:filter .45s ease}\n.pic .ph{aspect-ratio:16/9;display:grid;place-items:center;text-align:center;padding:16px;font:400 14px/1.5 \"Scenapse Closing Body\";color:var(--soft);background:#221114}\n.card.on .pic img,.card.on .pic .ph,.card.on .pic canvas{filter:none}\n/* the lit frame throws its own light, like a screen in a dark room */\n.pic i{position:absolute;z-index:-1;inset:-30% -8%;background-size:cover;background-position:50% 50%;filter:blur(44px) saturate(1.7);opacity:0;transition:opacity .6s ease;pointer-events:none}\n.card.on .pic i{opacity:0}\n.card figcaption{width:0;min-width:100%;padding:24px 16px 0;text-align:center;opacity:.42;transition:opacity .45s ease}\n.card.on figcaption{opacity:1}\n.say{margin:0;font:italic 300 clamp(1.2rem,1.9vw,1.6rem)/1.28 \"Newsreader\",Georgia,serif;text-wrap:balance}\n.say b{font-weight:600;color:var(--un)}\n/* the guess: typed on a line, like a slug line in a script */\n.q{display:flex;justify-content:center;align-items:center;gap:8px;margin-top:12px;min-height:44px;visibility:hidden;font:400 17px/1.2 \"Scenapse Closing Slug\",\"Courier New\",monospace;color:var(--soft)}\n.card.on .q,.q.done{visibility:visible}\n.q label{white-space:nowrap}\n.q input{width:16ch;height:32px;padding:0 4px;border:0;border-bottom:1px solid rgba(243,227,224,.4);border-radius:0;background:none;color:var(--fg);font:inherit;text-align:center;outline:none;caret-color:var(--un)}\n.q input:focus{border-bottom-color:var(--un)}\n.q input::placeholder{color:rgba(243,227,224,.32)}\n.q button{width:44px;height:44px;border:0;background:none;color:var(--soft);font:inherit;cursor:pointer}\n@media (hover:hover){.q button:hover{color:var(--un)}}\n.q.no input{animation:shake .3s}\n@keyframes shake{25%{transform:translateX(-4px)}75%{transform:translateX(4px)}}\n.q .got{display:none;color:var(--un)}\n.q.done label,.q.done input,.q.done button{display:none}.q.done .got{display:block;line-height:44px}\n/* heading is settled: the landing headline face. The takes under the scenes: 1 landing lede, 2 pencil, 3 serif italic, 4 typewriter */\n.ttl{font-family:\"Scenapse Closing\",system-ui,sans-serif;font-style:normal;font-weight:700;letter-spacing:-.03em;font-size:clamp(2.1rem,4.6vw,4.4rem);line-height:1.02}\n.ttl b{font-weight:inherit}\n.f1 .say{font-family:\"Scenapse Closing\",system-ui,sans-serif;font-style:normal;font-weight:400;font-size:clamp(1.15rem,1.75vw,1.5rem);line-height:1.25;letter-spacing:-.01em}\n.f1 .say b{font-weight:700}\n/* two scenes driven by the scroll in both directions: one opens the section, one closes the page */\n.scn{position:relative}\n.scn.fin{background:#000}\n.scn-st{position:sticky;top:0;height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:24px;padding:24px clamp(16px,4vw,56px);overflow:clip}\n.scn-in{position:relative;width:min(100%,1240px,calc((100vh - var(--chrome,96px))*2.17))}\n.lead{--chrome:310px}\n.scn canvas{display:block;width:100%;height:auto;background:#000;border-radius:2px}\n.scn-sub{position:absolute;left:0;right:0;bottom:9%;text-align:center;padding:0 56px;font:700 clamp(1.05rem,2.4vw,1.9rem)/1.2 \"Scenapse Closing\",system-ui,sans-serif;letter-spacing:-.02em;color:#fff;text-shadow:0 2px 14px rgba(0,0,0,.9);min-height:1.2em;pointer-events:none}\n.fin{--chrome:120px}\n.scn canvas{opacity:var(--in,0)}\n.fin canvas{opacity:calc(var(--in,0)*(1 - var(--end,0)*.82))}\n.scn-punch{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;margin:0;padding:0 16px;pointer-events:none;font:700 clamp(1.4rem,6vw,5rem)/1 \"Scenapse Closing\",system-ui,sans-serif;letter-spacing:-.035em;color:#fff;text-shadow:0 2px 24px rgba(0,0,0,calc(.75*(1 - var(--end,0))))}\n.scn-punch span{display:block;opacity:0;transition:opacity .35s ease}\n.scn-punch b{font-weight:inherit;color:var(--un)}\n.p1 .scn-punch .l1,.p2 .scn-punch .l2{opacity:1}\n/* film name and Sign in sit inside the frame, under the line, so nothing outside the picture can collide with them */\n.scn-end{display:flex;flex-direction:column;align-items:center;gap:clamp(8px,1.4vw,16px);margin-top:clamp(8px,1.6vw,20px);opacity:var(--end,0);pointer-events:none;text-shadow:none;letter-spacing:0}\n.scn-end.live a{pointer-events:auto}\n.scn-end small{font:400 clamp(11px,1.2vw,15px)/1.2 \"Scenapse Closing Slug\",\"Courier New\",monospace;color:rgba(243,227,224,.7)}\n.scn-end a{display:inline-flex;flex:none;align-items:center;height:clamp(36px,4vw,48px);padding:0 clamp(20px,2.6vw,32px);border-radius:999px;background:#C8283E;color:#fff;font:700 clamp(14px,1.4vw,17px)/1 \"Scenapse Closing\",system-ui,sans-serif;letter-spacing:-.01em;text-decoration:none}\n@media (hover:hover){.scn-end a:hover{background:#D93A50}}\n/* the room round the picture fills with colour as the scene plays: velvet with the lights off, peach with them on */\n.fin .scn-st::before{content:\"\";position:absolute;inset:0;background:#7A1422;transform-origin:50% 0;transform:scaleY(var(--p,0));pointer-events:none}\n.lights .fin .scn-st::before{background:#FFB08E}\n.fin .scn-in{z-index:1;background:#000;border-radius:2px}\n.scn.leap canvas{opacity:0!important;transition:opacity .2s ease}\n.scn-sub b{font-weight:inherit;color:#FFB08E}\n.scn.leap .scn-punch,.scn.leap .scn-sub,.scn.leap .scn-ring{opacity:0;transition:opacity .2s ease}\n.scn-ring{position:absolute;left:-4px;top:-4px;overflow:visible;pointer-events:none;opacity:var(--in,0)}\n/* the glow is two soft wide strokes, not a filter: a filter is redrawn every frame and stutters the film */\n.scn-ring rect.g1{stroke-width:8;opacity:.32}.scn-ring rect.g2{stroke-width:18;opacity:.14}\n.scn-ring rect{fill:none;stroke:#C8283E;stroke-width:2;stroke-linecap:round}\n.fin .scn-sub{font-weight:400;font-size:clamp(.8rem,1.35vw,1.15rem);letter-spacing:-.005em;bottom:7%}\n/* skip arrows: same keys as Play and sound, in one row beside Play */\n.scn-nav{position:absolute;left:52px;bottom:8px;z-index:3;display:flex;gap:8px}\n.scn-nav .scn-btn{position:static}\n.tm{position:absolute;left:50%;bottom:24px;z-index:4;width:min(264px,calc(100% - 128px));box-sizing:border-box;transform:translate(-50%,12px);padding:16px;border-radius:16px;background:rgba(18,8,9,.88);border:1px solid rgba(243,227,224,.18);text-align:center;opacity:0;visibility:hidden;transition:opacity .35s ease,transform .35s ease,visibility 0s .35s}\n.tm.show{opacity:1;visibility:visible;transform:translate(-50%,0);transition:opacity .35s ease,transform .35s ease}\n.tm-pad{display:block;margin:0 auto 12px;overflow:hidden}\n.tm-roll{animation:tmroll .75s linear infinite}\n@keyframes tmroll{to{transform:translateY(-34px)}}\n.tm-h.l{transform:translate(33px,122px)}\n.tm-h.r{transform:translate(135px,122px) scale(-1,1)}\n.tm-m{transform-origin:0 6px;animation:tmthumb 1.5s cubic-bezier(.4,0,.3,1) infinite}\n.tm-h.r .tm-m{animation-delay:-.75s}\n/* the thumb pivots at its base: down on the glass low, sweep up, lift, swing back down while the other one sweeps */\n@keyframes tmthumb{0%{transform:rotate(64deg)}46%{transform:rotate(30deg)}56%{transform:rotate(28deg) scale(1.08)}92%{transform:rotate(66deg) scale(1.08)}100%{transform:rotate(64deg)}}\n.tm p{margin:0 0 12px;font:400 14px/1.35 \"Scenapse Closing\",system-ui,sans-serif;color:#F3E3E0}\n.tm p b{font-weight:700;color:var(--un)}\n.tm p.tm-big{margin:0 0 4px;font-weight:700;font-size:17px;line-height:1.2;letter-spacing:-.02em}\n.tm p:not(.tm-big){color:rgba(243,227,224,.72);font-size:13px}\n.tm button{height:36px;padding:0 20px;border-radius:999px;border:1px solid rgba(243,227,224,.4);background:none;color:#F3E3E0;font:700 13px/1 \"Scenapse Closing\",system-ui,sans-serif;cursor:pointer}\n@media (prefers-reduced-motion:reduce){.tm-roll,.tm-m{animation:none}.tm-m{transform:rotate(50deg)}}\n.scn-btn{position:absolute;bottom:8px;width:36px;height:36px;display:grid;place-items:center;border-radius:50%;border:0;background:rgba(0,0,0,.5);color:rgba(255,255,255,.85);cursor:pointer}\n@media (hover:hover){.scn-btn:hover{color:#fff;background:rgba(0,0,0,.7)}}\n.scn-mute{right:8px}.scn-play{left:8px}\n.scn-mute[aria-pressed=\"true\"] .off,.scn-mute[aria-pressed=\"false\"] .on{display:none}\n.scn-play .ps,.scn-play.going .go{display:none}.scn-play.going .ps{display:block}\n.scn-play.rev .go{transform:scaleX(-1)}\n.lead .cap{text-align:center;opacity:0;visibility:hidden;transform:translateY(8px);transition:opacity .5s ease,transform .5s ease,visibility 0s .5s}\n.lead.c1 .cap{opacity:1;visibility:visible;transform:none;transition:opacity .5s ease,transform .5s ease}\n.lead .q{visibility:inherit}\n/* lights on: the house turns velvet, the film stock goes dark, the progress line turns peach */\n.cz.lights{--house:#7A1422;--soft:rgba(243,227,224,.74)}\n.lights .cell{background:linear-gradient(#FFD3C0,#F9C3AD 50%,#FFD3C0);box-shadow:inset 0 1px 0 rgba(255,255,255,.35),inset 0 -1px 0 rgba(90,13,24,.25)}\n.lights .edge{color:#7A1422;opacity:.75}\n.lights .cell::before,.lights .cell::after{background:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='32' height='16'%3E%3Crect x='9.5' y='.5' width='13' height='15' rx='3' fill='%237A1422' stroke='%235A0D18' stroke-opacity='.5'/%3E%3C/svg%3E\") 0 0/32px 16px repeat-x}\n\n.lights .scn-ring rect{stroke:#FFB08E}\n.lights .q input{border-bottom-color:rgba(243,227,224,.55)}\n.lights .q input::placeholder{color:rgba(243,227,224,.5)}\n@media (max-width:760px),(prefers-reduced-motion:reduce){\n  .cz{--h:clamp(104px,30vw,170px)}\n  .stage{position:static;height:auto;min-height:100vh;min-height:100svh;box-sizing:border-box;padding:56px 0;gap:32px}\n  .strip{overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;transform:none!important}\n  .strip::-webkit-scrollbar{display:none}\n  .card{scroll-snap-align:center}\n  .strip{padding-inline:12vw}\n  .cell{padding:40px 6px}\n  .cell::before{top:15px}.cell::after{bottom:15px}\n  .q label{display:none}\n  /* the keys own the bottom of the frame: words and the ending sit above them */\n  .fin .scn-sub{bottom:52px}\n  .fin .scn-punch{padding-bottom:44px}\n}\n@media (max-width:640px){\n  /* phones: the closing line lands in the middle of the picture; the film's name and Sign in sit under the frame */\n  .fin .scn-punch{padding-bottom:0}\n  /* the keys leave the picture too: one row right under it, full-size; the ending sits under that row */\n  .fin .scn-btn{bottom:auto;top:calc(100% + 8px);width:44px;height:44px;background:rgba(0,0,0,.55);box-shadow:inset 0 0 0 1px rgba(243,227,224,.26)}\n  .fin .scn-nav{left:60px;bottom:auto;top:calc(100% + 8px)}\n  .fin .scn-nav .scn-btn{top:auto}\n  /* with the keys gone, the film's words are small and sit at the foot of the picture */\n  .fin .scn-sub{bottom:8px;padding:0 12px;font-size:.75rem;line-height:1.25}\n  .fin .scn-punch .scn-end{position:absolute;left:0;right:0;top:100%;flex-direction:column;gap:12px;margin-top:68px}\n  .fin .scn-punch .scn-end small{font-size:12px;color:rgba(243,227,224,.82)}\n  .lights .fin .scn-punch .scn-end small{color:#5A0F1A}\n  .fin .scn-punch .scn-end a{height:44px;padding:0 28px;font-size:15px;background:#F3E3E0;color:#7A1422}\n  .lights .fin .scn-punch .scn-end a{background:#C8283E;color:#fff}\n}\n\n@media (max-width:360px){.scn-punch{font-size:1.25rem}.scn-end{flex-direction:row;gap:12px;margin-top:8px}.scn-end a{height:32px;padding:0 16px;font-size:13px}}\n\n.lead .scn-st{padding-top:max(24px,calc(var(--top,0px) + 12px))}.lead{--chrome:calc(310px + var(--top,0px))}\n\n.fin .scn-sub{opacity:calc(1 - var(--end,0)*10)}.scn-end a{position:relative}.scn-end a::after{content:\"\";position:absolute;inset:-6px -4px}\n"+"</style><div class=\"cz f1\">"+"<section class=\"scn lead\" id=\"lead\">\n  <div class=\"scn-st\">\n    <h2 class=\"ttl\">Fine. We’ll say it <b>in films.</b></h2>\n    <div class=\"scn-in\">\n      <canvas width=\"1280\" height=\"588\" role=\"img\" aria-label=\"A film scene. Can you name it?\"></canvas>\n      <svg class=\"scn-ring\" aria-hidden=\"true\"><rect class=\"g2\"/><rect class=\"g1\"/><rect/></svg>\n      <button class=\"scn-btn scn-play\" type=\"button\" aria-label=\"Play\"><svg viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"currentColor\" aria-hidden=\"true\"><path class=\"go\" style=\"transform-origin:12px 12px\" d=\"M8.5 5.5v13l10-6.5z\"/><path class=\"ps\" d=\"M7.5 5.5h3v13h-3zM13.5 5.5h3v13h-3z\"/></svg></button>\n      <button class=\"scn-btn scn-mute\" type=\"button\" aria-pressed=\"false\" aria-label=\"Sound on\"><svg viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z\"/><path class=\"on\" d=\"M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11\"/><path class=\"off\" d=\"M16 9.5l5 5M21 9.5l-5 5\"/></svg></button>\n    </div>\n    <div class=\"cap\">\n      <p class=\"say\">One bite and he’s seven again. <b>Films do this to you too.</b></p>\n      <form class=\"q\" autocomplete=\"off\"><label for=\"gl\">Name the film:</label><input id=\"gl\" type=\"text\" placeholder=\"go on, guess\" enterkeyhint=\"go\" autocapitalize=\"off\" spellcheck=\"false\" aria-label=\"Name the film\"><button type=\"submit\" aria-label=\"Guess\">&#8617;</button><span class=\"got\">Ratatouille (2007)</span></form>\n    </div>\n  </div>\n</section>\n<section class=\"reel\" id=\"reel\">\n  <div class=\"stage\">\n    <div class=\"strip\" id=\"strip\"></div>\n  </div>\n</section>\n<section class=\"scn fin\" id=\"fin\">\n  <div class=\"scn-st\">\n    <div class=\"scn-in\">\n      <canvas width=\"1280\" height=\"582\" role=\"img\" aria-label=\"A film scene: a bullet rolls across a table toward a gloved hand.\"></canvas>\n      <div class=\"scn-sub\"></div>\n      <div class=\"scn-punch\"><span class=\"l1\">Don’t try to understand it.</span><span class=\"l2\"><b>Feel it.</b></span><div class=\"scn-end\"><small>Tenet (2020)</small><a href=\"#signin\" id=\"finIn\">Sign in</a></div></div>\n      <button class=\"scn-btn scn-play\" type=\"button\" aria-label=\"Play\"><svg viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"currentColor\" aria-hidden=\"true\"><path class=\"go\" style=\"transform-origin:12px 12px\" d=\"M8.5 5.5v13l10-6.5z\"/><path class=\"ps\" d=\"M7.5 5.5h3v13h-3zM13.5 5.5h3v13h-3z\"/></svg></button>\n      <button class=\"scn-btn scn-mute\" type=\"button\" aria-pressed=\"false\" aria-label=\"Sound on\"><svg viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z\"/><path class=\"on\" d=\"M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11\"/><path class=\"off\" d=\"M16 9.5l5 5M21 9.5l-5 5\"/></svg></button>\n    </div>\n  </div>\n</section>"+"</div>";
  var cz=R.querySelector(".cz");
  function lights(){cz.classList.toggle("lights",H.classList.contains("lights"))}
  /* how deep the page's top bar really is (its links can sit in a second row): the heading starts below it */
  function top(){var m=0;[].forEach.call(D.querySelectorAll("#bar,#bar *,#snav,#snav *"),function(e){var r=e.getBoundingClientRect();if(r.width&&r.height&&r.bottom>m&&r.bottom<220&&getComputedStyle(e).visibility!=="hidden")m=r.bottom});cz.style.setProperty("--top",(m>60?Math.round(m):0)+"px")}
  top();addEventListener("resize",top);addEventListener("load",top);setTimeout(top,1500);
  var topAt=0,topT=0;addEventListener("scroll",function(){var n=Date.now();if(n-topAt>400){topAt=n;top()}clearTimeout(topT);topT=setTimeout(top,500)},{passive:true}); /* the second row only shows once the page has scrolled */
  lights();if(window.MutationObserver)new MutationObserver(lights).observe(H,{attributes:true,attributeFilter:["class"]});
  /* narrow phones: the page's bug icon steps aside while the opening scene is pinned (it cannot see in here to avoid the guess box) */
  var bugOff=0;function bug(){if(!window.scBug||!scBug.hide)return;var L=R.getElementById("lead").getBoundingClientRect(),on=innerWidth<380&&L.top<innerHeight*.5&&L.bottom>innerHeight*.5;if(on!==!!bugOff){bugOff=on?1:0;try{scBug.hide(on)}catch(e){}}}
  addEventListener("scroll",bug,{passive:true});addEventListener("resize",bug);
  /* Sign in, inside the last frame, opens the page's own ticket */
  R.getElementById("finIn").addEventListener("click",function(e){e.preventDefault();var b=D.getElementById("signin")||D.getElementById("ledeGo");if(b)b.click()});
(function(){
  var S=[
    {img:"img/closing/s-fast.gif",w:480,h:201,film:"Ferris Bueller’s Day Off (1986)",ok:["ferris bueller","ferris buellers day off","ferris"],say:"He’s right. <b>And a film moves even faster.</b>"},
    {img:"img/closing/s-phone.jpg",w:595,h:262,film:"Memento (2000)",ok:["memento"],say:"Solid advice. <b>Phone in your pocket,</b> then press play."},
    {img:"img/closing/s-faces.gif",w:500,h:211,film:"Amélie (2001)",ok:["amelie","le fabuleux destin"],say:"Same hobby. Except we read <b>your pocket, not your face.</b>"},
    {img:"img/closing/s-twotv.jpg",w:1200,h:720,film:"When Harry Met Sally (1989)",ok:["when harry met sally","harry met sally"],say:"Movie night, two sofas. <b>We’ll tell you who flinched first.</b>"},
    {img:"img/closing/s-gandalf.gif",w:444,h:188,film:"The Lord of the Rings (2001)",ok:["lord of the rings","lotr","fellowship of the ring","lord of the rings the fellowship of the ring"],say:"You, a week after any film. <b>Where did it all go?</b>"},
    {img:"img/closing/s-tape.jpg",w:600,h:300,film:"Guardians of the Galaxy (2014)",ok:["guardians of the galaxy","guardians","gotg"],say:"So we made you <b>a cassette.</b>"}
  ];
  var N=S.length,reel=R.getElementById("reel"),strip=R.getElementById("strip"),cards=[],on=-1;
  function norm(v){return v.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[^a-z0-9 ]/g,"").replace(/^the /,"").trim()}
  S.forEach(function(s,i){
    var f=document.createElement("figure");f.className="card";
    f.innerHTML='<div class="cell"><span class="edge t"><span></span><span>&#9656; '+(i+1)+'</span></span><span class="edge b"><span>&#9656; '+(i+1)+'A</span><span>35</span></span><span class="pic">'+(s.clip?'<i style="background-image:url('+s.clip+'04.webp);background-size:500% 500%;background-position:0 0"></i><canvas width="'+s.w+'" height="'+s.h+'" role="img" aria-label="A film scene. Can you name it?"></canvas>':s.img?'<img loading="lazy" decoding="async" src="'+s.img+'" width="'+s.w+'" height="'+s.h+'" alt="A film scene. Can you name it?" draggable="false">':'<span class="ph">'+s.ph+'</span>')+'</span></div>'+
      '<figcaption><p class="say">'+s.say+'</p><form class="q" autocomplete="off"><label for="g'+i+'">Name the film:</label><input id="g'+i+'" type="text" placeholder="go on, guess" enterkeyhint="go" autocapitalize="off" spellcheck="false" aria-label="Name the film"><button type="submit" aria-label="Guess">&#8617;</button><span class="got">'+s.film+'</span></form></figcaption>';
    strip.appendChild(f);cards.push(f);
    f.addEventListener("click",function(e){if(e.target.closest(".q"))return;go(i)});
    var q=f.querySelector(".q"),inp=q.querySelector("input");
    q.addEventListener("submit",function(e){
      e.preventDefault();var g=norm(inp.value);if(!g)return;
      var hit=s.ok.some(function(a){return g===a||(g.length>4&&a.indexOf(g)===0)||g.indexOf(a)===0});
      if(hit){q.classList.add("done");inp.blur()}else{q.classList.remove("no");void q.offsetWidth;q.classList.add("no")}
    });
  });
  var pk=[].slice.call(R.querySelectorAll("#pick button"));
  function font(n){pk.forEach(function(b,i){b.setAttribute("aria-pressed",i===n-1)});setTimeout(function(){if(window.__relay)__relay()},60)}
  pk.forEach(function(b,i){b.addEventListener("click",function(){font(i+1)})});
  var flat=matchMedia("(max-width:760px),(prefers-reduced-motion:reduce)"),mid=[],cur=0,tgt=0,raf=0,stage=strip.parentNode;
  var CI=-1;S.forEach(function(s,i){if(s.clip)CI=i});
  var D=CI<0?0:12,U=N-1+D,clipT=0,clipC=0;
  function measure(){
    reel.style.height=flat.matches?"":(100+U*55)+"vh";
    cards.forEach(function(c){var k=c.querySelector(".cell");k.style.paddingLeft=k.style.paddingRight="";var x=(32-k.offsetWidth%32)%32;if(x){var cs=parseFloat(getComputedStyle(k).paddingLeft);k.style.paddingLeft=(cs+x/2)+"px";k.style.paddingRight=(cs+x/2)+"px"}});
    mid=cards.map(function(c){var p=c.querySelector(".pic");return c.offsetLeft+p.offsetLeft+p.offsetWidth/2});
  }
  function mark(k){if(k===on)return;on=k;cards.forEach(function(c,i){c.classList.toggle("on",i===k)})}
  function place(){
    var k=Math.min(N-2,Math.floor(cur)),f=cur-k,x=mid[k]+(mid[k+1]-mid[k])*f;
    strip.style.transform="translate3d("+(innerWidth/2-x)+"px,0,0)";mark(Math.round(cur));
  }
  /* the clip: frames packed 25 to a sheet, drawn to a canvas, driven by the scroll */
  var cv=CI<0?null:cards[CI].querySelector("canvas"),cx=cv&&cv.getContext("2d"),sheets=[],shown=-1,asked=0;
  function need(){
    if(asked||!cv)return;asked=1;var s=S[CI],k=Math.ceil(s.n/25);
    for(var i=0;i<k;i++)(function(i){var im=new Image();im.onload=function(){sheets[i]=im;shown=-1;draw()};im.src=s.clip+(i<10?"0":"")+i+".webp"})(i);
  }
  function draw(){
    if(!cv)return;var s=S[CI],f=Math.min(s.n-1,Math.max(0,Math.round(clipC*(s.n-1))));
    if(f===shown)return;var im=sheets[Math.floor(f/25)];if(!im)return;
    var j=f%25;cx.drawImage(im,(j%5)*s.w,Math.floor(j/5)*s.h,s.w,s.h,0,0,s.w,s.h);shown=f;
  }
  function tick(){
    raf=0;var d=tgt-cur,e=clipT-clipC;
    if(Math.abs(d)<.0005&&Math.abs(e)<.0005){cur=tgt;clipC=clipT;place();draw();return}
    cur+=d*.14;var st=e*.1,mx=1.2/S[CI<0?0:CI].n||1;clipC+=st>mx?mx:st<-mx?-mx:st;place();draw();raf=requestAnimationFrame(tick);
  }
  var auto=0;
  function play(){ /* phones: no scroll scrubbing, the clip simply plays while it is the centre scene */
    if(auto||!cv)return;var t0=performance.now();
    auto=setInterval(function(){if(on!==CI||!flat.matches){clearInterval(auto);auto=0;return}
      clipC=((performance.now()-t0)/1000*15/S[CI].n)%1;draw()},66);
  }
  function run(){return reel.offsetHeight-innerHeight}
  function onScroll(){
    if(flat.matches){
      var c=strip.scrollLeft+strip.clientWidth/2,best=0,bd=1e9;
      mid.forEach(function(m,i){var d=Math.abs(m-c);if(d<bd){bd=d;best=i}});mark(best);if(Math.abs(best-CI)<2)need();if(best===CI)play();return;
    }
    var p=-reel.getBoundingClientRect().top/run();p=p<0?0:p>1?1:p;
    var u=p*U;
    if(CI<0||u<=CI){tgt=u;clipT=0}else if(u<=CI+D){tgt=CI;clipT=(u-CI)/D}else{tgt=u-D;clipT=1}
    if(p>0||reel.getBoundingClientRect().top<innerHeight*1.5)need();
    if(!raf)raf=requestAnimationFrame(tick);
  }
  function go(i){
    if(flat.matches){strip.scrollTo({left:mid[i]-strip.clientWidth/2,behavior:"smooth"});return}
    window.scrollTo({top:reel.getBoundingClientRect().top+scrollY+run()*(i>CI&&CI>=0?i+D:i)/U,behavior:"smooth"});
  }
  function relay(){measure();strip.style.transform="";onScroll();if(!flat.matches){cur=tgt;clipC=clipT;place();draw()}}
  stage.addEventListener("scroll",function(){if(stage.scrollLeft)stage.scrollLeft=0;if(stage.scrollTop)stage.scrollTop=0});
  /* phones: the next scene peeks in at the edge, and the strip nudges once when it arrives, so it reads as swipeable */
  if(window.IntersectionObserver){var io=new IntersectionObserver(function(en){
    if(!en[0].isIntersecting||!flat.matches||strip.scrollLeft>40)return;io.disconnect();var x0=strip.scrollLeft;
    if(matchMedia("(prefers-reduced-motion:reduce)").matches)return;
    setTimeout(function(){strip.style.scrollSnapType="none";strip.scrollTo({left:x0+72,behavior:"smooth"});
      setTimeout(function(){strip.scrollTo({left:x0,behavior:"smooth"});setTimeout(function(){strip.style.scrollSnapType=""},500)},520)},350);
  },{threshold:.7});io.observe(strip)}
  addEventListener("scroll",onScroll,{passive:true});strip.addEventListener("scroll",onScroll,{passive:true});
  addEventListener("resize",relay);addEventListener("load",relay);relay();if(document.fonts)document.fonts.ready.then(relay);
})();
/* Scenes driven by the scroll, forward and back. Frames are packed nine to a sheet and drawn to a canvas.
   The play button moves the page for you at film speed; after the end, or once you scroll back, it turns into rewind. */
(function(){
  function scene(o){
    var sec=R.getElementById(o.id),cv=sec.querySelector("canvas"),cx=cv.getContext("2d"),sub=sec.querySelector(".scn-sub"),
        btn=sec.querySelector(".scn-play"),mute=sec.querySelector(".scn-mute"),
        N=o.n,FPS=o.fps,DUR=N/FPS,W=cv.width,H=cv.height,SUBS=o.subs||[],
        sheets=[],asked=0,shown=-1,tgt=0,cur=0,raf=0,au=null,sound=0,touched=0,lastT=0,lastC=0,vel=0,still=0,
        hush=0,frozen=0,lastS=0,fillAt=-1,fade=-1,ringSvg=sec.querySelector(".scn-ring"),ring=ringSvg&&[].slice.call(ringSvg.querySelectorAll("rect")),ringLen=0,ringAt=-1,going=0,dir=1,lastY=scrollY,pr=0,y0=0,t0=0,TAIL=o.tail||0,HEAD=o.head||0,OUT=o.out||0,inn=sec.querySelector(".scn-in"),endEl=sec.querySelector(".scn-end");
    sec.style.height="calc(100vh + "+(Math.round(N*o.px/(1-TAIL))+HEAD+OUT)+"px)";if(HEAD)sec.style.marginTop="calc(-100vh - "+HEAD+"px)";
    function need(){
      if(asked)return;asked=1;
      for(var i=0;i<Math.ceil(N/9);i++)(function(i){
        var u=o.src+(i<10?"0":"")+i+".webp",done=function(v){sheets[i]=v;warm(Math.floor(Math.round(cur*(N-1))/9));shown=-1;draw()};
        if(hasB&&window.fetch)fetch(u).then(function(r){return r.blob()}).then(done,function(){});
        else{var im=new Image();im.onload=function(){done(im)};im.src=u}
      })(i);
    }
    /* sheets near the playhead are unpacked ahead of time, off the main thread, so no frame waits on a decode */
    var bmp=[],hasB=typeof createImageBitmap==="function",wk=-1,way=1,small=matchMedia("(max-width:760px)").matches,DW=Math.round(W*2/3),DH=Math.round(H*2/3);
    function warm(k){
      var a=k-(way>0?1:3),b=k+(way>0?3:1),i;
      for(i=0;i<bmp.length;i++)if(bmp[i]&&bmp[i]!==1&&(i<k-4||i>k+4)){bmp[i].forEach(function(m){m.close()});bmp[i]=0}
      if(!hasB)return;
      for(i=Math.max(0,a);i<=b;i++)if(sheets[i]&&!bmp[i])(function(i){
        bmp[i]=1;var c=Math.min(9,N-i*9);
        createImageBitmap(sheets[i]).then(function(big){var q=[];for(var j=0;j<c;j++)q.push(small?createImageBitmap(big,(j%3)*W,Math.floor(j/3)*H,W,H,{resizeWidth:DW,resizeHeight:DH,resizeQuality:"medium"}):createImageBitmap(big,(j%3)*W,Math.floor(j/3)*H,W,H));return Promise.all(q).then(function(m){big.close();return m})}).then(function(m){bmp[i]=m;shown=-1;draw()},function(){bmp[i]=0})
      })(i);
    }
    function draw(){
      var f=Math.min(N-1,Math.max(0,Math.round(cur*(N-1)))),k=Math.floor(f/9);
      if(k!==wk){way=k<wk?-1:1;wk=k;warm(k)}
      if(f!==shown){var im=hasB?(bmp[k]&&bmp[k]!==1?bmp[k]:null):sheets[k];if(im){var j=f%9;if(hasB)cx.drawImage(im[j],0,0,W,H);else cx.drawImage(im,(j%3)*W,Math.floor(j/3)*H,W,H,0,0,W,H);shown=f}}
      if(o.fill&&cur!==fillAt){fillAt=cur;sec.style.setProperty("--p",cur.toFixed(4))}
      var fi=Math.min(1,cur*DUR/1.2);if(fi!==fade){fade=fi;sec.style.setProperty("--in",fi.toFixed(3))}
      var t=cur*DUR,s="";
      if(ring&&cur!==ringAt){ringAt=cur;var off=(ringLen*(1-cur)).toFixed(1);ring.forEach(function(q){q.style.strokeDashoffset=off})}
      if(o.cap!=null)sec.classList.toggle("c1",t>=o.cap);
      if(o.punch){sec.classList.toggle("p1",t>=o.punch[0]);sec.classList.toggle("p2",t>=o.punch[1])}
      if(!sub)return;for(var i=0;i<SUBS.length;i++)if(t>=SUBS[i][0]&&t<SUBS[i][1])s=SUBS[i][2];
      if(sub._s!==s){sub._s=s;sub.innerHTML=s}
    }
    var COARSE=!!(window.matchMedia&&matchMedia("(pointer:coarse)").matches);
    function audio(now){ /* sound runs while you move forward, bends to your pace, and stops when you stop or go back */
      if(!au)return;if(now<hush){if(!au.paused)au.pause();lastT=now;lastC=cur;vel=0;return}var dt=(now-lastT)/1000;if(dt<=0)return;
      var v=(cur-lastC)*DUR/dt;lastT=now;lastC=cur;vel+=(v-vel)*.15;
      if(going){if(dir<0&&!au.paused)au.pause();return}
      if(!sound||vel<.3||cur>=1){if(!au.paused)au.pause();return}
      var want=cur*DUR;
      if(want>=(au.duration||DUR)-.25){if(!au.paused)au.pause();return} /* at the very end there is nothing left to play: never restart it */
      if(au.paused){au.currentTime=want;au.playbackRate=1;au.play().catch(function(){})}
      else if(Math.abs(au.currentTime-want)>(COARSE?2:1.3))au.currentTime=want;
      var rate=COARSE?1:Math.max(.85,Math.min(1.25,vel));if(Math.abs(rate-au.playbackRate)>.12)au.playbackRate=rate;
    }
    function tick(now){
      raf=0;
      if(frozen){ /* a skip is under way: the picture holds, hidden, until the page has stopped moving */
        if(now-lastS>170&&now-frozen>350){frozen=0;hush=0;cur=tgt;sec.classList.remove("leap");lastT=now;lastC=cur;vel=0}
        else{audio(now);raf=requestAnimationFrame(tick);return}
      }
      var d=tgt-cur,mx=1.6/N,st=d*.12;if(going)cur=tgt;else{cur+=st>mx?mx:st<-mx?-mx:st;if(Math.abs(d)<.0002)cur=tgt}
      draw();audio(now);
      still=Math.abs(d)<.0002?still+1:0;
      if(still<40)raf=requestAnimationFrame(tick);else if(au&&!au.paused&&!going)au.pause();
    }
    function pin(){var st=sec.querySelector(".scn-st");return(st&&st.offsetHeight)||innerHeight}
    function span(){var r=sec.getBoundingClientRect();return{top:r.top+scrollY+HEAD,run:r.height-pin()-HEAD-OUT}}
    function ease(t){return t*t*(3-2*t)}
    function morph(cell,t){ /* slide and scale the frame between its own place and a frame of the strip */
      if(!cell){inn.style.transform="";return}
      var w=inn.offsetWidth,h=inn.offsetHeight,k=cell.w/w,dx=cell.x+cell.w/2-(inn.offsetLeft+w/2),dy=cell.y+cell.h/2-(inn.offsetTop+h/2);
      inn.style.transform=t<=0?"":"translate("+(dx*t).toFixed(2)+"px,"+(dy*t).toFixed(2)+"px) scale("+(1+(k-1)*t).toFixed(5)+")";
    }
    var jIn=-1,jOut=-1;
    function join(raw,body){
      var stg=sec.querySelector(".scn-st"),e;
      if(HEAD){e=raw/HEAD;e=e<0?0:e>1?1:e;if(e===jIn)return;jIn=e;var bg=(e-.45)/.55;bg=bg<0?0:ease(bg);stg.style.opacity=e>0?1:0;stg.style.background="rgba(0,0,0,"+bg.toFixed(3)+")";sec.style.setProperty("--j",bg.toFixed(3));stg.style.pointerEvents=e<.5?"none":"";morph(window.__cell&&window.__cell(-1),1-ease(e))}
      if(OUT){e=(raw-HEAD-body)/OUT;e=e<0?0:e>1?1:e;if(e===jOut)return;jOut=e;var t=ease(e);sec.style.setProperty("--out",(1-t).toFixed(3));stg.style.pointerEvents=e>.5?"none":"";
        inn.style.visibility=e>=1?"hidden":"";morph(window.__cell&&window.__cell(0),t)}
    }
    function face(){
      btn.classList.toggle("rev",dir<0);btn.classList.toggle("going",!!going);
      btn.setAttribute("aria-label",going?"Pause":dir<0?"Rewind":"Play");
    }
    function onScroll(){
      var r=sec.getBoundingClientRect(),run=r.height-pin()-HEAD-OUT;if(r.top<innerHeight*1.5)need();
      var p=(-r.top-HEAD)/run;p=p<0?0:p>1?1:p;if(HEAD||OUT)join(-r.top,run);pr=p;lastS=performance.now();tgt=Math.min(1,p/(1-TAIL));
      if(TAIL){var e=p<=1-TAIL?0:(p-(1-TAIL))/TAIL;sec.style.setProperty("--end",e.toFixed(3));if(endEl)endEl.classList.toggle("live",e>.6)}
      if(!going){
        var y=scrollY,d=dir;
        if(p>=.999)d=-1;else if(p<=.01)d=1;else if(y<lastY-2)d=-1;else if(y>lastY+2)d=1;
        if(d!==dir){dir=d;face()}
      }
      lastY=scrollY;
      if(tip){if(p>.14)shut();else tip.classList.toggle("show",r.top<innerHeight*.35)}
      if(!raf){lastT=performance.now();lastC=cur;still=0;raf=requestAnimationFrame(tick)}
    }
    function stop(){if(!going)return;going=0;if(au&&!au.paused)au.pause();face();onScroll()}
    var py=0,pt=0,auDead=0,auLast=-1,auAt=0,auRan=0; /* auDead: the sound never came or stalled, so the picture carries on by the clock */
    function step(now){
      if(!going)return;
      var s=span(),len=s.run*(1-TAIL),end=dir>0?s.top+s.run+OUT:s.top,dt=Math.min(.1,(now-pt)/1000);pt=now;
      /* with sound on, the sound is the clock and the picture follows it, so the two cannot drift apart */
      if(dir>0&&au&&sound&&!auDead&&!au.ended&&py<s.top+len){var ct=au.currentTime;
        if(ct!==auLast){if(auLast>=0)auRan=1;auLast=ct;auAt=now}else if(now-auAt>(auRan?1500:6000))auDead=1;
        if(au.paused&&now-auAt>300)au.play().catch(function(){});
        if(auRan)py=s.top+Math.min(1,ct/DUR)*len}
      else py+=dir*dt*len/DUR;
      if((dir>0&&py>=end)||(dir<0&&py<=end)){window.scrollTo({top:end,behavior:"instant"});going=0;vel=0;dir=-dir;face();onScroll();return}
      window.scrollTo({top:py,behavior:"instant"});requestAnimationFrame(step);
    }
    btn.addEventListener("click",function(){
      if(going){stop();return}
      if(pr>=.999)dir=-1;else if(pr<=.01)dir=1;
      going=1;py=scrollY;pt=performance.now();auDead=0;auLast=-1;auRan=0;auAt=pt;face();
      if(mute&&!touched&&!sound&&dir>0)setSound(1);
      if(au&&sound&&dir>0&&pr<1-TAIL){au.playbackRate=1;au.currentTime=Math.max(0,(py-span().top)/(span().run*(1-TAIL)))*DUR;au.play().catch(function(){})}
      requestAnimationFrame(step);
    });
    ["wheel","touchstart","keydown"].forEach(function(e){addEventListener(e,function(v){
      var t=v.composedPath?v.composedPath()[0]:v.target;if(e!=="wheel"&&t&&t.closest&&t.closest(e==="keydown"?".q,.scn-btn":".scn-btn"))return;stop()},{passive:true})});
    function setSound(v){
      sound=v;mute.setAttribute("aria-pressed",sound?"true":"false");mute.setAttribute("aria-label",sound?"Sound off":"Sound on");
      if(!au){au=new Audio(o.sound);au.preload="auto"}
      if(!sound)au.pause();else{au.currentTime=cur*DUR;au.playbackRate=1;au.play().then(function(){if(!going&&vel<.3)au.pause()}).catch(function(){})}
    }
    if(o.sound&&"IntersectionObserver" in window){var near=new IntersectionObserver(function(es){if(es.some(function(e){return e.isIntersecting})){near.disconnect();if(!au){au=new Audio(o.sound);au.preload="auto";try{au.load()}catch(e){}}}},{rootMargin:"150% 0px"});near.observe(sec)}
    if(mute)mute.addEventListener("click",function(){touched=1;setSound(sound?0:1)});
    /* skip arrows, beside Play: past the scene, or back to its start (and from the start, to what came before) */
    var stg=sec.querySelector(".scn-st"),nav=document.createElement("div");nav.className="scn-nav";
    nav.innerHTML='<button class="scn-btn" type="button" aria-label="Back to the start of this scene"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 14.5l6-6 6 6"/></svg></button><button class="scn-btn" type="button" aria-label="'+(o.last?"Skip to the end":"Skip this scene")+'"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9.5l6 6 6-6"/></svg></button>';
    inn.appendChild(nav);
    function leap(y){stop();frozen=lastS=performance.now();hush=frozen+60000;sec.classList.add("leap");window.scrollTo({top:Math.max(0,y),behavior:"smooth"});if(!raf)raf=requestAnimationFrame(tick)}
    nav.children[0].addEventListener("click",function(){var s=span();leap(pr>.02?s.top:s.top-(HEAD||innerHeight))});
    nav.children[1].addEventListener("click",function(){var s=span();leap(s.top+s.run+(o.last?0:OUT||innerHeight))});
    /* phones, once: scroll it with two thumbs, one after the other, like a treadmill */
    var tip=null;
    var ALWAYS=0;
    function seen(){if(ALWAYS)return null;try{return localStorage.getItem("scenapse-thumbs")}catch(e){return window.__thumbs}}
    function shut(){if(!tip)return;tip.classList.remove("show");var t=tip;tip=null;setTimeout(function(){t.remove()},400);try{localStorage.setItem("scenapse-thumbs","1")}catch(e){window.__thumbs=1}}
    if(o.hint&&matchMedia("(pointer:coarse)").matches&&!seen()){
      tip=document.createElement("div");tip.className="tm";
      tip.innerHTML='<svg class="tm-pad" viewBox="0 0 168 150" width="168" height="150" aria-hidden="true"><defs><clipPath id="tmc"><rect x="46" y="10" width="76" height="140" rx="9"/></clipPath></defs><rect x="42" y="6" width="84" height="160" rx="13" fill="#1B0C0E" stroke="rgba(243,227,224,.55)" stroke-width="1.5"/><g clip-path="url(#tmc)"><g class="tm-roll"><rect x="52" y="16" width="64" height="26" rx="3" fill="#6A1120"/><rect x="58" y="22" width="52" height="14" rx="1.5" fill="rgba(243,227,224,.22)"/><rect x="52" y="50" width="64" height="26" rx="3" fill="#6A1120"/><rect x="58" y="56" width="52" height="14" rx="1.5" fill="rgba(243,227,224,.22)"/><rect x="52" y="84" width="64" height="26" rx="3" fill="#6A1120"/><rect x="58" y="90" width="52" height="14" rx="1.5" fill="rgba(243,227,224,.22)"/><rect x="52" y="118" width="64" height="26" rx="3" fill="#6A1120"/><rect x="58" y="124" width="52" height="14" rx="1.5" fill="rgba(243,227,224,.22)"/><rect x="52" y="152" width="64" height="26" rx="3" fill="#6A1120"/><rect x="58" y="158" width="52" height="14" rx="1.5" fill="rgba(243,227,224,.22)"/><rect x="52" y="186" width="64" height="26" rx="3" fill="#6A1120"/><rect x="58" y="192" width="52" height="14" rx="1.5" fill="rgba(243,227,224,.22)"/></g></g><g class="tm-h l"><path fill="#DCC8C4" d="M-40,70 C-44,20 -30,-8 -6,-10 C10,-11 20,4 16,24 L10,70 Z"/><g class="tm-m"><path fill="#F3E3E0" d="M-16,8 C-17,-12 -13,-28 -13,-38 C-13,-57 13,-57 13,-38 C13,-28 17,-12 16,8 C10,16 -10,16 -16,8 Z"/><path fill="#FFFFFF" d="M-8.5,-40 C-8.5,-51 8.5,-51 8.5,-40 L8.5,-35 C8.5,-30 -8.5,-30 -8.5,-35 Z"/><path fill="none" stroke="#CDB4AF" stroke-width="1.6" stroke-linecap="round" d="M-9,-19 Q0,-15.5 9,-19 M-8,-14 Q0,-11 8,-14"/></g></g><g class="tm-h r"><path fill="#EB9A78" d="M-40,70 C-44,20 -30,-8 -6,-10 C10,-11 20,4 16,24 L10,70 Z"/><g class="tm-m"><path fill="#FFB08E" d="M-16,8 C-17,-12 -13,-28 -13,-38 C-13,-57 13,-57 13,-38 C13,-28 17,-12 16,8 C10,16 -10,16 -16,8 Z"/><path fill="#FFE0D2" d="M-8.5,-40 C-8.5,-51 8.5,-51 8.5,-40 L8.5,-35 C8.5,-30 -8.5,-30 -8.5,-35 Z"/><path fill="none" stroke="#D98A68" stroke-width="1.6" stroke-linecap="round" d="M-9,-19 Q0,-15.5 9,-19 M-8,-14 Q0,-11 8,-14"/></g></g></svg><p class="tm-big">Let’s make your body <b>earn this Watch.</b></p><p>Scroll with both thumbs, one after the other, like a treadmill.</p><button type="button">Got it</button>';
      stg.appendChild(tip);tip.querySelector("button").addEventListener("click",shut);
    }
    function fit(){ /* the progress line: a velvet line that travels round the frame, clockwise from the top left */
      if(!ring)return;var w=cv.offsetWidth+8,h=cv.offsetHeight+8;if(!w)return;
      ringSvg.setAttribute("width",w);ringSvg.setAttribute("height",h);
      ring.forEach(function(q){q.setAttribute("x",1);q.setAttribute("y",1);q.setAttribute("width",w-2);q.setAttribute("height",h-2);q.setAttribute("rx",4)});
      ringLen=ring[0].getTotalLength();ring.forEach(function(q){q.style.strokeDasharray=ringLen});ringAt=-1;draw();
    }
    addEventListener("scroll",onScroll,{passive:true});addEventListener("resize",function(){jIn=jOut=-1;fit();onScroll()});addEventListener("load",fit);face();fit();onScroll();if(window.ResizeObserver)new ResizeObserver(function(){fit()}).observe(cv);
  }

  var TR=window.__cell?window.__TR:0;
  scene({id:"lead",out:TR,src:"img/closing/bite/",n:578,fps:15,px:9,cap:9.7,hint:1,sound:"img/closing/bite-sound.mp4"});
  scene({id:"fin",head:TR,src:"img/closing/feel/",n:446,fps:15,px:11,last:1,fill:1,tail:.1,punch:[25.85,28.8],sound:"img/closing/feel-sound.mp4",subs:[
    [4.7,6.4,"How can it move before I touch it?"],[6.7,9.4,"From your point of view, you caught it."],
    [9.7,12,"But from the bullet’s point of view, you dropped it."],[12.1,13.5,"But cause comes before effect."],
    [13.8,16.2,"No. That’s just the way we see time."],[17.1,18.2,"What about free will?"],
    [18.7,20.8,"That bullet wouldn’t have moved if you hadn’t put your hand there."],
    [21,23.6,"Either way we run the <b>tape</b>, you made it happen."]]});

  /* the guess under the opening scene */
  var q=R.querySelector("#lead .q"),inp=q.querySelector("input"),ok=["ratatouille","ratatouile","ratatoulle"];
  function norm(v){return v.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[^a-z0-9 ]/g,"").replace(/^the /,"").trim()}
  q.addEventListener("submit",function(e){
    e.preventDefault();var g=norm(inp.value);if(!g)return;
    var hit=ok.some(function(a){return g===a||(g.length>4&&a.indexOf(g)===0)||g.indexOf(a)===0});
    if(hit){q.classList.add("done");inp.blur()}else{q.classList.remove("no");void q.offsetWidth;q.classList.add("no")}
  });
})();

})();
