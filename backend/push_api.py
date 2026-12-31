"""Push: a closed phone app hears that something is waiting for it (BE-27, Dec 31 2026).

Routes:     POST /api/devices/push      {"address", "platform"}: where this phone can be woken. An empty address forgets it.

How it works
  * The phone app hands over its push address after sign-in (Android: a Firebase Cloud Messaging registration token).
    It is kept beside that phone's sign-in and goes with it: signing out, a password reset or deleting the account
    removes it, and an address Firebase calls dead is dropped on the spot.
  * Every TICK_S seconds one thread looks, for each viewer with an address, at exactly what that phone's ping would
    be told: the notifications the viewer switched on in Profile, Notifications, and nothing else. When something is
    there that this viewer's phones were not woken for yet, each phone gets ONE wake.
  * The wake is empty. No film, no name and no text leaves this server for the push service: the phone answers a
    wake by asking this server over its own sign-in (POST /api/devices/ping) and writes the notification itself.
    So the choice of who hears what stays where it was, and the push service learns only that a phone was woken.
  * Off until the host has the key: without FCM_SERVICE_ACCOUNT_B64 (or FCM_SERVICE_ACCOUNT) nothing is sent, no
    thread starts, and the route still keeps addresses for the day the key arrives.

The key is a Firebase service account (docs/SETUP.md). It lives only on the host, never in this repository.
No model runs anywhere in this file.
"""
from __future__ import annotations

import base64
import json
import os
import threading
import time
import urllib.error
import urllib.request
from typing import Callable, Optional

from fastapi import Depends
from pydantic import BaseModel, Field

core = None

TICK_S = 20
TOLD_FOR_MS = 3 * 86400_000          # how long a told alert is remembered (the lists it comes from are shorter)
SCOPE = "https://www.googleapis.com/auth/firebase.messaging"

SCHEMA = """
create table if not exists push_tokens(
  token_hash text primary key,           -- the phone's sign-in (tokens.token_hash); the address goes when it goes
  viewer_id integer not null,
  platform text not null,                -- android
  address text not null,                 -- the push service's name for this install
  updated_ms integer not null
);
create index if not exists push_tokens_viewer on push_tokens(viewer_id);
create table if not exists push_told(
  viewer_id integer not null,
  alert text not null,                   -- the alert's id as the phone's ping lists it
  told_ms integer not null,
  primary key(viewer_id, alert)
);
"""


class Address(BaseModel):
    address: str = Field(default="", max_length=4096)
    platform: str = Field(default="android", max_length=16)


# ---------- what a phone would be told ----------

def waiting(con, viewer_id: int, token_hash: str) -> list:
    """The ids of everything this viewer's phone would post, read through the same code its ping runs, so every
    switch in Profile, Notifications decides here too."""
    me = core.Me(viewer_id=viewer_id, device="phone", token_hash=token_hash)
    out: dict = {}
    for mod, fn in (("ai_api", "_ping_alerts"), ("notify_api", "_ping"), ("plan_api", "_ping")):
        try:
            getattr(__import__(mod), fn)(con, me, out)
        except Exception:
            pass                                    # a server without that part: nothing from it
    ids = []
    if out.get("notify"):
        ids += ["a" + str(a["id"]) for a in out.get("alerts") or [] if a.get("kind") in ("reelview_ready", "splice_ready")]
    ids += [str(a["id"]) for a in out.get("watch_alerts") or []]
    ids += [str(a["id"]) for a in out.get("plan_alerts") or []]
    return ids


def due(con) -> list:
    """Who has something new waiting: [(viewer_id, [alert ids not told yet], [(sign-in, address)])]."""
    now = core.now_ms()
    con.execute("delete from push_tokens where token_hash not in (select token_hash from tokens)")
    con.execute("delete from push_told where told_ms<?", (now - TOLD_FOR_MS,))
    by_viewer: dict = {}
    for r in con.execute("select token_hash, viewer_id, address from push_tokens order by updated_ms").fetchall():
        by_viewer.setdefault(r["viewer_id"], []).append((r["token_hash"], r["address"]))
    out = []
    for viewer_id, phones in by_viewer.items():
        ids = waiting(con, viewer_id, phones[0][0])
        if not ids:
            continue
        told = {r[0] for r in con.execute("select alert from push_told where viewer_id=?", (viewer_id,))}
        fresh = [i for i in ids if i not in told]
        if fresh:
            out.append((viewer_id, fresh, phones))
    return out


def tick(send: Callable[[str], Optional[bool]]) -> int:
    """One round: wake the phones of every viewer who has something new waiting. `send(address)` answers True (woken),
    False (the address is dead: forget it) or None (try again next round). The database is never held while a wake is
    on its way. Returns how many wakes went out."""
    with core.db() as con:
        todo = due(con)
    sent = 0
    for viewer_id, fresh, phones in todo:
        reached, dead = False, []
        for token_hash, address in phones:
            try:
                ok = send(address)
            except Exception:
                ok = None
            if ok is False:
                dead.append(token_hash)
            elif ok:
                reached, sent = True, sent + 1
        if not (reached or dead):
            continue
        with core.db() as con:
            for token_hash in dead:
                con.execute("delete from push_tokens where token_hash=?", (token_hash,))
            if reached:
                now = core.now_ms()
                con.executemany("insert or ignore into push_told(viewer_id, alert, told_ms) values(?,?,?)", [(viewer_id, i, now) for i in fresh])
    return sent


# ---------- Firebase Cloud Messaging (HTTP v1) ----------

def _account() -> Optional[dict]:
    raw = os.environ.get("FCM_SERVICE_ACCOUNT_B64", "").strip()
    try:
        if raw:
            raw = base64.b64decode(raw).decode("utf-8")
        else:
            raw = os.environ.get("FCM_SERVICE_ACCOUNT", "").strip()
        if not raw:
            return None
        a = json.loads(raw)
        return a if a.get("project_id") and a.get("client_email") and a.get("private_key") else None
    except Exception:
        return None


def _b64(b: bytes) -> str:
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


def _signed(account: dict, now_s: int) -> str:
    """The signed request Google trades for a one-hour access token (RS256, RFC 7523)."""
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import padding
    head = _b64(json.dumps({"alg": "RS256", "typ": "JWT"}, separators=(",", ":")).encode())
    claim = _b64(json.dumps({"iss": account["client_email"], "scope": SCOPE, "aud": account.get("token_uri") or "https://oauth2.googleapis.com/token",
                             "iat": now_s, "exp": now_s + 3600}, separators=(",", ":")).encode())
    key = serialization.load_pem_private_key(account["private_key"].encode(), password=None)
    sig = key.sign((head + "." + claim).encode(), padding.PKCS1v15(), hashes.SHA256())
    return head + "." + claim + "." + _b64(sig)


class Fcm:
    """Sends the empty wake. Keeps the access token until shortly before it ends."""

    def __init__(self, account: dict, post=None):
        self.account = account
        self.access, self.until = "", 0.0
        self.post = post or self._post

    @staticmethod
    def _post(url: str, body: bytes, headers: dict) -> tuple:
        req = urllib.request.Request(url, data=body, headers=headers, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=10) as r:
                return r.status, r.read().decode("utf-8", "replace")
        except urllib.error.HTTPError as e:
            return e.code, e.read().decode("utf-8", "replace")

    def _token(self) -> str:
        if self.access and time.time() < self.until:
            return self.access
        now_s = int(time.time())
        body = ("grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=" + _signed(self.account, now_s)).encode()
        code, text = self.post(self.account.get("token_uri") or "https://oauth2.googleapis.com/token", body,
                               {"Content-Type": "application/x-www-form-urlencoded"})
        if code != 200:
            raise RuntimeError(f"push: no access token ({code})")
        d = json.loads(text)
        self.access, self.until = d["access_token"], time.time() + max(60, int(d.get("expires_in", 3600)) - 300)
        return self.access

    def send(self, address: str) -> Optional[bool]:
        msg = {"message": {"token": address, "data": {"scenapse": "wake"}, "android": {"priority": "HIGH", "ttl": "3600s", "collapse_key": "wake"}}}
        code, text = self.post(f"https://fcm.googleapis.com/v1/projects/{self.account['project_id']}/messages:send",
                               json.dumps(msg).encode(), {"Authorization": "Bearer " + self._token(), "Content-Type": "application/json"})
        if code == 200:
            return True
        if code == 404 or (code == 400 and "registration token" in text.lower()) or "UNREGISTERED" in text:
            return False                            # the app was removed, or the address was replaced
        if code == 401:
            self.access = ""                        # a token that ended early: a new one next round
        return None


# ---------- the thread ----------

STATE = {"on": False, "last_ms": 0, "sent": 0, "error": ""}
_started = False


def _loop(fcm: Fcm) -> None:
    while True:
        time.sleep(TICK_S)
        try:
            with core.db() as con:
                any_phone = con.execute("select 1 from push_tokens limit 1").fetchone()
            if not any_phone:
                continue
            STATE["sent"] += tick(fcm.send)
            STATE["last_ms"], STATE["error"] = core.now_ms(), ""
        except Exception as e:                      # the thread never dies: the next round tries again
            STATE["error"] = type(e).__name__


def start() -> bool:
    """Called once when the server starts. Nothing runs without the key, or when SCENAPSE_PUSH is set to off."""
    global _started
    if _started or os.environ.get("SCENAPSE_PUSH", "").lower() in ("0", "off", "no"):
        return _started
    account = _account()
    if not account:
        return False
    _started = True
    STATE["on"] = True
    threading.Thread(target=_loop, args=(Fcm(account),), name="push", daemon=True).start()
    return True


def register(app) -> None:
    global core
    import app as core_mod
    core = core_mod
    with core.db() as con:
        con.executescript(SCHEMA)
    core.SCOPES["phone"].add("push")

    @app.post("/api/devices/push")
    def push_address(b: Address, me: core.Me = Depends(core.scoped("push"))):
        """Only a phone app's own sign-in has an address (the website's sign-in for the app's pages does not)."""
        core.limit(f"push:{me.viewer_id}", 30, 3600)
        address = b.address.strip()
        with core.db() as con:
            if me.device != "phone" or not address:
                con.execute("delete from push_tokens where token_hash=?", (me.token_hash,))
                return {"kept": False, "push": STATE["on"]}
            con.execute("delete from push_tokens where address=? and token_hash!=?", (address, me.token_hash))   # one install, one sign-in
            con.execute("insert or replace into push_tokens(token_hash, viewer_id, platform, address, updated_ms) values(?,?,?,?,?)",
                        (me.token_hash, me.viewer_id, (b.platform or "android").strip().lower()[:16], address, core.now_ms()))
            return {"kept": True, "push": STATE["on"]}

    start()
