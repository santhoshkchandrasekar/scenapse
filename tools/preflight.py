#!/usr/bin/env python3
"""Go or no-go: is the live Scenapse ready for people right now?

    python tools/preflight.py                        checks https://scenapse.fly.dev
    python tools/preflight.py https://other.host
    python tools/preflight.py --full                 also runs the full sign-up / Watch / Splice walk (makes test viewers)

Run it the evening before a demo, again 30 minutes before, and whenever something feels off. It only reads, unless
--full is given. Needs nothing but Python 3. Set SCENAPSE_OPS_TOKEN to also see the problems devices reported.

Each line is PASS, WARN (works, look at it) or FAIL (fix before people use it). Exit code 0 means GO.
"""
from __future__ import annotations

import hashlib
import io
import json
import os
import random
import socket
import ssl
import subprocess
import sys
import time
import urllib.error
import urllib.request
import zipfile
from pathlib import Path
from urllib.parse import urlparse

args = [a for a in sys.argv[1:] if not a.startswith("--")]
FULL = "--full" in sys.argv
BASE = (args[0] if args else "https://scenapse.fly.dev").rstrip("/")
HOST = urlparse(BASE).hostname or ""
results: list[tuple[str, str, str]] = []


def say(level: str, what: str, detail: str = "") -> None:
    results.append((level, what, detail))
    print(f"{level:4}  {what}" + (f"\n      {detail}" if detail else ""), flush=True)


def get(path: str, headers: dict | None = None, timeout: int = 30):
    """(status, body bytes, seconds). Never raises."""
    t = time.time()
    try:
        req = urllib.request.Request(BASE + path, headers=dict({"User-Agent": "scenapse-preflight"}, **(headers or {})))
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.read(), time.time() - t
    except urllib.error.HTTPError as e:
        return e.code, e.read(), time.time() - t
    except Exception as e:
        return 0, str(e).encode(), time.time() - t


def js(body: bytes):
    try:
        return json.loads(body)
    except ValueError:
        return None


print(f"Scenapse preflight for {BASE}   {time.strftime('%Y-%m-%d %H:%M:%S %Z')}\n")

# 1. the server answers, quickly, and clocks agree
st, body, took = get("/api/health")
h = js(body) if st == 200 else None
if not h or not h.get("ok"):
    say("FAIL", "The server does not answer", f"GET /api/health gave {st}: {body[:200].decode(errors='replace')}")
else:
    say("PASS", f"The server answers ({took * 1000:.0f} ms)")
    skew = abs(h["time_ms"] / 1000 - (time.time() - took / 2))
    (say("PASS", f"This computer's clock agrees with the server (within {skew:.1f} s)") if skew < 2 else
     say("WARN" if skew < 10 else "FAIL", f"This computer's clock is {skew:.0f} s away from the server's",
         "Film time is lined up by clock. Turn on automatic time on this computer and on every phone."))
    times = sorted(get("/api/health")[2] for _ in range(6))
    (say("PASS", f"Steady response (slowest of 6: {times[-1] * 1000:.0f} ms)") if times[-1] < 2 else
     say("WARN", f"Slow responses (slowest of 6: {times[-1]:.1f} s)", "The network here, or the server is busy."))

# 2. deep health
st, body, _ = get("/api/health/deep")
d = js(body)
if st == 404:
    say("WARN", "Deep health is not on this server yet", "The safeguards build (guard_api.py) has not been deployed.")
elif not d:
    say("FAIL", "Deep health gave no answer", f"status {st}")
else:
    k = d.get("checks", {})
    (say("PASS", "Database, disk and site are healthy") if d.get("ok") else
     say("FAIL", "The server reports it cannot do its job", "failing: " + ", ".join(d.get("failing", []))))
    mb = k.get("disk_free_mb", -1)
    if mb >= 0:
        watches = mb // 70                       # one phone, one two-hour film at 100 readings a second is about 60 to 70 MB
        (say("PASS", f"Room for recordings: {mb} MB free (about {watches} full-film recordings)") if mb >= 500 else
         say("WARN" if mb >= 150 else "FAIL", f"Recording room is low: {mb} MB free (about {watches} full-film recordings)",
             "Make the volume bigger: fly volumes extend <volume id> -s 3   (see docs/RUNBOOK.md)"))
    if k.get("active_watches"):
        say("WARN", f"{k['active_watches']} Watch(es) in progress right now", "Do not deploy or restart until they end.")
    if k.get("server_errors_last_hour"):
        say("WARN", f"{k['server_errors_last_hour']} server error(s) in the last hour", "See the problem list below, or: fly logs")
    if k.get("problems_last_hour"):
        say("WARN", f"{k['problems_last_hour']} problem report(s) from devices in the last hour")
    ai = k.get("ai_today") or {}
    if ai:
        line = f"AI today: {ai.get('jobs', 0)} jobs, {ai.get('failed', 0)} failed, ${ai.get('usd_known', 0):.2f} known spend"
        if ai.get("over"):
            say("FAIL", line, "The daily dollar ceiling is reached: no AI writing until midnight UTC, or raise SCENAPSE_AI_USD_PER_DAY.")
        elif ai.get("jobs", 0) >= 4 and ai.get("failed", 0) * 2 > ai["jobs"]:
            say("WARN", line, "More than half of today's AI jobs failed: check the provider keys and credit.")
        else:
            say("PASS", line + ("" if ai.get("usd_ceiling") else "  (no dollar ceiling set)"))
    for plat, b in (k.get("bundles") or {}).items():
        if b is None:
            say("WARN", f"No live-update bundle published for {plat}")
        elif "error" in b:
            say("FAIL", f"The {plat} live-update manifest is broken")

# 3. pages and downloads
for path, what in [("/", "Landing page"), ("/room.html", "Room"), ("/cassette.html", "Cassette"), ("/house.html", "House and Booth"),
                   ("/shared/guard.js", "Problem reporter script"), ("/get", "Download page")]:
    st, body, _ = get(path)
    if st == 200 and len(body) > 200:
        say("PASS", f"{what} loads")
    else:
        say("WARN" if path == "/shared/guard.js" else "FAIL", f"{what} does not load", f"GET {path} gave {st}")
st, body, _ = get("/download/extension.zip")
try:
    z = zipfile.ZipFile(io.BytesIO(body))
    man = json.loads(z.read([n for n in z.namelist() if n.endswith("manifest.json")][0]))
    say("PASS", f"Extension download is a valid zip (version {man.get('version')})")
except Exception as e:
    say("FAIL", "Extension download is broken", f"status {st}: {e}")

# 4. live-update bundles: what installed phone apps will pull
for plat in ("android", "ios"):
    st, body, _ = get(f"/app-bundle/{plat}/manifest.txt")
    if st != 200:
        continue
    lines = body.decode(errors="replace").strip().split("\n")
    head, files = lines[0].split(), [ln.split(" ") for ln in lines[1:] if ln]
    if head[:2] != ["scenapse-bundle", "1"] or len(head) != 4:
        say("FAIL", f"{plat} bundle manifest is malformed")
        continue
    age_h = (time.time() - int(head[2])) / 3600 if head[2].isdigit() and int(head[2]) > 1_500_000_000 else None
    wrong = []
    must = [f for f in files if f[2] in ("room.html", "index.html", "app-record.html", "shared/guard.js", "app-config.js")]
    for sha, size, rel in must + random.sample(files, min(6, len(files))):
        s2, b2, _ = get(f"/app-bundle/{plat}/files/{rel}")
        if s2 != 200 or hashlib.sha256(b2).hexdigest() != sha:
            wrong.append(rel)
        if rel == "app-config.js" and s2 == 200 and HOST not in b2.decode(errors="replace"):
            wrong.append(f"app-config.js points the apps somewhere other than {HOST}")
    (say("FAIL", f"{plat} bundle {head[2]}: files do not match the manifest", ", ".join(sorted(set(wrong)))) if wrong else
     say("PASS", f"{plat} bundle {head[2]} is intact ({len(files)} files"
         + (f", published {age_h:.0f} h ago" if age_h is not None else "") + f", needs native level {head[3]})"))

# 5. AI
st, body, _ = get("/api/ai/status")
a = js(body)
if st == 200 and isinstance(a, dict):
    on = a.get("on", a.get("enabled", a.get("ai")))
    (say("PASS", "AI is on") if on else say("WARN", "AI is off on this server", json.dumps(a)[:200]))
elif st in (401, 403):
    say("PASS", "AI status needs a sign-in (route is there)")
else:
    say("WARN", "No AI status route on this server", f"status {st}")

# 6. certificate
if BASE.startswith("https://") and HOST:
    try:
        ctx = ssl.create_default_context()
        with socket.create_connection((HOST, 443), timeout=10) as sock, ctx.wrap_socket(sock, server_hostname=HOST) as tls:
            days = (ssl.cert_time_to_seconds(tls.getpeercert()["notAfter"]) - time.time()) / 86400
        (say("PASS", f"Certificate is valid for {days:.0f} more days") if days > 10 else
         say("FAIL", f"Certificate expires in {days:.0f} days"))
    except Exception as e:
        say("WARN", "Could not read the certificate", str(e)[:120])

# 7. what devices reported
tok = os.environ.get("SCENAPSE_OPS_TOKEN", "")
if tok:
    st, body, _ = get("/api/ops/problems?limit=8", {"Authorization": "Bearer " + tok})
    p = (js(body) or {}).get("problems")
    if st != 200 or p is None:
        say("WARN", "Could not read the problem list", f"status {st}")
    else:
        recent = [x for x in p if x["last_ms"] > (time.time() - 86400) * 1000]
        say("PASS" if not recent else "WARN", f"{len(recent)} distinct problem(s) reported in the last 24 hours")
        for x in recent:
            print(f"      {x['count']:>3}x  {x['surface']:7} {x['page'][:28]:28} {x['message'][:90]}"
                  + (f"  [bundle {x['bundle']}]" if x["bundle"] else ""))

# 8. the full walk
if FULL:
    e2e = Path(__file__).resolve().parent / "e2e_live.py"
    r = subprocess.run([sys.executable, str(e2e), BASE], capture_output=True, text=True)
    tail = (r.stdout + r.stderr).strip().split("\n")[-1] if (r.stdout + r.stderr).strip() else ""
    (say("PASS", "Full walk: sign-up, a Watch, a three-person Splice", tail) if r.returncode == 0 else
     say("FAIL", "Full walk failed", "\n      ".join((r.stdout + r.stderr).strip().split("\n")[-6:])))

fails = [r for r in results if r[0] == "FAIL"]
warns = [r for r in results if r[0] == "WARN"]
print("\n" + ("NO-GO: " + str(len(fails)) + " thing(s) must be fixed first." if fails else
              "GO" + (f", with {len(warns)} thing(s) to look at." if warns else ". Everything checks out.")))
sys.exit(1 if fails else 0)
