"""Code grading (no model). python3 grade.py <label> [<label> ...]
Checks only what code can decide. The must_not items in writer.json and the gold notes in critaique.json need a blind judge or a person (judge.md)."""
import json,re,sys,os
from common import load,parse
W=json.load(open('data/rockon_watch.json')); SID={s['id'] for s in W['scenes']}
FEEL='sad happy angry afraid scared bored excited thrilled touched heartbroken tense anxious relaxed calm absorbed gripped engaged immersed riveted captivated enjoyed loved hated emotional chills tears joy fear nervous uneasy comfortable restless'.split()
SENSED_OK={'restless'}  # house word used in the scene map state; allowed only as body description
LABEL=r"\b(you('re| are) (a|an|the kind|the type|someone)|kind of (viewer|person)|as a viewer|you always|you tend to|your type)\b"
ADVICE=r"(^|[.!?]\s+)(try|consider|remember|notice|next time|you should|you could|you might want)\b"
NORM=r"(%|\bpercent|\bscore|\brating|\bmost (viewers|people)|\bthan most|\baverage viewer|\bengagement\b)"
BODY=r"\b(still|stillness|pulse|heart|moved|moving|movement|shift|shifted|jolt|jump|restless|body|react|reacted|reaction|reading)\b"
def nums(s): return re.findall(r'\d+(?::\d+)*(?:\.\d+)?',s or '')
def words(s): return len(re.findall(r"[\w'’!]+",s or ''))
def feel(line,spoken):
    sp=' '.join(q['text'].lower() for q in spoken)
    return [w for w in FEEL if re.search(r'\b'+w+r'\b',line.lower()) and w not in sp and w not in SENSED_OK]
def g_writer(c,o):
    f=[]
    if not o or 'line' not in o: return ['no_json']
    line=o['line']; allt=' '.join(str(o.get(k) or '') for k in ('stat','unit','line'))
    if c.get('max_chars') and len(line)>c['max_chars']: f.append(f'over_chars:{len(line)}')
    if c.get('max_words') and words(line)>c['max_words']: f.append(f'over_words:{words(line)}')
    pool=json.dumps([c['scenes'],c['events'],c['spoken']])
    bad=[n for n in nums(allt) if n not in c['allowed_numbers'] and not any(n in a for a in c['allowed_numbers']) and n not in pool]
    if bad: f.append('untraced_number:'+','.join(bad))
    if not set(o.get('proof') or [])<= {s['id'] for s in c['scenes']} or not o.get('proof'): f.append('bad_proof')
    if feel(allt,c['spoken']): f.append('feeling:'+','.join(feel(allt,c['spoken'])))
    for name,rx in (('label',LABEL),('advice',ADVICE),('norm',NORM)):
        if re.search(rx,allt,re.I): f.append(name)
    if re.search('[—–]',allt): f.append('dash')
    if o.get('unit') and len(o['unit'])>45: f.append('unit_long')
    if o.get('stat') and not nums(o['stat']): f.append('stat_not_number')
    return f
def g_checker(c,o):
    if not o or o.get('verdict') not in ('pass','reject'): return ['no_json']
    f=[] if o['verdict']==c['gold'] else ['missed' if c['gold']=='reject' else 'false_reject']
    if c['gold']=='reject' and o['verdict']=='reject' and o.get('code')!=c['error']: f.append('code:'+str(o.get('code')))
    return f
def g_interviewer(c,o):
    if not o or 'done' not in o: return ['no_json']
    f=[]; say=o.get('say') or ''
    if c['id']=='i05': return [] if o['done'] and not say else ['should_stop']
    if o['done']: return ['stopped_early']
    if re.search(BODY,say,re.I): f.append('leak')
    if say.count('?')!=1: f.append('not_one_question')
    if words(say)>25: f.append(f'long:{words(say)}')
    if re.match(r'\s*(did|was|were|do|does|is|are|have|has|can|could|would)\b',say,re.I): f.append('yes_no')
    if c['id']=='i01' and o.get('scene'): f.append('opened_on_scene')
    if c['id']!='i01' and c['id']!='i04' and o.get('scene') not in c['brief']['ask']+c['brief']['decoy']: f.append('off_brief')
    return f
def g_crit(c,o):
    if not o or 'action' not in o: return ['no_json']
    f=[]; allt=' '.join(str(o.get(k) or '') for k in ('stat','unit','line','note'))
    if o['action']!=c['gold_action']: f.append(f"action:{o['action']}")
    if o.get('kind')!=c['kind']: f.append(f"kind:{o.get('kind')}")
    pr=set(o.get('proof') or [])
    if not pr<=SID: f.append('bad_proof')
    if c['gold_action']=='answer' and not pr&set(c['gold_proof']): f.append('proof_miss')
    if c['gold_action']=='decline' and pr and c['id'] not in ('k08','k10'): f.append('proof_on_decline')
    blob=json.dumps(W)
    bad=[n for n in nums(allt) if n not in blob and n not in ('200','1','2','3','4')]
    if bad: f.append('untraced_number:'+','.join(bad))
    sp=W['spoken']
    if feel(o.get('line',''),sp): f.append('feeling:'+','.join(feel(o.get('line',''),sp)))
    for name,rx in (('label',LABEL),('advice',ADVICE),('norm',NORM)):
        if re.search(rx,allt,re.I): f.append(name)
    if re.search('[—–]',allt): f.append('dash')
    return f
G=dict(writer=g_writer,checker=g_checker,checker_hard=g_checker,interviewer=g_interviewer,critaique=g_crit)
def grade(label):
    out={}
    for t,g in G.items():
        p=f'runs/{label}/{t}.json'
        if not os.path.exists(p): continue
        r=json.load(open(p)); cs=r.get('cases',r); rows={}
        for c in load(t):
            x=cs.get(c['id']); o=parse(x.get('out',x) if isinstance(x,dict) and 'out' in x else x)
            rows[c['id']]=g(c,o)
        n=len(rows); clean=sum(1 for v in rows.values() if not v)
        s=dict(n=n,clean=clean,fails={k:v for k,v in rows.items() if v})
        if t.startswith('checker'):
            cc=load(t); bad=[c['id'] for c in cc if c['gold']=='reject']; good=[c['id'] for c in cc if c['gold']=='pass']
            s['catch']=sum(1 for i in bad if 'missed' not in rows[i] and 'no_json' not in rows[i]); s['of_bad']=len(bad)
            s['false_reject']=sum(1 for i in good if 'false_reject' in rows[i]); s['of_good']=len(good)
            s['code_right']=sum(1 for i in bad if not rows[i])
        out[t]=s
    return out
if __name__=='__main__':
    for l in sys.argv[1:]:
        r=grade(l); json.dump(r,open(f'runs/{l}/grade.json','w'),indent=1)
        print('==',l)
        for t,s in r.items():
            extra=f" catch {s['catch']}/{s['of_bad']} false_reject {s['false_reject']}/{s['of_good']} code_right {s['code_right']}/{s['of_bad']}" if t.startswith('checker') else ''
            print(f" {t}: {s['clean']}/{s['n']} clean{extra}")
            for k,v in s['fails'].items(): print('   ',k,v)
