"""One place that knows every Scenapse version (docs/VERSIONS.md).

  python3 tools/versions.py                  print what this checkout is, as JSON
  python3 tools/versions.py line             print the short line, e.g.  Scenapse 1.0 · site 137 · ext 0.3.18
  python3 tools/versions.py write [file]     write web/version.json (CI does this before bundles and deploys)
  python3 tools/versions.py android-env      VERSION_NAME / VERSION_CODE lines for $GITHUB_ENV (needs GITHUB_RUN_NUMBER)
  python3 tools/versions.py ios-stamp        set MARKETING_VERSION and CURRENT_PROJECT_VERSION in ios/Config/Scenapse.xcconfig
  python3 tools/versions.py check            fail if a version is missing or malformed

Where each number comes from (nothing is typed twice):
  product  VERSION at the repository root (1.0). Raised by hand for a release people should notice.
  site     the "V3 seq N" build meta in web/index.html. The UI lead raises it with every handed-over seq.
  ext      extension/manifest.json "version" (0.3.18). CI adds a fourth part only inside the store zip.
  android  <product>.<100 + CI run number>, the same for the phone app and the Wear OS app; code = 100 + run.
  ios      MARKETING_VERSION = product; CURRENT_PROJECT_VERSION = yyyymmddHH (UTC) at stamping. Watch app shares both.
  commit   the short git commit, when known.
  ai       a fingerprint of the agents and prompts (ai/agents/*.py, ai/evals/prompts/*.md), so an AI line can be traced
           to the exact prompts that wrote it. Not shown in the line; kept in version.json and reports.
Standard library only.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SEP = " · "


def product(root: Path = ROOT) -> str:
    v = (root / "VERSION").read_text(encoding="utf-8").strip()
    if not re.fullmatch(r"\d+\.\d+", v):
        raise ValueError(f"VERSION must look like 1.0, found {v!r}")
    return v


def site_seq(web: Path) -> int | None:
    try:
        m = re.search(r'<meta name="scenapse-build" content="V3 seq (\d+)"', (web / "index.html").read_text(encoding="utf-8"))
    except OSError:
        return None
    return int(m.group(1)) if m else None


def ext_version(ext: Path) -> str | None:
    try:
        v = json.loads((ext / "manifest.json").read_text(encoding="utf-8"))["version"]
    except (OSError, ValueError, KeyError):
        return None
    return ".".join(str(v).split(".")[:3])


def ai_fingerprint(ai: Path) -> str | None:
    files = sorted(list((ai / "agents").glob("*.py")) + list((ai / "evals" / "prompts").glob("*.md")))
    if not files:
        return None
    h = hashlib.sha256()
    for f in files:
        h.update(f.relative_to(ai).as_posix().encode() + b"\0" + f.read_bytes().replace(b"\r\n", b"\n") + b"\0")
    return h.hexdigest()[:8]


def commit() -> str:
    c = os.environ.get("SCENAPSE_COMMIT") or os.environ.get("GITHUB_SHA") or ""
    if not c:
        try:
            c = subprocess.run(["git", "-C", str(ROOT), "rev-parse", "HEAD"], capture_output=True, text=True, timeout=5).stdout.strip()
        except (OSError, subprocess.SubprocessError):
            c = ""
    return c[:7]


def ios_config(root: Path = ROOT) -> dict:
    t = (root / "ios" / "Config" / "Scenapse.xcconfig").read_text(encoding="utf-8")
    get = lambda k: (re.search(rf"^{k}\s*=\s*(\S+)", t, re.M) or [None, None])[1]
    return {"version": get("MARKETING_VERSION"), "build": get("CURRENT_PROJECT_VERSION")}


def line(v: dict, device: str = "") -> str:
    """The one line people see. device is "ext 0.3.18" or "app 1.0.142" when the line is shown on that device."""
    parts = ["Scenapse " + v["product"]]
    if v.get("site") is not None:
        parts.append(f"site {v['site']}")
    if device:
        parts.append(device)
    return SEP.join(parts)


def collect() -> dict:
    v = {"product": product(), "site": site_seq(ROOT / "web"), "ext": ext_version(ROOT / "extension"),
         "commit": commit(), "ai": ai_fingerprint(ROOT / "ai"), "built": time.strftime("%Y-%m-%dT%H:%MZ", time.gmtime()),
         "ios": ios_config()}
    run = os.environ.get("GITHUB_RUN_NUMBER")
    if run:
        v["android"] = {"version": f"{v['product']}.{100 + int(run)}", "code": 100 + int(run)}
    v["line"] = line(v)
    return v


def check() -> list[str]:
    bad = []
    try:
        product()
    except (OSError, ValueError) as e:
        bad.append(str(e))
    if site_seq(ROOT / "web") is None:
        bad.append('web/index.html has no <meta name="scenapse-build" content="V3 seq N">')
    e = ext_version(ROOT / "extension")
    if not e or not re.fullmatch(r"\d+\.\d+\.\d+", e):
        bad.append(f"extension/manifest.json version must look like 0.3.18, found {e!r}")
    i = ios_config()
    if not i["build"] or not re.fullmatch(r"\d{10}", i["build"]):
        bad.append(f"ios CURRENT_PROJECT_VERSION must be a yyyymmddHH stamp, found {i['build']!r}")
    return bad


def main(argv: list[str]) -> int:
    cmd = argv[1] if len(argv) > 1 else "json"
    if cmd == "json":
        print(json.dumps(collect(), indent=2))
    elif cmd == "line":
        print(collect()["line"])
    elif cmd == "write":
        out = Path(argv[2]) if len(argv) > 2 else ROOT / "web" / "version.json"
        v = collect()
        v.pop("android", None)          # the site does not know which phone build a visitor has
        out.write_text(json.dumps(v, indent=1) + "\n", encoding="utf-8")
        print(f"{out}: {v['line']} (commit {v['commit'] or '?'}, ai {v['ai'] or '?'})")
    elif cmd == "android-env":
        run = int(os.environ["GITHUB_RUN_NUMBER"])
        print(f"VERSION_CODE={100 + run}\nVERSION_NAME={product()}.{100 + run}")
    elif cmd == "ios-stamp":
        p = ROOT / "ios" / "Config" / "Scenapse.xcconfig"
        t = p.read_text(encoding="utf-8")
        build = os.environ.get("IOS_BUILD") or time.strftime("%Y%m%d%H", time.gmtime())
        t = re.sub(r"^MARKETING_VERSION\s*=.*$", f"MARKETING_VERSION = {product()}", t, flags=re.M)
        t = re.sub(r"^CURRENT_PROJECT_VERSION\s*=.*$", f"CURRENT_PROJECT_VERSION = {build}", t, flags=re.M)
        p.write_text(t, encoding="utf-8")
        print(f"iOS {product()} ({build})")
    elif cmd == "check":
        bad = check()
        for b in bad:
            print("::error::" + b)
        if not bad:
            print("versions ok: " + collect()["line"])
        return 1 if bad else 0
    else:
        print(__doc__)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
