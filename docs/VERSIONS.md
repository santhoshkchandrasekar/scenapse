# Versions

Scenapse is four things shipped separately: the **website** (which is also the screens inside both phone apps),
the **browser extension**, the **phone apps** (Android, iPhone) and the **watch apps** (Wear OS, Apple Watch).
Each changes on its own day. This page says what every number means, where it comes from, how to read one in a
bug report, and how we know which builds made a recording. Nobody types a version twice: every number is read
from one file or one CI run.

## What people see

The way most apps do it: one plain "Version" line, and smaller details under it for the team.

| Where | Big line | Small line under it |
|---|---|---|
| Website, Profile sheet (bottom) | `Version 1.0` | `Site 139 · 915ecb4` |
| Android app, Profile sheet | `Version 1.0 (2026121306)` | `Site 139` |
| iPhone app, Profile sheet | `Version 1.0 (2026121306)` | `Site 139` |
| Extension popup, under the links | `Version 0.3.21` | `Scenapse 1.0 · site 139` (same row) |
| Wear OS and Apple Watch, idle screen | `v1.0 (2026121306)` (small, hidden while recording) | |

The big line is that thing's own version, the number a support person asks for. The small line is for us: which
website build the screens come from, and on the web the code commit.

When the server gives out a newer extension than the one installed, the popup's small line becomes a link:
`Version 0.3.21  Update to 0.3.22`. It opens the download page. Extensions loaded from a zip never update
themselves, so without this link nobody would know they run an old one.

## What the team sees (bug and problem reports)

Every bug report (`POST /api/feedback`, field `version`) and every automatic problem report
(`POST /api/problems`, column `problems.version`) carries one full line with everything in it:

```
Scenapse 1.0 · site 139 · app 1.0 (2026121306) | app 1.0 (2026121306), screens 1797120146
└─ product ─┘  └ site ┘   └───── device ─────┘   └──── extra from the phone shell ─────┘
```

How to read it:

- **Scenapse 1.0**: the product release. Moves rarely, by hand.
- **site 139**: the website build (the "seq"). Inside the apps this is the build of the screens the phone actually ran,
  which can differ from the live site if the phone has not pulled the latest screens yet.
- **app 1.0 (2026121306)** or **ext 0.3.21**: the build on that device. Missing on the plain website.
- After `|` (apps only): the same app build as the shell sees it, and the screens bundle stamp. The stamp is the
  time of the git commit the bundle was built from, so it points at one row of the ledger.

Worked example. A report says `Scenapse 1.0 · site 137 · app 1.0 (2026121306)` while the live site is 139:
that phone is two screen builds behind, so first check whether the bug was already fixed in 138 or 139.
The same error with `site 139` means the bug is still live.

Same error, new version, new row: problems are grouped by error *and* version, so after a release you can see at
a glance whether an old error came back.

## Which builds made a recording

Every device that records says what it runs in the ping it already sends every few seconds
(`POST /api/devices/ping`, field `version`): the Android and iPhone apps (`app 1.0 (2026121306)`), the extension
(`ext 0.3.21`) and the website recorder (`web recorder`, which the server writes down as its own build). The
Android app also passes on the Wear OS watch app it hears (`watch 1.0 (2026121306)`, field `watch_version`): the
watch adds its version to the pulse it sends the phone every 10 seconds. The iPhone app does the same for the
Apple Watch app, from builds after 2026-12-22.

The server keeps two small tables:

- `watch_versions`: for each Watch, every device build that took part, with when it was first and last heard.
  So "this recording looks wrong" can always be traced to the exact app, watch, extension and site builds,
  even after a fix ships. It goes with the Watch: deleted with it, and in the viewer's data export.
- `device_versions`: which build each sign-in last ran. Deleted with the account.

`GET /api/ops/versions` (team only, `Authorization: Bearer <SCENAPSE_OPS_TOKEN>`; answers 404 when the server has
no ops token) shows both: how many sign-ins run each build over the last 30 days (`?days=` up to 120), and the
builds behind each recent Watch. Older apps that send no version simply do not appear.

## Glossary

- **Seq**: the website build number. The UI lead raises it with every handed-over change (seq 138, seq 139).
- **Version name**: the number a person reads (`1.0 (2026121306)`). **Version code** / **build number**: the whole
  number a phone compares to know which build is newer (`2026121306` on both Android and iPhone).
- **Live update / screens bundle**: the apps download new website screens without a reinstall; the bundle stamp
  says which download is running.
- **Commit**: the 7-character id of the code in git that is running on the server.
- **ai fingerprint**: an 8-character id of the exact agents and prompts. It changes when any prompt or agent file
  changes, so a REelVIEW line can be traced to the prompts that wrote it.
- **Ledger**: `docs/VERSION-LEDGER.md`, every release on main with the version of each part, rebuilt from git.

## The numbers

| Part | Source of truth | Who raises it | Example |
|---|---|---|---|
| product | `VERSION` at the repository root | a person, for a release people should notice | `1.0` |
| site | `<meta name="scenapse-build" content="V3 seq N">` in `web/index.html` | the UI lead, with every handed-over seq | `139` |
| ext | `extension/manifest.json` `version` | whoever changes the extension (CI fails a change without a raise) | `0.3.21` |
| android | code `yyyymmddHH` UTC at build time, never below the last release or 2026121006; name `<product> (<code>)`; phone and Wear OS alike | Android workflow, or `versions.py android-env` before a laptop build | `1.0 (2026121306)` |
| ios | `MARKETING_VERSION` = product, `CURRENT_PROJECT_VERSION` = `yyyymmddHH` UTC, never below the committed one; iPhone and Apple Watch alike | iOS workflow, or `versions.py ios-stamp` before an Xcode build | `1.0 (2026121306)` |
| commit | short git commit | the CI deploy (`--build-arg SCENAPSE_COMMIT`), or the three-line hand deploy in `docs/HOSTING.md` | `915ecb4` |
| ai | fingerprint of `ai/agents/*.py` and `ai/evals/prompts/*.md` | changes by itself when an agent or prompt changes | `6b19c515` |

`commit` and `ai` are not in the visible line. They are in `/api/version` and `web/version.json`, so any report or
REelVIEW line can be traced to the exact code and prompts. The AI worker stamps the same `ai` value on every AI row
(`ai/agents/prov.py`, field `code_sha`). Change the hash rule in `tools/versions.py`, `backend/version_api.py` and
`prov.py` together.

The extension keeps its own three-part number because the Chrome Web Store needs every upload higher than the last.
CI adds the run number as a fourth part inside the store zip only (`tools/stamp-extension.js`); the line drops it.

## Why it is built this way

- **Why not one number for everything?** The four parts ship on different days. The website changes several times
  a day; a phone app only when someone reinstalls it. One number would either lie or change on every website push.
- **Why does the site use a plain counter (seq) and not 1.2.3?** Every website change goes live for everyone at once,
  so there is no "old version" to stay compatible with. A counter answers the only question that matters: newer or older.
- **Why does the extension keep its own 0.3.x?** The Chrome Web Store requires each upload to be higher than the last,
  and the extension has had its own history since 0.1. Changing scheme now would break that.
- **Why a date and hour as the build number on both phones?** Android refuses to install a build with a lower code
  than the one on the phone, and "Update available" only appears when the code on the site is higher. The APK
  people have now was built on the laptop on Dec 10 with code `2026121006`. CI used to number builds 100 + run
  (`142`), which is lower: every CI build would have been refused, and no phone would ever have been told to
  update. One rule everywhere now: the date and hour of the build, never lower than the last one. iPhone already
  worked this way, so both phones read the same.
- **Why show "Version" big and the rest small?** That is how almost every app's About screen looks, so viewers
  recognise it, and the team still gets the details. Reports always get the full line.
- **Why is the ai fingerprint hidden?** It means nothing to a viewer but everything to us when a REelVIEW line is wrong.
- **Why do pages and scripts say `Cache-Control: no-cache`?** Without it a browser may keep running yesterday's
  scripts for hours after a deploy, while the version line says today's build. With it the browser asks every
  visit and gets a cheap "not modified" when nothing changed. Pictures, fonts and films are cached as before.

## Checks that keep the numbers honest

| Check | Where | What it stops |
|---|---|---|
| `versions.py check` and `bumps` | Guard workflow, every push and pull request | an extension change with no new version; any number going down; a page whose build meta says another seq (warning) |
| Android code from the last release | Android workflow | two releases with the same code, or one below the last |
| Same key as the APK on the site | Android workflow, before a release | an APK that phones would refuse because another key signed it; a watch app that could not talk to the phone app |
| `latest.json` from the release itself | deploy job | "Update available" pointing at a different APK than the site serves |
| `versions.py live <host> <commit>` | deploy job, after the live check | a deploy that reports success while the old build is still answering |
| `versions.py live <host> --drift 6` | Live watch, daily | a merge that should deploy, more than 6 hours old and still not live; merges that touch none of the deploy paths in `site-and-backend.yml`, such as docs, pass (skipped while `DEPLOY_FREEZE` is on) |
| `write --pages` | every CI build of the site and bundles | room, house or cassette reporting an old seq |

## Questions we will ask later

- *A viewer says "it's broken". Which build?* Ask for the line at the bottom of their Profile, or read it from the
  bug report. Compare `site` with the live `GET /api/version`.
- *This recording looks wrong. What recorded it?* `GET /api/ops/versions`, under `watches`, the Watch's number.
- *How many people still run the old app?* `GET /api/ops/versions`, under `devices`.
- *Did my website change reach the phones?* The app's small line shows the site build its screens came from.
- *Which prompts wrote this REelVIEW?* Its AI row carries the ai fingerprint; `GET /api/version` shows the live one.
- *What was live on Dec 9 at noon?* The ledger: the last merge before that time with a successful deploy.
- *We are launching. Should we go to 1.1 or 2.0?* Edit `VERSION`. Raise the second number for a release people
  should notice, the first for a new kind of product. Android and iPhone names follow on their next build.

## How it is wired

- `tools/versions.py` reads all of the above: `check`, `bumps <base>`, `write [--pages]` (makes `web/version.json`,
  git-ignored), `android-env [--ps]`, `ios-stamp`, `latest-json`, `live`, `history`, `line` and no argument (print).
  Standard library only.
- `backend/version_api.py` serves `GET /api/version` from what the server actually serves: `version.json` if CI
  wrote one, else the served `index.html`, the served extension manifest, `VERSION` and the apps' `latest.json`.
  Public, cached 60 seconds. It also keeps the ping versions, serves `/api/ops/versions`, and adds the no-cache rule.
  `GET /api/health/deep` names the build that answers (`checks.version`).
- `web/shared/version.js` builds the line on the device: `window.scVersion = { line, title, detail, parts, update, ready(fn), fill() }`.
  `line` is the full report line; `title` ("Version 1.0 (2026121306)") and `detail` ("Site 139") are what people see.
  Any element with `data-version-line` gets two spans, `.v-ttl` and `.v-det` (or the `.v-up` link in the extension).
  `shared/guard.js` loads it on every page. Inside the apps it reads the screens' own `version.json` first (a live
  update can be newer than the app), then the server. The extension asks the server. A part it cannot learn is
  left out, never guessed. `extension/popup/version.js` is an exact copy.
- Profile sheet (`shared/profile.js`, `#pf-ver`) and extension popup (`popup.src.html`, `.ver`) show it.

## Raising a version

- Site: raise the seq in `web/index.html`, and the same meta in the other pages. Nothing else.
- Extension: raise `version` in `extension/manifest.json`. Two changes staged at the same time each need their
  own number: the one staged second takes the next number, even if the first has not shipped yet.
- Product: edit `VERSION` (for example `1.1`). Android names and the iOS marketing version follow on their next build.
- Android and iOS builds: nothing to do in CI. By hand:
  - Android on the laptop (PowerShell, in `android\android`):
    `python ..\..\tools\versions.py android-env --ps | Invoke-Expression` then
    `.\gradlew :app:assembleDebug :wear:assembleDebug`. A build from Android Studio's Run button without this
    is numbered 1 and Android refuses it over the installed app.
  - iPhone on the Mac: `python3 tools/versions.py ios-stamp` before building in Xcode.

## Past releases

The ledger (`docs/VERSION-LEDGER.md`) lists every release on main since Dec 7 with the version of each part as it
was in that commit, rebuilt from git rather than from memory. What it shows about the past:

- Web problem reports from before this change carry no version. Use the report's time and the ledger.
- `room.html`, `house.html` and `cassette.html` carried a `seq 99` meta from Dec 8 until seq 138, so web bug
  reports from those pages in that time say "seq 99" whatever was live. The real build is the ledger row live at
  the report's time.
- App reports always carried the screens bundle stamp, which is the commit time of a ledger row: those are exact.
- Every iPhone build since Dec 10 says build `2026121006`, so iPhone builds from that time cannot be told apart
  by number. From the next build on, each one is stamped.
- Seven extension versions (0.3.3, 0.3.4, 0.3.6, 0.3.7, 0.3.10, 0.3.14, 0.3.16) were installed from laptop zips but
  never reached main on their own: the next version on main contains them.
- PR 4's title says seq 93 but the files it merged say 99. The ledger flags titles that disagree with the files.
- The deploy column: on Dec 7 the job reported success without deploying (no Fly token yet); PRs 3 and 5 skipped
  it (a test failed); PRs 4 and 6 to 9 failed at Fly and went live by hand from the laptop. From PR 10 on, success
  means the build went live and passed the live check.

Regenerate it any time: `python3 tools/versions.py history main --github > docs/VERSION-LEDGER.md` (then put
the notes at the top back). The full list of Fly releases, including the ones made by hand, is
`fly releases -a scenapse` on the laptop.

## Known gaps

- Apple Watch builds ride inside the iPhone app with the same number, so nothing separate is needed. The Wear OS
  version reaches the server only from Android apps built from Dec 13 2026 on.
- The iPhone side of this change has not been compiled here (no Mac): the iOS workflow compiles it.
- `device_versions` counts sign-ins, not phones: a phone that signs in again counts twice until the old sign-in
  ages out of the window.
