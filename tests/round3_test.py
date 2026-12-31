"""This round: languages in the browser and on Wandbox, the cell language picker, example notebooks,
fun modes, coding challenges (Python, JavaScript, C++, Java), the quiz, the Deep Learning track,
and the AI rules panel on a browser project.

Needs: tests/iso_server.py (8091), the relay (8787), tests/fake_wandbox.py (8105).
Usage: python round3_test.py [app url] [shots dir]
"""
import json, os, sys, time
from playwright.sync_api import sync_playwright

APP = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8091/app.html"
SHOTS = sys.argv[2] if len(sys.argv) > 2 else "/tmp/round3"
WANDBOX = os.environ.get("WANDBOX", "http://127.0.0.1:8105")
os.makedirs(SHOTS, exist_ok=True)
passed = failed = 0
def check(name, ok, info=""):
    global passed, failed
    if ok: passed += 1; print("  ok  ", name)
    else: failed += 1; print("  FAIL", name, str(info)[:500])

def seed(pg, cells, runtime="auto"):
    pg.evaluate("""([cells, rt]) => localStorage.setItem('pnb.v2', JSON.stringify({auto:1, projects:[{id:'pa', name:'Round', updated:1, notebooks:[{id:'na', name:'Cells', runtime:rt, updated:1,
      cells: cells.map((src, i) => ({id:'c'+i, type:'code', src}))}]}]}))""", [cells, runtime])
    pg.goto(APP + "#n-pa-na"); pg.reload(); pg.wait_for_selector(".cell")
def run_cell(pg, i, timeout=120000):
    pg.click(f'.cell[data-id="c{i}"] .gut')
    if pg.locator("#wbOk").count() == 0:
        try: pg.wait_for_selector(f'.cell[data-id="c{i}"]:not(.running) .out .meta, #wbOk', timeout=timeout)
        except Exception: pass
    if pg.locator("#wbOk").count(): pg.click("#wbOk")
    pg.wait_for_function(f"(() => {{ const e = document.querySelector('.cell[data-id=\"c{i}\"]'); return e && !e.classList.contains('running') && e.querySelector('.out .meta'); }})()", timeout=timeout)
    return pg.inner_text(f'.cell[data-id="c{i}"] .out')
def set_code(pg, code):
    pg.wait_for_selector(".ceditor .CodeMirror")
    pg.evaluate("(c) => document.querySelector('.ceditor .CodeMirror').CodeMirror.setValue(c)", code)
def verdict(pg, submit=True, timeout=180000):
    pg.click("#actions button:has-text('Submit')" if submit else "#actions button:has-text('Run')")
    pg.wait_for_timeout(200)
    pg.wait_for_selector(".cres .verdict", timeout=timeout)
    return pg.inner_text(".cres")

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    ctx = browser.new_context(viewport={"width": 1280, "height": 860})
    pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(APP); pg.evaluate("(u) => localStorage.setItem('pnb.wandbox', JSON.stringify(u))", WANDBOX)

    print("languages")
    from subprocess import check_output
    hello = json.loads(check_output(["node", "--input-type=module", "-e", "import('" + os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "web", "langs.js") + "').then(m => console.log(JSON.stringify(Object.fromEntries(m.LANGS.filter(l => l.hello).map(l => [l.k, l.hello])))))"]))
    seed(pg, [f"%%{k}\n{hello[k]}" for k in ["javascript", "typescript", "sql", "lua", "cpp", "java", "c"]] + ["%%sql\nSELECT COUNT(*) AS n FROM marks;"], runtime="phone")
    o = run_cell(pg, 0); check("JavaScript runs in the browser", "average 74.0" in o and "in this browser" in o, o)
    o = run_cell(pg, 1); check("TypeScript runs in the browser", "Ana 92" in o and "Ben 88" in o, o)
    o = run_cell(pg, 2); check("SQL runs in the browser and shows a table", pg.locator('.cell[data-id="c2"] .otable tr').count() == 4 and "Eli" in o, o)
    o = run_cell(pg, 7); check("SQL cells of a notebook share one database", "6" in o, o)
    o = run_cell(pg, 3); check("Lua runs in the browser", "1 1 2 3 5 8 13 21 34 55" in o, o)
    pg.click('.cell[data-id="c4"] .gut'); pg.wait_for_selector("#wbOk", timeout=15000)
    check("Wandbox asks once before any code is sent", "Only the cell you run is sent" in pg.inner_text("#panel"))
    pg.screenshot(path=f"{SHOTS}/01-consent.png"); pg.click("#wbOk")
    pg.wait_for_function("(() => { const e = document.querySelector('.cell[data-id=\"c4\"]'); return e && !e.classList.contains('running') && e.querySelector('.out .meta'); })()", timeout=120000)
    o = pg.inner_text('.cell[data-id="c4"] .out'); check("C++ runs on Wandbox", "top three: 91 85 72" in o and "on Wandbox" in o, o)
    o = run_cell(pg, 5); check("Java runs on Wandbox, without asking again", "best 95" in o, o)
    o = run_cell(pg, 6); check("C runs on Wandbox", "average 74.0" in o, o)

    print("language picker")
    seed(pg, [""])
    pg.click('.cell[data-id="c0"]'); pg.wait_for_selector(".langbtn"); pg.click(".langbtn")
    pg.locator("#pop button", has_text="Go").click(); pg.wait_for_timeout(400)
    src = pg.evaluate("JSON.parse(localStorage.getItem('pnb.v2')).projects[0].notebooks[0].cells[0].src")
    check("picking a language writes %%go and a sample", src.startswith("%%go\npackage main"), src[:60])
    pg.click(".langbtn"); pg.locator("#pop button", has_text="More languages").click(); pg.wait_for_selector(".langgrid")
    check("more languages: 30 to choose from", pg.locator(".langgrid [data-k]").count() >= 30)
    pg.click('.langgrid [data-k="rust"]'); pg.wait_for_timeout(400)
    src = pg.evaluate("JSON.parse(localStorage.getItem('pnb.v2')).projects[0].notebooks[0].cells[0].src")
    check("switching an untouched sample swaps it for the new language's", src.startswith("%%rust\nfn main"), src[:60])

    print("examples and fun")
    pg.evaluate("localStorage.removeItem('pnb.v2')"); pg.goto(APP); pg.reload(); pg.wait_for_selector(".excard")
    check("home shows the example notebooks", pg.locator(".excard").count() >= 7)
    pg.locator(".excard", has_text="SQL workbook").click(); pg.wait_for_selector(".cell")
    for i in range(1, 4): pg.locator(".cell .gut").nth(i - 1).click(); pg.wait_for_timeout(1500)
    pg.wait_for_function("document.querySelectorAll('.otable').length >= 3", timeout=60000)
    check("the SQL workbook runs: join, group and rank", "Red" in pg.inner_text(".cells") and "place" in pg.inner_text(".cells"))
    pg.goto(APP); pg.wait_for_selector(".excard"); pg.locator(".excard", has_text="SQL workbook").click(); pg.wait_for_selector(".cell")
    n = pg.evaluate("JSON.parse(localStorage.getItem('pnb.v2')).projects.find(p => p.examples).notebooks.length")
    check("opening an example again opens the same copy", n == 1, n)
    pg.goto(APP); pg.wait_for_selector("#funBtn")
    check("the paw button invites a first look", "pulse" in pg.get_attribute("#funBtn", "class"))
    pg.click("#funBtn"); pg.wait_for_selector("#funAll"); pg.click("#funAll"); pg.wait_for_timeout(500)
    prefs = pg.evaluate("JSON.parse(localStorage.getItem('pnb.prefs'))")
    check("turn everything on", prefs["corgi"] and prefs["kitty"] and prefs["crab"] and prefs["power"] == "sparks", prefs)
    check("confetti and the napping kitty appear", pg.locator(".confetti").count() >= 1 and pg.locator(".napper.asleep").count() == 1)

    print("challenges")
    pg.goto(APP + "#challenges"); pg.wait_for_selector(".problist")
    check("30 problems across Easy, Medium and Hard", pg.locator(".problist [data-open]").count() == 30)
    pg.click('.segs [data-diff="Hard"]'); check("filter by difficulty", pg.locator(".problist [data-open]").count() == 4)
    pg.click('.segs [data-diff="All"]'); pg.select_option("#chTag", "Graph"); check("filter by topic", pg.locator(".problist [data-open]").count() == 2)
    pg.goto(APP + "#challenge/valid-parentheses"); pg.wait_for_selector(".cdesc")
    set_code(pg, "class Solution:\n    def isValid(self, s):\n        return s.count('(') == s.count(')')")
    r = verdict(pg); check("Python: a wrong idea gets Wrong Answer with the failing case", "Wrong Answer" in r and "Expected" in r, r[:300])
    set_code(pg, "class Solution:\n    def isValid(self, s):\n        pair = {')': '(', ']': '[', '}': '{'}\n        st = []\n        for c in s:\n            if c in pair:\n                if not st or st.pop() != pair[c]: return False\n            else: st.append(c)\n        return not st")
    r = verdict(pg); check("Python: a right answer is Accepted", "Accepted" in r and "10 / 10" in r, r[:200])
    pg.screenshot(path=f"{SHOTS}/02-accepted.png")
    chal = pg.evaluate("JSON.parse(localStorage.getItem('pnb.chal'))")
    check("solved and the submission are saved", "valid-parentheses" in chal["solved"] and len(chal["subs"]["valid-parentheses"]) == 2)
    pg.select_option("#cLang", "javascript"); set_code(pg, "function isValid(s) {\n  console.log('checking', s.length);\n  throw new Error('not yet');\n}")
    r = verdict(pg); check("JavaScript: a crash is a Runtime Error with what it printed", "Runtime Error" in r and "not yet" in r and "checking" in r, r[:300])
    pg.goto(APP + "#challenge/merge-intervals"); pg.wait_for_selector(".cdesc"); pg.select_option("#cLang", "cpp")
    set_code(pg, "class Solution {\npublic:\n    vector<vector<int>> merge(vector<vector<int>>& iv) {\n        sort(iv.begin(), iv.end());\n        vector<vector<int>> out;\n        for (auto& x : iv) { if (!out.empty() && x[0] <= out.back()[1]) out.back()[1] = max(out.back()[1], x[1]); else out.push_back(x); }\n        return out;\n    }\n};")
    r = verdict(pg); check("C++: Accepted on Wandbox", "Accepted" in r and "Wandbox" in r, r[:200])
    set_code(pg, "class Solution {\npublic:\n    vector<vector<int>> merge(vector<vector<int>>& iv) { return iv }\n};")
    r = verdict(pg); check("C++: a syntax error is a Compile Error", "Compile Error" in r, r[:300])
    pg.goto(APP + "#challenge/level-order"); pg.wait_for_selector(".cdesc"); pg.select_option("#cLang", "java")
    set_code(pg, "class Solution {\n    public List<List<Integer>> levelOrder(TreeNode root) {\n        List<List<Integer>> out = new ArrayList<>();\n        if (root == null) return out;\n        ArrayDeque<TreeNode> q = new ArrayDeque<>(); q.add(root);\n        while (!q.isEmpty()) { List<Integer> lv = new ArrayList<>(); for (int k = q.size(); k > 0; k--) { TreeNode n = q.poll(); lv.add(n.val); if (n.left != null) q.add(n.left); if (n.right != null) q.add(n.right); } out.add(lv); }\n        return out;\n    }\n}")
    r = verdict(pg); check("Java with trees: Accepted", "Accepted" in r, r[:300])
    pg.goto(APP + "#challenge/two-sum"); pg.wait_for_selector(".cdesc"); pg.select_option("#cLang", "python")
    set_code(pg, "class Solution:\n    def twoSum(self, nums, target):\n        for i in range(len(nums)):\n            for j in range(i + 1, len(nums)):\n                if nums[i] + nums[j] == target: return [i, j]")
    pg.fill('[data-arg="0"]', "[1, 8, 3, 6]"); pg.fill('[data-arg="1"]', "14")
    r = verdict(pg, submit=False); check("Run checks the examples and your own test case", "4 / 4 checks" in r, r[:200])
    pg.goto(APP + "#challenges"); pg.wait_for_selector(".problist")
    pg.select_option("#chTag", ""); pg.wait_for_timeout(200)
    solved = pg.locator(".pstate.ok").count()
    check("the list shows what you solved", solved >= 3 and pg.inner_text(".ring b") == str(solved), (solved, pg.inner_text(".ring b")))

    print("quiz")
    pg.goto(APP + "#quiz"); pg.wait_for_selector(".qopt")
    for k in range(10):
        pg.locator(".qopt").first.click(); pg.wait_for_selector("#qWhy p"); pg.click("#actions button")
        pg.wait_for_timeout(150)
    pg.wait_for_selector(".quizdone"); check("a quiz of 10 questions ends with a score", "of 10" in pg.inner_text(".quizdone"))

    print("deep learning")
    pg.goto(APP + "#learn"); pg.wait_for_selector("text=Deep Learning")
    check("Learn lists the Deep Learning track", "Deep Learning" in pg.inner_text("#view"))
    pg.evaluate("localStorage.setItem('pnb.learn', JSON.stringify({done: {n1: {at: 1, tries: 0}}, xp: 20, days: [], badges: [], tries: {}, code: {}}))")
    pg.goto(APP + "#learn/n2"); pg.reload(); pg.wait_for_selector("#lEd .CodeMirror")
    pg.evaluate("(c) => document.querySelector('#lEd .CodeMirror').CodeMirror.setValue(c)", "import numpy as np\n\ndef softmax(z):\n    z = z - z.max(axis=1, keepdims=True)\n    e = np.exp(z)\n    return e / e.sum(axis=1, keepdims=True)\n")
    pg.click("#lRun")
    pg.wait_for_selector(".lwin", timeout=180000); check("a Deep Learning lesson checks real numpy code", True)

    print("AI rules on a browser project")
    pg.goto(APP + "#repos"); pg.wait_for_selector(".htabs", timeout=20000)
    lid = pg.evaluate("""() => { const id = 'rules1'; localStorage.setItem('pnb.local.' + id, JSON.stringify({'main.py': 'print(1)\\n'})); const list = JSON.parse(localStorage.getItem('pnb.local') || '[]'); list.push({id, name: 'rulesdemo', updated: Date.now()}); localStorage.setItem('pnb.local', JSON.stringify(list)); return id; }""")
    pg.goto(APP + f"#local/{lid}"); pg.reload(); pg.wait_for_selector(".gf", timeout=20000)
    pg.click("#menuBtn"); pg.locator("#pop button", has_text="AI rules").click(); pg.wait_for_selector("#rStart")
    pg.click("#rStart"); pg.wait_for_selector(".rdec", timeout=15000)
    files = pg.evaluate(f"JSON.parse(localStorage.getItem('pnb.local.{lid}'))")
    check("simple rules start in the browser, in nxHuman's format", "## UNKNOWNS" in files.get(".rules", "") and ".nxlogs" in files, list(files))
    pg.locator(".rdec", has_text="Testing Framework").locator(".chipbtn", has_text="pytest").click(); pg.wait_for_selector(".rdone")
    files = pg.evaluate(f"JSON.parse(localStorage.getItem('pnb.local.{lid}'))")
    check("settling a decision updates .rules and logs it", "- Testing Framework: pytest (decided" in files[".rules"] and "[TESTING_FRAMEWORK] pytest -> selected" in files[".nxlogs"], files[".nxlogs"][-200:])
    pg.screenshot(path=f"{SHOTS}/03-rules.png")

    check("no page errors", not errs, errs)
    browser.close()
print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
