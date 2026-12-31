// Phone kernel: Pyodide (CPython compiled to WebAssembly) in a Web Worker,
// so long cells never freeze the editor. Classic worker: Pyodide 0.29.x.
// Pyodide 314.x is an ES module and needs a module worker; upgrade later.
const PYODIDE_VERSION = '0.29.4';
const BASE = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;

let py = null;
let current = null; // id of the run in progress

const post = (msg) => self.postMessage(msg);

const FIGURES = `
import sys
def __pnb_figures():
    if 'matplotlib.pyplot' not in sys.modules:
        return []
    import io, base64
    import matplotlib.pyplot as plt
    out = []
    for n in plt.get_fignums():
        buf = io.BytesIO()
        plt.figure(n).savefig(buf, format='png', dpi=110, bbox_inches='tight')
        out.append(base64.b64encode(buf.getvalue()).decode())
    plt.close('all')
    return out
`;

// Completions from the live namespace, like Jupyter/Colab: names, attributes of objects, modules.
const COMPLETER = `
import builtins as _pk_b, keyword as _pk_k, sys as _pk_sys, re as _pk_re
def _pk_kind(v):
    import types, inspect
    if isinstance(v, types.ModuleType): return 'module'
    if inspect.isclass(v): return 'class'
    if callable(v): return 'function'
    return type(v).__name__
def __pnb_complete(tok, line):
    ns = globals()
    out = []
    if _pk_re.match(r'\\s*(import|from)\\s+[\\w.]*$', line) and '.' not in tok:
        mods = set(getattr(_pk_sys, 'stdlib_module_names', ())) | {m.split('.')[0] for m in _pk_sys.modules}
        return [[m, 'module'] for m in sorted(mods) if m.startswith(tok) and not m.startswith('_')][:60]
    if '.' in tok:
        expr, _, attr = tok.rpartition('.')
        obj = None
        if _pk_re.fullmatch(r'[A-Za-z_]\\w*(\\.[A-Za-z_]\\w*)*', expr):
            try:
                obj = eval(expr, ns)
            except Exception:
                if expr.split('.')[0] in getattr(_pk_sys, 'stdlib_module_names', ()):
                    try:
                        import importlib
                        obj = importlib.import_module(expr)
                    except Exception:
                        obj = None
        if obj is None:
            return []
        for n in dir(obj):
            if n.startswith(attr) and (attr.startswith('_') or not n.startswith('_')):
                try:
                    v = getattr(obj, n)
                except Exception:
                    v = None
                out.append([n, _pk_kind(v)])
        return out[:80]
    for n, v in list(ns.items()):
        if n.startswith(tok) and not n.startswith('_'):
            out.append([n, _pk_kind(v)])
    return out[:80]
`;

// Auto placement: read a cell's imports and names, remember definitions, and move variables
// between this browser and other machines as pickles (protocol 4, readable by Python 3.8+).
const MOVER = `
import ast as _pa, base64 as _p64, pickle as _ppk, types as _pty, sys as _psys
__pnb_defs = {}
def _pnb_names(node):
    out = set()
    for n in _pa.walk(node):
        if isinstance(n, _pa.Name): out.add(n.id)
    return out
def __pnb_analyze(code):
    try:
        tree = _pa.parse(code)
    except SyntaxError as e:
        return {'ok': False, 'error': str(e)}
    imports, loads, stores = set(), set(), set()
    for n in _pa.walk(tree):
        if isinstance(n, _pa.Import):
            for a in n.names: imports.add(a.name.split('.')[0])
        elif isinstance(n, _pa.ImportFrom) and n.module and not n.level:
            imports.add(n.module.split('.')[0])
        elif isinstance(n, _pa.Name):
            (loads if isinstance(n.ctx, _pa.Load) else stores).add(n.id)
        elif isinstance(n, _pa.Attribute) and isinstance(n.ctx, _pa.Load) and n.attr in ('cuda', 'to', 'device'):
            loads.add('__attr_' + n.attr)
    top = set()
    for st in tree.body:
        if isinstance(st, (_pa.FunctionDef, _pa.AsyncFunctionDef, _pa.ClassDef)): top.add(st.name)
        elif isinstance(st, (_pa.Import, _pa.ImportFrom)):
            for a in st.names: top.add((a.asname or a.name).split('.')[0])
        else:
            for t in _pa.walk(st):
                if isinstance(t, _pa.Name) and not isinstance(t.ctx, _pa.Load): top.add(t.id)
    return {'ok': True, 'imports': sorted(imports), 'loads': sorted(loads - set(dir(__builtins__))), 'stores': sorted(top)}
def __pnb_record(code):
    # remember the source of top-level imports, functions and classes, so they can be sent elsewhere
    try:
        tree = _pa.parse(code)
    except SyntaxError:
        return
    for st in tree.body:
        src = _pa.get_source_segment(code, st)
        if not src: continue
        if isinstance(st, (_pa.FunctionDef, _pa.AsyncFunctionDef, _pa.ClassDef)):
            if st.decorator_list:
                src = '\\n'.join('@' + _pa.get_source_segment(code, d) for d in st.decorator_list) + '\\n' + src
            __pnb_defs[st.name] = src
        elif isinstance(st, (_pa.Import, _pa.ImportFrom)):
            for a in st.names: __pnb_defs[(a.asname or a.name).split('.')[0]] = src
def __pnb_export(names, limit):
    g = globals(); vals, defs, stay = {}, [], []
    for n in names:
        if n not in g: continue
        v = g[n]
        if isinstance(v, (_pty.ModuleType, _pty.FunctionType, type)):
            if n in __pnb_defs:
                if __pnb_defs[n] not in defs: defs.append(__pnb_defs[n])
            else: stay.append(n)
            continue
        try: b = _ppk.dumps(v, protocol=4)
        except Exception: stay.append(n); continue
        if len(b) > limit: stay.append(n); continue
        vals[n] = _p64.b64encode(b).decode()
    return {'vals': vals, 'defs': defs, 'stay': stay}
def __pnb_defsrc(names):
    return [__pnb_defs[n] for n in names if n in __pnb_defs]

# pocnote.map: run a function over many items on every CPU core of every machine in the workspace
import types as _pty2, json as _pjs, math as _pmath
class _PnRes(list):
    def __await__(self):
        if False: yield
        return self
async def _pn_map(fn, items, parts=None):
    import js
    name = getattr(fn, '__name__', '')
    if not name or name == '<lambda>' or name not in __pnb_defs:
        raise ValueError('pocnote.map needs a function defined with def in a cell (not a lambda), so it can be sent to other machines.')
    items = list(items)
    slots = int(js.pnbSlots())
    if not items: return _PnRes()
    if slots <= 0:
        print('pocnote.map: no machines are connected, so this runs here, one item at a time.')
        return _PnRes(fn(x) for x in items)
    n = max(1, min(len(items), int(parts or max(16, slots * 4))))
    size = _pmath.ceil(len(items) / n)
    chunks = [_p64.b64encode(_ppk.dumps(items[i:i + size], protocol=4)).decode() for i in range(0, len(items), size)]
    r = (await js.pnbMap(name, _pjs.dumps(list(dict.fromkeys(__pnb_defs.values()))), _pjs.dumps(chunks))).to_py()
    if not r.get('ok'): raise RuntimeError(r.get('error') or 'The cluster run stopped.')
    out = _PnRes()
    for b in r['vals']: out.extend(_ppk.loads(_p64.b64decode(b)))
    return out
_pn = _pty2.ModuleType('pocnote'); _pn.map = _pn_map
_pn.__doc__ = "pocnote helpers: await pocnote.map(fn, items) runs fn over items on every CPU core of your machines."
_psys.modules['pocnote'] = _pn
`;

// the app runs the cluster scheduler; this worker waits for its answer
let slotsNow = 0;
const mapWaits = new Map();
self.pnbSlots = () => slotsNow;
self.pnbMap = (fn, defs, chunks) => new Promise((resolve) => {
  const id = 'm' + Math.random().toString(36).slice(2);
  mapWaits.set(id, resolve);
  post({ type: 'map', id, run: current, fn, defs: JSON.parse(defs), chunks: JSON.parse(chunks) });
});

// Debugger: Python's trace hook pauses on breakpoints. While paused, this worker waits on a shared
// memory cell (Atomics.wait) until the page writes Continue (1), Step (2) or Stop (3).
const DEBUG = `
import json as _djs, sys as _dsys, types as _dty
def _pnb_vars(frame):
    src = frame.f_locals if frame.f_code.co_name != '<module>' else globals()
    out = []
    for k, v in list(src.items()):
        if k.startswith('_') or isinstance(v, (_dty.ModuleType, _dty.FunctionType, type)): continue
        try: r = repr(v)
        except Exception: r = '<%s>' % type(v).__name__
        out.append([k, type(v).__name__, r[:160]])
        if len(out) >= 40: break
    return out
class DebugStop(Exception):
    pass
def __pnb_debug_start(bps_json):
    import js
    bps = set(_djs.loads(bps_json)); st = {'step': not bps}
    def tr(frame, event, arg):
        if frame.f_code.co_filename != '<cell>': return None
        if event == 'line' and (st['step'] or frame.f_lineno in bps):
            cmd = js.pnbPause(frame.f_lineno, frame.f_code.co_name, _djs.dumps(_pnb_vars(frame)))
            if cmd == 3: raise DebugStop('Stopped in the debugger.')
            st['step'] = cmd == 2
        return tr
    _dsys.settrace(tr)
def __pnb_debug_stop():
    _dsys.settrace(None)
`;

// Refactoring across a notebook's code cells: rename a name everywhere, and gather imports at the top.
// Running a file of a project: the project's files are written to /proj so imports and data files work.
const RUNFILE = `
import json as _fj, os as _fos, sys as _fsys, shutil as _fsh, runpy as _frp, traceback as _ftb
def __pnb_runfile(files_json, main, args_json):
    root = '/proj'
    for k in [k for k, m in list(_fsys.modules.items()) if getattr(m, '__file__', None) and str(m.__file__).startswith(root + '/')]:
        del _fsys.modules[k]
    _fsh.rmtree(root, ignore_errors=True)
    for p, t in _fj.loads(files_json).items():
        f = _fos.path.join(root, p); _fos.makedirs(_fos.path.dirname(f), exist_ok=True)
        with open(f, 'w', encoding='utf-8') as h: h.write(t)
    path = _fos.path.join(root, main); d = _fos.path.dirname(path)
    old = (_fos.getcwd(), list(_fsys.path), list(_fsys.argv))
    _fos.chdir(d); _fsys.path[:0] = [d, root]; _fsys.argv = [main] + list(_fj.loads(args_json))
    try:
        _frp.run_path(path, run_name='__main__')
        return ''
    except SystemExit as e:
        return '' if e.code in (None, 0) else 'The program stopped with exit code %s.' % e.code
    except BaseException:
        et, ev, tb = _fsys.exc_info()
        lines = [l for l in _ftb.format_exception(et, ev, tb) if '<frozen runpy>' not in l and 'runpy.py' not in l and '__pnb_runfile' not in l]
        return ''.join(lines).replace(root + '/', '').rstrip()
    finally:
        _fos.chdir(old[0]); _fsys.path[:] = old[1]; _fsys.argv = old[2]
`;

// Learn: run a learner's code in a fresh namespace, stop it if it loops forever, then run the lesson's check.
const LESSON = `
import contextlib as _lc, io as _lio, json as _lj, sys as _ls, traceback as _lt
class _TooLong(Exception):
    pass
def __pnb_lesson(code, check, world, spec_json):
    g = {'__name__': '__main__'}
    out = _lio.StringIO(); res = {'ok': False, 'out': '', 'err': '', 'msg': ''}
    n = [0]
    def local(f, e, a):
        if e == 'line':
            n[0] += 1
            if n[0] > 3000000: raise _TooLong('Your code ran for too long. Is there a loop that never ends?')
        return local
    tr = lambda f, e, a: local if f.f_code.co_filename == '<lesson>' else None
    try:
        with _lc.redirect_stdout(out):
            if world:
                exec(world, g); g['__world_setup'](_lj.loads(spec_json))
            _ls.settrace(tr)
            try: exec(compile(code, '<lesson>', 'exec'), g)
            finally: _ls.settrace(None)
    except BaseException as e:
        res['out'] = out.getvalue()
        if type(e).__name__ in ('_Stop', '_TooLong'): res['err'] = str(e)
        else:
            tb = e.__traceback__
            while tb is not None and tb.tb_frame.f_code.co_filename != '<lesson>': tb = tb.tb_next
            res['err'] = ''.join(_lt.format_exception(type(e), e, tb)).rstrip()
        if world and '__world_json' in g: res['world'] = g['__world_json']()
        return _lj.dumps(res)
    res['out'] = out.getvalue(); g['__out__'] = res['out']; g['__code__'] = code
    _ls.settrace(tr)
    try:
        with _lc.redirect_stdout(_lio.StringIO()): exec(check, g)
        res['ok'] = True
    except AssertionError as e: res['msg'] = str(e) or 'Not quite yet.'
    except _TooLong as e: res['msg'] = str(e)
    except Exception as e: res['msg'] = 'Not quite: %s: %s' % (type(e).__name__, e)
    finally: _ls.settrace(None)
    if world: res['world'] = g['__world_json']()
    return _lj.dumps(res)
`;

const REFACTOR = `
import ast as _ra, io as _rio, json as _rjs, keyword as _rkw, tokenize as _rtk
def __pnb_rename(sources_json, old, new):
    if not new.isidentifier() or _rkw.iskeyword(new): return _rjs.dumps({'error': new + ' is not a valid Python name.'})
    out, count = [], 0
    for src in _rjs.loads(sources_json):
        try: toks = list(_rtk.generate_tokens(_rio.StringIO(src).readline))
        except Exception: out.append(src); continue
        lines = src.splitlines(keepends=True); spots = []; prev = None
        for t in toks:
            if t.type == _rtk.NAME and t.string == old and not (prev is not None and prev.type == _rtk.OP and prev.string == '.'):
                spots.append(t.start)
            if t.type not in (_rtk.NL, _rtk.NEWLINE, _rtk.COMMENT, _rtk.INDENT, _rtk.DEDENT): prev = t
        for (r, c) in reversed(spots):
            ln = lines[r - 1]; lines[r - 1] = ln[:c] + new + ln[c + len(old):]
        count += len(spots); out.append(''.join(lines))
    return _rjs.dumps({'sources': out, 'count': count})
def __pnb_tidy(sources_json):
    srcs = _rjs.loads(sources_json); found = []; out = []
    for src in srcs:
        try: tree = _ra.parse(src)
        except SyntaxError: out.append(src); continue
        lines = src.splitlines(keepends=True); drop = set()
        for st in tree.body:
            if isinstance(st, (_ra.Import, _ra.ImportFrom)):
                found.append(_ra.get_source_segment(src, st))
                drop.update(range(st.lineno - 1, st.end_lineno))
        kept = ''.join(l for i, l in enumerate(lines) if i not in drop).lstrip('\\n')
        out.append(kept)
    uniq = list(dict.fromkeys(f.strip() for f in found))
    fut = sorted(u for u in uniq if u.startswith('from __future__'))
    plain = sorted(u for u in uniq if u.startswith('import '))
    frm = sorted(u for u in uniq if u.startswith('from ') and u not in fut)
    block = '\\n'.join(fut + plain + frm)
    return _rjs.dumps({'sources': out, 'imports': block, 'count': len(found), 'unique': len(uniq)})
`;

let dbgBuf = null;
self.pnbPause = (line, where, vars) => {
  Atomics.store(dbgBuf, 0, 0);
  post({ type: 'paused', id: current, line, where, vars: JSON.parse(vars) });
  Atomics.wait(dbgBuf, 0, 0);
  return Atomics.load(dbgBuf, 0);
};

async function importVars(vals, defs, check) {
  const ok = [], failed = [];
  for (const src of defs || []) {
    try { await py.loadPackagesFromImports(src); py.runPython(src); } catch { /* a module this browser lacks: those names stay on the machine */ }
  }
  for (const [name, b64] of Object.entries(vals || {})) {
    let done = false;
    for (let attempt = 0; attempt < 3 && !done; attempt++) {
      try {
        py.globals.set('__pnb_in', b64);
        py.runPython(`globals()[${JSON.stringify(name)}] = _ppk.loads(_p64.b64decode(__pnb_in))`);
        done = true;
      } catch (err) {
        const m = /No module named '([\w.]+)'/.exec(String(err && err.message || err));
        if (!m) break;
        try { await py.loadPackage(m[1].split('.')[0]); } catch { break; }
      }
    }
    (done ? ok : failed).push(name);
  }
  for (const n of check || []) { // functions, classes and imports defined from source
    if (ok.includes(n) || failed.includes(n)) continue;
    let has = false; try { has = py.runPython(`${JSON.stringify(n)} in globals()`); } catch { has = false; }
    if (has && !(n in (vals || {}))) ok.push(n);
  }
  return { ok, failed };
}

async function init() {
  try {
    post({ type: 'status', text: 'Downloading Python…' });
    importScripts(BASE + 'pyodide.js');
    py = await loadPyodide({ indexURL: BASE });
    py.runPython("import os, warnings; os.environ['MPLBACKEND'] = 'Agg'; warnings.filterwarnings('ignore', message='.*non-interactive.*')");
    py.runPython(FIGURES);
    py.runPython(COMPLETER);
    py.runPython(MOVER);
    py.runPython(DEBUG);
    py.runPython(REFACTOR); py.runPython(RUNFILE); py.runPython(LESSON);
    py.setStdout({ batched: (text) => current && post({ type: 'stream', id: current, name: 'stdout', text: text + '\n' }) });
    py.setStderr({ batched: (text) => current && post({ type: 'stream', id: current, name: 'stderr', text: text + '\n' }) });
    post({ type: 'ready', version: py.version, python: py.runPython('import sys; sys.version.split()[0]') });
  } catch (err) {
    post({ type: 'failed', text: String(err && err.message || err) });
  }
}

async function run(id, code, debug) {
  current = id;
  const t0 = performance.now();
  let pkgMs = 0;
  try {
    const p0 = performance.now();
    await py.loadPackagesFromImports(code, {
      messageCallback: (m) => post({ type: 'note', id, text: m }),
      errorCallback: (m) => post({ type: 'note', id, text: m }),
    });
    pkgMs = performance.now() - p0;
    try { py.globals.get('__pnb_record')(code); } catch { /* recording is best effort */ }
    if (debug && dbgBuf) py.globals.get('__pnb_debug_start')(JSON.stringify(debug.bps || []));
    let result;
    try { result = await py.runPythonAsync(code, { filename: '<cell>' }); }
    finally { if (debug && dbgBuf) py.globals.get('__pnb_debug_stop')(); }
    if (result !== undefined && result !== null) {
      let text;
      if (py.ffi && result instanceof py.ffi.PyProxy) {
        text = py.globals.get('repr')(result);
        result.destroy();
      } else {
        text = typeof result === 'string' ? JSON.stringify(result) : String(result);
      }
      post({ type: 'result', id, text });
    }
    const figs = py.globals.get('__pnb_figures')().toJs();
    figs.forEach((b64) => post({ type: 'image', id, png: b64 }));
    post({ type: 'done', id, ok: true, ms: performance.now() - t0, pkgMs });
  } catch (err) {
    const text = String(err && err.message || err);
    if (/DebugStop: Stopped in the debugger/.test(text)) post({ type: 'stream', id, name: 'stderr', text: 'Stopped in the debugger.\n' });
    else post({ type: 'error', id, text });
    post({ type: 'done', id, ok: false, ms: performance.now() - t0, pkgMs });
  } finally {
    current = null;
  }
}

self.onmessage = (e) => {
  const msg = e.data;
  if (msg.type === 'complete') {
    let items = [];
    try { if (py) items = py.globals.get('__pnb_complete')(msg.tok, msg.line).toJs(); } catch { items = []; }
    post({ type: 'completions', id: msg.id, items });
    return;
  }
  if (msg.type === 'analyze' || msg.type === 'export' || msg.type === 'defs' || msg.type === 'record') {
    let res = null;
    try {
      if (!py) res = null;
      else if (msg.type === 'analyze') res = py.globals.get('__pnb_analyze')(msg.code).toJs({ dict_converter: Object.fromEntries });
      else if (msg.type === 'export') res = py.globals.get('__pnb_export')(py.toPy(msg.names), msg.limit || 2000000).toJs({ dict_converter: Object.fromEntries });
      else if (msg.type === 'defs') res = py.globals.get('__pnb_defsrc')(py.toPy(msg.names)).toJs();
      else if (msg.type === 'record') { py.globals.get('__pnb_record')(msg.code); res = true; }
    } catch (err) { res = { error: String(err && err.message || err) }; }
    post({ type: 'reply', id: msg.id, res });
    return;
  }
  if (msg.type === 'slots') { slotsNow = msg.n || 0; return; }
  if (msg.type === 'dbgbuf') { dbgBuf = new Int32Array(msg.buf); return; }
  if (msg.type === 'refactor') {
    let res;
    try { res = JSON.parse(msg.op === 'rename' ? py.globals.get('__pnb_rename')(JSON.stringify(msg.sources), msg.old, msg.new) : py.globals.get('__pnb_tidy')(JSON.stringify(msg.sources))); }
    catch (err) { res = { error: String(err && err.message || err) }; }
    post({ type: 'reply', id: msg.id, res });
    return;
  }
  if (msg.type === 'lesson') {
    (async () => {
      let res;
      try {
        await py.loadPackagesFromImports(`${msg.code}\n${msg.check}`);
        res = JSON.parse(py.globals.get('__pnb_lesson')(msg.code, msg.check, msg.world || '', JSON.stringify(msg.spec || {})));
      } catch (err) { res = { ok: false, err: String(err && err.message || err), out: '', msg: '' }; }
      post({ type: 'reply', id: msg.id, res });
    })();
    return;
  }
  if (msg.type === 'mapres') { const f = mapWaits.get(msg.id); if (f) { mapWaits.delete(msg.id); f(msg.res); } return; }
  if (msg.type === 'import') {
    if (!py) { post({ type: 'reply', id: msg.id, res: { ok: [], failed: Object.keys(msg.vals || {}) } }); return; }
    importVars(msg.vals, msg.defs, msg.check).then((res) => post({ type: 'reply', id: msg.id, res }));
    return;
  }
  if (msg.type === 'runfile') {
    if (!py) { post({ type: 'error', id: msg.id, text: 'Python is still loading. Try again in a moment.' }); post({ type: 'done', id: msg.id, ok: false, ms: 0 }); return; }
    (async () => {
      current = msg.id; const t0 = performance.now();
      try {
        await py.loadPackagesFromImports(Object.entries(msg.files || {}).filter(([p]) => p.endsWith('.py')).map(([, t]) => t).join('\n'), {
          messageCallback: (m) => post({ type: 'note', id: msg.id, text: m }), errorCallback: (m) => post({ type: 'note', id: msg.id, text: m }) });
        const err = py.globals.get('__pnb_runfile')(JSON.stringify(msg.files || {}), msg.main, JSON.stringify(msg.args || []));
        const figs = py.globals.get('__pnb_figures')().toJs(); figs.forEach((b64) => post({ type: 'image', id: msg.id, png: b64 }));
        if (err) post({ type: 'error', id: msg.id, text: err });
        post({ type: 'done', id: msg.id, ok: !err, ms: performance.now() - t0 });
      } catch (e) { post({ type: 'error', id: msg.id, text: String(e && e.message || e) }); post({ type: 'done', id: msg.id, ok: false, ms: performance.now() - t0 }); }
      finally { current = null; }
    })();
    return;
  }
  if (msg.type === 'run') {
    if (!py) {
      post({ type: 'error', id: msg.id, text: 'The phone kernel is still loading. Try again in a moment.' });
      post({ type: 'done', id: msg.id, ok: false, ms: 0 });
    } else run(msg.id, msg.code, msg.debug);
  }
};

init();
