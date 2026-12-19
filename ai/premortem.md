# Scenapse AI core: premortem (devil's advocate, Dec 2 2026)

Verdict: proceed with fixes. Resolutions are in Scenapse-AI-Core-Design.md.

1. The two docs contradicted each other (relation kinds, dropped Views still used as Writer examples, who picks the first look, "exactly 3" vs "show fewer", event kinds, size/colour scales). Fix: one contract; research canonical for kinds, events, selection, scores; architecture for transport and storage. RESOLVED in the design doc.
2. Phone-only Views may be bland. Fix: rerun scoring without the watch. CHECKED: Rock On top 3 unchanged phone-only (hand-entered phone values).
3. A View may read as a verdict ("Sleepy, but couldn't sit still") or a pun read as emotion ("Moved by the voicemail"). Fix: ban "but" against the viewer's word and double-meaning words. RESOLVED: "Sleepy and shifting", "Stirred at the voicemail".
4. Blush Views conflict with "every View holds both Spoken and Unspoken". Founder decision 1.
5. The Film Reader cannot see dialogue-free scenes; Bollywood SDH cues are sparse; cut mismatches shift times. Fix: hand-mapped libraries for the demo films; report the Film Reader's boundary score as its own result.
6. Too much for 3 weeks; evaluation needs 10+ viewers; Tears of Steel too short. Fix: freeze scope, recruit 10 classmates now for 30-minute feature clips, claim only the eval actually run.
7. Demo latency 40 to 100 s; preview models. Fix: pre-run cached Reelview for the demo; pin model ids in week 1.
8. Heart-rate privacy: raw bpm sent to models; the viewer's data at Google. Fix: send relative strength only; written consent or anonymise; consent screen and deletes in week 1; confirm paid-tier data terms.
9. Recognition test can pass with bland Views. Fix: headline metrics are "Did you know this" and "Sounds like me".
