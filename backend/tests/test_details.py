"""Edit details on a cassette (details_api.py, Dec 24 2026).  Run:  python -m pytest tests"""
import os
import sys
import tempfile

os.environ.setdefault("SCENAPSE_DATA", tempfile.mkdtemp(prefix="scn-det-"))
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
from fastapi.testclient import TestClient  # noqa: E402
import pytest  # noqa: E402
import app as backend  # noqa: E402

c = TestClient(backend.app)
H = lambda t: {"Authorization": "Bearer " + t}  # noqa: E731


@pytest.fixture(autouse=True)
def _fresh_limits():
    backend._HITS.clear()


def person(vn):
    r = c.post("/api/signup", json={"name": "Maya Rao", "viewer_name": vn, "email": vn + "@x.io", "password": "longenough"})
    assert r.status_code == 200, r.text
    web = r.json()["token"]
    ext = c.post("/api/signin", json={"who": vn, "password": "longenough", "device": "ext"}).json()["token"]
    return web, ext


def watched(ext, title, end=True):
    w = c.post("/api/watches", json={"title": title, "media_s": 0, "service": "Netflix"}, headers=H(ext)).json()
    if end:
        assert c.post(f"/api/watches/{w['id']}/events", json={"kind": "end", "media_s": 600}, headers=H(ext)).status_code == 200
    return w["id"]


def one(tok, wid):
    return [w for w in c.get("/api/watches", headers=H(tok)).json() if w["id"] == wid][0]


def test_details_are_kept_beside_the_recording_and_shown_with_it():
    web, ext = person("det_one")
    wid = watched(ext, "Sintel")
    before = one(web, wid)
    assert "details" not in before
    day = before["started_ms"] - 3 * 86400000
    r = c.put(f"/api/watches/{wid}/details", headers=H(web),
              json={"shown_ms": day, "mode": "theatre", "place": "  Coolidge\tCorner  ", "company": ["Asha", "asha", " Ravi ", ""]})
    assert r.status_code == 200, r.text
    w = one(web, wid)
    assert w["details"] == {"shown_ms": day, "mode": "theatre", "place": "Coolidge Corner", "company": ["Asha", "Ravi"]}
    # the recording itself is untouched: the Reel is lined up against it
    assert (w["started_ms"], w["mode"], w["service"]) == (before["started_ms"], before["mode"], before["service"])
    # the same facts as the recording are not kept
    r = c.put(f"/api/watches/{wid}/details", headers=H(web), json={"shown_ms": before["started_ms"], "mode": "streaming", "place": "Netflix", "company": []})
    assert r.status_code == 200 and "details" not in one(web, wid)
    c.put(f"/api/watches/{wid}/details", headers=H(web), json={"company": ["Asha"]})
    assert one(web, wid)["details"] == {"company": ["Asha"]}
    assert c.delete(f"/api/watches/{wid}/details", headers=H(web)).status_code == 200
    assert "details" not in one(web, wid)


def test_only_my_own_ended_watch_from_the_website_and_a_real_date():
    web_a, ext_a = person("det_a")
    web_b, _ = person("det_b")
    wid = watched(ext_a, "Sinners")
    body = {"place": "Home"}
    assert c.put(f"/api/watches/{wid}/details", headers=H(web_b), json=body).status_code == 404
    assert c.put(f"/api/watches/{wid}/details", headers=H(ext_a), json=body).status_code == 403
    assert c.put(f"/api/watches/{wid}/details", json=body).status_code == 401
    assert c.put(f"/api/watches/{wid}/details", headers=H(web_a), json={"shown_ms": 5}).status_code == 422
    assert c.put(f"/api/watches/{wid}/details", headers=H(web_a), json={"shown_ms": backend.now_ms() + 5 * 86400000}).status_code == 422
    assert c.put(f"/api/watches/{wid}/details", headers=H(web_a), json={"mode": "boat"}).status_code == 422
    assert c.put(f"/api/watches/{wid}/details", headers=H(web_a), json={"place": "x" * 61}).status_code == 422
    live = watched(ext_a, "Still Playing", end=False)
    assert c.put(f"/api/watches/{live}/details", headers=H(web_a), json=body).status_code == 409


def test_details_go_with_the_watch():
    web, ext = person("det_gone")
    wid = watched(ext, "Whiplash")
    c.put(f"/api/watches/{wid}/details", headers=H(web), json={"place": "Home", "company": ["Asha"]})
    assert c.delete(f"/api/watches/{wid}", headers=H(web)).status_code == 200
    with backend.db() as con:
        assert con.execute("select count(*) from watch_details where watch_id=?", (wid,)).fetchone()[0] == 0
