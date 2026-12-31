// Scenapse film script. Runs only on the streaming sites the viewer switched on in the popup.
// Until the background confirms that this tab IS one of those sites, it changes nothing on the page:
// no elements, no styles, no fonts, no timers that touch the DOM, no pausing of any video.
// It reads the player's own state (position, paused, speed, volume), the page's title and, when the viewer
// has subtitles on, the subtitle lines with their film time (the film's own words, which map its scenes).
// It never reads the picture, the sound, or anything the viewer types or says.
(function () {
  if (window.__scnFilm) return; window.__scnFilm = true;

  var SITE = null, MIN_S = 600, SIGNED = false, returning = false;
  var S = { phase: "idle", v: null, key: "", film: null, devices: null, watchId: null, live: null,
            ask: null, answers: {}, shown: [], wait: 0, declined: {}, hold: false };
  var host = null, root = null, hideT = null, pollFilm = null, pollDev = null, pollGo = null;
  // The WIRE up pill (EXT-23). The film is never stopped to ask: a small velvet pill sits on the film's top right
  // corner from the moment the page has a film, before play. P holds what only the pill needs.
  var P = { on: false, flow: false, from: null, small: false, open: false, nag: "", nagged: false, quiet: false, bye: "", flash: "", moved: 0, filled: null };
  var pillT = [], MARK = "";
  function later(f, ms) { var t = setTimeout(f, ms); pillT.push(t); return t; }
  function pillStop() { pillT.forEach(clearTimeout); pillT = []; }

  function bg(sc, o) {
    o = o || {}; o.sc = sc;
    return new Promise(function (res) {
      try { chrome.runtime.sendMessage(o, function (r) { void chrome.runtime.lastError; res(r || {}); }); }
      catch (e) { res({ error: "Scenapse was updated. Reload this page." }); }
    });
  }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function runtime(s) { if (!s) return ""; var m = Math.round(s / 60); return m >= 60 ? Math.floor(m / 60) + " h " + (m % 60) + " min" : m + " min"; }
  function clock(s) { s = Math.max(0, Math.floor(s || 0)); var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(x).padStart(2, "0"); }
  function r1(x) { return Math.round(x * 10) / 10; }

  // ---------- the film on this page ----------
  function title() {
    var t = null;
    (SITE && SITE.title || []).some(function (sel) { var e = document.querySelector(sel); t = e && e.textContent.trim(); return !!t; });
    // The page title first: single-page players change it on every new film, while og:title often keeps the first film's name.
    if (!t) { var dt = clean(document.title); if (dt && !generic(dt)) t = dt; }
    if (!t) { var og = document.querySelector('meta[property="og:title"]'); t = og && og.content; }
    if (!t || /^(netflix|prime video|disney\+|max|hulu|youtube)$/i.test(t)) t = clean(document.title);
    if (window.top !== window) {
      try { t = t || clean(window.top.document.title); } catch (e) {}
      // a player in its own frame (Crunchyroll's, embeds): its page title is the player's ("Vilos"), so the
      // tab's title names the film, without the site's own name around it
      if (TOP && TOP.title && !document.querySelector('meta[property="og:title"]') && !(SITE && (SITE.title || []).some(function (sel) { return document.querySelector(sel); })))
        t = topTitle(TOP.title);
    }
    t = (t || "").replace(/\s+/g, " ").trim().slice(0, 300);
    return !t || generic(t) ? "This film" : t;
  }
  // Page titles wrap the film in the site's words: "(1) ", "Watch ... Online | Hulu", "Prime Video: ...", "... - YouTube".
  function clean(t) {
    t = String(t || "").replace(/\s+/g, " ").trim().replace(/^\(\d+\)\s*/, "").replace(/^[\u25B6\u25BA]\s*/, "");
    var n = SITE ? SITE.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") : "";
    if (n) t = t.replace(new RegExp("\\s*[|\\-\u2013\u2014:]\\s*(" + n + "|Prime Video|Disney\\+|HBO Max|JioHotstar|Hotstar)\\s*$", "i"), "")
                .replace(new RegExp("^(" + n + "|Prime Video|Amazon\\.com)\\s*:\\s*", "i"), "");
    t = t.replace(/\s*[|\-\u2013\u2014]\s*(Wikimedia Commons|Wikipedia)\s*$/i, "");
    // a media file's name as the title ("File:Tears of Steel 1080p.webm"): drop the prefix, the extension, picture and codec tags
    if (/^File:/i.test(t) || /\.(webm|ogv|ogg|mp4|m4v|mkv|mov|avi)$/i.test(t)) {
      t = t.replace(/^File:\s*/i, "").replace(/\.(webm|ogv|ogg|mp4|m4v|mkv|mov|avi)$/i, "").replace(/_/g, " ")
           .replace(/[\s.\-(\[]*\b(2160p|1440p|1080p|720p|480p|360p|240p|\d{3,4}x\d{3,4}|x26[45]|h\.?26[45]|vp[89]|av1|hevc)\b[)\]]*/gi, " ")
           .replace(/\s+[-\u2013\u2014]\s+[^-\u2013\u2014]*\b(open movie|short film|animated short)\b[^-\u2013\u2014]*$/i, "")
           .replace(/\s+/g, " ").replace(/[\s\-\u2013\u2014.]+$/, "").trim();
    }
    t = t.replace(/\s*[|\-\u2013\u2014]\s*(watch|stream)\b.*\b(on|at)\s+\S.*$/i, "");   // "Top Gun - Watch Full Movie on Paramount Plus"
    t = t.replace(/^Watch\s+/i, "").replace(/\s+Online$/i, "");
    return t.replace(/\s+(Full\s+(Movie|Film|Episode|Series|Show)s?|in\s+HD|HD|4K)$/i, "").trim();   // "Jawan Full Movie"
  }
  var TOP = null;
  function topTitle(s) {
    var n = SITE ? String(SITE.name).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") : "";
    s = String(s).replace(/^\s*(watch|stream)\s+/i, "");
    if (n) s = s.replace(new RegExp("\\s*[-|\u2013\u2014:]\\s*" + n + "\\s*$", "i"), "");
    return s.replace(/\s*[-|\u2013\u2014]\s*(watch|stream)(ing)? online.*$/i, "").trim();
  }
  // A generic title is the site's own name (Netflix shows the real one only while its controls are up).
  function generic(t) { return !t || /^(netflix|prime video|disney\+|max|hbo max|hulu|youtube|this film)$/i.test(String(t).trim()) || (SITE && String(t).trim().toLowerCase() === String(SITE.name).toLowerCase()); }
  function serviceId() {
    try {
      if (!SITE.idRe) return "";
      var re = new RegExp(SITE.idRe), m = location.href.match(re);
      if (!m && TOP && TOP.url) m = TOP.url.match(re);                      // the id is in the tab's address, not the player frame's
      return m ? m[1] : "";
    } catch (e) { return ""; }
  }
  // An ad is on: YouTube's own class, or the service's ad marks (its ad timer, on screen with words in it). A mark that
  // stays up for more than six minutes is not an ad break and is no longer believed, so a film is never locked out.
  var adMark = 0;
  function isAd() {
    if (document.querySelector(".ad-showing, .ad-interrupting")) return true;
    var m = SITE && SITE.ad, on = !!(m && m.some(function (sel) { var n = null; try { n = document.querySelector(sel); } catch (e) {} return !!(n && n.getClientRects().length && /\S/.test(n.textContent || "")); }));
    if (!on) on = adWords();
    if (!on) { adMark = 0; return false; }
    if (!adMark) adMark = Date.now();
    return Date.now() - adMark < 360000;
  }
  // Any other player: the words every ad break puts on the player, read from the player's own box and nowhere else.
  // "Ad 0:23", "Ad 1 of 3", "Ads · 0:12", "Your video will resume in 12 seconds", "resumes after the break". A film
  // called "Ad Astra" is not one: a count or a clock has to follow the word. Looked for twice a second at most.
  var AD_RE = /^\s*(?:ad|ads|advertisement|commercial)s?\b\s*[·:|•-]?\s*(?:\d+\s*(?:of|\/)\s*\d+|\d{0,2}:\d{2}\b|\d{1,3}\s*(?:s|sec|secs|seconds)?\s*$)/i,
    AD_RE2 = /\bresumes?\s+(?:in\s+\d|after\s+(?:the\s+)?(?:ad|ads|break|this))/i, adSeen = { at: 0, on: false };
  function adWords() {
    var now = Date.now(); if (now - adSeen.at < 450) return adSeen.on;
    adSeen.at = now; adSeen.on = false;
    var v = null; allVideos().forEach(function (x) { if (x.offsetWidth >= 200 && (!v || x.offsetWidth > v.offsetWidth)) v = x; });
    if (!v) return false;
    // the player's box: as far up as the parents stay about the video's own size
    var q = v.getBoundingClientRect(), box = v.parentNode || v, up = box;
    for (var i = 0; i < 8 && up && up.getBoundingClientRect; i++) { var r = up.getBoundingClientRect(); if (r.width > q.width * 1.15 + 40 || r.height > q.height * 1.15 + 40) break; box = up; up = up.parentNode || up.host; }
    if (!box || !box.ownerDocument) return false;
    var w = document.createTreeWalker(box, NodeFilter.SHOW_TEXT), n, seen = 0;
    while ((n = w.nextNode()) && seen++ < 1500) {
      var t = n.nodeValue; if (!t || t.length > 70 || t.length < 2) continue;
      var p = n.parentElement; if (!p) continue;
      // a label split over two parts ("Ad" and "0:23" side by side) is read as its parent says it
      var whole = /^\s*(?:ad|ads)\s*$/i.test(t) && p.parentElement && (p.parentElement.textContent || "").length <= 40 ? [].map.call(p.parentElement.childNodes, function (c) { return c.textContent || ""; }).join(" ") : t;
      if ((AD_RE.test(whole) || AD_RE2.test(whole)) && p.getClientRects().length && getComputedStyle(p).visibility !== "hidden") { adSeen.on = true; break; }
    }
    return adSeen.on;
  }
  // A muted video on a site without film ids is a preview (a trailer rolling silently on a front page), unless it is
  // as long as a film: 20 minutes or more, and not a loop.
  function preview(v) { return v.muted && !serviceId() && (v.loop || !(v.duration >= 1200)); }
  // A film page whose player has not loaded the film yet (a poster with a play key, 0:00 / 0:00). On a site the viewer
  // added, the pill is there all the same: one large player with no length yet, on a page that is not the front door
  // and has a name of its own. The length is checked when the film loads (settle).
  var noTitle = "", FRAME_SAID = {}, PRE_YES = 0;
  function added() { return !!(SITE && /^[cp]-/.test(SITE.id || "")); }
  function bare(v) { return !(isFinite(v.duration) && v.duration > 0); }
  function posterOf() {
    if (!added() || S.phase !== "idle" || !SIGNED || returning || document.hidden || !onPage()) return null;
    if (window.top === window && !PAGED && location.pathname.replace(/\/+$/, "") === "" && !location.hash) return null;
    var t = title(); if (generic(t) || t === noTitle) return null;
    var vs = allVideos().filter(function (x) { return x !== leadVid && x.offsetWidth >= 200; });
    if (vs.some(function (x) { return !bare(x); })) return null;          // a loaded video is judged by its length, as before
    var big = vs.filter(function (x) { return x.paused && x.offsetWidth >= 480 && x.offsetHeight >= 270 && x.offsetWidth * x.offsetHeight >= innerWidth * innerHeight * 0.25; });
    return big.length === 1 && !S.declined[keyOf(big[0])] ? big[0] : null;
  }
  // The film loaded after the pill was up: the pill, and a Yes already given, go over to the real video.
  // A short clip instead of a film (a trailer page): an unanswered pill leaves quietly.
  function settle(x) {
    if (!S.poster || x === leadVid || bare(x) || !S.ask) return;
    if (S.phase !== "ask" && S.phase !== "w" && S.phase !== "setup" && S.phase !== "live") return;
    if (x !== S.v && S.v && S.v.isConnected && !bare(S.v)) return;
    if (isFilm(x)) {
      S.poster = false; S.v = x; S.ask.duration_s = Math.round(x.duration);
      if (S.phase === "live") { lastT = x.currentTime; lastSync = Date.now(); ev(x.paused ? "pause" : "play"); render(); return; }
      S.key = keyOf(x);
      if (S.phase === "ask" || S.phase === "w") bg("film", S.ask).then(function (f) { if (f && f.key && S.phase !== "idle" && S.phase !== "live") { S.film = f; render(); } });
      render();
    } else if (!isAd() && (S.phase === "ask" || S.phase === "w") && x.duration < MIN_S && x.offsetWidth >= 200) {
      noTitle = title(); S.poster = false; pillStop(); P.on = false; S.phase = "idle"; release(true); close();
    }
  }
  // The player sits in a frame from another address that is not allowed yet: nothing can be read there, so the
  // Scenapse icon gets a mark and the popup offers "Allow this page's player".
  function bigFrame() {
    return [].filter.call(document.querySelectorAll("iframe[src]"), function (f) {
      return f.offsetWidth >= 480 && f.offsetHeight >= 270 && !/\b(ad|ads|advert|banner|sponsor)\b/i.test((f.id || "") + " " + (f.className || "") + " " + (f.name || ""));
    }).sort(function (a, b) { return b.offsetWidth * b.offsetHeight - a.offsetWidth * a.offsetHeight; })[0] || null;
  }
  function frameSay() {
    if (!added() || !SIGNED || S.phase !== "idle" || !onPage()) return;
    if (window.top === window && !PAGED && location.pathname.replace(/\/+$/, "") === "" && !location.hash) return;
    if (allVideos().some(function (x) { return x.offsetWidth >= 200; })) return;
    var big = bigFrame(); if (!big) return;
    var h = ""; try { var u = new URL(big.src, location.href); if (/^https?:$/.test(u.protocol) && u.hostname !== location.hostname) h = u.hostname; } catch (e) {}
    if (!h || FRAME_SAID[h]) return;
    FRAME_SAID[h] = 1;
    bg("playerFrame", { host: h }).then(function (r) { if (r && r.ok && r.allowed === false && window.top === window) allowAsk(h); });
  }
  // The player is in a frame that may not be read yet. The pill on the page is the usual "WIRE up?", on the player's
  // corner. Yes is the viewer's own click, so Chrome can put its question for that one address; allowed, the film
  // script goes into the frame and carries the Yes on there, with no second question (yes: true from siteFor).
  // Refused, the pill says what is missing and offers another try. Nobody has to open the popup.
  function allowAsk(h) {
    if (window.top !== window || S.phase !== "idle" || NO_FRAME[h]) return;
    P.frame = bigFrame(); P.host = h; P.refused = false; P.asking = false; pillStop(); P.on = true; P.flow = false; P.small = false; P.open = false; S.phase = "allow"; render();
  }
  var NO_FRAME = {};
  function allowEnd() { if (S.phase === "allow") { S.phase = "idle"; P.on = false; P.open = false; close(); } }
  function isFilm(v) { var d = v.duration; return isFinite(d) && d >= MIN_S && !isAd() && v.offsetWidth >= 200; }
  function info(v) {
    return { title: title(), url: location.href.split("#")[0], service: SITE ? SITE.name : location.hostname, service_id: serviceId(),
             duration_s: isFinite(v.duration) ? Math.round(v.duration) : null, media_s: r1(v.currentTime), rate: v.playbackRate, wall_ms: Date.now() };
  }
  // The film's identity: the site's own id when the address has one (/watch/<id>), else the title. Never a title that flickers.
  function keyOf(v) { var id = serviceId(); return (id ? "id:" + id : title()) + "|" + Math.round(v.duration || 0); }

  // ---------- holding the film still until the viewer says yes or no ----------
  var holdT = null;
  function hold(v) {
    S.hold = true; v.pause();
    clearInterval(holdT); holdT = setInterval(holdAll, 250);   // players that restart themselves
  }
  // A player may restart the film by itself, or carry on in another <video> than the one that was asked about
  // (an ad slot handing over to the film). While the card is up, whichever film is running is stopped and kept.
  function holdAll() {
    if (!S.hold || isAd()) return;                             // an ad is never stopped
    if (S.v && !S.v.paused) S.v.pause();
    allVideos().forEach(function (x) { if (x !== S.v && x !== leadVid && !x.paused && isFilm(x) && !preview(x)) { x.pause(); S.v = x; } });
  }
  function release(play) {
    var was = S.hold;
    S.hold = false; clearInterval(holdT);
    if (play && was && S.v) { var p = S.v.play(); if (p && p.catch) p.catch(function () {}); }
  }

  // ---------- events from every video on the page (media events do not bubble, so capture) ----------
  var lastT = 0, seekFrom = null, seekTimer = null, stalled = false, pausedAt = 0, lastSync = 0, lastVol = null, volT = null, lowT = null, ended = false;
  // Media events do not leave a shadow root, so players built as web components (a <video> inside a custom
  // element's shadow DOM) are heard by hooking each open shadow root as well as the document.
  // While an ad plays in the film's own element (YouTube mid-rolls), its clock is not the film's: nothing
  // from it is sent, the Watch is not ended by it, and the ad is noted as one signal with its length.
  var HOOKS = [], hooked = new WeakSet(), adOn = 0;
  function on(type, fn) {
    var h = function (e) {
      var v = e.composedPath ? e.composedPath()[0] : e.target;
      if (!v || v.tagName !== "VIDEO") return;
      if (S.phase === "live" && v === S.v && type !== "volumechange" && adCheck()) return;
      fn(v, e);
    };
    HOOKS.push([type, h]); document.addEventListener(type, h, true);
  }
  function adCheck() {
    var ad = isAd();
    if (ad && !adOn) { adOn = Date.now(); sig("ad_start"); }
    else if (!ad && adOn) { sig("ad_end", { length_ms: Date.now() - adOn }); adOn = 0; }
    return ad;
  }
  function hookShadows(rootNode) {
    var els = (rootNode || document).querySelectorAll("*");
    for (var i = 0; i < els.length; i++) {
      var sr = els[i].shadowRoot; if (!sr) continue;
      if (!hooked.has(sr)) { hooked.add(sr); HOOKS.forEach(function (x) { sr.addEventListener(x[0], x[1], true); }); }
      hookShadows(sr);
    }
  }
  function allVideos(rootNode, out) {
    out = out || []; rootNode = rootNode || document;
    [].push.apply(out, [].slice.call(rootNode.querySelectorAll("video")));
    var els = rootNode.querySelectorAll("*");
    for (var i = 0; i < els.length; i++) if (els[i].shadowRoot) allVideos(els[i].shadowRoot, out);
    return out;
  }
  // A site added as one page (EXT-19): the tab's address can change without a reload. Each time it does, the worker is
  // asked again whether this is still (or now) a page to ask on; until it answers, nothing is offered.
  var PAGED = false, PAGE_AT = location.pathname + location.search + location.hash, pageOk = true;
  function onPage() {
    if (!PAGED || window.top !== window) return true;
    var k = location.pathname + location.search + location.hash;
    if (k !== PAGE_AT) {
      PAGE_AT = k; pageOk = false;
      bg("siteFor", { url: location.href }).then(function (r) { if (S.phase !== "live") SITE = r && r.site || null; if (r && r.site) SIGNED = r.signedIn; pageOk = true; });
    }
    return pageOk;
  }
  // a new film may be offered while idle, or while the last one's "It's on your Rack" card is still up
  // (the next episode rolls on by itself); the film that just ended is never offered again
  function canOffer(v) {
    return (S.phase === "idle" || (S.phase === "ended" && keyOf(v) !== S.key)) && SIGNED && onPage() && SITE && isFilm(v) && !S.declined[keyOf(v)] && !(noTitle && noTitle === title());
  }

  // The pill comes before the film (EXT-25). A film that starts while no pill is up yet (it plays by itself as the page
  // opens, or the site makes its player on the press of play) is held at the frame it started on until the pill is
  // answered. Never a film that was already running when the script arrived late: that one he is in the middle of.
  var lastTouch = 0, SEEN = new WeakMap();
  ["pointerdown", "keydown"].forEach(function (t) {
    window.addEventListener(t, function (e) {
      var p = e.composedPath ? e.composedPath() : []; if (host && p.indexOf(host) >= 0) return;
      var was = lastTouch; lastTouch = Date.now();
      // a press on the page around a player in a frame is his press too: the frames of this tab are told
      if (window.top === window && SITE && lastTouch - was > 300 && document.querySelector("iframe")) bg("touch");
    }, true);
  });
  function sawStart(v, late) { var r = SEEN.get(v), src = v.currentSrc || v.src || ""; if (!r || r.src !== src) SEEN.set(v, { src: src, at: late ? 0 : Date.now(), t: v.currentTime }); }
  function fresh(v) { var r = SEEN.get(v); return (!!r && r.src === (v.currentSrc || v.src || "") && Date.now() - r.at < 15000) || (!!adLast && Date.now() - adLast < 3000 && !ran(v)); }
  // The film that follows an ad starts by itself too: the ad plays, the film waits for the pill.
  // Only the film's start waits. An ad break in the middle of a film he is watching ends and the film goes on: RAN
  // keeps how long each video has played outside ads, and past three seconds it is a film under way.
  var adLast = 0, RAN = new WeakMap();
  function ran(v) { var r = RAN.get(v); return !!r && r.ms > 3000; }
  function adTick(v) {
    if (isAd()) { adLast = Date.now(); var a = RAN.get(v); if (a) a.at = 0; return; }
    if (!v.paused) { var r = RAN.get(v) || { ms: 0, at: 0 }, now = Date.now(); if (r.at) r.ms += Math.min(500, now - r.at); r.at = now; RAN.set(v, r); }
    if (adLast && Date.now() - adLast < 3000 && !ran(v) && P.flow && v === S.v && S.phase === "ask" && !S.hold && !P.held && !v.paused) { adLast = 0; P.held = true; P.from = v.currentTime; hold(v); paintPill(); }
  }
  allVideos().forEach(function (v) { if (!v.paused) sawStart(v, performance.now() > 10000); });
  on("play", function (v) { sawStart(v); });
  on("play", function (v) {
    if (S.hold && v !== leadVid && (v === S.v || (isFilm(v) && !preview(v)))) {
      if (v !== S.v) S.v = v;                      // the film moved to another element: hold that one
      // his own press on play, with the pill unanswered: it plays, and the pill stays
      var own = P.flow && !S.left && (S.phase === "ask" || S.phase === "w" || S.phase === "setup") && Date.now() - lastTouch < 1200;
      if (!own) {
        setTimeout(function () { if (S.hold) v.pause(); }, 0);
        if (S.phase === "setup") nudge();
        return;
      }
      release(false);
    }
    // the pill is up and unanswered, and the film starts with no press of his: it waits, once
    else if (P.flow && v === S.v && S.phase === "ask" && !S.hold && !P.held && fresh(v) && Date.now() - lastTouch >= 1200 && !preview(v)) {
      P.held = true; P.from = SEEN.get(v).t; hold(v); return;
    }
    if (P.flow && v === S.v && (S.phase === "ask" || S.phase === "w" || S.phase === "setup")) {
      if (P.from === null) P.from = v.currentTime;
      if (S.phase === "ask" && !P.small) later(function () { if (S.phase === "ask") { P.small = true; paintPill(); } }, 2000);
      if (S.phase === "setup") later(unwired, 600);
    }
    if (canOffer(v) && !returning && !preview(v)) offer(v);
  });
  // A film that is on the page but not playing yet is offered too: the pill is there before play is pressed.
  var lastPeek = 0;
  function peek(v) {
    if (S.phase !== "idle" || !SIGNED || !SITE || returning || preview(v) || Date.now() - lastPeek < 1000) return;
    lastPeek = Date.now();
    if (canOffer(v)) offer(v);
  }
  on("loadedmetadata", settle);
  on("durationchange", settle);
  on("playing", settle);
  on("loadedmetadata", peek);
  on("canplay", peek);
  on("playing", function (v) {
    if (S.hold && v === S.v) { v.pause(); return; }
    if (S.phase !== "live" || v !== S.v) return;
    flushSeek();
    if (stalled) { stalled = false; ev("resume"); }
    else {
      if (pausedAt && Date.now() - pausedAt >= 120000) sig("break", { length_ms: Date.now() - pausedAt });
      ev("play");
    }
    pausedAt = 0; lastSync = Date.now();
  });
  on("pause", function (v) {
    if (S.phase !== "live" || v !== S.v || v.ended || v.seeking) return;
    stalled = false; pausedAt = Date.now(); ev("pause");
    // paused in the credits (post-play screen left open): after 90 s the Watch ends, so the Introspect never waits.
    // The end stands: playing on afterwards (a post-credits scene) does not offer a second Watch in this tab.
    clearTimeout(creditsT);
    if (isFinite(v.duration) && v.currentTime >= v.duration * 0.95)
      creditsT = setTimeout(function () { if (S.phase === "live" && S.v === v && v.paused && v.currentTime >= v.duration * 0.95) finish(); }, 90000);
  });
  var creditsT = null;
  on("waiting", function (v) { if (S.phase === "live" && v === S.v && !v.paused && !v.seeking && !stalled) { stalled = true; ev("stall"); } });
  on("seeking", function (v) { if (S.phase === "live" && v === S.v && seekFrom === null) seekFrom = r1(lastT); });
  on("seeked", function (v) { if (S.phase === "live" && v === S.v) { clearTimeout(seekTimer); seekTimer = setTimeout(flushSeek, 700); } });   // one event per scrub
  // Sites like YouTube start the film before its length is known, play an ad first in the same
  // element, or swap films without a new "play". So while idle, a playing film is also caught here.
  var lastLook = 0;
  function look(v) {
    if (!onPage()) return;
    if ((S.phase !== "idle" && S.phase !== "ended") || !SIGNED || !SITE || returning || v.paused || preview(v) || Date.now() - lastLook < 1000) return;
    lastLook = Date.now();
    if (canOffer(v)) offer(v);
  }
  on("durationchange", look);
  on("durationchange", peek);
  on("playing", look);
  on("timeupdate", function (v) {
    adTick(v);
    look(v);
    if (v !== S.v) return;
    if (S.phase === "live" && !v.seeking) {
      lastT = v.currentTime;
      if (!v.paused && !stalled && Date.now() - lastSync > 15000) { lastSync = Date.now(); ev("sync"); }   // heartbeat: drift and missed events
      paintChip();
    }
  });
  on("ratechange", function (v) { if (S.phase === "live" && v === S.v) { ev("sync"); sig("rate", { value: v.playbackRate }); } });
  on("volumechange", function (v) {
    if (S.phase !== "live" || v !== S.v) return;
    clearTimeout(volT);
    volT = setTimeout(function () {
      var vol = v.muted ? 0 : r1(v.volume * 100) / 100;
      if (lastVol !== null && (v.muted ? lastVol > 0 : lastVol === 0)) sig(v.muted ? "muted" : "unmuted", { value: vol });
      else if (lastVol === null || Math.abs(vol - lastVol) >= 0.05) sig("volume", { value: vol });
      lastVol = vol;
      clearTimeout(lowT);
      if (vol > 0 && (vol < 0.15 || vol > 0.9)) lowT = setTimeout(function () { sig(vol < 0.15 ? "volume_low" : "volume_high", { value: vol }); }, 5000);
    }, 800);
  });
  on("ended", function (v) { if (S.phase === "live" && v === S.v) finish(); });

  function flushSeek() {
    clearTimeout(seekTimer);
    if (seekFrom === null || !S.v || S.v.seeking) return;
    var from = seekFrom; seekFrom = null; lastT = S.v.currentTime;
    if (Math.abs(S.v.currentTime - from) >= 1) ev("seek", { from_s: from });
  }
  // ---------- subtitles on screen, with their film time: lines timed to this exact stream ----------
  var ccLast = "", ccBuf = [], ccSent = 0;
  function ccText(v) {
    var t = "";
    try { [].some.call(v.textTracks || [], function (tr) {
      if (tr.mode !== "showing" || !tr.activeCues) return false;
      t = [].map.call(tr.activeCues, function (c) { return c.text || ""; }).join(" "); return !!t; }); } catch (e) {}
    if (!t && SITE && SITE.cc) SITE.cc.some(function (sel) { t = [].map.call(document.querySelectorAll(sel), function (n) { return n.textContent.trim(); }).filter(Boolean).join(" "); return !!t; });
    return t.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim().slice(0, 300);
  }
  function ccFlush() { if (!ccBuf.length) return; var items = ccBuf.splice(0, 200); ccSent = Date.now(); bg("captions", { items: items }); }
  setInterval(function () {
    if (S.phase !== "live" || !S.v || S.v.paused || isAd()) return;
    var t = ccText(S.v);
    if (t && t !== ccLast) ccBuf.push({ media_s: r1(S.v.currentTime), text: t });
    ccLast = t;
    if (ccBuf.length >= 40 || (ccBuf.length && Date.now() - ccSent > 20000)) ccFlush();
  }, 400);

  function ev(kind, extra) {
    var m = info(S.v); m.kind = kind;
    if (extra) for (var k in extra) m[k] = extra[k];
    var id = S.watchId;
    bg("ev", m).then(function (r) { if (r && r.over && kind !== "end") over(id); });
  }
  // The Watch this tab was following is over (ended elsewhere, replaced, or past carrying on after a long sleep).
  // The chip goes, nothing more is sent for it, and the film may be offered again like any film.
  // stands: the viewer ended it themselves on another device (the hold on their phone). That end stands like Stop
  // here does: the film plays on unasked in this tab (EXT-21). Without it the card would pause the film to ask again.
  function over(id, stands) {
    if (S.phase !== "live" || (id && S.watchId && id !== S.watchId)) return;
    clearTimeout(creditsT); ccBuf = []; sigBuf = [];
    S.phase = "idle"; S.watchId = null; S.wireOff = false; unfill();
    if (S.key) { if (stands) S.declined[S.key] = 1; else delete S.declined[S.key]; }
    close();
  }
  var sigBuf = [], sigT = null;
  function sig(kind, extra) {
    if (S.phase !== "live" && kind !== "return") return;
    var x = { kind: kind, wall_ms: Date.now(), media_s: S.v ? r1(S.v.currentTime) : null };
    if (extra) for (var k in extra) x[k] = extra[k];
    sigBuf.push(x); clearTimeout(sigT); sigT = setTimeout(function () { var items = sigBuf; sigBuf = []; bg("sig", { items: items }); }, 1500);
  }

  // attention around the film
  document.addEventListener("visibilitychange", function () { sig(document.hidden ? "tab_hidden" : "tab_visible"); });
  var blurT = null;
  window.addEventListener("blur", function () { clearTimeout(blurT); blurT = setTimeout(function () { if (!document.hidden) sig("window_blur"); }, 2000); });
  window.addEventListener("focus", function () { if (blurT) { clearTimeout(blurT); blurT = null; } sig("window_focus"); });
  document.addEventListener("fullscreenchange", function () { sig(document.fullscreenElement ? "fullscreen_on" : "fullscreen_off"); mount(); });
  window.addEventListener("pagehide", function () {
    if (S.phase !== "live" || !S.v) return;
    var nearEnd = isFinite(S.v.duration) && S.v.currentTime >= S.v.duration * 0.95;
    if (nearEnd) { finish(true); return; }                     // left during the credits: the Watch is done
    if (!S.v.paused) ev("pause");
    sig("leave"); var items = sigBuf; sigBuf = []; bg("sig", { items: items });
  });

  // ---------- the card ----------
  function mount() {
    if (!host) {
      host = document.createElement("scenapse-wire");
      root = host.attachShadow({ mode: "closed" });
      var st = document.createElement("style"); st.textContent = CSS; root.appendChild(st);
      var box = document.createElement("div"); box.className = "scn"; root.appendChild(box);
      fonts(); loadMark();
    }
    // a player inside a modal dialog or an open popover is in the browser's top layer, above every z-index:
    // the card and the leader have to live in there with it, the same as with a fullscreen player
    var parent = document.fullscreenElement && document.fullscreenElement.tagName !== "VIDEO" ? document.fullscreenElement : (topLayer(S && S.v) || document.documentElement);
    if (host.parentNode !== parent) parent.appendChild(host);
    return root.querySelector(".scn");
  }
  function topLayer(v) {
    var n = v && v.closest ? v.closest("dialog[open],[popover]") : null;
    while (n) {
      try { if (n.matches(":modal")) return n; } catch (e) {}
      try { if (n.matches(":popover-open")) return n; } catch (e) {}
      n = n.parentElement ? n.parentElement.closest("dialog[open],[popover]") : null;
    }
    return null;
  }
  function fonts() {
    if (document.getElementById("scn-fonts")) return;
    var u = function (f) { return chrome.runtime.getURL("fonts/" + f); };
    var st = document.createElement("style"); st.id = "scn-fonts";
    st.textContent = "@font-face{font-family:'Scn Display';src:url(" + u("bagnard-sans.woff2") + ") format('woff2');font-weight:100 900;font-display:swap}" +
      "@font-face{font-family:'Scn Film';src:url(" + u("big-shoulders-display.woff2") + ") format('woff2');font-weight:100 900;font-display:swap;size-adjust:118%}" +
      "@font-face{font-family:'Scn Sans';src:url(" + u("isans.woff2") + ") format('woff2');font-weight:400 700;font-display:swap}";
    (document.head || document.documentElement).appendChild(st);
  }
  function close() { if (host) host.remove(); host = null; root = null; lastHtml = ""; }
  function loadMark() {
    if (MARK || loadMark.busy) return; loadMark.busy = true;
    fetch(chrome.runtime.getURL("brand/mark.svg")).then(function (r) { return r.text(); }).then(function (t) {
      if (t.indexOf("<svg") !== 0) return;
      MARK = t.replace(/ xmlns:c2pa="[^"]*"/, "").replace(/stroke="#C8283E"/g, 'stroke="#F3E3E0"');
      if (root && root.querySelector(".ng")) { lastHtml = ""; render(); }
    }).catch(function () {});
  }

  // ---------- V3 components: Ready to WIRE bar that opens into the WIRE up sheet ----------
  var IC = {
    film: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M10 9.2v5.6l4.6-2.8z"/></svg>',
    phone: '<svg viewBox="0 0 24 24"><rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/></svg>',
    watch: '<svg viewBox="0 0 24 24"><rect x="6.5" y="6.5" width="11" height="11" rx="3"/><path d="M9 6.5l.7-4h4.6l.7 4M9 17.5l.7 4h4.6l.7-4M12 10v2.2l1.5 1"/></svg>',
    buds: '<svg viewBox="0 0 24 24"><path d="M8.5 4.5a3.5 3.5 0 0 0-3.5 3.5v2.5a3.5 3.5 0 0 0 3 3.46V19.5h2v-15z"/><path d="M15.5 4.5A3.5 3.5 0 0 1 19 8v2.5a3.5 3.5 0 0 1-3 3.46V19.5h-2v-15z"/></svg>',
    clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
    shield: '<svg viewBox="0 0 24 24"><path d="M12 3 5 6v5.5c0 4.2 3 7.6 7 9.5 4-1.9 7-5.3 7-9.5V6z"/><path d="M9.5 12.2 11.3 14l3.4-3.6"/></svg>',
    rack: '<svg viewBox="0 0 24 24"><rect x="3.5" y="6" width="17" height="12" rx="2"/><circle cx="9" cy="12" r="2"/><circle cx="15" cy="12" r="2"/><path d="M11 12h2"/></svg>',
    chev: '<svg class="cv" viewBox="0 0 16 16"><path d="M4 6l4 4 4-4"/></svg>',
    x: '<svg viewBox="0 0 16 16"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/></svg>',
    out: '<svg viewBox="0 0 16 16"><path d="M5 11l6-6M6 5h5v5"/></svg>',
    splice: '<svg viewBox="0 0 24 24"><path d="M3 8.5h5.5c3 0 4 7 7 7H21M3 15.5h5.5c1.2 0 2-1 2.8-2.2M21 8.5h-5.5c-1 0-1.8.8-2.5 1.8"/></svg>',
    tick: '<svg viewBox="0 0 16 16"><path d="M3.8 8.3 6.6 11 12.2 5.2"/></svg>',
    next: '<svg viewBox="0 0 16 16"><path d="M6 4l4 4-4 4"/></svg>'
  };
  function state() {
    var d = S.devices, p = d && d.phone;
    if (S.phase === "live") return ["live", "WIREd"];
    if (S.phase === "ended") return ["ok", "Recorded"];
    if (p && p.recording) return ["live", "Phone recording"];
    if (p && p.state === "ready" && p.online) return ["ok", "Ready to WIRE"];
    if (p && p.state === "ready") return ["wait", "Phone not in reach"];
    if (!d) return ["wait", "Checking your phone"];
    return ["off", "Phone not set up"];
  }
  function devs() {
    var d = S.devices || {}, on = function (k) { var x = d[k]; return x && (x.state === "ready" || x.recording); };
    return '<span class="devs"><i class="dev' + (on("phone") ? "" : " no") + '">' + IC.phone + '</i><i class="dev' + (on("watch") ? "" : " no") + '">' + IC.watch + "</i>" +
      (on("earbuds") ? '<i class="dev">' + IC.buds + "</i>" : "") + "</span>";
  }
  function bar(closable) {
    var s = state();
    return '<div class="bar"><span class="lt ' + s[0] + '"></span><b class="wt">' + s[1] + "</b>" + devs() +
      (P.flow ? '<button class="xb" data-a="fold" aria-label="Back to the pill">' + IC.x + "</button>"
        : closable ? '<button class="xb" data-a="cancel" aria-label="Cancel WIRE up">' + IC.x + "</button>" : "") + "</div>";
  }
  // the hero: poster (or a velvet tile) beside the question and the film, so the card reads as one block
  function poster(f) {
    var t = (f && f.title) || (S.ask && S.ask.title) || title();
    if (f && f.poster && S.artFor !== f.poster) { S.artFor = f.poster; bg("art", { src: f.poster }).then(function (r) { if (r && r.data) { S.art = r.data; render(); } }); }
    return S.art && f && S.artFor === f.poster ? '<img class="po" alt="" src="' + S.art + '">' : '<span class="po">' + esc(t.charAt(0)) + "</span>";
  }
  function hero(f, h, l1, l2) {
    return '<div class="hero">' + poster(f) + '<div class="ht"><h1 class="h">' + h + '</h1><p class="l1 fn">' + l1 + '</p><p class="l2">' + l2 + "</p></div></div>";
  }
  function filmName(f) { var t = (f && f.title) || (S.ask && S.ask.title) || title(); return esc(t) + (f && f.year ? ", " + f.year : ""); }
  function where(f) {
    var parts = [SITE ? SITE.name : location.hostname], v = S.v;
    var rt = (v && isFinite(v.duration) && v.duration) || (f && f.runtime_s); if (rt) parts.push(runtime(rt));
    return parts.map(esc).join(", ");
  }
  function meta(f, noTitle) {
    var v = S.v, parts = [];
    var t = (f && f.title) || (S.ask && S.ask.title) || title();
    if (noTitle) { if (f && f.year) parts.push(String(f.year)); }
    else parts.push(t + (f && f.year ? " (" + f.year + ")" : ""));
    parts.push(SITE ? SITE.name : location.hostname);
    var rt = (v && isFinite(v.duration) && v.duration) || (f && f.runtime_s);   // the cut on screen wins
    if (rt) parts.push(runtime(rt));
    return parts.map(esc).join(", ");
  }
  function cta(a, label, dim) { return '<button class="cta' + (dim ? " dim" : "") + '" data-a="' + a + '"><i>' + '<svg viewBox="0 0 10 10"><path d="M3 1.8v6.4L8.2 5z"/></svg></i>' + label + "</button>"; }

  var lastPhase = "", phaseAt = 0, lastHtml = "";
  function render() {
    var box = mount(), f = S.film, html = "";
    if (lastPhase !== S.phase && !(lastPhase === "ask" && S.phase === "w") && !(lastPhase === "w" && S.phase === "ask")) phaseAt = Date.now();
    var fresh = Date.now() - phaseAt < 400;
    lastPhase = S.phase;
    box.className = "scn " + S.phase + (fresh ? " fresh" : "");
    place();
    var sc = box.querySelector(".sheet"); var keep = sc ? sc.scrollTop : 0;
    if (S.phase === "ask" || S.phase === "w") {
      var open = S.phase === "w";
      var lf = !S.consent && S.left;        // this film was left unfinished: its Watch carries on (EXT-22)
      if (!lf && S.leftWait && !S.consent) { close(); return; }      // a moment, until the server says whether it was: one card, never two in a row
      var when = lf ? "Left at " + esc(runtime(lf.left_s)) + ", " + esc(ago(lf.ended_ms)) : "";
      var xk = '<button class="xb" data-a="no" aria-label="Close">' + IC.x + "</button>";
      if (lf || S.consent) P.on = false;       // Continue WIREing and an unfinished account keep their own cards
      // Asked small, in the film's top right corner: poster, the question, one Recap line, Yes, a cross. The arrow opens the whole card there.
      html = P.on && !open ? pill() : lf && !open ? '<div class="sheet cn"><div class="cnr">' + poster(f) + '<div class="cnt"><h1 class="cnh">Continue WIREing?</h1>' +
        '<p class="cnl">' + when + "</p></div>" + xk + "</div>" +
        // the Recap stays one word until it is pointed at (or pressed): then the scene before the one they stopped in
        '<div class="cna"><button class="cny" data-a="yes">Yes</button>' +
        (lf.recap ? '<button class="rc" data-a="recap" aria-expanded="' + !!S.recap + '">Recap' + IC.chev + "</button>" : "") +
        '<span class="cng"></span><button class="ex" data-a="w" aria-label="More" aria-expanded="false">' + IC.out + "</button></div>" +
        (lf.recap ? '<p class="cnp' + (S.recap ? " on" : "") + '">' + esc(lf.recap) + "</p>" : "") + "</div>"
      : lf ? '<div class="sheet cnx"><div class="bar"><span class="lt ' + state()[0] + '"></span><b class="wt">' + state()[1] + "</b>" + devs() + xk + '</div><div class="bd">' +
        hero(f, "Continue WIREing?", filmName(f), when) +
        (lf.recap ? '<p class="recap"><b>Recap</b>' + esc(lf.recap) + "</p>" : "") +
        '<div class="go">' + cta("yes", "Continue") + "</div>" +
        '<button class="see" data-a="fresh">Start a new Watch</button></div></div>'
      : '<div class="sheet' + (P.flow ? " pr" : "") + '">' + bar(false) + '<div class="bd">' +
        hero(f, "You wanna WIRE up?", filmName(f), where(f)) +
        (S.consent
          ? '<div class="card st"><div class="sh"><span class="cdot"></span><b>Finish setting up on Scenapse</b></div><p class="cs">A couple of choices on your account come first. Then WIRE up here.</p></div>' +
            '<div class="acts">' + '<button class="cta" data-a="account">Finish setting up</button>' + '<button class="ghost" data-a="retry">Try again</button></div>'
          : '<div class="acts">' + cta("yes", "WIRE up") + '<button class="ghost" data-a="no">Not now</button></div>') +
        '<div class="more' + (open ? " open" : "") + '"><button class="mh" data-a="w" aria-expanded="' + open + '"><span>What happens in the <b class="ww">W</b>atch</span>' + IC.chev + "</button>" +
        (open ? wPanel() : "") + "</div></div></div>";
    } else if (S.phase === "bye" || S.phase === "allow") {
      html = pill();
    } else if (S.phase === "setup") {
      var w = waitState();
      if (P.on && w.cta) P.on = false;          // no phone to tap: the card has the way to start
      html = P.on ? pill(w) : '<div class="sheet' + (P.flow ? " pr" : "") + '">' + bar(true) + '<div class="bd">' +
        hero(f, w.h, filmName(f), where(f)) +
        (S.splice && S.go && S.go.total > 1 ? "" : modeSwitch()) +      // a friend is in: it is a Splice, there is no way back to choose
        (S.splice ? spliceTile() + tracker(S.go) : "") +
        (w.steps && !S.splice ? stepper(w) : "") +          // in a Splice the list of who is in says where things stand
        (w.hint ? '<p class="hint">' + esc(w.hint) + "</p>" : "") +
        (S.splice ? "" : waitTile(f)) +
        (S.splice ? "" : finderLine(f)) +
        (w.cta ? '<div class="go">' + cta("force", w.cta) + "</div>" : "") +
        (w.link ? '<button class="see" data-a="' + w.link[0] + '">' + esc(w.link[1]) + "</button>" : "") + "</div></div>";
    } else if (S.phase === "ended") {
      html = '<div class="sheet">' + bar(false) + '<div class="bd">' +
        hero(f, "It\'s on your Rack", filmName(f), "Introspect while it\'s fresh") +
        '<div class="acts">' + cta("introspect", "Introspect") + '<button class="ghost" data-a="later">Later</button></div></div></div>';
    } else if (S.phase === "live") {
      html = '<div class="chip' + (S.wireOff ? " off" : "") + '" tabindex="0"><span class="lt ' + (S.wireOff ? "wait" : "live") + '"></span><b>' + (S.wireOff ? "WIRE paused" : "WIREd") + '</b><span class="tc"></span>' +
        '<span class="menu"><button data-a="wire">' + (S.wireOff ? "Resume WIREing" : "Pause WIREing") + '</button><button data-a="stop">Stop WIREing</button></span></div>';
    }
    if (html === lastHtml && box.firstElementChild) return;   // nothing changed: keep spinners and hovers as they are
    lastHtml = html;
    box.innerHTML = html;
    var nc = box.querySelector(".sheet"); if (nc && !fresh) nc.scrollTop = keep;
    box.querySelectorAll("[data-a]").forEach(function (b) { b.addEventListener("click", act); });
    box.querySelectorAll("[data-q]").forEach(function (b) { b.addEventListener("click", answer); });
    var ng = box.querySelector(".ng"); if (ng) { ng.addEventListener("click", function () { P.open = true; paintPill(); }); paintPill(); }
    if (S.phase === "live") { paintChip(); fadeChip(); }
  }

  function wPanel() {
    var who = S.devices || {}, kit = ["Your phone"];
    if (who.watch && who.watch.state === "ready") kit.push("watch");
    if (who.earbuds && who.earbuds.state === "ready") kit.push("earbuds");
    var k = kit.join(", ").replace(/, ([^,]*)$/, " and $1");
    var rows = [
      [IC.clock, "Watch as usual", "Pause, skip or rewind. Scenapse keeps the film's clock."],
      [IC.phone, "Your body speaks", k + " pick up stillness, jolts and pulse. That's the Unspoken."],
      [IC.shield, "Nothing else is recorded", "Not your screen, your mic or this page."],
      [IC.rack, "Then it's a cassette", "When the credits roll, it lands in your Rack."]
    ];
    return '<ul class="list w">' + rows.map(function (r) {
      return '<li class="row"><i class="ic">' + r[0] + '</i><span class="nm"><b>' + esc(r[1]) + "</b><small>" + esc(r[2]) + "</small></span></li>";
    }).join("") + "</ul>";
  }
  function readyLine(f) {
    var sub = f.has_subtitles, scr = !!f.script_url;
    if (sub && scr) return "Script and subtitles found";
    if (sub) return "Subtitles found";
    if (scr) return "Script found";
    return "The film\'s own clock carries this " + '<b class="ww">W</b>atch';
  }
  // One thing to do at a time. The laptop says yes, the phone goes in the pocket and is tapped twice, the film
  // rolls by itself. Start here is only the way out when there is no phone to tap.
  function waitState() {
    var d = S.devices || {}, p = d.phone || {}, g = S.go;
    var me = !!(g && g.armed.some(function (x) { return x.you; })), rolling = !!(g && g.release), many = !!(g && g.total > 1);
    var hasPhone = p.state === "ready" || p.recording, w = { steps: true, at: 2 };
    if (rolling) { w.h = "Rolling in a moment"; w.at = 3; }
    else if (me) { w.h = "You\'re in"; w.hint = g.waiting.length ? g.armed.length + " of " + (g.total - g.skipped.length) + " tapped. Waiting for " + who(g.waiting) : ""; w.link = ["force", "Start without them"]; }
    else if (!S.devices) { w.h = "Checking your phone"; }
    else if (!hasPhone) { w.h = "Ready when you are"; w.steps = false; w.cta = "Start the film"; w.link = ["open", "Add your phone"]; }
    else if (!p.online && !p.recording) { w.h = "Open Scenapse on your phone"; w.hint = "Then pocket it and tap it twice."; w.link = ["force", "Start without my phone"]; }
    else { w.h = "Pocket your phone, tap it twice"; w.hint = S.splice && !many ? "Friends scan the code. You tap last." : "Screen facing your leg. The film starts by itself."; w.link = ["force", "Start without the tap"]; }
    if (many && !me && !rolling && w.steps) w.hint = g.armed.length + " of " + (g.total - g.skipped.length) + " tapped. The film waits for everyone.";
    // the host's own tap starts a Splice: friends tap first, the host last
    if (g && g.host_go && !rolling && w.steps && hasPhone) {
      w.hint = trackLine(g) + ".";
      // the host is asked for the tap only when it is the host's turn: until then the friends are (his tracker, EXT-23)
      var tk = trackParts(g);
      if (tk.host && tk.host.p.you && !tk.host.on && !tk.ready && w.h === "Pocket your phone, tap it twice") w.h = "Friends tap first";
    }
    // the Splice was just opened and the server has not answered yet: the same headline, no flash of the other one
    else if (S.splice && !g && w.steps && w.h === "Pocket your phone, tap it twice") w.h = "Friends tap first";
    return w;
  }
  // Who is watching: Just me, unless the viewer says Splice. Splice puts the code on this card, where
  // friends can scan it off the big screen; the phone only has to go in the pocket.
  function modeSwitch() {
    var sp = !!S.splice || S.splicing;
    if (S.preset) return '<p class="pre"><b>' + (S.preset.how === "splice" ? "Splice" : "Just me") + "</b>Already chosen</p>" + (S.modeNote ? '<p class="hint">' + esc(S.modeNote) + "</p>" : "");
    return '<div class="seg" role="radiogroup" aria-label="Who is watching">' +
      '<button role="radio" aria-checked="' + !sp + '" data-a="solo">Just me</button>' +
      '<button role="radio" aria-checked="' + sp + '" data-a="splice">Splice</button></div>' +
      (S.modeNote ? '<p class="hint">' + esc(S.modeNote) + "</p>" : "");
  }
  function spliceTile() {
    var g = S.go, n = g && g.total > 1 ? g.total - 1 : 0;
    return '<div class="card sp"><div class="qr"><svg viewBox="0 0 ' + S.splice.n + " " + S.splice.n + '" shape-rendering="crispEdges" role="img" aria-label="Splice QR code"><path d="' + S.splice.path + '"/></svg></div>' +
      '<div class="spt"><small>Friends scan with their phone</small><b class="code">' + esc(S.splice.code) + "</b>" +
      "<small>" + (n ? n + (n === 1 ? " friend is in" : " friends are in") : "or type this code in Scenapse") + "</small></div></div>";
  }
  // The Splice tracker: one drawing on the laptop card and on every phone (EXT-23, BE-24). Friends sit on the left and
  // tap in any order; each lights up with a tick. The host sits on the right, taps last, and that tap starts the film.
  function trackParts(g) {
    var all = g.armed.map(function (p) { return { p: p, on: true }; }).concat(g.waiting.map(function (p) { return { p: p, on: false }; }));
    var host = all.filter(function (x) { return x.p.host; })[0] || null, me = all.filter(function (x) { return x.p.you; })[0] || null;
    var fr = all.filter(function (x) { return !x.p.host; }).sort(function (a, b) { return a.p.viewer_id - b.p.viewer_id; });
    var inn = fr.filter(function (x) { return x.on; }).length;
    return { host: host, me: me, fr: fr, inn: inn, ready: fr.length > 0 && inn === fr.length };
  }
  function trackLine(g) {
    if (!g || !g.host_go) return "";
    var t = trackParts(g), mine = !!(t.host && t.host.p.you), hn = t.host ? tkFirst(t.host.p.name) : "The host";
    if (t.host && t.host.on) return "Everyone\u2019s in. The film is starting";
    if (!t.fr.length) return mine ? "Friends scan the code. You tap last" : "";
    if (!t.ready) return t.inn + " of " + t.fr.length + " tapped. " + (mine ? "You tap last" : hn + " taps last");
    return mine ? "Everyone\u2019s in. Your double tap starts the film" : "Everyone\u2019s in. Waiting for " + hn + "\u2019s tap";
  }
  function tkFirst(n) { return String(n || "").split(/\s+/)[0] || "Someone"; }
  function tkEsc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function tracker(g) {
    if (!g || !g.host_go) return "";
    var t = trackParts(g);
    var one = function (x) {
      var n = tkFirst(x.p.name);
      return '<span class="tp' + (x.on ? " on" : "") + '"><i>' + tkEsc(n.charAt(0).toUpperCase()) + (x.on ? '<u><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3.8 8.3 6.6 11 12.2 5.2"/></svg></u>' : "") + "</i><b>" + (x.p.you ? "You" : tkEsc(n)) + "</b></span>";
    };
    return '<div class="trk' + (t.ready ? " rdy" : "") + '" role="group" aria-label="Who has tapped">' +
      '<div class="tb"><small>Friends, any order</small><div class="tr">' + (t.fr.length ? t.fr.map(one).join("") : '<span class="tp no"><i>+</i><b>Scan to join</b></span>') + "</div></div>" +
      '<span class="ta"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3.5 10.5 8 6 12.5"/></svg></span>' +
      '<div class="tb tg"><small>Host, last</small><div class="tr">' + (t.host ? one(t.host) : "") + "</div></div></div>";
  }
  function spliceLine() {
    var g = S.go;
    if (!g || g.total < 2) return "Splice, waiting for friends";
    return trackLine(g) || (g.total + " in, " + g.armed.length + " tapped");
  }
  // the same count as dots on the pill: a dot a friend, lit when tapped, then the host's
  function dots() {
    var g = S.go; if (!g || !g.host_go || g.total < 2) return "";
    var t = trackParts(g);
    return '<span class="dt' + (t.ready ? " rdy" : "") + '" aria-hidden="true">' + t.fr.map(function (x) { return '<i class="' + (x.on ? "on" : "") + '"></i>'; }).join("") + '<i class="h' + (t.host && t.host.on ? " on" : "") + '"></i></span>';
  }
  // The pill: the mark and one short line. Asked, it opens on hover (a tap on a touch screen) to Yes and No, the
  // Splice key and the arrow to the whole card. After Yes it says what to do, and speaks up if the film rolls untapped.
  var QUOTES = ["I\u2019ll be back.", "Tomorrow is another day.", "I\u2019ll be right here.", "So long, partner."];
  function pill(w) {
    var mk = '<span class="mk">' + MARK + "</span>";
    if (S.phase === "bye") return '<div class="ng"><span class="mk">' + MARK + "</span><b>" + esc(P.bye) + "</b></div>";
    if (S.phase === "allow") return P.refused
      ? '<div class="ng open" tabindex="0">' + mk + '<b>The player isn\u2019t allowed</b><span class="ot"><span class="yn"><button data-a="allow">Try again</button><button data-a="noallow">No</button></span></span></div>'
      : '<div class="ng' + (P.asking ? " open" : "") + '" tabindex="0">' + mk + '<b>WIRE up?</b><span class="ot"><span class="yn"><button data-a="allow">Yes</button><button data-a="noallow">No</button></span></span></div>';
    if (S.phase === "ask") return '<div class="ng" tabindex="0">' + mk + '<b>WIRE up?</b><span class="ot"><span class="yn"><button data-a="yes">Yes</button><button data-a="no">No</button></span>' +
      '<button class="ex" data-a="psplice" aria-label="Splice with friends">' + IC.splice + "</button>" +
      '<button class="ex" data-a="card" aria-label="Open the card">' + IC.out + "</button></span></div>";
    var sp = !!S.splice || S.splicing, playing = S.v && !S.v.paused;
    var line = P.flash || (sp ? spliceLine() : (P.nag && playing && !(w && w.at === 3) ? P.nag : w.h));
    if (needBack()) return '<div class="ng" tabindex="0">' + mk + '<b class="sw">' + (P.why ? "Netflix won\u2019t let Scenapse rewind it" : "Play it from the beginning") + "</b>" +
      '<button class="wy" data-a="why" aria-expanded="' + (P.why ? "true" : "false") + '">' + (P.why ? "Got it" : "Why?") + "</button>" +
      '<button class="xb" data-a="cancel" aria-label="Cancel WIRE up">' + IC.x + "</button></div>";
    return '<div class="ng" tabindex="0">' + mk + '<i class="al">!</i>' + (sp && !P.flash ? dots() : "") + '<b class="sw">' + esc(line) + "</b>" +
      '<button class="ex" data-a="card" aria-label="Open the card">' + IC.out + "</button>" +
      '<button class="xb" data-a="cancel" aria-label="Cancel WIRE up">' + IC.x + "</button></div>";
  }
  function paintPill() {
    var n = root && root.querySelector(".ng"); if (!n) return;
    var playing = S.v && !S.v.paused;
    var sm = ((P.small && S.phase === "ask") || (P.quiet && S.phase === "setup" && !P.flash)) && !needBack(), b = n.querySelector("b");
    // the words close from their real width, so the shrink is one even move from its first moment
    if (b && !sm && !n.classList.contains("small")) { var bw = b.scrollWidth; if (bw > 22) b.style.maxWidth = (bw + 1) + "px"; }   // scrollWidth: the words' whole width, whatever clips them now
    if (sm && !n.classList.contains("small")) P.smallAt = Date.now();
    n.classList.toggle("small", sm);
    // it shrinks first, then dims
    n.classList.toggle("away", S.phase === "ask" && P.small && playing && Date.now() - P.moved > 3000 && Date.now() - (P.smallAt || 0) > 1100);
    n.classList.toggle("open", P.open);
    var held = !!S.hold && P.flow && (S.phase === "ask" || S.phase === "setup");
    n.classList.toggle("held", held);
    var box = n.parentNode, d = box.querySelector(".dm");
    if (!d) { d = document.createElement("div"); d.className = "dm"; box.insertBefore(d, box.firstChild); }
    d.classList.toggle("on", held);
    if (held && S.v && S.v.isConnected) {
      var q = S.v.getBoundingClientRect();
      d.style.left = Math.max(0, q.left) + "px"; d.style.top = Math.max(0, q.top) + "px";
      d.style.width = Math.max(0, Math.min(innerWidth, q.right) - Math.max(0, q.left)) + "px"; d.style.height = Math.max(0, Math.min(innerHeight, q.bottom) - Math.max(0, q.top)) + "px";
    }
  }
  // the pill and what opens from it sit on the film's own top right corner, wherever the player is on the page
  function place() {
    var box = root && root.querySelector(".scn"); if (!box) return;
    var t = 12, r = 16, an = S.phase === "allow" ? P.frame : S.v;
    if (an && an.isConnected) {
      var q = an.getBoundingClientRect();
      if (q.width >= 200 && q.bottom > 80 && q.top < innerHeight - 80) { t = Math.max(12, Math.round(q.top) + 12 + ((SITE && SITE.dy) || 0)); r = Math.max(16, Math.round(innerWidth - q.right) + 12); }
    }
    box.style.setProperty("--ct", t + "px"); box.style.setProperty("--cr", r + "px");
  }
  // The way back (EXT-27). In an app window (Prime Video installed as an app) there is no Scenapse icon to press, so a
  // pill that was closed leaves its cassette mark on the film's corner. It is not there while he watches: it shows when
  // the pointer moves and one press brings "WIRE up?" back. It goes with its film.
  var G = null;
  function ghost(v, key) {
    ghostOff(); if (!v || !v.isConnected || !MARK || !P.flow) return;
    var el = document.createElement("scenapse-back"), sr = el.attachShadow({ mode: "closed" });
    sr.innerHTML = "<style>button{all:initial;position:fixed;z-index:2147483646;display:grid;place-items:center;width:36px;height:24px;border-radius:3px;background:#7A1422;cursor:pointer;opacity:0;pointer-events:none;transition:opacity .4s}" +
      "button.on,button:focus-visible{opacity:1;pointer-events:auto}button::before{content:'';position:absolute;inset:-12px}svg{display:block;width:36px;height:24px}</style><button aria-label=\"WIRE up this film\" title=\"WIRE up?\">" + MARK + "</button>";
    var b = sr.querySelector("button");
    b.addEventListener("click", function (e) {
      e.stopPropagation(); var g = G; ghostOff();
      if (!g || S.phase !== "idle" || !g.v.isConnected) return;
      delete S.declined[g.key]; noTitle = ""; askNow(g.v);
    });
    G = { v: v, key: key, el: el, b: b, moved: 0 };
    ghostPaint();
  }
  function ghostOff() { if (G) G.el.remove(); G = null; }
  function ghostPaint() {
    if (!G) return;
    if (S.phase !== "idle" || !G.v.isConnected || keyOf(G.v) !== G.key) { ghostOff(); return; }
    var parent = document.fullscreenElement && document.fullscreenElement.tagName !== "VIDEO" ? document.fullscreenElement : (topLayer(G.v) || document.documentElement);
    if (G.el.parentNode !== parent) parent.appendChild(G.el);
    var q = G.v.getBoundingClientRect(), t = 12, r = 16;
    if (q.width >= 200 && q.bottom > 80 && q.top < innerHeight - 80) { t = Math.max(12, Math.round(q.top) + 12 + ((SITE && SITE.dy) || 0)); r = Math.max(16, Math.round(innerWidth - q.right) + 12); }
    G.b.style.top = (t + 10) + "px"; G.b.style.right = r + "px";
    G.b.classList.toggle("on", Date.now() - G.moved < 3000);
  }
  // A page added alone (EXT-19) can be left without a reload: a pill nobody answered goes with the page it was for.
  function strayed() { return S.phase === "ask" && P.flow && PAGED && onPage() && !SITE; }
  setInterval(function () {
    if (strayed()) { pillStop(); P.on = false; S.phase = "idle"; release(true); close(); return; }
    if (root && S.phase !== "idle") { place(); paintPill(); }
    ghostPaint();
  }, 500);
  document.addEventListener("mousemove", function () { if (G) { var gw = Date.now() - G.moved > 3000; G.moved = Date.now(); if (gw) ghostPaint(); } if (S.phase === "ask" && P.small) { var was = Date.now() - P.moved > 3000; P.moved = Date.now(); if (was) paintPill(); } }, { capture: true, passive: true });
  // Said yes, but the film is rolling and the phone was never tapped: the pill speaks up, states the fact once,
  // then is only the mark with a badge on its corner. Never while a Splice is gathering.
  function unwired() {
    var g = S.go, me = !!(g && g.armed.some(function (x) { return x.you; }));
    if (P.nagged || S.phase !== "setup" || !S.v || S.v.paused || S.splice || S.splicing || me) return;
    P.nagged = true;
    var say = function (t) { if (S.phase === "setup") { P.nag = t; render(); } };
    say("Ah... excuse me");
    later(function () { say("You\u2019re starting without me"); }, 2600);
    later(function () { say("You haven\u2019t WIREd yet"); }, 7600);
    later(function () { if (S.phase === "setup") { P.quiet = true; P.open = false; paintPill(); } }, 13600);
  }
  function goodbye(text) {
    pillStop(); P.on = true; P.bye = text; P.open = false; S.phase = "bye"; render();
    later(function () { var n = root && root.querySelector(".ng"); if (n) n.classList.add("bye"); }, 2600);
    later(function () { if (S.phase === "bye") { S.phase = "idle"; close(); ghost(S.v, S.key); } }, 3200);
  }
  // friends coming in and tapping are said on the pill for a moment, by name
  function flashes(was, g) {
    if (!was || !g || !(S.splice || S.splicing)) return;
    var ids = function (x) { return x.armed.concat(x.waiting).map(function (p) { return p.viewer_id; }); }, old = ids(was), oldIn = was.armed.map(function (p) { return p.viewer_id; }), say = "";
    g.armed.concat(g.waiting).forEach(function (p) { if (!p.you && old.indexOf(p.viewer_id) < 0) say = p.name + " joined"; });
    g.armed.forEach(function (p) { if (!p.you && oldIn.indexOf(p.viewer_id) < 0 && old.indexOf(p.viewer_id) >= 0) say = p.name + " tapped"; });
    if (!say) return;
    P.flash = say; later(function () { if (P.flash === say) { P.flash = ""; if (S.phase === "setup") render(); } }, 2800);
  }
  function setMode(splice) {
    S.modeNote = "";
    if (splice) {
      if (S.splice || S.splicing) return;
      S.splicing = true; render();
      bg("splice").then(function (r) {
        S.splicing = false;
        if (r && r.code) S.splice = r; else S.modeNote = (r && r.error) || "Splice could not open. Try again.";
        if (S.phase === "setup") render();
      });
    } else if (S.splice) {
      var id = S.splice.id;
      bg("unsplice", { id: id }).then(function (r) {
        if (r && r.ok) S.splice = null; else S.modeNote = r && r.status === 409 ? "A friend is already in. This is a Splice now." : ((r && r.error) || "Try again.");
        if (S.phase === "setup") render();
      });
    }
  }
  function stepper(w) {
    var names = ["WIRE up", "Pocket, tap twice", "Film rolls"];
    return '<ol class="path">' + names.map(function (n, i) {
      var k = i + 1, cls = k < w.at ? "done" : k === w.at ? "now" : "";
      return '<li class="' + cls + '"><i>' + (k < w.at ? IC.tick : k) + "</i><span>" + n + "</span></li>";
    }).join("") + "</ol>";
  }
  function finderLine(f) {
    var ready = f && f.status === "ready";
    return '<p class="fl">' + (ready ? '<span class="okc">' + IC.tick + "</span>" : '<span class="spin"></span>') +
      "<span>" + (ready ? readyLine(f) : "Finding the script and subtitles") + "</span></p>";
  }
  // trivia and questions while the film info loads (questions first: they shape the checklist)
  function items(f) {
    var q = ((f && f.questions) || []).filter(function (x) { return x.id !== "who"; }).map(function (x) { return { kind: "question", q: x }; });   // "who" is the Just me / Splice switch
    var t = ((f && f.trivia) || []).map(function (x) { return { kind: "trivia", t: x }; });
    var out = [];
    while (q.length || t.length) { if (q.length) out.push(q.shift()); if (t.length) out.push(t.shift()); }
    return out;
  }
  function waitTile(f) {
    var all = items(f); if (!all.length) return "";
    var i = S.wait % all.length, it = all[i], body;
    if (it.kind === "trivia") {
      body = '<p class="fact">' + esc(it.t.fact) + '</p><p class="src">' + esc(it.t.source || "") + "</p>";
      if (S.shown.indexOf(it.t.fact) < 0) S.shown.push(it.t.fact);
    } else {
      var a = S.answers[it.q.id];
      body = '<p class="fact">' + esc(it.q.prompt) + '</p><div class="chips">' + it.q.options.map(function (o) {
        return '<button class="chipb' + (a === o ? " sel" : "") + '" data-q="' + esc(it.q.id) + '" data-v="' + esc(o) + '">' + esc(o) + "</button>";
      }).join("") + "</div>";
    }
    return '<div class="card"><div class="th"><span>' + (it.kind === "trivia" ? "While you wait" : "Before the film") + "</span>" +
      '<button class="nx" data-a="next">' + (i + 1) + " of " + all.length + IC.next + "</button></div>" + body + "</div>";
  }
  function act(e) {
    var a = e.currentTarget.getAttribute("data-a");
    e.stopPropagation();
    if (a === "allow") {
      var ah = P.host; P.asking = true; P.refused = false; render();
      bg("allowFrame", { host: ah }).then(function (r) {
        P.asking = false;
        if (r && r.allowed) allowEnd();                                   // the frame's own script takes it from here
        else if (S.phase === "allow") { P.refused = true; render(); }
      });
    }
    else if (a === "noallow") { NO_FRAME[P.host] = 1; allowEnd(); }
    else if (a === "why") { P.why = !P.why; render(); }
    else if (a === "w") { S.phase = S.phase === "w" ? "ask" : "w"; render(); }
    else if (a === "no") { if (P.flow && !S.left && !S.consent) { S.declined[S.key] = 1; if (S.poster) { noTitle = title(); S.poster = false; } release(true); goodbye(QUOTES[Math.floor(Math.random() * QUOTES.length)]); } else decline(); }
    else if (a === "card") { P.on = false; P.open = false; render(); }
    else if (a === "fold") { P.on = true; P.open = false; if (S.phase === "w") S.phase = "ask"; render(); }
    else if (a === "psplice") { P.on = false; P.open = false; S.splicing = true; P.wantSplice = true; arm(); }
    else if (a === "yes") arm();
    else if (a === "recap") { S.recap = !S.recap; render(); }
    else if (a === "fresh") { S.left = null; S.fresh = true; arm(); }
    else if (a === "next") { S.wait++; render(); }
    else if (a === "solo") setMode(false);
    else if (a === "splice") setMode(true);
    else if (a === "force") start();
    else if (a === "cancel") {
      bg("cancel"); stopPolls(); S.declined[S.key] = 1;
      if (P.flow && P.nagged) { release(true); goodbye("So close, yet so far. Bye."); }
      else { pillStop(); S.phase = "idle"; release(true); close(); ghost(S.v, S.key); }
    }
    else if (a === "introspect") { bg("openSite", { path: "/cassette.html?watch=" + S.watchId + "#introspect" }); close(); S.phase = "idle"; }
    else if (a === "later") { close(); S.phase = "idle"; }
    else if (a === "stop") finish();
    else if (a === "wire") wire(!S.wireOff);
    else if (a === "open") bg("openSite", { path: "/room.html" });
    else if (a === "account") bg("openSite", { path: "/account" });
    else if (a === "retry") { S.consent = false; arm(); }
  }
  function answer(e) { var b = e.currentTarget; S.answers[b.getAttribute("data-q")] = b.getAttribute("data-v"); setTimeout(function () { S.wait++; render(); }, 260); render(); }
  function nudge() {
    var b = root && root.querySelector(".path .now, .go .cta"); if (!b) return;
    b.classList.remove("shake"); void b.offsetWidth; b.classList.add("shake");
  }

  // ---------- the leader: a film countdown, 3, 2, 1, laid over the player before the film rolls ----------
  // Real leader footage graded to velvet and peach (leader/leader-321.webm, 3 s, no sound). It sits on
  // top of the player and nothing else, follows it every frame (scroll, resize, fullscreen), and never
  // moves the page. The film stays held until the leader's last frame; a click, Esc, Space or Enter
  // rolls it at once. If the clip cannot load or play on a site, the film simply starts.
  var LEAD_SRC = "leader/leader-321.webm", LEAD_OUT = 280, leadVid = null;
  function preloadLeader() {
    if (leadVid) return leadVid;
    leadVid = document.createElement("video");
    leadVid.muted = true; leadVid.playsInline = true; leadVid.preload = "auto"; leadVid.disablePictureInPicture = true;
    leadVid.setAttribute("aria-hidden", "true"); leadVid.src = chrome.runtime.getURL(LEAD_SRC);
    try { leadVid.load(); } catch (e) {}
    return leadVid;
  }
  function leader(done) {
    var v = S.v, fs = document.fullscreenElement, r0 = v && v.getBoundingClientRect();
    var calm = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    // nothing to lay it over: reduced motion, a hidden tab, a tiny player, or the video element itself fullscreen
    if (calm || !v || document.hidden || !r0 || r0.width < 160 || r0.height < 90 || (fs && fs.tagName === "VIDEO")) { done(false); return; }
    mount();
    var lv = preloadLeader(), over = false, raf = 0, guard = 0, cap = 0;
    var el = document.createElement("div"); el.className = "ldr";
    el.setAttribute("role", "button"); el.setAttribute("aria-label", "Film countdown. Press Escape to start the film now.");
    var hint = document.createElement("span"); hint.className = "lh"; hint.textContent = "Esc to start now";
    el.appendChild(lv); el.appendChild(hint); root.appendChild(el);
    function place() {
      var r = v.getBoundingClientRect();
      var x = Math.max(0, r.left), y = Math.max(0, r.top), w = Math.min(innerWidth, r.right) - x, h = Math.min(innerHeight, r.bottom) - y;
      if (w <= 0 || h <= 0) { el.style.visibility = "hidden"; return; }
      el.style.visibility = ""; el.style.transform = "translate(" + x + "px," + y + "px)";
      el.style.width = w + "px"; el.style.height = h + "px";
    }
    function loop() { if (over) return; place(); raf = requestAnimationFrame(loop); }
    function end(played) {
      if (over) return; over = true;
      cancelAnimationFrame(raf); clearTimeout(guard); clearTimeout(cap);
      document.removeEventListener("keydown", onKey, true);
      lv.onended = lv.onerror = null;
      done(played);
      // the film is rolling underneath; the leader lifts off it
      el.classList.add("out");
      setTimeout(function () { try { lv.pause(); lv.currentTime = 0; } catch (e) {} el.remove(); }, LEAD_OUT + 40);
    }
    function onKey(e) {
      if (e.key === "Escape" || e.key === " " || e.key === "Enter") { e.preventDefault(); e.stopPropagation(); end(false); }
    }
    el.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); end(false); });
    document.addEventListener("keydown", onKey, true);
    lv.onended = function () { end(true); };
    lv.onerror = function () { end(false); };
    place(); raf = requestAnimationFrame(loop);
    try { lv.currentTime = 0; } catch (e) {}
    var p = lv.play(); if (p && p.catch) p.catch(function () { end(false); });
    // the site may block the clip (its own media rules): if it is not moving within 1.2 s, start the film
    guard = setTimeout(function () { if (lv.paused || lv.currentTime < 0.05) end(false); }, 1200);
    cap = setTimeout(function () { end(true); }, 6000);      // never hold a film longer than this
  }

  // ---------- the flow ----------
  // One Watch at a time: while another tab is WIREd, a film here is not asked about (asking would take over
  // that Watch). The check is the background's, which knows the tabs; it answers in a few milliseconds.
  var asking = false;
  function offer(v) {
    if (asking) return; asking = true;
    var h = !v.paused && !S.hold && fresh(v);                                // it started with no pill up: it waits for the pill
    if (h) hold(v);
    bg("busy").then(function (b) {
      asking = false;
      if (b && b.busy) { S.declined[keyOf(v)] = 1; if (h) release(true); return; }   // asked again only after a reload
      if (S.phase === "idle" || S.phase === "ended") { if (S.phase === "ended") close(); askNow(v); }
      else if (h) release(true);
    });
  }
  function offerPoster(v) {
    if (asking) return; asking = true;
    bg("busy").then(function (b) {
      asking = false;
      if (b && b.busy) { noTitle = title(); return; }
      if (S.phase === "idle" && posterOf() === v) { askNow(v); S.poster = true; }
    });
  }
  function askNow(v) {
    ghostOff();
    S.poster = false;
    S.v = v; S.key = keyOf(v); S.ask = info(v); S.film = null; S.answers = {}; S.shown = []; S.wait = 0; S.splice = null; S.splicing = false; S.modeNote = "";
    S.preset = null; S.left = null; S.recap = false; S.fresh = false; S.leftBusy = 0; S.presetWait = null; S.phase = "ask";
    pillStop(); P.on = true; P.flow = true; P.held = !!S.hold; P.from = S.hold && SEEN.get(v) ? SEEN.get(v).t : v.paused ? null : v.currentTime; P.small = false; P.open = false; P.nag = ""; P.nagged = false; P.quiet = false; P.bye = ""; P.flash = ""; P.wantSplice = false; P.moved = Date.now();
    if (!v.paused) later(function () { if (S.phase === "ask") { P.small = true; paintPill(); } }, 2000);
    S.leftWait = true; var wk = S.key; setTimeout(function () { if (S.leftWait && wk === S.key) { S.leftWait = false; if (S.phase === "ask" || S.phase === "w") render(); } }, 700);
    render(); seenSay(); leftSay();
    bg("film", S.ask).then(function (f) {
      // only the site's name so far: nothing to look up yet, so the film's own clock carries the Watch until the name shows
      if (f && f.status === "waiting_for_name" && !S.film) { S.film = { key: "", status: "ready", title: "", questions: f.questions || [], trivia: [], steps: [] }; if (S.phase !== "idle") render(); }
      if (f && f.key) { S.film = f; if (S.phase !== "idle") render(); leftSay(); }
      // the page shows only the site's name, but the server knows this id's name from an earlier Watch
      if (f && f.title && f.named_from === "service_id") realName(f.title);
    });
    devices();
    // Yes was already said on the page around this frame (the pill there asked, then Chrome did): carry on
    if (PRE_YES && Date.now() - PRE_YES < 120000) { PRE_YES = 0; bg("yesTaken"); arm(); }
  }
  // One route for WIRE up (APP-29). The viewer pressed WIRE up on a cassette, on the website or the phone, and chose
  // Just me or Splice there. Say which film is open here; when it is that film, start with those choices and ask
  // nothing twice: no "WIRE up?" question and no Just me or Splice switch.
  function seenSay() {
    if (!S.ask || (S.phase !== "ask" && S.phase !== "w")) return;
    bg("filmSeen", { title: generic(S.ask.title) ? "" : S.ask.title, service: S.ask.service || "" }).then(function (r) { if (r && r.start) preset(r.start); });
  }
  // A film left unfinished (EXT-22). Ask the server whether this viewer has a Watch of this film that stopped before
  // the film did. If so the card asks "Continue WIREing?" with where they left and a Recap line, and yes opens that
  // same Watch again. Asked when the card opens and again once the film is known by its entry or its real name.
  function leftSay() {
    if (!S.ask || S.left || S.fresh || (S.phase !== "ask" && S.phase !== "w")) { S.leftWait = false; return; }
    var k = S.key, t = generic(S.ask.title) ? ((S.film && S.film.title) || "") : S.ask.title, ref = (S.film && S.film.ref) || null;
    if (!t && !ref) { if (S.leftWait) { S.leftWait = false; render(); } return; }
    S.leftBusy = (S.leftBusy || 0) + 1;
    bg("left", { title: t, film_ref: ref, duration_s: S.ask.duration_s }).then(function (r) {
      S.leftBusy = Math.max(0, (S.leftBusy || 0) - 1);
      if (k === S.key && !S.fresh && !S.left && r && r.left && r.left.id && (S.phase === "ask" || S.phase === "w")) { S.left = r.left; P.on = false; P.flow = false; pillStop(); if (S.v) hold(S.v); }
      if (k === S.key && (S.phase === "ask" || S.phase === "w")) { S.leftWait = false; render(); }
      if (!S.leftBusy && S.presetWait) { var st = S.presetWait; S.presetWait = null; if (k === S.key) preset(st); }
    });
  }
  function ago(ms) {
    var d = new Date(ms), n = new Date(), days = Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
    if (days <= 0) return "today"; if (days === 1) return "yesterday";
    if (days < 7) return ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][d.getDay()];
    return ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getMonth()] + " " + d.getDate();
  }
  function preset(st) {
    if (!st || S.preset || (S.phase !== "ask" && S.phase !== "w") || S.consent) return;
    if (S.leftBusy) { S.presetWait = st; return; }     // first hear whether this film was left unfinished: then its Watch carries on
    S.preset = { how: st.how === "splice" ? "splice" : "single" };
    if (S.preset.how === "splice") P.on = false;       // the code is on the card
    arm();
  }
  setInterval(seenSay, 20000);
  function decline() { pillStop(); S.declined[S.key] = 1; if (S.poster) { noTitle = title(); S.poster = false; } S.phase = "idle"; release(true); close(); }
  // "It should just resume" (EXT-22). Sites put a film back where it was left by themselves; when one starts it from the
  // top instead, Continue moves it to the minute the Watch stopped at. Only that case: a film already past its first two
  // minutes was put there by the site or by the viewer and is left alone. Netflix is never moved: its player breaks when
  // a page sets the film's position. A film that cannot be moved there (not loaded that far, a live stream) is left alone.
  function backTo(v, at) {
    try {
      if (!v || !(at > 0) || noRew()) return false;
      if (v.currentTime > 120 || at - v.currentTime < 90 || !(v.duration > at + 5)) return false;
      var sk = v.seekable, can = false;
      for (var i = 0; sk && i < sk.length; i++) if (sk.start(i) <= at && at <= sk.end(i)) can = true;
      if (!can) return false;
      v.currentTime = at; return true;
    } catch (e) { return false; }
  }
  function arm() {
    S.phase = "setup"; S.go = null; S.goAt = 0; P.nag = ""; P.nagged = false; P.quiet = false; P.open = false; render(); preloadLeader();
    if (P.flow) later(unwired, 900);
    var m = info(S.v); if (generic(m.title) && S.ask && !generic(S.ask.title)) m.title = S.ask.title;   // controls hid again: keep the name we saw
    m.film_ref = S.film && S.film.ref; m.key = S.film && S.film.key;
    if (S.left) m.continue_id = S.left.id;
    bg("arm", m).then(function (r) {
      if (r.error && m.continue_id && r.status === 409 && r.code !== "busy_elsewhere") {
        // it can no longer be carried on (its Introspect was begun on another screen): ask the usual question
        stopPolls(); S.left = null; S.fresh = true; S.phase = "ask"; P.on = true; P.flow = true; render(); return;
      }
      if (r.error) {
        stopPolls();
        // the needed consent is not in yet: say so on the card, start nothing
        S.consent = r.code === "consent_needed"; S.phase = "ask"; render(); return;
      }
      S.watchId = r.watch.id;
      if (m.continue_id && S.left) backTo(S.v, S.left.left_s);
      if ((S.preset && S.preset.how === "splice") || P.wantSplice) { P.wantSplice = false; S.splicing = false; setMode(true); }
      // the name showed up while the Watch was being opened
      if (S.ask && !generic(S.ask.title) && S.ask.title !== m.title) bg("retitle", { id: S.watchId, title: S.ask.title, film_ref: (S.film && S.film.ref) || null, service: S.ask.service, service_id: S.ask.service_id });
      goPoll(); pollGo = setInterval(goPoll, 1500);
    });
    pollFilm = setInterval(function () {
      if (!S.film || !S.film.key) return;
      if (S.film.status === "ready") { clearInterval(pollFilm); return; }
      bg("filmPoll", { key: S.film.key }).then(function (f) { if (f && f.key) { var was = S.film.status; S.film = f; if (S.phase === "setup") render(); if (was !== "ready" && f.status === "ready") clearInterval(pollFilm); } });
    }, 900);
    pollDev = setInterval(devices, 3000);
  }
  function devices() { bg("status", {}).then(function (s) { if (s && s.devices) { S.devices = s.devices; if (S.phase === "ask" || S.phase === "w" || S.phase === "setup") render(); } }); }
  function stopPolls() { clearInterval(pollFilm); clearInterval(pollDev); clearInterval(pollGo); }
  // The double tap: the phone in the pocket says "armed". In a Splice, the film waits for everyone.
  // When the server says go, the film starts by itself (as soon as the film info is ready, or 15 s after).
  // An older server without /go answers an error: then nothing changes and Start works as before.
  function goPoll() {
    if (S.phase !== "setup") return;
    bg("go", {}).then(function (g) {
      if (!g || g.error || S.phase !== "setup") return;
      var was = S.go && S.go.release; flashes(S.go, g); S.go = g;
      if (g.release && !was) S.goAt = Date.now();
      render(); autoStart();
    });
  }
  function autoStart() {
    if (S.phase !== "setup" || !S.go || !S.go.release) return;
    if ((S.film && S.film.status === "ready") || Date.now() - S.goAt > 15000) start(true);
  }
  function who(list) { var n = list.map(function (p) { return p.you ? "you" : p.name; }); return n.length < 2 ? n.join("") : n.slice(0, -1).join(", ") + " and " + n[n.length - 1]; }
  // The film was never stopped for the question, so it may have run on: it goes back to where play was pressed and
  // waits for the leader. Netflix's player breaks when its clock is set from outside, so there it carries on from here.
  function rewind() {
    var v = S.v; if (!v || !P.flow) return;
    var ran = P.from === null ? 0 : v.currentTime - P.from;
    hold(v);
    if (ran > 1 && ran < 1800 && !noRew()) { try { v.currentTime = P.from; } catch (e) {} }
  }
  // A player that cannot be wound back from outside (Netflix, `norewind` in sites.js): the Watch takes the film from
  // its beginning all the same (EXT-28). A film that already ran is asked back by the viewer's own hand: the pill
  // says so from Yes on, and a double tap that comes while the film is past its start stops the film and waits. The
  // Watch starts when the film is back where it began; nothing that played before is part of it.
  function noRew() { return !!(SITE && SITE.norewind); }
  function ranOn() { var v = S.v; return v && P.flow && P.from !== null ? v.currentTime - P.from : 0; }
  function needBack() { return noRew() && S.phase === "setup" && (P.back || ranOn() > 3); }
  var backT = null;
  function backWait(tapped) {
    P.back = true; P.why = false; P.quiet = false; P.open = false; render();
    clearInterval(backT);
    backT = setInterval(function () {
      if (S.phase !== "setup" || !P.back) { clearInterval(backT); P.back = false; return; }
      if (ranOn() <= 3) { clearInterval(backT); P.back = false; P.why = false; start(tapped); }
    }, 300);
  }
  // Full screen on the phone's double tap (EXT-23). A page may only ask for full screen from a click in it, and the
  // tap is on the phone: so the background puts the browser window in full screen, and the player is made to fill it.
  function fill() {
    var v = S.v; if (!v || P.filled || document.fullscreenElement || window.top !== window) return;
    bg("fullscreen", { on: true }).then(function (r) {
      if (!r || !r.ok || S.phase === "idle") return;
      P.filled = { els: [] };
      setTimeout(function () {
        var q = v.getBoundingClientRect();
        if (q.width >= innerWidth - 2 && q.height >= innerHeight * 0.8) return;          // the player already fills the window (Netflix, Prime Video, Disney+)
        // the player's own box: the highest element around the film that is still about the film's size
        var el = v, p = v.parentElement, area = q.width * q.height, chain = [v];
        while (p && p !== document.body && p !== document.documentElement) {
          var b = p.getBoundingClientRect(); if (b.width * b.height > area * 1.4) break;
          el = p; chain.push(p); p = p.parentElement;
        }
        chain.forEach(function (n) {
          P.filled.els.push([n, n.getAttribute("style")]);
          var st = n === el ? { position: "fixed", inset: "0", width: "100vw", height: "100vh", "max-width": "none", "max-height": "none", margin: "0", "z-index": "2147483000", background: "#000" }
                            : { width: "100%", height: "100%", "max-width": "none", "max-height": "none", left: "0", top: "0" };
          if (n === v) st["object-fit"] = "contain";
          for (var k in st) n.style.setProperty(k, st[k], "important");
        });
        try { window.dispatchEvent(new Event("resize")); } catch (e) {}
      }, 350);
    });
  }
  function unfill(keepWindow) {
    var f = P.filled; if (!f) return; P.filled = null;
    f.els.forEach(function (x) { if (x[1] === null) x[0].removeAttribute("style"); else x[0].setAttribute("style", x[1]); });
    if (!keepWindow) bg("fullscreen", { on: false });
    try { window.dispatchEvent(new Event("resize")); } catch (e) {}
  }
  document.addEventListener("keydown", function (e) { if (P.filled && e.key === "Escape") unfill(); }, true);
  // the viewer left full screen with the browser's own key: the player goes back to its place
  window.addEventListener("resize", function () { if (P.filled) bg("fullscreen", { ask: true }).then(function (r) { if (r && r.ok && r.state !== "fullscreen") unfill(true); }); });
  function start(tapped) {
    stopPolls(); pillStop(); rewind();
    if (noRew() && P.flow && ranOn() > 3) { backWait(tapped); return; }     // held; it starts once the film is back at its beginning
    if (tapped === true && P.flow) fill();
    var now = Date.now(), pre = [];
    S.shown.forEach(function (f) { pre.push({ kind: "trivia", prompt: f, wall_ms: now }); });
    var many = S.go && S.go.total > 2;
    ((S.film && S.film.questions) || []).forEach(function (q) {
      var a = q.id === "who" ? (S.splice ? (many ? "A group" : "With someone") : "Just me") : S.answers[q.id];
      if (a) pre.push({ kind: "question", prompt: q.prompt, answer: a, wall_ms: now });
    });
    if (pre.length) bg("pre", { items: pre });
    // the sheet steps aside, the leader counts in over the player, and the film rolls on its last frame
    S.phase = "leader"; render();
    leader(function (played) {
      if (S.phase !== "leader") return;
      S.phase = "live"; lastT = S.v.currentTime; lastSync = Date.now(); lastVol = S.v.muted ? 0 : S.v.volume;
      render(); release(true);                     // the "playing" event sends the film clock's play
      bg("pre", { items: [{ kind: "leader", prompt: "Countdown 3, 2, 1", answer: played ? "played" : "skipped", wall_ms: Date.now() }] });
    });
  }
  // Pause WIREing: the film plays on, but nothing the body does counts until Resume (someone at the door,
  // a phone call). The film clock keeps running so the Watch stays in step.
  function wire(off) {
    if (S.phase !== "live") return;
    S.wireOff = off; render(); clearTimeout(hideT);
    bg("wire", { off: off, media_s: S.v ? r1(S.v.currentTime) : null, wall_ms: Date.now() });
  }
  function finish(quiet) {
    if (S.phase !== "live") return;
    ccFlush(); ev("end"); S.phase = quiet ? "idle" : "ended"; S.wireOff = false; unfill();
    if (S.key) S.declined[S.key] = 1;        // the end stands: the same film is never offered again in this tab
    if (!quiet) render(); else close();
  }

  // A new film in the same tab (autoplay next, a click in the site's own menu) ends this Watch.
  // The page title or the film length must differ on two checks in a row, so a passing overlay
  // or a title the site rewrites for a moment never cuts a Watch short.
  // Netflix shows the film's name only while its controls are up. A card or Watch opened under the site's
  // name takes the real one as soon as it shows: the card repaints, the film is looked up again, and the
  // server's Watch is renamed (with the film it now matches), so the Rack and the REelVIEW name the right film.
  function realName(t) {
    if (!S.ask || !generic(S.ask.title) || generic(t)) return;
    S.ask.title = t; seenSay();
    bg("film", S.ask).then(function (f) {
      if (f && f.key) { S.film = f; if (S.phase !== "idle" && S.phase !== "live") render(); }
      if (S.watchId) bg("retitle", { id: S.watchId, title: t, film_ref: (f && f.ref) || null, service: S.ask.service, service_id: S.ask.service_id });
    });
    if (S.phase !== "idle" && S.phase !== "live") render();
  }
  setInterval(function () { if (S.ask && (S.phase === "ask" || S.phase === "w" || S.phase === "setup")) realName(title()); }, 2000);
  var drift = 0;
  setInterval(function () {
    if (S.phase !== "live" || !S.v || !S.ask || adCheck()) { drift = 0; return; }   // an ad plays in the film's own element: not a new film
    if (!S.v.isConnected) rebind();                                      // the player swapped its video element
    var gone = !S.v.isConnected, t = title(), d = S.v.duration, id = serviceId();
    if (generic(S.ask.title) && !generic(t)) realName(t);              // the real name showed up: keep it, it is not a new film
    var sameId = !!(id && S.ask.service_id && id === S.ask.service_id);
    var other = gone || (id && S.ask.service_id ? !sameId
                                                : (t && !generic(t) && !generic(S.ask.title) && t !== S.ask.title))
              || (!sameId && isFinite(d) && S.ask.duration_s && Math.abs(d - S.ask.duration_s) > 60);
    drift = other ? drift + 1 : 0;
    if (drift >= 2) { drift = 0; finish(); }
  }, 5000);

  function rebind() {
    var want = S.ask.duration_s || S.v.duration;
    var v = [].slice.call(document.querySelectorAll("video")).filter(function (x) { return x !== S.v && isFilm(x) && (!want || Math.abs(x.duration - want) <= 60); })[0];
    if (!v) return;
    S.v = v; lastT = v.currentTime; lastSync = Date.now(); ev(v.paused ? "pause" : "play"); render();
  }
  // the live chip: one quiet pill with the film clock, faded until the pointer comes near
  function paintChip() { var tc = root && root.querySelector(".tc"); if (tc && S.v) tc.textContent = clock(S.v.currentTime); }
  function fadeChip() {
    var c = root && root.querySelector(".chip"); if (!c) return;
    clearTimeout(hideT); hideT = setTimeout(function () { c.classList.add("quiet"); }, 4000);
    c.onmouseenter = function () { clearTimeout(hideT); c.classList.remove("quiet"); };
    c.onmouseleave = function () { hideT = setTimeout(function () { c.classList.add("quiet"); }, 1500); };
  }

  // ---------- start ----------
  bg("siteFor", { url: location.href }).then(function (r) {
    if (!r || !r.site) return;
    if (r.yes) PRE_YES = Date.now();
    SITE = r.site; PAGED = !!SITE.page; MIN_S = (r.minMinutes || 10) * 60; SIGNED = r.signedIn; if (r.top && r.top.url) TOP = r.top;
    // Came back to a film whose Watch is still open: carry on, no question asked.
    returning = true;
    hookShadows();
    // walking the whole page for shadow roots is done when the browser is idle, never inside an animation frame
    var idle = window.requestIdleCallback ? function (f) { requestIdleCallback(f, { timeout: 2000 }); } : function (f) { setTimeout(f, 0); };
    setInterval(function () { if (S.phase !== "live" && !document.hidden) idle(function () { hookShadows(); }); }, 3000);
    if (window.top !== window) { bg("top").then(function (x) { TOP = x && x.url ? x : null; }); setInterval(function () { bg("top").then(function (x) { if (x && x.url) TOP = x; }); }, 4000); }
    bg("live").then(function (x) {
      // only the tab that holds the Watch (reloaded) picks it up, or any tab once that tab is closed
      var l = x && x.live; if (!l || x.here === false) { returning = false; firstLook(); return; }
      var t = setInterval(function () {
        var v = allVideos().filter(isFilm).sort(function (a, b) { return b.duration - a.duration; })[0];
        if (!v) return;
        var tt = title(); if (tt !== l.title && !generic(tt) && !generic(l.title)) { returning = false; return; }
        clearInterval(t); returning = false;
        if (S.hold) { S.hold = false; clearInterval(holdT); }
        if (S.phase !== "idle" && S.phase !== "live") stopPolls();
        S.v = v; S.key = keyOf(v); S.ask = info(v); S.watchId = l.id; S.phase = "live"; S.wireOff = !!l.wireOff; lastT = v.currentTime; lastSync = Date.now();
        sig("return"); if (!v.paused) ev("play");
        render();
      }, 1000);
      setTimeout(function () { clearInterval(t); returning = false; }, 60000);
    });
    // a film already playing when the script arrived (the site was just switched on)
    // a film that is on the page and not playing yet: the pill is there before play (looked for when the browser is idle)
    setInterval(function () {
      if (S.phase !== "idle" || !SIGNED || returning || document.hidden) return;
      idle(function () {
        var v = allVideos().find(function (x) { return isFilm(x) && !preview(x) && canOffer(x); }); if (v && S.phase === "idle" && !returning) { offer(v); return; }
        var p = posterOf(); if (p) { offerPoster(p); return; }
        frameSay();
      });
    }, 2000);
    // a film already on the page when the script learns its site: looked at straight away, not at the next round
    function firstLook() {
      if (S.phase !== "idle" || !SIGNED || returning || document.hidden) return;
      var v = allVideos().find(function (x) { return isFilm(x) && !preview(x) && canOffer(x); }); if (v) offer(v);
    }
  });
  chrome.runtime.onMessage.addListener(function (m, sender, reply) {
    if (m && m.scenapseTouch && window.top !== window) lastTouch = Date.now();
    if (m && m.scenapseSignedIn) bg("siteFor", { url: location.href }).then(function (r) { SIGNED = !!(r && r.signedIn); });
    if (m && m.scenapseStart) preset(m.scenapseStart);
    if (m && m.scenapseWire !== undefined && S.phase === "live") { S.wireOff = !!m.scenapseWire; render(); }
    if (m && m.scenapseOver) over(m.scenapseOver, !!m.stands);
    if (m && m.scenapseFrame && window.top === window) allowAsk(String(m.scenapseFrame));
    if (m && m.scenapseFrameOk && window.top === window) allowEnd();
    if (m && m.scenapseStop && S.phase === "live") { finish(); reply({ ended: true }); }   // only the frame that ended it answers
  });

  var CSS = [
    ":host{all:initial}",
    ".scn{--fg:#F7EAE6;--mut:rgba(243,227,224,.68);--sheet:#260B0C;--card:#321112;--velvet:#7A1422;--link:#FFB08E;--ok:#7BD88F;--live:#FF5A6E;--wait:#F2C46D;--hair2:rgba(243,227,224,.28);",
    "  --d:'Scn Display','Bricolage Grotesque',system-ui,sans-serif;--s:'Scn Sans','Instrument Sans',system-ui,sans-serif;--e:cubic-bezier(.2,.8,.2,1);",
    "  position:fixed;inset:0 0 auto 0;z-index:2147483647;pointer-events:none;font:500 15px/1.3 var(--s);color:var(--fg);-webkit-font-smoothing:antialiased}",
    ".scn *{box-sizing:border-box;margin:0}",
    "button{font:inherit;color:inherit;border:0;background:none;cursor:pointer;padding:0;text-align:left;-webkit-tap-highlight-color:transparent}",
    "button:focus-visible{outline:2px solid var(--link);outline-offset:2px}",
    "svg{fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;display:block}",
    /* the sheet: V3 Ready to WIRE, opened */
    ".sheet{pointer-events:auto;position:absolute;top:12px;left:50%;width:400px;max-width:calc(100vw - 32px);transform:translateX(-50%);border-radius:22px;background:var(--sheet);",
    "  box-shadow:0 24px 48px -16px rgba(0,0,0,.8);max-height:calc(100vh - 24px);overflow:auto;scrollbar-width:none}",
    ".fresh .sheet{animation:in .36s var(--e) both}.fresh .chip{animation:fadein .3s both}",
    "@keyframes in{from{opacity:0;transform:translate(-50%,-8px)}}",
    ".bar{display:flex;align-items:center;gap:10px;height:48px;padding:0 14px 0 16px}",
    ".lt{position:relative;width:8px;height:8px;border-radius:50%;background:rgba(243,227,224,.4);flex:none}",
    ".lt::after{content:'';position:absolute;inset:-5px;border-radius:50%;background:inherit;opacity:.25;animation:br 2.4s ease-in-out infinite}",
    ".lt.ok{background:var(--ok)}.lt.live{background:var(--live)}.lt.wait{background:var(--wait)}.lt.off::after{display:none}",
    "@keyframes br{0%,100%{transform:scale(.6);opacity:.35}50%{transform:scale(1);opacity:0}}",
    ".wt{flex:1;min-width:0;font:700 15px/1 var(--d);letter-spacing:-.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    ".devs{display:flex;gap:6px}",
    ".dev{display:grid;place-items:center;width:26px;height:26px;border-radius:50%;background:rgba(255,236,230,.1)}.dev svg{width:14px;height:14px}.dev.no{opacity:.35}",
    ".xb{display:grid;place-items:center;width:32px;height:32px;margin-right:-6px;border-radius:50%;color:var(--mut)}.xb svg{width:16px;height:16px}.xb:hover{color:var(--fg);background:rgba(255,236,230,.1)}",
    ".bd{padding:8px 16px 16px}",
    /* hero: poster beside question and film, one block that fills the width */
    ".hero{display:grid;grid-template-columns:64px minmax(0,1fr);gap:16px;align-items:center}",
    ".po{width:64px;height:96px;border-radius:8px;object-fit:cover;display:grid;place-items:center;background:linear-gradient(160deg,#7A1422,#3A0B14);color:#FFB08E;font:700 28px/1 var(--d)}",
    ".ht{min-width:0}",
    ".h{font:700 22px/1.15 var(--d);letter-spacing:-.01em;text-wrap:balance}",
    ".fn{font:700 20px/1.2 'Scn Film','Big Shoulders Display',var(--s);color:var(--fg);padding-block:.1em}",
    ".l1{margin-top:8px;font:600 15px/1.25 var(--s);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    ".l2{margin-top:4px;font:500 13px/1.3 var(--s);color:var(--mut);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    ".h2{font:600 13px/1.3 var(--s);color:var(--mut);margin:24px 0 8px}",
    /* rows: V3 .ap-wl */
    ".list{list-style:none;padding:0;margin:0 -8px;display:grid;gap:2px}",
    ".row{display:grid;grid-template-columns:40px minmax(0,1fr) auto;align-items:center;gap:12px;padding:8px;border-radius:14px;width:100%}",
    ".ic{display:grid;place-items:center;width:40px;height:40px;border-radius:12px;background:var(--velvet);color:#F3E3E0}.ic svg{width:22px;height:22px}",
    ".nm{display:grid;gap:4px;min-width:0;text-wrap:pretty}.nm b{font:600 15px/1.25 var(--s)}.nm small{font:500 13px/1.3 var(--s);color:var(--mut)}",
    ".row em{font:600 13px/1 var(--s);font-style:normal;color:var(--ok);display:inline-flex;align-items:center;gap:6px;white-space:nowrap}",
    ".row em::before{content:'';width:6px;height:6px;border-radius:50%;background:currentColor}",
    "button.row{transition:background .18s}button.row:hover{background:rgba(255,236,230,.06)}",

    /* CTAs: V3 WIRE up key, ghost secondary, link */
    ".acts{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,.6fr);gap:8px;margin-top:16px}",
    ".cta{display:inline-flex;align-items:center;justify-content:center;gap:10px;height:48px;padding:0 22px 0 10px;border-radius:999px;background:linear-gradient(#DA3550,#C8283E);color:#FFF4F1;",
    "  font:800 15px/1 var(--d);letter-spacing:-.005em;white-space:nowrap;box-shadow:inset 0 1px 0 rgba(255,255,255,.3);transition:transform .18s var(--e),filter .18s}",
    ".cta i{display:grid;place-items:center;width:28px;height:28px;border-radius:50%;background:#FFF4F1;color:#C8283E}.cta i svg{width:11px;height:11px;fill:currentColor;stroke:none;margin-left:1px}",
    ".cta:hover{filter:brightness(1.08)}.cta:active,.ghost:active{transform:scale(.97)}",
    ".cta.dim{background:#3F1317;color:var(--mut);box-shadow:none}.cta.dim i{background:rgba(243,227,224,.18);color:var(--mut)}",
    ".go .cta{width:100%;margin-top:16px}",
    ".ghost{display:inline-flex;align-items:center;justify-content:center;height:48px;padding:0 16px;border-radius:999px;background:var(--card);font:700 14px/1 var(--d);transition:background .18s}",
    ".ghost:hover{background:#3F1317}",
    /* Continue WIREing? (EXT-22): asked small in the film's top right corner, where the WIREd chip will sit */
    ".sheet.cn,.sheet.cnx,.sheet.pr{left:auto;right:16px;transform:none;transform-origin:100% 0}",
    ".fresh .sheet.cn,.fresh .sheet.cnx,.fresh .sheet.pr{animation:incn .36s var(--e) both}@keyframes incn{from{opacity:0;transform:translateY(-8px)}}",
    ".sheet.cn{width:344px;padding:12px;border-radius:20px}",
    ".cnr{display:grid;grid-template-columns:48px minmax(0,1fr) 32px;gap:12px;align-items:start}",
    ".cn .po{width:48px;height:72px;border-radius:6px;font-size:22px}",
    ".cn .xb{margin:-4px -4px 0 0}",
    ".cnh{font:700 18px/1.2 var(--d);letter-spacing:-.01em;padding-top:2px}",
    ".cnl{margin-top:6px;font:500 13px/1.3 var(--s);color:var(--mut);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    ".rc{flex:none;display:inline-flex;align-items:center;gap:4px;height:40px;padding:0 10px 0 14px;border-radius:999px;background:var(--card);font:700 14px/1 var(--d);color:var(--fg);transition:background .18s}",
    ".rc svg{width:14px;height:14px;color:var(--mut);transition:transform .25s var(--e)}",
    ".rc:hover,.rc[aria-expanded=true]{background:#3F1317}",
    ".cna:has(.rc:hover) .rc svg,.cn:has(.cnp:hover) .rc svg,.rc[aria-expanded=true] svg{transform:rotate(180deg)}",
    ".cnp{max-height:0;margin-top:0;padding:0 4px;opacity:0;overflow:hidden;font:500 14px/1.4 var(--s);text-wrap:pretty;transition:max-height .3s var(--e),opacity .25s,margin-top .3s var(--e)}",
    ".cna:has(.rc:hover)+.cnp,.cna:has(.rc:focus-visible)+.cnp,.cnp:hover,.cnp.on{max-height:120px;margin-top:10px;opacity:1}",
    ".cng{flex:1}",
    ".cna{display:flex;align-items:center;gap:12px;margin-top:12px}",
    ".cny{flex:none;height:40px;padding:0 24px;border-radius:999px;background:linear-gradient(#DA3550,#C8283E);color:#FFF4F1;font:800 15px/1 var(--d);box-shadow:inset 0 1px 0 rgba(255,255,255,.3);transition:transform .18s var(--e),filter .18s}",
    ".cny:hover{filter:brightness(1.08)}.cny:active{transform:scale(.97)}",
    ".ex{flex:none;display:grid;place-items:center;width:32px;height:32px;margin-right:-4px;border-radius:50%;color:var(--mut)}.ex svg{width:16px;height:16px}.ex:hover{color:var(--fg);background:rgba(255,236,230,.1)}",
    ".recap{margin-top:16px;padding:12px 16px;border-radius:16px;background:var(--card);font:500 14px/1.4 var(--s);text-wrap:pretty}",
    ".recap b{display:block;margin-bottom:4px;font:600 13px/1.3 var(--s);color:var(--mut)}",
    ".see{display:flex;align-items:center;justify-content:center;width:100%;height:40px;margin-top:8px;font:600 14px/1 var(--s);color:var(--link);text-align:center}",
    /* the Watch explainer: a full-width tonal disclosure, its list opens inside it */
    ".more{margin-top:16px;border-radius:16px;background:var(--card)}",
    ".mh{display:flex;align-items:center;justify-content:space-between;width:100%;height:48px;padding:0 16px;font:600 14px/1 var(--s);color:var(--fg)}",
    ".mh .cv{width:16px;height:16px;color:var(--mut);transition:transform .3s var(--e)}.mh[aria-expanded=true] .cv{transform:rotate(180deg)}",
    ".more .list{margin:0;padding:0 8px 8px}",
    /* finder status card */
    ".st .sh{display:grid;grid-template-columns:16px minmax(0,1fr);gap:8px;align-items:start}",
    ".st .sh b{font:600 15px/1.3 var(--s)}.st .sh .spin,.st .sh .okc{margin-top:2px}",
    ".okc{display:grid;place-items:center;width:16px;height:16px;border-radius:50%;background:var(--ok);color:#260B0C}.okc svg{width:12px;height:12px;stroke-width:2.4}",
    ".shake{animation:shake .38s}@keyframes shake{20%,60%{transform:translateX(-4px)}40%,80%{transform:translateX(4px)}}",
    /* the way in: three steps, the one to do now lit */
    ".path{list-style:none;padding:0;margin:16px 0 0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}",
    ".path li{display:grid;justify-items:center;gap:8px;padding:12px 6px;border-radius:14px;background:var(--card);font:600 13px/1.2 var(--s);color:var(--mut);text-align:center}",
    ".path i{display:grid;place-items:center;width:26px;height:26px;border-radius:50%;background:rgba(255,236,230,.1);font:700 13px/1 var(--d);font-style:normal}.path i svg{width:14px;height:14px;stroke-width:2.4}",
    ".path .done i{background:var(--ok);color:#260B0C}",
    ".path .now{background:var(--fg);color:#2A0A10}.path .now i{background:var(--velvet);color:#F3E3E0;animation:beat 1.6s ease-in-out infinite}",
    "@keyframes beat{0%,100%{box-shadow:0 0 0 0 rgba(122,20,34,.45)}50%{box-shadow:0 0 0 7px rgba(122,20,34,0)}}",
    ".ww{font-weight:800;color:var(--link)}",
    ".pre{display:flex;align-items:center;gap:10px;margin:16px 0 0;padding:11px 16px;border-radius:999px;background:var(--card);font:500 13px/1 var(--s);color:var(--mut)}.pre b{font:650 14px/1 var(--s);color:var(--fg)}",
    ".seg{display:grid;grid-template-columns:1fr 1fr;gap:4px;margin-top:16px;padding:4px;border-radius:999px;background:var(--card)}",
    ".seg button{height:36px;border-radius:999px;font:700 14px/1 var(--d);text-align:center;color:var(--mut);transition:background .18s,color .18s}",
    ".seg button[aria-checked=true]{background:var(--fg);color:#2A0A10}",
    ".sp{display:grid;grid-template-columns:112px minmax(0,1fr);gap:16px;align-items:center;margin-top:8px;padding:12px}",
    ".qr{width:112px;height:112px;padding:8px;border-radius:12px;background:#F3E3E0}.qr svg{width:100%;height:100%;stroke:none;fill:#130102}",
    ".spt{display:grid;gap:6px}.spt small{font:500 13px/1.3 var(--s);color:var(--mut)}.code{font:800 30px/1 var(--d);letter-spacing:.16em;color:var(--link)}",
    ".hint{margin-top:12px;font:500 13px/1.35 var(--s);color:var(--mut);text-align:center;text-wrap:balance}",
    ".fl{display:flex;align-items:center;justify-content:center;gap:8px;margin-top:16px;font:500 13px/1.3 var(--s);color:var(--mut)}.fl .spin,.fl .okc{flex:none;margin:0}",
    ".spin{width:14px;height:14px;margin-left:1px;border-radius:50%;border:1.8px solid rgba(243,227,224,.2);border-top-color:var(--fg);animation:spin .8s linear infinite}",
    "@keyframes spin{to{transform:rotate(360deg)}}",
    /* the wait card: V3 card2 */
    ".card{margin-top:16px;padding:16px;border-radius:16px;background:var(--card)}",
    ".st{margin-top:16px}",
    ".st .cdot{width:8px;height:8px;margin:6px 0 0 4px;border-radius:50%;background:#FF9A6B}.st .cs{margin:8px 0 0 24px;font:400 13px/1.45 var(--s);color:var(--mut,rgba(243,227,224,.72))}",
    ".th{display:flex;align-items:center;justify-content:space-between;height:20px;font:600 13px/1 var(--s);color:var(--mut)}",
    ".nx{display:inline-flex;align-items:center;gap:2px;height:32px;margin-right:-8px;padding:0 4px 0 8px;border-radius:999px;color:var(--link)}.nx svg{width:16px;height:16px}",
    ".fact{margin-top:8px;font:600 17px/1.3 var(--d);letter-spacing:-.012em;text-wrap:pretty}",
    ".src{margin-top:8px;font-size:13px;color:var(--mut)}",
    ".chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}",
    ".chipb{height:36px;padding:0 14px;border-radius:999px;font:600 14px/1 var(--s);background:rgba(255,236,230,.09);transition:background .18s,color .18s}",
    ".chipb:hover{background:rgba(255,236,230,.14)}.chipb.sel{background:var(--fg);color:#120809;box-shadow:none}",
    /* the WIRE up pill (EXT-23): velvet, on the film's top right corner; Yes, No, Splice and the way to the card slide out on hover */
    ".sheet.pr{top:var(--ct,12px);right:var(--cr,16px);max-height:calc(100vh - var(--ct,12px) - 12px)}",
    ".ng{pointer-events:auto;position:absolute;top:var(--ct,12px);right:var(--cr,16px);display:flex;align-items:center;height:44px;padding:0 6px 0 10px;border-radius:999px;",
    "  background:var(--velvet);font:700 15px/1 var(--d);color:var(--fg);cursor:default;transition:opacity .5s}",
    ".fresh .ng{animation:incn .5s var(--e) both}",
    ".ng::before{content:'';position:absolute;inset:-14px}",
    ".ng .mk{position:relative;display:block;flex:none;width:36px;height:24px}.ng .mk svg{width:36px;height:24px;stroke-width:initial}",
    ".ng b{position:relative;white-space:nowrap;overflow:hidden;max-width:380px;line-height:1.6;padding:0 12px 0 10px;transition:max-width .7s var(--z),opacity .5s,padding .7s var(--z)}",
    ".ng b.sw{animation:fadein .35s both}",
    ".ng .wy{all:unset;flex:none;height:28px;padding:0 12px;margin-right:4px;border-radius:999px;background:rgba(255,236,230,.16);color:var(--fg);font:600 13px/28px var(--s);cursor:pointer}.ng .wy:hover,.ng .wy:focus-visible{background:rgba(255,236,230,.28)}",
    ".ng .ot{position:relative;display:flex;align-items:center;gap:6px;overflow:hidden;max-width:0;opacity:0;transition:max-width .45s var(--e),opacity .3s}",
    ".ng:hover .ot,.ng.open .ot,.ng:focus-within .ot{max-width:270px;opacity:1}",
    ".yn{display:flex;gap:2px;padding:3px;border-radius:999px;background:rgba(19,1,2,.35)}",
    ".yn button{height:28px;padding:0 14px;border-radius:999px;font:700 14px/1 var(--d);text-align:center;color:var(--fg);transition:background .18s,color .18s}",
    ".yn button:first-child,.yn button:hover{background:var(--fg);color:#2A0A10}.yn:hover button:first-child:not(:hover){background:none;color:var(--fg)}",
    ".ng .ex{position:relative;margin:0;color:var(--fg)}.ng .ex:hover{background:rgba(255,236,230,.14)}.ng .ex[data-a=psplice] svg{width:20px;height:20px}",
    ".ng .xb{position:relative;flex:none;margin:0;color:var(--fg);overflow:hidden;transition:width .45s var(--e),opacity .3s}.ng>.ex{overflow:hidden;transition:width .45s var(--e),opacity .3s}",
    ".ng.small:not(:hover):not(.open){height:24px;padding:0;margin-top:10px;border-radius:3px}.ng.small:not(:hover):not(.open) b{max-width:0!important;opacity:0;padding:0}",
    ".ng.small:not(:hover):not(.open) .xb,.ng.small:not(:hover):not(.open)>.ex{width:0;opacity:0}",
    ".ng.small.away:not(:hover):not(.open){opacity:.5}",
    ".ng.bye{opacity:0;pointer-events:none}",
    ".ng{transform-origin:top right;transition:opacity .8s,transform .35s var(--e),height .7s var(--z),padding .7s var(--z),margin .7s var(--z),border-radius .7s var(--z);--z:cubic-bezier(.4,0,.2,1)}",
    ".ng.held{transform:scale(1.25)}.ng.held::after{content:'';position:absolute;inset:0;border-radius:inherit;pointer-events:none;animation:held 1.8s ease-in-out infinite}@keyframes held{0%,100%{box-shadow:0 0 0 0 rgba(200,40,62,0)}50%{box-shadow:0 0 26px 8px rgba(200,40,62,.65)}}",
    "@media (prefers-reduced-motion:reduce){.ng.held::after{animation:none;box-shadow:0 0 18px 4px rgba(200,40,62,.5)}}",
    ".dm{position:fixed;pointer-events:none;background:#000;opacity:0;transition:opacity .35s}.dm.on{opacity:.45}",
    ".ng .al{position:absolute;top:-6px;right:-6px;display:grid;place-items:center;width:20px;height:20px;border-radius:50%;background:var(--fg);color:var(--velvet);font:800 14px/1 var(--d);font-style:normal;transform:scale(0);transition:transform .35s var(--e)}",
    ".ng.small:not(:hover):not(.open) .al{transform:scale(1)}",
    /* who is in the Splice: a row each, the letter, the name, tapped or not */
    ".trk{display:grid;grid-template-columns:minmax(0,1fr) 16px auto;gap:6px;align-items:stretch;margin-top:8px;text-align:center}",
    ".tb{display:grid;gap:10px;align-content:start;padding:10px 8px 12px;border-radius:16px;background:var(--card)}",
    ".tb small{font:600 13px/1.2 var(--s);color:var(--mut)}",
    ".tr{display:flex;flex-wrap:wrap;justify-content:center;gap:10px 2px}",
    ".tg{min-width:92px}",
    ".tp{display:grid;justify-items:center;gap:6px;width:64px}",
    ".tp i{position:relative;display:grid;place-items:center;width:40px;height:40px;border-radius:50%;background:rgba(255,236,230,.1);color:var(--mut);font:700 17px/1 var(--d);font-style:normal;transition:background .3s,color .3s}",
    ".tp b{max-width:64px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:600 13px/1.5 var(--s);color:var(--mut)}",
    ".tp.on i{background:var(--ok);color:#10210F}.tp.on b{color:var(--fg)}",
    ".tp u{position:absolute;right:-4px;bottom:-4px;display:grid;place-items:center;width:18px;height:18px;border-radius:50%;background:#10210F;color:var(--ok);text-decoration:none}.tp u svg{width:12px;height:12px}",
    ".tp.no b{max-width:none}",
    ".tg .tp:not(.on) i{background:#7A1422;color:#F3E3E0}",
    ".rdy .tg .tp:not(.on) i{animation:tkbeat 1.6s ease-in-out infinite}.rdy .tg .tp b{color:var(--fg)}",
    "@keyframes tkbeat{0%,100%{box-shadow:0 0 0 0 rgba(218,53,80,.55)}50%{box-shadow:0 0 0 9px rgba(218,53,80,0)}}",
    ".ta{display:grid;place-items:center;color:var(--mut);opacity:.5;transition:opacity .3s,color .3s}.ta svg{width:16px;height:16px}.rdy .ta{opacity:1;color:var(--fg)}",
    "@media (prefers-reduced-motion:reduce){.rdy .tg .tp:not(.on) i{animation:none}}",
    ".dt{position:relative;display:flex;align-items:center;gap:4px;padding-left:10px}.dt i{width:8px;height:8px;border-radius:50%;background:rgba(19,1,2,.45);transition:background .3s}.dt i.on{background:var(--ok)}",
    ".dt i.h{margin-left:4px;width:10px;height:10px;background:rgba(243,227,224,.45)}.dt.rdy i.h{background:var(--fg)}.dt i.h.on{background:var(--ok)}.dt+b{padding-left:8px}",
    ".ng.small:not(:hover):not(.open) .dt{display:none}",
    /* live: V3 .ap-rdy pill with the film clock */
    ".chip{pointer-events:auto;position:absolute;top:var(--ct,12px);right:var(--cr,16px);display:flex;align-items:center;gap:8px;height:32px;padding:0 6px 0 12px;border-radius:999px;",
    "  background:rgba(38,11,12,.88);-webkit-backdrop-filter:blur(18px) saturate(1.3);backdrop-filter:blur(18px) saturate(1.3);font:600 13px/1 var(--s);transition:opacity .6s}",
    ".chip .lt{width:7px;height:7px}.chip .lt::after{inset:-4px}",
    "@keyframes fadein{from{opacity:0}}",
    ".chip.quiet{opacity:.32}",
    ".chip .tc{font-variant-numeric:tabular-nums;color:var(--mut);min-width:40px;padding-right:6px}",
    ".chip .menu{display:none;gap:4px}.chip:hover .menu,.chip:focus-within .menu{display:flex}",
    ".chip .menu button{height:24px;padding:0 10px;border-radius:999px;background:rgba(255,236,230,.1);font-size:13px;font-weight:600}",
    ".chip .menu button:hover{background:rgba(255,236,230,.18)}",
    ".chip.off{opacity:1!important}.chip.off b{color:var(--wait)}",
    /* the leader: fixed over the player, never in the page's flow */
    ".ldr{position:fixed;left:0;top:0;z-index:2147483646;pointer-events:auto;cursor:pointer;background:#14040A;overflow:hidden;animation:ldin .2s ease-out both;contain:strict;will-change:transform,opacity}",
    ".ldr video{display:block;width:100%;height:100%;object-fit:cover;pointer-events:none}",
    ".ldr.out{opacity:0;transition:opacity .28s ease-out;pointer-events:none}",
    ".lh{position:absolute;left:50%;bottom:16px;transform:translateX(-50%);padding:4px 8px;border-radius:999px;background:rgba(20,4,10,.5);font:500 13px/16px 'Scn Sans','Instrument Sans',system-ui,sans-serif;color:rgba(255,226,214,.8);white-space:nowrap}",
    "@keyframes ldin{from{opacity:0}to{opacity:1}}",
    "@media (prefers-reduced-motion:reduce){.fresh .sheet,.fresh .chip,.fresh .ng,.ng b.sw{animation:none}.lt::after,.path .now i{animation:none}}"
  ].join("\n");
})();
