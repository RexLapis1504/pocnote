// pocnote Git: open a GitHub repository inside pocnote, browse and edit its files, then Pull and
// Commit & push with one button each. It talks to the GitHub API straight from this browser with
// your own token, which stays in this browser. Changes you have not pushed are kept here too.
export function makeGit(ui) {
  const { $, esc, toast, ask, confirmDlg, setTop, actions, go, store, prefs, savePrefs, showPop, loadScript, ICON, DEVICE, fmtAgo, openAsNotebook, machines, machineGit, machineTests, openSheet, closeSheet } = ui;
  const API = (store.get('pnb.ghApi', '') || 'https://api.github.com').replace(/\/+$/, ''); // tests point this at a stand-in
  const CM = 'https://cdnjs.cloudflare.com/ajax/libs/codemirror/5.65.16/mode/';
  const MODES = { py: 'python', js: 'javascript', mjs: 'javascript', ts: 'javascript', tsx: 'jsx', jsx: 'jsx', json: 'javascript', md: 'markdown', html: 'htmlmixed', htm: 'htmlmixed', css: 'css',
    sh: 'shell', bash: 'shell', yml: 'yaml', yaml: 'yaml', c: 'clike', h: 'clike', cpp: 'clike', cc: 'clike', java: 'clike', cs: 'clike', go: 'go', rs: 'rust', sql: 'sql', r: 'r', rb: 'ruby', toml: 'toml' };
  const MIME = { ts: 'text/typescript', tsx: 'text/typescript-jsx', json: 'application/json', c: 'text/x-csrc', h: 'text/x-csrc', cpp: 'text/x-c++src', cc: 'text/x-c++src', java: 'text/x-java', cs: 'text/x-csharp' };
  const ext = (p) => (p.split('/').pop().split('.').length > 1 ? p.split('.').pop().toLowerCase() : '');
  const b64dec = (b) => new TextDecoder().decode(Uint8Array.from(atob(String(b).replace(/\s/g, '')), (c) => c.charCodeAt(0)));

  let repos = null; // the user's repos, once loaded
  let st = null; // the open repository
  let ed = null;
  let treeTimer = null;

  async function gh(path, opts = {}) {
    let r;
    try {
      r = await fetch(path.startsWith('http') ? path : API + path, { ...opts, headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${prefs.ghToken}`, 'X-GitHub-Api-Version': '2022-11-28', ...(opts.body ? { 'Content-Type': 'application/json' } : {}) } });
    } catch { throw new Error('Cannot reach GitHub. Check your connection.'); }
    if (r.status === 204) return null;
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const msg = r.status === 401 ? 'GitHub did not accept the token. Make a new one and connect again.'
        : r.status === 403 && /rate limit/i.test(j.message || '') ? 'GitHub’s request limit is reached. Wait a few minutes.'
          : r.status === 403 || (r.status === 404 && opts.method && opts.method !== 'GET') ? 'The token is not allowed to do that. Give it Contents: Read and write for this repository.'
            : r.status === 404 ? 'Not found on GitHub. Check the name, or that the token can see this repository.'
              : r.status === 409 ? 'This repository is empty. Add a first file on GitHub, then open it here.'
                : `GitHub answered ${r.status}${j.message ? `: ${j.message}` : ''}.`;
      const e = new Error(msg); e.status = r.status; throw e;
    }
    return j;
  }

  // ---------- connect ----------
  async function connect(token) {
    prefs.ghToken = token.trim();
    try { const u = await gh('/user'); prefs.ghUser = u.login; savePrefs(); repos = null; toast(`Connected to GitHub as ${u.login}.`); }
    catch (err) { prefs.ghToken = ''; prefs.ghUser = ''; savePrefs(); throw err; }
  }

  // ---------- the repo list ----------
  async function renderRepos() {
    setTop({ title: 'pocnote' }); document.body.classList.add('home');
    actions([]);
    $('menuBtn').onclick = (e) => showPop(e.currentTarget, prefs.ghToken ? [{ label: 'Disconnect GitHub', act: () => { prefs.ghToken = ''; prefs.ghUser = ''; savePrefs(); repos = null; renderRepos(); } }] : [{ label: 'Open GitHub token page', act: () => window.open('https://github.com/settings/personal-access-tokens/new', '_blank', 'noopener') }]);
    if (!prefs.ghToken) {
      $('view').innerHTML = `${ui.tabs('repos')}<div class="gitconnect"><h2>Work on a GitHub repository</h2>
        <p>Browse a repo, edit files, then pull and push with one button, without leaving pocnote.</p>
        <ol class="steps">
          <li><b>Make a token on GitHub</b><div class="prow"><a class="btn" href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">Open GitHub token page</a></div>
            <small>Choose the repositories, then under <b>Repository permissions</b> set <b>Contents</b> to <b>Read and write</b>. Copy the token.</small></li>
          <li><b>Paste it here</b><div class="pair"><input id="ghTok" type="password" placeholder="github_pat_…" autocomplete="off" spellcheck="false" aria-label="GitHub token"><button class="btn primary" id="ghGo">Connect</button></div>
            <small>The token stays in this browser. pocnote sends it only to GitHub.</small></li></ol>
        <p class="note" id="ghErr" data-s="error" hidden></p></div>`;
      const go2 = async () => {
        const v = $('ghTok').value; if (!v.trim()) { toast('Paste your GitHub token first.'); return; }
        $('ghGo').textContent = 'Checking…';
        try { await connect(v); renderRepos(); } catch (err) { $('ghErr').hidden = false; $('ghErr').textContent = err.message; $('ghGo').textContent = 'Connect'; }
      };
      $('ghGo').onclick = go2; $('ghTok').onkeydown = (e) => { if (e.key === 'Enter') go2(); };
      $('view').insertAdjacentHTML('beforeend', '<div id="mRepos"></div>'); paintMachineRepos();
      return;
    }
    $('view').innerHTML = `${ui.tabs('repos')}<div class="gitopen"><input id="ghRepo" placeholder="owner/repo or a GitHub link" autocomplete="off" spellcheck="false" aria-label="Repository"><button class="btn primary" id="ghOpen">Open</button></div>
      <div id="mRepos"></div>
      <h2 class="sec">On GitHub <small class="dim">as ${esc(prefs.ghUser || '')}</small></h2><div id="repoList" class="cards"><p class="dim" style="padding:0 16px">Loading…</p></div>`;
    paintMachineRepos();
    const open = () => {
      const v = $('ghRepo').value.trim().replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, '').replace(/\/$/, '');
      const m = v.match(/^([\w.-]+)\/([\w.-]+)(?:\/tree\/(.+))?$/);
      if (!m) { toast('Type it as owner/repo, for example RexLapis1504/pocnote.'); return; }
      go(`repo/${m[1]}/${m[2]}${m[3] ? `@${m[3]}` : ''}`);
    };
    $('ghOpen').onclick = open; $('ghRepo').onkeydown = (e) => { if (e.key === 'Enter') open(); };
    try { if (!repos) repos = await gh('/user/repos?sort=pushed&per_page=60'); }
    catch (err) { $('repoList').innerHTML = `<p class="note" data-s="error">${esc(err.message)}</p>`; return; }
    const host = $('repoList'); if (!host) return;
    host.innerHTML = repos.length ? repos.map((r) => `<div class="card"><button class="grow" data-repo="${esc(r.full_name)}"><span class="ctitle">${esc(r.name)}</span>
        <small>${esc(r.owner.login)}${r.private ? ' · private' : ''} · ${esc(r.default_branch)} · pushed ${fmtAgo(Date.parse(r.pushed_at))}</small>
        ${r.description ? `<p class="rdesc">${esc(r.description)}</p>` : ''}<span class="crt">${r.language ? esc(r.language) : 'Repository'}</span></button></div>`).join('')
      : '<div class="empty"><b>No repositories</b>Type owner/repo above to open one the token can see.</div>';
    host.onclick = (e) => { const b = e.target.closest('[data-repo]'); if (b) go(`repo/${b.dataset.repo}`); };
  }

  // ---------- repositories on your machines (their own git and sign-in) ----------
  async function paintMachineRepos() {
    const host = $('mRepos'); if (!host) return;
    const ms = machines().filter((m) => m.git);
    if (!ms.length) { host.innerHTML = machines().length ? '<p class="dim" style="padding:0 16px">Your machines do not have git installed.</p>' : ''; return; }
    host.innerHTML = `<h2 class="sec">On your machines <small class="dim">uses git and the sign-in already on each machine, so no token is needed</small></h2>${ms.map((m) => `<div class="mgit" data-aid="${esc(m.aid)}"><div class="mgh"><b>${esc(m.host)}</b><span class="grow"></span>
        <input placeholder="https://github.com/owner/repo.git" aria-label="Repository address to clone on ${esc(m.host)}" spellcheck="false" autocomplete="off"><button class="btn sm" data-clone>Clone here</button></div>
        <div class="cards" data-list><p class="dim" style="padding:0 4px">Loading…</p></div></div>`).join('')}`;
    for (const m of ms) {
      const box = host.querySelector(`[data-aid="${CSS.escape(m.aid)}"]`);
      const list = box.querySelector('[data-list]');
      const load = async () => {
        try {
          const r = await machineGit(m.aid, 'list');
          list.innerHTML = r.repos.length ? r.repos.map((x) => `<div class="card"><button class="grow" data-mrepo="${esc(x.name)}"><span class="ctitle">${esc(x.name)}</span>
              <small>${esc(x.branch)}${x.changed ? ` · ${x.changed} changed` : ''}${x.ahead ? ` · ${x.ahead} to push` : ''}${x.behind ? ` · ${x.behind} to pull` : ''}</small>
              <span class="crt">${esc((x.remote || 'no remote').replace(/^https:\/\/github\.com\//, ''))}</span></button></div>`).join('')
            : `<p class="dim" style="padding:0 4px">No repositories in ${esc(r.root)} yet. Clone one above.</p>`;
        } catch (err) { list.innerHTML = `<p class="note" data-s="error">${esc(err.message)}</p>`; }
      };
      list.onclick = (e) => { const b = e.target.closest('[data-mrepo]'); if (b) go(`mrepo/${m.aid}/${b.dataset.mrepo}`); };
      box.querySelector('[data-clone]').onclick = async (e) => {
        const url = box.querySelector('input').value.trim(); if (!url) { toast('Paste the repository address first.'); return; }
        e.currentTarget.textContent = 'Cloning…'; e.currentTarget.disabled = true;
        try { const r = await machineGit(m.aid, 'clone', { url }); toast(`Cloned ${r.name} on ${m.host}.`); go(`mrepo/${m.aid}/${r.name}`); }
        catch (err) { toast(err.message, 7000); e.currentTarget.textContent = 'Clone here'; e.currentTarget.disabled = false; }
      };
      load();
    }
  }

  // ---------- one repository ----------
  const keyOf = () => `pnb.git.${st.owner}/${st.name}@${st.branch}`;
  const saveChanges = () => store.set(keyOf(), st.changes);
  const changed = () => (st.kind === 'm' ? [...st.mchanged.keys()] : Object.keys(st.changes));
  async function loadBranch() {
    if (st.kind === 'm') {
      const r = await machineGit(st.aid, 'info', { repo: st.name });
      return { branch: r.branch, files: r.files.map((p) => ({ path: p, sha: p })), msg: r.last, mchanged: new Map(r.changed.map((c) => [c.path, c.code])), ahead: r.ahead, behind: r.behind };
    }
    const b = await gh(`/repos/${st.owner}/${st.name}/branches/${encodeURIComponent(st.branch)}`);
    const head = b.commit.sha; const treeSha = b.commit.commit.tree.sha;
    const t = await gh(`/repos/${st.owner}/${st.name}/git/trees/${treeSha}?recursive=1`);
    return { head, treeSha, files: t.tree.filter((x) => x.type === 'blob'), truncated: t.truncated, when: b.commit.commit.committer.date, msg: b.commit.commit.message };
  }
  async function renderRepo(r) {
    const same = st && st.kind === (r.aid ? 'm' : 'gh') && st.aid === r.aid && st.owner === (r.owner || st.owner) && st.name === r.name && (!r.branch || st.branch === r.branch);
    if (!same && r.aid) {
      const mach = machines().find((m) => m.aid === r.aid);
      st = { kind: 'm', aid: r.aid, owner: mach ? mach.host : 'machine', name: r.name, branch: '', files: [], changes: {}, mchanged: new Map(), text: new Map(), open: null, folded: new Set(), filter: '' };
      setTop({ title: r.name, back: 'Repos' });
      $('view').innerHTML = '<p class="dim" style="padding:16px">Opening the repository on your machine…</p>'; actions([]);
      try { Object.assign(st, await loadBranch()); }
      catch (err) { $('view').innerHTML = `<div class="gitconnect"><p class="note" data-s="error">${esc(err.message)}</p><div class="prow"><button class="btn" id="ghBack">Back to repos</button></div></div>`; $('ghBack').onclick = () => go('repos'); return; }
    } else if (!same) {
      st = { kind: 'gh', owner: r.owner, name: r.name, branch: r.branch || '', head: '', files: [], changes: {}, text: new Map(), open: null, folded: new Set(), filter: '' };
      setTop({ title: `${r.owner}/${r.name}`, back: 'Repos' });
      $('view').innerHTML = '<p class="dim" style="padding:16px">Opening the repository…</p>'; actions([]);
      try {
        st.defaultBranch = (await gh(`/repos/${st.owner}/${st.name}`)).default_branch;
        if (!st.branch) st.branch = st.defaultBranch;
        Object.assign(st, await loadBranch());
        st.changes = store.get(keyOf(), {});
      } catch (err) { $('view').innerHTML = `<div class="gitconnect"><p class="note" data-s="error">${esc(err.message)}</p><div class="prow"><button class="btn" id="ghBack">Back to repos</button></div></div>`; $('ghBack').onclick = () => go('repos'); return; }
    }
    setTop({ title: st.name, back: 'Repos' }); document.body.classList.add('wide');
    $('menuBtn').onclick = (e) => showPop(e.currentTarget, st.kind === 'm' ? [
      { label: 'New file', act: newFile }, { label: 'New branch from here', act: newBranch }, { label: 'Merge a branch into this one', act: mergeInto },
      { label: 'Run tests', act: runTests }, { label: 'History', act: showLog }] : [
      { label: 'New file', act: newFile }, { label: 'New branch from here', act: newBranch },
      { label: 'Pull requests', act: showPulls },
      ...(st.defaultBranch && st.branch !== st.defaultBranch ? [{ label: `Open a pull request into ${st.defaultBranch}`, act: openPull }] : []),
      { label: 'Merge a branch into this one', act: mergeInto },
      { label: 'Open on GitHub', act: () => window.open(`https://github.com/${st.owner}/${st.name}/tree/${st.branch}`, '_blank', 'noopener') },
      { sep: true }, { label: 'Throw away all my changes', danger: true, act: discardAll }]);
    paintRepo();
  }
  function paintRepo() {
    const n = changed().length;
    $('view').innerHTML = `<div class="gitbar">
        <button class="chip" id="gBranch" title="Switch branch">${ICON.branch}<span>${esc(st.branch)}</span></button>
        <span class="gitwhen dim" title="${esc(st.msg || '')}">${esc((st.msg || '').split('\n')[0].slice(0, 60))}</span>
        ${st.kind === 'm' ? `<span class="chip mchip" title="Uses git and the sign-in on this machine">${esc(st.owner)}${st.ahead ? ` · ${st.ahead} to push` : ''}${st.behind ? ` · ${st.behind} to pull` : ''}</span>` : ''}
        <span class="grow"></span>
        ${st.kind === 'm' ? '<button class="btn sm" id="gTest" title="Run the tests on this machine">Run tests</button>' : ''}
        <button class="btn sm" id="gPull" title="Get the latest">${ICON.down}<span>Pull</span></button>
        <button class="btn sm primary" id="gPush" ${n ? '' : 'disabled'} title="Commit your changes and push them to GitHub">${ICON.up}<span>Commit &amp; push${n ? ` (${n})` : ''}</span></button>
      </div>
      <div class="gitsplit${st.open ? ' hasfile' : ''}"><aside class="gtree"><input id="gFilter" placeholder="Find a file" value="${esc(st.filter)}" autocomplete="off" spellcheck="false" aria-label="Find a file"><div id="gList"></div></aside>
        <section class="gfile" id="gFile"></section></div><div class="gout" id="gOut" hidden><div class="gouth"><b id="gOutT">Tests</b><span class="grow"></span><button class="icon" id="gOutX" aria-label="Close test output">✕</button></div><pre id="gOutP"></pre></div>`;
    if ($('gTest')) $('gTest').onclick = runTests;
    $('gOutX').onclick = () => { $('gOut').hidden = true; };
    $('gBranch').onclick = (e) => switchBranch(e.currentTarget);
    $('gPull').onclick = pull; $('gPush').onclick = push;
    $('gFilter').oninput = (e) => { st.filter = e.target.value; paintTree(); };
    paintTree(); paintFile();
  }
  function paintTree() {
    const host = $('gList'); if (!host) return;
    const f = st.filter.toLowerCase();
    const paths = new Set(st.files.map((x) => x.path));
    for (const p of changed()) paths.add(p);
    const list = [...paths].sort((a, b) => { const da = a.split('/').length, db = b.split('/').length; return a.localeCompare(b) || da - db; });
    let html = '';
    if (f) {
      for (const p of list.filter((x) => x.toLowerCase().includes(f)).slice(0, 400)) html += fileRow(p, p, 0);
    } else {
      const seenDir = new Set();
      for (const p of list) {
        const parts = p.split('/');
        let hidden = false;
        for (let i = 0; i < parts.length - 1; i++) {
          const dir = parts.slice(0, i + 1).join('/');
          if (hidden) break;
          if (!seenDir.has(dir)) { seenDir.add(dir); html += `<button class="gdir" data-dir="${esc(dir)}" style="--d:${i}">${st.folded.has(dir) ? '▸' : '▾'} ${esc(parts[i])}</button>`; }
          if (st.folded.has(dir)) hidden = true;
        }
        if (!hidden) html += fileRow(p, parts[parts.length - 1], parts.length - 1);
      }
    }
    host.innerHTML = html || '<p class="dim" style="padding:8px">No files match.</p>';
    if (st.truncated) host.insertAdjacentHTML('beforeend', '<p class="dim" style="padding:8px">This repository is very large; GitHub sent only part of the file list. Use Find a file.</p>');
    host.onclick = (e) => {
      const d = e.target.closest('[data-dir]'); if (d) { const k = d.dataset.dir; if (st.folded.has(k)) st.folded.delete(k); else st.folded.add(k); paintTree(); return; }
      const b = e.target.closest('[data-path]'); if (b) openFile(b.dataset.path);
    };
  }
  function fileRow(path, label, depth) {
    if (st.kind === 'm') {
      const code = st.mchanged.get(path) || '';
      const mk = !code ? '' : /D/.test(code) ? '<i class="gm del" title="Deleted">D</i>' : /\?|A/.test(code) ? '<i class="gm new" title="New">A</i>' : /U/.test(code) ? '<i class="gm del" title="Clash">U</i>' : '<i class="gm mod" title="Changed">M</i>';
      return `<button class="gf${st.open === path ? ' on' : ''}" data-path="${esc(path)}" style="--d:${depth}">${esc(label)}${mk}</button>`;
    }
    const c = st.changes[path];
    const mark = c ? (c.deleted ? '<i class="gm del" title="Deleted">D</i>' : c.base ? '<i class="gm mod" title="Changed">M</i>' : '<i class="gm new" title="New">A</i>') : '';
    return `<button class="gf${st.open === path ? ' on' : ''}${c && c.conflict ? ' conflict' : ''}" data-path="${esc(path)}" style="--d:${depth}">${esc(label)}${mark}</button>`;
  }
  async function fileText(path) {
    if (st.kind === 'm') { const r = await machineGit(st.aid, 'read', { repo: st.name, path }); st.text.set(path, r.text); return r.text; }
    const c = st.changes[path]; if (c && !c.deleted && c.content != null) return c.content;
    const f = st.files.find((x) => x.path === path); if (!f) return '';
    if (st.text.has(f.sha)) return st.text.get(f.sha);
    if (f.size > 1.5e6) throw new Error('This file is too large to edit here.');
    const b = await gh(`/repos/${st.owner}/${st.name}/git/blobs/${f.sha}`);
    const raw = atob(b.content.replace(/\s/g, ''));
    if (/[\x00-\x08\x0E-\x1F]/.test(raw.slice(0, 8000))) throw new Error('This looks like a binary file, so it cannot be edited here.');
    const t = b64dec(b.content); st.text.set(f.sha, t); return t;
  }
  async function openFile(path) { st.open = path; document.querySelector('.gitsplit')?.classList.add('hasfile'); paintTree(); await paintFile(); }
  async function paintFile() {
    const host = $('gFile'); if (!host) return;
    if (!st.open) { host.innerHTML = `<div class="empty"><b>${esc(st.name)}</b>${st.files.length} files on ${esc(st.branch)}. Pick a file to read or edit it.</div>`; ed = null; return; }
    const path = st.open; const c = st.changes[path]; const e = ext(path);
    host.innerHTML = `<div class="gfhead"><button class="icon gback" id="gBack" aria-label="Back to files">${ICON.back}</button><b class="grow">${esc(path)}</b>
        ${e === 'py' || e === 'ipynb' ? '<button class="btn sm" id="gNb" title="Open as a notebook and run it">Run in a notebook</button>' : ''}
        ${c ? '<button class="btn sm" id="gRevert" title="Undo your changes to this file">Undo changes</button>' : ''}
        <button class="icon" id="gFileMore" aria-label="File options">${ICON.dots}</button></div>
      ${c && c.conflict ? '<div class="note gconf" data-s="error">This file also changed on GitHub since you started. <button class="btn sm" id="gMine">Keep mine</button> <button class="btn sm" id="gTheirs">Take theirs</button></div>' : ''}
      ${c && c.deleted ? '<p class="note">This file will be deleted when you push. <button class="btn sm" id="gUndel">Keep it</button></p>' : ''}
      <div class="ged"><p class="dim" style="padding:12px">Loading…</p></div>`;
    $('gBack').onclick = () => { st.open = null; document.querySelector('.gitsplit')?.classList.remove('hasfile'); paintTree(); paintFile(); };
    $('gRevert') && ($('gRevert').onclick = () => { delete st.changes[path]; saveChanges(); refreshBar(); paintTree(); paintFile(); });
    $('gUndel') && ($('gUndel').onclick = () => { delete st.changes[path]; saveChanges(); refreshBar(); paintTree(); paintFile(); });
    $('gMine') && ($('gMine').onclick = () => { st.changes[path].base = st.changes[path].conflict; delete st.changes[path].conflict; saveChanges(); paintTree(); paintFile(); toast('Kept your version. Push to save it on GitHub.'); });
    $('gTheirs') && ($('gTheirs').onclick = () => { delete st.changes[path]; saveChanges(); refreshBar(); paintTree(); paintFile(); toast('Took the version from GitHub.'); });
    $('gFileMore').onclick = (ev) => showPop(ev.currentTarget, [
      { label: 'Rename or move', act: () => renameFile(path) },
      { label: 'Delete file', danger: true, act: async () => {
        if (st.kind === 'm') { try { await machineGit(st.aid, 'delete', { repo: st.name, path }); st.text.delete(path); Object.assign(st, await loadBranch()); st.open = null; paintRepo(); } catch (err) { toast(err.message, 6000); } return; }
        const f = st.files.find((x) => x.path === path); if (!f) { delete st.changes[path]; } else st.changes[path] = { deleted: true, base: f.sha }; saveChanges(); refreshBar(); paintTree(); paintFile(); } }]);
    let text;
    try { text = await fileText(path); } catch (err) { host.querySelector('.ged').innerHTML = `<p class="note" data-s="error">${esc(err.message)}</p>`; return; }
    if (st.open !== path) return;
    $('gNb') && ($('gNb').onclick = () => openAsNotebook({ kind: st.kind, aid: st.aid, owner: st.owner, name: st.name, branch: st.branch, path }, text));
    const mode = MODES[e];
    if (mode && mode !== 'python' && !CodeMirror.modes[mode]) { try { await loadScript(`${CM}${mode}/${mode}.min.js`); } catch { /* plain text */ } }
    const box = host.querySelector('.ged'); box.innerHTML = '';
    ed = CodeMirror(box, { value: text, mode: MIME[e] || mode || null, theme: 'pnb', lineNumbers: true, lineWrapping: false, indentUnit: e === 'py' ? 4 : 2, readOnly: !!(c && c.deleted), viewportMargin: 50, inputStyle: DEVICE === 'computer' ? 'textarea' : 'contenteditable' });
    const original = () => (st.files.find((x) => x.path === path) ? st.text.get(st.files.find((x) => x.path === path).sha) : null);
    if (st.kind === 'm') {
      let wt = null;
      ed.on('change', () => {
        const v = ed.getValue(); st.text.set(path, v); clearTimeout(wt);
        wt = setTimeout(async () => {
          try { await machineGit(st.aid, 'write', { repo: st.name, path, content: v }); const r = await loadBranch(); st.mchanged = r.mchanged; st.ahead = r.ahead; refreshBar(); paintTree(); }
          catch (err) { toast(err.message, 6000); }
        }, 500);
      });
      setTimeout(() => ed && ed.refresh(), 0);
      return;
    }
    ed.on('change', () => {
      const v = ed.getValue(); const f = st.files.find((x) => x.path === path);
      if (f && v === original() && !(st.changes[path] && st.changes[path].conflict)) delete st.changes[path];
      else st.changes[path] = { ...(st.changes[path] || {}), content: v, base: f ? f.sha : null, deleted: false };
      saveChanges(); refreshBar(); clearTimeout(treeTimer); treeTimer = setTimeout(() => { const l = $('gList'); const y = l ? l.scrollTop : 0; paintTree(); if ($('gList')) $('gList').scrollTop = y; }, 400);
    });
    setTimeout(() => ed && ed.refresh(), 0);
  }
  function refreshBar() {
    const b = $('gPush'); if (!b) return; const n = changed().length;
    b.disabled = !n; b.querySelector('span').textContent = `Commit & push${n ? ` (${n})` : ''}`;
  }
  async function newFile() {
    if (st.kind === 'm') {
      const mp = await ask('New file', 'new_file.py', 'Create', 'Path in the repository'); if (!mp) return;
      try { await machineGit(st.aid, 'write', { repo: st.name, path: mp, content: '' }); Object.assign(st, await loadBranch()); st.text.set(mp, ''); paintRepo(); openFile(mp); } catch (err) { toast(err.message, 6000); }
      return;
    }
    const p = await ask('New file', st.open && st.open.includes('/') ? `${st.open.slice(0, st.open.lastIndexOf('/') + 1)}new_file.py` : 'new_file.py', 'Create', 'Path in the repository'); if (!p) return;
    const path = p.replace(/^\/+/, '');
    if (st.files.some((x) => x.path === path) || st.changes[path]) { toast('A file with that name exists.'); return; }
    st.changes[path] = { content: '', base: null }; saveChanges(); refreshBar(); openFile(path);
  }
  async function renameFile(path) {
    const to = await ask('Rename or move', path, 'Rename', 'New path'); if (!to || to === path) return;
    if (st.kind === 'm') {
      try { const t = await fileText(path); await machineGit(st.aid, 'write', { repo: st.name, path: to, content: t }); await machineGit(st.aid, 'delete', { repo: st.name, path }); st.text.delete(path); Object.assign(st, await loadBranch()); st.open = to; paintRepo(); } catch (err) { toast(err.message, 6000); }
      return;
    }
    const text = await fileText(path); const f = st.files.find((x) => x.path === path);
    st.changes[to] = { content: text, base: null };
    if (f) st.changes[path] = { deleted: true, base: f.sha }; else delete st.changes[path];
    saveChanges(); refreshBar(); openFile(to);
  }
  async function discardAll() {
    if (!changed().length) { toast('There are no changes to throw away.'); return; }
    if (!(await confirmDlg('Throw away your changes?', `${changed().length} changed files go back to the version on GitHub.`, 'Throw away'))) return;
    st.changes = {}; saveChanges(); paintRepo();
  }
  async function switchBranch(anchor) {
    if (st.kind === 'm') {
      let r; try { r = await machineGit(st.aid, 'branches', { repo: st.name }); } catch (err) { toast(err.message, 5000); return; }
      showPop(anchor, [...r.branches.map((b) => ({ label: b, on: b === st.branch, act: async () => { try { await machineGit(st.aid, 'checkout', { repo: st.name, branch: b }); st.text.clear(); Object.assign(st, await loadBranch()); st.open = null; paintRepo(); toast(`Switched to ${st.branch}.`); } catch (err) { toast(err.message, 6000); } } })), { sep: true }, { label: 'New branch from here', act: newBranch }]);
      return;
    }
    let list;
    try { list = await gh(`/repos/${st.owner}/${st.name}/branches?per_page=100`); } catch (err) { toast(err.message, 5000); return; }
    showPop(anchor, [...list.map((b) => ({ label: b.name, on: b.name === st.branch, act: () => go(`repo/${st.owner}/${st.name}@${b.name}`) })), { sep: true }, { label: 'New branch from here', act: newBranch }]);
  }
  async function newBranch() {
    const name = await ask('New branch', `${prefs.ghUser || 'my'}-changes`, 'Create', 'Branch name'); if (!name) return;
    if (st.kind === 'm') { try { await machineGit(st.aid, 'checkout', { repo: st.name, branch: name, new: true }); Object.assign(st, await loadBranch()); paintRepo(); toast(`On new branch ${name}. Your changes came with you.`); } catch (err) { toast(err.message, 6000); } return; }
    try {
      await gh(`/repos/${st.owner}/${st.name}/git/refs`, { method: 'POST', body: JSON.stringify({ ref: `refs/heads/${name}`, sha: st.head }) });
      const carry = st.changes; const { owner, name: repo } = st; st.branch = name; store.set(keyOf(), carry);
      toast(`Branch ${name} made. Your changes moved with you.`); st = null; go(`repo/${owner}/${repo}@${name}`);
    } catch (err) { toast(err.message, 5000); }
  }
  // ---------- pull and push ----------
  async function pull(quiet) {
    const b = $('gPull'); if (b) { b.disabled = true; b.querySelector('span').textContent = 'Pulling…'; }
    if (st.kind === 'm') {
      try { const r = await machineGit(st.aid, 'pull', { repo: st.name }); st.text.clear(); Object.assign(st, await loadBranch()); paintRepo(); toast(/up to date/i.test(r.out) ? 'Already up to date.' : 'Pulled the latest on this machine.'); }
      catch (err) { toast(err.message, 8000); const b2 = $('gPull'); if (b2) { b2.disabled = false; b2.querySelector('span').textContent = 'Pull'; } }
      return 0;
    }
    try {
      const old = st.head; const nx = await loadBranch();
      if (nx.head === old) { if (quiet !== true) toast('Already up to date.'); return 0; }
      const shaOf = new Map(nx.files.map((x) => [x.path, x.sha]));
      let clash = 0;
      for (const [p, c] of Object.entries(st.changes)) {
        const now = shaOf.get(p) || null;
        if ((c.base || null) !== now) { c.conflict = now || 'gone'; clash++; }
      }
      const cmp = await gh(`/repos/${st.owner}/${st.name}/compare/${old}...${nx.head}`).catch(() => null);
      Object.assign(st, nx); saveChanges();
      if (st.open && !st.changes[st.open] && !shaOf.has(st.open)) st.open = null;
      paintRepo();
      toast(`Pulled ${cmp ? `${cmp.ahead_by} new commit${cmp.ahead_by === 1 ? '' : 's'}` : 'the latest'}${clash ? `. ${clash} of your changed files also changed on GitHub: choose which version to keep.` : '.'}`, clash ? 8000 : 4000);
      return clash;
    } catch (err) { toast(err.message, 6000); return -1; }
    finally { const b2 = $('gPull'); if (b2) { b2.disabled = false; b2.querySelector('span').textContent = 'Pull'; } }
  }
  async function push() {
    const files = changed(); if (!files.length) return;
    if (st.kind !== 'm' && files.some((p) => st.changes[p] && st.changes[p].conflict)) { toast('Some files changed on GitHub too. Choose Keep mine or Take theirs on each first.', 6000); return; }
    const def = files.length === 1 ? `Update ${files[0].split('/').pop()}` : `Update ${files.length} files`;
    const msg = await ask('Commit and push', def, 'Commit & push', 'Message'); if (!msg) return;
    const b = $('gPush'); b.disabled = true; b.querySelector('span').textContent = 'Pushing…';
    if (st.kind === 'm') {
      try { await machineGit(st.aid, 'commit', { repo: st.name, message: msg, push: true }); Object.assign(st, await loadBranch()); paintRepo(); toast(`Committed and pushed ${files.length} file${files.length === 1 ? '' : 's'} from ${st.owner}.`); }
      catch (err) { toast(err.message, 8000); Object.assign(st, await loadBranch().catch(() => ({}))); paintRepo(); }
      return;
    }
    const R = `/repos/${st.owner}/${st.name}`;
    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        const tree = [];
        for (const p of files) {
          const c = st.changes[p];
          if (c.deleted) { if (c.base) tree.push({ path: p, mode: '100644', type: 'blob', sha: null }); continue; }
          const blob = await gh(`${R}/git/blobs`, { method: 'POST', body: JSON.stringify({ content: c.content, encoding: 'utf-8' }) });
          tree.push({ path: p, mode: '100644', type: 'blob', sha: blob.sha });
        }
        const t = await gh(`${R}/git/trees`, { method: 'POST', body: JSON.stringify({ base_tree: st.treeSha, tree }) });
        const cm = await gh(`${R}/git/commits`, { method: 'POST', body: JSON.stringify({ message: msg, tree: t.sha, parents: [st.head] }) });
        try {
          await gh(`${R}/git/refs/heads/${encodeURIComponent(st.branch)}`, { method: 'PATCH', body: JSON.stringify({ sha: cm.sha }) });
        } catch (err) {
          if (err.status === 422 && attempt === 0) { // someone pushed first: pull, then try again if nothing clashes
            const clash = await pull(true); if (clash) return; continue;
          }
          throw err;
        }
        st.changes = {}; saveChanges();
        Object.assign(st, await loadBranch()); paintRepo();
        toast(`Pushed ${files.length} file${files.length === 1 ? '' : 's'} to ${st.branch}.`);
        return;
      }
    } catch (err) { toast(err.message, 6000); refreshBar(); const b2 = $('gPush'); if (b2) b2.querySelector('span').textContent = `Commit & push (${changed().length})`; }
  }
  // ---------- pull requests, merges, tests, history ----------
  async function showPulls() {
    let list;
    try { list = await gh(`/repos/${st.owner}/${st.name}/pulls?state=open&per_page=50`); } catch (err) { toast(err.message, 6000); return; }
    openSheet(`<h2>Pull requests</h2>${list.length ? list.map((p) => `<div class="prrow"><div class="grow"><b>#${p.number} ${esc(p.title)}</b><small>${esc(p.head.ref)} → ${esc(p.base.ref)} · ${esc(p.user.login)} · ${fmtAgo(Date.parse(p.updated_at || p.created_at))}</small></div>
        <button class="btn sm" data-view="${p.number}">Open</button><button class="btn sm primary" data-merge="${p.number}">Merge</button></div>`).join('') : '<p class="dim">No open pull requests.</p>'}
      ${st.defaultBranch && st.branch !== st.defaultBranch ? `<div class="prow"><button class="btn" id="prNew">Open a pull request from ${esc(st.branch)}</button></div>` : ''}`, (host) => {
      host.querySelectorAll('[data-view]').forEach((b) => { b.onclick = () => { const p = list.find((x) => String(x.number) === b.dataset.view); closeSheet(); go(`repo/${st.owner}/${st.name}@${p.head.ref}`); }; });
      host.querySelectorAll('[data-merge]').forEach((b) => { b.onclick = async () => {
        const n = b.dataset.merge; b.textContent = 'Merging…'; b.disabled = true;
        try {
          await gh(`/repos/${st.owner}/${st.name}/pulls/${n}/merge`, { method: 'PUT', body: JSON.stringify({ merge_method: 'merge' }) });
          closeSheet(); await pull(true); toast(`Pull request #${n} merged.`);
        } catch (err) { toast(err.status === 405 ? 'GitHub cannot merge it yet: it has clashes, or required checks have not passed.' : err.message, 7000); b.textContent = 'Merge'; b.disabled = false; }
      }; });
      const nb = host.querySelector('#prNew'); if (nb) nb.onclick = () => { closeSheet(); openPull(); };
    });
  }
  async function openPull() {
    if (changed().length) { toast('Push your changes first, then open the pull request.', 5000); return; }
    const title = await ask(`Pull request into ${st.defaultBranch}`, st.msg ? st.msg.split('\n')[0] : `Changes from ${st.branch}`, 'Open pull request', 'Title'); if (!title) return;
    try {
      const p = await gh(`/repos/${st.owner}/${st.name}/pulls`, { method: 'POST', body: JSON.stringify({ title, head: st.branch, base: st.defaultBranch, body: 'Opened from pocnote.' }) });
      toast(`Opened pull request #${p.number}.`, 5000);
    } catch (err) { toast(err.status === 422 ? 'GitHub refused it: a pull request may already exist, or there is nothing new on this branch.' : err.message, 7000); }
  }
  async function mergeInto() {
    if (changed().length) { toast('Commit and push your changes before merging.', 5000); return; }
    let names;
    try {
      names = st.kind === 'm' ? (await machineGit(st.aid, 'branches', { repo: st.name })).branches : (await gh(`/repos/${st.owner}/${st.name}/branches?per_page=100`)).map((b) => b.name);
    } catch (err) { toast(err.message, 6000); return; }
    names = names.filter((n) => n !== st.branch && n !== `origin/${st.branch}`);
    if (!names.length) { toast('There is no other branch to merge.'); return; }
    showPop($('gBranch'), names.map((n) => ({ label: `Merge ${n} into ${st.branch}`, act: async () => {
      try {
        if (st.kind === 'm') { await machineGit(st.aid, 'merge', { repo: st.name, branch: n }); st.text.clear(); Object.assign(st, await loadBranch()); paintRepo(); toast(`Merged ${n} into ${st.branch} on ${st.owner}. Push to send it.`, 5000); return; }
        const r = await fetchMerge(n);
        if (r === 'nothing') toast(`${st.branch} already has everything from ${n}.`); else { await pull(true); toast(`Merged ${n} into ${st.branch} on GitHub.`); }
      } catch (err) { toast(err.message, 8000); }
    } })));
  }
  async function fetchMerge(head) {
    const r = await fetch(`${API}/repos/${st.owner}/${st.name}/merges`, { method: 'POST', headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${prefs.ghToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ base: st.branch, head, commit_message: `Merge ${head} into ${st.branch}` }) });
    if (r.status === 204) return 'nothing';
    if (r.status === 409) throw new Error(`${head} and ${st.branch} change the same lines. Merge them on a machine (Repos > On your machines) or on GitHub.`);
    if (!r.ok) throw new Error(`GitHub answered ${r.status} to the merge.`);
    return 'merged';
  }
  function runTests() {
    if (st.kind !== 'm') return;
    const box = $('gOut'); box.hidden = false; $('gOutT').textContent = `Tests on ${st.owner}: running…`; const pre = $('gOutP'); pre.textContent = '';
    const b = $('gTest'); if (b) { b.disabled = true; b.textContent = 'Running…'; }
    machineTests(st.aid, st.name, (o) => { pre.textContent += o.text || ''; pre.scrollTop = pre.scrollHeight; }).then((ok) => {
      $('gOutT').textContent = `Tests on ${st.owner}: ${ok ? 'passed' : 'failed'}`; box.dataset.ok = ok ? '1' : '0';
      const b2 = $('gTest'); if (b2) { b2.disabled = false; b2.textContent = 'Run tests'; }
    });
  }
  async function showLog() {
    try {
      const r = await machineGit(st.aid, 'log', { repo: st.name });
      openSheet(`<h2>History on ${esc(st.branch)}</h2>${r.log.map((l) => `<div class="prrow"><div class="grow"><b>${esc(l.msg)}</b><small>${esc(l.sha)} · ${esc(l.who)} · ${esc(l.when)}</small></div></div>`).join('')}`);
    } catch (err) { toast(err.message, 6000); }
  }

  // a notebook opened from a repo saves back into that repo's changes
  async function saveFromNotebook(link, content) {
    if (link.aid) { await machineGit(link.aid, 'write', { repo: link.name, path: link.path, content }); if (st && st.kind === 'm' && st.aid === link.aid) st.text.delete(link.path); return; }
    const key = `pnb.git.${link.owner}/${link.name}@${link.branch}`;
    const ch = store.get(key, {});
    let base = (ch[link.path] && ch[link.path].base) || null;
    if (!base) { try { const f = await gh(`/repos/${link.owner}/${link.name}/contents/${encodeURIComponent(link.path).replace(/%2F/g, '/')}?ref=${encodeURIComponent(link.branch)}`); base = f.sha; } catch { base = null; } }
    ch[link.path] = { ...(ch[link.path] || {}), content, base, deleted: false }; store.set(key, ch);
    if (st && st.owner === link.owner && st.name === link.name && st.branch === link.branch) st.changes = ch;
  }
  return { renderRepos, renderRepo, saveFromNotebook, connected: () => !!prefs.ghToken, refreshMachines: () => { if ($('mRepos')) paintMachineRepos(); } };
}
