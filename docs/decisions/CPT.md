# CPT · Concept and product rules

What Scenapse is, and the rules every feature must obey. If a new feature breaks one of these, it needs an explicit decision from Santhosh, recorded here.

Status words: `TAKEN` · `RULE` · `REJECTED` · `SUPERSEDED` · `PARKED` · `OPEN` · `LESSON` (see [DECISIONS](../DECISIONS.md)).

## The idea

### CPT-01 · A review made of your body and your words `TAKEN` · 2026-11-21 · Santhosh
During the film the body is recorded (the Unspoken). After it, the viewer is asked about the film (the Spoken). The two together make the review. Every review ever written is only the spoken half.

### CPT-02 · Measure engagement, not feelings `RULE` · 2026-11-20 · Santhosh
Body signals say how strongly the film held you and where. They do not say what you felt. Named feelings appear only if the viewer said them.
- Rejected: emotion labels ("you were afraid"); a 0 to 10 "moved" score; the engagement ladder Drifting, Watching, Held, Gripped, Riveted (dropped with the no-scores rule, CPT-05).

### CPT-03 · Beats that stood out, not a continuous line `RULE` · 2026-11-21
Report the peaks and the notable stillnesses. Never pretend to measure feeling every second.

### CPT-04 · Context decides where to look; only the viewer decides what it means `RULE` · 2026-11-22 · Santhosh
Film script and arcs, genre expectation, audience reception and the viewer's history guide where Scenapse looks and what it asks. Conclusions come only from the viewer's body or the viewer's own words.

### CPT-05 · No scores, no viewer types `RULE` · 2026-11-23 · Santhosh
No grade ("82% focused"), no label ("thrill seeker", "The Critic"). A score invites performing for it; a label puts people in a box. The reward is seeing your own Unspoken.
- Supersedes: viewer types from 10 to 20 viewings (Nov 21) and sign-up self-classification (Nov 22).
- See OPEN item CPT-16 for the watcher-habits question.

### CPT-06 · Ask about the film, not the body `RULE` · 2026-11-23
Questions name the scene ("what do you remember around the wardrobe?"), never "your pulse rose". Never read timestamps to the viewer; ask what stood out and map the answer to the scene.

### CPT-07 · A mirror, not a verdict `RULE` · 2026-12-02 · Santhosh
The Retrospect shows the viewer back to themselves, Reel first. No confrontational lines ("You said X hit hardest, but your body...").

### CPT-08 · AI lines are a reviewer, not a body translator `RULE` · 2026-12-07 · Santhosh
No "you moved", "you jolted", "still for 6 min". Combine body, film and what was said into a take where the film acts on the viewer ("Her news held you longer than anything else"). Numbers go in the small evidence tag, never the sentence. Never first person ("I wonder" reads as someone judging); a hedged "seems" is fine, with Overdub to correct it. Details in [AI](AI.md).

### CPT-09 · The reward changes behaviour `TAKEN` · 2026-11-23 · Santhosh
The review is the reward for watching with the phone in the pocket, not in the hand. The sensing requirement itself is the behaviour change. Guard: never show a focus score (it can be gamed).

## Speaking to the viewer

### CPT-10 · Scenapse speaks only when you open it `RULE` · 2026-11-21 · Santhosh
No nudges, no prompts. The review waits until the viewer looks ("any app that nudges is noise").
Allowed exceptions, all opt-in:
1. Pre-Watch reminder (2026-11-23): asked at sign-up, "Remind me to WIRE before a Watch?"; if yes and a Watch is coming with a device not set up: "Upcoming Watch. WIRE it?".
2. Ready alert (2026-12-07): one alert per finished thing (REelVIEW ready, Splice ready), never a second. Phone notifications are asked at sign-up and are off by default; everyone gets the in-app Rack alert. Local notifications only (no push service yet).
3. Booked Watch reminders, seats and the Introspect note (2026-12-19): each has its own switch in Profile, Notifications ([APP-21](APP.md)). A reminder is chosen when booking; a seat kept for you is on by default because a person sent it; "your Introspect is waiting" is one notification per Watch, never repeated, and is offered once after a first Watch.
- Rejected: one soft in-character notification per viewing (Nov 21 idea, overtaken by the three above).

### CPT-11 · Live steps never wait; built things cook and alert once `RULE` · 2026-12-07 21:37 · Santhosh
The Introspect never makes the viewer wait for a question. The REelVIEW and Splice lines are built in the background; the viewer may leave. Full rule in [AI-27](AI.md).

## Data and consent

### CPT-12 · Consent and minimal data `RULE` · 2026-11-23
Each device is switched on by the viewer. Recordings are motion and heart rate only. Camera optional, off by default. **Scenapse never records sound**; in a SpliceCast, speech becomes text on the phone and audio never leaves it.

### CPT-13 · Theatre and Streaming Watch modes `TAKEN` · 2026-11-23 · Santhosh
Every Watch is tagged with its mode. The course build covers Streaming (extension detects the film); Theatre is later.

## Watching together (Splice)

### CPT-14 · Starting a Watch and a Splice `TAKEN` · 2026-12-07 11:12 · Santhosh
1. The extension detects the film; the phone shows "Watch detected"; the viewer pockets the phone and **double-taps the pocket** to start. Film, phone and gadgets start together.
2. Splice: the host taps "Splice Watch" on the detected Watch, a QR code appears, friends scan it and knock; the film waits for everyone; after 30 s the host may "Start without X?".
3. One room, one screen, several phones. The host's laptop keeps the film clock; phones use server time.
- Rejected: "open app, one tap, then pocket"; inviting friends before or during the film and later guessing "were you together?".

### CPT-15 · No private takes; SpliceCast is the group Introspect `TAKEN` · 2026-12-07 11:12 · Santhosh
Each person gets Introspect questions meant for the others (no two alike), holds the phone as a mic, asks, and the answer lands in the answerer's own cassette. Any turn order. Voice consent once, on joining.
- Rejected: a private first take before the group talk; typed SpliceCast.

## Open

### CPT-16 · Watcher habits vs no viewer types `OPEN` · since 2026-11-28
On Nov 28 Santhosh asked for watcher habits in the Room (fidgeter, still watcher, snackie, pit-stopper) shown as habits with evidence counts, never a score. This conflicts with CPT-05. His confirmation was never recorded. Until he decides, nothing labels a person.

## Settled: do not re-raise as risks (Santhosh, 2026-11-22)
- Auto-sync is solvable through onboarding (pick services, per-device consent, tickets and calendar).
- Sharing with others is the weekly-retention answer; the body map is only the tip.
- Pricing is decided after the build.
- "Make the magic exist first, perfect later."

## Why it must exist (sourced 2026-12-12)
Phones split attention while watching (Omdia 2026: 3 in 4 US TV viewers); memory of an episode fades fast (Furman 2007: 53% at one week); what people say and what their bodies show disagree (Richardson 2020); body-level response predicts public ratings better than stated ratings (Dmochowski 2014); one accelerometer can detect enjoyment (Martella 2015). Closest competitors: ScareScore and Scream Score (horror, smartwatch, a fear score). Scenapse differs: phone alone, any film, the Spoken layer, no score. The New York Times agreed to buy Letterboxd (2026-12), which shows the value of the review layer.
- `RULE` The viral "one-liner reviews" X post is a team screenshot, never cite it as a sourced fact.
