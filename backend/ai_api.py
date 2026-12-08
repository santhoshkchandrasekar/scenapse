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
WAIT_INTROSPECT_S, WAIT_BOOTH_S = 20, 30
RETRY_AFTER_MS = 5 * 60_000


class Answer(BaseModel):
    n: int = Field(ge=1, le=20)
    answer: str = Field(default="", max_length=2000)
    declined: bool = False


class EndIntrospect(BaseModel):
    skipped: bool = False


class Overdub(BaseModel):
    line_id: str = Field(min_length=1, max_length=40)
    words: str = Field(min_length=1, max_length=1000)


class Ask(BaseModel):
    question: str = Field(min_length=1, max_length=400)
    scope: Literal["watch", "rack"] = "rack"
    watch_id: Optional[int] = None


class Save(BaseModel):
    saved: bool = True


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
                    watch_id=w["id"])
    if delay_ms:
        con.execute("update ai_jobs set not_before_ms=? where id=?", (core.now_ms() + delay_ms, jid))
    RUNNER.kick()
    return jid, None


def _on_reelview(con, job, ok: bool, res: dict) -> None:
    if not ok:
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
    if not final and not p.get("merge_from"):     # once: try the withheld places again in five minutes
        w = con.execute("select * from watches where id=?", (job["watch_id"],)).fetchone()
        if w:
            queue_reelview(con, w, only=[x["id"] for x in res["withheld"]], merge_from=version, delay_ms=RETRY_AFTER_MS)


def reelview_state(con, w) -> dict:
    out = S.latest(con, w["viewer_id"], "reelview", watch_id=w["id"])
    job = S.last_job(con, "reelview", watch_id=w["id"])
    intro = con.execute("select status from ai_introspect where watch_id=?", (w["id"],)).fetchone()
    d = {"watch_id": w["id"], "status": None, "playback": None, "version": None, "ai": RUNNER.status()["why"]}
    if out:
        d.update(status="ready" if out["final"] else "partial", playback=S.jload(out["data"]), version=out["version"])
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
    return d


# ---------- Introspect ----------

def _turns(con, watch_id: int) -> list:
    return con.execute("select * from ai_turns where watch_id=? order by n", (watch_id,)).fetchall()


def _turn_json(r) -> dict:
    return {"n": r["n"], "question": r["question"], "about": r["about"], "answer": r["answer"],
            "declined": None if r["declined"] is None else bool(r["declined"]), "answered": r["answered_ms"] is not None}


def _intro_json(con, w) -> dict:
    i = con.execute("select * from ai_introspect where watch_id=?", (w["id"],)).fetchone()
    ts = _turns(con, w["id"])
    open_q = next((t for t in ts if t["answered_ms"] is None), None)
    job = S.open_job(con, "introspect", watch_id=w["id"])
    st = i["status"] if i else "not_started"
    if st == "open" and not open_q:
        st = "thinking" if (job or _reader_open(con, w)) else "open"
    return {"watch_id": w["id"], "status": st, "done": bool(i and i["status"] in ("done", "skipped")),
            "turn": _turn_json(open_q) if open_q else None, "turns": [_turn_json(t) for t in ts],
            "of_at_most": 5, "ai": RUNNER.status()["why"]}


def _end_introspect(con, w, status: str = "done") -> None:
    con.execute("update ai_introspect set status=?, ended_ms=? where watch_id=? and status='open'", (status, core.now_ms(), w["id"]))
    core.publish(con, w["viewer_id"], "view.updated", watch_id=w["id"], slot="introspect", data={"done": True})
    con.commit()
    queue_reelview(con, w)


def _on_introspect(con, job, ok: bool, res: dict) -> None:
    w = con.execute("select * from watches where id=?", (job["watch_id"],)).fetchone()
    if not w:
        return
    p = S.jload(job["payload"], {})
    nxt = None
    if ok:
        if p.get("fn") == "introspect_turn":
            a = res.get("answer") or {}
            con.execute("update ai_turns set scenes=?, declined=? where id=?",
                        (S.jdump(a.get("scenes") or []), 1 if a.get("declined") else 0, job["ref_id"]))
            nxt = res.get("next") or {}
        else:
            nxt = res
    if not ok or not nxt or nxt.get("done") or not nxt.get("question"):
        _end_introspect(con, w)                   # finished, withheld or failed: the Introspect ends here, gracefully
        return
    q = nxt["question"]
    asked = [t["question"] for t in _turns(con, w["id"])]
    if _question_issues(q, asked):
        log.warning("introspect question failed the server gate: %s", _question_issues(q, asked))
        _end_introspect(con, w)
        return
    n = len(asked) + 1
    con.execute("insert or ignore into ai_turns(watch_id, viewer_id, n, question, about, asked_scenes, asked_ms) values(?,?,?,?,?,?,?)",
                (w["id"], w["viewer_id"], n, q, nxt.get("about"), S.jdump(nxt.get("asked_scenes") or []), core.now_ms()))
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
    con.execute("update ai_asks set status=?, answer=?, done_ms=? where id=?", (st, S.jdump(shown) if shown else None, core.now_ms(), job["ref_id"]))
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
                    splice_id=s["id"])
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
    for s in rows:
        hv = s["host_viewer_id"]
        if S.latest(con, hv, "splice.lines", splice_id=s["id"]) or S.last_job(con, "splice_lines", splice_id=s["id"], viewer_id=hv):
            continue
        queue_splice_lines(con, s, hv)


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
    if S.check_cap(con, w["viewer_id"], "film_reader"):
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
                     "film": film}, watch_id=w["id"], subject=key)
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
    done = set()
    for w in rows:
        k = _film_key(w)
        if k and k not in done:
            done.add(k)
            queue_film_reader(con, w)


def _queue_next_question(con, w, W: dict, ts: list) -> int:
    """The next Introspect step after the last answered turn: map that answer to scenes, then ask (or just ask, if declined)."""
    t = ts[-1]
    hist = [{"q": x["question"], "a": x["answer"] or "", "declined": bool(x["declined"])} for x in ts]
    if t["declined"] or not t["answer"]:
        payload = {"fn": "introspect_next", "args": {"watch": W, "turns": hist, "covered": _covered(ts)}}
    else:
        payload = {"fn": "introspect_turn", "args": {"watch": W, "answer": t["answer"], "asked_scenes": S.jload(t["asked_scenes"], []),
                                                     "covered": _covered(ts), "turns": hist}}
    return S.enqueue(con, "introspect", w["viewer_id"], payload, watch_id=w["id"], ref_id=t["id"])


def _resume_introspect(con, w) -> None:
    """An Introspect that waited for the film's scene map: ask the next question now, or end it if there still is no map."""
    ts = _turns(con, w["id"])
    if not ts or any(t["answered_ms"] is None for t in ts) or S.open_job(con, "introspect", watch_id=w["id"]):
        return                                      # a question is on screen, or the next one is being written
    W, meta = A.watch_input(con, w)
    if W is None or not _ai_on() or S.check_cap(con, w["viewer_id"], "introspect") or len(ts) >= 5:
        _end_introspect(con, w)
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
            con.execute("insert into ai_films(norm, title, data, source, made_ms) values(?,?,?,?,?)",
                        (A.norm_title(f.get("title") or ""), f.get("title") or "", S.jdump(data), "film_reader:" + str(key), core.now_ms()))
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
            queue_reelview(con, w)


# ---------- routes ----------

def register(app) -> None:
    S.init()
    RUNNER.handlers.update(reelview=_on_reelview, introspect=_on_introspect, booth=_on_booth,
                           rack_line=_on_rack_line, splice_lines=_on_splice_lines, film_reader=_on_film_reader,
                           mixtapes=_on_mixtapes, pencil_call=_on_pencil_call)
    RUNNER.scans.append(_scan_films)
    RUNNER.scans.append(_scan_splices)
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
            return _intro_json(con, core.own_watch(con, watch_id, me.viewer_id))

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
            job = S.open_job(con, "introspect", watch_id=watch_id)
        if job:
            RUNNER.wait(job["id"], WAIT_INTROSPECT_S)
        with core.db() as con:
            return _intro_json(con, core.own_watch(con, watch_id, me.viewer_id))

    @app.post("/api/watches/{watch_id}/introspect/answer")
    def introspect_answer(watch_id: int, b: Answer, me: core.Me = Depends(core.scoped("ai"))):
        """Store the viewer's words for question n (exactly as given), then ask the next question."""
        text = " ".join(b.answer.split())
        declined = b.declined or not text
        with core.db() as con:
            w = core.own_watch(con, watch_id, me.viewer_id)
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
            if W is None and meta["why"] == "no_scenes" and _ai_on() and not cap and len(ts) < 5:
                rj = _reader_open(con, w) or (queue_film_reader(con, w)[0] and _reader_open(con, w))
                if rj:                                    # the film's map is being read: the next question follows it
                    con.execute("update ai_jobs set priority=0 where id=? and status='queued'", (rj["id"],))
                    RUNNER.kick()
                    return _intro_json(con, w)
            if W is None or not _ai_on() or cap or len(ts) >= 5:
                _end_introspect(con, w)                   # no scene map, AI off, capped or 5 asked: the Introspect ends
                return _intro_json(con, w)
            jid = _queue_next_question(con, w, W, ts)
        RUNNER.wait(jid, WAIT_INTROSPECT_S)
        with core.db() as con:
            return _intro_json(con, core.own_watch(con, watch_id, me.viewer_id))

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
            key = _rack_key(rack)
            if cur and cur.get("rack_key") == key:
                return {"status": "ready" if cur.get("line") else "withheld", "line": cur.get("line"), "watches": meta["watches"]}
            if S.open_job(con, "rack_line", viewer_id=me.viewer_id):
                return {"status": "queued", "line": (cur or {}).get("line"), "watches": meta["watches"]}
            if _failed_lately(con, "rack_line", me.viewer_id):
                return {"status": "failed", "line": (cur or {}).get("line"), "watches": meta["watches"]}
            if not _ai_on() or S.check_cap(con, me.viewer_id, "rack_line"):
                return {"status": "off", "line": (cur or {}).get("line"), "watches": meta["watches"]}
            S.enqueue(con, "rack_line", me.viewer_id, {"fn": "rack_lines", "args": {"rack": rack}, "rack_key": key})
            RUNNER.kick()
            return {"status": "queued", "line": (cur or {}).get("line"), "watches": meta["watches"]}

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
            if cur:
                return {"status": "ready" if cur["final"] else "partial", **S.jload(cur["data"], {})}
            return {"status": queue_splice_lines(con, s, me.viewer_id)[1], "lines": None}

    # ----- Booth extras -----
    @app.get("/api/booth/mixtapes")
    def mixtapes(me: core.Me = Depends(core.scoped("ai"))):
        """Up to three Mixtapes cut from the Rack by code (a tape needs two tracks from different films); a model only titles them."""
        with core.db() as con:
            rack, meta = A.rack_input(con, me.viewer_id)
            if rack is None or len(rack["splices"]) < 2:
                return {"status": "too_few", "tapes": [], "watches": meta["watches"]}
            key = _rack_key(rack)
            cur = S.latest_data(con, me.viewer_id, "booth.mixtapes")
            if cur and cur.get("rack_key") == key:
                return {"status": "ready", "tapes": cur.get("tapes") or [], "watches": meta["watches"]}
            if S.open_job(con, "mixtapes", viewer_id=me.viewer_id):
                return {"status": "queued", "tapes": (cur or {}).get("tapes") or [], "watches": meta["watches"]}
            if _failed_lately(con, "mixtapes", me.viewer_id):
                return {"status": "failed", "tapes": (cur or {}).get("tapes") or [], "watches": meta["watches"]}
            if not _ai_on() or S.check_cap(con, me.viewer_id, "mixtapes"):
                return {"status": "off", "tapes": (cur or {}).get("tapes") or [], "watches": meta["watches"]}
            S.enqueue(con, "mixtapes", me.viewer_id, {"fn": "mixtapes", "args": {"rack": rack}, "rack_key": key})
            RUNNER.kick()
            return {"status": "queued", "tapes": (cur or {}).get("tapes") or [], "watches": meta["watches"]}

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
                                                         "rack_key": key, "film_norm": norm}, subject=norm)
            RUNNER.kick()
            return {"status": "queued", "marks": [], "reason": None}

    RUNNER.start()
