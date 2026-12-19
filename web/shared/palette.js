/* Scenapse: every cassette's shell is a blend of colours read from its own poster, in code (fromPixels below).
   One source for the Rack, the live Watch, the Splice Rack and the 3D cassette, so a film looks the same everywhere.
   a = the poster's deep tone, b = its body colour, c = its accent.
   The table is what fromPixels reads from each catalogue poster, kept here so the first paint already wears it;
   the posters are read again in the browser and a changed poster repaints. A film with no poster keeps the house velvet. */
(function () {
  var P = {
    filmx: ["#2A241E", "#463D2A", "#807256"],
    rockon: ["#1A0910", "#8E1F27", "#C4444D"],
    whiplash: ["#1A170A", "#8D5F1F", "#C48E43"],
    lalaland: ["#060733", "#14175C", "#3338A3"],
    almost: ["#2E1A05", "#945B20", "#C48645"],
    singstreet: ["#07202C", "#227096", "#469BC3"],
    llewyn: ["#141110", "#4E3C32", "#7E6658"],
    obsession: ["#170E0D", "#755031", "#AA7D55"],
    madmax: ["#19130A", "#8E721F", "#299AA3"],
    knives: ["#1E1406", "#975221", "#C47945"],
    spider: ["#1D0F10", "#8E2A2D", "#635676"]
  };
  var VELVET = ["#3A0A12", "#7A1422", "#B5481F"];
  function of(id) { return P[id] || VELVET; }
  /* the blend: body colour, the deep tone pooling bottom left, the accent coming in from the top right */
  function css(id) {
    var p = of(id);
    return "radial-gradient(90% 120% at 100% 0%," + p[2] + ",transparent 60%),radial-gradient(90% 130% at 0% 100%," + p[0] + ",transparent 62%)," + p[1];
  }
  /* a long thin spine: same three colours, accent held to the far end so the title stays readable */
  function spine(id) {
    var p = of(id);
    return "linear-gradient(98deg," + p[0] + " 0%," + p[1] + " 46%," + p[1] + " 68%," + p[2] + " 128%)";
  }
  function paint(el, id) {
    if (!el) return;
    var p = of(id);
    el.style.setProperty("--sh", css(id)); el.style.setProperty("--sh-spine", spine(id));
    el.style.setProperty("--sh-a", p[0]); el.style.setProperty("--sh-b", p[1]); el.style.setProperty("--sh-c", p[2]);
  }

  /* ---------- a viewer's own cassettes (ids "lw<number>") ----------
     Each takes its three colours from its film's poster, read once in this browser and kept. A film with no poster, or a
     poster that cannot be read, takes them from the two colours its title already gives it, so no two films share a shell
     by default. A film that is one of the catalogue films wears that film's blend. */
  var KEY = "scenapse-pal-v1", KEPT = {};
  try { KEPT = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { KEPT = {}; }
  function hex3(c) { return Array.isArray(c) && c.length === 3 && c.every(function (x) { return /^#[0-9a-f]{6}$/i.test(x); }); }
  Object.keys(KEPT).forEach(function (k) { if (/^lw\d+$/.test(k) && KEPT[k] && hex3(KEPT[k].c)) P[k] = KEPT[k].c; else if (!/^[a-z]+$/.test(k)) delete KEPT[k]; });
  function keep(id, src, c) {
    P[id] = c; KEPT[id] = { u: src, c: c };
    var ks = Object.keys(KEPT); if (ks.length > 120) ks.slice(0, ks.length - 120).forEach(function (k) { delete KEPT[k]; });
    try { localStorage.setItem(KEY, JSON.stringify(KEPT)); } catch (e) {}
  }
  function rgb(h) { return [1, 3, 5].map(function (i) { return parseInt(h.slice(i, i + 2), 16); }); }
  function hsl(r, g, b) {
    r /= 255; g /= 255; b /= 255; var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn, h = 0, s = 0;
    if (d) { s = d / (1 - Math.abs(2 * l - 1)); h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; if (h < 0) h += 360; }
    return [h, s, l];
  }
  function hex(h, s, l) {
    var c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2, k = Math.floor(h / 60) % 6;
    var v = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][k];
    return "#" + v.map(function (t) { var n = Math.round((t + m) * 255); return (n < 16 ? "0" : "") + n.toString(16); }).join("").toUpperCase();
  }
  function cl(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function hd(a, b) { var d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; }
  /* the two colours a title gives (shared/live.js): shell and its ink */
  function fromShell(c1, ac) {
    if (!/^#[0-9a-f]{6}$/i.test(c1 || "")) return null;
    var a = hsl.apply(null, rgb(c1)), b = /^#[0-9a-f]{6}$/i.test(ac || "") ? hsl.apply(null, rgb(ac)) : [a[0] + 30, a[1], .5];
    return [hex(a[0], cl(a[1], 0, .8), cl(a[2] * .5, .07, .14)), hex(a[0], cl(a[1], 0, .78), cl(a[2], .24, .4)), hex(b[0], cl(b[1] * .7, .2, .62), cl(b[2] * .72, .4, .52))];
  }
  function lum(h) { return rgb(h).map(function (v) { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }).reduce(function (t, v, i) { return t + v * [.2126, .7152, .0722][i]; }, 0); }
  var BLUSH = lum("#F3E3E0");
  function fit(h, s, l, need) { while (l > .08 && (BLUSH + .05) / (lum(hex(h, s, l)) + .05) < need) l -= .01; return l; }
  /* a poster's deep tone, body colour and accent */
  function fromPixels(d) {
    var B = {}, n = 0, i, k, o;
    for (i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 200) continue;
      k = (d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | (d[i + 2] >> 4);
      o = B[k] || (B[k] = [0, 0, 0, 0]); o[0] += d[i]; o[1] += d[i + 1]; o[2] += d[i + 2]; o[3]++; n++;
    }
    if (n < 200) return null;
    var L = Object.keys(B).map(function (k) { var o = B[k], c = hsl(o[0] / o[3], o[1] / o[3], o[2] / o[3]); return { h: c[0], s: c[1], l: c[2], w: o[3] / n }; });
    /* how colourful the poster is overall: a grey, washed poster (The Conjuring, Llewyn) gives a muted shell, a vivid one keeps its colour */
    var ms = 0; L.forEach(function (c) { ms += c.s * c.w; }); var mute = cl(ms / .35, .4, 1);
    /* neighbours in hue pull together, so a poster's main colour is not split across many small bins */
    function pull(c) { var t = 0; L.forEach(function (x) { if (x.s > .12 && hd(x.h, c.h) < 24) t += x.w; }); return t; }
    var body = null, bs = -1;
    L.forEach(function (c) { if (c.l < .1 || c.l > .72 || c.s < .14) return; var sc = pull(c) * (.3 + c.s) * (1 - Math.abs(c.l - .38)); if (sc > bs) { bs = sc; body = c; } });
    if (!body) { L.forEach(function (c) { var sc = c.w * (1 - Math.abs(c.l - .35)); if (sc > bs) { bs = sc; body = c; } }); }
    if (!body) return null;
    var acc = null, as = -1;
    L.forEach(function (c) { if (c.w < .006 || c.s < .25 || c.l < .22 || c.l > .78 || hd(c.h, body.h) < 28) return; var sc = pull(c) * c.s; if (sc > as) { as = sc; acc = c; } });
    var dark = null, ds = -1;
    L.forEach(function (c) { if (c.l > .2) return; if (c.w > ds) { ds = c.w; dark = c; } });
    var dh = dark && dark.s > .15 && ds > .03 ? dark.h : body.h, dsat = dark && ds > .03 ? Math.max(dark.s, body.s * .5) : body.s;
    var bh = body.h, bs2 = cl(body.s * .86 * mute, .06, .64), ah = acc ? acc.h : body.h, as2 = acc ? cl(acc.s * .85 * mute, .12, .6) : cl(body.s * .7 * mute, .06, .52);
    /* the words on a shell are blush (#F3E3E0): the body is darkened until they read at 4.5:1, the accent end until 3:1 */
    var bl = fit(bh, bs2, cl(body.l * .9, .22, .36), 4.5), al = fit(ah, as2, acc ? cl(acc.l, .4, .52) : cl(body.l + .14, .42, .52), 3);
    return [hex(dh, cl(dsat * mute, 0, .8), cl(dark && ds > .03 ? dark.l : .1, .07, .14)), hex(bh, bs2, bl), hex(ah, as2, al)];
  }
  /* A browser may only read the pixels of a picture from the page's own server. A TMDB poster is therefore asked from
     the Scenapse server (GET /api/poster-art, signed in), which fetches it once and keeps it; other pictures load as they are. */
  var TMDB = /^https:\/\/image\.tmdb\.org\//;
  function readable(url, ok, no) {
    if (!TMDB.test(url)) return ok(url, false);
    var L = window.ScenapseLive, tok = ""; try { tok = sessionStorage.getItem("scenapse-web-token") || ""; } catch (e) {}
    if (!L || !L.server || !tok || !window.fetch) return no();
    fetch(L.server() + "/api/poster-art?u=" + encodeURIComponent(url), { headers: { Authorization: "Bearer " + tok } })
      .then(function (r) { if (!r.ok) throw new Error("poster"); return r.blob(); })
      .then(function (b) { ok(URL.createObjectURL(b), true); }, no);
  }
  function fromPoster(url, done) {
    readable(url, function (src, mine) {
      var img = new Image(); img.decoding = "async";
      var end = function (c) { if (mine) try { URL.revokeObjectURL(src); } catch (e) {} done(c); };
      img.onload = function () {
        try {
          var w = 40, h = 60, cv = document.createElement("canvas"); cv.width = w; cv.height = h;
          var x = cv.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h);
          end(fromPixels(x.getImageData(0, 0, w, h).data));
        } catch (e) { end(null); }
      };
      img.onerror = function () { end(null); };
      img.src = src;
    }, function () { done(null); });
  }
  function repaint(id) {
    try {
      [].forEach.call(document.querySelectorAll('.spine[data-id="' + id + '"],.h-spine[data-id="' + id + '"]'), function (el) { el.style.setProperty("--sh-spine", spine(id)); });
      window.dispatchEvent(new CustomEvent("scenapse-palette", { detail: { id: id } }));
    } catch (e) {}
  }
  /* the catalogue's own posters (same files the Rack and the House show): read once per poster file in this browser */
  var CAT = { filmx: "img/p-conjuring.jpg", rockon: "img/p-rockon.jpg", whiplash: "img/p-whiplash.jpg", lalaland: "img/p-lalaland.jpg",
    almost: "img/p-almost.jpg", singstreet: "img/p-sing.jpg", llewyn: "img/p-llewyn.jpg", obsession: "img/obsession.jpg",
    madmax: "img/p-madmax.jpg", knives: "img/p-knives.jpg", spider: "img/p-spider.jpg" };
  Object.keys(KEPT).forEach(function (k) { if (CAT[k] && KEPT[k] && KEPT[k].u === "p:" + CAT[k] && hex3(KEPT[k].c)) P[k] = KEPT[k].c; });
  function readCat() {
    Object.keys(CAT).forEach(function (id) {
      var src = "p:" + CAT[id], had = KEPT[id];
      if (had && had.u === src) return;
      fromPoster(CAT[id], function (c) {
        if (!c) return;
        var same = P[id] && P[id].join() === c.join();
        keep(id, src, c); if (!same) repaint(id);
      });
    });
  }
  function soon(f) { if (window.requestIdleCallback) requestIdleCallback(f, { timeout: 3000 }); else setTimeout(f, 600); }
  if (typeof document !== "undefined") { if (document.readyState === "complete") soon(readCat); else window.addEventListener("load", function () { soon(readCat); }); }

  /* recs: the viewer's cassettes as shared/live.js lists them ({id, t, c1, ac, p}) */
  function learn(recs) {
    (recs || []).forEach(function (r) {
      if (!r || !/^lw\d+$/.test(r.id || "")) return;
      var cat = null; try { cat = window.ScenapseWatches && ScenapseWatches.cat(r.t); } catch (e) {}
      var cid = cat && cat.id && /^[a-z]/.test(cat.id) && P[cat.id] ? cat.id : null;
      var src = cid ? "c:" + cid : r.p ? "p:" + r.p : "t:" + r.c1 + r.ac, had = KEPT[r.id];
      if (had && had.u === src) return;
      if (cid) { keep(r.id, src, P[cid].slice()); return; }
      var sh = fromShell(r.c1, r.ac);
      if (!r.p) { if (sh) keep(r.id, src, sh); return; }
      if (sh && !had) P[r.id] = sh;                       /* until the poster is read */
      fromPoster(r.p, function (c) { if (c) { keep(r.id, src, c); repaint(r.id); } else if (sh) keep(r.id, "t:" + r.c1 + r.ac, sh); });   /* a poster that could not be read is tried again on the next visit */
    });
  }
  /* one poster's three colours, read once in this browser and kept (the booking cassette and ticket, shared/plan.js) */
  var PK = "scenapse-pal-posters", PKEPT = {};
  try { PKEPT = JSON.parse(localStorage.getItem(PK) || "{}") || {}; } catch (e) { PKEPT = {}; }
  function forPoster(url, done) {
    if (!url) return done(null);
    if (hex3(PKEPT[url])) return done(PKEPT[url]);
    fromPoster(url, function (c) {
      if (c) {
        PKEPT[url] = c; var ks = Object.keys(PKEPT); if (ks.length > 60) ks.slice(0, ks.length - 60).forEach(function (k) { delete PKEPT[k]; });
        try { localStorage.setItem(PK, JSON.stringify(PKEPT)); } catch (e) {}
      }
      done(c);
    });
  }
  window.ScenapsePalette = { of: of, css: css, spine: spine, paint: paint, all: P, learn: learn, forPoster: forPoster, _px: fromPixels, _sh: fromShell };
})();
