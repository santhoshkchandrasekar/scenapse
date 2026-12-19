# Decisions

Every product decision behind Scenapse: what was chosen, why, when, who decided, and what was deliberately not done. This page is the index. Read it, pick one brick, open only that file.

Rejected ideas stay in the files on purpose. If we forget why something was not done, we walk back into it by accident.

## How to look something up

1. Find the brick below.
2. Open its file and search for a word or an ID (`grep -n "Splice" docs/decisions/APP.md`).
3. Before proposing anything, search that file for "Rejected" and "REJECTED". If your idea is there, it was already tried.

IDs look like `APP-16`. They never change and are never reused. How to add or change an entry: [AGENTS](AGENTS.md).

Status words: `TAKEN` decided and in force · `RULE` standing constraint · `REJECTED` deliberately not done · `SUPERSEDED` replaced (see link) · `PARKED` maybe later · `OPEN` waiting on a decision · `LESSON` learned the hard way.

## Bricks

| ID | Brick | Covers | Read before |
|---|---|---|---|
| [ORG](decisions/ORG.md) | Origin and course frame | How the idea was chosen; the ideas dropped on the way | Proposing a new direction |
| [CPT](decisions/CPT.md) | Concept and product rules | What Scenapse is, and what it refuses to be | Any feature |
| [VOC](decisions/VOC.md) | Vocabulary and naming | Every product word, why it won, what it replaced | Writing any copy |
| [SEN](decisions/SEN.md) | Sensing and field evidence | What phone, smartwatch and earbuds can and cannot tell | Promising any body signal |
| [REC](decisions/REC.md) | Recorders and native apps | Android, iPhone, watches, the web recorder | App or recorder work |
| [EXT](decisions/EXT.md) | Browser extension | Film detection, the film clock, safety on other sites | Extension work |
| [BE](decisions/BE.md) | Backend, data, accounts | FastAPI and SQLite, privacy and deletion rules | Server work |
| [AI](decisions/AI.md) | AI core and agents | REelVIEW, Introspect, models, safety, cost | Prompt or agent work |
| [OPS](decisions/OPS.md) | Hosting, repo, CI, releases | How code reaches people | Shipping anything |
| [BRD](decisions/BRD.md) | Brand and design principles | Colour, type, logo, the rules against looking AI-made | Any visual work |
| [UI](decisions/UI.md) | Design system and app shell | Navigation, sizes, motion, screen engineering | Any screen |
| [LND](decisions/LND.md) | Landing page | Sections, hero, sample, field tests, closing films | Landing work |
| [CAS](decisions/CAS.md) | Cassette and Reel | The object, the Reel, Wind up, live Watch and Introspect screens | Cassette work |
| [APP](decisions/APP.md) | Entry, Room, House, Booth | Sign-up, the tabs, Splice actions, profile | App screens |
| [CRS](decisions/CRS.md) | Course delivery | Notebook, report, deck, talk, demo video | Any presentation |
| [LCH](decisions/LCH.md) | After the course | Stores, licences, health data law | Launch work |

## Standing rules that touch everything

1. Measure engagement, not feelings. No scores, grades, streaks or viewer types. [CPT-02](decisions/CPT.md), [CPT-05](decisions/CPT.md)
2. Scenapse speaks only when you open it. [CPT-10](decisions/CPT.md)
3. A mirror, not a verdict: AI lines are a reviewer, not a body translator, and certainty matches evidence. [CPT-07](decisions/CPT.md), [AI-06](decisions/AI.md), [AI-07](decisions/AI.md)
4. No model runs during the film. A line nobody could check is withheld. [AI-13](decisions/AI.md), [AI-14](decisions/AI.md)
5. No sound and no faces are recorded. [SEN-02](decisions/SEN.md), [SEN-03](decisions/SEN.md), [BE-07](decisions/BE.md)
6. The phone alone gives movement and jolts; pulse needs a smartwatch or strap. [SEN-08](decisions/SEN.md)
7. Consent before any recording. [REC-08](decisions/REC.md), [CPT-12](decisions/CPT.md)
8. The extension never alters a non-streaming site. [EXT-01](decisions/EXT.md)
9. A delete or a leave costs no money: no AI call. [BE-09](decisions/BE.md)
10. The API only grows. One machine, always `--ha=false`. [BE-06](decisions/BE.md), [BE-02](decisions/BE.md)
11. Every push, PR and merge needs the owner's own typed words, and a merge is a deploy. [OPS-05](decisions/OPS.md), [OPS-06](decisions/OPS.md)
12. Never look like AI made it. No paragraphs in UI. [BRD-12](decisions/BRD.md), [BRD-13](decisions/BRD.md), [UI-07](decisions/UI.md)
13. Viewers are letters only in anything public. [LND-13](decisions/LND.md)
14. Never write "moments". A Splice is never called a cassette. [VOC-02](decisions/VOC.md), [VOC-05](decisions/VOC.md)
15. Public claims follow the fact-check rules. [CRS-14](decisions/CRS.md)

## Everything else in docs/

| File | What it answers |
|---|---|
| [ARCHITECTURE](ARCHITECTURE.md) | What runs where, and how one Watch flows through the system |
| [CHANGELOG](CHANGELOG.md) | What shipped when: every merge, site build, extension and app release |
| [VERSIONS](VERSIONS.md) | What each version number means, where it comes from, how to read one in a bug report |
| [VERSION-LEDGER](VERSION-LEDGER.md) | Every release on `main` with each part's version, rebuilt from git |
| [GLOSSARY](GLOSSARY.md) | Every product and team word in one line |
| [OPEN](OPEN.md) | Everything waiting on a decision or a check |
| [AGENTS](AGENTS.md) | How people and coding agents read and update these docs, and the shipping rules |
| [RUNBOOK](RUNBOOK.md) | Demo day and what to do when something breaks |
| [SAFEGUARDS](SAFEGUARDS.md) | The protections around live Watches and deploys |
| [UPDATES](UPDATES.md) | How each part reaches people without a reinstall |
| [HOSTING](HOSTING.md), [SETUP](SETUP.md) | The host, deploys by hand, and the one-time account steps (including the Android signing key) |
