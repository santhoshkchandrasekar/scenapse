"""Routes the browser extension needs (added Dec 6 2026, "Build the Scenapse browser extension").

  * Sign-in handoff: the extension never asks for a password. It opens /connect on the site, the
    viewer signs in or creates an account there, and the page hands the extension a one-time code
    (60 s, single use) that the extension trades for its own device token.
  * Rack previews: title, poster, date and status of each cassette. No Unspoken or Spoken data:
    the extension is the device most exposed to hostile pages, so it can never read a review.
  * Film finder: resolve the film from the page and fetch what the AI needs (catalogue match,
    subtitle file, screenplay, trivia) while the viewer is asked to hold the film. See film_finder.py.
  * Viewing signals: tab switches, volume, fullscreen, leaving and coming back, breaks. These sit
    next to the film clock (events) without changing it.
  * Pre-watch answers: trivia and questions the viewer answered while the film info loaded.
"""
from __future__ import annotations

import json
import secrets
import time
from pathlib import Path
from typing import Literal, Optional

from fastapi import Depends, HTTPException, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

import app as core
import film_finder

HERE = Path(__file__).resolve().parent
CONNECT_PAGE = HERE / "pages" / "connect.html"
CONNECT_FONTS = {"bagnard-sans.woff2", "isans.woff2", "urbanist.woff2"}
CODE_TTL_MS = 60_000

SCHEMA = """
create table if not exists ext_codes(
  code_hash text primary key,
  viewer_id integer not null,
  created_ms integer not null,
  used integer not null default 0
);
create table if not exists signals(
  id integer primary key,
  watch_id integer not null,
  kind text not null,
  wall_ms integer not null,
  media_s real,
  value real,
  length_ms integer,
  device text not null
);
create table if not exists prewatch(
  id integer primary key,
  watch_id integer not null,
  kind text not null,
  prompt text not null,
  answer text,
  wall_ms integer not null
);
create table if not exists captions(
  id integer primary key,
  watch_id integer not null,
  media_s real not null,
  text text not null
);
create unique index if not exists captions_once on captions(watch_id, media_s, text);
"""

SIGNAL_KINDS = (
    "tab_hidden", "tab_visible",        # the viewer switched to another tab, or came back
    "window_blur", "window_focus",      # another app took focus (the film may still be on screen)
    "volume", "muted", "unmuted",       # value = player volume 0..1
    "volume_low", "volume_high",        # crossed 0.15 or 0.9 and stayed there 5 s
    "fullscreen_on", "fullscreen_off",
    "leave", "return",                  # tab closed or navigated away; came back to the same film
    "wire_pause", "wire_resume",        # the viewer paused WIREing (the film may keep playing): no reading counts
    "break",                            # a pause of 2 minutes or more, sent on resume (length_ms)
    "rate",                             # playback speed changed (value)
    "ad_start", "ad_end",               # an ad played inside the film (YouTube)
    "not_film",                         # the viewer said this video is not a film
)


class Claim(BaseModel):
    code: str = Field(min_length=10, max_length=80)
    label: str = Field(default="", max_length=80)
    install: str = Field(default="", max_length=64)   # this extension's own id: signing in again replaces its old sign-in


class Signal(BaseModel):
    kind: Literal[SIGNAL_KINDS]  # type: ignore[valid-type]
    wall_ms: int
    media_s: Optional[float] = None
    value: Optional[float] = None
    length_ms: Optional[int] = Field(default=None, ge=0, le=24 * 3600 * 1000)
    seq: Optional[int] = Field(default=None, ge=1)


class Clock(BaseModel):
    offset_ms: int = Field(default=0, ge=-7 * 86400 * 1000, le=7 * 86400 * 1000)
    rtt_ms: Optional[int] = Field(default=None, ge=0, le=60000)


class Signals(BaseModel):
    items: list[Signal] = Field(max_length=500)
    clock: Optional[Clock] = None


class PreItem(BaseModel):
    kind: Literal["trivia", "question", "leader"]
    prompt: str = Field(min_length=1, max_length=400)
    answer: Optional[str] = Field(default=None, max_length=400)
    wall_ms: int


class PreItems(BaseModel):
    items: list[PreItem] = Field(max_length=40)


class Caption(BaseModel):
    media_s: float = Field(ge=0, le=48 * 3600)
    text: str = Field(min_length=1, max_length=300)


class Captions(BaseModel):
    items: list[Caption] = Field(max_length=200)


class Retitle(BaseModel):
    title: str = Field(min_length=1, max_length=300)
    film_ref: Optional[str] = Field(default=None, max_length=80)
    service: str = Field(default="", max_length=60)
    service_id: str = Field(default="", max_length=80)


class Resolve(BaseModel):
    title: str = Field(min_length=1, max_length=300)
    service: str = Field(default="", max_length=60)
    service_id: str = Field(default="", max_length=80)
    url: str = Field(default="", max_length=2000)
    duration_s: Optional[float] = None


def _init():
    with core.db() as con:
        con.executescript(SCHEMA)
        # v0.3: idempotent signals (device + per-device seq) and the device's clock offset beside them
        cols = {r["name"] for r in con.execute("pragma table_info(signals)")}
        for c, t in (("seq", "integer"), ("offset_ms", "integer"), ("rtt_ms", "integer")):
            if c not in cols:
                con.execute(f"alter table signals add column {c} {t}")
        con.execute("create unique index if not exists signals_once on signals(watch_id, device, seq) where seq is not null")


CONTEXT_V = 1
BREAK_MS = 120_000


def _pos_at(events: list[dict], wall_ms: int) -> Optional[float]:
    """The film second at a wall moment, running or not (a paused film sits where it stopped)."""
    run, anchor, rate = False, None, 1.0
    for e in events:
        if e["wall_ms"] > wall_ms:
            break
        if e.get("rate"):
            rate = e["rate"]
        if e.get("media_s") is not None:
            anchor = (e["wall_ms"], e["media_s"])
        if e["kind"] in core.RUNNING:
            run = True
        elif e["kind"] in core.STOPPED:
            run = False
    if anchor is None:
        return None
    return round(anchor[1] + ((wall_ms - anchor[0]) / 1000 * rate if run else 0), 2)


def _union(spans: list) -> list:
    """Sorted, merged, half-open [from_s, to_s) ranges; empty ones dropped."""
    out = []
    for a, b in sorted((round(a, 2), round(b, 2)) for a, b in spans if a is not None and b is not None and b > a):
        if out and a <= out[-1][1]:
            out[-1][1] = max(out[-1][1], b)
        else:
            out.append([a, b])
    return out


def _minus(spans: list, cuts: list) -> list:
    out = []
    for a, b in spans:
        pieces = [[a, b]]
        for c, d in cuts:
            nxt = []
            for x, y in pieces:
                if d <= x or c >= y:
                    nxt.append([x, y])
                    continue
                if c > x:
                    nxt.append([x, c])
                if d < y:
                    nxt.append([d, y])
            pieces = nxt
        out += pieces
    return _union(out)


def _seen(events: list[dict], tail) -> list:
    """Film ranges actually played, from play/pause/stall/end and seeks (seek carries from_s)."""
    spans, run, cur, last = [], False, None, None
    for e in events:
        k, m = e["kind"], e.get("media_s")
        if k == "seek":
            if run and cur is not None:
                spans.append((cur, e.get("from_s") if e.get("from_s") is not None else last))
            cur = m
        elif k in core.RUNNING:
            if not run:
                run, cur = True, m
        elif k in core.STOPPED:
            if run and cur is not None:
                spans.append((cur, m if m is not None else last))
            run = False
        if m is not None:
            last = m
    if run and cur is not None and (tail if tail is not None else last) is not None:
        spans.append((cur, tail if tail is not None else last))     # still running: up to the latest moment we know of
    return _union(spans)


FROZEN_MIN_MS = 10_000


def _frozen(events: list[dict], sig: list[dict]) -> list:
    """Stretches where the player said it was playing and the tab was visible, yet film time barely
    moved (under half of wall time, for 10 s or more). That is what an ad break inside the film
    looks like on any service (Netflix and Prime ad tiers too), so it is marked unknown, never seen."""
    hidden, out, run, prev = [], [], False, None
    for w0, w1, *_ in _pairs(sig, {"tab_hidden", "leave"}, {"tab_visible", "return"}, events, None):
        hidden.append((w0, w1 or 10**15))
    for e in events:
        k = e["kind"]
        if k in core.RUNNING:
            run = True
        elif k in core.STOPPED:
            run = False
        if e.get("media_s") is None or k == "seek":
            prev = (e["wall_ms"], e["media_s"]) if k == "seek" else prev
            continue
        if run and prev is not None and k in ("sync", "pause", "stall", "end"):
            dw = e["wall_ms"] - prev[0]
            dm = e["media_s"] - prev[1]
            if dw >= FROZEN_MIN_MS and 0 <= dm < dw / 2000 and not any(a < e["wall_ms"] and b > prev[0] for a, b in hidden):
                out.append({"at_s": round(prev[1] + dm, 2), "wall_s": round((dw - dm * 1000) / 1000, 1)})
        prev = (e["wall_ms"], e["media_s"])
    return out


def seen_frac(seen: list, scenes: list[dict]) -> list[dict]:
    """Per scene: length of seen within [start_s, end_s) over the scene's length. Call at close-out
    once the Film Reader's scene map exists; store it with the library version and recompute when
    that version changes. Scenes under 0.5 are "Not watched" for the body engine and the Interviewer."""
    out = []
    for sc in scenes:
        a, b = sc["start_s"], sc["end_s"]
        got = sum(max(0, min(b, y) - max(a, x)) for x, y in seen)
        out.append({"scene": sc.get("id"), "seen_frac": round(got / (b - a), 3) if b > a else 0.0})
    return out


def _pairs(sig: list[dict], start: set, stop: set, events: list[dict], end_s):
    """Open/close signal pairs as (wall_from, wall_to, from_s, to_s, opener)."""
    out, open_ = [], None
    for s in sig:
        if s["kind"] in start and open_ is None:
            open_ = s
        elif s["kind"] in stop and open_ is not None:
            out.append((open_["wall_ms"], s["wall_ms"], _at(open_, events), _at(s, events), open_["kind"]))
            open_ = None
    if open_ is not None:
        out.append((open_["wall_ms"], None, _at(open_, events), end_s, open_["kind"]))
    return out


def _at(s: dict, events: list[dict]):
    return s["media_s"] if s.get("media_s") is not None else _pos_at(events, s["wall_ms"])


def context_for(watch_id: int, events: list[dict]) -> dict:
    """The viewing context of a Watch, schema v1. Everything an agent needs is an interval on the
    film clock, derived once here, so no agent ever pairs raw events. The summary counts are for ops
    and the Checker only: the Writer must never see them (counts read as an attention score)."""
    with core.db() as con:
        sig = [core.clean(dict(r)) for r in con.execute(
            "select kind, wall_ms, media_s, value, length_ms, device, seq, offset_ms, rtt_ms from signals "
            "where watch_id=? order by wall_ms, id", (watch_id,))]
        pre = [core.clean(dict(r)) for r in con.execute(
            "select kind, prompt, answer, wall_ms from prewatch where watch_id=? order by wall_ms, id", (watch_id,))]
    events = sorted(events, key=lambda e: e["wall_ms"])
    last_wall = max([e["wall_ms"] for e in events] + [x["wall_ms"] for x in sig] or [0])
    end_s = _pos_at(events, last_wall)

    away = []
    for w0, w1, a, b, why in _pairs(sig, {"tab_hidden", "leave"}, {"tab_visible", "return"}, events, end_s):
        if a is None or b is None or b <= a:
            continue          # away while the film was paused: nothing missed on the film
        away.append({"from_s": round(a, 2), "to_s": round(b, 2), "wall_s": round(((w1 or w0) - w0) / 1000, 1) if w1 else None,
                     "why": "left" if why == "leave" else "tab"})
    left = [[x["from_s"], x["to_s"]] for x in away if x["why"] == "left"]
    seen = _minus(_seen(events, end_s), left)

    def ranges(a_kinds, b_kinds):
        return _union([(a, b) for _, _, a, b, _ in _pairs(sig, a_kinds, b_kinds, events, end_s)])

    paused = [{"at_s": _pos_at(events, s["wall_ms"] - (s.get("length_ms") or 0)), "wall_s": round((s.get("length_ms") or 0) / 1000, 1)}
              for s in sig if s["kind"] == "break" and (s.get("length_ms") or 0) >= BREAK_MS]
    ads = [{"at_s": a, "wall_s": round(((w1 or w0) - w0) / 1000, 1) if w1 else None}
           for w0, w1, a, _, _ in _pairs(sig, {"ad_start"}, {"ad_end"}, events, end_s)]
    rate = [{"from_s": _at(s, events), "value": s.get("value")} for s in sig if s["kind"] == "rate" and s.get("value")]

    clocks = {}
    for s in sig:
        if s.get("offset_ms") is not None:
            clocks[s["device"]] = {"offset_ms": s["offset_ms"], "rtt_ms": s.get("rtt_ms")}
    away_ms = sum(x["wall_s"] * 1000 for x in away if x["wall_s"])

    return {
        "v": CONTEXT_V,
        "seen": seen,
        "away": away,
        "paused": paused,
        "muted": ranges({"muted"}, {"unmuted"}),
        "fullscreen": ranges({"fullscreen_on"}, {"fullscreen_off"}),
        "ads": ads,
        "rate": rate,
        "blur": ranges({"window_blur"}, {"window_focus"}),   # lowers confidence only, never a mask
        "unknown": _frozen(events, sig),                     # film time frozen while playing: likely ads
        # the viewer paused WIREing: body readings inside these film ranges are left out of every reading
        "wire_off": ranges({"wire_pause"}, {"wire_resume"}),
        "volume": [{"at_s": _at(s, events), "kind": s["kind"], "value": s.get("value")} for s in sig if s["kind"] in ("volume_low", "volume_high")],
        "clocks": clocks,
        "prewatch": [dict(p, tag="before-film") for p in pre],
        # ops and the Checker only; never handed to the Writer
        "summary": {"tab_away_s": round(away_ms / 1000, 1),
                    "tab_switches": sum(1 for s in sig if s["kind"] == "tab_hidden"),
                    "breaks": len(paused),
                    "left_and_returned": sum(1 for s in sig if s["kind"] == "return")},
    }


def _wire_paused(con, watch_id: int) -> bool:
    r = con.execute("select kind from signals where watch_id=? and kind in ('wire_pause','wire_resume') "
                    "order by wall_ms desc, id desc limit 1", (watch_id,)).fetchone()
    return bool(r and r["kind"] == "wire_pause")


def register(app):
    _init()
    film_finder.init(core)

    # ---------- sign-in handoff ----------

    @app.get("/connect/fonts/{name}")
    def connect_font(name: str):
        if name not in CONNECT_FONTS:
            raise HTTPException(404, "No such font.")
        return FileResponse(HERE / "pages" / "fonts" / name, media_type="font/woff2", headers={"Cache-Control": "public, max-age=604800"})

    @app.get("/connect")
    def connect_page():
        return FileResponse(CONNECT_PAGE, media_type="text/html", headers={"Cache-Control": "no-store"})

    @app.post("/api/ext/link")
    def ext_link(me: core.Me = Depends(core.scoped("ext.link"))):
        core.limit(f"v:{me.viewer_id}:extlink", 10, 600)
        """A signed-in website session asks for a one-time code to hand to the extension."""
        code = secrets.token_urlsafe(24)
        with core.db() as con:
            con.execute("delete from ext_codes where created_ms<?", (core.now_ms() - 10 * CODE_TTL_MS,))
            con.execute("insert into ext_codes(code_hash, viewer_id, created_ms) values(?,?,?)",
                        (core.sha(code), me.viewer_id, core.now_ms()))
        return {"code": code, "expires_in_s": CODE_TTL_MS // 1000}

    @app.post("/api/ext/claim")
    def ext_claim(b: Claim, request: Request):
        core.limit(f"ip:{core.client_ip(request)}:claim", 20, 600)
        with core.db() as con:
            row = con.execute("select * from ext_codes where code_hash=?", (core.sha(b.code),)).fetchone()
            if not row or row["used"] or core.now_ms() - row["created_ms"] > CODE_TTL_MS:
                raise HTTPException(401, "That sign-in link has expired. Open Scenapse from the extension again.")
            # two racing claims: only the one that flips used 0 -> 1 gets a token
            if con.execute("update ext_codes set used=1 where code_hash=? and used=0", (row["code_hash"],)).rowcount != 1:
                raise HTTPException(401, "That sign-in link has expired. Open Scenapse from the extension again.")
            tok = core.issue_token(con, row["viewer_id"], "ext", b.label, install=b.install)
            v = con.execute("select * from viewers where id=?", (row["viewer_id"],)).fetchone()
            return {"token": tok, "viewer": core.viewer_json(v), "devices": core.devices_for(con, v["id"])}

    @app.get("/film-art/{name}")
    def film_art(name: str):
        p = (film_finder.FILMS_DIR / "art" / name).resolve()
        if p.parent != (film_finder.FILMS_DIR / "art").resolve() or not p.is_file():
            raise HTTPException(404, "No such picture.")
        return FileResponse(p, headers={"Cache-Control": "public, max-age=604800"})

    @app.get("/api/time")
    def server_time():
        """For the NTP-style offset check: answer as fast as possible with the server clock."""
        return {"server_ms": time.time() * 1000}

    # ---------- Rack previews ----------

    @app.get("/api/rack")
    def rack(limit: int = 12, me: core.Me = Depends(core.scoped("rack"))):
        limit = max(1, min(limit, 48))
        with core.db() as con:
            # a cassette the viewer took out of their Rack (watch_hidden) is not listed; its Reel is still on its Splice
            rows = con.execute("select * from watches where viewer_id=? and id not in (select watch_id from watch_hidden) "
                               "order by started_ms desc limit ?", (me.viewer_id, limit)).fetchall()
            total = con.execute("select count(*) n from watches where viewer_id=? and id not in (select watch_id from watch_hidden)",
                                (me.viewer_id,)).fetchone()["n"]
            items = []
            for w in rows:
                f = film_finder.get(con, w["film_ref"]) if w["film_ref"] else None
                evs = [dict(e) for e in con.execute(f"select {core.EVENT_COLS} from events where watch_id=? order by wall_ms, id", (w["id"],))]
                played = core.summarize(evs)["played_s"]
                left = core.left_at(con, w)
                items.append({
                    "id": w["id"], "title": (f or {}).get("title") or w["title"], "year": (f or {}).get("year"),
                    "poster": (f or {}).get("poster"), "service": w["service"], "mode": w["mode"],
                    "started_ms": w["started_ms"], "ended_ms": w["ended_ms"], "played_s": played,
                    "duration_s": w["duration_s"],
                    # a closed Watch is waiting for its Introspect, unless the film was left unfinished and can carry on (BE-23)
                    "status": "wiring" if w["ended_ms"] is None else "unfinished" if left else "introspect",
                    "left_s": left["left_s"] if left else None,
                })
        return {"items": items, "total": total}

    @app.get("/api/watches/{watch_id}/summary")
    def watch_summary(watch_id: int, me: core.Me = Depends(core.scoped("rack"))):
        """What the Watch recorded so far, in the viewer's own terms: how much of the film played, every
        pause, rewind and skip, time away in other tabs, and what each device sent. Facts only, no score."""
        with core.db() as con:
            w = core.own_watch(con, watch_id, me.viewer_id)
            f = film_finder.get(con, w["film_ref"]) if w["film_ref"] else None
            evs = [core.clean(dict(e)) for e in con.execute(
                f"select {core.EVENT_COLS} from events where watch_id=? order by wall_ms, id", (watch_id,))]
            streams = [dict(r) for r in con.execute(
                "select coalesce(stream, device) s, count(*) n, sum(end_ms - start_ms) ms from chunks where watch_id=? group by 1",
                (watch_id,))]
            wire_paused = _wire_paused(con, watch_id)
            cap = con.execute("select count(*) n from captions where watch_id=?", (watch_id,)).fetchone()["n"]
        played = core.summarize(evs)
        cx = context_for(watch_id, evs)
        pauses = [{"at_s": p.get("at_s"), "length_s": p["length_s"]} for p in played.get("pauses", [])]
        return {
            "id": w["id"], "title": (f or {}).get("title") or w["title"], "year": (f or {}).get("year"),
            "poster": (f or {}).get("poster"), "service": w["service"], "mode": w["mode"],
            "duration_s": w["duration_s"], "started_ms": w["started_ms"], "ended_ms": w["ended_ms"],
            "status": "wiring" if w["ended_ms"] is None else "introspect", "wire_paused": wire_paused,
            "played_s": played["played_s"], "seen": cx["seen"],
            "pauses": pauses, "buffering": len(played.get("stalls", [])),
            "skips": played.get("skips", []),
            "away": cx["away"], "tab_switches": cx["summary"]["tab_switches"], "away_s": cx["summary"]["tab_away_s"],
            "breaks": cx["paused"], "muted": cx["muted"], "fullscreen": cx["fullscreen"], "wire_off": cx["wire_off"],
            "streams": [{"source": s["s"], "chunks": s["n"], "seconds": round((s["ms"] or 0) / 1000)} for s in streams],
            "caption_lines": cap,
        }

    # ---------- film finder ----------

    @app.post("/api/films/resolve")
    def films_resolve(b: Resolve, me: core.Me = Depends(core.scoped("films"))):
        return film_finder.resolve(b.title, b.service, b.service_id, b.url, b.duration_s, viewer_id=me.viewer_id)

    @app.get("/api/films/{key}")
    def films_get(key: str, me: core.Me = Depends(core.scoped("films"))):
        with core.db() as con:
            f = film_finder.get(con, "scn:" + key)
        if not f:
            raise HTTPException(404, "No such film.")
        return f

    # ---------- viewing signals and pre-watch answers ----------

    @app.post("/api/watches/{watch_id}/signals")
    def add_signals(watch_id: int, b: Signals, me: core.Me = Depends(core.scoped("signals"))):
        with core.db() as con:
            core.own_watch(con, watch_id, me.viewer_id)
            off, rtt = (b.clock.offset_ms, b.clock.rtt_ms) if b.clock else (None, None)
            before = con.total_changes
            # a retried batch hits the unique (watch_id, device, seq) index and is ignored row by row
            con.executemany("insert or ignore into signals(watch_id, kind, wall_ms, media_s, value, length_ms, device, seq, offset_ms, rtt_ms) "
                            "values(?,?,?,?,?,?,?,?,?,?)",
                            [(watch_id, s.kind, s.wall_ms, s.media_s, s.value, s.length_ms, me.device, s.seq, off, rtt) for s in b.items])
            added = con.total_changes - before
        return {"ok": True, "added": added, "duplicates": len(b.items) - added}

    @app.post("/api/watches/{watch_id}/captions")
    def add_captions(watch_id: int, b: Captions, me: core.Me = Depends(core.scoped("signals"))):
        """Subtitle lines that were on screen, with the film time they showed at: the film's own words, timed
        to this exact stream, for the scene map. Nothing the viewer typed or said. Retries are ignored."""
        with core.db() as con:
            core.own_watch(con, watch_id, me.viewer_id)
            before = con.total_changes
            con.executemany("insert or ignore into captions(watch_id, media_s, text) values(?,?,?)",
                            [(watch_id, round(c.media_s, 1), c.text.strip()) for c in b.items if c.text.strip()])
            added = con.total_changes - before
        return {"ok": True, "added": added}

    @app.post("/api/watches/{watch_id}/title")
    def retitle(watch_id: int, b: Retitle, me: core.Me = Depends(core.scoped("watch.events"))):
        """The film's real name, sent once the streaming site shows it. Netflix names its page only "Netflix"
        while the player controls are hidden, so a Watch can open under the site's name. A film_ref, when the
        name now matches a known film, replaces the empty or wrong one. Only the Watch's own viewer can do this."""
        t = " ".join(b.title.split())
        with core.db() as con:
            core.own_watch(con, watch_id, me.viewer_id)
            film_finder.remember_service_title(con, b.service, b.service_id, t)
            if b.film_ref:
                con.execute("update watches set title=?, film_ref=? where id=?", (t, b.film_ref, watch_id))
            else:
                con.execute("update watches set title=? where id=?", (t, watch_id))
        return {"ok": True, "title": t}

    @app.post("/api/watches/{watch_id}/prewatch")
    def add_prewatch(watch_id: int, b: PreItems, me: core.Me = Depends(core.scoped("prewatch"))):
        with core.db() as con:
            core.own_watch(con, watch_id, me.viewer_id)
            con.executemany("insert into prewatch(watch_id, kind, prompt, answer, wall_ms) values(?,?,?,?,?)",
                            [(watch_id, p.kind, p.prompt, p.answer, p.wall_ms) for p in b.items])
        return {"ok": True, "added": len(b.items)}
