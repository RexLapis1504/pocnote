# pocnote

A minimal, phone-first Python notebook. **Projects** hold **notebooks**; notebooks hold **code and text cells**. One cell is open at a time. Code runs on the device itself, on **your own computer**, on **Kaggle**, or on **Google Colab**.

Live: https://pocnote.pages.dev

```
 pocnote app (any device)            pocnote relay (Cloudflare Worker)          elsewhere
┌──────────────────────┐   wss    ┌──────────────────────────────┐   wss   ┌──────────────────────┐
│ notebooks, cells     │ ───────► │ /link   one room per pairing │ ◄────── │ pocnote.py on your     │
│ Python in the browser│          │         code (Durable Object)│         │ computer (stdlib)    │
│ (Pyodide)            │  https   │ /kaggle pass-through, your   │ ──────► │ api.kaggle.com       │
│                      │ ───────► │         token, never stored  │         │                      │
│                      │          │ /colab  pass-through, your   │ ──────► │ colaboratory.        │
│                      │          │         Google sign-in       │         │ googleapis.com/mcp   │
└──────────────────────┘          └──────────────────────────────┘         └──────────────────────┘
```

## Folders

| Folder | What it is |
|---|---|
| `web/` | The app (plain HTML and ES modules, CodeMirror 5, Pyodide in a worker) and `pocnote.py`, the computer agent |
| `relay/` | The shared Cloudflare Worker: pairing rooms, Kaggle and Colab pass-through |
| `tests/` | Unit, end-to-end and browser tests, with stand-ins for Kaggle, Colab and an AI service |

## Where code runs

- **This phone / this browser:** Python in the browser (Pyodide). Works offline.
- **Your computer:** run one command, type the code it shows into pocnote. Pair once; the code is kept.

  ```
  python -c "import urllib.request as u;exec(u.urlopen(u.Request('https://pocnote.pages.dev/pocnote.py',None,{'User-Agent':'pocnote'})).read())"
  ```

  Only standard Python 3.8+ is needed. Code runs in a separate Python process in `~/pocnote`, with your packages. The link goes out to the relay, so it works on any network and nothing on the computer listens for connections. Options: `--new` for a new pairing code; `POCNOTE_LLM`, `POCNOTE_LLM_MODEL`, `POCNOTE_LLM_KEY` to use your own AI model (for example vLLM) from pocnote.
- **Kaggle:** paste a Kaggle API token in Where code runs > Kaggle. The token stays in that browser. Each run is a private batch job (`<you>/pocnote-runs`) that runs the code cells above with it and shows only that cell's output and charts.
- **Google Colab:** Google sign-in, then each notebook gets its own Colab session (CPU or T4 GPU). Needs pocnote's Google OAuth client ID in `GOOGLE_CLIENT_ID` in `web/app.js` and Colab API access from Google. Until then, the app says Colab is not switched on.

## Editing

- Suggestions come from the running Python and the names the notebook defines, only after a dot or two letters, never in strings, comments or mid-word.
  - Computer: the rest of the name shows in grey. **Tab** takes it, **Alt+]** shows the next, **Esc** hides it. **Enter is always a new line.**
  - Phone: names sit above the keyboard; tap one.
- AI only when asked: Ctrl+Space, swipe down, or the ✦ AI button (write, explain, fix, complete).
- Colab and Jupyter shortcuts (Ctrl+M H lists them) and optional Vim keys.
- Customise: theme, code size, keys, suggestions, AI; everything else under More.

## Accounts, languages, challenges and fun

- **Accounts:** a unique @handle, made with a passkey, GitHub or Google (or a code from a signed-in device, or a recovery key). The relay's `Accounts` Durable Object keeps the handle, name, colour, passkey public keys, hashed session tokens and recovery keys, and, only for members who sign in, Learn and challenge progress. Live sessions show relay-checked names with a ✓.
- **Languages:** a cell's first line picks it (`%%cpp`, `%%sql`, `%%java` …). JavaScript, TypeScript, SQL (sql.js) and Lua (wasmoon) run in the browser. Compiled languages run on a machine that has them, or on [Wandbox](https://wandbox.org) after a one-time OK; only the cell you run is sent.
- **Challenges:** 30 problems with typed signatures; `web/challenges.js` writes the starter code and a test program for Python, JavaScript, C++ and Java, and judges the output (Accepted, Wrong Answer, Runtime Error, Compile Error, Time Limit Exceeded). Plus a 20-question quiz and a leaderboard for members who opt in.
- **Learn:** Corgi Quest, Python Basics, DSA, AI from Scratch and Deep Learning (52 lessons).
- **Fun:** the paw button: corgi, kitty and crab modes, celebrations and power level.
- **AI rules:** the AI rules panel reads and edits nxHuman's `.rules` and `.nxlogs` (see `web/rules.js`).

### Turning on Sign in with GitHub and Google

Passkeys work with no setup. GitHub and Google need an app registration each; the relay hides the buttons until their secrets exist.

1. GitHub → Settings → Developer settings → OAuth Apps → New OAuth App. Homepage URL `https://pocnote.pages.dev`. Authorization callback URL `https://pocnote-relay.ebhanan-sai.workers.dev/auth/github/callback`. Make a client secret.
2. Google Cloud console → APIs & Services → OAuth consent screen (External; app name pocnote; scopes `openid`, `profile`, `email`), then Credentials → Create credentials → OAuth client ID → Web application. Authorized redirect URI `https://pocnote-relay.ebhanan-sai.workers.dev/auth/google/callback`.
3. In `relay/`: `npx.cmd wrangler secret put GITHUB_CLIENT_ID`, then `GITHUB_CLIENT_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (paste each value when asked). No redeploy is needed.

## Deploy

```bash
(cd relay && npm install) && npx wrangler deploy --config relay/wrangler.jsonc   # the relay; the root's wrangler also runs on Node 22.16
npx wrangler pages deploy web --project-name pocnote --branch main      # the app (Windows PowerShell: npx.cmd)
```

## Tests

Start the stand-ins and a local relay, then run the suites:

```bash
python3 -m http.server 8090 -d web &
(cd relay && npx wrangler dev --port 8787 --var ALLOW_LOCALHOST:1 --var KAGGLE_API:http://127.0.0.1:8101 --var COLAB_MCP:http://127.0.0.1:8100/mcp) &
python3 tests/fake_kaggle_api.py 8101 & python3 tests/fake_cloud.py 8100 & python3 tests/fake_llm.py 8000 &

node tests/suggest.test.mjs
python3 tests/relay_test.py                       # computer agent through the relay (21)
python3 tests/connect_ui_test.py /tmp/shots       # computer, Kaggle, Colab, typing in the app (31)
python3 tests/ui_test.py http://127.0.0.1:8090/ /tmp/shots
python3 tests/desktop_test.py http://127.0.0.1:8090/ /tmp/shots
python3 tests/flow_test.py http://127.0.0.1:8090/ http://127.0.0.1:8000/v1 /tmp/shots

# Auto placement, the pool, Git, the CPU AI
python3 tests/fake_github.py 8102 &
python3 tests/auto_test.py && python3 tests/cluster_test.py && python3 tests/git_test.py && python3 tests/ai_test.py

# debugger, refactoring, languages, palette, machine Git, pull requests: these need the isolation headers,
# so serve web/ with them: python3 tests/iso_server.py &
python3 tests/ide_test.py http://127.0.0.1:8091/app.html
python3 tests/shell_test.py http://127.0.0.1:8091/app.html   # the app inside the phone and desktop shells

# scripts, languages, search, GitLab and Bitbucket, live co-editing, Learn
python3 tests/fake_hosts.py 8103 &
python3 tests/ide2_test.py http://127.0.0.1:8091/app.html
python3 tests/learn_content_test.py                          # every lesson's answer passes, no starter does
python3 tests/board_test.py http://127.0.0.1:8091/app.html    # example projects and the project board (needs fake_github.py)

# accounts (passkeys with Chromium's virtual authenticator; GitHub and Google through tests/fake_oauth.py on 8104),
# challenges, languages on a stand-in Wandbox (tests/fake_wandbox.py on 8105), fun modes and the AI rules panel.
# The relay for these also gets: --var GITHUB_CLIENT_ID:test-gh --var GITHUB_CLIENT_SECRET:test
#   --var GITHUB_AUTH_URL:http://127.0.0.1:8104/gh/authorize --var GITHUB_TOKEN_URL:http://127.0.0.1:8104/gh/token
#   --var GITHUB_USER_URL:http://127.0.0.1:8104/gh/user (and the same GOOGLE_* with /gg/)
python3 tests/fake_oauth.py & python3 tests/fake_wandbox.py &
python3 tests/account_test.py http://localhost:8091/app.html   # passkeys need a name, not an IP address
python3 tests/round3_test.py http://127.0.0.1:8091/app.html
node tests/challenge_test.mjs                                # every problem's reference solutions pass in 4 languages
```

## Privacy

- Notebooks live in the browser's storage. The opt-in run log stores timings and sizes, never code.
- Accounts are optional. For a member the relay stores the handle, display name, colour, passkey public keys, and SHA-256 hashes of session tokens and the recovery key; Learn and challenge progress only after sign-in. Notebooks and code never go to the relay.
- Wandbox gets only the cell or challenge program you run, after a one-time OK on each device.
- The relay stores only each pairing room's key. Kaggle tokens and Google sign-ins travel with each request and are never stored or logged.
- A pairing code is 10 characters (about 50 bits) and is tied to the first computer that used it.
