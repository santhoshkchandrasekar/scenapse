# Scenapse AI routes (contract for V3, the apps and the extension)

Version: Dec 7 2026, 10 PM ET (adds the waiting rule: section "Waiting" below). Everything here is additive to `contracts/api-v1.json`. Code: `ai_api.py` (routes), `ai_adapter.py`
(recordings to agent inputs), `ai_runner.py` + `ai_worker.py` (the agents run in their own process), `ai_store.py` (tables).
The agents themselves live in `ai/agents` (their own `API.md` describes them).

## Rules that hold for every route

- Sign-in: a website token (`Authorization: Bearer ...`). The phone apps trade their token at `POST /api/app/web-token`,
  as live.js already does. Phone, watch and extension tokens get 403.
- Nothing here blocks for long. Slow work is a job: the route answers with a `status`, the result arrives later.
  Either poll the same GET every 3 to 5 s while the status is `queued`, `running`, `thinking` or `reading_film`,
  or follow `GET /v1/events?after=<cursor>` and re-read when an event names the slot (table at the end).
- A line is shown only if it cleared every check. A line that did not is **never sent**: you get a count (`withheld`),
  not the text. Show nothing in that place. Never fall back to sample text in live mode: a sample line would be read as
  the viewer's own.
- Every line object has the same shape: `{line, stat, unit, footing, overdub}`. `line` holds no numbers and no sensor
  words; the measurement is `stat` + `unit` (a duration, a count or a film-clock time), meant for the small tag.
  `footing` is `known | seen | said | mixed | unclear`. `overdub: true` means the line is a reading of the body with no
  words from the viewer behind it: show the Overdub affordance there.
- AI off (no keys, switched off, or a provider out of credit): statuses read `off`, `POST /api/booth/asks` answers 503
  with a sentence to show. `GET /api/ai/status` says why: `{on, why: on|off|no_keys|agents_missing|no_credit|fake, worker, caps}`.
- Daily caps per viewer (429 with a sentence to show): 6 REelVIEWs, 40 Introspect questions, 30 Booth asks, 10 each of
  Room line, Splice lines, Mixtapes, calls, and 4 film reads.
- The caps hold under requests sent at once (the check and the insert are one step). One viewer may use a fifth of the
  server's hour (150 jobs) and of the day's dollar ceiling; all accounts made from one address together four fifths.
  Over a share the answer is 429 with a sentence to show, like a cap.

## Waiting (the rule, decided by Santhosh on Dec 7 2026)

1. **Live steps never wait.** In the Introspect the next question is on screen at once. If the written question is not
   there within 15 s the server lets it go and asks an open one ("What else stayed with you?"), or closes the Introspect.
   A film that is still being read never holds the viewer: the questions are open ones, and the answers are placed on
   scenes once the map exists.
2. **Built things are made in the background and alert once.** The REelVIEW and a Splice's lines. The viewer may leave.
   One alert per built thing, made when it is whole (or after its one retry), never a second one. Say "Your REelVIEW is
   being built" while any of `queued`, `running`, `reading_film`, `waiting_phone` holds, or when `later` is true.
3. **A correction is a short pause.** Overdub: "Laying over" while the status is `updating`.
4. **The Booth's own offerings are made ahead.** Mixtapes, the Room line and the pencil call are queued when a cassette
   becomes whole, not when a page asks. Their GETs normally answer `ready` at once. A Booth ask is the viewer's own
   question and may take time (job limit 200 s: keep polling `GET /api/booth/asks/{id}` that long).

A cassette that could not be written (AI off, a cap, a restart, the Introspect skipped at the credits, a late phone) is
kept: the server looks every minute for 48 hours and writes it when it can. The REelVIEW object then carries
`later: true`. Do not offer "Try again" while `later` is true.

### Alerts

```
GET  /api/alerts          -> {alerts: [{id, kind: reelview_ready | splice_ready, watch_id, splice_id, title, at_ms}], count, notify}
POST /api/alerts/seen     {id} | {watch_id} | {splice_id} | {all: true}   -> {ok, alerts, count}     (website token only)
POST /api/me/notify       {on: bool}                                      -> {ok, notify}            (website or phone token)
```

- The alert record is for everyone: the Rack shows a mark on each cassette or Splice named in `alerts`. Call
  `POST /api/alerts/seen` with the `watch_id` or `splice_id` when the viewer opens it. That clears it everywhere.
- `GET /api/alerts` also takes an extension or phone token. `POST /api/devices/ping` answers with the same list as
  `alerts` plus `notify`. The events feed carries `view.updated`, slot `alerts`, `data: {kind, watch_id, splice_id, notify}`.
- **Phone notifications are opt-in.** Sign-up takes `notify: true | false` ("Tell me when a REelVIEW is ready?", asked
  once, default false). It is stored on the viewer (`viewer.notify` in sign-up, sign-in and `GET /api/me`) and changed
  with `POST /api/me/notify`. A phone token gets an empty `alerts` list unless `notify` is true, so an app that posts a
  notification for each new alert id can never post one the viewer did not ask for.

## After a Watch: Introspect, then the REelVIEW

```
Watch ends
  POST /api/watches/{id}/introspect/next        -> question 1, at once ("What stayed with you?")
  POST /api/watches/{id}/introspect/answer      {n, answer, declined}   -> the next question, or done
  ... at most 5 questions; two empty answers in a row end it ...
  POST /api/watches/{id}/introspect/end         {skipped}                (the viewer closes it, or skips it)
The REelVIEW job starts by itself when the Introspect ends (about 2 minutes).
  GET  /api/watches/{id}/reelview               -> status + playback
```

**Introspect object** (all four routes return it):

```
{watch_id, status: not_started | open | thinking | done | skipped, done: bool, of_at_most: 5, ai,
 turn:  {n, question, about, answer, declined, answered} | null,      // the question on screen now
 turns: [same, oldest first]}
```

- `about` is the scene the question is about (a scene label), or null for question 1. Show it small above the question.
- **Where a turn sits on the film** (Dec 12 2026, for pinning turns on the Spoken reel while the viewer answers; a
  look-up in the scene map, no model call). Every turn carries `at`: `{scene_ids, t0_s, t1_s}` for the place the
  question asks about, or null (question 1, the open follow-ups, a film with no map). And `said_at`: null until the
  answer has been placed, then a list with one `{scene_ids: [id], t0_s, t1_s}` per scene the words were placed on
  (`[]` when they are about no scene, or the turn was a pass). The answer carries `film_s`, the map's last second
  (null with no map), so a position is `t0_s / film_s`. An answer placed later (the map arrived after it was given)
  sends `view.updated`, slot `introspect`, `data.placed`.
- `answer` takes the viewer's words exactly as typed or spoken (up to 2000 characters). Send `declined: true` with an
  empty answer for "pass".
- `POST answer` waits up to 12 s for the next question. If it returns `status: "thinking"` with `turn: null`, poll
  `GET /api/watches/{id}/introspect` every 2 to 3 s (or wait for `view.updated`, slot `introspect`). That GET itself
  lets a late question go after 15 s and answers with an open question or `done`, so "thinking" never lasts longer.
  `thinking` is only ever a question being written, never a film being read.
- An answer given before the film's map existed has `scenes: null` in `record.spoken`; it is placed when the map arrives.
- Repeating a POST is safe (double taps, retries): nothing is asked or stored twice.
- 409 "The Watch is still running." if the Watch has not ended.

**REelVIEW object** (`GET` and `POST /api/watches/{id}/reelview`):

```
{watch_id, status, playback | null, version | null, ai, retry_at_ms?, error?, queued?, why_not?, later?}
```

| status | meaning | show |
|---|---|---|
| `recording` | the Watch is still running | nothing yet |
| `waiting_introspect` | the Introspect has not ended | the Introspect |
| `reading_film` | the film's scene map is being read from its subtitles | "Reading the film" |
| `queued`, `running` | being written | "Writing" |
| `ready` | every line cleared | playback |
| `partial` | some lines were withheld; they are tried once more at `retry_at_ms` | playback as it is |
| `updating` | a newer version is being written (an Overdub, or the retry) | current playback |
| `waiting_phone` | a phone is signed in but its recording has not arrived (up to 30 min after the film; `later: true`) | "Waiting for your phone" |
| `no_scenes` | no scene map and no subtitle file for this film | "No scene map for this film yet" |
| `no_body`, `no_recorded_scenes` | no phone recording, or none during mapped scenes | "Nothing was recorded" |
| `failed` | the job failed (`error`: timeout, no_credit, provider, worker) | a retry button: `POST` the same path |
| `off` | AI is off | nothing |
| `none` | nothing written yet (a cap was reached, or the job was never queued) | a button: `POST` the same path |

`later: true` (with `off`, `none`, `no_scenes` or `waiting_phone`, for 48 hours after the film) means the server will write
it by itself and alert then: show "Your REelVIEW is being built" and no button. The REelVIEW starts at the earliest
60 s after the credits, so the last recordings are in.

`POST` writes it again only if something changed (new words, a new recording): otherwise `queued: false`,
`why_not: "unchanged"`.

**playback** (also at `cassette.playback` in `GET /api/watches/{id}/cassette`), `format: "scenapse.reelview/1"`:

```
{format, version, made_ms,
 film:  {title, minutes, watched: [from, to]},            // film-clock strings "H:MM:SS"
 head:  line | null,                                      // the cassette's headline
 rack_line: line | null,                                  // only on a viewer's first Watch
 beats: [{id, kind: "quoted" | "unsaid", at_s, t, scene_id, scene, words, ...line}],
 scenes:[{id, t, t0_s, t1_s, label, film_side, source?, cue_s?, arc?, reading: {id, span, ...line} | null}],
 arcs:  [{n, t0_s, t1_s, scene_ids}] | null,              // the film's arcs, only when the scene map names them
 spoken:[{scene_id, words}],                              // the viewer's own words, placed on scenes
 withheld: 0,                                             // lines not shown
 notes: [...],                                            // plain caveats to show small ("no pulse recorded")
 by: {version, rewrites}}
```

- A `quoted` beat carries the viewer's `words` (exact) plus the line written beside them. An `unsaid` beat is a place the
  body marked and the viewer never mentioned: `words` is null.
- `scenes` lists every scene that was watched and recorded, in order; at most a few carry a `reading`.
- `arcs` is null unless the film's scene map gives every scene an arc number (`arc`, 1-based, never going backwards).
  When it is null, cut the film yourself (the page uses the scenes nearest 30% and 70%). When it is set, each scene also
  carries `arc`, and `arcs[i].scene_ids` lists only scenes that were watched and recorded. `n` is the film's own arc
  number: a list may start above 1 or hold a single arc (a Watch or a map that covers part of the film), so never assume
  three and never renumber.
- `film_side` may be null or empty (a stretch without dialogue in a film mapped from subtitles): show the label only.
- `source`, where the map gives one: `"dialogue"`, or `"silence"` for a stretch with no dialogue (its label is "A wordless stretch" and it never has a `film_side`). Maps made by hand before Dec 24 2026 carry none.
- `cue_s`, on a scene that holds a marked moment (a jump scare in The Conjuring): its film second, inside `t0_s` to `t1_s`.
- The cassette's `record.spoken` is now `{from: "introspect", answers: [{n, question, answer, scenes}]}` for a single Watch.

**Overdub**: `POST /api/watches/{id}/overdub {line_id, words}` where `line_id` is a beat's or reading's `id`. The words
are kept exactly, that place and the headline are written again, and the status goes `updating` then `ready`.
It returns `{ok, queued, why_not}`.

## Booth

- `POST /api/booth/asks {question, scope: "watch" | "rack", watch_id?}` waits up to 30 s, then returns the ask.
  `scope: "watch"` is the Booth attached to one cassette and needs `watch_id`.
- `GET /api/booth/asks/{id}`, `GET /api/booth/asks?saved=true`, `POST /api/booth/asks/{id}/save {saved}`.

```
{id, question, scope, watch_id, status: queued | running | answered | withheld | failed, saved, created_ms, done_ms,
 answer: {action: answer | partial | decline, line, stat, unit, evidence: [...], note} | null}
```

`decline` is a real answer (it says what is missing): show it. `withheld` means the answer did not clear the checks:
show "The Booth has nothing it can stand behind for that one." Evidence cards: `[{scene, scene_id, at, at_s, watch_id}]` for a Watch
(`at` is a film-clock string "H:MM:SS", the start of that scene; `at_s` is the same in seconds),
`[{film, scene, what, watch_id}]` for the Rack (`film` is the title; `watch_id` is the Watch that stands for that film on
the Rack, the latest one, or null if the title matched none: then show the card without a link). 422 when there is nothing to ask about yet (no scene map, empty Rack).

- `GET /api/booth/mixtapes` -> `{status: too_few | queued | ready | off, watches, tapes: [{id: still | before | last,
  title, title_by, basis, tracks: [{film, title, a, b, at, scene, did, quote, watch_id}]}]}` (a, b, at in film minutes: V3's MIX
  shape; `watch_id` is the Watch the track was cut from). Needs two Watches of mapped films.
- `GET /api/booth/call?film_ref=scn:<key>` (or `?title=`) -> `{status: reading_film | no_scenes | too_few | watched |
  queued | ready | off, marks: [{k: talk | song | loud, a, b, c, basis: {held_in, of, places}}], reason}` (V3's CALLS
  shape). Marks appear only when a kind of scene has held this viewer in two films or more, on a Rack of at least 3
  Watches. Otherwise `marks` is empty and `reason` says why: show the empty state, never a guess.

## Room and House

- `GET /api/rack/line` -> `{status: too_few | queued | ready | withheld | off, watches, line: {line, stat, unit,
  evidence, count, missed, key} | null}`. With one Watch, use that Watch's `playback.rack_line`. For the Room's card: each
  evidence card carries `watch_id`; `count` is `{n, of, what}` or null; `missed` lists the Watch ids counted where it did
  not happen; `key` is the words of the line to light, or null. All four are checked by the server and may be absent on
  lines stored before seq 217.
- `GET /api/splices/{id}/lines` (members only) -> `{status: recording | no_scenes | building | ready | partial | off,
  version, lines: {headline: line, syncs: [{at, line}], asyncs: [{at, line}], splicecast: [{for, about, question}]}}`.
  Written per member: "You" is the caller. In `splicecast`, `for` asks the question and `about` is who it is meant for.
- **Everyone sees a Splice at the same time.** Until it is released the answer is `{status: "building", lines: null,
  ready, of, release_at_ms}` (`ready` of `of` members' lines are written). It is released when every member's lines
  are written, or 30 minutes after the film ends (`release_at_ms`), or when the host calls
  `POST /api/splices/{id}/release` (host only, 404 for others, 409 while the film runs) -> `{ok, released_ms, why:
  all | cutoff | host}`. After release the answer carries `released_ms`, and every member gets one `splice_ready`
  alert. A member with no Introspect yet has lines from the body alone; their words fill in when they finish.
  The host's lines start within about a minute of the film ending, the members' after 10 minutes or when their
  Introspect ends. SpliceCast questions are not held: they are dealt as before. On the server,
  `ai_api.splicecast_questions(con, splice_row)` returns those questions as `[{asker_id, target_id, text}]` (empty until
  they exist) for dealing SpliceCast cards.
- **A Reel leaving a Splice costs nothing** (Santhosh, Dec 12 2026: a delete must not cost money). When a member's
  Watch is deleted or they leave, the server code calls `ai_api.splice_member_gone(con, splice_id, viewer_id)` inside
  its own transaction. No job is queued and no model is called. That person's lines and alert go, and waiting jobs for the Splice are cancelled (no job row is deleted: limits and dollars are counted from them). Everyone
  else keeps their lines minus any that name that person or count the group as it was ("the three of you"), stored
  as a new version with one `view.updated` (`splice.lines`). With one person left the lines go (the answer is then
  `no_scenes`). The release and the others' alerts stand, so nobody is told twice.

## Events (`GET /v1/events`)

| type | slot | when | then read |
|---|---|---|---|
| `view.updated` | `introspect` | a question was asked, answered, or the Introspect ended | `GET .../introspect` |
| `cassette.ready` | `reelview` | a REelVIEW version was stored (`data.final`, `data.withheld`) | `GET .../reelview` |
| `view.updated` | `booth` | an ask finished (`data.ask_id`, `data.status`) | `GET /api/booth/asks/{id}` |
| `view.updated` | `booth.mixtapes`, `booth.call` | Mixtapes or a call were stored | the same GET |
| `view.updated` | `rack.line` | the Room line was stored | `GET /api/rack/line` |
| `view.updated` | `splice.lines` | a Splice was released (`data.splice_id`) | `GET /api/splices/{id}/lines` |
| `view.updated` | `alerts` | a REelVIEW or Splice became ready (`data.kind`, `data.watch_id`, `data.splice_id`, `data.notify`) | `GET /api/alerts` |

## Which films work

A film needs a scene map. Three ship in `films/scenes/` (Tears of Steel whole film, Rock On from 0:46 to 1:40, The
Conjuring around its 12 jump scares). For any other film the film finder fetches English subtitles (OpenSubtitles, by
title and year), and the Film Reader turns them into a scene map once, as soon as the extension resolves the film
(before the Watch starts, where it can) or a Watch of it starts. That map
then serves every viewer.

- The catalogue match is checked against the page's name and the length on screen, so a remake or a video that is no
  film is not taken for another film. The same name at another length is its own film entry with its own map
  (`scn:the-crossing`, `scn:the-crossing-118m`): keep sending the `ref` that `POST /api/films/resolve` returned.
- With no subtitle file the status is `no_scenes` (`later: true` for 48 hours). In that time the server keeps trying
  for free, every minute: the lines the viewer's own player showed (`POST /api/watches/{id}/captions`), when they
  cover most of the film, become its subtitle file (the finder's subtitle step then reads "From the player"); otherwise
  the subtitle service is asked again (after an hour when it did not answer or the day's downloads were used up, after
  a day when it had no English file). When a file arrives the film is read and the REelVIEW starts by itself.
- The finder's subtitle step may also read "Daily limit reached": the service's allowance for the day is used up.
- Still without a map after that: series episodes with subtitles off, and films with no subtitles anywhere.

## Server settings

| variable | default | meaning |
|---|---|---|
| `OPENAI_API_KEY`, `GEMINI_API_KEY` | none | both needed, else AI is off (`no_keys`) |
| `OPENSUBTITLES_KEY` | none | lets the film finder fetch subtitles (5 downloads a day for the whole server) |
| `OPENSUBTITLES_USER`, `OPENSUBTITLES_PASS` | none | an OpenSubtitles account: the server signs in and gets that account's daily downloads instead |
| `SCENAPSE_AGENTS` | `../ai/agents` | where the agents folder is |
| `SCENAPSE_AI` | on | `off` switches all AI off |
| `SCENAPSE_AI_IDLE_S` | 600 | the worker process exits after this long with no work |
| `SCENAPSE_AI_PER_HOUR` | 150 | jobs per hour for the whole server |
| `SCENAPSE_AI_VIEWER_SHARE`, `SCENAPSE_AI_ADDR_SHARE` | 0.2, 0.8 | the part of the hourly and dollar limits one viewer, or one sign-up address, may use |
| `SCENAPSE_AI_FAKE` | unset | `1` uses a stand-in model (tests) |
| `SCENAPSE_QUESTION_PATIENCE_S` | 15 | how long a written Introspect question is waited for before an open one is asked |
| `SCENAPSE_SETTLE_S` | 60 | the REelVIEW starts no sooner than this after the film ends |
| `SCENAPSE_SPLICE_CUTOFF_MIN` | 30 | a Splice is released this long after the film even if someone's lines are missing |
| `SCENAPSE_PHONE_WAIT_MIN` | 30 | how long `waiting_phone` is shown before `no_body` |

## Account (used by the sign-up counter)

- `POST /api/signup` also takes `notify`. Two sign-ups with the same details at once give one account and one 409, never
  a 500. A password with fewer than 4 different characters is refused (422).
- `POST /api/me/viewer-name {viewer_name}` corrects the ViewerName in the first 30 minutes of an account (409 when taken
  or when the 30 minutes are over).
- Sign-in tries are counted per name and address (10 in 15 minutes), so nobody can lock a viewer out from elsewhere.

Cost: `python ai_usage.py 7` prints jobs, model calls, tokens and known dollars per kind of work for the last 7 days.
Tests: `tests_ai/README.md`.
