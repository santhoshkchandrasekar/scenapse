# The split House and Booth in WebKit (WebKitGTK: the engine family of the iPhone's web view, not the iPhone itself).
# Needs: apt-get install webkit2gtk-driver xvfb, pip install selenium. A WebKitGTK window is never narrower than 447 px,
# so the iPhone heights and safe areas are tried at that width; app-split.test.js covers the real widths.
#   node ios/tools/copy-web.js web && python3 tools/qa/app-split-webkit.py ios/Scenapse/www
import sys, os, time, json, threading, subprocess, http.server, socketserver, functools
from selenium import webdriver
from selenium.webdriver.webkitgtk.options import Options
from selenium.webdriver.webkitgtk.service import Service

ROOT = os.path.abspath(sys.argv[1]); HERE = os.path.dirname(os.path.abspath(__file__))
MOCK = open(HERE + "/app-fake-ios.js", encoding="utf8").read() + """
try{localStorage.setItem('scenapse-seen',JSON.stringify({wireup:1,rack:1,critaique:1,splice:1,world:1,wire:1,reelview:1,wind:1}))}catch(e){}
window.__errs=[];addEventListener('error',function(e){window.__errs.push(String(e.message)+' @'+(e.filename||'').split('/').pop()+':'+e.lineno)});
(function(){var s=document.createElement('style');s.textContent='html ::-webkit-scrollbar,html::-webkit-scrollbar,::-webkit-scrollbar{width:0!important;height:0!important;display:none!important}';(document.head||document.documentElement).appendChild(s)})();
"""
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        p = self.path.split("?")[0]
        if p == "/__mock.js":
            b = MOCK.encode(); self.send_response(200); self.send_header("content-type", "text/javascript"); self.send_header("content-length", str(len(b))); self.end_headers(); self.wfile.write(b); return
        f = os.path.join(ROOT, p.lstrip("/"))
        if p.endswith(".html") and os.path.isfile(f):
            s = open(f, encoding="utf8").read(); i = s.lower().find("<head"); j = s.find(">", i) + 1
            b = (s[:j] + '<script src="/__mock.js"></script>' + s[j:]).encode()
            self.send_response(200); self.send_header("content-type", "text/html; charset=utf-8"); self.send_header("content-length", str(len(b))); self.end_headers(); self.wfile.write(b); return
        return super().do_GET()
socketserver.ThreadingTCPServer.allow_reuse_address = True
srv = socketserver.ThreadingTCPServer(("127.0.0.1", 0), functools.partial(H, directory=ROOT)); PORT = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
B = "http://127.0.0.1:%d/" % PORT

if not os.environ.get("DISPLAY"):
    subprocess.Popen(["Xvfb", ":99", "-screen", "0", "1600x2200x24"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); os.environ["DISPLAY"] = ":99"; time.sleep(1.5)
o = Options(); o.binary_location = "/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser"; o.add_argument("--automation")
d = webdriver.WebKitGTK(options=o, service=Service("/usr/bin/WebKitWebDriver"))
MEASURE = open(HERE + "/app-split-measure.js", encoding="utf8").read()
def size(w, h):
    d.set_window_size(w, h); time.sleep(.3)
    iw, ih = d.execute_script("return [innerWidth, innerHeight]")
    d.set_window_size(w + (w - iw), h + (h - ih)); time.sleep(.5)
    return d.execute_script("return [innerWidth, innerHeight]")
def top(s, *a): return d.execute_script(s, *a)
INFRAME = False
def js(s, *a):
    # the frame is reached through the top page: WebKit's driver loses a frame once that frame adds a history entry
    if not INFRAME: return d.execute_script(s, *a)
    return d.execute_script("var w=document.getElementById('sc-tab').contentWindow;return w.Function(arguments[0]).apply(w,arguments[1])", s, list(a))
SAI = "var r=document.documentElement;r.style.setProperty('--sai-top',arguments[0]+'px');r.style.setProperty('--sai-bottom',arguments[1]+'px');"
bad = 0; ran = 0
print("engine:", None)
for name, w, h, top, bot in [("iPhone SE 2-3", 375, 667, 20, 0), ("iPhone 13 mini", 375, 812, 50, 34), ("iPhone 14", 390, 844, 47, 34), ("iPhone 16", 393, 852, 59, 34), ("iPhone 16 Pro Max", 440, 956, 62, 34)]:
    fails = []; note = []; INS = {"top": top, "bottom": bot}
    def add(where, lst):
        for x in lst: fails.append(where + ": " + x)
    try:
        INFRAME = False; d.get("about:blank"); got = size(w, h)
        if got != [w, h]: note.append("window gave %sx%s" % tuple(got))
        d.get(B + "room.html"); time.sleep(6)
        if ran == 0: print("engine:", js("return navigator.userAgent"))
        st = js("return window.__scTabs?window.__scTabs.state():null")
        if not st or st.get("off"): fails.append("tabs: the kept-alive page is off: %s" % st)
        js(SAI, top, bot)
        t0 = time.time(); js("document.querySelector('.sc-tabs a[data-k=house]').click()"); time.sleep(1.2)
        if js("return window.__scTabs.state().vis") != "house": fails.append("tabs: the House did not show")
        if not js("return !!document.getElementById('sc-tab')&&!!window.__scTabs&&window.__scTabs.state().page==='room'"): fails.append("tabs: Room to House was a page load")
        INFRAME = True
        js(MEASURE); js(SAI, top, bot); js("dispatchEvent(new Event('resize'))"); time.sleep(1.2)
        js("document.querySelectorAll('.sc-hint').forEach(function(e){e.remove()})")
        cls = js("return document.documentElement.className")
        a = js("return {cap:window.Capacitor===window.top.Capacitor,app:!!window.ScenapseApp&&window.ScenapseApp===window.top.ScenapseApp}")
        if not (a["cap"] and a["app"]): fails.append("frame does not use the top page's bridge: %s" % a)
        if " apx " not in " " + cls + " ":
            note.append("TOO SHORT FOR THE SPLIT: scrolling pages")
        else:
            note.append(" ".join(c for c in cls.split() if c[:5] in ("apx-h", "apx-b", "apx-t", "apx-p")) or "full")
            add("House", js("return __m.house(arguments[0])", INS)); INFRAME = False; d.save_screenshot("%s/m/wk-%dx%d-1house.png" % (HERE, w, h)); INFRAME = True
            js("document.getElementById('h-screen').click()"); time.sleep(.9); add("Splice window", js("return __m.win('splice',arguments[0])", INS))
            INFRAME = False; d.save_screenshot("%s/m/wk-%dx%d-2splice.png" % (HERE, w, h)); b1 = js("return window.ScenapseBack()"); time.sleep(.8); INFRAME = True
            if b1 is not True or js("return document.documentElement.classList.contains('apx-w-splice')"): fails.append("Splice window: Back did not close it (%s)" % b1)
            js("document.querySelector('#h-wvl .h-wv-it .h-wv-row').click()"); time.sleep(1.0); add("World window", js("return __m.win('world',arguments[0])", INS))
            js("document.querySelector('#worlds-view .apx-back').click()"); time.sleep(.8)
            if js("return document.documentElement.classList.contains('apx-w-world')"): fails.append("World window: the arrow did not close it")
            add("House after the windows", js("return __m.house(arguments[0])", INS))
            js("document.querySelector('.sc-tabs a[data-k=booth]').click()"); time.sleep(1.5)
            note.append(" ".join(c for c in js("return document.documentElement.className").split() if c[:5] in ("apx-b", "apx-t", "apx-p")) or "booth full")
            add("Booth", js("return __m.booth(arguments[0],0)", INS)); INFRAME = False; d.save_screenshot("%s/m/wk-%dx%d-4booth.png" % (HERE, w, h)); INFRAME = True
            js("document.querySelectorAll('.apx-tabs>button')[1].click()"); time.sleep(.6); add("Booth, Before you watch", js("return __m.booth(arguments[0],1)", INS))
            INFRAME = False; d.save_screenshot("%s/m/wk-%dx%d-5call.png" % (HERE, w, h)); INFRAME = True
            js("document.querySelectorAll('.apx-tabs>button')[0].click()"); time.sleep(.3)
            js("var f=document.getElementById('b-fld');f.focus();f.click()"); time.sleep(.6); add("Dropdown", js("return __m.dd(arguments[0])", INS))
            INFRAME = False; d.save_screenshot("%s/m/wk-%dx%d-6dd.png" % (HERE, w, h)); INFRAME = True
            js("var f=document.getElementById('b-fld');f.value='pul';f.dispatchEvent(new Event('input',{bubbles:true}))"); time.sleep(.4); add("Dropdown, typed", js("return __m.dd(arguments[0],'pul')", INS))
            js("document.querySelector('.apx-dd li button').click()"); time.sleep(1.8); add("Ask window", js("return __m.win('ask',arguments[0])", INS))
            INFRAME = False; d.save_screenshot("%s/m/wk-%dx%d-7ask.png" % (HERE, w, h)); INFRAME = True
            js("history.back()"); time.sleep(.9)
            if js("return document.documentElement.classList.contains('apx-w-ask')"): fails.append("Ask window: going back in history did not close it")
            INFRAME = False
            b3 = js("return window.ScenapseBack()"); time.sleep(.9); v = js("return window.__scTabs.state().vis")
            if b3 is not True or v != "room": fails.append("Back from the Booth: %s, now on %s" % (b3, v))
            if js("return window.ScenapseBack()") is not False: fails.append("Back on the Room did not let the app leave")
        INFRAME = False; errs = js("return (window.__errs||[]).concat((function(){try{return document.getElementById('sc-tab').contentWindow.__errs||[]}catch(e){return []}})())")
        errs = [e for e in errs if "Transition" not in e]
        if errs: fails.append("script errors: " + " | ".join(sorted(set(errs)))[:300])
    except Exception as e:
        import traceback; tb = traceback.extract_tb(e.__traceback__)[-1 if "selenium" not in traceback.extract_tb(e.__traceback__)[0].filename else 0]
        fails.append("test crashed at line %d: %s %s" % ([t.lineno for t in traceback.extract_tb(e.__traceback__) if t.filename.endswith("wk-split.py")][-1], type(e).__name__, str(e).split("\n")[0][:160]))
    ran += 1; bad += 1 if fails else 0
    print(("FAIL  " if fails else "PASS  ") + ("%dx%d" % (w, h)).ljust(10) + name + "  (" + ", ".join(note) + ")" + "".join("\n        " + x for x in fails), flush=True)
d.quit(); print("\nWebKit: %d of %d set-ups clean" % (ran - bad, ran)); sys.exit(1 if bad else 0)
