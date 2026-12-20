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
from contextvars import ContextVar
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
create table if not exists ai_alerts(
  id integer primary key,
  viewer_id integer not null,
  kind text not null,              -- reelview_ready | splice_ready
  watch_id integer,
  splice_id integer,
  title text,
  created_ms integer not null,
  seen_ms integer
);
create unique index if not exists ai_alerts_one on ai_alerts(viewer_id, kind, coalesce(watch_id, -1), coalesce(splice_id, -1));
create table if not exists ai_splice_release(
  splice_id integer primary key,
  released_ms integer not null,
  why text                         -- all | cutoff | host
);
create table if not exists ai_films(
  id integer primary key,
  norm text not null,
  title text not null,
  data text not null,
  source text,
  made_ms integer not null
);
create table if not exists ai_traces(
  id integer primary key,
  job_id integer not null,
  kind text not null,
  n integer not null,               -- order of the call inside the job (all tries of a job, in order)
  try_n integer not null default 1,
  graph text,
  role text,
  model text,
  at_ms integer,
  ms integer,
  input_tokens integer,
  output_tokens integer,
  usd real,
  estimated integer,
  error text
);
create index if not exists ai_traces_job on ai_traces(job_id);
create index if not exists ai_traces_at on ai_traces(at_ms);
"""

# Provenance (agents prov.py): every stored AI output keeps the id of the job that made it and that job's provenance
# (prompt hashes, model per role, graph and code hashes, input hash). Added to tables that existed before, so the live
# database gets them by "alter table" (tools/schema_contract.py checks this).
PROV_COLUMNS = [("ai_jobs", "prov", "text"), ("ai_jobs", "outcome", "text"),
                ("ai_outputs", "job_id", "integer"), ("ai_outputs", "prov", "text"),
                ("ai_turns", "job_id", "integer"), ("ai_turns", "prov", "text"), ("ai_turns", "scenes_job_id", "integer"),
                ("ai_asks", "job_id", "integer"), ("ai_asks", "prov", "text"),
                ("ai_films", "job_id", "integer"), ("ai_films", "prov", "text")]
TRACE_KEEP_DAYS = int(os.environ.get("SCENAPSE_AI_TRACE_DAYS", "180"))

# The job whose result is being stored right now, and its provenance. ai_runner sets it around a handler; store() and
# the handlers in ai_api.py read it with stamp(). Outside a handler (plain code, no model) both are None.
CURRENT: ContextVar = ContextVar("ai_current_job", default=(None, None))


def stamp() -> tuple:
    """(job id, provenance JSON) of the AI job whose result is being stored, or (None, None)."""
    return CURRENT.get()

# Per viewer per day (UTC), and for the whole server per hour. A cap reached returns 429 with a plain sentence.
CAPS = {"reelview": 6, "introspect": 40, "booth": 30, "rack_line": 10, "splice_lines": 10, "film_reader": 4, "mixtapes": 10,
        "pencil_call": 10, "suggest_next": 6}
SERVER_PER_HOUR = int(os.environ.get("SCENAPSE_AI_PER_HOUR", "150"))
INTERACTIVE = {"introspect", "booth"}          # a viewer is waiting on the screen: these jump the queue


def init() -> None:
    with core.db() as con:
        con.executescript(SCHEMA)
        for table, col, decl in PROV_COLUMNS:
            if col not in {r[1] for r in con.execute(f"pragma table_info({table})")}:
                con.execute(f"alter table {table} add column {col} {decl}")
        # traces are for operating the service, not a record of anyone: kept TRACE_KEEP_DAYS, then dropped
        con.execute("delete from ai_traces where at_ms < ?", (core.now_ms() - TRACE_KEEP_DAYS * 86400_000,))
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


# Shares of the server-wide limits (the 150 jobs an hour and the dollar ceiling). Without them one person with a few
# accounts could use up the hour or the day and switch the AI off for everyone. One viewer may use a fifth; all the
# accounts made from one address together four fifths (a whole class on one campus network must still fit, and a
# fifth always stays free for everybody else).
VIEWER_SHARE = float(os.environ.get("SCENAPSE_AI_VIEWER_SHARE", "0.2"))
ADDR_SHARE = float(os.environ.get("SCENAPSE_AI_ADDR_SHARE", "0.8"))
SLOW_DOWN = "That's a lot in one hour. Give it a little while and try again."
SPENT = "That's all the AI work for today on this account. It starts again tomorrow."


class CapReached(Exception):
    """Raised by enqueue when a limit was reached between the route's own check and the insert (parallel requests)."""
    def __init__(self, msg: str):
        super().__init__(msg)
        self.msg = msg


def _usd(rows) -> float:
    usd = 0.0
    for r in rows:
        try:
            for m in ((json.loads(r["usage"]) if r["usage"] else {}).get("by_model") or {}).values():
                usd += m.get("usd") or 0
        except (ValueError, AttributeError):
            pass
    return usd


def _same_address(con, viewer_id: int) -> Optional[str]:
    try:
        r = con.execute("select signup_ip from viewers where id=?", (viewer_id,)).fetchone()
    except Exception:
        return None
    ip = r["signup_ip"] if r else None
    return ip if ip and ip != "?" else None


def check_cap(con, viewer_id: int, kind: str) -> Optional[str]:
    """None, or the sentence to show. viewer 0 is the server's own work (a film read before anyone watches): only the
    server-wide limits apply to it."""
    if viewer_id and used_today(con, viewer_id, kind) >= CAPS.get(kind, 20):
        return SPENT
    hour = core.now_ms() - 3600_000
    day = int(time.time() // 86400) * 86400_000
    guard = sys.modules.get("guard_api")
    ceiling = float(getattr(guard, "AI_USD_PER_DAY", 0) or 0) if guard is not None else 0.0
    if viewer_id:
        if con.execute("select count(*) from ai_jobs where viewer_id=? and created_ms>=? and status!='cancelled'",
                       (viewer_id, hour)).fetchone()[0] >= max(1, int(SERVER_PER_HOUR * VIEWER_SHARE)):
            return SLOW_DOWN
        if ceiling and _usd(con.execute("select usage from ai_jobs where viewer_id=? and created_ms>=? and usage is not null",
                                        (viewer_id, day))) >= ceiling * VIEWER_SHARE:
            return SPENT
        ip = _same_address(con, viewer_id)
        if ip:
            same = "viewer_id in (select id from viewers where signup_ip=?)"
            if con.execute(f"select count(*) from ai_jobs where {same} and created_ms>=? and status!='cancelled'",
                           (ip, hour)).fetchone()[0] >= max(1, int(SERVER_PER_HOUR * ADDR_SHARE)):
                return "Scenapse is busy. Try again in a few minutes."
            if ceiling and _usd(con.execute(f"select usage from ai_jobs where {same} and created_ms>=? and usage is not null",
                                            (ip, day))) >= ceiling * ADDR_SHARE:
                return "Scenapse has done all its AI work for today. It starts again tomorrow."
    if con.execute("select count(*) from ai_jobs where created_ms>=?", (hour,)).fetchone()[0] >= SERVER_PER_HOUR:
        return "Scenapse is busy. Try again in a few minutes."
    # Dollar ceiling for the whole server (SCENAPSE_AI_USD_PER_DAY on the host; unset = none). See guard_api.py.
    if guard is not None and guard.ai_over_budget(con):
        return "Scenapse has done all its AI work for today. It starts again tomorrow."
    return None


def enqueue(con, kind: str, viewer_id: int, payload: dict, watch_id=None, splice_id=None, ref_id=None, subject=None,
            capped: bool = True, once: Optional[dict] = None) -> int:
    """subject: what the job is about when that is not a Watch or a Splice (a film's key for the Film Reader).
    The limits are checked again here, under the database's write lock, so the check and the insert are one step:
    sixty requests sent at once get exactly what is left, not sixty. capped=False is for the server's own retry of
    withheld places, which is never counted against the viewer."""
    if (capped or once is not None) and not con.in_transaction:
        con.execute("begin immediate")               # nobody else can add a job until this one is in (or refused)
    if once is not None:
        # once: what makes this work the same work (open_job's own arguments). Two callers that both looked, found
        # nothing and then spent time reading recordings get one job between them: the second is handed the first.
        j = open_job(con, kind, **once)
        if j:
            return j["id"]
    if capped:
        msg = check_cap(con, viewer_id, kind)
        if msg:
            raise CapReached(msg)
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
    job_id, prov = stamp()
    con.execute("insert into ai_outputs(viewer_id, watch_id, splice_id, slot, version, final, data, work, made_ms, job_id, prov) "
                "values(?,?,?,?,?,?,?,?,?,?,?)",
                (viewer_id, watch_id, splice_id, slot, r, 1 if final else 0, jdump(data), jdump(work) if work else None, core.now_ms(),
                 job_id, prov))
    return r


def latest(con, viewer_id: int, slot: str, watch_id=None, splice_id=None):
    r = con.execute("select * from ai_outputs where viewer_id=? and slot=? and coalesce(watch_id, -1)=coalesce(?, -1) "
                    "and coalesce(splice_id, -1)=coalesce(?, -1) order by version desc limit 1",
                    (viewer_id, slot, watch_id, splice_id)).fetchone()
    return r


def latest_data(con, viewer_id: int, slot: str, watch_id=None, splice_id=None) -> Optional[dict]:
    r = latest(con, viewer_id, slot, watch_id, splice_id)
    return jload(r["data"]) if r else None


# ---------- traces and outcomes (for the ops view, guard_api / ai_ops.py) ----------

def _why_list(x) -> list:
    if not x:
        return []
    if isinstance(x, str):
        return [x]
    if isinstance(x, dict):
        return _why_list(x.get("why"))
    if isinstance(x, list):
        out = []
        for i in x:
            out += _why_list(i) if isinstance(i, (dict, list)) else [str(i)]
        return out
    return [str(x)]


def _count(x) -> int:
    if not x:
        return 0
    if isinstance(x, list):
        return len(x)
    return 1


def outcome(fn: Optional[str], res: dict) -> dict:
    """What came back, in counts: lines shown, lines withheld, and why (cut short). The same shape for every agent."""
    if fn == "introspect_turn":
        res = res.get("next") or {}
    if fn == "read_film":
        shown, held = res.get("scenes"), res.get("withheld")
    elif fn == "suggest_next":
        shown, held = (res.get("shown") or {}).get("picks"), res.get("withheld")
    elif fn in ("introspect_next", "introspect_turn"):
        shown, held = (1 if res.get("question") else 0), res.get("withheld")
    else:
        shown, held = res.get("shown"), res.get("withheld")
    # a list of reason strings is ONE thing held back for those reasons; a list of objects is one per line
    n_held = 1 if isinstance(held, list) and held and all(isinstance(h, str) for h in held) else _count(held)
    out = {"shown": _count(shown), "withheld": n_held, "why": [w[:160] for w in _why_list(held)[:12]]}
    if res.get("rewrites") is not None:
        out["rewrites"] = res.get("rewrites")
    return out


def add_traces(con, job, calls, try_n: int) -> None:
    """One row per model call of one try of a job (agents usage.py records them)."""
    if not calls:
        return
    n0 = con.execute("select coalesce(max(n), 0) from ai_traces where job_id=?", (job["id"],)).fetchone()[0]
    rows = []
    for i, c in enumerate(calls[:200]):
        if not isinstance(c, dict):
            continue
        rows.append((job["id"], job["kind"], n0 + i + 1, try_n, c.get("graph"), c.get("role"), c.get("model"), c.get("at_ms"),
                     c.get("ms"), c.get("input_tokens"), c.get("output_tokens"), c.get("usd"), 1 if c.get("estimated") else 0,
                     (c.get("error") or None) and str(c.get("error"))[:200]))
    con.executemany("insert into ai_traces(job_id, kind, n, try_n, graph, role, model, at_ms, ms, input_tokens, output_tokens, usd, "
                    "estimated, error) values(?,?,?,?,?,?,?,?,?,?,?,?,?,?)", rows)
