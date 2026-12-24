"""Headline drill (no model, no keys, no cost).

The Main View's line (slot watch_headline) says what the Watch was like, in experience words (CAS-12). Before Dec 24 2026 the
code only refused a digit, so "You talked about three scenes. Your Reel adds the cellar." passed with the number spelled out.
This keeps the check honest both ways:
  - a headline that counts, names a part of the app, reports what the viewer talked about, or runs to two sentences is refused by code alone;
  - the headlines real models wrote (Rock On, Tears of Steel) and lines of the same kind still pass.
python3 test_headline.py"""
import os; os.environ['SCENAPSE_AI_FAKE']='1'
import voice_gate as V
import reelview_graph as R
BAD=["You talked about three scenes. Your Reel adds the cellar.",
     "You talked about three scenes and the cellar came on top.",
     "The film caught you in several places after the wedding.",
     "Both of the last scenes kept you in the film.",
     "The contest reached you twice before the end.",
     "Your Reel says the cellar caught you first.",
     "The Rack has nothing like the night Aditya came back.",
     "You never mentioned the night watch, and it kept you.",
     "You said nothing about the letter, yet the letter stopped you.",
     "The cellar caught you. The exorcism kept you."]
GOOD=["The clapping game had you before the first scare did.",
      "The film reached you most when Aditya came back to sing.",
      "The bridge breakup stayed with you through the retake and beyond.",
      "The bridge stayed with you long after the crew restaged the breakup.",
      "You were immersed, most of all in the third act.",
      "The film lost you after the wedding and won you back at the contest.",
      "Was it the verdict or the silence after it that stopped you?",
      'The reunion "hit like a train" and the film never let go after.']
missed=[s for s in BAD if not V.check_headline(s)]
wrong=[(s,V.check_headline(s)) for s in GOOD if V.check_headline(s)]
print('weak headlines refused by code:',len(BAD)-len(missed),'of',len(BAD),'| missed:',missed)
print('good headlines wrongly refused:',len(wrong),'of',len(GOOD),wrong)
assert not missed and not wrong
# a scene's own name is story, not the app
assert not V.check_headline("The night Watch kept you long after the shout.",own={'the','night','watch'})
# the graph's code gate applies it to the headline slot only
R.bind(R.rockon()); sc=[R.SC['s7']]
def gate(slot,line): return R.code_gate([dict(id='x',slot=slot,scenes=sc,max_words=12)],[dict(id='x',line=line,stat=None,unit=None,proof=['s7'])])
assert 'x' in gate('watch_headline',BAD[1]) and 'x' not in gate('watch_headline',GOOD[1])
assert not any('headline' in i for i in gate('beat_view_unsaid',"You never mentioned the news, and it kept you.").get('x',[]))
print('ALL OK')
