"""Member accounts: create with a passkey (Chromium's virtual authenticator), unique handles, sign out
and back in, profile changes, sign in another device with a code, recovery key, Learn progress sync,
the leaderboard, and relay-checked names in a live session.

Needs: tests/iso_server.py (8091) and the relay (8787). Passkeys need a real domain, so the app is
opened at http://localhost:8091 (not 127.0.0.1).
Usage: python account_test.py [app url] [shots dir]
"""
import os, random, re, sys, time
from playwright.sync_api import sync_playwright

APP = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8091/app.html"
SHOTS = sys.argv[2] if len(sys.argv) > 2 else "/tmp/acct"
os.makedirs(SHOTS, exist_ok=True)
passed = failed = 0
def check(name, ok, info=""):
    global passed, failed
    if ok: passed += 1; print("  ok  ", name)
    else: failed += 1; print("  FAIL", name, str(info)[:400])

HANDLE = f"ada{random.randint(10000, 99999)}"

def authenticator(page):
    cdp = page.context.new_cdp_session(page)
    cdp.send("WebAuthn.enable")
    cdp.send("WebAuthn.addVirtualAuthenticator", {"options": {"protocol": "ctap2", "transport": "internal", "hasResidentKey": True, "hasUserVerification": True, "isUserVerified": True, "automaticPresenceSimulation": True}})
    return cdp

def fresh(browser, mobile=False):
    ctx = browser.new_context(viewport={"width": 390, "height": 844} if mobile else {"width": 1280, "height": 860})
    page = ctx.new_page(); errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(APP); page.wait_for_selector("#acctBtn")
    return ctx, page, errs

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    ctx, page, errs = fresh(browser, mobile=True)
    authenticator(page)

    print("create an account")
    page.click("#acctBtn"); page.wait_for_selector("#aHandle")
    page.screenshot(path=f"{SHOTS}/01-signin.png")
    page.fill("#aHandle", "admin"); page.wait_for_function("document.querySelector('#aHandleHint').textContent.includes('reserved')", timeout=5000)
    check("reserved handle refused", page.is_disabled("#aCreate"))
    page.fill("#aHandle", "9bad"); page.wait_for_function("document.querySelector('#aHandleHint').className.includes('bad')", timeout=5000)
    check("bad handle refused", page.is_disabled("#aCreate"))
    page.fill("#aHandle", HANDLE); page.fill("#aName", "Ada Lovelace")
    page.wait_for_function("!document.querySelector('#aCreate').disabled", timeout=5000)
    check("free handle accepted", "is free" in page.inner_text("#aHandleHint"))
    page.click("#aCreate"); page.wait_for_selector("#rKey", timeout=15000)
    key = page.inner_text("#rKey").strip()
    page.screenshot(path=f"{SHOTS}/02-recovery.png")
    check("recovery key shown once", re.fullmatch(r"[A-Z0-9]{5}(-[A-Z0-9]{5}){3}", key) is not None, key)
    page.click("#rDone")
    page.wait_for_function(f"document.querySelector('#acctBtn').title === '@{HANDLE}'", timeout=5000)
    check("top bar shows the member", page.locator("#acctBtn .avatar").inner_text() == "A")

    print("the same handle cannot be taken twice")
    ctx2, page2, errs2 = fresh(browser); authenticator(page2)
    page2.click("#acctBtn"); page2.wait_for_selector("#aHandle")
    page2.fill("#aHandle", HANDLE.upper()); page2.wait_for_function("document.querySelector('#aHandleHint').textContent.includes('taken')", timeout=5000)
    check("taken handle refused (any case)", page2.is_disabled("#aCreate"))
    page2.keyboard.press("Escape")

    print("profile")
    page.click("#acctBtn"); page.wait_for_selector("#pName")
    page.fill("#pName", "Ada L."); page.click(".swatches button:nth-child(3)"); page.click("#pSave")
    page.wait_for_function("document.querySelector('.acctHead h2') && document.querySelector('.acctHead h2').textContent === 'Ada L.'", timeout=5000)
    check("name saved", True)
    page.click("#pBoard"); page.wait_for_function("document.querySelector('#pBoard').getAttribute('aria-checked') === 'true'", timeout=5000)
    check("leaderboard opt-in", True)
    page.screenshot(path=f"{SHOTS}/03-profile.png")

    print("sign in another device with a code")
    page.click("#pDev"); page.wait_for_selector("#pDevCode:not([hidden])")
    code = page.inner_text("#pDevCode").split("\n")[0].replace("-", "").strip()
    check("code made", re.fullmatch(r"[A-Z0-9]{8}", code) is not None, code)
    page2.click("#acctBtn"); page2.wait_for_selector(".acctmore summary")
    page2.click(".acctmore summary"); page2.fill("#aCode", code); page2.click("#aCodeGo")
    page2.wait_for_function(f"document.querySelector('#acctBtn').title === '@{HANDLE}'", timeout=8000)
    check("second device signed in with the code", True)
    # the code works once
    ctx3, page3, _ = fresh(browser)
    page3.click("#acctBtn"); page3.wait_for_selector(".acctmore summary"); page3.click(".acctmore summary"); page3.fill("#aCode", code); page3.click("#aCodeGo")
    page3.wait_for_selector("#aErr:not([hidden])", timeout=5000)
    check("a code works only once", "expired" in page3.inner_text("#aErr"))

    print("recovery key")
    page3.fill("#aRHandle", f"@{HANDLE}"); page3.fill("#aRKey", "AAAAA-BBBBB-CCCCC-DDDDD"); page3.click("#aRGo")
    page3.wait_for_function("document.querySelector('#aErr').textContent.includes('do not match')", timeout=5000)
    check("wrong recovery key refused", True)
    page3.fill("#aRKey", key.lower()); page3.click("#aRGo")
    page3.wait_for_function(f"document.querySelector('#acctBtn').title === '@{HANDLE}'", timeout=8000)
    check("recovery key signs in", True)

    print("Learn progress follows the member")
    page.evaluate("localStorage.setItem('pnb.learn', JSON.stringify({done:{c1:1,c2:1}, xp:60, days:['2026-12-30'], badges:['first'], tries:{}, code:{}}))")
    page.keyboard.press("Escape"); page.click("#acctBtn"); page.wait_for_selector("#pOut"); page.click("#pOut")
    page.wait_for_function("document.querySelector('#acctBtn').title === 'Sign in'", timeout=5000)
    check("signed out", page.evaluate("localStorage.getItem('pnb.acct')") in (None, "null"))
    page.click("#acctBtn"); page.wait_for_selector("#aIn"); page.click("#aIn")
    page.wait_for_function(f"document.querySelector('#acctBtn').title === '@{HANDLE}'", timeout=10000)
    check("signed back in with the passkey", True)
    page3.evaluate("localStorage.setItem('pnb.learn', JSON.stringify({done:{p1:1}, xp:20, days:['2026-12-31'], badges:[], tries:{}, code:{}}))")
    page3.reload(); page3.wait_for_selector("#acctBtn"); time.sleep(2.5)
    merged = page3.evaluate("JSON.parse(localStorage.getItem('pnb.learn'))")
    check("progress merged across devices", set(merged["done"]) == {"c1", "c2", "p1"} and merged["xp"] == 60 and len(merged["days"]) == 2, merged)

    print("leaderboard")
    import urllib.request, json
    lb = json.load(urllib.request.urlopen(urllib.request.Request("http://127.0.0.1:8787/leaderboard", headers={"Origin": "http://localhost:8091"})))
    tok = page.evaluate("JSON.parse(localStorage.getItem('pnb.acct')).token")
    req = urllib.request.Request("http://127.0.0.1:8787/me/stats", method="PUT", data=json.dumps({"solved": 3, "xp": 120, "streak": 2}).encode(), headers={"Origin": "http://localhost:8091", "Authorization": f"Bearer {tok}", "Content-Type": "application/json"})
    urllib.request.urlopen(req).read()
    lb = json.load(urllib.request.urlopen(urllib.request.Request("http://127.0.0.1:8787/leaderboard", headers={"Origin": "http://localhost:8091"})))
    row = [r for r in lb["rows"] if r["handle"] == HANDLE]
    check("member on the leaderboard", row and row[0]["solved"] == 3, lb)
    bad = urllib.request.Request("http://127.0.0.1:8787/me", headers={"Origin": "https://evil.example"})
    try: urllib.request.urlopen(bad); check("other sites refused", False)
    except urllib.error.HTTPError as e: check("other sites refused", e.code == 403)

    print("live session: names checked by the relay")
    page.evaluate("localStorage.setItem('pnb.prefs', JSON.stringify(Object.assign(JSON.parse(localStorage.getItem('pnb.prefs')||'{}'), {liveName:'Faker'})))")
    page.evaluate("localStorage.setItem('pnb.v2', JSON.stringify({auto:1, projects:[{id:'pa', name:'Team', updated:1, notebooks:[{id:'na', name:'Shared', runtime:'auto', updated:1, cells:[{id:'c1', type:'code', src:'print(1)'}]}]}]}))")
    page.goto(APP); page.wait_for_selector("#acctBtn")
    nb = page.evaluate("""() => { const d = JSON.parse(localStorage.getItem('pnb.v2')); return d && d.projects[0] && d.projects[0].notebooks[0] ? [d.projects[0].id, d.projects[0].notebooks[0].id] : null; }""")
    if nb:
        page.goto(f"{APP}#n-{nb[0]}-{nb[1]}"); page.wait_for_selector(".cell", timeout=15000)
        page.click("#menuBtn"); page.click(".pop button:has-text('Live')")
        page.wait_for_selector("#liveLink")
        link = page.input_value("#liveLink")
        check("signed-in member is not asked for a name", page.locator("#liveName").count() == 0 and "checked by pocnote" in page.inner_text("#panel"))
        ctx4, page4, _ = fresh(browser)
        page4.evaluate("localStorage.setItem('pnb.prefs', JSON.stringify({liveName:'Ada Lovelace'}))")
        page4.goto(link.replace("http://localhost:8091/app.html", APP)); page4.wait_for_selector(".cell", timeout=20000)
        time.sleep(2)
        page.keyboard.press("Escape"); page.click("#liveChip"); page.wait_for_selector("#livePeople .prrow:nth-child(2)", timeout=10000)
        people = page.inner_text("#livePeople")
        page.screenshot(path=f"{SHOTS}/04-live.png")
        check("guest shows without a tick", page.locator("#livePeople .prrow").count() == 2 and people.count("✓") == 1, people)
        page4.wait_for_function(f"document.body.innerText.length > 0", timeout=3000)
        page4.click("#liveChip"); page4.wait_for_selector("#livePeople .prrow:nth-child(2)", timeout=10000)
        p4 = page4.inner_text("#livePeople")
        check("the member's checked name reaches the guest", f"@{HANDLE}" in p4 and "✓" in p4, p4)
    else:
        check("a notebook to share", False, "no notebook")

    print("GitHub and Google")
    ctx5, page5, _ = fresh(browser)
    page5.click("#acctBtn"); page5.wait_for_selector("#aGh"); page5.click("#aGh")
    page5.wait_for_function("document.querySelector('#acctBtn').title.startsWith('@octo')", timeout=15000)
    gh = page5.get_attribute("#acctBtn", "title")
    check("signed in with GitHub, handle from the GitHub login", re.fullmatch(r"@octo\d*", gh) is not None, gh)
    check("address cleaned after sign-in", "signin=" not in page5.url, page5.url)
    ctx6, page6, _ = fresh(browser)
    page6.click("#acctBtn"); page6.wait_for_selector("#aGh"); page6.click("#aGh")
    page6.wait_for_function("document.querySelector('#acctBtn').title.startsWith('@')", timeout=15000)
    check("GitHub again gives the same member", page6.get_attribute("#acctBtn", "title") == gh)
    ctx7, page7, _ = fresh(browser)
    page7.click("#acctBtn"); page7.wait_for_selector("#aGo"); page7.click("#aGo")
    page7.wait_for_function("document.querySelector('#acctBtn').title.startsWith('@')", timeout=15000)
    gg = page7.get_attribute("#acctBtn", "title")
    check("signed in with Google, a different unique handle", gg != gh and gg.startswith("@octo"), (gg, gh))
    page5.click("#acctBtn"); page5.wait_for_selector("#pGo"); page5.click("#pGo")
    page5.wait_for_function("document.querySelector('#toast').textContent.includes('already linked')", timeout=15000)
    check("a Google account already used elsewhere is not linked twice", True)

    check("no page errors", not errs and not errs2, errs + errs2)
    browser.close()

print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
