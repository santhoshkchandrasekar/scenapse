# Changelog

What shipped when, newest first. Times are US Eastern. What each number means, and how to read one in a bug report: [VERSIONS](VERSIONS.md).

## The numbers in one minute

| Number | Example | Means | Live (last confirmed 2026-12-12) |
|---|---|---|---|
| Site seq | seq 136 | Website build; raised with every handed-over UI change. The phone apps run the same screens. | seq 136 |
| Extension | 0.3.17 | Chrome extension version | 0.3.17 |
| Android app | 1.0 (2026121306) | Product version plus the build's date and hour (UTC), never below the last release ([OPS-17](decisions/OPS.md)) | 2026121006, built on the laptop on 2026-12-10 |
| iPhone app | 1.0 (2026121306) | Product version plus a date-hour build number | built on the Mac, not in a store |
| Host release | v27 | One per deploy on Fly.io | v27 |
| Product | 1.0 | One line for the whole product, from the file `VERSION` (arrives with the versions round) | not yet |

## Waiting to ship

Prepared and queued, not on `main` as of 2026-12-14. Each needs the owner's typed word ([OPS-05](decisions/OPS.md)).

Approved, waiting for the push:

- Touch icon: the cut-out cassette for home-screen shortcuts.
- Android Rack fix.
- Extension 0.3.18: never alters a non-streaming site ([EXT-01](decisions/EXT.md)). Approved 2026-12-12.
- Site seq 137: Rack fixes from a real Android phone (long names, the CritAIque key on its own line, no double load after a delete, cleaned file-style names). With it, the version line: `VERSION` 1.0, `GET /api/version`, one version line in Profile and the popup, extension 0.3.19 ([OPS-16](decisions/OPS.md)). Approved 2026-12-13.
- Site seq 138: Ready to WIRE says "Checking gadgets" until the account has loaded, instead of flashing a wrong state on a cold start; every page carries the current build meta. Approved 2026-12-14.

Waiting for the owner's word:

- Bug sweep: cold-start and account-state fixes in the apps, the extension and the backend (sign-out clears the last account's Rack, one device row per install, a phone signed out elsewhere goes back to sign-in). Extension 0.3.20.
- Site seq 139: the site half of the bug sweep, plus two reload fixes (a read cut off during a reload no longer loads the page twice after a delete; a hidden tab no longer reloads itself).
- Versions audit: per-Watch versions ([OPS-18](decisions/OPS.md)), date-hour Android codes ([OPS-17](decisions/OPS.md)), the Android signing check ([OPS-19](decisions/OPS.md)), a live check after every deploy, `no-cache` pages and scripts, an update link in the popup. Extension 0.3.21.
- These decision map docs.

## Merged to main

| PR | Merged | What shipped | Host |
|---|---|---|---|
| 26 | 2026-12-12 19:02 | Seqs 133 to 136: Introspect waves, Remove from my Rack, the "left this Splice" note. Delete, hide, leave and poster routes with no AI cost. Extension 0.3.16 and 0.3.17. Cut-out cassette icons and link card. | v27 |
| 25 | 2026-12-11 23:34 | Android status bar, README "How we used AI", legal pages, REelVIEW selector | v26 |
| 24 | 2026-12-11 23:17 | Seq 132; extension 0.3.14 and 0.3.15 | v25 |
| 23 | 2026-12-11 13:23 | Seq 131: Profile colours | v24 |
| 22 | 2026-12-11 12:49 | Seq 129; iOS live-update test marker | v23 |
| 21 | 2026-12-10 23:23 | Apps round: Android native changes, the whole iOS app, `/api/app/latest` for "Update available" | v22 |
| 20 | 2026-12-10 22:45 | Seq 128 | v21 |
| 19 | 2026-12-10 10:14 | Seqs 123 to 127; clean addresses | v20 |
| 18 | 2026-12-10 07:44 | AI audit fixes: every second reader fails closed | v19 |
| 17 | 2026-12-09 09:31 | Seq 122: film history import | v18 |
| 16 | 2026-12-09 09:02 | Seqs 118 to 120: "Does it actually work?" and `/tests` | v17 |
| 15 | 2026-12-09 00:11 | Seq 117; extension 0.3.13; film finder learns titles from the crowd | v16 |
| 14 | 2026-12-08 23:43 | Seq 115: Profile, Sneak Peek, app screens; extension 0.3.12 | v15 |
| 13 | 2026-12-08 23:14 | Extension 0.3.11 (real film names, retitle route); guard filter | v14 |
| 12 | 2026-12-08 15:48 | Seq 110 | v13 |
| 11 | 2026-12-08 14:20 | Seq 108 | v12 |
| 10 | 2026-12-08 13:45 | Deploy token check and pinned flyctl: the first deploy by the pipeline | v11 |
| 9 | 2026-12-08 13:21 | Seq 106: tab swipe rewritten | v10 |
| 8 | 2026-12-08 12:40 | Seq 105: closing films sound | v9 |
| 7 | 2026-12-08 12:03 | Seq 104: the sample cassette becomes The Conjuring; AI core fixes | v8 |
| 6 | 2026-12-08 10:38 | Seq 101 | v7 |
| 5 | 2026-12-08 06:47 | Seq 100: closing films; extension 0.3.9 | v6 |
| 4 | 2026-12-08 05:41 | Seq 99: Report a bug, account pages, iPhone steps on `/get/ios` | v5, by hand (the pipeline's deploy token was rejected) |
| 3 | 2026-12-08 01:29 | Seq 80; extension 0.3.5 | none: the first pipeline deploy failed a flaky test and released nothing |
| 2 | 2026-12-07 20:00 | AI backend and agents; safeguards pack | v4, by hand at 20:55 with seq 74 and extension 0.3.3 |
| 1 | 2026-12-07 19:52 | Welcome screen in both apps, `/get` download pages, recorder hardening, site, extension 0.3.2 | |

The first deploy to Fly.io was by hand from the laptop on 2026-12-07 at 17:05 (seq 65).

## Website builds worth knowing

| Seq | What changed |
|---|---|
| 46 | V2 frozen as the untouched backup ([UI-05](decisions/UI.md)) |
| 52 | V3 handed to the phone apps |
| 59 | "V3 done"; live data wiring begins |
| 60 | Live mode only when signed in or inside an app; samples stay pixel-identical otherwise |
| 82 | Finger-following tab swipe (rewritten in 106) |
| 90 | Sign-up focus race fixed |
| 99 | Report a bug |
| 100 | Closing films |
| 104 | Sample cassette = The Conjuring |
| 112 to 115 | Sneak Peek, Ready to WIRE alerts, Profile |
| 118 to 122 | Field-tested section, `/tests`, film history import |
| 123 to 127 | Clean addresses |
| 131 | Key and chip colours from measured app conventions |
| 133 to 136 | No-AI delete and leave, Introspect waves, Remove from my Rack |
| 137 | Rack fixes (approved, waiting to ship) |
| 138 | Ready to WIRE waits for the account; build meta on every page (approved, waiting to ship) |
| 139 | Site half of the bug sweep (waiting to ship) |

## Extension

| Version | Date | What changed |
|---|---|---|
| 0.2 | 2026-12-06 | Welcome and one-time sign-in code; popup with Ready to WIRE and Rack previews; optional permission per streaming site; holds the film and asks to WIRE up |
| 0.2.1 | 2026-12-06 | Server closes a Watch with the film position; rejoin the same title within 15 minutes; quiet Watches close after 20 minutes |
| 0.2.2 | 2026-12-06 | Film leader countdown before the film |
| 0.3.1 | 2026-12-07 | Splice start waits for every armed member |
| 0.3.2 | 2026-12-07 | Talks to scenapse.fly.dev |
| 0.3.3 | 2026-12-07 | QA fixes |
| 0.3.5 | 2026-12-07 | A Watch ends after 90 s paused in the credits |
| 0.3.6 | 2026-12-07 | Rack alerts and badge |
| 0.3.8 | 2026-12-08 | Consent gate; Privacy, Help and Account links |
| 0.3.9 | 2026-12-08 | Report a bug |
| 0.3.10 | 2026-12-08 | Netflix loop fix |
| 0.3.11 | 2026-12-08 | Real film names; retitle |
| 0.3.12 | 2026-12-08 | One Watch per tab; next episode; more services; shadow DOM players |
| 0.3.13 | 2026-12-08 | Cleaner titles; titles learned from the crowd |
| 0.3.14 | 2026-12-11 | One icon everywhere (superseded by 0.3.17) |
| 0.3.15 | 2026-12-11 | Film leader drawn above modal viewers |
| 0.3.16 | 2026-12-12 | Media file names cleaned into titles |
| 0.3.17 | 2026-12-12 | Cut-out cassette icons and link card |
| 0.3.18 | waiting | Never alters a non-streaming site |
| 0.3.19 | waiting | Version line in the popup |
| 0.3.20 | waiting | One device row per browser install, kept across sign-outs (bug sweep) |
| 0.3.21 | waiting | Version in every ping; an "Update to" link in the popup when the site serves a newer extension |

## Apps

| Date | What changed |
|---|---|
| 2026-12-06 | Android app (Capacitor shell, native foreground recorder, Wear OS) and iPhone with Apple Watch app (built and installed from the Mac with a free Apple ID: 7-day expiry, own devices only) |
| 2026-12-07 | Welcome screen; live screen updates; opt-in local alerts when a REelVIEW is ready |
| 2026-12-10 | "Update available" on Android and iPhone; live screen updates on iPhone; the whole iOS app in the repository (PR 21) |
| 2026-12-11 | iOS live-update test marker (remove after the real-device check) |
| waiting | "Version 1.0 (build)" in Profile; Android builds numbered by date and hour; each ping carries the app's and the Wear OS watch's version; cold-start and sign-out fixes (bug sweep) |

## Before the repository

| Date | Step |
|---|---|
| 2026-11-18 to 11-21 | Idea search; body-verified film reviews chosen ([ORG](decisions/ORG.md)) |
| 2026-11-19 to 11-25 | Field tests: Sintel, Tears of Steel, The Conjuring, Rock On!! ([SEN](decisions/SEN.md)) |
| 2026-11-22 | Proposal submitted |
| 2026-11-24 | Name: Scenapse |
| 2026-11-26 | Build starts, website first |
| 2026-11-27 to 12-04 | Landing builds v1 to V1.3 |
| 2026-12-05 | Full build v1: four pages |
| 2026-12-06 | V2, then V3; extension 0.2; Android and iPhone apps |
| 2026-12-07 | Repository created; first deploy on Fly.io |
| 2026-12-12 | Course project submitted; seq 136 live |
| 2026-12-13 | Decision map (this folder) |
