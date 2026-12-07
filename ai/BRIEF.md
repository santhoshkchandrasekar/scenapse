# Scenapse AI core: design brief (Dec 2 2026)

Scenapse (formerly Enthra) records a film viewer's body during a Watch (phone in pocket/lap: accelerometer/gyro; optional Apple Watch HR), then runs an after-film interview (the Introspect, MAX 5 questions), and shows a REELVIEW in the Retrospect.
Loop: WIRE = Watch (HOW you reacted, the Unspoken), Introspect (WHY in your own words, the Spoken), Retrospect (the Reelview), Engage.
Film hierarchy: Film > Arcs > Scenes > Beats. Never use the word "moments".

## Decided by Santhosh (founder)
- Reelview = the REEL (tape picture) + the VIEWS (short phrases).
- 3 Views at first look. On unwind, Views split/expand and map onto Arcs/Scenes of the Reel. Zoom into one = 1 to 3 line summary.
- Each View holds BOTH Spoken and Unspoken. Sounds like something a person would say about their own Watch (he rejected "Aditya, early" as a data tag). Gives a dimension the viewer has NOT said. Grounded yet magical, never a verdict or confrontation, never a "prescription" in tone. Varied across viewers/films but not random ("different but not so unique").
- Size = body strength (relative within this Watch only, no numbers). Colour = how much was said (blush = body only, deep red = talked about a lot).
- No labels, scores, viewer types, or classification of the person, ever.
- Pre-calculate as much as possible (film knowledge, human reaction knowledge, viewer history) so WIRE agents look it up.
- Number of agents: decided on merit, not too many, not too few. The View writer must be an articulate expert (strongest model).
- Viewer history to collect over time (later): genres, time of watch, rewatches, movie nights, alone vs with others.
- He framed the agents as "film doctor + therapist in disguise" giving "magical prescriptions"; earlier Claude pushed back: read YOU-AND-THIS-FILM, never the person; keep the doctor backstage.

## Proposals from earlier Claude (NOT confirmed; challenge them)
- View = Scene x Body x Words -> Relation -> Phrase. Relation kinds: Timing (before/at/after scene), Carry (body held on after), Layers (said+felt / felt only / said only), Recurrence (same thing each time), Against the script (big scene left you level, small one didn't).
- Three libraries: Film (per film, precomputed: scenes, kinds, setups/payoffs, SDH subtitle sound cues like [tense music]), Human (reaction research rules: jolt within 2 s, anticipation needs a cue, etc.), Viewer (history).
- Body engine = plain signal code, no LLM.
- Five agents: Film Reader (precompute), Detective (link body events to scenes, rule out false causes, pick what to ask), Interviewer, Writer (strongest model), Checker (different model).
- Example Views from the Rock On test: "Felt it coming" / "Heart got there first" (pulse 91 eighty seconds before Aditya walked in; she named that scene hardest), "Sleepy, but stirring" (her word "sleepy" for last stretch where body moved most), "Laughing with KD".

## Evidence (field tests, be honest)
- Phone reliably catches MOVEMENT bursts. Stillness is just absence of movement; cannot claim "extra still". Rock On: phone movement caught 7 of 10 pulse bursts, all 5 big ones, leading pulse by 10-18 s.
- Phone pulse (BioPhone, accelerometer 7-13 Hz ballistocardiogram) works only at rest, snug against body (~2 bpm error seated). Racing pulse from phone unproven. Watch HR is good.
- In 4 of 5 biggest HR bursts the viewer changed position (posture itself raises HR). Confound.
- Rock On scene table: /mnt/project-files/enthra/field-test/rock-on/rock-on-scene-map.md
- Viewer's named hardest scene was a quiet stretch; the body burst came ~80 s before it (what was on screen then = rehearsal-pad montage, no dialogue).
- First Watch: anticipation claims need a cue planted in the film (music, setup line).
- Audio of the film: blocked for now (streaming locks it; no room audio recording for privacy). SDH subtitles with sound cues are usable.

## Existing backend (built)
/mnt/project-files/scenapse/backend/ : FastAPI + SQLite, film clock event stream (play/pause/seek/sync, media_at maps wall-clock to film second), phone recorder uploads CSV chunks, reactions endpoint, Review Cassette JSON scenapse.cassette/0.2 (watch, record{film_clock, played, unspoken, spoken}, playback). Agents planned in LangGraph. Course proposal named Gemini Flash, Claude, GPT routing, NumPy/SciPy, FastAPI, SQLite, React.

## Constraints
- University course project (applied GenAI, presented at Google; graders reward complete execution); also startup ambition. ~3 people. Build window: weeks, not months.
- Writing rule for everything: no em dashes.
