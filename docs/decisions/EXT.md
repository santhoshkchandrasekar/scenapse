# EXT · Browser extension

The Chrome extension (MV3) detects the film, holds it while the Watch arms, keeps the film clock and sends playback events. Code: `extension/`. Release steps in [AGENTS](../AGENTS.md); versions in [CHANGELOG](../CHANGELOG.md).

Status words: `TAKEN` decided and in force · `RULE` standing constraint · `REJECTED` deliberately not done · `SUPERSEDED` replaced (see link) · `PARKED` maybe later · `OPEN` waiting on a decision · `LESSON` learned the hard way.

### EXT-01 · The extension never alters a non-streaming site `RULE` · 2026-12-12 · Santhosh
"It shouldn't break anything, because that is one of the worst user experiences ever." Act only when the tab's own page is an enabled streaming site; never act inside embeds on other sites; whole-domain "Add site" refuses shared hosting (github.io, fly.dev and similar); the page bridge, and the hello that tells Scenapse's own pages which browser they are on (0.3.22, [UI-27](UI.md)), run only on the Scenapse site.
- Why: two leaks found in 0.3.17 (whole-domain Add site on shared hosting; the film script running inside YouTube embeds on any page, which paused videos and drew its card). Fixed in 0.3.18.

### EXT-02 · Hold the film and ask, don't auto-start `TAKEN` · 2026-12-06 · Santhosh
On a monitored site a film-length video is held and the viewer is asked "You wanna WIRE up?" (yes, no, expand). Yes arms the Watch; the checklist ticks itself from device pings; then the film starts. While it is held, a finder reads the catalogue, subtitles and script and shows trivia.

### EXT-03 · Sign-in happens on the website `TAKEN` · 2026-12-06
Install opens a welcome; Create account and Sign in run on the site, which hands the extension a one-time code. Rack previews link to the site.

### EXT-04 · Per-site optional permission `TAKEN` · 2026-12-06
A list of streaming services, each switched on by the viewer, with a minimum film length.

### EXT-05 · Film leader before the film `TAKEN` · 2026-12-06 · Santhosh
A real countdown clip (Pixabay 144961: 3, 2, 1), graded deep wine velvet, not blood red. Skippable; skipped for reduced motion, hidden tabs and tiny players; falls back to a plain start if the clip does not play within 1.2 s. Drawn in the browser's top layer since 0.3.15 (it was hidden behind modal players).
- Rejected: a leader drawn in code ("why code, use a real clip"); a real SMPTE leader (5, 4, 3, 2; he chose 3, 2, 1); synthetic clips.

### EXT-06 · One Watch per tab `TAKEN` · 2026-12-08
Also: next episode is taken from the ended card; the title comes from the top frame; shadow DOM is searched.

### EXT-07 · Real film names `TAKEN` · 2026-12-08
Page title before og:title; strip "Full Movie", "Online", "- Watch ... on X", media file names and codec tags. A crowd table maps a service's id to a name once any page has shown it; site-name-only titles wait for a name.
- 2026-12-19: the film finder searches a title again with a spaced dash read as a colon ("Caminandes - Gran Dillama" is listed as "Caminandes: Gran Dillama"). Live since PR 38; the live match is not checked yet.
- `OPEN` The first viewer of a new title sees "This film" until the player shows its name.

### EXT-08 · Watch ends `TAKEN` · 2026-12-07
On ended, Stop, or tab close past 95%; after 90 s paused in the credits.

### EXT-09 · Extension looks like the product `RULE` · 2026-12-06 · Santhosh
Reuse the V3 phone components. Rejected looks: italic serif headline, a generic card, three equal buttons ("reads like AI made").

### EXT-10 · Server safety rules `TAKEN` · 2026-12-06
Server closes a Watch with the film position; rejoining the same title within 15 min resumes it; quiet Watches close at 20 min. Token idle expiry: web 12 h, devices 30 days. Rate limits on sign-up and sign-in. Finder caps per viewer per day and per hour, only after a catalogue match.

### EXT-11 · Icons `TAKEN` · 2026-12-12 18:25 to 18:38 · Santhosh
Extension icons, the website tab icon, the touch icon and the link preview are the cassette **cut to its shape** (velvet body, blush border, peach and blush reels, transparent outside); link card on a velvet ground. Installed app icons keep the velvet tile (launchers cannot crop to a cassette).
- Superseded: one icon everywhere = the app tile (2026-12-11). Rejected: a red-outline plain cassette; the house-dark link card.

### EXT-12 · Updates reach people through the Chrome Web Store `PARKED`
Automatic updates need a Web Store listing ($5). Until then the site's download is the way in.
