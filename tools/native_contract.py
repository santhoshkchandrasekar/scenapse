#!/usr/bin/env python3
"""Screens and native code must agree, on both phones.

The phone apps' screens are web pages that call native code ("WireRecorder.start", "WireSpeech.stop") and listen
for native events ("status", "knock"). The screens update over the air (docs/UPDATES.md); the native code only
changes when someone installs a new app. So a screen that calls a method the installed app does not have breaks
that app in people's pockets. This check makes that impossible to ship by accident.

  python tools/native_contract.py check     CI. Fails when:
        * a screen calls a native method, unguarded, that the app at level `min_native` does not promise;
        * a screen listens for an event neither that app nor the current code sends;
        * a method promised at a shipped level has been removed from the native code;
        * the iPhone page shim offers a method the Swift side does not handle (or the reverse).
  python tools/native_contract.py update    Record what the current native code offers as the promise for its
        NATIVE_LEVEL (contracts/native-v1.json). Run it when you ship a new native build: raise NATIVE_LEVEL in
        both apps first if you added methods, then, after people have the build, raise min_native in
        web/app-bundle.json.
  python tools/native_contract.py show      Print what was found.

A call counts as guarded when the same file tests the method first: `if (R.foo)`, `R.foo && R.foo()`, `R.foo ? ..`,
`typeof R.foo`. Guarded calls are how new screens stay safe on old apps.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SNAP = ROOT / "contracts" / "native-v1.json"
ANDROID_SRC = ROOT / "android" / "android" / "app" / "src" / "main" / "java"
IOS_SRC = ROOT / "ios" / "Scenapse"
SCREENS = {"android": [ROOT / "web", ROOT / "android" / "web-app"], "ios": [ROOT / "web", ROOT / "ios" / "web-app"]}
SKIP_DIRS = {"app-bundle", "v13", "node_modules", "www"}
# Capacitor gives every plugin these on Android; the iPhone shim defines them itself.
BUILT_IN = {"addListener", "removeAllListeners", "removeListener"}


def android_native() -> dict:
    out: dict = {}
    for f in ANDROID_SRC.rglob("*.java"):
        s = f.read_text(encoding="utf-8", errors="replace")
        m = re.search(r'@CapacitorPlugin\s*\((?:[^)]|\n)*?name\s*=\s*"(\w+)"', s)
        if not m:
            continue
        p = out.setdefault(m.group(1), {"methods": set(), "events": set()})
        p["methods"] |= set(re.findall(r"@PluginMethod(?:\([^)]*\))?\s*(?://[^\n]*\n\s*)?public\s+void\s+(\w+)\s*\(", s))
        p["events"] |= set(re.findall(r'notifyListeners\(\s*"(\w+)"', s))
    # events can be sent from helper classes on a plugin's behalf: Plugins.link(...) style helpers
    for f in ANDROID_SRC.rglob("*.java"):
        s = f.read_text(encoding="utf-8", errors="replace")
        if "@CapacitorPlugin" in s:
            continue
        for ev in re.findall(r'notifyListeners\(\s*"(\w+)"', s):
            for p in out.values():
                p["events"].add(ev)
    return out


def _switch_cases(body: str) -> set:
    names: set = set()
    for line in re.findall(r"^\s*case\s+(\"[^:]*):", body, flags=re.M):
        names |= set(re.findall(r'"(\w+)"', line))
    return names


def _func_body(s: str, name: str) -> str:
    m = re.search(r"func\s+" + name + r"\s*\(", s)
    if not m:
        return ""
    i = s.index("{", m.end())
    depth, j = 0, i
    while j < len(s):
        depth += s[j] == "{"
        depth -= s[j] == "}"
        if depth == 0:
            break
        j += 1
    return s[i:j]


def ios_native() -> tuple[dict, dict]:
    """(what Swift handles, what the injected page shim offers to the screens)."""
    f = IOS_SRC / "Web" / "WireBridge.swift"
    if not f.exists():
        return {}, {}
    s = f.read_text(encoding="utf-8", errors="replace")
    handled = {"WireRecorder": {"methods": _switch_cases(_func_body(s, "handle")), "events": set()},
               "WireSpeech": {"methods": _switch_cases(_func_body(s, "speechCall")), "events": set()}}
    for g in IOS_SRC.rglob("*.swift"):
        if "www" in g.parts:
            continue
        t = g.read_text(encoding="utf-8", errors="replace")
        for ev, plug in re.findall(r'\bemit\??\(\s*"(\w+)"[^\n]*?(?:plugin:\s*"(\w+)")?', t):
            m = re.search(r'\bemit\??\(\s*"' + ev + r'"[^\n]*plugin:\s*"(\w+)"', t)
            plug = m.group(1) if m else ("WireSpeech" if "Speech" in g.name else "WireRecorder")
            handled.setdefault(plug, {"methods": set(), "events": set()})["events"].add(ev)
    shim = {name: set(re.findall(r'"(\w+)"', lst))
            for name, lst in re.findall(r'plugin\(\s*"(\w+)"\s*,\s*\[([^\]]*)\]', s)}
    return handled, shim


def native_level(platform: str) -> int:
    pats = [(ANDROID_SRC, "*.java", r"NATIVE_LEVEL\s*=\s*(\d+)")] if platform == "android" else \
           [(IOS_SRC, "*.swift", r"(?:NATIVE_LEVEL|nativeLevel)\s*(?::\s*Int\s*)?=\s*(\d+)")]
    for base, glob, pat in pats:
        for f in base.rglob(glob):
            if "www" in f.parts:
                continue
            m = re.search(pat, f.read_text(encoding="utf-8", errors="replace"))
            if m:
                return int(m.group(1))
    return 0


def screen_use(platform: str) -> dict:
    """{plugin: {"calls": {method: {"files": [...], "guarded": bool}}, "listens": {event: [files]}}}"""
    out: dict = {}
    files = []
    for base in SCREENS[platform]:
        for f in list(base.rglob("*.js")) + list(base.rglob("*.html")):
            if not SKIP_DIRS & set(f.relative_to(base).parts):
                files.append(f)
    for f in files:
        s = f.read_text(encoding="utf-8", errors="replace")
        if "Plugins" not in s:
            continue
        rel = str(f.relative_to(ROOT))
        aliases: dict = {}
        for var, plug in re.findall(r"(?<![\w$.])([A-Za-z_$][\w$]*)\s*=\s*[^;=\n]*\bPlugins\.(\w+)\b(?!\s*[.(])", s):
            aliases[var] = plug
        refs = [(plug, plug_expr) for plug_expr, plug in re.findall(r"((?:[\w$]+\.)*Plugins\.(\w+))", s)]
        targets = {re.escape(expr): plug for plug, expr in refs}
        targets.update({r"(?<![\w$.])" + re.escape(v): p for v, p in aliases.items()})
        for expr, plug in targets.items():
            use = out.setdefault(plug, {"calls": {}, "listens": {}})
            for m in re.finditer(expr + r"\.(\w+)\s*\(", s):
                meth = m.group(1)
                if meth in BUILT_IN:
                    if meth == "addListener":
                        ev = re.match(r'\s*"(\w+)"', s[m.end():])
                        if ev:
                            use["listens"].setdefault(ev.group(1), []).append(rel)
                    continue
                guard = re.search(expr + r"\." + meth + r"\s*(?:&&|\?|\))|typeof\s+" + expr + r"\." + meth + r"\b|!" + expr + r"\." + meth + r"\b", s)
                c = use["calls"].setdefault(meth, {"files": [], "guarded": True})
                if rel not in c["files"]:
                    c["files"].append(rel)
                c["guarded"] = c["guarded"] and bool(guard)
    return {p: u for p, u in out.items() if u["calls"] or u["listens"]}


def current() -> dict:
    ios_handled, ios_shim = ios_native()
    cur = {"android": {p: {"methods": sorted(v["methods"]), "events": sorted(v["events"])} for p, v in android_native().items()},
           "ios": {p: {"methods": sorted(v["methods"] & ios_shim.get(p, set())), "events": sorted(v["events"])} for p, v in ios_handled.items()}}
    return cur


def check() -> int:
    bad, notes = [], []
    cur = current()
    ios_handled, ios_shim = ios_native()
    for p in sorted(set(ios_handled) | set(ios_shim)):
        h, sh = ios_handled.get(p, {"methods": set()})["methods"], ios_shim.get(p, set())
        for m in sorted(sh - h):
            bad.append(f"ios: the page shim offers {p}.{m} but WireBridge.swift does not handle it")
        for m in sorted(h - sh):
            notes.append(f"ios: WireBridge.swift handles {p}.{m} but the page shim does not offer it to screens")
    snap = json.loads(SNAP.read_text(encoding="utf-8")) if SNAP.exists() else {"levels": {}}
    need = json.loads((ROOT / "web" / "app-bundle.json").read_text(encoding="utf-8"))["min_native"]
    for plat in ("android", "ios"):
        level = native_level(plat)
        if not level:
            bad.append(f"{plat}: NATIVE_LEVEL not found in the native code")
            continue
        if need.get(plat, 1) > level:
            bad.append(f"{plat}: web/app-bundle.json asks for native level {need[plat]} but the app in this repository is level {level}: "
                       f"no app could ever take these screens")
        # nothing promised at a shipped level may disappear
        for lv, promised in snap["levels"].items():
            if int(lv) > level:
                continue
            for plug, c in promised.get(plat, {}).items():
                gone = set(c["methods"]) - set(cur[plat].get(plug, {}).get("methods", []))
                for m in sorted(gone):
                    bad.append(f"{plat}: {plug}.{m} was promised at native level {lv} and is gone from the native code")
        promise = snap["levels"].get(str(need.get(plat, 1)), {}).get(plat)
        if promise is None:
            bad.append(f"{plat}: no recorded promise for native level {need.get(plat, 1)}. Run: python tools/native_contract.py update")
            continue
        for plug, use in sorted(screen_use(plat).items()):
            if plug not in cur[plat] and plug not in promise:
                continue                                      # a stock Capacitor plugin (SystemBars, ...): not ours to check
            have = set(promise.get(plug, {}).get("methods", []))
            events = set(promise.get(plug, {}).get("events", [])) | set(cur[plat].get(plug, {}).get("events", []))
            for meth, c in sorted(use["calls"].items()):
                if meth in have:
                    continue
                where = ", ".join(c["files"][:3])
                if c["guarded"]:
                    notes.append(f"{plat}: {plug}.{meth} is not in native level {need.get(plat, 1)}; the call is guarded ({where})")
                else:
                    bad.append(f"{plat}: screens call {plug}.{meth}() with no guard, and apps at native level {need.get(plat, 1)} "
                               f"do not have it ({where}). Guard the call (if ({plug[:1]}.{meth}) ...) or ship a native build first.")
            for ev, where in sorted(use["listens"].items()):
                if ev not in events:
                    bad.append(f"{plat}: screens wait for the {plug} event \"{ev}\" that the native code never sends ({', '.join(sorted(set(where))[:3])})")
        extra = {plug: sorted(set(c["methods"]) - set(promise.get(plug, {}).get("methods", []))) for plug, c in cur[plat].items()}
        for plug, ms in extra.items():
            if ms and need.get(plat, 1) == level:
                notes.append(f"{plat}: new in the native code since level {level} was recorded: {plug}.{', '.join(ms)}. Screens may call these "
                             f"only behind a guard until a build with them is in people's hands (then: update).")
    for n in notes:
        print("note: " + n)
    for b in bad:
        print("FAIL: " + b)
    print("native contract: " + (f"{len(bad)} problem(s)" if bad else "ok"))
    return 1 if bad else 0


def update() -> int:
    cur = current()
    snap = json.loads(SNAP.read_text(encoding="utf-8")) if SNAP.exists() else {
        "about": "What each native level of the phone apps promises to the screens: methods the screens may call and "
                 "events they may wait for. Written by tools/native_contract.py update. Never edit a shipped level by hand.",
        "levels": {}}
    for plat in ("android", "ios"):
        lv = str(native_level(plat))
        snap["levels"].setdefault(lv, {})[plat] = cur[plat]
        print(f"{plat}: recorded native level {lv}: " + "; ".join(f"{p} {len(c['methods'])} methods, {len(c['events'])} events" for p, c in cur[plat].items()))
    SNAP.parent.mkdir(exist_ok=True)
    SNAP.write_text(json.dumps(snap, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "check"
    if cmd == "show":
        print(json.dumps({"native": current(), "levels": {p: native_level(p) for p in ("android", "ios")},
                          "screens": {p: screen_use(p) for p in ("android", "ios")}}, indent=1, default=sorted))
        sys.exit(0)
    sys.exit(update() if cmd == "update" else check())
