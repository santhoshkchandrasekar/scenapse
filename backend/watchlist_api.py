"""The Watchlist (APP-57): films a viewer means to watch, with no time picked yet.

A film gets here three ways: the viewer adds it from the "I want to watch" window, the viewer adds it from a film they
found, or a Watch they booked passed its time without being started. That last one is the reason the list exists: a
booked Watch used to leave the line four hours after its time and the film was simply lost.

A film leaves when the viewer removes it, books a time for it, or watches it. Nothing runs on a timer: the list is put
in order when the viewer looks, as the booked Watches are (plan_api._tick).
"""
from __future__ import annotations

import re
from typing import Optional

from fastapi import Depends, HTTPException
from pydantic import BaseModel, Field

import plan_api

core = None

SCHEMA = """
create table if not exists watch_list(
  id integer primary key,
  viewer_id integer not null,
  title text not null,
  year integer,
  film_ref text,
  poster text,
  wide text,
  runtime_s integer,
  added_ms integer not null,
  from_plan integer                      -- the booked Watch that passed, when that is how the film got here
);
create index if not exists watch_list_viewer on watch_list(viewer_id, added_ms);
"""

MAX_FILMS = 100


class FilmIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    year: Optional[int] = Field(default=None, ge=1880, le=2100)
    film_ref: Optional[str] = Field(default=None, max_length=80)
    poster: Optional[str] = Field(default=None, max_length=200)
    wide: Optional[str] = Field(default=None, max_length=200)
    runtime_s: Optional[int] = Field(default=None, ge=60, le=36000)


def _same(con, viewer_id: int, title: str, ref: Optional[str]):
    return con.execute("select * from watch_list where viewer_id=? and (lower(title)=lower(?) or (film_ref is not null and film_ref=?)) limit 1",
                       (viewer_id, title, ref or "")).fetchone()


def _put(con, viewer_id: int, title: str, year, ref, poster, wide, runtime_s, from_plan=None, at: Optional[int] = None):
    """One line per film. A film already on the list stays where it is."""
    row = _same(con, viewer_id, title, ref)
    if row:
        return row
    if con.execute("select count(*) from watch_list where viewer_id=?", (viewer_id,)).fetchone()[0] >= MAX_FILMS:
        return None
    cur = con.execute("insert into watch_list(viewer_id, title, year, film_ref, poster, wide, runtime_s, added_ms, from_plan) values(?,?,?,?,?,?,?,?,?)",
                      (viewer_id, title, year, ref, poster, wide, runtime_s, at or core.now_ms(), from_plan))
    return con.execute("select * from watch_list where id=?", (cur.lastrowid,)).fetchone()


def _tidy(con, viewer_id: int) -> None:
    """Done when the viewer looks. A booked Watch of theirs that passed without a Watch moves here, once; a film they
    have watched since it was listed, or have a time booked for, leaves."""
    now = core.now_ms()
    for p in con.execute("select * from watch_plans where viewer_id=? and cancelled_ms is null and done_watch is null and listed_ms is null and at_ms<?",
                         (viewer_id, now - plan_api.SHOWN_FOR_MS)).fetchall():
        _put(con, viewer_id, p["title"], p["year"], p["film_ref"], p["poster"], p["wide"], p["runtime_s"], from_plan=p["id"])
        con.execute("update watch_plans set listed_ms=? where id=?", (now, p["id"]))
    con.execute("delete from watch_list where viewer_id=? and exists(select 1 from watches w where w.viewer_id=watch_list.viewer_id and w.started_ms>=watch_list.added_ms "
                "and (lower(w.title)=lower(watch_list.title) or (w.film_ref is not null and w.film_ref=watch_list.film_ref)))", (viewer_id,))
    con.execute("delete from watch_list where viewer_id=? and exists(select 1 from watch_plans p where p.viewer_id=watch_list.viewer_id and p.cancelled_ms is null "
                "and p.done_watch is null and p.at_ms>=? and (lower(p.title)=lower(watch_list.title) or (p.film_ref is not null and p.film_ref=watch_list.film_ref)))",
                (viewer_id, now - plan_api.SHOWN_FOR_MS))


def _json(r) -> dict:
    return {"id": r["id"], "title": r["title"], "year": r["year"], "ref": r["film_ref"], "poster": r["poster"], "wide": r["wide"],
            "runtime_s": r["runtime_s"]}


def _films(con, viewer_id: int) -> list:
    _tidy(con, viewer_id)
    return [_json(r) for r in con.execute("select * from watch_list where viewer_id=? order by added_ms desc, id desc", (viewer_id,))]


def _booked(con, p, viewer_id: int, body) -> None:
    """A time was booked for a film: it is no longer waiting for one."""
    con.execute("delete from watch_list where viewer_id=? and (lower(title)=lower(?) or (film_ref is not null and film_ref=?))",
                (viewer_id, p["title"], p["film_ref"] or ""))


def register(app) -> None:
    global core
    import app as core_mod
    core = core_mod
    with core.db() as con:
        con.executescript(SCHEMA)
        if "listed_ms" not in {r["name"] for r in con.execute("pragma table_info(watch_plans)")}:
            con.execute("alter table watch_plans add column listed_ms integer")
            # Watches that passed before the list existed stay where they were: the list starts empty, not with every old booking
            con.execute("update watch_plans set listed_ms=0 where at_ms<?", (core.now_ms() - plan_api.SHOWN_FOR_MS,))
    if _booked not in plan_api.NEW_HOOKS:
        plan_api.NEW_HOOKS.append(_booked)

    @app.get("/api/watchlist")
    def watchlist(me: core.Me = Depends(core.scoped("plans"))):
        with core.db() as con:
            return {"films": _films(con, me.viewer_id)}

    @app.post("/api/watchlist")
    def watchlist_add(b: FilmIn, me: core.Me = Depends(core.scoped("plans"))):
        core.limit(f"viewer:{me.viewer_id}:watchlist", 120, 3600)
        title = re.sub(r"\s+", " ", b.title).strip()
        if not title:
            raise HTTPException(422, "Name the film.")
        ref = b.film_ref if b.film_ref and plan_api.REF_OK.match(b.film_ref) else None
        poster = b.poster if b.poster and plan_api.POSTER_OK.match(b.poster) else None
        wide = b.wide if b.wide and plan_api.POSTER_OK.match(b.wide) else None
        with core.db() as con:
            row = _put(con, me.viewer_id, title, b.year, ref, poster, wide, b.runtime_s)
            if row is None:
                raise HTTPException(409, "Your Watchlist is full. Take one off first.")
            return {"film": _json(row), "films": _films(con, me.viewer_id)}

    @app.post("/api/watchlist/{film_id}/remove")
    def watchlist_remove(film_id: int, me: core.Me = Depends(core.scoped("plans"))):
        with core.db() as con:
            con.execute("delete from watch_list where id=? and viewer_id=?", (film_id, me.viewer_id))
            return {"films": _films(con, me.viewer_id)}
