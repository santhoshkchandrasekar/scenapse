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

## Open
- `OPEN` Security and consent hardening items are kept in the owner's private notes, not in this public repository.
- `OPEN` Voice recognition on phones may send audio to Apple or Google; the privacy page says so.
- `OPEN` A backup restore has never been tested.

### BE-16 · Seat codes and the hub ride on the booking, no new timer `TAKEN` · 2026-12-22
`invite_api.py` hangs off `plan_api.py` by four small hook lists (seat given, seat taken back, booking made, booking read), so the booking module does not know about codes. `plan_codes` holds one live code a Splice (a draft before Book lasts two hours); `plan_blocked` holds who the host took out. `GET /api/seat/{code}` is public and rate limited by address: twenty wrong codes rest it for ten minutes. The hub's feed is read from what is already kept (`plan_alerts`, `notify_sent`, `ai_alerts`); "seen" is one number in the viewer's notification row.
- The seat email is sent in the request that gives the seat, once a seat (`plan_seats.mailed_ms`), never from a timer ([BE-14](BE.md)). It is the first thing Scenapse sends to a closed app without a push service.
- Not built: phone push. It needs Firebase and Apple push accounts only the owner can open.

