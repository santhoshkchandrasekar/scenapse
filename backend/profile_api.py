"""Scenapse: the viewer's own profile (Dec 8 2026). One module, registered after account_api (it sends mail with it).

  Profile        GET  /api/me/profile             {avatar, email, email_verified, viewer_name_next_ms, sign_ins[]}
                 POST /api/me/profile             {name?, viewer_name?}  The ViewerName can change freely while the
                                                  ticket is new (30 minutes), then once every 30 days: friends know
                                                  a viewer by it in Splices.
  Photo          POST /api/me/avatar              {image: "data:image/webp;base64,..."}  JPEG, PNG or WebP, 400 KB at
                                                  most (the app and the site send a 320 px square they cropped)
                 DELETE /api/me/avatar
                 GET  /avatar/{key}               the picture: public, unguessable, cached for good (a new key on
                                                  every change, so a cached old one is never shown again)
  Email          POST /api/me/email               {email, password}  a link goes to the new address, valid one day
                 POST /api/email/change           {token}  from the page /email-change#token=...  The old address is
                                                  told when the change is made.
  Sign-ins       POST /api/me/signins/signout     {id}  ends one sign-in (and any website sign-in made from it)
  Extension      POST /api/me/send-extension      emails the viewer the extension link, 3 an hour
  Web from app   POST /api/me/web-link            {url}  a one-time link, 5 minutes, that opens the website signed in
                 POST /api/web/claim              {code} -> {token}  from the page /open#c=...

Every route under /api/me is website-only (scope "me"): the phone app reaches it through its website sign-in.
Account deletion and the data download cover these tables on their own (they have a viewer_id column); the picture
sits in a column named payload, so the download lists it without the bytes.
"""
from __future__ import annotations

import base64
import binascii
import re
import secrets
from pathlib import Path
from typing import Optional

from fastapi import Depends, HTTPException, Request
from fastapi.responses import HTMLResponse, Response
from pydantic import BaseModel, Field

import account_api
import app as core

HERE = Path(__file__).resolve().parent
PAGES = HERE / "pages"
SETUP_MS = 30 * 60_000                  # a new ticket: the ViewerName can still change freely (as in app.py)
RENAME_EVERY_MS = 30 * 86400_000        # after that, once a month
EMAIL_LINK_MS = 86400_000
WEB_LINK_MS = 5 * 60_000
AVATAR_MAX = 400 * 1024
KEY_RE = re.compile(r"^[A-Za-z0-9_-]{16,40}$")
ID_RE = re.compile(r"^[0-9a-f]{12}$")
KIND = {"phone": "Phone app", "ext": "Browser extension", "watch": "Smartwatch", "web": "Website"}

SCHEMA = """
create table if not exists avatars(
  viewer_id integer primary key,
  key text not null unique,
  mime text not null,
  payload blob not null,
  updated_ms integer not null
);
create table if not exists email_changes(
  token_hash text primary key,
  viewer_id integer not null,
  email text not null,
  created_ms integer not null,
  used_ms integer
);
create table if not exists web_links(
  token_hash text primary key,
  viewer_id integer not null,
  created_ms integer not null,
  used_ms integer
);
"""


class ProfileEdit(BaseModel):
    name: Optional[str] = Field(default=None, max_length=80)
    viewer_name: Optional[str] = Field(default=None, max_length=40)


class Avatar(BaseModel):
    image: str = Field(min_length=20, max_length=600_000)      # a data: URL, base64


class EmailChange(BaseModel):
    email: str = Field(min_length=3, max_length=200)
    password: str = Field(min_length=1, max_length=200)


class Token(BaseModel):
    token: str = Field(min_length=10, max_length=200)


class Code(BaseModel):
    code: str = Field(min_length=10, max_length=200)


class SignInId(BaseModel):
    id: str = Field(min_length=12, max_length=12)


def sniff(data: bytes) -> Optional[str]:
    """The picture's real type from its first bytes. Only these three are kept; the type the client named is ignored."""
    if data[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


def avatar_path(con, viewer_id: int) -> Optional[str]:
    r = con.execute("select key from avatars where viewer_id=?", (viewer_id,)).fetchone()
    return "/avatar/" + r["key"] if r else None


def next_rename_ms(row) -> int:
    """0: the ViewerName can change now. Otherwise the moment (ms) it can change again."""
    t = core.now_ms()
    if t - row["created_ms"] <= SETUP_MS:
        return 0
    last = row["viewer_name_ms"] if "viewer_name_ms" in row.keys() else None
    if last and t - last < RENAME_EVERY_MS:
        return last + RENAME_EVERY_MS
    return 0


def alive(r) -> bool:
    t = core.now_ms()
    if r["expires_ms"] is not None and t > r["expires_ms"]:
        return False
    return t - r["last_seen_ms"] <= core.TOKEN_IDLE_MS.get(r["device"], core.TOKEN_IDLE_MS["web"])


def sign_ins(con, me: core.Me) -> list:
    """Every sign-in still in use, newest first. Website sign-ins the phone app made for its own pages are part of the
    phone's sign-in, so they are not listed on their own. The id is the first 12 characters of the stored hash: enough
    to name one, never enough to use it."""
    cur = con.execute("select parent_hash from tokens where token_hash=?", (me.token_hash,)).fetchone()
    mine = {me.token_hash, cur["parent_hash"] if cur else None}
    out = []
    for r in con.execute("select token_hash, device, label, created_ms, last_seen_ms, expires_ms from tokens "
                         "where viewer_id=? and parent_hash is null order by last_seen_ms desc", (me.viewer_id,)):
        if not alive(r):
            continue
        out.append({"id": r["token_hash"][:12], "kind": r["device"], "kind_name": KIND.get(r["device"], r["device"]),
                    "label": r["label"] or "", "created_ms": r["created_ms"], "last_seen_ms": r["last_seen_ms"],
                    "current": r["token_hash"] in mine})
    return out


def profile(con, me: core.Me) -> dict:
    v = con.execute("select * from viewers where id=?", (me.viewer_id,)).fetchone()
    return {"viewer": core.viewer_json(v), "avatar": avatar_path(con, me.viewer_id),
            "email": v["email"], "email_verified": bool(v["email_verified_ms"]) if "email_verified_ms" in v.keys() else False,
            "viewer_name_next_ms": next_rename_ms(v), "sign_ins": sign_ins(con, me), "mail": account_api.mail_on()}


def _page(name: str) -> HTMLResponse:
    r = account_api._page(name, no_referrer=True)
    return r


def register(app) -> None:
    with core.db() as con:
        con.executescript(SCHEMA)
        if "viewer_name_ms" not in {r[1] for r in con.execute("pragma table_info(viewers)")}:
            con.execute("alter table viewers add column viewer_name_ms integer")

    @app.get("/email-change", response_class=HTMLResponse)
    def page_email_change():
        return _page("email-change.html")

    @app.get("/open", response_class=HTMLResponse)
    def page_open():
        return _page("open.html")

    # ----- profile -----
    @app.get("/api/me/profile")
    def get_profile(me: core.Me = Depends(core.scoped("me"))):
        with core.db() as con:
            return profile(con, me)

    @app.post("/api/me/profile")
    def edit_profile(b: ProfileEdit, me: core.Me = Depends(core.scoped("me"))):
        core.limit(f"viewer:{me.viewer_id}:profile", 30, 3600)
        with core.db() as con:
            v = con.execute("select * from viewers where id=?", (me.viewer_id,)).fetchone()
            if b.name is not None:
                n = " ".join(b.name.split())
                if not n:
                    raise HTTPException(422, "Add your name.")
                if n != v["name"]:
                    con.execute("update viewers set name=? where id=?", (n, me.viewer_id))
            if b.viewer_name is not None:
                wn = b.viewer_name.strip()
                if wn != v["watcher_name"]:
                    if not core.WATCHER_RE.match(wn):
                        raise HTTPException(422, "Pick a ViewerName: 3 to 20 letters, numbers, dots or underscores.")
                    nxt = next_rename_ms(v)
                    if nxt:
                        raise HTTPException(409, "You changed your ViewerName lately. You can change it again after "
                                                 + _day(nxt) + ".")
                    if con.execute("select 1 from viewers where watcher_name=? and id!=?", (wn, me.viewer_id)).fetchone() or \
                            core.name_held(con, wn, con.execute("select email from viewers where id=?", (me.viewer_id,)).fetchone()["email"]):
                        raise HTTPException(409, "That ViewerName is taken. Try another.")
                    setup = core.now_ms() - v["created_ms"] <= SETUP_MS
                    try:
                        con.execute("update viewers set watcher_name=?, viewer_name_ms=? where id=?",
                                    (wn, v["viewer_name_ms"] if setup else core.now_ms(), me.viewer_id))
                    except core.sqlite3.IntegrityError:
                        raise HTTPException(409, "That ViewerName is taken. Try another.")
            return dict(profile(con, me), ok=True)

    # ----- photo -----
    @app.post("/api/me/avatar")
    def set_avatar(b: Avatar, me: core.Me = Depends(core.scoped("me"))):
        core.limit(f"viewer:{me.viewer_id}:avatar", 20, 3600)
        m = re.match(r"^data:image/[a-z+.-]{2,20};base64,([A-Za-z0-9+/=\s]+)$", b.image)
        if not m:
            raise HTTPException(422, "That picture did not come through. Try another.")
        try:
            data = base64.b64decode(m.group(1), validate=False)
        except (binascii.Error, ValueError):
            raise HTTPException(422, "That picture did not come through. Try another.")
        if len(data) > AVATAR_MAX:
            raise HTTPException(413, "That picture is too big. Pick a smaller one.")
        mime = sniff(data)
        if not mime:
            raise HTTPException(415, "Use a JPEG, PNG or WebP picture.")
        key = secrets.token_urlsafe(18)
        with core.db() as con:
            con.execute("insert into avatars(viewer_id, key, mime, payload, updated_ms) values(?,?,?,?,?) "
                        "on conflict(viewer_id) do update set key=excluded.key, mime=excluded.mime, "
                        "payload=excluded.payload, updated_ms=excluded.updated_ms",
                        (me.viewer_id, key, mime, data, core.now_ms()))
        return {"ok": True, "avatar": "/avatar/" + key}

    @app.delete("/api/me/avatar")
    def drop_avatar(me: core.Me = Depends(core.scoped("me"))):
        with core.db() as con:
            con.execute("delete from avatars where viewer_id=?", (me.viewer_id,))
        return {"ok": True, "avatar": None}

    @app.get("/avatar/{key}")
    def get_avatar(key: str):
        if not KEY_RE.match(key):
            raise HTTPException(404, "Not found.")
        with core.db() as con:
            r = con.execute("select mime, payload from avatars where key=?", (key,)).fetchone()
        if not r:
            raise HTTPException(404, "Not found.")
        return Response(bytes(r["payload"]), media_type=r["mime"], headers={
            "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy": "default-src 'none'; sandbox", "Cross-Origin-Resource-Policy": "cross-origin"})

    # ----- email -----
    @app.post("/api/me/email")
    def change_email(b: EmailChange, me: core.Me = Depends(core.scoped("me"))):
        core.limit(f"viewer:{me.viewer_id}:email", 5, 3600)
        em = b.email.strip()
        if not core.EMAIL_RE.match(em):
            raise HTTPException(422, "That email does not look right.")
        with core.db() as con:
            v = con.execute("select * from viewers where id=?", (me.viewer_id,)).fetchone()
            if not core.check_pw(b.password, v["pw_hash"]):
                raise HTTPException(401, "That password is not right.")
            if em.lower() == v["email"].lower():
                raise HTTPException(422, "That is already your email.")
            if con.execute("select 1 from viewers where email=? and id!=?", (em, me.viewer_id)).fetchone():
                raise HTTPException(409, "That email already has a ticket.")
            tok = secrets.token_urlsafe(32)
            con.execute("delete from email_changes where viewer_id=? and used_ms is null", (me.viewer_id,))
            con.execute("insert into email_changes(token_hash, viewer_id, email, created_ms) values(?,?,?,?)",
                        (core.sha(tok), me.viewer_id, em, core.now_ms()))
        sent = account_api.send_mail(
            em, "Confirm your new email for Scenapse",
            f"Hi {v['name']},\n\nConfirm this as the new email for {v['watcher_name']} on Scenapse:\n\n"
            f"{account_api.public_url()}/email-change#token={tok}\n\nThe link works for one day. Until you open it, "
            f"your account keeps its old email. If you did not ask for this, ignore this email.\n\nScenapse")
        return {"ok": True, "sent": sent, "to": em}

    @app.post("/api/email/change")
    def confirm_email(b: Token, request: Request):
        core.limit(f"ip:{core.client_ip(request)}:email-change", 30, 3600)
        with core.db() as con:
            r = con.execute("select * from email_changes where token_hash=?", (core.sha(b.token),)).fetchone()
            if not r or r["used_ms"] or core.now_ms() - r["created_ms"] > EMAIL_LINK_MS:
                raise HTTPException(410, "That link has expired. Ask for a new one from your profile.")
            v = con.execute("select * from viewers where id=?", (r["viewer_id"],)).fetchone()
            if not v:
                raise HTTPException(410, "That link has expired. Ask for a new one from your profile.")
            if con.execute("select 1 from viewers where email=? and id!=?", (r["email"], v["id"])).fetchone():
                raise HTTPException(409, "That email already has a ticket.")
            try:
                con.execute("update viewers set email=?, email_verified_ms=? where id=?", (r["email"], core.now_ms(), v["id"]))
            except core.sqlite3.IntegrityError:
                raise HTTPException(409, "That email already has a ticket.")
            con.execute("update email_changes set used_ms=? where token_hash=?", (core.now_ms(), r["token_hash"]))
        account_api.send_mail(
            v["email"], "Your Scenapse email was changed",
            f"Hi {v['name']},\n\nThe email for {v['watcher_name']} on Scenapse is now {r['email']}. If this was not you, "
            f"write to {account_api.support_email() or 'the team'} right away.\n\nScenapse")
        return {"ok": True, "email": r["email"]}

    # ----- sign-ins -----
    @app.post("/api/me/signins/signout")
    def end_sign_in(b: SignInId, me: core.Me = Depends(core.scoped("me"))):
        if not ID_RE.match(b.id):
            raise HTTPException(422, "That sign-in is not on this account.")
        with core.db() as con:
            hit = [r["token_hash"] for r in con.execute(
                "select token_hash from tokens where viewer_id=? and parent_hash is null and substr(token_hash,1,12)=?",
                (me.viewer_id, b.id))]
            if len(hit) != 1:
                raise HTTPException(404, "That sign-in is not on this account.")
            cur = con.execute("select parent_hash from tokens where token_hash=?", (me.token_hash,)).fetchone()
            if hit[0] in (me.token_hash, cur["parent_hash"] if cur else None):
                raise HTTPException(409, "That is this device. Use Sign out instead.")
            con.execute("delete from tokens where token_hash=? or parent_hash=?", (hit[0], hit[0]))
            con.execute("delete from device_status where token_hash=?", (hit[0],))
            return {"ok": True, "sign_ins": sign_ins(con, me)}

    # ----- the extension, sent to the laptop -----
    @app.post("/api/me/send-extension")
    def send_extension(me: core.Me = Depends(core.scoped("me"))):
        core.limit(f"viewer:{me.viewer_id}:send-ext", 3, 3600)
        base = account_api.public_url()
        with core.db() as con:
            v = con.execute("select name, watcher_name, email from viewers where id=?", (me.viewer_id,)).fetchone()
        first = (v["name"] or "").split(" ")[0] or v["watcher_name"]
        sent = account_api.send_mail(
            v["email"], "Add Scenapse to your laptop",
            f"Hi {first},\n\nOpen this on the laptop you watch films on, to add the Scenapse extension to Chrome:\n\n"
            f"{base}/get/extension\n\nThen sign in as {v['watcher_name']}. Once the extension is in, your phone and your "
            f"laptop WIRE together.\n\nScenapse")
        return {"ok": True, "sent": sent, "to": v["email"], "address": base.split("://", 1)[-1] + "/get"}

    # ----- the website, opened from the app, signed in -----
    @app.post("/api/me/web-link")
    def web_link(me: core.Me = Depends(core.scoped("me"))):
        core.limit(f"viewer:{me.viewer_id}:web-link", 20, 3600)
        code = secrets.token_urlsafe(24)
        with core.db() as con:
            con.execute("delete from web_links where viewer_id=? and (used_ms is not null or created_ms<?)",
                        (me.viewer_id, core.now_ms() - WEB_LINK_MS))
            con.execute("insert into web_links(token_hash, viewer_id, created_ms) values(?,?,?)",
                        (core.sha(code), me.viewer_id, core.now_ms()))
        return {"ok": True, "url": account_api.public_url() + "/open#c=" + code, "expires_in_ms": WEB_LINK_MS}

    @app.post("/api/web/claim")
    def web_claim(b: Code, request: Request):
        core.limit(f"ip:{core.client_ip(request)}:web-claim", 30, 3600)
        with core.db() as con:
            r = con.execute("select * from web_links where token_hash=?", (core.sha(b.code),)).fetchone()
            if not r or r["used_ms"] or core.now_ms() - r["created_ms"] > WEB_LINK_MS:
                raise HTTPException(410, "That link has expired. Open it from the app again, or sign in.")
            n = con.execute("update web_links set used_ms=? where token_hash=? and used_ms is null",
                            (core.now_ms(), r["token_hash"])).rowcount
            if n != 1:
                raise HTTPException(410, "That link has expired. Open it from the app again, or sign in.")
            if not con.execute("select 1 from viewers where id=?", (r["viewer_id"],)).fetchone():
                raise HTTPException(410, "That link has expired. Open it from the app again, or sign in.")
            tok = core.issue_token(con, r["viewer_id"], "web", "Opened from the app")
        return {"ok": True, "token": tok}


def _day(ms: int) -> str:
    import time
    return time.strftime("%-d %B", time.gmtime(ms / 1000))
