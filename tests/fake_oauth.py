"""Stands in for GitHub and Google sign-in on 8104, so the relay's OAuth flows can be tested."""
import base64, json, http.server, urllib.parse
def b64(d): return base64.urlsafe_b64encode(json.dumps(d).encode()).decode().rstrip("=")
class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def send(self, code, obj=None, loc=None):
        self.send_response(code)
        if loc: self.send_header("Location", loc)
        self.send_header("Content-Type", "application/json"); self.end_headers()
        if obj is not None: self.wfile.write(json.dumps(obj).encode())
    def do_GET(self):
        u = urllib.parse.urlparse(self.path); q = dict(urllib.parse.parse_qsl(u.query))
        if u.path in ("/gh/authorize", "/gg/authorize"):
            code = ("GH-" if u.path.startswith("/gh") else "GG-") + q.get("login_as", "octo")
            return self.send(302, loc=f"{q['redirect_uri']}?code={code}&state={q['state']}")
        if u.path == "/gh/user":
            who = self.headers.get("Authorization", "").split("tok-")[-1]
            return self.send(200, {"id": 4242 if who == "octo" else 777, "login": who, "name": who.title() + " Cat"})
        self.send(404, {})
    def do_POST(self):
        u = urllib.parse.urlparse(self.path); body = self.rfile.read(int(self.headers.get("Content-Length", 0))).decode()
        if u.path == "/gh/token":
            code = json.loads(body)["code"]; return self.send(200, {"access_token": "tok-" + code[3:]})
        if u.path == "/gg/token":
            code = dict(urllib.parse.parse_qsl(body))["code"][3:]
            return self.send(200, {"id_token": f"{b64({'alg':'none'})}.{b64({'sub':'g-'+code,'email':code+'@gmail.com','name':code.title()+' G'})}.x"})
        self.send(404, {})
http.server.ThreadingHTTPServer(("127.0.0.1", 8104), H).serve_forever()
