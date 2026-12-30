// pocnote's built-in coding model: an open-weight model that runs on this device with WebGPU,
// through Transformers.js. Nothing is sent to a server; the weights download once and stay in
// the browser's cache. Module worker, so generation never freezes the editor.
import {
  AutoProcessor, Gemma4ForConditionalGeneration, Qwen3_5ForConditionalGeneration, TextStreamer,
} from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.4.0';

const CLASSES = { Gemma4ForConditionalGeneration, Qwen3_5ForConditionalGeneration };
let processor = null, model = null, loaded = '', loading = null, cfgNow = null;
const post = (m) => self.postMessage(m);

async function load(cfg) {
  if (loaded === cfg.key) return;
  if (loading && cfgNow && cfgNow.key === cfg.key) return loading;
  cfgNow = cfg;
  loading = (async () => {
    if (model) { try { await model.dispose(); } catch { /* old model */ } model = null; }
    const files = new Map();
    const progress = (i) => {
      if (i.status === 'progress_total') post({ type: 'progress', p: i.progress });
      else if (i.status === 'progress' && i.file) {
        files.set(i.file, [i.loaded || 0, i.total || 0]);
        let a = 0, b = 0; for (const [x, y] of files.values()) { a += x; b += y; }
        if (b) post({ type: 'progress', p: (100 * a) / b });
      }
    };
    processor = await AutoProcessor.from_pretrained(cfg.id, { progress_callback: progress });
    model = await CLASSES[cfg.cls].from_pretrained(cfg.id, { dtype: cfg.dtype, device: 'webgpu', progress_callback: progress });
    loaded = cfg.key;
  })();
  try { await loading; } finally { loading = null; }
}

function promptFor(fam, messages) {
  if (fam === 'gemma') {
    // thinking off: no <|think|> token in the system prompt
    return processor.apply_chat_template(messages, { enable_thinking: false, add_generation_prompt: true });
  }
  // Qwen3.5: ChatML with an empty thought block, so the model answers straight away
  return messages.map((m) => `<|im_start|>${m.role}\n${m.content}<|im_end|>\n`).join('') + '<|im_start|>assistant\n<think>\n\n</think>\n\n';
}

async function chat(id, cfg, messages, maxTokens) {
  await load(cfg);
  const prompt = promptFor(cfg.fam, messages);
  const inputs = processor.tokenizer(prompt, { add_special_tokens: false });
  let text = '';
  const streamer = new TextStreamer(processor.tokenizer, {
    skip_prompt: true, skip_special_tokens: true,
    callback_function: (t) => { text += t; post({ type: 'token', id, t }); },
  });
  const out = await model.generate({ ...inputs, max_new_tokens: maxTokens, do_sample: false, streamer });
  try {
    const n = inputs.input_ids.dims.at(-1);
    text = processor.tokenizer.batch_decode(out.slice(null, [n, null]), { skip_special_tokens: true })[0];
  } catch { /* keep the streamed text */ }
  return text.replace(/<\|im_end\|>|<end_of_turn>|<turn\|>/g, '').replace(/^[\s\S]*<\/think>/, '').trim();
}

self.onmessage = async (e) => {
  const m = e.data;
  try {
    if (m.type === 'load') { await load(m.cfg); post({ type: 'ready', key: m.cfg.key }); }
    else if (m.type === 'chat') { const text = await chat(m.id, m.cfg, m.messages, m.max || 512); post({ type: 'done', id: m.id, text }); }
  } catch (err) {
    post({ type: 'error', id: m.id, text: String((err && err.message) || err) });
  }
};
