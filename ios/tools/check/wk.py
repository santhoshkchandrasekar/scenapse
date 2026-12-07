import sys, time, json, subprocess, os
from selenium import webdriver
from selenium.webdriver.webkitgtk.options import Options
from selenium.webdriver.webkitgtk.service import Service

def start_x():
    if not os.environ.get("DISPLAY"):
        subprocess.Popen(["Xvfb", ":99", "-screen", "0", "1600x2200x24"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        os.environ["DISPLAY"] = ":99"; time.sleep(1.5)

def driver():
    start_x()
    o = Options()
    o.binary_location = "/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser"
    o.add_argument("--automation")
    d = webdriver.WebKitGTK(options=o, service=Service("/usr/bin/WebKitWebDriver"))
    return d

def size(d, w, h):
    d.set_window_size(w, h); time.sleep(.3)
    iw, ih = d.execute_script("return [innerWidth, innerHeight]")
    d.set_window_size(w + (w - iw), h + (h - ih)); time.sleep(.4)
    return d.execute_script("return [innerWidth, innerHeight]")

if __name__ == "__main__":
    d = driver()
    d.get(sys.argv[1]); time.sleep(3)
    print(size(d, 390, 844), d.execute_script("return navigator.userAgent"))
    d.save_screenshot("/home/user/ios/check/t.png"); d.quit()
