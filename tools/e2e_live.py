"""Scenapse live check: sign-up, a single Watch (double tap, film clock, phone recording, cassette)
and a three-person Splice (join, all tap, host clock, recordings, SpliceCast cards and turns),
run against a real server.

    python e2e_live.py https://scenapse.fly.dev

Makes test viewers named "chk<random>..." with emails at example.com. Needs: pip install requests
"""
import math
import random
import string
import sys
import time

import requests

B = (sys.argv[1] if len(sys.argv) > 1 else "https://scenapse.fly.dev").rstrip("/")
TAG = "chk" + "".join(random.choice(string.ascii_lowercase) for _ in range(5))
PW = "live-check-" + TAG
S = requests.Session()
ok = 0


def H(t):
    return {"Authorization": "Bearer " + t}


def call(method, path, token=None, expect=200, **kw):
    r = S.request(method, B + path, headers=H(token) if token else {}, timeout=60, **kw)
    if r.status_code != expect:
        raise AssertionError(f"{method} {path} -> {r.status_code} (wanted {expect}): {r.text[:300]}")
    try:
        return r.json()
    except ValueError:
        return r.text


def check(cond, what):
    global ok
    if not cond:
        raise AssertionError("FAILED: " + what)
    ok += 1
    print("  ok ", what)


def now_ms():
    return int(time.time() * 1000)


def person(first, last):
    vn = f"{TAG}.{first.lower()}"
    r = call("POST", "/api/signup", json={"name": f"{first} {last}", "viewer_name": vn,
                                         "email": f"{vn}@example.com", "password": PW})
    ext = call("POST", "/api/signin", json={"who": vn, "password": PW, "device": "ext", "label": "live check"})["token"]
    phone = call("POST", "/api/signin", json={"who": vn, "password": PW, "device": "phone", "label": "live check"})["token"]
    return vn, r["token"], ext, phone


def motion_csv(t0, t1, bursts):
    rows = ["epoch_ms,ax,ay,az,gx,gy,gz,rot_alpha,rot_beta,rot_gamma"]
    t, k = t0, 0
    while t < t1:
        jolt = any(abs(t - b) < 8000 for b in bursts)
        a = 2.5 * math.sin(k * 1.7) if jolt else 0.01 * math.sin(k * 3.1)
        rows.append(f"{t},{a:.3f},0.1,{9.8 + a:.3f},0,0,0,0,0,0")
        t += 50
        k += 1
    return ("\n".join(rows) + "\n").encode()


def upload(phone, watch_id, t0, t1, bursts, take):
    r = call("POST", "/api/recordings", phone,
             data={"take": take, "idx": 0, "start_ms": t0, "end_ms": t1, "rows": 1, "watch_id": watch_id},
             files={"file": ("c.csv", motion_csv(t0, t1, bursts), "text/csv")})
    check(r["watch_id"] == watch_id, f"recording chunk {take} landed on Watch {watch_id}")


print(f"Scenapse live check against {B} (test viewers {TAG}.*)")

print("1. Site")
check(call("GET", "/api/health")["ok"] is True, "health")
for p in ("/", "/room.html", "/house.html", "/cassette.html", "/shared/live.js", "/connect", "/record"):
    r = S.get(B + p, timeout=60)
    check(r.status_code == 200 and len(r.content) > 1000, f"page {p} ({len(r.content)} bytes)")
r = S.get(B + "/download/extension.zip", timeout=60)
check(r.status_code == 200 and r.content[:2] == b"PK", "extension zip download")
r = S.options(B + "/api/signin", headers={"Origin": "chrome-extension://x", "Access-Control-Request-Method": "POST"}, timeout=30)
check(r.headers.get("access-control-allow-origin") in ("*", "chrome-extension://x"), "CORS allows the extension")

print("2. Sign-up and a single Watch")
vn, web, ext, phone = person("Solo", "Viewer")
me = call("GET", "/api/me", web)
check(me["viewer"]["viewer_name"] == vn, "sign-up and /api/me")
call("POST", "/api/signin", expect=401, json={"who": vn, "password": "wrong-password"})
check(True, "wrong password refused")
t0 = now_ms() - 10 * 60_000
w = call("POST", "/api/watches", ext, json={"title": "Sintel", "service": "YouTube", "duration_s": 600, "media_s": 0, "wall_ms": t0})
cur = call("GET", "/api/watches/current", phone)["current_watch"]
check(cur and cur["id"] == w["id"] and cur["needs_arm"] is True, "phone sees the new Watch and waits for the double tap")
check(call("GET", f"/api/watches/{w['id']}/go", ext)["release"] is False, "film held until the tap")
g = call("POST", f"/api/watches/{w['id']}/arm", phone, json={"how": "knock"})
check(g["release"] is True, "double tap releases the film")
call("POST", f"/api/watches/{w['id']}/events", ext, json={"kind": "pause", "media_s": 120, "wall_ms": t0 + 120_000})
call("POST", f"/api/watches/{w['id']}/events", ext, json={"kind": "play", "media_s": 120, "wall_ms": t0 + 150_000})
upload(phone, w["id"], t0, t0 + 9 * 60_000, [t0 + 240_000], TAG + "-solo")
call("POST", f"/api/watches/{w['id']}/events", ext, json={"kind": "end", "media_s": 570, "wall_ms": t0 + 9 * 60_000})
check(call("GET", "/api/watches/current", phone)["current_watch"] is None, "Watch closes at the end")
k = call("GET", f"/api/watches/{w['id']}/cassette", web)
check(k["format"].startswith("scenapse.cassette/"), "cassette served")
check(k["record"]["played"]["pauses"][0]["length_s"] == 30.0, "pause on the film clock")
check(len(k["record"]["body"]["movement"]) > 20, "body movement read from the recording")
rack = call("GET", "/api/rack", web)
check(any(str(w["id"]) in str(x) for x in (rack if isinstance(rack, list) else rack.get("items", rack.get("rack", [])))) or bool(rack), "Rack answers")
wt = call("POST", "/api/app/web-token", phone)["token"]
check(call("GET", f"/api/watches/{w['id']}/cassette", wt)["watch"]["id"] == w["id"], "app web-token reads the cassette")

print("3. Splice with three phones")
t0 = now_ms() - 14 * 60_000
s_vn, s_web, s_ext, s_ph = person("Host", "Viewer")
d_vn, d_web, _, d_ph = person("Dev", "Friend")
_, _, _, t_ph = person("Tara", "Friend")
host = call("POST", "/api/watches", s_ext, json={"title": "Sinners", "service": "HBO Max", "media_s": 0, "wall_ms": t0})
sp = call("POST", "/api/splices", s_ph, json={"watch_id": host["id"]})
check(len(sp["code"]) == 4, f"Splice code {sp['code']}")
check(sp["code"] in S.get(B + sp["join_path"], timeout=30).text, "join page shows the code")
dev_w = call("POST", "/api/splices/join", d_ph, json={"code": sp["code"], "consent": True})["current_watch"]
tara_w = call("POST", "/api/splices/join", t_ph, json={"code": sp["code"], "consent": True})["current_watch"]
check(dev_w["splice"]["id"] == sp["id"] and tara_w["splice"]["id"] == sp["id"], "both friends joined")
# In a Splice the host's double tap is the go (BE-24): friends tap in any order, nothing starts until the host taps.
call("POST", f"/api/watches/{dev_w['id']}/arm", d_ph, json={"how": "knock"})
call("POST", f"/api/watches/{tara_w['id']}/arm", t_ph, json={})
g = call("GET", f"/api/watches/{host['id']}/go", s_ext)
check(g["release"] is False and g["total"] == 3 and g["host_go"] is True, "every friend tapped, film waits for the host")
call("POST", f"/api/watches/{host['id']}/arm", s_ph, json={})
check(call("GET", f"/api/watches/{host['id']}/go", s_ext)["release"] is True, "the host tapped, film released")
call("POST", f"/api/watches/{host['id']}/events", s_ext, json={"kind": "pause", "media_s": 300, "wall_ms": t0 + 300_000})
call("POST", f"/api/watches/{host['id']}/events", s_ext, json={"kind": "play", "media_s": 300, "wall_ms": t0 + 300_000})
cur = call("GET", "/api/watches/current", d_ph)["current_watch"]
check(cur["playing"] is True and cur["media_now_s"] > 700, "host clock reaches a friend")
end = t0 + 13 * 60_000
upload(s_ph, host["id"], t0, end, [], TAG + "-host")
upload(d_ph, dev_w["id"], t0, end, [t0 + 120_000, t0 + 540_000], TAG + "-dev")
upload(t_ph, tara_w["id"], t0, end, [t0 + 360_000], TAG + "-tara")
call("POST", f"/api/watches/{host['id']}/events", s_ext, json={"kind": "end", "media_s": 780, "wall_ms": end})
check(call("GET", "/api/watches/current", t_ph)["current_watch"] is None, "friends end with the host")
hands = {n: call("GET", f"/api/splices/{sp['id']}/cards", t)["cards"] for n, t in [("H", s_ph), ("D", d_ph), ("T", t_ph)]}
texts = [x["text"] for h in hands.values() for x in h]
check(len(texts) == len(set(texts)) == 9, "SpliceCast dealt 9 different cards")
card = next(x for x in hands["H"] if x["about"]["name"] == "Dev")
turn = call("POST", f"/api/splices/{sp['id']}/turns", s_ph, json={"card_id": card["id"], "answer_text": "The crash. I flinched."})
check(turn["answerer"]["name"] == "Dev", "a SpliceCast turn is saved to Dev")
cas = call("GET", f"/api/watches/{dev_w['id']}/cassette", d_web)
check(cas["watch"]["kind"] == "splice" and len(cas["watch"]["splice"]["members"]) == 3, "Dev's Splice cassette has 3 members")
check(cas["record"]["spoken"]["answers"][0]["answer"] == "The crash. I flinched.", "Dev's cassette carries the answer")
peak = max(cas["record"]["body"]["movement"], key=lambda x: x[1])[0]
check(abs(peak - 120) <= 20 or abs(peak - 540) <= 20, f"Dev's jolt lands on the film clock (peak at {peak}s)")

print(f"\nALL {ok} CHECKS PASSED against {B}. Test viewers: {TAG}.solo, .host, .dev, .tara")
