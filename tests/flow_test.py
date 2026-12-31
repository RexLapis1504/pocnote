"""End-to-end flows: the #pc= link from pocnote on a computer, running there, adding cells,
AI through the PC and straight from an AI service, and the phone's press-and-hold menu.
Usage: python3 tests/flow_test.py APP_URL AI_SERVICE_URL SHOTS_DIR  (relay on :8787)"""
import sys
from urllib.parse import quote

from playwright.sync_api import sync_playwright

APP, AIURL, SHOTS = sys.argv[1:4]
import os, subprocess, tempfile
_home = tempfile.mkdtemp()
agent = subprocess.Popen([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "web", "pocnote.py")],
                         env=dict(os.environ, HOME=_home, POCNOTE_RELAY="ws://127.0.0.1:8787", POCNOTE_LLM=AIURL, POCNOTE_LLM_KEY="test-key"),
                         stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
CODE = None
for _ in range(40):
    _l = agent.stdout.readline()
    if "Pairing code:" in _l: CODE = _l.split(":", 1)[1].strip().replace("-", "")
    if "Connected to the pocnote relay" in _l: break
EDITOR = "document.querySelector('.CodeMirror').CodeMirror"
passed = 0


def check(name, cond):
    global passed
    assert cond, name
    passed += 1
    print("ok -", name)


def open_welcome(page):
    page.locator("[data-open]").first.click()
    page.wait_for_function("document.getElementById('title').textContent === 'Getting started'")
    page.locator("[data-open]").first.click()
    page.wait_for_selector(".cell")


with sync_playwright() as p:
    b = p.chromium.launch()

    # --- Phone without a PC: clear message instead of a cryptic error ---
    ph = b.new_context(viewport={"width": 393, "height": 852}, has_touch=True, is_mobile=True)
    page = ph.new_page()
    page.goto(APP)
    page.evaluate("localStorage.clear()")
    page.reload()
    open_welcome(page)
    page.locator(".cell").nth(4).click()
    page.click("#runKey")
    page.wait_for_function("document.querySelectorAll('.cell')[4].querySelector('.out .meta')", timeout=20_000)
    msg = page.locator(".cell").nth(4).locator(".out").inner_text()
    check("phone without a machine says how to set it up", "Add a machine under Where code runs" in msg)
    page.evaluate("document.activeElement && document.activeElement.blur()")
    page.locator("#back").click()
    page.wait_for_function("document.getElementById('title').textContent === 'Getting started'")
    page.locator("[data-open]").first.click()
    page.wait_for_selector(".cell")
    # press and hold a closed cell
    page.evaluate("""() => {
      const el = document.querySelectorAll('.cell')[2].querySelector('pre');
      const r = el.getBoundingClientRect(); const o = { pointerType: 'touch', bubbles: true, clientX: r.x + 20, clientY: r.y + 10 };
      el.dispatchEvent(new PointerEvent('pointerdown', o));
    }""")
    page.wait_for_timeout(700)
    check("press and hold opens the cell menu", page.locator("#pop").is_visible() and "Add code cell below" in page.inner_text("#pop"))
    n = page.locator(".cell").count()
    page.locator("#pop button", has_text="Add code cell below").click()
    check("hold menu adds a cell below", page.locator(".cell").count() == n + 1 and page.locator(".cell").nth(3).get_attribute("class").count("open") == 1)
    page.screenshot(path=f"{SHOTS}/f1_phone_insert.png")
    check("insert bar under the open cell", page.locator(".ins.show").count() == 1 and page.locator(".ins.end").count() == 1)
    ph.close()

    # --- Computer: the #pc= link connects in one step ---
    ctx = b.new_context(viewport={"width": 1280, "height": 860}, color_scheme="dark")
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(APP)
    page.evaluate("localStorage.clear(); localStorage.setItem('pnb.prefs', JSON.stringify({ aiVia: 'pc', aiMigrated: 1 }))")
    page.goto(f"{APP}#pc={CODE}")
    page.wait_for_function("document.getElementById('toast') && /Connected to/.test(document.getElementById('toast').textContent)", timeout=20_000)
    check("#pc= link connects and is removed from the address", "#pc" not in page.url)
    check("pairing code saved", page.evaluate("JSON.parse(localStorage.getItem('pnb.prefs')).pcCode") == CODE)
    # use the AI model on the computer (the built-in one needs WebGPU, which this test browser lacks)
    page.evaluate("(() => { const p = JSON.parse(localStorage.getItem('pnb.prefs')); p.aiVia = 'pc'; localStorage.setItem('pnb.prefs', JSON.stringify(p)); })()")
    page.reload(); page.wait_for_timeout(1500)
    open_welcome(page)
    page.click("#runtime"); page.evaluate("document.querySelectorAll('#computeSheet details').forEach((d) => { d.open = true; })")
    page.locator("#computeSheet [data-rt=pc]").click(); page.keyboard.press("Escape"); page.wait_for_timeout(300)
    page.locator(".cell").nth(4).click()
    page.evaluate("document.querySelector('.CodeMirror').CodeMirror.setValue('total = sum(i * i for i in range(10_000_000))\\nprint(total)')")
    page.keyboard.press("Control+Enter")
    page.wait_for_function("/\\d (ms|s) on /.test((document.querySelectorAll('.cell')[4].querySelector('.out .meta') || {}).textContent || '')", timeout=60_000)
    check("computer cell runs on the computer", "333333283333335000000" in page.locator(".cell").nth(4).locator(".out").inner_text())

    # insert bar adds a text cell under the open one
    page.locator(".cell").nth(1).click()
    page.locator(".ins.show button[data-add=text]").click()
    check("+ Text adds a text cell below the open one", page.locator(".cell").nth(2).get_attribute("class").count("open") == 1
          and page.locator(".cell.open .seg button[aria-pressed=true]").inner_text() == "Text")
    page.keyboard.press("Escape")

    # AI through a model on your computer
    page.locator(".cell").nth(1).click()
    check("AI button on the open code cell", page.locator(".cell.open .aibtn[data-ai]").is_visible())
    page.locator(".cell.open .aibtn[data-ai]").click()
    check("AI sheet is ready through the computer", page.locator("#aiAsk").is_visible())
    page.fill("#aiAsk", "print the square root of 16")
    page.locator("#panel [data-act=write]").click()
    page.wait_for_selector("#aiOut .aicode", timeout=15_000)
    page.wait_for_function("/math\\.sqrt\\(16\\)/.test(document.getElementById('aiOut').innerText)", timeout=15_000)
    check("Write code shows the proposed code", "math.sqrt(16)" in page.inner_text("#aiOut"))
    page.screenshot(path=f"{SHOTS}/f2_ai_write.png")
    page.locator("#aiReplace").click()
    check("Replace cell puts it in the cell", "math.sqrt(16)" in page.evaluate(f"{EDITOR}.getValue()"))
    page.locator(".cell.open .aibtn[data-ai]").click()
    page.locator("#panel [data-act=explain]").click()
    page.wait_for_selector("#aiOut .aimd", timeout=15_000)
    page.wait_for_function("/adds up the marks/.test(document.getElementById('aiOut').innerText)", timeout=15_000)
    check("Explain answers in plain words", "adds up the marks" in page.inner_text("#aiOut"))
    page.locator("#aiAddText").click()
    check("explanation added as a text cell", "adds up the marks" in page.locator(".cell").nth(2).inner_text())

    # Fix error, then the AI service mode
    page.locator(".cell").nth(1).click()
    page.evaluate(f"{EDITOR}.setValue('1/0')")
    page.keyboard.press("Control+Enter") if page.evaluate(f"{EDITOR}.hasFocus()") else page.locator("#actions .primary").click()
    page.wait_for_function("(document.querySelectorAll('.cell')[1].querySelector('.out') || {}).innerText?.includes('ZeroDivisionError')", timeout=60_000)
    page.locator(".cell.open .aibtn[data-ai]").click()
    check("Fix error offered after a failed run", page.locator("#panel [data-act=fix]").is_visible())
    page.locator("#panel [data-act=fix]").click()
    page.wait_for_selector("#aiOut .aicode", timeout=15_000)
    check("Fix error proposes corrected code", "print('fixed')" in page.inner_text("#aiOut"))
    page.locator("#panel summary", has_text="AI settings").click()
    page.locator("#panel [data-aik=aiVia][data-v=direct]").click()
    page.fill("#panel [data-aif=aiUrl]", AIURL)
    page.fill("#panel [data-aif=aiModel]", "fake-coder")
    page.fill("#panel [data-aif=aiKey]", "test-key")
    page.locator("#panel [data-aitest]").click()
    page.wait_for_function("/Working|answered|reach/.test(document.getElementById('aiState').textContent)", timeout=15_000)
    check("AI service mode works from the browser", "Working" in page.inner_text("#aiState"))
    page.screenshot(path=f"{SHOTS}/f3_ai_service.png")

    check("no page errors", not errors)
    b.close()
agent.terminate()
print(f"\n{passed} checks passed")
