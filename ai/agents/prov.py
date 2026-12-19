"""Provenance: what made one AI result. The worker attaches it to every result, and the backend stores it next to every
output it keeps (REelVIEW lines, Introspect questions and scene maps, CritAIque answers, Rack and Splice lines, Mixtapes,
Film Reader maps), so any line a viewer saw can be traced to the exact prompts, models, code and input that made it.

  {"schema": 1, "fn": "run_reelview", "graph": "reelview",
   "ai": "ai-core/2", "gate": "voice-gate/4",                 hand-set version names (api.VERSION, voice_gate.VERSION)
   "graph_sha": "...", "code_sha": "...",                     hash of the graph's source; the AI release (= /api/version "ai")
   "commit": "915ecb4",                                       the deployed commit, when the host says (SCENAPSE_COMMIT)
   "prompt_sha": "...", "prompts": {"ANALYST": "...", ...},   hash of each prompt text the graph uses, and of all of them
   "models": {"analyst": "openai:gpt-6.2-sol", ...},          the model set for every role (after SCENAPSE_MODEL_* overrides)
   "called": {"reelview.writer": "gpt-6.2-astra", ...},       the roles that really made a call in this run, and their model
   "input_sha": "...",                                        hash of the exact arguments (canonical JSON)
   "image": "registry.fly.io/scenapse:deployment-..."}        the deployed image, when the host says (FLY_IMAGE_REF)

Hashes (code_sha aside: 8, to match /api/version) are the first 12 hex characters of SHA-256. They change exactly when the text changes, so nobody has to remember
to bump a version number. Hand-set names stay for people; the hashes are the truth."""
import hashlib,json,os,glob

HERE=os.path.dirname(os.path.abspath(__file__))
SCHEMA=1
# function -> (graph name used for model ids, the module that holds its prompts and model table)
FNS=dict(run_reelview=('reelview','reelview_graph'),rack_lines=('rack','rack_graph'),splice_lines=('rack','rack_graph'),
         mixtapes=('extras','booth_extras'),pencil_call=('extras','booth_extras'),read_film=('filmreader','film_reader'),
         introspect_next=('introspect','introspect_graph'),introspect_answer=('introspect','introspect_graph'),
         introspect_turn=('introspect','introspect_graph'),history=('rack','rack'),splice_marks=('rack','rack'))

def sha(b):
    if isinstance(b,str): b=b.encode('utf-8')
    return hashlib.sha256(b).hexdigest()[:12]

def input_sha(args):
    """Same arguments, same hash, whatever order the keys came in."""
    return sha(json.dumps(args,sort_keys=True,separators=(',',':'),ensure_ascii=False,default=str))

_cache={}
def _src(mod):
    k=('src',mod)
    if k not in _cache:
        try: _cache[k]=sha(open(os.path.join(HERE,mod+'.py'),'rb').read())
        except OSError: _cache[k]=None
    return _cache[k]

def code_sha():
    """The AI release: the same number GET /api/version shows as "ai" (backend/version_api.py). First 8 hex of SHA-256 over
    every file in ai/agents/*.py and ai/evals/prompts/*.md, each as its path under ai/, a zero byte, its text with CRLF made
    LF, a zero byte. Keep the two in step: one number for the same code everywhere."""
    if 'code' not in _cache:
        ai=os.path.abspath(os.path.join(HERE,'..'))
        files=sorted(glob.glob(os.path.join(ai,'agents','*.py'))+glob.glob(os.path.join(ai,'evals','prompts','*.md')))
        h=hashlib.sha256()
        for f in files:
            rel=os.path.relpath(f,ai).replace(os.sep,'/')
            h.update(rel.encode()+b'\0'+open(f,'rb').read().replace(b'\r\n',b'\n')+b'\0')
        _cache['code']=h.hexdigest()[:8]
    return _cache['code']

def prompts(mod):
    """Every prompt text a graph module holds: module-level strings with an upper-case name, 200 characters or more.
    The outside-text rule (voice_gate.GUARD) is added to every system prompt, so it is part of every graph's set."""
    k=('prompts',mod)
    if k not in _cache:
        import importlib, voice_gate as V
        m=importlib.import_module(mod)
        p={n:sha(v) for n,v in sorted(vars(m).items()) if n.isupper() and isinstance(v,str) and len(v)>=200}
        p['GUARD']=sha(V.GUARD)
        _cache[k]=p
    return _cache[k]

def models(graph,mod):
    import importlib, reelview_graph as R
    m=importlib.import_module(mod)
    table=R.CFG if mod=='reelview_graph' else getattr(m,'MODELS',None) or {}
    return {r:':'.join(R.model_for(graph,r,d)) for r,d in table.items() if isinstance(d,tuple)}

def called(usage_summary):
    """{graph.role: model} for the calls this run really made (the usage tally notes each call's role)."""
    out={}
    for model,v in ((usage_summary or {}).get('by_model') or {}).items():
        for gr in v.get('roles') or []: out[gr]=model
    return dict(sorted(out.items()))

def describe(fn,args,usage_summary=None):
    """Provenance for one call of api.<fn>(**args). Never raises: a provenance problem must not lose a paid result."""
    try:
        import api, voice_gate as V
        graph,mod=FNS.get(fn,(None,None))
        if fn=='booth_ask': graph,mod=('critaique','critaique_graph') if (args or {}).get('scope')=='watch' else ('rack','rack_graph')
        ps=prompts(mod) if mod else {}
        return dict(schema=SCHEMA,fn=fn,graph=graph,ai=getattr(api,'VERSION',None),gate=getattr(V,'VERSION',None),
                    graph_sha=_src(mod) if mod else None,code_sha=code_sha(),
                    prompt_sha=sha(json.dumps(ps,sort_keys=True)) if ps else None,prompts=ps,
                    models=models(graph,mod) if mod and mod!='rack' else {},called=called(usage_summary),
                    input_sha=input_sha(args or {}),commit=(os.environ.get('SCENAPSE_COMMIT') or '')[:7] or None,image=os.environ.get('FLY_IMAGE_REF') or None,
                    fake=bool(os.environ.get('SCENAPSE_AI_FAKE')) or None)
    except Exception as e:
        return dict(schema=SCHEMA,fn=fn,error=f'{type(e).__name__}: {e}'[:200],input_sha=input_sha(args or {}))
