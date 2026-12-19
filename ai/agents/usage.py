"""Token accounting and call traces. Every model call adds its tokens to the current api call's tally (returned as `usage`),
one record to the current call's trace (returned as `trace`: graph, role, model, when, how long, tokens, dollars, error),
and, when SCENAPSE_AI_USAGE_LOG names a file, one JSON line to that file.
Dollar cost uses PRICES (dollars per million tokens, input and output). A model with no listed price is NOT free: it is charged at DEFAULT_PRICE
and marked estimated, so a dollar ceiling built on these numbers errs on the side of stopping early.
SCENAPSE_AI_RUN_CAP_USD (evals and CI only): once this process has spent that much, the next model call is refused with OverBudget
before it is sent. The server does not set it: its ceiling is per day, in the backend (guard_api)."""
import json,os,time,threading
from contextvars import ContextVar
from langchain_core.callbacks import BaseCallbackHandler
PRICES={'gpt-6.2-sol':(2.0,10.0),          # OpenAI pricing page, Standard tier, read Dec 6 2026
        'gpt-6.2-astra':(8.0,40.0)}        # OpenAI pricing page, Standard tier, stored copy of Dec 6 2026, read Dec 7 through a page summary: confirm by eye
# gemini-3.8-flash and gemini-3.5-flash-lite were NOT on Google's Gemini API pricing page when it was read on Dec 7 2026, so they fall to the default.
DEFAULT_PRICE=(2.0,10.0)                   # the gpt-6.2-sol rate; above the listed gemini-3.5-flash rate (1.50 / 9.00) on the same page
TALLY=ContextVar('usage_tally',default=None); TRACE=ContextVar('usage_trace',default=None); _lock=threading.Lock()
TRACE_MAX=200                              # calls kept per api call; a runaway loop cannot fill the database
RUN_CAP=float(os.environ.get('SCENAPSE_AI_RUN_CAP_USD') or 0)
SPENT=[0.0]                                # this process, all calls (for RUN_CAP)
class OverBudget(RuntimeError):
    """The run's dollar cap (SCENAPSE_AI_RUN_CAP_USD) is reached: no more model calls in this process."""
def start():
    t={}; TALLY.set(t); TRACE.set([]); return t
def trace():
    """The current call's trace so far (the list itself: graph threads append to it)."""
    return TRACE.get()
def summary(t):
    out=dict(calls=sum(v['calls'] for v in t.values()),by_model=t); known=[v['usd'] for v in t.values() if not v.get('estimated')]
    out['usd_known']=round(sum(known),4) if known else None; out['unpriced_models']=[m for m,v in t.items() if v.get('estimated')]
    out['usd_estimated']=round(sum(v['usd'] for v in t.values() if v.get('estimated')),4); out['usd_total']=round(sum(v['usd'] for v in t.values()),4); return out
def _err(e):
    t=(type(e).__name__+': '+str(e)).replace('\n',' ')
    return t[:160]
class Meter(BaseCallbackHandler):
    def __init__(s,graph,role,model):
        s.graph,s.role,s.model=graph,role,model; s.t0={}
        s.raise_error=bool(RUN_CAP)        # only then may on_llm_start stop a call (OverBudget); otherwise a meter never breaks one
    def _begin(s,run_id):
        if RUN_CAP and SPENT[0]>=RUN_CAP: raise OverBudget(f'run cap reached: ${SPENT[0]:.3f} of ${RUN_CAP}')
        s.t0[run_id]=time.time()
    def on_llm_start(s,serialized,prompts,run_id=None,**kw): s._begin(run_id)
    def on_chat_model_start(s,serialized,messages,run_id=None,**kw): s._begin(run_id)
    def _record(s,rec):
        tr=TRACE.get()
        if tr is not None and len(tr)<TRACE_MAX:
            with _lock: tr.append(rec)
        f=os.environ.get('SCENAPSE_AI_USAGE_LOG')
        if f:
            try:
                with _lock, open(f,'a') as h: h.write(json.dumps(dict(at=time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime(rec['at_ms']/1000)),**{k:v for k,v in rec.items() if k!='at_ms'}))+'\n')
            except OSError: pass
    def on_llm_end(s,response,run_id=None,**kw):
        t0=s.t0.pop(run_id,None); ms=int((time.time()-t0)*1000) if t0 else None
        try:
            u=getattr(response.generations[0][0].message,'usage_metadata',None) or {}
            i,o=int(u.get('input_tokens') or 0),int(u.get('output_tokens') or 0)
        except Exception: return
        est=s.model not in PRICES; p=PRICES.get(s.model,DEFAULT_PRICE); usd=round((i*p[0]+o*p[1])/1e6,5)
        with _lock: SPENT[0]+=usd
        t=TALLY.get()
        if t is not None:
            with _lock:
                v=t.setdefault(s.model,dict(calls=0,input_tokens=0,output_tokens=0,usd=0.0,**(dict(estimated=True) if est else {})))
                v['calls']+=1; v['input_tokens']+=i; v['output_tokens']+=o
                v['usd']=round(v['usd']+usd,5)
                gr=f'{s.graph}.{s.role}'
                if gr not in v.setdefault('roles',[]): v['roles'].append(gr)
        s._record(dict(at_ms=int((t0 or time.time())*1000),graph=s.graph,role=s.role,model=s.model,input_tokens=i,output_tokens=o,usd=usd,estimated=est,ms=ms))
    def on_llm_error(s,error,run_id=None,**kw):
        t0=s.t0.pop(run_id,None); ms=int((time.time()-t0)*1000) if t0 else None
        s._record(dict(at_ms=int((t0 or time.time())*1000),graph=s.graph,role=s.role,model=s.model,input_tokens=0,output_tokens=0,usd=0.0,estimated=False,ms=ms,error=_err(error)))
