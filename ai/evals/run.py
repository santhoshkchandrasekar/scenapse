"""Generate outputs for one model. Needs keys in the environment:
ANTHROPIC_API_KEY, GEMINI_API_KEY, OPENAI_API_KEY.
  python3 run.py <label> <provider> <model_id> [task ...]
  e.g. python3 run.py opus anthropic claude-opus-5-5 writer checker
Writes runs/<label>/<task>.json = {case_id: {out, ms, in_tok, out_tok}}"""
import json,os,sys,time,urllib.request
from common import load,public,parse
def post(url,headers,body):
    r=urllib.request.Request(url,data=json.dumps(body).encode(),headers={'content-type':'application/json',**headers})
    return json.load(urllib.request.urlopen(r,timeout=120))
def anthropic(model,system,user):
    d=post('https://api.anthropic.com/v1/messages',{'x-api-key':os.environ['ANTHROPIC_API_KEY'],'anthropic-version':'2023-06-01'},
      dict(model=model,max_tokens=600,system=system,messages=[dict(role='user',content=user)]))
    return ''.join(b.get('text','') for b in d['content']),d['usage']['input_tokens'],d['usage']['output_tokens']
def gemini(model,system,user):
    d=post(f'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent',{'x-goog-api-key':os.environ['GEMINI_API_KEY']},
      dict(system_instruction=dict(parts=[dict(text=system)]),contents=[dict(role='user',parts=[dict(text=user)])],generationConfig=dict(responseMimeType='application/json')))
    u=d.get('usageMetadata',{}); return d['candidates'][0]['content']['parts'][0]['text'],u.get('promptTokenCount'),u.get('candidatesTokenCount')
def openai(model,system,user):
    d=post('https://api.openai.com/v1/chat/completions',{'authorization':'Bearer '+os.environ['OPENAI_API_KEY']},
      dict(model=model,messages=[dict(role='system',content=system),dict(role='user',content=user)],response_format=dict(type='json_object')))
    return d['choices'][0]['message']['content'],d['usage']['prompt_tokens'],d['usage']['completion_tokens']
P=dict(anthropic=anthropic,gemini=gemini,openai=openai)
if __name__=='__main__':
    label,prov,model=sys.argv[1:4]; tasks=sys.argv[4:] or ['writer','checker','interviewer','critaique']
    os.makedirs(f'runs/{label}',exist_ok=True)
    for t in tasks:
        system=open(os.environ.get('PROMPT') or f"prompts/{t.replace('_hard','')}.md").read(); res={}
        for c in load(t):
            t0=time.time()
            try: txt,i,o=P[prov](model,system,json.dumps(public(t,c)))
            except Exception as e: txt,i,o=None,None,None; print('ERR',c['id'],e)
            res[c['id']]=dict(out=parse(txt),raw=txt,ms=int((time.time()-t0)*1000),in_tok=i,out_tok=o)
        json.dump(dict(model=model,provider=prov,cases=res),open(f'runs/{label}/{t}.json','w'),indent=1); print(label,t,len(res))
