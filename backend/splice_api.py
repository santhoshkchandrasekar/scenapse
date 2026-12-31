"""Splice Watches, the double tap and SpliceCast (added Dec 7 2026, "Map the missing Watch and Splice flows").

The decisions behind it (Santhosh, Dec 7 2026):
  * A Watch starts when the viewer double taps the phone in their pocket. The phone app reports that
    as "armed". The extension holds the film until every viewer in the Watch is armed (GET .../go).
  * A Splice is started from the host's phone on a detected Watch: it shows a QR code and a 4 letter
    code. Friends scan it, agree once, and their own Watch is created on the same film. The host's
    laptop keeps the only film clock: every clock event on the host's Watch is copied onto each
    friend's Watch, so each friend's cassette reads like a normal one.
  * The film waits for everyone. 30 seconds after the first tap the host may start without someone.
  * SpliceCast: every viewer holds question cards about the OTHER viewers, written from that person's
    body data on the film clock. No two viewers hold the same card. A viewer holds a card, asks it
    out loud, and the phone sends the words (transcribed on the phone: audio never leaves the phone).
    The answer lands on the answerer's own cassette as Spoken.

Everything here is additive: old phones and extensions that never call these routes work as before.
"""
from __future__ import annotations

import csv
import io
import math
import os
import secrets
import time
from typing import Literal, Optional

from fastapi import Depends, HTTPException, Request
from fastapi.responses import HTMLResponse
from pydantic import BaseModel, Field

import app as core

CODE_ABC = "ACDEFGHJKLMNPQRTUVWXYZ"     # no B/8, I/1, O/0, S/5: easy to read out loud
SKIP_AFTER_MS = 30_000                   # the host may start without someone 30 s after the first tap
MAX_MEMBERS = 8
CARDS_PER_PERSON = 3

SCHEMA = """
create table if not exists splices(
  id integer primary key,
  code text not null unique,
  host_viewer_id integer not null references viewers(id),
  host_watch_id integer not null references watches(id),
  created_ms integer not null,
  closed_ms integer
);
create table if not exists splice_members(
  splice_id integer not null references splices(id),
  viewer_id integer not null references viewers(id),
  watch_id integer not null references watches(id),
  role text not null,
  joined_ms integer not null,
  consent_ms integer not null,
  left_ms integer,
  skipped_ms integer,
  primary key(splice_id, viewer_id)
);
create table if not exists splice_left(
  splice_id integer not null,
  viewer_id integer not null,
  at_ms integer not null,
  dropped integer not null default 0,
  primary key(splice_id, viewer_id)
);
create table if not exists arms(
  watch_id integer primary key references watches(id),
  viewer_id integer not null,
  armed_ms integer not null,
  how text not null
);
create table if not exists sc_cards(
  id integer primary key,
  splice_id integer not null references splices(id),
  asker_id integer not null,
  target_id integer not null,
  kind text not null,
  at_s real,
  to_s real,
  text text not null,
  made_ms integer not null,
  asked_ms integer
);
create table if not exists sc_turns(
  id integer primary key,
  splice_id integer not null references splices(id),
  card_id integer references sc_cards(id),
  asker_id integer not null,
  answerer_id integer not null,
  question_text text not null,
  answer_text text not null,
  at_s real,
  started_ms integer,
  ended_ms integer,
  created_ms integer not null
);
create table if not exists sc_seen(
  splice_id integer not null,
  viewer_id integer not null,
  at_ms integer not null,
  primary key(splice_id, viewer_id)
);
"""


def _init():
    with core.db() as con:
        con.executescript(SCHEMA)
        cols = {r[1] for r in con.execute("pragma table_info(watches)")}
        if "splice_id" not in cols:
            con.execute("alter table watches add column splice_id integer")
        if "clock_watch_id" not in cols:      # a friend's Watch follows the host's film clock
            con.execute("alter table watches add column clock_watch_id integer")
        if "removed_ms" not in {r[1] for r in con.execute("pragma table_info(splice_members)")}:
            con.execute("alter table splice_members add column removed_ms integer")     # the host took this person out
        if "plan_id" not in {r[1] for r in con.execute("pragma table_info(splices)")}:
            con.execute("alter table splices add column plan_id integer")                # the booked Watch it came from, if any
        tc = {r[1] for r in con.execute("pragma table_info(sc_turns)")}
        if "kind" not in tc:                  # 'q' a question and its answer, 'chat' a ChitChat line (asker = answerer)
            con.execute("alter table sc_turns add column kind text not null default 'q'")
        if "answered_ms" not in tc:           # a question waits (answer_text '') until the one it is for answers on their own phone
            con.execute("alter table sc_turns add column answered_ms integer")
    core.SCOPES["phone"] |= {"arm", "go", "splice", "splice.open", "splicecast", "app.web"}
    core.SCOPES["ext"] |= {"go", "splice.open"}      # the film card opens a Splice and takes it back, nothing more (extension 0.3.23 on)


# ---------- request bodies ----------

class Arm(BaseModel):
    how: Literal["knock", "button"] = "knock"


class SpliceStart(BaseModel):
    watch_id: int


class Join(BaseModel):
    code: str = Field(min_length=4, max_length=8)
    consent: bool = False


class SkipMember(BaseModel):
    viewer_id: int


class Turn(BaseModel):
    card_id: Optional[int] = None                       # None = a question of their own
    answerer_id: Optional[int] = None                   # needed when card_id is None
    question_text: str = Field(default="", max_length=600)
    answer_text: str = Field(default="", max_length=4000)   # empty = asked, and it waits for their own phone (the couch)
    chat: bool = False                                  # a ChitChat line: my own words, no question
    started_ms: Optional[int] = None
    ended_ms: Optional[int] = None


class CastAnswer(BaseModel):
    answer_text: str = Field(min_length=1, max_length=4000)
    started_ms: Optional[int] = None
    ended_ms: Optional[int] = None


# ---------- helpers ----------

def _name(con, viewer_id: int) -> str:
    r = con.execute("select name, watcher_name from viewers where id=?", (viewer_id,)).fetchone()
    if not r:
        return "Someone"
    return (r["name"] or r["watcher_name"]).split()[0]


def _splice_of_watch(con, watch_id: int):
    w = con.execute("select splice_id from watches where id=?", (watch_id,)).fetchone()
    if not w or w["splice_id"] is None:
        return None
    return con.execute("select * from splices where id=?", (w["splice_id"],)).fetchone()


def _members(con, s, with_left=False):
    q = "select * from splice_members where splice_id=?" + ("" if with_left else " and left_ms is null")
    return con.execute(q + " order by joined_ms", (s["id"],)).fetchall()


def _lines_without(con, splice_id: int, viewer_id: int) -> None:
    """Someone came off the Splice: what the others were shown loses the lines that name them. Plain code, no model
    call and no job (delete_api.member_gone)."""
    import delete_api
    delete_api.member_gone(con, splice_id, viewer_id)


def _member(con, splice_id: int, viewer_id: int):
    m = con.execute("select * from splice_members where splice_id=? and viewer_id=? and left_ms is null",
                    (splice_id, viewer_id)).fetchone()
    if not m:
        raise HTTPException(404, "You are not in this Splice.")
    return m


def _go(con, watch_id: int, viewer_id: int) -> dict:
    """Who has double tapped, who is still to tap, and whether the film may start.

    Alone, the viewer's own tap starts the film. In a Splice the host's tap is the go (BE-24): nobody says how
    many are coming, so "everyone has tapped" could only mean everyone who had joined so far, and a host who
    tapped while a friend was still scanning the code started without them. The host taps last, when the room
    is in; a friend's tap says "ready" and never starts the film. A friend who taps after the start still
    records from that minute."""
    s = _splice_of_watch(con, watch_id)
    host_id = s["host_viewer_id"] if s else None
    if s:
        rows = [(m["viewer_id"], m["watch_id"], m["skipped_ms"]) for m in _members(con, s)]
    else:
        w = con.execute("select viewer_id from watches where id=?", (watch_id,)).fetchone()
        rows = [(w["viewer_id"], watch_id, None)]
    armed, waiting, skipped, first = [], [], [], None
    for vid, wid, sk in rows:
        a = con.execute("select armed_ms, how from arms where watch_id=?", (wid,)).fetchone()
        p = {"viewer_id": vid, "name": _name(con, vid), "you": vid == viewer_id, "host": bool(s) and vid == host_id}
        if a:
            armed.append(dict(p, armed_ms=a["armed_ms"], how=a["how"]))
            first = a["armed_ms"] if first is None else min(first, a["armed_ms"])
        elif sk:
            skipped.append(p)
        else:
            waiting.append(p)
    host_in = any(p["host"] for p in armed)
    return {"release": host_in if s else bool(armed), "armed": armed, "waiting": waiting, "skipped": skipped,
            "total": len(rows), "first_armed_ms": first,
            "host_go": bool(s), "host_armed": host_in,
            # the host's own tap starts the film, so there is nobody to start without
            "can_skip": False, "skip_after_ms": SKIP_AFTER_MS}


def _splice_json(con, s, viewer_id: int) -> dict:
    hw = con.execute("select title, service, film_ref, ended_ms from watches where id=?", (s["host_watch_id"],)).fetchone()
    ms = _members(con, s)
    return {"id": s["id"], "code": s["code"], "join_path": f"/join/{s['code']}",
            "film": {"title": hw["title"], "service": hw["service"], "film_ref": hw["film_ref"]},
            "host": {"viewer_id": s["host_viewer_id"], "name": _name(con, s["host_viewer_id"])},
            "you_are_host": s["host_viewer_id"] == viewer_id,
            "members": [{"viewer_id": m["viewer_id"], "name": _name(con, m["viewer_id"]), "role": m["role"],
                         "you": m["viewer_id"] == viewer_id, "joined_ms": m["joined_ms"],
                         "armed": bool(con.execute("select 1 from arms where watch_id=?", (m["watch_id"],)).fetchone()),
                         "skipped": m["skipped_ms"] is not None} for m in ms],
            "film_over": hw["ended_ms"] is not None}


# A code is 4 letters so it can be read across a room, which also makes it guessable. So wrong codes are counted:
# 8 in 10 minutes per viewer, 40 per address (a dorm shares one). Right codes cost nothing. At that rate the whole
# space takes one account about half a year, and the host sees every join and can remove it.
CODE_MISSES, CODE_MISSES_ADDR, CODE_MISS_S = 8, 40, 600
APP_WEB_LIFE_MS = int(float(os.environ.get("SCENAPSE_APP_WEB_TOKEN_MIN", "60")) * 60_000)


def _miss_keys(me, request) -> list:
    return [(f"splice-code:v:{me.viewer_id}", CODE_MISSES), (f"splice-code:ip:{core.client_ip(request)}", CODE_MISSES_ADDR)]


def _code_gate(me, request) -> None:
    """Refuse before looking the code up, so a locked-out guesser learns nothing from the answer."""
    t = time.time()
    for key, n in _miss_keys(me, request):
        if len([x for x in core._HITS.get(key, []) if t - x < CODE_MISS_S]) >= n:
            raise HTTPException(429, "Too many wrong codes. Wait ten minutes, or scan the QR.")


def _code_miss(me, request) -> None:
    t = time.time()
    for key, _ in _miss_keys(me, request):
        core._HITS[key] = [x for x in core._HITS.get(key, []) if t - x < CODE_MISS_S] + [t]


def _new_code(con) -> str:
    for _ in range(50):
        c = "".join(secrets.choice(CODE_ABC) for _ in range(4))
        if not con.execute("select 1 from splices where code=? and closed_ms is null", (c,)).fetchone():
            return c
    raise HTTPException(503, "Could not make a code. Try again.")


def _let_in(con, s, hw, viewer_id: int) -> None:
    """A friend joins: their own Watch on the host's film and clock, and a place in the Splice. The caller has checked
    that they may (agreed to share, not taken out, room left)."""
    t = core.now_ms()
    for w in con.execute("select * from watches where viewer_id=? and ended_ms is null", (viewer_id,)).fetchall():
        core.close_watch(con, w, min(t, core.last_activity(con, w)))
    cur = con.execute(
        "insert into watches(id, viewer_id, title, url, service, mode, screen, identified_by, film_ref, duration_s, "
        "started_ms, splice_id, clock_watch_id) values(?,?,?,?,?,?,?,?,?,?,?,?,?)",
        (core.next_watch_id(con), viewer_id, hw["title"], "", hw["service"], hw["mode"], hw["screen"], "splice", hw["film_ref"],
         hw["duration_s"], t, s["id"], hw["id"]))
    for e in con.execute(f"select {core.EVENT_COLS} from events where watch_id=? order by wall_ms, id", (hw["id"],)):
        _copy_event(con, cur.lastrowid, dict(e))
    con.execute("insert or replace into splice_members(splice_id, viewer_id, watch_id, role, joined_ms, consent_ms) "
                "values(?,?,?,?,?,?)", (s["id"], viewer_id, cur.lastrowid, "friend", t, t))
    # the host is told of every join (members[].joined_ms shows it on the phone; this reaches the website too)
    core.publish(con, s["host_viewer_id"], "view.updated", watch_id=s["host_watch_id"], slot="splice.members",
                 data={"splice_id": s["id"], "joined": {"viewer_id": viewer_id, "name": _name(con, viewer_id)}})


def _seats_ping(con, me, out: dict) -> None:
    """One hand-off, never a second scan (Dec 22 2026): a friend who took a seat in a booked Splice, and agreed to
    share when taking it, is let in when their phone checks in after the host's Splice opened. The four letter code
    is for walk-ins. Only the phone, because the phone is what records; never over a Watch of their own that is
    running; never someone who left or was taken out."""
    if me.device != "phone":
        return
    try:
        import plan_api
    except Exception:
        return
    for s in con.execute(
            "select s.* from splices s join plan_seats ps on ps.plan_id=s.plan_id and ps.viewer_id=? and ps.state='in' and ps.consent_ms is not null "
            "where s.closed_ms is null and s.plan_id is not null and s.host_viewer_id<>? "
            "and not exists(select 1 from splice_members m where m.splice_id=s.id and m.viewer_id=?) order by s.created_ms desc limit 1",
            (me.viewer_id, me.viewer_id, me.viewer_id)).fetchall():
        hw = con.execute("select * from watches where id=?", (s["host_watch_id"],)).fetchone()
        if not hw or hw["ended_ms"] is not None or len(_members(con, s)) >= MAX_MEMBERS:
            continue
        if con.execute("select 1 from watches where viewer_id=? and ended_ms is null", (me.viewer_id,)).fetchone():
            continue
        _let_in(con, s, hw, me.viewer_id)
        out["current_watch"] = core.current_watch(con, me.viewer_id)


def _book(con, s_id: int, w, viewer_id: int) -> None:
    """Tie a new Splice to the booked Watch it came from, so its seats carry over."""
    try:
        import plan_api
        import start_api
        p = plan_api.plan_for_watch(con, viewer_id, w, start_api.plan_hint(con, viewer_id))
    except Exception:
        p = None
    if p:
        con.execute("update splices set plan_id=? where id=?", (p["id"], s_id))
        if p["done_watch"] is None:
            con.execute("update watch_plans set done_watch=? where id=?", (w["id"], p["id"]))


def _copy_event(con, to_watch: int, e: dict) -> None:
    con.execute("insert into events(watch_id, kind, media_s, wall_ms, device, from_s, rate, source, confidence) "
                "values(?,?,?,?,?,?,?,?,?)",
                (to_watch, e["kind"], e.get("media_s"), e["wall_ms"], "splice", e.get("from_s"), e.get("rate"),
                 e.get("source") or "extension", e.get("confidence")))


# ---------- hooks into app.py ----------

def _on_event(con, watch_id: int, e: dict) -> None:
    """A film clock event on the host's Watch is copied to every friend in the Splice."""
    for f in con.execute("select id from watches where clock_watch_id=? and ended_ms is null", (watch_id,)).fetchall():
        _copy_event(con, f["id"], e)
        if e["kind"] == "end":
            con.execute("update watches set ended_ms=? where id=?", (e["wall_ms"], f["id"]))


def _follow(con, w) -> Optional[bool]:
    """A friend's Watch ends when the host's Watch ended (also when the server closed it)."""
    if "clock_watch_id" not in w.keys() or not w["clock_watch_id"]:
        return None
    h = con.execute("select ended_ms from watches where id=?", (w["clock_watch_id"],)).fetchone()
    if h and h["ended_ms"] is not None:
        con.execute("update watches set ended_ms=? where id=? and ended_ms is null", (h["ended_ms"], w["id"]))
        if not con.execute("select 1 from events where watch_id=? and kind='end'", (w["id"],)).fetchone():
            last = con.execute("select media_s from events where watch_id=? and kind='end'", (w["clock_watch_id"],)).fetchone()
            _copy_event(con, w["id"], {"kind": "end", "wall_ms": h["ended_ms"], "media_s": last["media_s"] if last else None,
                                       "source": "server"})
        return False
    return None


def _reopened(con, hw, was: int) -> None:
    """The host's Watch opened again (their laptop woke up): the friends whose Watches only ended because the host's
    did carry on too. Not a friend the host took out (the server ended that Watch itself), nor one who began their
    Introspect or started something else."""
    for f in con.execute("select * from watches where clock_watch_id=? and ended_ms=?", (hw["id"], was)).fetchall():
        end = con.execute("select id, device, source from events where watch_id=? and kind='end' order by wall_ms desc, id desc limit 1",
                          (f["id"],)).fetchone()
        if not end or end["device"] != "splice" or end["source"] != "server":
            continue
        if con.execute("select 1 from watches where viewer_id=? and id!=? and (ended_ms is null or started_ms>=?)",
                       (f["viewer_id"], f["id"], f["started_ms"])).fetchone():
            continue
        if any(h(con, f) is False for h in core.REOPEN_VETO):
            continue
        con.execute("delete from events where id=?", (end["id"],))
        con.execute("update watches set ended_ms=null where id=?", (f["id"],))


NO_REWIND = {"netflix"}      # the same services as `norewind` in extension/sites.js

def _current(con, w, d: dict) -> None:
    a = con.execute("select armed_ms from arms where watch_id=?", (w["id"],)).fetchone()
    d["armed"] = bool(a)
    d["needs_arm"] = not a          # the phone shows "Watch detected" until it is armed
    d["go"] = _go(con, w["id"], w["viewer_id"])
    # a player that cannot be wound back from outside: the viewer plays the film from its beginning himself (EXT-28)
    d["from_start"] = (w["service"] or "").strip().lower() in NO_REWIND
    # where the film plays, in the words that browser signed in with ("Chrome on Windows"), so the phone can name it
    owner = w["viewer_id"]
    if w["clock_watch_id"]:
        hw = con.execute("select viewer_id from watches where id=?", (w["clock_watch_id"],)).fetchone()
        owner = hw["viewer_id"] if hw else owner
    t = con.execute("select label from tokens where viewer_id=? and device='ext' and label<>'' order by last_seen_ms desc limit 1",
                    (owner,)).fetchone()
    d["screen"] = t["label"] if t else None
    d["poster"] = None              # the film's poster, once the finder knows the film: the phone's after-Watch page wears it
    ref = w["film_ref"] or ""
    if ref.startswith("scn:"):
        try:
            f = con.execute("select poster from films where key=?", (ref[4:],)).fetchone()
            d["poster"] = f["poster"] if f else None
        except Exception:
            pass
    s = _splice_of_watch(con, w["id"])
    d["splice"] = _splice_json(con, s, w["viewer_id"]) if s else None
    if w["clock_watch_id"]:        # a friend follows the host's WIRE pause too
        try:
            r = con.execute("select kind from signals where watch_id=? and kind in ('wire_pause','wire_resume') "
                            "order by wall_ms desc, id desc limit 1", (w["clock_watch_id"],)).fetchone()
            d["wire_paused"] = bool(r and r["kind"] == "wire_pause")
        except Exception:
            pass


def _cassette(con, w, out: dict) -> None:
    """A Splice cassette says who it was spliced with, and carries this viewer's SpliceCast answers as
    Spoken (each with who asked it). The friend's film clock is already the host's (copied events)."""
    s = _splice_of_watch(con, w["id"])
    if not s:
        return
    m = con.execute("select left_ms from splice_members where splice_id=? and viewer_id=?", (s["id"], w["viewer_id"])).fetchone()
    if m and m["left_ms"] is not None:
        return
    out["watch"]["kind"] = "splice"
    out["watch"]["splice"] = _splice_json(con, s, w["viewer_id"])
    said = [_turn_json(con, r) for r in con.execute(
        "select * from sc_turns where splice_id=? and answerer_id=? and answer_text!='' order by created_ms", (s["id"], w["viewer_id"]))]
    if said:
        out["record"]["spoken"] = {"from": "splicecast", "answers": said}


def _body(con, w, out: dict) -> None:
    """record.body: the real movement line for every Watch (single or Splice), 10 s of film per value,
    read from the phone's motion chunks on this Watch's own film clock (a Splice friend's is the host's,
    copied). Values = spread of acceleration in m/s^2: near 0 is still. Empty if no phone recorded."""
    evs = [dict(e) for e in con.execute(f"select {core.EVENT_COLS} from events where watch_id=? order by wall_ms, id", (w["id"],))]
    pos = [e["media_s"] for e in evs if e.get("media_s") is not None]
    out["record"]["body"] = {"bin_s": 10, "unit": "m/s2 spread", "movement": [[a, round(v, 4)] for a, v in _body_bins(con, w["id"], evs)],
                             "film_end_s": max(pos) if pos else None}


# ---------- SpliceCast cards ----------

def _clock(t: float) -> str:
    t = int(max(0, t))
    h, m, s = t // 3600, t // 60 % 60, t % 60
    return f"{h}:{m:02d}:{s:02d}" if h else f"{m}:{s:02d}"


def _body_bins(con, watch_id: int, host_events: list[dict]) -> list[tuple[float, float]]:
    """(film second, movement) per 10 s of film, from the phone's motion chunks. Movement = spread of
    acceleration magnitude in the bin, so stillness reads near zero whatever way the phone sits."""
    bins: dict[int, list[float]] = {}
    for c in con.execute("select path from chunks where watch_id=? and coalesce(stream, device)='phone' order by start_ms",
                         (watch_id,)):
        try:
            text = (core.DATA / c["path"]).read_text()
        except OSError:
            continue
        rd = csv.reader(io.StringIO(text))
        head = next(rd, [])
        try:
            it, ix, iy, iz = head.index("epoch_ms"), head.index("ax"), head.index("ay"), head.index("az")
        except ValueError:
            continue
        for row in rd:
            try:
                t = int(float(row[it]))
                g = math.sqrt(float(row[ix]) ** 2 + float(row[iy]) ** 2 + float(row[iz]) ** 2)
            except (ValueError, IndexError):
                continue
            pos = core.media_at(host_events, t)
            if pos is None:
                continue
            bins.setdefault(int(pos // 10), []).append(g)
    out = []
    for k, v in sorted(bins.items()):
        if len(v) < 20:
            continue
        mu = sum(v) / len(v)
        out.append((k * 10.0, math.sqrt(sum((x - mu) ** 2 for x in v) / len(v))))
    return out


def _cards_about(name: str, bins: list[tuple[float, float]]) -> list[dict]:
    """Up to three questions about one viewer, placed by the body and the film clock (when it moved, when it
    was still) but never saying so: the question names only the place in the film (at_s, to_s) and asks why."""
    cards = []
    if len(bins) >= 12:
        vals = sorted(b for _, b in bins)
        med = vals[len(vals) // 2] or 1e-6
        peaks = []
        for at, v in sorted(bins, key=lambda x: -x[1]):
            if v < med * 3:
                break
            if all(abs(at - p) >= 180 for p, _ in peaks):
                peaks.append((at, v))
            if len(peaks) == 2:
                break
        for i, (at, _) in enumerate(sorted(peaks)):
            # Voice rules (Dec 7): never the body, one open question, no digits. The film clock rides on at_s as the card's tag.
            line = f"{name}, what was going on for you at this point in the film?" if i == 0 else \
                   f"{name}, what was on screen for you at this point?"
            cards.append({"kind": "moved", "at_s": at, "to_s": at + 10, "text": line})
        run, best = None, None          # longest stretch below the median: still
        for at, v in bins:
            if v <= med * 2:
                run = (run[0], at + 10) if run and abs(run[1] - at) < 11 else (at, at + 10)
                if not best or run[1] - run[0] > best[1] - best[0]:
                    best = run
            else:
                run = None
        if best and best[1] - best[0] >= 180:
            cards.append({"kind": "still", "at_s": best[0], "to_s": best[1],
                          "text": f"{name}, what do you remember of this stretch of the film?"})
    for line in (f"{name}, which scene would you watch again tonight?",
                 f"{name}, what did you want to say during the film and kept to yourself?",
                 f"{name}, what will you remember from this film a year from now?"):
        if len(cards) >= CARDS_PER_PERSON:
            break
        cards.append({"kind": "open", "at_s": None, "to_s": None, "text": line})
    return cards[:CARDS_PER_PERSON]


def _ai_questions(con, s) -> list[dict]:
    """The agents' SpliceCast questions (ai_api, checked by the voice gate there), or [] while unwritten or with AI off."""
    try:
        import ai_api
        return [q for q in ai_api.splicecast_questions(con, s) or [] if q.get("text")]
    except Exception:
        return []


def _deal(con, s) -> None:
    """Write the cards after the film. Cards about a person are dealt round the others in turn, so no two
    people hold the same card. The agents' questions win: if they arrive after the code cards were dealt,
    every unasked code card is swapped for them (asked cards keep their turns)."""
    have = con.execute("select kind, asked_ms from sc_cards where splice_id=?", (s["id"],)).fetchall()
    if any(r["kind"] == "ai" for r in have):
        return
    ms = _members(con, s)
    if len(ms) < 2:
        return
    ids = {m["viewer_id"] for m in ms}
    t = core.now_ms()
    ai = [q for q in _ai_questions(con, s)
          if q["asker_id"] in ids and q["target_id"] in ids and q["asker_id"] != q["target_id"]]
    if ai:
        con.execute("delete from sc_cards where splice_id=? and asked_ms is null", (s["id"],))
        asked = {(r["asker_id"], r["target_id"], r["text"]) for r in con.execute(
            "select asker_id, target_id, text from sc_cards where splice_id=?", (s["id"],))}
        seen = set()
        for q in ai:
            k = q["text"].strip().lower()
            if k in seen or (q["asker_id"], q["target_id"], q["text"]) in asked:
                continue
            seen.add(k)
            con.execute("insert into sc_cards(splice_id, asker_id, target_id, kind, at_s, to_s, text, made_ms) values(?,?,?,?,?,?,?,?)",
                        (s["id"], q["asker_id"], q["target_id"], "ai", q.get("at_s"), q.get("to_s"), q["text"], t))
        return
    if have:
        return
    host_events = [dict(e) for e in con.execute(
        f"select {core.EVENT_COLS} from events where watch_id=? order by wall_ms, id", (s["host_watch_id"],))]
    turn = 0
    for target in ms:
        others = [m for m in ms if m["viewer_id"] != target["viewer_id"]]
        for c in _cards_about(_name(con, target["viewer_id"]), _body_bins(con, target["watch_id"], host_events)):
            asker = others[turn % len(others)]
            turn += 1
            con.execute("insert into sc_cards(splice_id, asker_id, target_id, kind, at_s, to_s, text, made_ms) values(?,?,?,?,?,?,?,?)",
                        (s["id"], asker["viewer_id"], target["viewer_id"], c["kind"], c["at_s"], c["to_s"], c["text"], t))


HERE_MS, TURN_MS = 20_000, 60_000


def _cast_turn(con, s, now: int):
    """Whose turn it is to ask. Turns go along the couch in the order people joined, among those whose phone has
    the couch open now. The seat after the last asker holds it, and it moves on by itself every minute nobody asks,
    so one idle phone never stops the room. Nothing is stored: it is read from the turns and the clock."""
    ms = _members(con, s)
    seen = {r["viewer_id"]: r["at_ms"] for r in con.execute("select viewer_id, at_ms from sc_seen where splice_id=?", (s["id"],))}
    here = [m["viewer_id"] for m in ms if now - seen.get(m["viewer_id"], 0) < HERE_MS]
    if not here:
        return None, here
    last = con.execute("select asker_id, created_ms from sc_turns where splice_id=? and kind='q' order by created_ms desc, id desc limit 1",
                       (s["id"],)).fetchone()
    order = [m["viewer_id"] for m in ms]
    if last:
        k = order.index(last["asker_id"]) + 1 if last["asker_id"] in order else 0
        ring = [v for v in order[k:] + order[:k] if v in here]
        base = last["created_ms"]
    else:
        ring = [v for v in order if v in here]
        base = min(seen[v] for v in here)
    step = max(0, (now - base) // TURN_MS) if len(ring) > 1 else 0
    return ring[step % len(ring)], here


def _turn_json(con, r) -> dict:
    return {"id": r["id"], "card_id": r["card_id"], "asker": {"viewer_id": r["asker_id"], "name": _name(con, r["asker_id"])},
            "answerer": {"viewer_id": r["answerer_id"], "name": _name(con, r["answerer_id"])},
            "question": r["question_text"], "answer": r["answer_text"], "at_s": r["at_s"],
            "started_ms": r["started_ms"], "ended_ms": r["ended_ms"], "kind": r["kind"], "asked_ms": r["created_ms"]}


# ---------- routes ----------

def register(app):
    _init()
    core.WATCH_HOOKS.append(_follow)
    core.PING_HOOKS.append(_seats_ping)
    core.CURRENT_HOOKS.append(_current)
    core.EVENT_HOOKS.append(_on_event)
    core.REOPENED_HOOKS.append(_reopened)
    core.CASSETTE_HOOKS.append(_cassette)
    core.CASSETTE_HOOKS.append(_body)

    @app.post("/api/app/web-token")
    def app_web_token(me: core.Me = Depends(core.scoped("app.web"))):
        """The phone app shows the V3 site inside it. Its phone token stays write-only (a leaked one can't
        read reviews), so the app trades it for a website sign-in for those pages: same rules as signing in
        on the website (30 days idle). Call it when the app opens the site; keep the token in memory."""
        if me.device == "web":
            raise HTTPException(403, "Only the Scenapse app can ask for this.")
        with core.db() as con:
            # one at a time per phone sign-in, an hour at most, gone when the phone signs out: a leaked phone token can
            # no longer be turned into a website sign-in that outlives it
            con.execute("delete from tokens where parent_hash=?", (me.token_hash,))
            tok = core.issue_token(con, me.viewer_id, "web", "Scenapse app", parent_hash=me.token_hash, life_ms=APP_WEB_LIFE_MS)
            return {"token": tok, "idle_ms": APP_WEB_LIFE_MS, "expires_ms": core.now_ms() + APP_WEB_LIFE_MS}

    @app.get("/join/{code}", response_class=HTMLResponse)
    def join_page(code: str):
        """Where the QR code points. On a phone with the app, the app opens on this Splice (app link or
        scenapse://join/CODE). Without it, the page says how to get the app. Nothing here is personal."""
        c = "".join(ch for ch in code.upper() if ch in CODE_ABC)[:4]
        return HTMLResponse(f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Join a Splice</title>
<style>body{{margin:0;min-height:100vh;display:grid;place-items:center;background:#120809;color:#F3E3E0;
font:16px/1.5 system-ui,sans-serif;text-align:center;padding:24px}}b{{font-size:40px;letter-spacing:.3em;color:#FFB08E}}
a{{display:inline-block;margin-top:24px;padding:14px 24px;border-radius:99px;background:#B01E34;color:#fff;text-decoration:none;font-weight:600}}</style>
</head><body><main><p>Join this Splice in the Scenapse app</p><b>{c}</b><br>
<a href="scenapse://join/{c}">Open Scenapse</a><p>No app yet? Ask the host for the download link, then enter the code.</p></main>
<script>setTimeout(function(){{location.href="scenapse://join/{c}"}},300)</script></body></html>""")

    @app.post("/api/watches/{watch_id}/arm")
    def arm(watch_id: int, b: Arm = Arm(), me: core.Me = Depends(core.scoped("arm"))):
        """The double tap in the pocket (or the Start now key): this viewer is ready."""
        with core.db() as con:
            w = core.own_watch(con, watch_id, me.viewer_id)
            if w["ended_ms"] is not None:
                raise HTTPException(409, "This Watch has ended.")
            con.execute("insert or ignore into arms(watch_id, viewer_id, armed_ms, how) values(?,?,?,?)",
                        (watch_id, me.viewer_id, core.now_ms(), b.how))
            return _go(con, watch_id, me.viewer_id)

    @app.get("/api/watches/{watch_id}/go")
    def go(watch_id: int, me: core.Me = Depends(core.scoped("go"))):
        """The extension asks this every second while it holds the film: release = everyone tapped."""
        with core.db() as con:
            core.own_watch(con, watch_id, me.viewer_id)
            return _go(con, watch_id, me.viewer_id)

    @app.post("/api/splices")
    def start_splice(b: SpliceStart, me: core.Me = Depends(core.scoped("splice.open"))):
        with core.db() as con:
            w = core.own_watch(con, b.watch_id, me.viewer_id)
            if w["ended_ms"] is not None:
                raise HTTPException(409, "This Watch has ended.")
            if w["clock_watch_id"]:
                raise HTTPException(409, "You joined someone else's Splice. Only the host can share it.")
            s = _splice_of_watch(con, w["id"])
            if not s:
                t = core.now_ms()
                cur = con.execute("insert into splices(code, host_viewer_id, host_watch_id, created_ms) values(?,?,?,?)",
                                  (_new_code(con), me.viewer_id, w["id"], t))
                con.execute("update watches set splice_id=? where id=?", (cur.lastrowid, w["id"]))
                con.execute("insert into splice_members(splice_id, viewer_id, watch_id, role, joined_ms, consent_ms) "
                            "values(?,?,?,?,?,?)", (cur.lastrowid, me.viewer_id, w["id"], "host", t, t))
                _book(con, cur.lastrowid, w, me.viewer_id)
                s = con.execute("select * from splices where id=?", (cur.lastrowid,)).fetchone()
            return _splice_json(con, s, me.viewer_id)

    @app.post("/api/splices/{splice_id}/undo")
    def undo(splice_id: int, me: core.Me = Depends(core.scoped("splice.open"))):
        """Back to "Just me": the host takes the Splice back before anyone has joined and before the film ends."""
        with core.db() as con:
            m = _member(con, splice_id, me.viewer_id)
            if m["role"] != "host":
                raise HTTPException(403, "Only the host can take a Splice back.")
            if con.execute("select 1 from splice_members where splice_id=? and viewer_id<>?", (splice_id, me.viewer_id)).fetchone():
                raise HTTPException(409, "Someone has joined this Splice.")
            w = con.execute("select ended_ms from watches where id=?", (m["watch_id"],)).fetchone()
            if w and w["ended_ms"] is not None:
                raise HTTPException(409, "This Watch has ended.")
            con.execute("delete from sc_cards where splice_id=?", (splice_id,))
            con.execute("delete from splice_members where splice_id=?", (splice_id,))
            con.execute("update watches set splice_id=null where splice_id=?", (splice_id,))
            con.execute("delete from splices where id=?", (splice_id,))
            return {"ok": True}

    @app.get("/api/splices/code/{code}")
    def preview(code: str, request: Request, me: core.Me = Depends(core.scoped("splice"))):
        """What the join screen shows before the friend agrees: film, host, who is in."""
        _code_gate(me, request)
        with core.db() as con:
            s = con.execute("select * from splices where code=? and closed_ms is null", (code.upper(),)).fetchone()
            if not s:
                _code_miss(me, request)
                raise HTTPException(404, "That code isn't open. Ask for the QR again.")
            d = _splice_json(con, s, me.viewer_id)
            d.pop("code"), d.pop("join_path")
            return d

    @app.post("/api/splices/join")
    def join(b: Join, request: Request, me: core.Me = Depends(core.scoped("splice"))):
        _code_gate(me, request)
        with core.db() as con:
            s = con.execute("select * from splices where code=? and closed_ms is null", (b.code.upper(),)).fetchone()
            if not s:
                _code_miss(me, request)
                raise HTTPException(404, "That code isn't open. Ask for the QR again.")
            hw = con.execute("select * from watches where id=?", (s["host_watch_id"],)).fetchone()
            if hw["ended_ms"] is not None:
                raise HTTPException(409, "This film has ended.")
            old = con.execute("select * from splice_members where splice_id=? and viewer_id=?", (s["id"], me.viewer_id)).fetchone()
            if old and old["left_ms"] is None:
                return {"splice": _splice_json(con, s, me.viewer_id), "current_watch": core.current_watch(con, me.viewer_id)}
            if old and old["removed_ms"] is not None:
                raise HTTPException(403, "The host took you out of this Splice.")
            if not b.consent:
                raise HTTPException(422, "Agree to share your Reel and your SpliceCast words with this Splice first.")
            if len(_members(con, s)) >= MAX_MEMBERS:
                raise HTTPException(409, "This Splice is full.")
            _let_in(con, s, hw, me.viewer_id)
            return {"splice": _splice_json(con, s, me.viewer_id), "current_watch": core.current_watch(con, me.viewer_id)}

    @app.get("/api/splices/{splice_id}")
    def get_splice(splice_id: int, me: core.Me = Depends(core.scoped("splice"))):
        with core.db() as con:
            _member(con, splice_id, me.viewer_id)
            return _splice_json(con, con.execute("select * from splices where id=?", (splice_id,)).fetchone(), me.viewer_id)

    @app.post("/api/splices/{splice_id}/skip")
    def skip(splice_id: int, b: SkipMember, me: core.Me = Depends(core.scoped("splice"))):
        """Start without someone. Kept for apps that still ask: since the host's tap is the go (BE-24) there is
        nobody to start without, so this now always answers 409 to the host."""
        with core.db() as con:
            s = con.execute("select * from splices where id=?", (splice_id,)).fetchone()
            if not s or s["host_viewer_id"] != me.viewer_id:
                raise HTTPException(403, "Only the host can start without someone.")
            if not _go(con, s["host_watch_id"], me.viewer_id)["can_skip"]:
                raise HTTPException(409, "Your own double tap starts the film.")
            con.execute("update splice_members set skipped_ms=? where splice_id=? and viewer_id=? and left_ms is null",
                        (core.now_ms(), splice_id, b.viewer_id))
            return _go(con, s["host_watch_id"], me.viewer_id)

    @app.post("/api/splices/{splice_id}/remove")
    def remove(splice_id: int, b: SkipMember, me: core.Me = Depends(core.scoped("splice"))):
        """The host takes someone out (a stranger who guessed the code, a wrong tap). Their Reel and SpliceCast words
        come off the Splice, they see nothing more of it, and the code will not let them back in."""
        with core.db() as con:
            s = con.execute("select * from splices where id=?", (splice_id,)).fetchone()
            if not s or s["host_viewer_id"] != me.viewer_id:
                raise HTTPException(403, "Only the host can take someone out.")
            if b.viewer_id == me.viewer_id:
                raise HTTPException(409, "The host can't leave their own Splice.")
            hw = con.execute("select ended_ms from watches where id=?", (s["host_watch_id"],)).fetchone()
            if hw and hw["ended_ms"] is not None:     # after the Watch the host has no say over the others
                raise HTTPException(409, "The Watch is over, so nobody can be taken out now.")
            m = _member(con, splice_id, b.viewer_id)
            t = core.now_ms()
            con.execute("update splice_members set left_ms=?, removed_ms=? where splice_id=? and viewer_id=?", (t, t, splice_id, b.viewer_id))
            con.execute("delete from sc_turns where splice_id=? and (answerer_id=? or asker_id=?)", (splice_id, b.viewer_id, b.viewer_id))
            _lines_without(con, splice_id, b.viewer_id)
            w = con.execute("select * from watches where id=? and ended_ms is null", (m["watch_id"],)).fetchone()
            if w:
                core.close_watch(con, w, min(t, core.last_activity(con, w)))
            return _splice_json(con, s, me.viewer_id)

    @app.post("/api/splices/{splice_id}/leave")
    def leave(splice_id: int, me: core.Me = Depends(core.scoped("splice"))):
        """Leave a Splice: your Reel and SpliceCast words come off it. Your own cassette stays yours."""
        with core.db() as con:
            m = _member(con, splice_id, me.viewer_id)
            if m["role"] == "host":     # once the film is over the host is one more Viewer: they may leave like anyone
                hw = con.execute("select w.ended_ms from splices s join watches w on w.id=s.host_watch_id where s.id=?",
                                 (splice_id,)).fetchone()
                if not hw or hw["ended_ms"] is None:
                    raise HTTPException(409, "The host can't leave while the Watch is running. End the Watch first.")
            con.execute("update splice_members set left_ms=? where splice_id=? and viewer_id=?",
                        (core.now_ms(), splice_id, me.viewer_id))
            con.execute("delete from sc_turns where splice_id=? and (answerer_id=? or asker_id=?)",
                        (splice_id, me.viewer_id, me.viewer_id))
            _lines_without(con, splice_id, me.viewer_id)
            return {"ok": True}

    @app.get("/api/splices/{splice_id}/left")
    def left(splice_id: int, me: core.Me = Depends(core.scoped("splice"))):
        """Who came off this Splice, for the ones still on it: first name, when, and how many lines went with them."""
        with core.db() as con:
            _member(con, splice_id, me.viewer_id)
            rows = con.execute("select viewer_id, at_ms, dropped from splice_left where splice_id=? and viewer_id!=? order by at_ms",
                               (splice_id, me.viewer_id)).fetchall()
            return {"left": [{"name": _name(con, r["viewer_id"]), "at_ms": r["at_ms"], "dropped": r["dropped"]} for r in rows]}

    @app.get("/api/splices/{splice_id}/cards")
    def cards(splice_id: int, me: core.Me = Depends(core.scoped("splicecast"))):
        """My SpliceCast cards: questions about the others, open once the film is over."""
        with core.db() as con:
            _member(con, splice_id, me.viewer_id)
            s = con.execute("select * from splices where id=?", (splice_id,)).fetchone()
            hw = con.execute("select ended_ms from watches where id=?", (s["host_watch_id"],)).fetchone()
            if hw["ended_ms"] is None:
                return {"open": False, "cards": []}
            _deal(con, s)
            rows = con.execute("select * from sc_cards where splice_id=? and asker_id=? order by target_id, id",
                               (splice_id, me.viewer_id)).fetchall()
            return {"open": True, "cards": [
                {"id": r["id"], "about": {"viewer_id": r["target_id"], "name": _name(con, r["target_id"])},
                 "kind": r["kind"], "at_s": r["at_s"], "to_s": r["to_s"], "text": r["text"],
                 "asked": r["asked_ms"] is not None} for r in rows]}

    @app.post("/api/splices/{splice_id}/turns")
    def add_turn(splice_id: int, b: Turn, me: core.Me = Depends(core.scoped("splicecast"))):
        """One SpliceCast turn: the question asked and the answer given, as text from the phone."""
        with core.db() as con:
            _member(con, splice_id, me.viewer_id)
            at = None
            text = b.answer_text.strip()
            if b.chat:
                if not text:
                    raise HTTPException(422, "Nothing was said.")
                cur = con.execute("insert into sc_turns(splice_id, card_id, asker_id, answerer_id, question_text, answer_text, at_s, "
                                  "started_ms, ended_ms, created_ms, kind, answered_ms) values(?,?,?,?,?,?,?,?,?,?,?,?)",
                                  (splice_id, None, me.viewer_id, me.viewer_id, "", text, None, b.started_ms, b.ended_ms,
                                   core.now_ms(), "chat", core.now_ms()))
                return _turn_json(con, con.execute("select * from sc_turns where id=?", (cur.lastrowid,)).fetchone())
            if not text:                                  # asked on the couch: only the seat whose turn it is
                s = con.execute("select * from splices where id=?", (splice_id,)).fetchone()
                con.execute("insert into sc_seen(splice_id, viewer_id, at_ms) values(?,?,?) on conflict(splice_id, viewer_id) "
                            "do update set at_ms=excluded.at_ms", (splice_id, me.viewer_id, core.now_ms()))
                turn, _ = _cast_turn(con, s, core.now_ms())
                if turn != me.viewer_id:
                    raise HTTPException(409, f"It is {_name(con, turn)}'s turn to ask.")
            if b.card_id is not None:
                c = con.execute("select * from sc_cards where id=? and splice_id=? and asker_id=?",
                                (b.card_id, splice_id, me.viewer_id)).fetchone()
                if not c:
                    raise HTTPException(404, "That card isn't yours.")
                answerer, question, at = c["target_id"], b.question_text or c["text"], c["at_s"]
                con.execute("update sc_cards set asked_ms=coalesce(asked_ms, ?) where id=?", (core.now_ms(), c["id"]))
            else:
                if b.answerer_id is None or not b.question_text:
                    raise HTTPException(422, "Say who answered and what was asked.")
                _member(con, splice_id, b.answerer_id)
                answerer, question = b.answerer_id, b.question_text
            if answerer == me.viewer_id:
                raise HTTPException(422, "SpliceCast questions are for the others.")
            cur = con.execute("insert into sc_turns(splice_id, card_id, asker_id, answerer_id, question_text, answer_text, at_s, "
                              "started_ms, ended_ms, created_ms, kind, answered_ms) values(?,?,?,?,?,?,?,?,?,?,?,?)",
                              (splice_id, b.card_id, me.viewer_id, answerer, question.strip(), text, at,
                               b.started_ms, b.ended_ms, core.now_ms(), "q", core.now_ms() if text else None))
            return _turn_json(con, con.execute("select * from sc_turns where id=?", (cur.lastrowid,)).fetchone())

    @app.get("/api/splices/{splice_id}/turns")
    def turns(splice_id: int, me: core.Me = Depends(core.scoped("splicecast"))):
        """Every asked card and its answer, for everyone in the Splice. Cards nobody asked stay hidden."""
        with core.db() as con:
            _member(con, splice_id, me.viewer_id)
            left = {m["viewer_id"] for m in con.execute("select viewer_id from splice_members where splice_id=? and left_ms is not null",
                                                         (splice_id,))}
            return [_turn_json(con, r) for r in con.execute("select * from sc_turns where splice_id=? and kind='q' and answer_text!='' "
                                                            "order by created_ms", (splice_id,))
                    if r["answerer_id"] not in left and r["asker_id"] not in left]

    @app.post("/api/splices/{splice_id}/turns/{turn_id}/answer")
    def answer_turn(splice_id: int, turn_id: int, b: CastAnswer, me: core.Me = Depends(core.scoped("splicecast"))):
        """The one a question is for answers it, on their own phone. Once: a repeat changes nothing."""
        with core.db() as con:
            _member(con, splice_id, me.viewer_id)
            r = con.execute("select * from sc_turns where id=? and splice_id=? and answerer_id=? and kind='q'",
                            (turn_id, splice_id, me.viewer_id)).fetchone()
            if not r:
                raise HTTPException(404, "That question isn't for you.")
            if not r["answer_text"]:
                con.execute("update sc_turns set answer_text=?, started_ms=?, ended_ms=?, answered_ms=? where id=?",
                            (b.answer_text.strip(), b.started_ms, b.ended_ms, core.now_ms(), turn_id))
            return _turn_json(con, con.execute("select * from sc_turns where id=?", (turn_id,)).fetchone())

    @app.get("/api/splices/{splice_id}/cast")
    def cast(splice_id: int, me: core.Me = Depends(core.scoped("splicecast"))):
        """The couch in one read, for one phone: who is here, whose turn it is, my question blocks (never the ones
        about me), questions waiting for my answer, and everything said so far. Reading it is what seats me."""
        with core.db() as con:
            _member(con, splice_id, me.viewer_id)
            s = con.execute("select * from splices where id=?", (splice_id,)).fetchone()
            hw = con.execute("select ended_ms from watches where id=?", (s["host_watch_id"],)).fetchone()
            mine = con.execute("select watch_id from splice_members where splice_id=? and viewer_id=?", (splice_id, me.viewer_id)).fetchone()
            if hw["ended_ms"] is None:
                return {"open": False, "you": me.viewer_id, "watch_id": mine["watch_id"]}
            _deal(con, s)
            now = core.now_ms()
            con.execute("insert into sc_seen(splice_id, viewer_id, at_ms) values(?,?,?) on conflict(splice_id, viewer_id) "
                        "do update set at_ms=excluded.at_ms", (splice_id, me.viewer_id, now))
            turn, here = _cast_turn(con, s, now)
            ms = _members(con, s)
            ids = {m["viewer_id"] for m in ms}
            rows = [r for r in con.execute("select * from sc_turns where splice_id=? order by created_ms, id", (splice_id,))
                    if r["answerer_id"] in ids and r["asker_id"] in ids]
            said = [r for r in rows if r["answer_text"]]
            n = {}
            for r in said:
                if r["kind"] == "q":
                    n[r["answerer_id"]] = n.get(r["answerer_id"], 0) + 1
            cards = con.execute("select * from sc_cards where splice_id=? and asker_id=? and asked_ms is null order by id",
                                (splice_id, me.viewer_id)).fetchall()
            return {"open": True, "you": me.viewer_id, "watch_id": mine["watch_id"], "now_ms": now, "turn": turn,
                    "members": [{"viewer_id": m["viewer_id"], "name": _name(con, m["viewer_id"]), "you": m["viewer_id"] == me.viewer_id,
                                 "here": m["viewer_id"] in here, "answers": n.get(m["viewer_id"], 0)} for m in ms],
                    "cards": [{"id": r["id"], "about": {"viewer_id": r["target_id"], "name": _name(con, r["target_id"])},
                               "kind": r["kind"], "at_s": r["at_s"], "text": r["text"]} for r in cards if r["target_id"] in ids],
                    "incoming": [_turn_json(con, r) for r in rows if not r["answer_text"] and r["answerer_id"] == me.viewer_id],
                    "waiting": [_turn_json(con, r) for r in rows if not r["answer_text"] and r["asker_id"] == me.viewer_id],
                    "turns": [_turn_json(con, r) for r in said]}
