"""The streaming list follows the account (EXT-20, BE-21).

Routes:     GET  /api/me/sites      the viewer's list: which sites are switched on, the sites they added, the minimum length
            POST /api/me/sites      change it one site at a time: {"set": [{"id", "on", "custom"}], "min_minutes"}

What is kept: the ids of the streaming sites the viewer switched on in the extension, and for a site they added
themselves its name, its address patterns and, when it is one page, that page's address. Nothing about what was
watched there. One row per viewer, so the export and the account delete take it with everything else.

Rules kept here:
  * A change names one site and whether it is on, so two browsers changing different sites never undo each other.
  * `rev` goes up with every change; a browser that sees a site gone from the list knows it was switched off elsewhere.
  * The list is data, not leave to act: each browser still asks its own Chrome permission before it looks at a site,
    and the extension checks every pattern again before it uses one (never "*", never a whole shared host).
  * No model runs anywhere in this file.
"""
from __future__ import annotations

import json
import re
from typing import Optional

from fastapi import Depends, HTTPException
from pydantic import BaseModel, Field

core = None

MAX_SITES = 80
ID_RE = re.compile(r"^[\w.\-:]{1,90}$")
PATTERN_RE = re.compile(r"^\*://(\*\.)?[a-z0-9\-]+(\.[a-z0-9\-]+)*(:\d+)?/[^\s\"<>]{0,300}$", re.I)

SCHEMA = """
create table if not exists ext_sites(
  viewer_id integer primary key,
  sites text not null default '{}',      -- {"on": [ids], "custom": [{id, name, matches, page, scripts, frames}], "min_minutes": n}
  rev integer not null default 0,
  updated_ms integer not null
);
"""


class One(BaseModel):
    id: str = Field(max_length=90)
    on: bool
    custom: Optional[dict] = None


class Change(BaseModel):
    set: list[One] = Field(default_factory=list, max_length=MAX_SITES)
    min_minutes: Optional[int] = Field(default=None, ge=1, le=240)


def _patterns(v, n=8) -> list:
    out = []
    for p in v if isinstance(v, list) else []:
        if isinstance(p, str) and PATTERN_RE.match(p) and p not in out:
            out.append(p)
    return out[:n]


def clean_custom(site_id: str, c) -> Optional[dict]:
    """A site the viewer added, kept only in the shape the extension writes. Anything odd is dropped, not repaired."""
    if not isinstance(c, dict):
        return None
    matches = _patterns(c.get("matches"))
    name = str(c.get("name") or "").strip()[:120]
    if not matches or not name:
        return None
    out = {"id": site_id, "name": name, "matches": matches}
    pg = c.get("page")
    if isinstance(pg, dict) and isinstance(pg.get("host"), str) and isinstance(pg.get("path"), str) and pg["path"].startswith("/"):
        q = [[str(kv[0])[:60], str(kv[1])[:200]] for kv in (pg.get("q") or [])[:6]
             if isinstance(kv, (list, tuple)) and len(kv) == 2]
        page = {"host": pg["host"][:200].lower(), "path": pg["path"][:400], "q": q}
        if isinstance(pg.get("hash"), str) and re.match(r"^#!?/.{1,300}$", pg["hash"]):
            page["hash"] = pg["hash"]
        if pg.get("prefix") is True and page["path"] != "/":      # a show: every episode under this path
            page = {"host": page["host"], "path": page["path"], "q": [], "prefix": True}
        out["page"] = page
        out["scripts"] = _patterns(c.get("scripts"))
    frames = _patterns(c.get("frames"))
    if frames:
        out["frames"] = frames
    return out


def _saved(con, viewer_id: int) -> dict:
    row = con.execute("select sites, rev, updated_ms from ext_sites where viewer_id=?", (viewer_id,)).fetchone()
    d = {}
    if row:
        try:
            d = json.loads(row["sites"] or "{}")
        except Exception:
            d = {}
    return {"on": [x for x in d.get("on", []) if isinstance(x, str)], "custom": [x for x in d.get("custom", []) if isinstance(x, dict)],
            "min_minutes": d.get("min_minutes"), "rev": row["rev"] if row else 0, "updated_ms": row["updated_ms"] if row else None}


def register(app) -> None:
    global core
    import app as core_mod
    core = core_mod
    with core.db() as con:
        con.executescript(SCHEMA)

    @app.get("/api/me/sites")
    def sites(me: core.Me = Depends(core.scoped("sites"))):
        with core.db() as con:
            return _saved(con, me.viewer_id)

    @app.post("/api/me/sites")
    def sites_set(b: Change, me: core.Me = Depends(core.scoped("sites"))):
        core.limit(f"sites:{me.viewer_id}", 120, 60)
        with core.db() as con:
            d = _saved(con, me.viewer_id)
            on, custom = list(d["on"]), list(d["custom"])
            for s in b.set:
                if not ID_RE.match(s.id):
                    raise HTTPException(422, "That site's id is not one the extension writes.")
                mine = s.id.startswith(("c-", "p-"))                 # a site the viewer added; the rest are the built-in list
                if s.on:
                    if mine:
                        c = clean_custom(s.id, s.custom)
                        had = next((x for x in custom if x.get("id") == s.id), None)
                        if not c and not had:
                            raise HTTPException(422, "A site you add needs its name and address.")
                        if c:
                            if had and had.get("frames"):            # a player host allowed earlier is kept
                                c["frames"] = list(dict.fromkeys(had["frames"] + c.get("frames", [])))[:8]
                            custom = [x for x in custom if x.get("id") != s.id] + [c]
                    if s.id not in on:
                        on.append(s.id)
                else:
                    on = [x for x in on if x != s.id]
                    custom = [x for x in custom if x.get("id") != s.id]
            if len(on) > MAX_SITES:
                raise HTTPException(422, f"The streaming list holds {MAX_SITES} sites at most.")
            out = {"on": on, "custom": custom, "min_minutes": b.min_minutes if b.min_minutes is not None else d["min_minutes"]}
            con.execute("insert into ext_sites(viewer_id, sites, rev, updated_ms) values(?,?,?,?) "
                        "on conflict(viewer_id) do update set sites=excluded.sites, rev=ext_sites.rev+1, updated_ms=excluded.updated_ms",
                        (me.viewer_id, json.dumps(out, separators=(",", ":")), 1, core.now_ms()))
            return _saved(con, me.viewer_id)
