"""What version this server and its site are (docs/VERSIONS.md).

  GET /api/version       public, no sign-in. For example
      {"product": "1.0", "site": 137, "ext": "0.3.18", "commit": "915ecb4", "ai": "6b19c515",
       "apps": {"android": {...}, "ios": {...}}, "line": "Scenapse 1.0 · site 137"}

  GET /api/ops/versions  team only (Bearer SCENAPSE_OPS_TOKEN; 404 without it): which versions devices run (last 30
                         days, from their pings) and which versions recorded each recent Watch.

Devices say what they run in their ping (POST /api/devices/ping {"version": "app 1.0 (2026121306)"}). A ping hook
keeps it per device sign-in and, while a Watch is going, per Watch: so a recording can always be traced to the app,
watch, extension and site builds that made it, even after a fix ships.

Also here: pages, scripts and styles of the site are served with "Cache-Control: no-cache", so a browser checks for a
newer copy on every visit (a cheap 304 when nothing changed). Without it a browser may keep running yesterday's scripts
for hours after a deploy, under today's version line.

The site's pages, the app screens and the extension popup build their one visible line from this (web/shared/version.js):
"Scenapse 1.0 · site 137", plus "app 1.0.142" inside the apps or "ext 0.3.18" in the extension.

Read from what the server actually serves, never typed twice: web/version.json when CI wrote one, otherwise the
build meta in the served index.html, the served extension's manifest.json, VERSION next to the backend folder, and the
latest.json the hosting side keeps for "Update available". SCENAPSE_COMMIT is set by the CI deploy (Docker build arg).
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import secrets
import sqlite3
import time
from pathlib import Path

from typing import Optional

from fastapi import Header, HTTPException, Request
from fastapi.responses import JSONResponse

import app as core

SCHEMA = """
create table if not exists device_versions(
  token_hash text not null,
  viewer_id integer not null,
  device text not null,
  version text not null,
  first_ms integer not null,
  last_ms integer not null,
  primary key (token_hash, version)
);
create table if not exists watch_versions(
  watch_id integer not null,
  device text not null,
  version text not null,
  first_ms integer not null,
  last_ms integer not null,
  primary key (watch_id, device, version)
);
"""
REVALIDATE = (".html", ".js", ".css", ".json", ".webmanifest")

SEP = " · "
ROOT = core.HERE.parent
_cache: dict = {}


def _read_json(p: Path):
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def _product() -> str:
    try:
        v = (ROOT / "VERSION").read_text(encoding="utf-8").strip()
        return v if re.fullmatch(r"\d+\.\d+", v) else "?"
    except OSError:
        return "?"


def _site() -> int | None:
    try:
        m = re.search(r'<meta name="scenapse-build" content="V3 seq (\d+)"', (core.LANDING_DIR / "index.html").read_text(encoding="utf-8"))
        return int(m.group(1)) if m else None
    except OSError:
        return None


def _ext() -> str | None:
    m = _read_json(core.EXT_DIR / "manifest.json")
    return ".".join(str(m["version"]).split(".")[:3]) if isinstance(m, dict) and m.get("version") else None


def _ai() -> str | None:
    ai = ROOT / "ai"
    files = sorted(list((ai / "agents").glob("*.py")) + list((ai / "evals" / "prompts").glob("*.md")))
    if not files:
        return None
    h = hashlib.sha256()
    for f in files:
        h.update(f.relative_to(ai).as_posix().encode() + b"\0" + f.read_bytes().replace(b"\r\n", b"\n") + b"\0")
    return h.hexdigest()[:8]


def _apps() -> dict:
    d = Path(os.environ.get("SCENAPSE_DOWNLOADS", ROOT / "downloads"))
    raw = _read_json(d / "latest.json")
    return {k: v for k, v in raw.items() if k in ("android", "ios") and isinstance(v, dict)} if isinstance(raw, dict) else {}


def served() -> dict:
    """The server's own versions. The fixed part is worked out once per start (a deploy restarts the server)."""
    if "fixed" not in _cache:
        stamped = _read_json(core.LANDING_DIR / "version.json") or {}
        v = {"product": _product(), "site": _site(), "ext": _ext(),
             "commit": (os.environ.get("SCENAPSE_COMMIT") or stamped.get("commit") or "")[:7], "ai": _ai()}
        if v["product"] == "?" and stamped.get("product"):
            v["product"] = str(stamped["product"])
        _cache["fixed"] = v
    v = dict(_cache["fixed"])
    if _cache.get("apps_at", 0) < time.time() - 60:
        _cache["apps"], _cache["apps_at"] = _apps(), time.time()
    v["apps"] = _cache["apps"]
    parts = ["Scenapse " + v["product"]] + ([f"site {v['site']}"] if v["site"] is not None else [])
    v["line"] = SEP.join(parts)
    return v


def _clean(v: object) -> str:
    s = re.sub(r"[^\w .()\u00b7:+-]", "", str(v or ""))[:80].strip()
    return s


def on_ping(con, me, out) -> None:
    """Ping hook: keep the version this device just said it runs, per sign-in and per Watch in progress."""
    try:
        r = con.execute("select state, updated_ms from device_status where token_hash=?", (me.token_hash,)).fetchone()
        if not r or core.now_ms() - r["updated_ms"] > 5000:          # this ping carried no body
            return
        d = json.loads(r["state"] or "{}")
        v = _clean(d.get("version"))
        if not v:
            return
        if v == "web recorder":                                        # the server's own page: it is the server's build
            s = served()
            v = _clean(f"web recorder{SEP}{s['line']}" + (f" {s['commit']}" if s.get("commit") else ""))
        found = [(me.device, v)]
        wv = _clean(d.get("watch_version"))
        if wv.startswith("watch "):                                    # the Wear OS app this phone hears (Android only)
            found.append(("watch", wv))
        now = core.now_ms()
        wid = d.get("watch_id")
        wid = wid if isinstance(wid, int) and wid > 0 and _mine(con, wid, me.viewer_id) else None
        for dev, ver in found:
            con.execute("insert into device_versions(token_hash, viewer_id, device, version, first_ms, last_ms) values(?,?,?,?,?,?) "
                        "on conflict(token_hash, version) do update set last_ms=excluded.last_ms",
                        (me.token_hash, me.viewer_id, dev, ver, now, now))
            if wid:
                con.execute("insert into watch_versions(watch_id, device, version, first_ms, last_ms) values(?,?,?,?,?) "
                            "on conflict(watch_id, device, version) do update set last_ms=excluded.last_ms",
                            (wid, dev, ver, now, now))
    except Exception:                                                  # a ping never fails because of this
        core.log.exception("version hook")


def _mine(con, watch_id: int, viewer_id: int) -> bool:
    """The Watch is this viewer's own, or theirs inside a Splice."""
    if con.execute("select 1 from watches where id=? and viewer_id=?", (watch_id, viewer_id)).fetchone():
        return True
    try:
        return bool(con.execute("select 1 from splice_members where watch_id=? and viewer_id=?", (watch_id, viewer_id)).fetchone())
    except sqlite3.Error:
        return False


def versions_report(con, days: int = 30) -> dict:
    since = core.now_ms() - days * 86400_000
    fleet = {}
    # each sign-in counts once per kind of device, at the version it ran last
    for r in con.execute("select device, version, count(distinct token_hash) as n, max(last_ms) as last "
                         "from device_versions d where last_ms>=? and last_ms=(select max(last_ms) from device_versions x "
                         "where x.token_hash=d.token_hash and x.device=d.device) group by device, version order by device, last desc", (since,)):
        fleet.setdefault(r["device"], []).append({"version": r["version"], "sign_ins": r["n"], "last_ms": r["last"]})
    watches = {}
    for r in con.execute("select watch_id, device, version, first_ms, last_ms from watch_versions where last_ms>=? "
                         "order by watch_id desc, device limit 600", (since,)):
        watches.setdefault(str(r["watch_id"]), []).append({"device": r["device"], "version": r["version"],
                                                           "first_ms": r["first_ms"], "last_ms": r["last_ms"]})
    return {"server": served(), "days": days, "devices": fleet, "watches": watches}


def register(app) -> None:
    with core.db() as con:
        con.executescript(SCHEMA)
    if on_ping not in core.PING_HOOKS:
        core.PING_HOOKS.append(on_ping)

    @app.middleware("http")
    async def revalidate(request: Request, call_next):
        resp = await call_next(request)
        path = request.url.path
        if request.method in ("GET", "HEAD") and not path.startswith(("/api/", "/download/", "/app-bundle/")) \
           and "cache-control" not in resp.headers and resp.status_code in (200, 304) \
           and (path.endswith(REVALIDATE) or "." not in path.rsplit("/", 1)[-1]):
            resp.headers["Cache-Control"] = "no-cache"
        return resp

    @app.get("/api/version")
    def version():
        return JSONResponse(served(), headers={"Cache-Control": "public, max-age=60"})

    @app.get("/api/ops/versions")
    def ops_versions(days: int = 30, authorization: Optional[str] = Header(default=None)):
        tok = os.environ.get("SCENAPSE_OPS_TOKEN", "")
        if not tok:
            raise HTTPException(404, "Not found.")
        got = (authorization or "").removeprefix("Bearer ").strip()
        if not got or not secrets.compare_digest(got, tok):
            raise HTTPException(401, "Ops token needed.")
        with core.db() as con:
            return JSONResponse(versions_report(con, max(1, min(days, 120))), headers={"Cache-Control": "no-store"})
