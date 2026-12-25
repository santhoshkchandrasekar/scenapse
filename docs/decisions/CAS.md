# CAS · The cassette and the Reel

The object at the centre of the product: how a cassette looks and opens, how the Reel is drawn, how Wind up and Unspool move, and what the live Watch and Introspect screens show. Words are defined in [VOC](VOC.md); what the AI writes is in [AI](AI.md).

Status words: `TAKEN` decided and in force · `RULE` standing constraint · `REJECTED` deliberately not done · `SUPERSEDED` replaced (see link) · `PARKED` maybe later · `OPEN` waiting on a decision · `LESSON` learned the hard way.

## The cassette

### CAS-01 · Each cassette takes its colours from its film `RULE` · 2026-12-05 18:20, amended 2026-12-19 · Santhosh
Three colours blended from the film's poster, the same in the Rack and when opened, the same in both lights. Premium matte, grained, deep muted tones. The film-colour label replaces the cream label. The poster itself appears only small, as a credited J-card, never as the face.
- Rejected: bright colours ("look super AI"); all-white shells; one velvet or blush shell for every film.
- Amended 2026-12-19, his ask ("this has to be coded") and his yes on the result: the colours are read from each poster in code, for every film (`web/shared/palette.js`). A washed-out poster gives a muted shell. The body is darkened until blush text on it reads at 4.5:1, the accent end at 3:1. A film whose poster cannot be read takes its colours from its title, or else the house velvet. Live in seq 141.
- Posters also show small on Splice tabs ([APP-13](APP.md)).
- `OPEN` TMDB's credit line is not on the site yet ([LCH-06](LCH.md)).

### CAS-02 · A 3D object with a letter of WIRE on each face `TAKEN` · 2026-11-28 · Santhosh
Top edge = Watch details only (no Reel; this edge is also the Rack preview). Side A = Introspect. Side B = Retrospect, whose window holds the live REelVIEW. Bottom edge = Explore. W lights the Unspoken, I the Spoken, R both plus Wind. Drag or flip only at rest.
- `RULE` Faces only ever read "A Introspect" and "B Retrospect"; never "W Watch" on a face (2026-12-08).
- `RULE` It must read as 3D: three faces visible, light and shadow. Plain frame, equal padding.
- Rejected: a flat face-on box ("doesn't look 3d at all"); screws, stripes or a head opening as decoration.
- Superseded: the opened cassette as W I R E sections with a left rail and Home (2026-11-27).

### CAS-03 · A cassette is one Viewer's single Watch `RULE` · 2026-12-11 22:45 · Santhosh
A Splice is never called a cassette. On a Splice the key reads "Open my cassette". A Splice is "everyone's Reels on one joined reel".

### CAS-04 · How a cassette opens from a link `TAKEN` · 2026-12-06 and 2026-12-11
A bare film link opens on Side B with the reels showing and R lit. A link to a specific Watch never falls back to the sample: "Opening your Watch..." then, if needed, "This Watch isn't ready yet." with Try again.

### CAS-05 · Honest placeholders `RULE` · 2026-12-05
A film without its own data shows one honest line and a link to the sample, never another film's Reel under its title. A film with no Introspect says "complete INTROSPECT to have the REelVIEW".

## The Reel

### CAS-06 · The spiral Reel is the label `TAKEN` · 2026-11-27, settled 2026-12-03 · Santhosh
The Reel is the tape itself: a crisp, shareable visual label, "like a poster for the things underneath". The data forms the reel; nothing is stuck on.
- `RULE` Any Reel shape must read in one look, also at Rack thumbnail size.
- `RULE` Never design around film stills: "we cannot get the scenes for all the films".
- Rejected: line shapes (Bloom, Loose Tape, Print); a ring poster; abstract shapes; a single ribbon; two-reel layouts with waves on the tape ("cut pasted").

### CAS-07 · Honest to scale `RULE` · 2026-12-03 10:34 · Santhosh
Equal line length per film minute.
- Rejected: one turn per Arc ("not honest").
- `OPEN` A later note says every Reel has three turns, one per Arc, whatever its length. That conflicts with this rule, because an Arc rarely ends at a turn end. His call was never recorded.

### CAS-08 · How the body is drawn on the spiral `TAKEN` · 2026-12-03 · Santhosh
Phone: still = smooth, moved = shake, jolt = notch. Smartwatch: pulse up = thick, pulse down = hair-thin. The whole Reel is one colour; Arcs are told apart only by a cut. A small play triangle at the inner start and a stop square at the outer end, centred on the line and turned along it. Mini Reels exaggerate at small sizes (flatter calm, stronger fray and pulse, Beat bars) so films differ at a glance (2026-12-05).
- Rejected: three rounds of Arc colours ("look the same", "not good"); big detached icons; round beads.
- `LESSON` Show colour options side by side, never one guess at a time.

### CAS-09 · Two reels: Unspoken and Spoken `TAKEN` · 2026-12-03 · Santhosh
The second reel is the Spoken: same size, a mirror of the Unspoken. The Watch records the Unspoken reel, the Introspect records the Spoken reel, and the Retrospect is where they wind together and quotes become Views. "B was the right cassette": slanted tape, Spoken reel turned round, quotes riding the line.
- `RULE` No quotes on the Unspoken (body) reel. Quotes are engraved into the Spoken tape in a second colour.
- Rejected: the second reel as the film ("the film is not right"); quotes beside waves; merged versions C and D; level tape A; any glow on spoken stretches (the line itself swells and changes colour instead).

### CAS-10 · Wind up `TAKEN` · 2026-12-03 · Santhosh
His idea: the cassette is the before (two reels), the single Reel is the after. Quotes leave the Spoken reel and settle on their stretch of the body reel. Ending: "Drawn in" (over Sink, Burn off, Tighten). Hubs are plain line drawings; the last hub fades in the final zoom.
- `RULE` From rejected versions: never rotate a whole reel loose from its tape; both reels spin and end where they began; nothing leaves the tape line; never show outer wraps round the body reel (rejected three times); quotes slow enough to read (about 12.5 to 13 s in all); keep SVG node counts low (lag).
- Rejected: toothed or decorative hubs ("AI'ish").

### CAS-11 · One Wind control that changes in place `TAKEN` · 2026-12-05 to 2026-12-11 · Santhosh
Wind up, then Winding up (two-reel loader), then Rewind, with Unspool expanding out; Rewind exactly reverses. A static centred row, never sticky or floating, no shadows on words. On Wind up the cassette never disappears: the view zooms in until only the reels show, and never crops them. A speed-up key while winding (x4). Rewind is disabled once unspooled.
- Superseded: "no camera zoom or pan while the reels turn" (2026-12-03) gave way to the zoom-in on Wind up (2026-12-06).

### CAS-12 · First glimpse is one big View `TAKEN` · 2026-12-03 · Santhosh
A review of the Watch in experience words (his example: "You were immersed, especially at the 3rd act"), not a count. Its curved words form the reel's outer line and cup the bottom. "Open the Reel" shows a View per Beat.

### CAS-13 · Unspool `TAKEN` · 2026-12-04 05:26 · Santhosh
It happens in the same frame, from the reel: no separate frame, no camera pan. The View lifts to the top as the headline; the rest pays out below as a straight timeline, vertical on phones (the priority), horizontal on desktop. The cassette stays; the tape drops out of it.
- "The heartbeat of Scenapse, needs to look wow": the Unspoken reel beats with the pulse only at rest, never during playback or scrubbing. Playback of the Watch takes about 33 s with a peach play-arrow head.
- Superseded in part: "vertical on phones" gave way to the sideways Reel on every screen ([CAS-23](#cas-23--the-unspooled-reel-runs-sideways-taken--2026-12-24--santhosh)).
- `OPEN` Unspooled Splice reel as a "clean score" (one band and one named pill per Sync or Async): recommended on a card, his tap never recorded.

### CAS-21 · An open View on phones `TAKEN` · 2026-12-19 · Santhosh
His asks, after the open card sat hidden behind the phone's bars: a tapped View opens its card right under it, in the flow, and the Views after it move down; a second tap closes it. The open View's stretch of tape grows to the height of the View and its card, in a frame, while the rest of the tape steps back. The two columns are labelled Reel and Views. In Lights Off the card is lifted a step and ringed, and the Overdub field gets its own edge, so neither blends into the page.

### CAS-23 · The unspooled Reel runs sideways `TAKEN` · 2026-12-24 · Santhosh
The unspooled Reel "feels like a chart"; he wanted it "engaging and unique but also simple and not crowded", and calls it "the actual moat". Replaces the vertical phone tape of [CAS-13](#cas-13--unspool-taken--2026-12-04-0526--santhosh) and the phone layout of CAS-21. Built in `web/shared/reelflat.js`, joined to the unspool in `reelview.js`.
- One strip of tape, sideways on every screen; "the reel doesn't move, we actually move". Zoom in steps: the whole Reel, an Arc, the scenes, one scene magnified in a frame. Pinch, the mouse wheel or a tap; no zoom keys and no level label.
- Unspool ends on the whole Reel; its highlight fades in only after the tape has landed, then one slow move goes into the first scene. Spool back first draws out to the whole Reel. On phones the cassette stays unturned and smaller above it.
- Keys under the Reel: Overdub, back, play, forward, flip. Play rests on a moment and travels the quiet scenes slower than a skip; a head rides the tape and the phone buzzes with it. Every stretch of the film is a stop, mapped or not: "we cannot decide that a user won't introspect a quiet scene or overdub it".
- The flip turns the Reel upright as "another mode itself": scene names left of the tape, Views right, Arcs as folds, a tapped scene opens in a frame with its words. Play and the keys work there too, and their icons turn with it.
- Above the tape, in a place that never moves: the scene's name and the film's own line for it. Under it: the viewer's words with a mic, or nothing. The headline is the Main View zoomed out and the scene's View when one scene is magnified.
- The tape itself is the Unsaid: no body word (Still, Jolt) in the normal view. A tap on the scene's tape shows the proof, with the scene's time, which shows nowhere else.
- A View wears a small mark of two tails about to touch, peach rising from below and white coming down, as in the logo; the Main View's mark is bolder. Said and Unsaid text share one size; only Views are set in the display face.
- Overdub is the name of the key that adds words to any scene ([AI-05](AI.md)); zoomed out it asks for a scene first.
- A small bar over the keys shows the Arcs and a dot per moment. In the phone apps the View and the keys stay where they are while the upright Reel scrolls.
- On a real Watch every scene takes an Overdub. A scene with a line has it written again ([AI-05](AI.md)); any other scene, or a stretch the scene map does not cover, keeps the words exactly and shows them at once with no new run (`POST /api/watches/{id}/overdub` with `scene_id` or `at_s`). They join the viewer's words the next time the cassette is written.
- Unspooled on a phone the foot of the screen steps back, so play is the only red: the three dots are not shown ("we don't need to show that at all in this screen"), W I R E is its four letters with a tonal lit letter, and Spool back sits beside it on the same row in the bar's own surface. Rewind and Share return with the dock on Spool back. The page under the Reel does not scroll there; the phone's Back closes the Overdub field, then the upright Reel, then leaves.
- From his real phone, the evening it went live (seq 195), his words in quotes. "The cassette gets cut in the app and I dont see a back button": on a phone the top row and the cassette stay whole on screen and the page does not move; the Reel is sized for the room under them, the cassette sits at half size, and only a screen too short for it all lets the page move. "Let's not zoom into the first scene, let's just stop at the highlighting of the full reel. When the user presses play, we zoom in smoothly": unspooled, the Reel waits whole under the Main View; Play moves in on the first scene in one even move. This replaces the opening move into the first scene.
- "The main view animation during unspool is so bad, it drops out of the cassette but then changes fonts and then disappears": the Main View is the flat Reel's own line from the start and rises in once, in one face, while the tape pays out; the old drawn line no longer takes part.
- "After the first Rewind, Unspool, and spool, the second ones should be instant": Wind up, Unspool and Rewind play in full once per visit to the page and take well under a second after that; Spool back is always quick. "Scrolling up or clicking the cassette should rewind instantly and expand the cassette": unspooled, a tap on the cassette or a swipe down the page spools the Reel back.
- "For quieter scenes the pace of play is too fast": a scene without a moment holds about two and a half seconds in play (it was under one). "I dont like how the scenes transition": a change of scene is one timed slide of the strip, eased at both ends, and only one scene's words show at a time (the scene leaving is gone by the middle of the move, the scene arriving shows in its second half). A neighbour's name is not drawn where it would sit in the words of the scene you are on ("THE EXORCISM still in the words").
- "Holding the Arc should expand the arc so that we can now hold and drag between scenes in the timeline": a finger held on an Arc of the small Reel opens that Arc out across the row, marks its scenes, and a drag along it moves from scene to scene with the scene's name above the finger; letting go closes it. A tap still goes to the Arc level.
- "The textboxes and the frame get shaded at the sides": the Overdub field and its key take the width their scene has, and the fade at the strip's ends lifts while a scene is locked in. On a phone the card under the cassette steps out while the tape is out, so its title never rides the foot of the screen.
- "Shouldn't the cassette have no reels after the unspool?": while the tape is out, the cassette's window holds two bare hubs and no tape. The faint picture of the wound Reel that sat there is gone.
- "Let's put the poster behind as bg ... make sure its quality doesnt get compromised, and it's not fighting hard with the contents": on phones the film's poster sits behind the top of the Cassette page on every letter, veiled, moved in past the poster's own title, softened only as far as the file needs, and faded out before the words. Rejected: the poster inside the cassette's window (he: it "fights hard with the reel").
- "We dont need to have The Unspoken and Spoken below the REelVIEW": the pair of cards under the Wind up key is not shown on the Cassette page (the landing sample keeps it). Rejected the same night after he saw it built: a tap on the cassette to wind or rewind, with a hint line ("let it be ... have the wind buttons as it is").
- "On the 2nd visits, the wind up and unspool are instant but yet smooth": a cassette wound, unspooled or rewound once stays quick on later visits too. Kept per Watch on the device (the newest 80).
- "Can we just put the Wind up in the expanded view of the Cassette too ... add Unspool here too ... padded and spaced well from the cassette and WIRE": full screen on phones, R side, holds one row of keys (Wind up, or Rewind and Unspool) with the down arrow at its right, 16 px above W I R E. A press sets the cassette down into the details view and then presses the real key, because winding and unspooling are drawn there.
- "One set of buttons should go down when minimized and up when maximized": full screen on phones lifts the card's own key row (Wind up, Speed up, Rewind, Unspool) into the row above W I R E, so there is one set with one state, shown from the first open. Winding and rewinding happen in full screen; Unspool sets the cassette down first, since the tape is laid on the page.
- "They change places abruptly ... unspool moves twice": the Unspool and Spool back key makes one glide between the card and its place beside W I R E, in step with W I R E narrowing or widening. The foot row is taken at the press and let go when the Reel is back in the cassette.
- "Why is the fast movement of reels out broken ... continuous but fast ... smooth and buttery": the quick Unspool (every one after the first) and every Spool back are a short move of their own, not the long pay-out played fast. The flat Reel, its Main View and keys rise in as one piece on one eased clock and sink out the same way; the slow drop of the Reel box is skipped; the wound Reel stays unseen until it is back in the window, where it fades in. The card does not replay its entrance on the way back, so the key is seen gliding up.
- "The reel shape in the cassette and the way it comes out and the way it becomes, they all are 3 different shapes ... the main view should also jump out of the cassette and become big" (Dec 25): the first Unspool is one Reel from start to end. It leaves the window from its own place and keeps the size and shape it has in the cassette (his words, same day: "the view jump out below the cassette while the reel (of the same shape as it is in cassette) jumps below the view"): the Main View lands under the cassette, the Reel drops under the View, and only then pays out. Rejected: the Reel growing large as it leaves. Earlier wording: the Main View peels off its outer turn and grows into the headline (landing on the flat Reel's own headline, letter for letter), and as the tape straightens it takes the flat Reel's swing and weight on screen, so the line that lands is the flat Reel. Rejected: the Reel fading in under the cassette, and a thin line that fades into a different drawing.
- "Why do I see a cut instead of a steady gradual jump of the wound up reel to the outside of the cassette ... continuously, smoothly and gradually and in a flow" (Dec 25): from the press everything runs on one clock. The cassette travels from where it is to its small place (measured, not snapped), its camera eases out of the window instead of letting go in one frame (cassette3d.js: the fit guard applies only while the shell is turning), the card fades, the Reel starts on the window and leaves at that size, and a slow frame never skips the move ahead (each frame advances by at most two frames of time).
- "This is nice, can you make it smoother" (Dec 25): the Reel is carried out of the window as one layer (the frame is set once where it lands), the pay-out starts already moving so there is no dead stop after the landing, the flat Reel measures its rows and headlines in one pass at the press, and the keys' styles follow a class (`op-on`) instead of a rule that watched an inline style: that rule made the browser restyle the whole page on every frame of every animation, here and in the Room.
- The quick Unspool (second visit on) and every Spool back are the first Unspool's own flow at a shorter length, not a separate fade (Dec 25, after he asked to see "the animation of the 2nd turn"): out in about 1.3 s; home in about 1.1 s, where the strip winds back onto the Reel and the Reel flies up into the window of the small cassette, which then grows with the Reel inside. Replaces the rise and sink of the flat Reel, which made the wound Reel vanish from the window in one frame and left an empty beat on the way back. With reduced motion the old short fade stays.
- "When I unspool, play around with Plays and scenes, and go to other tabs and come to R, I dont see Unspool button? And also the WIRE tabs remains shrunk, even in expanded view ... I dont want any issues in this again" (Dec 25): the foot row was asked for at the press and only let go at the end of Spool back, so leaving R with the Reel out put the Reel away and left the row on. Now the Reel keeps one state of its own (the cassette: at rest, opening, out, rewinding, closing; the strip: in, leaving, out, returning), and the foot row, its hold, the page lock and the keys are set from it in one place. Leaving R ends whatever was under way, and a step still waiting from an earlier press checks a counter and stops. The Unspool key has one gate: a press counts only when the cassette is wound and the strip is at rest, so a second tap mid move, or a tap while it still winds, is dropped before anything acts on it. Checked by a walk of the page (`tools/qa/reel-walk.test.js`): his path, every action from every resting state, the same actions in the middle of each move, and random walks; a quick cut of it runs in the pipeline and blocks a release.
- Rejected here: icons in place of the words Unspool and Spool back (an unspool icon is a guess, and the four would look alike small).
- Open: the friend's Reel in a Splice is not drawn in this view.
- Rejected: a separate player ("the black play button is so bad"); five headed columns; words that animate in by mood ("its not nice"); gliding past quiet scenes; the word Unsaid; scene times in the header; a literal cut of the logo as the View mark ("kinda big").

### CAS-14 · Lights on for the Reel `TAKEN` · 2026-12-03 20:40 · Santhosh
A paper Reelview window for lights on. Paper inks: Unspoken #B5481F, Spoken wine #2A0A10.
- Superseded: "the Reel always sits in a dark window".
- `LESSON` Copy the real page's tokens before designing a lights-on state.

### CAS-15 · Retrospect page as a film poster `PARKED` · 2026-12-04
A poster for the Watch: "Your Retrospect of", giant title, the Reel as key art, two "critics" (the body View and the viewer's quoted words), billing-block credits ("movement by your phone, pulse by your smartwatch, words by you"). Built once; his verdict was never recorded. V3 shows the REelVIEW on Side B instead.

### CAS-16 · Sharing `TAKEN` · 2026-12-05 and 12-06 · Santhosh
A share key on the Rack deck and on the opened cassette shares a picture of the REelVIEW: Wound (default: two reels at rest, no words) or Unwound (flat strip with up to 3 Views). No Splice names on a shared picture; AI guesses never appear on a shared Reel. Sharing never breaks or moves anything on screen. The mark reads REelVIEW everywhere (RE and VIEW strong, "el" light); the label says "Your REelVIEW".

### CAS-22 · Zoom on the cassette `TAKEN` · 2026-12-24 · Santhosh
His ask: "is there a way where you can zoom into the cassette in the A and B side? in phones and desktop?" His pick on the card: "Pinch and double tap". The cassette at rest can be looked at closely, up to 3x. Phones, full screen: two fingers pinch and move it, a double tap goes in and out, one finger still turns it. Laptops: a trackpad pinch (or Ctrl and the wheel) toward the pointer, a double click, and three small keys level with W I R E; zoomed, a scroll moves it. While it moves the picture is stretched; at rest the engine draws it again at the new size, so the words stay sharp (`web/cassette.html`, initZoom).
- A tap or click on the Reel in the window still winds it, so the double tap and double click work on the rest of the cassette. A pinch works everywhere.
- A letter, Wind up, full screen in or out, or a new window size goes back to the whole cassette. The wound Reel is not zoomed here; the unspooled Reel keeps its own zoom.
- Rejected: one zoom key only (less free than a pinch); leaving it to Wind up.
- `OPEN` Not tried on a real phone. Safari on a Mac sends its own pinch events, which are not read yet: the keys and the double click work there.

### CAS-25 · The Watch card is one arrangement `TAKEN` · 2026-12-24 · Santhosh
His words on the old card: "chaotic and hard to read, with no proper alignment, no order"; "lets not full spell the names, phones and watch, and make sure the time and duration sit in 2 seperate lines without breaking". On phones the poster stands whole in the left column, with When, Where and With beside it and Recorded by on one line under them (`web/cassette.html`). Every cassette wears this one arrangement.
- Viewers are letters, never names; past five, four letters and a count. Gadgets are icons with no words.
- One i, beside With, says what kind of Watch it is. A Splice wears the Splice icon before With.
- Sample sits under the card, outside it, on the sample only.
- A real Watch says what recorded it, read from its cassette: the phone, a watch, earbuds, and the laptop when the extension kept the film's clock (`web/shared/live.js`). A Watch still open has no such line yet.
- Rejected, each in his words: a column of names beside a column of values with a small poster ("make the poster bigger", "so much empty space on the right"); two i's; the kind line with Sample inside the card ("I dont like"); the fixed Unspoken line under the sample's card ("idk what the Unspoken here is meant to do"); a second arrangement for cassettes with fewer facts ("why is the alignment differing").
- A poster is never cropped to fill its column: cropping cut film titles.
- `OPEN` Recorded by on a real Watch was checked against a local server with stand-in recordings, not on a real phone.

### CAS-24 · The cassette's own menu `TAKEN` · 2026-12-24 · Santhosh
"I don't like that the share button sits in the line of primary buttons"; the three dots on an opened cassette should hold things about this cassette, not the app's. The dots are the last key of the Cassette page's top row, on every letter and every screen. Built in `web/shared/casmenu.js`; test `tools/qa/cassette-menu.test.js`.
- Five rows, his yes to all: Share ([CAS-16](#cas-16--sharing-taken--2026-12-05-and-12-06--santhosh)), Watch it again (a new ticket with this film filled in), Edit details (when, where, who was there: [BE-20](BE.md)), Something's wrong (the report, tagged with the film, the side and the minute), Delete cassette (last, and it asks first: the Rack's own question). A row shows only when it can do its job: a film the Rack is dressed with has no Edit and no Delete, a signed-out page no ticket, a cassette with no REelVIEW no Share.
- Share leaves the card's row of keys. The app's dots (Ready to WIRE, House lights, the viewer) leave the phone's Cassette page, since the Room has them, and W I R E takes the whole foot.
- The film's name, his words: "the title of the movie should be in the Watch and Explore at the top, but not in Side A and Side B since it's in the cassette". On a narrow phone the name steps down in size before it is cut. Full screen keeps its key in the row.
- The top row never runs under a phone's status bar: a strip of the page's own ground stays there, and a framed page takes the bar's height from the page that holds it.
- Rejected: full screen moved to the cassette's corner to make room (the name leaving Side A and B made the room); dropping the dots from an opened cassette.
- `OPEN` Not seen on a real phone. Watch it again fills in the film's name, not its catalogue match. A sample Watch kept on the device has no Edit details.

## Live Watch and Introspect screens

### CAS-17 · The live Watch window is an empty cassette `TAKEN` · 2026-12-05 17:15 · Santhosh
"The core part." The extension detects what, where and when; a window rises from the Room: "Start watching '<film>'", keep the phone in your pocket, smartwatch and earbuds status, Streaming or Theatre, a WIREing light and a quiet Stop. Watch info on top, reel holders turning, one reel (the Unspoken) drawn live from the body. It dims to the WIREing light when the pointer leaves. At the end the cassette goes to the Rack and the Introspect opens.
- No generated words during the film; the live line is provisional until close ([AI-13](AI.md)).
- A Watch under 5 film minutes is not kept. WIRE up again on the same film overdubs it.

### CAS-18 · Answering in the Introspect `TAKEN` · 2026-12-07 · Santhosh
Type or speak. Speech uses the browser's speech recognition (the apps supply their own); "Type your answer" when speech is unavailable.

### CAS-19 · Introspect waves `TAKEN` · 2026-12-12 · Santhosh
Answers are not mapped to scenes during the Introspect, and the Spoken reel is drawn whole. Waves start where the two reels meet ("the synaptic point"), travel round the Spoken reel and end at the hub. More words, more waves. Subtle, slow, never hurrying; no glow; nothing adds up to a total. His pick "Both, typing waves quieter": one small wave per word while typing or speaking (at most one a second); on Send, up to 6 bigger waves (one per 4 words). None on skip or with reduced motion.
- Rejected: the reel growing with each answer, answers mapped to scenes.
- `OPEN` At 1366x650 the page scrolls to the answer box and the waves sit mostly off screen. Lights on, real phones, Safari and the Android native speech path are unchecked.

### CAS-20 · AI lines on screen `RULE` · 2026-12-06 and 2026-12-07 · Santhosh
- An empty slot stays empty; withheld lines are never shown; no AI text is made in the browser.
- Every wait has a plain state: Reading the film, Writing your REelVIEW, No scene map for this film yet, Nothing was recorded, Try again, Write my REelVIEW.
- The Overdub key shows only on lines open to overdub.
- On phones, evidence first: a big number, its proof and one plain line (never an invented number), with the viewer's own words as subtitles. Answers arrive as stat, unit, line, proof.
- Sample mode stays pixel-identical; live mode needs a web sign-in or the app.
