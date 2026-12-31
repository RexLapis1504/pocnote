"""Stand-ins for the GitLab and Bitbucket API calls pocnote makes from the browser.

GitLab under /gl/api/v4 (project rex/demo, token glpat-test), Bitbucket under /bb/2.0
(repository rexws/demo, email rex@example.com + token bbtoken). /__push?host=gl|bb changes files as
if someone pushed elsewhere; /__state?host=gl|bb shows the main branch. Usage: python fake_hosts.py 8103
"""
import base64, hashlib, json, sys, time
from email.parser import BytesParser
from email.policy import default as email_policy
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs, unquote


class Repo:
    def __init__(self):
        self.commits = {}; self.blobs = {}; self.refs = {}
        self.refs["main"] = self.commit({"README.md": "# Demo\n", "src/app.py": "print('hello')\n"}, None, "First commit")

    def blob(self, text):
        sha = hashlib.sha1(text.encode()).hexdigest(); self.blobs[sha] = text; return sha

    def commit(self, files, parent, msg):
        files = {p: self.blob(t) for p, t in files.items()}
        sha = hashlib.sha1(json.dumps([files, parent, msg, time.time()]).encode()).hexdigest()
        self.commits[sha] = {"files": files, "parent": parent, "msg": msg}
        return sha

    def files(self, sha):
        return {p: self.blobs[b] for p, b in self.commits[sha]["files"].items()}

    def since(self, old, new):
        n, c = 0, new
        while c and c != old: n += 1; c = self.commits[c]["parent"]
        return n


R = {"gl": Repo(), "bb": Repo()}
GL_AUTH = "Bearer glpat-test"
BB_AUTH = "Basic " + base64.b64encode(b"rex@example.com:bbtoken").decode()


class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass

    def cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, OPTIONS")
        self.send_header("Access-Control-Expose-Headers", "X-Next-Page")

    def send(self, code, obj, headers=None, raw=None):
        b = raw.encode() if raw is not None else json.dumps(obj).encode()
        self.send_response(code); self.cors()
        self.send_header("Content-Type", "text/plain; charset=utf-8" if raw is not None else "application/json")
        for k, v in (headers or {}).items(): self.send_header(k, v)
        self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)

    def do_OPTIONS(self):
        self.send_response(204); self.cors(); self.end_headers()

    def body(self):
        n = int(self.headers.get("Content-Length") or 0)
        return self.rfile.read(n)

    def route(self, method):
        u = urlparse(self.path); q = parse_qs(u.query); p = u.path
        if p == "/__state":
            r = R[q["host"][0]]; return self.send(200, {"head": r.refs["main"], "files": r.files(r.refs["main"]), "branches": list(r.refs)})
        if p == "/__push":
            b = json.loads(self.body()); r = R[b["host"]]; br = b.get("branch", "main")
            if br not in r.refs: r.refs[br] = r.refs["main"]
            files = r.files(r.refs[br]); files.update(b["files"]); r.refs[br] = r.commit(files, r.refs[br], b.get("message", "Remote change"))
            return self.send(200, {"head": r.refs[br]})
        if p.startswith("/gl/api/v4"): return self.gitlab(method, p[len("/gl/api/v4"):], q)
        if p.startswith("/bb/2.0"): return self.bitbucket(method, p[len("/bb/2.0"):], q)
        self.send(404, {"message": "Not Found"})

    def do_GET(self): self.route("GET")
    def do_POST(self): self.route("POST")

    # ---------- GitLab ----------
    def gitlab(self, method, p, q):
        if self.headers.get("Authorization") != GL_AUTH: return self.send(401, {"message": "401 Unauthorized"})
        r = R["gl"]
        if p == "/user": return self.send(200, {"username": "rex"})
        if p == "/projects": return self.send(200, [{"path_with_namespace": "rex/demo", "default_branch": "main", "last_activity_at": "2026-12-30T10:00:00Z", "visibility": "private", "description": "A GitLab test project"}])
        pre = "/projects/rex%2Fdemo"
        raw = self.path.split("?")[0][len("/gl/api/v4"):]
        if not raw.startswith(pre): return self.send(404, {"message": "404 Project Not Found"})
        rest = raw[len(pre):]
        if rest == "": return self.send(200, {"default_branch": "main"})
        if rest.startswith("/repository/branches/"):
            b = unquote(rest.split("/")[-1])
            if b not in r.refs: return self.send(404, {"message": "404 Branch Not Found"})
            c = r.commits[r.refs[b]]; return self.send(200, {"name": b, "commit": {"id": r.refs[b], "message": c["msg"], "title": c["msg"], "committed_date": "2026-12-31T00:00:00Z"}})
        if rest == "/repository/branches":
            if method == "POST":
                r.refs[q["branch"][0]] = q["ref"][0]; return self.send(201, {"name": q["branch"][0]})
            return self.send(200, [{"name": b} for b in r.refs])
        if rest == "/repository/tree":
            files = r.commits[q["ref"][0]]["files"]
            return self.send(200, [{"type": "blob", "path": k, "id": v} for k, v in sorted(files.items())], {"X-Next-Page": ""})
        if rest.startswith("/repository/blobs/") and rest.endswith("/raw"):
            return self.send(200, None, raw=r.blobs[rest.split("/")[3]])
        if rest == "/repository/compare":
            return self.send(200, {"commits": [{}] * r.since(q["from"][0], q["to"][0])})
        if rest == "/repository/commits" and method == "POST":
            b = json.loads(self.body()); head = r.refs[b["branch"]]; files = r.files(head)
            for a in b["actions"]:
                if a["action"] == "delete": files.pop(a["file_path"], None)
                elif a["action"] == "create" and a["file_path"] in files: return self.send(400, {"message": "A file with this name already exists"})
                elif a["action"] == "update" and a["file_path"] not in files: return self.send(400, {"message": "A file with this name doesn't exist"})
                else: files[a["file_path"]] = a["content"]
            r.refs[b["branch"]] = r.commit(files, head, b["commit_message"]); return self.send(201, {"id": r.refs[b["branch"]]})
        self.send(404, {"message": "404 Not Found"})

    # ---------- Bitbucket ----------
    def bitbucket(self, method, p, q):
        if self.headers.get("Authorization") != BB_AUTH: return self.send(401, {"type": "error", "error": {"message": "Unauthorized"}})
        r = R["bb"]
        if p == "/user": return self.send(200, {"username": "rex", "display_name": "Rex"})
        if p == "/repositories": return self.send(200, {"values": [{"full_name": "rexws/demo", "mainbranch": {"name": "main"}, "updated_on": "2026-12-30T10:00:00Z", "is_private": True, "description": "A Bitbucket test repo", "language": "python"}]})
        pre = "/repositories/rexws/demo"
        if not p.startswith(pre): return self.send(404, {"type": "error", "error": {"message": "Repository not found"}})
        rest = p[len(pre):]
        if rest == "": return self.send(200, {"mainbranch": {"name": "main"}})
        if rest.startswith("/refs/branches/"):
            b = unquote(rest[len("/refs/branches/"):])
            if b not in r.refs: return self.send(404, {"type": "error", "error": {"message": "Branch not found"}})
            return self.send(200, {"name": b, "target": {"hash": r.refs[b], "message": r.commits[r.refs[b]]["msg"], "date": "2026-12-31T00:00:00Z"}})
        if rest == "/refs/branches":
            if method == "POST":
                b = json.loads(self.body()); r.refs[b["name"]] = b["target"]["hash"]; return self.send(201, {"name": b["name"]})
            return self.send(200, {"values": [{"name": b} for b in r.refs]})
        if rest.startswith("/diffstat/"):
            new, old = rest[len("/diffstat/"):].split("..")
            a, b = r.files(old), r.files(new)
            return self.send(200, {"values": [{"old": {"path": k} if k in a else None, "new": {"path": k} if k in b else None} for k in set(a) | set(b) if a.get(k) != b.get(k)]})
        if rest.startswith("/src/") and method == "GET":
            parts = rest[len("/src/"):].split("/", 1); sha, path = parts[0], unquote(parts[1]) if len(parts) > 1 else ""
            files = r.files(sha)
            if path == "": return self.send(200, {"values": [{"type": "commit_file", "path": k, "size": len(v)} for k, v in sorted(files.items())]})
            return self.send(200, None, raw=files[path]) if path in files else self.send(404, {"type": "error", "error": {"message": "No such file"}})
        if rest == "/src" and method == "POST":
            body = self.body()
            msg = BytesParser(policy=email_policy).parsebytes(b"Content-Type: " + self.headers["Content-Type"].encode() + b"\r\n\r\n" + body)
            fields, dels = {}, []
            for part in msg.iter_parts():
                name = part.get_param("name", header="content-disposition"); val = part.get_payload(decode=True).decode()
                if name == "files": dels.append(val)
                else: fields[name] = val
            br = fields.pop("branch"); head = r.refs[br]
            if fields.pop("parents", head) != head: return self.send(400, {"type": "error", "error": {"message": "parents is not the branch head"}})
            m = fields.pop("message"); files = r.files(head)
            for d in dels: files.pop(d, None)
            files.update(fields)
            r.refs[br] = r.commit(files, head, m); return self.send(201, {})
        self.send(404, {"type": "error", "error": {"message": "Not found"}})


ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1]) if len(sys.argv) > 1 else 8103), H).serve_forever()
