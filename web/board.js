// pocnote project board: a Kanban board for one project, friendly like Basecamp, precise like Jira.
// Cards have issue keys (PN-12), a type (story, task, bug), priority, story points, an assignee,
// labels, a due date, a to-do checklist, notes and a link to a file in the project. Columns can
// have work-in-progress limits. In file projects the board is the file .pocnote/board.json, so it
// travels with the code through Git and everyone on the repo sees the same board.
export const TYPES = { story: { name: 'Story', color: '#2f9e44', icon: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2h8v12l-4-3-4 3z" fill="currentColor"/></svg>' },
  task: { name: 'Task', color: '#1c7ed6', icon: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="2" width="12" height="12" rx="3" fill="currentColor"/><path d="M5 8.2l2 2 4-4.4" stroke="#fff" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>' },
  bug: { name: 'Bug', color: '#e03131', icon: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="currentColor"/><circle cx="8" cy="8" r="2.2" fill="#fff"/></svg>' } };
export const PRIORITIES = { highest: { name: 'Highest', color: '#c92a2a', arrows: 2, up: true }, high: { name: 'High', color: '#e8590c', arrows: 1, up: true },
  medium: { name: 'Medium', color: '#f08c00', arrows: 0 }, low: { name: 'Low', color: '#1c7ed6', arrows: 1, up: false }, lowest: { name: 'Lowest', color: '#1971c2', arrows: 2, up: false } };
const prioIcon = (p) => {
  const P = PRIORITIES[p] || PRIORITIES.medium;
  if (!P.arrows) return `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 6h10M3 10h10" stroke="${P.color}" stroke-width="2" stroke-linecap="round"/></svg>`;
  const one = (y) => (P.up ? `<path d="M4 ${y + 4}l4-4 4 4" stroke="${P.color}" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>` : `<path d="M4 ${y}l4 4 4-4" stroke="${P.color}" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`);
  return `<svg viewBox="0 0 16 16" aria-hidden="true">${P.arrows === 2 ? one(2) + one(7) : one(4.5)}</svg>`;
};
const COLORS = ['#e8590c', '#2f9e44', '#1c7ed6', '#ae3ec9', '#f08c00', '#0c8599', '#e03131', '#5c7cfa'];
const hue = (s) => COLORS[[...String(s)].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length];
export const keyFor = (name) => {
  const w = String(name).replace(/[^A-Za-z0-9 ]/g, ' ').trim().split(/\s+/).filter(Boolean);
  const k = w.length === 1 ? w[0].slice(0, 3) : w.map((x) => x[0]).join('').slice(0, 4);
  return (k.toUpperCase() || 'PN').padEnd(2, 'X');
};
export function emptyBoard(name) {
  return { v: 1, key: keyFor(name), next: 1, columns: [{ id: 'todo', name: 'To do', wip: 0 }, { id: 'doing', name: 'Doing', wip: 3 }, { id: 'review', name: 'Review', wip: 0 }, { id: 'done', name: 'Done', wip: 0 }], cards: [] };
}
// Build a board from a short list, for example projects: [column, type, title, extra]
export function seedBoard(name, list) {
  const b = emptyBoard(name);
  for (const [col, type, title, extra = {}] of list) { b.cards.push({ id: `${b.key}-${b.next++}`, col, type, title, priority: 'medium', points: 0, who: '', labels: [], due: '', desc: '', todos: [], notes: [], file: '', created: Date.now(), ...extra }); }
  return b;
}

export function makeBoard(ui) {
  const { esc, toast, openSheet, closeSheet, confirmDlg, ask, md } = ui;

  // host: element to draw in. o: { load, save, files, openFile, me, title }
  async function mount(host, o) {
    let b = await o.load(); if (!b) b = emptyBoard(o.title);
    b.columns = b.columns && b.columns.length ? b.columns : emptyBoard(o.title).columns; b.cards = b.cards || [];
    const view = { q: '', mine: false, label: '' };
    let saveTimer = null;
    const commit = (now) => { b.updated = Date.now(); clearTimeout(saveTimer); const go = () => o.save(b); if (now) go(); else saveTimer = setTimeout(go, 350); };
    const today = new Date().toLocaleDateString('en-CA');
    const who = () => (o.me() || 'Me');
    const visible = (c) => (!view.q || `${c.id} ${c.title} ${c.desc} ${(c.labels || []).join(' ')} ${c.who}`.toLowerCase().includes(view.q.toLowerCase()))
      && (!view.mine || (c.who || '').toLowerCase() === who().toLowerCase()) && (!view.label || (c.labels || []).includes(view.label));

    function paint() {
      const labels = [...new Set(b.cards.flatMap((c) => c.labels || []))].sort();
      const done = b.cards.filter((c) => c.col === b.columns[b.columns.length - 1].id).length;
      const pts = (l) => l.reduce((a, c) => a + (Number(c.points) || 0), 0);
      host.innerHTML = `<div class="bd">
        <div class="bdbar"><input class="bdq" placeholder="Filter cards" value="${esc(view.q)}" aria-label="Filter cards" autocomplete="off" spellcheck="false">
          <button class="chip${view.mine ? ' on' : ''}" data-mine aria-pressed="${view.mine}">Only mine</button>
          ${labels.map((l) => `<button class="chip lbl${view.label === l ? ' on' : ''}" data-label="${esc(l)}" style="--lc:${hue(l)}">${esc(l)}</button>`).join('')}
          <span class="grow"></span><small class="dim">${done} of ${b.cards.length} done · ${pts(b.cards.filter((c) => c.col === b.columns[b.columns.length - 1].id))}/${pts(b.cards)} points</small>
          <button class="btn sm" data-cols>Columns</button><button class="btn sm primary" data-new>New card</button></div>
        <div class="bdcols">${b.columns.map((col) => {
          const cards = b.cards.filter((c) => c.col === col.id);
          const over = col.wip && cards.length > col.wip;
          return `<section class="bdcol${over ? ' over' : ''}" data-col="${col.id}" aria-label="${esc(col.name)}">
            <header><b>${esc(col.name)}</b><span class="bdn" title="${col.wip ? `Limit ${col.wip} at a time` : 'No limit'}">${cards.length}${col.wip ? `/${col.wip}` : ''}</span></header>
            <div class="bdlist">${cards.filter(visible).map(cardHtml).join('') || '<p class="bdempty">Nothing here</p>'}</div>
            <form class="bdadd" data-add="${col.id}"><input placeholder="+ Add a card" aria-label="Add a card to ${esc(col.name)}" autocomplete="off"></form></section>`;
        }).join('')}</div></div>`;
      const q = host.querySelector('.bdq');
      q.oninput = () => { view.q = q.value; const pos = q.selectionStart; paint(); const n = host.querySelector('.bdq'); n.focus(); n.setSelectionRange(pos, pos); };
      host.querySelector('[data-mine]').onclick = () => { view.mine = !view.mine; paint(); };
      host.querySelectorAll('[data-label]').forEach((x) => { x.onclick = () => { view.label = view.label === x.dataset.label ? '' : x.dataset.label; paint(); }; });
      host.querySelector('[data-new]').onclick = () => { const c = addCard(b.columns[0].id, 'New card'); open(c, true); };
      host.querySelector('[data-cols]').onclick = editColumns;
      host.querySelectorAll('.bdadd').forEach((f) => { f.onsubmit = (e) => { e.preventDefault(); const v = f.querySelector('input').value.trim(); if (!v) return; addCard(f.dataset.add, v); paint(); const n = host.querySelector(`[data-add="${f.dataset.add}"] input`); n && n.focus(); }; });
      drag();
    }
    function cardHtml(c) {
      const T = TYPES[c.type] || TYPES.task; const todos = c.todos || [];
      const late = c.due && c.due < today && c.col !== b.columns[b.columns.length - 1].id;
      return `<article class="bdcard" data-id="${esc(c.id)}" tabindex="0" role="button" aria-label="${esc(`${c.id} ${c.title}`)}">
        <div class="bdt">${esc(c.title)}</div>
        ${(c.labels || []).length ? `<div class="bdlabels">${c.labels.map((l) => `<span style="--lc:${hue(l)}">${esc(l)}</span>`).join('')}</div>` : ''}
        <div class="bdfoot"><i class="bdtype" style="color:${T.color}" title="${T.name}">${T.icon}</i><span class="bdkey">${esc(c.id)}</span>
          <i class="bdprio" title="Priority: ${(PRIORITIES[c.priority] || PRIORITIES.medium).name}">${prioIcon(c.priority)}</i>
          ${todos.length ? `<span class="bdchk${todos.every((t) => t.done) ? ' all' : ''}" title="Checklist">☑ ${todos.filter((t) => t.done).length}/${todos.length}</span>` : ''}
          ${c.due ? `<span class="bddue${late ? ' late' : ''}" title="Due ${esc(c.due)}">${esc(new Date(`${c.due}T12:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }))}</span>` : ''}
          ${c.file ? '<span class="bdfile" title="Linked file">📄</span>' : ''}
          <span class="grow"></span>${c.points ? `<span class="bdpts" title="Story points">${c.points}</span>` : ''}
          ${c.who ? `<span class="bdwho" style="--pc:${hue(c.who)}" title="${esc(c.who)}">${esc(c.who.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase())}</span>` : ''}</div></article>`;
    }
    function addCard(col, title) {
      const c = { id: `${b.key}-${b.next++}`, col, type: 'task', title, priority: 'medium', points: 0, who: '', labels: [], due: '', desc: '', todos: [], notes: [], file: '', created: Date.now() };
      b.cards.push(c); commit(); return c;
    }
    function move(id, col, before) { // before: id of the card it goes in front of, or null for the end
      const i = b.cards.findIndex((c) => c.id === id); if (i < 0) return;
      const [c] = b.cards.splice(i, 1); const was = c.col; c.col = col;
      let at = before ? b.cards.findIndex((x) => x.id === before) : -1;
      if (at < 0) { const last = b.cards.map((x) => x.col).lastIndexOf(col); at = last + 1; if (last < 0) at = b.cards.length; }
      b.cards.splice(at, 0, c);
      if (was !== col) { c.notes = [...(c.notes || []), { who: who(), at: Date.now(), text: `Moved from ${colName(was)} to ${colName(col)}`, auto: true }]; const n = b.cards.filter((x) => x.col === col).length; const lim = (b.columns.find((x) => x.id === col) || {}).wip; if (lim && n > lim) toast(`${colName(col)} now has ${n} cards; its limit is ${lim}. Finish something first.`, 5000); }
      commit();
    }
    const colName = (id) => (b.columns.find((x) => x.id === id) || { name: id }).name;

    // drag and drop with mouse, pen or finger (hold briefly on touch screens)
    function drag() {
      host.querySelectorAll('.bdcard').forEach((el) => {
        el.onclick = () => { if (!el.dataset.dragged) open(b.cards.find((c) => c.id === el.dataset.id)); delete el.dataset.dragged; };
        el.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(b.cards.find((c) => c.id === el.dataset.id)); } };
        el.onpointerdown = (e) => {
          if (e.button !== 0) return;
          const sx = e.clientX; const sy = e.clientY; let ghost = null; let timer = null; let ready = e.pointerType === 'mouse';
          if (!ready) timer = setTimeout(() => { ready = true; el.classList.add('lift'); if (navigator.vibrate) navigator.vibrate(10); }, 260);
          const up = (ev) => {
            clearTimeout(timer); document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up);
            el.classList.remove('lift');
            if (!ghost) return;
            ghost.remove(); el.classList.remove('dragging'); el.dataset.dragged = '1';
            const t = target(ev.clientX, ev.clientY); host.querySelectorAll('.bdcol.drop').forEach((x) => x.classList.remove('drop'));
            if (t) { move(el.dataset.id, t.col, t.before); paint(); }
          };
          const mv = (ev) => {
            if (!ghost) {
              if (!ready) { if (Math.hypot(ev.clientX - sx, ev.clientY - sy) > 10) { clearTimeout(timer); document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); } return; }
              if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
              const r = el.getBoundingClientRect(); ghost = el.cloneNode(true); ghost.classList.add('ghost'); ghost.style.width = `${r.width}px`; ghost.dataset.ox = sx - r.left; ghost.dataset.oy = sy - r.top;
              document.body.appendChild(ghost); el.classList.add('dragging');
            }
            ev.preventDefault();
            ghost.style.transform = `translate(${ev.clientX - ghost.dataset.ox}px, ${ev.clientY - ghost.dataset.oy}px) rotate(2deg)`;
            host.querySelectorAll('.bdcol.drop').forEach((x) => x.classList.remove('drop'));
            const t = target(ev.clientX, ev.clientY); if (t) host.querySelector(`.bdcol[data-col="${CSS.escape(t.col)}"]`).classList.add('drop');
            const cols = host.querySelector('.bdcols'); const cr = cols.getBoundingClientRect();
            if (ev.clientX > cr.right - 40) cols.scrollLeft += 14; else if (ev.clientX < cr.left + 40) cols.scrollLeft -= 14;
          };
          document.addEventListener('pointermove', mv, { passive: false }); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
        };
      });
    }
    function target(x, y) {
      const col = [...host.querySelectorAll('.bdcol')].find((c) => { const r = c.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top - 40 && y <= r.bottom + 200; });
      if (!col) return null;
      const before = [...col.querySelectorAll('.bdcard:not(.dragging)')].find((c) => { const r = c.getBoundingClientRect(); return y < r.top + r.height / 2; });
      return { col: col.dataset.col, before: before ? before.dataset.id : null };
    }

    // one card, Jira-style fields with a Basecamp-style to-do list and notes
    function open(c, fresh) {
      if (!c) return;
      const files = o.files().filter((p) => !p.startsWith('.pocnote/'));
      const save = () => { c.updated = Date.now(); commit(); };
      openSheet(`<div class="bdsheet"><div class="bdsh"><i class="bdtype" style="color:${(TYPES[c.type] || TYPES.task).color}">${(TYPES[c.type] || TYPES.task).icon}</i><span class="bdkey">${esc(c.id)}</span><span class="grow"></span><button class="btn sm danger" data-del>Delete</button></div>
        <input class="bdtitle" value="${esc(c.title)}" aria-label="Title" autocomplete="off">
        <div class="bdgrid">
          <label>Status<select data-f="col">${b.columns.map((x) => `<option value="${esc(x.id)}" ${x.id === c.col ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
          <label>Type<select data-f="type">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}" ${k === c.type ? 'selected' : ''}>${v.name}</option>`).join('')}</select></label>
          <label>Priority<select data-f="priority">${Object.entries(PRIORITIES).map(([k, v]) => `<option value="${k}" ${k === (c.priority || 'medium') ? 'selected' : ''}>${v.name}</option>`).join('')}</select></label>
          <label>Points<select data-f="points">${[0, 1, 2, 3, 5, 8, 13].map((n) => `<option value="${n}" ${Number(c.points) === n ? 'selected' : ''}>${n || 'None'}</option>`).join('')}</select></label>
          <label>Assignee<input data-f="who" value="${esc(c.who || '')}" placeholder="Nobody" list="bdPeople" autocomplete="off"></label>
          <label>Due<input data-f="due" type="date" value="${esc(c.due || '')}"></label>
          <label class="wide">Labels<input data-f="labels" value="${esc((c.labels || []).join(', '))}" placeholder="for example: data, ui" autocomplete="off"></label>
          <label class="wide">Linked file<span class="pair"><input data-f="file" value="${esc(c.file || '')}" placeholder="None" list="bdFiles" autocomplete="off"><button class="btn sm" data-openfile ${c.file ? '' : 'disabled'}>Open</button></span></label>
        </div>
        <datalist id="bdPeople">${[...new Set([who(), ...b.cards.map((x) => x.who).filter(Boolean)])].map((p) => `<option value="${esc(p)}">`).join('')}</datalist>
        <datalist id="bdFiles">${files.map((p) => `<option value="${esc(p)}">`).join('')}</datalist>
        <h3>Description</h3><textarea class="bddesc" rows="4" placeholder="What needs to happen, and how will we know it is done?">${esc(c.desc || '')}</textarea>
        <h3>To-dos <small class="dim" data-todocount></small></h3><div class="bdtodos"></div>
        <form class="bdtodoadd"><input placeholder="Add a to-do" aria-label="Add a to-do" autocomplete="off"><button class="btn sm">Add</button></form>
        <h3>Notes</h3><div class="bdnotes"></div>
        <form class="bdnoteadd"><textarea rows="2" placeholder="Write a note for the team" aria-label="Write a note"></textarea><button class="btn sm primary">Post note</button></form></div>`, (h) => {
        const title = h.querySelector('.bdtitle'); title.oninput = () => { c.title = title.value || 'Untitled'; save(); };
        if (fresh) { title.focus(); title.select(); }
        h.querySelectorAll('[data-f]').forEach((x) => {
          x.onchange = () => {
            const f = x.dataset.f; let v = x.value;
            if (f === 'labels') v = v.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
            if (f === 'points') v = Number(v);
            if (f === 'col') { move(c.id, v, null); return; }
            c[f] = v; save();
            if (f === 'file') h.querySelector('[data-openfile]').disabled = !v;
          };
        });
        h.querySelector('[data-openfile]').onclick = () => { if (c.file) { closeSheet(); paint(); o.openFile(c.file); } };
        h.querySelector('.bddesc').oninput = (e) => { c.desc = e.target.value; save(); };
        const todos = () => {
          const l = c.todos || []; h.querySelector('[data-todocount]').textContent = l.length ? `${l.filter((t) => t.done).length} of ${l.length} done` : '';
          h.querySelector('.bdtodos').innerHTML = l.map((t, i) => `<label class="bdtodo${t.done ? ' done' : ''}"><input type="checkbox" data-t="${i}" ${t.done ? 'checked' : ''}><span>${esc(t.t)}</span><button class="icon" data-tx="${i}" aria-label="Remove to-do">✕</button></label>`).join('');
          h.querySelectorAll('[data-t]').forEach((x) => { x.onchange = () => { c.todos[x.dataset.t].done = x.checked; save(); todos(); }; });
          h.querySelectorAll('[data-tx]').forEach((x) => { x.onclick = (e) => { e.preventDefault(); c.todos.splice(Number(x.dataset.tx), 1); save(); todos(); }; });
        };
        todos();
        h.querySelector('.bdtodoadd').onsubmit = (e) => { e.preventDefault(); const i = e.target.querySelector('input'); if (!i.value.trim()) return; c.todos = [...(c.todos || []), { t: i.value.trim(), done: false }]; i.value = ''; save(); todos(); };
        const notes = () => {
          h.querySelector('.bdnotes').innerHTML = (c.notes || []).length ? c.notes.slice().reverse().map((n) => `<div class="bdnote${n.auto ? ' auto' : ''}"><span class="bdwho" style="--pc:${hue(n.who)}">${esc((n.who || '?')[0].toUpperCase())}</span><div><b>${esc(n.who)}</b> <small class="dim">${esc(new Date(n.at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</small><div class="md">${n.auto ? esc(n.text) : md(n.text)}</div></div></div>`).join('') : '<p class="dim">No notes yet.</p>';
        };
        notes();
        h.querySelector('.bdnoteadd').onsubmit = (e) => { e.preventDefault(); const t = e.target.querySelector('textarea'); if (!t.value.trim()) return; c.notes = [...(c.notes || []), { who: who(), at: Date.now(), text: t.value.trim() }]; t.value = ''; save(); notes(); };
        h.querySelector('[data-del]').onclick = async () => { if (!(await confirmDlg(`Delete ${c.id}?`, `“${c.title}” is removed from the board.`, 'Delete'))) return; b.cards = b.cards.filter((x) => x !== c); commit(true); closeSheet(); paint(); };
      });
      const sheet = document.getElementById('sheet');
      const obs = new MutationObserver(() => { if (sheet.hidden) { obs.disconnect(); commit(true); paint(); } });
      obs.observe(sheet, { attributes: true, attributeFilter: ['hidden'] });
    }
    function editColumns() {
      openSheet(`<h2>Columns</h2><p class="dim">Rename columns, set how many cards may be in progress at once (0 means no limit), add or remove columns. The last column counts as done.</p>
        <div class="bdcoledit">${b.columns.map((x, i) => `<div class="pair" data-ci="${i}"><input value="${esc(x.name)}" data-cn aria-label="Column name"><input type="number" min="0" max="99" value="${x.wip || 0}" data-cw aria-label="Limit" title="Limit"><button class="icon" data-cx aria-label="Remove column" ${b.columns.length < 2 ? 'disabled' : ''}>✕</button></div>`).join('')}</div>
        <div class="prow"><button class="btn" data-cadd>Add a column</button><button class="btn primary" data-cdone>Done</button></div>
        <p class="dim">Card keys start with <b>${esc(b.key)}</b>. <button class="btn sm" data-ckey>Change</button></p>`, (h) => {
        h.querySelectorAll('[data-ci]').forEach((row) => {
          const i = Number(row.dataset.ci);
          row.querySelector('[data-cn]').oninput = (e) => { b.columns[i].name = e.target.value || 'Column'; commit(); };
          row.querySelector('[data-cw]').oninput = (e) => { b.columns[i].wip = Math.max(0, Number(e.target.value) || 0); commit(); };
          row.querySelector('[data-cx]').onclick = async () => {
            const col = b.columns[i]; const n = b.cards.filter((c) => c.col === col.id).length;
            if (n && !(await confirmDlg(`Remove ${col.name}?`, `Its ${n} card${n === 1 ? '' : 's'} move to ${b.columns[i === 0 ? 1 : 0].name}.`, 'Remove'))) return;
            const to = b.columns[i === 0 ? 1 : 0].id; b.cards.forEach((c) => { if (c.col === col.id) c.col = to; }); b.columns.splice(i, 1); commit(); editColumns();
          };
        });
        h.querySelector('[data-cadd]').onclick = () => { b.columns.splice(b.columns.length - 1, 0, { id: Math.random().toString(36).slice(2, 8), name: 'New column', wip: 0 }); commit(); editColumns(); };
        h.querySelector('[data-cdone]').onclick = () => { closeSheet(); paint(); };
        h.querySelector('[data-ckey]').onclick = async () => { const k = await ask('Card key', b.key, 'Save', 'Letters for new cards (old cards keep theirs)'); if (k) { b.key = k.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6) || b.key; commit(); editColumns(); } };
      });
    }
    paint();
    return { board: () => b, flush: () => commit(true) };
  }
  return { mount };
}
