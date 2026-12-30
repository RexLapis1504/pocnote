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
    py.setStdout({ batched: (text) => current && post({ type: 'stream', id: current, name: 'stdout', text: text + '\n' }) });
    py.setStderr({ batched: (text) => current && post({ type: 'stream', id: current, name: 'stderr', text: text + '\n' }) });
    post({ type: 'ready', version: py.version, python: py.runPython('import sys; sys.version.split()[0]') });
  } catch (err) {
    post({ type: 'failed', text: String(err && err.message || err) });
  }
}

async function run(id, code) {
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
    const result = await py.runPythonAsync(code);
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
    post({ type: 'error', id, text: String(err && err.message || err) });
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
  if (msg.type === 'mapres') { const f = mapWaits.get(msg.id); if (f) { mapWaits.delete(msg.id); f(msg.res); } return; }
  if (msg.type === 'import') {
    if (!py) { post({ type: 'reply', id: msg.id, res: { ok: [], failed: Object.keys(msg.vals || {}) } }); return; }
    importVars(msg.vals, msg.defs, msg.check).then((res) => post({ type: 'reply', id: msg.id, res }));
    return;
  }
  if (msg.type === 'run') {
    if (!py) {
      post({ type: 'error', id: msg.id, text: 'The phone kernel is still loading. Try again in a moment.' });
      post({ type: 'done', id: msg.id, ok: false, ms: 0 });
    } else run(msg.id, msg.code);
  }
};

init();
