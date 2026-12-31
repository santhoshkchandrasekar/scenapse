"""One route for WIRE up (Dec 22 2026, APP-29).

Why: WIRE up on a cassette, on the website or in the phone app, did different things in different places. Now the
press leaves one small record here, and every surface reads it: the page that was pressed shows three checks
(extension, film, follow the extension), and the extension picks the record up on its ping, opens the film's page
when asked, says which film it sees, and starts with the choices the viewer already made (Just me or Splice), so it
asks nothing twice.

  POST /api/wire/start          web, phone   {title, how, service, film_ref}: WIRE up was pressed
  GET  /api/wire/start          web, phone, ext   the record, the extension's state and the film it sees
  POST /api/wire/start/open     web, phone   "Open it in <device>": the extension opens the film's page
  POST /api/wire/start/seen     ext          the film open in the browser (or none), and whether it opened a page
  POST /api/wire/start/cancel   web, phone, ext   the viewer closed it

One record per viewer, newest wins. It ends when the Watch opens, on cancel, or after 20 minutes.
"""
from __future__ import annotations

import json
import re
from typing import Optional

from fastapi import Depends
from pydantic import BaseModel, Field

core = None
TTL_MS = 20 * 60 * 1000
SEEN_FRESH_MS = 45 * 1000          # a film the extension last saw longer ago than this no longer counts as open


class StartIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    how: str = Field(default="single", pattern="^(single|splice)$")
    service: str = Field(default="", max_length=80)
    film_ref: Optional[str] = Field(default=None, max_length=80)
    plan_id: Optional[int] = None      # the booked Watch this press starts, so its seated friends are let in
    continue_id: Optional[int] = None  # Continue on an unfinished cassette (BE-21): the film's own page opens, not a search


class SeenIn(BaseModel):
    title: str = Field(default="", max_length=200)
    service: str = Field(default="", max_length=80)
    open: bool = False                 # a film-length video is open in a tab
    opened: bool = False               # the extension has just opened the film's page
    cant_open: bool = False            # it was asked to open a page and does not know this service


def norm(t: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", (t or "").lower()).strip()


def same_film(a: str, b: str) -> bool:
    """Loose on purpose: a streaming page says "Sinners (2025)" or "Watch Sinners | Netflix"."""
    a, b = norm(a), norm(b)
    if not a or not b:
        return False
    return a == b or f" {a} " in f" {b} " or f" {b} " in f" {a} "


def row(con, viewer_id: int):
    r = con.execute("select * from wire_starts where viewer_id=?", (viewer_id,)).fetchone()
    if not r:
        return None
    if r["done_ms"] or core.now_ms() - r["created_ms"] > TTL_MS:
        return None
    return r


def view(con, viewer_id: int) -> dict:
    r = row(con, viewer_id)
    devs = core.devices_for(con, viewer_id)
    ext = devs.get("ext") or {}
    out = {"start": None, "film": None,
           "extension": {"found": ext.get("state") == "ready" and bool(ext.get("online")), "label": ext.get("label") or ""},
           # the phone is checked before the hand-over: a viewer with the extension and no app hears it here, not at
           # "Pocket your phone, tap it twice" (Dec 22 2026 audit)
           "phone": {"found": (devs.get("phone") or {}).get("state") == "ready", "online": bool((devs.get("phone") or {}).get("online")),
                     "label": (devs.get("phone") or {}).get("label") or ""},
           "watch": core.current_watch(con, viewer_id)}
    if not r:
        return out
    t = core.now_ms()
    out["start"] = {"title": r["title"], "how": r["how"], "service": r["service"], "film_ref": r["film_ref"],
                    "created_ms": r["created_ms"], "open_asked": bool(r["open_ms"]), "opened": bool(r["opened_ms"]),
                    "cant_open": bool(r["cant_open"]), "url": r["url"] or ""}
    seen = json.loads(r["seen"] or "{}")
    if seen.get("open") and t - (r["seen_ms"] or 0) < SEEN_FRESH_MS:
        generic = not norm(seen.get("title", ""))
        out["film"] = {"title": seen.get("title", ""), "service": seen.get("service", ""),
                       "match": generic or same_film(seen.get("title", ""), r["title"])}
    return out


def on_ping(con, me, out: dict) -> None:
    """The extension hears of a pressed WIRE up on its next ping."""
    if me.device != "ext":
        return
    r = row(con, me.viewer_id)
    if r:
        out["wire_start"] = {"title": r["title"], "how": r["how"], "service": r["service"], "created_ms": r["created_ms"],
                             "open": bool(r["open_ms"]) and not r["opened_ms"] and not r["cant_open"]}


def plan_hint(con, viewer_id: int) -> Optional[int]:
    """The booked Watch the newest press was for, if it was pressed in the last 20 minutes."""
    r = con.execute("select plan_id, created_ms from wire_starts where viewer_id=?", (viewer_id,)).fetchone()
    return r["plan_id"] if r and r["plan_id"] and core.now_ms() - r["created_ms"] <= TTL_MS else None


def finish(con, viewer_id: int) -> None:
    con.execute("update wire_starts set done_ms=? where viewer_id=? and done_ms is null", (core.now_ms(), viewer_id))


def register(app) -> None:
    global core
    import app as core_mod
    core = core_mod
    with core.db() as con:
        con.execute("""create table if not exists wire_starts(
          viewer_id integer primary key, title text not null, how text not null, service text not null default '',
          film_ref text, source text not null default 'web', created_ms integer not null, open_ms integer,
          opened_ms integer, cant_open integer not null default 0, seen text, seen_ms integer, done_ms integer)""")
        if "plan_id" not in {r[1] for r in con.execute("pragma table_info(wire_starts)")}:
            con.execute("alter table wire_starts add column plan_id integer")
        if "url" not in {r[1] for r in con.execute("pragma table_info(wire_starts)")}:
            con.execute("alter table wire_starts add column url text")
    for dev in ("ext", "phone"):
        core.SCOPES[dev].add("wire.start")
    core.PING_HOOKS.append(on_ping)

    @app.post("/api/wire/start")
    def press(b: StartIn, me: core.Me = Depends(core.scoped("wire.start"))):
        core.limit(f"viewer:{me.viewer_id}:wirestart", 30, 300)
        with core.db() as con:
            old = con.execute("select seen, seen_ms from wire_starts where viewer_id=?", (me.viewer_id,)).fetchone()
            url = None
            if b.continue_id is not None:
                # the address comes from the viewer's own Watch on the server, never from the page that pressed
                w = con.execute("select url from watches where id=? and viewer_id=?", (b.continue_id, me.viewer_id)).fetchone()
                if w and re.match(r"https://[^\s]+$", w["url"] or ""):
                    url = w["url"]
            con.execute("insert or replace into wire_starts(viewer_id, title, how, service, film_ref, source, created_ms, seen, seen_ms, plan_id, url) "
                        "values(?,?,?,?,?,?,?,?,?,?,?)",
                        (me.viewer_id, b.title.strip(), b.how, b.service.strip(), b.film_ref, me.device, core.now_ms(),
                         old["seen"] if old else None, old["seen_ms"] if old else None, b.plan_id, url))
            return view(con, me.viewer_id)

    @app.get("/api/wire/start")
    def read(me: core.Me = Depends(core.scoped("wire.start"))):
        with core.db() as con:
            r = row(con, me.viewer_id)
            cw = core.current_watch(con, me.viewer_id) if r else None
            if r and cw and max(cw.get("started_ms") or 0, cw.get("continued_ms") or 0) >= r["created_ms"] - 1000:
                out = view(con, me.viewer_id)
                finish(con, me.viewer_id)          # the Watch opened: this record has done its work
                out["done"] = True
                return out
            return view(con, me.viewer_id)

    @app.post("/api/wire/start/open")
    def ask_open(me: core.Me = Depends(core.scoped("wire.start"))):
        with core.db() as con:
            if row(con, me.viewer_id):
                con.execute("update wire_starts set open_ms=?, opened_ms=null, cant_open=0 where viewer_id=?", (core.now_ms(), me.viewer_id))
            return view(con, me.viewer_id)

    @app.post("/api/wire/start/seen")
    def seen(b: SeenIn, me: core.Me = Depends(core.scoped("wire.start"))):
        with core.db() as con:
            if row(con, me.viewer_id):
                con.execute("update wire_starts set seen=?, seen_ms=? where viewer_id=?",
                            (json.dumps({"title": b.title, "service": b.service, "open": b.open}), core.now_ms(), me.viewer_id))
                if b.opened:
                    con.execute("update wire_starts set opened_ms=? where viewer_id=?", (core.now_ms(), me.viewer_id))
                if b.cant_open:
                    con.execute("update wire_starts set cant_open=1 where viewer_id=?", (me.viewer_id,))
            return view(con, me.viewer_id)

    @app.post("/api/wire/start/cancel")
    def cancel(me: core.Me = Depends(core.scoped("wire.start"))):
        with core.db() as con:
            finish(con, me.viewer_id)
            return {"ok": True}
