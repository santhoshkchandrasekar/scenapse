# Scenapse agent architecture

Dec 5, 2026 · Doc: https://claude.ai/artifact/KgUvqPTSdc6yXEYvXravyZ

## What the viewer gets

Scenapse exists to make watching films better. Everything below this section is machinery in service of these seven steps.

| Step | What the viewer does and sees | Why the film gets better | What powers it |
| --- | --- | --- | --- |
| **1. Press play** | A cassette-shaped window slides out of the Room: "Start watching *film*". It already knows the film, the place and the time. | Nothing to set up. The one instruction, phone in your pocket, also takes the phone out of your hand. | Extension, device check (code) |
| **2. Watch** | An empty cassette with its holders turning. One reel fills as the film runs. Nothing asks for attention. | The viewer just watches. Scenapse stays silent until the film is over. | Live body engine (code) |
| **3. The film ends** | The cassette drops into the Rack and says INTROSPECT. | The first minutes after a film are when it is freshest, and usually lost to scrolling. | Close-out engines (code) |
| **4. Introspect** | The second reel shows the film's timeline. Short questions about scenes; answer by typing or talking. | The viewer says what they thought before anyone tells them what to think. | Interviewer |
| **5. Retrospect** | Both reels wind into the Reelview: where the film held you, set beside what you said. | You see what the film did to you, including the parts you did not notice. | Selector, Writer, Checker |
| **6. House and Booth** | Friends' cassettes spliced with yours. Ask anything of your Rack and keep the answers. | A film becomes something to talk about, with evidence. | Splicer, World, Projectionist |
| **7. Before the next film** | A pencil Reel marks the stretches that may hold you. | You choose better and arrive paying attention. | Matcher, Writer |

## The shape

The product is settled, so the architecture now follows the screens instead of the other way round. Scenapse has four surfaces (Room, Cassette, House, Booth) and every button on them maps to one small job.

**Five agents, six engines, one router.** An agent is a model with a role. An engine is plain code. The rule for which is which: if the job is arithmetic, alignment or counting, it is code, because code can be tested and never invents. A model is used only where language or judgement is the job.

- **No standing swarm.** Each user action starts one short LangGraph graph that runs and ends. Nothing runs in the background between actions.
- **The Cassette is the state.** Agents never talk to each other directly. Each reads from and writes to the Review Cassette, so any step can be re-run and inspected.
- **Nothing the viewer reads skips the Checker.** Every generated line is traced to a cassette, a scene and a time before it is shown, by a model from a different family than the one that wrote it.
- **No field anywhere holds a type or a score for a person.** The data model has no place to put one, so no agent can produce one.
- **One generated line per view.** The UI's copy law is the output contract: each screen receives at most one written line, plus rows the viewer can open.

## The loop

The three tabs have three jobs, in Santhosh's words: the Room is the personal, the House is where the world comes, and the Booth connects both and tells the viewer what they cannot see themselves. The architecture is that sentence drawn as data flow.

1. **Room.** A Watch is recorded and becomes a Review Cassette. The Introspect adds the Spoken layer. The Reelview plays both back.
2. **House.** Cassettes of the same film are spliced into one group Reel, and, past 200 shared Watches, set against the World.
3. **Booth.** The viewer hits **CritAIque** on any cassette or Splice. It arrives in the Booth already attached, and the Booth answers with evidence from the Rack, the Splices or the World.
4. **Back to the Room.** A saved answer lands in **CritAIsism** in the Room. Saving is also a signal: it tells Scenapse this reading was worth keeping, which sharpens the next pencil call before the next Watch.

Step 4 is the part that was missing. Before it, the Booth was a dead end: an answer appeared and was gone. Now everything the Booth produces either returns to the Room as something kept, or leads into the next Watch.

*(Architecture diagram: see the doc.)*

Read it top down. A tap on any surface starts one graph. The router picks the model, agents and engines do the work, and everything lands in memory. The coloured line is the loop closing.

## The Watch, live

This is the core of the product: the W happening in front of the viewer. **No model runs while the film plays.** Everything live is code, for three reasons: it must respond in under a second, it must cost nothing per minute, and there is nothing a viewer should be reading during a film.

### 1. Detection

- **Streaming.** The extension reads the title, the service, and play, pause and seek. It sends them to the backend the second playback starts.
- **Theatre.** There is no extension in a cinema. The Watch starts from the phone: a ticket or calendar entry offers it, or the viewer taps WIRE up. The mode is set to Theatre.
- The backend opens a Watch and pushes it to the viewer's Room and phone over a live connection.
- If the film is new to the Library, the Film Reader starts now, in the background. It has the length of the film to finish.

### 2. The start window

A cassette-shaped window from the Room. Along the top edge, the W details: film, Streaming or Theatre, where, when. Inside, one line per device, each from a live check:

| Device | What is checked | Shown as |
| --- | --- | --- |
| Phone | App reachable, motion permission, in a pocket (screen covered and upright) | "In your pocket" or "Put it in your front pocket" |
| Watch, if added | Paired, on the wrist now, pulse arriving | "On your wrist" or "Not worn" |
| Earbuds, if added | Connected, in the ears | "In" or "Not connected" |

The Watch starts on its own once the phone is still in a pocket. No button is needed. A watch or earbuds add depth, and their absence never blocks.

### 3. Recording

- The phone and watch send short windows of motion and pulse every few seconds. If the connection drops they buffer and the reel catches up.
- The live body engine turns each ten seconds into three things: how much the viewer moved, any jolt, and pulse against their own calm. Calm is unknown at first, so the line starts plain and gains its thickness after the opening minutes.
- The Unspoken reel grows by the same length for every film minute, on the film's clock, not the wall clock. Pause the film and the holders stop. Seek, and the tape jumps to that place. A stretch watched twice is kept as a second pass.
- The window shows a quiet WIREing light and a small Stop. The phone's own screen stays black.

**What the live reel is.** It is the raw line only: shake and thickness. No Beats are named, no scene is labelled and no View appears until the film is over. The live line is pencil. When the Watch closes, the whole recording is read again against the viewer's full-film calm, so the line may settle slightly as it turns to ink.

### 4. The close

A Watch closes when playback ends, the credits start, the viewer taps Stop, or the film has been paused for a long while. Then, in code:

1. The full body engine re-reads the whole recording.
2. The Attributor pins each body event to its scene, using the Film Library entry that was prepared during the film.
3. The Selector picks the scenes worth asking about and writes the brief for the Interviewer.
4. The cassette is stored in the Rack and its button reads INTROSPECT.

A film stopped early still makes a cassette. The unwatched part stays as blank tape.

### 5. Introspect

- The cassette turns to Side A. The second reel is the film's timeline: a marker sits on the scene being talked about, and each answer is engraved on that reel where it belongs.
- The viewer speaks first. The Interviewer then asks about one scene at a time, at most five times, and stops when the viewer does.
- Answers are typed or spoken. Speech is turned to text, the text is kept, and the audio is deleted.
- A question names what was on screen. It never says what the body did.
- When it ends, the Reelview is written once, and the cassette's button changes to RETROSPECT.

### One trade to accept knowingly

The earlier design kept the Unspoken reel sealed until after the Introspect, so the viewer's words could not be coloured by seeing their own body line. A reel that draws live gives some of that up. Two things keep the words honest. The live line carries no scene names, so it is hard to read back. And the Interviewer also asks about scenes where the body was flat, so being asked about a scene tells the viewer nothing. The live reel is worth this: it is the thing that makes the product feel alive.

It also should not pull eyes off the film. On a laptop the window sits behind the player and is there when the viewer pauses or the film ends. In a theatre nobody sees it at all, and it is waiting in the Room afterwards.

## The agents

| Agent | Job | Reads | Writes | Model |
| --- | --- | --- | --- | --- |
| **Film Reader** | Turns a film into Arcs, Scenes and Beats, with scene kinds, who is on screen, setups and payoffs. Once per film, shared by every viewer. | Subtitles with sound cues, runtime, public synopsis | Film Library entry | Gemini (long context) |
| **Interviewer** | Runs the Introspect on Side A as a conversation, at most five turns. Hosts the Splicecast for a group. | Analyst brief (which scenes to ask about, never the body readings), the conversation so far | The Spoken layer: quotes pinned to scenes | Claude Sonnet (streaming) |
| **Writer** | Writes every line a viewer reads: Views, scene readings, the Splice line, the World line, the Room one-liner, Mixtape labels, pencil call lines. | Gated candidates from the engines, the viewer's own words, a style card | One line per slot, with its evidence ids | Claude Opus |
| **Projectionist** | The Booth's CritAIque agent. Plans which cassettes to look at, calls read-only tools, composes an answer from evidence cards. Also builds Mixtapes on request. | The question, the attached cassette or Splice, the source the viewer picked | An answer line plus evidence cards | Gemini Flash for lookups, Claude Sonnet for compare and open questions |
| **Checker** | Rejects any line that is untraceable, labels the person, gives advice, or claims a feeling the viewer never named. | The line, its evidence ids, the banned list | Pass, or reject with a reason | Code gate first, then GPT |

"Projectionist" is a working name, chosen because the Booth is a projection booth and its occupant is the one who sees the whole reel. It never appears in the UI.

**Why five and not more.** The Splice line, the World line, the Room one-liner and the Mixtape labels all look like new agents, and none of them is. Each is the Writer given a different candidate from a different engine. Adding an agent per screen would add cost and failure points and no new ability. The Booth is the one place that earns a new agent, because an open question needs planning and tool use, which no fixed pipeline can do.

## The engines

Six pieces of plain code do the measuring. Models only ever see their output, never raw sensor numbers.

| Engine | What it does | Feeds |
| --- | --- | --- |
| **Body engine** | Turns phone and watch recordings into the Unspoken layer: stillness, shifts, jolts, pulse against the viewer's own calm. | Watch face, the Reel |
| **Attributor** | Pins each body event to the scene that caused it, by twelve fixed rules. | Everything downstream |
| **Selector** | Scores candidate Views, picks the first three, remembers the last hundred so they do not repeat. | Writer |
| **Splicer** | Lines up several cassettes on the film's clock, builds the SpliceReel by count, finds Syncs and Crosses. | House player, Splicecast host |
| **World** | Builds a film's crowd band from within-Watch ranks. Shape only, no names, no words, nothing below 200 Watches. | Us and World switch, Explore |
| **Matcher** | Finds stretches in other films that are the same kind of scene as ones that held this viewer. | Pencil call, Mixtapes, Explore picks |

The Sync and Cross rules are code, not opinion. A Sync is two or more people up together with nobody completely still, or everyone still for five minutes or more. A Cross is someone up while another sits completely still within two minutes.

## Every action, mapped

Read each row as: the viewer does this, this runs, the screen receives that.

### Room

| Action | What runs | The screen gets |
| --- | --- | --- |
| WIRE up a film | Film Reader, only if the film is new to the Library | A cassette in pencil, ready to record |
| Open the Room | Nothing live. The one-liner was written when the last cassette landed: Selector, Writer, Checker. | One line above the Rack |
| Hover or tap a cassette in the Rack | No AI. The preview is drawn from the stored Reel. | The cassette face over the poster |
| Open CritAIsism | No AI. Stored Booth answers. | Saved answers, each with its evidence cards |

### Cassette

| Face | What runs | The screen gets |
| --- | --- | --- |
| **W** Watch (top edge) | Body engine, then Attributor, when the Watch ends | The Reel with the Unspoken lit |
| **I** Introspect (Side A) | Selector writes the Analyst brief; Interviewer talks, at most five turns | The Spoken lit, quotes on the right reel |
| **R** Retrospect (Side B) | Selector, Writer, Checker, computed once when the Introspect ends | Both layers, three Views, Wind up |
| R, zoom into a scene | Stored reading for that scene, written in the same pass | Two or three sentences and the Overdub action |
| R, Overdub | Writer rewrites that one line with the viewer's words; Checker passes it | The corrected line, kept in the Record |
| **E** Explore (bottom edge) | Splicer, World and Matcher supply tiles; Writer labels them | Splice tile, World tile, films that may hold you the same way |
| **CritAIque** | Hands the cassette to the Booth | The Booth, with this cassette attached |

### House

| Action | What runs | The screen gets |
| --- | --- | --- |
| Open a Splice | Splicer, Writer, Checker, computed when the last member's cassette lands | SpliceReel, one line, Sync and Cross chips |
| Tap a Sync or Cross chip | No AI | That stretch lit, one detail line from the stored marks |
| Start a Splicecast | Interviewer as host. Its cards show a scene, never who reacted. | The group's words on the right reel, by speaker |
| Switch Us to World | World engine, Writer, Checker | Your Reel over the crowd band, one line, or "Not enough Watches yet" |
| Keep mine out | Code. Removes this viewer's ranks from the band. | Confirmation only |
| **CritAIque** | Hands the Splice to the Booth | The Booth, with this Splice attached |

### Booth

| Action | What runs | The screen gets |
| --- | --- | --- |
| Ask a CritAIque | Router, Projectionist, Checker | "Tracing to your cassettes", then one answer line and evidence cards |
| Save an answer | Code. Writes it to CritAIsism and to the viewer's ledger. | The answer appears in the Room |
| Make a Mixtape | Matcher picks the stretches; Writer names the tape and labels each stretch | A cassette of lit stretches across films |
| Before you watch | Film Reader if the film is new; Matcher marks stretches; Writer, Checker | A pencil Reel with marked stretches, then WIRE up |
| After that Watch | Code compares pencil to ink | The pencil marks that held, kept in the ledger |

## CritAIque and CritAIsism

This is the one true agent loop in the product, and the piece that answers the course's "open-ended queries" requirement.

**The steps.** Sort, plan, fetch, answer, check, show.

1. **Sort.** A small classifier puts the question in one of three kinds: a lookup ("where did I go still in Whiplash?"), a compare ("did Riya and I watch the ending the same way?"), or an open question ("what kind of scene holds me?").
2. **Plan.** The Projectionist decides which tools to call, inside the source the viewer picked: My Rack, Splices or World.
3. **Fetch.** Tools are read-only and return rows, each carrying a cassette, a scene and a time.
4. **Answer.** One line, plus the rows as evidence cards.
5. **Check.** The Checker confirms every claim points at a returned row.
6. **Show.** The answer sheet, joined to the CritAIque bar.

**The tools.** `find_stretches`, `get_scene`, `compare`, `count_across`, `splice_marks`, `world_band`, `film_scene`, `quotes`.

**The rules.**

- It says nothing without an evidence card. No card, no claim.
- It answers in counts and places, never in labels. "Four of your six cassettes go still in a scene where someone performs alone" is allowed. "You are a music person" is not.
- A "why" must rest on the viewer's own words from an Introspect. The body shows where and how strongly. Only the viewer said why.
- Other people's words appear only from a Splice they shared with this viewer. The World is shape only.
- It can say "Not enough Watches yet", and it never gives advice.

**CritAIsism, back in the Room.** A saved answer is stored with its evidence cards and the cassettes it cites, so it stays true to the Watches it was drawn from. If one of those cassettes is later overdubbed, the saved answer is marked as written before the change, never silently rewritten. Saved answers and Overdubs are the two things the viewer endorses by hand, so they are the two signals the ledger learns from.

## The router

The router is a code policy, not a model. One sentence for the pitch: **Google reads, Anthropic talks and writes, OpenAI checks.** It decides on six grounds.

| Ground | Rule |
| --- | --- |
| **Role** | Each agent has a home model, as in the agents table. |
| **Difficulty** | In the Booth, lookups go to the fast cheap model; compares and open questions go to the stronger one. |
| **Independence** | The Checker is never from the same family as the author of the line. A model is worst at catching its own habits. |
| **Length** | A whole film goes to the long-context model. If it still does not fit, it is split by Arc. |
| **Speed** | Live turns (Introspect, Splicecast, CritAIque) use mid-size streaming models. Batch jobs (Film Reader, Reelview) use the strongest and can take a minute. |
| **Failure** | Each role has a pinned fallback in another family. Every fallback is logged. Two Checker rejections and the line is dropped, never shown. |

The three families are doing three different jobs, which is what "intelligent routing" should mean. Exact model ids are to be confirmed against each provider's current list when the build starts.

## Memory

| Store | Holds | Who writes | Lives |
| --- | --- | --- | --- |
| **Film Library** | Arcs, Scenes, Beats, scene kinds, per film | Film Reader, validated by code | Forever, shared by all viewers |
| **Review Cassette** | Record (raw body timeline, transcript) and Playback (Reel, Views, readings, Overdubs) | Engines, Interviewer, Writer | Per Watch, the viewer's |
| **Thread state** | The turns of one Introspect, Splicecast or CritAIque | LangGraph checkpointer | Until that conversation ends |
| **Viewer ledger** | The viewer's own calm levels, counts of scene kinds that held them, the last hundred Views, pencil calls and how they turned out, Overdubs, saved CritAIsism | Code only | Grows with each Watch |
| **Splice record** | Members, Sync and Cross marks, Splicecast words by speaker | Splicer, Interviewer | Per Splice Watch, shared by its members |
| **World map** | Per film and scene, how the crowd ranked it. No names, no words. | World engine | Shown from 200 Watches |

The ledger is the only cross-film memory, and it is written by code, never by a model. It stores counts and outcomes. It has no column for a trait, a type or a score. Models never receive raw pulse numbers, only what the engines concluded.

## Evaluation

The thresholds below are starting targets, set before any results so they cannot be bent to fit.

| What | Test | Target |
| --- | --- | --- |
| **Film Reader** | Scene boundaries against hand-made maps (Rock On!! 24 scenes, Tears of Steel, The Conjuring) | Within 10 s for at least 85% |
| **Interviewer** | No-leak test: a judge reads the prompts and tries to tell which scenes the body reacted to | Judge no better than chance; never more than five turns |
| **Writer** | First-try pass at the Checker; viewers rate each line "true" and "new to me" | At least 70% first-try; zero banned phrases |
| **Checker** | Seeded errors: lines with a wrong scene, an invented feeling, a label, a piece of advice | Catches at least 90%; rejects at most 15% of good lines |
| **Projectionist** | A golden set of about 30 questions with known answers, including ones it must decline | Every claim traced to a cassette and scene; declines when it should |
| **Pencil call** | Marked stretches against what the body did in the later Watch | Beats marking the film's loudest scenes |
| **Router** | Cost per Watch, slowest live reply, fallback rate, and a run with everything on the strongest model | Routed quality within a small margin at a fraction of the cost |
| **Splicer** | Sync and Cross marks hand-checked on one real Splice | All marks agree with the rules |

## Build order

Six LangGraph graphs, in the order that gets one end-to-end path working first:

1. **film_library** and **reelview** on Rock On!!, the one real Watch we have. This is the spine. The live Watch (detection, start window, live reel, close) is code and is built alongside it, because it is the core of the product.
2. **introspect** in text, with the pause between turns. Voice later.
3. **critique** on My Rack only.
4. **splice** on one real Splice Watch.
5. **call** for the pencil Reel and Mixtapes.
6. World stays a sample for the course. It needs 200 Watches of one film to be real.

The backend today has sign-in, devices, Watches, events, recordings and a cassette read. No agent is built yet.

**The gap that matters.** Only one real Watch exists: Rock On!!, one viewer. Film X is made up and the other cassettes are seeded samples. The Booth compares across cassettes and the House needs a group, so with today's data both would be staged. To demo them honestly we need about six real cassettes and one real Splice Watch (three people, one film, one room). That is two evenings of watching, and it should start before the Booth is coded.

## Open decisions

1. **Does a saved CritAIsism count as a learning signal?** Recommended: yes. It is the only time the viewer says by hand "this reading was worth keeping".
2. **May the Booth answer "why" only from the viewer's own words?** Recommended: yes. Otherwise it guesses feelings, which is the line Scenapse never crosses.
3. **Is a pencil call allowed from the first Watch?** Recommended: yes, since pencil already says "a guess". It leans on the film alone until the ledger has something.
4. **Delete the audio after a voice Introspect is transcribed?** Recommended: yes.
5. **Names still open:** Overdub for the correct-or-add action, and the Room one-liner.
