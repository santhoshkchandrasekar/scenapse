"""Run:  python -m pytest tests   (from the Backend folder)"""
import os, sys, tempfile
os.environ["SCENAPSE_DATA"] = tempfile.mkdtemp()
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
from fastapi.testclient import TestClient
import app as backend

c = TestClient(backend.app)


import pytest

@pytest.fixture(autouse=True)
def _fresh_limits():
    backend._HITS.clear()          # rate limits are per process; each test starts clean
H = lambda t: {"Authorization": "Bearer " + t}


def test_full_watch():
    r = c.post("/api/signup", json={"name": "Ana", "watcher_name": "ana.w", "email": "a@x.io", "password": "longenough"})
    assert r.status_code == 200, r.text
    web = r.json()["token"]
    assert r.json()["devices"]["ready_to_wire"] is False
    assert c.post("/api/signup", json={"name": "B", "watcher_name": "ANA.W", "email": "b@x.io", "password": "longenough"}).status_code == 409
    assert c.post("/api/signin", json={"who": "ana.w", "password": "wrong"}).status_code == 401

    ext = c.post("/api/signin", json={"who": "ana.w", "password": "longenough", "device": "ext", "label": "Chrome on Windows"}).json()["token"]
    phone = c.post("/api/signin", json={"who": "a@x.io", "password": "longenough", "device": "phone", "label": "Android phone"}).json()["token"]
    c.post("/api/devices/skip", json={"device": "watch"}, headers=H(web))
    d = c.get("/api/me", headers=H(web)).json()["devices"]
    assert d["ext"]["state"] == "ready" and d["phone"]["state"] == "ready" and d["watch"]["state"] == "skipped"
    assert d["ready_to_wire"] is True

    w = c.post("/api/watches", json={"title": "Sintel", "service": "YouTube", "duration_s": 888, "media_s": 0, "wall_ms": 1_000_000}, headers=H(ext)).json()
    for k, m, t in [("pause", 60, 1_060_000), ("play", 60, 1_090_000), ("seek", 120, 1_100_000)]:
        assert c.post(f"/api/watches/{w['id']}/events", json={"kind": k, "media_s": m, "wall_ms": t}, headers=H(ext)).status_code == 200
    assert c.get("/api/watches/current", headers=H(phone)).json()["current_watch"]["title"] == "Sintel"

    csv = b"epoch_ms,ax,ay,az\n1000001,0,0,9.8\n1000100,0,0,9.8\n"
    r = c.post("/api/recordings", data={"take": "take01", "idx": 0, "start_ms": 1_000_001, "end_ms": 1_000_100, "rows": 2},
               files={"file": ("c.csv", csv, "text/csv")}, headers=H(phone))
    assert r.json()["watch_id"] == w["id"]

    c.post(f"/api/watches/{w['id']}/events", json={"kind": "end", "media_s": 888, "wall_ms": 1_900_000}, headers=H(ext))
    assert c.get("/api/watches/current", headers=H(phone)).json()["current_watch"] is None
    k = c.get(f"/api/watches/{w['id']}/cassette", headers=H(web)).json()
    assert k["format"] == "scenapse.cassette/0.2"
    assert k["record"]["played"]["pauses"][0]["length_s"] == 30.0
    assert k["record"]["played"]["played_s"] == 60 + 810
    assert len(k["record"]["unspoken"]["phone"]) == 1


def test_other_viewer_cannot_read():
    t = c.post("/api/signup", json={"name": "Z", "watcher_name": "zed", "email": "z@x.io", "password": "longenough"}).json()["token"]
    assert c.get("/api/watches/1/cassette", headers=H(t)).status_code == 404
    assert c.get("/api/me").status_code == 401


def test_clock_skips_stalls_reactions_and_theatre():
    t = c.post("/api/signup", json={"name": "C", "watcher_name": "cee", "email": "c@x.io", "password": "longenough"}).json()["token"]
    w = c.post("/api/watches", json={"title": "Film", "media_s": 0, "wall_ms": 0}, headers=H(t)).json()
    ev = lambda **b: c.post(f"/api/watches/{w['id']}/events", json=b, headers=H(t))
    assert ev(kind="stall", media_s=100, wall_ms=100_000).status_code == 200      # buffering 5 s
    ev(kind="resume", media_s=100, wall_ms=105_000)
    ev(kind="seek", from_s=200, media_s=500, wall_ms=205_000)                     # skipped 300 s forward
    ev(kind="sync", media_s=560, wall_ms=265_000, rate=1.0)
    assert ev(kind="seek", wall_ms=1).status_code == 422
    r = c.post(f"/api/watches/{w['id']}/reactions", headers=H(t), json={"items": [
        {"kind": "laugh", "source": "room_audio", "wall_ms": 102_000, "strength": 0.8},   # during buffering
        {"kind": "gasp", "source": "room_audio", "wall_ms": 300_000, "length_ms": 900}]})
    assert r.json()["added"] == 2
    ev(kind="end", media_s=900, wall_ms=640_000)
    k = c.get(f"/api/watches/{w['id']}/cassette", headers=H(t)).json()
    p = k["record"]["played"]
    assert p["stalls"][0]["length_s"] == 5.0 and p["skipped_forward_s"] == 300.0
    assert p["played_s"] == 100 + 100 + 435
    rs = k["record"]["unspoken"]["reactions"]
    assert rs[0]["media_s"] is None and rs[1]["media_s"] == 595.0
    # audio never reaches the server
    bad = c.post("/api/recordings", data={"take": "take02", "idx": 0, "start_ms": 1, "end_ms": 2, "rows": 1},
                 files={"file": ("a.wav", b"RIFF....WAVE", "audio/wav")}, headers=H(t))
    assert bad.status_code == 415
    # a theatre Watch identified by audio, kept in sync by subtitle matches
    th = c.post("/api/watches", json={"title": "Dune", "mode": "theatre", "screen": "theatre", "identified_by": "audio",
                                      "film_ref": "tmdb:438631", "media_s": 42, "wall_ms": 1_000_000}, headers=H(t)).json()
    c.post(f"/api/watches/{th['id']}/events", json={"kind": "sync", "media_s": 102.5, "wall_ms": 1_060_000,
                                                     "source": "subtitle", "confidence": 0.93}, headers=H(t))
    k2 = c.get(f"/api/watches/{th['id']}/cassette", headers=H(t)).json()
    assert k2["watch"]["screen"] == "theatre" and k2["record"]["clock_quality"]["by_source"]["subtitle"] == 2


def test_extension_routes():
    import time as _t
    web = c.post("/api/signup", json={"name": "Eve", "watcher_name": "eve.w", "email": "e@x.io", "password": "longenough"}).json()["token"]
    code = c.post("/api/ext/link", headers=H(web)).json()["code"]
    ext = c.post("/api/ext/claim", json={"code": code, "label": "Chrome on Windows"}).json()["token"]
    assert c.post("/api/ext/claim", json={"code": code}).status_code == 401          # one use only
    f = c.post("/api/films/resolve", json={"title": "Sintel | YouTube", "service": "YouTube"}, headers=H(ext)).json()
    assert f["key"] == "sintel-2010" and len(f["questions"]) == 3
    for _ in range(50):
        f = c.get("/api/films/" + f["key"], headers=H(ext)).json()
        if f["status"] == "ready":
            break
        _t.sleep(0.1)
    assert f["status"] == "ready" and f["trivia"] and all(t["source_url"] for t in f["trivia"])
    w = c.post("/api/watches", json={"title": "Sintel", "film_ref": f["ref"], "media_s": 0, "wall_ms": 5_000_000}, headers=H(ext)).json()
    batch = {"items": [{"kind": "tab_hidden", "wall_ms": 5_010_000, "seq": 1}, {"kind": "tab_visible", "wall_ms": 5_014_000, "seq": 2},
                       {"kind": "muted", "wall_ms": 5_020_000, "seq": 3}, {"kind": "unmuted", "wall_ms": 5_025_000, "seq": 4},
                       {"kind": "window_blur", "wall_ms": 5_030_000, "seq": 5}, {"kind": "window_focus", "wall_ms": 5_032_000, "seq": 6}],
             "clock": {"offset_ms": -42, "rtt_ms": 18}}
    assert c.post(f"/api/watches/{w['id']}/signals", json=batch, headers=H(ext)).json()["added"] == 6
    again = c.post(f"/api/watches/{w['id']}/signals", json=batch, headers=H(ext)).json()      # a retried batch
    assert again["added"] == 0 and again["duplicates"] == 6
    assert c.post(f"/api/watches/{w['id']}/prewatch", json={"items": [{"kind": "question", "prompt": "Seen it before?", "answer": "First time", "wall_ms": 4_999_000}]}, headers=H(ext)).status_code == 200
    phone = c.post("/api/signin", json={"who": "eve.w", "password": "longenough", "device": "phone"}).json()["token"]
    d = c.post("/api/devices/ping", json={"recording": True, "streams": ["phone"], "gadgets": {"watch": True}}, headers=H(phone)).json()["devices"]
    assert d["phone"]["recording"] and d["watch"]["state"] == "ready" and d["earbuds"]["state"] == "missing"
    assert c.post("/api/devices/ping", headers=H(phone)).status_code == 200            # older apps: empty ping still fine
    k = c.get(f"/api/watches/{w['id']}/cassette", headers=H(web)).json()
    cx = k["record"]["context"]
    assert cx["v"] == 1 and cx["summary"]["tab_away_s"] == 4.0 and cx["summary"]["tab_switches"] == 1
    assert cx["away"] == [{"from_s": 10.0, "to_s": 14.0, "wall_s": 4.0, "why": "tab"}]
    assert cx["seen"] == [[0.0, 32.0]] and cx["muted"] == [[20.0, 25.0]] and cx["blur"] == [[30.0, 32.0]]
    assert cx["clocks"]["ext"]["offset_ms"] == -42 or list(cx["clocks"].values())[0]["offset_ms"] == -42
    assert cx["prewatch"][0]["answer"] == "First time" and cx["prewatch"][0]["tag"] == "before-film"
    r = c.get("/api/rack", headers=H(ext)).json()
    # the Watch is dated 1970, so the sweeper closed it at its last sign of life (the blur signal)
    assert r["total"] == 1 and r["items"][0]["status"] == "introspect"


def test_sweeper_and_rejoin():
    now = backend.now_ms()
    web = c.post("/api/signup", json={"name": "Rae", "watcher_name": "rae.w", "email": "r@x.io", "password": "longenough"}).json()["token"]
    ext = c.post("/api/signin", json={"who": "rae.w", "password": "longenough", "device": "ext"}).json()["token"]
    a = c.post("/api/watches", json={"title": "Sintel", "media_s": 0, "wall_ms": now - 60_000}, headers=H(ext)).json()
    c.post(f"/api/watches/{a['id']}/events", json={"kind": "pause", "media_s": 50, "wall_ms": now - 10_000}, headers=H(ext))
    again = c.post("/api/watches", json={"title": "Sintel", "media_s": 50, "wall_ms": now}, headers=H(ext)).json()
    assert again["id"] == a["id"]                                   # same film within 15 min: rejoin, no second Watch
    b = c.post("/api/watches", json={"title": "Tears of Steel", "media_s": 0, "wall_ms": now + 1000}, headers=H(ext)).json()
    assert b["id"] != a["id"]
    old = c.get(f"/api/watches/{a['id']}", headers=H(web)).json()
    assert old["ended_ms"] is not None and old["ended_ms"] <= now + 1000   # replaced: closed at its last activity
    assert c.post("/api/signup", json={"name": "X", "watcher_name": "x.w", "email": "x@x.io", "password": "longenough"}, headers={}).status_code == 200
    phone = c.post("/api/signin", json={"who": "rae.w", "password": "longenough", "device": "phone"}).json()["token"]
    assert c.get("/api/rack", headers=H(phone)).status_code == 403  # phone sign-ins are scoped
    assert c.post("/api/ext/link", headers=H(ext)).status_code == 403  # only the website hands out extension codes
    for _ in range(10):
        c.post("/api/signin", json={"who": "rae.w", "password": "nope"})
    assert c.post("/api/signin", json={"who": "rae.w", "password": "longenough"}).status_code == 429


def test_context_intervals_from_seeks():
    import extension_api as xa
    ev = [{"kind": "start", "media_s": 0, "wall_ms": 0}, {"kind": "seek", "media_s": 60, "from_s": 10, "wall_ms": 10_000},
          {"kind": "pause", "media_s": 70, "wall_ms": 20_000}, {"kind": "play", "media_s": 70, "wall_ms": 200_000},
          {"kind": "seek", "media_s": 40, "from_s": 80, "wall_ms": 210_000}, {"kind": "end", "media_s": 50, "wall_ms": 220_000}]
    assert xa._seen(ev, None) == [[0, 10], [40, 50], [60, 80]]
    assert xa._minus([[0, 100]], [[20, 30]]) == [[0, 20], [30, 100]]
    assert xa._pos_at(ev, 100_000) == 70          # paused: the film sits where it stopped
    frozen = [{"kind": "start", "media_s": 0, "wall_ms": 0}, {"kind": "sync", "media_s": 15, "wall_ms": 15_000},
              {"kind": "sync", "media_s": 16, "wall_ms": 45_000}, {"kind": "sync", "media_s": 31, "wall_ms": 60_000}]
    assert xa._frozen(frozen, []) == [{"at_s": 16, "wall_s": 29.0}]
    assert xa.seen_frac([[0, 10], [40, 50]], [{"id": 1, "start_s": 0, "end_s": 20}]) == [{"scene": 1, "seen_frac": 0.5}]


def test_idempotent_ingest_and_outbox():
    t = c.post("/api/signup", json={"name": "Ida", "watcher_name": "ida.w", "email": "i@x.io", "password": "longenough"}).json()["token"]
    w = c.post("/api/watches", json={"title": "Film", "media_s": 0}, headers=H(t)).json()
    e = {"kind": "pause", "media_s": 5, "seq": 1, "v": 1, "clock": {"offset_ms": 3, "rtt_ms": 20}}
    assert c.post(f"/api/watches/{w['id']}/events", json=e, headers=H(t)).json() == {"ok": True}
    assert c.post(f"/api/watches/{w['id']}/events", json=e, headers=H(t)).json()["duplicate"] is True
    assert c.post(f"/api/watches/{w['id']}/events", json={"kind": "play", "media_s": 5}, headers=H(t)).json() == {"ok": True}  # v0 still fine
    csv = b"epoch_ms,ax,ay,az\n1,0,0,1\n"
    up = lambda **f: c.post("/api/recordings", files={"file": ("c.csv", csv, "text/csv")},
                            data={"take": "take01", "idx": "0", "start_ms": "1", "end_ms": "30000", "rows": "1", "watch_id": str(w["id"]), **f}, headers=H(t)).json()
    assert "duplicate" not in up(seq="1", v="1")
    assert up(seq="1", v="1")["duplicate"] is True          # v1 retry
    assert up()["duplicate"] is True                          # v0 retry of the same bytes
    csv2 = b"epoch_ms,hr\n1,70\n"
    up2 = lambda take, **f: c.post("/api/recordings", files={"file": ("h.csv", csv2, "text/csv")},
                                   data={"take": take, "idx": "0", "start_ms": "1", "end_ms": "30000", "rows": "1", "watch_id": str(w["id"]), **f}, headers=H(t)).json()
    assert "duplicate" not in up2("take02", seq="1", v="1", source="watch")     # relayed from the watch
    assert up2("take02", seq="1", v="1", source="watch")["duplicate"] is True   # its resend is caught
    csv3 = b"epoch_ms,hr\n2,71\n"                                             # a reinstalled app reuses seq 1
    r3 = c.post("/api/recordings", files={"file": ("h.csv", csv3, "text/csv")},
                data={"take": "take03", "idx": "0", "start_ms": "30000", "end_ms": "60000", "rows": "1", "watch_id": str(w["id"]),
                      "seq": "1", "v": "1", "source": "watch"}, headers=H(t)).json()
    assert "duplicate" not in r3                              # collision: both chunks kept
    k = c.get(f"/api/watches/{w['id']}/cassette", headers=H(t)).json()
    w_files = k["record"]["unspoken"]["watch"] if "unspoken" in k["record"] else k["unspoken"]["watch"]
    assert len(w_files) == 2 and w_files[0]["uploader"] == "web"
    ev = c.get("/v1/events?after=0", headers=H(t)).json()
    assert ev["events"][0]["type"] == "recording.progress" and ev["events"][0]["data"]["streams"]
    assert c.get(f"/v1/events?after={ev['cursor']}", headers=H(t)).json()["events"] == []



def test_watch_summary_and_wire_pause():
    now = backend.now_ms()
    r = c.post("/api/signup", json={"name": "Vi", "viewer_name": "vi.v", "email": "v@x.io", "password": "longenough"}).json()
    assert r["viewer"]["viewer_name"] == "vi.v" and r["viewer"]["watcher_name"] == "vi.v"
    ext = c.post("/api/signin", json={"who": "vi.v", "password": "longenough", "device": "ext"}).json()["token"]
    w = c.post("/api/watches", json={"title": "Sintel", "media_s": 0, "duration_s": 888, "wall_ms": now - 100_000}, headers=H(ext)).json()
    for k, m, t, extra in [("pause", 20, now - 80_000, {}), ("play", 20, now - 70_000, {}), ("seek", 5, now - 60_000, {"from_s": 30})]:
        assert c.post(f"/api/watches/{w['id']}/events", json=dict({"kind": k, "media_s": m, "wall_ms": t}, **extra), headers=H(ext)).status_code == 200
    sig = [{"kind": "tab_hidden", "wall_ms": now - 50_000, "seq": 1}, {"kind": "tab_visible", "wall_ms": now - 45_000, "seq": 2},
           {"kind": "wire_pause", "wall_ms": now - 40_000, "seq": 3}]
    assert c.post(f"/api/watches/{w['id']}/signals", json={"items": sig}, headers=H(ext)).json()["added"] == 3
    phone = c.post("/api/signin", json={"who": "v@x.io", "password": "longenough", "device": "phone"}).json()["token"]
    assert c.get("/api/watches/current", headers=H(phone)).json()["current_watch"]["wire_paused"] is True
    s = c.get(f"/api/watches/{w['id']}/summary", headers=H(ext)).json()
    assert s["status"] == "wiring" and s["wire_paused"] is True
    assert s["pauses"] == [{"at_s": 20, "length_s": 10.0}]
    assert s["skips"][0]["direction"] == "back" and s["skips"][0]["from_s"] == 30
    assert s["tab_switches"] == 1 and s["away_s"] == 5.0
    assert c.post(f"/api/watches/{w['id']}/signals", json={"items": [{"kind": "wire_resume", "wall_ms": now - 30_000, "seq": 4}]}, headers=H(ext)).json()["added"] == 1
    s = c.get(f"/api/watches/{w['id']}/summary", headers=H(ext)).json()
    assert s["wire_paused"] is False and len(s["wire_off"]) == 1
    assert c.get(f"/api/watches/{w['id']}/summary", headers=H(phone)).status_code == 403


def test_captions_are_stored_once_and_counted():
    now = backend.now_ms()
    c.post("/api/signup", json={"name": "Cc", "viewer_name": "cc.v", "email": "cc@x.io", "password": "longenough"})
    ext = c.post("/api/signin", json={"who": "cc.v", "password": "longenough", "device": "ext"}).json()["token"]
    w = c.post("/api/watches", json={"title": "Sintel", "media_s": 0, "duration_s": 888, "wall_ms": now - 10_000}, headers=H(ext)).json()
    lines = {"items": [{"media_s": 61.2, "text": "Scales?"}, {"media_s": 64.0, "text": "I'm looking for a dragon."}]}
    assert c.post(f"/api/watches/{w['id']}/captions", json=lines, headers=H(ext)).json()["added"] == 2
    assert c.post(f"/api/watches/{w['id']}/captions", json=lines, headers=H(ext)).json()["added"] == 0   # a retry
    assert c.post(f"/api/watches/{w['id']}/captions", json={"items": [{"media_s": 1, "text": "x" * 301}]}, headers=H(ext)).status_code == 422
    assert c.get(f"/api/watches/{w['id']}/summary", headers=H(ext)).json()["caption_lines"] == 2


def test_watch_takes_its_real_title_later():
    # Netflix names its page "Netflix" while the controls are hidden; the extension sends the real name once it shows
    now = backend.now_ms()
    c.post("/api/signup", json={"name": "Rt", "viewer_name": "rt.v", "email": "rt@x.io", "password": "longenough"})
    ext = c.post("/api/signin", json={"who": "rt.v", "password": "longenough", "device": "ext"}).json()["token"]
    w = c.post("/api/watches", json={"title": "Netflix", "media_s": 0, "duration_s": 3600, "wall_ms": now - 10_000}, headers=H(ext)).json()
    r = c.post(f"/api/watches/{w['id']}/title", json={"title": "  Stranger   Things ", "film_ref": "scn:st"}, headers=H(ext))
    assert r.status_code == 200 and r.json()["title"] == "Stranger Things"
    assert c.get(f"/api/watches/{w['id']}/summary", headers=H(ext)).json()["title"] == "Stranger Things"
    c.post("/api/signup", json={"name": "Ot", "viewer_name": "ot.v", "email": "ot@x.io", "password": "longenough"})
    other = c.post("/api/signin", json={"who": "ot.v", "password": "longenough", "device": "ext"}).json()["token"]
    assert c.post(f"/api/watches/{w['id']}/title", json={"title": "Mine now"}, headers=H(other)).status_code == 404


def test_site_name_only_pages_are_named_from_the_service_id():
    # Netflix with the controls hidden: the page says only "Netflix". First viewer: nothing is guessed or searched.
    c.post("/api/signup", json={"name": "Sv", "viewer_name": "sv.v", "email": "sv@x.io", "password": "longenough"})
    ext = c.post("/api/signin", json={"who": "sv.v", "password": "longenough", "device": "ext"}).json()["token"]
    q = {"title": "Netflix", "service": "Netflix", "service_id": "81993540", "duration_s": 3000}
    f = c.post("/api/films/resolve", json=q, headers=H(ext)).json()
    assert f["key"] == "" and f["status"] == "waiting_for_name" and len(f["questions"]) == 3
    # the controls show the name once: it is kept for that id
    f = c.post("/api/films/resolve", json=dict(q, title="Stranger Things"), headers=H(ext)).json()
    assert f["title"] == "Stranger Things" and f["named_from"] == "page"
    # the next time the page says only "Netflix", the name comes from the id
    f = c.post("/api/films/resolve", json=q, headers=H(ext)).json()
    assert f["title"] == "Stranger Things" and f["named_from"] == "service_id" and f["key"]
    # another id is not confused with it; a generic name is never stored
    assert c.post("/api/films/resolve", json=dict(q, service_id="1"), headers=H(ext)).json()["status"] == "waiting_for_name"
    # a rename from a Watch teaches the table too
    w = c.post("/api/watches", json={"title": "Max", "media_s": 0, "duration_s": 3600, "wall_ms": backend.now_ms() - 5000}, headers=H(ext)).json()
    c.post(f"/api/watches/{w['id']}/title", json={"title": "The Last of Us", "service": "Max", "service_id": "abc-123"}, headers=H(ext))
    f = c.post("/api/films/resolve", json={"title": "Max", "service": "Max", "service_id": "abc-123"}, headers=H(ext)).json()
    assert f["title"] == "The Last of Us"


def test_media_file_names_become_film_titles():
    import film_finder
    c = film_finder.clean_title
    assert c("File:Tears of Steel 1080p.webm - Wikimedia Commons")[0] == "Tears of Steel"
    assert c("File:Caminandes - Gran Dillama - Blender Foundation's new Open Movie.webm - Wikimedia Commons")[0] == "Caminandes - Gran Dillama"
    assert c("File:Sintel (2010) 720p h264.ogv") == ("Sintel", 2010, "film")
    assert c("File:Big_Buck_Bunny_4K.webm")[0] == "Big Buck Bunny"
    assert c("Dune: Part Two | Netflix")[0] == "Dune: Part Two"


def test_catalogue_search_retries_a_dash_as_a_colon(monkeypatch):
    import film_finder
    assert film_finder.title_tries("Tears of Steel") == ["Tears of Steel"]
    assert film_finder.title_tries("Caminandes - Gran Dillama") == ["Caminandes - Gran Dillama", "Caminandes: Gran Dillama"]
    asked, saved = [], {}

    def fake_http(url, headers=None, data=None, timeout=12):
        if "/search/movie" in url:
            q = film_finder.urllib.parse.parse_qs(url.split("?", 1)[1])["query"][0]
            asked.append(q)
            return {"results": [{"id": 7, "title": "Caminandes: Gran Dillama"}] if ":" in q else []}
        return {"id": 7, "title": "Caminandes: Gran Dillama", "release_date": "2013-11-22", "runtime": 3}

    monkeypatch.setenv("TMDB_TOKEN", "t")
    monkeypatch.delenv("OPENSUBTITLES_KEY", raising=False)
    monkeypatch.setattr(film_finder, "_http", fake_http)
    monkeypatch.setattr(film_finder, "_save", lambda key, **cols: saved.update(cols))
    film_finder._work("k", "Caminandes - Gran Dillama", None, "film", 150, None)
    assert asked == ["Caminandes - Gran Dillama", "Caminandes: Gran Dillama"]
    assert saved.get("tmdb_id") == 7 and saved.get("title") == "Caminandes: Gran Dillama"
