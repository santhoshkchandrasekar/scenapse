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
- Superseded: empty pages for signed-in viewers.

### APP-06 · Profile `TAKEN` · 2026-12-08
A drawer on desktop (tap your initial), a bottom sheet on phones: photo; name and ViewerName (free to change in the first 30 minutes, then once per 30 days); email change (link to the new address, notice to the old); sign-ins with per-device sign out; taste and where you watch; REelVIEW alerts; account links; "Open Scenapse on the web" (apps only); Sign out. "Send it to my laptop" emails the extension link (3 per hour).

## The tabs

### APP-07 · What each tab means `TAKEN` · 2026-12-05 15:48 · Santhosh
Room = the personal, private space. House = the hub where the world comes. Booth = connects both and gives what the viewer cannot see or know alone. All tabs are one product. No curtain on any tab; each tab's top section has its own prop as background ("the top section in each tab is the driver"): Room, his velvet lamp (on and off; a hanging pendant on phones); House, his couch photo with people in front, heads on top; World's View, his full-theatre photo; Booth, his velvet projector. Phones show an audience silhouette instead of the couch.
- Superseded: the Room layout locked at v51 (2026-11-28); then "the Room has nothing unique" (2026-12-02).

## Room

### APP-08 · The Room opens on the Rack `TAKEN` · 2026-11-28 · Santhosh
No Home page and no border: cassettes stacked by their top edge. A click lifts one cassette over a dimmed Rack; tap a side to open that section. "Off the Rack, turned to its face": the tape slides out of the spine and turns to face you (2026-12-06). Hovering a cassette shows a mini Reelview over the poster. Long film names take two lines on phones, then cut at a word with an ellipsis; one line on wider screens (2026-12-12).
- Rejected: a Rack that expands; one band per film (posters hide the spines); a ticket-stub switcher; prints that fan out on hover.

### APP-19 · On phones the count is the filter `TAKEN` · 2026-12-19 · Santhosh
His ask: the All, Single, Splice pills were too bright and took a row of their own, when the Rack and its cassettes should lead. The Rack heading's count filters: "2 Single · 1 Splice"; tap a kind for only it, tap it again for all. Shown only when the Rack holds both kinds; one kind reads "3 Single"; the sample alone shows no count. Desktop keeps the pills.
- Rejected: quiet tabs (the three words with an underline); icon keys (ring icons with count badges).

### APP-09 · The Rack's headline is the way into CritAIque `TAKEN` · 2026-12-06 · Santhosh
The Rack's insight line becomes its headline, with "From your N cassettes". The sentence is the key: first press "Ask CritAIque?", second goes to the Booth with the whole Rack tagged.
- `OPEN` One-liner board above the Rack (yes on 2026-12-03): one sentence about the viewer's watching across cassettes, never labels, types or scores. Built state unconfirmed.

### APP-10 · Your things and Ready to WIRE `TAKEN` · 2026-11-28 and 2026-12-06 · Santhosh
"Your Room" became "Your things" (it holds taste too): four equal tiles, Phone, Watch, Earbuds, Extension, each with a green On dot or Pair. Ready to WIRE (his idea) shows the status of extension, phone app and smartwatch with a cue to start on a named device ([UI-14](UI.md)).

### APP-11 · What's next cassettes `TAKEN` · 2026-12-06 · Santhosh
Suggestions are cassettes with the poster filling the face, only the two hubs, flat. Lead suggestion: Sinners (2025). On desktop the cassette page background is the film poster, dimmed.
- Rejected: a poster with a "What's next?" key ("reads like pirated movie sites, doesn't scream Scenapse").
- Superseded: blank suggestion cassettes (2026-11-28).

### APP-12 · Watcher habits `OPEN`
Asked back by him on 2026-11-28 as habits with evidence counts, never a score; this conflicts with "no viewer types". See [CPT-16](CPT.md).

## House

### APP-13 · House = Splices + World `TAKEN` · 2026-12-04 and 2026-12-05 · Santhosh
Room shows only your own W I R E; Splice cassettes carry a Splice mark and an All, Single, Splice filter (on phones the count is the filter, APP-19); Explore inside a cassette is a mini House. Splice Watches sit in a common Splice Rack (the Room's spine style) with the newest Splice's Spliceview below. The Splice panel takes the selected Splice's poster colour (on phones that exact colour spreads down from the tab) and follows the lights. Each Splice tab shows its film's poster as a small 2:3 chip in place of the Splice icon (2026-12-19).
- World's View: trending films plus a short View summing everyone's Unspoken. One privacy line, "Keep mine out". Locked until 200 shared Watches.
- Rejected: House v1 ("too crowded, lot of explanations, like dashboards"); circuit diagrams (Reels connect "via the reels itself, that is splicing"); a braid ("doesn't mean splice"); a Takes Reel; rings and floating dots for beat marks; legends, cards, toggles and meters.

### APP-14 · Splice lines read like a screenplay `TAKEN` · 2026-12-06 12:55 · Santhosh
Splice chips are present-tense action (the bodies); dialogue pills carry viewers' words (avatar, bold name, line). Sync and Async rows show a quote mark and a count of lines said; the detail lists every line; phones fold the dialogue open under its row. At most three rows of each. Couch heads never hide the dialogue at any width.
- Sync: two or more viewers up with nobody completely still, or everyone still for 5 minutes or more. Async: someone up (0.55 or more) while another is completely still, within 2 minutes.
- `OPEN` The Splice row with its lines and the "left this Splice" note "looks like a document"; it needs a real UI treatment ([BRD-13](BRD.md)).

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

## Booth

### APP-17 · What the Booth holds `TAKEN` · 2026-12-04 and 2026-12-05 · Santhosh
Ask your Rack ("What do you want to ask your Rack?": blush field, dark text, red send). Mixtapes: one player card, then "Scenes on this tape". Before you watch, the pencil call: a pencilled Reel, then WIRE up. The Booth mic: tap to talk, hold, any press sends, 30 s cap, errors in plain words. On phones the CritAIque card stacks (caption, four-film strip, figure and unit, line) because large text squeezed it side by side.

### APP-18 · CritAIque and CritAIsism `TAKEN` · 2026-12-05 · Santhosh
The Critique key sends a cassette to the Booth; results get Save; saved criticism lives in the Room as CritAIsism. Symbol: a magnifying glass over one reel, tape outside the lens, dashes for words inside. The "AI" in both words is tinted ([VOC-13](VOC.md)).
- Removed on desktop (2026-12-06): the CritAIsism wash and the AI ring.
