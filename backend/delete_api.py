"""Delete one Watch (delete_api.py, Dec 11 2026): the bin on a viewer's own cassette.

DELETE /api/watches/{watch_id} erases that one Watch for good: its events, reactions, recordings, signals, captions,
its REelVIEW and Introspect, and the viewer's place on a Splice it belonged to. Only the website can ask (a signed-in
browser, or the app's web view): the phone recorder, the watch and the extension have no such permission.

Rules
- Only the viewer's own Watch (anyone else's reads as "No such Watch").
- A Watch that is still recording is refused: end it first.
- A Watch on a Splice: the viewer's Reel and SpliceCast words come off the Splice, as in "leave". The lines written
  for the others stay, minus every line that names this viewer (plain text match): a delete never asks the AI again.
- A Watch that hosts a Splice with friends still on it: the Splice stays. The friend who joined first becomes the
  Watch the Splice is lined up against (the film clock is copied to their Watch first), then this Watch is erased.
  With no friend left on it, the Splice goes with the Watch.
- A deleted Watch's number is never given to a later Watch (app.next_watch_id reads the watch_gone table), so
  nothing still running for the old Watch can land on a new one.
"""

from fastapi import Depends, HTTPException

import app as core

def _tables(con) -> dict:
    out = {}
    for (name,) in con.execute("select name from sqlite_master where type='table' and name not like 'sqlite_%'").fetchall():
        out[name] = [r[1] for r in con.execute(f'pragma table_info("{name}")')]
    return out


def _hand_over(con, splice_id: int, old_watch: int, new_viewer: int, new_watch: int) -> None:
    """The Watch a Splice is lined up against is being erased while friends are still on the Splice. The friend who
    joined first takes its place: their Watch gets any film clock event it does not hold yet (friends' Watches are
    sent the clock as the film plays, so this is usually nothing), the Splice and the other friends' Watches point
    at it, and the Splice carries on. Nobody gains a say over anyone: after the film the host has none."""
    cols = [c for c in core.EVENT_COLS.split(", ")]
    have = {(r["kind"], r["wall_ms"]) for r in con.execute("select kind, wall_ms from events where watch_id=?", (new_watch,))}
    for e in con.execute(f"select {core.EVENT_COLS} from events where watch_id=? order by wall_ms, id", (old_watch,)).fetchall():
        if (e["kind"], e["wall_ms"]) in have:
            continue
        con.execute(f"insert into events(watch_id, {core.EVENT_COLS}) values(?{',?' * len(cols)})", (new_watch, *[e[c] for c in cols]))
    ow = con.execute("select * from watches where id=?", (old_watch,)).fetchone()
    nw = con.execute("select * from watches where id=?", (new_watch,)).fetchone()
    for c in ("title", "url", "service", "film_ref", "duration_s"):       # what the film is, where the friend's row lacks it
        if c in ow.keys() and ow[c] is not None and nw[c] is None:
            con.execute(f"update watches set {c}=? where id=?", (ow[c], new_watch))
    if nw["ended_ms"] is None and ow["ended_ms"] is not None:
        con.execute("update watches set ended_ms=? where id=?", (ow["ended_ms"], new_watch))
    con.execute("update splices set host_viewer_id=?, host_watch_id=? where id=?", (new_viewer, new_watch, splice_id))
    con.execute("update splice_members set role='host' where splice_id=? and viewer_id=?", (splice_id, new_viewer))
    con.execute("update watches set clock_watch_id=? where clock_watch_id=? and id!=?", (new_watch, old_watch, new_watch))
    con.execute("update watches set clock_watch_id=null where id=?", (new_watch,))


def _retire_jobs(con, cols: list, where: str, args) -> None:
    """AI jobs are never deleted with a Watch: the daily caps and the dollar ceiling are counted from this table, so
    a delete must not hand back work that was already paid for. Jobs still waiting or running are cancelled (they never
    cost anything and do not count). Every job loses its input and any error text; what it was, whose it was, when it
    ran and what it cost stay. The payload keeps only the mark that says the server started it by itself."""
    con.execute(f"update ai_jobs set status='cancelled' where ({where}) and status in ('queued','running')", args)
    if "payload" in cols:
        con.execute("update ai_jobs set payload=case when payload like '%\"auto\": true%' or payload like '%\"auto\":true%' "
                    f"then '{{\"auto\": true}}' else '{{}}' end where {where}", args)
    for c in ("error", "subject"):
        if c in cols:
            con.execute(f"update ai_jobs set {c}=null where {where}", args)


def _note_left(con, tables: dict, splice_id: int, viewer_id: int, dropped: int) -> None:
    """The ones still on the Splice are told, in that Splice, who came off it (GET /api/splices/{id}/left)."""
    if "splice_left" in tables:
        con.execute("insert or replace into splice_left(splice_id, viewer_id, at_ms, dropped) values(?,?,?,?)",
                    (splice_id, viewer_id, core.now_ms(), int(dropped or 0)))


def member_gone(con, splice_id: int, viewer_id: int) -> None:
    """One viewer comes off a Splice that stays (they deleted their Watch, or left). No model is called and no job is
    queued: a delete or a leave must never cost money. The AI module trims what the others were shown in plain code
    (ai_api.splice_member_gone); the release row and the others' alerts stand, so nobody is told twice. The caller
    holds the transaction, and the viewer's row must still exist."""
    tables = _tables(con)
    jobs = tables.get("ai_jobs")
    if jobs and "splice_id" in jobs:                      # the leaver's finished jobs stay on the books, off the Splice
        mine = "splice_id=? and viewer_id=? and status not in ('queued','running')"
        _retire_jobs(con, jobs, mine, (splice_id, viewer_id))
        con.execute(f"update ai_jobs set splice_id=null where {mine}", (splice_id, viewer_id))
    try:
        import ai_api
        gone = getattr(ai_api, "splice_member_gone", None)
    except Exception:                                     # a server without the AI module
        gone = None
    if gone:
        out = gone(con, splice_id, viewer_id)
        _note_left(con, tables, splice_id, viewer_id, out.get("dropped", 0) if isinstance(out, dict) else 0)
        return
    _note_left(con, tables, splice_id, viewer_id, 0)
    for t, cols in tables.items():
        if not (t.startswith("ai_") and "splice_id" in cols) or t == "ai_splice_release":
            continue
        if t == "ai_jobs":
            _retire_jobs(con, cols, "splice_id=?", (splice_id,))
        elif "viewer_id" in cols:
            con.execute(f'delete from "{t}" where splice_id=? and viewer_id=?', (splice_id, viewer_id))


def delete_watch(con, w, viewer_id: int) -> dict:
    """Remove one closed Watch of this viewer. The caller holds the transaction. Returns what was removed and the
    files to take off the disk afterwards."""
    wid, tables, removed, files = w["id"], _tables(con), {}, []

    def rm(table, where, args):
        n = con.execute(f'delete from "{table}" where {where}', args).rowcount
        if n:
            removed[table] = removed.get(table, 0) + n

    splice_ids = set()
    if "splice_members" in tables:
        splice_ids |= {r[0] for r in con.execute("select splice_id from splice_members where watch_id=?", (wid,))}
    hosted = [r[0] for r in con.execute("select id from splices where host_watch_id=?", (wid,))] if "splices" in tables else []
    for sid in list(hosted):
        nxt = con.execute("select m.viewer_id, m.watch_id from splice_members m join watches w on w.id=m.watch_id "
                          "where m.splice_id=? and m.viewer_id!=? and m.left_ms is null order by m.joined_ms, m.viewer_id limit 1",
                          (sid, viewer_id)).fetchone()
        if nxt:                                           # friends are still on it: the Splice stays, on a friend's Watch
            _hand_over(con, sid, wid, nxt["viewer_id"], nxt["watch_id"])
            hosted.remove(sid)
            splice_ids.add(sid)
    splice_ids |= set(hosted)

    if "chunks" in tables:
        files = [r[0] for r in con.execute("select path from chunks where watch_id=?", (wid,))]
    for sid in sorted(splice_ids):
        if sid not in hosted:                             # friends are still on it
            member_gone(con, sid, viewer_id)
        else:                                             # nobody else: everything written about it goes
            for t, cols in tables.items():
                if not (t.startswith("ai_") and "splice_id" in cols):
                    continue
                if t == "ai_jobs":
                    _retire_jobs(con, cols, "splice_id=?", (sid,))
                else:
                    rm(t, "splice_id=?", (sid,))
        if "sc_turns" in tables:
            rm("sc_turns", "splice_id=? and (answerer_id=? or asker_id=?)", (sid, viewer_id, viewer_id))
        if "sc_cards" in tables and "viewer_id" in tables["sc_cards"]:
            rm("sc_cards", "splice_id=? and viewer_id=?", (sid, viewer_id))
    for t, cols in tables.items():
        if t in ("watches", "watch_gone"):
            continue
        if t == "ai_jobs" and "watch_id" in cols:
            _retire_jobs(con, cols, "watch_id=?", (wid,))
        elif "watch_id" in cols:
            rm(t, "watch_id=?", (wid,))
    for sid in hosted:                                    # a hosted Splice with nobody else on it goes too
        for t, cols in tables.items():
            if t not in ("splices", "watches", "ai_jobs") and "splice_id" in cols:
                rm(t, "splice_id=?", (sid,))
        rm("splices", "id=?", (sid,))
    con.execute("insert or replace into watch_gone(id, viewer_id, gone_ms) values(?,?,?)", (wid, viewer_id, core.now_ms()))
    rm("watches", "id=? and viewer_id=?", (wid, viewer_id))
    return {"removed": removed, "files": files}


def register(app):
    @app.post("/api/watches/{watch_id}/hide")
    def hide_watch(watch_id: int, me: core.Me = Depends(core.scoped("watch.delete"))):
        """Take a Splice cassette out of my Rack only. Nothing is erased: my Reel stays on the Splice, the lines stay,
        and nobody is told. Only for a closed Watch whose owner is still on its Splice; a cassette watched alone has
        nothing else holding it, so it can only be deleted."""
        with core.db() as con:
            w = con.execute("select * from watches where id=? and viewer_id=?", (watch_id, me.viewer_id)).fetchone()
            if not w or me.viewer_id == 0:
                raise HTTPException(404, "No such Watch.")
            if w["ended_ms"] is None:
                raise HTTPException(409, "This Watch is still recording. End it first.")
            on = con.execute("select 1 from splice_members where watch_id=? and viewer_id=? and left_ms is null",
                             (watch_id, me.viewer_id)).fetchone() if "splice_members" in _tables(con) else None
            if not on:
                raise HTTPException(409, "Only a cassette that is on a Splice can leave the Rack by itself. Delete it instead.")
            con.execute("insert or ignore into watch_hidden(watch_id, viewer_id, at_ms) values(?,?,?)", (watch_id, me.viewer_id, core.now_ms()))
            return {"ok": True, "rack_hidden": True}

    @app.delete("/api/watches/{watch_id}/hide")
    def show_watch(watch_id: int, me: core.Me = Depends(core.scoped("watch.delete"))):
        """Put it back in my Rack."""
        with core.db() as con:
            con.execute("delete from watch_hidden where watch_id=? and viewer_id=?", (watch_id, me.viewer_id))
            return {"ok": True, "rack_hidden": False}

    @app.delete("/api/watches/{watch_id}")
    def remove_watch(watch_id: int, me: core.Me = Depends(core.scoped("watch.delete"))):
        """Erase one of my Watches for good: the cassette, its Reel, what I said, and my place on its Splice."""
        con = core.sqlite3.connect(core.DB_PATH, timeout=30, isolation_level=None)
        con.row_factory = core.sqlite3.Row
        try:
            con.execute("pragma foreign_keys = off")     # rows go in dependency-free order inside one transaction
            con.execute("begin immediate")
            w = con.execute("select * from watches where id=? and viewer_id=?", (watch_id, me.viewer_id)).fetchone()
            if not w or me.viewer_id == 0:
                raise HTTPException(404, "No such Watch.")
            if w["ended_ms"] is None:
                raise HTTPException(409, "This Watch is still recording. End it first.")
            out = delete_watch(con, w, me.viewer_id)
            con.execute("commit")
        except Exception:
            con.execute("rollback")
            raise
        finally:
            con.close()
        gone = 0
        for p in out["files"]:                           # the raw recording files of this Watch
            try:
                f = core.DATA / p
                if f.is_file() and core.DATA.resolve() in f.resolve().parents:
                    f.unlink()
                    gone += 1
            except OSError:
                pass
        return {"ok": True, "watch_id": watch_id, "removed": out["removed"], "files": gone}
