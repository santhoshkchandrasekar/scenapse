"""SpliceCast on the couch: turns, questions that wait for their owner's phone, ChitChat, carry over.
Run:  python -m pytest tests/test_cast.py"""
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


def couch():
    """Three people, one Splice, the film over."""
    now = backend.now_ms()
    t0 = now - 14 * 60_000
    k = str(now)[-6:]
    a_ext, a = person("Asha K", "asha" + k)
    _, b = person("Bela R", "bela" + k)
    _, d = person("Dina M", "dina" + k)
    host = c.post("/api/watches", json={"title": "Sinners", "service": "HBO Max", "media_s": 0, "wall_ms": t0}, headers=H(a_ext)).json()
    sp = c.post("/api/splices", json={"watch_id": host["id"]}, headers=H(a)).json()
    for tk in (b, d):
        assert c.post("/api/splices/join", json={"code": sp["code"], "consent": True}, headers=H(tk)).status_code == 200
    assert c.get(f"/api/splices/{sp['id']}/cast", headers=H(b)).json()["open"] is False
    c.post(f"/api/watches/{host['id']}/events", json={"kind": "end", "media_s": 780, "wall_ms": t0 + 13 * 60_000}, headers=H(a_ext))
    return sp["id"], a, b, d, k


def cast(sid, tk):
    r = c.get(f"/api/splices/{sid}/cast", headers=H(tk))
    assert r.status_code == 200, r.text
    return r.json()


def test_couch_turns_and_answers(monkeypatch):
    sid, a, b, d, k = couch()
    A = cast(sid, a)
    assert A["open"] and A["watch_id"] and [m["here"] for m in A["members"]] == [True, False, False]
    assert A["turn"] == A["you"]                                   # alone on the couch: mine to ask
    B, D = cast(sid, b), cast(sid, d)
    A = cast(sid, a)
    assert all(m["here"] for m in A["members"]) and A["turn"] == A["you"]       # the first to join asks first
    assert A["cards"] and all(x["about"]["viewer_id"] != A["you"] for x in A["cards"])   # never a block about me
    texts = [x["text"] for h in (A, B, D) for x in h["cards"]]
    assert len(texts) == len(set(texts))                           # different lists, no block twice

    # out of turn: refused, by name
    r = c.post(f"/api/splices/{sid}/turns", json={"card_id": B["cards"][0]["id"]}, headers=H(b))
    assert r.status_code == 409 and "Asha" in r.text

    # A asks a block: it waits on the phone of the one it is for, and nobody else sees it as said
    card = next(x for x in A["cards"] if x["about"]["viewer_id"] == B["you"])
    t = c.post(f"/api/splices/{sid}/turns", json={"card_id": card["id"]}, headers=H(a)).json()
    assert t["answer"] == "" and t["answerer"]["viewer_id"] == B["you"]
    A, B, D = cast(sid, a), cast(sid, b), cast(sid, d)
    assert [x["id"] for x in A["waiting"]] == [t["id"]] and [x["id"] for x in B["incoming"]] == [t["id"]]
    assert not D["incoming"] and not D["waiting"] and not D["turns"]
    assert card["id"] not in [x["id"] for x in A["cards"]]         # the asked block left my list
    assert A["turn"] == B["you"]                                   # the turn moved along the couch
    assert c.get(f"/api/splices/{sid}/turns", headers=H(d)).json() == []        # the old list holds whole turns only

    # only its owner answers, once
    assert c.post(f"/api/splices/{sid}/turns/{t['id']}/answer", json={"answer_text": "x"}, headers=H(d)).status_code == 404
    done = c.post(f"/api/splices/{sid}/turns/{t['id']}/answer", json={"answer_text": " I knew it was coming. "}, headers=H(b)).json()
    assert done["answer"] == "I knew it was coming."
    again = c.post(f"/api/splices/{sid}/turns/{t['id']}/answer", json={"answer_text": "other"}, headers=H(b)).json()
    assert again["answer"] == "I knew it was coming."
    D = cast(sid, d)
    assert [x["answer"] for x in D["turns"]] == ["I knew it was coming."]
    assert next(m for m in D["members"] if m["viewer_id"] == B["you"])["answers"] == 1
    assert len(c.get(f"/api/splices/{sid}/turns", headers=H(d)).json()) == 1

    # B's turn: a question of their own, for D
    own = c.post(f"/api/splices/{sid}/turns", json={"answerer_id": D["you"], "question_text": "Dina, why the ending?"}, headers=H(b)).json()
    assert own["answer"] == "" and cast(sid, d)["incoming"][0]["question"] == "Dina, why the ending?"
    assert c.post(f"/api/splices/{sid}/turns", json={"answerer_id": B["you"], "question_text": "Me?"}, headers=H(b)).status_code in (409, 422)

    # ChitChat: my own words, no question, any time, never a turn
    ch = c.post(f"/api/splices/{sid}/turns", json={"chat": True, "answer_text": "That ending was kind."}, headers=H(a)).json()
    assert ch["kind"] == "chat" and ch["asker"]["viewer_id"] == ch["answerer"]["viewer_id"] == A["you"]
    assert c.post(f"/api/splices/{sid}/turns", json={"chat": True, "answer_text": " "}, headers=H(a)).status_code == 422
    D = cast(sid, d)
    assert [x["kind"] for x in D["turns"]] == ["q", "chat"] and D["turn"] == D["you"]
    assert len(c.get(f"/api/splices/{sid}/turns", headers=H(d)).json()) == 1    # chat lines stay out of the old list

    # an idle seat loses the turn after a minute; a phone that stopped reading is away and skipped
    real = splice_api.core.now_ms
    monkeypatch.setattr(splice_api.core, "now_ms", lambda: real() + 61_000)
    A = cast(sid, a)                                               # only A is reading now
    assert A["turn"] == A["you"] and [m["here"] for m in A["members"]] == [True, False, False]

    # the old way (question and answer in one, from the asker's phone) still works, in or out of turn
    old = c.post(f"/api/splices/{sid}/turns", json={"answerer_id": A["you"], "question_text": "Asha, and you?", "answer_text": "Loved it."},
                 headers=H(d))
    assert old.status_code == 200 and old.json()["answer"] == "Loved it."


def test_cast_words_reach_the_cassette_and_carry_over():
    sid, a, b, d, k = couch()
    A, B = cast(sid, a), cast(sid, b)
    card = next(x for x in A["cards"] if x["about"]["viewer_id"] == B["you"])
    t = c.post(f"/api/splices/{sid}/turns", json={"card_id": card["id"]}, headers=H(a)).json()
    web = c.post("/api/signin", json={"who": "bela" + k, "password": "longenough"}).json()["token"]
    cas = c.get(f"/api/watches/{B['watch_id']}/cassette", headers=H(web)).json()
    assert "spoken" not in cas["record"] or not cas["record"]["spoken"]            # a waiting question is not words yet
    c.post(f"/api/splices/{sid}/turns/{t['id']}/answer", json={"answer_text": "The cellar."}, headers=H(b))
    c.post(f"/api/splices/{sid}/turns", json={"chat": True, "answer_text": "Never again at night."}, headers=H(b))
    cas = c.get(f"/api/watches/{B['watch_id']}/cassette", headers=H(web)).json()
    assert [x["answer"] for x in cas["record"]["spoken"]["answers"]] == ["The cellar.", "Never again at night."]
    # "Use these as my Introspect": the Introspect of that Watch closes, so the REelVIEW can start
    r = c.post(f"/api/watches/{B['watch_id']}/introspect/end", json={}, headers=H(web))
    if r.status_code != 404:                                       # the AI routes are part of this server
        assert r.status_code == 200 and r.json()["done"] is True
