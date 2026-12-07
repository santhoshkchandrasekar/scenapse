"""python3 voice/variety.py <label> ...  Code check on one cassette: stamped doubt words, repeated verbs, repeated openings, first person, sensor words."""
import json,sys,re,collections
HEDGE=['seems','seemed','maybe','perhaps','might','may','looks like','hard to say']
VERB=['held','kept','stopped','caught','reached','got through','pulled','stayed','lost','drift','went by','slid']
BAN=r"\b(moved|shifted|still|stillness|seat|pulse|heart|reading|body|sensor|record|seconds|minutes|bpm)\b|\d"
def check(lines):
    f=[]; noq=[re.sub(r'"[^"]*"','',l) for l in lines]
    for w in HEDGE:
        n=sum(1 for l in noq if re.search(r'\b'+w+r'\b',l,re.I))
        if n>1: f.append(f'hedge "{w}" in {n} lines')
    for w in VERB:
        n=sum(1 for l in noq if re.search(r'\b'+w,l,re.I))
        if n>2: f.append(f'verb "{w}" in {n} lines')
    op=collections.Counter(' '.join(l.split()[:2]).lower() for l in lines)
    f+= [f'opening "{k}" x{v}' for k,v in op.items() if v>1]
    f+= [f'first person: {l}' for l in noq if re.search(r"\b(I|I'm|we|me|my|our)\b",l)]
    f+= [f'sensor word: {l}' for l in noq if re.search(BAN,l,re.I)]
    return f
if __name__=='__main__':
    for lab in sys.argv[1:]:
        d=json.load(open(f'runs/{lab}/writer.json'))['cases']
        lines=[(v['out'] or {}).get('line') or '' for v in d.values()]
        f=check(lines); print(lab,'CLEAN' if not f else f)
