import sys
root = sys.argv[1]
src = open(root + "/popup/popup.src.html").read()
mark = open(root + "/brand/v3-mark.html").read().strip()
assert "<!--MARK-->" in src
open(root + "/popup/popup.html", "w").write(src.replace("<!--MARK-->", mark))
print("popup.html", len(src) + len(mark))
