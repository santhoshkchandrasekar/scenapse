"""QA third pass, Dec 7 2026. S1: Splice codes cannot be swept. S2: the app's website sign-in is short and ends with the phone's."""
import os
import sys
import tempfile

os.environ.setdefault("SCENAPSE_DATA", tempfile.mkdtemp(prefix="scn-sec-"))
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
from fastapi.testclient import TestClient  # noqa: E402
import pytest  # noqa: E402
import app as backend  # noqa: E402
import splice_api  # noqa: E402

c = TestClient(backend.app)
H = lambda t: {"Authorization": "Bearer " + t}  # noqa: E731


@pytest.fixture(autouse=True)
def _fresh_limits():
    backend._HITS.clear()


def person(vn):
    r = c.post("/api/signup", json={"name": vn.title(), "viewer_name": vn, "email": vn + "@sec.io", "password": "longenough"})
    assert r.status_code == 200, r.text
    ext = c.post("/api/signin", json={"who": vn, "password": "longenough", "device": "ext"}).json()["token"]
    phone = c.post("/api/signin", json={"who": vn, "password": "longenough", "device": "phone"}).json()["token"]
    return ext, phone, r.json()["viewer"]["id"]


def splice(vn):
    ext, phone, vid = person(vn)
    w = c.post("/api/watches", json={"title": "Sinners", "media_s": 0}, headers=H(ext)).json()
    sp = c.post("/api/splices", json={"watch_id": w["id"]}, headers=H(phone)).json()
    return sp, phone, vid


def wrong(code):
    return "AAAA" if code != "AAAA" else "CCCC"


def test_wrong_codes_are_counted_and_right_ones_are_free():
    sp, host_ph, _ = splice("sec.host1")
    _, g_ph, _ = person("sec.guess1")
    _, f_ph, _ = person("sec.friend1")
    for _ in range(5):                                   # a friend who has the code is never slowed down
        assert c.get(f"/api/splices/code/{sp['code']}", headers=H(f_ph)).status_code == 200
    bad = wrong(sp["code"])
    for i in range(splice_api.CODE_MISSES):
        url_first = i % 2 == 0
        r = c.get(f"/api/splices/code/{bad}", headers=H(g_ph)) if url_first else c.post("/api/splices/join", json={"code": bad, "consent": True}, headers=H(g_ph))
        assert r.status_code == 404
    # locked: even the right code now answers 429, on both routes, so a sweep learns nothing more
    assert c.get(f"/api/splices/code/{sp['code']}", headers=H(g_ph)).status_code == 429
    r = c.post("/api/splices/join", json={"code": sp["code"], "consent": True}, headers=H(g_ph))
    assert r.status_code == 429 and "wrong codes" in r.text
    # someone else on the same address is not locked by it
    assert c.post("/api/splices/join", json={"code": sp["code"], "consent": True}, headers=H(f_ph)).status_code == 200


def test_an_address_full_of_accounts_is_stopped_too():
    sp, _, _ = splice("sec.host2")
    bad = wrong(sp["code"])
    n = 0
    for k in range(splice_api.CODE_MISSES_ADDR // splice_api.CODE_MISSES):
        backend._HITS = {key: v for key, v in backend._HITS.items() if key.startswith("splice-code:")}   # sign-up limits are not the subject
        _, ph, _ = person(f"sec.many{k}")
        for _ in range(splice_api.CODE_MISSES):
            assert c.get(f"/api/splices/code/{bad}", headers=H(ph)).status_code == 404
            n += 1
    assert n == splice_api.CODE_MISSES_ADDR
    backend._HITS = {key: v for key, v in backend._HITS.items() if key.startswith("splice-code:")}
    _, ph, _ = person("sec.manylast")
    assert c.get(f"/api/splices/code/{sp['code']}", headers=H(ph)).status_code == 429


def test_the_host_sees_a_join_and_can_take_someone_out():
    sp, host_ph, host_id = splice("sec.host3")
    _, x_ph, x_id = person("sec.stranger3")
    host_web = c.post("/api/signin", json={"who": "sec.host3", "password": "longenough"}).json()["token"]
    cur0 = c.get("/v1/events", headers=H(host_web)).json()["cursor"]
    j = c.post("/api/splices/join", json={"code": sp["code"], "consent": True}, headers=H(x_ph))
    assert j.status_code == 200
    ev = [e for e in c.get(f"/v1/events?after={cur0}", headers=H(host_web)).json()["events"] if e.get("slot") == "splice.members"]
    assert len(ev) == 1 and ev[0]["data"]["joined"]["viewer_id"] == x_id
    seen = c.get(f"/api/splices/{sp['id']}", headers=H(host_ph)).json()
    assert [m["viewer_id"] for m in seen["members"]] == [host_id, x_id] and all(m["joined_ms"] for m in seen["members"])
    # only the host removes, and not themselves
    assert c.post(f"/api/splices/{sp['id']}/remove", json={"viewer_id": host_id}, headers=H(x_ph)).status_code == 403
    assert c.post(f"/api/splices/{sp['id']}/remove", json={"viewer_id": host_id}, headers=H(host_ph)).status_code == 409
    r = c.post(f"/api/splices/{sp['id']}/remove", json={"viewer_id": x_id}, headers=H(host_ph))
    assert r.status_code == 200 and [m["viewer_id"] for m in r.json()["members"]] == [host_id]
    # out means out: nothing more to read, no way back in with the code, and their Watch has stopped
    assert c.get(f"/api/splices/{sp['id']}", headers=H(x_ph)).status_code == 404
    assert c.get(f"/api/splices/{sp['id']}/cards", headers=H(x_ph)).status_code == 404
    assert c.post("/api/splices/join", json={"code": sp["code"], "consent": True}, headers=H(x_ph)).status_code == 403
    assert c.get("/api/watches/current", headers=H(x_ph)).json()["current_watch"] is None


def test_app_website_sign_in_is_short_single_and_ends_with_the_phone():
    _, phone, _ = person("sec.app4")
    r = c.post("/api/app/web-token", headers=H(phone)).json()
    web1 = r["token"]
    assert r["idle_ms"] == splice_api.APP_WEB_LIFE_MS == 3600_000 and r["expires_ms"] > backend.now_ms()
    assert c.get("/api/me", headers=H(web1)).status_code == 200
    assert c.post("/api/app/web-token", headers=H(web1)).status_code == 403, "a website sign-in cannot make another"
    web2 = c.post("/api/app/web-token", headers=H(phone)).json()["token"]
    assert c.get("/api/me", headers=H(web1)).status_code == 401, "one at a time per phone sign-in"
    assert c.get("/api/me", headers=H(web2)).status_code == 200
    # the hard end: an hour after it was made, however much it was used
    with backend.db() as con:
        con.execute("update tokens set expires_ms=? where token_hash=?", (backend.now_ms() - 1, backend.sha(web2)))
    assert c.get("/api/me", headers=H(web2)).status_code == 401
    web3 = c.post("/api/app/web-token", headers=H(phone)).json()["token"]
    assert c.get("/api/me", headers=H(web3)).status_code == 200, "the app simply asks again"
    # the phone signs out: its website sign-in goes with it
    assert c.post("/api/signout", headers=H(phone)).status_code == 200
    assert c.get("/api/me", headers=H(web3)).status_code == 401
    # an ordinary website sign-in is untouched by all this (12 hours idle, no hard end)
    site = c.post("/api/signin", json={"who": "sec.app4", "password": "longenough"}).json()["token"]
    with backend.db() as con:
        assert con.execute("select expires_ms, parent_hash from tokens where token_hash=?", (backend.sha(site),)).fetchone()["expires_ms"] is None
