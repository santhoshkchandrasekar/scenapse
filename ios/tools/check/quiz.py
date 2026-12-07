import sys,time,subprocess,os
sys.path.insert(0,"/home/user/ios/check")
from wk import driver
srv=subprocess.Popen(["python3","serve.py","www","8765"],cwd="/home/user/ios/check",stderr=subprocess.DEVNULL,stdout=subprocess.DEVNULL);time.sleep(1)
B="http://127.0.0.1:8765"
ST="""var mc=document.getElementById('iv'),r=mc.getBoundingClientRect(),sc=document.getElementById('mcScene').getBoundingClientRect();
var vis=[].slice.call(mc.querySelectorAll('.mc-o')).filter(function(c){return c.getBoundingClientRect().width>0});
var q=mc.querySelector('.mc-q');return {W:innerWidth,iv:[Math.round(r.left),Math.round(r.right)],scene:[Math.round(sc.left),Math.round(sc.right)],overX:document.scrollingElement.scrollWidth-innerWidth,
opts:vis.map(function(c){return c.textContent.trim().slice(0,14)+':'+Math.round(c.getBoundingClientRect().width)}),q:q&&q.textContent.slice(0,40),saved:sessionStorage.getItem('sc-quiz'),errs:(window.__errs||[]).slice(0,3)}"""
CLICK="var b=[].slice.call(document.querySelectorAll('#iv .mc-o')).filter(function(c){return c.getBoundingClientRect().width>0});if(b.length){b[0].click();return b[0].textContent}"
try:
  d=driver(); d.set_window_size(1500,1300)
  for name,w,h in [("SE",375,667),("16",393,852),("SE-AX",350,623)]:
    d.switch_to.default_content(); d.get(B+"/__frame.html?w=1&h=1&src=about:blank")
    d.execute_script("sessionStorage.clear();localStorage.setItem('scenapse-seen', JSON.stringify({all:1}))")
    d.get(f"{B}/__frame.html?w={w}&h={h}&src=/landing.html"); time.sleep(5)
    d.switch_to.frame(d.find_element("id","f"))
    d.execute_script("var s=[].slice.call(document.querySelectorAll('button,a')).filter(function(b){return /^skip$/i.test(b.textContent.trim())})[0];if(s)s.click()"); time.sleep(3)
    d.execute_script("document.getElementById('iv').scrollIntoView({block:'center'})"); time.sleep(5)
    print(name,"start",d.execute_script(ST))
    for k in range(2):
      print("  click",d.execute_script(CLICK)); time.sleep(6)
    print("  before reload",d.execute_script(ST))
    d.execute_script("location.reload()"); time.sleep(5)
    d.execute_script("var s=[].slice.call(document.querySelectorAll('button,a')).filter(function(b){return /^skip$/i.test(b.textContent.trim())})[0];if(s)s.click()"); time.sleep(3)
    d.execute_script("document.getElementById('iv').scrollIntoView({block:'center'})"); time.sleep(5)
    print("  after reload",d.execute_script(ST))
    d.switch_to.default_content(); d.save_screenshot("/tmp/full.png")
    from PIL import Image; Image.open("/tmp/full.png").crop((0,0,w,h)).save(f"/home/user/ios/check/shots/quiz-{name}.png")
  d.quit()
finally: srv.terminate()
