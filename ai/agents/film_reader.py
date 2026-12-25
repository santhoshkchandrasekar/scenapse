"""Film Reader: a subtitle file in, a scene map out (the `scenes` a Watch needs before any line can be written about it).
Code cuts the film where the talking stops; a model names each scene and says what happens in it, from the dialogue alone; code checks the result.
Subtitles carry speech only, so every scene is marked source "dialogue" and silent stretches come out as source "silence" with no description:
the Writer may name those by time, never by invented action. Fetching the file is the backend's job (film library, then OpenSubtitles)."""
import json,re
from langchain_core.messages import SystemMessage as _SystemMessage,HumanMessage
import voice_gate as _VG
def SystemMessage(content):
    """Every system prompt carries the outside-text rule (voice_gate.GUARD)."""
    return _SystemMessage(content+_VG.GUARD)
import reelview_graph as R
MODELS=dict(reader=('gemini','gemini-3.8-flash'),checker=('openai','gpt-6.2-sol'),arcs=('gemini','gemini-3.8-flash'))
GAP=6; MIN=45; MAX=420; SILENT=60
# The Reel shows a scene's description in a fixed slot of two lines: a longer one is sent back once, then left empty.
LINE=80
# Lines a subtitle file carries that are no part of the film (the uploader's credit, the subtitle site's advert): never shown to a model as dialogue.
NOT_FILM=re.compile(r'opensubtitles|subtitles?\s+(by|from|downloaded)\b|(synced|sync)\s*(and|&|,)?\s*corrected|\b(www\.|https?://)\S+|\S+\.(com|org|net)\b|advertise your product|become (a )?vip member|captions? by\b|captioning (made possible|sponsored|by)\b|encoded by\b|ripped by\b',re.I)
def parse(srt):
    """SRT or VTT text -> [{a, b, text}] in seconds, tags and sound cues removed."""
    cues=[]
    for m in re.finditer(r'(\d+):(\d\d):(\d\d)[.,](\d{1,3})\s*-->\s*(\d+):(\d\d):(\d\d)[.,](\d{1,3})[^\n]*\n(.*?)(?=\n\s*\n|\Z)',srt.replace('\r',''),re.S):
        g=m.groups(); a=int(g[0])*3600+int(g[1])*60+int(g[2]); b=int(g[4])*3600+int(g[5])*60+int(g[6])
        t=re.sub(r'<[^>]+>|\{[^}]+\}|\[[^\]]*\]|\([^)]*\)|♪[^♪]*♪|♪','',g[8]); t=re.sub(r'\s+',' ',t).strip(' -')
        if re.search(r'\w',t) and not NOT_FILM.search(t): cues.append(dict(a=a,b=max(b,a+1),text=t))
    return sorted(cues,key=lambda c:c['a'])
def clock(s): return f"{s//3600}:{s%3600//60:02d}:{s%60:02d}"
def cut(cues,runtime_s=None):
    """Blocks of talk split at pauses; short blocks join the nearer neighbour; long ones split at their widest pause; long silences become their own block."""
    if not cues: return []
    blocks=[[cues[0]]]
    for c in cues[1:]:
        (blocks.append([c]) if c['a']-blocks[-1][-1]['b']>=GAP else blocks[-1].append(c))
    span=lambda b:b[-1]['b']-b[0]['a']
    i=0
    while i<len(blocks):                      # split long blocks at the widest pause
        b=blocks[i]
        if span(b)>MAX and len(b)>3:
            k=max(range(1,len(b)),key=lambda j:(b[j]['a']-b[j-1]['b'],-abs(j-len(b)/2)))
            blocks[i:i+1]=[b[:k],b[k:]]
        else: i+=1
    i=0
    while len(blocks)>1 and i<len(blocks):    # join short blocks to the nearer neighbour
        b=blocks[i]
        if span(b)<MIN:
            left=b[0]['a']-blocks[i-1][-1]['b'] if i>0 else 10**9; right=blocks[i+1][0]['a']-b[-1]['b'] if i+1<len(blocks) else 10**9
            if min(left,right)>SILENT: i+=1; continue
            if left<=right: blocks[i-1:i+1]=[blocks[i-1]+b]; i=max(i-1,0)
            else: blocks[i:i+2]=[b+blocks[i+1]]
        else: i+=1
    out=[];prev=0
    for i,b in enumerate(blocks):
        if b[0]['a']-prev>=SILENT: out.append(dict(a=prev,b=b[0]['a'],cues=[]))
        end=b[-1]['b']
        if end-b[0]['a']<MIN:                 # a line or two alone between two silences: the scene still runs MIN seconds, never a blink
            end=min(b[0]['a']+MIN,blocks[i+1][0]['a'] if i+1<len(blocks) else (runtime_s or b[0]['a']+MIN))
            end=max(end,b[-1]['b'])
        out.append(dict(a=b[0]['a'],b=end,cues=b)); prev=end
    if runtime_s and runtime_s-prev>=SILENT: out.append(dict(a=prev,b=runtime_s,cues=[]))
    return out
READ="""You are the Film Reader. You get a film's title and a run of scenes cut from its subtitle file: for each, an id, its start and end on the film clock, and every line spoken in it. Name each scene and say what happens in it, from the dialogue alone.
Return JSON only: {"scenes":[{"id","label","ref","film_side","same_as_previous"}]}
- label: 2 to 4 plain words a viewer would recognise the scene by ("The phone message"), with a capital only on the first word and on names. No spoilers beyond what is said in the scene.
- ref: the scene as a phrase that can sit in a sentence ("the message on the answering machine").
- film_side: one or two short plain sentences, at most 80 characters in all (count them: it is shown in two short lines), on what happens, using only what the lines establish: who speaks if a name is said, what is said, asked, decided, revealed. Pick the one or two things that matter most and leave the rest out. Where the lines do not say who speaks, say what is said without naming a speaker. Never describe action, looks, music, camera or setting unless a line states it. If the lines do not make clear what is happening, say what is talked about and nothing more.
- same_as_previous: true only when this run plainly continues the same conversation as the one before it.
- Use the names the dialogue uses. Never use what you may know about this film from elsewhere. No dashes."""
REDO="""Your description of one scene was sent back. Rewrite only film_side so the objection is met: say less rather than guess, and keep it to at most 80 characters. Return JSON only: {"film_side": one or two short sentences}."""
CHECK="""You check a scene description written from subtitles alone. You get the lines spoken and the description. Return JSON only: {"verdict":"pass"|"revise","objection": one sentence or null}. Send it back if it states anything the lines do not establish (an action, a place, a look, a person not named in the lines, an event from elsewhere in the film), or if it misstates what is said. Otherwise pass."""
ARCS="""You get a film's scenes in order (id, start time, name, what happens, from the dialogue alone). Say where each new arc of the story begins: an arc is a major movement of the story (a setup, a confrontation, a resolution), and it turns where the situation changes for good, not at an even share of the running time. Three arcs is common; use two, four or five if the story has them. Never use what you may know about this film from elsewhere.
Return JSON only: {"arc_starts":[scene ids, the first scene of each arc, in film order; the first id must be the film's first scene],"why":[one short reason per arc start]}"""
def arcs_ok(scenes,partial=False):
    """The Checker for arcs: every scene has one, they start at 1 and never go backwards or skip.
    partial=True is for a hand-made map that covers only part of a film: it may start at a later arc and jump over an unmapped one."""
    a=[s.get('arc') for s in scenes]
    if not a or not all(isinstance(x,int) and x>=1 for x in a): return False
    if partial: return all(y>=x for x,y in zip(a,a[1:]))
    return a[0]==1 and all(0<=y-x<=1 for x,y in zip(a,a[1:]))
def add_arcs(scenes):
    """Number the arcs on a finished scene map. Leaves every arc off (and says why) unless the result passes arcs_ok."""
    for s in scenes: s.pop('arc',None)
    named=[s for s in scenes if s.get('film_side')]
    if len(named)<6: return 'too few described scenes to place arcs'
    d=R.pj(R.text(R.llm('arcs','filmreader',MODELS['arcs']).invoke([SystemMessage(ARCS),HumanMessage(json.dumps(dict(scenes=[dict(id=s['id'],start=s['t0'],name=s['label'],what=s['film_side']) for s in named])))]))) or {}
    ids=[s['id'] for s in scenes]; starts=[x for x in (d.get('arc_starts') or []) if x in ids]
    if not starts or sorted(starts,key=ids.index)!=starts or len(set(starts))!=len(starts) or not 2<=len(starts)<=5: return 'arc starts came back out of order, repeated, or not between 2 and 5'
    n=0; first=ids.index(starts[0])
    for i,s in enumerate(scenes):
        if s['id'] in starts: n+=1
        s['arc']=max(n,1)          # anything before the first named start (a silent opening) belongs to arc 1
    if not arcs_ok(scenes):
        for s in scenes: s.pop('arc',None)
        return 'arc numbers failed the check'
    return None
def close_gaps(scenes,runtime_s=None):
    """No second of the film is left outside a scene. A pause shorter than SILENT is no scene of its own, so each scene runs
    to the start of the next; the first starts at 0:00:00 and the last runs to the end of the film where that is known.
    The start of a scene stays the first line spoken in it."""
    if not scenes: return scenes
    scenes[0]['t0']=clock(0)
    for a,b in zip(scenes,scenes[1:]): a['t1']=b['t0']
    if runtime_s and runtime_s>R.secs(scenes[-1]['t1']): scenes[-1]['t1']=clock(int(runtime_s))
    for s in scenes: s['secs']=R.secs(s['t1'])-R.secs(s['t0'])
    return scenes
def _film(cues):
    """A scene's subtitle lines inside a film fence; the lines cannot close it."""
    return ['[[film]]']+[re.sub(r'\[{2,}|\]{2,}',lambda m:m.group(0)[0],c['text']) for c in cues]+['[[/film]]']
def read_film(srt_text,title,runtime_min=None,check=True):
    """-> {scenes:[{id, t0, t1, secs, label, ref, film_side, source}], cues, withheld:[...]}. Scenes whose description did not clear the check keep their time span with film_side null.
    The scenes cover the film without a gap (close_gaps)."""
    cues=parse(srt_text); blocks=cut(cues,runtime_min*60 if runtime_min else None)
    if not blocks: raise ValueError('no subtitle cues found')
    for n,b in enumerate(blocks): b['id']=f's{n+1}'
    talk=[b for b in blocks if b['cues']]; named={}
    for i in range(0,len(talk),25):
        part=[dict(id=b['id'],start=clock(b['a']),end=clock(b['b']),lines=_film(b['cues'])) for b in talk[i:i+25]]
        d=R.pj(R.text(R.llm('reader','filmreader',MODELS['reader']).invoke([SystemMessage(READ),HumanMessage(json.dumps(dict(film=title,scenes=part)))]))) or {}
        for s in d.get('scenes',[]):
            if s.get('id'): named[s['id']]=s
    withheld=[]
    if check:
        ck=R.llm('checker','filmreader',MODELS['checker'])
        def one(b):
            s=named.get(b['id'])
            if not s: return dict(id=b['id'],why='no description came back')
            def check(s):
                if re.search(r'[—–]|--',json.dumps(s,ensure_ascii=False)): return 'code: dash',False
                if len((s.get('film_side') or '').strip())>LINE: return f'code: description is longer than {LINE} characters',True
                try:
                    ok,code,why=R.verdict(R.text(ck.invoke([SystemMessage(CHECK),HumanMessage(json.dumps(dict(lines=_film(b['cues']),description=s.get('film_side'),label=s.get('label'))))])))
                    return (None,False) if ok else ('second reader: '+str(why),code!='unreadable')
                except Exception: return 'unchecked: second reader unreachable',False
            iss,fixable=check(s)
            if iss and fixable:            # one rewrite against the objection, then checked again (audit Dec 10: without it, 8 of 8 drill scenes were left blank)
                try:
                    d=R.pj(R.text(R.llm('reader','filmreader',MODELS['reader']).invoke([SystemMessage(READ+"\n\n"+REDO),HumanMessage(json.dumps(dict(lines=_film(b['cues']),your_description=s.get('film_side'),sent_back_because=iss)))]))) or {}
                    if isinstance(d.get('film_side'),str) and d['film_side'].strip():
                        s2=dict(s,film_side=d['film_side'].strip()); iss2,_=check(s2)
                        if not iss2: s.update(film_side=s2['film_side']); iss=None
                        else: iss=iss2
                except Exception: pass
            if iss:
                was=s.get('film_side'); s['film_side']=None; return dict(id=b['id'],why=iss,was=was)
        import contextvars
        from concurrent.futures import ThreadPoolExecutor
        with ThreadPoolExecutor(8) as ex:          # eight checks at a time keeps a two hour film to a few minutes
            cx=[contextvars.copy_context() for _ in talk]      # copied in the calling thread, so each check's spend reaches this call's tally
            withheld=[x for x in ex.map(lambda p:p[0].run(one,p[1]),zip(cx,talk)) if x]
    scenes=[]
    for b in blocks:
        s=named.get(b['id']) or {}
        if b['cues'] and s.get('same_as_previous') and scenes and scenes[-1]['source']=='dialogue' and b['b']-R.secs(scenes[-1]['t0'])<=MAX*1.5:
            scenes[-1].update(t1=clock(b['b']),secs=b['b']-R.secs(scenes[-1]['t0'])); continue
        scenes.append(dict(id=b['id'],t0=clock(b['a']),t1=clock(b['b']),secs=b['b']-b['a'],label=s.get('label') if b['cues'] else None,ref=s.get('ref') if b['cues'] else None,
                           film_side=s.get('film_side') if b['cues'] else None,source='dialogue' if b['cues'] else 'silence'))
    close_gaps(scenes,runtime_min*60 if runtime_min else None)
    kept={s['id'] for s in scenes}; withheld=[w for w in withheld if w['id'] in kept]      # a run joined to the scene before it is no scene of its own
    try: why=add_arcs(scenes)
    except Exception as e:
        for s in scenes: s.pop('arc',None)
        why='arc pass failed: '+str(e)[:80]
    return dict(film=title,scenes=scenes,cues=len(cues),withheld=withheld,arcs=None if why else max(s['arc'] for s in scenes),arcs_note=why)
