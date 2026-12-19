# Architecture

One page: what runs where, how one Watch moves through the system, and where each part's detail lives. Decisions behind each piece are in [DECISIONS](DECISIONS.md).

## The parts

| Part | Folder | Runs on | What it does |
|---|---|---|---|
| Website (V3) | `web/` | Served by the backend at scenapse.fly.dev | Landing, Room, House and Booth, Cassette, `/tests`. The same screens run inside both phone apps. `shared/live.js` swaps samples for live data once signed in. |
| Backend | `backend/` | One FastAPI app on one Fly.io machine (256 MB, 512 MB swap, region ewr) | Accounts, Watches, the film clock, recording uploads, Splices, history import, downloads, problem reports. One SQLite file on a 3 GB volume at `/data`. |
| AI core | `ai/agents/`, `backend/ai_*.py` | A worker process on the same machine, started on demand, exits after 10 idle minutes | Short LangGraph graphs: REelVIEW, Introspect, CritAIque, Rack, Film Reader, Booth extras. Gemini and GPT only ([AI-11](decisions/AI.md)). |
| Extension | `extension/` | Chrome (MV3) | Detects a film on enabled streaming sites, holds it while the Watch arms, sends play, pause, seek and end as the film clock. |
| Android | `android/` | Capacitor shell, native foreground recorder, Wear OS module | Records with the screen off; runs the web screens; pulls new screens without a reinstall. |
| iPhone | `ios/` | SwiftUI shell with a web view, Apple Watch app | Same web screens through a small shim that mirrors the Android recorder API. |
| Web recorder | `web/` (`/record`) | Any phone browser | Fallback for iPhones without the app. Stops when the screen turns off. |
| Contracts | `contracts/` | CI | Recorded API routes, native methods and database shape that installed apps rely on. |
| Tools | `tools/` | CI and the laptop | Preflight, app bundle builder, contract checks, smoke tests, extension stamp, versions. |

## One Watch, end to end

1. **Before.** Ready to WIRE shows which gadgets are on. When a film starts on an enabled site, the extension holds it and asks to WIRE up ([EXT-02](decisions/EXT.md)). The phone goes in a front pocket; a double tap starts it ([REC-05](decisions/REC.md)).
2. **Start.** The Film Reader fetches the film's subtitles and catalogue entry and maps scenes and arcs ([AI-19](decisions/AI.md)). This reads film data only.
3. **During.** The extension sends the film clock ([BE-04](decisions/BE.md)). The phone records movement in 30-second chunks with a clock offset; a smartwatch adds pulse. Everything live is plain code; no model runs ([AI-13](decisions/AI.md)) and no sound is captured ([BE-07](decisions/BE.md)).
4. **After.** The Introspect asks at most five questions, each naming a place in the film; the viewer types or speaks ([AI-16](decisions/AI.md)).
5. **REelVIEW.** The worker builds the Reel in code and writes the Views with a writer and a second reader from a different model family. Anything unchecked is withheld ([AI-14](decisions/AI.md), [AI-15](decisions/AI.md)).
6. **Alert.** If the viewer opted in, one local notification when it is ready ([REC-09](decisions/REC.md)).
7. **Together.** In a Splice each friend keeps their own phone and cassette. SpliceCast is the group Introspect; Syncs and Asyncs come from comparing bodies on the shared film clock ([CPT-14](decisions/CPT.md), [CPT-15](decisions/CPT.md)).

## How changes reach people

- Website and backend: a merge to `main` deploys through `site-and-backend.yml`. The pipeline honours `DEPLOY_FREEZE`, waits for live Watches to finish, deploys one machine, runs preflight and rolls back if it fails ([OPS-07](decisions/OPS.md)).
- Phone app screens: every deploy publishes a screens bundle at `/app-bundle/<platform>/`; apps download only changed files, check each sha256 and switch on the next launch ([UPDATES](UPDATES.md)).
- Extension, native apps: see [UPDATES](UPDATES.md) and [LCH](decisions/LCH.md).
- What each number means: [VERSIONS](VERSIONS.md). What shipped when: [CHANGELOG](CHANGELOG.md).

## Safety nets

Daily volume snapshots kept 14 days; `tools/backup.ps1` copies the database to the laptop. `/api/health/deep` answers 503 when the database, disk or site is unusable, and an uptime monitor watches it. Problem reports from devices go to `/api/problems`. The Guard workflow scans every push for keys. Full list: [SAFEGUARDS](SAFEGUARDS.md). When something breaks: [RUNBOOK](RUNBOOK.md).

## Where the detail lives

| Topic | File |
|---|---|
| AI routes, waiting rules, alerts | `backend/AI.md` |
| AI design history and the agent graphs | `ai/Scenapse-AI-Core-Design.md`, `ai/Scenapse-Agent-Architecture.md`, `ai/architecture.md` |
| AI audits and risks | `ai/AUDIT-2026-12-10.md`, `ai/audit-2.md`, `ai/premortem.md` |
| Backend routes and settings | `backend/README.md` |
| Agent API | `ai/agents/API.md` |
| Evals | `ai/evals/README.md` |
