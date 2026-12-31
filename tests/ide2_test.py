"""This round's features: browser projects (scripts) with Run file, many languages, search inside files,
Pull all, nxHuman rules, GitLab and Bitbucket, live co-editing between two people, and the Learn course.

Needs: tests/iso_server.py (8091), the relay (8787), tests/fake_hosts.py (8103).
Usage: python ide2_test.py [app url] [shots dir]
"""
import json, os, re, shutil, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright

APP = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8091/app.html"
SHOTS = sys.argv[2] if len(sys.argv) > 2 else "/tmp/rev"
HOSTS = "http://127.0.0.1:8103"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AGENT = os.path.join(ROOT, "web", "pocnote.py")
os.makedirs(SHOTS, exist_ok=True)
passed = failed = 0
def check(name, ok, info=""):
    global passed, failed
    if ok: passed += 1; print("  ok  ", name)
    else: failed += 1; print("  FAIL", name, str(info)[:400])
def host_state(h): return json.load(urllib.request.urlopen(f"{HOSTS}/__state?host={h}"))
def host_push(h, files, msg="Remote change"):
    req = urllib.request.Request(f"{HOSTS}/__push", data=json.dumps({"host": h, "files": files, "message": msg}).encode(), headers={"Content-Type": "application/json"})
    urllib.request.urlopen(req).read()
def sh(*a, cwd=None): return subprocess.run(a, cwd=cwd, capture_output=True, text=True, check=True).stdout.strip()

# a lab machine with one repository
home = tempfile.mkdtemp(prefix="pn-lab2-"); work = os.path.join(home, "pocnote"); lab = os.path.join(work, "repos", "tools"); os.makedirs(lab)
sh("git", "init", "-q", "-b", "main", cwd=lab)
for k, v in {"user.name": "Lab PC", "user.email": "lab@example.com"}.items(): sh("git", "config", k, v, cwd=lab)
open(os.path.join(lab, "report.py"), "w").write("import sys\nprint('report for', sys.argv[1:] or ['nobody'])\n")
open(os.path.join(lab, "sum.cpp"), "w").write('#include <iostream>\nint main(){ int s=0; for(int i=1;i<=10;i++) s+=i; std::cout << "sum " << s << std::endl; }\n')
sh("git", "add", "-A", cwd=lab); sh("git", "commit", "-q", "-m", "Tools", cwd=lab)
origin = os.path.join(home, "origin.git"); sh("git", "clone", "-q", "--bare", lab, origin); sh("git", "remote", "add", "origin", origin, cwd=lab); sh("git", "fetch", "-q", "origin", cwd=lab); sh("git", "branch", "-q", "-u", "origin/main", cwd=lab)

def start_agent(token):
    env = dict(os.environ, HOME=home, POCNOTE_RELAY="ws://127.0.0.1:8787", POCNOTE_APP=APP.rsplit("/", 1)[0], POCNOTE_NAME="lab-pc", POCNOTE_DIR=work, POCNOTE_SLOTS="2", NO_PROXY="127.0.0.1,localhost")
    p = subprocess.Popen([sys.executable, AGENT, token], cwd=work, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    t0 = time.time()
    while time.time() - t0 < 20:
        if "Connected to the pocnote relay" in p.stdout.readline(): break
    return p

def toast(pg, pattern, timeout=30000):
    try: pg.wait_for_function(f"/{pattern}/.test(document.getElementById('toast').textContent)", timeout=timeout); return True
    except Exception: print("    toast was:", pg.evaluate("document.getElementById('toast').textContent")); return False
def ed_set(pg, text): pg.evaluate(f"document.querySelector('.ged .CodeMirror').CodeMirror.setValue({json.dumps(text)})")
def run_file(pg, timeout=120000):
    pg.click("#gRun")
    pg.wait_for_function("/finished|failed/.test(document.getElementById('gOutT').textContent)", timeout=timeout)
    return pg.inner_text("#gOutT"), pg.inner_text("#gOutP")
def new_file(pg, path, text):
    pg.click("#menuBtn"); pg.locator("#pop button", has_text="New file").click()
    pg.fill("#dlgIn", path); pg.click("#dlgOk"); pg.wait_for_selector(".ged .CodeMirror"); pg.wait_for_timeout(200); ed_set(pg, text); pg.wait_for_timeout(400)

agent = None
INIT = f"localStorage.setItem('pnb.relay', JSON.stringify('http://127.0.0.1:8787')); localStorage.setItem('pnb.glApi', JSON.stringify('{HOSTS}/gl/api/v4')); localStorage.setItem('pnb.bbApi', JSON.stringify('{HOSTS}/bb/2.0'))"
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 1280, "height": 900}); pg = ctx.new_page(); errs = []
    # the test's own setup script also runs inside the sandboxed preview frame, where storage is off: not an app error
    pg.on("pageerror", lambda e: None if "sandboxed and lacks the 'allow-same-origin'" in str(e) else errs.append(str(e)))
    pg.add_init_script(INIT)
    pg.goto(APP); pg.wait_for_timeout(1200)

    # ---------- a project in this browser: plain scripts ----------
    pg.locator(".htabs [data-tab=repos]").click(); pg.wait_for_selector("#newLocal")
    pg.click("#newLocal"); pg.click("[data-tpl=blank]"); pg.fill("#dlgIn", "Scripts"); pg.click("#dlgOk"); pg.wait_for_selector(".ged .CodeMirror")
    check("a new project opens main.py", "main.py" in pg.inner_text(".gfhead"))
    t, o = run_file(pg)
    check("Run main.py in the browser, importing helpers.py", "finished" in t and "Hello, pocnote!" in o and "3 x 3 = 9" in o, (t, o))
    ed_set(pg, "import sys\nfrom helpers import greet\nprint(greet(' and '.join(sys.argv[1:])))\n"); pg.wait_for_timeout(400)
    pg.click("#gFileMore"); pg.locator("#pop button", has_text="Run with arguments").click(); pg.fill("#dlgIn", 'Ada "Alan T"'); pg.click("#dlgOk")
    pg.wait_for_function("/finished|failed/.test(document.getElementById('gOutT').textContent) && /Hello/.test(document.getElementById('gOutP').textContent)", timeout=60000)
    check("arguments reach sys.argv", "Hello, Ada and Alan T!" in pg.inner_text("#gOutP"), pg.inner_text("#gOutP"))
    ed_set(pg, "print(undefined_name)\n"); pg.wait_for_timeout(400); t, o = run_file(pg)
    check("a Python error is shown and the run fails", "failed" in t and "NameError" in o and "main.py" in o, (t, o))
    new_file(pg, "hello.js", "const xs = [1, 2, 3].map((x) => x * x);\nconsole.log('js', xs.join(' '));\n")
    t, o = run_file(pg)
    check("a .js file runs in a browser sandbox", "js 1 4 9" in o and "in this browser" in t, (t, o))
    pg.click("#gOutX")
    pg.fill("#gSearch", "o"); pg.press("#gSearch", "Enter"); pg.wait_for_selector(".ghit")
    hits = pg.inner_text("#gList")
    check("search inside files looks in every file", all(f in hits for f in ["helpers.py", "hello.js", "README.md"]), hits)
    pg.fill("#gSearch", "greet"); pg.press("#gSearch", "Enter"); pg.wait_for_function("/for “greet”/.test(document.getElementById('gList').textContent)")
    pg.locator(".ghit", has_text="def greet").click(); pg.wait_for_timeout(500)
    check("a search result opens the file at that line", "helpers.py" in pg.inner_text(".gfhead") and pg.evaluate("document.querySelector('.ged .CodeMirror').CodeMirror.getCursor().line") == 0)
    pg.click("#gHitsX"); pg.locator(".gf", has_text="README.md").click(); pg.wait_for_selector("#gRun"); pg.click("#gRun"); pg.wait_for_selector("#gOutF iframe")
    check("Markdown files get a preview", "Preview of README.md" in pg.inner_text("#gOutT"))
    pg.screenshot(path=f"{SHOTS}/scripts.png")

    # ---------- a machine joins: other languages ----------
    pg.goto(APP); pg.wait_for_timeout(800); pg.locator(".card").first.click(); pg.wait_for_timeout(600)
    pg.click("#runtime"); pg.wait_for_timeout(800)
    token = pg.locator("#cCmd").inner_text().rsplit(" ", 1)[1]; agent = start_agent(token)
    pg.wait_for_function("document.querySelectorAll('.mrow').length >= 2", timeout=20000)
    pg.keyboard.press("Escape")
    pg.goto(APP + "#repos"); pg.wait_for_selector("[data-local]"); pg.locator("[data-local]").first.click(); pg.wait_for_selector(".gf")
    langs = [("fast.cpp", '#include <iostream>\nint main(){ std::cout << "cpp " << 6*7 << std::endl; }\n', "cpp 42"),
             ("Main.java", 'public class Main { public static void main(String[] a){ System.out.println("java " + (6*7)); } }\n', "java 42"),
             ("main.go", 'package main\nimport "fmt"\nfunc main(){ fmt.Println("go", 6*7) }\n', "go 42"),
             ("main.rs", 'fn main(){ println!("rust {}", 6*7); }\n', "rust 42"),
             ("types.ts", 'const n: number = 6 * 7;\nconsole.log(`ts ${n}`);\n', "ts 42"),
             ("hi.rb", 'puts "ruby #{6*7}"\n', "ruby 42"),
             ("hi.sh", 'echo "bash $((6*7))"\n', "bash 42")]
    for name, src, want in langs:
        new_file(pg, name, src); t, o = run_file(pg, 180000)
        check(f"{name} compiles and runs on the machine", want in o and "on lab-pc" in t, (t, o[-300:]))
    pg.screenshot(path=f"{SHOTS}/run-languages.png")

    # ---------- the machine's repository: run, search, pull all, nxHuman ----------
    pg.goto(APP + "#repos"); pg.wait_for_selector("[data-mrepo=tools]", timeout=20000)
    pg.click("#pullAll"); check("Pull all pulls every machine repository", toast(pg, "Pulled 1 repositor"))
    pg.click("[data-mrepo=tools]"); pg.wait_for_selector(".gf")
    pg.locator(".gf", has_text="report.py").click(); pg.wait_for_selector("#gRun")
    pg.click("#gFileMore"); pg.locator("#pop button", has_text="Run with arguments").click(); pg.fill("#dlgIn", "Q4 sales"); pg.click("#dlgOk")
    pg.wait_for_function("/finished|failed/.test(document.getElementById('gOutT').textContent)", timeout=60000)
    check("a repo file runs on its machine with arguments", "report for ['Q4', 'sales']" in pg.inner_text("#gOutP") and "on lab-pc" in pg.inner_text("#gOutT"), pg.inner_text("#gOutP"))
    pg.locator(".gf", has_text="sum.cpp").click(); pg.wait_for_selector("#gRun"); t, o = run_file(pg, 120000)
    check("a C++ file in a machine repo compiles and runs", "sum 55" in o, o)
    pg.fill("#gSearch", "argv"); pg.press("#gSearch", "Enter"); pg.wait_for_selector(".ghit")
    check("search inside files uses git grep on the machine", "report.py" in pg.inner_text("#gList"))
    pg.click("#menuBtn"); pg.locator("#pop button", has_text="AI rules").click(); pg.wait_for_selector("#rNx")
    pg.click("#rNx")
    ok = toast(pg, "Added .rules and .nxlogs", 240000)
    check("nxHuman adds .rules and .nxlogs to the repo", ok and os.path.exists(os.path.join(lab, ".rules")) and os.path.exists(os.path.join(lab, ".nxlogs")))
    pg.wait_for_selector(".rdec", timeout=30000)
    first = pg.locator(".rdec b").first.inner_text(); pg.locator(".rdec .chipbtn").first.click()
    pg.wait_for_selector(".rdone", timeout=20000)
    rules_txt = open(os.path.join(lab, ".rules")).read(); logs_txt = open(os.path.join(lab, ".nxlogs")).read()
    check("AI rules panel: settling an open decision writes .rules and logs it", f"- {first}:" in rules_txt and "(decided " in rules_txt and "-> selected" in logs_txt, logs_txt[-300:])
    pg.fill("#rCat", "Architecture"); pg.fill("#rWhat", "Keep reports as plain scripts"); pg.fill("#rWhy", "easy to run"); pg.click("#rAdd")
    pg.wait_for_function("document.querySelector('.rlist') && document.querySelector('.rlist').textContent.includes('plain scripts')", timeout=20000)
    check("AI rules panel: a decision can be logged", "[ARCHITECTURE] Keep reports as plain scripts easy to run" in open(os.path.join(lab, ".nxlogs")).read())
    pg.keyboard.press("Escape")

    # ---------- GitLab ----------
    pg.goto(APP + "#repos"); pg.wait_for_selector(".hostmore")
    pg.locator(".hostmore summary", has_text="GitLab").click(); pg.fill("#glTok", "wrong"); pg.click("#glGo"); pg.wait_for_selector("#glErr:not([hidden])")
    check("GitLab: a wrong token is refused", "did not accept the token" in pg.inner_text("#glErr"))
    pg.fill("#glTok", "glpat-test"); pg.click("#glGo"); pg.wait_for_selector("[data-host=gl] [data-route]")
    check("GitLab: projects listed", "demo" in pg.inner_text("[data-host=gl]"))
    pg.locator("[data-host=gl] [data-route]").first.click(); pg.wait_for_selector(".gf")
    pg.locator(".gf", has_text="app.py").click(); pg.wait_for_selector(".ged .CodeMirror"); pg.wait_for_timeout(300)
    ed_set(pg, "print('hello from gitlab')\n"); pg.wait_for_timeout(500)
    pg.click("#gPush"); pg.fill("#dlgIn", "Edit on GitLab"); pg.click("#dlgOk"); toast(pg, "Pushed 1 file")
    check("GitLab: commit and push", host_state("gl")["files"]["src/app.py"] == "print('hello from gitlab')\n", host_state("gl")["files"])
    host_push("gl", {"README.md": "# Demo\nedited on GitLab\n"})
    pg.click("#gPull"); check("GitLab: pull brings a remote commit", toast(pg, "Pulled 1 new commit"))
    pg.fill("#gSearch", "edited"); pg.press("#gSearch", "Enter"); pg.wait_for_selector(".ghit")
    check("GitLab: search inside files", "README.md" in pg.inner_text("#gList"))

    # ---------- Bitbucket ----------
    pg.goto(APP + "#repos"); pg.wait_for_selector(".hostmore")
    pg.locator(".hostmore summary", has_text="Bitbucket").click()
    pg.fill("#bbEmail", "rex@example.com"); pg.fill("#bbTok", "bbtoken"); pg.click("#bbGo"); pg.wait_for_selector("[data-host=bb] [data-route]")
    check("Bitbucket: repositories listed", "demo" in pg.inner_text("[data-host=bb]"))
    pg.locator("[data-host=bb] [data-route]").first.click(); pg.wait_for_selector(".gf")
    pg.locator(".gf", has_text="app.py").click(); pg.wait_for_selector(".ged .CodeMirror"); pg.wait_for_timeout(300)
    ed_set(pg, "print('hello from bitbucket')\n"); pg.wait_for_timeout(500)
    host_push("bb", {"README.md": "# Demo\nedited on Bitbucket\n"})
    pg.click("#gPull"); toast(pg, "Pulled")
    check("Bitbucket: a pull keeps my change when the other file changed", pg.locator(".gf.conflict").count() == 0 and "(1)" in pg.inner_text("#gPush"))
    pg.click("#gPush"); pg.fill("#dlgIn", "Edit on Bitbucket"); pg.click("#dlgOk"); toast(pg, "Pushed 1 file")
    s = host_state("bb")["files"]
    check("Bitbucket: commit and push", s["src/app.py"] == "print('hello from bitbucket')\n" and "edited on Bitbucket" in s["README.md"], s)
    pg.screenshot(path=f"{SHOTS}/bitbucket.png")

    # ---------- live co-editing between two people ----------
    pg.goto(APP); pg.wait_for_timeout(600); pg.locator(".card").first.click(); pg.wait_for_selector(".cell.code")
    pg.click("#menuBtn"); pg.locator("#pop button", has_text="Share live").click(); pg.wait_for_selector("#liveLink")
    link = pg.input_value("#liveLink"); pg.keyboard.press("Escape")
    check("a live link is made", "#live=" in link, link)
    ctx2 = b.new_context(viewport={"width": 393, "height": 852}, is_mobile=True, has_touch=True); pg2 = ctx2.new_page(); errs2 = []
    pg2.on("pageerror", lambda e: errs2.append(str(e))); pg2.add_init_script(INIT)
    pg2.goto(link)
    n1 = pg.locator(".cell").count()
    try: pg2.wait_for_function(f"document.querySelectorAll('.cell').length === {n1}", timeout=30000); same = True
    except Exception: same = False
    check("the guest gets the whole notebook", same, (n1, pg2.locator(".cell").count()))
    pg.wait_for_function("/Live · 2/.test(document.getElementById('liveChip').textContent)", timeout=15000)
    check("both see two people in the session", "Live · 2" in pg.inner_text("#liveChip") and "Live · 2" in pg2.inner_text("#liveChip"))
    pg.locator(".cell.code").first.click(); pg.wait_for_selector(".cell.open .CodeMirror")
    pg.evaluate("const cm = document.querySelector('.cell.open .CodeMirror').CodeMirror; cm.replaceRange('# from the host\\n', {line: 0, ch: 0})")
    try: pg2.wait_for_function("[...document.querySelectorAll('.cell')].some((c) => c.textContent.includes('# from the host'))", timeout=15000); got = True
    except Exception: got = False
    check("the host's typing appears for the guest", got)
    pg2.locator(".cell.code").nth(1).click(); pg2.wait_for_selector(".cell.open .CodeMirror")
    pg2.evaluate("const cm = document.querySelector('.cell.open .CodeMirror').CodeMirror; cm.replaceRange('# guest was here\\n', {line: 0, ch: 0})")
    try: pg.wait_for_function("[...document.querySelectorAll('.cell')].some((c) => c.textContent.includes('# guest was here'))", timeout=15000); got = True
    except Exception: got = False
    check("the guest's typing appears for the host", got)
    try: pg.wait_for_function("document.querySelector('.cell[data-peer]')", timeout=10000); cur = True
    except Exception: cur = False
    check("the host sees where the guest is", cur)
    pg.screenshot(path=f"{SHOTS}/live-host.png"); pg2.screenshot(path=f"{SHOTS}/live-guest.png")
    check("no page errors for the guest", not errs2, errs2[:2])

    # ---------- Learn ----------
    pg.goto(APP + "#learn"); pg.wait_for_selector("#lGo")
    pg.click("#lGo"); pg.wait_for_selector("#lEd .CodeMirror")
    pg.evaluate("document.querySelector('#lEd .CodeMirror').CodeMirror.setValue('move()\\nmove()\\n')"); pg.click("#lRun")
    pg.wait_for_selector(".lout[data-k=try]", timeout=90000)
    check("Corgi Quest: a wrong answer gets a friendly nudge", "not home yet" in pg.inner_text("#lOut"), pg.inner_text("#lOut"))
    pg.evaluate("document.querySelector('#lEd .CodeMirror').CodeMirror.setValue('move()\\nmove()\\nmove()\\n')"); pg.click("#lRun")
    pg.wait_for_selector(".lout[data-k=win]", timeout=30000)
    check("Corgi Quest: Pip gets home, XP and badges are given", "+10 XP" in pg.inner_text("#lOut") and "First bite" in pg.inner_text("#lOut") and "Bug squasher" in pg.inner_text("#lOut"), pg.inner_text("#lOut"))
    pg.goto(APP + "#learn/c2"); pg.wait_for_selector("#lEd .CodeMirror")
    pg.evaluate("document.querySelector('#lEd .CodeMirror').CodeMirror.setValue('while True:\\n    turn_left()\\n')"); pg.click("#lRun")
    pg.wait_for_selector(".lout[data-k=try]", timeout=60000)
    check("a loop that never ends is stopped", "1000 moves" in pg.inner_text("#lOut") or "too long" in pg.inner_text("#lOut"), pg.inner_text("#lOut"))
    pg.goto(APP + "#learn/p1"); pg.wait_for_selector("#lEd .CodeMirror")
    pg.evaluate("document.querySelector('#lEd .CodeMirror').CodeMirror.setValue('print(\"Hello, world!\")\\n')"); pg.click("#lRun")
    pg.wait_for_selector(".lout[data-k=win]", timeout=30000)
    check("Python Basics: first lesson passes", "+10 XP" in pg.inner_text("#lOut"))
    pg.locator("#lNext").click(); pg.wait_for_function("/Boxes called/.test(document.getElementById('title').textContent)", timeout=10000)
    check("Next goes to the next lesson", "Boxes called variables" in pg.inner_text("#title"), pg.inner_text("#title"))
    pg.goto(APP + "#learn"); pg.wait_for_selector(".lhero")
    h = pg.inner_text(".lhero")
    check("the Learn home shows XP and lessons done", "20 XP" in h and "2/52" in h, h)
    pg.screenshot(path=f"{SHOTS}/learn-home2.png", full_page=True)
    check("no page errors", not errs, errs[:3])
    b.close()
if agent: agent.terminate()
shutil.rmtree(home, ignore_errors=True)
print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
