# AI · The AI core and its agents

How a Watch becomes a REelVIEW, and the rules every generated line obeys. Code: `ai/agents/` (graphs) and `backend/ai_*.py` (routes, jobs, worker). Contract: `backend/AI.md`. Design history: `ai/Scenapse-AI-Core-Design.md`, `ai/Scenapse-Agent-Architecture.md`, `ai/architecture.md`, audit `ai/AUDIT-2026-12-10.md`.

Status words: `TAKEN` decided and in force · `RULE` standing constraint · `REJECTED` deliberately not done · `SUPERSEDED` replaced (see link) · `PARKED` maybe later · `OPEN` waiting on a decision · `LESSON` learned the hard way.

## What the AI makes

### AI-01 · REelVIEW = the Reel + the Views `TAKEN` · 2026-12-02 · Santhosh
The Reel is the tape (the body over the film). Views are short lines that each carry both layers. Strength shown by size and colour; three Views at first look.
- Rejected: a small fixed vocabulary of Views; screenplay or tracklist voice; a "scene · body-word" format.

### AI-02 · How, what, why `TAKEN` · 2026-12-02 · Santhosh
How you reacted (body) and how you reviewed and why (your words), set against what was shown (the film). The "why" comes only from the viewer's own words; an invented why feels cooked.

### AI-03 · A View sounds like a person talking about their own Watch `RULE` · 2026-12-02 · Santhosh
No footnote needed to understand it ("Aditya, early" was rejected). Never phrase an artifact as a feeling: "Heart got there first" was dropped because that pulse burst was a seat shift.

### AI-04 · Answerable Views and a week-later View `TAKEN` · 2026-12-02 17:22 · Santhosh
Tap a body-only View, say why, and it deepens. One pull-only question a week later.
- Rejected: a "sealed guess" View.

### AI-05 · Overdub is how a viewer corrects a line `RULE` · 2026-12-02, reaffirmed 2026-12-07 · Santhosh
A zoomed scene never shows raw readings first ("You move 19%... pulse 67-94"). It shows the reading as a View plus one action to correct or add: Overdub. The raw numbers sit behind it as the Record. Do not invent a new tap-to-answer feature for guessed lines; Overdub is the answer path.

## The voice of every line

### AI-06 · Reviewer, not translator `RULE` · 2026-12-07 13:03 · Santhosh
"You moved, you jolted" is "just translating". The film is the subject and acts on the viewer (held, kept, caught, reached, lost, let go). Measurements live only in the small tag (a duration, a count or a film-clock time). Sensor words and digits are banned from the line. Named emotions appear only inside the viewer's own quoted words.

### AI-07 · Certainty matches evidence `RULE` · 2026-12-07 13:36 · Santhosh
Lines were "so sure": a verdict only when the information supports it, otherwise reasoning ("maybe this could have..."). Built as footing tiers: known, seen, said, mixed, unclear (a seat shift reads "can't tell").

### AI-08 · No first person, no stamped hedges `RULE` · 2026-12-07 14:44 and 15:04 · Santhosh
No I, we, my, me ("the 'I' makes it seem like someone is judging"). Doubt is carried by sentence shape; each hedge word appears in at most one line per cassette.

### AI-09 · Where the viewer named a place, their words stand `RULE` · 2026-12-07
Their exact quoted words are kept; nothing tops them. Beat Views are statements, not questions.

### AI-10 · One gate module `RULE` · 2026-12-07
`voice_gate.py` is the only home of the banned word lists and line checks (moment, reaction, quiet, movement, flinch, restless and similar; no percentages or pulse rates; tags at most 4 words; questions at most 20 words). Change rules there, nowhere else.

## The agents

### AI-11 · Models: Gemini and GPT only `TAKEN` · 2026-12-07 12:50 · Santhosh
"Gemini and OpenAI are cheaper." Defaults: analyst gpt-6.2-sol, writer gpt-6.2-astra, checker gemini-3.8-flash, classifier and Introspect reader gemini-3.5-flash-lite. Each role is swappable by environment variable. The course's multi-LLM requirement is met by four models across two families (accepted by Santhosh).
- Rejected: Claude models in the product (cost). Superseded: "Google reads, Anthropic talks and writes, OpenAI checks" (Dec 5).

### AI-12 · Each action runs one short LangGraph graph `TAKEN` · 2026-12-05, built 2026-12-07
Graphs: REelVIEW (analyst with read-only tools, writer, review, up to 2 revisions), Introspect, CritAIque (classify, route, Booth agent with read-only tools, gate, one revision), Rack, plus Film Reader and Booth extras. State lives in the cassette. At most one generated line per view.

### AI-13 · No model runs during the film `RULE` · 2026-12-05
Everything live is code: the body engine every 10 s, the reel on the film clock. The live line is pencil; it is re-read in ink at the close.

### AI-14 · Fail closed `RULE` · 2026-12-07, fixed everywhere 2026-12-10
A failed or unread second-reader call withholds the line. Withheld lines are never sent; the page gets a count. Never fall back to sample text in live mode.
- Lesson: on Dec 10 every second-reader site was found failing open; now one shared verdict.

### AI-15 · The checker is never the author's family `RULE` · 2026-12-05
The second reader is a different model family from the writer.
- Lesson (2026-12-07): GPT as reader dragged lines back to translator language, so the reader is Gemini.

### AI-16 · The Introspect `TAKEN` · 2026-12-03 to 12-07 · Santhosh
- Opens with one fixed question, "What stayed with you?". At most 5 questions; two blank answers end it.
- Code picks the next place (a long hold nobody mentioned, a clean reaction nobody mentioned, the drift; never a seat-shift peak). One decoy question on a scene where the body did nothing, so questions don't leak.
- The interviewer model is never given body data, only the place on screen and what was said. Questions never cite the body.
- It must be a smart analyser that reads everything, not a question dispenser (Santhosh).
- Answers are not pinned to scenes during the Introspect (2026-12-12; the page shows waves by answer length instead).

### AI-17 · Booth rules `RULE` · 2026-12-05
No claim without an evidence card; counts and places, never labels; "why" only from the viewer's own words; others' words only from a shared Splice; never advice. A saved answer keeps its evidence and is marked "written before the change" if a cited cassette is later overdubbed. Decline "my longest" when only part of the film was recorded. Never invent a film detail that is not in the scene description.

### AI-18 · Viewer ledger holds counts and places only `RULE` · 2026-12-05
No trait, type or score field anywhere in memory.

### AI-19 · Film Reader `TAKEN` · 2026-12-07
Agents fetch subtitles themselves (OpenSubtitles API). Code cuts scenes at dialogue pauses; a model names scenes from dialogue only; a checker clears each; 2 to 5 arcs. Hand-checked library maps win over reader maps. Arcs: never assume three, never renumber.

### AI-20 · Mixtapes and the pencil call `TAKEN` · 2026-12-07
Code cuts the tapes; the model writes only the title. The pencil call marks a kind only if it held the viewer in 2 or more films. Made when a cassette becomes whole, not nightly.

## Safety, cost, operations

### AI-21 · No raw heart rate to models `RULE` · 2026-12-02
Models get event kinds, scenes and relative strengths. The server keeps no pulse rate at all, only beats above the viewer's resting level.

### AI-22 · Prompt-injection fences `TAKEN` · 2026-12-07
Viewer text and subtitles are wrapped in labelled fences; a guard is appended to every system prompt; gates refuse URLs, emails and prompt talk. Paid red team: nothing got through.

### AI-23 · Agents run in their own worker `TAKEN` · 2026-12-07
Started on demand, exits after 10 idle minutes, so the server stays at 256 MB. Events reach pages by polling `/v1/events`, no server-sent events (a bearer header cannot ride EventSource).

### AI-24 · Cost rules `RULE` · 2026-12-07
Log tokens per call; reuse readings; rerun only what changed; an unchanged cassette is never rewritten (input hash). Never estimate spend without the log. A cassette costs cents; some calls went uncounted, so never quote a precise figure ([CRS-14](CRS.md)). Paid runs need Santhosh's approval; paid scripts stay out of CI.

### AI-25 · Quote only stored results `RULE` · 2026-12-10
Only cite drills and results that have a stored result file. Never claim a Writer model "won": three blind rounds had three different leaders at n=10. Agent vs single call 7 of 10 is not significant.

### AI-26 · Right-sized MLOps `TAKEN` · 2026-12-13
Live 2026-12-19 (PR 36): a provenance stamp on every stored AI output (prompts, model per role, graph, AI release, input hash, deployed commit), a trace per model call kept 180 days, an AI section on /ops, a weekly capped regression in GitHub Actions, and a blind human-agreement sheet for the second reader. The paid runs need the AI keys in the repository's secrets ([OPS-08](OPS.md)). What was rejected and why: [OPS-15](OPS.md).

### AI-27 · Waiting `RULE` · 2026-12-07 21:37 · Santhosh
Live steps never wait (the next Introspect question within 12 s, a late one dropped after 15 s for an open follow-up). Built things cook in the background and alert once. A correction may pause ("Laying over"). Splices release to everyone 30 min after the film or when the host taps Release now; members without an Introspect show Unspoken only until their words arrive.

### AI-28 · Suggest my next `TAKEN` · 2026-12-20 · Santhosh
His ask (Dec 20 2026): a "Suggest my next" powered by CritAIque on the I want to watch ticket; with fewer than 3 films' REelVIEWs, say so and suggest the top 3 currently watched films. CritAIque's own prompts still decline recommendations; this is a separate, narrow path (`booth_extras.suggest_next`, `backend/suggest_api.py`, `GET /api/suggest-next`). Same bar as the pencil call (AI-20): a kind of scene (talk, song, loud) counts only where it held the viewer in 2 or more films, from films with a REelVIEW. Candidates are TMDB recommendations of those films, never anything watched or booked. The model only says which kinds a candidate's own TMDB description names, quoting the words; code refuses a quote that is not in the description, drops a description that reads like instructions, ranks, and writes every reason from counts ("Music scenes held you in 3 films", 40 characters at most). Fewer than 3 REelVIEWs, no repeating kind, AI off or a failed try: TMDB trending this week (Scenapse's own most Watched in 30 days when TMDB is out). Never padded with weaker picks. Unproven on live models until the first paid run.

### AI-29 · Any film: the match is checked, and each cut has its own map `TAKEN` · 2026-12-22 · Santhosh
His ask (Dec 22 2026, after the loose ends audit): a film outside the three hand-checked ones must work start to finish. Running outside films through the server showed three ways it laid the wrong film over a Watch; all three are closed in `film_finder.py` and `ai_adapter.film_for`, tested in `backend/tests_ai/test_any_film.py`.
- The catalogue's first search result is no longer trusted. A result counts when its name is the page's name and its running time can be this film's (within 25 minutes or a fifth), or when one name holds the other and the times agree within 5 minutes or 6%. Among those, the nearest running time to the length on screen wins: a remake is told apart by its length when the page shows no year. A long video that is no film stays under its page title.
- The same name at another length gets its own film entry (`the-crossing`, `the-crossing-118m`), so its own subtitle file and its own scene map. A map is looked up by film entry first; by name only when the running times can be one film.
- A subtitle file is fitted to the length on screen, not the catalogue's running time. Lines that are no part of the film (the subtitle site's advert, the uploader's credit) are dropped before any model reads the file.
- Rejected: keying maps by name and year alone (the page often shows no year); trusting the catalogue's order.

### AI-30 · A film with no subtitle file is not left behind `TAKEN` · 2026-12-22 · Santhosh
Same ask. Before, a film whose subtitles could not be fetched stayed without a map for 30 days while the viewer read "Your REelVIEW is being built". Now, for 48 hours after a Watch, the minute scan does two free things (`ai_api._scan_unsubtitled`):
- If the viewer watched with subtitles on, the lines their player showed (the extension already sends them with their film time) become the film's subtitle file, timed to the very stream that was watched. Only the film's words; at least 60 lines reaching across 60% of the film and starting in its first quarter, so ten minutes of lines never map a film for everyone. Rolling lines that grow word by word are one line.
- Otherwise the subtitle service is asked again: an hour after a failed or over-limit try, a day after "none in English". Only the subtitle step runs, never the paid scout.
- The subtitle service's daily limit is respected: with the API key alone the whole server gets 5 downloads a day (measured against their published limits on 2026-12-22, not 20 as [LCH-06](LCH.md) said). With `OPENSUBTITLES_USER` and `OPENSUBTITLES_PASS` set the server signs in and gets that account's allowance. When the day's count is used up no more calls are made until it starts over.
- A film that has its subtitle file is never fetched twice.
- `OPEN` Series episodes: no catalogue or subtitle search exists for them, so an episode gets a map only through the player's subtitles. `OPEN` A film with no subtitles at all (none online, subtitles off) still ends as "No scene map for this film yet": a map cut by time alone, with the body and the viewer's words and no film side, is proposed and waits for Santhosh. `OPEN` Whether each streaming site's subtitle lines are read correctly is unchecked on real sites ([EXT](EXT.md)).

## Open
- `OPEN` More real Watches: the evaluation rests on one real Watch plus a made-up sample Rack, which is why the audit called it strong but not research grade.
- `OPEN` Film Reader on real subtitles for films outside the hand-checked library: the path around it is tested with stand-ins ([AI-29](#ai-29--any-film-the-match-is-checked-and-each-cut-has-its-own-map-taken--2026-12-22--santhosh), AI-30); the writing itself needs one paid run on a real film.
- `OPEN` Footing should be computed in code, not chosen by the writer.
