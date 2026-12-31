# UI · Design system and app shell

How screens are laid out, navigated, sized, animated and tested. Brand principles (colour, fonts, "never look like AI made it", no paragraphs, pictures) are in [BRD](BRD.md). Page decisions: [LND](LND.md) landing, [CAS](CAS.md) cassette and Reel, [APP](APP.md) entry, Room, House and Booth.

Status words: `TAKEN` decided and in force · `RULE` standing constraint · `REJECTED` deliberately not done · `SUPERSEDED` replaced (see link) · `PARKED` maybe later · `OPEN` waiting on a decision · `LESSON` learned the hard way.

## How UI work runs

### UI-01 · Unreasonably ambitious, reviewed by eye `RULE` · 2026-12-05 · Santhosh
Standing bar for every UI round: "Be unreasonably ambitious. Make this 10x better." Review your own screenshots like someone with fantastic design taste. Automated QA is not a design review: walk the real flows by eye, in both lights.
- `LESSON` Never claim spacing is even without measuring the rendered pixels.

### UI-02 · Mockups first, phone first; nothing removed, only moved `RULE` · 2026-12-06 10:50 · Santhosh
Stop patching. Design phone screens fresh as mockups: one job per screen, 2 to 3 sections, the rest one tap deeper. Show them for approval before building. Everything he liked must look the same or better. "Don't cut down features, just introduce them better."

### UI-03 · His designs are reused, never redrawn `RULE` · 2026-12-05 15:48 · Santhosh
The cassette and Reel are drawn by shared code; no page draws its own spiral. New UI reuses the existing card and chip components.

### UI-04 · Find bugs before testers do `RULE` · 2026-12-07 · Santhosh
"Can you not find and correct them yourself?" Sweep the site, apps and extension with real tests instead of waiting for reports. The UI owner applies and publishes every V3 fix itself (no separate fixes file). A fix that lives only in the apps' fit layer moves into the site, then leaves the layer.

### UI-05 · V2 frozen, V3 is the product `RULE` · 2026-12-06 21:10 · Santhosh
- V1 (2026-12-05) verdict: "a lot of mistakes and wrong direction". It read like a website, not a consumer tool. The bar became Spotify, Netflix, Uber: interaction first, explanations behind an "i".
- V2 is frozen at seq 46 as the untouched backup.
- All work goes to V3; no rollback. Seq 52 went to the apps; seq 59 "V3 done" (2026-12-07) began live wiring. Later seqs: [CHANGELOG](../CHANGELOG.md).
- Rejected: the first V3 attempt, an override stylesheet that stripped every container ("go back"; it lost the sense of belonging).

### UI-06 · Desktop kept; the phone app-ified first `TAKEN` · 2026-12-06 · Santhosh
"Desktop is good, change nothing" while the phone was rebuilt. The same system (one type scale, the spacing grid, sentence case, fewer pills and nested cards) then reached desktop with every layout and feature kept.

## What reads as AI

### UI-07 · The full list of tells `RULE` · 2026-11-27 to 2026-12-12 · Santhosh
Extends [BRD-12](BRD.md). Avoid all of these:
- Tracked uppercase labels, letter tracking, typewriter mono for annotations.
- Pills, rings, cards inside cards, heavy or drop shadows, rim lines, inner vignettes.
- Gradient text, peach on every heading, accent bars, left-border quote rules.
- Many typefaces and sizes; italic Instrument Serif; Inter and Geist.
- The format "grey eyebrow + one aphorism in a serif + arrow". It was the format, not the font.
- Glossy rainbow spines, bright mint on dark, violet or ice.
- Glows, light gradients or colour bands behind sections; white fades at the bottom of anything. One page ground; sections differ by layout.
- Thin hand-coded illustration animation, 3D jack cables, toothed hubs, curtain textures, objects that fade or turn see-through.
- Generic streaming-site patterns: a poster plus "What's next?" "reads like pirated movie sites".
Keepers: hand-made objects (cassette, reels, lamp, cable).

## App shell

### UI-08 · Four pages `TAKEN` · 2026-12-05 · Santhosh
Landing, Room, House and Booth, Cassette. Deep links skip the opening animation.

### UI-09 · Clean addresses `TAKEN` · 2026-12-09 16:15 · Santhosh
`/`, `/room`, `/house`, `/cassette`, `/tests`, `/signin`, `/signup`. Old `.html` addresses redirect (301); app bundles keep `.html` links. Any script that reads the page name must accept both forms.
- Rejected for now: an own domain; renaming pages.

### UI-10 · Navigation `TAKEN` · 2026-12-06 · Santhosh
Phone: no top header. The wordmark sits centred at the top and scrolls away; a floating bottom selector for Room, House and Booth; a three-dots sheet holds Ready to WIRE, the lights (the projector) and the profile. Desktop: tabs are icons; the active tab is a filled segment with icon and word.

### UI-11 · Tab icons `TAKEN` · 2026-12-11 23:40 · Santhosh
Room = filled lamp. House = a wide curved screen with four heads. Booth = two-reel projector with a filled body. Inactive icons solid blush at 78%.
- Rejected: the old House icon (read as Home) and the old Booth icon.

### UI-30 · Rack and Mixtapes icons `TAKEN` · 2026-12-30 21:42 · Santhosh
Rack = one cassette with another behind it. Mixtapes = a reel whose tape is cut into pieces, the end running off: scenes cut from across the cassettes. His words: "Rack icon can be better", then "I like C, maybe for Mixtapes we need a better one", then "1 then". Both are drawn in `web/shared/kit.js`, on the family's 24 grid with the 1.6 stroke. Seq 223.
- Why: the old Rack icon, two slabs between lines, read as a menu key. With the Rack a cassette, a cassette for Mixtapes would be the same sign twice, and it sat right above the drawn mixtape cassettes.
- Rejected for the Rack: a pile of cases, a pile with the top one askew, a shelf, standing spines (read as books). Rejected for Mixtapes: a strip with two cuts (read as a battery), a cassette with a label in pieces (too close to the Rack's), three blocks on a thread.

### UI-12 · Instant tabs, clean swipes `TAKEN` · 2026-12-06, swipe rewritten 2026-12-08 · Santhosh
Tabs stay alive "like Insta/Spotify": the other tab preloads in a hidden same-origin frame and sleeps while hidden. A clear sideways swipe changes the tab at once with a 180 ms fade.
- Rejected: finger-following swipe (it broke on Android and iOS). Never bring it back without his ask.
- Superseded: "tabs slide, never fade" (2026-12-05).

### UI-29 · Tabs stay alive in the phone apps too `TAKEN` · 2026-12-22 · Santhosh
His words: the tab changes "are not smooth" and the pages "take time to refresh or load on tab change". Cause: [UI-12](UI.md)'s frame was switched off wherever the screen has a safe area (a status bar drawn over, a notch), because a framed page cannot see it. The apps draw edge to edge, so every Room to House change there was a full page load.
- Now the page that opened first measures the safe area and hands it to the page behind as `--sai-top`, `--sai-right`, `--sai-bottom` and `--sai-left`. Every stylesheet reads those before `env()`.
- New CSS must write `var(--sai-top,env(safe-area-inset-top,0px))`, never the bare `env()`, or that rule breaks inside the frame.
- Still an ordinary page change: data saver, a blocked frame, comment mode.
- In the apps the phone answers the top page only. Android (Capacitor) drops every plugin call that comes from a frame and sends each POST through a plugin, so a framed House or Booth would have lost the mic, the recorder and every ask; the iPhone app gives its bridge to the top page alone. So in a tab frame `app-early.js` borrows the top page's bridge, `fetch` and `XMLHttpRequest` before anything else runs, and `app-bridge.js` opens the recorder as the whole screen and leaves the device ping and launch links to the top page.
- An app file that calls the phone must work when `window.top !== window`. Test: `tools/qa/app-bridge.test.js` runs both rules, Android's against Capacitor's own bridge script.

### UI-13 · Skeletons for pages, the two-reel loader for actions `TAKEN` · 2026-12-06 · Santhosh
Pages load behind skeleton placeholders captured from the real page, and content fades in as they lift. A running action shows the two-reel loader (red in lights on, peach in lights off) with a plain word: Unspooling, Rewinding.
- Superseded: the two-reel loader for every loading state (2026-12-05); curtains that hid content for 3 to 4 seconds.

### UI-14 · Ready to WIRE holds every gadget alert `RULE` · 2026-12-08 · Santhosh
Extension, phone app and smartwatch status, and any "not connected" alert, live in Ready to WIRE, never above the Rack. Desktop: an amber "!" on the bar key. Phone: the strip lists only missing gadgets.

### UI-27 · Ready to WIRE puts the device you are on first `TAKEN` · 2026-12-19 09:05 · Santhosh
His ask: the device you are on stands out. Its row comes first, under its own heading, "This phone" or "This browser"; the others follow under "Your other gadgets", past a hairline. The same in the laptop panel, the phone's list and the extension popup. The phone's list offers no fix for the phone in hand.
- How a page knows: the phone apps say so themselves. On a laptop the Scenapse extension (0.3.22 on) says hello to Scenapse's own pages, not `/connect`, and the row is pinned only when the extension's signed-in Viewer is the page's. It reads nothing from the page ([EXT-01](EXT.md)).
- Rejected: Tag (a light icon tile and a pill); Card (a filled row with a ring).

### UI-28 · The Room lamp is a light switch `TAKEN` · 2026-12-20 10:42 · Santhosh
Tapping or clicking the lamp in the Room (the table lamp on desktop, the standing lamp on tablets, the hung pendant on phones) switches Lights On and Off, the same as the projector switch. The pendant swings once and the table lamp nods on a tap; reduced motion skips both. The projector stays the keyboard and screen reader switch.

### UI-15 · First-time hints, one at a time `TAKEN` · 2026-12-06
Phones: WIRE up, Rack, CritAIque, Splice, World's View, W I R E, REelVIEW, Wind up. Touch-only first hint on the cassette: "Drag to turn it. Each side is a letter of WIRE."

### UI-16 · "How do you pronounce this?" `TAKEN` · 2026-12-11 · Santhosh
A card on the word REelVIEW says it aloud and accepts reel view, review or real view; "Show me" fallback.

### UI-17 · Report a bug stays out of the way `RULE` · 2026-12-08 · Santhosh
Never shown during opening animations or the Room welcome. Page titles are plain "Scenapse".

## Sizes, spacing, colour

### UI-18 · Uniformity, no compromise `RULE` · 2026-12-05 and 12-06 · Santhosh
"I take uniformity and symmetry seriously." Repeated elements align identically at every width. Every key, header and category shares one size, shape and structure, with the same padding and section spacing everywhere. Packaging is the most important work.

### UI-19 · The numbers `RULE` · 2026-12-06 · Santhosh
- Keys: primary 48, secondary 40, chip 36, info 20.
- Type: titles 30, sections 22, sub 17, row title 16, meta 13.
- Spacing steps only: 4 (title to meta), 8 (heading to content, item to item), 16 (block to block, card padding), 24 (section edge). Section gap 36.
- Every tab header: bar 48, gap 16, title row 48, gap 8.
- Phones: 16 px margins, tonal surfaces, sentence-case sans labels, flat Rack spines.

### UI-20 · One primary action per screen `RULE` · 2026-12-06 · Santhosh
Extras sit behind "more"; nothing is removed. Headings 1 to 3 words. Keys are 1 or 2 word verbs. One generated insight line per view. Explanations sit behind an "i" (desktop has one beside Rack, Splices, World's View, Mixtapes, Before you watch).

### UI-21 · Text fits its measure `RULE` · 2026-11-28 and 2026-12-06 · Santhosh
No words flowing out or hidden: scan 360, 390 and 430 widths before calling anything done. Write each line to its measure; break only between phrases; balance headings. Short text centred on phones.

### UI-22 · Key and chip colours `RULE` · 2026-12-11 · Santhosh
Main key red #C8283E with #FFF4F1 text in both lights. Second filled key blush #F3E3E0 with #2A0A10. Chosen chip blush; other chips tonal, no outline. Section headings peach, velvet #7A1422 in lights on. No black panel in lights on; panels below the stage follow the lights.

### UI-23 · Touch `RULE` · 2026-12-06 to 12-09
A tap for every hover; 44 px targets; safe areas and svh/dvh; installable. On touch screens hover looks are removed (they stick); tooltips stay. No blue tap highlight in the apps. Horizontal rows on phones run full-bleed.
- 2026-12-25 (seq 209), from a measure of every page at seven widths: the controls drawn 40 high (switches, small keys, chips, the top bar's tabs, the landing's section links) keep their drawing and take a 44 tap area through an unseen extension, 2 above and 2 below. The small key and the chips become positioned for it, so the i beside them is lifted one layer to keep its own area. Still under 44 and waiting for the owner: the House's viewer letters (they overlap) and the landing's Beat markers (neighbours closer than 44).
- 2026-12-25 (seq 211), three faults the same measure found beyond the audit, approved from a sample board: a Rack date that does not fit its line drops the weekday (measured in the page, since text size is the viewer's); film names on the small shelf cassettes never go under 13; the zoom readout is 13.
- 2026-12-25 (seq 212), approved from a sample board: the labels inside the landing's Tested figures are 13 on every screen. The figures scale with their card, so the size is set in the page from the card's width, and labels that would meet step onto a second line. Rejected: a fixed larger size in the drawing, which runs the labels into each other on phones.
- 2026-12-25, the floor is now checked on every change: `tools/qa/layout-floor.test.js` measures the four pages at seven sizes in the site's checks. The faults open today (the House's viewer letters, the landing's Beat markers, words drawn along a Reel, the W I R E names on the Cassette page and others) are listed in `layout-floor.known.json` and do not block; anything new does. Nothing is listed as allowed on purpose yet: that list is the owner's to fill.
- Rejected: a zero-specificity rule for the small key's position. The key's base rule unsets position, so the extension filled the nearest positioned ancestor and lay over the viewer letters.

## Motion

### UI-24 · Motion `RULE` · 2026-11-27 to 2026-12-04 · Santhosh
One motion at a time, and motion shows what happened. Transitions overlap, never pause. Elements grow from what exists, never just appear. Never move existing elements as a side effect. No flashes or flicker. Reels stay flat, facing the viewer (a coin-flip turn was rejected). The lights switch is the projector icon: one whole-page 0.9 s cross-dissolve. Reduced motion skips the opening and the waves.

## Engineering rules for screens

### UI-25 · Scroll and animation `LESSON` · 2026-12-06
Never cache document positions for scroll-tied effects; read live rects every frame. Verify flashes by recording video, not screenshots. Check first frames with slowed fonts. Check every change in both lights. Do a real-phone pass at 390 and 360 wide and at short heights. Test in fresh browser contexts; warm ones hid a bug.

### UI-26 · iPhone and in-app browsers `LESSON` · 2026-12-06 and 12-07
- No per-frame CSS blur in animations (WebKit stalls); fade and rise instead.
- No regex lookbehind (iOS before 16.4).
- Test inside in-app browsers (WhatsApp, Instagram): layout shifts there without resize events.
- Standalone builds need a doctype and viewport, or phones render desktop width.
- Never reuse a pseudo-element as a hit area without checking the page's own rules for it.
