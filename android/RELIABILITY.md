# Scenapse recorders: what can go wrong, and what the apps now do about it

Written Dec 7 2026 for the native build that ships in the last install. Goal: a two-hour Watch never loses data.

**Status of the code.** Android and Wear OS: written, the disk and resume logic passes 32 off-device unit tests (`android/tools/test/DurableTest.java`), the parts that touch Android itself still need the laptop compile and a real phone. iPhone and Apple Watch: written, never compiled (no Mac here); Harrish's Xcode is the first compiler to see it. Nothing in this file has been run on a real device yet. The test column is what proves each row.

## The design in five lines

1. **Readings reach the disk within 2 seconds.** Before, 30 seconds lived in memory and died with the app.
2. **The Watch itself is saved.** A killed app comes back into the same take, with the next chunk number, not a second recording.
3. **Sensors, disk and network never wait for each other** (Android: three threads). Before, one slow upload could stall the sensor queue.
4. **Nothing is deleted until the next link in the chain has confirmed it**: phone to server (HTTP 200), watch to phone (acknowledgement).
5. **Every stall, restart and loss is written to a diary** on the phone (`wire-health.csv`), so after a film we know what happened instead of guessing.

## Failure table

| # | Cause | How it is detected | Recovery | How to test |
|---|---|---|---|---|
| 1 | **Android kills the app mid-film** (Samsung and other makers' battery managers, low memory). dontkillmyapp lists Samsung as blocking background work unless the app is excluded from battery optimisation, and says there is no fix on the developer side. | The service is gone; the saved session still says "active". | Android restarts the service (`START_STICKY`) and it resumes the same take. Android only allows that restart from the background for apps exempt from battery optimisation (Android docs), so the app can now show the one-tap system dialog (`requestBatteryExemption`). If the restart is refused, a notification asks for one tap; opening the app also resumes. At most 2 s of readings are lost. | During a recording run `adb shell am kill app.scenapse.android`, then `am force-stop`. Check the take id is unchanged, chunk numbers continue, and the diary shows `resume`. |
| 2 | **Sensors go quiet with the screen off** (what killed the Samsung S24 Ultra run in November). Motion sensors are non-wake-up: Android's own sensor docs say the app must hold a partial wake lock to keep getting them with the screen off. | Watchdog: no motion reading for 3 s. Gaps over 250 ms are counted from the readings' own time stamps (`gaps`, `gapMs`, `maxGapMs`, `hz` in status). | Wake lock checked every 30 s and re-acquired; sensors are unregistered and registered again; after 3 failed tries the phone screen says so. Recording is a foreground service of type health, which has no time limit on Android 15+. | Record 20 min, screen off, in a pocket, with battery set to Optimised and then Unrestricted. Read `gaps` and `hz` at the end: expect 0 gaps and about 100 Hz. |
| 3 | **A slow or dead network stalls the sensors** (found in our own code: uploads and pings ran on the sensor thread, with 8 to 20 s timeouts). | Would have shown as gaps exactly when Wi-Fi drops. | Network moved to its own thread. Chunks queue on disk and go up when the connection returns; never deleted before a 200. | Start a Watch, turn on airplane mode for 10 min, turn it off. Expect 0 gaps, `pending` rises then drains to 0. |
| 4 | **Storage full.** Before, a failed write threw the 30 s away. | The write fails; free space is read every 30 s (warning under 200 MB). | Rows stay in memory (up to about 20 min of motion) and are written when space returns; only past that are the oldest dropped, and counted (`droppedRows`). | Unit-tested (disk refuses, then recovers; half-written file rolled back). On a phone: fill storage, record, free space. |
| 5 | **Bluetooth heart-rate strap drops out**, or Bluetooth is switched off. | Disconnect callback; or connected but silent for 20 s. | Android reconnects by itself (autoConnect); if still lost after 90 s the connection is torn down and rebuilt, and so on until it is back. | Walk out of range for 2 min and back; switch Bluetooth off and on. Diary shows `hr-lost` then `hr-on`. |
| 6 | **Wear OS watch chunk lost on the way to the phone.** Android's docs call watch messages "best effort" with "no retry", and they do not carry more than 100 KB. Before, the watch deleted a chunk as soon as it was handed to the radio. | The phone acknowledges each chunk only once it is on the phone's disk. | The watch deletes on acknowledgement only and resends every minute. Chunks are cut before they reach the size limit. Sending has its own thread. | Put the phone in airplane mode for 5 min during a recording, then back. Watch folder empties; server has every chunk once. |
| 7 | **Watch app restarts mid-film and reuses chunk numbers.** The server stores a chunk as take/number, so a reused number overwrote an earlier chunk. | Found by reading the upload contract. | Watches (Wear OS and Apple) now number chunks with one counter that never restarts. The phone keeps its counters in the saved session. | Force-stop the watch app mid-recording, start again; check the server has both halves. |
| 8 | **Watch never starts, or never stops**, because the single start or stop message was missed. | No watch data on the phone. | The phone repeats "start" every 30 s as a heartbeat. A Wear OS watch that hears nothing for 30 min stops itself. | Start a Watch with the watch out of range, bring it back: it starts within 30 s. |
| 9 | **iPhone locks or the app leaves the screen** (power button, a call, another app). iOS only gives motion to an app that is awake; Apple's engineers say motion apps stay awake in the background through a workout session, location or audio. | App-left-screen events; rows received while away are counted. | (a) With an Apple Watch: the watch mirrors its workout session to the iPhone (iOS 17), which wakes the iPhone app. (b) No watch, iOS 26+: the iPhone runs its own workout session, discarded afterwards. (c) Otherwise: the system's own recorder (CMSensorRecorder, 50 Hz) fills the hole afterwards as separate `-bk` chunks. | Lock the iPhone for 3 min mid-recording in each setup. Diary line `on-screen` says how many rows arrived while locked. **This is the least proven row: it needs Harrish's Mac and a real iPhone.** |
| 10 | **iOS removes the app from memory**, or it crashes. | Saved session still says "active" at the next launch. | Half-written parts become chunks; the same take resumes when the app is opened within 3 hours. On the watch, watchOS relaunches the app and the workout session is recovered. | Kill the app from the app switcher mid-recording, reopen. |
| 11 | **Apple Watch workout session ends by itself** (another workout app, watchOS decision). Before, that ended the recording. | Session delegate reports ended or failed while the Watch is on. | Saves what it has and starts a new session, at most 3 times in 10 minutes. | Start a workout in Apple's Workout app during a recording. |
| 12 | **Clock trouble.** The phone corrects its clock mid-film; a phone stamps sensor readings on an odd clock; the device sleeps. | Android: sensor clock compared with the system's once per Watch. iPhone: offset re-measured when it moves by more than 0.5 s. | Android: one clock anchor for the whole Watch, kept across a restart; the server offset is measured on that same anchor. iPhone: re-anchors after a sleep and counts it. | Change the phone's time by 2 minutes mid-recording: row times must not jump on Android. |
| 13 | **Phone call, low battery, battery saver, phone out of the pocket.** | Call state, battery level, saver mode and the proximity sensor are read during the Watch. | Recording continues through all of them; each is written to the diary and shown in status (`inCall`, `batteryPct`, `powerSave`, `pocket`), so a strange stretch in the Reel can be explained. | Call the phone mid-recording; take it out of the pocket. |
| 14 | **Signed out, or the server refuses a chunk.** | HTTP 401, or another 4xx. | Chunks stay on the phone. Refused ones are parked and retried without a Watch id every 5 min. Files with names the app does not recognise are parked too, never deleted. | Already covered by the backend tests; unchanged in spirit, now also covers odd file names. |

## Not solved by code

- **A loose pocket ruins the pulse signal.** No app setting fixes this. The honest fix is a 20-second fit check at WIRE up that looks for the heartbeat band before the film starts. It needs a threshold tuned on real pocket data, so it is proposed, not built.
- **iPhone without a watch on iOS 17 to 25** still has to keep the app open and the screen on (black, dimmed). The backfill gives 50 Hz accelerometer only for any time away: enough for movement, thin for pulse.
- **An Apple Watch workout session moves the Activity rings.** Apple's engineers confirm there is no other way to read pulse every few seconds.
- **Google Play** restricts the battery-exemption permission to some kinds of app. It is fine for the course install; a Play review may ask for it to be removed (one manifest line).
- **Force stop** in Android settings, or a phone that powers off: nothing can restart by itself. Data up to the last 2 s is on disk and goes up the next time the app opens.

## Device test plan (30 minutes per phone)

1. Battery: Unrestricted (use the new dialog). Start a Watch with a 25-minute video.
2. Minute 3: airplane mode on. Minute 8: off.
3. Minute 10: `adb shell am kill app.scenapse.android` (iPhone: swipe the app away, reopen).
4. Minute 14: phone call for 30 s. Minute 17: take the phone out of the pocket for 20 s.
5. Minute 20: walk the strap or watch out of range for 2 min.
6. End. Share the recording diary. Pass = one take id, chunk numbers with no repeats, 0 `droppedRows`, gaps only at step 3 (2 s or less on Android), `pending` back to 0.

## Sources

- Android foreground service types and their prerequisites: https://developer.android.com/develop/background-work/services/fgs/service-types
- Background start restrictions and the battery-optimisation exemption: https://developer.android.com/develop/background-work/services/fgs/restrictions-bg-start
- Foreground service time limits (dataSync and mediaProcessing only): https://developer.android.com/develop/background-work/services/fgs/timeout
- Non-wake-up sensors and the partial wake lock: https://source.android.com/docs/core/interaction/sensors/suspend-mode
- Samsung battery managers: https://dontkillmyapp.com/samsung
- Wear OS message limits ("best effort", no retry, 100 KB): https://developer.android.com/training/wearables/data/client-types
- Galaxy Watch heart rate with the screen off (wake-up sensor, health service): https://developer.samsung.com/galaxy-watch/blog/en-us/2026/04/23/continuous-heart-rate-tracking-on-galaxy-watch-even-with-the-screen-off
- Core Motion in the background (Apple DTS engineer): https://developer.apple.com/forums/thread/841001
- Workout sessions on iPhone, iOS 26 (WWDC 2025 session 322): https://developer.apple.com/videos/play/wwdc2025/322
- Workout sessions, background running and crash recovery on Apple Watch: https://developer.apple.com/documentation/healthkit/running-workout-sessions
- Mirroring a watch workout to the iPhone (WWDC 2023 session 10023): https://developer.apple.com/videos/play/wwdc2023/10023/
- CMSensorRecorder: https://developer.apple.com/documentation/coremotion/cmsensorrecorder
- Pulse sampling needs a workout session and moves the rings (Apple DTS engineer): https://developer.apple.com/forums/thread/810690
- When to delete a file after a WatchConnectivity transfer: https://developer.apple.com/forums/thread/735225
