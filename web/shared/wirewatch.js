/* Scenapse live Watch: the window that opens from the Room when a film starts.
   It is a blank cassette. W (the Watch) is printed on its label, the holders turn, and the left reel, the Unspoken,
   is drawn on the film clock from what the phone and the watch read. No words are generated while the film plays.
   ScenapseWatch.open(filmId, {from: element})   .show()   .hide()   .state()
   Needs shared/reelmini.js (geometry and the film's body data) and shared/watches.js (the store). */
(function (root) {
"use strict";
var D = document, RM = matchMedia("(prefers-reduced-motion:reduce)");
var G = root.ReelMini && root.ReelMini.geo, WS = root.ScenapseWatches;
if (!G || !WS) return;
var f1 = function (v) { return v.toFixed(1); };
var IC = {
 phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/></svg>',
 watch: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6.5" y="6.5" width="11" height="11" rx="3"/><path d="M9 6.5l.7-4h4.6l.7 4M9 17.5l.7 4h4.6l.7-4M12 10v2.2l1.5 1"/></svg>',
 buds: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 4a3.5 3.5 0 0 0 0 7h1.5v8.5"/><path d="M16 4a3.5 3.5 0 0 1 0 7h-1.5v8.5"/></svg>',
 screen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="11.5" rx="2"/><path d="M2 20h20"/></svg>',
 when: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
 where: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s6.5-5.6 6.5-11a6.5 6.5 0 0 0-13 0C5.5 15.4 12 21 12 21z"/><circle cx="12" cy="10" r="2.4"/></svg>',
 x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
 flip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5"/></svg>',
 down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>'
};
var CSS = [
".ww{position:fixed;inset:0;z-index:300;display:grid;place-items:center;overflow:auto;padding:68px 12px 20px;--ink:#2A0A10;--paper:#F8EEE8;--paper2:#F0DDD3;--red:#B01E34;--un:#FFB08E;--win:#2A1317;--gd:rgba(243,227,224,.17);--hub:rgba(243,227,224,.62);--on:#F3E3E0;--onm:rgba(243,227,224,.72);--well:rgba(8,3,4,.34);--foot:rgba(0,0,0,.4)}",
".ww[hidden]{display:none}",
":root.lights .ww{--un:#B5481F;--win:#EDD8CE;--gd:rgba(42,10,16,.17);--hub:rgba(42,10,16,.5);--on:#2A0A10;--onm:#6E4A43;--well:rgba(122,20,34,.07);--foot:rgba(122,20,34,.09);--paper:#FFF9F5;--paper2:#F9EAE2}",
".ww-scrim{position:fixed;inset:0;background:rgba(12,5,6,.78);-webkit-backdrop-filter:blur(16px);backdrop-filter:blur(16px);opacity:0;transition:opacity .4s}",
":root.lights .ww-scrim{background:rgba(238,212,200,.8)}",
".ww.in .ww-scrim{opacity:1}",
/* quiet: while WIREing, once the pointer leaves the window everything dims away and only the WIREing indicator stays */
".ww-cas,.ww-cas>*,.ww-foot,.ww-foot>*,.ww-under,.ww-x{transition:opacity .7s ease,background-color .7s ease,box-shadow .7s ease}",
".ww-scrim{transition:opacity .4s,background-color .7s ease}",
".ww.quiet .ww-scrim{background:rgba(8,3,4,.95)}",
":root.lights .ww.quiet .ww-scrim{background:rgba(240,216,205,.96)}",
".ww.quiet .ww-cas{background:transparent;box-shadow:none}",
":root.lights .ww.quiet .ww-cas{--on:#2A0A10;--onm:#6E4A43;box-shadow:none}",
".ww.quiet .ww-cas>*:not(.ww-foot),.ww.quiet .ww-under,.ww.quiet .ww-x,.ww.quiet .ww-stop{opacity:0;pointer-events:none}",
".ww.quiet .ww-foot{background:transparent;box-shadow:none}",
".ww.quiet .ww-ind{opacity:.82}",
"@media (prefers-reduced-motion:reduce){.ww-cas,.ww-cas>*,.ww-foot,.ww-foot>*,.ww-under,.ww-x,.ww-scrim{transition:none}}",
".ww-stage{position:relative;width:min(1000px,100%,calc((100svh - 420px) * 2.08));min-width:min(100%,340px);display:grid;gap:14px;justify-items:center}",
".ww-cas{position:relative;width:100%;container-type:inline-size;border-radius:min(34px,4.4cqw);padding:min(22px,3.2cqw) min(22px,3.2cqw) 0;color:var(--on);background:linear-gradient(172deg,rgba(255,255,255,.14),transparent 26%,rgba(0,0,0,.2)),var(--sh,var(--c1));box-shadow:inset 0 1px 0 rgba(255,255,255,.18),inset 0 -6px 0 rgba(0,0,0,.4),0 40px 70px -30px rgba(0,0,0,.85);transform-origin:0 0;will-change:transform}",
":root.lights .ww-cas{--on:#F3E3E0;--onm:rgba(243,227,224,.72);--well:rgba(8,3,4,.34);--foot:rgba(0,0,0,.4);box-shadow:inset 0 1px 0 rgba(255,255,255,.22),inset 0 -6px 0 rgba(0,0,0,.28),0 40px 60px -34px rgba(74,11,20,.6)}",
":root.lights .ww-win{--on:#2A0A10;--onm:#6E4A43}",
".ww-scr{position:absolute;width:15px;height:15px;border-radius:50%;background:linear-gradient(135deg,rgba(255,255,255,.4),rgba(0,0,0,.5));box-shadow:inset 0 0 0 1px rgba(0,0,0,.35)}",
".ww-scr::after{content:\"\";position:absolute;inset:44% 18%;background:rgba(0,0,0,.6);transform:rotate(38deg)}",
".ww-scr.a,.ww-scr.b{display:none}.ww-scr.c{left:26px;bottom:26px}.ww-scr.d{right:26px;bottom:26px}",
"@media (max-width:900px){.ww-scr{display:none}}",
".ww-label{position:relative;border-radius:min(18px,2.4cqw);padding:min(18px,2.6cqw) min(20px,2.8cqw) 10px;background:linear-gradient(180deg,var(--paper),var(--paper2));color:var(--ink);box-shadow:inset 0 0 0 1px rgba(42,10,16,.1),0 2px 6px rgba(0,0,0,.35)}",
".ww-head{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;min-width:0}",
".ww-ti{min-width:0}",
".ww-k{display:block;font:700 11px/1 'Space Mono',ui-monospace,monospace;letter-spacing:.18em;text-transform:uppercase;color:var(--red);margin-bottom:6px}",
".ww-t{margin:0;color:var(--ink);font:italic 400 clamp(30px,6cqw,58px)/1 'Instrument Serif',Georgia,serif;letter-spacing:-.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:0 .08em .06em 0}",
".ww-band{flex:none;display:flex;align-items:center;gap:10px}",
".ww-band>b{font:800 clamp(34px,5.4cqw,52px)/.9 'Bricolage Grotesque',system-ui,sans-serif;color:var(--red)}",
".ww-band>i{width:1.5px;align-self:stretch;background:rgba(42,10,16,.55)}",
".ww-band span{display:grid;gap:5px}",
".ww-band strong{font:700 clamp(12px,1.7cqw,16px)/1 'Space Mono',ui-monospace,monospace;letter-spacing:.3em}",
".ww-band em{font:400 clamp(13px,1.7cqw,16px)/1 'Instrument Sans',system-ui,sans-serif;font-style:normal;color:#6E4A43;white-space:nowrap}",
".ww-facts{list-style:none;margin:12px 0 0;padding:10px 0 0;display:flex;flex-wrap:wrap;align-items:center;gap:8px 18px;border-top:1px dashed rgba(42,10,16,.28);font:400 12px/1 'Space Mono',ui-monospace,monospace;letter-spacing:.08em;text-transform:uppercase;color:#4A2A26}",
".ww-facts li{display:inline-flex;align-items:center;gap:7px;white-space:nowrap}",
".ww-facts svg{width:15px;height:15px;flex:none;opacity:.8}",
".ww-mode{padding:3px;border-radius:99px;box-shadow:inset 0 0 0 1px rgba(42,10,16,.3);gap:0!important}",
".ww-mode span{padding:5px 10px;border-radius:99px;color:rgba(42,10,16,.68)}",
".ww-mode span.on{background:var(--ink);color:#F8EEE8;font-weight:700}",
".ww-mode button{font:inherit;letter-spacing:inherit;text-transform:inherit;border:0;background:none;padding:5px 10px;border-radius:99px;color:rgba(42,10,16,.68);cursor:pointer}",".ww-mode button.on{background:var(--ink);color:#F8EEE8;font-weight:700}",
".ww-facts .sc-i{margin-left:-8px}",
".ww-win{position:relative;margin-top:12px;border-radius:min(18px,2.2cqw);background:var(--win);overflow:hidden;box-shadow:inset 0 3px 14px rgba(0,0,0,.6),inset 0 0 0 1px rgba(0,0,0,.4),0 1px 0 rgba(255,255,255,.6)}",
":root.lights .ww-win{box-shadow:inset 0 3px 12px rgba(74,42,38,.3),inset 0 0 0 1px rgba(74,42,38,.22),0 1px 0 #fff}",
".ww-win svg{display:block;width:100%;height:auto}",
".ww-gd{fill:none;stroke:var(--gd);stroke-width:1.4;stroke-linecap:round}",
".ww-gd.r{stroke-dasharray:1 7}",
".ww-hubs path{fill:var(--hub);fill-opacity:.28;stroke:var(--hub);stroke-width:1.2;stroke-linejoin:round}",
".ww-spin{transform-origin:250px 250px;animation:wwspin 5.5s linear infinite;animation-play-state:paused}",
".ww[data-s=live]:not(.paused) .ww-spin{animation-play-state:running}",
"@keyframes wwspin{to{transform:rotate(360deg)}}",
".ww-line{fill:none;stroke:var(--un);stroke-linecap:round;stroke-linejoin:round;opacity:.74;transition:opacity 1.1s}",
".ww[data-s=done] .ww-line{opacity:1}",
".ww-arrow{stroke:var(--un);fill:var(--un)}",
".ww-tip{fill:var(--un)}",
".ww-tip .ring{fill:none;stroke:var(--un);stroke-width:1.6;transform-box:fill-box;transform-origin:center;animation:wwring 1.5s ease-out infinite}",
".ww.paused .ww-tip .ring,.ww:not([data-s=live]) .ww-tip .ring{animation:none;opacity:0}",
".ww:not([data-s=live]) .ww-tip{opacity:0}",
".ww-tip.j .dot{transform-box:fill-box;transform-origin:center;animation:wwjolt .5s ease-out}",
"@keyframes wwring{0%{transform:scale(.5);opacity:.9}100%{transform:scale(2.3);opacity:0}}",
"@keyframes wwjolt{30%{transform:scale(2.1)}}",
".ww-clock{position:absolute;left:50%;bottom:9px;transform:translateX(-50%);font:400 clamp(11px,1.5cqw,13px)/1 'Space Mono',ui-monospace,monospace;letter-spacing:.1em;color:var(--onm);white-space:nowrap;opacity:0;transition:opacity .4s}",
".ww-clock b{font-weight:700;color:var(--on)}",
".ww:not([data-s=ready]) .ww-clock{opacity:1}",
".ww-print{display:flex;justify-content:space-between;margin-top:8px;font:400 10px/1 'Space Mono',ui-monospace,monospace;letter-spacing:.3em;color:rgba(42,10,16,.5)}",
".ww-gad{list-style:none;margin:min(14px,2cqw) 0 0;padding:0;display:flex;gap:10px;flex-wrap:wrap}",
".ww-gad li{flex:1 1 220px;display:flex;align-items:center;gap:12px;min-height:56px;padding:9px 14px;border-radius:16px;background:var(--well);box-shadow:inset 0 0 0 1px rgba(255,255,255,.07)}",
":root.lights .ww-gad li{box-shadow:inset 0 0 0 1px rgba(122,20,34,.1)}",
".ww-gad svg{width:24px;height:24px;flex:none}",
".ww-gad span{display:grid;gap:4px;min-width:0;flex:1}",
".ww-gad b{font:600 15px/1.1 'Bricolage Grotesque',system-ui,sans-serif}",
".ww-gad small{font:400 13px/1.2 'Instrument Sans',system-ui,sans-serif;color:var(--onm)}",
".ww-gad .dot{flex:none;width:10px;height:10px;border-radius:50%;box-shadow:inset 0 0 0 1.5px var(--onm)}",
".ww-gad li.ok .dot{background:var(--un);box-shadow:0 0 0 4px color-mix(in srgb,var(--un) 22%,transparent)}",
".ww-gad li.hero{flex:1.5 1 300px}",
".ww[data-s=ready] .ww-gad li.hero{box-shadow:inset 0 0 0 1.5px var(--un)}",
".ww[data-s=ready] .ww-gad li.hero small{color:var(--on)}",
".ww-foot{position:relative;margin:min(14px,2cqw) auto 0;width:min(100%,640px);min-height:72px;display:flex;align-items:center;justify-content:center;gap:14px;padding:10px 46px;clip-path:polygon(4% 0,96% 0,100% 100%,0 100%);background:var(--foot)}",
".ww-go{display:inline-flex;align-items:center;gap:12px;height:52px;padding:0 30px 0 14px;border:0;border-radius:99px;background:linear-gradient(#DA3550,#C8283E);color:#FFF4F1;font:800 20px/1 'Bricolage Grotesque',system-ui,sans-serif;cursor:pointer;box-shadow:0 10px 22px -10px rgba(200,40,62,.9),inset 0 1px 0 rgba(255,255,255,.3);transition:transform .2s}",
".ww-go:hover{transform:scale(1.04)}",
".ww-go i{width:30px;height:30px;border-radius:50%;background:#FFF4F1;color:#C8283E;display:grid;place-items:center;font-style:normal;font-size:12px;padding-left:2px}",
".ww-ind{display:inline-flex;align-items:center;gap:11px;font:700 17px/1 'Bricolage Grotesque',system-ui,sans-serif;white-space:nowrap}",
".ww-bulbs{display:inline-flex;gap:6px}",
".ww-bulbs i{width:10px;height:10px;border-radius:50%;background:var(--un);opacity:.25}",
".ww[data-s=live]:not(.paused) .ww-bulbs i{animation:wwbulb 1.2s ease-in-out infinite}",
".ww-bulbs i:nth-child(2){animation-delay:.2s!important}.ww-bulbs i:nth-child(3){animation-delay:.4s!important}",
".ww[data-s=done] .ww-bulbs i{opacity:1}",
"@keyframes wwbulb{0%,100%{opacity:.25}40%{opacity:1}}",
".ww-stop{position:absolute;right:46px;top:50%;transform:translateY(-50%);min-height:40px;padding:0 12px;border:0;background:none;color:var(--onm);font:400 12px/1 'Space Mono',ui-monospace,monospace;letter-spacing:.14em;text-transform:uppercase;cursor:pointer;border-radius:99px}",
".ww-stop:hover{color:var(--on);box-shadow:inset 0 0 0 1px var(--onm)}",
".ww-ask{display:inline-flex;align-items:center;gap:8px;font:600 15px/1 'Instrument Sans',system-ui,sans-serif}",
".ww-ask button{height:40px;padding:0 16px;border-radius:99px;border:0;font:600 14px/1 'Instrument Sans',system-ui,sans-serif;cursor:pointer;background:none;color:var(--on);box-shadow:inset 0 0 0 1px var(--onm)}",
".ww-ask button.y{background:var(--on);color:var(--c1);box-shadow:none}",
".ww-ask button.y{color:var(--sh-b,var(--c1))}",
".ww-under{display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap;min-height:40px;color:var(--onm)}",
".ww-under[hidden]{display:none}",
".ww-under .sc-tag{margin-right:4px}",
".ww-under button.r{height:36px;padding:0 14px;border-radius:99px;border:0;background:none;color:var(--on);font:400 12px/1 'Space Mono',ui-monospace,monospace;letter-spacing:.1em;text-transform:uppercase;cursor:pointer;box-shadow:inset 0 0 0 1px var(--gd)}",
".ww-under button.r:hover{box-shadow:inset 0 0 0 1px var(--onm)}",
".ww-x{position:absolute;right:0;top:-48px;width:40px;height:40px;border-radius:50%;border:0;display:grid;place-items:center;background:var(--well);color:var(--on);cursor:pointer;box-shadow:inset 0 0 0 1px var(--gd)}",
".ww-x svg{width:18px;height:18px}",
".ww-x:hover{box-shadow:inset 0 0 0 1px var(--onm)}",
".ww :focus-visible{outline:2px solid var(--on);outline-offset:3px}",
".ww-label :focus-visible{outline-color:var(--ink)}",
"@media (max-width:700px){.ww{padding:64px 8px 16px;place-items:start center}.ww-head{flex-direction:column;align-items:flex-start;gap:10px}.ww-foot{padding:10px 30px;flex-wrap:wrap}.ww-stop{position:static;transform:none}.ww-gad li{flex-basis:100%}.ww-facts{gap:8px 12px}}",
/* ---- phones: the whole screen is the cassette; side A in front, side B on the flip ---- */
".ww-ps,.ww-face{display:none}",
"@media (max-width:640px){",
".ww{display:block;padding:0;overflow:hidden;--sa:var(--sai-top,env(safe-area-inset-top,0px));--sb:var(--sai-bottom,env(safe-area-inset-bottom,0px))}",
".ww-stage{position:fixed;inset:0;width:auto;min-width:0;display:block;perspective:1700px;perspective-origin:50% 45%}",
".ww-cas{position:absolute;inset:0;width:auto;container-type:normal;padding:0;border-radius:0;background:none;box-shadow:none}",
":root.lights .ww-cas{box-shadow:none}",
".ww-card{position:absolute;inset:0;transform-style:preserve-3d;transition:transform .6s cubic-bezier(.45,.05,.2,1)}",
".ww-card.b{transform:rotateY(180deg)}",
".ww-card.nt{transition:none}",
".ww-face{display:flex;flex-direction:column;position:absolute;inset:0;margin:0;padding:calc(var(--sa) + 8px) 0 0;-webkit-backface-visibility:hidden;backface-visibility:hidden;isolation:isolate;overflow:hidden;color:var(--on)}",
".ww-face.wfb{transform:rotateY(180deg)}",
".ww-face::before{content:\"\";position:absolute;inset:0;z-index:-1;background:linear-gradient(172deg,rgba(255,255,255,.14),transparent 26%,rgba(0,0,0,.2)),var(--sh,var(--c1));box-shadow:inset 0 1px 0 rgba(255,255,255,.2),inset 0 0 0 1px rgba(0,0,0,.18);transition:opacity .7s ease}",
".ww-face.wfb::before{background:linear-gradient(188deg,rgba(255,255,255,.1),transparent 30%,rgba(0,0,0,.24)),var(--sh,var(--c1))}",
".ww-ps{display:block;position:absolute;width:15px;height:15px;border-radius:50%;background:linear-gradient(135deg,rgba(255,255,255,.4),rgba(0,0,0,.5));box-shadow:inset 0 0 0 1px rgba(0,0,0,.35);z-index:2}",
".ww-ps::after{content:\"\";position:absolute;inset:44% 18%;background:rgba(0,0,0,.6);transform:rotate(38deg)}",
".ww-ps.tl{left:11px;top:calc(var(--sa) + 23px)}.ww-ps.tr{right:11px;top:calc(var(--sa) + 23px)}.ww-ps.bl{left:11px;bottom:calc(var(--sb) + 18px)}.ww-ps.br{right:11px;bottom:calc(var(--sb) + 18px)}",
".ww-face.wfb .ww-ps{transform:rotate(60deg)}",
".ww-bar{flex:none;display:flex;align-items:center;justify-content:space-between;gap:8px;height:48px;margin:0 34px}",
".ww-side{display:inline-flex;align-items:center;gap:8px;font:400 11px/1 'Space Mono',ui-monospace,monospace;letter-spacing:.3em;color:var(--onm);text-shadow:0 1px 0 rgba(0,0,0,.35)}",
".ww-side b{display:grid;place-items:center;width:34px;height:34px;border-radius:50%;font:800 20px/1 'Bricolage Grotesque',system-ui,sans-serif;letter-spacing:0;color:var(--on);box-shadow:inset 0 0 0 1.5px var(--onm),0 1px 0 rgba(255,255,255,.18)}",
".ww-bar-r{display:inline-flex;align-items:center;gap:8px}",
".ww-fl{display:inline-flex;align-items:center;gap:7px;height:44px;padding:0 15px 0 12px;border:0;border-radius:99px;background:var(--well);color:var(--on);font:700 12px/1 'Space Mono',ui-monospace,monospace;letter-spacing:.18em;cursor:pointer;box-shadow:inset 0 0 0 1px var(--gd)}",
".ww-fl svg{width:18px;height:18px}",
".ww-bar .ww-x{position:static;width:44px;height:44px;flex:none}",
".ww-bar .ww-x svg{width:20px;height:20px}",
".ww-label{flex:1 1 0;min-height:0;display:flex;flex-direction:column;margin:2px 12px 0;padding:14px 16px 12px;border-radius:14px}",
".ww-head{flex:1;min-height:0;display:flex;flex-direction:column;align-items:stretch;gap:0}",
".ww-ti{order:1;flex:none}",
".ww-head::after{content:\"\";order:2;flex:1 1 0;min-height:24px;margin:10px 0 8px;background:repeating-linear-gradient(180deg,transparent 0 27px,rgba(42,10,16,.2) 27px 28px)}",
".ww-band{order:3;align-self:flex-start}",
".ww-k{font-size:12px;margin-bottom:8px}",
".ww-t{white-space:normal;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;line-clamp:3;font-size:clamp(36px,12.4vw,56px);line-height:1.02;padding:0 .08em .1em 0}",
".ww-band>b{font-size:38px}.ww-band strong{font-size:12px}.ww-band em{font-size:13px}",
".ww-win{flex:1 1 auto;max-height:214px;display:flex;align-items:center;margin:12px 12px 0;border-radius:14px;padding-bottom:16px}",".ww-win .ww-svg{width:100%}",
".ww-clock{bottom:7px;font-size:11px}",
".ww-print{flex:none;margin:7px 20px 0;justify-content:center;font-size:11px}.ww-print{color:var(--onm)}.ww-print span:last-child{display:none}",
".ww-foot{flex:none;position:relative;margin:8px 26px 0;width:auto;min-height:calc(112px + var(--sb));padding:12px 56px calc(var(--sb) + 12px);flex-direction:column;justify-content:center;gap:2px;clip-path:polygon(7% 0,93% 0,100% 100%,0 100%)}",
".ww-foot::before{content:\"\";position:absolute;inset:0;pointer-events:none;background:radial-gradient(circle at 30px calc(50% - var(--sb)/2),rgba(0,0,0,.6) 0 8px,rgba(255,255,255,.2) 8.5px 10px,transparent 10.5px),radial-gradient(circle at calc(100% - 30px) calc(50% - var(--sb)/2),rgba(0,0,0,.6) 0 8px,rgba(255,255,255,.2) 8.5px 10px,transparent 10.5px);transition:opacity .7s ease}",
".ww-foot>*{position:relative;z-index:1}",
".ww-go{height:58px;padding:0 32px 0 14px;font-size:22px}.ww-go i{width:32px;height:32px}",
".ww-ind{font-size:19px}",
".ww-stop{position:relative;right:auto;top:auto;transform:none;min-height:44px;min-width:88px;font-size:12px;text-align:center}",
".ww-ask{flex-wrap:wrap;justify-content:center;gap:2px 8px;font-size:15px}.ww-ask>*:first-child{flex-basis:100%;text-align:center}.ww-ask button{height:44px;padding:0 18px}",
".ww-labelb{flex:none;margin:2px 12px 0;padding:12px 16px 4px;border-radius:14px;background:linear-gradient(180deg,var(--paper),var(--paper2));color:var(--ink);box-shadow:inset 0 0 0 1px rgba(42,10,16,.1),0 2px 6px rgba(0,0,0,.35)}",
".ww-labelb .ww-k{margin-bottom:5px}",
".ww-tb{margin:0;font:italic 400 28px/1.05 'Instrument Serif',Georgia,serif;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:0 .08em .12em 0}",
".ww-facts{display:grid;grid-template-columns:1fr auto;align-items:center;gap:0;margin:8px 0 0;padding:0;border-top:1px dashed rgba(42,10,16,.28);font-size:13px;letter-spacing:.06em}",
".ww-facts li{min-height:46px;border-bottom:1px dashed rgba(42,10,16,.2)}.ww-facts li:last-child{border-bottom:0}",
".ww-facts li:not(.ww-mode):not(.ww-fi){grid-column:1/-1}",
".ww-facts li.ww-mode{display:grid;grid-template-columns:1fr 1fr;padding:3px;margin:6px 0;border-bottom:0;min-height:44px}",
".ww-facts li.ww-fi{border-bottom:0;justify-self:end;padding-left:8px}",
".ww-mode button{height:40px;padding:0 12px;border:0;border-radius:99px;background:none;font:400 12px/1 'Space Mono',ui-monospace,monospace;letter-spacing:.08em;text-transform:uppercase;color:rgba(42,10,16,.68);cursor:pointer}",
".ww-mode button.on{background:var(--ink);color:#F8EEE8;font-weight:700}",
".ww-facts .sc-i{margin-left:0}",
".ww-gad{color:var(--on);flex:1 1 0;min-height:0;margin:12px 12px 0;padding:10px;border-radius:14px;background:var(--win);display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:8px;align-items:center;align-content:center;box-shadow:inset 0 3px 14px rgba(0,0,0,.6),inset 0 0 0 1px rgba(0,0,0,.4),0 1px 0 rgba(255,255,255,.6)}",
":root.lights .ww-gad{color:#2A0A10;--on:#2A0A10;--onm:#6E4A43;--well:rgba(122,20,34,.08);box-shadow:inset 0 3px 12px rgba(74,42,38,.3),inset 0 0 0 1px rgba(74,42,38,.22),0 1px 0 #fff}",
".ww-gad li,.ww-gad li.hero{flex:none;flex-direction:column;justify-content:center;text-align:center;gap:10px;min-height:128px;max-height:100%;padding:14px 4px}",
".ww-gad span{flex:none;justify-items:center;gap:5px}",
".ww-gad svg{width:30px;height:30px}",
".ww-gad b{font-size:14px}.ww-gad small{font-size:12px;line-height:1.25}",
".ww-footb{flex:none;position:relative;margin:12px 26px 0;min-height:calc(112px + var(--sb));padding:10px 46px calc(var(--sb) + 12px);display:flex;align-items:center;justify-content:center;background:var(--foot);clip-path:polygon(7% 0,93% 0,100% 100%,0 100%)}",
".ww-footb::before{content:\"\";position:absolute;inset:0;pointer-events:none;background:radial-gradient(circle at 30px calc(50% - var(--sb)/2),rgba(0,0,0,.6) 0 8px,rgba(255,255,255,.2) 8.5px 10px,transparent 10.5px),radial-gradient(circle at calc(100% - 30px) calc(50% - var(--sb)/2),rgba(0,0,0,.6) 0 8px,rgba(255,255,255,.2) 8.5px 10px,transparent 10.5px)}",
".ww-footb>*{position:relative;z-index:1}",
".ww-footb::after{content:\"Scenapse\";position:absolute;left:0;right:0;top:50%;margin-top:calc(var(--sb)/-2 - 6px);text-align:center;font:400 11px/1 'Space Mono',ui-monospace,monospace;letter-spacing:.34em;color:var(--onm);opacity:.7}",
".ww[data-s=live] .ww-footb::after,.ww[data-s=done] .ww-footb::after{display:none}",
".ww-under{display:grid;grid-template-columns:repeat(3,auto);justify-content:center;gap:0 4px;min-height:0;width:100%}",
".ww-under[hidden]{display:none}",
".ww-under .sc-tag{grid-column:1/-1;justify-self:center;margin:0 0 2px}",
".ww-under button.r{height:44px;min-width:44px;padding:0 7px;font-size:11px;letter-spacing:.02em;white-space:nowrap}",".ww[data-s=live] .ww-footb::before{display:none}.ww[data-s=live] .ww-footb{padding-left:14px;padding-right:14px}",
".ww.quiet .ww-cas>.ww-card,.ww.quiet .ww-cas>.ww-card>.ww-face{opacity:1;pointer-events:auto}",
".ww.quiet .ww-face::before,.ww.quiet .ww-foot::before{opacity:.1}.ww.quiet .ww-foot::before{opacity:0}",
".ww.quiet .ww-face>*:not(.ww-foot){opacity:0;pointer-events:none}",
".ww.quiet .ww-foot{opacity:1}",
"}",
"@media (max-width:640px) and (max-height:700px){.ww-bar{height:44px}.ww-foot,.ww-footb{min-height:calc(100px + var(--sb));padding-top:8px}.ww-go{height:52px}.ww-t{font-size:clamp(30px,9.4vw,42px);-webkit-line-clamp:2;line-clamp:2}.ww-win{margin-top:8px}.ww-gad li,.ww-gad li.hero{min-height:112px}.ww-labelb{padding-top:8px}.ww-tb{font-size:24px}.ww-facts li{min-height:42px}}",
"@media (prefers-reduced-motion:reduce){.ww-card{transition:none}}",
/* the app bar pill while a Watch runs */
".sc-bar .sc-rdy.wwlive .sc-bulbs i{animation:wwbulb 1.2s ease-in-out infinite}.sc-bar .sc-rdy.wwlive .sc-bulbs i:nth-child(2){animation-delay:.2s}.sc-bar .sc-rdy.wwlive .sc-bulbs i:nth-child(3){animation-delay:.4s}",
/* the cassette lands in the Rack */
".spine.wwnew{animation:wwland .7s cubic-bezier(.2,.9,.2,1) both}",
"@keyframes wwland{0%{opacity:0;transform:translateY(-14px) scale(.98)}100%{opacity:1;transform:none}}",
".spine .todo{flex:none;align-self:center;margin-right:14px;padding:7px 10px;border-radius:99px;font:700 10px/1 'Space Mono',ui-monospace,monospace;letter-spacing:.16em;text-transform:uppercase;color:#FFB08E;box-shadow:inset 0 0 0 1.5px rgba(255,176,142,.7)}",
".wwpop{position:absolute;z-index:60;display:flex;align-items:center;gap:2px;padding:6px;border-radius:99px;background:#F3E3E0;color:#2A0A10;box-shadow:0 18px 40px -14px rgba(8,1,3,.8),0 0 0 1px rgba(42,10,16,.08),0 0 0 0 rgba(255,176,142,.7);animation:wwpop .5s cubic-bezier(.2,1.3,.3,1) both,wwglow 1.8s ease-out .5s 3;transform:translate(-100%,-50%);transform-origin:100% 50%}",
"@keyframes wwglow{0%{box-shadow:0 18px 40px -14px rgba(8,1,3,.8),0 0 0 1px rgba(42,10,16,.08),0 0 0 0 rgba(255,176,142,.7)}100%{box-shadow:0 18px 40px -14px rgba(8,1,3,.8),0 0 0 1px rgba(42,10,16,.08),0 0 0 16px rgba(255,176,142,0)}}",
".spine.wwhas .todo,.spine.wwhas .yr{visibility:hidden}",
".sc-rdw:has(.wwlive) .sc-pop{display:none!important}",
".wwpop a{position:relative;display:inline-flex;align-items:center;gap:10px;height:46px;padding:0 22px 0 18px;border-radius:99px;background:#7A1422;color:#F7EDE9;font:700 14px/1 'Space Mono',ui-monospace,monospace;letter-spacing:.22em;text-decoration:none}",
".wwpop a svg{width:18px;height:18px}",
".wwpop a:hover{background:#8E1A2B}",
".wwpop button{position:relative;width:40px;height:40px;border-radius:50%;border:0;background:none;color:#6E4A43;display:grid;place-items:center;cursor:pointer}",
".wwpop button svg{width:16px;height:16px}",
".wwpop button:hover{background:rgba(42,10,16,.08)}",
"@keyframes wwpop{0%{opacity:0;transform:translate(-100%,-50%) scale(.7)}100%{opacity:1;transform:translate(-100%,-50%)}}",
"@media (prefers-reduced-motion:reduce){.ww-spin,.ww-bulbs i,.ww-tip .ring,.spine.wwnew,.wwpop{animation:none!important}.ww-scrim,.ww-line{transition:none}}"
].join("\n");

var el = null, S = null, raf = 0, lastFocus = null, N = {}, anim = null, fromEl = null, PH = matchMedia("(max-width:640px)"), swallow = 0;
function isPh() { return PH.matches; }
function $(q) { return el.querySelector(q); }
function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
function profile() { /* the optional gadgets, as Ready to WIRE has them (the bar's panel; Your Room left the Room, APP-43) */
 function on(k, def) {
  var r = D.querySelector('#sc-pop .sc-row[data-k="' + k + '"]'), e = r && r.querySelector("em");
  if (!r) return def;
  if (r.hasAttribute("data-ok")) return r.getAttribute("data-ok") === "1";
  return !!e && e.textContent.trim() === "Paired";
 }
 return { watch: on("watch", true), buds: on("earbuds", false) };
}
function stamp(d) {
 var days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], mon = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], h = d.getHours(), m = d.getMinutes();
 return { date: days[d.getDay()] + " " + d.getDate() + " " + mon[d.getMonth()], time: (h % 12 || 12) + ":" + ("0" + m).slice(-2) + " " + (h < 12 ? "AM" : "PM") };
}
function mk() {
 if (el) return;
 var st = D.createElement("style"); st.id = "ww-css"; st.textContent = CSS; D.head.appendChild(st);
 el = D.createElement("div"); el.className = "ww"; el.id = "ww"; el.hidden = true; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true");
 el.innerHTML = '<div class="ww-scrim"></div><div class="ww-stage"><button class="ww-x" type="button"></button>' +
  '<div class="ww-cas"><i class="ww-scr a"></i><i class="ww-scr b"></i><i class="ww-scr c"></i><i class="ww-scr d"></i>' +
  '<div class="ww-label"><div class="ww-head"><div class="ww-ti"><span class="ww-k" aria-live="polite"></span><h2 class="ww-t" id="ww-t"></h2></div>' +
  '<div class="ww-band"><b>W</b><i></i><span><strong>Watch</strong><em></em></span></div></div>' +
  '<ul class="ww-facts"></ul><div class="ww-win"><div class="ww-svg"></div><div class="ww-clock"><b>0:00</b> / <span></span></div></div>' +
  '<div class="ww-print"><span>Scenapse</span><span>Top edge</span></div></div>' +
  '<ul class="ww-gad"></ul><div class="ww-foot"></div></div>' +
  '<div class="ww-under" hidden><span class="sc-tag">Sample<button class="sc-i" type="button" data-i-title="Sample Watch" data-i="Sped up: a minute of film passes every half second. In a real Watch this window follows the film on your screen, and the line is read from your phone and watch."></button></span>' +
  '<button class="r" type="button" data-r="pause">Pause film</button><button class="r" type="button" data-r="skip">Skip 10 min</button><button class="r" type="button" data-r="end">End film</button></div></div>';
 el.setAttribute("aria-labelledby", "ww-t");
 D.body.appendChild(el);
 /* opened from the Booth's "Before you watch": closing an unstarted card goes back there, not into the Room */
 var home = function () { var u = window.__scWireBack; if (!u) return; window.__scWireBack = null; (window.__scNav || function (x) { location.href = x; })(u); };
 var xh = function () { var rdy = S && S.s === "ready"; S && S.s === "live" ? hide() : close(); if (rdy) home(); };
 $(".ww-x").onclick = xh;
 buildPhone(xh);
 $(".ww-scrim").onclick = function () { if (el.classList.contains("quiet")) { el._quiet(0); el._quiet(4200); return; } if (S && S.s === "live") hide(); else if (S && S.s === "ready") { close(); home(); } };
 $(".ww-under").addEventListener("click", function (e) { var b = e.target.closest("[data-r]"); if (!b || !S || S.s !== "live") return; ({ pause: pause, skip: skip, end: function () { finish(true); } })[b.getAttribute("data-r")](); });
 /* quiet mode: pointer off the window (or a still touch screen) for a moment while live */
 var qT = 0, quiet = function (ms) { clearTimeout(qT); qT = 0; if (!ms) { el.classList.remove("quiet"); return; } qT = setTimeout(function () { qT = 0; if (S && S.s === "live" && !el.hidden && !el.querySelector(".ww-ask")) { el.classList.add("quiet"); if (isPh()) flipTo(false); } }, ms); };
 el._quiet = quiet;
 el.addEventListener("pointermove", function (e) { if (e.pointerType === "touch") return; if (e.target.closest(".ww-stage")) quiet(0); else if (!qT && !el.classList.contains("quiet")) quiet(900); });
 el.addEventListener("pointerdown", function (e) { if (e.pointerType !== "touch") return; if (isPh() && el.classList.contains("quiet")) { swallow = 1; setTimeout(function () { swallow = 0; }, 700); } quiet(0); quiet(4200); }, true);
 el.addEventListener("click", function (e) { if (swallow) { swallow = 0; e.stopPropagation(); e.preventDefault(); } }, true);
 el.addEventListener("focusin", function () { quiet(0); });
 D.addEventListener("keydown", function (e) { if (e.key !== "Escape" || !el || el.hidden) return; if (S.s === "live") hide(); else if (S.s === "ready") close(); });
 /* the app bar pill brings the window back while a Watch runs */
 D.addEventListener("click", function (e) { var b = e.target.closest && e.target.closest(".sc-rdy.wwlive"); if (b) { e.preventDefault(); e.stopPropagation(); show(); } }, true);
 if (root.ScenapseKit && ScenapseKit.info && ScenapseKit.info.prep) try { ScenapseKit.info.prep(); } catch (e) {}
}

/* ---------- phones: the two sides of the cassette ---------- */
function mkEl(tag, cls, html) { var e = D.createElement(tag); e.className = cls; if (html) e.innerHTML = html; return e; }
function side(l) { return '<span class="ww-side" aria-hidden="true">SIDE<b>' + l + '</b></span>'; }
function buildPhone(xh) {
 var scr = '<i class="ww-ps tl"></i><i class="ww-ps tr"></i><i class="ww-ps bl"></i><i class="ww-ps br"></i>';
 N.stage = $(".ww-stage"); N.cas = $(".ww-cas"); N.label = $(".ww-label"); N.facts = $(".ww-facts"); N.win = $(".ww-win"); N.print = $(".ww-print");
 N.gad = $(".ww-gad"); N.foot = $(".ww-foot"); N.under = $(".ww-under"); N.x = $(".ww-x");
 N.x2 = mkEl("button", "ww-x"); N.x2.type = "button"; N.x2.onclick = xh;
 N.card = mkEl("div", "ww-card");
 N.fa = mkEl("section", "ww-face wfa", scr); N.fb = mkEl("section", "ww-face wfb", scr);
 N.fa.setAttribute("aria-label", "Side A"); N.fb.setAttribute("aria-label", "Side B");
 var fl = function (to) { return '<button class="ww-fl" type="button" aria-label="Flip to side ' + to + '">' + IC.flip + "<span>FLIP</span></button>"; };
 N.barA = mkEl("div", "ww-bar", side("A") + '<span class="ww-bar-r">' + fl("B") + "</span>");
 N.barB = mkEl("div", "ww-bar", side("B") + '<span class="ww-bar-r">' + fl("A") + "</span>");
 N.barA.querySelector(".ww-bar-r").appendChild(N.x); N.barB.querySelector(".ww-bar-r").appendChild(N.x2);
 N.flA = N.barA.querySelector(".ww-fl"); N.flB = N.barB.querySelector(".ww-fl");
 N.flA.onclick = function () { flipTo(true, 0, 1); }; N.flB.onclick = function () { flipTo(false, 0, 1); };
 N.labelB = mkEl("div", "ww-labelb", '<span class="ww-k">Details</span><h3 class="ww-tb"></h3>');
 N.footB = mkEl("div", "ww-footb");
 /* a horizontal swipe turns the cassette over */
 var x0 = 0, y0 = 0, t0 = 0;
 N.card.addEventListener("touchstart", function (e) { var t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; t0 = e.touches.length; }, { passive: true });
 N.card.addEventListener("touchend", function (e) { var t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0; if (t0 === 1 && Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.6) flipTo(dx < 0 ? !N.card.classList.contains("b") : N.card.classList.contains("b") ? false : true, 0, 1, dx); }, { passive: true });
 N.facts.addEventListener("click", function (e) {
  var b = e.target.closest(".ww-mode button"); if (!b || !S) return;
  S.mode = b.getAttribute("data-m"); facts();
 });
 layout(); if (PH.addEventListener) PH.addEventListener("change", function () { layout(); if (S) paint(); }); else PH.addListener(function () { layout(); if (S) paint(); });
}
function layout() {
 if (!N.stage) return;
 if (isPh()) {
  N.fa.append(N.barA, N.label, N.win, N.print, N.foot);
  N.labelB.append(N.facts); N.footB.append(N.under);
  N.fb.append(N.barB, N.labelB, N.gad, N.footB);
  N.card.append(N.fa, N.fb); N.cas.append(N.card);
  flipTo(false, 1);
 } else {
  N.stage.insertBefore(N.x, N.stage.firstChild);
  N.label.append(N.facts, N.win, N.print);
  N.cas.append(N.label, N.gad, N.foot);
  N.stage.append(N.under);
  N.card.remove();
 }
}
function flipTo(b, instant, focus, dx) {
 if (!N.card) return;
 if (b === N.card.classList.contains("b") && !instant) return;
 if (instant) N.card.classList.add("nt");
 N.card.classList.toggle("b", !!b);
 N.fa.inert = !!b; N.fb.inert = !b;
 if (instant) { void N.card.offsetWidth; N.card.classList.remove("nt"); }
 if (focus) { var f = b ? N.flB : N.flA; try { f.focus({ preventScroll: true }); } catch (e) {} }
}
function facts() {
 var th = S && S.mode === "Theatre";
 N.facts.innerHTML = '<li class="ww-mode" aria-label="Streaming or Theatre"><button type="button" data-m="Streaming" class="' + (th ? "" : "on") + '" aria-pressed="' + !th + '">Streaming</button><button type="button" data-m="Theatre" class="' + (th ? "on" : "") + '" aria-pressed="' + !!th + '">Theatre</button></li>' +
  '<li class="ww-fi"><button class="sc-i" type="button" data-i-title="Found for you" data-i="The browser extension saw the film start. In a theatre, your ticket sets this."></button></li>' +
  "<li>" + IC.screen + esc(th ? "Your ticket" : S.c.service + " · Laptop") + "</li><li>" + IC.where + (th ? "Cinema" : "Home") + "</li><li>" + IC.when + S.tm.date + " · " + S.tm.time + "</li>";
 if (root.ScenapseKit && ScenapseKit.info && ScenapseKit.info.prep) try { ScenapseKit.info.prep(); } catch (e) {}
}

/* ---------- the reels ---------- */
function reels() {
 var T = G.tape(), a0 = G.base(-G.LEAD)[0], hub = G.hubPath(a0), d = "", k, p;
 for (k = 0; k <= 240; k++) { p = G.xy(k / 240); d += (k ? "L" : "M") + f1(p[0]) + " " + f1(p[1]); }
 var arrow = '<g class="ww-arrow"><path d="' + G.lead(-G.LEAD, .0025) + '" fill="none" stroke-width="2.2" stroke-linecap="round"/>' + G.iconAt(-G.LEAD, '<path d="M-11.5 -4.6L1 0L-11.5 4.6Z" stroke-width="1" stroke-linejoin="round" transform="scale(1.25)"/>') + "</g>";
 return '<svg viewBox="20 34 1020 432" role="img" aria-label="Two reels. The left one fills with your Unspoken as the film plays.">' +
  '<path class="ww-gd" d="' + d + '"/><path class="ww-gd" d="' + T.ex + '"/><path class="ww-gd" d="' + T.tl + '"/><path class="ww-gd r" d="' + T.tr + '"/>' +
  '<g transform="rotate(180 530 250)"><path class="ww-gd r" d="' + d + '"/></g><path class="ww-gd r" d="' + T.rx + '"/>' +
  '<g class="ww-hubs"><g class="ww-spin"><path fill-rule="evenodd" d="' + hub + '"/></g><g transform="rotate(180 530 250)"><g class="ww-spin"><path fill-rule="evenodd" d="' + hub + '"/></g></g></g>' +
  '<g class="ww-line"></g>' + arrow +
  '<g class="ww-tip"><circle class="ring" r="9"/><circle class="dot" r="4.6"/></g></svg>';
}
/* one sample every film-minute/8: where the line sits, how thick it is */
function samples(F, worn) {
 var N = 1100, PH = .6 * 1500 / N, ph = 0, out = [], j, u, mm, v, pp, none;
 for (j = 0; j <= N; j++) {
  u = j / N; mm = u * F.min; ph += PH; v = G.at(F.B.mv, mm); pp = G.at(F.B.pu, mm);
  none = !worn || mm < 4 || pp < -.35;                    /* pulse is not known for the first minutes, or without a watch */
  var q = G.xy(u, Math.sin(ph) * 10 * Math.pow(v, 1.1));
  out.push([q[0], q[1], none ? 1.3 : 2 + 3.6 * Math.max(0, pp), u, v]);
 }
 return out;
}
function drawTo(j1) { /* extend the line to sample j1; a seek leaves the skipped stretch blank */
 var g = S.lineEl, j, s, key;
 for (j = S.j + 1; j <= j1; j++) {
  s = S.smp[j]; key = (Math.round(s[2] * S.m / .3) * .3).toFixed(1);
  if (!S.path || key !== S.key) {
   var last = S.path && S.pts.length ? S.pts[S.pts.length - 1] : null;
   if (S.path) S.path.setAttribute("d", "M" + S.pts.join("L"));
   S.path = D.createElementNS("http://www.w3.org/2000/svg", "path"); S.path.setAttribute("stroke-width", key); g.appendChild(S.path);
   S.pts = last ? [last] : []; S.key = key;
  }
  S.pts.push(f1(s[0]) + " " + f1(s[1]));
 }
 if (S.path && j1 > S.j) S.path.setAttribute("d", "M" + S.pts.join("L"));
 if (j1 > S.j) { S.j = j1; var t = S.smp[j1]; S.tip.setAttribute("transform", "translate(" + f1(t[0]) + " " + f1(t[1]) + ")"); if (t[4] > .62 && !S.jolt) { S.jolt = 1; S.tip.classList.remove("j"); void S.tip.getBoundingClientRect(); S.tip.classList.add("j"); } else if (t[4] < .4) S.jolt = 0; }
}

/* ---------- states ---------- */
function paint() {
 var F = S.F, c = S.c, s = S.s, p = S.prof;
 el.setAttribute("data-s", s);
 $(".ww-k").textContent = s === "ready" ? "WIRE up" : s === "live" ? (S.paused ? "WIRE paused" : "WIREd") : "Watched";
 $(".ww-band em").textContent = s === "ready" ? "The body, ready" : s === "live" ? (S.paused ? "The body, waiting" : "The body, recording") : "The body, recorded";
 [N.x, N.x2].forEach(function (x) { x.innerHTML = s === "live" ? IC.down : IC.x; x.setAttribute("aria-label", s === "live" ? "Hide, keep WIREing" : "Close"); });
 var g = "";
 g += '<li class="hero' + (s !== "ready" ? " ok" : "") + '">' + IC.phone + "<span><b>Phone</b><small>" + (s === "ready" ? "Front pocket, screen to your leg" : "In your pocket") + '</small></span><i class="dot"></i></li>';
 g += '<li class="' + (p.watch ? "ok" : "") + '">' + IC.watch + "<span><b>Smartwatch</b><small>" + (p.watch ? "Worn" : "Not worn") + '</small></span><i class="dot"></i></li>';
 if (p.buds || isPh()) g += '<li class="' + (p.buds ? "ok" : "") + '">' + IC.buds + "<span><b>Earbuds</b><small>" + (p.buds ? "Connected" : "Not connected") + '</small></span><i class="dot"></i></li>';
 $(".ww-gad").innerHTML = g;
 var ft = $(".ww-foot");
 if (s === "ready") { ft.innerHTML = '<button class="ww-go" type="button"><i>&#9654;</i>WIRE up</button>'; ft.firstChild.onclick = start; }
 else if (s === "live") {
  ft.innerHTML = '<span class="ww-ind" role="status"><span class="ww-bulbs" aria-hidden="true"><i></i><i></i><i></i></span><span class="ww-indt">' + (S.paused ? "WIRE paused" : "WIREd") + '</span></span><button class="ww-stop" type="button">Stop</button>';
  ft.querySelector(".ww-stop").onclick = askStop;
 } else ft.innerHTML = '<span class="ww-ind" role="status"><span class="ww-bulbs" aria-hidden="true"><i></i><i></i><i></i></span>On its way to your Rack</span>';
 $(".ww-under").hidden = s !== "live" || !!S.fol;
 var pb = $('[data-r="pause"]'); if (pb) pb.textContent = S.paused ? "Play film" : "Pause film";
 el.classList.toggle("paused", !!S.paused);
 pill();
}
function askStop() {
 var ft = $(".ww-foot");
 ft.innerHTML = '<span class="ww-ask">Stop here?<button type="button" class="n">Keep WIREing</button><button type="button" class="y">Stop</button></span>';
 ft.querySelector(".n").onclick = paint; ft.querySelector(".y").onclick = function () { if (S && S.fol) { var st = S.fol.stop; S.s = "done"; paint(); if (st) st().catch(function () {}); setTimeout(function () { close(); }, 1400); return; } finish(false); };
 ft.querySelector(".n").focus();
}
function pill() {
 var b = D.querySelector(".sc-bar .sc-rdy"); if (!b) return;
 var live = S && S.s === "live", t = b.querySelector("b");
 b.classList.toggle("wwlive", !!live);
 if (t) { if (!t.dataset.t0) t.dataset.t0 = t.textContent; t.textContent = live ? (S.paused ? "WIRE paused " : "WIREd ") + WS.clock(S.min) : t.dataset.t0; }
}
function open(id, o) {
 var c = WS.cat(id); if (!c) return false;
 if (S && S.s === "live") { show(); return true; }
 try { if (root.scenapseWired) root.scenapseWired(); } catch (e) {}
 mk(); o = o || {};
 var F = WS.prime(c.id), now = new Date(), tm = stamp(now), prof = profile();
 S = { s: "ready", c: c, F: F, prof: prof, min: 0, paused: false, seen: [], at: now, tm: tm, j: -1, path: null, pts: [], key: null, jolt: 0 };
 var cas = $(".ww-cas"); cas.style.setProperty("--c1", c.c1); cas.style.setProperty("--ac", c.ac); if (root.ScenapsePalette) root.ScenapsePalette.paint(cas, c.id);
 $(".ww-t").textContent = c.t;
 facts(); N.tb = N.labelB.querySelector(".ww-tb"); N.tb.textContent = c.t; flipTo(false, 1);
 $(".ww-svg").innerHTML = reels();
 $(".ww-clock span").textContent = WS.clock(F.min); $(".ww-clock b").textContent = "0:00";
 S.lineEl = $(".ww-line"); S.tip = $(".ww-tip");
 var p0 = G.xy(0); S.tip.setAttribute("transform", "translate(" + f1(p0[0]) + " " + f1(p0[1]) + ")");
 paint();
 if (root.ScenapseKit && ScenapseKit.info && ScenapseKit.info.prep) try { ScenapseKit.info.prep(); } catch (e) {}
 lastFocus = D.activeElement;
 show(o.from);
 return true;
}
function show(from) {
 if (!el || !S) return;
 if (anim) { anim.cancel(); anim = null; } el.style.pointerEvents = ""; if (from) fromEl = from;
 el.hidden = false; D.documentElement.style.overflow = "hidden";
 var cas = $(".ww-cas");
 S.m = Math.min(2.2, Math.max(1, Math.sqrt(1060 / (cas.clientWidth || 900))));
 if (!from && isPh() && !RM.matches && !el.classList.contains("in")) from = fromEl && fromEl.isConnected ? fromEl : null;
 if (from && from.getBoundingClientRect && !RM.matches) { /* the window grows out of the cassette that was pressed */
  var a = from.getBoundingClientRect(), b = cas.getBoundingClientRect();
  cas.animate([{ transform: "translate(" + (a.left - b.left) + "px," + (a.top - b.top) + "px) scale(" + a.width / b.width + "," + a.height / b.height + ")", opacity: .3 }, { transform: "none", opacity: 1 }], { duration: 520, easing: "cubic-bezier(.2,.9,.2,1)" });
 }
 requestAnimationFrame(function () { el.classList.add("in"); });
 var f = $(".ww-go") || $(".ww-x"); if (f) try { f.focus({ preventScroll: true }); } catch (e) {}
}
function fin() { el.classList.remove("in"); el.hidden = true; el.style.pointerEvents = ""; D.documentElement.style.overflow = ""; pill(); }
function hide(noAnim) { /* on a phone the cassette shrinks back to where it grew from */
 if (!el || el.hidden || anim) return;
 if (noAnim !== true && isPh() && !RM.matches) {
  flipTo(false, 1); el.classList.remove("in"); el.style.pointerEvents = "none";
  var cas = N.cas, b = cas.getBoundingClientRect(), a = fromEl && fromEl.isConnected ? fromEl.getBoundingClientRect() : null,
   tr = a && a.width ? "translate(" + (a.left - b.left) + "px," + (a.top - b.top) + "px) scale(" + a.width / b.width + "," + a.height / b.height + ")" : "translate(0," + b.height * .5 + "px) scale(.8)";
  anim = cas.animate([{ transform: "none", opacity: 1 }, { transform: tr, opacity: .1 }], { duration: 460, easing: "cubic-bezier(.5,0,.2,1)", fill: "forwards" });
  anim.onfinish = function () { if (anim) { anim.cancel(); anim = null; } fin(); };
  return;
 }
 fin();
}
function close(noAnim) { cancelAnimationFrame(raf); raf = 0; hide(noAnim); S = null; pill(); if (lastFocus && lastFocus.focus) try { lastFocus.focus({ preventScroll: true }); } catch (e) {} }
function start() {
 if (!S || S.s !== "ready") return;
 S.smp = samples(S.F, S.prof.watch); S.s = "live"; S.u0 = 0; S.seen = []; S.t = performance.now();
 paint(); if (!raf) raf = requestAnimationFrame(tick);
 if (el._quiet && !el.matches(":hover") ) el._quiet(4200);
 var x = $(".ww-x"); if (x) try { x.focus({ preventScroll: true }); } catch (e) {}
}
var RATE = 2;   /* film minutes per second in the sample */
function tick(now) {
 raf = 0; if (!S || S.s !== "live") return;
 var dt = Math.min(.25, (now - S.t) / 1000); S.t = now;
 if (!S.paused) {
  S.min = Math.min(S.F.min, S.min + dt * (S.fol ? 1 / 60 : RATE));
  var u = S.min / S.F.min; drawTo(Math.floor(u * 1100));
  var ck = WS.clock(S.min); if (ck !== S.ck) { S.ck = ck; var b = el.querySelector(".ww-clock b"); if (b) b.textContent = ck; pill(); }
  if (S.min >= S.F.min && !S.fol) { finish(true); return; }
 }
 raf = requestAnimationFrame(tick);
}
function pause() { S.paused = !S.paused; paint(); }
function skip() {
 var u = S.min / S.F.min; S.seen.push([S.u0, u]);
 S.min = Math.min(S.F.min - .5, S.min + 10); S.u0 = S.min / S.F.min;
 if (S.path) S.path.setAttribute("d", "M" + S.pts.join("L")); S.path = null; S.pts = []; S.key = null; S.j = Math.floor(S.u0 * 1100) - 1;
}
function finish(whole) {
 if (!S || S.s !== "live") return;
 cancelAnimationFrame(raf); raf = 0;
 var F = S.F, c = S.c, u = S.min / F.min; S.seen.push([S.u0, u]);
 var seen = S.seen.filter(function (iv) { return iv[1] - iv[0] > .002; }), watched = seen.reduce(function (a, iv) { return a + (iv[1] - iv[0]) * F.min; }, 0);
 if (watched < 5) { $(".ww-foot").innerHTML = '<span class="ww-ind">Too short to keep</span>'; S.s = "done"; pill(); setTimeout(close, 1100); return; }
 S.s = "done"; S.paused = false; flipTo(false, 1); paint();
 var w = WS.save({ id: c.id, t: c.t, y: c.y, c1: c.c1, ac: c.ac, p: c.p, min: F.min, at: Date.now(), date: S.tm.date, time: S.tm.time, service: c.service, mode: S.mode || "Streaming", place: S.mode === "Theatre" ? "Cinema" : "Home",
  watched: Math.round(watched), seen: seen, worn: S.prof.watch, need: "introspect", said: [] });
 setTimeout(function () { land(w); }, RM.matches ? 300 : 1500);
}
/* the cassette goes to the Rack, and the Rack says what is next */
function land(w) {
 var cas = el && !el.hidden ? $(".ww-cas") : null, row = root.scRack && root.scRack.add ? root.scRack.add(w) : null;
 if (!row) { close(); return; }
 var top = row.getBoundingClientRect().top + scrollY - 150;
 D.documentElement.style.overflow = ""; scrollTo(0, Math.max(0, top));
 function done() { close(true); row.classList.add("wwnew"); pop(row, w); try { row.focus({ preventScroll: true }); } catch (e) {} }
 if (!cas || RM.matches) { done(); return; }
 var a = cas.getBoundingClientRect(), b = row.getBoundingClientRect();
 el.classList.remove("in");
 var an = cas.animate([{ transform: "none", opacity: 1 }, { transform: "translate(" + (b.left - a.left) + "px," + (b.top - a.top) + "px) scale(" + b.width / a.width + "," + b.height / a.height + ")", opacity: .15 }], { duration: 620, easing: "cubic-bezier(.5,0,.2,1)", fill: "forwards" });
 an.onfinish = function () { an.cancel(); done(); };
}
function pop(row, w) {
 [].forEach.call(D.querySelectorAll(".wwpop"), function (p) { p.remove(); });
 var p = D.createElement("div"); p.className = "wwpop"; p.setAttribute("role", "status");
 p.innerHTML = '<a href="cassette.html#' + w.id + '-introspect" data-from="room" data-from-hash="rack" aria-label="Introspect ' + esc(w.t) + '">' + (root.ScenapseKit ? ScenapseKit.icon("mic") : "") + 'Introspect</a><button type="button" aria-label="Later">' + IC.x + "</button>";
 /* sits in the list right under the new cassette, so it never covers a row */
 row.after(p);
 row.classList.add("wwhas");
 p.querySelector("button").onclick = function () { p.remove(); row.classList.remove("wwhas"); };
 p.querySelector("a").addEventListener("click", function () { if (root.ScenapseKit && ScenapseKit.setFrom) ScenapseKit.setFrom("room", "rack"); });
}
/* a Watch the server is recording (shared/live.js): the window follows the film clock the server reads.
   follow({id, watch, min, playing, show, stop}) while it is open; follow(null) once it has closed. */
function follow(o) {
 if (!o) { if (S && S.fol) { if (S.s === "live") { S.s = "done"; S.paused = false; paint(); } setTimeout(function () { if (S && S.fol) close(true); }, el && !el.hidden ? 1600 : 0); } return; }
 if (S && S.fol && S.fol.watch !== o.watch) close(true);
 if (S && !S.fol) return;
 if (!S) {
  if (!open(o.id)) return;
  S.fol = o; S.smp = samples(S.F, false); S.s = "live"; S.min = Math.max(0, Math.min(S.F.min, o.min)); S.u0 = S.min / S.F.min; S.seen = [];
  S.j = Math.floor(S.u0 * 1100) - 1; S.paused = !o.playing; S.t = performance.now(); paint(); if (!raf) raf = requestAnimationFrame(tick);
  if (!o.show) hide(true);
  return;
 }
 S.fol = o;
 var m = Math.max(0, Math.min(S.F.min, o.min));
 if (Math.abs(m - S.min) > 1.5) { S.seen.push([S.u0, S.min / S.F.min]); S.u0 = m / S.F.min; if (S.path) S.path.setAttribute("d", "M" + S.pts.join("L")); S.path = null; S.pts = []; S.key = null; S.j = Math.floor(S.u0 * 1100) - 1; }
 S.min = m;
 if (S.paused !== !o.playing) { S.paused = !o.playing; paint(); }
}
root.ScenapseWatch = { follow: follow, open: open, show: show, hide: hide, pop: pop, state: function () { return S ? { s: S.s, min: S.min, paused: S.paused, film: S.c.id } : null; },
 _test: function (k) { if (k === "end") finish(true); else if (k === "skip") skip(); else if (k === "pause") pause(); else if (k === "to" && S) { S.min = Math.max(S.min, S.F.min * arguments[1]); } } };
})(window);
