# Which coding model pocnote runs, and why

Checked on 31 December 2026. Re-check every few months: small models change fast.

## Bottom line

- **The built-in AI runs on the CPU, never the GPU.** It uses wllama 4.1 (llama.cpp compiled to WebAssembly). It works on any computer or phone browser, with no GPU, no WebGPU, no server and no account.
- **Default model: K2-Horizon-0.9B** (MBZUAI IFM, Apache 2.0), Q4_K_M GGUF, 0.67 GB, downloaded once into the browser's private storage.
- **Other choice: Qwen3.5 2B** (Alibaba, Apache 2.0), Q4_K_M GGUF, 1.3 GB.
- **On a connected machine:** any model served by llama.cpp, Ollama or vLLM, through `POCNOTE_LLM`.

## Why K2-Horizon-0.9B

| | K2-Horizon-0.9B | Qwen3.5 2B |
|---|---|---|
| HumanEval+ / MBPP+ / LiveCodeBench v6 (K2-Horizon model card) | 79.9 / 68.0 / 37.4 | 75.6 / 67.7 / 29.8 |
| Download (Q4_K_M) | 0.67 GB | 1.3 GB |
| CPU speed in our test (2 slow cores, one thread) | about 6.5 tokens/s | about 3.3 tokens/s |
| Fill in the middle (complete at the cursor) | Yes | No |

Gemma 4 E2B scores higher (LiveCodeBench v6 44%, Google's figure) but its download is 3.4 GB and it is built for GPU use in the browser, so it does not fit the CPU-only rule.

## Settings that were tested

- **Write, fix, explain:** K2's `think_fast` mode (a short thought before the answer), the instruction "reply with one python code block", temperature 0, frequency penalty 0.2, presence penalty 0.1. Without the penalty, or with no thinking, the model sometimes loops on long prompts.
- **Complete at the cursor:** fill in the middle (`<|fim_prefix|>…<|fim_suffix|>…<|fim_middle|>`), using the cells above and the code after the cursor; it stops at the first blank line or the next `def`/`class`.
- **Always stream:** wllama's non-streamed result can drop lines; pocnote builds the text from the stream.
- Test: `tests/ai_test.py` (real model, real app). On a 2-core test machine: model ready in 19 s after download, a code answer in about 55 s, a completion in about 4 s. Laptops with more cores and multi-threading are several times faster (the app sends the headers that turn multi-threading on).

## Not chosen

- Qwen 3.7: no open weights (API only).
- DeepSeek: no small model; V4.1-Flash is 552B parameters.
- Qwen2.5-Coder: superseded.

## Sources

- K2-Horizon-0.9B: https://huggingface.co/IFM/K2-Horizon-0.9B (arXiv 2611.21003); GGUF: https://huggingface.co/IFM/K2-Horizon-0.9B-GGUF
- Qwen3.5 2B GGUF: https://huggingface.co/unsloth/Qwen3.5-2B-GGUF
- wllama: https://github.com/ngxson/wllama
- Gemma 4 model card: https://ai.google.dev/gemma/docs/core/model_card_4
