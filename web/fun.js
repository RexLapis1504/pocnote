// Just for fun, like Colab's Miscellaneous settings: little animals walk along the top bar, and
// Power level throws sparks (and can shake the editor) while you type, with a combo counter.
// All drawings are pocnote's own. Animals and Power are off by default (celebrations are on); motion stops if the device asks for reduced motion.

export const SPRITES = {
  corgi: `<svg viewBox="0 0 64 40" width="56" height="35" aria-hidden="true">
    <ellipse cx="30" cy="22" rx="20" ry="9" fill="#e8963a"/><ellipse cx="33" cy="25" rx="11" ry="5.5" fill="#fff3e2"/>
    <circle cx="51" cy="15" r="8" fill="#e8963a"/><path d="M46 9l1-9 5 7zM53 8l4-8 2 9z" fill="#e8963a"/><path d="M47 8l1-5 3 4zM54 7l2.5-4 1 5z" fill="#ffd6b0"/>
    <ellipse cx="57" cy="18" rx="4" ry="3" fill="#fff3e2"/><circle cx="60" cy="17" r="1.4" fill="#222"/><circle cx="52" cy="13" r="1.3" fill="#222"/>
    <path d="M10 18q-6-4-4 2" stroke="#e8963a" stroke-width="4" fill="none" stroke-linecap="round"/>
    <g class="legs" fill="#d07f2a"><rect x="15" y="28" width="5" height="8" rx="2"/><rect x="24" y="28" width="5" height="8" rx="2"/><rect x="36" y="28" width="5" height="8" rx="2"/><rect x="44" y="28" width="5" height="8" rx="2"/></g></svg>`,
  kitty: `<svg viewBox="0 0 64 40" width="52" height="33" aria-hidden="true">
    <path d="M8 20q-8-10 2-16" stroke="#7a7f8a" stroke-width="4" fill="none" stroke-linecap="round"/>
    <ellipse cx="28" cy="23" rx="18" ry="8" fill="#8b909b"/><circle cx="48" cy="16" r="8.5" fill="#8b909b"/>
    <path d="M42 10l1-8 6 6zM50 8l5-6 1 9z" fill="#8b909b"/><path d="M44 8l.6-4 3 3zM51 6l2.5-3 .5 4z" fill="#f3b6c2"/>
    <circle cx="45" cy="15" r="1.4" fill="#1d2027"/><circle cx="51" cy="15" r="1.4" fill="#1d2027"/><path d="M47 18.5l1 1 1-1" stroke="#1d2027" stroke-width="1" fill="none"/>
    <path d="M14 18h10M16 22h8" stroke="#6f7480" stroke-width="2" stroke-linecap="round"/>
    <g class="legs" fill="#7a7f8a"><rect x="15" y="27" width="4.5" height="9" rx="2"/><rect x="23" y="27" width="4.5" height="9" rx="2"/><rect x="33" y="27" width="4.5" height="9" rx="2"/><rect x="40" y="27" width="4.5" height="9" rx="2"/></g></svg>`,
  crab: `<svg viewBox="0 0 64 40" width="50" height="31" aria-hidden="true">
    <path d="M10 14q-6-10 4-12q-2 6 4 6zM54 14q6-10-4-12q2 6-4 6z" fill="#e2483d"/>
    <ellipse cx="32" cy="24" rx="18" ry="10" fill="#e2483d"/><ellipse cx="32" cy="21" rx="12" ry="5" fill="#f06a5d"/>
    <path d="M26 14v-6M38 14v-6" stroke="#e2483d" stroke-width="2"/><circle cx="26" cy="7" r="2.6" fill="#fff"/><circle cx="38" cy="7" r="2.6" fill="#fff"/><circle cx="26" cy="7" r="1.3" fill="#222"/><circle cx="38" cy="7" r="1.3" fill="#222"/>
    <g class="legs" stroke="#c7372e" stroke-width="2.5" stroke-linecap="round"><path d="M16 28l-6 6M18 31l-4 7M46 31l4 7M48 28l6 6"/></g></svg>`,
};

export function makeFun(prefs) {
  let timer = null;
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const animals = () => ['corgi', 'kitty', 'crab'].filter((k) => prefs[k]);

  function walk(kind) {
    if (calm() || document.hidden) return;
    const top = document.querySelector('.top'); if (!top) return;
    const el = document.createElement('div');
    const back = Math.random() < 0.5;
    el.className = `walker ${kind}${back ? ' back' : ''}`;
    el.innerHTML = SPRITES[kind];
    el.style.setProperty('--dur', `${(kind === 'crab' ? 14 : 10) + Math.random() * 6}s`);
    top.appendChild(el);
    el.addEventListener('animationend', () => el.remove());
    el.addEventListener('click', () => { el.classList.add('hop'); setTimeout(() => el.classList.remove('hop'), 500); });
  }
  function schedule() {
    clearTimeout(timer);
    const list = animals(); if (!list.length) return;
    timer = setTimeout(() => { walk(list[Math.floor(Math.random() * list.length)]); schedule(); }, 9000 + Math.random() * 16000);
  }
  function apply() {
    schedule();
    const list = animals(); if (list.length) setTimeout(() => walk(list[0]), 800); // say hello when switched on
  }

  // ---------- Power level ----------
  let combo = 0, comboTimer = null, comboEl = null;
  const COLORS = ['#ff4f7b', '#ffb020', '#4d8dff', '#1fae6b', '#8b6cff'];
  function spark(cm) {
    if (prefs.power === 'off' || !prefs.power || calm()) return;
    const c = cm.cursorCoords(true, 'window');
    for (let i = 0; i < 7; i++) {
      const p = document.createElement('i'); p.className = 'spark';
      const a = Math.random() * Math.PI * 2, d = 18 + Math.random() * 34;
      p.style.cssText = `left:${c.left}px;top:${c.top + 6}px;--x:${Math.cos(a) * d}px;--y:${Math.sin(a) * d - 14}px;background:${COLORS[(combo + i) % COLORS.length]}`;
      document.body.appendChild(p); setTimeout(() => p.remove(), 650);
    }
    if (prefs.power === 'shake') {
      const w = cm.getWrapperElement(); w.classList.remove('shake'); void w.offsetWidth; w.classList.add('shake');
    }
    combo++;
    if (!comboEl) { comboEl = document.createElement('div'); comboEl.className = 'pcombo'; document.body.appendChild(comboEl); }
    comboEl.innerHTML = `<b>${combo}</b><span>combo</span>${combo >= 50 ? '<em>Power level rising</em>' : ''}`;
    comboEl.classList.remove('bump'); void comboEl.offsetWidth; comboEl.classList.add('bump'); comboEl.hidden = false;
    clearTimeout(comboTimer); comboTimer = setTimeout(() => { combo = 0; if (comboEl) comboEl.hidden = true; }, 2500);
  }
  function attach(cm) {
    cm.on('inputRead', () => spark(cm));
    cm.on('keydown', (_, e) => { if (e.key === 'Backspace' || e.key === 'Enter') spark(cm); });
  }
  // ---------- reacting to what you do ----------
  let lastWalk = 0;
  function trot(kind) { if (Date.now() - lastWalk < 5000) return; lastWalk = Date.now(); walk(kind); }
  // Kitty mode: a cat naps in the corner, wakes up when you run code, and dozes off again.
  let nap = null; let napTimer = null;
  function napper() {
    if (!prefs.kitty || calm()) { if (nap) { nap.remove(); nap = null; } return; }
    if (!nap) {
      nap = document.createElement('div'); nap.className = 'napper asleep'; nap.innerHTML = `${SPRITES.kitty}<i class="zz">z<b>z</b><u>z</u></i>`;
      nap.title = 'Kitty mode. Run some code to wake her up.'; nap.addEventListener('click', () => react('ok'));
      document.body.appendChild(nap);
    }
  }
  function wake() { if (!nap) return; nap.classList.remove('asleep'); nap.classList.add('awake'); clearTimeout(napTimer); napTimer = setTimeout(() => { if (nap) { nap.classList.remove('awake'); nap.classList.add('asleep'); } }, 6000); }
  function react(what) {
    if (calm()) return;
    if (what === 'run') { wake(); return; }
    if (what === 'ok') { wake(); if (prefs.corgi) trot('corgi'); return; }
    if (what === 'fail' && prefs.crab) trot('crab');
  }
  // Celebrations: a burst of confetti when you solve something. On unless turned off.
  function celebrate(size = 'small') {
    if (prefs.party === false || calm()) return;
    const n = size === 'big' ? 90 : 36; const host = document.createElement('div'); host.className = 'confetti'; host.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < n; i++) {
      const p = document.createElement('i'); const x = (Math.random() - 0.5) * (size === 'big' ? 900 : 500); const y = 180 + Math.random() * 420;
      p.style.cssText = `--x:${x}px;--y:${y}px;--r:${(Math.random() * 2 - 1) * 720}deg;--d:${0.9 + Math.random() * 0.9}s;background:${COLORS[i % COLORS.length]};${i % 3 === 0 ? 'border-radius:50%;' : ''}width:${6 + Math.random() * 6}px;height:${8 + Math.random() * 8}px`;
      host.appendChild(p);
    }
    document.body.appendChild(host); setTimeout(() => host.remove(), 2200);
    if (size === 'big') { const list = animals(); if (list.length) setTimeout(() => walk(list.includes('corgi') ? 'corgi' : list[0]), 300); }
  }
  const _apply = apply;
  function applyAll() { _apply(); napper(); }
  return { apply: applyAll, attach, walk, react, celebrate };
}
