# Safeguards: how Scenapse protects itself from bugs that have not happened yet

Written Dec 7 2026. Two audiences matter: the Google demo (one room, one chance) and strangers testing on their
own phones (nobody watching, nobody to ask). The ranking below is by damage to those two, not by how
interesting the engineering is.

## What real products do, and what Scenapse takes from each

| Practice | Who documents it | What Scenapse does |
|---|---|---|
| Many small tests, few big ones; pick the lowest layer that gives the answer | Android testing strategies guide | Pure-logic tests for the recorder journal, double tap and live-update loader run with plain `javac`, no emulator. Whole-system walks are few: one live walk per deploy. |
| Run the same suite in Chromium, WebKit and Firefox | Playwright browsers and projects docs | `tools/site-smoke.js` runs every page and every app screen in all three engines. WebKit is what every iPhone browser and the iOS app use. |
| Pixel snapshots of screens | Playwright snapshot docs | Not adopted yet. Playwright itself warns that rendering differs by OS and hardware, so baselines must be made on the CI machine. Worth adding once the V3 screens stop changing daily. |
| Contract tests between parts that ship separately | General practice (consumer-driven contracts) | Three contracts, each a recorded file plus a check: API (`api-v1.json`), database (`schema-v1.json`), screens-to-native (`native-v1.json`). |
| Extension end-to-end tests, including service worker shutdown | Chrome for Developers: end-to-end testing; testing service worker termination | `tools/extension-smoke.js` loads the real extension, opens the popup, kills the service worker the way Chrome does, and checks it comes back with its state. |
| Crash and error reporting from the field | Sentry and similar | Self-hosted and tiny: `web/shared/guard.js` posts script errors to `/api/problems`. Chosen over Sentry's free plan (5,000 errors, one seat, email alerts only) because it needs no account, works inside both phone apps, and keeps reports on our own server. Sentry stays an easy later swap. |
| Uptime monitoring | UptimeRobot and similar | `/api/health/deep` answers 503 when the server cannot do its job, built for a monitor to watch. The monitor itself is a two-minute sign-up (see the runbook). A daily GitHub run is the backstop. |
| Confirmed-good check before keeping an over-the-air update, automatic rollback | Capgo and Capawesome live-update docs (`notifyAppReady`) | Partly. The apps already drop a bundle that fails to load twice. What is missing is the JavaScript-side "I really started" signal; see "Not built yet". |
| Staged rollouts and feature flags | App stores, live-update services | Not adopted. With three developers and a dozen testers, the freeze switch and fast rollback buy more than a rollout percentage would. |
| Rollback | Fly.io rollback guide | The deploy remembers the image that was live, and puts it back by itself if the new one fails its live check. |

Sources are listed at the end.

## Ranked risks and what now stands in front of each

### 1. A deploy restarts the server in the middle of someone's Watch

One push to `main` by any teammate restarts the single machine. During the demo that is a dead Watch on stage.

- **Deploy freeze.** Repository variable `DEPLOY_FREEZE = 1` and nothing reaches the live site. Merges still
  work; they go live with the first deploy after the freeze.
- **No deploy mid-Watch.** The deploy asks the server how many Watches are in progress and waits, up to 30
  minutes, until there are none.
- **Automatic rollback.** After every deploy the full live walk runs (sign-up, a Watch, a three-person Splice).
  If it fails, the previous image is deployed again without anyone touching anything.

### 2. A stranger hits a bug and nobody ever finds out

Until now a broken screen on a tester's phone left no trace anywhere.

- **The guard** (`web/shared/guard.js`, first script on every page and every app screen): script errors, failed
  promises and scripts that did not load are reported with the page name and the screens' build number. No
  viewer id, no token, no query strings. Five reports per page load at most.
- **Server crashes** are caught, answered as a clean error, and recorded with the route and the last four
  stack frames.
- **Reading them:** `python tools/preflight.py` with `SCENAPSE_OPS_TOKEN` set lists the last day's problems.

### 3. The disk fills up with recordings

One phone recording one two-hour film at 100 readings a second is roughly 60 to 70 MB of CSV. The volume is
1 GB. About fourteen full films and the disk is full, at which point SQLite cannot write and sign-in breaks
for everyone. This is arithmetic, not a guess, and it is the failure most likely to hit stranger testing.

- **Disk guard:** below 64 MB free the server refuses new recordings with a 507 and a retry time. Phones keep
  the chunks and send them later, so nothing is lost, and the database always has room.
- **Early warning:** deep health says "low" below 200 MB, and the preflight turns that into a plain sentence
  with the number of films left.
- **Still to do (one command, a few cents a month):** grow the volume to 3 GB. See the runbook.

### 4. New screens reach an installed app that cannot run them

Screens update over the air; native code only changes on a reinstall. A screen that calls a native method the
installed app lacks fails on the phone and nowhere else.

- **Native contract** (`tools/native_contract.py`): reads every native method and event from the Java and Swift
  sources and every call the screens make. Fails the build when a screen calls, unguarded, something the app at
  `min_native` does not promise; when a screen waits for an event nothing sends; or when the iPhone page shim
  and the Swift side disagree.
- **Bundle check** (`tools/bundle_check.py`): every file matches its hash, every screen is present, nothing
  points at a file outside the bundle, and the baked-in server address is the public https host, never a
  laptop or a tunnel.

### 5. The live database meets code written for a fresh one

`create table if not exists` does nothing to an existing table. A column added only to the create statement
passes every test and fails on the live site alone.

- **Database contract** (`tools/schema_contract.py`): rebuilds the database as the last release left it, starts
  the new code on it, and compares the result with a brand-new database.

### 6. AI cost runs away, or a provider goes down

Per-viewer daily caps, an hourly server cap, retries limited to three, timeouts per job and "never rewrite an
unchanged cassette" were already in place. Added:

- **A dollar ceiling for the whole server:** `SCENAPSE_AI_USD_PER_DAY`. When today's known spend reaches it, no
  new AI work is queued until midnight UTC. Deep health and the preflight show today's spend and failure count.
- Not set by default. A sensible demo-week value is 10.

### 7. It works in Chrome and breaks in Safari

- The smoke test runs in WebKit and Firefox as well as Chromium, for the site and for both apps' screens.

### 8. The extension quietly stops during a film

Chrome shuts down every Manifest V3 service worker after about 30 seconds idle. State held in memory vanishes.

- The extension smoke test stops the worker the way Chrome does and checks that it wakes and its state is
  still there. It runs on every extension change.

### 9. The recorder loses data in a pocket

The recorder hardening pass built the defences (journal to disk every 2 s, resume after a kill, sensor
watchdog, gap meter, health diary). Its 32 off-device tests existed but did not run in CI. They do now.

### 10. Clocks disagree

Film time is lined up by wall clock. The server already takes each device's clock offset. The preflight now
also compares the checking computer's clock with the server's and says so when they are more than 2 s apart.

## A real bug found while building this

`POST /api/signup` crashed with a 500 whenever `SCENAPSE_INVITE` was set on the host, because the code read an
`invite` field the request model did not have. Turning on invite-only mode before stranger testing would have
locked everyone out. Fixed, with a test.

## What only real devices can prove

No test here can stand in for a phone in a pocket. These stay on the device checklist:

- an iPhone holding 100 Hz behind the lock screen for a full film;
- Samsung battery optimisation not killing the recorder (the hardening pass asks for the exemption; the phone
  has the last word);
- Apple Watch and Wear OS chunks arriving after a Bluetooth drop;
- the double tap through different fabrics;
- a phone call arriving mid-Watch.

## Not built yet, in order of worth

1. **"I really started" signal for live updates.** Today the Android app marks new screens good when the page
   finishes loading. A bundle whose script dies after load still counts as good. The fix is the pattern Capgo
   calls `notifyAppReady`: the page calls native once it has drawn, and only then is the bundle kept. It is a
   native change, so it belongs in the next native build, not in a hotfix before the demo. Until then the CI
   smoke test of the exact bundle, in three engines, is the gate.
2. **Compress recordings at rest.** CSV shrinks about four to five times with gzip. Removes risk 3 for good.
3. **Extension full walk in CI** (a fake streaming page, a real local server, film clock events arriving).
4. **Pixel snapshots** of the four main screens at phone and desktop size, once V3 settles.
5. **On-device UI tests** (Android instrumented tests, XCUITest). High cost, and the screens are web pages
   already covered in three engines. Worth it only for the recorder screen.

## Honest limits of this pass

- The WebKit and Firefox legs of the smoke test have not run yet: this machine can only download Chromium.
  They run for the first time on GitHub. Expect the first run to find real Safari differences.
- None of the workflow changes have run on GitHub yet.
- The rollback step reads the live image name from `flyctl machine list --json`. That field name comes from
  Fly's Machines API and was not checked against the live app from here.
- Fly's own guide notes a rollback restores the image, not the database. Scenapse's schema changes are
  additive, so old code runs on the newer database; the database contract keeps it that way.

## Sources

- Android Developers, "Testing strategies": https://developer.android.com/training/testing/fundamentals/strategies
- Playwright, "Browsers": https://playwright.dev/docs/browsers and "Projects": https://playwright.dev/docs/test-projects
- Playwright, "Visual comparisons": https://playwright.dev/docs/test-snapshots
- Chrome for Developers, "End-to-end testing for Chrome Extensions": https://developer.chrome.com/docs/extensions/how-to/test/end-to-end-testing
- Chrome for Developers, "Test service worker termination with Puppeteer": https://developer.chrome.com/docs/extensions/how-to/test/test-serviceworker-termination-with-puppeteer
- Sentry pricing (free Developer plan): https://sentry.io/pricing/
- UptimeRobot free plan limits, 2026 write-up: https://dev.to/r0tten0x/uptimerobot-free-plan-in-2026-the-limits-thatll-actually-bite-you-445g
- Capgo, "Rollbacks": https://capgo.app/docs/live-updates/rollbacks/
- Fly.io, "Rollback guide": https://docs.fly.io/blueprints/rollback-guide
- Don't kill my app (Samsung): https://dontkillmyapp.com/samsung
