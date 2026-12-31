"""The hold on the phone's recording screen ends the Watch everywhere (BE-22).  Run:  python -m pytest tests

Before this, "Press and hold to end the Watch" stopped only the phone's own recording: the Watch stayed open on
the server, so the laptop kept its WIREd mark and kept sending the film clock."""
import os
import sys
import tempfile

os.environ.setdefault("SCENAPSE_DATA", tempfile.mkdtemp())
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
from fastapi.testclient import TestClient
import pytest
import app as backend

c = TestClient(backend.app)
H = lambda t: {"Authorization": "Bearer " + t}
_n = [0]


@pytest.fixture(autouse=True)
def _fresh_limits():
    backend._HITS.clear()


def person():
    _n[0] += 1
    vn = f"ender{_n[0]}"
    r = c.post("/api/signup", json={"name": "Sam Lee", "viewer_name": vn, "email": vn + "@x.io", "password": "longenough"})
    assert r.status_code == 200, r.text
    tok = lambda d: c.post("/api/signin", json={"who": vn, "password": "longenough", "device": d}).json()["token"]
    return r.json()["token"], tok("ext"), tok("phone")


def ev(tok, wid, kind, media_s, wall_ms):
    return c.post(f"/api/watches/{wid}/events", json={"kind": kind, "media_s": media_s, "wall_ms": wall_ms}, headers=H(tok))


def ping(tok, wid=None):
    return c.post("/api/devices/ping", json={"recording": False, "watch_id": wid}, headers=H(tok)).json()


def playing(minutes=10):
    web, ext, phone = person()
    t0 = backend.now_ms() - minutes * 60_000
    w = c.post("/api/watches", json={"title": "Sintel", "media_s": 0, "wall_ms": t0, "duration_s": 7200}, headers=H(ext)).json()
    assert ev(ext, w["id"], "play", 0, t0 + 1).status_code == 200
    return web, ext, phone, w, t0


def events(web, wid):
    return c.get(f"/api/watches/{wid}", headers=H(web)).json()["events"]


def test_the_phone_ends_the_watch_and_the_laptop_hears_it():
    web, ext, phone, w, t0 = playing(10)
    r = c.post(f"/api/watches/{w['id']}/end", headers=H(phone))
    assert r.status_code == 200 and r.json()["ok"] is True, r.text
    assert c.get("/api/watches/current", headers=H(ext)).json()["current_watch"] is None
    end = [e for e in events(web, w["id"]) if e["kind"] == "end"]
    assert len(end) == 1 and end[0]["device"] == "phone"
    assert 590 <= end[0]["media_s"] <= 610            # ten minutes in: where the film was, not zero
    # the laptop's next film event is refused for good, which is what takes its mark off (extension flush -> watchOver)
    assert ev(ext, w["id"], "sync", 615, backend.now_ms()).status_code == 409
    # and a paused laptop hears it on its ping: over, not resumable, ended by the viewer
    h = ping(ext, w["id"])["held_watch"]
    assert h == {"id": w["id"], "open": False, "resumable": False, "ended_by": "viewer"}


def test_a_paused_film_ends_where_it_sits():
    web, ext, phone, w, t0 = playing(10)
    assert ev(ext, w["id"], "pause", 300, t0 + 300_000).status_code == 200
    assert c.post(f"/api/watches/{w['id']}/end", headers=H(phone)).status_code == 200
    end = [e for e in events(web, w["id"]) if e["kind"] == "end"][0]
    assert end["media_s"] == 300


def test_asking_twice_is_answered_not_refused():
    web, ext, phone, w, t0 = playing(5)
    a = c.post(f"/api/watches/{w['id']}/end", headers=H(phone)).json()
    b = c.post(f"/api/watches/{w['id']}/end", headers=H(phone))
    assert b.status_code == 200 and b.json()["already"] is True and b.json()["ended_ms"] == a["ended_ms"]
    assert len([e for e in events(web, w["id"]) if e["kind"] == "end"]) == 1


def test_the_last_of_the_recording_still_lands_on_the_ended_watch():
    web, ext, phone, w, t0 = playing(5)
    assert c.post(f"/api/watches/{w['id']}/end", headers=H(phone)).status_code == 200
    now = backend.now_ms()
    csv = ("epoch_ms,ax,ay,az\n" + "".join(f"{now - 30_000 + i * 50},0.1,0.1,9.8\n" for i in range(600))).encode()
    r = c.post("/api/recordings", data={"take": "lastchunk1", "idx": 9, "start_ms": now - 30_000, "end_ms": now, "rows": 600, "watch_id": w["id"]},
               files={"file": ("c.csv", csv, "text/csv")}, headers=H(phone))
    assert r.status_code == 200 and r.json()["watch_id"] == w["id"], r.text


def test_only_your_own_watch():
    web, ext, phone, w, t0 = playing(5)
    _, _, other = person()
    assert c.post(f"/api/watches/{w['id']}/end", headers=H(other)).status_code == 404
    assert c.get("/api/watches/current", headers=H(ext)).json()["current_watch"]["id"] == w["id"]
    assert c.post(f"/api/watches/{w['id']}/end").status_code == 401


def test_a_server_close_is_not_a_viewers_end():
    web, ext, phone, w, t0 = playing(40)              # 40 quiet minutes: the sweep closes it
    h = ping(ext, w["id"])["held_watch"]
    assert h["open"] is False and h["ended_by"] == "server" and h["resumable"] is True


def splice():
    _, hext, hphone = person()
    _, _, f1 = person()
    _, _, f2 = person()
    t0 = backend.now_ms() - 10 * 60_000
    w = c.post("/api/watches", json={"title": "Sintel", "media_s": 0, "wall_ms": t0, "duration_s": 7200}, headers=H(hext)).json()
    sp = c.post("/api/splices", json={"watch_id": w["id"]}, headers=H(hphone)).json()
    ids = []
    for f in (f1, f2):
        j = c.post("/api/splices/join", json={"code": sp["code"], "consent": True}, headers=H(f))
        assert j.status_code == 200, j.text
        ids.append(c.get("/api/watches/current", headers=H(f)).json()["current_watch"]["id"])
    assert ev(hext, w["id"], "play", 0, t0 + 1).status_code == 200
    return hext, hphone, f1, f2, w, ids


def test_a_splice_friends_hold_ends_only_their_own_watch():
    hext, hphone, f1, f2, w, (w1, w2) = splice()
    assert c.post(f"/api/watches/{w1}/end", headers=H(f1)).status_code == 200
    assert c.get("/api/watches/current", headers=H(f1)).json()["current_watch"] is None
    assert c.get("/api/watches/current", headers=H(hext)).json()["current_watch"]["id"] == w["id"]
    assert c.get("/api/watches/current", headers=H(f2)).json()["current_watch"]["id"] == w2
    assert ev(hext, w["id"], "sync", 620, backend.now_ms()).status_code == 200      # the host's film carries on
    assert c.post(f"/api/watches/{w['id']}/end", headers=H(f1)).status_code == 404   # a friend can never end the host's


def test_the_splice_hosts_hold_ends_it_for_everyone_like_stop_on_the_laptop():
    hext, hphone, f1, f2, w, (w1, w2) = splice()
    assert c.post(f"/api/watches/{w['id']}/end", headers=H(hphone)).status_code == 200
    for tok in (hext, f1, f2):
        assert c.get("/api/watches/current", headers=H(tok)).json()["current_watch"] is None
