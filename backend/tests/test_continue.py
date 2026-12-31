import json
"""A film left unfinished carries on in the same Watch days later (BE-23).  Run:  python -m pytest tests

Before this, the rest of a film watched another day became a second Watch: one film, two half cassettes. Now the
extension asks "Continue WIREing?" and the viewer's yes opens the Watch they left, under its own number. The day
in between is a pause, never film played."""
import os
import sys
import tempfile

os.environ.setdefault("SCENAPSE_DATA", tempfile.mkdtemp())
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
from fastapi.testclient import TestClient
import pytest
import app as backend

c = TestClient(backend.app)
H = lambda t: {"Authorization": "Bearer " + t}
M, DAY = 60_000, 86400_000
_n = [0]


@pytest.fixture(autouse=True)
def _fresh_limits():
    backend._HITS.clear()


def person():
    _n[0] += 1
    vn = f"comeback{_n[0]}"
    r = c.post("/api/signup", json={"name": "Sam Lee", "viewer_name": vn, "email": vn + "@x.io", "password": "longenough"})
    assert r.status_code == 200, r.text
    tok = lambda d: c.post("/api/signin", json={"who": vn, "password": "longenough", "device": d}).json()["token"]
    return r.json()["token"], tok("ext"), tok("phone")


def ev(tok, wid, kind, media_s, wall_ms, **more):
    return c.post(f"/api/watches/{wid}/events", json={"kind": kind, "media_s": media_s, "wall_ms": wall_ms, "source": "extension", **more}, headers=H(tok))


def start(ext, t, title="The Conjuring", dur=6720, **more):
    r = c.post("/api/watches", json={"title": title, "media_s": more.pop("media_s", 0), "wall_ms": t, "duration_s": dur, **more}, headers=H(ext))
    assert r.status_code == 200, r.text
    return r.json()


def left(ext, title="The Conjuring", dur=6720):
    r = c.post("/api/watches/left", json={"title": title, "duration_s": dur}, headers=H(ext))
    assert r.status_code == 200, r.text
    return r.json()["left"]


def half_watched(days_ago=1, played_min=47, stop="server", title="The Conjuring", dur=6720):
    """A film that played for played_min minutes some days ago, then the laptop was closed (the server ended the
    Watch) or the viewer pressed Stop WIREing."""
    web, ext, phone = person()
    t0 = backend.now_ms() - days_ago * DAY
    w = start(ext, t0, title, dur)
    assert ev(ext, w["id"], "play", 0, t0 + 1).status_code == 200
    for s in range(60, played_min * 60 + 1, 60):
        assert ev(ext, w["id"], "sync", s, t0 + s * 1000).status_code == 200
    if stop == "viewer":
        assert ev(ext, w["id"], "end", played_min * 60, t0 + played_min * M + 500).status_code == 200
    elif stop == "server":
        c.post("/api/devices/ping", json={}, headers=H(ext))           # the sweep closes it at its last sign of life
    return web, ext, phone, w, t0


def full(web, wid):
    return c.get(f"/api/watches/{wid}", headers=H(web)).json()


def test_a_film_left_yesterday_is_found_with_where_it_stopped():
    web, ext, phone, w, t0 = half_watched()
    d = left(ext)
    assert d and d["id"] == w["id"] and d["left_s"] == 47 * 60 and d["duration_s"] == 6720


def test_the_recap_is_the_scene_before_the_one_they_stopped_in():
    web, ext, phone, w, t0 = half_watched()
    d = left(ext)
    import ai_adapter as A
    with backend.db() as con:
        film = A.film_for(con, con.execute("select * from watches where id=?", (w["id"],)).fetchone())
    sc = film["scenes"]
    cur = next(i for i, s in enumerate(sc) if A.secs(s["t0"]) <= d["left_s"] < A.secs(s["t1"]))
    assert d["recap"] and d["recap"].startswith(" ".join(sc[cur - 1]["film_side"].split())[:40])     # the previous scene
    assert not d["recap"].startswith(" ".join(sc[cur]["film_side"].split())[:40])                      # never the current one
    assert d["recap"] not in [s["film_side"] for s in sc[cur:]]


def test_no_recap_when_no_scene_had_ended_yet():
    web, ext, phone, w, t0 = half_watched(played_min=4)
    import ai_adapter as A
    d = left(ext)
    with backend.db() as con:
        film = A.film_for(con, con.execute("select * from watches where id=?", (w["id"],)).fetchone())
    done = [s for s in film["scenes"] if A.secs(s["t1"]) <= 240 and s.get("source") != "silence"]
    assert d and (("recap" in d) == bool(done))


def test_a_film_with_no_scene_map_still_answers_without_a_recap():
    web, ext, phone, w, t0 = half_watched(title="A Film Nobody Mapped", dur=5400)
    d = left(ext, "A Film Nobody Mapped", 5400)
    assert d and d["left_s"] == 47 * 60 and "recap" not in d


def test_continue_opens_the_same_watch_and_the_day_between_is_not_film():
    web, ext, phone, w, t0 = half_watched()
    now = backend.now_ms()
    r = start(ext, now, media_s=47 * 60, continue_id=w["id"])
    assert r["id"] == w["id"]                                              # one Watch, one cassette
    assert ev(ext, w["id"], "pause", 47 * 60, now + 1).status_code == 200   # the card holds the film (the extension's arm)
    assert ev(ext, w["id"], "play", 47 * 60, now + 5000).status_code == 200
    assert ev(ext, w["id"], "sync", 50 * 60, now + 5000 + 3 * M).status_code == 200
    assert ev(ext, w["id"], "end", 50 * 60, now + 5000 + 3 * M + 1).status_code == 200
    f = full(web, w["id"])
    assert [e["kind"] for e in f["events"]].count("end") == 1
    assert 49.9 * 60 <= f["summary"]["played_s"] <= 50.1 * 60              # 47 minutes then, 3 now: the day is a pause
    assert len(c.get("/api/watches", headers=H(web)).json()) == 1


def test_continue_after_the_viewers_own_stop():
    web, ext, phone, w, t0 = half_watched(stop="viewer")
    assert left(ext)["id"] == w["id"]
    now = backend.now_ms()
    assert start(ext, now, media_s=47 * 60, continue_id=w["id"])["id"] == w["id"]
    assert ev(ext, w["id"], "play", 47 * 60, now + 5000).status_code == 200
    assert ev(ext, w["id"], "end", 48 * 60, now + 5000 + M).status_code == 200
    assert 47.9 * 60 <= full(web, w["id"])["summary"]["played_s"] <= 48.1 * 60


def test_the_phone_must_tap_twice_again():
    web, ext, phone, w, t0 = half_watched()
    with backend.db() as con:
        con.execute("insert or ignore into arms(watch_id, viewer_id, armed_ms, how) values(?,?,?,?)", (w["id"], 0, t0, "tap"))
    r = start(ext, backend.now_ms(), media_s=47 * 60, continue_id=w["id"])
    assert r["needs_arm"] is True and r["armed"] is False


def test_a_finished_film_is_not_offered():
    web, ext, phone, w, t0 = half_watched(played_min=106)                  # 106 of 112 minutes: only the credits left
    assert left(ext) is None


def test_leaving_in_the_end_credits_is_a_finished_film():
    # The Conjuring's last line is spoken at 1:45:13 of 1:52:00; its scene map says the rest is wordless
    web, ext, phone, w, t0 = half_watched(played_min=106)
    assert left(ext) is None
    assert c.get("/api/rack", headers=H(ext)).json()["items"][0]["status"] == "introspect"
    web, ext, phone, w, t0 = half_watched(played_min=104)                  # 1:44:00, the last scene still running
    assert left(ext)["left_s"] == 104 * 60


def test_without_a_scene_map_the_last_eight_percent_are_the_credits():
    web, ext, phone, w, t0 = half_watched(title="A Film Nobody Mapped", dur=6000, played_min=93)
    assert left(ext, "A Film Nobody Mapped", 6000) is None
    web, ext, phone, w, t0 = half_watched(title="A Film Nobody Mapped", dur=6000, played_min=91)
    assert left(ext, "A Film Nobody Mapped", 6000)["left_s"] == 91 * 60


def test_seen_to_the_end_then_gone_back_for_a_scene_is_finished():
    web, ext, phone, w, t0 = half_watched(played_min=106, stop="none")
    t = t0 + 106 * M
    assert ev(ext, w["id"], "seek", 30 * 60, t + 1000, from_s=106 * 60).status_code == 200
    assert ev(ext, w["id"], "end", 31 * 60, t + 61_000).status_code == 200
    assert left(ext) is None


def test_a_browser_that_died_mid_film_is_remembered():
    # nothing said goodbye: the Watch is still open on the server; the question itself closes it at its last sign of life
    web, ext, phone, w, t0 = half_watched(stop="none")
    d = left(ext)
    assert d and d["id"] == w["id"] and d["left_s"] == 47 * 60
    assert full(web, w["id"])["ended_ms"] == t0 + 47 * M


def test_a_few_minutes_in_is_not_offered():
    web, ext, phone, w, t0 = half_watched(played_min=2)
    assert left(ext) is None


def test_another_film_or_a_remake_of_another_length_is_not_offered():
    web, ext, phone, w, t0 = half_watched()
    assert left(ext, "Sintel", 888) is None
    assert left(ext, "The Conjuring", 5400) is None


def test_nothing_after_a_month():
    web, ext, phone, w, t0 = half_watched(days_ago=31)
    assert left(ext) is None
    assert c.post("/api/watches", json={"title": "The Conjuring", "duration_s": 6720, "continue_id": w["id"]}, headers=H(ext)).status_code == 409


def test_once_the_introspect_has_begun_the_watch_stays_as_it_is():
    web, ext, phone, w, t0 = half_watched()
    with backend.db() as con:
        cols = [r[1] for r in con.execute("pragma table_info(ai_introspect)")]
        con.execute("insert into ai_introspect(watch_id, viewer_id, status, started_ms) values(?,?,?,?)" if "started_ms" in cols
                    else "insert into ai_introspect(watch_id, viewer_id, status) values(?,?,?)",
                    (w["id"], w["viewer_id"] if "viewer_id" in w else 0, "asking", backend.now_ms())[: 4 if "started_ms" in cols else 3])
    assert left(ext) is None
    assert c.post("/api/watches", json={"title": "The Conjuring", "duration_s": 6720, "continue_id": w["id"]}, headers=H(ext)).status_code == 409


def test_the_rack_says_unfinished_and_where():
    web, ext, phone, w, t0 = half_watched()
    it = c.get("/api/rack", headers=H(ext)).json()["items"][0]
    assert it["status"] == "unfinished" and it["left_s"] == 47 * 60
    assert full(web, w["id"])["left_s"] == 47 * 60
    web2, ext2, phone2, w2, _ = half_watched(played_min=110)
    it = c.get("/api/rack", headers=H(ext2)).json()["items"][0]
    assert it["status"] == "introspect" and it["left_s"] is None


def test_a_new_watch_of_the_same_film_is_still_possible():
    web, ext, phone, w, t0 = half_watched()
    n = start(ext, backend.now_ms())
    assert n["id"] != w["id"]


def test_someone_elses_watch_cannot_be_continued():
    web, ext, phone, w, t0 = half_watched()
    web2, ext2, phone2 = person()
    assert c.post("/api/watches", json={"title": "The Conjuring", "duration_s": 6720, "continue_id": w["id"]}, headers=H(ext2)).status_code == 404


def test_no_credits_rolled_alert_for_a_film_left_unfinished():
    import notify_api
    web, ext, phone, w, t0 = half_watched(days_ago=0.03)                   # left about 40 minutes ago
    with backend.db() as con:
        vid = con.execute("select viewer_id from watches where id=?", (w["id"],)).fetchone()[0]
        assert notify_api.introspect_waiting(con, vid) == []
    web, ext, phone, w, t0 = half_watched(days_ago=0.08, played_min=110, stop="viewer")   # seen to the end
    with backend.db() as con:
        vid = con.execute("select viewer_id from watches where id=?", (w["id"],)).fetchone()[0]
        assert [a["watch_id"] for a in notify_api.introspect_waiting(con, vid)] == [w["id"]]


def test_a_scene_after_the_credits_does_not_keep_the_film_open(monkeypatch):
    # 100 minute film: words to 1:28:20, credits to 1:35:00, one more scene of a minute, then wordless to the end
    import ai_adapter as A
    sc = [{"id": "a", "t0": "0:00:00", "t1": "1:20:00", "film_side": "It begins.", "source": "dialogue"},
          {"id": "b", "t0": "1:20:00", "t1": "1:28:20", "film_side": "It ends.", "source": "dialogue"},
          {"id": "c", "t0": "1:28:20", "t1": "1:35:00", "film_side": None, "source": "silence"},
          {"id": "d", "t0": "1:35:00", "t1": "1:36:00", "film_side": "One more thing.", "source": "dialogue"},
          {"id": "e", "t0": "1:36:00", "t1": "1:40:00", "film_side": None, "source": "silence"}]
    monkeypatch.setattr(A, "film_for", lambda con, w: {"title": "Stinger", "runtime_s": 6000, "scenes": sc})
    web, ext, phone, w, t0 = half_watched(played_min=90, title="Stinger", dur=6000)      # 1:30:00, in the credits
    assert left(ext, "Stinger", 6000) is None
    web, ext, phone, w, t0 = half_watched(played_min=87, title="Stinger", dur=6000)      # 1:27:00, in the last scene
    assert left(ext, "Stinger", 6000)["id"] == w["id"]


def test_a_long_quiet_scene_with_the_ending_still_to_come_is_not_the_credits(monkeypatch):
    import ai_adapter as A
    sc = [{"id": "a", "t0": "0:00:00", "t1": "1:26:00", "film_side": "It begins.", "source": "dialogue"},
          {"id": "b", "t0": "1:26:00", "t1": "1:29:00", "film_side": None, "source": "silence"},
          {"id": "c", "t0": "1:29:00", "t1": "1:36:00", "film_side": "The ending.", "source": "dialogue"},
          {"id": "d", "t0": "1:36:00", "t1": "1:40:00", "film_side": None, "source": "silence"}]
    monkeypatch.setattr(A, "film_for", lambda con, w: {"title": "Quiet", "runtime_s": 6000, "scenes": sc})
    web, ext, phone, w, t0 = half_watched(played_min=87, title="Quiet", dur=6000)        # in the quiet scene
    assert left(ext, "Quiet", 6000)["id"] == w["id"]


def test_the_same_film_left_unfinished_twice_has_one_unfinished_watch_the_latest():
    web, ext, phone, w, t0 = half_watched(days_ago=3)
    t = backend.now_ms() - DAY
    n = start(ext, t)
    assert n["id"] != w["id"]
    ev(ext, n["id"], "play", 0, t + 1)
    for s in range(60, 601, 60):
        ev(ext, n["id"], "sync", s, t + s * 1000)
    assert ev(ext, n["id"], "end", 600, t + 601000).status_code == 200
    assert left(ext)["id"] == n["id"] and left(ext)["left_s"] == 600
    by = {i["id"]: i for i in c.get("/api/rack", headers=H(ext)).json()["items"]}
    assert by[n["id"]]["status"] == "unfinished" and by[w["id"]]["status"] == "introspect"     # the older half is a cassette of its own
    r = c.post("/api/watches", json={"title": "The Conjuring", "media_s": 0, "wall_ms": backend.now_ms(), "duration_s": 6720, "continue_id": w["id"]}, headers=H(ext))
    assert r.status_code == 409


def test_a_new_watch_stopped_in_its_first_minutes_does_not_take_the_old_ones_place():
    web, ext, phone, w, t0 = half_watched(days_ago=3)
    t = backend.now_ms() - DAY
    n = start(ext, t)
    ev(ext, n["id"], "play", 0, t + 1)
    ev(ext, n["id"], "sync", 60, t + 60000)
    assert ev(ext, n["id"], "end", 60, t + 61000).status_code == 200
    assert left(ext)["id"] == w["id"]


def test_the_same_film_on_another_service_is_the_same_film():
    # another service: another address and a running time a little off (its own logos), the same name
    web, ext, phone, w, t0 = half_watched()
    r = c.post("/api/watches/left", json={"title": "the conjuring (2013)", "duration_s": 6720 + 75}, headers=H(ext))
    assert r.json()["left"] and r.json()["left"]["id"] == w["id"]


def test_another_cut_of_the_film_is_a_watch_of_its_own():
    # a cut 20 minutes longer: minute 47 is not the same place in it, so nothing is carried over
    web, ext, phone, w, t0 = half_watched()
    assert left(ext, "The Conjuring", 6720 + 1200) is None
    assert left(ext)["id"] == w["id"]                    # back on the cut it was left in, it is still there


def test_a_film_seen_through_and_started_again_gets_the_usual_question():
    web, ext, phone, w, t0 = half_watched(played_min=106, days_ago=2)
    assert left(ext) is None
    n = start(ext, backend.now_ms())
    assert n["id"] != w["id"]


def test_changed_my_mind_brings_continue_back_and_keeps_the_answers():
    web, ext, phone, w, t0 = half_watched()
    wid = w["id"]
    assert "undo" not in full(web, wid)
    assert c.post(f"/api/watches/{wid}/introspect/next", headers=H(web)).status_code == 200      # "It didn't work for me", begun
    assert c.post(f"/api/watches/{wid}/introspect/answer", json={"n": 1, "answer": "It lost me in the cellar."}, headers=H(web)).status_code == 200
    d = full(web, wid)
    assert left(ext) is None and "left_s" not in d and d["undo"] is True
    r = c.post(f"/api/watches/{wid}/introspect/back", headers=H(web))
    assert r.status_code == 200 and r.json()["left_s"] == 47 * 60
    d = full(web, wid)
    assert left(ext)["id"] == wid and d["left_s"] == 47 * 60 and "undo" not in d
    turns = c.get(f"/api/watches/{wid}/introspect", headers=H(web)).json()
    assert "It lost me in the cellar." in json.dumps(turns)
    c.get(f"/api/watches/{wid}/introspect", headers=H(web))                                     # looking at it again changes nothing
    assert left(ext)["id"] == wid
    n = len(turns.get("turns") or []) or 1
    assert c.post(f"/api/watches/{wid}/introspect/answer", json={"n": n if n > 1 else 2, "answer": "No, it really lost me."}, headers=H(web)).status_code in (200, 409)


def test_no_way_back_once_the_introspect_was_finished():
    web, ext, phone, w, t0 = half_watched()
    wid = w["id"]
    c.post(f"/api/watches/{wid}/introspect/next", headers=H(web))
    assert c.post(f"/api/watches/{wid}/introspect/end", json={"skipped": True}, headers=H(web)).status_code == 200
    assert "undo" not in full(web, wid)
    assert c.post(f"/api/watches/{wid}/introspect/back", headers=H(web)).status_code == 409


def test_no_way_back_on_a_film_that_was_seen_through():
    web, ext, phone, w, t0 = half_watched(played_min=106)
    c.post(f"/api/watches/{w['id']}/introspect/next", headers=H(web))
    assert "undo" not in full(web, w["id"])
    assert c.post(f"/api/watches/{w['id']}/introspect/back", headers=H(web)).status_code == 409
