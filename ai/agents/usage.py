"""Token accounting. Every model call adds its tokens to the current api call's tally (returned as `usage`), and, when SCENAPSE_AI_USAGE_LOG
names a file, appends one JSON line per call. Dollar cost is computed only for models whose price is listed in PRICES (dollars per million tokens)."""
import json,os,time,threading
from contextvars import ContextVar
from langchain_core.callbacks import BaseCallbackHandler
PRICES={'gpt-6.2-sol':(2.0,10.0)}          # verified Dec 6 2026 on OpenAI's pricing page; add others only when checked
TALLY=ContextVar('usage_tally',default=None); _lock=threading.Lock()
def start(): t={}; TALLY.set(t); return t
def summary(t):
    out=dict(calls=sum(v['calls'] for v in t.values()),by_model=t); known=[v['usd'] for v in t.values() if v.get('usd') is not None]
    out['usd_known']=round(sum(known),4) if known else None; out['unpriced_models']=[m for m,v in t.items() if v.get('usd') is None]; return out
class Meter(BaseCallbackHandler):
    def __init__(s,graph,role,model): s.graph,s.role,s.model=graph,role,model
    def on_llm_end(s,response,**kw):
        try:
            u=getattr(response.generations[0][0].message,'usage_metadata',None) or {}
            i,o=int(u.get('input_tokens') or 0),int(u.get('output_tokens') or 0)
        except Exception: return
        p=PRICES.get(s.model); usd=round((i*p[0]+o*p[1])/1e6,5) if p else None
        t=TALLY.get()
        if t is not None:
            with _lock:
                v=t.setdefault(s.model,dict(calls=0,input_tokens=0,output_tokens=0,usd=0.0 if p else None))
                v['calls']+=1; v['input_tokens']+=i; v['output_tokens']+=o
                if p: v['usd']=round(v['usd']+usd,5)
        f=os.environ.get('SCENAPSE_AI_USAGE_LOG')
        if f:
            with _lock, open(f,'a') as h: h.write(json.dumps(dict(at=time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime()),graph=s.graph,role=s.role,model=s.model,input_tokens=i,output_tokens=o,usd=usd))+'\n')
