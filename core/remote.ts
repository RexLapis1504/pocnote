// Where code runs, away from this device: your computer (through the relay) and Kaggle.
// Ported from the tested web app; no UI here, so every platform shares it.
import type { Out } from './types';
import { uid } from './store';

export const RELAY_DEFAULT = 'https://pocnote-relay.ebhanan-sai.workers.dev';
export const CODE_OK = /^[A-HJ-NP-Z2-9]{10}$/;
export const normCode = (s: string) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
export const niceCode = (c: string) => `${c.slice(0, 5)}-${c.slice(5)}`;
export const agentCommand = (site: string) => `python -c "import urllib.request as u;exec(u.urlopen(u.Request('${site}/pocnote.py',None,{'User-Agent':'pocnote'})).read())"`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const stripAnsi = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, '');

// ---------------- your computer ----------------
export type PcState = 'off' | 'busy' | 'ready' | 'error';
export interface PcInfo { host: string; os: string; python: string; dir: string; llm: boolean }
interface Pending { out?: (o: Out) => void; finish: (v: any) => void }
export const OFFLINE = 'Your computer is offline. Run pocnote on it again; the pairing code stays the same.';

export class ComputerLink {
  state: PcState = 'off';
  note = 'Not connected';
  info: PcInfo | null = null;
  online = false;
  private ws: WebSocket | null = null;
  private pending = new Map<string, Pending>();
  private waiters: ((ok: boolean) => void)[] = [];
  private tries = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private beat: ReturnType<typeof setInterval> | null = null;
  private listeners = new Set<() => void>();
  code = '';
  constructor(private relay = RELAY_DEFAULT) {}

  onChange(f: () => void) { this.listeners.add(f); return () => { this.listeners.delete(f); }; }
  private set(state: PcState, note?: string) { this.state = state; if (note) this.note = note; this.listeners.forEach((f) => f()); }
  private fail(text: string) { for (const h of this.pending.values()) { h.out?.({ kind: 'error', text }); h.finish(false); } this.pending.clear(); }

  /** Start (or keep) the link for this pairing code. */
  open(code: string) {
    if (!CODE_OK.test(code)) { this.set('off', 'Not connected'); return; }
    if (this.code !== code) { this.close(); this.code = code; }
    if (this.ws && this.ws.readyState <= 1) return;
    if (this.timer) clearTimeout(this.timer);
    this.set('busy', 'Connecting…');
    let ws: WebSocket;
    const url = `${this.relay.replace(/^http/, 'ws')}/link?role=app&code=${code}`;
    // Phone apps send no Origin of their own, so they name pocnote's site. Browsers send their own and must get a plain call.
    const native = typeof navigator !== 'undefined' && (navigator as any).product === 'ReactNative';
    try { ws = native ? new (WebSocket as any)(url, [], { headers: { Origin: 'https://pocnote.pages.dev' } }) : new WebSocket(url); } catch { this.set('error', 'Cannot reach the pocnote relay.'); return; }
    this.ws = ws;
    ws.onopen = () => { this.tries = 0; if (this.beat) clearInterval(this.beat); this.beat = setInterval(() => { if (ws.readyState === 1) ws.send('ping'); }, 30000); };
    ws.onmessage = (ev) => this.onMessage(String(ev.data));
    ws.onclose = () => {
      if (this.ws !== ws) return;
      if (this.beat) clearInterval(this.beat);
      this.ws = null; this.online = false; this.fail('The link to your computer dropped. Run the cell again.');
      if (!this.code) { this.set('off', 'Not connected'); return; }
      this.set('busy', 'Reconnecting…');
      this.timer = setTimeout(() => this.open(this.code), Math.min(30000, 1000 * 2 ** this.tries++));
    };
  }
  close() {
    const ws = this.ws; this.ws = null; this.code = ''; this.info = null; this.online = false;
    if (this.timer) clearTimeout(this.timer); if (this.beat) clearInterval(this.beat);
    try { ws?.close(); } catch { /* gone */ }
    this.fail('Disconnected.'); this.set('off', 'Not connected');
  }
  private onMessage(raw: string) {
    if (raw === 'pong') return;
    let m: any; try { m = JSON.parse(raw); } catch { return; }
    const h = m.id != null ? this.pending.get(m.id) : undefined;
    if (m.t === 'welcome') { this.online = !!m.agent; if (!m.agent) { this.set('error', OFFLINE); this.waiters.splice(0).forEach((w) => w(false)); } }
    else if (m.t === 'agent') { this.online = !!m.on; if (!m.on) { this.fail('Your computer went offline during the run.'); this.set('error', OFFLINE); } }
    else if (m.t === 'hello') { this.info = m; this.online = true; this.set('ready', `Connected to ${m.host}`); this.waiters.splice(0).forEach((w) => w(true)); }
    else if (m.t === 'out' && h?.out) {
      if (m.kind === 'stream') h.out({ kind: 'stream', name: m.name, text: m.text });
      else if (m.kind === 'image') h.out({ kind: 'image', png: m.png });
      else if (m.kind === 'result') h.out({ kind: 'result', text: m.text });
      else if (m.kind === 'error') h.out({ kind: 'error', text: stripAnsi(m.text) });
    } else if (m.t === 'done' && h) { this.pending.delete(m.id); h.finish(!!m.ok); }
    else if ((m.t === 'complete' || m.t === 'llm') && h) { this.pending.delete(m.id); h.finish(m); }
    else if (m.t === 'error') {
      if (h) { this.pending.delete(m.id); h.out?.({ kind: 'error', text: m.text }); h.finish(false); }
      if (/offline/i.test(m.text || '')) { this.online = false; this.set('error', OFFLINE); }
    }
  }
  /** Wait until the computer has said hello, or fail with a clear message. */
  async ready(ms = 8000) {
    if (!CODE_OK.test(this.code)) throw new Error('Your computer is not connected. Open Where code runs > Your computer and follow the two steps.');
    if (this.ws && this.ws.readyState === 1 && this.online && this.info) return;
    this.open(this.code);
    const ok = await new Promise<boolean>((res) => { this.waiters.push(res); setTimeout(() => res(false), ms); });
    if (!ok) throw new Error(this.state === 'error' ? this.note : OFFLINE);
  }
  private send(msg: object, h?: Pending) {
    const id = uid(); if (h) this.pending.set(id, h);
    try { this.ws!.send(JSON.stringify({ ...msg, id })); } catch { this.pending.delete(id); h?.finish(false); }
    return id;
  }
  run(code: string, out: (o: Out) => void) { return new Promise<boolean>((finish) => { this.send({ t: 'run', code }, { out, finish }); }); }
  interrupt() { if (this.online) this.send({ t: 'interrupt' }); }
  restart() { if (this.online) this.send({ t: 'restart' }); }
  complete(tok: string) {
    if (!this.ws || this.ws.readyState !== 1 || !this.online) return Promise.resolve<{ name: string }[] | null>(null);
    return new Promise<{ name: string }[] | null>((resolve) => {
      const id = this.send({ t: 'complete', tok }, { finish: (m: any) => { clearTimeout(t); resolve(m && m.items ? m.items : null); } });
      const t = setTimeout(() => { this.pending.delete(id); resolve(null); }, 700);
    });
  }
  chat(body: object) {
    return new Promise<any>((resolve, reject) => {
      const id = this.send({ t: 'llm', body }, { finish: (m: any) => { clearTimeout(t); if (!m || m.error) reject(new Error((m && m.error) || 'Your computer did not answer.')); else resolve(m.json); } });
      const t = setTimeout(() => { this.pending.delete(id); reject(new Error('Your AI model took too long to answer.')); }, 120000);
    });
  }
}

// ---------------- Kaggle ----------------
export const PY_PRELUDE = `import os as _pk_os, warnings as _pk_w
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
export const splitImages = (s: string): [string, string[]] => { const imgs: string[] = []; const text = String(s || '').replace(IMG_RE, (_m, b) => { imgs.push(b); return ''; }); return [text, imgs]; };
const CELL_MARK = '<<PIKKO_CELL>>';

export class Kaggle {
  private lock: Promise<unknown> = Promise.resolve();
  constructor(private relay = RELAY_DEFAULT, private token = () => '', private user = () => '') {}
  private auth() {
    const t = this.token().trim(); if (!t) return '';
    if (t.startsWith('{')) { try { const j = JSON.parse(t); return `Basic ${btoa(`${j.username}:${j.key}`)}`; } catch { return ''; } }
    return `Bearer ${t}`;
  }
  async call(call: string, body: object, token?: string) {
    const auth = token ? `Bearer ${token}` : this.auth(); if (!auth) throw new Error('Connect Kaggle first: Where code runs > Kaggle.');
    let r: Response;
    try { r = await fetch(`${this.relay}/kaggle/${call}`, { method: 'POST', headers: { Authorization: auth, 'Content-Type': 'application/json', Origin: 'https://pocnote.pages.dev' }, body: JSON.stringify(body) }); }
    catch { throw new Error('Cannot reach the pocnote relay. Check your internet connection.'); }
    const j: any = await r.json().catch(() => ({}));
    const e = j.error && typeof j.error === 'object' ? j.error : j;
    const bad = r.status === 401 || r.status === 403 || (call.endsWith('/IntrospectToken') && (r.status === 400 || r.status === 404));
    if (bad) throw new Error('Kaggle did not accept this token. Create a new token in your Kaggle settings and connect again.');
    if (!r.ok || (e.code && e.code >= 400)) throw new Error(`Kaggle: ${e.message || (typeof j.error === 'string' ? j.error : '') || `error ${r.status}`}`);
    return j;
  }
  /** Check a pasted token and return the Kaggle user name. */
  async whoami(token: string) {
    const t = token.trim();
    if (t.startsWith('{')) { const j = JSON.parse(t); if (!j.username || !j.key) throw new Error('That kaggle.json has no username or key.'); return j.username as string; }
    const j = await this.call('security.OAuthService/IntrospectToken', { token: t }, t);
    if (!j.active || !j.username) throw new Error('Kaggle says this token is not active. Create a new one and try again.');
    return j.username as string;
  }
  run(before: string[], src: string, gpu: boolean, out: (o: Out) => void, show: (m: string) => void) {
    const job = this.lock.then(() => this.job(before, src, gpu, out, show)); this.lock = job.catch(() => {});
    return job;
  }
  private async job(before: string[], src: string, gpu: boolean, out: (o: Out) => void, show: (m: string) => void) {
    const user = this.user(); if (!user) throw new Error('Kaggle is not connected. Open Where code runs > Kaggle and paste your Kaggle token.');
    const code = [...before, `import sys as _pk_s\nif 'matplotlib.pyplot' in _pk_s.modules: _pk_s.modules['matplotlib.pyplot'].close('all')\nprint(${JSON.stringify(CELL_MARK)})`, src].join('\n\n');
    const mark = `<<PIKKO_RUN:${uid()}>>`; const kslug = 'pocnote-runs';
    show('Sending to Kaggle…');
    const s = await this.call('kernels.KernelsApiService/SaveKernel', { slug: `${user}/${kslug}`, newTitle: kslug, text: `print('${mark}')\n${PY_PRELUDE}\n${code}\n__pikko_figs()\n`,
      language: 'python', kernelType: 'script', isPrivate: true, enableGpu: gpu, enableTpu: false, enableInternet: true,
      datasetDataSources: [], competitionDataSources: [], kernelDataSources: [], modelDataSources: [], categoryIds: [] });
    if (s.error) throw new Error(`Kaggle: ${s.error}`);
    const url = s.url ? (/^https?:/.test(s.url) ? s.url : `https://www.kaggle.com${s.url.startsWith('/') ? '' : '/'}${s.url}`) : `https://www.kaggle.com/code/${user}/${kslug}`;
    const t0 = Date.now();
    while (Date.now() - t0 < 70 * 60000) {
      await sleep(4000);
      let st: any; try { st = await this.call('kernels.KernelsApiService/GetKernelSessionStatus', { userName: user, kernelSlug: kslug }); } catch (err: any) { if (/did not accept/.test(err.message)) throw err; continue; }
      const word = String(st.status || '').toLowerCase();
      if (!/complete|error|cancel/.test(word)) { show(`${/running/.test(word) ? 'Running on Kaggle' : 'Waiting for a Kaggle machine'}… ${clock((Date.now() - t0) / 1000)}`); continue; }
      const o = await this.call('kernels.KernelsApiService/ListKernelSessionOutput', { userName: user, kernelSlug: kslug });
      let so = '', se = '';
      try { for (const r of JSON.parse(o.log || '[]')) { if (r.stream_name === 'stderr') se += r.data || ''; else so += r.data || ''; } } catch { so = String(o.log || ''); }
      if (!so.includes(mark)) continue;
      show('');
      so = so.replace(`${mark}\n`, '');
      const m = so.indexOf(CELL_MARK); if (m >= 0) so = so.slice(m + CELL_MARK.length).replace(/^\r?\n/, '');
      const [text, imgs] = splitImages(so);
      if (text) out({ kind: 'stream', name: 'stdout', text });
      imgs.forEach((png) => out({ kind: 'image', png }));
      if (!/complete/.test(word)) { out({ kind: 'error', text: `Kaggle: the job ended with an error.${se ? `\n\n${stripAnsi(se).slice(-4000)}` : st.failureMessage ? `\n\n${st.failureMessage}` : ''}\n\nOpen it on Kaggle: ${url}` }); return false; }
      return true;
    }
    throw new Error(`Kaggle: the job took longer than 70 minutes. Check it on Kaggle: ${url}`);
  }
}
