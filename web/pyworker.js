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

async function init() {
  try {
    post({ type: 'status', text: 'Downloading Python…' });
    importScripts(BASE + 'pyodide.js');
    py = await loadPyodide({ indexURL: BASE });
    py.runPython("import os, warnings; os.environ['MPLBACKEND'] = 'Agg'; warnings.filterwarnings('ignore', message='.*non-interactive.*')");
    py.runPython(FIGURES);
    py.runPython(COMPLETER);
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
  if (msg.type === 'run') {
    if (!py) {
      post({ type: 'error', id: msg.id, text: 'The phone kernel is still loading. Try again in a moment.' });
      post({ type: 'done', id: msg.id, ok: false, ms: 0 });
    } else run(msg.id, msg.code);
  }
};

init();
