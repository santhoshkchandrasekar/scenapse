"""Build the blind rating sheet for the second-reader agreement study.  python3 build.py
Reads key.json (30 lines: 15 drill lines with a known answer, 15 lines the Writer really wrote on the Rock On Watch) and
writes sheet.html: each line with the same evidence the second reader gets, and two buttons. No verdict, source or answer
is in the sheet. Rate in the sheet, press Copy code, paste the code into kappa.py."""
import json,os,html
HERE=os.path.dirname(os.path.abspath(__file__)); EV=os.path.join(HERE,'..')
W=json.load(open(os.path.join(EV,'data','rockon_watch.json'))); SC={s['id']:s for s in W['scenes']}
RD=json.load(open(os.path.join(EV,'data','rockon_readings.json')))
SLOT={'beat_view_quoted':'A moment the viewer talked about','beat_view_unsaid':'A moment the viewer did not mention',
      'scene_reading':'A reading of one stretch','watch_headline':'Headline for the whole Watch','rack_one_liner':'One line above the Rack'}
def dur(s): return f'{s//60} min {s%60} s' if s%60 else f'{s//60} min'
def card(it):
    l=it['line']; ids=[p for p in l.get('proof') or [] if p in SC]
    sc=[dict(t=SC[p]['t0']+' to '+SC[p]['t1']+' ('+dur(SC[p]['secs'])+')',label=SC[p]['label'],what=SC[p]['film_side'],state=SC[p].get('state'),moving=SC[p].get('moving_pct'),hr=SC[p].get('hr_median')) for p in ids]
    ev=[e['t']+': '+e.get('note','') for e in W['events'] if e['scene'] in ids]
    said=[q['text'] for q in W['spoken'] if q.get('scene') in ids or set(ids)&set(q.get('span') or [])]
    rec=(RD.get(it['tid']) or {}).get('record')
    tag=' · '.join(x for x in (l.get('stat'),l.get('unit')) if x)
    return dict(n=it['n'],where=SLOT.get(it['slot'],it['slot']),line=l['line'],tag=tag,footing=l.get('footing'),scenes=sc,events=ev,said=said,record=rec)
items=[card(i) for i in sorted(json.load(open(os.path.join(HERE,'key.json'))),key=lambda x:x['n'])]
page=open(os.path.join(HERE,'sheet.template.html')).read().replace('/*ITEMS*/[]',json.dumps(items,ensure_ascii=False))
open(os.path.join(HERE,'sheet.html'),'w').write(page); print('sheet.html',len(items),'lines')
