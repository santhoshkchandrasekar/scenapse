"""End to end: seed a Watch, check the adapter, run Introspect, REelVIEW, Booth, Room line.
By default with the stand-in model (no keys, no network, a few seconds). With SCENAPSE_AI_REAL=1 and both provider keys in the
environment it runs the real models through the same server path (about 3 to 6 minutes, real cost: it prints the tokens used
and saves the cassette it wrote to a JSON file for reading). The Watch is synthetic either way."""
import json, os, shutil, sys, time
from pathlib import Path
import tempfile
BACKEND = Path(__file__).resolve().parent.parent          # backend/ (tests_ai sits inside it)
AGENTS = os.environ.get("SCENAPSE_AGENTS") or next((str(p) for p in (BACKEND.parent / "ai" / "agents", BACKEND.parent / "ai-core" / "agents")
                                                    if (p / "api.py").exists()), "")
DATA = tempfile.mkdtemp(prefix="scn-ai-test-")
REAL = bool(os.environ.get("SCENAPSE_AI_REAL"))
os.environ.update(SCENAPSE_DATA=DATA, SCENAPSE_AGENTS=AGENTS, SCENAPSE_AI_IDLE_S="4", SCENAPSE_LANDING=DATA + "/nolanding")
if REAL:
    os.environ.pop("SCENAPSE_AI_FAKE", None)
else:
    os.environ["SCENAPSE_AI_FAKE"] = "1"
SLOW = 40 if REAL else 1          # real models take minutes where the stand-in takes a moment
sys.path.insert(0, str(BACKEND)); sys.path.insert(0, str(BACKEND / "tests_ai"))
import app as core
from fastapi.testclient import TestClient
import seed, ai_adapter as A, ai_store as S
from ai_runner import RUNNER
c = TestClient(core.app)
s = seed.run(c)
H = {"Authorization": "Bearer " + s["web"]}
wid = s["watch_id"]
with core.db() as con:
    w = con.execute("select * from watches where id=?", (wid,)).fetchone()
    t = time.time(); W, meta = A.watch_input(con, w); print("watch_input %.2fs" % (time.time() - t), {k: v for k, v in meta.items() if k != "seen"})
    for x in W["scenes"]: print("  ", x["id"], x["t0"], x["secs"], x["state"], x["moving_pct"], x["hr_median"], x["hr_peak"], x["label"])
    for e in W["events"]: print("   EV", e)
    print("   unsaid", W["unsaid"], "hold_s", W["hold_s"], "caveats", W["caveats"])
    T, why = A.targets_for(W, first_watch=True)
    for x in T: print("   T", x["id"], x["slot"], [y["id"] for y in x["scenes"]], why[x["id"]])
# Introspect
r = c.get(f"/api/watches/{wid}/reelview", headers=H).json(); print("reelview before:", r["status"]); assert r["status"] == "waiting_introspect"
r = c.post(f"/api/watches/{wid}/introspect/next", headers=H).json(); print("Q1:", r["turn"]); assert r["turn"]["question"] == "What stayed with you?"
answers = ["When the robot Celia told Thom he broke her heart", "", "The battle was loud", "Not much", "Nothing else"]
n = 1
while True:
    turn = r.get("turn")
    if not turn or r.get("done"):
        break
    a = answers[min(n - 1, len(answers) - 1)]
    r = c.post(f"/api/watches/{wid}/introspect/answer", headers=H, json={"n": turn["n"], "answer": a, "declined": not a}).json()
    for _ in range(240 if REAL else 0):                      # the route waits 20 s; a real question can take longer
        if r["status"] != "thinking":
            break
        time.sleep(0.5); r = c.get(f"/api/watches/{wid}/introspect", headers=H).json()
    print(f"  answered {turn['n']} -> status {r['status']} done {r['done']} next {r['turn'] and r['turn']['question']} about {r['turn'] and r['turn']['about']}")
    n += 1
    if n > 8: break
# REelVIEW job
for i in range(60 * SLOW):
    r = c.get(f"/api/watches/{wid}/reelview", headers=H).json()
    if r["status"] in ("ready", "partial", "failed"): break
    time.sleep(0.5)
print("reelview:", r["status"], "version", r["version"], r.get("error"))
# each turn says where it sits on the film, so the page can pin it on the Spoken reel (a look-up, no model call)
it = c.get(f"/api/watches/{wid}/introspect", headers=H).json()
print("introspect places:", [(t["n"], t["at"] and (t["at"]["t0_s"], t["at"]["t1_s"]), t["said_at"] and [(x["scene_ids"][0], x["t0_s"]) for x in t["said_at"]]) for t in it["turns"]], "film_s", it["film_s"])
assert it["film_s"] and all("at" in t and "said_at" in t for t in it["turns"]), it
for t in it["turns"]:
    for sp in ([t["at"]] if t["at"] else []) + (t["said_at"] or []):
        assert 0 <= sp["t0_s"] < sp["t1_s"] <= it["film_s"] and sp["scene_ids"], t
assert any(t["at"] for t in it["turns"]), "no question carried its place on the film"
pb = r["playback"]
if pb:
    print(json.dumps({k: pb[k] for k in ("head", "rack_line", "withheld", "notes")}, indent=1)[:900])
    for b in pb["beats"]: print("   BEAT", b["t"], b["kind"], b["scene"], "|", b["line"], "|", b["words"])
    print("   readings", [(x["label"], x["reading"]["line"]) for x in pb["scenes"] if x["reading"]])
    print("   arcs", [(x["n"], x["scene_ids"]) for x in pb["arcs"] or []])
    assert pb["arcs"] and all(x.get("arc") for x in pb["scenes"]), "the library map names arcs, so playback must carry them"
    assert [i for x in pb["arcs"] for i in x["scene_ids"]] == [x["id"] for x in pb["scenes"]]
cas = c.get(f"/api/watches/{wid}/cassette", headers=H).json()
print("cassette playback format:", (cas.get("playback") or {}).get("format"), "spoken:", (cas["record"].get("spoken") or {}).get("from"), len((cas["record"].get("spoken") or {}).get("answers", [])))
ev = c.get("/v1/events?after=0", headers=H).json()["events"]
print("outbox:", [(e["type"], e["slot"]) for e in ev if e["type"] != "recording.progress"])
# Booth
def settled(b):
    for _ in range(400 if REAL else 0):                      # the route waits 30 s; a real answer can take longer
        if b["status"] not in ("queued", "running"):
            break
        time.sleep(0.5); b = c.get(f"/api/booth/asks/{b['id']}", headers=H).json()
    return b


b = settled(c.post("/api/booth/asks", headers=H, json={"question": "Where was I held the longest?", "scope": "watch", "watch_id": wid}).json()); print("booth watch:", b["status"], b["answer"])
b2 = settled(c.post("/api/booth/asks", headers=H, json={"question": "What keeps catching me?", "scope": "rack"}).json()); print("booth rack:", b2["status"], b2["answer"])
sv = c.post(f"/api/booth/asks/{b['id']}/save", headers=H, json={"saved": True}).json(); print("saved:", sv["saved"])
print("rack line:", c.get("/api/rack/line", headers=H).json())
print("status:", c.get("/api/ai/status", headers=H).json())
with core.db() as con:
    print("jobs:", [(r["id"], r["kind"], r["status"], r["error_code"], r["ms"]) for r in con.execute("select * from ai_jobs order by id")])
if REAL:
    out = os.path.join(DATA, "real-cassette.json")
    with core.db() as con:
        o = con.execute("select data, work from ai_outputs where slot='reelview' order by version desc limit 1").fetchone()
        json.dump({"playback": json.loads(o["data"]) if o else None, "withheld": (json.loads(o["work"]) if o and o["work"] else {}).get("withheld"),
                   "introspect": [dict(r) for r in con.execute("select n, question, about, answer, scenes from ai_turns order by n")],
                   "booth": [b, b2]}, open(out, "w"), indent=1, default=str)
        use = {}
        for r in con.execute("select kind, usage from ai_jobs where usage is not null"):
            for m, v in (json.loads(r["usage"]).get("by_model") or {}).items():
                u = use.setdefault((r["kind"], m), [0, 0, 0, 0.0]); u[0] += v.get("calls") or 0; u[1] += v.get("input_tokens") or 0
                u[2] += v.get("output_tokens") or 0; u[3] += v.get("usd") or 0
    for (k, m), u in sorted(use.items()):
        print(f"   used {k:11} {m:24} calls {u[0]:3} in {u[1]:7} out {u[2]:6} known ${u[3]:.4f}")
    print("real cassette saved to", out)
# Overdub on any scene (CAS-23): words on a scene with no line, or on a stretch outside the map, are kept and served at once, with no new run
r = c.get(f"/api/watches/{wid}/reelview", headers=H).json(); v0 = r["version"]; sid = r["playback"]["scenes"][-1]["id"]
x = c.post(f"/api/watches/{wid}/overdub", headers=H, json={"scene_id": sid, "words": "  I  was somewhere else here "}); assert x.status_code == 200 and x.json() == {"ok": True, "queued": False, "why_not": "kept"}, x.text
x = c.post(f"/api/watches/{wid}/overdub", headers=H, json={"scene_id": sid, "words": "I drifted here"}); assert x.status_code == 200, x.text
x = c.post(f"/api/watches/{wid}/overdub", headers=H, json={"at_s": 5 * 3600, "words": "After the credits"}); assert x.status_code == 200, x.text
assert c.post(f"/api/watches/{wid}/overdub", headers=H, json={"scene_id": "nope", "words": "x"}).status_code == 404
assert c.post(f"/api/watches/{wid}/overdub", headers=H, json={"words": "x"}).status_code == 404
r = c.get(f"/api/watches/{wid}/reelview", headers=H).json(); sp = r["playback"]["spoken"]
assert r["version"] == v0 and r["status"] in ("ready", "partial"), (r["status"], r["version"])
assert [q["words"] for q in sp if q.get("scene_id") == sid][-1] == "I drifted here" and not any(q["words"] == "I was somewhere else here" for q in sp), sp
assert any(q.get("at_s") == 5 * 3600 and q["words"] == "After the credits" for q in sp), sp
print("overdub on any scene: kept and served, version", r["version"])
time.sleep(7)
print("worker after idle:", RUNNER.status()["worker"])
