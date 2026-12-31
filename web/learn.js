// pocnote Learn: byte-sized, game-like lessons. Every lesson is real Python, checked in the browser.
// XP and levels, a daily streak, badges, and Corgi Quest for young learners (move Pip with code).
import { TRACKS, BADGES, LEVELS, WORLD, GRID_CHECK } from './learn-content.js';

export function makeLearn(ui) {
  const { $, esc, toast, setTop, actions, go, store, workerCall, phoneReady, ICON, DEVICE, sprite, openCodeAsNotebook, prefs } = ui;
  const ALL = TRACKS.flatMap((t) => t.lessons.map((l, i) => ({ ...l, track: t, index: i })));
  const byId = new Map(ALL.map((l) => [l.id, l]));
  const today = () => new Date().toLocaleDateString('en-CA');
  const load = () => ({ done: {}, xp: 0, days: [], badges: [], firstTry: 0, tries: {}, code: {}, ...store.get('pnb.learn', {}) });
  const save = (p) => store.set('pnb.learn', p);
  const levelOf = (xp) => { let n = 0; while (50 * (n + 1) * (n + 2) / 2 <= xp) n++; return { n, name: LEVELS[Math.min(n, LEVELS.length - 1)], from: 50 * n * (n + 1) / 2, to: 50 * (n + 1) * (n + 2) / 2 }; };
  const streakOf = (days) => {
    const set = new Set(days); let d = new Date(); if (!set.has(today())) d.setDate(d.getDate() - 1);
    let n = 0; while (set.has(d.toLocaleDateString('en-CA'))) { n++; d.setDate(d.getDate() - 1); }
    return n;
  };
  const unlocked = (p, l) => l.index === 0 || !!p.done[l.track.lessons[l.index - 1].id];
  const nextOf = (p) => ALL.find((l) => !p.done[l.id] && unlocked(p, l));
  const md = (t) => (window.DOMPurify && window.marked ? DOMPurify.sanitize(marked.parse(t)) : esc(t));
  const trackIcon = (t) => (t.icon === 'corgi' ? sprite('corgi') : `<b class="ticon">${{ py: 'Py', dsa: '{ }', ai: 'AI', dl: 'DL' }[t.icon] || '•'}</b>`);

  // ---------- the Learn home ----------
  function renderHome() {
    setTop({ title: 'pocnote' }); document.body.classList.add('home'); actions([]);
    const p = load(); const lv = levelOf(p.xp); const st = streakOf(p.days); const nx = nextOf(p);
    const total = ALL.length; const doneN = Object.keys(p.done).length;
    $('menuBtn').onclick = (e) => ui.showPop(e.currentTarget, [{ label: 'Start over (clear my progress)', danger: true, act: async () => { if (await ui.confirmDlg('Clear your Learn progress?', 'XP, streak, badges and finished lessons on this device go back to zero.', 'Clear')) { store.set('pnb.learn', {}); renderHome(); } } }]);
    $('view').innerHTML = `${ui.tabs('learn')}
      <section class="lhero">
        <div class="lstat"><span class="lbig">${lv.name}</span><small>Level ${lv.n + 1}</small><div class="lbar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(100 * (p.xp - lv.from) / (lv.to - lv.from))}" aria-label="XP to the next level"><i style="width:${Math.round(100 * (p.xp - lv.from) / (lv.to - lv.from))}%"></i></div><small>${p.xp} XP · ${lv.to - p.xp} to ${LEVELS[Math.min(lv.n + 1, LEVELS.length - 1)]}</small></div>
        <div class="lstat"><span class="lbig">${st ? '🔥 ' : ''}${st} day${st === 1 ? '' : 's'}</span><small>${st ? 'streak, keep it going' : 'streak: do one lesson today to start'}</small></div>
        <div class="lstat"><span class="lbig">${doneN}/${total}</span><small>lessons done</small></div>
        ${nx ? `<button class="btn primary lgo" id="lGo">${doneN ? 'Continue' : 'Start'}: ${esc(nx.title)}</button>` : '<p class="lall">You finished every lesson. Legend.</p>'}
      </section>
      <div class="lbadges" aria-label="Badges">${BADGES.map((b) => `<span class="lbadge${p.badges.includes(b.id) ? ' got' : ''}" title="${esc(b.name)}: ${esc(b.how)}"><span class="bi" aria-hidden="true">${b.icon}</span>${esc(b.name)}</span>`).join('')}</div>
      ${TRACKS.map((t) => {
        const n = t.lessons.filter((l) => p.done[l.id]).length;
        return `<section class="ltrack" style="--tc:${t.color}"><header>${trackIcon(t)}<div class="grow"><h2>${esc(t.title)}</h2><small>${esc(t.who)}</small><p>${esc(t.blurb)}</p></div><span class="lcount">${n}/${t.lessons.length}</span></header>
          <ol class="lpath">${t.lessons.map((l, i) => { const L = byId.get(l.id); const done = !!p.done[l.id]; const open = unlocked(p, L);
            return `<li><button class="lnode${done ? ' done' : ''}${open && !done ? ' open' : ''}" data-l="${l.id}" ${open ? '' : 'disabled'} aria-label="${esc(l.title)}${done ? ', done' : open ? '' : ', locked'}"><span class="ln">${done ? '✓' : i + 1}</span><span class="lt">${esc(l.title)}</span><small>${l.kind === 'quiz' ? 'Quiz' : l.kind === 'grid' ? 'Game' : 'Code'} · ${l.xp} XP</small></button></li>`; }).join('')}</ol></section>`;
      }).join('')}`;
    if ($('lGo')) $('lGo').onclick = () => go(`learn/${nx.id}`);
    $('view').onclick = (e) => { const b = e.target.closest('[data-l]'); if (b && !b.disabled) go(`learn/${b.dataset.l}`); };
  }

  // ---------- one lesson ----------
  let ed = null; let L = null; let anim = null;
  function renderLesson(id) {
    L = byId.get(id); if (!L) { go('learn'); return; }
    const p = load();
    if (!unlocked(p, L)) { toast('Finish the lesson before this one first.'); go('learn'); return; }
    const t = L.track;
    setTop({ title: L.title, back: 'Learn' }); document.body.classList.add('wide', 'learning'); actions([]);
    $('menuBtn').onclick = (e) => ui.showPop(e.currentTarget, [
      ...(L.kind !== 'quiz' ? [{ label: 'Reset the code', act: () => { delete p.code[L.id]; save(p); ed && ed.setValue(L.starter); } },
        ...((p.tries[L.id] || 0) >= 2 || p.done[L.id] ? [{ label: 'Show an answer', act: () => showAnswer() }] : [])] : []),
      ...(L.kind === 'code' ? [{ label: 'Open in a notebook', act: () => openCodeAsNotebook(L.title, ed ? ed.getValue() : L.starter) }] : []),
      { label: 'All lessons', act: () => go('learn') }]);
    $('view').innerHTML = `<div class="lesson" style="--tc:${t.color}">
      <div class="lhead"><span class="ltag">${esc(t.title)} · ${L.index + 1} of ${t.lessons.length}</span><span class="lxp">${p.done[L.id] ? '✓ Done' : `+${L.xp} XP`}</span></div>
      <div class="lsplit"><div class="ltext">${md(L.text)}${L.task ? `<p class="ltask"><b>Your task:</b> ${md(L.task).replace(/^<p>|<\/p>\s*$/g, '')}</p>` : ''}
        ${L.kind === 'grid' ? '<div class="lboard" id="lBoard" role="img"></div>' : ''}</div>
        <div class="lwork">${L.kind === 'quiz' ? `<div class="lquiz" role="group" aria-label="Answers">${L.choices.map((c, i) => `<button class="lchoice" data-c="${i}">${esc(c)}</button>`).join('')}</div>`
          : `<div class="led" id="lEd"></div><div class="lbtns"><button class="btn primary" id="lRun">${ICON.play}<span>Run &amp; check</span></button><button class="btn" id="lHint">Hint</button>${DEVICE === 'computer' ? '<small class="dim">Ctrl+Enter</small>' : ''}</div>`}
          <div class="lout" id="lOut" hidden></div></div></div></div>`;
    if (L.kind === 'grid') drawBoard(L.grid, L.face || 'E');
    if (L.kind === 'quiz') {
      $('view').querySelector('.lquiz').onclick = (e) => {
        const b = e.target.closest('[data-c]'); if (!b) return;
        const i = Number(b.dataset.c);
        if (i === L.answer) { b.classList.add('right'); $('view').querySelectorAll('.lchoice').forEach((x) => { x.disabled = true; }); win(''); }
        else { b.classList.add('wrong'); b.disabled = true; const q = load(); q.tries[L.id] = (q.tries[L.id] || 0) + 1; save(q); feedback('try', 'Not quite. Read the question again and pick another answer.'); }
      };
      return;
    }
    ed = CodeMirror($('lEd'), { value: p.code[L.id] ?? L.starter, mode: 'python', theme: 'pnb', lineNumbers: true, indentUnit: 4, tabSize: 4, viewportMargin: Infinity,
      inputStyle: DEVICE === 'computer' ? 'textarea' : 'contenteditable', autoCloseBrackets: '()[]{}\'\'""', extraKeys: { 'Ctrl-Enter': () => check(), 'Cmd-Enter': () => check(), Tab: (cm) => cm.execCommand('insertSoftTab') } });
    ed.on('change', () => { const q = load(); q.code[L.id] = ed.getValue(); save(q); });
    $('lRun').onclick = check;
    $('lHint').onclick = () => feedback('hint', L.hint);
    setTimeout(() => ed && ed.refresh(), 0);
  }
  function feedback(kind, html, extra = '') {
    const o = $('lOut'); o.hidden = false; o.dataset.k = kind;
    o.innerHTML = `${kind === 'hint' ? '<b>Hint</b> ' : kind === 'try' ? '<b>Not quite.</b> ' : ''}${kind === 'hint' ? md(html).replace(/^<p>|<\/p>\s*$/g, '') : esc(html)}${extra}`;
  }
  async function check() {
    if (!ed) return;
    const btn = $('lRun'); btn.disabled = true; btn.querySelector('span').textContent = phoneReady() ? 'Checking…' : 'Python is loading…';
    for (let i = 0; i < 900 && !phoneReady(); i++) await new Promise((r) => setTimeout(r, 100)); // the first run waits for Python to load
    btn.querySelector('span').textContent = 'Checking…';
    const code = ed.getValue();
    if (anim) { clearTimeout(anim); anim = null; }
    if (L.kind === 'grid') drawBoard(L.grid, L.face || 'E');
    const res = await workerCall('lesson', { code, check: L.kind === 'grid' ? `${GRID_CHECK}\n${L.extra || ''}` : L.check, world: L.kind === 'grid' ? WORLD : '', spec: { grid: L.grid, face: L.face || 'E' } }, 120000);
    btn.disabled = false; btn.querySelector('span').textContent = 'Run & check';
    if (!res) { feedback('try', 'Python is still loading. Try again in a moment.'); return; }
    const q = load();
    const outBlock = (res.out ? `<pre class="lprint">${esc(res.out.slice(-3000))}</pre>` : '') + (res.err ? `<pre class="lerr">${esc(res.err.slice(-2000))}</pre>` : '');
    const finish = () => {
      if (res.ok) { win(outBlock); return; }
      q.tries[L.id] = (q.tries[L.id] || 0) + 1; save(q);
      feedback('try', res.msg || (res.err ? 'Your code stopped with an error. Read it below, fix that line, and run again.' : 'Not quite yet.'), outBlock + ((q.tries[L.id] || 0) >= 2 ? '<p class="dim">Stuck? Press Hint, or ⋯ → Show an answer.</p>' : ''));
    };
    if (L.kind === 'grid' && res.world) play(res.world.steps, finish); else finish();
  }
  function showAnswer() {
    if (!ed) return; ed.setValue(L.solution); feedback('hint', 'Here is one answer. Read it line by line, then press Run & check.');
  }
  function win(outBlock) {
    const p = load(); const first = !p.done[L.id]; const tries = p.tries[L.id] || 0;
    const before = levelOf(p.xp).n; const got = [];
    if (first) {
      p.done[L.id] = { at: Date.now(), tries }; p.xp += L.xp;
      if (L.kind !== 'quiz' && tries === 0) p.firstTry = (p.firstTry || 0) + 1;
      if (!p.days.includes(today())) p.days.push(today());
      const award = (id, cond) => { if (cond && !p.badges.includes(id)) { p.badges.push(id); got.push(BADGES.find((b) => b.id === id)); } };
      award('first', true); award('streak3', streakOf(p.days) >= 3); award('streak7', streakOf(p.days) >= 7);
      award('firsttry', p.firstTry >= 5); award('debugger', L.kind !== 'quiz' && tries > 0);
      for (const t of TRACKS) award(t.id, t.lessons.every((l) => p.done[l.id]));
      save(p);
    }
    const up = levelOf(p.xp).n > before;
    const nx = nextOf(p) && (L.track.lessons[L.index + 1] || nextOf(p));
    ui.celebrate && ui.celebrate(first ? 'big' : 'small');
    feedback('win', '', `<div class="lwin"><b>${first ? ['Brilliant!', 'You got it!', 'Nailed it!', 'Great work!'][Math.floor(Math.random() * 4)] : 'Correct again!'}</b>
      ${first ? `<span class="lplus">+${L.xp} XP</span>` : ''}${up ? `<span class="lplus">Level up: ${esc(levelOf(p.xp).name)}!</span>` : ''}
      ${got.map((b) => `<span class="lplus">${b.icon} ${esc(b.name)}</span>`).join('')}
      ${L.explain ? `<p>${esc(L.explain)}</p>` : ''}${outBlock}
      <div class="prow">${nx ? `<button class="btn primary" id="lNext">Next: ${esc(nx.title)}</button>` : ''}<button class="btn" id="lHome">All lessons</button></div></div>`);
    if ($('lNext')) $('lNext').onclick = () => go(`learn/${nx.id}`);
    $('lHome').onclick = () => go('learn');
    if (first) confetti();
    const xpTag = $('view').querySelector('.lxp'); if (xpTag) xpTag.textContent = '✓ Done';
  }
  function confetti() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const host = document.createElement('div'); host.className = 'confetti'; host.setAttribute('aria-hidden', 'true');
    const cols = ['#e8963a', '#3776ab', '#2f9e44', '#ae3ec9', '#ffd43b', '#e03131'];
    for (let i = 0; i < 70; i++) { const s = document.createElement('i'); s.style.left = `${Math.random() * 100}%`; s.style.background = cols[i % cols.length]; s.style.animationDelay = `${Math.random() * 0.4}s`; s.style.setProperty('--dx', `${(Math.random() - 0.5) * 200}px`); host.appendChild(s); }
    document.body.appendChild(host); setTimeout(() => host.remove(), 2600);
  }

  // ---------- Pip's board ----------
  const BONE = '<svg viewBox="0 0 40 20" aria-hidden="true"><path d="M8 4a4 4 0 1 1 4 6h16a4 4 0 1 1 4-6 4 4 0 1 1 0 12 4 4 0 1 1-4-6H12a4 4 0 1 1-4 6 4 4 0 1 1 0-12z" fill="#f4ead7" stroke="#b9a27a" stroke-width="1.6"/></svg>';
  const HOME = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M6 20L20 7l14 13v14H6z" fill="#e03131"/><rect x="10" y="20" width="20" height="14" fill="#fff3e2"/><rect x="17" y="24" width="7" height="10" fill="#8a5a2b"/><path d="M4 21L20 6l16 15" stroke="#9b1c1c" stroke-width="3" fill="none" stroke-linecap="round"/></svg>';
  let board = null;
  function drawBoard(grid, face) {
    const host = $('lBoard'); if (!host) return;
    const rows = grid.length; const cols = Math.max(...grid.map((r) => r.length));
    let pip = null; const bones = [];
    host.style.setProperty('--cols', cols); host.style.setProperty('--rows', rows);
    host.setAttribute('aria-label', `A ${cols} by ${rows} board. Pip must reach the house${grid.join('').includes('B') ? ' and fetch every bone' : ''}.`);
    host.innerHTML = grid.map((r, ri) => [...r.padEnd(cols, '#')].map((ch, ci) => {
      if (ch === 'P') pip = [ri, ci];
      if (ch === 'B') bones.push(`${ri},${ci}`);
      return `<div class="lcell ${ch === '#' ? 'wall' : (ri + ci) % 2 ? 'g1' : 'g2'}" data-rc="${ri},${ci}">${ch === 'B' ? `<i class="bone">${BONE}</i>` : ch === 'H' ? `<i class="home">${HOME}</i>` : ''}</div>`;
    }).join('')).join('') + `<div class="pip" id="lPip">${sprite('corgi')}</div>`;
    board = { pip };
    placePip(pip[0], pip[1], face, false);
  }
  const ANG = { E: '', W: 'scaleX(-1)', N: 'rotate(-90deg)', S: 'rotate(90deg)' };
  function placePip(r, c, face, ev) {
    const el = $('lPip'); if (!el) return;
    el.style.setProperty('--r', r); el.style.setProperty('--c', c);
    el.querySelector('svg').style.transform = ANG[face] || '';
    el.classList.toggle('walk', ev === 'move'); el.classList.toggle('bonk', ev === 'bonk' || ev === 'nobone');
  }
  function play(steps0, done) {
    // very long runs (a loop that never ends) replay the start, then jump to where Pip stopped
    const steps = steps0.length > 160 ? [...steps0.slice(0, 60), ...steps0.slice(-3)] : steps0;
    for (const [r, c, , ev] of steps0) if (ev === 'fetch') { const b = document.querySelector(`.lcell[data-rc="${r},${c}"] .bone`); if (b && steps !== steps0) b.classList.add('got'); }
    const speed = steps.length > 60 ? 70 : steps.length > 25 ? 140 : 260;
    let i = 1;
    const tick = () => {
      if (!$('lPip')) return;
      if (i >= steps.length) { anim = null; done(); return; }
      const [r, c, f, ev] = steps[i++];
      placePip(r, c, f, ev);
      if (ev === 'fetch') { const b = document.querySelector(`.lcell[data-rc="${r},${c}"] .bone`); if (b) b.classList.add('got'); }
      anim = setTimeout(tick, speed);
    };
    tick();
  }
  return { renderHome, renderLesson, progress: () => { const p = load(); return { xp: p.xp, streak: streakOf(p.days), level: levelOf(p.xp).name, next: nextOf(p) }; } };
}
