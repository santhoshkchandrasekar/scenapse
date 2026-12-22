"""I want to watch: find a film, see where it plays, book a Watch (plan_api.py, Dec 19 2026).

Why: a viewer decides what to watch before they watch it. Booking a Watch gives it a date, a time, a place and, for a
Splice, the friends who have a seat, so the blank cassette is already labelled when the film starts.

  Films     GET  /api/film-search?q=          films by title, each with the places it plays (small list for the dropdown)
            GET  /api/film-places?ref=        one film: every place, by kind, and how many Watches Scenapse holds of it
  Viewers   GET  /api/viewers/search?q=        ViewerNames that start with q (for giving a seat); never a real name
  Plans     POST /api/plans                    book a Watch
            GET  /api/plans                    my booked Watches and the seats I was given, soonest first
            POST /api/plans/{id}               change it (the host)
            POST /api/plans/{id}/cancel        call it off (the host)
            POST /api/plans/{id}/invite        give a seat to a ViewerName (the host of a Splice)
            POST /api/plans/{id}/seats/remove  take a seat back (the host)
            POST /api/plans/{id}/answer        take or turn down a seat, and choose my own reminder (the guest)
            GET  /api/plans/{id}/calendar.ics  the Watch as a calendar entry, with the reminder as its alarm
            POST /api/plans/seen               an alert was read

Rules kept here:
  * Where-to-watch comes from TMDB (its watch provider data is from JustWatch; both are credited on the page). With no
    TMDB_TOKEN the local film notes answer and no place is claimed. Theatres are typed by the viewer: no showtimes feed.
  * A seat by ViewerName goes only to a viewer already on Scenapse. A turned-down seat cannot be offered again.
    A seat can also be taken from the Splice's own code (QR or link, invite_api.py), by a new viewer too.
  * Cassetted and Spliced counts are shown only from SCENAPSE_PLAN_COUNT_MIN Watches up, so a new film never reads "0".
  * A reminder exists only where its viewer asked for one (CPT-10); a Watch can carry up to four. Each is told once:
    in the plan list as `due`, and to a device on its ping as `plan_alerts`. What a device may post follows the
    viewer's switches in Profile, Notifications (notify_api.py): reminders, a seat kept for you, seat answers.
  * No model runs anywhere in this file.
"""
from __future__ import annotations

import json
import os
import re
import threading
import time
import urllib.parse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from typing import Literal, Optional

from fastapi import Depends, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel, Field

import film_finder

core = None

SCHEMA = """
create table if not exists watch_plans(
  id integer primary key,
  viewer_id integer not null,            -- the host
  title text not null,
  year integer,
  film_ref text,
  poster text,
  wide text,                             -- a wide still for the What's next cassette
  runtime_s integer,
  mode text not null default 'single',   -- single | splice
  place_kind text not null default 'streaming',   -- streaming | theatre
  place text not null default '',
  at_ms integer not null,
  tz text not null default '',
  remind_min integer,                    -- minutes before; null = no reminder asked
  created_ms integer not null,
  cancelled_ms integer,
  done_watch integer                     -- the Watch this became, once the film was started
);
create table if not exists plan_seats(
  plan_id integer not null,
  viewer_id integer not null,
  state text not null default 'invited', -- invited | in | out
  remind_min integer,
  invited_ms integer not null,
  answered_ms integer,
  primary key(plan_id, viewer_id)
);
create table if not exists plan_alerts(
  id integer primary key,
  viewer_id integer not null,
  plan_id integer not null,
  kind text not null,                    -- watch_due | watch_due@<minutes> | watch_invite | seat_answer@<guest id>
  created_ms integer not null,
  seen_ms integer,
  unique(viewer_id, plan_id, kind)
);
create table if not exists film_places(
  tmdb_id integer not null,
  region text not null,
  data text not null,
  at_ms integer not null,
  primary key(tmdb_id, region)
);
create index if not exists watch_plans_viewer on watch_plans(viewer_id, at_ms);
create index if not exists plan_seats_viewer on plan_seats(viewer_id);
"""

POSTER_OK = re.compile(r"^(https://image\.tmdb\.org/t/p/w\d{2,4}/[A-Za-z0-9_-]{4,80}\.(jpg|jpeg|png|webp)|/film-art/[a-z0-9-]{1,80}\.(jpg|png|webp))$")
REF_OK = re.compile(r"^(tmdb:\d{1,9}|scn:[a-z0-9-]{1,80})$")
REGION_OK = re.compile(r"^[A-Z]{2}$")
TZ_OK = re.compile(r"^[A-Za-z0-9_+\-/]{1,64}$")
IMG = "https://image.tmdb.org/t/p/"
MAX_GUESTS = 4                    # five seats with the host
MAX_OPEN = 30
MAX_LEAD_MIN = 14 * 24 * 60     # a reminder can be up to 14 days before
MAX_REMINDERS = 4
NEAR_FOR_MS = 30 * 60_000         # an early reminder (not the last one) is worth telling this long
PLACES_KEEP_MS = 24 * 3600_000    # where a film plays changes slowly
DUE_FOR_MS = 30 * 60_000          # a reminder is still worth telling this long after the start
SHOWN_FOR_MS = 4 * 3600_000       # a booked Watch stays in the list this long after its start
LINK_BEFORE_MS, LINK_AFTER_MS = 3 * 3600_000, 6 * 3600_000
COUNT_MIN = int(os.environ.get("SCENAPSE_PLAN_COUNT_MIN", "20"))
_pool = ThreadPoolExecutor(max_workers=4, thread_name_prefix="places")
_lock = threading.Lock()
_found: dict = {}                 # (query, region) -> (time, answer): the same letters typed again cost nothing
# invite_api.py (seat codes, the hub) hangs its part on these, so this file stays about booking
JSON_HOOKS: list = []             # hook(con, plan, viewer_id, out): more for one plan's answer
NEW_HOOKS: list = []              # hook(con, plan, viewer_id, body): a plan was booked
SEAT_HOOKS: list = []             # hook(con, plan, guest_id): a seat was given by ViewerName
UNSEAT_HOOKS: list = []           # hook(con, plan, guest_id): the host took a seat back


# ---------- request bodies ----------

class PlanNew(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    year: Optional[int] = Field(default=None, ge=1880, le=2100)
    film_ref: Optional[str] = Field(default=None, max_length=80)
    poster: Optional[str] = Field(default=None, max_length=200)
    wide: Optional[str] = Field(default=None, max_length=200)
    runtime_s: Optional[int] = Field(default=None, ge=60, le=36000)
    mode: Literal["single", "splice"] = "single"
    place_kind: Literal["streaming", "theatre"] = "streaming"
    place: str = Field(default="", max_length=80)
    at_ms: int
    tz: str = Field(default="", max_length=64)
    remind_min: Optional[int] = None
    remind_mins: Optional[list[int]] = Field(default=None, max_length=12)   # several reminders; wins over remind_min
    invite: list[str] = Field(default_factory=list, max_length=MAX_GUESTS)
    code: Optional[str] = Field(default=None, max_length=12)               # a seat code shown before booking (invite_api)


class PlanEdit(BaseModel):
    mode: Optional[Literal["single", "splice"]] = None
    place_kind: Optional[Literal["streaming", "theatre"]] = None
    place: Optional[str] = Field(default=None, max_length=80)
    at_ms: Optional[int] = None
    tz: Optional[str] = Field(default=None, max_length=64)
    remind_min: Optional[int] = None
    remind_mins: Optional[list[int]] = Field(default=None, max_length=12)
    remind_off: bool = False            # remind_min=None means "leave it"; this turns the reminder off


class Who(BaseModel):
    viewer_name: str = Field(min_length=1, max_length=40)


class Answer(BaseModel):
    going: bool
    remind_min: Optional[int] = None
    remind_mins: Optional[list[int]] = Field(default=None, max_length=12)
    consent: bool = False              # taking a seat in a Splice agrees to share the Reel with it, so the night needs no second step


class SeenPlan(BaseModel):
    plan_id: int
    kind: Optional[Literal["watch_due", "watch_invite", "seat_answer"]] = None


# ---------- films ----------

def _token() -> str:
    return os.environ.get("TMDB_TOKEN", "")


def _region(r: Optional[str]) -> str:
    r = (r or "").upper()
    return r if REGION_OK.match(r) else "US"


def _names(xs) -> list:
    out, seen = [], set()
    for p in sorted(xs or [], key=lambda p: p.get("display_priority", 999)):
        n = (p.get("provider_name") or "").strip()
        if not n or n.lower() in seen:
            continue
        seen.add(n.lower())
        out.append({"name": n[:60], "logo": (IMG + "w92" + p["logo_path"]) if p.get("logo_path") else None})
    return out


def _slim(d: dict, region: str) -> dict:
    """What the page needs from one TMDB film answer: nothing else is kept."""
    wp = ((d.get("watch/providers") or {}).get("results") or {}).get(region) or {}
    rel = d.get("release_date") or ""
    stream = _names((wp.get("flatrate") or []) + (wp.get("free") or []) + (wp.get("ads") or []))
    have = {p["name"].lower() for p in stream}
    rent = [p for p in _names(wp.get("rent")) if p["name"].lower() not in have]
    have |= {p["name"].lower() for p in rent}
    buy = [p for p in _names(wp.get("buy")) if p["name"].lower() not in have]
    return {"ref": f"tmdb:{d['id']}", "title": d.get("title") or "", "year": int(rel[:4]) if rel[:4].isdigit() else None,
            "runtime_s": (d.get("runtime") or 0) * 60 or None,
            "poster": (IMG + "w342" + d["poster_path"]) if d.get("poster_path") else None,
            "wide": (IMG + "w780" + d["backdrop_path"]) if d.get("backdrop_path") else None,
            "released": rel or None, "places": {"stream": stream[:8], "rent": rent[:8], "buy": buy[:8]},
            "link": wp.get("link") if str(wp.get("link") or "").startswith("https://www.themoviedb.org/") else None}


def _in_theatres(released: Optional[str], now_ms: int) -> bool:
    """A hint only (no showtimes feed): the film came out in the last 75 days, or comes out in the next 14."""
    try:
        t = datetime.strptime(released or "", "%Y-%m-%d").replace(tzinfo=timezone.utc).timestamp() * 1000
    except ValueError:
        return False
    return -14 * 86400_000 <= now_ms - t <= 75 * 86400_000


def _film(tmdb_id: int, region: str) -> Optional[dict]:
    """One film with its places, from the kept copy when it is fresh, else from TMDB (one request)."""
    now = core.now_ms()
    with core.db() as con:
        r = con.execute("select data, at_ms from film_places where tmdb_id=? and region=?", (tmdb_id, region)).fetchone()
    if r and now - r["at_ms"] < PLACES_KEEP_MS:
        return json.loads(r["data"])
    try:
        d = film_finder._http(f"https://api.themoviedb.org/3/movie/{tmdb_id}?append_to_response=watch/providers",
                              {"Authorization": "Bearer " + _token()}, timeout=8)
        f = _slim(d, region)
    except Exception:
        return json.loads(r["data"]) if r else None          # an old answer beats none
    with core.db() as con:
        con.execute("insert or replace into film_places(tmdb_id, region, data, at_ms) values(?,?,?,?)",
                    (tmdb_id, region, json.dumps(f), now))
    return f


def _local(q: str) -> list:
    """The film notes that ship with the server: the answer when no TMDB_TOKEN is set. No place is claimed."""
    try:
        films = json.loads(film_finder.CATALOGUE.read_text(encoding="utf-8")).get("films", [])
    except Exception:
        return []
    out = []
    for f in films:
        names = [f.get("title", "")] + list(f.get("aliases") or [])
        if any(q in n.lower() for n in names):
            key = film_finder.slug(f["title"]) + (f"-{f['year']}" if f.get("year") else "")
            out.append({"ref": ("scn:" + key) if REF_OK.match("scn:" + key) else None, "title": f["title"], "year": f.get("year"),
                        "runtime_s": f.get("runtime_s"), "poster": f.get("poster") if POSTER_OK.match(f.get("poster") or "") else None,
                        "wide": None, "released": None, "places": {"stream": [], "rent": [], "buy": []}, "link": None})
    return out[:6]


def _row(f: dict, now: int) -> dict:
    """A film for the dropdown: at most four place tiles, streaming first."""
    p = f["places"]
    tiles = ([dict(x, kind="stream") for x in p["stream"]] + [dict(x, kind="rent") for x in p["rent"]] + [dict(x, kind="buy") for x in p["buy"]])
    return {"ref": f["ref"], "title": f["title"], "year": f["year"], "poster": f["poster"], "wide": f.get("wide"), "runtime_s": f["runtime_s"],
            "places": tiles[:4], "more": max(0, len(tiles) - 4), "in_theatres": _in_theatres(f.get("released"), now)}


def search(q: str, region: str) -> dict:
    q = re.sub(r"\s+", " ", q or "").strip()[:80]
    if len(q) < 2:
        return {"films": [], "source": "none"}
    now = core.now_ms()
    key = (q.lower(), region)
    with _lock:
        hit = _found.get(key)
        if hit and time.time() - hit[0] < 600:
            return hit[1]
    if not _token():
        out = {"films": [_row(f, now) for f in _local(q.lower())], "source": "local"}
    else:
        try:
            res = film_finder._http("https://api.themoviedb.org/3/search/movie?" + urllib.parse.urlencode({"query": q, "include_adult": "false"}),
                                    {"Authorization": "Bearer " + _token()}, timeout=8).get("results", [])
        except Exception:
            raise HTTPException(502, "The film list could not be reached. Try again.")
        res = sorted(res, key=lambda r: -(r.get("popularity") or 0))[:5] if len(res) > 5 else res
        films = [f for f in _pool.map(lambda r: _film(int(r["id"]), region), res) if f and f.get("title")]
        out = {"films": [_row(f, now) for f in films], "source": "tmdb", "credit": "JustWatch"}
    with _lock:
        if len(_found) > 2000:
            _found.clear()
        _found[key] = (time.time(), out)
    return out


def _counts(con, ref: Optional[str], title: str) -> Optional[dict]:
    """How many Watches and Splices Scenapse holds of this film, or None while there are too few to mean anything."""
    cols = {r[1] for r in con.execute("pragma table_info(watches)")}
    spl = ", count(distinct splice_id)" if "splice_id" in cols else ", 0"
    r = con.execute(f"select count(*){spl} from watches where ended_ms is not null and (film_ref=? or lower(title)=lower(?))",
                    (ref or "", title)).fetchone()
    if r[0] < COUNT_MIN:
        return None
    return {"cassetted": r[0], "spliced": r[1]}


# ---------- plans ----------

def _letter(vn: str) -> str:
    return (vn or "?")[:1].upper()


def _viewer(con, viewer_id: int):
    return con.execute("select id, watcher_name, notify from viewers where id=?", (viewer_id,)).fetchone()


def _find_viewer(con, viewer_name: str):
    vn = viewer_name.strip().lstrip("@")
    if not core.WATCHER_RE.match(vn):
        return None
    cols = {r[1] for r in con.execute("pragma table_info(viewers)")}
    gone = " and erased_ms is null" if "erased_ms" in cols else ""
    return con.execute(f"select id, watcher_name from viewers where watcher_name=?{gone}", (vn,)).fetchone()


def _remind(v: Optional[int]) -> Optional[int]:
    if v is None:
        return None
    if isinstance(v, bool) or v < 0 or v > MAX_LEAD_MIN:
        raise HTTPException(422, "A reminder can be up to 14 days before.")
    return v


def _reminds(one: Optional[int], many: Optional[list]) -> tuple:
    """(remind_min, remind_more) to store. remind_min is the reminder nearest the start, which older pages and the
    calendar alarm read; remind_more is every reminder as JSON, farthest first. No reminder: (None, None)."""
    if many is None:
        v = _remind(one)
        return v, (json.dumps([v]) if v is not None else None)
    got = sorted({_remind(x) for x in many}, reverse=True)
    if len(got) > MAX_REMINDERS:
        raise HTTPException(422, f"Keep up to {MAX_REMINDERS} reminders for one Watch.")
    return (got[-1], json.dumps(got)) if got else (None, None)


def _leads(row) -> list:
    """Every reminder on a plan or seat row, minutes before, farthest first."""
    if row is None or row["remind_min"] is None:
        return []
    try:
        more = json.loads(row["remind_more"]) if row["remind_more"] else None
    except Exception:
        more = None
    if isinstance(more, list) and more and all(isinstance(x, int) and not isinstance(x, bool) for x in more):
        return sorted(set(more), reverse=True)
    return [row["remind_min"]]


def _due_leads(at_ms: int, leads: list, now: int) -> list:
    """Which reminders are worth telling now: the last one until half an hour past the start, an earlier one for half
    an hour from its own time."""
    out = []
    for i, m in enumerate(leads):
        t = at_ms - m * 60_000
        end = at_ms + DUE_FOR_MS if i == len(leads) - 1 else min(t + NEAR_FOR_MS, at_ms + DUE_FOR_MS)
        if t <= now < end:
            out.append(m)
    return out


def _when(at_ms: int) -> int:
    now = core.now_ms()
    if at_ms < now - 5 * 60_000:
        raise HTTPException(422, "That time has passed. Pick a later one.")
    if at_ms > now + 366 * 86400_000:
        raise HTTPException(422, "Pick a date within a year.")
    return int(at_ms)


def _place(kind: str, place: str) -> str:
    place = re.sub(r"[\x00-\x1f\x7f]", " ", place or "").strip()[:80]
    if kind == "theatre" and not place:
        raise HTTPException(422, "Name the theatre.")
    return place


def google_link(p, origin: str = "") -> str:
    """The same Watch as a Google Calendar link: for phones where a calendar file cannot be opened."""
    start = datetime.fromtimestamp(p["at_ms"] / 1000, tz=timezone.utc)
    end = datetime.fromtimestamp((p["at_ms"] + (p["runtime_s"] or 7200) * 1000) / 1000, tz=timezone.utc)
    f = "%Y%m%dT%H%M%SZ"
    q = {"action": "TEMPLATE", "text": "Watch: " + p["title"], "dates": start.strftime(f) + "/" + end.strftime(f),
         "details": ("Splice" if p["mode"] == "splice" else "Single") + " Watch, booked on Scenapse." + (" " + origin if origin else ""),
         "location": p["place"] or ""}
    return "https://calendar.google.com/calendar/render?" + urllib.parse.urlencode(q)


def _ics_text(s: str) -> str:
    return re.sub(r"[\x00-\x1f\x7f]", " ", s or "").replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,")


def ics(p, leads) -> str:
    leads = [] if leads is None else ([leads] if isinstance(leads, int) else list(leads))
    f = "%Y%m%dT%H%M%SZ"
    start = datetime.fromtimestamp(p["at_ms"] / 1000, tz=timezone.utc)
    end = datetime.fromtimestamp((p["at_ms"] + (p["runtime_s"] or 7200) * 1000) / 1000, tz=timezone.utc)
    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Scenapse//Watch//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
             "BEGIN:VEVENT", f"UID:watch-{p['id']}@scenapse", "DTSTAMP:" + datetime.now(timezone.utc).strftime(f),
             "DTSTART:" + start.strftime(f), "DTEND:" + end.strftime(f), "SUMMARY:" + _ics_text("Watch: " + p["title"]),
             "DESCRIPTION:" + _ics_text(("Splice" if p["mode"] == "splice" else "Single") + " Watch, booked on Scenapse.")]
    if p["place"]:
        lines.append("LOCATION:" + _ics_text(p["place"]))
    for m in leads:
        lines += ["BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + _ics_text("Watch: " + p["title"]), f"TRIGGER:-PT{int(m)}M", "END:VALARM"]
    lines += ["END:VEVENT", "END:VCALENDAR"]
    out = []
    for ln in lines:                                   # calendar files fold long lines at 75 bytes
        b = ln.encode("utf-8")
        while len(b) > 73:
            cut = 73
            while cut > 0 and (b[cut] & 0xC0) == 0x80:
                cut -= 1
            out.append(b[:cut].decode("utf-8"))
            b = b" " + b[cut:]
        out.append(b.decode("utf-8"))
    return "\r\n".join(out) + "\r\n"


def _json(con, p, viewer_id: int) -> dict:
    host = _viewer(con, p["viewer_id"])
    mine = p["viewer_id"] == viewer_id
    seats, my_state, my_remind, my_leads = [], "host" if mine else None, p["remind_min"] if mine else None, _leads(p) if mine else []
    for s in con.execute("select s.*, v.watcher_name from plan_seats s join viewers v on v.id=s.viewer_id where s.plan_id=? order by s.invited_ms, s.viewer_id",
                         (p["id"],)):
        me = s["viewer_id"] == viewer_id
        if me:
            my_state, my_remind, my_leads = s["state"], s["remind_min"], _leads(s)
        if mine or me or s["state"] == "in":          # a guest sees who is coming, not who was asked or said no
            seats.append({"viewer_name": s["watcher_name"], "letter": _letter(s["watcher_name"]), "state": s["state"], "me": me,
                          "via": (s["via"] if "via" in s.keys() else None) or "name"})
    now = core.now_ms()
    due = my_state in ("host", "in") and bool(_due_leads(p["at_ms"], my_leads, now))
    out = {"id": p["id"], "title": p["title"], "year": p["year"], "film_ref": p["film_ref"], "poster": p["poster"], "wide": p["wide"], "runtime_s": p["runtime_s"],
            "mode": p["mode"], "place_kind": p["place_kind"], "place": p["place"], "at_ms": p["at_ms"], "tz": p["tz"],
            "remind_min": my_remind, "remind_mins": my_leads, "my_state": my_state, "due": bool(due),
            "host": {"viewer_name": host["watcher_name"] if host else "", "letter": _letter(host["watcher_name"] if host else ""), "me": mine},
            "seats": seats, "seat_count": 1 + sum(1 for s in seats if s["state"] == "in") if not mine else 1 + sum(1 for s in seats if s["state"] != "out"),
            "calendar": {"google": google_link(p), "ics": f"/api/plans/{p['id']}/calendar.ics"}}
    for hook in JSON_HOOKS:
        hook(con, p, viewer_id, out)
    return out


def _open_plans(con, viewer_id: int) -> list:
    """Booked Watches this viewer hosts or holds a seat in (asked or accepted), still ahead or just started."""
    floor = core.now_ms() - SHOWN_FOR_MS
    rows = con.execute(
        "select p.* from watch_plans p where p.cancelled_ms is null and p.done_watch is null and p.at_ms>=? and "
        "(p.viewer_id=? or exists(select 1 from plan_seats s where s.plan_id=p.id and s.viewer_id=? and s.state in ('invited','in'))) "
        "order by p.at_ms, p.id", (floor, viewer_id, viewer_id)).fetchall()
    return rows


def _tick(con, viewer_id: int) -> None:
    """Housekeeping done when the viewer looks: link a booked Watch to the Watch it became, and note reminders that
    are due (once each). Nothing here runs on a timer, so an unopened Scenapse costs nothing."""
    now = core.now_ms()
    for p in con.execute("select * from watch_plans where viewer_id=? and cancelled_ms is null and done_watch is null and at_ms between ? and ?",
                         (viewer_id, now - LINK_AFTER_MS, now + LINK_BEFORE_MS)).fetchall():
        w = con.execute("select id from watches where viewer_id=? and started_ms between ? and ? and (lower(title)=lower(?) or (film_ref is not null and film_ref=?)) "
                        "order by started_ms limit 1", (viewer_id, p["at_ms"] - LINK_BEFORE_MS, p["at_ms"] + LINK_AFTER_MS, p["title"], p["film_ref"] or "")).fetchone()
        if w:
            con.execute("update watch_plans set done_watch=? where id=?", (w["id"], p["id"]))
    for p in _open_plans(con, viewer_id):
        if p["viewer_id"] == viewer_id:
            leads = _leads(p)
        else:
            s = con.execute("select state, remind_min, remind_more from plan_seats where plan_id=? and viewer_id=?", (p["id"], viewer_id)).fetchone()
            leads = _leads(s) if s and s["state"] == "in" else []
        for m in _due_leads(p["at_ms"], leads, now):                 # the last reminder keeps the plain kind older apps know
            kind = "watch_due" if m == leads[-1] else f"watch_due@{m}"
            con.execute("insert or ignore into plan_alerts(viewer_id, plan_id, kind, created_ms) values(?,?,?,?)", (viewer_id, p["id"], kind, now))


def plan_for_watch(con, viewer_id: int, w, hint: Optional[int] = None):
    """The booked Splice a Watch belongs to, for the host: the one WIRE up was pressed on (hint), the one already
    linked, or the host's booked Splice of the same film around now. None when the Watch was never booked."""
    ok = "viewer_id=? and cancelled_ms is null and mode='splice'"
    if hint:
        p = con.execute(f"select * from watch_plans where id=? and {ok}", (hint, viewer_id)).fetchone()
        if p:
            return p
    p = con.execute(f"select * from watch_plans where done_watch=? and {ok}", (w["id"], viewer_id)).fetchone()
    if p:
        return p
    t = w["started_ms"] or core.now_ms()
    return con.execute(f"select * from watch_plans where {ok} and done_watch is null and at_ms between ? and ? and "
                       "(lower(title)=lower(?) or (film_ref is not null and film_ref=?)) order by abs(at_ms-?) limit 1",
                       (viewer_id, t - LINK_AFTER_MS, t + LINK_BEFORE_MS, w["title"], w["film_ref"] or "", t)).fetchone()


def seated(con, plan_id: int) -> list:
    """Viewers who took a seat and agreed to share with the Splice: they are let in on the night without a code."""
    return [r["viewer_id"] for r in con.execute("select viewer_id from plan_seats where plan_id=? and state='in' and consent_ms is not null", (plan_id,))]


def _choices(con, viewer_id: int) -> dict:
    try:
        import notify_api
        return notify_api.prefs(con, viewer_id)
    except Exception:
        return {"remind": True, "seat": True, "seat_answer": False}


def alerts_for(con, viewer_id: int, invites: bool = True, reminders: bool = True, answers: bool = True) -> list:
    out = []
    for a in con.execute("select a.id, a.kind, a.plan_id, a.created_ms, p.title, p.at_ms, p.place from plan_alerts a join watch_plans p on p.id=a.plan_id "
                         "where a.viewer_id=? and a.seen_ms is null and p.cancelled_ms is null and a.created_ms>=? order by a.id desc limit 20",
                         (viewer_id, core.now_ms() - 12 * 3600_000)):
        kind, _, tail = a["kind"].partition("@")
        if (kind == "watch_invite" and not invites) or (kind == "watch_due" and not reminders) or (kind == "seat_answer" and not answers):
            continue
        row = {"id": "p" + str(a["id"]), "kind": kind, "plan_id": a["plan_id"], "title": a["title"], "at_ms": a["at_ms"], "place": a["place"]}
        if kind == "watch_due":
            row["lead_min"] = int(tail) if tail.isdigit() else max(0, round((a["at_ms"] - a["created_ms"]) / 60_000))
        if kind == "seat_answer":
            who = con.execute("select v.watcher_name, s.state from plan_seats s join viewers v on v.id=s.viewer_id where s.plan_id=? and s.viewer_id=?",
                              (a["plan_id"], int(tail) if tail.isdigit() else -1)).fetchone()
            if not who or who["state"] not in ("in", "out"):
                continue
            row["viewer_name"], row["going"] = who["watcher_name"], who["state"] == "in"
        out.append(row)
    return out


def _ping(con, me, out: dict) -> None:
    """What a device may post as a notification: each kind only while its switch is on (notify_api). The page itself
    still shows a booked Watch, a seat and an answer whatever the switches say."""
    _tick(con, me.viewer_id)
    c = _choices(con, me.viewer_id)
    out["plan_alerts"] = alerts_for(con, me.viewer_id, invites=bool(c["seat"]), reminders=bool(c["remind"]), answers=bool(c["seat_answer"]))


def _mine(con, plan_id: int, viewer_id: int):
    p = con.execute("select * from watch_plans where id=?", (plan_id,)).fetchone()
    if not p or p["viewer_id"] != viewer_id:
        raise HTTPException(404, "No such booked Watch.")
    if p["cancelled_ms"] is not None:
        raise HTTPException(409, "This Watch was called off.")
    return p


def _give_seat(con, p, host_id: int, viewer_name: str) -> None:
    if p["mode"] != "splice":
        raise HTTPException(409, "Seats are for a Splice.")
    v = _find_viewer(con, viewer_name)
    if not v or v["id"] == host_id:
        raise HTTPException(404, "No viewer by that name.")
    had = con.execute("select state from plan_seats where plan_id=? and viewer_id=?", (p["id"], v["id"])).fetchone()
    if had:
        if had["state"] == "out":
            raise HTTPException(404, "No viewer by that name.")       # a seat turned down is not offered again; say no more than that
        return
    if con.execute("select count(*) from plan_seats where plan_id=? and state!='out'", (p["id"],)).fetchone()[0] >= MAX_GUESTS:
        raise HTTPException(409, "Every seat is taken.")
    core.limit(f"viewer:{host_id}:seats", 30, 86400)
    now = core.now_ms()
    con.execute("insert into plan_seats(plan_id, viewer_id, state, invited_ms) values(?,?, 'invited', ?)", (p["id"], v["id"], now))
    con.execute("insert or ignore into plan_alerts(viewer_id, plan_id, kind, created_ms) values(?,?,?,?)", (v["id"], p["id"], "watch_invite", now))
    for hook in SEAT_HOOKS:
        hook(con, p, v["id"])


def register(app) -> None:
    global core
    import app as core_mod
    core = core_mod
    with core.db() as con:
        con.executescript(SCHEMA)
        for table in ("watch_plans", "plan_seats"):          # several reminders per Watch (Dec 19 2026)
            if "remind_more" not in {r["name"] for r in con.execute(f"pragma table_info({table})")}:
                con.execute(f"alter table {table} add column remind_more text")
        have = {r["name"] for r in con.execute("pragma table_info(plan_seats)")}
        for col, kind in (("via", "text"), ("consent_ms", "integer"), ("mailed_ms", "integer")):   # seat codes (Dec 22 2026, APP-30)
            if col not in have:
                con.execute(f"alter table plan_seats add column {col} {kind}")
    if _ping not in core.PING_HOOKS:
        core.PING_HOOKS.append(_ping)

    @app.get("/api/film-search")
    def films_search(q: str = "", region: str = "", me: core.Me = Depends(core.scoped("plans"))):
        core.limit(f"viewer:{me.viewer_id}:filmsearch", 90, 60)
        return search(q, _region(region))

    @app.get("/api/film-places")
    def film_places(ref: str, region: str = "", title: str = "", me: core.Me = Depends(core.scoped("plans"))):
        if not REF_OK.match(ref or ""):
            raise HTTPException(422, "Not a film.")
        core.limit(f"viewer:{me.viewer_id}:filmplaces", 90, 60)
        f = None
        if ref.startswith("tmdb:") and _token():
            f = _film(int(ref[5:]), _region(region))
        if not f:
            hit = [x for x in _local(title.lower())] if title.strip() else []
            f = next((x for x in hit if x["ref"] == ref), None)
        if not f:
            raise HTTPException(404, "That film could not be found.")
        with core.db() as con:
            counts = _counts(con, f["ref"], f["title"])
        return {**f, "in_theatres": _in_theatres(f.get("released"), core.now_ms()), "counts": counts,
                "credit": "JustWatch" if ref.startswith("tmdb:") else None}

    @app.get("/api/viewers/search")
    def viewers_search(q: str = "", me: core.Me = Depends(core.scoped("plans"))):
        q = q.strip().lstrip("@")
        if len(q) < 2 or not re.match(r"^[A-Za-z0-9_.]{2,20}$", q):
            return {"viewers": []}
        core.limit(f"viewer:{me.viewer_id}:viewersearch", 40, 300)
        like = q.replace("\\", "\\\\").replace("_", "\\_").replace("%", "\\%") + "%"
        with core.db() as con:
            cols = {r[1] for r in con.execute("pragma table_info(viewers)")}
            gone = " and erased_ms is null" if "erased_ms" in cols else ""
            rows = con.execute(f"select watcher_name from viewers where watcher_name like ? escape '\\' and id!=?{gone} order by length(watcher_name), watcher_name limit 6",
                               (like, me.viewer_id)).fetchall()
        return {"viewers": [{"viewer_name": r["watcher_name"], "letter": _letter(r["watcher_name"])} for r in rows]}

    @app.post("/api/plans")
    def plan_new(b: PlanNew, me: core.Me = Depends(core.scoped("plans"))):
        core.limit(f"viewer:{me.viewer_id}:plans", 40, 3600)
        title = re.sub(r"\s+", " ", b.title).strip()
        if not title:
            raise HTTPException(422, "Name the film.")
        ref = b.film_ref if b.film_ref and REF_OK.match(b.film_ref) else None
        poster = b.poster if b.poster and POSTER_OK.match(b.poster) else None
        wide = b.wide if b.wide and POSTER_OK.match(b.wide) else None
        tz = b.tz if TZ_OK.match(b.tz or "") else ""
        with core.db() as con:
            if con.execute("select count(*) from watch_plans where viewer_id=? and cancelled_ms is null and done_watch is null and at_ms>=?",
                           (me.viewer_id, core.now_ms() - SHOWN_FOR_MS)).fetchone()[0] >= MAX_OPEN:
                raise HTTPException(409, "You have a lot booked. Call one off first.")
            if con.execute("select 1 from watch_plans where viewer_id=? and cancelled_ms is null and done_watch is null and at_ms=? and "
                           "(lower(title)=lower(?) or (film_ref is not null and film_ref=?))", (me.viewer_id, int(b.at_ms), title, ref or "")).fetchone():
                raise HTTPException(409, "You already booked this film for that time.")
            cur = con.execute(
                "insert into watch_plans(viewer_id, title, year, film_ref, poster, wide, runtime_s, mode, place_kind, place, at_ms, tz, remind_min, remind_more, created_ms) "
                "values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (me.viewer_id, title, b.year, ref, poster, wide, b.runtime_s, b.mode, b.place_kind, _place(b.place_kind, b.place), _when(b.at_ms), tz,
                 *_reminds(b.remind_min, b.remind_mins), core.now_ms()))
            p = con.execute("select * from watch_plans where id=?", (cur.lastrowid,)).fetchone()
            for hook in NEW_HOOKS:
                hook(con, p, me.viewer_id, b)
            missed = []
            for vn in b.invite:
                try:
                    _give_seat(con, p, me.viewer_id, vn)
                except HTTPException as e:
                    if e.status_code == 429:
                        raise
                    missed.append(vn)
            return {"plan": _json(con, p, me.viewer_id), "missed": missed}

    @app.get("/api/plans")
    def plans(me: core.Me = Depends(core.scoped("plans"))):
        with core.db() as con:
            _tick(con, me.viewer_id)
            con.execute("delete from plan_seats where plan_id not in (select id from watch_plans)")     # a host who left Scenapse
            return {"plans": [_json(con, p, me.viewer_id) for p in _open_plans(con, me.viewer_id)],
                    "alerts": alerts_for(con, me.viewer_id), "now_ms": core.now_ms()}

    @app.post("/api/plans/seen")
    def plan_seen(b: SeenPlan, me: core.Me = Depends(core.scoped("plans"))):
        with core.db() as con:
            q, args = "update plan_alerts set seen_ms=? where viewer_id=? and plan_id=? and seen_ms is null", [core.now_ms(), me.viewer_id, b.plan_id]
            if b.kind:
                q += " and (kind=? or kind like ?)"
                args += [b.kind, b.kind + "@%"]
            con.execute(q, args)
            return {"ok": True, "alerts": alerts_for(con, me.viewer_id)}

    @app.post("/api/plans/{plan_id}")
    def plan_edit(plan_id: int, b: PlanEdit, me: core.Me = Depends(core.scoped("plans"))):
        with core.db() as con:
            p = _mine(con, plan_id, me.viewer_id)
            kind = b.place_kind or p["place_kind"]
            place = _place(kind, b.place if b.place is not None else p["place"])
            at = _when(b.at_ms) if b.at_ms is not None else p["at_ms"]
            if b.remind_off:
                remind, more = None, None
            elif b.remind_mins is not None or b.remind_min is not None:
                remind, more = _reminds(b.remind_min, b.remind_mins)
            else:
                remind, more = p["remind_min"], p["remind_more"]
            mode = b.mode or p["mode"]
            tz = b.tz if b.tz is not None and TZ_OK.match(b.tz) else p["tz"]
            con.execute("update watch_plans set mode=?, place_kind=?, place=?, at_ms=?, tz=?, remind_min=?, remind_more=? where id=?", (mode, kind, place, at, tz, remind, more, plan_id))
            if mode == "single":
                con.execute("delete from plan_seats where plan_id=?", (plan_id,))
                con.execute("delete from plan_alerts where plan_id=? and kind='watch_invite'", (plan_id,))
            if at != p["at_ms"] or more != p["remind_more"]:      # a moved Watch, or new reminder times: told afresh
                con.execute("delete from plan_alerts where plan_id=? and kind like 'watch_due%'", (plan_id,))
            return {"plan": _json(con, con.execute("select * from watch_plans where id=?", (plan_id,)).fetchone(), me.viewer_id)}

    @app.post("/api/plans/{plan_id}/cancel")
    def plan_cancel(plan_id: int, me: core.Me = Depends(core.scoped("plans"))):
        with core.db() as con:
            _mine(con, plan_id, me.viewer_id)
            con.execute("update watch_plans set cancelled_ms=? where id=?", (core.now_ms(), plan_id))
            con.execute("delete from plan_alerts where plan_id=?", (plan_id,))
            return {"ok": True}

    @app.post("/api/plans/{plan_id}/invite")
    def plan_invite(plan_id: int, b: Who, me: core.Me = Depends(core.scoped("plans"))):
        with core.db() as con:
            p = _mine(con, plan_id, me.viewer_id)
            _give_seat(con, p, me.viewer_id, b.viewer_name)
            return {"plan": _json(con, p, me.viewer_id)}

    @app.post("/api/plans/{plan_id}/seats/remove")
    def plan_unseat(plan_id: int, b: Who, me: core.Me = Depends(core.scoped("plans"))):
        with core.db() as con:
            p = _mine(con, plan_id, me.viewer_id)
            v = _find_viewer(con, b.viewer_name)
            if v:
                had = con.execute("delete from plan_seats where plan_id=? and viewer_id=? and state!='out'", (plan_id, v["id"])).rowcount
                con.execute("delete from plan_alerts where plan_id=? and viewer_id=?", (plan_id, v["id"]))
                con.execute("delete from plan_alerts where plan_id=? and viewer_id=? and kind=?", (plan_id, me.viewer_id, f"seat_answer@{v['id']}"))
                if had:
                    for hook in UNSEAT_HOOKS:
                        hook(con, p, v["id"])
            return {"plan": _json(con, p, me.viewer_id)}

    @app.post("/api/plans/{plan_id}/answer")
    def plan_answer(plan_id: int, b: Answer, me: core.Me = Depends(core.scoped("plans"))):
        with core.db() as con:
            p = con.execute("select * from watch_plans where id=? and cancelled_ms is null", (plan_id,)).fetchone()
            s = con.execute("select * from plan_seats where plan_id=? and viewer_id=?", (plan_id, me.viewer_id)).fetchone() if p else None
            if not s:
                raise HTTPException(404, "No such booked Watch.")
            remind, more = _reminds(b.remind_min, b.remind_mins) if b.going else (None, None)
            con.execute("update plan_seats set state=?, remind_min=?, remind_more=?, answered_ms=? where plan_id=? and viewer_id=?",
                        ("in" if b.going else "out", remind, more, core.now_ms(), plan_id, me.viewer_id))
            con.execute("update plan_seats set consent_ms=? where plan_id=? and viewer_id=?",
                        (core.now_ms() if b.going and b.consent and p["mode"] == "splice" else None, plan_id, me.viewer_id))
            con.execute("delete from plan_alerts where plan_id=? and viewer_id=? and kind=?", (plan_id, p["viewer_id"], f"seat_answer@{me.viewer_id}"))
            con.execute("insert or ignore into plan_alerts(viewer_id, plan_id, kind, created_ms) values(?,?,?,?)",
                        (p["viewer_id"], plan_id, f"seat_answer@{me.viewer_id}", core.now_ms()))     # the host hears it once
            con.execute("update plan_alerts set seen_ms=? where plan_id=? and viewer_id=? and kind='watch_invite' and seen_ms is null",
                        (core.now_ms(), plan_id, me.viewer_id))
            if not b.going:
                con.execute("delete from plan_alerts where plan_id=? and viewer_id=? and kind like 'watch_due%'", (plan_id, me.viewer_id))
            return {"ok": True, "plan": _json(con, p, me.viewer_id) if b.going else None}

    @app.get("/api/plans/{plan_id}/calendar.ics")
    def plan_calendar(plan_id: int, me: core.Me = Depends(core.scoped("plans"))):
        with core.db() as con:
            p = con.execute("select * from watch_plans where id=? and cancelled_ms is null", (plan_id,)).fetchone()
            s = con.execute("select state, remind_min, remind_more from plan_seats where plan_id=? and viewer_id=?", (plan_id, me.viewer_id)).fetchone() if p else None
            if not p or not (p["viewer_id"] == me.viewer_id or (s and s["state"] in ("invited", "in"))):
                raise HTTPException(404, "No such booked Watch.")
            leads = _leads(p) if p["viewer_id"] == me.viewer_id else _leads(s)
        return Response(ics(p, leads), media_type="text/calendar; charset=utf-8",
                        headers={"Content-Disposition": f'attachment; filename="scenapse-watch-{plan_id}.ics"', "Cache-Control": "no-store"})
