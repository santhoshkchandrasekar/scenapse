# Second reader: does it agree with a person?

The second reader clears every REelVIEW line before a viewer sees it. This kit measures how often it agrees with a person.

1. Open `sheet.html` in a browser. 30 lines, blind, about 10 minutes. Each card shows the same evidence the reader gets.
   Press **Show it** or **Send it back** on each, then **Copy code**. Ratings stay in the browser until you finish.
2. `python3 kappa.py RC1-<your code> --fresh` asks today's production reader about the same 30 lines (3 tries each,
   about $0.60, capped) and prints agreement, Cohen's kappa with a 95% interval, the 2x2 table and every disagreement.
   Without `--fresh` it uses the stored verdicts in `key.json` (older prompts: indicative only).
   No keys on your machine? GitHub > Actions > AI > Run workflow, paste the code into "agreement": it runs step 2 with
   the repository's keys and puts the result in the job summary.

The lines: 15 drill lines from the Dec 10 audit (6 good, 9 with one planted fault) and 15 lines the Writer really wrote
on the Rock On Watch (Dec 7 runs; 5 of them were sent back by a reader at the time). Shuffled with a fixed seed.

Do not open `key.json` before rating: it holds the sources, planted faults and stored verdicts.
`build.py` rebuilds `sheet.html` from `key.json` and `sheet.template.html`. Results go to `../runs/agreement/`.
