"""What version this server and its site are (docs/VERSIONS.md).

  GET /api/version    public, no sign-in. For example
      {"product": "1.0", "site": 137, "ext": "0.3.18", "commit": "915ecb4", "ai": "6b19c515",
       "apps": {"android": {...}, "ios": {...}}, "line": "Scenapse 1.0 · site 137"}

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
import time
from pathlib import Path

from fastapi.responses import JSONResponse

import app as core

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


def register(app) -> None:
    @app.get("/api/version")
    def version():
        return JSONResponse(served(), headers={"Cache-Control": "public, max-age=60"})
