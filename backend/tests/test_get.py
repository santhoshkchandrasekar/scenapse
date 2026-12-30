"""Download pages (/get) and APK downloads."""
import importlib
import os
import sys
import tempfile
from pathlib import Path

from fastapi.testclient import TestClient

HERE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE))


def make(downloads=None, env=None):
    os.environ["SCENAPSE_DATA"] = tempfile.mkdtemp(prefix="get-")
    os.environ["SCENAPSE_DOWNLOADS"] = str(downloads or tempfile.mkdtemp(prefix="dl-"))
    for k in ("SCENAPSE_STORE_EXTENSION", "SCENAPSE_STORE_ANDROID", "SCENAPSE_STORE_IOS"):
        os.environ.pop(k, None)
    os.environ.update(env or {})
    for m in ("get_api", "splice_api", "extension_api", "app"):
        sys.modules.pop(m, None)
    return TestClient(importlib.import_module("app").app, follow_redirects=False)


def test_desktop_sees_everything():
    r = make().get("/get", headers={"user-agent": "Mozilla/5.0 (Windows NT 10.0)"})
    assert r.status_code == 200
    assert 'id="extension"' in r.text and 'id="android"' in r.text and 'id="ios"' in r.text
    assert "/download/extension.zip" in r.text


def test_phones_go_to_their_own_page():
    c = make()
    assert c.get("/get", headers={"user-agent": "Mozilla/5.0 (Linux; Android 16; Pixel)"}).headers["location"] == "/get/android"
    assert c.get("/get", headers={"user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0)"}).headers["location"] == "/get/ios"


def test_android_says_soon_without_a_file_and_never_links_a_missing_apk():
    c = make()
    r = c.get("/get/android")
    assert "Coming soon" in r.text and "/download/scenapse.apk" not in r.text
    assert c.get("/download/scenapse.apk").status_code == 404


def test_android_serves_the_apk_when_present():
    d = Path(tempfile.mkdtemp(prefix="dl-"))
    (d / "scenapse.apk").write_bytes(b"PK" + b"0" * 2_000_000)
    c = make(d)
    r = c.get("/get/android")
    assert "/download/scenapse.apk" in r.text and "Watch app" not in r.text
    f = c.get("/download/scenapse.apk")
    assert f.status_code == 200 and f.headers["content-type"] == "application/vnd.android.package-archive"
    assert "Scenapse.apk" in f.headers["content-disposition"]
    assert c.head("/download/scenapse.apk").status_code == 200      # link checkers and curl -I ask this way
    (d / "scenapse-watch.apk").write_bytes(b"PK" + b"0" * 1_500_000)
    assert "/download/scenapse-watch.apk" in c.get("/get/android").text


def test_only_known_files_and_pages():
    d = Path(tempfile.mkdtemp(prefix="dl-"))
    (d / "notes.txt").write_text("private")
    c = make(d)
    assert c.get("/download/notes.txt").status_code == 404
    assert c.get("/download/..%2Fapp.py").status_code == 404
    assert c.get("/get/windows").status_code == 404


def test_iphone_is_honest():
    r = make().get("/get/ios")
    assert "App coming soon" in r.text and "Add to Home Screen" in r.text and 'href="/record"' in r.text
    assert "except recording" not in r.text          # the old line contradicted the steps


def test_a_store_link_takes_over_the_same_address():
    c = make(env={"SCENAPSE_STORE_EXTENSION": "https://chromewebstore.google.com/detail/scenapse/abc",
                  "SCENAPSE_STORE_IOS": "javascript:alert(1)"})
    assert c.get("/get/extension").headers["location"].startswith("https://chromewebstore.google.com/")
    assert c.get("/get/ios").status_code == 200  # anything that is not an https link is ignored


def test_extension_zip_still_downloads():
    ext = HERE.parent / "extension"
    if not ext.exists():
        ext = HERE.parent / "Extension"
    os.environ["SCENAPSE_EXTENSION"] = str(ext)
    r = make().get("/download/extension.zip")
    assert r.status_code == 200 and r.content[:2] == b"PK"


def test_app_latest_is_empty_without_a_file():
    r = make().get("/api/app/latest")
    assert r.status_code == 200 and r.json() == {}
    assert "max-age=300" in r.headers["cache-control"]


def test_app_latest_passes_on_android_and_ios_only():
    d = Path(tempfile.mkdtemp(prefix="dl-"))
    (d / "latest.json").write_text('{"android": {"version_code": 2026121006, "version_name": "2026.12.10", "url": "/download/scenapse.apk"},'
                                   ' "ios": {"build": 2026121006, "version": "2026.12.10", "url": "/get/ios"}, "other": {"x": 1}}')
    j = make(downloads=d).get("/api/app/latest").json()
    assert set(j) == {"android", "ios"} and j["android"]["version_code"] == 2026121006 and j["ios"]["url"] == "/get/ios"


def test_app_latest_survives_a_broken_file():
    d = Path(tempfile.mkdtemp(prefix="dl-"))
    (d / "latest.json").write_text("{not json")
    r = make(downloads=d).get("/api/app/latest")
    assert r.status_code == 200 and r.json() == {}


def test_extension_steps_cover_every_browser_it_runs_in():
    r = make().get("/get/extension")
    for name, adr in (("Chrome", "chrome://extensions"), ("Edge", "edge://extensions"),
                      ("Brave", "brave://extensions"), ("Arc", "arc://extensions")):
        assert f">{name}</button>" in r.text and adr in r.text
    assert r.text.count("<li>") + r.text.count("<li ") == 4      # the page's own line says four steps
    connect = (HERE / "pages" / "connect.html").read_text(encoding="utf-8")
    assert "chrome://" not in connect and 'href="/get/extension"' in connect   # one place holds the steps
    assert "/img/get/wire-start.webm" in r.text and "wire-start" not in make().get("/get/android").text   # the moving picture is the extension's own
    assert (HERE.parent / "web" / "img" / "get" / "wire-start.webm").is_file()
