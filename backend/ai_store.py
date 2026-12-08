"""Storage for AI work: jobs, stored lines, the Introspect transcript, Booth asks, Overdubs, Film Reader maps, caps.

Everything the agents write is stored here by slot and version, then announced on the outbox (cassette.ready for a
REelVIEW, view.updated for everything else), so clients read it with the routes in ai_api.py or by polling /v1/events.
Withheld lines are never stored as text a client can read: only their count and the reasons (in `work`, for audit).
"""
from __future__ import annotations

import json
import os
import sys
import time
from typing import Optional

import app as core

SCHEMA = """
create table if not exists ai_jobs(
  id integer primary key,
  kind text not null,
  viewer_id integer not null,
  watch_id integer,
  splice_id integer,
  ref_id integer,
  subject text,
  status text not null default 'queued',
  priority integer not null default 1,
  tries integer not null default 0,
  not_before_ms integer,
  payload text,
  error text,
  error_code text,
  created_ms integer not null,
  started_ms integer,
  finished_ms integer,
  ms integer,
  usage text
);
create index if not exists ai_jobs_open on ai_jobs(status, priority, created_ms);
create index if not exists ai_jobs_watch on ai_jobs(watch_id, kind);
create index if not exists ai_jobs_subject on ai_jobs(kind, subject);
create table if not exists ai_outputs(
  id integer primary key,
  viewer_id integer not null,
  watch_id integer,
  splice_id integer,
  slot text not null,
  version integer not null,
  final integer not null default 1,
  data text not null,
  work text,
  made_ms integer not null
);
create index if not exists ai_outputs_slot on ai_outputs(viewer_id, slot, watch_id, splice_id, version);
create table if not exists ai_introspect(
  watch_id integer primary key,
  viewer_id integer not null,
  status text not null,
  started_ms integer not null,
  ended_ms integer
);
create table if not exists ai_turns(
  id integer primary key,
  watch_id integer not null,
  viewer_id integer not null,
  n integer not null,
  question text not null,
  about text,
  asked_scenes text,
  answer text,
  declined integer,
  scenes text,
  asked_ms integer not null,
  answered_ms integer,
  unique(watch_id, n)
);
create table if not exists ai_asks(
  id integer primary key,
  viewer_id integer not null,
  watch_id integer,
  scope text not null,
  question text not null,
  status text not null,
  answer text,
  saved_ms integer,
  created_ms integer not null,
  done_ms integer
);
create table if not exists ai_overdubs(
  id integer primary key,
  viewer_id integer not null,
  watch_id integer not null,
  line_id text not null,
  words text not null,
  scenes text,
  created_ms integer not null
);
create table if not exists ai_films(
  id integer primary key,
  norm text not null,
  title text not null,
  data text not null,
  source text,
  made_ms integer not null
);
"""

# Per viewer per day (UTC), and for the whole server per hour. A cap reached returns 429 with a plain sentence.
CAPS = {"reelview": 6, "introspect": 40, "booth": 30, "rack_line": 10, "splice_lines": 10, "film_reader": 4, "mixtapes": 10,
        "pencil_call": 10}
SERVER_PER_HOUR = int(os.environ.get("SCENAPSE_AI_PER_HOUR", "150"))
INTERACTIVE = {"introspect", "booth"}          # a viewer is waiting on the screen: these jump the queue


def init() -> None:
    with core.db() as con:
        con.executescript(SCHEMA)
        # a server restart leaves no job half run: anything running goes back in the queue
        con.execute("update ai_jobs set status='queued' where status='running'")


def jdump(x) -> str:
    return json.dumps(x, separators=(",", ":"), ensure_ascii=False)


def jload(s, default=None):
    try:
        return json.loads(s) if s else default
    except ValueError:
        return default


def used_today(con, viewer_id: int, kind: str) -> int:
    day = int(time.time() // 86400) * 86400_000
    # The server's own retry of withheld places (payload.auto) is not the viewer's doing and does not use up their day.
    return con.execute("select count(*) from ai_jobs where viewer_id=? and kind=? and created_ms>=? and status!='cancelled' "
                       "and payload not like '%\"auto\": true%' and payload not like '%\"auto\":true%'",
                       (viewer_id, kind, day)).fetchone()[0]


def check_cap(con, viewer_id: int, kind: str) -> Optional[str]:
    if used_today(con, viewer_id, kind) >= CAPS.get(kind, 20):
        return "That's all the AI work for today on this account. It starts again tomorrow."
    hour = core.now_ms() - 3600_000
    if con.execute("select count(*) from ai_jobs where created_ms>=?", (hour,)).fetchone()[0] >= SERVER_PER_HOUR:
        return "Scenapse is busy. Try again in a few minutes."
    # Dollar ceiling for the whole server (SCENAPSE_AI_USD_PER_DAY on the host; unset = none). See guard_api.py.
    guard = sys.modules.get("guard_api")
    if guard is not None and guard.ai_over_budget(con):
        return "Scenapse has done all its AI work for today. It starts again tomorrow."
    return None


def enqueue(con, kind: str, viewer_id: int, payload: dict, watch_id=None, splice_id=None, ref_id=None, subject=None) -> int:
    """subject: what the job is about when that is not a Watch or a Splice (a film's key for the Film Reader)."""
    pr = 0 if kind in INTERACTIVE else 1
    cur = con.execute("insert into ai_jobs(kind, viewer_id, watch_id, splice_id, ref_id, subject, priority, payload, created_ms) "
                      "values(?,?,?,?,?,?,?,?,?)", (kind, viewer_id, watch_id, splice_id, ref_id, subject, pr, jdump(payload), core.now_ms()))
    return cur.lastrowid


def open_job(con, kind: str, watch_id=None, splice_id=None, viewer_id=None, ref_id=None, subject=None):
    q = "select * from ai_jobs where kind=? and status in ('queued','running')"
    args: list = [kind]
    for col, v in (("watch_id", watch_id), ("splice_id", splice_id), ("viewer_id", viewer_id), ("ref_id", ref_id), ("subject", subject)):
        if v is not None:
            q += f" and {col}=?"
            args.append(v)
    return con.execute(q + " order by id desc limit 1", args).fetchone()


def last_job(con, kind: str, watch_id=None, splice_id=None, viewer_id=None, subject=None):
    q, args = "select * from ai_jobs where kind=?", [kind]
    for col, v in (("watch_id", watch_id), ("splice_id", splice_id), ("viewer_id", viewer_id), ("subject", subject)):
        if v is not None:
            q += f" and {col}=?"
            args.append(v)
    return con.execute(q + " order by id desc limit 1", args).fetchone()


def store(con, viewer_id: int, slot: str, data: dict, work: Optional[dict] = None, final: bool = True,
          watch_id=None, splice_id=None) -> int:
    """A new version of one slot. Returns the version."""
    r = con.execute("select coalesce(max(version), 0) + 1 from ai_outputs where viewer_id=? and slot=? and "
                    "coalesce(watch_id, -1)=coalesce(?, -1) and coalesce(splice_id, -1)=coalesce(?, -1)",
                    (viewer_id, slot, watch_id, splice_id)).fetchone()[0]
    data = dict(data, version=r)
    con.execute("insert into ai_outputs(viewer_id, watch_id, splice_id, slot, version, final, data, work, made_ms) values(?,?,?,?,?,?,?,?,?)",
                (viewer_id, watch_id, splice_id, slot, r, 1 if final else 0, jdump(data), jdump(work) if work else None, core.now_ms()))
    return r


def latest(con, viewer_id: int, slot: str, watch_id=None, splice_id=None):
    r = con.execute("select * from ai_outputs where viewer_id=? and slot=? and coalesce(watch_id, -1)=coalesce(?, -1) "
                    "and coalesce(splice_id, -1)=coalesce(?, -1) order by version desc limit 1",
                    (viewer_id, slot, watch_id, splice_id)).fetchone()
    return r


def latest_data(con, viewer_id: int, slot: str, watch_id=None, splice_id=None) -> Optional[dict]:
    r = latest(con, viewer_id, slot, watch_id, splice_id)
    return jload(r["data"]) if r else None
