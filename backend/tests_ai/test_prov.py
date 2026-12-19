"""Provenance and traces (MLOps pass, Dec 13 2026). Stand-in model, no keys, about half a minute.

1. A database made before provenance gets the new columns on start (the live one is such a database).
2. After an Introspect, a REelVIEW, two Booth asks and the Room line run through the real server path, every stored AI
   output names the job that made it, and that job's provenance names the prompts, the model per role, the graph and code
   hashes and the input hash. Questions and answers written by code (the first question, open follow-ups) carry none.
3. Every job that called a model has trace rows, and its outcome counts shown and withheld lines.
4. The ops view adds it up, and is closed without the ops token."""
import json, os, sqlite3, sys, tempfile, time
from pathlib import Path
BACKEND = Path(__file__).resolve().parent.parent
AGENTS = os.environ.get("SCENAPSE_AGENTS") or next((str(p) for p in (BACKEND.parent / "ai" / "agents", BACKEND.parent / "ai-core" / "agents")
                                                    if (p / "api.py").exists()), "")
DATA = tempfile.mkdtemp(prefix="scn-ai-prov-")
os.environ.update(SCENAPSE_DATA=DATA, SCENAPSE_AGENTS=AGENTS, SCENAPSE_AI_FAKE="1", SCENAPSE_AI_IDLE_S="4",
                  SCENAPSE_LANDING=DATA + "/nolanding", SCENAPSE_OPS_TOKEN="ops-test-token-0123456789")

print("1. An older database gets the provenance columns")
old = sqlite3.connect(os.path.join(DATA, "scenapse.db"))
old.executescript("""
create table ai_jobs(id integer primary key, kind text not null, viewer_id integer not null, watch_id integer, splice_id integer,
  ref_id integer, subject text, status text not null default 'queued', priority integer not null default 1, tries integer not null default 0,
  not_before_ms integer, payload text, error text, error_code text, created_ms integer not null, started_ms integer, finished_ms integer,
  ms integer, usage text);
create table ai_outputs(id integer primary key, viewer_id integer not null, watch_id integer, splice_id integer, slot text not null,
  version integer not null, final integer not null default 1, data text not null, work text, made_ms integer not null);
create table ai_turns(id integer primary key, watch_id integer not null, viewer_id integer not null, n integer not null,
  question text not null, about text, asked_scenes text, answer text, declined integer, scenes text, asked_ms integer not null,
  answered_ms integer, unique(watch_id, n));
create table ai_asks(id integer primary key, viewer_id integer not null, watch_id integer, scope text not null, question text not null,
  status text not null, answer text, saved_ms integer, created_ms integer not null, done_ms integer);
create table ai_films(id integer primary key, norm text not null, title text not null, data text not null, source text, made_ms integer not null);
""")
old.commit(); old.close()

sys.path.insert(0, str(BACKEND)); sys.path.insert(0, str(BACKEND / "tests_ai"))
import app as core
from fastapi.testclient import TestClient
import seed, ai_store as S
with core.db() as con:
    for table, col, _ in S.PROV_COLUMNS:
        assert col in {r[1] for r in con.execute(f"pragma table_info({table})")}, (table, col)
print("    ok:", len(S.PROV_COLUMNS), "columns")

print("2. Every stored AI output carries its job and provenance")
c = TestClient(core.app)
s = seed.run(c)
H = {"Authorization": "Bearer " + s["web"]}
wid = s["watch_id"]
r = c.post(f"/api/watches/{wid}/introspect/next", headers=H).json()
for a in ["When the robot told him he broke her heart", "The battle was loud", "Nothing else", "No", "No"]:
    turn = r.get("turn")
    if not turn or r.get("done"):
        break
    r = c.post(f"/api/watches/{wid}/introspect/answer", headers=H, json={"n": turn["n"], "answer": a, "declined": False}).json()
for _ in range(120):
    r = c.get(f"/api/watches/{wid}/reelview", headers=H).json()
    if r["status"] in ("ready", "partial", "failed"):
        break
    time.sleep(0.5)
assert r["status"] in ("ready", "partial"), r["status"]


def settled(b):
    for _ in range(120):
        if b["status"] not in ("queued", "running"):
            break
        time.sleep(0.25); b = c.get(f"/api/booth/asks/{b['id']}", headers=H).json()
    return b


settled(c.post("/api/booth/asks", headers=H, json={"question": "Where was I held the longest?", "scope": "watch", "watch_id": wid}).json())
settled(c.post("/api/booth/asks", headers=H, json={"question": "What keeps catching me?", "scope": "rack"}).json())
c.get("/api/rack/line", headers=H)
for _ in range(60):                                          # the Room line is queued in the background
    with core.db() as con:
        if not con.execute("select count(*) from ai_jobs where status in ('queued','running')").fetchone()[0]:
            break
    time.sleep(0.5)

NEED = ("ai", "gate", "graph_sha", "code_sha", "prompt_sha", "prompts", "models", "called", "input_sha")


def check(prov, where):
    p = json.loads(prov)
    miss = [k for k in NEED if not p.get(k)]
    assert not miss, (where, miss, p)
    assert all(":" in v for v in p["models"].values()), (where, p["models"])
    return p


with core.db() as con:
    outs = con.execute("select slot, job_id, prov from ai_outputs").fetchall()
    assert any(o["slot"] == "reelview" for o in outs), [o["slot"] for o in outs]
    for o in outs:
        assert o["job_id"], o["slot"]
        p = check(o["prov"], o["slot"])
        j = con.execute("select kind, prov from ai_jobs where id=?", (o["job_id"],)).fetchone()
        assert json.loads(j["prov"])["input_sha"] == p["input_sha"]
    print("    outputs:", sorted({o["slot"] for o in outs}))
    turns = con.execute("select n, question, job_id, prov, scenes_job_id, answer from ai_turns where watch_id=? order by n", (wid,)).fetchall()
    assert turns[0]["job_id"] is None and turns[0]["prov"] is None            # the first question is fixed text, written by code
    asked = [t for t in turns if t["job_id"]]
    assert asked, "no question was written by a model"
    for t in asked:
        check(t["prov"], f"turn {t['n']}")
    assert any(t["scenes_job_id"] for t in turns if t["answer"]), "no answer was placed on scenes by a model"
    print("    turns:", [(t["n"], bool(t["job_id"]), bool(t["scenes_job_id"])) for t in turns])
    asks = con.execute("select scope, status, job_id, prov from ai_asks").fetchall()
    assert len(asks) == 2
    for a in asks:
        assert a["job_id"], a["scope"]
        p = check(a["prov"], "ask " + a["scope"])
        assert p["graph"] == ("critaique" if a["scope"] == "watch" else "rack"), p["graph"]
    print("    asks:", [(a["scope"], a["status"]) for a in asks])

print("3. Traces and outcomes")
with core.db() as con:
    jobs = con.execute("select id, kind, status, prov, outcome, usage from ai_jobs where status='done'").fetchall()
    assert jobs
    for j in jobs:
        n = con.execute("select count(*) from ai_traces where job_id=?", (j["id"],)).fetchone()[0]
        oc = json.loads(j["outcome"])
        assert "shown" in oc and "withheld" in oc, oc
        if json.loads(j["prov"]).get("called"):
            assert n > 0, (j["kind"], "no trace rows")
        print(f"    job {j['id']} {j['kind']}: {n} calls traced, outcome {oc['shown']} shown / {oc['withheld']} withheld")
    ki = con.execute("select usage from ai_jobs where kind='introspect' and status='done' and usage is not null").fetchall()
    assert ki, "Introspect turns must count their calls toward the day's spend"
    tr = con.execute("select graph, role, model, at_ms, ms from ai_traces limit 1").fetchone()
    assert tr["graph"] and tr["role"] and tr["model"] and tr["at_ms"]

print("4. The ops view")
assert c.get("/api/ops/ai").status_code == 401
assert c.get("/api/ops/ai", headers={"Authorization": "Bearer wrong"}).status_code == 401
d = c.get("/api/ops/ai?days=7", headers={"Authorization": "Bearer ops-test-token-0123456789"}).json()
assert d["totals"]["jobs"] >= len(jobs), d["totals"]
assert d["daily"] and d["kinds"] and d["models"] and d["versions"], list(d)
assert all(k in d["kinds"][0] for k in ("kind", "jobs", "failed", "p50_s", "p95_s", "shown", "withheld")), d["kinds"][0]
j1 = c.get("/api/ops/ai/jobs?limit=5", headers={"Authorization": "Bearer ops-test-token-0123456789"}).json()["jobs"]
assert j1 and "prov" in j1[0] and "calls" in j1[0]
assert not ({"payload", "args", "data", "work"} & set(j1[0]))              # no viewer data in the ops view
assert "When the robot" not in json.dumps(j1) and "When the robot" not in json.dumps(d)
print("    totals:", d["totals"])
assert d["totals"]["stamped_pct"] == 100.0, d["totals"]
print("ALL OK")
