// Checks every coding challenge: the examples agree with the reference answer, and the reference
// solutions pass every test through the real harness in Python, JavaScript, C++ and Java.
// Needs python3, node, g++ and javac on this computer. Usage: node tests/challenge_test.mjs [problem id]
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PROBLEMS, QUIZ } from '../web/challenge-content.js';
import { program, judge, testsOf, same, starter } from '../web/challenges.js';

let pass = 0; let fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else { fail++; console.log('  FAIL', name, String(info).slice(0, 600)); } };
const dir = mkdtempSync(join(tmpdir(), 'pn-chal-'));
const run = (cmd, args, opts = {}) => { try { return { out: execFileSync(cmd, args, { cwd: dir, encoding: 'utf8', maxBuffer: 1 << 28, timeout: 120000, stdio: ['pipe', 'pipe', 'pipe'], ...opts }), err: '' }; } catch (e) { return { out: e.stdout || '', err: (e.stderr || '') + String(e.message).slice(0, 300) }; } };
function exec(lang, prog) {
  if (lang === 'python') { writeFileSync(join(dir, 'main.py'), prog); return run('python3', ['main.py']); }
  if (lang === 'javascript') { writeFileSync(join(dir, 'main.mjs'), `${prog}`); return run('node', ['main.mjs']); }
  if (lang === 'cpp') { writeFileSync(join(dir, 'main.cpp'), prog); const c = run('g++', ['-O2', '-std=c++17', 'main.cpp', '-o', 'main']); if (c.err) return { out: '', err: c.err, compileError: c.err }; return run(join(dir, 'main'), []); }
  writeFileSync(join(dir, 'Main.java'), prog); const c = run('javac', ['-nowarn', 'Main.java']); if (c.err && !c.err.includes('Note:')) return { out: '', err: c.err, compileError: c.err }; return run('java', ['-Xss64m', 'Main']);
}
const only = process.argv[2];
const ids = new Set();
for (const p of PROBLEMS) {
  if (only && p.id !== only) continue;
  check(`${p.id}: unique id`, !ids.has(p.id)); ids.add(p.id);
  const tests = testsOf(p);
  for (const t of tests) if (t.args && 'want' in p.tests[t.i]) {
    const got = p.ref(...JSON.parse(JSON.stringify(t.args)));
    check(`${p.id}: test ${t.i} matches the reference`, same(got, t.want, p.compare), `${JSON.stringify(got)} vs ${JSON.stringify(t.want)}`);
  }
  check(`${p.id}: has examples, hints and an editorial`, p.ex >= 1 && p.hints.length && p.editorial && p.py && p.constraints.length);
  check(`${p.id}: has a large or tricky hidden test`, tests.length > p.ex + 1);
  for (const lang of ['python', 'javascript', 'cpp', 'java']) check(`${p.id}: ${lang} starter`, starter(p, lang).includes(p.sig.name));
  const sols = { python: p.py };
  const objIn = p.sig.params.some(([, t]) => t === 'ListNode' || t === 'TreeNode') || p.sig.ret === 'ListNode';
  if (!objIn) sols.javascript = `const ${p.sig.name} = ${p.ref.toString()};`;
  if (p.cpp) sols.cpp = p.cpp; if (p.java) sols.java = p.java;
  for (const [lang, code] of Object.entries(sols)) {
    const t0 = Date.now(); const ex = exec(lang, program(lang, p, code, tests)); const r = judge(p, lang, tests, ex.out, ex.err, ex);
    check(`${p.id}: reference ${lang} is Accepted`, r.verdict === 'Accepted', `${r.verdict} ${r.message || ''} ${r.test ? `test ${r.test.i} got ${JSON.stringify(r.got)?.slice(0, 200)}` : ''} ${ex.err.slice(0, 300)}`);
    console.log(`  ${r.verdict === 'Accepted' ? 'ok  ' : 'FAIL'} ${p.id} ${lang} ${r.passed}/${r.total} ${Math.round(r.ms || 0)} ms (${Date.now() - t0} ms wall)`);
  }
}
if (!only) {
  console.log('verdicts');
  const p = PROBLEMS.find((x) => x.id === 'two-sum'); const tests = testsOf(p);
  const wrong = 'class Solution:\n    def twoSum(self, nums, target):\n        return [0, 1]';
  let ex = exec('python', program('python', p, wrong, tests)); let r = judge(p, 'python', tests, ex.out, ex.err, ex);
  check('a wrong answer is caught', r.verdict === 'Wrong Answer' && r.test.i === 1, r.verdict);
  const crash = 'class Solution:\n    def twoSum(self, nums, target):\n        print("thinking...")\n        return nums[99]';
  ex = exec('python', program('python', p, crash, tests)); r = judge(p, 'python', tests, ex.out, ex.err, ex);
  check('a crash is a Runtime Error with its message', r.verdict === 'Runtime Error' && /IndexError/.test(r.message) && r.stdout.includes('thinking'), JSON.stringify(r).slice(0, 300));
  const slow = 'class Solution {\npublic:\n    vector<int> twoSum(vector<int>& nums, int target) {\n        for (int i = 0; i < (int)nums.size(); i++) for (int j = i + 1; j < (int)nums.size(); j++) if (nums[i] + nums[j] == target) return {i, j};\n        return {};\n    }\n};';
  ex = exec('cpp', program('cpp', p, slow, tests)); r = judge(p, 'cpp', tests, ex.out, ex.err, ex);
  check('a slow O(n²) answer is Time Limit Exceeded', r.verdict === 'Time Limit Exceeded' && r.test.note, `${r.verdict} ${r.message}`);
  ex = exec('cpp', program('cpp', p, 'class Solution { int x = ; };', tests)); r = judge(p, 'cpp', tests, ex.out, ex.err, ex);
  check('a syntax error is a Compile Error', r.verdict === 'Compile Error', r.verdict);
  ex = exec('java', program('java', p, 'import java.util.HashMap;\nclass Solution {\n    public int[] twoSum(int[] nums, int target) {\n        HashMap<Integer, Integer> m = new HashMap<>();\n        for (int i = 0; ; i++) { if (m.containsKey(target - nums[i])) return new int[]{i, m.get(target - nums[i])}; m.put(nums[i], i); }\n    }\n}', tests)); r = judge(p, 'java', tests, ex.out, ex.err, ex);
  check('Java imports in the answer are moved to the top; answers in any order pass', r.verdict === 'Accepted', `${r.verdict} ${r.message || ''}`);
  check('quiz questions have 4 answers and a reason', QUIZ.every((x) => x.a.length === 4 && x.why && x.ok === 0));
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
