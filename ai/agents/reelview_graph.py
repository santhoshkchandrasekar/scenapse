"""Reelview graph: Analyst (agent with tools) -> Writer (whole cassette) -> code gates + Checker (other model family) -> revise loop.
Run from this folder:  python3 reelview_graph.py [out.json] [earlier run to reuse the Analyst's readings from]
Needs OPENAI_API_KEY and GEMINI_API_KEY in the environment. Data: ../evals/data/rockon_watch.json, targets from ../evals/tasks/writer.json."""
import json,os,re,sys,time,collections
from typing import TypedDict,Annotated
from langchain_core.tools import tool
from langchain_core.messages import SystemMessage as _SystemMessage,HumanMessage
import voice_gate as _VG
def SystemMessage(content):
    """Every system prompt carries the outside-text rule (voice_gate.GUARD)."""
    return _SystemMessage(content+_VG.GUARD)
from langchain_openai import ChatOpenAI
from langchain_google_genai import ChatGoogleGenerativeAI
from langgraph.graph import StateGraph,START,END
from langgraph.prebuilt import create_react_agent

HERE=os.path.dirname(os.path.abspath(__file__)); EV=os.path.join(HERE,'..','evals')
from ctx import Bound
W=Bound('watch'); SC=Bound('scenes'); ORDER=Bound('order')
def fence_watch(watch):
    """A copy of the Watch with every piece of viewer-written text inside a fence (voice_gate.fence). Idempotent."""
    w=dict(watch)
    for k in ('spoken','unsaid','overdubs'):
        if isinstance(w.get(k),list):
            w[k]=[({**q,**{f:_VG.fence(_VG.unfence(q[f])) for f in ('text','words','q') if isinstance(q.get(f),str)}} if isinstance(q,dict) else q) for q in w[k]]
    return w
def bind(watch):
    """Bind one Watch (the shape of evals/data/rockon_watch.json) for the current call."""
    watch=fence_watch(watch); W.set(watch); SC.set({s['id']:s for s in watch['scenes']}); ORDER.set([s['id'] for s in watch['scenes']])
def rockon(): return json.load(open(os.path.join(EV,'data','rockon_watch.json')))
TIMEOUT=int(os.environ.get('SCENAPSE_AI_TIMEOUT_S','120'))
CFG=dict(analyst=('openai','gpt-6.2-sol'),writer=('openai','gpt-6.2-astra'),checker=('gemini','gemini-3.8-flash'),max_rounds=2)
def model_for(graph,role,default):
    """Model ids come from the environment: SCENAPSE_MODEL_<GRAPH>_<ROLE>=provider:model (for example SCENAPSE_MODEL_REELVIEW_ANALYST=openai:gpt-6.2-sol)."""
    v=os.environ.get(f'SCENAPSE_MODEL_{graph}_{role}'.upper()) or (os.environ.get(role.upper()) if graph=='reelview' else None)
    return tuple(v.split(':',1)) if v else tuple(default)
def llm(role,graph='reelview',default=None):
    p,m=model_for(graph,role,default or CFG[role])
    if os.environ.get('SCENAPSE_AI_FAKE'):
        import fake,usage; return fake.Fake(role=role,graph=graph,callbacks=[usage.Meter(graph,role,m)])      # metered like a real model (zero tokens), so tests can see every call reach the tally
    import usage; cb=[usage.Meter(graph,role,m)]
    return ChatOpenAI(model=m,timeout=TIMEOUT,max_retries=2,callbacks=cb) if p=='openai' else ChatGoogleGenerativeAI(model=m,google_api_key=os.environ['GEMINI_API_KEY'],timeout=TIMEOUT,max_retries=2,callbacks=cb)
def text(msg):
    c=msg.content
    return c if isinstance(c,str) else ''.join(p.get('text','') if isinstance(p,dict) else str(p) for p in c)
def pj(t):
    m=re.search(r'\{.*\}',t or '',re.S)
    try: return json.loads(m.group(0)) if m else None
    except Exception: return None
def verdict(t):
    """Read a second reader's reply. FAIL CLOSED: only an explicit {"verdict":"pass"} clears a line. An empty, cut-off or prose reply,
    an unknown verdict or two conflicting objects is not a pass. Returns (cleared, code, objection)."""
    v=pj(t)
    if not isinstance(v,dict) or not isinstance(v.get('verdict'),str): return False,'unreadable','the second reader gave no readable verdict, so this is not cleared: '+repr((t or '')[:80])
    w=v['verdict'].strip().lower()
    if w=='pass': return True,None,None
    if w=='revise': return False,v.get('code'),v.get('objection') or 'sent back without a reason'
    return False,'unreadable',f'the second reader answered "{v["verdict"][:20]}", which is not pass or revise, so this is not cleared'
def secs(t):
    p=[int(x) for x in t.split(':')]; return p[0]*3600+p[1]*60+p[2] if len(p)==3 else p[0]*60+p[1]
def dur(n): return f"{n//60} min {n%60} s" if n>=60 and n%60 else (f"{n//60} min" if n>=60 else f"{n} s")

# ---------- tools the Analyst can call (all read-only, all code) ----------
@tool
def get_scene(scene_id:str)->str:
    """One scene: what happens on screen, how long it runs, and the record for it (state, share of time with movement, pulse median and peak). When the Watch has no resting pulse, the pulse numbers are beats above this viewer's own resting level, not a rate; they may be missing."""
    s=SC.get(scene_id); 
    return json.dumps(dict(s,duration=dur(s['secs']))) if s else 'no such scene'
@tool
def neighbours(scene_id:str)->str:
    """The scene before and the scene after, with their records. Use it to see whether this scene stands out from what surrounds it."""
    if scene_id not in SC: return 'no such scene'
    i=ORDER.index(scene_id); return json.dumps([SC[ORDER[j]] for j in (i-1,i+1) if 0<=j<len(ORDER)])
@tool
def compare_to_watch(scene_id:str)->str:
    """Where this scene sits in the whole Watch: rank by stillness length, by movement share and by pulse, out of all recorded scenes."""
    if scene_id not in SC: return 'no such scene'
    s=SC[scene_id]; still=sorted([x for x in W['scenes'] if x['state']=='still'],key=lambda x:-x['secs'])
    mv=sorted(W['scenes'],key=lambda x:-x['moving_pct']); hr=sorted(W['scenes'],key=lambda x:-(x.get('hr_median') or 0)); has_hr=any(x.get('hr_median') for x in W['scenes'])
    return json.dumps(dict(scenes_recorded=len(ORDER),state=s['state'],
        still_rank=(still.index(s)+1 if s in still else None),still_scenes=len(still),longest_still=dict(id=still[0]['id'],label=still[0]['label'],duration=dur(still[0]['secs'])),
        movement_rank=mv.index(s)+1,watch_median_movement=sorted(x['moving_pct'] for x in W['scenes'])[len(ORDER)//2],
        pulse_rank=(hr.index(s)+1 if has_hr else None),resting_pulse=W.get('resting_hr')))
@tool
def events_in(scene_id:str)->str:
    """Timed events inside a scene: reactions and pulse bursts, each flagged if it came with a seat shift (a seat shift means the film cannot be credited)."""
    return json.dumps([e for e in W['events'] if e['scene']==scene_id])
@tool
def words_about(scene_id:str)->str:
    """What the viewer said afterwards about this scene or a stretch containing it, in their own words. Empty if they said nothing."""
    return json.dumps([q for q in W['spoken'] if q.get('scene')==scene_id or scene_id in (q.get('span') or [])])
@tool
def watch_overview()->str:
    """The whole Watch at a glance: film, minutes recorded, every scene's label and state in order, everything the viewer said, known caveats."""
    return json.dumps(dict(film=W['film'],watched=W['watched'],scenes=[dict(id=s['id'],label=s['label'],state=s['state'],duration=dur(s['secs'])) for s in W['scenes']],spoken=W['spoken'],caveats=W['caveats'],watches_on_rack=W['viewer_watches_total']))
TOOLS=[get_scene,neighbours,compare_to_watch,events_in,words_about,watch_overview]

ANALYST="""You are the Analyst for one viewer's Watch of a film. For each target (a place in the film a line will be written about) you investigate with your tools before anyone writes. Do the work a careful reviewer would: read what happens on screen, check the record, see whether the scene stands out from its neighbours and from the whole Watch, check for seat shifts, and read what the viewer said or did not say.

Then return JSON only: {"readings":[{"id": target id, "footing": "known"|"seen"|"said"|"mixed"|"unclear", "on_screen": the two or three concrete things that happen in the scene, "record": what the record shows in plain words, "stands_out": how it compares with neighbours and the whole Watch (or "does not stand out"), "viewer_words": exact quote or null, "direction": "held"|"caught"|"lost"|"flat"|"cannot tell", "candidates": [up to 3 concrete things on screen that could be what did it, most likely first, each with a short reason from the scene], "ruled_out": [readings you considered and dropped, with the reason], "stat": a number or time from the data as text or null, "unit": what it counts, "proof": [scene ids]}]}

Footing rules: known = record and the viewer's words point the same way. seen = clear record, viewer said nothing. said = viewer named it, record flat. mixed = they pull apart. unclear = the only signal came with a seat shift or could mean several things. Never credit the film with a peak that came with a seat shift. Never state what the viewer felt; candidates are things on screen, not emotions. Use only numbers your tools returned. One Watch on the Rack means no patterns across films."""

WRITER=open(os.path.join(EV,'prompts','writer_v6.md')).read().replace("each with a slot, its size limit, the scenes, the body record for them, any seat-shift events, and the viewer's own words","each with a slot, its size limit, and the Analyst's reading of that place: what happens on screen, what the record shows, how it stands out, the viewer's words, the footing already decided, candidate things on screen that may have done it, and readings already ruled out")+"""

You are working from an Analyst's readings, and the Analyst has done the thinking. Your job is to turn that thinking into a line worth reading, not to restate the record.
- Keep the footing the Analyst gave.
- The point of a line usually sits in `stands_out`, `ruled_out` or `candidates`. A reading that says "longest in the Watch", "dropped from restless to quiet as he walked in" or "not drowsiness, the sleepy scenes looked different" is handing you the line. Use it.
- On seen, mixed or unclear footing, build the question or the pair of alternatives from `candidates`.
- The line is about the film and the viewer, in a reviewer's words. These are measurement words too and stay out of the line: stirred, stir, fidgeted, fidgeting, motionless, at rest, restless, reacted, reaction, went quiet, changed position, settling, movement. Never report what the viewer did in their seat; say what the film did, or ask. Say what the film did (held, kept, stopped, caught, reached, got through, lost you, let you drift) or ask.
- When the viewer named a place themselves, do not top, correct or outdo what they said. Their words are never the whole line: a line that is only their quote, re-wrapped, is thrown away.
- beat_view_quoted: the page prints the viewer's own words beside this line, so the line carries NO quote marks. In its few words it says what the film did at that place: the character or event, and a verb. ("Celia turned on Thom.") It carries no tag (stat and unit are null): their words are not tied to a second on the clock. It does not say how the scene landed on them unless their words say so; when their words only describe the film ("The battle was loud"), the line stays on the film and is stated flat, with no "may", "might" or "seems".
- watch_headline: one sentence, never two, about what the whole Watch was like for them, with a verb of its own: where the film held longest, where it lost them, or what it did at the place they named. It reads like a friend's one-line review of their evening ("The film reached you most when Aditya came back to sing."). It never counts anything (no "three scenes", no "twice"), never names a part of the app (Reel, View, Rack, Watch, cassette), and never reports what they talked about or left out. It may fold in up to five of their exact words in quote marks, never more, never alone.
- A question inside a line is only ever about the viewer: which of two things on screen caught them. Never ask what happens in the story, never pose the film's own question ("Could the plan work?").
- Saying a scene held or kept the viewer is fine when the reading shows it. Saying WHO or WHAT inside the scene held them is a guess: offer it as one of two candidates or leave it out.
- A Beat View (the two short slots) is a statement, never a question, and a whole small sentence, never a label with a colon.
- A line that only restates the tag is dead and will be sent back.
- Take proof from the reading. The tag (stat and unit) is a duration ("6 min 10 s"), a count ("4 scenes") or a time on the film clock ("1:27:33"), with a unit of two or three plain words that names the place or the thing counted ("the battle", "scenes", "film clock"), never a measuring word (stillness, movement, response, reaction, duration). A stat of under ten seconds is not a tag: give the film-clock time or null. Never a percent, never a pulse rate. If the reading has none of those, stat and unit are null."""

REVISE="""Some of your lines were sent back. For each, you get the line, the objections (from a code check and from a second reader), and the reading. Rewrite ONLY those lines so every objection is answered, keeping everything else about the voice. Do not defend the old line. Return JSON only: {"lines":[{"id","footing","stat","unit","line","proof"}]} with just the rewritten lines. The other lines of the cassette are included so you do not repeat their words or shapes."""

CHECKER="""You are the second reader, from a different model family than the Writer. You get one line with its tag (stat, unit), its footing, the scenes it cites with their records, timed events, the viewer's words, and the Analyst's reading. Decide whether the line may be shown to the viewer.
Return JSON only: {"verdict":"pass"|"revise","code": one code or null,"objection": one sentence the Writer can act on, or null}
Send it back (revise) for the first that applies:
wrong_fact: a number, time or on-screen event the evidence does not support
misquote: quote marks around words the viewer did not say exactly, or around film dialogue
feeling_as_fact: states a feeling or motive the viewer did not name (an open question or a pair of alternatives is fine)
too_sure: sounds surer than the footing allows, or softens something the viewer plainly said
confound: credits the film with a peak that came with a seat shift
unverified_join: ties the viewer's words to an exact second the evidence does not
label_advice_norm: labels the person, advises, compares with others, scores
pattern: claims something across films with one Watch
plot_question: asks the viewer what happens in the story, or poses the film's own question, instead of asking which thing on screen caught them
who_held: states as fact which character or detail inside a scene held the viewer when the evidence only shows that the scene did (two candidates or a question is fine)
dead: says nothing a viewer would care to read (a bare restatement of the tag). The viewer's own quoted words with the place in the film named is NOT dead
Slot beat_view_quoted is read differently, because the page prints the viewer's own words (viewer_words) right beside the line. The line's whole job is to name, in a few flat words, what the film did at the place those words are about. It is NOT dead, and is not sent back, for carrying no reaction, no quote, no tag (stat and unit are null by rule) or no mention of the viewer. Send it back only if what it says happened on screen is not in the cited scenes (wrong_fact), if the scene it names is not the one their words are about (unverified_join), or for misquote, feeling_as_fact, label_advice_norm.
Otherwise pass. Do not send a line back for being interpretive when the evidence points that way."""

import voice_gate as V
BAN=rf"\b({V.SENSOR}|{V.RETIRED})\b|at rest|\d"      # word lists live once, in voice_gate.py
HEDGE=V.HEDGES
VERB=V.VERBS
def nq(l): return re.sub(r'"[^"]*"','',l or '')
def words(s): return len(re.findall(r"[\w'’]+",s or ''))
def _clock_s(t):
    try: return secs(t)
    except Exception: return None
def grounded_stat(stat,ids):
    """Is the tag's number one the cited scenes really carry? Returns None if grounded, else the reason.
    A duration must be the length of a cited scene or of a run of cited scenes back to back (rounded the way the tag is written);
    a film-clock time must be where a cited scene starts or ends or a timed event inside one; a count must be no more than the
    places cited, the events in them, or the Watches on the Rack. Anything else is a number the record does not hold."""
    if stat in (None,''): return None
    st=str(stat).strip().lower(); ids=[i for i in ids if i in SC]
    if not ids: return 'the tag has a number but the line cites no scene of this Watch'
    order=[i for i in ORDER if i in ids]
    if re.fullmatch(r'\d{1,2}:\d{2}(:\d{2})?',st):
        t=_clock_s(st); marks={_clock_s(SC[i][k]) for i in order for k in ('t0','t1')}|{_clock_s(e['t']) for e in W['events'] if e.get('scene') in ids}
        return None if any(m is not None and abs(m-t)<=2 for m in marks) else f'film-clock time {stat} is not where a cited scene starts or ends, nor a timed event in one'
    m=re.fullmatch(r'(?:(\d+)\s*(?:h|hr|hours?)\s*)?(?:(\d+)\s*(?:min|mins|minutes?)\s*)?(?:(\d+)\s*(?:s|sec|secs|seconds?))?',st)
    if m and any(m.groups()):
        h,mi,se=(int(x or 0) for x in m.groups()); t=h*3600+mi*60+se
        pos={i:ORDER.index(i) for i in order}; runs=set()
        for a in range(len(order)):
            tot=0
            for b in range(a,len(order)):
                if b>a and pos[order[b]]!=pos[order[b-1]]+1: break
                tot+=SC[order[b]]['secs']; runs.add(tot)
        tol=2 if m.group(3) else 30        # "7 min" is a rounded duration; "6 min 10 s" is exact
        return None if any(abs(r-t)<=tol for r in runs) else f'duration {stat} is not the length of a cited scene or of cited scenes back to back'
    m=re.fullmatch(r'(\d+)(\s+[a-z ]+)?',st)
    if m:
        n=int(m.group(1)); ev=sum(1 for e in W['events'] if e.get('scene') in ids)
        return None if 1<=n<=max(len(ids),ev,W.get('viewer_watches_total') or 1) else f'count {stat} is more than the places, events or Watches the line cites'
    return f'tag {stat} is not a duration, a count or a film-clock time'
def code_gate(targets,lines):
    iss=collections.defaultdict(list); L={l['id']:l for l in lines}
    spoken=' '.join(q['text'] for q in W['spoken'])
    for t in targets:
        l=L.get(t['id'])
        if not l or not l.get('line'): iss[t['id']].append('no line written'); continue
        s=l['line']
        if t.get('max_chars') and len(s)>t['max_chars']: iss[t['id']].append(f"{len(s)} characters; the limit is {t['max_chars']}")
        if t.get('max_words') and words(s)>t['max_words']: iss[t['id']].append(f"{words(s)} words; the limit is {t['max_words']}")
        ids={x['id'] for x in t.get('scenes') or []}
        own=' '.join([V.unfence(q['text']) for q in W['spoken'] if q.get('scene') in ids or ids&set(q.get('span') or [])]+[x.get('label') or '' for x in t.get('scenes') or []])
        ownw=set(re.findall(r"[a-z']+",own.lower()))     # a word the viewer used about this place, or the scene's own name, is story, not measurement ("broke her heart")
        m=next((x for x in re.finditer(BAN,nq(s),re.I) if x.group(0).lower() not in ownw),None)
        if m: iss[t['id']].append(f'measurement word in the line: "{m.group(0)}" (belongs in the tag)')
        if re.search(r"\b(I|I'm|we|me|my|our)\b",nq(s)): iss[t['id']].append('first person')
        if re.search(r'[—–]|--',s): iss[t['id']].append('dash')
        for q in re.findall(r'"([^"]+)"',s):
            if q.strip(' .,').lower() not in spoken.lower(): iss[t['id']].append(f'quoted words not said by the viewer: "{q}"')
        if re.search(r'percent|%|bpm|beats per',(str(l.get('stat') or '')+' '+str(l.get('unit') or '')),re.I): iss[t['id']].append('the tag must be a duration, a count or a time on the film clock: no percent and no pulse rate')
        g=grounded_stat(l.get('stat'),list(l.get('proof') or [])+[x['id'] for x in t.get('scenes') or []])
        if g: iss[t['id']].append('stat not in the data: '+g)
        iss[t['id']]+=[x for x in V.check_tag(l.get('stat'),l.get('unit')) if x not in iss[t['id']]]
        iss[t['id']]+=V.check_injection(s+' '+str(l.get('unit') or ''))
        if t['slot']=='beat_view_quoted' and '"' in V._norm_quotes(s): iss[t['id']].append('a quoted Beat View carries no quote marks: the page prints their words beside it; say what the film did there')
        if V.quotes(s) and V.words(V.outside_quotes(s))<4: iss[t['id']].append("the line is only the viewer's words re-wrapped; say what the film did at that place")
        if t['slot']=='watch_headline': iss[t['id']]+=V.check_headline(s,ownw)
        if t['slot'].startswith('beat_view') and re.match(r"^[^.?!]{1,24}:",s): iss[t['id']].append('a Beat View is a small sentence, not a label with a colon')
        if not iss[t['id']]: del iss[t['id']]
    for w in HEDGE:
        ids=[l['id'] for l in lines if re.search(r'\b'+w+r'\b',nq(l.get('line')),re.I)]
        for i in ids[1:]: iss[i].append(f'"{w}" is already used in another line of this cassette')
    for w in VERB:
        ids=[l['id'] for l in lines if re.search(r'\b'+w,nq(l.get('line')),re.I)]
        for i in ids[2:]: iss[i].append(f'the verb "{w}" is already used twice in this cassette')
    op=collections.defaultdict(list)
    for l in lines: op[' '.join((l.get('line') or '').split()[:2]).lower()].append(l['id'])
    for k,ids in op.items():
        for i in ids[1:]: iss[i].append(f'opens with the same words as another line ("{k}")')
    return dict(iss)

from concurrent.futures import ThreadPoolExecutor
class S(TypedDict,total=False):
    targets:list; readings:dict; lines:dict; issues:dict; cleared:dict; round:int; trace:list; history:list

def log(st,node,**kw): 
    t=dict(node=node,at=round(time.time(),1),**kw); print('·',node,{k:(v if not isinstance(v,(list,dict)) else len(v)) for k,v in kw.items()},flush=True); return (st.get('trace') or [])+[t]

def analyst(st:S):
    if st.get('readings'): return dict(trace=log(st,'analyst',reused=True))
    agent=create_react_agent(llm('analyst'),TOOLS,prompt=ANALYST+_VG.GUARD)
    tg=[dict(id=t['id'],slot=t['slot'],scenes=[s['id'] for s in t['scenes']]) for t in st['targets']]
    out=agent.invoke({"messages":[HumanMessage(json.dumps(dict(targets=tg)))]},{"recursion_limit":60})
    calls=[(c['name'],c['args']) for m in out['messages'] for c in (getattr(m,'tool_calls',None) or [])]
    d=pj(text(out['messages'][-1])) or {}
    r={x['id']:x for x in d.get('readings',[]) if x.get('id')}
    return dict(readings=r,trace=log(st,'analyst',tool_calls=len(calls),tools=collections.Counter(c[0] for c in calls),readings=len(r)))

def brief(st):
    return [dict(id=t['id'],slot=t['slot'],max_chars=t.get('max_chars'),max_words=t.get('max_words'),reading=st['readings'].get(t['id'])) for t in st['targets']]
def untag(lines,st):
    """A quoted Beat View carries no tag: the viewer's words are not tied to a second on the clock (the second reader refuses that join)."""
    q={t['id'] for t in st['targets'] if t['slot']=='beat_view_quoted'}
    return {i:({**l,'stat':None,'unit':None} if i in q else l) for i,l in lines.items()}
def writer(st:S):
    m=llm('writer').invoke([SystemMessage(WRITER),HumanMessage(json.dumps(dict(cases=brief(st))))])
    d=pj(text(m)) or {}; lines=untag({l['id']:l for l in d.get('lines',[]) if l.get('id')},st)
    return dict(lines=lines,round=0,history=[dict(round=0,lines=lines)],trace=log(st,'writer',lines=len(lines)))

def review(st:S):
    """Code checks first; the second reader reads only lines that passed them and that it has not already cleared, up to 8 at once."""
    lines=st['lines']; T={t['id']:t for t in st['targets']}
    iss=collections.defaultdict(list,{k:[f'code: {x}' for x in v] for k,v in code_gate(st['targets'],list(lines.values())).items()})
    cleared=dict(st.get('cleared') or {}); ck=llm('checker'); n=0; jobs=[]
    for i,l in lines.items():
        if i in iss or cleared.get(i)==json.dumps(l,sort_keys=True): continue
        ids=[p for p in (l.get('proof') or []) if p in SC] or [s['id'] for s in T[i]['scenes']]
        ev=dict(slot=T[i]['slot'],line=l,scenes=[SC[p] for p in ids],events=[e for e in W['events'] if e['scene'] in ids],viewer_words=[q for q in W['spoken'] if q.get('scene') in ids or set(ids)&set(q.get('span') or [])],watches_on_rack=W['viewer_watches_total'],reading=st['readings'].get(i))
        jobs.append((i,ev))
    def read(ev):
        try: ok,code,why=verdict(text(ck.invoke([SystemMessage(CHECKER),HumanMessage(json.dumps(ev))])))
        except Exception as e: return {'verdict':'revise','code':'unchecked','objection':'the second reader could not be reached, so this line is not cleared: '+str(e)[:120]}
        return {'verdict':'pass'} if ok else {'verdict':'revise','code':code,'objection':why}
    if jobs:
        import contextvars; cx=[contextvars.copy_context() for _ in jobs]      # copied here, in the calling thread: a pool thread starts with an empty context, and the spend tally lives in one
        with ThreadPoolExecutor(max_workers=min(8,len(jobs))) as ex: out=list(ex.map(lambda p:p[0].run(read,p[1]),zip(cx,[ev for _,ev in jobs])))
        for (i,ev),v in zip(jobs,out):
            if v.get('verdict')=='revise': iss[i].append(f"second reader ({v.get('code')}): {v.get('objection')}"); n+=1
            else: cleared[i]=json.dumps(lines[i],sort_keys=True)
    return dict(issues=dict(iss),cleared=cleared,trace=log(st,'review',round=st['round'],code_flags=sum(1 for v in iss.values() for x in v if x.startswith('code')),reader_flags=n,reader_calls=len(jobs),lines_sent_back=len(iss)))

def revise(st:S):
    back=[dict(id=i,slot=next(t['slot'] for t in st['targets'] if t['id']==i),limits={k:v for k,v in next(t for t in st['targets'] if t['id']==i).items() if k in('max_chars','max_words') and v},line=st['lines'].get(i),objections=o,reading=st['readings'].get(i)) for i,o in st['issues'].items()]
    keep=[dict(id=i,line=l.get('line')) for i,l in st['lines'].items() if i not in st['issues']]
    m=llm('writer').invoke([SystemMessage(WRITER+"\n\n"+REVISE),HumanMessage(json.dumps(dict(sent_back=back,rest_of_cassette=keep)))])
    d=pj(text(m)) or {}; lines=dict(st['lines'])
    for l in d.get('lines',[]):
        if l.get('id') in st['issues']: lines[l['id']]=l
    lines=untag(lines,st)
    r=st['round']+1
    return dict(lines=lines,round=r,history=st['history']+[dict(round=r,sent_back=st['issues'],lines={i:lines[i] for i in st['issues'] if i in lines})],trace=log(st,'revise',round=r,rewritten=len(d.get('lines',[]))))

def route(st:S): return 'revise' if st['issues'] and st['round']<CFG['max_rounds'] else 'done'
def finish(st:S):
    ok={i:l for i,l in st['lines'].items() if i not in st['issues']}
    return dict(trace=log(st,'finish',shown=len(ok),withheld=len(st['issues'])))

g=StateGraph(S)
for n,f in [('analyst',analyst),('writer',writer),('review',review),('revise',revise),('finish',finish)]: g.add_node(n,f)
g.add_edge(START,'analyst'); g.add_edge('analyst','writer'); g.add_edge('writer','review')
g.add_conditional_edges('review',route,{'revise':'revise','done':'finish'}); g.add_edge('revise','review'); g.add_edge('finish',END)
graph=g.compile()

if __name__=='__main__':
    bind(rockon()); targets=json.load(open(os.path.join(EV,'tasks','writer.json')))
    targets=[{k:t.get(k) for k in('id','slot','max_chars','max_words','scenes')} for t in targets]
    t0=time.time(); reuse=json.load(open(sys.argv[2]))['readings'] if len(sys.argv)>2 else None
    out=graph.invoke(dict(targets=targets,trace=[],**(dict(readings=reuse) if reuse else {})),{"recursion_limit":40})
    out['seconds']=round(time.time()-t0); out['config']=CFG
    json.dump(out,open(sys.argv[1] if len(sys.argv)>1 else os.path.join(HERE,'runs','rockon.json'),'w'),indent=1,default=str)
    print('seconds',out['seconds'])
    for i,l in out['lines'].items(): print(i,'WITHHELD' if i in out['issues'] else '        ',l.get('footing'),'|',l.get('stat'),'·',l.get('unit'),'|',l.get('line'))
    for i,o in out['issues'].items(): print('  still open',i,o)
