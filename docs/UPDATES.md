# How updates reach people

The goal: change one part, ship it, and nobody uninstalls anything.

## Summary

| Part | How an update arrives | Reinstall? |
|---|---|---|
| Site | Push to `main`, host redeploys | Never. Next page load. |
| Backend | Push to `main`, host redeploys | Never. Data stays on the host's volume. |
| Phone app screens (Room, Cassette, House, Booth, recorder pages) | App pulls a new bundle from the host | Never. Next launch after the pull. |
| Extension | Chrome Web Store pushes it | Never, once installed from the store. |
| Android native code | New signed APK | No uninstall. Tap the new APK, it installs over the old one. Automatic only through Google Play. |
| iPhone and Apple Watch native code | New build from Xcode | See "iOS, honestly" below. |

## Download buttons

Every button and QR code points at an address on the host, never at a store or a file:
`/get` (picks by device), `/get/extension`, `/get/android`, `/get/ios`. The server (`backend/get_api.py`)
shows the download and the install steps. When a store listing goes live, set `SCENAPSE_STORE_EXTENSION`,
`SCENAPSE_STORE_ANDROID` or `SCENAPSE_STORE_IOS` on the host (`fly secrets set ...`) and the same address
forwards to the store. Nothing on the site or in print changes.

- Extension: a zip built from `extension/` at request time, plus four "load unpacked" steps.
- Android: `scenapse.apk` and `scenapse-watch.apk`, copied into `downloads/` by the deploy from the latest
  signed Android release. Until the signing key exists the page says "Coming soon" (an APK signed with a
  throwaway key would force an uninstall at the next update).
- iPhone: "Coming soon". Apple allows no installs from a website.

## Phone apps: live web updates

Most of each phone app is web screens inside a native shell. The shell ships with a copy of the
screens, then keeps itself current:

1. Every deploy runs `tools/build-app-bundle.js`. It builds the screens exactly as each app builds
   them (the app's own `tools/copy-web.js`) and publishes them on the host:
   `/app-bundle/android/` and `/app-bundle/ios/`, each with `manifest.txt` and `files/`.
2. On launch the app reads `manifest.txt`. If the version is newer, it downloads only the files
   that changed, checks every file against its sha256, and switches the whole set in at once.
3. The new screens show on the next launch.

Safety built in (`android/.../LiveUpdate.java`, `ios/Scenapse/Web/AppSchemeHandler.swift`):

- All or nothing. One bad file and the update is thrown away.
- If new screens fail to load on two launches in a row, the app drops them for good and returns to
  the screens it shipped with.
- `web/app-bundle.json` holds `min_native` per platform. Each app has a `NATIVE_LEVEL`. Screens that
  need new native code are refused by older apps, which keep working on what they have.
- https only. The host name is baked into the build (`SCENAPSE_HOST`).

`manifest.txt` format:

```
scenapse-bundle 1 <version> <min_native>
<sha256> <size> <path>
...
```

**When you change native code that the screens rely on:** raise `NATIVE_LEVEL` in both apps, ship the
apps, and only then raise `min_native` in `web/app-bundle.json`.

Status: the Android loader passes 13 tests against a real server (`android/tools/test/LiveUpdateTest.java`).
The two hooks into Capacitor and the Swift port have not been compiled yet; the Android and iOS
workflows compile them on the first push.

## Backend: older apps keep working

- Routes are recorded in `contracts/api-v1.json`. CI refuses a deploy that removes a route, removes
  a parameter, or makes a parameter required. Adding is always fine; record it with
  `python tools/api_contract.py update`.
- A change that has to break goes under a new path (`/api/v2/...`). The old route stays until no
  installed app calls it.
- The contract check covers routes and parameters, not the shape of every response. Keep response
  fields additive too: add fields, never rename or remove them.
- Database changes must be additive as well (new tables, new columns with defaults), because the
  database outlives every deploy.

## Extension

Installed from the Chrome Web Store, Chrome updates it by itself, usually within a few hours of a
publish. The workflow stamps a higher version on every build and uploads it. Listing it as
"Unlisted" keeps it out of search while anyone with the link can install.

There is no free route to auto-updates on Windows and Mac. Chrome only auto-updates extensions
from the store there (self-hosted updates need a managed company device). "Load unpacked" copies
never update: each change means reloading the folder by hand. The store's registration is a
one-time $5.

A change to the permissions list makes Chrome disable the extension until the person accepts.
The host permissions are already optional for that reason; keep new ones optional.

## Android

- **Screens:** live update, above. This covers most changes.
- **Native code:** the workflow builds an APK signed with one fixed key. Same key plus a higher
  version number means the new APK installs over the old one and keeps sign-in and recordings.
- **The key:** CI signs with the same key as every APK made so far (decided Dec 14 2026; setup in
  docs/SETUP.md, step 4), so new APKs install over the ones people have. Before a release the workflow
  checks that the new APK has the same key as the APK on the site, and that the watch app matches the
  phone app, and stops if not. Google Play does not accept this debug key, so going to Play means a new
  key and one uninstall for everyone then (docs/SETUP.md, "Moving to a new key"). Losing the key also
  means one uninstall for everyone, so keep a copy somewhere safe.
- **Version codes:** every build is numbered by its date and hour (docs/VERSIONS.md), above the laptop's
  Dec 10 build (`2026121006`), so a new APK is never refused as older.
- **Fully automatic native updates** need Google Play ($25 once). Internal testing takes up to 100
  testers and has no waiting period; the "12 testers for 14 days" rule only gates a public
  production release on a new personal account.
- The Wear OS app is built in the same run with the same key, which the phone-to-watch link needs.

## iOS, honestly

- **Screens:** live update, same as Android. This is the big win on iOS, because it works even on
  a free Apple ID install.
- **Native code with a free Apple ID:** the app is installed from Xcode on Harrish's Mac and stops
  opening after 7 days. Re-running from Xcode installs over it and keeps the data, but it has to be
  his Mac, his cable or network, and his devices. No workflow can do this: free accounts have no
  certificates a server can use.
- **With the paid Apple Developer Program ($99 a year):** the workflow can sign and upload to
  TestFlight. Testers get updates through the TestFlight app (automatic if they leave that on), and
  builds last 90 days. This is the only way friends' iPhones get the app at all.
- Until then, `ios.yml` compiles the code on every change so errors show up before the Mac session. It asks a
  different pool of GitHub's Macs on each try and retries by itself when none was free ([OPS-20](decisions/OPS.md)).
- **The upload is already built.** In GitHub, Actions, iOS, Run workflow, tick "Sign and upload this build to
  TestFlight". It is skipped until the four Apple values are in the repository ([SETUP](SETUP.md), step 6), and
  it has never run: the first upload is its test ([OPS-21](decisions/OPS.md)).
- **Telling iPhones where to get it:** set `SCENAPSE_STORE_IOS` on the host to the TestFlight public link. `/get/ios`
  then shows a real install button instead of "App coming soon".
