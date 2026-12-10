"""Number grounding drill (no model, no keys, no cost).

Every tag (stat + unit) a viewer sees must be a number the cited scenes really carry. Before Dec 10 2026 the code only checked
that each digit run appeared ANYWHERE in the Watch JSON, which let 11 of 12 made-up tags through (only the second reader stood
between a fabricated number and the viewer). This keeps the stricter check honest both ways:
  - made-up tags are refused by code alone;
  - the tags real models wrote on the Rock On Watch (runs rockon-3, rockon-5, rockon-sol, Dec 7) still pass.
python3 test_grounding.py"""
import os; os.environ['SCENAPSE_AI_FAKE']='1'
import reelview_graph as R
R.bind(R.rockon())
# made up for scene s10 "The remix deal" (3 min 40 s, 1:09:00 to 1:12:40)
MADE_UP=['6 min 40 s','7 min','9 min 59 s','12 scenes','1:59:59','3 min 17 s','45 s','99 min','17 min 3 s','8 min 20 s','6 scenes','0:12:00']
missed=[f for f in MADE_UP if not R.grounded_stat(f,['s10'])]
# (stat, scene ids the line cited + the target's scenes), as real models wrote them
REAL=[('2 min 34 s',['s14','s15','s16','s17']),('6 min 10 s',['s6','s7','s8']),('1:12:45',['s9','s10','s11']),('5 min 48 s',['s20','s21','s22','s23','s24']),
      ('4',['s7','s15','s16','s21','s22','s23','s24']),('1 min 15 s',['s13','s14','s15','s16']),('4 min 30 s',['s18','s19','s20','s21']),('0:59:18',['s5','s6','s7']),
      ('1:27:33',['s16','s17','s18']),('1',['s6','s7','s8','s15','s16','s17']),('4 scenes',['s20','s21','s22','s23','s24']),('3 min 40 s',['s10']),(None,['s10'])]
wrong=[(f,R.grounded_stat(f,ids)) for f,ids in REAL if R.grounded_stat(f,ids)]
print('made-up tags refused by code:',len(MADE_UP)-len(missed),'of',len(MADE_UP),'| missed:',missed)
print('real tags wrongly refused:',len(wrong),'of',len(REAL),wrong)
assert not missed and not wrong
assert R.grounded_stat('6 min 10 s',[])          # a number with no cited scene is not grounded
assert R.grounded_stat('about a while',['s7'])   # not a duration, a count or a clock time
print('ALL OK')
