"""One place that knows every Scenapse version (docs/VERSIONS.md).

  python3 tools/versions.py                  print what this checkout is, as JSON
  python3 tools/versions.py line             print the short line, e.g.  Scenapse 1.0 · site 137 · ext 0.3.18
  python3 tools/versions.py write [file] [--pages]
                                             write web/version.json (CI does this before bundles and deploys).
                                             --pages also sets every web/*.html build meta to index.html's seq
                                             (CI only: it edits tracked files, so never on a laptop clone)
  python3 tools/versions.py android-env [--ps]
                                             VERSION_CODE / VERSION_NAME for an Android build: lines for $GITHUB_ENV,
                                             or PowerShell lines to paste before a laptop build (--ps)
  python3 tools/versions.py ios-stamp        set MARKETING_VERSION and CURRENT_PROJECT_VERSION in ios/Config/Scenapse.xcconfig
  python3 tools/versions.py check            fail if a version is missing or malformed; warn if a page's build meta
                                             says another seq than index.html
  python3 tools/versions.py bumps <base>     compare with an older commit: fail if extension files changed without a
                                             higher manifest version, or a number went down; warn if web/ changed and
                                             the seq did not (CI runs it on every pull request and push to main)
  python3 tools/versions.py live <url> [commit] [--wait S] [--drift H]
                                             read <url>/api/version. With a commit: fail unless the live server runs it
                                             (after a deploy). --drift H: fail only if a commit that should deploy (the
                                             paths in site-and-backend.yml) is older than H hours and not live
                                             (daily check; needs the full git history; DEPLOY_FREEZE=1 skips it)
  python3 tools/versions.py latest-json <latest-android.json> [live url]
                                             print the downloads/latest.json for "Update available" in the apps: the
                                             android part from the release being deployed, the iPhone part kept from
                                             what <live url>/api/app/latest says now (the deploy runs this)
  python3 tools/versions.py history [ref] [--github]
                                             the version of every release on main, rebuilt from git (never typed):
                                             one row per merge, with site seq, extension, product, iOS build and ai
                                             fingerprint as they were in that commit. --github adds whether the CI
                                             deploy ran (needs gh with read access). Flags a PR title that names a
                                             different seq or extension version than the files it merged.

Where each number comes from (nothing is typed twice):
  product  VERSION at the repository root (1.0). Raised by hand for a release people should notice.
  site     the "V3 seq N" build meta in web/index.html. The UI lead raises it with every handed-over seq.
  ext      extension/manifest.json "version" (0.3.18). CI adds a fourth part only inside the store zip.
  android  code = yyyymmddHH (UTC) at build time, never lower than the last one (ANDROID_FLOOR, LAST_CODE);
           name = "<product> (<code>)". Phone app and Wear OS app share both. Same build number as iOS uses.
           (Until Dec 13 2026 CI used 100 + run number while laptop builds used yyyymmddHH: the live APK is
           2026121006, so a CI build would have been a downgrade. One scheme now.)
  ios      MARKETING_VERSION = product; CURRENT_PROJECT_VERSION = yyyymmddHH (UTC) at stamping, never lower than the
           committed one. Watch app shares both.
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
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
# The highest Android versionCode ever installed on a phone: the laptop APK of Dec 10 2026 (versionCode 2026121006).
# Every new build must be above it, or Android refuses to install it over the old app.
ANDROID_FLOOR = 2026121006
ANDROID_MAX = 2100000000         # Google Play's ceiling for versionCode
SEP = " · "
DEPLOYS = ".github/workflows/site-and-backend.yml"     # a push to main deploys when it touches a path listed here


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


def stamp() -> int:
    """yyyymmddHH in UTC, the build number both phone platforms use."""
    return int(time.strftime("%Y%m%d%H", time.gmtime()))


def android_code(last: int | None = None) -> int:
    """This build's versionCode: the hour stamp, but always above the floor and the last released code."""
    code = max(stamp(), ANDROID_FLOOR + 1, (last or 0) + 1)
    if code > ANDROID_MAX:
        raise ValueError(f"versionCode {code} is above Google Play's ceiling {ANDROID_MAX}")
    return code


def collect() -> dict:
    v = {"product": product(), "site": site_seq(ROOT / "web"), "ext": ext_version(ROOT / "extension"),
         "commit": commit(), "ai": ai_fingerprint(ROOT / "ai"), "built": time.strftime("%Y-%m-%dT%H:%MZ", time.gmtime()),
         "ios": ios_config()}
    if os.environ.get("VERSION_CODE"):
        v["android"] = {"version": os.environ.get("VERSION_NAME", ""), "code": int(os.environ["VERSION_CODE"])}
    v["line"] = line(v)
    return v


def page_drift() -> list[str]:
    """Pages whose build meta names another seq than index.html (room, house and cassette said seq 99 for weeks)."""
    seq, out = site_seq(ROOT / "web"), []
    for page in sorted((ROOT / "web").glob("*.html")):
        m = re.search(r'<meta name="scenapse-build" content="V3 seq (\d+)"', page.read_text(encoding="utf-8"))
        if m and seq is not None and int(m.group(1)) != seq:
            out.append(f"web/{page.name} says seq {m.group(1)}, index.html says {seq}")
    return out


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


def _git(*args: str) -> str:
    return subprocess.run(["git", "-C", str(ROOT), *args], capture_output=True, text=True, timeout=60).stdout


def _show(sha: str, path: str) -> bytes | None:
    r = subprocess.run(["git", "-C", str(ROOT), "show", f"{sha}:{path}"], capture_output=True, timeout=60)
    return r.stdout if r.returncode == 0 else None


def _ai_at(sha: str) -> str | None:
    """ai_fingerprint() for a past commit: same files (top level of ai/agents/*.py and ai/evals/prompts/*.md), same rule."""
    names = []
    for line in _git("ls-tree", "--name-only", sha, "ai/agents/", "ai/evals/prompts/").splitlines():
        d, _, f = line.rpartition("/")
        if (d == "ai/agents" and f.endswith(".py")) or (d == "ai/evals/prompts" and f.endswith(".md")):
            names.append(line)
    if not names:
        return None
    h = hashlib.sha256()
    for n in sorted(names, key=lambda n: Path(n).relative_to("ai").as_posix()):
        h.update(Path(n).relative_to("ai").as_posix().encode() + b"\0" + (_show(sha, n) or b"").replace(b"\r\n", b"\n") + b"\0")
    return h.hexdigest()[:8]


def history(ref: str = "HEAD", github: bool = False) -> list[dict]:
    rows = []
    for line in _git("log", "--first-parent", "--reverse", "--format=%H%x09%cI%x09%s", ref).splitlines():
        sha, when, subj = line.split("\t", 2)
        idx = _show(sha, "web/index.html")
        m = re.search(rb'<meta name="scenapse-build" content="V3 seq (\d+)"', idx or b"")
        man = _show(sha, "extension/manifest.json")
        try:
            ext = json.loads(man)["version"] if man else None
        except ValueError:
            ext = None
        ver = _show(sha, "VERSION")
        xc = (_show(sha, "ios/Config/Scenapse.xcconfig") or b"").decode("utf-8", "replace")
        build = (re.search(r"^CURRENT_PROJECT_VERSION\s*=\s*(\S+)", xc, re.M) or [None, None])[1]
        pr = re.match(r"Merge pull request #(\d+)", subj)
        rows.append({"sha": sha[:7], "when": when, "pr": int(pr.group(1)) if pr else None, "subject": subj,
                     "product": ver.decode().strip() if ver else None, "site": int(m.group(1)) if m else None,
                     "ext": ext, "ios_build": build, "ai": _ai_at(sha)})
    if github:
        titles = {}
        try:
            out = subprocess.run(["gh", "api", "repos/{owner}/{repo}/pulls?state=all&per_page=100", "--jq",
                                  ".[] | [.number, .title] | @tsv"], capture_output=True, text=True, timeout=60, cwd=ROOT).stdout
            titles = {int(a): b for a, b in (l.split("\t", 1) for l in out.splitlines() if "\t" in l)}
        except (OSError, subprocess.SubprocessError, ValueError):
            pass
        for r in rows:
            if r["pr"] in titles:
                r["title"] = titles[r["pr"]]
            try:
                out = subprocess.run(["gh", "api", f"repos/{{owner}}/{{repo}}/commits/{r['sha']}/check-runs?per_page=100",
                                      "--jq", '.check_runs[] | select(.name=="deploy") | .conclusion'],
                                     capture_output=True, text=True, timeout=60, cwd=ROOT).stdout.split()
                r["deploy"] = out[0] if out else "none"
            except (OSError, subprocess.SubprocessError):
                r["deploy"] = "?"
    for r in rows:                         # a title that names another seq or extension than the files hold
        t = r.get("title") or r["subject"]
        bad = []
        s = re.findall(r"seqs? (\d+)(?: to (\d+))?", t, re.I)
        if s and r["site"] is not None:
            hi = int(s[-1][1] or s[-1][0])
            if hi != r["site"]:
                bad.append(f"title says seq {hi}, index.html has {r['site']}")
        e = re.search(r"[Ee]xtension (\d+\.\d+\.\d+)", t)
        if e and r["ext"] and e.group(1) != r["ext"]:
            bad.append(f"title says extension {e.group(1)}, manifest has {r['ext']}")
        r["mismatch"] = "; ".join(bad)
    return rows


def eastern(iso: str) -> str:
    """A git date with any offset (%cI) as US Eastern "YYYY-MM-DD HH:MM", the docs' time zone (docs/AGENTS.md).
    Commits made in the cloud carry +00:00 and laptop ones -05:00, so the offset must be applied, never cut off."""
    dt = datetime.fromisoformat(iso.strip().replace("Z", "+00:00"))
    try:
        from zoneinfo import ZoneInfo
        local = dt.astimezone(ZoneInfo("America/New_York"))
    except (ImportError, KeyError, OSError, ValueError):
        # No time zone database (Windows without tzdata): the US rule since 2007. Daylight time runs from the
        # second Sunday of March, 2 AM EST (07:00 UTC), to the first Sunday of November, 2 AM EDT (06:00 UTC).
        u = dt.astimezone(timezone.utc)
        start = datetime(u.year, 3, 8, 7, tzinfo=timezone.utc)
        start += timedelta(days=(6 - start.weekday()) % 7)
        end = datetime(u.year, 11, 1, 6, tzinfo=timezone.utc)
        end += timedelta(days=(6 - end.weekday()) % 7)
        local = u + timedelta(hours=-4 if start <= u < end else -5)
    return local.strftime("%Y-%m-%d %H:%M")


def history_md(rows: list[dict]) -> str:
    out = ["| Merged (US Eastern) | PR | Commit | Product | Site seq | Extension | iOS build | ai | Deploy | Title |",
           "|---|---|---|---|---|---|---|---|---|---|"]
    prev: dict = {}
    for r in rows:
        def cell(k):
            v = r.get(k)
            s = "" if v is None else str(v)
            return f"**{s}**" if prev and v is not None and prev.get(k) != v else s
        when = eastern(r["when"])
        title = (r.get("title") or r["subject"]).replace("|", "/")
        if r["mismatch"]:
            title += f" (check: {r['mismatch']})"
        out.append(f"| {when} | {r['pr'] or ''} | {r['sha']} | {cell('product')} | {cell('site')} | {cell('ext')} | "
                   f"{cell('ios_build')} | {cell('ai')} | {r.get('deploy', '')} | {title} |")
        prev = r
    return "\n".join(out) + "\n\nBold = changed in that merge. Rebuilt from git by `python3 tools/versions.py history --github`.\n"


def _ver_tuple(v: str | None) -> tuple:
    return tuple(int(x) for x in re.findall(r"\d+", v or ""))


# files that are not in the extension zip (same rule as the zip step in .github/workflows/extension.yml)
SHIPPED_EXT_IGNORE = re.compile(r"^extension/(README\.md|.*\.src\.html|.*\.py)$")


def bumps(base: str) -> tuple[list[str], list[str]]:
    """(errors, warnings) for the change from base to the checkout."""
    errs, warns = [], []
    changed = [f for f in _git("diff", "--name-only", base, "HEAD").splitlines() if f]
    def at(path):
        b = _show(base, path)
        return b.decode("utf-8", "replace") if b is not None else None
    old_ext = None
    m = at("extension/manifest.json")
    if m:
        try:
            old_ext = ".".join(str(json.loads(m)["version"]).split(".")[:3])
        except (ValueError, KeyError):
            old_ext = None
    new_ext = ext_version(ROOT / "extension")
    ext_files = [f for f in changed if f.startswith("extension/") and not SHIPPED_EXT_IGNORE.match(f)]
    if old_ext and new_ext:
        if _ver_tuple(new_ext) < _ver_tuple(old_ext):
            errs.append(f"extension version went down: {old_ext} -> {new_ext}")
        elif ext_files and _ver_tuple(new_ext) == _ver_tuple(old_ext):
            errs.append(f"extension files changed ({len(ext_files)}) but manifest.json is still {new_ext}: raise it, "
                        "or testers cannot tell the new extension from the old one")
    om = re.search(r'<meta name="scenapse-build" content="V3 seq (\d+)"', at("web/index.html") or "")
    old_seq, new_seq = (int(om.group(1)) if om else None), site_seq(ROOT / "web")
    if old_seq is not None and new_seq is not None:
        if new_seq < old_seq:
            errs.append(f"site seq went down: {old_seq} -> {new_seq}")
        elif new_seq == old_seq and any(f.startswith("web/") for f in changed):
            warns.append(f"web/ changed but the site is still seq {new_seq}: the commit tells these builds apart")
    ov = (at("VERSION") or "").strip()
    if ov and _ver_tuple(product()) < _ver_tuple(ov):
        errs.append(f"VERSION went down: {ov} -> {product()}")
    xc = at("ios/Config/Scenapse.xcconfig") or ""
    ob = (re.search(r"^CURRENT_PROJECT_VERSION\s*=\s*(\d+)", xc, re.M) or [None, None])[1]
    nb = ios_config()["build"]
    if ob and nb and nb.isdigit() and int(nb) < int(ob):
        errs.append(f"iOS build number went down: {ob} -> {nb}")
    return errs, warns


def deploy_paths() -> list[str]:
    """The paths that start a deploy, read from the workflow itself (on: push: paths), so there is one list."""
    try:
        t = (ROOT / DEPLOYS).read_text(encoding="utf-8")
    except OSError:
        return []
    m = re.search(r"^  push:\n(?:    .*\n)*?    paths:\n((?:      - .*\n)+)", t, re.M)
    return [p.strip().strip("\"'") for p in re.findall(r"^      - (.+)$", m[1], re.M)] if m else []


def not_deployed(since: str) -> float | None:
    """When the newest commit on main after `since` that should deploy was made; 0 if none has; None if git cannot tell
    (a commit it does not know, a checkout without history, no path list)."""
    paths = deploy_paths()
    if not paths or not re.fullmatch(r"[0-9a-f]{7,40}", since):
        return None
    r = subprocess.run(["git", "-C", str(ROOT), "log", "-1", "--first-parent", "--format=%ct", f"{since}..HEAD", "--",
                        *(f":(glob){p}" for p in paths)], capture_output=True, text=True, timeout=60)
    return None if r.returncode else float(r.stdout.strip() or 0)


def live(url: str, want: str = "", wait: int = 0, drift_h: float = 0) -> tuple[bool, str]:
    import urllib.request
    url = url.rstrip("/") + "/api/version"
    deadline, last = time.time() + wait, ""
    while True:
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"Cache-Control": "no-cache"}), timeout=20) as r:
                v = json.loads(r.read().decode("utf-8"))
            last = f"live: {v.get('line')} commit {v.get('commit') or 'unknown'} ai {v.get('ai')}"
            if want and str(v.get("commit") or "") == want[:7]:
                return True, last
            if not want and not drift_h:
                return True, last
        except Exception as e:                      # noqa: BLE001  (any network failure is just "not yet")
            last = f"live: no answer from {url} ({e})"
            v = None
        if want and time.time() < deadline:
            time.sleep(10)
            continue
        break
    if want:
        return False, last + f" (expected commit {want[:7]})"
    if drift_h and v is not None:
        here = commit()
        if os.environ.get("DEPLOY_FREEZE") == "1":
            return True, last + " (deploy freeze on: not compared)"
        if (v.get("commit") or "") == here:
            return True, last + " (same as this checkout)"
        made = not_deployed(str(v.get("commit") or ""))
        if made == 0:
            return True, last + f" (main is {here}, but nothing that deploys changed since the live commit)"
        if made is None:                            # cannot tell what changed: judge by main's latest commit
            made = int(_git("log", "-1", "--format=%ct").strip() or time.time())
        age_h = (time.time() - made) / 3600
        if age_h > drift_h:
            return False, last + f" but main is {here}, merged {age_h:.0f} h ago and still not live"
        return True, last + f" (main {here} merged {age_h:.1f} h ago: deploy may still be running)"
    return v is not None, last


def latest_json(android_file: str, live_url: str = "") -> dict:
    """latest.json for the apps' "Update available" (backend/get_api.py /api/app/latest reads it)."""
    a = json.loads(Path(android_file).read_text(encoding="utf-8"))
    code, name = int(a["version_code"]), str(a["version_name"])
    if not (ANDROID_FLOOR < code < ANDROID_MAX) or len(name) > 40:
        raise ValueError(f"not an Android release: {a}")
    out = {}
    if live_url:
        import urllib.request
        try:
            with urllib.request.urlopen(live_url.rstrip("/") + "/api/app/latest", timeout=20) as r:
                live_now = json.loads(r.read().decode("utf-8"))
            if isinstance(live_now, dict) and isinstance(live_now.get("ios"), dict):
                out["ios"] = live_now["ios"]
        except Exception:                           # noqa: BLE001  (no live file: there is no iPhone part to keep)
            pass
    out["android"] = {"version_code": code, "version_name": name, "url": "/download/scenapse.apk"}
    return out


def main(argv: list[str]) -> int:
    cmd = argv[1] if len(argv) > 1 else "json"
    if cmd == "json":
        print(json.dumps(collect(), indent=2))
    elif cmd == "line":
        print(collect()["line"])
    elif cmd == "write":
        args = [a for a in argv[2:] if not a.startswith("--")]
        out = Path(args[0]) if args else ROOT / "web" / "version.json"
        v = collect()
        v.pop("android", None)          # the site does not know which phone build a visitor has
        out.write_text(json.dumps(v, indent=1) + "\n", encoding="utf-8")
        # every page carries the same build meta as index.html (room, house and cassette said "seq 99" for weeks,
        # and bug reports read it): fixed here in the build, so a page added later cannot drift either
        fixed = []
        if v["site"] is not None and "--pages" in argv:
            for page in sorted((ROOT / "web").glob("*.html")):
                s = page.read_text(encoding="utf-8")
                n = re.sub(r'<meta name="scenapse-build" content="V3 seq \d+">', f'<meta name="scenapse-build" content="V3 seq {v["site"]}">', s)
                if n != s:
                    page.write_text(n, encoding="utf-8")
                    fixed.append(page.name)
        print(f"{out}: {v['line']} (commit {v['commit'] or '?'}, ai {v['ai'] or '?'})" + (f"; build meta set on {', '.join(fixed)}" if fixed else ""))
    elif cmd == "android-env":
        last = int(os.environ["LAST_CODE"]) if os.environ.get("LAST_CODE", "").isdigit() else None
        code = android_code(last)
        name = f"{product()} ({code})"
        if "--ps" in argv:
            print(f'$env:VERSION_CODE="{code}"; $env:VERSION_NAME="{name}"')
        else:
            print(f"VERSION_CODE={code}\nVERSION_NAME={name}")
    elif cmd == "ios-stamp":
        p = ROOT / "ios" / "Config" / "Scenapse.xcconfig"
        t = p.read_text(encoding="utf-8")
        old = ios_config()["build"]
        build = os.environ.get("IOS_BUILD") or str(max(stamp(), int(old) + 1 if old and old.isdigit() else 0))
        t = re.sub(r"^MARKETING_VERSION\s*=.*$", f"MARKETING_VERSION = {product()}", t, flags=re.M)
        t = re.sub(r"^CURRENT_PROJECT_VERSION\s*=.*$", f"CURRENT_PROJECT_VERSION = {build}", t, flags=re.M)
        p.write_text(t, encoding="utf-8")
        print(f"iOS {product()} ({build})")
    elif cmd == "latest-json":
        if len(argv) < 3:
            print("usage: versions.py latest-json <latest-android.json> [live url]")
            return 2
        print(json.dumps(latest_json(argv[2], argv[3] if len(argv) > 3 else ""), indent=1))
    elif cmd == "history":
        args = [a for a in argv[2:] if not a.startswith("--")]
        rows = history(args[0] if args else "HEAD", "--github" in argv)
        print(json.dumps(rows, indent=1) if "--json" in argv else history_md(rows))
    elif cmd == "bumps":
        if len(argv) < 3:
            print("usage: versions.py bumps <base commit>")
            return 2
        errs, warns = bumps(argv[2])
        for w in warns:
            print("::warning::" + w)
        for e in errs:
            print("::error::" + e)
        if not errs:
            print("version bumps ok" + (f" ({len(warns)} warning)" if warns else ""))
        return 1 if errs else 0
    elif cmd == "live":
        rest, opts, i = [], {}, 2
        while i < len(argv):
            if argv[i] in ("--wait", "--drift") and i + 1 < len(argv):
                opts[argv[i]] = argv[i + 1]
                i += 2
            else:
                rest.append(argv[i])
                i += 1
        if not rest:
            print("usage: versions.py live <url> [commit] [--wait S] [--drift H]")
            return 2
        ok, msg = live(rest[0], rest[1] if len(rest) > 1 else "", int(opts.get("--wait", 0)), float(opts.get("--drift", 0)))
        print(msg if ok else "::error::" + msg)
        return 0 if ok else 1
    elif cmd == "check":
        bad = check()
        for w in page_drift():
            print("::warning::" + w + " (bug reports from that page carry the wrong seq; CI's write --pages fixes the served copy)")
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
