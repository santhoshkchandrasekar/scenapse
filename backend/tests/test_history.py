"""The films a viewer brings from elsewhere (history_api.py, Dec 9 2026): bring, join across sources, search, page,
remove, limits, and that the data download and account deletion cover them."""
import io
import json
import os
import tempfile
import zipfile

os.environ.setdefault("SCENAPSE_DATA", tempfile.mkdtemp(prefix="scn-hist-"))
os.environ["SCENAPSE_MAIL_CAPTURE"] = "1"
import app as core  # noqa: E402
import history_api  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

c = TestClient(core.app)


def new(name, device="web"):
    core._HITS.clear()
    r = c.post("/api/signup", json={"name": "Maya Rao", "viewer_name": name, "email": name + "@example.com",
                                     "password": "password123", "device": device})
    assert r.status_code == 200, r.text
    return r.json()["token"]


def h(tok):
    return {"Authorization": "Bearer " + tok}


def bring(tok, source, items):
    return c.post("/api/me/history", json={"source": source, "items": items}, headers=h(tok))


def test_bring_and_read_back_newest_first():
    t = new("hs_read")
    r = bring(t, "lb", [
        {"title": "Sinners", "year": 2025, "date": "2026-04-20", "date_kind": "watched", "rating10": 9, "liked": True,
         "review": "The juke joint scene. I forgot to breathe."},
        {"title": "Whiplash", "year": 2014, "date": "2025-01-03", "date_kind": "watched", "rating10": 10, "watches": 3},
        {"title": "Rock On!!", "year": 2008, "date": "2026-11-25", "date_kind": "logged"},
    ])
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["added"] == 3 and d["updated"] == 0 and d["kept"] == 3 and d["full"] is False
    g = c.get("/api/me/history", headers=h(t)).json()
    assert g["total"] == 3 and g["all"] == 3 and g["more"] is False
    assert [f["title"] for f in g["films"]] == ["Rock On!!", "Sinners", "Whiplash"]
    s = g["films"][1]
    assert s["year"] == 2025 and s["rating10"] == 9 and s["rated_by"] == "lb" and s["liked"] is True
    assert s["review"] == "The juke joint scene. I forgot to breathe." and s["review_by"] == "lb" and s["sources"] == ["lb"]
    assert g["films"][2]["watches"] == 3 and g["films"][0]["date_kind"] == "logged"
    assert g["sources"] == [{"source": "lb", "name": "Letterboxd", "films": 3, "rated": 2, "reviewed": 1, "series": 0,
                             "updated_ms": g["sources"][0]["updated_ms"]}]


def test_a_second_file_corrects_and_never_doubles():
    t = new("hs_again")
    bring(t, "lb", [{"title": "Whiplash", "year": 2014, "date": "2025-01-03", "date_kind": "watched", "rating10": 8,
                     "review": "First time."}])
    r = bring(t, "lb", [{"title": "Whiplash", "year": 2014, "date": "2026-02-01", "date_kind": "watched", "rating10": 10, "watches": 2},
                        {"title": "whiplash", "year": 2014, "date": "2024-01-01", "date_kind": "watched"}]).json()
    assert r["added"] == 0 and r["updated"] == 1 and r["kept"] == 1
    f = c.get("/api/me/history", headers=h(t)).json()["films"]
    assert len(f) == 1 and f[0]["rating10"] == 10 and f[0]["date"] == "2026-02-01" and f[0]["watches"] == 2
    assert f[0]["review"] == "First time."          # a file without the review does not take it away


def test_one_film_across_three_sources():
    t = new("hs_join")
    bring(t, "lb", [{"title": "Amélie", "year": 2001, "date": "2024-05-01", "date_kind": "watched", "rating10": 9, "review": "Paris, sweetly."}])
    bring(t, "im", [{"title": "Amelie", "year": 2001, "date": "2020-01-10", "date_kind": "rated", "rating10": 8, "ext_id": "tt0211915"},
                    {"title": "Parasite", "year": 2019, "date": "2020-02-10", "date_kind": "rated", "rating10": 10}])
    bring(t, "nf", [{"title": "Amélie", "date": "2026-10-02", "date_kind": "played"},
                    {"title": "Money Heist", "kind": "series", "date": "2026-09-01", "date_kind": "played", "watches": 22}])
    g = c.get("/api/me/history", headers=h(t)).json()
    assert g["total"] == 3 and [f["title"] for f in g["films"]] == ["Amélie", "Money Heist", "Parasite"]
    a = g["films"][0]
    assert a["sources"] == ["lb", "im", "nf"] and a["year"] == 2001 and a["date"] == "2026-10-02" and a["date_kind"] == "played"
    assert a["rating10"] == 9 and a["rated_by"] == "lb" and a["review"] == "Paris, sweetly."
    assert g["films"][1]["kind"] == "series" and g["films"][1]["watches"] == 22
    assert [(s["source"], s["films"]) for s in g["sources"]] == [("lb", 1), ("im", 2), ("nf", 2)]
    only = c.get("/api/me/history?source=nf", headers=h(t)).json()
    assert only["total"] == 2 and only["all"] == 3


def test_a_year_apart_in_two_sources_is_one_film_and_remakes_stay_two():
    t = new("hs_year")
    bring(t, "lb", [{"title": "Portrait of a Lady on Fire", "year": 2019, "date": "2024-01-01", "date_kind": "watched"},
                    {"title": "Dune", "year": 1984, "date": "2023-01-01", "date_kind": "watched"},
                    {"title": "Dune", "year": 2021, "date": "2023-02-01", "date_kind": "watched"}])
    bring(t, "im", [{"title": "Portrait of a Lady on Fire", "year": 2020, "rating10": 9}])
    bring(t, "nf", [{"title": "Dune", "date": "2026-01-01", "date_kind": "played"}])
    f = c.get("/api/me/history", headers=h(t)).json()["films"]
    names = sorted((x["title"], x["year"] or 0) for x in f)
    assert names == [("Dune", 0), ("Dune", 1984), ("Dune", 2021), ("Portrait of a Lady on Fire", 2019)]
    p = [x for x in f if x["title"].startswith("Portrait")][0]
    assert p["sources"] == ["lb", "im"] and p["rating10"] == 9


def test_search_and_pages():
    t = new("hs_page")
    items = [{"title": f"Film Number {i:03d}", "year": 2000, "date": f"2025-{1 + i % 12:02d}-{1 + i % 28:02d}", "date_kind": "watched"}
             for i in range(130)]
    assert bring(t, "lb", items).json()["added"] == 130
    g = c.get("/api/me/history?limit=50", headers=h(t)).json()
    assert g["total"] == 130 and len(g["films"]) == 50 and g["more"] is True
    dates = [f["date"] for f in g["films"]]
    assert dates == sorted(dates, reverse=True)
    last = c.get("/api/me/history?limit=50&offset=100", headers=h(t)).json()
    assert len(last["films"]) == 30 and last["more"] is False
    q = c.get("/api/me/history?q=NUMBER 07", headers=h(t)).json()
    assert q["total"] == 10 and q["all"] == 130 and all("07" in f["title"] for f in q["films"])
    assert c.get("/api/me/history?q=%25", headers=h(t)).json()["total"] == 0       # a percent sign is not a wildcard


def test_values_are_cleaned():
    t = new("hs_clean")
    r = bring(t, "lb", [
        {"title": "  The   <b>Matrix</b>  ", "year": 1999, "date": "1999-13-45", "rating10": 14, "watches": -3,
         "review": "<i>Whoa.</i>\r\n\r\n\r\n\r\n<a href=\"https://example.com\">link</a>\x07 end", "ext_id": "bad id with spaces",
         "kind": "podcast", "date_kind": "sometime"},
        {"title": "<i></i>", "year": 2001},
        {"title": "Future Film", "year": 99999, "date": "2999-01-01"},
        {"title": "x" * 500, "review": "y" * 9000, "ext_id": "tt0133093"},
    ])
    assert r.status_code == 200, r.text
    assert r.json()["added"] == 3
    f = {x["title"][:12]: x for x in c.get("/api/me/history", headers=h(t)).json()["films"]}
    m = f["The Matrix"]
    assert m["date"] is None and m["date_kind"] is None and m["rating10"] is None and m["watches"] == 1 and m["kind"] == "film"
    assert m["review"] == "Whoa.\n\nlink end"
    assert f["Future Film"]["year"] is None and f["Future Film"]["date"] is None
    long = f["x" * 12]
    assert len(long["title"]) == 300 and len(long["review"]) == 6000
    with core.db() as con:
        assert con.execute("select ext_id from history where title like 'xxx%'").fetchone()[0] == "tt0133093"
        assert con.execute("select ext_id from history where title='The Matrix'").fetchone()[0] is None


def test_limits_and_who_may():
    t = new("hs_limit")
    assert bring(t, "lb", [{"title": "A"}] * 301).status_code == 422
    assert bring(t, "lb", []).status_code == 422
    assert bring(t, "tr", [{"title": "A"}]).status_code == 422
    assert c.get("/api/me/history?source=xx", headers=h(t)).status_code == 422
    assert c.get("/api/me/history").status_code == 401
    assert c.post("/api/me/history", json={"source": "lb", "items": [{"title": "A"}]}).status_code == 401
    phone = c.post("/api/signin", json={"who": "hs_limit", "password": "password123", "device": "phone"}).json()["token"]
    assert c.get("/api/me/history", headers=h(phone)).status_code == 403
    assert bring(phone, "lb", [{"title": "A"}]).status_code == 403
    other = new("hs_other")
    bring(t, "lb", [{"title": "Mine", "year": 2020}])
    assert c.get("/api/me/history", headers=h(other)).json()["total"] == 0


def test_the_shelf_is_capped():
    t = new("hs_cap")
    old = history_api.MAX_ROWS
    history_api.MAX_ROWS = 5
    try:
        r = bring(t, "lb", [{"title": f"Film {i}", "year": 2000} for i in range(8)]).json()
        assert r["added"] == 5 and r["skipped"] == 3 and r["full"] is True and r["kept"] == 5
        again = bring(t, "lb", [{"title": "Film 0", "year": 2000, "rating10": 7}]).json()     # a correction still lands
        assert again["updated"] == 1 and again["full"] is False
    finally:
        history_api.MAX_ROWS = old


def test_remove_one_source_then_all():
    t = new("hs_gone")
    bring(t, "lb", [{"title": "One", "year": 2001}, {"title": "Two", "year": 2002}])
    bring(t, "nf", [{"title": "One"}, {"title": "Three"}])
    r = c.delete("/api/me/history?source=lb", headers=h(t)).json()
    assert r["removed"] == 2 and [s["source"] for s in r["sources"]] == ["nf"]
    assert sorted(f["title"] for f in c.get("/api/me/history", headers=h(t)).json()["films"]) == ["One", "Three"]
    assert c.delete("/api/me/history?source=zz", headers=h(t)).status_code == 422
    assert c.delete("/api/me/history", headers=h(t)).json() == {"removed": 2, "sources": []}
    assert c.get("/api/me/history", headers=h(t)).json()["total"] == 0


def test_download_has_them_and_delete_takes_them():
    t = new("hs_data")
    bring(t, "lb", [{"title": "Sinners", "year": 2025, "rating10": 9, "review": "Mine to keep."}])
    r = c.get("/api/me/export", headers=h(t))
    assert r.status_code == 200, r.text
    z = zipfile.ZipFile(io.BytesIO(r.content))
    blob = "".join(z.read(n).decode("utf8", "replace") for n in z.namelist() if n.endswith(".json"))
    assert "Mine to keep." in blob and "Sinners" in blob
    with core.db() as con:
        vid = con.execute("select id from viewers where watcher_name='hs_data'").fetchone()[0]
    d = c.post("/api/me/delete", json={"password": "password123", "confirm": "DELETE"}, headers=h(t))
    assert d.status_code == 200, d.text
    with core.db() as con:
        assert con.execute("select count(*) from history where viewer_id=?", (vid,)).fetchone()[0] == 0


def test_lines_for_the_ai_side_carry_no_reviews():
    t = new("hs_ai")
    bring(t, "lb", [{"title": f"Film {i}", "year": 2000 + i, "date": f"2025-01-{i + 1:02d}", "date_kind": "watched",
                     "rating10": 1 + i % 10, "review": "private words"} for i in range(20)])
    with core.db() as con:
        vid = con.execute("select id from viewers where watcher_name='hs_ai'").fetchone()[0]
        lines = history_api.recent(con, vid, 10)
    assert 5 <= len(lines) <= 10 and all("review" not in x for x in lines)
    assert "private words" not in json.dumps(lines)
