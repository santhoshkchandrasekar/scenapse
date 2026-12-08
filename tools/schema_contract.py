#!/usr/bin/env python3
"""The live database must survive every deploy.

The server keeps everything in one SQLite file on the host's volume. New code meets that OLD file, not a fresh one.
`create table if not exists` does nothing to a table that already exists, so a column added only to the create
statement works on every laptop and in every test (fresh database) and fails on the live site alone.

  python tools/schema_contract.py check    CI. Builds a database the way the last recorded release left it
        (contracts/schema-v1.json), starts the current server code on it, and compares it with a brand-new database.
        Fails when the upgraded one lacks a table or column the new one has (a missing "alter table" step), or when
        a table or column that held people's data is gone.
  python tools/schema_contract.py update   Record the current schema as the released one. Run it after a deploy.
"""
from __future__ import annotations

import importlib
import json
import os
import sqlite3
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SNAP = ROOT / "contracts" / "schema-v1.json"
BACKEND = ROOT / "backend"


def boot(seed_sql: list[str] | None = None) -> dict:
    """Start the server code on a database (empty, or built from seed_sql) and read back its shape."""
    data = Path(tempfile.mkdtemp(prefix="schema-"))
    if seed_sql:
        con = sqlite3.connect(data / "scenapse.db")
        for stmt in seed_sql:
            con.execute(stmt)
        con.commit()
        con.close()
    os.environ["SCENAPSE_DATA"] = str(data)
    os.environ.setdefault("SCENAPSE_AI_FAKE", "1")
    if str(BACKEND) not in sys.path:
        sys.path.insert(0, str(BACKEND))
    for name in [m for m, mod in list(sys.modules.items()) if getattr(mod, "__file__", None) and str(BACKEND) in str(mod.__file__)]:
        sys.modules.pop(name)
    app = importlib.import_module("app")
    if hasattr(app, "init_db"):
        app.init_db()
    con = sqlite3.connect(data / "scenapse.db")
    tables = {}
    sql = []
    for name, stmt in con.execute("select name, sql from sqlite_master where type='table' and name not like 'sqlite_%' order by name"):
        tables[name] = {r[1]: {"type": (r[2] or "").lower(), "notnull": bool(r[3]), "default": r[4], "pk": bool(r[5])}
                        for r in con.execute(f"pragma table_info({name})")}
        sql.append(stmt)
    con.close()
    return {"tables": tables, "sql": sql}


def check() -> int:
    if not SNAP.exists():
        print("FAIL: no recorded schema. Run: python tools/schema_contract.py update")
        return 1
    old = json.loads(SNAP.read_text(encoding="utf-8"))
    bad = []
    try:
        upgraded = boot(old["sql"])["tables"]
    except Exception as e:                                # the new code cannot even start on the released database
        print(f"FAIL: the server does not start on the released database: {type(e).__name__}: {e}")
        return 1
    fresh = boot()["tables"]
    for t, cols in sorted(fresh.items()):
        if t not in upgraded:
            bad.append(f"table {t} exists in a new database but is not created on the live one")
            continue
        for c in sorted(set(cols) - set(upgraded[t])):
            bad.append(f"{t}.{c} exists in a new database but the live one would not get it: add an 'alter table {t} add column {c} ...' "
                       f"step where the tables are created")
    for t, cols in sorted(old["tables"].items()):
        if t not in upgraded:
            bad.append(f"table {t} held data in the released version and is gone")
            continue
        for c in sorted(set(cols) - set(upgraded[t])):
            bad.append(f"{t}.{c} held data in the released version and is gone")
        for c, d in sorted(cols.items()):
            now = upgraded[t].get(c)
            if now and now["type"] != d["type"]:
                bad.append(f"{t}.{c} changed type from {d['type']} to {now['type']}")
    new_tables = sorted(set(fresh) - set(old["tables"]))
    new_cols = sorted(f"{t}.{c}" for t in fresh if t in old["tables"] for c in set(fresh[t]) - set(old["tables"][t]))
    if new_tables or new_cols:
        print("note: new since the recorded release: " + ", ".join(new_tables + new_cols))
    for b in bad:
        print("FAIL: " + b)
    print("schema contract: " + (f"{len(bad)} problem(s)" if bad else f"ok ({len(fresh)} tables; the released database upgrades cleanly)"))
    return 1 if bad else 0


def update() -> int:
    now = boot()
    SNAP.parent.mkdir(exist_ok=True)
    SNAP.write_text(json.dumps({"about": "The database as the last recorded release left it. tools/schema_contract.py builds this, "
                                         "runs the current code on it, and checks nothing is missing. Do not edit by hand.",
                                "tables": now["tables"], "sql": now["sql"]}, indent=1, sort_keys=True) + "\n", encoding="utf-8")
    print(f"recorded {len(now['tables'])} tables in {SNAP.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(update() if (sys.argv[1:] or ["check"])[0] == "update" else check())
