import time, subprocess, json
from wk import driver
srv = subprocess.Popen(["python3", "serve.py", "www", "8767"]); time.sleep(1)
d = driver(); d.set_window_size(1200, 1000)
try:
    d.get("http://127.0.0.1:8767/__frame.html?w=1&h=1&src=about:blank")
    d.execute_script("localStorage.setItem('scenapse-seen', JSON.stringify({all:1}))")
    d.get("http://127.0.0.1:8767/__frame.html?w=302&h=538&src=/room.html%3Fsa=16,0,0,0")
    time.sleep(6)
    d.switch_to.frame(d.find_element("id", "f"))
    print(d.execute_script("""var W=innerWidth,o=[];document.querySelectorAll('body *').forEach(function(e){var r=e.getBoundingClientRect();var cl=false;for(var y=e.parentElement;y&&y!==document.body;y=y.parentElement){if(/(auto|scroll|hidden|clip)/.test(getComputedStyle(y).overflowX)){cl=true;break}}if(!cl&&r.right>W+1&&r.width>0){var p=[],x=e;for(var i=0;i<4&&x;i++){p.push(x.tagName.toLowerCase()+(x.id?'#'+x.id:'')+'['+(x.getAttribute('aria-label')||x.getAttribute('title')||'')+']'+(x.className&&x.className.baseVal===undefined?'.'+String(x.className).replace(/ /g,'.'):''));x=x.parentElement}o.push(p.join(' < ')+' '+Math.round(r.left)+'-'+Math.round(r.right)+' vis='+getComputedStyle(e).visibility+' op='+getComputedStyle(e).opacity+' txt='+e.textContent.trim().slice(0,40))}});return o.slice(0,20).join('\\n')"""))
finally:
    d.quit(); srv.terminate()
