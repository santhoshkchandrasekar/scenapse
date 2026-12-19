# REC · Recorders and native apps

Phone, smartwatch and web recorders, and the Android and iOS apps that carry them. The apps are thin native shells around the same web screens as the site (see [ARCHITECTURE](../ARCHITECTURE.md)).

Status words: `TAKEN` decided and in force · `RULE` standing constraint · `REJECTED` deliberately not done · `SUPERSEDED` replaced (see link) · `PARKED` maybe later · `OPEN` waiting on a decision · `LESSON` learned the hard way.

## Why native apps at all

### REC-01 · Native recorders, because browsers stop sensors with the screen off `TAKEN` · 2026-12-06 · Santhosh
A page that is hidden or locked gets no motion events, so a pocket recording in a browser needs the screen on. Native apps record with the screen off.
- Superseded: "no native app if the mobile browser can record" (2026-11-22) and "on-screen browser recorder for the demo".

### REC-02 · Android = Capacitor shell + native foreground recorder `TAKEN` · 2026-12-06 · Santhosh
The V3 screens are bundled in the app; the recorder is a native foreground service.
- Rejected: a Trusted Web Activity wrapper (cannot record with the screen off).

### REC-03 · iPhone + Apple Watch app `TAKEN` · 2026-11-25 (decision), built 2026-12-06 · Santhosh
SwiftUI shell (iOS 17, watchOS 10, portrait) serving the same bundled screens through a shim that mimics the Android bridge, so one set of web files runs on both. The watch runs a workout session for dense heart rate plus 50 Hz wrist motion. Built on a teammate's Mac with a free Apple ID (7-day installs, own devices only, no push).
- `PARKED` TestFlight ($99 programme) until after the course.

### REC-04 · iPhone users without the app use the website recorder `TAKEN` · 2026-12-07 21:17 · Santhosh
Safari, Add to Home Screen, sign in, record at /record. The page must stay open (Do Not Disturb, no power button, no app switching; locking pauses recording). Open the page before pressing play.
- Settle cut: recording counts only after the phone is settled in the pocket (5 s within 12° of the mean tilt and shake under 0.6 m/s²; a 35° tilt change in the first 90 s restarts it). Rows before the cut are never uploaded. Not yet tested on a real iPhone.

## How a recording starts and stops

### REC-05 · Start with a double tap on the pocket `TAKEN` · 2026-12-07 · Santhosh
"Watch detected" on the phone; pocket it; knock twice. Thresholds are guesses until his phone's knock log is analysed (`OPEN`).

### REC-06 · Record through the credits `TAKEN` · 2026-12-06, refined 2026-12-11
Stops 5 min after the film ends plus 2 min of the phone being set down, hard maximum 20 min after the end. Nothing waits for "recording ended".

### REC-07 · Recorders built to survive failure `TAKEN` · 2026-12-07 · Santhosh ("good enough for any failures")
Android: separate sensor, disk and network threads; rows journaled every 2 s, 30 s chunks; resume the same take after a kill; sensor watchdog (3 s stall re-registers); wake-lock re-acquire; Bluetooth heart-rate reconnect; shareable health diary; one clock anchor per Watch; 5 h cap. Wear OS: acknowledge before delete, a chunk counter that never restarts, stops after 30 min of phone silence. iOS: mirrored watch workout keeps the iPhone app awake; off-screen holes backfilled from the motion history.
- Bugs this fixed: a restarted watch reused chunk numbers and overwrote earlier chunks; a failed disk write lost 30 s; Wear OS deleted chunks after a best-effort message.
- Upload contract v1: sequence number per stream, clock offset from /api/time every 5 min; rejected chunks are parked, never deleted.
- Not built: a loose-pocket check (needs real data).

## Consent, alerts, updates

### REC-08 · Consent before any recording `RULE` · 2026-12-07
Consent screen before anything records. Pulse off: no Bluetooth heart rate and no body-sensor permission ask. Voice off: the mic is refused. 401: sign out, stop, drop pending. 403 consent needed: hold the chunk.

### REC-09 · Ready alerts are local notifications, opt-in `TAKEN` · 2026-12-07 21:55 · Santhosh
Asked at sign-up, off by default; the recorder shows one local notification per finished REelVIEW or Splice, once. No push service (Firebase) for now. Gaps: no in-app switch to change the choice later; accounts made on the website are never asked (`OPEN`).

### REC-10 · Screens update without a reinstall `TAKEN` · 2026-12-07
Apps pull a signed bundle of the web screens from the host (manifest + sha256). A staged bundle applies within 90 s of start or after 2 min away, **never while recording**. A bundle that needs newer native code waits (min_native).

### REC-11 · "Update available" for native changes `TAKEN` · 2026-12-10
GET /api/app/latest compared with the app's build; "A newer Scenapse app is out." with Get it; dismiss hides it for 24 h. Build numbers are yyyymmddHH.
- `LESSON` (2026-12-14) Android CI did not follow this: it numbered builds 100 + the run number, below the laptop build phones have, so its APKs would be refused over the installed app and never announced. Fixed by [OPS-17](OPS.md).
- `RULE` (iOS, 2026-12-11) bump the build number only when native code changes, otherwise every install is told to reinstall.

### REC-12 · Every V3 publish is carried into both apps `RULE` · 2026-12-07 · Santhosh
And a signed-out person with no account can use "Pick it up" in the app, exactly like the website (2026-12-09).

### REC-13 · Splice host controls in the app `TAKEN` · 2026-12-07
The host sees "X just joined" and can "Take X out"; the removed friend sees "The host took you out of this Splice." and their recorder stops.

## Open
- `OPEN` Google Play: a new signing key (one uninstall for everyone, planned in [OPS-19](OPS.md)), closed test of 12 testers for 14 days, foreground-service declaration. Android developer verification will block sideloaded debug builds from 2027 (already enforced in some countries from 2026-09-30).
- `OPEN` Real-device proof: full-film recording, battery, watch start, iPhone motion behind the lock screen, HealthKit on a free account.
- `OPEN` The iOS live-update test marker (an iOS-only pill shipped in PR 22) is still live; remove it after the real-device check.
