# BE · Backend, data, accounts and privacy

One FastAPI app with one SQLite database on one Fly.io machine. Code: `backend/`. The AI routes have their own contract in `backend/AI.md`.

Status words: `TAKEN` decided and in force · `RULE` standing constraint · `REJECTED` deliberately not done · `SUPERSEDED` replaced (see link) · `PARKED` maybe later · `OPEN` waiting on a decision · `LESSON` learned the hard way.

## Shape

### BE-01 · One FastAPI app + SQLite `TAKEN` · 2026-11-29
One process serves the API and the site. Passwords with stdlib scrypt. Bearer tokens per device kind (web, phone, watch, extension); a phone, watch or extension token cannot read Rack data.
- Scale path (not yet): Postgres when there are many viewers; see OPS-14.

### BE-02 · One machine, always `--ha=false` `RULE` · 2026-12-07
SQLite has a single writer, so there is exactly one machine. A deploy restarts it for seconds: never deploy during a Watch (CI waits for active Watches).

### BE-03 · Host = Fly.io `TAKEN` · 2026-12-07 · Santhosh
Runs the code unchanged with a volume for the database and recordings (grown from 1 GB to 3 GB; daily snapshots kept 14 days).
- Rejected: Netlify (static only; used for one day, Dec 6), Google Cloud and Supabase (each needed a rewrite to Postgres or a second host).

### BE-04 · The film clock `TAKEN` · 2026-11-29
Events start, play, resume (running) and pause, stall, end (stopped), seek, plus sync anchors (the extension every 60 s). Any wall-clock moment maps to a film second. Each Watch records mode, screen, how the film was identified, and the film reference.

### BE-05 · Shared cassette format `TAKEN` · 2026-11-29
One JSON cassette format shared by every part (`scenapse.cassette/0.x`), agreed before the parts were built.

### BE-06 · The API only grows `RULE` · 2026-12-07
A route or parameter that installed apps use is never removed or made stricter; a breaking change gets a new path. `tools/api_contract.py` fails the build otherwise. Same idea for the database (`schema_contract.py`) and the native bridge (`native_contract.py`).

## Privacy by construction

### BE-07 · No sound can arrive `RULE` · 2026-11-29
The server accepts CSV sensor uploads only. SpliceCast turns arrive as text; audio never leaves the phone.

### BE-08 · Film history is never read by AI `RULE` · 2026-12-09
Imported Letterboxd, IMDb or Netflix history feeds the Room only. Feeding it to any prompt needs Santhosh's ask first and a privacy-page change (titles, years and ratings only, never review text).

### BE-09 · A delete or a leave costs no money `RULE` · 2026-12-12 00:35 · Santhosh
Leaving a Splice, removing a member or deleting a cassette triggers no AI call. Other members' stored Splice lines are trimmed in code (lines naming the leaver go; the rest stay unchanged). Waiting AI jobs are cancelled and blanked; `ai_jobs` rows are never deleted, because caps and daily dollars are counted from them.
- Known limit: a line that leans on the leaver without naming them can survive; a new Sync among the remaining people is not found without AI.

### BE-10 · AI spend caps `TAKEN` · 2026-12-07
Limits re-checked atomically when a job is queued (429 with a sentence to show). One viewer may use a fifth of the server's hourly jobs and of the daily dollar ceiling; all accounts from one sign-up address together four fifths (wide, so a class on one Wi-Fi fits). The address is stored only as a salted hash. Daily per-viewer caps are listed in `backend/AI.md`.

## Accounts and consent

### BE-11 · Account basics `TAKEN` · 2026-12-07 · Santhosh ("do this all now")
Pages: privacy, terms, support, account, reset, verify, ops. One consent wording for every client (GET /api/legal). Consents: terms (required); motion, pulse, voice, study (optional). Changing the policy version re-asks everyone. Export gives a zip including raw recordings. Delete needs the password and typing DELETE; the row is emptied and kept so ids are never reused. Reset links last 30 min, work once, and sign out every device. Metrics come from our own tables; no third-party analytics.

### BE-12 · Report a bug `TAKEN` · 2026-12-08 · Santhosh
A menu row plus a small floating icon that "doesn't hide anything and doesn't break anything": hidden while recording, scrolling, typing, in full screen and during the openings. App and page info attached.

### BE-13 · Wording `RULE` · 2026-12-08 · Santhosh
In the product, say "the builder" ("It goes straight to the builder."). Footer links (Privacy, Terms, ...) stay on one line, never wrapping.

### BE-14 · Booked Watches cost nothing while Scenapse is closed `TAKEN` · 2026-12-19
`plan_api.py`: bookings (`watch_plans`), seats (`plan_seats`), told-once notes (`plan_alerts`) and a 24 hour copy of where each film plays (`film_places`). No timer runs: a due reminder is noticed when the viewer's page or a device ping asks, and a booking is tied to the Watch it became the same way. Film search asks TMDB once per film and keeps the answer; the same letters typed again within 10 minutes cost nothing; without `TMDB_TOKEN` the search answers from the local film notes and claims no places. Booking routes take website sign-ins only. Deleting an account removes its bookings and seats with everything else, because both tables carry `viewer_id`.
- Rejected: a scheduler or push service for reminders (a second moving part on one machine, and [CPT-10](CPT.md) wants Scenapse quiet until opened).

### BE-15 · Notification choices live on the account, and still no timer `TAKEN` · 2026-12-19
`notify_api.py`: `notify_prefs` holds only what the viewer chose (one JSON row; the rest follows the defaults) and `notify_sent` holds one row per told Introspect note. Every sender asks it: the device ping lists a kind for a device only while its switch is on. `viewers.notify` stays as the older apps' single switch and is true while either "ready" switch is on. A booked Watch carries up to four reminders (`remind_more`; `remind_min` stays the nearest one for older pages and the calendar alarm).
- "Your Introspect is waiting" is worked out on a ping, like booked Watches ([BE-14](BE.md)): a Watch that ended in the last two hours with nothing answered. The recording phone hears it on the same ping that tells it the Watch ended.
- With Scenapse closed, the phone's own clock carries the reminders; the server still runs nothing on a timer.
- Rejected for now: web push (a service worker, VAPID keys and a ticking thread on the one machine); it is the way to reach a closed browser and is listed in [OPEN](../OPEN.md).

### BE-27 · Push is an empty wake, and the phone asks for the rest `TAKEN` · 2026-12-31 · Santhosh
He saw notifications inside the Android app and none in the phone's bar ("I see it inside the app but I dont see it in the phone bar"), and on hearing that a closed app needs a push service: "Do everything needed."
- `backend/push_api.py`. The phone app hands over its push address (`POST /api/devices/push`, phone sign-ins only, table `push_tokens`). The address sits beside that phone's sign-in and goes with it: sign-out, password reset, account delete, or Firebase calling it dead.
- One thread looks every 20 seconds, only for viewers with an address, at exactly what that phone's ping would be told, so the switches of [APP-21](APP.md) decide here too. Something new that the viewer's phones were not woken for yet (`push_told`) sends each phone one wake.
- The wake is empty. No film, name or text goes to Google: the phone answers by asking this server over its own sign-in (`POST /api/devices/ping`) and writes the notification itself ([APP-57](APP.md)). Why: the push service then learns only that a phone was woken, and old and new alert code stay one path.
- This is the timer [BE-15](#be-15--notification-choices-live-on-the-account-and-still-no-timer-taken--2026-12-19) did without. It exists only for viewers whose phone has an address, which also means "The credits rolled" and a due reminder are now noted without any device looking.
- Off until the host has the Firebase service account (`FCM_SERVICE_ACCOUNT_B64`, [SETUP](../SETUP.md) step 4b): no thread, nothing sent, addresses are still kept. `SCENAPSE_PUSH=off` switches it off by hand. `cryptography` joins the server's requirements to sign the access-token request; nothing else was added.
- The database is never held while a wake is on its way (SQLite has one writer, [BE-02](#be-02--one-machine-always---hafalse-rule--2026-12-07)).
- Rejected: sending the notification's words through the push service (film titles and a friend's ViewerName would pass through Google, and the switches would have to be checked in a second place). Rejected: the Firebase Admin library (a large dependency for one signed request).
- Not built: the iPhone (Apple push needs the paid Apple account, [OPS-21](OPS.md)) and web push for a closed browser.
- Tests: `backend/tests/test_push.py`.

### BE-17 · A Watch closed for silence opens again when its film carries on `TAKEN` · 2026-12-22 · Santhosh
"Do everything. I want this to be 100%." From the loose-ends audit: a laptop asleep or offline for more than 20 minutes mid-film had its Watch closed ([EXT-10](EXT.md)), and every film event after that was refused and dropped, so the rest of the film was lost. Reproduced first: the first event after waking got a 409.
- The close after 20 quiet minutes is a guess; the film carrying on is the evidence against it. A film clock event for a Watch that only the server closed opens it again (`can_reopen`, `reopen_watch` in `app.py`): the server's own end is taken back, everything recorded stays, the Watch keeps its number.
- It stays closed when the viewer or the film ended it, when a later Watch replaced it, more than 8 hours after it started, or once anything was made from its end: its Introspect begun, a REelVIEW asked for, a Splice's lines written (`REOPEN_VETO`, filled by `ai_api.py`). Then the extension is told so and the film is offered again like any film ([EXT-17](EXT.md)).
- Time asleep is never film played. When the extension's clock was running, then silent for a minute or more, and the film sits 45 s or more behind where it would be had it played, the server writes a `stall` at the moment the film must have stopped and a `resume` now (`asleep`, device `server`). This also covers a sleep too short to close the Watch, which used to count as film played and put every phone reading taken in it on a scene nobody saw. An ad break keeps its 15 s heartbeat and is left to the context layer as before.
- Splice: friends' Watches that ended only because the host's did open again with it (`splice_api._reopened`); someone the host took out stays out. Lines for that Splice still waiting in the queue are taken off it and written at the real end.
- The device ping answers `held_watch` (`{id, open, resumable}`) when a device names a Watch that is not the open one. No new route, table or timer.
- The phone needs no change: it keeps recording for 5 to 20 minutes after a Watch closes and carries on when it sees it open; its chunks are taken either way ([REC](REC.md)).
- Rejected: a ping alone opening the Watch again (a paused film in a tab left open overnight would never end); keeping every quiet Watch open longer (the Introspect would wait on a film nobody is watching); a second Watch for the rest of the film (two half cassettes for one viewing).
- `OPEN` Tried in a real Chromium stopped mid-film (`tools/qa/ext-sleep.test.js`), not yet with a real lid on a real laptop.

### BE-22 · The hold on the phone ends the Watch everywhere `TAKEN` · 2026-12-30 · Santhosh
He asked whether a WIREd film can be stopped from the apps. "Press and hold to end the Watch" stopped only the phone's own recording: the Watch stayed open on the server and the laptop stayed WIREd. His word: "yes do it".
- `POST /api/watches/{id}/end` (`app.py`, scope `watch.end` for phone, watch and extension sign-ins). It writes the same `end` the laptop's Stop writes, device `phone`, at the film second the clock vouches for (a paused film: where it sits). No new table or timer.
- Only the caller's own Watch. A Splice friend's hold ends theirs and leaves the host's film and the other friends running; the host's hold ends it for everyone, as Stop on the host's laptop does.
- Asked twice, it answers `already` (a retry on bad signal is never an error). The recording's last chunks still land: they carry the Watch's number.
- Whether the cassette is finished or unfinished is read from where that end sits in the film, by the same rule as a laptop Stop. No special case for the phone.
- The ping's `held_watch` gains `ended_by` (`viewer` or `server`) so the laptop knows the end stands ([EXT-21](EXT.md)).
- The Android screen sends it from its page (`android/web-app/app-record.html`), so installed apps get it with the screens, no new app. An end that could not be sent is kept and sent again. The iPhone's hold is native (`Recorder.endWatch`) and arrives with its next build.
- Not done: End on the Apple Watch and Wear OS apps still stops only the wrist's recording.
- Rejected: letting the phone send film clock events (`watch.events`): a leaked phone sign-in could then rewrite a film's clock. Guessing the end from the phone going quiet: a phone that ran out of battery would end the film.

### BE-20 · A cassette's facts can be corrected, the recording never `TAKEN` · 2026-12-24 · Santhosh
Edit details in the cassette's menu ([CAS-24](CAS.md)): when it was watched, streaming or theatre, the place, and who was there. `backend/details_api.py`: `PUT` and `DELETE /api/watches/{id}/details`, table `watch_details`, website sign-in only, the viewer's own ended Watch.
- The Watch keeps its own start time, mode and service: the Reel is lined up against that clock and a Splice against that Watch. What the viewer says is kept beside it and shown in its place on the ticket and in the Rack (`details` on `GET /api/watches`); "As recorded" removes it.
- Who was there is the viewer's own note, read by nobody else and never drawn on a shared picture. A Watch on a Splice takes no names: its seats say who was there.
- The row goes with the Watch and with the account (both clear every table that names the Watch or the viewer).
- His yes, 24 Dec: the Privacy page names these details in "What we collect" (Cassette details), so the policy version is 2026-12-24 and everyone is asked to agree again.

### BE-25 · A SpliceCast question waits for its answerer `OPEN` · 2026-12-30 · Santhosh
For the couch ([APP-55](APP.md)). Additive: the first SpliceCast's whole turn (question and answer in one call) still works for older apps.
- `POST /api/splices/{id}/turns` with no `answer_text` asks a question that waits; only the viewer whose turn it is may (409 otherwise). With `chat: true` it is a ChitChat line. `POST /api/splices/{id}/turns/{turn_id}/answer` is for the answerer alone, once.
- `GET /api/splices/{id}/cast` is the couch in one read: members with who is here and answers given, whose turn, my unasked questions, questions waiting on me, questions I am waiting on, and every line said. Reading it marks the viewer as here (`sc_seen`); here means read within 20 seconds.
- The turn is worked out, not stored: the seat after the last asker among those here, moving on each minute nobody asks.
- Only answered words count as spoken: a waiting question never reaches the agents or the cassette. ChitChat lines count as their speaker's words.
- Carry over needs no new route: the page calls `POST /api/watches/{id}/introspect/end`, which closes the Introspect so the REelVIEW can start. Before this a Splice cassette's Retrospect side asked for an Introspect for ever.
- Tests: `backend/tests/test_cast.py`.

### BE-24 · In a Splice the host's double tap is the go `TAKEN` · 2026-12-30 · Santhosh
"How does Scenapse know what everyone has tapped without knowing how many are gonna watch?" It did not. `_go` released the film when at least one person had tapped and nobody who had JOINED was still to tap, so a host who tapped while a friend was still scanning the code started without them. His call: "let the Host know that they have to tap last".
- `_go` in `splice_api.py`: alone, the viewer's own tap releases the film, as before. In a Splice only the host's tap does. A friend's tap says ready and never starts the film; a friend who taps after the start still records from that minute.
- The answer names the host (`host` on each person) and carries `host_go` and `host_armed`, so the laptop card, the pill and every phone draw one list of who is in and who has tapped ([EXT-23](EXT.md)). "The splice counters and checklist should basically be in sync across apps and the host's extension."
- "Start without someone" (`/skip`) has nothing left to do: `can_skip` is always false and the route answers 409 to the host. Kept so older apps get an answer.
- Older extensions and apps read `release`, `armed`, `waiting` and `total` as before and simply start on the host's tap.

### BE-23 · A film left unfinished carries on in the same Watch, whatever day it is `TAKEN` · 2026-12-30 · Santhosh
"When I come back to the movie in a gap of a day, it should just resume." Before this the rest of a film watched another day became a second Watch: one film, two half cassettes ([BE-17](BE.md) covers only the same sitting, 8 hours).
- `left_at` in `app.py` says whether a closed Watch is unfinished and where it stopped: the film's last known position, at least three minutes in, with the furthest point it ever reached still before the end credits. Closed by the server, by Stop WIREing or by a browser that died makes no difference; nothing keys on who wrote the end.
- "Unfinished only counts where they stopped in a scene, not in the end credits. People usually close the browser before the credits" (his words). The credits start where the film's scene map says its last scene ends (`ai_api._credits`: a wordless stretch that runs to the end, or the end of the last scene); with no map, or a map of another cut, at 92% of the running time; never before 85%. Someone who saw the ending and went back for a scene has finished.
- `POST /api/watches/left` (scope `watch.start`) answers the viewer's latest unfinished Watch of a film, by film entry or by name with a matching length, with a `recap` line when the film has a scene map. It sweeps first, so a browser killed mid-film is closed at its last sign of life (the film clock arrives every 15 s) and remembered.
- The Recap is the map's own sentence for the scene BEFORE the one the viewer stopped in (`ai_api._recap`: the latest scene that had ended by then), "never the current scene": that one is still to be watched to its end. No model is called. No map, or no scene ended yet, no line.
- Continue is the start route with `continue_id` (`continue_watch`): the Watch's end is taken back whoever wrote it, a server `pause` stands in its place when the film was running, any other open Watch closes, the phone's double tap is asked for again, and `watches.continued_ms` is set. The day in between is a pause, never film played. The Watch keeps its number.
- It stays as it is once anything was made from its end (`REOPEN_VETO`: Introspect begun, REelVIEW asked for), after 30 days, and for every Watch on a Splice (a Splice is one room on one evening).
- `/api/rack` says `status: "unfinished"` with `left_s`; a Watch's JSON carries `left_s`. No "your Introspect is waiting" alert for an unfinished film (`notify_api`). A press of Continue on the site (`/api/wire/start` with `continue_id`) keeps the Watch's own address, read on the server from the viewer's own Watch, so the extension opens the film's page and not a search.
- One unfinished Watch per film, the latest: a later Watch of the same film that got past its first three minutes takes the older one's place, and the older half is a cassette of its own (Introspect, no Continue). The same film is the same film entry, or the same name with a running time within two minutes or 5% (another service, its own logos). Another cut of another length is a Watch of its own: minute 47 is not the same place in it.
- A scene after the credits: the credits are the long wordless stretch late in the film (from 85%, 90 s or more) with at most five minutes of scenes behind it. Leaving in it is a finished film.
- "Changed my mind" (`POST /api/watches/{id}/introspect/back`, `watches.back_ms`): an Introspect begun on an unfinished film and not finished is set aside, its answers kept, and the Watch can be carried on again. A new answer takes that back. No way back once the Introspect was finished (a REelVIEW is made from it). The Watch says `undo` when the way back exists.
- Rejected: opening the Watch again by itself days later (nothing is evidence but the viewer's yes); a Recap written by a model (cost, and a risk of telling what comes next); a second Watch joined to the first afterwards (two recordings to stitch, two numbers).
- `OPEN` The 30 days and the 92% are picks, his to change. A scene after the credits is not known to a map that ends in words; then the 92% stands. Splices are left out. Tests: `backend/tests/test_continue.py`, `tools/qa/ext-continue.test.js`.

## Open
- `OPEN` Security and consent hardening items are kept in the owner's private notes, not in this public repository.
- `OPEN` Voice recognition on phones may send audio to Apple or Google; the privacy page says so.
- `OPEN` A backup restore has never been tested.

### BE-16 · Seat codes and the hub ride on the booking, no new timer `TAKEN` · 2026-12-22
`invite_api.py` hangs off `plan_api.py` by four small hook lists (seat given, seat taken back, booking made, booking read), so the booking module does not know about codes. `plan_codes` holds one live code a Splice (a draft before Book lasts two hours); `plan_blocked` holds who the host took out. `GET /api/seat/{code}` is public and rate limited by address: twenty wrong codes rest it for ten minutes. The hub's feed is read from what is already kept (`plan_alerts`, `notify_sent`, `ai_alerts`); "seen" is one number in the viewer's notification row.
- The seat email is sent in the request that gives the seat, once a seat (`plan_seats.mailed_ms`), never from a timer ([BE-14](BE.md)). It is the first thing Scenapse sends to a closed app without a push service.
- Not built: phone push. It needs Firebase and Apple push accounts only the owner can open.

### BE-18 · A deleted ViewerName rests for 30 days, and the server's builder pages are closed `TAKEN` · 2026-12-22
From the 2026-12-22 walk through every loose end. Friends know a viewer by their ViewerName, so a name freed the second its account is deleted could be taken by someone else to pass for them. `held_names` keeps two salted marks for 30 days, the name's and the email's, never the name or the email; the same email may have the name back at once, so a person who deleted by mistake returns as themselves. Deleting an account also removes the "joined your Splice" line it left in the host's feed, the one place a first name outlived its account.
- The address behind every per-address limit is read from the host's own header ([PR 58](https://github.com/santhoshkchandrasekar/scenapse/pull/58)); a sign-in for a name nobody has does the same work as a wrong password.
- `/docs`, `/redoc` and `/openapi.json` are off; `tools/api_contract.py` reads the same description in process. `/robots.txt` keeps search engines to the public pages. Pages may be framed by Scenapse pages only.
- A QR picture is kept after it is first drawn and new ones are limited per address; the extension zip is built once per change of its folder.
- The website keeps a sign-in for 30 days of no use, like the apps and the extension (it was 12 hours; the owner's word, 2026-12-22). A sign-in the phone app makes for its own pages keeps its hard end.
- Rejected: holding the email as well (the person may come back with it the same day); keeping the name itself in the hold (a mark is enough to compare).
- The privacy page says so since the wording round of 2026-12-22 (BE-19).

### BE-19 · The legal pages after the course: an independent project, and the course consent retired `TAKEN` · 2026-12-22
- The course ended on 2026-12-12. Privacy, Terms, Support and every page footer now say an independent project in early testing, run by the two named people; the course is history in one sentence, and the line that Northeastern University does not run Scenapse stays.
- The course evaluation consent (`study`) is retired, not deleted: `/api/legal` no longer lists it, so no new viewer is asked on any surface. A viewer who said yes still sees it in Account through `past` on `/api/me/consent` and can withdraw it. The records stay as proof the report had permission.
- The Privacy page now names what was missing: booked Watches and seats, the photo, the screenshot on a bug report, the seat email, and the 30 day mark of a deleted ViewerName (BE-18).
- These are changes in substance, so `POLICY_VERSION` is 2026-12-22 and each viewer is asked to agree once more. The server does not enforce consent yet (`SCENAPSE_REQUIRE_CONSENT` is off), so nothing stops recording meanwhile.
- Rejected: fixing only the course words without a new version (the page would still leave facts out); dropping the university's name altogether (the disclaimer protects both sides while course testers are still here).
- `OPEN` A company in place of the two names, a lawyer's read of the liability cap and the governing law, a cookie and storage notice, and a named contact for European and California requests ([LCH-07](LCH.md), [LCH-09](LCH.md)).

### BE-21 · The extension's streaming list is kept on the account `OPEN` · 2026-12-30 · Santhosh
For [EXT-20](EXT.md) ("yes", 18:43, to storing the list on the server). `sites_api.py`: one row per viewer in `ext_sites` with the ids switched on, the sites the viewer added (name, address patterns, and for one page its address), the minimum length, and a `rev` that rises with every change.
- GET and POST `/api/me/sites`. A change names one site and whether it is on, so two browsers changing different sites never undo each other. The extension sign-in gained the `sites` scope; a phone or watch sign-in cannot read the list.
- Only the shape the extension writes is stored: patterns must read `*://host/...`, unknown keys are dropped, 80 sites at most. The list is data, not leave to act: every browser asks its own permission.
- The row has a `viewer_id`, so the export and the account delete take it with the rest. The privacy page lists it under "What we collect". The policy version was not raised; that re-asks every viewer. Asked whether to raise it, his answer on 30 Dec, 18:54: "nah".
- Test: `backend/tests/test_sites.py`.

### BE-26 · A viewer's Watchlist `TAKEN` · 2026-12-31 · Santhosh
For [APP-57](APP.md). Additive: table `watch_list` and one column, `watch_plans.listed_ms`.
- `GET /api/watchlist` gives `{films}` newest first; `POST /api/watchlist` adds a film (one line per film, by its reference or its name; 409 at a hundred); `POST /api/watchlist/{id}/remove` takes one off. All in the `plans` scope.
- Reading the list first tidies it: a Watch the viewer hosted that is four hours past its time, not cancelled and with no Watch made from it is put on the list once (`listed_ms`), and a listed film that has since been watched or booked is taken off. Bookings already past when this shipped are marked and never moved, so every list starts empty.
- Booking a film takes it off the list at once (a hook in `plan_api.NEW_HOOKS`). Erasing an account removes its list with everything else that carries the viewer's id.
- Code `backend/watchlist_api.py`. Test: `backend/tests/test_watchlist.py`.
