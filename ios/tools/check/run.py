import sys, time, json, os, subprocess, itertools
sys.path.insert(0, os.path.dirname(__file__))
from wk import driver
from PIL import Image

PORT = 8765
BASE = f"http://127.0.0.1:{PORT}"
OUT = "/home/user/ios/check/shots"; os.makedirs(OUT, exist_ok=True)
DEVICES = [  # name, css width, height, top inset, bottom inset
    ("SE", 375, 667, 20, 0),
    ("mini", 375, 812, 50, 34),
    ("14", 390, 844, 47, 34),
    ("16", 393, 852, 59, 34),
    ("16Pro", 402, 874, 62, 34),
    ("16Plus", 430, 932, 59, 34),
    ("ProMax", 440, 956, 62, 34),
]
ZOOM = [("SE-AX", 375 / (375/350), 667 / (375/350), 20 / (375/350), 0), ("16-AX", 393 / (393/350), 852 / (393/350), 59 / (393/350), 34 / (393/350)), ("ProMax-AX", 440 / 1.24, 956 / 1.24, 62 / 1.24, 34 / 1.24)]

PROBE = r"""
var W=innerWidth,H=innerHeight,out={w:W,h:H,errs:(window.__errs||[]).slice(0,6)};
var se=document.scrollingElement||document.documentElement; out.overX=se.scrollWidth-W;
function clipped(el){for(var p=el.parentElement;p&&p!==document.body;p=p.parentElement){var o=getComputedStyle(p);if(/(auto|scroll|hidden|clip)/.test(o.overflowX))return true}return false}
function vis(el){var s=getComputedStyle(el);if(s.visibility==='hidden'||s.display==='none'||+s.opacity===0)return false;var r=el.getBoundingClientRect();return r.width>0&&r.height>0}
var off=[],cut=[],notch=[];
var all=document.querySelectorAll('body *');
for(var i=0;i<all.length&&i<6000;i++){var el=all[i];if(!vis(el))continue;var r=el.getBoundingClientRect();
 var hasText=[].some.call(el.childNodes,function(n){return n.nodeType===3&&n.textContent.trim().length>1});
 if((r.right>W+1||r.left<-1)&&!clipped(el)&&r.top<H*3) off.push((el.id?'#'+el.id:el.tagName.toLowerCase()+'.'+String(el.className).split(' ')[0])+' ['+Math.round(r.left)+','+Math.round(r.right)+']');
 if(hasText){var s=getComputedStyle(el);if(el.scrollWidth>el.clientWidth+2&&/(hidden|clip)/.test(s.overflowX)&&s.textOverflow!=='ellipsis'&&s.whiteSpace!=='normal')cut.push((el.id?'#'+el.id:el.tagName.toLowerCase()+'.'+String(el.className).split(' ')[0])+' "'+el.textContent.trim().slice(0,30)+'"');
   var pos=s.position; if((pos==='fixed'||pos==='sticky')&&r.top<TOP-1&&r.bottom>0&&r.height<160) notch.push((el.id?'#'+el.id:el.tagName.toLowerCase()+'.'+String(el.className).split(' ')[0])+' top='+Math.round(r.top));
   if(pos==='fixed'&&r.bottom>H-BOT+1&&r.top<H&&BOT>0&&r.height<160) notch.push('bottom:'+(el.id?'#'+el.id:el.tagName.toLowerCase()+'.'+String(el.className).split(' ')[0])+' bottom='+Math.round(r.bottom));
 }}
out.off=off.slice(0,6);out.cut=cut.slice(0,6);out.notch=notch.slice(0,6);return out;
"""

def run(pages, devices, themes, tag):
    d = driver()
    d.set_window_size(1500, 1300)
    results = []
    for (name, w, h, top, bot), theme, page in itertools.product(devices, themes, pages):
        w, h, top, bot = round(w), round(h), round(top), round(bot)
        d.switch_to.default_content()
        d.get(BASE + "/__frame.html?w=1&h=1&src=about:blank")
        d.execute_script("localStorage.setItem('scenapse-lights', arguments[0]); localStorage.setItem('scenapse-seen', JSON.stringify({all:1}));", "1" if theme == "on" else "0")
        path, setup = page[0], page[1]
        d.execute_script(setup)
        src = f"/{path}{'&' if '?' in path else '?'}sa={top},0,{bot},0"
        d.get(f"{BASE}/__frame.html?w={w}&h={h}&src=" + src.replace("&", "%26").replace("#", "%23"))
        time.sleep(12 if "cassette" in path else 5)
        f = d.find_element("id", "f")
        d.switch_to.frame(f)
        try:
            act = page[2] if len(page) > 2 else None
            if act:
                d.execute_script(act); time.sleep(9.5 if "hrBtn" in act else 1.2)
            res = d.execute_script(PROBE.replace("TOP", str(top)).replace("BOT", str(bot)))
        except Exception as e:
            res = {"error": str(e)[:200]}
        d.switch_to.default_content()
        png = f"{OUT}/{tag}-{path.split('.')[0].split('?')[0]}{('-'+act_tag(page)) if len(page)>3 else ''}-{name}-{theme}.png"
        d.save_screenshot("/tmp/full.png")
        Image.open("/tmp/full.png").crop((0, 0, w, h)).save(png)
        res.update(dev=name, theme=theme, page=path + (("/" + page[3]) if len(page) > 3 else ""), png=os.path.basename(png))
        results.append(res)
        flag = any(res.get(k) for k in ("off", "cut", "notch", "errs", "error")) or res.get("overX", 0) > 0
        print(("!! " if flag else "ok ") + json.dumps(res)[:600], flush=True)
    d.quit()
    return results

def act_tag(p): return p[3]

def pick(lst):
    want = os.environ.get("DEVS")
    return [x for x in lst if x[0] in want.split(",")] if want else lst

if __name__ == "__main__":
    srv = subprocess.Popen(["python3", "serve.py", "www", str(PORT)], cwd="/home/user/ios/check",
                           env=dict(os.environ, **({"FLOWS": "1"} if sys.argv[1] == "flows" else {})))
    time.sleep(1)
    which = sys.argv[1]
    S_READY = "localStorage.setItem('scenapse-app', JSON.stringify({server:'%s',token:'t',who:'harrish'}))" % BASE
    S_OUT = "localStorage.removeItem('scenapse-app')"
    try:
        if which == "record":
            pages = [("app-record.html", S_OUT, None, "signin"), ("app-record.html", S_READY, None, "ready"),
                     ("app-record.html", S_READY, "window.__src={hrName:'',headTracker:true,headTrackerSupported:true,watch:{paired:true,installed:false,live:false}};window.__lvl=18;document.getElementById('hrBtn').click()", "scan"),
                     ("app-record.html", S_READY, "document.getElementById('arm').click();setTimeout(function(){Capacitor.Plugins.WireRecorder.stop()},300)", "done")]
            r = run(pages, pick(ZOOM if len(sys.argv) > 2 else DEVICES + ZOOM), ["off", "on"], "rec")
        elif which == "site":
            pages = [("room.html", ""), ("house.html", ""), ("cassette.html#filmx", "")]
            r = run(pages, pick(ZOOM if len(sys.argv) > 2 else DEVICES + ZOOM), ["off", "on"], "site")
        elif which == "flows":
            pages = [("app-record.html", S_READY, "window.__peaks='4.10 m/s\u00b2 20 ms first\\n3.80 m/s\u00b2 22 ms second, wait for calm\\n6.20 m/s\u00b2 140 ms too long, settle again'", "detect"),
                     ("app-record.html", S_READY, "document.getElementById('dSplice').click()", "splice"),
                     ("app-record.html#join=WKXQ", S_READY, None, "join"),
                     ("app-record.html", S_READY, "document.getElementById('dNot').click();setTimeout(function(){document.getElementById('joinBtn').click()},200)", "joincode")]
            r = run(pages, pick(DEVICES + ZOOM), ["off", "on"], "flow")
        elif which == "welcome":
            pages = [("app-welcome.html", S_OUT, None, "first"), ("app-welcome.html", S_OUT, "document.getElementById('bIn').click()", "signin"),
                     ("app-welcome.html", S_OUT, "document.getElementById('bUp').click()", "signup")]
            r = run(pages, pick(DEVICES + ZOOM), ["off", "on"], "wel")
        elif which == "landing":
            pages = [("landing.html", "localStorage.setItem('scenapse-calm','1')"), ("landing.html#home", "localStorage.setItem('scenapse-calm','1')")]
            r = run(pages, pick(DEVICES + ZOOM), ["off", "on"], "land")
        elif which == "kbd":
            # keyboard open: visual viewport shrinks by the keyboard (SE 260 px, notch phones 336 px)
            pages = [("app-record.html", S_OUT, "document.getElementById('pw').focus()", "kbd")]
            r = run(pages, [("SE-kbd", 375, 667 - 260, 20, 0), ("16-kbd", 393, 852 - 336, 59, 0), ("SE-AX-kbd", 302, 538 - 210, 16, 0)], ["off", "on"], "kbd")
        json.dump(r, open(f"/home/user/ios/check/{which}.json", "w"), indent=1)
    finally:
        srv.terminate()
