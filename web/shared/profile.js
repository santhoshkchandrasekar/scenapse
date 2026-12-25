/* Scenapse · Profile (Dec 8 2026). Opens from the viewer's own initial or photo in the bar (desktop) and from the
   name row in the three-dot sheet (phones and both apps). Only for a signed-in tab (ScenapseLive.signed).
   Photo (cropped here to a 320 px square, kept on the server), name and ViewerName, email (changed by a link sent to
   the new address), the devices signed in (each can be signed out), taste and where they watch, the way to Notifications (shared/notify.js)
   (phones), the account page (password, data, consent, delete), "Open Scenapse on the web" (apps only) and Sign out.
   Server: GET/POST /api/me/profile, POST/DELETE /api/me/avatar, POST /api/me/email, POST /api/me/signins/signout,
   POST /api/me/taste, POST /api/me/notify, POST /api/me/web-link, POST /api/signout (backend/profile_api.py).
   ScenapseProfile = { open(), close() } */
(function (W) {
"use strict";
var D = W.document, L = W.ScenapseLive, R = D.documentElement;
if (!L || !L.signed || !L.api) return;
var APP = W.ScenapseApp || null;
var HAND = !W.matchMedia("(min-width:861px) and (hover:hover)").matches;
var GEN = ["Drama", "Thriller", "Horror", "Comedy", "Romance", "Action", "Sci-fi", "Animation", "Musical", "Mystery", "Documentary", "Fantasy"];
var ON = ["Netflix", "Prime Video", "Disney+", "Max", "Hulu", "Apple TV+", "In a theatre"];
function $(id) { return D.getElementById(id); }
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
function me() { return (L.me && L.me()) || null; }
function srv() { return (L.server && L.server()) || (/^https?:$/.test(location.protocol) ? location.origin : "https://scenapse.fly.dev"); }
function initial(m) { var n = String((m && (m.name || m.viewer_name)) || "").trim(); return n ? n.charAt(0).toUpperCase() : "S"; }
function uniq(a) { var s = {}, o = []; (a || []).forEach(function (x) { var k = String(x).trim(); if (k && !s[k.toLowerCase()]) { s[k.toLowerCase()] = 1; o.push(k); } }); return o; }
function ago(ms) {
 var s = Math.max(0, (Date.now() - ms) / 1000);
 if (s < 90) return "just now";
 if (s < 3600) return Math.round(s / 60) + " minutes ago";
 if (s < 86400) { var h = Math.round(s / 3600); return h === 1 ? "an hour ago" : h + " hours ago"; }
 var d = Math.round(s / 86400); if (d === 1) return "yesterday";
 if (d < 14) return d + " days ago";
 return "on " + new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "long" });
}
function day(ms) { return new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "long" }); }
var IC = {
 x: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
 phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/></svg>',
 ext: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4.5" y="5" width="15" height="10.5" rx="1.8"/><path d="M2.5 19h19M10 8.6l-1.8 1.7L10 12M14 8.6l1.8 1.7L14 12"/></svg>',
 watch: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6.5" y="6.5" width="11" height="11" rx="3"/><path d="M9 6.5l.7-4h4.6l.7 4M9 17.5l.7 4h4.6l.7-4M12 10v2.2l1.5 1"/></svg>',
 web: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.7 5.6 3.7 9s-1.2 6.4-3.7 9c-2.5-2.6-3.7-5.6-3.7-9S9.5 5.6 12 3z"/></svg>',
 cam: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l1.6-2.4h6.8L17 8h3v11H4z"/><circle cx="12" cy="13.2" r="3.4"/></svg>',
 go: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
 out: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 16l-4-4 4-4M6 12h10"/></svg>'
};

var css = D.createElement("style"); css.id = "pf-css";
css.textContent = [
 ".pf{position:fixed;inset:0;z-index:2147483000;--pf-bg:var(--lo-float,#321112);--pf-fg:#F3E3E0;--pf-mu:rgba(243,227,224,.72);--pf-ln:rgba(243,227,224,.14);--pf-cd:#3A262B;--pf-in:#0B0506;--pf-ir:rgba(243,227,224,.26);--pf-b:#C8283E;--pf-bf:#FFF4F1;--pf-ok:#8FD6A8;--pf-bad:#FF9C8A;--pf-av:#F3E3E0;--pf-avf:#7A1422;--pf-hd:#FFB08E;--pf-t2:#282021;--pf-ch:#F3E3E0;--pf-chf:#130102;--pf-wn:#FFC857;--pf-wnb:#3B2A10;--pf-okb:#16301F;--pf-ic:#7A1422;--pf-icf:#F3E3E0;font:400 15px/1.45 var(--body,\"Instrument Sans\",system-ui,sans-serif);color:var(--pf-fg)}",
 ":root.lights .pf{--pf-bg:#F6E7DF;--pf-fg:#2A0A10;--pf-mu:#6E4A43;--pf-ln:rgba(42,10,16,.14);--pf-cd:#FFFFFF;--pf-in:#FFFFFF;--pf-ir:rgba(42,10,16,.24);--pf-b:#C8283E;--pf-bf:#FFF4F1;--pf-ok:#17603A;--pf-bad:#A3210F;--pf-av:#7A1422;--pf-avf:#F3E3E0;--pf-hd:#7A1422;--pf-t2:#F1E2DA;--pf-ch:#2A0A10;--pf-chf:#FAF1EB;--pf-wn:#6B4300;--pf-wnb:#FFE3A6;--pf-okb:#DDF1E3;--pf-ic:#7A1422;--pf-icf:#F3E3E0}",
 ".pf[hidden]{display:none}",
 ".pf-scrim{position:absolute;inset:0;background:rgba(8,3,4,.72)}",
 ":root.lights .pf-scrim{background:rgba(42,10,16,.36)}",
 ".pf-sh{position:absolute;top:0;right:0;bottom:0;width:min(460px,100%);display:flex;flex-direction:column;background:var(--pf-bg);box-shadow:-24px 0 60px rgba(0,0,0,.45);transform:translateX(100%);transition:transform .28s cubic-bezier(.2,.8,.2,1)}",
 ".pf.in .pf-sh{transform:none}",
 "@media (max-width:640px){.pf-sh{top:auto;left:0;width:100%;max-height:calc(100% - var(--sai-top,env(safe-area-inset-top,0px)) - 24px);border-radius:24px 24px 0 0;box-shadow:0 -20px 50px rgba(0,0,0,.45);transform:translateY(100%)}}",
 ".pf-hdl{display:none}",
 "@media (max-width:640px){.pf-hdl{display:block;width:40px;height:4px;margin:10px auto 0;border-radius:4px;background:var(--pf-ln)}}",
 ".pf-top{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:16px 20px 12px}",
 ".pf-tt{margin:0;font:700 20px/1.2 var(--body,\"Instrument Sans\",system-ui,sans-serif);letter-spacing:-.01em;color:var(--pf-fg)}",
 ".pf-x{display:grid;place-items:center;width:44px;height:44px;margin:-6px -10px -6px 0;border:0;border-radius:50%;background:none;color:inherit;cursor:pointer}",
 ".pf-body{flex:1;overflow:auto;overscroll-behavior:contain;padding:20px 20px calc(28px + var(--sai-bottom,env(safe-area-inset-bottom,0px)))}",
 ".pf-id{display:flex;align-items:center;gap:16px}",
 ".pf-av{flex:none;position:relative;width:88px;height:88px;border-radius:50%;display:grid;place-items:center;background:var(--pf-av) center/cover no-repeat;color:var(--pf-avf);font:700 36px/1 var(--display,\"Instrument Sans\",system-ui,sans-serif);overflow:hidden}",
 ".pf-av.ph{color:transparent}",
 ".pf-av.busy::after{content:\"\";position:absolute;inset:0;background:rgba(0,0,0,.35)}",
 ".pf-idt{display:grid;gap:2px;min-width:0}",
 ".pf-idt b{font:700 19px/1.25 var(--body,\"Instrument Sans\",system-ui,sans-serif);overflow-wrap:anywhere}",
 ".pf-idt span{color:var(--pf-mu);overflow-wrap:anywhere}",
 ".pf-row{display:flex;flex-wrap:wrap;align-items:center;gap:10px 12px;margin-top:14px}",
 ".pf-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:0 18px;border:0;border-radius:99px;background:var(--pf-b);color:var(--pf-bf);font:600 15px/1 var(--body,\"Instrument Sans\",system-ui,sans-serif);cursor:pointer;-webkit-tap-highlight-color:transparent}",
 ".pf-btn.q{background:var(--pf-t2);color:var(--pf-fg);box-shadow:none}",
 ".pf-btn.q#pf-emk{background:var(--pf-b);color:var(--pf-bf)}",
 ".pf-btn:disabled{background:var(--pf-cd);color:var(--pf-mu);box-shadow:inset 0 0 0 1px var(--pf-ln);cursor:default}",
 ".pf-h{margin:28px 0 10px;font:700 14px/1.3 var(--body,\"Instrument Sans\",system-ui,sans-serif);color:var(--pf-hd)}",
 ".pf-card{display:block;margin:0;padding:16px;border-radius:18px;background:var(--pf-cd)}",
 ".pf-l{display:block;margin:0 0 6px;font-weight:600}",
 ".pf-l+.pf-in{margin-bottom:14px}",
 ".pf-in{display:block;width:100%;box-sizing:border-box;min-height:48px;padding:12px 14px;border:0;border-radius:12px;background:var(--pf-in);box-shadow:inset 0 0 0 1px var(--pf-ir);color:var(--pf-fg);font:400 16px/1.3 var(--body,\"Instrument Sans\",system-ui,sans-serif)}",
 ".pf-in:focus{outline:none;box-shadow:inset 0 0 0 2px var(--pf-fg)}",
 ".pf-hint{margin:-6px 0 0;color:var(--pf-mu);font-size:13.5px}",
 ".pf-say{display:block;margin:10px 0 0;min-height:0;font-size:14px;color:var(--pf-mu)}",
 ".pf-say:empty{display:none}.pf-say.ok{color:var(--pf-ok)}.pf-say.bad{color:var(--pf-bad)}",
 ".pf-line{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;overflow-wrap:anywhere;font-weight:600}",
 ".pf-tag{display:inline-flex;align-items:center;min-height:24px;padding:0 10px;border-radius:99px;font:600 12.5px/1 var(--body,\"Instrument Sans\",system-ui,sans-serif);background:var(--pf-wnb);color:var(--pf-wn)}",
 ".pf-tag.ok{background:var(--pf-okb);color:var(--pf-ok)}",
 ".pf-ins{list-style:none;padding:4px 16px}",
 ".pf-ins li{display:flex;align-items:center;gap:12px;min-height:56px;padding:10px 0}",
 ".pf-ins li:first-child{border-top:0}",
 ".pf-dic{flex:none;display:grid;place-items:center;width:36px;height:36px;border-radius:50%;background:var(--pf-ic);color:var(--pf-icf)}",
 ".pf-dic svg{width:18px;height:18px}",
 ".pf-dt{flex:1;display:grid;gap:2px;min-width:0}.pf-dt small{color:var(--pf-mu);font-size:13.5px;overflow-wrap:anywhere}",
 ".pf-ins .pf-btn{min-height:40px;padding:0 14px;font-size:14px}",
 ".pf-chips{display:flex;flex-wrap:wrap;gap:8px}",
 ".pf-c{display:inline-flex;align-items:center;gap:6px;min-height:40px;padding:0 14px;border:0;border-radius:99px;background:var(--pf-t2);color:var(--pf-fg);font:500 14.5px/1 var(--body,\"Instrument Sans\",system-ui,sans-serif);cursor:pointer}",
 ".pf-c.on,.pf-c.tg{background:var(--pf-ch);color:var(--pf-chf);box-shadow:none;font-weight:600}",
 ".pf-c.tg{padding-right:4px;cursor:default}",
 ".pf-c.tg button{display:grid;place-items:center;width:32px;height:32px;border:0;border-radius:50%;background:none;color:inherit;font-size:18px;cursor:pointer}",
 ".pf-c.sg{background:none;box-shadow:inset 0 0 0 1px var(--pf-ln);color:var(--pf-mu)}",
 ".pf-c input{width:9em;min-height:0;border:0;background:none;color:inherit;font:inherit;outline:none}",
 ".pf-sub{margin:14px 0 8px;color:var(--pf-mu);font-size:13.5px}",
 ".pf-sw{display:flex;align-items:center;justify-content:space-between;gap:16px;cursor:pointer}",
 ".pf-sw span{display:grid;gap:2px}.pf-sw small{color:var(--pf-mu);font-size:13.5px}",
 ".pf-sw input{flex:none;appearance:none;-webkit-appearance:none;position:relative;width:48px;height:28px;margin:0;border-radius:99px;background:var(--pf-ir);cursor:pointer;transition:background .2s}",
 ".pf-sw input::after{content:\"\";position:absolute;top:3px;left:3px;width:22px;height:22px;border-radius:50%;background:#fff;transition:transform .2s}",
 ".pf-sw input:checked{background:var(--pf-b)}.pf-sw input:checked::after{transform:translateX(20px)}",
 ":root.lights .pf-sw input:checked::after{background:#fff}.pf-sw input:checked::after{background:var(--pf-bf)}",
 ".pf-links{padding:4px 16px}",
 ".pf-links a,.pf-go{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:52px;color:inherit;text-decoration:none;font-weight:500}",
 ".pf-links a:first-child{border-top:0}",

 ".pf-go{width:100%;margin-top:12px;padding:0 16px;border:0;border-radius:18px;background:var(--pf-t2);color:var(--pf-fg);font:600 15px/1.2 var(--body,\"Instrument Sans\",system-ui,sans-serif);cursor:pointer;text-align:left}",
 ".pf-url{display:block;margin:0 0 12px;padding:10px 12px;border-radius:10px;background:var(--pf-in);box-shadow:inset 0 0 0 1px var(--pf-ir);font:500 13px/1.4 ui-monospace,Menlo,Consolas,monospace;overflow-wrap:anywhere;user-select:all;-webkit-user-select:all}",
 ".pf-ver{margin:20px 0 0;text-align:center;color:var(--pf-mu);font-variant-numeric:tabular-nums}.pf-ver:empty{display:none}.pf-ver span{display:block}.pf-ver .v-ttl{font-size:13px;line-height:1.4}.pf-ver .v-det{font-size:11.5px;line-height:1.4;opacity:.75;user-select:all}",
 ".pf-out{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;min-height:52px;margin-top:28px;border:0;border-radius:99px;background:none;box-shadow:inset 0 0 0 1.5px var(--pf-bad);color:var(--pf-bad);font:600 15px/1 var(--body,\"Instrument Sans\",system-ui,sans-serif);cursor:pointer}",
 ".pf button:focus-visible,.pf a:focus-visible,.pf input:focus-visible,.pf label:focus-within{outline:2px solid var(--pf-fg);outline-offset:2px}",
 /* the way in: the bar's initial, and the name row of the three-dot sheet */
 ".sc-me.pf-key{cursor:pointer}",
 ".sc-who.pf-key{cursor:pointer}",
 ".pf-chev,.pf-wl{display:none}",
 "@media (max-width:640px){.sc-who.pf-key .sc-wl{display:none}.sc-who.pf-key .pf-wl{display:block;margin-right:auto;font:600 15px/1.2 var(--body,\"Instrument Sans\",system-ui,sans-serif)}.pf-wl b{display:block;margin-top:4px;font:500 13px/1.2 var(--body,\"Instrument Sans\",system-ui,sans-serif);color:#FFB08E}:root.lights .pf-wl b{color:#B5481F}}",
 "@media (max-width:640px){.sc-who.pf-key .pf-chev{display:inline-grid;place-items:center;order:3;opacity:.6;margin-left:-4px}.sc-who.pf-key .sc-wl{margin-right:auto}}",
 ".pf-webm{display:none}",
 "@media (max-width:860px){.sc-bar .sc-end .pf-webm{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:52px;margin:4px 0 0;padding:8px 22px;border:0;border-radius:99px;background:#F3E3E0;color:#2A0A10;box-shadow:none;font:700 16px/1.15 var(--body,\"Instrument Sans\",system-ui,sans-serif);text-align:center;cursor:pointer}.sc-bar .sc-end .pf-webm svg{flex:none;margin:0}.sc-bar .sc-end .pf-webm:active{transform:scale(.98)}:root.lights .sc-bar .sc-end .pf-webm{background:#C8283E;color:#FFF4F1}}",
 "@media (prefers-reduced-motion:reduce){.pf-sh,.pf-sw input,.pf-sw input::after{transition:none}}"
].join("\n");
D.head.appendChild(css);

var root = null, back = null, P = null, busyT = 0;
function build() {
 if (root) return root;
 root = D.createElement("div"); root.className = "pf"; root.id = "pf"; root.hidden = true;
 root.innerHTML =
  '<div class="pf-scrim" data-close></div>' +
  '<div class="pf-sh" role="dialog" aria-modal="true" aria-labelledby="pf-t">' +
  '<i class="pf-hdl" aria-hidden="true"></i>' +
  '<div class="pf-top"><div class="pf-tt" id="pf-t" role="heading" aria-level="2">Profile</div><button class="pf-x" type="button" data-close aria-label="Close">' + IC.x + '</button></div>' +
  '<div class="pf-body">' +
   '<div class="pf-id"><span class="pf-av" id="pf-av" aria-hidden="true"></span><div class="pf-idt"><b id="pf-nm"></b><span id="pf-vn"></span></div></div>' +
   '<div class="pf-row"><label class="pf-btn q" for="pf-file">' + IC.cam + '<span id="pf-phl">Add a photo</span></label><input type="file" id="pf-file" accept="image/*" hidden>' +
   '<button class="pf-btn q" type="button" id="pf-rm" hidden>Remove photo</button></div>' +
   '<p class="pf-say" id="pf-phs" role="status" aria-live="polite"></p>' +

   /* what used to sit in the Room's Your things comes first (APP-43): taste, where you watch, the films seen before */
   '<p class="pf-h" role="heading" aria-level="3">Taste</p>' +
   '<div class="pf-card"><div class="pf-chips" id="pf-taste"></div><p class="pf-sub">More genres</p><div class="pf-chips" id="pf-more"></div></div>' +
   '<p class="pf-h" role="heading" aria-level="3">Where you watch</p>' +
   '<div class="pf-card"><div class="pf-chips" id="pf-where"></div></div>' +
   '<div id="pf-hx" hidden><p class="pf-h" role="heading" aria-level="3">Seen before</p>' +
   '<div class="pf-card"><div class="pf-line"><span id="pf-hn">None yet</span></div>' +
   '<div class="pf-row"><button class="pf-btn" type="button" id="pf-hist">Bring your films</button><button class="pf-btn q" type="button" id="pf-hall" hidden>See all</button></div></div></div>' +
   '<button class="pf-go" type="button" id="pf-ntg" style="margin-top:28px"><span>Notification settings</span>' + IC.go + '</button>' +

   '<p class="pf-h" role="heading" aria-level="3">Name and ViewerName</p>' +
   '<form class="pf-card" id="pf-nf" novalidate>' +
    '<label class="pf-l" for="pf-name">Name</label><input class="pf-in" id="pf-name" maxlength="80" autocomplete="name">' +
    '<label class="pf-l" for="pf-vname">ViewerName</label><input class="pf-in" id="pf-vname" maxlength="20" autocapitalize="off" autocomplete="username" spellcheck="false">' +
    '<p class="pf-hint" id="pf-vh"></p>' +
    '<div class="pf-row"><button class="pf-btn" type="submit" id="pf-save" disabled>Save</button></div>' +
    '<p class="pf-say" id="pf-ns" role="status" aria-live="polite"></p>' +
   '</form>' +

   '<p class="pf-h" role="heading" aria-level="3">Email</p>' +
   '<div class="pf-card">' +
    '<div class="pf-line"><span id="pf-em"></span><span class="pf-tag" id="pf-emv" hidden></span></div>' +
    '<div class="pf-row"><button class="pf-btn q" type="button" id="pf-emc">Change email</button><button class="pf-btn q" type="button" id="pf-emk" hidden>Send the confirm link</button></div>' +
    '<form id="pf-ef" novalidate hidden style="margin-top:16px">' +
     '<label class="pf-l" for="pf-nem">New email</label><input class="pf-in" id="pf-nem" type="email" autocomplete="email" inputmode="email">' +
     '<label class="pf-l" for="pf-pw">Your password</label><input class="pf-in" id="pf-pw" type="password" autocomplete="current-password">' +
     '<div class="pf-row" style="margin-top:0"><button class="pf-btn" type="submit">Send the link</button></div>' +
    '</form>' +
    '<p class="pf-say" id="pf-es" role="status" aria-live="polite"></p>' +
   '</div>' +

   '<p class="pf-h" role="heading" aria-level="3">Signed in on</p>' +
   '<ul class="pf-card pf-ins" id="pf-ins"></ul>' +
   '<p class="pf-say" id="pf-is" role="status" aria-live="polite"></p>' +

   '<p class="pf-h" role="heading" aria-level="3">Account</p>' +
   '<nav class="pf-card pf-links" aria-label="Account" id="pf-acc"></nav>' +
   (APP ? '<button class="pf-go" type="button" id="pf-web"><span>Open Scenapse on the web</span>' + IC.go + '</button><div class="pf-card" id="pf-webx" hidden style="margin-top:12px"></div>' : "") +
   '<button class="pf-out" type="button" id="pf-out"' + (APP && typeof APP.signOut !== "function" ? " hidden" : "") + '>' + IC.out + 'Sign out</button>' +
   '<p class="pf-say" id="pf-os" role="status" aria-live="polite"></p>' +
   '<p class="pf-ver" id="pf-ver" data-version-line title="The Scenapse version, sent with bug reports"></p>' +
  '</div></div>';
 D.body.appendChild(root);
 root.addEventListener("click", function (e) { if (e.target.closest("[data-close]")) close(); });
 /* Seen before: the films brought from Letterboxd, IMDb or Netflix (shared/history.js, on the pages that load it) */
 (function () {
  var HX = W.ScenapseHistory, box = root.querySelector("#pf-hx"), lab = root.querySelector("#pf-hn"), add = root.querySelector("#pf-hist"), all = root.querySelector("#pf-hall");
  if (!HX || !box) return;
  box.hidden = false;
  /* how many films, one key to bring more, and the whole list once there is one (the Room's shelf held these until APP-43) */
  function count() {
   HX.list({ limit: 1, sample: false }).then(function (d) {
    var n = (d && d.all) || 0, t = Number(n).toLocaleString("en-US");
    lab.textContent = n ? t + (n === 1 ? " film" : " films") : "None yet";
    add.textContent = n ? "Add a file" : "Bring your films";
    all.hidden = !n; all.textContent = n === 1 ? "See it" : "See all " + t;
   }, function () {});
  }
  count(); if (HX.onChange) HX.onChange(count);
  add.addEventListener("click", function () { close(); HX.open({ sources: true }); });
  all.addEventListener("click", function () { close(); HX.open({}); });
 })();
 root.addEventListener("keydown", function (e) {
  if (e.key === "Escape") { e.preventDefault(); close(); return; }
  if (e.key !== "Tab") return;
  var f = [].filter.call(root.querySelectorAll("button,a[href],input,[tabindex]"), function (x) { return !x.disabled && x.offsetParent !== null && x.type !== "file"; });
  if (!f.length) return;
  var a = f[0], z = f[f.length - 1];
  if (e.shiftKey && D.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && D.activeElement === z) { e.preventDefault(); a.focus(); }
 });
 wire();
 return root;
}
function say(id, t, kind) { var e = $(id); if (!e) return; e.textContent = t || ""; e.className = "pf-say" + (kind ? " " + kind : ""); }

/* ---------- fill ---------- */
function fillId() {
 var m = me() || {}, av = $("pf-av"), ph = !!m.avatar;
 av.classList.toggle("ph", ph); av.style.backgroundImage = ph ? "url(" + JSON.stringify(m.avatar) + ")" : ""; av.textContent = initial(m);
 $("pf-nm").textContent = m.name || ""; $("pf-vn").textContent = m.viewer_name ? "@" + m.viewer_name : "";
 $("pf-phl").textContent = ph ? "Change photo" : "Add a photo"; $("pf-rm").hidden = !ph;
}
function fillNames() {
 var m = me() || {}, n = $("pf-name"), v = $("pf-vname");
 if (D.activeElement !== n) n.value = m.name || "";
 if (D.activeElement !== v) v.value = m.viewer_name || "";
 var nx = P && P.viewer_name_next_ms;
 $("pf-vh").textContent = nx ? "Friends know you by your ViewerName. You can change it again after " + day(nx) + "." : "Friends know you by your ViewerName. You can change it once a month.";
 v.disabled = !!nx;
 dirty();
}
function dirty() { var m = me() || {}; $("pf-save").disabled = $("pf-name").value.trim() === (m.name || "") && $("pf-vname").value.trim() === (m.viewer_name || ""); }
function fillEmail() {
 var em = (P && P.email) || (me() || {}).email || "", ok = P && P.email_verified, t = $("pf-emv");
 $("pf-em").textContent = em;
 if (P) { t.hidden = false; t.textContent = ok ? "Confirmed" : "Not confirmed yet"; t.classList.toggle("ok", !!ok); $("pf-emk").hidden = !!ok; }
}
function fillIns() {
 var ul = $("pf-ins"), list = (P && P.sign_ins) || [];
 if (!P) { ul.innerHTML = '<li><span class="pf-dt"><small>Reading your devices</small></span></li>'; return; }
 ul.innerHTML = list.map(function (s) {
  var nm = s.kind_name || s.kind, lab = s.label && s.label !== nm ? s.label : "";
  return '<li><span class="pf-dic">' + (IC[s.kind] || IC.web) + '</span><span class="pf-dt"><b>' + esc(nm) + "</b><small>" + esc((lab ? lab + " · " : "") + (s.current ? "This device" : "Last used " + ago(s.last_seen_ms))) + "</small></span>" +
   (s.current ? "" : '<button class="pf-btn q" type="button" data-out="' + esc(s.id) + '" aria-label="Sign out ' + esc(nm + (lab ? " " + lab : "")) + '">Sign out</button>') + "</li>";
 }).join("") || '<li><span class="pf-dt"><small>Only this device.</small></span></li>';
}
function fillTaste() {
 var m = me(); if (!m) return;
 var t = m.taste = m.taste || {}, h = $("pf-taste"), mo = $("pf-more"), have = {};
 h.textContent = ""; mo.textContent = "";
 ["genres", "directors", "actors"].forEach(function (k) {
  uniq(t[k]).forEach(function (v) {
   have[v.toLowerCase()] = 1;
   var s = D.createElement("span"); s.className = "pf-c tg on";
   s.innerHTML = "<span>" + esc(v) + '</span><button type="button" aria-label="Remove ' + esc(v) + '">&times;</button>';
   s.querySelector("button").addEventListener("click", function () { t[k] = (t[k] || []).filter(function (x) { return x !== v; }); fillTaste(); save(); });
   h.appendChild(s);
  });
 });
 h.appendChild(adder("Add a genre, director or actor", function (v) { t.genres = uniq((t.genres || []).concat([v])); fillTaste(); save(); }));
 GEN.filter(function (g) { return !have[g.toLowerCase()]; }).forEach(function (g) {
  var b = D.createElement("button"); b.type = "button"; b.className = "pf-c sg"; b.textContent = "+ " + g; b.setAttribute("aria-label", "Add " + g);
  b.addEventListener("click", function () { t.genres = uniq((t.genres || []).concat([g])); fillTaste(); save(); });
  mo.appendChild(b);
 });
 mo.previousSibling.hidden = !mo.children.length;
}
function fillWhere() {
 var m = me(); if (!m) return;
 var t = m.taste = m.taste || {}, h = $("pf-where"), on = uniq(t.where), all = uniq(ON.concat(on));
 h.textContent = "";
 all.forEach(function (v) {
  var is = on.some(function (x) { return x.toLowerCase() === v.toLowerCase(); }), b = D.createElement("button");
  b.type = "button"; b.className = "pf-c" + (is ? " on" : ""); b.setAttribute("aria-pressed", is ? "true" : "false"); b.textContent = v;
  b.addEventListener("click", function () { t.where = is ? (t.where || []).filter(function (x) { return x.toLowerCase() !== v.toLowerCase(); }) : uniq((t.where || []).concat([v])); fillWhere(); save(); });
  h.appendChild(b);
 });
 h.appendChild(adder("Add another", function (v) { t.where = uniq((t.where || []).concat([v])); fillWhere(); save(); }));
}
function adder(label, onAdd) {
 var b = D.createElement("button"); b.type = "button"; b.className = "pf-c"; b.textContent = "+ Add"; b.setAttribute("aria-label", label);
 b.addEventListener("click", function () {
  var w = D.createElement("span"), i = D.createElement("input"), done = false; w.className = "pf-c"; i.type = "text"; i.maxLength = 40; i.placeholder = "Type and press Enter"; i.setAttribute("aria-label", label);
  w.appendChild(i); b.parentNode.replaceChild(w, b); i.focus();
  var fin = function (ok) { if (done) return; done = true; var v = i.value.trim(); if (w.parentNode) w.parentNode.replaceChild(b, w); if (ok && v) onAdd(v); else b.focus(); };
  i.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); fin(true); } else if (e.key === "Escape") { e.stopPropagation(); fin(false); } });
  i.addEventListener("blur", function () { fin(true); });
 });
 return b;
}
var saveT = 0;
function save() {
 clearTimeout(saveT);
 saveT = setTimeout(function () {
  var t = (me() || {}).taste || {};
  L.api("/api/me/taste", { json: { genres: t.genres || [], where: t.where || [], directors: t.directors || [], actors: t.actors || [], gadgets: t.gadgets || [] } })
   .then(function () { if (W.ScenapseOwn) W.ScenapseOwn.paint(); }, function () { say("pf-is", "Your taste didn't save. Check your connection and try again.", "bad"); });
 }, 450);
}
function fillAlerts() { var g = $("pf-ntg"); if (g) g.hidden = !W.ScenapseNotify; }
function fillAccount() {
 var b = srv(), t = "";
 try { if (APP && APP.webToken) t = APP.webToken() || ""; } catch (e) {}
 var h = b + "/account" + (t ? "#wt=" + encodeURIComponent(t) : "");
 $("pf-acc").innerHTML = '<a href="' + esc(h) + '">Change password' + IC.go + '</a><a href="' + esc(h) + '">Download my data' + IC.go + '</a>' +
  '<a href="' + esc(b + "/account" + (t ? "#wt=" + encodeURIComponent(t) : "#h-consent")) + '">What you have agreed to' + IC.go + '</a><a href="' + esc(h) + '">Delete my account' + IC.go + "</a>";
}
function fill() { fillId(); fillNames(); fillEmail(); fillIns(); fillTaste(); fillWhere(); fillAlerts(); fillAccount(); }
function pull() {
 return L.api("/api/me/profile").then(function (d) {
  P = d || null;
  var m = me();
  if (m && d) {
   if (d.viewer) { m.name = d.viewer.name; m.viewer_name = d.viewer.viewer_name; m.email = d.viewer.email; m.taste = d.viewer.taste || m.taste; m.notify = !!d.viewer.notify; }
   m.avatar = d.avatar ? (/^https?:/.test(d.avatar) ? d.avatar : srvPath(d.avatar)) : null;
  }
  if (root && !root.hidden) fill();
  if (W.ScenapseOwn) W.ScenapseOwn.paint();
 }, function () { if (root && !root.hidden) { say("pf-is", "Couldn't read your profile just now.", "bad"); } });
}
function srvPath(p) { var s = (L.server && L.server()) || ""; return s + p; }

/* ---------- actions ---------- */
function wire() {
 /* photo: a centred square, 320 px, WebP (JPEG where WebP cannot be written) */
 $("pf-file").addEventListener("change", function () {
  var f = this.files && this.files[0]; this.value = ""; if (!f) return;
  if (!/^image\//.test(f.type || "image/")) { say("pf-phs", "Pick a picture.", "bad"); return; }
  var av = $("pf-av"); av.classList.add("busy"); say("pf-phs", "Adding your photo");
  crop(f).then(function (url) {
   av.classList.add("ph"); av.style.backgroundImage = "url(" + JSON.stringify(url) + ")";
   return L.api("/api/me/avatar", { json: { image: url } });
  }).then(function (d) {
   var m = me(); if (m) m.avatar = d && d.avatar ? srvPath(d.avatar) : null;
   say("pf-phs", "Photo saved.", "ok"); fillId(); if (W.ScenapseOwn) W.ScenapseOwn.paint();
  }, function (er) {
   say("pf-phs", er && er.status === 413 ? "That picture is too big. Pick a smaller one." : er && er.message === "decode" ? "That picture didn't open. Try a JPEG or PNG." : (er && er.message) || "That photo didn't save. Try again.", "bad");
   fillId();
  }).then(function () { av.classList.remove("busy"); });
 });
 $("pf-rm").addEventListener("click", function () {
  var b = this; b.disabled = true;
  L.api("/api/me/avatar", { method: "DELETE" }).then(function () { var m = me(); if (m) m.avatar = null; fillId(); say("pf-phs", "Photo removed.", "ok"); if (W.ScenapseOwn) W.ScenapseOwn.paint(); },
   function () { say("pf-phs", "Couldn't remove it just now. Try again.", "bad"); }).then(function () { b.disabled = false; });
 });
 /* name and ViewerName */
 $("pf-name").addEventListener("input", dirty); $("pf-vname").addEventListener("input", dirty);
 $("pf-nf").addEventListener("submit", function (e) {
  e.preventDefault();
  var m = me() || {}, n = $("pf-name").value.trim(), v = $("pf-vname").value.trim(), body = {};
  if (!n) { say("pf-ns", "Add your name.", "bad"); $("pf-name").focus(); return; }
  if (n !== (m.name || "")) body.name = n;
  if (v !== (m.viewer_name || "")) {
   if (!/^[A-Za-z0-9_.]{3,20}$/.test(v)) { say("pf-ns", "Pick a ViewerName: 3 to 20 letters, numbers, dots or underscores.", "bad"); $("pf-vname").focus(); return; }
   body.viewer_name = v;
  }
  var b = $("pf-save"); b.disabled = true; say("pf-ns", "Saving");
  L.api("/api/me/profile", { json: body }).then(function (d) {
   P = d; if (d && d.viewer) { m.name = d.viewer.name; m.viewer_name = d.viewer.viewer_name; }
   say("pf-ns", "Saved.", "ok"); fillId(); fillNames(); if (W.ScenapseOwn) W.ScenapseOwn.paint();
  }, function (er) { say("pf-ns", (er && er.message) || "That didn't save. Try again.", "bad"); dirty(); });
 });
 /* email */
 $("pf-emc").addEventListener("click", function () { var f = $("pf-ef"); f.hidden = !f.hidden; this.textContent = f.hidden ? "Change email" : "Keep this email"; if (!f.hidden) $("pf-nem").focus(); else say("pf-es", ""); });
 $("pf-emk").addEventListener("click", function () {
  var b = this; b.disabled = true;
  L.api("/api/me/email/verify", { method: "POST" }).then(function (d) {
   say("pf-es", d && d.verified ? "Your email is confirmed." : d && d.sent ? "Sent. Open the link in that email." : "Email isn't set up yet. Write to the team from Support.", d && (d.verified || d.sent) ? "ok" : "bad");
  }, function (er) { say("pf-es", er && er.status === 429 ? "Sent already. Check your inbox." : "Couldn't send just now. Try again.", "bad"); }).then(function () { b.disabled = false; });
 });
 $("pf-ef").addEventListener("submit", function (e) {
  e.preventDefault();
  var em = $("pf-nem").value.trim(), pw = $("pf-pw").value;
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { say("pf-es", "That email does not look right.", "bad"); $("pf-nem").focus(); return; }
  if (!pw) { say("pf-es", "Enter your password.", "bad"); $("pf-pw").focus(); return; }
  var b = this.querySelector("button"); b.disabled = true; say("pf-es", "Sending");
  L.api("/api/me/email", { json: { email: em, password: pw } }).then(function (d) {
   $("pf-pw").value = "";
   if (d && d.sent) { say("pf-es", "Sent to " + em + ". Open the link there to switch. Until then your email stays the same.", "ok"); $("pf-ef").hidden = true; $("pf-emc").textContent = "Change email"; }
   else say("pf-es", "Email isn't set up yet, so the link can't be sent. Write to the team from Support.", "bad");
  }, function (er) { say("pf-es", (er && er.message) || "Couldn't send just now. Try again.", "bad"); }).then(function () { b.disabled = false; });
 });
 /* sign-ins */
 $("pf-ins").addEventListener("click", function (e) {
  var b = e.target.closest("[data-out]"); if (!b) return;
  b.disabled = true; b.textContent = "Signing out";
  L.api("/api/me/signins/signout", { json: { id: b.getAttribute("data-out") } }).then(function (d) {
   if (P) P.sign_ins = d.sign_ins || P.sign_ins; fillIns(); say("pf-is", "Signed out.", "ok");
  }, function (er) { b.disabled = false; b.textContent = "Sign out"; say("pf-is", (er && er.message) || "Couldn't sign it out just now.", "bad"); });
 });
 /* alerts */
 /* every notification has its switch on its own page (shared/notify.js) */
 var ntg = $("pf-ntg");
 if (ntg) { if (!W.ScenapseNotify) ntg.hidden = true; ntg.addEventListener("click", function () { if (W.ScenapseNotify) W.ScenapseNotify.open(); }); }
 /* the website, signed in, from the app */
 var web = $("pf-web");
 if (web) web.addEventListener("click", function () {
  web.disabled = true;
  L.api("/api/me/web-link", { method: "POST" }).then(function (d) {
   var u = d && d.url; if (!u) throw new Error("no link");
   if (APP && typeof APP.openExternal === "function") {
    try { Promise.resolve(APP.openExternal(u)).then(null, function () { showLink(u); }); } catch (e) { showLink(u); }
    return;
   }
   showLink(u);
  }).catch(function () { var x = $("pf-webx"); x.hidden = false; x.textContent = "Couldn't make the link just now. Try again."; }).then(function () { web.disabled = false; });
 });
 /* no way to open the phone's browser from this app build: the link, to copy */
 function showLink(u) {
   var x = $("pf-webx"); x.hidden = false;
   x.innerHTML = '<p style="margin:0 0 10px">Open this link in your phone’s browser within 5 minutes. It signs you in once.</p><span class="pf-url">' + esc(u) + '</span><div class="pf-row" style="margin-top:0"><button class="pf-btn" type="button" id="pf-copy">Copy link</button></div><p class="pf-say" id="pf-cs" role="status" aria-live="polite"></p>';
   $("pf-copy").addEventListener("click", function () {
    var ok = function () { say("pf-cs", "Copied. Paste it in your browser.", "ok"); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(u).then(ok, function () { say("pf-cs", "Press and hold the link to copy it.", "bad"); });
    else say("pf-cs", "Press and hold the link to copy it.", "bad");
   });
 }
 /* sign out */
 $("pf-out").addEventListener("click", function () {
  var b = this; b.disabled = true; say("pf-os", "");
  try { W.localStorage.removeItem("scenapse-wired"); W.localStorage.removeItem("scenapse-shelf"); } catch (e) {}   /* the next viewer on this device starts at "What's first to WIRE up?" */
  if (APP) {   /* the app signs the phone out and goes back to its own sign-in screen (ScenapseApp.signOut, a promise).
                  It refuses while a Watch is recording: its reason shows under the button */
   var no = function (e) { b.disabled = false; var t = e && (e.message || (typeof e === "string" ? e : "")); say("pf-os", t || "Couldn't sign out just now. Try again.", "bad"); };
   if (typeof APP.signOut === "function") { try { Promise.resolve(APP.signOut()).then(null, no); } catch (e) { no(e); } }
   return;
  }
  L.api("/api/signout", { method: "POST" }).catch(function () {}).then(function () {
   try { W.sessionStorage.removeItem("scenapse-web-token"); W.sessionStorage.removeItem("scenapse-web-server"); W.localStorage.removeItem("scenapse-live:" + ((L.server && L.server()) || "")); } catch (e) {}
   location.href = "index.html";
  });
 });
}
function crop(file) {
 return new Promise(function (res, rej) {
  var u = URL.createObjectURL(file), im = new Image();
  im.onload = function () {
   try {
    var w = im.naturalWidth, h = im.naturalHeight, s = Math.min(w, h), c = D.createElement("canvas"); c.width = c.height = 320;
    var x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(im, (w - s) / 2, (h - s) / 2, s, s, 0, 0, 320, 320);
    URL.revokeObjectURL(u);
    var d = c.toDataURL("image/webp", .86); if (d.indexOf("data:image/webp") !== 0) d = c.toDataURL("image/jpeg", .88);
    res(d);
   } catch (e) { rej(new Error("decode")); }
  };
  im.onerror = function () { URL.revokeObjectURL(u); rej(new Error("decode")); };
  im.src = u;
 });
}

/* ---------- open and close ---------- */
function open() {
 build(); back = D.activeElement;
 var more = D.querySelector(".sc-more"); if (R.classList.contains("sc-more-on") && more) more.click();
 say("pf-phs", ""); say("pf-ns", ""); say("pf-es", ""); say("pf-is", "");
 if (W.scVersion) W.scVersion.ready(W.scVersion.fill);      /* the version line at the foot (shared/version.js) */
 fill(); root.hidden = false; void root.offsetWidth; root.classList.add("in");
 R.style.overflow = "hidden";
 setTimeout(function () { var x = root.querySelector(".pf-x"); if (x) x.focus({ preventScroll: true }); }, 30);
 pull();
}
function close() {
 if (!root || root.hidden) return;
 root.classList.remove("in"); R.style.overflow = "";
 clearTimeout(busyT); busyT = setTimeout(function () { if (!root.classList.contains("in")) root.hidden = true; }, 300);
 if (back && back.focus && D.contains(back)) back.focus({ preventScroll: true });
}
/* the way in */
function keys() {
 var who = D.querySelector(".sc-who"); if (!who || who.__pf) return;
 who.__pf = 1; who.classList.add("pf-key");
 var c = who.querySelector(".sc-me");
 if (c) { c.classList.add("pf-key"); c.setAttribute("role", "button"); c.setAttribute("tabindex", "0"); c.setAttribute("aria-label", "Your profile"); }
 var l = who.querySelector(".sc-wl");
 if (l && !who.querySelector(".pf-chev")) { var ch = D.createElement("span"); ch.className = "pf-chev"; ch.setAttribute("aria-hidden", "true"); ch.innerHTML = IC.go; who.appendChild(ch); }
 /* in the sheet (phones) the row says what it opens, now that Taste, Where you watch and Seen before live here (APP-43) */
 if (l && !who.querySelector(".pf-wl")) { var wl = D.createElement("span"); wl.className = "pf-wl"; wl.innerHTML = "Profile<b>Taste, where, seen before</b>"; who.insertBefore(wl, l); }
 /* a laptop: the avatar drops a two-row menu, Notifications and Profile (shared/hub.js, on the pages that load it).
    The sheet's row, and any page without that menu, opens Profile itself */
 function go() {
  var H = W.ScenapseHub, more = D.querySelector(".sc-more"), sheet = !!more && W.getComputedStyle(more).display !== "none";
  if (!sheet && H && H.menu) H.menu(c || who); else open();
 }
 who.addEventListener("click", function (e) { e.preventDefault(); e.stopImmediatePropagation(); go(); });
 who.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
}
/* apps: "Open Scenapse on the web" also sits in the three-dot sheet, above its links */
function webRow() {
 if (!APP) return;
 var end = D.querySelector(".sc-end"); if (!end || end.querySelector(".pf-webm")) return;
 var b = D.createElement("button"); b.type = "button"; b.className = "pf-go pf-webm"; b.innerHTML = "<span>Open Scenapse on the web</span>" + IC.go;
 b.addEventListener("click", function (e) { e.stopPropagation(); open(); setTimeout(function () { var w = $("pf-web"); if (w) { w.scrollIntoView({ block: "center" }); w.click(); } }, 120); });
 var foot = end.querySelector(".cns-m"); if (foot) end.insertBefore(b, foot); else end.appendChild(b);
}
function go() { keys(); webRow(); setTimeout(webRow, 1500); if (/#profile\b/.test(location.hash)) setTimeout(open, 200); }
if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", go); else go();
W.addEventListener("scenapse-live-me", function () { if (root && !root.hidden) { fillId(); fillNames(); fillAlerts(); } });
W.ScenapseProfile = { open: open, close: close };
})(window);
