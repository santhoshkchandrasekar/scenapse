# BRD · Brand and design system

Colours, type, logo and the design principles every screen follows. The brand kit (logo SVG and PNG, fonts) is kept outside the repo; the live site's tokens are the source of truth for values.

Status words: `TAKEN` decided and in force · `RULE` standing constraint · `REJECTED` deliberately not done · `SUPERSEDED` replaced (see link) · `PARKED` maybe later · `OPEN` waiting on a decision · `LESSON` learned the hard way.

## Colour

### BRD-01 · Velvet is the brand colour `TAKEN` · 2026-11-27 · Santhosh
Deep velvet #7A1422 is the ground. Brighter reds (#C8283E, #E0485A, #B01E34 on paper) are small accents only. Peach #FFB08E and blush #F3E3E0 are the two inks.
- Journey, all rejected: Screenglow teal + Afterglow orange ("colours still look AI": bright teal on near-black reads as AI or SaaS); House Lights page ("too confusing to read"); Velvet petrol + brass, Projector, Nitrate; Red Velvet with popcorn stripes; Phthalo green + brass; pastel mint lights-on ("color is bad"); green + red blend (red on green has 1.1:1 contrast). Green dropped everywhere on Nov 27.
- Why not other hues: bright red is Netflix and YouTube (deep velvet sits far from both); amber is IMDb, Plex, Kodak; violet is an AI-startup cliché.

### BRD-02 · Layer colours: Unspoken = peach, Spoken = blush `TAKEN` · 2026-12-04 23:02 · Santhosh
- Superseded: Unspoken red and Spoken blush (Nov 27); "red = body, peach = words" (Dec 3).

### BRD-03 · Lights On and Lights Off `TAKEN` · 2026-11-27 · Santhosh
His names for the light and dark themes. Lights Off is near-black that still keeps the colour, never a red background. Lights On inside the app is a cream ground (#F1D6CA) with wine ink and velvet headings; the landing page alone keeps a velvet ground in Lights On. The recording screen is always black.
- `RULE` Lights On must use enough light for accessibility (2026-11-27).

### BRD-04 · No pink anywhere `RULE` · 2026-11-28 · Santhosh
Peach replaces pink in both themes.

### BRD-05 · Effects on velvet only darken it `RULE` · 2026-11-28 · Santhosh
Never brighten velvet or shift its hue (a brighter crimson curtain was rejected as "different to the brand color").

### BRD-06 · One signature gradient `OPEN` · 2026-12-12 · Santhosh
Rules set: one gradient, identical in both themes; in Lights On it never goes near-black or white; the route from velvet to peach passes through ember so the middle never turns pink.
- Rejected: the diagonal sweep ("childish, low standard"; a corner-to-corner sweep reads as stock CSS; low-alpha peach over velvet turns pink).
- Candidate: "Bloom" (mostly exact velvet, peach blooming from one corner). Where it may appear (a few signature places only, never buttons, bars or body backgrounds) and the final pick are his to decide.

### BRD-17 · Lights Off is velvet black with a quiet velvet step `TAKEN` · 2026-12-19 · Santhosh
His words: the Lights Off surface colour "looks AI", and "the black shouldn't be too black, blend velvet to it". The seq 142 surfaces (#28171B, #2E1C21) measured as grey with a pink tint: a fifth of the velvet's colour strength, at a pinker hue.
- Ground: velvet black #130102. Card: #260B0C. Sheet, popover, tab bar: #321112. All three sit on the velvet's own hue, a step apart in lightness.
- It follows the way dark themes are built (near-black ground, a subtly lighter container; Material and Apple both show height by lightness), in our colour and not in grey. Measured: card on ground 1.10:1 (Material's own step is 1.12:1), blush text on the card 14.9:1, the red button on the card 3.4:1.
- No thin edge on cards or sheets: "the reddish borders make it look like AI". The step in lightness is the edge.
- Brand velvet #7A1422 stays an accent in both modes; Lights On is untouched.
- Rejected, each seen on the real screens: pure black ground (most apps avoid it); full brand velvet cards (compete with red cassettes and buttons); Oxblood #420910 (turned brown); Garnet #5C010F ("too bright") and its darker steps; Bordeaux, Black cherry, Theatre maroon; a lit rim on the cards ("Nap"); a deeper velvet ground #1E0204 (cards sink into it).

### BRD-18 · No dividing lines, no borders on containers and cards `TAKEN` · 2026-12-19 · Santhosh
His words: "i dont want to see dividing lines anywhere, they are so bad", and "no borders for containers and cards". Both modes.
- Rows in a list are set apart by spacing; a card or sheet is set apart from the ground by its tone alone.
- Gone: row and section rules, the header underline, rings on cards, sheets, pills and the tab bar, the dashed empty CritAIque slot (now a quiet filled card).
- Kept: outlines that make a control (chips, ghost buttons, inputs), edges that belong to a drawn object (cassette spines, the deck, the phone), ticket perforations, link underlines.

### BRD-19 · CritAIque's Booth surface: velvet into ember `TAKEN` · 2026-12-20 · Santhosh
His words: the Booth's CritAIque container in Lights Off is "very darker"; it needs "a better shade, different but branded and yet highlighted".
- Built: a 135deg sweep from velvet #42101B to ember #3B1611 (token `--lo-crit`), the brand velvet meeting the CritAIque coral. Both ends sit at the same lightness, so it reads as one tone, not a glow. 1.3:1 on the ground, a step above cards (#260B0C); cream text 12.6:1.
- Used on the desktop and tablet Booth object and the phone answer sheet. The thin inner ring and the corner glow on the old surface (#221215, a mauve left from before BRD-17) are gone (BRD-18). The question bar inside lifts from #0B0506 to the ground #130102.
- His pick C, Dec 20 11:08 AM ET. Rejected beside it: flat ember #3A1410, flat velvet #3D0E15. Lights On unchanged.

### BRD-21 · One look on every surface `TAKEN` · 2026-12-22 · Santhosh
His words: "the mapping of lights on to lights off is not same and exact as it is in the apps", and "is everything consistent now across extension, app and site, every single thing".
- One Lights On palette everywhere, the phone app's: ground #FAF1EB, cards #FFFFFF, tiles #F1E2DA, text #2A0A10, muted #6E4A43. The three older creams (#F5DDD2, #F1DAD6, #F1D6CA) are gone.
- The app's top wash sits behind the Room, House and Booth on desktop in both lights (his yes to the mock).
- The main key is red #C8283E in Lights On everywhere (his pick over velvet, shown side by side). Velvet stays for the top bar and for "happening now" (the live Ready to WIRE pill).
- While a Watch is WIREd the phone Room's wash fades to the plain ground (his idea).
- Words: "Ready to WIRE" before, "WIREd" while running, "WIRE paused", "Watched" after; the Watch window says "WIRE up" before. His reason: a film is only WIREd once Retrospect is done. Action keys stay verbs.
- The phone recording page, its Ready screen (one status card, gadgets as tiles, settings folded away), the account and legal pages, the extension sign-in page, the browser recording page and the Wear OS screen all take these colours, with no outlines and no dividing lines.
- Left alone on purpose: the landing page, the pocket screen (pure black), the film card over the video (dark only).

### BRD-20 · Every card and container in Lights Off wears the card colour `TAKEN` · 2026-12-20 · Santhosh
His words: the dark of the background is "colliding" with darker cards, "inside the cassette, for the introspect cards below the cassette, for retrospect", and "for all those, paint it with the color we chose yesterday".
- A sweep of every page in Lights Off found surfaces left from before BRD-17: cream washes at 5 to 6% (the Introspect answers, Watch tiles, Explore arcs), old near-black literals (the Splice deck, the cassette page card, the phone app surfaces, the plan panel, the history sheet), the Side A label painted the ground itself, and wells darker than the card they sit in.
- Rule: a card or container is #260B0C (--lo-raise); a sheet, popover, or a tile inside a card is #321112 (--lo-float). Nothing that holds content is the ground colour or darker than it.
- The Unspoken and Spoken pair on the cassette page became two tiles with a gap, so the line between them is gone (BRD-18, both modes).
- Left as they are: drawn objects in film colours (cassette shells, the deck, the House seats), scrims over posters, controls with outlines.

### BRD-22 · Cards and containers in Lights Off wear velvet into ember `TAKEN` · 2026-12-23 · Santhosh
His words: "Can you make all the containers use the Velvet into amber itself? Just for lights off." After the mockup: "I like the Velvet into amber", "Do it".
- A card or container in Lights Off is the sweep of [BRD-19](#brd-19--critaiques-booth-surface-velvet-into-ember-taken--2026-12-20--santhosh) (#42101B into #3B1611) over #3F1317. Replaces the flat #260B0C card of BRD-20; that colour stays the fallback and the colour of small controls.
- Tokens `--a-card` and `--lo-card-bg` (`web/shared/scenapse.css`) hold a colour and an image, so they are used only where a whole `background` is set. Lights On: the plain surface, nothing changes.
- A film's own surface is never ember: "the splices should not have the Velvet color for the films... only the placeholder should have velvet into amber... the samples and new splices should have the color themes from posters like how they were". The Splice deck sets `--a-card` to its film colour (`web/house.html`).
- Chips inside an ember card sit one step lighter (#4C1A20), never a darker well. Bars, sheets, popovers and switches keep #321112 and #260B0C.
- Rejected on the way: painting by broad selector (it caught the open Splice, chips and transparent wrappers).
- Round one (seq 170): Room, House, Booth. Round two (seq 172): the Cassette page's card and its tiles ("I hope you change the color everywhere - like everywhere!"), through `--card-bg`, set only in Lights Off. Sheets, windows, bars and the extension are not cards and wait for his word.
- Round three (seq 173): his "yes" in the project chat (Dec 23, 11:19 AM ET) to the panels that open over a page: avatar menu, film list, Ready to WIRE panel, ticket window, WIRE up window. They take `--card-bg` in place of `--lo-float`; the ticket window is one sweep with a see-through head and rail. The tab bar and the extension stay as they are. Same day he took the Cassette page's big card back: "the main container can have the dark color it had before". It is `--lo-raise` again and the boxes inside it wear the ember.
- Test: `tools/qa/clean-pages.test.js`.


### BRD-23 · Lights On: nothing sinks into the cream, and the W I R E bar turns over `TAKEN` · 2026-12-24 · Santhosh
His words, with a picture of the Share key beside Spool back: "check for instances in light on mode where elements get submerged in the white... I need a full check on all the pages, menus, and every element", and "the W I R E bar/tab doesn't change color... it's odd - check for that too everywhere".
- The W I R E bar is the Lights Off bar turned over: white, letters in the muted ink #6E4A43, the lit letter #B01E34 with cream words. The phone's Spool back dock and the down key use the same tokens (`--pill*` in `web/cassette.html`). No ring round the bar or the dock in Lights On, a soft shadow only.
- A key that rides the phone's dock takes the dock's ink only on phones. On a laptop the row stays in the card and keeps the card's ink: that was the faded Share key.
- A label is dimmed once. A muted ink under an opacity made for Lights Off fell under 3 to 1 on cream; in Lights On such labels keep the muted ink at full (`web/shared/scenapse.css`, last block).
- Laptop, tape unspooled: the Views are dark words on the film's poster, so the poster steps back behind a cream veil (84%) while the tape is out and returns at full when it is spooled back. This bends "lights on shows the poster at full" (2026-12-06) for that one state.
- Laptop, over a poster: the way back, the film's name and CritAIque ride one white bar in dark ink (his words: "check how you can handle the movie titles and rack back button so that it doesn't blend with the poster in the lights on mode. and place the buttons and title at the suitable place"). Cream words with a shadow sank on pale posters. Phones and the apps have no poster behind the header and keep dark ink on cream. Lights Off keeps cream words on its scrim.
- Left as they are, on purpose: keys that are switched off (Rewind while unspooled, Next before a choice, days gone by, steps not reached), the ghost shapes of empty cards, the inverse hint bubble, selected chips in dark ink, the velvet app bar.
- Test: `tools/qa/lights-on.test.js`.

## Type

### BRD-07 · Wordmark = Urbanist with reel e and a `TAKEN` · 2026-12-04 23:43 · Santhosh
The e and the a are spiral reels whose loose tails reach into the n and nearly touch, like neuron endings. "scen" blush, "apse" peach.
- Rejected wordmark faces: Archivo Expanded, Michroma, Syncopate, Unbounded, Big Shoulders, Instrument Serif, Bodoni Moda, Cormorant, Major Mono, Syne, Courier Prime, Quicksand, Jost, Comfortaa. Rejected shapes: a separate coil, straight tangent tapes, a log spiral, a mirror flip, a bar branching off the bowl ("a letter must be one line winding the same way").

### BRD-08 · Product fonts `TAKEN` · 2026-12-06 · Santhosh
Headers Bagnard (the file the site calls "Bagnard Sans" is the serif Bagnard), film names Big Shoulders, text Instrument Sans, mono Courier Prime. Self-hosted.
- Superseded: Bricolage Grotesque + Instrument Sans + Space Mono (Nov 27). Rejected anywhere: Instrument Serif italics ("looks AI").

## Logo and icons

### BRD-09 · The mark: a cassette whose reels unwind `TAKEN` · 2026-11-27 · Santhosh
One continuous line per reel; the last turn loosens and drifts to the centre; a visible diagonal gap between the two ends (neurons never touch). Mirrored on Dec 4 so the opening animation ends exactly on it.
- Rejected: a neuron guarding the cassette ("Nope, just a Cassette"); reels that touch; bolted-on tails or symmetric forks ("dont look natural").

### BRD-10 · Outline shell, real proportions `RULE` · 2026-12-06 and 12-07 · Santhosh
The cassette shell is an outline, never solid-filled ("2d cartoonish"). It always keeps real 3:2 proportions, never stretched to fill a square.

### BRD-11 · Icons `TAKEN` · 2026-12-12 · Santhosh
Tab icon, extension, touch icon and link preview = the cassette cut to its shape. Installed app icons = velvet tile with the outline cassette, foreground scaled for round launchers. No black around app icons. See EXT-11.

## Design principles (apply to every screen)

### BRD-12 · Never look like AI made it `RULE` · since 2026-11-27 · Santhosh
Tells he has rejected: bright saturated gradients, italic serifs, divider lines (even hairlines "scream AI"), generic cards, three equal buttons, glows or light gradients behind sections, decorative patterns as backgrounds, typewriter mono for annotations.

### BRD-13 · No paragraphs in UI `RULE` · 2026-12-12 · Santhosh
"No one wants to read a paragraph in a UI." A dialog option is a title plus one short line. A screen never looks like a document.

### BRD-14 · Pictures and props `RULE` · 2026-12-06 onward · Santhosh
Cut pictures along their shapes. Props are his own photos or drawn in code; no generated device photos. Never tint or fade a photo into the page.

### BRD-15 · Layout `RULE` · 2026-11-28 onward · Santhosh
No dead space and no tiny type: fill the width, big titles. Centre-aligned, balanced spacing on a 4/8/16/24 scale. Separate with space, not lines. Every control reacts to hover and press. No inert control on screen in any state.

### BRD-16 · How design rounds work `LESSON` · 2026-12-02 onward
Follow his sketch literally and show it beside the result. Add no ideas of your own between rounds. When a round misses, ask him to point at the spot and change only that spot. Agree a direction in words before building. Show options side by side instead of iterating single guesses.
