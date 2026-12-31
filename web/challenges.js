// Coding challenges: write a solution in Python, JavaScript, C++ or Java, then Run it on the
// examples or Submit it against every test. Python and JavaScript are checked in this browser.
// C++ and Java run on one of your machines, or on Wandbox once you allow it.
import { PROBLEMS, QUIZ, DIFFS } from './challenge-content.js';

export const JUDGE_LANGS = { python: 'Python', javascript: 'JavaScript', cpp: 'C++', java: 'Java' };
const SLOW = { python: 8, javascript: 2, cpp: 1, java: 2 }; // time limit = problem ms × this
const MARK = '@@PN ';

// ---------- generated inputs (the same numbers in every language) ----------
function xorshift(seed) { let x = (seed >>> 0) || 2463534242; return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x; }; }
export function materialize(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v) || !v.gen) return v;
  const g = v;
  if (g.gen === 'seq') return Array.from({ length: g.n }, (_, i) => (g.a || 0) + i * (g.d === undefined ? 1 : g.d));
  if (g.gen === 'rand') { const r = xorshift(g.seed); const span = g.hi - g.lo + 1; return Array.from({ length: g.n }, () => g.lo + (r() % span)); }
  if (g.gen === 'str') return g.parts.map(([s, k]) => s.repeat(k)).join('');
  if (g.gen === 'rstr') { const r = xorshift(g.seed); let s = ''; for (let i = 0; i < g.n; i++) s += g.abc[r() % g.abc.length]; return s; }
  if (g.gen === 'grid') { const r = xorshift(g.seed); const rows = []; for (let i = 0; i < g.rows; i++) { let s = ''; for (let j = 0; j < g.cols; j++) s += g.abc[r() % g.abc.length]; rows.push(s); } return rows; }
  if (g.gen === 'rstrs') { const r = xorshift(g.seed); const out = []; for (let i = 0; i < g.n; i++) { let s = ''; for (let j = 0; j < g.len; j++) s += g.abc[r() % g.abc.length]; out.push(s); } return out; }
  throw new Error(`Unknown generator ${g.gen}`);
}
const describe = (v) => {
  if (v && v.gen) return v.gen === 'seq' ? `${v.n.toLocaleString()} numbers from ${v.a || 0}, step ${v.d === undefined ? 1 : v.d}` : v.gen === 'rand' ? `${v.n.toLocaleString()} random numbers from ${v.lo} to ${v.hi}`
    : v.gen === 'grid' ? `a ${v.rows} × ${v.cols} grid` : v.gen === 'rstrs' ? `${v.n.toLocaleString()} random words` : `a string of ${materialize(v).length.toLocaleString()} characters`;
  const s = JSON.stringify(v); return s.length > 300 ? `${s.slice(0, 300)}… (${Array.isArray(v) ? `${v.length.toLocaleString()} items` : `${s.length} characters`})` : s;
};
export function testsOf(p) { // every test with its arguments and expected answer
  return p.tests.map((t, i) => {
    const raw = t.args || t.gen; const args = raw.map(materialize);
    return { i, raw, args, want: 'want' in t ? t.want : p.ref(...args.map((a) => (Array.isArray(a) ? JSON.parse(JSON.stringify(a)) : a))), example: i < (p.ex || 0), why: t.why, note: t.note };
  });
}

// ---------- types, starter code and literals ----------
const CPP_T = { int: 'int', long: 'long long', double: 'double', bool: 'bool', string: 'string', 'int[]': 'vector<int>', 'double[]': 'vector<double>', 'string[]': 'vector<string>', 'int[][]': 'vector<vector<int>>', ListNode: 'ListNode*', TreeNode: 'TreeNode*', 'list<int>': 'vector<int>', 'list<string>': 'vector<string>', 'list<list<int>>': 'vector<vector<int>>', 'list<list<string>>': 'vector<vector<string>>' };
const JAVA_T = { int: 'int', long: 'long', double: 'double', bool: 'boolean', string: 'String', 'int[]': 'int[]', 'double[]': 'double[]', 'string[]': 'String[]', 'int[][]': 'int[][]', ListNode: 'ListNode', TreeNode: 'TreeNode', 'list<int>': 'List<Integer>', 'list<string>': 'List<String>', 'list<list<int>>': 'List<List<Integer>>', 'list<list<string>>': 'List<List<String>>' };
const PY_T = { int: 'int', long: 'int', double: 'float', bool: 'bool', string: 'str', 'int[]': 'List[int]', 'double[]': 'List[float]', 'string[]': 'List[str]', 'int[][]': 'List[List[int]]', ListNode: 'Optional[ListNode]', TreeNode: 'Optional[TreeNode]', 'list<int>': 'List[int]', 'list<string>': 'List[str]', 'list<list<int>>': 'List[List[int]]', 'list<list<string>>': 'List[List[str]]' };
const cppParam = (t, n) => (/^(vector|string)/.test(CPP_T[t]) && t !== 'string' ? `${CPP_T[t]}& ${n}` : `${CPP_T[t]} ${n}`);
const usesList = (p) => [...p.sig.params.map((x) => x[1]), p.sig.ret].includes('ListNode');
const usesTree = (p) => [...p.sig.params.map((x) => x[1]), p.sig.ret].includes('TreeNode');

export function starter(p, lang) {
  const { name, params, ret } = p.sig;
  const notes = { python: [], javascript: [], cpp: [], java: [] };
  if (usesList(p)) {
    notes.python.push('# class ListNode:\n#     def __init__(self, val=0, next=None):\n#         self.val = val\n#         self.next = next');
    notes.javascript.push('// function ListNode(val, next) { this.val = val ?? 0; this.next = next ?? null; }');
    notes.cpp.push('// struct ListNode { int val; ListNode *next; ListNode(int x) : val(x), next(nullptr) {} };');
    notes.java.push('// class ListNode { int val; ListNode next; ListNode(int val) { this.val = val; } }');
  }
  if (usesTree(p)) {
    notes.python.push('# class TreeNode:\n#     def __init__(self, val=0, left=None, right=None):\n#         self.val, self.left, self.right = val, left, right');
    notes.javascript.push('// function TreeNode(val, left, right) { this.val = val ?? 0; this.left = left ?? null; this.right = right ?? null; }');
    notes.cpp.push('// struct TreeNode { int val; TreeNode *left, *right; TreeNode(int x) : val(x), left(nullptr), right(nullptr) {} };');
    notes.java.push('// class TreeNode { int val; TreeNode left, right; TreeNode(int val) { this.val = val; } }');
  }
  const pre = (lang2) => (notes[lang2].length ? `${notes[lang2].join('\n')}\n\n` : '');
  if (lang === 'python') return `${pre('python')}class Solution:\n    def ${name}(self, ${params.map(([n, t]) => `${n}: ${PY_T[t]}`).join(', ')}) -> ${PY_T[ret]}:\n        pass\n`;
  if (lang === 'javascript') return `${pre('javascript')}/**\n${params.map(([n, t]) => ` * @param {${t}} ${n}`).join('\n')}\n * @return {${ret}}\n */\nfunction ${name}(${params.map((x) => x[0]).join(', ')}) {\n\n}\n`;
  if (lang === 'cpp') return `${pre('cpp')}class Solution {\npublic:\n    ${CPP_T[ret]} ${name}(${params.map(([n, t]) => cppParam(t, n)).join(', ')}) {\n\n    }\n};\n`;
  return `${pre('java')}class Solution {\n    public ${JAVA_T[ret]} ${name}(${params.map(([n, t]) => `${JAVA_T[t]} ${n}`).join(', ')}) {\n\n    }\n}\n`;
}

const q = (s) => JSON.stringify(s);
function lit(lang, t, v) {
  const L = (xs, f) => xs.map(f).join(',');
  if (t === 'int' || t === 'long') return lang === 'cpp' && t === 'long' ? `${v}LL` : lang === 'java' && t === 'long' ? `${v}L` : String(v);
  if (t === 'double') return Number.isInteger(v) ? `${v}.0` : String(v);
  if (t === 'bool') return lang === 'python' ? (v ? 'True' : 'False') : String(v);
  if (t === 'string') return q(v);
  if (t === 'int[]' || t === 'double[]' || t === 'string[]') {
    const et = t.slice(0, -2);
    if (lang === 'python' || lang === 'javascript') return `[${L(v, (x) => lit(lang, et, x))}]`;
    if (lang === 'cpp') return `${CPP_T[t]}{${L(v, (x) => lit(lang, et, x))}}`;
    return `new ${JAVA_T[t]}{${L(v, (x) => lit(lang, et, x))}}`;
  }
  if (t === 'int[][]') {
    if (lang === 'python' || lang === 'javascript') return `[${L(v, (r) => `[${r.join(',')}]`)}]`;
    if (lang === 'cpp') return `vector<vector<int>>{${L(v, (r) => `{${r.join(',')}}`)}}`;
    return `new int[][]{${L(v, (r) => `{${r.join(',')}}`)}}`;
  }
  if (t === 'ListNode') return lang === 'python' ? `__pn_list([${v.join(',')}])` : lang === 'javascript' ? `__pnList([${v.join(',')}])` : lang === 'cpp' ? `__pn_list(vector<int>{${v.join(',')}})` : `PN.list(new int[]{${v.join(',')}})`;
  if (t === 'TreeNode') {
    const items = v.map((x) => (x === null ? { python: 'None', javascript: 'null', cpp: 'PN_NULL', java: 'null' }[lang] : String(x))).join(',');
    return lang === 'python' ? `__pn_tree([${items}])` : lang === 'javascript' ? `__pnTree([${items}])` : lang === 'cpp' ? `__pn_tree(vector<long long>{${items}})` : `PN.tree(new Integer[]{${items}})`;
  }
  throw new Error(`No literal for ${t}`);
}
function genExpr(lang, t, g) { // an expression that builds a generated argument
  const f = { python: (n) => `__pn_${n}`, javascript: (n) => `__pn_${n}`, cpp: (n) => `__pn_${n}`, java: (n) => `PN.${n}` }[lang];
  let e;
  if (g.gen === 'seq') e = `${f('seq')}(${g.n}, ${g.a || 0}, ${g.d === undefined ? 1 : g.d})`;
  else if (g.gen === 'rand') e = `${f('rand')}(${g.n}, ${g.lo}, ${g.hi}, ${g.seed})`;
  else if (g.gen === 'str') e = g.parts.map(([s, k]) => (lang === 'python' ? `${q(s)} * ${k}` : lang === 'cpp' ? `__pn_rep(${q(s)}, ${k})` : `${q(s)}.repeat(${k})`)).join(' + ') || q('');
  else if (g.gen === 'rstr') e = `${f('rstr')}(${g.n}, ${q(g.abc)}, ${g.seed})`;
  else if (g.gen === 'grid') e = `${f('grid')}(${g.rows}, ${g.cols}, ${q(g.abc)}, ${g.seed})`;
  else if (g.gen === 'rstrs') e = `${f('grid')}(${g.n}, ${g.len}, ${q(g.abc)}, ${g.seed})`;
  if (t === 'ListNode') return lang === 'python' ? `__pn_list(${e})` : lang === 'javascript' ? `__pnList(${e})` : lang === 'cpp' ? `__pn_list(${e})` : `PN.list(${e})`;
  return e;
}
const argExpr = (lang, t, raw) => (raw && raw.gen ? genExpr(lang, t, raw) : lit(lang, t, raw));

// ---------- test programs ----------
const PY_HEAD = `import sys, json, time, math, heapq, bisect, itertools, functools, string, collections
from typing import *
from collections import *
from heapq import *
from bisect import *
from functools import lru_cache, cache, reduce
sys.setrecursionlimit(20000)
class ListNode:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next
class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val, self.left, self.right = val, left, right
def __pn_list(a):
    d = t = ListNode()
    for x in a:
        t.next = ListNode(x); t = t.next
    return d.next
def __pn_tree(a):
    if not a or a[0] is None: return None
    root = TreeNode(a[0]); q = deque([root]); i = 1
    while q and i < len(a):
        n = q.popleft()
        if i < len(a) and a[i] is not None: n.left = TreeNode(a[i]); q.append(n.left)
        i += 1
        if i < len(a) and a[i] is not None: n.right = TreeNode(a[i]); q.append(n.right)
        i += 1
    return root
def __pn_conv(v):
    if isinstance(v, ListNode):
        out = []
        while v is not None and len(out) < 1000000: out.append(v.val); v = v.next
        return out
    if isinstance(v, TreeNode):
        out, q = [], deque([v])
        while q:
            n = q.popleft()
            if n is None: out.append(None); continue
            out.append(n.val); q.append(n.left); q.append(n.right)
        while out and out[-1] is None: out.pop()
        return out
    if isinstance(v, (list, tuple)): return [__pn_conv(x) for x in v]
    return v
def __pn_x():
    __pn_x.s = (__pn_x.s ^ (__pn_x.s << 13)) & 0xffffffff; __pn_x.s ^= __pn_x.s >> 17; __pn_x.s = (__pn_x.s ^ (__pn_x.s << 5)) & 0xffffffff; return __pn_x.s
def __pn_seed(s): __pn_x.s = (s & 0xffffffff) or 2463534242
def __pn_seq(n, a, d): return [a + i * d for i in range(n)]
def __pn_rand(n, lo, hi, seed):
    __pn_seed(seed); span = hi - lo + 1; return [lo + __pn_x() % span for _ in range(n)]
def __pn_rstr(n, abc, seed):
    __pn_seed(seed); return "".join(abc[__pn_x() % len(abc)] for _ in range(n))
def __pn_grid(rows, cols, abc, seed):
    __pn_seed(seed); return ["".join(abc[__pn_x() % len(abc)] for _ in range(cols)) for _ in range(rows)]
`;
const JS_HEAD = `function ListNode(val, next) { this.val = val === undefined ? 0 : val; this.next = next === undefined ? null : next; }
function TreeNode(val, left, right) { this.val = val === undefined ? 0 : val; this.left = left === undefined ? null : left; this.right = right === undefined ? null : right; }
const __pnList = (a) => { const d = new ListNode(); let t = d; for (const x of a) { t.next = new ListNode(x); t = t.next; } return d.next; };
const __pnTree = (a) => { if (!a.length || a[0] === null) return null; const root = new TreeNode(a[0]); const q = [root]; let i = 1, h = 0; while (h < q.length && i < a.length) { const n = q[h++]; if (i < a.length && a[i] !== null) { n.left = new TreeNode(a[i]); q.push(n.left); } i++; if (i < a.length && a[i] !== null) { n.right = new TreeNode(a[i]); q.push(n.right); } i++; } return root; };
const __pnConv = (v) => { if (v instanceof ListNode) { const o = []; while (v && o.length < 1e6) { o.push(v.val); v = v.next; } return o; } if (v instanceof TreeNode) { const o = []; const q = [v]; for (let h = 0; h < q.length; h++) { const n = q[h]; if (!n) { o.push(null); continue; } o.push(n.val); q.push(n.left, n.right); } while (o.length && o[o.length - 1] === null) o.pop(); return o; } if (Array.isArray(v)) return v.map(__pnConv); if (v instanceof Int32Array || v instanceof Float64Array) return [...v]; return v === undefined ? null : v; };
let __pnS = 1; const __pnX = () => { __pnS ^= __pnS << 13; __pnS >>>= 0; __pnS ^= __pnS >>> 17; __pnS ^= __pnS << 5; __pnS >>>= 0; return __pnS; }; const __pnSeed = (s) => { __pnS = (s >>> 0) || 2463534242; };
const __pn_seq = (n, a, d) => Array.from({ length: n }, (_, i) => a + i * d);
const __pn_rand = (n, lo, hi, seed) => { __pnSeed(seed); const span = hi - lo + 1; return Array.from({ length: n }, () => lo + (__pnX() % span)); };
const __pn_rstr = (n, abc, seed) => { __pnSeed(seed); let s = ''; for (let i = 0; i < n; i++) s += abc[__pnX() % abc.length]; return s; };
const __pn_grid = (r, c, abc, seed) => { __pnSeed(seed); const o = []; for (let i = 0; i < r; i++) { let s = ''; for (let j = 0; j < c; j++) s += abc[__pnX() % abc.length]; o.push(s); } return o; };
`;
const CPP_HEAD = `#include <bits/stdc++.h>
using namespace std;
struct ListNode { int val; ListNode *next; ListNode() : val(0), next(nullptr) {} ListNode(int x) : val(x), next(nullptr) {} ListNode(int x, ListNode *n) : val(x), next(n) {} };
struct TreeNode { int val; TreeNode *left, *right; TreeNode() : val(0), left(nullptr), right(nullptr) {} TreeNode(int x) : val(x), left(nullptr), right(nullptr) {} TreeNode(int x, TreeNode *l, TreeNode *r) : val(x), left(l), right(r) {} };
const long long PN_NULL = LLONG_MIN;
static ListNode* __pn_list(const vector<int>& a) { ListNode d; ListNode* t = &d; for (int x : a) { t->next = new ListNode(x); t = t->next; } return d.next; }
static TreeNode* __pn_tree(const vector<long long>& a) { if (a.empty() || a[0] == PN_NULL) return nullptr; TreeNode* root = new TreeNode((int)a[0]); deque<TreeNode*> q{root}; size_t i = 1; while (!q.empty() && i < a.size()) { TreeNode* n = q.front(); q.pop_front(); if (i < a.size() && a[i] != PN_NULL) { n->left = new TreeNode((int)a[i]); q.push_back(n->left); } i++; if (i < a.size() && a[i] != PN_NULL) { n->right = new TreeNode((int)a[i]); q.push_back(n->right); } i++; } return root; }
static uint32_t __pn_s = 1; static uint32_t __pn_x() { __pn_s ^= __pn_s << 13; __pn_s ^= __pn_s >> 17; __pn_s ^= __pn_s << 5; return __pn_s; }
static void __pn_seed(long long s) { __pn_s = (uint32_t)s ? (uint32_t)s : 2463534242u; }
static vector<int> __pn_seq(int n, long long a, long long d) { vector<int> v(n); for (int i = 0; i < n; i++) v[i] = (int)(a + i * d); return v; }
static vector<int> __pn_rand(int n, long long lo, long long hi, long long seed) { __pn_seed(seed); unsigned long long span = hi - lo + 1; vector<int> v(n); for (int i = 0; i < n; i++) v[i] = (int)(lo + (long long)(__pn_x() % span)); return v; }
static string __pn_rep(const string& s, int k) { string o; o.reserve(s.size() * k); for (int i = 0; i < k; i++) o += s; return o; }
static string __pn_rstr(int n, const string& abc, long long seed) { __pn_seed(seed); string s(n, ' '); for (int i = 0; i < n; i++) s[i] = abc[__pn_x() % abc.size()]; return s; }
static vector<string> __pn_grid(int r, int c, const string& abc, long long seed) { __pn_seed(seed); vector<string> o(r, string(c, ' ')); for (int i = 0; i < r; i++) for (int j = 0; j < c; j++) o[i][j] = abc[__pn_x() % abc.size()]; return o; }
static string __pn_ser(int v) { return to_string(v); }
static string __pn_ser(long long v) { return to_string(v); }
static string __pn_ser(long v) { return to_string(v); }
static string __pn_ser(double v) { ostringstream o; o << setprecision(12) << v; return o.str(); }
static string __pn_ser(bool v) { return v ? "true" : "false"; }
static string __pn_ser(const string& s) { string o = "\\""; for (char c : s) { if (c == '"' || c == '\\\\') { o += '\\\\'; o += c; } else if (c == '\\n') o += "\\\\n"; else if (c == '\\t') o += "\\\\t"; else if ((unsigned char)c < 32) { char b[8]; snprintf(b, 8, "\\\\u%04x", c); o += b; } else o += c; } return o + "\\""; }
static string __pn_ser(const char* s) { return __pn_ser(string(s)); }
static string __pn_ser(ListNode* v) { string o = "["; bool f = true; int k = 0; while (v && k++ < 1000000) { if (!f) o += ","; o += to_string(v->val); f = false; v = v->next; } return o + "]"; }
static string __pn_ser(TreeNode* v) { vector<string> o; deque<TreeNode*> q{v}; while (!q.empty()) { TreeNode* n = q.front(); q.pop_front(); if (!n) { o.push_back("null"); continue; } o.push_back(to_string(n->val)); q.push_back(n->left); q.push_back(n->right); } while (!o.empty() && o.back() == "null") o.pop_back(); string s = "["; for (size_t i = 0; i < o.size(); i++) { if (i) s += ","; s += o[i]; } return s + "]"; }
template <class T> static string __pn_ser(const vector<T>& v) { string o = "["; for (size_t i = 0; i < v.size(); i++) { if (i) o += ","; o += __pn_ser((T)v[i]); } return o + "]"; }
static string __pn_ser(const vector<bool>& v) { string o = "["; for (size_t i = 0; i < v.size(); i++) { if (i) o += ","; o += v[i] ? "true" : "false"; } return o + "]"; }
`;
const JAVA_HELPERS = `class ListNode { int val; ListNode next; ListNode() {} ListNode(int val) { this.val = val; } ListNode(int val, ListNode next) { this.val = val; this.next = next; } }
class TreeNode { int val; TreeNode left, right; TreeNode() {} TreeNode(int val) { this.val = val; } TreeNode(int val, TreeNode left, TreeNode right) { this.val = val; this.left = left; this.right = right; } }
class PN {
    static int s = 1;
    static int x() { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return s; }
    static void seed(long v) { s = (int) v; if (s == 0) s = (int) 2463534242L; }
    static long ux() { return Integer.toUnsignedLong(x()); }
    static int[] seq(int n, long a, long d) { int[] v = new int[n]; for (int i = 0; i < n; i++) v[i] = (int) (a + i * d); return v; }
    static int[] rand(int n, long lo, long hi, long sd) { seed(sd); long span = hi - lo + 1; int[] v = new int[n]; for (int i = 0; i < n; i++) v[i] = (int) (lo + ux() % span); return v; }
    static String rstr(int n, String abc, long sd) { seed(sd); StringBuilder b = new StringBuilder(); for (int i = 0; i < n; i++) b.append(abc.charAt((int) (ux() % abc.length()))); return b.toString(); }
    static String[] grid(int r, int c, String abc, long sd) { seed(sd); String[] o = new String[r]; for (int i = 0; i < r; i++) { StringBuilder b = new StringBuilder(); for (int j = 0; j < c; j++) b.append(abc.charAt((int) (ux() % abc.length()))); o[i] = b.toString(); } return o; }
    static ListNode list(int[] a) { ListNode d = new ListNode(); ListNode t = d; for (int v : a) { t.next = new ListNode(v); t = t.next; } return d.next; }
    static TreeNode tree(Integer[] a) { if (a.length == 0 || a[0] == null) return null; TreeNode root = new TreeNode(a[0]); ArrayDeque<TreeNode> q = new ArrayDeque<>(); q.add(root); int i = 1; while (!q.isEmpty() && i < a.length) { TreeNode n = q.poll(); if (i < a.length && a[i] != null) { n.left = new TreeNode(a[i]); q.add(n.left); } i++; if (i < a.length && a[i] != null) { n.right = new TreeNode(a[i]); q.add(n.right); } i++; } return root; }
    static String str(String s) { StringBuilder b = new StringBuilder("\\""); for (char c : s.toCharArray()) { if (c == '"' || c == '\\\\') b.append('\\\\').append(c); else if (c == '\\n') b.append("\\\\n"); else if (c < 32) b.append(String.format("\\\\u%04x", (int) c)); else b.append(c); } return b.append('"').toString(); }
    static String ser(Object o) {
        if (o == null) return "null";
        if (o instanceof String) return str((String) o);
        if (o instanceof Character) return str(String.valueOf(o));
        if (o instanceof Double || o instanceof Float) { double d = ((Number) o).doubleValue(); return d == Math.rint(d) && Math.abs(d) < 1e15 ? String.valueOf((long) d) : String.valueOf(d); }
        if (o instanceof Number || o instanceof Boolean) return String.valueOf(o);
        if (o instanceof ListNode) { StringBuilder b = new StringBuilder("["); ListNode n = (ListNode) o; int k = 0; while (n != null && k++ < 1000000) { if (k > 1) b.append(','); b.append(n.val); n = n.next; } return b.append(']').toString(); }
        if (o instanceof TreeNode) { List<String> out = new ArrayList<>(); ArrayDeque<Object> q = new ArrayDeque<>(); q.add(o); while (!q.isEmpty()) { Object x = q.poll(); if (x == NUL) { out.add("null"); continue; } TreeNode t = (TreeNode) x; out.add(String.valueOf(t.val)); q.add(t.left == null ? NUL : t.left); q.add(t.right == null ? NUL : t.right); } while (!out.isEmpty() && out.get(out.size() - 1).equals("null")) out.remove(out.size() - 1); return "[" + String.join(",", out) + "]"; }
        if (o instanceof Iterable) { StringBuilder b = new StringBuilder("["); boolean f = true; for (Object x : (Iterable<?>) o) { if (!f) b.append(','); b.append(ser(x)); f = false; } return b.append(']').toString(); }
        if (o.getClass().isArray()) { int n = java.lang.reflect.Array.getLength(o); StringBuilder b = new StringBuilder("["); for (int i = 0; i < n; i++) { if (i > 0) b.append(','); b.append(ser(java.lang.reflect.Array.get(o, i))); } return b.append(']').toString(); }
        return str(o.toString());
    }
    static final Object NUL = new Object();
}
`;

export function program(lang, p, code, tests) {
  const { name, params } = p.sig;
  const call = (t) => params.map(([n, ty], k) => argExpr(lang, ty, t.raw[k]));
  if (lang === 'python') {
    return `${PY_HEAD}\n${code}\n\n__pn_sol = Solution()\n${tests.map((t) => `try:\n    __pn_a = [${call(t).join(', ')}]\n    __pn_t = time.perf_counter()\n    __pn_r = __pn_sol.${name}(*__pn_a)\n    __pn_ms = (time.perf_counter() - __pn_t) * 1000\n    print(${q(MARK)} + "${t.i} %.3f " % __pn_ms + json.dumps(__pn_conv(__pn_r), separators=(",", ":")), flush=True)\nexcept Exception as __pn_e:\n    print(${q(MARK)} + "${t.i} 0 !" + type(__pn_e).__name__ + ": " + str(__pn_e).replace("\\n", " "), flush=True)\n`).join('')}`;
  }
  if (lang === 'javascript') {
    return `${JS_HEAD}\n${code}\n;\n${tests.map((t) => `try { const __a = [${call(t).join(', ')}]; const __t = performance.now(); const __r = ${name}(...__a); const __ms = performance.now() - __t; console.log(${q(MARK)} + "${t.i} " + __ms.toFixed(3) + " " + JSON.stringify(__pnConv(__r))); } catch (__e) { console.log(${q(MARK)} + "${t.i} 0 !" + String(__e && __e.message || __e).replace(/\\n/g, " ")); }\n`).join('')}`;
  }
  if (lang === 'cpp') {
    return `${CPP_HEAD}\n${code}\n\nint main() {\n    ios::sync_with_stdio(false);\n${tests.map((t) => `    {\n${params.map(([n, ty], k) => `        auto __a${k} = ${call(t)[k]};`).join('\n')}\n        auto __t = chrono::steady_clock::now();\n        auto __r = Solution().${name}(${params.map((_, k) => `__a${k}`).join(', ')});\n        double __ms = chrono::duration<double, milli>(chrono::steady_clock::now() - __t).count();\n        cout << ${q(MARK)} << ${t.i} << " " << fixed << setprecision(3) << __ms << " " << __pn_ser(__r) << endl;\n    }\n`).join('')}    return 0;\n}\n`;
  }
  // Java: lift the user's imports to the top
  const imports = []; const body = code.replace(/^\s*import\s+[\w.*]+\s*;\s*$/gm, (m) => { imports.push(m.trim()); return ''; });
  return `import java.util.*;\nimport java.util.function.*;\nimport java.util.stream.*;\n${imports.join('\n')}\n${JAVA_HELPERS}\n${body}\n\nclass Main {\n    public static void main(String[] args) {\n${tests.map((t) => `        try {\n${params.map(([n, ty], k) => `            ${JAVA_T[ty]} __a${k} = ${call(t)[k]};`).join('\n')}\n            long __t = System.nanoTime();\n            Object __r = new Solution().${name}(${params.map((_, k) => `__a${k}`).join(', ')});\n            double __ms = (System.nanoTime() - __t) / 1e6;\n            System.out.println(${q(MARK)} + ${t.i} + " " + String.format("%.3f", __ms) + " " + PN.ser(__r));\n        } catch (Throwable __e) { System.out.println(${q(MARK)} + ${t.i} + " 0 !" + __e.toString().replace("\\n", " ")); }\n`).join('')}    }\n}\n`;
}

// ---------- comparing answers ----------
const canon = (v) => JSON.stringify(v);
function sameFloat(a, b) {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= 1e-5 * Math.max(1, Math.abs(b));
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => sameFloat(x, b[i]));
  return canon(a) === canon(b);
}
export function same(got, want, mode = 'exact') {
  if (mode === 'float') return sameFloat(got, want);
  if (mode === 'unordered' || mode === 'nested') {
    if (!Array.isArray(got) || !Array.isArray(want) || got.length !== want.length) return false;
    const norm = (x) => (mode === 'nested' && Array.isArray(x) ? [...x].map(canon).sort().join('|') : canon(x));
    const a = got.map(norm).sort(); const b = want.map(norm).sort();
    return a.every((x, i) => x === b[i]);
  }
  return canon(got) === canon(want);
}
// Read the program's output and decide the verdict.
export function judge(p, lang, tests, stdout, stderr, info = {}) {
  const res = new Map(); const userOut = [];
  for (const line of String(stdout).split('\n')) {
    if (line.startsWith(MARK)) { const m = /^@@PN (\d+) ([\d.]+) ([\s\S]*)$/.exec(line); if (m) res.set(Number(m[1]), { ms: Number(m[2]), raw: m[3] }); } else if (line.trim()) userOut.push(line);
  }
  const limit = (p.ms || 1000) * SLOW[lang];
  const base = { total: tests.length, stdout: userOut.join('\n').slice(0, 4000), limit };
  if (!res.size && info.compileError) return { ...base, verdict: 'Compile Error', passed: 0, message: info.compileError };
  let passed = 0; let ms = 0;
  for (const t of tests) {
    const r = res.get(t.i);
    if (!r) {
      if (info.timedOut || info.killed) return { ...base, verdict: 'Time Limit Exceeded', passed, test: t, message: info.timedOut ? `Stopped after ${Math.round(info.timedOut / 1000)} seconds.` : String(info.killed) };
      return { ...base, verdict: 'Runtime Error', passed, test: t, message: (stderr || 'The program stopped before this test.').slice(-3000) };
    }
    if (r.raw.startsWith('!')) return { ...base, verdict: 'Runtime Error', passed, test: t, message: r.raw.slice(1) };
    let got; try { got = JSON.parse(r.raw); } catch { return { ...base, verdict: 'Wrong Answer', passed, test: t, got: r.raw }; }
    if (got === null && (p.sig.ret === 'ListNode' || p.sig.ret === 'TreeNode')) got = []; // an empty list or tree
    if (!same(got, t.want, p.compare)) return { ...base, verdict: 'Wrong Answer', passed, test: t, got };
    if (r.ms > limit) return { ...base, verdict: 'Time Limit Exceeded', passed, test: t, message: `This test took ${Math.round(r.ms)} ms. The limit for ${JUDGE_LANGS[lang]} is ${limit} ms.` };
    passed++; ms += r.ms;
  }
  return { ...base, verdict: 'Accepted', passed, ms };
}

// ---------- screens ----------
export function makeChallenges(ui) {
  const { $, esc, toast, setTop, actions, go, store, prefs, savePrefs, md, openSheet, closeSheet, showPop, celebrate } = ui;
  const load = () => ({ solved: {}, code: {}, subs: {}, daily: {}, ...store.get('pnb.chal', {}) });
  const save = (s) => store.set('pnb.chal', s);
  let pyJudge = null; let ed = null; let busy = false; let quizState = null;
  const byId = (id) => PROBLEMS.find((x) => x.id === id);
  const today = () => new Date().toISOString().slice(0, 10);
  const dailyId = () => { const d = today(); let h = 0; for (const c of d) h = (h * 31 + c.charCodeAt(0)) >>> 0; return PROBLEMS[h % PROBLEMS.length].id; };
  const diffClass = (d) => `d-${d.toLowerCase()}`;
  const stats = () => { const s = load(); const n = Object.keys(s.solved).filter(byId).length; return { solved: n, xp: Object.keys(s.solved).reduce((a, id) => a + ({ Easy: 10, Medium: 25, Hard: 50 }[(byId(id) || {}).diff] || 0), 0), streak: streak(s) }; };
  function streak(s) { const days = new Set(Object.values(s.subs).flat().filter((x) => x.verdict === 'Accepted').map((x) => new Date(x.at).toISOString().slice(0, 10))); let n = 0; const d = new Date(); if (!days.has(d.toISOString().slice(0, 10))) d.setUTCDate(d.getUTCDate() - 1); while (days.has(d.toISOString().slice(0, 10))) { n++; d.setUTCDate(d.getUTCDate() - 1); } return n; }
  const pushStats = () => ui.account && ui.account.pushStats(stats());

  // ---------- list ----------
  let filt = { diff: 'All', tag: '', q: '', state: 'All' };
  function renderList() {
    setTop({ title: 'Challenges' }); document.body.classList.add('home');
    const s = load(); const st = stats(); const did = dailyId(); const dp = byId(did);
    const counts = DIFFS.map((d) => [d, PROBLEMS.filter((p) => p.diff === d).length, PROBLEMS.filter((p) => p.diff === d && s.solved[p.id]).length]);
    const tags = [...new Set(PROBLEMS.flatMap((p) => p.tags))].sort();
    const list = PROBLEMS.filter((p) => (filt.diff === 'All' || p.diff === filt.diff) && (!filt.tag || p.tags.includes(filt.tag)) && (!filt.q || p.title.toLowerCase().includes(filt.q.toLowerCase()))
      && (filt.state === 'All' || (filt.state === 'Solved' ? s.solved[p.id] : !s.solved[p.id])));
    const me = ui.account && ui.account.user();
    $('view').innerHTML = `${ui.tabs('challenges')}
      <div class="chalhead">
        <div class="ring" style="--p:${Math.round(100 * st.solved / PROBLEMS.length)}"><b>${st.solved}</b><small>of ${PROBLEMS.length}</small></div>
        <div class="dbars">${counts.map(([d, n, k]) => `<div class="dbar ${diffClass(d)}"><span>${d}</span><i><u style="width:${(100 * k) / n}%"></u></i><small>${k}/${n}</small></div>`).join('')}</div>
      </div>
      <button class="daily" data-open="${did}"><span class="dlab">Daily challenge · ${new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span><b>${esc(dp.title)}</b><span class="chip ${diffClass(dp.diff)}">${dp.diff}</span>${s.solved[did] ? '<span class="donechk">✓ solved</span>' : ''}</button>
      <div class="chalbtns"><button class="btn" id="chLb">🏆 Leaderboard</button><button class="btn" id="chQuiz">❓ Quick quiz</button></div>
      <div class="chalfilters">
        <input id="chQ" type="search" placeholder="Search problems" value="${esc(filt.q)}" aria-label="Search problems">
        <div class="segs">${['All', ...DIFFS].map((d) => `<button data-diff="${d}" aria-pressed="${filt.diff === d}">${d}</button>`).join('')}</div>
        <select id="chTag" aria-label="Topic"><option value="">All topics</option>${tags.map((t) => `<option ${filt.tag === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>
        <select id="chState" aria-label="Status">${['All', 'Solved', 'To do'].map((x) => `<option ${filt.state === x ? 'selected' : ''}>${x}</option>`).join('')}</select>
      </div>
      <ul class="list plist problist">${list.map((p, n) => `<li><button class="row" data-open="${p.id}"><span class="pstate ${s.solved[p.id] ? 'ok' : (s.subs[p.id] || []).length ? 'tried' : ''}" aria-label="${s.solved[p.id] ? 'Solved' : 'Not solved'}">${s.solved[p.id] ? '✓' : (s.subs[p.id] || []).length ? '•' : ''}</span>
        <span class="grow"><b>${PROBLEMS.indexOf(p) + 1}. ${esc(p.title)}</b><small>${p.tags.map(esc).join(' · ')}</small></span><span class="chip ${diffClass(p.diff)}">${p.diff}</span></button></li>`).join('') || '<li class="empty">No problems match.</li>'}</ul>
      ${me ? '' : '<p class="hint center">Sign in (person icon, top right) to keep your progress on every device and join the leaderboard.</p>'}`;
    const v = $('view');
    v.onclick = (e) => { const o = e.target.closest('[data-open]'); if (o) go(`challenge/${o.dataset.open}`); const d = e.target.closest('[data-diff]'); if (d) { filt.diff = d.dataset.diff; renderList(); } };
    $('chQ').oninput = (e) => { filt.q = e.target.value; const pos = e.target.selectionStart; renderList(); const i = $('chQ'); i.focus(); i.setSelectionRange(pos, pos); };
    $('chTag').onchange = (e) => { filt.tag = e.target.value; renderList(); };
    $('chState').onchange = (e) => { filt.state = e.target.value; renderList(); };
    $('chLb').onclick = openLeaderboard; $('chQuiz').onclick = () => go('quiz');
    actions([{ label: 'Daily challenge', icon: '', primary: true, act: () => go(`challenge/${did}`) }]);
    $('menuBtn').onclick = (e) => showPop(e.currentTarget, [{ label: 'Clear my challenge progress', danger: true, act: async () => { if (await ui.confirmDlg('Clear challenge progress?', 'Solved problems, saved code and submissions on this device go back to empty.', 'Clear')) { save({}); renderList(); } } }]);
  }

  async function openLeaderboard() {
    openSheet('<h2>Leaderboard</h2><p class="hint">Loading…</p>');
    let rows = []; try { rows = (await ui.account.leaderboard()).rows; } catch (e) { $('panel').innerHTML = `<div class="grab"></div><h2>Leaderboard</h2><p class="err">${esc(e.message)}</p>`; return; }
    const me = ui.account.user();
    $('panel').innerHTML = `<div class="grab"></div><h2>Leaderboard</h2><p class="hint">Members who chose to be listed, by problems solved.</p>
      <ol class="lb">${rows.map((r, i) => `<li class="${me && r.handle === me.handle ? 'me' : ''}"><span class="lbn">${i + 1}</span>${ui.account.avatar(r, 30)}<span class="grow"><b>${esc(r.name)}</b><small>@${esc(r.handle)}${r.streak ? ` · 🔥 ${r.streak}` : ''}</small></span><b class="lbs">${r.solved}</b></li>`).join('') || '<li class="empty">Nobody is listed yet. Be the first!</li>'}</ol>
      ${me ? (me.board ? '' : '<p class="hint">You are not listed. Turn it on in your account.</p>') : '<p class="hint">Sign in to appear here.</p>'}`;
  }

  // ---------- one problem ----------
  let tab = 'desc'; let lastResult = null; let custom = null;
  function renderProblem(id) {
    const p = byId(id); if (!p) { go('challenges'); return; }
    document.body.classList.add('wide', 'chalview');
    setTop({ title: p.title, back: 'Challenges' });
    const s = load(); const lang = prefs.chalLang || 'python';
    const code = ((s.code[id] || {})[lang]) || starter(p, lang);
    const exTests = testsOf(p).filter((t) => t.example);
    if (!custom || custom.id !== id) custom = { id, vals: p.sig.params.map((_, k) => JSON.stringify(exTests[0].args[k])) };
    $('view').innerHTML = `<div class="chal">
      <nav class="ctabs" role="tablist">${[['desc', 'Problem'], ['code', 'Code'], ['result', 'Result'], ['subs', 'Submissions']].map(([k, n]) => `<button role="tab" data-tab="${k}" aria-selected="${tab === k}">${n}</button>`).join('')}</nav>
      <section class="cpane cdesc" data-pane="desc">
        <h2>${PROBLEMS.indexOf(p) + 1}. ${esc(p.title)}</h2>
        <div class="ctags"><span class="chip ${diffClass(p.diff)}">${p.diff}</span>${p.tags.map((t) => `<span class="chip">${esc(t)}</span>`).join('')}${s.solved[id] ? '<span class="chip okc">✓ Solved</span>' : ''}</div>
        <div class="md">${md(p.text)}</div>
        ${exTests.map((t, k) => `<div class="cex"><b>Example ${k + 1}</b><pre><span>Input:</span> ${esc(p.sig.params.map(([n], j) => `${n} = ${describe(t.raw[j])}`).join(', '))}\n<span>Output:</span> ${esc(JSON.stringify(t.want))}${t.why ? `\n<span>Why:</span> ${esc(t.why)}` : ''}</pre></div>`).join('')}
        <b class="csub">Limits</b><ul class="climits">${p.constraints.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
        ${p.hints.map((h, k) => `<details class="chint"><summary>Hint ${k + 1}</summary><p>${md(h)}</p></details>`).join('')}
        <details class="chint" ${s.solved[id] ? '' : 'data-locked'}><summary>Solution and explanation${s.solved[id] ? '' : ' (try first!)'}</summary><div class="md">${md(p.editorial)}</div><pre class="code cm-s-pnb" id="edCode"></pre></details>
      </section>
      <section class="cpane ccode" data-pane="code">
        <div class="cbar"><select id="cLang" aria-label="Language">${Object.entries(JUDGE_LANGS).map(([k, n]) => `<option value="${k}" ${k === lang ? 'selected' : ''}>${n}</option>`).join('')}</select>
          <span class="grow"></span><span class="cwhere">${lang === 'python' || lang === 'javascript' ? 'Checked in this browser' : 'Your machine, or Wandbox'}</span><button class="icon" id="cReset" title="Start over with the empty template" aria-label="Reset code">↺</button></div>
        <div class="ceditor" id="cEd"></div>
        <details class="ccase" open><summary>Test case for Run</summary>${p.sig.params.map(([n, t], k) => `<label class="field"><span>${esc(n)} <small>(${esc(t)}, as JSON)</small></span><input data-arg="${k}" value="${esc(custom.vals[k])}" spellcheck="false" autocapitalize="off"></label>`).join('')}</details>
      </section>
      <section class="cpane cres" data-pane="result" id="cRes">${resultHTML(p)}</section>
      <section class="cpane csubs" data-pane="subs">${subsHTML(id)}</section>
    </div>`;
    const v = $('view');
    v.querySelectorAll('.ctabs [data-tab]').forEach((b) => b.onclick = () => { tab = b.dataset.tab; v.querySelectorAll('.ctabs [data-tab]').forEach((x) => x.setAttribute('aria-selected', x === b)); v.querySelector('.chal').dataset.tab = tab; if (tab === 'code' && ed) ed.refresh(); });
    v.querySelector('.chal').dataset.tab = tab;
    v.querySelectorAll('[data-arg]').forEach((inp) => inp.oninput = () => { custom.vals[Number(inp.dataset.arg)] = inp.value; });
    ui.loadMode(lang).then(() => {
      ed = CodeMirror($('cEd'), { value: code, mode: { python: 'python', javascript: 'javascript', cpp: 'text/x-c++src', java: 'text/x-java' }[lang], theme: 'pnb', indentUnit: 4, lineNumbers: true, inputStyle: 'contenteditable', viewportMargin: Infinity, matchBrackets: true, autoCloseBrackets: true,
        extraKeys: { 'Ctrl-Enter': () => run(p, false), 'Cmd-Enter': () => run(p, false), 'Shift-Ctrl-Enter': () => run(p, true), Tab: (cm) => (cm.somethingSelected() ? cm.indentSelection('add') : cm.replaceSelection(' '.repeat(cm.getOption('indentUnit')), 'end')) } });
      let t; ed.on('change', () => { clearTimeout(t); t = setTimeout(() => { const s2 = load(); (s2.code[id] = s2.code[id] || {})[lang] = ed.getValue(); save(s2); }, 400); });
    });
    if (s.solved[id]) ui.loadMode('python').then(() => CodeMirror.runMode(p.py, 'python', $('edCode')));
    else v.querySelector('[data-locked]').addEventListener('toggle', function once() { this.removeEventListener('toggle', once); CodeMirror.runMode(p.py, 'python', $('edCode')); });
    $('cLang').onchange = (e) => { prefs.chalLang = e.target.value; savePrefs(); renderProblem(id); };
    $('cReset').onclick = async () => { if (await ui.confirmDlg('Start over?', 'Your code for this problem in this language goes back to the empty template.', 'Start over')) { const s2 = load(); if (s2.code[id]) delete s2.code[id][lang]; save(s2); renderProblem(id); } };
    actions([{ label: 'Run', icon: ui.ICON.play, act: () => run(p, false) }, { label: 'Submit', primary: true, act: () => run(p, true) }]);
    $('menuBtn').onclick = (e) => showPop(e.currentTarget, [{ label: 'Open in a notebook', act: () => ui.openCodeAsNotebook(p.title, lang === 'python' ? `${ed ? ed.getValue() : code}\n\nprint(Solution().${p.sig.name}(${exTests[0].raw.map((a) => JSON.stringify(a)).join(', ')}))` : `%%${lang}\n${ed ? ed.getValue() : code}`) }, { label: 'Next problem', act: () => go(`challenge/${PROBLEMS[(PROBLEMS.indexOf(p) + 1) % PROBLEMS.length].id}`) }]);
  }
  const VCLASS = { Accepted: 'v-ok', 'Wrong Answer': 'v-bad', 'Runtime Error': 'v-bad', 'Compile Error': 'v-bad', 'Time Limit Exceeded': 'v-warn' };
  function resultHTML(p) {
    const r = lastResult && lastResult.id === p.id ? lastResult : null;
    if (!r) return '<div class="empty"><b>No result yet</b>Press Run to try the examples and your test case, or Submit to check every test.</div>';
    if (r.running) return `<div class="crun"><span class="spin"></span>${esc(r.running)}</div>`;
    const t = r.test;
    return `<div class="verdict ${VCLASS[r.verdict] || 'v-bad'}"><b>${esc(r.verdict)}</b><span>${r.submit ? `${r.passed} / ${r.total} tests passed` : `${r.passed} / ${r.total} checks passed`}${r.verdict === 'Accepted' ? ` · ${r.ms < 1 ? '<1' : Math.round(r.ms)} ms` : ''} · ${JUDGE_LANGS[r.lang]}${r.where ? ` · ${esc(r.where)}` : ''}</span></div>
      ${r.verdict === 'Accepted' && r.submit ? `<p class="hint">Nice work! ${r.first ? `+${{ Easy: 10, Medium: 25, Hard: 50 }[p.diff]} XP.` : 'You solved this one before.'} Try the <button class="linkbtn" data-next>next problem</button>.</p>` : ''}
      ${r.verdict === 'Accepted' && !r.submit ? '<p class="hint">The examples pass. Press <b>Submit</b> to check the hidden tests too.</p>' : ''}
      ${t ? `<div class="cfail"><b>${t.example ? `Example ${t.i + 1}` : t.custom ? 'Your test case' : `Test ${t.i + 1}${t.note ? ` (${esc(t.note)})` : ''}`}</b>
        <pre><span>Input:</span> ${esc(p.sig.params.map(([n], j) => `${n} = ${describe(t.raw[j])}`).join(', '))}${'got' in r ? `\n<span>Your output:</span> ${esc(describe(r.got))}` : ''}${t.want !== undefined && r.verdict !== 'Compile Error' ? `\n<span>Expected:</span> ${esc(describe(t.want))}` : ''}</pre></div>` : ''}
      ${r.message ? `<pre class="cmsg">${esc(r.message)}</pre>` : ''}
      ${r.stdout ? `<b class="csub">What your code printed</b><pre class="cout">${esc(r.stdout)}</pre>` : ''}`;
  }
  function subsHTML(id) {
    const subs = load().subs[id] || [];
    return subs.length ? `<ul class="list subl">${subs.map((x) => `<li class="row"><span class="grow"><b class="${VCLASS[x.verdict] || ''}">${esc(x.verdict)}</b><small>${new Date(x.at).toLocaleString()} · ${JUDGE_LANGS[x.lang]}</small></span><small>${x.verdict === 'Accepted' ? `${Math.round(x.ms)} ms` : `${x.passed}/${x.total}`}</small></li>`).join('')}</ul>` : '<div class="empty"><b>No submissions yet</b>Submit a solution to see it here.</div>';
  }
  function showResult(p, r) {
    lastResult = { ...r, id: p.id }; const el = $('cRes'); if (!el) return;
    el.innerHTML = resultHTML(p); el.querySelector('[data-next]')?.addEventListener('click', () => go(`challenge/${PROBLEMS[(PROBLEMS.indexOf(p) + 1) % PROBLEMS.length].id}`));
    tab = 'result'; const v = $('view'); v.querySelectorAll('.ctabs [data-tab]').forEach((x) => x.setAttribute('aria-selected', x.dataset.tab === 'result')); const c = v.querySelector('.chal'); if (c) c.dataset.tab = 'result';
  }

  // Run the program for one language and collect its output.
  async function execute(lang, prog, totalLimitMs) {
    if (lang === 'python') return runPython(prog, totalLimitMs);
    if (lang === 'javascript') { let out = ''; let err = ''; const r = await ui.langs.jsWorker(prog, (o) => { if (o.kind === 'stream') out += o.text; else err += o.text; }, '', totalLimitMs); return { out, err, timedOut: !r.ok && /Stopped after/.test(err) ? totalLimitMs : 0, where: 'in this browser' }; }
    let out = ''; let err = ''; let compileError = '';
    const r = await ui.runCompiled(lang, prog, (o) => { if (o.kind === 'stream') out += o.text; else if (o.kind === 'error') err += o.text; else if (o.kind === 'note' && /error/i.test(o.text)) err += o.text; });
    if (!out.includes(MARK) && /error/i.test(err)) compileError = err.replace(/\/home\/jail\//g, '').slice(0, 4000);
    return { out, err, compileError, killed: /Stopped by|Killed|SIGKILL|SIGXCPU|timed? ?out/i.test(err) ? err.slice(-400) : '', where: r.where };
  }
  function runPython(prog, limitMs) {
    return new Promise((resolve) => {
      if (!pyJudge) {
        const src = `importScripts('https://cdn.jsdelivr.net/pyodide/v${ui.PYODIDE}/full/pyodide.js'); let py = null;
          onmessage = async (e) => { if (!py) { py = await loadPyodide({ indexURL: 'https://cdn.jsdelivr.net/pyodide/v${ui.PYODIDE}/full/' }); }
            let out = '', err = ''; py.setStdout({ batched: (s) => { out += s + '\\n'; } }); py.setStderr({ batched: (s) => { err += s + '\\n'; } });
            try { py.runPython(e.data); } catch (x) { err += String(x.message || x); }
            postMessage({ out, err }); };`;
        const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' })); pyJudge = new Worker(url); URL.revokeObjectURL(url); pyJudge.ready = false;
      }
      const w = pyJudge; const extra = w.ready ? 0 : 60000; // the first run also downloads Python
      const timer = setTimeout(() => { w.terminate(); pyJudge = null; resolve({ out: '', err: '', timedOut: limitMs }); }, limitMs + extra);
      w.onmessage = (e) => { clearTimeout(timer); w.ready = true; const err = e.data.err.replace(/File "<exec>", /g, ''); resolve({ out: e.data.out, err, where: 'in this browser' }); };
      w.postMessage(prog);
    });
  }

  async function run(p, submit) {
    if (busy) { toast('Still checking. One moment.'); return; }
    const lang = prefs.chalLang || 'python'; const code = ed ? ed.getValue() : '';
    let tests = testsOf(p);
    if (!submit) {
      tests = tests.filter((t) => t.example);
      try { // the person's own test case: its answer comes from the reference solution
        const args = custom.vals.map((s) => JSON.parse(s));
        const sameAsEx = tests.some((t) => JSON.stringify(t.args) === JSON.stringify(args));
        if (!sameAsEx) tests.push({ i: p.tests.length, raw: args, args, want: p.ref(...JSON.parse(JSON.stringify(args))), custom: true });
      } catch { toast('Your test case is not valid JSON. Running the examples only.', 4500); }
    }
    busy = true;
    showResult(p, { running: lang === 'python' && !(pyJudge && pyJudge.ready) ? 'Starting Python (the first time takes a few seconds)…' : lang === 'cpp' || lang === 'java' ? `Compiling and running ${JUDGE_LANGS[lang]}…` : 'Running…', lang });
    let r;
    try {
      const limit = (p.ms || 1000) * SLOW[lang];
      const ex = await execute(lang, program(lang, p, code, tests), Math.max(8000, limit * tests.length + 5000));
      r = { ...judge(p, lang, tests, ex.out, ex.err, ex), lang, submit, where: ex.where };
    } catch (e) { r = { verdict: 'Could not run', message: e.message, passed: 0, total: tests.length, lang, submit }; }
    busy = false;
    if (submit && r.verdict !== 'Could not run') {
      const s = load(); r.first = r.verdict === 'Accepted' && !s.solved[p.id];
      (s.subs[p.id] = s.subs[p.id] || []).unshift({ at: Date.now(), lang, verdict: r.verdict, ms: r.ms || 0, passed: r.passed, total: r.total });
      s.subs[p.id] = s.subs[p.id].slice(0, 30);
      if (r.verdict === 'Accepted' && !s.solved[p.id]) s.solved[p.id] = { at: Date.now(), lang, ms: r.ms };
      save(s); pushStats();
      const sl = $('view').querySelector('.csubs'); if (sl) sl.innerHTML = subsHTML(p.id);
    }
    showResult(p, r);
    if (r.verdict === 'Accepted' && submit) celebrate && celebrate(r.first ? 'big' : 'small'); else if (submit && r.verdict !== 'Accepted') ui.react && ui.react('fail');
  }

  // ---------- quick quiz ----------
  function renderQuiz() {
    setTop({ title: 'Quick quiz', back: 'Challenges' });
    if (!quizState) { const order = QUIZ.map((_, i) => i).sort(() => Math.random() - 0.5).slice(0, 10); quizState = { order, k: 0, score: 0, picked: null }; }
    const st = quizState;
    if (st.k >= st.order.length) {
      $('view').innerHTML = `<div class="quizdone"><div class="ring" style="--p:${st.score * 10}"><b>${st.score}</b><small>of ${st.order.length}</small></div><h2>${st.score >= 8 ? 'Excellent!' : st.score >= 5 ? 'Good going!' : 'Keep practising!'}</h2><p class="hint">Each quiz picks 10 of ${QUIZ.length} questions.</p></div>`;
      if (st.score >= 8) celebrate && celebrate('big');
      actions([{ label: 'New quiz', primary: true, act: () => { quizState = null; renderQuiz(); } }, { label: 'Back to challenges', act: () => go('challenges') }]);
      return;
    }
    const item = QUIZ[st.order[st.k]];
    const opts = item.a.map((t, i) => ({ t, ok: i === item.ok })); const seed = st.order[st.k] * 7 + 3; opts.sort((a, b) => ((a.t.length * seed) % 11) - ((b.t.length * seed) % 11));
    $('view').innerHTML = `<div class="quiz"><div class="qprog"><i style="width:${(100 * st.k) / st.order.length}%"></i></div><small class="hint">Question ${st.k + 1} of ${st.order.length} · score ${st.score}</small>
      <h2 class="${item.code ? 'mono' : ''}">${esc(item.q)}</h2>
      <div class="qopts">${opts.map((o, i) => `<button class="qopt" data-i="${i}">${esc(o.t)}</button>`).join('')}</div><div id="qWhy"></div></div>`;
    actions([]);
    $('view').querySelectorAll('.qopt').forEach((b) => b.onclick = () => {
      if (st.picked !== null) return; st.picked = Number(b.dataset.i); const ok = opts[st.picked].ok; if (ok) st.score++;
      $('view').querySelectorAll('.qopt').forEach((x, i) => { x.classList.toggle('right', opts[i].ok); x.classList.toggle('wrong', i === st.picked && !ok); x.disabled = true; });
      $('qWhy').innerHTML = `<p class="${ok ? 'good' : 'bad'}"><b>${ok ? 'Right!' : 'Not quite.'}</b> ${esc(item.why)}</p>`;
      if (ok) ui.react && ui.react('ok'); else ui.react && ui.react('fail');
      actions([{ label: st.k + 1 < st.order.length ? 'Next question' : 'See my score', primary: true, act: () => { st.k++; st.picked = null; renderQuiz(); } }]);
    });
  }

  return { renderList, renderProblem, renderQuiz, pushStats, stats };
}
