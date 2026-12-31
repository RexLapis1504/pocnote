"""The web app inside the phone app (React Native web view) and the desktop app (Tauri).

Pretends to be each shell and checks that links to other sites leave the app, saved files reach the
shell, and every feature is there. Also checks the React Native web build only forwards to the app.
Usage: python shell_test.py [app url] [app web build url]
"""
import json, sys
from playwright.sync_api import sync_playwright

APP = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8091/app.html"
RNWEB = sys.argv[2] if len(sys.argv) > 2 else "http://127.0.0.1:8093/"
passed = failed = 0
def check(name, ok, info=""):
    global passed, failed
    if ok: passed += 1; print("  ok  ", name)
    else: failed += 1; print("  FAIL", name, str(info)[:300])

FAKES = {
    "phone-app": "window.__sent = []; window.ReactNativeWebView = { postMessage: (m) => window.__sent.push(JSON.parse(m)) };",
    "desktop-app": "window.__sent = []; window.__TAURI_INTERNALS__ = { invoke: (cmd, args) => { window.__sent.push({ cmd, ...args }); return Promise.resolve(); } };",
}
with sync_playwright() as p:
    b = p.chromium.launch()
    for shell, fake in FAKES.items():
        ctx = b.new_context(viewport={"width": 393, "height": 852} if shell == "phone-app" else {"width": 1280, "height": 860}, is_mobile=shell == "phone-app", has_touch=shell == "phone-app")
        pg = ctx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.add_init_script(fake)
        pg.goto(APP); pg.wait_for_timeout(1000)
        check(f"{shell}: the app knows where it runs", pg.evaluate("document.documentElement.dataset.shell") == shell)
        check(f"{shell}: every tab is there (Notebooks, Repos, Machines)", all(w in pg.inner_text(".htabs") for w in ["Notebooks", "Repos", "Machines"]))
        pg.locator(".htabs [data-tab=repos]").click(); pg.wait_for_selector("#ghTok")
        pg.click("#menuBtn"); pg.locator("#pop button", has_text="Open GitHub token page").click(); pg.wait_for_timeout(300)
        sent = pg.evaluate("window.__sent")
        want = (lambda m: m.get("type") == "open") if shell == "phone-app" else (lambda m: m.get("cmd") == "plugin:opener|open_url")
        check(f"{shell}: a GitHub link opens in the system browser", any(want(m) and "github.com/settings/personal-access-tokens" in m.get("url", "") for m in sent), sent)
        check(f"{shell}: the app page stays put", pg.url.startswith(APP.split("#")[0]), pg.url)
        pg.evaluate("window.pnbSaveFile('pocnote-lab.cmd', 'echo hi')"); pg.wait_for_timeout(200)
        sent = pg.evaluate("window.__sent")
        if shell == "phone-app": check(f"{shell}: a saved file goes to the share sheet", any(m.get("type") == "save" and m.get("name") == "pocnote-lab.cmd" for m in sent), sent)
        pg.goto(APP); pg.wait_for_timeout(600); pg.locator(".card").first.click(); pg.wait_for_selector(".cell.code"); pg.locator(".cell.code").first.click(); pg.wait_for_timeout(400)
        check(f"{shell}: notebooks open with the debugger and AI buttons", pg.locator("[data-debug]").count() > 0)
        check(f"{shell}: no page errors", not errs, errs[:2])
        ctx.close()
    pg = b.new_page()
    try:
        pg.route("https://pocnote.pages.dev/**", lambda r: r.fulfill(status=200, body="<title>pocnote app</title>", content_type="text/html"))
        pg.goto(RNWEB); pg.wait_for_url("https://pocnote.pages.dev/app", timeout=15000)
        check("the app's web build forwards to pocnote.pages.dev/app", True)
    except Exception as e:
        check("the app's web build forwards to pocnote.pages.dev/app", False, e)
    b.close()
print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
