"""The streaming list follows the account (sites_api.py, EXT-20, BE-21).
Run:  python -m pytest tests"""
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
import importlib  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
import pytest  # noqa: E402

c = backend = None


@pytest.fixture(scope="module", autouse=True)
def _server():
    global c, backend
    os.environ["SCENAPSE_DATA"] = tempfile.mkdtemp(prefix="scn-sites-")
    for m in list(sys.modules):
        if m in ("app", "film_finder") or m.endswith("_api") or m.startswith("ai_"):
            sys.modules.pop(m, None)
    backend = importlib.import_module("app")
    c = TestClient(backend.app)
    yield


H = lambda t: {"Authorization": "Bearer " + t}  # noqa: E731


@pytest.fixture(autouse=True)
def _fresh():
    backend._HITS.clear()


def signup(vn):
    r = c.post("/api/signup", json={"name": "Maya Rao", "viewer_name": vn, "email": vn + "@x.io", "password": "longenough"})
    assert r.status_code == 200, r.text
    return r.json()["token"]


def device(vn, kind):
    r = c.post("/api/signin", json={"who": vn, "password": "longenough", "device": kind, "label": kind})
    assert r.status_code == 200, r.text
    return r.json()["token"]


PAGE = {"name": "example.com", "matches": ["*://example.com/*", "*://www.example.com/*"], "scripts": ["*://example.com/film/9*"],
        "page": {"host": "example.com", "path": "/film/9", "q": [], "hash": "#/x"}}
WHOLE = {"name": "cinema.example", "matches": ["*://*.cinema.example/*"]}


def test_two_browsers_share_one_list():
    signup("list.a")
    a, b = device("list.a", "ext"), device("list.a", "ext")
    assert c.get("/api/me/sites", headers=H(a)).json() == {"on": [], "custom": [], "min_minutes": None, "rev": 0, "updated_ms": None}
    r = c.post("/api/me/sites", headers=H(a), json={"set": [{"id": "netflix", "on": True}, {"id": "p-abc", "on": True, "custom": PAGE}]})
    assert r.status_code == 200, r.text
    got = c.get("/api/me/sites", headers=H(b)).json()                    # the other browser reads the same list
    assert got["on"] == ["netflix", "p-abc"] and got["rev"] == 1
    assert got["custom"] == [dict(PAGE, id="p-abc")]
    # the other browser adds one: neither undoes the other
    r = c.post("/api/me/sites", headers=H(b), json={"set": [{"id": "c-cinema.example", "on": True, "custom": WHOLE}], "min_minutes": 20}).json()
    assert r["on"] == ["netflix", "p-abc", "c-cinema.example"] and r["rev"] == 2 and r["min_minutes"] == 20
    # switched off in one, gone for both, with what it held
    r = c.post("/api/me/sites", headers=H(a), json={"set": [{"id": "p-abc", "on": False}]}).json()
    assert r["on"] == ["netflix", "c-cinema.example"] and [x["id"] for x in r["custom"]] == ["c-cinema.example"] and r["min_minutes"] == 20


def test_a_player_host_allowed_later_is_kept():
    signup("list.f")
    a = device("list.f", "ext")
    c.post("/api/me/sites", headers=H(a), json={"set": [{"id": "p-1", "on": True, "custom": dict(PAGE, frames=["*://*.vidhost.net/*"])}]})
    r = c.post("/api/me/sites", headers=H(a), json={"set": [{"id": "p-1", "on": True, "custom": PAGE}]}).json()
    assert r["custom"][0]["frames"] == ["*://*.vidhost.net/*"]


def test_a_show_keeps_its_flag():
    signup("list.p")
    a = device("list.p", "ext")
    show = {"name": "tv.example", "matches": ["*://tv.example/*"], "scripts": ["*://tv.example/show/dark*"],
            "page": {"host": "tv.example", "path": "/show/dark", "q": [["v", "1"]], "hash": "#/x", "prefix": True}}
    r = c.post("/api/me/sites", headers=H(a), json={"set": [{"id": "p-show", "on": True, "custom": show}]}).json()
    assert r["custom"][0]["page"] == {"host": "tv.example", "path": "/show/dark", "q": [], "prefix": True}
    root = dict(show, page={"host": "tv.example", "path": "/", "q": [], "prefix": True})
    r = c.post("/api/me/sites", headers=H(a), json={"set": [{"id": "p-root", "on": True, "custom": root}]}).json()
    assert "prefix" not in r["custom"][1]["page"]                        # never "every page of the site" by this door


def test_only_the_extensions_own_shape_is_kept():
    signup("list.s")
    a = device("list.s", "ext")
    bad = [{"name": "x", "matches": ["<all_urls>"]}, {"name": "x", "matches": ["https://example.com/*"]}, {"name": "", "matches": ["*://example.com/*"]},
           {"name": "x", "matches": ["*://*/*"]}, {"name": "x", "matches": []}, "nope", None]
    for cu in bad:
        r = c.post("/api/me/sites", headers=H(a), json={"set": [{"id": "c-x", "on": True, "custom": cu}]})
        assert r.status_code == 422, (cu, r.text)
    assert c.post("/api/me/sites", headers=H(a), json={"set": [{"id": "c x<script>", "on": True, "custom": WHOLE}]}).status_code == 422
    r = c.post("/api/me/sites", headers=H(a), json={"set": [{"id": "c-ok", "on": True, "custom": dict(WHOLE, extra="<b>", matches=WHOLE["matches"] + ["javascript:1", 7])}]}).json()
    assert r["custom"] == [dict(WHOLE, id="c-ok")]                       # unknown keys and odd patterns dropped
    assert c.post("/api/me/sites", headers=H(a), json={"set": [], "min_minutes": 0}).status_code == 422
    many = [{"id": "c-%d.example" % i, "on": True, "custom": {"name": "n", "matches": ["*://*.s%d.example/*" % i]}} for i in range(80)]
    assert c.post("/api/me/sites", headers=H(a), json={"set": many}).status_code == 422       # 81 with c-ok


def test_who_may_read_it():
    web = signup("list.w")
    ext, phone = device("list.w", "ext"), device("list.w", "phone")
    c.post("/api/me/sites", headers=H(ext), json={"set": [{"id": "netflix", "on": True}]})
    assert c.get("/api/me/sites", headers=H(web)).json()["on"] == ["netflix"]      # the website sign-in may do everything
    assert c.get("/api/me/sites", headers=H(phone)).status_code == 403
    assert c.get("/api/me/sites").status_code == 401
    other = device_of_new("list.o")
    assert c.get("/api/me/sites", headers=H(other)).json()["on"] == []             # another viewer's list is their own


def device_of_new(vn):
    signup(vn)
    return device(vn, "ext")


def test_export_and_delete_take_it():
    web = signup("list.d")
    ext = device("list.d", "ext")
    c.post("/api/me/sites", headers=H(ext), json={"set": [{"id": "c-cinema.example", "on": True, "custom": WHOLE}]})
    with backend.db() as con:
        vid = con.execute("select id from viewers where watcher_name='list.d'").fetchone()["id"]
        assert con.execute("select count(*) n from ext_sites where viewer_id=?", (vid,)).fetchone()["n"] == 1
    import account_api
    import zipfile
    path = os.path.join(os.environ["SCENAPSE_DATA"], "x.zip")
    account_api.build_export(vid, path)
    names = zipfile.ZipFile(path).namelist()
    blob = b"".join(zipfile.ZipFile(path).read(n) for n in names)
    assert b"cinema.example" in blob
    r = c.post("/api/me/delete", headers=H(web), json={"password": "longenough", "confirm": "DELETE"})
    assert r.status_code == 200, r.text
    with backend.db() as con:
        assert con.execute("select count(*) n from ext_sites where viewer_id=?", (vid,)).fetchone()["n"] == 0
