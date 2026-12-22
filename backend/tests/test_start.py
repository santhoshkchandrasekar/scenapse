"""One route for WIRE up (start_api.py)."""
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
import importlib  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
import pytest  # noqa: E402

c = backend = start_api = None
H = lambda t: {"Authorization": "Bearer " + t}


@pytest.fixture(scope="module", autouse=True)
def _server():
    """A server of this file's own (see test_plan.py): other test files start theirs again on another data folder."""
    global c, backend, start_api
    os.environ["SCENAPSE_DATA"] = tempfile.mkdtemp(prefix="scn-start-")
    for m in list(sys.modules):
        if m in ("app", "film_finder") or m.endswith("_api") or m.startswith("ai_"):     # ai_store makes its tables on import
            sys.modules.pop(m, None)
    backend = importlib.import_module("app")
    start_api = importlib.import_module("start_api")
    c = TestClient(backend.app)
    yield


@pytest.fixture(autouse=True)
def _fresh_limits():
    backend._HITS.clear()


def people(tag):
    r = c.post("/api/signup", json={"name": "S", "watcher_name": tag, "email": tag + "@x.io", "password": "longenough"})
    assert r.status_code == 200, r.text
    web = r.json()["token"]
    ext = c.post("/api/signin", json={"who": tag, "password": "longenough", "device": "ext", "label": "Chrome on Windows"}).json()["token"]
    phone = c.post("/api/signin", json={"who": tag, "password": "longenough", "device": "phone", "label": "Android phone"}).json()["token"]
    return web, ext, phone


def test_same_film_is_loose_but_not_blind():
    assert start_api.same_film("Sinners", "Watch Sinners | Netflix")
    assert start_api.same_film("Mad Max: Fury Road", "mad max fury road")
    assert not start_api.same_film("Sinners", "Whiplash")
    assert not start_api.same_film("", "Whiplash")
    assert not start_api.same_film("Up", "Upgrade")


def test_the_route_from_the_phone():
    web, ext, phone = people("st.a")
    d = c.get("/api/wire/start", headers=H(phone)).json()
    assert d["start"] is None and d["extension"] == {"found": True, "label": "Chrome on Windows"}
    d = c.post("/api/wire/start", json={"title": "Sinners", "how": "splice", "service": "Netflix"}, headers=H(phone)).json()
    assert d["start"]["how"] == "splice" and d["film"] is None and not d["start"]["open_asked"]
    # the extension hears of it on its ping, with nothing to open yet
    p = c.post("/api/devices/ping", json={}, headers=H(ext)).json()
    assert p["wire_start"]["title"] == "Sinners" and p["wire_start"]["how"] == "splice" and p["wire_start"]["open"] is False
    assert "wire_start" not in c.post("/api/devices/ping", json={}, headers=H(phone)).json()
    # "Open it in Chrome on Windows"
    assert c.post("/api/wire/start/open", headers=H(phone)).json()["start"]["open_asked"]
    assert c.post("/api/devices/ping", json={}, headers=H(ext)).json()["wire_start"]["open"] is True
    d = c.post("/api/wire/start/seen", json={"opened": True}, headers=H(ext)).json()
    assert d["start"]["opened"] and d["film"] is None
    assert c.post("/api/devices/ping", json={}, headers=H(ext)).json()["wire_start"]["open"] is False
    # another film is playing: said, not guessed
    d = c.post("/api/wire/start/seen", json={"title": "Whiplash", "service": "netflix", "open": True}, headers=H(ext)).json()
    assert d["film"] == {"title": "Whiplash", "service": "netflix", "match": False}
    # the right film; a page that shows no name counts as the film
    d = c.post("/api/wire/start/seen", json={"title": "Sinners (2025)", "service": "netflix", "open": True}, headers=H(ext)).json()
    assert d["film"]["match"] is True
    assert c.post("/api/wire/start/seen", json={"title": "", "service": "netflix", "open": True}, headers=H(ext)).json()["film"]["match"] is True
    # the Watch opens: the record has done its work
    w = c.post("/api/watches", json={"title": "Sinners", "service": "Netflix", "duration_s": 8000, "media_s": 0, "wall_ms": backend.now_ms()}, headers=H(ext))
    assert w.status_code == 200, w.text
    d = c.get("/api/wire/start", headers=H(phone)).json()
    assert d["done"] is True and d["watch"]["title"] == "Sinners"
    assert c.get("/api/wire/start", headers=H(phone)).json()["start"] is None
    assert "wire_start" not in c.post("/api/devices/ping", json={}, headers=H(ext)).json()


def test_cancel_unknown_service_and_scopes():
    web, ext, phone = people("st.b")
    assert c.post("/api/wire/start", json={"title": "Knives Out"}, headers=H(web)).json()["start"]["how"] == "single"
    c.post("/api/wire/start/open", headers=H(web))
    d = c.post("/api/wire/start/seen", json={"cant_open": True}, headers=H(ext)).json()
    assert d["start"]["cant_open"] is True
    assert c.post("/api/devices/ping", json={}, headers=H(ext)).json()["wire_start"]["open"] is False
    assert c.post("/api/wire/start/cancel", headers=H(web)).json() == {"ok": True}
    assert c.get("/api/wire/start", headers=H(web)).json()["start"] is None
    assert c.post("/api/wire/start", json={"title": "x", "how": "party"}, headers=H(web)).status_code == 422
    assert c.get("/api/wire/start").status_code == 401
    # a signed-out extension is not "found"
    c.post("/api/signout", headers=H(ext))
    assert c.get("/api/wire/start", headers=H(web)).json()["extension"]["found"] is False


def test_one_record_a_viewer_and_it_expires(monkeypatch):
    web, ext, phone = people("st.c")
    c.post("/api/wire/start", json={"title": "Sinners"}, headers=H(web))
    c.post("/api/wire/start", json={"title": "Whiplash"}, headers=H(phone))
    assert c.get("/api/wire/start", headers=H(web)).json()["start"]["title"] == "Whiplash"
    real = backend.now_ms
    monkeypatch.setattr(backend, "now_ms", lambda: real() + start_api.TTL_MS + 1000)
    assert c.get("/api/wire/start", headers=H(web)).json()["start"] is None


def test_the_phone_is_checked_before_the_hand_over():
    r = c.post("/api/signup", json={"name": "S", "watcher_name": "st.d", "email": "st.d@x.io", "password": "longenough"})
    web = r.json()["token"]
    c.post("/api/signin", json={"who": "st.d", "password": "longenough", "device": "ext", "label": "Chrome on Windows"})
    d = c.post("/api/wire/start", json={"title": "Sinners"}, headers=H(web)).json()
    assert d["extension"]["found"] and d["phone"] == {"found": False, "online": False, "label": ""}
    c.post("/api/signin", json={"who": "st.d", "password": "longenough", "device": "phone", "label": "Android phone"})
    assert c.get("/api/wire/start", headers=H(web)).json()["phone"] == {"found": True, "online": True, "label": "Android phone"}


def test_a_seated_friend_is_let_in_without_a_code():
    host_web, host_ext, host_phone = people("st.h")
    f_web, f_ext, f_phone = people("st.f")          # took the seat and agreed to share
    g_web, g_ext, g_phone = people("st.g")          # took the seat the old way, without the agreement
    n_web, n_ext, n_phone = people("st.n")          # was asked, never answered
    at = backend.now_ms() + 10 * 60_000
    p = c.post("/api/plans", json={"title": "Sinners", "mode": "splice", "place_kind": "streaming", "place": "Netflix", "at_ms": at,
                                   "tz": "America/New_York", "invite": ["st.f", "st.g", "st.n"]}, headers=H(host_web))
    assert p.status_code == 200, p.text
    pid = p.json()["plan"]["id"]
    assert c.post(f"/api/plans/{pid}/answer", json={"going": True, "consent": True}, headers=H(f_web)).status_code == 200
    assert c.post(f"/api/plans/{pid}/answer", json={"going": True}, headers=H(g_web)).status_code == 200
    # nothing happens before the host's Splice is open
    assert c.post("/api/devices/ping", json={}, headers=H(f_phone)).json()["current_watch"] is None
    # the host presses WIRE up on the booked cassette, the film starts, the film card opens the Splice
    c.post("/api/wire/start", json={"title": "Sinners", "how": "splice", "service": "Netflix", "plan_id": pid}, headers=H(host_web))
    w = c.post("/api/watches", json={"title": "Sinners (2025)", "service": "Netflix", "duration_s": 8000, "media_s": 0, "wall_ms": backend.now_ms()}, headers=H(host_ext)).json()
    wid = w.get("watch_id") or w.get("id") or w["watch"]["id"]
    s = c.post("/api/splices", json={"watch_id": wid}, headers=H(host_ext))
    assert s.status_code == 200, s.text
    assert len(s.json()["members"]) == 1
    # the website alone does not let them in: the phone is what records
    assert c.post("/api/devices/ping", json={}, headers=H(f_ext)).json()["current_watch"] is None
    cw = c.post("/api/devices/ping", json={}, headers=H(f_phone)).json()["current_watch"]
    assert cw and cw["title"] == "Sinners (2025)"
    names = [m["name"] for m in c.get(f"/api/splices/{s.json()['id']}", headers=H(host_phone)).json()["members"]]
    assert len(names) == 2
    # once only, and not the two who never agreed
    c.post("/api/devices/ping", json={}, headers=H(f_phone))
    assert c.post("/api/devices/ping", json={}, headers=H(g_phone)).json()["current_watch"] is None
    assert c.post("/api/devices/ping", json={}, headers=H(n_phone)).json()["current_watch"] is None
    assert len(c.get(f"/api/splices/{s.json()['id']}", headers=H(host_phone)).json()["members"]) == 2
    # a friend who leaves is not pulled back in by the next ping
    assert c.post(f"/api/splices/{s.json()['id']}/leave", headers=H(f_phone)).status_code == 200
    c.post("/api/devices/ping", json={}, headers=H(f_phone))
    assert len(c.get(f"/api/splices/{s.json()['id']}", headers=H(host_phone)).json()["members"]) == 1
