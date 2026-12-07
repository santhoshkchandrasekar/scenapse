import json,re
GOLD={'writer':('allowed_numbers','must_not','gist'),'checker':('gold','error'),'checker_hard':('gold','error'),'interviewer':('gold',),'critaique':('gold_action','gold_proof','gold','kind'),'classify':('kind','src')}
def load(task): return json.load(open(f'tasks/{task}.json'))
def public(task,case):
    c={k:v for k,v in case.items() if k not in GOLD[task]}
    if task=='critaique': c['rack']=dict(watches=[json.load(open('data/rockon_watch.json'))],splices=[],world_open=False)
    return c
def parse(txt):
    if isinstance(txt,dict): return txt
    m=re.search(r'\{.*\}',txt or '',re.S)
    try: return json.loads(m.group(0)) if m else None
    except Exception: return None
