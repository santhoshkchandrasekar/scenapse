"""What the AI cost: jobs, model calls, tokens and known dollars per kind of work, for the last N days (default 1).
On Fly: fly ssh console -C "python /srv/backend/ai_usage.py 7". Dollars cover only models whose price the agents list
(ai/agents/usage.py); the rest show tokens only."""
import json
import os
import sqlite3
import sys
import time
from pathlib import Path

DB = Path(os.environ.get("SCENAPSE_DATA", Path(__file__).resolve().parent / "data")) / "scenapse.db"   # as app.py


def report(days: int = 1) -> dict:
    since = int(time.time() * 1000) - days * 86400_000
    out: dict = {}
    con = sqlite3.connect(f"file:{DB}?mode=ro", uri=True)     # read only: never touches the server's queue
    con.row_factory = sqlite3.Row
    with con:
        for r in con.execute("select kind, status, usage from ai_jobs where created_ms>=?", (since,)):
            k = out.setdefault(r["kind"], {"jobs": 0, "done": 0, "failed": 0, "calls": 0, "input_tokens": 0, "output_tokens": 0, "usd_known": 0.0})
            k["jobs"] += 1
            k["done"] += r["status"] == "done"
            k["failed"] += r["status"] == "failed"
            u = json.loads(r["usage"]) if r["usage"] else {}
            for m in (u.get("by_model") or {}).values():
                k["calls"] += m.get("calls") or 0
                k["input_tokens"] += m.get("input_tokens") or 0
                k["output_tokens"] += m.get("output_tokens") or 0
                k["usd_known"] = round(k["usd_known"] + (m.get("usd") or 0), 4)
    return out


if __name__ == "__main__":
    d = int(sys.argv[1]) if len(sys.argv) > 1 else 1
    rep = report(d)
    print(f"AI work, last {d} day(s), as of {time.strftime('%Y-%m-%d %H:%M UTC', time.gmtime())}")
    for kind, k in sorted(rep.items()):
        print(f"  {kind:13} jobs {k['jobs']:4} (done {k['done']}, failed {k['failed']})  calls {k['calls']:5}  "
              f"tokens in {k['input_tokens']:8} out {k['output_tokens']:7}  known ${k['usd_known']:.4f}")
    print(f"  total known ${sum(k['usd_known'] for k in rep.values()):.4f}")
