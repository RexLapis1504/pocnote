import assert from 'node:assert/strict';
import { suggest, firstToken, scopeNames, aliases } from '../web/suggest.js';

const texts = (ctx) => suggest(ctx).map((s) => s.text);
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };

t('colon + indent after if', () => {
  assert.ok(texts({ before: 'if x > 3', code: '' }).includes(':\n    '));
});
t('keeps indent level', () => {
  assert.ok(texts({ before: '    while n', code: '' }).includes(':\n        '));
});
t('bare else gets colon', () => {
  assert.ok(texts({ before: 'else', code: '' }).includes(':\n    '));
});
t('no colon when already there', () => {
  assert.ok(!texts({ before: 'if x:', code: '' }).includes(':\n    '));
  assert.ok(texts({ before: 'if x:', code: '' }).includes('\n    '));
});
t('closes brackets in order', () => {
  assert.equal(texts({ before: 'print(len([1, 2', code: '' })[0], ']))');
});
t('ignores brackets inside strings', () => {
  assert.ok(!texts({ before: 'print("(")', code: '' }).some((x) => x.includes(')')));
});
t('for loop snippet', () => {
  assert.ok(texts({ before: 'for i', code: '' }).includes(' in range(10):'));
});
t('notebook names rank before builtins', () => {
  const code = 'total_marks = 10\nfor student in roll:\n    pass';
  assert.equal(texts({ before: 'print(to', code })[0], 'tal_marks');
  assert.ok(texts({ before: 'stu', code }).includes('dent'));
});
t('builtin function adds paren', () => {
  assert.ok(texts({ before: 'pri', code: '' }).includes('nt('));
});
t('module members via alias', () => {
  const code = 'import numpy as np\nimport matplotlib.pyplot as plt';
  assert.ok(texts({ before: 'x = np.lin', code }).includes('space('));
  assert.ok(texts({ before: 'plt.sh', code }).includes('ow()'));
});
t('import snippets', () => {
  assert.ok(texts({ before: 'import pa', code: '' }).includes('ndas as pd'));
});
t('comment lines are left to the AI tier', () => {
  assert.deepEqual(texts({ before: '# plot marks', code: '' }), []);
});
t('not at line end: no colon', () => {
  assert.ok(!texts({ before: 'if x', after: ' + 1', code: '' }).includes(':\n    '));
});
t('scopeNames finds defs, params, imports, for vars', () => {
  const names = scopeNames('import pandas as pd\nfrom math import sqrt, pi\ndef area(r, unit="cm"):\n    return pi*r*r\nfor a, b in pairs: pass\nwith open(f) as fh: pass');
  ['pd', 'sqrt', 'pi', 'area', 'r', 'unit', 'a', 'b', 'fh'].forEach((x) => assert.ok(names.includes(x), x));
});
t('aliases', () => {
  assert.deepEqual(aliases('import numpy as np\nimport math'), { np: 'numpy', math: 'math' });
});
t('firstToken', () => {
  assert.equal(firstToken('tal_marks)'), 'tal_marks');
  assert.equal(firstToken(':\n    '), ':');
  assert.equal(firstToken('\n    x'), '\n    ');
  assert.equal(firstToken(' in range(10):'), ' ');
});
t('at most five suggestions', () => {
  assert.ok(suggest({ before: 'a', code: '' }).length <= 5);
});
console.log(`\n${n} tests passed`);
