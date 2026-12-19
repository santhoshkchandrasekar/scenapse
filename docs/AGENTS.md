# Working in this repository

For people and coding agents. Short on purpose: read it once, then look things up.

## Read only what you need

1. [DECISIONS](DECISIONS.md), the index. Then only the brick file for the area you touch.
2. [ARCHITECTURE](ARCHITECTURE.md) when you need to know where code lives.
3. [OPEN](OPEN.md) for what is waiting; [CHANGELOG](CHANGELOG.md) for what shipped; [VERSIONS](VERSIONS.md) and [VERSION-LEDGER](VERSION-LEDGER.md) for which build is which.
4. Before proposing a change, search that brick for "Rejected". If your idea is there, do not propose it again unless something has changed, and say what changed.

## Record a decision

When the owner decides something, or a rule is learned the hard way, add an entry to the brick file in the same change.

```
### APP-99 · Short title `TAKEN` · 2026-12-14 · Santhosh
One to four lines: what, and why, in his words where he gave them.
- Rejected: what was turned down, and why, in a few words.
```

- Take the next free number in that brick (its highest plus one) and place the entry in the section it belongs to. Never renumber, reuse or delete an entry.
- When a decision is replaced, keep the old entry, mark it `SUPERSEDED` with a link to the new ID, and say in the new entry what it replaced.
- A proposal is not a decision. It stays `OPEN` until the owner says yes. Record who decided.
- When an item in [OPEN](OPEN.md) closes, move the outcome into its brick entry and delete the line.
- A new area gets a new brick file and a row in [DECISIONS](DECISIONS.md). Split a brick when its file passes about 25 KB.
- Never name a file CON, PRN, AUX, NUL, COM1 to COM9 or LPT1 to LPT9, with any extension: Windows cannot check those out, and releases go through a Windows laptop.
- Dates are ISO (2026-12-14); times are US Eastern.
- Keep entries crisp: no filler, no em dashes.

## Ship

- Every push, pull request and merge needs the owner's own typed words, and a merge to `main` is a deploy ([OPS-05](decisions/OPS.md), [OPS-06](decisions/OPS.md)).
- No tool attribution lines in commits or pull requests. Author: Santhoshkumar Chandrasekar. AI use is disclosed only in the README's "How we used AI" ([OPS-04](decisions/OPS.md)).
- Head lines and icons travel with every site build: compare them with `main` before handing over a seq ([OPS-09](decisions/OPS.md)).
- One machine, always `--ha=false` ([BE-02](decisions/BE.md)). The API only grows; update the contracts as [RUNBOOK](RUNBOOK.md) says ([BE-06](decisions/BE.md)).
- Paid scripts stay out of CI; the one exception is the capped weekly AI regression ([OPS-08](decisions/OPS.md)).
- Never hand-edit generated files: `extension/popup/popup.html` is built by `popup/build_popup.py` from `popup.src.html`; the closing films are generated from the sample ([LND-16](decisions/LND.md)).
- A new extension signal kind must also be added to the backend's `SIGNAL_KINDS`, or the upload batch is refused.
- Raise the right number for what you changed ([VERSIONS](VERSIONS.md#raising-a-version)).
- A deploy by hand runs the three lines in [HOSTING](HOSTING.md), from a clean `main`; otherwise the live site reports no commit and the daily check says `main` is not live.
- Never make a new Android signing key or change how CI signs without the owner: another key makes every phone uninstall the app once ([OPS-19](decisions/OPS.md)).
- Automation never creates accounts or types passwords; a person signs in ([CRS-24](decisions/CRS.md)).
- Reading the live database or console needs the owner's typed go-ahead ([OPS-13](decisions/OPS.md)).

## Keep out of this repository (it is public)

- Key values, passwords, tokens, machine or volume ids, test account details. Keys live only in GitHub Secrets and on the host ([OPS-12](decisions/OPS.md)).
- Field-test participants' names. Viewers are letters only, in text, labels, file names and metadata ([LND-13](decisions/LND.md)).
- Anything private about a person: health, family, money, disagreements.
- Business plans: company, pricing, launch timing ([LCH-10](decisions/LCH.md)).
- Before committing new text or files, search them for names, email addresses and key-shaped strings.

## Design work

Read [BRD](decisions/BRD.md), [UI](decisions/UI.md) and the page's brick first. Follow [UI-01](decisions/UI.md) to [UI-07](decisions/UI.md). No paragraphs in UI. Agree a direction in words before building, and show options side by side.
