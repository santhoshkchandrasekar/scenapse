"""Notifications: one saved choice per kind, the reminder times, and "your Introspect is waiting".

Routes:     GET  /api/me/notifications          every choice, the reminder times, and what is always sent
            POST /api/me/notifications          change any of them (the website and the phone)
            POST /api/me/notifications/asked    the one-time "Want a tap when the credits roll?" was answered

What each choice governs (docs/decisions/APP.md APP-21):
  remind        booked Watch reminders, at `times` (minutes before; the booking window starts from them)
  seat          "a seat kept for you": someone booked a Splice with this viewer
  seat_answer   a guest took or passed on a seat (told to the host)
  introspect    "your Introspect is waiting", once, when a Watch ends and nothing was said yet
  reelview      "your REelVIEW is ready"
  splice        "your Splice is ready"
Account emails and the recording notice are always sent and have no switch.

Rules kept here:
  * Nothing is told twice. The Introspect note is one row per Watch (notify_sent); no follow-up exists.
  * No timer: the note is worked out when a device pings or the page asks, like booked Watches (BE-14).
  * `viewers.notify` stays as the older apps' single switch: it is true when reelview or splice is on.
  * No model runs anywhere in this file.
"""
from __future__ import annotations

import json
from typing import Optional

from fastapi import Depends, HTTPException
from pydantic import BaseModel, Field

core = None

KEYS = ("remind", "seat", "seat_answer", "introspect", "reelview", "splice")
DEFAULT_TIMES = [120, 10]            # two hours and ten minutes before
MAX_TIMES = 4
MAX_LEAD_MIN = 14 * 24 * 60
INTROSPECT_FOR_MS = 2 * 3600_000     # the note is worth telling this long after the Watch ended

SCHEMA = """
create table if not exists notify_prefs(
  viewer_id integer primary key,
  prefs text not null default '{}',      -- only what the viewer chose; the rest follows the defaults
  updated_ms integer not null
);
create table if not exists notify_sent(
  id integer primary key,
  viewer_id integer not null,
  kind text not null,                    -- introspect_waiting
  watch_id integer not null,
  created_ms integer not null,
  unique(viewer_id, kind, watch_id)
);
"""

ALWAYS = [{"key": "account_email", "title": "Account emails", "note": "Confirm, reset and security changes"},
          {"key": "recording", "title": "Recording status", "note": "On your phone while a Watch is WIREd"}]


class Change(BaseModel):
    remind: Optional[bool] = None
    seat: Optional[bool] = None
    seat_answer: Optional[bool] = None
    introspect: Optional[bool] = None
    reelview: Optional[bool] = None
    splice: Optional[bool] = None
    times: Optional[list[int]] = Field(default=None, max_length=12)


class Asked(BaseModel):
    on: bool


def clean_times(v) -> list:
    """Minutes before, each once, nearest last, at most MAX_TIMES; anything odd is dropped."""
    out = []
    for x in v or []:
        if isinstance(x, bool) or not isinstance(x, int) or x < 0 or x > MAX_LEAD_MIN or x in out:
            continue
        out.append(x)
    return sorted(out, reverse=True)[:MAX_TIMES] if len(out) <= MAX_TIMES else sorted(sorted(out)[:MAX_TIMES], reverse=True)


def _saved(con, viewer_id: int) -> dict:
    r = con.execute("select prefs from notify_prefs where viewer_id=?", (viewer_id,)).fetchone()
    try:
        d = json.loads(r["prefs"]) if r else {}
    except Exception:
        d = {}
    return d if isinstance(d, dict) else {}


def prefs(con, viewer_id: int) -> dict:
    """Every choice with its default filled in. Before the viewer chooses, the two "ready" alerts follow the older
    single switch, reminders and seats are on (a reminder was picked when booking; a seat comes from a person), and
    the Introspect note and seat answers are off."""
    d = _saved(con, viewer_id)
    v = con.execute("select notify from viewers where id=?", (viewer_id,)).fetchone()
    old = bool(v and v["notify"])
    out = {"remind": True, "seat": True, "seat_answer": False, "introspect": False, "reelview": old, "splice": old}
    for k in KEYS:
        if isinstance(d.get(k), bool):
            out[k] = d[k]
    out["times"] = clean_times(d["times"]) if isinstance(d.get("times"), list) else list(DEFAULT_TIMES)
    out["asked_introspect"] = bool(d.get("asked_introspect"))
    return out


def _save(con, viewer_id: int, d: dict) -> None:
    con.execute("insert into notify_prefs(viewer_id, prefs, updated_ms) values(?,?,?) "
                "on conflict(viewer_id) do update set prefs=excluded.prefs, updated_ms=excluded.updated_ms",
                (viewer_id, json.dumps(d, separators=(",", ":")), core.now_ms()))


def legacy(con, viewer_id: int, on: bool) -> None:
    """The older single switch (POST /api/me/notify) moves both "ready" choices with it."""
    d = _saved(con, viewer_id)
    d["reelview"], d["splice"] = bool(on), bool(on)
    _save(con, viewer_id, d)


def _json(con, viewer_id: int) -> dict:
    p = prefs(con, viewer_id)
    return {"prefs": {k: p[k] for k in KEYS}, "times": p["times"], "asked_introspect": p["asked_introspect"],
            "limits": {"max_times": MAX_TIMES, "max_lead_min": MAX_LEAD_MIN}, "always": ALWAYS}


# ---------- "your Introspect is waiting" ----------

def introspect_waiting(con, viewer_id: int) -> list:
    """Watches of this viewer that ended in the last two hours with an Introspect nobody answered or closed. The first
    time one is seen it gets its row, so it is listed for two hours and never made again."""
    now = core.now_ms()
    out = []
    for w in con.execute("select id, title, ended_ms from watches where viewer_id=? and ended_ms is not null and ended_ms>=? order by ended_ms desc limit 3",
                         (viewer_id, now - INTROSPECT_FOR_MS)).fetchall():
        i = con.execute("select status from ai_introspect where watch_id=?", (w["id"],)).fetchone()
        if i and i["status"] != "open":
            continue
        if core.left_at(con, con.execute("select * from watches where id=?", (w["id"],)).fetchone()):
            continue                                # the film was left unfinished (BE-23): no credits rolled, nothing to ask yet
        if con.execute("select 1 from ai_turns where watch_id=? and (answer is not null or declined=1) limit 1", (w["id"],)).fetchone():
            continue
        con.execute("insert or ignore into notify_sent(viewer_id, kind, watch_id, created_ms) values(?,?,?,?)", (viewer_id, "introspect_waiting", w["id"], now))
        r = con.execute("select id, created_ms from notify_sent where viewer_id=? and kind='introspect_waiting' and watch_id=?", (viewer_id, w["id"])).fetchone()
        out.append({"id": "i" + str(r["id"]), "kind": "introspect_waiting", "watch_id": w["id"], "title": w["title"] or "", "at_ms": r["created_ms"]})
    return out


def _ping(con, me, out: dict) -> None:
    """Told to a device only when its viewer turned the note on. Under its own name, so an app that only knows the
    two "ready" alerts never mistakes it for one."""
    p = prefs(con, me.viewer_id)
    out["notify_prefs"] = {k: p[k] for k in KEYS}
    out["remind_times"] = p["times"]
    try:
        out["watch_alerts"] = introspect_waiting(con, me.viewer_id) if p["introspect"] else []
    except Exception:
        out["watch_alerts"] = []          # a server without the AI tables: nothing to tell


def register(app) -> None:
    global core
    import app as core_mod
    core = core_mod
    with core.db() as con:
        con.executescript(SCHEMA)
    if _ping not in core.PING_HOOKS:
        core.PING_HOOKS.append(_ping)

    @app.get("/api/me/notifications")
    def notifications(me: core.Me = Depends(core.scoped("notify"))):
        with core.db() as con:
            return _json(con, me.viewer_id)

    @app.post("/api/me/notifications")
    def notifications_set(b: Change, me: core.Me = Depends(core.scoped("notify"))):
        core.limit(f"notify:{me.viewer_id}", 60, 60)
        with core.db() as con:
            d = _saved(con, me.viewer_id)
            for k in KEYS:
                v = getattr(b, k)
                if v is not None:
                    d[k] = bool(v)
            if b.times is not None:
                if any(isinstance(x, bool) or x < 0 or x > MAX_LEAD_MIN for x in b.times):
                    raise HTTPException(422, "A reminder can be up to 14 days before.")
                t = clean_times(b.times)
                if len(set(b.times)) > MAX_TIMES:
                    raise HTTPException(422, f"Keep up to {MAX_TIMES} reminder times.")
                d["times"] = t
            _save(con, me.viewer_id, d)
            p = prefs(con, me.viewer_id)
            con.execute("update viewers set notify=? where id=?", (1 if (p["reelview"] or p["splice"]) else 0, me.viewer_id))
            return _json(con, me.viewer_id)

    @app.post("/api/me/notifications/asked")
    def notifications_asked(b: Asked, me: core.Me = Depends(core.scoped("notify"))):
        """The one-time question after a first Watch. Its answer is the Introspect choice; it is never asked again."""
        with core.db() as con:
            d = _saved(con, me.viewer_id)
            d["asked_introspect"] = True
            d["introspect"] = bool(b.on)
            _save(con, me.viewer_id, d)
            return _json(con, me.viewer_id)
