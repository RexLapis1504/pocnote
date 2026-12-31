"""The IDE tools: debugger, refactoring, Git on a lab machine, pull requests and merges.

Needs: the isolated web server (COOP/COEP) on 8091, the relay on 8787 and tests/fake_github.py on 8102.
Usage: python ide_test.py [app url] [shots dir]
"""
import json, os, re, shutil, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright

APP = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8091/app.html"
SHOTS = sys.argv[2] if len(sys.argv) > 2 else "/tmp/rev"
GH = "http://127.0.0.1:8102"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AGENT = os.path.join(ROOT, "web", "pocnote.py")
os.makedirs(SHOTS, exist_ok=True)
passed = failed = 0
def check(name, ok, info=""):
    global passed, failed
    if ok: passed += 1; print("  ok  ", name)
    else: failed += 1; print("  FAIL", name, str(info)[:400])
def gh_state(): return json.load(urllib.request.urlopen(GH + "/__state"))
def gh_push(files, branch="main", msg="Remote change"):
    req = urllib.request.Request(GH + "/__push", data=json.dumps({"files": files, "branch": branch, "message": msg}).encode(), headers={"Content-Type": "application/json"})
    urllib.request.urlopen(req).read()
def sh(*a, cwd=None):
    return subprocess.run(a, cwd=cwd, capture_output=True, text=True, check=True).stdout.strip()

# ---------- a lab machine with a repository and its own git remote ----------
home = tempfile.mkdtemp(prefix="pn-lab-")
work = os.path.join(home, "pocnote"); repos = os.path.join(work, "repos"); os.makedirs(repos)
origin = os.path.join(home, "origin.git")
sh("git", "init", "-q", "--bare", "-b", "main", origin)
seed = os.path.join(home, "seed"); os.makedirs(seed)
sh("git", "init", "-q", "-b", "main", cwd=seed)
for k, v in {"user.name": "Lab PC", "user.email": "lab@example.com"}.items(): sh("git", "config", k, v, cwd=seed)
open(os.path.join(seed, "calc.py"), "w").write("def add(a, b):\n    return a + b\n")
open(os.path.join(seed, "test_calc.py"), "w").write("import unittest\nfrom calc import add\n\nclass T(unittest.TestCase):\n    def test_add(self):\n        self.assertEqual(add(2, 3), 5)\n")
sh("git", "add", "-A", cwd=seed); sh("git", "commit", "-q", "-m", "First commit", cwd=seed)
sh("git", "remote", "add", "origin", origin, cwd=seed); sh("git", "push", "-q", "origin", "main", cwd=seed)
sh("git", "clone", "-q", origin, os.path.join(repos, "labdemo"))
for k, v in {"user.name": "Lab PC", "user.email": "lab@example.com"}.items(): sh("git", "config", k, v, cwd=os.path.join(repos, "labdemo"))
lab = os.path.join(repos, "labdemo")

def start_agent(token):
    env = dict(os.environ, HOME=home, POCNOTE_RELAY="ws://127.0.0.1:8787", POCNOTE_APP=APP.rsplit("/", 1)[0], POCNOTE_NAME="lab-pc", POCNOTE_DIR=work, POCNOTE_SLOTS="2", NO_PROXY="127.0.0.1,localhost")
    p = subprocess.Popen([sys.executable, AGENT, token], cwd=work, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    t0 = time.time()
    while time.time() - t0 < 20:
        if "Connected to the pocnote relay" in p.stdout.readline(): break
    return p

def toast(pg, pattern, timeout=20000):
    try: pg.wait_for_function(f"/{pattern}/.test(document.getElementById('toast').textContent)", timeout=timeout)
    except Exception:
        check(f"toast /{pattern}/", False, pg.evaluate("document.getElementById('toast').textContent")); pg.screenshot(path=f"{SHOTS}/toast-fail.png")

def code_srcs(pg):
    pg.wait_for_timeout(500)  # the notebook is saved 250 ms after a change
    return pg.evaluate("JSON.parse(localStorage.getItem('pnb.v2')).projects.flatMap((p) => p.notebooks).find((n) => n.cells.some((c) => /area = /.test(c.src))).cells.filter((c) => c.type === 'code').map((c) => c.src)")

def cm_of_last(pg): return "document.querySelectorAll('.cell.code .CodeMirror')[document.querySelectorAll('.cell.code .CodeMirror').length - 1].CodeMirror"

def add_cell(pg, src):
    pg.locator(".cell.code").last.click(); pg.wait_for_timeout(200)
    pg.keyboard.press("Escape"); pg.keyboard.press("b"); pg.wait_for_timeout(300)
    pg.keyboard.press("Enter"); pg.wait_for_timeout(200)
    pg.keyboard.insert_text(src); pg.wait_for_timeout(200)

def breakpoint_at(pg, line):  # same as clicking left of the line
    pg.evaluate(f"(() => {{ const cm = {cm_of_last(pg)}; CodeMirror.signal(cm, 'gutterClick', cm, {line - 1}, 'pnb-bp', new MouseEvent('mousedown')); }})()")

def paused(pg, timeout=60000):
    pg.wait_for_selector("#dbgBar:not([hidden])", timeout=timeout)
    return pg.inner_text("#dbgBar")

def resume(pg, which):
    pg.locator(f"#dbgBar [data-d='{which}']").click(); pg.wait_for_timeout(300)

def last_out(pg, timeout=60000):
    n = pg.locator(".cell.code").count() - 1
    pg.wait_for_function(f"(() => {{ const c = document.querySelectorAll('.cell.code')[{n}]; return c && !c.classList.contains('running') && /(ms|s) (in this browser|on )/.test(c.querySelector('.out').innerText); }})()", timeout=timeout)
    return pg.locator(".cell.code").nth(n).locator(".out").inner_text()

agent = None
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_context(viewport={"width": 1280, "height": 900}).new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.add_init_script(f"localStorage.setItem('pnb.relay', JSON.stringify('http://127.0.0.1:8787')); localStorage.setItem('pnb.ghApi', JSON.stringify('{GH}'))")
    pg.goto(APP); pg.wait_for_timeout(1200)
    check("page can pause Python (cross-origin isolated)", pg.evaluate("self.crossOriginIsolated"))
    pg.locator(".card").first.click(); pg.wait_for_timeout(800)

    # ---------- debugger in the browser ----------
    add_cell(pg, "total = 0\nfor i in range(3):\n    total += i\nprint('done', total)")
    breakpoint_at(pg, 3)
    check("a breakpoint dot appears", pg.locator(".bpdot").count() == 1)
    pg.locator(".cell.code").last.locator("[data-debug]").click()
    t = paused(pg)
    check("debugger pauses at the breakpoint", "Paused at line 3" in t, t)
    check("variables are shown", re.search(r"i\s+int\s+0", t) and re.search(r"total\s+int\s+0", t), t)
    pg.screenshot(path=f"{SHOTS}/debug-paused.png")
    resume(pg, 1); t = paused(pg)
    check("Continue stops at the next hit", re.search(r"i\s+int\s+1", t) and re.search(r"total\s+int\s+0", t), t)
    resume(pg, 2); t = paused(pg)
    check("Step goes to the next line", "Paused at line 2" in t, t)
    pg.keyboard.press("F8"); t = paused(pg)
    check("F8 continues", re.search(r"i\s+int\s+2", t) and re.search(r"total\s+int\s+1", t), t)
    resume(pg, 1); o = last_out(pg)
    check("the cell finishes after the last Continue", "done 3" in o and pg.locator("#dbgBar").is_hidden(), o)
    pg.locator(".cell.code").last.locator("[data-debug]").click(); paused(pg)
    resume(pg, 3); o = last_out(pg)
    check("Stop ends the run", "done" not in o and pg.locator("#dbgBar").is_hidden(), o)
    pg.locator(".cell.code").last.locator("[data-run]").click(); o = last_out(pg)
    check("a normal Run ignores breakpoints", "done 3" in o, o)

    # ---------- refactoring ----------
    add_cell(pg, "import math\nwidth = 2\nprint(math.sqrt(width))")
    add_cell(pg, "import os\narea = width * 3\nimport math\nprint(area, os.sep)")
    pg.keyboard.press("Escape")
    pg.click("#menuBtn"); pg.locator("#pop button", has_text="Rename a name everywhere").click()
    pg.fill("#dlgIn", "width"); pg.click("#dlgOk"); pg.wait_for_timeout(300)
    pg.fill("#dlgIn", "side"); pg.click("#dlgOk"); toast(pg, "Renamed width to side in 3 places")
    srcs = code_srcs(pg)
    check("rename changes every use and nothing else", any("side = 2" in s for s in srcs) and any("area = side * 3" in s for s in srcs) and not any("width" in s for s in srcs), srcs)
    pg.click("#menuBtn"); pg.locator("#pop button", has_text="Gather imports at the top").click()
    toast(pg, "Gathered \\d+ import")
    srcs = code_srcs(pg)
    allsrc = "\n".join(srcs)
    check("imports gathered into the first code cell", srcs[0].startswith("import ") and "import math" in srcs[0] and "import os" in srcs[0] and allsrc.count("import math") == 1 and allsrc.count("import os") == 1, srcs)
    pg.click("#menuBtn"); pg.locator("#pop button", has_text="Undo the last refactor").click(); toast(pg, "Refactor undone")
    srcs = code_srcs(pg)
    check("undo puts the imports back", "\n".join(srcs).count("import math") == 2, srcs)
    pg.screenshot(path=f"{SHOTS}/refactor.png", full_page=True)

    # ---------- a lab machine joins ----------
    pg.click("#runtime"); pg.wait_for_timeout(800)
    token = pg.locator("#cCmd").inner_text().rsplit(" ", 1)[1]
    agent = start_agent(token)
    pg.wait_for_function("document.querySelectorAll('.mrow').length >= 2", timeout=20000)
    # debugger on the machine
    pg.evaluate("document.querySelector('#computeSheet [data-rt=pc]').click()"); pg.wait_for_timeout(500)
    if pg.locator("#sheet").is_visible(): pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
    add_cell(pg, "import socket\nhits = []\nfor k in range(2):\n    hits.append(k * 10)\nprint('machine', hits)")
    breakpoint_at(pg, 4)
    pg.locator(".cell.code").last.locator("[data-debug]").click()
    t = paused(pg)
    check("debugger pauses on the machine", "Paused at line 4" in t and "on lab-pc" in t, t)
    check("machine variables shown", re.search(r"hits\s+list\s+\[\]", t) and re.search(r"k\s+int\s+0", t), t)
    pg.screenshot(path=f"{SHOTS}/debug-machine.png")
    resume(pg, 1); t = paused(pg)
    check("Continue on the machine", re.search(r"hits\s+list\s+\[0\]", t), t)
    resume(pg, 1); o = last_out(pg)
    check("the machine run finishes", "machine [0, 10]" in o and "on lab-pc" in o, o)

    # ---------- other languages run on the machine ----------
    add_cell(pg, "%%bash\necho \"bash on $(hostname >/dev/null && echo lab)\"\nfor i in 1 2 3; do printf '%s' $i; done; echo")
    pg.keyboard.press("Control+Enter"); o = last_out(pg)
    check("a %%bash cell runs on the machine", "bash on lab" in o and "123" in o and "on lab-pc" in o, o)
    try: pg.wait_for_function("!!CodeMirror.modes.shell", timeout=15000); hl = True
    except Exception: hl = False
    check("bash is highlighted as shell", hl)
    add_cell(pg, "%%node\nconst xs = [1, 2, 3].map((x) => x * 2);\nconsole.log('node', xs.join(','));")
    pg.keyboard.press("Control+Enter"); o = last_out(pg)
    check("a %%node cell runs on the machine", "node 2,4,6" in o, o)
    add_cell(pg, "%%cpp\n#include <iostream>\nint main() { long s = 0; for (int i = 1; i <= 100; i++) s += i; std::cout << \"cpp \" << s << std::endl; }")
    pg.keyboard.press("Control+Enter"); o = last_out(pg, 120000)
    check("a %%cpp cell compiles and runs on the machine", "cpp 5050" in o, o)
    add_cell(pg, "%%c\nint main() { return 3 }")
    pg.keyboard.press("Control+Enter"); o = last_out(pg, 120000)
    check("a compile error is shown", "error" in o.lower() and "compiler stopped" in o.lower(), o)
    add_cell(pg, "%%cobol\nDISPLAY 'HI'.")
    pg.keyboard.press("Control+Enter"); o = last_out(pg)
    check("an unknown %% line stays Python (and fails as Python)", "SyntaxError" in o, o)
    sheet_txt = (pg.click("#runtime"), pg.wait_for_timeout(600), pg.locator("#computeSheet").inner_text())[2]
    check("the machine lists its languages", "JavaScript" in sheet_txt and "C++" in sheet_txt, sheet_txt[:400])
    pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
    pg.screenshot(path=f"{SHOTS}/languages.png", full_page=True)

    # ---------- command palette ----------
    pg.keyboard.press("Escape"); pg.keyboard.press("Control+Shift+P"); pg.wait_for_selector("#palIn")
    pg.keyboard.type("gath imp"); pg.wait_for_timeout(200)
    check("the palette finds a command from a few letters", "Gather imports at the top" in pg.locator("#palList [aria-selected=true]").inner_text(), pg.inner_text("#palList"))
    pg.screenshot(path=f"{SHOTS}/palette.png")
    pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
    check("Escape closes the palette", pg.locator("#sheet").is_hidden())
    pg.keyboard.press("F1"); pg.wait_for_selector("#palIn"); pg.keyboard.type("repos"); pg.keyboard.press("Enter")
    pg.wait_for_function("location.hash === '#repos'")
    check("the palette goes to Repos", True)

    # ---------- Git on the lab machine ----------
    pg.goto(APP + "#repos"); pg.wait_for_selector("[data-mrepo]", timeout=20000)
    txt = pg.inner_text("#mRepos")
    check("Repos lists the machine's repositories", "lab-pc" in txt and "labdemo" in txt and "main" in txt, txt)
    pg.screenshot(path=f"{SHOTS}/mgit-list.png")
    pg.locator("[data-mrepo=labdemo]").click(); pg.wait_for_selector(".gf")
    check("files on the machine are listed", "calc.py" in pg.inner_text("#gList") and "test_calc.py" in pg.inner_text("#gList"))
    pg.locator(".gf", has_text="calc.py").first.click(); pg.wait_for_selector(".ged .CodeMirror"); pg.wait_for_timeout(300)
    check("a file opens from the machine", "return a + b" in pg.evaluate("document.querySelector('.ged .CodeMirror').CodeMirror.getValue()"))
    pg.evaluate("document.querySelector('.ged .CodeMirror').CodeMirror.setValue('def add(a, b):\\n    return b + a\\n\\ndef sub(a, b):\\n    return a - b\\n')")
    pg.wait_for_function("document.querySelector('#gPush') && /\\(1\\)/.test(document.querySelector('#gPush').textContent)", timeout=15000)
    check("the edit is saved on the machine", "def sub" in open(os.path.join(lab, "calc.py")).read())
    check("the file is marked changed", pg.locator(".gf .gm.mod").count() >= 1)
    pg.click("#gTest"); pg.wait_for_function("/passed|failed/.test(document.getElementById('gOutT').textContent)", timeout=60000)
    check("tests run on the machine and pass", "passed" in pg.inner_text("#gOutT") and re.search(r"1 passed|^OK$", pg.inner_text("#gOutP"), re.M), pg.inner_text("#gOutP")[-300:])
    pg.screenshot(path=f"{SHOTS}/mgit-tests.png")
    pg.click("#gOutX")
    pg.click("#gPush"); pg.wait_for_selector("#dlgIn"); pg.fill("#dlgIn", "Add sub"); pg.click("#dlgOk")
    toast(pg, "Committed and pushed 1 file from lab-pc")
    check("the commit reaches the machine's remote", "Add sub" in sh("git", "--git-dir", origin, "log", "--format=%s", "main"))
    # a branch, a change on it, then merge it back into main
    pg.click("#menuBtn"); pg.locator("#pop button", has_text="New branch from here").click()
    pg.fill("#dlgIn", "feature"); pg.click("#dlgOk"); toast(pg, "On new branch feature")
    pg.locator(".gf", has_text="calc.py").first.click(); pg.wait_for_selector(".ged .CodeMirror"); pg.wait_for_timeout(300)
    pg.evaluate("const cm = document.querySelector('.ged .CodeMirror').CodeMirror; cm.setValue(cm.getValue() + '\\ndef mul(a, b):\\n    return a * b\\n')")
    pg.wait_for_function("/\\(1\\)/.test(document.querySelector('#gPush').textContent)", timeout=15000)
    pg.click("#gPush"); pg.wait_for_selector("#dlgIn"); pg.fill("#dlgIn", "Add mul"); pg.click("#dlgOk"); toast(pg, "Committed and pushed")
    check("the branch is pushed to the remote", "Add mul" in sh("git", "--git-dir", origin, "log", "--format=%s", "feature"))
    pg.click("#gBranch"); pg.locator("#pop button", has_text="main").first.click(); toast(pg, "Switched to main")
    check("switching branch changes the files on disk", "def mul" not in open(os.path.join(lab, "calc.py")).read())
    pg.click("#menuBtn"); pg.locator("#pop button", has_text="Merge a branch into this one").click()
    pg.locator("#pop button", has_text="Merge feature into main").click(); toast(pg, "Merged feature into main")
    check("merge brings the branch's work in", "def mul" in open(os.path.join(lab, "calc.py")).read())
    pg.click("#menuBtn"); pg.locator("#pop button", has_text="History").click(); pg.wait_for_selector(".prrow")
    check("history shows the commits", all(w in pg.inner_text("#panel") for w in ["Add mul", "Add sub", "First commit"]), pg.inner_text("#panel"))
    pg.keyboard.press("Escape")
    # a clash while merging is reported and nothing changes
    sh("git", "checkout", "-q", "-b", "clash", cwd=lab); open(os.path.join(lab, "calc.py"), "w").write("X = 1\n"); sh("git", "commit", "-qam", "clash side", cwd=lab)
    sh("git", "checkout", "-q", "main", cwd=lab); open(os.path.join(lab, "calc.py"), "w").write("X = 2\n"); sh("git", "commit", "-qam", "main side", cwd=lab)
    pg.click("#menuBtn"); pg.locator("#pop button", has_text="Merge a branch into this one").click()
    pg.locator("#pop button", has_text="Merge clash into main").click(); toast(pg, "clashes in: calc.py")
    check("a merge clash is reported and undone", open(os.path.join(lab, "calc.py")).read() == "X = 2\n" and "MERGE_HEAD" not in os.listdir(os.path.join(lab, ".git")))
    # open a file from the machine as a notebook and save it back
    pg.locator(".gf", has_text="calc.py").first.click(); pg.wait_for_selector(".ged .CodeMirror")
    if pg.locator("#gNb").count():
        pg.click("#gNb"); pg.wait_for_selector(".cell.code")
        pg.locator(".cell.code").first.click(); pg.wait_for_selector(".cell.code .CodeMirror-focused"); pg.keyboard.press("Control+End"); pg.keyboard.insert_text("\nY = 3"); pg.keyboard.press("Escape")
        pg.wait_for_timeout(400)
        pg.click("#menuBtn"); pg.locator("#pop button", has_text="Save to repo").click(); toast(pg, "Saved to calc.py on lab-pc")
        check("a notebook saves back to the machine", "Y = 3" in open(os.path.join(lab, "calc.py")).read(), open(os.path.join(lab, "calc.py")).read())

    # ---------- GitHub: pull requests and merges ----------
    pg.goto(APP + "#repos"); pg.wait_for_selector("#ghTok, [data-repo]")
    if pg.locator("#ghTok").count(): pg.fill("#ghTok", "ghp_test"); pg.click("#ghGo")
    gh_push({"src/feature.py": "FEATURE = True\n"}, branch="feature", msg="Add feature")
    pg.wait_for_selector("[data-repo]"); pg.goto(APP + "#repo/rex/demo@feature"); pg.wait_for_selector(".gf")
    check("a branch opens", "feature.py" in pg.inner_text("#gList"))
    pg.click("#menuBtn"); pg.locator("#pop button", has_text="Open a pull request into main").click()
    pg.fill("#dlgIn", "Add the feature"); pg.click("#dlgOk"); toast(pg, "Opened pull request #1")
    check("the pull request is opened on GitHub", gh_state()["pulls"][0]["title"] == "Add the feature")
    pg.click("#menuBtn"); pg.locator("#pop button", has_text="Pull requests").click(); pg.wait_for_selector(".prrow")
    check("pull requests are listed", "#1 Add the feature" in pg.inner_text("#panel") and "feature → main" in pg.inner_text("#panel"), pg.inner_text("#panel"))
    pg.screenshot(path=f"{SHOTS}/gh-pulls.png")
    pg.locator("[data-merge='1']").click(); toast(pg, "Pull request #1 merged")
    s = gh_state()
    check("merging the pull request updates main", "src/feature.py" in s["files"] and s["pulls"][0]["state"] == "merged", s)
    gh_push({"README.md": "# Demo\nFrom docs branch\n"}, branch="docs", msg="Docs")
    pg.goto(APP + "#repo/rex/demo@main"); pg.wait_for_selector(".gf")
    pg.click("#menuBtn"); pg.locator("#pop button", has_text="Merge a branch into this one").click()
    pg.locator("#pop button", has_text="Merge docs into main").click(); toast(pg, "Merged docs into main on GitHub")
    check("a branch merges into main on GitHub", "From docs branch" in gh_state()["files"]["README.md"])
    pg.click("#menuBtn"); pg.locator("#pop button", has_text="Merge a branch into this one").click()
    pg.locator("#pop button", has_text="Merge docs into main").click(); toast(pg, "already has everything from docs")
    check("merging again says there is nothing new", True)
    json.dump(errs, open("/tmp/ide_errs.json", "w")); check("no page errors", not errs, "\n".join(e[-700:] for e in errs[:2]))
    b.close()
if agent: agent.terminate()
shutil.rmtree(home, ignore_errors=True)
print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
