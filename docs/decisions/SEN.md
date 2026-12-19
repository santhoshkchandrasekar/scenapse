# SEN · Sensing and field evidence

What the body sensors can and cannot tell, from the field tests (Nov 19 to 25, before the apps existed). Read this before promising any new body signal.

Status words: `TAKEN` decided and in force · `RULE` standing constraint · `REJECTED` deliberately not done · `SUPERSEDED` replaced (see link) · `PARKED` maybe later · `OPEN` waiting on a decision · `LESSON` learned the hard way.

## What we measure, and what we refuse to

### SEN-01 · Body responding to the film's beats `TAKEN` · 2026-11-19
Engagement = the body reacting at (or going still through) the film's intended beats. Grounded in peak-end and the experiencing vs remembering self.

### SEN-02 · No face reading `REJECTED` · 2026-11-19
Facial expressions do not reliably reveal inner emotion (Barrett et al., 2019).

### SEN-03 · No microphone, no sound `REJECTED` · 2026-11-19 · Santhosh
No recording of sound (copyright, and it feels invasive). Laughter detection dropped; the Spoken interview carries liking. Film-audio analysis is parked until a studio or filmmaker supplies the audio. Sound cues come from SDH subtitles ("[ominous music]") instead.

### SEN-04 · No manual tapping; detect start, pause and end `TAKEN` · 2026-11-19 · Santhosh
The browser extension detects playback (there are no official Netflix or Prime APIs). Smart TVs are an honest gap. Course build = laptop streaming.

### SEN-05 · Camera opt-in, off by default `TAKEN` · 2026-11-21 · Santhosh
Webcams make people feel watched; theatre seat cameras were rejected outright (privacy law and feeling watched). The camera is a research and validation tool only. "Scenapse never looks at you. It only feels what your body does."

### SEN-06 · Phone first, wearables add depth `TAKEN` · 2026-11-20 and 11-21 · Santhosh
The phone reaches everyone, so it is the hero; a smartwatch is its ideal pair; earbuds are a bonus. "The more you wear, the more it sees." The entry tier must deliver a beat on its own.
- Superseded: a wearable-first plan (Nov 20, reversed the same night).

### SEN-07 · Front pocket, snug `TAKEN` · 2026-11-21 · Santhosh
Front trouser pocket (thigh at home, snug pocket in a theatre). The phone must sit tight against the body for pulse.
- Rejected: chest or breastbone placement (nobody does it). Known blind spot: viewers who hide behind their hands react with the upper body; a pocket misses it.

## What the tests showed

### SEN-08 · Movement finds the beats; pulse works only at rest `LESSON` · 2026-11-21 to 11-25
- A pocket phone reliably catches physical reactions within seconds of big beats that viewers also name (Sintel, Tears of Steel, The Conjuring, Rock On).
- Phone vs camera agreement: r 0.76 to 0.84 at a few seconds' offset.
- Resting pulse from the pocket matched a neck count within about 3 bpm; the BioPhone method (accelerometer only, 7 to 13 Hz) needs no gyroscope.
- The phone cannot read a racing pulse while the body moves. Racing pulse during scares stayed unproven (one viewer beyond chance, one not).
- On Rock On, phone movement came 10 to 20 s before the smartwatch heart-rate peak (lagged r 0.73); 7 of 10 heart-rate bursts had phone movement.

### SEN-09 · Dead ends `REJECTED` · 2026-11-21
- A stillness threshold: the sensor floor (0.04 to 0.10 m/s², confirmed three times) makes it unreachable.
- Boredom or drift detection from the phone.
- A five-rung engagement ladder from phone data.

### SEN-10 · Claim timing, not meaning `RULE` · 2026-11-20
The phone is right about **when**; labels of **what** are guesswork. Take intent from the film map, ask the viewer when unsure. Never call one scene from motion alone; claim the shape of the night.

### SEN-11 · Seat shifts are not reactions `RULE` · 2026-11-25
4 of 5 big heart-rate bursts on Rock On were seat repositioning. Engaged = still, or a brief reaction then still. Not engaged = sustained fidgeting. Still-absorbed vs still-dozing needs the Spoken layer.

### SEN-12 · Same trace, different people `RULE` · 2026-11-22
One person freezes and hides at a scare, another giggles. Priors (script, genre, reception) decide where to look and what to ask, never what to conclude. Disgust and dread show as freezing, so a pocket phone catches startles and big shifts, not slow dread.

### SEN-13 · Personal baselines, neuro-inclusive by design `TAKEN` · 2026-11-20
Fidgeting can mean engaged. Use a personal baseline, posture-shift vs fidget separation, and agreement between signals before claiming anything.
- Rejected pivot: ADHD or neurodiverse monitoring (medical territory; existing products; movement helps some people focus, so "fidget = bad" would be wrong).

### SEN-14 · Android sleeps sensors with the screen off `LESSON` · 2026-11-22
One phone's full-film recording failed. Fix for third-party loggers: Keep Awake plus battery Unrestricted. This is why Scenapse built native recorders (see [REC](REC.md)). Browsers stop motion events when the page is hidden, so the web recorder needs the screen on.

### SEN-15 · Smartwatch needs its own recording app `LESSON` · 2026-11-25
Health exports give heart rate only (no wrist motion, no HRV during workouts). Dense heart rate needs a workout-style session (HealthKit / Wear OS Health Services). Hence the iPhone + Apple Watch decision (2026-11-25) and the Wear OS module.

### SEN-16 · Earbuds and Wi-Fi sensing `PARKED`
- Earbud heart rate: AirPods Pro 3 only inside workouts via HealthKit, no Bluetooth broadcast; Powerbeats Pro 2 broadcasts in workout mode; Galaxy Buds have none. Head motion via AirPods in an iOS app is parked for later.
- Wi-Fi sensing: apps cannot read raw Wi-Fi; needs fixed hardware per room.
- Health Connect (Android): one permission for Galaxy Watch data, but heart rate outside workouts is too coarse for 20 s bursts. Next step for the report, not built.
