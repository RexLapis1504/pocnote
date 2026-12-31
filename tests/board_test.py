"""Example projects and the project board.

Templates run as shipped (data analysis with a chart, to-do app with its tests, web page preview with
its CSS and JavaScript, machine learning with numpy). The board: columns, issue keys, quick add,
drag and drop, card details (priority, assignee, labels, to-dos, notes, linked file), filters,
work-in-progress limits, boards for notebook projects, and a board shared through a GitHub repo.
Needs tests/iso_server.py (8091) and tests/fake_github.py (8102).
"""
import json, os, sys, urllib.request
from playwright.sync_api import sync_playwright

APP = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8091/app.html"
SHOTS = sys.argv[2] if len(sys.argv) > 2 else "/tmp/rev"
GH = "http://127.0.0.1:8102"
os.makedirs(SHOTS, exist_ok=True)
passed = failed = 0
def check(name, ok, info=""):
    global passed, failed
    if ok: passed += 1; print("  ok  ", name)
    else: failed += 1; print("  FAIL", name, str(info)[:400])

def run_file(pg, timeout=180000):
    pg.click("#gRun"); pg.wait_for_function("/finished|failed/.test(document.getElementById('gOutT').textContent)", timeout=timeout)
    return pg.inner_text("#gOutT"), pg.inner_text("#gOutP")
def open_file(pg, name):
    pg.locator(f".gf[data-path$='{name}']").first.click(); pg.wait_for_selector(".ged .CodeMirror"); pg.wait_for_timeout(200)
def new_from(pg, tpl, name):
    pg.goto(APP + "#repos"); pg.wait_for_selector("#newLocal"); pg.click("#newLocal"); pg.click(f"[data-tpl={tpl}]")
    pg.fill("#dlgIn", name); pg.click("#dlgOk"); pg.wait_for_selector(".gf")
def board_json(pg):
    return pg.evaluate("(() => { const l = JSON.parse(localStorage.getItem('pnb.local')); const f = JSON.parse(localStorage.getItem('pnb.local.' + l[0].id)); return JSON.parse(f['.pocnote/board.json']); })()")
def drag(pg, card, col):
    a = pg.locator(f".bdcard[data-id='{card}']").bounding_box(); b = pg.locator(f".bdcol[data-col='{col}'] .bdlist").bounding_box()
    pg.mouse.move(a["x"] + a["width"] / 2, a["y"] + a["height"] / 2); pg.mouse.down()
    for i in range(1, 11): pg.mouse.move(a["x"] + (b["x"] + b["width"] / 2 - a["x"]) * i / 10, a["y"] + (b["y"] + 20 - a["y"]) * i / 10); pg.wait_for_timeout(16)
    pg.mouse.up(); pg.wait_for_timeout(400)

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_context(viewport={"width": 1366, "height": 900}).new_page(); errs = []
    pg.on("pageerror", lambda e: None if "sandboxed and lacks the 'allow-same-origin'" in str(e) else errs.append(str(e)))
    pg.add_init_script(f"localStorage.setItem('pnb.ghApi', JSON.stringify('{GH}'))")
    pg.goto(APP); pg.wait_for_timeout(1000)

    # ---------- example: data analysis ----------
    new_from(pg, "data", "Marks")
    names = pg.inner_text("#gList")
    check("the data example has its files", all(f in names for f in ["analysis.py", "plot.py", "marks.csv", "README.md"]), names)
    open_file(pg, "analysis.py"); t, o = run_file(pg)
    check("analysis.py reads the CSV (and skips a missing mark)", "Top student: Eli 268" in o and "science  average  81.6  (from 5 students)" in o, o)
    open_file(pg, "plot.py"); t, o = run_file(pg)
    check("plot.py draws a chart in the output", pg.locator("#gOutI img").count() == 1, (t, o))
    pg.click("#gOutX")

    # ---------- the board ----------
    pg.click("[data-view=board]"); pg.wait_for_selector(".bdcard")
    cols = [c.inner_text().split("\n")[0] for c in pg.locator(".bdcol header").all()]
    check("the board has To do, Doing, Review and Done", cols == ["To do", "Doing", "Review", "Done"], cols)
    check("cards have issue keys", pg.locator(".bdcard[data-id='MARK-1']").count() == 1 or pg.locator(".bdkey").first.inner_text().startswith("M"), pg.locator(".bdkey").first.inner_text())
    key = pg.locator(".bdkey").first.inner_text().split("-")[0]
    check("the Doing column shows its limit", "1/3" in pg.inner_text(".bdcol[data-col=doing] header"), pg.inner_text(".bdcol[data-col=doing] header"))
    pg.fill(".bdcol[data-col=todo] .bdadd input", "Export the report as PDF"); pg.press(".bdcol[data-col=todo] .bdadd input", "Enter"); pg.wait_for_timeout(500)
    new_id = f"{key}-6"
    check("quick add makes a card with the next key", pg.locator(f".bdcard[data-id='{new_id}']").count() == 1)
    drag(pg, new_id, "doing")
    check("dragging moves a card to another column", pg.locator(f".bdcol[data-col=doing] .bdcard[data-id='{new_id}']").count() == 1)
    pg.wait_for_timeout(500); bj = board_json(pg)
    check("the board is saved in .pocnote/board.json", any(c["id"] == new_id and c["col"] == "doing" for c in bj["cards"]), [c["col"] for c in bj["cards"]])
    pg.locator(f".bdcard[data-id='{new_id}']").click(); pg.wait_for_selector(".bdtitle")
    pg.select_option("[data-f=priority]", "highest"); pg.select_option("[data-f=type]", "story"); pg.select_option("[data-f=points]", "5")
    pg.fill("[data-f=who]", "Rex Sunil"); pg.press("[data-f=who]", "Tab")
    pg.fill("[data-f=labels]", "report, pdf"); pg.press("[data-f=labels]", "Tab")
    pg.fill("[data-f=file]", "analysis.py"); pg.press("[data-f=file]", "Tab")
    pg.fill(".bdtodoadd input", "Pick a PDF library"); pg.press(".bdtodoadd input", "Enter")
    pg.fill(".bdtodoadd input", "Add the chart"); pg.press(".bdtodoadd input", "Enter")
    pg.locator(".bdtodo input").first.check()
    pg.fill(".bdnoteadd textarea", "Start with **analysis.py** output."); pg.click(".bdnoteadd button")
    notes = pg.inner_text(".bdnotes")
    check("notes show who wrote them, with Markdown", "Start with analysis.py output." in notes and "Moved from To do to Doing" in notes, notes)
    pg.screenshot(path=f"{SHOTS}/board-card.png")
    pg.keyboard.press("Escape"); pg.wait_for_timeout(500)
    card = pg.inner_text(f".bdcard[data-id='{new_id}']")
    check("the card shows assignee, points, labels and checklist", "RS" in card and "5" in card and "report" in card and "1/2" in card, card)
    pg.fill(".bdq", "pdf"); pg.wait_for_timeout(300)
    check("the filter finds cards by text and label", pg.locator(".bdcard").count() == 1)
    pg.fill(".bdq", ""); pg.locator(".chip.lbl", has_text="chart").click(); pg.wait_for_timeout(200)
    check("label chips filter the board", pg.locator(".bdcard").count() == 1 and "Chart of maths marks" in pg.inner_text(".bdcols"))
    pg.locator(".chip.lbl", has_text="chart").click()
    pg.click("[data-cols]"); pg.wait_for_selector(".bdcoledit"); pg.locator(".bdcoledit [data-cw]").nth(1).fill("1"); pg.click("[data-cdone]"); pg.wait_for_timeout(300)
    check("a column over its limit is flagged", pg.locator(".bdcol[data-col=doing].over").count() == 1)
    pg.screenshot(path=f"{SHOTS}/board.png")
    pg.locator(f".bdcard[data-id='{new_id}']").click(); pg.wait_for_selector("[data-openfile]"); pg.click("[data-openfile]")
    pg.wait_for_selector(".ged .CodeMirror")
    check("a linked file opens from the card", "analysis.py" in pg.inner_text(".gfhead"))

    # ---------- example: to-do app with tests ----------
    new_from(pg, "cli", "Todo")
    pg.click("#gTest"); pg.wait_for_function("/passed|failed/.test(document.getElementById('gOutT').textContent)", timeout=180000)
    check("Run tests runs the unit tests in the browser", "passed" in pg.inner_text("#gOutT") and "Ran 4 tests" in pg.inner_text("#gOutP") and "All tests passed." in pg.inner_text("#gOutP"), pg.inner_text("#gOutP")[-400:])
    pg.locator(".gf[data-path='todo.py']").click(); pg.wait_for_selector(".ged .CodeMirror"); pg.wait_for_timeout(200)
    pg.click("#gFileMore"); pg.locator("#pop button", has_text="Run with arguments").click(); pg.fill("#dlgIn", "add Buy milk"); pg.click("#dlgOk")
    pg.wait_for_function("/finished|failed/.test(document.getElementById('gOutT').textContent) && /Buy milk/.test(document.getElementById('gOutP').textContent)", timeout=60000)
    check("the app runs with arguments", "1. [ ] Buy milk" in pg.inner_text("#gOutP"), pg.inner_text("#gOutP"))

    # ---------- example: web page ----------
    new_from(pg, "web", "Site")
    open_file(pg, "index.html"); pg.click("#gRun"); pg.wait_for_selector("#gOutF iframe"); pg.wait_for_timeout(800)
    fr = [f for f in pg.frames if f != pg.main_frame][-1]
    fr.click("#btn"); fr.click("#btn"); pg.wait_for_timeout(200)
    check("the web preview includes its CSS and JavaScript", fr.inner_text("#n") == "2" and "rgb(55, 118, 171)" in fr.evaluate("getComputedStyle(document.getElementById('btn')).backgroundColor"), fr.inner_text("body"))

    # ---------- example: machine learning ----------
    new_from(pg, "ml", "Houses")
    open_file(pg, "train.py"); t, o = run_file(pg, 300000)
    check("the ML example trains with numpy in the browser", "learned price = 2.9" in o and "never saw" in o, (t, o))

    # ---------- a board for a notebook project ----------
    pg.goto(APP); pg.wait_for_timeout(600); pg.locator(".card").first.click(); pg.wait_for_selector(".cell")
    pid = pg.evaluate("location.hash").split("-")[1]
    pg.goto(APP + f"#p-{pid}"); pg.wait_for_timeout(500)
    pg.locator("#actions button", has_text="Board").click(); pg.wait_for_selector(".bdcols")
    pg.fill(".bdcol[data-col=todo] .bdadd input", "Tidy the welcome notebook"); pg.press(".bdcol[data-col=todo] .bdadd input", "Enter"); pg.wait_for_timeout(600)
    saved = pg.evaluate(f"JSON.parse(localStorage.getItem('pnb.v2')).projects.find((x) => x.id === '{pid}').board")
    check("notebook projects have a board too", saved and saved["cards"][0]["title"] == "Tidy the welcome notebook", saved)

    # ---------- a board shared through a GitHub repo ----------
    pg.goto(APP + "#repos"); pg.wait_for_selector("#ghTok"); pg.fill("#ghTok", "ghp_test"); pg.click("#ghGo"); pg.wait_for_selector("[data-route]")
    pg.locator("[data-route]").first.click(); pg.wait_for_selector(".gf")
    pg.click("[data-view=board]"); pg.wait_for_selector(".bdcols")
    pg.fill(".bdcol[data-col=todo] .bdadd input", "Write the release notes"); pg.press(".bdcol[data-col=todo] .bdadd input", "Enter"); pg.wait_for_timeout(600)
    check("a repo board change becomes a change to push", "(1)" in pg.inner_text("#gPush"))
    pg.click("#gPush"); pg.fill("#dlgIn", "Add the project board"); pg.click("#dlgOk")
    try: pg.wait_for_function("/Pushed 1 file/.test(document.getElementById('toast').textContent)", timeout=20000)
    except Exception: print("    toast:", pg.evaluate("document.getElementById('toast').textContent"), errs[-2:])
    st = json.load(urllib.request.urlopen(GH + "/__state"))
    bd = json.loads(st["files"].get(".pocnote/board.json", "{}"))
    check("the board is pushed to the repo for the whole team", any(c["title"] == "Write the release notes" for c in bd.get("cards", [])), list(st["files"]))
    check("no page errors", not errs, errs[:3])

    # ---------- phone: the board scrolls sideways and opens cards ----------
    ph = b.new_context(viewport={"width": 393, "height": 852}, is_mobile=True, has_touch=True).new_page()
    ph.goto(APP + "#repos"); ph.wait_for_selector("#newLocal"); ph.click("#newLocal"); ph.click("[data-tpl=game]"); ph.fill("#dlgIn", "Game"); ph.click("#dlgOk"); ph.wait_for_selector(".gf, .ged")
    ph.click("[data-view=board]"); ph.wait_for_selector(".bdcard"); ph.locator(".bdcard").first.tap(); ph.wait_for_selector(".bdtitle")
    check("phone: tapping a card opens it", ph.locator(".bdtitle").is_visible())
    ph.keyboard.press("Escape"); ph.wait_for_timeout(300); ph.screenshot(path=f"{SHOTS}/board-phone.png")
    b.close()
print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
