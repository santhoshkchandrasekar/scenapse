# Scenapse AI core: how a Watch becomes a Reelview

> **Version 2 (Dec 2 2026, evening).** The live, canonical version of this design is the Claude Doc "Scenapse AI core": https://claude.ai/artifact/TNGLo23JMFAJpzFKrFXjUw
> Where this file and the doc differ, the doc wins. Version 2 changes are summarised at the end of this file (section 17). Sections 7.1 and 8 below are version 1 and are superseded.

Design v1, Dec 2 2026. Founding team: research scientist (View formula), software architect (agents and backend), devil's advocate (premortem). This doc is the one contract the team builds from. Where the specialists disagreed, the call made here wins.

## 1. The idea in one paragraph

The body tells us **where** and **how strongly** a film landed. The viewer's words tell us **why**. The film tells us **what** was on screen. Neither layer alone is magical. The magic is the relation between them: the thing the viewer said, set beside the thing their body did, pinned to the scene that caused it. A View is never a measurement and never a reading of the person. It is a short line the viewer could have said about their own Watch, but didn't, because they couldn't see it from inside the film.

## 2. Decisions at a glance

| # | Decision | Why |
|---|---|---|
| 1 | **Four AI agents**: Film Reader, Interviewer, Writer, Checker | The architect and the scientist both reached four on their own. Every other job is code, a database or the graph |
| 2 | **The Detective becomes code** (the Attributor) | Linking a body event to a scene is lookups and rules. Code is testable and can't invent a cause. What code can't decide is asked of the viewer, never guessed by a model |
| 3 | **Body engine is plain signal code**, no language model touches a measurement | Keeps every View grounded |
| 4 | **Six relation kinds** replace the earlier five: Quiet hit, Echo, Unsaid, Turn, Contrast, Return | Each answers one question: what does the body add to the words? |
| 5 | **Code picks the 3 first-look Views** and sets size and colour. The Writer only chooses words | The Writer decides words, never facts |
| 6 | **"Felt it coming" and "Heart got there first" are dropped** | The Rock On pulse 91 burst was a seat shift during the walk to the pad, 75 to 130 s before Aditya entered, with no cue. Every rule rejects it |
| 7 | **Q1 is fixed ("What stayed with you?")** and appears 1 to 3 s after the film ends | No model call, so the Introspect starts instantly. Free recall before guided questions keeps the Spoken honest |
| 8 | **Questions point at the screen, never at the body** | The body is the reveal in the Reelview. Telling it first would lead the answer |
| 9 | **Fewer than 3 Views is allowed** | A View that fails checking twice is dropped, never shown unchecked |
| 10 | **No bpm or raw numbers go to any AI model** | Only event kind, scene, and relative strength. Heart rate is health data |

## 3. The pipeline

**Before any Watch (precomputed).**
- *Film Library*, once per film: the Film Reader turns the film's SDH subtitles (with sound cues like [tense music] and ♪ lyrics) into Arcs, Scenes and Beats, who is in each scene, scene kinds, setups and payoffs, and cue times. Code validates it.
- *Human Library*, once: a versioned rules file of how bodies react to films, each rule with a source (section 6).
- *Viewer History*, grows after each Watch: resting levels, first Watch or rewatch, time, company if they said, their own words. Facts only, no traits.

**During the Watch (no AI).** The extension sends the film clock. The phone sends a sensor chunk every 30 s and code pre-processes each chunk as it lands. Change needed: flush the open chunk the moment the film ends.

**After the Watch.**
1. Q1 on screen within 3 s.
2. Meanwhile, body engine (code) finds events, the Attributor (code) places them on scenes and rules out false causes, and the formula (code) builds candidate Views. Ready in about 10 s, before the viewer finishes typing Q1.
3. Interviewer asks up to 4 more questions, each aimed at the strongest candidate the viewer hasn't covered.
4. Formula scores and picks Views (code). Writer phrases them. Code gate, then Checker. Up to 2 rewrites, then drop.
5. Reelview stored in the Review Cassette and shown in the Retrospect.

**Later.** Viewer History updates (code only).

## 4. The body engine

All thresholds are relative to the viewer's own levels in this Watch. Nothing is compared across people.

| Event | Device | What it is | Honest meaning |
|---|---|---|---|
| Burst | phone | Movement at 10x or more the viewer's floor for at least 1 s | Strong, reliable. Caught 7 of 10 pulse bursts in Rock On, all 5 big ones |
| Reposition | phone | A burst where the phone's tilt changes 5 degrees or more | A seat shift. Not a reaction to the film |
| Clean reaction | phone | A burst with under 2 degrees of tilt change | The body jolted in place. Laugh, wince or start: unknown without words |
| **Hush** (new) | phone | Moving in at least 25% of the minute before, at most 5% of the minute after, switching within 10 s | The one kind of stillness a phone can honestly measure: stillness defined by the movement before it |
| Held stretch | phone | 90 s or more with almost no movement | Absence of movement only. Absorbed and dozing look the same; words decide |
| Restless stretch | phone | Movement in 30% or more of each minute for 2 min or more | Reliable to detect; meaning needs words |
| Pulse rise | watch | Pulse 8 bpm or more above the local level | Real, but blocked if a seat shift came first |
| Rise while still | watch + phone | Pulse rise with no movement in the 30 s before | The cleanest felt response. Rare (zero in Rock On) |
| Rewind, pause, skip | film clock | From the extension | Exact. Meaning open |

**Phone alone vs phone plus watch.** The phone gives where the body reacted, hushes, held and restless stretches. The watch adds pulse. We checked the worry that phone-only Views would be flat: rerunning the scoring for Rock On with the watch removed gives **the same three first-look Views**, because all three rest on phone events. The watch only deepens the zoom lines. (Caveat: the phone values in that check were hand-entered from the field memo, not recomputed from raw files.) So **the watch is optional for v1**.

### What the watch can identify (added Dec 2, evening)

Two streams: pulse (about every 5 s in the Rock On workout recording) and wrist motion (Core Motion, up to 100 Hz for any watch app; 800 Hz accelerometer and 200 Hz device motion in batches during a workout on newer watches, per the WWDC23 Core Motion session as summarised at https://wwdcnotes.com/notes/wwdc23/10179; Apple's CMBatchedSensorManager page confirms the API but gives no rates).

| Event | Stream | What it is | Honest meaning | Status |
|---|---|---|---|---|
| Pulse rise | pulse | 8 bpm or more above the local level | Something lifted the body, unless a seat shift came first | Tested (Rock On) |
| Rise while still | pulse + phone + wrist | Pulse rise with no movement anywhere in the 30 s before | The cleanest felt response | Tested, rare |
| Lifted stretch | pulse | 8 bpm above rest for 3 min or more | Sustained arousal, or restlessness; words decide | Tested |
| Settle | pulse | Below rest by 4 bpm for 60 s during a Held stretch | Possibly deep attention. Weak: sitting error about 5 bpm | Tested, none found |
| Wrist jolt | wrist | A sharp spike with no arm travel | A flinch or start. With a phone burst in the same second, a whole-body startle | To validate |
| Hand to face | wrist | Wrist rises and turns, then holds near the face 2 s or more | Hand over mouth, eyes covered, a tear wiped; scene and words decide which | To validate |
| Clap | wrist | Two or more sharp impacts within a second | Applause or delight | To validate |
| Tapping along | wrist | Small rhythmic movement during a scene the subtitles mark with a music note | Moving with the music | To validate |
| Hand still | wrist | Wrist motion at its floor while the scene runs | Absence of movement only. Never graded | To validate |
| Reach | wrist | Large arm travel (snack, drink, phone) | Not a reaction. Masks the next 30 s of pulse | To validate |

Phone and wrist together: both move = whole body; wrist only = the hands; phone only = legs or seat.

Not available from a watch app: real-time wrist removal (Apple: "There is no public API for wrist detection at real time", https://developer.apple.com/forums/thread/811405); beat-to-beat pulse or HRV during a workout (asked, never confirmed by Apple, https://developer.apple.com/forums/thread/746218); blood oxygen, skin temperature and breathing rate live; room sound (our no-audio rule).

Validation: one test Watch with the watch app and a laptop camera on the hands.

## 5. Linking body to film (the Attributor)

Twelve rules in code. The ones that matter most:

- A clean reaction belongs to the beat that ends just before it (startle reaches the limbs within about 0.4 s).
- A pulse rise is anchored to the movement before it, not its own peak (Rock On: movement leads pulse by 10 to 18 s).
- A pulse rise after a seat shift gets 0.2x confidence (posture alone lifts pulse).
- **An event more than 30 s before a beat belongs to whatever was on screen then.** This is the 80-seconds-early problem, solved by rule.
- **On a first Watch, anticipation needs a cue** in the film (music or a setup line in the minute before). On a rewatch, it doesn't.
- The body never names an emotion. A View may only name a feeling the viewer named, or one the scene's own SDH cue makes unambiguous (a [laughter] cue in a comedy beat).
- Two possible beats and no cue: claim the scene, not the beat.
- Sync error over 10 s: scene-level claims only.

Confidence of a candidate = event confidence x attribution confidence x sync confidence.

## 6. The Human Library (sources)

Twelve rules, each sourced. Eleven verified on publisher or index pages; startle latency is from a secondary summary and marked approximate. Highlights:

- Attention shows as a brief pulse slowdown, largely gone on re-presentation (Bradley, Keil and Lang 2012, *Frontiers in Psychology*).
- In film, pulse speeds up in anticipatory suspense set up by narrative and music (Bente et al. 2022, *Humanities and Social Sciences Communications*, n = 105).
- Engagement suppresses fidgeting, including at the thigh, where our phone sits (Witchel et al. 2016, *Frontiers in Psychology*).
- Audience stillness reads as engagement (Theodorou, Healey and Smeraldi 2019, *Frontiers in Psychology*).
- A posture change lifts pulse for 10 to 15 s on its own (Šišáková et al. 2024, *Scientific Reports*).
- Laughter barely moves pulse on average (Buchowski et al. 2007), so laughs are read from movement plus words.
- Phone pulse works only when the body is still (Hernandez, McDuff and Picard 2015, BioPhone).

Full table with findings and limits: `research-view-formula.md`, section 3.

## 7. The View formula

### 7.1 Six kinds of View

| Kind | Body | Words | What it gives the viewer |
|---|---|---|---|
| **Quiet hit** | Hush or Held at a scene | Named it strongly | How it landed: still, not stirred |
| **Echo** | Clean reaction or pulse rise | Named it | Exactly where, or that the body was there too |
| **Unsaid** | A strong, clean event | Never mentioned | A scene they didn't mention |
| **Turn** | State change across a scene join | Either | The point where the Watch changed |
| **Contrast** | Opposite body shapes in two scenes | At least one named | The big scene against the small one |
| **Return** | Same body shape on scenes the Film Library tagged alike | Either | A pattern within this Watch, later across Watches |

### 7.2 Scores and gates

- **S, strength** (sets size): rank of the body event among this Watch's events, plus a bonus when phone and watch agree.
- **W, said-ness** (sets colour): 0 never mentioned, 0.33 only after a guided question, 0.67 named unprompted, 1 named as the strongest or talked about at length.
- **N, novelty**: share of what the View claims that the viewer didn't say (where, how the body moved, when, how long, compared, pattern).
- **C, confidence**: from sections 4 and 5.

**Gates first:** C at least 0.5, and N at least 0.34 (at least one thing the viewer didn't say). Then rank by
**U = C x (0.45 S + 0.35 N + 0.20 W)**.
The weights are starting values, tuned once on the evaluation set, never on one viewer.

### 7.3 First look: three, varied

Code picks the top 3 by U with three rules: never two Views on the same scene; penalties for the same arc (x0.5) and same kind (x0.7); and the set must contain at least one View the viewer will recognise (W 0.67 or more) and at least one they never said (W 0.33 or less). That mix is what makes it feel like a mirror rather than a report. If fewer than 3 pass the gates, show fewer.

### 7.4 Unwind and zoom

- **Arc level:** each arc shows its best View, or a bare reel if none passes. A Turn splits into its before and after scenes. A Return draws a thin line linking its scenes.
- **Scene level:** every scene with a passing candidate shows its View; size and colour are recomputed among the Views at that level.
- **Zoom, up to 3 lines:** what's on screen (from the Film Library, present tense); what the body did (in words, durations allowed, no bpm or scores); the viewer's own words, verbatim, or the line is dropped.

### 7.5 Is every View both Spoken and Unspoken?

Every View carries a body part. The Spoken part is the viewer's own word when they gave one. When they didn't (the blush Views), the Spoken side is the film's own words: the scene, the character, the line. That keeps your colour rule (blush = body only) and your "both layers" rule from colliding. **This is decision 1 in section 15.**

## 8. The voice of the Views

The Writer gets only gated candidates and a style card:

- **2 to 6 words.** Something the viewer could say about their own Watch.
- **Anchor on the film, not the clock:** a character, a scene, a line.
- **Borrow the viewer's own word** whenever one exists.
- **Body words stay literal:** still, shifting, stirred, settled, went quiet, didn't move.
- **Never:** labels of the person, verdicts on the film, advice, scores, percentages, an emotion the viewer didn't name, anticipation without a cue, words with two meanings, and "but" setting the body against the viewer's word (it reads as a contradiction).
- **Zoom voice:** second person, present tense, plain and warm, like a friend who was in the room and noticed.

Example lines from Rock On (all from the formula, none of them hand-picked):

| View | Size | Colour | The dimension the viewer hadn't said |
|---|---|---|---|
| **Sleepy and shifting** | largest | deep red | She called the last stretch sleepy. Her body moved in more than half of every minute from the contest decision on, and only after the old song ended |
| **Hardest hit, went still** | medium | deep red | How it landed: the stirring at the off-key attempt stopped as Aditya walked in, and stayed stopped through the reunion |
| **Stirred at the voicemail** | medium | blush | A scene she never mentioned drew the one clean jolt of the film, a second after Aditya's plea to Sakshi ends |

These replace the scientist's draft "Sleepy, but couldn't sit still" (the "but" confronts her own word) and "Moved by the voicemail" (reads as an emotion claim).

Zoom on "Hardest hit, went still":
> Aditya walks into the old rehearsal pad, fixes the pitch and sings.
> You had been stirring through the off-key attempt. As he walks in, you go still, and stay still for the whole reunion.
> "Aditya coming back hit me hardest." *(must be her verbatim words in the product)*

On unwind: "Still through Joe's song" (arc A), "Held through the fight" (arc B, the 6-minute pregnancy reveal, unmentioned), "Not a twitch for the old song" and "Shifting from the contest on" (the two halves of "Sleepy and shifting"), and a Return line across scenes 5, 16 and 19: "Still whenever they really sang".

## 9. The four agents

| Agent | One job | Runs | Model | Why |
|---|---|---|---|---|
| **Film Reader** | SDH subtitles into the Film Library | Once per film, offline | Gemini 3.1 Pro (preview), fallback Gemini 3.5 Flash | Long input, structured output, about $0.50 per film, and the course is presented at Google |
| **Interviewer** | Picks and words Q2 to Q5 from the candidates, extracts each answer, decides when to stop | Up to 5 calls, live | Claude Sonnet 5.5 | Warm voice matching the Writer, 3 to 6 s per turn |
| **Writer** | Phrases Views and zoom lines | Once, plus rewrites | Claude Opus 5.5, blind-tested against Claude Fable 5.2 in week 2 | Your articulate expert: the only words the viewer keeps |
| **Checker** | Checks each View against evidence and tone | After each Writer pass | Code gate first, then GPT 6.2 Sol | A different model family catches different mistakes |

Model names and prices were read from the official pricing pages on Dec 2 2026. API id strings must be confirmed in week 1.

**Why not five or more:** a librarian is the database, a nurse is the body engine, a detective is the Attributor, a manager is the graph. **Why not three:** a writer can't check itself, and running the strongest model five times while the viewer waits is too slow.

## 10. The Introspect

- **Q1, fixed:** "What stayed with you?"
- **Q2 to Q5:** aimed at the strongest candidate not yet covered, one scene each, anchored by what was on screen ("When Aditya leaves the message on Sakshi's machine, where were you?"), never by a time or the body. No yes/no. Always allow "don't remember".
- **Stops at:** 5 questions; "That's all"; two weak answers in a row; top 3 candidates covered; nothing left to ask.
- **Pull, never push:** it can be paused and finished later, so "Scenapse speaks only when you open it" still holds.

## 11. Data and backend

- **Review Cassette 0.3**, additive to 0.2: `body_events`, `attributions`, `spoken.introspect.turns` (question, answer, extracted words), and `playback.reelview` (reel arcs and scenes, body track for drawing, Views with level film/arc/scene, parent, span, size, colour, kind, zoom lines, evidence ids, check status, first-look order).
- **13 new SQLite tables**, including film libraries, body events, introspect turns, views, agent runs (tokens, cost, latency), and viewer history. **No table or column can hold a type, trait or score of the person.**
- **New endpoints:** build a film library (admin), start after-watch, get and answer the Introspect, finish early, get the Reelview, and two deletes (my answers, my whole Watch).
- **Orchestration:** LangGraph with a SQLite checkpointer, so the Introspect pauses and resumes.

Full schemas: `architecture.md`, sections 3 and 4. Where it still uses the old five relation kinds or the dropped examples, this doc wins.

## 12. Guardrails, privacy, cost, speed

- **Evidence on every View.** Every View points to body event ids, scene ids and quote spans. Every quoted word is checked verbatim. No evidence, no View.
- **Code gate rules:** banned words and forms (labels, clinical words, scores, advice, em dashes, the word "moments"), anticipation only with a cue, no confounded event called a reaction, 2 to 6 words, zoom under 30 words a line.
- **Privacy:** raw sensor data and names never leave our server. Models get event kinds, scenes, relative strengths and the viewer's answers. Paid API tiers only. Consent screen before the first Watch, built in week 1. **Harini's Rock On data needs her written consent before it's shown at Google, or it gets anonymised.**
- **Cost:** about $0.45 per Watch ($0.69 if Fable wins the writing test), about $0.50 per film. Around $15 at course scale.
- **Speed:** Q1 in under 3 s. The Reelview takes 40 to 100 s after the last answer. **For the demo, show a pre-run Reelview and run the live one as a bonus.**

## 13. Evaluation (thresholds set before any results)

At least 10 viewers, one full film each.

- **Did you know this** (headline): at least 60% of viewers mark at least one true View as new to them.
- **Sounds like me** (headline): median at least 4 of 5.
- **True for you:** at least 70% true or partly true.
- **Recognition:** picks their own View over a decoy at least 75% of the time over 30 or more trials.
- **Trace-ability:** 100% of quotes and numbers traced.
- **Shifted control:** with the body record shifted 1 to 10 minutes at random, at least 80% of candidates fail the gate.
- **Variety:** two viewers of the same film share under 30% of phrases.

## 14. Build plan (3 people, 3 weeks)

- **Week 1, end to end on Rock On with stand-ins.** Rock On importer, hand-made Film Library from the 24-scene map, fixed questions, Writer live, code gate, consent screen, deletes, flush-on-end, the Reelview UI on a static reel.
- **Week 2, the real agents.** Film Reader on the Rock On SDH file (scored against the hand map), Interviewer, Checker, Writer A/B, unwind and zoom, the scientist's engine swapped in.
- **Week 3, real Watches and the demo.** Recruit 10 classmates now for a 30-minute feature clip each, run the evaluation, record a backup demo video.
- **Cut in this order if late:** voice answers, Viewer History beyond the facts row, Writer A/B, the second film, the Checker model (keep the code gate).

Suggested owners: AI pipeline, backend and data, frontend. Harrish holds the Mac and the iOS app, so keep his share light.

## 15. Decisions for Santhosh

1. **Can a View be body-only (blush)?** Recommended: yes, with its Spoken side taken from the film's own words, and at most one blush View in the first look.
2. **Is a watch required?** Recommended: no. Phone-only gave the same three Rock On Views; the watch deepens the zoom.
3. **Harini's data at Google:** her consent, or anonymised as "Viewer A"?

## 16. Files

All in `Scenapse\AI Core` (and the project's `scenapse/ai-core/` folder): this doc; `research-view-formula.md` (full formula, 12 attribution rules, Human Library with sources, Rock On worked example); `architecture.md` (schemas, endpoints, costs, decision records); `premortem.md` (devil's advocate review); `research-scripts/` (code that reproduces every number).

## 17. Version 2 changes (after the second audit, Dec 2 evening)

**Why:** Santhosh's review: the Views were not magical enough, six kinds is too few, and the design thought about one film instead of millions of viewers and billions of Watches. The second audit (audit-2.md, 16 findings) agreed.

### 17.1 An open View system replaces the six kinds
View = Scope x Family x Voice. Families live in a registry (a data file), so adding one never touches the pipeline. Each family carries an evidence rule, allowed voices, a risk note and a viewer switch.

| Scope | Families | Example | Needs |
|---|---|---|---|
| This scene | Jolt, Hush, Held, Lag, Hand to face, Pulse up while still, Unsaid scene | "One second after 'come home'" | One Watch |
| This Watch | Turn, Contrast, Your word placed, Recurrence, Extremes, Replay, Aftershock | "Still at all three songs" | One Watch |
| This film, rewatched | Same place, Moved place, New here | "This time the jolt came later" | Two Watches of one film |
| You across Watches | Kind tally, Milestone, Time and company, Carried across | "Third goodbye this month that stopped you" | History, opt-in |
| You beside the crowd | With the crowd, Apart, Rarely | "Most jolt at the door. You were already still." | 200+ viewers of the film |
| A shared Watch | Same second, Opposite, One room | "You and Meera jolted together" | Friends who both opt in |
| The film's craft | Music and tapping along, Cut and silence, Mirror, Setup and payoff, Actor, Director | "You stopped moving at the silence" | Film Library tags; history |

Course build: the first two scopes plus Replay and Music. Others switch on as data arrives. Cross-Watch, crowd and shared families are opt-in and state counts over dated windows, never traits.

### 17.2 Eight voices and the new style card
Voices: the film's own line; time as the surprise; the tease of the unsaid; the film's image as the verb; counting; contrast inside the Watch; your word, placed; the Watch remembers.
Style card: 2 to 7 words; one voice per View; the surprise sits in the phrase, not the zoom; the film is always present (character, line of 4 words at most from the subtitle file, song, image); figurative wording only when the literal reading is checkable. Still banned: an emotion the viewer did not name, labels, verdicts, advice, scores, anticipation without a cue, any line that corrects the viewer.

### 17.3 Rock On, reworded
First look: "Aditya walks in. You stop." (deep red) / "'Sleepy', on restless legs" (deep red, largest) / "One second after 'come home'" (blush).
Unwind: "Six minutes, nothing moved", "Still at all three songs", "Restless on the silent walk", "Still while Joe's song is cut", "Restless at the cruise job".
Checks before shipping: "come home" must match the subtitle file; zoom line 3 must be verbatim; KD's laughs stay out until placed by an Introspect answer.

### 17.4 Variety engine
Different by evidence first (the Writer must use the viewer's own second, count, length or word); a per-viewer memory of the last 100 Views (family, voice, phrase shape) so recent ones lose ties; a per-film cap (about 5% of viewers on one phrase, then an equally true alternative wins); history unlocks new scopes; thin evidence means fewer Views, never filler. Novelty dimensions extended: against last time, beside the crowd, with the character, with the music.

### 17.5 Built for scale
Possible only at scale: a crowd reaction map per film (within-Watch ranks in aggregate, floor of 200 viewers); a Film Library corrected by the crowd, including dialogue-free beats and cut alignment; a Human Library measured on our own Watches; rewatch and cross-Watch Views.
Must change: cost (strongest model writes only the first look, cheaper model for unwind, film-side wording written once per film; target a few cents, unmeasured); Postgres and object storage; one model interface per role with pinned fallbacks; Film Libraries built on first Watch with licensed or player-read subtitle timing; a rotating bank of Q1s; batched checking.
Stricter: health-data law (Washington My Health My Data Act, RCW 19.373, plausibly covers motion-derived Views; separate consents, vendor data agreements, EU residency; a lawyer must confirm); quote filtering on share cards; Scream Score is the closest competitor, so the edge is the words, any film, no score.

### 17.6 New decisions for Santhosh
Crowd Views at 200 viewers, opt-in, aggregate only? Cross-Watch Views opt-in and count-based? 7 words a View instead of 6?

### 17.7 Added Dec 2, 5:22 PM ET (Santhosh said "add it")
- **Views you can answer.** A blush View (body only) can be tapped and answered ("Say why, in your own words"). It then deepens toward red and the words become its third zoom line. Answers, shares and ignores are the learning signal that tunes family and voice weights. Never required.
- **The week-later View.** One question waits in the Cassette a week after a Watch ("What do you still remember?"), pull only, no notification. The answer set against the body becomes a View in a new family, What stayed. Needs a second dated Introspect turn on the Cassette.
- **Sample Reelview** (clickable, from the real Rock On Watch): https://claude.ai/artifact/GRSjpmYKMttS6oMSfDUA6W, file reelview-sample.html.

## 18. Added Dec 3: the Introspect as a conversation, Circuit and Crosstalk, Overdub

Full text is in the Claude Doc (canonical), under "The Introspect". Summary:

- The Introspect is a conversation with a ceiling. The viewer talks first on one open prompt. Scenapse speaks at most five times, shows no count, and stops when the viewer stops. Each prompt is a scene from the film (never a reading) and grows from the last answer. One prompt is a decoy about a scene where the body did nothing. The Reel stays sealed until the Introspect ends.
- The Analyst: before each turn, code builds one brief (body events with confidence, Film Library scenes, everything said and by whom, history). The Interviewer ranks the gaps and picks one move: follow, bridge to a scene, or stop. Same step serves solo and group.
- Modes, in build order: text, turn-based voice (hold to talk, transcribe, speak the next prompt), Crosstalk in person. Remote and live interruptible voice later. Voice figures unmeasured.
- Circuit = a Watch with more than one viewer. Crosstalk = the Introspect inside a Circuit. Each viewer keeps their own Cassette; friends lead and may ask anything; Scenapse slides scene-only cards when talk goes quiet; every sentence belongs to its speaker; own phone as mic or tap-your-name for the course.
- Risks: performing for friends (mark as said in company, private Overdub after), leaks through cards, consent before recording, audio retention (recommended: keep transcript, drop audio).
- Scene readings: a zoomed scene shows a one or two sentence reading, film first, no numbers. Overdub is the one action to correct, add or ask for more; raw readings sit behind it as "The Record".
- One-liner above the rack in the Room (Dec 3): no new agent. It is a View at the "you across Watches" scope: code aggregates across cassettes, the Writer phrases one line, the Checker traces it. Recomputed only when a cassette lands or the viewer overdubs. Counts and places, never a label for the person. Floor: the same thing in at least three Watches (starting value, untested); below that, show the strongest View of the latest Watch. Tapping it pulls out the cassettes behind it. Shown only to the viewer; recommended on by default with an off switch. Possible name: the Marquee.
