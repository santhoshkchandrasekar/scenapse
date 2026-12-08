"""Introspect graph: one turn per call. place (code picks what is still worth asking) -> ask (Interviewer) -> gate + second reader -> revise once.
After each answer: attribute (which scenes the answer is about, exact words kept) -> next turn. Stops at 5 questions or when nothing is left.
python3 introspect_graph.py    plays the Rock On Introspect with the viewer's three relayed remarks as scripted answers."""
import json,os,re,sys,time
from typing import TypedDict
from langchain_core.messages import SystemMessage as _SystemMessage,HumanMessage
import voice_gate as _VG
def SystemMessage(content):
    """Every system prompt carries the outside-text rule (voice_gate.GUARD)."""
    return _SystemMessage(content+_VG.GUARD)
from langgraph.graph import StateGraph,START,END
import reelview_graph as R
W,SC=R.W,R.SC
MODELS=dict(ask=('openai','gpt-6.2-sol'),attribute=('gemini','gemini-3.5-flash-lite'),reader=('gemini','gemini-3.5-flash-lite'))   # reader was gemini-3.8-flash: 3 to 5 s a question; the lite model reads one in under 1 s (Dec 7 timing)
def llm(k):
    return R.llm(k,'introspect',MODELS[k])
MAXQ=5; FIRST="What stayed with you?"
def candidates(covered):
    """Code decides what is worth asking about, taking turns between kinds: a long hold nobody mentioned, a clean reaction nobody mentioned, the stretch where the film lost them. Two blank answers in a row end the Introspect early. Never a seat-shift peak."""
    c=[]
    ok=lambda s: s.get('film_side') and not s.get('credits') and s.get('source')!='silence'      # only places that can be named by what happens on screen
    still=sorted([s for s in W['scenes'] if ok(s) and s['state']=='still' and s['secs']>=W.get('hold_s',180)],key=lambda s:-s['secs'])
    for s in still: c.append(dict(scene=s['id'],why='long hold',on_screen=s['film_side'],label=s['label']))
    for e in W['events']:
        if e['kind']=='reaction' and not e['position_shift'] and e['scene'] in SC and ok(SC[e['scene']]): c.append(dict(scene=e['scene'],why='clean reaction',on_screen=SC[e['scene']]['film_side'],label=SC[e['scene']]['label']))
    rest=[s for s in W['scenes'] if ok(s) and s['state']=='restless']
    if len(rest)>=3: c.append(dict(scene=rest[-1]['id'],why='drift',on_screen='the last stretch: '+'; '.join(s['film_side'] for s in rest[-3:]),label='the last stretch',span=[s['id'] for s in rest]))
    kinds={k:[x for x in c if x['why']==k] for k in('long hold','clean reaction','drift')}; c=[]
    while any(kinds.values()):
        for k in('long hold','clean reaction','drift'):
            if kinds[k]: c.append(kinds[k].pop(0))
    out=[];seen=set()
    for x in c:
        ids=set(x.get('span') or [x['scene']])
        if (len(ids&covered)>=2 if x.get('span') else ids&covered) or x['scene'] in seen: continue  # a stretch counts as covered only when asked, or when two of its scenes came up
        seen.add(x['scene']); out.append(x)
    return out
ASK="""You are the Interviewer in a Scenapse Introspect: a short talk with a viewer just after a film, to hear in their words what the film was like for them. You get the film, what they have said so far, and one place in the film to ask about next (what happens on screen there). You do NOT get, and must never mention, anything their body did.

Return JSON only: {"question": string}

- Ask about the film, at that place. Name the place in a few words (eight at most) so they know where you mean. Do not retell the scene.
- Grow the question from what they last said when there is a real link; pick up one of their own words. If there is no link, just ask.
- An open question, never yes or no. One question, 8 to 16 words. Plain and warm, the way a friend who also saw it would ask.
- Open differently from every question already asked (they are in said_so_far). "What was it like" and "like for you" may be used once in the whole talk. Other ways in: "How did ... sit with you?", "What did you make of ...?", "Where did ... leave you?", "What do you remember of ...?", "What went through your head when ...?"
- Never the word "moment".
- Never say or hint what they did, felt or looked like at that place. Never "you seemed", "you went quiet", "your pulse", "you reacted". Never say the place stood out.
- Never lead them toward an answer, never judge an answer, never give your own view of the film.
- No first person. No dashes."""
ATTR="""A viewer just answered a question about a film. Decide which scenes their answer is about. You get the scene list and the answer.
Return JSON only: {"scenes":[scene ids, may be empty],"declined": true if they said they do not remember or have nothing to say}"""
READER="""You are the second reader for one interview question asked after a film. You get the question, what the viewer has said so far and the place it is about. Return JSON only: {"verdict":"pass"|"revise","objection": one sentence or null}.
Send it back if it mentions or hints at anything the viewer's body did or how they seemed; tells them what they felt; leads them to an answer; is a yes or no question; asks two things; does not make clear which part of the film it means; invents a detail of the film not in the place description; or repeats a question already asked. Otherwise pass."""
import voice_gate as V
BODY=V.BODY_Q      # word list lives once, in voice_gate.py
class S(TypedDict,total=False):
    turns:list; covered:list; target:dict; question:str; issues:list; round:int; done:bool
def place(st):
    n=len(st.get('turns') or [])
    if n==0: return dict(question=FIRST,target=None,issues=[],round=0,done=False)
    if V.introspect_over(st['turns'],MAXQ): return dict(done=True)      # the limit, or two answers that gave nothing
    if n>=3 and all(t.get('declined') for t in st['turns'][-2:]): return dict(done=True)  # two blanks in a row: stop asking
    c=candidates(set(st.get('covered') or []))
    return dict(done=True) if not c else dict(target=c[0],round=0,issues=[],done=False,question=None)
def ask(st):
    if st.get('done') or (st.get('question') and not st.get('issues')): return {}
    t=st['target']; payload=dict(film=W['film'],said_so_far=[dict(asked=x['q'],answered=x['a']) for x in st['turns']],ask_about=dict(place=t['label'],on_screen=t['on_screen']))
    if st.get('issues'): payload.update(your_question=st['question'],sent_back_because=st['issues'])
    return dict(question=(R.pj(R.text(llm('ask').invoke([SystemMessage(ASK),HumanMessage(json.dumps(payload))]))) or {}).get('question'))
def review(st):
    if st.get('done') or st.get('target') is None: return dict(issues=[])
    q=st['question'] or ''
    iss=['code: '+i for i in V.check_question(q,asked=[t.get('q') or '' for t in st.get('turns') or []])]      # one gate, shared with the server
    if not iss:
        try:
            v=R.pj(R.text(llm('reader').invoke([SystemMessage(READER),HumanMessage(json.dumps(dict(question=q,said_so_far=st['turns'],place=st['target'])))]))) or {}
            if v.get('verdict')=='revise': iss.append('second reader: '+str(v.get('objection')))
        except Exception: iss.append('unchecked: second reader unreachable')
    return dict(issues=iss)
g=StateGraph(S)
for n,f in [('place',place),('ask',ask),('review',review),('bump',lambda s:dict(round=s['round']+1))]: g.add_node(n,f)
g.add_edge(START,'place'); g.add_edge('place','ask'); g.add_edge('ask','review')
g.add_conditional_edges('review',lambda s:'again' if s.get('issues') and s['round']<1 else 'done',{'again':'bump','done':END}); g.add_edge('bump','ask')
graph=g.compile()
def next_question(turns,covered): return graph.invoke(dict(turns=turns,covered=covered),{"recursion_limit":20})
def attribute(answer):
    v=R.pj(R.text(llm('attribute').invoke([SystemMessage(ATTR),HumanMessage(json.dumps(dict(scenes=[dict(id=s['id'],label=s['label'],on_screen=s['film_side']) for s in W['scenes']],answer=answer)))]))) or {}
    return [x for x in v.get('scenes',[]) if x in SC],bool(v.get('declined'))
if __name__=='__main__':
    R.bind(R.rockon())
    script={'s17':"Oh, the phone message. I didn't expect him to say it like that.",None:"Aditya coming back to the pad to join the other three hit hardest",'s6':"I laughed at KD's silly jokes",'s24':"The last stretch felt slow. I was sleepy. A lot could be cut"}
    turns=[];covered=[];t0=time.time()
    while True:
        o=next_question(turns,covered)
        if o.get('done'): break
        t=o.get('target'); key=t['scene'] if t else None
        a=script.get(key,"Not much, honestly. I don't remember that part clearly.")
        sc,dec=attribute(a)
        asked=(t.get('span') or [t['scene']]) if t else []
        covered=list(set(covered)|set(asked)|set(sc))
        turns.append(dict(q=o['question'],a=a,about=(t or {}).get('label'),why=(t or {}).get('why'),answer_maps_to=sc,declined=dec,open_issues=o.get('issues'),rewrites=o.get('round')))
        print(len(turns),'Q:',o['question'],'\n   [asked about:',(t or {}).get('label'),'|',(t or {}).get('why'),'| rewrites',o.get('round'),'| open',o.get('issues'),']\n   A:',a,'\n   -> scenes',sc,'declined' if dec else '',flush=True)
    json.dump(dict(turns=turns,seconds=round(time.time()-t0),models=MODELS),open(os.path.join(R.HERE,'runs','introspect-rockon.json'),'w'),indent=1); print('seconds',round(time.time()-t0))
