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
