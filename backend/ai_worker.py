"""The AI worker: a separate process that holds the agent libraries (LangGraph, the OpenAI and Gemini clients), so the web
server never loads them and stays small. ai_runner.py starts it when there is AI work and closes its stdin after a stretch
with nothing to do; the worker then finishes what is running and exits.

It never touches the database, sign-in tokens or recordings: it gets agent inputs and returns agent outputs.

Protocol, one JSON object per line.
  in : {"id": job id, "fn": function name, "args": {...}}
  out: {"ready": true, "version", "models", "fns", "pid"} once after start, then per job
       {"id", "ok": true, "result": {...}}  or  {"id", "ok": false, "code", "error"}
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


def main() -> int:
    sys.path.insert(0, AGENTS)
    try:
        import api
    except Exception as e:                       # missing packages or a broken agents folder: say so and stop
        send({"fatal": True, "error": f"{type(e).__name__}: {e}"[:500]})
        return 2
    AIError = getattr(api, "AIError", None) or type("AIError", (Exception,), {})

    def introspect_turn(watch, answer, asked_scenes=(), covered=(), turns=()):
        """Map one answer to scenes, then ask the next question: one trip for the viewer who is waiting."""
        a = api.introspect_answer(watch, answer, list(asked_scenes), list(covered))
        t = [dict(x) for x in turns]           # the caller sends every turn so far, the newest answer last
        if t:
            t[-1]["declined"] = bool(a.get("declined"))
        nxt = api.introspect_next(watch, t, a.get("covered") or [])
        return {"answer": a, "next": nxt}

    FNS = {n: getattr(api, n) for n in ("run_reelview", "booth_ask", "rack_lines", "splice_lines", "introspect_next",
                                        "introspect_answer", "history", "splice_marks", "read_film", "mixtapes", "pencil_call")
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
        try:
            send({"id": jid, "ok": True, "result": fn(**fit(fn, msg.get("args") or {}))})
        except AIError as e:
            send({"id": jid, "ok": False, "code": getattr(e, "code", None) or "provider", "error": str(e)[:500],
                  "usage": getattr(e, "usage", None)})      # what the failed try spent, so the dollar ceiling sees it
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
