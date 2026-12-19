"""I want to watch and booked Watches (plan_api.py, Dec 19 2026).  Run:  python -m pytest tests"""
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
import importlib  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
import pytest  # noqa: E402

c = backend = plan_api = film_finder = None


@pytest.fixture(scope="module", autouse=True)
def _server():
    """A server of this file's own. Other test files start theirs again on another data folder, and a module that was
    already loaded would then be talking to that one."""
    global c, backend, plan_api, film_finder
    os.environ["SCENAPSE_DATA"] = tempfile.mkdtemp(prefix="scn-plan-")
    for m in list(sys.modules):
        if m in ("app", "film_finder") or m.endswith("_api"):
            sys.modules.pop(m, None)
    backend = importlib.import_module("app")
    plan_api, film_finder = sys.modules["plan_api"], sys.modules["film_finder"]
    c = TestClient(backend.app)
    yield


H = lambda t: {"Authorization": "Bearer " + t}  # noqa: E731
HOUR = 3600_000


@pytest.fixture(autouse=True)
def _fresh(monkeypatch):
    backend._HITS.clear()
    plan_api._found.clear()
    monkeypatch.delenv("TMDB_TOKEN", raising=False)


def web(vn):
    r = c.post("/api/signup", json={"name": "Maya Rao", "viewer_name": vn, "email": vn + "@x.io", "password": "longenough"})
    assert r.status_code == 200, r.text
    return r.json()["token"]


def book(t, **kw):
    b = {"title": "Sinners", "year": 2025, "film_ref": "tmdb:1233413", "mode": "single", "place_kind": "streaming", "place": "Max",
         "at_ms": backend.now_ms() + 5 * HOUR, "remind_min": 15}
    b.update(kw)
    return c.post("/api/plans", json=b, headers=H(t))


FILM = {"id": 77, "title": "Sinners", "release_date": "2025-04-18", "runtime": 137, "poster_path": "/abcDEF12.jpg", "backdrop_path": "/wideWIDE1.jpg",
        "watch/providers": {"results": {"US": {"link": "https://www.themoviedb.org/movie/77/watch?locale=US",
                                                "flatrate": [{"provider_name": "Max", "logo_path": "/max1.jpg", "display_priority": 2}],
                                                "rent": [{"provider_name": "Apple TV", "logo_path": "/atv1.jpg", "display_priority": 1},
                                                         {"provider_name": "Max", "logo_path": "/max1.jpg", "display_priority": 2}],
                                                "buy": [{"provider_name": "Apple TV", "logo_path": "/atv1.jpg", "display_priority": 1}]},
                                         "IN": {"flatrate": [{"provider_name": "JioHotstar", "logo_path": "/jio1.jpg"}]}}}}


def fake_tmdb(asked):
    def http(url, headers=None, data=None, timeout=12):
        asked.append(url)
        assert headers["Authorization"] == "Bearer tok"
        if "/search/movie" in url:
            return {"results": [{"id": 77, "popularity": 9}]}
        return FILM
    return http


def test_search_gives_films_with_their_places_and_asks_tmdb_once(monkeypatch):
    asked = []
    monkeypatch.setenv("TMDB_TOKEN", "tok")
    monkeypatch.setattr(film_finder, "_http", fake_tmdb(asked))
    t = web("plan_s1")
    d = c.get("/api/film-search", params={"q": "sin"}, headers=H(t)).json()
    f = d["films"][0]
    assert d["source"] == "tmdb" and d["credit"] == "JustWatch"
    assert f["ref"] == "tmdb:77" and f["title"] == "Sinners" and f["year"] == 2025 and f["runtime_s"] == 137 * 60
    assert f["wide"] == "https://image.tmdb.org/t/p/w780/wideWIDE1.jpg"
    assert [(p["name"], p["kind"]) for p in f["places"]] == [("Max", "stream"), ("Apple TV", "rent")]     # one tile per place
    assert f["places"][0]["logo"] == "https://image.tmdb.org/t/p/w92/max1.jpg"
    n = len(asked)
    c.get("/api/film-search", params={"q": "sin"}, headers=H(t))
    c.get("/api/film-places", params={"ref": "tmdb:77"}, headers=H(t))
    assert len(asked) == n                                               # same letters and same film: kept, not asked again
    other = c.get("/api/film-places", params={"ref": "tmdb:77", "region": "in"}, headers=H(t)).json()
    assert [p["name"] for p in other["places"]["stream"]] == ["JioHotstar"]


def test_places_by_kind_counts_hidden_until_there_are_enough(monkeypatch):
    monkeypatch.setenv("TMDB_TOKEN", "tok")
    monkeypatch.setattr(film_finder, "_http", fake_tmdb([]))
    t = web("plan_s2")
    d = c.get("/api/film-places", params={"ref": "tmdb:77"}, headers=H(t)).json()
    assert [p["name"] for p in d["places"]["stream"]] == ["Max"] and [p["name"] for p in d["places"]["rent"]] == ["Apple TV"]
    assert d["places"]["buy"] == [] and d["link"].startswith("https://www.themoviedb.org/") and d["counts"] is None
    monkeypatch.setattr(plan_api, "COUNT_MIN", 2)
    with backend.db() as con:
        me = con.execute("select id from viewers where watcher_name='plan_s2'").fetchone()[0]
        for i in range(3):
            con.execute("insert into watches(id, viewer_id, title, film_ref, started_ms, ended_ms) values(?,?,?,?,?,?)",
                        (backend.next_watch_id(con), me, "Sinners", "tmdb:77", 1, 2))
    assert c.get("/api/film-places", params={"ref": "tmdb:77"}, headers=H(t)).json()["counts"]["cassetted"] == 3


def test_without_a_token_the_local_notes_answer_and_claim_no_place():
    t = web("plan_s3")
    d = c.get("/api/film-search", params={"q": "rock on"}, headers=H(t)).json()
    assert d["source"] == "local" and d["films"][0]["title"] == "Rock On!!" and d["films"][0]["places"] == []
    assert c.get("/api/film-search", params={"q": "s"}, headers=H(t)).json()["films"] == []
    assert c.get("/api/film-search", params={"q": "sin"}).status_code == 401
    assert c.get("/api/film-places", params={"ref": "x:1"}, headers=H(t)).status_code == 422


def test_a_tmdb_outage_is_a_502_not_a_crash(monkeypatch):
    monkeypatch.setenv("TMDB_TOKEN", "tok")

    def boom(*a, **k):
        raise OSError("down")
    monkeypatch.setattr(film_finder, "_http", boom)
    assert c.get("/api/film-search", params={"q": "sinn"}, headers=H(web("plan_s4"))).status_code == 502


def test_book_list_change_and_call_off():
    t = web("plan_a1")
    r = book(t)
    assert r.status_code == 200, r.text
    p = r.json()["plan"]
    assert p["my_state"] == "host" and p["remind_min"] == 15 and p["seat_count"] == 1 and p["due"] is False
    assert [x["id"] for x in c.get("/api/plans", headers=H(t)).json()["plans"]] == [p["id"]]
    later = backend.now_ms() + 30 * HOUR
    e = c.post(f"/api/plans/{p['id']}", json={"at_ms": later, "place_kind": "theatre", "place": "Somerville Theatre", "remind_off": True}, headers=H(t)).json()["plan"]
    assert e["at_ms"] == later and e["place_kind"] == "theatre" and e["remind_min"] is None
    assert c.post(f"/api/plans/{p['id']}", json={"place_kind": "theatre", "place": " "}, headers=H(t)).status_code == 422
    assert c.post(f"/api/plans/{p['id']}/cancel", headers=H(web("plan_a2"))).status_code == 404        # not theirs
    assert c.post(f"/api/plans/{p['id']}/cancel", headers=H(t)).json() == {"ok": True}
    assert c.get("/api/plans", headers=H(t)).json()["plans"] == []


def test_bad_bookings_are_refused():
    t = web("plan_b1")
    assert book(t, at_ms=backend.now_ms() - HOUR).status_code == 422
    assert book(t, at_ms=backend.now_ms() + 400 * 24 * HOUR).status_code == 422
    assert book(t, remind_min=-5).status_code == 422 and book(t, remind_min=15 * 24 * 60).status_code == 422
    assert book(t, place_kind="theatre", place="").status_code == 422
    assert book(t, title="   ").status_code == 422
    p = book(t, poster="https://evil.example/x.jpg", wide="//evil.example/w.jpg", film_ref="javascript:1").json()["plan"]
    assert p["poster"] is None and p["wide"] is None and p["film_ref"] is None                 # only poster addresses and film refs we know
    assert c.post("/api/plans", json={"title": "x", "at_ms": 1}).status_code == 401


def test_splice_seats_only_for_viewers_and_a_no_is_final():
    host, a, b = web("plan_h1"), web("plan_g1"), web("plan_g2")
    r = book(host, mode="splice", invite=["plan_g1", "nobody_here", "plan_h1"]).json()
    p = r["plan"]
    assert r["missed"] == ["nobody_here", "plan_h1"]                     # not a viewer; and yourself
    assert [(s["viewer_name"], s["state"]) for s in p["seats"]] == [("plan_g1", "invited")] and p["seat_count"] == 2
    pid = p["id"]
    mine = c.get("/api/plans", headers=H(a)).json()
    assert mine["plans"][0]["my_state"] == "invited" and mine["plans"][0]["host"]["viewer_name"] == "plan_h1"
    assert [x["kind"] for x in mine["alerts"]] == ["watch_invite"]
    assert c.get("/api/plans", headers=H(b)).json()["plans"] == []       # no seat, no sight of it
    assert c.post(f"/api/plans/{pid}/answer", json={"going": True}, headers=H(b)).status_code == 404
    assert c.post(f"/api/plans/{pid}/invite", json={"viewer_name": "plan_g2"}, headers=H(a)).status_code == 404     # only the host gives seats
    got = c.post(f"/api/plans/{pid}/answer", json={"going": True, "remind_min": 60}, headers=H(a)).json()["plan"]
    assert got["my_state"] == "in" and got["remind_min"] == 60
    assert c.get("/api/plans", headers=H(a)).json()["alerts"] == []
    c.post(f"/api/plans/{pid}/invite", json={"viewer_name": "@plan_g2"}, headers=H(host))
    assert c.post(f"/api/plans/{pid}/answer", json={"going": False}, headers=H(b)).json() == {"ok": True, "plan": None}
    assert c.get("/api/plans", headers=H(b)).json()["plans"] == []
    assert c.post(f"/api/plans/{pid}/invite", json={"viewer_name": "plan_g2"}, headers=H(host)).status_code == 404  # not offered twice
    seen_by_guest = c.get("/api/plans", headers=H(a)).json()["plans"][0]["seats"]
    assert [s["viewer_name"] for s in seen_by_guest] == ["plan_g1"]      # a guest does not see who said no
    back = c.post(f"/api/plans/{pid}/seats/remove", json={"viewer_name": "plan_g1"}, headers=H(host)).json()["plan"]
    assert [s["state"] for s in back["seats"]] == ["out"] and back["seat_count"] == 1
    assert c.get("/api/plans", headers=H(a)).json()["plans"] == []


def test_a_single_watch_has_no_seats_and_five_is_the_house():
    host = web("plan_f0")
    names = ["plan_f%d" % i for i in range(1, 6)]
    for n in names:
        web(n)
    solo = book(host).json()["plan"]["id"]
    assert c.post(f"/api/plans/{solo}/invite", json={"viewer_name": names[0]}, headers=H(host)).status_code == 409
    pid = book(host, mode="splice", invite=names[:4]).json()["plan"]["id"]
    assert c.post(f"/api/plans/{pid}/invite", json={"viewer_name": names[4]}, headers=H(host)).status_code == 409
    one = c.post(f"/api/plans/{pid}", json={"mode": "single"}, headers=H(host)).json()["plan"]
    assert one["seats"] == [] and one["mode"] == "single"


def test_viewer_search_is_by_viewername_only():
    t = web("plan_v1")
    web("plan_v2")
    d = c.get("/api/viewers/search", params={"q": "plan_v"}, headers=H(t)).json()["viewers"]
    assert d == [{"viewer_name": "plan_v2", "letter": "P"}]             # not yourself, no real name, no email
    assert c.get("/api/viewers/search", params={"q": "Maya"}, headers=H(t)).json()["viewers"] == []
    assert c.get("/api/viewers/search", params={"q": "%"}, headers=H(t)).json()["viewers"] == []
    assert c.get("/api/viewers/search", params={"q": "p"}, headers=H(t)).json()["viewers"] == []
    assert c.get("/api/viewers/search", params={"q": "plan"}).status_code == 401
    for _ in range(40):
        c.get("/api/viewers/search", params={"q": "plan_v"}, headers=H(t))
    assert c.get("/api/viewers/search", params={"q": "plan_v"}, headers=H(t)).status_code == 429


def test_a_reminder_is_told_once_and_only_when_asked():
    t, quiet = web("plan_r1"), web("plan_r2")
    soon = backend.now_ms() + 10 * 60_000
    pid = book(t, at_ms=soon, remind_min=15).json()["plan"]["id"]
    book(quiet, at_ms=soon, remind_min=None)
    d = c.get("/api/plans", headers=H(t)).json()
    assert d["plans"][0]["due"] is True and [(a["kind"], a["plan_id"]) for a in d["alerts"]] == [("watch_due", pid)]
    q = c.get("/api/plans", headers=H(quiet)).json()
    assert q["plans"][0]["due"] is False and q["alerts"] == []
    ping = c.post("/api/devices/ping", headers=H(t)).json()
    assert [a["kind"] for a in ping["plan_alerts"]] == ["watch_due"] and ping["plan_alerts"][0]["title"] == "Sinners"
    assert c.post("/api/plans/seen", json={"plan_id": pid}, headers=H(t)).json()["alerts"] == []
    assert c.post("/api/devices/ping", headers=H(t)).json()["plan_alerts"] == []          # never a second time
    far = book(t, at_ms=backend.now_ms() + 5 * HOUR, remind_min=60).json()["plan"]
    assert far["due"] is False


def test_a_phone_hears_of_a_seat_unless_the_viewer_turned_it_off():
    host, guest = web("plan_n1"), web("plan_n2")
    book(host, mode="splice", invite=["plan_n2"])
    with backend.db() as con:
        gid = con.execute("select id from viewers where watcher_name='plan_n2'").fetchone()[0]
        phone = backend.issue_token(con, gid, "phone", "Phone")
    assert [a["kind"] for a in c.post("/api/devices/ping", headers=H(phone)).json()["plan_alerts"]] == ["watch_invite"]
    c.post("/api/me/notifications", json={"seat": False}, headers=H(guest))
    assert c.post("/api/devices/ping", headers=H(phone)).json()["plan_alerts"] == []
    assert c.get("/api/plans", headers=H(phone)).status_code == 403      # a phone sign-in cannot read or book: the website does


def test_the_booked_watch_becomes_the_watch_when_the_film_starts():
    t = web("plan_w1")
    pid = book(t, at_ms=backend.now_ms() + 20 * 60_000).json()["plan"]["id"]
    with backend.db() as con:
        me = con.execute("select id from viewers where watcher_name='plan_w1'").fetchone()[0]
        con.execute("insert into watches(id, viewer_id, title, started_ms) values(?,?,?,?)", (backend.next_watch_id(con), me, "sinners", backend.now_ms()))
    assert c.get("/api/plans", headers=H(t)).json()["plans"] == []
    with backend.db() as con:
        assert con.execute("select done_watch from watch_plans where id=?", (pid,)).fetchone()[0] is not None


def test_calendar_file_and_link():
    host, guest, other = web("plan_c1"), web("plan_c2"), web("plan_c3")
    at = backend.now_ms() + 26 * HOUR
    p = book(host, title="Amélie; or, Paris", mode="splice", invite=["plan_c2"], at_ms=at, place_kind="theatre", place="Somerville Theatre, Davis Sq").json()["plan"]
    r = c.get(p["calendar"]["ics"], headers=H(host))
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/calendar")
    body = r.text
    assert "BEGIN:VEVENT" in body and "SUMMARY:Watch: Amélie\\; or\\, Paris" in body and "TRIGGER:-PT15M" in body
    assert "LOCATION:Somerville Theatre\\, Davis Sq" in body and body.endswith("END:VCALENDAR\r\n")
    assert all(len(ln.encode()) <= 75 for ln in body.split("\r\n"))
    assert "BEGIN:VALARM" not in c.get(p["calendar"]["ics"], headers=H(guest)).text       # the guest asked for no reminder
    assert c.get(p["calendar"]["ics"], headers=H(other)).status_code == 404
    assert p["calendar"]["google"].startswith("https://calendar.google.com/calendar/render?action=TEMPLATE&text=Watch")


def test_deleting_an_account_takes_its_bookings_and_seats():
    account_api = sys.modules["account_api"]
    host, guest = web("plan_d1"), web("plan_d2")
    book(host, mode="splice", invite=["plan_d2"])
    mine = book(guest, mode="splice", invite=["plan_d1"]).json()["plan"]["id"]
    with backend.db() as con:
        gid = con.execute("select id from viewers where watcher_name='plan_d2'").fetchone()[0]
    account_api.erase_viewer(gid)
    with backend.db() as con:
        assert con.execute("select count(*) from watch_plans where id=?", (mine,)).fetchone()[0] == 0
        assert con.execute("select count(*) from plan_seats where viewer_id=?", (gid,)).fetchone()[0] == 0
        assert con.execute("select count(*) from plan_alerts where viewer_id=?", (gid,)).fetchone()[0] == 0
    d = c.get("/api/plans", headers=H(host)).json()
    assert len(d["plans"]) == 1 and d["plans"][0]["seats"] == []         # the guest's own booking is gone; so is their seat
    with backend.db() as con:
        assert con.execute("select count(*) from plan_seats where plan_id=?", (mine,)).fetchone()[0] == 0


def test_the_same_film_is_not_booked_twice_for_the_same_time():
    t = web("plan_dup1")
    at = backend.now_ms() + 5 * HOUR
    first = book(t, title="Sinners", at_ms=at)
    assert first.status_code == 200
    again = book(t, title="sinners", at_ms=at)
    assert again.status_code == 409 and "already booked" in again.text
    assert book(t, title="Sinners", at_ms=at + HOUR).status_code == 200          # another time is another Watch
    assert book(t, title="Whiplash", film_ref="tmdb:244786", at_ms=at).status_code == 200                # and so is another film
    c.post(f"/api/plans/{first.json()['plan']['id']}/cancel", headers=H(t))
    assert book(t, title="Sinners", at_ms=at).status_code == 200                 # a called-off one does not block
    assert book(web("plan_dup2"), title="Sinners", at_ms=at).status_code == 200  # someone else's booking is their own

