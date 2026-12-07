# The View formula: research spec

Scenapse AI core, research scientist, Dec 2 2026. Status: proposal for the founder. Built on BRIEF.md, the Rock On field test (one viewer, one sitting) and the sources listed in section 3.

Scripts that reproduce every number computed here: `/mnt/project-files/scenapse/ai-core/research-scripts/` (`hr_engine.py` runs the watch part of the body engine on the real Rock On export; `score.py` and `score_anchor.py` run the scoring and selection). Both were run twice with identical output.

## 0. Decisions in one page

1. **Keep:** body engine as plain code; View = film anchor + body + words; size from body, colour from words; top 3 with diversity; a second model checks every View.
2. **Drop "Felt it coming" and "Heart got there first".** The pulse 91 burst at 1:22:57 is a seat shift (tilt change 8.8 degrees), it sits on a different scene (the walk to the rehearsal pad), and it is 75 to 130 s before Aditya walks in. Every attribution rule below rejects it. The honest reading is the reverse and more interesting: she went still and her pulse stayed level for the scene she named hardest.
3. **Replace the five relation kinds** with six kinds built on one question each: does the body agree with the words, and what shape did the body take? (Section 4.1.) "Timing: before" stops being a kind of its own on a first Watch. It is only allowed with a cue or on a rewatch.
4. **Add one new body event, the "hush"**: stirring that stops at a beat. Stillness on its own cannot be measured from a phone, but stillness that begins right after movement can, because it is defined by the movement before it.
5. **Gates before ranking.** A View must pass a confidence gate (0.5) and a novelty gate (at least one claim the viewer did not say). Then it is ranked by strength, novelty and said-ness.
6. **Agents:** the Detective's linking work becomes code (the rule table in section 2). Only question planning stays LLM, and it can live inside the Interviewer. That leaves four LLM roles: Film Reader (offline), Interviewer, Writer (strongest model), Checker (different model).
7. **Rock On first look**, as the formula picks it: "Sleepy, but couldn't sit still", "Hardest hit, went still", "Moved by the voicemail".

## 1. Body engine (plain code, no LLM)

All thresholds are relative to the viewer's own levels in this Watch. Nothing is compared across people.

### 1.1 Inputs and preprocessing

| Stream | Rate | Preprocessing |
|---|---|---|
| Phone accelerometer, user acceleration (gravity removed) | 50 to 100 Hz | magnitude, high-pass 0.5 Hz, 1 s RMS = `a(t)` |
| Phone accelerometer with gravity (uncalibrated) | same | 5 s median gravity vector `g(t)` for tilt |
| Phone gyroscope | same | 1 s RMS, used to confirm bursts and for the at-rest pulse |
| Watch heart rate (workout session) | about every 5 s | drop duplicates, no smoothing |
| Film clock events | event stream | `media_at` maps wall clock to film second |

Baselines, computed once per Watch:
- `F` (phone floor) = median of `a(t)` over the stillest 50% of seconds in the Watch, excluding the first 3 minutes. (Field tests: the resting phone sits at the sensor floor, so F measures the sensor, not the person. That is why stillness is never graded.)
- `R` (resting pulse) = 20th percentile of watch HR in the first 10 minutes of film. Rock On: 62 bpm.
- `B(t)` (local pulse level) = centered rolling 180 s median of watch HR.
- `sd` = SD of `HR - B(t)` over samples within 8 bpm of `B`. Rock On: 2.4 bpm.
- `gap` = median time between movement bursts in this Watch.

Masks (no event is reported inside these): the first 3 minutes after play; 10 s either side of any play, pause or seek; any second where the phone leaves the lap (tilt over 30 degrees or screen on); credits.

### 1.2 Event definitions

| Event | Device | Definition | Strength (for size) | Detection confidence |
|---|---|---|---|---|
| **Burst** | phone | `a(t) >= 10 F` for at least 1 s; merge bursts closer than 5 s | `log10(peak / F)` | High. Rock On: caught 7 of 10 watch pulse bursts in the 20 s before the peak (chance about 1.8 of 10), all 5 big ones |
| **Stir** | phone | `3 F <= a(t) < 10 F` for at least 1 s | same | Medium (could be breathing, a hand on the phone) |
| **Reposition** | phone | burst with tilt change of 5 degrees or more between the 5 s gravity median before and after | flag, not strength | High for detection. Rock On random times: median 0.3 degrees, 90th percentile 5.3 |
| **Clean reaction** | phone | burst with tilt change under 2 degrees | as Burst | High for detection; meaning (laugh, wince, jolt) unknown from the body |
| **Hush** (new) | phone | moving share at least 25% in the 60 s before, at most 5% in the 60 s after, and the switch happens within 10 s | moving share before minus after | Medium high. It is defined by movement, which the phone measures well |
| **Held stretch** | phone | at least 90 s with moving share under 8% and no Burst | `duration / gap` | Medium. Absorbed and dozing look the same; only words or context separate them. Never graded as "extra still" |
| **Restless stretch** | phone | rolling 60 s moving share of 30% or more for at least 2 min, or 3 or more Repositions in 5 min | mean moving share | High for detection, low for meaning (bored, uncomfortable, or agitated) |
| **Pulse rise** | watch | `HR - B(t) >= max(8, 2 sd)`; merge within 20 s | `(peak - B) / sd` | High for detection (watch). Meaning blocked if a Reposition comes before it (section 2) |
| **Rise while still** | watch + phone | Pulse rise with no Burst or Stir in the 30 s before the peak | as Pulse rise | High; the cleanest sign of a felt response, but rare (Rock On: zero of 11) |
| **Lifted stretch** | watch | `B(t) >= R + 8` for at least 3 min | `B - R` | High for detection; confounded with restlessness |
| **Settle** | watch | `HR <= R - 4` for at least 60 s during a Held stretch | `R - HR` | Low. Watch error while sitting is about 5 bpm (source H10). Rock On: zero scenes qualify |
| **Pulse at rest (phone)** | phone | ballistocardiogram from accel/gyro, 7 to 13 Hz, only in Held stretches with good signal | none | Low. Used only to fill the resting level when there is no watch. Never used for rises (movement swamps it) |
| **Pause / Rewind / Skip / Early stop** | film clock | seek back of 5 s or more = Rewind; seek forward = Skip; stop before credits = Early stop | Rewind count per scene | Exact. Meaning open (rewatch a line, missed it, went to the kitchen) |

### 1.3 What each setup can honestly support

| Claim | Phone only | Phone + watch |
|---|---|---|
| Where the body reacted (Burst, Clean reaction) | Yes | Yes |
| Went still after stirring (Hush) | Yes | Yes |
| Sat through a scene without moving (Held) | Yes, as absence only | Yes |
| Restless stretch | Yes | Yes, plus Lifted pulse |
| Pulse rose | No (pulse at rest only) | Yes, after the confound check |
| Pulse rose while still | No | Yes |
| Pulse settled below rest | No | Weak; needs at least 4 bpm for 60 s |
| "Extra still", depth of stillness | No | No |
| Which emotion | No | No (needs words or the film's scene kind) |

## 2. Attribution: linking a body event to a scene or beat

The Film Library gives every scene start and end, every subtitle line with its time, and every SDH sound cue (`[tense music]`, `[door slams]`). Sync error `e` comes from the film clock (Rock On: play pinned to within about 4 s by the watch workout end).

| # | Rule | Window or condition | Why (source) |
|---|---|---|---|
| A1 | A Clean reaction belongs to the beat that ends just before it | stimulus in `[onset - 5 s - e, onset + 0.5 s + e]`; prefer a subtitle line end or SDH cue in that window | Startle reaches the limbs within about 0.4 s (H1); laughs and winces follow a line within seconds (unverified, see H7) |
| A2 | A Pulse rise is anchored to the movement before it, not to its own peak | if a Burst falls 5 to 30 s before the peak, use the Burst onset; else look for a stimulus 8 to 30 s before the peak | Rock On: phone movement leads the pulse peak by 10 to 18 s (r 0.73 at that lag vs 0.32 best shifted control) |
| A3 | A Pulse rise that follows a Reposition is not a film reaction | Reposition within 30 s before the peak: film confidence x 0.2 | Posture change alone lifts pulse for 10 to 15 s (H6); Rock On: 4 of the 5 biggest rises came with a seat shift |
| A4 | A Reposition at a scene join is a release, not a reaction | Reposition within 15 s of a scene boundary: tag "between scenes" | Rock On: shifts fell at 1:22:33 (walk to the pad) and 1:33:45 (just after the song ended) |
| A5 | Held, Hush and Restless belong to the scenes they cover | assign to a scene if the stretch covers 70% of it; a Hush belongs to the beat at its switch point | Duration events have no lag problem at scene scale |
| A6 | **The 80-s-early problem**: an event belongs to what was on screen at that time | an event more than 30 s before a beat can never be attributed to that beat on a first Watch | Rock On: the 1:22:57 rise is a seat shift during the walk to the pad, 75 to 130 s before the entry |
| A7 | Anticipation needs a cue on a first Watch | body change in the 30 s before a beat counts as anticipation only if the Film Library holds a setup line or music cue in `[beat - 60 s, beat]` and the event is not a Reposition | Bente et al. 2022: anticipatory pulse rise tracked expected violence set up by narrative and music (H3) |
| A8 | Rewatch changes the rules | viewer history says rewatch: anticipation lead allowed up to 60 s without a cue; expect smaller orienting responses | Orienting deceleration is quickly lost when the same picture is shown again (H2) |
| A9 | A big response can echo | for 80 s after an intense Burst or Pulse rise, a further pulse bump is not a new reaction unless a new Burst starts it | The cardiac defense response runs four phases over about 80 s (H11) |
| A10 | Laugh vs wince vs jolt is never read from the body | the phrase may say the body moved; it names an emotion only if the viewer did, or the scene kind is unambiguous (Film Library tags comedy beat with a laugh cue in SDH) | Laughter barely moves the pulse on average (H7), and movement looks the same either way |
| A11 | Two candidate beats, no cue | attribute to the scene, not the beat, and halve attribution confidence | Avoids false precision |
| A12 | Sync error over 10 s | scene level only, no beat level claims | Beat windows are a few seconds wide |

Confidence for a candidate View: `C = c_event x c_attr x c_sync`, where `c_event` is from the table in 1.2 (high 0.85 to 0.9, medium 0.6 to 0.75, low 0.4), `c_attr` starts at 0.95 for a full-scene duration event or cue-locked reaction and is multiplied by the factors above, and `c_sync = 1 - e / 60` (minimum 0.5).

## 3. The Human Library

Precomputed rules, each with what it lets the engine do. "Verified" means I opened the source or its publisher page in this session and read the stated finding. Peer-reviewed unless noted.

| ID | Rule for the engine | Finding | Source | Status |
|---|---|---|---|---|
| H1 | Startle-caused movement starts within about 0.4 s of the cue; allow 2 s for phone smoothing | Blink 20 to 40 ms, neck 75 to 121 ms, arms 125 to 195 ms, legs 145 to 395 ms | Davis (1984), *The mammalian startle response*, as summarised in Wikipedia "Startle response" | Secondary source only (Wikipedia summary of a book chapter). Treat numbers as approximate |
| H2 | Attention shows as a brief pulse slowdown; deeper and longer for emotional, especially aversive, content; largely gone on re-presentation (rewatch) | "Heart rate deceleration [is] a classic measure of orienting"; for emotional pictures it is "deep and prolonged"; "cardiac deceleration is quickly eliminated when the same picture is re-presented" | Bradley, Keil & Lang (2012), *Frontiers in Psychology* 3:493 | Verified (publisher page). Pictures, not films; no seconds given in the text |
| H3 | In films, pulse speeds up in anticipatory suspense (cued by narrative and music) and slows briefly at visual events | N = 105; inter-beat interval was the only measure that tracked moment-to-moment suspense ratings in all conditions; anticipatory phase drove the effect; pulse slowed as tense music paused before the stab, then rose after it | Bente, Kryston, Jahn & Schmälzle (2022), *Humanities and Social Sciences Communications* 9 | Verified (publisher page). One 5.5 min short film. "Anticipation needs a cue" is my inference from it, not their stated law |
| H4 | Engagement suppresses fidgeting, including at the thigh (where our phone sits) | Engaging vs boring reading cut head and thigh movement by 42% (n = 27); thigh also lower in a video game | Witchel, Santos, Ackah, Westling & Chockalingam (2016), *Frontiers in Psychology* 7:157 | Verified (publisher page). Lab, reading and games, not feature films |
| H5 | Audience stillness reads as engagement | Audience clips with the least movement were rated most engaged; "collective stillness is an especially salient signal of audience engagement" (48 audience members, live dance) | Theodorou, Healey & Smeraldi (2019), *Frontiers in Psychology* 10:71 | Verified (publisher page). Ratings by observers, not felt engagement; small rating samples (13 and 22) |
| H6 | A posture change raises pulse for 10 to 15 s by itself | Lying to standing: systematic pulse rise for 10.5 to 15 s, top speed about 4 bpm per second (n = 1,045 children and teens) | Šišáková et al. (2024), *Scientific Reports* | Verified (PMC page). Lying to standing, not a seated shift; our Rock On data (n = 1) suggests 20 to 30 s for seated shifts |
| H7 | Laughs show in movement, not reliably in pulse | Genuine laughter raised pulse by 2.1 ± 3.8 bpm on average (range -7.6 to +26.8), 45 friend pairs | Buchowski et al. (2007), *International Journal of Obesity* 31 | Verified (publisher page). Lag from punchline to laugh not covered: UNVERIFIED |
| H8 | Fidgeting goes with a wandering mind (supports reading a restless stretch as drifting, with words) | Fidgeting was predicted by spontaneous mind wandering and inattention, across four studies | Carriere, Seli & Smilek (2013), *Canadian Journal of Experimental Psychology* 67(1) | Verified (Duke Scholars record). Trait-level questionnaires, not moment-level; moment use is an extrapolation |
| H9 | Phone reads pulse and breathing only when the body is still | Pocket or bag phone accelerometer: pulse error 1.16 bpm, breathing 0.26 breaths/min, 12 people, still postures | Hernandez, McDuff & Picard (2015), IEEE EMBC (BioPhone) | Verified (MIT Media Lab page). Our Rock On test matches: 1.7 bpm at rest, fails during bursts |
| H10 | Small pulse dips from a watch while sitting are within error | Apple Watch 3 vs ECG, sitting: mean absolute error 5.24 bpm, weak agreement | Nelson & Allen (2019), *JMIR mHealth and uHealth* 7(3) | Verified (publisher page). One participant, older watch, sparse sampling outside workouts |
| H11 | A strong startle can echo in pulse for over a minute | Response to intense unexpected noise: two accelerations and two decelerations over 80 s; the second acceleration habituates fast | Vila et al. (2003), *Spanish Journal of Psychology* 6(1) | Verified (journal PDF). Lab noise bursts, not film |
| H12 | Viewers' pulses move together on the same film; useful later for a cross-viewer Film Library | 85 of 136 viewer pairs had positive heart rate variability correlation; clips cut from aroused stretches were mildly preferred (w = .27) | So, Li & Lau (2021), *PLoS ONE* 16(2) | Verified (PMC page). Effect small, varied by film |

Not in the library because I could not verify them: a fixed laugh latency after a punchline; any claim that stillness depth measures emotion depth; a seated-shift pulse effect size from a published source.

## 4. The formula

### 4.1 Relation kinds (replaces Timing, Carry, Layers, Recurrence, Against the script)

Each kind answers "what does the body add to the words?" Every View must hold a body part; the spoken part can be empty (that is the blush colour), in which case the phrase anchors on film words.

| Kind | Body | Words | What it gives the viewer | Old kind it replaces |
|---|---|---|---|---|
| **Quiet hit** | Held or Hush at a scene | named it strongly | how it landed (still, not stirred) | Layers (said + felt) |
| **Echo** | Clean reaction or Pulse rise | named it | exactly where, or that the body was there too | Layers |
| **Unsaid** | strong, clean, gate-passing event | not mentioned | a scene they did not mention | Layers (felt only) |
| **Turn** | state change across a scene join (Held to Restless, Restless to Hush) | may or may not | the point where it changed | Timing and Carry |
| **Contrast** | two scenes of this Watch, opposite body shapes | at least one named | the big scene vs the small one | Against the script |
| **Return** | same body shape on scenes the Film Library tagged with the same kind (before the Watch) | any | a pattern within this Watch or across Watches | Recurrence |

Timing-before (anticipation) is allowed only as a qualifier on Echo or Quiet hit when rules A7 or A8 pass. Carry (body stays up after a scene) is allowed only with a watch and only when no Reposition starts it (A3), which in practice makes it rare.

### 4.2 Candidate generation

```
events   = body_engine(phone, watch, film_clock)                 # section 1
linked   = [attribute(e, film_library, rules A1..A12) for e in events]
scenes   = group linked events by anchor scene (scene where the body event itself sits)
words    = interviewer.extract(answers) -> list of {scene_id | arc_id | "film", 
                                                     dims_said: subset of DIMS, 
                                                     strength: 0..1, quote_span}
DIMS     = {where, how_body, when, how_long, compared, pattern}

for each scene s with linked events:
    for kind in KINDS: if kind.condition(s, words): emit candidate v
for each pair (s1, s2) with opposite shapes and one named: emit Contrast
for each scene-kind tag k from film_library with >= 3 scenes:
    if same body shape on all and p_chance(k) < 0.1: emit Return
```

Each candidate carries: `kind`, `anchor_scenes`, `arc`, `event_ids`, `claim_dims` (what the View says), `quote_span` (if any).

### 4.3 Scores

```
S  (strength, sets size)  = 0.6 * pct_rank(event strength among same-type events in this Watch)
                           + 0.4 * agreement   # 1.0 if phone and watch agree, 0.5 if one channel
W  (said-ness, sets colour) = 0     not mentioned
                            = 0.33  mentioned only after a targeted question
                            = 0.67  named unprompted
                            = 1.0   named as the strongest, or talked about at length
N  (novelty)   = |claim_dims - dims_said(scene)| / |claim_dims|
C  (confidence) = c_event * c_attr * c_sync            # section 2

gate:  C >= 0.5  and  N >= 0.34   (at least one thing the viewer did not say)
U = C * (0.45*S + 0.35*N + 0.20*W)     for gated candidates, else 0
```

Why these weights: strength leads because size is the body; novelty next because the founder's rule is "a dimension not said"; said-ness last but nonzero so the viewer recognises themselves in at least one View. They are starting values, to be tuned only on the evaluation set in section 6, never on one viewer.

Display: size = tercile of S among the Views shown at that level (no numbers). Colour = W mapped blush (0) to deep red (1).

### 4.4 Selection of the first look (top 3, diverse)

```
chosen = []
while len(chosen) < 3 and pool:
    adj(v) = 0 if v.anchor_scenes overlaps any chosen
             else U(v) * 0.5^(same arc as a chosen) * 0.7^(same kind as a chosen)
    if len(chosen) == 2:            # slot rule
        require at least one chosen-or-candidate with W >= 0.67   (recognition)
        require at least one chosen-or-candidate with W <= 0.33   (the unsaid)
    chosen.append(argmax adj)
if fewer than 3 pass the gates: show fewer. Never pad with gated candidates.
```

### 4.5 Unwind and zoom

- **Arc level.** Each arc shows its single best gated View (by U), or nothing if none passes. A first-look View sits on the arc of its anchor scene, so unwinding it reveals its arc's siblings. Return and Contrast Views span arcs; on unwind they draw a thin link between their scenes.
- **Scene level.** Each scene with a gated candidate shows it; size and colour recomputed among the Views at that level. Scenes with no candidate show the bare reel. A first-look View that spans scenes (a Turn) splits into its "before" and "after" scene Views.
- **Zoom (1 to 3 lines).** Line 1: what is on screen, from the Film Library, present tense. Line 2: what the body did, in words, durations allowed, no bpm, no scores. Line 3: the viewer's own words, verbatim, quoted only if `quote_span` exists. The Checker must trace each line to `scene_id`, `event_ids` and `quote_span`, or the line is dropped.

### 4.6 Writer contract

The Writer (strongest model) gets only gated candidates, the fields above, and a style card: 2 to 6 words, something the viewer could say about their own Watch, no labels of the person, no verdict on the film, no advice, no emotion word unless the viewer or rule A10 supplies it, none of the brief's banned words. The Checker (different model) rejects any phrase whose claim is not in `claim_dims` or whose emotion word fails A10.

## 5. Worked example: Rock On (Nov 25 2026, one viewer, film 46:13 to 1:39:48)

### 5.1 Inputs actually available

- Watch HR (643 samples in the film window). Running `hr_engine.py` with section 1 definitions: R = 62 bpm, sd = 2.4, rise threshold 8 bpm. Pulse rises at 0:59:25 (79), 1:08:28 (75), 1:10:30 (94), 1:12:45 (78), 1:20:19 (76), 1:22:53 (91), 1:27:49 (87), 1:33:59 (90), 1:34:39 (83), 1:35:01 (89), 1:36:50 (94). This reproduces the earlier field analysis within a few seconds. Settle events: none in any scene. Pulse around Aditya's entry (1:23:40 to 1:25:10): 73, 72, then 63 to 67 flat.
- Phone: per-scene moving share (scene table) and the event list from the field memo (tilt per burst). Raw phone files were not on the mount, so phone values are from the memo, not recomputed.
- Words (real, relayed by Santhosh, not verbatim): hardest-hitting = Aditya coming back to the rehearsal pad; laughed at KD's silly jokes; last stretch slow, sleepy, a lot could be cut; no interruptions.

Arcs (drawn by me for this example; in the product the Film Reader does this before any Watch): A Old wounds (scenes 1 to 5), B The party and the split (6 to 9), C How the band broke (10 to 12), D Back to the pad (13 to 16), E Coming home (17 to 19), F The contest (20 to 24). Risk: I drew these after seeing the data.

### 5.2 Introspect questions (max 5)

Planner rule: one open question first; then one question per strongest gated body cluster that the answers have not yet covered; questions ask about the experience, never about the body; never name what the body did.

| # | Question | Why asked | Answer |
|---|---|---|---|
| 1 | Which part of the film stays with you most? | open, gives the recognition anchor | REAL: Aditya coming back hit hardest |
| 2 | How did the last part feel to you, from the contest decision on? | largest body cluster (Restless + Lifted, scenes 21 to 24) | REAL: slow, sleepy, a lot could be cut |
| 3 | Did anything make you laugh? | several Clean reactions in comedy-tagged scenes; needed for A10 | REAL: KD's silly jokes |
| 4 | What was it like when Aditya leaves the message on Sakshi's machine? | cleanest film-locked reaction (1:27:33), not yet mentioned | HYPOTHETICAL: "That got me a bit, he finally says sorry." |
| 5 | Where were you during the fight over the photos? | longest Held stretch (scene 7, 6 min, zero movement), not mentioned | HYPOTHETICAL: "Really into it, I didn't expect the pregnancy." |

The real question wording in the field test is not on record; questions 1 to 3 are reconstructed to match the answers we have. Sections 5.3 and 5.4 use only the REAL answers unless marked.

### 5.3 Candidates and scores (from `score.py`, real answers only)

| Cand | Kind | Anchor | C | S | N | W | U | Result |
|---|---|---|---|---|---|---|---|---|
| c2 | Turn: held through the song, restless from the contest on | 21 to 24 | 0.59 | 1.00 | 0.67 | 1.00 | 0.53 | first look |
| c1 | Quiet hit: stirring stops, she stays still and level as Aditya walks in | 16 | 0.68 | 0.85 | 0.50 | 1.00 | 0.51 | first look |
| c3 | Unsaid: clean reaction (29x floor, tilt 0.5 deg) 1 s after the answering-machine plea ends; pulse 87 about 20 s later | 17 | 0.68 | 0.85 | 1.00 | 0 | 0.50 | first look |
| c4 | Unsaid: held 6 min, zero movement, through the fight and pregnancy reveal | 7 | 0.54 | 0.80 | 1.00 | 0 | 0.38 | arc B on unwind |
| c8 | Return: held in all three scenes where the band truly sings (5, 16, 19) | 5, 16, 19 | 0.56 | 0.60 | 1.00 | 0 | 0.35 | cross-arc link on unwind |
| c5 | Echo: laugh at the party teasing punchline (0:59:19) | 6 | 0.38 | 0.55 | 0.50 | 0.67 | gated | who says the line unknown, so "KD" cannot be claimed |
| c6 | "Heart got there first": pulse 91 before the entry | 14 | 0.16 | 0.95 | 1.00 | 1.00 | gated | Reposition (A3), 80 s early (A6), no cue (A7) |
| c7 | Biggest pulse (94) at the label deal | 10 | 0.16 | 1.00 | 1.00 | 0 | gated | Reposition, tilt 14.8 deg (A3) |
| c9 | Small rise at "life rarely gives a second chance" | 8 | 0.40 | 0.35 | 1.00 | 0 | gated | weak, near a scene join |

Sensitivity, reported honestly: in the first run I gave the Turn the anchor scenes 19 to 24 (including the song before it). Then c3 shared arc E with it, took the 0.5 arc penalty, and the held fight (c4) took the third slot. I then fixed the rule to "anchor = where the body event itself sits" (the restless onset is in scene 21), which gives c3. This rule was set after seeing one result, so it must be confirmed on new viewers. Both outputs are in the lab notebook.

S, c_event and c_attr inputs were set by hand from the memo values using section 1 and 2 rules; with raw phone data they would be computed.

### 5.4 First look (3 Views)

| View | Size | Colour | Spoken part | Unspoken part (the new dimension) |
|---|---|---|---|---|
| **Sleepy, but couldn't sit still** | largest | deep red | "sleepy", "slow" | sleepy usually means still; her body moved in more than half of every minute from the contest decision on, and only after the old song ended |
| **Hardest hit, went still** | medium | deep red | "hardest" | how it landed: the stirring of the off-key attempt stopped and her pulse stayed level as he walked in |
| **Moved by the voicemail** | medium | blush | none | a scene she never mentioned drew the one clean jolt of the film, a second after Aditya's plea ends. "Moved" is literal (the body moved); the phrase names no emotion (A10) |

Why not "Laughing with KD": the body event sits on a teasing punchline at the party but the film data does not say who delivers it, so the View could put words in her mouth. It returns if the Film Reader tags the speaker.

### 5.5 Unwind (selected)

Arc level:
- A Old wounds: "Still through Joe's song" (Held, scene 5, blush, small).
- B The party and the split: "Held through the fight" (c4, blush). With hypothetical answer 5 it would turn pink and become "Didn't see the baby coming, didn't move" (Quiet hit).
- C How the band broke: no View. Its biggest pulse (94) is a seat shift. The reel shows the arc bare.
- D Back to the pad: "Hardest hit, went still".
- E Coming home: "Moved by the voicemail".
- F The contest: "Sleepy, but couldn't sit still".
- Cross-arc link (Return, c8): "Still whenever they really sang", drawn across scenes 5, 16 and 19. Chance that three random scenes of this Watch are all Held is about 6% (10 of 24 scenes Held), which passes the 10% rule only because song scenes would be tagged by the Film Reader before the Watch. In this example I tagged them after, so treat it as a demonstration.

Scene level, splitting "Sleepy, but couldn't sit still" (a Turn):
- Scene 19, the four finish the old song: "Not a twitch for the old song" (Held, 4.5 min, 1% moving).
- Scenes 21 and 22, contest decision and the cruise job: "Shifting from the contest on" (Restless 54 to 63%, pulse lifted to 78 to 80 against a resting 62).

Scene level, splitting "Hardest hit, went still":
- Scene 15, the off-key attempt: "Stirring at the bad singing" (Restless 43%, blush; whether it was a laugh or a wince stays open).
- Scene 16: "Hardest hit, went still".

### 5.6 Zoom: "Hardest hit, went still"

> Aditya walks into the old rehearsal pad, fixes the pitch and sings.
> You had been stirring through the off-key attempt; as he walks in you go still, and your heart stays level for the whole reunion.
> You said Aditya coming back hit you hardest.

Line 3 is a paraphrase because only a relayed answer exists; in the product it must be her verbatim words or it is dropped.

## 6. Evaluation plan

Thresholds are fixed here, before any results, and logged in the lab notebook. Sample: at least 10 viewers, each with one full film (any film with a Film Library), watch preferred. Report every rate with a 95% Wilson interval.

| Test | Method | Pass | Fail |
|---|---|---|---|
| **Recognition** | For each of the viewer's 3 Views, show it beside a decoy View written by the same pipeline from another viewer's Watch of the same scene; "which is yours?" | at least 75% correct over at least 30 trials (23 of 30; chance 50%, binomial p about 0.003) | under 60% |
| **True for you** | Each View: true / partly / not true | at least 70% true or partly | under 50% |
| **Did you know this** | Each View: "did you already know this about your Watch?" | at least 60% of viewers mark at least one true View as new to them | under 30% |
| **Trace-ability** | Human audit plus Checker: every claim traced to event ids, scene id and quote span | 100% for quotes and numbers; at least 95% of all claims | any invented quote, or under 90% |
| **Voice** | "Sounds like something you'd say about your own Watch" (1 to 5); lint list for labels, verdicts, advice and the brief's banned words | median at least 4; zero lint hits | median under 3 or any label |
| **Attribution control** | Rerun the engine with the body record shifted by random offsets (60 to 600 s) | at least 80% of shifted candidates fail the confidence gate, vs real | under 60% |
| **Variety** | Two viewers, same film: share of identical View phrases | under 30% | over 50% |
| **Stability** | Same inputs twice | same top-3 anchors and kinds 100% (phrasing may change) | any change |

Decision rule: if Recognition and True for you pass, keep the formula; if Recognition passes but Did you know this fails, raise the novelty weight and the gate; if True for you fails, tighten confidence gates first, then revisit the Human Library.

## 7. Risks to validity

- Everything in section 5 comes from one viewer, one sitting, one film segment. Nothing here shows the formula generalises.
- Weights (0.45, 0.35, 0.20), the gates (0.5, 0.34) and the c_event values are design choices, not fitted.
- The anchor rule in 5.3 was set after seeing one output (disclosed).
- Arcs and song tags in the example were drawn after seeing the data.
- Phone values come from the field memo, not recomputed; raw phone files are on Santhosh's laptop.
- Held stretches cannot separate absorbed from dozing; late-night Watches raise the doze risk.
- Most Human Library sources are lab studies with pictures, reading, dance or short films, not full features watched at home.
