/* Scenapse SpliceCast: the I side of a Splice cassette, as the Couch (APP-55, BE-25).
   When a Splice Watch ends everyone is seated on one couch, and each phone is its owner's cassette and mic.
   You hold question blocks about the others, never the ones about you. On your turn you pull a block down into
   your cassette and hold the cassette to ask it; the one it is for holds theirs to answer, and the answer drops
   into the Script. ChitChat is the same couch with no questions. Your own Reel sits in the cassette's window:
   a question asked to you lights its scene, your words send Introspect's own waves round the Spoken reel.
   Words are transcribed on the phone (its recognizer in the app, Web Speech on a desktop); audio never leaves.
   Takes over ScenapseIntro.mount for a real Splice Watch (shared/live.js) or whenever the page has ?splice=ID.
   Server: GET /api/splices/{id}/cast, POST .../turns, POST .../turns/{id}/answer, POST /api/watches/{id}/introspect/end.
   Needs shared/reelmini.js, shared/introspect.js; the cassette is a still from shared/cassette3d.js. */
(function (W) {
"use strict";
var D = document, RM = matchMedia("(prefers-reduced-motion:reduce)");
var SR = W.SpeechRecognition || W.webkitSpeechRecognition || null;
var POLL = 2500, HOLD = 200, SHORT = 450;
var CHEV = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>';
var CSS = [
".sco{position:fixed;inset:0;z-index:900;display:none;justify-content:center;font-family:var(--body,'Instrument Sans',system-ui,sans-serif);-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;",
" --g:#130102;--wash:linear-gradient(#7A1422 0px,rgba(122,20,34,.55) 120px,rgba(122,20,34,0) 380px);--veil:linear-gradient(180deg,rgba(19,1,2,.6) 0,rgba(19,1,2,.4) 24%,rgba(19,1,2,.5) 100%);--cd:linear-gradient(135deg,#42101B,#3B1611);--raise:#260B0C;--tile:#321112;--chp:#4C1A20;--fg:#F3E3E0;--mu:rgba(243,227,224,.7);--hd:#FFB08E;--win:#271415;--wi:#F3E3E0;--wh:#FFB08E;--wm:rgba(243,227,224,.7);--wc:#4C1A20;--wsb:#F3E3E0;--wst:#2A0A10;--seat:#260B0C;--seati:#F3E3E0;--tkb:#F3E3E0;--tki:#2A0A10;",
" background:var(--g);color:var(--fg)}",
":root.lights .sco{--g:#FAF1EB;--wash:none;--veil:rgba(250,241,235,.62);--cd:#FFFFFF;--raise:#FFFFFF;--tile:#F1E2DA;--chp:#F1E2DA;--fg:#2A0A10;--mu:#6E4A43;--hd:#7A1422;--win:#E8D5CA;--wi:#2A0A10;--wh:#7A1422;--wm:#6E4A43;--wc:#FFFFFF;--wsb:#7A1422;--wst:#FFF4F1;--seat:#FAF1EB;--seati:#2A0A10;--tkb:#2A0A10;--tki:#FAF1EB}\n:root.lights .sco-couch ellipse{opacity:.14}",
".sco.on{display:flex}",
":root.lights .sco-sw i{background:#D8C2B8}:root.lights .sco-sw i::after{background:#FFFFFF}:root.lights .sco-sw[aria-checked=true] i{background:#7A1422}",
".sco button{font:inherit;border:0;margin:0;cursor:pointer;-webkit-tap-highlight-color:transparent}.sco button:active{transform:scale(.97)}",
".sco input{font:inherit;border:0;outline:0}.sco ::-webkit-scrollbar{display:none}",
".sco-in{position:relative;width:100%;max-width:430px;height:100%;box-sizing:border-box;overflow:hidden;isolation:isolate;display:flex;flex-direction:column;padding:calc(var(--sai-top,env(safe-area-inset-top,0px)) + 16px) 16px calc(env(safe-area-inset-bottom,0px) + 16px);background:var(--wash),var(--g)}",
".sco-pb{position:absolute;z-index:-1;left:0;right:0;top:0;height:min(58%,500px);overflow:hidden;pointer-events:none;-webkit-mask-image:linear-gradient(#000 0,#000 34%,transparent 100%);mask-image:linear-gradient(#000 0,#000 34%,transparent 100%)}",
".sco-pb i{position:absolute;inset:0;display:block}.sco-pb .f{background:center 80%/135% auto no-repeat;filter:blur(4.5px) saturate(1.08);transform:scale(1.06)}.sco-pb .s{background:var(--veil)}",
".sco-top{flex:none;display:flex;align-items:center;justify-content:space-between;height:48px}",
".sco-back{display:flex;align-items:center;gap:8px;height:48px;padding:0 8px 0 0;background:none;color:var(--fg);font-size:16px;font-weight:500}",
".sco-top span{display:flex;align-items:center;gap:8px}",
".sco-sw,.sco-done{display:flex;align-items:center;gap:8px;height:40px;padding:0 16px;border-radius:99px;background:var(--raise);color:var(--fg);font-size:16px;font-weight:600}",
".sco-sw{padding-right:8px}.sco-sw i{position:relative;flex:none;width:36px;height:20px;border-radius:99px;background:var(--chp);transition:background .2s}",
".sco-sw i::after{content:'';position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:#F3E3E0;transition:transform .25s cubic-bezier(.3,1.4,.5,1)}",
".sco-sw[aria-checked=true] i{background:#7A1422}.sco-sw[aria-checked=true] i::after{transform:translateX(16px)}",
".sco-couch{position:relative;flex:none;height:var(--ch,156px);margin-top:16px}.sco-couch svg{position:absolute;left:0;top:0;width:100%;height:100%;display:block}",
".sco-seats{position:absolute;left:9.1%;right:8.5%;top:0;height:100%;display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr)}",
".sco-seat{position:relative;display:flex;flex-direction:column;align-items:center}.sco-seat b{margin-top:calc(var(--ch,156px)*.218)}",
".sco-cu{position:absolute;left:0;right:0;top:calc(var(--ch,156px)*.615);height:calc(var(--ch,156px)*.193);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px}",
".sco-seat b{width:var(--ds,52px);height:var(--ds,52px);border-radius:50%;display:grid;place-items:center;font:700 22px/1 var(--display,'Bagnard Sans',sans-serif);background:var(--seat);color:var(--seati);transition:background .25s,color .25s,transform .35s cubic-bezier(.3,1.4,.5,1),opacity .25s}",
".sco-seat.turn b{background:#FFB08E;color:#2A0A10;transform:translateY(-6px) scale(1.1)}.sco-seat.sco-tk b{background:var(--tkb);color:var(--tki);animation:scop 1.1s ease-in-out infinite}.sco-seat.away b{opacity:.45}",
".sco-seat small{height:16px;font-size:13px;line-height:16px;font-weight:600;color:#F3E3E0;white-space:nowrap}",
".sco-seat u{display:flex;gap:4px;text-decoration:none}.sco-seat u i{width:6px;height:6px;border-radius:50%;background:#7A1422;transition:background .3s}.sco-seat u i.on{background:#F3E3E0}",
".sco.tight .sco-cu{gap:1px}.sco.tight .sco-seat small{height:14px;line-height:14px}",
".sco-mid{flex:1;min-height:0;margin:8px -16px 0;position:relative;z-index:5;display:flex;flex-direction:column;justify-content:center}",
".sco-track{display:flex;gap:8px;padding-left:var(--bl,56px);transition:transform .3s cubic-bezier(.2,.8,.2,1)}.sco-track.snap{transition:none}",
".sco-q{flex:0 0 var(--bw,272px);width:var(--bw,272px);height:var(--bh,122px);min-width:0;box-sizing:border-box;touch-action:none;display:flex;flex-direction:column;gap:4px;align-items:stretch;text-align:left;padding:8px 16px;border-radius:8px;background:var(--cd);color:var(--fg);position:relative;transition:transform .3s cubic-bezier(.2,.8,.2,1),opacity .2s}",
".sco-q.drag{transition:none;z-index:3}.sco-q.off{opacity:.5}",
".sco-q em,.sco-wl{flex:none;font-style:normal;font-size:13px;line-height:16px;font-weight:600;color:var(--hd);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
".sco-q span{flex:1;min-height:0;display:flex;align-items:center;font-size:16px;line-height:22px;font-weight:600;overflow:hidden}.sco-q.sm span,.sco-wt.sm{font-size:13px;line-height:16px}",
".sco-q.own{flex-direction:row;align-items:center;justify-content:center;gap:8px;font-size:16px;font-weight:600}",
".sco-chat{flex:1;min-height:0;margin-top:8px;overflow-y:auto;display:none;flex-direction:column;gap:16px;padding:8px 0}",
".sco.chat .sco-chat{display:flex}.sco.chat .sco-mid{display:none}",
".sco-chat p{margin:auto;font-size:16px;color:var(--mu);text-align:center}",
".sco-cl{display:flex;gap:8px;align-items:flex-start}.sco-cl b,.sco-av{flex:none;width:28px;height:28px;border-radius:50%;display:grid;place-items:center;font-weight:700;font-size:13px;background:var(--chp);color:var(--fg)}",
".sco-cl.me b{background:var(--tkb);color:var(--tki)}.sco-cl span{font:400 16px/24px var(--mono,'Courier Prime',monospace);padding-top:2px;-webkit-user-select:text;user-select:text}",
".sco-shade{position:absolute;inset:0;z-index:29;pointer-events:none;background:var(--g);opacity:0;transition:opacity .3s}.sco.mic .sco-shade{opacity:.86}",
".sco-cas{touch-action:none;position:relative;flex:none;margin-top:16px;height:var(--cash,224px);color:var(--wi);transition:transform .45s cubic-bezier(.2,.85,.2,1);outline:0}",
".sco.mic .sco-cas{z-index:30;transform:var(--mict)}",
".sco-bk,.sco-reel,.sco-wn{position:absolute;left:var(--wl);right:var(--wr);top:var(--wt);bottom:var(--wb);border-radius:8px}",
".sco-bk{z-index:1;background:var(--win)}",
".sco-reel{z-index:2;overflow:hidden;pointer-events:none;display:grid;place-items:center;transition:opacity .3s}.sco-reel svg{display:block;width:90%;height:auto;color:var(--wi)}",
".sco-reel svg.dim>*:not(.in-wv):not(style){opacity:.28}",
".sco-fr{position:absolute;z-index:8;pointer-events:none;inset:0;width:100%;height:100%;display:block}",
".sco-fr.plain{box-sizing:border-box;border-radius:16px;background:linear-gradient(135deg,var(--sh,#7A1422),#3B1611);-webkit-mask:linear-gradient(#000,#000) top/100% var(--wt) no-repeat,linear-gradient(#000,#000) bottom/100% var(--wb) no-repeat,linear-gradient(#000,#000) left/var(--wl) 100% no-repeat,linear-gradient(#000,#000) right/var(--wr) 100% no-repeat;mask:linear-gradient(#000,#000) top/100% var(--wt) no-repeat,linear-gradient(#000,#000) bottom/100% var(--wb) no-repeat,linear-gradient(#000,#000) left/var(--wl) 100% no-repeat,linear-gradient(#000,#000) right/var(--wr) 100% no-repeat}",
".sco-wn{z-index:9;box-sizing:border-box;padding:8px 16px;display:flex;flex-direction:column;gap:4px;overflow:hidden}",
".sco-wl{color:var(--wh)}.sco-wb{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;gap:8px}",
".sco-wt{font-size:16px;line-height:22px;font-weight:600;color:var(--wi);overflow:hidden}.sco-wt.soft{font-weight:500;color:var(--wm)}.sco-wt.sco-cr{font-family:var(--mono,'Courier Prime',monospace);font-weight:400}",
".sco-wv{display:none;align-items:center;gap:4px;height:16px;color:var(--wh)}.sco-wv.on{display:flex}.sco-wv i{display:block;width:4px;height:100%;border-radius:2px;background:currentColor;animation:scow .9s ease-in-out infinite}",
".sco-wv i:nth-child(2){animation-delay:-.6s}.sco-wv i:nth-child(3){animation-delay:-.3s}.sco-wv i:nth-child(4){animation-delay:-.75s}.sco-wv i:nth-child(5){animation-delay:-.15s}",
".sco-ppl{display:none;gap:8px}.sco-ppl.on{display:flex}.sco-ppl button{width:48px;height:48px;border-radius:50%;font-weight:700;font-size:16px;background:var(--wc);color:var(--wi)}.sco-ppl button[aria-pressed=true]{background:var(--wsb);color:var(--wst)}",
".sco-inp{display:none;flex:none;height:48px;min-width:0;box-sizing:border-box;padding:0 16px;border-radius:99px;background:var(--wc);color:var(--wi);font-size:16px;-webkit-user-select:text;user-select:text}.sco-inp.on{display:block}",
".sco-foot{flex:none;margin-top:8px;height:24px;display:grid;place-items:center;font-size:13px;line-height:16px;color:var(--mu);text-align:center;white-space:nowrap}",
".sco-micov{position:absolute;z-index:31;pointer-events:none;box-sizing:border-box;display:flex;flex-direction:column;gap:8px;padding:16px;color:var(--wi);opacity:0;transition:opacity .15s}",
".sco.mic .sco-micov{opacity:1;transition:opacity .3s .25s}",
".sco.mic .sco-wn{visibility:hidden}",
".sco-micov em{flex:none;font-style:normal;font-size:13px;line-height:16px;font-weight:600;color:var(--wh)}.sco-micov span{flex:1;min-height:0;display:flex;align-items:center;font-size:22px;line-height:28px;font-weight:600;overflow:hidden}.sco-micov span.sco-cr{font-family:var(--mono,'Courier Prime',monospace);font-weight:400}",
".sco-micov .sco-wv{display:flex;flex:none;align-self:center;height:36px}",
".sco-drop{position:absolute;z-index:5;pointer-events:none;overflow:hidden;display:none}.sco-drop.on{display:block}",
".sco-drop div{box-sizing:border-box;width:100%;height:var(--bh,122px);display:flex;flex-direction:column;gap:4px;padding:8px 16px;border-radius:8px;background:var(--cd);color:var(--fg);animation:scoin .3s both}",
".sco-drop.fall div{animation:scofall .55s cubic-bezier(.5,0,.9,.6) both}",
".sco-drop span{flex:1;min-height:0;display:flex;align-items:center;font:400 16px/22px var(--mono,'Courier Prime',monospace);overflow:hidden}",
".sco-script{position:relative;z-index:6;flex:none;margin-top:8px;height:48px;display:flex;align-items:center;justify-content:center;gap:8px;border-radius:99px;background:var(--tile);color:var(--fg);font-size:16px;font-weight:600}",
".sco-script.bump{animation:scobump .4s}.sco-script i{font-style:normal;color:var(--mu)}",
".sco-sheet{position:absolute;left:0;right:0;top:80px;bottom:0;z-index:15;box-sizing:border-box;padding:16px 16px calc(env(safe-area-inset-bottom,0px) + 16px);border-radius:16px 16px 0 0;background:var(--tile);display:flex;flex-direction:column;gap:16px;transform:translateY(105%);transition:transform .32s cubic-bezier(.2,.8,.2,1);visibility:hidden}",
".sco.script .sco-sheet{transform:none;visibility:visible}",
".sco-sh{flex:none;display:flex;align-items:center;justify-content:space-between;height:48px}.sco-sh h2,.sco-dn h2{margin:0;font:600 22px/1.2 var(--display,'Bagnard Sans',sans-serif)}",
".sco-rnd{width:48px;height:48px;border-radius:50%;display:grid;place-items:center;background:var(--chp);color:var(--fg)}",
".sco-list{flex:1;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:8px}.sco-list>p{margin:auto;font-size:16px;color:var(--mu);text-align:center}",
".sco-ln{flex:none;display:flex;flex-direction:column;align-items:center;gap:4px;padding:16px;border-radius:16px;background:var(--cd);color:var(--fg);text-align:center}",
".sco-ln>b{font-size:16px;font-weight:700}.sco-ln>i{font-style:normal;font-size:13px;color:var(--mu)}.sco-ln>span{max-width:26ch;font:400 16px/24px var(--mono,'Courier Prime',monospace)}",
".sco-lq{align-self:stretch;display:none;align-items:center;gap:8px;margin-bottom:8px;text-align:left;font-size:13px;line-height:16px;font-weight:600}.sco-ln[aria-expanded=true] .sco-lq{display:flex}.sco-lq svg{flex:none}",
".sco-dn{position:absolute;inset:0;z-index:20;box-sizing:border-box;padding:calc(var(--sai-top,env(safe-area-inset-top,0px)) + 16px) 16px calc(env(safe-area-inset-bottom,0px) + 16px);background:var(--g);display:none;flex-direction:column;gap:16px}",
".sco.done .sco-dn{display:flex}.sco-dh{display:flex;align-items:center;gap:8px;height:48px;flex:none}.sco-dn h2{font-size:30px}",
".sco-dk{flex:none;font-size:13px;font-weight:600;color:var(--hd)}.sco-dk:empty{display:none}",
".sco-w{display:flex;flex-direction:column;gap:4px;padding:16px;border-radius:16px;background:var(--cd)}.sco-w i{font-style:normal;font-size:13px;color:var(--mu)}.sco-w span{font:400 16px/24px var(--mono,'Courier Prime',monospace)}",
".sco-none{flex:1;display:flex;flex-direction:column;gap:8px;align-items:center;justify-content:center;text-align:center}.sco-none b{font:600 22px/1.2 var(--display,'Bagnard Sans',sans-serif)}.sco-none i{font-style:normal;font-size:13px;color:var(--mu)}",
".sco-opts{flex:none;display:flex;flex-direction:column;gap:8px}",
".sco-opt{display:flex;flex-direction:column;gap:4px;align-items:flex-start;text-align:left;padding:16px;border-radius:16px;background:var(--cd);color:var(--fg)}.sco-opt b{font-size:17px;font-weight:600}.sco-opt i{font-style:normal;font-size:13px;color:var(--mu)}",
".sco-opt.main{background:#C8283E;color:#FFF4F1}.sco-opt.main i{color:#FFF4F1}.sco-opts>small{font-size:13px;color:var(--mu);text-align:center;padding:4px 0}",
".sco-wait{margin:0;text-align:center;font:400 15px/1.45 var(--body);color:var(--mut)}",
"@keyframes scow{0%,100%{transform:scaleY(.25)}50%{transform:scaleY(1)}}@keyframes scop{0%,100%{transform:scale(1)}50%{transform:scale(1.08)}}",
"@keyframes scoin{from{opacity:0}to{opacity:1}}@keyframes scofall{from{transform:translateY(0)}to{transform:translateY(var(--dd,240px))}}@keyframes scobump{0%,100%{transform:none}45%{transform:scale(1.04)}}",
"@media (prefers-reduced-motion:reduce){.sco *{animation:none!important;transition:none!important}}"
].join("\n");
function css() { if (D.getElementById("sco-css")) return; var s = D.createElement("style"); s.id = "sco-css"; s.textContent = CSS; D.head.appendChild(s); }
function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
function letter(n) { return String(n || "?").trim().charAt(0).toUpperCase(); }
function buzz(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} }

/* which Splice this cassette belongs to: a real Splice Watch, or the app's ?splice=ID */
function spliceFor(id) {
 var q = location.search.match(/[?&]splice=(\d+)/);
 if (q) return +q[1];
 var L = W.ScenapseLive, r = L && L.rec ? L.rec(id) : null;
 return r && r.live && r.live.splice ? r.live.splice : null;
}

/* one recognizer turn: hold to listen, let go to stop; resolves with the words it heard */
function listen(onPart) {
 var r = new SR(), heard = "", done, p = new Promise(function (res, rej) { done = { res: res, rej: rej }; });
 r.lang = D.documentElement.lang || "en-US"; r.interimResults = true; r.continuous = true;
 r.onresult = function (e) { var t = ""; for (var i = 0; i < e.results.length; i++) t += e.results[i][0].transcript; heard = t.trim(); if (onPart) onPart(heard); };
 r.onerror = function (e) { if (e && (e.error === "not-allowed" || e.error === "service-not-allowed")) done.rej(new Error("The mic is off for this page.")); };
 r.onend = function () { done.res(heard); };
 try { r.start(); } catch (e) { done.rej(e); }
 return { stop: function () { try { r.stop(); } catch (e) { done.res(heard); } return p; }, p: p };
}

/* the couch, drawn for as many seats as the Splice has (two to six) */
function couchSVG(n) {
 var x0 = 32, w = 289, gap = 3, cw = (w - gap * (n - 1)) / n, back = "", seat = "", i, x;
 for (i = 0; i < n; i++) { x = (x0 + i * (cw + gap)).toFixed(1); back += '<rect x="' + x + '" y="6" width="' + cw.toFixed(1) + '" height="104" rx="16" fill="url(#scob)"/>'; seat += '<rect x="' + x + '" y="96" width="' + cw.toFixed(1) + '" height="30" rx="11" fill="url(#scos)"/>'; }
 return '<svg aria-hidden="true" viewBox="0 0 352 156" preserveAspectRatio="none"><defs>' +
  '<linearGradient id="scob" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7A1422"/><stop offset="1" stop-color="#5E0F1B"/></linearGradient>' +
  '<linearGradient id="scos" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#701221"/><stop offset="1" stop-color="#560D18"/></linearGradient>' +
  '<linearGradient id="scoa" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6A111F"/><stop offset="1" stop-color="#480A14"/></linearGradient>' +
  '<clipPath id="scoc"><path d="M30 126V42Q30 22 54 19Q176 4 298 19Q322 22 322 42V126Z"/></clipPath></defs>' +
  '<ellipse cx="176" cy="150" rx="156" ry="5" fill="#000" opacity=".3"/><path d="M34 138h12l-2 14h-8zM306 138h12l-2 14h-8z" fill="#2A0A10"/>' +
  '<path d="M30 126V42Q30 22 54 19Q176 4 298 19Q322 22 322 42V126Z" fill="#480A14"/><g clip-path="url(#scoc)">' + back + '</g>' +
  '<rect x="22" y="120" width="308" height="22" rx="8" fill="#480A14"/>' + seat +
  '<rect x="2" y="58" width="38" height="86" rx="19" fill="url(#scoa)"/><rect x="312" y="58" width="38" height="86" rx="19" fill="url(#scoa)"/>' +
  '<circle cx="21" cy="77" r="13" fill="#560D18"/><circle cx="331" cy="77" r="13" fill="#560D18"/></svg>';
}

/* this film's own cassette, as a still from the cassette engine: opened on side A, the side letter and the two
   foot marks left off (the Couch prints its own words in the window), and the window cut clear so blocks and
   the Reel sit behind its rim. Resolves {canvas, win:{l,t,r,b} as shares of the picture}. */
function shell() {
 var S3 = W.Scenapse3D, o = W.__scOpts;
 if (!S3 || !S3.snapshot || !o) return Promise.reject(new Error("no engine"));
 var lab = o.label || {}, base = { film: o.film, shell: o.shell, shellOn: o.shellOn, blend: o.blend, lights: D.documentElement.classList.contains("lights"), face: "a", width: 1056, height: 704, quads: true };
 function img(u) { return new Promise(function (res, rej) { var im = new Image(); im.onload = function () { res(im); }; im.onerror = rej; im.src = u; }); }
 return S3.snapshot(Object.assign({}, base, { label: { title: lab.title || "", a: { side: " ", name: "", line: "" }, b: lab.b } })).then(function (A) {
  return S3.snapshot(Object.assign({}, base, { label: {}, blank: true })).then(function (B) {
   return Promise.all([img(A.url), img(B.url)]).then(function (im) {
    var q = A.quads, xs = function (k) { return q[k].map(function (p) { return p[0]; }); }, ys = function (k) { return q[k].map(function (p) { return p[1]; }); };
    var mn = function (a) { return Math.min.apply(null, a); }, mx = function (a) { return Math.max.apply(null, a); };
    var wn = { x0: mn(xs("window")), x1: mx(xs("window")), y0: mn(ys("window")), y1: mx(ys("window")) }, bd = { x0: mn(xs("band")), x1: mx(xs("band")), y0: mn(ys("band")), y1: mx(ys("band")) }, fd = { x0: mn(xs("field")), x1: mx(xs("field")), y0: mn(ys("field")), y1: mx(ys("field")) };
    var c = D.createElement("canvas"); c.width = A.width; c.height = A.height; var x = c.getContext("2d");
    x.drawImage(im[0], 0, 0);
    var cut = function (sx, sy, sw, sh) { sx = Math.round(sx); sy = Math.round(sy); sw = Math.round(sw); sh = Math.round(sh); x.clearRect(sx, sy, sw, sh); x.drawImage(im[1], sx, sy, sw, sh, sx, sy, sw, sh); };
    cut(bd.x1 - (bd.x1 - bd.x0) * .16, fd.y0, (bd.x1 - bd.x0) * .16 + (fd.x1 - bd.x1), wn.y0 - 8 - fd.y0);          /* the side letter's rule */
    cut(fd.x0, wn.y1 + 6, fd.x1 - fd.x0, fd.y1 - wn.y1 - 6);                                     /* Scenapse, Side A */
    var r = (wn.y1 - wn.y0) * .09, a = wn.x0 + 2, b = wn.y0 + 2, e = wn.x1 - 2, f = wn.y1 - 2;
    x.globalCompositeOperation = "destination-out"; x.beginPath(); x.moveTo(a + r, b); x.arcTo(e, b, e, f, r); x.arcTo(e, f, a, f, r); x.arcTo(a, f, a, b, r); x.arcTo(a, b, e, b, r); x.closePath(); x.fill();
    x.globalCompositeOperation = "source-over";
    /* crop to the cassette itself */
    var px = x.getImageData(0, 0, c.width, c.height).data, my = Math.round((wn.y0 + wn.y1) / 2), mxx = Math.round(wn.x0 - 12), L0 = 0, R0 = c.width - 1, T0 = 0, B0 = c.height - 1;
    while (L0 < c.width && px[(my * c.width + L0) * 4 + 3] < 128) L0++;
    while (R0 > 0 && px[(my * c.width + R0) * 4 + 3] < 128) R0--;
    while (T0 < c.height && px[(T0 * c.width + mxx) * 4 + 3] < 128) T0++;
    while (B0 > 0 && px[(B0 * c.width + mxx) * 4 + 3] < 128) B0--;
    var o2 = D.createElement("canvas"); o2.width = R0 - L0 + 1; o2.height = B0 - T0 + 1; o2.getContext("2d").drawImage(c, L0, T0, o2.width, o2.height, 0, 0, o2.width, o2.height);
    return { canvas: o2, win: { l: (wn.x0 - L0) / o2.width, r: (R0 - wn.x1) / o2.width, t: (wn.y0 - T0) / o2.height, b: (B0 - wn.y1) / o2.height } };
   });
  });
 });
}

function mount(o, sid, solo) {
 css();
 var host = o.host, L = W.ScenapseLive, RMi = W.ReelMini;
 var nil = { chapter: function () {} };
 if (!host) return nil;
 host.innerHTML = '<p class="sco-wait">Getting the couch ready.</p>';
 if (!L || !L.api) { host.innerHTML = '<p class="sco-wait">Sign in to Scenapse on this device to SpliceCast.</p>'; return nil; }

 var S = { c: null, active: false, open: false, built: false, timer: 0, chat: false, phase: "idle", mode: "q", held: null, ownTo: null, draft: "", typing: false,
  idx: 0, drop: null, seen: null, hint: "", script: false, done: false, chosen: "", openLn: {}, busy: false, rec: null, t0: 0, sent: {} };
 var learn = {}; try { learn = JSON.parse(localStorage.getItem("scenapse-couch") || "{}"); } catch (e) {}
 function learned(k) { if (learn[k]) return; learn[k] = 1; try { localStorage.setItem("scenapse-couch", JSON.stringify(learn)); } catch (e) {} }
 var el = {}, timers = [], WVS = null, reelKey = "", geo = null;
 function later(fn, ms) { var t = setTimeout(fn, ms); timers.push(t); return t; }
 function $(s) { return el.root.querySelector(s); }

 /* ----- data ----- */
 function me() { return S.c ? S.c.you : null; }
 function members() { return (S.c && S.c.members) || []; }
 function mates() { return members().filter(function (m) { return !m.you; }); }
 function nameOf(id) { var m = members().filter(function (x) { return x.viewer_id === id; })[0]; return m ? letter(m.name) : "?"; }
 function incoming() { return S.c && S.c.incoming && S.c.incoming.filter(function (t) { return !S.sent[t.id]; })[0] || null; }
 function waiting() { return S.c && S.c.waiting && S.c.waiting[0] || null; }
 function myTurn() { return !!S.c && S.c.turn === me(); }
 function deck() { return ((S.c && S.c.cards) || []).filter(function (c) { return !(S.held && S.held.id === c.id) && !S.sent["c" + c.id]; }); }
 function film() { try { return RMi && RMi.film ? RMi.film(o.id) : null; } catch (e) { return null; } }
 function tOf(at_s) { var F = film(); return at_s == null || !F || !F.min ? null : Math.max(0, Math.min(1, at_s / 60 / F.min)); }

 function pull() {
  clearTimeout(S.timer);
  return L.api("/api/splices/" + sid + "/cast").then(function (c) {
   var was = S.c; S.c = c;
   if (!c.open) { host.innerHTML = '<p class="sco-wait">SpliceCast opens when the film ends.</p>'; show(false); S.timer = setTimeout(pull, 10000); return; }
   if (!S.open) { S.open = true; host.innerHTML = '<p class="sco-wait">SpliceCast is open on the couch.</p>'; }
   fresh(was); if (S.active) { show(true); paint(); S.timer = setTimeout(pull, POLL); }
  }, function (e) {
   if (!S.c) host.innerHTML = '<p class="sco-wait">' + esc(e && e.status === 404 ? "This Splice is no longer here." : e && e.status === 403 ? "You are not on this Splice." : "SpliceCast could not reach Scenapse. Try again in a moment.") + "</p>";
   if (S.active) S.timer = setTimeout(pull, POLL * 2);
  });
 }
 /* what is new since the last read: an answer to a question I asked comes out of my cassette and drops into the Script */
 function fresh(was) {
  var ts = S.c.turns || [];
  if (!S.seen) { S.seen = {}; ts.forEach(function (t) { S.seen[t.id] = 1; }); return; }
  ts.forEach(function (t) {
   if (S.seen[t.id]) return; S.seen[t.id] = 1;
   if (t.kind === "q" && t.asker.viewer_id === me() && t.answerer.viewer_id !== me()) dropIn(nameOf(t.answerer.viewer_id), t.answer, false);
  });
  if (S.phase === "waiting" && !waiting()) S.phase = "idle";
 }

 /* ----- the layer ----- */
 function build() {
  if (S.built) return; S.built = true;
  var r = D.createElement("div"); r.className = "sco"; r.setAttribute("role", "region"); r.setAttribute("aria-label", "SpliceCast");
  r.innerHTML = '<div class="sco-in"><div class="sco-pb" aria-hidden="true"><i class="f"></i><i class="s"></i></div>' +
   '<div class="sco-top"><button type="button" class="sco-back" aria-label="Back">' + CHEV + '<b style="font-weight:500"></b></button><span>' +
   '<button type="button" class="sco-sw" role="switch" aria-checked="false">ChitChat<i aria-hidden="true"></i></button><button type="button" class="sco-done">Done</button></span></div>' +
   '<div class="sco-couch"></div>' +
   '<div class="sco-mid"><div class="sco-track"></div></div><div class="sco-chat" aria-live="polite"></div>' +
   '<div class="sco-shade" aria-hidden="true"></div>' +
   '<div class="sco-cas" tabindex="0" role="button" aria-label="Your cassette. Hold to speak"><div class="sco-bk" aria-hidden="true"></div><div class="sco-reel" aria-hidden="true"></div>' +
   '<div class="sco-wn"><span class="sco-wl"></span><div class="sco-wb"><span class="sco-wt"></span><span class="sco-wv" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>' +
   '<div class="sco-ppl" role="group" aria-label="Who answers"></div><input class="sco-inp" type="text" maxlength="600"></div></div></div>' +
   '<div class="sco-foot" aria-live="polite"></div>' +
   '<div class="sco-micov" aria-live="polite"><em></em><span></span><span class="sco-wv" aria-hidden="true" style="flex:none"><i></i><i></i><i></i><i></i><i></i></span></div>' +
   '<div class="sco-drop" aria-live="polite"><div><em class="sco-wl" style="color:var(--hd)"></em><span></span></div></div>' +
   '<button type="button" class="sco-script"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg>Script<i></i></button>' +
   '<div class="sco-sheet" aria-hidden="true"><div class="sco-sh"><h2>Script</h2><button type="button" class="sco-rnd sco-shx" aria-label="Close the script"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></button></div><div class="sco-list"></div></div>' +
   '<div class="sco-dn"><div class="sco-dh"><button type="button" class="sco-rnd sco-dnx" aria-label="Back to the couch">' + CHEV + '</button><h2>Your words</h2></div><span class="sco-dk"></span><div class="sco-list sco-mine"></div><div class="sco-opts"></div></div></div>';
  D.body.appendChild(r); el.root = r;
  ["in", "track", "chat", "cas", "reel", "wn", "wl", "wt", "ppl", "inp", "foot", "micov", "drop", "script", "couch", "mid", "sw", "opts", "mine", "dk"].forEach(function (k) { el[k] = $(".sco-" + k); });
  el.wv = el.wn.querySelector(".sco-wv"); el.list = $(".sco-sheet .sco-list");
  var bk = D.getElementById("back"), bl = bk && bk.querySelector("span");
  $(".sco-back b").textContent = bl ? bl.textContent : "Back";
  $(".sco-back").onclick = function () { if (bk) bk.click(); else history.back(); };
  el.sw.onclick = function () { S.chat = !S.chat; if (S.phase !== "waiting") { putBack(true); S.phase = "idle"; S.typing = false; S.draft = ""; } S.hint = ""; paint(); };
  $(".sco-done").onclick = function () { S.done = true; S.script = false; S.chosen = ""; paint(); };
  $(".sco-dnx").onclick = function () { S.done = false; paint(); };
  el.script.onclick = function () { S.script = true; paint(); };
  $(".sco-shx").onclick = function () { S.script = false; paint(); };
  el.list.onclick = function (e) { var b = e.target.closest(".sco-ln"); if (!b || !b.dataset.q) return; S.openLn[b.dataset.id] = !S.openLn[b.dataset.id]; b.setAttribute("aria-expanded", !!S.openLn[b.dataset.id]); };
  el.opts.onclick = function (e) { var b = e.target.closest("button"); if (b) choose(b.dataset.k); };
  el.ppl.onclick = function (e) { var b = e.target.closest("button"); if (!b) return; e.stopPropagation(); S.ownTo = +b.dataset.v; paint(); };
  el.ppl.addEventListener("pointerdown", function (e) { e.stopPropagation(); });
  el.inp.addEventListener("pointerdown", function (e) { e.stopPropagation(); });
  el.inp.addEventListener("input", function () { S.draft = el.inp.value; S.hint = ""; if (S.mode === "q" && WVS) WVS.words(S.draft); foot(); });
  el.inp.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); send(); } });
  el.track.addEventListener("pointerdown", trackDown);
  el.cas.addEventListener("pointerdown", casDown);
  el.cas.addEventListener("contextmenu", function (e) { e.preventDefault(); });
  el.cas.addEventListener("keydown", function (e) { if (e.target === el.inp) return; if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); holdDown(); } else if (e.key === "ArrowDown") { e.preventDefault(); swipeDown(); } else if (e.key === "ArrowUp") { e.preventDefault(); swipeUp(); } else if (e.key === "t") tapCas(); });
  el.cas.addEventListener("keyup", function (e) { if (e.target === el.inp) return; if (e.key === " " || e.key === "Enter") holdUp(); });
  addEventListener("resize", function () { if (S.active) { measure(); paint(); } });
  var rc = L.rec ? L.rec(o.id) : null, p = rc && rc.p;
  if (p) $(".sco-pb .f").style.backgroundImage = 'url("' + String(p).replace(/"/g, "%22") + '")'; else $(".sco-pb").style.display = "none";
  /* the cassette: this film's own, from the engine; a plain shell in its colour where there is no WebGL */
  var plain = D.createElement("div"); plain.className = "sco-fr plain"; plain.setAttribute("aria-hidden", "true"); plain.style.setProperty("--sh", (W.__scOpts && W.__scOpts.shell) || "#7A1422");
  el.cas.insertBefore(plain, el.wn); setWin({ l: .135, r: .135, t: .228, b: .259 }, 964 / 615);
  shell().then(function (s) {
   s.canvas.className = "sco-fr"; s.canvas.setAttribute("role", "img"); s.canvas.setAttribute("aria-label", ((W.__scOpts && W.__scOpts.label && W.__scOpts.label.title) || "Your") + " cassette, opened");
   el.cas.replaceChild(s.canvas, plain); setWin(s.win, s.canvas.width / s.canvas.height); measure(); paint();
  }, function () {});
  if (W.ScenapseIntro && W.ScenapseIntro.waves) WVS = W.ScenapseIntro.waves({ svg: function () { var sv = el.reel.querySelector("svg"); return sv && sv.isConnected ? sv : null; }, on: function () { return S.active; } });
 }
 var win = null, ar = 964 / 615;
 function setWin(w, a) { win = w; ar = a; ["l", "r", "t", "b"].forEach(function (k) { el.cas.style.setProperty("--w" + k, (w[k] * 100).toFixed(2) + "%"); }); }
 /* every size comes from the layer's own box, so the block is exactly the window it lowers into */
 function measure() {
  var Wd = el.in.clientWidth, H = el.in.clientHeight, cw = Wd - 32, ch = cw / ar, bw = cw * (1 - win.l - win.r), bh = ch * (1 - win.t - win.b);
  var cs = getComputedStyle(el.in), pt = parseFloat(cs.paddingTop) || 16, pb = parseFloat(cs.paddingBottom) || 16;
  var couch = Math.max(92, Math.min(156 * cw / 352, H - pt - pb - 48 - 16 - 8 - (bh + 16) - 16 - ch - 8 - 24 - 8 - 48));
  el.root.style.setProperty("--cash", ch.toFixed(1) + "px"); el.root.style.setProperty("--bw", bw.toFixed(1) + "px"); el.root.style.setProperty("--bh", bh.toFixed(1) + "px");
  el.root.style.setProperty("--bl", (16 + cw * win.l).toFixed(1) + "px"); el.root.style.setProperty("--ch", couch.toFixed(1) + "px");
  el.root.style.setProperty("--ds", Math.max(32, Math.min(52, couch * .34, (cw * .82) / Math.max(2, members().length) - 8)).toFixed(0) + "px");
  el.root.classList.toggle("tight", couch < 140);
  /* the cassette as a mic: turned upright and grown to the screen's width */
  var top = el.cas.offsetTop, sc = Math.min(Wd / ch, (H - 32) / cw), cy = top + ch / 2;
  el.root.style.setProperty("--mict", "translateY(" + (H / 2 - cy).toFixed(1) + "px) rotate(90deg) scale(" + sc.toFixed(3) + ")");
  var mw = bh * sc, mh = bw * sc, off = ((win.b - win.t) * ch / 2) * sc;      /* the window is not centred on the cassette: turned, that offset runs sideways */
  el.micov.style.cssText = "width:" + mw.toFixed(1) + "px;height:" + mh.toFixed(1) + "px;left:" + (Wd / 2 - mw / 2 + off).toFixed(1) + "px;top:" + (H / 2 - mh / 2 + ((win.l - win.r) * cw / 2) * sc).toFixed(1) + "px";
  var wt = top + ch * win.t, sb = el.script.offsetTop;
  el.drop.style.cssText = "left:" + (16 + cw * win.l).toFixed(1) + "px;top:" + wt.toFixed(1) + "px;width:" + bw.toFixed(1) + "px;height:" + (sb + 48 - wt).toFixed(1) + "px";
  el.root.style.setProperty("--dd", (sb + 48 - wt).toFixed(1) + "px");
  geo = { bw: bw, bh: bh, cw: cw, pull: wt - el.mid.offsetTop - (el.mid.clientHeight - bh) / 2 };
 }
 function show(on) {
  if (on) build();
  if (!el.root) return;
  if (on === el.root.classList.contains("on")) return;
  el.root.classList.toggle("on", on); D.documentElement.style.overflow = on ? "hidden" : "";
  if (on) { measure(); reel(true); }
 }

 /* ----- the Reel in the window: mine only ----- */
 function reel(force) {
  if (!RMi || !RMi.svg || !film()) { el.reel.innerHTML = ""; return; }
  var inc = incoming(), lit = inc ? tOf(inc.at_s) : null;
  var quotes = ((S.c && S.c.turns) || []).filter(function (t) { return t.answerer.viewer_id === me() && t.kind === "q" && tOf(t.at_s) != null && !(S.hold && S.hold[t.id]); }).map(function (t) { return { t: tOf(t.at_s), q: t.answer }; });
  var lit0 = D.documentElement.classList.contains("lights"), key = String(lit) + "|" + quotes.length + "|" + lit0;
  if (!force && key === reelKey && el.reel.firstChild) return; reelKey = key;
  try {
   el.reel.innerHTML = RMi.svg({ film: o.id, kind: "single", focus: "both", frame: "reels", theme: lit0 ? undefined : "dark", px: 272, quotes: quotes.length ? quotes : undefined, lit: lit == null ? undefined : [Math.max(0, lit - .035), Math.min(1, lit + .035)] });
   var sv = el.reel.querySelector("svg"); if (sv) { if (!lit0) sv.classList.add("on-dark"); sv.removeAttribute("width"); sv.removeAttribute("height"); }
  } catch (e) { el.reel.innerHTML = ""; }
 }

 /* ----- painting ----- */
 function fit(node, text) { node.textContent = text; node.classList.remove("sm"); var box = node.tagName === "SPAN" && node.parentNode.classList.contains("sco-q") ? node : node; if (box.scrollHeight > box.clientHeight + 1) node.classList.add("sm"); }
 function seats() {
  var ms = members(), w = waiting(), key = ms.map(function (m) { return m.viewer_id; }).join(",");
  if (el.couch.dataset.k !== key) { el.couch.dataset.k = key; el.couch.innerHTML = couchSVG(Math.max(2, Math.min(6, ms.length))) + '<div class="sco-seats">' + ms.map(function (m) { return '<div class="sco-seat" data-v="' + m.viewer_id + '"><b>' + esc(letter(m.name)) + '</b><span class="sco-cu"><small></small><u role="img"><i></i><i></i><i></i></u></span></div>'; }).join("") + "</div>"; }
  ms.forEach(function (m) {
   var s = el.couch.querySelector('[data-v="' + m.viewer_id + '"]'); if (!s) return;
   var away = !m.here && !m.you, talk = (m.you && (S.phase === "listening" || S.phase === "asking")) || (w && w.answerer.viewer_id === m.viewer_id && !away), turn = !S.chat && S.c.turn === m.viewer_id && !away;
   s.className = "sco-seat" + (away ? " away" : talk ? " sco-tk" : turn ? " turn" : "");
   s.querySelector("small").textContent = away ? "away" : talk ? (m.you ? "You" : "talking") : turn ? (m.you ? "Your turn" : "asking") : m.you ? "You" : "";
   var n = Math.min(3, m.answers || 0), u = s.querySelector("u"); u.setAttribute("aria-label", n + " answered"); [].forEach.call(u.children, function (i, k) { i.className = k < n ? "on" : ""; });
  });
 }
 function blocks() {
  var dk = deck(), key = dk.map(function (c) { return c.id; }).join(",") + "|" + mates().length;
  if (el.track.dataset.k !== key) {
   el.track.dataset.k = key;
   el.track.innerHTML = dk.map(function (c) { return '<button type="button" class="sco-q" data-id="' + c.id + '" aria-label="' + esc("For " + letter(c.about.name) + ". " + c.text + ". Pull down to load") + '"><em>For ' + esc(letter(c.about.name)) + "</em><span></span></button>"; }).join("") +
    (mates().length ? '<button type="button" class="sco-q own" data-own="1"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>Ask your own</button>' : "");
   dk.forEach(function (c) { var b = el.track.querySelector('[data-id="' + c.id + '"] span'); if (b) fit(b, c.text); });
  }
  var n = el.track.children.length; S.idx = Math.max(0, Math.min(S.idx, n - 1));
  if (!S.drag) el.track.style.transform = "translateX(" + (-(S.idx * (geo.bw + 8)) + (S.slide || 0)).toFixed(1) + "px)";
  var can = myTurn() && S.phase === "idle";
  [].forEach.call(el.track.children, function (b, i) { b.classList.toggle("off", !can || i !== S.idx); });
 }
 function chatList() {
  var ts = ((S.c && S.c.turns) || []).filter(function (t) { return t.kind === "chat"; }), key = ts.length + "";
  if (el.chat.dataset.k === key) return; el.chat.dataset.k = key;
  el.chat.innerHTML = ts.length ? ts.map(function (t) { return '<div class="sco-cl' + (t.asker.viewer_id === me() ? " me" : "") + '"><b>' + esc(letter(t.asker.name)) + "</b><span>" + esc(t.answer) + "</span></div>"; }).join("") : "<p>Say anything about the film</p>";
  el.chat.scrollTop = el.chat.scrollHeight;
 }
 function scriptList() {
  var ts = (S.c && S.c.turns) || [];
  el.script.querySelector("i").textContent = (S.shown != null ? Math.min(S.shown, ts.length) : ts.length) || "";
  var key = ts.map(function (t) { return t.id; }).join(",");
  if (el.list.dataset.k !== key) {
   el.list.dataset.k = key;
   el.list.innerHTML = ts.length ? ts.map(function (t) {
    var who = letter(t.answerer.name), by = letter(t.asker.name), q = t.kind === "q";
    return '<button type="button" class="sco-ln" data-id="' + t.id + '"' + (q ? ' data-q="1" aria-expanded="' + !!S.openLn[t.id] + '"' : "") + ">" +
     (q ? '<span class="sco-lq"><b class="sco-av">' + esc(by) + '</b><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg><b class="sco-av">' + esc(who) + "</b><span>" + esc(t.question) + "</span></span>" : "") +
     "<b>" + esc(who) + "</b><i>" + esc(q ? "(asked by " + (t.asker.viewer_id === me() ? "you" : by) + ")" : "(ChitChat)") + "</i><span>" + esc(t.answer) + "</span></button>";
   }).join("") : "<p>Nothing said yet</p>";
  }
  var mine = ts.filter(function (t) { return t.answerer.viewer_id === me(); });
  el.dk.textContent = mine.length ? mine.length + (mine.length === 1 ? " thing you said in SpliceCast" : " things you said in SpliceCast") : "";
  el.mine.innerHTML = mine.length ? mine.map(function (t) { return '<div class="sco-w"><i>' + esc(t.kind === "q" ? "Asked by " + letter(t.asker.name) : "ChitChat") + "</i><span>" + esc(t.answer) + "</span></div>"; }).join("") : '<div class="sco-none"><b>Nothing to carry over</b><i>You have not answered yet</i></div>';
  var rc = L.rec ? L.rec(o.id) : null, need = !rc || rc.need === "introspect", opt = function (k, t, s, main) { return '<button type="button" class="sco-opt' + (main ? " main" : "") + '" data-k="' + k + '"><b>' + t + "</b><i>" + s + "</i></button>"; };
  el.opts.innerHTML = S.chosen ? '<div class="sco-w"><b style="font:600 22px/1.2 var(--display,\'Bagnard Sans\',sans-serif)">' + esc(S.chosen) + "</b></div>"
   : !need ? opt("back", "Back to the couch", "Your Introspect is already in", true)
   : !mine.length ? opt("back", "Back to the couch", "Answer a question first", true) + opt("solo", "Introspect on my own", "Five questions, just you")
   : opt("carry", "Use these as my Introspect", "Your REelVIEW starts now", true) + opt("solo", "Introspect on my own", "Five questions, just you") + "<small>Questions wait on your cassette</small>";
 }
 function windowText() {
  var p = S.phase, inc = incoming(), w = waiting(), label = "", text = "", cls = "", wave = false, ppl = false, input = false;
  if (S.drag && S.drag.pull) { /* a block is on its way down: the window stays clear */ }
  else if (S.drop && !S.drop.fall) { }
  else if (p === "held" || p === "asking") { label = "For " + letter(S.held.about.name); text = S.held.text; }
  else if (p === "own") { label = "Ask your own"; ppl = true; if (S.typing) input = true; }
  else if (p === "listening") { label = S.mode === "own" ? "Asking " + nameOf(S.ownTo) : "Listening to you"; text = S.draft || "\u2026"; cls = "sco-cr"; }
  else if (p === "review") { label = S.mode === "own" ? "Ask " + nameOf(S.ownTo) : "Your words"; if (S.typing) input = true; else { text = S.draft; cls = "sco-cr"; } }
  else if (w && !S.chat) { var away = !members().filter(function (m) { return m.viewer_id === w.answerer.viewer_id; })[0].here; label = away ? "Sent to " + nameOf(w.answerer.viewer_id) : nameOf(w.answerer.viewer_id) + " is answering"; text = w.question; cls = "soft"; wave = !away; }
  else if (inc && !S.chat) { label = nameOf(inc.asker.viewer_id) + " asks you"; text = inc.question; }
  el.wl.textContent = label; fit(el.wt, text); el.wt.className = "sco-wt" + (cls ? " " + cls : "") + (el.wt.classList.contains("sm") ? " sm" : ""); el.wt.style.display = text ? "" : "none";
  el.wv.classList.toggle("on", wave); el.ppl.classList.toggle("on", ppl); el.inp.classList.toggle("on", input);
  if (ppl) { var ms = mates(); if (S.ownTo == null || !ms.some(function (m) { return m.viewer_id === S.ownTo; })) S.ownTo = ms[0] ? ms[0].viewer_id : null;
   var k = ms.map(function (m) { return m.viewer_id; }).join(",") + "|" + S.ownTo; if (el.ppl.dataset.k !== k) { el.ppl.dataset.k = k; el.ppl.innerHTML = ms.map(function (m) { return '<button type="button" data-v="' + m.viewer_id + '" aria-pressed="' + (m.viewer_id === S.ownTo) + '" aria-label="Ask ' + esc(letter(m.name)) + '">' + esc(letter(m.name)) + "</button>"; }).join(""); } }
  if (input) { el.inp.placeholder = S.mode === "own" || p === "own" ? "Your question" : "Your words"; el.inp.setAttribute("aria-label", el.inp.placeholder); if (el.inp.value !== S.draft) el.inp.value = S.draft; if (D.activeElement !== el.inp) try { el.inp.focus({ preventScroll: true }); } catch (e) {} }
  /* the Reel is whole at rest, a quiet backdrop behind words, and dims behind my own answer so its waves read */
  var mineNow = (p === "listening" || p === "review") && S.mode === "q", sv = el.reel.querySelector("svg");
  if (sv) sv.classList.toggle("dim", mineNow);
  el.reel.style.opacity = mineNow ? 1 : p === "listening" || p === "asking" ? .3 : label || (S.drop && !S.drop.fall) ? .14 : inc && !S.chat ? .3 : 1;
  var mic = p === "listening" || p === "asking"; el.root.classList.toggle("mic", mic);
  if (mic) { $(".sco-micov em").textContent = p === "asking" ? "Asking " + letter(S.held.about.name) : label; var ms2 = $(".sco-micov span"); ms2.textContent = p === "asking" ? S.held.text : S.draft || "\u2026"; ms2.className = p === "asking" ? "" : "sco-cr"; }
 }
 function foot() {
  var p = S.phase, f = "", inc = incoming(), w = waiting(), chatIdle = S.chat && p === "idle";
  if (S.drop) f = S.drop.landed ? "Saved to script" : (S.drop.who === "You" ? "You answered" : S.drop.who + " answered");
  else if (S.hint) f = S.hint;
  else if (p === "held") f = !learn.hold ? "Hold the cassette to ask" : !learn.up ? "Swipe up to put it back" : "";
  else if (p === "own") f = S.typing ? "Swipe down to send" : !SR ? "Tap the cassette to type it" : "Hold the cassette to ask";
  else if (p === "review") f = !learn.down ? "Swipe down to send" : !learn.up ? "Swipe up to redo" : "";
  else if (chatIdle) f = !SR ? "Tap the cassette to type" : !learn.hold ? "Hold the cassette to talk" : !learn.tap ? "Tap it to type instead" : "";
  else if (p === "idle" && w) f = !members().filter(function (m) { return m.viewer_id === w.answerer.viewer_id; })[0].here ? "It waits on " + nameOf(w.answerer.viewer_id) + "\u2019s cassette" : nameOf(w.answerer.viewer_id) + " holds their cassette";
  else if (p === "idle" && inc) f = !SR ? "Tap the cassette to type" : !learn.hold ? "Hold the cassette to answer" : !learn.tap ? "Tap it to type instead" : "";
  else if (p === "idle" && myTurn()) f = learn.pull ? "" : deck().length ? "Pull a question down" : "Ask your own";
  else if (p === "idle" && S.c && S.c.turn != null) f = nameOf(S.c.turn) + " is next to ask";
  el.foot.textContent = f;
 }
 function paint() {
  if (!el.root || !S.c || !S.c.open) return;
  if (!geo) measure();
  el.root.classList.toggle("chat", S.chat); el.sw.setAttribute("aria-checked", S.chat);
  el.root.classList.toggle("script", S.script); $(".sco-sheet").setAttribute("aria-hidden", !S.script);
  el.root.classList.toggle("done", S.done);
  seats(); blocks(); chatList(); scriptList(); reel(); windowText(); foot();
 }

 /* ----- an answer shows in the window, then drops into the Script ----- */
 function dropIn(who, text, quick) {
  var d = S.drop = { who: who, text: text, fall: false, landed: false };
  S.shown = Math.max(0, ((S.c && S.c.turns) || []).length - 1);
  el.drop.className = "sco-drop on"; el.drop.querySelector("em").textContent = who === "You" ? "You said" : who + " said"; el.drop.querySelector("span").textContent = text;
  later(function () { if (S.drop !== d) return; d.fall = true; el.drop.className = "sco-drop on fall"; paint(); }, quick ? 500 : 2200);
  later(function () { if (S.drop !== d) return; d.landed = true; S.shown = null; buzz(10); el.script.classList.remove("bump"); void el.script.offsetWidth; el.script.classList.add("bump"); paint(); }, quick ? 1050 : 2750);
  later(function () { if (S.drop !== d) return; S.drop = null; el.drop.className = "sco-drop"; paint(); }, quick ? 1500 : 3200);
 }

 /* ----- question blocks: swipe sideways to browse, pull the front one down to load it ----- */
 function trackDown(e) {
  var b = e.target.closest(".sco-q"); if (!b || S.drag || (e.button != null && e.button !== 0)) return;
  var i = [].indexOf.call(el.track.children, b), x0 = e.clientX, y0 = e.clientY, d = S.drag = { b: b, i: i, pull: false, side: false }, own = !!b.dataset.own;
  var can = myTurn() && S.phase === "idle" && i === S.idx;
  function move(ev) {
   var dx = ev.clientX - x0, dy = ev.clientY - y0;
   if (!d.pull && !d.side) { if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) { d.side = true; el.track.classList.add("snap"); } else if (dy > 10 && can && !own) { d.pull = true; b.classList.add("drag"); windowText(); } }
   if (d.side) el.track.style.transform = "translateX(" + (-(S.idx * (geo.bw + 8)) + dx).toFixed(1) + "px)";
   if (d.pull) { d.dy = Math.max(0, Math.min(geo.pull, dy)); b.style.transform = "translateY(" + d.dy.toFixed(1) + "px)"; }
  }
  function up(ev) {
   removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up);
   var dx = ev.clientX - x0, dy = ev.clientY - y0; S.drag = null; el.track.classList.remove("snap"); b.classList.remove("drag");
   if (d.side) { if (dx < -40) S.idx++; else if (dx > 40) S.idx--; paint(); return; }
   if (d.pull) { if (d.dy > geo.pull * .4) { load(b); return; } b.style.transform = ""; paint(); return; }
   /* a tap */
   if (i !== S.idx) { S.idx = i; paint(); return; }
   if (!myTurn()) { S.hint = S.c.turn != null ? nameOf(S.c.turn) + " is next to ask" : ""; paint(); return; }
   if (S.phase !== "idle") return;
   if (own) { startOwn(); return; }
   load(b);
  }
  addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", up);
 }
 function load(b) {
  var c = deck().filter(function (x) { return String(x.id) === b.dataset.id; })[0]; if (!c) { b.style.transform = ""; return; }
  buzz(12); learned("pull"); b.style.transform = "translateY(" + geo.pull.toFixed(1) + "px)";
  later(function () { S.held = c; S.phase = "held"; S.hint = ""; el.track.classList.add("snap"); paint(); void el.track.offsetWidth; el.track.classList.remove("snap"); }, RM.matches ? 0 : 280);
 }
 function putBack(quiet) { if (S.held) { S.held = null; if (!quiet) { S.phase = "idle"; S.hint = ""; el.track.dataset.k = ""; paint(); } else el.track.dataset.k = ""; } }
 function startOwn() { S.phase = "own"; S.mode = "own"; S.draft = ""; S.typing = !SR; S.hint = ""; paint(); }

 /* ----- the cassette: hold to speak, swipe down to send, swipe up to put back or redo, tap to type ----- */
 function casDown(e) {
  if (e.button != null && e.button !== 0) return;
  if (S.script || S.done) return;
  var x0 = e.clientX, y0 = e.clientY, held = false, moved = false;
  var t = setTimeout(function () { held = true; holdDown(); }, HOLD);
  function move(ev) { if (held || moved) return; var dy = ev.clientY - y0; if (Math.abs(dy) > 12 || Math.abs(ev.clientX - x0) > 12) { moved = true; clearTimeout(t); if (Math.abs(dy) > Math.abs(ev.clientX - x0)) { if (dy < 0) swipeUp(); else swipeDown(); } } }
  function up() { removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); clearTimeout(t); if (held) holdUp(); else if (!moved) tapCas(); }
  addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", up);
  if (e.target !== el.inp) e.preventDefault();
 }
 function swipeUp() {
  if (S.phase === "held") { learned("up"); putBack(); }
  else if (S.phase === "review") { learned("up"); S.draft = ""; S.typing = false; S.phase = S.mode === "own" ? "own" : "idle"; S.hint = ""; paint(); }
  else if (S.phase === "own") { S.phase = "idle"; S.typing = false; S.draft = ""; paint(); }
 }
 function swipeDown() { if (S.phase === "review" || (S.phase === "own" && S.typing)) { learned("down"); send(); } }
 function tapCas() {
  var p = S.phase;
  if (p === "review" && !S.typing) { learned("tap"); S.typing = true; paint(); return; }
  if (p === "own" && !S.typing) { S.typing = true; paint(); return; }
  if (p === "idle" && ((S.chat) || (incoming() && !waiting()))) { learned("tap"); S.mode = S.chat ? "chat" : "q"; S.phase = "review"; S.typing = true; S.draft = ""; S.hint = ""; paint(); return; }
  if (p === "held") { S.hint = "Hold the cassette to ask"; paint(); }
 }
 function holdDown() {
  var p = S.phase; if (p === "listening" || p === "asking" || S.busy) return;
  if (p === "review" || (p === "own" && S.typing)) return;
  var mode = p === "held" ? "ask" : p === "own" ? "own" : S.chat ? "chat" : incoming() && !waiting() ? "q" : "";
  if (!mode) return;
  if (mode === "own" && S.ownTo == null) return;
  S.t0 = Date.now(); buzz(18); S.hint = "";
  if (mode === "ask") { S.phase = "asking"; paint(); return; }
  if (!SR) { S.mode = mode; S.phase = mode === "own" ? "own" : "review"; S.typing = true; S.draft = ""; paint(); return; }
  S.mode = mode; S.draft = ""; S.phase = "listening"; paint();
  try { S.rec = listen(function (t) { S.draft = t; if (mode === "q" && WVS) WVS.words(t, true); windowText(); }); }
  catch (x) { S.rec = null; S.phase = mode === "own" ? "own" : "review"; S.typing = true; S.hint = "The mic is not available here"; paint(); }
 }
 function holdUp() {
  var p = S.phase; if (p !== "listening" && p !== "asking") return;
  var short = Date.now() - S.t0 < SHORT; if (!short) learned("hold");
  if (p === "asking") { if (short) { S.phase = "held"; S.hint = "Keep holding"; paint(); return; } ask({ card_id: S.held.id }, S.held); return; }
  var r = S.rec; S.rec = null; S.busy = true;
  var end = function (text) {
   S.busy = false; text = (text || S.draft || "").trim();
   if (short || !text) { S.draft = ""; S.phase = S.mode === "own" ? "own" : "idle"; S.hint = short ? "Keep holding" : "Nothing was heard. Hold again, or tap to type"; paint(); return; }
   S.draft = text;
   if (S.mode === "own") { ask({ answerer_id: S.ownTo, question_text: text }); return; }
   S.phase = "review"; S.typing = false; paint();
  };
  if (!r) { end(""); return; }
  r.stop().then(end, function (x) { S.busy = false; S.phase = S.mode === "own" ? "own" : "review"; S.typing = true; S.hint = x && x.message ? x.message : "Type it instead"; paint(); });
  S.phase = "review"; S.typing = false; paint();
 }
 function fail(e) { S.busy = false; S.hint = e && e.status === 409 ? "It is not your turn now" : "That did not send. Try again"; paint(); }
 /* my question goes out: the block leaves my list, and the next one slides in from the right */
 function ask(j, card) {
  if (S.busy) return; S.busy = true;
  L.api("/api/splices/" + sid + "/turns", { json: j }).then(function () {
   S.busy = false; if (card) S.sent["c" + card.id] = 1; S.held = null; S.phase = "idle"; S.draft = ""; S.typing = false; S.hint = "";
   el.track.dataset.k = ""; S.slide = geo.bw + 8; el.track.classList.add("snap"); paint(); void el.track.offsetWidth; el.track.classList.remove("snap"); S.slide = 0; blocks();
   return pull();
  }, function (e) { S.phase = card ? "held" : "own"; fail(e); if (e && e.status === 409) pull(); });
 }
 function send() {
  var text = (S.typing ? el.inp.value : S.draft).trim(), inc = incoming();
  if (!text) { S.hint = "Nothing to send yet"; paint(); return; }
  if (S.mode === "own" || S.phase === "own") { if (S.ownTo == null) return; ask({ answerer_id: S.ownTo, question_text: text }); return; }
  if (S.busy) return; S.busy = true;
  var j = { answer_text: text }; if (S.t0 && !S.typing) { j.started_ms = S.t0; j.ended_ms = Date.now(); }
  var chat = S.mode === "chat", p = chat ? L.api("/api/splices/" + sid + "/turns", { json: Object.assign({ chat: true }, j) }) : inc ? L.api("/api/splices/" + sid + "/turns/" + inc.id + "/answer", { json: j }) : Promise.reject(new Error("gone"));
  p.then(function (t) {
   S.busy = false; S.phase = "idle"; S.draft = ""; S.typing = false; S.hint = ""; el.inp.value = ""; try { el.inp.blur(); } catch (e) {}
   if (!chat) {
    S.sent[inc.id] = 1; if (S.seen) S.seen[t.id] = 1;
    /* as in the Introspect: a fuller set of waves for the answer as sent, and the words are on the Reel once they have run */
    var n = Math.min(6, Math.ceil(text.split(/\s+/).length / 4)); S.hold = S.hold || {}; S.hold[t.id] = 1;
    if (WVS) WVS.sent(text);
    later(function () { delete S.hold[t.id]; reel(); }, RM.matches || !WVS ? 0 : 150 + (n - 1) * 620 + 3900);
    S.c.turns = (S.c.turns || []).concat([t]); dropIn("You", text, true);
   } else if (S.seen) S.seen[t.id] = 1;
   paint(); return pull();
  }, fail);
 }

 /* ----- Done: carry my words over as my Introspect, or Introspect on my own ----- */
 function choose(k) {
  if (k === "back") { S.done = false; paint(); return; }
  if (k === "solo") { close(); if (solo) solo(); return; }
  if (k === "carry") {
   if (S.busy || !S.c.watch_id) return; S.busy = true;
   L.api("/api/watches/" + S.c.watch_id + "/introspect/end", { json: {} }).then(function () {
    S.busy = false; S.chosen = "REelVIEW on its way"; paint();
    later(function () { close(); try { if (L.refresh) L.refresh(); } catch (e) {} if (o.done) o.done(); }, 1400);
   }, function () { S.busy = false; S.hint = ""; S.chosen = ""; el.dk.textContent = "That did not go through. Try again"; });
  }
 }
 function close() { S.active = false; S.done = false; clearTimeout(S.timer); show(false); }

 pull();
 return {
  chapter: function (k) {
   var on = k === "i"; if (on === S.active) return; S.active = on;
   if (on) { if (S.c && S.c.open) { show(true); paint(); } pull(); } else { clearTimeout(S.timer); if (S.rec) { try { S.rec.stop(); } catch (e) {} S.rec = null; } show(false); }
  },
  dispose: function () { clearTimeout(S.timer); timers.forEach(clearTimeout); if (el.root) el.root.remove(); D.documentElement.style.overflow = ""; }
 };
}

/* take over the I side of a Splice cassette */
function hook() {
 var I = W.ScenapseIntro; if (!I || I.__scx) return;
 var M = I.mount;
 I.mount = function (o) { var sid = o && spliceFor(o.id), a = arguments; return sid ? mount(o, sid, function () { var x = M.apply(I, a); try { if (x && x.chapter) x.chapter("i"); } catch (e) {} }) : M.apply(I, a); };
 I.__scx = 1;
}
hook();
W.ScenapseSpliceCast = { mount: mount, spliceFor: spliceFor };
})(window);
