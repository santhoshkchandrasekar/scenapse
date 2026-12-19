"""Notification choices, several reminders, and "your Introspect is waiting" (notify_api.py, Dec 19 2026).
Run:  python -m pytest tests"""
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
import importlib  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
import pytest  # noqa: E402

c = backend = notify_api = None


@pytest.fixture(scope="module", autouse=True)
def _server():
    global c, backend, notify_api
    os.environ["SCENAPSE_DATA"] = tempfile.mkdtemp(prefix="scn-notify-")
    for m in list(sys.modules):
        if m in ("app", "film_finder") or m.endswith("_api") or m.startswith("ai_"):
            sys.modules.pop(m, None)
    backend = importlib.import_module("app")
    notify_api = sys.modules["notify_api"]
    c = TestClient(backend.app)
    yield


H = lambda t: {"Authorization": "Bearer " + t}  # noqa: E731
HOUR, MIN = 3600_000, 60_000


@pytest.fixture(autouse=True)
def _fresh():
    backend._HITS.clear()


def web(vn, notify=False):
    r = c.post("/api/signup", json={"name": "Maya Rao", "viewer_name": vn, "email": vn + "@x.io", "password": "longenough", "notify": notify})
    assert r.status_code == 200, r.text
    return r.json()["token"]


def phone(vn):
    return c.post("/api/signin", json={"who": vn + "@x.io", "password": "longenough", "device": "phone"}).json()["token"]


def ping(t):
    return c.post("/api/devices/ping", json={}, headers=H(t)).json()


def book(t, **kw):
    b = {"title": "Sinners", "year": 2025, "film_ref": "tmdb:1233413", "mode": "single", "place_kind": "streaming", "place": "Max",
         "at_ms": backend.now_ms() + 5 * HOUR, "remind_min": 15}
    b.update(kw)
    return c.post("/api/plans", json=b, headers=H(t))


def vid(vn):
    with backend.db() as con:
        return con.execute("select id from viewers where watcher_name=?", (vn,)).fetchone()["id"]


def test_defaults_and_changes():
    t = web("ntfone")
    d = c.get("/api/me/notifications", headers=H(t)).json()
    assert d["prefs"] == {"remind": True, "seat": True, "seat_answer": False, "introspect": False, "reelview": False, "splice": False}
    assert d["times"] == [120, 10] and d["asked_introspect"] is False and len(d["always"]) == 2
    d = c.post("/api/me/notifications", json={"introspect": True, "seat": False, "times": [10, 1440, 10, 45]}, headers=H(t)).json()
    assert d["prefs"]["introspect"] is True and d["prefs"]["seat"] is False and d["times"] == [1440, 45, 10]
    assert c.post("/api/me/notifications", json={"times": [1, 2, 3, 4, 5]}, headers=H(t)).status_code == 422
    assert c.post("/api/me/notifications", json={"times": [99999]}, headers=H(t)).status_code == 422
    assert c.post("/api/me/notifications", json={"times": []}, headers=H(t)).json()["times"] == []
    assert c.get("/api/me/notifications").status_code == 401


def test_older_single_switch_and_the_two_ready_choices_stay_in_step():
    t = web("ntftwo", notify=True)
    assert c.get("/api/me/notifications", headers=H(t)).json()["prefs"]["reelview"] is True
    c.post("/api/me/notifications", json={"reelview": False}, headers=H(t))
    assert c.get("/api/me", headers=H(t)).json()["viewer"]["notify"] is True          # Splice ready is still on
    c.post("/api/me/notifications", json={"splice": False}, headers=H(t))
    assert c.get("/api/me", headers=H(t)).json()["viewer"]["notify"] is False
    c.post("/api/me/notify", json={"on": True}, headers=H(t))
    p = c.get("/api/me/notifications", headers=H(t)).json()["prefs"]
    assert p["reelview"] is True and p["splice"] is True


def test_a_phone_hears_only_the_ready_kinds_that_are_on():
    t = web("ntfthree", notify=True)
    ph, me = phone("ntfthree"), vid("ntfthree")
    with backend.db() as con:
        for kind, wid, sid in (("reelview_ready", 501, None), ("splice_ready", None, 601)):
            con.execute("insert into ai_alerts(viewer_id, kind, watch_id, splice_id, title, created_ms) values(?,?,?,?,?,?)", (me, kind, wid, sid, "Sinners", backend.now_ms()))
    assert {a["kind"] for a in ping(ph)["alerts"]} == {"reelview_ready", "splice_ready"}
    c.post("/api/me/notifications", json={"splice": False}, headers=H(ph))
    got = ping(ph)
    assert [a["kind"] for a in got["alerts"]] == ["reelview_ready"] and got["notify"] is True
    assert len(c.get("/api/alerts", headers=H(t)).json()["alerts"]) == 2                 # the Rack still shows both


def test_introspect_waiting_is_told_once_and_only_when_asked_for():
    t = web("ntffour")
    ph, me = phone("ntffour"), vid("ntffour")
    now = backend.now_ms()
    with backend.db() as con:
        wid = con.execute("insert into watches(viewer_id, title, started_ms, ended_ms) values(?,?,?,?)", (me, "Whiplash", now - 2 * HOUR, now - 5 * MIN)).lastrowid
        old = con.execute("insert into watches(viewer_id, title, started_ms, ended_ms) values(?,?,?,?)", (me, "Heat", now - 9 * HOUR, now - 6 * HOUR)).lastrowid
    assert ping(ph)["watch_alerts"] == []                                               # off until the viewer says yes
    d = c.post("/api/me/notifications/asked", json={"on": True}, headers=H(ph)).json()
    assert d["asked_introspect"] is True and d["prefs"]["introspect"] is True
    a = ping(ph)["watch_alerts"]
    assert len(a) == 1 and a[0]["kind"] == "introspect_waiting" and a[0]["watch_id"] == wid and a[0]["title"] == "Whiplash" and old != wid
    assert ping(ph)["watch_alerts"][0]["id"] == a[0]["id"]                               # the same note, never a second one
    with backend.db() as con:
        assert con.execute("select count(*) from notify_sent where viewer_id=?", (me,)).fetchone()[0] == 1
        con.execute("insert into ai_introspect(watch_id, viewer_id, status, started_ms) values(?,?,?,?)", (wid, me, "open", now))
        con.execute("insert into ai_turns(watch_id, viewer_id, n, question, answer, asked_ms, answered_ms) values(?,?,?,?,?,?,?)",
                    (wid, me, 1, "What stayed with you?", "The drums.", now, now))
    assert ping(ph)["watch_alerts"] == []                                               # answered: nothing left to tell
    assert ping(t)["notify_prefs"]["introspect"] is True and ping(t)["remind_times"] == [120, 10]


def test_several_reminders_on_one_watch():
    t = web("ntffive")
    ph = phone("ntffive")
    at = backend.now_ms() + 80 * MIN
    r = book(t, at_ms=at, remind_min=None, remind_mins=[10, 120, 1440])
    assert r.status_code == 200, r.text
    p = r.json()["plan"]
    assert p["remind_mins"] == [1440, 120, 10] and p["remind_min"] == 10 and p["due"] is False    # the 2 hour one passed over half an hour ago
    assert ping(ph)["plan_alerts"] == []
    near = book(t, title="Heat", film_ref="tmdb:949", at_ms=backend.now_ms() + 115 * MIN, remind_mins=[120, 10]).json()["plan"]
    assert near["due"] is True
    a = ping(ph)["plan_alerts"]
    assert len(a) == 1 and a[0]["kind"] == "watch_due" and a[0]["lead_min"] == 120 and a[0]["plan_id"] == near["id"]
    c.post("/api/me/notifications", json={"remind": False}, headers=H(t))
    assert ping(ph)["plan_alerts"] == []                                                # the switch is off: no device posts it
    assert any(x["plan_id"] == near["id"] for x in c.get("/api/plans", headers=H(t)).json()["alerts"])   # the page still knows
    assert book(t, title="Ran", film_ref="tmdb:11645", remind_mins=[1, 2, 3, 4, 5]).status_code == 422
    ics = c.get(f"/api/plans/{p['id']}/calendar.ics", headers=H(t)).text
    assert ics.count("BEGIN:VALARM") == 3 and "TRIGGER:-PT1440M" in ics
    e = c.post(f"/api/plans/{p['id']}", json={"remind_mins": [30]}, headers=H(t)).json()["plan"]
    assert e["remind_mins"] == [30] and e["remind_min"] == 30
    assert c.post(f"/api/plans/{p['id']}", json={"remind_off": True}, headers=H(t)).json()["plan"]["remind_mins"] == []


def test_seat_and_seat_answer_follow_their_switches():
    host, guest = web("ntfhost"), web("ntfguest")
    hp, gp = phone("ntfhost"), phone("ntfguest")
    pid = book(host, mode="splice", invite=["ntfguest"]).json()["plan"]["id"]
    assert [a["kind"] for a in ping(gp)["plan_alerts"]] == ["watch_invite"]              # on by default: a person sent it
    c.post("/api/me/notifications", json={"seat": False}, headers=H(guest))
    assert ping(gp)["plan_alerts"] == []
    assert c.post(f"/api/plans/{pid}/answer", json={"going": True, "remind_mins": [60, 5]}, headers=H(guest)).json()["plan"]["remind_mins"] == [60, 5]
    assert ping(hp)["plan_alerts"] == []                                                # seat answers are off by default
    c.post("/api/me/notifications", json={"seat_answer": True}, headers=H(host))
    a = ping(hp)["plan_alerts"]
    assert len(a) == 1 and a[0]["kind"] == "seat_answer" and a[0]["viewer_name"] == "ntfguest" and a[0]["going"] is True
