"""A film nobody prepared, from the page title to a REelVIEW, with the stand-in model and stand-ins for the catalogue
and the subtitle service (no keys, no network). Each part is a way a new viewer's first night went wrong before:
  A  an outside film with a subtitle file: found, read, Introspect, REelVIEW
  B  a remake under the same name, the page showing no year: the film on screen is told apart by its length, and
     each cut keeps its own subtitles and its own scene map
  C  a long video that is no film: the catalogue's nearest name is not taken for it
  D  no subtitle file anywhere, the viewer had subtitles on: the lines their player showed become the film's file
  E  the subtitle service's daily limit: the film is asked for again when the count starts over, and the REelVIEW
     the viewer was told is being built gets written
  F  the server signs in to the subtitle service when an account is set
  G  a Watch that carries no film entry still finds the map by name, but never one of another length"""
import io, json, os, sys, time, tempfile, urllib.error, urllib.parse
from pathlib import Path
BACKEND = Path(__file__).resolve().parent.parent
AGENTS = os.environ.get("SCENAPSE_AGENTS") or next((str(p) for p in (BACKEND.parent / "ai" / "agents", BACKEND.parent / "ai-core" / "agents")
                                                    if (p / "api.py").exists()), "")
DATA = tempfile.mkdtemp(prefix="scn-ai-test-")
os.makedirs(DATA + "/films", exist_ok=True)
os.environ.update(SCENAPSE_DATA=DATA, SCENAPSE_FILMS=DATA + "/films", SCENAPSE_AI_FAKE="1", SCENAPSE_AGENTS=AGENTS, SCENAPSE_AI_IDLE_S="4",
                  SCENAPSE_LANDING=DATA + "/nolanding", SCENAPSE_SETTLE_S="0", TMDB_TOKEN="stand-in", OPENSUBTITLES_KEY="stand-in")
for k in ("OPENSUBTITLES_USER", "OPENSUBTITLES_PASS", "ANTHROPIC_API_KEY"):
    os.environ.pop(k, None)
sys.path.insert(0, str(BACKEND)); sys.path.insert(0, str(BACKEND / "tests_ai"))
import app as core
from fastapi.testclient import TestClient
import seed, ai_adapter as A, ai_runner, film_finder as FF
from ai_runner import RUNNER
ai_runner.SCAN_S = 1


def srt(blocks, text="Line {n}, we keep talking."):
    out, n = [], 1
    f = lambda s: f"{s // 3600:02d}:{s % 3600 // 60:02d}:{s % 60:02d},000"
    for a, z in blocks:
        t = a
        while t + 3 <= z:
            out.append(f"{n}\n{f(t)} --> {f(t + 3)}\n{text.format(n=n)}\n"); n += 1; t += 4
    return "\n".join(out).encode()


# ---------- stand-ins for TMDB and OpenSubtitles ----------
TMDB: dict = {}      # search words -> [{id, title, release_date, runtime (minutes)}]
SUBS: dict = {}      # tmdb id -> [(hearing impaired, file bytes)]
LIMIT = {"out": False}
SEEN: list = []      # (path end, Authorization header) for every subtitle service call


def fake_http(url, headers=None, data=None, timeout=12):
    u = urllib.parse.urlparse(url); q = dict(urllib.parse.parse_qsl(u.query))
    if "search/movie" in url:
        res = TMDB.get(q["query"].lower(), [])
        return {"results": [r for r in res if not q.get("year") or r["release_date"].startswith(q["year"])]}
    if "/3/movie/" in url:
        i = int(u.path.split("/")[-1])
        return dict(next(r for v in TMDB.values() for r in v if r["id"] == i), external_ids={"imdb_id": "tt%07d" % i}, overview="", poster_path=None)
    SEEN.append((u.path.rsplit("/", 1)[1], (headers or {}).get("Authorization")))
    if u.path.endswith("/login"):
        return {"token": "account-token"}
    if u.path.endswith("/subtitles"):
        i = int(q.get("tmdb_id", 0))
        return {"data": [{"attributes": {"hearing_impaired": hi, "download_count": 9 - k, "files": [{"file_id": i * 10 + k}], "feature_details": {}}}
                         for k, (hi, _) in enumerate(SUBS.get(i, []))]}
    if u.path.endswith("/download"):
        if LIMIT["out"]:
            body = {"remaining": -1, "reset_time_utc": time.strftime("%Y-%m-%dT%H:%M:%S.000Z", time.gmtime(time.time() - 30))}
            raise urllib.error.HTTPError(url, 406, "Not Acceptable", {}, io.BytesIO(json.dumps(body).encode()))
        return {"link": "https://files.invalid/%d" % json.loads(data)["file_id"], "remaining": 4}
    raise AssertionError("unexpected call: " + url)


class _Body(io.BytesIO):
    def __enter__(self): return self
    def __exit__(self, *a): pass


def fake_open(req, timeout=20):
    fid = int(req.full_url.rsplit("/", 1)[1])
    return _Body(SUBS[fid // 10][fid % 10][1])


FF._http = fake_http
FF.urllib.request.urlopen = fake_open

c = TestClient(core.app)
RUNNER.start()
N = [0]


def viewer():
    N[0] += 1
    e = f"any{N[0]}@example.com"
    r = c.post("/api/signup", json={"name": f"T {N[0]}", "email": e, "password": "password123", "viewer_name": f"anyfilm{N[0]}"}); r.raise_for_status()
    tok = lambda dev: {"Authorization": "Bearer " + c.post("/api/signin", json={"who": e, "password": "password123", "device": dev}).json()["token"]}
    return {"H": {"Authorization": "Bearer " + r.json()["token"]}, "P": tok("phone"), "X": tok("ext"), "take": "take" + "abcdefghijklmnopqrstuvwxyz"[N[0]] * 3}


def resolve(v, title, length, service="netflix"):
    r = c.post("/api/films/resolve", headers=v["X"], json={"title": title, "service": service, "service_id": "", "url": "https://example.com/", "duration_s": length})
    r.raise_for_status(); d = r.json()
    for _ in range(100):
        if d["status"] != "retrieving":
            break
        time.sleep(0.1); d = c.get("/api/films/" + d["key"], headers=v["X"]).json()
    assert d["status"] == "ready", d
    return d


def step(f, sid):
    return next(s["detail"] for s in f["steps"] if s["id"] == sid)


def watch(v, title, ref, length, captions=None):
    t0 = int(time.time() * 1000) - (length + 60) * 1000
    wid = c.post("/api/watches", headers=v["H"], json={"title": title, "duration_s": length, "media_s": 0, "wall_ms": t0, "service": "netflix", "film_ref": ref}).json()["id"]
    for k in range(0, length, 30):
        rows = seed.motion_rows(t0, k, min(length, k + 30))
        csv = "epoch_ms,ax,ay,az,gx,gy,gz,rot_alpha,rot_beta,rot_gamma\n" + "".join(f"{t},{x:.4f},{y:.4f},{z:.4f},0,0,0,0,0,0\n" for t, x, y, z in rows)
        c.post("/api/recordings", headers=v["P"], files={"file": ("c.csv", csv)}, data={"take": v["take"], "idx": str(k // 30), "start_ms": str(rows[0][0]),
               "end_ms": str(rows[-1][0]), "rows": str(len(rows)), "watch_id": str(wid), "source": "phone"}).raise_for_status()
    for i in range(0, len(captions or []), 200):
        c.post(f"/api/watches/{wid}/captions", headers=v["X"], json={"items": captions[i:i + 200]}).raise_for_status()
    c.post(f"/api/watches/{wid}/events", headers=v["H"], json={"kind": "end", "media_s": length, "wall_ms": t0 + length * 1000}).raise_for_status()
    return wid


def introspect(v, wid):
    r = c.post(f"/api/watches/{wid}/introspect/next", headers=v["H"]).json()
    assert r["turn"]["question"] == "What stayed with you?", r
    c.post(f"/api/watches/{wid}/introspect/answer", headers=v["H"], json={"n": 1, "answer": "The long talk near the middle", "declined": False}).raise_for_status()
    c.post(f"/api/watches/{wid}/introspect/end", headers=v["H"]).raise_for_status()


def reelview(v, wid, secs=40):
    for _ in range(int(secs / 0.25)):
        r = c.get(f"/api/watches/{wid}/reelview", headers=v["H"]).json()
        if r["status"] in ("ready", "partial", "failed"):
            return r
        time.sleep(0.25)
    return r


def film_map(key):
    with core.db() as con:
        r = con.execute("select data from ai_films where source=?", ("film_reader:" + key,)).fetchone()
        return json.loads(r["data"]) if r else None


LEN = 5400

# A. an outside film, start to finish
TMDB["the long harbour"] = [{"id": 101, "title": "The Long Harbour", "release_date": "2021-03-01", "runtime": 90}]
SUBS[101] = [(True, srt([(60, 500), (520, 1200), (1230, 2400), (2600, 3900), (3930, 5000)]))]
v = viewer()
f = resolve(v, "The Long Harbour | Netflix", LEN)
assert (f["title"], f["year"], f["has_subtitles"]) == ("The Long Harbour", 2021, True), f
wid = watch(v, "The Long Harbour | Netflix", f["ref"], LEN); introspect(v, wid); r = reelview(v, wid)
assert r["status"] in ("ready", "partial") and r["playback"]["film"]["title"] == "The Long Harbour" and len(r["playback"]["scenes"]) >= 8, r["status"]
print("A outside film:", r["status"], len(r["playback"]["scenes"]), "scenes,", len(r["playback"]["beats"]), "beats")

# B. a remake: the 1994 film (88 min) is on screen, the 2019 one (118 min) leads the catalogue's answer
TMDB["the crossing"] = [{"id": 201, "title": "The Crossing", "release_date": "2019-01-01", "runtime": 118},
                        {"id": 202, "title": "The Crossing", "release_date": "1994-01-01", "runtime": 88}]
SUBS[201] = [(False, srt([(60, 6900)], "New {n}."))]; SUBS[202] = [(False, srt([(60, 5000)], "Old {n}."))]
v = viewer(); old = resolve(v, "The Crossing | Netflix", 88 * 60)
assert old["year"] == 1994, ("the film on screen runs 88 minutes", old["year"])
assert b"Old 1." in open(f"{DATA}/films/{old['key']}/subtitles.srt", "rb").read()
wid = watch(v, "The Crossing | Netflix", old["ref"], 88 * 60); introspect(v, wid); r1 = reelview(v, wid)
v2 = viewer(); new = resolve(v2, "The Crossing | Netflix", 118 * 60)
assert new["year"] == 2019 and new["key"] != old["key"], (new["key"], new["year"])
assert b"New 1." in open(f"{DATA}/films/{new['key']}/subtitles.srt", "rb").read()
wid2 = watch(v2, "The Crossing | Netflix", new["ref"], 118 * 60); introspect(v2, wid2); r2 = reelview(v2, wid2)
assert r1["playback"]["film"]["minutes"] == 88 and r2["playback"]["film"]["minutes"] == 118, (r1["status"], r2["status"])
assert film_map(old["key"])["runtime_s"] == 88 * 60 and film_map(new["key"])["runtime_s"] == 118 * 60
assert resolve(viewer(), "The Crossing | Netflix", 88 * 60)["key"] == old["key"] and resolve(viewer(), "The Crossing | Netflix", 118 * 60)["key"] == new["key"]
print("B remake: two entries,", old["key"], old["year"], "and", new["key"], new["year"], "each with its own map")

# C. a long video that is no film
TMDB["lofi beats to study and relax to 3 hours"] = [{"id": 301, "title": "Beats", "release_date": "2019-01-01", "runtime": 101}]
SUBS[301] = [(False, srt([(60, 6000)]))]
f = resolve(viewer(), "lofi beats to study and relax to 3 hours - YouTube", 3 * 3600, service="youtube")
assert f["tmdb_id"] is None and not f["has_subtitles"] and step(f, "catalogue") == "By the page title", f
# a name inside a longer name counts only when the lengths agree closely
TMDB["harbour"] = [{"id": 302, "title": "Harbour Nights", "release_date": "2018-01-01", "runtime": 95}]
assert resolve(viewer(), "Harbour | Netflix", 95 * 60 + 40)["tmdb_id"] == 302
TMDB["pier"] = [{"id": 303, "title": "Pier Nights", "release_date": "2018-01-01", "runtime": 95}]
assert resolve(viewer(), "Pier | Netflix", 120 * 60)["tmdb_id"] is None
print("C not a film: left under its page title; a partial name needs a matching length")

# D. no subtitle file anywhere; the viewer had subtitles on (rolling lines, as some players show them)
TMDB["quiet rooms"] = [{"id": 102, "title": "Quiet Rooms", "release_date": "2019-01-01", "runtime": 90}]
caps = []
for a, z in [(40, 900), (960, 2500), (2700, 4000), (4050, 5000)]:
    t, n = a, 0
    while t < z:
        n += 1
        caps += [{"media_s": t, "text": "So"}, {"media_s": t + 0.4, "text": "So where"}, {"media_s": t + 0.8, "text": f"So where were you, the {n}th time"}]
        t += 5
v = viewer(); f = resolve(v, "Quiet Rooms | Netflix", LEN)
assert not f["has_subtitles"] and step(f, "subtitles") == "None in English", f
wid = watch(v, "Quiet Rooms | Netflix", f["ref"], LEN, captions=caps); introspect(v, wid); r = reelview(v, wid)
assert r["status"] in ("ready", "partial"), r["status"]
f = c.get("/api/films/" + f["key"], headers=v["X"]).json()
assert f["has_subtitles"] and step(f, "subtitles") == "From the player", f
text = open(f"{DATA}/films/{f['key']}/captions.srt").read()
assert "\nSo\n" not in text and "\nSo where\n" not in text and "So where were you, the 1th time" in text, "a line that grows word by word is one line"
# too little of the film: nothing is made from it
TMDB["short lines"] = [{"id": 105, "title": "Short Lines", "release_date": "2019-01-01", "runtime": 90}]
v = viewer(); f = resolve(v, "Short Lines | Netflix", LEN)
wid = watch(v, "Short Lines | Netflix", f["ref"], LEN, captions=[{"media_s": 40 + 5 * i, "text": f"Only the start, line {i}"} for i in range(100)]); introspect(v, wid)
time.sleep(3)
assert not c.get("/api/films/" + f["key"], headers=v["X"]).json()["has_subtitles"] and reelview(v, wid, 1)["status"] == "no_scenes"
print("D subtitles from the player:", r["status"], "; ten minutes of lines are not taken for a film")

# E. the daily limit
TMDB["harbour lights"] = [{"id": 103, "title": "Harbour Lights", "release_date": "2020-01-01", "runtime": 90}]
SUBS[103] = [(True, srt([(60, 5000)]))]
LIMIT["out"] = True
v = viewer(); f = resolve(v, "Harbour Lights | Netflix", LEN)
assert not f["has_subtitles"] and step(f, "subtitles") == "Daily limit reached", f
n = len(SEEN)
assert step(resolve(viewer(), "East Pier | Netflix", LEN), "subtitles") == "Daily limit reached" and len(SEEN) == n, "no calls while the count is used up"
wid = watch(v, "Harbour Lights | Netflix", f["ref"], LEN); introspect(v, wid)
r = reelview(v, wid, 3)
assert r["status"] == "no_scenes" and r.get("later"), r
LIMIT["out"] = False; FF._os["out_until_ms"] = 0; FF.OS_RETRY_SOON_MS = 0          # the count starts over
r = reelview(v, wid)
assert r["status"] in ("ready", "partial"), r["status"]
assert step(c.get("/api/films/" + f["key"], headers=v["X"]).json(), "subtitles") == "English, with sound cues"
print("E daily limit: asked again when the count started over, REelVIEW", r["status"])

# F. with an account set, the server signs in once and sends its token
os.environ.update(OPENSUBTITLES_USER="someone", OPENSUBTITLES_PASS="stand-in")
TMDB["west pier"] = [{"id": 104, "title": "West Pier", "release_date": "2020-01-01", "runtime": 90}]; SUBS[104] = [(True, srt([(60, 5000)]))]
TMDB["north pier"] = [{"id": 106, "title": "North Pier", "release_date": "2020-01-01", "runtime": 90}]; SUBS[106] = [(True, srt([(60, 5000)]))]
n = len(SEEN)
assert resolve(viewer(), "West Pier | Netflix", LEN)["has_subtitles"] and resolve(viewer(), "North Pier | Netflix", LEN)["has_subtitles"]
calls = SEEN[n:]
assert [p for p, _ in calls].count("login") == 1 and all(a == "Bearer account-token" for p, a in calls if p != "login"), calls
print("F signed in once:", [p for p, _ in calls])

# G. a Watch with no film entry (a phone-only Watch): the map is found by name, never across lengths
with core.db() as con:
    row = lambda title, length: {"id": 0, "viewer_id": 0, "title": title, "film_ref": None, "duration_s": length}
    assert A.film_for(con, row("The Long Harbour", LEN))["runtime_s"] == LEN
    assert A.film_for(con, row("The Crossing", 88 * 60))["runtime_s"] == 88 * 60
    assert A.film_for(con, row("The Crossing", 118 * 60))["runtime_s"] == 118 * 60
    assert A.film_for(con, row("The Crossing", 45 * 60)) is None
print("G by name: the nearest length, or none")
print("ALL OK")
