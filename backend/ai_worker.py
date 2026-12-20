"""The AI worker: a separate process that holds the agent libraries (LangGraph, the OpenAI and Gemini clients), so the web
server never loads them and stays small. ai_runner.py starts it when there is AI work and closes its stdin after a stretch
with nothing to do; the worker then finishes what is running and exits.

It never touches the database, sign-in tokens or recordings: it gets agent inputs and returns agent outputs.

Protocol, one JSON object per line.
  in : {"id": job id, "fn": function name, "args": {...}}
  out: {"ready": true, "version", "models", "fns", "pid"} once after start, then per job
       {"id", "ok": true, "result": {..., "usage", "trace", "prov"}}  or  {"id", "ok": false, "code", "error", "usage", "trace", "prov"}
       code: no_credit | rate_limited | timeout | provider (from api.AIError), bad_input, crash
"""
from __future__ import annotations

import inspect
import json
import os
import sys
import threading
import traceback
from concurrent.futures import ThreadPoolExecutor

AGENTS = os.path.abspath(os.environ.get("SCENAPSE_AGENTS") or os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "ai", "agents"))

_out = os.fdopen(os.dup(1), "w", buffering=1, encoding="utf-8")
os.dup2(2, 1)                 # whatever the graphs print goes to the log, never into the protocol
sys.stdout = sys.stderr
_lock = threading.Lock()


def send(d: dict) -> None:
    with _lock:
        _out.write(json.dumps(d, ensure_ascii=False, default=str) + "\n")
        _out.flush()


def _sum_usage(*us):
    """Two usage summaries (agents usage.summary shape) as one."""
    by: dict = {}
    for u in us:
        for m, v in ((u or {}).get("by_model") or {}).items():
            t = by.setdefault(m, {"calls": 0, "input_tokens": 0, "output_tokens": 0, "usd": 0.0})
            for k in ("calls", "input_tokens", "output_tokens", "usd"):
                t[k] = round(t[k] + (v.get(k) or 0), 5)
            if v.get("estimated"):
                t["estimated"] = True
            t["roles"] = sorted(set(t.get("roles", [])) | set(v.get("roles") or []))
    if not by:
        return None
    return {"calls": sum(v["calls"] for v in by.values()), "by_model": by,
            "usd_total": round(sum(v["usd"] for v in by.values()), 4)}


def main() -> int:
    sys.path.insert(0, AGENTS)
    try:
        import api
    except Exception as e:                       # missing packages or a broken agents folder: say so and stop
        send({"fatal": True, "error": f"{type(e).__name__}: {e}"[:500]})
        return 2
    AIError = getattr(api, "AIError", None) or type("AIError", (Exception,), {})
    try:
        from prov import describe
    except Exception:                            # an agents folder from before provenance: results still flow, unstamped
        def describe(fn, args, usage=None):
            return None

    def introspect_turn(watch, answer, asked_scenes=(), covered=(), turns=()):
        """Map one answer to scenes, then ask the next question: one trip for the viewer who is waiting."""
        a = api.introspect_answer(watch, answer, list(asked_scenes), list(covered))
        t = [dict(x) for x in turns]           # the caller sends every turn so far, the newest answer last
        if t:
            t[-1]["declined"] = bool(a.get("declined"))
        nxt = api.introspect_next(watch, t, a.get("covered") or [])
        # one job, two agent calls: its usage and trace are the sum of both (the backend reads them at the top level)
        return {"answer": a, "next": nxt, "usage": _sum_usage(a.get("usage"), nxt.get("usage")),
                "trace": (a.get("trace") or []) + (nxt.get("trace") or [])}

    FNS = {n: getattr(api, n) for n in ("run_reelview", "booth_ask", "rack_lines", "splice_lines", "introspect_next",
                                        "introspect_answer", "history", "splice_marks", "read_film", "mixtapes", "pencil_call", "suggest_next")
           if hasattr(api, n)}

    def fit(fn, args: dict) -> dict:
        """Only the arguments this version of the function takes (a newer backend may send one an older agents folder lacks)."""
        try:
            ps = inspect.signature(fn).parameters
        except (TypeError, ValueError):
            return args
        if any(p.kind == p.VAR_KEYWORD for p in ps.values()):
            return args
        return {k: v for k, v in args.items() if k in ps}
    FNS["introspect_turn"] = introspect_turn
    send({"ready": True, "version": getattr(api, "VERSION", "?"), "models": api.models() if hasattr(api, "models") else {},
          "fns": sorted(FNS), "pid": os.getpid()})
    pool = ThreadPoolExecutor(max_workers=int(os.environ.get("SCENAPSE_AI_THREADS", "4")))

    def run(msg: dict) -> None:
        jid = msg.get("id")
        try:
            fn = FNS[msg.get("fn")]
        except KeyError:
            send({"id": jid, "ok": False, "code": "bad_input", "error": f"unknown function {msg.get('fn')}"})
            return
        args = fit(fn, msg.get("args") or {})
        try:
            res = fn(**args)
            if isinstance(res, dict):                        # what made it: prompts, models, code, input (agents prov.py)
                res["prov"] = describe(msg.get("fn"), args, res.get("usage"))
            send({"id": jid, "ok": True, "result": res})
        except AIError as e:
            send({"id": jid, "ok": False, "code": getattr(e, "code", None) or "provider", "error": str(e)[:500],
                  "usage": getattr(e, "usage", None),        # what the failed try spent, so the dollar ceiling sees it
                  "trace": getattr(e, "trace", None) or [], "prov": describe(msg.get("fn"), args, getattr(e, "usage", None))})
        except (ValueError, KeyError, TypeError) as e:
            traceback.print_exc()
            send({"id": jid, "ok": False, "code": "bad_input", "error": f"{type(e).__name__}: {e}"[:500]})
        except Exception as e:
            traceback.print_exc()
            send({"id": jid, "ok": False, "code": "crash", "error": f"{type(e).__name__}: {e}"[:500]})

    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            msg = json.loads(line)
        except ValueError:
            continue
        pool.submit(run, msg)
    pool.shutdown(wait=True)              # stdin closed: finish what is running, then exit
    return 0


if __name__ == "__main__":
    sys.exit(main())
