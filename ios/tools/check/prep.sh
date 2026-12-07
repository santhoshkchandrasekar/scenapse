#!/bin/sh
# Rebuild the checker's www from the app's www and inject the test mock first in every page.
cd "$(dirname "$0")"
rm -rf www && cp -r ../proj/Scenapse/www www && cp frame.html www/__frame.html && cp mock.js www/__mock.js
for f in www/*.html; do
  case "$f" in www/__*) continue;; esac
  python3 - "$f" <<'PY'
import sys,re
p=sys.argv[1]; s=open(p,encoding="utf8").read()
tag='<script src="__mock.js"></script>'
if tag not in s:
    m=re.search(r"<head[^>]*>",s,re.I)
    s = s[:m.end()]+tag+s[m.end():] if m else tag+s
open(p,"w",encoding="utf8").write(s)
PY
done
