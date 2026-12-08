"""Booth extras with the stand-in model: one viewer, three Watches (one library film, two films mapped by the Film Reader),
then Mixtapes, the pre-Watch call for a fourth film nobody has watched, and the rule that an unchanged cassette is not rewritten."""
import json, os, sys, time
from pathlib import Path
import tempfile
BACKEND = Path(__file__).resolve().parent.parent          # backend/ (tests_ai sits inside it)
AGENTS = os.environ.get("SCENAPSE_AGENTS") or next((str(p) for p in (BACKEND.parent / "ai" / "agents", BACKEND.parent / "ai-core" / "agents")
                                                    if (p / "api.py").exists()), "")
DATA = tempfile.mkdtemp(prefix="scn-ai-test-")
os.makedirs(DATA + "/films", exist_ok=True)
os.environ.update(SCENAPSE_DATA=DATA, SCENAPSE_FILMS=DATA + "/films", SCENAPSE_AI_FAKE="1", SCENAPSE_AGENTS=AGENTS, SCENAPSE_AI_IDLE_S="4",
                  SCENAPSE_LANDING=DATA + "/nolanding")
sys.path.insert(0, str(BACKEND)); sys.path.insert(0, str(BACKEND / "tests_ai"))
import app as core
from fastapi.testclient import TestClient
import seed, ai_adapter as A, ai_store as S, ai_api, ai_runner
from ai_runner import RUNNER
ai_runner.SCAN_S = 1


def srt(blocks):
    out, n = [], 1
    f = lambda s: f"{s // 3600:02d}:{s % 3600 // 60:02d}:{s % 60:02d},000"
    for a, z in blocks:
        t = a
        while t + 3 <= z:
            out.append(f"{n}\n{f(t)} --> {f(t + 3)}\nLine {n}, we keep talking.\n")
            n += 1; t += 4
    return "\n".join(out)


SUBS = srt([(50, 170), (180, 330), (340, 590), (800, 1000), (1005, 1080)])


def add_film(key, title):
    os.makedirs(f"{DATA}/films/{key}", exist_ok=True)
    open(f"{DATA}/films/{key}/subtitles.srt", "w").write(SUBS)
    with core.db() as con:
        con.execute("insert or replace into films(key, title, year, runtime_s, kind, status, steps, subtitle_path, created_ms, updated_ms) "
                    "values(?,?,?,?,?,?,?,?,?,?)", (key, title, 2024, 1200, "film", "ready", "[]", f"{key}/subtitles.srt", core.now_ms(), core.now_ms()))


def until(fn, what, secs=40):
    for _ in range(int(secs / 0.25)):
        v = fn()
        if v:
            return v
        time.sleep(0.25)
    raise AssertionError("timed out: " + what)


c = TestClient(core.app)
RUNNER.start()
r = c.post("/api/signup", json={"name": "Mina Test", "email": "mina@example.com", "password": "password123", "viewer_name": "minatest"}); r.raise_for_status()
H = {"Authorization": "Bearer " + r.json()["token"]}
P = {"Authorization": "Bearer " + c.post("/api/signin", json={"who": "mina@example.com", "password": "password123", "device": "phone"}).json()["token"]}


def watch(title, ref, length, n):
    t0 = int(time.time() * 1000) - (5 - n) * 3600_000
    wid = c.post("/api/watches", headers=H, json={"title": title, "duration_s": length, "media_s": 0, "wall_ms": t0, "service": "netflix",
                                                   **({"film_ref": ref} if ref else {})}).json()["id"]
    for k in range(0, length, 30):
        rows = seed.motion_rows(t0, k, min(length, k + 30))
        csv = "epoch_ms,ax,ay,az,gx,gy,gz,rot_alpha,rot_beta,rot_gamma\n" + "".join(f"{t},{x:.4f},{y:.4f},{z:.4f},0,0,0,0,0,0\n" for t, x, y, z in rows)
        c.post("/api/recordings", headers=P, files={"file": ("c.csv", csv)}, data={"take": f"takeM{n}", "idx": str(k // 30), "start_ms": str(rows[0][0]),
               "end_ms": str(rows[-1][0]), "rows": str(len(rows)), "watch_id": str(wid), "source": "phone"}).raise_for_status()
    c.post(f"/api/watches/{wid}/events", headers=H, json={"kind": "end", "media_s": length, "wall_ms": t0 + length * 1000}).raise_for_status()
    return wid


add_film("paper-lanterns-2024", "Paper Lanterns"); add_film("night-ferry-2023", "Night Ferry")
w1 = watch("Tears of Steel", None, 734, 1)
w2 = watch("Paper Lanterns | Netflix", "scn:paper-lanterns-2024", 1200, 2)
w3 = watch("Night Ferry | Netflix", "scn:night-ferry-2023", 1200, 3)
until(lambda: (lambda n: n >= 2)(core.db.__wrapped__ if False else __import__("sqlite3").connect(core.DB_PATH).execute("select count(*) from ai_films").fetchone()[0]), "both films mapped")
with core.db() as con:
    rack, meta = A.rack_input(con, con.execute("select viewer_id from watches where id=?", (w1,)).fetchone()[0])
    print("rack:", {k: v for k, v in meta.items()}, "films", [(f["title"], f["min"], len(f["scenes"])) for f in rack["films"].values()])
    assert len(rack["splices"]) == 3
    assert any(sc.get("film_side") for f in rack["films"].values() for sc in f["scenes"]), "scene descriptions ride on the Rack"
# Mixtapes
r = c.get("/api/booth/mixtapes", headers=H).json(); print("mixtapes first call:", r["status"])
r = until(lambda: (lambda x: x if x["status"] == "ready" else None)(c.get("/api/booth/mixtapes", headers=H).json()), "mixtapes")
print("mixtapes:", [(t["id"], t["title"], t["title_by"], len(t["tracks"])) for t in r["tapes"]])
for t in r["tapes"][:1]:
    print("   track:", t["tracks"][0])
n_jobs = lambda k: __import__("sqlite3").connect(core.DB_PATH).execute("select count(*) from ai_jobs where kind=?", (k,)).fetchone()[0]
a = n_jobs("mixtapes"); c.get("/api/booth/mixtapes", headers=H); assert n_jobs("mixtapes") == a, "an unchanged Rack is not cut again"
# the pre-Watch call for a film nobody has watched
add_film("glass-harbor-2025", "Glass Harbor")
r = c.get("/api/booth/call", headers=H, params={"film_ref": "scn:glass-harbor-2025"}).json(); print("call first:", r["status"])
assert r["status"] == "reading_film", r
r = until(lambda: (lambda x: x if x["status"] not in ("reading_film",) else None)(c.get("/api/booth/call", headers=H, params={"film_ref": "scn:glass-harbor-2025"}).json()), "film read")
r = until(lambda: (lambda x: x if x["status"] == "ready" else None)(c.get("/api/booth/call", headers=H, params={"film_ref": "scn:glass-harbor-2025"}).json()), "call")
print("call:", r["status"], "marks", r["marks"], "| reason:", r["reason"])
r2 = c.get("/api/booth/call", headers=H, params={"title": "Tears of Steel"}).json(); print("call for a film already watched:", r2["status"])
assert r2["status"] == "watched"
# an unchanged cassette is not written again
c.post(f"/api/watches/{w1}/introspect/end", headers=H, json={"skipped": True})
r = until(lambda: (lambda x: x if x["status"] in ("ready", "partial", "failed") else None)(c.get(f"/api/watches/{w1}/reelview", headers=H).json()), "reelview")
before = n_jobs("reelview")
r = c.post(f"/api/watches/{w1}/reelview", headers=H).json()
print("reelview", r["status"], "| asked again:", "queued" if r["queued"] else r.get("why_not"), "| jobs", before, "->", n_jobs("reelview"))
with core.db() as con:                      # as if every line had cleared: a finished cassette with the same inputs stays as it is
    con.execute("update ai_jobs set status='cancelled' where kind='reelview' and status in ('queued','running')")
    con.execute("update ai_outputs set final=1 where slot='reelview' and watch_id=?", (w1,))
settled = n_jobs("reelview")
r = c.post(f"/api/watches/{w1}/reelview", headers=H).json()
print("finished cassette asked again:", r["status"], r.get("why_not"), "| jobs", n_jobs("reelview"))
assert r["why_not"] == "unchanged" and n_jobs("reelview") == settled
with core.db() as con:
    print("usage stored on jobs:", con.execute("select count(*) from ai_jobs where usage is not null").fetchone()[0], "of",
          con.execute("select count(*) from ai_jobs where status='done'").fetchone()[0], "done")
print("ALL OK")
