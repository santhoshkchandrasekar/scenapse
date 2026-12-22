"""A film poster, small, from this server (Dec 12 2026).

Why: a cassette takes its colours from its film's poster. A browser may only read the pixels of a picture that comes
from the page's own server, so the page asks here and this server fetches the poster once and keeps it.

  GET /api/poster-art?u=<poster address>     signed in; answers the picture (92 px wide), kept on disk

Only poster addresses on TMDB's picture host are ever fetched: nothing else can be asked for through this route.
"""
from __future__ import annotations

import hashlib
import re
import urllib.request
from pathlib import Path

from fastapi import Depends, HTTPException
from fastapi.responses import Response

core = None
OK = re.compile(r"^https://image\.tmdb\.org/t/p/(?:w\d{2,4}|original)/([A-Za-z0-9_-]{4,80})\.(jpg|jpeg|png|webp)$")
TYPES = {"jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png", "webp": "image/webp"}
MAX_BYTES = 400_000
UA = "Scenapse/0.2 (course build)"


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):      # the fixed host is the only place this server ever asks
        return None


_OPENER = urllib.request.build_opener(_NoRedirect)


def fetch(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "image/*"})
    with _OPENER.open(req, timeout=8) as r:
        if not (r.headers.get("Content-Type") or "").lower().startswith("image/"):
            raise ValueError("not a picture")
        return r.read(MAX_BYTES + 1)


def register(app) -> None:
    global core
    import app as core_mod
    core = core_mod
    art: Path = core.DATA / "poster-art"

    @app.get("/api/poster-art")
    def poster_art(u: str, me: core.Me = Depends(core.scoped("poster"))):
        m = OK.match(u or "")
        if not m:
            raise HTTPException(422, "Not a poster address.")
        name, ext = m.group(1), m.group(2).lower()
        p = art / (hashlib.sha256(f"{name}.{ext}".encode()).hexdigest()[:32] + "." + ext)
        if not p.is_file():
            core.limit(f"viewer:{me.viewer_id}:poster", 120, 600)
            try:
                data = fetch(f"https://image.tmdb.org/t/p/w92/{name}.{ext}")
            except Exception:
                raise HTTPException(502, "The poster could not be fetched.")
            if not data or len(data) > MAX_BYTES:
                raise HTTPException(502, "The poster could not be fetched.")
            art.mkdir(parents=True, exist_ok=True)
            tmp = p.with_suffix(p.suffix + ".part")
            tmp.write_bytes(data)
            tmp.replace(p)
        return Response(p.read_bytes(), media_type=TYPES[ext], headers={"Cache-Control": "private, max-age=2592000"})
