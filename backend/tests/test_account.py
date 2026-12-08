"""Sign-up and sign-in edges found by QA on Dec 7 2026 (gadgets checklist L1, L2, L4, L5)."""
import os
import sqlite3
import tempfile
import threading

os.environ.setdefault("SCENAPSE_DATA", tempfile.mkdtemp(prefix="scn-acct-"))
import app as core  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

c = TestClient(core.app)


def up(name, pw="password123", email=None):
    return c.post("/api/signup", json={"name": "Acct Test", "viewer_name": name, "email": email or name + "@example.com", "password": pw})


def test_two_signups_at_once_never_500():
    """L2: a double tap sends the same sign-up twice. One makes the account, the other is a plain 409."""
    core._HITS.clear()
    out = []
    ts = [threading.Thread(target=lambda: out.append(up("dbltap").status_code)) for _ in range(6)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    assert sorted(out) == [200, 409, 409, 409, 409, 409], out
    assert up("dbltap").status_code == 409


def test_unique_error_on_insert_is_409(monkeypatch):
    """L2, the exact race: both requests passed the look-up, the second insert hits the unique index."""
    core._HITS.clear()
    assert up("racer").status_code == 200
    real = core.db

    from contextlib import contextmanager

    class Blind:                                   # a connection whose look-ups see nobody, like the losing request
        def __init__(self, con):
            self.con = con

        def execute(self, q, *a):
            if q.startswith("select 1 from viewers where"):
                return self.con.execute("select 1 where 0")
            return self.con.execute(q, *a)

        def __getattr__(self, k):
            return getattr(self.con, k)

    @contextmanager
    def blind_db():
        with real() as con:
            yield Blind(con)

    monkeypatch.setattr(core, "db", blind_db)
    r = up("racer")
    assert r.status_code == 409 and "Sign in" in r.json()["error"], r.text


def test_wrong_passwords_do_not_lock_the_owner_out():
    """L4: ten wrong tries from one address stop that address, not the owner signing in from another."""
    core._HITS.clear()
    assert up("lockme").status_code == 200
    ip = {"now": "10.0.0.66"}
    real = core.client_ip
    core.client_ip = lambda request: ip["now"]
    try:
        codes = [c.post("/api/signin", json={"who": "lockme", "password": "wrong-password"}).status_code for _ in range(11)]
        assert codes[:10] == [401] * 10 and codes[10] == 429, codes
        assert c.post("/api/signin", json={"who": "lockme", "password": "password123"}).status_code == 429, "the guessing address stays out"
        ip["now"] = "10.0.0.7"
        assert c.post("/api/signin", json={"who": "lockme", "password": "password123"}).status_code == 200, "the owner, elsewhere, is not locked out"
    finally:
        core.client_ip = real
        core._HITS.clear()


def test_taste_has_a_size_and_weak_passwords_are_refused():
    """L5."""
    core._HITS.clear()
    tok = up("tastes").json()["token"]
    H = {"Authorization": "Bearer " + tok}
    assert c.post("/api/me/taste", headers=H, json={"genres": ["Drama", "Horror"], "where": ["Netflix"], "gadgets": ["Phone"]}).status_code == 200
    assert c.post("/api/me/taste", headers=H, json={"genres": ["x" * 61]}).status_code == 422
    assert c.post("/api/me/taste", headers=H, json={"genres": ["g%d" % i for i in range(41)]}).status_code == 422
    assert c.post("/api/me/taste", headers=H, json={"actors": ["a" * 50] * 20000}).status_code == 422
    r = up("weakpw", pw="aaaaaaaa")
    assert r.status_code == 422 and "guess" in r.json()["error"]
    assert up("weakpw", pw="abcd1234").status_code == 200


def test_viewer_name_can_be_corrected_while_setting_up():
    """L1: Back, edit the ViewerName, Continue. The account follows the ticket."""
    core._HITS.clear()
    tok = up("firstname").json()["token"]
    H = {"Authorization": "Bearer " + tok}
    up("takenname")
    assert c.post("/api/me/viewer-name", headers=H, json={"viewer_name": "takenname"}).status_code == 409
    assert c.post("/api/me/viewer-name", headers=H, json={"viewer_name": "no"}).status_code == 422
    r = c.post("/api/me/viewer-name", headers=H, json={"viewer_name": "secondname"})
    assert r.status_code == 200 and r.json()["viewer"]["viewer_name"] == "secondname"
    assert c.post("/api/signin", json={"who": "secondname", "password": "password123"}).status_code == 200
    assert c.post("/api/signin", json={"who": "firstname", "password": "password123"}).status_code == 401
    with core.db() as con:                         # after the set-up window the name stays
        con.execute("update viewers set created_ms=created_ms-? where watcher_name='secondname'", (core.RENAME_WINDOW_MS + 1000,))
    assert c.post("/api/me/viewer-name", headers=H, json={"viewer_name": "thirdname"}).status_code == 409
    phone = c.post("/api/signin", json={"who": "secondname", "password": "password123", "device": "phone"}).json()["token"]
    assert c.post("/api/me/viewer-name", headers={"Authorization": "Bearer " + phone}, json={"viewer_name": "fourth"}).status_code == 403


def test_the_sign_up_address_is_kept_only_as_a_salted_hash():
    core._HITS.clear()
    assert up("addrhash1").status_code == 200 and up("addrhash2").status_code == 200
    with core.db() as con:
        a, b = [r[0] for r in con.execute("select signup_ip from viewers where watcher_name in ('addrhash1','addrhash2') order by id")]
    assert a and a == b and len(a) == 24 and "testclient" not in a and "." not in a, "same place, same mark, never the address"
    assert core.addr_mark("?") is None and core.addr_mark("203.0.113.7") != core.addr_mark("203.0.113.8")
