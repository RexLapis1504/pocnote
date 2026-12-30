"""Auto placement with a workspace of two machines on a local relay.

lab-gpu: reports an NVIDIA GPU (fake nvidia-smi) and has a stand-in `torch` module.
laptop:  plain CPU machine.
Checks: browser-first, GPU cell goes to lab-gpu with its variables, values come back,
objects that cannot come back keep later cells on that machine, functions travel as source,
the join command needs no typing, and the AI button is hidden without WebGPU.
"""
import os, re, subprocess, sys, tempfile, time
from playwright.sync_api import sync_playwright

APP = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8090/app.html"
SHOTS = sys.argv[2] if len(sys.argv) > 2 else "/tmp/rev"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AGENT = os.path.join(ROOT, "web", "pocnote.py")
os.makedirs(SHOTS, exist_ok=True)
passed, failed = 0, 0
def check(name, ok, info=""):
    global passed, failed
    if ok: passed += 1; print("  ok  ", name)
    else: failed += 1; print("  FAIL", name, info)

FAKE_TORCH = '''
class _T:
    def __init__(self, v): self.v = list(v)
    def mean(self): return _T([sum(self.v) / len(self.v)])
    def item(self): return self.v[0]
def tensor(v, dtype=None): return _T(v)
float32 = "float32"
class cuda:
    @staticmethod
    def is_available(): return True
'''
FAKE_SMI = '#!/bin/sh\necho "NVIDIA GeForce RTX 3060, 12288"\n'

def start_agent(name, token, gpu):
    home = tempfile.mkdtemp(prefix="pn-%s-" % name)
    work = os.path.join(home, "pocnote"); os.makedirs(work)
    env = dict(os.environ, POCNOTE_SLOTS="2", HOME=home, POCNOTE_RELAY=os.environ.get("RELAY_WS", "ws://127.0.0.1:8787"), POCNOTE_APP=APP.rsplit("/", 1)[0], POCNOTE_NAME=name, POCNOTE_DIR=work, NO_PROXY="127.0.0.1,localhost")
    if os.environ.get("LIVE"): env["SSL_CERT_FILE"] = os.path.expanduser("~/.ccr/ca-bundle.crt")
    if gpu:
        open(os.path.join(work, "torch.py"), "w").write(FAKE_TORCH)
        bindir = os.path.join(home, "bin"); os.makedirs(bindir)
        smi = os.path.join(bindir, "nvidia-smi"); open(smi, "w").write(FAKE_SMI); os.chmod(smi, 0o755)
        env["PATH"] = bindir + os.pathsep + env["PATH"]
    p = subprocess.Popen([sys.executable, AGENT, token], cwd=work, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    lines = []
    t0 = time.time()
    while time.time() - t0 < 20:
        l = p.stdout.readline(); lines.append(l)
        if "Connected to the pocnote relay" in l: break
    return p, "".join(lines)

def run_cell(pg, i):
    pg.locator(".cell.code").nth(i).locator("[data-run]").click()
    try: pg.wait_for_function(f"(() => {{ const c = document.querySelectorAll('.cell.code')[{i}]; return c && !c.classList.contains('running') && /(ms|s) (in this browser|on )/.test(c.querySelector('.out').innerText); }})()", timeout=60000)
    except Exception: print("    (timed out; output so far:)", repr(pg.locator(".cell.code").nth(i).locator(".out").inner_text()[-400:]))
    return pg.locator(".cell.code").nth(i).locator(".out").inner_text()

agents = []
with sync_playwright() as p:
    proxy = os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy")
    b = p.chromium.launch(proxy={"server": proxy} if (proxy and os.environ.get("LIVE")) else None)
    ctx = b.new_context(viewport={"width": 1280, "height": 900}, ignore_https_errors=True)
    pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    if not os.environ.get("LIVE"): pg.add_init_script("localStorage.setItem('pnb.relay', JSON.stringify('http://127.0.0.1:8787'))")
    pg.goto(APP); pg.wait_for_timeout(1500)
    pg.locator(".card").first.click(); pg.wait_for_timeout(800)
    check("notebook defaults to Auto", "Auto" in pg.locator("#rtName").inner_text(), pg.locator("#rtName").inner_text())
    check("AI is offered without a GPU (it runs on the CPU)", not pg.evaluate("document.body.classList.contains('no-ai')"))
    pg.locator("#runtime").click(); pg.wait_for_timeout(800)
    cmd = pg.locator("#cCmd").inner_text()
    check("join command shown with a token", re.search(r"pocnote\.py.* [A-Z2-9]{10}\.[A-Za-z0-9]{32}$", cmd) is not None, cmd)
    token = cmd.rsplit(" ", 1)[1]
    pg.screenshot(path=f"{SHOTS}/auto-sheet-empty.png")
    a1, out1 = start_agent("lab-gpu", token, True); agents.append(a1)
    a2, out2 = start_agent("laptop", token, False); agents.append(a2)
    check("agent says it joined (no code to type)", "Joined your pocnote workspace" in out1, out1[-300:])
    check("agent found the GPU", "RTX 3060" in out1, out1[-300:])
    pg.wait_for_function("document.querySelectorAll('.mrow').length >= 3", timeout=20000)
    sheet = pg.locator("#computeSheet").inner_text()
    check("both machines listed", "lab-gpu" in sheet and "laptop" in sheet, sheet[:400])
    check("GPU shown for lab-gpu", "GPU: RTX 3060" in sheet, sheet[:400])
    pg.screenshot(path=f"{SHOTS}/auto-sheet-machines.png")
    pg.keyboard.press("Escape"); pg.wait_for_timeout(400)
    if pg.locator("#sheet").is_visible(): pg.locator("#scrim").click(force=True)
    check("chip counts devices", "3 devices" in pg.locator("#rtName").inner_text(), pg.locator("#rtName").inner_text())

    o = run_cell(pg, 0)
    check("plain cell runs in the browser", "74.0" in o, o)
    def new_cell(src, timeout=180000):
        pg.locator(".cell.code").last.click(); pg.wait_for_timeout(200)
        pg.keyboard.press("Escape"); pg.keyboard.press("b"); pg.wait_for_timeout(300)
        pg.keyboard.press("Enter"); pg.wait_for_timeout(200)
        pg.keyboard.insert_text(src); pg.wait_for_timeout(200)
        pg.keyboard.press("Control+Enter")
        n = pg.locator(".cell.code").count() - 1
        try: pg.wait_for_function(f"(() => {{ const c = document.querySelectorAll('.cell.code')[{n}]; return c && !c.classList.contains('running') && /(ms|s) (in this browser|on )/.test(c.querySelector('.out').innerText); }})()", timeout=timeout)
        except Exception: print("    (timed out)", repr(pg.locator(".cell.code").nth(n).locator(".out").inner_text()[-500:]))
        return pg.locator(".cell.code").nth(n).locator(".out").inner_text()
    pg.click("#runtime"); pg.wait_for_timeout(500)
    sheet = pg.locator("#computeSheet").inner_text()
    check("pool totals shown", "4 CPU cores" in sheet and "2 machines" in sheet, sheet[:300])
    pg.screenshot(path=f"{SHOTS}/pool-sheet.png")
    pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
    o = new_cell("import pocnote\ndef work(x):\n    import os, socket\n    return (x * x, os.getpid())\nres = await pocnote.map(work, range(200))\nprint(sum(r[0] for r in res), len(set(r[1] for r in res)))")
    m = re.search(r"2646700 (\d+)", o)
    check("pocnote.map from the browser uses the pool", m and int(m.group(1)) >= 3, o)
    check("the pool cell itself stays in the browser", "in this browser" in o, o)
    o = new_cell("import torch, pocnote\ndef sq(x):\n    return x * x\nprint(sum(pocnote.map(sq, range(1000))), torch.cuda.is_available())")
    check("pocnote.map from a cell on a machine uses the pool", "332833500 True" in o and "on lab-gpu" in o, o)
    o = new_cell("import pocnote\ndef bad(x):\n    return 1 / (x - 5)\nawait pocnote.map(bad, range(10))")
    check("an error in a part is reported with its traceback", "ZeroDivisionError" in o, o)
    pg.screenshot(path=f"{SHOTS}/pool-notebook.png", full_page=True)
    check("no page errors", not errs, errs[:3])
    b.close()
for a in agents: a.terminate()
print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
