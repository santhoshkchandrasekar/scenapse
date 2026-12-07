# Creative Views: voice, families, Rock On rewrite, variety engine

Status: proposal for Santhosh. Written Dec 2 2026. Builds on sections 4, 7 and 8 of Scenapse-AI-Core-Design.md. No em dashes. Views are 2 to 7 words (section 8 says 2 to 6; this proposes 7).

Honesty rules that stay (every device and family below obeys them): every View traces to real evidence; never name an emotion the viewer did not name; never label, score or classify the person; no verdict, confrontation or advice; no anticipation claim on a first Watch without a cue in the film; the body data can say where, when, how long, how strongly, moved or still, pulse up or level, hand to face, and patterns, never what was felt.

Example Views outside Rock On are illustrative. Any quoted film line must come from the film's subtitle file, 4 words at most.

---

## 1. Diagnosis: why the three current Views fall flat

1. They are mood captions about the person ("Sleepy and shifting"), not a sentence about a Watch. Two adjectives joined by "and" read like a status line, and "Hardest hit" reads like a verdict.
2. The film is absent. No line, no character, no image. They could be pinned to any film, so nothing feels found.
3. The surprise is hidden. The new dimension (a one second lag, six minutes, "the only clean jolt") lives in the zoom, while the phrase repeats what she already said (sleepy, hardest).
4. All three share one grammar: [word], [verb]. By the third View it feels like a template, not like someone noticed.
5. The body words are vague ("stirred", "hit", "went still"). "Stirred" sounds like an emotion claim and also means "moved"; a reader cannot tell which. A number, a duration or a line would be more exact and more magical.

The fix in one sentence: put the film's own anchor in the phrase and let a small, exact fact (a second, a count, a length, a "you never mentioned it") be the surprise.

---

## 2. Eight voice devices

Each device is a way to say a true fact so it feels like a discovery. A View uses one device, never two.

### D1. The film's own line as the anchor
How: quote a few words the character says at the scene, then attach a plain body fact. Gives the Spoken side even when the viewer said nothing (the "blush" fix in section 7.5).
Allowed when: the line is in the subtitle file, the event falls within the line's scene, quote is 4 words or fewer.
1. "Still through 'play it again'"
2. "You stopped moving on 'I'm sorry'"
3. "Laughing at 'that was me'" (only when she named the laugh)
4. "'Not tonight', and your hands rose" (hand to face, validated only)

### D2. Time as the surprise
How: the offset or delay itself is the headline. Viewers cannot see their own timing while watching.
Allowed when: a clean reaction with exact offset from a film event (2 s window rule), or a measured duration. Never for anticipation on a first Watch.
1. "One second after 'come home'"
2. "Three seconds after the punchline"
3. "Eleven seconds before you moved again"
4. "Moving again once the music stopped"

### D3. The tease of the unsaid
How: say that something happened where the viewer said nothing, without saying what it meant. It invites a look, and it is the "dimension they cannot think of".
Allowed when: strong clean body event at a scene with W = 0 (never mentioned). Tone is a find, never a catch ("you left out" is too accusing; prefer "no word from you").
1. "No word from you, one jolt"
2. "The hallway scene, never mentioned"
3. "Quiet in words, busy in your seat"
4. "Something happened here. You said nothing."

### D4. The film's own imagery as the verb
How: the verb comes from a thing literally on screen at that time, and describes where the body was, not how it felt.
Allowed when: the image is in the Film Library scene description at that time, and the verb is about movement or time. Never a metaphor for a feeling.
1. "Sat through the whole song"
2. "Held still while the phone rang"
3. "Shifted as the lights came up"
4. "Stayed put at the empty chair"

### D5. Counting
How: a count of events under a rule fixed before looking. Counts feel like proof and are the easiest to keep true.
Allowed when: the rule matches the same kind of event or scene each time, and the count is at least 2. Cross-Watch counts are facts about Watches, never traits.
1. "Still at all three songs"
2. "Two jolts, both at doors"
3. "Five scenes without a twitch"
4. "Your longest quiet: six minutes"

### D6. Contrast inside the Watch
How: two scenes side by side with opposite body shapes, joined by a comma or a colon. No "but" (section 8 forbids it).
Allowed when: both scenes have clean evidence and the contrast is larger than the Watch's own noise.
1. "Big reveal, nothing moved"
2. "Quiet scene, biggest movement"
3. "Still in the fight, jolting at jokes"
4. "Soft scene, sharp jolt"

### D7. The viewer's own word, placed
How: borrow her word in quotes and attach where or when the body was doing something. Reads like a friend repeating what you said, then adding a detail.
Allowed when: she said the word unprompted (W 0.67 or more) and her word concerns this scene. Do not set the word against the body; place them side by side.
1. "'Sleepy' starts at the contest"
2. "'Hardest' came after a long hush"
3. "Your 'slow' stretch: always moving"
4. "'Funny' was also a jolt"

### D8. The Watch remembers
How: compare with this viewer's earlier Watch of the same film, or an earlier Watch with the same kind of scene. Only the system can say it, so it is the least guessable device.
Allowed when: rewatch data exists. Same film for same-place claims; facts about Watches, never traits.
1. "Same second as last time"
2. "This time the jolt came later"
3. "First Watch you stayed through the credits"
4. "Still here again, one Watch later"

---

## 3. An open family system (31 families)

A family is a rule (evidence plus a sentence shape). The system holds many, and each Watch only uses those with evidence. Risk notes: LABEL (could read as a trait), PRIVACY, FALSE (could claim too much).

### Scope A: this scene

| # | Family | Evidence needed | Example View | Risk |
|---|---|---|---|---|
| 1 | Jolt | Clean reaction (burst, under 2 degrees tilt) in a scene | "One second after 'come home'" | FALSE: laugh, wince or start unknown; do not name which. Reposition must be excluded |
| 2 | Hush | Moving in 25% of the minute before, 5% or less after, within 10 s | "You stopped moving when he walked in" | FALSE: stillness can be absorption or doze; claim only the change |
| 3 | Held stretch | 90 s or more with almost no movement | "Six minutes, nothing moved" | FALSE: cannot say "extra still" or "gripped" |
| 4 | Lag | Clean reaction with exact offset after a film event | "Three seconds after the punchline" | FALSE: offset over 2 s weakens cause; must pass the Attributor |
| 5 | Hand to face | Wrist rises, turns, holds near face 2 s or more (still to validate) | "Hand to face at the goodbye" | FALSE: could be an itch; never imply tears or fear |
| 6 | Pulse up, body still | Pulse rise with no movement 30 s before (rare) | "Pulse up, you stayed put" | PRIVACY: health data; FALSE: pulse is not feeling; hide if a seat shift came first |
| 7 | Unsaid scene | Strong clean event, W = 0 | "No word from you, one jolt" | LABEL: do not sound like catching her out; offer, no judgment |

### Scope B: this Watch

| # | Family | Evidence needed | Example View | Risk |
|---|---|---|---|---|
| 8 | Turn | State change across a scene join (moved to still or reverse) | "Restless, then Aditya, then still" | FALSE: a cause is implied by "then"; only if timing is exact |
| 9 | Contrast | Opposite body shapes in two scenes | "Big reveal, nothing moved" | LABEL: do not say what she "cares about" |
| 10 | Your word, placed | Unprompted viewer word plus body event at that scene or stretch | "'Sleepy' starts at the contest" | FALSE: she said sleepy about a stretch; check the stretch matches |
| 11 | Recurrence | Same body shape across scenes the Film Library tags alike | "Still at all three songs" | FALSE: must be real song scenes, not a score cue |
| 12 | Extremes | Longest, strongest, first or last event in this Watch | "Your longest quiet: six minutes" | FALSE: relative to this Watch only |
| 13 | Rewind | Film-clock seeks back to a scene | "You went back to 'come home' twice" | PRIVACY: low; FALSE: could be a chat interruption, so only exact counts |

### Scope C: this film across rewatches

| # | Family | Evidence needed | Example View | Risk |
|---|---|---|---|---|
| 14 | Same place | Same scene shows the same event on Watch 2 | "Same second as last time" | FALSE: a seat habit; keep to clean reactions |
| 15 | Moved place | The event shifts earlier, later, or disappears | "This time the jolt came later" | FALSE: first Watch cues may explain it; an anticipation claim now needs the first Watch as the cue, which is allowed |
| 16 | New here | A reaction that was absent before | "First time you laughed at the cafe" | FALSE: needs a words match, not body alone |

### Scope D: you across Watches (facts about Watches, never traits)

| # | Family | Evidence needed | Example View | Risk |
|---|---|---|---|---|
| 17 | Kind tally | Count of Watches this month where a scene tagged alike stopped movement | "Third goodbye this month that stopped you" | LABEL: avoid "you always"; give a date window, never "type of person" |
| 18 | Watch milestone | Count or gap: 10th Watch, first after a month | "Your tenth Watch: first with no pause" | LABEL low; FALSE: needs a real count |
| 19 | Time and place | Time of day, alone vs with others (when collected) | "Late Watches, jolts come later" | LABEL: high; keep to a count over a window, never "night person" |
| 20 | Carried across | A body shape that repeats at the same kind of scene across films | "Doors again: a jolt at the third" | LABEL: could become a trait; two facts at most, with dates |

### Scope E: you beside the crowd (needs many viewers of the same film)

| # | Family | Evidence needed | Example View | Risk |
|---|---|---|---|---|
| 21 | With the crowd | Your event matches the film's most common one, in the same cut and with a minimum cohort | "Like most, you jolted at the door" | PRIVACY: aggregate only; no cohort under a floor (say 200) |
| 22 | Apart | Cohort majority shows one body shape, you show the other | "Most jolt at the door. You were already still." | LABEL: never imply better or worse; show only when the claim is a count |
| 23 | Rarely | Your event is in the bottom few percent for the scene | "Few people stopped moving here" | FALSE: "few" must be a stated threshold, not a guess; PRIVACY: aggregate |

### Scope F: a shared Watch (friends, with consent)

| # | Family | Evidence needed | Example View | Risk |
|---|---|---|---|---|
| 23b | Same second | Clean reactions of two people within 1 s | "You and Meera jolted together" | PRIVACY: both must opt in per Watch, can hide this View |
| 24 | Opposite | Same scene, one still and one moving | "You laughed, Karan stayed still" | PRIVACY and LABEL: could imply a judgment of Karan; show only to both, soften with "at the same scene" |
| 25 | One room | Whole group stops moving or moves in the same minute | "Four of you, one long quiet" | PRIVACY: group only; FALSE: not agreement, only timing |

### Scope G: the film's craft

| # | Family | Evidence needed | Example View | Risk |
|---|---|---|---|---|
| 26 | Music | Event during a scene the subtitles mark with a music note; tapping along from the wrist | "Tapping along to the second song" | FALSE: tapping could be unrelated; wrist only |
| 27 | Cut and silence | Event within 2 s of a hard cut or silent gap known in the Film Library | "You stopped moving at the silence" | FALSE: needs the Film Library tag, not audio capture |
| 28 | Actor | Same cast member's scenes across films, count of events | "Third film with her where you jolted" | LABEL: could become "likes this actor"; stay with the count |
| 29 | Director | Same director's films, event at endings or openings | "Second film ending with you still" | LABEL, FALSE: two films is thin; require 3 |
| 30 | Setup and payoff | Event at a payoff of a setup the viewer saw earlier | "The payoff came, you jolted" | FALSE: not anticipation; on a rewatch it can be named with the first Watch as the cue |

(Row "23b" was added late, so the table holds 31 families; drop the weakest, probably 29 or 13, to land on 30.)

Rules for any family: has an evidence rule, an allowed-device list, a risk note, and a switch the viewer can turn off (families 17 to 25 start off until the viewer opts in).

---

## 4. Rock On Reelview, rewritten

Known facts only. Films 46:13 to 1:39:48. Her words appear as quotes in the product only if the transcript has them verbatim; the zoom lines marked [verbatim] must be pasted from the real interview.

### 4.1 First look (3 Views, 3 alternates each)

| Slot | Primary | Alt 1 | Alt 2 | Alt 3 | What it holds |
|---|---|---|---|---|---|
| A: her hardest scene (red) | Aditya walks in, you stop moving | Your hardest scene began still | Restless, then Aditya, then still | Everything slowed when Aditya arrived | Spoken: she named it hardest. Unspoken: restless through the off-key attempt, then near-still for about two and a half minutes after he walked in (3% moving) |
| B: the last stretch (red) | 'Sleepy' starts at the contest | Slow on screen, busy in your seat | From the contest on, you kept shifting | Almost six minutes on the move | Spoken: sleepy and slow. Unspoken: moving more than half the time from the contest decision to the end |
| C: the voicemail (blush) | One second after 'come home' | The message ended, then you jolted | No word from you, one jolt | Jolted as the message ended | Spoken: the film's own line (blush). Unspoken: the one clean jolt, a second after Aditya's plea to Sakshi ended |

Notes: in A, "stop moving" is a measured change (hush), not "gripped". In B, "sleepy" is hers and "busy" is plain movement; no "but". In C the line "come home" must be checked against the subtitle file; if the exact words differ, use the closest 2 to 4 words the file has. Alt 3 of A ("Everything slowed") is the riskiest: "everything" overclaims, keep only if the Checker accepts it.

### 4.2 Unwind (6 Views, mapped onto the Reel)

| # | Where | View | Evidence |
|---|---|---|---|
| 1 | Scene 7, photo fight and pregnancy reveal | Six minutes, nothing moved | 1:01:00 to 1:07:10, 0% moving. Never mentioned |
| 2 | Scene 5, Joe's love song | Still through Joe's love song | 0% moving, 3:20 |
| 3 | Scene 14, the silent walk to the pad | Restless on the silent way there | 51% moving, no dialogue; no anticipation claim, only the movement |
| 4 | Scenes 5, 16, 19 (Return line) | Still at all three songs | 0%, 3%, 1% moving; the three real song scenes |
| 5 | Scene 11, Joe's song dropped | Still while Joe's song is cut | 1% moving |
| 6 | Scene 22, the cruise offer | Restless at the cruise job | 63% moving, among the highest of the Watch |

KD: she said she laughed at KD's jokes. The scene map does not place the laughs, so there is no body claim to attach. Do not make a View of it until the laugh is placed (a question in the Introspect: "Which scene was KD funniest?").

### 4.3 Zooms (3 lines each)

Zoom on "Aditya walks in, you stop moving":
> On screen: Aditya walks into the old rehearsal pad, fixes the pitch and sings. The four reunite.
> Body: You had been moving through the off-key try. As he walks in you stop, and barely move for two and a half minutes.
> Her words: "[verbatim] Aditya walking in was the hardest."

Zoom on "'Sleepy' starts at the contest":
> On screen: They decide to enter the contest, Debbie brings Joe a cruise job on the same date, then rehearsal banter and the rival band.
> Body: From the decision on you move more than half the time, nearly six minutes to the end. The old song had finished just before.
> Her words: "[verbatim] The last stretch felt sleepy and slow."

---

## 5. Variety engine

Goal: the 50th Watch of one viewer still surprises, and 100,000 viewers of Rock On do not get the same three lines. Variety comes from evidence first, wording second, and never from inventing anything.

1. **Distinct by evidence.** Each viewer's anchors are their own seconds, counts, lengths and words. Two viewers sharing a scene still differ in the offset, the duration and what they said. The Writer must use at least one of these exact facts in the phrase.
2. **Recent-use ledger per viewer.** Store the last 100 Views' family, device and phrase skeleton. Cooldown: no device twice in one first look, none in the last two Watches unless it is the only one with evidence. Skeletons (about 10 per device) rotate; the Writer may write freely inside a skeleton, then the Checker validates.
3. **Crowd-share penalty.** For one film, track what share of viewers got each exact phrase. Above a cap (say 5%), the same-evidence alternatives win the tie. This only chooses between equally true Views; it never lowers the gates.
4. **Seeded tie-break.** Ties go by a hash of viewer, film and Watch number, so choices are stable (a refresh does not reshuffle) yet spread across the crowd.
5. **Unlock by history.** Device D8 and families 14 to 20 only appear once the history exists. By Watch 50, first looks mix cross-Watch facts (counts, gaps) with scene Views, so the app talks about the viewer's Watches, not only this one.
6. **Retire and renew.** A "first" or a milestone is used once. A recurring tally refreshes only when its count changes.
7. **Precompute for cost.** Per film, the Film Reader stores quotable lines, on-screen imagery, hard cuts and silent gaps per scene. Crowd tables are rebuilt nightly with a minimum cohort size. The Writer only picks from precomputed options, so wording variety costs no extra calls.
8. **Thin evidence means fewer Views**, never filler. Variety is dropped before honesty.

Test this week: write 20 of the Rock On Views above into a one page mock Reelview and ask 5 viewers of other films to rank them against the current three. Keep a device only if most can say which bit was new to them.

Open questions for Santhosh: allow 7 word Views (section 8 says 6)? Start the crowd family with a cohort floor of 200? Make cross-Watch families opt-in?
