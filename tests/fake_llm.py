"""Minimal OpenAI-compatible chat server for tests.
Through the companion it checks the companion added the key; called straight from a browser
(an "AI service") it answers CORS like hosted services do.
Replies: code for code requests, a short Markdown note for "explain" requests, OK for the test ping."""
import json
import sys
from http.server import BaseHTTPRequestHandler, HTTPServer


class H(BaseHTTPRequestHandler):
    def cors(self):
        if self.headers.get("Origin"):
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type")
            self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")

    def do_OPTIONS(self):
        self.send_response(204)
        self.cors()
        self.end_headers()

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        good = self.headers.get("Authorization") == "Bearer test-key" and self.headers.get("X-Pair") is None
        text = " ".join(m.get("content", "") for m in body.get("messages", []))
        if not (good and self.path == "/v1/chat/completions"):
            reply = "bad"
        elif "single word OK" in text:
            reply = "OK"
        elif "Explain notebook code" in text:
            reply = "This cell **adds up the marks** and prints the average."
        elif "corrected cell" in text:
            reply = "```python\nprint('fixed')\n```"
        elif "Task:" in text:
            reply = "```python\nimport math\nprint(math.sqrt(16))\n```"
        else:
            reply = "print('key ok')"
        out = json.dumps({"model": body.get("model"), "choices": [{"message": {"role": "assistant", "content": reply}}]}).encode()
        self.send_response(200)
        self.cors()
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(out)))
        self.end_headers()
        self.wfile.write(out)

    def log_message(self, *a):
        pass


HTTPServer(("127.0.0.1", int(sys.argv[1])), H).serve_forever()
