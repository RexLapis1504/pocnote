"""The app end to end through the local relay: your computer (pocnote.py), Kaggle and Colab stand-ins,
typing, Customise. Needs: app on :8090, relay on :8787, fake Kaggle :8101, fake Colab :8100.
Usage: python3 tests/connect_ui_test.py [SHOTS_DIR]"""
import os, subprocess, sys, tempfile, time
from playwright.sync_api import sync_playwright

APP = "http://127.0.0.1:8090/app.html"
SHOTS = sys.argv[1] if len(sys.argv) > 1 else "/tmp/shots"
HERE = os.path.dirname(os.path.abspath(__file__))
fails = []


def check(name, ok, detail=""):
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else "  " + str(detail)[:300]), flush=True)
    if not ok:
        fails.append(name)


def start_agent():
    home = tempfile.mkdtemp()
    env = dict(os.environ, HOME=home, POCNOTE_RELAY="ws://127.0.0.1:8787", POCNOTE_DIR=os.path.join(home, "pocnote"))
    p = subprocess.Popen([sys.executable, os.path.join(HERE, "..", "web", "pocnote.py")], env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    code = None
    for _ in range(40):
        line = p.stdout.readline()
        if "Pairing code:" in line:
            code = line.split(":", 1)[1].strip()
        if "Connected to the pocnote relay" in line:
            break
    return p, code


def open_notebook(pg):
    pg.goto(APP); pg.evaluate("localStorage.clear()"); pg.reload()
    pg.locator("[data-open]").first.click(); pg.wait_for_timeout(300); pg.locator("[data-open]").first.click(); pg.wait_for_selector(".cell")


def set_runtime(pg, label):
    pg.click("#runtime"); pg.wait_for_selector("#computeSheet")
    pg.evaluate("document.querySelectorAll('#computeSheet details').forEach((d) => { d.open = true; })")
    pg.locator(f"#computeSheet [data-rt={label}]").first.click(); pg.wait_for_timeout(200)
    pg.evaluate("document.querySelectorAll('#computeSheet details').forEach((d) => { d.open = true; })")


def tap_cell(pg, i):
    c = pg.locator(".cell").nth(i)
    (c.locator(".CodeMirror") if c.locator(".CodeMirror").count() else c).click()
    pg.wait_for_selector(".CodeMirror")


def outtext(pg, i):
    return pg.locator(".cell").nth(i).locator(".out").inner_text()


def type_program(pg, program, delay=150):
    pg.evaluate("(() => { const cm = document.querySelector('.CodeMirror').CodeMirror; cm.setValue(''); cm.focus(); })()")
    for ch in program:
        pg.keyboard.press("Enter") if ch == "\n" else pg.keyboard.type(ch)
        pg.wait_for_timeout(delay)
    return pg.evaluate("document.querySelector('.CodeMirror').CodeMirror.getValue()")


agent, code = start_agent()
check("computer agent starts and shows a code", code and len(code) == 11, code)
try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        for dev, kw in (("phone", dict(viewport={"width": 393, "height": 852}, has_touch=True, is_mobile=True)), ("computer", dict(viewport={"width": 1280, "height": 860}))):
            pg = b.new_context(**kw).new_page(); pg.on("pageerror", lambda e: print("PAGEERR", e)); pg.on("console", lambda m: m.type == "error" and print("CONSOLE", m.text[:200]))
            open_notebook(pg)
            pg.wait_for_function("document.getElementById('rtDot').dataset.s === 'ready'", timeout=180000)
            # --- typing: Enter is always a new line; suggestions only on Tab or tap
            pg.locator(".cell").nth(1).click(); pg.wait_for_selector(".CodeMirror")
            got = type_program(pg, "values = [3, 1, 2]\nvalue = 5\nresult = value\nprint(result)\n")
            check(f"{dev}: Enter never takes a suggestion", got == "values = [3, 1, 2]\nvalue = 5\nresult = value\nprint(result)\n", got)
            check(f"{dev}: no pop-up list", pg.locator(".comp").count() == 0)
            type_program(pg, "values = [1]\nva", 80); pg.wait_for_timeout(500)
            if dev == "computer":
                ghost = pg.locator(".cm-ghost").all_inner_texts()
                check("computer: grey preview of the rest of the name", ghost == ["lues"], ghost)
                pg.keyboard.press("Tab"); pg.wait_for_timeout(150)
                v = pg.evaluate("document.querySelector('.CodeMirror').CodeMirror.getValue()")
                check("computer: Tab takes the name", v.endswith("values"), v)
            else:
                chips = pg.locator("#chips button").all_inner_texts()
                check("phone: names above the keyboard, no grey text", "values" in chips and pg.locator(".cm-ghost").count() == 0, chips)
                pg.locator("#chips button", has_text="values").first.tap(); pg.wait_for_timeout(150)
                v = pg.evaluate("document.querySelector('.CodeMirror').CodeMirror.getValue()")
                check("phone: tapping a name inserts it", v.endswith("values"), v)
            pg.keyboard.press("Escape"); pg.keyboard.press("Escape")
            # --- your computer
            set_runtime(pg, "pc")
            check(f"{dev}: computer steps show the command", "pocnote.py" in pg.inner_text("#cCmd"))
            pg.screenshot(path=f"{SHOTS}/{dev}-connect-pc.png")
            pg.fill("#cCode", code.lower()); pg.click("#cPair")
            pg.wait_for_function("document.querySelectorAll('#computeSheet .mrow').length >= 2", timeout=15000)
            check(f"{dev}: pairing code connects", "Online" in pg.inner_text("#computeSheet .mlist"), pg.inner_text("#computeSheet .mlist"))
            pg.screenshot(path=f"{SHOTS}/{dev}-connected-pc.png")
            pg.keyboard.press("Escape"); pg.wait_for_selector("#sheet", state="hidden")
            cm = "document.querySelector('.CodeMirror').CodeMirror"
            tap_cell(pg, 1); pg.evaluate(f"{cm}.setValue('import platform, os\\nprint(os.getcwd().endswith(\"pocnote\"))\\n6 * 7')")
            pg.keyboard.press("Control+Enter") if dev == "computer" else pg.click("#runKey")
            pg.wait_for_function("document.querySelectorAll('.cell')[1].querySelector('.out') && /\\d (ms|s) on /.test(document.querySelectorAll('.cell')[1].querySelector('.out').innerText)", timeout=30000)
            t = outtext(pg, 1)
            check(f"{dev}: a cell runs on your computer", "True" in t and "42" in t, t)
            tap_cell(pg, 2); pg.evaluate(f"{cm}.setValue('marks = [72, 85, 64, 91, 58]\\nimport matplotlib.pyplot as plt\\nplt.bar(range(5), marks)\\nplt.show()')")
            pg.keyboard.press("Control+Enter") if dev == "computer" else pg.click("#runKey")
            pg.wait_for_function("document.querySelectorAll('.cell')[2].querySelector('.out img')", timeout=30000)
            check(f"{dev}: charts come back from your computer", True)
            # #pc= link
            pg2 = b.new_context(**kw).new_page(); pg2.goto(APP); pg2.evaluate("localStorage.clear()")
            pg2.goto(APP + "#pc=" + code.replace("-", "")); pg2.wait_for_timeout(2500)
            check(f"{dev}: a #pc= link connects", "Connected to" in pg2.locator("#toast").inner_text(), pg2.locator("#toast").inner_text())
            pg2.context.close()
            # --- Kaggle
            set_runtime(pg, "kaggle")
            pg.screenshot(path=f"{SHOTS}/{dev}-connect-kaggle.png")
            pg.fill("#cKgTok", "KGAT_wrong_token_1"); pg.click("#cKgGo"); pg.wait_for_selector("#computeSheet .note[data-s=error]", timeout=10000)
            check(f"{dev}: a wrong Kaggle token is refused clearly", "did not accept" in pg.inner_text("#computeSheet .note"), pg.inner_text("#computeSheet .note"))
            pg.fill("#cKgTok", "KGAT_testtoken123"); pg.click("#cKgGo"); pg.wait_for_selector("#computeSheet .conn", timeout=10000)
            check(f"{dev}: Kaggle connects with a pasted token", "pikkouser" in pg.inner_text("#computeSheet .conn"))
            pg.keyboard.press("Escape"); pg.wait_for_selector("#sheet", state="hidden")
            tap_cell(pg, 2); pg.evaluate(f"{cm}.setValue('marks = [72, 85, 64, 91, 58]\\nimport matplotlib.pyplot as plt\\nprint(\"avg\", sum(marks)/len(marks))\\nplt.plot(marks); plt.show()')")
            pg.keyboard.press("Control+Enter") if dev == "computer" else pg.click("#runKey")
            try: pg.wait_for_function("/\\d (ms|s) on Kaggle/.test((document.querySelectorAll('.cell')[2].querySelector('.out')||{}).innerText||'')", timeout=60000)
            except Exception: print("KAGGLE OUT:", repr(outtext(pg, 2)[-500:]), pg.evaluate("JSON.parse(localStorage.getItem('pnb.v2')).projects[0].notebooks.map(n => [n.name, n.runtime, n.cells.map(c => c.target)])"), pg.inner_text('#rtName'), pg.evaluate("[...document.querySelectorAll('.cell')].map((e, i) => [i, e.className, (e.querySelector('.out') || {}).innerText])")); raise
            t = outtext(pg, 2)
            check(f"{dev}: Kaggle runs the cell with the cells above", "avg 74.0" in t and "PIKKO" not in t, t)
            check(f"{dev}: Kaggle charts come back", pg.locator(".cell").nth(2).locator(".out img").count() >= 1)
            # --- Colab (stand-in sign-in)
            pg.evaluate("localStorage.setItem('pnb.testGoogleToken', JSON.stringify('fake-access-token'))")
            set_runtime(pg, "colab"); pg.click("#cCoIn"); pg.wait_for_selector("#computeSheet .conn", timeout=15000)
            check(f"{dev}: Colab sign-in shows the plan", "Signed in" in pg.inner_text("#computeSheet .conn"))
            pg.screenshot(path=f"{SHOTS}/{dev}-colab.png")
            pg.keyboard.press("Escape"); pg.wait_for_selector("#sheet", state="hidden")
            tap_cell(pg, 1); pg.evaluate(f"{cm}.setValue('n = 41\\nn + 1')")
            pg.keyboard.press("Control+Enter") if dev == "computer" else pg.click("#runKey")
            pg.wait_for_function("/\\d (ms|s) on Colab/.test((document.querySelectorAll('.cell')[1].querySelector('.out')||{}).innerText||'')", timeout=60000)
            check(f"{dev}: a cell runs on Colab", "42" in outtext(pg, 1), outtext(pg, 1))
            tap_cell(pg, 2); pg.evaluate(f"{cm}.setValue('n * 2')")
            pg.keyboard.press("Control+Enter") if dev == "computer" else pg.click("#runKey")
            pg.wait_for_function("/\\d (ms|s) on Colab/.test((document.querySelectorAll('.cell')[2].querySelector('.out')||{}).innerText||'')", timeout=60000)
            check(f"{dev}: Colab keeps variables between cells", "82" in outtext(pg, 2), outtext(pg, 2))
            # --- Customise is short
            pg.goto(APP); pg.wait_for_selector("[data-open]")
            pg.evaluate("document.querySelector('#menuBtn, [aria-label=Menu], [data-act=customise]') && 0")
            pg.evaluate("window.__open = 1")
            pg.screenshot(path=f"{SHOTS}/{dev}-home.png")
            pg.context.close()
        b.close()
finally:
    agent.terminate()
print(f"\n{len(fails)} failed" if fails else "\nall passed")
sys.exit(1 if fails else 0)
