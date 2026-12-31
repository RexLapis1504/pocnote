"""Stands in for wandbox.org on 8105: list.json and compile.json, using this computer's gcc, g++, javac and node."""
import json, os, subprocess, tempfile, http.server
LIST = [{"name": "gcc-13.2.0", "language": "C++", "version": "13.2.0"}, {"name": "gcc-13.2.0-c", "language": "C", "version": "13.2.0"},
        {"name": "openjdk-jdk-22+36", "language": "Java", "version": "22"}, {"name": "go-1.27.4", "language": "Go", "version": "1.27.4"}]
def run(cmd, cwd, stdin=""):
    try:
        r = subprocess.run(cmd, cwd=cwd, input=stdin, capture_output=True, text=True, timeout=60)
        return r.returncode, r.stdout, r.stderr, ""
    except subprocess.TimeoutExpired as e:
        return 137, e.stdout or "", e.stderr or "", "Killed"
def compile_and_run(compiler, code, stdin):
    d = tempfile.mkdtemp(prefix="fwb-")
    if compiler.startswith("gcc"):
        c = compiler.endswith("-c"); src = os.path.join(d, "prog.c" if c else "prog.cc"); open(src, "w").write(code)
        rc, o, e, _ = run(["gcc" if c else "g++", "-O2", src, "-o", "prog"] + ([] if c else ["-std=c++17"]) + (["-lm"] if c else []), d)
        if rc: return {"status": str(rc), "signal": "", "compiler_error": e, "program_output": "", "program_error": ""}
        rc, o, e, sig = run([os.path.join(d, "prog")], d, stdin)
    elif compiler.startswith("openjdk"):
        open(os.path.join(d, "prog.java"), "w").write(code)
        rc, o, e, _ = run(["javac", "-nowarn", "-d", d, "prog.java"], d)
        if rc: return {"status": str(rc), "signal": "", "compiler_error": e, "program_output": "", "program_error": ""}
        rc, o, e, sig = run(["java", "-cp", d, "Main"], d, stdin)
    elif compiler.startswith("go"):
        open(os.path.join(d, "prog.go"), "w").write(code); rc, o, e, sig = run(["go", "run", "prog.go"], d, stdin)
    else:
        return {"status": "1", "compiler_error": "unknown compiler"}
    return {"status": str(rc), "signal": sig, "compiler_error": "", "program_output": o, "program_error": e}
class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def send(self, obj):
        b = json.dumps(obj).encode(); self.send_response(200); self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*"); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_OPTIONS(self):
        self.send_response(204); self.send_header("Access-Control-Allow-Origin", "*"); self.send_header("Access-Control-Allow-Headers", "Content-Type"); self.end_headers()
    def do_GET(self):
        if self.path.startswith("/api/list.json"): return self.send(LIST)
        self.send_response(404); self.end_headers()
    def do_POST(self):
        m = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))))
        self.send(compile_and_run(m.get("compiler", ""), m.get("code", ""), m.get("stdin", "")))
http.server.ThreadingHTTPServer(("127.0.0.1", 8105), H).serve_forever()
