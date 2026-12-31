# Scenapse backend

One FastAPI server with a SQLite file. It signs viewers in with their WatcherName, records which
devices have checked in, takes the film clock from the browser extension and the motion recording
from the phone, and hands out one Review Cassette (JSON) per Watch.

## Run it on Windows

```powershell
cd "...\Project\Backend"
py -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python -m uvicorn app:app --port 8000
```

Or double-click `start.bat` after the first install.

Open http://localhost:8000. That is the landing page, served with a live ticket counter: sign up,
and each device row stamps "Ready to WIRE" the moment that device signs in. (The same page opened as
a file or as the published preview stays in its simulated mode.)

The landing page file is never edited for this. The server adds the live hooks while serving it
(`LIVE_HOOKS` in app.py), so the design can keep changing. If a redesign removes a line a hook
needs, the page is served as is in its simulated mode and the terminal says which hook is missing.

The landing page is read from the sibling folder `..\Landing Page` (`index.html` or
`scenapse-landing.html`). Change it with the `SCENAPSE_LANDING` environment variable.

## The phone needs https

Phone browsers only release the motion sensors to https pages. The simplest route is a free
Cloudflare quick tunnel (no account):

```powershell
winget install --id Cloudflare.cloudflared
cloudflared tunnel --url http://localhost:8000
```

It prints an address like `https://something.trycloudflare.com`. Open the landing page at that
address on the laptop too, so the QR code in the ticket counter points the phone at the right place.
The phone page is `/record`: sign in, press WIRE up, pocket the phone. It uploads a chunk every
30 seconds and stops by itself 15 seconds after the film ends on the laptop.

## The extension

In the ticket counter, "Add to Chrome" downloads `scenapse-extension.zip` (built from `..\Extension`).
Or load the folder directly: chrome://extensions, Developer mode on, Load unpacked, pick `Extension`.
Sign in from the toolbar button. The server address defaults to http://localhost:8000.

## API

| Method | Path | What it does |
|---|---|---|
| POST | /api/signup | name, watcher_name, email, password → token |
| POST | /api/signin | who (WatcherName or email), password, device (phone, ext, watch, web), label → token |
| GET | /api/me | viewer, device check-ins, open Watch |
| POST | /api/me/taste | genres, where, directors, actors, gadgets |
| POST | /api/devices/ping | heartbeat; returns check-ins and the open Watch |
| POST | /api/devices/skip | mark the smartwatch (or another device) as skipped |
| POST | /api/watches | start a Watch; also mode (streaming, theatre), screen (browser, tv, theatre), identified_by (extension, audio, manual), film_ref |
| POST | /api/watches/{id}/events | film clock event: kind, media_s, wall_ms, from_s (seek), rate, source, confidence |
| POST | /api/watches/{id}/reactions | reaction moments found on the device: laugh, gasp, scream, cry, applause, talk, movement, still, pulse_rise, pulse_drop |
| GET | /api/watches, /api/watches/current, /api/watches/{id} | list, open one, one with events and summary |
| POST | /api/recordings | multipart CSV chunk from the phone (take, idx, start_ms, end_ms, rows, watch_id) |
| GET | /api/watches/{id}/cassette | the Review Cassette for the analysis engine |

Every call after sign in sends `Authorization: Bearer <token>`. Passwords are hashed with scrypt.

## The film clock

Every reaction has to land on the right second of the film, so the clock is its own event stream.

| kind | meaning |
|---|---|
| start, play, resume | the film is running (resume = after buffering) |
| pause, stall, end | the film is stopped (stall = buffering: the viewer is still watching, the film is not) |
| seek | a skip; `from_s` is where it was, `media_s` where it landed. Summary splits skips into forward and back (rewatched) |
| sync | an anchor: this film second at this wall-clock ms. The extension sends one a minute; on a TV or in a theatre the phone sends them when what it hears matches the subtitles (`source: subtitle`) or the score and sound effects (`source: fingerprint`), with a `confidence` |

`media_at(events, wall_ms)` turns any phone or watch reading into a film second, or `None` if the film
was paused or buffering then.

Browser Watch: the extension starts it (`identified_by: extension`) and sends the whole clock.
TV or theatre Watch (not built yet): the phone identifies the film from the opening audio, starts the
Watch with `screen: tv|theatre, identified_by: audio`, then keeps it in sync with `sync` events.
Laughs, gasps and other room sounds are found on the phone and sent as reactions.

Privacy: audio is processed on the phone and never sent. The server has no audio endpoint, and the
recording upload refuses anything that is not a CSV of sensor readings. Only sync points and reaction
moments (kind, time, strength) arrive.

## The Review Cassette (format scenapse.cassette/0.2)

```
watch     film (title, ref, identified_by, service, duration); viewer; mode; screen; start and end
record    film_clock     every clock event with film time, wall-clock ms and source
          clock_quality  how many anchors, and from which source
          played         spans the film was on screen, pauses, buffering, skips, seconds skipped and rewatched
          unspoken       phone and watch recording chunks (CSV, epoch ms per reading)
                         reactions, each already placed on the film (media_s)
          spoken         Introspect answers (later)
playback  the Retrospect, written by the analysis engine (later)
```

## Tests

```powershell
pip install pytest httpx
python -m pytest tests
```

## Not built yet

The iPhone and watch apps (need a Mac); TV and theatre mode on the phone (film recognition from
audio, subtitle and fingerprint sync, on-device laugh and gasp detection; the server side is ready
for it); comparing Watches with friends; the Introspect interviewer and Retrospect writer (LangGraph
agents that read the Cassette); hosting beyond the laptop. Battery over a 2 to 3 hour film is untested.


## Extension routes (added Dec 6 2026)

| Method | Path | What it does |
|---|---|---|
| GET | /connect | Sign in or create an account, then hand the extension a one-time code (`?mode=signup`) |
| POST | /api/ext/link | (signed in) one-time code for the extension, valid 60 s, single use |
| POST | /api/ext/claim | code, label → the extension's own token |
| GET | /api/time | server clock, for the extension's offset check |
| GET | /api/rack | cassette previews: title, poster, date, status. No review data |
| POST | /api/films/resolve | page title, service, service id → film, and starts the film finder |
| GET | /api/films/{key} | film finder progress: steps, trivia, questions, subtitles found, screenplay link |
| POST | /api/watches/{id}/signals | tab switches, volume, fullscreen, leave/return, breaks |
| POST | /api/watches/{id}/prewatch | trivia shown and questions answered before the film |
| POST | /api/devices/ping | now takes an optional body `{recording, watch_id, streams, gadgets}`; an empty ping still works |

The film finder (film_finder.py) uses, when set: `TMDB_TOKEN` (catalogue and poster), `OPENSUBTITLES_KEY`
(SDH subtitle file; with `OPENSUBTITLES_USER` and `OPENSUBTITLES_PASS` the server signs in for a larger daily allowance), `ANTHROPIC_API_KEY` (Claude with web search: published screenplay link and sourced trivia;
model `SCENAPSE_SCOUT_MODEL`, default claude-opus-5-5 at low effort, once per film). With none set it uses the
local film notes in films/catalogue.json and subtitle files dropped in films/<key>/. `pip install anthropic` for
the Claude step. The Cassette JSON gains `record.context` (signals, pre-film answers, time away from the tab).


## Booked Watches (added Dec 19 2026, plan_api.py)

Website sign-ins only. Nothing runs on a timer: reminders and the link from a booking to its Watch are worked out when the viewer's page or a device asks.

| Method | Path | What it does |
|---|---|---|
| GET | /api/film-search?q=&region= | films by name, each with up to four places it plays (TMDB watch providers, JustWatch data); the local film notes without `TMDB_TOKEN` |
| GET | /api/film-places?ref=&region= | one film: places to stream, rent and buy, an in-theatres hint, Cassetted and Spliced counts once there are 20 |
| GET | /api/viewers/search?q= | viewers whose ViewerName starts with q (two letters or more); ViewerName and letter only |
| POST | /api/plans | book a Watch: film, mode (single, splice), place_kind (streaming, theatre), place, at_ms, tz, remind_mins (up to four, minutes before; remind_min still read), invite (ViewerNames) |
| GET | /api/plans | booked Watches this viewer hosts or holds a seat in, and what is due to be told |
| POST | /api/plans/{id} | the host changes mode, place, time or reminder |
| POST | /api/plans/{id}/cancel | the host calls it off |
| POST | /api/plans/{id}/invite, /seats/remove | the host gives a seat (five with the host) or takes one back |
| POST | /api/plans/{id}/answer | a guest takes or declines a seat; a declined seat is not offered again |
| POST | /api/plans/seen | mark a reminder or a seat as seen |
| GET | /api/plans/{id}/calendar.ics | the Watch as a calendar entry with its own alarm; the JSON also carries a Google Calendar link |

A device ping answers with `plan_alerts` as well (kinds `watch_due` with `lead_min`, `watch_invite`, `seat_answer`), each only while the viewer's switch for it is on.

## Seats by code and the hub (added Dec 22 2026, invite_api.py)

| Method | Path | What it does |
|---|---|---|
| POST | /api/plan-codes | a code for a Splice that is still being booked (lasts two hours; Book takes it over) |
| POST | /api/plans/{id}/code | the host's code for a booked Splice; `{fresh: true}` ends it and makes a new one |
| GET | /api/seat/{code} | public: the film, the time, where, the host, seats open. Nothing else |
| POST | /api/seat/{code}/take | the signed-in viewer takes the next open seat and agrees to share the Reel with the Splice |
| GET | /s/{code} | the friend's page (web/seat.html) |
| GET | /api/me/feed | the hub: what happened in the last 14 days, and how many are new |
| POST | /api/me/feed/seen | the hub was opened |

A booking read by its host carries `code`, `join_path` and `join_url`; each seat carries `via` (name or code). The device ping gains `hub_new`.

## Push (added Dec 31 2026, push_api.py)

| Method | Path | What it does |
|---|---|---|
| POST | /api/devices/push | a phone app's sign-in hands over `{address, platform}`, where the push service can wake it; an empty address forgets it. Answers `{kept, push}` (`push`: the host has the Firebase file) |

Tables `push_tokens` (one row per phone sign-in) and `push_told` (which alerts a viewer's phones were woken for, kept three days). A wake carries no content: the phone then calls `POST /api/devices/ping`. Off without `FCM_SERVICE_ACCOUNT_B64` (docs/SETUP.md, step 4b).

## Notifications (added Dec 19 2026, notify_api.py)

| Method | Path | What it does |
|---|---|---|
| GET | /api/me/notifications | every choice (remind, seat, seat_answer, introspect, reelview, splice), the reminder times in minutes, and what is always sent |
| POST | /api/me/notifications | change any choice, or `times` (up to four, each up to 14 days before) |
| POST | /api/me/notifications/asked | the one-time "Want a tap when the credits roll?" was answered: `{on}` |

A device ping also answers with `notify_prefs`, `remind_times` and `watch_alerts` (`introspect_waiting`, once per Watch, only while that switch is on). `POST /api/me/notify` still works and moves both "ready" choices.
