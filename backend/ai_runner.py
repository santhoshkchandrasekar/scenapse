"""Runs AI jobs. Starts the worker process (ai_worker.py) when there is work, feeds it queued jobs (a viewer who is waiting
goes first), hands each result to its kind's handler (ai_api.py stores it and announces it), and closes the worker after
SCENAPSE_AI_IDLE_S seconds with nothing to do, so the AI libraries take memory only while they are used.

The job queue is the ai_jobs table, so nothing is lost on a restart: a job that was running goes back in the queue.
A job is tried at most 3 times. "no_credit" from a provider pauses all AI work for 10 minutes and fails the job.
"""
from __future__ import annotations

import json
import logging
import os
import subprocess
import sys
import threading
import time
from pathlib import Path
from typing import Callable, Optional

import app as core
import ai_store as S

log = logging.getLogger("scenapse.ai")

AGENTS = Path(os.environ.get("SCENAPSE_AGENTS") or (core.HERE.parent / "ai" / "agents"))
IDLE_S = int(os.environ.get("SCENAPSE_AI_IDLE_S", "600"))
MAX_INTERACTIVE, MAX_BATCH = 3, 2
TIMEOUT_S = {"reelview": 900, "booth": 200, "introspect": 120, "rack_line": 200, "splice_lines": 200, "film_reader": 900,
             "mixtapes": 120, "pencil_call": 120}
PAUSE_S = 600
SCAN_S = 60                     # how often the scans look for work nobody asked for yet (a film that needs its scene map)


def add_usage(old: Optional[str], new: Optional[dict]) -> Optional[str]:
    """Add one try's usage to what the job already spent (a job may be tried three times; every try is paid for)."""
    if not new:
        return old
    try:
        tot = json.loads(old) if old else {}
    except ValueError:
        tot = {}
    by = tot.setdefault("by_model", {})
    for m, v in (new.get("by_model") or {}).items():
        t = by.setdefault(m, {})
        for k in ("calls", "input_tokens", "output_tokens", "usd"):
            t[k] = round((t.get(k) or 0) + (v.get(k) or 0), 5)
        if v.get("estimated"):
            t["estimated"] = True
    tot["calls"] = sum(v.get("calls") or 0 for v in by.values())
    tot["usd_total"] = round(sum(v.get("usd") or 0 for v in by.values()), 4)
    tot["tries_paid"] = (tot.get("tries_paid") or 0) + 1
    return S.jdump(tot)


def keys_present() -> bool:
    return bool(os.environ.get("OPENAI_API_KEY")) and bool(os.environ.get("GEMINI_API_KEY"))


def state() -> tuple[bool, str]:
    """(on, why). Off when switched off, when the agents are missing, or when a provider key is missing (unless faked)."""
    if os.environ.get("SCENAPSE_AI", "").lower() == "off":
        return False, "off"
    if not (AGENTS / "api.py").exists():
        return False, "agents_missing"
    if os.environ.get("SCENAPSE_AI_FAKE"):
        return True, "fake"
    if not keys_present():
        return False, "no_keys"
    return True, "on"


class Runner:
    def __init__(self):
        self.handlers: dict[str, Callable] = {}       # kind -> handler(con, job_row, ok, msg)
        self.scans: list[Callable] = []               # fn(con) every SCAN_S while AI is on: queues work found by looking
        self.last_scan = 0.0
        self.last_sweep = 0.0
        self.proc: Optional[subprocess.Popen] = None
        self.ready: Optional[dict] = None
        self.inflight: dict[int, tuple[str, float, int]] = {}     # job -> (kind, sent at, worker pid)
        self.waiters: dict[int, threading.Event] = {}
        self.lock = threading.RLock()
        self.send_lock = threading.Lock()             # one writer on the worker's pipe; never held with self.lock
        self.wake = threading.Event()
        self.last_work = time.time()
        self.paused_until = 0.0
        self.pause_why: Optional[str] = None
        self.thread: Optional[threading.Thread] = None
        self.spawns = 0

    # ----- called from routes -----
    def start(self) -> None:
        if self.thread is None:
            self.thread = threading.Thread(target=self._loop, name="ai-runner", daemon=True)
            self.thread.start()

    def kick(self) -> None:
        self.start()
        self.wake.set()

    def wait(self, job_id: int, timeout: float) -> bool:
        """Block a route until the job is finished or the timeout passes. True if finished."""
        with self.lock:
            ev = self.waiters.setdefault(job_id, threading.Event())
        try:
            with core.db() as con:               # it may have finished before anyone was waiting
                r = con.execute("select status from ai_jobs where id=?", (job_id,)).fetchone()
            if not r or r["status"] in ("done", "failed", "cancelled"):
                return True
            self.kick()
            return ev.wait(timeout)
        finally:
            with self.lock:
                self.waiters.pop(job_id, None)

    def warm(self) -> None:
        """Start the worker ahead of work a viewer is about to ask for (its import takes a few seconds)."""
        on, _ = state()
        if on and time.time() >= self.paused_until:
            with self.lock:
                if self.proc is None:
                    self._spawn()
                self.last_work = time.time()

    def status(self) -> dict:
        on, why = state()
        paused = time.time() < self.paused_until
        return {"on": on and not paused, "why": (self.pause_why if paused else why), "worker": "running" if self.proc else "stopped",
                "ready": bool(self.ready), "version": (self.ready or {}).get("version"), "inflight": len(self.inflight)}

    # ----- the worker process -----
    def _spawn(self) -> None:
        env = dict(os.environ, SCENAPSE_AGENTS=str(AGENTS.resolve()), PYTHONUNBUFFERED="1")
        self.ready = None
        self.proc = subprocess.Popen([sys.executable, str(core.HERE / "ai_worker.py")], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                     stderr=None, text=True, bufsize=1, env=env, cwd=str(AGENTS.resolve()))
        self.spawns += 1
        log.info("ai worker started pid=%s", self.proc.pid)
        threading.Thread(target=self._reader, args=(self.proc,), name="ai-reader", daemon=True).start()

    def _reader(self, proc: subprocess.Popen) -> None:
        for line in proc.stdout:
            try:
                msg = json.loads(line)
            except ValueError:
                continue
            if msg.get("ready"):
                self.ready = msg
                continue
            if msg.get("fatal"):
                log.error("ai worker could not start: %s", msg.get("error"))
                self.paused_until, self.pause_why = time.time() + 60, "worker_failed"
                continue
            try:
                self._finish(msg)
            except Exception:
                log.exception("ai result handling failed for job %s", msg.get("id"))
        proc.wait()
        with self.lock:
            if self.proc is proc:
                self.proc = None
            lost = [j for j, v in self.inflight.items() if v[2] == proc.pid]
            for j in lost:
                self.inflight.pop(j, None)
        if lost:
            log.warning("ai worker ended with %d jobs running; they go back in the queue", len(lost))
            for j in lost:
                self._requeue(j, "worker")
        self.wake.set()

    def _fail(self, job_id: int, code: str, err: str) -> None:
        """Mark a job failed and tell its handler, each in its own transaction, so one cannot undo the other."""
        try:
            with core.db() as con:
                con.execute("update ai_jobs set status='failed', error_code=?, error=?, finished_ms=? where id=? and status in ('running','queued')",
                            (code, err[:500], core.now_ms(), job_id))
            with core.db() as con:
                job = con.execute("select * from ai_jobs where id=?", (job_id,)).fetchone()
                h = self.handlers.get(job["kind"]) if job else None
                if h:
                    h(con, job, False, {"code": code, "error": err})
        except Exception:
            log.exception("ai job %s: failure handling failed", job_id)
        self._release(job_id)

    def _requeue(self, job_id: int, code: str) -> None:
        """Back in the queue after a wait that grows with each try; failed for good after three."""
        with core.db() as con:
            job = con.execute("select tries, status from ai_jobs where id=?", (job_id,)).fetchone()
            if not job or job["status"] != "running":
                return
            if job["tries"] < 3:
                con.execute("update ai_jobs set status='queued', error_code=?, not_before_ms=? where id=?",
                            (code, core.now_ms() + 30_000 * job["tries"], job_id))
                return
        self._fail(job_id, code, "gave up after 3 tries")

    def _release(self, job_id: int) -> None:
        with self.lock:
            ev = self.waiters.get(job_id)
        if ev:
            ev.set()

    def _finish(self, msg: dict) -> None:
        jid = msg.get("id")
        with self.lock:
            if jid not in self.inflight:
                return                          # timed out earlier: a late answer is dropped
            self.inflight.pop(jid, None)
            self.last_work = time.time()
        try:
            with core.db() as con:
                job = con.execute("select * from ai_jobs where id=?", (jid,)).fetchone()
            if not job or job["status"] != "running":
                return
            took = core.now_ms() - (job["started_ms"] or core.now_ms())
            fn = (S.jload(job["payload"], {}) or {}).get("fn")
            if msg.get("ok"):
                res = msg.get("result") if isinstance(msg.get("result"), dict) else {}
                u = res.get("usage")                 # tokens and known dollars, per model (agents usage.py)
                prov = S.jdump(res.pop("prov")) if res.get("prov") else None
                calls = res.pop("trace", None)
                with core.db() as con:               # the paid-for result is marked done first, in its own transaction
                    con.execute("update ai_jobs set status='done', finished_ms=?, ms=?, usage=?, prov=?, outcome=? where id=?",
                                (core.now_ms(), took, add_usage(job["usage"], u), prov, S.jdump(S.outcome(fn, res)), jid))
                    S.add_traces(con, job, calls, job["tries"])
                h = self.handlers.get(job["kind"])
                if h:
                    tok = S.CURRENT.set((jid, prov))     # everything the handler stores carries this job and its provenance
                    try:
                        with core.db() as con:
                            h(con, job, True, res)
                    except Exception as e:           # a result the handler could not use: say so, never leave it hanging
                        log.exception("ai job %s (%s): handler failed", jid, job["kind"])
                        with core.db() as con:
                            con.execute("update ai_jobs set status='failed', error_code='handler', error=? where id=?",
                                        (f"{type(e).__name__}: {e}"[:500], jid))
                        try:
                            with core.db() as con:
                                h(con, job, False, {"code": "handler", "error": str(e)[:200]})
                        except Exception:
                            log.exception("ai job %s: failure handler failed too", jid)
                    finally:
                        S.CURRENT.reset(tok)
            else:
                code, err = msg.get("code") or "provider", (msg.get("error") or "")[:500]
                with core.db() as con:               # a failed try is still paid for: count it before any retry
                    con.execute("update ai_jobs set usage=?, prov=coalesce(?, prov), outcome=? where id=?",
                                (add_usage(job["usage"], msg.get("usage")), S.jdump(msg["prov"]) if msg.get("prov") else None,
                                 S.jdump({"error": code}), jid))
                    S.add_traces(con, job, msg.get("trace"), job["tries"])
                log.warning("ai job %s (%s) failed: %s %s", jid, job["kind"], code, err[:200])
                if code == "no_credit":
                    self.paused_until, self.pause_why = time.time() + PAUSE_S, "no_credit"
                if code in ("rate_limited", "timeout", "crash") and job["kind"] not in S.INTERACTIVE:
                    self._requeue(jid, code)         # waits 30 s per try; fails for good after three
                else:
                    with core.db() as con:
                        con.execute("update ai_jobs set ms=? where id=?", (took, jid))
                    self._fail(jid, code, err)
        finally:
            self._release(jid)
            self.wake.set()

    # ----- the loop -----
    def _loop(self) -> None:
        while True:
            self.wake.wait(2.0)
            self.wake.clear()
            try:
                self._tick()
            except Exception:
                log.exception("ai runner tick failed")

    def _tick(self) -> None:
        now = time.time()
        with self.lock:                          # a job past its time limit is failed; a late answer is dropped
            late = [(j, k) for j, (k, t, _) in self.inflight.items() if now - t > TIMEOUT_S.get(k, 300)]
            for j, _ in late:
                self.inflight.pop(j, None)
        if late:
            for j, _ in late:
                self._fail(j, "timeout", "no answer in time")
            with self.lock:                      # its thread in the worker is still busy: a fresh worker, the rest requeue
                proc = self.proc
            if proc:
                log.warning("ai worker restarted after a job ran out of time")
                try:
                    proc.kill()
                except OSError:
                    pass
        if now - self.last_sweep > 30:           # a row left 'running' that nobody is running (an error between two steps)
            self.last_sweep = now
            with self.lock:
                mine = set(self.inflight)
            with core.db() as con:
                stray = [r["id"] for r in con.execute("select id from ai_jobs where status='running' and coalesce(started_ms, 0)<?",
                                                      (core.now_ms() - 60_000,)) if r["id"] not in mine]
            for j in stray:
                log.warning("ai job %s was marked running with no one running it", j)
                self._requeue(j, "stray")
        on, _ = state()
        if not on or now < self.paused_until:
            return
        if self.scans and now - self.last_scan >= SCAN_S:
            self.last_scan = now
            for fn in self.scans:
                try:
                    with core.db() as con:
                        fn(con)
                except Exception:
                    log.exception("ai scan %s failed", getattr(fn, "__name__", fn))
        with core.db() as con:
            rows = con.execute("select * from ai_jobs where status='queued' and coalesce(not_before_ms, 0)<=? "
                               "order by priority, id limit 30", (core.now_ms(),)).fetchall()
            for r in rows:
                with self.lock:
                    inter = sum(1 for k, _, _ in self.inflight.values() if k in S.INTERACTIVE)
                    batch = len(self.inflight) - inter
                    if (r["kind"] in S.INTERACTIVE and inter >= MAX_INTERACTIVE) or (r["kind"] not in S.INTERACTIVE and batch >= MAX_BATCH):
                        continue
                    if self.proc is None:
                        self._spawn()
                    proc = self.proc
                    p = S.jload(r["payload"], {})
                    line = json.dumps({"id": r["id"], "fn": p.get("fn"), "args": p.get("args") or {}}) + "\n"
                    took = con.execute("update ai_jobs set status='running', started_ms=?, tries=tries+1 where id=? and status='queued'",
                                       (core.now_ms(), r["id"])).rowcount
                    con.commit()
                    if not took:
                        continue                 # someone else took it (a cancelled job, or a second process)
                    self.inflight[r["id"]] = (r["kind"], now, proc.pid)      # known before it is sent, so its answer is never early
                    self.last_work = now
                try:                             # the pipe can block while a new worker starts: never under self.lock
                    with self.send_lock:
                        proc.stdin.write(line)
                        proc.stdin.flush()
                except (BrokenPipeError, OSError, AttributeError, ValueError):
                    with self.lock:
                        self.inflight.pop(r["id"], None)
                        if self.proc is proc:
                            self.proc = None
                    self._requeue(r["id"], "worker")
                    return
            queued = con.execute("select count(*) from ai_jobs where status='queued' and coalesce(not_before_ms, 0)<=?",
                                 (core.now_ms() + IDLE_S * 1000,)).fetchone()[0]
        with self.lock:                          # nothing to do for a while: close the worker and give the memory back
            if self.proc and not self.inflight and not queued and now - self.last_work > IDLE_S:
                log.info("ai worker idle for %ss: closing", IDLE_S)
                try:
                    self.proc.stdin.close()
                except OSError:
                    pass
                self.proc = None


RUNNER = Runner()
