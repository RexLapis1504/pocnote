#!/usr/bin/env python3
"""pocnote for your computer.

Run it with any Python 3.8+:    python pocnote.py WORKSPACE-TOKEN
pocnote shows that command, with your workspace token, under Where code runs > Add a machine.
Every machine you start this way joins the same workspace, and pocnote's Auto mode sends each
cell to the machine that suits it (a GPU for torch, for example). Without a token it prints a
pairing code to type into pocnote instead.

Only standard Python is needed. Your code runs in a separate Python process in the
folder ~/pocnote. The link goes out from this computer to the pocnote relay, so it works
on any network; nothing on this computer listens for connections.
Press Ctrl+C to stop. Run with --new for a new pairing code.
"""
import base64, json, os, platform, queue, random, secrets, signal, socket, ssl, struct, subprocess, sys, threading, time
import urllib.parse, urllib.request

VERSION = "1.4"
RELAY = os.environ.get("POCNOTE_RELAY", "wss://pocnote-relay.ebhanan-sai.workers.dev")
APP = os.environ.get("POCNOTE_APP", "https://pocnote.pages.dev")
ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
HOME = os.path.expanduser("~")
CONF_DIR = os.path.join(HOME, ".pocnote")
CONF = os.path.join(CONF_DIR, "agent.json")
WORKDIR = os.environ.get("POCNOTE_DIR", os.path.join(HOME, "pocnote"))


def say(*a):
    print(*a, flush=True)


# ---------- pairing code, kept so you pair each device only once ----------
JOIN_RE = r"^([A-HJ-NP-Z2-9]{10})\.([A-Za-z0-9_-]{20,64})$"


def join_token():
    # pocnote shows a command that ends with your workspace token, so no code needs typing.
    import re
    for a in [os.environ.get("POCNOTE_JOIN", "")] + sys.argv[1:]:
        m = re.match(JOIN_RE, a.strip())
        if m:
            return m.group(1), m.group(2)
    return None


def load_pairing(new=False):
    old = {}
    try:
        with open(CONF) as f:
            old = json.load(f)
    except Exception:
        pass
    aid = old.get("aid") or "".join(secrets.choice("abcdefghjkmnpqrstuvwxyz23456789") for _ in range(8))
    j = join_token()
    if j:
        c = {"code": j[0], "key": j[1], "aid": aid, "joined": True}
    elif not new and len(old.get("code", "")) == 10 and len(old.get("key", "")) >= 20:
        if old.get("aid") == aid:
            return old
        c = dict(old, aid=aid)
    else:
        c = {"code": "".join(secrets.choice(ALPHABET) for _ in range(10)), "key": secrets.token_urlsafe(24), "aid": aid}
    os.makedirs(CONF_DIR, exist_ok=True)
    with open(CONF, "w") as f:
        json.dump(c, f)
    try:
        os.chmod(CONF, 0o600)
    except Exception:
        pass
    return c


# ---------- a small WebSocket client (RFC 6455), standard library only ----------
class WS:
    def __init__(self, url):
        u = urllib.parse.urlsplit(url)
        self.secure = u.scheme == "wss"
        host, port = u.hostname, u.port or (443 if self.secure else 80)
        path = u.path + ("?" + u.query if u.query else "")
        raw = self._connect(host, port)
        if self.secure:
            raw = ssl.create_default_context().wrap_socket(raw, server_hostname=host)
        self.sock = raw
        key = base64.b64encode(os.urandom(16)).decode()
        hosthdr = host if (port in (80, 443)) else "%s:%d" % (host, port)
        req = ("GET %s HTTP/1.1\r\nHost: %s\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
               "Sec-WebSocket-Key: %s\r\nSec-WebSocket-Version: 13\r\nUser-Agent: pocnote-agent/%s\r\n\r\n") % (path, hosthdr, key, VERSION)
        self.sock.sendall(req.encode())
        head = b""
        while b"\r\n\r\n" not in head:
            chunk = self.sock.recv(1024)
            if not chunk:
                raise ConnectionError("the relay closed the connection")
            head += chunk
        head, self.buf = head.split(b"\r\n\r\n", 1)
        status = head.split(b"\r\n", 1)[0].decode(errors="replace")
        if " 101 " not in status + " ":
            raise ConnectionError(status)
        self.lock = threading.Lock()

    @staticmethod
    def _connect(host, port):
        proxy = os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy")
        local = host in ("127.0.0.1", "localhost", "::1")
        if not proxy or local or urllib.request.proxy_bypass(host):
            return socket.create_connection((host, port), timeout=30)
        p = urllib.parse.urlsplit(proxy if "://" in proxy else "http://" + proxy)
        s = socket.create_connection((p.hostname, p.port or 8080), timeout=30)
        s.sendall(("CONNECT %s:%d HTTP/1.1\r\nHost: %s:%d\r\n\r\n" % (host, port, host, port)).encode())
        resp = b""
        while b"\r\n\r\n" not in resp:
            resp += s.recv(1024)
        if b" 200" not in resp.split(b"\r\n", 1)[0]:
            raise ConnectionError("the proxy refused: " + resp.split(b"\r\n", 1)[0].decode(errors="replace"))
        return s

    def send(self, text, opcode=1):
        data = text.encode() if isinstance(text, str) else text
        n = len(data)
        head = bytes([0x80 | opcode])
        if n < 126:
            head += bytes([0x80 | n])
        elif n < 65536:
            head += bytes([0x80 | 126]) + struct.pack(">H", n)
        else:
            head += bytes([0x80 | 127]) + struct.pack(">Q", n)
        mask = os.urandom(4)
        body = bytes(b ^ mask[i % 4] for i, b in enumerate(data)) if n < 4096 else _mask(data, mask)
        with self.lock:
            self.sock.sendall(head + mask + body)

    def _read(self, n):
        while len(self.buf) < n:
            chunk = self.sock.recv(65536)
            if not chunk:
                raise ConnectionError("connection closed")
            self.buf += chunk
        out, self.buf = self.buf[:n], self.buf[n:]
        return out

    def recv(self):
        """Return the next text message, or None when the connection closes."""
        parts, kind = [], None
        while True:
            b1, b2 = self._read(2)
            fin, op, n = b1 & 0x80, b1 & 0x0F, b2 & 0x7F
            if n == 126:
                n = struct.unpack(">H", self._read(2))[0]
            elif n == 127:
                n = struct.unpack(">Q", self._read(8))[0]
            mask = self._read(4) if b2 & 0x80 else None
            data = self._read(n)
            if mask:
                data = _mask(data, mask)
            if op == 8:
                return None
            if op == 9:
                self.send(data, 10)
                continue
            if op == 10:
                continue
            if op in (1, 2):
                kind, parts = op, [data]
            elif op == 0:
                parts.append(data)
            if fin:
                return b"".join(parts).decode(errors="replace")

    def close(self):
        try:
            self.send(b"", 8)
        except Exception:
            pass
        try:
            self.sock.close()
        except Exception:
            pass


def _mask(data, mask):
    n = len(data)
    m = (mask * (n // 4 + 1))[:n]
    return (int.from_bytes(data, "big") ^ int.from_bytes(m, "big")).to_bytes(n, "big")


# ---------- the Python that runs your cells (a separate process) ----------
LANGS_SRC = r'''
_LANGS = {
    "bash": (".sh", [["bash", "{f}"]]), "sh": (".sh", [["sh", "{f}"]]), "zsh": (".sh", [["zsh", "{f}"]]),
    "node": (".js", [["node", "{f}"]]), "js": (".js", [["node", "{f}"]]), "javascript": (".js", [["node", "{f}"]]),
    "ts": (".ts", [["node", "--experimental-strip-types", "--no-warnings", "{f}"]]), "typescript": (".ts", [["node", "--experimental-strip-types", "--no-warnings", "{f}"]]),
    "ruby": (".rb", [["ruby", "{f}"]]), "perl": (".pl", [["perl", "{f}"]]), "php": (".php", [["php", "{f}"]]),
    "r": (".R", [["Rscript", "{f}"]]), "julia": (".jl", [["julia", "{f}"]]), "lua": (".lua", [["lua", "{f}"]]),
    "go": (".go", [["go", "run", "{f}"]]), "java": (".java", [["java", "{f}"]]),
    "c": (".c", [["gcc", "-O2", "{f}", "-o", "{x}", "-lm"], ["{x}"]]), "cpp": (".cpp", [["g++", "-O2", "-std=c++17", "{f}", "-o", "{x}"], ["{x}"]]),
    "c++": (".cpp", [["g++", "-O2", "-std=c++17", "{f}", "-o", "{x}"], ["{x}"]]), "rust": (".rs", [["rustc", "-O", "{f}", "-o", "{x}"], ["{x}"]]),
    "swift": (".swift", [["swift", "{f}"]]), "haskell": (".hs", [["runghc", "{f}"]]),
    "kotlin": (".kt", [["kotlinc", "{f}", "-include-runtime", "-d", "{x}.jar"], ["java", "-jar", "{x}.jar"]]),
    "powershell": (".ps1", [["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "{f}"]]), "pwsh": (".ps1", [["pwsh", "-NoProfile", "-File", "{f}"]]),
    "cmd": (".bat", [["cmd", "/c", "{f}"]]), "bat": (".bat", [["cmd", "/c", "{f}"]]),
}
'''
_LG = {}
exec(LANGS_SRC, _LG)
LANGS = _LG["_LANGS"]

WORKER = r'''
import ast, base64, io, json, os, signal, sys, traceback
_out = sys.stdout
def _send(o):
    _out.write(json.dumps(o) + "\n"); _out.flush()
import time as _time
class _Stream(io.TextIOBase):
    # Sends whole lines, or whatever is waiting after 0.2 s, so output arrives in few messages.
    def __init__(self, name): self.name = name; self.rid = None; self.buf = ""; self.t = 0.0
    def writable(self): return True
    def write(self, s):
        if not s: return 0
        self.buf += s
        if "\n" in s or len(self.buf) > 4096 or _time.time() - self.t > 0.2: self.flush()
        return len(s)
    def flush(self):
        if self.buf:
            _send({"t": "out", "id": self.rid, "kind": "stream", "name": self.name, "text": self.buf}); self.buf = ""
        self.t = _time.time()
os.environ.setdefault("MPLBACKEND", "Agg")
ns = {"__name__": "__main__"}
so, se = _Stream("stdout"), _Stream("stderr")
sys.stdout, sys.stderr = so, se
if hasattr(signal, "SIGBREAK"):
    signal.signal(signal.SIGBREAK, signal.default_int_handler)
def _flush():
    so.flush(); se.flush()
def _figs(rid):
    if "matplotlib.pyplot" not in sys.modules: return
    plt = sys.modules["matplotlib.pyplot"]
    for n in plt.get_fignums():
        b = io.BytesIO(); plt.figure(n).savefig(b, format="png", dpi=90, bbox_inches="tight")
        _send({"t": "out", "id": rid, "kind": "image", "png": base64.b64encode(b.getvalue()).decode()})
    plt.close("all")
_defs = {}
def _record(code):
    # remember top-level imports, functions and classes as source, so pocnote.map can send them to other machines
    try: tree = ast.parse(code)
    except SyntaxError: return
    for st in tree.body:
        src = ast.get_source_segment(code, st)
        if not src: continue
        if isinstance(st, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            if st.decorator_list:
                src = "\n".join("@" + ast.get_source_segment(code, d) for d in st.decorator_list) + "\n" + src
            _defs[st.name] = src
        elif isinstance(st, (ast.Import, ast.ImportFrom)):
            for a in st.names: _defs[(a.asname or a.name).split(".")[0]] = src
class _Res(list):
    # a list you can also `await`, so the same cell works in the browser and on a machine
    def __await__(self):
        if False: yield
        return self
def _pn_map(fn, items, parts=None):
    """Run fn on every item, spread over every CPU core of every machine in your pocnote workspace."""
    import math, pickle, uuid
    name = getattr(fn, "__name__", "")
    if not name or name == "<lambda>" or name not in _defs:
        raise ValueError("pocnote.map needs a function defined with def in a cell (not a lambda), so it can be sent to other machines.")
    items = list(items)
    if not items: return _Res([])
    n = max(1, min(len(items), int(parts or 64)))
    size = math.ceil(len(items) / n)
    chunks = [base64.b64encode(pickle.dumps(items[i:i + size], protocol=4)).decode() for i in range(0, len(items), size)]
    mid = "m" + uuid.uuid4().hex[:12]
    _flush()
    _send({"t": "map", "id": mid, "fn": name, "defs": list(dict.fromkeys(_defs.values())), "chunks": chunks})
    line = sys.stdin.readline()  # the app answers here when every part is done
    r = json.loads(line or "{}")
    if not r.get("ok"): raise RuntimeError(r.get("error") or "The cluster run stopped.")
    out = _Res()
    for b in r["vals"]: out.extend(pickle.loads(base64.b64decode(b)))
    return out
import types as _types
_pn = _types.ModuleType("pocnote"); _pn.map = _pn_map
_pn.__doc__ = "pocnote helpers: map(fn, items) runs fn over items on all your machines' CPU cores."
sys.modules["pocnote"] = _pn
def _vars(frame):
    import types as _t
    src = frame.f_locals if frame.f_code.co_name != "<module>" else ns
    out = []
    for k, v in list(src.items()):
        if k.startswith("_") or isinstance(v, (_t.ModuleType, _t.FunctionType, type)) or k in ("In", "Out"): continue
        try: r = repr(v)
        except Exception: r = "<%s>" % type(v).__name__
        out.append([k, type(v).__name__, r[:160]])
        if len(out) >= 40: break
    return out
def _tracer(rid, bps):
    # pauses on breakpoints (or every line when stepping) and waits for the app's Continue, Step or Stop
    st = {"step": not bps}
    def tr(frame, event, arg):
        if frame.f_code.co_filename != "<cell>": return None
        if event == "line" and (st["step"] or frame.f_lineno in bps):
            _flush()
            _send({"t": "paused", "id": rid, "line": frame.f_lineno, "where": frame.f_code.co_name, "vars": _vars(frame)})
            r = json.loads(sys.stdin.readline() or '{"cmd": "stop"}')
            if r.get("cmd") == "stop": raise KeyboardInterrupt("Stopped in the debugger.")
            st["step"] = r.get("cmd") == "step"
        return tr
    return tr
# Cells that start with %%bash, %%node, %%cpp and so on run with that language's own tools on this machine.
''' + LANGS_SRC + r'''
def _other(rid, lang, body):
    import subprocess, tempfile, shutil
    ext, steps = _LANGS[lang]
    d = tempfile.mkdtemp(prefix="pn-cell-")
    f = os.path.join(d, ("Main" if lang == "java" else "cell") + ext); x = os.path.join(d, "cell.exe" if os.name == "nt" else "cell")
    with open(f, "w", encoding="utf-8", newline="\r\n" if lang in ("cmd", "bat") else "\n") as h: h.write(body)
    try:
        for i, step in enumerate(steps):
            cmd = [a.replace("{f}", f).replace("{x}", x) for a in step]
            if cmd[0] != x and not shutil.which(cmd[0]):
                se.write("%s is not installed on this machine, so %%%%%s cells cannot run here.\n" % (cmd[0], lang)); return False
            p = subprocess.Popen(cmd, cwd=os.getcwd(), stdout=subprocess.PIPE, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL, text=True, encoding="utf-8", errors="replace", bufsize=1)
            try:
                for line in p.stdout: (se if i < len(steps) - 1 else so).write(line.replace(d + os.sep, ""))
                code = p.wait()
            except KeyboardInterrupt:
                p.kill(); raise
            if code != 0:
                _flush(); _send({"t": "out", "id": rid, "kind": "error", "text": ("The compiler" if i < len(steps) - 1 else "The program") + " stopped with exit code %d." % code}); return False
        _flush(); return True
    finally:
        shutil.rmtree(d, ignore_errors=True)
def _run(rid, code, dbg=None):
    so.rid = se.rid = rid
    so.t = se.t = _time.time()
    first, _, rest = code.lstrip().partition("\n")
    if first.startswith("%%") and first[2:].strip().lower() in _LANGS:
        try: return _other(rid, first[2:].strip().lower(), rest)
        except KeyboardInterrupt:
            _send({"t": "out", "id": rid, "kind": "error", "text": "Stopped."}); return False
        except Exception as e:
            _flush(); _send({"t": "out", "id": rid, "kind": "error", "text": str(e)}); return False
    try:
        tree = ast.parse(code, "<cell>", "exec")
        last = None
        if tree.body and isinstance(tree.body[-1], ast.Expr):
            last = ast.Expression(tree.body.pop().value)
        _record(code)
        if dbg is not None: sys.settrace(_tracer(rid, set(dbg.get("bps") or [])))
        try:
            exec(compile(tree, "<cell>", "exec"), ns)
        finally:
            sys.settrace(None)
        if last is not None:
            v = eval(compile(last, "<cell>", "eval"), ns)
            _flush()
            if v is not None:
                ns["_"] = v
                _send({"t": "out", "id": rid, "kind": "result", "text": repr(v)})
        _flush(); _figs(rid)
        return True
    except KeyboardInterrupt:
        _send({"t": "out", "id": rid, "kind": "error", "text": "Stopped."})
    except SystemExit:
        _send({"t": "out", "id": rid, "kind": "error", "text": "The code called exit()."})
    except BaseException:
        et, ev, tb = sys.exc_info()
        while tb is not None and tb.tb_frame.f_code.co_filename != "<cell>":
            tb = tb.tb_next
        _send({"t": "out", "id": rid, "kind": "error", "text": "".join(traceback.format_exception(et, ev, tb)).rstrip()})
    try: _flush(); _figs(rid)
    except Exception: pass
    return False
def _complete(rid, tok):
    import rlcompleter
    c = rlcompleter.Completer(ns); seen = []
    for i in range(200):
        try: m = c.complete(tok, i)
        except Exception: break
        if m is None: break
        m = m.rstrip("(")
        if m not in seen: seen.append(m)
    _send({"t": "complete", "id": rid, "items": [{"name": m.split(".")[-1]} for m in seen]})
def _put(rid, blob, defs):
    # Variables and definitions sent from another machine (pocnote Auto placement).
    import pickle
    errs = []
    for src in defs or []:
        try: exec(compile(src, "<moved>", "exec"), ns); _record(src)
        except BaseException as e: errs.append("%s: %s" % (type(e).__name__, e))
    for k, b in (blob or {}).items():
        try: ns[k] = pickle.loads(base64.b64decode(b))
        except BaseException as e: errs.append("%s: %s: %s" % (k, type(e).__name__, e))
    _flush()
    _send({"t": "put", "id": rid, "errors": errs})
def _take(rid, names, limit):
    # Pickle the named variables so the app can bring them back; big or unpicklable ones stay here.
    import pickle, types
    vals, stay, src = {}, [], []
    for n in names or []:
        if n not in ns: continue
        v = ns[n]
        if isinstance(v, (types.ModuleType, types.FunctionType, type)): src.append(n); continue  # moved as source
        try: b = pickle.dumps(v, protocol=4)
        except BaseException: stay.append(n); continue
        if len(b) > limit: stay.append(n); continue
        vals[n] = base64.b64encode(b).decode()
    _send({"t": "take", "id": rid, "vals": vals, "stay": stay, "src": src})
while True:
    try: line = sys.stdin.readline()
    except KeyboardInterrupt: continue  # a Stop that came just after a run ended
    if not line: break
    try: m = json.loads(line)
    except Exception: continue
    try:
        if m["t"] == "run":
            ok = _run(m["id"], m["code"], m.get("debug"))
            _send({"t": "done", "id": m["id"], "ok": ok})
        elif m["t"] == "complete":
            _complete(m["id"], m.get("tok", ""))
        elif m["t"] == "put":
            _put(m["id"], m.get("vals"), m.get("defs"))
        elif m["t"] == "take":
            _take(m["id"], m.get("names"), int(m.get("limit") or 2000000))
    except KeyboardInterrupt:
        _send({"t": "done", "id": m.get("id"), "ok": False})
'''


TASK_WORKER = r'''
import base64, json, os, pickle, sys, traceback
os.environ.setdefault("MPLBACKEND", "Agg")
out = os.fdopen(os.dup(1), "w", encoding="utf-8")
sys.stdout = sys.stderr = open(os.devnull, "w")  # prints inside tasks must not break the protocol
ns = {"__name__": "__main__"}
seen = set()
while True:
    line = sys.stdin.readline()
    if not line: break
    try: m = json.loads(line)
    except Exception: continue
    try:
        for src in m.get("defs") or []:
            if src in seen: continue
            seen.add(src)
            try: exec(compile(src, "<pocnote>", "exec"), ns)
            except BaseException: pass  # a module this machine lacks; it only matters if the function uses it
        fn = ns[m["fn"]]
        items = pickle.loads(base64.b64decode(m["items"]))
        res = [fn(x) for x in items]
        out.write(json.dumps({"id": m["id"], "ok": True, "res": base64.b64encode(pickle.dumps(res, protocol=4)).decode()}) + "\n")
    except BaseException:
        out.write(json.dumps({"id": m["id"], "ok": False, "err": traceback.format_exc(limit=6)}) + "\n")
    out.flush()
'''


class Pool:
    """One Python process per CPU core, for pocnote.map parts. Started on first use."""
    def __init__(self, size):
        self.size = max(1, size)
        self.procs, self.free, self.waiting, self.cbs = [], queue.Queue(), queue.Queue(), {}
        self.lock = threading.Lock()
        self.started = False

    def _start(self):
        os.makedirs(WORKDIR, exist_ok=True)
        env = dict(os.environ, PYTHONIOENCODING="utf-8", PYTHONUNBUFFERED="1")
        for _ in range(self.size):
            p = subprocess.Popen([sys.executable, "-u", "-c", TASK_WORKER], cwd=WORKDIR, env=env, stdin=subprocess.PIPE,
                                 stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, encoding="utf-8")
            self.procs.append(p)
            threading.Thread(target=self._read, args=(p,), daemon=True).start()
            self.free.put(p)
        threading.Thread(target=self._feed, daemon=True).start()
        self.started = True

    def submit(self, m, cb):
        with self.lock:
            if not self.started:
                self._start()
        self.waiting.put((m, cb))

    def _feed(self):
        while True:
            m, cb = self.waiting.get()
            p = self.free.get()
            if p.poll() is not None:  # a worker died (out of memory, for example): replace it
                p = self._replace(p)
            self.cbs[(id(p), m["id"])] = cb
            p.current = m["id"]
            try:
                p.stdin.write(json.dumps(m) + "\n"); p.stdin.flush()
            except Exception:
                self.cbs.pop((id(p), m["id"]), None)
                cb({"ok": False, "err": "A worker on this machine stopped."})
                self.free.put(self._replace(p))

    def _replace(self, p):
        env = dict(os.environ, PYTHONIOENCODING="utf-8", PYTHONUNBUFFERED="1")
        q = subprocess.Popen([sys.executable, "-u", "-c", TASK_WORKER], cwd=WORKDIR, env=env, stdin=subprocess.PIPE,
                             stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, encoding="utf-8")
        self.procs = [x for x in self.procs if x is not p] + [q]
        threading.Thread(target=self._read, args=(q,), daemon=True).start()
        return q

    def _read(self, p):
        for line in p.stdout:
            try: r = json.loads(line)
            except Exception: continue
            cb = self.cbs.pop((id(p), r.get("id")), None)
            self.free.put(p)
            if cb: cb(r)
        rid = getattr(p, "current", None)  # the process ended mid-task
        cb = self.cbs.pop((id(p), rid), None)
        if cb:
            cb({"ok": False, "err": "A worker on this machine ran out of memory or crashed.", "lost": True})
            self.free.put(p)


class Kernel:
    def __init__(self, emit):
        self.emit = emit
        self.proc = None
        self.busy = None
        self.q = queue.Queue()
        self.wlock = threading.Lock()
        self.start()
        threading.Thread(target=self._pump, daemon=True).start()

    def reply(self, m):
        # the answer to pocnote.map goes straight to the waiting cell, not through the queue
        with self.wlock:
            try:
                self.proc.stdin.write(json.dumps(m) + "\n"); self.proc.stdin.flush()
            except Exception:
                pass

    def start(self):
        os.makedirs(WORKDIR, exist_ok=True)
        flags = subprocess.CREATE_NEW_PROCESS_GROUP if os.name == "nt" else 0
        env = dict(os.environ, PYTHONIOENCODING="utf-8", PYTHONUNBUFFERED="1")
        self.proc = subprocess.Popen([sys.executable, "-u", "-c", WORKER], cwd=WORKDIR, env=env, stdin=subprocess.PIPE,
                                     stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8",
                                     creationflags=flags, start_new_session=(os.name != "nt"))
        p = self.proc
        threading.Thread(target=self._read, args=(p,), daemon=True).start()

    def _read(self, p):
        for line in p.stdout:
            try:
                m = json.loads(line)
            except Exception:
                if self.busy:
                    self.emit({"t": "out", "id": self.busy, "kind": "stream", "name": "stderr", "text": line})
                continue
            if m.get("t") == "done" and m.get("id") == self.busy:
                self.busy = None
            self.emit(m)
        if p is self.proc:  # the Python process ended by itself: start a new one
            rid, self.busy = self.busy, None
            if rid:
                self.emit({"t": "out", "id": rid, "kind": "error", "text": "Python stopped (it crashed or ran out of memory). It restarts for the next run; variables were cleared."})
                self.emit({"t": "done", "id": rid, "ok": False})
            self.start()

    def _pump(self):
        while True:
            m = self.q.get()
            while self.busy:
                time.sleep(0.02)
            if m["t"] == "run":
                self.busy = m["id"]
            try:
                with self.wlock:
                    self.proc.stdin.write(json.dumps(m) + "\n")
                    self.proc.stdin.flush()
            except Exception:
                self.busy = None
                self.emit({"t": "done", "id": m.get("id"), "ok": False})

    def submit(self, m):
        self.q.put(m)

    def interrupt(self):
        if not self.busy:
            return
        try:
            if os.name == "nt":
                self.proc.send_signal(signal.CTRL_BREAK_EVENT)
            else:
                os.killpg(self.proc.pid, signal.SIGINT)
        except Exception:
            pass

    def restart(self):
        old = self.proc
        rid, self.busy = self.busy, None
        while not self.q.empty():
            try:
                self.q.get_nowait()
            except Exception:
                break
        self.start()
        try:
            old.kill()
        except Exception:
            pass
        if rid:
            self.emit({"t": "done", "id": rid, "ok": False})


# ---------- what this machine can do, so pocnote's Auto mode can choose it ----------
def _ram():
    try:
        if os.name == "nt":
            import ctypes
            class M(ctypes.Structure):
                _fields_ = [("l", ctypes.c_ulong), ("load", ctypes.c_ulong), ("total", ctypes.c_ulonglong), ("avail", ctypes.c_ulonglong),
                            ("tp", ctypes.c_ulonglong), ("ap", ctypes.c_ulonglong), ("tv", ctypes.c_ulonglong), ("av", ctypes.c_ulonglong), ("ax", ctypes.c_ulonglong)]
            m = M(); m.l = ctypes.sizeof(M)
            ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(m))
            return int(m.total)
        if sys.platform == "darwin":
            return int(subprocess.check_output(["sysctl", "-n", "hw.memsize"], timeout=3).strip())
        with open("/proc/meminfo") as f:
            for line in f:
                if line.startswith("MemTotal:"):
                    return int(line.split()[1]) * 1024
    except Exception:
        pass
    return 0


def _gpus():
    out = []
    try:
        r = subprocess.run(["nvidia-smi", "--query-gpu=name,memory.total", "--format=csv,noheader,nounits"],
                           capture_output=True, text=True, timeout=5)
        for line in r.stdout.strip().splitlines():
            name, _, mem = line.rpartition(",")
            if name.strip():
                out.append({"name": name.strip(), "mem": int(float(mem.strip() or 0)) * 1024 * 1024, "kind": "cuda"})
    except Exception:
        pass
    if not out and sys.platform == "darwin" and platform.machine() == "arm64":
        out.append({"name": "Apple GPU", "mem": 0, "kind": "mps"})
    return out


def machine_info():
    import importlib.util
    mods = []
    if WORKDIR not in sys.path:
        sys.path.insert(0, WORKDIR)  # your code runs there, so packages kept there count too
    for m in ("numpy", "pandas", "sklearn", "scipy", "matplotlib", "torch", "tensorflow", "jax", "cupy", "transformers", "cv2", "polars"):
        try:
            if importlib.util.find_spec(m):
                mods.append(m)
        except Exception:
            pass
    import shutil
    tools = {"bash": "bash", "sh": "sh", "zsh": "zsh", "node": "node", "ruby": "ruby", "perl": "perl", "php": "php", "r": "Rscript", "julia": "julia",
             "lua": "lua", "go": "go", "java": "java", "c": "gcc", "cpp": "g++", "rust": "rustc", "swift": "swift", "haskell": "runghc", "kotlin": "kotlinc", "powershell": "powershell", "pwsh": "pwsh", "cmd": "cmd"}
    langs = [k for k, t in tools.items() if shutil.which(t)]
    return {"cpus": os.cpu_count() or 1, "ram": _ram(), "gpus": _gpus(), "mods": mods, "langs": langs}


# ---------- Git with this machine's own git and credentials ----------
# Only fixed git commands run, inside repositories under ~/pocnote/repos (or folders listed in POCNOTE_REPOS).
REPOS = os.path.join(WORKDIR, "repos")


def _repo_roots():
    roots = [REPOS] + [p for p in os.environ.get("POCNOTE_REPOS", "").split(os.pathsep) if p]
    return [os.path.realpath(os.path.expanduser(r)) for r in roots]


def _git(args, cwd, timeout=300):
    env = dict(os.environ, GIT_TERMINAL_PROMPT="0", GIT_ASKPASS="echo", LC_ALL="C")
    r = subprocess.run(["git"] + args, cwd=cwd, env=env, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=timeout)
    return r.returncode, (r.stdout or "") + (r.stderr or "")


def _find_repo(name):
    for root in _repo_roots():
        p = os.path.realpath(os.path.join(root, name))
        if os.path.dirname(p) == root and os.path.isdir(os.path.join(p, ".git")):
            return p
    raise ValueError("No repository called %s on this machine." % name)


def _inside(repo, path):
    p = os.path.realpath(os.path.join(repo, path))
    if p != repo and not p.startswith(repo + os.sep):
        raise ValueError("That path is outside the repository.")
    if os.sep + ".git" + os.sep in p + os.sep:
        raise ValueError("pocnote does not edit files inside .git.")
    return p


def _status(repo):
    code, out = _git(["status", "--porcelain=v1", "-b"], repo, 60)
    lines = out.splitlines()
    head = lines[0][3:] if lines and lines[0].startswith("## ") else ""
    branch = head.split("...")[0].replace("No commits yet on ", "")
    ahead = behind = 0
    import re as _re
    m = _re.search(r"ahead (\d+)", head); ahead = int(m.group(1)) if m else 0
    m = _re.search(r"behind (\d+)", head); behind = int(m.group(1)) if m else 0
    changed = [{"path": l[3:].split(" -> ")[-1].strip('"'), "code": l[:2]} for l in lines[1:] if l.strip()]
    return {"branch": branch, "ahead": ahead, "behind": behind, "changed": changed}


def git_op(m, emit, frm):
    """One Git request from the app. Answers with gitres; tests stream like a cell run."""
    op = m.get("op")
    if op == "list":
        out = []
        for root in _repo_roots():
            if not os.path.isdir(root):
                continue
            for n in sorted(os.listdir(root)):
                p = os.path.join(root, n)
                if os.path.isdir(os.path.join(p, ".git")):
                    s = _status(p)
                    _, url = _git(["remote", "get-url", "origin"], p, 30)
                    out.append(dict(s, name=n, remote=url.strip() if "fatal" not in url else "", changed=len(s["changed"])))
        return {"repos": out, "root": REPOS, "git": bool(__import__("shutil").which("git"))}
    if op == "clone":
        url = (m.get("url") or "").strip()
        if not (url.startswith("https://") or url.startswith("git@") or url.startswith("ssh://")):
            raise ValueError("Give an https:// or SSH address of the repository.")
        name = url.rstrip("/").split("/")[-1].split(":")[-1]
        name = name[:-4] if name.endswith(".git") else name
        os.makedirs(REPOS, exist_ok=True)
        if os.path.exists(os.path.join(REPOS, name)):
            raise ValueError("%s is already cloned on this machine." % name)
        code, out = _git(["clone", url, name], REPOS, 1800)
        if code:
            raise ValueError("git clone failed: " + out.strip()[-400:])
        return {"name": name}
    if op == "nxhuman" and not m.get("repo"):
        # nxHuman (npx nxhuman) writes AI rules into a scratch folder; the app adds the files to a repository
        import tempfile, shutil
        d = tempfile.mkdtemp(prefix="pn-nx-")
        try:
            out = _nxhuman(d, m.get("stack"))
            return {"files": {n: open(os.path.join(d, n), encoding="utf-8").read() for n in (".rules", ".nxlogs") if os.path.isfile(os.path.join(d, n))}, "out": out}
        finally:
            shutil.rmtree(d, ignore_errors=True)
    repo = _find_repo(m.get("repo") or "")
    if op == "nxhuman":
        return {"out": _nxhuman(repo, m.get("stack")), **_status(repo)}
    if op == "grep":
        q = (m.get("q") or "").strip()
        if not q: return {"hits": []}
        code, out = _git(["grep", "-n", "-I", "-i", "-F", "--full-name", "--untracked", "-e", q], repo, 60)
        hits = []
        for line in out.splitlines()[:400]:
            path, _, rest = line.partition(":"); n, _, text = rest.partition(":")
            if n.isdigit(): hits.append({"path": path, "line": int(n), "text": text[:300]})
        return {"hits": hits}
    if op == "run":
        threading.Thread(target=_run_file, args=(repo, m, emit, frm), daemon=True).start()
        return {"started": True}
    if op == "info":
        s = _status(repo)
        _, files = _git(["ls-files", "-z", "--cached", "--others", "--exclude-standard"], repo, 60)
        _, last = _git(["log", "-1", "--format=%s"], repo, 30)
        return dict(s, files=sorted(set(f for f in files.split("\0") if f)), last=last.strip())
    if op == "read":
        p = _inside(repo, m["path"])
        if os.path.getsize(p) > 2000000:
            raise ValueError("This file is too large to edit here.")
        with open(p, "rb") as f:
            b = f.read()
        if b"\0" in b[:8000]:
            raise ValueError("This looks like a binary file, so it cannot be edited here.")
        return {"text": b.decode("utf-8", "replace")}
    if op == "write":
        p = _inside(repo, m["path"])
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w", encoding="utf-8", newline="") as f:
            f.write(m.get("content") or "")
        return {"ok": True}
    if op == "delete":
        p = _inside(repo, m["path"])
        if os.path.isfile(p):
            os.remove(p)
        return {"ok": True}
    if op == "pull":
        code, out = _git(["pull", "--ff-only"], repo, 600)
        if code:
            raise ValueError("Pull did not finish: " + out.strip()[-500:] + "\nCommit or push your changes first, or merge on this machine.")
        return {"out": out.strip()[-800:], **_status(repo)}
    if op == "commit":
        _git(["add", "-A"], repo, 120)
        code, out = _git(["commit", "-m", m.get("message") or "Update from pocnote"], repo, 120)
        if code and "nothing to commit" not in out:
            raise ValueError("Commit failed: " + out.strip()[-400:])
        if m.get("push", True):
            code, out2 = _git(["push", "-u", "origin", "HEAD"], repo, 600)
            if code:
                raise ValueError("Committed here, but push failed: " + out2.strip()[-400:] + "\nCheck this machine's git sign-in, or pull first.")
        return {"ok": True, **_status(repo)}
    if op == "branches":
        _, out = _git(["branch", "-a", "--format=%(refname:short)"], repo, 60)
        return {"branches": [b for b in out.split() if b and not b.endswith("/HEAD")]}
    if op == "checkout":
        b = m.get("branch") or ""
        if not b or b.startswith("-"):
            raise ValueError("Give a branch name.")
        code, out = _git(["checkout", b.split("origin/")[-1]] if not m.get("new") else ["checkout", "-b", b], repo, 120)
        if code:
            raise ValueError("Could not switch branch: " + out.strip()[-400:])
        return _status(repo)
    if op == "merge":
        b = m.get("branch") or ""
        if not b or b.startswith("-"):
            raise ValueError("Give a branch name.")
        code, out = _git(["merge", "--no-edit", b], repo, 300)
        if code:
            _, clash = _git(["diff", "--name-only", "--diff-filter=U"], repo, 60)
            _git(["merge", "--abort"], repo, 60)
            files = [f for f in clash.split("\n") if f]
            raise ValueError(("Merging %s clashes in: %s. Nothing was changed." % (b, ", ".join(files))) if files else ("Merge failed: " + out.strip()[-400:]))
        return {"out": out.strip()[-600:], **_status(repo)}
    if op == "log":
        _, out = _git(["log", "-n", "20", "--format=%h\t%an\t%ar\t%s"], repo, 60)
        return {"log": [dict(zip(("sha", "who", "when", "msg"), l.split("\t", 3))) for l in out.splitlines() if l]}
    if op == "test":
        threading.Thread(target=_run_tests, args=(repo, m, emit, frm), daemon=True).start()
        return {"started": True}
    raise ValueError("Unknown Git request.")


EXT_LANG = {"py": "python", "sh": "bash", "js": "node", "mjs": "node", "ts": "ts", "rb": "ruby", "pl": "perl", "php": "php", "r": "r", "jl": "julia", "lua": "lua",
            "go": "go", "java": "java", "c": "c", "cpp": "cpp", "cc": "cpp", "cxx": "cpp", "rs": "rust", "ps1": "powershell", "bat": "cmd", "cmd": "cmd"}


def _nxhuman(folder, stack=None):
    import shutil
    npx = shutil.which("npx") or shutil.which("npx.cmd")
    if not npx:
        raise ValueError("nxHuman needs Node.js (npx) on this machine. Install Node.js 18 or newer, then try again.")
    extra = ["--stack", stack] if stack in ("python", "nextjs") else []  # older nxHuman versions ignore it
    r = subprocess.run([npx, "-y", "nxhuman", *extra], cwd=folder, stdin=subprocess.DEVNULL, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=300)
    if r.returncode != 0 or not os.path.isfile(os.path.join(folder, ".rules")):
        raise ValueError("nxHuman did not finish: " + ((r.stdout or "") + (r.stderr or "")).strip()[-400:])
    return (r.stdout or "").strip()[-600:]


def _run_file(repo, m, emit, frm):
    """Run one file of a repository with this machine's tools, in the file's own folder, and stream the output."""
    import shutil, tempfile
    rid = m.get("id") + ":r"
    say = lambda kind, text: emit({"t": "out", "id": rid, "kind": kind, "name": "stdout", "text": text, "to": frm})
    try:
        path = _inside(repo, m.get("path") or "")
        ext = path.rsplit(".", 1)[-1].lower() if "." in os.path.basename(path) else ""
        lang = EXT_LANG.get(ext)
        args = [str(a) for a in (m.get("args") or [])][:50]
        if not lang:
            raise ValueError("pocnote does not know how to run .%s files." % ext)
        d = tempfile.mkdtemp(prefix="pn-run-"); x = os.path.join(d, "prog.exe" if os.name == "nt" else "prog")
        steps = [[sys.executable, "-u", "{f}"]] if lang == "python" else LANGS[lang][1]
        if lang == "java":
            steps = [["java", "{f}"]]
        for i, step in enumerate(steps):
            cmd = [a.replace("{f}", path).replace("{x}", x) for a in step]
            if i == len(steps) - 1:
                cmd += args
            if cmd[0] != x and not shutil.which(cmd[0]):
                raise ValueError("%s is not installed on this machine." % cmd[0])
            if i == 0:
                say("stream", "$ " + " ".join([os.path.basename(cmd[0])] + [os.path.relpath(c, repo) if c == path else c for c in cmd[1:]]) + "\n")
            p = subprocess.Popen(cmd, cwd=os.path.dirname(path), stdout=subprocess.PIPE, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL, text=True, encoding="utf-8", errors="replace")
            buf, t0 = "", time.time()
            for line in p.stdout:
                buf += line.replace(d + os.sep, "")
                if len(buf) > 2000 or time.time() - t0 > 0.3:
                    say("stream", buf); buf, t0 = "", time.time()
            if buf:
                say("stream", buf)
            code = p.wait()
            if code != 0:
                say("error", ("The compiler" if i < len(steps) - 1 else "The program") + " stopped with exit code %d." % code)
                emit({"t": "done", "id": rid, "ok": False, "code": code, "to": frm}); shutil.rmtree(d, ignore_errors=True); return
        shutil.rmtree(d, ignore_errors=True)
        emit({"t": "done", "id": rid, "ok": True, "code": 0, "to": frm})
    except Exception as e:
        say("error", str(e))
        emit({"t": "done", "id": rid, "ok": False, "to": frm})


def _run_tests(repo, m, emit, frm):
    import shutil
    rid = m.get("id") + ":t"
    kind = m.get("runner") or ""
    if not kind:
        if os.path.exists(os.path.join(repo, "package.json")) and not any(os.path.exists(os.path.join(repo, f)) for f in ("pytest.ini", "conftest.py")):
            kind = "npm"
        else:
            import importlib.util as _iu
            kind = "pytest" if _iu.find_spec("pytest") else "unittest"
    if kind == "npm":
        npm = shutil.which("npm") or shutil.which("npm.cmd")
        cmd = [npm, "test", "--silent"] if npm else None
    elif kind == "unittest":
        cmd = [sys.executable, "-m", "unittest", "discover", "-v"]
    else:
        cmd = [sys.executable, "-m", "pytest", "-q", "--color=no"]
    if not cmd:
        emit({"t": "out", "id": rid, "kind": "error", "text": "npm is not installed on this machine.", "to": frm})
        emit({"t": "done", "id": rid, "ok": False, "to": frm})
        return
    emit({"t": "out", "id": rid, "kind": "stream", "name": "stdout", "text": "$ " + " ".join(os.path.basename(c) if i == 0 else c for i, c in enumerate(cmd)) + "\n", "to": frm})
    try:
        p = subprocess.Popen(cmd, cwd=repo, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace")
        buf, t0 = "", time.time()
        for line in p.stdout:
            buf += line
            if len(buf) > 2000 or time.time() - t0 > 0.3:
                emit({"t": "out", "id": rid, "kind": "stream", "name": "stdout", "text": buf, "to": frm}); buf, t0 = "", time.time()
        if buf:
            emit({"t": "out", "id": rid, "kind": "stream", "name": "stdout", "text": buf, "to": frm})
        code = p.wait()
        if kind == "pytest" and code == 1 and "No module named pytest" in buf:
            emit({"t": "out", "id": rid, "kind": "error", "text": "pytest is not installed on this machine (pip install pytest).", "to": frm})
        emit({"t": "done", "id": rid, "ok": code == 0, "code": code, "to": frm})
    except Exception as e:
        emit({"t": "out", "id": rid, "kind": "error", "text": str(e), "to": frm})
        emit({"t": "done", "id": rid, "ok": False, "to": frm})


# ---------- optional: your own AI model (POCNOTE_LLM, POCNOTE_LLM_MODEL, POCNOTE_LLM_KEY) ----------
def ask_llm(body):
    base = os.environ.get("POCNOTE_LLM", "").rstrip("/")
    if not base:
        return {"error": "No AI model is set on this computer. Start it with POCNOTE_LLM=http://127.0.0.1:8000/v1"}
    if os.environ.get("POCNOTE_LLM_MODEL"):
        body["model"] = os.environ["POCNOTE_LLM_MODEL"]
    headers = {"Content-Type": "application/json"}
    if os.environ.get("POCNOTE_LLM_KEY"):
        headers["Authorization"] = "Bearer " + os.environ["POCNOTE_LLM_KEY"]
    req = urllib.request.Request(base + "/chat/completions", data=json.dumps(body).encode(), headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return {"json": json.loads(r.read())}
    except Exception as e:
        return {"error": "Your AI model did not answer: %s" % e}


def main():
    new = "--new" in sys.argv
    pairing = load_pairing(new)
    code = pairing["code"]
    nice = code[:5] + "-" + code[5:]
    url = "%s/link?role=agent&code=%s&key=%s&aid=%s" % (RELAY, code, urllib.parse.quote(pairing["key"]), pairing["aid"])
    name = os.environ.get("POCNOTE_NAME") or socket.gethostname()
    info = {"t": "hello", "host": name, "os": platform.system() + " " + platform.release(),
            "python": platform.python_version(), "dir": WORKDIR, "llm": bool(os.environ.get("POCNOTE_LLM")), "version": VERSION}
    info.update(machine_info())
    info["git"] = bool(__import__("shutil").which("git"))
    slots = int(os.environ.get("POCNOTE_SLOTS") or info["cpus"])
    info["slots"] = slots
    pool = Pool(slots)
    gpu = ", ".join(g["name"] for g in info["gpus"]) or "no GPU found"

    say("")
    say("  pocnote is running on this machine (%s, %d CPUs, %s)." % (name, info["cpus"], gpu))
    say("")
    if pairing.get("joined"):
        say("  Joined your pocnote workspace. It shows up in the app under Where code runs.")
        say("  Next time, just run the same command again.")
    else:
        say("  Pairing code:  " + nice)
        say("")
        say("  In pocnote, open Where code runs and type the code,")
        say("  or open this link on your phone:  %s/app#pc=%s" % (APP, code))
    say("")
    say("  Your code runs in " + WORKDIR)
    say("  Keep this window open. Press Ctrl+C to stop.")
    say("")

    ws_box = {"ws": None}
    owners = {}  # run or completion id -> the device that asked

    def emit(m):
        if m.get("t") == "map" and "to" not in m:  # a cell here asked for the cluster: ask the app that ran it
            frm = owners.get(kernel.busy)
            if frm:
                m = dict(m, to=frm)
        rid = m.get("id")
        if rid in owners and "to" not in m:
            m = dict(m, to=owners[rid])
            if m.get("t") in ("done", "complete", "put", "take"):
                owners.pop(rid, None)
        ws = ws_box["ws"]
        if ws:
            try:
                ws.send(json.dumps(m))
            except Exception:
                pass

    kernel = Kernel(emit)
    delay = 1
    while True:
        try:
            ws = WS(url)
            ws.sock.settimeout(None)
            ws_box["ws"] = ws
            delay = 1
            say("  Connected to the pocnote relay.")
            emit(info)

            def keepalive(w=ws):
                while ws_box["ws"] is w:
                    time.sleep(25)
                    try:
                        w.send("ping")
                    except Exception:
                        return
            threading.Thread(target=keepalive, daemon=True).start()
            while True:
                text = ws.recv()
                if text is None:
                    break
                if text == "pong":
                    continue
                try:
                    m = json.loads(text)
                except Exception:
                    continue
                t, frm = m.get("t"), m.get("from")
                if t == "app":
                    if m.get("on"):
                        say("  A device connected (%s)." % (m.get("ua") or "pocnote")[:60])
                        emit(dict(info, to=frm))
                elif t == "hello":
                    emit(dict(info, to=frm))
                elif t == "run":
                    owners[m["id"]] = frm
                    kernel.submit({"t": "run", "id": m["id"], "code": m.get("code", ""), "debug": m.get("debug")})
                elif t == "complete":
                    owners[m["id"]] = frm
                    kernel.submit({"t": "complete", "id": m["id"], "tok": m.get("tok", "")})
                elif t == "task":  # one part of a pocnote.map, for this machine's worker pool
                    def done(r, m=m, frm=frm):
                        emit({"t": "taskdone", "id": m.get("id"), "ok": bool(r.get("ok")), "res": r.get("res"), "err": r.get("err"), "lost": r.get("lost"), "to": frm})
                    pool.submit({"id": m.get("id"), "fn": m.get("fn"), "defs": m.get("defs"), "items": m.get("items")}, done)
                elif t in ("mapres", "dbg"):
                    kernel.reply(m)
                elif t == "git":
                    def answer_git(m=m, frm=frm):
                        try:
                            emit({"t": "gitres", "id": m.get("id"), "ok": True, "data": git_op(m, emit, frm), "to": frm})
                        except Exception as e:
                            emit({"t": "gitres", "id": m.get("id"), "ok": False, "error": str(e), "to": frm})
                    threading.Thread(target=answer_git, daemon=True).start()
                elif t in ("put", "take"):
                    owners[m["id"]] = frm
                    kernel.submit({k: m.get(k) for k in ("t", "id", "vals", "defs", "names", "limit")})
                elif t == "interrupt":
                    kernel.interrupt()
                elif t == "restart":
                    kernel.restart()
                    emit({"t": "restarted"})
                elif t == "llm":
                    def answer(m=m, frm=frm):
                        emit(dict(ask_llm(m.get("body") or {}), t="llm", id=m.get("id"), to=frm))
                    threading.Thread(target=answer, daemon=True).start()
        except KeyboardInterrupt:
            raise
        except ConnectionError as e:
            msg = str(e)
            if "409" in msg:
                say("  This pairing code belongs to another computer. Run again with --new.")
                return
            say("  Lost the link (%s). Trying again in %d s…" % (msg[:80], delay))
        except Exception as e:
            say("  Lost the link (%s). Trying again in %d s…" % (str(e)[:80], delay))
        ws_box["ws"] = None
        time.sleep(delay + random.random())
        delay = min(delay * 2, 30)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        say("\n  pocnote stopped.")
