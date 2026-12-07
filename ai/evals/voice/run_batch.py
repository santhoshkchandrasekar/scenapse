"""python3 voice/run_batch.py <label> <provider> <model> <prompt file>  (from evals/). Whole cassette in one call; writes runs/<label>/writer.json in the usual shape."""
import json,sys,os,time
sys.path.insert(0,'.')
import run
from common import load,public,parse
label,prov,model,pf=sys.argv[1:5]
cases=[public('writer',c) for c in load('writer')]
t0=time.time(); txt,i,o=run.P[prov](model,open(pf).read(),json.dumps(dict(cases=cases)))
ms=int((time.time()-t0)*1000); d=parse(txt) or {}
by={l.get('id'):l for l in d.get('lines',[])}
os.makedirs(f'runs/{label}',exist_ok=True)
json.dump(dict(model=model,provider=prov,batch=True,ms=ms,in_tok=i,out_tok=o,cases={c['id']:dict(out=by.get(c['id']),raw=None,ms=ms,in_tok=i,out_tok=o) for c in cases}),open(f'runs/{label}/writer.json','w'),indent=1)
print(label,len(by),'lines',ms,'ms')
