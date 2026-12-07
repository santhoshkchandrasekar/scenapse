# Test server: serves a www folder; rewrites env(safe-area-inset-*) to fixed px so notch / home-indicator insets can be simulated.
import sys, os, re, http.server, socketserver, urllib.parse
ROOT = sys.argv[1]; PORT = int(sys.argv[2])
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(s, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def log_message(s, *a): pass
    def _json(s, obj, code=200):
        import json
        b = json.dumps(obj).encode()
        s.send_response(code); s.send_header("Content-Type", "application/json"); s.send_header("Content-Length", str(len(b)))
        s.send_header("Access-Control-Allow-Origin", "*"); s.end_headers(); s.wfile.write(b)
    def do_POST(s):
        n = int(s.headers.get("Content-Length") or 0); s.rfile.read(n)
        if s.path.startswith("/api/devices/ping"):
            if os.environ.get("FLOWS"):
                return s._json({"devices": [], "current_watch": FLOW_WATCH})
            return s._json({"devices": [], "current_watch": {"id": 7, "open": True, "playing": True, "title": "Rock On!!"}})
        if s.path.startswith("/api/splices") and not s.path.startswith("/api/splices/join"):
            return s._json(SPLICE)
        if s.path.startswith("/api/signin"):
            return s._json({"token": "t", "viewer": {"viewer_name": "harrish", "watcher_name": "harrish"}})
        return s._json({"ok": True})
    def do_GET(s):
        u = urllib.parse.urlparse(s.path); q = urllib.parse.parse_qs(u.query)
        if u.path.startswith("/api/splices/code/"):
            return s._json({"film": {"title": "Sinners"}, "host": {"name": "Santhoshkumar Chandrasekar"}, "members": SPLICE["members"]})
        p = os.path.join(ROOT, urllib.parse.unquote(u.path).lstrip("/"))
        ins = q.get("sa", [None])[0]
        cookie = s.headers.get("Cookie", "")
        m = re.search(r"sa=([0-9,]+)", cookie)
        if not ins and m: ins = m.group(1)
        if ins and os.path.isfile(p) and p.rsplit(".", 1)[-1] in ("html", "css", "js"):
            t, r, b, l = ins.split(",")
            d = open(p, encoding="utf8").read()
            for side, v in (("top", t), ("right", r), ("bottom", b), ("left", l)):
                d = re.sub(r"env\(\s*safe-area-inset-%s\s*(,[^)]*)?\)" % side, v + "px", d)
            body = d.encode()
            s.send_response(200)
            s.send_header("Content-Type", {"html": "text/html; charset=utf-8", "css": "text/css", "js": "text/javascript"}[p.rsplit(".", 1)[-1]])
            s.send_header("Content-Length", str(len(body))); s.send_header("Cache-Control", "no-store")
            if q.get("sa"): s.send_header("Set-Cookie", "sa=" + ins + "; Path=/")
            s.end_headers(); s.wfile.write(body); return
        return super().do_GET()
MEMBERS = [{"viewer_id": 1, "name": "Santhosh K", "role": "host", "you": True, "armed": False, "skipped": False},
           {"viewer_id": 2, "name": "Devadharshini Ramakrishnan", "role": "friend", "you": False, "armed": True, "skipped": False},
           {"viewer_id": 3, "name": "Harrish", "role": "friend", "you": False, "armed": False, "skipped": False}]
SPLICE = {"id": 4, "code": "WKXQ", "join_path": "/join/WKXQ", "film": {"title": "Sinners"}, "host": {"name": "Santhosh K"}, "you_are_host": True, "members": MEMBERS, "film_over": False}
FLOW_WATCH = {"id": 7, "open": True, "playing": False, "title": "Sinners", "armed": False, "needs_arm": True,
              "go": {"release": False, "armed": [{"viewer_id": 2, "name": "Devadharshini Ramakrishnan", "you": False, "how": "knock"}],
                     "waiting": [{"viewer_id": 1, "name": "Santhosh K", "you": True}, {"viewer_id": 3, "name": "Harrish", "you": False}],
                     "skipped": [], "total": 3, "can_skip": True, "skip_after_ms": 0},
              "splice": None}
socketserver.ThreadingTCPServer.allow_reuse_address = True
socketserver.ThreadingTCPServer(("127.0.0.1", PORT), H).serve_forever()
