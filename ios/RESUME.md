# Scenapse iOS + Apple Watch: resume notes

Paused Dec 6 2026, 10:20 PM ET, at Santhosh's request (usage moved to the website UI).

## Where the code is
The whole project is on this thread's container disk at /home/user/ios/proj (Xcode project, Swift sources, www, README) and the test harness at /home/user/ios/check. Dec 6, 10:22 PM ET: copied here in full (115 files match), test harness in tools/check. NOT on the laptop yet.

## Done
- iPhone app (Scenapse target): pure Swift, SwiftUI, iOS 17+, iPhone only, portrait. WKWebView serves the bundled V3 site at scenapse://app/ with a JS shim that mimics the Android WireRecorder plugin, so the Android web files run unchanged.
- Recorder: Core Motion 100 Hz, 30 s CSV chunks, upload contract v1 (seq per stream, /api/time offset), ping every 10 s with the Android body, same end rules as Android, rejected-chunk parking. Reads Extension 0.3 fields (wire_paused, viewer_name first).
- Pocket screen: pure black, "WIREd · Recording", slow pulsing dot, brightness 0, idle timer off, proximity with self-heal, 2 s hold to stop.
- Extras: Bluetooth heart-rate strap, AirPods head motion.
- Watch app (ScenapseWatch target): workout session, live heart rate + 50 Hz wrist motion, files sent to the phone, phone starts the watch app.
- Xcode project generated (tools/make-project.rb), shared schemes, BUNDLE_PREFIX in Config/Scenapse.xcconfig.
- README for Harrish (Xcode steps, free vs paid Apple account).
- WebKit checks: recorder page clean on 7 iPhone sizes, both themes, large text and keyboard open. Site pages clean on all sizes after capping Dynamic Type zoom at 350 CSS px.

## Next steps
1. Work from this folder (the container copy may be gone). Zip it as scenapse/ios-app.zip.
2. Re-run `python3 run.py record zoom` once at the new 350 px widths (was interrupted mid-run; earlier narrower runs passed).
3. Update README "Checked so far" (zoom cap 350 px, results).
4. Save to the laptop: Scenapse\iOS App (device_commit_files, wait 10 s after copying, then verify sizes).
5. Save memory file scenapse-ios-app.md and post the hand-off to Santhosh.

## Only Harrish's Mac can verify
Swift compile, signing, a full-film pocket recording, battery drain, watch start from the phone, proximity keeping the app awake, HealthKit on a free account.

## Dec 7 update (resumed)
- www rebuilt from V3 (after version 52) with app-fit.css/js from the Android thread (shared text-fit layer); app-bridge hides the landing Download key in the app.
- Pocket screen main line reads "WIRE paused" while the laptop has paused WIREing.
- README: large-text note added.
- HOLD: UI thread is doing one more V3 round. When it says V3 is final: node tools/copy-web.js, refresh check/www (copy www + frame.html as __frame.html + mock.js as __mock.js), run `python3 run.py site` (full run takes >10 min: run sizes in parts), update README checked list, zip, laptop commit.

## Dec 7, 11 AM ET: FINISHED from V3 seq 57
All checks rerun clean (site 60, recorder 80, keyboard 6). tools/check/prep.sh rebuilds the checker's www and injects the mock (without it errors are not collected). Zip: scenapse/ios-app.zip. Laptop: Scenapse\iOS App. Next: Harrish builds on the Mac (README).
