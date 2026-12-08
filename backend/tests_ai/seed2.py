"""Seed a scratch server with one Tears of Steel Watch (phone motion + watch pulse), synthetic but shaped like a real one."""
import io, json, math, os, random, sys, time
random.seed(7)
FILM = 734
def motion_rows(t0_ms, a_s, z_s):
    g0 = (0.6, 9.3, 3.0); n = math.sqrt(sum(x*x for x in g0)); g0 = tuple(x/n*9.81 for x in g0)
    ang = math.radians(10); g1 = (g0[0], g0[1]*math.cos(ang)-g0[2]*math.sin(ang), g0[1]*math.sin(ang)+g0[2]*math.cos(ang))
    out = []
    for i in range(int(a_s*100), int(z_s*100)):
        s = i/100.0; g = g1 if s >= 475 else g0
        amp = 0.0
        if s < 50 and int(s) % 4 == 0: amp = 0.3
        if 400 <= s < 402: amp = 1.2
        if 470 <= s < 475: amp = 0.8
        if 588 <= s < 706 and (int(s) * 7) % 10 < 6: amp = 0.25
        w = amp*math.sin(2*math.pi*3*s)
        out.append((t0_ms + int(s*1000), g[0]+random.gauss(0,.012)+w, g[1]+random.gauss(0,.012)+0.5*w, g[2]+random.gauss(0,.012)))
    return out
def hr_rows(t0_ms):
    out = []
    for s in range(0, FILM):
        v = 70 + 2*math.sin(s/40) + (18*math.exp(-((s-405)/12)**2)) + random.gauss(0, .8)
        out.append((t0_ms + s*1000, round(v)))
    return out
def run(client, tag="asha"):
    r = client.post("/api/signup", json={"name": "Asha Test", "email": tag+"@example.com", "password": "password123", "viewer_name": tag+"t"}); r.raise_for_status()
    web = r.json()["token"]
    r = client.post("/api/signin", json={"who": tag+"@example.com", "password": "password123", "device": "phone"}); r.raise_for_status()
    phone = r.json()["token"]
    H = {"Authorization": "Bearer " + web}; P = {"Authorization": "Bearer " + phone}
    t0 = int(time.time()*1000) - 30*60_000
    r = client.post("/api/watches", headers=H, json={"title": "Tears of Steel", "duration_s": FILM, "media_s": 0, "wall_ms": t0, "service": "youtube"}); r.raise_for_status()
    wid = r.json()["id"]
    for k in range(0, FILM, 30):
        rows = motion_rows(t0, k, min(FILM, k+30))
        csv = "epoch_ms,ax,ay,az,gx,gy,gz,rot_alpha,rot_beta,rot_gamma\n" + "".join(f"{t},{x:.4f},{y:.4f},{z:.4f},0,0,0,0,0,0\n" for t, x, y, z in rows)
        r = client.post("/api/recordings", headers=P, files={"file": ("c.csv", csv)}, data={"take": "takeA1", "idx": str(k//30), "start_ms": str(rows[0][0]), "end_ms": str(rows[-1][0]), "rows": str(len(rows)), "watch_id": str(wid), "source": "phone"}); r.raise_for_status()
    hr = hr_rows(t0)
    csv = "epoch_ms,hr_bpm,rr_ms,sensor_contact\n" + "".join(f"{t},{v},,1\n" for t, v in hr)
    r = client.post("/api/recordings", headers=P, files={"file": ("h.csv", csv)}, data={"take": "takeH1", "idx": "0", "start_ms": str(hr[0][0]), "end_ms": str(hr[-1][0]), "rows": str(len(hr)), "watch_id": str(wid), "source": "watch"}); r.raise_for_status()
    r = client.post(f"/api/watches/{wid}/events", headers=H, json={"kind": "end", "media_s": FILM, "wall_ms": t0 + FILM*1000}); r.raise_for_status()
    return dict(web=web, phone=phone, watch_id=wid, t0=t0)
