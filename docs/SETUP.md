# One-time setup

Steps 1 and 2 are needed now. The rest can wait until you want that part to ship by itself.
Never paste a key into a file in the repository or into a chat. Keys go into GitHub Secrets only.

## 1. Create the repository (2 minutes)

1. Go to https://github.com/new
2. Name: `scenapse`. Visibility: **Private**. Leave every checkbox empty (no README, no .gitignore).
3. Create repository.

## 2. Let Claude push to it (2 minutes)

1. Open https://claude.ai/connect-github and connect your GitHub account.
2. When GitHub asks where to install the Claude app, pick "Only select repositories" and choose `scenapse`.
3. Tell Claude the repository's name, for example `yourname/scenapse`. Claude pushes everything and
   the workflows start.

Add Harrish and Pradyuman under Settings > Collaborators so they can pull and push.

## 3. Hosting (site + backend)

In the repository: Settings > Secrets and variables > Actions.

- Secret `FLY_API_TOKEN`: on the laptop run `fly tokens create deploy -a <app name>` and paste the result.
- Variable (Variables tab) `SCENAPSE_HOST`: the public host without `https://`, for example `scenapse.fly.dev`.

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
   Ask Claude to walk you through this step when you get here.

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
