"""Memory of the real server process and the AI worker during a stand-in run (uvicorn, like Fly)."""
import os, shutil, subprocess, sys, threading, time
import httpx
from pathlib import Path
import tempfile
BACKEND = Path(__file__).resolve().parent.parent          # backend/ (tests_ai sits inside it)
AGENTS = os.environ.get("SCENAPSE_AGENTS") or next((str(p) for p in (BACKEND.parent / "ai" / "agents", BACKEND.parent / "ai-core" / "agents")
                                                    if (p / "api.py").exists()), "")
DATA = tempfile.mkdtemp(prefix="scn-ai-test-")
env = dict(os.environ, SCENAPSE_DATA=DATA, SCENAPSE_AI_FAKE="1", SCENAPSE_AGENTS=AGENTS, SCENAPSE_AI_IDLE_S="6", SCENAPSE_LANDING=DATA + "/nolanding")
srv = subprocess.Popen([sys.executable, "-m", "uvicorn", "app:app", "--port", "8765", "--log-level", "warning"], cwd=str(BACKEND), env=env)
def rss(pid):
    try:
        for l in open(f"/proc/{pid}/status"):
            if l.startswith("VmRSS"): return int(l.split()[1]) // 1024
    except OSError: return 0
def kids(pid):
    out = []
    for p in os.listdir("/proc"):
        if p.isdigit():
            try:
                if open(f"/proc/{p}/stat").read().split(")")[1].split()[1] == str(pid): out.append(int(p))
            except OSError: pass
    return out
peak = {"server": 0, "worker": 0, "total": 0}; stop = False
def sample():
    while not stop:
        s = rss(srv.pid); w = sum(rss(k) for k in kids(srv.pid))
        peak["server"] = max(peak["server"], s); peak["worker"] = max(peak["worker"], w); peak["total"] = max(peak["total"], s + w)
        time.sleep(0.1)
for _ in range(50):
    try:
        httpx.get("http://127.0.0.1:8765/api/health"); break
    except Exception: time.sleep(0.2)
print("server idle RSS MB", rss(srv.pid))
threading.Thread(target=sample, daemon=True).start()
sys.path.insert(0, str(BACKEND / "tests_ai")); import seed
c = httpx.Client(base_url="http://127.0.0.1:8765", timeout=60)
s = seed.run(c); H = {"Authorization": "Bearer " + s["web"]}; wid = s["watch_id"]
r = c.post(f"/api/watches/{wid}/introspect/next", headers=H).json()
r = c.post(f"/api/watches/{wid}/introspect/answer", headers=H, json={"n": 1, "answer": "The confrontation on the bridge"}).json()
for i in range(3):
    if r.get("turn"): r = c.post(f"/api/watches/{wid}/introspect/answer", headers=H, json={"n": r["turn"]["n"], "answer": "Hard to say"}).json()
c.post(f"/api/watches/{wid}/introspect/end", headers=H)
for i in range(40):
    st = c.get(f"/api/watches/{wid}/reelview", headers=H).json()["status"]
    if st in ("ready", "partial", "failed"): break
    time.sleep(0.5)
b = c.post("/api/booth/asks", headers=H, json={"question": "Where was I held the longest?", "scope": "watch", "watch_id": wid}).json()
print("reelview", st, "booth", b["status"])
print("during work: server", rss(srv.pid), "MB, worker", sum(rss(k) for k in kids(srv.pid)), "MB")
time.sleep(9)
print("after idle: worker processes", kids(srv.pid), "server", rss(srv.pid), "MB")
stop = True
print("PEAK MB", peak)
srv.terminate(); srv.wait()
