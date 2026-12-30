// Tier-1 suggestion engine: instant, offline, grammar-aware.
// Pure functions with no DOM access, so this file can later be replaced by a
// Rust/WASM build with the same API: suggest(ctx) and firstToken(text).

const KEYWORDS = ['False', 'None', 'True', 'and', 'as', 'assert', 'async', 'await', 'break', 'class',
  'continue', 'def', 'del', 'elif', 'else', 'except', 'finally', 'for', 'from', 'global', 'if',
  'import', 'in', 'is', 'lambda', 'nonlocal', 'not', 'or', 'pass', 'raise', 'return', 'try',
  'while', 'with', 'yield'];

const BUILTIN_FUNCS = ['abs', 'all', 'any', 'bool', 'dict', 'divmod', 'enumerate', 'filter', 'float',
  'format', 'input', 'int', 'isinstance', 'len', 'list', 'map', 'max', 'min', 'open', 'print',
  'range', 'repr', 'reversed', 'round', 'set', 'sorted', 'str', 'sum', 'tuple', 'type', 'zip'];

const MODULE_MEMBERS = {
  numpy: ['array(', 'arange(', 'linspace(', 'zeros(', 'ones(', 'mean(', 'median(', 'std(', 'sum(',
    'sqrt(', 'dot(', 'reshape(', 'random.rand(', 'random.randint(', 'random.seed(', 'pi', 'nan'],
  pandas: ['read_csv(', 'DataFrame(', 'Series(', 'concat(', 'merge(', 'to_datetime(', 'isna('],
  'matplotlib.pyplot': ['plot(', 'scatter(', 'bar(', 'hist(', 'show()', 'title(', 'xlabel(',
    'ylabel(', 'legend()', 'figure(', 'subplots(', 'grid(True)', 'savefig('],
  math: ['sqrt(', 'pi', 'floor(', 'ceil(', 'log(', 'sin(', 'cos(', 'factorial(', 'gcd('],
  random: ['randint(', 'random()', 'choice(', 'shuffle(', 'seed(', 'uniform('],
};

const IMPORT_SNIPPETS = ['numpy as np', 'pandas as pd', 'matplotlib.pyplot as plt', 'math', 'random'];

const BLOCK_START = /^\s*(if|elif|while|for|def|class|with|try|except|else|finally)\b/;

function indentOf(line) {
  return (line.match(/^\s*/) || [''])[0];
}

// Remove string literals and comments so brackets inside them are not counted.
function stripStrings(line) {
  return line.replace(/(["'])(?:\\.|(?!\1).)*\1?/g, '""').replace(/#.*$/, '');
}

function unclosed(line) {
  const pairs = { '(': ')', '[': ']', '{': '}' };
  const stack = [];
  for (const ch of stripStrings(line)) {
    if (pairs[ch]) stack.push(pairs[ch]);
    else if (ch === ')' || ch === ']' || ch === '}') {
      if (stack[stack.length - 1] === ch) stack.pop();
    }
  }
  return stack.reverse().join('');
}

// Collect names defined anywhere in the notebook, most recent first.
export function scopeNames(code) {
  const names = new Map();
  const add = (n) => { if (n && /^[A-Za-z_]\w*$/.test(n) && !names.has(n)) names.set(n, true); };
  const lines = code.split('\n').reverse();
  for (const raw of lines) {
    const line = raw.replace(/#.*$/, '');
    let m;
    if ((m = line.match(/^\s*(?:async\s+)?def\s+([A-Za-z_]\w*)\s*\(([^)]*)/))) {
      add(m[1]);
      m[2].split(',').forEach((p) => add(p.split(/[:=]/)[0].replace(/^\*+/, '').trim()));
    } else if ((m = line.match(/^\s*class\s+([A-Za-z_]\w*)/))) add(m[1]);
    else if ((m = line.match(/^\s*for\s+(.+?)\s+in\b/))) m[1].split(',').forEach((v) => add(v.trim()));
    else if ((m = line.match(/^\s*import\s+(.+)$/))) {
      m[1].split(',').forEach((part) => {
        const a = part.trim().split(/\s+as\s+/);
        add((a[1] || a[0]).split('.')[0].trim());
      });
    } else if ((m = line.match(/^\s*from\s+\S+\s+import\s+(.+)$/))) {
      m[1].replace(/[()]/g, '').split(',').forEach((part) => {
        const a = part.trim().split(/\s+as\s+/);
        add((a[1] || a[0]).trim());
      });
    } else if ((m = line.match(/^\s*([A-Za-z_][\w\s,]*?)\s*(?:[+\-*/]?=)(?!=)/))) {
      m[1].split(',').forEach((v) => add(v.trim()));
    }
    if ((m = line.match(/\bwith\b.*\bas\s+([A-Za-z_]\w*)/))) add(m[1]);
  }
  return [...names.keys()];
}

// Map import aliases to module names, e.g. {np: 'numpy', plt: 'matplotlib.pyplot'}.
export function aliases(code) {
  const out = {};
  const re = /^\s*import\s+([\w.]+)(?:\s+as\s+(\w+))?/gm;
  let m;
  while ((m = re.exec(code))) out[m[2] || m[1]] = m[1];
  return out;
}

function push(list, text, label, kind) {
  if (text && !list.some((s) => s.text === text)) list.push({ text, label: label || text, kind, tier: 1 });
}

// ctx: { before: text on the line before the cursor, after: text after it, code: whole notebook }
export function suggest(ctx) {
  const before = ctx.before || '';
  const after = ctx.after || '';
  const code = ctx.code || '';
  const out = [];
  const atEnd = after.trim() === '';
  const indent = indentOf(before);
  const trimmed = before.trim();

  // A comment line or an empty line under a comment is a job for the AI tier.
  if (trimmed.startsWith('#')) return out;

  // 1. Import lines.
  if (/^\s*import\s+\w*$/.test(before) && atEnd) {
    const pre = before.match(/(\w*)$/)[1];
    IMPORT_SNIPPETS.filter((s) => s.startsWith(pre) && s !== pre)
      .forEach((s) => push(out, s.slice(pre.length), s, 'import'));
  }

  // 2. Attribute access on a known module alias: np.ar -> np.array(
  let m = before.match(/([A-Za-z_]\w*)\.(\w*)$/);
  if (m) {
    const mod = aliases(code)[m[1]] || m[1];
    const members = MODULE_MEMBERS[mod];
    if (members) {
      members.filter((x) => x.startsWith(m[2]) && x !== m[2])
        .forEach((x) => push(out, x.slice(m[2].length), `${m[1]}.${x}`, 'member'));
    }
  }

  // 4. Loop and def shortcuts.
  if (atEnd && /^\s*for\s+[A-Za-z_]\w*\s*$/.test(before)) push(out, ' in range(10):', 'in range(10):', 'snippet');
  if (atEnd && /^\s*for\s+[A-Za-z_][\w,\s]*\s+in\s*$/.test(before)) push(out, ' range(10):', 'range(10):', 'snippet');
  if (atEnd && /^\s*def\s+[A-Za-z_]\w*$/.test(before)) push(out, '():\n' + indent + '    ', '():  then indent', 'snippet');

  // 5. Close open brackets.
  const close = unclosed(before);
  if (close && atEnd) push(out, close, close, 'bracket');

  // 6. Block opener missing its colon: add ':' and indent the next line.
  if (atEnd && BLOCK_START.test(before) && !/:\s*$/.test(before) && !unclosed(before)) {
    const bare = /^\s*(else|try|finally)\s*$/.test(before);
    const needsBody = bare || /\S/.test(trimmed.replace(BLOCK_START, ''));
    if (needsBody) push(out, ':\n' + indent + '    ', ':  then indent', 'colon');
  }
  if (atEnd && /:\s*$/.test(before) && BLOCK_START.test(before)) {
    push(out, '\n' + indent + '    ', 'new indented line', 'indent');
  }

  const names = [];
  // 7. Identifier prefix completion (after structural ones): notebook names, then builtins, keywords.
  m = before.match(/(?:^|[^\w.])([A-Za-z_]\w*)$/);
  if (m && !/^\s*(import|from)\s/.test(before)) {
    const pre = m[1];
    const pool = [...scopeNames(code), ...BUILTIN_FUNCS, ...KEYWORDS];
    pool.filter((n) => n.startsWith(pre) && n !== pre).slice(0, 6).forEach((n) => {
      const isFunc = BUILTIN_FUNCS.includes(n);
      push(names, n.slice(pre.length) + (isFunc ? '(' : ''), n + (isFunc ? '(' : ''), 'name');
    });
  }

  // Mid-word, the name being typed matters most; a loop or def header is the exception.
  const midWord = /[A-Za-z_]\w*$/.test(before) && !/^\s*(for|def|class)\s+\w*$/.test(before);
  const merged = midWord ? [...names, ...out] : [...out, ...names];
  return merged.filter((s, i) => merged.findIndex((x) => x.text === s.text) === i).slice(0, 5);
}

// The next token of a suggestion, used by "swipe up" to accept one piece at a time.
export function firstToken(text) {
  const m = text.match(/^(\n[ \t]*|[ \t]+|[A-Za-z_]\w*|\d+(?:\.\d+)?|\S)/);
  return m ? m[0] : text;
}
