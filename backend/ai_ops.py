"""The AI ops view: what the agents cost, how often lines are held back, how long they take, and which prompt and model
versions made what is live. Read from ai_jobs (never deleted) and ai_traces (one row per model call, kept 180 days).

  GET /api/ops/ai?days=14         totals, per day, per kind, per model, second-reader flags, versions in use
  GET /api/ops/ai/jobs?limit=50   the newest jobs: provenance, outcome, spend and their model calls (no viewer data)

Both need "Authorization: Bearer <SCENAPSE_OPS_TOKEN>", like the other /api/ops routes; without that secret on the host
they do not exist (404). The /ops page shows them under "AI".
"""
from __future__ import annotations

import json
import re
import time
from collections import Counter, defaultdict
from typing import Optional

from fastapi import Header

import app as core
import account_api as AC
import ai_store as S

_READER = re.compile(r"second reader\s*\(([^)]*)\)", re.I)


def _flag(why: str) -> str:
    """One reason a line was held back, as a short label: the second reader's code, the code gate, or other."""
    m = _READER.search(why or "")
    if m:
        return "second reader: " + (m.group(1).strip() or "no code")
    w = (why or "").lower()
    if "second reader" in w or "reader" in w:
        return "second reader: other"
    if w.startswith("code") or "characters" in w or "limit" in w:
        return "code gate"
    if "no line came back" in w or "no answer came back" in w:
        return "nothing came back"
    return "other"


def _pct(sorted_vals: list, q: float) -> Optional[float]:
    if not sorted_vals:
        return None
    i = min(len(sorted_vals) - 1, max(0, int(round(q * (len(sorted_vals) - 1)))))
    return round(sorted_vals[i] / 1000, 1)


def _usd(usage: Optional[str]) -> float:
    try:
        return sum((m.get("usd") or 0) for m in ((json.loads(usage) if usage else {}).get("by_model") or {}).values())
    except (ValueError, AttributeError):
        return 0.0


def summary(con, days: int) -> dict:
    since = int(time.time() // 86400 - (days - 1)) * 86400_000
    jobs = con.execute("select id, kind, status, error_code, created_ms, ms, usage, prov, outcome from ai_jobs "
                       "where created_ms>=? and status!='cancelled' order by id", (since,)).fetchall()
    day = lambda ms: time.strftime("%Y-%m-%d", time.gmtime(ms / 1000))  # noqa: E731
    daily: dict = defaultdict(lambda: {"jobs": 0, "failed": 0, "usd": 0.0, "shown": 0, "withheld": 0, "ms": []})
    kinds: dict = defaultdict(lambda: {"jobs": 0, "failed": 0, "usd": 0.0, "shown": 0, "withheld": 0, "ms": [], "errors": Counter()})
    flags: Counter = Counter()
    versions: dict = {}
    for j in jobs:
        oc = S.jload(j["outcome"], {}) or {}
        usd = _usd(j["usage"])
        for b in (daily[day(j["created_ms"])], kinds[j["kind"]]):
            b["jobs"] += 1
            b["failed"] += j["status"] == "failed"
            b["usd"] += usd
            b["shown"] += oc.get("shown") or 0
            b["withheld"] += oc.get("withheld") or 0
            if j["status"] == "done" and j["ms"]:
                b["ms"].append(j["ms"])
        if j["status"] == "failed":
            kinds[j["kind"]]["errors"][j["error_code"] or "unknown"] += 1
        for w in oc.get("why") or []:
            flags[_flag(w)] += 1
        p = S.jload(j["prov"], None)
        if p:
            key = (p.get("graph"), p.get("ai"), p.get("gate"), p.get("prompt_sha"), p.get("code_sha"),
                   json.dumps(p.get("models") or {}, sort_keys=True))
            v = versions.setdefault(key, {"graph": key[0], "ai": key[1], "gate": key[2], "prompt_sha": key[3], "code_sha": key[4],
                                          "models": p.get("models") or {}, "image": p.get("image"), "jobs": 0,
                                          "first_ms": j["created_ms"], "last_ms": j["created_ms"]})
            v["jobs"] += 1
            v["last_ms"] = j["created_ms"]

    def finish(name, b, extra=None):
        ms = sorted(b.pop("ms"))
        lines = b["shown"] + b["withheld"]
        out = dict(b, usd=round(b["usd"], 4), withheld_pct=round(100 * b["withheld"] / lines, 1) if lines else None,
                   failed_pct=round(100 * b["failed"] / b["jobs"], 1) if b["jobs"] else None, p50_s=_pct(ms, .5), p95_s=_pct(ms, .95))
        out.update(extra or {})
        return out

    calls = con.execute("select model, count(*) n, sum(coalesce(usd,0)) usd, sum(coalesce(input_tokens,0)) i, "
                        "sum(coalesce(output_tokens,0)) o, sum(error is not null) errors, max(estimated) est from ai_traces "
                        "where at_ms>=? group by model order by usd desc", (since,)).fetchall()
    lat = defaultdict(list)
    for r in con.execute("select graph, role, model, ms from ai_traces where at_ms>=? and ms is not null and error is null", (since,)):
        lat[(r["graph"], r["role"], r["model"])].append(r["ms"])
    ran = [j for j in jobs if j["status"] in ("done", "failed")]
    all_ms = sorted(j["ms"] for j in jobs if j["status"] == "done" and j["ms"])
    shown = sum((S.jload(j["outcome"], {}) or {}).get("shown") or 0 for j in jobs)
    held = sum((S.jload(j["outcome"], {}) or {}).get("withheld") or 0 for j in jobs)
    from guard_api import AI_USD_PER_DAY
    return {
        "days": days, "since_ms": since, "usd_ceiling_per_day": AI_USD_PER_DAY or None,
        "totals": {"jobs": len(jobs), "failed": sum(j["status"] == "failed" for j in jobs),
                   "usd": round(sum(_usd(j["usage"]) for j in jobs), 4), "shown": shown, "withheld": held,
                   "withheld_pct": round(100 * held / (shown + held), 1) if shown + held else None,
                   "p50_s": _pct(all_ms, .5), "p95_s": _pct(all_ms, .95),
                   # of the jobs that ran: how many carry provenance (all of them, from this version on)
                   "stamped_pct": round(100 * sum(1 for j in ran if j["prov"]) / len(ran), 1) if ran else None},
        "daily": [finish(d, b, {"day": d}) for d, b in sorted(daily.items(), reverse=True)],
        "kinds": sorted((finish(k, dict(b, errors=dict(b["errors"])), {"kind": k}) for k, b in kinds.items()), key=lambda x: -x["jobs"]),
        "models": [{"model": r["model"], "calls": r["n"], "usd": round(r["usd"], 4), "input_tokens": r["i"], "output_tokens": r["o"],
                    "errors": r["errors"], "estimated_price": bool(r["est"])} for r in calls],
        "roles": sorted(({"graph": g, "role": ro, "model": m, "calls": len(v), "p50_s": _pct(sorted(v), .5), "p95_s": _pct(sorted(v), .95)}
                         for (g, ro, m), v in lat.items()), key=lambda x: (x["graph"] or "", x["role"] or "")),
        "flags": [{"flag": f, "count": n} for f, n in flags.most_common(12)],
        "versions": sorted(versions.values(), key=lambda v: -v["last_ms"])[:20],
    }


def recent(con, limit: int) -> list:
    rows = con.execute("select id, kind, status, error_code, tries, created_ms, ms, usage, prov, outcome from ai_jobs "
                       "where status!='cancelled' order by id desc limit ?", (limit,)).fetchall()
    out = []
    for j in rows:
        calls = [dict(r) for r in con.execute("select n, try_n, graph, role, model, at_ms, ms, input_tokens, output_tokens, usd, error "
                                              "from ai_traces where job_id=? order by n", (j["id"],))]
        out.append({"id": j["id"], "kind": j["kind"], "status": j["status"], "error_code": j["error_code"], "tries": j["tries"],
                    "created_ms": j["created_ms"], "ms": j["ms"], "usd": round(_usd(j["usage"]), 5),
                    "prov": S.jload(j["prov"], None), "outcome": S.jload(j["outcome"], None), "calls": calls})
    return out


def register(app) -> None:
    @app.get("/api/ops/ai")
    def ops_ai(days: int = 14, authorization: Optional[str] = Header(default=None)):
        AC.ops(authorization)
        with core.db() as con:
            return summary(con, max(1, min(days, 90)))

    @app.get("/api/ops/ai/jobs")
    def ops_ai_jobs(limit: int = 50, authorization: Optional[str] = Header(default=None)):
        AC.ops(authorization)
        with core.db() as con:
            return {"jobs": recent(con, max(1, min(limit, 200)))}
