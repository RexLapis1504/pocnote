"""End-to-end: pocnote.py agent <-> relay (wrangler dev) <-> an app client. Run with the relay on :8787."""
import asyncio, json, os, subprocess, sys, tempfile, time
import websockets

RELAY = os.environ.get("RELAY", "ws://127.0.0.1:8787")
ORIGIN = "http://127.0.0.1:8090"
HERE = os.path.dirname(os.path.abspath(__file__))
AGENT = os.path.join(HERE, "..", "web", "pocnote.py")
fails = []

def check(name, ok, detail=""):
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else "  " + str(detail)[:300]))
    if not ok: fails.append(name)

def start_agent(home, *args):
    env = dict(os.environ, HOME=home, USERPROFILE=home, POCNOTE_RELAY=RELAY, POCNOTE_DIR=os.path.join(home, "pocnote"))
    p = subprocess.Popen([sys.executable, AGENT, *args], env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    code = None; t0 = time.time(); lines = []
    while time.time() - t0 < 20:
        line = p.stdout.readline(); lines.append(line)
        if "Pairing code:" in line: code = line.split(":", 1)[1].strip().replace("-", "")
        if "Connected to the pocnote relay" in line: break
    return p, code, lines

async def app(code, origin=ORIGIN):
    return await websockets.connect(f"{RELAY}/link?role=app&code={code}", origin=origin, max_size=None)

async def until(ws, pred, timeout=20):
    msgs = []; end = time.time() + timeout
    while time.time() < end:
        try: raw = await asyncio.wait_for(ws.recv(), max(0.1, end - time.time()))
        except asyncio.TimeoutError: break
        m = json.loads(raw); msgs.append(m)
        if pred(m): return msgs
    return msgs

async def run(ws, rid, code, timeout=30):
    await ws.send(json.dumps({"t": "run", "id": rid, "code": code}))
    msgs = await until(ws, lambda m: m.get("t") == "done" and m.get("id") == rid, timeout)
    return [m for m in msgs if m.get("id") == rid]

async def main():
    home = tempfile.mkdtemp()
    p, code, lines = start_agent(home)
    check("agent prints a pairing code and connects", code and len(code) == 10, lines)
    try:
        ws = await app(code)
        msgs = await until(ws, lambda m: m.get("t") == "hello")
        hello = [m for m in msgs if m.get("t") == "hello"]
        check("app gets welcome and the computer's hello", any(m.get("t") == "welcome" and m.get("agent") for m in msgs) and hello and hello[0].get("python"), msgs)
        out = await run(ws, "r1", "x = 21\nprint('hi')\nx * 2")
        check("print and last expression", any(m.get("kind") == "stream" and m.get("text") == "hi\n" for m in out) and any(m.get("kind") == "result" and m.get("text") == "42" for m in out) and out[-1].get("ok") is True, out)
        out = await run(ws, "r2", "x + 1")
        check("variables carry between runs", any(m.get("kind") == "result" and m.get("text") == "22" for m in out), out)
        out = await run(ws, "r3", "1/0")
        check("errors come back with a traceback", any(m.get("kind") == "error" and "ZeroDivisionError" in m.get("text", "") and "pikko" not in m.get("text", "") for m in out) and out[-1].get("ok") is False, out)
        out = await run(ws, "r4", "import matplotlib.pyplot as plt\nplt.plot([1,2,3])\nplt.show()")
        check("charts come back as pictures", any(m.get("kind") == "image" and len(m.get("png", "")) > 1000 for m in out), [m.get("kind") for m in out])
        out = await run(ws, "r5", "import os\nprint(os.getcwd())")
        check("code runs in ~/pocnote", any(m.get("text", "").strip().endswith("pocnote") for m in out), out)
        await ws.send(json.dumps({"t": "run", "id": "r6", "code": "import time\nfor i in range(100): time.sleep(0.1)"}))
        await asyncio.sleep(1.0); await ws.send(json.dumps({"t": "interrupt"}))
        out = [m for m in await until(ws, lambda m: m.get("t") == "done" and m.get("id") == "r6", 10) if m.get("id") == "r6"]
        check("Stop interrupts a long run", out and out[-1].get("ok") is False and any("Stopped" in m.get("text", "") for m in out), out)
        out = await run(ws, "r7", "x")
        check("variables survive a Stop", any(m.get("text") == "21" for m in out), out)
        await ws.send(json.dumps({"t": "complete", "id": "c1", "tok": "pri"}))
        msgs = await until(ws, lambda m: m.get("t") == "complete")
        check("completions from the live Python", any(i["name"] == "print" for m in msgs if m.get("t") == "complete" for i in m["items"]), msgs)
        await ws.send(json.dumps({"t": "restart"})); await until(ws, lambda m: m.get("t") == "restarted")
        out = await run(ws, "r8", "x")
        check("restart clears variables", any("NameError" in m.get("text", "") for m in out), out)
        out = await run(ws, "r9", "import os\nos._exit(3)")
        check("a crash ends that run", out and out[-1].get("ok") is False, out)
        out = await run(ws, "r10", "print('back')")
        check("Python comes back after a crash", any(m.get("text") == "back\n" for m in out), out)
        # a second device on the same code also works, and sees only its own replies
        ws2 = await app(code); await until(ws2, lambda m: m.get("t") == "hello")
        out2 = await run(ws2, "s1", "print('two')")
        check("a second device works on the same code", any(m.get("text") == "two\n" for m in out2), out2)
        stray = await until(ws, lambda m: False, 1.5)
        check("replies go only to the device that asked", not any(m.get("id") == "s1" for m in stray), stray)
        await ws2.close()
        # another computer cannot take over the code
        p2, _, _ = None, None, None
        try:
            bad = await websockets.connect(f"{RELAY}/link?role=agent&code={code}&key=wrong-key-wrong-key-123")
            check("another computer cannot use the code", False, "accepted")
            await bad.close()
        except Exception as e:
            check("another computer cannot use the code", "409" in str(e), e)
        # a page on another site cannot join
        try:
            evil = await app(code, origin="https://evil.example")
            check("other sites cannot join a room", False, "accepted"); await evil.close()
        except Exception as e:
            check("other sites cannot join a room", "403" in str(e), e)
        # the computer going away is reported
        p.terminate(); p.wait(5)
        msgs = await until(ws, lambda m: m.get("t") == "agent" and m.get("on") is False, 10)
        check("the app hears when the computer goes offline", any(m.get("t") == "agent" and m.get("on") is False for m in msgs), msgs)
        await ws.send(json.dumps({"t": "run", "id": "z", "code": "1"}))
        msgs = await until(ws, lambda m: m.get("t") == "error", 5)
        check("runs while offline get a clear message", any("offline" in m.get("text", "") for m in msgs), msgs)
        # the same computer gets the same code next time
        p, code2, _ = start_agent(home)
        check("the pairing code is kept between starts", code2 == code, (code, code2))
        msgs = await until(ws, lambda m: m.get("t") == "agent" and m.get("on"), 10)
        check("the app hears when the computer is back", any(m.get("t") == "agent" and m.get("on") for m in msgs), msgs)
        await ws.close()
    finally:
        p.terminate()
    print(f"\n{len(fails)} failed" if fails else "\nall passed")
    sys.exit(1 if fails else 0)

asyncio.run(main())
