"""Every lesson in web/learn-content.js: the model answer passes its check, and the starter code does not.
Grid lessons run in Pip's world. Usage: python tests/learn_content_test.py"""
import contextlib, io, json, os, subprocess, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
data = json.loads(subprocess.check_output(["node", "--input-type=module", "-e",
    "import('" + os.path.join(ROOT, "web", "learn-content.js").replace("\\", "/") + "').then((m) => console.log(JSON.stringify({ tracks: m.TRACKS, world: m.WORLD, grid: m.GRID_CHECK })))"]))

LIMIT = 3_000_000
class TooLong(Exception):
    pass
def guard():  # the same step limit the app uses: stop code that runs too long
    n = [0]
    def local(frame, event, arg):
        if event == "line":
            n[0] += 1
            if n[0] > LIMIT: raise TooLong("ran too long")
        return local
    return lambda frame, event, arg: local if frame.f_code.co_filename == "<lesson>" else None

def attempt(lesson, code):
    g = {"__name__": "__main__"}
    sys.settrace(guard())
    try: return _attempt(lesson, code, g)
    except TooLong: return False, "ran too long"
    finally: sys.settrace(None)

def _attempt(lesson, code, g):
    out = io.StringIO()
    try:
        with contextlib.redirect_stdout(out):
            if lesson["kind"] == "grid":
                exec(data["world"], g); g["__world_setup"]({"grid": lesson["grid"], "face": lesson.get("face", "E")})
            exec(compile(code, "<lesson>", "exec"), g)
    except Exception as e:
        return False, "error: %s: %s" % (type(e).__name__, e)
    g["__out__"] = out.getvalue(); g["__code__"] = code
    check = (data["grid"] + "\n" + lesson.get("extra", "")) if lesson["kind"] == "grid" else lesson["check"]
    try:
        exec(check, g); return True, ""
    except AssertionError as e:
        return False, str(e)
    except Exception as e:
        return False, "check error: %s: %s" % (type(e).__name__, e)

passed = failed = 0
for t in data["tracks"]:
    for l in t["lessons"]:
        if l["kind"] == "quiz":
            ok = 0 <= l["answer"] < len(l["choices"]) and l.get("explain")
            name = "%s %s: quiz is well formed" % (l["id"], l["title"])
        else:
            ok1, why1 = attempt(l, l["solution"])
            ok2, why2 = attempt(l, l["starter"])
            ok = ok1 and not ok2
            name = "%s %s: answer passes%s, starter does not%s" % (l["id"], l["title"], "" if ok1 else " (" + why1 + ")", "" if not ok2 else " (STARTER PASSES)")
        if ok: passed += 1; print("  ok  ", name)
        else: failed += 1; print("  FAIL", name)
print("\n%d passed, %d failed" % (passed, failed))
sys.exit(1 if failed else 0)
