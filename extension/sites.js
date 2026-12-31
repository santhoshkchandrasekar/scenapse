// The streaming list. Each entry becomes an opt-in switch in the popup.
// title: where the film's title sits on that service's player page (the page title is the fallback).
// id: how the service's own title id is read from the address, so the server can match the film.
// ad: what the service shows on its player while an ad runs (taken from public ad skippers, unchecked on real sites);
//     every other player is read for an ad timer's words (film.js adWords). dy: room for the player's own top right keys.
// cc: where the service draws its subtitles (unchecked on real sites). Players with HTML5 text tracks need none.
var SITES = [
  { id: "netflix", name: "Netflix", matches: ["*://*.netflix.com/*"], idRe: "/watch/(\\d+)", title: ["[data-uia='video-title'] h4", "[data-uia='video-title']"], cc: [".player-timedtext"],
    ad: ["[data-uia='ads-info-container']"], norewind: true },   // its player breaks when a page sets the film's position
  { id: "prime", name: "Prime Video", matches: ["*://*.primevideo.com/*", "*://*.amazon.com/*", "*://*.amazon.in/*", "*://*.amazon.co.uk/*"], idRe: "/(?:detail|dp)/([A-Z0-9]+)", title: [".atvwebplayersdk-title-text"], cc: [".atvwebplayersdk-captions-text"],
    // its ad timer ("Ad 0:23"), and room for the player's own keys in the top right corner
    ad: ["[class*='atvwebplayersdk-ad-timer']", "[class*='atvwebplayersdk-adtimeindicator']"], dy: 60 },
  { id: "disney", name: "Disney+", matches: ["*://*.disneyplus.com/*"], idRe: "/(?:video|play)/([\\w-]+)", title: [".title-field", "[data-testid='title-field']"], cc: [".dss-subtitle-renderer-cue"] },
  { id: "max", name: "Max", matches: ["*://*.max.com/*", "*://*.hbomax.com/*"], idRe: "/video/watch/([\\w-]+)", title: ["[data-testid='player-ux-asset-title']"] },
  { id: "hulu", name: "Hulu", matches: ["*://*.hulu.com/*"], idRe: "/watch/([\\w-]+)", title: [".ClampedText", "[data-automationid='player-title']"], cc: [".CaptionBox"] },
  { id: "appletv", name: "Apple TV+", matches: ["*://tv.apple.com/*"], idRe: "/movie/[^/]+/([\\w.-]+)", title: [] },
  { id: "youtube", name: "YouTube", matches: ["*://*.youtube.com/*"], idRe: "[?&]v=([\\w-]{6,})", title: ["h1.ytd-watch-metadata", "#title h1"], cc: [".ytp-caption-segment"] },
  { id: "hotstar", name: "JioHotstar", matches: ["*://*.hotstar.com/*", "*://*.jiohotstar.com/*"], idRe: "/(\\d{6,})", title: [] },
  { id: "mubi", name: "MUBI", matches: ["*://*.mubi.com/*"], idRe: "/films/([\\w-]+)", title: [] },
  { id: "crunchyroll", name: "Crunchyroll", matches: ["*://*.crunchyroll.com/*"], idRe: "/watch/([\\w]+)", title: [] },
  { id: "peacock", name: "Peacock", matches: ["*://*.peacocktv.com/*"], idRe: "/watch/playback/[^/]+/([\\w-]+)", title: [] },
  { id: "paramount", name: "Paramount+", matches: ["*://*.paramountplus.com/*"], idRe: "/video/([\\w-]+)", title: [] },
  { id: "plex", name: "Plex", matches: ["*://app.plex.tv/*"], idRe: "key=%2Flibrary%2Fmetadata%2F(\\d+)", title: [] }
];

// Hosting services where every customer's site is a sub-host of one shared domain. Adding one of these
// sites must switch on that exact host only: "*.github.io" would switch the film script on for every
// project page on GitHub, "*.vercel.app" for every Vercel app, and so on.
var SHARED_HOSTS = ["github.io", "githubusercontent.com", "github.dev", "gitlab.io", "vercel.app", "netlify.app", "netlify.com", "pages.dev",
  "workers.dev", "web.app", "firebaseapp.com", "appspot.com", "herokuapp.com", "onrender.com", "fly.dev", "railway.app", "up.railway.app",
  "glitch.me", "replit.app", "replit.dev", "repl.co", "surge.sh", "trycloudflare.com", "ngrok-free.app", "ngrok-free.dev", "ngrok.io", "ngrok.app",
  "azurestaticapps.net", "azurewebsites.net", "cloudfront.net", "amazonaws.com", "storage.googleapis.com", "blogspot.com", "wordpress.com",
  "wixsite.com", "webflow.io", "framer.app", "framer.website", "notion.site", "carrd.co", "squarespace.com", "neocities.org", "codepen.io",
  "codesandbox.io", "csb.app", "stackblitz.io", "webcontainer.io", "streamlit.app", "hf.space", "huggingface.co", "gradio.live", "deno.dev",
  "claudeusercontent.com", "claude.site", "itch.io", "tumblr.com", "medium.com", "substack.com", "sharepoint.com", "on.fleek.co", "ipfs.io"];
function sharedHost(h) { h = String(h || "").toLowerCase(); return SHARED_HOSTS.some(function (d) { return h === d || h.slice(-d.length - 1) === "." + d; }); }
// What "Add this site" switches on. A whole site (its player may sit on a sibling host, like Dailymotion's
// geo.dailymotion.com), except on shared hosting, local addresses and IPs, where it is this host alone.
function siteScope(host) {
  host = String(host || "").toLowerCase();
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host) || host === "localhost" || host.indexOf(":") >= 0 || sharedHost(host)) return { dom: host, matches: ["*://" + host + "/*"] };
  var parts = host.split("."), n = /^(co|com|org|net|ac|gov|edu)\.[a-z]{2}$/.test(parts.slice(-2).join(".")) ? 3 : 2;
  var dom = parts.length > n ? parts.slice(-n).join(".") : host.replace(/^www\./, "");
  return { dom: dom, matches: ["*://*." + dom + "/*"] };
}
// Does a page address fall under one of a site's match patterns?
function hostMatches(hostname, patterns) {
  return (patterns || []).some(function (p) {
    var host = p.split("://")[1].split("/")[0];
    return host.indexOf("*.") === 0 ? (hostname === host.slice(2) || hostname.endsWith(host.slice(1))) : hostname === host;
  });
}
// ---------- a site added by a pasted link (EXT-19) ----------
// What the viewer typed or pasted, as an address. "example.com/film/9" counts; a sentence does not.
function parseLink(s) {
  s = String(s || "").trim(); if (!s || /\s/.test(s)) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = "https://" + s;
  var u; try { u = new URL(s); } catch (e) { return null; }
  if (!/^https?:$/.test(u.protocol) || u.username || u.password) return null;
  if (u.hostname !== "localhost" && !/^[^.]+(\.[^.]+)+$/.test(u.hostname)) return null;
  if (bareHost(u.hostname) === "youtu.be" && /^\/[\w-]{6,}$/.test(u.pathname)) u = new URL("https://www.youtube.com/watch?v=" + u.pathname.slice(1));
  return u;
}
function bareHost(h) { return String(h || "").toLowerCase().replace(/^www\./, ""); }
// The one page a link points at, or null when the link is a site's front door.
// Of the words after "?", only those that name a film count (v=, id=, episode= ...): session tokens, tracking words
// and start times change from visit to visit, and a page told apart by them would never be found again.
var LINK_ID = /^(v|vi|vid|id|video|video_?id|movie|movie_?id|film|film_?id|title|title_?id|ep|episode|episode_?id|season|watch|play|slug|item|item_?id|content|content_?id|show|show_?id|media|media_?id|asset|asset_?id|key|tt|imdb|tmdb|m|f)$/i;
// Some sites keep the film after a "#" (example.com/#/film/9). Only that route form counts, never a jump mark like "#reviews".
function hashRoute(u) { var h = String(u.hash || "").split("?")[0].replace(/\/+$/, ""); return /^#!?\/.+/.test(h) ? h : ""; }
function pageOf(u) {
  var path = u.pathname.replace(/\/+$/, ""), q = [], hash = hashRoute(u);
  u.searchParams.forEach(function (v, k) { if (LINK_ID.test(k) && v) q.push([k, v]); });
  if (!path && !q.length && !hash) return null;
  var pg = { host: bareHost(u.hostname), path: path || "/", q: q };
  if (hash) pg.hash = hash;
  return pg;
}
// Is this address that page? The same host and path, every film word the link carried, and the same "#" route.
function pageMatches(url, page) {
  var u; try { u = new URL(url); } catch (e) { return false; }
  var path = u.pathname.replace(/\/+$/, "") || "/";
  if (!page || bareHost(u.hostname) !== page.host) return false;
  // a show: every address under its path (its episodes), nothing beside it
  if (page.prefix) return path === page.path || path.indexOf(page.path + "/") === 0;
  if (path !== page.path) return false;
  if ((page.hash || "") !== hashRoute(u) && page.hash) return false;
  return (page.q || []).every(function (kv) { return u.searchParams.getAll(kv[0]).indexOf(kv[1]) >= 0; });
}
// A link to one episode (EXT-19): the show it belongs to, so "Just this show" can ask on every episode and on nothing
// else of the site. Read from the address alone: the part before the first season or episode step
// (/show/dark/season-1/episode-3, /dark/s01e03, /series/dark/ep/3). Null when the address has no such step.
var EP_STEP = /^(s(eason|eries)?[-_.]?\d+([-_.x]?e(p(isode)?)?[-_.]?\d+)?|e(p(isode)?)?[-_.]?\d+|\d+x\d+|part[-_.]?\d+|chapter[-_.]?\d+|seasons?|episodes?|ep)$/i;
function showOf(u) {
  var seg = u.pathname.split("/").filter(Boolean), i;
  for (i = 0; i < seg.length; i++) if (EP_STEP.test(seg[i])) break;
  if (i >= seg.length || i === 0) return null;
  // "season" or "episode" as a bare word only counts when a number follows it
  if (/^(seasons?|episodes?|ep)$/i.test(seg[i]) && !/^\d+$/.test(seg[i + 1] || "")) return null;
  return { host: bareHost(u.hostname), path: "/" + seg.slice(0, i).join("/"), q: [], prefix: true };
}
// How a page reads in the list: "/film/the-conjuring", "/watch?v=abc", "/#/film/9"
function pageLabel(pg) { return pg.path + (pg.q || []).map(function (kv, i) { return (i ? "&" : "?") + kv[0] + "=" + kv[1]; }).join("") + (pg.hash || ""); }
// What "Just this page" switches on: the film script is registered for that one address, nothing else on the site.
// A page told apart only by what follows "?" or "#" cannot be registered that narrowly (Chrome matches on the path),
// so it gets no registration at all: the worker puts the script in when a tab's address becomes that page.
function pageScope(u, show) {
  var pg = show || pageOf(u), name = pg.host + pageLabel(pg) + (pg.prefix ? "/*" : ""), h = 5381;
  for (var i = 0; i < name.length; i++) h = ((h << 5) + h + name.charCodeAt(i)) >>> 0;
  var own = u.hostname.toLowerCase(), hosts = pg.host.split(".").length === 2 ? [pg.host, "www." + pg.host] : [own];
  if (hosts.indexOf(own) < 0) hosts.push(own);
  return { id: "p-" + h.toString(36), dom: pg.host, page: pg, matches: hosts.map(function (x) { return "*://" + x + "/*"; }),
    scripts: pg.path === "/" ? [] : hosts.map(function (x) { return "*://" + x + pg.path + "*"; }) };
}
// Short links point somewhere else, so the page they name can never be matched. youtu.be is read as the YouTube film it is.
var SHORT_HOSTS = ["bit.ly", "t.co", "tinyurl.com", "goo.gl", "ow.ly", "is.gd", "rb.gy", "lnkd.in", "shorturl.at", "cutt.ly", "buff.ly", "t.ly", "tiny.cc", "amzn.to", "amzn.eu", "fb.watch", "dai.ly", "rebrand.ly", "shorturl.com", "s.id", "v.gd"];
function shortLink(u) { return SHORT_HOSTS.indexOf(bareHost(u.hostname)) >= 0; }
// A site's player may sit in a frame from another host (EXT-19). Those hosts are kept on the entry as "frames":
// the film script may wake there, but only while the tab itself is on the entry's site or page.
function frameScope(hosts, site) {
  var out = [];
  (hosts || []).forEach(function (h) {
    h = String(h || "").toLowerCase(); if (!h || hostMatches(h, site.matches)) return;
    siteScope(h).matches.forEach(function (m) { if (out.indexOf(m) < 0) out.push(m); });
  });
  return out;
}
function siteHosts(site) { return (site.matches || []).concat(site.frames || []); }
// A site that arrived from the viewer's account (EXT-20) is checked again before this browser uses it: only the
// shape the extension itself writes, never every website, never a whole shared host. Anything else is dropped.
function okPattern(p, pathFree) {
  var m = /^\*:\/\/(\*\.)?([a-z0-9-]+(?:\.[a-z0-9-]+)*)(:\d+)?(\/[^\s"<>]*)$/i.exec(String(p || ""));
  if (!m) return false;
  if (!pathFree && m[4] !== "/*") return false;
  if (m[1] && (m[2].indexOf(".") < 0 || sharedHost(m[2]))) return false;      // "*.com", "*.github.io"
  return m[2].indexOf(".") > 0 || m[2] === "localhost";
}
function cleanSite(d) {
  if (!d || typeof d.id !== "string" || !/^[cp]-[\w.\-:]{1,88}$/.test(d.id) || typeof d.name !== "string" || !d.name.trim()) return null;
  var matches = (Array.isArray(d.matches) ? d.matches : []).filter(function (p) { return okPattern(p); }).slice(0, 8);
  if (!matches.length || matches.length !== (d.matches || []).length) return null;
  var out = { id: d.id, name: d.name.trim().slice(0, 120), matches: matches };
  var pg = d.page;
  if (d.id.charAt(0) === "p") {
    if (!pg || typeof pg.host !== "string" || typeof pg.path !== "string" || pg.path.charAt(0) !== "/" || !hostMatches(pg.host, matches)) return null;
    out.page = { host: pg.host.toLowerCase(), path: pg.path, q: (Array.isArray(pg.q) ? pg.q : []).filter(function (kv) { return Array.isArray(kv) && kv.length === 2; }).map(function (kv) { return [String(kv[0]), String(kv[1])]; }) };
    if (typeof pg.hash === "string" && /^#!?\/.+/.test(pg.hash)) out.page.hash = pg.hash;
    if (pg.prefix === true && out.page.path !== "/") { out.page.prefix = true; out.page.q = []; delete out.page.hash; }
    // the page's registrations must stay on its own hosts and on its own path
    out.scripts = (Array.isArray(d.scripts) ? d.scripts : []).filter(function (p) {
      return okPattern(p, true) && p.indexOf("*.") < 0 && out.page.path !== "/" && matches.some(function (m) { return p === m.slice(0, -2) + out.page.path + "*"; });
    });
  }
  var frames = (Array.isArray(d.frames) ? d.frames : []).filter(function (p) { return okPattern(p); }).slice(0, 8);
  if (frames.length) out.frames = frames;
  return out;
}
// May the film script act for this site, with the tab on this address? A whole site: always. One page: only there.
function siteCovers(site, tabUrl) { return !site.page || pageMatches(tabUrl, site.page); }
if (typeof self !== "undefined") { self.parseLink = parseLink; self.pageOf = pageOf; self.pageMatches = pageMatches; self.pageScope = pageScope; self.siteCovers = siteCovers; self.frameScope = frameScope; self.cleanSite = cleanSite; self.showOf = showOf; self.pageLabel = pageLabel; self.shortLink = shortLink; self.hashRoute = hashRoute; self.siteHosts = siteHosts; self.bareHost = bareHost; }
if (typeof self !== "undefined") { self.SITES = SITES; self.SHARED_HOSTS = SHARED_HOSTS; self.sharedHost = sharedHost; self.siteScope = siteScope; self.hostMatches = hostMatches; }
