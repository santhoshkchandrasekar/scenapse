# Scenapse Android app

The V3 site inside a Capacitor 9 shell, plus one native part the browser can't do: a pocket
recorder that keeps the motion sensors running with the screen off.

## What is in here

| Path | What it is |
|---|---|
| `android/app/src/main/java/app/scenapse/android/RecorderService.java` | Foreground service (type `health`). Accelerometer at 100 Hz plus linear acceleration and gyroscope, a partial wake lock, a CSV chunk every 30 s in the same columns as the web recorder, uploads to `POST /api/recordings`. Chunks are saved on the phone first and retried, so a dropped connection loses nothing. Pings `/api/devices/ping` every 10 s and stops 15 s after the laptop ends the Watch. Notification "WIREd · Recording" with an End Watch button. |
| `.../WireRecorderPlugin.java` | JS bridge `Capacitor.Plugins.WireRecorder`: `start({server, token, watchId})`, `stop()`, `status()`, `batteryStatus()`, `openBatterySettings()`, event `status`. |
| `web-app/app-record.html` | The recorder screen: sign in (server address, WatcherName, password), Ready to WIRE card (film from the laptop, battery state), WIRE up, the black pocket screen (one dim line, slow pulse, press and hold to end), Watch recorded. |
| `web-app/app-bridge.js` | Added to every V3 page in the app only. Turns the phone row of the Ready to WIRE sheet into "This phone · WIRE up", and shows a small "WIREd · Recording" pill on any page while recording. Does nothing on the web. |
| `web-app/index.html` | App start: opens the Room. The landing page is kept as `landing.html`. |
| `tools/copy-web.js` | Builds `www/` from the V3 site + `web-app/`. |
| `.github/workflows/android-debug.yml` | Optional: builds a debug APK on GitHub. Not run yet. |

| `.../HrParse.java` | Parses the standard Bluetooth heart-rate message, including beat-to-beat (RR) intervals. Unit-tested. |
| `.../WearBridge.java` | Phone side of the watch app: tells the watch when a Watch starts and ends, receives its chunks. |
| `wear/` | **Scenapse for Wear OS** (Galaxy Watch 4 and later, Pixel Watch): one-button watch app recording pulse (wake-up heart-rate sensor, keeps going with the screen off) and wrist motion at 50 Hz, sent to the phone every 30 s. Chunks wait on the watch if the phone is out of reach. |

The V3 site itself is not edited.

## What records the Unspoken

| Source | What it gives the AI core | How | Status |
|---|---|---|---|
| Phone in the pocket | Stillness, shifts, jolts, pocket pulse (BioPhone method) | Accelerometer 100 Hz + gyroscope, screen off | Built |
| Bluetooth heart-rate sensor | Pulse every beat, plus beat-to-beat intervals (HRV) on straps that send them | Standard Heart Rate service; pick it once in the recorder | Built. Works with chest straps (Polar, Garmin, Wahoo) and watches that broadcast heart rate (many Garmin, Polar, Coros, Amazfit models have a broadcast mode). Galaxy Watch and Pixel Watch do not broadcast it themselves: use the Wear OS app |
| Wear OS watch | Pulse about once a second, wrist motion 50 Hz (jolt, hand to face, clap, tapping along, reach) | `wear/` app, same signing key as the phone app | Built, needs a real watch test. Open the app on the watch once; after that a phone WIRE up starts it, or a tap on the watch notification does if Android blocks a background start |
| Earbuds | Head turns and nods | Android 13+ head-tracker sensor, recorded only if the earbuds expose one to apps | Built, but expect it to be off on most earbuds. Android's head-tracker standard is mainly used for spatial audio; whether ordinary apps are shown the sensor is not documented, and Galaxy Buds and AirPods do not use it on Android. AirPods head motion is an iPhone-only API (Apple CMHeadphoneMotionManager), so it belongs to the iOS app |
| Apple Watch | | | Not on Android. It only pairs with an iPhone; that is the iOS app's job |

Each source is its own CSV stream: `phone` (motion), `watch` (`-hr` from a strap, `-whr` and `-wrist` from the Wear OS app),
`earbuds` (`-head`). The backend files them under the Cassette's `unspoken.phone`, `unspoken.watch` and `unspoken.earbuds`.
The backend's `/api/recordings` takes a new optional `source` field for this (phone, watch or earbuds); older uploads are unchanged. To take a newer V3 (the phone redesign), run the sync again.

## Build it on the laptop (Windows)

1. Install Node 24 or newer, and Android Studio 2026.1.4 or newer (Capacitor 9 needs both). In Android
   Studio's SDK Manager, install Android SDK Platform 37.
2. Put the V3 site next to this folder, or pass its path:
   ```powershell
   cd "Android App"
   npm install
   node tools\copy-web.js "..\Full Build V3\site"
   npx cap sync android
   npx cap open android
   ```
3. To build the watch app too: in Android Studio pick the `wear` run configuration with the watch connected
   (Wi-Fi debugging on the watch). Phone and watch apps must be signed with the same key.
4. In Android Studio: plug in the phone (Developer options, USB debugging on), press Run.
   Or Build > Build App Bundle(s) / APK(s) > Build APK(s), and send the APK to teammates.
5. An APK you hand to people needs a version code above the one on their phones, or Android refuses it
   (docs/VERSIONS.md). Build it from PowerShell in `android\android` of the repository instead:
   ```powershell
   python ..\..\tools\versions.py android-env --ps | Invoke-Expression
   .\gradlew :app:assembleDebug :wear:assembleDebug
   ```

## Use it

1. Laptop: run the backend and the Cloudflare tunnel (see `Backend\README.md`). Note the https address.
2. Phone: open Scenapse, Room, the Ready to WIRE bar, "This phone". Sign in with the tunnel address.
3. Tap "Let Scenapse run in the background" once and set Scenapse to **Unrestricted**
   (Samsung: Settings > Apps > Scenapse > Battery). This is the fix for the Conjuring failure.
4. Start the film on the laptop, press WIRE up, pocket the phone (snug, screen to the leg). The screen
   can go off. It ends itself after the film, or press and hold.

## Checked so far

- The heart-rate parser passed its unit test (8-bit and 16-bit bpm, energy field, RR intervals).
- Watch, strap and earbud chunks went through the real upload code to the updated backend: all 200, filed
  under the right source in the Cassette JSON; an unknown source is refused (422); backend tests pass.
- All Java files (phone and watch) compile against the real Android 17 framework (API 37) with stand-ins for the
  Capacitor and AndroidX classes. A full Gradle build has not run: the cloud machine can't download
  the Android SDK. The first real build is on the laptop.
- The upload code ran against the real backend: a 3,000-row chunk returned 200, landed in
  `recordings/<viewer>/<take>/00000.csv`, attached itself to the open Watch, and showed up in the
  Cassette JSON. A wrong token returns 401 and the chunk stays on the phone.
- The recorder screen ran in a phone-sized browser with a stand-in plugin: sign in, film shown from
  the laptop, WIRE up, pocket screen, Watch recorded. No console errors on the Room with the bridge.
- **Not tested on a real phone yet.** Open questions: whether Samsung keeps sensors at 100 Hz with the
  screen off under a wake lock (expect yes when Unrestricted), and battery use over a 2 hour film.

## Before Google Play (Santhosh or a teammate must do these)

- Play Console personal developer account (one-time registration fee and ID verification).
- Personal accounts made after 13 Nov 2023 must run a closed test with at least 12 testers opted in
  for 14 days in a row before production. A tester who leaves restarts their count.
- Upload key: create a keystore in Android Studio (Build > Generate Signed Bundle), keep it off
  GitHub and backed up, and enrol in Play App Signing.
- Foreground service declaration in Play Console (App content): description, what breaks if it's
  interrupted, and a video of starting a recording. Risk: Play lists the `health` type for fitness-style
  health data sync; Scenapse may be asked to justify it or switch to `specialUse`.
- Turn off `usesCleartextTraffic` in the manifest and use only https servers.
- A privacy policy URL (motion data is sensitive), and the Data safety form.

For the course demo none of this is needed: install the APK directly.

## Next

- Real-device tests: phone screen-off at 100 Hz, a strap, a Galaxy Watch, and any earbuds you have.
- The body engine reads only the phone stream today; the watch and earbud streams need their readers
  (the AI core's wrist reactions list is the spec).
- App icon and splash still Capacitor defaults.
