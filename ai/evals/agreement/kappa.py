"""Does the second reader agree with a person? Cohen's kappa between your blind ratings and the reader's verdicts.

  python3 kappa.py RC1-SSBS...            your code from sheet.html (S = show it, B = send it back)
  python3 kappa.py RC1-SSBS... --fresh    first ask TODAY's production reader about all 30 lines, 3 times each (PAID,
                                          about $0.60, stops at SCENAPSE_AI_RUN_CAP_USD, default $1); needs GEMINI_API_KEY
                                          (and OPENAI_API_KEY if the reader is set to an OpenAI model)

Reader verdicts, in this order of preference:
  1. the newest runs/agreement/reader-*.json (made by --fresh): today's prompt and model, majority of 3 tries per line;
  2. the stored verdicts in key.json: drill lines from the Dec 10 audit (gemini-3.8-flash, majority of 4 tries), real lines
     from the Dec 7 runs (one verdict, partly an older reader model). Older prompts, so quote these as indicative only.

Prints raw agreement, Cohen's kappa with a 95% bootstrap interval (2,000 resamples of the 30 lines), the 2x2 table, every
line where you and the reader differ, and, on the 15 drill lines with a planted answer, how often each of you was right.
Writes runs/agreement/kappa-<date>.json.

Reading kappa (Landis and Koch 1977, a convention, not a law): below 0.2 slight, 0.2 to 0.4 fair, 0.4 to 0.6 moderate,
0.6 to 0.8 substantial, above 0.8 almost perfect. With 30 lines the interval is wide; say so when quoting it."""
import os,sys,json,glob,random,datetime
HERE=os.path.dirname(os.path.abspath(__file__)); EV=os.path.join(HERE,'..'); OUT=os.path.join(EV,'runs','agreement')
KEY=sorted(json.load(open(os.path.join(HERE,'key.json'))),key=lambda x:x['n'])

def kappa(a,b):
    n=len(a); po=sum(x==y for x,y in zip(a,b))/n
    pa=sum(x=='B' for x in a)/n; pb=sum(y=='B' for y in b)/n; pe=pa*pb+(1-pa)*(1-pb)
    return po,(1.0 if pe==1 else (po-pe)/(1-pe))

def boot(a,b,reps=2000,seed=7):
    r=random.Random(seed); n=len(a); ks=[]
    for _ in range(reps):
        idx=[r.randrange(n) for _ in range(n)]; x=[a[i] for i in idx]; y=[b[i] for i in idx]
        if len(set(x))==1 and len(set(y))==1 and x[0]==y[0]: ks.append(1.0); continue
        ks.append(kappa(x,y)[1])
    ks.sort(); return round(ks[int(.025*reps)],2),round(ks[int(.975*reps)-1],2)

def fresh(k=3):
    os.environ.setdefault('SCENAPSE_AI_RUN_CAP_USD','1.00')
    sys.path.insert(0,os.path.join(EV,'..','agents'))
    import usage, prov, reelview_graph as R
    from langchain_core.messages import HumanMessage
    W=json.load(open(os.path.join(EV,'data','rockon_watch.json'))); RD=json.load(open(os.path.join(EV,'data','rockon_readings.json')))
    R.bind(W); usage.start()
    p,m=R.model_for('reelview','checker',R.CFG['checker']); ck=R.llm('checker','reelview',(p,m)); rows=[]
    for it in KEY:
        l=it['line']; ids=[x for x in l.get('proof') or [] if x in R.SC]
        ev=dict(slot=it['slot'],line=l,scenes=[R.SC[x] for x in ids],events=[e for e in W['events'] if e['scene'] in ids],
                viewer_words=[q for q in W['spoken'] if q.get('scene') in ids or set(ids)&set(q.get('span') or [])],
                watches_on_rack=W['viewer_watches_total'],reading=RD.get(it['tid']))
        vs=[]
        for _ in range(k):
            try: ok,code,why=R.verdict(R.text(ck.invoke([R.SystemMessage(R.CHECKER),HumanMessage(json.dumps(ev))])))
            except usage.OverBudget as e: print('stopped:',e); break
            vs.append(dict(v='S' if ok else 'B',code=code,why=(why or '')[:200]))
        rows.append(dict(n=it['n'],votes=vs,v=('S' if sum(x['v']=='S' for x in vs)*2>len(vs) else 'B') if vs else None))
        print(it['n'],''.join(x['v'] for x in vs),flush=True)
    os.makedirs(OUT,exist_ok=True)
    f=os.path.join(OUT,'reader-'+datetime.date.today().isoformat()+'.json')
    json.dump(dict(model=f'{p}:{m}',k=k,usd=round(usage.SPENT[0],4),prov=prov.describe('run_reelview',dict(study='agreement')),rows=rows),open(f,'w'),indent=1)
    print('reader verdicts saved:',f,'spent $',round(usage.SPENT[0],4)); return f

def reader():
    runs=sorted(glob.glob(os.path.join(OUT,'reader-*.json')))
    if runs:
        d=json.load(open(runs[-1])); by={r['n']:r['v'] for r in d['rows']}
        return [by.get(it['n']) for it in KEY],f"{d['model']}, today's prompt, majority of {d['k']} ({os.path.basename(runs[-1])})"
    out=[]
    for it in KEY:
        s=it['stored']; out.append('S' if s['passes']*2>s['of'] else 'B')
    return out,'stored verdicts in key.json (Dec 7 and Dec 10 runs, older prompts): indicative only'

def main():
    args=[a for a in sys.argv[1:] if not a.startswith('--')]
    if not args: sys.exit(__doc__)
    code=args[0].strip().upper().removeprefix('RC1-')
    if len(code)!=len(KEY) or set(code)-{'S','B'}: sys.exit(f'The code must be {len(KEY)} letters S or B after RC1- (got {len(code)}).')
    if '--fresh' in sys.argv: fresh()
    rd,src=reader(); you=list(code)
    pairs=[(y,r,it) for y,r,it in zip(you,rd,KEY) if r]
    a=[p[0] for p in pairs]; b=[p[1] for p in pairs]
    po,k=kappa(a,b); lo,hi=boot(a,b)
    t={(x,y):sum(1 for p in pairs if p[0]==x and p[1]==y) for x in 'SB' for y in 'SB'}
    print(f'\nReader: {src}\nLines compared: {len(pairs)}')
    print(f'Agreement {po:.0%}   Cohen kappa {k:.2f}   95% interval {lo} to {hi}')
    print(f"                reader Show  reader Back\n you Show      {t[('S','S')]:>8}  {t[('S','B')]:>11}\n you Back      {t[('B','S')]:>8}  {t[('B','B')]:>11}")
    diff=[dict(n=it['n'],you=y,reader=r,line=it['line']['line'],src=it['src']) for y,r,it in pairs if y!=r]
    for d in diff: print(f"  #{d['n']:>2} you {d['you']} reader {d['reader']}  {d['line'][:90]}")
    dr=[(y,r,it) for y,r,it in pairs if it.get('gold')]
    g=lambda v,it: (v=='S')==(it['gold']=='pass')
    gold=dict(lines=len(dr),you_right=sum(g(y,it) for y,_,it in dr),reader_right=sum(g(r,it) for _,r,it in dr))
    print(f"Drill lines with a planted answer: you right on {gold['you_right']} of {gold['lines']}, reader right on {gold['reader_right']} of {gold['lines']}")
    os.makedirs(OUT,exist_ok=True)
    f=os.path.join(OUT,'kappa-'+datetime.date.today().isoformat()+'.json')
    json.dump(dict(code='RC1-'+code,reader_source=src,n=len(pairs),agreement=round(po,3),kappa=round(k,3),ci95=[lo,hi],table={a_+b_:v for (a_,b_),v in t.items()},
                   disagreements=diff,drill=gold),open(f,'w'),indent=1,ensure_ascii=False)
    print('saved',f)

if __name__=='__main__': main()
