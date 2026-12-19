# Open

Everything waiting on a decision, a check or a ship word, as of 2026-12-14. When an item closes, move its outcome into the brick entry it points to and delete the line here. Business items for a public launch live in the owner's private plan ([LCH-10](decisions/LCH.md)).

## Waiting on the owner's ship word

- Approved, waiting for the push: touch icon, Android Rack fix, extension 0.3.18, site seq 137 with the version line (extension 0.3.19), site seq 138.
- Waiting for the owner's word: the bug sweep (extension 0.3.20), site seq 139, the versions audit (extension 0.3.21) and these docs. Details in [CHANGELOG](CHANGELOG.md#waiting-to-ship).

## Waiting on the owner's decision

| Item | Where |
|---|---|
| One signature gradient | [BRD-06](decisions/BRD.md) |
| Watcher habits vs no viewer types | [CPT-16](decisions/CPT.md) |
| Hero line "You walk out of a film..." while the product is mainly streaming | [LND-05](decisions/LND.md) |
| Three turns per Reel vs honest to scale | [CAS-07](decisions/CAS.md) |
| Unspooled Splice reel as a "clean score" | [CAS-13](decisions/CAS.md) |
| SpliceReel colour | [APP-15](decisions/APP.md) |
| Cassette colours from TMDB posters | [CAS-01](decisions/CAS.md) |
| Closing films kept out of the app bundles | [LND-16](decisions/LND.md) |
| Removing the iOS live-update test marker (after the real-device check) | [REC](decisions/REC.md) |
| Deleting old merged `sync-round-*` branches and `site-download-buttons` | Repository housekeeping |

## UI work (paused for the submission, resumes on his word)

- Dialogs become a title plus one short line per option ([BRD-13](decisions/BRD.md), [APP-16](decisions/APP.md)).
- The House Splice row and the "left this Splice" note need a real UI treatment ([APP-14](decisions/APP.md)).
- A "put back in my Rack" control ([APP-16](decisions/APP.md)).
- Introspect waves at 1366x650, in lights on, on real phones, in Safari and on the Android speech path ([CAS-19](decisions/CAS.md)).
- Confirm the current state of the calm iPhone landing ([LND-07](decisions/LND.md)).
- Closing-film keys from 36 to 44 px; real-phone, WebKit and by-ear checks ([LND-16](decisions/LND.md)).
- Confirm whether the one-liner board above the Rack was built ([APP-09](decisions/APP.md)).
- Unverified since 2026-12-08: Continue in sign-up needs phone and extension (only "Finish later" exits); the watch button can loop; Phone and Earbuds chips do nothing; the get-app badge can cover text; a harmless view-transition error.

## Checks on real devices and live data

- Full-film recording, battery, watch start, iPhone motion behind the lock screen, HealthKit on a free account ([REC](decisions/REC.md)).
- Knock thresholds are guesses until a real knock log is analysed ([REC-05](decisions/REC.md)).
- The live title match for "Caminandes - Gran Dillama" after extension 0.3.16 ([EXT-07](decisions/EXT.md)).
- The first viewer of a new title sees "This film" until the player shows its name ([EXT-07](decisions/EXT.md)).
- Logged-in checks of each streaming site's selectors; a hidden tab cannot be tested headless.
- A backup restore has never been tested ([BE](decisions/BE.md)).

## AI

- More real Watches before any claim beyond "works on one real Watch" ([AI](decisions/AI.md)).
- Film Reader on real subtitles for films outside the hand-checked library.
- Footing computed in code, not chosen by the writer.
- MLOps pieces being built ([OPS-15](decisions/OPS.md), [AI-26](decisions/AI.md)).

## Data and operations

- Move analytics to BigQuery or a similar warehouse once there are many viewers, de-identified events only ([OPS-14](decisions/OPS.md)).
- One version line everywhere goes live with the version line and the versions audit ([OPS-16](decisions/OPS.md) to [OPS-18](decisions/OPS.md)).
- Once the versions audit is on `main`, the owner adds the Android signing key to the repository's secrets and runs the Android workflow once. Until then CI publishes no Android release ([OPS-19](decisions/OPS.md), [SETUP](SETUP.md)).

## Before a public launch

- Apple Developer Program and TestFlight ([LCH-01](decisions/LCH.md)).
- Chrome Web Store listing ([LCH-02](decisions/LCH.md), [EXT-12](decisions/EXT.md)).
- Google Play: a new signing key, the closed test and developer verification ([LCH-04](decisions/LCH.md), [REC](decisions/REC.md), [OPS-19](decisions/OPS.md)).
- Film data licences for TMDB and OpenSubtitles ([LCH-06](decisions/LCH.md)).
- Health data law: consent, policy, processor agreements ([LCH-07](decisions/LCH.md)).
- Paid, no-training model tiers for body data ([LCH-08](decisions/LCH.md)).
- Licence status of studio stills and clips on the landing ([LND-10](decisions/LND.md)).
- A consent design before AUTO-WIRE ([LCH-03](decisions/LCH.md)).
