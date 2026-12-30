// Running cells: on this device (the hidden kernel), your computer, or Kaggle.
import { useSyncExternalStore } from 'react';

import type { Cell, Notebook, Out, Target } from '@core/types';
import { endRun, kaggle, link, onTarget, pushOut, setMeta, startRun, store } from './state';

// ---- this device: the hidden kernel page talks to us through these hooks ----
type Pending = { out: (o: Out) => void; done: (ok: boolean) => void };
export const phone = {
  state: 'busy' as 'busy' | 'ready' | 'error', info: 'Loading Python…',
  post: (_m: object) => {},
  pending: new Map<string, Pending>(),
  completes: new Map<string, (items: { name: string }[]) => void>(),
  listeners: new Set<() => void>(),
};
const phoneChanged = () => phone.listeners.forEach((f) => f());
export function usePhone() { useSyncExternalStore((f) => { phone.listeners.add(f); return () => phone.listeners.delete(f); }, () => phone.state, () => phone.state); return phone; }

/** Messages from the kernel page. */
export function onKernelMessage(m: any) {
  if (m.type === 'ready') { phone.state = 'ready'; phone.info = `Python ${m.python} (Pyodide ${m.version})`; phoneChanged(); return; }
  if (m.type === 'failed') { phone.state = 'error'; phone.info = `Python could not load: ${m.text}`; phoneChanged(); return; }
  if (m.type === 'completions') { phone.completes.get(m.id)?.((m.items || []).map(([name]: [string]) => ({ name }))); return; }
  const p = phone.pending.get(m.id); if (!p) return;
  if (m.type === 'stream') p.out({ kind: 'stream', name: m.name, text: m.text });
  else if (m.type === 'result') p.out({ kind: 'result', text: m.text });
  else if (m.type === 'image') p.out({ kind: 'image', png: m.png });
  else if (m.type === 'error') p.out({ kind: 'error', text: m.text });
  else if (m.type === 'note') p.out({ kind: 'note', text: m.text });
  else if (m.type === 'done') { phone.pending.delete(m.id); p.done(!!m.ok); }
}
export function restartPhone() { phone.pending.forEach((p) => p.done(false)); phone.pending.clear(); phone.state = 'busy'; phone.info = 'Loading Python…'; phoneChanged(); phone.post({ type: 'restart' }); }

const runPhone = async (code: string, out: (o: Out) => void, show: (m: string) => void) => {
  if (phone.state !== 'ready') {
    if (phone.state === 'error') throw new Error(phone.info);
    show('Waiting for Python to load…');
    for (let i = 0; i < 900 && phone.state === 'busy'; i++) await new Promise((r) => setTimeout(r, 100));
    show(''); if ((phone.state as string) !== 'ready') throw new Error('Python did not finish loading. Check your connection and try again.');
  }
  return new Promise<boolean>((done) => { const id = Math.random().toString(36).slice(2); phone.pending.set(id, { out, done }); phone.post({ type: 'run', id, code }); });
};

export const targetOf = (nb: Notebook, c: Cell): Target => c.target || nb.runtime;
const fmt = (ms: number) => (ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(2)} s`);

/** Run one cell where it should run; results go to the shared run store. */
export async function runCell(nb: Notebook, c: Cell): Promise<boolean> {
  const where = targetOf(nb, c);
  startRun(c.id);
  const out = (o: Out) => pushOut(c.id, o); const show = (m: string) => setMeta(c.id, m);
  const t0 = Date.now(); let ok = false;
  try {
    if (where === 'phone') ok = await runPhone(c.src, out, show);
    else if (where === 'pc') { if (!link.online) show('Connecting to your computer…'); link.open(store.prefs.pcCode); await link.ready(); show(''); ok = await link.run(c.src, out); }
    else if (where === 'kaggle') {
      const i = nb.cells.indexOf(c); const before = nb.cells.slice(0, i).filter((k) => k.type === 'code' && k.src.trim()).map((k) => k.src);
      ok = await kaggle.run(before, c.src, !!nb.gpu, out, show);
    } else throw new Error('Colab sign-in is not switched on in this version of pocnote yet. Use your computer or Kaggle for now.');
  } catch (err: any) { show(''); out({ kind: 'error', text: err?.message || String(err) }); ok = false; }
  endRun(c.id, ok, `${ok ? '' : 'Failed, '}${fmt(Date.now() - t0)} ${onTarget(where)}`);
  return ok;
}

/** Names for the editor's suggestions, from the Python where this cell runs. */
export async function completeFor(nb: Notebook, c: Cell, tok: string, line: string): Promise<{ name: string }[]> {
  const where = targetOf(nb, c);
  if (where === 'pc') return (await link.complete(tok)) || [];
  if (where !== 'phone' || phone.state !== 'ready') return [];
  return new Promise((resolve) => {
    const id = Math.random().toString(36).slice(2); const t = setTimeout(() => { phone.completes.delete(id); resolve([]); }, 500);
    phone.completes.set(id, (items) => { clearTimeout(t); phone.completes.delete(id); resolve(items); });
    phone.post({ type: 'complete', id, tok, line });
  });
}
