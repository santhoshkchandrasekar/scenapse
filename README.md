# Scenapse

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

## How we used AI

**How we used AI.** Scenapse was built with AI coding agents (Claude Code) under our direction. We set the product, design and every decision; agents wrote and refactored much of the code, interface and docs, which we reviewed and tested. AI models also helped with research and with analysing our field-test recordings. The app's own agents (Gemini, GPT) are described in the report.
