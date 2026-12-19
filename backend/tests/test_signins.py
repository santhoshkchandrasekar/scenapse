"""Sign-ins stay one per app (Dec 14 2026). A reinstalled or re-signed-in phone app or extension replaces its own
older sign-in instead of adding a second row to Profile, and a sign-in idle past its limit no longer counts as a
ready gadget in Ready to WIRE."""
import os
import tempfile

os.environ.setdefault("SCENAPSE_DATA", tempfile.mkdtemp(prefix="scn-signins-"))
import app as core  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

c = TestClient(core.app)


def h(tok):
    return {"Authorization": "Bearer " + tok}


def signup(name):
    core._HITS.clear()
    r = c.post("/api/signup", json={"name": "Maya Rao", "viewer_name": name, "email": name + "@example.com",
                                     "password": "password123", "device": "web"})
    assert r.status_code == 200, r.text
    return r.json()["token"]


def signin(name, device, install="", label=""):
    core._HITS.clear()
    r = c.post("/api/signin", json={"who": name, "password": "password123", "device": device, "label": label, "install": install})
    assert r.status_code == 200, r.text
    return r.json()["token"]


def kinds(web):
    return [(s["kind"], s["label"]) for s in c.get("/api/me/profile", headers=h(web)).json()["sign_ins"]]


def test_same_install_replaces_its_old_sign_in():
    web = signup("si_same")
    old = signin("si_same", "phone", "android:samsung SM-S928B", "Android app")
    c.post("/api/app/web-token", headers=h(old))
    new = signin("si_same", "phone", "android:samsung SM-S928B", "Android app")
    assert [k for k, _ in kinds(web)].count("phone") == 1
    assert c.get("/api/me", headers=h(old)).status_code == 401          # the old one is signed out
    assert c.post("/api/app/web-token", headers=h(new)).status_code == 200


def test_two_phones_stay_two():
    web = signup("si_two")
    signin("si_two", "phone", "android:pixel 7", "Android app")
    signin("si_two", "phone", "ios:1f2e3d", "iPhone app")
    assert [k for k, _ in kinds(web)].count("phone") == 2


def test_no_install_keeps_old_behaviour():
    web = signup("si_old")
    signin("si_old", "phone")
    signin("si_old", "phone")
    assert [k for k, _ in kinds(web)].count("phone") == 2


def test_install_never_reaches_another_account():
    signup("si_a")
    signup("si_b")
    a = signin("si_a", "phone", "android:same model")
    signin("si_b", "phone", "android:same model")
    assert c.post("/api/app/web-token", headers=h(a)).status_code == 200   # still signed in


def test_idle_sign_in_is_not_a_ready_gadget():
    web = signup("si_idle")
    signin("si_idle", "ext", "ext:abc", "Chrome on Windows")
    d = c.get("/api/me", headers=h(web)).json()["devices"]
    assert d["ext"]["state"] == "ready"
    with core.db() as con:
        con.execute("update tokens set last_seen_ms=last_seen_ms-? where device='ext'", (31 * 86400_000,))
    d = c.get("/api/me", headers=h(web)).json()["devices"]
    assert d["ext"]["state"] == "missing"
    assert [k for k, _ in kinds(web)].count("ext") == 0
