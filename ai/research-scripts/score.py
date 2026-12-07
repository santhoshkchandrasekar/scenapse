# View formula scoring + diverse top-3 selection on Rock On candidates (inputs hand-entered from the scene table and field memos)
W_S,W_N,W_W=0.45,0.35,0.20; GATE_C=0.5; GATE_N=0.34
ARC={1:'A',2:'A',3:'A',4:'A',5:'A',6:'B',7:'B',8:'B',9:'B',10:'C',11:'C',12:'C',13:'D',14:'D',15:'D',16:'D',17:'E',18:'E',19:'E',20:'F',21:'F',22:'F',23:'F',24:'F'}
# id, kind, scenes, S, W, claim dims, said dims, c_event, c_attr, c_sync
C=[
('c1','QUIET HIT (hush)',[16],0.85,1.00,{'where','how_body'},{'where'},0.75,0.95,0.95),
('c2','TURN',[19,21,22,23,24],1.00,1.00,{'where','how_body','when'},{'where'},0.85,0.70,1.0),
('c3','UNSAID clean reaction',[17],0.85,0.00,{'where','how_body'},set(),0.90,0.80,0.95),
('c4','UNSAID held',[7],0.80,0.00,{'where','how_body'},set(),0.60,0.90,1.0),
('c5','ECHO laugh (KD?)',[6],0.55,0.67,{'where','how_body'},{'how_body'},0.80,0.50,0.95),
('c6','TIMING early (pre-entry burst)',[14],0.95,1.00,{'when','how_body'},{'where'},0.85,0.20,0.95),
('c7','UNSAID burst at label deal',[10],1.00,0.00,{'where','how_body'},set(),0.85,0.20,0.95),
('c8','RETURN still when they sang',[5,16,19],0.60,0.00,{'where','how_body','pattern'},set(),0.60,0.94,1.0),
('c9','UNSAID small rise, second chance line',[8],0.35,0.00,{'where','how_body'},set(),0.70,0.60,0.95),
]
rows=[]
for cid,k,sc,S,W,dv,ds,ce,ca,cs in C:
    Cf=ce*ca*cs; N=len(dv-ds)/len(dv); base=W_S*S+W_N*N+W_W*W
    ok=Cf>=GATE_C and N>=GATE_N
    rows.append(dict(id=cid,kind=k,sc=sc,arcs={ARC[s] for s in sc},S=S,W=W,N=N,C=Cf,U=Cf*base if ok else 0,ok=ok))
for r in sorted(rows,key=lambda r:-r['U']):
    print(f"{r['id']} {r['kind']:<36} C={r['C']:.2f} S={r['S']:.2f} N={r['N']:.2f} W={r['W']:.2f} U={r['U']:.3f} {'PASS' if r['ok'] else 'GATED'}")
def pick(rows,k=3):
    pool=[r for r in rows if r['ok']]; chosen=[]
    while pool and len(chosen)<k:
        def adj(r):
            u=r['U']
            for c in chosen:
                if set(r['sc'])&set(c['sc']): return 0
                if r['arcs']&c['arcs']: u*=0.5
                if r['kind'].split()[0]==c['kind'].split()[0]: u*=0.7
            return u
        # slot rules: by the 3rd pick need >=1 with W>=0.67 and >=1 with W<=0.33
        if len(chosen)==2:
            need_said=not any(c['W']>=0.67 for c in chosen); need_unsaid=not any(c['W']<=0.33 for c in chosen)
            cand=[r for r in pool if (not need_said or r['W']>=0.67) and (not need_unsaid or r['W']<=0.33)] or pool
        else: cand=pool
        best=max(cand,key=adj)
        if adj(best)==0: break
        chosen.append(best); pool.remove(best)
    return chosen
print("TOP 3:",[ (c['id'],c['kind']) for c in pick(rows)])
