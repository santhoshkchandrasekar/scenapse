import time, subprocess, json, sys
from wk import driver
srv = subprocess.Popen(["python3", "serve.py", "www", "8766"])
time.sleep(1)
d = driver(); d.set_window_size(1200, 1000)
try:
    d.get("http://127.0.0.1:8766/__frame.html?w=1&h=1&src=about:blank")
    d.execute_script("localStorage.setItem('scenapse-seen', JSON.stringify({all:1}))")
    d.get("http://127.0.0.1:8766/__frame.html?w=390&h=844&src=/cassette.html%3Fsa=47,0,34,0%23filmx")
    for t in (3, 8, 15):
        time.sleep(t if t == 3 else 5 if t == 8 else 7)
        d.switch_to.frame(d.find_element("id", "f"))
        info = d.execute_script("""return {errs: window.__errs, gl: !!document.createElement('canvas').getContext('webgl'),
          body: document.body.className, vis: [].slice.call(document.querySelectorAll('body > *')).map(function(e){var r=e.getBoundingClientRect();var s=getComputedStyle(e);return (e.id||e.tagName)+':'+s.display+'/'+s.opacity+'/'+Math.round(r.height)}).slice(0,15).join(' | '),
          text: document.body.innerText.slice(0,300)}""")
        print(t, json.dumps(info)[:1500]); d.switch_to.default_content()
    d.save_screenshot("/tmp/cas.png")
finally:
    d.quit(); srv.terminate()
