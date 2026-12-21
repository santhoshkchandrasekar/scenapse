"""Scenapse AI: plain functions, JSON in and JSON out. This is the surface the backend imports (see API.md).

No HTTP, no auth, no database, no tokens: the backend owns those. Nothing is read from disk at call time; the Watch or Rack is passed in
and bound to that call only. Model ids come from the environment (SCENAPSE_MODEL_<GRAPH>_<ROLE>=provider:model), with the defaults in models().
SCENAPSE_AI_FAKE=1 swaps every model for a stand-in so the backend's tests need no keys. SCENAPSE_AI_TIMEOUT_S bounds each model call (default 120).

Every result carries `usage` (tokens and dollars per model) and `trace` (one record per model call, see usage.py).
Every result separates `shown` (cleared the code gate and the second reader) from `withheld` (did not). Never draw a withheld line."""
import contextvars,time
import usage
import reelview_graph as R, critaique_graph as C, rack as K, rack_graph as G, introspect_graph as I
import voice_gate as V
VERSION='ai-core/2'
class AIError(Exception):
    """A model provider failed. code: 'no_credit' (do not retry until topped up), 'rate_limited' or 'timeout' (retry later), 'provider' (anything else)."""
    def __init__(s,code,detail): super().__init__(f'{code}: {detail}'); s.code=code; s.detail=detail; s.usage=None; s.trace=[]
def _code(e):
    t=(type(e).__name__+' '+str(e)).lower()
    # OpenAI says "insufficient_quota" when the account is empty; Gemini says 402 when prepaid credit is gone. A bare "quota" or
    # RESOURCE_EXHAUSTED (Gemini's per-minute limit) is a rate limit: retry later, do not pause every AI job for ten minutes.
    if 'insufficient_quota' in t or 'credit' in t or 'billing' in t or '402' in t or 'prepayment' in t: return 'no_credit'
    if '429' in t or 'ratelimit' in t or 'rate limit' in t or 'resource_exhausted' in t or 'quota' in t: return 'rate_limited'
    if 'timeout' in t or 'timed out' in t: return 'timeout'
    return 'provider'
def _call(binders,fn):
    spent=[]
    def run():
        for b,v in binders: b(v)
        tally=usage.start(); spent.append((tally,usage.trace())); t0=time.time(); out=V.unfence_all(fn())
        out.update(ms=int((time.time()-t0)*1000),version=VERSION,usage=usage.summary(tally),trace=list(usage.trace() or [])); return out
    try: return contextvars.copy_context().run(run)        # bindings never leak out of the call
    except (ValueError,KeyError,RuntimeError): raise
    except Exception as e:
        err=AIError(_code(e),str(e)[:200])
        err.usage=usage.summary(spent[0][0]) if spent else None   # tokens paid for before the failure still count against the day's ceiling
        err.trace=list(spent[0][1] or []) if spent else []        # and the calls it made are kept for the ops view
        raise err from None
def models():
    """Which model each role uses right now (after environment overrides)."""
    return dict(reelview={r:':'.join(R.model_for('reelview',r,R.CFG[r])) for r in('analyst','writer','checker')},
                **{g:{r:':'.join(R.model_for(g,r,d)) for r,d in m.MODELS.items()} for g,m in(('critaique',C),('rack',G),('introspect',I))},
                **{g:{r:':'.join(R.model_for(g,r,d)) for r,d in __import__(mod).MODELS.items()} for g,mod in(('filmreader','film_reader'),('extras','booth_extras'))})

def run_reelview(watch:dict,targets:list,readings:dict=None)->dict:
    """The lines of one cassette. Slow (about 90 s): run it as a job. targets = [{id, slot, max_chars, max_words, scenes:[scene dicts]}]."""
    def go():
        o=R.graph.invoke(dict(targets=targets,trace=[],**(dict(readings=readings) if readings else {})),{"recursion_limit":40}); slot={t['id']:t['slot'] for t in targets}
        card=lambda i,l: dict(id=i,slot=slot.get(i),line=l.get('line'),stat=l.get('stat'),unit=l.get('unit'),footing=l.get('footing'),proof=l.get('proof') or [],
                              overdub=l.get('footing') in('seen','mixed','unclear'))     # a guessed line invites the viewer's Overdub
        missing=[t['id'] for t in targets if t['id'] not in o['lines'] and t['id'] not in o['issues']]      # a missing line is already in issues ('no line written'): list it once
        return dict(shown=[card(i,l) for i,l in o['lines'].items() if i not in o['issues']],
                    withheld=[dict(id=i,slot=slot.get(i),why=o['issues'][i],draft=(o['lines'].get(i) or {}).get('line')) for i in o['issues']]+[dict(id=i,slot=slot.get(i),why=['no line came back']) for i in missing],
                    rewrites=o.get('round'),readings=o.get('readings'))
    return _call([(R.bind,watch)],go)

def booth_ask(question:str,scope:str,watch:dict=None,rack:dict=None)->dict:
    """One Booth question, answered as a CritAIque. scope 'watch' needs watch (the cassette the Booth is attached to); scope 'rack' needs rack."""
    q=(question or '').strip()
    if not q or len(q)>400: raise ValueError('question must be 1 to 400 characters')
    if scope not in('watch','rack'): raise ValueError('scope is "watch" or "rack"')
    if (watch if scope=='watch' else rack) is None: raise ValueError(f'scope "{scope}" needs its data')
    def go():
        if scope=='watch':
            o=C.ask(V.fence(q)); x=o.get('out') or {}
            ev=[dict(scene=C.SC[p]['label'],scene_id=p,at=C.SC[p]['t0']) for p in (x.get('proof') or []) if p in C.SC]
        else:
            o=G.ask(V.fence(q)); x=o.get('out') or {}; ev=x.get('evidence') or []
        ok=not o.get('issues') and bool(x.get('line'))
        ans=dict(action=x.get('action'),line=x.get('line'),stat=x.get('stat'),unit=x.get('unit'),evidence=ev,note=x.get('note'))
        return dict(question=q,scope=scope,kind=o.get('kind'),shown=ans if ok else None,withheld=None if ok else dict(why=o.get('issues') or ['no answer came back']),
                    tool_calls=o.get('calls'),rewrites=o.get('round'))
    return _call([(R.bind,watch)] if scope=='watch' else [(K.bind,rack)],go)

def _lines(o): return dict(shown=o['out'] if not o['open_issues'] and o['out'] else None,withheld=(o['open_issues'] or ['no line came back']) if (o['open_issues'] or not o['out']) else None,rewrites=o['rounds']-1)
def rack_lines(rack:dict)->dict:
    """The Room's one line above the Rack."""
    return _call([(K.bind,rack)],lambda:_lines(G.rack_one_liner()))
def splice_lines(rack:dict,film:str)->dict:
    """House lines for one Splice Watch: headline, Sync and Async lines, and one SpliceCast question per person."""
    if film not in {s['film'] for s in rack['splices']}: raise KeyError(film)
    return _call([(K.bind,rack)],lambda:_lines(G.splice_lines(film)))
def history(rack:dict)->dict:
    """Viewer history as places and counts. Plain code, no model: what the agents read."""
    return _call([(K.bind,rack)],K.ledger)
def splice_marks(rack:dict,film:str)->dict:
    """Syncs, Asyncs and all-still stretches of one Splice Watch. Plain code, no model."""
    return _call([(K.bind,rack)],lambda:K.splice_marks(film))

def mixtapes(rack:dict)->dict:
    """Booth Mixtapes: up to three tapes cut by code from the Rack (long holds, a rise before the words, endings), each titled by the Writer."""
    import booth_extras as X
    def go():
        o=X.mixtapes(); return dict(shown=o['out'],withheld=None,rewrites=max(o['rounds']-1,0),note=o.get('note'))
    return _call([(K.bind,rack)],go)
def pencil_call(rack:dict,film:dict)->dict:
    """Before you watch: where a film not yet watched holds the kinds of scene that have held this viewer before. film = {title, min, scenes:[{start, label, film_side}]}."""
    import booth_extras as X
    def go():
        o=X.pencil_call(film); return dict(shown=o['out'],withheld=None)
    return _call([(K.bind,rack)],go)
def suggest_next(rack:dict,candidates:list)->dict:
    """Suggest my next: up to three films not on the Rack, ranked by the kinds of scene that held this viewer in two films or more.
    candidates = [{id, title, year, overview, genres, via, vote}] (the backend fetches them from TMDB). Reasons are written by code from counts."""
    import booth_extras as X
    def go():
        o=X.suggest_next(candidates); return dict(shown=o['out'],withheld=o['open_issues'] or None)
    return _call([(K.bind,rack)],go)
def read_film(srt_text:str,title:str,runtime_min:int=None)->dict:
    """Subtitle text (SRT or VTT) in, scene map out. About 20 to 60 s for a feature. The backend fetches the file; this never touches the network for it."""
    import film_reader as F
    def go(): return F.read_film(srt_text,title,runtime_min)
    return _call([],go)
def introspect_next(watch:dict,turns:list=(),covered:list=())->dict:
    """The next Introspect question. turns = [{q, a, declined}] so far; covered = scene ids already asked or spoken about. The caller holds the state."""
    def go():
        o=I.next_question([({**t,'a':V.fence(V.unfence(t['a']))} if isinstance(t,dict) and isinstance(t.get('a'),str) and t['a'].strip() else t) for t in turns],list(covered))
        if o.get('done'): return dict(done=True,question=None)
        if o.get('issues'): return dict(done=False,question=None,withheld=o['issues'])     # end the Introspect here; never ask an uncleared question
        t=o.get('target') or {}
        return dict(done=False,question=o['question'],about=t.get('label'),asked_scenes=(t.get('span') or ([t['scene']] if t else [])),number=len(turns)+1,of_at_most=I.MAXQ)
    return _call([(R.bind,watch)],go)
def introspect_answer(watch:dict,answer:str,asked_scenes:list=(),covered:list=())->dict:
    """Map one answer to scenes. Returns the new covered list and the Spoken entries to store (the viewer's exact words)."""
    def go():
        sc,dec=I.attribute(V.fence(answer))
        return dict(scenes=sc,declined=dec,covered=sorted(set(covered)|set(asked_scenes)|set(sc)),spoken=[dict(scene_id=s,scene=I.SC[s]['label'],words=answer) for s in sc])
    return _call([(R.bind,watch)],go)
