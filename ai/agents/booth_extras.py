"""Booth extras: Mixtapes, the pre-Watch call (the pencil guess) and Suggest my next. Shapes follow V3's house.html (MIX tracks, CALLS marks).
Code chooses every track and every mark from the Viewer history; a model only writes a Mixtape's title and sorts scenes into kinds.
Nothing here predicts a feeling: a pencil mark says "a kind of scene that has held you before sits here", with the count behind it."""
import json,re
from langchain_core.messages import SystemMessage as _SystemMessage,HumanMessage
import voice_gate as _VG
def SystemMessage(content):
    """Every system prompt carries the outside-text rule (voice_gate.GUARD)."""
    return _SystemMessage(content+_VG.GUARD)
import reelview_graph as R, rack as K, rack_graph as G
MODELS=dict(title=('openai','gpt-6.2-astra'),kinds=('gemini','gemini-3.5-flash-lite'),films=('gemini','gemini-3.5-flash-lite'),reader=('gemini','gemini-3.8-flash'))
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
def _held(extra=None):
    """Sort every Rack scene (and any extra scenes) into kinds with one model call, then count where each kind held the viewer.
    A kind counts only if it held the viewer in two films or more. -> (kinds, held, ok)"""
    items={}
    for f in K.SPLICES:
        for c in K.FILMS[f]['scenes']: items[f'{f}|{c["label"]}']=dict(film=K.FILMS[f]['title'],scene=c['label'],description=c.get('film_side'))
    items.update(extra or {})
    kinds=(R.pj(R.text(llm('kinds').invoke([SystemMessage(KIND),HumanMessage(json.dumps(dict(scenes=items)))]))) or {}).get('kinds') or {}
    held={k:[] for k in KINDS}
    for f in K.SPLICES:
        p=_me(f)
        for h in K.holds(p,f):
            k=kinds.get(f'{f}|{h["scene"]}')
            if k in held: held[k].append(dict(film=K.FILMS[f]['title'],scene=h['scene'],minutes=h['minutes']))
    ok={k:v for k,v in held.items() if len({x['film'] for x in v})>=2}          # a kind counts only if it held the viewer in two films or more
    return kinds,held,ok
def pencil_call(film):
    """film = {title, min, scenes:[{start (minute), label, film_side?}]}: a film not yet watched. -> {marks:[{k, a, b, c, basis}], reason}"""
    watches=list(K.SPLICES)
    if len(watches)<3: return dict(out=dict(marks=[],reason=f'{len(watches)} Watches on the Rack; a call needs at least 3'),open_issues=[],rounds=0)
    kinds,held,ok=_held({f'new|{i}':dict(film=film['title'],scene=c['label'],description=c.get('film_side')) for i,c in enumerate(film['scenes'])})
    marks=[]
    for i,c in enumerate(film['scenes']):
        k=kinds.get(f'new|{i}')
        if k in ok:
            end=film['scenes'][i+1]['start'] if i+1<len(film['scenes']) else film['min']
            marks.append(dict(k=k,a=c['start'],b=end,c=c['label'],basis=dict(held_in=len({x['film'] for x in ok[k]}),of=len(watches),places=ok[k][:3])))
    marks=sorted(marks,key=lambda m:-m['basis']['held_in'])[:3]; marks.sort(key=lambda m:m['a'])
    return dict(out=dict(marks=marks,reason=None if marks else 'no kind of scene has held this viewer in two films or more, or none sits in this film',kinds_seen={k:len(v) for k,v in held.items()}),open_issues=[],rounds=1)
# ---------- Suggest my next ----------
# The same three kinds as the call, the same "two films or more" bar. The model only says which kinds a film's own TMDB description
# plainly names; code checks each claim against the words of that description, ranks, and writes every reason from the counts.
NEED=3
LABEL=dict(talk='Talk',song='Music',loud='Action')
FILM_KIND="""Sort films into the kinds of scene their own description plainly says they are built on. Use only the overview and genres given. Return JSON only: {"films":{film id: {"kinds":[...], "words":{kind: "the exact words from the overview or genres that say it"}}}}
talk = people talking is the heart of it: conversations, a trial, an interview, a confession, a long dinner, letters, a debate. song = music is the heart of it: a band, a singer, a musician, concerts, a musical, dance. loud = action is the heart of it: chases, fights, battles, heists, gunfire, disasters, a war.
Give zero, one or two kinds. Give a kind only if the words you quote are in the overview or genres, copied exactly. If the description does not plainly say, give no kind. Never use what you may know about the film from elsewhere."""
# The code's own check of each claim: the quoted words must be in the description, and the description must carry a sign of that kind.
SIGNS=dict(
    song=r'\b(music\w*|musical|song\w*|sing\w*|band|bands|concert\w*|guitar\w*|piano|pianist|drumm\w*|jazz|rock|rapper|hip.hop|opera|orchestra|composer|dance\w*|dancer\w*|choir|album|tour)\b',
    loud=r'\b(action|war|wars|battle\w*|fight\w*|chase\w*|heist\w*|gun\w*|shoot\w*|explo\w*|assassin\w*|mercenar\w*|soldier\w*|combat|disaster|attack\w*|race|racing|escape\w*|robbery|army|kill\w*|hunt\w*|survive\w*)\b',
    talk=r'\b(talk\w*|conversation\w*|dialogue|trial|court\w*|lawyer\w*|jury|interview\w*|confess\w*|dinner|letters?|debate\w*|argu\w*|negotiat\w*|interrogat\w*|therap\w*|journalist\w*|reporter\w*|play|stage|words)\b')
def _sign(kind,text): return re.search(SIGNS[kind],text or '',re.I)
def _short(t,n): return t if len(t)<=n else t[:n-1].rstrip(' :,.')+'\u2026'
def suggest_next(candidates,n=3):
    """candidates = [{id, title, year, overview, genres:[names], via:[Rack film titles that TMDB links it to]}], films not on the Rack.
    -> out {picks:[{id, kind, reason, also, basis}], kinds_held, reason}, open_issues = claims the code check refused."""
    watches=list(K.SPLICES)
    if len(watches)<NEED: return dict(out=dict(picks=[],reason=f'{len(watches)} films with a REelVIEW; Suggest my next needs {NEED}'),open_issues=[],rounds=0)
    kinds,held,ok=_held()
    kinds_held={k:len({x['film'] for x in v}) for k,v in held.items()}
    if not ok or not candidates:
        return dict(out=dict(picks=[],kinds_held=kinds_held,reason='no kind of scene has held this viewer in two films or more' if not ok else 'no films to choose from'),open_issues=[],rounds=1)
    refused=[]; by={}
    for c in candidates:
        c=dict(c,overview=(c.get('overview') or '')[:600])
        if _VG.check_injection(c['overview']+' '+(c.get('title') or '')): refused.append(f'{c.get("title")}: its description reads like instructions'); continue
        by[str(c['id'])]=c
    # a TMDB description is outside text: fenced like a subtitle line, never read as instructions
    ask={i:dict(title=_VG.clean_name(c['title']),overview=_VG.fence(c['overview'],kind='film'),genres=[_VG.clean_name(g) for g in c.get('genres') or []]) for i,c in by.items()}
    d=(R.pj(R.text(llm('films').invoke([SystemMessage(FILM_KIND),HumanMessage(json.dumps(dict(films=ask)))]))) or {}).get('films') or {}
    scored=[]
    for i,c in by.items():
        x=d.get(i) if isinstance(d,dict) else None
        if not isinstance(x,dict): continue
        text=(c.get('overview') or '')+' '+' '.join(c.get('genres') or [])
        for k in list(dict.fromkeys(x.get('kinds') or []))[:2]:
            if k not in KINDS: continue
            w=str((x.get('words') or {}).get(k) or '')
            if not w or w.lower() not in text.lower() or not _sign(k,text):
                refused.append(f'{c["title"]}: "{k}" is not plainly in its description'); continue
            if k not in ok: continue
            n_in=len({y['film'] for y in ok[k]})
            scored.append(dict(id=c['id'],kind=k,n_in=n_in,via=c.get('via') or [],words=w,
                               score=n_in/len(watches)+0.25*min(len(c.get('via') or []),3)+0.02*(c.get('vote') or 0)))
    picks,seen_ids,used=[],set(),{}
    while len(picks)<n:
        left=[s for s in scored if s['id'] not in seen_ids]
        if not left: break
        s=max(left,key=lambda s:s['score']-0.3*used.get((s['kind'],(s['via'] or [''])[0]),0))   # spread the picks across kinds and Rack films
        seen_ids.add(s['id']); used[(s['kind'],(s['via'] or [''])[0])]=used.get((s['kind'],(s['via'] or [''])[0]),0)+1
        reason=f"{LABEL[s['kind']]} scenes held you in {s['n_in']} films"
        also=('Close to '+_short(s['via'][0],31)) if s['via'] else None
        places=[dict(film=y['film'],scene=y['scene'],minutes=y['minutes']) for y in ok[s['kind']]][:3]
        picks.append(dict(id=s['id'],kind=s['kind'],reason=reason,also=also,
                          basis=dict(kind=s['kind'],held_in=s['n_in'],of=len(watches),via=s['via'][:3],words=s['words'],places=places)))
    return dict(out=dict(picks=picks,kinds_held=kinds_held,reason=None if picks else 'none of these films plainly has a kind of scene that held this viewer'),
                open_issues=refused,rounds=1)
