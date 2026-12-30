"""Download pages: one address per thing a visitor can install.

  /get             picks by device: Android phone -> the app, iPhone -> the app, anything else -> everything
  /get/extension   the browser extension (zip from this server + how to load it in Chrome, Edge, Brave or Arc)
  /get/android     the Android app and the Wear OS watch app (APK files from this server)
  /get/ios         the iPhone app (not installable from a website; says so)

Every button, QR code and slide points at these addresses and never at a store or a file. When a
store listing goes live, set its link in an environment variable and the same address sends people
there instead; nothing on the site or in print has to change:

  SCENAPSE_STORE_EXTENSION   Chrome Web Store link
  SCENAPSE_STORE_ANDROID     Google Play link
  SCENAPSE_STORE_IOS         TestFlight or App Store link

APK files are served from SCENAPSE_DOWNLOADS (default: a "downloads" folder next to backend/):
scenapse.apk and scenapse-watch.apk. A missing file shows "Coming soon" instead of a broken link.
"""
from __future__ import annotations

import html
import json
import os
from pathlib import Path

from fastapi import HTTPException, Request
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, RedirectResponse

import app as core

DOWNLOADS = Path(os.environ.get("SCENAPSE_DOWNLOADS", core.HERE.parent / "downloads"))
APKS = {"scenapse.apk": "Scenapse.apk", "scenapse-watch.apk": "Scenapse-watch.apk"}


def _store(kind: str) -> str:
    url = os.environ.get("SCENAPSE_STORE_" + kind.upper(), "").strip()
    return url if url.startswith("https://") else ""


def _apk(name: str):
    f = DOWNLOADS / name
    return f if f.is_file() else None


def _size(f: Path) -> str:
    return f"{f.stat().st_size / 1_048_576:.0f} MB"


PAGE = """<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#120809">
<title>Get Scenapse</title><link rel="icon" href="/icons/favicon-32.png"><link rel="stylesheet" href="/shared/fonts.css">
<style>
*{box-sizing:border-box}html{background:#120809;color:#F3E3E0;-webkit-text-size-adjust:100%}
body{margin:0;min-height:100dvh;font:400 1rem/1.5 "Instrument Sans",system-ui,sans-serif;
  background:radial-gradient(120% 70% at 50% -10%,#7A1422 0,#3a0a12 38%,#120809 72%) no-repeat #120809;
  padding:max(28px,env(safe-area-inset-top)) max(20px,env(safe-area-inset-right)) max(36px,env(safe-area-inset-bottom)) max(20px,env(safe-area-inset-left))}
main{max-width:920px;margin:0 auto}
a.home{display:inline-block;color:#F3E3E0;text-decoration:none;font:300 1.35rem/1 "Urbanist",system-ui,sans-serif;letter-spacing:.01em;margin-bottom:clamp(28px,7vw,64px)}
a.home b{font-weight:300;color:#FFB08E}
h1{font:700 clamp(2rem,7vw,3.4rem)/1.02 "Bagnard Sans","Bricolage Grotesque",system-ui,sans-serif;letter-spacing:-.02em;margin:0 0 10px}
p.sub{margin:0 0 clamp(24px,5vw,44px);color:#E9B3A6;max-width:34em}
.grid{display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(260px,1fr))}
section{background:#1c0d0f;border-radius:20px;padding:22px 22px 24px;display:flex;flex-direction:column;gap:12px}
h2{font:700 1.3rem/1.15 "Bagnard Sans","Bricolage Grotesque",system-ui,sans-serif;margin:0}
section p{margin:0;color:#E9B3A6;font-size:.95rem}
ol{margin:0;padding-left:1.2em;color:#F3E3E0;font-size:.95rem;display:grid;gap:6px}
code{font:400 .9em "Courier Prime",ui-monospace,monospace;background:#2a1215;padding:1px 6px;border-radius:6px;white-space:nowrap}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:0 22px;border-radius:999px;background:#C8283E;color:#fff;
  font-weight:600;text-decoration:none;align-self:flex-start;white-space:nowrap}
.btn:focus-visible,a.home:focus-visible{outline:2px solid #FFB08E;outline-offset:3px}
.btn.two{background:none;box-shadow:inset 0 0 0 1.5px #F3E3E0;color:#F3E3E0}
.soon{display:inline-flex;align-items:center;min-height:48px;padding:0 22px;border-radius:999px;box-shadow:inset 0 0 0 1.5px #5c2a30;color:#E9B3A6;align-self:flex-start}
.row{display:flex;flex-wrap:wrap;gap:10px}
.pick{display:flex;flex-wrap:wrap;gap:8px}
.pick button{min-height:44px;padding:0 14px;min-width:64px;border:0;border-radius:999px;background:#2a1215;color:#E9B3A6;font:600 .9rem/1 "Instrument Sans",system-ui,sans-serif;cursor:pointer}
.pick button[aria-checked=true]{background:#F3E3E0;color:#120809}
.pick button:focus-visible,.pic .ad:focus-visible{outline:2px solid #FFB08E;outline-offset:3px}
ol.steps{list-style:none;padding:0;counter-reset:st;gap:14px 12px;grid-template-columns:repeat(auto-fit,minmax(190px,1fr))}
ol.steps li{counter-increment:st;display:flex;flex-direction:column;gap:10px;min-width:0}
ol.steps li>span{display:block;padding-left:34px;position:relative;min-height:24px}
ol.steps li>span::before{content:counter(st);position:absolute;left:0;top:-1px;width:24px;height:24px;border-radius:50%;background:#C8283E;color:#fff;
  font:700 .82rem/24px "Instrument Sans",system-ui,sans-serif;text-align:center}
.pic{height:132px;border-radius:14px;background:#120809;padding:12px 10px;display:flex;flex-direction:column;gap:10px;justify-content:center;overflow:hidden;font-size:.82rem;color:#E9B3A6}
.pic svg{width:20px;height:20px;flex:none;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.pic .ln{display:flex;align-items:center;gap:8px;min-width:0}
.pic .chip{display:inline-flex;align-items:center;gap:6px;min-height:30px;padding:0 10px;border-radius:9px;background:#2a1215;color:#F3E3E0;white-space:nowrap;min-width:0}
.pic .chip.hot{background:#C8283E;color:#fff}
.pic .chip.dim{color:#b98a80}
.pic .ad{flex:1;display:flex;align-items:center;min-height:44px;margin:-7px 0;padding:7px 0;border:0;background:none;cursor:pointer;min-width:0}
.pic .ad b{flex:1;display:flex;align-items:center;justify-content:space-between;gap:6px;height:30px;padding:0 10px 0 12px;border-radius:999px;background:#2a1215;
  color:#F3E3E0;font:400 .82rem/1 "Courier Prime",ui-monospace,monospace;min-width:0}
.pic .ad span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pic .ad i{display:flex;color:#FFB08E}.pic .ad i svg{width:16px;height:16px}
.pic .tg{width:34px;height:20px;border-radius:999px;background:#C8283E;position:relative;flex:none}
.pic .tg::after{content:"";position:absolute;right:3px;top:3px;width:14px;height:14px;border-radius:50%;background:#fff}
.pic .dev{justify-content:flex-end}
.pic .sp{flex:1}
.pic .tk{display:grid;place-items:center;width:30px;height:30px;border-radius:9px;background:#C8283E;color:#fff;flex:none}
.pic .chip .tk{width:24px;height:24px;border-radius:7px;margin-right:-6px}.pic .chip .tk svg{width:16px;height:16px}
.pic .mn{align-self:flex-end;display:flex;align-items:center;gap:8px;min-height:34px;padding:0 12px 0 8px;border-radius:10px;background:#2a1215;color:#F3E3E0}
.pic .mn img{width:20px;height:20px;border-radius:5px}
.pic .arc{display:none}
.top video{display:block;width:100%;aspect-ratio:8/5;border-radius:16px;background:#120809;margin:0 0 clamp(24px,5vw,44px)}
@media (min-width:860px){.top{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,440px);gap:36px;align-items:end}}
#extension{grid-column:1/-1}
[data-b=edge] .pic .dev{justify-content:flex-start}
[data-b=arc] .pic .arc{display:grid}[data-b=arc] .pic .std{display:none}
small{color:#b98a80;font-size:.82rem}
@media (prefers-reduced-motion:no-preference){section{animation:up .5s both}section:nth-child(2){animation-delay:.06s}section:nth-child(3){animation-delay:.12s}
  @keyframes up{from{opacity:0;transform:translateY(10px)}}}
</style></head><body><main>
<a class="home" href="/" aria-label="Scenapse home">scen<b>apse</b></a>
<div class="top"><div><h1>__TITLE__</h1><p class="sub">__SUB__</p></div>__HERO__</div><div class="grid">__CARDS__</div>
</main></body></html>"""


BROWSERS = {  # the extensions page's address, where its Developer mode switch sits, how the browser shows a new extension
    "chrome": ("Chrome", "chrome://extensions", "top right", "Press the puzzle key in the toolbar, then Scenapse, and sign in."),
    "edge": ("Edge", "edge://extensions", "on the left", "Press the puzzle key in the toolbar, then Scenapse, and sign in."),
    "brave": ("Brave", "brave://extensions", "top right", "Press the puzzle key in the toolbar, then Scenapse, and sign in."),
    "arc": ("Arc", "arc://extensions", "top right", "Press the sliders key in the address bar, then Scenapse, and sign in."),
}
_I = {"zip": '<svg viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M10 12h2M10 15h2"/></svg>',
      "dir": '<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
      "go": '<svg viewBox="0 0 24 24"><path d="M12 5v14M6 13l6 6 6-6"/></svg>',
      "cp": '<svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>',
      "ok": '<svg viewBox="0 0 24 24"><path d="M5 12.5 10 17.500 19 7.500"/></svg>',
      "puz": '<svg viewBox="0 0 24 24"><path d="M9 5a2 2 0 1 1 4 0v1h4v4h1a2 2 0 1 1 0 4h-1v5H5v-5h1a2 2 0 1 0 0-4H5V6h4z"/></svg>',
      "sld": '<svg viewBox="0 0 24 24"><path d="M4 8h9M17 8h3M4 16h3M11 16h9"/><circle cx="15" cy="8" r="2"/><circle cx="9" cy="16" r="2"/></svg>'}


def _card_extension() -> str:
    keys = "".join(f'<button type="button" role="radio" aria-checked="{"true" if k == "chrome" else "false"}" data-b-pick="{k}">{v[0]}</button>'
                   for k, v in BROWSERS.items())
    _, adr, pos, last = BROWSERS["chrome"]
    table = json.dumps({k: v[1:] for k, v in BROWSERS.items()})
    return f"""<section id="extension" data-b="chrome"><h2>Browser extension</h2>
<p>Keeps your Watch in step with the film on your laptop.</p>
<div class="pick" role="radiogroup" aria-label="Your browser">{keys}</div>
<div class="row"><a class="btn" href="/download/extension.zip" download>Download the extension</a></div>
<ol class="steps">
<li><div class="pic" aria-hidden="true"><div class="ln"><span class="chip dim">{_I["zip"]}.zip</span>{_I["go"]}</div><div class="ln"><span class="chip">{_I["dir"]}<span>scenapse-extension</span></span></div></div>
<span>Unzip the file. You get a folder named <code>scenapse-extension</code>.</span></li>
<li><div class="pic"><div class="ln"><button type="button" class="ad" id="xCopy" aria-label="Copy the address"><b><span id="xAd">{adr}</span><i id="xCp">{_I["cp"]}</i></b></button></div>
<div class="ln dev" aria-hidden="true">Developer mode<span class="tg"></span></div></div>
<span>Open <code id="xAdr">{adr}</code> and switch on Developer mode, <span id="xPos">{pos}</span>.</span></li>
<li><div class="pic" aria-hidden="true"><div class="ln"><span class="chip hot">Load unpacked</span><span class="chip dim">Pack</span></div>
<div class="ln"><span class="chip">{_I["dir"]}<span>scenapse-extension</span></span></div></div>
<span>Press Load unpacked and pick that folder.</span></li>
<li><div class="pic" aria-hidden="true"><div class="ln"><span class="chip dim sp">your film<span class="sp"></span><span class="tk arc">{_I["sld"]}</span></span><span class="tk std">{_I["puz"]}</span></div>
<div class="mn"><img src="/icons/favicon-32.png" alt="">Scenapse</div></div>
<span id="xLast">{last}</span></li></ol>
<small>Installed this way it does not update by itself. Come back here for a newer one.</small>
<script>(function(){{var B={table},S=document.getElementById("extension"),picked=false,
$=function(i){{return document.getElementById(i)}};
function set(k){{if(!B[k])return;S.setAttribute("data-b",k);$("xAd").textContent=$("xAdr").textContent=B[k][0];$("xPos").textContent=B[k][1];$("xLast").textContent=B[k][2];
 [].forEach.call(S.querySelectorAll(".pick button"),function(b){{b.setAttribute("aria-checked",b.getAttribute("data-b-pick")===k?"true":"false")}})}}
S.querySelector(".pick").addEventListener("click",function(e){{var b=e.target.closest("button");if(b){{picked=true;set(b.getAttribute("data-b-pick"))}}}});
$("xCopy").addEventListener("click",function(){{var t=$("xAd").textContent,c=$("xCp"),was=c.innerHTML;function ok(){{c.innerHTML={json.dumps(_I["ok"])};setTimeout(function(){{c.innerHTML=was}},1600)}}
 if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(t).then(ok,function(){{}})}});
function arc(){{try{{return !!getComputedStyle(document.documentElement).getPropertyValue("--arc-palette-title")}}catch(e){{return false}}}}
function guess(){{if(picked)return;var u=navigator.userAgent;if(arc())set("arc");else if(navigator.brave)set("brave");else if(/ Edg\//.test(u))set("edge")}}
guess();setTimeout(guess,1200)}})();</script></section>"""


def _card_android() -> str:
    phone, watch = _apk("scenapse.apk"), _apk("scenapse-watch.apk")
    if not phone:
        return """<section id="android"><h2>Android app</h2><p>Records your Watch from your pocket.</p>
<span class="soon">Coming soon</span></section>"""
    w = '<a class="btn two" href="/download/scenapse-watch.apk" download>Watch app</a>' if watch else ""
    tail = " The watch app installs the same way on a Wear OS watch." if watch else ""
    return f"""<section id="android"><h2>Android app</h2>
<p>Records your Watch from your pocket. Android 8 or newer, {_size(phone)}.</p>
<div class="row"><a class="btn" href="/download/scenapse.apk" download>Download for Android</a>{w}</div>
<ol><li>Open this page on your Android phone and press Download.</li>
<li>Open the file. Android asks once to allow installs from your browser: allow it.</li>
<li>Press Install, then open Scenapse and sign in.</li></ol>
<small>Updating later: download again and install over it. Nothing is lost.{tail}</small></section>"""


def _card_ios() -> str:
    return """<section id="ios"><h2>Scenapse on iPhone</h2>
<span class="soon">App coming soon</span>
<p>Until the app arrives, Scenapse runs in Safari on your iPhone.</p>
<ol><li>Open scenapse.fly.dev in Safari.</li>
<li>Tap Share, then Add to Home Screen. It now opens like an app.</li>
<li>Create an account, then record a Watch with the screen on and the phone face down in your pocket.</li></ol>
<div class="row"><a class="btn" href="/">Open Scenapse</a><a class="btn two" href="/record">Record a Watch</a></div>
<small>Apple Watch is not supported this way yet.</small></section>"""


# The start of a Watch as the extension shows it: recorded from the real extension on a film page (tools/qa has the recipe).
HERO = """<video id="xLoop" muted loop playsinline preload="metadata" poster="/img/get/wire-start.jpg" aria-label="Scenapse asks to WIRE up, counts you in, and the film rolls">
<source src="/img/get/wire-start.webm" type="video/webm"><source src="/img/get/wire-start.mp4" type="video/mp4"></video>
<script>(function(){var v=document.getElementById("xLoop");if(!matchMedia("(prefers-reduced-motion:reduce)").matches){v.autoplay=true;var p=v.play();if(p&&p.catch)p.catch(function(){})}else v.controls=true})();</script>"""

CARDS = {"extension": _card_extension, "android": _card_android, "ios": _card_ios}
TITLES = {"extension": ("Add the extension", "Four steps, about a minute."),
          "android": ("Scenapse for Android", "Straight from this site, no store needed."),
          "ios": ("Scenapse for iPhone", "The app is coming soon. Use the website today."),
          "all": ("Get Scenapse", "The app records your Watch. The extension keeps it in step with the film.")}


def _page(kinds: list, key: str) -> HTMLResponse:
    title, sub = TITLES[key]
    body = PAGE.replace("__TITLE__", html.escape(title)).replace("__SUB__", html.escape(sub)) \
               .replace("__CARDS__", "".join(CARDS[k]() for k in kinds)).replace("__HERO__", HERO if key == "extension" else "")
    return HTMLResponse(body, headers={"Cache-Control": "no-store"})


def register(app) -> None:
    @app.get("/get", response_class=HTMLResponse)
    def get_any(request: Request):
        ua = request.headers.get("user-agent", "").lower()
        if "android" in ua:
            return RedirectResponse("/get/android", status_code=302)
        if "iphone" in ua or "ipad" in ua:
            return RedirectResponse("/get/ios", status_code=302)
        return _page(["extension", "android", "ios"], "all")

    @app.get("/get/{kind}", response_class=HTMLResponse)
    def get_one(kind: str):
        if kind not in CARDS:
            raise HTTPException(404, "Nothing to get at this address.")
        store = _store(kind)
        if store:
            return RedirectResponse(store, status_code=302)
        return _page([kind], kind)

    @app.get("/api/app/latest")
    def app_latest():
        """Which app builds are current, so an installed app can offer "Update available".

        The hosting side writes latest.json in the downloads folder whenever it swaps an app file, for example
        {"android": {"version_code": ..., "version_name": ..., "url": "/download/scenapse.apk"},
         "ios": {"build": ..., "version": ..., "url": "/get/ios"}}. Public, no sign-in; {} when there is no file.
        Only objects keyed android or ios are passed on, so a stray file cannot put anything else in front of apps."""
        out = {}
        try:
            raw = json.loads((DOWNLOADS / "latest.json").read_text(encoding="utf-8"))
            if isinstance(raw, dict):
                out = {k: v for k, v in raw.items() if k in ("android", "ios") and isinstance(v, dict)}
        except (OSError, ValueError):
            out = {}
        return JSONResponse(out, headers={"Cache-Control": "public, max-age=300"})

    @app.api_route("/download/{name}", methods=["GET", "HEAD"])
    def download_apk(name: str):
        if name not in APKS or not _apk(name):
            raise HTTPException(404, "This download is not available yet.")
        return FileResponse(DOWNLOADS / name, media_type="application/vnd.android.package-archive",
                            filename=APKS[name], headers={"Cache-Control": "no-store"})
