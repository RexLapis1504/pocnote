// Live co-editing: several people edit one notebook at the same time.
// The notebook is a Yjs document (a CRDT), so edits from everyone merge without clashes.
// Edits travel through a live-session room on the pocnote relay, which passes them on and keeps none.
// Each person runs cells on their own Python; outputs are not shared.
const YJS = 'https://cdn.jsdelivr.net/npm/yjs@13.6.27/+esm';
const COLORS = ['#e8590c', '#2f9e44', '#1c7ed6', '#ae3ec9', '#f08c00', '#0c8599', '#e03131', '#5c7cfa'];
const NAMES = ['Corgi', 'Kitty', 'Crab', 'Otter', 'Panda', 'Koala', 'Fox', 'Owl', 'Hedgehog', 'Penguin'];
const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
// the smallest single replacement that turns a into b (keeps everyone's cursors and merges well)
export function diff(a, b) {
  let s = 0; const n = Math.min(a.length, b.length);
  while (s < n && a.charCodeAt(s) === b.charCodeAt(s)) s++;
  let e = 0; while (e < n - s && a.charCodeAt(a.length - 1 - e) === b.charCodeAt(b.length - 1 - e)) e++;
  return { at: s, del: a.length - s - e, ins: b.slice(s, b.length - e) };
}

export function makeLive(ui) {
  const { RELAY, store, prefs, savePrefs, toast, esc, cellOf, uid } = ui;
  let Y = null;
  const sessions = new Map(); // notebook id -> session

  const me = () => {
    const u = ui.member && ui.member();
    if (u) return { name: u.name, color: u.color, handle: u.handle };
    if (!prefs.liveName) { prefs.liveName = `${NAMES[Math.floor(Math.random() * NAMES.length)]} ${10 + Math.floor(Math.random() * 90)}`; savePrefs(); }
    if (!prefs.liveColor) { prefs.liveColor = COLORS[Math.floor(Math.random() * COLORS.length)]; savePrefs(); }
    return { name: prefs.liveName, color: prefs.liveColor };
  };
  const rnd = (n, chars) => [...crypto.getRandomValues(new Uint8Array(n))].map((x) => chars[x % chars.length]).join('');
  const linkOf = (s) => `${location.origin}${location.pathname}#live=${s.code}.${s.key}`;

  async function open(nb, code, key, seed) {
    if (!Y) Y = await import(YJS);
    const old = sessions.get(nb.id); if (old) return old;
    const doc = new Y.Doc();
    const s = { nb, code, key, doc, cells: doc.getArray('cells'), meta: doc.getMap('meta'), ws: null, peers: new Map(), you: '', synced: false, closed: false, tries: 0, applying: false };
    sessions.set(nb.id, s);
    if (seed) { // the person who starts the session puts the notebook in
      doc.transact(() => {
        s.meta.set('name', nb.name);
        for (const c of nb.cells) s.cells.push([cellMap(c)]);
      }, 'local');
      s.synced = true;
    }
    doc.on('update', (u, origin) => { if (origin !== 'remote') { if (s.send) s.send({ t: 'up', u: b64(u) }); } else if (!s.applying) ui.onRemote(s); });
    connect(s);
    return s;
  }
  function cellMap(c) {
    const m = new Y.Map(); m.set('id', c.id); m.set('type', c.type); const t = new Y.Text(); t.insert(0, c.src || ''); m.set('src', t); return m;
  }
  // What a peer says about itself, unless the relay vouched for a signed-in member's name.
  const who = (s, id, w) => { const p = s.peers.get(id) || {}; s.peers.set(id, p.verified ? { ...w, ...p } : { ...p, ...w }); };
  async function connect(s) {
    let ws;
    const mt = ui.wsTicket ? await ui.wsTicket().catch(() => null) : null;
    if (s.closed) return;
    try { ws = new WebSocket(`${RELAY.replace(/^http/, 'ws')}/link?role=peer&code=${s.code}&key=${encodeURIComponent(s.key)}${mt ? `&mt=${encodeURIComponent(mt)}` : ''}`); } catch { toast('Cannot reach the pocnote relay.'); return; }
    s.ws = ws;
    ws.onmessage = (e) => {
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.t === 'welcome') {
        s.you = m.you; s.tries = 0; s.verified = !!m.member;
        for (const [id, mem] of Object.entries(m.members || {})) s.peers.set(id, { ...mem, verified: true });
        // ask everyone for what we miss, and tell them who we are
        send({ t: 'sv', sv: b64(Y.encodeStateVector(s.doc)), who: me() });
        if (!m.peers.length && !s.synced) { // nobody else is here: this notebook is the starting point
          s.doc.transact(() => { s.meta.set('name', s.nb.name); for (const c of s.nb.cells) s.cells.push([cellMap(c)]); }, 'local');
          s.synced = true;
        }
        ui.onPeers(s);
      } else if (m.t === 'peer') {
        if (m.on) { s.peers.set(m.id, m.member ? { ...m.member, verified: true } : { name: '…', color: '#888' }); send({ t: 'sv', sv: b64(Y.encodeStateVector(s.doc)), who: me() }, m.id); }
        else { s.peers.delete(m.id); ui.onCursor(s); }
        ui.onPeers(s);
      } else if (m.t === 'sv') {
        if (m.who) who(s, m.from, m.who);
        send({ t: 'up', u: b64(Y.encodeStateAsUpdate(s.doc, unb64(m.sv))), who: me() }, m.from);
        ui.onPeers(s);
      } else if (m.t === 'up') {
        if (m.who) who(s, m.from, m.who);
        Y.applyUpdate(s.doc, unb64(m.u), 'remote');
        if (!s.synced) { s.synced = true; ui.onRemote(s); ui.onPeers(s); }
      } else if (m.t === 'cur') {
        if (m.who) who(s, m.from, m.who); const p = s.peers.get(m.from) || {}; p.cell = m.cell; p.pos = m.pos; s.peers.set(m.from, p); ui.onCursor(s);
      }
    };
    ws.onclose = (e) => {
      if (s.closed) return;
      if (e.code === 1006 || e.code === 1001 || e.code === 1000) { if (s.tries++ < 20) setTimeout(() => { if (!s.closed) connect(s); }, Math.min(10000, 500 * 2 ** s.tries)); }
      ui.onPeers(s);
    };
    function send(obj, to) { try { if (s.ws && s.ws.readyState === 1) s.ws.send(JSON.stringify(to ? { ...obj, to } : obj)); } catch { /* closed */ } }
    s.send = send;
  }

  // The notebook changed here: bring the shared document in line (structure, then text).
  function push(s) {
    if (!s || !s.synced || s.applying) return;
    const nb = s.nb;
    s.doc.transact(() => {
      if (s.meta.get('name') !== nb.name) s.meta.set('name', nb.name);
      const want = nb.cells.map((c) => c.id);
      // remove cells that are gone here
      for (let i = s.cells.length - 1; i >= 0; i--) if (!want.includes(s.cells.get(i).get('id'))) s.cells.delete(i, 1);
      // insert or move so the order matches
      for (let i = 0; i < nb.cells.length; i++) {
        const c = nb.cells[i];
        const at = s.cells.toArray().findIndex((m) => m.get('id') === c.id);
        if (at === i) continue;
        if (at >= 0) { const m = s.cells.get(at); const copy = new Y.Map(); copy.set('id', c.id); copy.set('type', m.get('type')); const t = new Y.Text(); t.insert(0, m.get('src').toString()); copy.set('src', t); s.cells.delete(at, 1); s.cells.insert(i, [copy]); }
        else s.cells.insert(i, [cellMap(c)]);
      }
      for (let i = 0; i < nb.cells.length; i++) {
        const c = nb.cells[i]; const m = s.cells.get(i);
        if (m.get('type') !== c.type) m.set('type', c.type);
        const t = m.get('src'); const cur = t.toString();
        if (cur !== c.src) { const d = diff(cur, c.src); if (d.del) t.delete(d.at, d.del); if (d.ins) t.insert(d.at, d.ins); }
      }
    }, 'local');
  }
  // The shared document changed elsewhere: update the notebook here. Returns what changed.
  function pull(s) {
    const nb = s.nb; s.applying = true;
    try {
      const before = nb.cells.map((c) => c.id).join(',');
      const byId = new Map(nb.cells.map((c) => [c.id, c]));
      const texts = new Set();
      nb.cells = s.cells.toArray().map((m) => {
        const id = m.get('id'); const old = byId.get(id); const src = m.get('src').toString();
        if (old) { if (old.src !== src) texts.add(id); old.src = src; old.type = m.get('type'); return old; }
        return { ...cellOf(m.get('type'), src), id };
      });
      if (s.meta.get('name') && s.meta.get('name') !== nb.name) nb.name = s.meta.get('name');
      return { structure: before !== nb.cells.map((c) => c.id).join(','), texts };
    } finally { s.applying = false; }
  }
  function cursor(s, cell, pos) { if (s && s.send) s.send({ t: 'cur', cell, pos, who: me() }); }
  function start(nb) {
    const code = rnd(10, 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'); const key = rnd(32, 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789');
    nb.live = { code, key, host: true };
    return open(nb, code, key, true);
  }
  function stop(nb) {
    const s = sessions.get(nb.id); if (s) { s.closed = true; try { s.ws && s.ws.close(); } catch { /* gone */ } sessions.delete(nb.id); }
    delete nb.live;
  }
  return { start, open, stop, push, pull, cursor, me, linkOf, get: (nb) => sessions.get(nb.id), esc };
}
