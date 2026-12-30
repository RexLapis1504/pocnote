// Notebooks and settings. The same storage keys as the web app (pnb.v2, pnb.prefs),
// so on the web the new app opens the notebooks people already have.
import type { Cell, CellType, Data, KV, Notebook, Prefs, Project, Target } from './types';

export const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
export const cellOf = (type: CellType, src: string, target: Target | null = null): Cell => ({ id: uid(), type, src, target });

export const ALL_KEYS = ['⇥', '(', ')', '[', ']', '{', '}', ':', '=', '"', "'", '.', ',', '_', '#', '+', '-', '*', '/', '<', '>'];
export const DEFAULT_PREFS: Prefs = {
  ui: 'system', accent: '#4d8dff', code: 14, wrap: true, lineNumbers: false, complete: true, closeBrackets: true,
  keys: ['⇥', '(', ')', ':', '=', '"', '[', ']', '.', ',', '#'], haptics: true, ai: true, aiVia: 'direct', aiUrl: '', aiModel: '', aiKey: '',
  pcCode: '', kaggleToken: '', kaggleUser: '', logging: false,
};

export const WELCOME = '# Welcome to pocnote\n- **Tap a cell** to edit it, then **Run**.\n- Names from your code appear above the keyboard. Tap one to insert it.\n- **The chip at the top** chooses where code runs: this device, your computer, Kaggle or Colab.';
export const sampleNotebook = (): Notebook => ({
  id: uid(), name: 'Welcome', runtime: 'phone', updated: Date.now(), cells: [
    cellOf('text', WELCOME),
    cellOf('code', 'marks = [72, 85, 64, 91, 58]\nprint(sum(marks) / len(marks))'),
    cellOf('code', 'import matplotlib.pyplot as plt\nplt.bar(range(5), marks)\nplt.title("Marks")\nplt.show()'),
    cellOf('text', '## Heavy work\nThe next cell runs on your computer. Connect it from the chip at the top.'),
    cellOf('code', 'total = sum(i * i for i in range(10_000_000))\nprint(total)', 'pc'),
  ],
});

type Listener = () => void;

/** A tiny store: data and prefs in memory, saved to KV 250 ms after each change. */
export class Store {
  data: Data = { projects: [] };
  prefs: Prefs = { ...DEFAULT_PREFS };
  ready = false;
  private listeners = new Set<Listener>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private version = 0;
  constructor(private kv: KV) {}

  async load() {
    try { const d = JSON.parse((await this.kv.get('pnb.v2')) || 'null'); if (d && Array.isArray(d.projects)) this.data = d; } catch { /* first run */ }
    if (!this.data.projects.length) this.data = { projects: [{ id: uid(), name: 'Getting started', updated: Date.now(), notebooks: [sampleNotebook()] }] };
    try { this.prefs = { ...DEFAULT_PREFS, ...JSON.parse((await this.kv.get('pnb.prefs')) || '{}') }; } catch { /* defaults */ }
    this.ready = true; this.emit();
  }
  subscribe = (f: Listener) => { this.listeners.add(f); return () => { this.listeners.delete(f); }; };
  getVersion = () => this.version;
  private emit() { this.version++; this.listeners.forEach((f) => f()); }

  /** Call after changing data. */
  touch(p?: Project, nb?: Notebook) {
    const t = Date.now(); if (nb) nb.updated = t; if (p) p.updated = t;
    this.emit();
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => { this.kv.set('pnb.v2', JSON.stringify(this.data)); }, 250);
  }
  setPrefs(patch: Partial<Prefs>) { this.prefs = { ...this.prefs, ...patch }; this.kv.set('pnb.prefs', JSON.stringify(this.prefs)); this.emit(); }

  project(pid: string) { return this.data.projects.find((p) => p.id === pid); }
  notebook(pid: string, nid: string) { return this.project(pid)?.notebooks.find((n) => n.id === nid); }
  newProject(name: string) { const p: Project = { id: uid(), name, updated: Date.now(), notebooks: [] }; this.data.projects.unshift(p); this.touch(p); return p; }
  newNotebook(p: Project, name: string) { const n: Notebook = { id: uid(), name, runtime: 'phone', updated: Date.now(), cells: [cellOf('code', '')] }; p.notebooks.unshift(n); this.touch(p, n); return n; }
  deleteProject(p: Project) { this.data.projects = this.data.projects.filter((x) => x !== p); this.touch(); }
  deleteNotebook(p: Project, n: Notebook) { p.notebooks = p.notebooks.filter((x) => x !== n); this.touch(p); }
}

/** Recently edited notebooks across all projects. */
export const recent = (d: Data, k = 4) => d.projects.flatMap((p) => p.notebooks.map((n) => ({ p, n }))).sort((a, b) => b.n.updated - a.n.updated).slice(0, k);
export const ago = (t: number) => {
  const s = (Date.now() - t) / 1000;
  if (s < 60) return 'just now'; if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`; return new Date(t).toLocaleDateString();
};
export const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
export const preview = (n: Notebook) => { const c = n.cells.find((k) => k.type === 'code' && k.src.trim()); return c ? c.src.split('\n').slice(0, 3).join('\n') : ''; };
