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

Add Harrish and Pradyuman under Settings > Collaborators so they can pull and push.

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

On the laptop, in a folder outside the repository (PowerShell):

```
keytool -genkeypair -v -keystore scenapse-release.jks -alias scenapse -keyalg RSA -keysize 2048 -validity 10000
[Convert]::ToBase64String([IO.File]::ReadAllBytes("scenapse-release.jks")) | Set-Clipboard
```

- Secret `ANDROID_KEYSTORE_B64`: paste from the clipboard.
- Secret `ANDROID_KEYSTORE_PASSWORD`: the password you typed.

Keep `scenapse-release.jks` and its password in your Classified folder and one backup. Every future
update depends on this exact file.

## 5. Chrome Web Store (when the extension should update by itself)

1. Register at https://chrome.google.com/webstore/devconsole ($5, once).
2. Upload the zip from the Extension workflow's latest run by hand the first time. Set visibility to
   Unlisted. Submit for review.
3. Copy the item ID into the variable `CWS_EXTENSION_ID`.
4. Create API access (Google Cloud Console: enable "Chrome Web Store API", create an OAuth client,
   get a refresh token) and add the secrets `CWS_CLIENT_ID`, `CWS_CLIENT_SECRET`, `CWS_REFRESH_TOKEN`.
   The Chrome Web Store API guide ("Use the Chrome Web Store Publish API") covers this step.

## 6. Optional, later

- Secrets `GEMINI_API_KEY` and `OPENAI_API_KEY`: only for manual eval runs from the AI workflow.
- Google Play ($25 once): automatic Android updates.
- Apple Developer Program ($99 a year): TestFlight, and iOS installs for people other than Harrish.

## What each workflow needs

| Workflow | Works with no setup | Needs |
|---|---|---|
| Guard, AI, iOS compile | yes | nothing |
| Site and backend | tests run | `FLY_API_TOKEN` + `fly.toml` to deploy |
| Android | builds an APK | step 4 to sign and release; `SCENAPSE_HOST` for live updates |
| Extension | packs a zip | step 5 to publish |
