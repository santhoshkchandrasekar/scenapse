"""Consumer-ready pass: consent, delete, download, password reset, email check, feedback, numbers, pages."""
import io
import os
import sqlite3
import sys
import tempfile
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE))
os.environ.setdefault("SCENAPSE_DATA", tempfile.mkdtemp(prefix="scn-consumer-"))
os.environ["SCENAPSE_MAIL_CAPTURE"] = "1"
os.environ["SCENAPSE_OPS_TOKEN"] = "ops-test-token"
os.environ["SCENAPSE_SUPPORT_EMAIL"] = "team@scenapse.test"
os.environ.pop("SCENAPSE_REQUIRE_CONSENT", None)

import app as core  # noqa: E402
import account_api as A  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

c = TestClient(core.app)
PW = "correct horse 9"
CSV = b"epoch_ms,ax,ay,az\n1,0.1,0.2,9.8\n2,0.1,0.2,9.8\n"


def H(tok):
    return {"Authorization": "Bearer " + tok}


def up(name, pw=PW):
    core._HITS.clear()
    r = c.post("/api/signup", json={"name": "Test " + name, "viewer_name": name, "email": name + "@mail.test", "password": pw})
    assert r.status_code == 200, r.text
    return r.json()["token"], r.json()["viewer"]["id"]


def device(name, kind):
    r = c.post("/api/signin", json={"who": name, "password": PW, "device": kind, "label": "Test " + kind})
    assert r.status_code == 200, r.text
    return r.json()["token"]


def watch(tok, title="Sintel"):
    r = c.post("/api/watches", json={"title": title, "service": "youtube"}, headers=H(tok))
    assert r.status_code == 200, r.text
    return r.json()["id"] if "id" in r.json() else r.json()["watch"]["id"]


def chunk(tok, wid, idx=0, take="take-0001"):
    r = c.post("/api/recordings", headers=H(tok), files={"file": ("c.csv", CSV, "text/csv")},
               data={"take": take, "idx": idx, "start_ms": core.now_ms() - 1000, "end_ms": core.now_ms(), "rows": 2, "watch_id": wid})
    return r


def link(kind="reset"):
    body = [m for m in A.OUTBOX if ("/" + kind + "#token=") in m["body"]][-1]["body"]
    return body.split("#token=")[1].split()[0]


# ---------- pages ----------

def test_pages_are_served_and_stand_alone():
    for p in ("/privacy", "/terms", "/support", "/account", "/reset", "/verify"):
        r = c.get(p)
        assert r.status_code == 200 and "<h1>" in r.text, p
        assert "{{" not in r.text, p                                   # every placeholder was filled
        assert "http://" not in r.text and "//cdn" not in r.text, p    # nothing loaded from another site
        assert chr(8212) not in r.text, p
    assert "team@scenapse.test" in c.get("/privacy").text
    assert c.get("/reset").headers["referrer-policy"] == "no-referrer"


def test_unknown_page_gets_a_real_page_and_api_stays_json():
    r = c.get("/no/such/page", headers={"accept": "text/html"})
    assert r.status_code == 404 and "This reel is missing" in r.text
    r = c.get("/api/no-such", headers={"accept": "text/html"})
    assert r.status_code == 404 and r.headers["content-type"].startswith("application/json")
    r = c.get("/api/me")
    assert r.status_code == 401 and r.json()["error"]                  # the existing error shape is untouched


def test_safe_headers_on_every_answer():
    r = c.get("/api/health")
    assert r.headers["x-content-type-options"] == "nosniff"


def test_legal_gives_every_client_the_same_wording():
    d = c.get("/api/legal").json()
    ids = [x["id"] for x in d["consents"]]
    assert ids == ["terms", "age18", "motion", "pulse", "voice"]          # the course consent is retired: nobody new is asked
    assert [x["id"] for x in d["consents"] if x["required"]] == ["terms", "age18"]
    assert d["min_age"] == 18 and d["version"] == A.POLICY_VERSION


# ---------- consent ----------

def test_consent_is_recorded_as_history_and_can_be_withdrawn():
    tok, vid = up("consenta")
    s = c.get("/api/me/consent", headers=H(tok)).json()
    assert not s["complete"] and s["missing"] == ["terms", "age18"] and not s["asked"]
    r = c.post("/api/me/consent", json={"grants": {"terms": True, "age18": True, "motion": True, "pulse": False}}, headers=H(tok))
    assert r.status_code == 200 and r.json()["complete"] and r.json()["grants"]["motion"] and not r.json()["grants"]["pulse"]
    c.post("/api/me/consent", json={"grants": {"motion": True}}, headers=H(tok))            # no change: no new row
    c.post("/api/me/consent", json={"grants": {"motion": False}}, headers=H(tok))           # withdrawn
    with core.db() as con:
        rows = con.execute("select kind, granted from consents where viewer_id=? and kind='motion' order by id", (vid,)).fetchall()
    assert [(r["kind"], r["granted"]) for r in rows] == [("motion", 1), ("motion", 0)]
    assert not c.get("/api/me/consent", headers=H(tok)).json()["grants"]["motion"]
    assert c.post("/api/me/consent", json={"grants": {"nonsense": True}}, headers=H(tok)).status_code == 422
    assert c.post("/api/me/consent", json={"grants": {"terms": True}, "version": "1999-01-01"}, headers=H(tok)).status_code == 409


def test_a_phone_can_show_the_consent_step_but_not_the_account():
    up("consentb")
    ph = device("consentb", "phone")
    assert c.get("/api/me/consent", headers=H(ph)).status_code == 200
    assert c.post("/api/me/consent", json={"grants": {"terms": True, "age18": True}, "surface": "android"}, headers=H(ph)).json()["complete"]
    assert c.get("/api/me/export", headers=H(ph)).status_code == 403
    assert c.post("/api/me/delete", json={"password": PW, "confirm": "DELETE"}, headers=H(ph)).status_code == 403


def test_a_new_policy_version_asks_again(monkeypatch):
    tok, _ = up("consentc")
    c.post("/api/me/consent", json={"grants": {"terms": True, "age18": True}}, headers=H(tok))
    monkeypatch.setattr(A, "POLICY_VERSION", "2099-01-01")
    s = c.get("/api/me/consent", headers=H(tok)).json()
    assert s["missing"] == ["terms"] and s["grants"]["age18"]


def test_enforced_consent_blocks_recording_until_given(monkeypatch):
    tok, _ = up("consentd")
    ph = device("consentd", "phone")
    monkeypatch.setenv("SCENAPSE_REQUIRE_CONSENT", "1")
    r = c.post("/api/watches", json={"title": "Sintel"}, headers=H(tok))
    assert r.status_code == 403 and r.json()["code"] == "consent_needed" and r.json()["missing"] == ["terms", "age18"]
    c.post("/api/me/consent", json={"grants": {"terms": True, "age18": True}}, headers=H(tok))
    wid = watch(tok)
    r = chunk(ph, wid)
    assert r.status_code == 403 and r.json()["missing"] == ["motion"]              # agreed to the terms, not to motion
    c.post("/api/me/consent", json={"grants": {"motion": True}}, headers=H(tok))
    assert chunk(ph, wid).status_code == 200
    monkeypatch.delenv("SCENAPSE_REQUIRE_CONSENT")
    tok2, _ = up("consente")
    assert c.post("/api/watches", json={"title": "Sintel"}, headers=H(tok2)).status_code == 200     # off by default: old apps keep working


# ---------- password ----------

def test_forgot_and_reset_signs_every_device_out():
    tok, vid = up("resetta")
    ph = device("resetta", "phone")
    A.OUTBOX.clear()
    r = c.post("/api/password/forgot", json={"who": "resetta@mail.test"})
    assert r.status_code == 200 and r.json()["ok"]
    t = link("reset")
    assert c.post("/api/password/reset", json={"token": t, "password": "short"}).status_code == 422
    r = c.post("/api/password/reset", json={"token": t, "password": "brand new pass 7"})
    assert r.status_code == 200 and r.json()["viewer_name"] == "resetta"
    assert c.get("/api/me", headers=H(tok)).status_code == 401 and c.post("/api/devices/ping", headers=H(ph)).status_code == 401
    core._HITS.clear()
    assert c.post("/api/signin", json={"who": "resetta", "password": PW}).status_code == 401
    assert c.post("/api/signin", json={"who": "resetta", "password": "brand new pass 7"}).status_code == 200
    assert c.post("/api/password/reset", json={"token": t, "password": "another pass 99"}).status_code == 410       # one use
    assert any("was changed" in m["subject"] for m in A.OUTBOX)
    with core.db() as con:
        assert con.execute("select email_verified_ms from viewers where id=?", (vid,)).fetchone()[0]                # the link proved the inbox


def test_forgot_never_says_whether_an_account_exists_and_links_expire():
    up("resettb")
    A.OUTBOX.clear()
    core._HITS.clear()
    a = c.post("/api/password/forgot", json={"who": "nobody@mail.test"})
    b = c.post("/api/password/forgot", json={"who": "resettb"})
    assert a.status_code == b.status_code == 200 and a.json() == b.json()
    assert len(A.OUTBOX) == 1 and A.OUTBOX[0]["to"] == "resettb@mail.test"
    t = link("reset")
    with core.db() as con:
        con.execute("update pw_resets set created_ms=created_ms-?", (A.RESET_MS + 1000,))
    assert c.post("/api/password/reset", json={"token": t, "password": "brand new pass 7"}).status_code == 410
    with core.db() as con:
        assert con.execute("select count(*) from pw_resets where token_hash=?", (t,)).fetchone()[0] == 0           # only the hash is stored


def test_only_three_reset_links_an_hour_per_account():
    up("resettc")
    A.OUTBOX.clear()
    for _ in range(5):
        core._HITS.clear()
        assert c.post("/api/password/forgot", json={"who": "resettc"}).status_code == 200
    assert len(A.OUTBOX) == 3


def test_change_password_signs_other_devices_out():
    tok, _ = up("changer")
    ph = device("changer", "phone")
    assert c.post("/api/me/password", json={"current": "wrong wrong", "password": "brand new pass 7"}, headers=H(tok)).status_code == 401
    assert c.post("/api/me/password", json={"current": PW, "password": "brand new pass 7"}, headers=H(tok)).status_code == 200
    assert c.get("/api/me", headers=H(tok)).status_code == 200 and c.post("/api/devices/ping", headers=H(ph)).status_code == 401


def test_email_is_confirmed_by_the_link_sent_after_consent():
    tok, vid = up("verifya")
    A.OUTBOX.clear()
    c.post("/api/me/consent", json={"grants": {"terms": True, "age18": True}}, headers=H(tok))
    t = link("verify")
    assert c.post("/api/email/confirm", json={"token": "x" * 30}).status_code == 410
    assert c.post("/api/email/confirm", json={"token": t}).status_code == 200
    assert c.post("/api/me/email/verify", headers=H(tok)).json()["verified"] is True


# ---------- their data ----------

def fill(name):
    tok, vid = up(name)
    ph = device(name, "phone")
    c.post("/api/me/consent", json={"grants": {"terms": True, "age18": True, "motion": True}}, headers=H(tok))
    wid = watch(tok)
    assert chunk(ph, wid, 0, "take-" + name).status_code == 200
    c.post(f"/api/watches/{wid}/events", json={"kind": "play", "media_s": 1.0}, headers=H(tok))
    c.post("/api/feedback", json={"text": "the cassette is lovely", "kind": "idea"}, headers=H(tok))
    return tok, vid, wid


def test_export_holds_everything_and_no_secrets():
    tok, vid, wid = fill("exporta")
    r = c.get("/api/me/export", headers=H(tok))
    assert r.status_code == 200 and r.headers["content-type"] == "application/zip"
    z = zipfile.ZipFile(io.BytesIO(r.content))
    names = z.namelist()
    assert {"account.json", "consent.json", "devices.json", "watches.json", "more.json", "README.txt"} <= set(names)
    assert any(n.startswith(f"recordings/watch-{wid}/") and n.endswith(".csv") for n in names)
    blob = b"".join(z.read(n) for n in names)
    assert b"exporta@mail.test" in blob and b"the cassette is lovely" in blob and b"Sintel" in blob
    assert b"scrypt$" not in blob and tok.encode() not in blob and core.sha(tok).encode() not in blob
    assert not list(core.DATA.glob("scenapse-export-*.zip"))                                   # the temp file is gone


def test_export_holds_only_the_asker():
    tok_a, _, _ = fill("exportb")
    fill("exportc")
    z = zipfile.ZipFile(io.BytesIO(c.get("/api/me/export", headers=H(tok_a)).content))
    blob = b"".join(z.read(n) for n in z.namelist())
    assert b"exportc" not in blob


def every_trace(vid, wids):
    """Any row, in any table, that still points at this viewer or their Watches."""
    con = sqlite3.connect(core.DB_PATH)
    left = {}
    for (t,) in con.execute("select name from sqlite_master where type='table' and name not like 'sqlite_%'").fetchall():
        cols = [r[1] for r in con.execute(f'pragma table_info("{t}")')]
        for col in cols:
            if col in A.VIEWER_COLS:
                n = con.execute(f'select count(*) from "{t}" where "{col}"=?', (vid,)).fetchone()[0]
            elif (col == "watch_id" or (t == "watches" and col == "id")) and wids:
                n = con.execute(f'select count(*) from "{t}" where "{col}" in ({",".join("?" * len(wids))})', wids).fetchone()[0]
            else:
                continue
            if n:
                left[f"{t}.{col}"] = n
    con.close()
    return left


def test_delete_removes_every_trace_and_leaves_everyone_else():
    tok, vid, wid = fill("deletea")
    tok_b, vid_b, wid_b = fill("deleteb")
    # a Splice hosted by A with B in it, and B asking A a question
    r = c.post("/api/splices", json={"watch_id": wid}, headers=H(tok))
    assert r.status_code == 200, r.text
    assert c.post("/api/splices/join", json={"code": r.json()["code"], "consent": True}, headers=H(tok_b)).status_code == 200
    assert c.post(f"/api/splices/{r.json()['id']}/turns", json={"answerer_id": vid, "question_text": "why?", "answer_text": "because"},
                  headers=H(tok_b)).status_code == 200
    assert every_trace(vid, [wid])
    folder = core.REC_DIR / str(vid)
    assert folder.is_dir() and any(folder.rglob("*.csv"))

    assert c.post("/api/me/delete", json={"password": PW, "confirm": "delete"}, headers=H(tok)).status_code == 422
    assert c.post("/api/me/delete", json={"password": "wrong wrong", "confirm": "DELETE"}, headers=H(tok)).status_code == 401
    A.OUTBOX.clear()
    r = c.post("/api/me/delete", json={"password": PW, "confirm": "DELETE"}, headers=H(tok))
    assert r.status_code == 200 and r.json()["removed"]["viewers"] == 1 and r.json()["removed"]["recording_files"] >= 1

    assert every_trace(vid, [wid]) == {}
    with core.db() as con:
        row = dict(con.execute("select * from viewers where id=?", (vid,)).fetchone())
    # the emptied row keeps the number out of circulation and holds nothing about the person
    assert not row.get("signup_ip")
    assert row["erased_ms"] and row["name"] == "" and row["taste"] == "{}" and "deletea" not in str(row) and "scrypt" not in str(row)
    # a job that was still running writes its result late: it is swept, and never lands on someone else
    with core.db() as con:
        con.execute("insert into feedback(viewer_id, kind, text, created_ms) values(?,?,?,?)", (vid, "other", "late write", 1))
        assert A.sweep_erased(con) == 1
    assert not folder.exists()
    assert c.get("/api/me", headers=H(tok)).status_code == 401
    core._HITS.clear()
    assert c.post("/api/signin", json={"who": "deletea", "password": PW}).status_code == 401
    assert A.OUTBOX and A.OUTBOX[-1]["to"] == "deletea@mail.test"
    # B is whole: account, Watch, recording, consent
    assert c.get("/api/me", headers=H(tok_b)).status_code == 200
    assert c.get(f"/api/watches/{wid_b}", headers=H(tok_b)).status_code == 200
    assert any((core.REC_DIR / str(vid_b)).rglob("*.csv"))
    assert c.get("/api/me/consent", headers=H(tok_b)).json()["complete"]
    with core.db() as con:
        assert con.execute("pragma foreign_key_check").fetchall() == []
    # the name and email are free again
    assert up("deletea")[1] != vid


def test_every_table_that_names_a_viewer_is_covered_by_delete():
    """If someone adds a table that points at a viewer under a new column name, this fails until VIEWER_COLS knows it."""
    con = sqlite3.connect(core.DB_PATH)
    odd = []
    for (t,) in con.execute("select name from sqlite_master where type='table' and name not like 'sqlite_%'").fetchall():
        for r in con.execute(f'pragma table_info("{t}")'):
            col = r[1]
            if t != "viewers" and ("viewer" in col or col.endswith("er_id")) and col not in A.VIEWER_COLS:
                odd.append(f"{t}.{col}")
        for fk in con.execute(f'pragma foreign_key_list("{t}")'):
            if fk[2] == "viewers" and fk[3] not in A.VIEWER_COLS:
                odd.append(f"{t}.{fk[3]} (foreign key)")
    con.close()
    assert odd == [], odd


# ---------- feedback and numbers ----------

def test_feedback_works_signed_out_and_reaches_the_team():
    A.OUTBOX.clear()
    core._HITS.clear()
    r = c.post("/api/feedback", json={"text": "sign up button is cut off", "kind": "bug", "contact": "pat@mail.test", "page": "/"})
    assert r.status_code == 200
    assert A.OUTBOX[-1]["to"] == "team@scenapse.test" and "cut off" in A.OUTBOX[-1]["body"]
    assert c.post("/api/feedback", json={"text": "x"}).status_code == 422
    assert c.post("/api/feedback", json={"text": "still here"}, headers=H("expired-token")).status_code == 200
    assert c.get("/api/ops/feedback").status_code == 401
    f = c.get("/api/ops/feedback", headers=H("ops-test-token")).json()["feedback"]
    assert f[0]["text"] == "still here" and any(x["contact"] == "pat@mail.test" for x in f)


def test_feedback_is_rate_limited():
    core._HITS.clear()
    codes = [c.post("/api/feedback", json={"text": "again and again"}).status_code for _ in range(14)]
    assert codes.count(200) == 12 and codes[-1] == 429


def test_numbers_come_from_the_product_and_need_the_ops_token():
    assert c.get("/api/ops/metrics").status_code == 401
    tok, vid = up("metrica")
    w1 = watch(tok, "Film One")
    c.post("/api/signup", json={"name": "Check", "viewer_name": "chk.solo", "email": "chk.solo@example.com", "password": PW})
    with core.db() as con:
        now = core.now_ms()
        # a finished 90 minute Watch nine days ago, by an account made ten days ago, and one today: this viewer came back
        con.execute("update viewers set created_ms=? where id=?", (now - 10 * A.DAY_MS, vid))
        con.execute("update watches set started_ms=?, ended_ms=? where id=?", (now - 9 * A.DAY_MS, now - 9 * A.DAY_MS + 5400_000, w1))
    watch(tok, "Film Two")
    m = c.get("/api/ops/metrics", headers=H("ops-test-token")).json()
    with core.db() as con:
        real = con.execute("select count(*) from viewers where email not like '%@example.com' and erased_ms is null").fetchone()[0]
    assert m["totals"]["viewers"] == real                                   # the check account is left out
    assert m["totals"]["watches_finished"] >= 1 and m["return"]["watched_on_2_or_more_days"] >= 1
    assert m["return"]["watched_again_after_day_7"] >= 1 and m["return"]["day7_pct"] is not None
    assert len(m["daily"]) == 30 and m["daily"][-1]["watches_started"] >= 1
    assert m["funnel"][0]["step"] == "Signed up" and m["funnel"][0]["viewers"] == real
    assert m["totals"]["accounts_deleted"] >= 0
    assert "ip" not in " ".join(r[1] for t in ("tally", "feedback", "consents") for r in sqlite3.connect(core.DB_PATH).execute(f"pragma table_info({t})"))


def test_ops_page_needs_the_secret_to_exist(monkeypatch):
    assert c.get("/ops").status_code == 200
    monkeypatch.delenv("SCENAPSE_OPS_TOKEN")
    assert c.get("/ops", headers={"accept": "application/json"}).status_code == 404
    assert c.get("/api/ops/metrics", headers=H("ops-test-token")).status_code == 404


# ---------- report a bug ----------

import base64  # noqa: E402

PNG = (b"\x89PNG\r\n\x1a\n" + b"\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15\xc4\x89"
       b"\x00\x00\x00\rIDATx\x9cc\xf8\xcf\xc0\x00\x00\x03\x01\x01\x00\xc9\xfe\x92\xef\x00\x00\x00\x00IEND\xaeB`\x82")
SHOT = "data:image/png;base64," + base64.b64encode(PNG).decode()


def test_a_bug_report_carries_the_screen_the_device_the_errors_and_a_screenshot():
    tok, vid = up("bugga")
    A.OUTBOX.clear()
    core._HITS.clear()
    r = c.post("/api/feedback", headers=H(tok), json={
        "text": "The cassette did not open", "kind": "bug", "page": "room.html?code=SECRET123", "surface": "android",
        "device": "Pixel 8", "os": "Android 15", "version": "app 1.4 / screens 1796700716", "viewport": "412x915@2.6", "lights": "off",
        "errors": ["TypeError: x is undefined at cassette3d.js:41", "fetch failed /api/rack?token=" + "a" * 43], "screenshot": SHOT})
    assert r.status_code == 200 and r.json()["screenshot"] is True
    fid = r.json()["id"]
    m = A.OUTBOX[-1]
    assert m["to"] == "team@scenapse.test" and "bug report" in m["subject"] and m["attach"] == (PNG, "png")
    for want in ("bugga <bugga@mail.test>", "android room.html", "Pixel 8", "Android 15", "screens 1796700716", "TypeError: x is undefined"):
        assert want in m["body"], want
    assert "SECRET123" not in m["body"] and "a" * 43 not in m["body"]                  # query strings and token-shaped text are removed
    f = c.get("/api/ops/feedback", headers=H("ops-test-token")).json()["feedback"][0]
    assert f["id"] == fid and f["has_shot"] and f["meta"]["device"] == "Pixel 8" and len(f["meta"]["errors"]) == 2 and f["page"] == "room.html"
    assert c.get(f"/api/ops/feedback/{fid}/shot").status_code == 401
    s = c.get(f"/api/ops/feedback/{fid}/shot", headers=H("ops-test-token"))
    assert s.status_code == 200 and s.content == PNG and s.headers["content-type"] == "image/png"
    # it is the viewer's data: in their download, and gone with their account
    z = zipfile.ZipFile(io.BytesIO(c.get("/api/me/export", headers=H(tok)).content))
    assert any(n.startswith("feedback/") and n.endswith(".png") for n in z.namelist())
    with core.db() as con:
        rel = con.execute("select shot from feedback where id=?", (fid,)).fetchone()[0]
    assert (core.DATA / rel).is_file()
    assert c.post("/api/me/delete", json={"password": PW, "confirm": "DELETE"}, headers=H(tok)).status_code == 200
    assert not (core.DATA / rel).exists()
    assert c.get(f"/api/ops/feedback/{fid}/shot", headers=H("ops-test-token")).status_code == 404


def test_a_bad_or_huge_screenshot_never_loses_the_words():
    core._HITS.clear()
    A.OUTBOX.clear()
    for bad in ("data:image/png;base64," + base64.b64encode(b"<script>alert(1)</script>").decode(), "not base64 at all !!!",
                "data:text/html;base64," + base64.b64encode(b"<html>").decode()):
        r = c.post("/api/feedback", json={"text": "words still arrive", "kind": "bug", "screenshot": bad})
        assert r.status_code == 200 and r.json()["screenshot"] is False
        assert A.OUTBOX[-1]["attach"] is None and "words still arrive" in A.OUTBOX[-1]["body"]
    big = "data:image/png;base64," + base64.b64encode(PNG + b"\x00" * (A.SHOT_MAX + 10)).decode()
    assert c.post("/api/feedback", json={"text": "too large a picture", "screenshot": big}).status_code in (200, 422)
    assert c.post("/api/feedback", json={"text": "plain old feedback"}).json()["screenshot"] is False        # older clients unchanged
    assert c.post("/api/feedback", json={"text": "too many", "errors": ["e"] * 21}).status_code == 422


def test_screenshots_stop_being_kept_when_their_folder_is_full(monkeypatch):
    core._HITS.clear()
    monkeypatch.setattr(A, "SHOTS_MAX", 1)
    r = c.post("/api/feedback", json={"text": "disk is nearly full", "kind": "bug", "screenshot": SHOT})
    assert r.status_code == 200 and r.json()["screenshot"] is False


def test_the_retired_course_consent_stays_with_those_who_gave_it():
    tok, vid = up("coursepast")
    assert c.get("/api/me/consent", headers=H(tok)).json()["past"] == []
    with core.db() as con:                                              # a yes given while the course ran
        con.execute("insert into consents(viewer_id, kind, granted, version, surface, at_ms) values(?,?,?,?,?,?)",
                    (vid, "study", 1, "2026-12-08", "web", core.now_ms()))
    s = c.get("/api/me/consent", headers=H(tok)).json()
    assert [x["id"] for x in s["past"]] == ["study"] and s["grants"]["study"] is True
    r = c.post("/api/me/consent", headers=H(tok), json={"grants": {"study": False}})     # still theirs to withdraw
    assert r.status_code == 200 and r.json()["past"] == [] and r.json()["grants"]["study"] is False
    for page in ("/privacy", "/terms", "/support"):
        body = c.get(page).text
        assert "student project" not in body and "is a course project" not in body and "university course" not in body
