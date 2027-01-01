"""Push: a phone's address is kept beside its sign-in, a wake goes out once per new thing, only for what the viewer
switched on, and carries nothing (push_api.py, BE-27).
Run:  python -m pytest tests"""
import base64
import importlib
import json
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
from fastapi.testclient import TestClient  # noqa: E402
import pytest  # noqa: E402

c = backend = push_api = None


@pytest.fixture(scope="module", autouse=True)
def _server():
    global c, backend, push_api
    os.environ["SCENAPSE_DATA"] = tempfile.mkdtemp(prefix="scn-push-")
    os.environ.pop("FCM_SERVICE_ACCOUNT_B64", None)
    os.environ.pop("FCM_SERVICE_ACCOUNT", None)
    for m in list(sys.modules):
        if m in ("app", "film_finder") or m.endswith("_api") or m.startswith("ai_"):
            sys.modules.pop(m, None)
    backend = importlib.import_module("app")
    push_api = sys.modules["push_api"]
    c = TestClient(backend.app)
    yield


H = lambda t: {"Authorization": "Bearer " + t}  # noqa: E731
HOUR, MIN = 3600_000, 60_000


@pytest.fixture(autouse=True)
def _fresh():
    backend._HITS.clear()
    with backend.db() as con:
        con.execute("delete from push_tokens")
        con.execute("delete from push_told")


def web(vn, notify=False):
    r = c.post("/api/signup", json={"name": "Maya Rao", "viewer_name": vn, "email": vn + "@x.io", "password": "longenough", "notify": notify})
    assert r.status_code == 200, r.text
    return r.json()["token"]


def phone(vn, install=""):
    return c.post("/api/signin", json={"who": vn + "@x.io", "password": "longenough", "device": "phone", "install": install}).json()["token"]


def vid(vn):
    with backend.db() as con:
        return con.execute("select id from viewers where watcher_name=?", (vn,)).fetchone()["id"]


def keep(t, address, **kw):
    return c.post("/api/devices/push", json={"address": address, **kw}, headers=H(t))


_n = [0]


def ready(me, title="Sinners", kind="reelview_ready"):
    _n[0] += 1
    with backend.db() as con:
        return con.execute("insert into ai_alerts(viewer_id, kind, watch_id, splice_id, title, created_ms) values(?,?,?,?,?,?)",
                           (me, kind, 5000 + _n[0], None, title, backend.now_ms())).lastrowid


class Sender:
    def __init__(self, answer=True):
        self.to, self.answer = [], answer

    def __call__(self, address):
        self.to.append(address)
        return self.answer(address) if callable(self.answer) else self.answer


def rows():
    with backend.db() as con:
        return [tuple(r) for r in con.execute("select viewer_id, platform, address from push_tokens order by address")]


def test_nothing_runs_without_the_key():
    assert push_api._account() is None and push_api.start() is False and push_api.STATE["on"] is False


def test_only_a_phone_sign_in_has_an_address_and_it_can_be_forgotten():
    t = web("pshone")
    ph, me = phone("pshone"), vid("pshone")
    assert c.post("/api/devices/push", json={"address": "abc"}).status_code == 401
    assert keep(t, "web-address").json() == {"kept": False, "push": False} and rows() == []
    assert keep(ph, " fcm-1 ").json()["kept"] is True and rows() == [(me, "android", "fcm-1")]
    keep(ph, "fcm-2")                                                                   # the push service gave the app a new one
    assert rows() == [(me, "android", "fcm-2")]
    assert keep(ph, "").json()["kept"] is False and rows() == []
    ext = c.post("/api/signin", json={"who": "pshone@x.io", "password": "longenough", "device": "ext"}).json()["token"]
    assert keep(ext, "x").status_code == 403


def test_one_install_belongs_to_the_account_signed_in_on_it():
    web("pshtwoa"), web("pshtwob")
    a, b = phone("pshtwoa"), phone("pshtwob")
    keep(a, "same-phone")
    keep(b, "same-phone")                                                               # A signed out badly, B signed in on that phone
    assert rows() == [(vid("pshtwob"), "android", "same-phone")]


def test_a_wake_goes_out_once_per_new_thing_and_only_when_the_switch_is_on():
    web("pshthree")
    ph, me = phone("pshthree"), vid("pshthree")
    keep(ph, "fcm-3")
    ready(me)
    s = Sender()
    assert push_api.tick(s) == 0 and s.to == []                                         # "REelVIEW ready" is off
    c.post("/api/me/notifications", json={"reelview": True}, headers=H(ph))
    assert push_api.tick(s) == 1 and s.to == ["fcm-3"]
    assert push_api.tick(s) == 0 and s.to == ["fcm-3"]                                  # told once
    ready(me, "Heat")
    assert push_api.tick(s) == 1 and s.to == ["fcm-3", "fcm-3"]
    got = c.post("/api/devices/ping", headers=H(ph)).json()                             # what the woken phone then asks for
    assert got["notify"] is True and {a["title"] for a in got["alerts"]} == {"Sinners", "Heat"}


def test_introspect_waiting_wakes_a_phone_that_never_asked():
    web("pshfour")
    ph, me = phone("pshfour"), vid("pshfour")
    keep(ph, "fcm-4")
    now = backend.now_ms()
    with backend.db() as con:
        con.execute("insert into watches(viewer_id, title, started_ms, ended_ms) values(?,?,?,?)", (me, "Whiplash", now - 2 * HOUR, now - 5 * MIN))
    s = Sender()
    assert push_api.tick(s) == 0
    c.post("/api/me/notifications/asked", json={"on": True}, headers=H(ph))
    with backend.db() as con:
        con.execute("delete from notify_sent")                                          # as if no device had looked since the credits
    assert push_api.tick(s) == 1 and push_api.tick(s) == 0
    with backend.db() as con:
        assert con.execute("select count(*) from notify_sent where viewer_id=?", (me,)).fetchone()[0] == 1


def test_a_seat_kept_for_a_friend_wakes_their_phone():
    host = web("pshfivea")
    web("pshfiveb")
    ph, guest = phone("pshfiveb"), vid("pshfiveb")
    keep(ph, "fcm-5")
    r = c.post("/api/plans", json={"title": "Sinners", "year": 2025, "film_ref": "tmdb:1233413", "mode": "splice", "place_kind": "streaming", "place": "Max",
                                   "at_ms": backend.now_ms() + 5 * HOUR, "remind_min": 15, "invite": ["pshfiveb"]}, headers=H(host))
    assert r.status_code == 200, r.text
    with backend.db() as con:
        assert con.execute("select count(*) from plan_alerts where viewer_id=? and kind='watch_invite'", (guest,)).fetchone()[0] == 1
    s = Sender()
    assert push_api.tick(s) == 1 and s.to == ["fcm-5"]
    c.post("/api/me/notifications", json={"seat": False}, headers=H(ph))
    with backend.db() as con:
        con.execute("delete from push_told")
    assert push_api.tick(s) == 0                                                        # switched off: no wake


def test_a_dead_address_is_dropped_a_failed_send_is_tried_again_and_a_sign_out_takes_the_address():
    web("pshsix", notify=True)
    a, b, me = phone("pshsix", "install-a"), phone("pshsix", "install-b"), vid("pshsix")
    keep(a, "old-phone"), keep(b, "new-phone")
    ready(me)
    s = Sender(lambda address: False if address == "old-phone" else None)
    assert push_api.tick(s) == 0 and rows() == [(me, "android", "new-phone")]           # dead one gone, the other not reached
    s = Sender()
    assert push_api.tick(s) == 1 and s.to == ["new-phone"]                              # nothing was marked told, so it goes now
    ready(me, "Heat")
    c.post("/api/signout", headers=H(b))
    assert push_api.tick(s) == 0 and rows() == []


def test_the_wake_carries_nothing_and_the_access_token_is_reused():
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import padding, rsa
    made = rsa.generate_private_key(public_exponent=65537, key_size=2048)       # made here, used here, never kept
    text = made.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()).decode()
    account = {"project_id": "demo-project", "client_email": "sender@demo-project.example", "private_key": text}
    os.environ["FCM_SERVICE_ACCOUNT_B64"] = base64.b64encode(json.dumps(account).encode()).decode()
    try:
        assert push_api._account()["project_id"] == "demo-project"
    finally:
        os.environ.pop("FCM_SERVICE_ACCOUNT_B64")
    calls = []

    def post(url, body, headers):
        calls.append((url, body, headers))
        if "oauth2" in url:
            jwt = body.decode().split("assertion=")[1]
            head, claim, sig = jwt.split(".")
            pad = lambda x: base64.urlsafe_b64decode(x + "=" * (-len(x) % 4))  # noqa: E731
            made.public_key().verify(pad(sig), (head + "." + claim).encode(), padding.PKCS1v15(), hashes.SHA256())
            assert json.loads(pad(claim))["scope"] == push_api.SCOPE
            return 200, json.dumps({"access_token": "test-access", "expires_in": 3600})
        if "gone" in body.decode():
            return 404, '{"error": {"status": "NOT_FOUND", "details": [{"errorCode": "UNREGISTERED"}]}}'
        if "later" in body.decode():
            return 503, "{}"
        return 200, "{}"

    f = push_api.Fcm(account, post=post)
    assert f.send("fcm-7") is True and f.send("gone") is False and f.send("later") is None
    assert sum("oauth2" in u for u, _, _ in calls) == 1                                 # one access token for all three
    url, body, headers = calls[1]
    assert url == "https://fcm.googleapis.com/v1/projects/demo-project/messages:send" and headers["Authorization"] == "Bearer test-access"
    msg = json.loads(body)["message"]
    assert msg["token"] == "fcm-7" and msg["data"] == {"scenapse": "wake"} and "notification" not in msg
    assert msg["android"]["priority"] == "HIGH"


def test_the_address_leaves_with_the_account():
    import account_api
    web("psheight")
    ph, me = phone("psheight"), vid("psheight")
    keep(ph, "fcm-8")
    ready(me)
    c.post("/api/me/notifications", json={"reelview": True}, headers=H(ph))
    assert push_api.tick(Sender()) == 1
    account_api.erase_viewer(me)
    with backend.db() as con:
        assert con.execute("select count(*) from push_tokens").fetchone()[0] == 0
        assert con.execute("select count(*) from push_told where viewer_id=?", (me,)).fetchone()[0] == 0
