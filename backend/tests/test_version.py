"""One version line (docs/VERSIONS.md): GET /api/version, and problem reports that carry the line."""
import importlib
import json
import os
import sys
import tempfile
from pathlib import Path

from fastapi.testclient import TestClient

HERE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE))
MODS = ("version_api", "guard_api", "ai_api", "ai_store", "ai_runner", "ai_adapter", "get_api", "splice_api", "extension_api", "app")


def make(seq=137, ext="0.3.19", stamped=None):
    os.environ["SCENAPSE_DATA"] = tempfile.mkdtemp(prefix="ver-")
    site = Path(tempfile.mkdtemp(prefix="site-"))
    (site / "index.html").write_text(f'<!doctype html><meta name="scenapse-build" content="V3 seq {seq}"><title>S</title>', encoding="utf-8")
    if stamped:
        (site / "version.json").write_text(json.dumps(stamped), encoding="utf-8")
    (site / "room.html").write_text("<!doctype html><title>Room</title>", encoding="utf-8")
    (site / "shared").mkdir()
    (site / "shared" / "guard.js").write_text("/* guard */", encoding="utf-8")
    (site / "img").mkdir()
    (site / "img" / "x.png").write_bytes(b"\x89PNG\r\n\x1a\n")
    ex = Path(tempfile.mkdtemp(prefix="ext-"))
    (ex / "manifest.json").write_text(json.dumps({"manifest_version": 3, "version": ext}), encoding="utf-8")
    os.environ["SCENAPSE_LANDING"], os.environ["SCENAPSE_EXTENSION"] = str(site), str(ex)
    os.environ["SCENAPSE_COMMIT"] = "abcdef1234"
    for m in MODS:
        sys.modules.pop(m, None)
    mod = importlib.import_module("app")
    return TestClient(mod.app, raise_server_exceptions=False), mod


def test_version_reads_what_is_served():
    c, _ = make()
    r = c.get("/api/version")
    assert r.status_code == 200
    v = r.json()
    product = (HERE.parent / "VERSION").read_text().strip()
    assert v["product"] == product and v["site"] == 137 and v["ext"] == "0.3.19" and v["commit"] == "abcdef1"
    assert v["line"] == f"Scenapse {product} · site 137"
    assert v["ai"] and len(v["ai"]) == 8
    assert "max-age=60" in r.headers["cache-control"]


def test_fourth_part_of_ext_version_is_dropped():
    c, _ = make(ext="0.3.19.57")
    assert c.get("/api/version").json()["ext"] == "0.3.19"


def test_problem_reports_keep_the_version_line():
    c, mod = make()
    os.environ["SCENAPSE_OPS_TOKEN"] = "ops"
    line = "Scenapse 1.0 · site 137 · app 1.0.142"
    for v in (line, line, "Scenapse 1.0 · site 138 · app 1.0.143"):
        c.post("/api/problems", content=json.dumps([{"kind": "script", "surface": "android", "page": "room.html",
                                                    "message": "boom", "version": v}]))
    with mod.db() as con:
        rows = con.execute("select version, count from problems order by id").fetchall()
    assert [(r[0], r[1]) for r in rows] == [(line, 2), ("Scenapse 1.0 · site 138 · app 1.0.143", 1)]
    os.environ.pop("SCENAPSE_OPS_TOKEN", None)


def test_old_problems_table_gains_the_column():
    c, mod = make()
    with mod.db() as con:
        con.execute("drop table problems")
        con.execute("create table problems(id integer primary key, fingerprint text not null unique, kind text not null, "
                    "surface text not null, page text not null default '', message text not null default '', "
                    "detail text not null default '', bundle text not null default '', agent text not null default '', "
                    "count integer not null default 1, first_ms integer not null, last_ms integer not null)")
    import guard_api
    guard_api.register(type("A", (), {"middleware": lambda *a, **k: (lambda f: f), "post": lambda *a, **k: (lambda f: f),
                                       "get": lambda *a, **k: (lambda f: f), "head": lambda *a, **k: (lambda f: f)})())
    with mod.db() as con:
        assert "version" in {r[1] for r in con.execute("pragma table_info(problems)")}


def viewer(c, name):
    """An extension sign-in and two phone sign-ins for one viewer."""
    c.post("/api/signup", json={"name": "V", "viewer_name": name, "email": name + "@example.com", "password": "longenough1"})
    tok = lambda d: {"Authorization": "Bearer " + c.post("/api/signin", json={"who": name, "password": "longenough1", "device": d}).json()["token"]}
    return tok("ext"), tok("phone"), tok("phone")


def test_pings_keep_which_builds_recorded_each_watch():
    c, mod = make()
    ext, phone, web_rec = viewer(c, "verpings")
    w = c.post("/api/watches", json={"title": "Sintel", "url": "https://example.com/v", "service": "example"}, headers=ext).json()
    wid = w.get("id") or w["watch"]["id"]
    ping = lambda h, **b: c.post("/api/devices/ping", json=b, headers=h)
    assert ping(ext, recording=True, watch_id=wid, version="ext 0.3.20").status_code == 200
    for _ in range(2):
        assert ping(phone, recording=True, watch_id=wid, streams=["phone", "watch"], version="app 1.0 (2026121306)",
                    watch_version="watch 1.0 (2026121306)").status_code == 200
    assert c.post("/api/devices/ping", headers=phone).status_code == 200      # older apps: an empty ping still works
    ping(web_rec, recording=True, watch_id=wid, version="web recorder")       # the server's own page: the server's build
    other_ext, other_phone, _ = viewer(c, "someoneelse")
    ping(other_phone, recording=True, watch_id=wid, version="app 0.9 (1)")    # not their Watch: kept for the device only
    with mod.db() as con:
        rows = sorted(tuple(r) for r in con.execute("select device, version from watch_versions where watch_id=?", (wid,)))
        fleet = sorted(tuple(r) for r in con.execute("select device, version from device_versions"))
    assert rows == [("ext", "ext 0.3.20"), ("phone", "app 1.0 (2026121306)"),
                    ("phone", "web recorder · Scenapse " + (HERE.parent / "VERSION").read_text().strip() + " · site 137 abcdef1"),
                    ("watch", "watch 1.0 (2026121306)")]
    assert ("phone", "app 0.9 (1)") in fleet and len(fleet) == 5


def test_ops_versions_needs_the_ops_token_and_counts_each_device_once():
    c, mod = make()
    os.environ.pop("SCENAPSE_OPS_TOKEN", None)
    assert c.get("/api/ops/versions").status_code == 404                   # no ops token on this server: the route is hidden
    os.environ["SCENAPSE_OPS_TOKEN"] = "ops-v"
    try:
        assert c.get("/api/ops/versions").status_code == 401
        assert c.get("/api/ops/versions", headers={"Authorization": "Bearer nope"}).status_code == 401
        ext, phone, _ = viewer(c, "fleet")
        c.post("/api/devices/ping", json={"version": "app 1.0 (2026121306)"}, headers=phone)
        with mod.db() as con:                                               # an hour later the phone has the new app
            con.execute("update device_versions set last_ms=last_ms-3600000")
            con.execute("update device_status set updated_ms=updated_ms-3600000")
        c.post("/api/devices/ping", json={"version": "app 1.0 (2026121407)"}, headers=phone)
        c.post("/api/devices/ping", json={"version": "ext 0.3.20"}, headers=ext)
        r = c.get("/api/ops/versions", headers={"Authorization": "Bearer ops-v"})
        assert r.status_code == 200 and r.headers["cache-control"] == "no-store"
        d = r.json()
        assert d["server"]["commit"] == "abcdef1"
        assert [x["version"] for x in d["devices"]["phone"]] == ["app 1.0 (2026121407)"] and d["devices"]["phone"][0]["sign_ins"] == 1
        assert d["devices"]["ext"][0]["version"] == "ext 0.3.20"
    finally:
        os.environ.pop("SCENAPSE_OPS_TOKEN", None)


def test_a_version_too_long_or_odd_is_refused_or_cleaned():
    c, mod = make()
    ext, phone, _ = viewer(c, "oddver")
    assert c.post("/api/devices/ping", json={"version": "x" * 81}, headers=phone).status_code == 422
    c.post("/api/devices/ping", json={"version": "app <b>1.0</b>"}, headers=phone)
    with mod.db() as con:
        assert [r[0] for r in con.execute("select version from device_versions")] == ["app b1.0b"]


def test_pages_and_scripts_are_checked_for_a_newer_copy_on_every_visit():
    c, _ = make()
    for path in ("/room", "/shared/guard.js"):
        r = c.get(path)
        assert r.status_code == 200 and r.headers.get("cache-control") == "no-cache", path
    assert c.get("/").headers["cache-control"] == "no-store"                  # pages that already say something keep it
    assert c.get("/api/version").headers["cache-control"] == "public, max-age=60"
    assert "cache-control" not in c.get("/img/x.png").headers                 # pictures may be cached as before
    r = c.get("/shared/guard.js", headers={"If-None-Match": c.get("/shared/guard.js").headers["etag"]})
    assert r.status_code == 304                                               # the check is cheap when nothing changed


def test_deep_health_says_which_build_answers():
    c, _ = make()
    k = c.get("/api/health/deep").json()["checks"]
    assert k["version"]["commit"] == "abcdef1" and k["version"]["ext"] == "0.3.19" and k["version"]["line"].endswith("site 137")


def test_ledger_times_are_us_eastern_whatever_offset_the_commit_carries():
    import importlib.util
    import sys
    from datetime import datetime, timedelta, timezone
    spec = importlib.util.spec_from_file_location("versions_tool", Path(__file__).resolve().parents[2] / "tools" / "versions.py")
    vt = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(vt)
    assert vt.eastern("2026-12-07T20:35:29+00:00") == "2026-12-07 15:35"      # a cloud commit
    assert vt.eastern("2026-12-07T15:49:26-05:00") == "2026-12-07 15:49"      # a laptop commit
    assert vt.eastern("2026-07-04T16:00:00Z") == "2026-07-04 12:00"           # summer time
    want = {}
    t = datetime(2026, 3, 1, tzinfo=timezone.utc)
    while t < datetime(2027, 12, 1, tzinfo=timezone.utc):                    # both changes, two years, hour by hour
        want[t.isoformat()] = vt.eastern(t.isoformat())
        t += timedelta(hours=1)
    saved = sys.modules.get("zoneinfo")
    sys.modules["zoneinfo"] = None                                            # a Windows laptop without tzdata
    try:
        assert {k: vt.eastern(k) for k in want} == want
    finally:
        if saved is None:
            del sys.modules["zoneinfo"]
        else:
            sys.modules["zoneinfo"] = saved


def _drift(tmp_path, monkeypatch, *, change, hours=9, live="first", workflow=True):
    """live() --drift 6 on a small repo: one commit that is live, then one that changes `change`, made `hours` ago."""
    import importlib.util
    import io
    import subprocess
    import time
    import urllib.request
    root = Path(__file__).resolve().parents[2]
    spec = importlib.util.spec_from_file_location("versions_drift", root / "tools" / "versions.py")
    vt = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(vt)
    for k in ("SCENAPSE_COMMIT", "GITHUB_SHA", "DEPLOY_FREEZE"):
        monkeypatch.delenv(k, raising=False)

    def git(*a, ago=0.0):
        when = f"{int(time.time() - ago * 3600)} +0000"
        env = dict(os.environ, GIT_AUTHOR_DATE=when, GIT_COMMITTER_DATE=when)
        return subprocess.run(["git", "-C", str(tmp_path), "-c", "user.name=t", "-c", "user.email=t@example.com", *a],
                              capture_output=True, text=True, check=True, env=env).stdout.strip()

    def put(path, text):
        (tmp_path / path).parent.mkdir(parents=True, exist_ok=True)
        (tmp_path / path).write_text(text, encoding="utf-8")

    git("init", "-q")
    if workflow:                                       # the real workflow: the list under test is the one that deploys
        put(vt.DEPLOYS, (root / vt.DEPLOYS).read_text(encoding="utf-8"))
    put("web/index.html", "one")
    git("add", "-A")
    git("commit", "-qm", "live", ago=30)
    first = git("rev-parse", "--short=7", "HEAD")
    for i, path in enumerate(change):
        put(path, f"changed {i}")
        git("add", "-A")
        git("commit", "-qm", path, ago=hours - i * 0.01)
    body = json.dumps({"line": "Scenapse 1.0", "commit": first if live == "first" else live}).encode()
    monkeypatch.setattr(urllib.request, "urlopen", lambda *a, **k: io.BytesIO(body))
    monkeypatch.setattr(vt, "ROOT", tmp_path)
    return vt.live("https://example.test", drift_h=6)


def test_live_watch_lets_a_merge_that_deploys_nothing_pass(tmp_path, monkeypatch):
    ok, msg = _drift(tmp_path, monkeypatch, change=["docs/OPEN.md", "README.md", ".github/workflows/live-watch.yml"])
    assert ok and "nothing that deploys" in msg, msg


def test_live_watch_still_fails_when_a_deploying_merge_is_not_live(tmp_path, monkeypatch):
    ok, msg = _drift(tmp_path, monkeypatch, change=["web/shared/live.js"])
    assert not ok and "still not live" in msg, msg


def test_live_watch_a_docs_merge_on_top_does_not_hide_the_one_below(tmp_path, monkeypatch):
    ok, msg = _drift(tmp_path, monkeypatch, change=["backend/app.py", "docs/OPEN.md"])
    assert not ok and "still not live" in msg, msg


def test_live_watch_gives_a_fresh_merge_time_to_deploy(tmp_path, monkeypatch):
    ok, msg = _drift(tmp_path, monkeypatch, change=["web/index.html"], hours=1)
    assert ok and "may still be running" in msg, msg


def test_live_watch_fails_when_it_cannot_tell(tmp_path, monkeypatch):
    ok, msg = _drift(tmp_path, monkeypatch, change=["docs/OPEN.md"], live="0000000")          # a commit git does not know
    assert not ok, msg


def test_live_watch_fails_when_the_deploy_list_cannot_be_read(tmp_path, monkeypatch):
    ok, msg = _drift(tmp_path, monkeypatch, change=["docs/OPEN.md"], workflow=False)
    assert not ok, msg
