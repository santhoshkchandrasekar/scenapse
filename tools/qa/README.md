# Scenapse regression tests from the Dec 7 2026 QA sweep

Every test here was written from a confirmed bug. Each fails on the code as it was on Dec 7 (V3 seq 66, extension 0.3.2) and passes once the bug is fixed.

| Command | What it guards | Needs |
|---|---|---|
| `node web-regress.js <web folder>` | W1 Rack cassette opens full size, W2 landing sample stays in its frame after Wind up, W3 Sign in on screen at 320 and 344 px, W4 Booth Saved key, W5 full-screen cassette has a way back | Node, Playwright with Chromium, Python 3 with Pillow |
| `node ext-stop.test.js <extension folder>` | X2 Stop WIREing from the popup ends the Watch when the film tab's script is idle. Run again with `FILM_LIVE=1` for the live-tab case | Node only |
| `node ext-start.test.js <extension folder>` | One route for WIRE up (APP-29), the extension's part: a press reaches the worker, it opens the service's search once when asked, says which film it sees, hands the film card the choices already made, and listens to the Scenapse site only | Node |
| `node ext-sleep.test.js` | A laptop that sleeps mid-film keeps one whole Watch ([BE-17](../../docs/decisions/BE.md)): the real extension in a real Chromium on a five minute film, every browser process stopped for 75 s like a closed lid while the server closes the Watch, then woken. One Watch, the sleep a stall, the film clock in step with the player; a Watch ended for good is let go | Node, Playwright with Chromium, the backend's Python packages; Linux or macOS; about 3 min |
| `node wire-start.test.js` | The WIRE up window on the website and in the phone app against a local server: three checks, the two keys, another film playing, no extension, the TV and cinema way | Node, Playwright with Chromium, the backend's Python packages |
| `node ext-want.test.js` | "I want to watch" in the popup ([EXT-18](../../docs/decisions/EXT.md)): the line sits between Ready to WIRE and the Rack, fits 600 px, Enter opens the Room with the film in the address, and the Room's line takes it | the same |
| `node wire-now.test.js` | "I want to watch" with WHEN on Now ends on WIRE up, books nothing and opens the window with the ticket's choices | the same |
| `node room-delete.test.js` | Every cassette of the Viewer's own in the Room can be deleted ([APP-33](../../docs/decisions/APP.md)): a real Watch waiting for its Introspect, and a sample Watch kept on the device, which asks the server nothing | the same |
| `node room-line.test.js` | The CritAIque line above the Rack is never the sample for a signed-in viewer ([APP-34](../../docs/decisions/APP.md)): empty Rack, a sample Watch kept on the device, a real Watch with no line yet; signed out the sample stays | the same |
| `node room-first.test.js` | The Room's question ([APP-36](../../docs/decisions/APP.md)): "What's first to WIRE up?" for a new viewer and "What's next?" once a WIRE up has started, on three phones, a tablet and two laptops, clear of the lamp, the ticket bar and the first cassette; the shelf's one label ([APP-37](../../docs/decisions/APP.md)) | the same |
| `node ext-popup.test.js <extension folder>` | X1 status line never cut, X3 popup never taller than 600 px | Node, Playwright with Chromium |
| `node app-split.test.js <app www folder> android\|ios\|web` | The split House and Booth of the phone apps (APP-25) on 13 phone sizes: every text and control whole, on screen and uncovered, at normal and larger text, with the keyboard up, in both lights; tabs stay alive (UI-29); the phone's Back (APP-26). A phone too short must get the scrolling pages | Node, Playwright with Chromium; for android, `npm install` in `android/` (Capacitor's bridge script) |
| `node app-avatar.test.js <app www folder>` | The avatar key of the phone apps ([APP-35](../../docs/decisions/APP.md)) on six phone sizes in both lights: a solid tab bar at full width with no key on its line, the avatar at the Ready to WIRE bar's height with nothing round it, the pendant hung from its middle, the bar's words whole with its icons, the sheet dropping from the avatar and going away | Node, Playwright with Chromium; `npm install` in `android/` |
| `node text-125.test.js <app www folder>` | The phone app with the phone's text set larger (Android follows the system font size up to 125%, and CSS cannot see it). On three Android sizes at 125% text: the Room's question whole on one line and clear of the lamp, every avatar sheet link inside the sheet, Ready to WIRE names and states whole, the Cassette page's cassette under the Back line, Before you watch names whole with level Runs lines, the ticket's calendar (dates centred, month on one line, film name whole), the cassette's canvas larger than its box so a turn is not cut, and no page wider than the screen. Add a check here whenever a screen is touched that holds words in a fixed width. |
| `node heading-edge.test.js <app www folder>` | Headings start where their cards start ([APP-40](../../docs/decisions/APP.md)): on six phone sizes in both lights, every heading on the Room, the House and the Booth begins on the cards' left line and none runs off the screen. |
| `node heading-gap.test.js <app www folder>` | One set of gaps under headings ([APP-41](../../docs/decisions/APP.md)): on six phone sizes, a title row sits 2 above its first part and a section heading 8 above its part, on the Room, the House and the Booth. |
| `node window-gap.test.js` | Windows keep the pages' gaps ([APP-42](../../docs/decisions/APP.md)): on three phone sizes, in the ticket window, the WIRE up window, Profile and Notifications, a heading sits 8 above its part, parts 8 apart, groups 24. Needs the backend's Python packages. |
| `node house-shows.test.js` | Signed in, the House and the Booth are drawn in the page on a phone and a laptop, and the Notifications panel still opens from the Room as a panel | the same |
| `node clean-pages.test.js` | A signed-in viewer's pages open clean and a sample shows only when asked for ([APP-38](../../docs/decisions/APP.md)); the page line, its words and its place for each tab on a phone and a laptop ([APP-39](../../docs/decisions/APP.md)). Phone and laptop, signed out, a new account, a real Watch; a tab change does not reload the page behind; the blank cards fit short phones and larger text; the question ideas and the Saved samples (seq 164) | the same |
| `node sample-r.test.js` | A sample cassette with no REelVIEW says so in R ([CAS-05](../../docs/decisions/CAS.md)): on a phone, a phone with larger text and a laptop, in both lights, the six samples show their one line and the button to The Conjuring, whole and clear of the share button; The Conjuring keeps its REelVIEW | the same |
| `node cassette-hold.test.js [web folder]` | The Cassette page on a phone: a hold on the wound Reel beats on the tape, on the hub and anywhere in the cassette's window, at once, a second and third time, and after the replay has ended; the line "Drag to turn it" never covers the arrow that leaves full screen (five phone setups) | Node, Playwright with Chromium |
| `node cassette-zoom.test.js [web folder]` | Zoom on the cassette ([CAS-22](../../docs/decisions/CAS.md)). Laptop: a double click, a trackpad pinch, the keys and a scroll while zoomed; the canvas is drawn again at the new size and stays inside the stage; a letter goes back to the whole cassette. Phone, full screen: pinch, two-finger move, double tap, and the arrow puts it back | Node, Playwright with Chromium |
| `node app-bridge.test.js <app www folder> [ios]` | A House or Booth kept alive behind a tab still reaches the mic, the recorder and the server under each phone's rule (UI-29); the Cassette page answers Back | the same |
| `python3 app-split-webkit.py <ios www folder>` | The same walk on WebKit, the iPhone's engine family | webkit2gtk-driver, xvfb, selenium |
| `node film-list.test.js <web or app www folder> [android]` | The film list under "I want to watch" (APP-23) on ten phone sizes and five laptop sizes: never cut across a row, round corners, above the keyboard and the tab bar, scrolls to its last film | Node, Playwright with Chromium; Capacitor's bridge for `android` |

Build an app's www folder first: `node android/tools/copy-web.js web` or `node ios/tools/copy-web.js web`. Add `--shots` to `app-split.test.js` for a screenshot of every screen, or a size such as `360x780` to run one alone.

Run one website test alone with a third argument: `signin`, `boothSaved`, `rackOpen`, `samplePick`, `cassetteBack`.

## CI wiring (repo: web/, extension/, .github/workflows/)

- `site-and-backend.yml`, after the existing Playwright smoke test: `node tools/qa/web-regress.js web`
- `extension.yml`: `node tools/qa/ext-stop.test.js extension && FILM_LIVE=1 node tools/qa/ext-stop.test.js extension && node tools/qa/ext-popup.test.js extension`

Put the four files in `tools/qa/`. `ext-popup.test.js` and `web-regress.js` look for Playwright in the normal module path first.

Status on Dec 7: with no fixes, `web-regress.js` fails 7 of 9 checks. W3 and W4 pass with the patches in `../patches/`. W1, W2 and W5 need changes inside the cassette page and stay red until then, so add `web-regress.js` to CI together with those fixes, or run it as a non-blocking job until they land.

## What these tests cannot see

They run in Chromium with phone emulation. They do not prove anything about a real iPhone's toolbar, safe areas, touch feel, memory limits or GPU. Use `../real-device-checklist.md` for that.
