# Changelog

What shipped when, newest first. Times are US Eastern. What each number means, and how to read one in a bug report: [VERSIONS](VERSIONS.md).

## The numbers in one minute

| Number | Example | Means | Live on 2026-12-19 |
|---|---|---|---|
| Site seq | seq 141 | Website build; raised with every handed-over UI change. The phone apps run the same screens. | seq 141 |
| Extension | 0.3.27 | Chrome extension version | 0.3.25 |
| Android app | 1.0 (2026121306) | Product version plus the build's date and hour (UTC), never below the last release ([OPS-17](decisions/OPS.md)) | 2026121006, built on the laptop on 2026-12-10; CI builds start once the signing key is in the repository ([OPS-19](decisions/OPS.md)) |
| iPhone app | 1.0 (2026121306) | Product version plus a date-hour build number | built on the Mac, not in a store |
| Host release | v40 | One per deploy on Fly.io | v40 |
| Product | 1.0 | One line for the whole product, from the file `VERSION` | 1.0 |

## Waiting to ship

Prepared and tested, not on `main`. Each round needs the owner's typed word ([OPS-05](decisions/OPS.md)).

| Branch | Prepared | What it holds |
|---|---|---|
| `release-next` | 2026-12-19 | One release: seq 142, the Lights Off contrast pass; seq 143, "I want to watch" under What's next, where a film plays, booking a Single or Splice Watch with seats, a reminder and the calendar, the ticket on Ready to WIRE ([APP-20](decisions/APP.md), [BE-14](decisions/BE.md)); faster site checks (parallel jobs, no repeat run on main for a tree its PR already passed) |
| `watch-notifications` | 2026-12-19 | Seq 144: a Notifications page in Profile with one switch per kind, reminder times you pick (several per Watch, in minutes, hours or days), "your Introspect is waiting" once when a Watch ends, browser notifications while a tab is open; Android and iPhone native level 2 (reminders on the phone's clock, seat and Introspect notes), which needs new app builds ([APP-21](decisions/APP.md), [BE-15](decisions/BE.md)) |
| `book-a-watch` | 2026-12-19 | Seq 145, on seq 144: booking is one chain of vertical steps (HOW, WHERE, WHEN, WHO, BOOK) with a whole calendar, typed theatres with a dropdown, reminders and the calendar in BOOK; booking plays a cassette in the film's colours that winds a strip of paper into the ticket; a new ticket with the poster, an ADMIT stub and a BOOKED stamp ([APP-22](decisions/APP.md)) |
| `lights-off-velvet` | 2026-12-19 | Seq 146, on seq 145: Lights Off is a velvet black (#130102) with cards one quiet step lighter (#260B0C) and sheets one more (#321112), all in the velvet's hue; no thin edges ([BRD-17](decisions/BRD.md)). In both modes, no dividing lines and no borders on containers and cards ([BRD-18](decisions/BRD.md)) |
| `want-watch` | 2026-12-20 | Seq 148, on main (after seq 147): "I want to watch" is a ticket you fill in (red stub, the field, a Suggest stub in CritAIque's colours) instead of a line of text; Suggest opens CritAIque's picks (a panel on laptops, a sheet on phones), or with fewer than 3 REelVIEWs how many so far and the films watched most this week; dropdown titles are smaller and wrap to two lines ([APP-23](decisions/APP.md)) |
| `one-look` | 2026-12-22 | Seq 150: one look across the extension, the phone app and the site. One Lights On palette everywhere, the app's top wash on the desktop, one red main key, the phone recording page and its Ready screen in the app's look, account, sign-in and browser recording pages in the app's colours, "WIRE up" and "Watched" on the Watch window ([BRD-21](decisions/BRD.md)); extension 0.3.24 ([EXT-15](decisions/EXT.md)) |
| `app-split` | 2026-12-22 | Seq 149: in the phone apps the House and the Booth are split screens with windows ([APP-25](decisions/APP.md)); tabs stay alive in the apps, so a tab change no longer reloads the page ([UI-29](decisions/UI.md)); the split screens fit every phone by measuring, down to small phones where the Splice is its tabs and its viewers; a tab frame reaches the phone through the top page; the phone's Back closes what is open, then goes to the Room ([APP-26](decisions/APP.md), the Android half arrives with the next app build); "Or try these" over the three small cassettes ([APP-27](decisions/APP.md)) |
| `clean-pages-tab-line` | 2026-12-22 | Seq 163: a signed-in viewer's pages open clean, and a sample shows only when asked for, one switch per part ([APP-38](decisions/APP.md)); each empty part is its own blank object. On phones each page has a line that rides the tab bar and travels with the lit pill, which now glides from tab to tab, and the bar sits lower ([APP-39](decisions/APP.md)). `web/shared/clean.js`, `web/shared/tabline.js`. Test: `tools/qa/clean-pages.test.js` |
| `clean-pages-fixes` | 2026-12-22 | Seq 164: fixes to seq 163 from a real phone. A tab change no longer reloads the page behind (the line's position notes counted as a change, `web/shared/tabs.js`), and the app's font passes look only at what was added (`web/shared/app-phone.js`). The blank Splice card and the Booth's blank cards fit every phone and text size; the question ideas are back and asking one before a first Watch never answers; See a sample fills Saved in place; See a sample keys keep clear of the bug key ([APP-38](decisions/APP.md), `web/shared/clean.js`). Laptops get the page line, always under the middle of the tabs ([APP-39](decisions/APP.md), `web/shared/tabline.js`). |
| `heading-gaps` | 2026-12-23 | Seq 169: one set of gaps under headings on every phone page: a title row sits 2 above its first part, a section heading 8 above its part ([APP-41](decisions/APP.md)). Test: `tools/qa/heading-gap.test.js` |
| `padding-sweep` | 2026-12-23 | Seq 168: a padding and alignment sweep of every screen on a real phone's setup (384 x 832, the phone's text at 125%). The Room's question fits its line before the lamp (`web/room.html`). A Ready to WIRE row puts its state under a name that wraps, the avatar sheet's links wrap inside the sheet, and the gadget chips fit (`web/shared/app-phone.js`, `app-phone.css`, `consent.js`, `profile.js`). The Cassette page's cassette starts under the Back line, and full screen its canvas is larger than its box, so a turning cassette is no longer cut by a rectangle (`web/cassette.html`). Before you watch shows whole film names with level Runs lines (`web/shared/app-split.css`). In the ticket's window the dates sit in the middle of their cells, the month stays on one line, the film name keeps its tails and the step words no longer break (`web/shared/plan.css`). Account, legal and support pages keep their header links on one line, without the dividing line (`backend/pages`). On phones every heading starts where its cards start, on the Room, the House and the Booth ([APP-40](decisions/APP.md), `tools/qa/heading-edge.test.js`). New test `tools/qa/text-125.test.js` holds the larger-text setup. |
| `wire-up-close-key` | 2026-12-22 | Seq 165: fixes to the WIRE up window from a real phone ([APP-29](decisions/APP.md)). The close key is a drawn cross centred in its circle, and the circle sits on the window's own margin (it stuck out 8 px past the rows). The last row's disc no longer prints "undefined" while the window is still looking. The window takes its width from the screen when the page behind has grown wider than it. A service that is a channel inside another reads plainly, "HBO Max on Prime Video" (display only). `web/shared/wirestart.js`, two position checks and one wording check in `tools/qa/wire-start.test.js`. |
| `splice-card-ember` | 2026-12-23 | Seq 167: the blank Splice card wears velvet into ember in Lights Off and the peach of the top wash in Lights On ([APP-38](decisions/APP.md)), and the Sample key beside CritAIque keeps its cross at larger text: it tightens first and only then gives up its word (`web/shared/clean.js`). In the full World's View on phones the seats stand at the foot, after the last film (`web/shared/app-split.css`). The Room's "Take one for a spin" label is a small heading in the heading font ([APP-37](decisions/APP.md)). |
| `lights-off-ember-cards` | 2026-12-23 | Seq 170: in Lights Off every card and container in the Room, House and Booth wears velvet into ember ([BRD-22](decisions/BRD.md)); a film's Splice keeps its own colours and Lights On is unchanged. On phones the Splice tab row runs to the screen edge, so the second tab is no longer cut square (`web/shared/app-phone.css`). |
| `window-gaps` | 2026-12-23 | Seq 171: on phones the ticket window, the WIRE up window, Profile and Notifications keep the pages' gaps: a heading 8 above its part, parts 8 apart, a new group 24 down ([APP-42](decisions/APP.md)). Test: `tools/qa/window-gap.test.js` |
| `lights-off-ember-cassette` | 2026-12-23 | Seq 172: round two of [BRD-22](decisions/BRD.md). In Lights Off the Cassette page's card (Watch, Introspect, Retrospect, Explore) wears velvet into ember with its tiles one step lighter, as do the Room's older cards and the Splice cast card. Lights On is unchanged. |
| `reel-sideways` | 2026-12-24 | Seq 195: the unspooled Reel runs sideways on every screen ([CAS-23](decisions/CAS.md)). Unspool pays the tape out into one strip you move along: zoom from the whole Reel to an Arc, the scenes and one magnified scene; play, back and forward; Overdub on any scene; a flip that stands the Reel upright with every scene and View listed. The scene's name and the film's line sit above the tape, the viewer's words under it, and the headline turns from the Main View into the scene's View. In the phone apps the View and the keys stay put while the Reel scrolls. Unspooled on a phone the page does not scroll under the Reel and the foot is one quiet row: W I R E as letters, Spool back beside it, no three dots. On a real Watch every scene takes an Overdub: the server keeps words for a scene with no line, or a stretch outside the map, and serves them at once (`backend/ai_api.py`). New files `web/shared/reelflat.js` and `reelflat.css`. Test: `tools/qa/reel-flat.test.js`. |
| `reel-one-flow` | 2026-12-25 | Seq 204: on phones the Reel leaves the cassette and comes home in one continuous move ([CAS-23](decisions/CAS.md)). On Unspool the Reel travels out of the window at its own size, the Main View lifts off it into the headline, and the tape straightens into the flat Reel; the cassette eases to its small size on the same clock. Later visits run the same move in about 1.3 s, and Spool back runs it home in about 1.1 s. In full screen the card's own keys sit above W I R E (one set of keys), shown from the first open, and Unspool and Spool back trade places in one glide. The press no longer stalls the page as long, and the keys' styles follow a class instead of a rule that restyled the whole page on every animation frame (Cassette page and Room). The 3D cassette's camera eases out of its window when it is not turning. |
| `reel-rest-keys` | 2026-12-25 | Seq 202: on the Cassette page ([CAS-23](decisions/CAS.md)) Retrospect at rest no longer shows the Unspoken and Spoken pair, a cassette wound before stays quick on later visits, and on phones in full screen the Reel's keys sit between the cassette and W I R E with a wound cassette shown whole. |
| `reel-phone-fixes` | 2026-12-25 | Seq 200: the unspooled Reel after a first evening on a real phone ([CAS-23](decisions/CAS.md)). On a phone the top row and the cassette stay whole on screen and the page does not move. The Reel waits whole under the Main View, and Play moves in on the first scene. The Main View rises in once as the tape pays out. Wind up, Unspool and Rewind are quick after the first time, Spool back always is, and a tap on the cassette or a swipe down the page spools back. Quiet scenes hold longer in play, a change of scene is one eased slide with one scene's words at a time, and no neighbour's name sits in the words. A finger held on an Arc of the small Reel opens it out to drag from scene to scene. The Overdub field sits whole inside the Reel. |
| `lights-on-sweep` | 2026-12-24 | Seq 180: Lights On sweep ([BRD-23](decisions/BRD.md)). The Share key beside Spool back no longer fades into the card on a laptop (a phone-only rule gave it the dock's light ink). The W I R E bar turns white with dark letters and a red lit letter in Lights On; the phone's Spool back dock and the down key follow it. While the tape is unspooled on a laptop the poster steps back behind a cream veil so the Views can be read on any poster; over a poster the way back, the film's name and CritAIque ride one white bar in dark ink. Small labels that were dimmed twice keep the muted ink at full (Gadgets, Seen before, tags, counts, the World label, the theatre or streaming switch, the optional marks on the extension's sign-in page). Test: `tools/qa/lights-on.test.js`. |
| `sample-retrospect-line` | 2026-12-24 | Seq 177: a sample cassette with no REelVIEW says so in R, with the button to The Conjuring ([CAS-05](decisions/CAS.md)). The card held only a Sample mark, which the page hides, so it stood empty on Rock On!!, Whiplash, La La Land, Almost Famous, Sing Street and Inside Llewyn Davis (`web/cassette.html`, renderNA). On phones the line stays clear of the share button. Test: `tools/qa/sample-r.test.js` |
| `rack-press` | 2026-12-24 | Seq 198: a cassette in the Rack answers the finger with a press the moment a touch lands, and a tap that slips a few pixels still opens it ([APP-45](decisions/APP.md)). A sample shown in a signed-in Rack reads "Sample" whole on phones, and the card under it is a blank cassette with no second Rack symbol. The film name on a ticket and on the booking cassette keeps the tails of its letters (g, j, p, q, y were cut), and a name too long for two lines ends in three dots after a whole word ([APP-22](decisions/APP.md)). |
| `heading-i-phones` | 2026-12-24 | Seq 197: the i beside a heading is back on phones ([APP-46](decisions/APP.md)). One rule hid it everywhere but the laptop, so Rack, Splices and World's View had nowhere to say what they are. Mixtapes and Before you watch share one i beside the Booth's switch, for the part that is lit. Each i keeps its tap area clear of the Sample key, the Rack's count and the tabs; on a tight row the tab icons, the count and the Sample key's cross give way first. Signed in, the i also carries Show samples, as on a laptop. Test: `tools/qa/heading-i.test.js` |
| `poster-under-status-bar` | 2026-12-25 | Seq 210: on phones the Cassette page's poster runs up behind the status bar. At rest the strip under the clock is clear, so there is no band of plain colour above the poster; once the page moves the strip comes back frosted in the veil's colour, so nothing slides under the clock. |
| `reel-one-state` | 2026-12-25 | Seq 209: the Reel keeps one state ([CAS-23](decisions/CAS.md)). Leaving Retrospect with the Reel unspooled no longer leaves W I R E narrow and the keys hidden on every tab after: the foot row, its hold, the page lock and the keys are all set from the Reel's own state in one place, and leaving R ends whatever move was under way. The Unspool key has one gate, so a second tap mid move or a tap while it still winds is dropped. New test `tools/qa/reel-walk.test.js` walks the page (his path, every action from every resting state, the same actions mid move, random walks); its quick cut blocks a release in the pipeline. |
| `ticket-watch-details` | 2026-12-25 | Seq 208: the ticket is the Watch's details, printed ([APP-52](decisions/APP.md)). On phones the whole poster is the left half and the name with When, Where and With is the right half; values are bold and the calendar shares the reminder's line. The fade under the picture is gone. A film a viewer is invited to has its own cassette under a yellow "A seat for you" strip, and the QR page wears the same ticket. |
| `booked-late` | 2026-12-25 | Seq 206: a booked time that has passed with no Watch seen says "Still on?" after 15 minutes and "Pick a new time" after an hour, steps behind the bookings still to come, and no longer blocks a new booking ([APP-51](decisions/APP.md)). On phones the strip slides away with the shelf and uncovers "Take one for a spin"; between booked cassettes it changes size and fill smoothly. The ticket's picture on phones is the film's wide one and melts into the paper. |
| `booked-many` | 2026-12-25 | Seq 202: every booked Watch has its own cassette in front of the shelf, soonest first, up to five ([APP-49](decisions/APP.md)). Before, only the first booking showed. With two or more the "Coming up" strip stacks its ticket marks, stays over the booked cassettes and counts down to the one in front; a tap opens that ticket, with a dot for each ticket and a swipe to the next. |
| `booked-strip` | 2026-12-25 | Seq 201: a booked Watch no longer covers "What's next?" on phones ([APP-48](decisions/APP.md)). The strip that hung under the Ready to WIRE bar now stands on the left where "Take one for a spin" is, with a ticket mark, "Coming up in 13 hours" and an arrow; a swipe to the next film brings the heading back in its place. The booking is an extra cassette in front of the shelf, so Sinners and the other films stay; on laptops it takes the big cassette and that film heads four small ones. |
| `ticket-print` | 2026-12-24 | Seq 199: booking a Watch prints the ticket ([APP-47](decisions/APP.md)). The film's own cassette, poster on the whole face, sits still and feeds the ticket out a line at a time, then leaves; about 2.3 seconds, with no bounce or tilt. It replaces the cassette that wound a strip of paper. The film's name is whole on the cassette and on the ticket, where a long name takes a third line and is never shortened. Tests: `tools/qa/ticket-print.test.js`, `tools/qa/ticket-title.test.js` |
| `shelf-refresh` | 2026-12-24 | Seq 191: the "Take one for a spin" shelf swaps out films the viewer has seen ([APP-44](decisions/APP.md)). A Watch in the Rack, a booked Watch or a film in Seen before sends that one cassette away and one of the films most watched this week takes its place, with its picture, its kind and its catalogue number; the other cassettes keep their films and places. A fresh film stays until it has been seen too. New server answer `GET /api/shelf` (no AI). Tests: `backend/tests/test_shelf.py`, `tools/qa/room-shelf.test.js`. |
| `watch-card` | 2026-12-24 | Seq 190: the Watch card of the Cassette page reads as one arrangement on every cassette ([CAS-25](decisions/CAS.md), `web/cassette.html`). On phones the poster stands whole in the left column beside When, Where and With, and Recorded by closes the card on one line. Viewers are letters only, gadgets are icons with no words, and the time and the length each keep a line of their own. One i, beside With, says what kind of Watch it is; a Splice wears the Splice icon there. The kind line and the sample's Unspoken block are gone, and Sample sits under the sample's card. A real Watch says what recorded it, read from its cassette (`web/shared/live.js`): the phone, a watch, earbuds, and the laptop when the extension kept the film's clock. Checked in `tools/qa/watch-card.test.js`. |
| `things-move-tablet` | 2026-12-24 | Seq 193: the top bar on tablets and narrow browser windows (641 to 860 wide) after seq 189. The avatar was squeezed and the phone sheet's Notifications and Profile rows showed in the bar as loose words; those widths now get the laptop's avatar menu and count ([APP-43](decisions/APP.md), `web/shared/hub.js`, `web/shared/profile.js`). Test: `tools/qa/things-move.test.js` gains 700, 768 and 860 wide |
| `things-move` | 2026-12-24 | Seq 189: Your things leaves the Room ([APP-43](decisions/APP.md)). Gadgets sit in Ready to WIRE, with Earbuds as a fourth row and a Pair key on the ones that pair through the phone. The avatar wears the count of new notifications and opens Notifications and Profile (a sheet on phones, a small menu on laptops). Profile opens on Taste, Where you watch and Seen before with a "Bring your films" key; the notification settings stay in Profile. `web/shared/hub.js`, `profile.js`, `appbar.js`, `live-setup.js`, `app-phone.js`, `web/room.html`. Test: `tools/qa/things-move.test.js` |
| `rack-cassettes` | 2026-12-24 | Seq 196: a cassette in the Rack shows its poster, its title and its own Reel, opens on one tap, and on phones gives way to its keys (CritAIque, Splice, Delete) on a drag to the left or a hold ([APP-45](decisions/APP.md)). The empty Rack is one blank cassette with "See a sample" by the heading. Laptops: a click opens, the deck keeps the cassette last pointed at. Test: `tools/qa/rack-cassette.test.js` |
| `headline-experience-words` | 2026-12-24 | Seq 188: the Conjuring sample's Main View reads "The clapping game had you before the first scare did." (`web/shared/reelview.js`). The old line counted scenes and named the cellar as something the Reel added, though the sample viewer talks about it. The agents' headline is held to the same shape in code ([CAS-12](decisions/CAS.md)): `voice_gate.check_headline` refuses a headline that counts, names a part of the app, reports what the viewer talked about or left out, or runs to two sentences; the Writer's slot note says so too. Checked in `ai/agents/test_headline.py` (no model, no cost). |
| `cassette-hold-and-hint` | 2026-12-24 | Seq 182: zoom on the cassette, and two fixes to the Cassette page on phones. The cassette at rest zooms up to 3x: pinch, two-finger move and double tap on phones in full screen; trackpad pinch, double click and three small keys on laptops; it is drawn again at each size so it stays sharp ([CAS-22](decisions/CAS.md), `web/cassette.html`). "Hold it to feel the beat" works wherever the cassette's window is held: a hold only counted on the Reel's tape, a small disc in the window, so a second hold on the hub or beside the Reel did nothing. The first beat lands as the hold takes, the rings beat with the phone, and each pulse is long enough for a phone's motor (`web/shared/reelview.js`). The line "Drag to turn it" sits above the arrow that leaves full screen and no longer hides it for six seconds (`web/shared/fingers.js`). Tests: `tools/qa/cassette-hold.test.js`, `tools/qa/cassette-zoom.test.js` |
| `cassette-reel-on-every-turn` | 2026-12-23 | Seq 175: the Reel stays in the cassette's window on every letter. It was lit only on R, so a turn from W to E or back passed side B with an empty window (`web/cassette.html`, setSlot). The engine still hides it whenever side B faces away. Checked in `tools/qa/text-125.test.js`. |
| `cassette-no-shadow` | 2026-12-23 | Seq 174: the 3D cassette casts no shadow. The soft shadow drawn behind it followed the cassette's outline, so it moved with the sides during a turn; his call: "i think removing is the best". One switch in the engine (`web/shared/cassette3d.js`, the shadow plane is never shown). |
| `lights-off-ember-panels` | 2026-12-23 | Seq 173: [BRD-22](decisions/BRD.md) reaches the panels that open over a page. In Lights Off the avatar menu, film list, Ready to WIRE panel, ticket window and the smaller sheets wear velvet into ember; the WIRE up window's rows do too. The Cassette page's big card goes back to its dark colour and the boxes inside it keep the ember. Lights On is unchanged. |
| `room-first-question` | 2026-12-22 | Seq 162: the Room asks "What's first to WIRE up?" until the viewer starts a WIRE up, then "What's next?" ([APP-36](decisions/APP.md)); the suggestion cassettes carry one small label, "Take one for a spin", on phones too ([APP-37](decisions/APP.md)). Test: `tools/qa/room-first.test.js` |
| `popup-want-line` | 2026-12-22 | Seq 159, extension 0.3.27: "I want to watch" in the extension popup ([EXT-18](decisions/EXT.md)): the Room's ticket line, between Ready to WIRE and the Rack. Enter opens the Room with the film in its line and the film list open. Two fixes from his phone ([APP-29](decisions/APP.md)): the ticket's steps no longer say "Now" under the step being picked or under WHEN before it is reached, and WIRE up on a cassette with no known service asks "Open it in <device>, on" with the film's services, one tap to open. The ticket window is one colour, without the dashed track behind its steps. |
| `house-shows` | 2026-12-22 | Seq 161: the House and the Booth show again for a signed-in viewer. Since seq 155 the Notifications panel styled the bare class `hb`, which is also the class of the House page's main area, so the page was drawn as a hidden side panel once it loaded. The panel's styles now name its own element (`shared/hub.js`). Test: `tools/qa/house-shows.test.js` |
| `avatar-key` | 2026-12-22 | Seq 160: on phones the three dots leave the tab line ([APP-35](decisions/APP.md)). The viewer's avatar, a velvet disc at the top right beside Ready to WIRE, opens House lights, Signed in and Open Scenapse on the web; the Room's pendant hangs from its middle. The tab bar is solid in both lights and takes the full width. Ready to WIRE keeps its words whole and its gadget icons beside the avatar. Test: `tools/qa/app-avatar.test.js` |
| `wire-up-route` | 2026-12-22 | Seq 154: one route for WIRE up ([APP-29](decisions/APP.md)). WIRE up on any cassette, on the website or in the phone app, opens one window with three checks: the extension, the film, follow the extension. Two keys when the film is not open: "Open it in <device>" (the extension opens the service's search) and "I will open it myself". The phone ends on "Follow the instructions on the extension". "I want to watch" opens WHEN on Now and ends on WIRE up. A small way out: "Watching on a TV or in a cinema?". On the website the window also checks the phone, so a viewer with the extension and no app hears it before the film step ("Get the app" or "WIRE up without my phone"). A friend who took a seat in a booked Splice is let in from their phone on the night with no code; the four letter code is for walk-ins. With extension 0.3.25 ([EXT-16](decisions/EXT.md)) |
| `splice-invites` | 2026-12-22 | Seq 155, on seq 154: a seat by scan or link ([APP-30](decisions/APP.md)). WHO gains "Share a QR" so the host can book without waiting; one code a Splice from before Book until the film ends; a friend's page at /s/CODE to take the seat or pass, and to join from it with no account; seats fill in on the ticket and the host can take one back or make a new code. Notifications in Your things with a count and a dot on the Room tab ([APP-31](decisions/APP.md)). A seat by name for a Watch within three hours also sends one email ([BE-16](decisions/BE.md)). New: `backend/invite_api.py`, `web/seat.html`, `web/shared/hub.js`; 7 routes; tables `plan_codes`, `plan_blocked`. |
| `iphone-check` | 2026-12-22 | iPhone only, no site change: the compile check asks a different pool of Macs on each try and retries by itself when none was free ([OPS-20](decisions/OPS.md)); a hand-started upload to TestFlight that waits for the Apple keys, and privacy manifests in both apps ([OPS-21](decisions/OPS.md)); the iPhone app passes on its Apple Watch app's version with each ping ([OPS-18](decisions/OPS.md)) |
| `same-room` | 2026-12-22 | Seq 156: a booked Splice is for one room, said on the ticket and on the friend's page, kept as one switch on the server; a friend on an iPhone or iPad is told before taking a seat that there is no public app to record with ([APP-32](decisions/APP.md)). |
| `sample-watch-delete` | 2026-12-22 | Seq 157: a sample Watch recorded on the device (from the practice Watch window) can be deleted from the Rack like any other cassette of your own; it is erased on the device and the server is asked nothing ([APP-33](decisions/APP.md)). Test: `tools/qa/room-delete.test.js` |
| `rack-line-grounded` | 2026-12-22 | Seq 158: the CritAIque line above the Rack is never the sample for a signed-in viewer. With no real Watch (a sample Watch kept on the device does not count) the place is empty ([APP-34](decisions/APP.md)). Test: `tools/qa/room-line.test.js` |
| `any-film` | 2026-12-22 | Server only, no seq: any film start to finish ([AI-29](decisions/AI.md), [AI-30](decisions/AI.md)). The catalogue match is checked by name and by the length on screen; a remake gets its own entry, subtitles and scene map; a film with no subtitle file is tried again for 48 hours, first from the lines the viewer's own player showed, then from the subtitle service; the service's daily limit is respected and an account can be set for a larger one; adverts in subtitle files never reach a model. New test `backend/tests_ai/test_any_film.py`, in CI. |
| `sleep-safe-watch` | 2026-12-22 | No seq change, extension 0.3.26: a laptop that sleeps or goes offline mid-film keeps one whole Watch ([BE-17](decisions/BE.md), [EXT-17](decisions/EXT.md)). A Watch the server closed after 20 quiet minutes opens again when the film carries on, friends in a Splice with it; the time asleep is a stall, never film played; the extension keeps following through the sleep and lets go, with its chip, only when the Watch is over for good |
| `own-splice-card` | 2026-12-22 | Seq 151: a viewer's own Splices wear the Splice card the samples taught, on every surface: a tab with the film's poster, the card in the film's colour, their own Reel marked where each Sync and Async falls, the agents' lines as the rows, and where a Splice stands while it is being built ([APP-28](decisions/APP.md)). The plain list of rows is gone from the House. |
| `booth-phone-fixes` | 2026-12-22 | Seq 152: four fixes to the split Booth from his phone ([APP-25](decisions/APP.md)): the words in the Mixtapes pill sit in its middle, the count no longer takes the New tape slot for a tape, the square behind the ask bar's corner is gone, and the wait for a real answer says what is happening instead of showing an empty card. |
| `film-list-shape` | 2026-12-22 | Seq 153: the film list under "I want to watch" is a whole shape on every screen ([APP-23](decisions/APP.md)): no longer cut straight across a row where the Rack begins, it ends on a whole row above the keyboard and the tab bar and scrolls inside itself. |
| `loose-ends` | 2026-12-22 | Backend only, no seq: a deleted ViewerName rests for 30 days, a deleted friend's name leaves the host's feed, the server's builder pages are closed, robots.txt, frames by Scenapse pages only, cheaper QR pictures and extension zip, the website keeps a sign-in for 30 days ([BE-17](decisions/BE.md)) |
| `after-course-wording` | 2026-12-22 | Backend only, no seq: the Privacy, Terms and Support pages and every footer say an independent project in early testing; the course evaluation consent is retired for new viewers and stays withdrawable for those who gave it; the Privacy page names booked Watches and seats, the photo, the bug report screenshot, the seat email and the 30 day name mark; policy version 2026-12-22, so each viewer agrees once more ([BE-19](decisions/BE.md)). |
| `booking-rail` | 2026-12-25 | Seq 202: in the booking window on phones the tape that joins HOW, WHERE, WHEN, WHO and BOOK no longer runs through their words, and the film's name at the top keeps the tails of its letters ([APP-22](decisions/APP.md)). Test: `tools/qa/booking-rail.test.js`. |
| `watch-clash` | 2026-12-25 | Seq 202: booking a Watch that runs into one already booked says which and when it ends, and offers the next free start an hour after it, or booking both ([APP-50](decisions/APP.md)). Test: `tools/qa/watch-clash.test.js`. |
| `tap-44` | 2026-12-25 | Seq 209: the controls drawn 40 high take a 44 tap area and look the same ([UI-23](decisions/UI.md)): the House's Us / World switch, Wind up and Sync and Async chips, the Room's All / Single / Splice, the Cassette page's CritAIque key, the top bar's tabs and Ready to WIRE from 641 wide, the landing's section links, Sign in and the pronounce line, and the i beside Rack, Splices and World's View on phones. Four labels under 13 are 13: the dates under a Splice's name on phones, Unspoken and Spoken on the landing, "Drag to turn it" on the Cassette page, and WIRE up on the small shelf cassettes on laptops. Test: `tools/qa/tap-44.test.js`. |
| `floor-extras` | 2026-12-25 | Seq 211: three faults the layout measure found beyond the audit ([UI-23](decisions/UI.md)). On the narrowest phones a Rack date that does not fit beside three viewers drops its weekday and stays whole. Film names on the small shelf cassettes are 13 on a phone held sideways (were 12.4). The zoom readout on the Cassette page is 13 (was 12). Checked by `tools/qa/tap-44.test.js`. |

## Merged to main

| PR | Merged | What shipped | Host |
|---|---|---|---|
| 41 | 2026-12-19 11:51 | The AI job queue test keeps the worker out, so it no longer fails at random (test only) | v40 |
| 40 | 2026-12-19 10:54 | Seq 141: an open View on phones ([CAS-21](decisions/CAS.md)); on phones the count is the Rack filter ([APP-19](decisions/APP.md)); posters on Splice tabs and shell colours read from each poster in code ([CAS-01](decisions/CAS.md)) | v39 |
| 39 | 2026-12-19 10:29 | Seq 140: Ready to WIRE puts the device you are on first ([UI-27](decisions/UI.md)); extension 0.3.22 | v38 |
| 38 | 2026-12-19 02:26 | Title retry: a film name with a spaced dash is searched again with a colon ([EXT-07](decisions/EXT.md)) | v37 |
| 37 | 2026-12-19 02:16 | AI design notes: wording | none (docs only) |
| 36 | 2026-12-19 01:54 | MLOps: provenance on every AI output, a trace per model call, an AI section on /ops, the weekly AI regression and the second-reader agreement check in CI (paid, capped, off until the AI keys are added) | v36 |
| 35 | 2026-12-19 01:43 | Decision map docs (this folder) | none (docs only) |
| 34 | 2026-12-19 01:31 | Versions audit: per-Watch versions, date-hour Android codes, the Android signing check, a live check after every deploy, `no-cache` pages and scripts; extension 0.3.21 | v35 |
| 33 | 2026-12-19 01:18 | Seq 139: the site half of the bug sweep, plus two reload fixes | v34 |
| 32 | 2026-12-19 01:08 | Bug sweep: cold-start and account-state fixes in the apps, the extension and the backend; extension 0.3.20 | v33 |
| 31 | 2026-12-19 00:56 | Seq 138: Ready to WIRE waits for the account; build meta on every page | v32 |
| 30 | 2026-12-19 00:45 | Seq 137: Rack fixes from a real Android phone. The version line: `VERSION` 1.0, `GET /api/version`, one line in Profile and the popup; extension 0.3.19 | v31 |
| 29 | 2026-12-19 00:33 | Extension 0.3.18: never alters a non-streaming site | v30 |
| 28 | 2026-12-19 00:21 | Android Rack fix | v29 |
| 27 | 2026-12-19 00:08 | Touch icon: the cut-out cassette for home-screen shortcuts | v28 |
| 26 | 2026-12-12 19:02 | Seqs 133 to 136: Introspect waves, Remove from my Rack, the "left this Splice" note. Delete, hide, leave and poster routes with no AI cost. Extension 0.3.16 and 0.3.17. Cut-out cassette icons and link card. | v27 |
| 25 | 2026-12-11 23:34 | Android status bar, README "How we used AI", legal pages, REelVIEW selector | v26 |
| 24 | 2026-12-11 23:17 | Seq 132; extension 0.3.14 and 0.3.15 | v25 |
| 23 | 2026-12-11 13:23 | Seq 131: Profile colours | v24 |
| 22 | 2026-12-11 12:49 | Seq 129; iOS live-update test marker | v23 |
| 21 | 2026-12-10 23:23 | Apps round: Android native changes, the whole iOS app, `/api/app/latest` for "Update available" | v22 |
| 20 | 2026-12-10 22:45 | Seq 128 | v21 |
| 19 | 2026-12-10 10:14 | Seqs 123 to 127; clean addresses | v20 |
| 18 | 2026-12-10 07:44 | AI audit fixes: every second reader fails closed | v19 |
| 17 | 2026-12-09 09:31 | Seq 122: film history import | v18 |
| 16 | 2026-12-09 09:02 | Seqs 118 to 120: "Does it actually work?" and `/tests` | v17 |
| 15 | 2026-12-09 00:11 | Seq 117; extension 0.3.13; film finder learns titles from the crowd | v16 |
| 14 | 2026-12-08 23:43 | Seq 115: Profile, Sneak Peek, app screens; extension 0.3.12 | v15 |
| 13 | 2026-12-08 23:14 | Extension 0.3.11 (real film names, retitle route); guard filter | v14 |
| 12 | 2026-12-08 15:48 | Seq 110 | v13 |
| 11 | 2026-12-08 14:20 | Seq 108 | v12 |
| 10 | 2026-12-08 13:45 | Deploy token check and pinned flyctl: the first deploy by the pipeline | v11 |
| 9 | 2026-12-08 13:21 | Seq 106: tab swipe rewritten | v10 |
| 8 | 2026-12-08 12:40 | Seq 105: closing films sound | v9 |
| 7 | 2026-12-08 12:03 | Seq 104: the sample cassette becomes The Conjuring; AI core fixes | v8 |
| 6 | 2026-12-08 10:38 | Seq 101 | v7 |
| 5 | 2026-12-08 06:47 | Seq 100: closing films; extension 0.3.9 | v6 |
| 4 | 2026-12-08 05:41 | Seq 99: Report a bug, account pages, iPhone steps on `/get/ios` | v5, by hand (the pipeline's deploy token was rejected) |
| 3 | 2026-12-08 01:29 | Seq 80; extension 0.3.5 | none: the first pipeline deploy failed a flaky test and released nothing |
| 2 | 2026-12-07 20:00 | AI backend and agents; safeguards pack | v4, by hand at 20:55 with seq 74 and extension 0.3.3 |
| 1 | 2026-12-07 19:52 | Welcome screen in both apps, `/get` download pages, recorder hardening, site, extension 0.3.2 | |

The first deploy to Fly.io was by hand from the laptop on 2026-12-07 at 17:05 (seq 65).

## Website builds worth knowing

| Seq | What changed |
|---|---|
| 46 | V2 frozen as the untouched backup ([UI-05](decisions/UI.md)) |
| 52 | V3 handed to the phone apps |
| 59 | "V3 done"; live data wiring begins |
| 60 | Live mode only when signed in or inside an app; samples stay pixel-identical otherwise |
| 82 | Finger-following tab swipe (rewritten in 106) |
| 90 | Sign-up focus race fixed |
| 99 | Report a bug |
| 100 | Closing films |
| 104 | Sample cassette = The Conjuring |
| 112 to 115 | Sneak Peek, Ready to WIRE alerts, Profile |
| 118 to 122 | Field-tested section, `/tests`, film history import |
| 123 to 127 | Clean addresses |
| 131 | Key and chip colours from measured app conventions |
| 133 to 136 | No-AI delete and leave, Introspect waves, Remove from my Rack |
| 137 | Rack fixes from a real Android phone |
| 138 | Ready to WIRE waits for the account; build meta on every page |
| 139 | Site half of the bug sweep |
| 140 | Ready to WIRE puts the device you are on first |
| 141 | An open View on phones; the count as the Rack filter on phones; posters on Splice tabs; shell colours read from posters |
| 142 | Lights Off: every surface lifted off the house dark (waiting to ship) |
| 143 | "I want to watch": film search with places, the film window, booking with seats, the ticket on Ready to WIRE (waiting to ship) |

## Extension

| Version | Date | What changed |
|---|---|---|
| 0.2 | 2026-12-06 | Welcome and one-time sign-in code; popup with Ready to WIRE and Rack previews; optional permission per streaming site; holds the film and asks to WIRE up |
| 0.2.1 | 2026-12-06 | Server closes a Watch with the film position; rejoin the same title within 15 minutes; quiet Watches close after 20 minutes |
| 0.2.2 | 2026-12-06 | Film leader countdown before the film |
| 0.3.1 | 2026-12-07 | Splice start waits for every armed member |
| 0.3.2 | 2026-12-07 | Talks to scenapse.fly.dev |
| 0.3.3 | 2026-12-07 | QA fixes |
| 0.3.5 | 2026-12-07 | A Watch ends after 90 s paused in the credits |
| 0.3.6 | 2026-12-07 | Rack alerts and badge |
| 0.3.8 | 2026-12-08 | Consent gate; Privacy, Help and Account links |
| 0.3.9 | 2026-12-08 | Report a bug |
| 0.3.10 | 2026-12-08 | Netflix loop fix |
| 0.3.11 | 2026-12-08 | Real film names; retitle |
| 0.3.12 | 2026-12-08 | One Watch per tab; next episode; more services; shadow DOM players |
| 0.3.13 | 2026-12-08 | Cleaner titles; titles learned from the crowd |
| 0.3.14 | 2026-12-11 | One icon everywhere (superseded by 0.3.17) |
| 0.3.15 | 2026-12-11 | Film leader drawn above modal viewers |
| 0.3.16 | 2026-12-12 | Media file names cleaned into titles |
| 0.3.17 | 2026-12-12 | Cut-out cassette icons and link card |
| 0.3.18 | 2026-12-19 | Never alters a non-streaming site |
| 0.3.19 | 2026-12-19 | Version line in the popup |
| 0.3.20 | 2026-12-19 | One device row per browser install, kept across sign-outs (bug sweep) |
| 0.3.21 | 2026-12-19 | Version in every ping; an "Update to" link in the popup when the site serves a newer extension |
| 0.3.22 | 2026-12-19 | "This browser" first in the popup; says hello to Scenapse's own pages so their Ready to WIRE can put this browser first |
| 0.3.23 | 2026-12-21 | One start order after WIRE up: pocket the phone, tap twice, the film rolls ([EXT-13](decisions/EXT.md)); the card and popup wear the Lights Off and Lights On surfaces ([EXT-14](decisions/EXT.md)); Just me or Splice on the card, with the Splice QR; the hold follows the film to another video element. Phone screens with it: Watch detected is one drawing and one line, and the film's end hands you your Cassette to turn, with Introspect now ([APP-24](decisions/APP.md)) |
| 0.3.27 | 2026-12-22 | "I want to watch" line in the popup, which opens the Room with the film filled in ([EXT-18](decisions/EXT.md)); a search address for Google Play Movies |
| 0.3.26 | 2026-12-22 | Keeps its Watch through a laptop sleep or a spell offline, and lets go of a Watch that is over instead of showing the chip on it ([EXT-17](decisions/EXT.md)) |
| 0.3.25 | 2026-12-22 | One route for WIRE up: the extension hears a press made on the website or the phone, opens the film's service when asked, tells the page which film is open, and its card starts with Just me or Splice already chosen instead of asking again ([EXT-16](decisions/EXT.md)) |
| 0.3.24 | 2026-12-22 | The popup wears the phone app's own colours in both lights and its Ready to WIRE pill; Rack and Streaming are chips over quiet cards ([EXT-15](decisions/EXT.md)). |

## Apps

| Date | What changed |
|---|---|
| 2026-12-06 | Android app (Capacitor shell, native foreground recorder, Wear OS) and iPhone with Apple Watch app (built and installed from the Mac with a free Apple ID: 7-day expiry, own devices only) |
| 2026-12-07 | Welcome screen; live screen updates; opt-in local alerts when a REelVIEW is ready |
| 2026-12-10 | "Update available" on Android and iPhone; live screen updates on iPhone; the whole iOS app in the repository (PR 21) |
| 2026-12-11 | iOS live-update test marker (remove after the real-device check) |
| 2026-12-19 | "Version 1.0 (build)" in Profile; Android builds numbered by date and hour; each ping carries the app's and the Wear OS watch's version; cold-start and sign-out fixes (bug sweep). The native parts reach phones with the next Android APK, which CI builds once the signing key is in the repository. Not yet tried on a real phone. |

## Before the repository

| Date | Step |
|---|---|
| 2026-11-18 to 11-21 | Idea search; body-verified film reviews chosen ([ORG](decisions/ORG.md)) |
| 2026-11-19 to 11-25 | Field tests: Sintel, Tears of Steel, The Conjuring, Rock On!! ([SEN](decisions/SEN.md)) |
| 2026-11-22 | Proposal submitted |
| 2026-11-24 | Name: Scenapse |
| 2026-11-26 | Build starts, website first |
| 2026-11-27 to 12-04 | Landing builds v1 to V1.3 |
| 2026-12-05 | Full build v1: four pages |
| 2026-12-06 | V2, then V3; extension 0.2; Android and iPhone apps |
| 2026-12-07 | Repository created; first deploy on Fly.io |
| 2026-12-12 | Course project submitted; seq 136 live |
| 2026-12-13 | Decision map (this folder; on `main` 2026-12-19) |
