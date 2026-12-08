"""Film Reader path with the stand-in model: a film with no scene map but a subtitle file. The scan queues the reader while
the Watch runs, the map is stored once, and the Introspect and REelVIEW use it. Then the waiting path: a second film whose
subtitle file only arrives after the Watch ended, so the Introspect waits on the reader and resumes."""
import json, os, shutil, sys, time
from pathlib import Path
import tempfile
BACKEND = Path(__file__).resolve().parent.parent          # backend/ (tests_ai sits inside it)
AGENTS = os.environ.get("SCENAPSE_AGENTS") or next((str(p) for p in (BACKEND.parent / "ai" / "agents", BACKEND.parent / "ai-core" / "agents")
                                                    if (p / "api.py").exists()), "")
DATA = tempfile.mkdtemp(prefix="scn-ai-test-")
os.makedirs(DATA + "/films", exist_ok=True)
os.environ["SCENAPSE_SETTLE_S"] = "0"            # these Watches end "now": do not wait for late chunks here
os.environ.update(SCENAPSE_DATA=DATA, SCENAPSE_FILMS=DATA + "/films", SCENAPSE_AI_FAKE="1", SCENAPSE_AGENTS=AGENTS, SCENAPSE_AI_IDLE_S="4",
                  SCENAPSE_LANDING=DATA + "/nolanding")
sys.path.insert(0, str(BACKEND)); sys.path.insert(0, str(BACKEND / "tests_ai"))
import app as core
from fastapi.testclient import TestClient
import seed, ai_adapter as A, ai_store as S, ai_api, ai_runner
from ai_runner import RUNNER
ai_runner.SCAN_S = 1
LEN = 1200


def srt(blocks):
    out, n = [], 1
    for a, z in blocks:
        t = a
        while t + 3 <= z:
            f = lambda s: f"{s // 3600:02d}:{s % 3600 // 60:02d}:{s % 60:02d},000"
            out.append(f"{n}\n{f(t)} --> {f(t + 3)}\nLine {n}, we keep talking.\n")
            n += 1; t += 4
    return "\n".join(out)


SUBS = srt([(50, 170), (180, 330), (340, 590), (800, 1000), (1005, 1080)])     # wordless 590 to 800, and 1080 to the end


def add_film(key, title, with_subs=True):
    os.makedirs(f"{DATA}/films/{key}", exist_ok=True)
    if with_subs:
        open(f"{DATA}/films/{key}/subtitles.srt", "w").write(SUBS)
    with core.db() as con:
        con.execute("insert or replace into films(key, title, year, runtime_s, kind, status, steps, subtitle_path, created_ms, updated_ms) "
                    "values(?,?,?,?,?,?,?,?,?,?)", (key, title, 2024, LEN, "film", "ready", "[]",
                                                    f"{key}/subtitles.srt" if with_subs else None, core.now_ms(), core.now_ms()))


def watch(c, email, title, ref, end=True):
    r = c.post("/api/signup", json={"name": "T " + email[:3], "email": email, "password": "password123", "viewer_name": email.split("@")[0] + "test"}); r.raise_for_status()
    web = r.json()["token"]
    phone = c.post("/api/signin", json={"who": email, "password": "password123", "device": "phone"}).json()["token"]
    H = {"Authorization": "Bearer " + web}; P = {"Authorization": "Bearer " + phone}
    t0 = int(time.time() * 1000) - 30 * 60_000
    wid = c.post("/api/watches", headers=H, json={"title": title, "duration_s": LEN, "media_s": 0, "wall_ms": t0, "service": "netflix",
                                                   "film_ref": ref}).json()["id"]
    for k in range(0, LEN, 30):
        rows = seed.motion_rows(t0, k, min(LEN, k + 30))
        csv = "epoch_ms,ax,ay,az,gx,gy,gz,rot_alpha,rot_beta,rot_gamma\n" + "".join(f"{t},{x:.4f},{y:.4f},{z:.4f},0,0,0,0,0,0\n" for t, x, y, z in rows)
        c.post("/api/recordings", headers=P, files={"file": ("c.csv", csv)}, data={"take": "take" + email[:3], "idx": str(k // 30), "start_ms": str(rows[0][0]),
               "end_ms": str(rows[-1][0]), "rows": str(len(rows)), "watch_id": str(wid), "source": "phone"}).raise_for_status()
    if end:
        c.post(f"/api/watches/{wid}/events", headers=H, json={"kind": "end", "media_s": LEN, "wall_ms": t0 + LEN * 1000}).raise_for_status()
    return H, wid


def q1(sql, *a):
    with core.db() as con:
        return con.execute(sql, a).fetchone()


def until(fn, what, secs=30):
    for _ in range(int(secs / 0.25)):
        v = fn()
        if v:
            return v
        time.sleep(0.25)
    raise AssertionError("timed out: " + what)


c = TestClient(core.app)
RUNNER.start()
# 1. the usual path: the reader runs during the Watch
add_film("paper-lanterns-2024", "Paper Lanterns")
H, wid = watch(c, "pia@example.com", "Paper Lanterns | Netflix", "scn:paper-lanterns-2024", end=False)
job = until(lambda: q1("select * from ai_jobs where kind='film_reader'"), "reader queued by the scan")
print("scan queued the reader: job", job["id"], "subject", job["subject"], "for watch", job["watch_id"])
until(lambda: q1("select 1 from ai_films"), "map stored")
with core.db() as con:
    row = con.execute("select * from ai_films").fetchone()
    d = json.loads(row["data"])
    print("map:", row["norm"], row["source"], len(d["scenes"]), "scenes; coverage", d["coverage"])
    for x in d["scenes"]:
        print("   ", x["id"], x["t0"], x["t1"], x["source"], x["label"], "|", x["ref"], "|", x["film_side"], "| credits" if x.get("credits") else "")
    j = con.execute("select payload from ai_jobs where id=?", (job["id"],)).fetchone()
    assert "srt_text" not in json.loads(j["payload"])["args"], "subtitle copy dropped from the job row"
    assert any(x["source"] == "silence" and x["label"] == A.WORDLESS for x in d["scenes"])
    assert d["scenes"][-1].get("credits"), "trailing wordless stretch taken for the credits"
# no second read for the same film
with core.db() as con:
    w = con.execute("select * from watches where id=?", (wid,)).fetchone()
    print("second queue:", ai_api.queue_film_reader(con, w))
c.post(f"/api/watches/{wid}/events", headers=H, json={"kind": "end", "media_s": LEN, "wall_ms": int(time.time() * 1000)}).raise_for_status()
with core.db() as con:
    w = con.execute("select * from watches where id=?", (wid,)).fetchone()
    W, meta = A.watch_input(con, w)
    print("watch_input:", meta["why"], len(W["scenes"]), "scenes recorded;", "sources", sorted({s.get("source") for s in W["scenes"]}))
    T, why = A.targets_for(W, first_watch=True)
    print("targets:", [(t["id"], t["slot"], [s["id"] for s in t["scenes"]]) for t in T])
    assert not any(s.get("credits") for t in T for s in t["scenes"] if t["slot"] != "watch_headline"), "no line on the credits"
r = c.post(f"/api/watches/{wid}/introspect/next", headers=H).json()
r = c.post(f"/api/watches/{wid}/introspect/answer", headers=H, json={"n": 1, "answer": "The long quiet bit in the middle", "declined": False}).json()
print("after Q1:", r["status"], r["turn"] and r["turn"]["question"])
c.post(f"/api/watches/{wid}/introspect/end", headers=H)
r = until(lambda: (lambda x: x if x["status"] in ("ready", "partial", "failed") else None)(c.get(f"/api/watches/{wid}/reelview", headers=H).json()), "reelview")
print("reelview:", r["status"], [b["scene"] for b in r["playback"]["beats"]] if r["playback"] else None)

# 2. the waiting path: the subtitle file arrives after the Watch ended
add_film("night-ferry-2023", "Night Ferry", with_subs=False)
H2, wid2 = watch(c, "rao@example.com", "Night Ferry | Netflix", "scn:night-ferry-2023")
r = c.post(f"/api/watches/{wid2}/introspect/next", headers=H2).json()
print("ferry Q1:", r["status"], r["turn"]["question"])
add_film("night-ferry-2023", "Night Ferry", with_subs=True)        # the finder found the file late
r = c.post(f"/api/watches/{wid2}/introspect/answer", headers=H2, json={"n": 1, "answer": "The ferry horn scene", "declined": False}).json()
print("ferry after Q1:", r["status"], r["done"], r["turn"] and r["turn"]["question"], "(the reader does not hold the viewer)")
assert r["status"] == "open" and r["turn"] and r["turn"]["question"] in ai_api.OPEN_FOLLOWUPS and r["turn"]["about"] is None, r
c.post(f"/api/watches/{wid2}/introspect/end", headers=H2)
r = c.get(f"/api/watches/{wid2}/reelview", headers=H2).json()
print("ferry reelview while reading:", r["status"], "later:", r.get("later"))
assert r["status"] in ("reading_film", "queued", "running", "ready", "partial") or (r["status"] in ("no_scenes", "none") and r.get("later")), r   # "none" + later: the map just landed, the scan has not queued the cassette yet
t1 = until(lambda: q1("select scenes from ai_turns where watch_id=? and n=1 and scenes is not null", wid2), "the early answer is placed once the film is read")
print("ferry Q1 answer placed at:", t1["scenes"])
r = until(lambda: (lambda x: x if x["status"] in ("ready", "partial", "failed") else None)(c.get(f"/api/watches/{wid2}/reelview", headers=H2).json()), "ferry reelview")
print("ferry reelview:", r["status"])
with core.db() as con:
    print("jobs:", [(j["kind"], j["status"], j["subject"], j["error_code"]) for j in con.execute("select * from ai_jobs order by id")])
print("ALL OK")
