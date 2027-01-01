"""Scenapse backend (course build).

One small FastAPI server that:
  * signs viewers up and in with their ViewerName (or email) and password,
  * records which devices have checked in (phone, browser extension, smartwatch),
  * receives Watch events from the browser extension (start, play, pause, seek, end),
  * receives the phone's motion recording in chunks,
  * hands out a Review Cassette (one JSON per Watch) for the analysis engine,
  * serves the landing page (live check-in) and the phone recorder page.

Run:  python -m uvicorn app:app --reload --port 8000
"""
from __future__ import annotations

import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import time
import logging
from contextlib import contextmanager
from pathlib import Path
from typing import Annotated, Literal, Optional

from fastapi import Body, Depends, FastAPI, File, Form, Header, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, RedirectResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

HERE = Path(__file__).resolve().parent
DATA = Path(os.environ.get("SCENAPSE_DATA", HERE / "data"))
DB_PATH = DATA / "scenapse.db"
REC_DIR = DATA / "recordings"
# The landing page lives next to this folder on Santhosh's laptop ("Project\Landing Page").
LANDING_DIR = Path(os.environ.get("SCENAPSE_LANDING", HERE.parent / "Landing Page"))
EXT_DIR = Path(os.environ.get("SCENAPSE_EXTENSION", HERE.parent / "Extension"))

DEVICE_KINDS = ("phone", "ext", "watch", "web")
# Film clock. Running: start, play, resume. Stopped: pause, stall (buffering), end.
# seek moves the clock (from_s -> media_s) without changing running/stopped. sync is an anchor
# (media_s at wall_ms) sent every minute by the extension, or by the phone when it hears the film.
EVENT_KINDS = ("start", "play", "resume", "pause", "stall", "seek", "sync", "end")
log = logging.getLogger("scenapse")
RUNNING, STOPPED = {"start", "play", "resume"}, {"pause", "stall", "end"}
CLOCK_SOURCES = ("extension", "subtitle", "fingerprint", "manual", "server")
REACTION_KINDS = ("laugh", "gasp", "scream", "cry", "applause", "talk", "movement", "still", "pulse_rise", "pulse_drop")
WATCHER_RE = re.compile(r"^[A-Za-z0-9_.]{3,20}$")
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
ONLINE_S = 90  # a device counts as "connected now" if it pinged in the last 90 s

SCHEMA = """
create table if not exists viewers(
  id integer primary key,
  name text not null,
  watcher_name text not null unique collate nocase,
  email text not null unique collate nocase,
  pw_hash text not null,
  taste text not null default '{}',
  created_ms integer not null
);
create table if not exists tokens(
  token_hash text primary key,
  viewer_id integer not null references viewers(id),
  device text not null,
  label text not null default '',
  created_ms integer not null,
  last_seen_ms integer not null
);
create table if not exists device_status(
  token_hash text primary key,
  viewer_id integer not null,
  device text not null,
  state text not null default '{}',
  updated_ms integer not null
);
create table if not exists skips(
  viewer_id integer not null, device text not null,
  primary key(viewer_id, device)
);
create table if not exists watches(
  id integer primary key,
  viewer_id integer not null references viewers(id),
  title text not null,
  url text not null default '',
  service text not null default '',
  mode text not null default 'streaming',
  screen text not null default 'browser',
  identified_by text not null default 'extension',
  film_ref text,
  duration_s real,
  started_ms integer not null,
  ended_ms integer
);
create table if not exists watch_hidden(
  watch_id integer primary key,
  viewer_id integer not null,
  at_ms integer not null
);
create table if not exists watch_details(
  watch_id integer primary key,
  viewer_id integer not null,
  shown_ms integer,
  mode text,
  place text,
  company text,
  at_ms integer not null
);
create table if not exists watch_gone(
  id integer primary key,
  viewer_id integer not null,
  gone_ms integer not null
);
create table if not exists events(
  id integer primary key,
  watch_id integer not null references watches(id),
  kind text not null,
  media_s real,
  wall_ms integer not null,
  device text not null,
  from_s real,
  rate real,
  source text not null default 'extension',
  confidence real
);
create table if not exists reactions(
  id integer primary key,
  watch_id integer not null references watches(id),
  kind text not null,
  source text not null,
  wall_ms integer not null,
  length_ms integer,
  strength real,
  device text not null
);
create table if not exists outbox(
  id integer primary key,
  viewer_id integer not null references viewers(id),
  pseq integer not null,
  type text not null,
  v integer not null default 1,
  watch_id integer,
  slot text,
  version text,
  at integer not null,
  data text,
  unique(viewer_id, pseq)
);
create table if not exists chunks(
  id integer primary key,
  viewer_id integer not null references viewers(id),
  watch_id integer references watches(id),
  device text not null,
  take text not null,
  idx integer not null,
  start_ms integer not null,
  end_ms integer not null,
  rows integer not null,
  path text not null,
  unique(take, idx)
);
"""


def now_ms() -> int:
    return int(time.time() * 1000)


@contextmanager
def db():
    con = sqlite3.connect(DB_PATH, timeout=15)
    con.row_factory = sqlite3.Row
    con.execute("pragma foreign_keys = on")
    try:
        yield con
        con.commit()
    finally:
        con.close()


def init_db() -> None:
    DATA.mkdir(parents=True, exist_ok=True)
    REC_DIR.mkdir(parents=True, exist_ok=True)
    with db() as con:
        con.executescript(SCHEMA)
        # databases made by version 0.1 lack the newer columns
        for table, col, decl in [("viewers", "notify", "integer not null default 0"),     # opt-in: tell me when it is ready
                                 # a website sign-in made for the phone app's built-in pages: it ends with its phone sign-in
                                 ("tokens", "parent_hash", "text"), ("tokens", "expires_ms", "integer"),
                                 ("tokens", "install", "text"),
                                 # a salted hash of the address an account was made from (never the address):
                                 # accounts made in one place share one AI allowance
                                 ("viewers", "signup_ip", "text"),
                                 ("watches", "screen", "text not null default 'browser'"),
                                 ("watches", "identified_by", "text not null default 'extension'"),
                                 ("watches", "film_ref", "text"), ("events", "from_s", "real"), ("events", "rate", "real"),
                                 ("watches", "back_ms", "integer"),           # "Changed my mind": the Introspect begun on an unfinished film no longer ends Continue (APP-53)
                                 ("watches", "continued_ms", "integer"),      # when an unfinished Watch was last carried on (BE-23)
                                 ("events", "source", "text not null default 'extension'"), ("events", "confidence", "real"),
                                 # v0.3: idempotent ingest. seq per device (per stream for chunks), schema v, device clock
                                 ("events", "seq", "integer"), ("events", "v", "integer not null default 0"),
                                 ("events", "offset_ms", "integer"), ("events", "rtt_ms", "integer"),
                                 ("chunks", "stream", "text"), ("chunks", "seq", "integer"), ("chunks", "v", "integer not null default 0"),
                                 ("chunks", "sha256", "text"), ("chunks", "offset_ms", "integer"), ("chunks", "rtt_ms", "integer")]:
            if col not in {r[1] for r in con.execute(f"pragma table_info({table})")}:
                con.execute(f"alter table {table} add column {col} {decl}")
        con.execute("create unique index if not exists events_once on events(watch_id, device, seq) where seq is not null")
        # seq counts per uploading device and stream, whatever Watch the chunk lands on (stray chunks have none)
        con.execute("drop index if exists chunks_once")
        con.execute("create unique index if not exists chunks_seq on chunks(viewer_id, device, stream, seq) where seq is not null")
        con.execute("create index if not exists chunks_sha on chunks(viewer_id, sha256)")


# ---------- passwords and tokens (standard library only) ----------

def hash_pw(pw: str) -> str:
    salt = secrets.token_bytes(16)
    dk = hashlib.scrypt(pw.encode(), salt=salt, n=2**14, r=8, p=1)
    return "scrypt$" + salt.hex() + "$" + dk.hex()


def check_pw(pw: str, stored: str) -> bool:
    try:
        _, salt, dk = stored.split("$")
        got = hashlib.scrypt(pw.encode(), salt=bytes.fromhex(salt), n=2**14, r=8, p=1)
        return hmac.compare_digest(got.hex(), dk)
    except ValueError:
        return False


_NO_ONE = hash_pw(secrets.token_urlsafe(16))     # what a sign-in for a name nobody has is checked against


def sha(s: str) -> str:
    return hashlib.sha256(s.encode()).hexdigest()


def issue_token(con, viewer_id: int, device: str, label: str, parent_hash: Optional[str] = None,
                life_ms: Optional[int] = None, install: str = "") -> str:
    """parent_hash: the sign-in this one was made from (it is deleted with it). life_ms: a hard end, whatever the use.
    install: which app or extension is signing in (an id it keeps across its own sign-outs). The same one signing in
    again replaces its older sign-in (and the website sign-ins made from it), so Profile never lists one phone twice
    (Dec 14 2026: a reinstalled Android app left a second "Phone app" row and Ready to WIRE kept counting it)."""
    tok = secrets.token_urlsafe(32)
    t = now_ms()
    install = (install or "").strip()[:64]
    if install and device != "web":
        for (old,) in con.execute("select token_hash from tokens where viewer_id=? and device=? and install=? and parent_hash is null",
                                  (viewer_id, device, install)).fetchall():
            con.execute("delete from tokens where token_hash=? or parent_hash=?", (old, old))
    con.execute(
        "insert into tokens(token_hash, viewer_id, device, label, created_ms, last_seen_ms, parent_hash, expires_ms, install) values(?,?,?,?,?,?,?,?,?)",
        (sha(tok), viewer_id, device, label[:60], t, t, parent_hash, t + life_ms if life_ms else None, install or None),
    )
    if device != "web":
        con.execute("delete from skips where viewer_id=? and device=?", (viewer_id, device))
    return tok


class Me(BaseModel):
    viewer_id: int
    device: str
    token_hash: str


# Sign-ins expire after 30 days of no use, on the website as on the devices (the website was 12 hours until
# Dec 22 2026: a film diary opened the next evening asked for the password again). A website sign-in the phone app
# makes for its own pages still has a hard end (issue_token life_ms).
TOKEN_IDLE_MS = {"web": 30 * 86400_000, "ext": 30 * 86400_000, "phone": 30 * 86400_000, "watch": 30 * 86400_000}

# What each kind of sign-in may do. The website (web) may do everything; the others only their job,
# so a leaked extension or phone token cannot read cassettes, the profile or the outbox.
SCOPES = {
    "ext": {"signout", "ping", "time", "watch.current", "watch.start", "watch.events", "watch.end", "signals", "prewatch", "films", "rack", "alerts", "poster", "sites"},
    "phone": {"signout", "ping", "time", "watch.current", "watch.end", "recordings", "skip", "reactions", "alerts", "notify", "poster"},
    "watch": {"signout", "ping", "time", "watch.current", "watch.end", "recordings"},
}


def auth(authorization: Optional[str] = Header(default=None)) -> Me:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(401, "Sign in first.")
    th = sha(authorization.split(" ", 1)[1].strip())
    with db() as con:
        row = con.execute("select viewer_id, device, last_seen_ms, expires_ms from tokens where token_hash=?", (th,)).fetchone()
        if not row:
            raise HTTPException(401, "Your sign in has expired. Sign in again.")
        if now_ms() - row["last_seen_ms"] > TOKEN_IDLE_MS.get(row["device"], TOKEN_IDLE_MS["web"]) or \
                (row["expires_ms"] is not None and now_ms() > row["expires_ms"]):
            con.execute("delete from tokens where token_hash=? or parent_hash=?", (th, th))
            raise HTTPException(401, "Your sign in has expired. Sign in again.")
        con.execute("update tokens set last_seen_ms=? where token_hash=?", (now_ms(), th))
    return Me(viewer_id=row["viewer_id"], device=row["device"], token_hash=th)


def scoped(scope: str):
    """A route dependency: signed in, and this kind of sign-in is allowed to do `scope`."""
    def dep(authorization: Optional[str] = Header(default=None)) -> Me:
        me = auth(authorization)
        if me.device != "web" and scope not in SCOPES.get(me.device, set()):
            raise HTTPException(403, "This device can't do that. Open Scenapse on the website.")
        return me
    return dep


# ---------- rate limits (in memory: one server process) ----------
_HITS: dict = {}


def limit(key: str, n: int, per_s: int) -> None:
    t = time.time()
    q = [x for x in _HITS.get(key, []) if t - x < per_s]
    if len(q) >= n:
        _HITS[key] = q
        raise HTTPException(429, "Too many tries. Wait a minute and try again.")
    q.append(t)
    _HITS[key] = q
    if len(_HITS) > 20000:
        _HITS.clear()


def client_ip(request) -> str:
    """The address a request really came from. On the host (Fly) that is the Fly-Client-IP header, which Fly's own
    proxy writes on every request and a caller cannot set. X-Forwarded-For is never trusted for this: a caller can
    put anything in front of the real address there, and every limit keyed on the address would follow it."""
    if not request:
        return "?"
    if os.environ.get("FLY_APP_NAME"):
        fly = (request.headers.get("fly-client-ip") or "").strip()
        if fly:
            return fly[:64]
    return request.client.host if request.client else "?"


def addr_mark(ip: str) -> Optional[str]:
    """A short salted hash of an address. The salt is a random file in the data folder, so the hash cannot be turned
    back into the address by trying all addresses without also holding that file. None when the address is unknown."""
    if not ip or ip == "?":
        return None
    f = DATA / "addr.salt"
    try:
        salt = f.read_bytes()
    except OSError:
        salt = secrets.token_bytes(32)
        try:
            DATA.mkdir(parents=True, exist_ok=True)
            f.write_bytes(salt)
        except OSError:
            pass
    return hashlib.sha256(salt + ip.encode()).hexdigest()[:24]


# ---------- a deleted account's ViewerName rests for 30 days ----------
# Friends know a viewer by their ViewerName, so the day an account is deleted nobody else may take the name and pass
# for them. Only two salted marks are kept (the name's and the email's), never the name or the email. The same email
# may have the name back at once: a person who deleted by mistake returns as themselves.
NAME_HOLD_MS = 30 * 86400_000


def _mark(kind: str, value: str) -> str:
    return addr_mark(kind + ":" + value.strip().lower()) or ""


def hold_name(con, viewer_name: str, email: str) -> None:
    con.execute("create table if not exists held_names(name_mark text primary key, email_mark text not null, until_ms integer not null)")
    con.execute("insert or replace into held_names(name_mark, email_mark, until_ms) values(?,?,?)",
                (_mark("name", viewer_name), _mark("email", email), now_ms() + NAME_HOLD_MS))


def name_held(con, viewer_name: str, email: str) -> bool:
    try:
        con.execute("delete from held_names where until_ms<?", (now_ms(),))
        r = con.execute("select email_mark from held_names where name_mark=?", (_mark("name", viewer_name),)).fetchone()
    except sqlite3.OperationalError:              # no account has been deleted yet: the table is not there
        return False
    return bool(r) and r["email_mark"] != _mark("email", email)


# ---------- request bodies ----------

class SignUp(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    viewer_name: str = ""
    watcher_name: str = ""            # old name for viewer_name
    email: str
    password: str = Field(min_length=8, max_length=200)
    device: Literal["phone", "ext", "watch", "web"] = "web"
    label: str = ""
    invite: str = ""                  # only read when the host sets SCENAPSE_INVITE
    install: str = Field(default="", max_length=64)   # the app's own id, so signing in again replaces its old sign-in
    notify: bool = False              # "Tell me when a REelVIEW is ready?" Asked once at sign-up, off unless the viewer says yes


class SignIn(BaseModel):
    who: str = Field(min_length=1, max_length=200)
    password: str = Field(min_length=1, max_length=200)
    device: Literal["phone", "ext", "watch", "web"] = "web"
    label: str = ""
    install: str = Field(default="", max_length=64)


TasteItem = Annotated[str, Field(max_length=60)]
TasteList = Annotated[list[TasteItem], Field(max_length=40)]


class Taste(BaseModel):
    """Up to 40 entries a list, 60 characters each: a taste is a handful of chips, never a document."""
    genres: TasteList = []
    where: TasteList = []
    directors: TasteList = []
    actors: TasteList = []
    gadgets: TasteList = []


class ViewerNameChange(BaseModel):
    viewer_name: str = Field(min_length=1, max_length=40)


class NotifyChoice(BaseModel):
    on: bool


class Skip(BaseModel):
    device: Literal["phone", "ext", "watch", "earbuds"]


class WatchStart(BaseModel):
    title: str = Field(min_length=1, max_length=300)
    url: str = Field(default="", max_length=2000)
    service: str = Field(default="", max_length=60)
    mode: Literal["streaming", "theatre"] = "streaming"
    screen: Literal["browser", "tv", "theatre"] = "browser"
    identified_by: Literal["extension", "audio", "manual"] = "extension"
    film_ref: Optional[str] = Field(default=None, max_length=80)   # e.g. "tmdb:14160", once known
    duration_s: Optional[float] = None
    media_s: Optional[float] = None
    wall_ms: Optional[int] = None
    continue_id: Optional[int] = None      # carry on this unfinished Watch of the viewer's (BE-23) instead of opening a new one


class WatchLeft(BaseModel):
    """The film a device has in front of it: is there a Watch of it the viewer left unfinished?"""
    title: str = Field(default="", max_length=300)
    film_ref: Optional[str] = Field(default=None, max_length=80)
    duration_s: Optional[float] = None


class WatchEvent(BaseModel):
    kind: Literal["start", "play", "resume", "pause", "stall", "seek", "sync", "end"]
    media_s: Optional[float] = None
    wall_ms: Optional[int] = None
    from_s: Optional[float] = None          # seek only: where the film was before the skip
    rate: Optional[float] = Field(default=None, gt=0, le=16)
    source: Literal["extension", "subtitle", "fingerprint", "manual"] = "extension"
    confidence: Optional[float] = Field(default=None, ge=0, le=1)   # audio sync only
    seq: Optional[int] = Field(default=None, ge=1)    # per device; a retried event with the same seq is ignored
    v: int = Field(default=0, ge=0, le=1)             # schema version; 0 = sent before seq existed
    clock: Optional[dict] = None                      # {offset_ms, rtt_ms} measured against /api/time


class Reaction(BaseModel):
    kind: Literal["laugh", "gasp", "scream", "cry", "applause", "talk", "movement", "still", "pulse_rise", "pulse_drop"]
    source: Literal["room_audio", "motion", "pulse"]
    wall_ms: int
    length_ms: Optional[int] = Field(default=None, ge=0, le=600000)
    strength: Optional[float] = Field(default=None, ge=0, le=1)


class Reactions(BaseModel):
    items: list[Reaction] = Field(max_length=2000)


# ---------- app ----------

# The interactive API pages (/docs, /redoc) and /openapi.json are off: they are for building, not for visitors.
# tools/api_contract.py reads the same description in process, with app.openapi().
app = FastAPI(title="Scenapse backend", version="0.1.0", docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # bearer tokens, no cookies, so any origin is safe to allow
    allow_methods=["*"],
    allow_headers=["*"],
)
init_db()


def viewer_json(row) -> dict:
    return {
        "id": row["id"], "name": row["name"], "viewer_name": row["watcher_name"],
        "watcher_name": row["watcher_name"],     # old name, kept for apps not yet updated
        "email": row["email"], "taste": json.loads(row["taste"] or "{}"),
        "notify": bool(row["notify"]),           # the viewer's own choice; no notification is ever sent without it
    }


def devices_for(con, viewer_id: int) -> dict:
    t = now_ms()
    out = {}
    skipped = {r["device"] for r in con.execute("select device from skips where viewer_id=?", (viewer_id,))}
    for kind in ("phone", "ext", "watch"):
        # only a sign-in that still works counts: one idle past its limit (TOKEN_IDLE_MS) is signed out, even though
        # its row stays until something tries it (Dec 14 2026: Ready to WIRE kept calling such a gadget ready)
        r = con.execute(
            "select label, created_ms, last_seen_ms from tokens where viewer_id=? and device=? and last_seen_ms>=? "
            "and (expires_ms is null or expires_ms>?) order by last_seen_ms desc limit 1",
            (viewer_id, kind, t - TOKEN_IDLE_MS.get(kind, TOKEN_IDLE_MS["web"]), t)).fetchone()
        if r:
            out[kind] = {"state": "ready", "label": r["label"], "checked_in_ms": r["created_ms"],
                         "last_seen_ms": r["last_seen_ms"], "online": t - r["last_seen_ms"] < ONLINE_S * 1000}
        else:
            out[kind] = {"state": "skipped" if kind in skipped else "missing"}
    out["ready_to_wire"] = out["phone"]["state"] == "ready" and out["ext"]["state"] == "ready" and \
        out["watch"]["state"] in ("ready", "skipped")
    # Live state (added Dec 6 for the extension's Ready to WIRE pill). Additive: older readers ignore it.
    # The phone app may say what it is doing in its ping; otherwise it is read from the chunks arriving.
    live = {"recording": False, "streams": [], "gadgets": {}}
    st = con.execute("select state, updated_ms from device_status where viewer_id=? and device='phone' "
                     "order by updated_ms desc limit 1", (viewer_id,)).fetchone()
    if st and t - st["updated_ms"] < 30_000:
        d = json.loads(st["state"] or "{}")
        live = {"recording": bool(d.get("recording")), "streams": d.get("streams") or [], "gadgets": d.get("gadgets") or {}}
    recent = {r["device"] for r in con.execute(
        "select distinct coalesce(stream, device) as device from chunks where viewer_id=? and end_ms>?", (viewer_id, t - 75_000))}
    if "phone" in recent:
        live["recording"] = True
    live["streams"] = sorted(set(live["streams"]) | recent)
    if out["phone"]["state"] == "ready":
        out["phone"]["recording"] = live["recording"]
    if "watch" in live["streams"] or live["gadgets"].get("watch"):
        out["watch"].update({"state": "ready", "online": True, "via": "phone"})
    eb = "earbuds" in live["streams"] or live["gadgets"].get("earbuds")
    out["earbuds"] = {"state": "ready", "online": True, "via": "phone"} if eb else \
        {"state": "skipped" if "earbuds" in skipped else "missing"}
    return out


@app.get("/api/health")
def health():
    return {"ok": True, "time_ms": now_ms()}


@app.post("/api/signup")
def signup(b: SignUp, request: Request):
    limit(f"ip:{client_ip(request)}:signup", 20, 3600)          # campus networks share one address
    invite = os.environ.get("SCENAPSE_INVITE", "")
    if invite and not secrets.compare_digest(b.invite or "", invite):
        raise HTTPException(403, "Scenapse is invite only for now. Ask the team for a code.")
    wn, em = (b.viewer_name or b.watcher_name).strip(), b.email.strip()
    if not WATCHER_RE.match(wn):
        raise HTTPException(422, "Pick a ViewerName: 3 to 20 letters, numbers, dots or underscores.")
    if not EMAIL_RE.match(em):
        raise HTTPException(422, "That email does not look right.")
    if len(set(b.password)) < 4:
        raise HTTPException(422, "That password is too easy to guess. Use at least 4 different characters.")
    with db() as con:
        if con.execute("select 1 from viewers where watcher_name=?", (wn,)).fetchone():
            raise HTTPException(409, "That ViewerName is taken. Try another.")
        if con.execute("select 1 from viewers where email=?", (em,)).fetchone():
            raise HTTPException(409, "That email already has a ticket. Sign in instead.")
        if name_held(con, wn, em):
            raise HTTPException(409, "That ViewerName is taken. Try another.")
        try:
            cur = con.execute(
                "insert into viewers(name, watcher_name, email, pw_hash, notify, signup_ip, created_ms) values(?,?,?,?,?,?,?)",
                (b.name.strip(), wn, em, hash_pw(b.password), 1 if b.notify else 0, addr_mark(client_ip(request)), now_ms()))
        except sqlite3.IntegrityError:
            # the same details arrived twice at once (a double tap): the first made the account, this one says so plainly
            raise HTTPException(409, "That ViewerName or email already has a ticket. Sign in instead.")
        tok = issue_token(con, cur.lastrowid, b.device, b.label, install=b.install)
        row = con.execute("select * from viewers where id=?", (cur.lastrowid,)).fetchone()
        return {"token": tok, "viewer": viewer_json(row), "devices": devices_for(con, row["id"])}


@app.post("/api/signin")
def signin(b: SignIn, request: Request):
    who = b.who.strip()
    ip = client_ip(request)
    limit(f"ip:{ip}:signin", 30, 300)
    # Ten tries per name from one address. Keyed on the address too, so someone who knows a ViewerName (they are public
    # in Splices) cannot lock its owner out from elsewhere. A wide ceiling per name still slows guessing from many addresses.
    limit(f"who:{who.lower()}:ip:{ip}:signin", 10, 900)
    limit(f"who:{who.lower()}:signin", 200, 900)
    with db() as con:
        row = con.execute("select * from viewers where watcher_name=? or email=?", (who, who)).fetchone()
        # a name nobody has costs the same work as a wrong password, so the wait does not say which names exist
        if not check_pw(b.password, row["pw_hash"] if row else _NO_ONE) or not row:
            raise HTTPException(401, "That ViewerName and password do not match.")
        tok = issue_token(con, row["id"], b.device, b.label, install=b.install)
        return {"token": tok, "viewer": viewer_json(row), "devices": devices_for(con, row["id"])}


@app.post("/api/signout")
def signout(me: Me = Depends(auth)):
    with db() as con:
        # a website sign-in the phone app made for its built-in pages ends with the phone's own
        con.execute("delete from tokens where token_hash=? or parent_hash=?", (me.token_hash, me.token_hash))
    return {"ok": True}


@app.get("/api/me")
def me_info(me: Me = Depends(scoped("me"))):
    with db() as con:
        row = con.execute("select * from viewers where id=?", (me.viewer_id,)).fetchone()
        cur = current_watch(con, me.viewer_id)
        return {"viewer": viewer_json(row), "device": me.device,
                "devices": devices_for(con, me.viewer_id), "current_watch": cur}


@app.post("/api/me/notify")
def set_notify(b: NotifyChoice, me: Me = Depends(scoped("notify"))):
    """The viewer's choice on "Tell me when a REelVIEW is ready?". The website and the phone may change it."""
    with db() as con:
        con.execute("update viewers set notify=? where id=?", (1 if b.on else 0, me.viewer_id))
        try:
            import notify_api                        # the per-kind choices follow the older single switch
            notify_api.legacy(con, me.viewer_id, b.on)
        except Exception:
            pass
        return {"ok": True, "notify": b.on}


RENAME_WINDOW_MS = 30 * 60_000


@app.post("/api/me/viewer-name")
def change_viewer_name(b: ViewerNameChange, me: Me = Depends(scoped("me"))):
    """Correct the ViewerName during sign-up (Back, edit, Continue at the Ticket counter). Only in the first 30 minutes
    of an account: after that the name is how friends know this viewer."""
    limit(f"viewer:{me.viewer_id}:rename", 10, 3600)
    wn = b.viewer_name.strip()
    if not WATCHER_RE.match(wn):
        raise HTTPException(422, "Pick a ViewerName: 3 to 20 letters, numbers, dots or underscores.")
    with db() as con:
        row = con.execute("select * from viewers where id=?", (me.viewer_id,)).fetchone()
        if row["watcher_name"] != wn:
            if now_ms() - row["created_ms"] > RENAME_WINDOW_MS:
                raise HTTPException(409, "A ViewerName can only be changed while you set up your ticket.")
            if con.execute("select 1 from viewers where watcher_name=? and id!=?", (wn, me.viewer_id)).fetchone() or \
                    name_held(con, wn, row["email"]):
                raise HTTPException(409, "That ViewerName is taken. Try another.")
            try:
                con.execute("update viewers set watcher_name=? where id=?", (wn, me.viewer_id))
            except sqlite3.IntegrityError:
                raise HTTPException(409, "That ViewerName is taken. Try another.")
            row = con.execute("select * from viewers where id=?", (me.viewer_id,)).fetchone()
        return {"ok": True, "viewer": viewer_json(row)}


@app.post("/api/me/taste")
def save_taste(b: Taste, me: Me = Depends(scoped("me"))):
    with db() as con:
        con.execute("update viewers set taste=? where id=?", (b.model_dump_json(), me.viewer_id))
    return {"ok": True}


class PingState(BaseModel):
    """Optional: what the device is doing right now. An empty ping (older apps) still works."""
    recording: Optional[bool] = None
    watch_id: Optional[int] = None
    streams: list[Literal["phone", "watch", "earbuds"]] = Field(default=[], max_length=3)   # streams being recorded now
    gadgets: dict[str, bool] = Field(default={}, max_length=6)   # e.g. {"watch": true, "earbuds": false}: connected now
    # what this device runs, e.g. "app 1.0 (2026121306)" or "ext 0.3.19" (docs/VERSIONS.md). Kept per Watch by version_api.
    version: Optional[str] = Field(default=None, max_length=80)
    watch_version: Optional[str] = Field(default=None, max_length=80)   # the Wear OS watch app the phone hears, "watch 1.0 (...)"


# Other modules add what a device should hear on its ping (ai_api: alerts for built things that are ready).
PING_HOOKS: list = []


@app.post("/api/devices/ping")
def ping(b: Optional[PingState] = Body(default=None), me: Me = Depends(scoped("ping"))):
    # auth() already refreshed last_seen; answer with what the device needs to know.
    with db() as con:
        sweep(con, me.viewer_id)
        if b is not None:
            con.execute("insert or replace into device_status(token_hash, viewer_id, device, state, updated_ms) values(?,?,?,?,?)",
                        (me.token_hash, me.viewer_id, me.device, b.model_dump_json(), now_ms()))
        out = {"devices": devices_for(con, me.viewer_id), "current_watch": current_watch(con, me.viewer_id)}
        if b is not None and b.watch_id is not None and not (out["current_watch"] and out["current_watch"]["id"] == b.watch_id):
            # the device still holds a Watch that is not the open one: say whether it can carry on (a laptop that slept)
            held = con.execute("select * from watches where id=? and viewer_id=?", (b.watch_id, me.viewer_id)).fetchone()
            if held:
                out["held_watch"] = {"id": held["id"], "open": held["ended_ms"] is None, "resumable": can_reopen(con, held),
                                     "ended_by": ended_by(con, held)}
        for hook in PING_HOOKS:
            try:
                hook(con, me, out)
            except Exception:
                pass                                 # a ping never fails because an extra could not be added
        return out


@app.post("/api/devices/skip")
def skip(b: Skip, me: Me = Depends(scoped("skip"))):
    with db() as con:
        con.execute("insert or ignore into skips(viewer_id, device) values(?,?)", (me.viewer_id, b.device))
        return {"devices": devices_for(con, me.viewer_id)}


# ---------- Watches ----------

EVENT_COLS = "kind, media_s, wall_ms, device, from_s, rate, source, confidence"


def clean(d: dict) -> dict:
    return {k: v for k, v in d.items() if v is not None}


def watch_json(con, w, full=False) -> dict:
    d = {k: w[k] for k in w.keys() if k != "viewer_id"}
    d["open"] = w["ended_ms"] is None
    # taken out of the viewer's own Rack only (delete_api: POST /api/watches/{id}/hide); its Reel stays on its Splice
    d["rack_hidden"] = bool(con.execute("select 1 from watch_hidden where watch_id=?", (w["id"],)).fetchone())
    # what the viewer corrected on the cassette's ticket (details_api): shown in place of the recorded facts, which stay
    det = con.execute("select shown_ms, mode, place, company from watch_details where watch_id=?", (w["id"],)).fetchone()
    if det:
        d["details"] = clean({"shown_ms": det["shown_ms"], "mode": det["mode"], "place": det["place"],
                              "company": json.loads(det["company"]) if det["company"] else None})
    left = left_at(con, w)        # the film was left unfinished and this Watch can carry on (BE-23): where it stopped
    if left:
        d["left_s"] = left["left_s"]
    elif w["ended_ms"] is not None and w["duration_s"] and not w["back_ms"] and left_at(con, {**dict(w), "back_ms": 1}):
        d["undo"] = True          # only its begun Introspect stands between this Watch and Continue: there is a way back
    if full:
        d["events"] = [clean(dict(e)) for e in con.execute(
            f"select {EVENT_COLS}, seq, v, offset_ms, rtt_ms from events where watch_id=? order by wall_ms, id", (w["id"],))]
        d["phone_chunks"] = [dict(c) for c in con.execute(
            "select take, idx, start_ms, end_ms, rows from chunks where watch_id=? order by take, idx", (w["id"],))]
        d["summary"] = summarize(d["events"])
    return d


# Other modules (splice_api) add to the open Watch without changing these routes.
WATCH_HOOKS: list = []      # (con, watch_row) -> False if the hook closed it
CURRENT_HOOKS: list = []    # (con, watch_row, dict) -> adds fields
EVENT_HOOKS: list = []      # (con, watch_id, event dict) after a new film clock event is stored
CASSETTE_HOOKS: list = []   # (con, watch_row, cassette dict) -> adds fields


def current_watch(con, viewer_id: int):
    w = con.execute("select * from watches where viewer_id=? and ended_ms is null order by started_ms desc limit 1",
                    (viewer_id,)).fetchone()
    if not w:
        return None
    for h in WATCH_HOOKS:       # e.g. a Splice friend's Watch closes when the host's film ends
        if h(con, w) is False:
            return current_watch(con, viewer_id)
    evs = [dict(e) for e in con.execute(f"select {EVENT_COLS} from events where watch_id=? order by wall_ms, id", (w["id"],))]
    d = watch_json(con, w)
    d["playing"] = clock_running(evs)
    d["last_event"] = clean(evs[-1]) if evs else None
    d["media_now_s"] = media_at(evs, now_ms())
    try:      # the viewer paused WIREing: phones and watches show it and may stop sampling
        r = con.execute("select kind from signals where watch_id=? and kind in ('wire_pause','wire_resume') "
                        "order by wall_ms desc, id desc limit 1", (w["id"],)).fetchone()
        d["wire_paused"] = bool(r and r["kind"] == "wire_pause")
    except sqlite3.OperationalError:
        d["wire_paused"] = False
    for h in CURRENT_HOOKS:     # additive fields (Splice, arming); older readers ignore them
        h(con, w, d)
    return d


def clock_running(events: list[dict]) -> bool:
    run = False
    for e in events:
        if e["kind"] in RUNNING:
            run = True
        elif e["kind"] in STOPPED:
            run = False
    return run


def media_at(events: list[dict], wall_ms: int) -> Optional[float]:
    """The film second on screen at a wall-clock moment, or None if the film was paused, buffering,
    not started or over. Every phone or watch reading is placed on the film with this."""
    run, anchor, rate = False, None, 1.0
    for e in events:
        if e["wall_ms"] > wall_ms:
            break
        if e.get("rate"):
            rate = e["rate"]
        if e["kind"] in RUNNING:
            run = True
        elif e["kind"] in STOPPED:
            run = False
        if e.get("media_s") is not None:
            anchor = (e["wall_ms"], e["media_s"])
    if not run or anchor is None:
        return None
    return round(anchor[1] + (wall_ms - anchor[0]) / 1000 * rate, 2)


def summarize(events: list[dict]) -> dict:
    """Wall-clock spans when the film was actually on screen, plus pauses, buffering and skips."""
    spans, pauses, stalls, skips = [], [], [], []
    run_from, stop = None, None
    for e in events:
        k = e["kind"]
        if k in RUNNING:
            if stop is not None:
                (stalls if stop["kind"] == "stall" else pauses).append(
                    {"from_ms": stop["wall_ms"], "to_ms": e["wall_ms"], "at_s": stop.get("media_s"),
                     "length_s": round((e["wall_ms"] - stop["wall_ms"]) / 1000, 1)})
                stop = None
            if run_from is None:
                run_from = e
        elif k in STOPPED:
            if run_from is not None:
                spans.append({"from_ms": run_from["wall_ms"], "to_ms": e["wall_ms"],
                              "media_from_s": run_from.get("media_s"), "media_to_s": e.get("media_s")})
                run_from = None
            if k != "end":
                stop = e
        elif k == "seek":
            if run_from is not None:   # close the span at the jump, open a new one after it
                spans.append({"from_ms": run_from["wall_ms"], "to_ms": e["wall_ms"],
                              "media_from_s": run_from.get("media_s"), "media_to_s": e.get("from_s")})
                run_from = e
            if e.get("from_s") is not None and e.get("media_s") is not None:
                skips.append({"wall_ms": e["wall_ms"], "from_s": e["from_s"], "to_s": e["media_s"],
                              "direction": "forward" if e["media_s"] > e["from_s"] else "back",
                              "length_s": round(abs(e["media_s"] - e["from_s"]), 1)})
    played = sum(s["to_ms"] - s["from_ms"] for s in spans) / 1000
    return {"played_s": round(played, 1), "spans": spans, "pauses": pauses, "stalls": stalls, "skips": skips,
            "skipped_forward_s": round(sum(x["length_s"] for x in skips if x["direction"] == "forward"), 1),
            "rewatched_s": round(sum(x["length_s"] for x in skips if x["direction"] == "back"), 1)}


@app.post("/api/watches")
def start_watch(b: WatchStart, me: Me = Depends(scoped("watch.start"))):
    t = b.wall_ms if b.wall_ms is not None else now_ms()
    with db() as con:
        sweep(con, me.viewer_id)
        if b.continue_id is not None:
            # the viewer said Continue: the Watch they left carries on under its own number, whatever day it is (BE-23)
            w = own_watch(con, b.continue_id, me.viewer_id)
            if w["ended_ms"] is not None:
                if not left_at(con, w):
                    raise HTTPException(409, "This Watch can no longer be continued.")
                continue_watch(con, w, t)
            return current_watch(con, me.viewer_id)
        # a reload or a second tab of the same film rejoins its open Watch (active in the last 15 minutes)
        for w in con.execute("select * from watches where viewer_id=? and ended_ms is null", (me.viewer_id,)).fetchall():
            if w["title"].strip().lower() == b.title.strip().lower() and now_ms() - last_activity(con, w) < REJOIN_MS:
                return current_watch(con, me.viewer_id)
        # one open Watch at a time: close any other left open, at its own last activity (not at this start)
        for w in con.execute("select * from watches where viewer_id=? and ended_ms is null", (me.viewer_id,)).fetchall():
            close_watch(con, w, min(t, last_activity(con, w)))
        cur = con.execute(
            "insert into watches(id, viewer_id, title, url, service, mode, screen, identified_by, film_ref, duration_s, started_ms) "
            "values(?,?,?,?,?,?,?,?,?,?,?)",
            (next_watch_id(con), me.viewer_id, b.title.strip(), b.url, b.service, b.mode, b.screen, b.identified_by, b.film_ref, b.duration_s, t))
        src = {"extension": "extension", "audio": "subtitle", "manual": "manual"}[b.identified_by]
        con.execute("insert into events(watch_id, kind, media_s, wall_ms, device, source) values(?,?,?,?,?,?)",
                    (cur.lastrowid, "start", b.media_s, t, me.device, src))
        return current_watch(con, me.viewer_id)


def next_watch_id(con) -> int:
    """The number for a new Watch. SQLite alone would hand out the highest number in use plus one, so the number of a
    deleted Watch (delete_api.py) could come back on a later Watch while something was still running for the old one.
    Deleted numbers are kept in watch_gone and never given again."""
    return max(con.execute("select coalesce(max(id), 0) from watches").fetchone()[0],
               con.execute("select coalesce(max(id), 0) from watch_gone").fetchone()[0]) + 1


REJOIN_MS = 15 * 60_000
STALE_MS = int(float(os.environ.get("SCENAPSE_STALE_MIN", "20")) * 60_000)    # settable so a test can sleep a real browser for a minute, not twenty


def last_activity(con, w) -> int:
    """The latest sign of life for a Watch: a film clock event, a viewing signal, a body chunk, or a
    ping from a device that says it is recording this Watch."""
    vals = [w["started_ms"]]
    for q in ("select max(wall_ms) from events where watch_id=? and device!='server'",
              "select max(end_ms) from chunks where watch_id=?",
              "select max(wall_ms) from signals where watch_id=?"):
        try:
            v = con.execute(q, (w["id"],)).fetchone()[0]
        except sqlite3.OperationalError:
            v = None
        if v:
            vals.append(v)
    for r in con.execute("select state, updated_ms from device_status where viewer_id=?", (w["viewer_id"],)):
        try:
            st = json.loads(r["state"] or "{}")
        except ValueError:
            continue
        if st.get("watch_id") == w["id"]:
            vals.append(r["updated_ms"])
    return max(vals)


def close_watch(con, w, at: int) -> None:
    """Server-side close (left open, or replaced by a new Watch). The end event carries the film
    position we can vouch for, so seen ranges stop where the evidence stops, not at zero."""
    evs = [dict(e) for e in con.execute(f"select {EVENT_COLS} from events where watch_id=? and wall_ms<=? order by wall_ms, id", (w["id"], at))]
    pos = media_at(evs, at) if evs else None
    con.execute("update watches set ended_ms=? where id=? and ended_ms is null", (at, w["id"]))
    con.execute("insert into events(watch_id, kind, media_s, wall_ms, device, source) values(?,?,?,?,?,?)",
                (w["id"], "end", pos, at, "server", "server"))


def sweep(con, viewer_id: int) -> None:
    """Close Watches with no sign of life for 20 minutes, at their last activity."""
    for w in con.execute("select * from watches where viewer_id=? and ended_ms is null", (viewer_id,)).fetchall():
        last = last_activity(con, w)
        if now_ms() - last > STALE_MS:
            close_watch(con, w, last)


# A Watch the server closed for silence is a guess, and the film carrying on is the evidence against it.
REOPEN_MS = 8 * 3600_000        # from the Watch's start: the rest of the film still fits in one sitting
REOPEN_VETO: list = []          # (con, watch_row) -> False when it must stay closed (ai_api: its Introspect was begun)
REOPENED_HOOKS: list = []       # (con, watch_row, the end it had) after it opened again (splice_api: the friends' Watches)


def can_reopen(con, w) -> bool:
    """True for a Watch that only the server closed (no sign of life for 20 minutes: a laptop asleep or offline) and
    that nothing has replaced: no later Watch, within 8 hours of its start, its Introspect not begun. A Watch the
    viewer or the film ended stays ended. A Splice friend's Watch opens again only with the host's (splice_api)."""
    if w["ended_ms"] is None or now_ms() - w["started_ms"] > REOPEN_MS:
        return False
    if "clock_watch_id" in w.keys() and w["clock_watch_id"]:
        return False
    end = con.execute("select device from events where watch_id=? and kind='end' order by wall_ms desc, id desc limit 1", (w["id"],)).fetchone()
    if not end or end["device"] != "server":
        return False
    if con.execute("select 1 from watches where viewer_id=? and id!=? and (ended_ms is null or started_ms>=?)",
                   (w["viewer_id"], w["id"], w["started_ms"])).fetchone():
        return False
    return all(h(con, w) is not False for h in REOPEN_VETO)


def reopen_watch(con, w):
    """Open a server-closed Watch again: the server's own end is taken back, everything recorded stays. The time
    in between is told by the events around it (a pause before the sleep, or asleep() below)."""
    was = w["ended_ms"]
    con.execute("delete from events where watch_id=? and kind='end' and device='server'", (w["id"],))
    con.execute("update watches set ended_ms=null where id=?", (w["id"],))
    log.info("watch %s opened again after %s min closed", w["id"], round((now_ms() - was) / 60_000))
    w = con.execute("select * from watches where id=?", (w["id"],)).fetchone()
    for h in REOPENED_HOOKS:
        try:
            h(con, w, was)
        except Exception:
            log.exception("reopen hook failed for watch %s", w["id"])
    return w


# ---------- a film left unfinished: the next sitting carries the same Watch on, whatever day it is (BE-23) ----------
# The 8 hours above are for a Watch that opens again by itself. Days later nothing opens by itself: the viewer is
# asked "Continue WIREing?" on the film, and their yes is the evidence.
CONTINUE_MS = 30 * 86400_000    # from the Watch's end: after a month the film is a rewatch, not the rest of a sitting
LEFT_MIN_S = 180                # under three minutes in, there is nothing to carry on from
LEFT_DONE = 0.92                # past this share of the running time only the credits were left (when no scene map says where they start)
LEFT_HOOKS: list = []           # (con, watch_row, dict) -> adds fields to the answer (ai_api: the Recap line)
CREDITS_HOOKS: list = []        # (con, watch_row) -> the second the end credits start, when the film's scene map tells (ai_api)


def credits_at(con, w) -> float:
    """The second of this Watch's film from which only the end credits are left. Leaving after it is a finished film:
    people close the browser before the credits end. The film's scene map says where its last scene ends; without one
    it is 92% of the running time. Never before 85%, whatever a map says."""
    dur = w["duration_s"]
    for h in CREDITS_HOOKS:
        try:
            at = h(con, w)
        except Exception:
            at = None
        if at and 0.85 * dur <= at < dur:
            return float(at)
    return LEFT_DONE * dur


def _norm(t: str) -> str:
    t = re.sub(r"\(\d{4}\)", " ", (t or "").lower())
    return re.sub(r"[^a-z0-9]+", " ", t).strip()


def _replaced(con, w) -> bool:
    """A later Watch of the same film that got past its first minutes takes this one's place: a film has one unfinished
    Watch, the latest, so two halves can never both ask to be carried on. The same film is the same film entry (another
    cut counts), or the same name with a running time that can be this film's (a remake does not count)."""
    key = _norm(w["title"])
    for o in con.execute("select id, title, film_ref, duration_s from watches where viewer_id=? and id<>? and started_ms>=?",
                         (w["viewer_id"], w["id"], w["ended_ms"])).fetchall():
        same = bool(w["film_ref"] and o["film_ref"] == w["film_ref"]) or bool(
            key and key == _norm(o["title"]) and o["duration_s"] and abs(o["duration_s"] - w["duration_s"]) <= max(120, 0.05 * w["duration_s"]))
        if not same:
            continue
        far = con.execute("select max(max(media_s, coalesce(from_s, 0))) from events where watch_id=? and media_s is not null", (o["id"],)).fetchone()[0]
        if (far or 0) >= LEFT_MIN_S:
            return True
    return False


def left_at(con, w) -> Optional[dict]:
    """Where the viewer left this Watch's film, when it may still be carried on: it ended before the film did, nothing
    has been made from its end (REOPEN_VETO: its Introspect begun, a REelVIEW asked for), it is in the Rack, and it is
    not part of a Splice (a Splice is one room on one evening). None for every other Watch."""
    if w["ended_ms"] is None or now_ms() - w["ended_ms"] > CONTINUE_MS or not w["duration_s"]:
        return None
    if "clock_watch_id" in w.keys() and w["clock_watch_id"]:
        return None
    try:
        if con.execute("select 1 from splices where host_watch_id=? union select 1 from splice_members where watch_id=?",
                       (w["id"], w["id"])).fetchone():
            return None
    except sqlite3.OperationalError:               # no Splice tables
        pass
    if con.execute("select 1 from watch_hidden where watch_id=?", (w["id"],)).fetchone():
        return None
    # where the film stood last is where they left; how far it ever got says whether the film was seen through (someone who
    # saw the ending and went back for a scene has finished it)
    pos, far = None, None
    for e in con.execute("select media_s, from_s from events where watch_id=? and media_s is not null order by wall_ms desc, id desc", (w["id"],)):
        if pos is None:
            pos = e["media_s"]
        far = max(far or 0, e["media_s"], e["from_s"] or 0)
    if pos is None or far < LEFT_MIN_S or far >= credits_at(con, w):
        return None
    if _replaced(con, w):
        return None
    if not all(h(con, w) is not False for h in REOPEN_VETO):
        return None
    return {"id": w["id"], "title": w["title"], "left_s": round(pos, 1), "duration_s": w["duration_s"], "ended_ms": w["ended_ms"]}


def find_left(con, viewer_id: int, title: str, film_ref: Optional[str], duration_s: Optional[float]) -> Optional[dict]:
    """The viewer's latest unfinished Watch of this film: the same film entry, or the same name with a running time
    that can be this film's (a remake shares the name, never the length)."""
    key = _norm(title)
    for w in con.execute("select * from watches where viewer_id=? and ended_ms is not null and ended_ms>=? order by ended_ms desc limit 40",
                         (viewer_id, now_ms() - CONTINUE_MS)).fetchall():
        same = bool(film_ref and w["film_ref"] and film_ref == w["film_ref"]) or bool(key and key == _norm(w["title"]))
        if not same:
            continue
        if duration_s and w["duration_s"] and abs(duration_s - w["duration_s"]) > max(120, 0.05 * w["duration_s"]):
            continue
        d = left_at(con, w)
        if d:
            for h in LEFT_HOOKS:
                try:
                    h(con, w, d)
                except Exception:
                    log.exception("left hook failed for watch %s", w["id"])
            return d
    return None


def continue_watch(con, w, at: int):
    """Open an unfinished Watch again for its next sitting. Its end is taken back whoever wrote it (the server after 20
    quiet minutes, or the viewer's Stop), and in its place the film stands still from that moment: the day in between is
    a pause, never film played. Any other Watch left open closes first; the phone taps twice again."""
    for o in con.execute("select * from watches where viewer_id=? and ended_ms is null and id!=?", (w["viewer_id"], w["id"])).fetchall():
        close_watch(con, o, min(at, last_activity(con, o)))
    end = con.execute("select id, media_s, wall_ms from events where watch_id=? and kind='end' order by wall_ms desc, id desc limit 1", (w["id"],)).fetchone()
    con.execute("delete from events where watch_id=? and kind='end'", (w["id"],))
    evs = [dict(e) for e in con.execute(f"select {EVENT_COLS} from events where watch_id=? order by wall_ms, id", (w["id"],))]
    if clock_running(evs):
        stop_ms = min(at - 1, max((end["wall_ms"] if end else w["ended_ms"]), evs[-1]["wall_ms"]))
        pos = end["media_s"] if end and end["media_s"] is not None else media_at(evs, stop_ms)
        con.execute("insert into events(watch_id, kind, media_s, wall_ms, device, source) values(?,?,?,?,?,?)",
                    (w["id"], "pause", pos, stop_ms, "server", "server"))
    con.execute("update watches set ended_ms=null, continued_ms=? where id=?", (now_ms(), w["id"]))
    try:
        con.execute("delete from arms where watch_id=?", (w["id"],))
    except sqlite3.OperationalError:               # no Splice tables
        pass
    log.info("watch %s carried on after %s h", w["id"], round((at - w["ended_ms"]) / 3600_000, 1))
    return con.execute("select * from watches where id=?", (w["id"],)).fetchone()


ASLEEP_GAP_MS = 60_000      # the extension says where the film is every 15 s while it plays: four missed in a row
ASLEEP_LAG_MS = 45_000      # and the film is this far behind where it would be had it played through


def asleep(con, w, device: str, kind: str, pos: Optional[float], t: int) -> list[dict]:
    """The film was playing, then nothing for a minute or more, and now it sits far behind where it would be had it
    played through: the laptop slept (lid closed, no pause ever sent). The film's own clock is the evidence, so the
    gap is written down as a stall from the moment the film must have stopped, and a resume now. Without it the
    sleep would count as film played and every phone reading in it would land on a scene nobody saw.
    Only for the extension's own clock: other sources send no 15 s heartbeat."""
    if pos is None or kind in ("start", "end"):
        return []
    run, anchor, rate = False, None, 1.0
    for e in con.execute("select kind, media_s, wall_ms, rate, device, source from events where watch_id=? and wall_ms<=? order by wall_ms, id", (w["id"], t)):
        if e["rate"]:
            rate = e["rate"]
        if e["kind"] in RUNNING:
            run = True
        elif e["kind"] in STOPPED:
            run = False
        if e["media_s"] is not None:
            anchor = e
    if not run or anchor is None or anchor["device"] != device or anchor["source"] != "extension" or t - anchor["wall_ms"] < ASLEEP_GAP_MS:
        return []
    played_ms = (pos - anchor["media_s"]) / rate * 1000
    if played_ms < -1000 or (t - anchor["wall_ms"]) - played_ms < ASLEEP_LAG_MS:
        return []
    stop = min(t - 1, anchor["wall_ms"] + max(1, int(played_ms)))
    out = [{"kind": "stall", "media_s": pos, "wall_ms": stop, "source": "server"}]
    if kind not in RUNNING and kind not in STOPPED:        # a sync or a seek: the film is running again as of now
        out.append({"kind": "resume", "media_s": pos, "wall_ms": t, "source": "server"})
    for x in out:
        con.execute("insert into events(watch_id, kind, media_s, wall_ms, device, source) values(?,?,?,?,?,?)",
                    (w["id"], x["kind"], x["media_s"], x["wall_ms"], "server", "server"))
    return out


def own_watch(con, watch_id: int, viewer_id: int):
    w = con.execute("select * from watches where id=? and viewer_id=?", (watch_id, viewer_id)).fetchone()
    if not w:
        raise HTTPException(404, "No such Watch.")
    return w


@app.post("/api/watches/left")
def watch_left(b: WatchLeft, me: Me = Depends(scoped("watch.start"))):
    """Asked by the extension when a film starts playing: did this viewer leave a Watch of it unfinished? Answers where
    they left it (and a Recap line when the film has a scene map), or nothing."""
    with db() as con:
        sweep(con, me.viewer_id)       # a browser that was killed mid-film never said goodbye: its Watch closes here
        return {"left": find_left(con, me.viewer_id, b.title, b.film_ref, b.duration_s)}


@app.post("/api/watches/{watch_id}/events")
def add_event(watch_id: int, b: WatchEvent, me: Me = Depends(scoped("watch.events"))):
    t = b.wall_ms if b.wall_ms is not None else now_ms()
    with db() as con:
        w = own_watch(con, watch_id, me.viewer_id)
        if b.kind in ("seek", "sync") and b.media_s is None:
            raise HTTPException(422, "A seek or sync needs media_s.")
        if b.seq is not None and con.execute("select 1 from events where watch_id=? and device=? and seq=?", (watch_id, me.device, b.seq)).fetchone():
            return {"ok": True, "duplicate": True}      # a retry: never a reason to open a Watch again
        reopened = False
        if w["ended_ms"] is not None:
            # the server closed it for silence and the film carries on (the laptop woke up, or came back online)
            if b.kind == "end" or not can_reopen(con, w):
                raise HTTPException(409, "This Watch has ended.")
            w, reopened = reopen_watch(con, w), True
        off, rtt = _clock(b.clock)
        gap = asleep(con, w, me.device, b.kind, b.from_s if b.kind == "seek" and b.from_s is not None else b.media_s, t) \
            if b.source == "extension" else []
        cur = con.execute(f"insert or ignore into events(watch_id, {EVENT_COLS}, seq, v, offset_ms, rtt_ms) values(?,?,?,?,?,?,?,?,?,?,?,?,?)",
                          (watch_id, b.kind, b.media_s, t, me.device, b.from_s, b.rate, b.source, b.confidence, b.seq, b.v, off, rtt))
        if cur.rowcount == 0:
            return {"ok": True, "duplicate": True}
        for x in gap:
            for h in EVENT_HOOKS:
                h(con, watch_id, {"kind": x["kind"], "media_s": x["media_s"], "wall_ms": x["wall_ms"], "from_s": None, "rate": None,
                                  "source": "server", "confidence": None})
        if b.kind == "end":
            con.execute("update watches set ended_ms=? where id=?", (t, watch_id))
        for h in EVENT_HOOKS:
            h(con, watch_id, {"kind": b.kind, "media_s": b.media_s, "wall_ms": t, "from_s": b.from_s, "rate": b.rate,
                              "source": b.source, "confidence": b.confidence})
        return {"ok": True, "reopened": True} if reopened else {"ok": True}


def ended_by(con, w) -> Optional[str]:
    """Who ended a Watch: "viewer" (Stop on the laptop, the hold on the phone, the film's own last frame) or "server"
    (closed for silence, replaced, a Splice the host ended). None while it is open. A device that still follows the
    Watch reads this on its ping: after a viewer's end the film is not asked about again (EXT-21)."""
    if w["ended_ms"] is None:
        return None
    end = con.execute("select device, source from events where watch_id=? and kind='end' order by wall_ms desc, id desc limit 1", (w["id"],)).fetchone()
    return "viewer" if end and end["device"] != "server" and end["source"] != "server" else "server"


@app.post("/api/watches/{watch_id}/end")
def end_watch(watch_id: int, me: Me = Depends(scoped("watch.end"))):
    """The viewer ends their Watch from a device that does not carry the film clock: the hold on the phone's recording
    screen (BE-22). The same end the laptop's Stop writes, at the film second the clock vouches for, so the extension
    hears it on its next film event or ping and takes its mark off. It ends only the caller's own Watch: a Splice
    friend's hold leaves the host's film and the other friends running; the host's ends it for everyone, as Stop on
    the host's laptop does. Asking again for a Watch already over is answered, never an error (a retry on bad signal)."""
    t = now_ms()
    with db() as con:
        w = own_watch(con, watch_id, me.viewer_id)
        if w["ended_ms"] is not None:
            return {"ok": True, "already": True, "ended_ms": w["ended_ms"]}
        evs = [dict(e) for e in con.execute(f"select {EVENT_COLS} from events where watch_id=? and wall_ms<=? order by wall_ms, id", (watch_id, t))]
        pos = media_at(evs, t) if evs else None
        if pos is None:                       # paused, or never started: the film sits where it last was
            pos = next((e["media_s"] for e in reversed(evs) if e.get("media_s") is not None), None)
        con.execute("insert into events(watch_id, kind, media_s, wall_ms, device, source) values(?,?,?,?,?,?)",
                    (watch_id, "end", pos, t, me.device, "manual"))
        con.execute("update watches set ended_ms=? where id=?", (t, watch_id))
        for h in EVENT_HOOKS:
            h(con, watch_id, {"kind": "end", "media_s": pos, "wall_ms": t, "from_s": None, "rate": None,
                              "source": "manual", "confidence": None})
        return {"ok": True, "ended_ms": t}


@app.post("/api/watches/{watch_id}/reactions")
def add_reactions(watch_id: int, b: Reactions, me: Me = Depends(scoped("reactions"))):
    """Reaction moments found ON the device (a laugh or gasp in the room, a burst of movement, a pulse
    rise). Only the moment, kind and strength arrive here: the server has no way to receive audio."""
    with db() as con:
        own_watch(con, watch_id, me.viewer_id)
        con.executemany("insert into reactions(watch_id, kind, source, wall_ms, length_ms, strength, device) values(?,?,?,?,?,?,?)",
                        [(watch_id, r.kind, r.source, r.wall_ms, r.length_ms, r.strength, me.device) for r in b.items])
        return {"ok": True, "added": len(b.items)}


@app.get("/api/watches")
def list_watches(me: Me = Depends(scoped("watch.read"))):
    with db() as con:
        return [watch_json(con, w) for w in con.execute(
            "select * from watches where viewer_id=? order by started_ms desc", (me.viewer_id,))]


@app.get("/api/watches/current")
def get_current(me: Me = Depends(scoped("watch.current"))):
    with db() as con:
        return {"current_watch": current_watch(con, me.viewer_id)}


@app.get("/api/watches/{watch_id}")
def get_watch(watch_id: int, me: Me = Depends(scoped("watch.read"))):
    with db() as con:
        return watch_json(con, own_watch(con, watch_id, me.viewer_id), full=True)


# ---------- phone recording ----------

@app.post("/api/recordings")
async def upload_chunk(
    file: UploadFile = File(...),
    take: str = Form(..., min_length=6, max_length=40),
    idx: int = Form(..., ge=0),
    start_ms: int = Form(...),
    end_ms: int = Form(...),
    rows: int = Form(..., ge=0),
    watch_id: Optional[int] = Form(default=None),
    # The phone app also relays other body sources it records: a Bluetooth heart-rate sensor or the
    # Wear OS app ("watch"), and earbud head movement ("earbuds"). Default: the signed-in device.
    source: Optional[Literal["phone", "watch", "earbuds"]] = Form(default=None),
    # v1 uploaders send seq (per device, per stream) and their clock; v0 uploaders send neither
    seq: Optional[int] = Form(default=None, ge=1),
    v: int = Form(default=0, ge=0, le=1),
    clock_offset_ms: Optional[int] = Form(default=None),
    clock_rtt_ms: Optional[int] = Form(default=None, ge=0),
    me: Me = Depends(scoped("recordings")),
):
    if not re.fullmatch(r"[A-Za-z0-9_-]+", take):
        raise HTTPException(422, "Bad take id.")
    body = await file.read(8 * 1024 * 1024 + 1)          # never read more than the cap
    if len(body) > 8 * 1024 * 1024:
        raise HTTPException(413, "Chunk too large.")
    # Sensor numbers only. Audio never leaves the phone, so anything that is not a CSV of readings is refused.
    if not body.startswith(b"epoch_ms,"):
        raise HTTPException(415, "Only sensor readings (CSV starting with epoch_ms) are accepted.")
    with db() as con:
        if watch_id is not None and not con.execute("select 1 from watches where id=? and viewer_id=?", (watch_id, me.viewer_id)).fetchone():
            # an unknown Watch (database reset, another account): never refuse the readings, place them by time
            log.warning("chunk for unknown watch %s from viewer %s: attaching by time", watch_id, me.viewer_id)
            watch_id = None
        if watch_id is None:
            # attach to whichever Watch was open when this chunk was recorded
            w = con.execute("select id from watches where viewer_id=? and started_ms<=? and (ended_ms is null or ended_ms>=?) "
                            "order by started_ms desc limit 1", (me.viewer_id, end_ms, start_ms)).fetchone()
            watch_id = w["id"] if w else None
        stream, digest = source or me.device, hashlib.sha256(body).hexdigest()
        # Retries never count twice. v1: (watch, device, stream, seq). v0: the same take and chunk index,
        # or the same bytes already stored for this viewer.
        if seq is not None:
            hit = con.execute("select sha256 from chunks where viewer_id=? and device=? and stream=? and seq=?",
                              (me.viewer_id, me.device, stream, seq)).fetchone()
            dup = hit and hit["sha256"] == digest
            if hit and not dup:
                # Same seq, different bytes: a reinstalled app, a second phone or restored prefs reused the
                # counter. That is a collision, not a resend: keep the chunk (seq cleared), never drop it.
                log.warning("chunk seq collision viewer=%s device=%s stream=%s seq=%s take=%s idx=%s",
                            me.viewer_id, me.device, stream, seq, take, idx)
                seq = None
            if not dup:
                dup = con.execute("select 1 from chunks where viewer_id=? and sha256=?", (me.viewer_id, digest)).fetchone()
        else:
            dup = con.execute("select 1 from chunks where (take=? and idx=? and sha256=?) or (viewer_id=? and sha256=?)",
                              (take, idx, digest, me.viewer_id, digest)).fetchone()
        if dup:
            return {"ok": True, "watch_id": watch_id, "duplicate": True}
        other = con.execute("select viewer_id from chunks where take=? and idx=?", (take, idx)).fetchone()
        if other and other["viewer_id"] != me.viewer_id:
            take = f"v{me.viewer_id}-{take}"[:60]          # take ids are global: never overwrite another viewer's row
        folder = REC_DIR / str(me.viewer_id) / take
        folder.mkdir(parents=True, exist_ok=True)
        path = folder / f"{idx:05d}.csv"
        path.write_bytes(body)
        con.execute("insert or replace into chunks(viewer_id, watch_id, device, take, idx, start_ms, end_ms, rows, path, "
                    "stream, seq, v, sha256, offset_ms, rtt_ms) values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    (me.viewer_id, watch_id, me.device, take, idx, start_ms, end_ms, rows, str(path.relative_to(DATA)),
                     stream, seq, v, digest, clock_offset_ms, clock_rtt_ms))
        if watch_id is not None:
            recording_progress(con, me.viewer_id, watch_id)
    return {"ok": True, "watch_id": watch_id}


# ---------- outbox: what the app tells clients (agents insert rows, this server delivers them) ----------
# Event ids are a per-profile sequence, so a client resumes from the last id it saw.
# Payload: {type, v, watch_id, slot, version, at} plus optional data.

OUTBOX_TYPES = {"recording.progress", "cassette.ready", "view.updated"}


def publish(con, viewer_id: int, type: str, watch_id: Optional[int] = None, slot: Optional[str] = None,
            version: Optional[str] = None, data: Optional[dict] = None, v: int = 1) -> int:
    """Insert one outbox row inside the caller's own transaction. Agent graphs call this as part of
    their publish step, so the row exists only if their write committed."""
    if type not in OUTBOX_TYPES:
        raise ValueError("Unknown outbox type: " + type)
    n = con.execute("select coalesce(max(pseq), 0) + 1 from outbox where viewer_id=?", (viewer_id,)).fetchone()[0]
    con.execute("insert into outbox(viewer_id, pseq, type, v, watch_id, slot, version, at, data) values(?,?,?,?,?,?,?,?,?)",
                (viewer_id, n, type, v, watch_id, slot, version, now_ms(), json.dumps(data) if data is not None else None))
    return n


PROGRESS_EVERY_MS = 5000


def recording_progress(con, viewer_id: int, watch_id: int) -> None:
    """recording.progress for a Watch, at most once every 5 s: per device and stream, the chunks
    received, when it was last heard from and the gaps so far (holes between chunks over 2 s)."""
    last = con.execute("select at from outbox where viewer_id=? and type='recording.progress' and watch_id=? order by pseq desc limit 1",
                       (viewer_id, watch_id)).fetchone()
    if last and now_ms() - last["at"] < PROGRESS_EVERY_MS:
        return
    per = {}
    for c in con.execute("select coalesce(stream, device) as s, start_ms, end_ms from chunks where watch_id=? order by s, start_ms", (watch_id,)):
        d = per.setdefault(c["s"], {"chunks": 0, "last_seen_ms": 0, "gaps": [], "_end": None})
        if d["_end"] is not None and c["start_ms"] - d["_end"] > 2000:
            d["gaps"].append({"from_ms": d["_end"], "to_ms": c["start_ms"]})
        d["chunks"] += 1
        d["_end"] = max(d["_end"] or 0, c["end_ms"])
        d["last_seen_ms"] = max(d["last_seen_ms"], c["end_ms"])
    for d in per.values():
        d.pop("_end")
    publish(con, viewer_id, "recording.progress", watch_id=watch_id, data={"streams": per})


def outbox_json(r) -> dict:
    o = {"id": r["pseq"], "type": r["type"], "v": r["v"], "watch_id": r["watch_id"], "slot": r["slot"],
         "version": r["version"], "at": r["at"]}
    if r["data"]:
        o["data"] = json.loads(r["data"])
    return o


@app.get("/v1/events")
def outbox_events(after: int = 0, limit: int = 100, me: Me = Depends(scoped("outbox"))):
    """Everything published for this profile after the cursor, oldest first. Poll with the returned cursor."""
    limit = max(1, min(limit, 500))
    with db() as con:
        rows = con.execute("select * from outbox where viewer_id=? and pseq>? order by pseq limit ?",
                           (me.viewer_id, after, limit)).fetchall()
    ev = [outbox_json(r) for r in rows]
    return {"events": ev, "cursor": ev[-1]["id"] if ev else after}


def _clock(c: Optional[dict]):
    if not isinstance(c, dict):
        return None, None
    def num(x, lo, hi):
        return int(x) if isinstance(x, (int, float)) and lo <= x <= hi else None
    return num(c.get("offset_ms"), -7 * 86400_000, 7 * 86400_000), num(c.get("rtt_ms"), 0, 60_000)


# ---------- Review Cassette (shared data format for the analysis engine) ----------

@app.get("/api/watches/{watch_id}/cassette")
def cassette(watch_id: int, me: Me = Depends(scoped("cassette"))):
    """Everything recorded for one Watch, in one JSON. Playback (the Retrospect) is filled in later by the engine."""
    with db() as con:
        w = own_watch(con, watch_id, me.viewer_id)
        full = watch_json(con, w, full=True)
        v = con.execute("select watcher_name from viewers where id=?", (me.viewer_id,)).fetchone()
        files = [{"device": c["stream"] or c["device"], "uploader": c["device"], "take": c["take"], "idx": c["idx"], "start_ms": c["start_ms"],
                  "end_ms": c["end_ms"], "rows": c["rows"], "path": c["path"],
                  "seq": c["seq"], "v": c["v"], "offset_ms": c["offset_ms"], "rtt_ms": c["rtt_ms"]}
                 for c in con.execute("select * from chunks where watch_id=? order by take, idx", (watch_id,))]
        reacts = [clean(dict(r)) for r in con.execute(
            "select kind, source, wall_ms, length_ms, strength, device from reactions where watch_id=? order by wall_ms", (watch_id,))]
    for r in reacts:
        r["media_s"] = media_at(full["events"], r["wall_ms"])   # None = it happened during a pause
    syncs = [e for e in full["events"] if e["kind"] in ("sync", "seek", "start")]
    out = {
        "format": "scenapse.cassette/0.2",
        "watch": {"id": w["id"], "viewer": v["watcher_name"], "mode": w["mode"], "screen": w["screen"],
                  "film": {"title": w["title"], "ref": w["film_ref"], "identified_by": w["identified_by"],
                           "service": w["service"], "url": w["url"], "duration_s": w["duration_s"]},
                  "started_ms": w["started_ms"], "ended_ms": w["ended_ms"]},
        "record": {
            "film_clock": full["events"],          # extension in a browser; subtitle/fingerprint matches on TV or in a theatre
            "clock_quality": {"anchors": len(syncs),
                              "by_source": {s: sum(1 for e in full["events"] if e.get("source") == s) for s in CLOCK_SOURCES
                                            if any(e.get("source") == s for e in full["events"])}},
            "played": full["summary"],             # spans, pauses, buffering, skips on the wall clock
            "unspoken": {"phone": [f for f in files if f["device"] == "phone"],
                         "watch": [f for f in files if f["device"] == "watch"],
                         "earbuds": [f for f in files if f["device"] == "earbuds"],
                         "reactions": reacts},     # moments only, already placed on the film
            "spoken": None,                        # Introspect answers, later
            # How the Watch went around the film (extension): tab switches, volume, fullscreen, leaving and
            # coming back, breaks, plus the pre-film trivia and questions answered while the film info loaded.
            "context": extension_api.context_for(watch_id, full["events"]),
        },
        "playback": None,                          # the Retrospect, written by the engine
    }
    with db() as con:
        for h in CASSETTE_HOOKS:                   # e.g. the Splice and its SpliceCast answers
            h(con, w, out)
    return out


# ---------- pages ----------

RECORD_PAGE = HERE / "pages" / "record.html"
LIVE_JS = HERE / "pages" / "live.js"


def landing_file() -> Optional[Path]:
    for name in ("index.html", "scenapse-landing.html"):
        p = LANDING_DIR / name
        if p.exists():
            return p
    return None

# The landing page is owned by the design thread and changes often, so the live hooks are added
# here, at serve time, instead of being edited into the file. Each hook names an exact line of the
# ticket counter script; if the page changes and a line is missing, the page is served as is
# (still working, in its simulated mode) and the missing hook is logged.
LIVE_HOOKS = [
    ('var ROOM="room.html",NEWKEY="scenapse-welcome";',
     'var ROOM="room.html",NEWKEY="scenapse-welcome";\n  var LV=window.scenapseLive||null;if(LV)setTimeout(LV.ready,0);'),
    ('$("inErr").textContent="";enter(false,w.value.trim())});',
     '$("inErr").textContent="";if(LV){LV.signin(w.value.trim(),p.value).then(function(){enter(false,w.value.trim())},function(er){$("inErr").textContent=er.message})}else enter(false,w.value.trim())});'),
    ('  $("upF").addEventListener("submit",function(e){e.preventDefault();if(valid())go(1)});',
     # made(): the account is made once per ViewerName typed into this counter. A web token already in the tab (someone
     # signed in here earlier) must not stand in for the new person, so the test is the name this counter made, not the token.
     # fresh(): a new account starts with untouched gadget rows, never the last person's stamps.
     '  var rows0={},madeWho="";["phone","ext","watch"].forEach(function(k){var r=tk.querySelector(\'.dev-r[data-dev="\'+k+\'"]\');if(r)rows0[k]=r.innerHTML});\n'
     '  function fresh(){timers.forEach(clearTimeout);timers=[];["phone","ext","watch"].forEach(function(k){dev[k]=0;var r=row(k);if(r&&rows0[k]!=null){r.innerHTML=rows0[k];r.classList.remove("ready","skip")}});$("pvStamp").classList.remove("in");var q=$("qrx");if(q)q.classList.remove("on");paint()}\n'
     # One request at a time (a double tap on Continue sends one sign-up). A ViewerName edited after the account was
     # made (Back, edit, Continue) corrects that account instead of leaving the ticket and the server disagreeing.
     '  var mk=null;function made(){var w=$("upWho").value.trim();if(!LV||madeWho===w)return Promise.resolve();if(mk)return mk;var first=!madeWho;mk=(first?LV.signup({name:$("upName").value.trim(),watcher_name:w,email:$("upMail").value.trim(),password:$("upPw").value}):LV.rename(w)).then(function(d){mk=null;madeWho=w;if(first)fresh();return d},function(er){mk=null;$("upErr").textContent=er.message;throw er});return mk}\n'
     '  function toTaste(){if(valid())made().then(function(){go(1)},function(){})}\n'
     '  function saveTaste(){if(LV)LV.taste({genres:picked("gGen"),where:picked("gOn"),gadgets:picked("gGad")})}\n'
     '  $("upF").addEventListener("submit",function(e){e.preventDefault();toTaste()});'),
    ('$("ctrNext").onclick=function(){if(step===0){if(valid())go(1)}else if(step===1){if(',
     '$("ctrNext").onclick=function(){if(step===0){toTaste()}else if(step===1){saveTaste();if('),
    ('$("ctrSkip").onclick=function(){if(step===1){if(',
     '$("ctrSkip").onclick=function(){if(step===1){saveTaste();if('),
    ('act(k,w);', 'act(k,w);if(LV){LV.get(k,row(k));return}'),
    ('  function skip(k){dev[k]=3;',
     '  window.scenapseCheckIn=function(k,label){if(dev[k]===2)return;dev[k]=2;var r=row(k);r.classList.remove("skip");r.classList.add("ready");var lh=r.querySelector(".live-hint");if(lh)lh.remove();var s=el("span","stamp in","Ready to WIRE");act(k,s);if(label)r.querySelector("small").textContent="Checked in from "+label+".";paint();foot();if(ready())$("pvStamp").classList.add("in")};\n'
     '  window.scenapseSkip=function(k){skip(k)};\n'
     '  function skip(k){dev[k]=3;if(LV)LV.skip(k);'),
]


def live_patch(html: str) -> str:
    missing = [a[:60] for a, _ in LIVE_HOOKS if html.count(a) != 1]
    if missing:
        print("Scenapse: landing page changed, live check-in is off. Missing:", missing)
        return html
    for a, b in LIVE_HOOKS:
        html = html.replace(a, b)
    return html.replace("</body>", '<script src="/live.js"></script></body>', 1) if "</body>" in html \
        else html + '<script src="/live.js"></script>'


@app.get("/", response_class=HTMLResponse)
def landing():
    p = landing_file()
    if not p:
        return HTMLResponse(f"<p>Scenapse backend is running. Landing page not found in {LANDING_DIR}.</p>")
    html = live_patch(p.read_text(encoding="utf-8"))
    return HTMLResponse(html, headers={"Cache-Control": "no-store"})


@app.get("/live.js")
def live_js():
    return FileResponse(LIVE_JS, media_type="text/javascript", headers={"Cache-Control": "no-store"})


@app.get("/record", response_class=HTMLResponse)
def record_page():
    return FileResponse(RECORD_PAGE, media_type="text/html", headers={"Cache-Control": "no-store"})


_EXT_ZIP: dict = {}       # the built zip, kept until a file in the folder changes


@app.get("/download/extension.zip")
def extension_zip():
    import io
    import zipfile
    if not EXT_DIR.exists():
        raise HTTPException(404, "Extension folder not found.")
    stamp = max((f.stat().st_mtime_ns for f in EXT_DIR.rglob("*") if f.is_file()), default=0)
    if _EXT_ZIP.get("stamp") == stamp:
        return Response(_EXT_ZIP["bytes"], media_type="application/zip",
                        headers={"Content-Disposition": 'attachment; filename="scenapse-extension.zip"'})
    # only what the extension ships: no leftovers, notes, keys or editor files that sit in the folder
    top = {"manifest.json", "background.js", "sites.js", "README.md"}
    dirs = {"content": {".js"}, "popup": {".html", ".css", ".js"}, "leader": {".webm"}, "icons": {".png"},
            "fonts": {".woff2", ".ttf"}, "brand": {".png", ".svg", ".jpg", ".webp"}}
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for f in sorted(EXT_DIR.rglob("*")):
            rel = f.relative_to(EXT_DIR)
            if not f.is_file() or f.is_symlink() or any(x.startswith(".") for x in rel.parts) or f.name.endswith(".src.html"):
                continue
            ok = (len(rel.parts) == 1 and rel.name in top) or \
                 (len(rel.parts) >= 2 and rel.parts[0] in dirs and f.suffix.lower() in dirs[rel.parts[0]])
            if ok:
                z.write(f, Path("scenapse-extension") / rel)
    _EXT_ZIP.update(stamp=stamp, bytes=buf.getvalue())
    return Response(buf.getvalue(), media_type="application/zip",
                        headers={"Content-Disposition": 'attachment; filename="scenapse-extension.zip"'})


_QR: dict = {}            # text -> picture: the same code asked for again costs nothing


@app.get("/api/qr.svg")
def qr_svg(d: str, request: Request):
    """QR code so the phone can open the recorder by pointing its camera at the laptop."""
    import qrcode
    import qrcode.image.svg
    if len(d) > 500:
        raise HTTPException(422, "Too long.")
    svg = _QR.get(d)
    if svg is None:
        limit(f"ip:{client_ip(request)}:qr", 60, 60)       # new pictures only; a page showing one code again is free
        svg = qrcode.make(d, image_factory=qrcode.image.svg.SvgPathFillImage, box_size=10, border=1).to_string()
        if len(_QR) > 500:
            _QR.clear()
        _QR[d] = svg
    return Response(svg, media_type="image/svg+xml", headers={"Cache-Control": "private, max-age=3600"})


@app.get("/robots.txt")
def robots():
    """Search engines may list the public pages; nothing behind a sign-in, a code or a token is for them."""
    return Response("User-agent: *\nDisallow: /api/\nDisallow: /v1/\nDisallow: /ops\nDisallow: /account\nDisallow: /reset\n"
                    "Disallow: /verify\nDisallow: /email-change\nDisallow: /open\nDisallow: /join/\nDisallow: /connect\n"
                    "Disallow: /record\nDisallow: /tests\n", media_type="text/plain")


@app.exception_handler(HTTPException)
async def http_error(_, exc: HTTPException):
    return JSONResponse({"error": exc.detail}, status_code=exc.status_code)


# Extension routes (sign-in handoff, Rack previews, film finder, viewing signals). Must come before the
# catch-all static mount below.
import extension_api  # noqa: E402
extension_api.register(app)
# Splice Watches, arming (the double tap) and SpliceCast (added Dec 7 2026, "Map the missing Watch and Splice flows").
import splice_api  # noqa: E402
splice_api.register(app)
# Download pages (/get, /get/extension, /get/android, /get/ios) and APK files served from this site.
import get_api  # noqa: E402
get_api.register(app)
# AI: REelVIEW, Introspect, Booth, Room line, Splice lines (ai_api.py; the agents run in a separate worker process).
import ai_api  # noqa: E402
ai_api.register(app)
# Safeguards: problem reports from devices, crash capture, deep health, disk guard (guard_api.py).
import guard_api  # noqa: E402
guard_api.register(app)
# AI ops view: cost per day, withheld lines, latency, second-reader flags, prompt and model versions (ai_ops.py, ops token).
import ai_ops  # noqa: E402
ai_ops.register(app)

# Consent, legal pages, delete and download my data, password reset, feedback, numbers (account_api.py).
import account_api  # noqa: E402
account_api.register(app)
# The viewer's own profile: photo, name and ViewerName, email change, sign-ins, the extension link by email,
# and the website opened signed in from the app (profile_api.py, Dec 8 2026).
import profile_api  # noqa: E402
profile_api.register(app)
# The films a viewer brings from Letterboxd, IMDb or Netflix: the files are read on their own device and only the
# film lines are kept here (history_api.py, Dec 9 2026).
import history_api  # noqa: E402
history_api.register(app)
# The bin on a cassette: one Watch erased for good, website only (delete_api.py, Dec 11 2026).
import delete_api  # noqa: E402
delete_api.register(app)
# The ticket's facts corrected by the viewer: when, where, who was there (details_api.py, Dec 24 2026).
import details_api  # noqa: E402
details_api.register(app)
# Poster art for cassette colours: fetched once from TMDB, served from here (poster_api.py, Dec 12 2026).
import poster_api  # noqa: E402
poster_api.register(app)
# One version line for every surface: GET /api/version (version_api.py, docs/VERSIONS.md, Dec 13 2026).
import version_api  # noqa: E402
version_api.register(app)
# I want to watch: film search with the places a film plays, booked Watches, seats, reminders, calendar
# (plan_api.py, Dec 19 2026).
import plan_api  # noqa: E402
plan_api.register(app)

# One route for WIRE up: the press on a cassette, read by the page, the phone and the extension (start_api.py, Dec 22 2026).
import start_api  # noqa: E402
start_api.register(app)

# Notifications: one switch per kind, reminder times, "your Introspect is waiting" (notify_api.py, Dec 19 2026).
import notify_api  # noqa: E402
notify_api.register(app)

# The streaming list follows the account: sites switched on or added in the extension (sites_api.py, Dec 30 2026).
import sites_api  # noqa: E402
sites_api.register(app)

# Seats by code (one QR and link per booked Splice) and the notification hub (invite_api.py, Dec 22 2026).
import invite_api  # noqa: E402
invite_api.register(app)

# Push: a closed phone app hears that something is waiting; the wake itself carries nothing (push_api.py, Dec 31 2026).
import push_api  # noqa: E402
push_api.register(app)

# Suggest my next, by CritAIque: three films the Rack can back up, trending until it can (suggest_api.py, Dec 20 2026).
import suggest_api  # noqa: E402
suggest_api.register(app)

# The Watchlist: films waiting for a time, and where a booked Watch goes when its time passes (watchlist_api.py, Dec 31 2026).
import watchlist_api  # noqa: E402
watchlist_api.register(app)

# Clean page addresses (Dec 9 2026): /room, /house, /cassette and /tests serve the page files, and the old
# .html addresses forward to them. The query is kept here; the browser keeps the #part by itself. The links
# inside the pages still say room.html and so on, because the phone apps open the same files from their own
# bundle, where only the file names exist.
CLEAN_PAGES = ("room", "house", "cassette", "tests")


def _clean_page(name: str):
    def page():
        p = LANDING_DIR / (name + ".html")
        if not p.is_file():
            raise HTTPException(404, "not found")
        return FileResponse(p, media_type="text/html")
    return page


def _old_page(target: str):
    def old(request: Request):
        q = request.url.query
        return RedirectResponse(target + ("?" + q if q else ""), status_code=301)
    return old


for _n in CLEAN_PAGES:
    app.add_api_route("/" + _n, _clean_page(_n), methods=["GET", "HEAD"], name="page_" + _n)
    app.add_api_route("/" + _n + ".html", _old_page("/" + _n), methods=["GET", "HEAD"], name="old_" + _n)
app.add_api_route("/index.html", _old_page("/"), methods=["GET", "HEAD"], name="old_index")
# /signin and /signup are the landing with the ticket or the counter already open (the page reads the address).
for _n in ("signin", "signup"):
    app.add_api_route("/" + _n, landing, methods=["GET", "HEAD"], response_class=HTMLResponse, name="page_" + _n)

# Everything else in the landing folder (room.html, posters, sound) is served as is.
if LANDING_DIR.exists():
    app.mount("/", StaticFiles(directory=LANDING_DIR), name="landing")
