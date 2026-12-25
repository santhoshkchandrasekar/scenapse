/* Scenapse · a signed-in viewer's pages open clean; a sample shows only when asked for (APP-38, Dec 22 2026).
   "I want the user to have a completely clean page on opening. Only real grounded one should appear."
   On only when shared/live.js says this tab is signed in. One switch per part, kept on the device in localStorage
   "scenapse-samples" as {rack:1, splices:1, ask:1, mix:1, call:1}:
     - a part with nothing real in it shows its own empty object (never one shared card) with "See a sample";
     - "Show samples" sits in that part's i; a shown sample carries its Sample mark and "Hide sample" (phones: "Sample x").
   A part steps into this state only while the sample would otherwise stand there: the Rack with only The Conjuring
   (html.lo-rks), Splices with none of the viewer's own (no html.lo-hasspl), and the Booth's three places until the
   first real Watch (shared/live-booth.js takes them over from then). Saved CritAIsism samples are hidden card by card.
   World's View is the same for everyone and stays, marked Sample. Signed out, every page is the sample as before.
   ScenapseSamples = { set(part, on), state() } */
(function () {
"use strict";
var W = window, D = document, R = D.documentElement, L = W.ScenapseLive, KEY = "scenapse-samples";
if (!L || !L.signed) return;
var S = {}; try { S = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { S = {}; }
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
function $(id) { return D.getElementById(id); }
function ic(k) { return W.ScenapseKit && W.ScenapseKit.icon ? W.ScenapseKit.icon(k) : ""; }
var KEYS = ["rack", "splices", "ask", "mix", "call"];
var REAL = false; try { REAL = (L.list ? L.list() : []).some(function (w) { return /^lw\d+$/.test(w.id); }); } catch (e) {}
R.classList.add("cp");
/* which parts have nothing real in them right now */
function flags() {
 var c = R.classList, own = false, had = false;
 D.querySelectorAll("#crow .crit:not(.cp-e), #ap-saved .ap-crit:not(.cp-e)").forEach(function (a) { var smp = !!a.querySelector(".ct .sc-tag, .ap-tag"); a.classList.toggle("cp-smp", smp); if (smp) had = true; else own = true; });
 c.toggle("cp-nosmp", !own && !had);   /* the device holds no sample answers (they were removed): clean.js shows its own */
 c.toggle("cp-e-rack", c.contains("lo-rks")); c.toggle("cp-e-splices", !c.contains("lo-hasspl"));
 c.toggle("cp-e-ask", !REAL); c.toggle("cp-e-mix", !REAL); c.toggle("cp-e-call", !REAL); c.toggle("cp-e-saved", !own);
}

var css = D.createElement("style"); css.id = "cp-css";
var X = ":not(#_):not(#_):not(#_)";
css.textContent = [
 /* ---- off: the sample steps aside ---- */
 "html.cp.cp-e-rack:not(.cp-rack) #rack .spine[data-id=filmx]" + X + ",html.cp.cp-e-rack:not(.cp-rack) #lo-slot" + X + ",html.cp.cp-e-rack:not(.cp-rack) #deckcol" + X + ",html.cp.cp-e-rack:not(.cp-rack) #rslot" + X + ",html.cp.cp-e-rack:not(.cp-rack) #rcrq" + X + ",html.cp.cp-e-rack:not(.cp-rack) #racksec .insight" + X + "{display:none!important}",
 "html.cp.cp-e-rack:not(.cp-rack) #racksec .rackrow{display:block}html.cp.cp-e-rack:not(.cp-rack) #rack{display:block;min-height:0;height:auto}",
 "html.cp.cp-e-splices:not(.cp-splices) #h-deck" + X + ",html.cp.cp-e-splices:not(.cp-splices) #splices h1 .sc-tag" + X + "{display:none!important}",
 "html.cp.cp-e-ask:not(.cp-ask) #b-ans" + X + ",html.cp.cp-e-ask:not(.cp-ask) #b-src" + X + ",html.cp.cp-e-ask:not(.cp-ask) #b-ask-t .lo-stag" + X + "" + X + "{display:none!important}",
 /* the question ideas stay (they name no film and promise nothing): asking one with no Watch yet says what it needs, and never answers */
 ".cp-need{position:absolute;left:0;right:0;top:calc(100% + 8px);z-index:7;display:flex;align-items:center;justify-content:space-between;gap:12px;box-sizing:border-box;padding:10px 10px 10px 18px;border-radius:22px;background:var(--card-bg,var(--lo-float,#321112));color:#F3E3E0;box-shadow:0 26px 50px -14px rgba(0,0,0,.6);animation:cp-need .2s ease-out}",
 ".cp-see.cp-dg{height:34px;padding:0 11px;font-size:12.5px;gap:6px}.cp-see.cp-dg2 svg{display:none}",
 ".cp-need>span{display:grid;gap:3px;min-width:0}html.cp.cp-e-ask:not(.cp-ask) #b-qs .b-qn{display:none!important}",
 ".cp-need b.cp-t{color:#F3E3E0}.cp-need small.cp-s{color:rgba(243,227,224,.66)}.cp-need .cp-see{flex:none;background:rgba(243,227,224,.14);color:#F3E3E0}",
 "@keyframes cp-need{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}@media (prefers-reduced-motion:reduce){.cp-need{animation:none}}",
 "html:not(.cp-ask) .cp-sv" + X + ",html:not(.cp-nosmp) .cp-sv" + X + ",html.cp.cp-ask.cp-nosmp #ap-saved .ap-empty" + X + "{display:none!important}",
 "html.cp:not(.cp-ask) #crow .crit.cp-smp" + X + ",html.cp:not(.cp-ask) #ap-saved .ap-crit.cp-smp" + X + "{display:none!important}",
 "html.cp.cp-e-ask:not(.cp-ask) #b-obj{min-height:0!important;height:auto!important}",
 "html.cp.cp-e-mix:not(.cp-mix) #b-shelf>li:not(.cp-e)" + X + ",html.cp.cp-e-mix:not(.cp-mix) #b-decks" + X + ",html.cp.cp-e-mix:not(.cp-mix) #b-mixtapes .ap-scrim2" + X + ",html.cp.cp-e-mix:not(.cp-mix) #b-mx-t .lo-stag" + X + ",html.cp.cp-e-mix:not(.cp-mix) .apx-cnt.cp-c-mix" + X + "{display:none!important}",
 "html.cp.cp-e-call:not(.cp-call) #b-prog>li:not(.cp-e)" + X + ",html.cp.cp-e-call:not(.cp-call) #b-callbox" + X + ",html.cp.cp-e-call:not(.cp-call) #b-call .ap-scrim2" + X + ",html.cp.cp-e-call:not(.cp-call) #b-call-t .lo-stag" + X + ",html.cp.cp-e-call:not(.cp-call) .apx-cnt.cp-c-call" + X + "{display:none!important}",
 "html.cp #seenbefore .hx-tog" + X + ",html.cp #seenbefore .hx-smp" + X + ",html.cp #hx-films" + X + "{display:none!important}",
 /* ---- on: the empty object steps aside ---- */
 "html:not(.cp-e-rack) .cp-e[data-k=rack]" + X + ",html.cp-rack .cp-e[data-k=rack]" + X + ",html:not(.cp-e-splices) .cp-e[data-k=splices]" + X + ",html.cp-splices .cp-e[data-k=splices]" + X + ",html:not(.cp-e-ask) .cp-e[data-k=ask]" + X + ",html.cp-ask .cp-e[data-k=ask]" + X + ",html:not(.cp-e-saved) .cp-e[data-k=saved]" + X + ",html.cp-ask .cp-e[data-k=saved]" + X + ",html:not(.cp-e-mix) .cp-e[data-k=mix]" + X + ",html.cp-mix .cp-e[data-k=mix]" + X + ",html:not(.cp-e-call) .cp-e[data-k=call]" + X + ",html.cp-call .cp-e[data-k=call]" + X + "{display:none!important}",
 ".cp-hide{display:none}",
 "html.cp-rack .cp-hide[data-k=rack],html.cp-splices .cp-hide[data-k=splices],html.cp-ask .cp-hide[data-k=ask],html.cp-mix .cp-hide[data-k=mix],html.cp-call .cp-hide[data-k=call]{display:inline-flex}",
 /* ---- shared small parts: the key and the two text sizes ---- */
 ".cp-e{font-family:'Instrument Sans',system-ui,sans-serif;--cp-ink:#F3E3E0;--cp-dim:rgba(243,227,224,.7);--cp-card:var(--lo-raise,#260B0C);--cp-bg:var(--lo-card-bg,var(--lo-raise,#260B0C));--cp-well:rgba(243,227,224,.1);--cp-ghost:rgba(243,227,224,.3);--cp-peach:#FFB08E;color:var(--cp-ink)}",
 ":root.lights .cp-e{--cp-ink:#2A0A10;--cp-dim:#6E4A43;--cp-card:#FFFFFF;--cp-bg:#FFFFFF;--cp-well:rgba(122,20,34,.08);--cp-ghost:rgba(122,20,34,.3);--cp-peach:#B5481F}",
 ".cp-e b.cp-t{display:block;font:600 16.5px/1.25 'Instrument Sans',system-ui,sans-serif;letter-spacing:0;text-transform:none;color:var(--cp-ink)}",
 ".cp-e small.cp-s{display:block;margin-top:3px;font:400 13.5px/1.3 'Instrument Sans',system-ui,sans-serif;letter-spacing:0;text-transform:none;color:var(--cp-dim)}",
 ".cp-see{all:unset;box-sizing:border-box;flex:none;display:inline-flex;align-items:center;justify-content:center;gap:7px;height:40px;padding:0 15px;border-radius:20px;background:var(--cp-well);color:var(--cp-ink);font:600 13.5px/1 'Instrument Sans',system-ui,sans-serif;white-space:nowrap;cursor:pointer;-webkit-tap-highlight-color:transparent}",
 ".cp-see:hover{filter:brightness(1.25)}.cp-see:focus-visible,.cp-hide:focus-visible,.cp-sw:focus-visible{outline:2px solid #FFB08E;outline-offset:2px}",
 ":root.lights .cp-see{color:#7A1422}.cp-see svg{width:16px;height:16px}",

 /* ---- RACK: an empty shelf, the cassette slots waiting ---- */
 ".cp-shelf{display:grid;gap:8px;grid-template-columns:minmax(0,1fr);min-width:0;max-width:100%}.cp-slot{min-width:0;max-width:100%;box-sizing:border-box}",
 /* phones: the slot never runs wider than the screen (larger text made the Room scroll sideways): its second line gives way first */
 "html.ap .cp-slot:first-child{height:auto;min-height:60px;padding-top:8px;padding-bottom:8px}html.ap .cp-slot .cp-tx{overflow:hidden}html.ap .cp-slot b.cp-t{display:block;white-space:normal}html.ap .cp-slot small.cp-s{display:block;overflow:hidden;text-overflow:ellipsis}html.ap .cp-slot .cp-see{flex:none;height:34px;padding:0 10px;gap:5px;font-size:12.5px}",
 "html.cp.ap #b-ask-t .cp-hide.cp-tc{height:26px;margin-left:6px;padding:0 6px 0 7px;font-size:11px}html.cp.ap #b-ask-t .cp-hide.cp-tc .cp-hn{gap:4px}html.cp.ap #b-ask-t .cp-hide.cp-t2{width:28px;height:28px;padding:0;justify-content:center}",
 ".cp-slot{display:flex;align-items:center;gap:12px;height:60px;padding:0 10px 0 14px;border-radius:8px;background:var(--cp-bg,var(--cp-card))}",
 ".cp-slot:nth-child(2){opacity:.55}.cp-slot:nth-child(3){opacity:.26}",
 ".cp-slot .cp-ring{flex:none;display:grid;place-items:center;width:34px;height:34px;border-radius:50%;background:var(--cp-well);color:var(--cp-peach)}.cp-slot .cp-ring svg{width:18px;height:18px}",
 ".cp-slot .cp-tx{flex:1;min-width:0}.cp-slot b.cp-t{font-size:15.5px;white-space:nowrap}.cp-slot small.cp-s{white-space:nowrap}.cp-slot .cp-see{height:36px;padding:0 12px;font-size:13px}",
 "@media (max-width:350px){.cp-slot{gap:8px;padding:0 8px 0 12px}.cp-slot .cp-ring{display:none}.cp-slot .cp-see{padding:0 10px;gap:5px}}",
 "@media (min-width:861px){.cp-slot{height:78px;gap:18px;padding:0 18px 0 22px;border-radius:6px}.cp-slot .cp-ring{width:40px;height:40px}.cp-shelf b.cp-t{font-size:18px}}",

 /* ---- SPLICES: the Splice card with nobody in it yet ---- */
 ".cp-spl{display:block}",
 /* the blank Splice card wears velvet into ember (BRD-19's shade; his pick, Dec 23 2026: "a better color, something the app already uses"); Lights On, the peach of the top wash */
 ".cp-spl{--cp-well:rgba(243,227,224,.13);--cp-ghost:rgba(243,227,224,.38)}.cp-spl .cp-spl-card{background:linear-gradient(135deg,#42101B,#3B1611)}.cp-spl .cp-spl-tab{background:#42101B}",
 ":root.lights .cp-spl{--cp-well:rgba(122,20,34,.1);--cp-ghost:rgba(122,20,34,.36)}:root.lights .cp-spl .cp-spl-card{background:linear-gradient(135deg,#F4CDBC,#F7DDD0)}:root.lights .cp-spl .cp-spl-tab{background:#F4CDBC}",
 ".cp-spl-tab{display:inline-flex;align-items:center;gap:10px;height:56px;padding:0 16px 0 12px;border-radius:14px 14px 0 0;background:var(--cp-bg,var(--cp-card));vertical-align:bottom}",
 ".cp-spl-tab i{flex:none;width:30px;height:44px;border-radius:4px;background:var(--cp-well)}",
 ".cp-spl-card{display:flex;flex-direction:column;gap:14px;padding:18px 18px 20px;border-radius:0 20px 20px 20px;background:var(--cp-bg,var(--cp-card))}",
 ".cp-spl-top{display:flex;align-items:center;justify-content:space-between;gap:12px}",
 ".cp-cnt{display:flex;gap:18px;font:500 15px/1 'Instrument Sans',sans-serif;color:var(--cp-dim)}.cp-cnt span{display:inline-flex;align-items:baseline;gap:7px}.cp-cnt b{font:400 34px/1 var(--f-num,'Bebas Neue','Oswald',sans-serif);color:var(--cp-ghost)}",
 ".cp-seats{display:flex}.cp-seats i{width:30px;height:30px;margin-left:-6px;border-radius:50%;background:var(--cp-well);box-shadow:0 0 0 2px var(--cp-card)}.cp-seats i:first-child{background:var(--cp-peach);opacity:.85}",
 ".cp-reel{display:block;width:100%;max-width:420px;height:auto;margin:2px auto 0;color:var(--cp-ghost)}",
 ".cp-spl-ft{display:flex;align-items:center;justify-content:space-between;gap:12px}",
 "@media (min-width:861px){.cp-spl{display:grid;grid-template-columns:280px minmax(0,1fr);gap:0;align-items:start;max-width:920px}.cp-spl>div:first-child{display:block}.cp-spl-tab{display:flex;height:84px;border-radius:12px 0 0 12px;padding:0 18px 0 16px;gap:14px}.cp-spl-tab i{width:40px;height:60px}.cp-spl-card{padding:26px 32px 26px;gap:14px;border-radius:0 26px 26px 26px}.cp-cnt b{font-size:46px}.cp-seats i{width:38px;height:38px}.cp-reel{max-width:400px}}",
 ".cp-seats i{position:relative}.cp-seats i:first-child{z-index:1}",

 /* ---- CRITAIQUE: the saved-answer cards, unwritten ---- */
 ".cp-e.cp-q{display:flex!important;flex-direction:column;justify-content:space-between;box-sizing:border-box;min-height:150px}",
 ".cp-q .cp-qm{font:400 54px/.7 Georgia,'Times New Roman',serif;color:var(--cp-ghost);height:30px}",
 ".cp-q .cp-ln{display:grid;gap:8px;margin:10px 0 12px}.cp-q .cp-ln i{height:9px;border-radius:5px;background:var(--cp-well)}.cp-q .cp-ln i:nth-child(2){width:62%}",
 ".cp-q.cp-q2{align-items:center;justify-content:center;opacity:.9;background:color-mix(in srgb,var(--cp-card) 55%,transparent)!important}",
 ".cp-askrow{display:flex;align-items:center;justify-content:space-between;gap:16px;margin:22px 4px 6px}",

 /* ---- MIXTAPES: a blank tape. BEFORE YOU WATCH: a poster in pencil ---- */
 "#b-shelf .cp-blank .b-lab-t{visibility:hidden}#b-shelf .cp-blank .b-cbox{filter:saturate(.5) brightness(.82)}#b-shelf .cp-blank{pointer-events:none}",
 "#b-shelf>li.cp-etx,#b-prog>li.cp-etx{display:flex;flex-direction:column;align-items:flex-start;justify-content:center;gap:0}",
 ".cp-etx .cp-see{margin-top:14px}",
 ".cp-po{position:relative;display:grid;place-items:center;width:100%;aspect-ratio:5/6;border-radius:24px;background:var(--cp-bg,var(--cp-card));color:var(--cp-dim);overflow:hidden}",
 ".cp-po svg{width:92%;height:auto;stroke-width:2}.cp-po em{position:absolute;left:14px;bottom:12px;font:500 13px/1 'Instrument Sans',sans-serif;font-style:normal;color:var(--cp-dim)}",
 "html.ap .cp-po{aspect-ratio:2/3;border-radius:12px}",
 "html.ap.apx .apx-two #b-prog>li.cp-etx{grid-column:span 2!important}",
 /* the phone Booth's fitting steps (shared/app-split.js, apx-b1 to apx-b4) reach the blank cards too, so a short phone keeps its fixed screen */
 "html.ap.apx.apx-b1 .cp-e.cp-q{min-height:118px}html.ap.apx.apx-b1 .cp-etx .cp-see{margin-top:10px}",
 "html.ap.apx.apx-b2 .cp-e.cp-q{min-height:0}html.ap.apx.apx-b2 .cp-q .cp-ln{display:none}html.ap.apx.apx-b2 .cp-q .cp-qm{margin-bottom:10px}",
 "html.ap.apx.apx-b3 .cp-q .cp-qm,html.ap.apx.apx-b3 .cp-q small.cp-s{display:none}",
 "html.ap.apx.apx-b4 .cp-e.cp-q{padding:10px 12px!important}html.ap.apx.apx-b4 .cp-etx small.cp-s{display:none}html.ap.apx.apx-b4 #b-shelf .cp-blank .ap-mct{display:none}html.ap.apx.apx-b4 #b-prog .cp-po em{display:none}html.ap.apx.apx-b4 .cp-etx .cp-see{margin-top:8px;height:34px;padding:0 12px;font-size:13px}",

 /* Hide sample */
 ".cp-hide{all:unset;box-sizing:border-box;align-items:center;height:30px;margin-left:12px;padding:0 13px;border-radius:15px;background:rgba(243,227,224,.1);color:#F3E3E0;font:600 12.5px/1 'Instrument Sans',system-ui,sans-serif;letter-spacing:0;text-transform:none;vertical-align:middle;cursor:pointer;white-space:nowrap;-webkit-tap-highlight-color:transparent}",
 ".cp-hide{display:none}",
 ":root.lights .cp-hide{background:rgba(122,20,34,.08);color:#7A1422}",
 ".cp-hn{display:none;align-items:center;gap:6px}.cp-hn svg{width:11px;height:11px;opacity:.8}",
 "html.cp.ap .cp-hw{display:none}html.cp.ap .cp-hn{display:inline-flex}",
 "html.cp.ap #splices h1 .sc-tag" + X + ",html.cp.ap #b-ask-t .lo-stag" + X + ",html.cp.ap.cp-e-mix .apx-th .apx-cnt.cp-c-mix" + X + ",html.cp.ap.cp-e-call .apx-th .apx-cnt.cp-c-call" + X + "{display:none!important}",
 "html.cp.ap .cp-hide{height:28px;padding:0 10px 0 11px;margin-left:10px;font-size:12px}html.cp.ap .apx-th .cp-hide{margin-left:auto;padding:0 8px 0 9px}html.cp.ap .apx-th{gap:6px}",
 "html.cp.ap .apx-th .cp-hide{flex:none}html.cp.ap .apx-th .apx-tabs{flex:none}",
 "html.cp.ap .cp-hide.cp-t1 .cp-hn svg{display:none}html.cp.ap .apx-th .cp-hide.cp-t1{padding:0 10px}",
 "html.cp.ap .apx-th .cp-hide.cp-t2{width:28px;padding:0;justify-content:center}html.cp.ap .cp-hide.cp-t2 .cp-hn{font-size:0;gap:0}html.cp.ap .cp-hide.cp-t2 .cp-hn svg{display:block}",
 /* phone windows: the title row has no room to spare, and the mark and the key stay on the page behind */
 "html.cp.ap #h-wv-t .cp-tag .sc-i{display:none}html.cp.ap.apx-w-world #h-wv-t .cp-tag" + X + ",html.cp.ap.apx-w-ask #b-ask-t .cp-hide" + X + "{display:none!important}",
 "html.cp.ap.cp-e-splices:not(.cp-splices) #splices .sc-wrap{width:100%!important;box-sizing:border-box!important}",
 /* the phone House is a fixed screen and gives Splices a set height: the blank card fits it, the reel drawing gives way first */
 "html.cp.ap.apx:not(.apx-w-splice) .cp-spl{flex:0 1 auto;min-height:0;display:flex;flex-direction:column;margin-bottom:14px}",
 "html.cp.ap.apx:not(.apx-w-splice) .cp-spl>div:first-child{flex:none}",
 "html.cp.ap.apx:not(.apx-w-splice) .cp-spl-card{flex:0 1 auto;min-height:0}",
 "html.cp.ap.apx:not(.apx-w-splice) .cp-spl-top,html.cp.ap.apx:not(.apx-w-splice) .cp-spl-ft{flex:none}",
 "html.cp.ap.apx:not(.apx-w-splice) .cp-reel{flex:0 1 auto;min-height:0;width:auto;max-width:100%}",
 /* steps the card takes when the space is short (fit() picks the first that fits): 1 no reel, 2 no counts either, 3 one row, 4 one short row */
 ".cp-spl:is(.cp-f1,.cp-f2,.cp-f3,.cp-f4) .cp-reel,.cp-spl:is(.cp-f2,.cp-f3,.cp-f4) .cp-spl-top,.cp-spl:is(.cp-f3,.cp-f4)>div:first-child{display:none!important}",
 ".cp-spl.cp-f2 .cp-spl-card{padding:14px 16px 16px}.cp-spl:is(.cp-f3,.cp-f4) .cp-spl-card{border-radius:18px;padding:12px 14px}",
 ".cp-spl:is(.cp-f3,.cp-f4) .cp-spl-ft small.cp-s{display:none}.cp-spl:is(.cp-f3,.cp-f4) .cp-see{height:36px;padding:0 12px;font-size:13px}",
 "html.cp.ap.apx:not(.apx-w-splice) .cp-spl.cp-f4{flex:none;margin-bottom:6px}html.cp.ap.apx:not(.apx-w-splice) .cp-spl.cp-f4 .cp-spl-card{flex:none;padding:6px 6px 6px 14px;border-radius:16px}.cp-spl.cp-f4 .cp-spl-ft>span{min-width:0}.cp-spl.cp-f4 .cp-spl-ft b.cp-t{display:block;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.cp-spl.cp-f4 .cp-see{height:32px;flex:none}",
 /* World's View: marked */
 "html.cp #h-wv-t .cp-tag{display:inline-flex!important}",
 /* the switch in the i */
 ".cp-swr{display:flex;align-items:center;justify-content:space-between;gap:16px;margin:12px -4px -2px;padding:10px 12px;border-radius:12px;background:rgba(243,227,224,.08);font:600 14px/1 'Instrument Sans',system-ui,sans-serif}",
 ":root.lights .cp-swr{background:rgba(122,20,34,.06)}",
 ".cp-sw{all:unset;box-sizing:border-box;position:relative;flex:none;width:46px;height:28px;border-radius:14px;background:rgba(243,227,224,.22);cursor:pointer;transition:background .18s}",
 ":root.lights .cp-sw{background:rgba(42,10,16,.2)}",
 ".cp-sw::after{content:'';position:absolute;left:3px;top:3px;width:22px;height:22px;border-radius:50%;background:#F3E3E0;transition:transform .18s}",
 ":root.lights .cp-sw::after{background:#fff}",
 ".cp-sw[aria-checked=true]{background:#C8283E}.cp-sw[aria-checked=true]::after{transform:translateX(18px);background:#fff}"
].join("\n");
(D.head || R).appendChild(css);

var EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.8"/></svg>';
function see(k) { return '<button type="button" class="cp-see" data-k="' + k + '">' + EYE + 'See a sample</button>'; }
function tx(t, s) { return '<b class="cp-t">' + t + '</b><small class="cp-s">' + s + '</small>'; }
/* the joined reel, with nothing on it: two spools and the tape between */
function reel(dash) {
 var d = dash ? ' stroke-dasharray="5 6"' : "";
 return '<svg class="cp-reel" viewBox="0 0 300 120" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"' + d + '><circle cx="70" cy="60" r="48"/><circle cx="70" cy="60" r="34"/><circle cx="70" cy="60" r="20"/><circle cx="70" cy="60" r="7"/><circle cx="230" cy="60" r="48"/><circle cx="230" cy="60" r="34"/><circle cx="230" cy="60" r="20"/><circle cx="230" cy="60" r="7"/><path d="M70 12C150 12 150 108 230 108"/></svg>';
}
function mk(tag, cls, k, html) { var e = D.createElement(tag); e.className = cls; e.setAttribute("data-k", k); e.innerHTML = html; return e; }
function hide(k) { var b = D.createElement("button"); b.type = "button"; b.className = "cp-hide"; b.setAttribute("data-k", k); b.setAttribute("aria-label", "Hide sample"); b.innerHTML = '<span class="cp-hw">Hide sample</span><span class="cp-hn">Sample<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="m4.5 4.5 7 7M11.5 4.5l-7 7"/></svg></span>'; return b; }
function once(host, sel, make, before) { if (!host || host.querySelector(sel)) return; var e = make(); if (!e) return; if (before) host.insertBefore(e, before); else host.appendChild(e); }

/* the two sample saved answers, for a device whose own copies were removed: See a sample still fills Saved, in place */
var SV = [["When do I go still?", "10", "minutes each, your 3 longest still stretches", [["conjuring", "The Conjuring"], ["whiplash", "Whiplash"], ["lalaland", "La La Land"], ["sing", "Sing Street"]]], ["Who do I sync with most?", "3", "Syncs each with Dev and Tara", [["whiplash", "Whiplash"], ["sing", "Sing Street"]]]];
var QST = ' style="font-family:\'Instrument Sans\',system-ui,sans-serif;font-style:normal;font-weight:600;letter-spacing:0"';
function svCards(phone) { var f = D.createDocumentFragment(); SV.forEach(function (v) {
 var im = v[3].map(function (m) { return phone ? '<img src="img/p-' + m[0] + '.jpg" alt="' + m[1] + '">' : '<span class="cm" title="' + m[1] + '"><img src="img/p-' + m[0] + '.jpg" alt="" loading="lazy"><span class="sr">' + m[1] + '</span></span>'; }).join("");
 f.appendChild(phone ? mk("article", "ap-crit cp-e cp-sv", "smp", '<div class="ap-ct"><span class="ap-src"></span><span class="ap-tag">Sample</span></div><blockquote' + QST + '>\u201C' + v[0] + '\u201D</blockquote><p><b>' + v[1] + '</b><span class="ap-ph">' + v[2] + '</span></p><div class="ap-cf"><span class="ap-cms">' + im + '</span></div>')
  : mk("article", "sc-card crit cp-e cp-sv", "smp", '<div class="ct"><span class="csrc"></span><span class="sc-tag">Sample</span></div><blockquote class="cq"' + QST + '>\u201C' + v[0] + '\u201D</blockquote><p class="ca"><b class="ad-n">' + v[1] + '</b>' + v[2] + '</p><div class="cf"><span class="cms">' + im + '</span></div>')); });
 return f; }
function mount() {
 var hand = R.classList.contains("ap"); flags();
 /* Room: the Rack as an empty shelf */
 once($("rack"), ".cp-shelf", function () { return mk("div", "cp-e cp-shelf", "rack",
  '<div class="cp-slot"><span class="cp-head" aria-hidden="true"></span><span class="cp-tx">' + tx("Your first cassette", "WIRE a film to fill it") + '</span><span class="cp-win" aria-hidden="true"><svg viewBox="0 0 116 50" fill="none" aria-hidden="true"><g stroke="currentColor" stroke-width="1.2" opacity=".5"><circle cx="30" cy="25" r="15"/><circle cx="86" cy="25" r="15"/></g><g fill="currentColor" opacity=".7"><circle cx="30" cy="25" r="5"/><circle cx="86" cy="25" r="5"/></g></svg></span></div>'); });
 /* its "See a sample" sits by the Rack's heading, as words (APP-45) */
 var rh = D.querySelector("#racksec .rhead"); if (rh) once(rh, ".cp-see[data-k=rack]", function () { var t = D.createElement("template"); t.innerHTML = see("rack"); t.content.firstChild.classList.add("cp-seet"); return t.content.firstChild; });
 if ($("rackh")) once($("rackh"), ".cp-hide", function () { return hide("rack"); });
 /* Room, laptop: saved CritAIsism as unwritten cards */
 var cr = $("crow");
 if (cr) { once(cr, ".cp-q", function () { var f = D.createDocumentFragment();
   f.appendChild(mk("article", "sc-card crit cp-e cp-q", "saved", '<span class="cp-qm" aria-hidden="true">\u201C</span><span class="cp-ln" aria-hidden="true"><i></i><i></i></span><span>' + tx("Your saved answers", REAL ? "Save one in the Booth" : "Needs your first Watch") + '</span>'));
   f.appendChild(mk("article", "sc-card crit cp-e cp-q cp-q2", "saved", see("ask"))); return f; }, cr.firstChild);
  once(cr, ".cp-sv", function () { return svCards(false); });
  once(D.querySelector("#criticism h2"), ".cp-hide", function () { return hide("ask"); }); }
 /* House: the Splice card with nobody in it */
 var sw = D.querySelector("#splices .sc-wrap");
 if (sw && $("h-deck")) { once(sw, ".cp-spl", function () { return mk("div", "cp-e cp-spl", "splices",
   '<div><span class="cp-spl-tab"><i aria-hidden="true"></i><span>' + tx("Your first Splice", "Not watched yet") + '</span></span></div>' +
   '<div class="cp-spl-card"><div class="cp-spl-top"><span class="cp-cnt" aria-hidden="true"><span><b>0</b>Syncs</span><span><b>0</b>Asyncs</span></span><span class="cp-seats" aria-hidden="true"><i></i><i></i><i></i><i></i></span></div>' + reel(false) +
   '<div class="cp-spl-ft"><span>' + tx("Watch a film together", "Everyone\u2019s Reels join here") + '</span>' + see("splices") + '</div></div>'); });
  once(D.querySelector("#splices h1"), ".cp-hide", function () { return hide("splices"); }); }
 var wv = $("h-wv-t");
 if (wv && !wv.querySelector(".cp-tag")) { var t = D.createElement("span"); t.className = "sc-tag lo-stag cp-tag"; t.innerHTML = 'Sample<button type="button" class="sc-i" data-i-title="Sample" aria-label="What is Sample?" data-i="Made-up Watch counts and Reels, so you can see how the World reads a film. Real ones replace them once enough Watches are shared."></button>'; wv.appendChild(D.createTextNode(" ")); wv.appendChild(t); }
 /* Booth: CritAIque */
 var ob = $("b-obj"), sv = D.querySelector("#ap-saved .ap-crow");
 if (hand && sv) once(sv, ".cp-sv", function () { return svCards(true); });
 if (hand) { if (sv) once(sv, ".cp-q", function () { var f = D.createDocumentFragment();
   f.appendChild(mk("article", "ap-crit cp-e cp-q", "saved", '<span class="cp-qm" aria-hidden="true">\u201C</span><span class="cp-ln" aria-hidden="true"><i></i><i></i></span><span>' + tx("Your saved answers", REAL ? "Save one in the Booth" : "Needs your first Watch") + '</span>'));
   f.appendChild(mk("article", "ap-crit cp-e cp-q cp-q2", "saved", see("ask"))); return f; }); }
 else if (ob) once(ob, ".cp-askrow", function () { return mk("div", "cp-e cp-askrow", "ask", '<span>' + tx("CritAIque reads your Rack", "Needs your first Watch") + '</span>' + see("ask")); });
 once($("b-ask-t"), ".cp-hide", function () { return hide("ask"); });
 /* Booth: Mixtapes, the app's own tape with nothing written on it */
 var sh = $("b-shelf"), first = sh && sh.querySelector("li:not(.cp-e) .b-cs:not(.b-blank)");
 if (sh && first) once(sh, ".cp-e", function () { var f = D.createDocumentFragment(), li = D.createElement("li"); li.className = "cp-e"; li.setAttribute("data-k", "mix");
   var c = first.cloneNode(true); c.classList.remove("is-on"); c.classList.add("cp-blank"); c.removeAttribute("aria-controls"); c.removeAttribute("aria-expanded"); c.setAttribute("tabindex", "-1"); c.setAttribute("aria-hidden", "true");
   var m = c.querySelector(".b-cs-m"); if (m) m.textContent = "Blank tape"; var a = c.querySelector(".ap-mct"); if (a) a.textContent = "Blank tape"; if (a && m) m.textContent = "Nothing cut yet";
   li.appendChild(c); f.appendChild(li); f.appendChild(mk("li", "cp-e cp-etx", "mix", tx("No Mixtapes yet", "Needs two Watches") + see("mix"))); return f; }, sh.firstChild);
 /* Booth: Before you watch, a poster drawn in pencil */
 var pg = $("b-prog");
 if (pg && pg.children.length) once(pg, ".cp-e", function () { var f = D.createDocumentFragment();
   f.appendChild(mk("li", "cp-e", "call", '<div class="cp-po" aria-hidden="true">' + reel(true) + '<em>In pencil</em></div>'));
   f.appendChild(mk("li", "cp-e cp-etx", "call", tx("No pencil calls yet", "Needs three Watches") + see("call"))); return f; }, pg.firstChild);
 once($("b-mx-t"), ".cp-hide", function () { return hide("mix"); }); once($("b-call-t"), ".cp-hide", function () { return hide("call"); });
 /* phones: the two-part switch carries the count; it follows the part that shows */
 var th = D.querySelector(".apx-th"), cnt = th && th.querySelector(".apx-cnt");
 if (th && cnt) { var isCall = $("b-mixtapes") && getComputedStyle($("b-mixtapes")).display === "none"; cnt.classList.toggle("cp-c-mix", !isCall); cnt.classList.toggle("cp-c-call", !!isCall);
  var hb = th.querySelector(".cp-hide"), want = isCall ? "call" : "mix"; if (!hb) { hb = hide(want); th.appendChild(hb); } hb.setAttribute("data-k", want);
  /* a narrow phone or large text: the key gives up its cross, then its word, before it is ever cut */
  if (W.ScenapseApxRow) W.ScenapseApxRow();   /* shared/app-split.js fits the whole row, the i beside the switch included */
  else { hb.classList.remove("cp-t1", "cp-t2"); var lim = th.getBoundingClientRect().right + .5;
   if (hb.getBoundingClientRect().right > lim) { hb.classList.add("cp-t1"); if (hb.getBoundingClientRect().right > lim) hb.classList.add("cp-t2"); } } }
}

/* a question asked before the first Watch: no made-up answer. A short note under the box says what it needs. */
var needT = 0;
function needOff() { clearTimeout(needT); var n = D.querySelector(".cp-need"); if (n) n.remove(); }
function needOn() {
 var form = $("b-form"); if (!form) return; needOff(); R.classList.remove("apx-ddon");
 if (W.getComputedStyle(form).position === "static") form.style.position = "relative";
 var n = mk("div", "cp-need", "ask", '<span>' + tx("Needs your first Watch", "Answers come from your own Reels") + '</span>' + see("ask")); n.setAttribute("role", "status");
 form.appendChild(n); needT = setTimeout(needOff, 6000);
}
function bare() { return R.classList.contains("cp-e-ask") && !R.classList.contains("cp-ask"); }
D.addEventListener("click", function (e) {
 if (!e.target.closest) return; if (!e.target.closest(".cp-need")) needOff(); else if (e.target.closest(".cp-see")) setTimeout(needOff, 0);
 var b = e.target.closest("#b-qs button"); if (!b || b.hasAttribute("data-go") || !bare()) return;
 e.preventDefault(); e.stopImmediatePropagation(); var f = $("b-fld"); if (f) { f.value = (b.getAttribute("data-q") || b.textContent || "").trim(); f.blur(); } needOn();
}, true);
D.addEventListener("submit", function (e) {
 if (!e.target || e.target.id !== "b-form" || !bare()) return; var f = $("b-fld"); if (!f || !f.value.trim()) return;
 e.preventDefault(); e.stopImmediatePropagation(); f.blur(); needOn();
}, true);
function apply() { KEYS.forEach(function (k) { R.classList.toggle("cp-" + k, !!S[k]); }); mount(); try { W.dispatchEvent(new Event("resize")); } catch (e) {} }
function set(k, on) { if (on) S[k] = 1; else delete S[k]; save(); apply(); }

D.addEventListener("click", function (e) {
 var b = e.target.closest && e.target.closest(".cp-see,.cp-hide");
 if (b) { e.preventDefault(); e.stopPropagation(); set(b.getAttribute("data-k"), b.classList.contains("cp-see")); return; }
 var s = e.target.closest && e.target.closest(".cp-sw");
 if (s) { e.preventDefault(); e.stopPropagation(); var on = s.getAttribute("aria-checked") !== "true"; s.setAttribute("aria-checked", on ? "true" : "false"); var k = s.getAttribute("data-k"); setTimeout(function () { set(k, on); }, 180); }
}, true);

/* the switch in the i: the part's own i, or the i on its Sample mark */
function keyOf(btn) {
 if (btn.classList.contains("apx-i")) return btn.getAttribute("data-k") || "";   /* phones: the i beside the Booth's two-part switch */
 if (btn.closest("#h-wv-t")) return "";
 if (btn.closest("#rackh")) return "rack"; if (btn.closest("#splices h1")) return "splices"; if (btn.closest("#b-ask-t") || btn.closest("#criticism")) return "ask";
 if (btn.closest("#b-mx-t")) return "mix"; if (btn.closest("#b-call-t")) return "call"; return "";
}
function addSwitch(btn) {
 var k = keyOf(btn), p = $("sc-ipop"); if (!k || !p || !R.classList.contains("cp-e-" + k) || p.querySelector(".cp-swr")) return;
 var r = D.createElement("div"); r.className = "cp-swr"; r.innerHTML = '<span id="cp-swl">Show samples</span><button type="button" class="cp-sw" role="switch" aria-labelledby="cp-swl" aria-checked="' + (S[k] ? "true" : "false") + '" data-k="' + k + '"></button>';
 p.appendChild(r);
 var br = btn.getBoundingClientRect(), ph2 = p.offsetHeight; if (parseFloat(p.style.top) + ph2 > innerHeight - 12) p.style.top = Math.max(12, br.top - ph2 - 10) + "px";
}
function onI(e) { var b = e.target.closest && e.target.closest(".sc-i"); if (b) setTimeout(function () { if (b.getAttribute("aria-expanded") === "true") addSwitch(b); }, 0); }
D.addEventListener("click", onI, true); D.addEventListener("pointerover", function (e) { if (e.pointerType === "mouse") onI(e); });

var due = 0;
function soon() { if (due) return; due = setTimeout(function () { due = 0; mount(); fitWatch(); fitSoon(); }, 120); }
/* the phone House gives Splices a set height: take the fullest form of the blank card that fits it whole */
var fitT = 0;
function fit() {
 var e = D.querySelector(".cp-spl"), sec = $("splices"); if (!e || !sec) return;
 var split = R.classList.contains("ap") && R.classList.contains("apx") && !R.classList.contains("apx-w-splice"), card = e.querySelector(".cp-spl-card"), reel = e.querySelector(".cp-reel"), ft = e.querySelector(".cp-spl-ft"), n = 0;
 function put(k) { for (var i = 1; i < 5; i++) e.classList.toggle("cp-f" + i, i === k); }
 if (!split || !card || !ft || !e.offsetParent) { put(0); return; }
 for (; n < 5; n++) { put(n); if (card.getBoundingClientRect().bottom <= sec.getBoundingClientRect().bottom - 10 && ft.getBoundingClientRect().bottom <= card.getBoundingClientRect().bottom - 10 && (n || (reel && reel.getBoundingClientRect().height >= 46))) break; }
 if (n > 4) put(4);
}
/* phones: the round bug key floats over the page. A See a sample key it would cover gets smaller, then loses its eye. */
function dodge() {
 var fab = $("bug-fab"); if (!R.classList.contains("ap")) return; if (fab && fab.dataset.clear === "0") fab = null;
 [].forEach.call(D.querySelectorAll(".cp-see"), function (b) {
  b.classList.remove("cp-dg", "cp-dg2"); if (!fab || !fab.offsetParent || !b.offsetParent) return; var f = fab.getBoundingClientRect();
  function hit() { var r = b.getBoundingClientRect(); return r.right > f.left - 6 && r.left < f.right && r.bottom > f.top - 4 && r.top < f.bottom + 4; }
  if (hit()) { b.classList.add("cp-dg"); if (hit()) b.classList.add("cp-dg2"); } });
}
/* phones: the Sample key beside CritAIque stops before the projector at the right of that heading */
function askKey() {
 var h = $("b-ask-t"), k = h && h.querySelector(".cp-hide"); if (!k || !R.classList.contains("ap")) return; k.classList.remove("cp-tc", "cp-t1", "cp-t2"); if (!k.offsetParent) return;
 /* the key keeps its cross (without it nothing says the sample can be hidden): it tightens first, and only then gives up its word */
 var pj = D.querySelector("#b-stage .b-proj"), pr = pj && pj.offsetParent ? pj.getBoundingClientRect() : null, lim = (pr && pr.width > 0 ? pr.left : R.clientWidth - 76) - 4;   /* the projector is drawn about 76 px in from the right */
 if (k.getBoundingClientRect().right > lim) { k.classList.add("cp-tc"); if (k.getBoundingClientRect().right > lim) k.classList.add("cp-t2"); }
}
function fitSoon() { clearTimeout(fitT); fitT = setTimeout(function () { fit(); dodge(); askKey(); }, 80); }
/* the space Splices gets can change with no resize (the top inset arrives late, the page is shown inside the tab frame) */
var fitRO = null;
function fitWatch() { var sec = $("splices"); if (fitRO || !sec || !W.ResizeObserver) return; try { fitRO = new ResizeObserver(fitSoon); fitRO.observe(sec); fitRO.observe(R); } catch (e) {} }
W.addEventListener("resize", fitSoon); W.addEventListener("load", fitSoon); try { D.fonts && D.fonts.ready.then(fitSoon); } catch (e) {}
function go() { apply(); try { new MutationObserver(soon).observe(D.body, { childList: true, subtree: true }); new MutationObserver(soon).observe(R, { attributes: true, attributeFilter: ["class"] }); } catch (e) {} }
if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", go); else go();
W.addEventListener("load", apply);
D.addEventListener("click", function () { setTimeout(mount, 60); setTimeout(mount, 400); });
W.ScenapseSamples = { set: set, state: function () { return S; } };
})();
