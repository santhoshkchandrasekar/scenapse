"""Scenapse: the films a viewer brings from elsewhere (Dec 9 2026). One module, registered after profile_api.

The sign-up counter's last step and the profile read a Letterboxd ZIP, an IMDb ratings CSV or a Netflix viewing
activity CSV on the viewer's own device and send only the film lines here: title, year, a date, how often, the
viewer's own rating, their own review. The files themselves never leave the device.

  GET    /api/me/history     ?q=&source=&offset=&limit=   {total, sources[], films[], offset, more}
                             films are joined across sources (the same title and year is one film), newest first
  POST   /api/me/history     {source: "lb" | "im" | "nf", items: [{title, year?, kind?, date?, date_kind?, watches?,
                             rating10?, liked?, review?, ext_id?}]}   300 lines a call at most. A line that names a
                             film this source already brought corrects that line, so bringing a file twice never
                             doubles anything.
  DELETE /api/me/history     ?source=lb   one source, or everything brought when no source is named

Every route is website-only (scope "me"): the phone app reaches it through its website sign-in.
Account deletion and the data download cover the table on their own (it has a viewer_id column).
`recent(con, viewer_id, n)` is here for the AI side: the viewer's latest and best rated films, as plain lines.
"""
from __future__ import annotations

import datetime
import re
import unicodedata
from typing import List, Optional

from fastapi import Depends, HTTPException, Query
from pydantic import BaseModel, Field

import app as core

SOURCES = {"lb": "Letterboxd", "im": "IMDb", "nf": "Netflix"}
ORDER = ["lb", "im", "nf"]              # whose rating and review speak first when two sources know one film
KINDS = ("film", "series")
DATE_KINDS = ("watched", "logged", "rated", "played")
MAX_CALL = 300                          # lines in one call
MAX_ROWS = 20000                        # lines one viewer can keep, all sources together
MAX_TITLE = 300
MAX_REVIEW = 6000
PAGE = 24
DATE_RE = re.compile(r"^(\d{4})-(\d{2})-(\d{2})$")
EXT_RE = re.compile(r"^[A-Za-z0-9_:/.\-]{1,60}$")
TAG_RE = re.compile(r"<[^<>]{0,300}>")
CTRL_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")

SCHEMA = """
create table if not exists history(
  id integer primary key,
  viewer_id integer not null,
  source text not null,
  title text not null,
  tkey text not null,
  year integer not null default 0,
  kind text not null default 'film',
  date text,
  date_kind text,
  watches integer not null default 1,
  rating10 integer,
  liked integer not null default 0,
  review text,
  ext_id text,
  created_ms integer not null,
  updated_ms integer not null,
  unique(viewer_id, source, tkey, year)
);
create index if not exists history_viewer on history(viewer_id, tkey);
"""


class Line(BaseModel):
    title: str = Field(min_length=1, max_length=600)
    year: Optional[int] = None
    kind: Optional[str] = Field(default=None, max_length=12)
    date: Optional[str] = Field(default=None, max_length=10)
    date_kind: Optional[str] = Field(default=None, max_length=12)
    watches: Optional[int] = None
    rating10: Optional[int] = None
    liked: Optional[bool] = None
    review: Optional[str] = Field(default=None, max_length=40000)
    ext_id: Optional[str] = Field(default=None, max_length=120)


class Bring(BaseModel):
    source: str = Field(min_length=2, max_length=4)
    items: List[Line] = Field(min_length=1, max_length=MAX_CALL)


def tkey(title: str) -> str:
    """The title as a key: case, accents and punctuation set aside, so "Amélie" from one place meets "Amelie" from
    another. Letters of every script are kept."""
    s = unicodedata.normalize("NFKD", title).casefold()
    s = "".join(ch for ch in s if not unicodedata.combining(ch))
    s = s.replace("&", " and ")
    s = re.sub(r"[^\w\s]", " ", s)
    s = re.sub(r"[\s_]+", " ", s).strip()
    return s[:200] or "?"


def plain(text: Optional[str], cap: int) -> Optional[str]:
    """Words only: markup and control characters are dropped, runs of blank lines closed up, the length capped."""
    if not text:
        return None
    s = CTRL_RE.sub("", TAG_RE.sub("", text.replace("\r\n", "\n").replace("\r", "\n")))
    s = re.sub(r"[ \t]+", " ", s)
    s = re.sub(r" ?\n ?", "\n", s)
    s = re.sub(r"\n{3,}", "\n\n", s).strip()
    return s[:cap].rstrip() or None


def clean_date(d: Optional[str]) -> Optional[str]:
    m = DATE_RE.match(d or "")
    if not m:
        return None
    try:
        day = datetime.date(int(m.group(1)), int(m.group(2)), int(m.group(3)))
    except ValueError:
        return None
    if day.year < 1900 or day > datetime.date.today() + datetime.timedelta(days=2):
        return None
    return day.isoformat()


def clean(source: str, b: Line) -> Optional[dict]:
    title = plain(b.title, MAX_TITLE)
    if title:
        title = " ".join(title.split())
    if not title:
        return None
    year = b.year if b.year is not None and 1880 <= b.year <= 2100 else 0
    date = clean_date(b.date)
    return {
        "title": title, "tkey": tkey(title), "year": year,
        "kind": b.kind if b.kind in KINDS else "film",
        "date": date, "date_kind": (b.date_kind if b.date_kind in DATE_KINDS else "logged") if date else None,
        "watches": min(999, max(1, b.watches or 1)),
        "rating10": b.rating10 if b.rating10 is not None and 1 <= b.rating10 <= 10 else None,
        "liked": 1 if b.liked else 0,
        "review": plain(b.review, MAX_REVIEW),
        "ext_id": b.ext_id if b.ext_id and EXT_RE.match(b.ext_id) else None,
    }


def save(con, viewer_id: int, source: str, lines: List[dict]) -> dict:
    """Each line joins the line this source already brought for the same film, or becomes a new one. A later file
    corrects an earlier one: the newer date and the larger count win, a rating or review is replaced only by another."""
    t = core.now_ms()
    have = con.execute("select count(*) from history where viewer_id=?", (viewer_id,)).fetchone()[0]
    added = updated = skipped = 0
    for r in lines:
        old = con.execute("select id, date, date_kind, watches, rating10, liked, review, ext_id from history "
                          "where viewer_id=? and source=? and tkey=? and year=?",
                          (viewer_id, source, r["tkey"], r["year"])).fetchone()
        if not old:
            if have + added >= MAX_ROWS:
                skipped += 1
                continue
            con.execute("insert into history(viewer_id, source, title, tkey, year, kind, date, date_kind, watches, rating10, "
                        "liked, review, ext_id, created_ms, updated_ms) values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                        (viewer_id, source, r["title"], r["tkey"], r["year"], r["kind"], r["date"], r["date_kind"],
                         r["watches"], r["rating10"], r["liked"], r["review"], r["ext_id"], t, t))
            added += 1
            continue
        newer = bool(r["date"]) and (not old["date"] or r["date"] >= old["date"])
        con.execute("update history set title=?, kind=?, date=?, date_kind=?, watches=?, rating10=?, liked=?, review=?, "
                    "ext_id=?, updated_ms=? where id=?",
                    (r["title"], r["kind"], r["date"] if newer else old["date"], r["date_kind"] if newer else old["date_kind"],
                     max(old["watches"], r["watches"]), r["rating10"] if r["rating10"] is not None else old["rating10"],
                     max(old["liked"], r["liked"]), r["review"] if r["review"] else old["review"],
                     r["ext_id"] or old["ext_id"], t, old["id"]))
        updated += 1
    return {"added": added, "updated": updated, "skipped": skipped}


def sources(con, viewer_id: int) -> list:
    got = {r["source"]: r for r in con.execute(
        "select source, count(*) films, sum(rating10 is not null) rated, sum(review is not null) reviewed, "
        "sum(kind='series') series, max(updated_ms) updated_ms from history where viewer_id=? group by source", (viewer_id,))}
    return [{"source": s, "name": SOURCES[s], "films": got[s]["films"], "rated": got[s]["rated"] or 0,
             "reviewed": got[s]["reviewed"] or 0, "series": got[s]["series"] or 0, "updated_ms": got[s]["updated_ms"]}
            for s in ORDER if s in got]


def joined(con, viewer_id: int, source: Optional[str] = None, q: Optional[str] = None) -> list:
    """Every film once, whatever number of sources know it. Two sources that put the same title one year apart mean
    the same film (a festival year against a release year). A line without a year (Netflix has none) joins the one
    film of that title; when two films share the title it stays on its own."""
    where, args = "viewer_id=?", [viewer_id]
    if q:
        where += " and tkey like ? escape '\\'"
        args.append("%" + tkey(q).replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%")
    rows = con.execute("select id, source, title, tkey, year, kind, date, date_kind, watches, rating10, liked, "
                       f"review is not null has_review from history where {where}", args).fetchall()
    films: dict = {}
    for r in rows:
        if r["year"]:
            films.setdefault(r["tkey"], {}).setdefault(r["year"], []).append(r)
    for by_year in films.values():
        ys = sorted(by_year)
        i = 0
        while i < len(ys) - 1:
            a, b = by_year[ys[i]], by_year[ys[i + 1]]
            if ys[i + 1] - ys[i] == 1 and not ({r["source"] for r in a} & {r["source"] for r in b}):
                a.extend(b)
                del by_year[ys[i + 1]]
                ys.pop(i + 1)
            else:
                i += 1
    for r in rows:
        if not r["year"]:
            by_year = films.setdefault(r["tkey"], {})
            only = next(iter(by_year)) if len(by_year) == 1 else 0
            by_year.setdefault(only, []).append(r)
    out = []
    for by_year in films.values():
        for rs in by_year.values():
            rs = sorted(rs, key=lambda r: ORDER.index(r["source"]) if r["source"] in ORDER else 9)
            if source and not any(r["source"] == source for r in rs):
                continue
            dated = [r for r in rs if r["date"]]
            last = max(dated, key=lambda r: r["date"]) if dated else None
            rated = next((r for r in rs if r["rating10"] is not None), None)
            rev = next((r for r in rs if r["has_review"]), None)
            out.append({"title": rs[0]["title"], "year": next((r["year"] for r in rs if r["year"]), None),
                        "kind": "series" if all(r["kind"] == "series" for r in rs) else "film",
                        "date": last["date"] if last else None, "date_kind": last["date_kind"] if last else None,
                        "watches": max(r["watches"] for r in rs),
                        "rating10": rated["rating10"] if rated else None, "rated_by": rated["source"] if rated else None,
                        "liked": any(r["liked"] for r in rs), "sources": sorted({r["source"] for r in rs}, key=ORDER.index),
                        "_review": rev["id"] if rev else None, "review_by": rev["source"] if rev else None})
    out.sort(key=lambda x: x["title"].casefold())
    out.sort(key=lambda x: x["date"] or "", reverse=True)
    return out


def page(con, viewer_id: int, source: Optional[str], q: Optional[str], offset: int, limit: int) -> dict:
    films = joined(con, viewer_id, source, q)
    cut = films[offset:offset + limit]
    for f in cut:
        rid = f.pop("_review")
        f["review"] = con.execute("select review from history where id=?", (rid,)).fetchone()[0] if rid else None
    return {"total": len(films), "films": cut, "offset": offset, "more": offset + limit < len(films)}


def recent(con, viewer_id: int, n: int = 40) -> list:
    """For the AI side: the viewer's latest films and their best rated ones, as short plain lines, never the reviews."""
    films = [f for f in joined(con, viewer_id) if f["kind"] == "film"]
    best = sorted([f for f in films if f["rating10"]], key=lambda f: -f["rating10"])[: n // 2]
    seen, out = set(), []
    for f in films[: n // 2] + best:
        k = (f["title"], f["year"])
        if k in seen:
            continue
        seen.add(k)
        out.append({"title": f["title"], "year": f["year"], "date": f["date"], "rating10": f["rating10"], "liked": f["liked"]})
    return out


def register(app) -> None:
    with core.db() as con:
        con.executescript(SCHEMA)

    @app.get("/api/me/history")
    def get_history(q: Optional[str] = Query(default=None, max_length=120),
                    source: Optional[str] = Query(default=None, max_length=4),
                    offset: int = Query(default=0, ge=0, le=MAX_ROWS), limit: int = Query(default=PAGE, ge=1, le=100),
                    me: core.Me = Depends(core.scoped("me"))):
        if source is not None and source not in SOURCES:
            raise HTTPException(422, "That source is not one Scenapse reads.")
        with core.db() as con:
            d = page(con, me.viewer_id, source, (q or "").strip() or None, offset, limit)
            d["sources"] = sources(con, me.viewer_id)
            d["all"] = d["total"] if not q and not source else len(joined(con, me.viewer_id))
            return d

    @app.post("/api/me/history")
    def bring(b: Bring, me: core.Me = Depends(core.scoped("me"))):
        if b.source not in SOURCES:
            raise HTTPException(422, "That source is not one Scenapse reads.")
        core.limit(f"viewer:{me.viewer_id}:history", 240, 3600)
        lines, seen = [], {}
        for it in b.items:
            r = clean(b.source, it)
            if not r:
                continue
            k = (r["tkey"], r["year"])
            if k in seen:                       # the same film twice in one call: keep one line, the fuller one
                o = seen[k]
                o["watches"] = max(o["watches"], r["watches"])
                o["rating10"] = r["rating10"] if r["rating10"] is not None else o["rating10"]
                o["liked"] = max(o["liked"], r["liked"])
                o["review"] = r["review"] or o["review"]
                if r["date"] and (not o["date"] or r["date"] >= o["date"]):
                    o["date"], o["date_kind"] = r["date"], r["date_kind"]
                continue
            seen[k] = r
            lines.append(r)
        with core.db() as con:
            done = save(con, me.viewer_id, b.source, lines)
            done["kept"] = con.execute("select count(*) from history where viewer_id=? and source=?",
                                       (me.viewer_id, b.source)).fetchone()[0]
            done["full"] = done["skipped"] > 0
            done["sources"] = sources(con, me.viewer_id)
            return done

    @app.delete("/api/me/history")
    def forget(source: Optional[str] = Query(default=None, max_length=4), me: core.Me = Depends(core.scoped("me"))):
        if source is not None and source not in SOURCES:
            raise HTTPException(422, "That source is not one Scenapse reads.")
        core.limit(f"viewer:{me.viewer_id}:history-forget", 60, 3600)
        with core.db() as con:
            if source:
                n = con.execute("delete from history where viewer_id=? and source=?", (me.viewer_id, source)).rowcount
            else:
                n = con.execute("delete from history where viewer_id=?", (me.viewer_id,)).rowcount
            return {"removed": n, "sources": sources(con, me.viewer_id)}
