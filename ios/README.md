# Scenapse for iPhone and Apple Watch

The V3 site inside a native iPhone app, plus the parts a browser can't do: a 100 Hz pocket recorder,
an Apple Watch app that records pulse and wrist motion, AirPods head motion, and Bluetooth heart-rate
straps. Pure Swift, no outside packages, so there is nothing to download before it builds.
It talks to the same backend as the Android app, with the same upload contract, so the backend
needs no change.

## For Harrish: build and install (about 20 minutes the first time)

You need: the Mac, Xcode 16 or later (Xcode 26 or 27 is fine), an iPhone XS or later on iOS 17+,
and optionally an Apple Watch Series 4 or later on watchOS 10+, paired with that iPhone.

0. **Unzip both files into the same folder.** `ios-app.zip` is the project; `ios-app-films.zip` holds the
   pictures for the landing page's films section (Scenapse/www/img/closing, 18 MB, split off because one
   zip would be too big to copy). Unzip ios-app.zip, then unzip ios-app-films.zip in the same place and let
   it merge into the existing Scenapse folder. Without it the app still works; that one section has no pictures.
1. **Open the project.** Double-click `Scenapse.xcodeproj`. Wait for Xcode to finish indexing.
2. **Sign in to Xcode.** Xcode > Settings > Accounts > + > Apple Account. Any Apple Account works
   (see "Which account" below).
3. **Pick your team, twice.** In the left sidebar click the blue `Scenapse` project, then:
   - target **Scenapse** > Signing & Capabilities > Team: pick your name (Personal Team).
   - target **ScenapseWatch** > Signing & Capabilities > Team: the same.
   If Xcode says the bundle identifier is not available, open `Config/Scenapse.xcconfig` and change
   `BUNDLE_PREFIX = app.scenapse.ios` to something only you use, for example `com.harrish.scenapse`.
   Both targets follow it.
4. **Developer Mode on the iPhone.** Plug the iPhone in with a cable and tap Trust. Then on the
   iPhone: Settings > Privacy & Security > Developer Mode > On, and restart when it asks.
   (Same on the watch, if you use one: Watch > Settings > Privacy & Security > Developer Mode.)
5. **Run.** At the top of Xcode pick the scheme **Scenapse** and your iPhone, press Run (the play
   button). The watch app is built and installed with it.
6. **Free account only:** the first launch says "Untrusted Developer". On the iPhone: Settings >
   General > VPN & Device Management > your Apple Account > Trust.
7. **Watch app.** It installs with the iPhone app. If it does not appear on the watch, open the
   Watch app on the iPhone > scroll to Available Apps > Scenapse > Install. Open Scenapse on the
   watch once and allow Health access.

### Which account

| | Free Apple Account | Apple Developer Program ($99 a year) |
|---|---|---|
| Install on your own iPhone and watch | Yes | Yes |
| How long the app keeps working | 7 days, then press Run again | 1 year |
| HealthKit (watch pulse) | Yes | Yes |
| Give it to teammates | Only by building on their phone with the Mac | TestFlight: send a link, up to 100 people |
| Devices | 3 per account | 100 per year |

For the course demo the free account is enough: build on the demo iPhone within 7 days of the demo.
For the team to install it without the Mac, pay for the program and use TestFlight
(Product > Archive > Distribute App > TestFlight).

### Keeping installed iPhones up to date (added Dec 10)

- **Screens update themselves.** On every open the app asks scenapse.fly.dev for newer screens (`/app-bundle/ios`).
  New ones download in the background, are checked file by file, and switch in at the next open, or when you
  come back to the app after 2+ minutes away (never during a recording). If new screens fail to load twice,
  the app goes back to the screens it was built with. `SCENAPSE_HOST` in `Config/Scenapse.xcconfig` turns this
  on; leave it as `scenapse.fly.dev`.
- **The app itself can't update itself** on a free Apple account. When a newer build is out, the app shows a bar:
  "Update available / A newer Scenapse app is out." with **Get it** (opens scenapse.fly.dev/get/ios) and an X.
  Then run it again from Xcode on that iPhone; the data stays.
- **Every iPhone you installed before Dec 10 has neither**, so it keeps the screens it was built with (some still
  show old sample text). Reinstall each one once from this zip; after that, screens arrive on their own.
- The build number (`CURRENT_PROJECT_VERSION` in `Config/Scenapse.xcconfig`, a date and hour stamp) is what the
  bar compares. Before each build you hand to people, run `python3 tools/versions.py ios-stamp` from the repository
  root: it sets a new stamp, never lower than the last (docs/VERSIONS.md). Don't change it by hand.

## Use it

1. The app signs in to the live server, https://scenapse.fly.dev. Nothing has to run on the laptop
   except the browser extension.
2. iPhone: open Scenapse. The first screen offers Create account or Sign in. Use the same ViewerName
   and password as the website and the extension. (To test against a laptop server instead, edit
   `web-app/app-config.js`, run `node tools/copy-web.js`, then Run again.)
3. Start the film on the laptop, tap **WIRE up**, put the iPhone in a snug front pocket, screen
   facing your leg.
4. The screen goes pure black with one dim line "WIREd · Recording" and a slow pulsing dot, at the
   lowest brightness. In the pocket the proximity sensor turns the screen off. Tap to read it for a
   few seconds. Press and hold for 2 seconds to end; otherwise it ends by itself after the film.
5. Do not press the side button. iOS normally gives motion only to the app on screen. The app now
   tries to keep recording when locked (see Recorder hardening below); until row 9 of `RELIABILITY.md`
   passes on your iPhone, assume a lock can leave a gap.

### Watch detected, double tap and Splice (added Dec 7)

- **Watch detected:** with Scenapse open, when the laptop starts a film the app switches to Watch
  detected by itself. Put the iPhone in your front pocket and tap the pocket twice, firmly, about a
  third of a second apart. You feel a short buzz, the black screen comes up and the film rolls.
  **Start now** does the same without the tap.
- **Splice Watch:** shows a QR code and a 4 letter code. A friend scans the QR with the iPhone
  Camera (it opens Scenapse) or types the code under Ready > Join a Splice, agrees to share, then
  taps their own pocket. The film waits for everyone; after 30 s the host can start without someone.
- **After the film:** the end screen offers Introspect (alone) or SpliceCast (together). Hold to
  talk turns speech into text on the iPhone itself; the sound never leaves it.
- **Tuning the double tap (please do this, Harrish):** the thresholds are first guesses. Try 10
  double taps, then sit down, stand up and walk a few steps with the phone in the pocket. Then Ready >
  "Share the double tap log" and AirDrop or mail the CSV to the team. It lists every spike, its
  strength and length, and why it counted or not.

### Recorder hardening (added Dec 7, please test, Harrish)

The recorder now journals to disk every 2 seconds and picks up the same Watch if the app is killed,
watches for gaps in the motion stream and restarts it, and tries to stay alive when the iPhone locks
(a mirrored workout from the Apple Watch on iOS 17+, an iPhone workout on iOS 26, and a Core Motion
backfill for anything missed). Three things you will notice: the first WIRE up asks for Motion and
Fitness access once; if the app is closed mid-film it reopens already recording; and the watch keeps
its numbering across restarts.

This code has never been compiled. Your first Xcode build is the compile check: if Xcode shows red
errors, copy them exactly (or screenshot them) and send them to Santhosh so we can fix them. If the only
errors are in `StayAwakePhoneWorkout.swift`, its header says how to switch that part off.

Then run the device test plan in `RELIABILITY.md`. Row 9 (lock the iPhone mid-recording) matters
most, and only your devices can prove it.

### Consent, Settings and account pages (added Dec 8)

- Before the first WIRE up the app shows "Before you WIRE": terms, age 18, motion (needed to record),
  pulse, voice and the course study, nothing pre-ticked. The wording comes from the server; a server
  without it skips the step.
- Pulse off means no Health heart-rate ask, no strap, and the Apple Watch records wrist movement only
  (its screen says so). Voice off means hold to talk never asks for the microphone.
- Ready to WIRE has Settings rows: Account and data (signed in, and where an account is deleted),
  Privacy, Terms, Help and feedback. They open in a sheet over the app; tap Done to come back.
  "Forgot password?" on the welcome screen opens the reset page the same way.
- After a password reset or account deletion the app stops recording, forgets the sign-in and any
  chunks it can no longer send, and goes to sign-in. If the server holds chunks back for consent,
  they stay on the iPhone and the consent step comes up once the Watch is over.
- "Report a bug" sits in Settings and under "Watch recorded". The report carries the iPhone model, iOS
  version and app build by itself. Please check that "Add a screenshot" opens your photos (and that
  Take Photo asks for the camera once instead of closing the app).
- The Profile sheet (three-dot menu, your name) has "Open Scenapse on the web": it opens Safari already
  signed in (a one-time link, 5 minutes). Sign out there or on Ready to WIRE sends anything still waiting,
  then signs the iPhone out. Please check both, and "Add a photo" for a profile picture.
- Please check: tap each Settings row and Done, the sheet in Lights on and off, and that turning
  pulse off in Account and data (then WIRE up) shows "Pulse is off" on the watch.

## What records

| Source | Stream | How |
|---|---|---|
| iPhone in the pocket | `phone`: accelerometer 100 Hz, linear acceleration, rotation rate | Core Motion, same columns and sign convention as Android and the web recorder |
| Apple Watch | `watch` `-whr` pulse, `-wrist` wrist motion 50 Hz | watchOS app runs a workout session (the only way a watch app reads pulse every few seconds with the screen off). The workout is discarded, so nothing lands in Activity. Chunks go to the iPhone as file transfers and wait on the watch if the iPhone is away. |
| Heart-rate strap | `watch` `-hr` bpm + beat-to-beat intervals | Bluetooth Heart Rate service, same parser as Android |
| AirPods Pro, Max, 3rd gen and later | `earbuds` `-head` | Core Motion headphone API (iPhone only) |

Every stream is a CSV chunk every 30 s, saved on the iPhone first and sent to `POST /api/recordings`
with seq, take, watch id and the server clock offset. A chunk is deleted only after the server takes
it. Pings `/api/devices/ping` every 10 s with the same body as Android.

## Files

| Path | What it is |
|---|---|
| `Scenapse/Record/Recorder.swift` | The pocket recorder: motion, streams, chunks, pings, the end-of-film rule, pauses |
| `Scenapse/Record/Uploader.swift`, `ChunkStore.swift`, `Keychain.swift` | Upload contract v1, chunk files, saved sign-in |
| `Scenapse/Record/WatchLink.swift` | Starts the watch workout, receives its chunks |
| `Scenapse/Record/HeartRateStrap.swift`, `HeadMotion.swift` | Strap and AirPods |
| `Scenapse/App/PocketView.swift` | The black recording screen, brightness and proximity |
| `Scenapse/Web/*` | The site in a web view at `scenapse://app/`, and the JavaScript bridge (same API as Android's `WireRecorder`) |
| `ScenapseWatch/*` | The watch app |
| `Scenapse/www` | The site, built from V3 plus `web-app/` by `node tools/copy-web.js <V3 site folder>` |
| `tools/make-project.rb` | Regenerates `Scenapse.xcodeproj` if files are added (needs the `xcodeproj` gem) |

To take a newer V3: `node tools/copy-web.js "<folder with room.html>"`, then Run again.

## Checked so far (in the cloud, without a Mac)

- The web layer ran in WebKit (the engine inside every iPhone app) at iPhone SE, 13 mini, 14, 16,
  16 Pro, 16 Plus and 16 Pro Max sizes, with each phone's notch or Dynamic Island inset, both themes
  (Lights On, Lights Off), the largest text sizes, and with the keyboard open: no sideways overflow,
  no clipped text, nothing under the notch, no script errors. Final run on V3 seq 57 to 59 (Dec 7): landing 16 runs, Room,
  House and Cassette 60 runs, recorder screens 80 runs, keyboard 6 runs. The Cassette's 3D stage is
  wider than the screen on purpose and is clipped by its frame.
- V3 seq 80 (Dec 7, 10:05 PM ET): waiting states (Introspect typing dots, "Your REelVIEW is being built", Overdub "Laying over"). Site, flow test and Introspect mic test pass.
- V3 seq 79 (Dec 7, 9:50 PM ET): rebuilt; the download column stays hidden in the app; flow test all pass.
- V3 seq 77 (Dec 7, 9:30 PM ET): the website's landing now tells iPhone visitors "App coming soon".
  Inside the app (the landing, and What is Scenapse on the welcome screen) the whole "On your phone"
  download column is hidden, so the app never tells you to go get the app; "In your browser" stays.
  Landing 12 runs clean, flow test all pass.
- V3 seq 75 (Dec 7, 9:10 PM ET): voice answers in the Introspect. With the app's speech bridge the mic
  shows, a tap fills the answer box with the words, Send keeps the answer (tools/check/introspect-mic.js).
  The iPhone recognizer now falls back to US English when the page asks for a language it can't run on
  the phone itself. Please check on the iPhone: the first mic tap asks for Microphone and Speech
  Recognition once, later taps don't.
- V3 seq 74 (Dec 7, 8:45 PM ET): no pale fade behind the bottom tab bar, Pick it up opens the cassette
  full screen, Booth questions go to the server when signed in. Room/House/Cassette 24 runs and landing
  12 clean; flow test all pass.
- V3 seq 70 (Dec 7, 8:20 PM ET): on iPhone the landing is calm (no opening run, no falling cassette).
  The landing Sign in fix and the Booth Saved fix now live in the site, so the app's own copies were
  removed. Landing 16 runs, Room/House/Cassette 24, welcome 12 clean; flow test all pass.
- Final welcome screen (Dec 7, 7:30 PM ET): velvet with slow film reels, wordmark above the cassette,
  Create account (opens the website's Ticket counter from scenapse.fly.dev), Sign in, What is Scenapse.
  In WebKit: the reels draw tinted and move in both themes; Create account loads the Ticket counter and
  receives its "ready" hand-off; Sign in lands in the Room; What is Scenapse opens the site over the
  screen. Rebuilt on the 7:20 PM V3 (Room, House, Cassette, landing and the flow test clean again).
- Live server and welcome screen (Dec 7, 5:30 PM ET): the app opens on the same welcome screen as the
  Android app and signs in to scenapse.fly.dev. Welcome, sign in and create account ran clean in
  WebKit at SE, 16, Pro Max and the largest text in both themes (24 runs); the Watch and Splice flow
  test passed again in both themes; Room, House, Cassette and landing rechecked on the 4:48 PM V3.
- Latest V3 (Dec 7, 3:45 PM ET, quiz fixes): Room, House and Cassette 60 runs and landing 40 runs
  clean again. The landing quiz was also driven in WebKit at SE, 16 and the largest text: the card
  spans the screen with 20 points each side, and after a reload it picks up on the same question.
- Watch and Splice flows (Dec 7): the shared screens ran against the real backend with a stand-in
  for the iPhone recorder: the host starts a Splice and shows the QR, a friend joins from the
  scenapse://join link with consent, the friend's double tap arms them, the host's Start now
  releases the film, the friend's end screen offers SpliceCast, the Room sends you to Watch detected
  and "Not this time" stops that. With V3 seq 60 the end screen opens SpliceCast on the cassette
  page, signed in through the app, and holding a card posts the answer through the iPhone's own
  speech recogniser. All pass in both themes. The new screens also ran in WebKit at SE,
  mini, Pro Max and the largest text: 40 runs, clean. The double tap detector's rules were checked
  in a simulation (double tap counts; single, triple, sitting down and slow thumps do not).
- Large text: the app follows the iPhone's text size by zooming the page up to 124%, capped so the
  page is never narrower than 350 points (narrower than that, the Room's rows cannot fit). The same
  text-fit layer as the Android app shrinks any single word that would still collide.
- The Swift code was reviewed line by line against the iOS 17 / watchOS 10 APIs.
- **Not yet done, needs the Mac:** compiling (the cloud machine has no Xcode), and every device test:
  pocket recording over a full film, battery use, the watch workout start from the iPhone, whether
  the proximity sensor keeps the app running with the screen off (if it does not on some iPhone, the
  app notices the first time and stops using it), how the double tap feels through real pockets,
  the scenapse://join link from the Camera, and hold to talk on the iPhone.

## Before the App Store (later)

Apple Developer Program, an app privacy policy (motion and heart rate are health data), the App
Privacy form, and HealthKit review notes explaining the workout session.
