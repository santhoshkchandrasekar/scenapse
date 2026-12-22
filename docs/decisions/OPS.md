# OPS · Hosting, repository, CI, safeguards and releases

How code gets from a thread to people. The rules about who may ship live in [AGENTS](../AGENTS.md); the release history in [CHANGELOG](../CHANGELOG.md).

Status words: `TAKEN` decided and in force · `RULE` standing constraint · `REJECTED` deliberately not done · `SUPERSEDED` replaced (see link) · `PARKED` maybe later · `OPEN` waiting on a decision · `LESSON` learned the hard way.

## Repository and updates

### OPS-01 · One monorepo, one folder and one workflow per part `TAKEN` · 2026-12-07 · Santhosh
web, backend, ai, extension, android, ios, plus contracts, tools and docs. A push builds and ships only the part whose folder changed.

### OPS-02 · Updates without reinstalling `TAKEN` · 2026-12-07 · Santhosh
Site: next page load. Apps: pull new screens from the host on launch (see REC-10). Extension: Chrome Web Store when listed (EXT-12). Native app code still needs a new install (Android APK; iOS through Xcode or TestFlight).

### OPS-03 · Repository is public `TAKEN` · 2026-12-11 · Santhosh
Made public so graders can see it. No history rewrite and no fresh snapshot repository.
- Rejected: a new public snapshot repository; staying private.

### OPS-04 · Authorship and AI disclosure `RULE` · 2026-12-07, amended 2026-12-11 · Santhosh
Commit author is Santhoshkumar Chandrasekar. No tool attribution lines in commits or PR bodies. AI use is disclosed in one place, the README section "How we used AI" (his approved paragraph); the guard workflow exempts only that section. Images keep their content credentials: never strip them, and never add new image blobs that differ only by re-issued credentials (keep main's copy).

## Shipping

### OPS-05 · Every push, PR and merge needs Santhosh's own words `RULE` · 2026-12-07 · Santhosh
The laptop session that holds the repository acts only on a sentence Santhosh types in the git pusher thread naming the action ("yes, ship 137"). A bare "yes" counts only when the question right before it names the action. A card tap or a message in another thread does not count. A standing go-ahead covers only the night it was given.

### OPS-06 · Merge to main = deploy `RULE` · 2026-12-08
The pipeline deploys on merge. A hand deploy from the laptop only if the Deploy step fails. Stacked PRs merge with merge commits, not squash.

### OPS-07 · The deploy pipeline protects live Watches `TAKEN` · 2026-12-07
Tests (pytest, AI flows on a stand-in model, three contracts, app bundle check, smoke tests in Chromium, WebKit and Firefox), then: honour the `DEPLOY_FREEZE` variable, wait up to 30 min while a Watch is in progress, deploy `--ha=false`, run preflight, roll back to the previous image if it fails.

### OPS-08 · Paid scripts stay out of CI, except the capped weekly regression `RULE` · 2026-12-08, amended 2026-12-19 · Santhosh
Red team, live AI end-to-end and eval drills cost money; they run by hand with approval.
- Amended when he shipped the MLOps round, knowing it changes this rule: the weekly AI regression (OPS-15) runs on a schedule in CI, stops at a spending cap, and is skipped until the AI keys are in the repository's secrets. The second-reader agreement check and model comparisons run in CI only when started by hand.

### OPS-09 · Head lines and icons travel with every seq `RULE` · 2026-12-12
Every page's head (favicon versions, touch icon, link-preview tags) changed in PR 26 and 27. Before shipping a new site seq, compare its head lines with the newest repo copy so a seq never rolls them back.

## Safeguards

### OPS-10 · Protect against bugs that have not happened yet `TAKEN` · 2026-12-07 · Santhosh
Device problem reports (grouped, scrubbed of tokens and query strings), `/api/health/deep` (503 when the database, disk or site is unusable), ops endpoints behind an ops token, crash capture, a disk guard (507 below a reserve), a daily AI dollar ceiling, contracts for the API, database and native bridge, a daily read-only live preflight, and an uptime monitor on the deep health check every 5 min. Details: [SAFEGUARDS](../SAFEGUARDS.md).
- Not built, ranked: a "really started" signal before keeping a live bundle; gzip of recordings at rest; a full extension walk in CI; pixel snapshots; on-device UI tests.

### OPS-11 · Disk sizing `TAKEN` · 2026-12-07
One phone at 100 Hz for a 2 h film is about 60 to 70 MB of CSV, so the volume grew from 1 GB to 3 GB.

### OPS-12 · Secrets `RULE` · 2026-12-07, tightened 2026-12-08 · Santhosh
Keys live only as Fly or GitHub secrets, never in files, memory or chat. Agents never read or copy key files from the owner's computer; the owner runs commands that need tokens himself.

### OPS-13 · Live checks run from the laptop `LESSON` · 2026-12-07
Cloud sessions cannot reach scenapse.fly.dev, so preflight and live end-to-end checks run on the laptop. Live database or console reads need Santhosh's typed sentence.

## Data and MLOps

### OPS-14 · Database: SQLite now, a warehouse later `TAKEN` · 2026-12-06 and 2026-12-13
One SQLite file on the Fly volume holds everything, including AI jobs, outputs and usage. There is no BigQuery. To do (Santhosh, 2026-12-12): move analytics to BigQuery or a similar warehouse once there are many viewers, for de-identified events only. Postgres replaces SQLite when one machine is no longer enough.

### OPS-15 · Right-sized MLOps `TAKEN` · 2026-12-13
Why: one small server, one SQLite file, a few eval files, a few dollars of AI a day.
- Live 2026-12-19 (PR 36): provenance on every AI output, stored traces, a capped weekly regression with pass/fail thresholds, an AI section on /ops, human agreement for the second reader. The paid runs wait for the AI keys (OPS-08).
- Rejected: DVC (nothing is trained; eval data is a few JSON files git already versions), Airflow or Prefect (GitHub Actions cron is enough), Grafana and Prometheus (a second machine; /ops covers it).
- At scale later: Postgres plus a metrics stack, trace search, prompt A/B tests on live traffic.

## Versions and releases

### OPS-16 · One version line everywhere `TAKEN` · 2026-12-13, live 2026-12-19 · Santhosh
One version source and one shared line in every About or Profile screen, the extension popup and bug reports. People see "Version 1.0" big and the build details small, like most apps' About screens (his pick). Each part keeps its own number: the site a seq, the extension 0.3.x, the phone apps a date-hour build (REC-11, OPS-17). Scheme, checks and how to read a report: [VERSIONS](../VERSIONS.md). Every release on `main` with each part's version: [VERSION-LEDGER](../VERSION-LEDGER.md).
- Rejected: one number for every part (the parts ship on different days, so it would lie or change with every site push); moving the extension off 0.3.x (the Chrome Web Store needs every upload higher than the last).
- Kept honest by checks: the Guard workflow refuses a number that goes down and an extension change without a new version; every deploy confirms the live site runs the new commit; a daily check flags `main` still not live 6 h after a merge. Pages and scripts are served `no-cache`, so a browser never runs yesterday's scripts under today's version line.
- `LESSON` Room, House and the cassette carried a `seq 99` build meta from 2026-12-08 until seq 138, so web reports from those pages in that time name the wrong build: read them against the ledger. CI now writes every page's build meta from the site seq.

### OPS-17 · Android builds numbered by date and hour `TAKEN` · 2026-12-14
Version code = the build's date and hour in UTC (yyyymmddHH), never below the last Android release or 2026121006 (the laptop build phones have now); version name "1.0 (code)". Phone and Wear OS share it, and it reads like the iPhone's (REC-11). Each release carries `latest-android.json` and the deploy writes `downloads/latest.json` from it, so "Update available" always points at the APK the site serves. Live 2026-12-19 (PR 34); the first CI build waits for the signing key (OPS-19).
- Why: Android refuses a lower code, and "Update available" only fires for a higher one. CI numbered builds 100 + the run number (1.0.142), below 2026121006, so every CI build would have been refused and no phone told to update.
- Rejected: 100 + the run number.
- `RULE` A laptop build sets the number first (`tools/versions.py android-env`, see [VERSIONS](../VERSIONS.md#raising-a-version)). A plain Android Studio build is numbered 1, and Android refuses it over the installed app.

### OPS-18 · Each Watch keeps the builds that recorded it `TAKEN` · 2026-12-14
Every device ping carries its version: the phone apps, the extension, the website recorder, and through the phone app its watch (Wear OS, and Apple Watch from iPhone builds after 2026-12-22). The server keeps, per Watch, every build that took part with when it was first and last heard (`watch_versions`: deleted with the Watch, included in the viewer's data export), and per sign-in the build it last ran (`device_versions`: deleted with the account). The team reads both at `GET /api/ops/versions`, behind the ops token. Live 2026-12-19 (PR 34).
- Why: a wrong REelVIEW line or a broken recording can be traced to the exact app, watch, extension and site builds, even after a fix ships.
- Limits: it counts sign-ins, not phones; older apps that send no version do not appear; Wear OS versions arrive only from Android apps built from 2026-12-13 on.

### OPS-19 · CI signs Android APKs with the key every APK so far used `TAKEN` · 2026-12-14 · Santhosh
The laptop's key that signed every APK so far, so installed apps update in place. The owner adds it to the repository's secrets himself ([SETUP](../SETUP.md), step 4); the versions audit it needed is on `main` since 2026-12-19. Until he does, CI publishes no Android release. Before any release the Android workflow stops if the new APK's key differs from the APK on the site, or the watch app's key from the phone app's. The repository variable `ANDROID_KEY_CHANGE=yes` lets one deliberate switch through.
- Rejected: a new permanent key now (every phone uninstalls once, only to save one reinstall at a Google Play launch, where Play signs store installs with its own key by default); laptop-only builds (GitHub would publish nothing).
- Later: Google Play does not accept this key (a debug key), so going to Play means a new key, the switch above, and one uninstall for everyone. Losing the key costs the same uninstall, so a copy is kept outside the repository.

### OPS-20 · The iPhone check finds a Mac by itself `TAKEN` · 2026-12-22
Each try of the iPhone compile asks a different pool of GitHub's Macs, Intel first, then Apple silicon, both on the same macOS and Xcode. When a job is cancelled without ever getting a machine, `ios-retry.yml` starts the next try, four at most. A job that ran and failed is left red.
- Why: on 2026-12-22 the compile for seq 149 and seq 150 was cancelled three times with "The job was not acquired by Runner", after 15 minutes each, because GitHub's Apple-silicon Macs were full. A check that goes red for no fault of the code stops being read.
- Rejected: Apple silicon only with a hand re-run (what failed); a paid Mac service or a Mac of our own (money and upkeep for a two minute compile); retrying without end (hides a real outage).
- Limits: the retry reads the workflow from `main`, so it works from the release that carries it. If both pools are full for four tries, about an hour, the run ends red and a hand re-run starts over.

### OPS-21 · The iPhone upload to TestFlight is built and waits for the Apple keys `TAKEN` · 2026-12-22
The iOS workflow has a hand-started job that archives the iPhone app with its Apple Watch app, lets Apple's automatic signing make the certificates through an App Store Connect key, and uploads to TestFlight. It is skipped, with a warning and no red mark, until the owner adds `APPLE_API_KEY_P8`, `APPLE_API_KEY_ID`, `APPLE_API_ISSUER_ID` and the variable `APPLE_TEAM_ID` ([SETUP](../SETUP.md), step 6). Both apps carry a privacy manifest (`PrivacyInfo.xcprivacy`), which Apple asks for at upload.
- Why: once the account exists ([LCH-01](LCH.md)), the first public iPhone build is four values and one button away, with no Mac.
- Limits: never run, because there is no paid account yet. The first upload is the test. The privacy manifest's list of what is collected must match the answers given in App Store Connect.

## Superseded
- `SUPERSEDED` Netlify static deploy (2026-12-06), replaced by Fly.io the next day because the product needs a backend.
