"""A stand-in model for tests: no network, no keys. Switch it on with SCENAPSE_AI_FAKE=1.
It answers every role with valid JSON of the right shape, so the graphs, gates and api.py can be tested end to end."""
import json
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage
from langchain_core.outputs import ChatGeneration,ChatResult
def _last(messages):
    for m in reversed(messages):
        if m.type=='human':
            try: return json.loads(m.content)
            except Exception: return m.content
    return {}
def reply(graph,role,messages):
    d=_last(messages); d=d if isinstance(d,dict) else {}
    if role=='analyst': return dict(readings=[dict(id=t['id'],footing='seen',on_screen='what the scene shows',record='clear',stands_out='does not stand out',viewer_words=None,candidates=[]) for t in d.get('targets',[])])
    if role=='writer' and graph=='reelview':
        ids=[c['id'] for c in d.get('cases',[])] or [c['id'] for c in d.get('sent_back',[])]
        return dict(lines=[dict(id=i,footing='seen',stat=None,unit=None,line='The scene kept you.' if n==0 else f'Placeholder line {chr(97+n)}.',proof=[]) for n,i in enumerate(ids)])
    if graph=='filmreader' and role=='reader': return dict(scenes=[dict(id=s['id'],label='A talk',ref='the talk',film_side='Two people talk.',same_as_previous=False) for s in d.get('scenes',[])])
    if role=='arcs':
        ids=[s['id'] for s in d.get('scenes',[])]; return dict(arc_starts=[ids[0],ids[len(ids)//3],ids[2*len(ids)//3]] if len(ids)>=6 else [],why=[])
    if role in('checker','reader'): return dict(verdict='pass',code=None,objection=None)
    if role=='classify': return dict(kind='lookup')
    if role in('lookup','compare','open'): return dict(action='decline',stat=None,unit=None,line='Nothing on the Rack answers that yet.',evidence=[],proof=[],note=None)
    if role=='writer':
        shape=d.get('return_shape') or {}
        if 'headline' in shape: return dict(headline=dict(stat=None,unit=None,line='The film caught the room together.'),syncs=[],asyncs=[],splicecast=[])
        return dict(stat=None,unit=None,line='Nothing repeats across the Rack yet.',evidence=[])
    if role=='title': return dict(titles=[dict(id=t['id'],title='Two long stretches') for t in d.get('tapes',[])])
    if role=='kinds': return dict(kinds={k:'song' if 'ong' in v.get('scene','') or 'Stars' in v.get('scene','') else 'other' for k,v in (d.get('scenes') or {}).items()})
    if role=='films':
        out={}
        for i,f in (d.get('films') or {}).items():
            o=str(f.get('overview') or ''); hit=next((w for w in ('band','concert','singer','musician') if w in o),None)
            out[i]=dict(kinds=['song'],words=dict(song=hit)) if hit else dict(kinds=[],words={})
        return dict(films=out)
    if role=='ask': return dict(question='What was that scene like for you?')
    if role=='attribute': return dict(scenes=[],declined=False)
    return {}
class Fake(BaseChatModel):
    role:str='x'; graph:str='x'
    @property
    def _llm_type(self): return 'scenapse-fake'
    def bind_tools(self,tools,**kw): return self
    def _generate(self,messages,stop=None,run_manager=None,**kw):
        return ChatResult(generations=[ChatGeneration(message=AIMessage(content=json.dumps(reply(self.graph,self.role,messages))))])
