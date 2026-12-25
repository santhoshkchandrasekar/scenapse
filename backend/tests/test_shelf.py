"""The Room's "Take one for a spin" shelf (APP-44): a film the viewer already has makes way for a fresh one.

A stand-in TMDB, no keys and no network. The shelf's four films come from the page; the server says which the viewer
already has (a Watch, a booked Watch, a film brought into Seen before) and sends the most watched films this week that
are out now and that the viewer does not have."""
import importlib
import os
import sys
import tempfile
import time

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

c = core = suggest_api = None
SHELF = [("Sinners", 2025), ("Mad Max: Fury Road", 2015), ("Knives Out", 2019), ("Across the Spider-Verse", 2023)]


def film(i, title, date="2026-05-01", genres=(18,), adult=False, wide=True, poster=True):
    return {"id": i, "title": title, "genre_ids": list(genres), "release_date": date, "adult": adult,
            "poster_path": f"/p{i}.jpg" if poster else None, "backdrop_path": f"/b{i}.jpg" if wide else None}


PAGES = {
    1: [film(1, "Knives Out", "2019-11-27"), film(2, "Not Out Yet", "2999-01-01"), film(3, "Grown Ups Only", adult=True),
        film(4, "No Picture", wide=False, poster=False), film(5, "Paper Lanterns", genres=(10402, 18)), film(6, "Night Ferry", genres=(53,)),
        film(7, "Halloween", "2018-10-19", genres=(27,))],
    2: [film(8, "Glass Harbor", genres=(99999, 35)), film(5, "Paper Lanterns"), film(9, "Poster Only", wide=False)],
}


def fake_tmdb(kind, path, params=None):
    assert path == "trending/movie/week"
    return {"results": PAGES.get((params or {}).get("page", 1), [])}


@pytest.fixture(scope="module", autouse=True)
def _server():
    """A server of this file's own (as tests/test_plan.py): a module another test file loaded would talk to that file's data."""
    global c, core, suggest_api
    os.environ["SCENAPSE_DATA"] = tempfile.mkdtemp(prefix="scn-shelf-")
    for m in list(sys.modules):
        if m in ("app", "film_finder") or m.endswith("_api"):
            sys.modules.pop(m, None)
    core = importlib.import_module("app")
    suggest_api = sys.modules["suggest_api"]
    suggest_api._tmdb = fake_tmdb
    c = TestClient(core.app)
    yield


def viewer(name):
    core._HITS.clear()
    r = c.post("/api/signup", json={"name": "Shelf Test", "viewer_name": name, "email": name + "@example.com", "password": "password123"})
    assert r.status_code == 200, r.text
    return {"Authorization": "Bearer " + r.json()["token"]}


def shelf(h, films=SHELF):
    r = c.get("/api/shelf", headers=h, params=[("t", t) for t, _ in films] + [("y", y) for _, y in films])
    assert r.status_code == 200, r.text
    return r.json()


def titles(d):
    return [f["title"] for f in d["films"]]


def test_needs_a_sign_in():
    assert c.get("/api/shelf", params={"t": "Sinners"}).status_code == 401


def test_new_viewer_keeps_the_shelf_and_gets_fresh_films_ready():
    d = shelf(viewer("shelfnew"))
    assert d["seen"] == [False, False, False, False]
    # out now, with a picture, not adult, never a film already on the shelf, each once
    assert titles(d) == ["Paper Lanterns", "Night Ferry", "Halloween", "Glass Harbor", "Poster Only"], titles(d)
    f = d["films"][0]
    assert f["ref"] == "tmdb:5" and f["year"] == 2026 and f["genre"] == "Music"
    assert f["wide"].endswith("/w780/b5.jpg") and f["poster"].endswith("/w342/p5.jpg")
    assert d["films"][3]["genre"] == "Comedy"            # an id TMDB does not list is passed over
    assert d["films"][4]["wide"] is None and d["films"][4]["poster"]
    assert d["source"] == "trending"


def test_a_watched_film_is_seen_and_never_sent_back():
    h = viewer("shelfwatch")
    now = int(time.time() * 1000)
    for t in ("Mad Max: Fury Road", "night ferry"):
        r = c.post("/api/watches", headers=h, json={"title": t, "duration_s": 6000, "media_s": 0, "wall_ms": now - 9000_000, "service": "netflix"})
        assert r.status_code == 200, r.text
        c.post(f"/api/watches/{r.json()['id']}/events", headers=h, json={"kind": "end", "media_s": 6000, "wall_ms": now - 1000})
    d = shelf(h)
    assert d["seen"] == [False, True, False, False]
    assert "Night Ferry" not in titles(d) and titles(d)[0] == "Paper Lanterns"


def test_seen_before_counts_and_a_remake_does_not():
    h = viewer("shelfhist")
    r = c.post("/api/me/history", headers=h, json={"source": "lb", "items": [
        {"title": "Knives Out", "year": 2019}, {"title": "Sinners"},                 # no year: the name is enough
        {"title": "Across the Spider-Verse", "year": 1999},                          # another film of that name
        {"title": "Paper Lanterns", "year": 2026}, {"title": "Halloween", "year": 1978}]})
    assert r.status_code == 200, r.text
    d = shelf(h)
    assert d["seen"] == [True, False, True, False], d["seen"]
    got = titles(d)
    assert "Paper Lanterns" not in got and "Halloween" in got, got


def test_a_booked_film_counts():
    h = viewer("shelfplan")
    r = c.post("/api/plans", headers=h, json={"title": "Glass Harbor", "mode": "single", "place_kind": "streaming", "place": "Netflix", "at_ms": int(time.time() * 1000) + 86400_000})
    assert r.status_code == 200, r.text
    assert "Glass Harbor" not in titles(shelf(h))


def test_no_catalogue_answer_sends_nothing():
    suggest_api._tmdb = lambda *a, **k: None
    try:
        d = shelf(viewer("shelfoff"))
        assert d["films"] == [] and d["source"] is None and d["seen"] == [False] * 4
    finally:
        suggest_api._tmdb = fake_tmdb
