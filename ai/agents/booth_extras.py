"""Booth extras: Mixtapes and the pre-Watch call (the pencil guess). Shapes follow V3's house.html (MIX tracks, CALLS marks).
Code chooses every track and every mark from the Viewer history; a model only writes a Mixtape's title and sorts scenes into kinds.
Nothing here predicts a feeling: a pencil mark says "a kind of scene that has held you before sits here", with the count behind it."""
import json,re
from langchain_core.messages import SystemMessage as _SystemMessage,HumanMessage
import voice_gate as _VG
def SystemMessage(content):
    """Every system prompt carries the outside-text rule (voice_gate.GUARD)."""
    return _SystemMessage(content+_VG.GUARD)
import reelview_graph as R, rack as K, rack_graph as G
MODELS=dict(title=('openai','gpt-6.2-astra'),kinds=('gemini','gemini-3.5-flash-lite'),reader=('gemini','gemini-3.8-flash'))
def llm(k): return R.llm(k,'extras',MODELS[k])
def _me(f): return K.person(f,'You')
def _quote(f,a,b):
    q=[s for s in _me(f)['says'] if a-1<=s['m']<=b+1]; return q[0]['q'] if q else None
def _track(f,a,b,did,at=None): return dict(film=f,title=K.FILMS[f]['title'],a=a,b=b,at=at,scene=K.scene_at(f,(a+b)//2),did=did,quote=_quote(f,a,b))
# ---------- Mixtapes ----------
def cuts():
    """Three tapes cut by code from the Rack: the long holds, the places spoken about after the film had already caught the viewer, the endings."""
    still=[];before=[];last=[]
    for f in K.SPLICES:
        p=_me(f); M=K.FILMS[f]['min']; h=K.holds(p,f); pk=[x for x in K.peaks(p,f)]
        if h:
            x=max(h,key=lambda x:x['minutes']); still.append(_track(f,x['start'],x['end'],f"{x['minutes']} min"))
        for s in p['says']:
            early=[x for x in pk if 0<s['m']-x['minute']<=6]
            if early:
                x=early[-1]; before.append(_track(f,x['minute']-1,s['m']+1,f"{s['m']-x['minute']} min before the words",at=x['minute'])); break
        end=[x for x in pk if x['minute']>=M-10]
        if end: x=end[-1]; last.append(_track(f,max(0,x['minute']-2),min(M-1,x['minute']+2),f"{M-x['minute']} min from the end",at=x['minute']))
    return [dict(id=i,basis=b,tracks=t) for i,b,t in(('still','the longest hold in each film',still),('before','a rise that came before the viewer spoke of that place',before),('last','a rise in the last ten minutes',last)) if len(t)>=2]
TITLE="""You name Mixtapes for a film-watching app. A Mixtape is a handful of stretches cut from different films on one viewer's Rack, chosen by code for one shared reason (given as `basis`). For each tape return a title a person might hand-letter on a cassette.
Return JSON only: {"titles":[{"id","title"}]}
- 2 to 5 words. Built from what is in the tracks: scene names, film names, a count, or the viewer's own quoted words. No digits unless it is a count of tracks.
- Never a feeling, a mood, a label for the viewer, advice or a pun on a film title. Never the words moment, body, pulse, still, reaction. No first person, no dashes."""
def _title_ok(t,tape):
    iss=G.gate(t) ; iss=[i for i in iss if 'quoted' not in i]
    if not 2<=len(t.split())<=6: iss.append('code: 2 to 5 words')
    if re.search(r'\b(feel|feeling|felt|mood|heart|soul|you are|your type)\b',t,re.I): iss.append('code: feeling or label')
    return iss
def mixtapes():
    tapes=cuts()
    if not tapes: return dict(out=[],open_issues=[],rounds=0,note='fewer than two tracks for every tape')
    names={};iss={};r=0
    for r in range(2):
        ask=[dict(id=t['id'],basis=t['basis'],tracks=[dict(film=x['title'],scene=x['scene'],said=x['quote']) for x in t['tracks']],**({'sent_back_because':iss[t['id']],'your_last':names.get(t['id'])} if iss.get(t['id']) else {})) for t in tapes if t['id'] not in names or iss.get(t['id'])]
        d=R.pj(R.text(llm('title').invoke([SystemMessage(TITLE),HumanMessage(json.dumps(dict(tapes=ask)))]))) or {}
        for x in d.get('titles',[]):
            if x.get('id'): names[x['id']]=x.get('title') or ''
        iss={t['id']:_title_ok(names.get(t['id'],''),t) for t in tapes}; iss={k:v for k,v in iss.items() if v}
        if not iss: break
    fallback=dict(still='The long stretches',before='Before you said it',last='Endings')
    for t in tapes: t['title']=names[t['id']] if t['id'] in names and t['id'] not in iss else fallback[t['id']]; t['title_by']='writer' if t['title']!=fallback[t['id']] else 'fallback'
    return dict(out=tapes,open_issues=[],rounds=r+1)
# ---------- pre-Watch call ----------
KINDS=('talk','song','loud')
KIND="""Sort film scenes into kinds, from their names and descriptions only. Return JSON only: {"kinds":{scene key: "talk"|"song"|"loud"|"other"}}
talk = the description or name says people talk, argue, confess, interview. song = it says music, a song, a performance, a number. loud = it says a chase, a fight, gunfire, a crash, a storm.
If the name or description does not plainly say which, answer "other". Never use what you may know about the film from elsewhere."""
def pencil_call(film):
    """film = {title, min, scenes:[{start (minute), label, film_side?}]}: a film not yet watched. -> {marks:[{k, a, b, c, basis}], reason}"""
    watches=list(K.SPLICES)
    if len(watches)<3: return dict(out=dict(marks=[],reason=f'{len(watches)} Watches on the Rack; a call needs at least 3'),open_issues=[],rounds=0)
    items={}
    for f in watches:
        for c in K.FILMS[f]['scenes']: items[f'{f}|{c["label"]}']=dict(film=K.FILMS[f]['title'],scene=c['label'],description=c.get('film_side'))
    for i,c in enumerate(film['scenes']): items[f'new|{i}']=dict(film=film['title'],scene=c['label'],description=c.get('film_side'))
    kinds=(R.pj(R.text(llm('kinds').invoke([SystemMessage(KIND),HumanMessage(json.dumps(dict(scenes=items)))]))) or {}).get('kinds') or {}
    held={k:[] for k in KINDS}
    for f in watches:
        p=_me(f)
        for h in K.holds(p,f):
            k=kinds.get(f'{f}|{h["scene"]}')
            if k in held: held[k].append(dict(film=K.FILMS[f]['title'],scene=h['scene'],minutes=h['minutes']))
    ok={k:v for k,v in held.items() if len({x['film'] for x in v})>=2}          # a kind counts only if it held the viewer in two films or more
    marks=[]
    for i,c in enumerate(film['scenes']):
        k=kinds.get(f'new|{i}')
        if k in ok:
            end=film['scenes'][i+1]['start'] if i+1<len(film['scenes']) else film['min']
            marks.append(dict(k=k,a=c['start'],b=end,c=c['label'],basis=dict(held_in=len({x['film'] for x in ok[k]}),of=len(watches),places=ok[k][:3])))
    marks=sorted(marks,key=lambda m:-m['basis']['held_in'])[:3]; marks.sort(key=lambda m:m['a'])
    return dict(out=dict(marks=marks,reason=None if marks else 'no kind of scene has held this viewer in two films or more, or none sits in this film',kinds_seen={k:len(v) for k,v in held.items()}),open_issues=[],rounds=1)
