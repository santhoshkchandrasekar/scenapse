"""Server records -> what the AI agents read (ai-core/agents/API.md, "Input shapes"). Code only: no model, no network.

The body is reduced here, once per Watch, with the method used on the Rock On field test (enthra/field-test/rock-on/scripts):
  movement of one second of film = RMS of the phone's acceleration after removing each axis' mean within that second
      (a high-pass near 1 Hz: gravity and the way the phone sits drop out)
  calm = the Watch's median second. A second "moves" above 5x calm; a burst is a run of seconds above 10x calm.
  seat shift = the phone's gravity direction differs by 6 degrees or more between the calm seconds before and after a burst
      (Rock On's seat shifts were 6.7 to 14.8 degrees). A peak with a seat shift is never credited to the film.
  scene state: "still" under 8% of its recorded seconds moving, "restless" from 40%, else "some"
      (Rock On: still 0 to 7, some 9 to 23, restless 43 to 66).
Pulse (a watch or chest strap, hr_bpm): models never get heart rates. Scene pulse fields are beats above the viewer's own
resting level (10th percentile of the Watch) and resting_hr is null; events carry `above_resting`.

Main entry points:
  film_for(con, w)                  the film's scene map from the library, or None
  watch_input(con, w)               (W, meta): the Watch shape the reelview, critaique and introspect graphs bind
  targets_for(W, first_watch)       which places get a line and in which V3 slot (the Selector)
  rack_input(con, viewer_id)        the Rack shape rack.py binds: one entry per Watch, minute tracks per person
  splice_rack(con, splice_row, viewer_id)  the same shape for one Splice with every member
  shape_reelview(W, targets, result, meta)  agent lines -> cassette.playback (format scenapse.reelview/1)
"""
from __future__ import annotations

import csv
import io
import json
import math
import re
import threading
import time
from pathlib import Path
from typing import Optional

import app as core

LIB_DIR = core.HERE / "films" / "scenes"
MOVE_X, BURST_X = 5.0, 10.0           # times the Watch's calm level
MOVE_FLOOR, BURST_FLOOR = 0.05, 0.10   # m/s2: a phone lying on a table must not turn its own noise into movement
TILT_DEG = 6.0
STILL_PCT, RESTLESS_PCT = 8, 40
HOLD_S = 180                           # a still scene this long is a hold worth asking about (a feature film)
HOLD_SHORT_S = 60                      # in a film under half an hour
MAX_EVENTS = 8
MAX_REACTION_BEATS = 4                  # clean reactions taken before the holds; more join only if the cassette has room


def hms(s: float) -> str:
    s = int(max(0, s))
    return f"{s // 3600}:{s // 60 % 60:02d}:{s % 60:02d}"


def secs(t: str) -> int:
    p = [int(x) for x in str(t).split(":")]
    return p[0] * 3600 + p[1] * 60 + p[2] if len(p) == 3 else p[0] * 60 + p[1]


def dur(n: int) -> str:
    n = int(n)
    return f"{n // 60} min {n % 60} s" if n >= 60 and n % 60 else (f"{n // 60} min" if n >= 60 else f"{n} s")


# ---------- film library ----------
# backend/films/scenes/<slug>.json: {title, aliases, year, runtime_s, source, timing, coverage: [[from_s, to_s]],
# scenes: [{id, t0, t1, label, ref, film_side}]}. Maps the Film Reader makes later are stored in ai_films (ai_store).

_LIB: dict = {"mtime": None, "films": {}}
_LIB_LOCK = threading.Lock()


def norm_title(t: str) -> str:
    t = re.sub(r"\(\d{4}\)", " ", (t or "").lower())
    t = re.sub(r"\s+-\s+.*$", "", t)                  # "Sintel - Open Movie by Blender Foundation"
    return re.sub(r"[^a-z0-9]+", " ", t).strip()


def library() -> dict:
    """slug -> map, reloaded when a file in the folder changes."""
    with _LIB_LOCK:
        files = sorted(LIB_DIR.glob("*.json")) if LIB_DIR.exists() else []
        stamp = tuple((f.name, f.stat().st_mtime_ns) for f in files)
        if stamp != _LIB["mtime"]:
            films = {}
            for f in files:
                try:
                    d = json.loads(f.read_text())
                    d["slug"] = f.stem
                    films[f.stem] = d
                except (OSError, ValueError):
                    continue
            _LIB.update(mtime=stamp, films=films)
        return _LIB["films"]


def film_for(con, w) -> Optional[dict]:
    """The scene map for this Watch's film: the library folder first (maps checked by hand), then one the Film Reader made."""
    title = w["title"]
    if w["film_ref"]:
        try:
            import film_finder
            f = film_finder.get(con, w["film_ref"])
            if f and f.get("title"):
                title = f["title"]
        except Exception:      # the finder is optional; the Watch's own title still matches
            pass
    key = norm_title(title)
    for d in library().values():
        if key and key in {norm_title(x) for x in [d.get("title", "")] + list(d.get("aliases") or [])}:
            return d
    try:
        rows = con.execute("select data, source from ai_films where norm=? order by made_ms desc", (key,)).fetchall()
    except Exception:          # no ai_films table yet
        return None
    ref = w["film_ref"] or ""
    mine = "film_reader:" + ref[4:] if ref.startswith("scn:") else None
    pick = next((r for r in rows if mine and r["source"] == mine), None)      # the map read for this very film entry
    if not pick:
        # Another entry's map under the same name (a Watch that carries no film entry, or one whose own entry has no
        # subtitle file): only when its running time can be this Watch's. A remake shares the name, never the scenes.
        try:
            length = w["duration_s"]
        except (KeyError, IndexError):
            length = None
        for r in rows:
            rt = (json.loads(r["data"]) or {}).get("runtime_s")
            if not length or not rt or abs(rt - length) <= max(1500, 0.2 * max(rt, length)):
                pick = r
                break
    if pick:
        d = json.loads(pick["data"])
        d.setdefault("slug", key.replace(" ", "-"))
        return d
    return None


WORDLESS = "A wordless stretch"


def film_from_reader(res: dict, film: dict, made_ms: int) -> dict:
    """The Film Reader's result (agents api.read_film) as a library map. Subtitles carry speech only, so a stretch with no
    dialogue gets a name by time and no description; a description that failed the agents' check stays empty, so lines
    about that scene can lean on the body and the viewer's words only. A wordless stretch that runs to the end of the
    film in its last 15% is taken for the end credits: never a place for a line."""
    rows = []
    for s in res.get("scenes") or []:
        try:
            a, z = secs(s["t0"]), secs(s["t1"])
        except (KeyError, ValueError, TypeError):
            continue
        if z <= a:
            continue
        at = hms(a)
        if s.get("source") == "silence":
            label, ref = WORDLESS, f"the wordless stretch at {at}"
        else:
            label = (s.get("label") or "").strip() or f"The scene at {at}"
            ref = (s.get("ref") or "").strip() or f"the scene at {at}"
        rows.append({"id": s.get("id") or f"s{len(rows) + 1}", "t0": at, "t1": hms(z), "label": label, "ref": ref,
                     "film_side": (s.get("film_side") or "").strip() or None, "source": s.get("source") or "dialogue"})
        if _arc_n(s) is not None:
            rows[-1]["arc"] = _arc_n(s)
    rt = film.get("runtime_s") or (secs(rows[-1]["t1"]) if rows else 0)
    if rows and rows[-1]["source"] == "silence" and secs(rows[-1]["t0"]) >= 0.85 * rt and secs(rows[-1]["t1"]) >= rt - 60:
        rows[-1]["credits"] = True
    return {"title": film.get("title") or res.get("film") or "", "aliases": [], "year": film.get("year"), "runtime_s": rt,
            "built": time.strftime("%Y-%m-%d", time.gmtime(made_ms / 1000)) + " (Film Reader)",
            "source": "Film Reader, from the subtitle file " + str(film.get("subtitle_path") or ""),
            "timing": "dialogue exact to the second in the subtitle file; another cut of the film can shift it by a few seconds; "
                      "stretches without dialogue are named by time only",
            "coverage": [[secs(rows[0]["t0"]), secs(rows[-1]["t1"])]] if rows else [],
            "scenes": rows, "reader": {"version": res.get("version"), "cues": res.get("cues"),
                                       "withheld": len(res.get("withheld") or []), "ms": res.get("ms")}}


# ---------- the body, once per Watch ----------

class Clock:
    """The film second on screen at a wall-clock moment (same rules as core.media_at), in one pass for times that mostly rise."""

    def __init__(self, events: list[dict]):
        self.ev = sorted(events, key=lambda e: e["wall_ms"])
        self._reset()

    def _reset(self):
        self.i, self.run, self.anchor, self.rate, self.last = 0, False, None, 1.0, -1

    def at(self, t: int) -> Optional[float]:
        if t < self.last:
            self._reset()
        self.last = t
        ev = self.ev
        while self.i < len(ev) and ev[self.i]["wall_ms"] <= t:
            e = ev[self.i]
            if e.get("rate"):
                self.rate = e["rate"]
            if e["kind"] in core.RUNNING:
                self.run = True
            elif e["kind"] in core.STOPPED:
                self.run = False
            if e.get("media_s") is not None:
                self.anchor = (e["wall_ms"], e["media_s"])
            self.i += 1
        if not self.run or self.anchor is None:
            return None
        return self.anchor[1] + (t - self.anchor[0]) / 1000 * self.rate


def _offset(c) -> int:
    try:
        o = c["offset_ms"]
    except (IndexError, KeyError):
        return 0
    return int(o) if isinstance(o, (int, float)) and abs(o) < 7 * 86400_000 else 0


def _rows(path: str):
    try:
        text = (core.DATA / path).read_bytes().decode("utf-8", "replace")
    except OSError:
        return [], []
    rd = csv.reader(io.StringIO(text))
    try:
        return next(rd, []), _safe(rd)
    except csv.Error:
        return [], []


def _safe(rd):
    """Rows until the file ends or stops being CSV (a damaged chunk gives what it has, never an error)."""
    while True:
        try:
            yield next(rd)
        except StopIteration:
            return
        except csv.Error:
            return


class Body:
    """Per second of film: movement (m/s2), gravity direction, pulse; plus bursts, seat shifts and pulse rises."""

    def __init__(self):
        self.move: dict[int, float] = {}
        self.grav: dict[int, tuple] = {}
        self.hr: dict[int, float] = {}
        self.calm = None
        self.bursts: list[dict] = []
        self.rises: list[dict] = []
        self.resting = None

    # thresholds
    @property
    def thr_move(self):
        return max(MOVE_X * (self.calm or 0), MOVE_FLOOR)

    @property
    def thr_burst(self):
        return max(BURST_X * (self.calm or 0), BURST_FLOOR)

    def moving(self, s: int) -> bool:
        return self.move.get(s, 0) > self.thr_move


def _median(v: list) -> Optional[float]:
    if not v:
        return None
    v = sorted(v)
    n = len(v)
    return v[n // 2] if n % 2 else (v[n // 2 - 1] + v[n // 2]) / 2


def _pct(v: list, p: float) -> Optional[float]:
    if not v:
        return None
    v = sorted(v)
    return v[min(len(v) - 1, max(0, int(round(p / 100 * (len(v) - 1)))))]


def _angle(a, b) -> Optional[float]:
    na, nb = math.sqrt(sum(x * x for x in a)), math.sqrt(sum(x * x for x in b))
    if na < 1 or nb < 1:
        return None
    c = max(-1.0, min(1.0, sum(x * y for x, y in zip(a, b)) / na / nb))
    return math.degrees(math.acos(c))


def read_body(con, w, events: list[dict]) -> Body:
    b = Body()
    acc: dict[int, list] = {}
    hr: dict[int, list] = {}
    clock = Clock(events)
    for c in con.execute("select path, offset_ms, coalesce(stream, device) as s from chunks where watch_id=? "
                         "order by coalesce(stream, device), start_ms, idx", (w["id"],)).fetchall():
        head, rows = _rows(c["path"])
        off = _offset(c)
        if "hr_bpm" in head and c["s"] in ("watch", "phone"):          # a watch, or a strap relayed by the phone
            it, ih = head.index("epoch_ms"), head.index("hr_bpm")
            for row in rows:
                try:
                    t, v = int(float(row[it])) + off, float(row[ih])
                except (ValueError, IndexError, OverflowError):
                    continue
                if not 30 <= v <= 220:
                    continue
                pos = clock.at(t)
                if pos is not None:
                    hr.setdefault(int(pos), []).append(v)
        elif c["s"] == "phone" and {"epoch_ms", "ax", "ay", "az"} <= set(head):
            it, ix, iy, iz = head.index("epoch_ms"), head.index("ax"), head.index("ay"), head.index("az")
            for row in rows:
                try:
                    t = int(float(row[it])) + off
                    x, y, z = float(row[ix]), float(row[iy]), float(row[iz])
                except (ValueError, IndexError, OverflowError):
                    continue
                if not (math.isfinite(x) and math.isfinite(y) and math.isfinite(z)):
                    continue
                pos = clock.at(t)
                if pos is None:
                    continue
                a = acc.get(int(pos))
                if a is None:
                    acc[int(pos)] = [1, x, y, z, x * x, y * y, z * z]
                else:
                    a[0] += 1; a[1] += x; a[2] += y; a[3] += z; a[4] += x * x; a[5] += y * y; a[6] += z * z
    for s, (n, sx, sy, sz, qx, qy, qz) in acc.items():
        if n < 10:
            continue
        mx, my, mz = sx / n, sy / n, sz / n
        b.move[s] = math.sqrt(max(0.0, qx / n - mx * mx) + max(0.0, qy / n - my * my) + max(0.0, qz / n - mz * mz))
        b.grav[s] = (mx, my, mz)
    for s, v in hr.items():
        b.hr[s] = sum(v) / len(v)
    if b.move:
        b.calm = max(_median(list(b.move.values())), 0.002)
        _bursts(b)
    if len(b.hr) >= 60:
        b.resting = _pct(list(b.hr.values()), 10)
        _rises(b)
    return b


def _calm_dir(b: Body, a: int, z: int):
    pts = [b.grav[s] for s in range(a, z) if s in b.grav and not b.moving(s)]
    if len(pts) < 3:
        return None
    return tuple(sum(p[i] for p in pts) / len(pts) for i in range(3))


def _bursts(b: Body):
    """Runs of seconds above the burst level (joined across gaps of 3 s), each checked for a seat shift.
    A sharp burst (6 s or less) is a candidate reaction. A longer run is busy watching, which shows in the scene's state,
    unless the phone's tilt changed: then it is a seat shift. With no calm seconds around it the tilt is unknown,
    and nothing is claimed either way."""
    hot = sorted(s for s, v in b.move.items() if v > b.thr_burst)
    runs = []
    for s in hot:
        if runs and s - runs[-1][1] <= 3:
            runs[-1][1] = s
        else:
            runs.append([s, s])
    for a, z in runs:
        peak = max(range(a, z + 1), key=lambda s: b.move.get(s, 0))
        before, after = _calm_dir(b, a - 12, a - 1), _calm_dir(b, z + 2, z + 14)
        tilt = _angle(before, after) if before and after else None
        # a reaction stands out from calm: in a fidgety stretch one more jolt is not a reaction to the film
        pre = [x for x in range(a - 15, a) if x in b.move]
        post = [x for x in range(z + 1, z + 16) if x in b.move]
        calm_around = len(pre) >= 10 and sum(b.moving(x) for x in pre) <= 1 and sum(b.moving(x) for x in post) <= .2 * max(1, len(post))
        b.bursts.append({"from_s": a, "to_s": z, "peak_s": peak, "size": round(b.move[peak] / b.calm, 1),
                         "tilt_deg": round(tilt, 1) if tilt is not None else None,
                         "shift": tilt is not None and tilt >= TILT_DEG, "sharp": z - a + 1 <= 6 and calm_around})


def _rises(b: Body):
    """Pulse rises: 8 beats or more over the surrounding 3 minutes' median, joined across 20 s."""
    keys = sorted(b.hr)
    base = {}
    for s in keys:
        win = [b.hr[k] for k in range(s - 90, s + 91) if k in b.hr]
        base[s] = _median(win)
    runs = []
    for s in keys:
        if b.hr[s] - base[s] >= 8:
            if runs and s - runs[-1]["to_s"] <= 20:
                r = runs[-1]
                r["to_s"] = s
                if b.hr[s] - base[s] > r["rise"]:
                    r.update(peak_s=s, rise=b.hr[s] - base[s])
            else:
                runs.append({"from_s": s, "to_s": s, "peak_s": s, "rise": b.hr[s] - base[s]})
    for r in runs:
        r["rise"] = int(round(r["rise"]))
        r["shift"] = any(x["shift"] and x["from_s"] - 20 <= r["peak_s"] <= x["to_s"] + 10 for x in b.bursts)
    b.rises = runs


_BODY_CACHE: dict = {}
_BODY_LOCK = threading.Lock()


def body_for(con, w, events: list[dict]) -> Body:
    """Cached per Watch until a chunk or film clock event arrives."""
    k = con.execute("select count(*), coalesce(max(id), 0) from chunks where watch_id=?", (w["id"],)).fetchone()
    key = (w["id"], k[0], k[1], len(events), w["ended_ms"])
    with _BODY_LOCK:
        hit = _BODY_CACHE.get(w["id"])
        if hit and hit[0] == key:
            return hit[1]
    b = read_body(con, w, events)
    with _BODY_LOCK:
        if len(_BODY_CACHE) > 64:                  # a Rack reads up to 24 Watches at once
            _BODY_CACHE.pop(next(iter(_BODY_CACHE)))
        _BODY_CACHE[w["id"]] = (key, b)
    return b


# ---------- seen ----------

def seen_ranges(w, events: list[dict]) -> list[list[float]]:
    """Film ranges the viewer saw: the extension's view (minus stretches they left) when it has one, else the film clock."""
    try:
        import extension_api
        s = extension_api.context_for(w["id"], events).get("seen") or []
        if s:
            return [[float(a), float(b)] for a, b in s if b > a]
    except Exception:
        pass
    end = min(w["ended_ms"] or core.now_ms(), w["started_ms"] + 12 * 3600_000)      # a Watch left open is not walked for days
    c, out, cur = Clock(events), [], None
    for t in range(w["started_ms"], end + 1, 1000):
        p = c.at(t)
        if p is None:
            cur = None
            continue
        if cur and abs(p - cur[1]) <= 2.5:
            cur[1] = p
        else:
            cur = [p, p]
            out.append(cur)
    return [r for r in out if r[1] - r[0] >= 1]


def _overlap(ranges, a, b) -> float:
    return sum(max(0.0, min(b, y) - max(a, x)) for x, y in ranges)


# ---------- the Watch shape ----------

def _spoken(con, w, scenes: list[dict]) -> list[dict]:
    """The viewer's own words: Introspect answers (mapped to scenes), Overdubs, and SpliceCast answers they gave."""
    out = []
    ids = {s["id"] for s in scenes}

    def place(sc):
        sc = [x for x in (sc or []) if x in ids]
        return (sc[0], None) if len(sc) == 1 else (None, sc or None)
    try:
        for r in con.execute("select n, answer, scenes from ai_turns where watch_id=? and answer is not null and coalesce(declined,0)=0 "
                             "order by n", (w["id"],)):
            sc, span = place(json.loads(r["scenes"] or "[]"))
            d = {"id": f"q{r['n']}", "scene": sc, "text": r["answer"], "from": "introspect"}
            if span:
                d["span"] = span
            out.append(d)
        for r in con.execute("select id, line_id, words, scenes from ai_overdubs where id in (select max(id) from ai_overdubs "
                             "where watch_id=? group by line_id) order by id", (w["id"],)):       # the latest words per line
            sc, span = place(json.loads(r["scenes"] or "[]"))
            d = {"id": f"o{r['id']}", "scene": sc, "text": r["words"], "from": "overdub"}
            if span:
                d["span"] = span
            out.append(d)
    except Exception:          # tables not made yet
        pass
    try:
        for r in con.execute("select t.id, t.answer_text, t.at_s from sc_turns t join watches x on x.splice_id=t.splice_id "
                             "where x.id=? and t.answerer_id=? and t.answer_text!='' order by t.created_ms", (w["id"], w["viewer_id"])):
            sc = None
            if r["at_s"] is not None:
                sc = next((s["id"] for s in scenes if secs(s["t0"]) <= r["at_s"] < secs(s["t1"])), None)
            out.append({"id": f"c{r['id']}", "scene": sc, "text": r["answer_text"], "from": "splicecast"})
    except Exception:
        pass
    return out


def watch_input(con, w, film: Optional[dict] = None) -> tuple[Optional[dict], dict]:
    """(W, meta). W is None when the Watch cannot be written about; meta["why"] says why."""
    film = film or film_for(con, w)
    meta: dict = {"watch_id": w["id"], "film": (film or {}).get("slug"), "why": None}
    if not film or not film.get("scenes"):
        meta["why"] = "no_scenes"
        return None, meta
    events = [dict(e) for e in con.execute(f"select {core.EVENT_COLS} from events where watch_id=? order by wall_ms, id", (w["id"],))]
    seen = seen_ranges(w, events)
    b = body_for(con, w, events)
    if not b.move:
        meta["why"] = "no_body"
        return None, meta
    pulse = b.resting is not None
    scenes = []
    for s in film["scenes"]:
        a, z = secs(s["t0"]), secs(s["t1"])
        if z <= a:
            continue
        sn = _overlap(seen, a, z)
        rec = [x for x in range(a, z) if x in b.move]
        if sn < 0.5 * (z - a) or len(rec) < 0.5 * max(1.0, sn):
            continue               # not watched, or not recorded: nothing can be said about it
        mv = sum(1 for x in rec if b.moving(x))
        pct = round(100 * mv / len(rec))
        d = {"id": s["id"], "t0": hms(a), "t1": hms(z), "secs": int(round(sn)), "label": s["label"], "ref": s.get("ref") or s["label"],
             "film_side": s.get("film_side") or "", "state": "still" if pct < STILL_PCT else "restless" if pct >= RESTLESS_PCT else "some",
             "moving_pct": pct, "hr_median": None, "hr_peak": None}
        if s.get("credits"):
            d["credits"] = True             # never a place for a line
        if s.get("cue"):
            d["cue"] = s["cue"]             # a marked moment inside the scene (a jump scare), on the film clock
        if s.get("source"):
            d["source"] = s["source"]       # Film Reader maps: "silence" = no dialogue, so no description; name it by time
        if _arc_n(s) is not None:
            d["arc"] = _arc_n(s)            # 1-based arc of the film, only when the scene map names one
        if pulse:
            h = [b.hr[x] for x in range(a, z) if x in b.hr]
            if len(h) >= 10:
                d["hr_median"] = int(round(_median(h) - b.resting))
                d["hr_peak"] = int(round(max(h) - b.resting))
        scenes.append(d)
    if not scenes:
        meta["why"] = "no_recorded_scenes"
        return None, meta
    where = lambda t: next((s for s in scenes if secs(s["t0"]) <= t < secs(s["t1"])), None)
    evs = []
    for x in sorted(b.bursts, key=lambda x: -x["size"]):
        sc = where(x["peak_s"])
        if not sc or not (x["sharp"] or x["shift"]):
            continue           # a long busy stretch without a shift shows in the scene's state, not as an event
        how = "came with a seat shift" if x["shift"] else ("sharp, no seat shift" if x["tilt_deg"] is not None else "sharp, seat shift not measurable")
        evs.append({"t": hms(x["peak_s"]), "scene": sc["id"], "kind": "reaction", "position_shift": bool(x["shift"]),
                    "size_vs_calm": x["size"], "tilt_deg": x["tilt_deg"], "note": how + f", {x['to_s'] - x['from_s'] + 1} s"})
    for r in sorted(b.rises, key=lambda r: -r["rise"]):
        sc = where(r["peak_s"])
        if sc:
            evs.append({"t": hms(r["peak_s"]), "scene": sc["id"], "kind": "pulse_burst", "position_shift": bool(r["shift"]),
                        "above_resting": r["rise"], "note": "pulse rise over the surrounding minutes" + (", with a seat shift" if r["shift"] else "")})
    evs = sorted(evs[:MAX_EVENTS], key=lambda e: secs(e["t"]))
    for i, e in enumerate(evs):
        e["id"] = f"e{i + 1}"
    spoken = _spoken(con, w, scenes)
    named = {sp["scene"] for sp in spoken if sp.get("scene")} | {x for sp in spoken for x in (sp.get("span") or [])}
    hold_s = HOLD_S if (film.get("runtime_s") or 0) >= 1800 else HOLD_SHORT_S
    marked = [s["id"] for s in scenes if s["state"] == "still" and s["secs"] >= hold_s and not s.get("credits")] + \
             [e["scene"] for e in evs if e["kind"] == "reaction" and not e["position_shift"]]
    unsaid = [x for i, x in enumerate(marked) if x not in named and x not in marked[:i]]
    total = con.execute("select count(*) n from watches where viewer_id=? and ended_ms is not null", (w["viewer_id"],)).fetchone()["n"]
    cov = film.get("coverage") or []
    seen_s = sum(y - x for x, y in seen)
    first, last = (min(x for x, _ in seen), max(y for _, y in seen)) if seen else (0, 0)
    caveats = ["one viewer, one sitting",
               "movement from the phone; seat shifts judged from the phone's tilt"]
    caveats.append("pulse values are beats above the viewer's own resting level, not heart rates" if pulse else "no pulse recorded")
    if cov and (cov[0][0] > 60 or cov[-1][1] < (film.get("runtime_s") or 0) - 120 or len(cov) > 1):
        caveats.append("only part of the film has scene names: " + ", ".join(f"{hms(a)} to {hms(z)}" for a, z in cov[:3])
                       + (" and more" if len(cov) > 3 else ""))
    if film.get("timing"):
        caveats.append("scene timing: " + film["timing"])
    W = {"film": film["title"], "film_minutes": int(round((film.get("runtime_s") or w["duration_s"] or 0) / 60)),
         "watched": [hms(first), hms(last)], "watched_minutes": int(round(seen_s / 60)),
         "mode": "Theatre" if (w["mode"] or "").lower().startswith("theat") else "Streaming",
         "devices": ["phone"] + (["watch"] if pulse else []), "viewer_watches_total": max(1, total), "resting_hr": None,
         "scenes": scenes, "events": evs, "spoken": [{k: v for k, v in sp.items() if k != "from"} for sp in spoken],
         "unsaid": unsaid, "caveats": caveats, "hold_s": hold_s}
    meta.update(seen=seen, calm=b.calm, bursts=len(b.bursts), pulse=pulse, scenes_mapped=len(film["scenes"]), scenes_recorded=len(scenes))
    return W, meta


# ---------- the Selector: which places get a line, in which V3 slot ----------

LIMITS = {"beat_view_quoted": {"max_chars": 30}, "beat_view_unsaid": {"max_chars": 44}, "scene_reading": {"max_words": 28},
          "watch_headline": {"max_words": 12}, "rack_one_liner": {"max_words": 14}}


def targets_for(W: dict, first_watch: bool = False, max_targets: int = 10) -> tuple[list, dict]:
    """(targets for api.run_reelview, why per target id). Code decides where lines go; the agents decide what they say."""
    SC = {s["id"]: s for s in W["scenes"] if not s.get("credits")}
    order = [s["id"] for s in W["scenes"] if s["id"] in SC]
    picked: list[tuple[str, list, str, Optional[str]]] = []      # (slot, scene ids, why, event time)
    used: set = set()

    def take(slot, ids, why, at=None):
        ids = [i for i in ids if i in SC]
        if not ids or any(i in used for i in ids) or len(picked) >= max_targets - 1:
            return False
        picked.append((slot, ids, why, at))
        used.update(ids)
        return True
    # 1. the viewer's own words, single-scene ones first (at most 2 quoted beats)
    q = 0
    for sp in W["spoken"]:
        if q < 2 and sp.get("scene") and take("beat_view_quoted", [sp["scene"]], "named by the viewer"):
            q += 1
    # 2. the stretch that lost them: 3 or more restless scenes in a row (with their words if they spoke of it)
    run, best = [], []
    for i in order:
        run = run + [i] if SC[i]["state"] == "restless" else []
        if len(run) > len(best):
            best = list(run)
    if len(best) >= 3:
        take("scene_reading", best, "drift")
    # 3. clean reactions nobody mentioned, the strongest first (never the first ones in film order: a small early
    #    movement must not take the place of the jolt that came later). One beat per scene, at its strongest reaction.
    clean = sorted([e for e in W["events"] if e["kind"] == "reaction" and not e["position_shift"]],
                   key=lambda e: (-(e.get("size_vs_calm") or 0), secs(e["t"])))
    n = 0
    for e in clean:
        if n < MAX_REACTION_BEATS and take("beat_view_unsaid", [e["scene"]], "clean reaction", e["t"]):
            n += 1
    # 4. the longest holds: the longest gets a scene reading, the next a beat
    holds = sorted([s for s in W["scenes"] if s["id"] in SC and s["state"] == "still" and s["secs"] >= W.get("hold_s", HOLD_S)], key=lambda s: -s["secs"])
    k = 0
    for s in holds:
        if k < 2 and take("scene_reading" if k == 0 else "beat_view_unsaid", [s["id"]], "long hold"):
            k += 1
    # 5. one place where a peak came with a seat shift, read lightly
    for e in W["events"]:
        if e["position_shift"] and sum(1 for p in picked if p[0] == "scene_reading") < 3:
            if take("scene_reading", [e["scene"]], "seat shift"):
                break
    # 6. a second quoted beat for words that cover a span, if room
    for sp in W["spoken"]:
        if sp.get("span") and q < 2 and take("beat_view_quoted", sp["span"][:1], "named by the viewer"):
            q += 1
    # 7. room left in the cassette: the remaining evidence, strongest first. Every place taken here has its own
    #    reaction or hold on record; a scene with neither still gets no line.
    for e in clean:
        take("beat_view_unsaid", [e["scene"]], "clean reaction", e["t"])
    for s in holds:
        take("beat_view_unsaid", [s["id"]], "long hold")
    top = [ids[0] for _, ids, _, _ in picked][:3]
    targets, why = [], {}
    for j, (slot, ids, w_, at) in enumerate(sorted(picked, key=lambda p: secs(SC[p[1][0]]["t0"]))):
        tid = f"t{j + 1:02d}"
        targets.append(dict(id=tid, slot=slot, scenes=[SC[i] for i in ids], **LIMITS[slot]))
        why[tid] = {"why": w_, "at": at}
    if top:
        targets.append(dict(id="head", slot="watch_headline", scenes=[SC[i] for i in top], **LIMITS["watch_headline"]))
        why["head"] = {"why": "headline", "at": None}
    if first_watch and top:
        targets.append(dict(id="rack", slot="rack_one_liner", scenes=[SC[i] for i in top[:2]], **LIMITS["rack_one_liner"]))
        why["rack"] = {"why": "first watch on the Rack", "at": None}
    return targets, why


# ---------- agent lines -> cassette.playback ----------

def _line(x: dict) -> dict:
    return {"line": x.get("line"), "stat": x.get("stat"), "unit": x.get("unit"), "footing": x.get("footing"), "overdub": bool(x.get("overdub"))}


def _arc_n(s: dict) -> Optional[int]:
    a = s.get("arc")
    return a if isinstance(a, int) and not isinstance(a, bool) and 1 <= a <= 9 else None


def _arcs(scenes: list) -> Optional[list]:
    """[{n, t0_s, t1_s, scene_ids}] in film order, or None unless every scene names its arc and arcs never go backwards.
    A map with arcs on only some scenes gives None: the page then makes its own cut, and no half answer is sent."""
    out, last = [], 0
    for s in scenes:
        n = _arc_n(s)
        if n is None or n < last:
            return None
        if n != last:
            out.append({"n": n, "t0_s": secs(s["t0"]), "t1_s": secs(s["t1"]), "scene_ids": []})
            last = n
        out[-1]["t1_s"] = secs(s["t1"])
        out[-1]["scene_ids"].append(s["id"])
    return out or None


def shape_reelview(W: dict, targets: list, why: dict, result: dict, made_ms: int, version: int) -> dict:
    """What V3 reads (cassette.playback, format scenapse.reelview/1). Withheld lines are never included, only counted."""
    shown = {x["id"]: x for x in result.get("shown") or []}
    T = {t["id"]: t for t in targets}
    SC = {s["id"]: s for s in W["scenes"]}
    quotes = {}
    for sp in W["spoken"]:
        for i in ([sp["scene"]] if sp.get("scene") else []) + list(sp.get("span") or []):
            quotes.setdefault(i, sp["text"])
    beats, readings = [], {}
    for tid, t in T.items():
        x = shown.get(tid)
        if not x or not x.get("line"):
            continue
        sid = t["scenes"][0]["id"]
        if t["slot"].startswith("beat_view"):
            at = why.get(tid, {}).get("at")
            if not at:
                a, z = secs(SC[sid]["t0"]), secs(SC[sid]["t1"])
                at = hms((a + z) // 2)
            beats.append(dict(id=tid, kind="quoted" if t["slot"] == "beat_view_quoted" else "unsaid", at_s=secs(at), t=at,
                              scene_id=sid, scene=SC[sid]["label"], words=quotes.get(sid) if t["slot"] == "beat_view_quoted" else None,
                              **_line(x)))
        elif t["slot"] == "scene_reading":
            readings[sid] = dict(id=tid, span=[s["id"] for s in t["scenes"]], **_line(x))
    beats.sort(key=lambda b: b["at_s"])
    scenes = [dict(id=s["id"], t=s["t0"], t0_s=secs(s["t0"]), t1_s=secs(s["t1"]), label=s["label"], film_side=s["film_side"],
                   reading=readings.get(s["id"])) for s in W["scenes"]]
    for d, s in zip(scenes, W["scenes"]):
        if s.get("cue"):
            d["cue_s"] = secs(s["cue"])     # where a marked moment (a jump scare) lands inside the scene
        if s.get("source"):
            d["source"] = s["source"]       # "silence": a stretch with no dialogue, so no film_side; the Reel shows its name alone
    arcs = _arcs(W["scenes"])
    if arcs:
        for d, s in zip(scenes, W["scenes"]):
            d["arc"] = s["arc"]
    head = shown.get("head")
    rack = shown.get("rack")
    return {"format": "scenapse.reelview/1", "version": version, "made_ms": made_ms,
            "film": {"title": W["film"], "minutes": W["film_minutes"], "watched": W["watched"]},
            "head": _line(head) if head and head.get("line") else None,
            "rack_line": _line(rack) if rack and rack.get("line") else None,
            "beats": beats, "scenes": scenes, "arcs": arcs,
            "spoken": [{"scene_id": sp.get("scene"), "words": sp["text"]} for sp in W["spoken"]],
            "withheld": len(result.get("withheld") or []),
            "notes": [c for c in W["caveats"] if c.startswith(("no pulse", "only part"))],
            "by": {"version": result.get("version"), "rewrites": result.get("rewrites")}}


# ---------- the Rack: minute tracks for rack.py ----------

def _covered(cov: list, a: int, z: int) -> float:
    return sum(max(0, min(z, y) - max(a, x)) for x, y in cov) / max(1, z - a)


def _mv_track(b: Body, minutes: int, cov: list) -> tuple[list, list, list]:
    """(mv, pu, shift minutes). mv per minute: -1 = no record or no scene names there, 0 = no moving second,
    at least .55 when the minute holds a burst (scaled by its size), else the share of moving seconds.
    pu: a pulse rise of 20 beats over the surrounding minutes = 1, 0 = none, -1 = no pulse."""
    mv, pu, shift = [], [], []
    for m in range(minutes + 1):
        a, z = m * 60, m * 60 + 60
        rec = [s for s in range(a, z) if s in b.move]
        if len(rec) < 20 or _covered(cov, a, z) < .5:
            mv.append(-1); pu.append(-1)
            continue
        share = sum(1 for s in rec if b.moving(s)) / len(rec)
        peak = max(b.move[s] for s in rec)
        v = share
        if peak > b.thr_burst:
            v = max(v, .55 + .45 * min(1.0, math.log(peak / b.thr_burst) / math.log(10)))
        mv.append(round(v, 3))
        if any(x["shift"] and x["from_s"] < z and x["to_s"] >= a for x in b.bursts):
            shift.append(m)
        if b.resting is None:
            pu.append(-1)
        else:
            r = [x["rise"] for x in b.rises if a <= x["peak_s"] < z]
            h = [s for s in range(a, z) if s in b.hr]
            pu.append(-1 if len(h) < 20 else round(min(1.0, max(r) / 20), 3) if r else 0.0)
    return mv, pu, shift


UNNAMED = "an unnamed stretch"


def _film_entry(film: dict) -> dict:
    """rack.py's film: scene starts in whole minutes. Stretches with no scene names are labelled as such, never borrowed."""
    sc = sorted(film.get("scenes") or [], key=lambda s: secs(s["t0"]))
    minutes = int(round((film.get("runtime_s") or 0) / 60)) or (secs(sc[-1]["t1"]) // 60 + 1 if sc else 0)
    out, prev = [], 0
    for s in sc:
        st = secs(s["t0"]) // 60
        if st > prev:
            out.append({"start": prev, "label": UNNAMED, "film_side": None})
        out.append({"start": st, "label": s["label"], "film_side": s.get("film_side") or None,
                    **({"credits": True} if s.get("credits") else {})})
        prev = max(prev, -(-secs(s["t1"]) // 60))
    if prev < minutes:
        out.append({"start": prev, "label": UNNAMED, "film_side": None})
    keep = {}
    for x in out:                       # two starts in one minute: the later scene stands for that minute
        keep[x["start"]] = x
    return {"id": film.get("slug") or norm_title(film["title"]).replace(" ", "-"), "title": film["title"], "min": minutes,
            "scenes": [keep[k] for k in sorted(keep)]}


def call_film(film: dict) -> dict:
    """A film not watched yet, for agents pencil_call: {title, min, scenes:[{start (minute), label, film_side}]}."""
    e = _film_entry(film)
    return {"title": e["title"], "min": e["min"], "scenes": e["scenes"]}


def _says(con, w, film: dict, private: bool = True) -> list[dict]:
    """What this person said, by film minute. private=False leaves out their Introspect answers: those were said to
    Scenapse alone, so they never ride along when someone else's lines are written. SpliceCast answers were said to the room."""
    sc = {s["id"]: secs(s["t0"]) // 60 for s in film["scenes"]}
    out = []
    if not private:
        sc = {}
    try:
        for r in con.execute("select answer, scenes, asked_scenes from ai_turns where watch_id=? and answer is not null "
                             "and coalesce(declined,0)=0 order by n", (w["id"],)):
            ids = json.loads(r["scenes"] or "[]") or json.loads(r["asked_scenes"] or "[]")
            m = min((sc[i] for i in ids if i in sc), default=None)
            if m is not None:
                out.append({"m": m, "q": r["answer"]})
    except Exception:
        pass
    try:
        for r in con.execute("select t.answer_text, t.at_s from sc_turns t join watches x on x.splice_id=t.splice_id "
                             "where x.id=? and t.answerer_id=? and t.at_s is not null and t.answer_text!=''", (w["id"], w["viewer_id"])):
            out.append({"m": int(r["at_s"] // 60), "q": r["answer_text"]})
    except Exception:
        pass
    return out


def _person(con, w, film: dict, name: str, you: bool) -> Optional[dict]:
    events = [dict(e) for e in con.execute(f"select {core.EVENT_COLS} from events where watch_id=? order by wall_ms, id", (w["id"],))]
    b = body_for(con, w, events)
    if not b.move:
        return None
    cov = film.get("coverage") or [[0, film.get("runtime_s") or 0]]
    minutes = _film_entry(film)["min"]
    mv, pu, shift = _mv_track(b, minutes, cov)
    return {"name": name, "you": you, "mv": mv, "pu": pu, "shift": shift, "says": _says(con, w, film, private=you)}


def _date(ms: int) -> str:
    return time.strftime("%a %-d %b", time.gmtime(ms / 1000))


def _first(con, viewer_id: int) -> str:
    r = con.execute("select name, watcher_name from viewers where id=?", (viewer_id,)).fetchone()
    return ((r["name"] or r["watcher_name"]) if r else "Someone").split()[0]


def splice_rack(con, s, viewer_id: int) -> Optional[dict]:
    """One Splice as a Rack with one entry: every member who has not left, this viewer as You."""
    hw = con.execute("select * from watches where id=?", (s["host_watch_id"],)).fetchone()
    film = film_for(con, hw)
    if not film:
        return None
    fe = _film_entry(film)
    people = []
    for m in con.execute("select * from splice_members where splice_id=? and left_ms is null order by joined_ms", (s["id"],)):
        w = con.execute("select * from watches where id=?", (m["watch_id"],)).fetchone()
        p = _person(con, w, film, "You" if m["viewer_id"] == viewer_id else _first(con, m["viewer_id"]), m["viewer_id"] == viewer_id)
        if p:
            people.append(p)
    if len(people) < 2 or not any(p["you"] for p in people):
        return None
    return {"films": {fe["id"]: fe}, "splices": [{"id": f"splice{s['id']}", "film": fe["id"], "date": _date(hw["started_ms"]),
                                                   "place": "", "people": people}]}


def rack_input(con, viewer_id: int, limit: int = 24) -> tuple[Optional[dict], dict]:
    """(rack, meta). One entry per film (the latest Watch of it); Watches of films with no scene map are left out and counted."""
    films, splices, left_out, seen_f = {}, [], 0, set()
    for w in con.execute("select * from watches where viewer_id=? and ended_ms is not null order by started_ms desc limit ?",
                         (viewer_id, limit)).fetchall():
        film = film_for(con, w)
        if not film:
            left_out += 1
            continue
        fe = _film_entry(film)
        if fe["id"] in seen_f:
            continue                      # rack.py keys Watches by film: the latest Watch of a film stands for it
        people = []
        sid = w["splice_id"] if "splice_id" in w.keys() else None
        if sid:
            s = con.execute("select * from splices where id=?", (sid,)).fetchone()
            r = splice_rack(con, s, viewer_id) if s else None
            if r:
                people = r["splices"][0]["people"]
        if not people:
            p = _person(con, w, film, "You", True)
            people = [p] if p else []
        if not people:
            left_out += 1
            continue
        seen_f.add(fe["id"])
        films[fe["id"]] = fe
        splices.append({"id": f"w{w['id']}", "film": fe["id"], "date": _date(w["started_ms"]), "place": "", "people": people})
    meta = {"watches": len(splices), "left_out": left_out}
    return ({"films": films, "splices": splices} if splices else None), meta
