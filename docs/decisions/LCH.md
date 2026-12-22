# LCH · After the course: stores, licences, law

What has to be true before Scenapse reaches the public, and the post-submission work already queued. Facts here were researched on 2026-12-12 and 2026-12-13; store and legal rules change, so re-check any of them before acting.

Status words: `TAKEN` decided and in force · `RULE` standing constraint · `REJECTED` deliberately not done · `SUPERSEDED` replaced (see link) · `PARKED` maybe later · `OPEN` waiting on a decision · `LESSON` learned the hard way.

### LCH-01 · Apple Developer Program and TestFlight `OPEN` · 2026-12-11 · Santhosh
Parked until after submission, now next. Enrol under the owner's Apple ID, add Harrish as a team member, and let GitHub Actions upload iPhone and Watch builds (no Mac needed for uploads). See [REC](REC.md) for the iOS build state.

### LCH-02 · Chrome Web Store listing `OPEN` · 2026-12-11 · Santhosh
So the extension updates itself instead of being re-installed from a zip. See [EXT](EXT.md).

### LCH-03 · AUTO-WIRE, opt-in `PARKED` · 2026-12-11 · Santhosh
The extension detects a film and recording starts with no disturbance: Apple Watch through the iPhone starting a workout, Wear OS background heart rate, a push that wakes the Android pocket recorder; on iPhone most likely a one-tap "WIRE it?".
- Guards: opt-in per device, a visible WIREd light, recordings under about 10 minutes dropped, gated on film detection (no trailers or clips).
- It bends "Scenapse speaks only when you open it" ([CPT](CPT.md)), so it needs a consent design before any build.

### LCH-04 · Android sideloading is ending `RULE` · researched 2026-12-12
Google's developer verification was enforced from 2026-09-30 in Brazil, Indonesia, Singapore and Thailand and goes global in 2027. After that, the sideloaded debug APK stops installing normally. A verified developer account and a Play (or verified) release are needed.
- Google Play personal accounts created after 2023-11-13 must run a closed test with 12 testers for 14 days before production.

### LCH-05 · Apple organisation enrolment needs a legal entity `RULE` · researched 2026-12-12
Entity, D-U-N-S number, a domain email and a website. A personal enrolment is the route until then.

### LCH-06 · Film data licences `RULE` · researched 2026-12-12
- TMDB: commercial use needs a paid licence.
- OpenSubtitles: the API key alone allows 5 downloads a day for the whole server, a signed-in free account 20 (checked 2026-12-22, [AI-30](AI.md)); commercial use needs a paid package.
Both power the Film Reader ([AI](AI.md)); the free terms cover the course build only.

### LCH-07 · Health data law applies `OPEN` · researched 2026-12-12
Washington's My Health My Data Act has no size threshold and allows private lawsuits. It needs separate consent to collect and to share health data, a health data privacy policy, and processor agreements with the AI vendors. Body signals from Scenapse fall under it.

### LCH-08 · No unpaid-tier model APIs on body data `OPEN` · proposed 2026-12-13
Unpaid tiers of some model APIs allow human review and training on inputs. Body data should go only to paid tiers with no-training terms. Proposed in the launch plan; awaiting the owner's review.

### LCH-09 · Data stance at launch `OPEN` · proposed 2026-12-13
Stay on SQLite with continuous backups (Postgres only when a trigger is hit), a warehouse only for de-identified events, raw sensor files kept 90 days. Proposed; awaiting review. Current state in [OPS-14](OPS.md).

### LCH-10 · The launch plan itself is private `RULE` · 2026-12-13
Business, legal and timeline items live in the owner's private launch plan, not in this repository.
