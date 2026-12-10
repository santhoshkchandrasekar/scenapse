"""Clean page addresses: /room, /house, /cassette, /tests, /signin, /signup, and the old .html addresses forwarding."""
import importlib
import os
import sys
import tempfile
from pathlib import Path

from fastapi.testclient import TestClient

HERE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE))

PAGES = ("room", "house", "cassette", "tests")


def make():
    site = Path(tempfile.mkdtemp(prefix="site-"))
    (site / "index.html").write_text("<!doctype html><title>Scenapse</title><p>landing</p>", encoding="utf-8")
    for n in PAGES:
        (site / (n + ".html")).write_text("<!doctype html><title>" + n + "</title><p>page " + n + "</p>", encoding="utf-8")
    (site / "shared").mkdir()
    (site / "shared" / "kit.js").write_text("/* kit */", encoding="utf-8")
    os.environ["SCENAPSE_DATA"] = tempfile.mkdtemp(prefix="pages-")
    os.environ["SCENAPSE_LANDING"] = str(site)
    for m in list(sys.modules):
        if m == "app" or m.endswith("_api"):
            sys.modules.pop(m, None)
    return TestClient(importlib.import_module("app").app, follow_redirects=False)


def test_clean_addresses_serve_the_pages():
    c = make()
    for n in PAGES:
        r = c.get("/" + n)
        assert r.status_code == 200 and "page " + n in r.text
        assert r.headers["content-type"].startswith("text/html")
        assert c.head("/" + n).status_code == 200


def test_old_addresses_forward_and_keep_the_query():
    c = make()
    for n in PAGES:
        r = c.get("/" + n + ".html")
        assert r.status_code == 301 and r.headers["location"] == "/" + n
    assert c.get("/room.html?peek=1").headers["location"] == "/room?peek=1"
    r = c.get("/index.html")
    assert r.status_code == 301 and r.headers["location"] == "/"


def test_signin_and_signup_are_the_landing():
    c = make()
    for n in ("signin", "signup"):
        r = c.get("/" + n)
        assert r.status_code == 200 and "landing" in r.text


def test_other_files_are_served_as_before():
    c = make()
    assert c.get("/shared/kit.js").status_code == 200
    assert c.get("/nothing-here").status_code == 404
