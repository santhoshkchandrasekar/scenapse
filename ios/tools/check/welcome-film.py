import sys,time,subprocess
sys.path.insert(0,"/home/user/ios/check")
from wk import driver
from PIL import Image
srv=subprocess.Popen(["python3","serve.py","www","8765"],cwd="/home/user/ios/check",stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL);time.sleep(1)
B="http://127.0.0.1:8765"
try:
  d=driver(); d.set_window_size(1500,1300)
  for theme in ["0","1"]:
    d.switch_to.default_content(); d.get(B+"/__frame.html?w=1&h=1&src=about:blank")
    d.execute_script("localStorage.clear();localStorage.setItem('scenapse-lights',arguments[0])",theme)
    d.get(B+"/__frame.html?w=393&h=852&src=/app-welcome.html%3Fsa=59,0,34,0"); 
    shots=[]
    for t in [1.5,3.5,7]:
      time.sleep(t-(0 if not shots else [1.5,3.5,7][len(shots)-1]))
      d.save_screenshot("/tmp/full.png"); im=Image.open("/tmp/full.png").crop((0,0,393,852)); shots.append(im)
    d.switch_to.frame(d.find_element("id","f"))
    info=d.execute_script("""return new Promise(function(res){var n=0,t0=performance.now();function f(){n++;if(performance.now()-t0<2000)requestAnimationFrame(f);else{
      var c=document.querySelector('#reels'),cs=c?getComputedStyle(c):null,o={fps:Math.round(n/2),art:document.documentElement.classList.contains('art'),canvas:!!c,blend:cs&&cs.mixBlendMode,disp:cs&&cs.display,
      cw:c&&c.width,ch:c&&c.height,errs:(window.__errs||[]).slice(0,4),bf:getComputedStyle(document.querySelector('.sheet,#sheet')||document.body).webkitBackdropFilter||''};
      var h=document.querySelectorAll('h1');o.h1=h[0]&&h[0].textContent.trim();res(o)}}requestAnimationFrame(f)})""")
    print(theme,info)
    c=Image.new("RGB",(393*3+20,852),"white")
    for i,im in enumerate(shots): c.paste(im,(i*403,0))
    c.save(f"/tmp/wel-{theme}.png")
  d.quit()
finally: srv.terminate()
