"""A laptop that sleeps or goes offline mid-film keeps one whole Watch (BE-17).  Run:  python -m pytest tests

Before this, the server closed a Watch after 20 quiet minutes and refused every film event that came after, so the
rest of the film was lost. Now a Watch only the server closed opens again when its film carries on, and the time
asleep is written down as a stall, never as film played."""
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
M = 60_000
_n = [0]


@pytest.fixture(autouse=True)
def _fresh_limits():
    backend._HITS.clear()


def person():
    _n[0] += 1
    vn = f"sleeper{_n[0]}"
    r = c.post("/api/signup", json={"name": "Sam Lee", "viewer_name": vn, "email": vn + "@x.io", "password": "longenough"})
    assert r.status_code == 200, r.text
    tok = lambda d: c.post("/api/signin", json={"who": vn, "password": "longenough", "device": d}).json()["token"]
    return r.json()["token"], tok("ext"), tok("phone")


def ev(tok, wid, kind, media_s, wall_ms, **more):
    return c.post(f"/api/watches/{wid}/events", json={"kind": kind, "media_s": media_s, "wall_ms": wall_ms, **more}, headers=H(tok))


def ping(tok, wid=None, recording=False):
    return c.post("/api/devices/ping", json={"recording": recording, "watch_id": wid}, headers=H(tok)).json()


def start(ext, t, title="Sintel"):
    return c.post("/api/watches", json={"title": title, "media_s": 0, "wall_ms": t, "duration_s": 7200}, headers=H(ext)).json()


def playing_then_asleep(minutes_ago=40, played_min=10):
    """A film that played for played_min minutes with the extension's 15 s heartbeat, then silence until now."""
    web, ext, phone = person()
    now = backend.now_ms()
    t0 = now - minutes_ago * M
    w = start(ext, t0)
    assert ev(ext, w["id"], "play", 0, t0 + 1).status_code == 200
    for s in range(15, played_min * 60 + 1, 15):
        assert ev(ext, w["id"], "sync", s, t0 + s * 1000).status_code == 200
    return web, ext, phone, w, t0, now


def full(web, wid):
    return c.get(f"/api/watches/{wid}", headers=H(web)).json()


def test_the_film_carries_on_after_a_sleep_as_one_watch():
    web, ext, phone, w, t0, now = playing_then_asleep()
    # the laptop wakes: its own check-in comes first, and the server closes the Watch it has not heard from in 30 minutes
    p = ping(ext, w["id"], recording=True)
    assert p["current_watch"] is None
    assert p["held_watch"] == {"id": w["id"], "open": False, "resumable": True, "ended_by": "server"}
    assert full(web, w["id"])["ended_ms"] == t0 + 600_000               # closed at its last sign of life
    # the film plays on: five more seconds of film, thirty minutes of wall clock later
    r = ev(ext, w["id"], "sync", 605, now)
    assert r.status_code == 200 and r.json() == {"ok": True, "reopened": True}
    d = full(web, w["id"])
    assert d["open"] and d["ended_ms"] is None
    assert len(c.get("/api/watches", headers=H(web)).json()) == 1       # one Watch, not two
    assert not [e for e in d["events"] if e["kind"] == "end"]           # the server took its own end back
    assert ping(ext, w["id"], recording=True)["current_watch"]["id"] == w["id"]
    # the sleep is a stall from where the film stopped, never film played
    stall = [e for e in d["events"] if e["kind"] == "stall"]
    assert len(stall) == 1 and stall[0]["device"] == "server" and stall[0]["media_s"] == 605
    assert abs(stall[0]["wall_ms"] - (t0 + 605_000)) <= 1
    sm = d["summary"]
    assert abs(sm["played_s"] - 605) <= 1
    assert len(sm["stalls"]) == 1 and abs(sm["stalls"][0]["length_s"] - (40 * 60 - 605)) <= 1
    with backend.db() as con:
        evs = [dict(e) for e in con.execute(f"select {backend.EVENT_COLS} from events where watch_id=? order by wall_ms, id", (w["id"],))]
    assert backend.media_at(evs, now - 15 * M) is None                  # a phone reading taken mid-sleep lands on no scene
    assert backend.media_at(evs, now + 10_000) == 615                   # and the clock runs again from where the film is
    # the rest of the film, and its real end
    assert ev(ext, w["id"], "sync", 620, now + 15_000).json() == {"ok": True}
    assert ev(ext, w["id"], "end", 700, now + 95_000).status_code == 200
    d = full(web, w["id"])
    assert not d["open"] and abs(d["summary"]["played_s"] - 700) <= 1


def test_paused_before_the_sleep_is_one_long_pause():
    web, ext, phone, w, t0, now = playing_then_asleep()
    assert ev(ext, w["id"], "pause", 610, t0 + 610_000).status_code == 200
    assert ping(phone)["current_watch"] is None                         # the phone checks in during the sleep: closed
    r = ev(ext, w["id"], "play", 610, now)
    assert r.json().get("reopened") is True
    d = full(web, w["id"])
    assert d["open"] and not [e for e in d["events"] if e["device"] == "server"]      # nothing to infer: the pause says it all
    assert len(d["summary"]["pauses"]) == 1 and abs(d["summary"]["pauses"][0]["length_s"] - (40 * 60 - 610)) <= 1
    assert abs(d["summary"]["played_s"] - 610) <= 1


def test_a_short_sleep_that_never_closed_the_watch_is_still_not_film_played():
    web, ext, phone, w, t0, now = playing_then_asleep(minutes_ago=15, played_min=10)      # 5 minutes with the lid down
    r = ev(ext, w["id"], "sync", 603, now)
    assert r.json() == {"ok": True}                                     # it was never closed
    d = full(web, w["id"])
    assert abs(d["summary"]["played_s"] - 603) <= 1                     # not 900
    assert [e["kind"] for e in d["events"] if e["device"] == "server"] == ["stall", "resume"]


def test_a_film_that_simply_plays_gets_nothing_added():
    web, ext, phone, w, t0, now = playing_then_asleep(minutes_ago=10, played_min=10)
    d = full(web, w["id"])
    assert not [e for e in d["events"] if e["device"] == "server"]
    # an ad break inside the film: the heartbeat keeps coming while film time crawls. Not a sleep; the context layer marks it.
    for i in range(1, 9):
        assert ev(ext, w["id"], "sync", 600 + i * 0.2, t0 + 600_000 + i * 15_000).status_code == 200
    # a skip forward and a skip back are never a sleep either
    assert ev(ext, w["id"], "seek", 3000, t0 + 735_000, from_s=601.6).status_code == 200
    assert ev(ext, w["id"], "seek", 100, t0 + 800_000, from_s=3065).status_code == 200
    assert not [e for e in full(web, w["id"])["events"] if e["device"] == "server"]


def test_a_player_that_pauses_itself_on_waking():
    web, ext, phone, w, t0, now = playing_then_asleep()
    ping(ext, w["id"])
    assert ev(ext, w["id"], "pause", 602, now).json().get("reopened") is True
    d = full(web, w["id"])
    assert [e["kind"] for e in d["events"] if e["device"] == "server"] == ["stall"]       # no resume: the film is paused
    assert abs(d["summary"]["played_s"] - 602) <= 1
    assert ev(ext, w["id"], "play", 602, now + 5000).status_code == 200
    assert abs(full(web, w["id"])["summary"]["played_s"] - 602) <= 1


def test_offline_for_half_an_hour_then_everything_arrives():
    web, ext, phone, w, t0, now = playing_then_asleep(minutes_ago=40, played_min=5)
    # the film played on offline; another device checks in meanwhile and the server, hearing nothing, closes the Watch
    assert ping(phone)["current_watch"] is None
    late = [("sync", s, t0 + s * 1000) for s in range(315, 2400, 15)]
    codes = {ev(ext, w["id"], k, m, t, seq=1000 + i).status_code for i, (k, m, t) in enumerate(late)}
    assert codes == {200}                                               # none refused, in the order they were queued
    d = full(web, w["id"])
    assert d["open"] and not [e for e in d["events"] if e["device"] == "server"]
    assert ev(ext, w["id"], "end", 2400, now).status_code == 200
    assert abs(full(web, w["id"])["summary"]["played_s"] - 2400) <= 1


def test_a_watch_the_viewer_ended_stays_ended():
    web, ext, phone, w, t0, now = playing_then_asleep()
    assert ev(ext, w["id"], "end", 600, t0 + 601_000, seq=7).status_code == 200
    assert ping(ext, w["id"])["held_watch"] == {"id": w["id"], "open": False, "resumable": False, "ended_by": "viewer"}
    assert ev(ext, w["id"], "sync", 605, now).status_code == 409
    assert ev(ext, w["id"], "end", 600, t0 + 601_000, seq=7).json()["duplicate"] is True   # a retry is not a reason to reopen
    assert not full(web, w["id"])["open"]


def test_not_reopened_once_something_replaced_it_or_too_late():
    web, ext, phone, w, t0, now = playing_then_asleep()
    ping(ext, w["id"])
    other = start(ext, now - M, title="Tears of Steel")                 # the viewer moved on to another film
    assert other["id"] != w["id"]
    assert ev(ext, w["id"], "sync", 605, now).status_code == 409
    assert ping(ext, w["id"])["held_watch"]["resumable"] is False
    assert len(c.get("/api/watches", headers=H(web)).json()) == 2

    web, ext, phone, w, t0, now = playing_then_asleep(minutes_ago=9 * 60, played_min=10)   # woken the next morning
    assert ping(ext, w["id"])["held_watch"]["resumable"] is False
    assert ev(ext, w["id"], "sync", 605, now).status_code == 409


def test_not_reopened_once_the_introspect_was_begun():
    web, ext, phone, w, t0, now = playing_then_asleep()
    ping(ext, w["id"])
    with backend.db() as con:
        vid = con.execute("select viewer_id from watches where id=?", (w["id"],)).fetchone()[0]
        assert backend.can_reopen(con, con.execute("select * from watches where id=?", (w["id"],)).fetchone())
        con.execute("insert into ai_introspect(watch_id, viewer_id, status, started_ms) values(?,?,?,?)", (w["id"], vid, "open", now))
    assert any(h.__name__ == "_may_reopen" for h in backend.REOPEN_VETO)       # the AI module's say (ai_api)
    assert ping(ext, w["id"])["held_watch"]["resumable"] is False
    assert ev(ext, w["id"], "sync", 605, now).status_code == 409


def test_the_phone_keeps_recording_through_the_sleep_and_lands_on_the_right_film_seconds():
    web, ext, phone, w, t0, now = playing_then_asleep()
    csv = b"epoch_ms,ax,ay,az\n1,0,0,9.8\n"
    up = lambda idx, a, b: c.post("/api/recordings", files={"file": ("c.csv", csv + str(idx).encode(), "text/csv")}, headers=H(phone),
                                  data={"take": "sleeptake", "idx": idx, "start_ms": a, "end_ms": b, "rows": 1, "watch_id": w["id"]}).json()
    assert up(0, t0 + 600_000, t0 + 630_000)["watch_id"] == w["id"]
    # a phone that says it is recording this Watch keeps it open, however long the laptop sleeps
    # (it has been checking in every few seconds all along: its last check-in a minute ago is put here by hand)
    with backend.db() as con:
        tk = con.execute("select token_hash, viewer_id from tokens where device='phone' order by rowid desc limit 1").fetchone()
        con.execute("insert or replace into device_status(token_hash, viewer_id, device, state, updated_ms) values(?,?,?,?,?)",
                    (tk["token_hash"], tk["viewer_id"], "phone", '{"recording": true, "watch_id": %d}' % w["id"], now - M))
    assert ping(phone, w["id"], recording=True)["current_watch"]["id"] == w["id"]
    assert ev(ext, w["id"], "sync", 604, now).json() == {"ok": True}
    d = full(web, w["id"])
    assert abs(d["summary"]["played_s"] - 604) <= 1 and len(d["phone_chunks"]) == 1
    # a phone that went quiet: the Watch closes, late chunks are still taken, and the film carrying on opens it again
    web, ext, phone, w, t0, now = playing_then_asleep()
    assert ping(phone)["current_watch"] is None
    assert up(1, t0 + 700_000, t0 + 730_000)["watch_id"] == w["id"]
    assert ev(ext, w["id"], "sync", 604, now).json().get("reopened") is True
    assert ping(phone)["current_watch"]["id"] == w["id"]               # the phone sees it open again and carries on


def test_a_splice_carries_on_together():
    web, ext, phone, w, t0, now = playing_then_asleep()
    sp = c.post("/api/splices", json={"watch_id": w["id"]}, headers=H(phone)).json()
    _, _, f1 = person()
    _, _, f2 = person()
    fw1 = c.post("/api/splices/join", json={"code": sp["code"], "consent": True}, headers=H(f1)).json()["current_watch"]
    fw2 = c.post("/api/splices/join", json={"code": sp["code"], "consent": True}, headers=H(f2)).json()["current_watch"]
    with backend.db() as con:
        f2_id = con.execute("select viewer_id from watches where id=?", (fw2["id"],)).fetchone()[0]
    assert c.post(f"/api/splices/{sp['id']}/remove", json={"viewer_id": f2_id}, headers=H(phone)).status_code == 200   # the host took one out
    assert ping(ext, w["id"])["current_watch"] is None                 # the host's laptop wakes: closed for silence
    assert c.get("/api/watches/current", headers=H(f1)).json()["current_watch"] is None   # and the friend's with it
    assert ev(ext, w["id"], "sync", 605, now).json().get("reopened") is True
    cur = c.get("/api/watches/current", headers=H(f1)).json()["current_watch"]
    assert cur and cur["id"] == fw1["id"] and cur["playing"] is True
    with backend.db() as con:
        kinds = [r["kind"] for r in con.execute("select kind from events where watch_id=? order by wall_ms, id", (fw1["id"],))]
        gone = con.execute("select ended_ms from watches where id=?", (fw2["id"],)).fetchone()["ended_ms"]
    assert kinds[-3:] == ["stall", "resume", "sync"] and "end" not in kinds   # the friend's film clock has the sleep too
    assert gone is not None                                             # the one taken out stays out
    assert c.get("/api/watches/current", headers=H(f2)).json()["current_watch"] is None
    # the real end reaches the friend as before
    assert ev(ext, w["id"], "end", 700, now + 95_000).status_code == 200
    assert c.get("/api/watches/current", headers=H(f1)).json()["current_watch"] is None
