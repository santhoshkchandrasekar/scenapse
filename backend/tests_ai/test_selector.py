"""The Selector (ai_adapter.targets_for): which places get a line. Pure code, no server, no model.

    python backend/tests_ai/test_selector.py

Guards the fault found on the demo Watch (Tears of Steel, 12 Dec 2026): clean reactions were taken in film order
and only two of them, so two small early movements took both places and the jolts at the tense scenes got no line."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import ai_adapter as A


def scene(i, t0, t1, state="still", pct=0, **kw):
    return dict(id=f"s{i}", t0=A.hms(t0), t1=A.hms(t1), secs=t1 - t0, label=f"Scene {i}", ref=f"Scene {i}", film_side=f"What happens in scene {i}.",
                state=state, moving_pct=pct, hr_median=None, hr_peak=None, **kw)


def reaction(t, sc, size, shift=False):
    return dict(t=A.hms(t), scene=sc, kind="reaction", position_shift=shift, size_vs_calm=size, tilt_deg=12.0 if shift else 0.0, note="")


def watch(scenes, events, spoken=(), hold_s=60):
    ev = sorted(events, key=lambda e: A.secs(e["t"]))
    for i, e in enumerate(ev):
        e["id"] = f"e{i + 1}"
    return dict(film="Test film", scenes=scenes, events=ev, spoken=list(spoken), hold_s=hold_s)


def places(T):
    return {t["id"]: [s["id"] for s in t["scenes"]] for t in T}


def lined(T):
    return {s["id"] for t in T if t["id"] not in ("head", "rack") for s in t["scenes"]}


# 1. the demo Watch in small: two small early movements, then three jolts, in thirteen scenes
bounds = [0, 50, 117, 191, 250, 292, 373, 410, 430, 518, 559, 588, 706, 734]
S = [scene(i + 1, bounds[i], bounds[i + 1]) for i in range(13)]
S[11]["credits"] = True
for i in (3, 4, 6, 8):
    S[i]["state"], S[i]["moving_pct"] = "some", 12
E1 = [reaction(96, "s2", 15.2), reaction(166, "s3", 15.2), reaction(205, "s4", 47.5), reaction(266, "s5", 15.2),
      reaction(388, "s7", 67.7), reaction(446, "s9", 58.3), reaction(486, "s9", 72.7)]
SP = [dict(id="q1", scene="s1", text="The bridge stayed with me."), dict(id="q2", scene="s6", text="He is stuck saying sorry.")]
W = watch(S, E1, SP)
T, why = A.targets_for(W)
got = lined(T)
print("1. demo shape:", sorted(got, key=lambda x: int(x[1:])))
assert {"s4", "s7", "s9"} <= got, "the three strongest reactions each get a place"
assert {"s1", "s6"} <= got, "the viewer's own words keep their places"
s9 = next(t for t in T if t["id"] not in ("head",) and t["scenes"][0]["id"] == "s9")
assert why[s9["id"]]["at"] == A.hms(486), "a scene with two reactions is placed at its stronger one"
assert sum(1 for t in T if t["id"] != "head" and t["scenes"][0]["id"] == "s9") == 1, "one line per scene"
assert not got & {"s8", "s10", "s11", "s13"}, "a scene with no reaction, hold or words gets no line"
assert "s12" not in got, "never the credits"
assert places(T)["head"][:2] == ["s1", "s6"] and places(T)["head"][2] == "s9", "the headline reads the viewer's words, then the strongest reaction"

# 2. strength beats film order when there is room for only some
S2 = [scene(i + 1, i * 40, i * 40 + 40) for i in range(12)]
E2 = [reaction(i * 40 + 10, f"s{i + 1}", 12 + i) for i in range(12)]            # the later, the stronger
T2, _ = A.targets_for(watch(S2, E2, hold_s=180))
got2 = lined(T2)
print("2. twelve reactions, nine places:", sorted(got2, key=lambda x: int(x[1:])))
assert len(T2) == 10 and len(got2) == 9, "nine places and a headline: the cassette's size does not grow"
assert got2 == {f"s{i}" for i in range(4, 13)}, "the nine strongest, not the nine earliest"

# 3. a reaction that came with a seat shift is never a clean reaction beat
S3 = [scene(i + 1, i * 40, i * 40 + 40) for i in range(4)]
T3, why3 = A.targets_for(watch(S3, [reaction(50, "s2", 90, shift=True), reaction(130, "s4", 14)], hold_s=180))
print("3. seat shift:", [(t["slot"], places(T3)[t["id"]], why3[t["id"]]["why"]) for t in T3])
assert [t["slot"] for t in T3 if t["scenes"][0]["id"] == "s2" and t["id"] != "head"] == ["scene_reading"], "a seat shift is read lightly, as a scene reading"
assert next(why3[t["id"]]["why"] for t in T3 if t["scenes"][0]["id"] == "s2") == "seat shift"

# 4. nothing on record: no lines, no headline
T4, _ = A.targets_for(watch([scene(i + 1, i * 30, i * 30 + 30) for i in range(5)], [], hold_s=180))
print("4. quiet Watch:", T4)
assert T4 == [], "no evidence, no line"

# 5. long holds still come in, longest first as the scene reading
S5 = [scene(1, 0, 100), scene(2, 100, 400), scene(3, 400, 600), scene(4, 600, 650)]
T5, why5 = A.targets_for(watch(S5, [], hold_s=180))
print("5. holds:", [(t["slot"], places(T5)[t["id"]]) for t in T5])
assert [(t["slot"], t["scenes"][0]["id"]) for t in T5 if t["id"] != "head"] == [("scene_reading", "s2"), ("beat_view_unsaid", "s3")]
print("ALL OK")
