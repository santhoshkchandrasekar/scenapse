/* Scenapse Watches: the Watches recorded in this browser, and the films waiting to be watched.
   ScenapseWatches.cat(id)      -> a film that can be WIREd (title, minutes, colours, its scenes)
   ScenapseWatches.list()       -> recorded Watches, newest first
   ScenapseWatches.get(id) / save(w) / patch(id, o) / remove(id)
   Every recorded Watch is registered with ReelMini, so its Reel is the same line on every page.
   Storage: localStorage "scenapse-watches". */
(function (root) {
"use strict";
var KEY = "scenapse-watches";
var CAT = {
 obsession: { id: "obsession", t: "Sinners", y: 2025, min: 137, c1: "#2A0D07", ac: "#F4C411", p: "img/sinners.jpg", pos: "center 20%", service: "HBO Max",
  scenes: [[10, "The twins come home", "home"], [26, "The sawmill", "mill"], [62, "Opening night", "juke"], [74, "Sammie's song", "song"], [92, "At the door", "door"], [126, "Dawn", "dawn"]] },
 madmax: { id: "madmax", t: "Mad Max: Fury Road", y: 2015, min: 120, c1: "#6A4420", ac: "#F2C14E", p: "img/p-madmax.jpg", pos: "center 38%", service: "Netflix",
  scenes: [[12, "The escape", "escape"], [31, "The sandstorm", "storm"], [52, "The canyon", "canyon"], [78, "The turn back", "back"], [104, "The last chase", "chase"]] },
 knives: { id: "knives", t: "Knives Out", y: 2019, min: 130, c1: "#3D2B26", ac: "#E7B94A", p: "img/p-knives.jpg", pos: "center 62%", service: "Netflix",
  scenes: [[16, "The interviews", "interview"], [38, "Marta's night", "marta"], [57, "The will", "will"], [84, "The chase", "chase"], [118, "The doughnut speech", "doughnut"]] },
 spider: { id: "spider", t: "Across the Spider-Verse", y: 2023, min: 140, c1: "#2A2F55", ac: "#FF9A6B", p: "img/p-spider.jpg", pos: "center 55%", service: "Netflix",
  scenes: [[8, "Gwen's drums", "gwen"], [34, "The Spot", "spot"], [62, "Mumbattan", "mumbattan"], [98, "The canon talk", "canon"], [112, "The chase", "chase"]] }
};
var TITLES = {}; Object.keys(CAT).forEach(function (k) { TITLES[CAT[k].t.toLowerCase()] = k; });
function cat(id) { id = String(id || "").toLowerCase(); return CAT[id] || CAT[TITLES[id]] || null; }
function read() { try { var a = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function write(a) { try { localStorage.setItem(KEY, JSON.stringify(a)); } catch (e) {} }
function spec(w) {
 var c = cat(w.id) || w;
 var sc = c.scenes || [];
 return { min: c.min, arcs: sc.length > 3 ? [sc[1][0], sc[3][0]] : [Math.round(c.min * .27), Math.round(c.min * .72)], beats: (c.scenes || []).map(function (s) { return [s[0], 0]; }),
  seen: w.seen && w.seen.length ? w.seen : [[0, 1]], quotes: (w.said || []).filter(function (q) { return q.t != null; }).map(function (q) { return { t: q.t, q: q.q }; }) };
}
function reg(w) { if (root.ReelMini && root.ReelMini.register) try { root.ReelMini.register(w.id, spec(w)); } catch (e) {} }
function list() { return read().sort(function (a, b) { return (b.at || 0) - (a.at || 0); }); }
function get(id) { return read().filter(function (w) { return w.id === id; })[0] || null; }
function save(w) { var a = read().filter(function (x) { return x.id !== w.id; }); a.push(w); write(a); reg(w); return w; }
function patch(id, o) { var w = get(id); if (!w) return null; Object.assign(w, o); return save(w); }
function remove(id) { write(read().filter(function (x) { return x.id !== id; })); }
/* the film before it is recorded: ReelMini knows its length and where its scenes fall */
function prime(id) { var c = cat(id); if (c && root.ReelMini && root.ReelMini.register) return root.ReelMini.register(c.id, spec({ id: c.id })); return null; }
function clock(min) { min = Math.max(0, Math.round(min)); return Math.floor(min / 60) + ":" + ("0" + (min % 60)).slice(-2); }
function dur(min) { var h = Math.floor(min / 60), m = Math.round(min % 60); return (h ? h + " h " : "") + (m ? m + " min" : ""); }
read().forEach(reg);
root.ScenapseWatches = { cat: cat, all: function () { return Object.keys(CAT).map(function (k) { return CAT[k]; }); }, list: list, get: get, save: save, patch: patch, remove: remove, prime: prime, spec: spec, clock: clock, dur: dur };
})(window);
