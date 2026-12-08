"""The waiting rule (Dec 7 2026): live steps never wait, built things alert once when whole, made-ahead things are queued
without anyone asking, and a cassette that could not be written is kept and written later. Stand-in model, a few seconds."""
import json, os, sys, time
from pathlib import Path
import tempfile
BACKEND = Path(__file__).resolve().parent.parent
AGENTS = os.environ.get("SCENAPSE_AGENTS") or next((str(p) for p in (BACKEND.parent / "ai" / "agents", BACKEND.parent / "ai-core" / "agents")
                                                    if (p / "api.py").exists()), "")
DATA = tempfile.mkdtemp(prefix="scn-ai-wait-")
os.environ.update(SCENAPSE_DATA=DATA, SCENAPSE_AGENTS=AGENTS, SCENAPSE_AI_FAKE="1", SCENAPSE_AI_IDLE_S="30", SCENAPSE_LANDING=DATA + "/nolanding")
sys.path.insert(0, str(BACKEND)); sys.path.insert(0, str(BACKEND / "tests_ai"))
import app as core
from fastapi.testclient import TestClient
import seed, ai_api, ai_runner, ai_store as S
from ai_runner import RUNNER
ai_runner.SCAN_S = 10 ** 6                    # scans are called by hand here, so each step is seen on its own
c = TestClient(core.app)


def q1(sql, *a):
    with core.db() as con:
        return con.execute(sql, a).fetchone()


def until(fn, what, secs=40):
    for _ in range(int(secs / 0.25)):
        v = fn()
        if v:
            return v
        time.sleep(0.25)
    raise AssertionError("timed out: " + what)


def alerts(h):
    return c.get("/api/alerts", headers=h).json()["alerts"]


s = seed.run(c)                               # Tears of Steel, ended 18 minutes ago, phone + pulse recorded
H, P, wid = {"Authorization": "Bearer " + s["web"]}, {"Authorization": "Bearer " + s["phone"]}, s["watch_id"]
vid = q1("select viewer_id from watches where id=?", wid)[0]

print("1. A written question that is late is let go: an open question at once, never a dead screen")
r = c.post(f"/api/watches/{wid}/introspect/next", headers=H).json()
assert r["turn"]["question"] == "What stayed with you?"
with core.db() as con:                        # the answer is in, and the job writing the next question is stuck
    con.execute("update ai_turns set answer=?, declined=0, answered_ms=? where watch_id=? and n=1", ("The robot Celia scene", core.now_ms(), wid))
    stuck = S.enqueue(con, "introspect", vid, {"fn": "introspect_next", "args": {}}, watch_id=wid)
    con.execute("update ai_jobs set not_before_ms=?, created_ms=? where id=?", (core.now_ms() + 10 ** 9, core.now_ms() - ai_api.PATIENCE_MS - 1000, stuck))
t = time.time()
r = c.get(f"/api/watches/{wid}/introspect", headers=H).json()
print("   ", round(time.time() - t, 2), "s:", r["status"], "|", r["turn"] and r["turn"]["question"])
assert r["status"] == "open" and r["turn"]["question"] == ai_api.OPEN_FOLLOWUPS[0] and time.time() - t < 2
assert q1("select status from ai_jobs where id=?", stuck)[0] == "cancelled"

print("2. The Introspect stops when the viewer stops; the REelVIEW starts; no alert while a retry is still owed")
r = c.post(f"/api/watches/{wid}/introspect/answer", headers=H, json={"n": 2, "answer": "", "declined": True}).json()
print("    after a pass:", r["status"], r["turn"] and r["turn"]["question"])
if not r["done"]:
    r = c.post(f"/api/watches/{wid}/introspect/answer", headers=H, json={"n": r["turn"]["n"], "answer": "Not much", "declined": False}).json()
assert r["done"], r
r = until(lambda: (lambda x: x if x["status"] in ("ready", "partial", "failed") else None)(c.get(f"/api/watches/{wid}/reelview", headers=H).json()), "reelview")
print("    reelview:", r["status"], "withheld", r["playback"]["withheld"], "retry at", r.get("retry_at_ms"))
t1 = q1("select scenes from ai_turns where watch_id=? and n=1", wid)
print("    the early answer got its scenes before the cassette was written:", t1["scenes"])
assert t1["scenes"] is not None
if r["status"] == "partial":
    assert not alerts(H), "partial with a retry waiting: the alert waits too"
    assert c.post("/api/devices/ping", headers=P).json()["alerts"] == []
    with core.db() as con:                    # the five minutes pass
        con.execute("update ai_jobs set not_before_ms=0 where kind='reelview' and status='queued'")
    RUNNER.kick()
    until(lambda: not q1("select 1 from ai_jobs where kind='reelview' and status in ('queued','running')"), "the one retry")
a = until(lambda: alerts(H), "the alert")
print("    alert:", a)
assert len(a) == 1 and a[0]["kind"] == "reelview_ready" and a[0]["watch_id"] == wid and a[0]["title"] == "Tears of Steel"
assert q1("select count(*) from ai_alerts")[0] == 1, "one alert per built thing"
with core.db() as con:
    assert S.used_today(con, vid, "reelview") == 1, "the server's own retry does not use up the viewer's day"

print("3. The phone and the extension hear it on what they already call; opening the cassette clears it")
pr = c.post("/api/devices/ping", headers=P).json()
assert pr["alerts"] == [] and pr["notify"] is False, "no opt-in, so the phone is told nothing"
assert c.get("/api/alerts", headers=P).json()["count"] == 0
assert c.get("/api/me", headers=H).json()["viewer"]["notify"] is False, "off unless the viewer says yes"
assert c.post("/api/me/notify", headers=P, json={"on": True}).json() == {"ok": True, "notify": True}
assert c.get("/api/me", headers=H).json()["viewer"]["notify"] is True
pr = c.post("/api/devices/ping", headers=P).json()
pa = pr["alerts"]
assert pr["notify"] is True and [x["kind"] for x in pa] == ["reelview_ready"], pa
assert c.get("/api/alerts", headers=P).json()["count"] == 1, "a phone token may read alerts"
assert c.post("/api/alerts/seen", headers=P, json={"watch_id": wid}).status_code == 403, "only the signed-in site clears one"
r = c.post("/api/alerts/seen", headers=H, json={"watch_id": wid}).json()
assert r["count"] == 0 and c.post("/api/devices/ping", headers=P).json()["alerts"] == []
with core.db() as con:                        # an Overdub rewrite later never rings again
    ai_api._cassette_whole(con, vid, wid)
assert alerts(H) == [], "never a second ping for the same cassette"

print("4. Made ahead: the Booth's offerings are queued when a cassette becomes whole, not when the Booth is opened")
assert vid in ai_api._AHEAD
with core.db() as con:
    ai_api._scan_ahead(con)
assert vid not in ai_api._AHEAD
print("    with one Watch on the Rack there is nothing to make yet (", c.get("/api/booth/mixtapes", headers=H).json()["status"], ")")

print("5. A cassette that could not be written is kept and written later (AI off, a cap, a restart, or a quick skip at the credits)")
r = c.post("/api/signup", json={"name": "Late Test", "email": "late@example.com", "password": "password123", "viewer_name": "latetest"}).json()
H2 = {"Authorization": "Bearer " + r["token"]}
P2 = {"Authorization": "Bearer " + c.post("/api/signin", json={"who": "late@example.com", "password": "password123", "device": "phone"}).json()["token"]}
t0 = int(time.time() * 1000) - seed.FILM * 1000 - 5000            # this Watch ends five seconds ago
wid2 = c.post("/api/watches", headers=H2, json={"title": "Tears of Steel", "duration_s": seed.FILM, "media_s": 0, "wall_ms": t0, "service": "youtube"}).json()["id"]
for k in range(0, seed.FILM, 30):
    rows = seed.motion_rows(t0, k, min(seed.FILM, k + 30))
    csv = "epoch_ms,ax,ay,az,gx,gy,gz,rot_alpha,rot_beta,rot_gamma\n" + "".join(f"{t},{x:.4f},{y:.4f},{z:.4f},0,0,0,0,0,0\n" for t, x, y, z in rows)
    c.post("/api/recordings", headers=P2, files={"file": ("c.csv", csv)}, data={"take": "takeLate1", "idx": str(k // 30), "start_ms": str(rows[0][0]),
           "end_ms": str(rows[-1][0]), "rows": str(len(rows)), "watch_id": str(wid2), "source": "phone"}).raise_for_status()
c.post(f"/api/watches/{wid2}/events", headers=H2, json={"kind": "end", "media_s": seed.FILM, "wall_ms": t0 + seed.FILM * 1000}).raise_for_status()
r = c.post(f"/api/watches/{wid2}/introspect/end", headers=H2, json={"skipped": True}).json()
st = c.get(f"/api/watches/{wid2}/reelview", headers=H2).json()
print("    skipped at the credits:", st["status"], "later:", st.get("later"))
assert st["status"] == "none" and st["later"] is True and not q1("select 1 from ai_jobs where kind='reelview' and watch_id=?", wid2), "the last chunks get their minute"
with core.db() as con:
    ai_api._scan_owed(con)
assert not q1("select 1 from ai_jobs where kind='reelview' and watch_id=?", wid2), "not before the settle time"
ai_api.SETTLE_MS = 0
with core.db() as con:
    ai_api._scan_owed(con)
assert q1("select 1 from ai_jobs where kind='reelview' and watch_id=?", wid2), "then it is started without anyone asking"
r = until(lambda: (lambda x: x if x["status"] in ("ready", "partial", "failed") else None)(c.get(f"/api/watches/{wid2}/reelview", headers=H2).json()), "owed reelview")
print("    written later:", r["status"])

print("6. A film is read from the moment it is resolved, before any Watch exists")
import film_finder as FF
key = "resolved-only-2025"
os.makedirs(f"{FF.FILMS_DIR}/{key}", exist_ok=True)
open(f"{FF.FILMS_DIR}/{key}/subtitles.srt", "w").write("".join(
    f"{i + 1}\n00:{m:02d}:{sec:02d},000 --> 00:{m:02d}:{sec + 3:02d},000\nLine {i + 1} of the talk.\n\n" for i, (m, sec) in enumerate((m, sec) for m in range(1, 19) for sec in (5, 25, 45))))
with core.db() as con:
    con.execute("insert or replace into films(key, title, year, runtime_s, kind, status, steps, subtitle_path, created_ms, updated_ms) values(?,?,?,?,?,?,?,?,?,?)",
                (key, "Resolved Only", 2025, 1200, "film", "ready", "[]", f"{key}/subtitles.srt", core.now_ms(), core.now_ms()))
    ai_api._scan_films(con)
j = q1("select * from ai_jobs where kind='film_reader' and subject=?", key)
print("    reader job for a film nobody is watching yet:", bool(j), "viewer", j and j["viewer_id"])
assert j and j["viewer_id"] == 0 and j["watch_id"] is None
until(lambda: q1("select 1 from ai_films where source=?", "film_reader:" + key) or q1("select 1 from ai_jobs where id=? and status in ('failed')", j["id"]), "the read")
print("    map stored:", bool(q1("select 1 from ai_films where source=?", "film_reader:" + key)))

print("7. The phone's recording has not arrived yet: said plainly, kept, and never called 'nothing was recorded' too early")
r = c.post("/api/signup", json={"name": "Phone Late", "email": "plate@example.com", "password": "password123", "viewer_name": "phonelate", "notify": True}).json()
assert r["viewer"]["notify"] is True, "the sign-up answer is stored"
H3 = {"Authorization": "Bearer " + r["token"]}
t0 = int(time.time() * 1000) - seed.FILM * 1000 - 5000
wid3 = c.post("/api/watches", headers=H3, json={"title": "Tears of Steel", "duration_s": seed.FILM, "media_s": 0, "wall_ms": t0, "service": "youtube"}).json()["id"]
c.post(f"/api/watches/{wid3}/events", headers=H3, json={"kind": "end", "media_s": seed.FILM, "wall_ms": t0 + seed.FILM * 1000}).raise_for_status()
c.post(f"/api/watches/{wid3}/introspect/end", headers=H3, json={"skipped": True})
st = c.get(f"/api/watches/{wid3}/reelview", headers=H3).json()
print("    no phone signed in:", st["status"])
assert st["status"] == "no_body" and not st.get("later")
c.post("/api/signin", json={"who": "plate@example.com", "password": "password123", "device": "phone"}).raise_for_status()
st = c.get(f"/api/watches/{wid3}/reelview", headers=H3).json()
print("    a phone is signed in, nothing from it yet:", st["status"], "later:", st.get("later"))
assert st["status"] == "waiting_phone" and st["later"] is True
ai_api.PHONE_WAIT_MS = 0
assert c.get(f"/api/watches/{wid3}/reelview", headers=H3).json()["status"] == "no_body", "after the wait it says so"
print("ALL OK")
