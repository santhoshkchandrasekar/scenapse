"""Suggest my next, by CritAIque (suggest_api.py, Dec 20 2026).

Why: "I want to watch" plans a film the viewer already has in mind. Suggest my next answers the other evening: three
films, each with one short reason that the viewer's own Rack can back up.

  GET /api/suggest-next      {state, have, need, source, films:[{tmdb_id, ref, title, year, poster, reason, also, basis}]}

  state  ready       films ranked from the Rack (source "rack"); 1 to 3 of them, never padded
         queued      CritAIque is choosing (a few seconds); trending films meanwhile; view.updated slot "suggest.next" when done
         too_few     fewer than NEED films with a REelVIEW: the films are the most watched this week (source "trending")
         no_pattern  enough REelVIEWs, but no kind of scene has held the viewer in two films yet: trending films
         off/failed  AI is off or the last try failed: trending films, so the shelf is never empty

How the ranking works (booth_extras.suggest_next, the same bar as the pencil call, APP and AI bricks):
  1. Code: the Rack, kept to films with a REelVIEW. One model call sorts its scenes into talk / song / loud; a kind counts
     only where it held the viewer (a long still stretch) in two films or more.
  2. Here, no model: TMDB recommendations of each of those films are the candidates; a film linked from several Rack
     films ranks higher. Films already watched or booked are left out.
  3. One model call says which kinds each candidate's own TMDB description plainly names, quoting the words. Code
     refuses a claim whose words are not in the description, then ranks and writes every reason from the counts.
  GET /api/shelf?t=..&y=..   {seen:[bool per t], films:[{tmdb_id, ref, title, year, poster, wide, genre}], source}
      the Room's "Take one for a spin" shelf (APP-44): which of its films the viewer already has, and fresh ones. No model.

Trending (this week, TMDB) needs no model. With no TMDB_TOKEN: Scenapse's own most Watched films in 30 days.
"""
from __future__ import annotations

import logging
import threading
import time
import urllib.parse
from datetime import datetime, timezone
from typing import List, Optional

from fastapi import Depends, Query

import ai_store as S
import ai_adapter as A
import film_finder

core = None
log = logging.getLogger("scenapse.suggest")

NEED = 3                         # films with a REelVIEW before CritAIque ranks anything (the pencil call's bar)
SHOW = 3
RACK_FILMS = 6                   # the latest Rack films whose TMDB recommendations are read
CANDIDATES = 24                  # most candidates one model call sorts
MIN_VOTES = 40                   # a recommendation with fewer TMDB votes is too unknown to stand behind
IMG = "https://image.tmdb.org/t/p/"
SLOT = "suggest.next"
KEEP_S = {"trending": 6 * 3600, "recs": 3 * 86400, "search": 7 * 86400}
# TMDB's movie genre ids (stable since 2013): a recommendation comes with ids only
GENRES = {28: "Action", 12: "Adventure", 16: "Animation", 35: "Comedy", 80: "Crime", 99: "Documentary", 18: "Drama",
          10751: "Family", 14: "Fantasy", 36: "History", 27: "Horror", 10402: "Music", 9648: "Mystery", 10749: "Romance",
          878: "Science Fiction", 10770: "TV Movie", 53: "Thriller", 10752: "War", 37: "Western"}

_lock = threading.Lock()
_kept: dict = {}                 # (kind, key) -> (time, answer): one machine, so a dict is the cache


def _token() -> str:
    import plan_api
    return plan_api._token()


def _tmdb(kind: str, path: str, params: Optional[dict] = None):
    """One TMDB answer, kept for KEEP_S[kind]. None when there is no token or TMDB cannot be reached."""
    if not _token():
        return None
    key = (kind, path, tuple(sorted((params or {}).items())))
    with _lock:
        hit = _kept.get(key)
        if hit and time.time() - hit[0] < KEEP_S[kind]:
            return hit[1]
    try:
        d = film_finder._http(f"https://api.themoviedb.org/3/{path}" + ("?" + urllib.parse.urlencode(params) if params else ""),
                              {"Authorization": "Bearer " + _token()}, timeout=8)
    except Exception as e:
        log.warning("tmdb %s: %s", path, str(e)[:120])
        return hit[1] if hit else None                    # an old answer beats none
    with _lock:
        if len(_kept) > 3000:
            _kept.clear()
        _kept[key] = (time.time(), d)
    return d


def _year(d: dict) -> Optional[int]:
    y = (d.get("release_date") or "")[:4]
    return int(y) if y.isdigit() else None


def _film(d: dict) -> dict:
    """A film for the shelf, from one TMDB result."""
    return {"tmdb_id": d["id"], "ref": f"tmdb:{d['id']}", "title": d.get("title") or "", "year": _year(d),
            "poster": (IMG + "w342" + d["poster_path"]) if d.get("poster_path") else None,
            "reason": None, "also": None, "basis": None}


# ---------- what the viewer has already ----------

def _seen_norms(con, viewer_id: int) -> set:
    """Every film this viewer has watched or booked: never suggested back to them."""
    out = {A.norm_title(r["title"]) for r in con.execute("select title from watches where viewer_id=?", (viewer_id,))}
    try:
        out |= {A.norm_title(r["title"]) for r in con.execute(
            "select title from watch_plans where viewer_id=? and cancelled_ms is null", (viewer_id,))}
    except Exception:          # no plans table yet
        pass
    return {n for n in out if n}


def _seen_ids(con, viewer_id: int) -> set:
    out = set()
    for r in con.execute("select film_ref from watches where viewer_id=? and film_ref is not null", (viewer_id,)):
        out.add(r["film_ref"])
    try:
        for r in con.execute("select film_ref from watch_plans where viewer_id=? and cancelled_ms is null and film_ref is not null", (viewer_id,)):
            out.add(r["film_ref"])
    except Exception:
        pass
    ids = {int(x[5:]) for x in out if x.startswith("tmdb:") and x[5:].isdigit()}
    for x in out:
        if x.startswith("scn:"):
            f = film_finder.get(con, x)
            if f and f.get("tmdb_id"):
                ids.add(int(f["tmdb_id"]))
    return ids


def reviewed_rack(con, viewer_id: int) -> tuple[Optional[dict], list]:
    """The Rack kept to films whose Watch has a REelVIEW, and those Watches (latest first)."""
    rack, _ = A.rack_input(con, viewer_id)
    if not rack:
        return None, []
    ids = [int(s["id"][1:]) for s in rack["splices"]]
    done = {r["watch_id"] for r in con.execute(
        f"select distinct watch_id from ai_outputs where viewer_id=? and slot='reelview' and watch_id in ({','.join('?' * len(ids))})",
        (viewer_id, *ids))} if ids else set()
    keep = [s for s in rack["splices"] if int(s["id"][1:]) in done]
    if not keep:
        return None, []
    films = {s["film"]: rack["films"][s["film"]] for s in keep}
    watches = [con.execute("select * from watches where id=?", (int(s["id"][1:]),)).fetchone() for s in keep]
    return {"films": films, "splices": keep}, watches


def _tmdb_id_of(con, w) -> Optional[int]:
    ref = w["film_ref"] or ""
    if ref.startswith("tmdb:") and ref[5:].isdigit():
        return int(ref[5:])
    if ref.startswith("scn:"):
        f = film_finder.get(con, ref)
        if f and f.get("tmdb_id"):
            return int(f["tmdb_id"])
    film = A.film_for(con, w)
    title = (film or {}).get("title") or w["title"]
    d = _tmdb("search", "search/movie", {"query": title, "include_adult": "false"})
    res = (d or {}).get("results") or []
    hit = next((r for r in res if A.norm_title(r.get("title") or "") == A.norm_title(title)), None)
    return int(hit["id"]) if hit else None


# ---------- candidates and trending (no model) ----------

def candidates(con, viewer_id: int, watches: list) -> tuple[list, dict]:
    """TMDB recommendations of the latest Rack films. -> (for the agent, shelf film by id)"""
    seen_n, seen_i = _seen_norms(con, viewer_id), _seen_ids(con, viewer_id)
    pool: dict = {}
    for w in watches[:RACK_FILMS]:
        tid = _tmdb_id_of(con, w)
        if not tid:
            continue
        seen_i.add(tid)
        film = A.film_for(con, w)
        via = (film or {}).get("title") or w["title"]
        for r in ((_tmdb("recs", f"movie/{tid}/recommendations", {"page": 1}) or {}).get("results") or []):
            if r.get("adult") or (r.get("vote_count") or 0) < MIN_VOTES or len(r.get("overview") or "") < 40 or not r.get("poster_path"):
                continue
            p = pool.setdefault(r["id"], {"r": r, "via": []})
            if via not in p["via"]:
                p["via"].append(via)
    keep = [p for i, p in pool.items() if i not in seen_i and A.norm_title(p["r"].get("title") or "") not in seen_n]
    keep.sort(key=lambda p: (-len(p["via"]), -(p["r"].get("vote_average") or 0)))
    keep = keep[:CANDIDATES]
    ask = [{"id": p["r"]["id"], "title": p["r"].get("title") or "", "year": _year(p["r"]), "overview": p["r"].get("overview") or "",
            "genres": [GENRES[g] for g in p["r"].get("genre_ids") or [] if g in GENRES], "via": p["via"],
            "vote": p["r"].get("vote_average") or 0} for p in keep]
    return ask, {p["r"]["id"]: _film(p["r"]) for p in keep}


def trending(con, viewer_id: int) -> tuple[list, str]:
    """The most watched films this week (TMDB), less any this viewer has watched or booked. -> (films, source)"""
    seen_n, seen_i = _seen_norms(con, viewer_id), _seen_ids(con, viewer_id)
    d = _tmdb("trending", "trending/movie/week")
    if d and d.get("results"):
        out = [_film(r) for r in d["results"] if not r.get("adult") and r.get("poster_path") and r["id"] not in seen_i
               and A.norm_title(r.get("title") or "") not in seen_n]
        if out:
            return out[:SHOW], "trending"
    # no TMDB: what Scenapse viewers have watched most in 30 days (counts only, no viewer in it)
    rows = con.execute("select title, film_ref, count(distinct viewer_id) n from watches where started_ms>=? and ended_ms is not null "
                       "group by lower(title) order by n desc limit 30", (core.now_ms() - 30 * 86400_000,)).fetchall()
    out, have = [], set()
    for r in rows:
        f = film_finder.get(con, r["film_ref"]) if (r["film_ref"] or "").startswith("scn:") else None
        title = (f or {}).get("title") or r["title"]
        n = A.norm_title(title)
        if not n or n in seen_n or n in have:
            continue
        have.add(n)
        out.append({"tmdb_id": (f or {}).get("tmdb_id"), "ref": r["film_ref"], "title": title, "year": (f or {}).get("year"),
                    "poster": (f or {}).get("poster"), "reason": None, "also": None, "basis": None})
        if len(out) == SHOW:
            break
    return out, "scenapse"


# ---------- the Room's shelf, "Take one for a spin" (APP-44): no model ----------
SHELF_MAX = 8                    # fresh films sent for the shelf's four places


def _history(con, viewer_id: int) -> dict:
    """Seen before (history_api): title key -> the years it was brought with (0 = no year)."""
    out: dict = {}
    try:
        for r in con.execute("select tkey, year from history where viewer_id=? and kind='film'", (viewer_id,)):
            out.setdefault(r["tkey"], set()).add(int(r["year"] or 0))
    except Exception:          # no history table yet
        pass
    return out


def _in_history(hist: dict, title: str, year: Optional[int]) -> bool:
    import history_api
    ys = hist.get(history_api.tkey(title or ""))
    if ys is None:
        return False
    return not year or 0 in ys or any(abs(y - int(year)) <= 1 for y in ys)      # a remake under the same name is another film


def shelf(con, viewer_id: int, titles: list, years: list) -> dict:
    """Which of the shelf's films this viewer already has (watched, booked or brought into Seen before), and fresh films
    for their places: the most watched this week (TMDB), out now, less everything the viewer has. Never a model call."""
    seen_n, seen_i, hist = _seen_norms(con, viewer_id), _seen_ids(con, viewer_id), _history(con, viewer_id)

    def has(title, year, tmdb_id=None):
        return (tmdb_id in seen_i) or (A.norm_title(title or "") in seen_n) or _in_history(hist, title, year)

    years = list(years) + [0] * len(titles)
    flags = [bool(has(t, years[i] or None)) for i, t in enumerate(titles)]
    on_shelf = {A.norm_title(t) for t in titles}
    today, out, have = datetime.now(timezone.utc).strftime("%Y-%m-%d"), [], set()
    for page in (1, 2, 3):
        d = _tmdb("trending", "trending/movie/week", {"page": page} if page > 1 else None)
        if not d or not d.get("results"):
            break
        for r in d["results"]:
            n, rel = A.norm_title(r.get("title") or ""), r.get("release_date") or ""
            if r.get("adult") or not n or n in on_shelf or n in have or not (r.get("backdrop_path") or r.get("poster_path")):
                continue
            if not rel or rel > today or has(r.get("title"), _year(r), r["id"]):          # not out yet, or already theirs
                continue
            have.add(n)
            f = _film(r)
            out.append({"tmdb_id": f["tmdb_id"], "ref": f["ref"], "title": f["title"], "year": f["year"], "poster": f["poster"],
                        "wide": (IMG + "w780" + r["backdrop_path"]) if r.get("backdrop_path") else None,
                        "genre": next((GENRES[g] for g in (r.get("genre_ids") or []) if g in GENRES), None)})
            if len(out) == SHELF_MAX:
                break
        if len(out) == SHELF_MAX:
            break
    return {"seen": flags, "films": out, "source": "trending" if out else None}


# ---------- the job ----------

def _key(rack: dict) -> str:
    """Changes with the Rack, and once a week (TMDB's recommendations move)."""
    wk = datetime.now(timezone.utc).strftime("%G-%V")
    import ai_api
    return ai_api._rack_key(rack) + ":" + wk


def _on_suggest(con, job, ok: bool, res: dict) -> None:
    if not ok:
        return
    p = S.jload(job["payload"], {})
    shelf = {int(k): v for k, v in (p.get("shelf") or {}).items()}
    sh = res.get("shown") or {}
    films = []
    for x in sh.get("picks") or []:
        f = shelf.get(int(x.get("id") or 0))
        if not f or not isinstance(x.get("reason"), str) or len(x["reason"]) > 40:
            continue                                     # a reason the code did not write, or too long: not shown
        films.append(dict(f, reason=x["reason"], also=x.get("also"), basis=x.get("basis")))
    v = S.store(con, job["viewer_id"], SLOT, {"key": p.get("key"), "films": films[:SHOW], "why": sh.get("reason"),
                                              "kinds_held": sh.get("kinds_held")},
                work={"refused": res.get("withheld"), "candidates": len(shelf)})
    core.publish(con, job["viewer_id"], "view.updated", slot=SLOT, version=str(v))


def suggest(con, viewer_id: int) -> dict:
    import ai_api
    from ai_runner import RUNNER
    rack, watches = reviewed_rack(con, viewer_id)
    have = len(rack["splices"]) if rack else 0
    out = {"state": None, "have": have, "need": NEED, "source": "rack", "films": []}

    def fallback(state: str, why: Optional[str] = None) -> dict:
        films, src = trending(con, viewer_id)
        return dict(out, state=state, source=src, films=films, **({"why": why} if why else {}))

    if have < NEED:
        return fallback("too_few")
    key = _key(rack)
    cur = S.latest_data(con, viewer_id, SLOT)
    if cur and cur.get("key") == key:
        if cur.get("films"):
            return dict(out, state="ready", films=cur["films"])
        return fallback("no_pattern", cur.get("why"))
    if con.execute("select 1 from ai_jobs where kind='suggest_next' and viewer_id=? and status in ('queued','running')",
                   (viewer_id,)).fetchone():
        return fallback("queued")
    if ai_api._failed_lately(con, "suggest_next", viewer_id):
        return fallback("failed")
    if not ai_api._ai_on() or S.check_cap(con, viewer_id, "suggest_next"):
        return fallback("off")
    ask, shelf = candidates(con, viewer_id, watches)
    con.commit()
    if not ask:
        return fallback("no_pattern", "no films to choose from")
    try:
        S.enqueue(con, "suggest_next", viewer_id, {"fn": "suggest_next", "args": {"rack": rack, "candidates": ask},
                                                   "key": key, "shelf": {str(k): v for k, v in shelf.items()}},
                  once={"viewer_id": viewer_id})
    except S.CapReached:
        con.rollback()
        return fallback("off")
    con.commit()
    RUNNER.kick()
    return fallback("queued")


def register(app) -> None:
    global core
    import app as core_mod
    core = core_mod
    from ai_runner import RUNNER
    RUNNER.handlers["suggest_next"] = _on_suggest

    @app.get("/api/suggest-next")
    def suggest_next(me: core.Me = Depends(core.scoped("ai"))):
        """Three films to watch next, each with one reason the Rack backs up; the most watched this week until it can."""
        core.limit(f"viewer:{me.viewer_id}:suggest", 30, 60)
        with core.db() as con:
            return suggest(con, me.viewer_id)

    @app.get("/api/shelf")
    def room_shelf(t: List[str] = Query(default=[]), y: List[int] = Query(default=[]), me: core.Me = Depends(core.scoped("plans"))):
        """The Room's "Take one for a spin" shelf: which of its films (t, with years y) the viewer already has, and fresh ones."""
        core.limit(f"viewer:{me.viewer_id}:shelf", 30, 60)
        with core.db() as con:
            return shelf(con, me.viewer_id, [str(x)[:160] for x in t[:8]], [int(x) for x in y[:8]])
