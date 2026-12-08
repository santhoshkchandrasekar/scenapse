# Scenapse regression tests from the Dec 7 2026 QA sweep

Every test here was written from a confirmed bug. Each fails on the code as it was on Dec 7 (V3 seq 66, extension 0.3.2) and passes once the bug is fixed.

| Command | What it guards | Needs |
|---|---|---|
| `node web-regress.js <web folder>` | W1 Rack cassette opens full size, W2 landing sample stays in its frame after Wind up, W3 Sign in on screen at 320 and 344 px, W4 Booth Saved key, W5 full-screen cassette has a way back | Node, Playwright with Chromium, Python 3 with Pillow |
| `node ext-stop.test.js <extension folder>` | X2 Stop WIREing from the popup ends the Watch when the film tab's script is idle. Run again with `FILM_LIVE=1` for the live-tab case | Node only |
| `node ext-popup.test.js <extension folder>` | X1 status line never cut, X3 popup never taller than 600 px | Node, Playwright with Chromium |

Run one website test alone with a third argument: `signin`, `boothSaved`, `rackOpen`, `samplePick`, `cassetteBack`.

## CI wiring (repo: web/, extension/, .github/workflows/)

- `site-and-backend.yml`, after the existing Playwright smoke test: `node tools/qa/web-regress.js web`
- `extension.yml`: `node tools/qa/ext-stop.test.js extension && FILM_LIVE=1 node tools/qa/ext-stop.test.js extension && node tools/qa/ext-popup.test.js extension`

Put the four files in `tools/qa/`. `ext-popup.test.js` and `web-regress.js` look for Playwright in the normal module path first.

Status on Dec 7: with no fixes, `web-regress.js` fails 7 of 9 checks. W3 and W4 pass with the patches in `../patches/`. W1, W2 and W5 need changes inside the cassette page and stay red until then, so add `web-regress.js` to CI together with those fixes, or run it as a non-blocking job until they land.

## What these tests cannot see

They run in Chromium with phone emulation. They do not prove anything about a real iPhone's toolbar, safe areas, touch feel, memory limits or GPU. Use `../real-device-checklist.md` for that.
