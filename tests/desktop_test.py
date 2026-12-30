"""Drive pocnote like a computer user: mouse, physical keyboard, then a finger on a touchscreen PC.
Usage: python3 tests/desktop_test.py APP_URL SHOTS_DIR"""
import sys

from playwright.sync_api import sync_playwright

APP, SHOTS = sys.argv[1], sys.argv[2]
EDITOR = "document.querySelector('.CodeMirror').CodeMirror"
passed = 0


def check(name, cond):
    global passed
    assert cond, name
    passed += 1
    print("ok -", name)


def code(page):
    return page.evaluate(f"{EDITOR}.getValue()")


def cells(page):
    return page.locator(".cell")


with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 1400, "height": 900}, color_scheme="dark")
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(APP)
    page.evaluate("localStorage.clear()")
    page.reload()

    check("computer detected", page.evaluate("document.body.classList.contains('dev-computer')"))
    page.locator("[data-open]").first.click()
    page.wait_for_function("document.getElementById('title').textContent === 'Getting started'")
    check("back arrow says where it goes", page.locator("#back").inner_text().strip() == "Projects")
    page.locator("[data-open]").first.click()
    page.wait_for_selector(".cell")
    check("welcome text speaks keyboard", "Tab" in cells(page).nth(0).inner_text())
    check("back arrow names the project", page.locator("#back").inner_text().strip() == "Getting started")
    check("runtime chip says Auto", page.locator("#rtName").inner_text().startswith("Auto"))

    # Completions come from the running Python, not guesses
    cells(page).nth(1).click()
    page.wait_for_function("document.getElementById('rtDot').dataset.s === 'ready'", timeout=180_000)
    page.keyboard.press("Control+Enter")
    page.wait_for_function("(document.querySelectorAll('.cell')[1].querySelector('.out .meta') || {}).textContent?.includes('in this browser')", timeout=90_000)
    page.evaluate(f"(() => {{ const cm = {EDITOR}; cm.focus(); cm.setCursor(cm.lineCount(), 0); }})()")
    page.keyboard.type("\nfor m", delay=30)
    page.wait_for_timeout(300)
    check("no guessing on ordinary typing", page.locator(".cm-ghost").count() == 0)
    page.keyboard.type(" in marks:\n    pass\nmarks.ap", delay=30)
    page.wait_for_selector(".cm-ghost", timeout=3000)
    check("attributes of a real object after a dot, shown in grey", page.locator(".cm-ghost").all_inner_texts() == ["pend"])
    check("no pop-up list", page.locator(".comp").count() == 0)
    page.screenshot(path=f"{SHOTS}/d1_complete.png")
    check("no swipe strip on a computer", not page.locator("#dock").is_visible() and page.locator("#actions").is_visible())
    page.keyboard.press("Tab")
    check("Tab inserts the name", code(page).endswith("marks.append"))
    page.keyboard.type("\nimport math\nmath.sq", delay=30)
    page.wait_for_selector(".cm-ghost", timeout=3000)
    check("module contents even before running the import", page.locator(".cm-ghost").all_inner_texts() == ["rt"])
    page.keyboard.press("Escape")
    check("Esc hides the grey text", page.locator(".cm-ghost").count() == 0 and page.evaluate(f"{EDITOR}.hasFocus()"))
    page.keyboard.type("\ntotal = 0\nprint(tot", delay=30)
    page.wait_for_selector(".cm-ghost", timeout=3000)
    page.keyboard.press("Tab")
    check("names the notebook defines, and closing brackets", code(page).endswith("print(total)"))
    page.keyboard.press("End")
    page.keyboard.type("\nma", delay=30)
    page.wait_for_selector(".cm-ghost", timeout=3000)
    first = page.locator(".cm-ghost").all_inner_texts()
    page.keyboard.press("Alt+BracketRight"); page.wait_for_timeout(100)
    check("Alt+] shows the next name", page.locator(".cm-ghost").all_inner_texts() != first)
    page.keyboard.press("Enter")
    check("Enter is a new line, never a suggestion", code(page).split("\n")[-2].strip() == "ma")
    page.keyboard.type('s = "ma', delay=30)
    page.wait_for_timeout(300)
    check("nothing inside strings", page.locator(".cm-ghost").count() == 0)
    page.evaluate(f"{EDITOR}.setValue('marks = [72, 85, 64, 91, 58]\\nprint(sum(marks) / len(marks))')")

    # Colab chords
    n = cells(page).count()
    page.keyboard.press("Control+m")
    page.keyboard.press("b")
    check("Ctrl+M B adds a code cell below", cells(page).count() == n + 1 and cells(page).nth(2).get_attribute("class").count("open") == 1)
    page.keyboard.type("print('hi')", delay=10)
    page.keyboard.press("Control+m")
    page.keyboard.press("m")
    check("Ctrl+M M makes it a text cell", page.locator(".cell.open .seg button[aria-pressed=true]").inner_text() == "Text")
    page.keyboard.press("Control+m")
    page.keyboard.press("y")
    check("Ctrl+M Y makes it code again", page.locator(".cell.open .seg button[aria-pressed=true]").inner_text() == "Code")

    # Jupyter command mode
    page.keyboard.press("Escape")
    if page.locator(".cm-ghost").count() == 0 and page.evaluate(f"{EDITOR}.hasFocus()"):
        page.keyboard.press("Escape")  # the first Esc only dismissed a suggestion
    page.wait_for_timeout(250)
    check("Esc leaves the editor but keeps the cell", page.locator(".cell.open").count() == 1 and not page.evaluate(f"{EDITOR}.hasFocus()"))
    page.keyboard.press("d")
    page.keyboard.press("d")
    page.wait_for_timeout(100)
    check("D D deletes the cell", cells(page).count() == n)
    page.keyboard.press("z")
    check("Z brings it back", cells(page).count() == n + 1)
    page.keyboard.press("k")
    check("K selects the cell above", cells(page).nth(1).get_attribute("class").count("open") == 1)
    page.keyboard.press("Shift+Enter")
    page.wait_for_function("(document.querySelectorAll('.cell')[1].querySelector('.out .meta') || {}).textContent?.includes('in this browser')", timeout=90_000)
    check("Shift+Enter runs and moves on", "74.0" in cells(page).nth(1).inner_text() and cells(page).nth(2).get_attribute("class").count("open") == 1)
    check("run meta says in this browser", "in this browser" in cells(page).nth(1).locator(".meta").inner_text())

    # Help sheet
    page.keyboard.press("Escape")
    page.keyboard.press("Control+m")
    page.keyboard.press("h")
    check("Ctrl+M H opens the shortcut list", "Keyboard shortcuts" in page.inner_text("#panel") and "Ctrl+M B" in page.inner_text("#panel"))
    page.screenshot(path=f"{SHOTS}/d2_shortcuts.png")
    page.keyboard.press("Escape")
    page.evaluate("document.getElementById('sheet').hidden = true")

    # Vim
    page.click("#menuBtn")
    page.locator("#pop button", has_text="Customise").click()
    page.locator("#panel button[data-v=vim]").click()
    page.wait_for_function("window.CodeMirror && CodeMirror.Vim", timeout=20_000)
    page.evaluate("document.getElementById('sheet').hidden = true")
    cells(page).nth(1).click()
    page.wait_for_function(f"{EDITOR}.getOption('keyMap') === 'vim'", timeout=10_000)
    page.evaluate(f"(() => {{ const cm = {EDITOR}; cm.focus(); cm.setCursor(0, 0); }})()")
    page.keyboard.press("Escape")
    page.keyboard.type("dd", delay=30)
    check("Vim dd deletes a line", code(page) == "print(sum(marks) / len(marks))")
    page.keyboard.type("u", delay=30)
    check("Vim u undoes", code(page).startswith("marks = "))
    page.screenshot(path=f"{SHOTS}/d3_vim.png")

    # Touchscreen PC: a finger brings back the touch strip
    page.locator("#panel").evaluate("() => 0")
    page.evaluate("""() => {
      const el = document.querySelector('.cell.open');
      el.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }));
    }""")
    page.evaluate(f"{EDITOR}.focus()")
    page.wait_for_timeout(200)
    check("touch on a computer shows the strip and keys", page.locator("#dock").is_visible() and page.locator("#keys").is_visible())
    page.screenshot(path=f"{SHOTS}/d4_touchpc.png")
    page.evaluate("""() => document.body.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse', bubbles: true }))""")
    page.wait_for_timeout(100)
    check("a mouse hides it again", not page.locator("#dock").is_visible())

    check("no page errors", not errors)
    b.close()
print(f"\n{passed} checks passed")
