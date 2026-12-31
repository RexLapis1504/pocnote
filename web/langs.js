// Languages other than Python. A code cell picks its language with a first line such as %%cpp.
// Where it runs, in order: one of your machines that has the language; this browser (JavaScript,
// TypeScript, SQL and Lua); or Wandbox, a free public compiler service, after you allow it once.

const JSD = 'https://cdn.jsdelivr.net/npm/';
const CDNJS = 'https://cdnjs.cloudflare.com/ajax/libs/';

// k: the name used after %%; aliases also work. machine: the tool pocnote.py checks for.
// cloud: the language as Wandbox lists it. mode: CodeMirror [mode file, mime].
export const LANGS = [
  { k: 'python', name: 'Python', aliases: ['py'], mode: ['python', 'python'], ext: 'py', browser: true },
  { k: 'javascript', name: 'JavaScript', aliases: ['js', 'node'], machine: 'node', cloud: 'JavaScript', browser: true, mode: ['javascript', 'javascript'], ext: 'js',
    hello: `// JavaScript runs right here in your browser.\nconst marks = [72, 85, 64, 91, 58];\nconst avg = marks.reduce((a, b) => a + b, 0) / marks.length;\nconsole.log('average', avg.toFixed(1));\nconsole.log('passed', marks.filter((m) => m >= 60).length, 'of', marks.length);` },
  { k: 'typescript', name: 'TypeScript', aliases: ['ts'], machine: 'node', cloud: 'TypeScript', browser: true, mode: ['javascript', 'text/typescript'], ext: 'ts',
    hello: `// TypeScript: types are checked by your editor and removed before running.\ntype Student = { name: string; marks: number[] };\nconst best = (s: Student): number => Math.max(...s.marks);\nconst kids: Student[] = [{ name: 'Ana', marks: [70, 92] }, { name: 'Ben', marks: [88, 81] }];\nfor (const k of kids) console.log(k.name, best(k));` },
  { k: 'sql', name: 'SQL', aliases: ['sqlite'], cloud: 'SQL', browser: true, mode: ['sql', 'text/x-sqlite'], ext: 'sql',
    hello: `-- SQL runs on a small SQLite database in your browser.\n-- Tables stay while this notebook is open, so later %%sql cells can use them.\nCREATE TABLE IF NOT EXISTS marks (name TEXT, subject TEXT, score INT);\nDELETE FROM marks;\nINSERT INTO marks VALUES ('Ana','Maths',92),('Ana','Science',78),('Ben','Maths',81),('Ben','Science',88),('Eli','Maths',95),('Eli','Science',90);\nSELECT name, SUM(score) AS total, ROUND(AVG(score),1) AS average\nFROM marks GROUP BY name ORDER BY total DESC;` },
  { k: 'lua', name: 'Lua', aliases: [], machine: 'lua', cloud: 'Lua', browser: true, mode: ['lua', 'lua'], ext: 'lua',
    hello: `-- Lua runs in your browser.\nlocal function fib(n) if n < 2 then return n end return fib(n - 1) + fib(n - 2) end\nfor i = 1, 10 do io.write(fib(i), ' ') end\nprint()` },
  { k: 'c', name: 'C', aliases: [], machine: 'c', cloud: 'C', mode: ['clike', 'text/x-csrc'], ext: 'c',
    hello: `#include <stdio.h>\n\nint main(void) {\n    int marks[] = {72, 85, 64, 91, 58};\n    int n = sizeof marks / sizeof marks[0], sum = 0;\n    for (int i = 0; i < n; i++) sum += marks[i];\n    printf("average %.1f\\n", (double)sum / n);\n    return 0;\n}` },
  { k: 'cpp', name: 'C++', aliases: ['c++', 'cxx'], machine: 'cpp', cloud: 'C++', mode: ['clike', 'text/x-c++src'], ext: 'cpp',
    hello: `#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    vector<int> marks = {72, 85, 64, 91, 58};\n    sort(marks.begin(), marks.end(), greater<int>());\n    cout << "top three:";\n    for (int i = 0; i < 3; i++) cout << ' ' << marks[i];\n    cout << "\\nsum " << accumulate(marks.begin(), marks.end(), 0) << endl;\n}` },
  { k: 'java', name: 'Java', aliases: [], machine: 'java', cloud: 'Java', mode: ['clike', 'text/x-java'], ext: 'java',
    hello: `import java.util.*;\n\nclass Main {\n    public static void main(String[] args) {\n        Map<String, Integer> score = new TreeMap<>();\n        score.put("Ana", 92); score.put("Ben", 81); score.put("Eli", 95);\n        score.forEach((name, s) -> System.out.println(name + " " + s));\n        System.out.println("best " + Collections.max(score.values()));\n    }\n}` },
  { k: 'go', name: 'Go', aliases: ['golang'], machine: 'go', cloud: 'Go', mode: ['go', 'go'], ext: 'go',
    hello: `package main\n\nimport "fmt"\n\nfunc main() {\n\tsquares := make([]int, 0, 5)\n\tfor i := 1; i <= 5; i++ {\n\t\tsquares = append(squares, i*i)\n\t}\n\tfmt.Println("squares", squares)\n}` },
  { k: 'rust', name: 'Rust', aliases: ['rs'], machine: 'rust', cloud: 'Rust', mode: ['rust', 'rust'], ext: 'rs',
    hello: `fn main() {\n    let marks = vec![72, 85, 64, 91, 58];\n    let best = marks.iter().max().unwrap();\n    let passed: Vec<_> = marks.iter().filter(|&&m| m >= 60).collect();\n    println!("best {best}, passed {}", passed.len());\n}` },
  { k: 'csharp', name: 'C#', aliases: ['cs', 'c#'], cloud: 'C#', mode: ['clike', 'text/x-csharp'], ext: 'cs',
    hello: `using System;\nusing System.Linq;\n\nclass Program {\n    static void Main() {\n        int[] marks = { 72, 85, 64, 91, 58 };\n        Console.WriteLine($"average {marks.Average():F1}");\n        Console.WriteLine(string.Join(",", marks.OrderBy(m => m)));\n    }\n}` },
  { k: 'kotlin', name: 'Kotlin', aliases: ['kt'], machine: 'kotlin', mode: ['clike', 'text/x-kotlin'], ext: 'kt' },
  { k: 'ruby', name: 'Ruby', aliases: ['rb'], machine: 'ruby', cloud: 'Ruby', mode: ['ruby', 'ruby'], ext: 'rb',
    hello: `marks = { 'Ana' => 92, 'Ben' => 81, 'Eli' => 95 }\nmarks.sort_by { |_, s| -s }.each { |n, s| puts "#{n.ljust(4)} #{'*' * (s / 10)} #{s}" }` },
  { k: 'php', name: 'PHP', aliases: [], machine: 'php', cloud: 'PHP', mode: null, ext: 'php',
    hello: `<?php\n$marks = ['Ana' => 92, 'Ben' => 81, 'Eli' => 95];\narsort($marks);\nforeach ($marks as $n => $s) echo "$n $s\\n";` },
  { k: 'swift', name: 'Swift', aliases: [], machine: 'swift', cloud: 'Swift', mode: ['swift', 'swift'], ext: 'swift',
    hello: `let marks = [72, 85, 64, 91, 58]\nlet avg = Double(marks.reduce(0, +)) / Double(marks.count)\nprint("average", avg)` },
  { k: 'haskell', name: 'Haskell', aliases: ['hs'], machine: 'haskell', cloud: 'Haskell', mode: ['haskell', 'haskell'], ext: 'hs',
    hello: `main :: IO ()\nmain = do\n  let squares = [x * x | x <- [1 .. 10]]\n  print squares\n  print (sum (filter even squares))` },
  { k: 'scala', name: 'Scala', aliases: [], cloud: 'Scala', mode: ['clike', 'text/x-scala'], ext: 'scala',
    hello: `@main def hello(): Unit =\n  val marks = List(72, 85, 64, 91, 58)\n  println(s"best \${marks.max}, average \${marks.sum / marks.size}")` },
  { k: 'r', name: 'R', aliases: [], machine: 'r', cloud: 'R', mode: ['r', 'r'], ext: 'R',
    hello: `marks <- c(Ana = 92, Ben = 81, Eli = 95)\nprint(summary(marks))\nprint(names(which.max(marks)))` },
  { k: 'julia', name: 'Julia', aliases: ['jl'], machine: 'julia', cloud: 'Julia', mode: ['julia', 'julia'], ext: 'jl',
    hello: `marks = [72, 85, 64, 91, 58]\nprintln("average ", sum(marks) / length(marks))` },
  { k: 'perl', name: 'Perl', aliases: ['pl'], machine: 'perl', cloud: 'Perl', mode: ['perl', 'perl'], ext: 'pl', hello: `my @m = (72, 85, 64, 91, 58);\nmy $s = 0; $s += $_ for @m;\nprintf("average %.1f\\n", $s / @m);` },
  { k: 'bash', name: 'Bash', aliases: ['sh', 'zsh', 'shell'], machine: 'bash', cloud: 'Bash script', mode: ['shell', 'shell'], ext: 'sh', hello: `for n in 1 2 3; do\n  echo "line $n"\ndone\necho "today is $(date +%A)"` },
  { k: 'zig', name: 'Zig', aliases: [], cloud: 'Zig', mode: null, ext: 'zig' },
  { k: 'nim', name: 'Nim', aliases: [], cloud: 'Nim', mode: null, ext: 'nim' },
  { k: 'ocaml', name: 'OCaml', aliases: ['ml'], cloud: 'OCaml', mode: ['mllike', 'text/x-ocaml'], ext: 'ml' },
  { k: 'elixir', name: 'Elixir', aliases: ['ex'], cloud: 'Elixir', mode: null, ext: 'ex' },
  { k: 'erlang', name: 'Erlang', aliases: ['erl'], cloud: 'Erlang', mode: ['erlang', 'erlang'], ext: 'erl' },
  { k: 'pascal', name: 'Pascal', aliases: ['pas'], cloud: 'Pascal', mode: ['pascal', 'pascal'], ext: 'pas' },
  { k: 'd', name: 'D', aliases: ['dlang'], cloud: 'D', mode: ['d', 'd'], ext: 'd' },
  { k: 'crystal', name: 'Crystal', aliases: ['cr'], cloud: 'Crystal', mode: ['crystal', 'crystal'], ext: 'cr' },
  { k: 'groovy', name: 'Groovy', aliases: [], cloud: 'Groovy', mode: ['groovy', 'groovy'], ext: 'groovy' },
  { k: 'lisp', name: 'Common Lisp', aliases: ['commonlisp', 'clisp'], cloud: 'Lisp', mode: ['commonlisp', 'commonlisp'], ext: 'lisp' },
  { k: 'powershell', name: 'PowerShell', aliases: ['pwsh', 'ps1'], machine: 'powershell', mode: ['powershell', 'powershell'], ext: 'ps1' },
  { k: 'cmd', name: 'Windows cmd', aliases: ['bat'], machine: 'cmd', mode: null, ext: 'bat' },
];
const BY = new Map(); for (const l of LANGS) { BY.set(l.k, l); for (const a of l.aliases) BY.set(a, l); }
export const langOf = (name) => BY.get(String(name || '').toLowerCase()) || null;
export const langNames = () => [...BY.keys()];
// The language a cell is written in, from its first line (null for Python).
export function cellLang(src) {
  const m = /^\s*%%([\w+#-]+)[ \t]*(?:\n|$)/.exec(src || ''); if (!m) return null;
  const l = langOf(m[1]); return l && l.k !== 'python' ? l : null;
}
export const bodyOf = (src) => String(src || '').replace(/^\s*%%[\w+#-]+[ \t]*\n?/, '');

export function makeLangs(ui) {
  const { store, prefs, savePrefs, openSheet, closeSheet, esc, loadScript } = ui;
  const WANDBOX = () => (store.get('pnb.wandbox', '') || 'https://wandbox.org').replace(/\/+$/, '');
  const sqlDbs = new Map(); // notebook id -> SQLite database
  let SQL = null; let lua = null; let sucrase = null; let compilers = null;

  // ---------- in this browser ----------
  function jsWorker(code, out, stdin = '', timeoutMs = 60000) { // a throwaway worker: no page access, stopped after 60 s
    return new Promise((resolve) => {
      const boot = `const fmt=(a)=>a.map((x)=>typeof x==='string'?x:(()=>{try{return JSON.stringify(x)}catch{return String(x)}})()).join(' ');
        self.console={log:(...a)=>postMessage({k:'o',t:fmt(a)}),info:(...a)=>postMessage({k:'o',t:fmt(a)}),warn:(...a)=>postMessage({k:'e',t:fmt(a)}),error:(...a)=>postMessage({k:'e',t:fmt(a)})};
        self.onmessage=async(e)=>{self.input=e.data.stdin;self.readLines=()=>e.data.stdin.split('\\n');const t0=performance.now();try{await (0,eval)('(async()=>{'+e.data.code+'\\n})()');postMessage({k:'done',ok:true,ms:performance.now()-t0})}catch(err){postMessage({k:'e',t:String(err&&err.stack||err)});postMessage({k:'done',ok:false,ms:performance.now()-t0})}};`;
      const url = URL.createObjectURL(new Blob([boot], { type: 'text/javascript' }));
      const w = new Worker(url); URL.revokeObjectURL(url);
      const end = (ok, ms) => { clearTimeout(t); w.terminate(); resolve({ ok, ms }); };
      const t = setTimeout(() => { out({ kind: 'error', text: `Stopped after ${Math.round(timeoutMs / 1000)} seconds.` }); end(false, timeoutMs); }, timeoutMs);
      w.onmessage = (e) => { const m = e.data; if (m.k === 'o') out({ kind: 'stream', text: `${m.t}\n` }); else if (m.k === 'e') out({ kind: 'error', text: `${m.t}\n` }); else if (m.k === 'done') end(m.ok, m.ms); };
      w.onerror = (e) => { out({ kind: 'error', text: e.message }); end(false, 0); };
      w.postMessage({ code, stdin });
    });
  }
  async function stripTypes(code) {
    if (!sucrase) sucrase = await import(`${JSD}sucrase@3.35.0/+esm`);
    return sucrase.transform(code, { transforms: ['typescript'], disableESTransforms: true }).code;
  }
  async function runSql(code, out, nbId) {
    if (!SQL) {
      await loadScript(`${CDNJS}sql.js/1.12.0/sql-wasm.min.js`);
      SQL = await window.initSqlJs({ locateFile: (f) => `${CDNJS}sql.js/1.12.0/${f}` });
    }
    let db = sqlDbs.get(nbId); if (!db) { db = new SQL.Database(); sqlDbs.set(nbId, db); }
    const t0 = performance.now();
    try {
      const res = db.exec(code);
      for (const r of res) out({ kind: 'table', cols: r.columns, rows: r.values.slice(0, 500), more: Math.max(0, r.values.length - 500) });
      if (!res.length) out({ kind: 'note', text: `Done. ${db.getRowsModified()} row${db.getRowsModified() === 1 ? '' : 's'} changed.` });
      return { ok: true, ms: performance.now() - t0 };
    } catch (e) { out({ kind: 'error', text: `${e.message}\n` }); return { ok: false, ms: performance.now() - t0 }; }
  }
  async function runLua(code, out, stdin = '') {
    if (!lua) {
      const { LuaFactory } = await import(`${JSD}wasmoon@1.16.0/+esm`);
      lua = new LuaFactory(`${JSD}wasmoon@1.16.0/dist/glue.wasm`);
    }
    const engine = await lua.createEngine();
    const t0 = performance.now();
    try {
      let buf = '';
      const flush = () => { if (buf) { out({ kind: 'stream', text: buf }); buf = ''; } };
      engine.global.set('print', (...a) => { buf += `${a.map((x) => (x === null || x === undefined ? 'nil' : String(x))).join('\t')}\n`; if (buf.length > 4000) flush(); });
      engine.global.set('__pn_write', (s) => { buf += s; if (buf.length > 4000) flush(); });
      engine.global.set('__pn_stdin', stdin);
      await engine.doString(`io.write = function(...) for _, v in ipairs({...}) do __pn_write(tostring(v)) end end
        local __lines = {} for l in (__pn_stdin .. '\\n'):gmatch('(.-)\\n') do __lines[#__lines + 1] = l end
        local __i = 0 io.read = function() __i = __i + 1 return __lines[__i] end`);
      await engine.doString(code);
      flush(); return { ok: true, ms: performance.now() - t0 };
    } catch (e) { out({ kind: 'error', text: `${String(e.message || e)}\n` }); return { ok: false, ms: performance.now() - t0 }; } finally { engine.global.close(); }
  }
  async function runBrowser(l, code, out, ctx = {}) {
    if (l.k === 'javascript') return jsWorker(code, out, ctx.stdin);
    if (l.k === 'typescript') { let js; try { js = await stripTypes(code); } catch (e) { out({ kind: 'error', text: `${e.message}\n` }); return { ok: false, ms: 0 }; } return jsWorker(js, out, ctx.stdin); }
    if (l.k === 'sql') return runSql(code, out, ctx.nbId || 'scratch');
    if (l.k === 'lua') return runLua(code, out, ctx.stdin);
    throw new Error(`${l.name} does not run in the browser.`);
  }

  // ---------- Wandbox ----------
  async function compilerFor(l) {
    if (!compilers) {
      let r; try { r = await fetch(`${WANDBOX()}/api/list.json`); } catch { throw new Error('Cannot reach Wandbox. Check your connection, or add a machine.'); }
      if (!r.ok) throw new Error(`Wandbox answered ${r.status}. Try again later.`);
      compilers = await r.json();
    }
    const all = compilers.filter((c) => c.language === l.cloud);
    const pick = all.find((c) => c.version && !/head/i.test(c.name)) || all[0];
    if (!pick) throw new Error(`Wandbox has no ${l.name} compiler right now.`);
    return pick.name;
  }
  // Ask once per device before any code leaves for Wandbox.
  function consent(l) {
    if (prefs.cloudRunOk) return Promise.resolve(true);
    return new Promise((resolve) => {
      openSheet(`<h2>Run ${esc(l.name)} on Wandbox?</h2>
        <p>None of your machines can run ${esc(l.name)} right now, and it cannot run inside the browser. pocnote can send <b>this cell's code</b> to <b>wandbox.org</b>, a free public compiler service, run it there and show the output.</p>
        <ul class="plain"><li>Only the cell you run is sent, never your other cells, files or keys.</li><li>Do not send passwords, tokens or private data.</li><li>Wandbox needs no account. Runs are short and have no internet.</li></ul>
        <p class="hint">To keep code on your own computer instead, add a machine under Where code runs.</p>
        <div class="prow"><button class="btn primary" id="wbOk">Allow on this device</button><button class="btn" id="wbNo">Not now</button></div>`, (p) => {
        p.querySelector('#wbOk').onclick = () => { prefs.cloudRunOk = true; savePrefs(); closeSheet(); resolve(true); };
        p.querySelector('#wbNo').onclick = () => { closeSheet(); resolve(false); };
      }, true);
    });
  }
  async function runCloud(l, code, out, ctx = {}) {
    const compiler = await compilerFor(l);
    if (!ctx.quiet) out({ kind: 'note', text: `Running on Wandbox (${compiler})…` });
    const t0 = performance.now();
    let r;
    for (let tryNo = 0; tryNo < 2; tryNo++) { // Wandbox is free and sometimes busy: try once more
      try {
        r = await fetch(`${WANDBOX()}/api/compile.json`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ compiler, code, stdin: ctx.stdin || '', save: false }) });
      } catch { throw new Error('Cannot reach Wandbox. Check your connection, or add a machine.'); }
      if (![502, 503, 504].includes(r.status)) break;
      if (!ctx.quiet && tryNo === 0) out({ kind: 'note', text: 'Wandbox is busy. Trying once more…' });
    }
    if (!r.ok) throw new Error(r.status >= 502 ? 'Wandbox is busy right now. Try again in a minute, or add a machine with this language.' : `Wandbox answered ${r.status}. Try again in a minute.`);
    const j = await r.json(); const ms = performance.now() - t0;
    const clean = (s) => String(s || '').replace(/\/home\/jail\/|prog\.(cc|cpp|c|java|rs|go|cs|rb|hs|swift|scala)/g, (m) => (m.startsWith('/') ? '' : `main.${l.ext}`));
    if (j.compiler_error) out({ kind: Number(j.status) === 0 ? 'note' : 'error', text: clean(j.compiler_error) });
    if (j.program_output) out({ kind: 'stream', text: j.program_output });
    if (j.program_error) out({ kind: 'error', text: clean(j.program_error) });
    if (j.signal) out({ kind: 'error', text: `Stopped by ${j.signal}.\n` });
    return { ok: Number(j.status) === 0 && !j.signal, ms, signal: j.signal || '', out: j.program_output || '', err: j.program_error || '' };
  }

  return { runBrowser, runCloud, consent, compilerFor, jsWorker, sqlDbs };
}
