"""Drive the app like a phone user. The app is served from its own origin (as on Cloudflare)
(Connecting a computer, Kaggle and Colab is covered by connect_ui_test.py.)

Usage: python3 ui_test.py <app_url> <screenshot_dir>
"""
import json
import sys

from playwright.sync_api import sync_playwright

APP, SHOTS = sys.argv[1], sys.argv[2]
ok = 0


def check(name, cond):
    global ok
    assert cond, name
    ok += 1
    print("ok -", name)


def swipe(page, dx, dy):
    box = page.locator("#bar").bounding_box()
    x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x + dx / 2, y + dy / 2, steps=4)
    page.mouse.move(x + dx, y + dy, steps=4)
    page.mouse.up()
    page.wait_for_timeout(150)


EDITOR = "document.querySelector('.cell.open .CodeMirror').CodeMirror"


def code(page):
    return page.evaluate(f"{EDITOR}.getValue()")


def to_end(page):
    page.evaluate(f"(() => {{ const cm = {EDITOR}; cm.focus(); cm.setCursor(cm.lineCount(), 0); }})()")


def cell(page, i):
    return page.locator(".cell").nth(i)


with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 393, "height": 852}, device_scale_factor=2, has_touch=True, is_mobile=True)
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(APP)
    page.evaluate("localStorage.clear(); localStorage.setItem('pnb.prefs', JSON.stringify({logging: true, aiVia: 'direct', aiUrl: 'http://127.0.0.1:8000/v1', aiModel: 'test', aiKey: 'test-key'}))")
    page.reload()

    # Projects > notebooks > cells
    check("home lists the starter project", page.locator(".row b").first.inner_text() == "Getting started")
    page.screenshot(path=f"{SHOTS}/1_home_light.png")
    page.locator("[data-open]").first.click()
    page.wait_for_function("document.getElementById('title').textContent === 'Getting started'")
    check("project lists its notebook", page.locator("#title").inner_text() == "Getting started" and "Welcome" in page.inner_text("#view"))
    page.locator("[data-open]").first.click()
    page.wait_for_selector(".cell")
    check("notebook opened with five cells", page.locator(".cell").count() == 5)
    check("text cell rendered as formatted text", page.locator(".cell .md h1").first.inner_text() == "Welcome to pocnote" and page.locator(".cell .md li").count() == 4)
    check("no cell open and no editor at first", page.locator(".cell.open").count() == 0 and page.locator(".CodeMirror").count() == 0)
    check("bottom action says Run all", "Run all" in page.inner_text("#actions"))

    # One cell open at a time
    cell(page, 1).click()
    check("tapping a cell opens it", page.locator(".cell.open").count() == 1 and page.locator(".CodeMirror").count() == 1)
    cell(page, 2).click()
    check("opening another cell closes the first", page.locator(".cell.open").count() == 1 and cell(page, 2).get_attribute("class").count("open") == 1)
    cell(page, 1).click()

    # Completions as tappable words above the keyboard (after a run, from the live Python)
    page.wait_for_function("document.getElementById('rtDot').dataset.s === 'ready'", timeout=180_000)
    page.click("#runKey")
    page.wait_for_function("document.querySelectorAll('.cell')[1].querySelector('.out .meta')", timeout=60_000)
    cell(page, 1).click()
    to_end(page)
    page.keyboard.type("\nfor m", delay=30)
    page.wait_for_timeout(300)
    check("dock shows while editing", page.locator("#dock").is_visible() and not page.locator("#actions").is_visible())
    check("no guessing on ordinary typing", page.locator("#chips").is_hidden() and page.locator(".cm-ghost").count() == 0)
    page.keyboard.type(" in marks:\nmarks.co", delay=30)
    page.wait_for_selector("#chips:not([hidden]) button", timeout=3000)
    check("attribute words offered above the keyboard", "count" in page.inner_text("#chips") and page.locator(".comp").count() == 0)
    page.screenshot(path=f"{SHOTS}/2_editing_light.png")
    page.locator("#chips button", has_text="count").click()
    check("tapping a word inserts it", code(page).endswith("marks.count"))
    page.keyboard.type("\nprint(ma", delay=30)
    page.wait_for_selector("#chips:not([hidden]) button", timeout=3000)
    swipe(page, 90, 0)
    check("swipe right takes the first word; brackets close themselves", code(page).endswith("marks.count\n    print(marks)"))
    page.evaluate(f"{EDITOR}.setValue('marks = [72, 85, 64, 91, 58]\\nprint(sum(marks) / len(marks))')")

    # Run on the phone
    page.wait_for_function("document.getElementById('rtDot').dataset.s === 'ready'", timeout=180_000)
    page.click("#runKey")
    page.wait_for_function("document.querySelectorAll('.cell')[1].querySelector('.out .meta')", timeout=60_000)
    check("phone run output", "74.0" in cell(page, 1).locator(".out").inner_text())
    cell(page, 2).click()
    page.click("#runKey")
    page.wait_for_function("document.querySelectorAll('.cell')[2].querySelector('.out .meta')", timeout=180_000)
    check("plot drawn on the phone", cell(page, 2).locator(".out img").count() == 1)

    # A cell that needs a machine (it imports torch), before any machine is connected
    check("the notebook runs on Auto", "Auto" in page.inner_text("#rtName"))
    cell(page, 4).click()
    page.click("#runKey")
    page.wait_for_function("document.querySelectorAll('.cell')[4].querySelector('.out .meta')", timeout=60_000)
    check("no machine yet: says what to do", "Add a machine under Where code runs" in cell(page, 4).locator(".out").inner_text())

    # AI from a comment
    to_end(page)
    page.keyboard.type("\n# say the key is fine", delay=10)
    swipe(page, 0, 70)
    page.wait_for_function("document.getElementById('tier').textContent === 'AI'", timeout=20_000)
    swipe(page, 90, 0)
    check("AI code accepted under the comment", code(page).endswith("# say the key is fine\nprint('key ok')"))

    # Text cell: edit, then Run renders and closes it
    cell(page, 0).click()
    to_end(page)
    page.keyboard.type("\n\n- one **bold** point", delay=5)
    page.click("#runKey")
    check("text cell renders Markdown and closes", cell(page, 0).locator(".md strong").last.inner_text() == "bold" and page.locator(".cell.open").count() == 0)

    # Add a cell from the thumb zone
    page.locator("#actions button").first.click()
    page.locator("#pop button", has_text="Text cell").click()
    check("new text cell added and open", page.locator(".cell").count() == 6 and page.locator(".cell.open .seg button[aria-pressed=true]").inner_text() == "Text")
    page.keyboard.press("Escape")
    page.evaluate("document.activeElement && document.activeElement.blur()")

    # Compute sheet
    page.click("#runtime")
    page.evaluate("document.querySelectorAll('#computeSheet details').forEach((d) => { d.open = true; })")
    check("compute sheet lists Auto, this phone, machines, Kaggle, Colab", all(w in page.inner_text("#panel") for w in ["Auto", "This phone", "Only my machines", "Google Colab", "Kaggle"]))
    check("adding a machine is one command, with a code as a fallback", page.locator("#cCmd").is_visible() and page.locator("#cCode").is_visible() and "." in page.inner_text("#cCmd"))
    page.locator("[data-rt=auto]").click()
    page.keyboard.press('Escape')  # tap the backdrop

    # Customise: true black
    page.click("#menuBtn")
    page.locator("#pop button", has_text="Customise").click()
    page.locator("[data-k=ui][data-v=black]").click()
    bg = page.evaluate("getComputedStyle(document.body).backgroundColor")
    check("Black theme is true black", bg == "rgb(0, 0, 0)")
    page.locator(".setrow summary", has_text="More").click()
    page.locator("[data-key='{']").click()
    check("key row is customisable", "{" in page.inner_text("#keys"))
    page.screenshot(path=f"{SHOTS}/5_customise_black.png")
    page.keyboard.press('Escape')
    page.evaluate("window.scrollTo(0, 0)")
    page.screenshot(path=f"{SHOTS}/3_notebook_black.png")
    cell(page, 1).click()
    to_end(page)
    page.keyboard.type("\npri", delay=20)
    page.wait_for_timeout(200)
    page.screenshot(path=f"{SHOTS}/4_editing_black.png")
    page.evaluate(f"{EDITOR}.undo(); {EDITOR}.undo()")
    page.evaluate("document.activeElement && document.activeElement.blur()")
    page.click("#runtime")
    page.screenshot(path=f"{SHOTS}/6_compute_black.png")
    page.keyboard.press('Escape')

    # Export and import .ipynb
    with page.expect_download() as dl:
        page.click("#menuBtn")
        page.locator("#pop button", has_text="Export .ipynb").click()
    nb = json.loads(open(dl.value.path()).read())
    check("export is a valid notebook", nb["nbformat"] == 4 and [c["cell_type"] for c in nb["cells"]][:2] == ["markdown", "code"])
    page.click("#back")
    page.wait_for_selector("#view .card, #view .row")
    open("/tmp/imp.ipynb", "w").write(json.dumps({"nbformat": 4, "nbformat_minor": 5, "metadata": {}, "cells": [
        {"cell_type": "markdown", "metadata": {}, "source": ["# From Colab"]},
        {"cell_type": "code", "metadata": {}, "source": ["x = 1\n", "x + 1"], "outputs": [], "execution_count": None}]}))
    with page.expect_file_chooser() as fc:
        page.locator("#actions button", has_text="Import").click()
    fc.value.set_files("/tmp/imp.ipynb")
    page.wait_for_function("document.getElementById('title').textContent === 'imp'")
    check("import opens the notebook", page.locator(".cell").count() == 2 and page.locator(".cell .md h1").inner_text() == "From Colab")

    # New project through the in-app dialog
    page.click("#back"); page.wait_for_selector("#view .card, #view .row")
    page.click("#back"); page.wait_for_function("document.getElementById('title').textContent === 'pocnote'")
    page.locator("#actions button", has_text="New project").click()
    page.fill("#dlgIn", "Physics")
    page.click("#dlgOk")
    page.wait_for_function("document.getElementById('title').textContent === 'Physics'")
    check("new project created", page.locator("#title").inner_text() == "Physics")
    page.click("#back")
    page.wait_for_function("document.getElementById('title').textContent === 'pocnote'")
    page.screenshot(path=f"{SHOTS}/7_home_black.png")
    check("both projects listed", page.locator(".row").count() == 2)

    log = json.loads(page.evaluate("localStorage.getItem('pnb.log')"))
    check("runs logged without code", len(log) >= 3 and all("code" not in r for r in log))
    check("no page errors", not errors)
    if errors:
        print(errors)
    b.close()
print(f"\n{ok} checks passed")
