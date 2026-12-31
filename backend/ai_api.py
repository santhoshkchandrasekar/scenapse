"""AI routes: the REelVIEW of a Watch, the Introspect, Booth asks, the Room's line, Splice lines, Overdubs, and AI status.

Additive only (contracts/api-v1.json): new routes and tables, plus two cassette fields that were null until now
(record.spoken for a single Watch, and playback). Website sign-ins only (the apps' web layer trades for one).
The agents run in the worker process (ai_runner.py) and never see tokens, the database or the recordings.

Flow for one Watch:
  the Watch ends -> POST introspect/next (question 1 is instant) -> POST introspect/answer, up to 5 questions
  -> the Introspect ends (by itself, or POST introspect/end) -> the REelVIEW job runs (about 2 minutes)
  -> stored as cassette.playback, announced as cassette.ready on /v1/events -> GET reelview or the cassette.
Every line is checked by the agents' gates and the shared voice gate again here before it is stored. Withheld lines are
never stored as readable text; the REelVIEW is re-run once, five minutes later, for those places only.
"""
from __future__ import annotations

import hashlib
import json
import logging
import os
import re
import sys
from typing import Literal, Optional

from fastapi import Body, Depends, HTTPException
from pydantic import BaseModel, Field

import app as core
import ai_store as S
import ai_adapter as A
from ai_runner import RUNNER, AGENTS, state

log = logging.getLogger("scenapse.ai")

sys.path.insert(0, str(AGENTS))
try:
    import voice_gate as VG                     # pure Python: the same rules the agents use
except Exception:                               # the agents folder is missing: AI is off anyway
    VG = None

FIRST_QUESTION = "What stayed with you?"        # introspect_graph.FIRST: asked without a model, so it is instant
WAIT_INTROSPECT_S, WAIT_BOOTH_S = 12, 30
RETRY_AFTER_MS = 5 * 60_000
# The waiting rule (Santhosh, Dec 7 2026; flows/waiting-map.md): live steps never wait, built things alert once.
PATIENCE_MS = int(os.environ.get("SCENAPSE_QUESTION_PATIENCE_S", "15")) * 1000     # a question later than this is let go
OPEN_FOLLOWUPS = ["What else stayed with you?", "Which part would you tell a friend about first?"]
OPEN_MAX_TURNS = 3                                # opening question + two open ones when there is no scene map to ask from
PHONE_WAIT_MS = int(float(os.environ.get("SCENAPSE_PHONE_WAIT_MIN", "30")) * 60_000)   # how long a late recording is waited for
SETTLE_MS = int(os.environ.get("SCENAPSE_SETTLE_S", "60")) * 1000   # chunks up to the credits arrive 30 to 40 s after them
OWED_WINDOW_MS = 48 * 3600_000                    # a cassette that could not be written is tried again for two days
OWED_BACKOFF_MS = 10 * 60_000
SPLICE_MEMBER_AFTER_MS = 10 * 60_000              # every member's lines are started this long after the film (the host's at once)
SPLICE_CUTOFF_MS = int(os.environ.get("SCENAPSE_SPLICE_CUTOFF_MIN", "30")) * 60_000   # then everyone gets what stands
READER_SERVER_PER_DAY = 30                        # film reads started by a resolve (no Watch yet), for the whole server


class Answer(BaseModel):
    n: int = Field(ge=1, le=20)
    answer: str = Field(default="", max_length=2000)
    declined: bool = False


class EndIntrospect(BaseModel):
    skipped: bool = False


class Overdub(BaseModel):
    line_id: Optional[str] = Field(default=None, min_length=1, max_length=40)
    scene_id: Optional[str] = Field(default=None, min_length=1, max_length=40)      # any scene of the film, with or without a line
    at_s: Optional[float] = Field(default=None, ge=0, le=6 * 3600)                  # a stretch the scene map does not cover
    words: str = Field(min_length=1, max_length=1000)


class Ask(BaseModel):
    question: str = Field(min_length=1, max_length=400)
    scope: Literal["watch", "rack"] = "rack"
    watch_id: Optional[int] = None


class Save(BaseModel):
    saved: bool = True


class Seen(BaseModel):
    id: Optional[int] = None
    watch_id: Optional[int] = None
    splice_id: Optional[int] = None
    all: bool = False


def _deny(msg: Optional[str]):
    if msg:
        raise HTTPException(429, msg)


def _ai_on() -> bool:
    """AI runs only with the shared voice gate loaded: no line leaves this server unchecked."""
    return VG is not None and RUNNER.status()["on"]


# ---------- the shared gate, applied once more before anything is stored ----------

def _names(W: Optional[dict] = None, rack: Optional[dict] = None) -> list[str]:
    n = []
    if W:
        n += [W["film"]] + [s["label"] for s in W["scenes"]] + [s.get("ref") or "" for s in W["scenes"]]
    if rack:
        for f in rack["films"].values():
            n += [f["title"]] + [c["label"] for c in f["scenes"]]
        n += [p["name"] for s in rack["splices"] for p in s["people"]]
    return [x for x in n if x]


def _said(W: Optional[dict] = None, rack: Optional[dict] = None) -> list[str]:
    t = [sp["text"] for sp in (W or {}).get("spoken", [])]
    if rack:
        t += [x["q"] for s in rack["splices"] for p in s["people"] for x in p.get("says", [])]
    return t


def _gate_reelview(res: dict, W: dict, targets: list) -> dict:
    if VG is None:
        return res
    T = {t["id"]: t for t in targets}
    names, said = _names(W), _said(W)
    keep, withheld = [], list(res.get("withheld") or [])
    for x in res.get("shown") or []:
        t = T.get(x.get("id"))
        if not t:
            continue
        iss = VG.check_line(x.get("line"), kind="cassette", stat=x.get("stat"), unit=x.get("unit"), footing=x.get("footing"),
                            overdub=x.get("overdub"), spoken=said, names=names, max_chars=t.get("max_chars"), max_words=t.get("max_words"))
        if iss:
            withheld.append({"id": x["id"], "slot": t["slot"], "why": ["server gate: " + i for i in iss]})
        else:
            keep.append(x)
    for i, iss in VG.check_set(keep).items():
        keep = [x for x in keep if x["id"] != i]
        withheld.append({"id": i, "slot": T[i]["slot"], "why": ["server gate: " + m for m in iss]})
    return dict(res, shown=keep, withheld=withheld)


# ---------- REelVIEW ----------

def _first_watch(con, viewer_id: int) -> bool:
    return con.execute("select count(*) from watches where viewer_id=? and ended_ms is not null", (viewer_id,)).fetchone()[0] <= 1


def _input_key(*parts) -> str:
    return hashlib.sha256(S.jdump(parts).encode()).hexdigest()[:24]


def queue_reelview(con, w, only: Optional[list] = None, merge_from: Optional[int] = None, delay_ms: int = 0) -> tuple[Optional[int], Optional[str]]:
    """(job id, why not). Builds the Watch for the agents now, so the job carries exactly what was recorded.
    A cassette whose inputs have not changed is never written again: a finished one stays, and a partial one only has its
    withheld places tried again (with the Analyst's earlier readings, so that step is not paid for twice)."""
    if not _ai_on():
        return None, "off"
    con.commit()                                  # nothing below may hold the write lock while recordings are read
    cur = S.latest(con, w["viewer_id"], "reelview", watch_id=w["id"])
    cw = S.jload(cur["work"], {}) if cur else {}
    oj = S.open_job(con, "reelview", watch_id=w["id"])
    if oj and oj["status"] == "queued" and (oj["not_before_ms"] or 0) > core.now_ms() and delay_ms == 0:
        # a retry of withheld places is waiting its five minutes, built before what changed now (an Overdub, new words):
        # it is dropped and its places join this run
        con.execute("update ai_jobs set status='cancelled', finished_ms=? where id=? and status='queued'", (core.now_ms(), oj["id"]))
        if only and cur and not cur["final"]:
            only = list(dict.fromkeys(list(only) + [x["id"] for x in cw.get("withheld") or []]))
    elif oj:
        return None, "already_queued"
    W, meta = A.watch_input(con, w)
    if W is None:
        return None, meta["why"]
    targets, why = A.targets_for(W, first_watch=_first_watch(con, w["viewer_id"]))
    key = _input_key(W, targets)
    if cur and not only and cw.get("input_key") == key:
        if cur["final"]:
            return None, "unchanged"
        only, merge_from = [x["id"] for x in cw.get("withheld") or []], cur["version"]
        if not only:
            return None, "unchanged"
    if only:
        targets = [t for t in targets if t["id"] in only]
        if not targets:
            return None, "nothing_to_retry"
    auto = bool(delay_ms and only)                # the server's own second try at withheld places: never the viewer's doing
    cap = None if auto else S.check_cap(con, w["viewer_id"], "reelview")
    if cap:
        return None, "cap"
    args = {"watch": W, "targets": targets}
    if merge_from and cw.get("readings") and cw.get("input_key") == key:
        args["readings"] = cw["readings"]            # agents that take it skip the Analyst; older ones ignore it
    jid = S.enqueue(con, "reelview", w["viewer_id"], {"fn": "run_reelview", "args": args, "input_key": key,
                                                      "why": why, "merge_from": merge_from, "auto": auto,
                                                      "meta": {k: v for k, v in meta.items() if k != "seen"}},
                    watch_id=w["id"], capped=not auto, once={"watch_id": w["id"]})
    if delay_ms:
        con.execute("update ai_jobs set not_before_ms=? where id=?", (core.now_ms() + delay_ms, jid))
    RUNNER.kick()
    return jid, None


# ---------- alerts: one per built thing, when it is whole; cleared when opened ----------

def _alert(con, viewer_id: int, kind: str, watch_id=None, splice_id=None, title: Optional[str] = None) -> bool:
    """True if this is the first alert for that thing. A second one is never made (no reminders, no second ping)."""
    before = con.total_changes
    con.execute("insert or ignore into ai_alerts(viewer_id, kind, watch_id, splice_id, title, created_ms) values(?,?,?,?,?,?)",
                (viewer_id, kind, watch_id, splice_id, title, core.now_ms()))
    if con.total_changes == before:
        return False
    core.publish(con, viewer_id, "view.updated", watch_id=watch_id, slot="alerts",
                 data={"kind": kind, "watch_id": watch_id, "splice_id": splice_id, "notify": _notify_on(con, viewer_id)})
    return True


def _notify_on(con, viewer_id: int) -> bool:
    r = con.execute("select notify from viewers where id=?", (viewer_id,)).fetchone()
    return bool(r and r["notify"])


def alerts_for(con, viewer_id: int) -> list:
    return [{"id": r["id"], "kind": r["kind"], "watch_id": r["watch_id"], "splice_id": r["splice_id"], "title": r["title"], "at_ms": r["created_ms"]}
            for r in con.execute("select * from ai_alerts where viewer_id=? and seen_ms is null order by id desc limit 50", (viewer_id,))]


def _ping_alerts(con, me, out: dict) -> None:
    """The Rack's alert record is for everyone (the website and the extension read it). A phone hears of it only when
    the viewer said yes to "Tell me when a REelVIEW is ready?": otherwise its list is empty and nothing can be posted."""
    on = _notify_on(con, me.viewer_id)
    out["notify"] = on
    alerts = alerts_for(con, me.viewer_id) if (on or me.device != "phone") else []
    if me.device == "phone" and alerts:           # each kind has its own switch (notify_api); notify is "either is on"
        try:
            import notify_api
            p = notify_api.prefs(con, me.viewer_id)
            alerts = [a for a in alerts if p["splice" if a["kind"] == "splice_ready" else "reelview"]]
        except Exception:
            pass
    out["alerts"] = alerts


_AHEAD: set = set()            # viewers whose Rack changed: the next scan makes their Booth offerings (kept out of job handlers,
_OWED_TRIED: dict = {}         # which must not read recordings while they hold the write lock). watch id -> last try, for backoff


def _cassette_whole(con, viewer_id: int, watch_id: int) -> None:
    """The REelVIEW is as whole as it will get (every line cleared, or the one retry is over): alert once, and have the
    Booth's own offerings made ahead."""
    w = con.execute("select title from watches where id=?", (watch_id,)).fetchone()
    _alert(con, viewer_id, "reelview_ready", watch_id=watch_id, title=w["title"] if w else None)
    _AHEAD.add(viewer_id)


def _ensure_rack_line(con, viewer_id: int, rack: Optional[dict], cur: Optional[dict]) -> str:
    """Queue the Room line if the Rack changed since it was written. Returns the status a page shows."""
    if rack is None or len(rack["splices"]) < 2:
        return "too_few"
    key = _rack_key(rack)
    if cur and cur.get("rack_key") == key:
        return "ready" if cur.get("line") else "withheld"
    if S.open_job(con, "rack_line", viewer_id=viewer_id):
        return "queued"
    if _failed_lately(con, "rack_line", viewer_id):
        return "failed"
    if not _ai_on() or S.check_cap(con, viewer_id, "rack_line"):
        return "off"
    S.enqueue(con, "rack_line", viewer_id, {"fn": "rack_lines", "args": {"rack": rack}, "rack_key": key}, once={"viewer_id": viewer_id})
    RUNNER.kick()
    return "queued"


def _ensure_mixtapes(con, viewer_id: int, rack: Optional[dict], cur: Optional[dict]) -> str:
    if rack is None or len(rack["splices"]) < 2:
        return "too_few"
    key = _rack_key(rack)
    if cur and cur.get("rack_key") == key:
        return "ready"
    if S.open_job(con, "mixtapes", viewer_id=viewer_id):
        return "queued"
    if _failed_lately(con, "mixtapes", viewer_id):
        return "failed"
    if not _ai_on() or S.check_cap(con, viewer_id, "mixtapes"):
        return "off"
    S.enqueue(con, "mixtapes", viewer_id, {"fn": "mixtapes", "args": {"rack": rack}, "rack_key": key}, once={"viewer_id": viewer_id})
    RUNNER.kick()
    return "queued"


def _ensure_call(con, viewer_id: int, film: dict, rack: Optional[dict]) -> str:
    """The call for a film not on the Rack yet. Needs a Rack of CALL_MIN_WATCHES."""
    if rack is None or len(rack["splices"]) < CALL_MIN_WATCHES:
        return "too_few"
    norm, key = A.norm_title(film["title"]), _rack_key(rack)
    if norm in {A.norm_title(f["title"]) for f in rack["films"].values()}:
        return "watched"
    if _call_for(con, viewer_id, norm, key):
        return "ready"
    if con.execute("select 1 from ai_jobs where kind='pencil_call' and viewer_id=? and subject=? and status in ('queued','running')",
                   (viewer_id, norm)).fetchone():
        return "queued"
    if _failed_lately(con, "pencil_call", viewer_id, subject=norm):
        return "failed"
    if not _ai_on() or S.check_cap(con, viewer_id, "pencil_call"):
        return "off"
    S.enqueue(con, "pencil_call", viewer_id, {"fn": "pencil_call", "args": {"rack": rack, "film": A.call_film(film)},
                                              "rack_key": key, "film_norm": norm}, subject=norm,
              once={"viewer_id": viewer_id, "subject": norm})
    RUNNER.kick()
    return "queued"


def _scan_ahead(con) -> None:
    """Made ahead, like recommendations: when a cassette becomes ready, the Room line and the Mixtapes are written without
    anyone asking, so they are simply there when the Booth opens. And while a Watch is running, the call for that film."""
    for vid in list(_AHEAD):
        _AHEAD.discard(vid)
        rack, _ = A.rack_input(con, vid)
        con.commit()
        _ensure_rack_line(con, vid, rack, S.latest_data(con, vid, "rack.line"))
        _ensure_mixtapes(con, vid, rack, S.latest_data(con, vid, "booth.mixtapes"))
        con.commit()
    for w in con.execute("select * from watches where ended_ms is null and started_ms>=? order by started_ms desc limit 20",
                         (core.now_ms() - 6 * 3600_000,)).fetchall():
        if w["id"] in _CALL_SEEN:
            continue
        film = A.film_for(con, w)
        if not film:
            continue                                # no map yet: looked at again on the next scan
        _CALL_SEEN.add(w["id"])
        if con.execute("select count(*) from watches where viewer_id=? and ended_ms is not null", (w["viewer_id"],)).fetchone()[0] < CALL_MIN_WATCHES:
            continue
        rack, _ = A.rack_input(con, w["viewer_id"])
        con.commit()
        _ensure_call(con, w["viewer_id"], film, rack)
        con.commit()


_CALL_SEEN: set = set()


def _scan_owed(con) -> None:
    """A cassette that is owed and not being written: the Introspect is closed, the recording has had time to arrive, and
    there is no REelVIEW (AI was off, a cap was reached, the server restarted, or the Introspect ended within a minute of
    the credits). It is started here, and the alert comes when it is whole. A failed job is left to the viewer's Try again."""
    now = core.now_ms()
    rows = con.execute(
        "select w.* from watches w join ai_introspect i on i.watch_id = w.id where i.status in ('done','skipped') "
        "and w.ended_ms is not null and w.ended_ms>=? and w.ended_ms<=? "
        "and not exists(select 1 from ai_outputs o where o.slot='reelview' and o.watch_id=w.id) "
        "and not exists(select 1 from ai_jobs j where j.kind='reelview' and j.watch_id=w.id and j.status in ('queued','running','failed')) "
        "order by w.ended_ms desc limit 20", (now - OWED_WINDOW_MS, now - SETTLE_MS)).fetchall()
    for w in rows:
        if now - _OWED_TRIED.get(w["id"], 0) < OWED_BACKOFF_MS or S.open_job(con, "introspect", watch_id=w["id"]):
            continue
        jid, why = queue_reelview(con, w)
        con.commit()
        if not jid:
            _OWED_TRIED[w["id"]] = now              # no scene map yet, nothing recorded, capped: looked at again later


# ---------- Splice lines: built for each member, released to everyone together ----------

def _splice_members(con, s) -> list:
    return [m["viewer_id"] for m in con.execute("select viewer_id from splice_members where splice_id=? and left_ms is null", (s["id"],))]


def _splice_end_ms(con, s) -> Optional[int]:
    hw = con.execute("select ended_ms from watches where id=?", (s["host_watch_id"],)).fetchone()
    return hw["ended_ms"] if hw else None


def splice_released(con, s) -> Optional[dict]:
    r = con.execute("select * from ai_splice_release where splice_id=?", (s["id"],)).fetchone()
    return {"released_ms": r["released_ms"], "why": r["why"]} if r else None


def _release_splice(con, s, why: str) -> None:
    before = con.total_changes
    con.execute("insert or ignore into ai_splice_release(splice_id, released_ms, why) values(?,?,?)", (s["id"], core.now_ms(), why))
    if con.total_changes == before:
        return
    hw = con.execute("select title from watches where id=?", (s["host_watch_id"],)).fetchone()
    for vid in _splice_members(con, s):             # everyone hears at the same time
        _alert(con, vid, "splice_ready", splice_id=s["id"], title=hw["title"] if hw else None)
        core.publish(con, vid, "view.updated", slot="splice.lines", data={"splice_id": s["id"], "released": True})
    log.info("splice %s released (%s)", s["id"], why)


def _splice_progress(con, s) -> tuple[int, int]:
    ms = _splice_members(con, s)
    return sum(1 for v in ms if S.latest(con, v, "splice.lines", splice_id=s["id"])), len(ms)


def _maybe_release(con, s) -> Optional[dict]:
    rel = splice_released(con, s)
    if rel:
        return rel
    end = _splice_end_ms(con, s)
    if end is None:
        return None
    have, of = _splice_progress(con, s)
    if of and have >= of:
        _release_splice(con, s, "all")
    elif core.now_ms() >= end + SPLICE_CUTOFF_MS:
        _release_splice(con, s, "cutoff")
    return splice_released(con, s)


def _on_reelview(con, job, ok: bool, res: dict) -> None:
    if not ok:
        p = S.jload(job["payload"], {})
        if p.get("auto") and job["watch_id"]:      # the one retry failed: the cassette stands as it is, and that is told once
            _cassette_whole(con, job["viewer_id"], job["watch_id"])
        return
    p = S.jload(job["payload"], {})
    W, targets, why = p["args"]["watch"], p["args"]["targets"], p.get("why") or {}
    res = _gate_reelview(res, W, targets)
    all_targets, shown, readings = targets, res["shown"], dict(res.get("readings") or {})
    if p.get("merge_from"):                       # a re-run of withheld places: keep the earlier lines for everything else
        prev = con.execute("select work from ai_outputs where viewer_id=? and slot='reelview' and watch_id=? and version=?",
                           (job["viewer_id"], job["watch_id"], p["merge_from"])).fetchone()
        pw = S.jload(prev["work"], {}) if prev else {}
        if pw:
            redo = {t["id"] for t in targets}
            all_targets = pw["targets"]
            why = dict(pw.get("why") or {}, **why)
            readings = dict(pw.get("readings") or {}, **readings)
            shown = [x for x in pw.get("shown", []) if x["id"] not in redo] + shown
            clash = VG.check_set(shown) if VG else {}
            for i in clash:
                if i in redo:
                    shown = [x for x in shown if x["id"] != i]
                    res["withheld"].append({"id": i, "why": ["server gate: " + m for m in clash[i]]})
    final = not res["withheld"]
    merged = dict(res, shown=shown)
    made = core.now_ms()
    data = A.shape_reelview(W, all_targets, why, merged, made, 0)
    version = S.store(con, job["viewer_id"], "reelview", data, work={"input_key": p.get("input_key"), "targets": all_targets, "why": why, "shown": shown,
                      "withheld": res["withheld"], "readings": readings, "watch": W, "meta": p.get("meta"),
                      "job": job["id"], "ms": res.get("ms")}, final=final, watch_id=job["watch_id"])
    core.publish(con, job["viewer_id"], "cassette.ready", watch_id=job["watch_id"], slot="reelview", version=str(version),
                 data={"final": final, "withheld": len(res["withheld"])})
    retry = None
    if not final and not p.get("merge_from"):     # once: try the withheld places again in five minutes
        w = con.execute("select * from watches where id=?", (job["watch_id"],)).fetchone()
        if w:
            retry, _ = queue_reelview(con, w, only=[x["id"] for x in res["withheld"]], merge_from=version, delay_ms=RETRY_AFTER_MS)
    if not retry:                                 # whole, or as whole as it will get: one alert, never before the retry
        _cassette_whole(con, job["viewer_id"], job["watch_id"])


def reelview_state(con, w) -> dict:
    out = S.latest(con, w["viewer_id"], "reelview", watch_id=w["id"])
    job = S.last_job(con, "reelview", watch_id=w["id"])
    intro = con.execute("select status from ai_introspect where watch_id=?", (w["id"],)).fetchone()
    d = {"watch_id": w["id"], "status": None, "playback": None, "version": None, "ai": RUNNER.status()["why"]}
    if out:
        d.update(status="ready" if out["final"] else "partial", playback=S.jload(out["data"]), version=out["version"])
        _add_scene_words(con, w, d["playback"])
        if job and job["status"] == "running" or (job and job["status"] == "queued" and (job["not_before_ms"] or 0) <= core.now_ms()):
            d["status"] = "updating"
        elif job and job["status"] == "queued":
            d["retry_at_ms"] = job["not_before_ms"]      # withheld places are tried once more then
    elif job and job["status"] in ("queued", "running"):
        d["status"] = job["status"]
    elif job and job["status"] == "failed":
        d.update(status="failed", error=job["error_code"])
    elif w["ended_ms"] is None:
        d["status"] = "recording"
    elif not intro or intro["status"] == "open":
        d["status"] = "waiting_introspect"
    elif not _ai_on():
        d["status"] = "off"
    else:
        W, meta = A.watch_input(con, w)
        d["status"] = meta["why"] if W is None else "none"
        if d["status"] == "no_scenes" and _reader_open(con, w):
            d["status"] = "reading_film"            # the REelVIEW starts by itself when the map is ready
        if d["status"] == "no_body" and core.now_ms() - w["ended_ms"] < PHONE_WAIT_MS and \
                con.execute("select 1 from tokens where viewer_id=? and device='phone' limit 1", (w["viewer_id"],)).fetchone():
            d["status"] = "waiting_phone"           # the phone's recording has not arrived yet; it is looked for every minute
    if d["status"] in ("off", "none", "no_scenes", "waiting_phone") and w["ended_ms"] is not None and intro and intro["status"] != "open" \
            and core.now_ms() - w["ended_ms"] < OWED_WINDOW_MS:
        d["later"] = True                           # kept: it is written when it can be, and the alert comes then
    return d


def _add_scene_words(con, w, pb) -> None:
    """Words the viewer laid on a scene or a stretch after the cassette was written: the latest per place, added to what is
    served so they show without a new run. A look-up: no model is called."""
    if not isinstance(pb, dict):
        return
    try:
        rows = con.execute("select line_id, words from ai_overdubs where id in (select max(id) from ai_overdubs where watch_id=? "
                           "and (line_id like 'scene:%' or line_id like 'at:%') group by line_id) order by id", (w["id"],)).fetchall()
    except Exception:          # table not made yet
        return
    sp = pb.setdefault("spoken", [])
    for r in rows:
        kind, _, ref = r["line_id"].partition(":")
        if kind == "scene":
            if not any(x.get("scene_id") == ref and x.get("words") == r["words"] for x in sp):
                sp.append({"scene_id": ref, "words": r["words"]})
        elif not any(x.get("at_s") == int(ref) for x in sp):
            sp.append({"scene_id": None, "at_s": int(ref), "words": r["words"]})


# ---------- Introspect ----------

def _turns(con, watch_id: int) -> list:
    return con.execute("select * from ai_turns where watch_id=? order by n", (watch_id,)).fetchall()


def _film_spans(con, w) -> dict:
    """{scene id: (start s, end s)} from the film's scene map, {} when there is none. A look-up: no model is called."""
    try:
        film = A.film_for(con, w)
        return {x["id"]: (A.secs(x["t0"]), A.secs(x["t1"])) for x in (film or {}).get("scenes") or []}
    except Exception:
        return {}


def _span(ids, spans: dict) -> Optional[dict]:
    """Where a set of scenes sits on the film: {scene_ids, t0_s, t1_s}, or None when none of them is on the map."""
    ids = [i for i in ids or [] if i in spans]
    if not ids:
        return None
    return {"scene_ids": ids, "t0_s": min(spans[i][0] for i in ids), "t1_s": max(spans[i][1] for i in ids)}


def _turn_json(r, spans: Optional[dict] = None) -> dict:
    """`at`: the place the question asks about. `said_at`: the scenes the answer was placed on, one entry each (null until
    it is placed, [] when it is about no scene). Both are for pinning the turn on the Spoken reel while the viewer answers."""
    spans = spans or {}
    placed = S.jload(r["scenes"], None) if r["scenes"] is not None else None
    return {"n": r["n"], "question": r["question"], "about": r["about"], "answer": r["answer"],
            "declined": None if r["declined"] is None else bool(r["declined"]), "answered": r["answered_ms"] is not None,
            "at": _span(S.jload(r["asked_scenes"], []), spans),
            "said_at": None if placed is None else [x for x in (_span([i], spans) for i in placed) if x]}


def _intro_json(con, w) -> dict:
    i = con.execute("select * from ai_introspect where watch_id=?", (w["id"],)).fetchone()
    ts = _turns(con, w["id"])
    open_q = next((t for t in ts if t["answered_ms"] is None), None)
    job = _question_job(con, w["id"])
    st = i["status"] if i else "not_started"
    if st == "open" and not open_q:
        st = "thinking" if job else "open"
    spans = _film_spans(con, w) if ts else {}
    return {"watch_id": w["id"], "status": st, "done": bool(i and i["status"] in ("done", "skipped")),
            "turn": _turn_json(open_q, spans) if open_q else None, "turns": [_turn_json(t, spans) for t in ts],
            "film_s": max((b for _, b in spans.values()), default=None),      # the map's last second, to turn t0_s into a position
            "of_at_most": 5, "ai": RUNNER.status()["why"]}


def _end_introspect(con, w, status: str = "done") -> None:
    con.execute("update ai_introspect set status=?, ended_ms=? where watch_id=? and status='open'", (status, core.now_ms(), w["id"]))
    core.publish(con, w["viewer_id"], "view.updated", watch_id=w["id"], slot="introspect", data={"done": True})
    con.commit()
    if status == "done":
        _refill_splice_lines(con, w)
    if _place_unplaced(con, w):
        return                                    # the REelVIEW starts when those answers have their scenes (_on_introspect)
    if w["ended_ms"] is not None and core.now_ms() - w["ended_ms"] < SETTLE_MS:
        return                                    # the phone's last chunks are still arriving: _scan_owed starts it within a minute
    queue_reelview(con, w)


def _refill_splice_lines(con, w) -> None:
    """A Splice member whose lines were written before they said anything: once their Introspect is done, their own lines
    are written once more, now with their words. Nobody else's lines change, and there is no second alert."""
    if not con.execute("select 1 from ai_turns where watch_id=? and answered_ms is not null and coalesce(declined, 0)=0 "
                       "and coalesce(answer, '')<>'' limit 1", (w["id"],)).fetchone():
        return
    try:
        rows = con.execute("select s.* from splice_members m join splices s on s.id = m.splice_id "
                           "where m.watch_id=? and m.viewer_id=? and m.left_ms is null", (w["id"], w["viewer_id"])).fetchall()
    except Exception:                               # no Splice tables
        return
    for s in rows:
        if S.latest(con, w["viewer_id"], "splice.lines", splice_id=s["id"]):
            queue_splice_lines(con, s, w["viewer_id"])
            con.commit()


_GROUP_WORDS = {2: ("both", "two"), 3: ("three",), 4: ("four",), 5: ("five",), 6: ("six",), 7: ("seven",), 8: ("eight",)}


def _leans_on(text, name: Optional[str], was_n: int) -> bool:
    """True when a stored Splice line names the person who is gone, or counts the group as it was with them."""
    t = (text or "").lower()
    if name and re.search(r"(?<![a-z])" + re.escape(name.lower()) + r"(?![a-z])", t):
        return True
    return any(re.search(r"\b" + w + r"\b", t) for w in _GROUP_WORDS.get(was_n, ()))


def splice_member_gone(con, splice_id: int, viewer_id: int, name: Optional[str] = None) -> dict:
    """Someone's Reel is gone from a Splice that stays (they deleted their Watch, or left). Costs nothing: no job is
    queued and no model is called (Santhosh, Dec 12 2026: a delete must not cost money). The caller holds the transaction.

    - Everything written for the person who is gone goes: their lines, their jobs, their alert.
    - The others keep the lines they already have, minus every line that names that person or counts the group as it
      was with them ("the three of you"). A line about the whole room that names nobody stays: what held everyone
      also held everyone who is left. With one person left there is no Splice to describe, so their lines go too.
    - Jobs still waiting or running for this Splice are cancelled (they were built from that Reel), and every job
      loses its input, which held it. No job row is deleted, so what each one cost stays on the books.
    - The release and the others' alerts stand: nobody is told twice.
    Lines are written afresh only by what already writes them: a first open by someone who never had lines, or a
    member finishing their own Introspect."""
    name = name if name is not None else A._first(con, viewer_id)
    if not name or name in ("You", "Someone"):
        name = None
    left = [m["viewer_id"] for m in con.execute("select viewer_id from splice_members where splice_id=? and left_ms is null "
                                                "and viewer_id!=?", (splice_id, viewer_id))]
    was_n, out = len(left) + 1, {"members": len(left), "kept": 0, "dropped": 0}
    con.execute("delete from ai_outputs where splice_id=? and viewer_id=?", (splice_id, viewer_id))
    con.execute("delete from ai_alerts where splice_id=? and viewer_id=?", (splice_id, viewer_id))
    # No job row is deleted: the daily limits and the dollar ceiling are counted from them. Waiting and running ones are
    # cancelled (a cancelled job is never counted and its late answer is dropped); every one loses its input.
    con.execute("update ai_jobs set status='cancelled', finished_ms=? where splice_id=? and status in ('queued','running')",
                (core.now_ms(), splice_id))
    con.execute("update ai_jobs set payload='{}' where splice_id=?", (splice_id,))
    for vid in left:
        cur = S.latest(con, vid, "splice.lines", splice_id=splice_id)
        if not cur:
            continue
        if len(left) < 2:
            con.execute("delete from ai_outputs where splice_id=? and viewer_id=? and slot='splice.lines'", (splice_id, vid))
            core.publish(con, vid, "view.updated", slot="splice.lines", data={"splice_id": splice_id})
            continue
        data = S.jload(cur["data"], {})
        sh, n0 = dict(data.get("lines") or {}), 0
        if sh.get("headline"):
            n0 += 1
            if _leans_on((sh["headline"] or {}).get("line") if isinstance(sh["headline"], dict) else sh["headline"], name, was_n):
                sh["headline"] = None
        for k in ("syncs", "asyncs"):
            n0 += len(sh.get(k) or [])
            sh[k] = [x for x in sh.get(k) or [] if not _leans_on(x.get("line") if isinstance(x, dict) else x, name, was_n)]
        n0 += len(sh.get("splicecast") or [])
        same = lambda a: bool(name) and str(a or "").strip().lower() == name.lower()  # noqa: E731
        sh["splicecast"] = [x for x in sh.get("splicecast") or []
                            if not same(x.get("for")) and not same(x.get("about")) and not _leans_on(x.get("question"), name, was_n)]
        n1 = (1 if sh.get("headline") else 0) + sum(len(sh.get(k) or []) for k in ("syncs", "asyncs", "splicecast"))
        keep = S.CURRENT.set((cur["job_id"], cur["prov"]))     # trimmed by code: the lines left are still the old job's
        try:
            v = S.store(con, vid, "splice.lines", {k: x for k, x in dict(data, lines=sh).items() if k != "version"},
                        work={"trimmed": n0 - n1, "why": "a member's Reel left the Splice"}, final=bool(cur["final"]), splice_id=splice_id)
        finally:
            S.CURRENT.reset(keep)
        con.execute("delete from ai_outputs where splice_id=? and viewer_id=? and slot='splice.lines' and version<?", (splice_id, vid, v))
        core.publish(con, vid, "view.updated", slot="splice.lines", version=str(v), data={"splice_id": splice_id})
        out["kept"] += n1
        out["dropped"] += n0 - n1
    log.info("splice %s: a member's Reel left, %s lines kept, %s dropped, no job queued", splice_id, out["kept"], out["dropped"])
    return out


def _place_unplaced(con, w) -> int:
    """Answers given while the film had no scene map (open questions) have no scenes yet. Once the map exists each is
    placed, without asking anything. Returns how many placements were started. scenes is null only for an answer
    no model has looked at, so each is placed once."""
    rows = con.execute("select * from ai_turns where watch_id=? and answered_ms is not null and coalesce(declined, 0)=0 "
                       "and answer is not null and scenes is null order by n", (w["id"],)).fetchall()
    if not rows or not _ai_on():
        return 0
    W, _ = A.watch_input(con, w)
    if W is None:
        return 0
    n = 0
    for t in rows:
        if S.check_cap(con, w["viewer_id"], "introspect"):
            break
        S.enqueue(con, "introspect", w["viewer_id"], {"fn": "introspect_answer", "place_only": True,
                                                      "args": {"watch": W, "answer": t["answer"], "asked_scenes": [], "covered": []}},
                  watch_id=w["id"], ref_id=t["id"])
        n += 1
    if n:
        con.commit()
        RUNNER.kick()
    return n


def _question_job(con, watch_id: int):
    """The open job that is writing a question for this Watch (placements of earlier answers do not count)."""
    for j in con.execute("select * from ai_jobs where kind='introspect' and watch_id=? and status in ('queued','running') order by id", (watch_id,)):
        if not S.jload(j["payload"], {}).get("place_only"):
            return j
    return None


def _hist(ts) -> list:
    return [{"q": x["question"], "a": x["answer"] or "", "declined": bool(x["declined"])} for x in ts]


def _over(ts, limit: int = 5) -> bool:
    """Stop asking: the limit, or the viewer has stopped answering (the shared gate's rule when it has one)."""
    if len(ts) >= limit:
        return True
    f = getattr(VG, "introspect_over", None) if VG else None
    if f:
        return bool(f(_hist(ts), max_questions=limit))
    return len(ts) >= 2 and sum(1 for t in ts if t["declined"] or not t["answer"]) >= 2


def _open_or_end(con, w) -> None:
    """No model and no scene map needed: the next open question is on screen at once, or the Introspect closes.
    Used when the film is not read yet, when AI is off or capped, and when a written question is late or failed.
    The words given are kept exactly and reach the REelVIEW like any other answer."""
    ts = _turns(con, w["id"])
    if any(t["answered_ms"] is None for t in ts):
        return
    asked = [t["question"] for t in ts]
    if not _over(ts, OPEN_MAX_TURNS) and sum(1 for q in asked if q in OPEN_FOLLOWUPS) < len(OPEN_FOLLOWUPS):
        for q in OPEN_FOLLOWUPS:
            if q not in asked and not _question_issues(q, asked):
                con.execute("insert or ignore into ai_turns(watch_id, viewer_id, n, question, about, asked_scenes, asked_ms) values(?,?,?,?,?,?,?)",
                            (w["id"], w["viewer_id"], len(asked) + 1, q, None, "[]", core.now_ms()))
                core.publish(con, w["viewer_id"], "view.updated", watch_id=w["id"], slot="introspect", data={"n": len(asked) + 1})
                return
    _end_introspect(con, w)


def _unstick_introspect(con, w) -> None:
    """A question being written for longer than PATIENCE_MS is let go: the viewer gets an open one now, or the close."""
    i = con.execute("select status from ai_introspect where watch_id=?", (w["id"],)).fetchone()
    if not i or i["status"] != "open":
        return
    job = _question_job(con, w["id"])
    if not job or core.now_ms() - job["created_ms"] < PATIENCE_MS:
        return
    con.execute("update ai_jobs set status='cancelled', finished_ms=? where id=? and status in ('queued','running')", (core.now_ms(), job["id"]))
    log.warning("introspect question for watch %s was late (job %s): moved on", w["id"], job["id"])
    _open_or_end(con, w)


def _on_introspect(con, job, ok: bool, res: dict) -> None:
    w = con.execute("select * from watches where id=?", (job["watch_id"],)).fetchone()
    if not w:
        return
    p = S.jload(job["payload"], {})
    nxt = None
    if ok:
        if p.get("fn") == "introspect_turn":
            a = res.get("answer") or {}
            con.execute("update ai_turns set scenes=?, declined=?, scenes_job_id=? where id=?",
                        (S.jdump(a.get("scenes") or []), 1 if a.get("declined") else 0, job["id"], job["ref_id"]))
            nxt = res.get("next") or {}
        else:
            nxt = res
    if job["status"] == "cancelled":
        return                                    # it was late and the viewer was moved on
    if p.get("place_only"):                       # an earlier answer getting its scenes; nothing is asked
        con.execute("update ai_turns set scenes=?, scenes_job_id=? where id=? and scenes is null",
                    (S.jdump((res.get("scenes") or []) if ok else []), job["id"] if ok else None, job["ref_id"]))
        core.publish(con, w["viewer_id"], "view.updated", watch_id=w["id"], slot="introspect", data={"placed": True})   # said_at is there now
        left = con.execute("select count(*) from ai_jobs where kind='introspect' and watch_id=? and status in ('queued','running') and id!=?",
                           (w["id"], job["id"])).fetchone()[0]
        i = con.execute("select status from ai_introspect where watch_id=?", (w["id"],)).fetchone()
        if not left and i and i["status"] != "open" and not S.open_job(con, "reelview", watch_id=w["id"]) \
                and core.now_ms() - (w["ended_ms"] or 0) >= SETTLE_MS:
            con.commit()
            queue_reelview(con, w)
        return
    if not ok:
        _open_or_end(con, w)                      # a failed question: an open one now, or the close. Never a dead screen
        return
    if not nxt or nxt.get("done") or not nxt.get("question"):
        _end_introspect(con, w)                   # finished or withheld: the Introspect ends here, gracefully
        return
    q = nxt["question"]
    asked = [t["question"] for t in _turns(con, w["id"])]
    if _question_issues(q, asked):
        log.warning("introspect question failed the server gate: %s", _question_issues(q, asked))
        _open_or_end(con, w)
        return
    n = len(asked) + 1
    job_id, prov = S.stamp()                      # the job that wrote this question, and what made it
    con.execute("insert or ignore into ai_turns(watch_id, viewer_id, n, question, about, asked_scenes, asked_ms, job_id, prov) "
                "values(?,?,?,?,?,?,?,?,?)",
                (w["id"], w["viewer_id"], n, q, nxt.get("about"), S.jdump(nxt.get("asked_scenes") or []), core.now_ms(), job_id, prov))
    core.publish(con, w["viewer_id"], "view.updated", watch_id=w["id"], slot="introspect", data={"n": n})


def _covered(ts) -> list:
    c = set()
    for t in ts:
        c |= set(S.jload(t["asked_scenes"], []) or []) | set(S.jload(t["scenes"], []) or [])
    return sorted(c)


# ---------- Booth ----------

def _ask_json(r) -> dict:
    a = S.jload(r["answer"], None)
    return {"id": r["id"], "question": r["question"], "scope": r["scope"], "watch_id": r["watch_id"], "status": r["status"],
            "answer": a, "saved": r["saved_ms"] is not None, "created_ms": r["created_ms"], "done_ms": r["done_ms"]}


def _rack_watch_ids(rack: Optional[dict]) -> tuple[dict, dict]:
    """(film id -> watch id, film title -> watch id) for the Rack the agents read: one Watch stands for each film."""
    by_id, by_title = {}, {}
    for sp in (rack or {}).get("splices") or []:
        try:
            wid = int(str(sp.get("id") or "")[1:])
        except ValueError:
            continue
        by_id[sp.get("film")] = wid
        t = ((rack.get("films") or {}).get(sp.get("film")) or {}).get("title")
        if t:
            by_title[t] = wid
    return by_id, by_title


def _hms_s(t) -> Optional[int]:
    try:
        x = [int(v) for v in str(t).split(":")]
    except ValueError:
        return None
    return x[0] * 3600 + x[1] * 60 + x[2] if len(x) == 3 else None


def _place_evidence(shown: dict, job, args: dict) -> None:
    """Each evidence card says which Watch it is from, so a page never has to match by film title.
    A Watch card's `at` is a film-clock string; `at_s` is the same in seconds."""
    _, by_title = _rack_watch_ids(args.get("rack"))
    for e in shown.get("evidence") or []:
        if not isinstance(e, dict):
            continue
        if args.get("scope") == "watch":
            e["watch_id"] = job["watch_id"]
            if _hms_s(e.get("at")) is not None:
                e["at_s"] = _hms_s(e.get("at"))
        else:
            e["watch_id"] = by_title.get(e.get("film"))


def _rack_card(shown: dict, rack: dict) -> None:
    """What the Room's card draws beside the line: each evidence film's Watch, the count as two whole numbers, the Watches
    counted where it did not happen, and the words of the line to light. Anything that does not check out is dropped,
    so the card falls back to the plain stat and unit."""
    _, by_title = _rack_watch_ids(rack)
    for e in shown.get("evidence") or []:
        if isinstance(e, dict):
            e["watch_id"] = by_title.get(e.get("film"))
    c, ok = shown.get("count"), None
    if isinstance(c, dict):
        try:
            n, of = int(c.get("n")), int(c.get("of"))
            what = str(c.get("what") or "").strip()
            if 0 < n <= of <= 99 and re.fullmatch(r"[A-Za-z]{2,14}(?: [A-Za-z]{2,12})?", what):
                ok = {"n": n, "of": of, "what": what}
        except (TypeError, ValueError):
            ok = None
    shown["count"] = ok
    held = {e.get("watch_id") for e in shown.get("evidence") or [] if isinstance(e, dict)}
    miss = []
    for t in shown.get("missed") or []:
        wid = by_title.get(t) if isinstance(t, str) else None
        if wid and wid not in held and wid not in miss:
            miss.append(wid)
    shown["missed"] = miss[:max(0, ok["of"] - ok["n"])] if ok else []
    k = shown.get("key")
    shown["key"] = k if isinstance(k, str) and 0 < len(k) <= 40 and k in (shown.get("line") or "") else None


def _question_issues(q: str, asked=()) -> list:
    """The shared gate's question check, plus the house words it does not look for in questions (never "moment")."""
    if not VG:
        return []
    iss = list(VG.check_question(q, asked=asked))
    m = re.search(r"\b(?:" + VG.RETIRED + r")\b", VG.outside_quotes(q or ""), re.I) if getattr(VG, "RETIRED", None) else None
    if m and not any("retired" in i for i in iss):
        iss.append(f'style: retired word "{m.group(0)}"')
    return iss


def _on_booth(con, job, ok: bool, res: dict) -> None:
    p = S.jload(job["payload"], {})
    args = p.get("args") or {}
    shown = res.get("shown") if ok else None
    if shown and VG:
        iss = VG.check_line(shown.get("line"), kind="booth", stat=shown.get("stat"), unit=shown.get("unit"),
                            spoken=_said(args.get("watch"), args.get("rack")), names=_names(args.get("watch"), args.get("rack")))
        if iss:
            log.warning("booth answer withheld by the server gate: %s", iss)
            shown = None
    if shown:
        _place_evidence(shown, job, args)
    st = "answered" if shown else ("failed" if not ok else "withheld")
    job_id, prov = S.stamp()
    con.execute("update ai_asks set status=?, answer=?, done_ms=?, job_id=?, prov=? where id=?",
                (st, S.jdump(shown) if shown else None, core.now_ms(), job_id, prov, job["ref_id"]))
    core.publish(con, job["viewer_id"], "view.updated", watch_id=job["watch_id"], slot="booth", version=str(job["ref_id"]), data={"ask_id": job["ref_id"], "status": st})


# ---------- Room line and Splice lines ----------

def _rack_key(rack: dict) -> str:
    """Changes whenever anything the agents would read changes (a new Watch, new words from an Introspect)."""
    return _input_key(rack)


def _on_rack_line(con, job, ok: bool, res: dict) -> None:
    if not ok:
        return
    p = S.jload(job["payload"], {})
    rack = p["args"]["rack"]
    shown = res.get("shown")
    if shown and VG and VG.check_line(shown.get("line"), kind="rack", stat=shown.get("stat"), unit=shown.get("unit"),
                                      spoken=_said(None, rack), names=_names(None, rack), max_words=14):
        shown = None
    if shown:
        _rack_card(shown, rack)
    v = S.store(con, job["viewer_id"], "rack.line", {"line": shown, "rack_key": p.get("rack_key"), "watches": len(rack["splices"])},
                work={"withheld": res.get("withheld")}, final=bool(shown))
    core.publish(con, job["viewer_id"], "view.updated", slot="rack.line", version=str(v))


def _on_splice_lines(con, job, ok: bool, res: dict) -> None:
    if not ok:
        return
    p = S.jload(job["payload"], {})
    rack = p["args"]["rack"]
    sh = res.get("shown") or None
    dropped = []
    if sh and VG:
        names, said = _names(None, rack), _said(None, rack)

        def fine(x, k="splice"):
            iss = VG.check_line(x.get("line"), kind=k, stat=x.get("stat"), unit=x.get("unit"), spoken=said, names=names)
            if iss:
                dropped.append(iss)
            return not iss
        if sh.get("headline") and not fine(sh["headline"]):
            sh["headline"] = None
        sh["syncs"] = [x for x in sh.get("syncs") or [] if fine(x)]
        sh["asyncs"] = [x for x in sh.get("asyncs") or [] if fine(x)]
        keep = []
        for x in sh.get("splicecast") or []:
            iss = VG.check_question(x.get("question"))
            if iss:
                dropped.append(iss)
            else:
                keep.append(x)
        sh["splicecast"] = keep
    v = S.store(con, job["viewer_id"], "splice.lines", {"lines": sh}, work={"withheld": res.get("withheld"), "dropped": dropped},
                final=bool(sh) and not dropped, splice_id=job["splice_id"])
    sp = con.execute("select * from splices where id=?", (job["splice_id"],)).fetchone()
    if sp and _maybe_release(con, sp):             # the last one in releases it for everyone; before that nobody is told
        core.publish(con, job["viewer_id"], "view.updated", slot="splice.lines", version=str(v), data={"splice_id": job["splice_id"]})


def _failed_lately(con, kind: str, viewer_id: int, splice_id=None, subject=None) -> bool:
    """True for ten minutes after this kind of job failed for good, so a page that polls does not queue it again each time."""
    j = S.last_job(con, kind, viewer_id=viewer_id, splice_id=splice_id, subject=subject)
    return bool(j and j["status"] == "failed" and core.now_ms() - (j["finished_ms"] or j["created_ms"]) < 600_000)


# ---------- Booth extras: Mixtapes and the pre-Watch call ----------

MIX_FALLBACK = {"still": "The long stretches", "before": "Before you said it", "last": "Endings"}
CALL_MIN_WATCHES = 3


def _on_mixtapes(con, job, ok: bool, res: dict) -> None:
    if not ok:
        return
    p = S.jload(job["payload"], {})
    rack = p["args"]["rack"]
    tapes = res.get("shown") or []
    if VG:
        for t in tapes:
            if VG.check_line(t.get("title"), kind="rack", names=_names(None, rack), max_words=6):
                t["title"], t["title_by"] = MIX_FALLBACK.get(t.get("id"), "A Mixtape"), "fallback"
    by_id, _ = _rack_watch_ids(rack)
    for t in tapes:
        for x in t.get("tracks") or []:
            if isinstance(x, dict):
                x["watch_id"] = by_id.get(x.get("film"))
    v = S.store(con, job["viewer_id"], "booth.mixtapes", {"tapes": tapes, "rack_key": p.get("rack_key")}, work={"withheld": res.get("withheld")})
    core.publish(con, job["viewer_id"], "view.updated", slot="booth.mixtapes", version=str(v))


def _on_pencil_call(con, job, ok: bool, res: dict) -> None:
    if not ok:
        return
    p = S.jload(job["payload"], {})
    sh = res.get("shown") or {}
    v = S.store(con, job["viewer_id"], "booth.call", {"film": p.get("film_norm"), "title": p["args"]["film"]["title"],
                                                      "rack_key": p.get("rack_key"), "marks": sh.get("marks") or [], "reason": sh.get("reason")},
                work={"kinds_seen": sh.get("kinds_seen"), "withheld": res.get("withheld")})
    core.publish(con, job["viewer_id"], "view.updated", slot="booth.call", version=str(v), data={"film": p.get("film_norm")})


def _call_for(con, viewer_id: int, norm: str, key: str) -> Optional[dict]:
    for r in con.execute("select data from ai_outputs where viewer_id=? and slot='booth.call' order by id desc limit 40", (viewer_id,)):
        d = S.jload(r["data"], {})
        if d.get("film") == norm and d.get("rack_key") == key:
            return d
    return None


def queue_splice_lines(con, s, viewer_id: int) -> tuple[Optional[int], str]:
    """(job id, status). Lines for one Splice as one member reads them."""
    if S.open_job(con, "splice_lines", splice_id=s["id"], viewer_id=viewer_id):
        return None, "queued"
    hw = con.execute("select ended_ms from watches where id=?", (s["host_watch_id"],)).fetchone()
    if not hw or hw["ended_ms"] is None:
        return None, "recording"
    if _failed_lately(con, "splice_lines", viewer_id, splice_id=s["id"]):
        return None, "failed"
    if not _ai_on() or S.check_cap(con, viewer_id, "splice_lines"):
        return None, "off"
    rack = A.splice_rack(con, s, viewer_id)
    if rack is None:
        return None, "no_scenes"
    jid = S.enqueue(con, "splice_lines", viewer_id, {"fn": "splice_lines", "args": {"rack": rack, "film": next(iter(rack["films"]))}},
                    splice_id=s["id"], once={"splice_id": s["id"], "viewer_id": viewer_id})
    RUNNER.kick()
    return jid, "queued"


def _scan_splices(con) -> None:
    """Every minute while AI is on: a Splice whose film ended in the last hour gets its host's lines written without anyone
    asking, so the SpliceCast questions are there when people open it. (Not in the route that ends the Watch: reading three
    recordings there would hold up the host's player.)"""
    try:
        rows = con.execute("select s.* from splices s join watches w on w.id = s.host_watch_id where w.ended_ms is not null and w.ended_ms>=? "
                           "order by w.ended_ms desc limit 10", (core.now_ms() - 3600_000,)).fetchall()
    except Exception:                               # no Splice tables
        return
    now = core.now_ms()
    for s in rows:
        hv = s["host_viewer_id"]
        end = _splice_end_ms(con, s) or now
        for vid in _splice_members(con, s):
            if vid != hv and now < end + SPLICE_MEMBER_AFTER_MS:
                continue                            # the room is still talking (SpliceCast): members' lines start a little later
            if S.latest(con, vid, "splice.lines", splice_id=s["id"]) or S.last_job(con, "splice_lines", splice_id=s["id"], viewer_id=vid):
                continue
            queue_splice_lines(con, s, vid)
            con.commit()
        _maybe_release(con, s)


def splicecast_questions(con, s) -> list[dict]:
    """AI-written SpliceCast questions for one Splice, as [{asker_id, target_id, text}], from the host's stored lines.
    Empty until those lines exist (about a minute after the film ends). A name two members share is left out, never guessed.
    For splice_api._deal: these replace the code-written cards; dealing and turns stay as they are."""
    d = S.latest_data(con, s["host_viewer_id"], "splice.lines", splice_id=s["id"]) or {}
    qs = ((d.get("lines") or {}).get("splicecast")) or []
    names: dict = {}
    for m in con.execute("select viewer_id from splice_members where splice_id=? and left_ms is null", (s["id"],)):
        n = "You" if m["viewer_id"] == s["host_viewer_id"] else A._first(con, m["viewer_id"])
        names.setdefault(n, []).append(m["viewer_id"])
    one = {n: v[0] for n, v in names.items() if len(v) == 1}
    out = []
    for q in qs:
        a, t = one.get(q.get("for")), one.get(q.get("about"))
        if a and t and a != t and q.get("question"):
            out.append({"asker_id": a, "target_id": t, "text": q["question"]})
    return out


# ---------- cassette ----------

def _cassette(con, w, out: dict) -> None:
    """Fill the two fields that were null: the REelVIEW (playback) and, for a single Watch, the Introspect as Spoken."""
    try:
        d = S.latest_data(con, w["viewer_id"], "reelview", watch_id=w["id"])
        if d:
            out["playback"] = d
        if out["record"].get("spoken") is None:
            ts = [t for t in _turns(con, w["id"]) if t["answer"] and not t["declined"]]
            if ts:
                out["record"]["spoken"] = {"from": "introspect", "answers": [
                    {"n": t["n"], "question": t["question"], "answer": t["answer"], "scenes": S.jload(t["scenes"], [])} for t in ts]}
    except Exception:
        log.exception("ai cassette hook")


# ---------- Film Reader: a scene map from the film's subtitle file ----------
# The film finder (extension thread) stores the subtitle file when the extension first sees the film. A Watch of a film with
# a subtitle file and no scene map gets the Film Reader once, as soon as the Watch starts (the scan below runs every minute),
# so the map is ready long before the Introspect. The map is the film's, not the viewer's: every later Watch of it uses it.

READER_RETRY_MS = 3600_000          # a failed read is tried again after an hour, at most 3 times in 24 hours per film
SCAN_WINDOW_MS = 12 * 3600_000      # Watches started or ended this recently are looked at


def _film_key(w) -> Optional[str]:
    ref = w["film_ref"] or ""
    return ref[4:] if ref.startswith("scn:") else None


def _reader_open(con, w):
    k = _film_key(w)
    return S.open_job(con, "film_reader", subject=k) if k else None


def _subtitle_text(path) -> Optional[str]:
    try:
        if path.stat().st_size > 3_000_000:
            return None
        b = path.read_bytes()
    except OSError:
        return None
    if not b:
        return None
    if b[:2] in (b"\xff\xfe", b"\xfe\xff"):
        return b.decode("utf-16", "replace")
    for enc in ("utf-8-sig", "cp1252"):
        try:
            return b.decode(enc)
        except UnicodeDecodeError:
            continue
    return b.decode("utf-8", "replace")


def queue_film_reader(con, w) -> tuple[Optional[int], Optional[str]]:
    """(job id, why not). Reads the film's subtitle file into a scene map, once per film."""
    if not _ai_on():
        return None, "off"
    key = _film_key(w)
    if not key:
        return None, "no_film"
    if A.film_for(con, w):
        return None, "mapped"
    try:
        import film_finder as FF
        f = con.execute("select * from films where key=?", (key,)).fetchone()
    except Exception:                               # no finder, or no films table
        return None, "no_film"
    if not f or not f["subtitle_path"]:
        return None, "no_subtitles"
    if S.open_job(con, "film_reader", subject=key):
        return None, "already_queued"
    recent = con.execute("select status, finished_ms from ai_jobs where kind='film_reader' and subject=? and created_ms>=? "
                         "order by id desc", (key, core.now_ms() - 86400_000)).fetchall()
    if len(recent) >= 3 or (recent and (recent[0]["status"] == "done" or core.now_ms() - (recent[0]["finished_ms"] or 0) < READER_RETRY_MS)):
        return None, "tried"
    if not w["viewer_id"]:                        # started by a resolve, before any Watch: a limit for the whole server
        day = int(core.now_ms() // 86400_000) * 86400_000
        if con.execute("select count(*) from ai_jobs where kind='film_reader' and viewer_id=0 and created_ms>=?", (day,)).fetchone()[0] >= READER_SERVER_PER_DAY:
            return None, "cap"
    elif S.check_cap(con, w["viewer_id"], "film_reader"):
        return None, "cap"
    root = FF.FILMS_DIR.resolve()
    path = (root / f["subtitle_path"]).resolve()
    if root not in path.parents:
        return None, "no_subtitles"
    text = _subtitle_text(path)
    if not text:
        return None, "no_subtitles"
    rt = f["runtime_s"] or w["duration_s"]
    film = {"key": key, "title": f["title"], "year": f["year"], "runtime_s": int(rt) if rt else None, "subtitle_path": f["subtitle_path"]}
    jid = S.enqueue(con, "film_reader", w["viewer_id"],
                    {"fn": "read_film", "args": {"srt_text": text, "title": f["title"], "runtime_min": int(round(rt / 60)) if rt else None},
                     "film": film}, watch_id=w["id"], subject=key, once={"subject": key})
    RUNNER.kick()
    log.info("film reader queued for %s (job %s)", key, jid)
    return jid, None


def _scan_films(con) -> None:
    """Every minute while AI is on: a Watch running or just ended, on a film with a subtitle file and no scene map."""
    try:
        rows = con.execute("select w.* from watches w join films f on f.key = substr(w.film_ref, 5) "
                           "where w.film_ref like 'scn:%' and f.subtitle_path is not null and (w.ended_ms is null or w.ended_ms>=?) "
                           "order by w.started_ms desc limit 50", (core.now_ms() - SCAN_WINDOW_MS,)).fetchall()
    except Exception:                               # no films table: the finder is not installed
        return
    _scan_unsubtitled(con)
    try:                                            # a file the last step just made (from a viewer's player) is read in this same pass
        rows = con.execute("select w.* from watches w join films f on f.key = substr(w.film_ref, 5) "
                           "where w.film_ref like 'scn:%' and f.subtitle_path is not null and (w.ended_ms is null or w.ended_ms>=?) "
                           "order by w.started_ms desc limit 50", (core.now_ms() - SCAN_WINDOW_MS,)).fetchall()
    except Exception:
        return
    done = set()
    for w in rows:
        k = _film_key(w)
        if k and k not in done:
            done.add(k)
            queue_film_reader(con, w)
    # The earliest cue: the extension resolves a film when it starts playing, before the viewer says yes to a Watch.
    # A film found there with a subtitle file and no map is read now; the map serves everyone, whether or not this Watch happens.
    try:
        films = con.execute("select key, title, runtime_s from films where subtitle_path is not null and updated_ms>=? order by updated_ms desc limit 20",
                            (core.now_ms() - 3 * 3600_000,)).fetchall()
    except Exception:
        return
    for f in films:
        if f["key"] in done:
            continue
        done.add(f["key"])
        queue_film_reader(con, {"id": None, "viewer_id": 0, "title": f["title"], "film_ref": "scn:" + f["key"], "duration_s": f["runtime_s"]})


def _scan_unsubtitled(con) -> None:
    """A Watch ended in the last 48 hours whose film has no subtitle file, so no scene map and no REelVIEW yet (the viewer
    was told it is being built). Two ways out, both free: the lines this viewer's own player showed, if they had subtitles
    on for most of the film, become the film's subtitle file; otherwise the subtitle service is asked again (an hour after
    a failed or over-limit try, a day after "none in English"). The Film Reader then starts in the usual way."""
    try:
        import film_finder as FF
        rows = con.execute("select w.* from watches w join films f on f.key = substr(w.film_ref, 5) "
                           "where w.film_ref like 'scn:%' and f.subtitle_path is null and f.status='ready' and w.ended_ms>=? "
                           "order by w.ended_ms desc limit 30", (core.now_ms() - OWED_WINDOW_MS,)).fetchall()
    except Exception:
        return
    done = set()
    for w in rows:
        k = _film_key(w)
        if not k or k in done or A.film_for(con, w):
            continue
        try:
            if FF.subtitles_from_captions(con, w):
                done.add(k)
                continue
        except Exception as e:
            log.warning("subtitles from the player failed for watch %s: %s", w["id"], e)
        done.add(k)
        try:
            con.commit()                            # the finder writes through its own connection
            FF.retry_subtitles(k, w["duration_s"])
        except Exception as e:
            log.warning("subtitle retry failed for %s: %s", k, e)


def _queue_next_question(con, w, W: dict, ts: list) -> int:
    """The next Introspect step after the last answered turn: map that answer to scenes, then ask (or just ask, if declined)."""
    t = ts[-1]
    hist = _hist(ts)
    if t["declined"] or not t["answer"]:
        payload = {"fn": "introspect_next", "args": {"watch": W, "turns": hist, "covered": _covered(ts)}}
    else:
        payload = {"fn": "introspect_turn", "args": {"watch": W, "answer": t["answer"], "asked_scenes": S.jload(t["asked_scenes"], []),
                                                     "covered": _covered(ts), "turns": hist}}
    return S.enqueue(con, "introspect", w["viewer_id"], payload, watch_id=w["id"], ref_id=t["id"])


def _resume_introspect(con, w) -> None:
    """An Introspect that waited for the film's scene map: ask the next question now, or end it if there still is no map."""
    ts = _turns(con, w["id"])
    if not ts or any(t["answered_ms"] is None for t in ts) or _question_job(con, w["id"]):
        return                                      # a question is on screen, or the next one is being written
    W, meta = A.watch_input(con, w)
    if W is None or not _ai_on() or S.check_cap(con, w["viewer_id"], "introspect") or _over(ts):
        _open_or_end(con, w)
        return
    _queue_next_question(con, w, W, ts)
    RUNNER.kick()


def _on_film_reader(con, job, ok: bool, res: dict) -> None:
    p = S.jload(job["payload"], {})
    f = p.get("film") or {}
    key = job["subject"]
    if ok:
        data = A.film_from_reader(res, f, core.now_ms())
        if data["scenes"]:
            job_id, prov = S.stamp()
            con.execute("insert into ai_films(norm, title, data, source, made_ms, job_id, prov) values(?,?,?,?,?,?,?)",
                        (A.norm_title(f.get("title") or ""), f.get("title") or "", S.jdump(data), "film_reader:" + str(key), core.now_ms(),
                         job_id, prov))
            log.info("film reader: %s mapped, %d scenes (%d descriptions withheld)", key, len(data["scenes"]), data["reader"]["withheld"])
    (p.get("args") or {}).pop("srt_text", None)    # the file stays on disk; the job row need not keep a copy
    con.execute("update ai_jobs set payload=? where id=?", (S.jdump(p), job["id"]))
    # Watches that waited for this map (a failed read ends their wait the same way: the Introspect ends, no REelVIEW yet;
    # the scan tries the film again after READER_RETRY_MS)
    for w in con.execute("select * from watches where film_ref=? and ended_ms is not null and ended_ms>=?",
                         ("scn:" + str(key), core.now_ms() - 2 * 86400_000)).fetchall():
        i = con.execute("select status from ai_introspect where watch_id=?", (w["id"],)).fetchone()
        if not i:
            continue                                # the Introspect has not started: it will find the map itself
        if i["status"] == "open":
            _resume_introspect(con, w)
        elif not S.latest(con, w["viewer_id"], "reelview", watch_id=w["id"]) and not S.open_job(con, "reelview", watch_id=w["id"]):
            if not _place_unplaced(con, w):
                queue_reelview(con, w)


# ---------- routes ----------

def _may_reopen(con, w) -> Optional[bool]:
    """core.REOPEN_VETO: a Watch the server closed for silence may open again when its film carries on (a laptop that
    slept), but not once anything was made from its end: the viewer began its Introspect, a REelVIEW was asked for, or
    a Splice it hosts has its lines. Then it stays the Watch people already answered about."""
    intro = con.execute("select status from ai_introspect where watch_id=?", (w["id"],)).fetchone()
    # "Changed my mind" (back_ms): an Introspect that was begun and not finished no longer holds the Watch shut
    if intro and not (intro["status"] == "open" and "back_ms" in w.keys() and w["back_ms"]):
        return False
    if con.execute("select 1 from ai_jobs where watch_id=? and kind in ('reelview','introspect') and status!='cancelled'", (w["id"],)).fetchone() \
            or con.execute("select 1 from ai_outputs where watch_id=? and slot='reelview'", (w["id"],)).fetchone():
        return False
    try:
        hosted = [r["id"] for r in con.execute("select id from splices where host_watch_id=?", (w["id"],))]
    except Exception:                               # no Splice tables
        hosted = []
    for sid in hosted:
        if con.execute("select 1 from ai_outputs where splice_id=? and slot='splice.lines'", (sid,)).fetchone() \
                or con.execute("select 1 from ai_jobs where splice_id=? and kind='splice_lines' and status in ('running','done')", (sid,)).fetchone():
            return False
    return None


def _on_reopened(con, w, was: int) -> None:
    """core.REOPENED_HOOKS: lines for a Splice this Watch hosts that were only waiting to be written are taken off the
    queue (the film is not over), so they are written when it really ends. Only rows no model was ever called for:
    nothing that cost anything leaves the books."""
    try:
        hosted = [r["id"] for r in con.execute("select id from splices where host_watch_id=?", (w["id"],))]
    except Exception:
        return
    for sid in hosted:
        con.execute("delete from ai_jobs where splice_id=? and kind='splice_lines' and status='queued' and tries=0", (sid,))


def _recap(con, w, d: dict) -> None:
    """core.LEFT_HOOKS: one line for "Continue WIREing?", on the scene BEFORE the one the viewer stopped in, never the
    scene they were in ("shows the previous scene, never the current scene", his words): that one is still to be watched
    to its end. It is the map's own sentence for a scene that had ended when they left, so it gives away nothing unseen.
    No map, or nothing ended yet, no line."""
    film = A.film_for(con, w)
    at = d["left_s"]
    seen = [s for s in (film or {}).get("scenes") or []
            if s.get("t0") and s.get("t1") and A.secs(s["t1"]) <= at and s.get("source") != "silence" and (s.get("film_side") or "").strip()]
    if not seen:
        return
    sc = max(seen, key=lambda s: A.secs(s["t0"]))
    line = " ".join(str(sc["film_side"]).split())
    if line:
        d["recap"] = line if len(line) <= 110 else line[:107].rsplit(" ", 1)[0] + "..."
        d["scene"] = sc.get("label") or ""


def _credits(con, w) -> Optional[float]:
    """core.CREDITS_HOOKS: where the end credits start, from the film's scene map: the start of a wordless stretch that
    runs to the end of the film, or the end of the last scene when the map stops short of the end. None when the map is
    for a cut of another length, or when words are spoken right up to the end (a scene after the credits): then the
    caller's share of the running time stands."""
    film = A.film_for(con, w)
    sc, rt, dur = (film or {}).get("scenes") or [], (film or {}).get("runtime_s"), w["duration_s"]
    if not sc or not rt or not dur or abs(rt - dur) > max(90, 0.03 * dur):
        return None
    # A scene after the credits: the credits are the long wordless stretch late in the film with only a little left
    # behind it (five minutes of scenes at most). Leaving in it is a finished film, the scene behind it or not.
    for i, s in enumerate(sc):
        t0, t1 = A.secs(s["t0"]), A.secs(s["t1"])
        if s.get("source") != "silence" or t0 < 0.85 * rt or (t1 - t0 < 90 and not s.get("credits")):
            continue
        rest = sum(A.secs(x["t1"]) - A.secs(x["t0"]) for x in sc[i + 1:] if x.get("source") != "silence")
        if rest <= 300:
            return t0
    last = sc[-1]
    if last.get("source") == "silence" and A.secs(last["t1"]) >= rt - 60:
        return A.secs(last["t0"])
    if A.secs(last["t1"]) < rt - 60:
        return A.secs(last["t1"])
    return None


def register(app) -> None:
    S.init()
    if _recap not in core.LEFT_HOOKS:
        core.LEFT_HOOKS.append(_recap)
    if _credits not in core.CREDITS_HOOKS:
        core.CREDITS_HOOKS.append(_credits)
    if _may_reopen not in core.REOPEN_VETO:
        core.REOPEN_VETO.append(_may_reopen)
    if _on_reopened not in core.REOPENED_HOOKS:
        core.REOPENED_HOOKS.append(_on_reopened)

    @app.exception_handler(S.CapReached)
    async def cap_reached(_, exc: S.CapReached):
        # a limit was reached between a route's own check and the insert (requests sent at once): same answer as the check
        from fastapi.responses import JSONResponse
        return JSONResponse({"error": exc.msg}, status_code=429)

    RUNNER.handlers.update(reelview=_on_reelview, introspect=_on_introspect, booth=_on_booth,
                           rack_line=_on_rack_line, splice_lines=_on_splice_lines, film_reader=_on_film_reader,
                           mixtapes=_on_mixtapes, pencil_call=_on_pencil_call)
    RUNNER.scans.append(_scan_films)
    RUNNER.scans.append(_scan_splices)
    RUNNER.scans.append(_scan_owed)
    RUNNER.scans.append(_scan_ahead)
    if _ping_alerts not in core.PING_HOOKS:
        core.PING_HOOKS.append(_ping_alerts)
    core.CASSETTE_HOOKS.append(_cassette)

    @app.get("/api/ai/status")
    def ai_status(me: core.Me = Depends(core.scoped("ai"))):
        on, why = state()
        with core.db() as con:
            used = {k: S.used_today(con, me.viewer_id, k) for k in S.CAPS}
        d = RUNNER.status()
        if VG is None and d["on"]:
            d.update(on=False, why="gate_missing")
        return dict(d, caps={k: {"used": used[k], "of": S.CAPS[k]} for k in S.CAPS})

    # ----- REelVIEW -----
    @app.get("/api/watches/{watch_id}/reelview")
    def get_reelview(watch_id: int, me: core.Me = Depends(core.scoped("ai"))):
        with core.db() as con:
            w = core.own_watch(con, watch_id, me.viewer_id)
            return reelview_state(con, w)

    @app.post("/api/watches/{watch_id}/reelview")
    def make_reelview(watch_id: int, me: core.Me = Depends(core.scoped("ai"))):
        """Write (or write again) the REelVIEW. Normally it starts by itself when the Introspect ends."""
        with core.db() as con:
            w = core.own_watch(con, watch_id, me.viewer_id)
            if w["ended_ms"] is None:
                raise HTTPException(409, "The Watch is still running.")
            jid, why = queue_reelview(con, w)
            if why == "cap":
                _deny(S.check_cap(con, me.viewer_id, "reelview"))
            d = reelview_state(con, w)
            d["queued"] = bool(jid)
            if why and not jid:
                d["why_not"] = why
            return d

    # ----- Introspect -----
    @app.get("/api/watches/{watch_id}/introspect")
    def get_introspect(watch_id: int, me: core.Me = Depends(core.scoped("ai"))):
        with core.db() as con:
            w = core.own_watch(con, watch_id, me.viewer_id)
            _unstick_introspect(con, w)                  # a page that polls is never left on a question that will not come
            return _intro_json(con, w)

    @app.post("/api/watches/{watch_id}/introspect/next")
    def introspect_next(watch_id: int, me: core.Me = Depends(core.scoped("ai"))):
        """The question to show now. The first is instant; the worker warms up meanwhile. Safe to call again."""
        with core.db() as con:
            w = core.own_watch(con, watch_id, me.viewer_id)
            if w["ended_ms"] is None:
                raise HTTPException(409, "The Watch is still running.")
            if not con.execute("select 1 from ai_introspect where watch_id=?", (watch_id,)).fetchone():
                con.execute("insert into ai_introspect(watch_id, viewer_id, status, started_ms) values(?,?,?,?)",
                            (watch_id, me.viewer_id, "open", core.now_ms()))
            if not _turns(con, watch_id):
                con.execute("insert into ai_turns(watch_id, viewer_id, n, question, about, asked_scenes, asked_ms) values(?,?,?,?,?,?,?)",
                            (watch_id, me.viewer_id, 1, FIRST_QUESTION, None, "[]", core.now_ms()))
                con.commit()
                RUNNER.warm()
                queue_film_reader(con, w)                 # no-op when the film already has its map (the usual case)
            job = _question_job(con, watch_id)
        if job:
            RUNNER.wait(job["id"], WAIT_INTROSPECT_S)
        with core.db() as con:
            w = core.own_watch(con, watch_id, me.viewer_id)
            _unstick_introspect(con, w)
            return _intro_json(con, w)

    @app.post("/api/watches/{watch_id}/introspect/back")
    def introspect_back(watch_id: int, me: core.Me = Depends(core.scoped("ai"))):
        """"Changed my mind" on a film that was left unfinished: the Introspect that was begun is set aside with its
        answers kept, and the Watch can be carried on again. Only while nothing was made from it (no REelVIEW)."""
        with core.db() as con:
            w = core.own_watch(con, watch_id, me.viewer_id)
            if core.left_at(con, w):
                return {"ok": True, "left_s": core.left_at(con, w)["left_s"]}
            left = core.left_at(con, {**dict(w), "back_ms": 1})
            if not left:
                raise HTTPException(409, "This Watch can no longer be continued.")
            con.execute("update watches set back_ms=? where id=?", (core.now_ms(), watch_id))
            return {"ok": True, "left_s": left["left_s"]}

    @app.post("/api/watches/{watch_id}/introspect/answer")
    def introspect_answer(watch_id: int, b: Answer, me: core.Me = Depends(core.scoped("ai"))):
        """Store the viewer's words for question n (exactly as given), then ask the next question."""
        text = " ".join(b.answer.split())
        declined = b.declined or not text
        with core.db() as con:
            w = core.own_watch(con, watch_id, me.viewer_id)
            con.execute("update watches set back_ms=null where id=? and back_ms is not null", (watch_id,))   # answering again: it didn't work after all
            t = con.execute("select * from ai_turns where watch_id=? and n=?", (watch_id, b.n)).fetchone()
            if not t:
                raise HTTPException(404, "No such question.")
            i = con.execute("select status from ai_introspect where watch_id=?", (watch_id,)).fetchone()
            if t["answered_ms"] is not None or (i and i["status"] != "open"):
                return _intro_json(con, w)               # a repeat (double tap, retry): nothing changes
            con.execute("update ai_turns set answer=?, declined=?, answered_ms=? where id=?",
                        (text or None, 1 if declined else 0, core.now_ms(), t["id"]))
            core.publish(con, me.viewer_id, "view.updated", watch_id=watch_id, slot="introspect", data={"n": b.n, "answered": True})
            con.commit()                                  # the answer is safe before the recordings are read
            ts = _turns(con, watch_id)
            W, meta = A.watch_input(con, w)
            cap = S.check_cap(con, me.viewer_id, "introspect")
            if W is None and meta["why"] == "no_scenes" and _ai_on() and not cap:
                rj = _reader_open(con, w) or (queue_film_reader(con, w)[0] and _reader_open(con, w))
                if rj:                                    # the film's map is being read: hurry it, but never hold the viewer for it
                    con.execute("update ai_jobs set priority=0 where id=? and status='queued'", (rj["id"],))
                    RUNNER.kick()
            if _over(ts):
                _end_introspect(con, w)                   # five asked, or the viewer has stopped answering
                return _intro_json(con, w)
            if W is None or not _ai_on() or cap:
                _open_or_end(con, w)                      # no scene map yet, nothing recorded, AI off or capped: an open question, at once
                return _intro_json(con, w)
            jid = _queue_next_question(con, w, W, ts)
        RUNNER.wait(jid, WAIT_INTROSPECT_S)
        with core.db() as con:
            w = core.own_watch(con, watch_id, me.viewer_id)
            _unstick_introspect(con, w)
            return _intro_json(con, w)

    @app.post("/api/watches/{watch_id}/introspect/end")
    def introspect_end(watch_id: int, b: EndIntrospect = Body(default=EndIntrospect()), me: core.Me = Depends(core.scoped("ai"))):
        """The viewer is done talking (or skipped it). The REelVIEW starts."""
        with core.db() as con:
            w = core.own_watch(con, watch_id, me.viewer_id)
            if w["ended_ms"] is None:
                raise HTTPException(409, "The Watch is still running.")
            if not con.execute("select 1 from ai_introspect where watch_id=?", (watch_id,)).fetchone():
                con.execute("insert into ai_introspect(watch_id, viewer_id, status, started_ms) values(?,?,?,?)",
                            (watch_id, me.viewer_id, "open", core.now_ms()))
            _end_introspect(con, w, "skipped" if b.skipped else "done")
            return dict(_intro_json(con, w), reelview=reelview_state(con, w)["status"])

    # ----- Overdub -----
    @app.post("/api/watches/{watch_id}/overdub")
    def overdub(watch_id: int, b: Overdub, me: core.Me = Depends(core.scoped("ai"))):
        """The viewer answers or corrects a guessed line. Their words are kept exactly and that place is written again."""
        with core.db() as con:
            w = core.own_watch(con, watch_id, me.viewer_id)
            if not b.line_id:
                # Words on a scene that carries no line, or on a stretch outside the map (CAS-23): kept exactly, shown at once.
                # Nothing is written again for them now; they join the viewer's words the next time the cassette is written.
                spans = _film_spans(con, w)
                if b.scene_id is not None and b.scene_id in spans:
                    key, scenes = f"scene:{b.scene_id}", [b.scene_id]
                elif b.scene_id is None and b.at_s is not None:
                    sid = next((k for k, (t0, t1) in spans.items() if t0 <= b.at_s < t1), None)
                    key, scenes = (f"scene:{sid}", [sid]) if sid else (f"at:{int(b.at_s)}", [])
                else:
                    raise HTTPException(404, "No such scene.")
                if con.execute("select count(*) from ai_overdubs where watch_id=?", (watch_id,)).fetchone()[0] >= 40:
                    raise HTTPException(429, "That's a lot of Overdubs for one Watch. The latest ones stand.")
                con.execute("insert into ai_overdubs(viewer_id, watch_id, line_id, words, scenes, created_ms) values(?,?,?,?,?,?)",
                            (me.viewer_id, watch_id, key, " ".join(b.words.split()), S.jdump(scenes), core.now_ms()))
                return {"ok": True, "queued": False, "why_not": "kept"}
            out = S.latest(con, me.viewer_id, "reelview", watch_id=watch_id)
            work = S.jload(out["work"], {}) if out else {}
            t = next((x for x in work.get("targets", []) if x["id"] == b.line_id), None)
            if not t:
                raise HTTPException(404, "No such line.")
            if con.execute("select count(*) from ai_overdubs where watch_id=?", (watch_id,)).fetchone()[0] >= 40:
                raise HTTPException(429, "That's a lot of Overdubs for one Watch. The latest ones stand.")
            con.execute("insert into ai_overdubs(viewer_id, watch_id, line_id, words, scenes, created_ms) values(?,?,?,?,?,?)",
                        (me.viewer_id, watch_id, b.line_id, " ".join(b.words.split()), S.jdump([s["id"] for s in t["scenes"]]), core.now_ms()))
            jid, why = queue_reelview(con, w, only=[b.line_id, "head"], merge_from=out["version"])
            return {"ok": True, "queued": bool(jid), "why_not": why}

    # ----- Booth -----
    @app.post("/api/booth/asks")
    def booth_ask(b: Ask, me: core.Me = Depends(core.scoped("ai"))):
        q = " ".join(b.question.split())
        with core.db() as con:
            if not _ai_on():
                raise HTTPException(503, "The Booth is resting right now. Try again later.")
            _deny(S.check_cap(con, me.viewer_id, "booth"))
            W = rack = None
            if b.scope == "watch":
                if b.watch_id is None:
                    raise HTTPException(422, "Which Watch?")
                w = core.own_watch(con, b.watch_id, me.viewer_id)
                W, meta = A.watch_input(con, w)
                if W is None:
                    raise HTTPException(422, "This film has no scene map yet, so the Booth can't answer about it.")
            else:
                rack, meta = A.rack_input(con, me.viewer_id)
                if rack is None:
                    raise HTTPException(422, "The Rack needs a finished Watch of a film with scene names first.")
            cur = con.execute("insert into ai_asks(viewer_id, watch_id, scope, question, status, created_ms) values(?,?,?,?,?,?)",
                              (me.viewer_id, b.watch_id if b.scope == "watch" else None, b.scope, q, "queued", core.now_ms()))
            aid = cur.lastrowid
            jid = S.enqueue(con, "booth", me.viewer_id, {"fn": "booth_ask", "args": {"question": q, "scope": b.scope, "watch": W, "rack": rack}},
                            watch_id=b.watch_id if b.scope == "watch" else None, ref_id=aid)
        RUNNER.wait(jid, WAIT_BOOTH_S)
        with core.db() as con:
            return _ask_json(con.execute("select * from ai_asks where id=?", (aid,)).fetchone())

    @app.get("/api/booth/asks/{ask_id}")
    def booth_get(ask_id: int, me: core.Me = Depends(core.scoped("ai"))):
        with core.db() as con:
            r = con.execute("select * from ai_asks where id=? and viewer_id=?", (ask_id, me.viewer_id)).fetchone()
            if not r:
                raise HTTPException(404, "No such question.")
            return _ask_json(r)

    @app.get("/api/booth/asks")
    def booth_list(saved: bool = False, limit: int = 30, me: core.Me = Depends(core.scoped("ai"))):
        limit = max(1, min(limit, 100))
        with core.db() as con:
            q = "select * from ai_asks where viewer_id=?" + (" and saved_ms is not null" if saved else "") + " order by id desc limit ?"
            return {"asks": [_ask_json(r) for r in con.execute(q, (me.viewer_id, limit))]}

    @app.post("/api/booth/asks/{ask_id}/save")
    def booth_save(ask_id: int, b: Save = Body(default=Save()), me: core.Me = Depends(core.scoped("ai"))):
        """Keep a CritAIque (or let it go)."""
        with core.db() as con:
            r = con.execute("select * from ai_asks where id=? and viewer_id=?", (ask_id, me.viewer_id)).fetchone()
            if not r:
                raise HTTPException(404, "No such question.")
            if b.saved and r["status"] != "answered":
                raise HTTPException(409, "Only an answered question can be kept.")
            con.execute("update ai_asks set saved_ms=? where id=?", (core.now_ms() if b.saved else None, ask_id))
            return _ask_json(con.execute("select * from ai_asks where id=?", (ask_id,)).fetchone())

    # ----- Room line -----
    @app.get("/api/rack/line")
    def rack_line(me: core.Me = Depends(core.scoped("ai"))):
        """The Room's one line above the Rack. With one Watch, that Watch's REelVIEW carries it (rack_line)."""
        with core.db() as con:
            rack, meta = A.rack_input(con, me.viewer_id)
            cur = S.latest_data(con, me.viewer_id, "rack.line")
            if rack is None or len(rack["splices"]) < 2:
                return {"status": "too_few", "line": None, "watches": meta["watches"]}
            st = _ensure_rack_line(con, me.viewer_id, rack, cur)
            return {"status": st, "line": (cur or {}).get("line"), "watches": meta["watches"]}

    # ----- Splice lines -----
    @app.get("/api/splices/{splice_id}/lines")
    def splice_lines(splice_id: int, me: core.Me = Depends(core.scoped("ai"))):
        """House lines for one Splice, written for this member: headline, Syncs, Asyncs and SpliceCast questions."""
        with core.db() as con:
            m = con.execute("select * from splice_members where splice_id=? and viewer_id=? and left_ms is null",
                            (splice_id, me.viewer_id)).fetchone()
            s = con.execute("select * from splices where id=?", (splice_id,)).fetchone()
            if not m or not s:
                raise HTTPException(404, "You are not in this Splice.")
            cur = S.latest(con, me.viewer_id, "splice.lines", splice_id=splice_id)
            st = None if cur else queue_splice_lines(con, s, me.viewer_id)[1]
            con.commit()
            rel = _maybe_release(con, s)
            end = _splice_end_ms(con, s)
            have, of = _splice_progress(con, s)
            if not rel:                                   # built for everyone, shown to everyone together
                if st in ("recording", "no_scenes", "off", "failed") and not have:
                    return {"status": st, "lines": None}
                return {"status": "building", "lines": None, "ready": have, "of": of,
                        "release_at_ms": end + SPLICE_CUTOFF_MS if end else None}
            if cur:
                return {"status": "ready" if cur["final"] else "partial", "released_ms": rel["released_ms"], **S.jload(cur["data"], {})}
            return {"status": st, "lines": None, "released_ms": rel["released_ms"]}

    @app.post("/api/splices/{splice_id}/release")
    def splice_release(splice_id: int, me: core.Me = Depends(core.scoped("ai"))):
        """The host lets everyone see the Splice now, with the lines that stand. Later lines fill in as they are written."""
        with core.db() as con:
            s = con.execute("select * from splices where id=?", (splice_id,)).fetchone()
            if not s or s["host_viewer_id"] != me.viewer_id:
                raise HTTPException(404, "Only the host of this Splice can release it.")
            if _splice_end_ms(con, s) is None:
                raise HTTPException(409, "The Watch is still running.")
            for vid in _splice_members(con, s):
                if not S.latest(con, vid, "splice.lines", splice_id=splice_id):
                    queue_splice_lines(con, s, vid)
                    con.commit()
            _release_splice(con, s, "host")
            return {"ok": True, **(splice_released(con, s) or {})}

    # ----- Alerts: built things that are ready -----
    @app.get("/api/alerts")
    def alerts(me: core.Me = Depends(core.scoped("alerts"))):
        """What became ready while the viewer was away: one entry per REelVIEW or Splice, until it is opened."""
        with core.db() as con:
            out: dict = {}
            _ping_alerts(con, me, out)               # the same rule as the ping: a phone only when the viewer opted in
            return {"alerts": out["alerts"], "count": len(out["alerts"]), "notify": out["notify"]}

    @app.post("/api/alerts/seen")
    def alerts_seen(b: Seen, me: core.Me = Depends(core.scoped("ai"))):
        """Opening the cassette or the Splice clears its alert. Send the alert's id, or the watch_id or splice_id opened."""
        with core.db() as con:
            q, args = "update ai_alerts set seen_ms=? where viewer_id=? and seen_ms is null", [core.now_ms(), me.viewer_id]
            if b.id is not None:
                q, args = q + " and id=?", args + [b.id]
            elif b.watch_id is not None:
                q, args = q + " and watch_id=?", args + [b.watch_id]
            elif b.splice_id is not None:
                q, args = q + " and splice_id=?", args + [b.splice_id]
            elif not b.all:
                raise HTTPException(422, "Which one?")
            con.execute(q, args)
            a = alerts_for(con, me.viewer_id)
            return {"ok": True, "alerts": a, "count": len(a)}

    # ----- Booth extras -----
    @app.get("/api/booth/mixtapes")
    def mixtapes(me: core.Me = Depends(core.scoped("ai"))):
        """Up to three Mixtapes cut from the Rack by code (a tape needs two tracks from different films); a model only titles them."""
        with core.db() as con:
            rack, meta = A.rack_input(con, me.viewer_id)
            if rack is None or len(rack["splices"]) < 2:
                return {"status": "too_few", "tapes": [], "watches": meta["watches"]}
            cur = S.latest_data(con, me.viewer_id, "booth.mixtapes")
            st = _ensure_mixtapes(con, me.viewer_id, rack, cur)
            return {"status": st, "tapes": (cur or {}).get("tapes") or [], "watches": meta["watches"]}

    @app.get("/api/booth/call")
    def pencil_call(film_ref: Optional[str] = None, title: Optional[str] = None, me: core.Me = Depends(core.scoped("ai"))):
        """Before you watch: where in this film a kind of scene that has held you in two films or more sits. Marks come only
        with that support (and a Rack of at least 3 Watches); otherwise an empty list and the reason. Never a guess at a feeling."""
        if not film_ref and not title:
            raise HTTPException(422, "Which film?")
        probe = {"id": None, "viewer_id": me.viewer_id, "title": title or "", "film_ref": film_ref, "duration_s": None}
        with core.db() as con:
            film = A.film_for(con, probe)
            if not film:
                rj = _reader_open(con, probe) or (queue_film_reader(con, probe)[0] and _reader_open(con, probe))
                return {"status": "reading_film" if rj else "no_scenes", "marks": [], "reason": None}
            rack, meta = A.rack_input(con, me.viewer_id)
            if rack is None or len(rack["splices"]) < CALL_MIN_WATCHES:
                return {"status": "too_few", "marks": [], "reason": f"a call needs {CALL_MIN_WATCHES} Watches on the Rack",
                        "watches": meta["watches"]}
            norm, key = A.norm_title(film["title"]), _rack_key(rack)
            if norm in {A.norm_title(f["title"]) for f in rack["films"].values()}:
                return {"status": "watched", "marks": [], "reason": "this film is already on the Rack"}
            cur = _call_for(con, me.viewer_id, norm, key)
            if cur:
                return {"status": "ready", "marks": cur.get("marks") or [], "reason": cur.get("reason"), "film": cur.get("title")}
            job = con.execute("select 1 from ai_jobs where kind='pencil_call' and viewer_id=? and subject=? and status in ('queued','running')",
                              (me.viewer_id, norm)).fetchone()
            if job:
                return {"status": "queued", "marks": [], "reason": None}
            if _failed_lately(con, "pencil_call", me.viewer_id, subject=norm):
                return {"status": "failed", "marks": [], "reason": None}
            if not _ai_on() or S.check_cap(con, me.viewer_id, "pencil_call"):
                return {"status": "off", "marks": [], "reason": None}
            S.enqueue(con, "pencil_call", me.viewer_id, {"fn": "pencil_call", "args": {"rack": rack, "film": A.call_film(film)},
                                                         "rack_key": key, "film_norm": norm}, subject=norm,
                      once={"viewer_id": me.viewer_id, "subject": norm})
            RUNNER.kick()
            return {"status": "queued", "marks": [], "reason": None}

    RUNNER.start()
