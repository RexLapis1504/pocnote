# Which coding model pocnote runs, and why

Checked on 31 December 2026. Re-check every few months: small models change fast.

## Bottom line

- **On a computer's browser:** Gemma 4 E2B (Google, Apache 2.0). It has the best published coding score of the small models that already run in a browser with WebGPU. Download: about 3.4 GB, once.
- **On a phone:** Gemma 4 E2B phone build (2-bit, about 2.6 GB) if the phone has 8 GB of memory or more; otherwise Qwen3.5 2B (about 1.6 GB).
- **On a connected machine:** K2-Horizon-0.9B (MBZUAI IFM, Apache 2.0), served by llama.cpp or Ollama. It has the best published coding scores at its size, but it cannot run in a browser yet.
- The user can pick another model in Customise > AI. AI is hidden where no model can run, so the button never does nothing.

## What was compared

| Model | Maker, licence | Size | Coding scores (source) | Runs in a browser? |
|---|---|---|---|---|
| Gemma 4 E2B | Google, Apache 2.0 | 2.3B effective | LiveCodeBench v6 44.0%, Codeforces 633 (Google model card) | Yes: `onnx-community/gemma-4-E2B-it-ONNX`, Transformers.js, WebGPU |
| Gemma 4 E4B | Google, Apache 2.0 | 4.5B effective | LiveCodeBench v6 52.0% (Google model card) | ONNX exists, but the download is too large for most browsers |
| K2-Horizon-0.9B | MBZUAI IFM, Apache 2.0 | 0.9B (1.1B with embeddings) | HumanEval+ 79.9, MBPP+ 68.0, LiveCodeBench v6 37.4 (IFM model card) | No: custom architecture, GGUF needs llama.cpp b11454 or newer. Reasoning model: best results need long outputs |
| Qwen3.5 2B | Alibaba, Apache 2.0 | 2B | HumanEval+ 75.6, MBPP+ 67.7, LiveCodeBench v6 29.8 (from the K2-Horizon card) | Yes: `onnx-community/Qwen3.5-2B-ONNX-OPT` |
| Qwen3.5 0.8B | Alibaba, Apache 2.0 | 0.8B | HumanEval+ 16.5, LiveCodeBench v6 6.6 (from the K2-Horizon card) | Yes: `onnx-community/Qwen3.5-0.8B-ONNX-OPT` |
| Qwen2.5-Coder 0.5B to 7B | Alibaba | | Superseded | Yes (WebLLM) |
| Qwen 3.7 | Alibaba | | | No open weights: API only (Max, Plus, Flash) |
| DeepSeek V4 / V4.1-Flash | DeepSeek, MIT | 284B to 1.6T MoE | Strong, but far too large for a device | No. Use through an AI service |

Scores from different model cards use different test setups, so compare them only roughly.

## How it runs

- `web/aiworker.js` loads Transformers.js 4.4.0 from jsDelivr in a module worker, with `device: 'webgpu'`.
- Thinking is off for speed: Gemma without the `<|think|>` token; Qwen3.5 with an empty `<think></think>` block.
- The weights come from Hugging Face once and stay in the browser cache.

## Sources

- Gemma 4 model card: https://ai.google.dev/gemma/docs/core/model_card_4
- K2-Horizon-0.9B: https://huggingface.co/IFM/K2-Horizon-0.9B and arXiv 2611.21003
- Qwen 3.7 has no open weights: https://www.thinkfacility.com/blog/qwen-models-explained-qwen3-8-max-flash-27b/
- Qwen3.5 in the browser: https://huggingface.co/spaces/webml-community/Qwen3.5-WebGPU
