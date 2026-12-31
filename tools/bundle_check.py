#!/usr/bin/env python3
"""Check the live-update bundles before they are published (run after tools/build-app-bundle.js).

Installed phone apps download web/app-bundle/<platform>/ and swap their screens for it. A wrong bundle reaches
every installed app, so this refuses to let one out:

  * the manifest is well formed, and every listed file exists with the listed size and sha256;
  * nothing sits in files/ that the manifest does not list, and no path can escape the app's folder;
  * every screen the apps open is there, and loads the guard before the other shared scripts;
  * every local file a screen points at (script, stylesheet) is in the bundle;
  * the screens know which server to talk to (when SCENAPSE_HOST is set: https, and never a laptop address);
  * the closing films are not inside (the apps fetch them from the site, LND-17);
  * the bundle is not absurdly large for a phone on mobile data.

  python tools/bundle_check.py            checks every platform that was built
  REQUIRE_HOST=1 python tools/bundle_check.py   (the deploy) also fails when no server address is baked in
"""
from __future__ import annotations

import hashlib
import os
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BASE = ROOT / "web" / "app-bundle"
SCREENS = ["index.html", "app-welcome.html", "room.html", "cassette.html", "house.html", "app-record.html"]
NEEDED = SCREENS + ["shared/guard.js", "app-bridge.js", "app-early.js", "bundle-version.txt", "app-config.js"]
MAX_MB = 40
LAPTOP = re.compile(r"localhost|127\.0\.0\.1|192\.168\.|10\.0\.|ngrok|\.local\b", re.I)


def check(platform: str) -> list[str]:
    bad: list[str] = []
    d = BASE / platform
    lines = (d / "manifest.txt").read_text(encoding="utf-8").split("\n")
    head = lines[0].split()
    if len(head) != 4 or head[:2] != ["scenapse-bundle", "1"] or not head[2].isdigit() or not head[3].isdigit():
        return [f"{platform}: first manifest line is not 'scenapse-bundle 1 <version> <min_native>': {lines[0]!r}"]
    listed, total = {}, 0
    for n, line in enumerate(lines[1:], 2):
        if not line:
            continue
        parts = line.split(" ")
        if len(parts) != 3 or not re.fullmatch(r"[0-9a-f]{64}", parts[0]) or not parts[1].isdigit():
            bad.append(f"{platform}: manifest line {n} is malformed")
            continue
        sha, size, rel = parts[0], int(parts[1]), parts[2]
        if rel.startswith("/") or ".." in rel.split("/") or "\\" in rel or ":" in rel:
            bad.append(f"{platform}: unsafe path in manifest: {rel}")
            continue
        if rel in listed:
            bad.append(f"{platform}: {rel} is listed twice")
        listed[rel] = sha
        f = d / "files" / rel
        if not f.is_file():
            bad.append(f"{platform}: {rel} is listed but missing")
            continue
        b = f.read_bytes()
        total += len(b)
        if len(b) != size or hashlib.sha256(b).hexdigest() != sha:
            bad.append(f"{platform}: {rel} does not match its size or sha256")
    on_disk = {str(f.relative_to(d / "files")).replace(os.sep, "/") for f in (d / "files").rglob("*") if f.is_file()}
    for rel in sorted(on_disk - set(listed)):
        bad.append(f"{platform}: {rel} is in files/ but not in the manifest")
    for rel in NEEDED:
        if rel not in listed:
            bad.append(f"{platform}: {rel} is missing from the bundle")
    ver = (d / "files" / "bundle-version.txt")
    if ver.is_file() and ver.read_text().strip() != head[2]:
        bad.append(f"{platform}: bundle-version.txt says {ver.read_text().strip()} but the manifest says {head[2]}")
    for page in SCREENS:
        f = d / "files" / page
        if not f.is_file():
            continue
        s = f.read_text(encoding="utf-8", errors="replace")
        g = s.find("shared/guard.js")
        others = [m.start() for m in re.finditer(r"<script\b[^>]*\bsrc=[\"']shared/(?!guard\.js)", s, re.I)]
        if g < 0:
            bad.append(f"{platform}: {page}: the guard (shared/guard.js) is not loaded")
        elif others and g > others[0]:
            bad.append(f"{platform}: {page}: shared/guard.js must load before the other shared scripts")
        for tag, ref in re.findall(r"<(script|link)\b[^>]*?\b(?:src|href)=[\"']([^\"'#?]+)", s, re.I):
            if re.match(r"(?i)[a-z][a-z0-9+.-]*:|//", ref) or ref.startswith("#"):
                continue
            if tag.lower() == "link" and not re.search(r"\.(css|webmanifest|json|png|ico|svg|woff2)$", ref, re.I):
                continue
            target = os.path.normpath(os.path.join(os.path.dirname(page), ref)).replace(os.sep, "/")
            optional = re.search(r"<(?:script|link)\b[^>]*" + re.escape(ref) + r"[^>]*\bonerror=", s, re.I)
            if target not in listed and not optional:
                bad.append(f"{platform}: {page} points at {ref}, which is not in the bundle")
    cfg = d / "files" / "app-config.js"
    if cfg.is_file():
        m = re.search(r'SCENAPSE_SERVER\s*=\s*"([^"]*)"', cfg.read_text(encoding="utf-8"))
        server = m.group(1) if m else None
        if server is None:
            bad.append(f"{platform}: app-config.js does not set window.SCENAPSE_SERVER")
        elif server and (not server.startswith("https://") or LAPTOP.search(server)):
            bad.append(f"{platform}: app-config.js points the apps at {server}: it must be the public https host")
        elif not server and os.environ.get("REQUIRE_HOST"):
            bad.append(f"{platform}: no server address baked in (SCENAPSE_HOST was empty for this build)")
    films = [rel for rel in listed if rel.startswith("img/closing/")]
    if films:
        bad.append(f"{platform}: {len(films)} closing film files are in the bundle: the apps fetch them from the site (LND-17)")
    for rel in ("closing-films.js", "app-closing.js"):
        if rel not in listed:
            bad.append(f"{platform}: {rel} is missing: the landing page's closing films would not load")
    if total > MAX_MB * 1024 * 1024:
        bad.append(f"{platform}: bundle is {total / 1048576:.1f} MB, over the {MAX_MB} MB limit for a phone download")
    print(f"{platform}: bundle {head[2]}, native level {head[3]}, {len(listed)} files, {total / 1048576:.1f} MB"
          + ("" if not bad else f", {len(bad)} problem(s)"))
    return bad


if __name__ == "__main__":
    plats = [p.name for p in sorted(BASE.iterdir()) if (p / "manifest.txt").is_file()] if BASE.is_dir() else []
    if not plats:
        print("FAIL: no bundle found. Run: node tools/build-app-bundle.js")
        sys.exit(1)
    problems = [b for p in plats for b in check(p)]
    for b in problems:
        print("FAIL: " + b)
    print("bundle check: " + (f"{len(problems)} problem(s)" if problems else "ok"))
    sys.exit(1 if problems else 0)
