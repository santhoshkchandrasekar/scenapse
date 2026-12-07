"""python3 voice/build_sheet.py <round, e.g. v4>  (run from evals/, needs OPENAI_API_KEY)
Checks runs/<round>-<model>/writer.json with prompts/checker_<round>.md on gpt-6.2-astra, then rebuilds the blind sheet from lines that pass."""
import json,sys,re,random
sys.path.insert(0,'.')
from run import openai
from common import parse
R=sys.argv[1]
W=json.load(open('tasks/writer.json')); ck=json.load(open('tasks/checker.json'))[0]['evidence']['watch_facts']
sysm=open(f'prompts/checker_{R}.md').read(); res={}
models=['gemini-3.8-flash','gemini-4-carbon','gpt-6.2-astra','gpt-6.2-sol']
runs={m:json.load(open(f'runs/{R}-{m}/writer.json'))['cases'] for m in models}
for m in models:
    res[m]={}
    for c in W:
        case=dict(slot=c['slot'],out=runs[m][c['id']]['out'],evidence=dict(scenes=c['scenes'],spoken=c['spoken'],events=c['events'],rack_watches=1,watch_facts=ck))
        try: v=parse(openai('gpt-6.2-astra',sysm,json.dumps(case))[0])
        except Exception as e: v={'verdict':'ERR','why':str(e)}
        res[m][c['id']]=v
        if v.get('verdict')!='pass': print(m,c['id'],v.get('code'),'|',v.get('why'))
    print(m,sum(1 for v in res[m].values() if v.get('verdict')=='pass'),'/10 pass')
json.dump(res,open(f'runs/{R}-checker-astra.json','w'),indent=1)
CTX=json.load(open('voice/contexts.json'))
h=open('voice/writer-blind-sheet.html').read()
mm=re.search(r'const CASES=(.*?);\nlet S',h,re.S)
random.seed(R); key={}; cases=[]
for c in W:
    cid=c['id']; seen={}
    for m in models:
        if res[m][cid].get('verdict')!='pass': continue
        o=runs[m][cid]['out'] or {}
        seen.setdefault((o.get('line') or '').strip().lower(),dict(stat=o.get('stat') or '',unit=(o.get('unit') or '') if o.get('stat') else '',line=o.get('line') or '',models=[]))['models'].append(m)
    opts=list(seen.values()); random.shuffle(opts)
    if not opts: continue
    key[cid]={chr(65+i):o['models'] for i,o in enumerate(opts)}
    cases.append(dict(id=cid,slot=CTX[cid]['slot'],ctx=CTX[cid]['ctx'],opts=[dict(k=chr(65+i),stat=o['stat'],unit=o['unit'],line=o['line']) for i,o in enumerate(opts)]))
json.dump(dict(round=R,order=[c['id'] for c in cases],key=key),open(f'voice/blind_key_{R}.json','w'),indent=1)
h=h[:mm.start(1)]+json.dumps(cases,ensure_ascii=False)+h[mm.end(1):]
h=re.sub(r"'wbs\w+'","'wbs"+R+"'",h)
h=re.sub(r"\d+ of \d+ picked</span>",f"0 of {len(cases)} picked</span>",h)
open('voice/writer-blind-sheet.html','w').write(h)
print([(c['id'],len(c['opts'])) for c in cases])
