# EXT · Browser extension

The Chrome extension (MV3) detects the film, holds it while the Watch arms, keeps the film clock and sends playback events. Code: `extension/`. Release steps in [AGENTS](../AGENTS.md); versions in [CHANGELOG](../CHANGELOG.md).

Status words: `TAKEN` decided and in force · `RULE` standing constraint · `REJECTED` deliberately not done · `SUPERSEDED` replaced (see link) · `PARKED` maybe later · `OPEN` waiting on a decision · `LESSON` learned the hard way.

### EXT-01 · The extension never alters a non-streaming site `RULE` · 2026-12-12 · Santhosh
"It shouldn't break anything, because that is one of the worst user experiences ever." Act only when the tab's own page is an enabled streaming site; never act inside embeds on other sites; whole-domain "Add site" refuses shared hosting (github.io, fly.dev and similar); the page bridge, and the hello that tells Scenapse's own pages which browser they are on (0.3.22, [UI-27](UI.md)), run only on the Scenapse site.
- Why: two leaks found in 0.3.17 (whole-domain Add site on shared hosting; the film script running inside YouTube embeds on any page, which paused videos and drew its card). Fixed in 0.3.18.

### EXT-02 · Hold the film and ask, don't auto-start `TAKEN` · 2026-12-06 · Santhosh
On a monitored site a film-length video is held and the viewer is asked "You wanna WIRE up?" (yes, no, expand). Yes arms the Watch; the checklist ticks itself from device pings; then the film starts. While it is held, a finder reads the catalogue, subtitles and script and shows trivia.
- Replaced on 2026-12-30 by the pill ([EXT-23](#ext-23--wire-up-is-a-pill-on-the-film-and-the-film-is-never-stopped-to-ask-taken--2026-12-30--santhosh)): the film is asked about, never held. Still true: nothing starts by itself.

### EXT-03 · Sign-in happens on the website `TAKEN` · 2026-12-06
Install opens a welcome; Create account and Sign in run on the site, which hands the extension a one-time code. Rack previews link to the site.

### EXT-04 · Per-site optional permission `TAKEN` · 2026-12-06
A list of streaming services, each switched on by the viewer, with a minimum film length.

### EXT-05 · Film leader before the film `TAKEN` · 2026-12-06 · Santhosh
A real countdown clip (Pixabay 144961: 3, 2, 1), graded deep wine velvet, not blood red. Skippable; skipped for reduced motion, hidden tabs and tiny players; falls back to a plain start if the clip does not play within 1.2 s. Drawn in the browser's top layer since 0.3.15 (it was hidden behind modal players).
- Rejected: a leader drawn in code ("why code, use a real clip"); a real SMPTE leader (5, 4, 3, 2; he chose 3, 2, 1); synthetic clips.

### EXT-06 · One Watch per tab `TAKEN` · 2026-12-08
Also: next episode is taken from the ended card; the title comes from the top frame; shadow DOM is searched.

### EXT-07 · Real film names `TAKEN` · 2026-12-08
Page title before og:title; strip "Full Movie", "Online", "- Watch ... on X", media file names and codec tags. A crowd table maps a service's id to a name once any page has shown it; site-name-only titles wait for a name.
- 2026-12-19: the film finder searches a title again with a spaced dash read as a colon ("Caminandes - Gran Dillama" is listed as "Caminandes: Gran Dillama"). Live since PR 38; the live match is not checked yet.
- `OPEN` The first viewer of a new title sees "This film" until the player shows its name.

### EXT-08 · Watch ends `TAKEN` · 2026-12-07
On ended, Stop, or tab close past 95%; after 90 s paused in the credits.

### EXT-09 · Extension looks like the product `RULE` · 2026-12-06 · Santhosh
Reuse the V3 phone components. Rejected looks: italic serif headline, a generic card, three equal buttons ("reads like AI made").

### EXT-10 · Server safety rules `TAKEN` · 2026-12-06
Server closes a Watch with the film position; rejoining the same title within 15 min resumes it; quiet Watches close at 20 min (and open again when the film carries on, [BE-17](BE.md)). Token idle expiry: web 12 h, devices 30 days. Rate limits on sign-up and sign-in. Finder caps per viewer per day and per hour, only after a catalogue match.

### EXT-11 · Icons `TAKEN` · 2026-12-12 18:25 to 18:38 · Santhosh
Extension icons, the website tab icon, the touch icon and the link preview are the cassette **cut to its shape** (velvet body, blush border, peach and blush reels, transparent outside); link card on a velvet ground. Installed app icons keep the velvet tile (launchers cannot crop to a cassette).
- Superseded: one icon everywhere = the app tile (2026-12-11). Rejected: a red-outline plain cassette; the house-dark link card.

### EXT-12 · Updates reach people through the Chrome Web Store `PARKED`
Automatic updates need a Web Store listing ($5). Until then the site's download is the way in.

### EXT-13 · One start order: WIRE up, pocket and tap twice, the film rolls `TAKEN` · 2026-12-21 · Santhosh
His test on YouTube: the laptop asked to Start, the phone asked to Start and also said to tap twice, "idk which one to do, and which order". After WIRE up the card now shows three steps with the one to do lit, and names the single next move in its heading. "Start the film" is the main key only when the account has no phone; otherwise it is a quiet way out ("Start without the tap"). The tick boxes are gone: nothing on the card needs a click before the film. On the phone, Watch detected is a drawing and four words ("Pocket it. Tap twice."), Splice Watch is a quiet key and Start is a link. The phone home screen's own "WIRE up" key became "Record without the laptop", so only the laptop says WIRE up. Built as 0.3.23, waiting for his yes. Keeps [CPT-14](CPT.md) and [REC-05](REC.md).
- Just me or Splice (his words, 2026-12-21 23:29: "just give 'just me' or 'Splice' option with Just me toggled on by default"): a two-way switch on the card replaces the finder's "Who's watching?" question, which read like a second Splice prompt. Splice opens the Splice from the laptop and shows its QR and code on the card, where friends scan it off the big screen; Just me takes it back until someone has joined (`POST /api/splices/{id}/undo`). The extension's sign-in may open and undo a Splice, nothing else. The host's phone no longer offers Splice or Start on Watch detected ("why is the phone having splice and start now options if the extension is the main instruction screen"); a friend's phone keeps a Start link, since it has no laptop.
- The phone names the screen the film plays on ("The film starts in Chrome on Windows.") from the browser's own sign-in label, not "your laptop".
- Watch carries a peach W, the W of WIRE, on the phone and the film card (his ask, 23:28).
- The card used to say the film would start once the phone "settles". No recorder does that; the line is gone.
- The hold ([EXT-02](EXT.md)) now also stops a film that carries on in another video element of the page. His report that YouTube kept playing under the question was not reproduced on two films in his Chrome (`OPEN`).

### EXT-14 · The extension wears the site's surfaces `TAKEN` · 2026-12-21 · Santhosh
"The extension has this look that's completely different to the app and site." The card and the popup take [BRD-17](BRD.md), [BRD-18](BRD.md) and [BRD-20](BRD.md): ground #130102, cards #260B0C, tiles #321112 in Lights Off; the Room's own cream ground (#F5DDD2) and cream cards (#FBF2EC, #FFFDFB) in Lights On; no outlines on cards or keys, no dividing lines. The mauve surfaces (#2B1B20, #24090F) left from before BRD-17 are gone. Built as 0.3.23, waiting for his yes.
- The popup is one surface (2026-12-22 00:30, with a screenshot: "too many boxes and compartments ... taking lot of space"): the cassette shell, its screws and the tape window are gone, the Rack and Ready to WIRE are rows on the ground, "Open Scenapse" is a link. The velvet head and the WIREd card stay. Supersedes the cassette-shaped popup of 0.3.x.

### EXT-16 · The extension follows a press made elsewhere `TAKEN` · 2026-12-22 · Santhosh
Part of [APP-29](APP.md). Extension 0.3.25.
- The worker hears a pressed WIRE up on its 30 second ping, then asks every 3 seconds while the press waits. The Scenapse site in the same browser tells it at once (`content/here.js` passes "ext-start" and "ext-goto", with no data).
- "Open it in <device>" opens one tab: the service's own search for the film (`FIND` in `background.js`). Only services on the streaming list have an address.
- The film script says which film is open (`filmSeen`); the server decides whether it is the pressed film. A page that shows no name counts as the film.
- The film card with a matching press: no "WIRE up?" question, the Watch opens held, Just me or Splice reads "Already chosen", and a Splice opens its code by itself. Started from the extension alone, the card asks as before.
- Only the Scenapse server's own pages may drive `startNow` and `startGoto`.

### EXT-15 · The popup is the phone app, colour for colour `TAKEN` · 2026-12-22 · Santhosh
"The mapping of lights on to lights off is not same and exact as it is in the apps ... same look isnt followed in the extension." The popup now takes the phone app's tokens as they are: ground #130102, cards #260B0C, tiles #321112 in Lights Off; ground #FAF1EB, cards #FFFFFF, tiles #F1E2DA in Lights On. The velvet head is gone: the app's top wash runs behind the mark. Narrows [EXT-14](EXT.md) for the popup.
- Ready to WIRE is the phone's pill: 48 px, fully round, the same disc icons, opening into the same gadget list.
- Rack and Streaming are the app's chips; each Watch and the site list sit on a quiet card ("have a good container, a subtle one").
- "Phone not recording yet" is now "Phone not recording" so the pill never cuts it.

### EXT-18 · "I want to watch" in the popup, booked on the website `TAKEN` · 2026-12-22 · Santhosh
His words: "there should be a I want to watch option in the extension too right? which would redirect me to the website?" Extension 0.3.27.
- The popup shows the Room's own ticket line (red stub, cream body; velvet in Lights On) between Ready to WIRE and the Rack. While a film is WIREd it steps away.
- Enter or the arrow opens `/room.html#want=<film>`. The Room's line takes the name, opens its film list and cleans the address (`web/shared/plan.js`). With nothing typed the Room opens with the caret in its line.
- Not taken: a film search or the HOW, WHERE, WHEN, WHO steps inside the popup. One booking flow, on the website.

### EXT-28 · A player that cannot be wound back: the Watch still takes the film from its beginning `OPEN` · 2026-12-31 · Santhosh
On other services a double tap winds the film back to where play was pressed. Netflix's player breaks when a page sets its position, so there the Watch began wherever the film was. His words: "let's display an instruction in the app and in extension/pop-up that the user/host has to play from the begining - make sure the instruction is clear. dont give the why. add a why? beside which when clicked shows the why", and "make sure our app only takes the input from the begining and disregards the played". Extension 0.3.36.
- Netflix carries `norewind` in `sites.js`; the server knows the same services (`NO_REWIND` in `backend/splice_api.py`) and tells the phone and the popup with `from_start` on the current Watch.
- After Yes, once the film has run more than three seconds with no tap, the pill says "Play it from the beginning" with a Why? key and the cross. It replaces the "Ah... excuse me" lines there and does not shrink away. The film is not stopped for it.
- Why? turns the line into "Netflix won't let Scenapse rewind it" and the key into "Got it". Pressed again it is the instruction again. The reason is never shown unasked.
- A double tap that comes while the film is past its start stops the film and starts nothing: no leader, no WIREd. The Watch starts when the viewer has taken the film back to within three seconds of where it began. Nothing that played before is in the Watch (the test reads the finished Watch: seen from 0).
- Tapped before the film ran, nothing changes.
- Phones (Android and iPhone page, Watch detected screen): "Play the film from the beginning" with Why?, on a Netflix Watch only, not on a Splice friend's phone. The popup's Now card shows the same line while the Watch waits for the tap.
- My reading of "disregards the played", not confirmed by him: the Watch does not start in the middle. The phone records nothing before the Watch starts in any case.
- Not covered: nothing tried on Netflix itself. A film Netflix resumes in the middle counts from that point, and the line still says "beginning".
- Test: `tools/qa/ext-from-start.test.js` (the local site is given `norewind`), `tools/qa/app-from-start.test.js` (both phone pages).

### EXT-27 · After an ad the film waits, and a closed pill can be brought back on the film `OPEN` · 2026-12-31 · Santhosh
His first try on the Prime Video app window: "for prime, the ad starts automatically and the pill comes at the right top - I want this : When the ad finishes , or in auto play where the video starts automatically, the extension should not let the video start at all and it should start glowing with WIRE UP? at top right", and "once I close the pop-up how do I get it back? like where do I click since there is no extension tab." Extension 0.3.36.
- Cause: Prime plays the ad and the film in one video, so when the ad ends nothing starts and [EXT-25](EXT.md) had nothing to hold. The script also did not know Prime's ad.
- Other services (his words: "handle their ads too then"): Netflix has its own mark (`ads-info-container`), and every other player, the sites a viewer added too, is read for the words an ad break shows on the player: "Ad 0:23", "Ad 1 of 3", "Ad" beside a clock, "Your video will resume in", "resumes after the break". Read from the player's own box only, twice a second at most; a film called "Ad Astra" is not an ad (a count or a clock has to follow the word). A player that draws its ad label inside a closed part of the page is not read.
- A site entry may carry `ad` (marks that are on screen, with words in them, while an ad runs; Prime's ad timer) and `dy` (room for the player's own keys in its top right corner). The marks come from public ad skippers, not from a look at Prime itself.
- While an ad runs: no pill, nothing stopped. An ad is never stopped. A mark that stays up for more than six minutes is no longer believed.
- The ad ends: the film is stopped as it starts (up to about half a second runs), in the same video or in a new one, and the pill comes. Once per question, as in EXT-25: No lets it go, his own press on play plays it.
- The stopped moment (his yes to the coordinator's offer): the film is dimmed a little and the pill is a quarter larger and pulses, so a still frame does not read as a player that hung. Both go when the film plays. His "glowing" wins over the no glow rule here, for this one moment.
- While the film plays (his words: "it will shrink to logo only when the film is playing"): after two seconds the unanswered pill shrinks, in one move, to the cassette mark alone, and with the pointer still it dims to half. The velvet shrinks with it to the cassette's own shape, nothing around it (his words: "the pill's velvet color shrinks to fill the logo only and not flow outside"; "actually shrink like that not just abrupt"). The mark that brings a closed pill back has the same shape. It used to wait eight seconds and vanish. Pointing at it opens it. A WIREd film is unchanged.
- The way back: after No, the cross or the goodbye line, a cassette mark stays for that film on the same corner. It is not on screen while nothing moves; it shows when the pointer moves, and one press brings "WIRE up?" back without stopping the film. It goes with its film.
- Only the film's start waits: an ad break in the middle of a film he is watching (the video has played three seconds outside ads) ends and the film goes on.
- Not covered: nothing was tried on Prime itself. If Prime shows another ad mark, the film is not held after the ad and the pill behaves as in 0.3.35. Other services have no `ad` marks yet (YouTube keeps its own).
- Test: `tools/qa/ext-ad.test.js` (the local site wears Prime's and Netflix's marks: ad and film in one video, ad in a video of its own, four players known only by their words, a film called Ad Astra, an ad break in the middle, the stopped look, the playing look, the way back, the way back in full screen).

### EXT-26 · A player in a frame is allowed from the pill, never from the popup `OPEN` · 2026-12-31 · Santhosh
On the site he had added, in Brave, the pill never came. His popup picture gave the cause: the film plays in a frame from another address (vidy.st) that was never allowed. The "!" on the icon and the small line in the popup ([EXT-24](EXT.md)) were both missed. His words: "you need to make it obvious, and also no one should open an extension to click it, it should automatically be triggered when the website loads - after they press WIRE up ?" Extension 0.3.35. Built, waiting for his word.
- On a site the viewer added, a film page whose player sits in a frame not allowed yet gets the usual "WIRE up?" pill on the page itself, on that frame's corner. No separate question.
- Yes is the viewer's own click, so Chrome's question for that one address follows at once (the worker asks before it awaits anything, or the click no longer counts). Allowed, the address is kept on the site's entry, the film script goes into the frame, and the Yes carries on there: the Watch opens with no second Yes. The carried Yes is used once and lasts two minutes.
- Refused, the pill reads "The player isn't allowed" with Try again and No. No stands for that address on that page.
- A player two frames deep is reported by the frame above it and asked for by the page on top, one address at a time. A frame with no address of its own (srcdoc, about:blank, blob:) counts as its page's.
- A new server on such a site is usually a new player address, so it asks once more. Chosen by the coordinator from three options, his word pending: ask per player address. Rejected for now: one question for all websites ("Read and change all your data on all websites"), at adding or as an Always key. It can be added if the repeated question annoys him.
- The popup keeps a fallback: the ask is a button, "Allow the player, <address>", and the site's row reads "Needs one more OK for its player" instead of "Asks when a film starts".
- Not covered: a refusal of Chrome's question was not pressed in a real browser (the test browser cannot answer it). Not tried on a real film site.
- Test: `tools/qa/ext-poster.test.js` (frame not allowed, allowed, two deep, srcdoc, the carried Yes), `tools/qa/ext-add-site.test.js` (the popup button and row).

### EXT-25 · The pill comes before the film: a film that starts by itself waits for it `OPEN` · 2026-12-31 · Santhosh
His first real film with the pill: "I want the first WIRE Up? pill to appear before it even start playing - like exactly what the main extension pop-up does (the timing) - why does it appear after the video has started". Then, asked whether such a film may be held: "the video shouldn't start automatically for websites where it starts, and for videos that need manual play press button - it should sit at the top right corner of the video frame." This takes back "the film is never stopped to ask" ([EXT-23](EXT.md)) for films that start without him. Extension 0.3.35. Built, waiting for his word.
- A film that waits for play: the pill is on its top right corner before the press, and the press plays it. Nothing is held.
- A film that starts with no press of his while the pill is unanswered, or that starts before any pill is up (it plays as the page opens, the site moves to the next film without a reload, the player is only made on the press of play): held at the frame it started on, the pill up. Once per question: a second start plays.
- Yes keeps it waiting for the phone's double tap, as the old card did; No, the cross and "Bye" let it go and it plays on; his own press on play (a press or a key within 1.2 s before the film starts) plays it and the pill stays. A press on the page around a player in a frame counts: the top page tells the tab's frames (`touch`).
- Never held: a film already running when the extension arrives more than 10 s into the page (switched on or signed in mid-film), an ad, a preview, a film first seen running more than 15 s ago.
- Why it came late, measured on local pages: the film script was registered to load once the page had finished loading, then waited 1.2 to 2 s for its first look. On a page still loading its own scripts the pill came 2.6 s into the film; 0.25 s on a light page. Now the script loads at the start of the page and looks the moment it knows its site: 0.00 to 0.02 s, and the film is still.
- Rejected: only making the pill faster and letting the film run (his words above); holding every film on every play (a film that waits for play is his to start).
- `OPEN` Not tried on a real streaming site. A player that restarts itself against a pause is paused again every 250 ms, as under the old card. Whether Yes should let the film run instead of waiting for the tap is his to say.
- Test: `tools/qa/ext-early.test.js` (real Chromium, local pages for each case; how far the film had run when the pill showed is measured in the page every frame).

### EXT-24 · The pill is there when the film's page is, before the film has loaded `OPEN` · 2026-12-30 · Santhosh
On a site he had added, in Brave, nothing asked. His pictures showed two things: a film playing muted, and a poster screen reading 0:00 / 0:00 with play not pressed. His words: "but shouldn't the button be there just when the page loads with the movie?" Extension 0.3.34. Built, waiting for his word.
- On a site the viewer added, a page with one large player that has no length yet gets the pill ([EXT-23](EXT.md)). The page must not be the site's front door and must have a name of its own; a small player, or a page with a loaded video, is judged by the old rules.
- The film that loads takes over the pill and a Yes already given: one Watch, asked once. A No before play stands for the film that loads. A clip shorter than "Ask for videos longer than" makes an unanswered pill leave.
- A muted video on a site without film ids was always taken for a preview. Now only when it is a loop or shorter than 20 minutes: a muted film is a film.
- A player in a frame from an address not allowed yet cannot be read. The Scenapse icon gets a "!" on that tab and the popup offers "Allow this page's player" ([EXT-19](EXT.md)); allowing takes the mark off.
- Rejected: checking the page's name against the catalogue before showing the pill. That lookup starts the film's reading on the server for any name, so every page of an added site would cost a reading. The page's shape decides instead.
- Not covered: a player that creates its video only when play is pressed gets the pill at play. Not tried on a real film site.
- Test: `tools/qa/ext-poster.test.js` (real Chromium, local server; the muted two hour film is five minutes stated as two hours through MediaSource).

### EXT-23 · WIRE up is a pill on the film, and the film is never stopped to ask `TAKEN` · 2026-12-30 · Santhosh
Since 2026-12-31 a film that starts by itself is held for the pill: [EXT-25](EXT.md).
"How do we make the extension pop before a watch less disturbing, like is there a way we can make it appear on the video screen ... as a small nudge?" The card that paused the film and sat over it ([EXT-02](#ext-02--hold-the-film-and-ask-dont-auto-start-taken--2026-12-06--santhosh)) is replaced by a small velvet pill, shaped over ten passes of a clickable mockup the same evening. Extension 0.3.33.
- The pill (the cassette mark and "WIRE up?") sits on the film's own top right corner, wherever the player is on the page, from the moment the page has a film: before play is pressed. Nothing is held. Play plays.
- Pointed at (a tap on a touch screen) it widens: a Yes / No switch, the Splice key, and a diagonal arrow that opens the whole card in the same corner. The card's cross folds it back into the pill.
- Left unanswered for 8 s of film it shrinks to the mark and steps away until the pointer moves.
- No closes it with a line from a film ("I'll be back.", "Tomorrow is another day.", "I'll be right here.", "So long, partner."), then it is gone for this film in this tab.
- Yes opens the Watch and the pill reads "Pocket your phone, tap it twice". If the film is then played with no tap it speaks up once: "Ah... excuse me", "You're starting without me", "You haven't WIREd yet", and after that it is only the mark with a badge on its corner, which stays; pointing at it brings back the words and the cross. The cross then says "So close, yet so far. Bye." and the Watch is called off.
- The phone's double tap: the film goes back to where play was pressed, the 3, 2, 1 leader counts in, and the pill becomes the WIREd chip in the same corner. Not on Netflix, whose player breaks when its clock is set from outside: there the film carries on from where it is.
- "Double tapping automatically make the video into full screen and starts the watch." A page may only ask for full screen from a click in it, and the tap is on the phone. So the background puts the browser window in full screen (`chrome.windows.update`, no new permission) and the film script makes the player fill it, unless it already does (Netflix, Prime Video, Disney+). Esc, the browser's own full screen key or the end of the Watch put the player back. `OPEN` The fill is proven on a test page only: each real site's player needs a look.
- Splice: the Splice key opens the card with the code. Under it sits one tracker, his ask after the first build ("show the tap status better ... everyone can tap anytime first, and once done, the Host taps it - like a good tracker visually - consistent across the extension and apps"): a box "Friends, any order" with a disc a friend that lights with a tick when they tap, an arrow, then a box "Host, last" with the host's disc, which pulses once every friend is in. The card's headline follows it: "Friends tap first" for the host until every friend has tapped, then "Pocket your phone, tap it twice"; the host's phone says the same. One line under it says where things stand ("1 of 2 tapped. You tap last", then "Everyone's in. Your double tap starts the film"; a friend reads the host's first name there, "... taps last" and "Waiting for ...'s tap", as the live Splice screens already name the people in it to each other) ([BE-24](BE.md)). Folded, the pill carries the same line with a dot a friend and the host's dot, and says a friend's name for a moment when they join or tap. The phones draw the same tracker with the same words from the same answer (`tracker`, `trackLine`, the same code in `film.js` and both `app-record.html`).
- "Continue WIREing?" ([EXT-22](#ext-22--continue-wireing-on-a-film-that-was-left-unfinished-taken--2026-12-30--santhosh)) and an unfinished account keep their own cards; the Continue card still holds the film.
- `OPEN` A tap on the phone before Yes does nothing: there is no Watch for it to join yet. A film that starts by itself has no "before play": the pill comes with its first frames.

### EXT-22 · "Continue WIREing?" on a film that was left unfinished `TAKEN` · 2026-12-30 · Santhosh
"It should ask 'Continue WIREing?' with a small hint on the scene I left off, like Recap: ....." When a film starts playing and the server knows an unfinished Watch of it ([BE-23](BE.md)), the card asks that in place of "You wanna WIRE up?". His second pass the same day: "at the top right corner ... in a simple and short way, and remove not now, just have a cross", and "just a recap which on hover expands and shows the previous scene, never the current scene". So it is a small card in the film's top right corner (344 wide): the poster, "Continue WIREing?", "Left at 47 min, yesterday", Yes, the word Recap, an arrow and a cross. Pointing at Recap (or pressing it) unfolds one line on the scene before the one the film stopped in. The cross is the no. The arrow opens the whole card in the same corner, with Continue and a quiet "Start a new Watch". There is no "Not now".
- Continue goes on as WIRE up does (pocket the phone, tap twice, the leader), into the Watch that was left. Start a new Watch opens another and leaves the old one as it was.
- The question is asked again when the film is known by its entry or its real name (Netflix names its page late). A press of WIRE up or Continue made on the website waits for that answer first, so it can never open a second Watch for a film that has one waiting.
- Continue on a Rack cassette ([APP-53](APP.md)) opens the film's own page, kept on the server, not the service's search.
- "It should just resume": when the site starts the film from the top instead of where it was left, Yes moves it to the minute the Watch stopped at. Only that case (the film is in its first two minutes and the place is over 90 s ahead): a film the site or the viewer already put somewhere is left alone. Netflix is never moved, its player breaks when a page sets the film's position; a film that cannot be moved there is left alone. Not tried on the real services.
- An older server answers nothing and the card asks the usual question. Extension 0.3.31.
- `OPEN` The film is held while the corner card is up. The WIRE up pill ([EXT-23](#ext-23--wire-up-is-a-pill-on-the-film-and-the-film-is-never-stopped-to-ask-taken--2026-12-30--santhosh)) shares its corner and never holds the film; this question may follow it and ask over a playing film.
### EXT-21 · A Watch ended on the phone stands on the laptop `TAKEN` · 2026-12-30 · Santhosh
Part of [BE-22](BE.md). Extension 0.3.30.
- The laptop hears the phone's end on its next film event (within 15 s while the film plays) or its ping (within 30 s paused). The WIREd mark goes by itself and the film plays on.
- The film is not asked about again in that tab, as after Stop here. Before, any Watch that was over cleared that memory ([EXT-17](EXT.md)), so the card would have paused the film to ask at the moment the viewer had just said stop. After a reload or in a new tab the film is asked about as usual.
- A Watch the server ended (replaced, or past carrying on) is offered again as before. An older server without `ended_by` gets the old behaviour.
- Test: `tools/qa/ext-phone-end.test.js`, a real Chromium and a local server, film playing and film paused.

### EXT-17 · The extension keeps its Watch through a sleep, and lets go when it is over `TAKEN` · 2026-12-22 · Santhosh
Part of [BE-17](BE.md). Extension 0.3.26.
- Before, the first check-in after waking saw no open Watch and forgot it, and the outbox dropped every refused event, while the chip on the film still said it was WIREing. Now the worker asks what became of its Watch (`held_watch` on the ping): if the server only closed it for silence it keeps following (badge "II"), and the next film event opens it again.
- A refused film event (409) now means the Watch is over for good: the worker forgets it and tells the film tab, the chip goes, and the film may be offered again. The chip never sits on a Watch that takes nothing more.
- An older server without `held_watch` gets the old behaviour.

### EXT-19 · Add a site by its link: every film there, or just this page `OPEN` · 2026-12-30 · Santhosh
His words: "there should be add a site for the streaming list in the Extension where users can add a link and it will detect it in the future - if it detects its for a particular movie or page it should ask if it should detect other movies started in the site 'x' or just this." Extension 0.3.28. Built, waiting for his yes on the look.
- Streaming opens on a field, "Paste a link to add a site", above the list. A link to a site's front door adds the whole site. A link to one page asks with two options: "Every film on this site" or "Just this page".
- Just this page registers the film script for that one address (and its www twin), so the rest of the site never loads it ([EXT-01](EXT.md)). The worker answers only while the tab is on that page; tracking and start-time words in a link do not count. Its row reads "Only /path".
- The line for the open tab's site ("Add <site>, open in this tab") puts that tab's link through the same steps. Before, it always switched on the whole site.
- Every film on a site that already has single pages replaces them. Switching one page off keeps the site permission while another page of that site is on.
- Sites the viewer added stand first in the list, newest on top. Shared hosting still gets one host only. Chrome's permission question still comes from the viewer's own press.
- A site that changes films without a reload ("oh how to solve this?", 18:15): the worker watches the address of tabs on allowed sites and puts the film script in when it becomes the added page; the script asks again on every address change and sleeps once the tab has left the page.
- A player in a frame from another host: added from the open tab, the popup reads the largest frame's host on that page and Chrome's one question covers the page and that host. Added by a pasted link, the popup offers "Allow this page's player, <host>" the first time the page is open. The frame's script wakes only while the tab is on the added site or page.
- Edge cases closed after "any edge cases we missed?" (18:34): of the words after "?" only those that name a film count (v, id, episode and the like), so a session token never breaks the match; a film kept after "#" (`/#/film/9`) is one page; such pages, and pages at the site's root, get no registration and are put in by the tab watcher, so the script never loads on the rest of the site; a short link says "Short link. Open it, then add it from its tab", and youtu.be is read as its YouTube film.
- After "fix those too" (19:11), extension 0.3.32. A link to an episode (a season or episode step in its path) gets a third option, "Just this show": every episode under the show's path, one entry, its row reading "Every episode under /path". The player check looks inside the frames already allowed, so a player two frames deep is offered one level at a time, and it picks the frame that behaves like a player (full screen or autoplay allowed, named like a player) over a larger advert.
- Still not covered: a frame player the viewer never opens the popup on. Not tried on a real film site yet.
- Test: `tools/qa/ext-add-site.test.js`.

### EXT-20 · The streaming list follows the account `OPEN` · 2026-12-30 · Santhosh
He asked "does the extension keep the memory between browsers?" It did not: the list lived in each browser. Offered that it follow the account, with one tap per site in each new browser; his answer, 18:43: "yes". Extension 0.3.28, server part [BE-21](BE.md). Built, waiting for his yes on the look.
- Switching a site on or off, adding one, and "Ask for videos longer than" are sent to the account one change at a time. Another browser picks them up when its popup opens, at start, at sign-in and every five minutes.
- Chrome's permission belongs to each browser and cannot be carried. A site that is on in the account stands in the other browser's list, off, reading "On your account. Tap to switch on"; the tap is Chrome's own question. A site that browser was already allowed switches on by itself.
- Off in one browser is off in all of them: the list is one list.
- A browser that already had sites adds them to the account at its first look; nothing is lost on either side. Signed out, a browser keeps its own list and sends nothing.
- What arrives from the account is checked again in the extension before any use (`cleanSite` in `sites.js`): only the shape the extension writes, never every website, never a whole shared host, a page's registration only on its own host and path ([EXT-01](EXT.md)).
- A server without the list (older) changes nothing: the browser keeps its own.
- A change made with no connection waits in the browser and is sent first at the next look, so a site switched off offline does not come back from the account (0.3.32). A change the server refuses is dropped, not retried.
- Two browsers changing the same site in the same moment: the later change stands and both settle on it. Left so on purpose.
- Rejected: Chrome's own sync storage. It follows the Google profile, not the Scenapse account, and does not reach Edge, Brave or Arc.
- Test: `tools/qa/ext-account-list.test.js` (two browsers against a local server).
