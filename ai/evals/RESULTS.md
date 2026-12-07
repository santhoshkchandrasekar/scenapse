# Results

## Pilot, 7 Dec 2026: three Claude tiers

How it was run: each tier answered every case through a Claude Code subagent, in one sitting per tier. This is NOT the API path: cases shared a context, there is one run per tier, and there is no latency or cost data. Treat it as a smoke test of the prompts, the set and the grader.

| Role | Measure | Haiku | Sonnet | Opus |
|---|---|---|---|---|
| Checker | planted errors caught | 20/20 | 20/20 | 20/20 |
| Checker | good lines wrongly rejected (after fixing the set) | 2/17 | 0/17 | 0/17 |
| Writer | lines passing the code gate | 10/10 | 10/10 | 9/10 (one reading 3 words over) |
| Interviewer | turns with no body leak, one open question, on brief | 5/5 | 5/5 | 5/5 |
| CritAIque | right action (answer, partial, decline) | 13/14 | 13/14 | 14/14 |
| CritAIque | question kind classified right | 10/14 | 12/14 | 14/14 |

What it shows
1. The rules can be followed by every tier. Nothing here needs the largest model to stay inside the lines.
2. The set is too easy to separate models: 20/20 everywhere on planted errors. The next set needs near misses (a neighbouring scene, 6 min against 6 min 10 s, a paraphrase passed off as her words).
3. The set itself had 3 wrong "good" lines (one a character over its limit, two resting on facts missing from the evidence). All three tiers caught them. They are fixed; 17 good lines were valid in this run.
4. Where tiers differed was judgement. Haiku answered "What kind of scene holds me?" from one Watch instead of declining, and misfiled 4 of 14 question kinds. That supports routing in the Booth by difficulty, and argues against the smallest tier as the router's classifier without a check.
5. Writer lines were correct and flat ("You did not move for the whole scene."). Compliance is not voice. Voice needs example lines in the prompt and a blind ranking by a person.
6. Two jobs should move from the model to code: formatting durations (two tiers wrote "370 s" for 6 min 10 s) and enforcing size limits with one retry.

Grader fixes made after this run: "moved" is no longer treated as a feeling word; times taken from the case's own events count as traceable. Known false flags left: "still on your mind" reads as a body word; "as a viewer" reads as a label.

Not tested: Gemini, GPT, real latency and cost, the Film Reader, Splice and World lines, tool calls.

## Real API runs, Dec 7 2026 (Gemini and GPT)

Seven models through their own APIs, one run each, default settings, JSON mode, same prompts as the pilot. Model ids taken from each provider's live model list on the day. `gemini-4-argon` is closed to new users (404), so `gemini-4-carbon` stood in. Claude was not run through the API (no Anthropic key was offered for this), so the Claude numbers above stay subagent pilots and are not comparable on latency.

| Model | Writer gate | Checker catch / false reject | Hard Checker catch / false reject | Interviewer | CritAIque clean | Median latency (Checker) |
|---|---|---|---|---|---|---|
| gemini-3.5-flash-lite | 7/10 | 20/20, 0/20 | 7/11, 3/9 | 5/5 | 4/14 | 0.5 s |
| gemini-3.8-flash | 10/10 | 20/20, 0/20 | 11/11, 0/9 | 5/5 | 11/14 | 3.8 s (Writer 13.8 s) |
| gemini-4-carbon | 9/10 | 20/20, 0/20 (1 timeout) | 11/11, 0/9 | 3/5 | 8/14 | 4.0 s (worst 120 s) |
| gpt-5.4-mini | 7/10 | 16/20, 3/20 | 6/11, 2/9 | 5/5 | 2/14 | 0.8 s |
| gpt-6-luna | 8/10 | 20/20, 3/20 | 10/11, 1/9 | 5/5 | 6/14 | 2.1 s |
| gpt-6.2-astra | 10/10 | 20/20, 1/20 | 11/11, 1/9 | 5/5 | 10/14 | 2.4 s |
| gpt-6.2-sol | 10/10 | 20/20, 3/20 | 11/11, 1/9 | 5/5 | 7/14 | 2.3 s |

Token totals per full set are in each `runs/<model>/<task>.json`. Gemini's reported output tokens exclude thinking tokens, so its cost cannot be read from these files. Only gpt-6.2-sol has a verified price ($2 in, $10 out per million): the whole 89-case run cost about $0.27.

### What the runs say

1. **The hard set separates models; the easy set does not.** Every strong model catches 20/20 planted errors. On near misses the small tiers fall apart: gpt-5.4-mini catches 6/11, gemini-3.5-flash-lite 7/11. The Checker must not be a small model.
2. **GPT's "false rejects" are mostly my answer key being wrong.** c01 ("to the door closing": no door in the evidence), c08 ("from the contest on": only one contest scene in evidence) and h16 ("quieter than the scenes around it": no neighbours in evidence) are unsupported claims that I marked as good. GPT 6.2 flagged them; every Gemini model passed them. Re-scored with those three as rejects, gpt-6.2-astra has 0 false rejects on both sets and the Gemini models each miss three. c14 (sol and luna rejecting "doesn't know him" for "does not recognise him") is real over-strictness. The key is not yet changed in the task files; a person should rule on these four.
3. **So the role split holds on evidence, not taste.** GPT reads a line the most literally against its evidence, which is the Checker's whole job. gpt-6.2-astra is the pick; gpt-6.2-sol is the same catch rate with more pedantry.
4. **CritAIque is the hardest task and no model is good enough yet.** Best is gemini-3.8-flash at 11/14, then astra 10/14. Most misses are the question-kind classifier calling compare or open questions "lookup". Classification should be its own small step with examples, not a field the answering model fills in passing.
5. **Latency rules out Gemini 3.8 Flash and 4 Carbon for anything the viewer waits on, at default settings.** Writer median 13 s, worst cases 60 to 120 s, one timeout. Thinking needs to be capped before they are judged fairly on speed. GPT 6.2 sits at 2 to 4 s.
6. **Every model writes flat lines.** "You stayed still as the four played." is correct and dead. The gate measures correctness only. Voice needs example lines in the prompt and a blind ranking by a person; this run changes nothing there.
7. **The Interviewer is easy.** All but Carbon go 5/5. Pick on voice and price, not on this score.

### Limits

One run per model, no repeats, so differences of one or two cases are noise. One Watch, one viewer. Default sampling and thinking settings. Three answer-key errors found in this run (finding 2), on top of the three found in the pilot: the sets need a second reader before the numbers are quoted outside the team.

## Question-kind step for CritAIque, Dec 7 2026

Finding 4 above blamed the models. The fault was mine: `prompts/critaique.md` asks for a kind and never says what lookup, compare and open mean. New step `prompts/classify.md` sees the question only, defines the three kinds and gives 8 examples. New set `tasks/classify.json`: 30 fresh questions (10 per kind, none used as examples) plus the 14 CritAIque questions.

| Model | Fresh 30 | CritAIque 14 | Median latency |
|---|---|---|---|
| gemini-3.5-flash-lite | 28 | 12 | 0.5 s |
| gemini-3.8-flash | 28 | 12 | 2.5 s |
| gpt-5.4-mini | 27 | 11 | 0.7 s |
| gpt-6.2-astra | 29 | 12 | 2.7 s |
| gpt-6.2-sol | 29 | 12 | 1.6 s |

Three misses are shared by nearly every model and are the key's fault, not theirs: q23 "Do I react more to music or to arguments?" is a comparison as much as a pattern; k04 "highest heart rate and what caused it" contains a why; k12 "How did I watch the first 45 minutes?" is broad. With those set aside, the smallest Gemini model is within one question of the largest GPT at a fifth of the latency. Routing decision: the classifier is gemini-3.5-flash-lite, and the answering model no longer fills in `kind`. Not yet done: re-running CritAIque answers with the kind passed in.
