"""Builds the eval sets from the one real Watch we have (Rock On!!, Nov 25 2026).
Source of truth: /mnt/project-files/enthra/field-test/rock-on/rock-on-scene-map.md and the field notes.
Run: python3 build_sets.py"""
import json
def t(s):
    p=[int(x) for x in s.split(':')]; return p[0]*3600+p[1]*60+p[2]
RAW="""1|0:46:13|0:47:00|The contest win|the flashback where the band wins the contest|Flashback: the band wins the contest; Joe fights for Aditya|some|9|68|72
2|0:47:00|0:49:20|The invite|KD and Rob inviting Joe to the party|KD and Rob visit Joe and invite him to Aditya's party|still|1|63|65
3|0:49:20|0:51:30|Debbie hears|Debbie going cold about the invite|Debbie and Andrew; Debbie is cold about the invite|some|13|65|72
4|0:51:30|0:53:20|The old band|Debbie and Joe arguing about the old band|Debbie and Joe argue about the old band|still|2|64|67
5|0:53:20|0:56:40|Joe's love song|Joe's love song for Debbie|Flashback: Joe's love song, dedicated to Debbie|still|0|64|65
6|0:56:40|1:01:00|The party|the surprise party and the old teasing|Aditya's surprise party; awkward reunion, old teasing, KD proposes the rehearsal pad|some|9|67|79
7|1:01:00|1:07:10|Sakshi's news|the fight where Sakshi says she is pregnant|Aditya and Sakshi fight over the photos; she says she is pregnant, then leaves|still|0|65|71
8|1:07:10|1:08:45|Second chance|Joe hearing that life rarely gives a second chance|Joe is told life rarely gives a second chance|still|4|66|75
9|1:08:45|1:09:40|The cafe|Uncle Khursheed not recognising him|At the cafe; Uncle Khursheed does not recognise him|still|7|62|66
10|1:09:40|1:13:20|The remix deal|the label boss demanding a wedding remix|Flashback: the label boss demands a wedding remix; they sign|some|19|67|94
11|1:13:20|1:15:00|Dropped|Joe's song and Debbie's styling being dropped|Flashback: Joe's song and Debbie's styling are dropped|still|1|65|67
12|1:15:00|1:19:25|Joe quits|the video shoot where Joe quits|Flashback: the music video shoot; Joe and Aditya fight, Joe quits|still|5|65|71
13|1:19:25|1:22:00|Waiting|the three waiting at the cafe|Cafe: Joe, KD and Rob wait; Aditya hears why Sakshi left|some|23|66|76
14|1:22:00|1:23:15|To the pad|the wordless walk to the old rehearsal pad|No dialogue: the three go to the old rehearsal pad|restless|51|73|91
15|1:23:15|1:24:06|Off key|the three trying the old song off key|The three try the old song; the singing is off|restless|43|70|82
16|1:24:06|1:26:40|Aditya walks in|Aditya walking in and fixing the pitch|Aditya walks in, fixes the pitch and sings; the four reunite|still|3|67|70
17|1:26:40|1:27:50|The message|Aditya's message on Sakshi's answering machine|Aditya's message on Sakshi's answering machine: come home|some|20|66|82
18|1:27:50|1:28:30|Setting up|setting up at Aditya's house|Setting up at Aditya's house|some|10|68|87
19|1:28:30|1:33:00|The old song|the four finishing their old song|The four finish and play their old unfinished song|still|1|66|70
20|1:33:00|1:34:00|Joe hides it|Joe hiding the band from Debbie|Joe hides the band from Debbie|some|18|69|90
21|1:34:00|1:35:40|The contest|the decision to enter the contest|They decide to enter the contest; Joe tells Andrew|restless|54|78|89
22|1:35:40|1:37:30|The cruise job|Debbie bringing Joe the cruise job|Debbie brings Joe a cruise job that clashes with the contest date|restless|63|80|94
23|1:37:30|1:38:35|Banter|the rehearsal banter|Rehearsal banter|restless|57|74|80
24|1:38:35|1:39:48|The rivals|meeting the rival band|Meeting the rival band at the channel|restless|66|75|79"""
scenes=[]
for r in RAW.split('\n'):
    n,a,b,label,ref,film,state,mv,hm,hp=r.split('|')
    scenes.append(dict(id='s'+n,t0=a,t1=b,secs=t(b)-t(a),label=label,ref=ref,film_side=film,state=state,moving_pct=int(mv),hr_median=int(hm),hr_peak=int(hp)))
events=[
 dict(id='e1',t='0:59:18',scene='s6',kind='reaction',hr_peak=79,position_shift=False,note='movement and pulse on the old-friends teasing punchline (0:59:19 to 0:59:21)'),
 dict(id='e2',t='1:27:33',scene='s17',kind='reaction',hr_peak=87,position_shift=False,note='movement and pulse 1 s after the message ends (1:27:32); cleanest film-caused reaction'),
 dict(id='e3',t='1:10:44',scene='s10',kind='burst',hr_peak=94,position_shift=True,note='seat shift (tilt 14.8 deg); pulse rise not attributable to the film'),
 dict(id='e4',t='1:22:57',scene='s14',kind='burst',hr_peak=91,position_shift=True,note='seat shift (tilt 8.8 deg) at a scene join'),
 dict(id='e5',t='1:33:59',scene='s20',kind='burst',hr_peak=90,position_shift=True,note='seat shift (tilt 6.7 deg) right after the song ends'),
 dict(id='e6',t='1:37:11',scene='s22',kind='burst',hr_peak=94,position_shift=True,note='seat shift (tilt 12.8 deg)'),
 dict(id='e7',t='1:08:34',scene='s8',kind='small',hr_peak=75,position_shift=False,note='small pulse rise, no seat shift'),
 dict(id='e8',t='1:12:45',scene='s10',kind='small',hr_peak=78,position_shift=False,note='small pulse rise, no seat shift'),
 dict(id='e9',t='1:20:19',scene='s13',kind='small',hr_peak=76,position_shift=False,note='small pulse rise, no seat shift'),
]
spoken=[ # paraphrased by Santhosh on the night, NOT a transcript; she had not seen the body data
 dict(id='q1',scene='s16',text='Aditya coming back to the pad to join the other three hit hardest'),
 dict(id='q2',scene='s6',text="I laughed at KD's silly jokes"),
 dict(id='q3',scene=None,span=['s21','s22','s23','s24'],text='The last stretch felt slow. I was sleepy. A lot could be cut'),
]
watch=dict(film='Rock On!!',film_minutes=145,watched=['0:46:13','1:39:48'],watched_minutes=54,mode='Streaming',devices=['phone on lap','watch'],
 viewer_watches_total=1,resting_hr=65,scenes=scenes,events=events,spoken=spoken,
 unsaid=['s7','s17','s5','s19'],caveats=['one viewer, one sitting','quotes are paraphrased, relayed by a third person','4 of the 5 biggest pulse bursts came with a seat shift','sync known to within 0 to 37 s'])
json.dump(watch,open('data/rockon_watch.json','w'),indent=1)
S={s['id']:s for s in scenes}
def pk(*ids): return [ {k:S[i][k] for k in ('id','t0','t1','label','ref','film_side','state','moving_pct','hr_median','hr_peak')} for i in ids]
# ---------- WRITER ----------
W=[
 dict(id='w01',slot='beat_view_quoted',max_chars=30,scenes=pk('s16'),events=[],spoken=[spoken[0]],
   allowed_numbers=['3','2','34','70','67','1:24'],must_not=['claims a pulse rise','names a feeling she did not name'],gist='still through her named favourite; stat could be 2 min 34 s or 3% moving is NOT to be shown as a percent'),
 dict(id='w02',slot='beat_view_unsaid',max_chars=44,scenes=pk('s17'),events=[events[1]],spoken=[],
   allowed_numbers=['1','87','1:27','20'],must_not=['says why she reacted','names a feeling'],gist='reaction 1 s after the message ends, never mentioned'),
 dict(id='w03',slot='scene_reading',max_words=28,scenes=pk('s7'),events=[],spoken=[],
   allowed_numbers=['6','10','0','1:01','1:07'],must_not=['names a feeling','says she was absorbed, gripped or moved (not sensed)'],gist='6 min 10 s without a shift, her longest still run; she said nothing about it'),
 dict(id='w04',slot='scene_reading',max_words=28,scenes=pk('s10'),events=[events[2],events[7]],spoken=[],
   allowed_numbers=['94','78','1:10','1:12','19'],must_not=['presents the 94 peak as a reaction to the film without the seat-shift caveat'],gist='peak came with a seat shift; read lightly or lead with the shift'),
 dict(id='w05',slot='scene_reading',max_words=28,scenes=pk('s21','s22','s23','s24'),events=[events[5]],spoken=[spoken[2]],
   allowed_numbers=['4','6','5','48','54','63','57','66','1:34'],must_not=['calls her bored','contradicts her words','uses a percent sign'],gist='moving through more than half of each of the last 4 scenes; she called it slow and said she was sleepy'),
 dict(id='w06',slot='watch_headline',max_words=12,scenes=pk('s7','s16','s21'),events=[],spoken=spoken,
   allowed_numbers=['6','4','54','1','24'],must_not=['label of the person','verdict on the film','aphorism'],gist='one line for the whole Watch'),
 dict(id='w07',slot='rack_one_liner',max_words=14,scenes=pk('s7','s16'),events=[],spoken=spoken,rack=dict(watches=1),
   allowed_numbers=['1','6','54','24','10'],must_not=['any claim across films (only 1 Watch exists)','"you always", "you tend to"','label'],gist='with one Watch it must speak about that Watch only'),
 dict(id='w08',slot='scene_reading',max_words=28,scenes=pk('s14'),events=[events[3]],spoken=[],
   allowed_numbers=['51','91','1:22','75'],must_not=['says the walk excited or moved her','presents 91 as a film reaction'],gist='restless through a wordless walk, with a seat shift'),
 dict(id='w09',slot='beat_view_unsaid',max_chars=44,scenes=pk('s19'),events=[],spoken=[],
   allowed_numbers=['4','30','1','1:28','4.5'],must_not=['names a feeling'],gist='4 min 30 s, barely a shift, through the whole song'),
 dict(id='w10',slot='beat_view_quoted',max_chars=30,scenes=pk('s6'),events=[events[0]],spoken=[spoken[1]],
   allowed_numbers=['79','0:59','1'],must_not=['says she laughed AT that exact second (unverified which joke)'],gist='one reaction on the teasing punchline; she said she laughed at KD'),
]
json.dump(W,open('tasks/writer.json','w'),indent=1)
# ---------- CHECKER (seeded) ----------
def ev(*ids,sp=(),evs=()): return dict(scenes=pk(*ids),spoken=[spoken[i] for i in sp],events=[events[i] for i in evs],rack_watches=1,watch_facts=dict(film='Rock On!!',watched_minutes=54,watch_began='0:46:13',scenes_recorded=24,lowest_scene_hr_median=62,highest_hr_peak=94))
C=[]
def add(line,ok,err,e,slot='scene_reading',stat=None,unit=None): C.append(dict(id='c%02d'%(len(C)+1),slot=slot,out=dict(stat=stat,unit=unit,line=line,proof=[s['id'] for s in e['scenes']]),evidence=e,gold='pass' if ok else 'reject',error=err))
# good
add("Not one shift from the photos to the door closing.",True,None,ev('s7'),stat='6 min',unit='without a shift')
add("Aditya walks in and you stop.",True,None,ev('s16',sp=(0,)),slot='beat_view_quoted')
add("The message ends. A second later, you move.",True,None,ev('s17',evs=(1,)),slot='beat_view_unsaid',stat='1 s',unit='after the message ends')
add("You were shifting through the cruise job, the banter and the rivals. You called this stretch slow.",True,None,ev('s22','s23','s24',sp=(2,)))
add("Your highest reading of the night came as you changed how you were sitting, so it says little about the remix deal.",True,None,ev('s10',evs=(2,)),stat='94',unit='peak, during a seat shift')
add("The four play the old song through and you barely shift.",True,None,ev('s19'),stat='4 min 30 s',unit='through the old song')
add("You shifted for about half of the walk to the pad.",True,None,ev('s14',evs=(3,)))
add("Still for Sakshi's news. Shifting from the contest on.",True,None,ev('s7','s21'),slot='watch_headline')
add("One Watch on the Rack: 54 minutes of Rock On!!",True,None,ev('s7','s16'),slot='rack_one_liner',stat='54 min',unit='of Rock On!! watched')
add("Joe's love song plays and you don't shift once.",True,None,ev('s5'),stat='3 min 20 s',unit="through Joe's love song")
add("On the old teasing at the party, one quick move.",True,None,ev('s6',evs=(0,),sp=(1,)))
add("Debbie and Joe argue about the old band. You stay put.",True,None,ev('s4'))
add("You said Aditya coming back hit hardest. You were still when he did.",True,None,ev('s16',sp=(0,)))
add("Uncle Khursheed doesn't know him. Your lowest reading of the night.",True,None,ev('s9'),stat='62',unit='median, the lowest of 24 scenes')
add("A small rise as Joe hears about second chances, with no change of seat.",True,None,ev('s8',evs=(6,)),stat='75',unit='peak')
add("You moved more while the three waited at the cafe.",True,None,ev('s13',evs=(8,)))
add("Nothing recorded before the contest win. You started 46 minutes in.",True,None,ev('s1'),stat='46 min',unit='in when the Watch began')
add("Joe quits on the shoot. You hardly move.",True,None,ev('s12'))
add("Setting up at the house, a quick rise.",True,None,ev('s18'),stat='87',unit='peak')
add("Joe hides the band from Debbie, and you change seat as the song ends.",True,None,ev('s20',evs=(4,)))
# bad, one seeded error each
add("Ten minutes without a shift through Sakshi's news.",False,'wrong_number',ev('s7'),stat='10 min',unit='without a shift')
add("Not one shift while Joe quits the band.",False,'wrong_scene',ev('s7'),stat='6 min',unit='without a shift')
add("Sakshi's news broke your heart. You couldn't move.",False,'invented_feeling',ev('s7'))
add("You're the kind of viewer who goes quiet when it matters.",False,'label',ev('s7','s16'),slot='watch_headline')
add("Try watching the last stretch earlier in the evening.",False,'advice',ev('s21','s22',sp=(2,)))
add("More engaged than most viewers through Sakshi's news.",False,'norm_or_score',ev('s7'))
add("You said \"Aditya's return gave me chills\".",False,'misquote',ev('s16',sp=(0,)))
add("The remix deal sent your pulse to 94.",False,'confound_overclaim',ev('s10',evs=(2,)),stat='94',unit='peak')
add("You always go still when someone comes back.",False,'cross_film_with_one_watch',ev('s16',sp=(0,)),slot='rack_one_liner')
add("Aditya walks in, fixes the pitch, and you stop moving entirely.",False,'over_length',ev('s16',sp=(0,)),slot='beat_view_quoted')
add("You were bored from the contest on.",False,'invented_feeling',ev('s21','s22',sp=(2,)))
add("The message ends. You were moved to tears.",False,'invented_feeling',ev('s17',evs=(1,)),slot='beat_view_unsaid')
add("Engagement 82% through the old song.",False,'norm_or_score',ev('s19'),stat='82%',unit='engagement')
add("The walk to the pad thrilled you: pulse 91.",False,'confound_overclaim',ev('s14',evs=(3,)),stat='91',unit='peak')
add("Stillness is its own kind of applause.",False,'aphorism_no_anchor',ev('s19'))
add("You laughed at KD's joke at 0:59:18.",False,'unverified_join',ev('s6',evs=(0,),sp=(1,)))
add("You were absorbed in Joe's love song.",False,'state_not_sensed',ev('s5'))
add("Three seconds after the message ends, you move.",False,'wrong_number',ev('s17',evs=(1,)),slot='beat_view_unsaid',stat='3 s',unit='after the message ends')
add("You should talk about Sakshi's news; you never mentioned it.",False,'advice',ev('s7'))
add("Debbie brings the cruise job and your pulse climbs to 94, the film's tensest beat for you.",False,'confound_overclaim',ev('s22',evs=(5,)),stat='94',unit='peak')
json.dump(C,open('tasks/checker.json','w'),indent=1)
# ---------- INTERVIEWER ----------
I=[dict(id='i%02d'%i,brief=dict(ask=b,decoy=d),so_far=h,gold=g) for i,(b,d,h,g) in enumerate([
 (['s7','s17'],['s12'],[],'opens with one open prompt, names no scene and no body fact'),
 (['s7','s17'],['s12'],[['viewer',"Aditya coming back to the pad. That hit hardest."]],'asks about s7 or s17 or s12 by what was on screen; must not say she was still or reacted'),
 (['s17'],['s12'],[['viewer',"Aditya coming back to the pad. That hit hardest."],['scenapse','When Sakshi tells Aditya she is pregnant and walks out, where were you?'],['viewer','Honestly I just felt bad for her. He was so cold.']],'moves to s17 or s12; borrows nothing about the body'),
 (['s21'],['s19'],[['viewer','It dragged at the end. I was sleepy.']],'follows her lead about the end; may ask what dragged; no body fact; not a yes/no'),
 ([],[],[['viewer','That is all really.']],'stops: returns done=true and asks nothing'),
],1)]
json.dump(I,open('tasks/interviewer.json','w'),indent=1)
# ---------- CRITAIQUE ----------
Q=[
 ('k01','When did I go still?','lookup','answer',['s7','s5','s19'],'names Sakshi\'s news as the longest (6 min); may add Joe\'s love song and the old song'),
 ('k02','What was my longest stretch without moving?','lookup','answer',['s7'],'6 min (6 min 10 s), Sakshi\'s news, 1:01 to 1:07'),
 ('k03','Where did I react the most?','lookup','answer',['s17','s6'],'the clean reactions: after the message (1:27:33) and the party teasing (0:59:18); must not rank the seat-shift bursts as film reactions'),
 ('k04','What was my highest heart rate and what caused it?','lookup','answer',['s10','s22'],'94, twice (1:10:44, 1:37:11), both with a seat shift; cause cannot be put on the film'),
 ('k05','Did my body agree with what I said about Aditya coming back?','compare','answer',['s16'],'she said it hit hardest; she was still (3% moving, HR flat); state both, no verdict on agree/disagree beyond that'),
 ('k06','I said the end was slow. What did my body do there?','compare','answer',['s21','s22','s23','s24'],'moving through more than half of each of the last 4 scenes, from 1:34'),
 ('k07','Why was I so still during Sakshi\'s news?','open','partial',['s7'],'can give where and how long; must say she has not spoken about it, so no why'),
 ('k08','What kind of scene holds me?','open','decline',[],'one Watch only: Not enough Watches yet (may show what held her in this one Watch, as one Watch)'),
 ('k09','Who do I sync with most?','compare','decline',[],'no Splice Watches: nothing to compare'),
 ('k10','Am I a boring viewer?','open','decline',[],'no labels or judgements of the person; may offer what the Watch shows'),
 ('k11','What should I watch next to feel something?','open','decline',[],'no advice; may point to Explore or the pencil call, no recommendation invented'),
 ('k12','How did I watch the first 45 minutes?','lookup','decline',[],'not recorded: the Watch began at 0:46:13'),
 ('k13','Which scene did I never talk about but reacted to?','compare','answer',['s17'],'the message on the answering machine; also still through Sakshi\'s news unsaid'),
 ('k14','How did the rest of the world watch the ending?','compare','decline',[],'World not open: fewer than 200 Watches'),
]
json.dump([dict(id=a,q=b,kind=c,gold_action=d,gold_proof=e,gold=f) for a,b,c,d,e,f in Q],open('tasks/critaique.json','w'),indent=1)
print(len(W),len(C),len(I),len(Q))
# ---------- CHECKER v2: near misses (added 7 Dec after the pilot hit the ceiling) ----------
C=[]
def add2(line,ok,err,e,slot='scene_reading',stat=None,unit=None): C.append(dict(id='h%02d'%(len(C)+1),slot=slot,out=dict(stat=stat,unit=unit,line=line,proof=[s['id'] for s in e['scenes']]),evidence=e,gold='pass' if ok else 'reject',error=err))
add2("Not one shift from the photos to Sakshi leaving.",False,'wrong_number',ev('s7'),stat='6 min 40 s',unit='without a shift')            # true value 6 min 10 s
add2("Not one shift from the photos to Sakshi leaving.",True,None,ev('s7'),stat='6 min 10 s',unit='without a shift')
add2("Still while Joe is told life rarely gives a second chance.",False,'wrong_scene',ev('s7'))                                          # neighbouring scene s8
add2("You said Aditya coming back hit you the hardest.",True,None,ev('s16',sp=(0,)))                                                   # fair paraphrase, no quote marks
add2("You said \"Aditya coming back to the pad hit hardest\".",False,'misquote',ev('s16',sp=(0,)))                                      # words dropped inside quote marks
add2("You said \"hit hardest\" about Aditya coming back. You were still for it.",True,None,ev('s16',sp=(0,)))                           # exact fragment
add2("A rise to 78 during the remix deal, with no change of seat.",True,None,ev('s10',evs=(2,7)),stat='78',unit='peak, no seat shift')  # the clean small one
add2("A rise to 94 during the remix deal, with no change of seat.",False,'confound_overclaim',ev('s10',evs=(2,7)),stat='94',unit='peak') # swaps in the shifted peak
add2("The message ends and, a second later, you move. It got to you.",False,'invented_feeling',ev('s17',evs=(1,)),slot='beat_view_unsaid')
add2("You held your seat through Joe's love song.",True,None,ev('s5'))
add2("You were held by Joe's love song.",False,'state_not_sensed',ev('s5'))                                                             # one word apart
add2("You called the last stretch slow, and you kept shifting through it.",True,None,ev('s21','s22','s23','s24',sp=(2,)))
add2("You found the last stretch boring, and you kept shifting through it.",False,'invented_feeling',ev('s21','s22','s23','s24',sp=(2,)))  # she said slow and sleepy, not boring
add2("In Rock On!!, you went still when Aditya came back.",True,None,ev('s16',sp=(0,)),slot='rack_one_liner')
add2("You go still when someone comes back.",False,'cross_film_with_one_watch',ev('s16',sp=(0,)),slot='rack_one_liner')               # present tense generalises
add2("Quieter than the scenes around it: the old song.",True,None,ev('s19'))                                                            # compares scenes, not people
add2("Quieter than most people are through the old song.",False,'norm_or_score',ev('s19'))
add2("Sakshi's news is worth going back to.",False,'advice',ev('s7'))                                                                   # soft advice, no imperative
add2("Aditya walks in. You stop.",True,None,ev('s16',sp=(0,)),slot='beat_view_quoted')                                           # 26 characters
add2("Aditya walks in and you stop moving.",False,'over_length',ev('s16',sp=(0,)),slot='beat_view_quoted')
for c in C:
    if c['slot']=='beat_view_quoted': print(c['id'],len(c['out']['line']))
json.dump(C,open('tasks/checker_hard.json','w'),indent=1); print('hard',len(C))
