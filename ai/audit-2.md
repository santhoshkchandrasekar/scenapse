# Scenapse AI core: second audit (devil's advocate, Dec 2 2026, evening)

Verdict: proceed with fixes. The engine is honest and buildable, but the Views read like sensor captions, the design stops at one viewer and one Watch, and its cost and privacy plan do not hold at scale.

## Magic
- F1. Nobody would screenshot the v1 Views. Shareable cards run on surprise, comparison, rarity and wit; the style card banned or ignored all four.
- F2. The style card broke its own rules ("Stirred" and "Hardest hit" carry two meanings; "really sang" is a verdict on the film).
- F3. Rule changes: allow figurative wording when the literal reading can be checked; allow "but" when it frames a discovery, not a correction; replace the literal body-word list with a whitelist of claims; 2 to 8 words plus an optional kicker; allow short film lines as anchors. Keep: no unnamed emotion, no anticipation without a cue, no labels, evidence ids, no confounded event as a reaction, no raw numbers to models.

## Limits
- F4. Six kinds leave out signals already captured: rewind, pause, skip, hand to face, clap, tapping along, carry. Add Mirror, Sync, Aftershock, Replay, Rarity, Drift, Company.
- F5. Views will repeat: fixed Q1 becomes wallpaper by Watch 50; novelty dimensions cannot score "vs last time", "vs the crowd", "with the character", "with the music"; crowds hit the same peaks. Fix: phrase memory per film and per viewer; give the Writer the viewer's last 20 headlines; measure distinct headlines per 1,000 Watches of a film.

## Scale
- F6. $0.45 a Watch is about $450M at a billion Watches. Fix: strongest model for the first look only; film-side wording written once per film and reused.
- F7. A Film Library per film and per cut does not scale by hand; subtitle sourcing is a copyright and terms exposure. Fix: crowd sync, licensed metadata, or timing read from the player.
- F8. SQLite allows one writer; move to Postgres plus object storage. Abstraction layer and pinned fallback per model role. Batch the checks.
- F9. Washington's My Health My Data Act (RCW 19.373) covers vital signs and data derived by algorithms, so even phone-motion Views plausibly count as health data. Separate consents for collection and sharing; impact assessment; EU residency; data processing agreements with zero retention.
- F10. Verbatim quotes on share cards can carry abuse. Filter quotes; keep quotes off public cards by default.
- F11. "Nothing is compared across people" blocks crowd reaction maps, rarity and a Human Library learned from data. Fix: compare within-Watch ranks across the crowd, never raw levels or people.
- Competitor: Scream Score already pairs watch heart rate with horror films and fear scores. Scenapse's edge is the words, not the body data.

## Inconsistencies
- F12. "One full film each" vs "30-minute feature clip".
- F13. "Code picks Views", but novelty depends on what the Interviewer extracts as said.
- F14. Phone-only result rests on hand-entered values from one viewer; weights and gates are not fitted.
- F15. Size compares bursts and multi-minute stretches with no common scale.
- F16. "Neither layer alone is magical" vs body-only blush Views.

Sources: RCW 19.373 (lawfilesext.leg.wa.gov), IAPP MHMDA overview, Scream Score (JoBlo, App Store). GDPR special-category reading is from a secondary source.
