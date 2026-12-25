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
# Film Reader: the scenes cover the film without a gap, and a description too long for the Reel's two lines is never shown
import film_reader as F, fake
_st=lambda s:f"{s//3600:02d}:{s%3600//60:02d}:{s%60:02d},000"
_at=[20,24,28,33,37,41,46,50,54,58,63, 100,104,108,113,117,121,126,130,134,138,143,147, 230,234,238,243,247,251,256,260,264,268,273,277, 300,304,309,313,317,322,326,330,335,339,343,348]
srt="\n\n".join(f"{n+1}\n{_st(a)} --> {_st(a+2)}\nLine {n+1} of the talk." for n,a in enumerate(_at))
m=api.read_film(srt,'Gap film',7); sc=m['scenes']; z=[(R.secs(s['t0']),R.secs(s['t1'])) for s in sc]
assert z[0][0]==0 and z[-1][1]==420 and all(a[1]==b[0] for a,b in zip(z,z[1:])) and all(s['secs']==b-a>0 for s,(a,b) in zip(sc,z)),z
assert [s['source'] for s in sc]==['dialogue','dialogue','silence','dialogue','dialogue','silence'],sc      # a pause of a minute or more is its own scene; a shorter one joins the scene before it
print('film reader:',len(sc),'scenes, no gap from 0:00:00 to',sc[-1]['t1'])
_one=F.cut([dict(a=10,b=12,text='x') for _ in range(1)]+[dict(a=200+4*k,b=202+4*k,text='x') for k in range(20)]+[dict(a=400,b=402,text='Who is that')]+[dict(a=600+4*k,b=602+4*k,text='x') for k in range(20)],700)
assert all(x['b']-x['a']>=F.MIN for x in _one),[(x['a'],x['b']) for x in _one]; print('film reader: a line alone between two silences still makes a scene of',F.MIN,'s or more')
_reply=fake.reply; fake.reply=lambda g,r,ms:(dict(scenes=[dict(x,film_side='Two people talk for a long while about a great many things that do not fit in two short lines.') for x in _reply(g,r,ms)['scenes']]) if g=='filmreader' and r=='reader' and 'scenes' in (fake._last(ms) or {}) else _reply(g,r,ms))
try: m=api.read_film(srt,'Gap film',7)
finally: fake.reply=_reply
assert all(not s['film_side'] for s in m['scenes']) and all('longer than 80' in w['why'] for w in m['withheld']) and len(m['withheld'])==4,m['withheld']; print('film reader: a description over',F.LINE,'characters is held back')
print('ALL OK')
