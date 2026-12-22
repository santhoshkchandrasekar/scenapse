"""Seats by code, the email for a Watch that starts soon, and the hub (invite_api.py, Dec 22 2026).
Run:  python -m pytest tests"""
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
import importlib  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
import pytest  # noqa: E402

c = backend = account_api = None


@pytest.fixture(scope="module", autouse=True)
def _server():
    global c, backend, account_api
    os.environ["SCENAPSE_DATA"] = tempfile.mkdtemp(prefix="scn-invite-")
    os.environ["SCENAPSE_MAIL_CAPTURE"] = "1"
    for m in list(sys.modules):
        if m in ("app", "film_finder") or m.endswith("_api") or m.startswith("ai_"):
            sys.modules.pop(m, None)
    backend = importlib.import_module("app")
    account_api = sys.modules["account_api"]
    c = TestClient(backend.app)
    yield


H = lambda t: {"Authorization": "Bearer " + t}  # noqa: E731
HOUR, MIN = 3600_000, 60_000


@pytest.fixture(autouse=True)
def _fresh():
    backend._HITS.clear()
    account_api.OUTBOX.clear()


def web(vn):
    r = c.post("/api/signup", json={"name": "Maya Rao", "viewer_name": vn, "email": vn + "@x.io", "password": "longenough", "notify": False})
    assert r.status_code == 200, r.text
    return r.json()["token"]


def confirm(vn):
    with backend.db() as con:
        con.execute("update viewers set email_verified_ms=? where watcher_name=?", (backend.now_ms(), vn))


def book(t, **kw):
    b = {"title": "Parasite", "year": 2019, "film_ref": "tmdb:496243", "mode": "splice", "place_kind": "streaming", "place": "Max",
         "runtime_s": 7980, "at_ms": backend.now_ms() + 30 * HOUR}
    b.update(kw)
    r = c.post("/api/plans", json=b, headers=H(t))
    assert r.status_code == 200, r.text
    return r.json()["plan"]


def test_a_splice_has_one_code_and_a_single_has_none():
    host = web("codehost")
    p = book(host)
    assert len(p["code"]) == 6 and p["join_path"] == "/s/" + p["code"] and p["join_url"].endswith(p["join_path"])
    again = c.get("/api/plans", headers=H(host)).json()["plans"][0]
    assert again["code"] == p["code"]                               # the same code every time it is read
    single = book(host, mode="single", at_ms=backend.now_ms() + 40 * HOUR)
    assert "code" not in single
    assert c.post(f"/api/plans/{single['id']}/code", json={}, headers=H(host)).status_code == 409


def test_the_ticket_is_public_and_says_little():
    host, friend = web("tickhost"), web("tickfriend")
    p = book(host, invite=["tickfriend"])
    t = c.get("/api/seat/" + p["code"])
    assert t.status_code == 200
    d = t.json()
    assert d["state"] == "open" and d["title"] == "Parasite" and d["host"] == {"viewer_name": "tickhost", "letter": "T"}
    assert d["in"] == [] and d["open"] == 3                          # asked, not answered: held, never named
    assert "email" not in t.text and "Maya" not in t.text
    assert c.get("/api/seat/" + p["code"].lower()).status_code == 200
    assert c.get("/api/seat/ZZZZZZ").status_code == 404
    assert c.get("/s/" + p["code"]).status_code in (200, 404)        # the page file ships with the site, not the server


def test_take_a_seat_by_code_and_the_host_hears():
    host, friend = web("takehost"), web("takefriend")
    p = book(host)
    assert c.post(f"/api/seat/{p['code']}/take", json={}).status_code == 401
    r = c.post(f"/api/seat/{p['code']}/take", json={}, headers=H(friend))
    assert r.status_code == 200 and r.json()["took"] is True
    mine = r.json()["plan"]
    assert mine["my_state"] == "in" and "code" not in mine           # a guest never holds the code
    assert mine["remind_mins"] == [120, 10]                          # their own reminder times
    assert c.post(f"/api/seat/{p['code']}/take", json={}, headers=H(friend)).json()["took"] is False
    seen = c.get("/api/plans", headers=H(host)).json()
    seat = seen["plans"][0]["seats"][0]
    assert seat["viewer_name"] == "takefriend" and seat["state"] == "in" and seat["via"] == "code"
    assert [a["kind"] for a in seen["alerts"]] == ["seat_answer"] and seen["alerts"][0]["going"] is True
    with backend.db() as con:
        assert con.execute("select consent_ms from plan_seats where plan_id=?", (p["id"],)).fetchone()["consent_ms"]
    assert c.get("/api/seat/" + p["code"]).json()["in"] == [{"viewer_name": "takefriend", "letter": "T"}]
    assert c.post(f"/api/seat/{p['code']}/take", json={}, headers=H(host)).json()["took"] is False     # the host's own code


def test_five_seats_with_the_host():
    host = web("fullhost")
    p = book(host)
    for i in range(4):
        assert c.post(f"/api/seat/{p['code']}/take", json={}, headers=H(web(f"fullg{i}"))).status_code == 200
    late = web("fulllate")
    assert c.get("/api/seat/" + p["code"]).json()["state"] == "full"
    assert c.post(f"/api/seat/{p['code']}/take", json={}, headers=H(late)).status_code == 409


def test_a_seat_taken_back_stays_back_and_a_new_code_ends_the_old():
    host, friend = web("backhost"), web("backfriend")
    p = book(host)
    assert c.post(f"/api/seat/{p['code']}/take", json={}, headers=H(friend)).status_code == 200
    r = c.post(f"/api/plans/{p['id']}/seats/remove", json={"viewer_name": "backfriend"}, headers=H(host))
    assert r.json()["plan"]["seats"] == []
    assert c.post(f"/api/seat/{p['code']}/take", json={}, headers=H(friend)).status_code == 403
    new = c.post(f"/api/plans/{p['id']}/code", json={"fresh": True}, headers=H(host)).json()["plan"]["code"]
    assert new != p["code"] and c.get("/api/seat/" + p["code"]).status_code == 404
    assert c.post(f"/api/seat/{new}/take", json={}, headers=H(friend)).status_code == 403            # still out with the new code
    assert c.post(f"/api/plans/{p['id']}/code", json={"fresh": True}, headers=H(friend)).status_code == 404
    c.post(f"/api/plans/{p['id']}/invite", json={"viewer_name": "backfriend"}, headers=H(host))       # asked back by name
    assert c.post(f"/api/seat/{new}/take", json={}, headers=H(friend)).status_code == 200


def test_a_code_shown_before_booking():
    host, friend = web("drafthost"), web("draftfriend")
    d = c.post("/api/plan-codes", headers=H(host)).json()
    assert c.post("/api/plan-codes", headers=H(host)).json()["code"] == d["code"]
    t = c.get("/api/seat/" + d["code"]).json()
    assert t == {"state": "booking", "host": {"viewer_name": "drafthost", "letter": "D"}}
    assert c.post(f"/api/seat/{d['code']}/take", json={}, headers=H(friend)).status_code == 409
    p = book(host, code=d["code"])
    assert p["code"] == d["code"]
    assert c.post(f"/api/seat/{d['code']}/take", json={}, headers=H(friend)).status_code == 200
    other = book(friend, code=d["code"], at_ms=backend.now_ms() + 50 * HOUR)                           # someone else's code is not theirs to use
    assert other["code"] != d["code"]


def test_over_and_called_off():
    host, friend = web("overhost"), web("overfriend")
    p = book(host)
    with backend.db() as con:
        con.execute("update watch_plans set at_ms=? where id=?", (backend.now_ms() - 5 * HOUR, p["id"]))
    assert c.get("/api/seat/" + p["code"]).json()["state"] == "over"
    assert c.post(f"/api/seat/{p['code']}/take", json={}, headers=H(friend)).status_code == 410
    q = book(host, at_ms=backend.now_ms() + 60 * HOUR)
    c.post(f"/api/plans/{q['id']}/cancel", headers=H(host))
    assert c.get("/api/seat/" + q["code"]).status_code == 410


def test_wrong_codes_rest_after_twenty():
    for _ in range(20):
        assert c.get("/api/seat/AAAAAA").status_code == 404
    assert c.get("/api/seat/AAAAAA").status_code == 429


def test_a_seat_by_name_for_a_watch_that_starts_soon_is_mailed_once():
    host, far, near, quiet, unsure = web("mailhost"), web("mailfar"), web("mailnear"), web("mailquiet"), web("mailunsure")
    for vn in ("mailfar", "mailnear", "mailquiet"):
        confirm(vn)
    c.post("/api/me/notifications", json={"seat": False}, headers=H(quiet))
    account_api.OUTBOX.clear()
    book(host, invite=["mailfar"])                                    # tomorrow: the app tells them when they open it
    assert account_api.OUTBOX == []
    p = book(host, at_ms=backend.now_ms() + 10 * MIN, invite=["mailnear", "mailquiet", "mailunsure"])
    assert [m["to"] for m in account_api.OUTBOX] == ["mailnear@x.io"]  # not the switched-off viewer, not an unconfirmed address
    m = account_api.OUTBOX[0]
    assert m["subject"] == "mailhost kept you a seat: Parasite" and "/s/" + p["code"] in m["body"]
    c.post(f"/api/plans/{p['id']}/invite", json={"viewer_name": "mailnear"}, headers=H(host))
    assert len(account_api.OUTBOX) == 1


def test_the_hub_lists_and_counts_what_is_new():
    host, friend = web("hubhost"), web("hubfriend")
    p = book(host, invite=["hubfriend"])
    f = c.get("/api/me/feed", headers=H(friend)).json()
    assert f["new"] == 1 and f["items"][0]["kind"] == "watch_invite" and f["items"][0]["viewer_name"] == "hubhost"
    assert f["items"][0]["can_answer"] is True and f["items"][0]["new"] is True
    assert c.post("/api/me/feed/seen", headers=H(friend)).json()["new"] == 0
    kept = c.get("/api/me/feed", headers=H(friend)).json()
    assert len(kept["items"]) == 1 and kept["items"][0]["new"] is False                              # read, still listed
    assert c.get("/api/me/notifications", headers=H(friend)).json()["prefs"]["seat"] is True         # the choices are untouched
    c.post(f"/api/plans/{p['id']}/answer", json={"going": True}, headers=H(friend))
    h = c.get("/api/me/feed", headers=H(host)).json()
    assert h["new"] == 1 and h["items"][0]["kind"] == "seat_answer" and h["items"][0]["going"] is True and h["items"][0]["viewer_name"] == "hubfriend"
    assert c.get("/api/me/feed", headers=H(friend)).json()["items"][0]["can_answer"] is False
    ph = c.post("/api/signin", json={"who": "hubhost@x.io", "password": "longenough", "device": "phone"}).json()["token"]
    assert c.post("/api/devices/ping", json={}, headers=H(ph)).json()["hub_new"] == 1
    assert c.get("/api/me/feed", headers=H(ph)).status_code == 403                                   # the phone token lists nothing itself


def test_a_booked_splice_says_same_room_in_one_place():
    import invite_api
    host, guest = web("roomhost"), web("roomguest")
    p = book(host, title="Heat", film_ref="tmdb:949", invite=["roomguest"])
    assert p["same_room"] is True
    assert c.get("/api/seat/" + p["code"]).json()["same_room"] is True
    mine = [x for x in c.get("/api/plans", headers=H(guest)).json()["plans"] if x["id"] == p["id"]][0]
    assert mine["same_room"] is True and "code" not in mine                # a guest sees the rule, never the code
    single = book(host, title="Ran", film_ref="tmdb:11645", mode="single", at_ms=backend.now_ms() + 40 * HOUR)
    assert "same_room" not in single
    invite_api.SAME_ROOM = False
    try:
        assert c.get("/api/seat/" + p["code"]).json()["same_room"] is False
    finally:
        invite_api.SAME_ROOM = True
