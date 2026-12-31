"""The AI limits hold when requests arrive at once, and one person cannot use up everyone's allowance
(QA fourth pass, Dec 7 2026: A1, A2). Stand-in model, a few seconds."""
import os, sys, tempfile, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
BACKEND = Path(__file__).resolve().parent.parent
AGENTS = os.environ.get("SCENAPSE_AGENTS") or next((str(p) for p in (BACKEND.parent / "ai" / "agents", BACKEND.parent / "ai-core" / "agents")
                                                    if (p / "api.py").exists()), "")
DATA = tempfile.mkdtemp(prefix="scn-ai-caps-")
os.environ.update(SCENAPSE_DATA=DATA, SCENAPSE_AGENTS=AGENTS, SCENAPSE_AI_FAKE="1", SCENAPSE_AI_IDLE_S="30", SCENAPSE_LANDING=DATA + "/nolanding")
sys.path.insert(0, str(BACKEND)); sys.path.insert(0, str(BACKEND / "tests_ai"))
import app as core
from fastapi.testclient import TestClient
import seed, ai_api, ai_runner, ai_store as S
# No job is ever run here: the test only counts what gets queued. With the worker on, it could finish a job between two callers
# in part 5, and the next caller was then right to queue a new one.
ai_runner.RUNNER._tick = lambda: None
ai_api.WAIT_BOOTH_S = 0                        # the test counts what was accepted; it does not wait for answers
c = TestClient(core.app)


def q1(sql, *a):
    with core.db() as con:
        return con.execute(sql, a).fetchone()[0]


s = seed.run(c)
H, wid = {"Authorization": "Bearer " + s["web"]}, s["watch_id"]
vid = q1("select viewer_id from watches where id=?", wid)

print("1. Sixty Booth asks sent at once get exactly what is left of the day, not sixty")
S.VIEWER_SHARE = 1.0                           # the hour share is part 2; here only the daily cap is in play
before = q1("select count(*) from ai_jobs where viewer_id=? and kind='booth'", vid)


def ask(i):
    return c.post("/api/booth/asks", headers=H, json={"question": f"Which scene held me longest, try {i}?", "scope": "watch", "watch_id": wid}).status_code


with ThreadPoolExecutor(20) as ex:
    codes = list(ex.map(ask, range(60)))
after = q1("select count(*) from ai_jobs where viewer_id=? and kind='booth'", vid)
ok, capped = codes.count(200), codes.count(429)
print("    accepted", ok, "| refused", capped, "| other", len(codes) - ok - capped, "| Booth jobs today", after, "of", S.CAPS["booth"])
assert after == S.CAPS["booth"], "never more than the cap"
assert ok == after - before and ok + capped == 60, codes
assert q1("select count(*) from ai_asks where viewer_id=?", vid) == after, "a refused ask leaves nothing behind"
r = c.post("/api/booth/asks", headers=H, json={"question": "One more?", "scope": "watch", "watch_id": wid})
assert r.status_code == 429 and "today" in r.text

print("2. One viewer gets a fifth of the server's hour, so nobody can use it all")
with core.db() as con:
    con.execute("delete from ai_jobs")
    ids = []
    for k in range(7):
        ids.append(con.execute("insert into viewers(name, watcher_name, email, pw_hash, signup_ip, created_ms) values(?,?,?,?,?,?)",
                               (f"V{k}", f"capv{k}", f"capv{k}@example.com", "x", "addr-a" if k < 5 else f"addr-{k}", core.now_ms())).lastrowid)
S.SERVER_PER_HOUR, S.VIEWER_SHARE, S.ADDR_SHARE = 20, 0.2, 0.5      # 4 an hour per viewer, 10 per address, 20 for all
with core.db() as con:
    for _ in range(4):
        S.enqueue(con, "rack_line", ids[0], {})
    assert S.check_cap(con, ids[0], "rack_line") == S.SLOW_DOWN
    try:
        S.enqueue(con, "rack_line", ids[0], {})
        raise AssertionError("the insert must refuse too")
    except S.CapReached as e:
        assert e.msg == S.SLOW_DOWN
    assert S.check_cap(con, ids[1], "rack_line") is None, "the next viewer is not held up by it"

print("3. Accounts made from one address share one allowance; people elsewhere keep theirs")
with core.db() as con:
    for v in ids[1:3]:
        for _ in range(3):
            S.enqueue(con, "rack_line", v, {})                       # the address now has 4 + 3 + 3 = 10
    assert S.check_cap(con, ids[3], "rack_line") == "Scenapse is busy. Try again in a few minutes.", "a fresh account from that address gets nothing more"
    assert S.check_cap(con, ids[5], "rack_line") is None, "someone at another address still can"
    for v in ids[5:7]:
        for _ in range(4):
            S.enqueue(con, "rack_line", v, {})
    assert con.execute("select count(*) from ai_jobs").fetchone()[0] == 18
    assert S.check_cap(con, 0, "film_reader") is None, "the server's own film reads only answer to the server-wide limit"

print("4. The same shares hold for the dollar ceiling")
import guard_api
guard_api.AI_USD_PER_DAY = 10.0
S.SERVER_PER_HOUR, S.VIEWER_SHARE, S.ADDR_SHARE = 1000, 0.2, 0.5
usage = S.jdump({"by_model": {"m": {"usd": 1.0}}})
with core.db() as con:
    con.execute("delete from ai_jobs")
    for _ in range(2):
        con.execute("update ai_jobs set usage=?, status='done' where id=?", (usage, S.enqueue(con, "rack_line", ids[0], {})))
    assert S.check_cap(con, ids[0], "mixtapes") == S.SPENT, "two of the ten dollars is one viewer's fifth"
    assert S.check_cap(con, ids[1], "mixtapes") is None
    for v in ids[1:3]:
        for _ in range(2):
            con.execute("update ai_jobs set usage=?, status='done' where id=?", (usage, S.enqueue(con, "rack_line", v, {})))
        if v == ids[1]:
            con.execute("update ai_jobs set usage=? where viewer_id=? and id=(select max(id) from ai_jobs where viewer_id=?)",
                        (S.jdump({"by_model": {"m": {"usd": 0.5}}}), v, v))
    con.execute("update ai_jobs set usage=? where id=(select max(id) from ai_jobs)", (S.jdump({"by_model": {"m": {"usd": 0.5}}}),))
    # the address has spent 2 + 1.5 + 1.5 = 5 of 10: its half
    assert S.check_cap(con, ids[3], "mixtapes") == "Scenapse has done all its AI work for today. It starts again tomorrow."
    assert S.check_cap(con, ids[5], "mixtapes") is None, "half the day's money is still there for everyone else"

print("5. Work that must exist once is queued once, even when two callers looked at the same instant")
S.SERVER_PER_HOUR, S.VIEWER_SHARE, S.ADDR_SHARE = 1000, 1.0, 1.0
guard_api.AI_USD_PER_DAY = 0.0
import threading
with core.db() as con:
    con.execute("delete from ai_jobs")
got, gate = [], threading.Barrier(8)


def racer():
    with core.db() as con:
        assert S.open_job(con, "splice_lines", splice_id=77, viewer_id=ids[0]) is None or True      # everyone looks first
        gate.wait()                                                                           # ... then all insert together
        got.append(S.enqueue(con, "splice_lines", ids[0], {"fn": "splice_lines"}, splice_id=77, once={"splice_id": 77, "viewer_id": ids[0]}))


ts = [threading.Thread(target=racer) for _ in range(8)]
[t.start() for t in ts]; [t.join() for t in ts]
with core.db() as con:
    n = con.execute("select count(*) from ai_jobs where kind='splice_lines' and splice_id=77").fetchone()[0]
    other = S.enqueue(con, "splice_lines", ids[1], {"fn": "splice_lines"}, splice_id=77, once={"splice_id": 77, "viewer_id": ids[1]})
print("    eight callers, jobs:", n, "| all were handed the same job:", len(set(got)) == 1)
assert n == 1 and len(got) == 8 and len(set(got)) == 1 and other not in got, "one job per member and Splice, and another member still gets their own"
print("6. the Room card's count, missed films and key words are checked before they are stored")
rk = {"splices": [{"id": "w11", "film": "a"}, {"id": "w12", "film": "b"}, {"id": "w13", "film": "c"}, {"id": "w14", "film": "d"}],
      "films": {"a": {"title": "Paper Lanterns"}, "b": {"title": "Night Ferry"}, "c": {"title": "Glass Harbor"}, "d": {"title": "Low Tide"}}}
sh = {"line": "Songs hold you longer than anything else.", "stat": "3", "unit": "films", "key": "Songs",
      "evidence": [{"film": "Paper Lanterns"}, {"film": "Night Ferry"}, {"film": "Glass Harbor"}],
      "count": {"n": "3", "of": 4, "what": "films"}, "missed": ["Low Tide", "Night Ferry", "Not On The Rack", 5]}
ai_api._rack_card(sh, rk)
assert [e["watch_id"] for e in sh["evidence"]] == [11, 12, 13] and sh["count"] == {"n": 3, "of": 4, "what": "films"}, sh
assert sh["missed"] == [14] and sh["key"] == "Songs", "a missed film must be on the Rack and not among the evidence"
bad = {"line": "Songs hold you.", "evidence": [], "count": {"n": 5, "of": 4, "what": "<b>films"}, "missed": ["Low Tide"], "key": "Dances"}
ai_api._rack_card(bad, rk)
assert bad["count"] is None and bad["missed"] == [] and bad["key"] is None, "a count that does not add up, and words not in the line, are dropped"
odd = {"line": "x", "count": {"n": 2, "of": 3, "what": "<i>scenes</i> 9"}, "missed": None, "key": 4}
ai_api._rack_card(odd, rk)
assert odd["count"] is None and odd["missed"] == [] and odd["key"] is None, "the counted thing is one or two plain words, or there is no count"
print("ALL OK")
