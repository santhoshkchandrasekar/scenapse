# One-time setup

Steps 1 and 2 are needed now. The rest can wait until you want that part to ship by itself.
Never paste a key into a file in the repository or into a chat. Keys go into GitHub Secrets only.

## 1. Create the repository (2 minutes)

1. Go to https://github.com/new
2. Name: `scenapse`. Visibility: **Private**. Leave every checkbox empty (no README, no .gitignore).
3. Create repository.

## 2. Push the code (2 minutes)

1. On the laptop, open a terminal in the `scenapse` folder and sign in once with `gh auth login`.
2. `git remote add origin https://github.com/yourname/scenapse.git`
3. `git push -u origin main`. The workflows start on their own.

Add Harrish under Settings > Collaborators so they can pull and push.

## 3. Hosting (site + backend)

In the repository: Settings > Secrets and variables > Actions.

- Secret `FLY_API_TOKEN`: on the laptop, in PowerShell, make the token, test it against Fly, and store it only if the test passed (do not pipe `fly` into `gh`: tokens stored that way were rejected):

  ```powershell
  $t = fly tokens create deploy -a scenapse
  $env:FLY_API_TOKEN = $t; fly status -a scenapse; $ok = $?; Remove-Item Env:FLY_API_TOKEN
  if ($ok) { gh secret set FLY_API_TOKEN --repo santhoshkchandrasekar/scenapse --body "$t" } else { "Token failed, nothing stored" }
  ```

  The deploy job's step "Check the Fly token" prints the token's length, scheme and the first 8 characters of its SHA-256 (never the token) and stops with a clear message if Fly rejects it. To compare with the laptop: `("$t" | ForEach-Object { [BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($_))) -replace '-','' }).Substring(0,8).ToLower()`
- Variable (Variables tab) `SCENAPSE_HOST`: `scenapse.fly.dev`

## 4. Android signing key (once, keep it forever)

CI signs with the same key as every APK made so far, so the apps people have update in place
(decided Dec 14 2026). On the laptop, in PowerShell with `gh` signed in:

```
$ks = Read-Host "Path to the key file"
gh secret set ANDROID_KEYSTORE_B64 --repo santhoshkchandrasekar/scenapse --body ([Convert]::ToBase64String([IO.File]::ReadAllBytes($ks)))
$pw = Read-Host "Its password" -AsSecureString
gh secret set ANDROID_KEYSTORE_PASSWORD --repo santhoshkchandrasekar/scenapse --body ([Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($pw)))
gh workflow run android.yml --repo santhoshkchandrasekar/scenapse --ref main
```

The workflow finds the key's alias by itself. Set the repository variable `ANDROID_KEY_ALIAS` only for
a key file that holds several keys. Before anything is published, the workflow checks that the new APK
carries the same key as the APK on the site (and that the watch app matches the phone app) and stops
if not, so a wrong file can never reach phones.

Keep the key file and its password backed up somewhere safe, never in this repository. Every future
update depends on this exact file.

**Moving to a new key** (Google Play does not accept a debug key): make one outside the repository with
`keytool -genkeypair -v -keystore scenapse-release.jks -alias scenapse -keyalg RSA -keysize 2048 -validity 10000`,
store it with the lines above, and set the repository variable `ANDROID_KEY_CHANGE` to `yes` for the one
release that switches. Every phone then uninstalls the old app once (upload unsent recordings first).
Delete the variable right after.

## 4b. Push for the Android app (once)

So notifications reach the phone's bar with Scenapse closed ([BE-27](decisions/BE.md), [APP-57](decisions/APP.md)).
Two files come out of one free Firebase project. Neither ever goes into this repository, a chat or a shared folder.

1. [console.firebase.google.com](https://console.firebase.google.com): Add project, any name. Google Analytics: off.
2. In the project: Add app, Android. Package name exactly `app.scenapse.android`. Skip the other fields.
   Download `google-services.json`. This is the app's file.
3. Project settings, Service accounts, "Generate new private key". This downloads the server's file. Treat it like a password.
4. The app's file, for CI builds (PowerShell, `gh` signed in):

   ```
   $f = Read-Host "Path to google-services.json"
   gh secret set GOOGLE_SERVICES_JSON_B64 --repo santhoshkchandrasekar/scenapse --body ([Convert]::ToBase64String([IO.File]::ReadAllBytes($f)))
   ```

   For a laptop build, copy the same file to `android\android\app\google-services.json` (git ignores it).
5. The server's file, onto the host (PowerShell, `fly` signed in). The deploy restarts the machine for a few seconds, so not during a Watch:

   ```
   $f = Read-Host "Path to the service account file"
   fly secrets set FCM_SERVICE_ACCOUNT_B64=([Convert]::ToBase64String([IO.File]::ReadAllBytes($f))) -a scenapse
   ```

   Then delete the downloaded server file, or keep it in the password manager.
6. Build and publish the Android app (step 4, or the laptop recipe in [VERSIONS](VERSIONS.md#raising-a-version)), install it, sign in, and allow notifications.

To check: `POST /api/devices/push` answers `"push": true` once the host has its file. To switch push off without
removing anything: `fly secrets set SCENAPSE_PUSH=off -a scenapse`.

## 5. Chrome Web Store (when the extension should update by itself)

1. Register at https://chrome.google.com/webstore/devconsole ($5, once).
2. Upload the zip from the Extension workflow's latest run by hand the first time. Set visibility to
   Unlisted. Submit for review.
3. Copy the item ID into the variable `CWS_EXTENSION_ID`.
4. Create API access (Google Cloud Console: enable "Chrome Web Store API", create an OAuth client,
   get a refresh token) and add the secrets `CWS_CLIENT_ID`, `CWS_CLIENT_SECRET`, `CWS_REFRESH_TOKEN`.
   The Chrome Web Store API guide ("Use the Chrome Web Store Publish API") covers this step.

## 6. iPhone on TestFlight (when friends' iPhones should get the app)

Nothing here can be done for you: Apple ties each step to your own Apple ID and card.

1. Enrol in the Apple Developer Program at https://developer.apple.com/programs/enroll/ ($99 a year, as an
   individual; Apple usually confirms within two days).
2. At https://developer.apple.com/account, under Membership details, copy the Team ID (10 characters) into the
   repository variable `APPLE_TEAM_ID`.
3. At https://appstoreconnect.apple.com, Apps, +, New App: platform iOS, name Scenapse, bundle ID
   `app.scenapse.ios` (register it under Identifiers first if the list is empty; if Apple says the ID is taken,
   pick another and put it in the variable `IOS_BUNDLE_PREFIX`).
4. Users and Access, Integrations, App Store Connect API, Team Keys, +: name it GitHub, access Admin. Download
   the `.p8` file (Apple offers it once). Add three secrets: `APPLE_API_KEY_P8` (the whole file's text),
   `APPLE_API_KEY_ID` and `APPLE_API_ISSUER_ID` (both shown on that page). Set them yourself in a terminal with
   `gh secret set`; never paste them into a chat or a file.
5. GitHub, Actions, iOS, Run workflow, tick "Sign and upload this build to TestFlight". The first run is the
   test of this job ([OPS-21](decisions/OPS.md)).
6. In App Store Connect, TestFlight: answer the export question once, add a group of External Testers, and
   submit the build for Beta App Review (about a day, first build only). Turn on the public link.
7. `fly secrets set SCENAPSE_STORE_IOS=<the public link> -a scenapse`. `/get/ios` then offers the app.

App Store Connect also asks what the app collects (App Privacy). Answer as the app's own list says
(`ios/Scenapse/PrivacyInfo.xcprivacy`): health, fitness, movement, email, user ID, what you write, your photo;
all linked to you, none used to track you.

## 7. Optional, later

- Secrets `GEMINI_API_KEY` and `OPENAI_API_KEY`: the weekly AI regression (Mondays 09:00 UTC) and manual eval runs from the AI workflow. Use keys with a low spending limit at the provider. Optional variable `REGRESS_CAP_USD` (default 1.50) is the most one regression run may spend; a run costs about $0.50. Results: job summary, artifact, and the `ai-eval-history` branch.
- Google Play ($25 once): automatic Android updates.

## What each workflow needs

| Workflow | Works with no setup | Needs |
|---|---|---|
| Guard, AI, iOS compile | yes | nothing |
| iOS upload to TestFlight | skipped | step 6 |
| Site and backend | tests run | `FLY_API_TOKEN` + `fly.toml` to deploy |
| Android | builds an APK | step 4 to sign and release; `SCENAPSE_HOST` for live updates |
| Extension | packs a zip | step 5 to publish |
