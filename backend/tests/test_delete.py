"""The bin on a cassette (delete_api.py, Dec 11 2026): one Watch erased for good.  Run:  python -m pytest tests"""
import os
import sys
import tempfile

os.environ.setdefault("SCENAPSE_DATA", tempfile.mkdtemp(prefix="scn-del-"))
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
from fastapi.testclient import TestClient  # noqa: E402
import pytest  # noqa: E402
import app as backend  # noqa: E402
import ai_store  # noqa: E402

c = TestClient(backend.app)
H = lambda t: {"Authorization": "Bearer " + t}  # noqa: E731


@pytest.fixture(autouse=True)
def _fresh_limits():
    backend._HITS.clear()


def person(vn):
    r = c.post("/api/signup", json={"name": "Maya Rao", "viewer_name": vn, "email": vn + "@x.io", "password": "longenough"})
    assert r.status_code == 200, r.text
    web = r.json()["token"]
    ext = c.post("/api/signin", json={"who": vn, "password": "longenough", "device": "ext"}).json()["token"]
    phone = c.post("/api/signin", json={"who": vn, "password": "longenough", "device": "phone"}).json()["token"]
    return web, ext, phone


def watched(ext, title, end=True):
    w = c.post("/api/watches", json={"title": title, "media_s": 0}, headers=H(ext)).json()
    if end:
        assert c.post(f"/api/watches/{w['id']}/events", json={"kind": "end", "media_s": 600}, headers=H(ext)).status_code == 200
    return w["id"]


def ids(tok):
    return [w["id"] for w in c.get("/api/watches", headers=H(tok)).json()]


def rows(table, where, args):
    with backend.db() as con:
        return con.execute(f"select count(*) from {table} where {where}", args).fetchone()[0]


def test_delete_removes_the_watch_and_everything_under_it():
    web, ext, phone = person("del_one")
    keep = watched(ext, "Sintel")
    gone = watched(ext, "Whiplash")
    c.post(f"/api/watches/{gone}/reactions", json={"media_s": 12, "kind": "tap"}, headers=H(phone))
    assert rows("events", "watch_id=?", (gone,)) >= 2
    r = c.delete(f"/api/watches/{gone}", headers=H(web))
    assert r.status_code == 200, r.text
    assert r.json()["ok"] and r.json()["removed"]["watches"] == 1
    assert ids(web) == [keep]
    with backend.db() as con:
        for (t,) in con.execute("select name from sqlite_master where type='table'").fetchall():
            cols = [x[1] for x in con.execute(f'pragma table_info("{t}")')]
            if "watch_id" in cols:
                assert con.execute(f'select count(*) from "{t}" where watch_id=?', (gone,)).fetchone()[0] == 0, t
    assert c.get(f"/api/watches/{gone}", headers=H(web)).status_code == 404
    assert c.delete(f"/api/watches/{gone}", headers=H(web)).status_code == 404       # twice is "no such Watch"
    assert rows("events", "watch_id=?", (keep,)) >= 2                                 # the other cassette is whole


def test_only_my_own_watch_and_only_from_the_website():
    web_a, ext_a, phone_a = person("del_a")
    web_b, ext_b, _ = person("del_b")
    wa = watched(ext_a, "Sinners")
    assert c.delete(f"/api/watches/{wa}", headers=H(web_b)).status_code == 404      # someone else's
    assert c.delete(f"/api/watches/{wa}", headers=H(ext_a)).status_code == 403      # the extension can't
    assert c.delete(f"/api/watches/{wa}", headers=H(phone_a)).status_code == 403    # the phone recorder can't
    assert c.delete(f"/api/watches/{wa}").status_code == 401                        # signed out
    assert ids(web_a) == [wa]


def test_a_watch_still_recording_is_refused():
    web, ext, _ = person("del_live")
    w = watched(ext, "Knives Out", end=False)
    r = c.delete(f"/api/watches/{w}", headers=H(web))
    assert r.status_code == 409 and "recording" in r.json()["error"]
    assert ids(web) == [w]


def test_a_deleted_number_is_never_given_again():
    web, ext, _ = person("del_num")
    watched(ext, "Sintel")
    top = watched(ext, "Whiplash")                       # the highest number in the table
    assert c.delete(f"/api/watches/{top}", headers=H(web)).status_code == 200
    nxt = watched(ext, "La La Land")
    assert nxt > top
    web2, ext2, _ = person("del_num2")                   # and not to anyone else either
    assert watched(ext2, "Sing Street") > nxt


def test_friend_deleting_a_splice_watch_comes_off_the_splice():
    web_h, ext_h, ph_h = person("del_host")
    web_f, ext_f, ph_f = person("del_friend")
    hw = c.post("/api/watches", json={"title": "Sinners", "media_s": 0}, headers=H(ext_h)).json()
    sp = c.post("/api/splices", json={"watch_id": hw["id"]}, headers=H(ph_h)).json()
    fw = c.post("/api/splices/join", json={"code": sp["code"], "consent": True}, headers=H(ph_f)).json()["current_watch"]
    c.post(f"/api/watches/{hw['id']}/events", json={"kind": "end", "media_s": 780}, headers=H(ext_h))
    c.get("/api/watches/current", headers=H(ph_f))       # the friend's Watch closes with the host's film
    # the friend deletes theirs: off the Splice, the host's Watch and the Splice stay
    r = c.delete(f"/api/watches/{fw['id']}", headers=H(web_f))
    assert r.status_code == 200, r.text
    assert ids(web_f) == []
    assert rows("splice_members", "splice_id=? and watch_id=?", (sp["id"], fw["id"])) == 0
    assert rows("splices", "id=?", (sp["id"],)) == 1
    assert hw["id"] in ids(web_h)
    # alone on it now, the host may delete: the Splice goes with the Watch
    r = c.delete(f"/api/watches/{hw['id']}", headers=H(web_h))
    assert r.status_code == 200, r.text
    assert rows("splices", "id=?", (sp["id"],)) == 0
    assert rows("splice_members", "splice_id=?", (sp["id"],)) == 0
    assert ids(web_h) == []


def test_host_deleting_hands_the_splice_to_the_first_friend():
    web_h, ext_h, ph_h = person("ho_host")
    web_a, _, ph_a = person("ho_first")
    web_b, _, ph_b = person("ho_second")
    hw = c.post("/api/watches", json={"title": "Sinners", "service": "HBO Max", "media_s": 0}, headers=H(ext_h)).json()
    sp = c.post("/api/splices", json={"watch_id": hw["id"]}, headers=H(ph_h)).json()
    aw = c.post("/api/splices/join", json={"code": sp["code"], "consent": True}, headers=H(ph_a)).json()["current_watch"]
    bw = c.post("/api/splices/join", json={"code": sp["code"], "consent": True}, headers=H(ph_b)).json()["current_watch"]
    for kind, at in (("pause", 300), ("play", 300), ("end", 780)):
        assert c.post(f"/api/watches/{hw['id']}/events", json={"kind": kind, "media_s": at}, headers=H(ext_h)).status_code == 200
    for ph in (ph_a, ph_b):
        c.get("/api/watches/current", headers=H(ph))
    before = c.get(f"/api/watches/{bw['id']}/cassette", headers=H(web_b)).json()
    clock = lambda cas: [(e["kind"], e["media_s"]) for e in cas["record"]["film_clock"]]  # noqa: E731

    with backend.db() as con:                                              # the Splice was released and everyone was told
        vid = lambda w: con.execute("select viewer_id from watches where id=?", (w["id"],)).fetchone()[0]  # noqa: E731
        t0 = backend.now_ms()
        con.execute("insert or replace into ai_splice_release(splice_id, released_ms, why) values(?,?,?)", (sp["id"], t0, "all"))
        for w in (hw, aw, bw):
            con.execute("insert into ai_alerts(viewer_id, kind, watch_id, splice_id, title, created_ms) values(?,?,?,?,?,?)",
                        (vid(w), "splice_ready", w["id"], sp["id"], "Sinners", t0))
            lines = {"lines": {"headline": {"line": "Maya and two friends went still at the bridge.", "stat": "3"},
                               "syncs": [{"line": "You and Tom leaned in together.", "at": "0:12"}, {"line": "Maya jumped with you.", "at": "0:40"}],
                               "asyncs": [{"line": "Tom sat still while you moved.", "at": "1:02"}],
                               "splicecast": [{"for": "You", "about": "Maya", "question": "What did the ending leave you with?"},
                                              {"for": "You", "about": "Tom", "question": "Tom, which scene stayed?"}]}, "version": 1}
            con.execute("insert into ai_outputs(viewer_id, watch_id, splice_id, slot, version, final, data, work, made_ms) values(?,?,?,?,?,?,?,?,?)",
                        (vid(w), None, sp["id"], "splice.lines", 1, 1, backend.json.dumps(lines), '{"withheld": ["Maya"]}', t0))
            con.execute("insert into ai_jobs(kind, viewer_id, splice_id, status, priority, tries, payload, usage, created_ms) values(?,?,?,?,?,?,?,?,?)",
                        ("splice_lines", vid(w), sp["id"], "done", 0, 1, '{"args": {"rack": "everyone"}}', '{"usd": 0.02}', t0))
        host_id = vid(hw)
        con.execute("insert into ai_jobs(kind, viewer_id, watch_id, status, priority, tries, payload, usage, error, created_ms) values(?,?,?,?,?,?,?,?,?,?)",
                    ("reelview", host_id, hw["id"], "done", 0, 1, '{"args": {"watch": "the Reel"}}', '{"usd": 0.05}', "quoted words", t0))
        con.execute("insert into ai_jobs(kind, viewer_id, watch_id, status, priority, tries, payload, created_ms) values(?,?,?,?,?,?,?,?)",
                    ("introspect", host_id, hw["id"], "queued", 0, 0, '{"args": {"watch": "the Reel"}}', t0))
        spent = lambda: (ai_store.used_today(con, host_id, "reelview"), ai_store.used_today(con, host_id, "splice_lines"),  # noqa: E731
                         [r["usage"] for r in con.execute("select usage from ai_jobs where viewer_id=? and usage is not null order by id", (host_id,))])
        spent_before = spent()
        assert spent_before[0] == 1 and spent_before[1] == 1 and len(spent_before[2]) == 2
        con.execute("update viewers set name='Maya Rao' where id=?", (vid(hw),))
    r = c.delete(f"/api/watches/{hw['id']}", headers=H(web_h))          # friends are on it: it goes, the Splice stays
    assert rows("ai_splice_release", "splice_id=?", (sp["id"],)) == 1    # no second "Splice ready"
    assert rows("ai_alerts", "splice_id=?", (sp["id"],)) == 2            # the friends keep theirs, the host's is gone
    assert rows("ai_outputs", "splice_id=?", (sp["id"],)) == 2           # the friends keep their lines: no AI call for a delete
    assert rows("ai_jobs", "splice_id=?", (sp["id"],)) == 2 and rows("ai_jobs", "splice_id=? and payload!='{}'", (sp["id"],)) == 0
    with backend.db() as con:
        assert spent() == spent_before                                      # a delete hands back no paid AI work: caps and dollars as before
        mine = con.execute("select kind, status, payload, error, watch_id from ai_jobs where viewer_id=? order by id", (host_id,)).fetchall()
        assert [(j["kind"], j["status"]) for j in mine] == [("splice_lines", "done"), ("reelview", "done"), ("introspect", "cancelled")]
        assert all(j["payload"] == "{}" and j["error"] is None for j in mine)   # no input and no quoted words stay behind
        for o in con.execute("select data, work from ai_outputs where splice_id=?", (sp["id"],)).fetchall():
            assert "Maya" not in o["data"] and "Maya" not in (o["work"] or "")   # nothing left that names the one who went
            ln = backend.json.loads(o["data"])["lines"]
            assert ln["headline"] is None and [x["at"] for x in ln["syncs"]] == ["0:12"] and len(ln["asyncs"]) == 1
            assert [q["about"] for q in ln["splicecast"]] == ["Tom"]
    assert r.status_code == 200, r.text
    assert ids(web_h) == [] and rows("watches", "id=?", (hw["id"],)) == 0
    gone = c.get(f"/api/splices/{sp['id']}/left", headers=H(web_a)).json()["left"]     # the friends are told, in that Splice
    assert [(g["name"], g["dropped"] > 0) for g in gone] == [("Maya", True)]
    assert c.get(f"/api/splices/{sp['id']}/left", headers=H(web_h)).status_code == 404  # not for the one who went
    assert rows("events", "watch_id=?", (hw["id"],)) == 0
    with backend.db() as con:
        s = con.execute("select * from splices where id=?", (sp["id"],)).fetchone()
        assert s["host_watch_id"] == aw["id"]                              # the friend who joined first
        assert con.execute("select clock_watch_id from watches where id=?", (aw["id"],)).fetchone()[0] is None
        assert con.execute("select clock_watch_id from watches where id=?", (bw["id"],)).fetchone()[0] == aw["id"]
        assert [m["role"] for m in con.execute("select role from splice_members where splice_id=? order by joined_ms", (sp["id"],))] == ["host", "friend"] \
            or con.execute("select role from splice_members where splice_id=? and viewer_id=?", (sp["id"], s["host_viewer_id"])).fetchone()[0] == "host"
    for web, w in ((web_a, aw), (web_b, bw)):                              # both friends' cassettes read as before
        cas = c.get(f"/api/watches/{w['id']}/cassette", headers=H(web)).json()
        assert cas["watch"]["kind"] == "splice" and len(cas["watch"]["splice"]["members"]) == 2
        assert cas["watch"]["splice"]["film"]["title"] == "Sinners"
        assert any(k == "pause" for k, _ in clock(cas)) and any(k == "end" for k, _ in clock(cas))
    assert clock(c.get(f"/api/watches/{bw['id']}/cassette", headers=H(web_b)).json()) == clock(before)
    assert c.get(f"/api/splices/{sp['id']}", headers=H(web_a)).status_code == 200
    # and the new anchor may delete in turn: the last friend keeps the Splice row and their cassette
    assert c.delete(f"/api/watches/{aw['id']}", headers=H(web_a)).status_code == 200
    cas = c.get(f"/api/watches/{bw['id']}/cassette", headers=H(web_b)).json()
    assert cas["watch"]["kind"] == "splice" and clock(cas) == clock(before)


def test_a_splice_cassette_can_leave_the_rack_and_stay_on_the_splice():
    web_h, ext_h, ph_h = person("hd_host")
    web_a, ext_a, ph_a = person("hd_friend")
    solo = watched(ext_a, "Whiplash")
    hw = c.post("/api/watches", json={"title": "Sinners", "media_s": 0}, headers=H(ext_h)).json()
    sp = c.post("/api/splices", json={"watch_id": hw["id"]}, headers=H(ph_h)).json()
    aw = c.post("/api/splices/join", json={"code": sp["code"], "consent": True}, headers=H(ph_a)).json()["current_watch"]
    assert c.post(f"/api/watches/{aw['id']}/hide", headers=H(web_a)).status_code == 409          # still recording
    assert c.post(f"/api/watches/{hw['id']}/events", json={"kind": "end", "media_s": 780}, headers=H(ext_h)).status_code == 200
    c.get("/api/watches/current", headers=H(ph_a))
    assert c.post(f"/api/watches/{solo}/hide", headers=H(web_a)).status_code == 409              # watched alone: delete only
    assert c.post(f"/api/watches/{aw['id']}/hide", headers=H(web_h)).status_code == 404          # not mine
    assert c.post(f"/api/watches/{aw['id']}/hide", headers=H(ph_a)).status_code in (401, 403)    # the website only
    before = c.get(f"/api/splices/{sp['id']}", headers=H(web_h)).json()
    assert c.post(f"/api/watches/{aw['id']}/hide", headers=H(web_a)).json() == {"ok": True, "rack_hidden": True}
    mine = {w["id"]: w["rack_hidden"] for w in c.get("/api/watches", headers=H(web_a)).json()}
    assert mine == {solo: False, aw["id"]: True}                                                 # marked, not gone
    assert [i["id"] for i in c.get("/api/rack", headers=H(web_a)).json()["items"]] == [solo]
    assert c.get(f"/api/splices/{sp['id']}", headers=H(web_h)).json() == before                  # the Splice is untouched
    assert rows("splice_left", "splice_id=?", (sp["id"],)) == 0                                  # and nobody is told
    assert c.get(f"/api/watches/{aw['id']}/cassette", headers=H(web_a)).status_code == 200       # still mine to open
    assert c.delete(f"/api/watches/{aw['id']}/hide", headers=H(web_a)).json()["rack_hidden"] is False
    assert len(c.get("/api/rack", headers=H(web_a)).json()["items"]) == 2
    c.post(f"/api/watches/{aw['id']}/hide", headers=H(web_a))
    assert c.delete(f"/api/watches/{aw['id']}", headers=H(web_a)).status_code == 200             # a full delete clears the mark too
    assert rows("watch_hidden", "watch_id=?", (aw["id"],)) == 0


def test_host_takes_a_splice_back_from_the_film_card_until_someone_joins():
    """The film card's Just me / Splice switch (extension 0.3.23): the extension opens the Splice, and Just me undoes it."""
    web_h, ext_h, ph_h = person("undo_host")
    web_f, ext_f, ph_f = person("undo_friend")
    hw = c.post("/api/watches", json={"title": "Sinners", "media_s": 0}, headers=H(ext_h)).json()
    sp = c.post("/api/splices", json={"watch_id": hw["id"]}, headers=H(ext_h))          # the extension may open it now
    assert sp.status_code == 200, sp.text
    sp = sp.json()
    assert c.post(f"/api/splices/{sp['id']}/undo", headers=H(ph_f)).status_code == 404    # not theirs
    assert c.post(f"/api/splices/{sp['id']}/undo", headers=H(ext_h)).status_code == 200
    assert rows("splices", "id=?", (sp["id"],)) == 0 and rows("splice_members", "splice_id=?", (sp["id"],)) == 0
    assert rows("watches", "id=? and splice_id is null", (hw["id"],)) == 1
    assert c.get(f"/api/watches/{hw['id']}/go", headers=H(ext_h)).json()["total"] == 1
    # opened again and a friend joins: it stays
    sp2 = c.post("/api/splices", json={"watch_id": hw["id"]}, headers=H(ext_h)).json()
    assert c.post("/api/splices/join", json={"code": sp2["code"], "consent": True}, headers=H(ph_f)).status_code == 200
    assert c.post(f"/api/splices/{sp2['id']}/undo", headers=H(ext_h)).status_code == 409
    assert rows("splices", "id=?", (sp2["id"],)) == 1


def test_the_phone_is_told_which_screen_the_film_plays_on():
    web, ext, phone = person("screen_me")
    c.post("/api/signin", json={"who": "screen_me", "password": "longenough", "device": "ext", "label": "Chrome on Windows"})
    ext2 = c.post("/api/signin", json={"who": "screen_me", "password": "longenough", "device": "ext", "label": "Chrome on Windows"}).json()["token"]
    c.post("/api/watches", json={"title": "Sinners", "media_s": 0}, headers=H(ext2))
    cur = c.get("/api/watches/current", headers=H(phone)).json()
    cur = cur.get("watch") or cur.get("current_watch") or cur
    assert cur["screen"] == "Chrome on Windows"


def test_the_phone_gets_the_film_poster_for_its_after_watch_page():
    web, ext, phone = person("poster_me")
    with backend.db() as con:
        cols = [r[1] for r in con.execute("pragma table_info(films)")]
        vals = {"key": "pk1", "title": "Sinners", "status": "ready", "steps": "{}", "poster": "https://image.tmdb.org/t/p/w342/abcd1234.jpg", "created_ms": 1, "updated_ms": 1}
        ks = [k for k in vals if k in cols]
        con.execute(f"insert or replace into films({','.join(ks)}) values({','.join('?' * len(ks))})", [vals[k] for k in ks])
        con.commit()
    c.post("/api/watches", json={"title": "Sinners", "media_s": 0, "film_ref": "scn:pk1"}, headers=H(ext))
    cur = c.get("/api/watches/current", headers=H(phone)).json()
    cur = cur.get("watch") or cur.get("current_watch") or cur
    assert cur["poster"] == "https://image.tmdb.org/t/p/w342/abcd1234.jpg"
