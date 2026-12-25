"""The ticket's facts, corrected by the viewer (details_api.py, Dec 24 2026): "Edit details" in a cassette's menu.

PUT    /api/watches/{watch_id}/details   keeps when it was watched, where, and who was there, as the viewer says
DELETE /api/watches/{watch_id}/details   goes back to what was recorded

Rules
- Only the viewer's own Watch, and only once it has ended. Only the website can ask (a signed-in browser, or the
  app's web view), like the bin.
- Nothing recorded is changed. The Watch keeps its own start time, mode and service, because the Reel is lined up
  against that clock and a Splice against that Watch. What is kept here is shown in their place on the ticket and
  in the Rack (GET /api/watches gives it as "details").
- Who was there is the viewer's own note, read by nobody else. A Watch on a Splice already says who was there (its
  seats), so it takes no names.
- The row goes with the Watch (delete_api clears every table that holds a watch_id) and with the account.
"""

import json
import re
from typing import List, Literal, Optional

from fastapi import Depends, HTTPException
from pydantic import BaseModel, Field

import app as core

EARLIEST_MS = 946684800000          # 1 Jan 2000: no cassette is older than the product by that much
AHEAD_MS = 36 * 3600 * 1000         # a clock or a time zone may run ahead, a Watch cannot be in the future
_CTRL = re.compile(r"[\x00-\x1f\x7f]+")


def _text(s: Optional[str], n: int) -> Optional[str]:
    if s is None:
        return None
    return re.sub(r"\s{2,}", " ", _CTRL.sub(" ", s)).strip()[:n]


class Details(BaseModel):
    shown_ms: Optional[int] = None
    mode: Optional[Literal["streaming", "theatre"]] = None
    place: Optional[str] = Field(default=None, max_length=60)
    company: Optional[List[str]] = Field(default=None, max_length=8)


def _own(con, watch_id: int, viewer_id: int):
    w = con.execute("select * from watches where id=? and viewer_id=?", (watch_id, viewer_id)).fetchone()
    if not w or viewer_id == 0:
        raise HTTPException(404, "No such Watch.")
    if w["ended_ms"] is None:
        raise HTTPException(409, "This Watch is still recording. End it first.")
    return w


def register(app):
    @app.put("/api/watches/{watch_id}/details")
    def set_details(watch_id: int, b: Details, me: core.Me = Depends(core.scoped("watch.details"))):
        with core.db() as con:
            w = _own(con, watch_id, me.viewer_id)
            if b.shown_ms is not None and not (EARLIEST_MS <= b.shown_ms <= core.now_ms() + AHEAD_MS):
                raise HTTPException(422, "That date is not one a Watch could have.")
            place = _text(b.place, 60)
            names = None
            if b.company is not None:
                on_splice = con.execute("select 1 from splice_members where watch_id=? and left_ms is null", (watch_id,)).fetchone()
                if on_splice and b.company:
                    raise HTTPException(409, "This Watch is on a Splice. Its seats say who was there.")
                seen, names = set(), []
                for n in b.company:
                    n = _text(n, 24)
                    if n and n.lower() not in seen:
                        seen.add(n.lower())
                        names.append(n)
            # a fact that matches the recording is not kept: the ticket then follows the recording again
            shown = None if b.shown_ms is None or abs(b.shown_ms - w["started_ms"]) < 60000 else b.shown_ms
            mode = None if b.mode in (None, w["mode"]) else b.mode
            place = None if not place or place == (w["service"] or "") else place
            if shown is None and mode is None and place is None and not names:
                con.execute("delete from watch_details where watch_id=? and viewer_id=?", (watch_id, me.viewer_id))
            else:
                con.execute("insert or replace into watch_details(watch_id, viewer_id, shown_ms, mode, place, company, at_ms) values(?,?,?,?,?,?,?)",
                            (watch_id, me.viewer_id, shown, mode, place, json.dumps(names) if names else None, core.now_ms()))
            return {"ok": True, "watch": core.watch_json(con, w)}

    @app.delete("/api/watches/{watch_id}/details")
    def clear_details(watch_id: int, me: core.Me = Depends(core.scoped("watch.details"))):
        with core.db() as con:
            w = _own(con, watch_id, me.viewer_id)
            con.execute("delete from watch_details where watch_id=? and viewer_id=?", (watch_id, me.viewer_id))
            return {"ok": True, "watch": core.watch_json(con, w)}
