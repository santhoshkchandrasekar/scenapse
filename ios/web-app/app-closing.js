/* The landing page's closing films, inside the phone apps (LND-17).
   The films are 19 MB of pictures and sound, more than the rest of the app together, so the apps do not carry them:
   tools/copy-web.js leaves img/closing out, lists its files in closing-films.js and puts this file in the place
   of shared/closing.js on the landing page. Here the films come from the site when the page is opened, and every
   file that arrives is kept on the phone (IndexedDB), so a film seen once plays again with no internet.
   With no internet and nothing kept, the section is left off and the page ends on its credits; it joins the page
   when the connection is back. shared/closing.js itself is not changed: it asks for "img/closing/..." as on the
   website, and this file answers those requests. The same file serves Android and iPhone. */
(function () {
  if (window.__scFilms) return; window.__scFilms = 1;
  var PRE = "img/closing/", DBN = "scenapse-films", BLANK = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";
  var netFetch = window.CapacitorWebFetch || window.fetch;   // Android routes fetch through the phone; these files need the page's own
  var list = null, base = "", db = null, have = {}, urls = {}, busy = {}, online = false, ran = false, tries = 0, timer = 0;

  function read(store, key) { try { var v = store.getItem(key); return v || ""; } catch (e) { return ""; } }
  function server() {
    var s = "";
    try { s = (JSON.parse(read(localStorage, "scenapse-app") || "{}").server) || ""; } catch (e) {}
    s = s || read(sessionStorage, "scenapse-web-server") || window.SCENAPSE_SERVER || "";
    return /^https?:\/\//.test(s) ? s.replace(/\/+$/, "") + "/" : "";
  }
  function rel(u) { return typeof u === "string" && u.indexOf(PRE) === 0 && list && list.files[u] ? u : ""; }

  /* the copy kept on the phone: one record per file, {buf, type, tag}; tags sit apart so a look costs nothing */
  function open() {
    return new Promise(function (done) {
      var q; try { q = indexedDB.open(DBN, 1); } catch (e) { return done(); }
      q.onupgradeneeded = function () { q.result.createObjectStore("files"); q.result.createObjectStore("tags"); };
      q.onerror = q.onblocked = function () { done(); };
      q.onsuccess = function () {
        db = q.result;
        try {
          var t = db.transaction(["files", "tags"], "readwrite"), tags = t.objectStore("tags"), c = tags.openCursor();
          c.onsuccess = function () {
            var k = c.result; if (!k) return;
            // a film that was rebuilt, or is gone from the page, gives its room back
            if (list.files[k.key] && list.files[k.key][0] === k.value) have[k.key] = 1;
            else { t.objectStore("files").delete(k.key); k.delete(); }
            k.continue();
          };
          t.oncomplete = function () { done(); };
          t.onerror = t.onabort = function () { have = {}; done(); };
        } catch (e) { done(); }
      };
    });
  }
  function kept(p) {
    return new Promise(function (done) {
      if (!db || !have[p]) return done(null);
      try {
        var q = db.transaction("files").objectStore("files").get(p);
        q.onsuccess = function () { var r = q.result; done(r && r.buf ? new Blob([r.buf], { type: r.type || "" }) : null); };
        q.onerror = function () { done(null); };
      } catch (e) { done(null); }
    });
  }
  function keep(p, buf, type) {
    if (!db) return;
    try {
      var t = db.transaction(["files", "tags"], "readwrite");
      t.objectStore("files").put({ buf: buf, type: type }, p); t.objectStore("tags").put(list.files[p][0], p);
      t.oncomplete = function () { have[p] = 1; };
      t.onerror = t.onabort = function () {};   // a full phone keeps nothing; the film still plays from the site
    } catch (e) {}
  }
  /* one film file: the kept copy, else the site's (and then it is kept) */
  function get(p) {
    if (busy[p]) return busy[p];
    var job = kept(p).then(function (b) {
      if (b) return b;
      if (!base) throw new Error("no server");
      return netFetch.call(window, base + p, { mode: "cors", credentials: "omit" }).then(function (r) {
        if (!r.ok) throw new Error("film file " + r.status);
        var type = r.headers.get("content-type") || "";
        return r.arrayBuffer().then(function (buf) {
          if (buf.byteLength !== list.files[p][1]) throw new Error("film file cut short");
          keep(p, buf, type); return new Blob([buf], { type: type });
        });
      });
    });
    busy[p] = job; job.then(function () { delete busy[p]; }, function () { delete busy[p]; });
    return job;
  }
  function url(p) { return urls[p] ? Promise.resolve(urls[p]) : get(p).then(function (b) { return urls[p] || (urls[p] = URL.createObjectURL(b)); }); }
  function whole() { for (var p in list.files) if (!have[p]) return false; return true; }

  /* is the site there? One small question, answered within six seconds */
  function ping() {
    if (!base || navigator.onLine === false) return Promise.resolve(false);
    return new Promise(function (done) {
      var t = setTimeout(function () { done(false); }, 6000);
      netFetch.call(window, base + "api/version", { mode: "cors", credentials: "omit", cache: "no-store" })
        .then(function (r) { clearTimeout(t); done(!!r.ok); }, function () { clearTimeout(t); done(false); });
    });
  }

  /* shared/closing.js asks for its files three ways; each is answered from here */
  function hooks() {
    var pageFetch = window.fetch;
    window.fetch = function (u) {   // the frames of the two scroll scenes
      var p = rel(u); if (!p) return pageFetch.apply(this, arguments);
      return get(p).then(function (b) { return new Response(b, { status: 200, headers: { "Content-Type": b.type || "image/webp" } }); });
    };
    var PageAudio = window.Audio;
    window.Audio = function (src) {   // their sound: straight from the site while it is there, else the kept copy
      var p = rel(src); if (!p) return src === undefined ? new PageAudio() : new PageAudio(src);
      if (online) { var a = new PageAudio(base + p); if (!have[p]) get(p).catch(function () {}); return a; }
      return urls[p] ? new PageAudio(urls[p]) : new PageAudio();
    };
    window.Audio.prototype = PageAudio.prototype;
  }
  /* the six scenes of the strip are plain pictures: they wait, blank, until the strip is near */
  function strip() {
    var host = document.getElementById("closing"), R = host && host.shadowRoot; if (!R) return;
    var pics = [].filter.call(R.querySelectorAll("img"), function (i) { return rel(i.getAttribute("src")); });
    pics.forEach(function (i) { i.setAttribute("data-film", i.getAttribute("src")); i.setAttribute("src", BLANK); });
    function fill() { pics.forEach(function (i) { url(i.getAttribute("data-film")).then(function (u) { i.loading = "eager"; i.src = u; }, function () {}); }); }
    var at = R.getElementById("reel") || host;
    if (!window.IntersectionObserver) return fill();
    var io = new IntersectionObserver(function (es) { if (es.some(function (e) { return e.isIntersecting; })) { io.disconnect(); fill(); } }, { rootMargin: "150% 0px" });
    io.observe(at);
  }
  function run() {
    if (ran) return; ran = true; clearTimeout(timer);
    removeEventListener("online", again); document.removeEventListener("visibilitychange", again);
    hooks();
    var s = document.createElement("script"); s.src = "shared/closing.js"; s.onload = strip;
    document.body.appendChild(s);
  }
  function sounds() {   // with no internet the sound must be at hand the moment the page asks for it
    var jobs = []; for (var p in list.files) if (/\.mp4$/.test(p)) jobs.push(url(p).catch(function () {}));
    return Promise.all(jobs);
  }
  function decide() {
    if (ran) return;
    ping().then(function (ok) {
      online = ok;
      if (ok) return run();
      if (whole()) return sounds().then(run);
      // nothing to show yet: the page ends on its credits, and this looks again when the phone is back online
      if (++tries <= 6) timer = setTimeout(decide, tries < 3 ? 15000 : 60000);
    });
  }
  function again() { if (!ran && document.visibilityState !== "hidden") { clearTimeout(timer); decide(); } }
  addEventListener("online", again);
  addEventListener("offline", function () { online = false; });
  document.addEventListener("visibilitychange", again);

  function start() {
    base = server(); list = window.SCENAPSE_FILMS;   // closing-films.js, written by tools/copy-web.js
    if (!list || !list.files) return;
    open().then(decide);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
