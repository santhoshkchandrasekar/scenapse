# Version ledger

Every release on main, with the version of each part as it was in that commit. Rebuilt from git and GitHub by
`python3 tools/versions.py history main --github` (Dec 19 2026), never typed from memory. How to read it is in
`docs/VERSIONS.md` (section "Past releases"). Rows run from the first commit on Dec 7 to the latest merge.

- **Product** is empty until the `VERSION` file exists (it starts at 1.0 with the version line change).
- **Site seq** is empty before PR 4: `index.html` had no seq meta yet.
- **Deploy** is the result of the CI deploy job for that commit. Dec 7 "success" = the job ran but had no Fly token,
  so nothing was deployed. "skipped" = a test failed first. "failure" on PRs 4 and 6 to 9 = Fly refused the token;
  those builds went live by hand from the laptop. From PR 10 on, "success" = deployed and passed the live check.
- **Merged** is US Eastern, like the rest of the docs. Commits made in the cloud carry UTC and laptop ones
  Eastern; the tool converts both.
- The full list of what Fly actually ran, including deploys by hand, is `fly releases -a scenapse` on the laptop.

| Merged (US Eastern) | PR | Commit | Product | Site seq | Extension | iOS build | ai | Deploy | Title |
|---|---|---|---|---|---|---|---|---|---|
| 2026-12-07 15:35 |  | 9295b48 |  |  | 0.3.1 | 1 | 19f0b031 | none | Scenapse monorepo: six parts, one workflow each, live web updates for the phone apps |
| 2026-12-07 15:36 |  | f49ad8c |  |  | 0.3.1 | 1 | 19f0b031 | success | Hosting files at the root: Dockerfile, fly.toml, start.sh |
| 2026-12-07 15:49 |  | fed0194 |  |  | 0.3.1 | 1 | 19f0b031 | none | Guard: scan the whole history |
| 2026-12-07 15:59 |  | 310d683 |  |  | 0.3.1 | 1 | 19f0b031 | none | Android workflow: use the runner's own SDK |
| 2026-12-07 16:44 |  | 4079d49 |  |  | 0.3.1 | 1 | 19f0b031 | success | Workflows: Node 24, double-tap test and site smoke test |
| 2026-12-07 16:52 |  | e2108f4 |  |  | 0.3.1 | 1 | 19f0b031 | none | Android: enable resValues for the update host string |
| 2026-12-07 19:52 | 1 | 3c3c522 |  |  | **0.3.2** | 1 | 19f0b031 | success | Welcome screen, download pages, recorder hardening, live host |
| 2026-12-07 20:00 | 2 | d71bd5e |  |  | 0.3.2 | 1 | **6a71fb98** | success | AI backend, agents and safeguards |
| 2026-12-08 01:29 | 3 | 566a348 |  |  | **0.3.5** | 1 | **3974e7fe** | skipped | Level with the live site, QA regression tests |
| 2026-12-08 05:41 | 4 | 1b2a5b9 |  | **99** | **0.3.8** | 1 | **53a8ed66** | failure | Account and privacy pages, consent, alerts, AI limits, site seq 93 (check: title says seq 93, index.html has 99) |
| 2026-12-08 06:47 | 5 | 8cf50bf |  | **100** | **0.3.9** | 1 | 53a8ed66 | skipped | Site seq 100: closing films section; extension 0.3.9 |
| 2026-12-08 10:38 | 6 | 3dee965 |  | **101** | 0.3.9 | 1 | 53a8ed66 | failure | Site seq 101: closing section phone fixes; AI reader test accepts the in-between state |
| 2026-12-08 12:03 | 7 | 13f6c8d |  | **104** | 0.3.9 | 1 | **33af0c37** | failure | Site seq 104: The Conjuring sample, closing section fixes; AI Core cassette gate |
| 2026-12-08 12:40 | 8 | 3ba63f7 |  | **105** | 0.3.9 | 1 | 33af0c37 | failure | Site seq 105: closing films sound |
| 2026-12-08 13:21 | 9 | 27e15c7 |  | **106** | 0.3.9 | 1 | 33af0c37 | failure | Site seq 106: phone tab swipe no longer moves the page |
| 2026-12-08 13:45 | 10 | 9db9c7e |  | 106 | 0.3.9 | 1 | 33af0c37 | success | Deploy job: pin flyctl and check the Fly token before deploying |
| 2026-12-08 14:20 | 11 | 2fff09c |  | **108** | 0.3.9 | 1 | 33af0c37 | success | Site seq 108: phone closing films layout |
| 2026-12-08 15:48 | 12 | c2b1130 |  | **110** | 0.3.9 | 1 | 33af0c37 | success | Site seq 110: desktop wire background with grain, Introspect sample answer |
| 2026-12-08 23:14 | 13 | 8ed579b |  | 110 | **0.3.11** | 1 | 33af0c37 | success | Extension 0.3.11, Watch rename route, quieter error reports |
| 2026-12-08 23:43 | 14 | a1bff0b |  | **115** | **0.3.12** | 1 | 33af0c37 | success | Site seq 115: Sneak Peek, own data for signed-in viewers, Profile; extension 0.3.12 |
| 2026-12-09 00:11 | 15 | 8ec155b |  | **117** | **0.3.13** | 1 | 33af0c37 | success | Extension 0.3.13 and site seq 117: cleaner film names; Report a bug stays away during the openings |
| 2026-12-09 09:02 | 16 | 9c42715 |  | **120** | 0.3.13 | 1 | 33af0c37 | success | Site seq 120 |
| 2026-12-09 09:31 | 17 | 4690543 |  | **122** | 0.3.13 | 1 | 33af0c37 | success | Film history import (site seq 122) |
| 2026-12-10 07:44 | 18 | 6ca5335 |  | 122 | 0.3.13 | 1 | **59e6f235** | success | AI audit fixes and offline agent tests in CI |
| 2026-12-10 10:14 | 19 | 23c6d4b |  | **127** | 0.3.13 | 1 | 59e6f235 | success | Site seqs 123 to 127 and clean page addresses |
| 2026-12-10 22:45 | 20 | 46f6638 |  | **128** | 0.3.13 | 1 | 59e6f235 | success | Site seq 128: one tester's data removed |
| 2026-12-10 23:23 | 21 | 62c3072 |  | 128 | 0.3.13 | **2026121006** | 59e6f235 | success | Apps: Update available, faster page updates on Android, one iPhone project with live updates |
| 2026-12-11 12:49 | 22 | b61def8 |  | **129** | 0.3.13 | 2026121006 | 59e6f235 | success | Site seq 129 and a temporary iPhone live update check |
| 2026-12-11 13:23 | 23 | 93d79a4 |  | **131** | 0.3.13 | 2026121006 | 59e6f235 | success | Site seq 131: Profile colours, Open Scenapse on the web as a filled key |
| 2026-12-11 23:17 | 24 | 4784e3f |  | **132** | **0.3.15** | 2026121006 | 59e6f235 | success | Extension 0.3.15 with the app icon, site seq 132: the end key opens the real Watch |
| 2026-12-11 23:34 | 25 | 343acb7 |  | 132 | 0.3.15 | 2026121006 | **6b19c515** | success | Android screens, ReelView fix, README note on how we used AI |
| 2026-12-12 19:02 | 26 | 915ecb4 |  | **136** | **0.3.17** | 2026121006 | 6b19c515 | success | Site seq 136, extension 0.3.17 with cassette icons, delete and leave routes |
| 2026-12-19 00:08 | 27 | bce927a |  | 136 | 0.3.17 | 2026121006 | 6b19c515 | success | New cassette touch icon |
| 2026-12-19 00:21 | 28 | 51e57b0 |  | 136 | 0.3.17 | 2026121006 | 6b19c515 | success | Android: keep the saved Rack on a cold start |
| 2026-12-19 00:33 | 29 | dc656f2 |  | 136 | **0.3.18** | 2026121006 | 6b19c515 | success | Extension 0.3.18: only the sites you switched on |
| 2026-12-19 00:45 | 30 | 2fe734b | **1.0** | **137** | **0.3.19** | 2026121006 | 6b19c515 | success | Site seq 137 and a version line on every surface |
| 2026-12-19 00:56 | 31 | e3e3844 | 1.0 | **138** | 0.3.19 | 2026121006 | 6b19c515 | success | Site seq 138: no more "Set up to WIRE" flash on a cold start |
| 2026-12-19 01:08 | 32 | 0f5c85d | 1.0 | 138 | **0.3.20** | 2026121006 | 6b19c515 | success | Bug sweep: cold starts and account state, extension 0.3.20 |
| 2026-12-19 01:18 | 33 | 667bf22 | 1.0 | **139** | 0.3.20 | 2026121006 | 6b19c515 | success | Site seq 139: one account's things never show for another |
| 2026-12-19 01:31 | 34 | abf285f | 1.0 | 139 | **0.3.21** | 2026121006 | 6b19c515 | success | Versions audit, extension 0.3.21 |
| 2026-12-19 01:43 | 35 | 4957d27 | 1.0 | 139 | 0.3.21 | 2026121006 | 6b19c515 | none | Docs: the decision map |
| 2026-12-19 01:54 | 36 | be9a4a4 | 1.0 | 139 | 0.3.21 | 2026121006 | **a3ab6a2f** | success | MLOps: provenance, traces and a weekly regression for the AI |
| 2026-12-19 02:16 | 37 | fc46f2c | 1.0 | 139 | 0.3.21 | 2026121006 | a3ab6a2f | none | AI docs: say the viewer instead of a name |
| 2026-12-19 02:26 | 38 | a0d796b | 1.0 | 139 | 0.3.21 | 2026121006 | a3ab6a2f | success | Film finder: try a dash in a title as a colon |
| 2026-12-19 10:29 | 39 | 3ae4d3b | 1.0 | **140** | **0.3.22** | 2026121006 | a3ab6a2f | success | Site seq 140, extension 0.3.22: the gadget you are on comes first |
| 2026-12-19 10:54 | 40 | 79f43bd | 1.0 | **141** | 0.3.22 | 2026121006 | a3ab6a2f | success | Site seq 141: film posters and their colours |
| 2026-12-19 11:51 | 41 | 62e8308 | 1.0 | 141 | 0.3.22 | 2026121006 | a3ab6a2f | success | Fix the AI job queue test that failed at random |

Bold = changed in that merge. Rebuilt from git by `python3 tools/versions.py history --github`.
