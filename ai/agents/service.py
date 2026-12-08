"""Development server only: api.py over HTTP with the sample data, for trying the functions by hand. The real routes live in the backend.
python3 -m uvicorn service:app --port 8100"""
import json,os
from fastapi import FastAPI,Body
import api, reelview_graph as R, rack as K
WATCH=R.rockon(); RACK=K.sample()
TARGETS=[{k:x.get(k) for k in('id','slot','max_chars','max_words','scenes')} for x in json.load(open(os.path.join(R.EV,'tasks','writer.json')))]
app=FastAPI(title='Scenapse AI (dev)')
@app.get('/health')
def health(): return dict(ok=True,version=api.VERSION,models=api.models(),fake=bool(os.environ.get('SCENAPSE_AI_FAKE')))
@app.post('/reelview')
def reelview(): return api.run_reelview(WATCH,TARGETS)
@app.post('/booth')
def booth(b:dict=Body(...)): return api.booth_ask(b['question'],b.get('scope','rack'),watch=WATCH,rack=RACK)
@app.get('/rack/line')
def rack_line(): return api.rack_lines(RACK)
@app.get('/rack/history')
def hist(): return api.history(RACK)
@app.get('/splices/{film}/lines')
def sp(film:str): return api.splice_lines(RACK,film)
@app.post('/introspect/next')
def nx(b:dict=Body(...)): return api.introspect_next(WATCH,b.get('turns',[]),b.get('covered',[]))
@app.post('/introspect/answer')
def an(b:dict=Body(...)): return api.introspect_answer(WATCH,b['answer'],b.get('asked_scenes',[]),b.get('covered',[]))
