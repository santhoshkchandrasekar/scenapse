/* Scenapse: the cassette's own menu (CAS-24). The three dots at the end of the Cassette page's top row open it.
   Everything in it is about the cassette on the page, nothing about the app:
     Share              the share sheet (shared/share.js)
     Watch it again     a new ticket with this film filled in (shared/plan.js, fetched on the first press)
     Edit details       when, where and who was there, as the viewer says (PUT /api/watches/{id}/details)
     Something's wrong  the bug report, already tagged with the film, the side and the minute (shared/bugreport.js)
     Delete cassette    last, and it asks first (shared/bin.js)
   A row shows only when it can do its job: a film the Rack is dressed with has no Edit and no Delete, a signed-out
   page no ticket.
   ScenapseCasMenu.mount(key, ctx)   ctx() gives { id, title, kind, year, poster, side, canShare } for the film on the page. */
(function (W) {
"use strict";
var D = document, R = D.documentElement;
function svg(p) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + "</svg>"; }
var IC = {
 back: svg('<path d="M9 7 4.500 11.500 9 16"/><path d="M4.500 11.500H14a5.500 5.500 0 0 1 0 11h-2"/>'),
 share: svg('<path d="M12 15V3.800M7.800 7.600 12 3.500l4.200 4.100"/><path d="M6.500 11.500H5.800a1.800 1.800 0 0 0-1.800 1.800v5.400a1.800 1.800 0 0 0 1.800 1.800h12.400a1.800 1.800 0 0 0 1.800-1.800v-5.400a1.800 1.800 0 0 0-1.800-1.800h-.700"/>'),
 again: svg('<path d="M3 7.500A1.500 1.500 0 0 1 4.500 6h15A1.500 1.500 0 0 1 21 7.500V10a2 2 0 0 0 0 4v2.500a1.500 1.500 0 0 1-1.500 1.500h-15A1.500 1.500 0 0 1 3 16.500V14a2 2 0 0 0 0-4Z"/><path d="M15 6v12" stroke-dasharray="2 2.200"/>'),
 edit: svg('<path d="M4 20h4.200L19.300 8.900a2 2 0 0 0 0-2.800l-1.400-1.400a2 2 0 0 0-2.800 0L4 15.800V20z"/><path d="m13.500 6.300 4.200 4.200"/>'),
 wrong: svg('<path d="M5 21V4.500"/><path d="M5 5c2.300-1.300 4.700-1.300 7 0s4.700 1.300 7 0v9c-2.300 1.300-4.700 1.300-7 0s-4.700-1.300-7 0"/>'),
 del: svg('<path d="M4.500 7h15M9.500 7V5.200a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1V7M6.500 7l.8 11.300a1.600 1.600 0 0 0 1.600 1.500h6.200a1.600 1.600 0 0 0 1.600-1.500L17.500 7M10.200 10.800v5.400M13.800 10.800v5.400"/>'),
 when: svg('<rect x="3.500" y="5" width="17" height="15" rx="3"/><path d="M3.500 10h17M8 3v4M16 3v4"/>'),
 where: svg('<path d="M12 21s6.500-5.600 6.500-11a6.500 6.500 0 0 0-13 0C5.500 15.400 12 21 12 21z"/><circle cx="12" cy="10" r="2.400"/>'),
 who: svg('<circle cx="9" cy="9" r="3.200"/><path d="M3.500 19c.6-3.200 2.800-5 5.500-5s4.900 1.800 5.500 5"/><circle cx="17" cy="9.500" r="2.400"/><path d="M16.500 14.200c2.200.1 3.700 1.600 4.200 4.300"/>'),
 x: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3.500 3.500l9 9M12.500 3.500l-9 9"/></svg>'
};
var DISP = "var(--display,'Bricolage Grotesque',system-ui,sans-serif)";
var CSS =
 /* the menu: one floating surface in the other panels' tone (velvet into ember with the lights off, BRD-22: --card-bg is set only then), rows told apart by space alone (no lines, no outlines) */
 ".cm-pop{--cm-bg:var(--lo-float,#321112);--cm-fg:#F3E3E0;--cm-mut:rgba(243,227,224,.66);--cm-well:rgba(243,227,224,.08);--cm-red:#FF8E8E;" +
 "position:fixed;z-index:1400;box-sizing:border-box;display:block;width:max-content;min-width:232px;max-width:calc(100vw - 24px);padding:8px;border-radius:22px;background:var(--card-bg,var(--cm-bg));color:var(--cm-fg);box-shadow:0 30px 60px -24px rgba(0,0,0,.85);" +
 "opacity:0;transform:translateY(-6px) scale(.97);transform-origin:calc(100% - 22px) 0;transition:opacity .16s ease,transform .2s cubic-bezier(.2,.7,.2,1)}" +
 ":root.lights .cm-pop{--cm-bg:#FFFFFF;--cm-fg:#2A0A10;--cm-mut:#6E4A43;--cm-well:#FAF1EB;--cm-red:#B3192E;box-shadow:0 30px 60px -24px rgba(42,10,16,.45)}" +
 ".cm-pop.cm-on{opacity:1;transform:none}" +
 /* a first-visit hint never lies over the open menu */
 "html.cm-open .sc-hint{display:none!important}" +
 ".cm-pop button{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:14px;width:100%;min-height:48px;padding:0 18px 0 14px;border-radius:14px;cursor:pointer;font:600 16px/1.2 var(--body,system-ui,sans-serif);white-space:nowrap;-webkit-tap-highlight-color:transparent;transition:background-color .14s}" +
 ".cm-pop button svg{flex:none;width:22px;height:22px;color:var(--cm-mut)}" +
 "@media (hover:hover){.cm-pop button:hover{background:var(--cm-well)}}.cm-pop button:focus-visible{background:var(--cm-well);outline:2px solid currentColor;outline-offset:-2px}.cm-pop button:active{background:var(--cm-well)}" +
 ".cm-pop button.cm-del{margin-top:8px;color:var(--cm-red)}.cm-pop button.cm-del svg{color:inherit}" +
 "@media (prefers-reduced-motion:reduce){.cm-pop,.cm-ed,.cm-card{transition:none!important}}" +
 /* Edit details: the ticket's three facts, each a labelled row of proper controls */
 ".cm-ed{position:fixed;inset:0;z-index:1500;display:grid;place-items:center;padding:24px;background:rgba(10,3,5,.62);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);opacity:0;transition:opacity .22s ease}.cm-ed.cm-on{opacity:1}" +
 ".cm-card{--cm-bg:var(--lo-float,#321112);--cm-fg:#F3E3E0;--cm-mut:rgba(243,227,224,.66);--cm-well:rgba(243,227,224,.08);--cm-btn:#C8283E;--cm-btnfg:#F3E3E0;--cm-bad:#FF8E8E;" +
 "box-sizing:border-box;width:min(460px,100%);max-height:calc(100svh - 48px);overflow:auto;padding:22px;border-radius:26px;background:var(--card-bg,var(--cm-bg));color:var(--cm-fg);box-shadow:0 40px 80px -30px rgba(0,0,0,.8);transform:translateY(14px) scale(.985);transition:transform .28s cubic-bezier(.2,.7,.2,1);color-scheme:dark}" +
 ":root.lights .cm-card{--cm-bg:#FFFFFF;--cm-fg:#2A0A10;--cm-mut:#6E4A43;--cm-well:#FAF1EB;--cm-btn:#7A1422;--cm-btnfg:#F7EDE9;--cm-bad:#B3192E;color-scheme:light}" +
 ".cm-ed.cm-on .cm-card{transform:none}" +
 ".cm-top{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 0 4px}.cm-top h3{margin:0;font:700 21px/1.15 " + DISP + ";letter-spacing:-.02em}" +
 ".cm-film{margin:0 0 8px;font:500 14px/1.4 var(--body,system-ui,sans-serif);color:var(--cm-mut);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
 ".cm-x{all:unset;box-sizing:border-box;width:40px;height:40px;margin:-6px -8px -6px 0;border-radius:50%;display:grid;place-items:center;cursor:pointer;color:var(--cm-mut)}.cm-x svg{width:16px;height:16px}" +
 "@media (hover:hover){.cm-x:hover{background:var(--cm-well);color:var(--cm-fg)}}" +
 ".cm-f{margin:16px 0 0;padding:0;border:0;min-width:0}.cm-f>.cm-l{display:flex;align-items:center;gap:8px;margin:0 0 8px;padding:0;font:500 14px/1 var(--body,system-ui,sans-serif);color:var(--cm-mut)}.cm-f>.cm-l svg{width:16px;height:16px}" +
 ".cm-2{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:8px}" +
 ".cm-in{all:unset;box-sizing:border-box;display:block;width:100%;min-width:0;height:48px;padding:0 16px;border-radius:14px;background:var(--cm-well);color:var(--cm-fg);font:500 16px/48px var(--body,system-ui,sans-serif)}" +
 ".cm-in::placeholder{color:var(--cm-mut);opacity:1}.cm-in:focus-visible,.cm-seg button:focus-visible,.cm-b:focus-visible,.cm-x:focus-visible,.cm-chip button:focus-visible{outline:2px solid currentColor;outline-offset:2px}" +
 ".cm-seg{display:grid;grid-template-columns:1fr 1fr;gap:4px;margin:0 0 8px;padding:4px;border-radius:99px;background:var(--cm-well)}" +
 ".cm-seg button{all:unset;box-sizing:border-box;height:40px;border-radius:99px;text-align:center;cursor:pointer;font:700 14px/40px " + DISP + ";color:var(--cm-mut);transition:background-color .18s,color .18s}.cm-seg button[aria-pressed='true']{background:var(--cm-fg);color:var(--cm-bg)}" +
 ".cm-chips{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 8px}.cm-chips:empty{display:none}" +
 ".cm-chip{display:inline-flex;align-items:center;gap:2px;height:40px;padding:0 4px 0 14px;border-radius:99px;background:var(--cm-well);font:600 15px/1 " + DISP + ";max-width:100%}.cm-chip span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
 ".cm-chip button{all:unset;box-sizing:border-box;flex:none;width:32px;height:32px;border-radius:50%;display:grid;place-items:center;cursor:pointer;color:var(--cm-mut)}.cm-chip button svg{width:11px;height:11px}" +
 ".cm-seats{margin:0;font:500 16px/1.4 var(--body,system-ui,sans-serif)}.cm-seats small{display:block;margin-top:2px;font:500 13px/1.4 var(--body,system-ui,sans-serif);color:var(--cm-mut)}" +
 ".cm-msg{min-height:18px;margin:12px 0 0;text-align:center;font:500 13px/1.4 var(--body,system-ui,sans-serif);color:var(--cm-bad)}" +
 ".cm-acts{display:grid;grid-template-columns:repeat(auto-fit,minmax(0,1fr));gap:8px;margin:8px 0 0}" +
 ".cm-b{all:unset;box-sizing:border-box;height:48px;padding:0 14px;border-radius:99px;text-align:center;cursor:pointer;white-space:nowrap;font:700 15px/48px " + DISP + ";color:var(--cm-fg);background:var(--cm-well);transition:transform .16s,filter .16s}" +
 ".cm-b.main{background:var(--cm-btn);color:var(--cm-btnfg)}.cm-b:active{transform:scale(.97)}.cm-b[hidden]{display:none}.cm-b:disabled{opacity:.55;cursor:progress}@media (hover:hover){.cm-b:hover{filter:brightness(1.1)}}" +
 "@media (max-width:640px){.cm-ed{padding:0;place-items:end center}.cm-card{width:100%;max-height:calc(100svh - 28px);border-radius:26px 26px 0 0;padding:18px 16px calc(16px + var(--sai-bottom,env(safe-area-inset-bottom,0px)));transform:translateY(100%)}}";
function css() { if (D.getElementById("sc-casmenu-css")) return; var s = D.createElement("style"); s.id = "sc-casmenu-css"; s.textContent = CSS; (D.head || R).appendChild(s); }
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
function L() { return W.ScenapseLive; }
function mine(id) { try { return W.ScenapseBin ? W.ScenapseBin.mine(id) : null; } catch (e) { return null; } }
function signed() { var l = L(); return !!(l && l.signed && l.api) && !(W.ScenapsePeek && W.ScenapsePeek.on); }
function pad(n) { return ("0" + n).slice(-2); }

/* ---------- which rows this cassette gets ---------- */
function rows(f) {
 var r = mine(f.id), out = [];
 if (f.canShare && W.ScenapseShare) out.push({ k: "share", t: "Share", i: IC.share });
 if (signed()) out.push({ k: "again", t: "Watch it again", i: IC.again });
 /* "It didn't work for me" was pressed on an unfinished film and its Introspect begun: the way back to Continue (APP-53) */
 if (r && r.live && r.live.undo && signed()) out.push({ k: "back", t: "Changed my mind", i: IC.back });
 if (r && r.live && signed()) out.push({ k: "edit", t: "Edit details", i: IC.edit });
 if (W.scBug) out.push({ k: "wrong", t: "Something\u2019s wrong", i: IC.wrong });
 if (r) out.push({ k: "del", t: "Delete cassette", i: IC.del });
 return out;
}

/* ---------- the menu ---------- */
var pop = null, popKey = null;
function shut(focus) {
 if (!pop) return;
 var p = pop, k = popKey; pop = null; popKey = null;
 p.classList.remove("cm-on"); R.classList.remove("cm-open"); setTimeout(function () { p.remove(); }, 200);
 D.removeEventListener("keydown", onKey, true); D.removeEventListener("pointerdown", onOut, true); W.removeEventListener("resize", onGone); W.removeEventListener("scroll", onGone, true);
 if (k) { k.setAttribute("aria-expanded", "false"); if (focus) try { k.focus({ preventScroll: true }); } catch (e) {} }
}
function onGone() { shut(false); }
function onOut(e) { if (pop && !pop.contains(e.target) && !(popKey && popKey.contains(e.target))) shut(false); }
function onKey(e) {
 if (!pop) return;
 var k = e["key"], b = [].slice.call(pop.querySelectorAll("button")), at = b.indexOf(D.activeElement);
 if (k === "Escape") { e.preventDefault(); e.stopPropagation(); shut(true); }
 else if (k === "ArrowDown") { e.preventDefault(); b[(at + 1) % b.length].focus(); }
 else if (k === "ArrowUp") { e.preventDefault(); b[(at + b.length - 1) % b.length].focus(); }
 else if (k === "Home") { e.preventDefault(); b[0].focus(); }
 else if (k === "End") { e.preventDefault(); b[b.length - 1].focus(); }
 else if (k === "Tab") shut(false);
}
function place() {
 if (!pop || !popKey) return;
 var a = popKey.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight, vw = R.clientWidth, vh = W.innerHeight;
 /* the menu's right edge is the dots' right edge (the icon, not the key's ring), and it never leaves the screen */
 var right = Math.max(12, vw - (a.right - 11)), top = a.bottom + 6;
 if (right + w > vw - 12) right = Math.max(12, vw - 12 - w);
 if (top + h > vh - 12) top = Math.max(12, vh - 12 - h);
 pop.style.right = right + "px"; pop.style.top = top + "px";
}
function open(key, ctx) {
 var f = ctx(); if (!f) return;
 var list = rows(f); if (!list.length) return;
 css();
 var p = D.createElement("div"); p.className = "cm-pop"; p.id = "cm-pop"; p.setAttribute("role", "menu"); p.setAttribute("aria-label", "This cassette");
 p.innerHTML = list.map(function (r) { return '<button type="button" role="menuitem" data-k="' + r.k + '"' + (r.k === "del" ? ' class="cm-del"' : "") + ">" + r.i + "<span>" + r.t + "</span></button>"; }).join("");
 D.body.appendChild(p); pop = p; popKey = key; key.setAttribute("aria-expanded", "true"); R.classList.add("cm-open"); place();
 p.addEventListener("click", function (e) { var b = e.target.closest("button"); if (!b) return; var k = b.getAttribute("data-k"); shut(false); act(k, ctx() || f, key); });
 D.addEventListener("keydown", onKey, true); D.addEventListener("pointerdown", onOut, true); W.addEventListener("resize", onGone); W.addEventListener("scroll", onGone, true);
 requestAnimationFrame(function () { p.classList.add("cm-on"); });
 return p;
}

/* ---------- what each row does ---------- */
var SIDE = { w: "Watch", i: "Introspect", r: "Retrospect", e: "Explore" };
/* the minute the viewer is looking at, read from the card as it stands (the Unspoken and Spoken pair carry it) */
function minute() { var e = D.querySelector("#card .chap:not([hidden]) .cq small"), m = e && /(\d+:\d{2}(?::\d{2})?)/.exec(e.textContent); return m ? m[1] : ""; }
function act(k, f, key) {
 if (k === "share") W.ScenapseShare.open({ id: f.id, title: f.title, kind: f.kind });
 else if (k === "wrong") W.scBug.open({ from: ["Cassette", f.title, SIDE[f.side] || "", f.side === "r" ? minute() : ""].filter(Boolean).join(" \u00b7 ") });
 else if (k === "del") W.ScenapseBin.cassette(f.id, function () { location.href = f.back || "room.html#rack"; });
 else if (k === "back") { var rb = mine(f.id); if (rb && rb.live) L().api("/api/watches/" + rb.live.watch + "/introspect/back", { method: "POST" }).then(function () { location.href = "room.html#rack"; }, function () {}); }
 else if (k === "again") again(f, key);
 else if (k === "edit") edit(f, key);
}
/* the ticket window is the Room's own; this page fetches it on the first press and opens it with the film filled in */
var planWait = null;
function plan() {
 if (W.ScenapsePlan) return Promise.resolve(W.ScenapsePlan);
 if (planWait) return planWait;
 planWait = new Promise(function (res, rej) {
  var base = (D.querySelector('script[src*="casmenu.js"]') || {}).src || "shared/casmenu.js";
  base = base.replace(/casmenu\.js.*$/, "");
  if (!D.querySelector('link[href*="plan.css"]')) { var l = D.createElement("link"); l.rel = "stylesheet"; l.href = base + "plan.css"; D.head.appendChild(l); }
  var s = D.createElement("script"); s.src = base + "plan.js";
  s.onload = function () { if (W.ScenapsePlan) res(W.ScenapsePlan); else rej(new Error("plan")); };
  s.onerror = function () { planWait = null; rej(new Error("plan")); };
  D.head.appendChild(s);
 });
 return planWait;
}
function again(f, key) {
 plan().then(function (P) { P.open({ ref: f.ref || null, title: f.title, year: f.year || null, poster: f.poster || null }); },
  function () { if (key) key.title = "The ticket could not be opened. Try again."; });
}

/* ---------- Edit details ---------- */
var sheet = null, last = null;
function closeEd() {
 if (!sheet) return; var s = sheet; sheet = null; s.classList.remove("cm-on"); setTimeout(function () { s.remove(); }, 260);
 D.removeEventListener("keydown", edKey, true); R.style.overflow = ""; if (last && last.focus) try { last.focus({ preventScroll: true }); } catch (e) {}
}
function edKey(e) {
 if (!sheet) return; var k = e["key"];
 if (k === "Escape") { e.preventDefault(); e.stopPropagation(); closeEd(); }
 else if (k === "Tab") { var q = [].filter.call(sheet.querySelectorAll("button,input"), function (x) { return !x.disabled && !x.hidden && x.offsetParent !== null; }), a = q[0], z = q[q.length - 1]; if (e.shiftKey && D.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && D.activeElement === z) { e.preventDefault(); a.focus(); } }
}
function edit(f, key) {
 var r = mine(f.id); if (!r || !r.live) return;
 css(); if (sheet) closeEd(); last = key || D.activeElement;
 var d = new Date(r.at), onSplice = r.kind === "splice", theatre = r.mode === "Theatre", names = onSplice ? [] : (r.with || []).slice(0, 8);
 var today = new Date(), max = today.getFullYear() + "-" + pad(today.getMonth() + 1) + "-" + pad(today.getDate());
 var s = D.createElement("div"); s.className = "cm-ed"; s.id = "cm-ed"; s.setAttribute("role", "dialog"); s.setAttribute("aria-modal", "true"); s.setAttribute("aria-labelledby", "cm-ed-t");
 s.innerHTML = '<form class="cm-card" novalidate><div class="cm-top"><h3 id="cm-ed-t">Edit details</h3><button type="button" class="cm-x" aria-label="Close">' + IC.x + "</button></div>" +
  '<p class="cm-film">' + esc(f.title) + "</p>" +
  '<fieldset class="cm-f"><legend class="cm-l">' + IC.when + 'When</legend><div class="cm-2"><input class="cm-in" type="date" id="cm-d" aria-label="Date" min="2000-01-01" max="' + max + '" value="' + d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + '" required>' +
  '<input class="cm-in" type="time" id="cm-t" aria-label="Time" value="' + pad(d.getHours()) + ":" + pad(d.getMinutes()) + '" required></div></fieldset>' +
  '<fieldset class="cm-f"><legend class="cm-l">' + IC.where + 'Where</legend><div class="cm-seg" role="group" aria-label="How it was watched"><button type="button" data-m="streaming" aria-pressed="' + !theatre + '">Streaming</button><button type="button" data-m="theatre" aria-pressed="' + theatre + '">Theatre</button></div>' +
  '<input class="cm-in" type="text" id="cm-p" maxlength="60" autocomplete="off" aria-label="Place" value="' + esc(theatre ? (r.place === "Cinema" ? "" : r.place) : r.service) + '"></fieldset>' +
  '<fieldset class="cm-f"><legend class="cm-l">' + IC.who + "With</legend>" +
  (onSplice ? '<p class="cm-seats">' + esc((r.with || []).join(", ") || "Just you") + "<small>From the Splice</small></p>"
   : '<div class="cm-chips" id="cm-chips"></div><input class="cm-in" type="text" id="cm-n" maxlength="24" autocomplete="off" enterkeyhint="done" aria-label="Add a name" placeholder="Add a name">') + "</fieldset>" +
  '<p class="cm-msg" role="alert"></p>' +
  '<div class="cm-acts"><button type="button" class="cm-b" data-a="reset"' + (r.live.edited ? "" : " hidden") + '>As recorded</button><button type="submit" class="cm-b main">Save</button></div></form>';
 D.body.appendChild(s); sheet = s; R.style.overflow = "hidden";
 var $ = function (q) { return s.querySelector(q); }, msg = $(".cm-msg"), place = $("#cm-p"), chips = $("#cm-chips"), nameIn = $("#cm-n"), save = $('.cm-b.main'), reset = $('[data-a="reset"]'), mode = theatre ? "theatre" : "streaming", busy = false;
 function hint() { place.placeholder = mode === "theatre" ? "Which cinema" : "Netflix, Prime Video, a disc"; }
 function draw() {
  if (!chips) return;
  chips.innerHTML = names.map(function (n, i) { return '<span class="cm-chip"><span>' + esc(n) + '</span><button type="button" data-rm="' + i + '" aria-label="Remove ' + esc(n) + '">' + IC.x + "</button></span>"; }).join("");
  nameIn.hidden = names.length >= 8;
 }
 function add() {
  if (!nameIn) return false; var n = nameIn.value.replace(/\s+/g, " ").trim().slice(0, 24); nameIn.value = "";
  if (!n) return false;
  if (!names.some(function (x) { return x.toLowerCase() === n.toLowerCase(); }) && names.length < 8) names.push(n);
  draw(); return true;
 }
 function done() {
  /* the saved Rack is read again before the page is drawn again, so the ticket shows the new facts at once */
  try { W.localStorage.removeItem("scenapse-live:" + L().server()); } catch (e) {}
  var go = function () { location.reload(); }; setTimeout(go, 4000);
  try { Promise.resolve(L().refresh()).then(go, go); } catch (e) { go(); }
 }
 function send(req) {
  if (busy) return; busy = true; save.disabled = true; if (reset) reset.disabled = true; msg.textContent = "";
  req().then(done, function (e) { busy = false; save.disabled = false; if (reset) reset.disabled = false; msg.textContent = (e && e.status && e.status < 500 && e.message) || "That did not save. Try again in a minute."; });
 }
 hint(); draw();
 s.addEventListener("click", function (e) {
  var t = e.target;
  if (t === s || t.closest(".cm-x")) { if (!busy) closeEd(); return; }
  var m = t.closest(".cm-seg button");
  if (m) { var was = mode; mode = m.getAttribute("data-m"); [].forEach.call(s.querySelectorAll(".cm-seg button"), function (b) { b.setAttribute("aria-pressed", b === m ? "true" : "false"); }); if (was !== mode) place.value = mode === (r.live.mode || "streaming") ? r.live.service : ""; hint(); return; }
  var rm = t.closest("[data-rm]"); if (rm) { names.splice(+rm.getAttribute("data-rm"), 1); draw(); if (nameIn) nameIn.focus(); return; }
  if (t.closest('[data-a="reset"]')) send(function () { return L().api("/api/watches/" + r.live.watch + "/details", { method: "DELETE" }); });
 });
 if (nameIn) nameIn.addEventListener("keydown", function (e) { var k = e["key"]; if (k === "Enter" || k === ",") { if (nameIn.value.trim() || k === ",") e.preventDefault(); add(); } else if (k === "Backspace" && !nameIn.value && names.length) { names.pop(); draw(); } });
 $("form").addEventListener("submit", function (e) {
  e.preventDefault(); add();
  var dv = $("#cm-d").value, tv = $("#cm-t").value, dm = /^(\d{4})-(\d\d)-(\d\d)$/.exec(dv), tm = /^(\d\d):(\d\d)/.exec(tv);
  if (!dm || !tm) { msg.textContent = "Pick a date and a time."; return; }
  var at = new Date(+dm[1], +dm[2] - 1, +dm[3], +tm[1], +tm[2]).getTime();
  if (!(at <= Date.now() + 60000)) { msg.textContent = "That is in the future."; return; }
  var body = { shown_ms: at, mode: mode, place: place.value.replace(/\s+/g, " ").trim() };
  if (!onSplice) body.company = names;
  send(function () { return L().api("/api/watches/" + r.live.watch + "/details", { method: "PUT", json: body }); });
 });
 D.addEventListener("keydown", edKey, true);
 requestAnimationFrame(function () { s.classList.add("cm-on"); try { $(".cm-x").focus({ preventScroll: true }); } catch (e) {} });
}

function mount(key, ctx) {
 if (!key || key.__cm) return; key.__cm = 1;
 key.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); if (pop) shut(false); else { var p = open(key, ctx); if (p && e.detail === 0) try { p.querySelector("button").focus(); } catch (er) {} } });
 /* a cassette with nothing to offer (no row can do its job) shows no dots */
 var sync = function () { var f = ctx(); key.hidden = !f || !rows(f).length; };
 sync(); return { sync: sync, close: function () { shut(false); } };
}
W.ScenapseCasMenu = { mount: mount, rows: function (f) { return rows(f).map(function (r) { return r.k; }); } };
})(window);
