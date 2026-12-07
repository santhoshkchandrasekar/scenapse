# Watch HR part of the proposed body engine, run on the Rock On watch export.
import re,sys,numpy as np,pandas as pd
txt=open(sys.argv[1],encoding='utf-8').read()
rows=[]
for m in re.finditer(r'<type>HKQuantityTypeIdentifierHeartRate</type>.*?<low value="(\d{14})-0500"/>.*?<value xsi:type="PQ" value="([\d.]+)"',txt,re.S):
    ts,v=m.groups()
    if ts.startswith('20261125'): rows.append((pd.to_datetime(ts,format='%Y%m%d%H%M%S'),float(v)))
d=pd.DataFrame(rows,columns=['time','hr']).drop_duplicates('time').sort_values('time')
play=pd.Timestamp('2026-11-25 21:50:00'); stop=play+pd.Timedelta(seconds=53*60+35)
d=d[(d.time>=play)&(d.time<=stop)].reset_index(drop=True)
d['film']=(d.time-play).dt.total_seconds()+46*60+13
def ft(f): return f"{int(f//3600)}:{int(f%3600//60):02d}:{int(f%60):02d}"
# session resting level R = 20th percentile of the first 10 minutes of film (settled-in)
R=np.percentile(d.hr[d.film<d.film.min()+600],20)
B=d.set_index('time').hr.rolling('180s',center=True).median().values
d['ex']=d.hr-B
res_sd=np.std(d.ex[np.abs(d.ex)<8])
thr=max(8,2*res_sd)
print(f"samples {len(d)}  R(rest)={R:.1f}  residual SD={res_sd:.2f}  rise threshold={thr:.1f} bpm")
ev=[];cur=None
for _,r in d.iterrows():
    if r.ex>=thr:
        if cur and r.film-cur[1]<=20: cur[1]=r.film; cur[2]=max(cur[2],r.hr)
        else: cur=[r.film,r.film,r.hr]; ev.append(cur)
print("pulse rises:",", ".join(f"{ft(a)} pk {int(p)}" for a,b,p in ev))
scenes=[(1,'0:46:13'),(2,'0:47:00'),(3,'0:49:20'),(4,'0:51:30'),(5,'0:53:20'),(6,'0:56:40'),(7,'1:01:00'),(8,'1:07:10'),(9,'1:08:45'),(10,'1:09:40'),(11,'1:13:20'),(12,'1:15:00'),(13,'1:19:25'),(14,'1:22:00'),(15,'1:23:15'),(16,'1:24:06'),(17,'1:26:40'),(18,'1:27:50'),(19,'1:28:30'),(20,'1:33:00'),(21,'1:34:00'),(22,'1:35:40'),(23,'1:37:30'),(24,'1:38:35')]
tos=lambda s: sum(int(x)*m for x,m in zip(s.split(':'),[3600,60,1]))
st=[tos(s) for _,s in scenes]+[tos('1:39:48')]
print("scene  medianHR  vsR   settle(>=4 below R for >=60s)")
for i,(n,_) in enumerate(scenes):
    w=d[(d.film>=st[i])&(d.film<st[i+1])]
    below=w[w.hr<=R-4]
    span=(below.film.max()-below.film.min()) if len(below)>1 else 0
    print(f"{n:>5} {w.hr.median():8.1f} {w.hr.median()-R:+5.1f}   {'yes' if span>=60 else 'no'}")
# HR around Aditya's entry 1:24:10
w=d[(d.film>=tos('1:23:40'))&(d.film<=tos('1:25:10'))]
print("HR 1:23:40-1:25:10:",list(w.hr.astype(int)))
