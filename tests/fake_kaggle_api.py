#!/usr/bin/env python3
"""Stand-in for Kaggle's API (api.kaggle.com/v1/...), for tests. Implements the four calls pocnote
uses, in the official SDK's request and response shapes. SaveKernel runs the script with this
Python in the background and keeps a Kaggle-style JSON log. Usage: python3 fake_kaggle_api.py PORT"""
import json, subprocess, sys, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

TOKEN, USER = "KGAT_testtoken123", "pikkouser"
jobs = {}  # slug -> {"status", "log"}
calls = []


def run(slug, text):
    jobs[slug] = {"status": "QUEUED", "log": jobs.get(slug, {}).get("log", "[]")}  # an old log stays until the run ends
    time.sleep(1.5)
    jobs[slug]["status"] = "RUNNING"
    p = subprocess.run([sys.executable, "-c", text], capture_output=True, text=True, timeout=120)
    rows = [{"stream_name": "stdout", "time": 0.1, "data": p.stdout}]
    if p.stderr:
        rows.append({"stream_name": "stderr", "time": 0.2, "data": p.stderr})
    jobs[slug] = {"status": "COMPLETE" if p.returncode == 0 else "ERROR", "log": json.dumps(rows)}


class H(BaseHTTPRequestHandler):
    def send(self, code, obj):
        b = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def do_GET(self):
        self.send(200, calls) if self.path == "/calls" else self.send(404, {})

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
        call = self.path.replace("/v1/", "", 1)
        calls.append({"call": call, "auth": self.headers.get("Authorization", "")[:12]})
        if self.headers.get("Authorization") != "Bearer " + TOKEN:  # what api.kaggle.com answers a bad token
            if call.endswith("IntrospectToken"):
                return self.send(404, {"error": {"code": 404, "message": "Not found", "status": "NOT_FOUND"}})
            return self.send(403, {"error": {"code": 403, "message": "Permission 'users.get' was denied", "status": "PERMISSION_DENIED"}})
        if call == "security.OAuthService/IntrospectToken":
            return self.send(200, {"active": body.get("token") == TOKEN, "username": USER})
        if call == "kernels.KernelsApiService/SaveKernel":
            slug = body["slug"]
            if not slug.startswith(USER + "/") or body.get("kernelType") != "script" or not body.get("isPrivate"):
                return self.send(400, {"code": 400, "message": "bad request: " + json.dumps(body)[:200]})
            threading.Thread(target=run, args=(slug.split("/")[1], body["text"]), daemon=True).start()
            return self.send(200, {"ref": "/code/" + slug, "url": "/code/" + slug, "versionNumber": 1})
        if call == "kernels.KernelsApiService/GetKernelSessionStatus":
            j = jobs.get(body.get("kernelSlug"))
            return self.send(200, {"status": j["status"] if j else "NEW_SCRIPT"})
        if call == "kernels.KernelsApiService/ListKernelSessionOutput":
            j = jobs.get(body.get("kernelSlug"))
            return self.send(200, {"files": [], "log": j["log"] if j else "[]"})
        self.send(404, {"code": 404, "message": "unknown call"})

    def log_message(self, *a):
        pass


ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1])), H).serve_forever()
