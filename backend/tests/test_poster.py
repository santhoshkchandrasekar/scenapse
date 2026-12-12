"""Poster art for cassette colours (poster_api.py, Dec 12 2026).  Run:  python -m pytest tests"""
import os
import sys
import tempfile

os.environ.setdefault("SCENAPSE_DATA", tempfile.mkdtemp(prefix="scn-pos-"))
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
from fastapi.testclient import TestClient  # noqa: E402
import pytest  # noqa: E402
import app as backend  # noqa: E402
import poster_api  # noqa: E402

c = TestClient(backend.app)
H = lambda t: {"Authorization": "Bearer " + t}  # noqa: E731
GOOD = "https://image.tmdb.org/t/p/w342/abcDEF123_x.jpg"


@pytest.fixture(autouse=True)
def _fresh_limits():
    backend._HITS.clear()


def web(vn):
    r = c.post("/api/signup", json={"name": "Maya Rao", "viewer_name": vn, "email": vn + "@x.io", "password": "longenough"})
    assert r.status_code == 200, r.text
    return r.json()["token"]


def test_poster_is_fetched_once_small_and_kept(monkeypatch):
    asked = []
    monkeypatch.setattr(poster_api, "fetch", lambda url: asked.append(url) or b"\xff\xd8picture")
    t = web("pos_one")
    r = c.get("/api/poster-art", params={"u": GOOD}, headers=H(t))
    assert r.status_code == 200 and r.content == b"\xff\xd8picture" and r.headers["content-type"] == "image/jpeg"
    assert asked == ["https://image.tmdb.org/t/p/w92/abcDEF123_x.jpg"]          # the small size, whatever was asked
    assert c.get("/api/poster-art", params={"u": GOOD}, headers=H(t)).status_code == 200
    assert len(asked) == 1                                                       # kept: not fetched again


def test_only_tmdb_posters_and_only_signed_in(monkeypatch):
    monkeypatch.setattr(poster_api, "fetch", lambda url: pytest.fail("must not fetch " + url))
    t = web("pos_two")
    for bad in ["http://image.tmdb.org/t/p/w92/a1b2c3.jpg", "https://image.tmdb.org.evil.io/t/p/w92/a1b2c3.jpg",
                "https://image.tmdb.org/t/p/w92/../../etc/passwd", "https://example.com/t/p/w92/a1b2c3.jpg",
                "https://image.tmdb.org/t/p/w92/a1b2c3.jpg?x=1", "file:///etc/passwd", ""]:
        assert c.get("/api/poster-art", params={"u": bad}, headers=H(t)).status_code == 422, bad
    assert c.get("/api/poster-art", params={"u": GOOD}).status_code == 401


def test_a_failed_fetch_is_a_502_and_nothing_is_kept(monkeypatch):
    def boom(url):
        raise OSError("no network")
    monkeypatch.setattr(poster_api, "fetch", boom)
    t = web("pos_three")
    u = "https://image.tmdb.org/t/p/w342/zzzz9999.png"
    assert c.get("/api/poster-art", params={"u": u}, headers=H(t)).status_code == 502
    monkeypatch.setattr(poster_api, "fetch", lambda url: b"\x89PNGok")
    assert c.get("/api/poster-art", params={"u": u}, headers=H(t)).content == b"\x89PNGok"
