"""Viewer history and Splicer: plain code, no model. Turns minute-by-minute Watches into places and counts the agents read through tools.
Data: data/v3_sample_rack.json (V3's made-up sample Rack: 4 films, each a Splice Watch with 'You' in it). Same shape a real server export should take.
Nothing here stores a type, a trait or a score for a person: only where, how long, who, and what was said."""
import json,os
HERE=os.path.dirname(os.path.abspath(__file__))
from ctx import Bound
D=Bound('rack'); FILMS=Bound('films'); SPLICES=Bound('splices')
def fence_rack(rack):
    """A copy of the Rack with each person's words fenced and labelled with their name, and names made safe. Idempotent."""
    import voice_gate as V
    r=dict(rack); sp=[]
    for s in rack.get('splices') or []:
        s=dict(s); ppl=[]
        for p in s.get('people') or []:
            p=dict(p); p['name']=V.clean_name(p.get('name'))
            p['says']=[{**q,'q':V.fence(V.unfence(q.get('q') or ''),p['name'])} for q in (p.get('says') or [])]
            ppl.append(p)
        s['people']=ppl; sp.append(s)
    r['splices']=sp; return r
def bind(rack):
    """Bind one viewer's Rack (the shape of data/v3_sample_rack.json) for the current call."""
    rack=fence_rack(rack); D.set(rack); FILMS.set(rack['films']); SPLICES.set({s['film']:s for s in rack['splices']})
def sample(): return json.load(open(os.path.join(HERE,'data','v3_sample_rack.json')))
UP=.55; STILL=.05
def clock(m): return f"{int(m)//60}:{int(m)%60:02d}"
def scene_at(film,m):
    s=FILMS[film]['scenes'][0]
    for c in FILMS[film]['scenes']:
        if c['start']<=m: s=c
    return s['label']
def no_place(film,m):
    """True where a minute cannot carry a line: the credits, or a minute with no scene."""
    s=None
    for c in FILMS[film]['scenes']:
        if c['start']<=m: s=c
    return bool(s and s.get('credits'))
def scene_span(film,label):
    sc=FILMS[film]['scenes']
    for i,c in enumerate(sc):
        if c['label']==label: return c['start'],(sc[i+1]['start'] if i+1<len(sc) else FILMS[film]['min'])
def runs(flags,minlen):
    out=[];a=None
    for i,f in enumerate(list(flags)+[False]):
        if f and a is None: a=i
        if not f and a is not None:
            if i-a>=minlen: out.append((a,i-1))
            a=None
    return out
def peaks(p,film):
    """Clean rises: minutes where movement or pulse is clearly up, merged within 3 minutes."""
    M=FILMS[film]['min']; v=[max(p['mv'][i],p['pu'][i]) for i in range(M)]
    out=[]
    for i in range(1,M-1):
        if no_place(film,i): continue
        if i in (p.get('shift') or ()): continue          # the viewer changed position: the film gets no credit
        if v[i]>=UP and v[i]>=v[i-1] and v[i]>=v[i+1]:
            if out and i-out[-1]['m']<=3:
                if v[i]>out[-1]['v']: out[-1]=dict(m=i,v=v[i])
            else: out.append(dict(m=i,v=v[i]))
    return [dict(minute=o['m'],at=clock(o['m']),scene=scene_at(film,o['m'])) for o in out]
def holds(p,film,minlen=5):
    return [h for h in _holds(p,film,minlen) if not no_place(film,(h['start']+h['end'])//2)]
def _holds(p,film,minlen=5):
    return [dict(from_=clock(a),to=clock(b),minutes=b-a+1,scene=scene_at(film,(a+b)//2),start=a,end=b) for a,b in runs([0<=x<STILL for x in p['mv'][:FILMS[film]['min']]],minlen)]      # a negative minute has no record
def drifts(p,film,minlen=4):
    return [dict(from_=clock(a),to=clock(b),minutes=b-a+1,scene=scene_at(film,(a+b)//2),start=a,end=b) for a,b in runs([x>=.3 for x in p['mv'][:FILMS[film]['min']]],minlen)]
def person(film,name='You'):
    return next(p for p in SPLICES[film]['people'] if (p['you'] if name=='You' else p['name']==name))
def watch_summary(film,name='You'):
    p=person(film,name); h=holds(p,film); r=peaks(p,film); d=drifts(p,film)
    said=[dict(at=clock(s['m']),scene=scene_at(film,s['m']),words=s['q']) for s in (p.get('says') or [])]
    spoke={s['scene'] for s in said}
    marked={x['scene'] for x in h}|{x['scene'] for x in r}
    return dict(film=FILMS[film]['title'],film_id=film,minutes=FILMS[film]['min'],watched=SPLICES[film]['date'],where=SPLICES[film]['place'],with_=[q['name'] for q in SPLICES[film]['people'] if not q['you']],
        scenes=[c['label'] for c in FILMS[film]['scenes']],held=[{k:v for k,v in x.items() if k not in('start','end')} for x in h],reactions=r,drifted=[{k:v for k,v in x.items() if k not in('start','end')} for x in d],
        said=said,unsaid_scenes=sorted(marked-spoke))
def ledger():
    """The Viewer history: every Watch on the Rack reduced to places and counts."""
    W=[watch_summary(f) for f in SPLICES]
    allh=sorted([dict(film=w['film'],**h) for w in W for h in w['held']],key=lambda x:-x['minutes'])
    return dict(watches_on_rack=len(W),films=[w['film'] for w in W],longest_holds=allh[:6],hold_count=len(allh),
        reactions=[dict(film=w['film'],**r) for w in W for r in w['reactions']],
        endings=[dict(film=w['film'],reaction_in_last_10_min=any(r['minute']>=w['minutes']-10 for r in w['reactions'])) for w in W],
        said=[dict(film=w['film'],**s) for w in W for s in w['said']],unsaid=[dict(film=w['film'],scenes=w['unsaid_scenes']) for w in W],
        note=None if any(p.get('shift') is not None for s in SPLICES.values() for p in s['people']) else 'no seat-shift flags in this data, so reactions cannot be cleared of position changes')
# ---------- Splicer ----------
def up(p,m): return m not in (p.get('shift') or ()) and max(p['mv'][m],p['pu'][m])>=UP   # a minute with a seat shift is never a rise
def still_around(p,m,w=2): return all(0<=p['mv'][i]<STILL for i in range(max(0,m-w),min(len(p['mv']),m+w+1)))
def splice_marks(film,max_each=3):
    S=SPLICES[film]; P=S['people']; M=FILMS[film]['min']; syncs=[];asyncs=[]
    cr=[c['start'] for c in FILMS[film]['scenes'] if c.get('credits')]
    if cr: M=min(M,min(cr))          # nothing in the credits is a Sync or an Async
    m=1
    while m<M-1:
        who=[p['name'] for p in P if any(up(p,i) for i in range(max(0,m-1),min(M,m+2)))]
        if len(who)>=2 and any(up(p,m) for p in P):
            stillp=[p['name'] for p in P if p['name'] not in who and still_around(p,m)]
            rec=dict(at=clock(m),minute=m,scene=scene_at(film,m),rose=who,of=len(P))
            if stillp: asyncs.append(dict(rec,stayed_still=stillp))
            else: syncs.append(rec)
            m+=4; continue
        if len(who)==1 and up(next(p for p in P if p['name']==who[0]),m):
            stillp=[p['name'] for p in P if p['name'] not in who and still_around(p,m)]
            if stillp: asyncs.append(dict(at=clock(m),minute=m,scene=scene_at(film,m),rose=who,stayed_still=stillp,of=len(P))); m+=4; continue
        m+=1
    def dedupe(L):
        seen=set();out=[]
        for x in L:
            k=(x['scene'],tuple(x['rose']),tuple(x.get('stayed_still',[])))
            if k not in seen: seen.add(k); out.append(x)
        return out
    syncs=dedupe(syncs); asyncs=dedupe(asyncs)
    allstill=[dict(from_=clock(a),to=clock(b),minutes=b-a+1,scene=scene_at(film,(a+b)//2),kind='all still together') for a,b in runs([all(0<=p['mv'][i]<STILL for p in P) for i in range(M)],5)]
    syncs.sort(key=lambda x:-len(x['rose'])); asyncs.sort(key=lambda x:-(len(x['rose'])+len(x['stayed_still'])))
    said=[dict(who=p['name'],at=clock(s['m']),scene=scene_at(film,s['m']),words=s['q']) for p in P for s in (p.get('says') or [])]
    return dict(film=FILMS[film]['title'],film_id=film,when=S['date'],where=S['place'],people=[p['name'] for p in P],
        syncs=sorted(syncs[:max_each],key=lambda x:x['minute']),asyncs=sorted(asyncs[:max_each],key=lambda x:x['minute']),still_together=allstill[:2],sync_count=len(syncs),async_count=len(asyncs),said=said,no_words=[p['name'] for p in P if not (p.get('says') or [])])
def sync_counts():
    """How often You rose with each other person, across every Splice Watch. Counts only."""
    c={}
    for f in SPLICES:
        for s in splice_marks(f,max_each=99)['syncs']:
            if 'You' in s['rose']:
                for n in s['rose']:
                    if n!='You': c.setdefault(n,[]).append(dict(film=FILMS[f]['title'],scene=s['scene'],at=s['at']))
    return {n:dict(count=len(v),where=v) for n,v in sorted(c.items(),key=lambda x:-len(x[1]))}
if __name__=='__main__':
    bind(sample())
    L=ledger(); print(json.dumps({k:L[k] for k in('watches_on_rack','films','hold_count','longest_holds','endings')},indent=1)[:1500])
    for f in SPLICES:
        s=splice_marks(f); print(f,'syncs',s['sync_count'],[ (x['at'],x['scene'],x['rose']) for x in s['syncs']],'\n   asyncs',s['async_count'],[(x['at'],x['scene'],x['rose'],x['stayed_still']) for x in s['asyncs']],'\n   still',s['still_together'])
    print(json.dumps(sync_counts())[:500])
