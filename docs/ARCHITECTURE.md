# pocnote architecture and module guide

**Bottom line.** pocnote is a static web app and one small Cloudflare Worker. The app runs Python in the browser with Pyodide. To run code on other machines, the app talks to the **relay** (the Worker). The relay connects the app to the user's own computer (through `pocnote.py`), to Kaggle and to Google Colab. pocnote has no server-side database. Notebooks stay in the browser.

```
 Phone or computer browser                   Cloudflare                       Other machines
┌──────────────────────────────┐   wss    ┌───────────────────────────┐   wss   ┌──────────────────────────┐
│ index.html   landing page    │          │ pocnote-relay (Worker)    │ ◄────── │ pocnote.py on the user's │
│ app.html     the app         │ ───────► │  /link   pairing rooms    │         │ computer (stdlib only)   │
│  app.js      screens, logic  │          │          (Durable Object  │         │  └ worker Python process │
│  pyworker.js Python (Pyodide)│  https   │           per code)       │  https  │                          │
│  sw.js       offline cache   │ ───────► │  /kaggle pass-through     │ ──────► │ api.kaggle.com           │
│ localStorage notebooks, prefs│          │  /colab  pass-through     │ ──────► │ colaboratory.googleapis  │
└──────────────────────────────┘          └───────────────────────────┘         └──────────────────────────┘
```

## 1. How the browser runs Python

The browser cannot run Python by itself. pocnote uses **Pyodide**. Pyodide is the normal CPython interpreter, compiled to **WebAssembly** (a fast, safe instruction format that all modern browsers run).

1. When the app opens, `pyworker.js` starts in a **Web Worker** (a background thread). Python runs there, so a long cell does not freeze the editor.
2. The worker downloads Pyodide 0.29.4 from the jsDelivr CDN (about 10 MB the first time). The service worker (`sw.js`) caches it, so the next start is fast and works offline.
3. When you run a cell, the worker reads the `import` lines and downloads the packages the cell needs, for example `numpy`, `pandas` or `matplotlib` (`loadPackagesFromImports`). Pure-Python packages can also come from PyPI with `micropip`.
4. The worker runs the code with `runPythonAsync`. It sends `print` output, the value of the last line, and errors back to the app as messages.
5. Charts use matplotlib's `Agg` backend (no screen). After the run, the worker saves each open figure as a PNG and sends it to the app.
6. Completions come from the same Python: the worker reads real names, attributes and module contents (`__pnb_complete`).

**Limits.** Python in the browser has about 2–4 GB of memory, no GPU, and no packages with native code that Pyodide has not built. It cannot stop a run in the middle, so Stop restarts it. For heavy work, run the cell on your computer or Kaggle.

## 2. Modules

### Web app (`web/`)

| File | What it does |
|---|---|
| `index.html` | Landing page. It sends `#pc=` links and the installed app straight to `app.html`. |
| `app.html` | The app's page: layout, all styles, the editor dock. It loads CodeMirror 5, marked and DOMPurify from cdnjs. |
| `app.js` | All app logic in one ES module. The sections are listed below. |
| `pyworker.js` | Python in the browser (Pyodide in a Web Worker), as described in section 1. |
| `suggest.js` | Small text helpers. The app uses only `firstToken`, which accepts one word of an AI suggestion. |
| `sw.js` | Service worker. App files load network-first and CDN files cache-first. `pocnote.py` is never cached. |
| `pocnote.py` | The computer agent, described below. The site serves it so the one-line command can fetch it. |
| `manifest.webmanifest`, `icon.svg` | Install as an app; the installed app starts at `app.html`. |
| `_headers` | Cloudflare Pages headers: no caching for `sw.js` and `pocnote.py`. |

**Sections of `app.js`** (search for `// ----------`):

| Section | Responsibility |
|---|---|
| preferences (Customise) | Settings and their defaults (`pnb.prefs` in localStorage); device detection (phone, tablet, computer). |
| data | Projects → notebooks → cells (`pnb.v2`). Saves 250 ms after each change. |
| toast, popover menus, sheets | Small UI parts. On a computer, sheets show as a right-side panel. |
| routing | `#p-<project>` and `#n-<project>-<notebook>`; the back button and links work. |
| home, project | Recent notebook cards and project list; notebook cards with a code preview. |
| .ipynb import / export | Reads and writes Colab and Jupyter files. |
| notebook | Cells: one open cell with the CodeMirror editor, run gutter with run numbers, insert bars, hold menu. |
| running | `runCell` sends the cell to the right place and records the time and the result. |
| where code runs | The relay link to your computer, Kaggle jobs, and the Colab API client. |
| phone kernel | Starts and talks to `pyworker.js`. |
| compute sheet | "Where code runs": the four places and the setup steps for each. |
| run log | Optional. It records timings and sizes, never code. |
| customise | The short settings sheet. |
| editing dock, keyboard | Phone suggestion strip, key row, Run key; Colab and Jupyter shortcuts; Vim. |
| completions | Names from the running Python plus names the notebook defines. On a computer, a grey preview that Tab accepts. On a phone, names in the strip. Enter is always a new line. |
| AI | One `chat()` function. The model can be any OpenAI-compatible service or a model on your computer. |

### Computer agent (`web/pocnote.py`)

One file that needs only standard Python 3.8 or newer.

- It makes a pairing code (10 characters, no look-alike letters) and a secret key. It keeps both in `~/.pocnote/agent.json`, so you pair each device once. `--new` makes a new code.
- It opens an **outgoing** WebSocket to the relay (`/link?role=agent`). It has its own small WebSocket client and supports `HTTPS_PROXY`. Nothing on the computer listens for connections.
- It runs cells in a **separate Python process** in `~/pocnote`. That process keeps variables between cells, sends output line by line, sends matplotlib figures as PNGs, and gives completions from `rlcompleter`.
- Stop sends an interrupt (Ctrl+Break on Windows, SIGINT on macOS and Linux). Restart starts a new process. If the process crashes, the agent reports it and starts a new one.
- Optional: `POCNOTE_LLM`, `POCNOTE_LLM_MODEL` and `POCNOTE_LLM_KEY` let the app use an AI model on that computer, for example vLLM.

### Relay (`relay/src/index.js`)

One Cloudflare Worker that all users share. It stores nothing except each room's key.

| Route | What it does |
|---|---|
| `/link?role=agent\|app&code=…` | WebSocket. Each pairing code is its own **Durable Object** (`Room`), so users never see each other's traffic. The first computer that uses a code sets its key; another computer cannot take the code over. A room accepts up to 8 devices. Replies go only to the device that asked. |
| `/kaggle/<service>/<method>` | Passes four Kaggle API calls to `api.kaggle.com/v1` with the user's own token: SaveKernel, GetKernelSessionStatus, ListKernelSessionOutput, IntrospectToken. |
| `/colab` | Passes Colab API (MCP) calls to `colaboratory.googleapis.com/mcp` with the user's own Google sign-in. |

App calls are accepted only from `pocnote.pages.dev` and its preview builds.

## 3. Where code runs

| Place | Path of a run | State between cells |
|---|---|---|
| This phone or browser | app → `pyworker.js` | Yes |
| Your computer | app → relay room → `pocnote.py` → worker Python | Yes |
| Kaggle | app → relay → Kaggle SaveKernel (private `<user>/pocnote-runs`) → poll status → read the log | No. Each run is a new batch job, so the code cells above are sent with it. |
| Colab | app → relay → Colab MCP `execute_code` in one session per notebook | Yes |

**Kaggle GPU.** Turn on "Use a GPU" under Where code runs → Kaggle. The job then runs on a Kaggle GPU (`enableGpu`). It is a batch job: it takes a minute or two to start. Kaggle gives about 30 GPU hours a week, and GPUs and internet need a phone-verified Kaggle account.

## 4. Data and privacy

- Notebooks, settings and the Kaggle token are in the browser's localStorage. Clearing site data removes them.
- The relay keeps only each room's key. Tokens and sign-ins travel with each request and are never stored or logged.
- The opt-in run log keeps timings, sizes, battery and network type. It never keeps code.

## 5. Tests (`tests/`)

| File | What it checks |
|---|---|
| `suggest.test.mjs` | Text helpers. |
| `relay_test.py` | Agent ↔ local relay ↔ app client: runs, charts, Stop, restart, crash, two devices, code ownership, other sites refused. |
| `connect_ui_test.py` | The app in a browser: typing rules, your computer, Kaggle and Colab against stand-ins. |
| `ui_test.py`, `desktop_test.py`, `flow_test.py` | Phone screens, computer keyboard and shortcuts, end-to-end flows with AI. |
| `fake_kaggle_api.py`, `fake_cloud.py`, `fake_llm.py` | Stand-ins for Kaggle, Colab and an AI service. |

The README has the commands to start the stand-ins and run each suite.

## 6. Deploy

```
cd relay && npx wrangler deploy                                        # relay
npx wrangler pages deploy web --project-name pocnote --branch main     # app and landing page
```
On Windows PowerShell, use `npx.cmd`.

## Added on 31 December 2026

- **Auto placement** (`web/app.js`, "Auto" section): each cell runs in the browser first and moves to a machine when it needs a package a browser cannot run, a GPU, more memory, or variables that live on a machine. Variables travel as pickles; functions, classes and imports travel as source (`web/pyworker.js` MOVER, `pocnote.py` put/take).
- **Workspaces and the pool**: one workspace code + key; any number of machines join with one command (or a lab starter file). Each machine (`web/pocnote.py`) keeps a pool of Python processes, one per CPU core. `pocnote.map(fn, items)` in a cell splits the items into parts; the app's scheduler (`clusterRun`) hands parts to free cores on every machine, retries parts from machines that drop out, and returns the results in order. It works from browser cells (`await pocnote.map(...)`) and from cells running on a machine.
- **Built-in AI on the CPU** (`web/ai.js`): wllama (llama.cpp in WebAssembly) with K2-Horizon-0.9B. No GPU is used. See `docs/AI-MODELS.md`.
- **Git workspace** (`web/git.js`): GitHub repositories inside pocnote through the GitHub REST API and the user's own token: browse, edit, Pull, Commit & push (one commit via the Git data API), branches, clash handling, and "Run in a notebook" / "Save to repo".
- **Fun modes** (`web/fun.js`): Corgi, Kitty and Crab modes, and Power level (sparks, combo counter, optional shake). Off by default.
- Tests: `tests/auto_test.py`, `tests/cluster_test.py`, `tests/git_test.py` (with `tests/fake_github.py`), `tests/ai_test.py` (real model).

## Added on 31 December 2026 (second part)

- **One app everywhere.** The phone app (`app/`, Expo) is now a full-screen web view of `https://pocnote.pages.dev/app` (`app/src/components/Shell.tsx`), and the desktop app (`desktop/`, Tauri) loads `web/` directly with COOP/COEP headers. Both get every feature the day it ships. `web/shell.js` lets links to other sites open in the system browser and sends saved files to the phone's share sheet. The old native screens and `core/` were moved to `_to_delete/retired/` (not deleted).
- **Debugger** (`web/pyworker.js` DEBUG, `web/pocnote.py` `_tracer`): click left of a line to set a breakpoint, then Debug (F5). The run pauses there and shows the line and the variables; Continue (F8), Step (F10), Stop (Shift+F5). In the browser the pause uses a SharedArrayBuffer (needs the isolation headers in `web/_headers`); on a machine it waits for a `dbg` message.
- **Refactoring** (`web/pyworker.js` REFACTOR): "Rename a name everywhere" across all code cells (token-based, skips attributes and strings) and "Gather imports at the top", with one-step undo.
- **Git on your machines** (`web/git.js` machine backend, `pocnote.py` `git_op`): repositories under `~/pocnote/repos` (or `POCNOTE_REPOS`) are listed under Repos → On your machines. They use the machine's own git and sign-in: clone, edit (saved on the machine), Commit & push, Pull, branches, merge (a clash is reported and undone), history, and Run tests (pytest, unittest or npm, streamed).
- **Pull requests and merges on GitHub**: list open pull requests, open one from the current branch, merge it, and merge any branch into the current one.
- **Other languages**: a cell that starts with `%%bash`, `%%node`, `%%ts`, `%%c`, `%%cpp`, `%%java`, `%%go`, `%%rust`, `%%r`, `%%ruby`, `%%julia`, `%%lua`, `%%perl`, `%%php`, `%%powershell` or `%%cmd` runs on a machine that has that language (each machine reports its languages). Highlighting loads per language.
- **Command palette**: Ctrl+Shift+P or F1 (or ⋯ → Command palette) finds any action or notebook by a few letters.
- Tests: `tests/ide_test.py` (debugger, refactoring, languages, palette, machine Git, pull requests; needs the isolated server on 8091), `tests/shell_test.py` (the app inside the phone and desktop shells).

## Added on 31 December 2026 (third part)

- **Script mode** (`web/git.js`, kind `l`): projects in this browser (files kept in localStorage under `pnb.local.<id>`). Any file has **Run**: Python runs in the browser with the project's `.py` and data files written to `/proj`, so imports and `open()` work (`pyworker.js` RUNFILE); `.js` runs in a throwaway sandbox worker; other languages run on a machine that has them; `.html` and `.md` get a preview. Run with arguments sets `sys.argv`.
- **Run any file in a machine repository** (`pocnote.py` `_run_file`): in the file's own folder with the machine's tools; compiled languages are built first. The language table is shared by the agent and its worker (`LANGS_SRC`).
- **Search inside files**: `git grep` on machines; in the browser the files are read (6 at a time, up to 600 text files) and searched. Results open the file at the line. **Find and replace** in the editor: Ctrl+F, Ctrl+H, Ctrl+G (CodeMirror search add-ons).
- **More Git hosts** (`web/hosts.js`): GitHub, GitLab and Bitbucket share one interface (repos, branch, file text, branches, new branch, commit, count/changed). GitLab uses a personal token (Bearer); Bitbucket an Atlassian email plus API token (Basic). Pull requests stay GitHub-only. Routes: `#repo/o/n`, `#gl/group/n`, `#bb/ws/n`, `#local/<id>`, `#mrepo/<aid>/<n>`.
- **Pull all** on Repos pulls every repository on every machine; each machine repo card also has a one-tap Pull.
- **Live co-editing** (`web/live.js`, relay role `peer`): a live session has its own code and key; the notebook is a Yjs document; peers exchange state vectors and updates through the relay, which only forwards them (up to 16 people). Local edits go in through `touch()` (smallest single replace per cell); remote edits update the open editor in place and redraw other cells. Cursors and names are shown. Each person runs cells on their own Python.
- **Learn** (`web/learn.js`, `web/learn-content.js`): 4 tracks, 38 lessons (Corgi Quest grid game, Python Basics, DSA, AI from Scratch). Checks run in a fresh namespace in the browser worker with a 3,000,000-line limit (`pyworker.js` LESSON). XP, levels, daily streak and 9 badges in `pnb.learn`. `tests/learn_content_test.py` proves every model answer passes and no starter passes.
- **AI rules / nxHuman**: repo menu → Add AI rules (nxHuman) runs `npx -y nxhuman` on a machine (in the repo, or in a scratch folder whose `.rules`/`.nxlogs` are added as changes). pocnote's AI adds the project's `.rules`, `AGENTS.md`, `CLAUDE.md` or `.cursorrules` to its instructions for notebooks opened from that project.
- **Downloads**: the `release` job in `.github/workflows/build.yml` replaces the `latest` GitHub release with fixed names (`pocnote-android.apk`, `pocnote-windows-setup.exe`, `pocnote-windows.msi`, `pocnote-macos.dmg`, `pocnote-linux.AppImage`, `pocnote-linux.deb`); the landing page links to `releases/latest/download/...`.
- Tests: `tests/ide2_test.py` (42 checks) with `tests/fake_hosts.py` (GitLab and Bitbucket stand-ins on 8103).

## Added on 31 December 2026 (fourth part): example projects and boards

- **Example projects** (`web/templates.js`): New project offers Blank, Data analysis (CSV, averages, a matplotlib chart), To-do app with unit tests, Text adventure (play with Run with arguments), Web page (preview with its CSS and JS inlined), Machine learning from scratch (numpy, feature scaling, train/test split) and C++ contest practice. Each starts with a board that walks through its workflow.
- **Project board** (`web/board.js`): Kanban columns with work-in-progress limits (over-limit columns are flagged), Jira-style issue keys (`MAR-6`), types (story, task, bug), priorities, story points, assignee, labels, due dates; Basecamp-style to-do checklists and notes; a linked file that opens from the card; filter by text, label or Only mine; drag and drop with mouse or finger (hold briefly on touch screens), plus Status in the card for keyboard and screen-reader use. File projects keep it in `.pocnote/board.json`, so it is committed, pushed and shared like code (browser projects, machine repos, GitHub, GitLab, Bitbucket). Notebook projects keep it in the project (`#board/<pid>`).
- **Run tests in the browser** for projects with `test_*.py` files (unittest discovery in Pyodide). Charts from Run file appear under the output.
- Tests: `tests/board_test.py` (24 checks).

## Added on 31 December 2026 (fifth part): accounts, languages, challenges, Deep Learning, fun, AI rules

| File | What it does |
| --- | --- |
| `relay/src/accounts.js` | `Accounts` Durable Object (one instance, `idFromName('all')`, migration `v2`). Handles: 3 to 20 characters, unique, reserved names refused. Passkeys with `@simplewebauthn/server` (RP ID `pocnote.pages.dev` for the site and its previews, the host name elsewhere). Sessions: 90-day Bearer tokens stored as SHA-256. Recovery key (20 characters, hashed). Device codes (8 characters, 10 minutes, once). GitHub and Google OAuth: `/auth/<p>/start` → provider → `/auth/<p>/callback` → `#signin=<2-minute ticket>` → `/auth/ticket`. One-time `wsticket` lets `/link?role=peer&mt=` attach a relay-checked `{handle, name, color}` to a live-session peer. `/me/data/{learn,challenges}` (200 KB cap) and `/me/stats` + `/leaderboard` (opt-in). |
| `web/account.js` | Sign-in sheet, profile, recovery key, device codes, merge of Learn and challenge progress across devices (`mergeLearn`, `mergeChallenges`). Passkeys are hidden inside the phone and desktop shells; they sign in with a code instead. |
| `web/langs.js` | 33 languages: `%%` names, CodeMirror modes, samples. Order: a machine with the tool → the browser (JS worker, TypeScript via sucrase, SQL via sql.js with one database per notebook, Lua via wasmoon) → Wandbox (`/api/list.json`, `/api/compile.json`, one retry on 502–504) after consent (`prefs.cloudRunOk`). `pnb.wandbox` overrides the address for tests. |
| `web/challenges.js`, `web/challenge-content.js` | 30 problems, typed signatures (`int` … `ListNode`, `TreeNode`, `list<list<int>>`). Inputs are written into the program as literals or generators (`seq`, `rand` with xorshift32, `str`, `rstr`, `grid`) so no language parses JSON. Each test prints `@@PN <i> <ms> <json>`; `judge()` compares (`exact`, `unordered`, `nested`, `float`) and gives the verdict. Time limit = problem ms × 8 (Python in Pyodide), × 2 (JavaScript, Java), × 1 (C++). Python runs in a separate Pyodide worker that is stopped on a time-out. |
| `web/learn-content.js` | Track `dl` (n1–n14): activations, softmax, cross-entropy, numeric gradients, dense backprop, softmax+CE gradient, mini-batch SGD, Adam, dropout, a 2-layer classifier, convolution, attention, 2 quizzes. |
| `web/examples.js` | Seven example notebooks on Home (languages, SQL, data and charts, debugger, algorithms, fun, teamwork), kept in an "Examples" project. |
| `web/fun.js` | `react('run'/'ok'/'fail')` from every cell run, `celebrate()` confetti (on by default, `prefs.party`), a napping kitty. The paw button opens the fun sheet. |
| `web/rules.js` + `git.js` AI rules panel | Parse `## UNKNOWNS`, settle a decision (`- Label: value (decided YYYY-MM-DD in pocnote)`), append `[ISO] [CATEGORY] text` to `.nxlogs`, start pocnote's own short rules, and give the AI `.rules` plus the last 12 decisions. nxHuman itself runs on a machine (`npx -y nxhuman --stack python`). |

Tests added: `tests/account_test.py` (27), `tests/round3_test.py` (36), `tests/challenge_test.mjs` (442), `tests/fake_oauth.py`, `tests/fake_wandbox.py`.
