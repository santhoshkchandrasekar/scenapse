# APP · Entry, Room, House and Booth

The signed-in product: how people get in, and what each tab holds. The cassette itself is in [CAS](CAS.md); shell, navigation and sizes in [UI](UI.md).

Status words: `TAKEN` decided and in force · `RULE` standing constraint · `REJECTED` deliberately not done · `SUPERSEDED` replaced (see link) · `PARKED` maybe later · `OPEN` waiting on a decision · `LESSON` learned the hard way.

## Getting in

### APP-01 · Sign in is a ticket; sign-up is the Ticket counter `TAKEN` · 2026-11-28 · Santhosh
Sign in: a ticket-shaped overlay ("simple, not SVG-like or AI-like") with ViewerName or email, password, and "Forgot password?". Create an account: You, then Your taste (skippable), then Your gadgets (each ticked and stamped "Ready to WIRE" once detected), then Your history (optional). One bright headline per step, the rest muted, one fixed panel size.
- Sign-in never lives in an address (per-tab session storage). The only sign-in link is the app's one-time 5-minute code.
- Superseded: a curtain and "Welcome viewer, let's get WIREd up" on first entry; now a brief welcome banner.

### APP-02 · Film history import `TAKEN` · 2026-12-08 23:19, shipped 2026-12-09 · Santhosh
Export files are read on the device; only film lines reach the account (title, year, kind, date, rating, like, review, source id). Letterboxd ZIP or CSVs, IMDb ratings CSV, Netflix viewing CSV (trailers and plays under 15 minutes left out; episodes fold into the show). Watchlists left out. Trakt shows "Coming soon" (it needs an app key). Export and account erase cover history. Never read by AI ([BE-08](BE.md)).
- Shown as "Seen before": a row in Your Room, a chip ("27 films and series") that expands into film chips; imported reviews are marked Spoken; explanations behind an "i".
- Rejected: "Coming soon" or hiding the step; a separate shelf ("they read too AI").

### APP-03 · App welcome screen `TAKEN` · 2026-12-07 · Santhosh
The apps' first screen (the website never shows it), delivered through the live bundle: Sign in, Create account, What is Scenapse. Headline "WIRE your / Unspoken & Spoken" in the landing's headline face; no sub line. Create account opens the website's own create-account window inside the app. Background: his copper reel art, animated; reels only fly, slowly, always fully opaque, tinted velvet; wordmark above a smaller cassette; smooth velvet. Asks once per device: "Tell me when a REelVIEW is ready?".
- Rejected: a coded line-art moving background; reels merging into film reels; curtain folds ("curtainish").
- `LESSON` Thin hand-coded illustration reads cheap. Animate his own art instead.

### APP-04 · Sneak Peek `TAKEN` · 2026-12-08 · Santhosh
His name for the tourist mode: a read-only tour of Room, House and Booth with no account and zero API calls. Entries: a key on the landing bar (desktop), the ticket stub "Just looking? Sneak Peek", the app welcome screen. Blocked actions explain themselves ("Create an account to ..."). Booth sample chips still answer. Off once signed in.

### APP-05 · Samples never pose as yours `RULE` · 2026-12-08 · Santhosh
A signed-in viewer never sees samples as their own, and samples never name a real person (the sample gadget is "Your laptop"). "I don't want users to see empty places in the app": signed-in accounts get samples back, each with a Sample mark, each leaving once their own data fills that spot (Rack: one sample cassette; House: three sample Splices; Booth: every sample). The signed-out preview shows no "Sample" word. Sample numbers agree across pages.
- Replaced in part by [APP-38](#app-38--a-signed-in-viewers-pages-open-clean-a-sample-shows-only-when-asked-for-taken--2026-12-22--santhosh) (2026-12-22): the samples no longer stand in a signed-in viewer's pages by default. Still the rule: a sample never poses as yours and always carries its Sample mark.
- Superseded: empty pages for signed-in viewers.

### APP-06 · Profile `TAKEN` · 2026-12-08
A drawer on desktop (tap your initial), a bottom sheet on phones: photo; name and ViewerName (free to change in the first 30 minutes, then once per 30 days); email change (link to the new address, notice to the old); sign-ins with per-device sign out; taste and where you watch; REelVIEW alerts; account links; "Open Scenapse on the web" (apps only); Sign out. "Send it to my laptop" emails the extension link (3 per hour).

### APP-38 · A signed-in viewer's pages open clean; a sample shows only when asked for `TAKEN` · 2026-12-22 · Santhosh
"I want the user to have a completely clean page on opening. Only real grounded one should appear." A toggle in the i, "Show samples", brings the samples back; "if not clicked it's empty with a placeholder". World's View "is common and doesn't depend on user's data so it's okay".
- One switch per part, kept on the device: Rack, Splices, CritAIque (with saved CritAIsism), Mixtapes, Before you watch. "See a sample" on the empty place, "Show samples" in that part's i, and a shown sample carries its Sample mark with "Hide sample" (phones: a "Sample" key with a cross).
- Each empty part is its own object, blank, and says what fills it: the Rack an empty shelf of cassette slots, Splices the Splice card with 0 Syncs and empty seats, CritAIque unwritten saved-answer cards, Mixtapes the app's own tape with a blank label ("Needs two Watches"), Before you watch a poster with a pencil reel ("Needs three Watches"). The two numbers are the server's own.
- A part is in this state only while a sample would otherwise stand there; a viewer's own cassette, Splice or first Watch takes it out for good. World's View stays for everyone, marked Sample. "Seen before: 8 films" is gone for a signed-in viewer. Signed out, every page is the sample as before (`web/shared/clean.js`).
- Replaces the "signed-in accounts get samples back" half of [APP-05](#app-05--samples-never-pose-as-yours-rule--2026-12-08--santhosh): a sample line stood above his Rack as if it were his ([APP-34](#app-34--the-line-above-the-rack-is-grounded-or-absent-taken--2026-12-22--santhosh)).
- Seq 164, from his phone: a blank card always ends whole inside its part, at any text size (the Splice card's reel shrinks, then gives way; the Booth's blank cards follow its fitting steps). The question ideas under "Ask your Rack" stay ("I dont see any suggestions"): they name no film; asking one before a first Watch says "Needs your first Watch" and never answers. Each "See a sample" fills its own part in place, also on a device whose sample answers were removed.
- Rejected: one placeholder card repeated in every part ("the placeholders are so bad. They look the same everywhere").
- Seq 167: the blank Splice card wears velvet into ember (#42101B into #3B1611, the shade of [BRD-19](BRD.md)); Lights On, peach (#F4CDBC into #F7DDD0). "Can u give the splice place holder a better color? But something that the app already uses!"; his pick of three. The Sample key beside CritAIque always keeps its cross ("there is no cross near Sample for the CritAIque"): it tightens first and gives up its word, never the cross.

## The tabs

### APP-07 · What each tab means `TAKEN` · 2026-12-05 15:48 · Santhosh
Room = the personal, private space. House = the hub where the world comes. Booth = connects both and gives what the viewer cannot see or know alone. All tabs are one product. No curtain on any tab; each tab's top section has its own prop as background ("the top section in each tab is the driver"): Room, his velvet lamp (on and off; a hanging pendant on phones); House, his couch photo with people in front, heads on top; World's View, his full-theatre photo; Booth, his velvet projector. Phones show an audience silhouette instead of the couch.
- Superseded: the Room layout locked at v51 (2026-11-28); then "the Room has nothing unique" (2026-12-02).

### APP-25 · In the phone apps the House and the Booth are split screens `TAKEN` · 2026-12-22 · Santhosh
His words: "only for the apps to make it neat and steady and also discoverable"; "they should be minimized versions". Nothing scrolls as a page; each part shows a small view of itself and opens in a window of its own.
- House: Splices on top (the player card with its tabs, title, cast, whole reel and one line), World's View below (a shelf of films to swipe). Tapping either opens it full screen with a back arrow in the title row. He turned down a separate row for the arrow.
- Booth: the CritAIque title and the ask box, then Saved CritAIsism two cards at a time. Below, one switch for Mixtapes and Before you watch: two cassettes or three posters across, each whole.
- Suggestions are not on the page: they drop from the box on a tap and narrow as you type. Any ask (typed, picked or spoken) opens the answer in its window.
- No Rack, Splices and World switch in the Booth ("we dont need the tab ... at all"). A signed-in ask already reads the Rack only.
- His rules for it: the same background as the Room and the House; every container the one card colour, the answer card included; the lit part of a switch is velvet, never black or white; nothing runs off an edge; the three titles are one size; the Splice reel is never cut.
- The Mixtapes switch is a compact pill with a count ("3 tapes") because two equal halves sat over the two cassettes and read as their headings.
- Found on his phone the day it went live (2026-12-22, seq 152). The words in the pill sat high and to the right: the heading they are copied from brought a margin under it, and its icon holder kept a gap after the icon was hidden. They sit in the middle now. The count took the New tape slot for a tape. A square showed behind the ask bar's round corner: the projector light of a card that phones do not draw; it is off wherever that card is. And an ask "does nothing, it just loads": a real ask is answered by the server and can take a while, and the wait was an empty card. The wait now says what is happening in words ("Tracing to your cassettes", then "Going through your Rack", then that the answer waits if you leave). The sample answer keeps its outline. The test walk now checks all four.
- On in the installed apps. A phone browser keeps the scrolling pages; `?split=1` on the address tries it there.
- Nothing is ever cut, on any phone. Each screen measures itself on the phone (`fit` in `shared/app-split.js`) and gives up its least important parts one step at a time until all of it shows. House: the line under the reel goes to one line, the headings sit closer, the line goes, the date goes; the reel never drops under a readable height. Booth: the gaps close, the posters go four across, the saved cards lose their film row, then their second line; the switch row loses its two small pictures, then the count.
- The couch closes the Splice window on every phone: the viewers on their couch at the end of the card, heads over its lower edge, never over words. His ask was the couch under the Splice in both views; built, then taken out of the small view the same morning ("do you think the couch adds value", then "yes do it"): with no scroll there it cost the reel half its height and the line under it a line, it only showed on some phones, and the avatars already say who watched.
- The small Splice card leads with the count ("3 Syncs 2 Asyncs"), not the film name: the tab right above it already names the film and the date, and the name twice read as a mistake (Santhosh, 2026-12-22, "lets go with count"). The viewers sit at the right with the place under them, the pair centred on the count (his layout). The film name and the date are back in the window. A Splice with no Syncs and no Asyncs keeps the film name.
- A viewer's own Splices: once a first Splice Watch is finished the samples step aside (shared/live-own.js) and the Splices part is the viewer's list, each row opening its SpliceCast. In the split the list scrolls inside its part, so no row is cut. The Sample mark's i says so, in his words: "these samples disappear once you have finished your first splice". Since seq 151 the viewer's own Splices wear the card ([APP-28](#app-28--a-viewers-own-splices-wear-the-splice-card-taken--2026-12-22--santhosh)); the plain list is only what a page without the card falls back to.
- Small phones (about 360 by 640, or an iPhone SE with Display Zoom): his words, "make the splice shrink to just the tabs with just the users avatar shown, nothing else for splice". The Splice is its strip of tabs and the viewers' circles; the card, the reel and the line are one tap away in the window. In the Booth the saved question is one line and the small line under each cassette and poster goes. Rejected: scrolling pages on those phones ("wait why? why scrolling?"); a shorter World card instead. A long film title ends in an ellipsis in the small view and shows whole in the window. On a tall phone the spare room goes between the parts.
- A screen too short even for the small phone steps keeps the scrolling pages (a small phone at a much larger text size). It is a safety net, measured and not listed, so an unusual screen gets the same care.
- While the keyboard is up nothing is measured again (on Android the keyboard makes the screen short for a moment). The suggestions are as tall as the room above the keyboard and scroll; the tab bar steps aside so it cannot ride up over them.
- Tests: `tools/qa/app-split.test.js` walks every screen on 13 phone sizes for each app and measures each text and control (cut, covered, off an edge); `tools/qa/app-split-webkit.py` repeats the walk on WebKit, the iPhone's engine.
- Rejected: World's View above Splices, its own tab, or a shelf in the Room (Splices "also need to be shown primarily"); a velvet panel and a raised sheet for the Booth; suggestion chips on the page; equal half-width tabs.

### APP-26 · The phone's Back closes what is open, then goes to the Room `TAKEN` · 2026-12-22 · Santhosh
His words: "shouldn't it go back when a opened window is there, and in other cases it should just go to Room tab". Before, Back closed the Android app from any screen.
- Order: what is open closes, the topmost first (the suggestions, then a sheet, menu or dialog, then a window); otherwise the House or the Booth goes to the Room; on the Room with nothing open the app leaves, as any app does.
- The Cassette page answers too: Back takes the way back that page shows.
- The screens answer through `window.ScenapseBack` (shared/tabs.js, cassette.html) and the Android app asks it before leaving. The Android half needs a new app build; screens that do not answer keep the old behaviour.

### APP-35 · The three dots leave the tab line; the viewer's avatar is the key `TAKEN` · 2026-12-22 · Santhosh
"I dont quite like that the 3 dots are part of the tab line, need to move elsewhere." On phones (the apps and a phone browser) the key that opens House lights, Signed in and Open Scenapse on the web is the viewer's avatar at the top right, beside Ready to WIRE, on Room, House and Booth. The tab bar holds the three tabs only and takes the full width.
- The tab bar is solid in both lights ("make it solid"): #321112 in Lights Off, velvet in Lights On, no blur. The page showed faintly through it.
- The avatar is a bare velvet disc (#7A1422) with the viewer's letter, the same in both lights, the same height as the Ready to WIRE bar, with nothing round it ("no need to have that whitish thick border", "why is there a thick border in the lights off?", "the diameter of the avatar should be the same as the pill").
- The Room's pendant hangs from the middle of the avatar ("make the lamp hang right in the middle of the avatar").
- The words in Ready to WIRE are never cut and the three gadget icons stay ("I dont like that words are getting hidden", "im sure you can put icons in that space"): beside the avatar the icons sit closer and a touch smaller. Only a status too long even then sends the icons away. Phones 370 px wide and under never showed the icons.
- The same sheet as before drops from the avatar. It scrolls away with the Room's head, as Ready to WIRE does; the Room keeps the lamp and Your things within reach.
- The Cassette page has no Ready to WIRE bar and keeps its three dots at the foot.
- Rejected: the three rows inside the Ready to WIRE panel (no new key, but lights and the account hide behind a chevron that reads as gadgets only); shrinking or removing the bar's words.
- Test: `tools/qa/app-avatar.test.js`.

### APP-39 · Each page has a line that rides the phone tab bar and travels with the lit pill `TAKEN` · 2026-12-22 · Santhosh
His lines: Room "Your Space and Films", House "Couch and Cinema", Booth "Review your REelVIEWs". "How about we show this above the bottom tab", and "I want the lines and the pill to move along with the tab highlighter. And when moving to the edges the lines pills should fill the edges and stop there."
- A small tab in the bar's own colour rises above the bar: flush with the bar's left edge in the Room, centred in the House, flush right in the Booth. It slides with the white pill when the tab changes, and the pill glides too ("actual move to the tabs and not teleport"); the new tab's word arrives with the pill.
- "It should be buttery smooth": movement is transform only and starts in the same frame as the tab change (`web/shared/tabline.js`).
- The tab bar sits lower ("push the tab little down, there is space"): 4 px above the safe area, was 12. The line fades once the page scrolls and returns at the top.
- Laptops (seq 164): "for laptop, center it all the time". The line hangs under the top bar in the bar's colour, always under the middle of the tabs; only the pill travels.
- The line's position notes must never count as a change to the page behind: in seq 163 they did, and every tab change to or from the Room reloaded it ("loads it with time instead of smooth movement"). His bar for every move: "like how it happens between House and Booth".
- Rejected: the line above each page's first heading; a line that stays at one side without moving ("not in the middle when they are in the room and booth"); the line written inside the lit pill ("this is not what I meant").

### APP-40 · Headings start where their cards start, on every phone page `TAKEN` · 2026-12-23 · Santhosh
He picked "All headings at the card edge", then: "Should be for all the pages" and "Make sure nothing breaks and you test it across all sizes".
- On phones every heading on the Room, the House and the Booth begins on the same left line as the page's cards (16). This replaces the 32 line for headings in APP-36; marks and words inside a card keep their lines.
- The page lines above the tab bar (APP-39) are not headings and stay where they are.
- Test: `tools/qa/heading-edge.test.js` (six phone sizes, both lights).

### APP-41 · One set of gaps under headings, on every phone page `TAKEN` · 2026-12-23 · Santhosh
"Make sure the space betweeb headers and components, and between two components is consistent acorss pages and everywhere."
- A page's title row (48 tall) sits 2 above its first part on the Room, the House and the Booth; a section heading sits 8 above its part; parts sit 8 apart.
- What was off: CritAIque sat 8 above its ask bar (the form's own top margin showed through), Saved had 10 and 6 on short phones, World's View dropped to 4 on short phones, and Your things sat 8 lower than the Rack because its row was as tall as the See all key.
- A fit step (APP-25) may take room from the space between sections, never from under a heading.
- Test: `tools/qa/heading-gap.test.js` (six phone sizes).

### APP-42 · Windows keep the pages' gaps, on phones `TAKEN` · 2026-12-23 · Santhosh
"Match it" (the ticket window's first card sat 18 under its heading while its cards sat 10 apart), after "consistent acorss pages and everywhere".
- In the ticket window, the WIRE up window, Profile and Notifications: a heading sits 8 above its part, parts sit 8 apart, and a new group starts 24 down.
- What was off: the ticket window used 16, 18 and 24 under headings, 10 between cards and 16 to 22 between groups; the WIRE up window 14; Profile 10 and 28; Notifications 20, with headings 4 in from the cards.
- Left alone: rows and fields inside one card, the laptop windows, and the account and legal pages (reading pages with their own 16 and 40).
- Rules sit at the end of `web/shared/app-phone.css`. Test: `tools/qa/window-gap.test.js` (three phone sizes).

### APP-43 · Your things leaves the Room `TAKEN` · 2026-12-24 · Santhosh
His words: "we need to move 'Your things out of the Room' into either Ready to wire or the avatar or somewhere better", then "What about other things in the 'See all'?". He saw it as a mockup on a phone and a laptop: "Looks good, ship it".
- The Room has no Your things, on phones and laptops, signed in or not. It ends at the Rack.
- Gadgets live in Ready to WIRE: the extension, the phone app, the smartwatch and a fourth row, Earbuds. A gadget that pairs through the phone has a quiet "Pair" key, which says "Pairs through the phone app". The phone bar's face keeps its three icons ([APP-35](#app-35--the-three-dots-leave-the-tab-line-the-viewers-avatar-is-the-key-taken--2026-12-22--santhosh)).
- The avatar is the way in to the rest. It wears a red count of new notifications on its top right corner, with nothing round the avatar. A phone's avatar sheet has two rows, Notifications ("2 new" or "Nothing new") and Profile ("Taste, where, seen before"); a laptop's avatar opens a small menu with the same two.
- The notification list is one thing and the notification settings another: the list opens from the avatar, the settings stay in Profile as "Notification settings" ([APP-21](#app-21--notifications-one-page-one-switch-per-kind-taken--2026-12-19--santhosh)).
- Profile opens on Taste, Where you watch and Seen before, ahead of the name. Seen before shows a count and a filled "Bring your films" key, then "See all".
- Replaces the tiles of [APP-10](#app-10--your-things-and-ready-to-wire-taken--2026-11-28-and-2026-12-06--santhosh) and, in [APP-31](#app-31--notifications-in-your-things-with-a-signal-taken--2026-12-22--santhosh), the row in Your things and the red dot on the Room tab. The list itself is unchanged.
- Changed on the way: a smartwatch that is not paired read "Not paired"; it has the same Pair key as the earbuds. The phone sheet's row no longer repeats the viewer's name, which Profile shows.
- Left alone: the Cassette page's own keys. Rejected: the gadget rows inside the avatar sheet (the sheet would hold two lists of devices).
- Seq 193: between a phone and a laptop (641 to 860 wide) the bar is the laptop's bar, so the avatar gets the laptop's menu and count there. Seq 189 gave those widths the phone sheet's rows, which spilled into the bar as loose words and squeezed the avatar.
- `web/shared/hub.js`, `profile.js`, `appbar.js`, `live-setup.js`, `app-phone.js`. Test: `tools/qa/things-move.test.js` (three phones, three tablet widths, two laptops, both lights).

## Room

### APP-08 · The Room opens on the Rack `TAKEN` · 2026-11-28 · Santhosh
No Home page and no border: cassettes stacked by their top edge. A click lifts one cassette over a dimmed Rack; tap a side to open that section. "Off the Rack, turned to its face": the tape slides out of the spine and turns to face you (2026-12-06). Hovering a cassette shows a mini Reelview over the poster. Long film names take two lines on phones, then cut at a word with an ellipsis; one line on wider screens (2026-12-12).
- Rejected: a Rack that expands; one band per film (posters hide the spines); a ticket-stub switcher; prints that fan out on hover.

### APP-19 · On phones the count is the filter `TAKEN` · 2026-12-19 · Santhosh
His ask: the All, Single, Splice pills were too bright and took a row of their own, when the Rack and its cassettes should lead. The Rack heading's count filters: "2 Single · 1 Splice"; tap a kind for only it, tap it again for all. Shown only when the Rack holds both kinds; one kind reads "3 Single"; the sample alone shows no count. Desktop keeps the pills.
- Rejected: quiet tabs (the three words with an underline); icon keys (ring icons with count badges).

### APP-20 · "I want to watch" and the booked Watch `TAKEN` · 2026-12-19 · Santhosh
His ask: under What's next a line "I want to watch ____"; typing a film lists films with icons of the places they play; picking one opens a window with the film, small Cassetted and Spliced numbers and Where to watch; then Schedule a Watch, Single or Splice, with place (streaming or theatre), day, time, a reminder and the calendar; a Splice invites by ViewerName. "Like a movie theatre booking", smooth, not floating buttons. Built from the mockup he reviewed ("everything good" after two fixes).
- The line is a sentence with a blank, not a search box. The blank reads as a field: a faint fill, a peach underline and a dim italic film name (his fix: an underline alone "doesn't seem like a text box").
- The booking is a theatre booking: seats for a Splice (the house holds five, "Give a seat" by ViewerName), a row of days, start times, then a printed ticket with a perforated stub for the reminder and the calendar.
- "Stays fixed": the next booked Watch hangs from Ready to WIRE as a blush ticket tab (NEXT, NOW at the start, an amber SEAT when someone kept you one). No second floating element. The What's next cassette carries the date in its label line with the seats under the name (his fix: a mono chip there "doesn't look good at all").
- Splice invites go only to viewers already on Scenapse, for now (his word). A viewer is found by the start of their ViewerName; nothing else about them is shown. A declined seat is never offered again.
- The same film cannot be booked twice for the same time.
- Cassetted and Spliced numbers stay hidden until a film has 20 finished Watches, so a new film never shows a zero.
- Places come from TMDB's watch providers (JustWatch data), credited in the window. Theatres are typed by the viewer: there is no free showtimes feed ([LCH-06](LCH.md)).
- Reminders are the opt-in kind [CPT-10](CPT.md) allows: chosen per booking, told once. The calendar entry carries its own alarm, which is the reminder that works with Scenapse closed.
- Rejected: a search box with a button; a second pinned bar for the booked Watch; invite links for people outside Scenapse; lettered stand-in tiles for places (real logos, or the first letter when a logo does not load).
- `OPEN` Phone notifications for a reminder or a seat need the next app build; blocking and reporting a viewer before invites widen; a showtimes feed; TMDB's commercial licence before any paid launch.

### APP-21 · Notifications: one page, one switch per kind `TAKEN` · 2026-12-19 · Santhosh
His asks: "reminders should be of notifications"; "is there a notification settings? if not we need to have, and list the notifications enabled or disabled and let the users change it there"; reminder times such as 10 minutes, 2 hours or a day before, "one or multiple", with the minutes, hours and days changeable; and a notification for the Introspect. The list and a mockup were agreed before building.
- Profile opens a Notifications page (`web/shared/notify.js`), the same on phones and the site. Top: this phone or this browser, whether it may show notifications, and Turn on. Then rows with switches in two groups, "Your booked Watches" (Watch reminders, A seat kept for you, Seat answers) and "After a Watch" (Introspect waiting, REelVIEW ready, Splice ready). Last, "Always sent" with a lock: account emails and the recording notice, listed so nothing is hidden.
- Choices are saved on the account ([BE-15](BE.md)) and follow the viewer to every gadget. Defaults: reminders on (a reminder is still chosen when booking), a seat kept for you on (a person sent it, and an unseen invite makes a Splice booking pointless), everything else off. The two "ready" switches start from the older sign-up answer.
- Reminder times are chips, any number up to four; "Other time" opens a stepper with minutes, hours or days. They are the viewer's defaults: the booking window starts from them and can differ for one Watch.
- Introspect waiting is one notification when a Watch ends and nothing was said yet. It is never repeated and has no follow-up. It is off until asked for: after a first Watch the Room asks once, "Want a tap when the credits roll?" ([CPT-10](CPT.md) exception 3).
- Where each arrives: a browser shows them while a Scenapse tab is open and not in front; the apps post local notifications, and keep booked Watch reminders on the phone's own clock so those arrive with Scenapse closed (native level 2). A seat or an Introspect note reaches a closed phone app only once a push service exists ([OPEN](../OPEN.md)).
- Rejected: one master switch (the old "REelVIEW alerts" switch, apps only); a notification from the Chrome extension (Chrome would show a new permission warning on update and switch the extension off until accepted); reminders that repeat until answered.

### APP-22 · Booking is a chain, and the cassette winds the ticket `TAKEN` · 2026-12-19 · Santhosh
His ask, from the mockup he asked to build: the "Where to watch" and "Schedule" tabs become one chained set of vertical steps, HOW, WHERE, WHEN, WHO and BOOK, with the reminders and the calendar inside BOOK; WHEN is a whole calendar, not this week; booking plays a cassette in the film's colours that winds a strip of paper through both reels and out the far side, and the paper becomes the ticket with the poster and the Watch.
- The steps hang down the left on a strip of tape that fills as each is done; each shows what was picked, and a done step can be opened again. On phones the steps are a narrow rail beside the step that is open.
- HOW is Streaming or Theatre. WHERE lists the services that have the film (stream, rent or buy, plus "at home, another way"); a theatre is typed, with a dropdown of the theatres this viewer named before and "Use what I typed" (no showtimes feed, [LCH-06](LCH.md)).
- WHEN is a month calendar up to a year ahead, then a start time (a theatre's reads "Your showtime"); Other time opens an hour and minute picker.
- WHO is Single or Splice; a Splice gives seats by ViewerName, members only ([APP-20](#app-20--i-want-to-watch-and-the-booked-watch-taken--2026-12-19--santhosh)).
- BOOK recaps the four steps (each opens its step), the reminder chips of [APP-21](#app-21--notifications-one-page-one-switch-per-kind-taken--2026-12-19--santhosh) with Other time, and the calendar: Google Calendar, a calendar file or none (the choice is kept in the browser).
- The cassette and the ticket's stub take the film's colours from its poster (`shared/palette.js`). Reduce Motion skips the show: the ticket simply appears. Changing a booked Watch opens on BOOK and saves without the show.
- Rejected: the two tabs; a row of the next 14 days.
- 2026-12-24: the show itself (the cassette that winds a strip of paper) is replaced by [APP-47](#app-47--booking-prints-the-ticket-taken--2026-12-24--santhosh); the chain and the ticket stand.
- 2026-12-25 (seq 202), from his phone ("the left side or column has the line crossing the words"): on phones the tape is drawn only from under a step's words to the next disc, so it never runs through them. A step used to be painted solid to hide the tape, which stopped working when Lights Off windows took the velvet into ember ([BRD-22](BRD.md)). The film's name at the top of the window keeps the tails of its letters. BOOK's heading ("Change the Watch", his "Can you not put it in one line, instead of 2?") stays on one line, stepping down in size until it fits. Test: `tools/qa/booking-rail.test.js`.

### APP-47 · Booking prints the ticket `TAKEN` · 2026-12-24 · Santhosh
His words on the first show: "I actually hate the cassette reel to ticket printing animation - it can be 2D But it looks so cartoonish and AI Made". Of three moving mockups he picked the second, Printed ("I like 2"). Replaces the show of [APP-22](#app-22--booking-is-a-chain-and-the-cassette-winds-the-ticket-taken--2026-12-19--santhosh).
- The film's own cassette, the shelf's, with its poster on the whole face, sits still. Its reels turn at one speed and the ticket is fed out from under its lower edge a line at a time; then the ticket comes free, the cassette leaves upward and the ticket settles. About 2.3 seconds, where the old show took over six. Nothing bounces, tilts or overshoots, and no words are shown while it runs.
- The cassette is as wide as the paper. On a short phone or a laptop both are drawn smaller while printing and the ticket grows to its size as it settles. The Booked stamp is printed on the ticket; it no longer lands afterwards.
- The film's name is whole on the cassette and on the ticket: it steps down in size, and on the ticket a name too long for two lines takes a third. Nothing is shortened to three dots (this replaces the two lines and dots of seq 198).
- Reduce Motion still skips the show. Tests: `tools/qa/ticket-print.test.js`, `tools/qa/ticket-title.test.js`.
- Rejected: the brown cassette with a paper strip through both reels, its rise, tilt and bounce, and the "Winding your ticket" line. Match cut (the cassette becomes the ticket) and Box office (no cassette, the lines struck on) were the other two mockups.

### APP-48 · A booked Watch is an extra cassette under a "Coming up" strip `TAKEN` · 2026-12-24 · Santhosh
His report from his phone: "I booked a watch..and the white strip up hides whats next". The strip hung under the Ready to WIRE bar and covered the Room's question and the lamp, and its time was cut. His words on what it should be: the strip "can take that place instead of taking one for a spin", and "when Im scrolling to the right ... the white strip fades away to show Take one for a spin"; "we are repeating it twice - in the strip and in the cassette. They should say one thing only"; "put the white strip to the Left and put the ticket icon there too ... maybe add a arrow too"; "why did u remove sinners, sinners will be there, this booking is just an extra cassette". Changes the tab of [APP-20](#app-20--i-want-to-watch-and-the-booked-watch-taken--2026-12-19--santhosh).
- Phones: the strip stands where the shelf's label is, on the cards' left line: a ticket mark, "Coming up in 13 hours" and an arrow. It says how long, because the cassette under it says the film, the day and the place. A tap opens the ticket. Minutes under an hour, hours under two days, then days.
- A swipe to the next film fades the strip out and then "Take one for a spin" in, with the finger, in the same space. The shelf does not move, booked or not.
- The booking is a cassette of its own in front of the shelf. No film of the shelf leaves for it. On laptops the booking takes the big cassette and the film that was on it heads the small ones, four in the place of three.
- The strip never shows on the House or the Booth on phones. Laptops keep the strip in the top bar with the film and its time, the time never cut. Test: `tools/qa/booked-strip.test.js`.
- Rejected on the way: a row of its own under the bar, a strip as wide as the cassette, a tab joined to the cassette ("u shouldn't change the look of the cassette"), a pill reading "Your next booked Watch in", a heading with no strip, the film and time in the strip.

### APP-49 · Every booked Watch has its cassette, and the strip opens the tickets `TAKEN` · 2026-12-25 · Santhosh
His words: "When I book multiple watches, I dont see any of them in the line - I see only the first, limit should be 5. And for more than 2 the white pill should show multiple ticket icons, and pressing is should show all the tickets which I can swipe to see." Builds on [APP-48](#app-48--a-booked-watch-is-an-extra-cassette-under-a-coming-up-strip-taken--2026-12-24--santhosh).
- Phones: each booked Watch is a cassette of its own in front of the shelf, soonest first, five at most. The shelf's films follow, none leaves, and the row of dots counts them all.
- The strip's ticket mark is filled. With several bookings there is a mark for each, five at most, and the filled one is the cassette in front: it moves along as the shelf is swiped (his words, Dec 25: "Can you fill the ticket for single. And for many, let's use the ticket fill as the indicator, like filled for first, and when scrolled to right fill the second"). The strip stays while a booked cassette is in front and counts down to that one; "Take one for a spin" comes back only past the last booked cassette.
- A tap on the strip opens the ticket of the cassette in front. With several tickets there is a dot for each under the ticket; a swipe, a dot or the arrow keys move to the next, in the order of their times. This replaces the "Also booked" list.
- Five is how many show on the shelf, not a limit on booking (the coordinator's reading; his to change).
- Laptops: the soonest booking alone is on the big cassette; the strip in the top bar opens the same tickets. Test: `tools/qa/booked-strip.test.js`.

### APP-51 · A booked time that has passed, and the label under the strip `TAKEN` · 2026-12-25 · Santhosh
His words: "after a watch time has been crossed, the white stip, it it didn't detect me wire up or extension detection, it should say something different...like 'Missed' or something better idk..?" and "can u make the 'Take one for a spin' like become unhidden from the white strop when scrolling to the suggested cassettes?" Shown to him as pictures and a recording; his answer: ship it.
- With no Watch seen for a booking, the strip says "Starting now" for the first 15 minutes, "Still on?" up to an hour, then "Pick a new time" until the booking leaves the list four hours after its start. Not "Missed": the app may only have failed to see the Watch.
- A booking on "Pick a new time" steps behind the bookings still to come, on the shelf and in the strip's marks, and is not in the way of a new booking ([APP-50](#app-50--a-booked-watch-in-the-way-of-a-new-one-taken--2026-12-25--santhosh)). Its ticket's keys are Pick a new time, Done and Remove it.
- A Watch the server saw start already clears its booking (unchanged).
- Phones: past the last booked cassette the strip slides away with the shelf and uncovers "Take one for a spin" behind it, finished as the first shelf film arrives, and covers it again on the way back. This replaces the fade of [APP-48](#app-48--a-booked-watch-is-an-extra-cassette-under-a-coming-up-strip-taken--2026-12-24--santhosh).
- Between booked cassettes the strip grows or shrinks to its new words over a third of a second, the words come in softly, and the ticket fill fades from one mark to the next (his words: "just cut to big and small, can you make the growth and shrink smooth ... same for the ticket fills"). Still for reduced motion.
- The ticket on phones (his words: "the poster part in the ticket (maximized) is very cut abrupt"): the band is taller, wears the film's wide picture when there is one, and melts into the paper instead of stopping on a line.
- Test: `tools/qa/booked-strip.test.js`.

### APP-52 · The ticket is the Watch's details, printed `TAKEN` · 2026-12-25 · Santhosh
His words: "the gradient sucks in the ticket. give me better mockups"; on the whole-poster mockup, "I like 4. but the poster has to streatch the same left space as how the words fill the right - I need that symmetry", "move the google calendar to the same line as No reminder", "remove scenapse A watch from the top", "bold the values", and "these keys should be the same as how they are in the WATCH side of the cassette ... this ticket is basically the WATCH details printed". On invites: "do all of those" (the invite ticket and the QR page on the same layout, and a cassette for an invited film).
- Phones: the poster, whole and never cropped, is the left half; the name and the keys are the right half at the same height. The name holds in two lines: it steps down in size, then is cut at a word with dots (his words: "make sure they don't run to three lines - let them be cut"). The space above, left, right and below the poster is the same on every ticket (his words).
- The keys are the Watch card's ([CAS-25](CAS.md)): When (date and time on one line at one size; the day's name is left out when the half is too narrow), Where, With (viewer letters: the viewer's own on a Single; host and seats on a Splice in one row, the open seats as one dotted ring with their count). Values are bold. The "Scenapse · A Watch" line and the separate Watch key are gone, on laptops too.
- The reminder and the calendar share one line when they fit.
- Rejected after his look at the build: five seat rings with a line of counts under them ("this takes too much space and its awkward"), the time on a line of its own, a long name on three lines or across the top.
- The ticket number is the Watch's date and the booking's own number, which the server never reuses (his question; he kept it: "no let it be").
- A Watch a viewer is asked to: on phones it has a cassette of its own on the shelf under a yellow strip, "A seat for you" and the countdown; the cassette's key says "See the seat" and both open the ticket with Take the seat and Not this time. The page behind a QR or link (`web/seat.html`) wears the same ticket.
- Rejected, each shown to him: the picture fading into the paper ("the gradient sucks"), a punched edge, a framed wide picture, the name on a dimmed picture, the poster as the whole ticket, and the poster beside the name with space left over ("its empty").
- Test: `tools/qa/booked-strip.test.js`, `tools/qa/ticket-title.test.js`.

### APP-23 · "I want to watch" is a ticket, and Suggest lives in it `TAKEN` · 2026-12-20 · Santhosh
His words: the line "looks like another sentence and not a function"; it "should be search bar but ... users might think this is where they can search and watch too"; "put the Suggest in the ticket itself ... make sure it doesnt take much space".
- The line is a ticket: a red stub with the ticket mark, notches, the field ("I want to watch..."), and a Suggest stub with the CritAIque mark. No magnifier on the field: CritAIque's own mark is a magnifier, and a plain search bar reads as "search to stream".
- The Suggest stub wears CritAIque's colours (the coral, peach and cream of its buttons; deep red to amber with the lights on), not the amber of "you" markers (his question, 2026-12-20).
- Suggest opens a panel under the ticket (a bottom sheet on phones): CritAIque's three picks, each a poster, the title, one line code wrote, and Plan, which opens the booking. With fewer than 3 REelVIEWs: "1 of 3 REelVIEWs" with three pips and "2 more and CritAIque picks for you", then the three films watched most this week (TMDB trending, credited). The engine and its states are the suggest-next round's.
- The film dropdown: titles 17.5 px and up to two lines (they were 21 px on one line and cut off), at most three service tiles and "+n".
- The film dropdown is a whole shape (his words from his phone, 2026-12-22: "I dont like the dropdown getting cut abruptly, it should be shaped well"; seq 153). The stage it hangs in cut it straight across a row where the Rack begins, on laptops too. Now the stage lets it out while it is open, so it lies over the Rack; it ends on a whole row with round corners, above the keyboard and the phone's tab bar; and when there are more films than fit it scrolls inside itself. Test: `tools/qa/film-list.test.js`.
- Rejected: a plain search pill; a card that opens a field (an extra tap); a red button like WIRE up (an extra tap); a separate "Suggest my next" pill under the bar (his: in the ticket, small).

### APP-24 · The phone hands you your Cassette when the film ends `TAKEN` · 2026-12-22 · Santhosh
His words: "this is the screen we need to introduce cassette ... Your Cassette is Ready. Cassette that can be rotated. Introspect now." The phone's after-Watch screen used to be a small film tile and a line of counts ("72400 readings. 24 chunks sent.").
- The screen shows the viewer's own Cassette: the same 3D cassette as the cassette page, in the colours read from the film's poster ([CAS-01](CAS.md)), and it turns under a finger. Side A (Introspect) faces first. The film's poster fills the page behind it, dimmed.
- The window holds this Watch's Reel, drawn by the shared drawer from the Watch's own record: Unspoken is the body line the phone just recorded, flat until the recording has reached the server and drawn again when it lands. A sample line is never shown as the viewer's own.
- Spoken is wound and solid, as at the first Introspect question, and it shines up and dies away on a slow loop "like needing attention" (his words). A dashed track was tried first and dropped by him. It holds still for reduced motion.
- The words are the heading, the film, the kind of Watch and its length. The counts are gone; a recording still on the phone gets one line. The key reads "Introspect now".
- Poster art has its own narrow permission (`poster`), so a phone sign-in can read a poster's colours and nothing else of the Rack.

### APP-09 · The Rack's headline is the way into CritAIque `TAKEN` · 2026-12-06 · Santhosh
The Rack's insight line becomes its headline, with "From your N cassettes". The sentence is the key: first press "Ask CritAIque?", second goes to the Booth with the whole Rack tagged.
- `OPEN` One-liner board above the Rack (yes on 2026-12-03): one sentence about the viewer's watching across cassettes, never labels, types or scores. Built state unconfirmed.

### APP-10 · Your things and Ready to WIRE `TAKEN` · 2026-11-28 and 2026-12-06 · Santhosh
"Your Room" became "Your things" (it holds taste too): four equal tiles, Phone, Watch, Earbuds, Extension, each with a green On dot or Pair. Ready to WIRE (his idea) shows the status of extension, phone app and smartwatch with a cue to start on a named device ([UI-14](UI.md)). Since 2026-12-24 the tiles are gone from the Room: [APP-43](#app-43--your-things-leaves-the-room-taken--2026-12-24--santhosh).

### APP-11 · What's next cassettes `TAKEN` · 2026-12-06 · Santhosh
Suggestions are cassettes with the poster filling the face, only the two hubs, flat. Lead suggestion: Sinners (2025). On desktop the cassette page background is the film poster, dimmed.
- Rejected: a poster with a "What's next?" key ("reads like pirated movie sites, doesn't scream Scenapse").
- Superseded: blank suggestion cassettes (2026-11-28).

### APP-27 · The three small cassettes say "Or try these" `SUPERSEDED` by [APP-37](#app-37--the-suggestion-cassettes-carry-one-small-label-taken--2026-12-22--santhosh) · 2026-12-22 · Santhosh
His words: they "are placed with no labels like 'Try these' or something". A small heading over the three suggestion cassettes beside What's next on laptops and tablets. Phones already show all four in one shelf under "What's next?", so nothing changes there.

### APP-12 · Watcher habits `OPEN`
Asked back by him on 2026-11-28 as habits with evidence counts, never a score; this conflicts with "no viewer types". See [CPT-16](CPT.md).

### APP-45 · A cassette in the Rack: poster, Reel, one tap, keys behind it `TAKEN` · 2026-12-24 · Santhosh
His words: "make the cassette previews look better in the rack", and "I dont like tapping it once to open the window below it..and then opening it - its two taps to open a cassette. Instead we can drag it left to show the content like CritAIque, Delete, Splice in that right space." He picked "Poster and Reel" from three looks on a clickable mockup.
- At rest a cassette carries the film's poster at its head, the title on up to two lines, who watched and when, and the Watch's own Reel in a small window at its tail. A film with no poster keeps its colour and starts at the title.
- One tap or click opens it. On phones and tablets the preview under a cassette is gone.
- Phones and tablets: a drag to the left, a hold, or the Left arrow lets the tail give way to the keys: CritAIque, Splice (Splice Watches), Delete (the viewer's own cassettes only, and it asks first, as before). The head and title stay. The top cassette leans out once on a device so the keys are found.
- Laptops: pointing at a cassette puts it on the deck beside the Rack and it stays there; the deck holds the keys.
- A sideways drag that starts on a cassette never changes the tab. On phones Share is the first row of the cassette's own menu ([CAS-24](CAS.md)).
- The empty Rack is one blank cassette (blank head, "Your first cassette", an empty window) with "See a sample" as words by the heading. His words on the old one: "I also dont like the placeholder look. It uses rack symbol twice".
- A cassette answers the finger: it dips and shifts in tone the moment a touch lands, and lets go on a drag, a scroll, a hold or the lift. A finger may slip up to 12 px on a tap before it counts as a drag. His words from his phone, the evening it shipped: "No it opens but I dont feel the tap at all".
- A sample shown in a signed-in Rack reads "Sample" alone on its second line on phones and tablets (the full line was cut), and the card under it is the same blank cassette, not a line of text with a second Rack symbol.
- Files: `web/shared/rackcas.js`, `rackcas.css`, `room.html` (row markup and tap), `bin.js` (ScenapseBin), `clean.js` (the blank cassette), `live-own.js` (the card under a shown sample). Tests: `tools/qa/rack-cassette.test.js`, `tools/qa/rack-press.test.js`.
- Rejected: "Poster edge" (the poster melting in from the right: its printed title repeats the film's name); "Reel window" alone (no poster); the whole cassette sliding left (the title left the screen); keys on a laptop cassette while pointed at (the deck already holds them, and a key inside a key cannot be reached by keyboard); three blank slots with the Rack symbol in a disc.

### APP-57 · The Android app shows notifications with Scenapse closed `TAKEN` · 2026-12-31 · Santhosh
From his phone: notifications showed inside the app and never in the phone's bar. Until now a closed app could only show booked Watch reminders; everything else was read by a ping that runs while the app is open or recording. His word: "Do everything needed."
- Native level 3 (Android only): `WireRecorder.pushOn({server, token})` and `pushOff()`, `Push.java`, `PushService.java`. The page hands the phone's sign-in to the app once it loads (`android/web-app/app-bridge.js`); the app gives the server its Firebase address ([BE-27](BE.md)).
- A wake carries nothing. The app asks the server what is new and `Alerts` posts it, under the same ids as the recorder's ping, so nothing is shown twice whichever way it arrived.
- With Scenapse on the screen a wake posts nothing: the page shows what is new, and the alert is only remembered as shown.
- A booked Watch reminder also arrives on a phone that never opened Scenapse after the booking was made on the laptop. A Watch the phone already holds an alarm for is left to its own clock.
- Signing out forgets the sign-in kept for wakes and retires the address.
- The build needs `android/android/app/google-services.json`, which is never in the repository ([SETUP](../SETUP.md) step 4b). Without it the app is the same app with push asleep.
- The switches, the wording and the Notifications page of [APP-21](#app-21--notifications-one-page-one-switch-per-kind-taken--2026-12-19--santhosh) are unchanged. Android's own permission is still asked from "Turn on", the credits question or a first recording.
- Open: tried on no real phone yet; some phones hold back wakes for an app the viewer has not opened in days unless its battery setting is "Unrestricted".

### APP-54 · The CritAIque card above the Rack: one sentence, the posters as its count `TAKEN` · 2026-12-30 · Santhosh
His words on the card as it stood: "It reads lot of words now. Users need something visual here". On a first mockup that drew the insight as strips of tape: "i didnt understand the charts - they aren't nice ... highlight something profound and something they won't know just by looking at the reels of all the movies ... not too visual but simple and yet profound". On the sentence card: "I like it, but instead of movie titles, can we put posters. And numbers can be shown in a visual way". On a row of marks for a count: "i dont like that status bars". Then "ship this".
- Phones (640 px and under). The card is one sentence about the viewer in the display face, its key words lit. A measurement of one Watch anyone could read off a Reel; the card says what repeats across films, which only CritAIque can see.
- Under it, the proof. A count across films is the films' own posters: lit where it happened, faded and grey where it did not, with "3 of 4 films" quiet at the right. A count inside one film is that film's poster and "5 of 6" in the film face, the first number lit.
- One tap opens CritAIque on the whole Rack (the earlier card asked for two presses).
- The agents send what the card needs with the line (`count`, `missed`, `key`, a Watch for each evidence card; backend/AI.md, "Room and House"), and the server drops anything that does not check out: a count that does not add up, a missed film not on the Rack, words that are not in the line. A line stored before this keeps its number and words under the sentence. The agents' rule stands: a pattern is a count with its places, from 3 Watches or more, never what kind of person the viewer is.
- The card shows only where the older line would: nothing for a signed-in viewer with no line of their own ([APP-34](APP.md)). Laptops keep the older line.
- Rejected: strips of tape or any chart, a large number as the hero, film titles in words, a row of marks or bars for a count.
- `OPEN` A line for a Rack too small to read across ("one more Watch") was mocked and is not built. The agents' new fields are unproven on the live model.
- Files: `web/shared/insight.js`, `insight.css`. Tests: `tools/qa/insight-card.test.js`, part 6 of `backend/tests_ai/test_caps.py`.

### APP-53 · An unfinished film in the Rack: Continue, or "It didn't work for me" `TAKEN` · 2026-12-30 · Santhosh
A film left before its end ([BE-23](BE.md)) sits in the Rack as a cassette with its Reel as far as it got and no Introspect mark. He chose the two keys and their words: Continue, and "It didn't work for me" for a film he will not finish ("why even I'm done when we have the delete button", so no third way to say goodbye). "Make sure they don't crowd the cassette, both in apps and desktop."
- Phones and the apps: the keys live in the space behind the cassette (a drag to the left, [APP-45](APP.md)), in place of CritAIque: Continue as the one filled key, "It didn't work for me" as words on three lines, Delete. The cassette's face carries neither.
- Laptops: the deck's main key reads Continue, and the line above it says "Left at 47 min" beside "It didn't work for me".
- Continue opens the WIRE up window for that Watch; the extension opens the film's page where it was left and its card carries the Watch on ([EXT-22](EXT.md)). On a phone the window says where to open it, as for any WIRE up.
- "It didn't work for me" opens the Introspect for the part that was seen. Once it has begun, the cassette is a cassette like any other and Continue is gone. "Is there an Undo button?" (his question): the cassette's own menu gets the row "Changed my mind" (the coordinator's words, his yes pending), which brings Continue back and keeps the answers already given, until the Introspect is finished.
- Rejected: an "I'm done with this one" key (Delete exists); keys on the cassette's face (crowded).
- `OPEN` Opening the Introspect side of an unfinished cassette by hand also begins it, which ends Continue. The first Introspect question for a film given up on is the usual one.
- Test: `tools/qa/rack-continue.test.js`.

## House

### APP-13 · House = Splices + World `TAKEN` · 2026-12-04 and 2026-12-05 · Santhosh
Room shows only your own W I R E; Splice cassettes carry a Splice mark and an All, Single, Splice filter (on phones the count is the filter, APP-19); Explore inside a cassette is a mini House. Splice Watches sit in a common Splice Rack (the Room's spine style) with the newest Splice's Spliceview below. The Splice panel takes the selected Splice's poster colour (on phones that exact colour spreads down from the tab) and follows the lights. Each Splice tab shows its film's poster as a small 2:3 chip in place of the Splice icon (2026-12-19).
- World's View: trending films plus a short View summing everyone's Unspoken. One privacy line, "Keep mine out". Locked until 200 shared Watches.
- Rejected: House v1 ("too crowded, lot of explanations, like dashboards"); circuit diagrams (Reels connect "via the reels itself, that is splicing"); a braid ("doesn't mean splice"); a Takes Reel; rings and floating dots for beat marks; legends, cards, toggles and meters.

### APP-14 · Splice lines read like a screenplay `TAKEN` · 2026-12-06 12:55 · Santhosh
Splice chips are present-tense action (the bodies); dialogue pills carry viewers' words (avatar, bold name, line). Sync and Async rows show a quote mark and a count of lines said; the detail lists every line; phones fold the dialogue open under its row. At most three rows of each. Couch heads never hide the dialogue at any width.
- Sync: two or more viewers up with nobody completely still, or everyone still for 5 minutes or more. Async: someone up (0.55 or more) while another is completely still, within 2 minutes.
- The row of a real Splice with its lines and the "left this Splice" note "looks like a document" ([BRD-13](BRD.md)): answered in seq 151, a real Splice is the card (APP-28).

### APP-15 · SpliceReel colour `OPEN` · 2026-12-05
Violet and ice are out (off theme). The House build used red #E0485A (paper #B01E34); a later round proposed marquee amber #FFC94D (ink #8A5A00) with a twin-rail SpliceReel. His final verdict was never recorded. SpliceCast quotes are blush with speaker names; World is a muted band #A68C88 under your peach Reel.

### APP-16 · Delete, leave and hand over `TAKEN` · 2026-12-11 and 2026-12-12 · Santhosh
- The bin deletes my own cassette: "Delete this cassette?" with Keep it or Delete.
- On a Splice the bin means leave, and I keep my cassette. "The host shouldn't have any extra permission after the watch": the host may leave once the Watch ended; removing others is refused after the end.
- Host hand-over: the Splice moves to the friend who joined first and the host's Watch is erased. Friends' Watches copy every film clock event, so their cassettes never depended on the host's.
- Remove from my Rack (asked twice), for a cassette on a Splice: "Take this cassette out?" with Remove from my Rack, Delete everywhere, Keep it.
- After a leave: "<name> left this Splice. The Syncs and Asyncs that named <name> went too." Lines are trimmed in code, never rewritten, with no AI call ([BE-09](BE.md)).
- Rejected: the bin deleting my Watch from the Splice entirely; the host ending a Splice for everyone.
- `OPEN` No "put back in my Rack" control yet. The dialogs must become a title plus one short line per option.

### APP-30 · A seat by scan or link, one code from booking to the night `TAKEN` · 2026-12-22 · Santhosh
His words: "we should also give a QR code option to share. And so the host can bypass this step as some users may take time to accept their Splice request. So the host can share the QR and press Book. This booking will show avatars in it when the users join." May a person with no account sign up from the QR and land in the seat? "Yes." After the audit of 2026-12-22: "The two codes is bad...we need to fix that too."
- WHO keeps "Give a seat by ViewerName" and gains one row, "Share a QR". The sheet shows the code as a QR and has "Send the link" for a friend who is not in the room. Booking never waited for answers; now it does not wait for names either.
- One code a Splice (`backend/invite_api.py`, six letters, `/s/CODE`). It is made before Book, moves onto the booking, and works until the film's planned end, so a friend who is late still gets in. With [APP-29](APP.md) the seat it gives is the hand-off on the night: no second code.
- The friend's page (`web/seat.html`) is public and says little: the film, the time, where, the host's ViewerName and letter, seats open. Signed in: "Take the seat" or "Not this time". No account: "Join and take the seat" (one form, then the seat; taste, gadgets and history wait in the Room) or "I have an account". This replaces "Only for users on Scenapse for now" ([APP-20](APP.md)) for the code only; a seat by name still needs a ViewerName.
- Taking a seat by code agrees to share the Reel with the Splice, said on the page, and stamps `plan_seats.consent_ms`.
- The ticket shows the seats filling: the host, in, invited as a dotted ring, open. The host taps a seat to take it back. A viewer taken out cannot come back with the same code; "New code" ends the old one.
- Five seats with the host, first come first seated, no approval step.
- A seat by name for a Watch that starts within three hours also sends one email, to a confirmed address, while "A seat kept for you" is on ([APP-21](APP.md)): nothing else reaches a closed app. When the Watch starts within thirty minutes the QR row reads "Starting soon: this reaches them first". ([BE-16](BE.md))
- Rejected: the host approving each scan (the reason for the QR is not waiting). Rejected: a code that dies at the start time (a late friend is locked out). Rejected: a code per friend (nothing to hold up to a room).
- Both open calls were answered the same day: [APP-32](APP.md).

### APP-32 · A booked Splice is for one room, and an iPhone friend is told first `TAKEN` · 2026-12-22 · Santhosh
Asked whether a booked Splice is same room only, and whether to warn iPhone friends before they take a seat: "yes" to both.
- The ticket carries the line "Watched together, in the same room" and the friend's page says "Splice, same room". Why: a seated friend who presses WIRE up at home would record a different viewing against the host's film clock.
- It is one switch on the server (`SAME_ROOM` in `backend/invite_api.py`); the pages print only what the server says, so changing the rule is one line.
- On an iPhone or iPad the friend's page says, before the keys: "No iPhone app yet. You can sit in. Your Reel will not record." It never blocks the seat.
- Not built: a different path for friends watching apart. That is a new feature, not a wording.

### APP-33 · Every cassette of my own can be deleted, a sample Watch too `TAKEN` · 2026-12-22 · Santhosh
"This cassette came from suggestions before all happened and it doesn't have a delete button": a Sinners cassette from the practice Watch window, left in his Rack after WIRE up got one route ([APP-29](#app-29--one-route-for-wire-up-taken--2026-12-22--santhosh)).
- The bin showed only for a Watch from the server. It now shows for a sample Watch recorded in this browser as well, waiting for its Introspect or not.
- Such a Watch lives on the device only: deleting it empties the device's store and asks the server nothing. The question says so.
- The films the Rack is dressed with while signed out still get no bin.

### APP-34 · The line above the Rack is grounded or absent `TAKEN` · 2026-12-22 · Santhosh
"A dummy one like this shouldn't appear. Only real grounded one should appear": with the sample Watch of [APP-33](#app-33--every-cassette-of-my-own-can-be-deleted-a-sample-watch-too-taken--2026-12-22--santhosh) in his Rack, the sample line ("The move in The Conjuring...") stood above it as if it were his.
- Signed in, the place above the Rack shows a line only when it comes from the viewer's own real Watches. Otherwise it is empty.
- The gap: the sample line was hidden only while The Conjuring sample sat in the Rack, and replaced only by a real Watch. A sample Watch on the device pushed The Conjuring out without being a real Watch.
- Unchanged: signed out the page is the sample; the CritAIsism cards keep their Sample tag ([APP-05](#app-05--samples-never-pose-as-yours-rule--2026-12-08--santhosh)).

### APP-36 · The Room asks "What's first to WIRE up?" until the first WIRE up `TAKEN` · 2026-12-22 · Santhosh
"What's first to WIRE up? should replace What's next for the new users, and what's next should happen when they start a wire up." He chose this after seeing three redesigns of the Room's opening screen and a blank-cassette version, and keeping the live screen ("what we have now is better").
- Started means: a cassette of their own in the Rack, a Watch kept on the device, the Watch window opened, or a WIRE up pressed. The device remembers it (`scenapse-wired`); signing out forgets it.
- The longer line keeps the title's place: one line on a phone, sized to end before the lamp and starting on the Rack title's left line; one line on a tablet; two lines in the laptop's column.
- He found the top "not properly aligned, like they are just spread out", then "some seem too left or right and not aligned in one line". On phones the top now reads as two pairs (the question on its ticket, the label on its cassettes, with the wider gap between the pairs), and the left edges share three lines: containers at 16, each row's first mark at 32, the words beside a mark at 60. A cassette's own words stay on its label.
- Rejected: a greeting with a headline that changes with the viewer's night; the viewer's Reel as the opening picture; a blank 3D cassette that Suggest paints with a film. Test: `tools/qa/room-first.test.js`.

### APP-37 · The suggestion cassettes carry one small label `TAKEN` · 2026-12-22 · Santhosh
He asked for "a small label" on the row of cassettes that starts with Sinners, "short but impactful". It reads "Take one for a spin" above the shelf on phones and replaces "Or try these" on the laptop, so there is never a second label.
- Replaces [APP-27](#app-27--the-three-small-cassettes-say-or-try-these-superseded-by-app-37--2026-12-22--santhosh): "Or try these" only made sense beside the big cassette on a laptop, and phones had no label at all.
- Seq 167: the label is a small heading in the heading font, so it reads as one of the set ("Take one for a spin looks so different to any fonts in the page").

### APP-44 · The shelf swaps out films the viewer has seen `TAKEN` · 2026-12-24 · Santhosh
His words: "if a person has seen the films present in the Take a spin, they should be updated with new films". Until then the four cassettes (Sinners, Mad Max: Fury Road, Knives Out, Across the Spider-Verse) were written into the page and never changed.
- Seen means a Watch of that film in the Rack, a Watch kept on the device, a booked Watch, or a film brought into Seen before. Only that cassette changes; the others keep their films and places, so the shelf never shuffles.
- The fresh film is one of the most watched this week (the film catalogue's list, no AI): out now, with a picture, not one the viewer has. It stays in its place until the viewer has seen it too, then the next takes over. The device keeps the answer, so the next visit shows it at once.
- A fresh cassette carries the film's kind, its picture and its catalogue number, so WIRE up starts exactly that film. Its scene map is read when it is first watched, as for any outside film ([AI-29](AI.md)); the four cassettes it replaces had no map either, so the shelf costs nothing new.
- Nothing fresh to give (the catalogue did not answer): the cassette stays, never an empty place. Signed out and in a Sneak Peek the sample shelf is untouched. A booking on the big cassette is left alone.
- Server `GET /api/shelf` (backend/suggest_api.py), page `web/shared/shelf.js`. Tests: `backend/tests/test_shelf.py`, `tools/qa/room-shelf.test.js`.

### APP-56 · A shelf cassette is the Rack's cassette with the poster on all of it `TAKEN` · 2026-12-30 · Santhosh
His words: "can we not make that strip of cassettes side look like the cassettes in the rack but with posters running all around except the reel holders? ... I want the actual cassette side but the rectangle space in the middle with reel holders should have the poster too - only the reel holders shouldn't." After the mockup: "ship it for all".
- The What's next cassettes, big and small, phones and laptops, are drawn as the cassette opened from the Rack: four corner screws, a raised panel with the label row (the film's name on the left, its kind on the right), one large window with the two hubs at the Reel's places, a marks row under the window, and the foot with the WIRE up key. The poster is on all of it; the two hubs are the only solid parts. The tape packs in the window are gone.
- Words stay readable on any poster: the page reads the pixels under the label row and the marks row and lays only the shade that poster needs for 4.5 to 1, light ink over the shell's dark tone or dark ink over the poster's pale tone when that takes clearly less shade. A poster that cannot be read gets a fixed shade.
- A name too long for its line steps down in size, then takes two lines, then the whole line without the kind; only then an ellipsis. No word is under 13 ([UI-23](UI.md)); a cassette too narrow for its marks row at 13 leaves the row out.
- A booked cassette ([APP-48](#app-48--a-booked-watch-is-an-extra-cassette-under-a-coming-up-strip-taken--2026-12-24--santhosh)): the mark is the time on two lines; who is watching (viewer letters) and where (the service's or theatre's name with the app's small tile) sit in the marks row, no longer in the mark (his words: "put the streaming logo, who im watching with all in the cassette itself"). The tile is a letter, not the service's logo: a booking keeps the place's name only.
- On laptops a small cassette pointed at does not rise (his words: "on hover the cassettes go up and the first one hides the take one for a spin - correct this"); its hubs turn and its key grows.
- Rejected, each shown to him in the mockup: anything joined to the cassette that changes its shape ("u shouldn't change the look of the cassette"), a strip as wide as the cassette, a plain heading in place of the strip. The strip above the shelf stays as [APP-48](#app-48--a-booked-watch-is-an-extra-cassette-under-a-coming-up-strip-taken--2026-12-24--santhosh) to [APP-51](#app-51--a-booked-time-that-has-passed-and-the-label-under-the-strip-taken--2026-12-25--santhosh) built it.
- Mine, not asked for: the foot is taller than on the Rack's cassette so that it holds the key; "Ready to record" shows on phone cassettes again.
- Files `web/shared/kasface.css`, `web/shared/kasface.js`; the booking's marks in `web/shared/plan.js` (marks). Test: `tools/qa/kas-face.test.js`.
- Changed the same evening (seq 221), his words: "Remove the scenapse wording from the cassette", "Genre too". A film nobody booked carries its name alone; the second mark and the marks row are only for a booked Watch (its time, its seats, where it plays).

### APP-57 · The Watchlist lives on the I want to watch bar `TAKEN` · 2026-12-31 · Santhosh
His words: "I think we need to remove it from the line once it exceeds a week and add it to something called Watchtlist - We need to add this option for the 'I want to watch' movies"; "lets move it to the i want to watch bar"; "maybe we can splits the Suggest pill into Watchlist icon and CritAIque icon"; "2 but remove the numbers from the list, show the numbers in the dropdown. and also make it such that they are two diff buttons"; "when a film in watchlist is searched, or showed in the world view, or in booth - we can add the watchlist icon on its poster"; "can you make the textbox expand to full length when a user types, and make the watchlist and critique shrink such that they are tight with only the icons"; on whether that happens on tap or on the first letter, "on tap is good".
- The bar carries two separate keys: List (a bookmark, velvet) and Suggest. The List key has no count; the dropdown's heading does ("Your Watchlist · 3").
- The dropdown lists each film with its poster and name only, a Book key that opens the booking window for it, and a key that takes it off. Typing in the box shows the search in its place.
- The booking window's first step has "Add to Watchlist", on one line; it reads "On your Watchlist" once added and a second tap takes the film off. It is not offered while a booked Watch is being changed.
- A film on the Watchlist wears a bookmark on its poster wherever it shows: the search rows, World's View and the Booth.
- Tapping the box folds both keys to their marks and the box takes the room; they open again when an empty box is left. The words fade before the keys narrow, so no frame shows a word cut.
- A booked Watch that passed without a Watch moves to the Watchlist when it leaves the line, four hours after its time (his "a week" could not happen: the line already drops it then). Booking a listed film, or watching it, takes it off.
- Rejected, each shown to him: a "Not now, add to Watchlist" key on two lines; a poster row under the Rack; a "Missed" or "Added" line on a film; the list opening on a tap of the text box; a count on the key; one pill holding both marks.
- Mine, told to him: on laptops the keys are their marks alone with the name on hover (the bar is 245 px wide there and the words would be 8 px).
- Server: [BE-26](BE.md). Files `web/shared/plan.js`, `web/shared/plan.css`. Test: `tools/qa/watchlist.test.js`.

### APP-46 · The i beside a heading shows on phones too `TAKEN` · 2026-12-24 · Santhosh
His words: "I dont see i anymore for rack, splices, and others..?", then "Yes make sure they dont overlap with the sample close button". One rule had hidden the heading i everywhere but the laptop. The words are the product's own (Rack, Splice, World's View, Mixtape), so a new viewer needs the i most on the phone.
- Rack, Splices and World's View show their i right after the word, small and quiet; a tap opens the same words as on a laptop. Signed in, it also carries Show samples ([APP-38](#app-38--signed-in-pages-open-clean-samples-only-on-request)).
- Mixtapes and Before you watch are a switch on phones, with their headings hidden: one i sits beside the switch and speaks for the part that is lit.
- The i never crowds a neighbour: its tap area stops short of the Sample key, the Rack's count and the tabs. On a tight Booth row things give way in this order: tab icons, the count, the Sample key's cross, its word, and only then the i.
- The House titles keep their 26 px; on a phone under 350 px wide World's View closes its gaps instead.
- Rejected: an i inside a tab (a key inside a key), and shrinking the titles on narrow phones.
- Files: `web/room.html`, `web/house.html`, `web/shared/app-phone.css`, `web/shared/app-split.css`, `web/shared/app-split.js` (`rowFit`, `ScenapseApxRow`), `web/shared/clean.js`. Test: `tools/qa/heading-i.test.js`.

### APP-31 · Notifications in Your things, with a signal `TAKEN` · 2026-12-22 · Santhosh
His words: "we need to have a Notification hub in Your things to show these notifications and a signal."
- One wide row, "Notifications", above the gadget tiles in Your things, with a red count; a red dot on the Room tab while anything is new (`web/shared/hub.js`).
- It opens a list, New then Earlier: a seat kept for you (answered in place, "Take the seat" or "Not this time"), who took or passed a seat of yours, a Watch that is due, an Introspect that waits, a REelVIEW or a Splice that is ready. The key in its corner opens the Notifications page ([APP-21](APP.md)).
- It lists what happened whether or not a kind's switch is on: the switches decide what may tap you, the list is read only when opened ([CPT-10](CPT.md)). Fourteen days.
- Opening it is what marks things seen. An invite left alone stays answerable until the film ends.
- Since 2026-12-24 the way in is the avatar, which carries the count; the row in Your things and the dot on the Room tab are gone ([APP-43](#app-43--your-things-leaves-the-room-taken--2026-12-24--santhosh)).

### APP-29 · One route for WIRE up `TAKEN` · 2026-12-22 · Santhosh
His words: pressing WIRE up on the cassettes under I want to watch "takes to different screens and different routes and behaves differently". "If Im starting a movie from the app or website, it should first detect the extension, and then detect if the movie is loaded in the browser, and then extension carries the tasks with the phone saying 'Follow the instructions on the extension', and everything else remain the same."
- Before: the website cassette opened a Watch window that only played a sample, some links opened an older "Who is watching?" box, and the phone went to its own recording page. None of them looked for the extension or the film.
- Now one window (`web/shared/wirestart.js`) on the website and in the phone app, for a signed-in viewer: 1 Extension, 2 Film, 3 Follow the extension. Signed out, the sample window stays.
- The press is kept on the server (`backend/start_api.py`, one record a viewer, 20 minutes) with the choices already made. The page, the phone and the extension all read that one record.
- When the film is not open: "Open it in <device>" with the small plain line "Extension opens the movie in <device>" (his wording), and "I will open it myself". "I just want the steps to be clear."
- The extension opens the service's own search for the film's name. It cannot know a film's page on a service, sign in, or press play. A service it has no address for says "Open it yourself".
- Another film is playing: the window asks ("WIRE up Whiplash" or "Keep waiting for Sinners"). It never guesses.
- No repeats: "the extension should not repeat questions again, like Splices or anything". The film card skips "WIRE up?" and shows Just me or Splice as already chosen ([EXT-16](EXT.md)).
- WHEN in I want to watch opens on Now ("primarily, for when someone wants to watch it immediately or triggering the watch from phone"); Later keeps the calendar. With Now the last key is WIRE up and nothing is booked.
- The way out, kept small: "Watching on a TV or in a cinema?" (the phone records by itself; it cannot see the film, so a late start or a pause drifts). His yes to that name.
- A booked Watch on the What's next cassette starts with its own booking's choices.
- The phone is checked too (audit of 2026-12-22, his "Fix 4"): on the website the window has a Phone row before the film. With the extension and no phone app it stops there and offers "Get the app" or "WIRE up without my phone", so nobody first hears of the app at "Pocket your phone, tap it twice". A phone that is signed in but closed gets "Open Scenapse on your phone" and does not block.
- From his phone the same evening: "shouldn't it give me the option to click open it on chrome..?" A cassette pressed straight from What's next, or "At home, another way", carries no service, and the window only waited. It now asks "Open it in <device>, on" with up to six choices (the film's own services, else the ones the extension can open); one tap sets the service and opens it. "I will open it myself" still waits.
- And: "why does the WHERE AND WHEN show now below them on the left?" The step being picked said "Now" (meant as "you are here") and WHEN was ticked "Now" before it was reached. The step being picked says "Pick"; WHEN counts once it has been looked at; a locked step stays solid so the tape never shows through its words.
- The ticket is one colour: "why is the right container of diff color - we can make it have the same color as the left is, and why is there dashed lines on the left". The whole window wears the left side's tone, the foot has no band of its own, and the dashed track behind the steps is gone (only the done part of the line is drawn).
- One hand-off, never a second scan (his "The two codes is bad"): a booked Splice keeps its seats on the night. Taking a seat is the agreement to share the Reel (`plan_seats.consent_ms`); when the host's Splice opens it is tied to the booking (`splices.plan_id`), and a seated friend is let in when their phone next checks in. The four letter code on the film card is for walk-ins. Not let in: a friend with a Watch of their own running, one who left, one the host took out.

### APP-28 · A viewer's own Splices wear the Splice card `TAKEN` · 2026-12-22 · Santhosh
Until seq 151 the card (tabs, the Reel, the window) was drawn for the samples only: a viewer's first real Splice sent the samples away and showed a plain row. His go: "do it. but the new cards should have the film's color philosophy and posters."
- One deck, two sources. `web/house.html` holds the samples until `shared/live.js` hands it the viewer's finished Splice Watches (`ScenapseHouse.real`); then the deck is theirs, on every surface (laptop, phone browser, the apps' split House).
- Each tab carries the film's poster (a letter on the film's colour when there is none), and the open tab and its card take the colour read from that poster ([BRD](BRD.md), shared/palette.js), exactly as the samples do.
- What it found is the agents' lines (`GET /api/splices/{id}/lines`, backend/AI.md): the headline is the line under the Reel, each Sync and Async is a row with its film time. The count in the small card comes from those rows.
- The Reel is the viewer's own, with a mark where each Sync and Async falls. Only the viewer's own body is on their device; other people reach the card as written lines, never as readings. So the Us and World switch and Wind up (which lay everyone's lanes side by side) step aside for a real Splice.
- Before the lines exist the card says where the Splice stands in two words (Being built, Recording, No scene map) with the one line under the Reel; the host gets Release now there. Who left is one line under the rows. SpliceCast is a key in the card's header; the bin (leave) sits beside it as before.
- `OPEN` A truly joined Reel for a real Splice needs every member's lane sent to every member: a consent decision first, then a server answer. Not built.
- `OPEN` World's View for a real film waits for the World itself (200 shared Watches).
- Tests: `tools/qa/app-split.test.js` hands the deck four Splices in the shapes the live files give (ready, one Sync and a person who left, being built, no scene map) and measures the small view and the window on every phone size.

### APP-55 · SpliceCast is a couch `OPEN` · 2026-12-30 · Santhosh
His design (26 Dec): when a Splice Watch ends everyone is "seated" on one couch and "their cassette (phones) are the mics". His "build it", 30 Dec; the look on a real phone and the readings marked below wait for his yes. Replaces the card deck of the first SpliceCast.
- The I side of a Splice cassette opens the couch over the page (`web/shared/splicecast.js`): a seat each with the viewer's letter, whose turn it is, who is away, and three pips for answers given.
- Each viewer holds question blocks about the others, never about themselves. A block is exactly the size of the cassette's window. On your turn you pull one down into your cassette and hold the cassette to ask; the one it is for holds their own cassette to answer, or taps it to type. Swipe down sends, swipe up puts a block back or starts the words again. No keys: one quiet line under the cassette names the next gesture until it has been done once.
- Every phone hears only its owner. A question waits on the answerer's cassette if they are away (his: anyone can leave and come back).
- The cassette is the film's own, a still from the cassette engine opened on side A with only the film's name left on it; held, it turns upright and fills the screen as the mic.
- The window at rest shows the viewer's own Reel and nothing of anyone else's: a question asked to them lights its scene, their words send the Introspect's waves round the Spoken reel, and their answer is written on it. Asking, and friends' exchanges, change nothing in it.
- An answer shows in the window ("M answered" / "You answered"), then drops into the Script ("Saved to script"). The Script lists every line like dialogue; a tap on a line shows the question and who asked.
- ChitChat is a switch beside Done: the same couch with no questions and no turns; hold to talk or tap to type.
- Done shows the viewer's own words and two ways on: "Use these as my Introspect" (the REelVIEW starts) or "Introspect on my own". With nothing said: "Nothing to carry over", and the couch or a solo Introspect.
- Built as assumed, his yes pending: turns bind Questions only and skip anyone away; a turn nobody uses passes after a minute; the words land on the Reel once the sent waves have run; a SpliceReel does not wait for two answers each.
- Not built: choosing voice or text on joining, the host choosing which phones record, correcting a transcript later, a laptop layout of its own (the phone layout sits centred in a column).
- Server: [BE-25](BE.md). Test: `tools/qa/splicecast-couch.test.js`.

## Booth

### APP-17 · What the Booth holds `TAKEN` · 2026-12-04 and 2026-12-05 · Santhosh
Ask your Rack ("What do you want to ask your Rack?": blush field, dark text, red send). Mixtapes: one player card, then "Scenes on this tape". Before you watch, the pencil call: a pencilled Reel, then WIRE up. The Booth mic: tap to talk, hold, any press sends, 30 s cap, errors in plain words. On phones the CritAIque card stacks (caption, four-film strip, figure and unit, line) because large text squeezed it side by side.

### APP-18 · CritAIque and CritAIsism `TAKEN` · 2026-12-05 · Santhosh
The Critique key sends a cassette to the Booth; results get Save; saved criticism lives in the Room as CritAIsism. Symbol: a magnifying glass over one reel, tape outside the lens, dashes for words inside. The "AI" in both words is tinted ([VOC-13](VOC.md)).
- Removed on desktop (2026-12-06): the CritAIsism wash and the AI ring.

### APP-50 · A booked Watch in the way of a new one `TAKEN` · 2026-12-25 · Santhosh
His ask: "If I have already booked a movie for day X at 11:30 AM, the app shouldn't allow me to book another movie until the end time of the first one ... it should first tell me that I have another watch booked whose runtime clashes with this, and it should suggest the next time (with one hour break) or let me go ahead and book it". Built to that; the look and the reading below wait for his yes.
- A Watch runs from its start to its start plus the film's length, two hours when the length is not known. Only Watches the viewer hosts or has taken a seat in count; an invitation not yet answered does not.
- In BOOK, under the recap: "Clashes with", the Watch in the way with its poster and its start and end, and two keys. "Move to" takes the next free start, an hour after the Watch in the way ends, on a quarter hour, and past any other Watch it would run into. "Keep" books both. The Book key waits until one is picked.
- Changing a booked Watch is checked the same way, never against itself. Now (WIRE up right away) is not checked.
- The check is made in the browser from the viewer's booked Watches, read afresh when the window opens; the server still takes any time. Test: `tools/qa/watch-clash.test.js`.
