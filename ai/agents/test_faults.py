"""Fault drill for every second reader (stand-in model, no keys, no network, no cost).

The second reader is the last gate before a line reaches a viewer. This test makes it misbehave in the ways real providers
do (empty reply, prose instead of JSON, cut-off JSON, a verdict in another case, an unknown verdict, an exception) and checks
that the system FAILS CLOSED: a line is shown only when the reader said "pass" in so many words.
It also checks that the writing roles failing (empty or broken output) never produce a shown line.

SCENAPSE_AI_FAKE=1 python3 test_faults.py"""
import os,json,copy; os.environ['SCENAPSE_AI_FAKE']='1'
import fake, api, reelview_graph as R, rack as K
from langchain_core.messages import AIMessage
from langchain_core.outputs import ChatGeneration,ChatResult

READERS=('checker','reader')
MODE={'reader':None,'writer':None}
class Boom(Exception): pass
def raw_reader(mode):
    if mode=='raise': raise Boom('connection reset by peer')
    return {'empty':'','prose':'Looks fine to me, pass.','cut':'{"verdict": "pa','braces':'{}','unknown':'{"verdict":"approve","objection":null}',
            'Revise':'{"verdict":"Revise","objection":"wrong scene"}','REVISE ':'{"verdict":" REVISE ","objection":"wrong scene"}',
            'list':'[{"verdict":"pass"}]','two':'{"verdict":"revise","objection":"x"} then {"verdict":"pass"}',
            'Pass':'{"verdict":"Pass","objection":null}','fenced':'```json\n{"verdict":"pass","objection":null}\n```'}[mode]
_gen=fake.Fake._generate
def gen(self,messages,stop=None,run_manager=None,**kw):
    is_reader=self.role in READERS and not (self.graph=='filmreader' and self.role=='reader')     # the Film Reader's 'reader' role writes the scene names
    m=MODE['reader'] if is_reader else (MODE['writer'] if self.role not in('analyst','classify','kinds','attribute') else None)
    if m is None: return _gen(self,messages,stop,run_manager,**kw)
    txt=raw_reader(m) if is_reader else {'empty':'','prose':'Here is the line you asked for.','cut':'{"lines":[{"id":"w01","line":"The'}[m]
    return ChatResult(generations=[ChatGeneration(message=AIMessage(content=txt))])
fake.Fake._generate=gen

W=R.rockon(); RK=K.sample(); F=RK['splices'][0]['film']
T=[{k:x.get(k) for k in('id','slot','max_chars','max_words','scenes')} for x in json.load(open(os.path.join(R.EV,'tasks','writer.json')))]
srt='\n\n'.join(f"{i+1}\n00:00:{10+i*4:02d},000 --> 00:00:{12+i*4:02d},000\n{t}" for i,t in enumerate(['Hello there.','Where is he?','Gone.','We should go.','Now.']))
def surfaces():
    """How many things each surface would show a viewer under the current fault."""
    out={}
    def one(k,f):
        try: out[k]=f()
        except api.AIError: out[k]=0          # the call failed as a whole: nothing shown, the job is retried later
    one('reelview',lambda:len(api.run_reelview(W,T)['shown']))
    one('booth_watch',lambda:int(api.booth_ask('Where was I held the longest?','watch',watch=W)['shown'] is not None))
    one('booth_rack',lambda:int(api.booth_ask('Who do I sync with most?','rack',rack=RK)['shown'] is not None))
    one('rack_line',lambda:int(api.rack_lines(RK)['shown'] is not None))
    one('splice_lines',lambda:int(api.splice_lines(RK,F)['shown'] is not None))
    one('introspect',lambda:int(bool(api.introspect_next(W,[dict(q='What stayed with you?',a='The ending',declined=False)],[]).get('question'))))
    one('film_reader',lambda:sum(1 for s in api.read_film(srt,'Test film',1)['scenes'] if s.get('film_side')))
    return out
MODE['reader']=None; base=surfaces(); print('baseline (reader passes)    ',base)
assert all(v>0 for v in base.values()),base
fails=[]
for mode in ('empty','prose','cut','braces','unknown','Revise','REVISE ','two','raise'):
    MODE['reader']=mode
    try: got=surfaces()
    except Exception as e: got={'error':f'{type(e).__name__}: {e}'}
    leak={k:v for k,v in got.items() if v}
    print(f'reader -> {mode!r:12}',got,'' if not leak else '  <-- SHOWN WITHOUT A PASS')
    if leak: fails.append((mode,leak))
for mode in ('Pass','fenced','list'):            # an explicit pass in another case or inside a code fence is still a pass
    MODE['reader']=mode; got=surfaces(); print(f'reader -> {mode!r:12}',got)
    assert got==base,(mode,got)
MODE['reader']=None
for mode in ('empty','prose','cut'):       # the writing role fails: nothing may be shown from it
    MODE['writer']=mode
    r=api.run_reelview(W,T); print(f'writer -> {mode!r:12} reelview shown',len(r['shown']),'withheld',len(r['withheld']))
    if r['shown']: fails.append(('writer '+mode,len(r['shown'])))
    if sorted(x['id'] for x in r['withheld'])!=sorted(t['id'] for t in T): fails.append(('writer '+mode,'each place must be withheld exactly once'))
MODE['writer']=None
# provider errors are sorted so the runner does the right thing (pause everything only when the money is gone)
for msg,want in [('Error code: 429 - insufficient_quota: You exceeded your current quota, please check your plan and billing','no_credit'),
                 ('402 Your prepayment credits are depleted','no_credit'),
                 ('429 RESOURCE_EXHAUSTED: Quota exceeded for metric generate_content_requests_per_minute','rate_limited'),
                 ('RateLimitError: Error code: 429 - Rate limit reached for requests','rate_limited'),
                 ('Request timed out.','timeout'),('APIConnectionError: Connection error.','provider')]:
    got=api._code(Exception(msg)); print(f'error sort {want:12} got {got}')
    if got!=want: fails.append(('error sort',msg,got))
if fails: raise SystemExit('FAIL-OPEN: '+json.dumps(fails))
print('ALL OK')
