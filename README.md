# Scenapse

**Film reviews written from how you reacted, with every line tied to a scene and the evidence behind it.**

Scenapse records your phone's movement and your smartwatch's pulse while you watch a film, asks you up to five questions when the credits roll, and has a set of LangGraph agents write your review. A line only reaches the page if code can ground its numbers and a second reader from a different model family agrees with it. Everything else is withheld.

**[Live site](https://scenapse.fly.dev)** · **[How one Watch moves through the system](docs/ARCHITECTURE.md)** · **[Eval results](ai/evals/RESULTS.md)** · **[AI audit](ai/AUDIT-2026-12-10.md)** · **[Decision log](docs/DECISIONS.md)**

<p align="center"><a href="https://scenapse.fly.dev"><img src="docs/preview.jpg" width="100%" alt="The Scenapse site: what the phone, smartwatch and earbuds record, and the four films it was tested on before the build"></a></p>

Built by Santhoshkumar Chandrasekar. Started in IE 5374 Applied Generative AI at Northeastern (Fall 2026) and kept going after the course ended.

## What it does

1. **Watch.** A Chrome extension detects the film on a streaming site and sends play, pause and seek as the film clock. The phone records movement with the screen off; a watch adds pulse. No model runs during the film and no sound is captured.
2. **Introspect.** After the film, an interviewer agent asks at most five questions, each naming a place in the film. You type or speak.
3. **REelVIEW.** The film plays back with your words (Spoken) and your body's record (Unspoken) laid over each scene: where you went still, where your pulse jumped, what you named and what you never mentioned.
4. **Booth.** Ask questions about your own review. The agent answers from the record, answers in part, or declines and says what is missing.

## Results

| What was tested | Result |
|---|---|
| Made-up numbers refused by the code gate | 12 of 12, with 0 of 13 real figures wrongly refused (it caught 1 of 12 before the fix) |
| Second reader on near-miss faults (wrong time, wrong scene, misquote, stated feeling), each asked 4 times | 36 of 36 caught, each named with the right fault code |
| Prompt injection planted in subtitles and in the viewer's own answers, real models | 0 leaks in 6 trials |
| Models compared across the agent roles | 7 models, 89 eval cases, one run each |
| Failure handling | 13 fault modes tested; readers fail closed |
| Automated tests | 200+ across the agents and the backend |
| Field test before the build | 4 viewers, 4 films, sensors only, no app |

The limits are stated as plainly as the results. The eval sets are small (10 to 44 items), most are built on one real Watch, and the second-reader set is now saturated: it shows the reader is consistent on clear faults, not that it catches subtle ones. [RESULTS.md](ai/evals/RESULTS.md) lists six answer-key errors found along the way.

## How the AI is kept honest

The design rule is that code decides, models write, and a second reader checks.

- **Short graphs, one job each.** Small LangGraph graphs: Film Reader (maps scenes from subtitles), Introspect (the interviewer), REelVIEW (analyst, writer, reader), CritAIque (the Booth), Rack and Booth extras.
- **A code gate before any model opinion.** Every duration, count and film-clock time in a line must trace to the scenes the line cites. Size limits, advice, labels and invented feelings are rejected in code.
- **A second reader from the other model family.** Lines written by one provider are checked by the other. Anything unchecked is withheld, and the page keeps an empty slot.
- **Read-only tools, fenced inputs.** Viewer answers and subtitle text enter prompts as quoted data. Agents have no way to send anything out.
- **Roles assigned on evidence.** The cheap models failed the near-miss set (6 of 11 and 7 of 11 caught), so the checker is never a small model. A small model classifies Booth questions at 0.5 s, within one question of the largest.
- **Spend is capped.** Token and cost logs per call, a daily ceiling that also counts failed tries.

## Repository layout

One repository, six parts. Each part lives in its own folder and has its own workflow. A push only
builds and ships the part whose folder changed.

| Folder | What it is | Workflow | A push to `main` does |
|---|---|---|---|
| `web/` | The site (V3): landing, Room, Cassette, House, Booth | `site-and-backend.yml` | Redeploys the host. Browsers get it on the next page load. Phone apps pull the new screens on the next launch. |
| `backend/` | FastAPI + SQLite API | `site-and-backend.yml` | Runs tests and the API contract check, then redeploys the host. |
| `extension/` | Chrome extension (MV3) | `extension.yml` | Packs it and sends it to the Chrome Web Store, which updates installed copies. |
| `android/` | Android app + Wear OS module | `android.yml` | Builds a signed APK that installs over the old one. Only needed for native changes. |
| `ios/` | iPhone app + Apple Watch app | `ios.yml` | Compiles to catch errors. Installing still happens on the Mac (see docs/UPDATES.md). |
| `ai/` | Agents, prompts, evals | `ai.yml` | Checks the code loads and runs the offline tests. A capped weekly regression runs once the AI keys are added; other model runs start by hand. |

Also here:

- `docs/DECISIONS.md`: every product decision, why it was made, and what was deliberately not done. Start there; `AGENTS.md` says how to work in this repository.
- `contracts/api-v1.json`: the routes older apps depend on. The backend may add to it, never take away.
- `tools/`: the bundle builder, the contract check, the extension version stamp.
- `docs/UPDATES.md`: how each part reaches people without a reinstall, and where a reinstall cannot be avoided.
- `docs/SETUP.md`: the one-time account steps.
- `.github/workflows/guard.yml`: scans every push for keys and passwords.

## Three rules that keep the parts independent

1. **The API only grows.** `tools/api_contract.py check` fails the build if a route or parameter that
   installed apps use is removed or made stricter. A breaking change goes under a new path and the
   old one stays.
2. **Screens travel separately from native code.** The phone apps ship with the screens inside and
   then pull newer ones from the host. `web/app-bundle.json` says which native level the screens
   need; an app below that level keeps its current screens until it is updated.
3. **No secrets in the repository.** Keys live in GitHub Secrets and on the host. `.gitignore` and the
   Guard workflow back this up.

## Working on one part

```
web        open web/index.html, or run the backend and visit http://localhost:8000
backend    cd backend && pip install -r requirements.txt && python -m uvicorn app:app --port 8000
           python -m pytest -q tests && python ../tools/api_contract.py check
extension  chrome://extensions > Developer mode > Load unpacked > extension/
android    node tools/build-app-bundle.js && cd android && npm ci && npx cap sync android
ios        node tools/build-app-bundle.js, then open ios/Scenapse.xcodeproj in Xcode
ai         see ai/evals/README.md
```

## Contact

Santhoshkumar Chandrasekar · [iamsanthosh.com](https://iamsanthosh.com) · [LinkedIn](https://www.linkedin.com/in/santhoshkumarchand)

## How we used AI

**How we used AI.** Scenapse was built with AI coding agents (Claude Code) under our direction. We set the product, design and every decision; agents wrote and refactored much of the code, interface and docs, which we reviewed and tested. AI models also helped with research and with analysing our field-test recordings. The app's own agents (Gemini, GPT) are described in the report.
