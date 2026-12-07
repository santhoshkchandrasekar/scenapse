"""The API contract: older apps and extensions must keep working after every backend deploy.

  python tools/api_contract.py check    compare the backend with contracts/api-v1.json (CI runs this)
  python tools/api_contract.py update   record new routes after an additive change

The rule is additive only. Allowed: new routes, new optional parameters, new response fields.
Refused: removing a route or method, adding a required parameter, removing a parameter the
snapshot lists. A change that must break goes under a new path (/api/v2/...), and the old route
stays until no installed app uses it.
"""
import json, os, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SNAP = ROOT / "contracts" / "api-v1.json"


def current():
    os.environ.setdefault("SCENAPSE_DATA", tempfile.mkdtemp(prefix="contract-"))
    sys.path.insert(0, str(ROOT / "backend"))
    import app as backend  # noqa
    out = {}
    for path, item in backend.app.openapi()["paths"].items():
        for method, op in item.items():
            if method not in ("get", "post", "put", "patch", "delete"):
                continue
            params = {p["name"]: bool(p.get("required")) for p in op.get("parameters", [])}
            out[f"{method.upper()} {path}"] = {"params": dict(sorted(params.items()))}
    return dict(sorted(out.items()))


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else "check"
    now = current()
    if mode == "update":
        SNAP.write_text(json.dumps(now, indent=1) + "\n")
        print(f"recorded {len(now)} routes in {SNAP.relative_to(ROOT)}")
        return 0
    old = json.loads(SNAP.read_text())
    broken = []
    for route, spec in old.items():
        if route not in now:
            broken.append(f"removed: {route}")
            continue
        for name in spec["params"]:
            if name not in now[route]["params"]:
                broken.append(f"parameter removed: {route} {name}")
        for name, required in now[route]["params"].items():
            if required and not spec["params"].get(name, False):
                broken.append(f"parameter now required: {route} {name}")
    added = [r for r in now if r not in old]
    for b in broken:
        print("BREAKS OLDER APPS  " + b)
    if added:
        print(f"{len(added)} new route(s) not recorded yet (fine): run  python tools/api_contract.py update")
    print("contract " + ("BROKEN" if broken else "ok") + f": {len(old)} recorded routes")
    return 1 if broken else 0


if __name__ == "__main__":
    sys.exit(main())
