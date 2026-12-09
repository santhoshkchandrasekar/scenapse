// The streaming list. Each entry becomes an opt-in switch in the popup.
// title: where the film's title sits on that service's player page (the page title is the fallback).
// id: how the service's own title id is read from the address, so the server can match the film.
// cc: where the service draws its subtitles (unchecked on real sites). Players with HTML5 text tracks need none.
var SITES = [
  { id: "netflix", name: "Netflix", matches: ["*://*.netflix.com/*"], idRe: "/watch/(\\d+)", title: ["[data-uia='video-title'] h4", "[data-uia='video-title']"], cc: [".player-timedtext"] },
  { id: "prime", name: "Prime Video", matches: ["*://*.primevideo.com/*", "*://*.amazon.com/*", "*://*.amazon.in/*", "*://*.amazon.co.uk/*"], idRe: "/(?:detail|dp)/([A-Z0-9]+)", title: [".atvwebplayersdk-title-text"], cc: [".atvwebplayersdk-captions-text"] },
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
if (typeof self !== "undefined") self.SITES = SITES;
