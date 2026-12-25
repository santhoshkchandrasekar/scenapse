/* Scenapse: the bin. A Viewer can delete a cassette of their own from the Rack, and leave a Splice from the House.
   The key shows for a Watch that came from the server (ids "lw<number>") and for a sample Watch the Viewer recorded
   in this browser (shared/watches.js), which is erased here alone. The films the Rack is dressed with never get one.
   Loaded by room.html and house.html after shared/live.js. It looks for the page's own parts, never for the page name. */
(function (W) {
"use strict";
var D = document;
var ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 7h15M9.5 7V5.200a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1V7M6.500 7l.800 11.300a1.600 1.600 0 0 0 1.600 1.500h6.200a1.600 1.600 0 0 0 1.600-1.500L17.500 7M10.200 10.800v5.400M13.800 10.800v5.400"/></svg>';
function css() {
 if (D.getElementById("sc-bin-css")) return;
 var s = D.createElement("style"); s.id = "sc-bin-css";
 s.textContent =
  ".sc-bin[hidden]{display:none!important}" +
  /* in the House header the bin is a round key with the same ring as the quiet keys beside it */
  ".h-ctl>.sc-bin,#lv-spl li>.sc-bin{all:unset;box-sizing:border-box;flex:none;width:40px;height:40px;border-radius:50%;display:grid;place-items:center;cursor:pointer;color:var(--a-fg);box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--a-fg) 50%,transparent)}" +
  "#lv-spl li>.sc-bin{align-self:center;color:inherit;box-shadow:inset 0 0 0 1.5px color-mix(in srgb,currentColor 50%,transparent);margin-left:-6px}" +
  ".h-ctl>.sc-bin svg,#lv-spl li>.sc-bin svg{width:18px;height:18px;display:block}" +
  "@media (hover:hover){.h-ctl>.sc-bin:hover,#lv-spl li>.sc-bin:hover{background:color-mix(in srgb,currentColor 12%,transparent)}}" +
  ".h-ctl>.sc-bin:active,#lv-spl li>.sc-bin:active{transform:scale(.93)}.h-ctl>.sc-bin:focus-visible,#lv-spl li>.sc-bin:focus-visible{outline:2px solid #FFB08E;outline-offset:2px}" +
  "@media (pointer:coarse),(max-width:640px){.h-ctl>.sc-bin,#lv-spl li>.sc-bin{width:44px;height:44px}}" +
  /* the question */
  ".sc-binq{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;padding:20px;background:rgba(10,4,5,.66);opacity:0;transition:opacity .16s}" +
  ".sc-binq.in{opacity:1}" +
  ".sc-binq .bq{box-sizing:border-box;width:min(372px,100%);padding:24px 22px 20px;border-radius:20px;background:var(--card-bg,var(--lo-float,#321112));color:#F3E3E0;text-align:center;box-shadow:0 0 0 1px var(--lo-float-ring,rgba(243,227,224,.2)),0 24px 60px -24px rgba(0,0,0,.8)}" +
  ":root.lights .sc-binq .bq{background:#FFFFFF;color:#2A0A10}" +
  ".sc-binq .bq-i{width:44px;height:44px;margin:0 auto 12px;border-radius:50%;display:grid;place-items:center;background:#C8283E;color:#FFF4F1}.sc-binq .bq-i svg{width:21px;height:21px}" +
  ".sc-binq h3{margin:0 0 8px;font:700 21px/1.15 var(--display,inherit);letter-spacing:-.02em;color:inherit}" +
  ".sc-binq p{margin:0;font:400 15px/1.45 var(--body,inherit);color:inherit}" +
  ".sc-binq .bq-e{margin-top:10px;font-weight:600;color:#FFB08E}:root.lights .sc-binq .bq-e{color:#B01E34}.sc-binq .bq-e:empty{display:none}" +
  ".sc-binq .bq-k{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:18px}" +
  ".sc-binq button{all:unset;box-sizing:border-box;height:46px;border-radius:999px;font:700 15px/1 var(--display,inherit);text-align:center;cursor:pointer}" +
  ".sc-binq .bq-no{background:#F3E3E0;color:#2A0A10}:root.lights .sc-binq .bq-no{box-shadow:inset 0 0 0 1px rgba(42,10,16,.14)}" +
  ".sc-binq .bq-yes{background:#C8283E;color:#FFF4F1}" +
  /* three choices: one under the other, the soft one first, Keep it last as a quiet filled key */
  ".sc-binq .bq-k.bq-3{grid-template-columns:1fr}.sc-binq .bq-alt{background:#F3E3E0;color:#2A0A10}:root.lights .sc-binq .bq-alt{box-shadow:inset 0 0 0 1px rgba(42,10,16,.14)}" +
  ".sc-binq .bq-3 .bq-no{order:3;background:#282021;color:#F3E3E0}:root.lights .sc-binq .bq-3 .bq-no{background:#F1E2DA;color:#2A0A10;box-shadow:none}.sc-binq .bq-3 .bq-yes{order:2}" +
  ".sc-binq button:focus-visible{outline:2px solid #FFB08E;outline-offset:2px}.sc-binq button:active{transform:scale(.98)}" +
  ".sc-binq button[disabled]{cursor:default}.sc-binq .bq-yes[disabled]{background:#8E2231}";
 D.head.appendChild(s);
}
function L() { return W.ScenapseLive; }
/* after a delete, a take-out or a leave the page reloads. The saved Rack is read again first, so the reloaded page
   draws it as it is now and does not load a second time to correct itself. stale(l) says a read still shows the old
   state (it began before the change): then one more read. Four seconds at most, then it reloads anyway. */
function fresh(stale) {
 var l = L(), done = false, go = function () { if (done) return; done = true; location.reload(); };
 setTimeout(go, 4000);
 if (!l || !l.refresh) return go();
 var n = 0, read = function () { return Promise.resolve(l.refresh()).then(function () { if (stale && stale(l) && ++n < 3) return read(); }); };
 read().then(go, go);
}
function rec(id) { var l = L(); try { return l && l.rec && /^lw\d+$/.test(id || "") ? l.rec(id) : null; } catch (e) { return null; } }
/* a sample Watch recorded in this browser and shown in this Viewer's Rack: it lives in this browser's store only */
function own(id) { var ws = W.ScenapseWatches; try { return ws && id && !/^lw\d+$/.test(id) ? ws.get(id) : null; } catch (e) { return null; } }
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

/* ---------- the question ---------- */
function ask(o) {
 css();
 var back = D.activeElement, q = D.createElement("div");
 q.className = "sc-binq"; q.setAttribute("role", "dialog"); q.setAttribute("aria-modal", "true"); q.setAttribute("aria-labelledby", "sc-binq-t");
 q.innerHTML = '<div class="bq"><div class="bq-i">' + ICON + '</div><h3 id="sc-binq-t">' + esc(o.title) + '</h3><p>' + esc(o.text) + '</p><p class="bq-e" role="alert"></p>' +
  '<div class="bq-k' + (o.alt ? " bq-3" : "") + '">' + (o.alt ? '<button type="button" class="bq-alt">' + esc(o.alt.yes) + "</button>" : "") + '<button type="button" class="bq-no">' + esc(o.no) + '</button><button type="button" class="bq-yes">' + esc(o.yes) + '</button></div></div>';
 var no = q.querySelector(".bq-no"), yes = q.querySelector(".bq-yes"), alt = q.querySelector(".bq-alt"), err = q.querySelector(".bq-e"), busy = false;
 var keys = [].slice.call(q.querySelectorAll(".bq-k button"));
 function go(btn, act) {
  if (busy) return;
  busy = true; keys.forEach(function (k) { k.disabled = true; }); err.textContent = ""; btn.textContent = act.doing;
  Promise.resolve().then(act.run).then(function () {
   try { W.localStorage.removeItem("scenapse-live:" + L().server()); } catch (e) {}
   (act.done || o.done)();
  }, function (e) {
   busy = false; keys.forEach(function (k) { k.disabled = false; }); btn.textContent = act.yes;
   err.textContent = (e && e.status && e.status < 500 && e.message) || "That did not work. Try again in a minute.";
  });
 }
 function close() { D.removeEventListener("keydown", key, true); q.remove(); try { back && back.focus({ preventScroll: true }); } catch (e) {} }
 function key(e) {
  if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); if (!busy) close(); }
  else if (e.key === "Tab") { e.preventDefault(); var at = keys.indexOf(D.activeElement); keys[(at + (e.shiftKey ? keys.length - 1 : 1)) % keys.length].focus(); }
 }
 q.addEventListener("click", function (e) { if (e.target === q && !busy) close(); });
 no.addEventListener("click", function () { if (!busy) close(); });
 yes.addEventListener("click", function () { go(yes, o); });
 if (alt) alt.addEventListener("click", function () { go(alt, o.alt); });
 D.addEventListener("keydown", key, true);
 D.body.appendChild(q);
 requestAnimationFrame(function () { q.classList.add("in"); try { no.focus({ preventScroll: true }); } catch (e) {} });
}

function key(label) {
 var b = D.createElement("button"); b.type = "button"; b.hidden = true; b.innerHTML = ICON;
 b.setAttribute("aria-label", label); b.title = label; return b;
}

/* ---------- delete one cassette: asked from the Room's key and from the Cassette page's menu ----------
   after(kind) runs in place of the page reload when given: kind is "deleted" or "hidden". */
function cassette(r, after) {
 var end = function (kind, stale) { return function () { if (after) { var l = L(), go = function () { after(kind); }; if (l && l.refresh && r.live) Promise.resolve(l.refresh()).then(go, go); else go(); } else if (stale) fresh(stale); else location.reload(); }; };
 /* a sample Watch was never on the server: it is taken out of this browser's store, and nothing is asked of the server */
 if (!r.live) return ask({
  title: "Delete this cassette?",
  text: r.t + (r.date ? ", watched " + r.date : "") + ". A sample Watch, kept on this device only. Its Reel and your Introspect go for good.",
  no: "Keep it", yes: "Delete", doing: "Deleting", run: function () { W.ScenapseWatches.remove(r.id); if (own(r.id)) throw new Error("kept"); },
  done: end("deleted")
 });
 var del = function () { return L().api("/api/watches/" + r.live.watch, { method: "DELETE" }); }, what = r.t + (r.date ? ", watched " + r.date : "") + ". ";
 /* a cassette that is on a Splice can leave the Rack alone (nothing erased, the Splice untouched) or go everywhere */
 if (r.kind === "splice" && r.live.splice) ask({
  title: "Take this cassette out?",
  text: what + "Remove from my Rack: it leaves your Rack only, and your Reel stays on the Splice. Delete everywhere: it is erased for good, you come off the Splice, and the others see that you left.",
  no: "Keep it", yes: "Delete everywhere", doing: "Deleting", run: del,
  alt: { yes: "Remove from my Rack", doing: "Removing", run: function () { return L().api("/api/watches/" + r.live.watch + "/hide", { json: {} }); },
   done: end("hidden", function (l) { var x = l.rec(r.id); return !!(x && !x.live.hid); }) },
  done: end("deleted", function (l) { return !!l.rec(r.id); })
 });
 else ask({
  title: "Delete this cassette?",
  text: what + "Its Reel, your Introspect and its REelVIEW go for good.",
  no: "Keep it", yes: "Delete", doing: "Deleting", run: del,
  done: end("deleted", function (l) { return !!l.rec(r.id); })
 });
}

/* ---------- the Room: delete the cassette on the deck ---------- */
function room(acts) {
 var open = D.getElementById("dkopen"), b = null;
 function cur() { var f = W.__dkFilm, r = f && rec(f.id); return r && r.live && !r.live.open ? r : (f && own(f.id)) || null; }
 function sync() {
  var r = cur();
  if (!b) {
   if (!r) return;
   /* the share key is the model for size and ring: wait for it, so the two round keys always match */
   if (W.ScenapseShare && !acts.querySelector(":scope>.sc-shk")) return;
   css(); b = key("Delete this cassette"); b.className = "sc-shk in-row sc-bin"; acts.appendChild(b);
   b.addEventListener("click", function (e) {
    e.preventDefault(); e.stopPropagation();
    var r = cur(); if (!r) return;
    cassette(r);
   });
  }
  b.hidden = !r;
 }
 new MutationObserver(sync).observe(acts, { childList: true, subtree: true, attributes: true, attributeFilter: ["href", "hidden"] });
 if (open) new MutationObserver(sync).observe(open, { attributes: true });
 sync();
}

/* ---------- the House: leave a Splice of your own ---------- */
function leave(r) {
 ask({
  title: "Leave this Splice?",
  text: "Your Reel and your words come off the joined reel. The others keep the Splice, without the Syncs and Asyncs that name you, and they see that you left. Your own cassette of " + r.t + " stays in your Rack.",
  no: "Stay", yes: "Leave", doing: "Leaving",
  run: function () { return L().api("/api/splices/" + r.live.splice + "/leave", { json: {} }); },
  done: function () { try { history.replaceState(history.state, "", location.pathname + location.search); } catch (e) {} fresh(function (l) { var x = l.rec(r.id); return !!(x && x.live.splice); }); }
 });
}
function spliceOf(a) {
 var m = /#(lw\d+)-/.exec((a && a.getAttribute("href")) || ""), r = m && rec(m[1]);
 return r && r.live && r.live.splice && !r.live.open ? r : null;
}
/* each real Splice is a row in the list live.js draws (#lv-spl): the bin sits at the end of its row */
function rows() {
 var ul = D.getElementById("lv-spl"); if (!ul) return;
 [].forEach.call(ul.children, function (li) {
  if (li.querySelector(":scope>.sc-bin")) return;
  var a = li.querySelector('a[href*="#lw"]'), r = spliceOf(a); if (!r) return;
  css(); var b = key("Leave this Splice"); b.className = "sc-bin"; b.hidden = false; li.appendChild(b);
  b.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); var r = spliceOf(a); if (r) leave(r); });
 });
}
/* a real Splice open on the screen gets the same key in its header, unless its row already carries one */
function house(ctl) {
 var open = D.getElementById("h-open"), b = null;
 function cur() {
  var r = spliceOf(open), ul = D.getElementById("lv-spl");
  return r && !(ul && ul.querySelector('a[href*="#' + r.id + '-"]')) ? r : null;
 }
 function sync() {
  rows();
  var r = cur();
  if (!b) {
   if (!r) return;
   css(); b = key("Leave this Splice"); b.className = "sc-bin"; ctl.appendChild(b);
   b.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); var r = cur(); if (r) leave(r); });
  }
  b.hidden = !r;
 }
 if (open) new MutationObserver(sync).observe(open, { attributes: true, attributeFilter: ["href"] });
 var sec = D.getElementById("splices") || D.body, t = 0;
 new MutationObserver(function () { clearTimeout(t); t = setTimeout(sync, 60); }).observe(sec, { childList: true, subtree: true });
 sync();
}

function start() {
 var l = L(); if (!l) return;
 var acts = D.querySelector("#rdeck .dk-acts"), ctl = D.querySelector(".h-ctl");
 var go = function () { if (acts) room(acts); if (l.signed && ctl && D.getElementById("h-open")) house(ctl); };
 if (l.ready) l.ready(go); else go();
}
/* the Cassette page's menu: mine(id) is the Viewer's own closed cassette (or null), cassette(id, after) asks and deletes */
function mine(id) { var r = rec(id); return r && r.live && !r.live.open ? r : own(id) || null; }
W.ScenapseBin = { mine: mine, cassette: function (id, after) { var r = mine(id); if (r) cassette(r, after); return !!r; } };
if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", start); else start();
})(window);
