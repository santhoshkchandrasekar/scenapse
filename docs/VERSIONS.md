# Versions

Scenapse is four things shipped separately: the **website** (which is also the screens inside both phone apps),
the **browser extension**, the **phone apps** (Android, iPhone) and the **watch apps** (Wear OS, Apple Watch).
Each changes on its own day. This page says what every number means, where it comes from, and how to read one
in a bug report. Nobody types a version twice: every number is read from one file or one CI run.

## What people see

The way most apps do it: one plain "Version" line, and smaller details under it for the team.

| Where | Big line | Small line under it |
|---|---|---|
| Website, Profile sheet (bottom) | `Version 1.0` | `Site 137 · 915ecb4` |
| Android app, Profile sheet | `Version 1.0.142` | `Site 137` |
| iPhone app, Profile sheet | `Version 1.0 (2026121306)` | `Site 137` |
| Extension popup, under the links | `Version 0.3.19` | `Scenapse 1.0 · site 137` (same row) |
| Wear OS and Apple Watch, idle screen | `v1.0.142` (small, hidden while recording) | |

The big line is that thing's own version, the number an app store or a support person asks for.
The small line is for us: which website build the screens come from, and on the web the code commit.

## What the team sees (bug and problem reports)

Every bug report (`POST /api/feedback`, field `version`) and every automatic problem report
(`POST /api/problems`, column `problems.version`) carries one full line with everything in it:

```
Scenapse 1.0 · site 137 · app 1.0.142 | app 1.0.142 (242), screens 1797120146
└─ product ─┘  └ site ┘   └ device ─┘   └──── extra from the phone shell ────┘
```

How to read it:

- **Scenapse 1.0**: the product release. Moves rarely, by hand.
- **site 137**: the website build (the "seq"). Inside the apps this is the build of the screens the phone actually ran,
  which can differ from the live site if the phone has not pulled the latest screens yet.
- **app 1.0.142** or **ext 0.3.19**: the build on that device. Missing on the plain website.
- After `|` (apps only): the Android version code or iPhone build number, and the screens bundle stamp.

Worked example. A report says `Scenapse 1.0 · site 135 · app 1.0.142` while the live site is 137:
that phone is two screen builds behind, so first check whether the bug was already fixed in 136 or 137.
A report from the same error with `site 137` means the bug is still live.

Same error, new version, new row: problems are grouped by error *and* version, so after a release you can see at
a glance whether an old error came back.

## Glossary

- **Seq**: the website build number. The UI lead raises it with every handed-over change (seq 136, seq 137).
- **Version name**: the human number on an app (`1.0.142`). **Version code** / **build number**: the number the
  stores compare to know which build is newer (`142` on Android, `2026121306` on iPhone).
- **Live update / screens bundle**: the apps download new website screens without a reinstall; the bundle stamp
  says which download is running.
- **Commit**: the 7-character id of the code in git that is running on the server.
- **ai fingerprint**: an 8-character id of the exact agents and prompts. It changes when any prompt or agent file
  changes, so a REelVIEW line can be traced to the prompts that wrote it.

## The numbers

| Part | Source of truth | Who raises it | Example |
|---|---|---|---|
| product | `VERSION` at the repository root | a person, for a release people should notice | `1.0` |
| site | `<meta name="scenapse-build" content="V3 seq N">` in `web/index.html` | the UI lead, with every handed-over seq | `137` |
| ext | `extension/manifest.json` `version` | whoever changes the extension | `0.3.19` |
| android | `<product>.<100 + CI run>`, code `100 + CI run`, phone and Wear OS alike | Android workflow, every build | `1.0.142` / `142` |
| ios | `MARKETING_VERSION` = product, `CURRENT_PROJECT_VERSION` = `yyyymmddHH` UTC, iPhone and Apple Watch alike | iOS workflow, or `tools/versions.py ios-stamp` before a zip | `1.0 (2026121306)` |
| commit | short git commit | the CI deploy (`--build-arg SCENAPSE_COMMIT`) | `915ecb4` |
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
- **Why 1.0.142 on Android?** Android needs a whole number that only goes up (version code). CI uses
  100 + the run number, so every build is higher than the last without anyone tracking it. The name repeats it so
  a person can read it.
- **Why a date-hour build number on iPhone?** Apple needs the build number to go up for each upload, and the
  "Update available" check already compares it as `yyyymmddHH`. Keeping it avoids breaking installed apps.
- **Why show "Version" big and the rest small?** That is how almost every app's About screen looks, so viewers
  recognise it, and the team still gets the details. Reports always get the full line.
- **Why is the ai fingerprint hidden?** It means nothing to a viewer but everything to us when a REelVIEW line is wrong.

## Questions we will ask later

- *A viewer says "it's broken". Which build?* Ask for the line at the bottom of their Profile, or read it from the
  bug report. Compare `site` with the live `GET /api/version`.
- *Did my website change reach the phones?* The app's small line shows the site build its screens came from.
- *Which prompts wrote this REelVIEW?* Its AI row carries the ai fingerprint; `GET /api/version` shows the live one.
- *We are launching. Should we go to 1.1 or 2.0?* Edit `VERSION`. Raise the second number for a release people
  should notice, the first for a new kind of product. Android and iPhone names follow on their next build.

## How it is wired

- `tools/versions.py` reads all of the above. `check` (CI), `write` (makes `web/version.json`, CI only, git-ignored),
  `android-env` (Android workflow), `ios-stamp` (iOS workflow), `line` and no argument (print).
- `backend/version_api.py` serves `GET /api/version` from what the server actually serves: `version.json` if CI
  wrote one, else the served `index.html`, the served extension manifest, `VERSION` and the apps' `latest.json`.
  Public, cached 60 seconds.
- `web/shared/version.js` builds the line on the device: `window.scVersion = { line, title, detail, parts, ready(fn), fill() }`.
  `line` is the full report line; `title` ("Version 1.0.142") and `detail` ("Site 137") are what people see.
  Any element with `data-version-line` gets two spans, `.v-ttl` and `.v-det`. `shared/guard.js` loads it on every page.
  Inside the apps it reads the screens' own `version.json` first (a live update can be newer than the app),
  then the server. The extension asks the server. A part it cannot learn is left out, never guessed.
- Profile sheet (`shared/profile.js`, `#pf-ver`) and extension popup (`popup.src.html`, `.ver`) show it.

## Raising a version

- Site: raise the seq in `web/index.html` as today. Nothing else.
- Extension: raise `version` in `extension/manifest.json`.
- Product: edit `VERSION` (for example `1.1`). Android names and the iOS marketing version follow on their next build.
- Android and iOS builds: nothing to do; CI stamps them. A hand-made iOS zip: run `python3 tools/versions.py ios-stamp` first.

## Known gaps

- Other pages (`room.html`, `house.html`, `cassette.html`) still carry an old `seq 99` meta. Nothing reads it now;
  the UI lead can drop it.
- Laptop deploys (no CI) have no commit in `/api/version`.
- The watch screens show their own version only; the phone line does not yet say which watch build is paired.
