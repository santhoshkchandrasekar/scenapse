"""Safeguards: problems on people's devices and on the server become visible, and the server says how it is.

  POST /api/problems        a page, an app screen or the extension reports a script error (web/shared/guard.js).
                            No sign-in, no viewer id, no address kept. Always answers 204, even when it drops the report.
  GET  /api/health/deep     database, disk, live-update bundles, Watches in progress, problems in the last hour, AI spend.
                            200 when the server can do its job, 503 when it cannot (uptime monitors alert on this).
  GET  /api/ops/problems    the problem list, newest first. Needs "Authorization: Bearer <SCENAPSE_OPS_TOKEN>".
                            Without that secret on the host the address does not exist (404).

Also here:
  * any crash inside a route is recorded as a "server" problem and answered as {"error": ...} with status 500;
  * recordings are refused with 507 while the disk is nearly full, so the database always has room to write.
    Phones keep refused chunks and send them again later.

One identical problem is one row with a count, so a loop on one phone cannot fill the table.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import sqlite3
import time
import traceback
from typing import Optional

from fastapi import Header, HTTPException, Request
from fastapi.responses import JSONResponse, Response

import app as core

SCHEMA = """
create table if not exists problems(
  id integer primary key,
  fingerprint text not null unique,
  kind text not null,
  surface text not null,
  page text not null default '',
  message text not null default '',
  detail text not null default '',
  bundle text not null default '',
  agent text not null default '',
  version text not null default '',
  count integer not null default 1,
  first_ms integer not null,
  last_ms integer not null
);
"""
KINDS = ("script", "promise", "resource", "api", "native", "server")
SURFACES = ("web", "android", "ios", "ext", "server")
MAX_ROWS = 2000                    # distinct problems kept; the oldest go first
MAX_BODY = 8 * 1024
PER_MIN = 30                       # reports per address per minute; the rest are dropped silently
DISK_RESERVE_MB = int(os.environ.get("SCENAPSE_DISK_RESERVE_MB", "64"))    # recordings stop below this
DISK_WARN_MB = int(os.environ.get("SCENAPSE_DISK_WARN_MB", "200"))         # health says "low" below this
ACTIVE_S = 180                     # a Watch counts as in progress if anything arrived for it in the last 3 minutes
AI_USD_PER_DAY = float(os.environ.get("SCENAPSE_AI_USD_PER_DAY", "0") or 0)   # 0 = no dollar ceiling

_SECRET = re.compile(r"(?i)\b(token|key|code|password|pw|authorization|bearer|secret)\b(\s*[=:]\s*|\s+)[^\s&\"',;]+")
_QUERY = re.compile(r"\?[^\s\"')]*")
_BEARER = re.compile(r"(?i)\bbearer\s+\S+")
_LONG = re.compile(r"[A-Za-z0-9_\-]{28,}")       # anything shaped like a token


def scrub(s: object, n: int) -> str:
    """Reports come from strangers' devices: cut them short and strip anything that could carry a token."""
    s = str(s if s is not None else "")[: n * 2]
    s = _QUERY.sub("", s)                      # no query strings (sign-in codes ride in them)
    s = _BEARER.sub("Bearer [removed]", s)
    s = _LONG.sub("[removed]", s)
    s = _SECRET.sub(lambda m: m.group(1) + m.group(2) + "[removed]", s)
    return s[:n]


def record(kind: str, surface: str, page: str = "", message: str = "", detail: str = "", bundle: str = "", agent: str = "",
           version: str = "") -> None:
    if kind not in KINDS or surface not in SURFACES:
        return
    page, message, detail = scrub(page, 120), scrub(message, 300), scrub(detail, 2000)
    bundle, agent = scrub(bundle, 40), scrub(agent, 200)
    if kind == "server":                       # the server knows its own version (docs/VERSIONS.md)
        try:
            import version_api
            version = version_api.served()["line"]
        except Exception:
            version = ""
    version = scrub(version, 80)
    # the version is part of what makes a problem the same one: the same error after a release is a new row
    fp = hashlib.sha256("|".join((kind, surface, page, message, bundle, version)).encode()).hexdigest()[:24]
    now = core.now_ms()
    try:
        with core.db() as con:
            con.execute("insert into problems(fingerprint, kind, surface, page, message, detail, bundle, agent, version, first_ms, last_ms) "
                        "values(?,?,?,?,?,?,?,?,?,?,?) on conflict(fingerprint) do update set count=count+1, last_ms=excluded.last_ms",
                        (fp, kind, surface, page, message, detail, bundle, agent, version, now, now))
            extra = con.execute("select count(*) from problems").fetchone()[0] - MAX_ROWS
            if extra > 0:
                con.execute("delete from problems where id in (select id from problems order by last_ms limit ?)", (extra,))
    except sqlite3.Error:
        core.log.exception("could not record a problem")      # the reporter must never be the thing that breaks


def free_mb() -> int:
    try:
        return int(shutil.disk_usage(core.DATA).free // (1024 * 1024))
    except OSError:
        return -1


def bundle_versions() -> dict:
    out = {}
    for p in ("android", "ios"):
        f = core.LANDING_DIR / "app-bundle" / p / "manifest.txt"
        try:
            head = f.read_text(encoding="utf-8").split("\n", 1)[0].split()
            out[p] = {"version": head[2], "min_native": int(head[3])} if head[:2] == ["scenapse-bundle", "1"] else {"error": "bad manifest"}
        except (OSError, IndexError, ValueError):
            out[p] = None
    return out


def active_watches(con) -> int:
    since = core.now_ms() - ACTIVE_S * 1000
    return con.execute(
        "select count(*) from watches w where w.ended_ms is null and ("
        " exists(select 1 from events e where e.watch_id=w.id and e.wall_ms>=?)"
        " or exists(select 1 from chunks c where c.watch_id=w.id and c.end_ms>=?))", (since, since)).fetchone()[0]


def ai_today(con) -> Optional[dict]:
    """Jobs and known dollars since midnight UTC. None when the AI tables are not there."""
    try:
        day = int(time.time() // 86400) * 86400_000
        jobs = failed = 0
        usd = 0.0
        for r in con.execute("select status, usage from ai_jobs where created_ms>=?", (day,)):
            jobs += 1
            failed += r["status"] == "failed"
            try:
                for m in ((json.loads(r["usage"]) if r["usage"] else {}).get("by_model") or {}).values():
                    usd += m.get("usd") or 0
            except (ValueError, AttributeError):
                pass
        return {"jobs": jobs, "failed": failed, "usd_known": round(usd, 4),
                "usd_ceiling": AI_USD_PER_DAY or None, "over": bool(AI_USD_PER_DAY and usd >= AI_USD_PER_DAY)}
    except sqlite3.Error:
        return None


def ai_over_budget(con) -> bool:
    """True once today's known AI dollars reach SCENAPSE_AI_USD_PER_DAY. The AI routes ask this before queueing work."""
    if not AI_USD_PER_DAY:
        return False
    t = ai_today(con)
    return bool(t and t["over"])


def register(app) -> None:
    with core.db() as con:
        con.executescript(SCHEMA)
        # databases made before Dec 13 2026 lack the version column (the line from web/shared/version.js)
        if "version" not in {r[1] for r in con.execute("pragma table_info(problems)")}:
            con.execute("alter table problems add column version text not null default ''")

    @app.middleware("http")
    async def watchman(request: Request, call_next):
        path = request.url.path
        if request.method == "POST" and path == "/api/recordings" and 0 <= free_mb() < DISK_RESERVE_MB:
            record("server", "server", path, "disk nearly full: recordings refused", f"free {free_mb()} MB")
            return JSONResponse({"error": "The server is out of room for recordings. Your phone keeps this and sends it again."},
                                status_code=507, headers={"Retry-After": "600"})
        try:
            resp = await call_next(request)
        except Exception as e:                                   # a bug in a route: record it, answer cleanly
            core.log.exception("crash in %s %s", request.method, path)
            tb = traceback.extract_tb(e.__traceback__)
            where = " < ".join(f"{os.path.basename(f.filename)}:{f.lineno} {f.name}" for f in reversed(tb[-4:]))
            record("server", "server", f"{request.method} {path}", f"{type(e).__name__}: {e}", where)
            return JSONResponse({"error": "Something broke on our side. It has been noted."}, status_code=500)
        if resp.status_code >= 500 and resp.status_code != 507 and not path.startswith("/api/health"):
            record("server", "server", f"{request.method} {path}", f"answered {resp.status_code}")
        return resp

    @app.post("/api/problems", status_code=204)
    async def report_problem(request: Request):
        try:
            core.limit("prob:" + core.client_ip(request), PER_MIN, 60)
        except HTTPException:
            return Response(status_code=204)
        raw = await request.body()
        if len(raw) > MAX_BODY:
            return Response(status_code=204)
        try:
            b = json.loads(raw)
            items = b if isinstance(b, list) else [b]
        except ValueError:
            return Response(status_code=204)
        agent = request.headers.get("user-agent", "")
        for it in items[:5]:
            if isinstance(it, dict) and it.get("kind") != "server":          # only the server reports server problems
                record(str(it.get("kind", "")), str(it.get("surface", "")), it.get("page", ""), it.get("message", ""),
                       it.get("detail", ""), it.get("bundle", ""), agent, str(it.get("version", "") or ""))
        return Response(status_code=204)

    # Uptime monitors ask with HEAD (UptimeRobot's free plan cannot do anything else), so both health addresses answer it.
    @app.head("/api/health", include_in_schema=False)
    def health_head():
        return Response(status_code=200)

    @app.head("/api/health/deep", include_in_schema=False)
    def health_deep_head():
        return Response(status_code=health_deep().status_code)

    @app.get("/api/health/deep")
    def health_deep():
        checks, hard = {}, []
        now = core.now_ms()
        try:
            with core.db() as con:
                con.execute("create table if not exists health_probe(at integer)")
                con.execute("delete from health_probe")
                con.execute("insert into health_probe values(?)", (now,))
                hour = now - 3600_000
                checks["database"] = "ok"
                checks["active_watches"] = active_watches(con)
                checks["problems_last_hour"] = con.execute(
                    "select coalesce(sum(count),0) from problems where last_ms>=? and kind!='server'", (hour,)).fetchone()[0]
                checks["server_errors_last_hour"] = con.execute(
                    "select coalesce(sum(count),0) from problems where last_ms>=? and kind='server'", (hour,)).fetchone()[0]
                checks["ai_today"] = ai_today(con)
        except sqlite3.Error as e:
            checks["database"] = f"failed: {e}"
            hard.append("database")
        mb = free_mb()
        checks["disk_free_mb"] = mb
        checks["disk"] = "ok" if mb < 0 else "full" if mb < DISK_RESERVE_MB else "low" if mb < DISK_WARN_MB else "ok"
        if checks["disk"] == "full":
            hard.append("disk")
        checks["bundles"] = bundle_versions()
        try:                                   # which build is answering (docs/VERSIONS.md)
            import version_api
            s = version_api.served()
            checks["version"] = {"line": s["line"], "commit": s["commit"], "ext": s["ext"], "ai": s["ai"]}
        except Exception:
            checks["version"] = None
        checks["site"] = "ok" if core.landing_file() else "missing"
        if checks["site"] != "ok":
            hard.append("site")
        warn = [k for k in ("disk",) if checks.get(k) == "low"]
        if checks.get("server_errors_last_hour"):
            warn.append("server_errors")
        if (checks.get("ai_today") or {}).get("over"):
            warn.append("ai_budget")
        body = {"ok": not hard, "failing": hard, "warnings": warn, "time_ms": now, "checks": checks}
        return JSONResponse(body, status_code=200 if not hard else 503)

    @app.get("/api/ops/problems")
    def ops_problems(limit: int = 100, authorization: Optional[str] = Header(default=None)):
        want = os.environ.get("SCENAPSE_OPS_TOKEN", "")
        if not want:
            raise HTTPException(404, "Not found.")
        got = (authorization or "").removeprefix("Bearer ").strip()
        if not got or not core.secrets.compare_digest(got, want):
            raise HTTPException(401, "Ops token needed.")
        with core.db() as con:
            rows = con.execute("select kind, surface, page, message, detail, bundle, agent, version, count, first_ms, last_ms "
                               "from problems order by last_ms desc limit ?", (max(1, min(limit, 500)),)).fetchall()
        return {"problems": [dict(r) for r in rows]}
