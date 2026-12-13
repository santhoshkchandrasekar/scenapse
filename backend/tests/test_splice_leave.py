"""A Reel leaving a Splice costs nothing (ai_api.splice_member_gone, Dec 12 2026): stored lines are trimmed in code,
no job is queued, nobody is told twice.  Run:  python -m pytest tests"""
import json
import os
import sys
import tempfile

os.environ.setdefault("SCENAPSE_DATA", tempfile.mkdtemp(prefix="scn-leave-"))
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
from fastapi.testclient import TestClient  # noqa: E402
import pytest  # noqa: E402
import app as backend  # noqa: E402
import ai_api  # noqa: E402

c = TestClient(backend.app)
H = lambda t: {"Authorization": "Bearer " + t}  # noqa: E731


@pytest.fixture(autouse=True)
def _fresh_limits():
    backend._HITS.clear()


def person(vn, name):
    r = c.post("/api/signup", json={"name": name, "viewer_name": vn, "email": vn + "@x.io", "password": "longenough"})
    assert r.status_code == 200, r.text
    ext = c.post("/api/signin", json={"who": vn, "password": "longenough", "device": "ext"}).json()["token"]
    phone = c.post("/api/signin", json={"who": vn, "password": "longenough", "device": "phone"}).json()["token"]
    return r.json()["viewer"]["id"], ext, phone


def one(q, args=()):
    with backend.db() as con:
        return con.execute(q, args).fetchone()


LINES = {"headline": {"stat": None, "unit": None, "line": "The heist held the room."},
         "syncs": [{"at": "0:12:00", "line": "The vault door held everyone."},
                   {"at": "0:20:00", "line": "The three of you went through the chase together."}],
         "asyncs": [{"at": "0:31:00", "line": "The song caught Tara and passed Dev by."},
                    {"at": "0:40:00", "line": "The letter caught you and passed Tara by."}],
         "splicecast": [{"for": "You", "about": "Dev", "question": "What did the song do for you?"},
                        {"for": "Tara", "about": "You", "question": "What was the letter to you?"},
                        {"for": "You", "about": "Tara", "question": "Did Dev's laugh at the vault throw you?"}]}


def splice_of(tag, n=3):
    people = [person(f"{tag}_{i}", nm) for i, nm in zip(range(n), ("Dev Shah", "Tara Iyer", "Maya Rao"))]
    hw = c.post("/api/watches", json={"title": "Heist", "media_s": 0}, headers=H(people[0][1])).json()
    sp = c.post("/api/splices", json={"watch_id": hw["id"]}, headers=H(people[0][2])).json()
    for p in people[1:]:
        assert c.post("/api/splices/join", json={"code": sp["code"], "consent": True}, headers=H(p[2])).status_code == 200
    assert c.post(f"/api/watches/{hw['id']}/events", json={"kind": "end", "media_s": 780}, headers=H(people[0][1])).status_code == 200
    t0 = backend.now_ms()
    with backend.db() as con:
        con.execute("insert or replace into ai_splice_release(splice_id, released_ms, why) values(?,?,?)", (sp["id"], t0, "all"))
        for vid, _, _ in people:
            con.execute("insert into ai_alerts(viewer_id, kind, splice_id, title, created_ms) values(?,?,?,?,?)", (vid, "splice_ready", sp["id"], "Heist", t0))
            con.execute("insert into ai_outputs(viewer_id, splice_id, slot, version, final, data, work, made_ms) values(?,?,?,?,?,?,?,?)",
                        (vid, sp["id"], "splice.lines", 1, 1, json.dumps({"lines": LINES, "version": 1}), json.dumps({"withheld": [{"draft": "Dev ..."}]}), t0))
            con.execute("insert into ai_jobs(kind, viewer_id, splice_id, status, payload, created_ms, usage) values(?,?,?,?,?,?,?)",
                        ("splice_lines", vid, sp["id"], "done", json.dumps({"args": {"rack": "holds Dev's Reel"}}), t0, json.dumps({"usd_known": 0.01})))
        con.execute("insert into ai_jobs(kind, viewer_id, splice_id, status, payload, created_ms) values(?,?,?,?,?,?)",
                    ("splice_lines", people[1][0], sp["id"], "queued", "{}", t0))
    return sp["id"], [p[0] for p in people]


def test_a_reel_leaving_trims_the_lines_and_queues_nothing():
    sid, (dev, tara, maya) = splice_of("lv3")
    jobs0 = one("select count(*) from ai_jobs")[0]
    with backend.db() as con:
        con.execute("update splice_members set left_ms=? where splice_id=? and viewer_id=?", (backend.now_ms(), sid, dev))
        out = ai_api.splice_member_gone(con, sid, dev)
    assert out["members"] == 2 and out["dropped"] > 0
    assert one("select count(*) from ai_outputs where splice_id=? and viewer_id=?", (sid, dev))[0] == 0
    assert one("select count(*) from ai_alerts where splice_id=?", (sid,))[0] == 2          # the others keep theirs, no second one
    assert one("select count(*) from ai_splice_release where splice_id=?", (sid,))[0] == 1
    # no new job and none deleted (limits and dollars are counted from them); the waiting one is cancelled
    assert one("select count(*) from ai_jobs")[0] == jobs0
    assert one("select count(*) from ai_jobs where splice_id=? and status='cancelled'", (sid,))[0] == 1
    assert one("select count(*) from ai_jobs where status in ('queued','running')")[0] == 0
    assert one("select count(*) from ai_jobs where splice_id=? and payload!='{}'", (sid,))[0] == 0
    assert one("select count(*) from ai_jobs where usage is not null and created_ms>=?", (backend.now_ms() - 60000,))[0] >= 3
    for vid in (tara, maya):
        r = one("select * from ai_outputs where splice_id=? and viewer_id=?", (sid, vid))
        assert one("select count(*) from ai_outputs where splice_id=? and viewer_id=?", (sid, vid))[0] == 1 and r["version"] == 2
        text = r["data"] + (r["work"] or "")
        assert "Dev" not in text and "three" not in text, text
        sh = json.loads(r["data"])["lines"]
        assert sh["headline"]["line"] == "The heist held the room."
        assert [x["line"] for x in sh["syncs"]] == ["The vault door held everyone."]
        assert [x["line"] for x in sh["asyncs"]] == ["The letter caught you and passed Tara by."]
        assert [x["question"] for x in sh["splicecast"]] == ["What was the letter to you?"]


def test_the_page_reads_the_trimmed_lines_without_a_job():
    sid, (dev, tara, maya) = splice_of("lvp")
    with backend.db() as con:
        con.execute("update splice_members set left_ms=? where splice_id=? and viewer_id=?", (backend.now_ms(), sid, dev))
        ai_api.splice_member_gone(con, sid, dev)
    web = c.post("/api/signin", json={"who": "lvp_1", "password": "longenough", "device": "web"}).json()["token"]
    jobs0 = one("select count(*) from ai_jobs")[0]
    r = c.get(f"/api/splices/{sid}/lines", headers=H(web))
    assert r.status_code == 200 and r.json()["status"] == "ready" and "Dev" not in r.text, r.text
    assert one("select count(*) from ai_jobs")[0] == jobs0


def test_with_one_person_left_there_are_no_lines_and_no_job():
    sid, (dev, tara) = splice_of("lv2", n=2)
    with backend.db() as con:
        con.execute("update splice_members set left_ms=? where splice_id=? and viewer_id=?", (backend.now_ms(), sid, dev))
        out = ai_api.splice_member_gone(con, sid, dev)
    assert out["members"] == 1
    assert one("select count(*) from ai_outputs where splice_id=?", (sid,))[0] == 0
    assert one("select count(*) from ai_jobs where status in ('queued','running')")[0] == 0
