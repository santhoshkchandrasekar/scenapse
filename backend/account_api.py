"""Scenapse: what a consumer product owes its viewers (consumer-ready pass, Dec 2026).

One module, registered like the others (see APPLY.md). It never edits app.py's routes.

  Pages           GET  /privacy  /terms  /support  /account  /reset  /verify    plain pages, no script from elsewhere
                  GET  /api/legal                 policy version, support address, and the consent wording every
                                                  client shows (one source, so the app and the site cannot drift)
  Consent         GET  /api/me/consent            what this viewer has agreed to, and what is still needed
                  POST /api/me/consent            {grants: {terms, age18, motion, pulse, voice}}
                                                  every change is kept as its own row: a record, never an overwrite
  Their data      GET  /api/me/export             one zip: account, Watches, answers, REelVIEWs, raw recordings
                  POST /api/me/delete             {password, confirm: "DELETE"} removes the account and all of it
  Password        POST /api/password/forgot       {who}  always answers ok; emails a link good for 30 minutes
                  POST /api/password/reset        {token, password}  sets it and signs every device out
                  POST /api/me/password           {current, password}
  Email check     POST /api/me/email/verify       sends the link;  POST /api/email/confirm {token}
  Feedback        POST /api/feedback              {text, kind, page, surface, contact}  signed in or not. A bug report
                                                  may add device, os, version, viewport, errors[] and one screenshot
  Numbers         GET  /api/ops/metrics           sign-ups, Watches finished, who came back. Counted from the
                  GET  /api/ops/feedback          product's own tables: no trackers, no cookies, no IP addresses.
                  GET  /ops                       a small page that shows both. All three need SCENAPSE_OPS_TOKEN.

Also here: a plain "page not found" page, three safe response headers, and (only when the host sets
SCENAPSE_REQUIRE_CONSENT=1) recordings and new Watches are refused until the viewer has agreed.

Host settings (all optional; set as Fly secrets, never in files):
  SCENAPSE_SUPPORT_EMAIL   the address people write to (default scenapse.studio@gmail.com). Shown on the pages;
                           feedback is copied to it.
  SCENAPSE_SMTP_HOST / _PORT (587) / _USER / _PASS, SCENAPSE_MAIL_FROM   any SMTP relay. Unset: no email is sent,
                           /api/legal says mail:false, and the reset page tells people to write to the team.
  SCENAPSE_PUBLIC_URL      default https://scenapse.fly.dev (used in emailed links)
  SCENAPSE_BUG_BUTTON      0 = hide the floating "Report a bug" button on every client (the menu row stays)
  SCENAPSE_REQUIRE_CONSENT 1 = enforce consent on the server. Turn on after every client shows the consent step.
"""
from __future__ import annotations

import io
import json
import os
import secrets
import shutil
import smtplib
import ssl
import tempfile
import threading
import time
import zipfile
from email.message import EmailMessage
from pathlib import Path
from typing import Annotated, Literal, Optional

from fastapi import Depends, Header, HTTPException, Request
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse
from pydantic import BaseModel, Field
from starlette.background import BackgroundTask
from starlette.exceptions import HTTPException as StarletteHTTPException

import app as core

import base64

HERE = Path(__file__).resolve().parent
PAGES = HERE / "pages"
POLICY_VERSION = "2026-12-24"            # change when privacy.html or terms.html change in substance: everyone is asked again
RESET_MS = 30 * 60_000
VERIFY_MS = 3 * 86400_000
DAY_MS = 86400_000
SHOT_MAX = 2 * 1024 * 1024               # one screenshot, after the app has shrunk it
SHOTS_MAX = 300 * 1024 * 1024            # all screenshots together; past this, reports are kept without the picture
TEAM_INBOX = "scenapse.studio@gmail.com"     # the team's shared inbox; SCENAPSE_SUPPORT_EMAIL overrides it

SCHEMA = """
create table if not exists consents(
  id integer primary key,
  viewer_id integer not null,
  kind text not null,
  granted integer not null,
  version text not null,
  surface text not null default '',
  at_ms integer not null
);
create index if not exists consents_viewer on consents(viewer_id, kind, id);
create table if not exists pw_resets(
  token_hash text primary key,
  viewer_id integer not null,
  created_ms integer not null,
  used_ms integer
);
create table if not exists email_checks(
  token_hash text primary key,
  viewer_id integer not null,
  email text not null,
  created_ms integer not null,
  used_ms integer
);
create table if not exists feedback(
  id integer primary key,
  viewer_id integer,
  kind text not null,
  text text not null,
  page text not null default '',
  surface text not null default '',
  contact text not null default '',
  created_ms integer not null
);
create table if not exists tally(
  day text not null,
  key text not null,
  n integer not null default 0,
  primary key(day, key)
);
"""

# The consent wording. Clients show `title` beside a checkbox and `text` under it, exactly as written here.
# required: no account without it. needed_for: what stays switched off until it is given.
CONSENTS = [
    {"id": "terms", "required": True,
     "title": "I agree to the Terms and the Privacy Policy.",
     "text": "They say what Scenapse records, why, who can see it, and how to take it back."},
    {"id": "age18", "required": True,
     "title": "I am 18 or older.",
     "text": "Scenapse is not for anyone under 18."},
    {"id": "motion", "required": False, "needed_for": "recording a Watch",
     "title": "Record how my body moves during a Watch.",
     "text": "Motion readings from the phone in my pocket (and my watch or earbuds if I connect them), from WIRE up until "
             "the film ends. Numbers only. No sound, no camera, no location."},
    {"id": "pulse", "required": False, "needed_for": "pulse in a REelVIEW",
     "title": "Record my pulse during a Watch.",
     "text": "Heart rate from a watch or strap I connect. It is body data about me, so it is asked separately. "
             "Scenapse is not a medical product and tells me nothing about my health."},
    {"id": "voice", "required": False, "needed_for": "answering by voice",
     "title": "Let me answer by voice.",
     "text": "While I hold the talk button, my phone or browser turns speech into words. Scenapse keeps the words, never "
             "the sound. The speech service of my phone or browser (Apple, Google) may process the sound to do this."},
    # Retired on 2026-12-22, when the course ended. New viewers are never asked. A viewer who said yes keeps the
    # record and can still withdraw it from Account; nothing new is taken under it.
    {"id": "study", "required": False, "retired": True, "needed_for": "the course evaluation",
     "title": "Let the team use my Watches in their course evaluation.",
     "text": "With my name and ViewerName removed, in a Northeastern University course report and presentation. "
             "The course ended in December 2026. Nothing new is taken from my Watches for it."},
]
ASKED = [c for c in CONSENTS if not c.get("retired")]          # what a client shows at sign-up and in Account
RETIRED = [c for c in CONSENTS if c.get("retired")]
KINDS = [c["id"] for c in CONSENTS]
REQUIRED = [c["id"] for c in CONSENTS if c["required"]]


# ---------- small helpers ----------

def support_email() -> str:
    return os.environ.get("SCENAPSE_SUPPORT_EMAIL", TEAM_INBOX).strip()


def public_url() -> str:
    return os.environ.get("SCENAPSE_PUBLIC_URL", "https://scenapse.fly.dev").rstrip("/")


def mail_on() -> bool:
    return bool(os.environ.get("SCENAPSE_SMTP_HOST") and os.environ.get("SCENAPSE_MAIL_FROM"))


OUTBOX: list = []          # tests read this; nothing else does


def _smtp_send(to: str, subject: str, body: str, attach=None) -> None:
    msg = EmailMessage()
    msg["From"], msg["To"], msg["Subject"] = os.environ["SCENAPSE_MAIL_FROM"], to, subject
    if support_email():
        msg["Reply-To"] = support_email()
    msg.set_content(body)
    if attach:                                           # (bytes, "png" | "jpeg" | "webp")
        msg.add_attachment(attach[0], maintype="image", subtype=attach[1], filename="screenshot." + attach[1].replace("jpeg", "jpg"))
    host, port = os.environ["SCENAPSE_SMTP_HOST"], int(os.environ.get("SCENAPSE_SMTP_PORT", "587"))
    ctx = ssl.create_default_context()
    if port == 465:
        s = smtplib.SMTP_SSL(host, port, timeout=20, context=ctx)
    else:
        s = smtplib.SMTP(host, port, timeout=20)
        s.starttls(context=ctx)
    try:
        if os.environ.get("SCENAPSE_SMTP_USER"):
            s.login(os.environ["SCENAPSE_SMTP_USER"], os.environ.get("SCENAPSE_SMTP_PASS", ""))
        s.send_message(msg)
    finally:
        s.quit()


def send_mail(to: str, subject: str, body: str, attach=None) -> bool:
    """Queue one plain-text email. Never raises and never blocks the request. False when no mail is set up."""
    if os.environ.get("SCENAPSE_MAIL_CAPTURE"):          # tests
        OUTBOX.append({"to": to, "subject": subject, "body": body, "attach": attach})
        return True
    if not mail_on():
        core.log.warning("mail not configured: %r to %s not sent", subject, to.split("@")[-1])
        return False

    def run():
        try:
            _smtp_send(to, subject, body, attach)
        except Exception as e:                           # a mail failure must never break sign-in or feedback
            core.log.error("mail failed (%s): %s", subject, type(e).__name__)
    threading.Thread(target=run, daemon=True).start()
    return True


def ops(authorization: Optional[str]) -> None:
    want = os.environ.get("SCENAPSE_OPS_TOKEN", "")
    if not want:
        raise HTTPException(404, "Not found.")
    got = (authorization or "").removeprefix("Bearer ").strip()
    if not got or not secrets.compare_digest(got, want):
        raise HTTPException(401, "Ops token needed.")


def bump(con, key: str, n: int = 1, at_ms: Optional[int] = None) -> None:
    day = time.strftime("%Y-%m-%d", time.gmtime((at_ms or core.now_ms()) / 1000))
    con.execute("insert into tally(day, key, n) values(?,?,?) on conflict(day, key) do update set n = n + ?", (day, key, n, n))


def consent_state(con, viewer_id: int) -> dict:
    """The latest answer per kind. An answer given under an older policy version counts as not given for `terms`."""
    cur = {}
    for r in con.execute("select kind, granted, version, at_ms from consents where viewer_id=? order by id", (viewer_id,)):
        cur[r["kind"]] = {"granted": bool(r["granted"]), "version": r["version"], "at_ms": r["at_ms"]}
    out = {k: bool(cur.get(k, {}).get("granted")) for k in KINDS}
    if cur.get("terms", {}).get("version") != POLICY_VERSION:
        out["terms"] = False
    missing = [k for k in REQUIRED if not out[k]]
    return {"version": POLICY_VERSION, "grants": out, "missing": missing, "complete": not missing,
            "asked": bool(cur), "history": cur,
            "past": [c for c in RETIRED if out[c["id"]]]}        # a retired consent this viewer still holds: theirs to withdraw


def good_password(pw: str) -> None:
    if len(pw) < 8:
        raise HTTPException(422, "Use at least 8 characters.")
    if len(set(pw)) < 4:
        raise HTTPException(422, "That password is too easy to guess. Use at least 4 different characters.")


def send_verify(con, viewer) -> bool:
    if "email_verified_ms" in viewer.keys() and viewer["email_verified_ms"]:
        return False
    tok = secrets.token_urlsafe(32)
    con.execute("delete from email_checks where viewer_id=? and used_ms is null", (viewer["id"],))
    con.execute("insert into email_checks(token_hash, viewer_id, email, created_ms) values(?,?,?,?)",
                (core.sha(tok), viewer["id"], viewer["email"], core.now_ms()))
    return send_mail(viewer["email"], "Confirm your email for Scenapse",
                     f"Hi {viewer['name']},\n\nConfirm this is your email, so you can always get back into Scenapse:\n\n"
                     f"{public_url()}/verify#token={tok}\n\nThe link works for 3 days. If you did not make a Scenapse "
                     f"account, ignore this email and nothing happens.\n\nScenapse")


# ---------- delete and export ----------

VIEWER_COLS = ("viewer_id", "host_viewer_id", "asker_id", "target_id", "answerer_id")


def _tables(con) -> dict:
    out = {}
    for (name,) in con.execute("select name from sqlite_master where type='table' and name not like 'sqlite_%'").fetchall():
        out[name] = [r[1] for r in con.execute(f'pragma table_info("{name}")')]
    return out


def erase_viewer(viewer_id: int) -> dict:
    """Remove one viewer and everything recorded about them. Works from the database's own shape, so a table added
    later with a viewer_id, watch_id or splice_id column is covered without anyone remembering to list it here."""
    removed, files = {}, []
    con = core.sqlite3.connect(core.DB_PATH, timeout=30, isolation_level=None)
    con.row_factory = core.sqlite3.Row
    try:
        con.execute("pragma foreign_keys = off")         # rows go in dependency-free order inside one transaction
        con.execute("begin immediate")
        tables = _tables(con)
        watches = [r[0] for r in con.execute("select id from watches where viewer_id=?", (viewer_id,))]
        hosted = [r[0] for r in con.execute("select id from splices where host_viewer_id=?", (viewer_id,))] if "splices" in tables else []
        member = [r[0] for r in con.execute("select splice_id from splice_members where viewer_id=?", (viewer_id,))] if "splice_members" in tables else []
        created = con.execute("select created_ms from viewers where id=?", (viewer_id,)).fetchone()
        if "chunks" in tables:
            files = [r[0] for r in con.execute("select path from chunks where viewer_id=?", (viewer_id,))]
        files += [r[0] for r in con.execute("select shot from feedback where viewer_id=? and shot is not null", (viewer_id,))]

        def marks(xs):
            return ",".join("?" * len(xs))

        def rm(table, where, args):
            n = con.execute(f'delete from "{table}" where {where}', args).rowcount
            if n:
                removed[table] = removed.get(table, 0) + n

        # Lines written about a Splice were made from every member's body data, this viewer's included: they go for
        # everyone, and are written again without this viewer the next time the Splice is opened.
        for t, cols in tables.items():
            if t.startswith("ai_") and "splice_id" in cols and (hosted or member):
                ids = sorted(set(hosted) | set(member))
                rm(t, f"splice_id in ({marks(ids)})", ids)
        for t, cols in tables.items():
            if t in ("viewers", "watches", "splices"):
                continue
            for c in VIEWER_COLS:
                if c in cols:
                    rm(t, f'"{c}"=?', (viewer_id,))
            if "watch_id" in cols and watches:
                rm(t, f"watch_id in ({marks(watches)})", watches)
            if "splice_id" in cols and hosted:           # a Splice this viewer hosted closes; the others keep their own Watches
                rm(t, f"splice_id in ({marks(hosted)})", hosted)
        if hosted:
            rm("splices", f"id in ({marks(hosted)})", hosted)
        if watches:
            rm("watches", f"id in ({marks(watches)})", watches)
        # The account row is emptied, not removed. SQLite hands a removed row's number to the next person who signs up,
        # and an AI job still running for the old viewer would then write its result into a stranger's account. The
        # emptied row holds no name, email, password or taste: only the number and the time it was erased.
        # what another viewer was told about this one: "X joined your Splice" sits in the host's own feed
        if "outbox" in tables:
            n = con.execute("delete from outbox where slot='splice.members' and json_extract(data, '$.joined.viewer_id')=?",
                            (viewer_id,)).rowcount
            if n:
                removed["outbox"] = removed.get("outbox", 0) + n
        old = con.execute("select watcher_name, email from viewers where id=?", (viewer_id,)).fetchone()
        if old and not (old["watcher_name"] or "").startswith("del_"):
            core.hold_name(con, old["watcher_name"], old["email"])      # nobody else takes the name for 30 days
        gone_name = "del_" + secrets.token_hex(6)
        con.execute("update viewers set name='', watcher_name=?, email=?, pw_hash='erased', taste='{}', notify=0, "
                    "email_verified_ms=null, erased_ms=? where id=?",
                    (gone_name, gone_name + "@erased.invalid", core.now_ms(), viewer_id))
        if "signup_ip" in tables["viewers"]:             # the salted hash of the sign-up address goes too
            con.execute("update viewers set signup_ip=null where id=?", (viewer_id,))
        removed["viewers"] = 1
        bump(con, "accounts_deleted")
        if created:                                      # so the sign-up count for that day stays true after the row is gone
            bump(con, "signups_since_deleted", at_ms=created["created_ms"])
        con.execute("commit")
    except Exception:
        con.execute("rollback")
        raise
    finally:
        con.close()
    # The raw recordings live in one folder per viewer (recordings/<viewer id>/<take>/NNNNN.csv). It goes whole, after
    # the database no longer points at it, so a file the database lost track of is removed too.
    folder = core.REC_DIR / str(viewer_id)
    gone = sum(1 for f in folder.rglob("*") if f.is_file()) if folder.is_dir() else 0
    shutil.rmtree(folder, ignore_errors=True)
    for p in files:                                      # and any chunk stored elsewhere under the data folder
        try:
            f = core.DATA / p
            if f.is_file() and core.DATA.resolve() in f.resolve().parents:
                f.unlink()
                gone += 1
        except OSError:
            pass
    core._HITS.pop(f"viewer:{viewer_id}:rename", None)
    removed["recording_files"] = gone
    return removed


def sweep_erased(con) -> int:
    """Anything written for an erased viewer after the erase (a job that was mid-flight) is removed."""
    n = 0
    for t, cols in _tables(con).items():
        if t == "viewers":
            continue
        for c in VIEWER_COLS:
            if c in cols:
                n += con.execute(f'delete from "{t}" where "{c}" in (select id from viewers where erased_ms is not null)').rowcount
    return n


def _rows(con, q, args=()):
    out = []
    for r in con.execute(q, args):
        d = dict(r)
        for k, v in list(d.items()):
            if isinstance(v, str) and v[:1] in "[{":
                try:
                    d[k] = json.loads(v)
                except ValueError:
                    pass
        out.append(d)
    return out


def build_export(viewer_id: int, path: str) -> None:
    with core.db() as con, zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        tables = _tables(con)

        def put(name, obj):
            z.writestr(name, json.dumps(obj, indent=1, ensure_ascii=False, default=str))

        v = dict(con.execute("select * from viewers where id=?", (viewer_id,)).fetchone())
        v.pop("pw_hash", None)
        v["taste"] = json.loads(v.get("taste") or "{}")
        put("account.json", v)
        put("consent.json", _rows(con, "select kind, granted, version, surface, at_ms from consents where viewer_id=? order by id", (viewer_id,)))
        put("devices.json", _rows(con, "select device, label, created_ms, last_seen_ms from tokens where viewer_id=?", (viewer_id,)))
        watches = _rows(con, "select * from watches where viewer_id=? order by started_ms", (viewer_id,))
        for w in watches:
            wid = w["id"]
            for t, cols in tables.items():
                if t in ("watches", "chunks", "ai_jobs") or "watch_id" not in cols:
                    continue
                keep = [c for c in cols if c not in ("work", "payload", "token_hash", "parent_hash")]      # working notes and secrets stay out
                mine = " and viewer_id=?" if "viewer_id" in cols else ""
                rows = _rows(con, f'select {",".join(keep)} from "{t}" where watch_id=?{mine}', (wid, viewer_id) if mine else (wid,))
                if rows:
                    w.setdefault("records", {})[t] = rows
        put("watches.json", watches)
        other = {}
        for t, cols in tables.items():
            if "viewer_id" in cols and t not in ("watches", "chunks", "ai_jobs", "tokens", "consents", "pw_resets", "email_checks", "ext_codes", "device_status", "push_tokens", "push_told"):
                keep = [c for c in cols if c not in ("work", "payload", "token_hash", "parent_hash")]
                loose = " and watch_id is null" if "watch_id" in cols else ""      # rows tied to a Watch are already in watches.json
                rows = _rows(con, f'select {",".join(keep)} from "{t}" where viewer_id=?{loose}', (viewer_id,))
                if rows:
                    other[t] = rows
        if "sc_turns" in tables:                         # SpliceCast: only what this viewer asked or answered
            other["splicecast"] = _rows(con, "select splice_id, question_text, answer_text, at_s, created_ms, "
                                             "asker_id=? as i_asked, answerer_id=? as i_answered from sc_turns "
                                             "where asker_id=? or answerer_id=?", (viewer_id,) * 4)
        put("more.json", other)
        n = 0
        for c in con.execute("select path, device, take, idx, watch_id from chunks where viewer_id=? order by start_ms, idx", (viewer_id,)):
            f = core.DATA / c["path"]
            if f.is_file() and core.DATA.resolve() in f.resolve().parents:
                z.write(f, f"recordings/watch-{c['watch_id'] or 'none'}/{c['device']}-{c['take']}-{c['idx']:05d}.csv")
                n += 1
        for r in con.execute("select id, shot from feedback where viewer_id=? and shot is not null", (viewer_id,)):
            f = core.DATA / r["shot"]
            if f.is_file() and core.DATA.resolve() in f.resolve().parents:
                z.write(f, "feedback/" + f.name)
        z.writestr("README.txt",
                   "Your Scenapse data, exported " + time.strftime("%Y-%m-%d %H:%M UTC", time.gmtime()) + ".\n\n"
                   "account.json     your name, ViewerName, email and taste\n"
                   "consent.json     every consent choice you made, with its date\n"
                   "devices.json     the devices signed in to your account\n"
                   "watches.json     each Watch: the film clock, reactions, viewing signals, your answers, your REelVIEW\n"
                   "more.json        everything else kept under your account (Booth questions, alerts, Splices, feedback)\n"
                   f"recordings/      the raw sensor readings, as recorded ({n} files; CSV, one row per reading)\n\n"
                   "Times ending in _ms are milliseconds since 1 January 1970 (UTC).\n"
                   "To delete all of this: Scenapse > Account > Delete my account, or write to "
                   + (support_email() or "the team") + ".\n")


# ---------- numbers (first party, read from the product's own tables) ----------

def metrics(con, days: int = 30) -> dict:
    now = core.now_ms()
    sweep_erased(con)
    real = "email not like '%@example.com' and erased_ms is null"      # the end-to-end checks sign up as chk*@example.com
    V = f"(select id from viewers where {real})"
    done = "ended_ms is not null and ended_ms - started_ms >= 600000"     # a Watch that ran at least ten minutes and ended
    tables = _tables(con)

    def one(q, a=()):
        return con.execute(q, a).fetchone()[0] or 0

    def by_day(q, a=()):
        return {r[0]: r[1] for r in con.execute(q, a)}

    since = now - days * DAY_MS
    d = "strftime('%Y-%m-%d', {}/1000, 'unixepoch')"
    signups = by_day(f"select {d.format('created_ms')} d, count(*) from viewers where {real} and created_ms>=? group by d", (since,))
    for r in con.execute("select day, n from tally where key='signups_since_deleted' and day>=?",
                         (time.strftime("%Y-%m-%d", time.gmtime(since / 1000)),)):
        signups[r[0]] = signups.get(r[0], 0) + r[1]
    started = by_day(f"select {d.format('started_ms')} d, count(*) from watches where viewer_id in {V} and started_ms>=? group by d", (since,))
    finished = by_day(f"select {d.format('started_ms')} d, count(*) from watches where viewer_id in {V} and started_ms>=? and {done} group by d", (since,))
    active = by_day(f"select {d.format('started_ms')} d, count(distinct viewer_id) from watches where viewer_id in {V} and started_ms>=? group by d", (since,))
    daily = [{"day": day, "signups": signups.get(day, 0), "watches_started": started.get(day, 0),
              "watches_finished": finished.get(day, 0), "viewers_watching": active.get(day, 0)}
             for day in (time.strftime("%Y-%m-%d", time.gmtime((now - i * DAY_MS) / 1000)) for i in range(days - 1, -1, -1))]

    viewers = one(f"select count(*) from viewers where {real}")
    watched = one(f"select count(distinct viewer_id) from watches where viewer_id in {V}")
    finished1 = one(f"select count(distinct viewer_id) from watches where viewer_id in {V} and {done}")
    # came back: a second Watch on a later day than the first
    back = one(f"select count(*) from (select viewer_id from watches where viewer_id in {V} "
               f"group by viewer_id having count(distinct {d.format('started_ms')}) >= 2)")
    # of the people who signed up at least 7 days ago: who started a Watch 7 or more days after signing up
    old = one(f"select count(*) from viewers where {real} and created_ms<=?", (now - 7 * DAY_MS,))
    old_back = one(f"select count(distinct w.viewer_id) from watches w join viewers v on v.id=w.viewer_id "
                   f"where v.email not like '%@example.com' and v.erased_ms is null and v.created_ms<=? and w.started_ms >= v.created_ms + ?", (now - 7 * DAY_MS, 7 * DAY_MS))
    week = 7 * DAY_MS
    last_w = {r[0] for r in con.execute(f"select distinct viewer_id from watches where viewer_id in {V} and started_ms>=? and started_ms<?", (now - 2 * week, now - week))}
    this_w = {r[0] for r in con.execute(f"select distinct viewer_id from watches where viewer_id in {V} and started_ms>=?", (now - week,))}
    funnel = [("Signed up", viewers)]
    funnel.append(("Agreed to the consent step", one(f"select count(distinct viewer_id) from consents where kind='terms' and granted=1 and viewer_id in {V}")))
    funnel.append(("Phone or watch signed in", one(f"select count(distinct viewer_id) from tokens where device in ('phone','watch') and viewer_id in {V}")))
    funnel.append(("Started a Watch", watched))
    funnel.append(("Finished a Watch", finished1))
    if "ai_turns" in tables:
        funnel.append(("Answered in Introspect", one(f"select count(distinct viewer_id) from ai_turns where answer is not null and viewer_id in {V}")))
    if "ai_outputs" in tables:
        funnel.append(("Got a REelVIEW", one(f"select count(distinct viewer_id) from ai_outputs where slot='reelview' and viewer_id in {V}")))

    def pct(a, b):
        return round(100 * a / b, 1) if b else None

    return {
        "as_of_ms": now, "days": days,
        "totals": {"viewers": viewers,
                   "accounts_deleted": one("select coalesce(sum(n),0) from tally where key='accounts_deleted'"),
                   "watches_started": one(f"select count(*) from watches where viewer_id in {V}"),
                   "watches_finished": one(f"select count(*) from watches where viewer_id in {V} and {done}"),
                   "feedback": one("select count(*) from feedback")},
        "return": {"watched_on_2_or_more_days": back, "of_viewers_who_watched": watched, "pct": pct(back, watched),
                   "signed_up_7_days_ago_or_more": old, "watched_again_after_day_7": old_back, "day7_pct": pct(old_back, old),
                   "watched_last_week": len(last_w), "of_those_watched_this_week": len(last_w & this_w),
                   "week_over_week_pct": pct(len(last_w & this_w), len(last_w))},
        "funnel": [{"step": s, "viewers": n, "pct_of_signups": pct(n, viewers)} for s, n in funnel],
        "daily": daily,
        "note": "Counted from accounts and Watches already stored. Test accounts (@example.com) are left out. "
                "A finished Watch ran at least 10 minutes and ended. No page views, cookies or IP addresses are kept.",
    }


# ---------- bug reports ----------

MAGIC = ((b"\x89PNG\r\n\x1a\n", "png"), (b"\xff\xd8\xff", "jpeg"))


def read_shot(data: Optional[str]):
    """A screenshot sent as a data: URL or bare base64. Only a real PNG, JPEG or WebP under the size cap is kept;
    anything else is dropped without failing the report, because the words matter more than the picture."""
    if not data:
        return None
    try:
        raw = base64.b64decode(data.split(",", 1)[1] if data.startswith("data:") else data, validate=False)
    except (ValueError, IndexError):
        return None
    if not raw or len(raw) > SHOT_MAX:
        return None
    for magic, kind in MAGIC:
        if raw.startswith(magic):
            return raw, kind
    if raw[:4] == b"RIFF" and raw[8:12] == b"WEBP":
        return raw, "webp"
    return None


def shots_size() -> int:
    d = core.DATA / "feedback"
    return sum(f.stat().st_size for f in d.iterdir() if f.is_file()) if d.is_dir() else 0


def scrub(text: str) -> str:
    """Query strings and anything shaped like a sign-in token never ride along in a report."""
    text = core.re.sub(r"\?[^\s\"')]*", "", str(text or ""))
    text = core.re.sub(r"#(?:wt|token)=[^\s]*", "", text)
    return core.re.sub(r"[A-Za-z0-9_-]{40,}", "[removed]", text)[:500]


# ---------- request bodies ----------

class ConsentBody(BaseModel):
    grants: dict[str, bool] = Field(max_length=12)
    version: str = Field(default="", max_length=20)
    surface: str = Field(default="", max_length=20)       # web | android | ios | extension


class Forgot(BaseModel):
    who: str = Field(min_length=1, max_length=200)        # email or ViewerName


class Reset(BaseModel):
    token: str = Field(min_length=20, max_length=200)
    password: str = Field(min_length=1, max_length=200)


class Confirm(BaseModel):
    token: str = Field(min_length=20, max_length=200)


class NewPassword(BaseModel):
    current: str = Field(min_length=1, max_length=200)
    password: str = Field(min_length=1, max_length=200)


class DeleteMe(BaseModel):
    password: str = Field(min_length=1, max_length=200)
    confirm: str = Field(default="", max_length=20)


class Feedback(BaseModel):
    text: str = Field(min_length=2, max_length=4000)
    kind: Literal["bug", "idea", "privacy", "other"] = "other"
    page: str = Field(default="", max_length=200)
    surface: str = Field(default="", max_length=20)
    contact: str = Field(default="", max_length=200)      # only if they want an answer and are not signed in
    # "Report a bug" adds what the tester should not have to type. All optional; an older client sends none of it.
    device: str = Field(default="", max_length=120)       # e.g. "Pixel 8", "iPhone", "Windows"
    os: str = Field(default="", max_length=80)            # e.g. "Android 15"
    version: str = Field(default="", max_length=80)       # app build, screens bundle or extension version
    viewport: str = Field(default="", max_length=40)      # "390x844@3"
    lights: str = Field(default="", max_length=8)         # "on" | "off"
    errors: list[Annotated[str, Field(max_length=500)]] = Field(default=[], max_length=20)   # recent problems scGuard saw
    screenshot: Optional[str] = Field(default=None, max_length=2_900_000)   # a data: URL or bare base64 of a PNG, JPEG or WebP


def _page(name: str, status: int = 200, no_referrer: bool = False) -> HTMLResponse:
    html = (PAGES / name).read_text(encoding="utf-8")
    mail = support_email()
    html = html.replace("{{SUPPORT_EMAIL}}", mail or "the Scenapse team").replace("{{SUPPORT_HREF}}", ("mailto:" + mail) if mail else "/support") \
               .replace("{{POLICY_VERSION}}", POLICY_VERSION)
    h = {"Cache-Control": "no-cache"}
    if no_referrer:
        h["Referrer-Policy"] = "no-referrer"
    return HTMLResponse(html, status_code=status, headers=h)


def register(app) -> None:
    with core.db() as con:
        con.executescript(SCHEMA)
        for col in ("email_verified_ms", "erased_ms"):
            if col not in {r[1] for r in con.execute("pragma table_info(viewers)")}:
                con.execute(f"alter table viewers add column {col} integer")
        have = {r[1] for r in con.execute("pragma table_info(feedback)")}
        for col in ("meta", "shot"):
            if col not in have:
                con.execute(f"alter table feedback add column {col} text")
        sweep_erased(con)
    (core.DATA / "feedback").mkdir(parents=True, exist_ok=True)
    for scopes in core.SCOPES.values():                   # every device may show the consent step and send feedback
        scopes.update({"consent", "feedback"})

    # ----- pages -----
    @app.get("/privacy", response_class=HTMLResponse)
    def privacy():
        return _page("privacy.html")

    @app.get("/terms", response_class=HTMLResponse)
    def terms():
        return _page("terms.html")

    @app.get("/support", response_class=HTMLResponse)
    def support():
        return _page("support.html")

    @app.get("/account", response_class=HTMLResponse)
    def account_page():
        return _page("account.html", no_referrer=True)

    @app.get("/reset", response_class=HTMLResponse)
    def reset_page():
        return _page("reset.html", no_referrer=True)

    @app.get("/verify", response_class=HTMLResponse)
    def verify_page():
        return _page("verify.html", no_referrer=True)

    @app.get("/ops", response_class=HTMLResponse)
    def ops_page():
        if not os.environ.get("SCENAPSE_OPS_TOKEN"):
            raise HTTPException(404, "Not found.")
        return _page("ops.html", no_referrer=True)

    @app.get("/api/legal")
    def legal():
        return {"version": POLICY_VERSION, "support_email": support_email(), "mail": mail_on() or bool(os.environ.get("SCENAPSE_MAIL_CAPTURE")),
                "privacy_url": public_url() + "/privacy", "terms_url": public_url() + "/terms", "support_url": public_url() + "/support",
                "min_age": 18, "consents": ASKED, "bug_button": os.environ.get("SCENAPSE_BUG_BUTTON", "1") != "0",
                "enforced": os.environ.get("SCENAPSE_REQUIRE_CONSENT") == "1"}

    # ----- consent -----
    @app.get("/api/me/consent")
    def get_consent(me: core.Me = Depends(core.scoped("consent"))):
        with core.db() as con:
            return consent_state(con, me.viewer_id)

    @app.post("/api/me/consent")
    def set_consent(b: ConsentBody, me: core.Me = Depends(core.scoped("consent"))):
        bad = [k for k in b.grants if k not in KINDS]
        if bad:
            raise HTTPException(422, "Unknown consent: " + ", ".join(bad))
        if b.version and b.version != POLICY_VERSION:
            raise HTTPException(409, "The Terms changed. Reload and read them again.")
        with core.db() as con:
            before = consent_state(con, me.viewer_id)
            t = core.now_ms()
            for k, yes in b.grants.items():
                h = before["history"].get(k)
                if h and h["granted"] == yes and h["version"] == POLICY_VERSION:
                    continue                              # nothing changed: no new row
                con.execute("insert into consents(viewer_id, kind, granted, version, surface, at_ms) values(?,?,?,?,?,?)",
                            (me.viewer_id, k, 1 if yes else 0, POLICY_VERSION, b.surface or me.device, t))
            after = consent_state(con, me.viewer_id)
            if after["complete"] and not before["complete"]:
                v = con.execute("select * from viewers where id=?", (me.viewer_id,)).fetchone()
                send_verify(con, v)                       # first time through: the "confirm your email" link goes out
            return after

    # ----- their data -----
    @app.get("/api/me/export")
    def export(me: core.Me = Depends(core.scoped("me"))):
        core.limit(f"viewer:{me.viewer_id}:export", 4, 3600)
        fd, path = tempfile.mkstemp(prefix="scenapse-export-", suffix=".zip", dir=str(core.DATA))
        os.close(fd)
        try:
            build_export(me.viewer_id, path)
        except Exception:
            os.unlink(path)
            raise
        return FileResponse(path, media_type="application/zip", filename="scenapse-my-data.zip",
                            background=BackgroundTask(os.unlink, path), headers={"Cache-Control": "no-store"})

    @app.post("/api/me/delete")
    def delete_me(b: DeleteMe, me: core.Me = Depends(core.scoped("me"))):
        core.limit(f"viewer:{me.viewer_id}:delete", 5, 900)
        if b.confirm != "DELETE":
            raise HTTPException(422, "Type DELETE to confirm.")
        with core.db() as con:
            v = con.execute("select * from viewers where id=?", (me.viewer_id,)).fetchone()
            if not v or not core.check_pw(b.password, v["pw_hash"]):
                raise HTTPException(401, "That password is not right.")
            email, name = v["email"], v["name"]
        removed = erase_viewer(me.viewer_id)
        with core.db() as con:
            sweep_erased(con)
        send_mail(email, "Your Scenapse account is deleted",
                  f"Hi {name},\n\nYour Scenapse account and everything recorded under it are deleted: your Watches, the "
                  f"sensor recordings, your answers and your REelVIEWs. Server backups roll off within 14 days.\n\n"
                  f"If this was not you, write to {support_email() or 'the team'} right away.\n\nScenapse")
        return {"ok": True, "removed": removed}

    # ----- password -----
    @app.post("/api/password/forgot")
    def forgot(b: Forgot, request: Request):
        ip = core.client_ip(request)
        core.limit(f"ip:{ip}:forgot", 8, 3600)
        who = b.who.strip()
        with core.db() as con:
            v = con.execute("select * from viewers where email=? or watcher_name=?", (who, who)).fetchone()
            if v:
                recent = con.execute("select count(*) from pw_resets where viewer_id=? and created_ms>?",
                                     (v["id"], core.now_ms() - 3600_000)).fetchone()[0]
                if recent < 3:                            # three links an hour per account, whoever asks
                    tok = secrets.token_urlsafe(32)
                    con.execute("insert into pw_resets(token_hash, viewer_id, created_ms) values(?,?,?)",
                                (core.sha(tok), v["id"], core.now_ms()))
                    send_mail(v["email"], "Reset your Scenapse password",
                              f"Hi {v['name']},\n\nSomeone asked to reset the password for the Scenapse account "
                              f"{v['watcher_name']}. If that was you, open this link within 30 minutes:\n\n"
                              f"{public_url()}/reset#token={tok}\n\nIf it was not you, ignore this email. Your password "
                              f"stays as it is.\n\nScenapse")
            con.execute("delete from pw_resets where created_ms<?", (core.now_ms() - 7 * DAY_MS,))
        # The same answer whether or not the account exists, so this cannot be used to find out who has one.
        return {"ok": True, "mail": mail_on() or bool(os.environ.get("SCENAPSE_MAIL_CAPTURE")), "support_email": support_email()}

    @app.post("/api/password/reset")
    def reset(b: Reset, request: Request):
        core.limit(f"ip:{core.client_ip(request)}:reset", 20, 3600)
        good_password(b.password)
        with core.db() as con:
            r = con.execute("select * from pw_resets where token_hash=?", (core.sha(b.token),)).fetchone()
            if not r or r["used_ms"] or core.now_ms() - r["created_ms"] > RESET_MS:
                raise HTTPException(410, "That link has expired or was already used. Ask for a new one.")
            v = con.execute("select * from viewers where id=?", (r["viewer_id"],)).fetchone()
            if not v:
                raise HTTPException(410, "That link has expired or was already used. Ask for a new one.")
            con.execute("update viewers set pw_hash=? where id=?", (core.hash_pw(b.password), v["id"]))
            con.execute("update pw_resets set used_ms=? where viewer_id=? and used_ms is null", (core.now_ms(), v["id"]))
            con.execute("delete from tokens where viewer_id=?", (v["id"],))      # every device signs in again
            if "email_verified_ms" in v.keys() and not v["email_verified_ms"]:
                con.execute("update viewers set email_verified_ms=? where id=?", (core.now_ms(), v["id"]))   # the link proved the inbox
            send_mail(v["email"], "Your Scenapse password was changed",
                      f"Hi {v['name']},\n\nThe password for {v['watcher_name']} was just changed, and every device was "
                      f"signed out. If this was not you, write to {support_email() or 'the team'} right away.\n\nScenapse")
        return {"ok": True, "viewer_name": v["watcher_name"]}

    @app.post("/api/me/password")
    def change_password(b: NewPassword, me: core.Me = Depends(core.scoped("me"))):
        core.limit(f"viewer:{me.viewer_id}:pw", 8, 900)
        good_password(b.password)
        with core.db() as con:
            v = con.execute("select * from viewers where id=?", (me.viewer_id,)).fetchone()
            if not core.check_pw(b.current, v["pw_hash"]):
                raise HTTPException(401, "That password is not right.")
            con.execute("update viewers set pw_hash=? where id=?", (core.hash_pw(b.password), v["id"]))
            con.execute("delete from tokens where viewer_id=? and token_hash!=?", (v["id"], me.token_hash))
            send_mail(v["email"], "Your Scenapse password was changed",
                      f"Hi {v['name']},\n\nThe password for {v['watcher_name']} was just changed. If this was not you, "
                      f"write to {support_email() or 'the team'} right away.\n\nScenapse")
        return {"ok": True}

    # ----- email check -----
    @app.post("/api/me/email/verify")
    def verify_send(me: core.Me = Depends(core.scoped("me"))):
        core.limit(f"viewer:{me.viewer_id}:verify", 3, 3600)
        with core.db() as con:
            v = con.execute("select * from viewers where id=?", (me.viewer_id,)).fetchone()
            if v["email_verified_ms"]:
                return {"ok": True, "verified": True}
            return {"ok": True, "verified": False, "sent": send_verify(con, v)}

    @app.post("/api/email/confirm")
    def verify_confirm(b: Confirm, request: Request):
        core.limit(f"ip:{core.client_ip(request)}:confirm", 30, 3600)
        with core.db() as con:
            r = con.execute("select * from email_checks where token_hash=?", (core.sha(b.token),)).fetchone()
            if not r or core.now_ms() - r["created_ms"] > VERIFY_MS:
                raise HTTPException(410, "That link has expired. Ask for a new one from your account.")
            v = con.execute("select email from viewers where id=?", (r["viewer_id"],)).fetchone()
            if not v or v["email"].lower() != r["email"].lower():
                raise HTTPException(410, "That link has expired. Ask for a new one from your account.")
            con.execute("update email_checks set used_ms=? where token_hash=?", (core.now_ms(), r["token_hash"]))
            con.execute("update viewers set email_verified_ms=coalesce(email_verified_ms, ?) where id=?", (core.now_ms(), r["viewer_id"]))
        return {"ok": True}

    # ----- feedback -----
    @app.post("/api/feedback")
    def feedback(b: Feedback, request: Request, authorization: Optional[str] = Header(default=None)):
        core.limit(f"ip:{core.client_ip(request)}:feedback", 12, 3600)
        vid = None
        if authorization:
            try:
                vid = core.auth(authorization).viewer_id
            except HTTPException:
                vid = None                                # an expired sign-in must not lose the message
        shot = read_shot(b.screenshot)                    # None when there is none, or it is not a picture
        meta = {k: v for k, v in (("device", b.device.strip()), ("os", b.os.strip()), ("version", b.version.strip()),
                                  ("viewport", b.viewport.strip()), ("lights", b.lights.strip()),
                                  ("errors", [scrub(e) for e in b.errors if e.strip()])) if v}
        with core.db() as con:
            who = ""
            if vid:
                v = con.execute("select watcher_name, email from viewers where id=?", (vid,)).fetchone()
                who = f"{v['watcher_name']} <{v['email']}>" if v else ""
            cur = con.execute("insert into feedback(viewer_id, kind, text, page, surface, contact, created_ms, meta) values(?,?,?,?,?,?,?,?)",
                              (vid, b.kind, b.text.strip(), scrub(b.page), b.surface, b.contact.strip(), core.now_ms(),
                               json.dumps(meta) if meta else None))
            kept = False
            if shot and shots_size() + len(shot[0]) <= SHOTS_MAX:
                rel = f"feedback/{cur.lastrowid}-{secrets.token_hex(4)}.{shot[1].replace('jpeg', 'jpg')}"
                (core.DATA / rel).write_bytes(shot[0])
                con.execute("update feedback set shot=? where id=?", (rel, cur.lastrowid))
                kept = True
        if support_email():
            lines = [f"From: {who or b.contact.strip() or 'not signed in, no contact given'}",
                     f"Where: {b.surface} {scrub(b.page)}".rstrip()]
            for label, key in (("Device", "device"), ("System", "os"), ("Version", "version"), ("Screen", "viewport"), ("Lights", "lights")):
                if meta.get(key):
                    lines.append(f"{label}: {meta[key]}")
            body = "\n".join(lines) + "\n\n" + b.text.strip() + "\n"
            if meta.get("errors"):
                body += "\nRecent errors on that screen:\n" + "\n".join("- " + e for e in meta["errors"]) + "\n"
            send_mail(support_email(), f"Scenapse {'bug report' if b.kind == 'bug' else 'feedback'} ({b.kind})", body, shot if kept else None)
        return {"ok": True, "id": cur.lastrowid, "screenshot": kept}

    # ----- numbers -----
    @app.get("/api/ops/metrics")
    def ops_metrics(days: int = 30, authorization: Optional[str] = Header(default=None)):
        ops(authorization)
        with core.db() as con:
            return JSONResponse(metrics(con, max(7, min(days, 120))), headers={"Cache-Control": "no-store"})

    @app.get("/api/ops/feedback")
    def ops_feedback(limit: int = 100, authorization: Optional[str] = Header(default=None)):
        ops(authorization)
        with core.db() as con:
            rows = con.execute("select f.id, f.kind, f.text, f.page, f.surface, f.contact, f.created_ms, f.meta, f.shot is not null as has_shot, "
                               "v.watcher_name as viewer_name, v.email "
                               "from feedback f left join viewers v on v.id=f.viewer_id order by f.id desc limit ?",
                               (max(1, min(limit, 500)),)).fetchall()
            out = []
            for r in rows:
                d = dict(r)
                d["meta"], d["has_shot"] = json.loads(d["meta"] or "{}"), bool(d["has_shot"])
                out.append(d)
            return JSONResponse({"feedback": out}, headers={"Cache-Control": "no-store"})

    @app.get("/api/ops/feedback/{fid}/shot")
    def ops_feedback_shot(fid: int, authorization: Optional[str] = Header(default=None)):
        ops(authorization)
        with core.db() as con:
            r = con.execute("select shot from feedback where id=?", (fid,)).fetchone()
        f = core.DATA / r["shot"] if r and r["shot"] else None
        if not f or not f.is_file() or core.DATA.resolve() not in f.resolve().parents:
            raise HTTPException(404, "No screenshot.")
        return FileResponse(f, headers={"Cache-Control": "no-store", "Content-Disposition": "inline"})

    # ----- consent on the server, safe headers, and a real "not found" page -----
    NEEDS = {("POST", "/api/recordings"): ["terms", "age18", "motion"], ("POST", "/api/watches"): ["terms", "age18"]}

    @app.middleware("http")
    async def consumer_guard(request: Request, call_next):
        need = NEEDS.get((request.method, request.url.path))
        if need and os.environ.get("SCENAPSE_REQUIRE_CONSENT") == "1":
            tok = (request.headers.get("authorization") or "")
            if tok.lower().startswith("bearer "):
                with core.db() as con:
                    r = con.execute("select viewer_id from tokens where token_hash=?", (core.sha(tok.split(" ", 1)[1].strip()),)).fetchone()
                    st = consent_state(con, r["viewer_id"]) if r else None
                if st and [k for k in need if not st["grants"][k]]:
                    return JSONResponse({"error": "Open Scenapse and finish the consent step first.", "code": "consent_needed",
                                         "missing": [k for k in need if not st["grants"][k]]}, status_code=403)
        resp = await call_next(request)
        resp.headers.setdefault("X-Content-Type-Options", "nosniff")
        resp.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        # Scenapse pages show inside Scenapse pages only (the sample cassette on the landing, the tab behind a tab):
        # another site cannot put one in a frame and draw its own buttons over it.
        resp.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
        resp.headers.setdefault("Content-Security-Policy", "frame-ancestors 'self'")
        if request.url.scheme == "https" or request.headers.get("x-forwarded-proto") == "https":
            resp.headers.setdefault("Strict-Transport-Security", "max-age=31536000")
        return resp

    @app.exception_handler(StarletteHTTPException)
    async def not_found(request: Request, exc: StarletteHTTPException):
        p = request.url.path
        wants_page = "text/html" in request.headers.get("accept", "") and not p.startswith(("/api/", "/v1/", "/download/"))
        if exc.status_code == 404 and wants_page and request.method in ("GET", "HEAD"):
            return _page("404.html", status=404)
        return JSONResponse({"error": exc.detail}, status_code=exc.status_code, headers=getattr(exc, "headers", None))
