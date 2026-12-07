/* ReelMini: the one static drawer of Scenapse's Reelview (the engine's rest state: 1060 x 500, hubs at (250,250) and
 (810,250), r = 50 + 49*theta/2pi over three turns, the tape crossing from the left reel to the right).
 ReelMini.svg(opts) -> string      ReelMini.mount(el, opts) -> {update, focus, mark, el}
 opts: film, kind 'single'|'splice'|'world', focus 'both'|'u'|'s', quotes, marks, lit, pencil, frame 'reels'|'full', title,
    px (rendered width, sets line weight; under 160, or under 320 with list:true, the small drawing: calm flat, bolder fray, Beat marks), scale (extra weight), theme 'dark'|'paper', cls.
 Colours: CSS variables only (--rm-u, --rm-s, --rm-sp, --rm-w, --rm-bg) over the shared tokens. */
(function (root) {
"use strict";
var TP = Math.PI * 2, TH = 3 * TP, K = 1500, W = 1060, CL = 250, CR = 810;

/* ---------- geometry (the engine's) ---------- */
var cum = [0], LEN, i;
function rr(t) { return 50 + 49 * t / TP; }
for (i = 1; i <= K; i++) cum.push(cum[i - 1] + Math.hypot(rr(TH * i / K), 49 / TP) * TH / K);
LEN = cum[K];
function base(u) {
 var w = u * LEN, t;
 if (w < 0) return [-Math.PI / 2 + w / 50, 50];
 if (w > LEN) { t = TH + (w - LEN) / Math.hypot(rr(TH), 49 / TP); return [-Math.PI / 2 + t, rr(t)]; }
 var lo = 0, hi = K, m;
 while (hi - lo > 1) { m = (lo + hi) >> 1; cum[m] < w ? lo = m : hi = m; }
 t = TH * (lo + (w - cum[lo]) / ((cum[hi] - cum[lo]) || 1)) / K;
 return [-Math.PI / 2 + t, rr(t)];
}
function xy(u, ex) { var b = base(u), r = b[1] + (ex || 0); return [250 + r * Math.cos(b[0]), 250 + r * Math.sin(b[0])]; }
function tang(u) { var a = xy(u - .0015), b = xy(u + .0015); return Math.atan2(b[1] - a[1], b[0] - a[0]); }
var LEAD = 40 / 7920;                                  /* the engine's 40 s lead-in, as a share of the film */
var f1 = function (v) { return v.toFixed(1); }, f2 = function (v) { return v.toFixed(2); };
var P2 = function (p) { return f1(p[0]) + " " + f1(p[1]); };
var flip = function (p) { return [W - p[0], 500 - p[1]]; };   /* the right reel is the left one turned 180 degrees */

/* ---------- small helpers and data ---------- */
function rng(s) { return function () { return (s = (s * 16807) % 2147483647) / 2147483647; }; }
function hash(s) { var h = 7, j; for (j = 0; j < s.length; j++) h = (h * 31 + s.charCodeAt(j)) % 2147483647; return h || 7; }
function bump(L, c, w, h) { for (var j = 0; j < L.length; j++) { var d = Math.abs(j - c) / w; if (d < 1) L[j] = Math.max(L[j], h * (1 - d * d)); } }
function at(L, m) { var x = m - .5, j = Math.max(0, Math.min(L.length - 2, Math.floor(x))), f = Math.max(0, Math.min(1, x - j)), g = f * f * (3 - 2 * f); return L[j] * (1 - g) + L[j + 1] * g; }
function sm(x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }
function body(min, seed, spec) {
 var r = rng(seed), mv = [], pu = [], j;
 for (j = 0; j <= min; j++) { mv.push(r() * .18); pu.push(r() < .2 ? -1 : r() * .2); }
 (spec.mv || []).forEach(function (b) { bump(mv, b[0], b[1], b[2]); });
 (spec.pu || []).forEach(function (b) { bump(pu, b[0], b[1], b[2]); });
 (spec.still || []).forEach(function (s) { for (j = s[0]; j <= s[1] && j <= min; j++) { mv[j] = Math.min(mv[j], .03); if (pu[j] > .15) pu[j] = .1; } });
 return { mv: mv, pu: pu };
}
function bodyX() { /* Film X exactly as the engine makes it */
 var r = rng(77), mv = [], pu = [], j;
 for (j = 0; j < 133; j++) { mv.push(r() * .18); pu.push(r() < .2 ? -1 : r() * .2); }
 bump(mv, 21.6, 2, .8); bump(pu, 21.6, 2.5, .7);
 for (j = 55; j < 63; j++) { mv[j] = 0; pu[j] = .1; }
 bump(pu, 127, 3, .9); bump(mv, 112, 6, .9); bump(mv, 44, 3, .5); bump(mv, 84, 2, .6); bump(pu, 84, 2, .4);
 return { mv: mv, pu: pu };
}
/* films: minutes, the two Arcs, Beats as [minute or share, quote|0]. Film X and the quotes are the engine's own. */
var FILMS = {
 filmx: { min: 132, arcs: [32, 98], beats: [[21.667, "That look across the table."], [58.167, "I forgot I was sitting there at all, honestly."], [77.5, 0], [112, 0], [127.5, "I knew before she said it."]] },
 rockon: { min: 145, arcs: [46, 104], f: [[.18, 0], [.37, "Aditya coming back hit hardest"], [.55, 0], [.73, "Sakshi's news. I said nothing"], [.9, 0]] },
 whiplash: { min: 107, arcs: [30, 78], f: [[.2, 0], [.42, "The crash. I actually flinched"], [.64, 0], [.9, "Hands sweating by Caravan"]] },
 lalaland: { min: 128, arcs: [40, 92], f: [[.13, 0], [.3, 0], [.62, "That dinner is the real end"], [.89, "The epilogue gets me"]] },
 almost: { min: 122, arcs: [35, 85], f: [[.15, 0], [.4, "Tiny Dancer on the bus"], [.66, 0], [.88, "Penny's goodbye. I looked away"]] },
 singstreet: { min: 106, arcs: [28, 76], f: [[.12, 0], [.42, "Drive It, I was sold"], [.62, 0], [.87, "The boat. I wanted in"]] },
 llewyn: { min: 104, arcs: [30, 72], f: [[.14, 0], [.36, "That audition went so quiet"], [.58, 0], [.8, "The long drive. Nobody spoke"]] }
};
var POOL = ["That whole scene held me", "I looked away at the end", "Did not see that coming", "The music did it for me", "I laughed, then I did not"];
function film(id) {
 var F = FILMS[id], h, r, n, j;
 if (!F) { /* any other id: a seeded sample, distinct per id */
  h = hash(String(id)); r = rng(h);
  n = 3 + Math.floor(r() * 4); F = { min: 92 + Math.floor(r() * 60), f: [] };
  F.arcs = [Math.round(F.min * .27), Math.round(F.min * .72)];
  for (j = 0; j < n; j++) F.f.push([(j + .35 + r() * .3) / n * .94 + .04, 0]);
  F.f[1][1] = POOL[h % POOL.length]; F.f[n - 1][1] = POOL[(h >> 3) % POOL.length];
  if (F.f[1][1] === F.f[n - 1][1]) F.f[n - 1][1] = POOL[(h + 1) % POOL.length];
 }
 if (F.m) return F;
 F.m = 1;
 if (!F.beats) F.beats = F.f.map(function (b) { return [b[0] * F.min, b[1]]; });
 if (id === "filmx") F.B = bodyX();
 else if (F.body) F.B = { mv: F.body.mv.slice(), pu: F.body.pu.slice() }; /* a real Watch: the body the server read, never a sample */
 else {
  r = rng(hash(String(id)) + 5); F.B = body(F.min, hash(String(id)), {});
  var s0 = Math.round(F.min * (.4 + r() * .12));
  F.beats.forEach(function (b) { bump(F.B.mv, b[0], 2 + r() * 2.5, .5 + r() * .4); bump(F.B.pu, b[0], 2.5, .45 + r() * .45); });
  bump(F.B.mv, F.min * (.25 + r() * .5), 3, .45);
  for (j = s0; j < s0 + 8 && j <= F.min; j++) { F.B.mv[j] = 0; F.B.pu[j] = .1; }
 }
 return F;
}
/* the sample Splices: [name, seed, mv bumps, pu bumps, still, says [minute, quote]] */
var SPL = {
 filmx: [["You", 0, 0, 0, 0, [[58, "I forgot I was sitting there."]]],
  ["Meera", 11, [[22, 2, .75], [45, 3, .45], [85, 2.5, .6], [111, 5, .8]], [[22, 2.5, .6], [126, 3, .85], [85, 2, .35]], [[54, 63]], [[125, "I saw the reveal coming, and still."], [22, "That look. Nobody said a word."]]],
  ["Riya", 29, [[56, 3, .5], [76, 3, .85], [87, 4, .9], [113, 4, .45], [13, 3, .35]], [[76, 3, .8], [88, 3, .5]], [[99, 107], [66, 72]], [[76, "When he walked in, the whole room changed."]]],
  ["Arjun", 53, [[57, 3, .45], [77, 3, .8], [86, 4, .8], [114, 3, .4]], [[77, 2.5, .7], [87, 2, .4]], [[99, 107], [66, 72]], [[86, "I did not breathe until they were out."]]],
  ["Kabir", 97, [[12, 4, .85], [66, 3, .6], [87, 5, .8], [46, 2, .3]], [[12, 3, .6], [66, 2, .55], [90, 3, .35]], [[32, 41], [98, 132]], [[13, "The diner was the best bit."]]]],
 whiplash: [["You", 5, [[22, 3, .7], [46, 3, .85], [95, 6, .8]], [[22, 3, .6], [96, 6, .9]], [[31, 40], [70, 77]], [[35, "I did not shift once while he practised."]]],
  ["Dev", 6, [[23, 3, .75], [45, 3, .8], [96, 6, .85]], [[23, 3, .5], [95, 6, .8]], [[31, 40], [70, 77]], [[46, "The crash. I actually flinched."]]],
  ["Tara", 8, [[21, 3, .65], [47, 3, .9], [94, 6, .75]], [[22, 3, .55], [97, 5, .85]], [[31, 40], [71, 77]], [[96, "My hands were sweating by Caravan."]]]],
 lalaland: [["You", 14, [[3, 3, .6], [42, 3, .5], [110, 5, .85]], [[115, 5, .9]], [[55, 64], [93, 100]], [[113, "The epilogue gets me every single time."]]],
  ["Zoe", 15, [[29, 4, .8], [67, 4, .7], [82, 4, .75]], [[82, 3, .7], [30, 3, .5]], [[110, 127]], [[113, "I went quiet. I did not want it to end like that."]]]],
 singstreet: [["You", 21, [[43, 4, .8], [78, 4, .75]], [[44, 3, .6], [94, 3, .8]], [[58, 66]], [[79, "For a second it felt like our gig."]]],
  ["Rohan", 22, [[44, 4, .75], [79, 4, .7]], [[45, 3, .55], [93, 3, .7]], [[58, 66]], [[94, "The boat. I wanted to go with them."]]],
  ["Noor", 23, [[11, 3, .7], [60, 4, .8]], [[11, 3, .6], [61, 3, .6]], [[90, 106]], [[60, "Brendan is the film, for me."]]],
  ["Ike", 24, [[12, 3, .65], [59, 4, .75]], [[12, 3, .5], [60, 3, .55]], [[90, 106]], [[12, "She walks in and I was sold."]]]]
};
function people(id) {
 var F = film(id), src = SPL[id];
 if (F.body) return [{ name: "You", B: F.B, says: [] }]; /* a real Splice: only your own line is yours to draw */
 var h = hash(String(id)), names = ["You", "Dev", "Meera"], r;
 if (!src) { /* a seeded group of three, who share the film's Beats */
  r = rng(h + 9);
  src = names.map(function (n, k) {
   var q = F.beats.filter(function (b) { return b[1]; });
   return [n, h % 90 + k * 7 + 3, F.beats.map(function (b) { return [b[0] + (r() - .5) * 3, 2.5, .4 + r() * .5]; }), F.beats.map(function (b) { return [b[0] + (r() - .5) * 2, 2.5, .35 + r() * .5]; }), [[Math.round(F.min * .42 + k * 2), Math.round(F.min * .42 + k * 2 + 7)]], q[k] ? [[q[k][0], q[k][1]]] : []];
  });
 }
 return src.map(function (p) { return { name: p[0], B: p[1] ? body(F.min, p[1], { mv: p[2] || [], pu: p[3] || [], still: p[4] || [] }) : (id === "filmx" ? bodyX() : body(F.min, 3, {})), says: p[5] }; });
}
/* the group read the way the SpliceReel reads it: against each own calm, share of who moved / who rose */
function pct(a, q) { var o = a.slice().sort(function (x, y) { return x - y; }); return o[Math.min(o.length - 1, Math.floor(o.length * q))]; }
function smooth(L) { var Kn = [1, 2, 3, 2, 1]; return L.map(function (v, j) { var a = 0, n = 0; Kn.forEach(function (k, t) { var q = L[j + t - 2]; if (q != null) { a += q * k; n += k; } }); return a / n; }); }
function own(L) { var lo = pct(L, .35), hi = pct(L, .97) || 1; return L.map(function (v) { return sm((v - lo) / ((hi - lo) || 1)); }); }
function groupModel(id) {
 var F = film(id), P = people(id), n = P.length, M = F.min;
 var mv = P.map(function (p) { return own(smooth(p.B.mv.map(function (v) { return v || 0; }))); });
 var pu = P.map(function (p) { return own(smooth(p.B.pu.map(function (v) { return Math.max(0, v || 0); }))); });
 function share(T) { var o = [], m, s; for (m = 0; m <= M; m++) { s = 0; T.forEach(function (L) { s += sm((L[m] - .3) / .45); }); o.push(s / n); } return o; }
 var sh = share(mv), sp = share(pu), marks = [], peaks = [], lone = [], m, j;
 for (m = 2; m < M - 1; m++) {
  if (sh[m] >= .55 && sh[m] >= sh[m - 1] && sh[m] > sh[m + 1]) peaks.push([m, sh[m]]);
  var mx = 0; for (j = 0; j < n; j++) mx = Math.max(mx, mv[j][m]);
  if (mx > .8 && sh[m] < .4 && n > 1) lone.push([m, mx - sh[m]]);
 }
 function pick(L, k, gap, avoid) {
  var out = []; L.sort(function (a, b) { return b[1] - a[1]; });
  L.forEach(function (q) { if (out.length < k && out.concat(avoid).every(function (o) { return Math.abs(o - q[0]) >= gap; })) out.push(q[0]); });
  return out;
 }
 var sy = pick(peaks, 3, 12, []), cr = pick(lone, 2, 10, sy).filter(function (x) { return sy.every(function (s) { return Math.abs(s - x) >= 8; }); });
 sy.forEach(function (x) { marks.push({ t: x / M, type: "sync", label: "Sync" }); });
 cr.forEach(function (x) { marks.push({ t: x / M, type: "cross", label: "Cross" }); });
 marks.sort(function (a, b) { return a.t - b.t; });
 var says = [];
 P.forEach(function (p) { p.says.forEach(function (s) { says.push({ t: s[0] / M, q: s[1], who: p.name.charAt(0) }); }); });
 return { sh: sh, pu: sp, marks: marks, says: says, F: F };
}
var WORLD = {
 filmx: { b: [[22, 2.5, .45], [44, 3, .5], [77, 3, .62], [86, 6, .82], [126, 3, .6], [12, 3, .22]], q: [[54, 62, .05], [65, 73, .08], [99, 107, .1], [108, 122, .14]] },
 whiplash: { b: [[22, 3, .72], [46, 3, .85], [60, 3, .52], [95, 6, .9]], q: [[31, 40, .06], [70, 77, .07]] },
 lalaland: { b: [[3, 3, .55], [29, 4, .5], [82, 4, .62], [116, 5, .72]], q: [[93, 100, .05]] }
};
function worldShare(id) {
 var F = film(id), w = WORLD[id], r = rng(String(id).length * 977 + 13 + hash(String(id)) % 50), L = [], j;
 for (j = 0; j <= F.min; j++) L.push(.08 + r() * .09);
 (w ? w.b : F.beats.map(function (b) { return [b[0], 3, .35 + r() * .45]; })).forEach(function (b) { bump(L, b[0], b[1], b[2]); });
 (w ? w.q : [[Math.round(F.min * .5), Math.round(F.min * .5) + 8, .06]]).forEach(function (q) { for (j = q[0]; j <= q[1] && j < L.length; j++) L[j] = Math.min(L[j], q[2] + r() * .03); });
 return L;
}

/* ---------- drawing pieces ---------- */
var seq = 0;
function hubPath(a) { /* the engine's cassette hub: ring, six drive teeth, clamp slot */
 var RO = 48.6, RI = 30, RT = 25.5, P = Math.PI;
 function pt(r, t) { return f2(250 + r * Math.cos(t)) + " " + f2(250 + r * Math.sin(t)); }
 var hole = "", k, t0, w = .12;
 for (k = 0; k < 6; k++) {
  t0 = a + P / 6 + k * P / 3;
  hole += (k ? "L" : "M") + pt(RI, t0 - P / 6 + .02) + "A" + RI + " " + RI + " 0 0 1 " + pt(RI, t0 - w) + "L" + pt(RT, t0 - w * .55) + "A" + RT + " " + RT + " 0 0 1 " + pt(RT, t0 + w * .55) + "L" + pt(RI, t0 + w) + "A" + RI + " " + RI + " 0 0 1 " + pt(RI, t0 + P / 6 - .02);
 }
 hole += "Z";
 var s0 = a - .31, s1 = a + .04, slot = "M" + pt(RO + 1, s0) + "A" + (RO + 1) + " " + (RO + 1) + " 0 0 1 " + pt(RO + 1, s1) + "L" + pt(RO - 7, s1) + "A" + (RO - 7) + " " + (RO - 7) + " 0 0 0 " + pt(RO - 7, s0) + "Z";
 return "M" + pt(RO, 0) + "A" + RO + " " + RO + " 0 1 1 " + pt(RO, P) + "A" + RO + " " + RO + " 0 1 1 " + pt(RO, 0) + "Z" + hole + slot;
}
/* samples [x,y,w,op,u] -> merged polylines (consecutive samples with the same weight and opacity share one path) */
function strokes(S, m, u0, u1, wm, opv) {
 var out = "", pts = [], key = null, cw = 0, co = 1;
 function fl() { if (pts.length > 1) out += '<path d="M' + pts.join("L") + '" stroke-width="' + cw + '"' + (co < .995 ? ' opacity="' + co + '"' : "") + "/>"; }
 S.forEach(function (s) {
  if (s[4] < u0 || s[4] > u1) { fl(); pts = []; key = null; return; }
  var w = Math.max(.4, Math.round(s[2] * wm * m / .3) * .3).toFixed(1), o = opv != null ? opv : s[3], k = w + "|" + o.toFixed(2), p = f1(s[0]) + " " + f1(s[1]);
  if (k !== key) { var l = pts.length ? pts[pts.length - 1] : p; fl(); pts = [l]; key = k; cw = w; co = +o.toFixed(2); }
  pts.push(p);
 });
 fl();
 return out;
}
function arcPts(q0, q1, rad) { /* the spiral carried on past its end, as the tape leaves the reel */
 var o = [], n = Math.max(2, Math.ceil((q1 - q0) / .05)), q, an, r, j;
 for (j = 0; j <= n; j++) { q = q0 + (q1 - q0) * j / n; an = rad ? Math.PI / 2 + TH + q : -Math.PI / 2 + q; r = 197 + 49 * q / TP; o.push([(rad ? CR : CL) + r * Math.cos(an), 250 + r * Math.sin(an)]); }
 return "M" + o.map(P2).join("L");
}
function tape() { /* the tape from the left reel's outer end to the right reel's, with its tick */
 var al = .78, R1, R2, j;
 for (j = 0; j < 8; j++) { R1 = 197 + 49 * al / TP; R2 = 50 + 49 * (TH + al) / TP; al = Math.asin(Math.min(.98, (R1 + R2) / (CR - CL))); }
 var p1 = [CL + R1 * Math.sin(al), 250 - R1 * Math.cos(al)], p2 = [CR - R2 * Math.sin(al), 250 + R2 * Math.cos(al)];
 var d = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), ux = (p2[0] - p1[0]) / d, uy = (p2[1] - p1[1]) / d, sx = .6 * ux + .8 * uy, sy = .6 * uy - .8 * ux, c = W / 2;
 return { ex: arcPts(0, al, 0), tl: "M" + P2(p1) + "L" + c + " 250", tr: "M" + c + " 250L" + P2(p2), rx: arcPts(0, al, 1),
  tick: "M" + f1(c - sx * 10) + " " + f1(250 - sy * 10) + "L" + f1(c + sx * 10) + " " + f1(250 + sy * 10) };
}
function iconAt(u, shape, extra) { var c = xy(u); return '<g transform="translate(' + f2(c[0]) + " " + f2(c[1]) + ") rotate(" + f1(tang(u) * 180 / Math.PI) + ')"' + (extra || "") + ">" + shape + "</g>"; }
function lead(u0, u1) { var d = "", k, q; for (k = 0; k <= 10; k++) { q = xy(u0 + (u1 - u0) * k / 10); d += (k ? "L" : "M") + P2(q); } return d; }
function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
function cut(q) { return q.length > 30 ? q.slice(0, 28).replace(/\s+$/, "") + "…" : q; }

/* ---------- the left reel ---------- */
function rails(o, kind, F, G, m) {
 var xs = o._xs, N = 1100, PH = .6 * 1500 / N * (xs ? .34 : 1), j, u, mm, ph = 0, pen = o.pencil, r = rng(41), out = [[], []], lit = o.lit, qb = F.beats.filter(function (b) { return b[1]; });
 var WS = kind === "world" ? worldShare(o.film) : null;
 for (j = 0; j <= N; j++) {
  u = j / N; mm = u * F.min; ph += PH;
  if (kind === "splice") {
   var s = at(G.sh, mm), p = at(G.pu, mm);
   if (xs) { s = Math.pow(sm((s - .12) / .6), 1.25); p = sm((p - .1) / .6); }
   var d = xs ? 2.2 + 9.5 * s : 1.8 + 6.5 * s, fr = Math.sin(ph) * (xs ? 7 : 8) * Math.pow(s, 1.1) * (pen ? .4 : 1), w = pen ? 1.1 : xs ? .9 + 3.4 * p : .8 + 2.4 * p;
   out[0].push([].concat(xy(u, d + fr), [w, .9, u]));
   out[1].push([].concat(xy(u, -d + Math.sin(ph + 1.3) * (xs ? 5 : 5) * Math.pow(s, 1.1) * (pen ? .4 : 1)), [w, .9, u]));
  } else {
   var v = at(F.B.mv, mm), pp = at(F.B.pu, mm);
   if (xs) { v = Math.pow(sm((v - .2) / .5), 1.15); if (pp >= -.35) pp = sm((pp - .22) / .5) * 1.5; }   /* small sizes: the calm goes flat, the film's own Beats stand up */
   var ex = Math.sin(ph) * (xs ? 21 - 8 * o._xk : 10) * Math.pow(v, 1.1) * (pen ? .45 : 1) + (pen ? (r() - .5) * 2.2 : 0), none = pp < -.35;
   var near = qb.some(function (b) { return Math.abs(mm - b[0]) < 70 / 60; });
   if (xs) none = false;
   var w2 = pen ? 1.5 : none ? .9 : xs ? 1.25 + (4.6 - 2 * o._xk) * Math.max(0, pp) : 1.9 + 3.6 * Math.max(0, pp), op = pen ? .8 : none ? .6 : near || xs ? (xs && v < .04 && pp < .05 ? .72 : 1) : .78;
   if (lit) { if (u >= lit[0] && u <= lit[1]) { w2 *= 1.35; op = 1; } else op *= .4; }
   out[0].push([].concat(xy(u, ex), [w2, op, u]));
  }
 }
 return out;
}
function band(F) { /* the World: a soft ribbon whose width is the share of the crowd moving */
 var L = worldShare(F.id), N = 360, a = [], b = [], j, u, w;
 for (j = 0; j <= N; j++) { u = j / N; w = F._xs ? 1 + (23 - 9 * F._xk) * Math.pow(sm((at(L, u * F.min) - .1) / .75), 1.2) : 1.2 + 17 * at(L, u * F.min); a.push(P2(xy(u, w))); b.push(P2(xy(u, -w))); }
 return '<path class="rm-band" d="M' + a.join("L") + "L" + b.reverse().join("L") + 'Z"/>';
}

/* ---------- quotes on the right reel ---------- */
function quoteList(o, kind, F, G) {
 var out = [], list, tm = o._tm;
 if (kind === "world") return out;
 if (!o.quotes && F.quotes) o.quotes = F.quotes;
 if (o.quotes && !o.quotes.length && F.quotes) return out;
 if (o.quotes && o.quotes.length) {
  var pos = F.beats.filter(function (b) { return b[1]; }).map(function (b) { return b[0] / F.min; });
  list = o.quotes.map(function (q, k) {
   var t = typeof q === "object" ? q.t : null, s = typeof q === "object" ? q.q : q;
   if (t == null) t = k < pos.length && o.quotes.length <= pos.length + 1 ? pos[k] : (k + .6) / (o.quotes.length + .2) * .9 + .04;
   return { t: t, q: s, who: typeof q === "object" ? q.who : null };
  });
 } else if (kind === "splice") list = G.says.slice();
 else list = F.beats.filter(function (b) { return b[1]; }).map(function (b) { return { t: b[0] / F.min, q: b[1] }; });
 list.forEach(function (it) {
  var txt = (it.who ? it.who + ": " : "") + "“" + cut(it.q) + "”";
  it.txt = txt; it.half = it.txt.length * 6.7 * tm / 2 / LEN + 25 / 7920;
  if (out.every(function (o2) { return Math.abs(o2.t - it.t) >= o2.half + it.half; })) out.push(it);
 });
 return out.sort(function (a, b) { return a.t - b.t; });
}
function spoken(o, kind, qs, m, id) {
 var tm = o._tm, N = 420, gaps = qs.map(function (q) { var h = q.txt.length * 6.7 * tm / 2 / LEN + .00076; return [Math.max(.0003, q.t - h), Math.min(.9997, q.t + h)]; });
 var main = "", fill = "", pts = [], gi = -1, j, u, g;
 function fl() { if (pts.length > 1) { if (gi < 0) main += "M" + pts.join("L"); else fill += "M" + pts.join("L"); } }
 for (j = 0; j <= N; j++) {
  u = j / N; g = -1; gaps.forEach(function (z, k) { if (u > z[0] && u < z[1]) g = k; });
  if (g !== gi) { var l = pts.length ? pts[pts.length - 1] : null; fl(); pts = l ? [l] : []; gi = g; }
  pts.push(P2(xy(u)));
 }
 fl();
 var mainP = { v: main }, fillP = { v: fill };
 var q = "";
 qs.forEach(function (it, k) {
  var half = it.txt.length * 6.7 * tm / 2 / LEN + 25 / 7920, a = Math.max(2 / 7920, it.t - half), e = Math.min(1 - 2 / 7920, it.t + half), mid = flip(xy((a + e) / 2)), low = mid[1] > 250, off = low ? 4.6 : -4.6, d = "", t, c, kk, pid = "rmq" + id + "_" + k;
  for (kk = 0; kk <= 40; kk++) { t = low ? e - (e - a) * kk / 40 : a + (e - a) * kk / 40; c = flip(xy(t, off)); d += (kk ? "L" : "M") + P2(c); }
  var body = esc(it.txt), pre = "";
  if (it.who) { pre = '<tspan class="rm-mono">' + esc(it.who + ":") + "</tspan>"; body = " " + esc(it.txt.slice(it.who.length + 2)); }
  q += '<g class="rm-q"><path id="' + pid + '" d="' + d + '" fill="none" stroke="none"/><text font-size="' + f1(12.5 * tm) + '"><textPath href="#' + pid + '" startOffset="50%" text-anchor="middle">' + pre + body + "</textPath></text></g>";
 });
 return { line: mainP.v, fill: fillP.v, q: q };
}

/* ---------- the whole figure ---------- */
function build(o) {
 o = o || {};
 var id = o.film || "filmx", kind = o.kind || "single", F = film(id), px = o.px || 520, xs = px < 160 || (!!o.list && px < 320), m = Math.min(xs ? 2.9 : 2.2, Math.max(1, Math.sqrt(1060 / px))) * (o.scale || 1);
 o = Object.assign({}, o); o._tm = Math.min(1.35, Math.max(1, m)); o._xs = xs; o._xk = Math.max(0, Math.min(1, (px - 132) / 128)); F.id = id; F._xs = xs; F._xk = o._xk;
 var G = kind === "splice" ? groupModel(id) : null, uid = ++seq, T = tape(), pen = o.pencil, w = function (x) { return f2(x * m); };
 var ra = rails(o, kind, F, G, m), a0 = base(-LEAD)[0], hub = hubPath(a0);
 var lc = kind === "splice" ? "rm-sp" : "rm-u", qs = quoteList(o, kind, F, G), sp = spoken(o, kind, qs, m, uid), world = kind === "world";
 var marks = o.marks || (kind === "splice" ? G.marks : xs ? F.beats.map(function (b) { return { t: b[0] / F.min, type: "bt" }; }) : []), arcs = F.arcs.map(function (a) { return a / F.min; });
 /* left reel */
 var L = '<g class="rm-L">', line = "", hl = "", mk = "";
 if (world) L += band(F);
 line = '<g class="rm-line ' + lc + '" fill="none" stroke-linecap="round" stroke-linejoin="round"' + (pen ? ' stroke-dasharray="' + f1(5 * m) + " " + f1(3.2 * m) + '"' : "") + ">" + (F.seen || [[0, 1]]).map(function (iv) { return ra.map(function (S) { return strokes(S, m, iv[0], iv[1], 1); }).join(""); }).join("") + "</g>";
 marks.forEach(function (k, i) {
  var d = .02, h = ra.map(function (S) { return strokes(S, m, k.t - d, k.t + d, 1.35, 1); }).join("");
  hl += '<g class="rm-hl" data-i="' + i + '">' + h + "</g>";
  var c = xy(k.t), ang = tang(k.t) * 180 / Math.PI, g, sepx = kind === "splice" ? 10 + 6.5 * 2 : 9;
  if (k.type === "sync") g = '<path d="M-2.6 ' + -sepx + "L-2.6 " + sepx + "M2.6 " + -sepx + "L2.6 " + sepx + '"/>';
  else if (k.type === "bt") g = '<path d="M0 -9L0 9"/>';
  else if (k.type === "cross") g = '<path d="M-5.5 -5.5L5.5 5.5M-5.5 5.5L5.5 -5.5"/>';
  else g = '<circle r="5.5" stroke-dasharray="2.6 2.4"/>';
  mk += '<g class="rm-mk rm-' + k.type + '" data-i="' + i + '" transform="translate(' + f1(c[0]) + " " + f1(c[1]) + ") rotate(" + f1(ang) + ') scale(' + f2(Math.max(1, Math.min(xs && kind === "splice" ? 1.6 : 9, m * .85))) + ')">' + (k.label ? "<title>" + esc(k.label) + "</title>" : "") + g + "</g>";
 });
 var ticks = kind === "world" ? "" : arcs.map(function (a) { return iconAt(a, '<path d="M-4 -8L4 8"/>', ' class="rm-tick"'); }).join("");
 var arrow = '<g class="' + lc + ' rm-arrow"><path d="' + lead(-LEAD, .0025) + '" fill="none" stroke-width="' + w(1.9) + '" stroke-linecap="round"/>' + iconAt(-LEAD, '<path d="M-11.5 -4.6L1 0L-11.5 4.6Z" stroke-width="1" stroke-linejoin="round" transform="scale(' + f2(Math.min(1.6, m)) + ')"/>') + "</g>";
 L += '<g class="rm-hub"><path fill-rule="evenodd" d="' + hub + '" stroke-width="' + w(1.1) + '"/></g>' + line + hl + arrow + '<path class="' + lc + ' rm-tp" fill="none" d="' + T.ex + '" stroke-width="' + w(1.9) + '"/>' + "</g>";
 /* right reel (the same spiral turned 180 degrees about the tape's middle) */
 var rc = world ? " rm-quiet" : "", R = '<g class="rm-R' + rc + '"><g transform="rotate(180 ' + W / 2 + ' 250)"><g class="rm-hub"><path fill-rule="evenodd" d="' + hub + '" stroke-width="' + w(1.1) + '"/></g>' +
  '<g class="rm-s" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="' + sp.line + '" stroke-width="' + w(1.5) + '" opacity=".55"/>' + (sp.fill ? '<path class="rm-fill" d="' + sp.fill + '" stroke-width="' + w(1.5) + '" opacity=".55"/>' : "") + "</g>" +
  '<g class="rm-s rm-arrow"><path d="' + lead(-LEAD, .0025) + '" fill="none" stroke-width="' + w(1.9) + '" stroke-linecap="round"/>' + iconAt(-LEAD, '<path d="M-11.5 -4.6L1 0L-11.5 4.6Z" stroke-width="1" stroke-linejoin="round" transform="scale(' + f2(Math.min(1.6, m)) + ')"/>') + "</g></g>" + sp.q +
  '<path class="rm-s rm-tp" fill="none" d="' + T.rx + '" stroke-width="' + w(1.9) + '"/></g>';
 var tapeR = '<g class="rm-R' + rc + '"><path class="rm-s rm-tp" fill="none" d="' + T.tr + '" stroke-width="' + w(1.9) + '"/></g>';
 var tapeL = '<g class="rm-L"><path class="' + lc + ' rm-tp" fill="none" d="' + T.tl + '" stroke-width="' + w(1.9) + '"/></g>';
 var tick = '<path class="rm-neu" d="' + T.tick + '" stroke-width="' + w(2.6) + '" stroke-linecap="round"/>';
 var vb = (o.frame === "full") ? "0 0 1060 500" : "30 30 1000 440";
 var cls = "rm f-" + (o.focus || "both") + " k-" + kind + (px < 240 ? " rm-sm" : "") + (xs ? " rm-xs" : "") + (o.theme === "dark" ? " on-dark" : o.theme === "paper" ? " on-paper" : "") + (o.cls ? " " + o.cls : "");
 var title = o.title || ("Reel for " + id + (kind === "splice" ? ", spliced with the group" : kind === "world" ? ", with the World" : ""));
 return '<svg class="' + cls + '" viewBox="' + vb + '" role="img" aria-label="' + esc(title) + '" xmlns="http://www.w3.org/2000/svg">' +
  L + tapeL + tapeR + R + '<g class="rm-ticks" fill="none">' + ticks + '</g><g class="rm-marks" fill="none">' + mk + "</g>" + tick + "</svg>";
}

/* ---------- styles (one block, injected once) ---------- */
var CSS = ".rm{display:block;width:100%;height:auto;overflow:visible;--c-u:var(--rm-u,var(--unspoken,#FFB08E));--c-s:var(--rm-s,var(--spoken,#F3E3E0));--c-sp:var(--rm-sp,var(--splice,#FFC94D));--c-w:var(--rm-w,var(--world,#A68C88));--c-h:var(--rm-bg,#0b0506)}" +
 ":root.lights .rm:not(.on-dark),.rm.on-paper{--c-u:var(--rm-u,var(--unspoken-ink,#B5481F));--c-s:var(--rm-s,var(--spoken-ink,#2A0A10));--c-sp:var(--rm-sp,var(--splice-ink,#8A5A00));--c-w:var(--rm-w,var(--world-ink,#7B6460));--c-h:var(--rm-bg,#FBF2EC)}" +
 ".rm .rm-u{stroke:var(--c-u)}.rm g.rm-arrow.rm-u>g path{fill:var(--c-u)}.rm .rm-s{stroke:var(--c-s)}.rm g.rm-arrow.rm-s>g path{fill:var(--c-s)}" +
 ".rm .rm-sp{stroke:var(--c-sp)}.rm g.rm-arrow.rm-sp>g path{fill:var(--c-sp)}" +
 ".rm .rm-s.rm-tp{stroke-opacity:.7}.rm .rm-hub path{fill:currentColor;fill-opacity:.2;stroke:currentColor;stroke-opacity:.5}.rm .rm-tick path{stroke:currentColor;stroke-opacity:.7;stroke-width:2.4px;stroke-linecap:round}.rm .rm-neu{stroke:currentColor;stroke-opacity:.7}" +
 ".rm .rm-band{fill:var(--c-w);fill-opacity:.42}.rm.rm-xs .rm-band{fill-opacity:.5}.rm .rm-quiet{opacity:.3}" +
 ".rm .rm-mk{stroke:var(--c-sp);stroke-width:1.6px;stroke-linecap:round;transition:opacity .3s}.rm .rm-mk.rm-beat{stroke:var(--c-u)}.rm .rm-mk.rm-bt{stroke:currentColor;stroke-width:2.6px}" +
 ".rm .rm-hl{opacity:0;transition:opacity .3s;pointer-events:none}.rm .rm-hl.on{opacity:1}.rm .rm-hl path{stroke:var(--hlc,var(--c-u))}.rm.k-splice .rm-hl path{stroke:var(--c-sp)}" +
 ".rm .rm-line{transition:opacity .3s}.rm.hm .rm-line{opacity:.32}.rm.hm .rm-mk{opacity:.3}.rm.hm .rm-mk.on{opacity:1}" +
 ".rm .rm-L,.rm .rm-R{transition:opacity .3s}.rm.f-u .rm-R{opacity:.28}.rm.f-s .rm-L{opacity:.28}.rm.f-u .rm-R.rm-quiet{opacity:.2}" +
 ".rm .rm-q text{font-family:'Bricolage Grotesque',system-ui,sans-serif;font-weight:700;letter-spacing:.3px;fill:var(--c-s);stroke:var(--c-h);stroke-width:3.2px;paint-order:stroke;stroke-linejoin:round}" +
 ".rm .rm-q .rm-mono{font-family:'Space Mono',ui-monospace,monospace;font-weight:700;letter-spacing:0}" +
 ".rm .rm-fill{display:none}.rm.rm-sm .rm-q{display:none}.rm.rm-sm .rm-fill{display:inline}" +
 "@media (prefers-reduced-motion:reduce){.rm .rm-L,.rm .rm-R,.rm .rm-line,.rm .rm-hl,.rm .rm-mk{transition:none}}";
function css() {
 if (typeof document === "undefined" || document.getElementById("rm-css")) return;
 var s = document.createElement("style"); s.id = "rm-css"; s.textContent = CSS; (document.head || document.documentElement).appendChild(s);
}

/* ---------- public ---------- */
function svg(o) { css(); return build(o); }
function mount(el, o) {
 var cur = Object.assign({}, o || {}), auto = !cur.px, last = 0, svgEl = null, markI = null;
 function draw() {
  var w = el.clientWidth || 0, c = auto && w ? Object.assign({}, cur, { px: w }) : cur;
  el.innerHTML = svg(c); svgEl = el.firstChild; last = w;
  if (markI != null) mark(markI);
 }
 function mark(i) {
  markI = i; if (!svgEl) return;
  svgEl.classList.toggle("hm", i != null);
  [].forEach.call(svgEl.querySelectorAll(".rm-hl,.rm-mk"), function (e) { e.classList.toggle("on", i != null && +e.getAttribute("data-i") === i); });
 }
 function focus(f) { cur.focus = f; if (svgEl) { svgEl.classList.remove("f-u", "f-s", "f-both"); svgEl.classList.add("f-" + (f || "both")); } }
 function update(n) { Object.assign(cur, n || {}); if (n && n.px) auto = false; draw(); }
 draw();
 if (auto && typeof ResizeObserver !== "undefined") {
  new ResizeObserver(function () { var w = el.clientWidth; if (w && Math.abs(w - last) > Math.max(20, last * .12)) draw(); }).observe(el);
 }
 return { update: update, focus: focus, mark: mark, el: el };
}
/* a Watch recorded here: register(id, {min, arcs, beats:[[minute,0]], seen:[[u0,u1]], quotes:[{t,q}]}) */
function register(id, spec) {
 var old = FILMS[id], F = Object.assign({}, spec); delete F.m; delete F.B;
 if (old && old.m && old.min === F.min && String(old.beats) === String(F.beats)) { F.m = 1; F.B = old.B; }
 FILMS[id] = F; return film(id);
}
/* the same data as a flat list, for anything that draws the Reel unspooled: per film minute, how far the line frays (v) and how heavy it is (p) */
function model(id, kind) {
 var F = film(id), G = kind === "splice" ? groupModel(id) : null, v = [], p = [], m;
 for (m = 0; m <= F.min; m++) { v.push(G ? G.sh[m] : Math.max(0, F.B.mv[m] || 0)); p.push(G ? G.pu[m] : Math.max(0, F.B.pu[m] || 0)); }
 return { min: F.min, arcs: F.arcs.slice(), v: v, p: p, world: kind === "world" ? worldShare(id) : null,
  marks: G ? G.marks.map(function (k) { return { t: k.t, type: k.type }; }) : F.beats.map(function (b) { return { t: b[0] / F.min, type: "bt" }; }),
  says: (F.quotes && F.quotes.length ? F.quotes.map(function (q) { return { t: q.t, q: q.q }; }) : G ? G.says.map(function (q) { return { t: q.t, q: q.q }; }) : F.beats.filter(function (b) { return b[1]; }).map(function (b) { return { t: b[0] / F.min, q: b[1] }; })).sort(function (a, b) { return a.t - b.t; }) };
}
root.ReelMini = { svg: svg, mount: mount, register: register, film: film, model: model,
 geo: { xy: xy, tang: tang, base: base, flip: flip, at: at, hubPath: hubPath, tape: tape, lead: lead, iconAt: iconAt, LEN: LEN, LEAD: LEAD, W: W, CL: CL, CR: CR } };
})(typeof window !== "undefined" ? window : this);
