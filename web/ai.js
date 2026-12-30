// pocnote's built-in coding model. It runs on this device's CPU through wllama (llama.cpp compiled to
// WebAssembly): no GPU, no server, no account. The model file downloads once from Hugging Face and
// stays in the browser's private storage (OPFS). wllama runs inference in its own worker.
import { Wllama } from 'https://cdn.jsdelivr.net/npm/@wllama/wllama@4.1.0/esm/index.js';

const WASM = { default: 'https://cdn.jsdelivr.net/npm/@wllama/wllama@4.1.0/esm/wasm/wllama.wasm' };
let w = null, key = '', loading = null;

export const loadedKey = () => key;

export async function load(cfg, onProgress) {
  if (w && key === cfg.key) return;
  if (loading) return loading;
  loading = (async () => {
    if (w) { try { await w.exit(); } catch { /* old model */ } w = null; key = ''; }
    const inst = new Wllama(WASM);
    await inst.loadModelFromHF({ repo: cfg.repo, file: cfg.file }, {
      n_gpu_layers: 0, // CPU only, by design
      n_ctx: 8192,
      progressCallback: ({ loaded, total }) => { if (total && onProgress) onProgress((100 * loaded) / total); },
    });
    w = inst; key = cfg.key;
  })();
  try { await loading; } finally { loading = null; }
}

// Streams the answer. wllama's non-streamed result can drop lines, so the text is always built from the stream.
export async function generate(prompt, { max = 512, stop = [], onToken, signal, sampling = {} } = {}) {
  if (!w) throw new Error('The coding model is not loaded.');
  const it = await w.createCompletion({ prompt, max_tokens: max, temperature: 0, stop, stream: true, abortSignal: signal, ...sampling });
  let text = '';
  for await (const ch of it) {
    const t = (ch.choices && ch.choices[0] && ch.choices[0].text) || '';
    if (t) { text += t; if (onToken) onToken(t, text); }
  }
  return text;
}
