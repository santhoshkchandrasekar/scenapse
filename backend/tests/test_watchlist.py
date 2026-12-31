"""The Watchlist (APP-53): films waiting for a time. A film is added by the viewer or arrives when a booked Watch
passes its time unwatched; it leaves when removed, booked or watched. A server of this file's own, as test_shelf.py."""
import importlib
import os
import sys
import tempfile
import time

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

c = core = None
HOUR = 3600_000


@pytest.fixture(scope="module", autouse=True)
def _server():
    global c, core
    os.environ["SCENAPSE_DATA"] = tempfile.mkdtemp(prefix="scn-wl-")
    for m in list(sys.modules):
        if m in ("app", "film_finder") or m.endswith("_api"):
            sys.modules.pop(m, None)
    core = importlib.import_module("app")
    c = TestClient(core.app)
    yield


def viewer(name):
    core._HITS.clear()
    r = c.post("/api/signup", json={"name": "List Test", "viewer_name": name, "email": name + "@example.com", "password": "password123"})
    assert r.status_code == 200, r.text
    return {"Authorization": "Bearer " + r.json()["token"]}


def films(h):
    r = c.get("/api/watchlist", headers=h)
    assert r.status_code == 200, r.text
    return [f["title"] for f in r.json()["films"]]


def add(h, title, **kw):
    return c.post("/api/watchlist", headers=h, json={"title": title, **kw})


def book(h, title, hours=5):
    r = c.post("/api/plans", headers=h, json={"title": title, "at_ms": core.now_ms() + hours * HOUR})
    assert r.status_code == 200, r.text
    return r.json()["plan"]["id"]


def age(plan_id, hours_ago):
    with core.db() as con:
        con.execute("update watch_plans set at_ms=? where id=?", (core.now_ms() - hours_ago * HOUR, plan_id))


def test_needs_a_sign_in():
    assert c.get("/api/watchlist").status_code == 401
    assert c.post("/api/watchlist", json={"title": "Sinners"}).status_code == 401


def test_add_once_newest_first_and_remove():
    h = viewer("wlone")
    assert films(h) == []
    r = add(h, "  Sinners ", year=2025, film_ref="tmdb:1233413", poster="https://image.tmdb.org/t/p/w342/abcd1234.jpg", runtime_s=8220)
    assert r.status_code == 200, r.text
    f = r.json()["film"]
    assert f["title"] == "Sinners" and f["ref"] == "tmdb:1233413" and f["poster"].endswith("abcd1234.jpg") and f["runtime_s"] == 8220
    time.sleep(.01)
    assert add(h, "Knives Out").status_code == 200
    assert add(h, "sinners").json()["film"]["id"] == f["id"]            # the same film is one line
    assert add(h, "Another name", film_ref="tmdb:1233413").json()["film"]["id"] == f["id"]
    assert films(h) == ["Knives Out", "Sinners"]
    assert add(h, "Bad picture", poster="https://evil.example/x.jpg").json()["film"]["poster"] is None
    r = c.post(f"/api/watchlist/{f['id']}/remove", headers=h)
    assert r.status_code == 200 and [x["title"] for x in r.json()["films"]] == ["Bad picture", "Knives Out"]


def test_one_viewer_cannot_touch_anothers():
    a, b = viewer("wla"), viewer("wlb")
    fid = add(a, "Sinners").json()["film"]["id"]
    assert films(b) == []
    c.post(f"/api/watchlist/{fid}/remove", headers=b)
    assert films(a) == ["Sinners"]


def test_a_booked_watch_that_passed_moves_here_once():
    h = viewer("wlmiss")
    p = book(h, "Club Kid")
    assert films(h) == []
    age(p, 3)                       # still on the line for four hours
    assert films(h) == []
    age(p, 5)
    assert films(h) == ["Club Kid"]
    assert [x["title"] for x in c.get("/api/plans", headers=h).json()["plans"]] == []
    fid = c.get("/api/watchlist", headers=h).json()["films"][0]["id"]
    c.post(f"/api/watchlist/{fid}/remove", headers=h)
    assert films(h) == []           # removed stays removed: the booking is not listed again


def test_a_called_off_or_watched_booking_does_not_move():
    h = viewer("wloff")
    p = book(h, "Digger")
    assert c.post(f"/api/plans/{p}/cancel", headers=h).status_code == 200
    age(p, 9)
    assert films(h) == []


def test_booking_a_time_or_watching_takes_it_off():
    h = viewer("wlgo")
    add(h, "Sinners")
    add(h, "Knives Out")
    book(h, "sinners")
    assert films(h) == ["Knives Out"]
    now = int(time.time() * 1000)
    r = c.post("/api/watches", headers=h, json={"title": "Knives Out", "duration_s": 6000, "media_s": 0, "wall_ms": now + 1000, "service": "netflix"})
    assert r.status_code == 200, r.text
    assert films(h) == []


def test_the_list_has_a_ceiling():
    h = viewer("wlfull")
    with core.db() as con:
        vid = con.execute("select id from viewers where watcher_name='wlfull'").fetchone()[0]
        for i in range(100):
            con.execute("insert into watch_list(viewer_id, title, added_ms) values(?,?,?)", (vid, f"Film {i}", i))
    assert add(h, "One more").status_code == 409
