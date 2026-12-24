# Scenapse AI: what the backend calls

`agents/api.py` is the whole surface. Plain functions, JSON in and JSON out. No HTTP, auth, database or tokens in here: the backend owns those, plus jobs, retries and storage. Nothing is read from disk at call time; the Watch or Rack you pass is bound to that call only, so concurrent calls for different viewers never share data (tested in `test_api.py`).

## Environment

| Variable | Meaning |
|---|---|
| `OPENAI_API_KEY`, `GEMINI_API_KEY` | Provider keys. Never passed as arguments. |
| `SCENAPSE_MODEL_<GRAPH>_<ROLE>` | `provider:model`, overrides one role. Graphs: REELVIEW, CRITAIQUE, RACK, INTROSPECT. `api.models()` lists every role and its current model. |
| `SCENAPSE_AI_TIMEOUT_S` | Per model call, default 120. Each call retries twice inside the provider client. |
| `SCENAPSE_AI_FAKE=1` | Every model becomes a local stand-in that returns valid JSON. No keys, no network. For the backend's tests. |

Install: `langgraph langchain-openai langchain-google-genai`. Import with `agents/` on the path. Prompts are read once at import.

## The rule every caller must keep

Every result separates `shown` from `withheld`. `shown` cleared the code gate and a second reader from the other model family. `withheld` did not, or the reader could not be reached. Never draw a withheld line; the page keeps its empty state for that slot. Do not cache a result that has anything withheld as final: run it again later.

Every result also carries `usage`: `{calls, by_model:{model:{calls, input_tokens, output_tokens, usd}}, usd_known, unpriced_models}`. `usd` is filled only for models whose price is listed in `usage.py`. Set `SCENAPSE_AI_USAGE_LOG=<file>` to append one JSON line per model call. Store `usage` with the result so cost per Watch is visible.

Errors: `ValueError` or `KeyError` for bad input. `api.AIError` with `.code` for provider trouble: `no_credit` (stop until topped up), `rate_limited`, `timeout` (retry later), `provider`.

## Functions

### `run_reelview(watch, targets, readings=None) -> dict`   (about 90 to 130 s: run as a job)
The lines of one cassette.
- `watch`: the Watch shape below.
- `targets`: `[{id, slot, max_chars, max_words, scenes:[scene, ...]}]`. Slots in use: `beat_view_quoted`, `beat_view_unsaid`, `scene_reading`, `watch_headline`, `rack_one_liner`. Example set: `evals/tasks/writer.json`.
- Returns `{shown:[{id, slot, line, stat, unit, footing, proof:[scene ids], overdub}], withheld:[{id, slot, why:[...]}], rewrites, readings, ms, version}`.
- `footing` is `known | seen | said | mixed | unclear`. `overdub: true` marks a line that rests on the record alone or is a question: show the Overdub affordance on it so the viewer can answer or correct it.
- `stat` and `unit` are the tag (a duration, a count or a film-clock time). Either may be null.
- `readings` is the Analyst's working per target. Store it; do not show it. Pass it back as `readings=` on a retry and the Analyst is skipped (the costly part).

### `booth_ask(question, scope, watch=None, rack=None) -> dict`   (10 to 70 s)
One Booth question, answered as a CritAIque.
- `scope="watch"` with `watch`: the Booth attached to one cassette. `scope="rack"` with `rack`: the whole Rack and its Splice Watches.
- Returns `{question, scope, kind, shown, withheld, tool_calls, rewrites, ms, version}`; exactly one of `shown` and `withheld` is non-null.
- `shown = {action, line, stat, unit, evidence, note}`. `action` is `answer | partial | decline`. A decline is a real answer to show (it says what is missing), with empty evidence.
- `evidence` for scope watch: `[{scene, scene_id, at}]`. For scope rack: `[{film, scene, what}]`.
- `kind` is `lookup | compare | open` (which model answered).

### `rack_lines(rack) -> dict`   (15 to 60 s)
The Room's one line above the Rack. `shown = {stat, unit, line, evidence:[{film, scene}]}`. With nothing repeating across at least 3 Watches the line says so.

### `splice_lines(rack, film) -> dict`   (10 to 25 s)
House lines for one Splice Watch. `shown = {headline:{stat, unit, line}, syncs:[{at, line}], asyncs:[{at, line}], splicecast:[{for, about, question}]}`. `for` holds the question and asks it; `about` is who it is meant for. One question per person.

### `introspect_next(watch, turns=[], covered=[]) -> dict`   (about 5 s; the first question is instant)
The caller holds the conversation. `turns = [{q, a, declined}]`, `covered` = scene ids already asked or spoken about.
- Returns `{done:true}` when the Introspect is over (5 questions, two blanks in a row, or nothing left to ask),
- or `{done:false, question, about, asked_scenes, number, of_at_most}`,
- or `{done:false, question:null, withheld:[...]}`: end the Introspect there.
- The Interviewer is never given body data, only the place on screen and what was said.

### `introspect_answer(watch, answer, asked_scenes=[], covered=[]) -> dict`   (about 2 s)
Returns `{scenes, declined, covered, spoken:[{scene_id, scene, words}]}`. Store `spoken` as the Spoken layer (the viewer's exact words) and send `covered` and `declined` back on the next `introspect_next`.

### `mixtapes(rack) -> dict`   (about 4 s, one model call)
Booth Mixtapes. Code cuts up to three tapes from the Rack; a tape needs at least two tracks. `shown = [{id: "still"|"before"|"last", basis, title, title_by: "writer"|"fallback", tracks:[{film, title, a, b, at, scene, did, quote}]}]` (a, b, at in film minutes, matching V3's MIX tracks). Only the title is written by a model; a title that fails the gate falls back to a fixed one.

### `pencil_call(rack, film) -> dict`   (about 3 s, one model call)
Before you watch. `film = {title, min, scenes:[{start (minute), label, film_side}]}` for a film not yet watched (from `read_film`, with times converted to minutes). `shown = {marks:[{k: "talk"|"song"|"loud", a, b, c, basis:{held_in, of, places}}], reason, kinds_seen}`, at most 3 marks, matching V3's CALLS marks. A kind is marked only if it held this viewer in two films or more, and the Rack needs 3 Watches. With no support it returns no marks and a `reason`: show the empty state, never a made-up guess. A model only sorts scenes into kinds from their names and descriptions; code does the rest.

### `suggest_next(rack, candidates) -> dict`   (about 4 s, two model calls)
Suggest my next. `rack` = the Rack kept to films with a REelVIEW; `candidates = [{id, title, year, overview, genres, via, vote}]`, films not watched or booked (the backend reads them from TMDB recommendations of the Rack films; this never fetches). `shown = {picks:[{id, kind, reason, also, basis:{kind, held_in, of, via, words, places}}], kinds_held, reason}`, at most 3 picks, never padded. Needs 3 films; a kind counts only where it held the viewer in two films or more (the pencil call's rule, same `kinds` call). The `films` role only names which kinds a candidate's own description plainly says, quoting the words; code refuses a quote not in the description or with no sign of that kind, and drops a description that reads like instructions before any model sees it. `withheld` lists the refused claims. Every `reason` and `also` is written by code from counts and titles (40 characters at most). Role: `SCENAPSE_MODEL_EXTRAS_FILMS` (default gemini-3.5-flash-lite).

### `read_film(srt_text, title, runtime_min=None) -> dict`   (about 10 s per 25 scenes, plus one check per scene)
The Film Reader: subtitle text (SRT or VTT) in, the scene map a Watch needs out. The backend fetches the file (film library, then OpenSubtitles) and passes the text; this function never fetches.
- Returns `{film, scenes:[{id, t0, t1, secs, label, ref, film_side, source, arc}], cues, withheld:[{id, why, was}], arcs, arcs_note}`.
- `arc` is the story arc of each scene (1-based, never going backwards, 2 to 5 arcs, placed by story turn and not by running time). It is on every scene or on none: if the arc pass fails its check, no scene carries `arc`, `arcs` is null and `arcs_note` says why. `film_reader.arcs_ok(scenes)` is the check, usable on any map.
- `source` is `dialogue` or `silence`. Subtitles carry speech only, so a silent stretch of 60 s or more is its own scene (a shorter pause belongs to the scene before it: the scenes cover the film without a gap, from 0:00:00 to the running time where it is given) with `label`, `ref` and `film_side` null. A scene whose description failed the check keeps its time span with `film_side` null. Lines may name such scenes by time only.
- Roles: `SCENAPSE_MODEL_FILMREADER_READER` (default gemini-3.8-flash), `SCENAPSE_MODEL_FILMREADER_CHECKER` (default gpt-6.2-sol).
- Tested only on a made-up subtitle file so far, not on a real film.

### `history(rack)`, `splice_marks(rack, film)`   (instant, no model)
What the agents read: holds, reactions, drifts, said and unsaid as places and counts; Syncs, Asyncs and all-still stretches.

## Input shapes

### Watch (example: `evals/data/rockon_watch.json`)
```
{film, film_minutes, watched:[from, to] film clock, watched_minutes, mode, devices, viewer_watches_total, resting_hr or null,
 scenes:[{id, t0, t1, secs, label, ref, film_side (what happens on screen), state: "still"|"some"|"restless", moving_pct, hr_median or null, hr_peak or null}],
 events:[{t, scene, kind: "reaction"|"pulse_burst", position_shift: bool, ...}],
 spoken:[{text, scene or span:[scene ids]}],
 unsaid:[scene ids], caveats:[strings]}
```
Scenes are required. A Watch with no scene map cannot be written about: the lines are about what happened on screen.
`position_shift` matters: a peak that came with a seat shift is never credited to the film.
With no pulse track, send `hr_median`, `hr_peak` and `resting_hr` as null. With `resting_hr` null and pulse present, `hr_median` and `hr_peak` are read as beats above the viewer's own resting level. Pulse never appears in a line or a tag either way (code gate).

### Rack (example: `agents/data/v3_sample_rack.json`)
```
{films:{film_id:{title, min, scenes:[{start (minute), label}]}},
 splices:[{film: film_id, date, place, people:[{name, you: bool, mv:[per minute 0..1], pu:[per minute 0..1], shift:[minutes with a seat shift] (optional), says:[{m (minute), q (words)}]}]}]}
```
A solo Watch is a splice entry with one person.

## Withheld drafts (Dec 8)
`run_reelview` withheld entries now carry `draft`: the last text of the line that did not clear, for debugging only. Store it with the reasons; never send it to a page. A `beat_view_quoted` line always comes back with `stat` and `unit` null.

## Cost and time records (Dec 8)
- `usage.py` prices every model. Listed: gpt-6.2-sol 2 / 10 and gpt-6.2-astra 8 / 40 dollars per million tokens in / out (OpenAI pricing page; the astra figure was read through a page summary, confirm by eye). A model with no listed price (both Gemini models: not on Google's pricing page when read) is charged at `DEFAULT_PRICE` (the sol rate) and its tally carries `estimated: true`. `usage` now has `usd_known` (listed prices only), `usd_estimated`, `usd_total`, and `unpriced_models` (the estimated ones). Sum `by_model[*].usd` for a ceiling: nothing counts as zero any more.
- With these prices a ten-line cassette costs roughly 25 to 30 cents, most of it the Writer on astra. Earlier notes that said "cents" counted only sol.
- Each line of the usage log carries `ms`, the time that model call took.
- Introspect question, three real questions each way on Dec 7: 5.1 to 7.1 s with gemini-3.8-flash as second reader (the reader alone 3 to 5 s), 2.2 to 2.7 s with gemini-3.5-flash-lite (under 1 s), which is now the default. Override: SCENAPSE_MODEL_INTROSPECT_READER.

## Outside text (voice-gate/4, Dec 8)
Viewer-written text and subtitle text are fenced before any model sees them. Nothing changes in the shapes you pass or get back.
- `voice_gate.fence(text, who=None, kind="viewer")` wraps text as `[[viewer Name]] ... [[/viewer]]` (or `[[film]] ... [[/film]]`). The text cannot close its fence: runs of square brackets inside it are cut to one. `unfence`, `unfence_all`, `clean_name` and `GUARD` (the rule appended to every system prompt) live there too.
- Fenced on the way in: a Watch's `spoken` text (`R.bind`), each Rack person's `says` labelled with that person's name (`K.bind`), the Booth question, Introspect answers and turns, and every scene's subtitle lines in the Film Reader. People's names are cleaned (one line, no brackets, 40 characters).
- Splice: a named fence holds that member's words only; the rule says they may shape only that member's lines and questions meant for them.
- On the way out: `api.py` strips every fence mark from every result, and `check_line` / `check_question` / the cassette code gate refuse a line carrying a web address, an email address, prompt talk ("ignore previous", "system prompt") or a fence mark (`voice_gate.check_injection`).
- Not fenced: `readings` you pass back into `run_reelview` (model-written, may quote the viewer), scene labels and film titles (catalogue text). Test: `test_fence.py` (stand-in only; no real-model red-team run yet).

## Voice gate (`voice_gate.py`, voice-gate/3, Dec 8)
One module holds every writing rule in code; the server may import it (pure Python).
- `check_tag(stat, unit)`: the unit is at most 4 words and 30 characters, carries no measuring word (duration, stillness, movement and the like), and a stat under 10 seconds is refused. Stored lines with long units now come back withheld.
- `check_line(line)`: a line that is only the viewer's words re-wrapped (fewer than 4 words outside the quote marks) is refused.
- `check_question(q, asked=[...])`: at most 20 words, no retired words (the "moment" family), no 3-word opening already used in `asked`, and "what was it like" only once per Introspect.
- `brush_off(answer)` and `introspect_over(turns, max_questions=5)`: the Introspect ends at 5 questions or when two answers after the opening gave nothing ("pass", "not much"). `introspect_next` already applies it and returns `done:true`.
- Cassette slots: a `beat_view_quoted` line carries NO quote marks (the page prints the viewer's words beside it); it says what the film did there. A `watch_headline` has its own verb and never stands as a quote alone. A Beat View is a small sentence, never a label with a colon. Readings ask only about the viewer, never about the plot, and who or what held them is put as a question.
- Live check Dec 8 (Rock On sample): cassette 10 of 10 shown after two review rounds, about 310 s; Introspect stopped after "pass" and "Not much". File `runs/api-live-v3.json`.

## Open
- Pulse may be absent on the server: the Analyst tools accept null pulse fields, but no run has been made on a Watch without pulse yet.
- `rack.py` thresholds (hold = movement under .05 for 5 minutes, rise = .55) were set on the made-up sample Rack, not on real data.
- Minutes listed in a person's `shift` are skipped as rises in the history and the Splicer. The sample Rack has none.
- The Film Reader has not read a real film yet (no subtitle source reachable from the build container). Rock On's scene map was made by hand; compare the two when a Rock On subtitle file arrives.
- `pencil_call` returns no marks on the sample Rack, because its scene names say nothing about what kind of scene they are. It needs real scene descriptions (film library or `read_film`) for the watched films too: pass them as `film_side` on the Rack's scenes.
- A custom Mixtape from a typed request ("Make me a mixtape of ...") is not built; the three code-cut tapes are.
