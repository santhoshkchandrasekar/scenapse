"""The viewer's own profile (profile_api.py, Dec 8 2026): photo, name and ViewerName, email change, sign-ins,
the extension link by email, and the website opened signed in from the app."""
import base64
import os
import tempfile

os.environ.setdefault("SCENAPSE_DATA", tempfile.mkdtemp(prefix="scn-prof-"))
os.environ["SCENAPSE_MAIL_CAPTURE"] = "1"
import app as core  # noqa: E402
import account_api  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

c = TestClient(core.app)
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
JPG = b"\xff\xd8\xff\xe0" + b"\x00" * 64
WEBP = b"RIFF\x00\x00\x00\x00WEBPVP8 " + b"\x00" * 64


def new(name, device="web"):
    core._HITS.clear()
    r = c.post("/api/signup", json={"name": "Maya Rao", "viewer_name": name, "email": name + "@example.com",
                                     "password": "password123", "device": device})
    assert r.status_code == 200, r.text
    return r.json()["token"]


def h(tok):
    return {"Authorization": "Bearer " + tok}


def data_url(b, kind="png"):
    return "data:image/" + kind + ";base64," + base64.b64encode(b).decode()


def age(name, ms):
    with core.db() as con:
        con.execute("update viewers set created_ms=created_ms-? where watcher_name=?", (ms, name))


def test_profile_reads_the_viewer_and_no_sample():
    t = new("pf_read")
    d = c.get("/api/me/profile", headers=h(t)).json()
    assert d["viewer"]["viewer_name"] == "pf_read" and d["viewer"]["name"] == "Maya Rao"
    assert d["avatar"] is None and d["email"] == "pf_read@example.com" and d["email_verified"] is False
    assert [s["kind"] for s in d["sign_ins"]] == ["web"] and d["sign_ins"][0]["current"] is True


def test_photo_upload_serve_replace_delete():
    t = new("pf_photo")
    r = c.post("/api/me/avatar", json={"image": data_url(PNG)}, headers=h(t))
    assert r.status_code == 200, r.text
    a1 = r.json()["avatar"]
    g = c.get(a1)
    assert g.status_code == 200 and g.content == PNG and g.headers["content-type"] == "image/png"
    assert "immutable" in g.headers["cache-control"] and g.headers["x-content-type-options"] == "nosniff"
    a2 = c.post("/api/me/avatar", json={"image": data_url(WEBP, "webp")}, headers=h(t)).json()["avatar"]
    assert a2 != a1 and c.get(a1).status_code == 404 and c.get(a2).headers["content-type"] == "image/webp"
    assert c.get("/api/me/profile", headers=h(t)).json()["avatar"] == a2
    assert c.delete("/api/me/avatar", headers=h(t)).json()["avatar"] is None
    assert c.get(a2).status_code == 404


def test_photo_type_comes_from_the_bytes_and_size_is_capped():
    t = new("pf_bad")
    svg = b"<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>"
    assert c.post("/api/me/avatar", json={"image": data_url(svg, "png")}, headers=h(t)).status_code == 415
    assert c.post("/api/me/avatar", json={"image": "not a picture at all"}, headers=h(t)).status_code == 422
    big = JPG + b"\x00" * (401 * 1024)
    r = c.post("/api/me/avatar", json={"image": data_url(big, "jpeg")}, headers=h(t))
    assert r.status_code in (413, 422)
    assert c.get("/avatar/../../etc/passwd").status_code == 404
    assert c.get("/avatar/short").status_code == 404


def test_name_any_time_viewer_name_free_while_new_then_monthly():
    t = new("pf_name")
    r = c.post("/api/me/profile", json={"name": "  Maya   R  "}, headers=h(t))
    assert r.status_code == 200 and r.json()["viewer"]["name"] == "Maya R"
    assert c.post("/api/me/profile", json={"viewer_name": "pf_name2"}, headers=h(t)).status_code == 200
    assert c.post("/api/me/profile", json={"viewer_name": "pf_name3"}, headers=h(t)).status_code == 200   # still new
    age("pf_name3", 31 * 60_000)
    r = c.post("/api/me/profile", json={"viewer_name": "pf_name4"}, headers=h(t))
    assert r.status_code == 200 and r.json()["viewer_name_next_ms"] > core.now_ms()
    r = c.post("/api/me/profile", json={"viewer_name": "pf_name5"}, headers=h(t))
    assert r.status_code == 409 and "again after" in r.json()["error"]
    assert c.post("/api/me/profile", json={"viewer_name": "x"}, headers=h(t)).status_code in (409, 422)
    new("pf_taken")
    with core.db() as con:
        con.execute("update viewers set viewer_name_ms=null where watcher_name='pf_name4'")
    assert c.post("/api/me/profile", json={"viewer_name": "PF_TAKEN"}, headers=h(t)).status_code == 409
    assert c.post("/api/me/profile", json={"name": "   "}, headers=h(t)).status_code == 422


def test_email_change_needs_password_link_and_tells_the_old_address():
    t = new("pf_mail")
    account_api.OUTBOX.clear()
    assert c.post("/api/me/email", json={"email": "new@example.com", "password": "wrong-pass"}, headers=h(t)).status_code == 401
    new("pf_other")
    assert c.post("/api/me/email", json={"email": "pf_other@example.com", "password": "password123"}, headers=h(t)).status_code == 409
    r = c.post("/api/me/email", json={"email": "maya.new@example.com", "password": "password123"}, headers=h(t))
    assert r.status_code == 200 and r.json()["sent"] is True
    m = [x for x in account_api.OUTBOX if x["to"] == "maya.new@example.com"][-1]
    tok = m["body"].split("/email-change#token=")[1].split()[0]
    assert c.get("/api/me", headers=h(t)).json()["viewer"]["email"] == "pf_mail@example.com"    # not until the link
    r = c.post("/api/email/change", json={"token": tok})
    assert r.status_code == 200 and r.json()["email"] == "maya.new@example.com"
    assert c.get("/api/me", headers=h(t)).json()["viewer"]["email"] == "maya.new@example.com"
    assert any(x["to"] == "pf_mail@example.com" and "was changed" in x["subject"] for x in account_api.OUTBOX)
    assert c.post("/api/email/change", json={"token": tok}).status_code == 410          # once
    assert c.get("/api/me/profile", headers=h(t)).json()["email_verified"] is True
    assert c.get("/email-change").status_code == 200


def test_sign_ins_list_and_sign_out_another():
    t = new("pf_dev")
    r = c.post("/api/signin", json={"who": "pf_dev", "password": "password123", "device": "ext", "label": "Chrome on Windows"})
    ext = r.json()["token"]
    ins = c.get("/api/me/profile", headers=h(t)).json()["sign_ins"]
    assert {s["kind"] for s in ins} == {"web", "ext"}
    me_id = [s["id"] for s in ins if s["current"]][0]
    ext_id = [s["id"] for s in ins if s["kind"] == "ext"][0]
    assert c.post("/api/me/signins/signout", json={"id": me_id}, headers=h(t)).status_code == 409
    r = c.post("/api/me/signins/signout", json={"id": ext_id}, headers=h(t))
    assert r.status_code == 200 and [s["kind"] for s in r.json()["sign_ins"]] == ["web"]
    assert c.post("/api/devices/ping", headers=h(ext)).status_code == 401
    other = new("pf_dev2")
    assert c.post("/api/me/signins/signout", json={"id": me_id}, headers=h(other)).status_code == 404


def test_send_extension_mails_the_viewer_and_is_limited():
    t = new("pf_ext")
    account_api.OUTBOX.clear()
    d = c.post("/api/me/send-extension", headers=h(t)).json()
    assert d["sent"] is True and d["to"] == "pf_ext@example.com" and d["address"].endswith("/get")
    m = account_api.OUTBOX[-1]
    assert m["to"] == "pf_ext@example.com" and "/get/extension" in m["body"] and "pf_ext" in m["body"]
    assert "—" not in m["body"] and "–" not in m["body"]
    c.post("/api/me/send-extension", headers=h(t))
    c.post("/api/me/send-extension", headers=h(t))
    assert c.post("/api/me/send-extension", headers=h(t)).status_code == 429


def test_web_link_opens_the_website_signed_in_once():
    t = new("pf_web")
    d = c.post("/api/me/web-link", headers=h(t)).json()
    code = d["url"].split("/open#c=")[1]
    r = c.post("/api/web/claim", json={"code": code})
    assert r.status_code == 200
    web = r.json()["token"]
    assert c.get("/api/me", headers=h(web)).json()["viewer"]["viewer_name"] == "pf_web"
    assert c.post("/api/web/claim", json={"code": code}).status_code == 410
    d = c.post("/api/me/web-link", headers=h(t)).json()
    code = d["url"].split("/open#c=")[1]
    with core.db() as con:
        con.execute("update web_links set created_ms=created_ms-? where token_hash=?", (6 * 60_000, core.sha(code)))
    assert c.post("/api/web/claim", json={"code": code}).status_code == 410
    assert c.get("/open").status_code == 200


def test_phone_and_extension_sign_ins_cannot_use_profile_routes():
    core._HITS.clear()
    t = new("pf_scope", device="phone")
    for m, p in (("get", "/api/me/profile"), ("post", "/api/me/web-link"), ("post", "/api/me/send-extension")):
        assert getattr(c, m)(p, headers=h(t)).status_code == 403


def test_delete_account_removes_the_photo():
    t = new("pf_gone")
    a = c.post("/api/me/avatar", json={"image": data_url(JPG, "jpeg")}, headers=h(t)).json()["avatar"]
    r = c.post("/api/me/delete", json={"password": "password123", "confirm": "DELETE"}, headers=h(t))
    assert r.status_code == 200, r.text
    assert c.get(a).status_code == 404
