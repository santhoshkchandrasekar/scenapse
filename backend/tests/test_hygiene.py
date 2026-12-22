"""Dec 22 2026 audit follow-ups: what a deleted account leaves behind, a deleted ViewerName's rest, closed builder pages,
cheap open routes, robots.txt, frames, and a sign-in that does not say which names exist."""
import os
import sys
import tempfile

os.environ.setdefault("SCENAPSE_DATA", tempfile.mkdtemp(prefix="scn-hyg-"))
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
from fastapi.testclient import TestClient  # noqa: E402
import pytest  # noqa: E402
import app as backend  # noqa: E402

c = TestClient(backend.app)
H = lambda t: {"Authorization": "Bearer " + t}  # noqa: E731
PW = "longenough"


@pytest.fixture(autouse=True)
def _fresh():
    backend._HITS.clear()


def person(vn, email=None, device="web"):
    r = c.post("/api/signup", json={"name": vn.title(), "viewer_name": vn, "email": email or vn + "@hyg.io", "password": PW})
    assert r.status_code == 200, r.text
    tok = r.json()["token"]
    if device != "web":
        tok = c.post("/api/signin", json={"who": vn, "password": PW, "device": device}).json()["token"]
    return tok, r.json()["viewer"]["id"]


def delete(tok):
    r = c.post("/api/me/delete", json={"password": PW, "confirm": "DELETE"}, headers=H(tok))
    assert r.status_code == 200, r.text


def test_a_friend_who_deletes_leaves_no_name_in_the_hosts_feed():
    host_web, hid = person("hyg_host")
    ext = c.post("/api/signin", json={"who": "hyg_host", "password": PW, "device": "ext"}).json()["token"]
    hp = c.post("/api/signin", json={"who": "hyg_host", "password": PW, "device": "phone"}).json()["token"]
    w = c.post("/api/watches", json={"title": "Sinners", "media_s": 0}, headers=H(ext)).json()
    sp = c.post("/api/splices", json={"watch_id": w["id"]}, headers=H(hp)).json()
    fweb, fid = person("hyg_friend")
    fp = c.post("/api/signin", json={"who": "hyg_friend", "password": PW, "device": "phone"}).json()["token"]
    assert c.post("/api/splices/join", json={"code": sp["code"], "consent": True}, headers=H(fp)).status_code == 200
    with backend.db() as con:
        assert con.execute("select count(*) from outbox where viewer_id=? and slot='splice.members'", (hid,)).fetchone()[0] == 1
    delete(fweb)
    with backend.db() as con:
        assert con.execute("select count(*) from outbox where viewer_id=? and slot='splice.members'", (hid,)).fetchone()[0] == 0
        assert not [r for r in con.execute("select data from outbox") if r[0] and "Hyg_Friend" in r[0]]


def test_a_deleted_viewer_name_rests_but_its_owner_may_return():
    tok, _ = person("hyg_gone", "gone@hyg.io")
    delete(tok)
    r = c.post("/api/signup", json={"name": "Other", "viewer_name": "HYG_GONE", "email": "other@hyg.io", "password": PW})
    assert r.status_code == 409 and "taken" in r.text
    t2, _ = person("hyg_renamer")
    assert c.post("/api/me/viewer-name", json={"viewer_name": "hyg_gone"}, headers=H(t2)).status_code == 409
    assert c.post("/api/me/profile", json={"viewer_name": "hyg_gone"}, headers=H(t2)).status_code == 409
    back = c.post("/api/signup", json={"name": "Gone", "viewer_name": "hyg_gone", "email": "Gone@hyg.io", "password": PW})
    assert back.status_code == 200, back.text
    with backend.db() as con:                           # only marks are kept, never the name or the email
        rows = [tuple(r) for r in con.execute("select * from held_names")]
    assert rows and not [x for r in rows for x in r if isinstance(x, str) and ("gone" in x.lower() or "@" in x)]


def test_the_rest_ends(monkeypatch):
    tok, _ = person("hyg_later", "later@hyg.io")
    delete(tok)
    real = backend.now_ms
    monkeypatch.setattr(backend, "now_ms", lambda: real() + backend.NAME_HOLD_MS + 1000)
    assert c.post("/api/signup", json={"name": "New", "viewer_name": "hyg_later", "email": "new@hyg.io", "password": PW}).status_code == 200


def test_builder_pages_are_closed_and_robots_is_there():
    for p in ("/docs", "/redoc", "/openapi.json"):
        assert c.get(p).status_code == 404, p
    assert backend.app.openapi()["paths"]              # the contract check still reads it in process
    r = c.get("/robots.txt")
    assert r.status_code == 200 and "Disallow: /api/" in r.text and r.headers["content-type"].startswith("text/plain")


def test_pages_cannot_be_framed_by_another_site():
    r = c.get("/api/health")
    assert r.headers["x-frame-options"] == "SAMEORIGIN" and "frame-ancestors 'self'" in r.headers["content-security-policy"]
    assert c.get("/privacy").headers["x-frame-options"] == "SAMEORIGIN"


def test_qr_pictures_are_kept_and_new_ones_are_limited():
    first = c.get("/api/qr.svg", params={"d": "https://example.org/join/ABCD"})
    assert first.status_code == 200 and first.text.lstrip().startswith("<?xml") or "<svg" in first.text
    for _ in range(80):                                 # the same code again never counts
        assert c.get("/api/qr.svg", params={"d": "https://example.org/join/ABCD"}).status_code == 200
    codes = [c.get("/api/qr.svg", params={"d": "new-%d" % i}).status_code for i in range(62)]
    assert codes[:59] == [200] * 59 and codes[-1] == 429


def test_the_extension_zip_is_built_once(tmp_path, monkeypatch):
    (tmp_path / "manifest.json").write_text("{}")
    monkeypatch.setattr(backend, "EXT_DIR", tmp_path)
    backend._EXT_ZIP.clear()
    a = c.get("/download/extension.zip")
    assert a.status_code == 200 and backend._EXT_ZIP["bytes"] == a.content
    kept = backend._EXT_ZIP["bytes"]
    assert c.get("/download/extension.zip").content is not None and backend._EXT_ZIP["bytes"] is kept
    (tmp_path / "background.js").write_text("// new")
    c.get("/download/extension.zip")
    assert backend._EXT_ZIP["bytes"] is not kept        # a changed folder is zipped again


def test_sign_in_checks_a_password_even_for_a_name_nobody_has(monkeypatch):
    seen = []
    real = backend.check_pw
    monkeypatch.setattr(backend, "check_pw", lambda pw, stored: seen.append(stored) or real(pw, stored))
    assert c.post("/api/signin", json={"who": "hyg_nobody_at_all", "password": "whatever1"}).status_code == 401
    assert seen == [backend._NO_ONE]
