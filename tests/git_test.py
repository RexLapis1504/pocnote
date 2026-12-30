"""pocnote's Git workspace against a stand-in GitHub (tests/fake_github.py on port 8102).

Connect, browse, edit, commit and push, pull a remote change, resolve a clash,
run a file in a notebook and save it back. Usage: python git_test.py [app url] [shots dir]
"""
import json, os, sys, urllib.request
from playwright.sync_api import sync_playwright

APP = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8090/app.html"
SHOTS = sys.argv[2] if len(sys.argv) > 2 else "/tmp/rev"
GH = "http://127.0.0.1:8102"
os.makedirs(SHOTS, exist_ok=True)
passed = failed = 0
def check(name, ok, info=""):
    global passed, failed
    if ok: passed += 1; print("  ok  ", name)
    else: failed += 1; print("  FAIL", name, str(info)[:300])
def state(): return json.load(urllib.request.urlopen(GH + "/__state"))
def remote_push(files, msg="Remote change"):
    req = urllib.request.Request(GH + "/__push", data=json.dumps({"files": files, "message": msg}).encode(), headers={"Content-Type": "application/json"})
    urllib.request.urlopen(req).read()

with sync_playwright() as p:
    b = p.chromium.launch()
    for dev, kw in [("computer", dict(viewport={"width": 1280, "height": 860})), ("phone", dict(viewport={"width": 393, "height": 852}, is_mobile=True, has_touch=True))]:
        pg = b.new_context(**kw).new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.add_init_script(f"localStorage.setItem('pnb.ghApi', JSON.stringify('{GH}'))")
        pg.goto(APP); pg.wait_for_timeout(800)
        check(f"{dev}: home shows Notebooks, Repos and Machines", all(w in pg.inner_text(".htabs") for w in ["Notebooks", "Repos", "Machines"]))
        pg.locator(".htabs [data-tab=repos]").click(); pg.wait_for_selector("#ghTok")
        pg.fill("#ghTok", "wrong"); pg.click("#ghGo"); pg.wait_for_selector("#ghErr:not([hidden])")
        check(f"{dev}: a wrong token is refused clearly", "did not accept the token" in pg.inner_text("#ghErr"))
        pg.fill("#ghTok", "ghp_test"); pg.click("#ghGo"); pg.wait_for_selector("[data-repo]")
        check(f"{dev}: repositories listed", "demo" in pg.inner_text("#repoList"))
        pg.locator("[data-repo]").first.click(); pg.wait_for_selector(".gf")
        check(f"{dev}: file tree shown", "app.py" in pg.inner_text("#gList") and "README.md" in pg.inner_text("#gList"))
        pg.screenshot(path=f"{SHOTS}/{dev}-git-repo.png")
        pg.locator(".gf", has_text="app.py").click(); pg.wait_for_selector(".ged .CodeMirror")
        check(f"{dev}: file opens in the editor", "print(" in pg.evaluate("document.querySelector('.ged .CodeMirror').CodeMirror.getValue()"))
        mine = f"print('hello from {dev}')\n"
        pg.evaluate(f"document.querySelector('.ged .CodeMirror').CodeMirror.setValue({json.dumps(mine)})"); pg.wait_for_timeout(500)
        check(f"{dev}: the push button counts changes", "(1)" in pg.inner_text("#gPush"))
        pg.screenshot(path=f"{SHOTS}/{dev}-git-edit.png")
        pg.click("#gPush"); pg.wait_for_selector("#dlgIn"); pg.click("#dlgOk")
        pg.wait_for_function("/Pushed 1 file/.test(document.getElementById('toast').textContent)", timeout=15000)
        check(f"{dev}: commit and push reaches GitHub", state()["files"]["src/app.py"] == mine, state()["files"])
        remote_push({"README.md": f"# Demo\nEdited elsewhere ({dev})\n"})
        if dev == "phone" and pg.locator("#gBack").is_visible(): pg.click("#gBack")
        pg.click("#gPull"); pg.wait_for_function("/Pulled 1 new commit/.test(document.getElementById('toast').textContent)", timeout=15000)
        pg.locator(".gf", has_text="README.md").click(); pg.wait_for_selector(".ged .CodeMirror"); pg.wait_for_timeout(300)
        check(f"{dev}: pull brings the remote change", "Edited elsewhere" in pg.evaluate("document.querySelector('.ged .CodeMirror').CodeMirror.getValue()"))
        # a clash: both sides change app.py
        if dev == "phone": pg.click("#gBack")
        pg.locator(".gf", has_text="app.py").click(); pg.wait_for_selector(".ged .CodeMirror"); pg.wait_for_timeout(300)
        pg.evaluate("document.querySelector('.ged .CodeMirror').CodeMirror.setValue('print(\"mine\")\\n')"); pg.wait_for_timeout(400)
        remote_push({"src/app.py": "print('theirs')\n"})
        if dev == "phone": pg.click("#gBack")
        pg.click("#gPull"); pg.wait_for_function("/choose which version/.test(document.getElementById('toast').textContent)", timeout=15000)
        check(f"{dev}: a clash is flagged on the file", pg.locator(".gf.conflict").count() == 1)
        pg.locator(".gf.conflict").click(); pg.wait_for_selector("#gMine"); pg.click("#gMine")
        pg.click("#gPush"); pg.wait_for_selector("#dlgIn"); pg.click("#dlgOk")
        pg.wait_for_function("/Pushed 1 file/.test(document.getElementById('toast').textContent)", timeout=15000)
        check(f"{dev}: keeping mine and pushing wins the clash", state()["files"]["src/app.py"] == 'print("mine")\n', state()["files"]["src/app.py"])
        # run a file in a notebook, then save it back
        if dev == "phone" and pg.locator("#gBack").is_visible(): pg.click("#gBack")
        pg.locator(".gf", has_text="app.py").click(); pg.wait_for_selector("#gNb"); pg.click("#gNb"); pg.wait_for_selector(".cell.code")
        check(f"{dev}: a .py file opens as a notebook", 'print("mine")' in pg.inner_text(".cell.code"))
        pg.locator(".cell.code").first.locator("[data-run]").click()
        pg.wait_for_function("/(ms|s) (in this browser|on Phone|on )/.test((document.querySelector('.cell.code .out') || {}).innerText || '')", timeout=120000)
        check(f"{dev}: the file runs", "mine" in pg.inner_text(".cell.code .out"))
        pg.locator(".cell.code").first.locator("pre").click() if pg.locator(".cell.code pre").count() else None
        pg.wait_for_selector(".cell.open .CodeMirror")
        pg.evaluate("document.querySelector('.cell.open .CodeMirror').CodeMirror.setValue('print(\"from the notebook\")')")
        pg.keyboard.press("Escape"); pg.keyboard.press("Escape")
        pg.click("#menuBtn"); pg.locator("#pop button", has_text="Save to repo").click()
        pg.wait_for_selector("#gPush"); pg.wait_for_timeout(500)
        check(f"{dev}: Save to repo puts the edit in the changes", "(1)" in pg.inner_text("#gPush"), pg.inner_text("#gPush"))
        pg.click("#gPush"); pg.wait_for_selector("#dlgIn"); pg.click("#dlgOk")
        pg.wait_for_function("/Pushed 1 file/.test(document.getElementById('toast').textContent)", timeout=15000)
        check(f"{dev}: the notebook edit is pushed", "from the notebook" in state()["files"]["src/app.py"])
        check(f"{dev}: no page errors", not errs, errs[:3])
        pg.context.close()
    b.close()
print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
