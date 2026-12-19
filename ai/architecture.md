# Scenapse AI core: system architecture

Software architect, Dec 2 2026. Status: proposal for the team. Builds on `BRIEF.md`, the existing backend (`backend/app.py`, cassette 0.2) and the Rock On field test. The research scientist owns the View formula internals and the body signal engine internals; this document fixes the contracts around them (what goes in, what comes out, who calls whom, what is stored, what it costs).

Writing rules kept here: no em dashes, Film > Arcs > Scenes > Beats, no labels or scores about the person.

---

## 0. Summary of decisions

| # | Decision | Short reason |
|---|---|---|
| D1 | **Four LLM agents**, not five: Film Reader, Interviewer, Writer, Checker | The Detective's job is lookups and rules; that is code, and code can be tested and cannot invent a cause |
| D2 | The Detective becomes **Attributor code** driven by the Human Reaction Library | Reproducible attributions; anything code cannot decide is asked of the viewer, not guessed by a model |
| D3 | Introspect question 1 is a **fixed free-recall question, asked at film end with no LLM** | Meets the 30 s budget with room to spare, and free recall before cued questions keeps the Spoken uncontaminated |
| D4 | Questions point at **what was on screen**, never at the body | The body reading is the reveal in the Reelview; telling it first would lead the answer |
| D5 | Writer = **Claude Opus 5.5**; blind A/B against Claude Fable 5.2 on Rock On in week 2 | Strongest articulate writer at half Fable's price; Fable's lead is in coding and science, so test, do not assume |
| D6 | Interviewer = **Claude Sonnet 5.5**, same family as the Writer | Voice continuity between the questions and the Views; fast enough per turn |
| D7 | Film Reader = **Gemini 3.1 Pro (preview)**, fallback Gemini 3.5 Flash (stable) | Once per film, long subtitle input, cheap; and the course is presented at Google |
| D8 | Checker = **code gate first, then GPT 6.2 Sol** (a different model family), max 2 rewrites, then drop | A different family catches different mistakes; a View that never passes is dropped, never shipped |
| D9 | Relations (timing, carry, layers, recurrence, against the script) are **computed in code**; the Writer only phrases them | The Writer decides words, never facts |
| D10 | Cassette goes to **scenapse.cassette/0.3**; new SQLite tables; no table or column can hold a type, trait or score of the person | The no-labels rule enforced by the schema, not by prompt wording |

---

## 1. Agent roster

### 1.1 What counts as an agent

An agent here is an LLM call (or a short chain of them) that has one job, a fixed JSON input, a fixed JSON output, a versioned prompt and its own row in `agent_runs`. Anything that can be written as a rule, a lookup or arithmetic is code, because code is cheaper, instant, testable on Rock On, and cannot hallucinate.

### 1.2 Why four, and where I disagree with the earlier five

The earlier proposal had Film Reader, Detective, Interviewer, Writer, Checker. I keep four of them and turn the Detective into code.

What the Detective was meant to do, and what actually does it:

| Detective task | Who does it now | Why |
|---|---|---|
| Place each body event on the film | `media_at()` (exists) | Already code |
| Find the scene and beat at that film second | Interval lookup in the Film Library | A lookup |
| Rule out false causes (posture shift, pause, credits, phone handled, sync error) | Human Library rules applied by the Attributor | Rules with thresholds, from the field tests (tilt change over ~5 degrees, HR within 30 s of a shift, etc.) |
| Decide if an anticipation reading is allowed | Rule: first Watch needs a planted cue in the prior window | A rule on Film Library cues |
| Decide timing, carry, layers, recurrence, against-the-script | View formula code (scientist) | Arithmetic on spans, strengths and scene weights |
| Pick what to ask | Interviewer agent | Needs language and judgement about the viewer's previous answer |

What is left after that is genuinely ambiguous (Rock On 1:22:33: was the burst the walk to the rehearsal pad, a seat shift, or something else?). A model guessing there would produce a confident, untestable cause. The honest route is to mark it "unresolved" and let the Interviewer ask. So an LLM Detective adds cost, latency and a hallucination surface, and removes nothing the viewer could not tell us.

Why not fewer than four: merging Writer and Checker removes the independent check (a model grading its own text is the weakest check there is). Merging Interviewer into Writer would mean running the strongest, slowest model five times while the viewer waits. Dropping the Film Reader means hand-mapping every film, which is how Rock On was done and does not scale past the demo.

Why not more: a separate "Listener" to extract answers, a "Router", or a "Librarian" are all either code or a field in another agent's output. Each extra hop adds about 2 to 10 s and another failure point.

### 1.3 The four agents

| Agent | Single job | Runs | Model | Why this model |
|---|---|---|---|---|
| **Film Reader** | Turn a film's SDH subtitle file into a Film Library (Arcs, Scenes, Beats, cues, setups and payoffs) | Once per film, offline | `gemini-3.1-pro-preview`; fallback `gemini-3.5-flash` (stable) | Long input (about 35k tokens of subtitles), structured output, cost under $1 per film. Preview status is a risk, hence the stable fallback |
| **Interviewer** | Choose and word the next Introspect question (Q2 to Q5), extract the last answer into structured form, decide to stop | Up to 5 calls per Watch, live | `claude-sonnet-5-5` | Warm, natural voice that matches the Writer; a turn in about 3 to 6 s; mid price |
| **Writer** | Turn computed relations plus the viewer's words into Views (phrases, sizes, colours, levels, spans, zoom lines, evidence) | Once per Watch, plus up to 2 partial rewrites | `claude-opus-5-5` (A/B vs `claude-fable-5-2`) | The founder's rule: the strongest, most articulate model writes the only text the viewer keeps |
| **Checker** | Judge each View for faithfulness to evidence and for tone; return pass or a specific fix | After each Writer pass | `gpt-6.2-sol` | Different family from the Writer, strong reasoning at mid price; the course proposal already named GPT for the skeptic role |

Model names and prices were read today from the official pricing pages (section 5.5). The exact API id strings for Sonnet 5.5 and Haiku 5.5 follow Anthropic's usual pattern but were not individually confirmed; check them in the console before coding.

### 1.4 Agent contracts (JSON schema sketches)

All agents get JSON in and must return JSON that validates against a Pydantic model; invalid output is one automatic retry, then the node fails loudly.

**Film Reader**

```jsonc
// input
{ "film_ref": "netflix:70089185", "title": "Rock On!!", "year": 2008, "runtime_s": 8820,
  "cut": "Netflix", "subtitles_sdh": [ { "i": 1, "from_s": 61.2, "to_s": 63.0, "text": "[soft guitar]" } ],
  "known_metadata": { "genres": ["drama", "music"], "synopsis": "public synopsis text" } }
// output: the Film Library document (schema in 3.2)
```

Two passes inside the one agent: pass A cuts Scenes and Beats from the subtitle timing (gaps, speaker changes, sound cues); pass B groups Scenes into Arcs and links setups to payoffs. Code then validates: spans ordered, no overlaps, every Beat inside its Scene, every cue time exists in the subtitle file.

**Interviewer** (one call per turn)

```jsonc
// input
{ "turn": 3, "max_turns": 5,
  "film_digest": { "arcs": [...], "scenes": [ { "id": "S14", "title": "The three walk to the old rehearsal pad", "who": ["Joe","KD","Rob"] } ] },
  "candidates": [ { "id": "C2", "scene_id": "S14", "event_ids": ["E7"], "status": "unresolved",
                    "why_ask": "strong body event, possible seat shift, no words yet" } ],
  "transcript": [ { "n": 1, "q": "What stayed with you?", "a": "Aditya coming back hit me hardest..." } ] }
// output
{ "extraction": { "n": 2, "scene_refs": ["S16"], "quotes": ["hit me hardest"],
                  "own_words": ["hardest"], "said_nothing_about": [] },
  "decision": "ask",              // or "stop"
  "stop_reason": null,            // "covered", "fatigue", "viewer_done", "nothing_left", "max"
  "next": { "aim_candidate": "C2", "question": "When the three of them walked to the old rehearsal pad, before anyone played, where were you?",
            "answer_shape": "free" } }  // or "tap" with 2 to 4 options plus "don't remember"
```

**Writer**

```jsonc
// input
{ "watch": { "first_watch": true, "played_s": 3215, "company": "unknown" },
  "film_digest": {...},
  "relations": [ { "id": "R1", "kind": "timing", "sub": "before", "scene_id": "S16", "event_ids": ["E7"],
                   "lag_s": -80, "strength_rank": 1, "said_count": 2, "quote_refs": ["T2:0-34"], "cue_ids": [] } ],
  "quotes": [ { "ref": "T2:0-34", "text": "Aditya coming back hit me hardest" } ],
  "history": { "prior_watches": 0 },
  "style": { "examples": ["Felt it coming", "Sleepy, but stirring", "Laughing with KD"], "banned": [...] },
  "fix_requests": [] }            // filled on a rewrite: [{ "view_id": "V2", "problem": "...", "rule": "C7" }]
// output
{ "views": [ {
    "id": "V1", "parent_id": null, "level": "film",
    "phrase": "Heart got there first",
    "span": { "from_s": 4920, "to_s": 5200 },
    "relation_ids": ["R1"],
    "zoom": [ "Aditya walks back into the rehearsal pad and you named it the hardest-hitting scene.",
              "Your pulse had already climbed about eighty seconds before he appeared." ],
    "evidence": { "event_ids": ["E7"], "quote_refs": ["T2:0-34"], "scene_ids": ["S14","S16"], "cue_ids": [] } } ],
  "first_look": ["V1", "V4", "V6"] }
```

Size and colour are NOT written by the Writer. Code sets them from `strength_rank` and `said_count` so the model cannot inflate them.

**Checker**

```jsonc
// input: the Writer output + the same evidence bundle the Writer saw + code-gate results
// output
{ "verdicts": [ { "view_id": "V1", "pass": false, "rule": "C7",
                  "problem": "Zoom line 2 implies the pulse rose because of what was coming; first Watch, no cue in the prior 60 s.",
                  "fix": "State the order of events without implying she expected it." } ] }
```

### 1.5 What is NOT an agent

| Piece | Kind | Notes |
|---|---|---|
| Body signal engine | Python (NumPy/SciPy), scientist owns | CSV chunks in, `body_events` out |
| Attributor (old Detective) | Python | Events to scenes and beats, Human Library rules, candidate list for the Interviewer |
| View formula / relations | Python, scientist owns | Relation kinds, strength rank, said count, ranking, first-look mix |
| Human Reaction Library | Versioned YAML file of rules, scientist owns | Loaded by code; each rule has an id, threshold, source |
| Film Library store | SQLite + JSON | Built by the Film Reader, read by everything |
| Viewer History | SQLite tables, updated by code | No LLM, no inferred traits |
| Size and colour | Code | From rank and said count |
| Checker code gate | Python | Rules C1 to C10 in section 5.2 |
| Orchestration | LangGraph graph | A graph, not an agent |
| Q1 | Fixed text | "What stayed with you?" (small pool, chosen by code) |

---

## 2. The pipeline

### 2.1 Overview

```mermaid
flowchart LR
  subgraph PRECOMPUTE
    SRT[SDH subtitles] --> FR[Film Reader agent] --> FV[validate code] --> FL[(Film Library)]
    HL[(Human Reaction Library rules.yaml)]
  end
  subgraph DURING_WATCH
    EXT[extension clock events] --> DB[(SQLite)]
    PH[phone CSV chunks every 30 s] --> DB
    PH -. on arrival .-> PRE[chunk features code]
  end
  subgraph AFTER_WATCH
    END[end event] --> Q1[ask Q1 fixed]
    END --> BE[body engine code] --> AT[Attributor code] --> IV
    Q1 --> IV[Interviewer agent loop max 5]
    IV --> REL[relations + rank code] --> WR[Writer agent] --> CG[code gate] --> CK[Checker agent]
    CK -- fail, rewrites < 2 --> WR
    CK -- pass or drop --> RV[(Reelview in cassette 0.3)]
  end
  subgraph LATER
    RV --> VH[Viewer History update code]
  end
  FL --> AT
  HL --> AT
  FL --> IV
  FL --> WR
```

### 2.2 PRECOMPUTE

**Film Library, once per film (per cut).** Trigger: admin uploads the SDH `.srt` for a film_ref (`POST /api/films/{film_ref}/library`). Graph `build_film_library`:

1. `parse_srt` (code): cues, times, bracketed sound cues like `[tense music]`, speaker tags.
2. `film_reader_scenes` (agent, pass A): Scenes and Beats.
3. `film_reader_arcs` (agent, pass B): Arcs, setups and payoffs, "invites" tags.
4. `validate_library` (code): ordering, coverage, every cue cited exists; on failure one retry of the failing pass with the error list.
5. `store_library` (code): `film_libraries` row status `ready`, `film_scenes` rows for fast lookup.

Rock On check: compare the Film Reader's scene boundaries to the hand-built 24-scene map (`enthra/field-test/rock-on/rock-on-scene-map.md`). Metric: share of hand boundaries within 15 s of a generated boundary. This is a good graded metric.

Cut caveat: libraries are keyed by film_ref plus cut (Netflix timing). A different cut shifts every time; the subtitle file must match the service the viewer watches.

**Human Reaction Library, once globally.** Not built by an agent at runtime. The scientist writes `ai-core/human-library.yaml`, versioned, each rule like:

```yaml
- id: H-JOLT-LATENCY
  says: a startle or laugh movement follows its cause within 2 s
  applies_to: [movement_burst]
  window_s: [-0.5, 2.0]
  source: field tests Nov 21 to 25 + literature (scientist to cite)
- id: H-POSTURE-CONFOUND
  says: a seat shift lifts HR for 20 to 30 s by itself
  applies_to: [hr_burst]
  when: tilt_change_deg > 5 within 30 s before
  effect: mark_confounded
- id: H-ANTICIPATION-CUE
  says: on a first Watch, a body change before a beat is anticipation only if a cue was planted in the prior 60 s
  effect: forbid_anticipation_without_cue
- id: H-PHONE-PULSE-REST
  says: phone pulse is valid only when still and snug
  effect: drop_phone_hr_outside_rest
```

An LLM may help the scientist draft rules from papers, offline; the file is reviewed by a human and checked into the repo.

### 2.3 DURING WATCH (no LLM)

Exactly what the backend already does: extension posts clock events, phone posts CSV chunks every 30 s, watch HR arrives later via the iOS app. One addition, still no LLM: when a chunk arrives, a background task runs the cheap per-chunk part of the body engine (filtering, per-second movement energy, tilt, phone pulse windows) and stores the features. That makes the after-watch body pass work only on the last chunk, which is what makes the latency budget possible.

Recommended change on the phone page (backend-engineer): when the `end` event arrives, flush the open chunk immediately, then record the 15 s tail as one small final chunk. Today the last data arrives about 15 to 30 s after the end, which on its own would eat the 30 s budget.

### 2.4 AFTER WATCH

Graph `after_watch`, one LangGraph thread per Watch (`thread_id = watch:{id}`), checkpointed with `SqliteSaver` in `data/graph.db` so a viewer can leave mid-Introspect and resume later (the Nov 21 pull-only rule still holds: the Introspect is offered at film end, never forced, and waits in the app).

```
start (end event)
 ├─ ask_q1              code: pick Q1 from pool, interrupt() -> viewer answers
 └─ body_engine         code: finish last chunk, merge features, detect events, strengths within this Watch
      └─ attribute      code: media_at, scene/beat lookup, Human Library rules, candidates
join (Q1 answered AND candidates ready)
 └─ introspect_turn     Interviewer agent: extract last answer, decide ask/stop
      ├─ ask  -> interrupt() -> viewer answers -> introspect_turn   (loop, n <= 5)
      └─ stop -> extract_final (same agent call shape, decision forced to stop)
 └─ relate              code: View formula -> relations, strength_rank, said_count, ranking
 └─ write               Writer agent
 └─ gate                code checks C1 to C10
 └─ check               Checker agent
      ├─ any fail and rewrites < 2 -> write (only failing Views, with fix_requests)
      ├─ any fail and rewrites = 2 -> drop failing Views, promote next ranked relation if one passes gate, else fewer Views
      └─ all pass -> set size/colour (code) -> store Reelview -> cassette 0.3 playback
```

**Introspect stopping rules** (checked by code before each Interviewer call, and by the Interviewer itself):

| Rule | Stop when |
|---|---|
| Max | 5 questions asked (hard cap, code) |
| Viewer done | The viewer taps "That's all" (code) |
| Fatigue | Two answers in a row are skipped, "don't remember", or under 4 words (code) |
| Covered | The top 3 candidates by strength each have words linked or have been asked once (code) |
| Nothing left | No unresolved candidate above the minimum strength (code) |
| Judgement | The Interviewer returns `stop` with a reason (agent) |

Minimum is 1 question (Q1). A Reelview from Q1 alone is valid; Views without words are simply blush coloured.

**Question rules** (in the Interviewer prompt and re-checked by code on its output): one scene per question; anchor by what was on screen (who, where, what happened), never by a timestamp and never by the body ("your heart raced" is forbidden before the Reelview); no yes/no; always allow "don't remember"; never ask about the person's life outside the film; no em dashes.

**Latency budget** (t = film end event):

| Step | Time | Notes |
|---|---|---|
| Q1 on screen | t + 1 to 3 s | No LLM. This is the "Introspect starts" moment; budget 30 s, used about 3 |
| Last phone chunk arrives | t + 2 to 5 s | With the flush-on-end change; today t + 15 to 30 s |
| Body engine on last chunk + merge | 2 to 5 s | Earlier chunks preprocessed during the Watch |
| Attributor | under 1 s | Lookups |
| Candidates ready | about t + 10 s | Well before a typical Q1 answer (20 to 60 s) |
| Each Interviewer turn | 3 to 6 s | Sonnet 5.5, about 11k tokens in with the film digest prompt-cached |
| Writer | 15 to 40 s | Opus 5.5, about 20k in, up to 5k out |
| Gate + Checker | 5 to 12 s | GPT 6.2 Sol |
| One rewrite round | + 20 to 45 s | Expected on maybe half of Watches |
| Reelview ready | 40 to 100 s after the last answer | UI shows the reel rewinding; if the viewer leaves, it waits in the app |

If the last phone data is late or missing, the Interviewer still runs on what exists; the candidate list is refreshed between turns, so a late chunk only adds candidates.

### 2.5 LATER

Graph `update_history` (code only), runs when the Reelview is stored:

- Write `viewer_watch_facts` (film, genres from the library, local start hour, weekday, played seconds, finished, rewatch, company if the viewer said or tapped it, screen).
- Update `viewer_baselines` (resting movement level and resting HR per device and setting, rolling over Watches). Used by the body engine to set "strong" relative to this person.
- Index the viewer's own words per Watch (`viewer_words`) so a later Writer can compute Recurrence ("you said 'sleepy' last time too") from facts, not memory.
- No inferred traits, no viewer type, no scores. See guardrail G4.

---

## 3. Data model

### 3.1 Review Cassette scenapse.cassette/0.3

0.3 is additive: every 0.2 field stays where it is, so `cassette()` keeps working and the existing test stays valid. New fields in bold comments.

```jsonc
{
  "format": "scenapse.cassette/0.3",
  "watch": { /* as 0.2 */ "film": { /* as 0.2 */ "library": { "version": 2, "status": "ready" } } },
  "record": {
    "film_clock": [...], "clock_quality": {...}, "played": {...},       // as 0.2
    "unspoken": {
      "phone": [...], "watch": [...], "reactions": [...],                // as 0.2
      "engine": { "version": "body-0.1", "baselines": { "phone_move_rest": 0.044, "hr_rest": 65 } },
      "body_events": [ {                                                  // NEW
        "id": "E7", "kind": "movement_burst",       // movement_burst | posture_shift | hr_burst | hr_dip | restless_span | held_span
        "film": { "from_s": 4953, "to_s": 4967 }, "wall": { "from_ms": 0, "to_ms": 0 },
        "device": "phone", "strength_rel": 0.86,    // 0 to 1, relative within THIS Watch only, never shown as a number
        "peak": { "move_x_rest": 56, "hr_bpm": 91, "tilt_change_deg": 8.8 },
        "quality": "ok",                             // ok | at_rest | noisy
        "confounds": ["H-POSTURE-CONFOUND"] } ],
      "attributions": [ {                                                 // NEW
        "event_id": "E7", "scene_id": "S14", "beat_id": "S14.B1",
        "relation_hint": "before",                   // at | before | after | carry
        "lag_s": -80, "lag_to": "S16.B1", "cue_id": null,
        "sync_uncertainty_s": 37,
        "status": "unresolved",                      // kept | ruled_out | unresolved
        "rules": ["H-POSTURE-CONFOUND", "H-ANTICIPATION-CUE"] } ]
    },
    "spoken": {                                                           // was null
      "introspect": {
        "status": "done",                            // open | done | abandoned
        "stopped_by": "covered",
        "turns": [ {
          "n": 2, "aim": { "candidate": "C2", "scene_id": "S14", "event_ids": ["E7"] },
          "question": "...", "asked_ms": 0, "answer": "...", "answer_mode": "text", // text | voice | tap | skip
          "answered_ms": 0,
          "extraction": { "scene_refs": ["S16"], "quotes": ["hit me hardest"], "own_words": ["hardest"] } } ] } }
  },
  "playback": {                                                           // was null
    "reelview": {
      "generated_ms": 0, "formula_version": "view-0.1",
      "reel": { "from_s": 2773, "to_s": 5988,
                "arcs": [ { "id": "A3", "from_s": 0, "to_s": 0, "title": "..." } ],
                "scenes": [ { "id": "S16", "from_s": 5046, "to_s": 5200 } ],
                "body_track": { "step_s": 5, "values": [0.1, 0.0, 0.7] } },   // relative 0 to 1, for drawing only
      "views": [ {
        "id": "V1", "parent_id": null, "level": "film",   // film | arc | scene
        "phrase": "Heart got there first",
        "span": { "from_s": 4920, "to_s": 5200 },
        "size": 5,                                       // 1 to 5, rank within this Watch, code-set
        "colour": "blush",                               // blush | rose | red | deep_red from said_count, code-set
        "relation": { "kind": "timing", "sub": "before" },
        "zoom": ["line 1", "line 2"],                    // 1 to 3 lines
        "evidence": { "event_ids": ["E7"], "quote_refs": ["T2:0-34"], "scene_ids": ["S16"], "cue_ids": [] },
        "check": { "status": "pass", "model": "gpt-6.2-sol", "rewrites": 1 } } ],
      "first_look": ["V1", "V4", "V6"],
      "dropped": [ { "relation_id": "R5", "reason": "C7 failed twice" } ],
      "runs": [ { "agent": "writer", "model": "claude-opus-5-5", "tokens_in": 0, "tokens_out": 0 } ] } }
}
```

Unwinding: `film`-level Views are the first look; each has children (`parent_id`) at `arc` then `scene` level whose spans sit inside the parent span. The UI splits a View into its children as the Reel unwinds over those spans. Zoom shows `zoom` lines.

Quote refs are `T{turn}:{char_from}-{char_to}` into the stored answer text, so every quoted word is traceable.

### 3.2 Film Library document

```jsonc
{
  "film_ref": "netflix:70089185", "cut": "Netflix", "runtime_s": 8820, "version": 2,
  "source": { "subtitle_sha256": "...", "kind": "SDH", "lang": "en" },
  "built": { "model": "gemini-3.1-pro-preview", "prompt_version": "fr-0.1", "ms": 0 },
  "arcs": [ { "id": "A3", "title": "The band comes back together", "from_s": 4740, "to_s": 5580, "summary": "one line" } ],
  "scenes": [ {
    "id": "S16", "arc_id": "A3", "from_s": 5046, "to_s": 5200,
    "title": "Aditya walks in, fixes the pitch and sings",
    "who": ["Aditya", "Joe", "KD", "Rob"], "where": "old rehearsal pad",
    "kind": ["reunion", "music"],           // small fixed vocabulary
    "weight": 3,                              // story importance 1 to 3
    "dialogue_density": "low",
    "invites": ["warmth"],                   // what the film seems to invite; a prior for where to look, never a conclusion
    "beats": [ { "id": "S16.B1", "t_s": 5050, "to_s": 5060, "what": "Aditya appears at the door", "kind": "entrance",
                 "line_ids": [1412] } ] } ],
  "cues": [ { "id": "K40", "t_s": 4990, "kind": "music", "text": "[soft guitar]", "subtitle_i": 1398 } ],
  "setups_payoffs": [ { "setup": "S5.B2", "payoff": "S19.B1", "what": "the unfinished song is finally played" } ]
}
```

Store derived structure and short line references, not the full subtitle text in the library (copyright: keep the raw `.srt` locally, do not serve it).

### 3.3 Viewer History

Facts only. What a viewer watched, when, how, with whom if they said, their own words, and rolling physical baselines. Nothing that describes who they are.

### 3.4 SQLite tables (additions to `SCHEMA` in app.py)

```sql
create table if not exists film_libraries(
  film_ref text not null, version integer not null,
  cut text not null default '', status text not null,          -- building | ready | failed
  subtitle_sha text not null, model text, prompt_version text,
  doc text,                                                     -- Film Library JSON (3.2)
  error text, built_ms integer not null,
  primary key(film_ref, version)
);
create table if not exists film_scenes(                          -- denormalised for fast interval lookup
  film_ref text not null, version integer not null, scene_id text not null,
  arc_id text, from_s real not null, to_s real not null, title text, kind text, weight integer,
  primary key(film_ref, version, scene_id)
);
create index if not exists film_scenes_time on film_scenes(film_ref, version, from_s);

create table if not exists chunk_features(                       -- per-chunk engine output during the Watch
  chunk_id integer primary key references chunks(id),
  engine_version text not null, path text not null, created_ms integer not null
);
create table if not exists body_events(
  id integer primary key, watch_id integer not null references watches(id),
  engine_version text not null, ext_id text not null,           -- "E7"
  kind text not null, film_from_s real, film_to_s real, wall_from_ms integer, wall_to_ms integer,
  device text not null, strength_rel real not null, peak text, quality text, confounds text,
  unique(watch_id, engine_version, ext_id)
);
create table if not exists attributions(
  id integer primary key, watch_id integer not null references watches(id),
  event_ext_id text not null, scene_id text, beat_id text, relation_hint text,
  lag_s real, lag_to text, cue_id text, sync_uncertainty_s real,
  status text not null, rules text
);
create table if not exists introspect_sessions(
  watch_id integer primary key references watches(id),
  status text not null, stopped_by text, thread_id text not null,
  started_ms integer not null, ended_ms integer
);
create table if not exists introspect_turns(
  watch_id integer not null references watches(id), n integer not null,
  aim text, question text not null, asked_ms integer not null,
  answer text, answer_mode text, answered_ms integer, extraction text,
  primary key(watch_id, n), check(n between 1 and 5)
);
create table if not exists reelviews(
  watch_id integer primary key references watches(id),
  status text not null,                                         -- pending | ready | failed
  formula_version text, doc text, generated_ms integer
);
create table if not exists views(
  id integer primary key, watch_id integer not null references watches(id),
  ext_id text not null, parent_ext_id text, level text not null check(level in ('film','arc','scene')),
  phrase text not null, span_from_s real, span_to_s real,
  size integer check(size between 1 and 5), colour text, relation text,
  zoom text, evidence text not null, check_status text not null, first_look_rank integer
);
create table if not exists agent_runs(
  id integer primary key, watch_id integer, film_ref text,
  agent text not null, model text not null, prompt_version text not null,
  tokens_in integer, tokens_cached integer, tokens_out integer, cost_usd real,
  latency_ms integer, status text not null, error text, created_ms integer not null
);
create table if not exists viewer_watch_facts(
  watch_id integer primary key references watches(id), viewer_id integer not null references viewers(id),
  film_ref text, genres text, local_start_hour integer, weekday integer,
  played_s real, finished integer, rewatch_of integer, company text, screen text
);
create table if not exists viewer_baselines(
  viewer_id integer not null references viewers(id), device text not null, setting text not null,
  metric text not null, value real not null, n_watches integer not null, updated_ms integer not null,
  primary key(viewer_id, device, setting, metric)
);
create table if not exists viewer_words(
  viewer_id integer not null references viewers(id), watch_id integer not null references watches(id),
  word text not null, quote_ref text not null, scene_id text
);
```

Watch HR from the iOS app arrives as `chunks` with `device = 'watch'`; no new table is needed.

---

## 4. API additions (FastAPI)

All viewer endpoints use the existing `auth` and `own_watch` checks. Long work runs in a background task (FastAPI `BackgroundTasks` for the course; a worker process later), and the client polls.

| Method | Path | Does | Notes |
|---|---|---|---|
| POST | `/api/films/{film_ref}/library` | Multipart `.srt` + cut + metadata; starts the Film Reader graph; returns `{status: building, version}` | Admin only (new `is_admin` on viewers, or an env admin token). Refuse files over 2 MB, non-text |
| GET | `/api/films/{film_ref}/library` | Latest ready library, or status | Viewers get scene titles and spans only, enough to draw the Reel |
| POST | `/api/watches/{id}/after` | Starts the after-watch graph (idempotent). Also called internally when the `end` event arrives | Returns the Introspect state |
| GET | `/api/watches/{id}/introspect` | `{status, turn: {n, question, answer_shape, options?}, asked, max: 5}` | Resume point if the viewer comes back later |
| POST | `/api/watches/{id}/introspect` | Body `{n, answer, mode: text|voice|tap|skip}`; resumes the graph with `Command(resume=...)`; returns the next turn or `{status: done}` | `n` must equal the open turn (409 otherwise). Answer max 2,000 chars |
| POST | `/api/watches/{id}/introspect/finish` | "That's all"; stops the Introspect and starts writing | |
| GET | `/api/watches/{id}/reelview` | `{status: pending|ready|failed, reelview}` | Poll every 2 s while pending |
| GET | `/api/watches/{id}/cassette` | Now returns 0.3 | Add `?format=0.2` for old clients if needed |
| DELETE | `/api/watches/{id}/spoken` | Deletes Introspect answers, words index and the Reelview | Privacy; the Watch stays |
| DELETE | `/api/watches/{id}` | Deletes the Watch, chunks on disk, everything derived | Privacy |

Voice answers: transcribe in the browser (Web Speech API) or on the phone and send text; no audio reaches the server, consistent with the current "no audio endpoint" rule.

---

## 5. Guardrails

### 5.1 Evidence on every View (G1)

A View without at least one `event_id` or `quote_ref` cannot be stored (`views.evidence` is not null and the gate rejects empty evidence). Every number in a zoom line must be derivable from a referenced event or attribution. Every quoted word must be found verbatim in a referenced answer span.

### 5.2 Checker rules

Code gate (runs first, free, deterministic):

| Id | Rule |
|---|---|
| C1 | Evidence present and every referenced id exists in this Watch |
| C2 | Quoted words appear verbatim at the referenced span |
| C3 | Numbers in zoom lines match the recording (tolerance: rounding, "about eighty seconds" for 75 to 85) |
| C4 | Span lies inside the played spans; children lie inside the parent span |
| C5 | Exactly 3 first-look Views, at least 2 different relation kinds among them |
| C6 | Banned words and forms: em dash, the word "moments", person labels ("you are a", "type", "kind of person"), diagnostic or clinical words, scores or percentages, prescriptions ("should", "try", "you need to") |
| C7 | Anticipation wording ("felt it coming", "knew", "saw it coming") only with a `cue_id`, or on a rewatch |
| C8 | An event marked with a posture or handling confound cannot be called a reaction to the film |
| C9 | Phone pulse values only from `quality = at_rest` windows |
| C10 | Phrase length 2 to 6 words; zoom 1 to 3 lines, each under 30 words |

LLM Checker (GPT 6.2 Sol), per View: (a) is each line supported by the evidence bundle, (b) does it read "you and this film", never the person, (c) is it free of verdict, confrontation and prescription tone, (d) does it add a dimension the viewer did not already say, (e) would a person say this about their own Watch without a footnote.

Retry: failing Views go back to the Writer with the rule id and fix; max 2 rewrites (a capped product loop, not open-ended); still failing means dropped, and the next ranked relation is promoted only if it passes the code gate and Checker in the same round. If fewer than 3 pass, the Reelview shows fewer Views rather than an unchecked one.

### 5.3 No labels or scores about the person (G4)

- Schema: no table or column holds a type, trait, score or class of the viewer. `strength_rel` and `size` are relative within one Watch and describe the body event, and `size` is shown only as visual size.
- Prompts: Writer and Interviewer are told to read the Watch, not the person.
- Code gate C6 and Checker (b).
- History is used for baselines (physics) and recurrence of the viewer's own words, never for profiling.

### 5.4 Privacy and what goes to model providers

| Data | Stays on our server | Sent to an LLM provider |
|---|---|---|
| Raw accelerometer, gyro, HR CSV | Yes | Never |
| Body events (film time, kind, relative strength, a few peak values like HR 91) | Yes | Yes, to Interviewer, Writer, Checker |
| Introspect answers (free text) | Yes | Yes. These are the most personal data sent |
| Viewer name, WatcherName, email | Yes | Never; prompts say "the viewer" |
| Film subtitles | Yes (raw file local only) | Yes, to the Film Reader (public film content) |
| Viewer history | Yes | Only derived facts needed for a relation (e.g. "said 'sleepy' on 1 earlier Watch") |

Flags for security-engineer:
- Heart rate is health data. Needs a consent screen before the first Watch, and the two DELETE endpoints.
- Use paid API tiers only. Free tiers may allow providers to use content to improve products (my understanding, not re-checked today for each provider); confirm each provider's API data-use and retention terms before real users.
- Prompt injection: viewer answers and subtitle text go into prompts. Wrap them as quoted data, never as instructions; the Checker and code gate catch odd output.
- Library build endpoint must be admin-only; uploaded `.srt` is parsed as text with a size cap.
- API keys in environment variables (`.env` not committed); separate keys for dev and demo.
- `data/graph.db` (LangGraph checkpoints) contains answers; it sits under `data/` with the rest and is deleted with the Watch.

### 5.5 Cost per Watch

Prices, read today (Dec 2 2026) from the official pages, USD per 1M tokens input / output:
Claude Opus 5.5 $4 / $20, Sonnet 5.5 $2 / $10, Fable 5.2 $8 / $40 (platform.claude.com pricing); GPT 6.2 Sol $2 / $10 (developers.openai.com pricing); Gemini 3.1 Pro preview $2 / $12, Gemini 3.5 Flash $1.50 / $9 (ai.google.dev pricing).

Assumptions: a 2 hour film, about 25 Scenes and 150 Beats; the film digest sent to after-watch agents is about 6k tokens; 5 Introspect questions (worst case); no prompt caching counted (caching would cut the Interviewer's cost by roughly half); one rewrite on half of Watches, covering about half the Views.

| Step | Calls | Tokens in | Tokens out | Math | Cost |
|---|---|---|---|---|---|
| Interviewer (Sonnet 5.5) | 5 (4 asks after Q1 + final extraction) | 5 x 11k = 55k | 5 x 400 = 2k | 55k x $2/M + 2k x $10/M = 0.110 + 0.020 | $0.13 |
| Writer (Opus 5.5) | 1 | 20k | 5.5k (incl. thinking) | 20k x $4/M + 5.5k x $20/M = 0.080 + 0.110 | $0.19 |
| Writer rewrite | 0.5 expected, half size | 10k x 0.5 | 2.75k x 0.5 | (0.040 + 0.055) x 0.5 | $0.05 |
| Checker (GPT 6.2 Sol) | 1.5 expected | 18k x 1.5 | 1.5k x 1.5 | (0.036 + 0.015) x 1.5 | $0.08 |
| **Per Watch** | | | | | **about $0.45** |
| Per Watch if the Writer is Fable 5.2 | | | | Writer and rewrite double: +$0.24 | about $0.69 |

Per film, once (Film Reader on Gemini 3.1 Pro): pass A 40k in, 25k out = 0.08 + 0.30; pass B 30k in, 5k out = 0.06 + 0.06; total about **$0.50 per film**.

Monthly: course scale, about 30 Watches over 3 films = 30 x 0.45 + 3 x 0.50 = **about $15**. At 10x (300 Watches, 10 films) = 135 + 5 = **about $140**. The Writer is about half the per-Watch cost; this is the one place the founder chose quality over price, and the numbers allow it. Hosting stays on the laptop plus a Cloudflare tunnel for the course ($0).

---

## 6. Build plan: 3 people, about 3 weeks

Roles (assign by person; Harrish holds the Mac and the iOS app, so he is the natural owner of C or should be kept light):

- **A, AI pipeline**: LangGraph graphs, the four agent prompts and Pydantic schemas, code gate.
- **B, backend and data**: tables, endpoints, background tasks, Rock On importer, wiring the scientist's body engine and formula behind fixed function signatures.
- **C, frontend**: Introspect screen, Reelview (Reel drawing, 3 Views, unwind, zoom), demo flow.

Fixed interfaces agreed on day 1 so all three can work in parallel: `body_engine(cassette) -> body_events[]`, `attribute(events, library, rules) -> attributions[], candidates[]`, `relate(attributions, turns, history) -> relations[]`. The scientist fills the first and third; until then they return stubs.

### Week 1: end to end on Rock On with stubs

Goal by Friday: one button produces a Reelview JSON for the viewer's Rock On Watch, all fake where needed, and the UI draws it.

| Who | Build | Fake or stub |
|---|---|---|
| B | Import script: the viewer's phone CSV + watch HR into a Watch; synthetic clock events (start at film 46:13 at 9:50:00 PM, end 1:39:48) | Clock is synthetic, documented as such |
| B | New tables, `GET /cassette` at 0.3, `GET /reelview` | |
| A | Film Library JSON for Rock On hand-converted from the 24-scene map | Film Reader stubbed by the hand map |
| A | `after_watch` graph skeleton with Q1, `interrupt()`, fixed Q2 to Q3 text, Writer on Opus 5.5, code gate C1 to C10 | Interviewer = fixed questions; Checker = code only |
| B | Body engine stub wrapping the Nov 25 scripts (bursts, tilt) into `body_events` | Until the scientist's engine lands |
| C | Introspect screen (text answers), Reelview with 3 Views on a static Reel | Unwind and zoom can be static |

### Week 2: real agents

| Who | Build |
|---|---|
| A | Film Reader on the Rock On SDH file (the opensubtitles Netflix-timed file used for the scene map); boundary score against the hand map. Also Tears of Steel (12 min, already mapped) as the fast test film |
| A | Interviewer agent with stopping rules; Checker on GPT 6.2 Sol; rewrite loop capped at 2 |
| A | Writer A/B: Opus 5.5 vs Fable 5.2 on the same Rock On input, blind-rated by the team and the viewer (about $1 total) |
| B | Library build endpoint, introspect endpoints, `agent_runs` logging with cost, flush-on-end change on the phone page |
| C | Unwind (film to arc to scene Views over Reel spans), zoom lines, size and colour, polling states |
| All | Swap in the scientist's engine and formula as they land |

### Week 3: real Watches, metrics, demo

- Two or three fresh live Watches by the team (Tears of Steel, plus one feature with an SDH file), end to end through the browser.
- Real Introspect with the viewer on Rock On if they agree (they have not been shown the burst times, so the Introspect is still fair); otherwise replay their Nov 25 answers, labelled as replayed.
- Metrics for the presentation: latency to Q1 (target under 5 s), evidence coverage (100% by construction), code-gate and Checker catch counts, scene boundary accuracy of the Film Reader, viewer ratings per View ("sounds like something I'd say", "told me something I hadn't said").
- Record a fallback demo video of the full loop.

Cut list if time runs short (in this order): voice answers (keep text), Viewer History beyond writing the facts row, Writer A/B, second test film, Checker LLM (keep the code gate).

Not in the course build: TV and theatre sync, the iOS and watch apps in the pipeline (watch HR comes from the export path for Rock On), cross-Watch Views, notifications.

---

## 7. Decision records (condensed)

Each is written as Context / Options / Decision / Consequences. Date for all: 2026-12-02. They can be split into `docs/decisions/NNNN-*.md` when the repo gets that folder; none of them reverses an existing decision record (none existed in `ai-core/` or the backend).

**ADR-01 Agent count.** Context: founder wants "not too many, not too few"; earlier proposal had 5. Options: (a) 5 agents incl. LLM Detective; (b) 4 agents, Detective as code; (c) 3 agents, Writer checks itself. Decision: (b). Consequences: attribution is reproducible and unit-testable on Rock On; ambiguous causes are asked, not guessed; the scientist's rules file becomes a core asset; one fewer model call in the latency path.

**ADR-02 Writer model.** Context: the founder requires the strongest, most articulate writer. Options: (a) Claude Opus 5.5, $4/$20; (b) Claude Fable 5.2, $8/$40, "a step above" Opus on most published evals, which are mostly coding and science; (c) Gemini 3.1 Pro. Decision: (a), with a blind A/B against (b) in week 2 and a switch if Fable wins. Consequences: about $0.24 more per Watch if Fable wins; the config is one line.

**ADR-03 Interviewer model.** Options: Sonnet 5.5, Gemini 3.5 Flash, Haiku 5.5. Decision: Sonnet 5.5 for voice continuity with the Writer and quality of follow-ups; Haiku 5.5 is the cheap fallback if turn latency exceeds 6 s. Consequences: about $0.13 per Watch.

**ADR-04 Checker.** Options: (a) same model re-reads, (b) different family LLM only, (c) code gate then different family LLM. Decision: (c) with GPT 6.2 Sol, 2 rewrites max, then drop. Consequences: some Watches show fewer than 3 Views; accepted as honest.

**ADR-05 Film Reader.** Options: Gemini 3.1 Pro preview, Gemini 3.5 Flash stable, Claude Sonnet 5.5. Decision: Gemini 3.1 Pro with 3.5 Flash fallback. Consequences: preview model may change; validated output and stored libraries protect against drift.

**ADR-06 Q1 without LLM, questions never cite the body.** Options: (a) LLM writes all questions after analysis; (b) fixed free-recall Q1 then LLM questions aimed at scenes; (c) reveal body first then ask. Decision: (b). Consequences: 30 s budget met in about 3 s; answers are not led; the reveal stays in the Reelview.

**ADR-07 Orchestration and state.** Options: plain Python functions, LangGraph with SqliteSaver, a hosted workflow service. Decision: LangGraph (Python, `langgraph>=1.2`) with `SqliteSaver`, because `interrupt()` and `Command(resume=...)` match the Introspect's pause-and-resume shape and the course proposal named LangGraph. Consequences: one more SQLite file holding personal answers; included in deletion.

**ADR-08 Cassette 0.3 additive.** Decision: extend, do not rename 0.2 fields. Consequences: existing tests and clients keep working.

---

## 8. Open items and risks

- The View formula internals (how relations are ranked, how "a new dimension" is chosen) belong to the research scientist; section 1.4 fixes only the shape of `relations[]`. If the formula needs fields not listed, add them to the Writer input, not to the Writer's job.
- The README and the `add_reactions` docstring describe reactions with the word the brief bans; change the wording (not the API).
- Rock On covers film 46:13 to 1:39:48 only; the Reel should show the unplayed part greyed, not as "quiet".
- Rock On sync uncertainty is 0 to 37 s; the Attributor must carry `sync_uncertainty_s` and refuse at-beat claims tighter than that (C3 and the timing relation).
- Still-and-absorbed vs still-and-dozing look the same in the body; only words separate them. The Writer must not call stillness "held" without words or a watch HR dip.
- Gemini 3.1 Pro is a preview model; pin the fallback.
