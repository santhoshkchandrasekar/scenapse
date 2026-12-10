"""Every try of an AI job is paid for, so every try counts against the dollar ceiling (audit, Dec 10 2026).

Before this, a job that failed after its models had already run (for example the Writer timing out after the Analyst's
fifty tool calls) stored no usage at all, and a retried job kept only its last try's: the daily ceiling undercounted.
Stand-in model, no keys, a few seconds."""
import json, os, sys, tempfile
from pathlib import Path
BACKEND = Path(__file__).resolve().parent.parent
AGENTS = os.environ.get("SCENAPSE_AGENTS") or next((str(p) for p in (BACKEND.parent / "ai" / "agents", BACKEND.parent / "ai-core" / "agents")
                                                    if (p / "api.py").exists()), "")
DATA = tempfile.mkdtemp(prefix="scn-ai-spend-")
os.environ.update(SCENAPSE_DATA=DATA, SCENAPSE_AGENTS=AGENTS, SCENAPSE_AI_FAKE="1", SCENAPSE_AI_IDLE_S="30", SCENAPSE_LANDING=DATA + "/nolanding")
sys.path.insert(0, str(BACKEND)); sys.path.insert(0, AGENTS)
import app as core
import ai_api, ai_runner, ai_store as S
ai_runner.SCAN_S = 10 ** 6

TRY = {"by_model": {"gpt-6.2-sol": {"calls": 30, "input_tokens": 90000, "output_tokens": 6000, "usd": 0.24}}, "calls": 30, "usd_total": 0.24}
R = ai_runner.Runner()
with core.db() as con:
    vid = con.execute("insert into viewers(name, watcher_name, email, pw_hash, created_ms) values(?,?,?,?,?)",
                      ("Spend", "spendv", "spend@example.com", "x", core.now_ms())).lastrowid
    jid = S.enqueue(con, "rack_line", vid, {}, capped=False)


def run_once():
    with core.db() as con:
        con.execute("update ai_jobs set status='running', started_ms=?, tries=tries+1 where id=?", (core.now_ms(), jid))
    R.inflight[jid] = ("rack_line", 0.0, 0)


def row():
    with core.db() as con:
        return con.execute("select status, usage from ai_jobs where id=?", (jid,)).fetchone()


print("1. A try that fails after spending is counted, and the job goes back in the queue")
run_once(); R._finish({"id": jid, "ok": False, "code": "timeout", "error": "writer timed out", "usage": TRY})
r = row(); u = json.loads(r["usage"])
print("    status", r["status"], "| usd", u["usd_total"], "| tries paid", u["tries_paid"])
assert r["status"] == "queued" and abs(u["usd_total"] - 0.24) < 1e-9

print("2. A second failed try adds to it")
run_once(); R._finish({"id": jid, "ok": False, "code": "timeout", "error": "again", "usage": TRY})
u = json.loads(row()["usage"]); assert abs(u["usd_total"] - 0.48) < 1e-9 and u["by_model"]["gpt-6.2-sol"]["calls"] == 60, u

print("3. The successful third try adds its own, it does not overwrite")
run_once(); R._finish({"id": jid, "ok": True, "result": {"shown": None, "withheld": ["x"], "rewrites": 0, "usage": TRY}})
r = row(); u = json.loads(r["usage"])
print("    status", r["status"], "| usd", u["usd_total"], "| tries paid", u["tries_paid"])
assert abs(u["usd_total"] - 0.72) < 1e-9 and u["tries_paid"] == 3

print("4. The daily ceiling reads the sum")
with core.db() as con:
    assert abs(S._usd(con.execute("select usage from ai_jobs where id=?", (jid,))) - 0.72) < 1e-9

print("5. An agent failure carries what it spent up to the worker")
import api, fake
def boom(self, *a, **k): raise ConnectionError("upstream connect error 503")
fake.Fake._generate = boom
try:
    api.rack_lines(__import__("rack").sample()); raise SystemExit("should have failed")
except api.AIError as e:
    assert e.code == "provider" and isinstance(e.usage, dict) and "calls" in e.usage, e.usage
print("ALL OK")
