"""A small stand-in for the GitHub REST API calls pocnote's Git workspace makes.

Keeps one repository, rex/demo, in memory. /__push changes a file as if someone pushed from
elsewhere; /__state shows the head files. Usage: python fake_github.py 8102
"""
import base64, hashlib, json, sys, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

objs = {}  # sha -> ("blob", text) | ("tree", {path: blobsha}) | ("commit", {"tree", "parent", "message"})
refs = {}
pulls = []  # {"number", "title", "head", "base", "state"}


def put(kind, val):
    sha = hashlib.sha1(json.dumps([kind, val], sort_keys=True).encode()).hexdigest()
    objs[sha] = (kind, val)
    return sha


def commit(files, parent, message):
    tree = put("tree", {p: put("blob", t) for p, t in files.items()})
    return put("commit", {"tree": tree, "parent": parent, "message": message, "time": time.time()})


def head_files(branch="main"):
    tree = objs[objs[refs[branch]][1]["tree"]][1]
    return {p: objs[s][1] for p, s in tree.items()}


def files_at(sha):
    return {p: objs[s][1] for p, s in objs[objs[sha][1]["tree"]][1].items()}


def ancestors(sha):
    out, todo = [], [sha]
    while todo:
        c = todo.pop(0)
        if c and c not in out: out.append(c); todo += [objs[c][1]["parent"], objs[c][1].get("parent2")]
    return out


def merge(base, head, message):
    """Three-way merge of branch head into branch base. Returns 'nothing', 'merged' or 'clash'."""
    a, b = refs[base], refs[head]
    if b in ancestors(a): return "nothing"
    hs = set(ancestors(b)); anc = next(c for c in ancestors(a) if c in hs)
    fa, fb, fo = files_at(a), files_at(b), files_at(anc)
    out = {}
    for path in set(fa) | set(fb) | set(fo):
        x, y, o = fa.get(path), fb.get(path), fo.get(path)
        if y == o: v = x
        elif x == o or x == y: v = y
        else: return "clash"
        if v is not None: out[path] = v
    tree = put("tree", {p: put("blob", t) for p, t in out.items()})
    refs[base] = put("commit", {"tree": tree, "parent": a, "parent2": b, "message": message, "time": time.time()})
    return "merged"


refs["main"] = commit({"README.md": "# Demo\n", "src/app.py": "print('hello')\n"}, None, "First commit")


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type, X-GitHub-Api-Version, Accept")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PATCH, PUT, OPTIONS")

    def send(self, code, obj):
        b = json.dumps(obj).encode()
        self.send_response(code); self.cors()
        self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(b)))
        self.end_headers(); self.wfile.write(b)

    def do_OPTIONS(self):
        self.send_response(204); self.cors(); self.end_headers()

    def body(self):
        n = int(self.headers.get("Content-Length") or 0)
        return json.loads(self.rfile.read(n) or b"{}")

    def authed(self):
        if self.headers.get("Authorization") != "Bearer ghp_test":
            self.send(401, {"message": "Bad credentials"}); return False
        return True

    def branch_json(self, name):
        c = objs[refs[name]][1]
        return {"name": name, "commit": {"sha": refs[name], "commit": {"tree": {"sha": c["tree"]}, "message": c["message"], "committer": {"date": "2026-12-31T00:00:00Z"}}}}

    def do_GET(self):
        u = urlparse(self.path); p = u.path
        if p == "/__state":
            return self.send(200, {"head": refs["main"], "files": head_files(), "branches": list(refs), "pulls": pulls})
        if not self.authed(): return
        if p == "/user": return self.send(200, {"login": "rex"})
        if p == "/user/repos":
            return self.send(200, [{"name": "demo", "full_name": "rex/demo", "owner": {"login": "rex"}, "private": True, "default_branch": "main",
                                    "pushed_at": "2026-12-30T10:00:00Z", "description": "A test repository", "language": "Python"}])
        parts = p.strip("/").split("/")
        if parts[:3] != ["repos", "rex", "demo"]: return self.send(404, {"message": "Not Found"})
        rest = parts[3:]
        if not rest: return self.send(200, {"default_branch": "main"})
        if rest == ["pulls"]:
            return self.send(200, [{"number": x["number"], "title": x["title"], "head": {"ref": x["head"]}, "base": {"ref": x["base"]}, "user": {"login": "rex"},
                                    "created_at": "2026-12-31T00:00:00Z", "updated_at": "2026-12-31T00:00:00Z"} for x in pulls if x["state"] == "open"])
        if rest == ["branches"]: return self.send(200, [{"name": b} for b in refs])
        if rest[0] == "branches": return self.send(200, self.branch_json(rest[1])) if rest[1] in refs else self.send(404, {"message": "Branch not found"})
        if rest[:2] == ["git", "trees"]:
            tree = objs[rest[2]][1]
            return self.send(200, {"sha": rest[2], "truncated": False, "tree": [{"path": k, "type": "blob", "sha": v, "size": len(objs[v][1])} for k, v in tree.items()]})
        if rest[:2] == ["git", "blobs"]:
            return self.send(200, {"sha": rest[2], "encoding": "base64", "content": base64.b64encode(objs[rest[2]][1].encode()).decode()})
        if rest[0] == "compare":
            a, b = rest[1].split("...")
            n, c = 0, b
            while c and c != a: n += 1; c = objs[c][1]["parent"]
            return self.send(200, {"ahead_by": n})
        if rest[0] == "contents":
            path = "/".join(rest[1:]); ref = parse_qs(u.query).get("ref", ["main"])[0]
            tree = objs[objs[refs[ref]][1]["tree"]][1]
            return self.send(200, {"sha": tree[path]}) if path in tree else self.send(404, {"message": "Not Found"})
        self.send(404, {"message": "Not Found"})

    def do_POST(self):
        u = urlparse(self.path)
        if u.path == "/__push":  # someone else pushes
            b = self.body(); br = b.get("branch", "main")
            if br not in refs: refs[br] = refs[b.get("from", "main")]
            files = head_files(br); files.update(b["files"])
            refs[br] = commit(files, refs[br], b.get("message", "Remote change"))
            return self.send(200, {"head": refs[br]})
        if not self.authed(): return
        rest = u.path.strip("/").split("/")[3:]
        b = self.body()
        if rest == ["pulls"]:
            if b["head"] not in refs or b["base"] not in refs: return self.send(422, {"message": "Validation Failed"})
            if any(x["head"] == b["head"] and x["state"] == "open" for x in pulls): return self.send(422, {"message": "A pull request already exists"})
            n = len(pulls) + 1; pulls.append({"number": n, "title": b["title"], "head": b["head"], "base": b["base"], "state": "open"})
            return self.send(201, {"number": n})
        if rest == ["merges"]:
            r = merge(b["base"], b["head"], b.get("commit_message", "Merge"))
            if r == "nothing": self.send_response(204); self.cors(); self.end_headers(); return
            return self.send(409, {"message": "Merge conflict"}) if r == "clash" else self.send(201, {"sha": refs[b["base"]]})
        if rest == ["git", "blobs"]: return self.send(201, {"sha": put("blob", b["content"])})
        if rest == ["git", "trees"]:
            tree = dict(objs[b["base_tree"]][1])
            for e in b["tree"]:
                if e.get("sha") is None: tree.pop(e["path"], None)
                else: tree[e["path"]] = e["sha"]
            return self.send(201, {"sha": put("tree", tree)})
        if rest == ["git", "commits"]:
            return self.send(201, {"sha": put("commit", {"tree": b["tree"], "parent": b["parents"][0], "message": b["message"], "time": time.time()})})
        if rest == ["git", "refs"]:
            refs[b["ref"].split("/")[-1]] = b["sha"]; return self.send(201, {"ref": b["ref"]})
        self.send(404, {"message": "Not Found"})

    def do_PUT(self):
        if not self.authed(): return
        rest = urlparse(self.path).path.strip("/").split("/")[3:]
        if rest[0] == "pulls" and rest[2:] == ["merge"]:
            pr = next((x for x in pulls if x["number"] == int(rest[1])), None)
            if not pr or pr["state"] != "open": return self.send(404, {"message": "Not Found"})
            self.body()
            r = merge(pr["base"], pr["head"], "Merge pull request #%d" % pr["number"])
            if r == "clash": return self.send(405, {"message": "Pull Request is not mergeable"})
            pr["state"] = "merged"; return self.send(200, {"merged": True, "sha": refs[pr["base"]]})
        self.send(404, {"message": "Not Found"})

    def do_PATCH(self):
        if not self.authed(): return
        rest = urlparse(self.path).path.strip("/").split("/")[3:]
        if rest[:3] == ["git", "refs", "heads"]:
            name = rest[3]; b = self.body()
            if objs[b["sha"]][1]["parent"] != refs[name]:
                return self.send(422, {"message": "Update is not a fast forward"})
            refs[name] = b["sha"]; return self.send(200, {"ref": "refs/heads/" + name})
        self.send(404, {"message": "Not Found"})


ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1]) if len(sys.argv) > 1 else 8102), H).serve_forever()
