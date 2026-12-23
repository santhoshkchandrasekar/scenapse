/* Scenapse: "How do you pronounce this?" on the REelVIEW word (landing).
   Hover or focus (a tap on phones) opens one small card. Pronounce asks for the mic only then and listens with the
   browser's own speech recognition. Whatever it hears is right: Reel view, Re-view and Real view are all in the word.
   No speech recognition, or the mic refused: the key reads "Show me" and shows the three readings. Nothing is recorded or sent by this page. */
(function () {
  "use strict";
  var D = document, W = window, SR = W.SpeechRecognition || W.webkitSpeechRecognition;
  var words = D.querySelectorAll(".rv-tag"); if (!words.length) return;
  var MIC = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.500 6.500 0 0 0 13 0M12 17.500V21"/></svg>';
  var css = D.createElement("style"); css.id = "pr-css";
  css.textContent =
    ".rv-tag.pr-w{cursor:help;text-decoration:underline dotted;text-decoration-thickness:1.5px;text-underline-offset:.22em;text-decoration-color:color-mix(in srgb,currentColor 45%,transparent);border-radius:6px;outline-offset:4px}" +
    ".rv-tag.pr-w:focus-visible{outline:2px solid #FFB08E}" +
    ".pr-card{position:absolute;z-index:60;width:max-content;min-width:232px;max-width:min(344px,calc(100vw - 24px));box-sizing:border-box;padding:20px 20px 18px;border-radius:18px;background:var(--card-bg,var(--lo-float,#321112));color:#F3E3E0;" +
    "box-shadow:inset 0 0 0 1px var(--lo-float-ring,rgba(243,227,224,.2)),0 18px 36px -18px rgba(8,1,3,.8);font:400 14px/1.45 \"Instrument Sans\",system-ui,sans-serif;text-align:center;opacity:0;transform:translateY(4px);transition:opacity .16s ease,transform .16s ease;pointer-events:none}" +
    ".pr-card.on{opacity:1;transform:none;pointer-events:auto}" +
    ":root.lights .pr-card{background:#FFFFFF;color:#2A0A10;box-shadow:inset 0 0 0 1px rgba(42,10,16,.12),0 18px 36px -20px rgba(42,10,16,.45)}" +
    ".pr-q{margin:0 0 14px;font:700 16px/1.25 \"Instrument Sans\",system-ui,sans-serif;letter-spacing:-.005em}" +
    ".pr-say{margin:0 0 12px;min-height:1.45em;color:inherit}.pr-say:empty{display:none}.pr-say b{font-weight:700;color:#FFB08E}:root.lights .pr-say b{color:#7A1422}" +
    ".pr-ways{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin:0 0 14px;padding:0;list-style:none}.pr-ways[hidden]{display:none}" +
    ".pr-ways li{height:34px;padding:0 14px;border-radius:99px;display:inline-flex;align-items:center;background:#3A2A2C;color:#F3E3E0;font:600 14px/1 \"Instrument Sans\",system-ui,sans-serif;white-space:nowrap}" +
    ":root.lights .pr-ways li{background:#F1E2DA;color:#2A0A10}" +
    ".pr-ways li.said{background:#F3E3E0;color:#130102}:root.lights .pr-ways li.said{background:#2A0A10;color:#FAF1EB}" +
    ".pr-row{display:flex;align-items:center;justify-content:center;gap:12px}" +
    ".pr-go{all:unset;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:8px;height:44px;padding:0 20px;border-radius:99px;background:#C8283E;color:#FFF4F1;font:700 15px/1 \"Instrument Sans\",system-ui,sans-serif;cursor:pointer;white-space:nowrap}" +
    ".pr-go:focus-visible{outline:2px solid #FFB08E;outline-offset:2px}.pr-go[disabled]{cursor:default}" +
    ".pr-go.live svg{animation:pr-p 1s ease-in-out infinite}@keyframes pr-p{50%{opacity:.35}}@media (prefers-reduced-motion:reduce){.pr-go.live svg{animation:none}.pr-card{transition:none}}" +
    ".pr-alt{all:unset;cursor:pointer;font:600 14px/1 \"Instrument Sans\",system-ui,sans-serif;color:inherit;opacity:.72;padding:12px 4px;text-decoration:underline;text-underline-offset:3px}.pr-alt:hover,.pr-alt:focus-visible{opacity:1}.pr-alt[hidden]{display:none}";
  D.head.appendChild(css);

  var WAYS = [["reel", "Reel view"], ["re", "Re-view"], ["real", "Real view"]];
  var card = D.createElement("div"); card.className = "pr-card"; card.id = "pr-card"; card.setAttribute("role", "dialog"); card.setAttribute("aria-label", "How do you pronounce REelVIEW?");
  card.innerHTML = '<p class="pr-q">How do you pronounce this?</p><p class="pr-say" role="status" aria-live="polite"></p>' +
    '<ul class="pr-ways" hidden>' + WAYS.map(function (w) { return '<li data-w="' + w[0] + '">' + w[1] + "</li>"; }).join("") + "</ul>" +
    '<div class="pr-row"><button type="button" class="pr-go"></button><button type="button" class="pr-alt" hidden>Show me</button></div>';
  D.body.appendChild(card);
  var say = card.querySelector(".pr-say"), ways = card.querySelector(".pr-ways"), go = card.querySelector(".pr-go"), alt = card.querySelector(".pr-alt");
  var cur = null, hideT = 0, rec = null, state = "idle", canHear = !!SR;

  function key(label, live) { go.innerHTML = (canHear && label !== "Show me" && label !== "Got it" ? MIC : "") + "<span>" + label + "</span>"; go.classList.toggle("live", !!live); go.disabled = !!live; }
  function idle() { state = "idle"; say.textContent = ""; ways.hidden = true; [].forEach.call(ways.children, function (l) { l.classList.remove("said"); }); key(canHear ? "Pronounce" : "Show me"); alt.hidden = true; }
  function reveal(which, heard) {
    state = "done"; ways.hidden = false; [].forEach.call(ways.children, function (l) { l.classList.toggle("said", l.dataset.w === which); });
    if (which === "reel") say.innerHTML = "You said <b>Reel view</b>. Right. It also reads Re-view, and Real view: your body’s real view of the film.";
    else if (which === "re") say.innerHTML = "You said <b>Re-view</b>. Right. It also reads Reel view, and Real view: your body’s real view of the film.";
    else if (which === "real") say.innerHTML = "You said <b>Real view</b>. Right: it is your body’s real view of the film. It also reads Reel view and Re-view.";
    else say.textContent = "Three ways to say it, and all three are right.";
    key(canHear ? "Say it again" : "Got it"); alt.hidden = true; place();
  }
  function match(t) {
    t = (" " + String(t || "").toLowerCase().replace(/[^a-z ]+/g, " ").replace(/\s+/g, " ") + " ");
    if (/ re ?views? | re view | reviewed | preview /.test(t)) return "re";
    if (/ (reel|reels|real|rail|riel|rio|really) ?(view|views|few|you) | reelview | realview /.test(t)) return "reel";
    return "";
  }
  function listen() {
    if (!canHear) { reveal(""); return; }
    var got = false; state = "live"; say.textContent = "Listening. Say it out loud."; ways.hidden = true; key("Listening", true); alt.hidden = false; place();
    try {
      rec = new SR(); rec.lang = "en-US"; rec.interimResults = false; rec.maxAlternatives = 5;
      rec.onresult = function (e) {
        got = true; var r = e.results[0], which = "", first = r[0] ? r[0].transcript : "";
        for (var i = 0; i < r.length && !which; i++) which = match(r[i].transcript);
        if (which) reveal(which, first);
        else { state = "idle"; say.textContent = "I heard “" + String(first).slice(0, 40) + "”. Say the word once more, or let me show you."; key("Pronounce"); alt.hidden = false; place(); }
      };
      rec.onerror = function (e) { got = true; var er = e && e.error;
        if (er === "not-allowed" || er === "service-not-allowed" || er === "audio-capture") { canHear = false; reveal(""); say.textContent = "No microphone here. Three ways to say it, and all three are right."; place(); }
        else { state = "idle"; say.textContent = "I did not catch that. Say it once more, or let me show you."; key("Pronounce"); alt.hidden = false; place(); } };
      rec.onend = function () { rec = null; if (!got && state === "live") { state = "idle"; say.textContent = "I did not catch that. Say it once more, or let me show you."; key("Pronounce"); alt.hidden = false; place(); } };
      rec.start();
    } catch (x) { canHear = false; reveal(""); }
  }
  go.addEventListener("click", function () { if (state === "live") return; if (state === "done" && !canHear) { close(); return; } listen(); });
  alt.addEventListener("click", function () { try { if (rec) rec.abort(); } catch (x) {} state = "done"; reveal(""); });

  function place() {
    if (!cur) return; var r = cur.getBoundingClientRect(), w = card.offsetWidth, h = card.offsetHeight, vw = D.documentElement.clientWidth;
    var x = Math.max(12, Math.min(vw - w - 12, r.left + r.width / 2 - w / 2)), above = r.top - h - 12, y = above >= 8 ? above : r.bottom + 12;
    card.style.left = (x + W.scrollX) + "px"; card.style.top = (y + W.scrollY) + "px";
  }
  function open(el) { clearTimeout(hideT); if (cur === el && card.classList.contains("on")) return; cur = el; idle(); el.setAttribute("aria-expanded", "true"); place(); card.classList.add("on"); }
  function close() { clearTimeout(hideT); if (!cur) return; try { if (rec) rec.abort(); } catch (x) {} cur.setAttribute("aria-expanded", "false"); cur = null; card.classList.remove("on"); }
  function later() { clearTimeout(hideT); hideT = setTimeout(function () { if (state !== "live" && !card.matches(":hover") && !card.contains(D.activeElement)) close(); }, 320); }

  [].forEach.call(words, function (el) {
    el.classList.add("pr-w"); el.tabIndex = 0; el.setAttribute("role", "button"); el.setAttribute("aria-haspopup", "dialog"); el.setAttribute("aria-expanded", "false");
    el.setAttribute("aria-label", "REelVIEW. How do you pronounce this?");
    el.addEventListener("pointerenter", function (e) { if (e.pointerType === "mouse") open(el); });
    el.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") later(); });
    el.addEventListener("click", function (e) { e.preventDefault(); if (cur === el && card.classList.contains("on")) { if (!matchMedia("(hover:hover)").matches) close(); } else open(el); });
    el.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(el); go.focus(); } });
  });
  card.addEventListener("pointerenter", function () { clearTimeout(hideT); });
  card.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") later(); });
  D.addEventListener("keydown", function (e) { if (e.key === "Escape" && cur) { var c = cur; close(); try { c.focus(); } catch (x) {} } });
  D.addEventListener("pointerdown", function (e) { if (cur && !card.contains(e.target) && !(e.target.closest && e.target.closest(".rv-tag"))) close(); }, true);
  addEventListener("resize", place); addEventListener("scroll", function () { if (cur) place(); }, { passive: true });
})();
