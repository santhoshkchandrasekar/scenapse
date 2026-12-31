# Open

Everything waiting on a decision, a check or a ship word, as of 2026-12-22. When an item closes, move its outcome into the brick entry it points to and delete the line here. Business items for a public launch live in the owner's private plan ([LCH-10](decisions/LCH.md)).

## Waiting on the owner's ship word

- See the rows in [CHANGELOG](CHANGELOG.md#waiting-to-ship), as of 2026-12-22.

## Only the owner can do

- Add the Android signing key to the repository's secrets and run the Android workflow once. Until then CI publishes no Android release; installed apps keep working and still get screen updates ([OPS-19](decisions/OPS.md), [SETUP](SETUP.md)).
- Add the AI keys to the repository's secrets for the weekly AI regression. It is capped per run and stays off without them ([OPS-08](decisions/OPS.md), [SETUP](SETUP.md)).

## Waiting on the owner's decision

| Item | Where |
|---|---|
| One signature gradient | [BRD-06](decisions/BRD.md) |
| Watcher habits vs no viewer types | [CPT-16](decisions/CPT.md) |
| Hero line "You walk out of a film..." while the product is mainly streaming | [LND-05](decisions/LND.md) |
| Three turns per Reel vs honest to scale | [CAS-07](decisions/CAS.md) |
| Unspooled Splice reel as a "clean score" | [CAS-13](decisions/CAS.md) |
| SpliceReel colour | [APP-15](decisions/APP.md) |
| Removing the iOS live-update test marker (after the real-device check) | [REC](decisions/REC.md) |
| Deleting old merged `sync-round-*` branches and `site-download-buttons` | Repository housekeeping |

## UI work

- Dialogs become a title plus one short line per option ([BRD-13](decisions/BRD.md), [APP-16](decisions/APP.md)).
- The House Splice row and the "left this Splice" note need a real UI treatment ([APP-14](decisions/APP.md)).
- A "put back in my Rack" control ([APP-16](decisions/APP.md)).
- Introspect waves at 1366x650, in lights on, on real phones, in Safari and on the Android speech path ([CAS-19](decisions/CAS.md)).
- Confirm the current state of the calm iPhone landing ([LND-07](decisions/LND.md)).
- Closing-film keys from 36 to 44 px; real-phone, WebKit and by-ear checks ([LND-16](decisions/LND.md)).
- Confirm whether the one-liner board above the Rack was built ([APP-09](decisions/APP.md)).
- Lights Off: about 15 surfaces sit within 1.25:1 of the page background and blend into it, among them the Ready to WIRE panel, the Report a bug and consent sheets, the pronunciation card and the open phone strip. Seq 141 fixed the open View's card and its Overdub field ([CAS-21](decisions/CAS.md)).
- At 360 px wide, a Splice row with avatars cuts its film title and wraps its date (seen in seq 140 and 141).
- Unverified since 2026-12-08: Continue in sign-up needs phone and extension (only "Finish later" exits); the watch button can loop; Phone and Earbuds chips do nothing; the get-app badge can cover text; a harmless view-transition error.

## Checks on real devices and live data

- Nothing from seq 147 to seq 155 has been tried on a real iPhone, and the iPhone compile check has not had a Mac to run on since seq 149.
- A password reset email has not yet been seen to arrive in a real inbox.
- A laptop that sleeps or goes offline for 20 minutes in the middle of a film closes its Watch; the rest of the film is not kept.

- Nothing from the 2026-12-19 ships has been tried on a real phone yet: the Rack on a cold start, Ready to WIRE with this phone first ([UI-27](decisions/UI.md)), the version line in Profile, the count as the Rack filter ([APP-19](decisions/APP.md)), an open View ([CAS-21](decisions/CAS.md)).
- On a laptop, "This browser" comes first only once the installed extension is 0.3.22; not checked yet ([UI-27](decisions/UI.md)).
- Full-film recording, battery, watch start, iPhone motion behind the lock screen, HealthKit on a free account ([REC](decisions/REC.md)).
- Knock thresholds are guesses until a real knock log is analysed ([REC-05](decisions/REC.md)).
- The live title match for "Caminandes - Gran Dillama": the title retry is live (PR 38), the match is not checked yet ([EXT-07](decisions/EXT.md)).
- The first viewer of a new title sees "This film" until the player shows its name ([EXT-07](decisions/EXT.md)).
- Logged-in checks of each streaming site's selectors; a hidden tab cannot be tested headless.
- A backup restore has never been tested ([BE](decisions/BE.md)).
- A real lid on a real laptop mid-film, for 5 and for 30 minutes, alone and with the phone recording: the Watch must carry on as one, and the Reel must show the sleep as a break ([BE-17](decisions/BE.md)). Tried only in a stopped Chromium so far.

## AI

- More real Watches before any claim beyond "works on one real Watch" ([AI](decisions/AI.md)).
- Film Reader on real subtitles for films outside the hand-checked library: one paid run on a real outside film, on the live server ([AI-29](decisions/AI.md), [AI-30](decisions/AI.md)).
- Series episodes have no catalogue or subtitle search; a film with no subtitles anywhere gets no REelVIEW (a map by time alone is proposed) ([AI-30](decisions/AI.md)).
- An OpenSubtitles account on the host (`OPENSUBTITLES_USER`, `OPENSUBTITLES_PASS`): without it the whole server gets 5 subtitle downloads a day ([AI-30](decisions/AI.md)).
- Footing computed in code, not chosen by the writer.

## Data and operations

- Move analytics to BigQuery or a similar warehouse once there are many viewers, de-identified events only ([OPS-14](decisions/OPS.md)).

## Before a public launch

- Apple Developer Program and TestFlight ([LCH-01](decisions/LCH.md)). The upload job and the privacy manifests are in place ([OPS-21](decisions/OPS.md)); what is left is the account, the four values in [SETUP](SETUP.md) step 6, and the first upload.
- Chrome Web Store listing ([LCH-02](decisions/LCH.md), [EXT-12](decisions/EXT.md)).
- Google Play: a new signing key, the closed test and developer verification ([LCH-04](decisions/LCH.md), [REC](decisions/REC.md), [OPS-19](decisions/OPS.md)).
- Booked Watches ([APP-20](decisions/APP.md)): blocking and reporting a viewer before seat invites widen.
- Notifications ([APP-21](decisions/APP.md)): the native part (level 2) needs a new Android and iPhone build and a try on real phones; Android delivers a reminder a few minutes late while the phone sleeps (no exact-alarm permission is asked for). Push for the Android app is built ([BE-27](decisions/BE.md), [APP-57](decisions/APP.md)) and waits for the Firebase project, its two files ([SETUP](SETUP.md) step 4b), a new Android build and a try on a real phone. A closed iPhone app (Apple push) and a closed browser (web push) still hear nothing but reminders: not built.
- Film data licences for TMDB and OpenSubtitles, and TMDB's credit line on the site ([LCH-06](decisions/LCH.md), [CAS-01](decisions/CAS.md)).
- Health data law: consent, policy, processor agreements ([LCH-07](decisions/LCH.md)).
- Paid, no-training model tiers for body data ([LCH-08](decisions/LCH.md)).
- Licence status of studio stills and clips on the landing ([LND-10](decisions/LND.md)).
- A consent design before AUTO-WIRE ([LCH-03](decisions/LCH.md)).
