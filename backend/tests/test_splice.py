"""Splice Watches, the double tap and SpliceCast.  Run:  python -m pytest tests"""
import math
import os
import sys
import tempfile

os.environ.setdefault("SCENAPSE_DATA", tempfile.mkdtemp())
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
from fastapi.testclient import TestClient
import pytest
import app as backend
import splice_api

c = TestClient(backend.app)
H = lambda t: {"Authorization": "Bearer " + t}


@pytest.fixture(autouse=True)
def _fresh_limits():
    backend._HITS.clear()


def person(name, vn):
    r = c.post("/api/signup", json={"name": name, "viewer_name": vn, "email": vn + "@x.io", "password": "longenough"})
    assert r.status_code == 200, r.text
    ext = c.post("/api/signin", json={"who": vn, "password": "longenough", "device": "ext"}).json()["token"]
    phone = c.post("/api/signin", json={"who": vn, "password": "longenough", "device": "phone"}).json()["token"]
    return ext, phone


def motion_csv(t0, t1, bursts):
    """20 Hz pocket readings: still, with a burst of movement at each wall time in bursts."""
    rows = ["epoch_ms,ax,ay,az,gx,gy,gz,rot_alpha,rot_beta,rot_gamma"]
    t, k = t0, 0
    while t < t1:
        jolt = any(abs(t - b) < 8000 for b in bursts)
        a = 2.5 * math.sin(k * 1.7) if jolt else 0.01 * math.sin(k * 3.1)
        rows.append(f"{t},{a:.3f},0.1,{9.8 + a:.3f},0,0,0,0,0,0")
        t += 50
        k += 1
    return ("\n".join(rows) + "\n").encode()


def upload(phone, watch_id, t0, t1, bursts, take):
    r = c.post("/api/recordings", data={"take": take, "idx": 0, "start_ms": t0, "end_ms": t1, "rows": 1, "watch_id": watch_id},
               files={"file": ("c.csv", motion_csv(t0, t1, bursts), "text/csv")}, headers=H(phone))
    assert r.status_code == 200, r.text
    assert r.json()["watch_id"] == watch_id


def voice_problems(q):
    """The shared voice gate when ai-core sits next to the backend, else its question rules in short."""
    import pathlib, re
    for up in pathlib.Path(__file__).resolve().parents:
        if (up / "ai-core" / "agents" / "voice_gate.py").exists():
            sys.path.insert(0, str(up / "ai-core" / "agents"))
            import voice_gate
            return voice_gate.check_question(q)
    bad = re.search(r"\b(body|moved|still|shift\w*|moments?)\b|\d", q, re.I)
    return [bad.group(0)] if bad or q.count("?") != 1 else []


def test_single_watch_double_tap():
    ext, phone = person("Ana Solo", "ana.solo")
    w = c.post("/api/watches", json={"title": "Sintel", "media_s": 0}, headers=H(ext)).json()
    cur = c.get("/api/watches/current", headers=H(phone)).json()["current_watch"]
    assert cur["needs_arm"] is True and cur["splice"] is None
    assert c.get(f"/api/watches/{w['id']}/go", headers=H(ext)).json()["release"] is False
    g = c.post(f"/api/watches/{w['id']}/arm", json={"how": "knock"}, headers=H(phone)).json()
    assert g["release"] is True and g["armed"][0]["how"] == "knock"
    assert c.get(f"/api/watches/{w['id']}/go", headers=H(ext)).json()["release"] is True
    assert c.get("/api/watches/current", headers=H(phone)).json()["current_watch"]["needs_arm"] is False
    # the phone token stays write-only; the app trades it for a website sign-in to show V3's pages
    assert c.get(f"/api/watches/{w['id']}/cassette", headers=H(phone)).status_code == 403
    assert c.post("/api/app/web-token", headers=H(ext)).status_code == 403
    web = c.post("/api/app/web-token", headers=H(phone)).json()["token"]
    assert c.get(f"/api/watches/{w['id']}/cassette", headers=H(web)).status_code == 200
    assert c.get("/api/rack", headers=H(web)).status_code == 200
    # an extension token may open a Splice from the film card and take it back (0.3.23), but not join one or read cards
    opened = c.post("/api/splices", json={"watch_id": w["id"]}, headers=H(ext))
    assert opened.status_code == 200
    assert c.post("/api/splices/join", json={"code": opened.json()["code"], "consent": True}, headers=H(ext)).status_code == 403
    assert c.get(f"/api/splices/{opened.json()['id']}", headers=H(ext)).status_code == 403
    assert c.post(f"/api/splices/{opened.json()['id']}/undo", headers=H(ext)).status_code == 200


def test_splice_end_to_end():
    now = backend.now_ms()
    t0 = now - 14 * 60_000
    s_ext, s_ph = person("Santhosh K", "santhosh.k")
    _, d_ph = person("Dev R", "dev.r")
    _, t_ph = person("Tara M", "tara.m")

    host = c.post("/api/watches", json={"title": "Sinners", "service": "HBO Max", "media_s": 0, "wall_ms": t0}, headers=H(s_ext)).json()
    sp = c.post("/api/splices", json={"watch_id": host["id"]}, headers=H(s_ph)).json()
    assert len(sp["code"]) == 4 and sp["you_are_host"] and sp["join_path"].endswith(sp["code"])
    assert c.post("/api/splices", json={"watch_id": host["id"]}, headers=H(s_ph)).json()["id"] == sp["id"]   # same Splice

    assert sp["code"] in c.get(sp["join_path"]).text
    pv = c.get(f"/api/splices/code/{sp['code'].lower()}", headers=H(d_ph)).json()
    assert pv["film"]["title"] == "Sinners" and pv["host"]["name"] == "Santhosh" and "code" not in pv
    assert c.post("/api/splices/join", json={"code": sp["code"]}, headers=H(d_ph)).status_code == 422      # no consent
    j = c.post("/api/splices/join", json={"code": sp["code"], "consent": True}, headers=H(d_ph)).json()
    dev_w = j["current_watch"]
    assert dev_w["title"] == "Sinners" and dev_w["splice"]["id"] == sp["id"] and dev_w["needs_arm"]
    assert dev_w["last_event"]["kind"] == "start"                       # host clock copied on join
    tara_w = c.post("/api/splices/join", json={"code": sp["code"], "consent": True}, headers=H(t_ph)).json()["current_watch"]

    # the film waits for the host's tap, whoever else has tapped (BE-24): a friend's tap only says "ready"
    c.post(f"/api/watches/{dev_w['id']}/arm", json={"how": "button"}, headers=H(d_ph))
    g = c.get(f"/api/watches/{host['id']}/go", headers=H(s_ext)).json()
    assert g["release"] is False and g["host_go"] is True and g["host_armed"] is False and g["total"] == 3
    assert [p["name"] for p in g["armed"]] == ["Dev"] and [p["name"] for p in g["waiting"]] == ["Santhosh", "Tara"]
    assert [p["host"] for p in g["waiting"]] == [True, False] and g["waiting"][0]["you"] is True
    assert c.post(f"/api/splices/{sp['id']}/skip", json={"viewer_id": g["waiting"][1]["viewer_id"]}, headers=H(s_ph)).status_code == 409
    assert c.post(f"/api/splices/{sp['id']}/skip", json={"viewer_id": 1}, headers=H(d_ph)).status_code == 403   # not the host
    # every phone is given the same list: Dev's own Watch answers with the same people in the same states
    gd = c.get(f"/api/watches/{dev_w['id']}/go", headers=H(d_ph)).json()
    assert [p["name"] for p in gd["armed"]] == ["Dev"] and [p["name"] for p in gd["waiting"]] == ["Santhosh", "Tara"]
    assert gd["armed"][0]["you"] is True and gd["release"] is False
    # the host taps last and the film starts, with Tara still to tap; her later tap still counts
    g = c.post(f"/api/watches/{host['id']}/arm", json={}, headers=H(s_ph)).json()
    assert g["release"] is True and g["host_armed"] is True and [p["name"] for p in g["waiting"]] == ["Tara"]
    c.post(f"/api/watches/{tara_w['id']}/arm", json={}, headers=H(t_ph))
    g = c.get(f"/api/watches/{host['id']}/go", headers=H(s_ext)).json()
    assert g["release"] is True and not g["waiting"] and len(g["armed"]) == 3

    # the host's clock reaches every friend
    assert c.post(f"/api/watches/{host['id']}/events", json={"kind": "pause", "media_s": 300, "wall_ms": t0 + 300_000}, headers=H(s_ext)).status_code == 200
    assert c.post(f"/api/watches/{host['id']}/events", json={"kind": "play", "media_s": 300, "wall_ms": t0 + 300_000}, headers=H(s_ext)).status_code == 200
    cur = c.get("/api/watches/current", headers=H(d_ph)).json()["current_watch"]
    assert cur["playing"] is True and cur["media_now_s"] > 700

    # bodies: Dev jolts at film 2:00 and 9:00, Tara at 6:00, Santhosh stays still
    end = t0 + 13 * 60_000
    upload(s_ph, host["id"], t0, end, [], "take-sk1")
    upload(d_ph, dev_w["id"], t0, end, [t0 + 120_000, t0 + 540_000], "take-dv1")
    upload(t_ph, tara_w["id"], t0, end, [t0 + 360_000], "take-tm1")

    assert c.get(f"/api/splices/{sp['id']}/cards", headers=H(d_ph)).json() == {"open": False, "cards": []}
    c.post(f"/api/watches/{host['id']}/events", json={"kind": "end", "media_s": 780, "wall_ms": end}, headers=H(s_ext))
    assert c.get("/api/watches/current", headers=H(t_ph)).json()["current_watch"] is None     # friends end with the host

    hands = {n: c.get(f"/api/splices/{sp['id']}/cards", headers=H(t)).json()["cards"] for n, t in
             [("S", s_ph), ("D", d_ph), ("T", t_ph)]}
    texts = [x["text"] for h in hands.values() for x in h]
    assert len(texts) == len(set(texts)) == 9                              # 3 about each person, no card twice
    for n, h in hands.items():
        assert all(x["about"]["name"][0] != n for x in h)                  # never a card about yourself
    about_dev = [x for h in hands.values() for x in h if x["about"]["name"] == "Dev"]
    moved = sorted(x["at_s"] for x in about_dev if x["kind"] == "moved")
    assert len(moved) == 2 and abs(moved[0] - 120) <= 20 and abs(moved[1] - 540) <= 20, about_dev
    for x in texts:                                                        # Santhosh's voice rules: no body, no digits, one open question
        assert voice_problems(x) == [], (x, voice_problems(x))
    still = [x for h in hands.values() for x in h if x["kind"] == "still"]
    assert still, "a long still stretch should become a card"

    card = next(x for x in hands["S"] if x["about"]["name"] == "Dev")
    t = c.post(f"/api/splices/{sp['id']}/turns", json={"card_id": card["id"], "answer_text": "The crash. I actually flinched."},
               headers=H(s_ph)).json()
    assert t["answerer"]["name"] == "Dev" and t["asker"]["name"] == "Santhosh" and t["question"] == card["text"]
    assert c.post(f"/api/splices/{sp['id']}/turns", json={"card_id": card["id"], "answer_text": "x"}, headers=H(d_ph)).status_code == 404
    assert c.post(f"/api/splices/{sp['id']}/turns", json={"answerer_id": t["asker"]["viewer_id"], "question_text": "Me?",
                                                          "answer_text": "x"}, headers=H(s_ph)).status_code == 422
    free = c.post(f"/api/splices/{sp['id']}/turns", json={"answerer_id": t["asker"]["viewer_id"], "question_text": "Why the ending?",
                                                          "answer_text": "It felt earned."}, headers=H(t_ph)).json()
    assert free["answerer"]["name"] == "Santhosh"
    assert len(c.get(f"/api/splices/{sp['id']}/turns", headers=H(d_ph)).json()) == 2
    assert c.get(f"/api/splices/{sp['id']}/cards", headers=H(s_ph)).json()["cards"][0]["asked"] in (True, False)

    # the agents' questions arrive later: every unasked card is swapped for them, the asked one stays
    ids = {x["about"]["name"]: x["about"]["viewer_id"] for h in hands.values() for x in h}
    sid = t["asker"]["viewer_id"]
    ai = [{"asker_id": sid, "target_id": ids["Dev"], "text": "Dev, what did the last scene leave you with?"},
          {"asker_id": ids["Dev"], "target_id": ids["Tara"], "text": "Tara, which line stayed with you?"},
          {"asker_id": ids["Tara"], "target_id": sid, "text": "Santhosh, what would you change about the ending?"}]
    real, splice_api._ai_questions = splice_api._ai_questions, (lambda con, s: ai)
    try:
        now = {n: c.get(f"/api/splices/{sp['id']}/cards", headers=H(tk)).json()["cards"] for n, tk in
               [("S", s_ph), ("D", d_ph), ("T", t_ph)]}
    finally:
        splice_api._ai_questions = real
    assert [x["text"] for x in now["D"]] == ["Tara, which line stayed with you?"]
    assert {x["text"] for x in now["S"]} == {card["text"], "Dev, what did the last scene leave you with?"}
    assert [x["asked"] for x in now["S"] if x["text"] == card["text"]] == [True]

    web = c.post("/api/signin", json={"who": "dev.r", "password": "longenough"}).json()["token"]
    cas = c.get(f"/api/watches/{dev_w['id']}/cassette", headers=H(web)).json()
    assert cas["watch"]["kind"] == "splice" and len(cas["watch"]["splice"]["members"]) == 3
    assert cas["record"]["spoken"]["answers"][0]["answer"] == "The crash. I actually flinched."
    assert any(e["kind"] == "pause" for e in cas["record"]["film_clock"])
    body = cas["record"]["body"]
    assert body["bin_s"] == 10 and body["film_end_s"] == 780 and len(body["movement"]) > 60
    peak = max(body["movement"], key=lambda x: x[1])[0]
    assert abs(peak - 120) <= 20 or abs(peak - 540) <= 20            # Dev's jolts, on the film clock  # the host's clock, on Dev's cassette

    # Tara leaves: her words come off the Splice
    assert c.post(f"/api/splices/{sp['id']}/leave", json={}, headers=H(t_ph)).json()["ok"]
    assert len(c.get(f"/api/splices/{sp['id']}/turns", headers=H(d_ph)).json()) == 1
    # the film is over, so the host is one more Viewer: no taking people out, and free to leave
    assert c.post(f"/api/splices/{sp['id']}/remove", json={"viewer_id": next(m["viewer_id"] for m in cas["watch"]["splice"]["members"] if m["name"].startswith("Dev"))}, headers=H(s_ph)).status_code == 409
    assert c.post(f"/api/splices/{sp['id']}/leave", json={}, headers=H(s_ph)).json()["ok"]


def test_host_tap_is_the_go():
    ext, ph = person("Hana Host", "hana.h")
    _, f_ph = person("Fin Friend", "fin.f")
    w = c.post("/api/watches", json={"title": "Whiplash", "media_s": 0}, headers=H(ext)).json()
    sp = c.post("/api/splices", json={"watch_id": w["id"]}, headers=H(ph)).json()
    fw = c.post("/api/splices/join", json={"code": sp["code"], "consent": True}, headers=H(f_ph)).json()["current_watch"]
    g = c.post(f"/api/watches/{w['id']}/arm", json={}, headers=H(ph)).json()
    assert g["release"] and not g["can_skip"] and g["waiting"][0]["name"] == "Fin"
    assert c.post(f"/api/splices/{sp['id']}/skip", json={"viewer_id": g["waiting"][0]["viewer_id"]}, headers=H(ph)).status_code == 409
    # the late friend can still tap and record from that minute
    assert c.post(f"/api/watches/{fw['id']}/arm", json={}, headers=H(f_ph)).status_code == 200
