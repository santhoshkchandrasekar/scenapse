"""Splice lines with three people and the stand-in model: three Tears of Steel Watches in one Splice, the Splice Rack the
agents get (minute tracks, shifts, says), then GET /api/splices/{id}/lines until the lines are stored and gated."""
import json, math, os, random, shutil, sys, time
from pathlib import Path
import tempfile
BACKEND = Path(__file__).resolve().parent.parent          # backend/ (tests_ai sits inside it)
AGENTS = os.environ.get("SCENAPSE_AGENTS") or next((str(p) for p in (BACKEND.parent / "ai" / "agents", BACKEND.parent / "ai-core" / "agents")
                                                    if (p / "api.py").exists()), "")
DATA = tempfile.mkdtemp(prefix="scn-ai-test-")
os.environ.update(SCENAPSE_DATA=DATA, SCENAPSE_AI_FAKE="1", SCENAPSE_AGENTS=AGENTS, SCENAPSE_AI_IDLE_S="4",
                  SCENAPSE_LANDING=DATA + "/nolanding")
sys.path.insert(0, str(BACKEND)); sys.path.insert(0, str(BACKEND / "tests_ai"))
import app as core
from fastapi.testclient import TestClient
import ai_adapter as A, ai_store as S
from ai_runner import RUNNER
FILM = 734
random.seed(11)


def rows(t0_ms, a_s, z_s, bursts, shift_at=None):
    g0 = (0.6, 9.3, 3.0); n = math.sqrt(sum(x * x for x in g0)); g0 = tuple(x / n * 9.81 for x in g0)
    ang = math.radians(10); g1 = (g0[0], g0[1] * math.cos(ang) - g0[2] * math.sin(ang), g0[1] * math.sin(ang) + g0[2] * math.cos(ang))
    out = []
    for i in range(int(a_s * 100), int(z_s * 100)):
        s = i / 100.0; g = g1 if shift_at and s >= shift_at else g0
        amp = next((a for x, y, a in bursts if x <= s < y), 0.0)
        w = amp * math.sin(2 * math.pi * 3 * s)
        out.append((t0_ms + int(s * 1000), g[0] + random.gauss(0, .012) + w, g[1] + random.gauss(0, .012) + 0.5 * w, g[2] + random.gauss(0, .012)))
    return out


PEOPLE = [("asha@example.com", "Asha", [(400, 402, 1.2), (470, 475, 0.8)], 475),          # host: a reaction, then a seat shift
          ("ben@example.com", "Ben", [(400, 402, 1.1), (520, 522, 1.0)], None),          # rises with Asha at 400, alone at 520
          ("cara@example.com", "Cara", [(300, 310, 0.5), (470, 475, 0.9)], 475)]          # shifts with Asha at 470


def person(c, email, name, bursts, shift_at, t0):
    r = c.post("/api/signup", json={"name": name + " Test", "email": email, "password": "password123", "viewer_name": name.lower() + "test"}); r.raise_for_status()
    web = r.json()["token"]
    phone = c.post("/api/signin", json={"who": email, "password": "password123", "device": "phone"}).json()["token"]
    H = {"Authorization": "Bearer " + web}; P = {"Authorization": "Bearer " + phone}
    wid = c.post("/api/watches", headers=H, json={"title": "Tears of Steel", "duration_s": FILM, "media_s": 0, "wall_ms": t0, "service": "youtube"}).json()["id"]
    for k in range(0, FILM, 30):
        rr = rows(t0, k, min(FILM, k + 30), bursts, shift_at)
        csv = "epoch_ms,ax,ay,az,gx,gy,gz,rot_alpha,rot_beta,rot_gamma\n" + "".join(f"{t},{x:.4f},{y:.4f},{z:.4f},0,0,0,0,0,0\n" for t, x, y, z in rr)
        c.post("/api/recordings", headers=P, files={"file": ("c.csv", csv)}, data={"take": "take" + name, "idx": str(k // 30), "start_ms": str(rr[0][0]),
               "end_ms": str(rr[-1][0]), "rows": str(len(rr)), "watch_id": str(wid), "source": "phone"}).raise_for_status()
    c.post(f"/api/watches/{wid}/events", headers=H, json={"kind": "end", "media_s": FILM, "wall_ms": t0 + FILM * 1000}).raise_for_status()
    with core.db() as con:
        vid = con.execute("select viewer_id from watches where id=?", (wid,)).fetchone()[0]
    return H, wid, vid


def until(fn, what, secs=30):
    for _ in range(int(secs / 0.25)):
        v = fn()
        if v:
            return v
        time.sleep(0.25)
    raise AssertionError("timed out: " + what)


c = TestClient(core.app)
t0 = int(time.time() * 1000) - 30 * 60_000
who = [person(c, e, n, b, s, t0) for e, n, b, s in PEOPLE]
(H, hw, hv), (HB, bw, bv), (HC, cw, cv) = who
with core.db() as con:
    sid = con.execute("insert into splices(code, host_viewer_id, host_watch_id, created_ms) values(?,?,?,?)", ("TESTSPL", hv, hw, t0)).lastrowid
    for (_, w, v), role in zip(who, ("host", "member", "member")):
        con.execute("insert into splice_members(splice_id, viewer_id, watch_id, role, joined_ms, consent_ms) values(?,?,?,?,?,?)",
                    (sid, v, w, role, t0, t0))
    s = con.execute("select * from splices where id=?", (sid,)).fetchone()
    rack = A.splice_rack(con, s, hv)
    sp = rack["splices"][0]
    print("film entry:", {k: (v if k != "scenes" else len(v)) for k, v in rack["films"][sp["film"]].items()})
    for p in sp["people"]:
        mv = p.get("mv") or []
        print("  ", p["name"], "you" if p.get("you") else "", "minutes", len(mv), "rising minutes",
              [i for i, x in enumerate(mv) if x >= 0.5], "shift", p.get("shift"), "says", len(p.get("says") or []))
    assert len(sp["people"]) == 3 and sum(1 for p in sp["people"] if p.get("you")) == 1
import ai_api, ai_runner
ai_runner.SCAN_S = 1; RUNNER.start()
until(lambda: (lambda x: x["status"] in ("ready", "partial"))(c.get(f"/api/splices/{sid}/lines", headers=H).json()) or None, "host lines written by the scan")
print("the scan wrote the host's lines without anyone asking")
with core.db() as con:
    con.execute("update ai_outputs set data=? where slot='splice.lines'", (S.jdump({"version": 1, "lines": {"headline": None, "syncs": [], "asyncs": [], "splicecast": [
        {"for": "You", "about": "Ben", "question": "Ben, what was the confrontation like for you?"},
        {"for": "Ben", "about": "Cara", "question": "Cara, what stayed with you from the battle?"},
        {"for": "Cara", "about": "Zed", "question": "Zed is not in this Splice"}]}}),))
    qs = ai_api.splicecast_questions(con, con.execute("select * from splices where id=?", (sid,)).fetchone())
    print("splicecast questions mapped to members:", qs)
    assert [(q["asker_id"], q["target_id"]) for q in qs] == [(hv, bv), (bv, cv)]
    con.execute("delete from ai_outputs where slot='splice.lines'"); con.execute("delete from ai_jobs where kind='splice_lines'")
ai_runner.SCAN_S = 10 ** 6
r = c.get(f"/api/splices/{sid}/lines", headers=H).json(); print("first call:", r["status"])
r = until(lambda: (lambda x: x if x["status"] in ("ready", "partial") else None)(c.get(f"/api/splices/{sid}/lines", headers=H).json()), "splice lines")
print("splice lines:", r["status"])
print(json.dumps({k: v for k, v in r.items() if k != "status"}, indent=1)[:1600])
rb = c.get(f"/api/splices/{sid}/lines", headers=HB).json(); print("Ben's first call:", rb["status"], "(lines are written per member)")
with core.db() as con:
    j = con.execute("select * from ai_jobs where kind='splice_lines' order by id limit 1").fetchone()
    o = con.execute("select work from ai_outputs where slot='splice.lines' limit 1").fetchone()
    print("job:", j["status"], j["error_code"], "| withheld in work:", (S.jload(o["work"], {}) or {}).get("withheld") if o and o["work"] else None)
print("ALL OK")
