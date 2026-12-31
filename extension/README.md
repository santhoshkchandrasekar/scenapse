# Scenapse browser extension (Chrome, Manifest V3) · v0.2

Install: chrome://extensions, Developer mode on, Load unpacked, pick this folder.
The backend (Backend folder) must be running; the extension talks to http://localhost:8000 unless you change
"Server" on the first screen.

## What the viewer sees

1. **First run.** A tab opens asking *Create an account* or *Sign in*. Both go to the Scenapse website
   (`/connect`). The website signs the viewer in and hands the extension a one-time code; the extension never
   sees a password.
2. **Toolbar popup.** The **Ready to WIRE** status block (like a VPN's connection state: green when the phone is
   in reach, amber when it isn't, red and pulsing while WIREd). Tap it for each gadget: this browser first, under
   its own heading, then phone, watch and earbuds under "Your other gadgets". Below it, two tabs:
   - **Rack**: previews of the latest cassettes (poster, title, date, *Introspect* badge). A click opens the
     cassette on the website. Previews only: the extension can't read any review.
   - **Streaming**: the list of sites Scenapse may watch (Netflix, Prime Video, Disney+, Max, Hulu, Apple TV+,
     YouTube, JioHotstar, MUBI, Crunchyroll, Peacock, Paramount+, Plex), each an opt-in switch, plus
     a field to add a site by pasting its link (the whole site, or just the page the link points at), the list following the account to another browser (one tap per site there), and the minimum video length.
3. **On a switched-on site, when a film starts:** the film is held (paused) and a card drops in at the top:
   *You wanna WIRE up?* with **Yes**, **No** and **Expand**. Expand shows the W of WIRE: what the Watch is, what
   records, what is never read, what happens after.
4. **Yes.** The Watch opens on the server (so the phone app sees the film at once) and the card expands:
   - the film finder's progress (film matched, subtitle file, screenplay, trivia). While it runs the card says
     to hold the film, and pressing play on the player is undone; *Start anyway* is there if you insist.
   - while you wait: questions (seen it before, why tonight, who's watching) and sourced trivia.
   - **Before you press play**: phone in your front pocket, watch on your wrist, earbuds in for a single Watch
     (hidden if you said you're watching with others). Each ticks itself when the gadget reports in, or by hand.
   - **Start the film.**
5. **During the film:** one quiet pill top right (*WIREd* and the film clock), faded until the pointer comes near,
   with *Stop WIRE*.
6. **At the end:** *Your cassette is in the Rack.* with **Introspect now** / **Later**.

## What it records (film clock and viewing signals only)

| Film clock (`/events`) | Viewing signals (`/signals`) |
|---|---|
| play, pause, stall/resume (buffering), seek with from and to, speed, a sync heartbeat every 15 s, end | tab switched away and back, another app took focus, volume (value), muted/unmuted, volume low or high for 5 s, fullscreen on/off, left the page and came back, breaks (pauses of 2 min or more, with length), ads inside the film |

Every timestamp is in server time: the extension measures its clock offset against `/api/time` (8 round trips,
shortest kept) when a Watch is armed and every 10 minutes. Events go through a stored outbox, one at a time, so a
network blip or a restarted service worker loses nothing.

It never reads the picture, the sound, the service's subtitles, or anything else on the page.

## Files

| File | What it does |
|---|---|
| manifest.json | Permissions: storage, alarms, scripting, activeTab. Site access is optional, asked per site. |
| background.js | Sign-in handoff, status, clock offset, outbox, Watch arming, which sites run the film script. |
| sites.js | The streaming list: address patterns, where each player shows the title, how to read its title id. |
| content/film.js | Runs on switched-on sites: finds the film, holds it, the card, events and signals. |
| content/bridge.js | Runs only on the website's /connect page: passes the one-time code to the extension. |
| content/here.js | Runs only on the Scenapse website: tells the page which ViewerName this extension is signed in as, so Ready to WIRE can put this browser first. Reads nothing from the page. |
| popup/ | Toolbar popup and first-run page. |
| fonts/, brand/ | Bricolage Grotesque, Instrument Sans, Instrument Serif (OFL), the Scenapse lockup and mark. |

## Before the Chrome Web Store

- Point the server default at the hosted backend and add its domain to `content/bridge.js`'s matches.
- Single-purpose statement and a Limited Use privacy page (see Backend and AI research notes).
- Streaming services' terms: the extension reads only the standard video element, like watch-party extensions,
  but check each service's terms before a public release.
- Per-service title selectors in sites.js were written from the services' current players and need a real check
  on each service (tested here on a stand-in player page).
