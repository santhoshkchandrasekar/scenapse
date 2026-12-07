# Scenapse AI evals

Tests for the four model roles, built on the one real Watch we have (Rock On!!, 25 Nov 2026, 24 scenes, one viewer).

- `data/rockon_watch.json`: the Watch as the engines would hand it over (scenes with a label and a mid-sentence ref, body record, seat-shift events, the viewer's words as relayed).
- `tasks/`: writer (10 cases), checker (40 lines, 20 good and 20 with one planted error), checker_hard (20 near misses, added after the pilot; not yet run), interviewer (5 turns), critaique (14 questions, 6 that must be declined). Built by `build_sets.py`.
- `prompts/`: the role prompts under test.
- `run.py <label> <provider> <model_id> [tasks]`: generates outputs through the Claude, Gemini or OpenAI API. Needs ANTHROPIC_API_KEY, GEMINI_API_KEY, OPENAI_API_KEY in the environment. Records latency and tokens per case.
- `grade.py <label> ...`: code grading only (traceable numbers, size limits, proof ids, labels, advice, norms, feeling words, correct declines, Checker catch and false-reject rates).
- `runs/`: outputs and grades. `RESULTS.md`: what the runs showed.

Not yet covered: Film Reader (needs the subtitle file saved to disk), blind ranking of voice by a person, tool-calling in the Booth, Splice and World lines (no real data), latency and cost (need the APIs).
