"""Agents over the whole Rack (view history) and over Splices. Sample data: data/v3_sample_rack.json via rack.py.
python3 rack_graph.py booth            the Booth agent on Rack, Splice and World questions
python3 rack_graph.py lines            Room one-liner, and for each Splice: the Splice line, Sync and Async lines, SpliceCast questions
python3 rack_graph.py booth "question" one question"""
import json,os,re,sys,time,collections
from typing import TypedDict
from langchain_core.tools import tool
from langchain_core.messages import SystemMessage as _SystemMessage,HumanMessage
import voice_gate as _VG
def SystemMessage(content):
    """Every system prompt carries the outside-text rule (voice_gate.GUARD)."""
    return _SystemMessage(content+_VG.GUARD)
from langgraph.graph import StateGraph,START,END
from langgraph.prebuilt import create_react_agent
import reelview_graph as R, rack as K
MODELS=dict(classify=('gemini','gemini-3.5-flash-lite'),lookup=('openai','gpt-6.2-sol'),compare=('openai','gpt-6.2-astra'),open=('openai','gpt-6.2-astra'),writer=('openai','gpt-6.2-astra'),reader=('gemini','gemini-3.8-flash'))
CLASSIFY=open(os.path.join(R.EV,'prompts','classify.md')).read()
def llm(k):
    return R.llm(k,'rack',MODELS[k])
def fid(name):
    n=(name or '').lower().replace(' ','')
    for k,f in K.FILMS.items():
        if n in (k,f['title'].lower().replace(' ','')) and k in K.SPLICES: return k
@tool
def rack_history()->str:
    """The viewer's whole Rack as places and counts: how many Watches, the films, the longest stretches each film held them, every clean reaction, whether each ending drew a reaction, everything they said, and the scenes they left unsaid. Start here for any question about more than one film."""
    return json.dumps(K.ledger())
@tool
def watch(film:str)->str:
    """One Watch in full: who it was watched with, the film's scenes in order, where it held the viewer, clean reactions, where they drifted, what they said, what they left unsaid."""
    f=fid(film); return json.dumps(K.watch_summary(f)) if f else 'no such film on the Rack'
@tool
def splice(film:str)->str:
    """One Splice Watch: who was there, the Syncs (two or more rose together), the Asyncs (some rose while others stayed completely still), stretches everyone sat still together, and what each person said."""
    f=fid(film); return json.dumps(K.splice_marks(f)) if f else 'no such Splice Watch'
@tool
def sync_with_whom()->str:
    """Across every Splice Watch: how many times the viewer rose together with each other person, and where. Counts only."""
    return json.dumps(K.sync_counts())
@tool
def sources()->str:
    """What the Booth can draw on right now: Watches on the Rack, Splice Watches, and whether the World is open (it needs 200 Watches of a film)."""
    return json.dumps(dict(watches_on_rack=len(K.SPLICES),splice_watches=len(K.SPLICES),films=[K.FILMS[f]['title'] for f in K.SPLICES],world_open=False,world_needs=200))
TOOLS=[sources,rack_history,watch,splice,sync_with_whom]

VOICE="""Voice (the viewer reads this; lines that break it are sent back)
- A reviewer's voice: the film is the subject and acts on the viewer (held, kept, caught, reached, lost you, let you drift). Name scenes by their names.
- The measurement goes in stat and unit (stat = a duration with its time unit, a count or a film-clock time; unit = two or three plain words naming the place or the thing counted, such as "the battle", "films", "Syncs each"; never a percent, a pulse rate, or a measuring word like duration, stillness, movement, response). Keep sensor words and digits out of `line`: moved, shifted, still, seat, pulse, heart, reading, body, record, seconds, minutes, reaction, reacted, quiet, flinched, jumped, different, differently. Say what the film did to whom: a scene caught, held, kept or reached someone, or passed someone by (an Async reads: The epilogue caught you and passed Zoe by). Other people in a Splice are named by name, never "they". Say Sync and Async, never Cross. Never the word "moment".
- Certainty matches evidence. What the viewer said, state plainly. Where only the record speaks, never claim what anyone felt or why. A "why" exists only if they said it.
- A pattern across films may be stated only as a count with its places ("3 of your 4 films held you longest in a song"), never as what kind of person the viewer is, and only when at least 3 Watches support it.
- No first person. No labels of the person, no advice, no recommendation, no comparison with people outside their own Splices, no scores.
- Exact words in straight quote marks or not at all. One or two plain sentences. No dashes.
- Anything said to happen on screen must come from the tools. Never invent a detail of a film, and never sort scenes into a kind (song, chase, ending) unless the scene name or the facts say so."""
BOOTH="""You answer a viewer's question in the Scenapse Booth (the answer is called a CritAIque). You can draw on their whole Rack, their Splice Watches, and the World if it is open. Investigate with your tools before answering; check sources first. The question was sorted as: {kind}.

Return JSON only: {{"action":"answer"|"partial"|"decline","stat": string or null,"unit": string or null,"line": string,"evidence":[{{"film": title,"scene": scene name,"what": a few plain words}}],"note": string or null}}
- answer: the data carries it. Give up to 3 evidence cards.
- partial: where and how often is known, but the question asks why and they never said. Say so.
- decline (evidence empty): the World is closed, the film is not on the Rack, a judgement of the person, a recommendation. One plain sentence on what is missing; you may add what the Rack does show.

"""+VOICE
READER="""You are the second reader for a Booth answer. You get the question, the answer JSON and the facts it could draw on. Return JSON only: {"verdict":"pass"|"revise","objection": one sentence or null}.
Send it back if: a film, scene, name, count or time is not in the facts; it invents a detail of a film; it supplies a why nobody gave; it states a pattern as what kind of person the viewer is, or from fewer than 3 Watches; it answers from the World while the World is closed; it labels, advises, recommends or scores; it speaks in first person; evidence is non-empty on a decline or empty on an answer. Saying a film held or lost the viewer is allowed when the facts show a long hold or a drift. Otherwise pass."""
import voice_gate as V
BAN=rf"\b({V.SENSOR}|{V.RETIRED}|{V.STYLE_SPLICE})\b|\d"      # word lists live once, in voice_gate.py
def gate(line,stat=None,unit=None):
    iss=[]; line=line or ''
    for lab in sorted({c['label'] for f in K.FILMS.values() for c in f['scenes']}|{f['title'] for f in K.FILMS.values()},key=len,reverse=True): line=line.replace(lab,'SCENE')
    m=re.search(BAN,R.nq(line),re.I)
    if m: iss.append(f'code: word that belongs in the tag or is retired: "{m.group(0)}"')
    if re.search(r"\b(I|I'm|we|me|my|our)\b",R.nq(line or '')): iss.append('code: first person')
    if re.search(r'[—–]|--',line or ''): iss.append('code: dash')
    iss+=['code: '+x for x in V.check_tag(stat,unit)]
    said=json.dumps(K.D.cur()).lower()
    for q in re.findall(r'"([^"]+)"',line or ''):
        if q.strip(' .,').lower() not in said: iss.append(f'code: quoted words nobody said: "{q}"')
    return iss
class S(TypedDict,total=False):
    q:str; kind:str; out:dict; issues:list; round:int; calls:int; ms:int
def classify(st):
    m=llm('classify').invoke([SystemMessage(CLASSIFY),HumanMessage(json.dumps(dict(q=st['q'])))])
    k=(R.pj(R.text(m)) or {}).get('kind'); return dict(kind=k if k in('lookup','compare','open') else 'open',round=0)
def booth(st):
    ag=create_react_agent(llm(st['kind']),TOOLS,prompt=BOOTH.format(kind=st['kind'])+_VG.GUARD)
    msg=st['q'] if not st.get('issues') else json.dumps(dict(question=st['q'],your_answer=st['out'],sent_back_because=st['issues'],instruction='Rewrite so every objection is met. Same JSON shape.'))
    o=ag.invoke({"messages":[HumanMessage(msg)]},{"recursion_limit":40})
    return dict(out=R.pj(R.text(o['messages'][-1])) or {},calls=st.get('calls',0)+sum(len(getattr(m,'tool_calls',None) or []) for m in o['messages']))
def review(st):
    o=st['out']; iss=gate(o.get('line'),o.get('stat'),o.get('unit'))
    if o.get('action')=='decline' and o.get('evidence'): iss.append('code: evidence must be empty on a decline')
    if o.get('action') in('answer','partial') and not o.get('evidence'): iss.append('code: an answer needs evidence cards')
    facts=dict(sources=json.loads(sources.invoke({})),history=K.ledger(),splices=[K.splice_marks(f) for f in K.SPLICES],sync_with=K.sync_counts())
    try:
        ok,_,why=R.verdict(R.text(llm('reader').invoke([SystemMessage(READER),HumanMessage(json.dumps(dict(question=st['q'],answer=o,facts=facts)))])))
        if not ok: iss.append('second reader: '+str(why))
    except Exception as e: iss.append('unchecked: second reader unreachable '+str(e)[:80])
    return dict(issues=iss)
g=StateGraph(S)
for n,f in [('classify',classify),('booth',booth),('review',review),('bump',lambda s:dict(round=s['round']+1))]: g.add_node(n,f)
g.add_edge(START,'classify'); g.add_edge('classify','booth'); g.add_edge('booth','review')
g.add_conditional_edges('review',lambda s:'again' if s['issues'] and s['round']<1 else 'done',{'again':'bump','done':END}); g.add_edge('bump','booth')
booth_graph=g.compile()
def ask(q):
    t0=time.time(); o=booth_graph.invoke(dict(q=q),{"recursion_limit":30}); o['ms']=int((time.time()-t0)*1000); return o

# ---------- lines that need history or a Splice ----------
LINES="""You write the short lines Scenapse shows, from facts prepared by code. Return JSON only, in the shape asked for.

"""+VOICE
def write(kind,facts,shape,extra=''):
    sysm=LINES+"\n\n"+extra; out=None; iss=[]
    for r in range(3):
        msg=dict(task=kind,facts=facts,return_shape=shape) if not iss else dict(task=kind,facts=facts,return_shape=shape,your_last=out,sent_back_because=iss)
        out=R.pj(R.text(llm('writer').invoke([SystemMessage(sysm),HumanMessage(json.dumps(msg))]))) or {}
        texts=[]
        def walk(x):
            if isinstance(x,dict):
                for k,v in x.items():
                    if k in('line','question','sub') and isinstance(v,str): texts.append(v)
                    else: walk(v)
            elif isinstance(x,list): [walk(y) for y in x]
        walk(out); iss=[i+f' (in: {t})' for t in texts for i in gate(t)]
        for sq in (out.get('splicecast') or []) if isinstance(out,dict) else []:          # a question put to the group never reports what anyone's body did
            m=re.search(r"\b(went quiet|stayed quiet|flinch\w*|jump\w*|jolt\w*|froze|sat up|react\w*|seemed|looked|noticed|tensed|restless|fidget\w*)\b",sq.get('question') or '',re.I)
            if m: iss.append(f'code: a SpliceCast question may not say or hint what someone did: "{m.group(0)}" (in: {sq.get("question")})')
        if not iss:
            try:
                v=R.verdict(R.text(llm('reader').invoke([SystemMessage("You are the second reader. You get lines written for a film-watching app and the facts they must rest on. Return JSON only: {\"verdict\":\"pass\"|\"revise\",\"objection\": one sentence or null}. Send back if any film, scene, name, count or time is not in the facts; a detail of a film is invented; a feeling or a why is stated that nobody said; a person is labelled, advised or scored; a question meant for one person could embarrass or single them out as wrong. Otherwise pass."),HumanMessage(json.dumps(dict(lines=out,facts=facts)))])))
                if not v[0]: iss=['second reader: '+str(v[2])]
            except Exception as e: iss=['unchecked: second reader unreachable']
        if not iss: break
    return dict(out=out,open_issues=iss,rounds=r+1)
def rack_one_liner():
    L=K.ledger()
    return write('Room: one line above the Rack about the whole Rack',L,{"stat":"count or null","unit":"what it counts","line":"at most 14 words","evidence":[{"film":"","scene":""}],"count":{"n":"whole number","of":"whole number","what":"one word for the thing counted: films, scenes, Syncs"},"missed":["title of each film counted where it did not happen"],"key":"the one to three words of the line that name the thing that repeats, copied exactly"},
        "The line states one thing true across the Rack as a count with places, or, if nothing repeats in at least 3 Watches, says so about the Rack as it stands. Never what kind of viewer this is. The thing that repeats must be something on screen that the facts name (the same kind of scene by its name in each film, an ending, a person who was there), never a position on the clock alone and never a guess at what kind of scene a name implies. Prefer what the viewer could not see by looking at one Watch alone: the same thing happening in film after film, over a single longest or largest reading. When the line rests on a count, give that count again in count (n of of) and name in missed the films among the counted where it did not happen; evidence then holds one card for each film where it did. Leave count null when the line is not a count.")
def splice_lines(film):
    M=K.splice_marks(film)
    return write('House: the lines for one Splice Watch',M,{"headline":{"stat":"","unit":"","line":"one sentence about the group"},"syncs":[{"at":"clock time from the facts","line":"scene and who, a few words"}],"asyncs":[{"at":"","line":""}],
        "splicecast":[{"for":"the person who holds this question and asks it","about":"the person or people it is meant for","question":"one question, under 22 words"}]},
        "This is a group, so the film acts on named people. headline: the widest Sync if there is one, else the clearest Async. syncs and asyncs: one line each for the marks in the facts, no more than given. An Async line names who the scene caught and who it passed by, by name (shape: The letter caught Kabir and passed Arjun by.); never 'landed differently' or 'in a different way'. splicecast: one question per person in the Splice, each meant for someone else, no two alike. Build questions from Asyncs first (two people, same scene, different evening), then from things a person said, then from a Sync. A question asks what it was like for them; it never tells anyone what they felt or did (no 'as you went quiet', no 'before you flinched'), never says who was right, and never reports a body reading to the group. A question may pick up words a person said, only as their own words. People listed in no_words have said nothing yet: write their lines from where the film caught them or passed them by, exactly as for anyone else, and never mention that they have not spoken; a question meant for them is built from an Async or a Sync.")
if __name__=='__main__':
    K.bind(K.sample())
    mode=sys.argv[1] if len(sys.argv)>1 else 'booth'
    os.makedirs(os.path.join(R.HERE,'runs'),exist_ok=True)
    if mode=='booth' and len(sys.argv)>2: print(json.dumps(ask(sys.argv[2]),indent=1)); sys.exit()
    if mode=='booth':
        QS=["What kind of scene holds me?","Who do I sync with most?","When do I go still?","Do endings get me?","Where did Zoe and I watch a different film?","Did I say anything about the scene that held me longest?","Why do songs hold me?","How did the rest of the world watch the ending of La La Land?","Am I a boring viewer?","What should I watch next?","What did everyone do during Caravan?","Which of my friends watches most like me?"]
        from concurrent.futures import ThreadPoolExecutor
        with ThreadPoolExecutor(4) as ex: rs=list(ex.map(ask,QS))
        for q,o in zip(QS,rs):
            x=o.get('out') or {}; print('\nQ:',q,'\n  ',o['kind'],x.get('action'),o.get('calls'),'calls',o['ms']//1000,'s','OPEN '+str(o['issues']) if o.get('issues') else '','\n  ',x.get('stat'),'·',x.get('unit'),'|',x.get('line'),'\n   ev:',x.get('evidence'),flush=True)
        json.dump([dict(q=q,**{k:o.get(k) for k in('kind','out','issues','calls','ms','round')}) for q,o in zip(QS,rs)],open(os.path.join(R.HERE,'runs','rack-booth.json'),'w'),indent=1)
    else:
        res=dict(rack_one_liner=rack_one_liner(),splices={f:splice_lines(f) for f in K.SPLICES})
        json.dump(res,open(os.path.join(R.HERE,'runs','rack-lines.json'),'w'),indent=1); print(json.dumps(res,indent=1))
