"""Stand-ins for Google's sign-in token endpoint and the Colab API (MCP over HTTP), for tests.
Sessions really run Python, each in its own namespace, so state, errors and charts behave
like a Colab kernel. Answers use the event-stream format, like the real endpoint can.
Usage: python3 fake_cloud.py PORT"""
import contextlib
import io
import json
import sys
import traceback
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

TOKEN = "fake-access-token"
sessions = {}
runtimes = {}
calls = []


def run(code, ns):
    out, err = io.StringIO(), io.StringIO()
    result, error = "", None
    try:
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            import ast
            tree = ast.parse(code)
            last = tree.body[-1] if tree.body and isinstance(tree.body[-1], ast.Expr) else None
            if last is not None:
                tree.body.pop()
            exec(compile(tree, "<cell>", "exec"), ns)
            if last is not None:
                v = eval(compile(ast.Expression(last.value), "<cell>", "eval"), ns)
                if v is not None:
                    result = repr(v)
    except Exception as e:
        error = {"name": type(e).__name__, "value": str(e), "traceback": traceback.format_exc().splitlines()}
    return out.getvalue(), err.getvalue(), result, error


class H(BaseHTTPRequestHandler):
    def send(self, code, obj, sse=False):
        body = ("event: message\ndata: " + json.dumps(obj) + "\n\n").encode() if sse else json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "text/event-stream" if sse else "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        raw = self.rfile.read(int(self.headers.get("Content-Length", 0)))
        if self.path == "/token":
            form = dict(p.split("=", 1) for p in raw.decode().split("&"))
            if form.get("refresh_token") != "fake-refresh":
                return self.send(400, {"error": "invalid_grant", "error_description": "Token has been expired or revoked."})
            return self.send(200, {"access_token": TOKEN, "expires_in": 3600})
        if self.path != "/mcp":
            return self.send(404, {})
        if self.headers.get("Authorization") != "Bearer " + TOKEN:
            return self.send(401, {"error": {"code": 401, "message": "UNAUTHENTICATED"}})
        msg = json.loads(raw)
        name, args = msg["params"]["name"], msg["params"].get("arguments", {})
        calls.append(name)

        def ok(sc):
            return self.send(200, {"jsonrpc": "2.0", "id": msg["id"], "result": {"content": [{"type": "text", "text": json.dumps(sc)}], "structuredContent": sc, "isError": False}}, sse=True)

        def fail(text):
            return self.send(200, {"jsonrpc": "2.0", "id": msg["id"], "result": {"content": [{"type": "text", "text": text}], "isError": True}}, sse=True)

        if name == "get_subscription":
            return ok({"name": "subscription", "tier": "FREE"})
        if name == "list_runtimes":
            return ok({"runtimes": [{"name": n, "runtimeSpec": s} for n, s in runtimes.items()]})
        if name == "create_runtime":
            spec = args["runtime"]["runtimeSpec"]
            if spec["accelerator"] not in ("NONE", "T4"):
                return fail("FAILED_PRECONDITION: no capacity")
            n = f"runtimes/rt{len(runtimes) + 1}"
            runtimes[n] = spec
            return ok({"name": n, "runtimeSpec": spec})
        if name == "execute_code":
            s = args.get("session")
            if not s or s.split("/sessions/")[0] not in runtimes:
                return fail("NOT_FOUND: runtime not found")
            ns = sessions.setdefault(s, {"__name__": "__main__"})
            o, e, r, err = run(args["code"], ns)
            sc = {"stdout": o, "stderr": e, "result": r, "session": s, "executionId": args.get("executionId", ""), "outputTruncated": False}
            if err:
                sc["executionError"] = err
            return ok(sc)
        if name == "delete_session":
            sessions.pop(args["name"], None)
            return ok({})
        if name == "delete_runtime":
            runtimes.pop(args["name"], None)
            for k in [k for k in sessions if k.startswith(args["name"] + "/")]:
                sessions.pop(k)
            return ok({})
        return fail("UNIMPLEMENTED")

    def do_GET(self):
        if self.path == "/calls":
            return self.send(200, calls)
        self.send(404, {})

    def log_message(self, *a):
        pass


ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1])), H).serve_forever()
