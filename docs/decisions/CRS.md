# CRS · Course delivery

What the course asked for and how each deliverable was shaped: notebook, report, deck, talk and the demo video. Read this before making any presentation, video or paper about Scenapse; most of the rules here came from a rejected draft.

Status words: `TAKEN` decided and in force · `RULE` standing constraint · `REJECTED` deliberately not done · `SUPERSEDED` replaced (see link) · `PARKED` maybe later · `OPEN` waiting on a decision · `LESSON` learned the hard way.

## Course frame

### CRS-01 · Final deliverables `RULE` · 2026-12-10
IE5374 Applied Generative AI, Northeastern, Fall 2026. Required: a working multi-agent app with 2 or more LLMs and a UI, a Python notebook that runs in Colab, 8 to 12 slides including a contributions slide (10 minutes maximum), a 3 to 5 page report with an architecture diagram, agent roles and model selection criteria, and a recorded demo.
- The proposal-stage guide said 3 or more LLMs; the final rubric says 2 or more. The product uses four models across two providers (see [AI](AI.md)).

### CRS-02 · Submitted `TAKEN` · 2026-12-12 · Santhosh
The project was submitted on 2026-12-12. Pre-submission checklists are closed; post-submission work lives in [LCH](LCH.md) and [OPEN](../OPEN.md).

## Notebook

### CRS-03 · One Colab notebook that runs with or without keys `TAKEN` · 2026-12-10
`Scenapse_Agents.ipynb` (86 cells): every system prompt, the routing and selector, guardrails, live tests, and a re-grade of saved runs with Wilson confidence intervals. Keys are read from Colab secrets entered by the owner, never written in the notebook. With no key it falls back to a stand-in model so every cell still runs. A real-model run was completed in the owner's Colab.

## Report

### CRS-04 · Report is a formal IEEE-style paper `TAKEN` · 2026-12-12 · Santhosh
Five pages, two columns. More agentic detail and fuller field tests written as sentences.
- Rejected: cutting the field tests to save space ("cutting them for page count was wrong").
- Future work names Health Connect (one tap for smartwatch owners).

### CRS-05 · Architecture figure redrawn at hand-drawn quality `TAKEN` · 2026-12-12 · Santhosh
A full-page, hand-drawn-quality figure.
- Rejected: the first figure ("looks too AI", cramped).

### CRS-06 · Problem evidence comes from verified references only `RULE` · 2026-12-12
Used: Furman 2007; Fredrickson and Kahneman 1993; Richardson 2020; Dmochowski 2014; Martella 2015; Hernandez 2015 (BioPhone); ScareScore; Scream Score.
- Rejected as evidence: market-size figures, sale rumours, and a viral social post (fine for a pitch, not for a paper).

## Deck and talk

### CRS-07 · Deck tells an investor-pitch story `TAKEN` · 2026-12-10 · Santhosh
Arc: why we built it, what is different, why now, what we built, how it is built, the AI core, how we tested it. Twelve slides: cover, problem, idea (with competitor table), why now, product, architecture, agents, routing, trust, tested, results, contributions.

### CRS-08 · A deck is a storytelling device, not a slide report `RULE` · 2026-12-10 · Santhosh

### CRS-09 · Cover is the logo animation `TAKEN` · 2026-12-10 · Santhosh
Only the part of the opening where the two waves wind into the cassette logo, as video on flat velvet: no wordmark, no letterbox, no gradient, ends on the cassette. Cover line: "Movies Move us, literally." The idea slide reveals REelVIEW as "REAL VIEW".
- `LESSON` Spiral reels drawn by generation read as fake. Use the real logo artwork and animation.

### CRS-10 · Lighter wine palette for slides `TAKEN` · 2026-12-12 · Santhosh
The dark slide backgrounds were too dark. Cover and trust slides stay velvet.

### CRS-11 · A PowerPoint must be native and editable `RULE` · 2026-12-12 · Santhosh
Real text boxes and shapes, never pictures of slides.
- Rejected: a generated deck made of slide images ("this ppt is just made of images?").

### CRS-12 · The owner's edited PPTX is the master `RULE` · 2026-12-12 · Santhosh
Never rebuild over it from a generator; apply changes to his file. The talk script lives in the speaker notes.

### CRS-13 · Talk recording `TAKEN` · 2026-12-12
Recorded over Zoom, cut and loudness-levelled. A smoother version was rebuilt from crisp slide stills under the same recorded voice.

### CRS-14 · Fact-check rules for any public claim `RULE` · 2026-12-11
- Injection safety: say "4 stored trials, 0 leaks", nothing broader.
- Say "0 model calls on your data". The Film Reader reads subtitles at the start of a Watch; that is film data, not viewer data.
- The phone alone senses movement and jolts. Pulse needs a watch or strap. Never claim pulse from the phone alone (see [SEN](SEN.md)).
- AI cost per Watch: say "cents", not a precise figure (some calls were uncounted).
- Test counts must be counted on the day (backend suite: 107 on 2026-12-12).

## Demo video

### CRS-15 · Demo brief `TAKEN` · 2026-12-10 · Santhosh
About three minutes: one minute product walkthrough, one minute architecture, one minute main insight, in his own voice. Follows the live site (E is Explore) and the live palette (velvet, house dark, blush, peach). Evidence: The Conjuring and Rock On field tests only. No "Field tested" section.

### CRS-16 · First cut rejected; screening concept instead `REJECTED` · 2026-12-10 · Santhosh
V1 was rejected as "AI slop" and laggy. Feedback that became rules for V2 onward:
- Walkthrough full screen, annotations in human fonts (no typewriter mono).
- Show how a WIRE starts. Order: Ready to WIRE, W, I, R, E, Splices, CritAIque, Before you watch, Mixtapes.
- No tagline in the first 6 seconds; open on the cassette clip.
- Backgrounds lighter. Voice-over script written by a person.

### CRS-17 · The demo is a real recording, not an ad `TAKEN` · 2026-12-11 · Santhosh
"The demo is for grading and not for advertising." A real full-screen recording of a user: the extension catches a film, the phone app beside it, Introspect, Retrospect, Explore, then a one-line list of other features.
- Rejected: an ad-style first arc.

### CRS-18 · Synthetic run, labelled on screen `TAKEN` · 2026-12-11 · Santhosh
No real viewer data in the demo. On screen: "Demo run · simulated body signal".
- Phone shown in an Android emulator. Rejected: a phone-sized browser tab ("it should be like the app").
- Film: Tears of Steel. Rejected: YouTube (it blocked the automation).

### CRS-19 · Never rush `RULE` · 2026-12-11 · Santhosh
Cap 3:00 ("okay if it goes to 3 min 10 secs but never rush, and never cramp it").
- Rejected: V4, "too fast, even I couldn't understand". Paced walkthrough with proper zooms and editing, nothing crowded.

### CRS-20 · What the walkthrough shows `TAKEN` · 2026-12-11
- The phone stays black during the Watch; a cut-out shows the reaction mapping.
- After the film, everything stays on the phone.
- The insight frame uses a true bpm scale with horizontal-only zoom. Rejected: a frame that exaggerated the change ("misleading") and one that "looked like nothing at all".
- Verdict line: "The scene that hit hardest is where she went almost completely still."
- Architecture wording: "0 model calls on your data", "Movement" (not "Movement and pulse"), "10 lines written, 9 shown, 1 withheld", injection 0 of 4.
- `LESSON` Emulator screen recording drops frames. Render frame by frame.

### CRS-21 · Voice `RULE` · 2026-12-11
His voice, recorded on his phone, close-mic channel only. The picture follows the voice. Match EQ across arcs.
- `LESSON` Never time-stretch his voice (V13 "sounds so bad").

### CRS-22 · Sound `TAKEN` · 2026-12-12 · Santhosh
One score, slow 80s beats with fast energy: Pixabay "Retrowave" by The_Mountain, mixed to picture, with a finishing sound on the logo. Real recorded cassette-deck sounds (Pixabay "Cassette Deck Rewind", "Cassette Deck Door Close") shaped to picture.
- Rejected: synthesized mechanical sounds ("isnt natural").
- `LESSON` A flat music bed reads as background noise.

### CRS-23 · Final cut `TAKEN` · 2026-12-12 · Santhosh
V17 approved ("This is good"). V18 adds a break-tests card ("9 x 7 kinds of broken reply ... fails closed") and YouTube subtitles (74 cues).

### CRS-24 · Automation never signs in for a person `RULE` · 2026-12-11
Recording rigs and agents never create accounts or type passwords. The owner signs in himself.
