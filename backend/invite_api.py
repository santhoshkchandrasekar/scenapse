"""Seats by code, and the notification hub (invite_api.py, Dec 22 2026).

Why: the host of a booked Splice should not wait for anyone. Every booked Splice has one code. Its QR and its link are
the same address, /s/CODE: a friend opens it, sees the ticket and takes a seat, with or without an account. The host
books at once and the seats fill in. On the night a seated friend is let into the live Splice without a second code
(splice_api.py does that hand-off; the four-letter code there is for walk-ins).

  Codes     POST /api/plan-codes               a code to show before the Watch is booked (the WHO step)
            POST /api/plans/{id}/code           this Splice's code; {fresh: true} ends the old one and makes a new one
  Seats     GET  /api/seat/{code}               what the ticket shows. Public: film, time, place, host, who is in
            POST /api/seat/{code}/take          take a seat (signed in)
            GET  /s/{code}                      the page the QR and the link open
  Hub       GET  /api/me/feed                   everything Scenapse told this viewer in the last 14 days, newest first
            POST /api/me/feed/seen              the hub was opened: nothing in it is new any more

Rules kept here (docs/decisions/APP.md APP-30, APP-31):
  * One code per booked Splice, six letters. It works from the moment it is shown until the film's planned end.
    Five seats with the host; the first to arrive takes the next open seat. There is no approval step.
  * The host stays in control: a seat taken back cannot be taken again with any code of that Watch, and a new code
    ends the old QR and link at once.
  * A person without an account may open the ticket. They sign up, and the seat is taken when they arrive.
  * Taking a seat is the viewer's yes to sharing their Reel with that Splice (plan_seats.consent_ms).
  * A seat given by ViewerName for a Watch that starts soon is also sent by email, because nothing else reaches a
    closed app. One email per seat, only to a confirmed address, and only while "A seat kept for you" is on.
  * The hub lists; it never sends. What is new is counted from when the hub was last opened.
  * No model runs anywhere in this file.
"""
from __future__ import annotations

import json
import secrets
import time
from datetime import datetime, timezone
from typing import Optional

from fastapi import Depends, HTTPException, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

import plan_api

core = None

SCHEMA = """
create table if not exists plan_codes(
  code text primary key,
  viewer_id integer not null,            -- the host
  plan_id integer,                       -- null until the Watch is booked
  created_ms integer not null,
  dead_ms integer                        -- the host asked for a new code, or the Watch was called off
);
create table if not exists plan_blocked(
  plan_id integer not null,
  viewer_id integer not null,            -- the host took this viewer's seat back
  created_ms integer not null,
  primary key(plan_id, viewer_id)
);
create index if not exists plan_codes_plan on plan_codes(plan_id);
"""

CODE_ABC = "ACDEFGHJKLMNPQRTUVWXYZ"     # the Splice alphabet: no B/8, I/1, O/0, S/5
CODE_LEN = 6
DRAFT_FOR_MS = 2 * 3600_000              # a code shown before booking waits this long for its Watch
SOON_MS = 3 * 3600_000                   # "starts soon": a seat by ViewerName is also sent by email
FEED_FOR_MS = 14 * 86400_000
FEED_MAX = 40
MISSES, MISS_S = 20, 600                 # wrong codes from one address before a ten minute rest


class Fresh(BaseModel):
    fresh: bool = False


class Take(BaseModel):
    remind_mins: Optional[list[int]] = Field(default=None, max_length=12)


# ---------- codes ----------

def _clean(code: str) -> str:
    return "".join(ch for ch in (code or "").upper() if ch in CODE_ABC)[:CODE_LEN]


def _new_code(con, viewer_id: int, plan_id: Optional[int]) -> str:
    for _ in range(50):
        c = "".join(secrets.choice(CODE_ABC) for _ in range(CODE_LEN))
        if not con.execute("select 1 from plan_codes where code=?", (c,)).fetchone():
            con.execute("insert into plan_codes(code, viewer_id, plan_id, created_ms) values(?,?,?,?)", (c, viewer_id, plan_id, core.now_ms()))
            return c
    raise HTTPException(503, "Could not make a code. Try again.")


def code_of(con, p, make: bool = True) -> Optional[str]:
    """The live code of a booked Splice. Made the first time it is asked for."""
    if p["mode"] != "splice" or p["cancelled_ms"] is not None:
        return None
    r = con.execute("select code from plan_codes where plan_id=? and dead_ms is null order by created_ms desc limit 1", (p["id"],)).fetchone()
    if r:
        return r["code"]
    return _new_code(con, p["viewer_id"], p["id"]) if make else None


def _end_ms(p) -> int:
    return p["at_ms"] + (p["runtime_s"] or 3 * 3600) * 1000


def _gate(request) -> str:
    key = f"seat-code:ip:{core.client_ip(request)}"
    t = time.time()
    if len([x for x in core._HITS.get(key, []) if t - x < MISS_S]) >= MISSES:
        raise HTTPException(429, "Too many wrong codes. Wait ten minutes, or ask for the QR again.")
    return key


def _miss(key: str) -> None:
    t = time.time()
    core._HITS[key] = [x for x in core._HITS.get(key, []) if t - x < MISS_S] + [t]


def _find(con, code: str, request):
    """(code row, plan or None). Refuses a code that was never made or was ended."""
    key = _gate(request)
    c = _clean(code)
    r = con.execute("select * from plan_codes where code=? and dead_ms is null", (c,)).fetchone() if len(c) == CODE_LEN else None
    if not r or (r["plan_id"] is None and core.now_ms() - r["created_ms"] > DRAFT_FOR_MS):
        _miss(key)
        raise HTTPException(404, "This code is not in use. Ask for a new one.")
    p = con.execute("select * from watch_plans where id=?", (r["plan_id"],)).fetchone() if r["plan_id"] is not None else None
    if r["plan_id"] is not None and (not p or p["cancelled_ms"] is not None):
        raise HTTPException(410, "This Watch was called off.")
    return r, p


def _host(con, viewer_id: int) -> dict:
    v = plan_api._viewer(con, viewer_id)
    vn = v["watcher_name"] if v else ""
    return {"viewer_name": vn, "letter": plan_api._letter(vn)}


SAME_ROOM = True      # a booked Splice is for people watching in the same room (APP-32). The one place to change it.


def _ticket(con, r, p, viewer_id: Optional[int] = None) -> dict:
    """What anyone holding the code may see: the film, when and where, the host's ViewerName, who is in. Never an
    email, a real name, or who was asked and has not answered."""
    if p is None:
        return {"state": "booking", "host": _host(con, r["viewer_id"])}
    seats = con.execute("select s.viewer_id, s.state, v.watcher_name from plan_seats s join viewers v on v.id=s.viewer_id where s.plan_id=? order by s.invited_ms, s.viewer_id",
                        (p["id"],)).fetchall()
    held = sum(1 for s in seats if s["state"] != "out")
    mine = next((s["state"] for s in seats if s["viewer_id"] == viewer_id), None) if viewer_id else None
    state = "open"
    if core.now_ms() > _end_ms(p):
        state = "over"
    elif held >= plan_api.MAX_GUESTS and mine not in ("in", "invited"):
        state = "full"
    return {"state": state, "same_room": SAME_ROOM, "title": p["title"], "year": p["year"], "poster": p["poster"], "runtime_s": p["runtime_s"], "at_ms": p["at_ms"], "tz": p["tz"],
            "place_kind": p["place_kind"], "place": p["place"], "host": _host(con, p["viewer_id"]),
            "in": [{"viewer_name": s["watcher_name"], "letter": plan_api._letter(s["watcher_name"])} for s in seats if s["state"] == "in"],
            "open": max(0, plan_api.MAX_GUESTS - held), "my_state": "host" if viewer_id and viewer_id == p["viewer_id"] else mine, "plan_id": p["id"]}


# ---------- what plan_api asks of this file ----------

def _on_json(con, p, viewer_id: int, out: dict) -> None:
    if p["mode"] == "splice":
        out["same_room"] = SAME_ROOM
    if p["viewer_id"] == viewer_id and p["mode"] == "splice":
        c = code_of(con, p)
        if c:
            out["code"], out["join_path"] = c, "/s/" + c
            out["join_url"] = _origin() + "/s/" + c


def _on_new(con, p, viewer_id: int, b) -> None:
    c = _clean(getattr(b, "code", None) or "")
    if p["mode"] != "splice" or len(c) != CODE_LEN:
        return
    con.execute("update plan_codes set plan_id=? where code=? and viewer_id=? and plan_id is null and dead_ms is null and created_ms>=?",
                (p["id"], c, viewer_id, core.now_ms() - DRAFT_FOR_MS))


def _on_seat(con, p, guest_id: int) -> None:
    con.execute("delete from plan_blocked where plan_id=? and viewer_id=?", (p["id"], guest_id))     # the host asked them back by name
    con.execute("update plan_seats set via='name' where plan_id=? and viewer_id=? and via is null", (p["id"], guest_id))
    if p["at_ms"] - core.now_ms() <= SOON_MS:
        _mail_seat(con, p, guest_id)


def _on_unseat(con, p, guest_id: int) -> None:
    con.execute("insert or ignore into plan_blocked(plan_id, viewer_id, created_ms) values(?,?,?)", (p["id"], guest_id, core.now_ms()))


def _origin() -> str:
    try:
        import account_api
        return account_api.public_url()
    except Exception:
        return "https://scenapse.fly.dev"


def _clock(p) -> str:
    """The start as the host's clock reads it ("Tue 22 Dec, 7:30 PM"); UTC when the zone is unknown."""
    tz = timezone.utc
    try:
        from zoneinfo import ZoneInfo
        if p["tz"]:
            tz = ZoneInfo(p["tz"])
    except Exception:
        tz = timezone.utc
    d = datetime.fromtimestamp(p["at_ms"] / 1000, tz=tz)
    return d.strftime("%a ") + str(d.day) + d.strftime(" %b, ") + str(d.hour % 12 or 12) + d.strftime(":%M %p") + ("" if tz is not timezone.utc else " UTC")


def _mail_seat(con, p, guest_id: int) -> bool:
    """One short email for a seat in a Watch that starts soon. Never to an unconfirmed address, never twice."""
    try:
        import account_api
        import notify_api
        s = con.execute("select mailed_ms from plan_seats where plan_id=? and viewer_id=?", (p["id"], guest_id)).fetchone()
        v = con.execute("select * from viewers where id=?", (guest_id,)).fetchone()
        if not s or s["mailed_ms"] or not v or not notify_api.prefs(con, guest_id)["seat"]:
            return False
        if "email_verified_ms" not in v.keys() or not v["email_verified_ms"]:
            return False
        core.limit(f"seat-mail:{guest_id}", 6, 86400)
        host = _host(con, p["viewer_id"])["viewer_name"]
        link = _origin() + "/s/" + code_of(con, p)
        ok = account_api.send_mail(v["email"], f"{host} kept you a seat: {p['title']}",
                                   f"{host} kept you a seat on Scenapse.\n\n{p['title']}\n{_clock(p)}\n\nTake the seat or pass:\n{link}\n\n"
                                   "You get this because \"A seat kept for you\" is on. Turn it off in Profile, Notifications.\n")
        if ok:
            con.execute("update plan_seats set mailed_ms=? where plan_id=? and viewer_id=?", (core.now_ms(), p["id"], guest_id))
        return ok
    except Exception:
        return False                        # a seat is never lost because a mail could not go


# ---------- the hub ----------

def _hub_seen(con, viewer_id: int) -> int:
    try:
        import notify_api
        return int(notify_api._saved(con, viewer_id).get("hub_seen_ms") or 0)
    except Exception:
        return 0


def feed(con, viewer_id: int) -> dict:
    plan_api._tick(con, viewer_id)
    now, floor, seen = core.now_ms(), core.now_ms() - FEED_FOR_MS, _hub_seen(con, viewer_id)
    items = []
    for a in con.execute("select a.id, a.kind, a.plan_id, a.created_ms, p.title, p.at_ms, p.place, p.place_kind, p.viewer_id as host_id, p.poster from plan_alerts a "
                         "join watch_plans p on p.id=a.plan_id where a.viewer_id=? and p.cancelled_ms is null and a.created_ms>=? order by a.created_ms desc limit 60",
                         (viewer_id, floor)).fetchall():
        kind, _, tail = a["kind"].partition("@")
        row = {"id": "p" + str(a["id"]), "kind": kind, "plan_id": a["plan_id"], "title": a["title"], "when_ms": a["at_ms"], "place": a["place"],
               "place_kind": a["place_kind"], "at_ms": a["created_ms"]}
        if kind == "watch_invite":
            s = con.execute("select state from plan_seats where plan_id=? and viewer_id=?", (a["plan_id"], viewer_id)).fetchone()
            if not s:
                continue                                # the seat was taken back
            row.update(_host(con, a["host_id"]))
            row["my_state"], row["can_answer"] = s["state"], s["state"] == "invited" and now <= a["at_ms"] + plan_api.DUE_FOR_MS
        elif kind == "seat_answer":
            who = con.execute("select v.watcher_name, s.state, s.via from plan_seats s join viewers v on v.id=s.viewer_id where s.plan_id=? and s.viewer_id=?",
                              (a["plan_id"], int(tail) if tail.isdigit() else -1)).fetchone()
            if not who or who["state"] not in ("in", "out"):
                continue
            row.update({"viewer_name": who["watcher_name"], "letter": plan_api._letter(who["watcher_name"]), "going": who["state"] == "in", "via": who["via"] or "name"})
        elif kind == "watch_due":
            row["lead_min"] = int(tail) if tail.isdigit() else max(0, round((a["at_ms"] - a["created_ms"]) / 60_000))
        else:
            continue
        items.append(row)
    try:
        import notify_api
        notify_api.introspect_waiting(con, viewer_id)
        for r in con.execute("select n.id, n.watch_id, n.created_ms, w.title from notify_sent n join watches w on w.id=n.watch_id "
                             "where n.viewer_id=? and n.kind='introspect_waiting' and n.created_ms>=? order by n.created_ms desc limit 10", (viewer_id, floor)).fetchall():
            items.append({"id": "i" + str(r["id"]), "kind": "introspect_waiting", "watch_id": r["watch_id"], "title": r["title"] or "", "at_ms": r["created_ms"]})
    except Exception:
        pass                                            # a server without the AI tables has nothing to add
    try:
        for r in con.execute("select id, kind, watch_id, splice_id, title, created_ms from ai_alerts where viewer_id=? and created_ms>=? order by created_ms desc limit 20",
                             (viewer_id, floor)).fetchall():
            if r["kind"] in ("reelview_ready", "splice_ready"):
                items.append({"id": "a" + str(r["id"]), "kind": r["kind"], "watch_id": r["watch_id"], "splice_id": r["splice_id"], "title": r["title"] or "", "at_ms": r["created_ms"]})
    except Exception:
        pass
    items.sort(key=lambda x: (-x["at_ms"], x["id"]))
    items = items[:FEED_MAX]
    for x in items:
        x["new"] = x["at_ms"] > seen
    return {"items": items, "new": sum(1 for x in items if x["new"]), "now_ms": now}


def _ping(con, me, out: dict) -> None:
    out["hub_new"] = feed(con, me.viewer_id)["new"]


def register(app) -> None:
    global core
    import app as core_mod
    core = core_mod
    with core.db() as con:
        con.executescript(SCHEMA)
    for hooks, fn in ((plan_api.JSON_HOOKS, _on_json), (plan_api.NEW_HOOKS, _on_new), (plan_api.SEAT_HOOKS, _on_seat), (plan_api.UNSEAT_HOOKS, _on_unseat)):
        if fn not in hooks:
            hooks.append(fn)
    if _ping not in core.PING_HOOKS:
        core.PING_HOOKS.append(_ping)

    @app.post("/api/plan-codes")
    def code_before(me: core.Me = Depends(core.scoped("plans"))):
        """The QR in the WHO step, before Book. It belongs to the Watch the host books next (POST /api/plans {code})."""
        core.limit(f"viewer:{me.viewer_id}:plancodes", 20, 3600)
        with core.db() as con:
            r = con.execute("select code from plan_codes where viewer_id=? and plan_id is null and dead_ms is null and created_ms>=? order by created_ms desc limit 1",
                            (me.viewer_id, core.now_ms() - DRAFT_FOR_MS // 2)).fetchone()
            c = r["code"] if r else _new_code(con, me.viewer_id, None)
            return {"code": c, "join_path": "/s/" + c, "join_url": _origin() + "/s/" + c}

    @app.post("/api/plans/{plan_id}/code")
    def plan_code(plan_id: int, b: Fresh = Fresh(), me: core.Me = Depends(core.scoped("plans"))):
        with core.db() as con:
            p = plan_api._mine(con, plan_id, me.viewer_id)
            if p["mode"] != "splice":
                raise HTTPException(409, "A code is for a Splice.")
            if b.fresh:
                core.limit(f"viewer:{me.viewer_id}:freshcode", 12, 3600)
                con.execute("update plan_codes set dead_ms=? where plan_id=? and dead_ms is null", (core.now_ms(), plan_id))
            return {"plan": plan_api._json(con, p, me.viewer_id)}

    @app.get("/api/seat/{code}")
    def seat_ticket(code: str, request: Request):
        core.limit(f"seat-look:ip:{core.client_ip(request)}", 90, 60)
        with core.db() as con:
            r, p = _find(con, code, request)
            return _ticket(con, r, p)

    @app.post("/api/seat/{code}/take")
    def seat_take(code: str, request: Request, b: Take = Take(), me: core.Me = Depends(core.scoped("plans"))):
        core.limit(f"viewer:{me.viewer_id}:seattake", 30, 3600)
        with core.db() as con:
            r, p = _find(con, code, request)
            if p is None:
                raise HTTPException(409, "This Watch is not booked yet. Try again in a moment.")
            if p["viewer_id"] == me.viewer_id:
                return {"plan": plan_api._json(con, p, me.viewer_id), "took": False}
            if core.now_ms() > _end_ms(p):
                raise HTTPException(410, "This Watch is over.")
            if con.execute("select 1 from plan_blocked where plan_id=? and viewer_id=?", (p["id"], me.viewer_id)).fetchone():
                raise HTTPException(403, "The host took this seat back.")
            had = con.execute("select state from plan_seats where plan_id=? and viewer_id=?", (p["id"], me.viewer_id)).fetchone()
            if had and had["state"] == "in":
                return {"plan": plan_api._json(con, p, me.viewer_id), "took": False}
            if not had or had["state"] == "out":
                if con.execute("select count(*) from plan_seats where plan_id=? and state!='out'", (p["id"],)).fetchone()[0] >= plan_api.MAX_GUESTS:
                    raise HTTPException(409, "Every seat is taken.")
            times = b.remind_mins
            if times is None:
                try:
                    import notify_api
                    c = notify_api.prefs(con, me.viewer_id)
                    times = c["times"] if c["remind"] else []
                except Exception:
                    times = []
            remind, more = plan_api._reminds(None, times) if times else (None, None)
            now = core.now_ms()
            con.execute("insert into plan_seats(plan_id, viewer_id, state, remind_min, remind_more, invited_ms, answered_ms, via, consent_ms) values(?,?,'in',?,?,?,?,?,?) "
                        "on conflict(plan_id, viewer_id) do update set state='in', remind_min=excluded.remind_min, remind_more=excluded.remind_more, "
                        "answered_ms=excluded.answered_ms, consent_ms=excluded.consent_ms",
                        (p["id"], me.viewer_id, remind, more, now, now, "name" if had else "code", now))
            con.execute("delete from plan_alerts where plan_id=? and viewer_id=? and kind=?", (p["id"], p["viewer_id"], f"seat_answer@{me.viewer_id}"))
            con.execute("insert or ignore into plan_alerts(viewer_id, plan_id, kind, created_ms) values(?,?,?,?)", (p["viewer_id"], p["id"], f"seat_answer@{me.viewer_id}", now))
            con.execute("update plan_alerts set seen_ms=? where plan_id=? and viewer_id=? and kind='watch_invite' and seen_ms is null", (now, p["id"], me.viewer_id))
            return {"plan": plan_api._json(con, p, me.viewer_id), "took": True}

    @app.get("/s/{code}")
    def seat_page(code: str):
        """Where the QR and the link point. The page asks /api/seat/{code} itself; nothing personal is in the file."""
        f = core.LANDING_DIR / "seat.html"
        if not f.is_file():
            raise HTTPException(404, "not found")
        return FileResponse(f, media_type="text/html", headers={"Cache-Control": "no-store", "Referrer-Policy": "no-referrer"})

    @app.get("/api/me/feed")
    def my_feed(me: core.Me = Depends(core.scoped("plans"))):
        with core.db() as con:
            return feed(con, me.viewer_id)

    @app.post("/api/me/feed/seen")
    def my_feed_seen(me: core.Me = Depends(core.scoped("plans"))):
        with core.db() as con:
            import notify_api
            d = notify_api._saved(con, me.viewer_id)
            d["hub_seen_ms"] = core.now_ms()
            notify_api._save(con, me.viewer_id, d)
            return feed(con, me.viewer_id)
