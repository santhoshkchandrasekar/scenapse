"""Offline tests of api.py with the stand-in model: shapes, withheld handling, and that two calls never share data.
SCENAPSE_AI_FAKE=1 python3 test_api.py"""
import os,json,copy; os.environ['SCENAPSE_AI_FAKE']='1'
from concurrent.futures import ThreadPoolExecutor
import api, reelview_graph as R, rack as K
W=R.rockon(); RK=K.sample()
T=[{k:x.get(k) for k in('id','slot','max_chars','max_words','scenes')} for x in json.load(open(os.path.join(R.EV,'tasks','writer.json')))]
r=api.run_reelview(W,T); assert {x['id'] for x in r['shown']}|{x['id'] for x in r['withheld']}=={t['id'] for t in T},r; print('reelview',len(r['shown']),'shown',len(r['withheld']),'withheld')
u=r['usage']['by_model']; ck=R.CFG['checker'][1]; assert u.get(ck,{}).get('calls',0)>=len(r['shown']),u; print('spend tally sees the second reader:',u[ck]['calls'],'calls on',ck,'(they run in pool threads)')
import voice_gate as V; assert V.check_tag('2','battle moments') and not V.check_tag('2','times in the battle'); print('a retired word in a tag is refused')
for sc in('watch','rack'):
    b=api.booth_ask('Where was I held the longest?',sc,watch=W,rack=RK); assert (b['shown'] is None)!=(b['withheld'] is None); print('booth',sc,b['shown'] or b['withheld'])
for bad in(('', 'rack'),('x','world')):
    try: api.booth_ask(*bad,watch=W,rack=RK); raise SystemExit('should have raised')
    except ValueError: pass
l=api.rack_lines(RK); assert l['shown'] and l['withheld'] is None,l; print('rack line',l['shown']['line'])
s=api.splice_lines(RK,'filmx'); assert s['shown']['headline']; print('splice',s['shown']['headline']['line'])
h=api.history(RK); assert h['watches_on_rack']==4
n=api.introspect_next(W); assert n['question']=='What stayed with you?' and n['number']==1
n2=api.introspect_next(W,[dict(q=n['question'],a='The ending',declined=False)],[]); assert n2['question'] and n2['asked_scenes'],n2; print('introspect',n2['question'],n2['about'])
a=api.introspect_answer(W,'The ending',n2['asked_scenes'],[]); assert a['covered']==sorted(n2['asked_scenes'])
# two viewers at once: each call must see only its own Rack
A=copy.deepcopy(RK); B=copy.deepcopy(RK); B['splices']=B['splices'][:2]
with ThreadPoolExecutor(8) as ex: res=list(ex.map(lambda i:api.history(A if i%2 else B)['watches_on_rack'],range(40)))
assert res==[4 if i%2 else 2 for i in range(40)],res
try: K.ledger(); raise SystemExit('data leaked out of a call')
except RuntimeError: pass
print('ALL OK')
