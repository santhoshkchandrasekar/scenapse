# Runbook: demo day, and what to do when something breaks

## The evening before a demo

1. `python tools/preflight.py --full` from the laptop. It must end in GO.
2. Set the repository variable `DEPLOY_FREEZE` to `1` (GitHub: Settings, Secrets and variables, Actions,
   Variables). Nothing deploys until you delete it or set it to `0`.
3. Charge every phone and watch. Automatic date and time ON on every device.
4. On each Android phone: Scenapse, battery, Unrestricted. Do Not Disturb on.
5. Run one full test Watch of ten minutes on the exact devices that will be on stage. Open its Cassette.

## Thirty minutes before

1. `python tools/preflight.py` again (no `--full`: it only reads).
2. Open the site, the extension popup and each app once, on the venue's network.
3. If the venue network is bad, use a phone hotspot for the laptop. The phones record offline and upload later.

## After the demo

Delete `DEPLOY_FREEZE`. The next push, or "Run workflow" on Site and backend, ships what was waiting.

## Something is wrong

| What you see | First move |
|---|---|
| Site does not load | `fly status`, then `fly logs`. If the machine is stopped: `fly machine start <id>`. |
| A deploy broke it | The workflow rolls back by itself when its live check fails. By hand: `fly releases --image`, pick the last good one, `fly deploy --image <that image> --ha=false`. |
| New screens broke the phone apps | Revert the commit on `main` and let it deploy. The revert builds a newer bundle; apps take it on next launch. An app that failed to load the bad screens twice has already gone back to its built-in ones. |
| "Out of room for recordings" (507), or preflight says recording room is low | `fly volumes list`, then `fly volumes extend <volume id> -s 3`. If the extra room does not show up, restart the machine (`fly machine restart <id>`), never during a Watch. |
| AI answers stop | `python tools/preflight.py`: it shows today's spend, failures and whether the ceiling was hit. Provider out of credit shows as failed jobs. Raise the ceiling with `fly secrets set SCENAPSE_AI_USD_PER_DAY=20` (restarts the server). |
| Testers report "it's broken" with no details | `SCENAPSE_OPS_TOKEN=... python tools/preflight.py` lists what their devices reported, with page and build. |
| A phone stopped recording | In the app: share the health log (recorder screen). It lists every gap, sensor restart and resume with times. |

Always `--ha=false`. One machine, one volume, one SQLite writer.

## One-time setup for the safeguards

1. **Ops token** (lets you read problem reports):
   `fly secrets set SCENAPSE_OPS_TOKEN=<a long random string>`. Keep the same string somewhere private
   and add it as the GitHub secret `SCENAPSE_OPS_TOKEN` so the daily check can list problems.
2. **AI dollar ceiling:** `fly secrets set SCENAPSE_AI_USD_PER_DAY=10`.
   Both secrets in one go: add `--stage` to each, then deploy once, for a single restart.
3. **Uptime monitor** (free, two minutes): create an HTTP monitor on a service such as UptimeRobot for
   `https://scenapse.fly.dev/api/health/deep`, every 5 minutes, alert by email. That address answers 503
   whenever the database, the disk or the site is not usable, so a plain status-code monitor is enough.
4. **Bigger volume:** done on 2026-12-07; the volume is 3 GB. To grow it again:
   `fly volumes extend <volume id> -s <GB>`.
5. After the first deploy that includes the safeguards, record the released database shape:
   `python tools/schema_contract.py update`, commit `contracts/schema-v1.json`.

## The checks, and when to update their recorded files

| Check | Recorded file | Update it when |
|---|---|---|
| `tools/api_contract.py` | `contracts/api-v1.json` | You added routes (never when you removed one). |
| `tools/schema_contract.py` | `contracts/schema-v1.json` | A deploy with new tables or columns is live. |
| `tools/native_contract.py` | `contracts/native-v1.json` | A new native build is in people's hands. Raise `NATIVE_LEVEL` in both apps first if methods were added. |
| `tools/bundle_check.py` | none | Never. |

## GitHub Actions minutes

The repository has been public since 2026-12-11. GitHub's billing docs say standard GitHub-hosted runners are
free for public repositories; larger runners are billed. The daily live check takes about a minute a day and the
three-browser smoke test about two minutes per site run. If the repository ever goes private again, the free
allowance becomes finite and macOS minutes count ten times: trigger the iOS compile less often.
