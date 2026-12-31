"""The built-in coding model on the CPU (wllama, K2-Horizon-0.9B), in the real app.

Needs internet (Hugging Face and jsDelivr). Downloads about 0.67 GB once into the browser profile.
Usage: python ai_test.py [app url] [shots dir]
"""
import os, sys, time
from playwright.sync_api import sync_playwright
APP = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8090/app.html"
SHOTS = sys.argv[2] if len(sys.argv) > 2 else "/tmp/rev"
passed = failed = 0
def check(name, ok, info=""):
    global passed, failed
    if ok: passed += 1; print("  ok  ", name, flush=True)
    else: failed += 1; print("  FAIL", name, str(info)[:400], flush=True)
proxy = os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy")
with sync_playwright() as p:
    ctx = p.chromium.launch_persistent_context("/tmp/pn-ai-profile", viewport={"width": 1280, "height": 900}, ignore_https_errors=True,
                                               proxy={"server": proxy, "bypass": "127.0.0.1,localhost"} if proxy else None)
    pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(APP); pg.wait_for_timeout(1500)
    pg.locator(".card").first.click(); pg.wait_for_selector(".cell.code")
    pg.locator(".cell.code").nth(0).locator("pre").click(); pg.wait_for_selector(".cell.open .aibtn[data-ai]")
    check("AI button shown without a GPU", pg.locator(".cell.open .aibtn[data-ai]").is_visible())
    pg.click(".cell.open .aibtn[data-ai]"); pg.wait_for_timeout(500)
    if pg.locator("[data-aiload]").count():
        check("download offered with its size", "0.67 GB" in pg.inner_text("[data-aiload]"), pg.inner_text("[data-aiload]"))
        t0 = time.time(); pg.click("[data-aiload]")
        pg.wait_for_function("/is ready on this device/.test(document.getElementById('toast').textContent) || /stopped|memory|room/.test((document.getElementById('aiErr')||{}).textContent||'')", timeout=900000)
        print("    model ready in", round(time.time() - t0), "s", flush=True)
        pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
        pg.click(".cell.open .aibtn[data-ai]"); pg.wait_for_timeout(500)
    pg.wait_for_selector("#aiAsk", timeout=10000)
    pg.fill("#aiAsk", "make a list of the squares of 1 to 5 and print it")
    t0 = time.time(); pg.click("[data-act=write]")
    pg.wait_for_selector("#aiReplace", timeout=600000)
    code = pg.inner_text(".aicode")
    print("    wrote in", round(time.time() - t0), "s:\n" + code, flush=True)
    check("Write code gives Python", "print" in code and ("**" in code or "*" in code), code)
    pg.screenshot(path=f"{SHOTS}/ai-write.png")
    pg.click("#aiReplace"); pg.wait_for_timeout(400)
    pg.locator(".cell.code").nth(0).locator("[data-run]").click()
    pg.wait_for_function("/(ms|s) (in this browser|on )/.test(document.querySelector('.cell.code .out').innerText)", timeout=120000)
    out = pg.inner_text(".cell.code .out")
    check("the AI's code runs", "[1, 4, 9, 16, 25]" in out, out)
    # complete at the cursor (fill in the middle)
    pg.locator(".cell.code").nth(0).locator(".CodeMirror, pre").first.click(); pg.wait_for_selector(".cell.open .CodeMirror")
    pg.evaluate("(() => { const cm = document.querySelector('.cell.open .CodeMirror').CodeMirror; cm.setValue('def mean(xs):\\n    \\n\\nprint(mean([1, 2, 3]))'); cm.focus(); cm.setCursor({line: 1, ch: 4}); })()")
    t0 = time.time(); pg.keyboard.press("Control+Space")
    pg.wait_for_selector(".cell.open .cm-ghost", timeout=300000)
    pg.keyboard.press("Tab"); pg.wait_for_timeout(300)
    v = pg.evaluate("document.querySelector('.cell.open .CodeMirror').CodeMirror.getValue()")
    print("    completed in", round(time.time() - t0), "s:", repr(v), flush=True)
    check("Complete at cursor fills in the body", "return" in v and "len(xs)" in v, v)
    check("no page errors", not errs, errs[:3])
    ctx.close()
print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
