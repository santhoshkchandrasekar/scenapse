"""Safeguards: problem reports, crash capture, deep health, disk guard, invite sign-up, AI dollar ceiling."""
import importlib
import json
import os
import sys
import tempfile
from pathlib import Path

from fastapi.testclient import TestClient

HERE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE))
MODS = ("guard_api", "ai_api", "ai_store", "ai_runner", "ai_adapter", "get_api", "splice_api", "extension_api", "app")
ENV = ("SCENAPSE_OPS_TOKEN", "SCENAPSE_INVITE", "SCENAPSE_DISK_RESERVE_MB", "SCENAPSE_DISK_WARN_MB", "SCENAPSE_AI_USD_PER_DAY")


def make(env=None, landing=True):
    os.environ["SCENAPSE_DATA"] = tempfile.mkdtemp(prefix="guard-")
    site = Path(tempfile.mkdtemp(prefix="site-"))
    if landing:
        (site / "index.html").write_text("<!doctype html><title>Scenapse</title><body></body>", encoding="utf-8")
        b = site / "app-bundle" / "android"
        b.mkdir(parents=True)
        (b / "manifest.txt").write_text("scenapse-bundle 1 1796000000 1\nabc 3 index.html\n", encoding="utf-8")
    os.environ["SCENAPSE_LANDING"] = str(site)
    for k in ENV:
        os.environ.pop(k, None)
    os.environ.update(env or {})
    for m in MODS:
        sys.modules.pop(m, None)
    mod = importlib.import_module("app")
    return TestClient(mod.app, raise_server_exceptions=False), mod


def signup(c, name="guardian", **extra):
    return c.post("/api/signup", json=dict({"name": "G", "viewer_name": name, "email": name + "@example.com",
                                            "password": "longenough1"}, **extra))


OPS = {"Authorization": "Bearer ops-secret"}


def problems(c):
    return c.get("/api/ops/problems", headers=OPS).json()["problems"]


def test_a_script_error_from_a_phone_is_kept_and_grouped():
    c, _ = make({"SCENAPSE_OPS_TOKEN": "ops-secret"})
    p = {"kind": "script", "surface": "android", "page": "room.html", "message": "TypeError: x is undefined",
         "detail": "at boot (room.html:10)", "bundle": "1796000000"}
    for _ in range(3):
        # pages send it with navigator.sendBeacon, which posts text/plain
        assert c.post("/api/problems", content=json.dumps(p), headers={"content-type": "text/plain"}).status_code == 204
    rows = problems(c)
    assert len(rows) == 1 and rows[0]["count"] == 3 and rows[0]["bundle"] == "1796000000"


def test_reports_never_keep_tokens_or_sign_in_codes():
    c, _ = make({"SCENAPSE_OPS_TOKEN": "ops-secret"})
    c.post("/api/problems", json={"kind": "api", "surface": "web", "page": "/connect?code=SECRETCODE1",
                                  "message": "fetch failed https://x/api/me?token=abc123 Authorization: Bearer zzzTOKENzzz",
                                  "detail": "password=hunter2;"})
    blob = json.dumps(problems(c))
    for leak in ("SECRETCODE1", "abc123", "zzzTOKENzzz", "hunter2"):
        assert leak not in blob


def test_garbage_and_floods_never_error_and_never_fill_the_table():
    c, mod = make({"SCENAPSE_OPS_TOKEN": "ops-secret"})
    assert c.post("/api/problems", content=b"\xff\x00not json").status_code == 204
    assert c.post("/api/problems", content=b"x" * 20000).status_code == 204
    assert c.post("/api/problems", json={"kind": "server", "surface": "server", "message": "forged"}).status_code == 204
    assert c.post("/api/problems", json={"kind": "nonsense", "surface": "web"}).status_code == 204
    assert problems(c) == []
    for i in range(80):                                   # one address: the limiter drops everything after 30 a minute
        assert c.post("/api/problems", json={"kind": "script", "surface": "web", "message": f"e{i}"}).status_code == 204
    assert len(problems(c)) <= 30
    guard = sys.modules["guard_api"]
    guard.MAX_ROWS = 10
    for i in range(40):
        guard.record("script", "web", "room.html", f"different {i}")
    assert len(problems(c)) == 10


def test_ops_list_is_closed_without_the_secret():
    c, _ = make()
    assert c.get("/api/ops/problems").status_code == 404           # no secret on the host: the address does not exist
    c, _ = make({"SCENAPSE_OPS_TOKEN": "ops-secret"})
    assert c.get("/api/ops/problems").status_code == 401
    assert c.get("/api/ops/problems", headers={"Authorization": "Bearer wrong"}).status_code == 401
    assert c.get("/api/ops/problems", headers=OPS).status_code == 200


def test_a_crash_in_a_route_is_answered_cleanly_and_recorded():
    c, mod = make({"SCENAPSE_OPS_TOKEN": "ops-secret"})

    @mod.app.get("/api/_boom")
    def boom():
        raise RuntimeError("kaboom token=abc999")

    mod.app.router.routes.insert(0, mod.app.router.routes.pop())    # ahead of the catch-all site mount
    r = c.get("/api/_boom")
    assert r.status_code == 500 and "error" in r.json()
    rows = problems(c)
    assert rows[0]["kind"] == "server" and "kaboom" in rows[0]["message"] and "abc999" not in rows[0]["message"]
    assert "boom" in rows[0]["detail"]
    h = c.get("/api/health/deep").json()
    assert h["ok"] is True and h["checks"]["server_errors_last_hour"] == 1 and "server_errors" in h["warnings"]


def test_deep_health_reports_what_a_deploy_and_a_monitor_need():
    c, _ = make()
    r = c.get("/api/health/deep")
    h = r.json()
    assert r.status_code == 200 and h["ok"] is True and h["failing"] == []
    k = h["checks"]
    assert k["database"] == "ok" and k["site"] == "ok" and k["active_watches"] == 0
    assert k["bundles"]["android"] == {"version": "1796000000", "min_native": 1} and k["bundles"]["ios"] is None
    assert isinstance(k["disk_free_mb"], int)


def test_deep_health_counts_a_watch_in_progress_then_lets_it_go():
    c, mod = make()
    tok = signup(c, "inprogress", device="ext").json()["token"]
    H = {"Authorization": "Bearer " + tok}
    w = c.post("/api/watches", json={"title": "Sintel", "url": "https://example.com/v", "service": "example"}, headers=H).json()
    wid = w.get("id") or w["watch"]["id"]
    now = mod.now_ms()
    c.post(f"/api/watches/{wid}/events", json={"kind": "play", "media_s": 1, "wall_ms": now}, headers=H)
    assert c.get("/api/health/deep").json()["checks"]["active_watches"] == 1
    c.post(f"/api/watches/{wid}/events", json={"kind": "end", "media_s": 2, "wall_ms": now + 1000}, headers=H)
    assert c.get("/api/health/deep").json()["checks"]["active_watches"] == 0


def test_health_fails_loudly_when_the_site_is_missing():
    c, _ = make(landing=False)
    r = c.get("/api/health/deep")
    assert r.status_code == 503 and r.json()["failing"] == ["site"]
    assert c.get("/api/health").status_code == 200                  # the plain check still answers: the server is up


def test_recordings_are_refused_before_the_disk_is_full_and_the_database_still_works():
    c, mod = make({"SCENAPSE_DISK_RESERVE_MB": "999999999", "SCENAPSE_OPS_TOKEN": "ops-secret"})
    tok = signup(c, "fulldisk", device="phone").json()["token"]
    r = c.post("/api/recordings", headers={"Authorization": "Bearer " + tok},
               files={"file": ("c.csv", b"epoch_ms,ax\n1,2\n", "text/csv")},
               data={"take": "take-000001", "idx": "0", "start_ms": "1", "end_ms": "2", "rows": "1"})
    assert r.status_code == 507 and r.headers["retry-after"] == "600"
    assert c.get("/api/health/deep").status_code == 503              # monitors hear about it
    assert signup(c, "stillworks").status_code == 200                # sign-up still works on a nearly full disk
    assert any("disk" in p["message"] for p in problems(c))


def test_invite_only_sign_up_refuses_politely_and_accepts_the_code():
    c, _ = make({"SCENAPSE_INVITE": "velvet"})
    assert signup(c, "noinvite").status_code == 403                  # was a crash (500) before Dec 7 2026
    assert signup(c, "wronginvite", invite="nope").status_code == 403
    assert signup(c, "goodinvite", invite="velvet").status_code == 200


def test_ai_dollar_ceiling_stops_new_work_for_everyone():
    c, mod = make({"SCENAPSE_AI_USD_PER_DAY": "2.50"})
    S, guard = sys.modules.get("ai_store"), sys.modules["guard_api"]
    if S is None:
        return                                                       # a server built without the AI part
    vid = signup(c, "spender").json()["viewer"]["id"]
    with mod.db() as con:
        assert S.check_cap(con, vid, "booth") is None
        for usd in (1.2, 1.4):
            con.execute("insert into ai_jobs(kind, viewer_id, status, payload, created_ms, usage) values('booth',?,'done','{}',?,?)",
                        (vid, mod.now_ms(), json.dumps({"by_model": {"m": {"calls": 1, "usd": usd}}})))
        assert guard.ai_over_budget(con) is True
        assert "today" in S.check_cap(con, vid, "booth")
    h = c.get("/api/health/deep").json()
    assert h["checks"]["ai_today"]["usd_known"] == 2.6 and "ai_budget" in h["warnings"]


def test_uptime_monitors_ask_with_head_and_get_the_same_verdict():
    c, _ = make()
    assert c.head("/api/health").status_code == 200
    assert c.head("/api/health/deep").status_code == 200          # was 404: the first real monitor reported the site down
    c, _ = make(landing=False)
    assert c.head("/api/health/deep").status_code == 503
