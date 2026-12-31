import { firstToken } from './suggest.js';
import { makeGit } from './git.js';
import { makeFun, SPRITES } from './fun.js';
import { makeLive, diff } from './live.js';
import { makeLearn } from './learn.js';
import { makeAccount } from './account.js';
import { EXAMPLES } from './examples.js';
import { makeChallenges } from './challenges.js';
import { LANGS as LANG_LIST, langOf, cellLang as cellLangOf, bodyOf, makeLangs } from './langs.js';
import { makeBoard } from './board.js';

{
  // ---------- small helpers ----------
  const $ = (id) => document.getElementById(id);
  const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } },
  };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const scriptLoads = new Map();
  const loadScript = (src) => {
    if (!scriptLoads.has(src)) {
      scriptLoads.set(src, new Promise((res, rej) => {
        const el = document.createElement('script'); el.src = src; el.onload = res;
        el.onerror = () => { scriptLoads.delete(src); rej(new Error('Could not load a part of pocnote. Check your connection and try again.')); };
        document.head.appendChild(el);
      }));
    }
    return scriptLoads.get(src);
  };
  // Cells in other languages: a first line such as %%cpp, %%sql or %%java (see langs.js for where each runs).
  const cellLang = (src) => { const l = cellLangOf(src); return l ? l.k : null; };
  const CM = 'https://cdnjs.cloudflare.com/ajax/libs/codemirror/5.65.16/';
  const modeLoads = new Map();
  function modeFor(src, onLoaded) { // the CodeMirror mode for a cell; loads it the first time and calls onLoaded
    const lg = cellLangOf(src); if (!lg) return 'python';
    const m = lg.mode; if (!m) return 'text/plain';
    if (CodeMirror.modes[m[0]]) return m[1];
    if (!modeLoads.has(m[0])) modeLoads.set(m[0], (m[0] === 'rust' || m[0] === 'd' ? loadScript(`${CM}addon/mode/simple.min.js`) : Promise.resolve()).then(() => loadScript(`${CM}mode/${m[0]}/${m[0]}.min.js`)));
    modeLoads.get(m[0]).then(onLoaded, () => {});
    return 'text/plain';
  }
  const fmtMs = (ms) => (ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(2)} s`);
  const stripAnsi = (s) => s.replace(/\x1b\[[0-9;]*m/g, '');
  const ago = (t) => {
    const s = (Date.now() - t) / 1000;
    if (s < 60) return 'just now'; if (s < 3600) return `${Math.floor(s / 60)} min ago`;
    if (s < 86400) return `${Math.floor(s / 3600)} h ago`; return new Date(t).toLocaleDateString();
  };
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const ICON = {
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    play: '<svg viewBox="0 0 16 16" fill="currentColor"><path d="M3 1.5v13l11-6.5z"/></svg>',
    spark: '<svg viewBox="0 0 16 16" fill="currentColor"><path d="M8 1l1.6 4.4L14 7l-4.4 1.6L8 13l-1.6-4.4L2 7l4.4-1.6z"/></svg>',
    dots: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>',
    branch: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="6" cy="5" r="2"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="7" r="2"/><path d="M6 7v10M18 9c0 5-6 4-12 8"/></svg>',
    up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
    down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M6 13l6 6 6-6"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
    bug: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="8" y="6" width="8" height="13" rx="4"/><path d="M12 10v9M4 13h4M16 13h4M5 7l3 2M19 7l-3 2M5 19l3-2M19 19l-3-2M10 4l1 2M14 4l-1 2"/></svg>',
  };

  // ---------- preferences (Customise) ----------
  const ALL_KEYS = ['⇥', '(', ')', '[', ']', '{', '}', ':', '=', '"', "'", '.', ',', '_', '#', '+', '-', '*', '/', '<', '>', '←', '→', '↶'];
  const DEFAULT_KEYS = ['⇥', '(', ')', ':', '=', '"', '[', ']', '.', ',', '#', '←', '→', '↶'];
  const ACCENTS = [['Blue', '#4d8dff'], ['Violet', '#8b6cff'], ['Green', '#1fae6b'], ['Amber', '#d99a00'], ['Rose', '#ff4f7b']];
  const DEFAULTS = { ui: 'system', accent: '#4d8dff', code: 14, lineNumbers: false, wrap: true, keys: DEFAULT_KEYS,
    keymap: 'default', complete: true, closeBrackets: true, aiVia: 'builtin', aiLocal: '', aiLocalReady: '', aiUrl: '', aiModel: '', aiKey: '', hints: true, haptics: true, hand: 'right', ai: true, corgi: false, kitty: false, crab: false, power: 'off', party: true, funSeen: false, logging: false, pcCode: '', kaggleToken: '', kaggleUser: '' };
  const oldSettings = store.get('pnb.settings', {});
  const prefs = Object.assign({}, DEFAULTS, { logging: !!oldSettings.logging }, store.get('pnb.prefs', {}));
  delete prefs.companion; delete prefs.pair; // the old PC companion is gone
  if (!prefs.aiMigrated) { prefs.aiMigrated = 1; if (prefs.aiVia === 'pc' && !prefs.aiUrl) prefs.aiVia = 'builtin'; } // the built-in model is the new default
  const stats = Object.assign({ accepted: 0, tokens: 0, rejected: 0, aiAsked: 0, aiAccepted: 0, chars: 0 }, store.get('pnb.stats', {}));
  const fun = makeFun(prefs);
  const savePrefs = () => { store.set('pnb.prefs', prefs); applyPrefs(); };
  const saveStats = () => { store.set('pnb.stats', stats); applyPrefs(); };
  const buzz = () => { if (prefs.haptics) try { navigator.vibrate && navigator.vibrate(8); } catch { /* none */ } };

  function paintAiAvail() { try { document.body.classList.toggle('no-ai', !aiShown()); } catch { /* AI helpers load further down */ } }
  function applyPrefs() {
    const root = document.documentElement;
    if (prefs.ui === 'system') root.removeAttribute('data-ui'); else root.dataset.ui = prefs.ui;
    root.style.setProperty('--accent', prefs.accent);
    root.style.setProperty('--code', `${prefs.code}px`);
    document.body.classList.toggle('lefty', prefs.hand === 'left');
    paintAiAvail();
    document.body.classList.toggle('nohints', !prefs.hints || stats.accepted + stats.tokens + stats.rejected >= 6);
    const dark = prefs.ui === 'black' || (prefs.ui === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.querySelector('meta[name=theme-color]').content = dark ? '#000000' : '#eef0f3';
    renderKeys();
    if (ed) { ed.setOption('lineWrapping', prefs.wrap); ed.setOption('lineNumbers', prefs.lineNumbers && openCell()?.type === 'code'); ed.refresh(); }
  }

  // Which device is this? Decides labels (Phone / Tablet / Browser) and touch vs keyboard controls.
  const DEVICE = (() => {
    const ua = navigator.userAgent; const mob = navigator.userAgentData && navigator.userAgentData.mobile;
    const short = Math.min(screen.width, screen.height);
    const coarseOnly = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
    if (mob === true || /iPhone|iPod|Android.+Mobile|Mobile.+Firefox/i.test(ua)) return 'phone';
    if (/iPad|Android|Tablet/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) || coarseOnly) return short < 600 ? 'phone' : 'tablet';
    return 'computer';
  })();
  document.body.classList.add(`dev-${DEVICE}`);
  const LOCAL = { phone: ['Phone', 'This phone'], tablet: ['Tablet', 'This tablet'], computer: ['Browser', 'This browser'] }[DEVICE];
  // ---------- data: projects > notebooks > cells ----------
  const cellOf = (type, src, target = null) => ({ id: uid(), type, src, target });
  const OLD_WELCOME = '# Welcome\nTap a cell to open it; only one cell is open at a time.\n\nWhile you type, swipe the bar above the keyboard: **right** accepts, **up** takes one word, **left** shows the next, **down** asks AI.';
  const welcomeText = () => (DEVICE === 'computer'
    ? '# Welcome to pocnote\n- **Click a cell** to edit it, then **Ctrl+Enter** to run it.\n- As you type, the rest of a name appears in grey: **Tab** takes it, **Enter** is always a new line.\n- **✦ AI** on a cell writes, explains or fixes code with a coding model that runs on this device. **Ctrl+M H** lists every shortcut.\n- **Auto** runs each cell in this browser first, and sends it to one of your machines or a GPU when it needs one. The chip at the top shows your machines.'
    : '# Welcome to pocnote\n- **Tap a cell** to edit it, then **Run**.\n- As you type, names from your code appear above the keyboard. Tap one to insert it.\n- **✦ AI** on a cell writes, explains or fixes code with a coding model that runs on this device.\n- **Auto** runs each cell on this {DEV} first, and sends it to one of your machines or a GPU when it needs one. The chip at the top shows your machines.'.replace('{DEV}', DEVICE));
  const OLD_WELCOMES = [OLD_WELCOME, '# Welcome to pocnote\n- **Click a cell** to edit it, then **Ctrl+Enter** to run it.\n- As you type, the rest of a name appears in grey: **Tab** takes it, **Enter** is always a new line.\n- **✦ AI** on a cell writes, explains or fixes code. **Ctrl+M H** lists every shortcut.\n- **The chip at the top** chooses where code runs: this browser, your computer, Kaggle or Colab.', '# Welcome to pocnote\n- **Tap a cell** to edit it, then **Run**.\n- As you type, names from your code appear above the keyboard. Tap one to insert it.\n- **✦ AI** on a cell writes, explains or fixes code.\n- **The chip at the top** chooses where code runs: this phone, your computer, Kaggle or Colab.', '# Welcome to pocnote\n- **Click a cell** to edit it, then **Ctrl+Enter** to run it.\n- As you type, names from your code appear in a small list: **Tab** inserts one.\n- **✦ AI** on a cell writes, explains or fixes code. **Ctrl+M H** lists every shortcut.\n- **The chip at the top** chooses where code runs: this browser, your PC, Colab or Kaggle.', '# Welcome to pocnote\n- **Tap a cell** to edit it, then **Run**.\n- As you type, names from your code appear above the keyboard. Tap one to insert it.\n- **✦ AI** on a cell writes, explains or fixes code.\n- **The chip at the top** chooses where code runs: this phone, your PC, Colab or Kaggle.',
    '# Welcome\nClick a cell to open it; only one cell is open at a time.\n\nWhile you type, a suggestion appears faintly in your code: **Tab** accepts it, **Alt+→** takes one word, **Alt+]** shows the next, **Ctrl+Space** asks AI. **Ctrl+M H** lists every shortcut.',
    '# Welcome\nTap a cell to open it; only one cell is open at a time.\n\nWhile you type, a suggestion appears faintly in your code. Tap it, or swipe the strip above the keyboard: **right** accepts, **up** takes one word, **left** shows the next, **down** asks AI.'];
  const sampleNotebook = () => ({
    id: uid(), name: 'Welcome', runtime: 'auto', updated: Date.now(), cells: [
      cellOf('text', welcomeText()),
      cellOf('code', 'marks = [72, 85, 64, 91, 58]\nprint(sum(marks) / len(marks))'),
      cellOf('code', 'import matplotlib.pyplot as plt\nplt.bar(range(5), marks)\nplt.title("Marks")\nplt.show()'),
      cellOf('text', '## When a cell needs more\nThis cell imports PyTorch, which a browser cannot run, so Auto sends it to a connected machine (a GPU one if you have it). `marks` from above goes with it.'),
      cellOf('code', 'import torch\nt = torch.tensor(marks, dtype=torch.float32)\nprint(t.mean().item(), "on", "GPU" if torch.cuda.is_available() else "CPU")'),
    ],
  });
  function loadData() {
    const d = store.get('pnb.v2', null);
    if (d && Array.isArray(d.projects)) {
      if (!d.auto) { d.auto = 1; d.projects.forEach((p) => p.notebooks.forEach((n) => { if (!n.runtime || n.runtime === 'phone') n.runtime = 'auto'; })); }
      d.projects.forEach((p) => p.notebooks.forEach((n) => n.cells.forEach((c) => { const was = c.src.replace('# Welcome to Pikko', '# Welcome to pocnote'); if (OLD_WELCOMES.includes(was) || (was !== c.src && was === welcomeText())) c.src = welcomeText(); })));
      return d;
    }
    const p = { id: uid(), name: 'Getting started', updated: Date.now(), notebooks: [sampleNotebook()] };
    const old = store.get('pnb.cells', null); // the first prototype kept one notebook
    if (old && old.length) {
      p.notebooks.push({ id: uid(), name: 'From the first prototype', runtime: 'auto', updated: Date.now(),
        cells: old.map((c) => cellOf('code', c.code || '', c.target === 'pc' ? 'pc' : null)) });
    }
    return { projects: [p], auto: 1 };
  }
  const data = loadData();
  let saveTimer;
  const save = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => store.set('pnb.v2', data), 250); };
  const findProject = (pid) => data.projects.find((p) => p.id === pid);
  const findNotebook = (p, nid) => p && p.notebooks.find((n) => n.id === nid);
  let liveHook = null; // set once live editing is ready
  const touch = (p, nb) => { const t = Date.now(); if (nb) nb.updated = t; if (p) p.updated = t; save(); if (nb && nb.live && liveHook) liveHook(nb); };

  // ---------- view state ----------
  let route = { view: 'home' };
  let openId = null; // the one open cell
  let ed = null; // CodeMirror for the open cell
  let edCell = null; // the cell that editor belongs to
  let pendingOpen = null; // cell to open after the next route change
  const outputs = new Map(); // cell id -> { items, meta }
  const running = new Set();
  let execSeq = 0; // run numbers, like Jupyter's [1], [2]
  const cur = () => ({ p: findProject(route.pid), nb: findNotebook(findProject(route.pid), route.nid) });
  const openCell = () => cur().nb && cur().nb.cells.find((c) => c.id === openId);
  const RT = { auto: 'Auto', phone: LOCAL[0], pc: 'Machines', colab: 'Colab', kaggle: 'Kaggle' };
  const onRT = (rt) => (rt === 'auto' ? 'where it fits best (Auto)' : rt === 'phone' && DEVICE === 'computer' ? 'in this browser' : rt === 'pc' ? 'on your best machine' : `on ${RT[rt] || LOCAL[0]}`);

  // ---------- toast, popover menus, sheets, dialogs ----------
  let toastTimer;
  function toast(text, ms = 3500) {
    const t = $('toast'); t.textContent = text; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, ms);
  }
  function showPop(anchor, items, where = 'below') {
    const pop = $('pop');
    pop.innerHTML = items.map((it, i) => (it.sep ? '<hr>' : it.label && it.heading ? `<div class="label">${esc(it.label)}</div>`
      : `<button data-i="${i}" class="${it.danger ? 'danger' : ''} ${it.on ? 'on' : ''} ${it.alt ? 'alt' : ''}">${esc(it.label)}</button>`)).join('');
    pop.hidden = false;
    const r = anchor.getBoundingClientRect(); const w = pop.offsetWidth; const h = pop.offsetHeight;
    const left = Math.max(12, Math.min(innerWidth - w - 12, prefs.hand === 'left' ? r.left : r.right - w));
    pop.style.left = `${left}px`;
    pop.style.top = where === 'above' ? `${Math.max(12, r.top - h - 8)}px` : `${Math.min(innerHeight - h - 12, r.bottom + 6)}px`;
    pop.onpointerdown = (e) => e.preventDefault();
    pop.onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      pop.hidden = true; items[Number(b.dataset.i)].act();
    };
  }
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest('#pop')) $('pop').hidden = true; }, true);

  function openSheet(html, bind, small = false) {
    $('panel').innerHTML = `<div class="grab"></div>${html}`;
    $('sheet').classList.toggle('small', small); $('sheet').hidden = false;
    bind && bind($('panel'));
  }
  const closeSheet = () => { $('sheet').hidden = true; $('panel').innerHTML = ''; };
  $('sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') closeSheet(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('sheet').hidden && !$('sheet').classList.contains('small')) { e.preventDefault(); closeSheet(); } });

  function ask(title, value = '', okLabel = 'Save', label = 'Name') {
    return new Promise((resolve) => {
      openSheet(`<h2>${esc(title)}</h2><label class="field"><span>${esc(label)}</span><input id="dlgIn" value="${esc(value)}" autocomplete="off"></label>
        <div class="prow"><button class="btn primary" id="dlgOk">${esc(okLabel)}</button><button class="btn" id="dlgNo">Cancel</button></div>`, (p) => {
        const inp = p.querySelector('#dlgIn'); inp.focus(); inp.select();
        const done = (v) => { closeSheet(); resolve(v); };
        p.querySelector('#dlgOk').onclick = () => done(inp.value.trim() || null);
        p.querySelector('#dlgNo').onclick = () => done(null);
        inp.onkeydown = (e) => { if (e.key === 'Enter') done(inp.value.trim() || null); if (e.key === 'Escape') done(null); };
      }, true);
    });
  }
  function confirmDlg(title, text, okLabel) {
    return new Promise((resolve) => {
      openSheet(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="prow"><button class="btn primary" id="dlgOk" style="background:var(--danger)">${esc(okLabel)}</button><button class="btn" id="dlgNo">Cancel</button></div>`, (p) => {
        p.querySelector('#dlgOk').onclick = () => { closeSheet(); resolve(true); };
        p.querySelector('#dlgNo').onclick = () => { closeSheet(); resolve(false); };
      }, true);
    });
  }

  // ---------- routing ----------
  function parseHash() {
    const h = location.hash.slice(1);
    let m;
    if ((m = h.match(/^n-([a-z0-9]+)-([a-z0-9]+)$/)) && findNotebook(findProject(m[1]), m[2])) return { view: 'notebook', pid: m[1], nid: m[2] };
    if ((m = h.match(/^p-([a-z0-9]+)$/)) && findProject(m[1])) return { view: 'project', pid: m[1] };
    if (h === 'repos') return { view: 'repos' };
    if ((m = h.match(/^mrepo\/([a-z0-9]+)\/([\w.-]+)$/))) return { view: 'repo', aid: m[1], name: m[2] };
    if ((m = h.match(/^local\/([a-z0-9]+)$/))) return { view: 'repo', local: m[1] };
    if ((m = h.match(/^(gl|bb)\/(.+)\/([\w.-]+?)(?:@(.+))?$/))) return { view: 'repo', host: m[1], owner: m[2], name: m[3], branch: m[4] ? decodeURIComponent(m[4]) : '' };
    if (h === 'learn') return { view: 'learn' };
    if (h === 'challenges') return { view: 'challenges' };
    if (h === 'quiz') return { view: 'quiz' };
    if ((m = h.match(/^challenge\/([\w-]+)$/))) return { view: 'challenge', id: m[1] };
    if ((m = h.match(/^board\/([a-z0-9]+)$/)) && findProject(m[1])) return { view: 'board', pid: m[1] };
    if ((m = h.match(/^learn\/([\w-]+)$/))) return { view: 'lesson', id: m[1] };
    if ((m = h.match(/^live=([A-HJ-NP-Z2-9]{10})\.([A-Za-z0-9_-]{20,64})$/))) return { view: 'live', code: m[1], key: m[2] };
    if ((m = h.match(/^repo\/([\w.-]+)\/([\w.-]+)(?:@(.+))?$/))) return { view: 'repo', owner: m[1], name: m[2], branch: m[3] ? decodeURIComponent(m[3]) : '' };
    return { view: 'home' };
  }
  const go = (hash) => { if (location.hash.slice(1) === hash) render(); else location.hash = hash; };
  window.addEventListener('hashchange', () => { if (takeConnectLink()) { render(); return; } commitEditor(); openId = pendingOpen; pendingOpen = null; render(); });
  $('back').addEventListener('click', () => {
    if (route.view === 'notebook' || route.view === 'board') go(`p-${route.pid}`); else if (route.view === 'repo') go('repos'); else if (route.view === 'lesson') go('learn'); else if (route.view === 'challenge' || route.view === 'quiz') go('challenges'); else go('');
  });

  function setTop({ title, back, runtime }) {
    $('title').textContent = title; $('back').hidden = !back; $('runtime').hidden = !runtime; $('themeBtn').hidden = !!runtime;
    if (back) { $('backLabel').textContent = back; $('back').title = `Back to ${back}`; $('back').setAttribute('aria-label', `Back to ${back}`); }
    paintRuntime();
  }
  function actions(list) {
    $('actions').innerHTML = list.map((a, i) => `<button class="btn ${a.primary ? 'primary' : ''} ${a.round ? 'round' : ''}" data-i="${i}" aria-label="${esc(a.aria || a.label || '')}">${a.icon || ''}${a.label && !a.round ? `<span>${esc(a.label)}</span>` : ''}</button>`).join('');
    $('actions').onclick = (e) => { const b = e.target.closest('button'); if (b) list[Number(b.dataset.i)].act(b); };
  }

  function render() {
    route = parseHash(); document.body.classList.remove('home', 'wide', 'learning', 'chalview');
    if ($('liveChip')) $('liveChip').hidden = true;
    setEditing(false);
    if (route.view === 'home') renderHome();
    else if (route.view === 'repos') git.renderRepos();
    else if (route.view === 'repo') git.renderRepo(route);
    else if (route.view === 'project') renderProject();
    else if (route.view === 'live') joinLive(route.code, route.key);
    else if (route.view === 'learn') learn.renderHome();
    else if (route.view === 'board') renderProjectBoard();
    else if (route.view === 'lesson') learn.renderLesson(route.id);
    else if (route.view === 'challenges') challenges.renderList();
    else if (route.view === 'challenge') challenges.renderProblem(route.id);
    else if (route.view === 'quiz') challenges.renderQuiz();
    else renderNotebook();
  }

  // ---------- home: projects ----------
  // the three places in pocnote: notebooks, GitHub repos, and the machines that run code
  const homeTabs = (on) => `<nav class="htabs" aria-label="Sections"><button data-tab="notebooks" aria-current="${on === 'notebooks'}">Notebooks</button><button data-tab="repos" aria-current="${on === 'repos'}">Repos</button><button data-tab="learn" aria-current="${on === 'learn'}">Learn</button><button data-tab="challenges" aria-current="${on === 'challenges'}">Challenges</button><button data-tab="machines">Machines${onlineMachines().length ? ` <i class="hcount">${onlineMachines().length}</i>` : ''}</button></nav>`;
  document.addEventListener('click', (e) => {
    const t = e.target.closest('.htabs [data-tab]'); if (!t) return;
    if (t.dataset.tab === 'notebooks') go(''); else if (t.dataset.tab === 'repos') go('repos'); else if (t.dataset.tab === 'learn') go('learn'); else if (t.dataset.tab === 'challenges') go('challenges'); else openCompute();
  });
  const preview = (nb) => { const c = nb.cells.find((k) => k.type === 'code' && k.src.trim()); return c ? c.src.split('\n').slice(0, 3).join('\n') : ''; };
  const nbCard = (p, n, showProject) => `<div class="card"><button class="grow" data-nb="${p.id}-${n.id}"${showProject ? '' : ` data-open="${n.id}"`}><span class="ctitle">${esc(n.name)}</span>
      <small>${showProject ? `${esc(p.name)} · ` : ''}${plural(n.cells.length, 'cell')} · ${ago(n.updated)}</small>
      ${preview(n) ? `<pre class="cprev">${esc(preview(n))}</pre>` : '<pre class="cprev empty">No code yet</pre>'}
      <span class="crt"><i class="dot" data-s="${n.runtime === 'phone' ? 'ready' : 'off'}"></i>${esc(RT[n.runtime] || LOCAL[0])}</span></button>
      <button class="icon" data-nbmore="${p.id}-${n.id}" aria-label="Notebook options">${ICON.dots}</button></div>`;
  function renderHome() {
    setTop({ title: 'pocnote' }); document.body.classList.add('home');
    const ps = [...data.projects].sort((a, b) => b.updated - a.updated);
    const recent = ps.flatMap((p) => p.notebooks.map((n) => [p, n])).sort((a, b) => b[1].updated - a[1].updated).slice(0, 4);
    $('view').innerHTML = `${homeTabs('notebooks')}${recent.length ? `<h2 class="sec">Recent notebooks</h2><div class="cards">${recent.map(([p, n]) => nbCard(p, n, true)).join('')}</div>` : ''}
      <h2 class="sec">Try an example</h2><div class="exstrip">${EXAMPLES.map((x) => `<button class="excard" data-ex="${x.id}"><span class="exico" aria-hidden="true">${esc(x.icon)}</span><b>${esc(x.title)}</b><small>${esc(x.blurb)}</small></button>`).join('')}</div>
      <h2 class="sec">Projects</h2>
      ${ps.length ? `<ul class="list plist">${ps.map((p) => `<li><div class="row"><span class="pico" aria-hidden="true">${esc(p.name.trim().charAt(0).toUpperCase() || '·')}</span><button class="grow" data-open="${p.id}" style="text-align:left"><b>${esc(p.name)}</b><small>${plural(p.notebooks.length, 'notebook')} · edited ${ago(p.updated)}</small></button><button class="icon" data-more="${p.id}" aria-label="Project options">${ICON.dots}</button></div></li>`).join('')}</ul>`
        : '<div class="empty"><b>No projects yet</b>A project keeps related notebooks together.</div>'}`;
    $('view').onclick = (e) => {
      const ex = e.target.closest('[data-ex]'); if (ex) return openExample(ex.dataset.ex);
      const nbb = e.target.closest('[data-nb]'); if (nbb) { const [pid, nid] = nbb.dataset.nb.split('-'); return go(`n-${pid}-${nid}`); }
      const nm = e.target.closest('[data-nbmore]'); if (nm) { const [pid, nid] = nm.dataset.nbmore.split('-'); const p = findProject(pid); return notebookMenu(p, findNotebook(p, nid), nm); }
      const o = e.target.closest('[data-open]'); if (o) return go(`p-${o.dataset.open}`);
      const m = e.target.closest('[data-more]'); if (m) projectMenu(findProject(m.dataset.more), m);
    };
    actions([{ label: 'New project', icon: ICON.plus, primary: true, act: newProject }]);
    $('menuBtn').onclick = (e) => showPop(e.currentTarget, [{ label: 'New project', act: newProject }, { label: 'Customise', act: openCustomise }]);
  }
  // The paw button: fun modes, like Colab's corgi, kitty and crab modes.
  function openFun() {
    prefs.funSeen = true; savePrefs(); $('funBtn').classList.remove('pulse');
    const row = (k, icon, name, what) => `<button class="switchrow funrow" data-k="${k}" role="switch" aria-checked="${!!prefs[k]}"><span class="funico">${icon}</span><span><b>${name}</b><br><small>${what}</small></span><i></i></button>`;
    openSheet(`<h2>Fun modes</h2><p class="hint">Little helpers that make coding feel lively. They stop if your device asks for less motion.</p>
      ${row('corgi', SPRITES.corgi, 'Corgi mode', 'A corgi trots across when a cell runs well, and now and then just for fun.')}
      ${row('kitty', SPRITES.kitty, 'Kitty mode', 'A cat naps in the corner and wakes up when you run code.')}
      ${row('crab', SPRITES.crab, 'Crab mode', 'A crab scuttles past when something fails, so errors feel less grim.')}
      ${row('party', '<b class="funemoji">🎉</b>', 'Celebrations', 'Confetti when you solve a challenge or finish a lesson.')}
      <div class="set"><span><b>Power level</b><br><small>Sparks and a combo counter as you type.</small></span><span class="seg" role="group">${[['off', 'Off'], ['sparks', 'Sparks'], ['shake', 'Sparks + shake']].map(([v, n]) => `<button data-power="${v}" aria-pressed="${(prefs.power || 'off') === v}">${n}</button>`).join('')}</span></div>
      <div class="prow"><button class="btn primary" id="funAll">Turn everything on</button><button class="btn" id="funTry">Try the Fun example</button></div>`, (p) => {
      p.querySelectorAll('.funrow').forEach((b) => b.onclick = () => { const k = b.dataset.k; prefs[k] = k === 'party' ? prefs[k] === false : !prefs[k]; savePrefs(); b.setAttribute('aria-checked', k === 'party' ? prefs.party !== false : !!prefs[k]); fun.apply(); if (prefs[k] && k !== 'party' && k !== 'kitty') setTimeout(() => fun.walk(k), 250); if (k === 'party' && prefs.party) fun.celebrate('small'); });
      p.querySelector('[data-k=party]').setAttribute('aria-checked', prefs.party !== false);
      p.querySelectorAll('[data-power]').forEach((b) => b.onclick = () => { prefs.power = b.dataset.power; savePrefs(); p.querySelectorAll('[data-power]').forEach((x) => x.setAttribute('aria-pressed', x === b)); });
      p.querySelector('#funAll').onclick = () => { Object.assign(prefs, { corgi: true, kitty: true, crab: true, party: true, power: 'sparks' }); savePrefs(); fun.apply(); closeSheet(); fun.celebrate('big'); toast('Everything is on. Have fun!'); };
      p.querySelector('#funTry').onclick = () => { closeSheet(); openExample('fun'); };
    });
  }
  // Example notebooks live in an "Examples" project; opening one again shows your copy.
  function openExample(id) {
    const x = EXAMPLES.find((e) => e.id === id); if (!x) return;
    let p = data.projects.find((q) => q.examples);
    if (!p) { p = { id: uid(), name: 'Examples', examples: true, updated: Date.now(), notebooks: [] }; data.projects.push(p); }
    let nb = p.notebooks.find((n) => n.example === id);
    if (!nb) { nb = { id: uid(), name: x.title, example: id, runtime: 'auto', updated: Date.now(), cells: x.cells.map(([t, src]) => cellOf(t, src)) }; p.notebooks.push(nb); }
    touch(p, nb); go(`n-${p.id}-${nb.id}`);
  }
  async function newProject() {
    const name = await ask('New project', 'Untitled project', 'Create'); if (!name) return;
    const p = { id: uid(), name, updated: Date.now(), notebooks: [] };
    data.projects.push(p); save(); go(`p-${p.id}`);
  }
  function projectMenu(p, anchor) {
    showPop(anchor, [
      { label: 'Rename', act: async () => { const n = await ask('Rename project', p.name); if (n) { p.name = n; touch(p); render(); } } },
      { sep: true },
      { label: 'Delete project', danger: true, act: async () => {
        if (await confirmDlg('Delete project?', `"${p.name}" and its ${plural(p.notebooks.length, 'notebook')} will be removed from this ${DEVICE === 'computer' ? 'browser' : DEVICE}.`, 'Delete')) {
          data.projects.splice(data.projects.indexOf(p), 1); save(); go('');
        } } },
    ]);
  }

  // ---------- project: notebooks ----------
  // a Kanban board for a notebook project: kept in the project, cards can link to its notebooks
  const projectBoards = makeBoard({ esc, toast, openSheet, closeSheet, confirmDlg, ask, md: (t) => DOMPurify.sanitize(marked.parse(t)) });
  function renderProjectBoard() {
    const p = findProject(route.pid);
    setTop({ title: `${p.name} board`, back: p.name }); document.body.classList.add('wide'); actions([]);
    $('menuBtn').onclick = (e) => showPop(e.currentTarget, [{ label: 'Notebooks in this project', act: () => go(`p-${p.id}`) }]);
    $('view').innerHTML = '<div class="gboard" id="pBoard"></div>';
    projectBoards.mount($('pBoard'), { title: p.name, me: () => (account.user() ? `@${account.user().handle}` : prefs.liveName || 'Me'),
      files: () => p.notebooks.map((n) => n.name),
      openFile: (name) => { const n = p.notebooks.find((x) => x.name === name); if (n) go(`n-${p.id}-${n.id}`); else toast('That notebook is not in this project any more.'); },
      load: async () => p.board || null, save: async (b) => { p.board = b; touch(p); } });
  }
  function renderProject() {
    const { p } = cur();
    setTop({ title: p.name, back: 'Projects' });
    const nbs = [...p.notebooks].sort((a, b) => b.updated - a.updated);
    $('view').innerHTML = nbs.length ? `<h2 class="sec">${plural(nbs.length, 'notebook')}</h2><div class="cards">${nbs.map((n) => nbCard(p, n, false)).join('')}</div>`
      : '<div class="empty"><b>No notebooks yet</b>Create one, or import a .ipynb file from Colab or Jupyter.</div>';
    $('view').onclick = (e) => {
      const o = e.target.closest('[data-nb]'); if (o) return go(`n-${o.dataset.nb.split('-')[0]}-${o.dataset.nb.split('-')[1]}`);
      const m = e.target.closest('[data-nbmore]'); if (m) notebookMenu(p, findNotebook(p, m.dataset.nbmore.split('-')[1]), m);
    };
    actions([{ label: 'Board', act: () => go(`board/${p.id}`) }, { label: 'Import', act: () => importNotebook(p) }, { label: 'New notebook', icon: ICON.plus, primary: true, act: () => newNotebook(p) }]);
    $('menuBtn').onclick = (e) => showPop(e.currentTarget, [
      { label: 'Project board', act: () => go(`board/${p.id}`) }, { label: 'New notebook', act: () => newNotebook(p) }, { label: 'Import .ipynb', act: () => importNotebook(p) },
      { label: 'Rename project', act: async () => { const n = await ask('Rename project', p.name); if (n) { p.name = n; touch(p); render(); } } },
      { label: 'Customise', act: openCustomise }, { sep: true },
      { label: 'Delete project', danger: true, act: () => projectMenu(p, e.currentTarget) },
    ]);
  }
  async function newNotebook(p) {
    const name = await ask('New notebook', 'Untitled', 'Create'); if (!name) return;
    const nb = { id: uid(), name, runtime: 'auto', updated: Date.now(), cells: [cellOf('code', '')] };
    p.notebooks.push(nb); touch(p, nb); pendingOpen = nb.cells[0].id; go(`n-${p.id}-${nb.id}`);
  }
  function notebookMenu(p, nb, anchor) {
    showPop(anchor, [
      { label: 'Rename', act: async () => { const n = await ask('Rename notebook', nb.name); if (n) { nb.name = n; touch(p, nb); render(); } } },
      { label: 'Duplicate', act: () => { const c = JSON.parse(JSON.stringify(nb)); c.id = uid(); c.name += ' copy'; c.cells.forEach((x) => { x.id = uid(); }); p.notebooks.push(c); touch(p, c); render(); } },
      { label: 'Export .ipynb', act: () => exportNotebook(nb) },
      ...(nb.repo ? [{ label: 'Save to repo', act: () => saveToRepo(nb) }] : []), { sep: true },
      { label: 'Delete notebook', danger: true, act: async () => {
        if (await confirmDlg('Delete notebook?', `"${nb.name}" will be removed from this ${DEVICE === 'computer' ? 'browser' : DEVICE}.`, 'Delete')) {
          p.notebooks.splice(p.notebooks.indexOf(nb), 1); touch(p); if (route.view === 'notebook') go(`p-${p.id}`); else render();
        } } },
    ]);
  }

  // ---------- .ipynb import / export (Colab and Jupyter compatible) ----------
  function exportNotebook(nb) {
    const lines = (s) => s.split('\n').map((l, i, a) => (i < a.length - 1 ? l + '\n' : l));
    const doc = { nbformat: 4, nbformat_minor: 5,
      metadata: { kernelspec: { name: 'python3', display_name: 'Python 3', language: 'python' }, language_info: { name: 'python' } },
      cells: nb.cells.map((c) => (c.type === 'code'
        ? { cell_type: 'code', id: c.id, metadata: {}, execution_count: null, outputs: [], source: lines(c.src) }
        : { cell_type: 'markdown', id: c.id, metadata: {}, source: lines(c.src) })) };
    try {
      window.pnbSaveFile(`${nb.name.replace(/[^\w\- ]+/g, '').trim() || 'notebook'}.ipynb`, JSON.stringify(doc, null, 1), 'application/x-ipynb+json');
      toast('Notebook exported.');
    } catch { toast('This page cannot download files. Open the app from its own address to export.'); }
  }
  let importTarget = null;
  function importNotebook(p) { importTarget = p; $('fileIn').value = ''; $('fileIn').click(); }
  $('fileIn').addEventListener('change', async () => {
    const f = $('fileIn').files[0]; if (!f || !importTarget) return;
    try {
      const j = JSON.parse(await f.text());
      const src = (s) => (Array.isArray(s) ? s.join('') : String(s || ''));
      const cells = (j.cells || []).filter((c) => c.cell_type === 'code' || c.cell_type === 'markdown')
        .map((c) => cellOf(c.cell_type === 'code' ? 'code' : 'text', src(c.source)));
      if (!cells.length) throw new Error('empty');
      const nb = { id: uid(), name: f.name.replace(/\.ipynb$/i, ''), runtime: 'auto', updated: Date.now(), cells };
      importTarget.notebooks.push(nb); touch(importTarget, nb); go(`n-${importTarget.id}-${nb.id}`);
      toast(`Imported ${plural(cells.length, 'cell')}.`);
    } catch { toast('That file is not a notebook this app can read (.ipynb with code or text cells).'); }
  });

  // ---------- live co-editing ----------
  const isShown = (nb) => route.view === 'notebook' && cur().nb && cur().nb.id === nb.id;
  function applyRemote(s) {
    const ch = live.pull(s); save();
    if (!isShown(s.nb)) return;
    $('title').textContent = s.nb.name;
    if (ch.structure) {
      const keep = ed && edCell ? { id: edCell.id, at: ed.indexFromPos(ed.getCursor()), focus: ed.hasFocus() } : null;
      if (keep && !s.nb.cells.some((c) => c.id === keep.id)) openId = null;
      paintCells(false);
      if (keep && ed && edCell && edCell.id === keep.id) { ed.setCursor(ed.posFromIndex(Math.min(keep.at, ed.getValue().length))); if (keep.focus) ed.focus(); }
    } else {
      for (const id of ch.texts) {
        const c = s.nb.cells.find((x) => x.id === id); if (!c) continue;
        if (ed && edCell && edCell.id === id) {
          const now = ed.getValue(); if (now === c.src) continue;
          const d = diff(now, c.src);
          ed.replaceRange(d.ins, ed.posFromIndex(d.at), ed.posFromIndex(d.at + d.del), 'remote');
        } else {
          const el = document.querySelector(`.cell[data-id="${CSS.escape(id)}"] pre.code`);
          if (el) { el.textContent = ''; if (c.src) CodeMirror.runMode(c.src, modeFor(c.src, () => {}), el); }
        }
      }
    }
    showCursors();
  }
  let curTimer = null;
  function liveCursor() {
    const nb = cur().nb; if (!nb || !nb.live || !ed || !edCell) return;
    clearTimeout(curTimer); curTimer = setTimeout(() => { const s = live.get(nb); if (s && ed && edCell) live.cursor(s, edCell.id, ed.indexFromPos(ed.getCursor())); }, 80);
  }
  let marks = [];
  function showCursors() {
    marks.forEach((m) => m.clear()); marks = [];
    document.querySelectorAll('.cell[data-peer]').forEach((el) => { el.removeAttribute('data-peer'); el.style.removeProperty('--peer'); el.removeAttribute('title'); });
    if (route.view !== 'notebook') return;
    const nb = cur().nb; const s = nb && live.get(nb); if (!s) return;
    for (const [, p] of s.peers) {
      if (!p.cell) continue;
      if (ed && edCell && edCell.id === p.cell && typeof p.pos === 'number') {
        const w = document.createElement('span'); w.className = 'peercur'; w.style.setProperty('--peer', p.color || '#888'); w.dataset.name = p.name || '';
        marks.push(ed.setBookmark(ed.posFromIndex(Math.min(p.pos, ed.getValue().length)), { widget: w, insertLeft: true }));
      } else {
        const el = document.querySelector(`.cell[data-id="${CSS.escape(p.cell)}"]`);
        if (el) { el.dataset.peer = '1'; el.style.setProperty('--peer', p.color || '#888'); el.title = `${p.name} is here`; }
      }
    }
  }
  function paintLive(s) {
    const chip = $('liveChip'); if (!chip) return;
    const nb = route.view === 'notebook' ? cur().nb : null;
    if (!s || !nb || s.nb.id !== nb.id) { chip.hidden = true; return; }
    const people = [{ ...live.me(), you: true }, ...[...s.peers.values()]];
    chip.hidden = false;
    chip.innerHTML = `${people.slice(0, 5).map((x) => `<i class="pdot" style="--peer:${esc(x.color || '#888')}" title="${esc(x.name || '')}${x.you ? ' (you)' : ''}">${esc((x.name || '?')[0])}</i>`).join('')}<span>${s.ws && s.ws.readyState === 1 ? (s.synced ? `Live · ${people.length}` : 'Joining…') : 'Reconnecting…'}</span>`;
    chip.onclick = () => shareLive(nb);
    if (s.synced && !s.shownOnce && isShown(s.nb)) { s.shownOnce = true; if (!s.nb.live.host) paintCells(false); }
  }
  async function shareLive(nb) {
    let s = live.get(nb);
    if (!s) { s = await live.start(nb); touch(cur().p, nb); paintLive(s); }
    const link = live.linkOf(s);
    openSheet(`<h2>Live session</h2><p>Anyone with this link can edit <b>${esc(nb.name)}</b> with you right now. Each person runs cells on their own Python; outputs are not shared.</p>
      <div class="pair"><input id="liveLink" readonly value="${esc(link)}" aria-label="Live link"><button class="btn primary" id="liveCopy">Copy link</button></div>
      <div class="phonebox"><div id="liveQr" aria-label="QR code for the live link"></div><p><b>Join from a phone:</b> scan with the camera.</p></div>
      <h3>People here</h3><div id="livePeople"></div>
      ${account.signedIn() ? `<p class="hint">Others see you as <b>${esc(account.user().name)}</b> (@${esc(account.user().handle)}), checked by pocnote.</p>` : `<div class="pair"><input id="liveName" value="${esc(live.me().name)}" aria-label="Your name"><button class="btn" id="liveRename">Change my name</button></div><p class="hint"><button class="linkbtn" id="liveSignIn">Sign in</button> so people know it is really you.</p>`}
      <div class="prow"><button class="btn danger" id="liveStop">Leave the live session</button></div>`, (host) => {
      const ppl = () => { const sx = live.get(nb); host.querySelector('#livePeople').innerHTML = [{ ...live.me(), you: true }, ...(sx ? sx.peers.values() : [])].map((x) => `<div class="prrow"><i class="pdot" style="--peer:${esc(x.color || '#888')}">${esc((x.name || '?')[0])}</i><div class="grow">${esc(x.name || 'Someone')}${x.you ? ' (you)' : ''}${x.handle ? ` <small class="soft">@${esc(x.handle)}${x.verified || (x.you && account.signedIn()) ? ' <span class="verified" title="Signed-in pocnote member">✓</span>' : ''}</small>` : ''}</div></div>`).join(''); };
      ppl();
      host.querySelector('#liveCopy').onclick = async () => { try { await navigator.clipboard.writeText(link); toast('Live link copied.'); } catch { host.querySelector('#liveLink').select(); toast('Select the link and copy it.'); } };
      host.querySelector('#liveSignIn')?.addEventListener('click', () => account.open());
      if (host.querySelector('#liveRename')) host.querySelector('#liveRename').onclick = () => { const v = host.querySelector('#liveName').value.trim(); if (v) { prefs.liveName = v.slice(0, 30); savePrefs(); ppl(); paintLive(live.get(nb)); toast('Name changed.'); } };
      host.querySelector('#liveStop').onclick = () => { live.stop(nb); touch(cur().p, nb); closeSheet(); paintLive(null); toast('You left the live session. Your copy stays here.'); };
      loadScript('https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js').then(() => { const q = host.querySelector('#liveQr'); if (q) new QRCode(q, { text: link, width: 140, height: 140, colorDark: '#000000', colorLight: '#ffffff' }); }).catch(() => {});
    });
  }
  function joinLive(code, key) {
    let p = data.projects.find((x) => x.live); let nb = null;
    for (const pj of data.projects) for (const n of pj.notebooks) if (n.live && n.live.code === code) { p = pj; nb = n; }
    if (!nb) {
      if (!p) { p = { id: uid(), name: 'Live sessions', live: true, updated: Date.now(), notebooks: [] }; data.projects.push(p); }
      nb = { id: uid(), name: 'Live notebook', runtime: 'auto', updated: Date.now(), cells: [], live: { code, key, host: false } };
      p.notebooks.unshift(nb); save();
    }
    history.replaceState(null, '', `#n-${p.id}-${nb.id}`); render();
    toast('Joining the live session…', 2500);
  }

  // ---------- command palette: every action, searchable (Ctrl+Shift+P or F1) ----------
  function paletteItems() {
    const items = []; const add = (label, act, group = '') => items.push({ label, act, group });
    if (route.view === 'notebook') {
      const { p, nb } = cur(); const c = openCell();
      if (c && c.type === 'code') { add('Run this cell', () => runCell(c), 'Cell'); add('Debug this cell', () => runCell(c, { debug: true }), 'Cell'); }
      add('Run all', runAll, 'Notebook'); add('Add a code cell', () => addCell('code'), 'Notebook'); add('Add a text cell', () => addCell('text'), 'Notebook');
      add('Clear outputs', () => { nb.cells.forEach((k) => outputs.delete(k.id)); paintCells(); }, 'Notebook');
      add('Rename a name everywhere', renameEverywhere, 'Refactor'); add('Gather imports at the top', tidyImports, 'Refactor');
      if (lastRefactor) add('Undo the last refactor', () => lastRefactor(), 'Refactor');
      add('Restart Python', () => restartRuntime(), 'Notebook'); add('Export .ipynb', () => exportNotebook(nb), 'Notebook');
      add('Rename notebook', async () => { const n = await ask('Rename notebook', nb.name); if (n) { nb.name = n; touch(p, nb); $('title').textContent = n; } }, 'Notebook');
      if (nb.repo) add(`Save to repo (${nb.repo.path})`, () => saveToRepo(nb), 'Git');
    }
    if (route.view === 'repo') {
      for (const [id, label] of [['gPull', 'Pull'], ['gPush', 'Commit and push'], ['gTest', 'Run tests'], ['gBranch', 'Switch branch']]) {
        const b = $(id); if (b && !b.disabled) add(label, () => b.click(), 'Git');
      }
    }
    if (route.view === 'notebook') add('Project board', () => go(`board/${route.pid}`), 'Go to');
    if (route.view === 'repo') { const v = document.querySelector('[data-view="board"]'); if (v) add('Board', () => v.click(), 'Go to'); }
    add('Learn to code', () => go('learn'), 'Go to');
    add('Where code runs (machines, GPUs, the pool)', openCompute, 'Go to');
    add('Notebooks', () => go(''), 'Go to'); add('Repos', () => go('repos'), 'Go to');
    add('Switch the theme', () => $('themeBtn').click(), 'Settings'); add('Customise', openCustomise, 'Settings');
    if (DEVICE !== 'phone') add('Keyboard shortcuts', openShortcuts, 'Settings');
    for (const pj of data.projects) for (const n of pj.notebooks) add(`Open ${n.name}`, () => go(`n-${pj.id}-${n.id}`), pj.name);
    return items;
  }
  function openPalette() {
    commitEditor();
    const items = paletteItems(); let sel = 0; let shown = items;
    const score = (label, q) => { // all typed letters in order; earlier and word-start matches rank higher
      if (!q) return 1; const l = label.toLowerCase(); let i = 0; let sc = 0;
      for (const ch of q) { const j = l.indexOf(ch, i); if (j < 0) return 0; sc += j === i ? 3 : (j === 0 || l[j - 1] === ' ') ? 2 : 1; i = j + 1; }
      return sc + (l.startsWith(q) ? 10 : 0);
    };
    openSheet(`<div class="palette"><input id="palIn" placeholder="Type a command or a notebook name" aria-label="Command" autocomplete="off" spellcheck="false"><div id="palList" role="listbox"></div></div>`, (host) => {
      const inp = host.querySelector('#palIn'); const list = host.querySelector('#palList');
      const paint = () => {
        const q = inp.value.trim().toLowerCase();
        shown = items.map((it) => ({ it, sc: score(it.label, q) })).filter((x) => x.sc > 0).sort((a, b) => b.sc - a.sc).slice(0, 40).map((x) => x.it);
        sel = Math.min(sel, Math.max(0, shown.length - 1));
        list.innerHTML = shown.length ? shown.map((it, i) => `<button role="option" data-i="${i}" aria-selected="${i === sel}"><span>${esc(it.label)}</span><small>${esc(it.group)}</small></button>`).join('') : '<p class="dim">Nothing matches.</p>';
        const on = list.querySelector('[aria-selected=true]'); if (on) on.scrollIntoView({ block: 'nearest' });
      };
      const run = (i) => { const it = shown[i]; if (!it) return; closeSheet(); setTimeout(() => it.act(), 0); };
      inp.oninput = () => { sel = 0; paint(); };
      inp.onkeydown = (e) => {
        if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(shown.length - 1, sel + 1); paint(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); paint(); }
        else if (e.key === 'Enter') { e.preventDefault(); run(sel); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeSheet(); }
      };
      list.onclick = (e) => { const b = e.target.closest('[data-i]'); if (b) run(Number(b.dataset.i)); };
      paint(); inp.focus(); setTimeout(() => inp.focus(), 30);
    }, true);
  }
  document.addEventListener('keydown', (e) => {
    if ((e.key === 'P' || e.key === 'p') && (e.ctrlKey || e.metaKey) && e.shiftKey) { e.preventDefault(); e.stopPropagation(); openPalette(); }
    else if (e.key === 'F1') { e.preventDefault(); openPalette(); }
  }, true);

  // ---------- refactoring across the notebook's code cells ----------
  let lastRefactor = null;
  function applyRefactor(codes, sources, note) {
    const { p, nb } = cur(); const before = codes.map((c) => c.src);
    commitEditor(); edCell = null;
    codes.forEach((c, i) => { c.src = sources[i]; outputs.delete(c.id); });
    touch(p, nb); paintCells(false);
    lastRefactor = () => { codes.forEach((c, i) => { c.src = before[i]; }); edCell = null; touch(p, nb); paintCells(false); lastRefactor = null; toast('Refactor undone.'); };
    toast(note, 6000);
  }
  async function renameEverywhere() {
    commitEditor();
    const codes = cur().nb.cells.filter((c) => c.type === 'code');
    let guess = '';
    if (ed) { const w = ed.findWordAt(ed.getCursor()); guess = ed.getRange(w.anchor, w.head).trim(); if (!/^[A-Za-z_]\w*$/.test(guess)) guess = ''; }
    const old = await ask('Rename a name everywhere', guess, 'Next', 'Name to rename'); if (!old) return;
    const nw = await ask(`Rename ${old} to`, old, 'Rename', 'New name'); if (!nw || nw === old) return;
    const r = await workerCall('refactor', { op: 'rename', sources: codes.map((c) => c.src), old, new: nw });
    if (!r) { toast('Python is still loading. Try again in a moment.'); return; }
    if (r.error) { toast(r.error, 5000); return; }
    if (!r.count) { toast(`${old} is not used in this notebook.`); return; }
    applyRefactor(codes, r.sources, `Renamed ${old} to ${nw} in ${plural(r.count, 'place')}. Run the cells again so Python knows the new name.`);
  }
  async function tidyImports() {
    commitEditor();
    const codes = cur().nb.cells.filter((c) => c.type === 'code');
    if (!codes.length) return;
    const r = await workerCall('refactor', { op: 'tidy', sources: codes.map((c) => c.src) });
    if (!r) { toast('Python is still loading. Try again in a moment.'); return; }
    if (r.error) { toast(r.error, 5000); return; }
    if (!r.count) { toast('There are no imports to gather.'); return; }
    const out = r.sources.slice(); out[0] = `${r.imports}\n\n${out[0]}`.replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '\n');
    applyRefactor(codes, out.map((x) => x.replace(/\s+$/, '')), `Gathered ${plural(r.unique, 'import')} into the first code cell${r.count > r.unique ? `, removing ${r.count - r.unique} repeated` : ''}.`);
  }

  // ---------- Git: GitHub repos inside pocnote ----------
  function openAsNotebook(link, text) {
    const pname = `${link.owner}/${link.name}`;
    let p = data.projects.find((x) => x.name === pname);
    if (!p) { p = { id: uid(), name: pname, updated: Date.now(), notebooks: [] }; data.projects.push(p); }
    let cells;
    if (/\.ipynb$/i.test(link.path)) {
      try { const j = JSON.parse(text); const src = (v) => (Array.isArray(v) ? v.join('') : String(v || '')); cells = (j.cells || []).filter((c) => c.cell_type === 'code' || c.cell_type === 'markdown').map((c) => cellOf(c.cell_type === 'code' ? 'code' : 'text', src(c.source))); } catch { cells = null; }
      if (!cells || !cells.length) { toast('That notebook file could not be read.'); return; }
    } else cells = [cellOf('code', text)];
    let nb = p.notebooks.find((n) => n.repo && n.repo.path === link.path && n.repo.branch === link.branch);
    if (nb) nb.cells = cells; else { nb = { id: uid(), name: link.path.split('/').pop(), runtime: 'auto', updated: Date.now(), cells, repo: link }; p.notebooks.push(nb); }
    touch(p, nb); go(`n-${p.id}-${nb.id}`); toast('Opened as a notebook. Use ⋯ > Save to repo to send your edits back.', 5000);
  }
  function notebookToFile(nb) {
    if (/\.ipynb$/i.test(nb.repo.path)) {
      return JSON.stringify({ nbformat: 4, nbformat_minor: 5, metadata: { kernelspec: { name: 'python3', display_name: 'Python 3', language: 'python' } },
        cells: nb.cells.map((c) => (c.type === 'code' ? { cell_type: 'code', metadata: {}, execution_count: null, outputs: [], source: c.src } : { cell_type: 'markdown', metadata: {}, source: c.src })) }, null, 1);
    }
    return nb.cells.map((c) => (c.type === 'code' ? c.src : c.src.split('\n').map((l) => `# ${l}`).join('\n'))).join('\n\n') + '\n';
  }
  async function saveToRepo(nb) {
    commitEditor();
    try { await git.saveFromNotebook(nb.repo, notebookToFile(nb)); } catch (err) { toast(friendly(err), 6000); return; }
    toast(nb.repo.aid ? `Saved to ${nb.repo.path} on ${nb.repo.owner}. Commit & push from the repo.` : nb.repo.local ? `Saved to ${nb.repo.path} in ${nb.repo.name}.` : `Saved to ${nb.repo.path} in your changes. Push it from the repo.`, 5000);
    go(git.linkRoute(nb.repo));
  }
  const machineGit = (aid, op, args = {}) => pcCall({ t: 'git', op, ...args }, aid, 45 * 60e3).then((r) => {
    if (!r) throw new Error('The machine did not answer. Check that pocnote is still running there.');
    if (!r.ok) throw new Error(r.error || 'Git did not work on that machine.');
    return r.data;
  });
  // A Git request whose output streams back (tests, running a file): answers come as out/done on id + suffix.
  const machineStream = (aid, msg, suffix, onOut) => new Promise((resolve) => {
    const id = uid(); pc.pending.set(`${id}${suffix}`, { aid, out: onOut, finish: resolve });
    pc.pending.set(id, { aid, finish: (r) => { if (r && r.ok === false) { onOut({ kind: 'error', text: r.error || 'Could not start it.' }); pc.pending.delete(`${id}${suffix}`); resolve(false); } } });
    try { pc.ws.send(JSON.stringify({ t: 'git', ...msg, id, to: aid })); } catch { resolve(false); }
  });
  const machineTests = (aid, repo, onOut) => machineStream(aid, { op: 'test', repo }, ':t', onOut);
  // Run one file: Python in this browser (with the project's files), JavaScript in a sandbox,
  // other languages on a machine that has them, and any file of a machine repository on its machine.
  const EXT_LANG = { mjs: 'javascript', cc: 'cpp', cxx: 'cpp', h: 'c', hpp: 'cpp', cmd: 'cmd', ...Object.fromEntries(LANG_LIST.filter((l) => l.ext && l.k !== 'python').map((l) => [l.ext.toLowerCase(), l.k])) };
  async function runFile({ path, text, ext, args, files, machine, out }) {
    if (machine) {
      const m = pc.machines.get(machine.aid); if (!m || !m.online) throw new Error('That machine is offline. Start pocnote on it again.');
      const ok = await machineStream(machine.aid, { op: 'run', repo: machine.repo, path, args }, ':r', out);
      return { ok, where: `on ${m.host}` };
    }
    if (ext === 'py') {
      await phoneWait(() => {});
      const ok = await new Promise((resolve) => { const id = uid(); phoneRuns.set(id, { out, resolve: (r) => resolve(r.ok), show: () => {} }); worker.postMessage({ type: 'runfile', id, files, main: path, args }); });
      return { ok, where: 'in this browser' };
    }
    if (ext === 'js') return { ok: (await langs.jsWorker(text, out)).ok, where: 'in this browser' };
    const lang = EXT_LANG[String(ext).toLowerCase()];
    if (!lang) throw new Error(`pocnote does not know how to run .${ext} files.`);
    const c = { id: uid(), src: `%%${lang}\n${text}` };
    const extra = {};
    const ok = await runLang(c, lang, out, () => {}, extra, null);
    return { ok, where: extra.host ? `on ${extra.host}` : extra.where === 'phone' ? 'in this browser' : '' };
  }
  function runJsSandbox(code, out) { // a throwaway worker: no page access, stopped after 60 s
    return new Promise((resolve) => {
      const boot = `const fmt=(a)=>a.map((x)=>typeof x==='string'?x:(()=>{try{return JSON.stringify(x)}catch{return String(x)}})()).join(' ');
        self.console={log:(...a)=>postMessage({k:'o',t:fmt(a)}),info:(...a)=>postMessage({k:'o',t:fmt(a)}),warn:(...a)=>postMessage({k:'e',t:fmt(a)}),error:(...a)=>postMessage({k:'e',t:fmt(a)})};
        self.onmessage=async(e)=>{try{await (0,eval)('(async()=>{'+e.data+'\\n})()');postMessage({k:'done',ok:true})}catch(err){postMessage({k:'e',t:String(err&&err.stack||err)});postMessage({k:'done',ok:false})}};`;
      const url = URL.createObjectURL(new Blob([boot], { type: 'text/javascript' }));
      const w = new Worker(url); URL.revokeObjectURL(url);
      const end = (ok) => { clearTimeout(t); w.terminate(); resolve(ok); };
      const t = setTimeout(() => { out({ kind: 'error', text: 'Stopped after 60 seconds.' }); end(false); }, 60000);
      w.onmessage = (e) => { const m = e.data; if (m.k === 'o') out({ kind: 'stream', text: `${m.t}\n` }); else if (m.k === 'e') out({ kind: 'error', text: `${m.t}\n` }); else if (m.k === 'done') end(m.ok); };
      w.onerror = (e) => { out({ kind: 'error', text: e.message }); end(false); };
      w.postMessage(code);
    });
  }
  const langs = makeLangs({ store, prefs, savePrefs, openSheet, closeSheet, esc, loadScript });
  const git = makeGit({ tabs: (on) => homeTabs(on), machines: () => onlineMachines(), machineGit, machineTests, runFile, openSheet, closeSheet, $, esc, toast, ask, confirmDlg, setTop, actions, go, store, prefs, savePrefs, showPop, loadScript, ICON, DEVICE, fmtAgo: ago, openAsNotebook });

  // ---------- notebook ----------
  function renderNotebook() {
    const { p, nb } = cur();
    setTop({ title: nb.name, back: p.name, runtime: true });
    $('view').innerHTML = '<div class="cells" id="cells"></div>';
    if (nb.live && !live.get(nb)) live.open(nb, nb.live.code, nb.live.key, false).then((s) => paintLive(s));
    paintCells(); paintLive(live.get(nb));
    actions([
      { round: true, icon: ICON.plus, aria: 'Add cell', act: (b) => addMenu(b) },
      { label: openId ? 'Run' : 'Run all', icon: ICON.play, primary: true, act: () => (openId ? runOpen() : runAll()) },
    ]);
    $('menuBtn').onclick = (e) => showPop(e.currentTarget, [
      { label: nb.live ? 'Live session…' : 'Share live (edit together)…', act: () => shareLive(nb) }, { label: 'Command palette', act: openPalette }, { label: 'Run all', act: runAll }, { label: 'Clear outputs', act: () => { nb.cells.forEach((c) => outputs.delete(c.id)); paintCells(); } },
      { label: 'Where code runs', act: openCompute }, { sep: true },
      ...(nb.repo ? [{ label: `Save to repo (${nb.repo.path})`, act: () => saveToRepo(nb) }, { label: 'Open the project', act: () => go(git.linkRoute(nb.repo)) }, { sep: true }] : []),
      { label: 'Rename a name everywhere', act: renameEverywhere }, { label: 'Gather imports at the top', act: tidyImports },
      ...(lastRefactor ? [{ label: 'Undo the last refactor', act: () => lastRefactor() }] : []), { sep: true },
      { label: 'Rename notebook', act: async () => { const n = await ask('Rename notebook', nb.name); if (n) { nb.name = n; touch(p, nb); $('title').textContent = n; } } },
      { label: 'Export .ipynb', act: () => exportNotebook(nb) }, { label: 'Customise', act: openCustomise },
      ...(DEVICE === 'phone' ? [] : [{ label: 'Keyboard shortcuts', act: openShortcuts }]),
    ]);
  }
  const target = (c) => c.target || cur().nb.runtime || 'auto';

  function paintCells(focus = false) {
    const host = $('cells'); if (!host) return;
    const { nb } = cur();
    commitEditor();
    edFocused = false; document.body.classList.remove('kb'); ghostMark = null;
    ed = null; edCell = null; host.textContent = '';
    nb.cells.forEach((c, i) => { host.appendChild(cellView(c)); host.appendChild(insertRow(i + 1, c.id === openId, i === nb.cells.length - 1)); });
    if (openId) mountEditor(focus);
    const runBtn = $('actions').querySelector('.primary span'); if (runBtn) runBtn.textContent = openId ? 'Run' : 'Run all';
  }

  // "+ Code / + Text" between cells: under the open cell and at the end always; elsewhere on hover (computer).
  function insertRow(at, afterOpen, last) {
    const el = document.createElement('div');
    el.className = `ins${afterOpen ? ' show' : ''}${last ? ' end' : ''}`; el.dataset.at = at;
    el.innerHTML = `<button data-add="code">${ICON.plus}Code</button><button data-add="text">${ICON.plus}Text</button>`;
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-add]'); if (!b) return; e.stopPropagation();
      const { p, nb } = cur(); commitEditor(); const c = cellOf(b.dataset.add, ''); nb.cells.splice(at, 0, c); touch(p, nb); openCellById(c.id, true);
    });
    return el;
  }
  // Press and hold a cell (touch): add, move or delete without opening menus.
  { let hold = null;
    const clear = () => { if (hold) { clearTimeout(hold.t); hold = null; } };
    document.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch' || route.view !== 'notebook') return;
      const cellEl = e.target.closest('.cell'); if (!cellEl || e.target.closest('.CodeMirror, button, a, input, textarea')) return;
      hold = { x: e.clientX, y: e.clientY, t: setTimeout(() => { hold = null; buzz(); holdMenu(cellEl); }, 500) };
    }, true);
    document.addEventListener('pointermove', (e) => { if (hold && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 10) clear(); }, true);
    document.addEventListener('pointerup', clear, true); document.addEventListener('pointercancel', clear, true);
    document.addEventListener('contextmenu', (e) => { if (e.target.closest && e.target.closest('.cell') && matchMedia('(pointer: coarse)').matches) e.preventDefault(); });
  }
  function holdMenu(cellEl) {
    const { p, nb } = cur(); const c = nb.cells.find((k) => k.id === cellEl.dataset.id); if (!c) return;
    const at = (d, type) => () => { commitEditor(); const n = cellOf(type, ''); nb.cells.splice(nb.cells.indexOf(c) + d, 0, n); touch(p, nb); openCellById(n.id, true); };
    const mv = (d) => () => { const i = nb.cells.indexOf(c), j = i + d; if (j < 0 || j >= nb.cells.length) return; commitEditor(); nb.cells.splice(j, 0, nb.cells.splice(i, 1)[0]); touch(p, nb); paintCells(false); };
    showPop(cellEl, [
      { label: 'Add code cell below', act: at(1, 'code') }, { label: 'Add text cell below', act: at(1, 'text') }, { label: 'Add code cell above', act: at(0, 'code') }, { sep: true },
      { label: 'Move up', act: mv(-1) }, { label: 'Move down', act: mv(1) }, { sep: true },
      { label: 'Delete cell', danger: true, act: () => { openId = c.id; deleteSel(); } },
    ]);
  }
  function cellView(c) {
    const el = document.createElement('section');
    const o0 = outputs.get(c.id);
    el.className = `cell ${c.type}${c.id === openId ? ' open' : ''}${running.has(c.id) ? ' running' : ''}${o0 && o0.ok === false ? ' failed' : ''}`;
    el.dataset.id = c.id;
    if (c.type === 'code') el.insertAdjacentHTML('beforeend', `<button class="gut" data-run aria-label="Run this cell" title="Run this cell"><span class="n">${o0 && o0.n ? o0.n : ''}</span>${ICON.play}</button>`);
    if (c.id === openId) {
      const lgo = c.type === 'code' && cellLangOf(c.src);
      const where = c.type === 'code' ? (lgo ? (lgo.browser ? 'Runs in this browser, or on a machine that has it' : `Runs on a machine with ${lgo.name}${lgo.cloud ? ', or on Wandbox' : ''}`) : `Runs ${onRT(target(c))}${c.target ? ' (this cell only)' : ''}`) : 'Text, formatted with Markdown';
      el.insertAdjacentHTML('beforeend', `<div class="tools"><span class="seg" role="group" aria-label="Cell type"><button data-type="code" aria-pressed="${c.type === 'code'}">Code</button><button data-type="text" aria-pressed="${c.type === 'text'}">Text</button></span>${c.type === 'code' ? `<button class="langbtn" data-lang aria-label="Cell language" title="Cell language">${esc((cellLangOf(c.src) || langOf('python')).name)}<svg class="caret" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>` : ''}<span class="where">${esc(where)}</span>${c.type === 'code' ? `<button class="aibtn dbgbtn" data-debug title="Debug (F5): run and pause at breakpoints. Click left of a line to set one.">${ICON.bug}Debug</button><button class="aibtn" data-ai title="Write, explain or fix this cell with AI">${ICON.spark}AI</button>` : ''}<button class="icon" data-cellmenu aria-label="Cell options">${ICON.dots}</button></div><div class="ed"></div>`);
    } else if (c.type === 'code') {
      const pre = document.createElement('pre'); pre.className = 'code cm-s-pnb'; pre.dataset.ph = 'Empty code cell';
      if (c.src) CodeMirror.runMode(c.src, modeFor(c.src, () => paintCells(false)), pre);
      el.appendChild(pre);
      const lg = cellLangOf(c.src); if (lg) el.insertAdjacentHTML('afterbegin', `<span class="tag langtag">${esc(lg.name)}</span>`);
      if (c.target && c.target !== (cur().nb.runtime || 'auto')) el.insertAdjacentHTML('afterbegin', `<span class="tag" title="This cell runs ${esc(onRT(c.target))}"><i class="dot" data-s="${c.target === 'pc' ? pc.state : c.target === 'phone' || c.target === 'auto' ? phoneState : cloudState(c.target)}"></i>${RT[c.target]}</span>`);
    } else {
      const md = document.createElement('div'); md.className = 'md'; md.dataset.ph = 'Empty text cell';
      if (c.src.trim()) md.innerHTML = DOMPurify.sanitize(marked.parse(c.src));
      el.appendChild(md);
    }
    const out = document.createElement('div'); out.className = 'out'; el.appendChild(out); paintOut(out, c.id);
    el.addEventListener('click', (e) => {
      const t = e.target.closest('button');
      if (t && t.dataset.type) { setType(c, t.dataset.type); return; }
      if (t && t.hasAttribute('data-cellmenu')) { cellMenu(c, t); return; }
      if (t && t.hasAttribute('data-lang')) { langMenu(c, t); return; }
      if (t && t.hasAttribute('data-ai')) { openAI(); return; }
      if (t && t.hasAttribute('data-debug')) { commitEditor(); runCell(c, { debug: true }); return; }
      if (t && t.hasAttribute('data-run')) { e.stopPropagation(); if (c.id === openId) commitEditor(); runCell(c); return; }
      if (c.id !== openId && !e.target.closest('a')) openCellById(c.id);
    });
    return el;
  }

  function mountEditor(focus) {
    const c = openCell(); const host = document.querySelector('.cell.open .ed'); if (!c || !host) return;
    edCell = c;
    ed = CodeMirror(host, {
      value: c.src, mode: c.type === 'code' ? modeFor(c.src, () => ed && edCell === c && ed.setOption('mode', modeFor(c.src))) : null, theme: 'pnb', indentUnit: 4, tabSize: 4,
      lineWrapping: prefs.wrap, lineNumbers: prefs.lineNumbers && c.type === 'code', viewportMargin: Infinity,
      inputStyle: 'contenteditable', autocapitalize: c.type === 'text', autocorrect: c.type === 'text', spellcheck: c.type === 'text',
      keyMap: prefs.keymap === 'vim' && CodeMirror.Vim ? 'vim' : 'default', extraKeys: editorKeys(),
      autoCloseBrackets: prefs.closeBrackets && c.type === 'code' ? '()[]{}\'\'""' : false,
      gutters: c.type === 'code' ? ['pnb-bp'] : [],
    });
    if (c.type === 'code') {
      paintBreakpoints(ed, c);
      ed.on('gutterClick', (cm, line) => {
        const ln = line + 1; const set = new Set(c.bps || []);
        if (set.has(ln)) set.delete(ln); else set.add(ln);
        c.bps = [...set].sort((a, b) => a - b); touch(cur().p, cur().nb); paintBreakpoints(cm, c);
      });
    }
    watchFocus(ed); fun.attach(ed);
    ed.on('cursorActivity', () => liveCursor()); showCursors();
    if (prefs.keymap === 'vim' && !CodeMirror.Vim) loadVim().then(() => { if (ed) ed.setOption('keyMap', 'vim'); }).catch((err) => toast(friendly(err), 6000));
    ed.on('change', (cm, ch) => {
      c.src = ed.getValue(); touch(cur().p, cur().nb); aiSug = null;
      if (c.type === 'code' && ch.from.line === 0) { const md = modeFor(c.src, () => ed && edCell === c && ed.setOption('mode', modeFor(c.src))); if (ed.getOption('mode') !== md) ed.setOption('mode', md); }
      if (ch.origin === '+input' || ch.origin === '+delete') refreshSoon(); else { closeComp(); paint(); }
    });
    ed.on('cursorActivity', () => {
      const x = ed.getCursor();
      if (compOpen() && (x.line !== comp.from.line || x.ch < comp.from.ch)) { closeComp(); paint(); }
      sug.commentHint = /^\s*#/.test(ed.getLine(x.line));
    });
    ed.on('blur', () => { setTimeout(() => { if (ed && !ed.hasFocus()) { closeComp(); paint(); } }, 150); });
    ed.on('focus', () => { setEditing(true); paint(); });
    ed.on('blur', () => setTimeout(() => { if (ed && !ed.hasFocus() && $('pop').hidden) setEditing(false); }, 150));
    if (focus) { ed.focus(); ed.setCursor(ed.lineCount(), 0); }
    requestAnimationFrame(() => document.querySelector('.cell.open')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
  }
  function commitEditor() { if (ed && edCell) edCell.src = ed.getValue(); }
  function openCellById(id, focus = true) { commitEditor(); openId = id; paintCells(focus); }
  function closeOpen() { commitEditor(); openId = null; setEditing(false); paintCells(); }
  function setType(c, type) {
    if (c.type === type) return;
    commitEditor(); c.type = type; if (type === 'text') c.target = null;
    outputs.delete(c.id); touch(cur().p, cur().nb); paintCells(true);
  }
  // The language picker on an open code cell.
  function setLang(c, k) {
    commitEditor();
    const was = cellLangOf(c.src); const body = bodyOf(c.src); const l = langOf(k);
    const sample = !body.trim() || (was && was.hello === body) || (!was && body === welcomeText());
    const next = l.k === 'python' ? '' : `%%${l.k}\n`;
    c.src = next + (sample && l.hello ? l.hello : sample && l.k === 'python' ? '' : body);
    edCell = null; // the editor still holds the old text: do not copy it back
    outputs.delete(c.id); touch(cur().p, cur().nb); paintCells(true);
  }
  function langMenu(c, anchor) {
    const now = (cellLangOf(c.src) || langOf('python')).k;
    const item = (k) => ({ label: langOf(k).name, on: now === k, act: () => setLang(c, k) });
    showPop(anchor, [{ heading: true, label: 'Runs in this browser' }, ...['python', 'javascript', 'typescript', 'sql', 'lua'].map(item),
      { heading: true, label: 'Your machine, or Wandbox' }, ...['c', 'cpp', 'java', 'go', 'rust', 'csharp'].map(item),
      { label: 'More languages…', act: () => openSheet(`<h2>Cell language</h2><p class="hint">Each runs on one of your machines that has it, or else on Wandbox once you allow it.</p><div class="langgrid">${LANG_LIST.filter((l) => l.k !== 'python').map((l) => `<button class="chipbtn${now === l.k ? ' on' : ''}" data-k="${l.k}">${esc(l.name)}${l.browser ? ' <small>browser</small>' : !l.cloud ? ' <small>machine</small>' : ''}</button>`).join('')}</div>`, (p) => {
        p.querySelectorAll('[data-k]').forEach((b) => b.onclick = () => { closeSheet(); setLang(c, b.dataset.k); });
      }) }]);
  }
  function cellMenu(c, anchor) {
    const { p, nb } = cur(); const i = nb.cells.indexOf(c);
    const items = [];
    if (c.type === 'code') {
      items.push({ heading: true, label: 'Run this cell on' },
        { label: `Notebook default (${RT[nb.runtime || 'auto']})`, on: !c.target, act: () => { c.target = null; touch(p, nb); paintCells(); } },
        { label: 'Auto', on: c.target === 'auto', act: () => { c.target = 'auto'; touch(p, nb); paintCells(); } },
        { label: `Only ${LOCAL[1].toLowerCase()}`, on: c.target === 'phone', act: () => { c.target = 'phone'; touch(p, nb); paintCells(); } },
        { label: 'My machines', on: c.target === 'pc', act: () => { c.target = 'pc'; touch(p, nb); paintCells(); } },
        { label: 'Colab', on: c.target === 'colab', act: () => { c.target = 'colab'; touch(p, nb); paintCells(); } },
        { label: 'Kaggle', on: c.target === 'kaggle', act: () => { c.target = 'kaggle'; touch(p, nb); paintCells(); } }, { sep: true });
    }
    items.push(
      { label: 'Move up', act: () => { if (i > 0) { nb.cells.splice(i - 1, 0, nb.cells.splice(i, 1)[0]); touch(p, nb); paintCells(); } } },
      { label: 'Move down', act: () => { if (i < nb.cells.length - 1) { nb.cells.splice(i + 1, 0, nb.cells.splice(i, 1)[0]); touch(p, nb); paintCells(); } } },
      { label: 'Clear output', act: () => { outputs.delete(c.id); paintCells(); } },
      { label: 'Close cell', act: closeOpen }, { sep: true },
      { label: 'Delete cell', danger: true, act: () => {
        nb.cells.splice(i, 1); if (!nb.cells.length) nb.cells.push(cellOf('code', ''));
        openId = null; outputs.delete(c.id); touch(p, nb); paintCells();
      } });
    showPop(anchor, items);
  }
  function addMenu(anchor) {
    showPop(anchor, [{ label: 'Code cell', act: () => addCell('code') }, { label: 'Text cell', act: () => addCell('text') }], 'above');
  }
  function addCell(type) {
    const { p, nb } = cur(); commitEditor();
    const i = openId ? nb.cells.findIndex((c) => c.id === openId) + 1 : nb.cells.length;
    const c = cellOf(type, ''); nb.cells.splice(i, 0, c); touch(p, nb); openCellById(c.id, true);
  }
  $('view').addEventListener('click', (e) => { if (route.view === 'notebook' && e.target.id === 'cells') closeOpen(); });

  // ---------- outputs ----------
  function paintOut(el, id) {
    const o = outputs.get(id); el.textContent = ''; if (!o) return;
    o.items.forEach((it) => drawOut(el, it));
    if (o.meta) { const m = document.createElement('span'); m.className = 'meta'; m.textContent = o.meta; el.appendChild(m); }
  }
  function drawOut(el, it) {
    if (it.kind === 'image') { const img = document.createElement('img'); img.alt = 'Plot'; img.src = `data:image/png;base64,${it.png}`; el.appendChild(img); return; }
    if (it.kind === 'table') {
      const w = document.createElement('div'); w.className = 'otable'; const t = document.createElement('table');
      const hr = t.createTHead().insertRow(); for (const h of it.cols) { const th = document.createElement('th'); th.textContent = h; hr.appendChild(th); }
      const tb = t.createTBody(); for (const r of it.rows) { const tr = tb.insertRow(); for (const v of r) { const td = tr.insertCell(); td.textContent = v === null ? 'NULL' : String(v); if (typeof v === 'number') td.className = 'num'; } }
      w.appendChild(t); if (it.more) { const m = document.createElement('div'); m.className = 'dim'; m.textContent = `…and ${it.more} more rows`; w.appendChild(m); }
      el.appendChild(w); return;
    }
    const s = document.createElement('span');
    if (it.kind === 'error' || it.name === 'stderr') s.className = 'err';
    if (it.kind === 'note') s.className = 'dim';
    s.textContent = it.kind === 'result' || it.kind === 'note' ? it.text + '\n' : it.text;
    el.appendChild(s);
  }
  const outEl = (id) => document.querySelector(`.cell[data-id="${id}"] .out`);
  function pushOut(id, it) { const o = outputs.get(id); o.items.push(it); const el = outEl(id); if (el) drawOut(el, it); }

  // ---------- running ----------
  async function runOpen() {
    const c = openCell(); if (!c) return;
    commitEditor();
    if (c.type === 'text') { closeOpen(); return; }
    await runCell(c);
  }
  async function runAll() {
    commitEditor();
    for (const c of cur().nb.cells) if (c.type === 'code' && c.src.trim()) { const ok = await runCell(c); if (!ok) break; }
  }
  async function runCell(c, opts = {}) {
    if (running.has(c.id)) { toast('This cell is still running.'); return false; }
    const debug = opts.debug ? { bps: (c.bps || []).slice() } : null;
    if (debug) dbg.cell = c;
    const where = target(c);
    outputs.set(c.id, { items: [], meta: '', n: ++execSeq }); running.add(c.id);
    const el = document.querySelector(`.cell[data-id="${c.id}"]`); if (el) { el.classList.add('running'); el.classList.remove('failed'); const n = el.querySelector('.gut .n'); if (n) n.textContent = '·'; paintOut(outEl(c.id), c.id); }
    let outChars = 0; const out = (o) => { outChars += (o.text || '').length; pushOut(c.id, o); };
    const t0 = performance.now(); let ok = false; const extra = {}; fun.react('run');
    const show = (m) => { outputs.get(c.id).meta = m; const el2 = outEl(c.id); if (el2) paintOut(el2, c.id); };
    try {
      if (debug && (where === 'colab' || where === 'kaggle')) throw new Error('The debugger works in the browser and on your machines, not on Kaggle or Colab.');
      if (where === 'colab') ok = await runColab(c, out, show);
      else if (where === 'kaggle') ok = await runKaggle(c, out, show);
      else if (where === 'phone') {
        if (cellLang(c.src)) ok = await runLang(c, cellLang(c.src), out, show, extra, debug, { noMachine: true });
        else {
        await phoneWait(show);
        const r = await runPhone(c.src, out, show, debug); ok = r.ok; extra.pkgMs = Math.round(r.pkgMs || 0);
        }
      } else ok = await runAuto(c, out, show, extra, where === 'pc' ? 'pc' : null, debug);
    } catch (err) { show(''); out({ kind: 'error', text: friendly(err) }); }
    const ms = performance.now() - t0;
    running.delete(c.id); if (debug) hidePaused(); fun.react(ok ? 'ok' : 'fail');
    const placeWord = extra.where === 'pc' ? `on ${extra.host}` : extra.where === 'cloud' ? 'on Wandbox' : extra.where === 'phone' ? onRT('phone') : extra.where === 'kaggle' ? 'on Kaggle' : onRT(where);
    const o = outputs.get(c.id); o.ok = ok; o.meta = `${ok ? '' : 'Failed, '}${fmtMs(ms)} ${placeWord}${extra.pkgMs > 300 ? `, incl. ${fmtMs(extra.pkgMs)} loading packages` : ''}${extra.why ? ` · Auto: ${extra.why}` : ''}`;
    const cel = document.querySelector(`.cell[data-id="${c.id}"]`); if (cel) { cel.classList.remove('running'); cel.classList.toggle('failed', !ok); const n = cel.querySelector('.gut .n'); if (n) n.textContent = o.n; paintOut(outEl(c.id), c.id); }
    logRun({ target: extra.where || where, ok, ms: Math.round(ms), pkgMs: extra.pkgMs, why: extra.why, codeChars: c.src.length, codeLines: c.src.split('\n').length, outChars });
    return ok;
  }

  // ---------- debugger: breakpoints, pause, variables, Continue / Step / Stop ----------
  const dbg = { shared: null, cell: null, now: null, mark: null };
  function showPaused(p) {
    dbg.now = p; const c = dbg.cell;
    if (dbg.mark && ed) { try { ed.removeLineClass(dbg.mark, 'background', 'dbg-line'); } catch { /* gone */ } }
    dbg.mark = null;
    if (ed && c && edCell === c) { dbg.mark = ed.addLineClass(p.line - 1, 'background', 'dbg-line'); ed.scrollIntoView({ line: p.line - 1, ch: 0 }, 80); }
    const code = c ? (c.src.split('\n')[p.line - 1] || '') : '';
    let bar = $('dbgBar');
    if (!bar) { bar = document.createElement('div'); bar.id = 'dbgBar'; bar.className = 'dbgbar'; document.body.appendChild(bar); }
    bar.innerHTML = `<div class="dbgh"><b>Paused at line ${p.line}</b>${p.where && p.where !== '<module>' ? ` in ${esc(p.where)}()` : ''}${p.host ? ` · on ${esc(p.host)}` : ''}<span class="grow"></span>
        <button class="btn sm primary" data-d="1" title="Continue (F8)">Continue</button><button class="btn sm" data-d="2" title="Step to the next line (F10)">Step</button><button class="btn sm" data-d="3" title="Stop (Shift+F5)">Stop</button></div>
      <pre class="dbgline">${esc(code.trim())}</pre>
      ${(p.vars || []).length ? `<table class="dbgvars">${p.vars.map(([k, t, r]) => `<tr><th>${esc(k)}</th><td class="dim">${esc(t)}</td><td>${esc(r)}</td></tr>`).join('')}</table>` : '<p class="dim">No variables yet.</p>'}`;
    bar.hidden = false;
    bar.onclick = (e) => { const b = e.target.closest('[data-d]'); if (b) resume(Number(b.dataset.d)); };
  }
  function resume(cmd) {
    const p = dbg.now; if (!p) return; dbg.now = null;
    const bar = $('dbgBar'); if (bar) bar.hidden = true;
    if (dbg.mark && ed) { try { ed.removeLineClass(dbg.mark, 'background', 'dbg-line'); } catch { /* gone */ } dbg.mark = null; }
    p.send(cmd);
  }
  function hidePaused() { dbg.now = null; const bar = $('dbgBar'); if (bar) bar.hidden = true; if (dbg.mark && ed) { try { ed.removeLineClass(dbg.mark, 'background', 'dbg-line'); } catch { /* gone */ } dbg.mark = null; } }
  document.addEventListener('keydown', (e) => {
    if (!dbg.now) return;
    if (e.key === 'F8') { e.preventDefault(); resume(1); } else if (e.key === 'F10') { e.preventDefault(); resume(2); } else if (e.key === 'F5' && e.shiftKey) { e.preventDefault(); resume(3); }
  });
  function paintBreakpoints(cm, c) {
    cm.clearGutter('pnb-bp');
    for (const ln of c.bps || []) { if (ln - 1 < cm.lineCount()) { const d = document.createElement('span'); d.className = 'bpdot'; d.title = 'Breakpoint'; cm.setGutterMarker(ln - 1, 'pnb-bp', d); } }
  }

  // ---------- the pool: pocnote.map spreads parts over every CPU core of every online machine ----------
  const slotsOf = (m) => Math.max(1, m.slots || m.cpus || 1);
  const poolCores = () => onlineMachines().reduce((a, m) => a + slotsOf(m), 0);
  const machineShow = new Map(); // machine id -> the progress line of the cell running there
  function syncSlots() { try { if (worker) worker.postMessage({ type: 'slots', n: poolCores() }); } catch { /* worker restarting */ } }
  async function clusterRun({ fn, defs, chunks }, show) {
    const n = chunks.length; const vals = new Array(n); const tries = new Array(n).fill(0);
    const pending = chunks.map((_, i) => i); const busy = new Map();
    let done = 0; let fail = null; let over = false; const t0 = performance.now();
    const status = () => { if (over) return; const ms = onlineMachines(); show(`Pool: ${done} of ${n} parts done · ${ms.length} machine${ms.length === 1 ? '' : 's'}, ${poolCores()} cores · ${fmtMs(performance.now() - t0)}`); };
    await new Promise((resolve) => {
      const inFlight = () => [...busy.values()].reduce((a, b) => a + b, 0);
      const pump = () => {
        if (fail || done === n) { if (!inFlight() || fail) resolve(); return; }
        const ms = onlineMachines();
        if (!ms.length && !inFlight()) { fail = 'No machines are online to run the parts.'; resolve(); return; }
        for (const m of ms.sort((a, b) => slotsOf(b) - slotsOf(a))) {
          while ((busy.get(m.aid) || 0) < slotsOf(m) && pending.length) {
            const i = pending.shift(); busy.set(m.aid, (busy.get(m.aid) || 0) + 1);
            pcCall({ t: 'task', fn, defs, items: chunks[i] }, m.aid, 7 * 24 * 3600e3).then((r) => {
              busy.set(m.aid, busy.get(m.aid) - 1);
              if (r && r.ok) { vals[i] = r.res; done++; }
              else if (r && r.err && !r.lost) fail = `A part failed on ${m.host}:\n${r.err}`;
              else if (++tries[i] > 3) fail = 'A part kept failing because its machine went offline.';
              else pending.push(i); // its machine went away: another one runs it
              status(); pump();
            });
          }
        }
      };
      status(); pump();
    });
    over = true; show('');
    return fail ? { ok: false, error: fail } : { ok: true, vals };
  }

  async function phoneWait(show) {
    if (phoneReady) return;
    if (phoneState === 'error') throw new Error(`Python could not load ${DEVICE === 'computer' ? 'in this browser' : `on this ${DEVICE}`}. Restart it from Where code runs.`);
    show('Waiting for Python to load…');
    for (let i = 0; i < 600 && !phoneReady && phoneState !== 'error'; i++) await new Promise((r) => setTimeout(r, 100));
    show('');
    if (!phoneReady) throw new Error('Python did not finish loading. Check your connection and try again.');
  }

  // ---------- Auto: run each cell where it fits, and move the variables it needs with it ----------
  // Browser first. A cell moves to a machine when it imports something a browser cannot run, wants a
  // GPU, uses variables that only exist on a machine, ran slowly here before, or fails here for lack of
  // a module or memory. Variables travel as pickles; functions, classes and imports travel as source.
  const NO_BROWSER = new Set(['torch', 'torchvision', 'torchaudio', 'tensorflow', 'keras', 'jax', 'jaxlib', 'flax', 'cupy', 'transformers', 'accelerate',
    'diffusers', 'vllm', 'triton', 'xformers', 'bitsandbytes', 'deepspeed', 'peft', 'trl', 'tensorrt', 'lightning', 'pytorch_lightning', 'onnxruntime',
    'sentence_transformers', 'pyspark', 'ray', 'psycopg2', 'pymysql', 'mysql', 'selenium', 'playwright', 'paramiko', 'docker', 'llama_cpp', 'ollama', 'numba', 'cudf', 'cuml']);
  const GPU_MODS = new Set(['torch', 'torchvision', 'torchaudio', 'tensorflow', 'keras', 'jax', 'jaxlib', 'flax', 'cupy', 'accelerate', 'diffusers', 'vllm',
    'triton', 'xformers', 'bitsandbytes', 'deepspeed', 'peft', 'trl', 'tensorrt', 'lightning', 'pytorch_lightning', 'cudf', 'cuml']);
  const KNOWN_MODS = new Set(['numpy', 'pandas', 'sklearn', 'scipy', 'matplotlib', 'torch', 'tensorflow', 'jax', 'cupy', 'transformers', 'cv2', 'polars']);
  const CAPABILITY = /ModuleNotFoundError|No module named|MemoryError|out of memory|Array buffer allocation failed|is not supported (in|on) (this|the) (browser|platform)|can't start new thread|Errno 138/;
  const places = new Map(); // notebook id -> where each variable lives
  const runningOn = new Map(); // cell id -> machine id, for Stop
  const placeOf = (nb) => { let p = places.get(nb.id); if (!p) { p = { home: new Map(), ver: new Map(), seen: new Map(), hist: new Map() }; places.set(nb.id, p); } return p; };
  const workerWaits = new Map();
  const workerCall = (type, payload, ms = 30000) => new Promise((resolve) => {
    if (!worker || !phoneReady) { resolve(null); return; }
    const id = uid(); workerWaits.set(id, resolve); worker.postMessage({ type, id, ...payload });
    setTimeout(() => { if (workerWaits.delete(id)) resolve(null); }, ms);
  });
  function analyzeLocal(code) { // used only before Python has loaded
    const imports = [...code.matchAll(/^\s*(?:from\s+(\w+)|import\s+(\w+))/gm)].map((m) => m[1] || m[2]);
    return { ok: true, imports, loads: [...new Set(code.match(/[A-Za-z_]\w*/g) || [])], stores: [] };
  }
  async function analyze(code) { const r = await workerCall('analyze', { code }); return r && !r.error ? r : analyzeLocal(code); }
  const machineScore = (m) => (m.gpus && m.gpus.length ? 1e6 : 0) + (m.cpus || 1) * 1000 + (m.ram || 0) / 1e9;
  const bestOf = (list) => list.slice().sort((x, y) => machineScore(y) - machineScore(x))[0];
  const hasMods = (m, mods) => mods.every((x) => !KNOWN_MODS.has(x) || (m.mods || []).includes(x));
  function decide(c, a, pl, force) {
    const ms = onlineMachines();
    const heavy = a.imports.filter((m) => NO_BROWSER.has(m));
    const gpuMods = a.imports.filter((m) => GPU_MODS.has(m));
    const wantsGpu = gpuMods.length > 0 || /\bcuda\b/.test(c.src);
    const lives = a.loads.map((n) => pl.home.get(n)).find((h) => h && h !== 'phone');
    if (lives) {
      const m = pc.machines.get(lives);
      if (m && m.online) return { kind: 'pc', aid: lives, why: force ? '' : `uses variables that live on ${m.host}` };
      return { kind: 'none', why: `it uses variables that live on ${(m && m.host) || 'a machine'}, which is offline` };
    }
    if (wantsGpu) {
      const gpus = ms.filter((m) => m.gpus && m.gpus.length);
      const g = bestOf(gpus.filter((m) => hasMods(m, heavy))) || bestOf(gpus); // a GPU machine without the package still says clearly what is missing
      if (g) return { kind: 'pc', aid: g.aid, why: `needs a GPU (${gpuMods[0] || 'CUDA'})` };
      const any = bestOf(ms.filter((m) => hasMods(m, heavy))) || bestOf(ms);
      if (any) return { kind: 'pc', aid: any.aid, why: `needs ${heavy[0] || gpuMods[0]}; no GPU machine is online, so it uses the CPU` };
      if (!force && prefs.kaggleUser) return { kind: 'kaggle', why: `needs a GPU (${gpuMods[0] || 'CUDA'})` };
      return { kind: 'none', why: `it needs ${heavy[0] || gpuMods[0] || 'a GPU'}, which a browser cannot run` };
    }
    if (heavy.length) {
      const m = bestOf(ms.filter((x) => hasMods(x, heavy))) || bestOf(ms);
      if (m) return { kind: 'pc', aid: m.aid, why: `needs ${heavy[0]}` };
      if (!force && prefs.kaggleUser) return { kind: 'kaggle', why: `needs ${heavy[0]}` };
      return { kind: 'none', why: `it needs ${heavy[0]}, which a browser cannot run` };
    }
    if (force) { const m = bestOf(ms); return m ? { kind: 'pc', aid: m.aid, why: '' } : { kind: 'none', why: 'no machine is online' }; }
    const h = pl.hist.get(c.id);
    if (/\bpocnote\.map\b/.test(c.src)) return { kind: 'phone', why: '' };
    if (h && h.where === 'phone' && h.ms > 15000 && ms.length) return { kind: 'pc', aid: bestOf(ms).aid, why: `took ${fmtMs(h.ms)} here last time` };
    return { kind: 'phone', why: '' };
  }
  function noteRun(pl, a, where) {
    for (const n of a.stores) {
      pl.ver.set(n, (pl.ver.get(n) || 0) + 1); pl.home.set(n, where);
      if (where !== 'phone') { let s = pl.seen.get(where); if (!s) { s = new Map(); pl.seen.set(where, s); } s.set(n, pl.ver.get(n)); }
    }
  }
  async function moveTo(aid, a, pl, note) {
    const seen = pl.seen.get(aid) || new Map(); pl.seen.set(aid, seen);
    const need = a.loads.filter((n) => pl.ver.has(n) && seen.get(n) !== pl.ver.get(n));
    if (!need.length) return;
    const vals = {}; let defs = [];
    const fromPhone = need.filter((n) => (pl.home.get(n) || 'phone') === 'phone');
    if (fromPhone.length) {
      const r = await workerCall('export', { names: fromPhone, limit: 4e6 });
      if (r && !r.error) { Object.assign(vals, r.vals || {}); defs = defs.concat(r.defs || []); if ((r.stay || []).length) note(`Could not send ${r.stay.join(', ')} (too large or not movable).`); }
    }
    const byMachine = new Map();
    for (const n of need) { const h = pl.home.get(n); if (h && h !== 'phone' && h !== aid) { if (!byMachine.has(h)) byMachine.set(h, []); byMachine.get(h).push(n); } }
    for (const [from, names] of byMachine) { // machine to machine, through this app
      const r = await pcCall({ t: 'take', names, limit: 4e6 }, from);
      if (r && r.vals) Object.assign(vals, r.vals);
      if (r && (r.stay || []).length) note(`Could not move ${r.stay.join(', ')} from ${(pc.machines.get(from) || {}).host || 'another machine'}.`);
      const d = await workerCall('defs', { names }); if (Array.isArray(d)) defs = defs.concat(d);
    }
    const r = await pcCall({ t: 'put', vals, defs }, aid);
    if (r && (r.errors || []).length) note(`Some names could not be set up there: ${r.errors.slice(0, 3).join('; ')}`);
    for (const n of need) seen.set(n, pl.ver.get(n));
  }
  async function bringBack(aid, a, pl) {
    if (!a.stores.length) return;
    await workerCall('record', { code: a.code });
    const r = await pcCall({ t: 'take', names: a.stores, limit: 2e6 }, aid);
    const defs = (await workerCall('defs', { names: a.stores })) || [];
    const vals = (r && r.vals) || {};
    const check = (r && r.src) || []; // functions, classes and imports: they come back as source
    const got = await workerCall('import', { vals, defs, check }, 120000);
    for (const n of (got && got.ok) || []) pl.home.set(n, 'phone'); // the browser has a copy now; the rest stays on the machine
  }
  async function runLang(c, lang, out, show, extra, debug, opts = {}) {
    const l = langOf(lang); const name = l.name;
    if (debug) throw new Error('The debugger works on Python cells. Run this cell instead.');
    // 1. one of your machines that has the language
    if (!opts.noMachine && l.machine) {
      if (!onlineMachines().length && (prefs.pcCode || pc.machines.size)) { show('Connecting to your machines…'); await pcReady(); show(''); }
      const fit = onlineMachines().filter((m) => (m.langs || []).includes(l.machine));
      if (fit.length) {
        const m = bestOf(fit); extra.where = 'pc'; extra.host = m.host; extra.why = `a ${name} cell`;
        runningOn.set(c.id, m.aid);
        const key = l.k === 'typescript' ? 'ts' : l.k === 'javascript' ? 'node' : l.machine;
        try { return await runPc(`%%${key}\n${bodyOf(c.src)}`, out, m.aid); } finally { runningOn.delete(c.id); }
      }
    }
    // 2. this browser
    if (l.browser) { extra.where = 'phone'; extra.why = `${name} runs in the browser`; const r = await langs.runBrowser(l, bodyOf(c.src), out, { nbId: (cur().nb || {}).id }); return r.ok; }
    // 3. Wandbox, once allowed
    if (l.cloud) {
      if (!(await langs.consent(l))) throw new Error(`${name} needs one of your machines with ${name} installed, or Wandbox. Add a machine under Where code runs, or run the cell again and allow Wandbox.`);
      extra.where = 'cloud'; extra.why = `${name} on Wandbox`;
      const r = await langs.runCloud(l, bodyOf(c.src), out); return r.ok;
    }
    const ms = onlineMachines();
    throw new Error(ms.length ? `None of your machines has ${name} installed (${ms.map((m) => m.host).join(', ')}).` : `${name} cells run on one of your machines with ${name} installed. Add a machine under Where code runs.`);
  }
  // Compile and run a whole program (challenge checks): a machine that has the language, else Wandbox.
  async function runCompiled(k, code, out) {
    const extra = {}; const c = { id: uid(), src: `%%${k}\n${code}` };
    const ok = await runLang(c, k, out, () => {}, extra, null);
    return { ok, where: extra.where === 'pc' ? `on ${extra.host}` : extra.where === 'cloud' ? 'on Wandbox' : '' };
  }
  async function runAuto(c, out, show, extra, force, debug) {
    const lang = cellLang(c.src);
    if (lang) return runLang(c, lang, out, show, extra, debug);
    const pl = placeOf(cur().nb);
    if (pl.sync) { show('Bringing variables back…'); await pl.sync; show(''); }
    const a = await analyze(c.src); a.code = c.src;
    const note = (t) => out({ kind: 'note', text: t });
    if (a.ok === false) { await phoneWait(show); extra.where = 'phone'; const r = await runPhone(c.src, out, show, debug); return r.ok; } // a syntax error: show it from Python
    let d = decide(c, a, pl, force);
    if (d.kind === 'none') throw new Error(`This cell can't run here: ${d.why}. Add a machine under Where code runs (a GPU machine for GPU work), and Auto will send it there.`);
    if (d.kind === 'phone') {
      await phoneWait(show);
      const items = []; const tee = (o) => { items.push(o); out(o); };
      const t0 = performance.now(); const r = await runPhone(c.src, tee, show, debug);
      pl.hist.set(c.id, { where: 'phone', ms: performance.now() - t0 });
      extra.pkgMs = Math.round(r.pkgMs || 0); extra.where = 'phone';
      if (r.ok) { noteRun(pl, a, 'phone'); return true; }
      const err = items.filter((i) => i.kind === 'error').map((i) => i.text).join('\n');
      const ms = onlineMachines();
      if (!CAPABILITY.test(err) || !(ms.length || prefs.kaggleUser)) return false;
      const mod = ((err.match(/No module named '([\w.]+)'/) || [])[1] || '').split('.')[0];
      const why = mod ? `needs ${mod}, which this browser cannot load` : 'needs more memory than this browser has';
      d = ms.length ? { kind: 'pc', aid: (bestOf(ms.filter((m) => !mod || hasMods(m, [mod]))) || bestOf(ms)).aid, why } : { kind: 'kaggle', why };
      const o = outputs.get(c.id); o.items = []; paintOut(outEl(c.id), c.id);
      note(`Moved: ${why}.`);
    }
    extra.why = d.why;
    if (d.kind === 'kaggle') { extra.where = 'kaggle'; return runKaggle(c, out, show); }
    if (!onlineMachines().length) { show('Connecting to your machines…'); await pcReady(); show(''); }
    let m = pc.machines.get(d.aid);
    if (!m || !m.online) m = bestOf(onlineMachines());
    extra.where = 'pc'; extra.host = m.host;
    show(`Sending to ${m.host}…`);
    await moveTo(m.aid, a, pl, note);
    show('');
    runningOn.set(c.id, m.aid); machineShow.set(m.aid, show);
    const t0 = performance.now(); const ok = await runPc(c.src, out, m.aid, debug);
    runningOn.delete(c.id); machineShow.delete(m.aid); pl.hist.set(c.id, { where: m.aid, ms: performance.now() - t0 });
    if (ok) { // the cell is done; its variables come back in the background, and the next cell waits for them
      noteRun(pl, a, m.aid);
      const sync = bringBack(m.aid, a, pl).catch(() => { /* they stay on the machine */ }).finally(() => { if (pl.sync === sync) pl.sync = null; });
      pl.sync = sync;
    }
    return ok;
  }

  // ---------- where code runs: your computer, Kaggle and Colab, all through the pocnote relay ----------
  // The relay is one shared Cloudflare Worker. Your computer and your devices meet in a room named
  // by a pairing code; Kaggle and Colab calls pass through it with your own token, never stored.
  const RELAY = (store.get('pnb.relay', '') || (/^(127\.0\.0\.1|localhost)$/.test(location.hostname) ? 'http://127.0.0.1:8787' : 'https://pocnote-relay.ebhanan-sai.workers.dev')).replace(/\/+$/, '');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const normCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const CODE_OK = /^[A-HJ-NP-Z2-9]{10}$/;
  const niceCode = (c) => `${c.slice(0, 5)}-${c.slice(5)}`;
  // Cloudflare refuses Python's default user agent, so the command names its own.
  const AGENT_CMD = `python -c "import urllib.request as u;exec(u.urlopen(u.Request('${location.origin}/pocnote.py',None,{'User-Agent':'pocnote'})).read())"`;
  const relayDown = () => new Error('Cannot reach the pocnote relay. Check your internet connection.');

  // ----- your machines: one workspace, any number of computers and GPU machines -----
  const pc = { ws: null, state: 'off', note: 'No machines yet', online: false, pending: new Map(), tries: 0, timer: null, beat: null, waiters: [], machines: new Map() };
  const onlineMachines = () => [...pc.machines.values()].filter((m) => m.online && m.host);
  Object.defineProperty(pc, 'info', { get: () => onlineMachines()[0] || null, set: (v) => { if (!v) pc.machines.clear(); } });
  const OFFLINE = 'Your machines are offline. Run the pocnote command on one of them again.';
  const GB = (b) => (b ? `${Math.round(b / 1e9)} GB` : '');
  const gpuName = (m) => (m.gpus && m.gpus.length ? m.gpus.map((g) => g.name.replace(/^NVIDIA (GeForce )?/, '')).join(', ') : '');
  const machineLine = (m) => [gpuName(m) ? `GPU: ${gpuName(m)}` : 'No GPU', m.cpus ? `${m.cpus} CPUs` : '', GB(m.ram), (m.mods || []).includes('torch') ? 'PyTorch' : '',
    (m.langs || []).filter((l) => !['sh', 'cmd', 'bash', 'zsh', 'pwsh', 'powershell'].includes(l)).map((l) => (langOf(l) || {}).name || l).filter((v, i, a) => a.indexOf(v) === i).join(', ')].filter(Boolean).join(' · ');
  const machinesNote = () => { const on = onlineMachines(); return on.length === 1 ? `Connected to ${on[0].host}` : `${on.length} machines connected`; };
  function setPc(state, note) { pc.state = state; if (note) pc.note = note; paintRuntime(); }
  function failPending(text, aid) {
    for (const [id, h] of pc.pending) { if (aid && h.aid && h.aid !== aid) continue; h.out && h.out({ kind: 'error', text }); h.finish(false); pc.pending.delete(id); }
  }
  function pcOpen() {
    if (!CODE_OK.test(prefs.pcCode || '')) { setPc('off', 'No machines yet'); return; }
    if (pc.ws && pc.ws.readyState <= 1) return;
    clearTimeout(pc.timer); setPc('busy', 'Connecting…');
    let ws;
    try { ws = new WebSocket(`${RELAY.replace(/^http/, 'ws')}/link?role=app&code=${prefs.pcCode}`); } catch { setPc('error', relayDown().message); return; }
    pc.ws = ws;
    ws.onopen = () => { pc.tries = 0; clearInterval(pc.beat); pc.beat = setInterval(() => { if (ws.readyState === 1) ws.send('ping'); }, 30000); };
    ws.onmessage = (ev) => onPcMessage(ev.data);
    ws.onclose = () => {
      if (pc.ws !== ws) return;
      clearInterval(pc.beat); pc.ws = null; pc.online = false;
      for (const m of pc.machines.values()) m.online = false;
      failPending('The link to your machines dropped. Run the cell again.');
      if (!prefs.pcCode) { setPc('off', 'No machines yet'); return; }
      setPc('busy', 'Reconnecting…');
      pc.timer = setTimeout(pcOpen, Math.min(30000, 1000 * 2 ** pc.tries++));
    };
  }
  function pcForget() {
    prefs.pcCode = ''; prefs.wsKey = ''; savePrefs(); clearTimeout(pc.timer);
    const ws = pc.ws; pc.ws = null; pc.machines.clear(); pc.online = false; if (ws) ws.close();
    failPending('Disconnected.'); setPc('off', 'No machines yet');
  }
  function machineGone(aid) {
    const m = pc.machines.get(aid); if (m) m.online = false; paintAiAvail(); syncSlots();
    failPending(`${m && m.host ? m.host : 'A machine'} went offline during the run.`, aid);
    pc.online = onlineMachines().length > 0;
    if (pc.online) setPc('ready', machinesNote()); else setPc('error', OFFLINE);
  }
  function onPcMessage(raw) {
    if (raw === 'pong') return;
    let m; try { m = JSON.parse(raw); } catch { return; }
    const h = m.id != null ? pc.pending.get(m.id) : null;
    const aid = m.aid || 'main';
    if (m.t === 'welcome') {
      for (const a of m.agents || []) if (!pc.machines.has(a)) pc.machines.set(a, { aid: a, online: true });
      if (!m.agent) { setPc('error', pc.machines.size ? OFFLINE : 'Waiting for a machine to join…'); pc.waiters.splice(0).forEach((w) => w(false)); }
      else try { pc.ws.send(JSON.stringify({ t: 'hello' })); } catch { /* closed */ }
    } else if (m.t === 'agent') {
      if (m.on) { const old = pc.machines.get(aid) || { aid }; old.online = true; pc.machines.set(aid, old); }
      else machineGone(aid);
    } else if (m.t === 'hello') {
      pc.machines.set(aid, { ...m, aid, online: true }); pc.online = true; setPc('ready', machinesNote()); paintAiAvail(); syncSlots();
      if (route.view === 'repos' && typeof git !== 'undefined') git.refreshMachines();
      pc.waiters.splice(0).forEach((w) => w(true));
      paintCompute();
    } else if (m.t === 'out' && h && h.out) {
      if (m.kind === 'stream') h.out({ kind: 'stream', name: m.name, text: m.text });
      else if (m.kind === 'image') h.out({ kind: 'image', png: m.png });
      else if (m.kind === 'result') h.out({ kind: 'result', text: m.text });
      else if (m.kind === 'error') h.out({ kind: 'error', text: stripAnsi(m.text) });
    } else if (m.t === 'done' && h) { pc.pending.delete(m.id); h.finish(!!m.ok); }
    else if ((m.t === 'complete' || m.t === 'llm' || m.t === 'put' || m.t === 'take' || m.t === 'taskdone' || m.t === 'gitres') && h) { pc.pending.delete(m.id); h.finish(m); }
    else if (m.t === 'paused') showPaused({ ...m, host: (pc.machines.get(aid) || {}).host, send: (cmd) => pcSend({ t: 'dbg', cmd: ['', 'continue', 'step', 'stop'][cmd] }, null, aid) });
    else if (m.t === 'map') { // a cell running on a machine called pocnote.map
      const show = machineShow.get(aid) || (() => {});
      clusterRun(m, show).then((r) => pcSend({ t: 'mapres', id: m.id, ...r }, null, aid));
    }
    else if (m.t === 'error') {
      if (h) { pc.pending.delete(m.id); h.out && h.out({ kind: 'error', text: m.text }); h.finish(false); }
      if (/offline/i.test(m.text || '')) { if (m.aid) machineGone(m.aid); else { pc.online = false; setPc('error', OFFLINE); } }
    }
  }
  // Wait until at least one machine has said hello (or give up with a clear message).
  async function pcReady(ms = 8000) {
    if (!CODE_OK.test(prefs.pcCode || '')) throw new Error('No machines are connected. Open Where code runs > Add a machine and run the command it shows.');
    if (pc.ws && pc.ws.readyState === 1 && onlineMachines().length) return;
    pcOpen();
    const ok = await new Promise((res) => { pc.waiters.push(res); setTimeout(() => res(false), ms); });
    if (!ok && !onlineMachines().length) throw new Error(pc.state === 'error' ? pc.note : OFFLINE);
  }
  function pcSend(msg, handler, aid) {
    const id = uid(); if (handler) { handler.aid = aid; pc.pending.set(id, handler); }
    try { pc.ws.send(JSON.stringify({ ...msg, id, ...(aid ? { to: aid } : {}) })); } catch { pc.pending.delete(id); handler && handler.finish(false); }
    return id;
  }
  const pcCall = (msg, aid, ms = 120000) => new Promise((resolve) => {
    const id = pcSend(msg, { finish: (m) => { clearTimeout(t); resolve(m || null); } }, aid);
    const t = setTimeout(() => { pc.pending.delete(id); resolve(null); }, ms);
  });
  const runPc = (code, out, aid, debug) => new Promise((resolve) => { pcSend({ t: 'run', code, ...(debug ? { debug } : {}) }, { out, finish: resolve }, aid); });
  // A workspace: a code plus a key. Every machine started with the join command joins it.
  const WS_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const KEY_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const rnd = (n, chars) => [...crypto.getRandomValues(new Uint8Array(n))].map((x) => chars[x % chars.length]).join('');
  function newWorkspace() {
    pcForget(); prefs.pcCode = rnd(10, WS_CHARS); prefs.wsKey = rnd(32, KEY_CHARS); savePrefs(); pcOpen();
  }
  const joinCmd = () => `${AGENT_CMD} ${prefs.pcCode}.${prefs.wsKey}`;
  function completePcAt(tok) {
    if (!pc.ws || pc.ws.readyState !== 1 || !pc.online) return Promise.resolve(null);
    return new Promise((resolve) => {
      const id = pcSend({ t: 'complete', tok }, { finish: (m) => { clearTimeout(t); resolve(m && m.items ? m.items : null); } });
      const t = setTimeout(() => { pc.pending.delete(id); resolve(null); }, 700);
    });
  }
  function pcChat(body, aid) {
    return new Promise((resolve, reject) => {
      const id = pcSend({ t: 'llm', body }, { finish: (m) => { clearTimeout(t); if (!m || m.error) reject(new Error((m && m.error) || 'Your machine did not answer.')); else resolve(m.json); } }, aid);
      const t = setTimeout(() => { pc.pending.delete(id); reject(new Error('Your AI model took too long to answer.')); }, 120000);
    });
  }
  function friendly(err) { return (err && err.message) || String(err); }

  // ----- Kaggle: batch jobs with your own Kaggle token, kept in this browser -----
  const kg = { busy: false, error: '' };
  let kaggleLock = Promise.resolve();
  function kaggleAuth() {
    const t = (prefs.kaggleToken || '').trim(); if (!t) return '';
    if (t.startsWith('{')) { try { const j = JSON.parse(t); return `Basic ${btoa(`${j.username}:${j.key}`)}`; } catch { return ''; } }
    return `Bearer ${t}`;
  }
  async function kaggle(call, body) {
    const auth = kaggleAuth(); if (!auth) throw new Error('Connect Kaggle first: Where code runs > Kaggle.');
    let r; try { r = await fetch(`${RELAY}/kaggle/${call}`, { method: 'POST', headers: { Authorization: auth, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); } catch { throw relayDown(); }
    const j = await r.json().catch(() => ({}));
    const e = j.error && typeof j.error === 'object' ? j.error : j; // Kaggle answers {"error": {"code", "message", "status"}}
    const bad = r.status === 401 || r.status === 403 || (call.endsWith('/IntrospectToken') && (r.status === 400 || r.status === 404));
    if (bad) throw new Error('Kaggle did not accept this token. Create a new token in your Kaggle settings and connect again.');
    if (!r.ok || (e.code && e.code >= 400)) throw new Error(`Kaggle: ${e.message || (typeof j.error === 'string' ? j.error : '') || `error ${r.status}`}`);
    return j;
  }
  async function kaggleConnect(token) {
    prefs.kaggleToken = token.trim(); prefs.kaggleUser = '';
    kg.busy = true; kg.error = ''; paintCompute();
    try {
      if (prefs.kaggleToken.startsWith('{')) { // an older kaggle.json: {"username": ..., "key": ...}
        const j = JSON.parse(prefs.kaggleToken); if (!j.username || !j.key) throw new Error('That kaggle.json has no username or key.');
        await kaggle('kernels.KernelsApiService/GetKernelSessionStatus', { userName: j.username, kernelSlug: 'pocnote-runs' }).catch((e) => { if (/did not accept/.test(e.message)) throw e; });
        prefs.kaggleUser = j.username;
      } else {
        const j = await kaggle('security.OAuthService/IntrospectToken', { token: prefs.kaggleToken });
        if (!j.active || !j.username) throw new Error('Kaggle says this token is not active. Create a new one and try again.');
        prefs.kaggleUser = j.username;
      }
    } catch (err) { prefs.kaggleToken = ''; kg.error = friendly(err); }
    kg.busy = false; savePrefs(); paintCompute(); paintRuntime();
  }
  const PY_PRELUDE = `import os as _pk_os, warnings as _pk_w
_pk_os.environ['MPLBACKEND'] = 'Agg'
_pk_w.filterwarnings('ignore', message='.*non-interactive.*')
try:
    import matplotlib as _pk_mpl
    _pk_mpl.use('Agg')
except Exception:
    pass
def __pikko_figs():
    import sys, io, base64
    if 'matplotlib.pyplot' not in sys.modules:
        return
    import matplotlib.pyplot as plt
    for n in plt.get_fignums():
        b = io.BytesIO()
        plt.figure(n).savefig(b, format='png', dpi=80, bbox_inches='tight')
        print('<<PIKKO_IMG:' + base64.b64encode(b.getvalue()).decode() + '>>')
    plt.close('all')
`;
  const IMG_RE = /<<PIKKO_IMG:([A-Za-z0-9+/=]+)>>\r?\n?/g;
  const splitImages = (s) => { const imgs = []; const text = String(s || '').replace(IMG_RE, (_, b) => { imgs.push(b); return ''; }); return [text, imgs]; };
  function readKaggleLog(log) {
    let so = '', se = '';
    try { for (const r of JSON.parse(log || '[]')) { if (r.stream_name === 'stderr') se += r.data || ''; else so += r.data || ''; } }
    catch { so = String(log || ''); }
    return [so, stripAnsi(se)];
  }
  const CELL_MARK = '<<PIKKO_CELL>>';
  function runKaggle(c, out, show) {
    const job = kaggleLock.then(() => kaggleJob(c, out, show)); kaggleLock = job.catch(() => {}); // one job at a time: they share one Kaggle notebook
    return job;
  }
  async function kaggleJob(c, out, show) {
    if (!prefs.kaggleUser) throw new Error('Kaggle is not connected. Open Where code runs > Kaggle and paste your Kaggle token.');
    const nb = cur().nb; const i = nb.cells.indexOf(c);
    const before = nb.cells.slice(0, i).filter((k) => k.type === 'code' && k.src.trim()).map((k) => k.src);
    // charts from the cells above are closed, so only this cell's charts come back
    const code = [...before, `import sys as _pk_s\nif 'matplotlib.pyplot' in _pk_s.modules: _pk_s.modules['matplotlib.pyplot'].close('all')\nprint(${JSON.stringify(CELL_MARK)})`, c.src].join('\n\n');
    const mark = `<<PIKKO_RUN:${uid()}>>`; // tells this run's log apart from an earlier one
    const user = prefs.kaggleUser; const kslug = 'pocnote-runs';
    show('Sending to Kaggle…');
    const s = await kaggle('kernels.KernelsApiService/SaveKernel', { slug: `${user}/${kslug}`, newTitle: kslug, text: `print('${mark}')\n${PY_PRELUDE}\n${code}\n__pikko_figs()\n`,
      language: 'python', kernelType: 'script', isPrivate: true, enableGpu: !!nb.gpu, enableTpu: false, enableInternet: true,
      datasetDataSources: [], competitionDataSources: [], kernelDataSources: [], modelDataSources: [], categoryIds: [] });
    if (s.error) throw new Error(`Kaggle: ${s.error}`);
    const url = s.url ? (/^https?:/.test(s.url) ? s.url : `https://www.kaggle.com${s.url.startsWith('/') ? '' : '/'}${s.url}`) : `https://www.kaggle.com/code/${user}/${kslug}`;
    const t0 = Date.now();
    while (Date.now() - t0 < 70 * 60000) {
      await sleep(4000);
      let st; try { st = await kaggle('kernels.KernelsApiService/GetKernelSessionStatus', { userName: user, kernelSlug: kslug }); } catch (err) { if (/did not accept/.test(err.message)) throw err; continue; }
      const word = String(st.status || '').toLowerCase();
      if (!/complete|error|cancel/.test(word)) { show(`${/running/.test(word) ? 'Running on Kaggle' : 'Waiting for a Kaggle machine'}… ${clock((Date.now() - t0) / 1000)}`); continue; }
      const o = await kaggle('kernels.KernelsApiService/ListKernelSessionOutput', { userName: user, kernelSlug: kslug });
      let [so, se] = readKaggleLog(o.log);
      if (!so.includes(mark)) continue; // still the previous run's result
      show('');
      so = so.replace(`${mark}\n`, '');
      const m = so.indexOf(CELL_MARK); if (m >= 0) so = so.slice(m + CELL_MARK.length).replace(/^\r?\n/, '');
      const [text, imgs] = splitImages(so);
      if (text) out({ kind: 'stream', name: 'stdout', text });
      imgs.forEach((png) => out({ kind: 'image', png }));
      if (!/complete/.test(word)) { out({ kind: 'error', text: `Kaggle: the job ended with an error.${se ? `\n\n${se.slice(-4000)}` : st.failureMessage ? `\n\n${st.failureMessage}` : ''}\n\nOpen it on Kaggle: ${url}` }); return false; }
      return true;
    }
    throw new Error(`Kaggle: the job took longer than 70 minutes. Check it on Kaggle: ${url}`);
  }

  // ----- Colab: Google's official Colab API, with your own Google sign-in -----
  // Google sign-in needs pocnote's own Google OAuth client. Until it is set, Colab says so plainly.
  const GOOGLE_CLIENT_ID = '';
  const colab = { token: '', exp: 0, rt: '', acc: '', ready: new Set(), tier: '', busy: false, error: '', seq: 0 };
  const colabSignedIn = () => !!colab.token && Date.now() < colab.exp;
  const testToken = () => (/^http:\/\/127\.0\.0\.1/.test(RELAY) ? store.get('pnb.testGoogleToken', '') : '');
  async function googleToken(interactive) {
    if (colabSignedIn()) return colab.token;
    const t = testToken(); if (t) { colab.token = t; colab.exp = Date.now() + 3000e3; return t; }
    if (!GOOGLE_CLIENT_ID) throw new Error('Colab sign-in is not switched on in this version of pocnote yet. Use your computer or Kaggle for now.');
    if (!interactive) throw new Error('Sign in to Google first: Where code runs > Google Colab.');
    await loadScript('https://accounts.google.com/gsi/client');
    return new Promise((resolve, reject) => {
      const client = google.accounts.oauth2.initTokenClient({ client_id: GOOGLE_CLIENT_ID, scope: 'https://www.googleapis.com/auth/colaboratory',
        callback: (r) => { if (r.error || !r.access_token) { reject(new Error('Google sign-in was cancelled.')); return; }
          colab.token = r.access_token; colab.exp = Date.now() + (Number(r.expires_in || 3600) - 60) * 1000; resolve(colab.token); },
        error_callback: () => reject(new Error('Google sign-in was closed before it finished.')) });
      client.requestAccessToken({ prompt: '' });
    });
  }
  async function mcp(tool, args) {
    const tok = await googleToken(false);
    let r; try {
      r = await fetch(`${RELAY}/colab`, { method: 'POST', headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
        body: JSON.stringify({ jsonrpc: '2.0', id: ++colab.seq, method: 'tools/call', params: { name: tool, arguments: args } }) });
    } catch { throw new Error('UNAVAILABLE: cannot reach the pocnote relay'); }
    const raw = await r.text();
    if (r.status === 401) { colab.token = ''; throw new Error('Colab: your Google sign-in expired. Sign in again.'); }
    if (r.status === 403) throw new Error(`PERMISSION_DENIED: ${raw.slice(0, 300)}`);
    let msg = null;
    if ((r.headers.get('content-type') || '').includes('event-stream')) {
      for (const line of raw.split('\n')) if (line.startsWith('data:')) { try { const m = JSON.parse(line.slice(5).trim()); if (m.result || m.error) msg = m; } catch { /* partial */ } }
    } else { try { msg = JSON.parse(raw); } catch { /* not JSON */ } }
    if (!msg) throw new Error(`UNAVAILABLE: unexpected answer from Colab (HTTP ${r.status})`);
    if (msg.error) throw new Error(String(msg.error.message || 'Colab error'));
    const res = msg.result || {}; const text = (res.content || []).map((x) => x.text || '').join('');
    if (res.isError) throw new Error(text);
    if (res.structuredContent) return res.structuredContent;
    try { return JSON.parse(text) || {}; } catch { return {}; }
  }
  function friendlyColab(err) {
    const m = friendly(err);
    if (/^Colab/.test(m)) return m;
    if (/PERMISSION_DENIED|SERVICE_DISABLED|has not been used/.test(m)) return `Colab: Google refused the request. Your account may not have Colab API access yet. Details: ${m}`;
    if (/FAILED_PRECONDITION/.test(m)) return `Colab: that runtime is not available to your account right now (no free capacity, quota used up, or too many runtimes). Try CPU, or try later. Details: ${m}`;
    if (/RESOURCE_EXHAUSTED/.test(m)) return 'Colab: too many requests just now. Wait a moment and run again.';
    return `Colab: ${m}`;
  }
  const retryable = (e) => /DEADLINE_EXCEEDED|UNAVAILABLE/.test(friendly(e));
  const uuid4 = () => (crypto.randomUUID ? crypto.randomUUID() : `${uid()}-${uid()}`);
  async function colabRuntime(acc) {
    if (colab.rt && colab.acc === acc) return colab.rt;
    const l = await mcp('list_runtimes', {});
    const found = (l.runtimes || []).find((r) => String((r.runtimeSpec || {}).accelerator) === acc);
    if (found) { colab.rt = found.name; colab.acc = acc; return found.name; }
    const spec = acc === 'NONE' ? { variant: 'VARIANT_CPU', accelerator: 'NONE', shape: 'SHAPE_STANDARD' } : { variant: 'VARIANT_GPU', accelerator: acc, shape: 'SHAPE_STANDARD' };
    const args = { requestId: uuid4(), runtime: { runtimeSpec: spec } }; let r, err;
    for (let i = 0; i < 4; i++) { try { r = await mcp('create_runtime', args); err = null; break; } catch (e) { err = e; if (!retryable(e)) break; } }
    if (err) throw err;
    colab.rt = r.name; colab.acc = acc; colab.ready = new Set(); return r.name;
  }
  async function colabExec(session, code) {
    const args = { code, session, executionId: uuid4() }; let err;
    for (let i = 0; i < 12; i++) { try { return await mcp('execute_code', args); } catch (e) { err = e; if (!retryable(e)) throw e; await sleep((i + 1) * 1000); } }
    throw err;
  }
  async function runColab(c, out, show) {
    const nb = cur().nb; const acc = nb.gpu ? 'T4' : 'NONE';
    const sid = `pikko-${(nb.id.toLowerCase().replace(/[^a-z0-9-]/g, '') || 'default').slice(0, 40)}`;
    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        if (!colab.rt || colab.acc !== acc) show(`Starting a Colab ${nb.gpu ? 'T4 GPU' : 'CPU'} runtime. The first run can take a minute…`); else show('Running on Colab…');
        const rt = await colabRuntime(acc); const sess = `${rt}/sessions/${sid}`;
        let r;
        try {
          if (!colab.ready.has(sess)) { await colabExec(sess, PY_PRELUDE); colab.ready.add(sess); }
          show('Running on Colab…');
          r = await colabExec(sess, c.src);
        } catch (e) { if (/NOT_FOUND/.test(friendly(e)) && attempt === 0) { colab.rt = ''; colab.ready = new Set(); continue; } throw e; }
        show('');
        let [stdout, imgs] = splitImages(r.stdout);
        try { const f = await colabExec(sess, '__pikko_figs()'); imgs = imgs.concat(splitImages(f.stdout)[1]); } catch { /* charts are a bonus */ }
        if (stdout) out({ kind: 'stream', name: 'stdout', text: stdout });
        if (r.stderr) out({ kind: 'stream', name: 'stderr', text: r.stderr });
        imgs.forEach((png) => out({ kind: 'image', png }));
        if (r.result) out({ kind: 'result', text: r.result });
        if (r.outputTruncated) out({ kind: 'stream', name: 'stderr', text: '(Colab cut this output short.)\n' });
        const e = r.executionError;
        if (e && Object.keys(e).length) { out({ kind: 'error', text: stripAnsi((e.traceback || []).join('\n')) || `${e.name}: ${e.value}` }); return false; }
        return true;
      }
      throw new Error('Colab: the runtime stopped. Run the cell again to start a new one.');
    } catch (err) { show(''); throw new Error(friendlyColab(err)); }
  }
  async function colabSignIn() {
    colab.busy = true; colab.error = ''; paintCompute();
    try { await googleToken(true); const s = await mcp('get_subscription', {}); colab.tier = String(s.tier || ''); }
    catch (err) { colab.error = friendlyColab(err); }
    colab.busy = false; paintCompute(); paintRuntime();
  }
  async function colabStop() {
    const rt = colab.rt; colab.rt = ''; colab.ready = new Set();
    if (rt) { try { await mcp('delete_runtime', { name: rt, allowMissing: true }); } catch (err) { toast(friendlyColab(err), 6000); return; } }
    toast('Colab runtime stopped. The next Colab run starts a new one.'); paintCompute();
  }
  const cloudState = (k) => (k === 'kaggle' ? (kg.busy ? 'busy' : prefs.kaggleUser ? 'ready' : kg.error ? 'error' : 'off')
    : colab.busy ? 'busy' : colabSignedIn() ? 'ready' : colab.error ? 'error' : 'off');

  // ---------- phone kernel (Pyodide in a worker) ----------
  let worker, phoneReady = false, phoneState = 'busy', phoneInfo = '';
  const phoneRuns = new Map();
  function startWorker() {
    phoneReady = false; phoneState = 'busy'; phoneInfo = 'Loading Python…'; paintRuntime();
    try { worker = new Worker('pyworker.js'); } catch (err) { phoneState = 'error'; phoneInfo = String(err); paintRuntime(); return; }
    dbg.shared = null;
    if (self.crossOriginIsolated && typeof SharedArrayBuffer === 'function') { dbg.shared = new Int32Array(new SharedArrayBuffer(4)); worker.postMessage({ type: 'dbgbuf', buf: dbg.shared.buffer }); }
    worker.onmessage = (e) => {
      const m = e.data; const run = phoneRuns.get(m.id);
      if (m.type === 'ready') { syncSlots(); phoneReady = true; phoneState = 'ready'; phoneInfo = `Python ${m.python} (Pyodide ${m.version}), running in this browser`; paintRuntime(); }
      else if (m.type === 'failed') { phoneState = 'error'; phoneInfo = `Could not load: ${m.text}`; paintRuntime(); }
      else if (m.type === 'completions') { const f = compWaits.get(m.id); if (f) f(m.items.map(([name, kind]) => ({ name, kind }))); }
      else if (m.type === 'reply') { const f = workerWaits.get(m.id); if (f) { workerWaits.delete(m.id); f(m.res); } }
      else if (m.type === 'paused') showPaused({ ...m, send: (cmd) => { Atomics.store(dbg.shared, 0, cmd); Atomics.notify(dbg.shared, 0); } });
      else if (m.type === 'map') { const r0 = phoneRuns.get(m.run); clusterRun(m, (r0 && r0.show) || (() => {})).then((res) => worker.postMessage({ type: 'mapres', id: m.id, res })); }
      else if (!run) return;
      else if (m.type === 'stream') run.out({ kind: 'stream', name: m.name, text: m.text });
      else if (m.type === 'result') run.out({ kind: 'result', text: m.text });
      else if (m.type === 'image') run.out({ kind: 'image', png: m.png });
      else if (m.type === 'error') run.out({ kind: 'error', text: m.text });
      else if (m.type === 'done') { phoneRuns.delete(m.id); run.resolve(m); }
    };
  }
  const runPhone = (code, out, show, debug) => new Promise((resolve) => {
    if (debug && !dbg.shared) throw new Error('This browser cannot pause Python. Use a recent Chrome, Edge, Firefox or Safari, or debug on one of your machines.');
    const id = uid(); phoneRuns.set(id, { out, resolve, show }); worker.postMessage({ type: 'run', id, code, ...(debug ? { debug } : {}) });
  });

  // ---------- runtime chip + compute sheet ----------
  function paintRuntime() {
    const nb = cur().nb; if (!nb || $('runtime').hidden) return;
    const rt = nb.runtime || 'auto';
    const st = rt === 'pc' ? pc.state : rt === 'colab' || rt === 'kaggle' ? cloudState(rt) : phoneState;
    const n = onlineMachines().length;
    $('rtName').textContent = rt === 'auto' ? (n ? `Auto · ${n + 1} devices` : 'Auto') : RT[rt]; $('rtDot').dataset.s = st;
    if (!$('sheet').hidden && $('panel').querySelector('#computeSheet')) paintCompute();
  }
  $('runtime').addEventListener('click', () => openCompute());
  function openCompute() {
    openSheet('<div id="computeSheet"></div>', () => paintCompute());
    if (prefs.pcCode) pcOpen();
  }
  function paintCompute() {
    const host = $('panel').querySelector('#computeSheet'); if (!host) return;
    const nb = cur().nb; const sel = nb ? nb.runtime || 'auto' : 'auto';
    const word = { ready: 'Ready', busy: 'Connecting', error: 'Offline', off: 'Not set up' };
    const pill = (st, txt) => `<span class="pill" data-s="${st}"><i class="dot" data-s="${st}"></i>${esc(txt || word[st])}</span>`;
    const row = (rt, title, line, st, txt) => `<button class="opt" data-rt="${rt}" aria-checked="${sel === rt}"><span class="grow"><b>${title}</b><small>${line}</small></span>${pill(st, txt)}</button>`;
    const gpu = `<div class="set"><span>Use a GPU</span><button class="switch" id="cGpu" role="switch" aria-checked="${!!(nb && nb.gpu)}" aria-label="Use a GPU"></button></div>`;
    if (!prefs.pcCode) { prefs.pcCode = rnd(10, WS_CHARS); prefs.wsKey = rnd(32, KEY_CHARS); savePrefs(); setTimeout(pcOpen, 0); } // every app gets a workspace, so the join command is ready
    const ms = [...pc.machines.values()].filter((m) => m.host);
    const legacy = !!prefs.pcCode && !prefs.wsKey;
    const on = onlineMachines();
    const ram = on.reduce((a, m) => a + (m.ram || 0), 0); const gpuN = on.reduce((a, m) => a + ((m.gpus || []).length), 0);
    const poolHtml = on.length ? `<div class="pool"><div class="pstats"><span><b>${on.length}</b> machine${on.length === 1 ? '' : 's'}</span><span><b>${poolCores()}</b> CPU cores</span><span><b>${GB(ram) || '?'}</b> memory</span><span><b>${gpuN}</b> GPU${gpuN === 1 ? '' : 's'}</span></div>
      <details class="howto"><summary>Use every core at once</summary>
        <pre class="code cm-s-pnb" id="poolEx"></pre>
        <p class="dim">pocnote.map splits the items into parts and runs them on every CPU core of every machine here, then returns the results in order. Each machine holds only its own parts, so the pool's memory adds up. If a machine goes offline, its parts run again on another.</p>
      </details></div>` : '';
    const machinesHtml = `${poolHtml}<div class="mlist">
        <div class="mrow"><span class="grow"><b>${esc(LOCAL[1])}</b><small>${esc(phoneInfo || 'Python in the browser')}. Runs first, works offline.</small></span>${pill(phoneState)}</div>
        ${ms.map((m) => `<div class="mrow"><span class="grow"><b>${esc(m.host)}</b><small>${esc(machineLine(m))}</small></span>${pill(m.online ? 'ready' : 'error', m.online ? 'Online' : 'Offline')}</div>`).join('')}
      </div>
      <details class="howto addm"${ms.length ? '' : ' open'}><summary>${ms.length ? 'Add another machine' : 'Add a computer or GPU machine'}</summary>
        ${legacy ? `<p>This notebook is linked with a pairing code, which holds one machine. <button class="btn sm" id="cNewWs">Make a workspace for many machines</button></p>` : `
        <p>Run this on the machine, in any terminal. It joins your workspace by itself: nothing to type back here. It works on your PC, a lab server, or a rented GPU machine (RunPod, Nebius, Lambda, Vast and others).</p>
        <div class="cmd"><code id="cCmd">${esc(prefs.wsKey ? joinCmd() : '')}</code><button class="btn sm" id="cCopyCmd">Copy</button></div>
        <small>Needs Python 3.8 or newer. On Windows, if <code>python</code> is not found, use <code>py</code>. Keep this command private: it lets a machine join your workspace.</small>
        <p><b>For a computer lab:</b> download a starter file, put it on each PC (or a shared drive) and double-click it. Every PC joins this workspace.</p>
        <div class="prow"><button class="btn sm" id="cLabWin">Windows file (.cmd)</button><button class="btn sm" id="cLabNix">Mac and Linux file (.sh)</button></div>`}
        <details class="howto"><summary>Have a pairing code instead?</summary>
          <div class="pair"><input id="cCode" value="${esc(legacy ? niceCode(prefs.pcCode) : '')}" placeholder="ABCDE-FGHJK" maxlength="12" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Pairing code"><button class="btn primary" id="cPair">Connect</button></div></details>
        ${prefs.pcCode ? `<div class="prow"><button class="btn" id="cPcRestart">Restart Python on machines</button><button class="btn" id="cPcForget">${legacy ? 'Forget this computer' : 'Leave this workspace'}</button></div>` : ''}
        ${prefs.pcCode && DEVICE === 'computer' ? `<div class="phonebox"><div id="qr" aria-label="QR code for your phone"></div><p><b>Use these machines from your phone.</b> Scan with the phone camera to open pocnote linked to them.</p></div>` : ''}
      </details>`;
    let kgPanel = '';
    if (sel === 'kaggle') {
      kgPanel = prefs.kaggleUser
        ? `<div class="conn"><b>Connected as ${esc(prefs.kaggleUser)}</b><span>Each run is a fresh Kaggle job and takes a minute or two to start. pocnote sends the code cells above with it and shows only this cell's output.</span></div>${gpu}<small class="dim">GPUs and internet in Kaggle jobs need a phone-verified Kaggle account (Kaggle settings, Phone verification). Kaggle gives about 30 GPU hours a week.</small>
          <div class="prow"><button class="btn" id="cKgForget">Disconnect Kaggle</button></div>`
        : `<ol class="steps">
          <li><b>Create a token on Kaggle</b><div class="prow"><a class="btn" href="https://www.kaggle.com/settings" target="_blank" rel="noopener">Open Kaggle settings</a></div>
            <small>Under <b>API</b>, choose <b>Generate New Token</b> and copy it.</small></li>
          <li><b>Paste it here</b><div class="pair"><input id="cKgTok" type="password" placeholder="KGAT_…" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Kaggle token"><button class="btn primary" id="cKgGo">${kg.busy ? 'Checking…' : 'Connect'}</button></div>
            <small>The token stays in this browser. Auto uses Kaggle only when a cell needs a GPU and none of your machines has one.</small></li></ol>
          ${kg.error ? `<p class="note" data-s="error">${esc(kg.error)}</p>` : ''}`;
    }
    let coPanel = '';
    if (sel === 'colab') {
      const can = !!GOOGLE_CLIENT_ID || !!testToken();
      coPanel = !can
        ? '<p class="note">Colab needs Google sign-in, which is not switched on in this version of pocnote yet. Use your machines or Kaggle for now.</p>'
        : colabSignedIn()
          ? `<div class="conn"><b>Signed in to Google</b><span>${colab.tier ? `Colab plan: ${esc(colab.tier.replace(/^SUBSCRIPTION_TIER_/, '').toLowerCase())}. ` : ''}Each notebook gets its own Colab session, so variables carry between cells.</span></div>${gpu}
            <div class="prow">${colab.rt ? '<button class="btn" id="cCoStop">Stop Colab runtime</button>' : ''}<button class="btn" id="cCoOut">Sign out</button></div>`
          : `<div class="prow"><button class="btn primary" id="cCoIn">${colab.busy ? 'Signing in…' : 'Sign in with Google'}</button></div>
            <small class="dim">Uses Google's official Colab API. Your Colab plan's limits apply.</small>
            ${colab.error ? `<p class="note" data-s="error">${esc(colab.error)}</p>` : ''}`;
    }
    const online = onlineMachines().length;
    // keep what the user opened: the sheet redraws when machines come and go
    const wasOpen = new Map([...host.querySelectorAll('details')].map((d) => [d.querySelector('summary')?.textContent, d.open]));
    const typing = host.contains(document.activeElement) && document.activeElement.id ? { id: document.activeElement.id, v: document.activeElement.value } : null;
    host.innerHTML = `<h2>Where code runs</h2>
      ${row('auto', 'Auto <span class="rec">Recommended</span>', `Each cell runs ${DEVICE === 'computer' ? 'in this browser' : `on this ${DEVICE}`} first, and moves to a machine when it needs a GPU, a package or more memory. Its variables go with it.`, online ? 'ready' : phoneState, online ? `${online + 1} devices` : 'Ready')}
      <div class="pcbox mbox">${machinesHtml}</div>
      <details class="howto adv"${sel !== 'auto' ? ' open' : ''}><summary>Choose one place instead</summary>
      ${row('phone', `Only ${LOCAL[1].toLowerCase()}`, 'Never leaves this device.', phoneState)}
      ${row('pc', 'Only my machines', 'The best online machine runs every cell.', pc.state)}
      ${row('kaggle', 'Kaggle', 'Free GPUs for long jobs, run as batch jobs.', cloudState('kaggle'))}${sel === 'kaggle' ? `<div class="pcbox">${kgPanel}</div>` : ''}
      ${row('colab', 'Google Colab', 'Google’s machines; variables carry between cells.', cloudState('colab'))}${sel === 'colab' ? `<div class="pcbox">${coPanel}</div>` : ''}
      ${sel !== 'kaggle' ? `<details class="howto"><summary>Kaggle for GPU cells</summary><p>Connect Kaggle and Auto uses it when a cell needs a GPU and no machine has one.</p><button class="btn" data-rt="kaggle">Set up Kaggle</button></details>` : ''}
      </details>
      <details class="howto adv"><summary>More</summary>
      <div class="set"><span>Restart Python ${DEVICE === 'computer' ? 'in this browser' : `on this ${DEVICE}`}</span><button class="btn sm" id="cRestart">Restart</button></div>
      <div class="set"><span>Log run timings (never code)</span><button class="switch" id="cLog" role="switch" aria-checked="${prefs.logging}" aria-label="Log runs"></button></div>
      ${runLog.length ? `<p style="margin-top:8px">${plural(runLog.length, 'run')} logged on this ${DEVICE === 'computer' ? 'browser' : DEVICE}.</p><div class="prow"><button class="btn" id="cCopy">Copy log</button><button class="btn" id="cClear">Clear</button></div>` : ''}</details>`;
    host.querySelectorAll('details').forEach((d) => { const k = d.querySelector('summary')?.textContent; if (wasOpen.has(k)) d.open = wasOpen.get(k); });
    if (typing) { const el = host.querySelector(`#${typing.id}`); if (el) { if (typing.v != null && 'value' in el) el.value = typing.v; el.focus(); } }
    const q = (id) => host.querySelector(id);
    host.querySelectorAll('[data-rt]').forEach((b) => b.addEventListener('click', () => {
      if (!nb) return; nb.runtime = b.dataset.rt; touch(cur().p, nb); paintRuntime(); paintCompute(); paintCells();
      if (prefs.pcCode) pcOpen();
    }));
    const pair = () => {
      const code = normCode(q('#cCode').value);
      if (!CODE_OK.test(code)) { toast('A pairing code has 10 letters and numbers, like ABCDE-FGHJK.'); return; }
      if (prefs.pcCode !== code || prefs.wsKey) { pcForget(); prefs.pcCode = code; savePrefs(); }
      pcOpen(); paintCompute();
    };
    q('#cPair')?.addEventListener('click', pair);
    q('#cCode')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') pair(); });
    q('#cCopyCmd')?.addEventListener('click', async () => { try { await navigator.clipboard.writeText(joinCmd()); toast('Copied. Paste it into a terminal on the machine. It shows up here when it joins.'); } catch { toast('The browser blocked copying. Select the command and copy it.'); } });
    const ex = q('#poolEx'); if (ex) CodeMirror.runMode('import pocnote\n\ndef work(x):\n    return sum(i * i for i in range(x))\n\nresults = await pocnote.map(work, range(10_000))', 'python', ex);
    const saveFile = (name, text) => window.pnbSaveFile(name, text);
    const inner = () => `-c "import urllib.request as u;exec(u.urlopen(u.Request('${location.origin}/pocnote.py',None,{'User-Agent':'pocnote'})).read())" ${prefs.pcCode}.${prefs.wsKey}`;
    q('#cLabWin')?.addEventListener('click', () => { saveFile('pocnote-lab.cmd', `@echo off\r\ntitle pocnote\r\nset PY=python\r\nwhere python >nul 2>nul || set PY=py\r\n%PY% ${inner()}\r\npause\r\n`); toast('Saved pocnote-lab.cmd. Double-click it on each lab PC.'); });
    q('#cLabNix')?.addEventListener('click', () => { saveFile('pocnote-lab.sh', `#!/bin/sh\n# Run with: sh pocnote-lab.sh\nPY=$(command -v python3 || command -v python)\nexec "$PY" ${inner()}\n`); toast('Saved pocnote-lab.sh. Run it with: sh pocnote-lab.sh'); });
    q('#cNewWs')?.addEventListener('click', () => { newWorkspace(); paintCompute(); toast('Workspace made. Run the new command on each machine, including the one you had.', 6000); });
    q('#cPcForget')?.addEventListener('click', () => { pcForget(); paintCompute(); });
    q('#cPcRestart')?.addEventListener('click', () => { const on = onlineMachines(); if (!on.length) { toast(OFFLINE, 5000); return; } on.forEach((m) => pcSend({ t: 'restart' }, null, m.aid)); places.clear(); toast('Python on your machines restarted. Their variables were cleared.'); });
    const kgGo = () => { const v = q('#cKgTok').value.trim(); if (!v) { toast('Paste your Kaggle token first.'); return; } kaggleConnect(v); };
    q('#cKgGo')?.addEventListener('click', kgGo);
    q('#cKgTok')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') kgGo(); });
    q('#cKgForget')?.addEventListener('click', () => { prefs.kaggleToken = ''; prefs.kaggleUser = ''; kg.error = ''; savePrefs(); paintCompute(); paintRuntime(); });
    q('#cCoIn')?.addEventListener('click', () => colabSignIn());
    q('#cCoOut')?.addEventListener('click', () => { colab.token = ''; colab.exp = 0; colab.rt = ''; colab.tier = ''; paintCompute(); paintRuntime(); });
    q('#cCoStop')?.addEventListener('click', () => colabStop());
    q('#cGpu')?.addEventListener('click', () => { if (!nb) return; nb.gpu = !nb.gpu; touch(cur().p, nb); paintCompute(); });
    const qr = q('#qr');
    if (qr) loadScript('https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js').then(() => {
      qr.textContent = ''; new QRCode(qr, { text: `${location.origin}${location.pathname}${prefs.wsKey ? `#ws=${prefs.pcCode}.${prefs.wsKey}` : `#pc=${prefs.pcCode}`}`, width: 148, height: 148, colorDark: '#000000', colorLight: '#ffffff' });
    }).catch(() => { qr.textContent = ''; });
    q('#cRestart').addEventListener('click', () => { worker && worker.terminate(); phoneRuns.clear(); startWorker(); toast('Python restarted. Its variables were cleared.'); });
    q('#cLog').addEventListener('click', (e) => { prefs.logging = !prefs.logging; savePrefs(); e.currentTarget.setAttribute('aria-checked', prefs.logging); });
    q('#cCopy')?.addEventListener('click', async () => { try { await navigator.clipboard.writeText(JSON.stringify(runLog, null, 1)); toast('Run log copied.'); } catch { toast('The browser blocked copying.'); } });
    q('#cClear')?.addEventListener('click', () => { runLog.length = 0; store.set('pnb.log', runLog); paintCompute(); });
  }

  // ---------- run log (opt-in, no code) ----------
  const runLog = store.get('pnb.log', []);
  async function logRun(entry) {
    if (!prefs.logging) return;
    const row = { t: new Date().toISOString(), ...entry, cores: navigator.hardwareConcurrency, memGB: navigator.deviceMemory, visible: document.visibilityState };
    try { const b = navigator.getBattery && await navigator.getBattery(); if (b) { row.battery = Math.round(b.level * 100); row.charging = b.charging; } } catch { /* not offered */ }
    const cn = navigator.connection; if (cn) Object.assign(row, { net: cn.effectiveType, downlinkMbps: cn.downlink, rttMs: cn.rtt, saveData: cn.saveData });
    runLog.push(row); if (runLog.length > 2000) runLog.splice(0, runLog.length - 2000);
    store.set('pnb.log', runLog);
  }

  // ---------- customise ----------
  function openCustomise() { openSheet('<div id="custSheet"></div>', () => paintCustomise()); }
  function paintCustomise() {
    const host = $('panel').querySelector('#custSheet'); if (!host) return;
    const seg = (key, opts) => `<span class="seg">${opts.map(([v, l]) => `<button data-k="${key}" data-v="${v}" aria-pressed="${prefs[key] === v}">${l}</button>`).join('')}</span>`;
    const sw = (key, label) => `<div class="set"><span>${label}</span><button class="switch" data-sw="${key}" role="switch" aria-checked="${!!prefs[key]}" aria-label="${label}"></button></div>`;
    const isTouch = DEVICE !== 'computer';
    const was = [...host.querySelectorAll('details')].map((d) => d.open);
    const aiWord = !prefs.ai ? 'Off' : aiReady() ? 'Ready' : 'Not set up';
    host.innerHTML = `<h2>Customise</h2>
      <div class="set"><span>Theme</span>${seg('ui', [['system', 'System'], ['light', 'Light'], ['black', 'Black']])}</div>
      <div class="set"><span>Code size</span><span class="stepper"><button id="kSmaller" aria-label="Smaller code">A−</button><b id="kSizeV">${prefs.code}</b><button id="kBigger" aria-label="Bigger code">A+</button></span></div>
      ${isTouch ? '' : `<div class="set"><span>Keys</span>${seg('keymap', [['default', 'Standard'], ['vim', 'Vim']])}</div>`}
      ${sw('complete', 'Suggest names as I type')}
      <details class="setrow"><summary><span>Fun</span><em>${[prefs.corgi && 'Corgi', prefs.kitty && 'Kitty', prefs.crab && 'Crab', prefs.power !== 'off' && prefs.power && 'Power'].filter(Boolean).join(', ') || 'Off'}</em></summary>
        ${sw('corgi', 'Corgi mode')}${sw('kitty', 'Kitty mode')}${sw('crab', 'Crab mode')}${sw('party', 'Celebrations')}
        <div class="set"><span>Power level</span>${seg('power', [['off', 'Off'], ['sparks', 'Sparks'], ['shake', 'Sparks + shake']])}</div>
        <small class="dim">Animals walk along the top bar now and then. Power level reacts as you type, with a combo counter.</small>
      </details>
      <details class="setrow"${prefs.ai && !aiReady() && prefs.aiVia === 'direct' && prefs.aiUrl ? ' open' : ''}><summary><span>AI</span><em>${esc(aiWord)}</em></summary><div id="aiSet">${aiSetupHtml()}</div></details>
      <details class="setrow"><summary><span>More</span><em></em></summary>
        <div class="set"><span>Accent</span><span class="swatches">${ACCENTS.map(([n, c]) => `<button data-accent="${c}" aria-label="${n}" aria-checked="${prefs.accent === c}" style="background:${c}"></button>`).join('')}</span></div>
        ${sw('lineNumbers', 'Line numbers')}${sw('wrap', 'Wrap long lines')}${sw('closeBrackets', 'Close brackets and quotes')}
        ${isTouch ? `<p style="margin-top:12px">Keys above the keyboard. Tap to add or remove.</p>
        <div class="keypick">${ALL_KEYS.map((k) => `<button data-key="${esc(k)}" aria-checked="${prefs.keys.includes(k)}">${esc(k)}</button>`).join('')}</div>
        <div class="set"><span>Hand</span>${seg('hand', [['right', 'Right'], ['left', 'Left']])}</div>${sw('haptics', 'Vibrate on tap')}` : ''}
        <div class="prow"><button class="btn" id="kReset">Reset to defaults</button></div>
      </details>`;
    if (was.length) host.querySelectorAll('details').forEach((d, i) => { if (i < was.length) d.open = was[i]; });
    bindAiSetup(host, paintCustomise);
    host.onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.k) { prefs[b.dataset.k] = b.dataset.v; }
      else if (b.dataset.sw) { prefs[b.dataset.sw] = !prefs[b.dataset.sw]; if (['corgi', 'kitty', 'crab'].includes(b.dataset.sw)) { fun.apply(); if (prefs[b.dataset.sw]) setTimeout(() => fun.walk(b.dataset.sw), 300); } }
      else if (b.dataset.accent) { prefs.accent = b.dataset.accent; }
      else if (b.dataset.key) {
        const k = b.dataset.key; prefs.keys = prefs.keys.includes(k) ? prefs.keys.filter((x) => x !== k) : ALL_KEYS.filter((x) => x === k || prefs.keys.includes(x));
      } else if (b.id === 'kReset') { Object.assign(prefs, { ...DEFAULTS, pcCode: prefs.pcCode, kaggleToken: prefs.kaggleToken, kaggleUser: prefs.kaggleUser, logging: prefs.logging, aiUrl: prefs.aiUrl, aiModel: prefs.aiModel, aiKey: prefs.aiKey, aiVia: prefs.aiVia }); }
      else return;
      const keymapChanged = b.dataset.k === 'keymap';
      savePrefs(); paintCustomise(); paintThemeBtn();
      if (keymapChanged && route.view === 'notebook' && openId) paintCells(false);
      if (keymapChanged && prefs.keymap === 'vim') loadVim().then(() => toast('Vim keys on. Shift+Esc leaves the editor.')).catch((err) => toast(friendly(err), 6000));
    };
    const size = (d) => { prefs.code = Math.max(12, Math.min(22, prefs.code + d)); host.querySelector('#kSizeV').textContent = prefs.code; savePrefs(); };
    host.querySelector('#kSmaller').onclick = (e) => { e.stopPropagation(); size(-1); };
    host.querySelector('#kBigger').onclick = (e) => { e.stopPropagation(); size(1); };
  }
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyPrefs);
  // Theme switch in the top bar: System, then Light, then Black (also in Customise).
  const THEME_ICON = { system: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/></svg>',
    light: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    black: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>' };
  const THEME_NAME = { system: 'Theme: same as device', light: 'Theme: light', black: 'Theme: black' };
  const paintThemeBtn = () => { const b = $('themeBtn'); b.innerHTML = THEME_ICON[prefs.ui] || THEME_ICON.system; b.title = THEME_NAME[prefs.ui]; b.setAttribute('aria-label', THEME_NAME[prefs.ui]); };
  $('themeBtn').addEventListener('click', () => { const o = ['system', 'light', 'black']; prefs.ui = o[(o.indexOf(prefs.ui) + 1) % 3]; savePrefs(); paintThemeBtn(); toast(THEME_NAME[prefs.ui].replace('Theme: ', 'Theme set to '), 1800); });
  paintThemeBtn();

  // ---------- editing dock: suggestion bar + key row ----------
  function setEditing(on) {
    document.body.classList.toggle('editing', on);
    requestAnimationFrame(() => document.documentElement.style.setProperty('--dockh', `${on ? $('dock').offsetHeight : 0}px`));
  }
  function renderKeys() {
    $('keys').innerHTML = prefs.keys.map((k) => `<button data-k="${esc(k)}" aria-label="${esc(k)}">${esc(k)}</button>`).join('');
  }
  $('keys').addEventListener('pointerdown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
  $('keys').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || !ed) return;
    const k = b.dataset.k;
    if (k === '⇥') ed.execCommand('indentMore'); else if (k === '←') ed.execCommand('goCharLeft');
    else if (k === '→') ed.execCommand('goCharRight'); else if (k === '↶') ed.execCommand('undo');
    else ed.replaceSelection(k === '#' ? '# ' : k);
    ed.focus();
  });
  $('runKey').addEventListener('pointerdown', (e) => e.preventDefault());
  $('runKey').addEventListener('click', () => runOpen());
  // The key row belongs on top of the phone keyboard, so it only shows while that keyboard is open.
  // Keyboard open = the editor has focus and the visible height has shrunk well below its full height.
  const vv = window.visualViewport; const dock = $('dock');
  let fullH = vv ? vv.height : window.innerHeight, edFocused = false;
  function placeDock() {
    const h = vv ? vv.height : window.innerHeight;
    if (h > fullH) fullH = h;
    const gap = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0; // keyboard overlap where the page is not resized (iOS)
    dock.style.transform = gap > 0 ? `translateY(${-gap}px)` : '';
    const kb = edFocused && (!vv || fullH - h > 150 || (DEVICE === 'computer' && document.body.classList.contains('touching')));
    if (document.body.classList.contains('kb') !== kb) {
      document.body.classList.toggle('kb', kb);
      if (document.body.classList.contains('editing')) requestAnimationFrame(() => document.documentElement.style.setProperty('--dockh', `${dock.offsetHeight}px`));
    }
  }
  if (vv) { vv.addEventListener('resize', placeDock); vv.addEventListener('scroll', placeDock); }
  // Touchscreen computers: a finger brings back the touch strip and key row; a mouse or pen hides them again.
  window.addEventListener('pointerdown', (e) => {
    const t = e.pointerType === 'touch'; if (document.body.classList.contains('touching') === t) return;
    document.body.classList.toggle('touching', t); placeDock();
    if (document.body.classList.contains('editing')) requestAnimationFrame(() => document.documentElement.style.setProperty('--dockh', `${dock.offsetHeight}px`));
  }, true);
  window.addEventListener('orientationchange', () => { fullH = 0; setTimeout(placeDock, 300); });
  const watchFocus = (cm) => {
    cm.on('focus', () => { edFocused = true; placeDock(); setTimeout(placeDock, 350); });
    cm.on('blur', () => { edFocused = false; placeDock(); });
  };

  // ---------- keyboard: Colab and Jupyter shortcuts, Vim ----------
  function editorKeys() {
    const pass = (f) => () => (currentSug() ? f() : CodeMirror.Pass);
    const k = {
      Tab: (cm) => { if (compOpen()) acceptComp(); else if (aiSug) accept(); else cm.execCommand('indentMore'); },
      'Shift-Tab': (cm) => cm.execCommand('indentLess'),
      'Ctrl-Enter': () => runOpen(), 'Cmd-Enter': () => runOpen(),
      'Shift-Enter': () => runAndNext(), 'Alt-Enter': () => runAndInsert(),
      'Ctrl-Space': () => askAI(), F5: () => { const c = openCell(); if (c && c.type === 'code') { commitEditor(); runCell(c, { debug: true }); } }, 'Alt-]': () => (compOpen() ? nextComp() : aiSug ? next() : CodeMirror.Pass), 'Alt-Right': pass(acceptToken), 'Ctrl-J': () => refresh(),
      'Ctrl-/': (cm) => cm.toggleComment && cm.toggleComment(), 'Cmd-/': (cm) => cm.toggleComment && cm.toggleComment(),
    };
    if (prefs.keymap === 'vim') k['Shift-Esc'] = () => commandMode(); else k.Esc = () => escapeKey();
    return k;
  }
  function dismissSug() { aiSug = null; closeComp(); paint(); }
  function escapeKey() { if (aiSug || compOpen()) dismissSug(); else commandMode(); }
  // Command mode (Jupyter): the cell stays selected, the editor lets go of the keyboard.
  function commandMode() { if (ed) ed.getInputField().blur(); setEditing(false); }
  const editing = () => !!(ed && ed.hasFocus());
  const selIndex = () => { const nb = cur().nb; return nb ? nb.cells.findIndex((c) => c.id === openId) : -1; };
  function insertAt(offset, type, focus) {
    const { p, nb } = cur(); commitEditor(); const i = selIndex();
    const c = cellOf(type, ''); nb.cells.splice(i < 0 ? nb.cells.length : i + offset, 0, c); touch(p, nb); openCellById(c.id, focus);
  }
  let lastDeleted = null;
  function deleteSel() {
    const { p, nb } = cur(); const i = selIndex(); if (i < 0) return; commitEditor();
    const [c] = nb.cells.splice(i, 1); lastDeleted = { c, i }; outputs.delete(c.id);
    if (!nb.cells.length) nb.cells.push(cellOf('code', ''));
    touch(p, nb); openId = nb.cells[Math.min(i, nb.cells.length - 1)].id; paintCells(false);
    toast(DEVICE === 'computer' ? 'Cell deleted. Ctrl+M Z brings it back.' : 'Cell deleted.');
  }
  function undoDelete() {
    if (!lastDeleted) return; const { p, nb } = cur();
    nb.cells.splice(Math.min(lastDeleted.i, nb.cells.length), 0, lastDeleted.c); touch(p, nb); openCellById(lastDeleted.c.id, false); lastDeleted = null;
  }
  function moveSel(d) {
    const { p, nb } = cur(); const i = selIndex(); const j = i + d; if (i < 0 || j < 0 || j >= nb.cells.length) return;
    const f = editing(); commitEditor(); nb.cells.splice(j, 0, nb.cells.splice(i, 1)[0]); touch(p, nb); paintCells(f);
  }
  function selectRel(d, focus = false) {
    const nb = cur().nb; if (!nb || !nb.cells.length) return; const i = selIndex();
    const j = i < 0 ? 0 : Math.max(0, Math.min(nb.cells.length - 1, i + d)); if (j !== i) openCellById(nb.cells[j].id, focus);
  }
  function changeType(type) { const c = openCell(); if (c && c.type !== type) { const f = editing(); commitEditor(); c.type = type; if (type === 'text') c.target = null; outputs.delete(c.id); touch(cur().p, cur().nb); paintCells(f); } }
  function runAndNext() {
    const c = openCell(); if (!c) return; commitEditor(); const f = editing();
    if (c.type === 'code' && c.src.trim()) runCell(c);
    const nb = cur().nb; const i = selIndex();
    if (i === nb.cells.length - 1) insertAt(1, 'code', true); else { const n = nb.cells[i + 1]; openCellById(n.id, f && n.type === 'code'); }
  }
  function runAndInsert() { const c = openCell(); if (!c) return; commitEditor(); if (c.type === 'code' && c.src.trim()) runCell(c); insertAt(1, 'code', true); }
  async function runRange(from, to) { commitEditor(); for (const c of cur().nb.cells.slice(from, to)) if (c.type === 'code' && c.src.trim()) { if (!(await runCell(c))) break; } }
  async function interruptRun() {
    const c = openCell(); const where = c ? target(c) : cur().nb.runtime;
    const on = [...runningOn.entries()].find(([id]) => !c || id === c.id);
    if (on) { const m = pc.machines.get(on[1]); pcSend({ t: 'interrupt' }, null, on[1]); toast(`Stopping the run on ${(m && m.host) || 'your machine'}.`); return; }
    if (where === 'pc') { toast('Nothing is running on your machines.'); return; }
    if (where === 'colab' || where === 'kaggle') { toast(where === 'kaggle' ? 'Kaggle jobs run to the end. Stop it on kaggle.com if you need to.' : 'Colab runs cannot be stopped from here yet. Stop the runtime in Where code runs.', 5000); return; }
    restartRuntime(true);
  }
  async function restartRuntime(fromStop = false) {
    const where = cur().nb.runtime;
    if (where === 'pc' && !fromStop) { if (!pc.online) { toast(OFFLINE, 5000); return; } for (const m of onlineMachines()) pcSend({ t: 'restart' }, null, m.aid); places.delete(cur().nb.id); toast('Python on your machines restarted. Their variables were cleared.'); return; }
    if (where === 'auto' && !fromStop) for (const m of onlineMachines()) pcSend({ t: 'restart' }, null, m.aid);
    places.delete(cur().nb.id);
    worker && worker.terminate(); phoneRuns.clear(); startWorker();
    toast(fromStop ? 'Python in this browser cannot pause mid-run, so it was restarted. Its variables were cleared.' : 'Python restarted. Its variables were cleared.', 5000);
  }
  const SHORTCUTS = [
    ['Run', [['Ctrl+Enter', 'Run cell'], ['Shift+Enter', 'Run cell, go to next'], ['Alt+Enter', 'Run cell, add one below'], ['Ctrl+F9', 'Run all'], ['Ctrl+F8', 'Run cells before'], ['Ctrl+F10', 'Run this cell and after'], ['Ctrl+M I', 'Stop running'], ['Ctrl+M .', 'Restart Python']]],
    ['Cells (Colab)', [['Ctrl+M A', 'Add code cell above'], ['Ctrl+M B', 'Add code cell below'], ['Ctrl+M D', 'Delete cell'], ['Ctrl+M Z', 'Undo delete'], ['Ctrl+M M', 'Make text cell'], ['Ctrl+M Y', 'Make code cell'], ['Ctrl+M K / J', 'Move cell up / down'], ['Ctrl+M P / N', 'Previous / next cell'], ['Ctrl+M L', 'Line numbers on or off'], ['Ctrl+M H', 'This list']]],
    ['Command mode (Jupyter)', [['Esc', 'Leave the editor, keep the cell selected'], ['Enter', 'Edit the selected cell'], ['A / B', 'Add cell above / below'], ['D D', 'Delete cell'], ['Z', 'Undo delete'], ['M / Y', 'Text / code cell'], ['J K or ↓ ↑', 'Next / previous cell'], ['Esc again', 'Close the cell']]],
    ['Editing', [['Tab', 'Accept the suggestion (else indent)'], ['Alt+→', 'Accept one word'], ['Alt+]', 'Next suggestion'], ['Ctrl+Space', 'Ask AI'], ['Esc', 'Dismiss the suggestion'], ['Ctrl+/', 'Comment lines on or off'], ['Ctrl+S', 'Save (pocnote also saves as you type)']]],
  ];
  function openShortcuts() {
    openSheet(`<h2>Keyboard shortcuts</h2>${prefs.keymap === 'vim' ? '<p>Vim keys are on: Shift+Esc leaves the editor; :w saves, :q closes the cell.</p>' : ''}${SHORTCUTS.map(([h, rows]) => `<h3>${h}</h3><dl class="keys-list">${rows.map(([k, d]) => `<dt>${k.split(' ').map((x) => (/^[A-Za-z]+\+|^[A-Z.\/↓↑]$|^Esc|^Enter|^Tab/.test(x) ? `<kbd>${esc(x)}</kbd>` : esc(x))).join(' ')}</dt><dd>${esc(d)}</dd>`).join('')}</dl>`).join('')}`);
  }
  let vimReady = null;
  function loadVim() {
    if (vimReady) return vimReady;
    const base = 'https://cdnjs.cloudflare.com/ajax/libs/codemirror/5.65.16/';
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = `${base}addon/dialog/dialog.min.css`; document.head.appendChild(css);
    const load = (src) => loadScript(base + src).catch(() => { throw new Error('Could not load Vim keys. Check your connection and try again.'); });
    vimReady = load('addon/search/searchcursor.min.js').then(() => load('addon/dialog/dialog.min.js')).then(() => load('keymap/vim.min.js')).then(() => {
      const V = CodeMirror.Vim;
      V.defineEx('write', 'w', () => { commitEditor(); save(); toast('Saved.'); });
      V.defineEx('quit', 'q', () => closeOpen()); V.defineEx('wq', 'wq', () => { commitEditor(); save(); closeOpen(); });
    });
    vimReady.catch(() => { vimReady = null; });
    return vimReady;
  }
  if (prefs.keymap === 'vim') loadVim().catch(() => { /* retried when an editor opens */ });
  { // one handler for Colab's Ctrl+M chords, Colab run keys and Jupyter command mode
    let chordUntil = 0, lastD = 0;
    const typingElsewhere = () => { const a = document.activeElement; return a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && !(ed && a === ed.getInputField()); };
    window.addEventListener('keydown', (e) => {
      if (route.view !== 'notebook' || !$('sheet').hidden || typingElsewhere()) return;
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key; const ctrl = e.ctrlKey || e.metaKey;
      const stop = () => { e.preventDefault(); e.stopPropagation(); };
      if (ctrl && key === 's') { stop(); commitEditor(); save(); toast('Saved.'); return; }
      if (ctrl && key === 'F9') { stop(); runAll(); return; }
      if (ctrl && key === 'F8') { stop(); runRange(0, Math.max(0, selIndex())); return; }
      if (ctrl && key === 'F10') { stop(); runRange(Math.max(0, selIndex()), undefined); return; }
      if (e.ctrlKey && !e.shiftKey && !e.altKey && key === 'm') { stop(); chordUntil = Date.now() + 1500; return; }
      if (Date.now() < chordUntil && !['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) {
        chordUntil = 0; stop(); const f = editing();
        ({ a: () => insertAt(0, 'code', f), b: () => insertAt(1, 'code', f), d: deleteSel, z: undoDelete, m: () => changeType('text'), y: () => changeType('code'),
          k: () => moveSel(-1), j: () => moveSel(1), p: () => selectRel(-1, f), n: () => selectRel(1, f), h: openShortcuts, i: interruptRun, '.': () => restartRuntime(),
          l: () => { prefs.lineNumbers = !prefs.lineNumbers; savePrefs(); toast(prefs.lineNumbers ? 'Line numbers on.' : 'Line numbers off.'); } }[key] || (() => {}))();
        return;
      }
      if (editing() || !$('pop').hidden || $('dlg') && !$('dlg').hidden) return; // the editor handles its own keys
      if (e.target.closest && e.target.closest('button') && (key === 'Enter' || key === ' ')) return;
      if (e.shiftKey && key === 'Enter') { stop(); runAndNext(); return; }
      if (ctrl && key === 'Enter') { stop(); runOpen(); return; }
      if (e.altKey && key === 'Enter') { stop(); runAndInsert(); return; }
      if (ctrl || e.altKey) return;
      const cmd = { Enter: () => (openId ? ed && ed.focus() : selectRel(0, true)), Escape: () => openId && closeOpen(),
        a: () => insertAt(0, 'code', false), b: () => insertAt(1, 'code', false), m: () => changeType('text'), y: () => changeType('code'),
        j: () => selectRel(1), ArrowDown: () => selectRel(1), k: () => selectRel(-1), ArrowUp: () => selectRel(-1), z: undoDelete, h: openShortcuts,
        d: () => { if (Date.now() - lastD < 800) { lastD = 0; deleteSel(); } else lastD = Date.now(); } }[key];
      if (cmd) { stop(); cmd(); }
    }, true);
  }

  // ---------- completions: names your Python actually knows (like Colab) ----------
  // A short list appears after "." or after two letters of a name, never inside strings or comments.
  // Names come from the running kernel (this browser's Python or your computer's), plus the names
  // the notebook defines. AI suggestions only come when asked (Ctrl+Space, swipe down, the AI button).
  let comp = { items: [], i: 0, from: null, to: null }, aiSug = null, refreshTimer, aiBusy = false, compSeq = 0;
  const sug = { commentHint: false };
  const PY_KEYWORDS = ['False', 'None', 'True', 'and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def', 'del', 'elif', 'else', 'except', 'finally', 'for', 'from', 'global', 'if', 'import', 'in', 'is', 'lambda', 'nonlocal', 'not', 'or', 'pass', 'raise', 'return', 'try', 'while', 'with', 'yield'];
  const PY_BUILTINS = ['abs', 'all', 'any', 'bool', 'dict', 'dir', 'enumerate', 'filter', 'float', 'format', 'help', 'input', 'int', 'isinstance', 'len', 'list', 'map', 'max', 'min', 'open', 'print', 'range', 'repr', 'reversed', 'round', 'set', 'sorted', 'str', 'sum', 'tuple', 'type', 'zip'];
  const refreshSoon = () => { clearTimeout(refreshTimer); refreshTimer = setTimeout(refresh, 120); };
  function context() {
    const cur0 = ed.getCursor(); const line = ed.getLine(cur0.line);
    return { cur: cur0, before: line.slice(0, cur0.ch), after: line.slice(cur0.ch), prev: cur0.line > 0 ? ed.getLine(cur0.line - 1) : '' };
  }
  // Names the notebook itself defines: assignments, defs, classes, imports, loop variables.
  function notebookNames() {
    const src = cur().nb.cells.filter((k) => k.type === 'code').map((k) => k.src).join('\n'); const names = new Set();
    for (const m of src.matchAll(/^\s*([A-Za-z_]\w*(?:\s*,\s*[A-Za-z_]\w*)*)\s*=(?!=)/gm)) m[1].split(',').forEach((n) => names.add(n.trim()));
    for (const m of src.matchAll(/\b(?:def|class)\s+([A-Za-z_]\w*)/g)) names.add(m[1]);
    for (const m of src.matchAll(/\bimport\s+([\w.]+)(?:\s+as\s+(\w+))?/g)) names.add(m[2] || m[1].split('.')[0]);
    for (const m of src.matchAll(/\bfrom\s+[\w.]+\s+import\s+([\w\s,]+)/g)) m[1].split(',').forEach((n) => { const k = n.trim().split(/\s+as\s+/).pop(); if (/^\w+$/.test(k)) names.add(k); });
    for (const m of src.matchAll(/\bfor\s+([A-Za-z_]\w*)\s+in\b/g)) names.add(m[1]);
    return names;
  }
  const kernelCompleters = { auto: (tok, line) => completeBrowser(tok, line), phone: (tok, line) => completeBrowser(tok, line), pc: (tok) => completePcAt(tok) };
  async function refresh() {
    const c = openCell();
    if (!ed || !c || c.type !== 'code') { closeComp(); sug.commentHint = false; paint(); return; }
    const x = context();
    sug.commentHint = /^\s*#/.test(x.before) || (x.before.trim() === '' && /^\s*#/.test(x.prev));
    const type = ed.getTokenTypeAt(x.cur) || '';
    const m = x.before.match(/([A-Za-z_][\w]*(?:\.[A-Za-z_]?\w*)*)$/) || x.before.match(/([A-Za-z_][\w.]*\.)$/);
    const tok = m ? m[1] : ''; const dotted = tok.includes('.'); const word = tok.split('.').pop();
    const naming = /\b(def|class|as)\s+\w*$/.test(x.before) || /^\s*for\s+\w*$/.test(x.before);
    if (!prefs.complete || !tok || /^\w/.test(x.after) || /string|comment/.test(type) || naming || (!dotted && word.length < 2)) { closeComp(); paint(); return; }
    const seq = ++compSeq; const where = target(c);
    let items = [];
    const k = kernelCompleters[where];
    if (k) { try { items = ((await k(tok, x.before, x)) || []).map((i) => ({ ...i, rank: 0 })); } catch { items = []; } }
    if (seq !== compSeq || !ed) return;
    if (!dotted) {
      const have = new Set(items.map((i) => i.name));
      for (const n of notebookNames()) if (n.startsWith(word) && !have.has(n)) { items.push({ name: n, kind: 'name', rank: 1 }); have.add(n); }
      for (const n of PY_BUILTINS) if (n.startsWith(word) && !have.has(n)) { items.push({ name: n, kind: 'built-in', rank: 2 }); have.add(n); }
      for (const n of PY_KEYWORDS) if (n.startsWith(word) && !have.has(n)) { items.push({ name: n, kind: 'keyword', rank: 3 }); have.add(n); }
    }
    items = items.filter((i) => i.name.startsWith(word) && i.name !== word);
    // your own names first, then Python's built-ins and keywords; shorter and public names first within each
    items.sort((a, b) => ((a.rank || 0) - (b.rank || 0)) || (a.name.startsWith('_') - b.name.startsWith('_')) || (a.name.length - b.name.length) || a.name.localeCompare(b.name));
    items = items.slice(0, 8);
    if (!items.length) { closeComp(); paint(); return; }
    comp = { items, i: 0, from: { line: x.cur.line, ch: x.cur.ch - word.length }, to: { ...x.cur } };
    paint();
  }
  // this browser's Python
  const compWaits = new Map();
  function completeBrowser(tok, line) {
    if (!phoneReady) return Promise.resolve(null);
    return new Promise((resolve) => {
      const id = uid(); const t = setTimeout(() => { compWaits.delete(id); resolve(null); }, 400);
      compWaits.set(id, (items) => { clearTimeout(t); compWaits.delete(id); resolve(items); });
      worker.postMessage({ type: 'complete', id, tok, line });
    });
  }
  const compOpen = () => comp.items.length > 0;
  function closeComp() { comp = { items: [], i: 0, from: null, to: null }; clearGhost(); }
  const nextComp = () => { if (comp.items.length > 1) { comp.i = (comp.i + 1) % comp.items.length; paint(); } };
  function acceptComp(i = comp.i) {
    const it = comp.items[i]; if (!it || !ed) return;
    const from = comp.from; closeComp(); clearGhost();
    ed.replaceRange(it.name, from, ed.getCursor(), '+complete'); ed.focus(); buzz();
    stats.accepted++; stats.chars += it.name.length; saveStats(); paint();
  }
  const currentSug = () => aiSug;
  // An AI suggestion shows inline, faintly, at the cursor; a completion shows the rest of the chosen name.
  let ghostMark = null;
  function clearGhost() { if (ghostMark) { ghostMark.clear(); ghostMark = null; } }
  function drawGhost(text, onAccept) {
    clearGhost(); if (!ed || !text) return;
    const w = document.createElement('span'); w.className = 'cm-ghost'; w.textContent = text;
    w.title = DEVICE === 'computer' ? 'Tab to accept' : 'Tap to accept';
    w.addEventListener('mousedown', (e) => { e.preventDefault(); e.stopPropagation(); onAccept(); });
    w.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); onAccept(); }, { passive: false });
    ghostMark = ed.setBookmark(ed.getCursor(), { widget: w, insertLeft: true });
  }
  const touchMode = () => DEVICE !== 'computer' || document.body.classList.contains('touching');
  function paint() {
    const bar = $('bar'); const txt = $('barText'); const chips = $('chips');
    $('tier').hidden = !aiSug && !aiBusy; $('tier').textContent = 'AI'; $('tier').className = 'tier ai'; $('count').textContent = '';
    if (compOpen() && ed) {
      if (touchMode()) clearGhost(); // phones: names sit above the keyboard, like keyboard suggestions
      else { const it = comp.items[comp.i]; const typed = ed.getRange(comp.from, ed.getCursor()); drawGhost(it.name.slice(typed.length), () => acceptComp()); }
      chips.innerHTML = comp.items.slice(0, 6).map((x, i) => `<button data-ci="${i}">${esc(x.name)}</button>`).join(''); chips.hidden = false; txt.hidden = true;
      bar.removeAttribute('data-empty');
      return;
    }
    chips.hidden = true; txt.hidden = false;
    drawGhost(aiBusy || !aiSug ? '' : aiSug.text, () => accept());
    if (aiBusy) { bar.removeAttribute('data-empty'); txt.textContent = 'Asking AI…'; return; }
    if (aiSug) { bar.removeAttribute('data-empty'); txt.textContent = 'Tap the grey code, or swipe → to accept'; return; }
    const c = openCell(); bar.setAttribute('data-empty', '');
    txt.textContent = c && c.type === 'text' ? 'Markdown: # heading, **bold**, - list' : sug.commentHint ? 'Swipe ↓ to have AI write this comment as code' : 'Swipe ↓ to ask AI';
  }
  $('chips').addEventListener('pointerdown', (e) => e.preventDefault()); // keep the keyboard open
  $('chips').addEventListener('click', (e) => { const b = e.target.closest('[data-ci]'); if (b) acceptComp(+b.dataset.ci); });
  function insert(text) { if (!ed) return; clearGhost(); ed.replaceRange(text, ed.getCursor()); ed.focus(); }
  function accept() {
    if (compOpen()) { acceptComp(0); return; }
    const s = aiSug; if (!s) return;
    insert(s.text); buzz(); stats.accepted++; stats.chars += s.text.length; stats.aiAccepted++; saveStats(); aiSug = null; paint();
  }
  function acceptToken() {
    const s = aiSug; if (!s) return; const tok = firstToken(s.text); const rest = s.text.slice(tok.length);
    insert(tok); buzz(); stats.tokens++; stats.chars += tok.length; saveStats();
    aiSug = rest ? { ...s, text: rest } : null; paint();
  }
  function next() { if (aiSug) { aiSug = null; stats.rejected++; saveStats(); paint(); } }
  // ---------- AI: one place to talk to a model, through your computer or directly ----------
  const AI_SETUP_HINT = 'Set up AI in Customise > AI: a model on your computer, or any OpenAI-compatible AI service.';
  // The built-in model runs on this device's CPU (wllama: llama.cpp in WebAssembly). No GPU is needed or used.
  // Chosen by published coding scores, download size and a CPU speed test (see docs/AI-MODELS.md).
  const AI_MODELS = [
    { key: 'k2-horizon-0.9b', name: 'K2-Horizon 0.9B', by: 'MBZUAI IFM', gb: 0.67, repo: 'IFM/K2-Horizon-0.9B-GGUF', file: 'K2-Horizon-1B-Q4_K_M.gguf', fam: 'k2', fim: true,
      note: 'Best published coding scores at its size (HumanEval+ 79.9). Fast on a CPU, and completes code at the cursor.' },
    { key: 'qwen3.5-2b', name: 'Qwen3.5 2B', by: 'Alibaba', gb: 1.3, repo: 'unsloth/Qwen3.5-2B-GGUF', file: 'Qwen3.5-2B-Q4_K_M.gguf', fam: 'qwen',
      note: 'Twice the size and about half the speed on a CPU. Better at explaining in plain English.' },
  ];
  const recModel = () => 'k2-horizon-0.9b';
  const localModel = () => AI_MODELS.find((m) => m.key === prefs.aiLocal) || AI_MODELS[0];
  const cpuAI = typeof WebAssembly === 'object';
  let aiMod = null;
  const aiLib = async () => (aiMod || (aiMod = await import('./ai.js')));
  const machineLlm = () => onlineMachines().find((m) => m.llm);
  // AI shows only where it can work: never a button that does nothing.
  const aiShown = () => prefs.ai && (prefs.aiVia === 'builtin' ? cpuAI : prefs.aiVia === 'direct' ? !!(prefs.aiUrl && prefs.aiModel) : !!machineLlm());
  const aiReady = () => prefs.ai && (prefs.aiVia === 'builtin' ? cpuAI && (ai.state === 'ready' || prefs.aiLocalReady === localModel().key)
    : prefs.aiVia === 'direct' ? !!(prefs.aiUrl && prefs.aiModel) : !!machineLlm());
  const ai = { state: 'off', p: 0, err: '', key: '', load: null };
  const aiFriendly = (t) => (/fetch|network|Failed to load|download/i.test(t) ? 'The model download stopped. Check your connection and try again.' : /memory|OOM|allocation|Aborted/i.test(t) ? 'Not enough memory for this model here. Choose the smaller one.' : /quota|space/i.test(t) ? 'The browser has no room to keep the model. Free some space and try again.' : t);
  function aiLoad() {
    const cfg = localModel();
    if (ai.state === 'ready' && ai.key === cfg.key) return Promise.resolve();
    if (ai.load) return ai.load;
    ai.state = 'loading'; ai.err = ''; ai.p = 0; paintAiProgress();
    ai.load = (async () => {
      try {
        const lib = await aiLib();
        await lib.load(cfg, (p) => { ai.p = p; paintAiProgress(); });
        ai.state = 'ready'; ai.key = cfg.key; ai.p = 100; prefs.aiLocalReady = cfg.key; savePrefs();
      } catch (err) { ai.state = 'error'; ai.err = aiFriendly(String((err && err.message) || err)); throw new Error(ai.err); }
      finally { ai.load = null; paintAiProgress(); }
    })();
    return ai.load;
  }
  // prompts in each model's own format; thinking kept short (K2) or off (Qwen)
  function aiPrompt(fam, messages) {
    if (fam === 'k2') return messages.map((m) => `<|ifm|im_start|>${m.role}\n${m.content}<|ifm|im_end|>`).join('') + '<|ifm|im_start|>assistant\n<ifm|think_fast>\n'; // brief thinking: tested to keep this small model on track
    return messages.map((m) => `<|im_start|>${m.role}\n${m.content}<|im_end|>\n`).join('') + '<|im_start|>assistant\n<think>\n\n</think>\n\n';
  }
  const AI_STOP = ['<|ifm|im_end|>', '<|im_end|>', '<|endoftext|>'];
  async function localChat(messages, maxTokens, onToken) {
    await aiLoad();
    const cfg = localModel(); const lib = await aiLib();
    const raw = await lib.generate(aiPrompt(cfg.fam, messages), { max: maxTokens + (cfg.fam === 'k2' ? 500 : 0), stop: AI_STOP, onToken, sampling: { frequency_penalty: 0.2, presence_penalty: 0.1 } });
    return raw.replace(/^[\s\S]*<\/ifm\|think[a-z_]*>/, '').replace(/^[\s\S]*<\/think>/, '').trim();
  }
  // fill in the middle: the model sees the code before and after the cursor
  async function localFill(before, after) {
    await aiLoad();
    const cfg = localModel(); const lib = await aiLib();
    if (!cfg.fim) return null;
    const t = await lib.generate(`<|fim_prefix|>${before}<|fim_suffix|>${after}<|fim_middle|>`, { max: 64, stop: ['<|endoftext|>', '<|fim_pad|>', '<|fim_prefix|>', '\n\n', '\ndef ', '\nclass '], sampling: { frequency_penalty: 0.2 } });
    return t.replace(/\s+$/, '');
  }
  function paintAiProgress() {
    const host = $('panel'); if (!host) return;
    const b = host.querySelector('[data-aiload]');
    if (b) { b.textContent = ai.state === 'loading' ? `Downloading… ${Math.round(ai.p)}%` : ai.state === 'error' ? 'Try again' : `Download (${localModel().gb} GB, once)`; b.disabled = ai.state === 'loading'; }
    const bar = host.querySelector('.aibar i'); if (bar) bar.style.width = `${Math.round(ai.p)}%`;
    const er = host.querySelector('#aiErr'); if (er) er.textContent = ai.state === 'error' ? ai.err : '';
  }
  async function chat(messages, maxTokens = 500, onToken) {
    if (!prefs.ai) throw new Error('AI is off. Turn it on in Customise > AI.');
    if (prefs.aiVia === 'builtin') {
      const t = await localChat(messages, maxTokens, onToken);
      if (!t) throw new Error('The model returned nothing. Try again.');
      return t;
    }
    let r;
    if (prefs.aiVia === 'direct') {
      if (!prefs.aiUrl || !prefs.aiModel) throw new Error('Set the AI service address and model in Customise > AI.');
      const url = `${prefs.aiUrl.trim().replace(/\/+$/, '')}/chat/completions`;
      try {
        r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(prefs.aiKey ? { Authorization: `Bearer ${prefs.aiKey.trim()}` } : {}) },
          body: JSON.stringify({ model: prefs.aiModel.trim(), temperature: 0.2, max_tokens: maxTokens, messages }) });
      } catch { throw new Error(`Cannot reach the AI service at ${url}. Check the address. The service must accept requests from browsers.`); }
      if (!r.ok) throw new Error(`The AI service answered ${r.status}${r.status === 401 || r.status === 403 ? ': check the API key' : r.status === 404 ? ': check the address and model name' : r.status === 429 ? ': too many requests, wait a moment' : ''}.`);
    } else {
      await pcReady();
      const m = machineLlm();
      if (!m) throw new Error('None of your machines has an AI model set. Start pocnote there with POCNOTE_LLM set to the model’s address, for example POCNOTE_LLM=http://127.0.0.1:8080/v1.');
      r = { json: () => pcChat({ temperature: 0.2, max_tokens: maxTokens, messages }, m.aid) };
    }
    const j = await r.json();
    const text = ((j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '').trim();
    if (!text) throw new Error('The model returned nothing. Try again.');
    return text;
  }
  const stripFence = (t) => { const m = t.match(/```[\w-]*\n([\s\S]*?)(```|$)/); return (m ? m[1] : t).replace(/\s+$/, ''); };
  function aiSetupHtml() {
    const seg = (key, opts) => `<span class="seg">${opts.map(([v, l]) => `<button data-aik="${key}" data-v="${v}" aria-pressed="${prefs[key] === v}">${l}</button>`).join('')}</span>`;
    const field = (key, label, ph, type = 'text') => `<label class="field"><span>${label}</span><input data-aif="${key}" type="${type}" value="${esc(prefs[key] || '')}" placeholder="${ph}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>`;
    const cfg = localModel(); const rec = recModel();
    const here = ai.state === 'ready' && ai.key === cfg.key;
    const builtin = !cpuAI
      ? '<p class="note" data-s="error">This browser cannot run WebAssembly, so a model cannot run here. Use a model on one of your machines, or turn AI off.</p>'
      : `<div class="aimodels">${AI_MODELS.map((m) => `<button class="opt" data-aimodel="${m.key}" aria-checked="${m.key === cfg.key}"><span class="grow"><b>${m.name}</b><small>${m.by} · ${m.gb} GB download · ${m.note}${m.key === rec ? ' <span class="rec">Best for this device</span>' : ''}</small></span></button>`).join('')}</div>
        ${here ? '<p class="note" data-s="ready">Loaded on this device and ready.</p>'
          : prefs.aiLocalReady === cfg.key ? '<p class="note">Downloaded. It loads when you first ask AI.</p>'
            : `<div class="prow"><button class="btn primary" data-aiload></button></div><div class="aibar"><i style="width:${Math.round(ai.p)}%"></i></div>`}
        <small class="dim" id="aiErr"></small><small class="dim">Runs on this device’s CPU, no GPU needed, so your code never leaves it. The download happens once.</small>`;
    return `<div class="set"><span>AI</span><button class="switch" data-aisw role="switch" aria-checked="${!!prefs.ai}" aria-label="AI"></button></div>
      ${prefs.ai ? `<div class="set"><span>Model runs</span>${seg('aiVia', [['builtin', 'On this device'], ['pc', 'On my machine'], ['direct', 'AI service']])}</div>
      ${prefs.aiVia === 'builtin' ? builtin
        : prefs.aiVia === 'direct'
          ? `${field('aiUrl', 'Address', 'https://openrouter.ai/api/v1  or  http://127.0.0.1:8000/v1')}${field('aiModel', 'Model', 'for example qwen/qwen3.7-flash')}${field('aiKey', 'API key (if the service needs one)', 'kept in this browser only', 'password')}`
          : `<p>Uses a model served on one of your machines (llama.cpp, Ollama or vLLM). Start pocnote there with <code>POCNOTE_LLM</code> set to the model’s address, for example <code>POCNOTE_LLM=http://127.0.0.1:8080/v1</code>. A strong small choice is K2-Horizon-0.9B (GGUF, 0.7 GB).</p>`}
      ${prefs.aiVia !== 'builtin' ? `<div class="prow"><button class="btn" data-aitest>Test AI</button><span class="aistate" id="aiState">${aiReady() ? 'Ready' : ''}</span></div>` : ''}` : ''}`;
  }
  function bindAiSetup(host, repaint) {
    host.querySelectorAll('[data-aisw]').forEach((b) => b.addEventListener('click', () => { prefs.ai = !prefs.ai; savePrefs(); repaint(); }));
    host.querySelectorAll('[data-aik]').forEach((b) => b.addEventListener('click', () => { prefs[b.dataset.aik] = b.dataset.v; savePrefs(); repaint(); }));
    host.querySelectorAll('[data-aif]').forEach((i) => i.addEventListener('change', () => { prefs[i.dataset.aif] = i.value.trim(); savePrefs(); }));
    host.querySelectorAll('[data-aimodel]').forEach((b) => b.addEventListener('click', () => { if (ai.state === 'loading') { toast('Wait for the current download to finish.'); return; } prefs.aiLocal = b.dataset.aimodel; savePrefs(); repaint(); }));
    host.querySelectorAll('[data-aiload]').forEach((b) => b.addEventListener('click', () => { aiLoad().then(() => { toast(`${localModel().name} is ready on this device.`); repaint(); }).catch(() => paintAiProgress()); }));
    paintAiProgress();
    host.querySelectorAll('[data-aitest]').forEach((b) => b.addEventListener('click', async () => {
      host.querySelectorAll('[data-aif]').forEach((i) => { prefs[i.dataset.aif] = i.value.trim(); }); savePrefs();
      const st = host.querySelector('#aiState'); st.textContent = 'Testing…';
      try { const t = await chat([{ role: 'user', content: 'Reply with the single word OK.' }], 5); st.textContent = `Working (${t.slice(0, 20)})`; st.dataset.ok = '1'; }
      catch (err) { st.textContent = friendly(err); st.dataset.ok = '0'; }
    }));
  }
  // The AI sheet for the open cell: write from a description, explain, fix the last error, or complete at the cursor.
  function openAI() {
    const c = openCell(); if (!c || c.type !== 'code') return;
    commitEditor();
    const lastOut = (outputs.get(c.id)?.items || []).map((i) => i.text || '').join('').slice(-3000);
    const failed = (outputs.get(c.id)?.items || []).some((i) => i.kind === 'error' || i.name === 'stderr');
    const others = () => cur().nb.cells.filter((k) => k !== c && k.type === 'code').map((k) => k.src).join('\n\n').slice(-6000);
    const paint = () => {
      const ready = aiReady();
      openSheet(`<h2>AI for this cell</h2>
        ${ready ? `<textarea id="aiAsk" rows="3" placeholder="Describe what this cell should do, for example: plot the marks as a line chart"></textarea>
        <div class="prow aiacts"><button class="btn primary" data-act="write">Write code</button><button class="btn" data-act="explain">Explain</button>${failed ? '<button class="btn" data-act="fix">Fix error</button>' : ''}<button class="btn" data-act="complete">Complete at cursor</button></div>
        <div id="aiOut"></div><details class="howto"><summary>AI settings</summary><div id="aiSet">${aiSetupHtml()}</div></details>`
        : `<p>${prefs.aiVia === 'builtin' ? 'pocnote’s coding model runs on this device. Download it once to use AI.' : 'AI is not set up yet. Choose where the model comes from.'}</p><div id="aiSet">${aiSetupHtml()}</div>`}`);
      const host = $('panel'); bindAiSetup(host, paint);
      host.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => act(b.dataset.act)));
    };
    async function act(kind) {
      if (kind === 'complete') { closeSheet(); ed && ed.focus(); askAI(); return; }
      const out = $('aiOut'); const ask = ($('aiAsk')?.value || '').trim();
      if (kind === 'write' && !ask) { $('aiAsk').focus(); out.innerHTML = '<p class="dim">Type what the cell should do first.</p>'; return; }
      out.innerHTML = `<p class="dim">${prefs.aiVia === 'builtin' && !(ai.state === 'ready') ? 'Loading the coding model…' : 'Asking AI…'}</p><pre class="aistream"></pre>`; stats.aiAsked++; saveStats();
      const live = (t, all) => { const pre = out.querySelector('.aistream'); if (pre) { out.querySelector('p').textContent = 'Writing…'; pre.textContent = all.replace(/^[\s\S]*<\/ifm\|think[a-z_]*>/, '').replace(/^[\s\S]*<\/think>/, '').slice(-1500); } };
      try {
        if (kind === 'explain') {
          const t = await chat([{ role: 'system', content: 'Explain notebook code to a learner. Plain English, Markdown, at most 150 words. Say what it does, then anything to watch out for.' },
            { role: 'user', content: `Code:\n${c.src}\n\n${lastOut ? `Its last output:\n${lastOut}` : ''}${ask ? `\n\nThe learner asks: ${ask}` : ''}` }], 400, live);
          out.innerHTML = `<div class="md aimd">${DOMPurify.sanitize(marked.parse(t))}</div><div class="prow"><button class="btn" id="aiAddText">Add as text cell below</button></div>`;
          $('aiAddText').onclick = () => { const { p, nb } = cur(); const i = nb.cells.indexOf(c); nb.cells.splice(i + 1, 0, cellOf('text', t)); touch(p, nb); closeSheet(); openId = c.id; paintCells(false); toast('Explanation added below the cell.'); };
          return;
        }
        const nbNow = cur().nb; const rules = nbNow && nbNow.repo ? await git.rulesFor(nbNow.repo).catch(() => null) : null;
        // the project's own AI rules (nxHuman's .rules, AGENTS.md, CLAUDE.md, .cursorrules), kept short for small models
        const sys = `You write Python for one Jupyter notebook cell. Think briefly, then reply with one \`\`\`python code block that holds the whole new cell.${rules ? `\n\nFollow this project's rules (from ${rules.name}):\n${rules.text.slice(0, prefs.aiVia === 'builtin' ? 1200 : 6000)}` : ''}`;
        const user = kind === 'fix'
          ? `Other cells, for context:\n${others() || '(none)'}\n\nThis cell:\n${c.src}\n\nIt failed with:\n${lastOut}\n\nReturn the corrected cell.`
          : `Other cells, for context:\n${others() || '(none)'}\n\nThis cell now:\n${c.src || '(empty)'}\n\nTask: ${ask}\n\nReturn the new full content of this cell.`;
        const code = stripFence(await chat([{ role: 'system', content: sys }, { role: 'user', content: user }], 900, live));
        out.innerHTML = '<pre class="code cm-s-pnb aicode"></pre><div class="prow"><button class="btn primary" id="aiReplace">Replace cell</button><button class="btn" id="aiBelow">Add as new cell below</button></div>';
        CodeMirror.runMode(code, 'python', out.querySelector('pre'));
        const use = (replace) => {
          const { p, nb } = cur(); stats.aiAccepted++; saveStats();
          commitEditor(); edCell = null; // the open editor still holds the old text; don't let a repaint write it back
          if (replace) { c.src = code; outputs.delete(c.id); } else nb.cells.splice(nb.cells.indexOf(c) + 1, 0, cellOf('code', code));
          touch(p, nb); closeSheet(); openId = replace ? c.id : nb.cells[nb.cells.indexOf(c) + 1].id; paintCells(false);
          toast(replace ? 'Cell replaced. Run it to try it.' : 'New cell added below.');
        };
        $('aiReplace').onclick = () => use(true); $('aiBelow').onclick = () => use(false);
      } catch (err) { out.innerHTML = `<p class="err">${esc(friendly(err))}</p>`; }
    }
    paint();
    if (prefs.aiVia === 'pc' && prefs.pcCode) pcOpen();
  }

  async function askAI() {
    const c = openCell(); if (!ed || !c || c.type !== 'code') return;
    if (!aiShown()) return;
    if (!aiReady()) { openAI(); return; }
    const x = context(); const others = cur().nb.cells.filter((k) => k !== c && k.type === 'code').map((k) => k.src).join('\n\n');
    const idx = ed.indexFromPos(x.cur); const val = ed.getValue();
    const fromComment = sug.commentHint;
    aiBusy = true; paint(); stats.aiAsked++; saveStats();
    try {
      if (prefs.aiVia === 'builtin' && localModel().fim && !fromComment) {
        const nbc = cur().nb.cells; const above = nbc.slice(0, nbc.indexOf(c)).filter((k) => k.type === 'code').map((k) => k.src).join('\n\n').slice(-1500);
        const before = `${above ? `${above}\n\n` : ''}${val.slice(0, idx)}`; const after = val.slice(idx);
        let fill = await localFill(before, after);
        if (fill && /^\s*$/.test(x.before)) fill = fill.replace(/^[ \t]+/, '');
        if (!fill || !fill.trim()) throw new Error('The model had nothing to add here.');
        aiSug = { text: fill, tier: 3, label: fill }; aiBusy = false; paint(); return;
      }
      let text = stripFence(await chat([
        { role: 'system', content: 'You complete Python code in a notebook. Reply with only the code to insert at <CURSOR>. No explanation, no backticks, no repeating code that is already there.' },
        { role: 'user', content: `Other cells:\n${others || '(none)'}\n\nCurrent cell:\n${val.slice(0, idx)}<CURSOR>${val.slice(idx)}\n\n${fromComment ? 'Write the Python code that does what the comment just above the cursor says.' : 'Complete the Python code at the cursor: finish the line, or add a short block if the line opens one.'}` },
      ], 220));
      if (!text) throw new Error('The model returned nothing. Try again.');
      if (fromComment && /^\s*#/.test(x.before)) { const ind = (x.before.match(/^\s*/) || [''])[0]; text = '\n' + text.split('\n').map((l) => ind + l).join('\n'); }
      aiSug = { text, tier: 3, label: text };
    } catch (err) { toast(friendly(err), 6000); aiSug = null; }
    aiBusy = false; paint();
  }
  { // gestures on the suggestion bar
    const bar = $('bar'); let g = null;
    bar.addEventListener('pointerdown', (e) => {
      e.preventDefault(); g = { x: e.clientX, y: e.clientY, moved: false, long: false, chip: e.target.closest && e.target.closest('[data-ci]') };
      try { bar.setPointerCapture(e.pointerId); } catch { /* old browsers */ }
      g.timer = null;
    });
    bar.addEventListener('pointermove', (e) => {
      if (!g) return; const dx = e.clientX - g.x, dy = e.clientY - g.y;
      if (Math.abs(dx) > 8 || Math.abs(dy) > 8) { g.moved = true; clearTimeout(g.timer); }
      bar.style.transform = `translate(${Math.max(-60, Math.min(60, dx)) * 0.4}px, ${Math.max(-24, Math.min(24, dy)) * 0.4}px)`;
    });
    const end = (e) => {
      if (!g) return; clearTimeout(g.timer); bar.style.transform = '';
      const dx = e.clientX - g.x, dy = e.clientY - g.y; const { long, moved, chip } = g; g = null;
      if (long || e.type === 'pointercancel') return;
      if (!moved) { if (chip) acceptComp(+chip.dataset.ci); else accept(); return; }
      if (Math.abs(dx) >= Math.abs(dy)) { if (dx > 40) accept(); else if (dx < -40) { next(); closeComp(); paint(); } } else if (dy < -28) acceptToken(); else if (dy > 28) askAI();
    };
    bar.addEventListener('pointerup', end); bar.addEventListener('pointercancel', end);
  }
  // ---------- start ----------
  applyPrefs(); fun.apply();
  // A link like #pc=ABCDEFGHJK comes from pocnote on a computer (its printout or QR code). Save it, drop it from the address bar, connect.
  function takeConnectLink() {
    const w = location.hash.match(/^#ws=([A-HJ-NP-Z2-9]{10})\.([A-Za-z0-9]{20,64})$/);
    if (w) {
      history.replaceState(null, '', location.pathname);
      if (prefs.pcCode !== w[1]) { pcForget(); prefs.pcCode = w[1]; prefs.wsKey = w[2]; savePrefs(); }
      pcReady().then(() => toast(`Linked to your workspace: ${machinesNote().replace(/^Connected to /, '')}.`, 6000)).catch(() => toast('Linked to your workspace. Your machines show up when they are online.', 6000));
      return true;
    }
    const m = location.hash.match(/^#pc=([A-Za-z0-9-]+)$/); if (!m) return false;
    history.replaceState(null, '', location.pathname);
    const code = normCode(m[1]); if (!CODE_OK.test(code)) { toast('That link has a broken pairing code. Type the code instead.'); return true; }
    if (prefs.pcCode !== code) { pcForget(); prefs.pcCode = code; savePrefs(); }
    pcReady().then(() => toast(`Connected to ${machinesNote().replace(/^Connected to /, '')}. Auto sends cells there when they need it.`, 6000))
      .catch((err) => toast(friendly(err), 8000));
    return true;
  }
  if (!takeConnectLink() && prefs.pcCode) pcOpen();
  startWorker();
  // ---------- Learn ----------
  function openCodeAsNotebook(name, code) {
    let p = data.projects.find((x) => x.name === 'Learn');
    if (!p) { p = { id: uid(), name: 'Learn', updated: Date.now(), notebooks: [] }; data.projects.push(p); }
    const nb = { id: uid(), name, runtime: 'auto', updated: Date.now(), cells: [cellOf('code', code)] };
    p.notebooks.unshift(nb); touch(p, nb); go(`n-${p.id}-${nb.id}`);
    toast('Opened in a notebook. Change it and run it as much as you like.', 4000);
  }
  let challenges = null; // set up below
  const account = makeAccount({ RELAY, store, toast, esc, openSheet, closeSheet, confirmDlg,
    onChange: () => { if (route.view === 'learn' || route.view === 'challenges' || route.view === 'home') render(); }, statsNow: () => challenges && challenges.pushStats() });
  $('acctBtn').addEventListener('click', () => account.open());
  $('funBtn').addEventListener('click', openFun);
  if (!prefs.funSeen) $('funBtn').classList.add('pulse');
  account.handleHash(location.hash);
  if (account.signedIn()) account.syncAll().catch(() => {});
  const syncedStore = { get: store.get, set: (k, v) => { store.set(k, v); if (k === 'pnb.learn') account.changed('learn'); if (k === 'pnb.chal') account.changed('challenges'); } };
  const learn = makeLearn({ $, esc, toast, setTop, actions, go, store: syncedStore, prefs, workerCall, phoneReady: () => phoneReady, ICON, DEVICE, showPop, confirmDlg, tabs: (on) => homeTabs(on),
    sprite: (k) => SPRITES[k] || '', openCodeAsNotebook, celebrate: (sz) => fun.celebrate(sz) });
  challenges = makeChallenges({ $, esc, toast, setTop, actions, go, store: syncedStore, prefs, savePrefs, openSheet, closeSheet, showPop, confirmDlg, ICON, langs, account,
    md: (t) => DOMPurify.sanitize(marked.parse(String(t))), tabs: (on) => homeTabs(on), PYODIDE: '0.29.4', openCodeAsNotebook,
    loadMode: (k) => { const m = { python: 'python', javascript: 'javascript', cpp: 'clike', java: 'clike' }[k]; return CodeMirror.modes[m] ? Promise.resolve() : loadScript(`${CM}mode/${m}/${m}.min.js`); },
    runCompiled: (k, code, out) => runCompiled(k, code, out), celebrate: (size) => fun && fun.celebrate && fun.celebrate(size), react: (what) => fun && fun.react && fun.react(what) });
  const live = makeLive({ RELAY, store, prefs, savePrefs, toast, esc, cellOf, uid, member: () => account.user(), wsTicket: () => account.wsTicket(),
    onRemote: (s) => applyRemote(s), onPeers: (s) => paintLive(s), onCursor: () => showCursors() });
  liveHook = (nb) => { const s = live.get(nb); if (s) live.push(s); };
  render();
  paint();
  if ('serviceWorker' in navigator) { try { navigator.serviceWorker.register('sw.js').catch(() => { /* not allowed here */ }); } catch { /* not allowed here */ } }
}
