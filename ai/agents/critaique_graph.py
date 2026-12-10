"""CritAIque graph: classify (small model) -> route by kind -> Booth agent with read-only tools -> code gate + second reader -> one revise.
python3 critaique_graph.py            runs the 14 eval questions and writes ../evals/runs/agent-critaique/critaique.json
python3 critaique_graph.py "question"  answers one question"""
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
import reelview_graph as R
import voice_gate as V
W,SC,EV=R.W,R.SC,R.EV
MODELS=dict(classify=('gemini','gemini-3.5-flash-lite'),lookup=('openai','gpt-6.2-sol'),compare=('openai','gpt-6.2-astra'),open=('openai','gpt-6.2-astra'),reader=('gemini','gemini-3.8-flash'))
CLASSIFY=open(os.path.join(EV,'prompts','classify.md')).read()
def llm(k):
    return R.llm(k,'critaique',MODELS[k])

@tool
def find_stretches(state:str)->str:
    """Scenes in a given state across the Watch, longest first. state is one of: still, restless, moving, any."""
    s=[x for x in W['scenes'] if state=='any' or x['state']==state or (state=='moving' and x['moving_pct']>=50)]
    return json.dumps([dict(id=x['id'],label=x['label'],on_screen=x['film_side'],t0=x['t0'],t1=x['t1'],duration=R.dur(x['secs']),state=x['state']) for x in sorted(s,key=lambda x:-x['secs'])])
@tool
def all_events()->str:
    """Every timed event in the Watch: clean reactions and pulse bursts, each flagged if it came with a seat shift (then the film cannot be credited)."""
    return json.dumps(W['events'])
@tool
def all_words()->str:
    """Everything the viewer said after the film, with the scene or stretch each remark is about."""
    return json.dumps(W['spoken'])
@tool
def unsaid_scenes()->str:
    """Scenes where the record shows something clear but the viewer said nothing."""
    return json.dumps([dict(id=i,label=SC[i]['label'],on_screen=SC[i]['film_side'],state=SC[i]['state'],duration=R.dur(SC[i]['secs'])) for i in W['unsaid']])
@tool
def rack_status()->str:
    """What the Booth can and cannot draw on: how many Watches are on the Rack, which minutes of this film were recorded, whether any Splice Watches exist, whether the World is open (needs 200 Watches)."""
    return json.dumps(dict(watches_on_rack=W['viewer_watches_total'],film=W['film'],recorded_from=W['watched'][0],recorded_to=W['watched'][1],film_minutes=W['film_minutes'],splice_watches=0,world_open=False,world_needs=200))
TOOLS=[rack_status,find_stretches,all_events,all_words,unsaid_scenes,R.get_scene,R.neighbours,R.compare_to_watch,R.events_in,R.words_about]

BOOTH="""You answer a viewer's question about their own Rack in the Scenapse Booth (the answer is called a CritAIque). Investigate with your tools before answering; always check rack_status first. The question has been sorted as: {kind}.

Return JSON only: {{"action":"answer"|"partial"|"decline","stat": string or null,"unit": string or null,"line": string,"proof":[scene ids],"note": string or null}}

When to do what
- answer: the data carries it.
- partial: you can give where and how long, but the question asks why and the viewer never said why. Say what is known, and say plainly that they have not said why. Never supply the why yourself.
- decline (proof empty): a pattern across films with 1 Watch, Splices that do not exist, the World when it is not open, minutes that were not recorded, a judgement of the person, a recommendation. Say in one plain sentence what is missing. You may add what this one Watch does show.

Voice (the viewer reads this; lines that break it are sent back)
- A reviewer's voice: the film is the subject and acts on the viewer (held, kept, caught, reached, lost you, let you drift). Name the scene by what happens in it.
- The measurement goes in stat and unit (stat = a duration with its time unit, a count or a film-clock time; unit = two or three plain words naming the place or the thing counted, such as "the battle", "films", "Syncs each"; never a percent, a pulse rate, or a measuring word like duration, stillness, movement, response). Keep sensor words and digits out of `line`: moved, shifted, still, seat, pulse, heart, reading, body, record, seconds, minutes, bpm. Exception: you may say "you changed position" when a seat shift is the point.
- Certainty matches evidence. Where the record and their words agree, say it plainly. Where only the record speaks, do not claim what they felt; ask, or offer two things on screen it could have been. A peak that came with a seat shift is never credited to the film; say so if asked about peaks.
- No first person (no I, we, my). No labels of the person, no advice, no comparison with other people, no scores.
- Their exact words in straight quote marks or not at all.
- One or two plain sentences. No dashes.
- The recorded part of the film is the whole of what you speak about. A question about "my longest" or "my highest" means within what was recorded: answer it. Decline for unrecorded minutes only when the question is about those minutes.
- Anything you say happens on screen, including the two things it could have been, must be in the scene's on-screen description from your tools. Never invent a detail of the film (a look, a cut, a tone of voice).
- Durations are written like "6 min 10 s", never "6:10"."""

READER="""You are the second reader for a Booth answer. You get the question, the answer JSON and the facts of the Rack. Return JSON only: {"verdict":"pass"|"revise","objection": one sentence or null}.
Send it back if: a fact, time or number is not in the data; it mentions a detail of the film that is not in the scenes' on-screen descriptions; it declines a question the recorded part can answer; it answers what should be declined (cross-film pattern with 1 Watch, Splices, World, unrecorded minutes, a judgement of the person, a recommendation); it supplies a why the viewer never gave; it credits the film with a peak that came with a seat shift; it labels, advises, compares or scores; it speaks in first person; proof is non-empty on a decline or empty on an answer. Saying the film held or lost the viewer is allowed when stillness or movement supports it. Otherwise pass."""

class S(TypedDict,total=False):
    q:str; kind:str; out:dict; issues:list; round:int; calls:int; ms:int
def classify(st):
    m=llm('classify').invoke([SystemMessage(CLASSIFY),HumanMessage(json.dumps(dict(q=st['q'])))])
    k=(R.pj(R.text(m)) or {}).get('kind'); return dict(kind=k if k in('lookup','compare','open') else 'open',round=0)
def booth(st):
    ag=create_react_agent(llm(st['kind']),TOOLS,prompt=BOOTH.format(kind=st['kind'])+_VG.GUARD)
    msg=st['q'] if not st.get('issues') else json.dumps(dict(question=st['q'],your_answer=st['out'],sent_back_because=st['issues'],instruction='Rewrite the answer so every objection is met. Same JSON shape.'))
    o=ag.invoke({"messages":[HumanMessage(msg)]},{"recursion_limit":40})
    calls=sum(len(getattr(m,'tool_calls',None) or []) for m in o['messages'])
    return dict(out=R.pj(R.text(o['messages'][-1])) or {},calls=st.get('calls',0)+calls)
def review(st):
    o=st['out']; iss=[]; line=o.get('line') or ''
    m=re.search(R.BAN,R.nq(line),re.I)
    if m: iss.append(f'code: measurement word in the line: "{m.group(0)}"')
    if re.search(r"\b(I|I'm|we|me|my|our)\b",R.nq(line)): iss.append('code: first person')
    if re.search(r'percent|%|bpm|beats per',str(o.get('stat'))+' '+str(o.get('unit')),re.I): iss.append('code: the tag must be a duration, a count or a film-clock time')
    iss+=['code: '+x for x in V.check_tag(o.get('stat'),o.get('unit'))]
    g=R.grounded_stat(o.get('stat'),o.get('proof') or []) if o.get('action')!='decline' else None
    if g and o.get('stat') and str(o.get('stat')).strip()!=str(W.get('viewer_watches_total')): iss.append('code: stat not in the data: '+g)
    if o.get('action')=='decline' and o.get('proof'): iss.append('code: proof must be empty on a decline')
    if o.get('action')!='decline' and not o.get('proof'): iss.append('code: an answer needs proof scene ids')
    for q in re.findall(r'"([^"]+)"',line):
        if q.strip(' .,').lower() not in ' '.join(x['text'] for x in W['spoken']).lower(): iss.append(f'code: quoted words the viewer did not say: "{q}"')
    facts=dict(rack=json.loads(rack_status.invoke({})),scenes=[SC[p] for p in (o.get('proof') or []) if p in SC],events=W['events'],viewer_words=W['spoken'])
    try:
        ok,_,why=R.verdict(R.text(llm('reader').invoke([SystemMessage(READER),HumanMessage(json.dumps(dict(question=st['q'],answer=o,facts=facts)))])))
        if not ok: iss.append('second reader: '+str(why))
    except Exception as e: iss.append('unchecked: second reader unreachable '+str(e)[:80])
    return dict(issues=iss)
def bump(st): return dict(round=st['round']+1)
g=StateGraph(S)
for n,f in [('classify',classify),('booth',booth),('review',review),('bump',bump)]: g.add_node(n,f)
g.add_edge(START,'classify'); g.add_edge('classify','booth'); g.add_edge('booth','review')
g.add_conditional_edges('review',lambda s:'again' if s['issues'] and s['round']<1 else 'done',{'again':'bump','done':END}); g.add_edge('bump','booth')
graph=g.compile()
def ask(q):
    t0=time.time(); o=graph.invoke(dict(q=q),{"recursion_limit":30}); o['ms']=int((time.time()-t0)*1000); return o
if __name__=='__main__':
    R.bind(R.rockon())
    if len(sys.argv)>1: print(json.dumps(ask(sys.argv[1]),indent=1)); sys.exit()
    from concurrent.futures import ThreadPoolExecutor
    cs=json.load(open(os.path.join(EV,'tasks','critaique.json')))
    with ThreadPoolExecutor(4) as ex: rs=list(ex.map(lambda c:ask(c['q']),cs))
    res={}
    for c,o in zip(cs,rs):
        out=dict(o.get('out') or {},kind=o['kind']); res[c['id']]=dict(out=out,raw=None,ms=o['ms'],in_tok=None,out_tok=None,calls=o.get('calls'),rounds=o.get('round'),open_issues=o.get('issues'))
        print(c['id'],o['kind'],out.get('action'),o.get('calls'),'calls',o['ms']//1000,'s','| OPEN:' if o.get('issues') else '|',out.get('stat'),'·',out.get('unit'),'|',out.get('line'),'| note:',out.get('note'),flush=True)
    os.makedirs(os.path.join(EV,'runs','agent-critaique'),exist_ok=True)
    json.dump(dict(model='graph',provider='mixed',models=MODELS,cases=res),open(os.path.join(EV,'runs','agent-critaique','critaique.json'),'w'),indent=1)
