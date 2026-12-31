// pocnote projects and Git. One view for every place code lives:
//  - projects in this browser (plain files and scripts, no Git),
//  - repositories on GitHub, GitLab and Bitbucket, through their APIs with the person's own token,
//  - repositories on the person's machines, through that machine's own git and sign-in.
// Browse and edit files, Run a file, search inside files, and Pull or Commit & push with one button.
import { HOSTS, makeHost } from './hosts.js';
import { makeBoard } from './board.js';
import { TEMPLATES } from './templates.js';
import { parseRules, resolveUnknown, reopen, logLine, appendLog, parseLogs, starterRules, promptRules } from './rules.js';

export function makeGit(ui) {
  const { $, esc, toast, ask, confirmDlg, setTop, actions, go, store, prefs, savePrefs, showPop, loadScript, ICON, DEVICE, fmtAgo, openAsNotebook, machines, machineGit, machineTests, openSheet, closeSheet, runFile } = ui;
  const CM = 'https://cdnjs.cloudflare.com/ajax/libs/codemirror/5.65.16/mode/';
  const MODES = { py: 'python', js: 'javascript', mjs: 'javascript', ts: 'javascript', tsx: 'jsx', jsx: 'jsx', json: 'javascript', md: 'markdown', html: 'htmlmixed', htm: 'htmlmixed', css: 'css',
    sh: 'shell', bash: 'shell', yml: 'yaml', yaml: 'yaml', c: 'clike', h: 'clike', cpp: 'clike', cc: 'clike', hpp: 'clike', java: 'clike', cs: 'clike', kt: 'clike', go: 'go', rs: 'rust', sql: 'sql', r: 'r', rb: 'ruby', toml: 'toml', lua: 'lua', jl: 'julia', pl: 'perl', ps1: 'powershell' };
  const MIME = { ts: 'text/typescript', tsx: 'text/typescript-jsx', json: 'application/json', c: 'text/x-csrc', h: 'text/x-csrc', cpp: 'text/x-c++src', cc: 'text/x-c++src', hpp: 'text/x-c++src', java: 'text/x-java', cs: 'text/x-csharp', kt: 'text/x-kotlin' };
  const RUNNABLE = new Set(['py', 'js', 'mjs', 'ts', 'sh', 'rb', 'pl', 'php', 'r', 'jl', 'lua', 'go', 'java', 'c', 'cpp', 'cc', 'cxx', 'rs', 'ps1', 'bat', 'cmd', 'html', 'htm', 'md']);
  const ext = (p) => (p.split('/').pop().split('.').length > 1 ? p.split('.').pop().toLowerCase() : '');
  const BROWSER = new Set(['gh', 'gl', 'bb']); // hosts reached from this browser
  const hostOf = (k) => makeHost(k, { store, prefs });
  const tokenOf = (k) => (k === 'gh' ? prefs.ghToken : k === 'gl' ? prefs.glToken : prefs.bbToken);
  const routeOf = (k, owner, name, branch) => (k === 'gh' ? `repo/${owner}/${name}` : `${k}/${owner}/${name}`) + (branch ? `@${branch}` : '');

  let repos = {}; // each host's repo list, once loaded
  let st = null; // the open project or repository
  let ed = null;
  let treeTimer = null;

  // ---------- projects in this browser ----------
  const localList = () => store.get('pnb.local', []);
  const localFiles = (id) => store.get(`pnb.local.${id}`, {});
  const saveLocal = (id, files) => { store.set(`pnb.local.${id}`, files); const l = localList(); const p = l.find((x) => x.id === id); if (p) { p.updated = Date.now(); store.set('pnb.local', l); } };
  const BOARD = '.pocnote/board.json';
  const boards = makeBoard({ esc, toast, openSheet, closeSheet, confirmDlg, ask, md: (t) => (window.DOMPurify && window.marked ? DOMPurify.sanitize(marked.parse(t)) : esc(t)) });
  function newLocal() { // pick an example project to start from
    openSheet(`<h2>New project</h2><p class="dim">Start from an example. Each one comes with a board that walks through its workflow.</p>
      <div class="tpls">${TEMPLATES.map((t) => `<button class="tpl" data-tpl="${t.id}"><b>${esc(t.name)}</b><span>${esc(t.blurb)}</span><small>${esc(t.tag)} · ${Object.keys(t.files).length} files</small></button>`).join('')}</div>`, (h) => {
      h.querySelectorAll('[data-tpl]').forEach((b) => { b.onclick = async () => {
        const t = TEMPLATES.find((x) => x.id === b.dataset.tpl); closeSheet();
        const name = await ask('New project', t.id === 'blank' ? 'My project' : t.name, 'Create', 'Project name'); if (!name) return;
        const id = Math.random().toString(36).slice(2, 10);
        store.set('pnb.local', [{ id, name, updated: Date.now(), tpl: t.id }, ...localList()]);
        store.set(`pnb.local.${id}`, { ...t.files, [BOARD]: t.board(name) });
        go(`local/${id}`);
      }; });
    });
  }

  // ---------- connect a host ----------
  async function connect(k, token, email) {
    if (k === 'gh') prefs.ghToken = token.trim(); else if (k === 'gl') prefs.glToken = token.trim(); else { prefs.bbToken = token.trim(); prefs.bbEmail = (email || '').trim(); }
    try {
      const u = await hostOf(k).me();
      if (k === 'gh') prefs.ghUser = u; else if (k === 'gl') prefs.glUser = u; else prefs.bbUser = u;
      savePrefs(); delete repos[k]; toast(`Connected to ${HOSTS[k].name} as ${u}.`);
    } catch (err) { disconnect(k, true); throw err; }
  }
  function disconnect(k, quiet) {
    if (k === 'gh') { prefs.ghToken = ''; prefs.ghUser = ''; } else if (k === 'gl') { prefs.glToken = ''; prefs.glUser = ''; } else { prefs.bbToken = ''; prefs.bbUser = ''; prefs.bbEmail = ''; }
    savePrefs(); delete repos[k]; if (!quiet) renderRepos();
  }
  const connectForm = (k, big) => {
    const H = HOSTS[k]; const id = k;
    return `<div class="gitconnect${big ? '' : ' small'}">${big ? `<h2>Work on a ${H.name} repository</h2><p>Browse a repo, edit files, then pull and push with one button, without leaving pocnote.</p>` : ''}
      <ol class="steps">
        <li><b>Make a token on ${H.name}</b><div class="prow"><a class="btn" href="${H.tokenUrl}" target="_blank" rel="noopener">Open ${H.name} token page</a></div><small>${H.how}</small></li>
        <li><b>Paste it here</b>${k === 'bb' ? `<div class="pair"><input id="${id}Email" type="email" placeholder="Atlassian email" autocomplete="off" spellcheck="false" aria-label="Atlassian email"></div>` : ''}
          <div class="pair"><input id="${id}Tok" type="password" placeholder="${H.ph}" autocomplete="off" spellcheck="false" aria-label="${H.name} token"><button class="btn primary" id="${id}Go">Connect</button></div>
          <small>The token stays in this browser. pocnote sends it only to ${H.name}.</small></li></ol>
      <p class="note" id="${id}Err" data-s="error" hidden></p></div>`;
  };
  function bindConnect(k) {
    const btn = $(`${k}Go`); if (!btn) return;
    const go2 = async () => {
      const v = $(`${k}Tok`).value; if (!v.trim()) { toast(`Paste your ${HOSTS[k].name} token first.`); return; }
      btn.textContent = 'Checking…';
      try { await connect(k, v, $(`${k}Email`) ? $(`${k}Email`).value : ''); renderRepos(); }
      catch (err) { $(`${k}Err`).hidden = false; $(`${k}Err`).textContent = err.message; btn.textContent = 'Connect'; }
    };
    btn.onclick = go2; $(`${k}Tok`).onkeydown = (e) => { if (e.key === 'Enter') go2(); };
  }

  // ---------- the Repos screen ----------
  async function renderRepos() {
    setTop({ title: 'pocnote' }); document.body.classList.add('home');
    actions([]);
    const on = ['gh', 'gl', 'bb'].filter((k) => tokenOf(k));
    $('menuBtn').onclick = (e) => showPop(e.currentTarget, [
      { label: 'New project in this browser', act: newLocal },
      ...on.map((k) => ({ label: `Disconnect ${HOSTS[k].name}`, act: () => disconnect(k) })),
      ...['gh', 'gl', 'bb'].filter((k) => !tokenOf(k)).map((k) => ({ label: `Open ${HOSTS[k].name} token page`, act: () => window.open(HOSTS[k].tokenUrl, '_blank', 'noopener') }))]);
    const lp = localList();
    $('view').innerHTML = `${ui.tabs('repos')}
      <h2 class="sec">Projects in this browser <small class="dim">plain files and scripts; Python runs here, other languages on your machines</small></h2>
      <div class="cards" id="localList">${lp.map((p) => `<div class="card"><button class="grow" data-local="${esc(p.id)}"><span class="ctitle">${esc(p.name)}</span><small>${Object.keys(localFiles(p.id)).length} files · edited ${fmtAgo(p.updated)}</small><span class="crt">Project</span></button></div>`).join('')}
        <button class="card newcard" id="newLocal"><span class="ctitle">+ New project</span><small>Start with main.py and a helper module</small></button></div>
      <div id="mRepos"></div>
      ${on.includes('gh') ? '' : connectForm('gh', !on.length)}
      ${on.length ? `<div class="gitopen"><input id="ghRepo" placeholder="owner/repo, or a GitHub, GitLab or Bitbucket link" autocomplete="off" spellcheck="false" aria-label="Repository"><button class="btn primary" id="ghOpen">Open</button></div>` : ''}
      ${on.map((k) => `<h2 class="sec">On ${HOSTS[k].name} <small class="dim">as ${esc((k === 'gh' ? prefs.ghUser : k === 'gl' ? prefs.glUser : prefs.bbUser) || '')}</small></h2><div id="${k === 'gh' ? 'repoList' : `${k}List`}" class="cards" data-host="${k}"><p class="dim" style="padding:0 16px">Loading…</p></div>`).join('')}
      ${['gl', 'bb'].filter((k) => !on.includes(k)).map((k) => `<details class="hostmore"><summary>Connect ${HOSTS[k].name}</summary>${connectForm(k, false)}</details>`).join('')}`;
    ['gh', 'gl', 'bb'].forEach(bindConnect);
    $('newLocal').onclick = newLocal;
    $('localList').onclick = (e) => { const b = e.target.closest('[data-local]'); if (b) go(`local/${b.dataset.local}`); };
    paintMachineRepos();
    const open = () => {
      const v = $('ghRepo').value.trim().replace(/\.git$/, '').replace(/\/$/, '');
      let m;
      if ((m = v.match(/^https?:\/\/gitlab\.com\/(.+?)\/([\w.-]+)(?:\/-\/tree\/(.+))?$/))) { go(routeOf('gl', m[1], m[2], m[3])); return; }
      if ((m = v.match(/^https?:\/\/bitbucket\.org\/([\w.-]+)\/([\w.-]+)(?:\/src\/([^/]+))?/))) { go(routeOf('bb', m[1], m[2], m[3])); return; }
      m = v.replace(/^https?:\/\/github\.com\//, '').match(/^([\w.-]+)\/([\w.-]+)(?:\/tree\/(.+))?$/);
      if (!m) { toast('Type it as owner/repo, for example RexLapis1504/pocnote, or paste a link.'); return; }
      go(routeOf(on.includes('gh') ? 'gh' : on[0], m[1], m[2], m[3]));
    };
    if ($('ghOpen')) { $('ghOpen').onclick = open; $('ghRepo').onkeydown = (e) => { if (e.key === 'Enter') open(); }; }
    await Promise.all(on.map(async (k) => {
      const host = document.querySelector(`[data-host="${k}"]`); if (!host) return;
      try { if (!repos[k]) repos[k] = await hostOf(k).repos(); }
      catch (err) { host.innerHTML = `<p class="note" data-s="error">${esc(err.message)}</p>`; return; }
      host.innerHTML = repos[k].length ? repos[k].map((r) => `<div class="card"><button class="grow" data-repo="${esc(r.id)}" data-route="${esc(routeOf(k, r.owner, r.name))}"><span class="ctitle">${esc(r.name)}</span>
          <small>${esc(r.owner)}${r.priv ? ' · private' : ''} · ${esc(r.branch)}${r.when ? ` · updated ${fmtAgo(Date.parse(r.when))}` : ''}</small>
          ${r.desc ? `<p class="rdesc">${esc(r.desc)}</p>` : ''}<span class="crt">${r.lang ? esc(r.lang) : HOSTS[k].name}</span></button></div>`).join('')
        : `<div class="empty"><b>No repositories</b>Type owner/repo above to open one the token can see.</div>`;
      host.onclick = (e) => { const b = e.target.closest('[data-route]'); if (b) go(b.dataset.route); };
    }));
  }

  // ---------- repositories on your machines (their own git and sign-in) ----------
  async function paintMachineRepos() {
    const host = $('mRepos'); if (!host) return;
    const ms = machines().filter((m) => m.git);
    if (!ms.length) { host.innerHTML = machines().length ? '<p class="dim" style="padding:0 16px">Your machines do not have git installed.</p>' : ''; return; }
    host.innerHTML = `<h2 class="sec">On your machines <small class="dim">uses git and the sign-in already on each machine, so no token is needed</small><span class="grow"></span><button class="btn sm" id="pullAll" title="Pull every repository on every machine">${ICON.down}<span>Pull all</span></button></h2>${ms.map((m) => `<div class="mgit" data-aid="${esc(m.aid)}"><div class="mgh"><b>${esc(m.host)}</b><span class="grow"></span>
        <input placeholder="https://github.com/owner/repo.git (GitHub, GitLab, Bitbucket…)" aria-label="Repository address to clone on ${esc(m.host)}" spellcheck="false" autocomplete="off"><button class="btn sm" data-clone>Clone here</button></div>
        <div class="cards" data-list><p class="dim" style="padding:0 4px">Loading…</p></div></div>`).join('')}`;
    const lists = new Map();
    for (const m of ms) {
      const box = host.querySelector(`[data-aid="${CSS.escape(m.aid)}"]`);
      const list = box.querySelector('[data-list]');
      const load = async () => {
        try {
          const r = await machineGit(m.aid, 'list'); lists.set(m.aid, r.repos);
          list.innerHTML = r.repos.length ? r.repos.map((x) => `<div class="card"><button class="grow" data-mrepo="${esc(x.name)}"><span class="ctitle">${esc(x.name)}</span>
              <small>${esc(x.branch)}${x.changed ? ` · ${x.changed} changed` : ''}${x.ahead ? ` · ${x.ahead} to push` : ''}${x.behind ? ` · ${x.behind} to pull` : ''}</small>
              <span class="crt">${esc((x.remote || 'no remote').replace(/^https:\/\/(github\.com|gitlab\.com|bitbucket\.org)\//, ''))}</span></button>
              <button class="icon" data-mpull="${esc(x.name)}" title="Pull ${esc(x.name)}" aria-label="Pull ${esc(x.name)}">${ICON.down}</button></div>`).join('')
            : `<p class="dim" style="padding:0 4px">No repositories in ${esc(r.root)} yet. Clone one above.</p>`;
        } catch (err) { list.innerHTML = `<p class="note" data-s="error">${esc(err.message)}</p>`; }
      };
      list.onclick = async (e) => {
        const p = e.target.closest('[data-mpull]');
        if (p) { p.disabled = true; try { const r = await machineGit(m.aid, 'pull', { repo: p.dataset.mpull }); toast(/up to date/i.test(r.out) ? `${p.dataset.mpull} is up to date.` : `Pulled ${p.dataset.mpull} on ${m.host}.`); load(); } catch (err) { toast(err.message, 7000); p.disabled = false; } return; }
        const b = e.target.closest('[data-mrepo]'); if (b) go(`mrepo/${m.aid}/${b.dataset.mrepo}`);
      };
      box.querySelector('[data-clone]').onclick = async (e) => {
        const url = box.querySelector('input').value.trim(); if (!url) { toast('Paste the repository address first.'); return; }
        e.currentTarget.textContent = 'Cloning…'; e.currentTarget.disabled = true;
        try { const r = await machineGit(m.aid, 'clone', { url }); toast(`Cloned ${r.name} on ${m.host}.`); go(`mrepo/${m.aid}/${r.name}`); }
        catch (err) { toast(err.message, 7000); e.currentTarget.textContent = 'Clone here'; e.currentTarget.disabled = false; }
      };
      box.load = load; load();
    }
    $('pullAll').onclick = async (e) => {
      const btn = e.currentTarget; btn.disabled = true; btn.querySelector('span').textContent = 'Pulling…';
      let ok = 0, fresh = 0; const bad = [];
      await Promise.all(ms.map(async (m) => {
        const rs = lists.get(m.aid) || (await machineGit(m.aid, 'list').then((r) => r.repos).catch(() => []));
        for (const r of rs) {
          try { const x = await machineGit(m.aid, 'pull', { repo: r.name }); ok++; if (!/up to date/i.test(x.out)) fresh++; }
          catch (err) { bad.push(`${r.name} on ${m.host}: ${err.message}`); }
        }
      }));
      toast(bad.length ? `Pulled ${ok}; ${bad.length} could not pull. ${bad[0]}` : ok ? `Pulled ${ok} repositor${ok === 1 ? 'y' : 'ies'}${fresh ? `, ${fresh} had new commits` : ', all up to date'}.` : 'No repositories to pull.', bad.length ? 9000 : 4000);
      btn.disabled = false; btn.querySelector('span').textContent = 'Pull all';
      host.querySelectorAll('.mgit').forEach((b) => b.load && b.load());
    };
  }

  // ---------- one project or repository ----------
  const keyOf = () => `pnb.git.${st.kind === 'gh' ? '' : `${st.kind}:`}${st.owner}/${st.name}@${st.branch}`;
  const saveChanges = () => store.set(keyOf(), st.changes);
  const changed = () => (st.kind === 'm' ? [...st.mchanged.keys()] : st.kind === 'l' ? [] : Object.keys(st.changes));
  const H = () => hostOf(st.kind);
  const hostName = () => (st.kind === 'm' ? st.owner : st.kind === 'l' ? 'this browser' : HOSTS[st.kind].name);
  async function loadBranch() {
    if (st.kind === 'm') {
      const r = await machineGit(st.aid, 'info', { repo: st.name });
      return { branch: r.branch, files: r.files.map((p) => ({ path: p, sha: p })), msg: r.last, mchanged: new Map(r.changed.map((c) => [c.path, c.code])), ahead: r.ahead, behind: r.behind };
    }
    if (st.kind === 'l') return { files: Object.keys(localFiles(st.id)).map((p) => ({ path: p, sha: p })) };
    return H().branch(st);
  }
  const failView = (err) => { $('view').innerHTML = `<div class="gitconnect"><p class="note" data-s="error">${esc(err.message)}</p><div class="prow"><button class="btn" id="ghBack">Back to repos</button></div></div>`; $('ghBack').onclick = () => go('repos'); };
  async function renderRepo(r) {
    const kind = r.aid ? 'm' : r.local ? 'l' : r.host || 'gh';
    const same = st && st.kind === kind && st.aid === r.aid && st.id === r.local && st.owner === (r.owner || st.owner) && st.name === (r.name || st.name) && (!r.branch || st.branch === r.branch);
    if (!same && kind === 'm') {
      const mach = machines().find((m) => m.aid === r.aid);
      st = { kind, aid: r.aid, owner: mach ? mach.host : 'machine', name: r.name, branch: '', files: [], changes: {}, mchanged: new Map(), text: new Map(), open: null, folded: new Set(), filter: '' };
      setTop({ title: r.name, back: 'Repos' });
      $('view').innerHTML = '<p class="dim" style="padding:16px">Opening the repository on your machine…</p>'; actions([]);
      try { Object.assign(st, await loadBranch()); } catch (err) { failView(err); return; }
    } else if (!same && kind === 'l') {
      const p = localList().find((x) => x.id === r.local);
      if (!p) { failView(new Error('That project is not in this browser.')); return; }
      st = { kind, id: p.id, owner: 'local', name: p.name, branch: '', files: [], changes: {}, text: new Map(), open: null, folded: new Set(), filter: '' };
      Object.assign(st, await loadBranch());
      st.open = st.files.some((f) => f.path === 'main.py') ? 'main.py' : null;
    } else if (!same) {
      if (!tokenOf(kind)) { go('repos'); toast(`Connect ${HOSTS[kind].name} first.`); return; }
      st = { kind, owner: r.owner, name: r.name, branch: r.branch || '', head: '', files: [], changes: {}, text: new Map(), open: null, folded: new Set(), filter: '' };
      setTop({ title: `${r.owner}/${r.name}`, back: 'Repos' });
      $('view').innerHTML = `<p class="dim" style="padding:16px">Opening the repository on ${HOSTS[kind].name}…</p>`; actions([]);
      try {
        st.defaultBranch = await H().defaultBranch(st);
        if (!st.branch) st.branch = st.defaultBranch;
        Object.assign(st, await loadBranch());
        st.changes = store.get(keyOf(), {});
      } catch (err) { failView(err); return; }
    }
    setTop({ title: st.name, back: 'Repos' }); document.body.classList.add('wide');
    const common = [{ label: 'New file', act: newFile }, { label: 'Search in files', act: () => { $('gSearch') && $('gSearch').focus(); } }];
    const rules = [{ label: 'AI rules…', act: openRules }];
    $('menuBtn').onclick = (e) => showPop(e.currentTarget, st.kind === 'l' ? [...common,
      ...rules, { label: 'Rename project', act: renameLocal }, { label: 'Download all files', act: downloadLocal }, { sep: true }, { label: 'Delete project', danger: true, act: deleteLocal }]
      : st.kind === 'm' ? [...common, { label: 'New branch from here', act: newBranch }, { label: 'Merge a branch into this one', act: mergeInto },
        { label: 'Run tests', act: runTests }, { label: 'History', act: showLog }, ...rules] : [
        ...common, { label: 'New branch from here', act: newBranch },
        ...(st.kind === 'gh' ? [{ label: 'Pull requests', act: showPulls },
          ...(st.defaultBranch && st.branch !== st.defaultBranch ? [{ label: `Open a pull request into ${st.defaultBranch}`, act: openPull }] : []),
          { label: 'Merge a branch into this one', act: mergeInto }] : []),
        ...rules,
        { label: `Open on ${HOSTS[st.kind].name}`, act: () => window.open(H().web(st), '_blank', 'noopener') },
        { sep: true }, { label: 'Throw away all my changes', danger: true, act: discardAll }]);
    paintRepo();
  }
  function paintRepo() {
    const n = changed().length;
    $('view').innerHTML = `<div class="gitbar">
        ${st.kind === 'l' ? `<span class="chip mchip" title="Saved in this browser">${ICON.branch}<span>In this browser</span></span>` : `<button class="chip" id="gBranch" title="Switch branch">${ICON.branch}<span>${esc(st.branch)}</span></button>`}
        <span class="seg gview" role="group" aria-label="View"><button data-view="files" aria-pressed="${st.view !== 'board'}">Files</button><button data-view="board" aria-pressed="${st.view === 'board'}">Board</button></span>
        <span class="gitwhen dim" title="${esc(st.msg || '')}">${esc((st.msg || '').split('\n')[0].slice(0, 60))}</span>
        ${st.kind === 'm' ? `<span class="chip mchip" title="Uses git and the sign-in on this machine">${esc(st.owner)}${st.ahead ? ` · ${st.ahead} to push` : ''}${st.behind ? ` · ${st.behind} to pull` : ''}</span>` : BROWSER.has(st.kind) && st.kind !== 'gh' ? `<span class="chip mchip">${HOSTS[st.kind].name}</span>` : ''}
        <span class="grow"></span>
        ${st.kind === 'm' || hasTests() ? '<button class="btn sm" id="gTest" title="Run the tests">Run tests</button>' : ''}
        ${st.kind === 'l' ? '' : `<button class="btn sm" id="gPull" title="Get the latest">${ICON.down}<span>Pull</span></button>
        <button class="btn sm primary" id="gPush" ${n ? '' : 'disabled'} title="Commit your changes and push them to ${esc(hostName())}">${ICON.up}<span>Commit &amp; push${n ? ` (${n})` : ''}</span></button>`}
      </div>
      <div class="gitsplit${st.open ? ' hasfile' : ''}"><aside class="gtree"><div class="gfind"><input id="gFilter" placeholder="Find a file" value="${esc(st.filter)}" autocomplete="off" spellcheck="false" aria-label="Find a file">
        <input id="gSearch" placeholder="Search inside files" autocomplete="off" spellcheck="false" aria-label="Search inside files"></div><div id="gList"></div></aside>
        <section class="gfile" id="gFile"></section></div><div class="gout" id="gOut" hidden><div class="gouth"><b id="gOutT">Output</b><span class="grow"></span><button class="icon" id="gOutX" aria-label="Close the output">✕</button></div><pre id="gOutP"></pre><div id="gOutI"></div><div id="gOutF" hidden></div></div>`;
    $('view').querySelectorAll('[data-view]').forEach((b) => { b.onclick = () => { if (st.view === b.dataset.view) return; st.view = b.dataset.view; paintRepo(); }; });
    if (st.view === 'board') { const split = $('view').querySelector('.gitsplit'); split.outerHTML = '<div class="gboard" id="gBoard"></div>'; mountBoard(); }
    if ($('gTest')) $('gTest').onclick = runTests;
    $('gOutX').onclick = () => { $('gOut').hidden = true; };
    if ($('gBranch')) $('gBranch').onclick = (e) => switchBranch(e.currentTarget);
    if ($('gPull')) { $('gPull').onclick = pull; $('gPush').onclick = push; }
    if (st.view === 'board') return;
    $('gFilter').oninput = (e) => { st.filter = e.target.value; st.hits = null; paintTree(); };
    $('gSearch').onkeydown = (e) => { if (e.key === 'Enter') search(e.target.value); else if (e.key === 'Escape') { e.target.value = ''; st.hits = null; paintTree(); } };
    if (st.view === 'board') return;
    paintTree(); paintFile();
  }
  // ---------- the project board (.pocnote/board.json, so it travels with the code) ----------
  async function mountBoard() {
    const host = $('gBoard'); if (!host) return;
    host.innerHTML = '<p class="dim" style="padding:16px">Opening the board…</p>';
    const has = () => st.files.some((f) => f.path === BOARD) || (st.changes[BOARD] && !st.changes[BOARD].deleted);
    let wt = null;
    await boards.mount(host, {
      title: st.name,
      me: () => prefs.liveName || prefs.ghUser || prefs.glUser || prefs.bbUser || 'Me',
      files: () => [...new Set([...st.files.map((f) => f.path), ...changed()])],
      openFile: (p) => { st.view = 'files'; st.open = p; paintRepo(); },
      load: async () => { if (!has()) return null; try { return JSON.parse(await fileText(BOARD)); } catch { return null; } },
      save: async (b) => {
        const text = `${JSON.stringify(b, null, 1)}\n`;
        if (st.kind === 'l') { const f = localFiles(st.id); f[BOARD] = text; saveLocal(st.id, f); if (!has()) st.files.push({ path: BOARD, sha: BOARD }); return; }
        if (st.kind === 'm') {
          clearTimeout(wt); wt = setTimeout(async () => { try { await machineGit(st.aid, 'write', { repo: st.name, path: BOARD, content: text }); const r = await loadBranch(); st.files = r.files; st.mchanged = r.mchanged; refreshBar(); } catch (err) { toast(err.message, 6000); } }, 300);
          return;
        }
        const f = st.files.find((x) => x.path === BOARD);
        st.changes[BOARD] = { ...(st.changes[BOARD] || {}), content: text, base: f ? f.sha : null, deleted: false }; saveChanges(); refreshBar();
      },
    });
  }
  const hasTests = () => st.kind !== 'm' && st.files.some((f) => /(^|\/)(test_[^/]*|[^/]*_test)\.py$/.test(f.path));
  function paintTree() {
    const host = $('gList'); if (!host) return;
    if (st.hits) { paintHits(); return; }
    const f = st.filter.toLowerCase();
    const paths = new Set(st.files.map((x) => x.path));
    for (const p of changed()) paths.add(p);
    const list = [...paths].sort((a, b) => a.localeCompare(b));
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
    if (st.truncated) host.insertAdjacentHTML('beforeend', `<p class="dim" style="padding:8px">This repository is very large; ${esc(hostName())} sent only part of the file list. Use Find a file.</p>`);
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
    if (st.kind === 'l') return localFiles(st.id)[path] ?? '';
    const c = st.changes[path]; if (c && !c.deleted && c.content != null) return c.content;
    const f = st.files.find((x) => x.path === path); if (!f) return '';
    if (st.text.has(f.sha)) return st.text.get(f.sha);
    const t = await H().text(st, f); st.text.set(f.sha, t); return t;
  }

  // ---------- search inside files ----------
  const TEXTY = /\.(py|ipynb|js|mjs|cjs|ts|tsx|jsx|json|md|txt|html?|css|scss|sh|bash|ya?ml|toml|ini|cfg|c|h|cc|cpp|hpp|java|kt|cs|go|rs|rb|php|pl|lua|jl|r|sql|swift|dart|vue|svelte|xml|csv|env|gitignore|dockerfile)$|(^|\/)(Dockerfile|Makefile|README|LICENSE)$/i;
  async function search(q) {
    q = (q || '').trim(); if (!q) { st.hits = null; paintTree(); return; }
    const host = $('gList'); st.hits = { q, list: [], done: false, note: '' }; host.innerHTML = '<p class="dim" style="padding:8px">Searching…</p>';
    const ql = q.toLowerCase();
    try {
      if (st.kind === 'm') { st.hits.list = (await machineGit(st.aid, 'grep', { repo: st.name, q })).hits; }
      else {
        const paths = [...new Set([...st.files.map((f) => f.path), ...changed()])].filter((p) => TEXTY.test(p) && !(st.changes[p] && st.changes[p].deleted));
        const todo = paths.filter((p) => { const f = st.files.find((x) => x.path === p); return !f || !f.size || f.size < 400000; }).slice(0, 600);
        if (paths.length > todo.length) st.hits.note = `Searched the first ${todo.length} of ${paths.length} text files.`;
        let i = 0; let doneN = 0;
        const worker = async () => {
          while (i < todo.length && st.hits && st.hits.q === q) {
            const p = todo[i++];
            let t = ''; try { t = await fileText(p); } catch { t = ''; }
            t.split('\n').forEach((line, n) => { if (line.toLowerCase().includes(ql) && st.hits.list.length < 400) st.hits.list.push({ path: p, line: n + 1, text: line.trim().slice(0, 300) }); });
            doneN++; if (doneN % 25 === 0 && $('gList')) $('gList').innerHTML = `<p class="dim" style="padding:8px">Searching… ${doneN} of ${todo.length} files</p>`;
          }
        };
        await Promise.all(Array.from({ length: BROWSER.has(st.kind) ? 6 : 1 }, worker));
      }
    } catch (err) { st.hits.note = err.message; }
    if (!st.hits || st.hits.q !== q) return;
    st.hits.done = true; paintHits();
  }
  function paintHits() {
    const host = $('gList'); const h = st.hits;
    const files = new Map(); for (const x of h.list) { if (!files.has(x.path)) files.set(x.path, []); files.get(x.path).push(x); }
    const mark = (t) => { const i = t.toLowerCase().indexOf(h.q.toLowerCase()); return i < 0 ? esc(t) : `${esc(t.slice(0, i))}<mark>${esc(t.slice(i, i + h.q.length))}</mark>${esc(t.slice(i + h.q.length))}`; };
    host.innerHTML = `<div class="ghitsh"><b>${h.list.length >= 400 ? '400+' : h.list.length} match${h.list.length === 1 ? '' : 'es'}</b> in ${files.size} file${files.size === 1 ? '' : 's'} for “${esc(h.q)}” <button class="btn sm" id="gHitsX">Clear</button>${h.note ? `<small class="dim">${esc(h.note)}</small>` : ''}</div>`
      + [...files].map(([p, l]) => `<div class="ghitf"><b>${esc(p)}</b>${l.slice(0, 30).map((x) => `<button class="ghit" data-hp="${esc(p)}" data-hl="${x.line}"><span class="dim">${x.line}</span> ${mark(x.text)}</button>`).join('')}</div>`).join('');
    $('gHitsX').onclick = () => { st.hits = null; $('gSearch').value = ''; paintTree(); };
    host.onclick = (e) => { const b = e.target.closest('[data-hp]'); if (b) { st.jump = Number(b.dataset.hl); openFile(b.dataset.hp); } };
  }

  async function openFile(path) { st.open = path; document.querySelector('.gitsplit')?.classList.add('hasfile'); if (!st.hits) paintTree(); await paintFile(); }
  async function paintFile() {
    const host = $('gFile'); if (!host) return;
    if (!st.open) { host.innerHTML = `<div class="empty"><b>${esc(st.name)}</b>${st.files.length} files${st.kind === 'l' ? '' : ` on ${esc(st.branch)}`}. Pick a file to read or edit it.</div>`; ed = null; return; }
    const path = st.open; const c = st.changes[path]; const e = ext(path);
    const canRun = RUNNABLE.has(e);
    host.innerHTML = `<div class="gfhead"><button class="icon gback" id="gBack" aria-label="Back to files">${ICON.back}</button><b class="grow">${esc(path)}</b>
        ${canRun ? `<button class="btn sm primary" id="gRun" title="${e === 'html' || e === 'htm' || e === 'md' ? 'Show a preview' : 'Run this file (Ctrl+Enter)'}">${ICON.play}<span>${e === 'html' || e === 'htm' || e === 'md' ? 'Preview' : 'Run'}</span></button>` : ''}
        ${e === 'py' || e === 'ipynb' ? '<button class="btn sm" id="gNb" title="Open as a notebook and run it cell by cell">Notebook</button>' : ''}
        ${c ? '<button class="btn sm" id="gRevert" title="Undo your changes to this file">Undo changes</button>' : ''}
        <button class="icon" id="gFileMore" aria-label="File options">${ICON.dots}</button></div>
      ${c && c.conflict ? `<div class="note gconf" data-s="error">This file also changed on ${esc(hostName())} since you started. <button class="btn sm" id="gMine">Keep mine</button> <button class="btn sm" id="gTheirs">Take theirs</button></div>` : ''}
      ${c && c.deleted ? '<p class="note">This file will be deleted when you push. <button class="btn sm" id="gUndel">Keep it</button></p>' : ''}
      <div class="ged"><p class="dim" style="padding:12px">Loading…</p></div>`;
    $('gBack').onclick = () => { st.open = null; document.querySelector('.gitsplit')?.classList.remove('hasfile'); paintTree(); paintFile(); };
    $('gRevert') && ($('gRevert').onclick = () => { delete st.changes[path]; saveChanges(); refreshBar(); paintTree(); paintFile(); });
    $('gUndel') && ($('gUndel').onclick = () => { delete st.changes[path]; saveChanges(); refreshBar(); paintTree(); paintFile(); });
    $('gMine') && ($('gMine').onclick = () => { st.changes[path].base = st.changes[path].conflict; delete st.changes[path].conflict; saveChanges(); paintTree(); paintFile(); toast(`Kept your version. Push to save it on ${hostName()}.`); });
    $('gTheirs') && ($('gTheirs').onclick = () => { delete st.changes[path]; saveChanges(); refreshBar(); paintTree(); paintFile(); toast(`Took the version from ${hostName()}.`); });
    $('gRun') && ($('gRun').onclick = () => run(path));
    $('gFileMore').onclick = (ev) => showPop(ev.currentTarget, [
      ...(canRun && !['html', 'htm', 'md'].includes(e) ? [{ label: 'Run with arguments…', act: async () => { const a = await ask('Run with arguments', st.args || '', 'Run', 'Arguments'); if (a == null) return; st.args = a; run(path, a); } }] : []),
      { label: 'Rename or move', act: () => renameFile(path) },
      { label: 'Delete file', danger: true, act: () => deleteFile(path) }]);
    let text;
    try { text = await fileText(path); } catch (err) { host.querySelector('.ged').innerHTML = `<p class="note" data-s="error">${esc(err.message)}</p>`; return; }
    if (st.open !== path) return;
    $('gNb') && ($('gNb').onclick = () => openAsNotebook({ kind: st.kind, aid: st.aid, local: st.id, owner: st.owner, name: st.name, branch: st.branch, path }, ed ? ed.getValue() : text));
    const mode = MODES[e];
    if (mode && mode !== 'python' && !CodeMirror.modes[mode]) { try { if (mode === 'rust') await loadScript('https://cdnjs.cloudflare.com/ajax/libs/codemirror/5.65.16/addon/mode/simple.min.js'); if (mode === 'htmlmixed') { await loadScript(`${CM}xml/xml.min.js`); await loadScript(`${CM}javascript/javascript.min.js`); await loadScript(`${CM}css/css.min.js`); } await loadScript(`${CM}${mode}/${mode}.min.js`); } catch { /* plain text */ } }
    const box = host.querySelector('.ged'); box.innerHTML = '';
    ed = CodeMirror(box, { value: text, mode: MIME[e] || mode || null, theme: 'pnb', lineNumbers: true, lineWrapping: false, indentUnit: e === 'py' ? 4 : 2, readOnly: !!(c && c.deleted), viewportMargin: 50, inputStyle: DEVICE === 'computer' ? 'textarea' : 'contenteditable',
      extraKeys: { 'Ctrl-Enter': () => canRun && run(path), 'Cmd-Enter': () => canRun && run(path), 'Ctrl-F': 'findPersistent', 'Cmd-F': 'findPersistent', 'Ctrl-H': 'replace', 'Cmd-Alt-F': 'replace', 'Ctrl-G': 'jumpToLine' } });
    if (st.jump) { const ln = st.jump - 1; st.jump = 0; setTimeout(() => { if (!ed) return; ed.setCursor({ line: ln, ch: 0 }); ed.scrollIntoView({ line: ln, ch: 0 }, 120); ed.addLineClass(ln, 'background', 'jump-line'); ed.focus(); }, 30); }
    const original = () => (st.files.find((x) => x.path === path) ? st.text.get(st.files.find((x) => x.path === path).sha) : null);
    if (st.kind === 'm' || st.kind === 'l') {
      let wt = null;
      ed.on('change', () => {
        const v = ed.getValue(); clearTimeout(wt);
        if (st.kind === 'l') { wt = setTimeout(() => { const f = localFiles(st.id); f[path] = v; saveLocal(st.id, f); }, 250); return; }
        st.text.set(path, v);
        wt = setTimeout(async () => {
          try { await machineGit(st.aid, 'write', { repo: st.name, path, content: v }); const r = await loadBranch(); st.mchanged = r.mchanged; st.ahead = r.ahead; refreshBar(); if (!st.hits) paintTree(); }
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
      saveChanges(); refreshBar(); clearTimeout(treeTimer); treeTimer = setTimeout(() => { if (st.hits) return; const l = $('gList'); const y = l ? l.scrollTop : 0; paintTree(); if ($('gList')) $('gList').scrollTop = y; }, 400);
    });
    setTimeout(() => ed && ed.refresh(), 0);
  }
  function refreshBar() {
    const b = $('gPush'); if (!b) return; const n = changed().length;
    b.disabled = !n; b.querySelector('span').textContent = `Commit & push${n ? ` (${n})` : ''}`;
  }

  // ---------- run a file ----------
  async function run(path, argStr) {
    if (st.kind === 'l' && ed) { const f = localFiles(st.id); f[path] = ed.getValue(); saveLocal(st.id, f); }
    const e = ext(path); const box = $('gOut'); const pre = $('gOutP'); const fr = $('gOutF');
    box.hidden = false; box.dataset.ok = ''; pre.textContent = ''; fr.hidden = true; pre.hidden = false; $('gOutI').innerHTML = '';
    let text = ed && st.open === path ? ed.getValue() : await fileText(path);
    if (e === 'html' || e === 'htm') { // bring the page's own CSS and JavaScript files into the preview
      const dir = path.includes('/') ? path.slice(0, path.lastIndexOf('/') + 1) : '';
      const get = async (href) => { const p = (dir + href).replace(/^\.\//, ''); try { return st.files.some((f) => f.path === p) || st.changes[p] ? await fileText(p) : null; } catch { return null; } };
      for (const m of [...text.matchAll(/<link[^>]+href="([^"]+\.css)"[^>]*>/gi)]) { const css = await get(m[1]); if (css != null) text = text.replace(m[0], `<style>${css}</style>`); }
      for (const m of [...text.matchAll(/<script[^>]+src="([^"]+\.js)"[^>]*><\/script>/gi)]) { const js = await get(m[1]); if (js != null) text = text.replace(m[0], `<script>${js.replace(/<\/script/gi, '<\\/script')}</script>`); }
    }
    if (e === 'html' || e === 'htm' || e === 'md') {
      $('gOutT').textContent = `Preview of ${path.split('/').pop()}`; pre.hidden = true; fr.hidden = false;
      fr.innerHTML = '<iframe sandbox="allow-scripts" title="Preview"></iframe>';
      fr.firstChild.srcdoc = e === 'md' ? `<meta charset="utf-8"><style>body{font:15px/1.6 system-ui,sans-serif;max-width:760px;margin:16px auto;padding:0 16px}pre,code{background:#eef0f3;border-radius:6px}pre{padding:10px;overflow:auto}</style>${window.DOMPurify ? DOMPurify.sanitize(marked.parse(text)) : esc(text)}` : text;
      return;
    }
    const args = (argStr || '').match(/"[^"]*"|'[^']*'|\S+/g)?.map((a) => a.replace(/^["']|["']$/g, '')) || [];
    $('gOutT').textContent = `Running ${path.split('/').pop()}…`;
    const btn = $('gRun'); if (btn) btn.disabled = true;
    const out = (o) => { if (o.kind === 'image' && o.png) { const im = document.createElement('img'); im.src = `data:image/png;base64,${o.png}`; im.alt = 'Chart from the program'; $('gOutI').appendChild(im); return; } pre.textContent += o.text || ''; if (o.kind === 'error' && o.text && !o.text.endsWith('\n')) pre.textContent += '\n'; pre.scrollTop = pre.scrollHeight; };
    let files = null;
    if (st.kind !== 'm' && e === 'py') { // Python in this browser: the project's Python and data files go with it, so imports work
      files = {};
      const want = [...new Set([...st.files.map((f) => f.path), ...changed()])].filter((p) => /\.(py|txt|csv|json|tsv|md|ya?ml|toml|ini|cfg)$/i.test(p) && !(st.changes[p] && st.changes[p].deleted)).slice(0, 150);
      await Promise.all(want.map(async (p) => { try { files[p] = p === path ? text : await fileText(p); } catch { /* skip files that cannot be read */ } }));
    }
    const t0 = performance.now();
    let r;
    try { r = await runFile({ path, text, ext: e, args, files, machine: st.kind === 'm' ? { aid: st.aid, repo: st.name } : null, out }); }
    catch (err) { out({ kind: 'error', text: err.message }); r = { ok: false }; }
    const ms = performance.now() - t0;
    $('gOutT').textContent = `${path.split('/').pop()}: ${r.ok ? 'finished' : 'failed'} in ${ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`}${r.where ? ` ${r.where}` : ''}`;
    box.dataset.ok = r.ok ? '1' : '0';
    if ($('gRun')) $('gRun').disabled = false;
  }

  // ---------- files ----------
  async function newFile() {
    const p0 = await ask('New file', st.open && st.open.includes('/') ? `${st.open.slice(0, st.open.lastIndexOf('/') + 1)}new_file.py` : 'new_file.py', 'Create', 'Path'); if (!p0) return;
    const path = p0.replace(/^\/+/, '');
    if (st.kind === 'm') {
      try { await machineGit(st.aid, 'write', { repo: st.name, path, content: '' }); Object.assign(st, await loadBranch()); st.text.set(path, ''); paintRepo(); openFile(path); } catch (err) { toast(err.message, 6000); }
      return;
    }
    if (st.kind === 'l') {
      const f = localFiles(st.id); if (path in f) { toast('A file with that name exists.'); return; }
      f[path] = ''; saveLocal(st.id, f); Object.assign(st, await loadBranch()); paintRepo(); openFile(path); return;
    }
    if (st.files.some((x) => x.path === path) || st.changes[path]) { toast('A file with that name exists.'); return; }
    st.changes[path] = { content: '', base: null }; saveChanges(); refreshBar(); openFile(path);
  }
  async function renameFile(path) {
    const to = await ask('Rename or move', path, 'Rename', 'New path'); if (!to || to === path) return;
    if (st.kind === 'm') {
      try { const t = await fileText(path); await machineGit(st.aid, 'write', { repo: st.name, path: to, content: t }); await machineGit(st.aid, 'delete', { repo: st.name, path }); st.text.delete(path); Object.assign(st, await loadBranch()); st.open = to; paintRepo(); } catch (err) { toast(err.message, 6000); }
      return;
    }
    if (st.kind === 'l') { const f = localFiles(st.id); f[to] = f[path]; delete f[path]; saveLocal(st.id, f); Object.assign(st, await loadBranch()); st.open = to; paintRepo(); return; }
    const text = await fileText(path); const f = st.files.find((x) => x.path === path);
    st.changes[to] = { content: text, base: null };
    if (f) st.changes[path] = { deleted: true, base: f.sha }; else delete st.changes[path];
    saveChanges(); refreshBar(); openFile(to);
  }
  async function deleteFile(path) {
    if (st.kind === 'm') { try { await machineGit(st.aid, 'delete', { repo: st.name, path }); st.text.delete(path); Object.assign(st, await loadBranch()); st.open = null; paintRepo(); } catch (err) { toast(err.message, 6000); } return; }
    if (st.kind === 'l') {
      if (!(await confirmDlg(`Delete ${path}?`, 'It is removed from this project in this browser.', 'Delete'))) return;
      const f = localFiles(st.id); delete f[path]; saveLocal(st.id, f); Object.assign(st, await loadBranch()); st.open = null; paintRepo(); return;
    }
    const f = st.files.find((x) => x.path === path); if (!f) { delete st.changes[path]; } else st.changes[path] = { deleted: true, base: f.sha }; saveChanges(); refreshBar(); paintTree(); paintFile();
  }
  async function renameLocal() {
    const n = await ask('Rename project', st.name, 'Rename'); if (!n) return;
    const l = localList(); const p = l.find((x) => x.id === st.id); p.name = n; store.set('pnb.local', l); st.name = n; setTop({ title: n, back: 'Repos' });
  }
  async function deleteLocal() {
    if (!(await confirmDlg(`Delete ${st.name}?`, 'All its files are removed from this browser. Download them first if you want to keep them.', 'Delete'))) return;
    store.set('pnb.local', localList().filter((x) => x.id !== st.id)); localStorage.removeItem(`pnb.local.${st.id}`); st = null; go('repos');
  }
  function downloadLocal() {
    const f = localFiles(st.id);
    window.pnbSaveFile(`${st.name.replace(/[^\w\- ]+/g, '').trim() || 'project'}.txt`, Object.entries(f).map(([p, t]) => `===== ${p} =====\n${t}`).join('\n\n'));
  }
  async function discardAll() {
    if (!changed().length) { toast('There are no changes to throw away.'); return; }
    if (!(await confirmDlg('Throw away your changes?', `${changed().length} changed files go back to the version on ${hostName()}.`, 'Throw away'))) return;
    st.changes = {}; saveChanges(); paintRepo();
  }

  // ---------- branches ----------
  async function switchBranch(anchor) {
    if (st.kind === 'm') {
      let r; try { r = await machineGit(st.aid, 'branches', { repo: st.name }); } catch (err) { toast(err.message, 5000); return; }
      showPop(anchor, [...r.branches.map((b) => ({ label: b, on: b === st.branch, act: async () => { try { await machineGit(st.aid, 'checkout', { repo: st.name, branch: b }); st.text.clear(); Object.assign(st, await loadBranch()); st.open = null; paintRepo(); toast(`Switched to ${st.branch}.`); } catch (err) { toast(err.message, 6000); } } })), { sep: true }, { label: 'New branch from here', act: newBranch }]);
      return;
    }
    let list;
    try { list = await H().branches(st); } catch (err) { toast(err.message, 5000); return; }
    showPop(anchor, [...list.map((b) => ({ label: b, on: b === st.branch, act: () => go(routeOf(st.kind, st.owner, st.name, b)) })), { sep: true }, { label: 'New branch from here', act: newBranch }]);
  }
  async function newBranch() {
    const name = await ask('New branch', `${prefs.ghUser || prefs.glUser || prefs.bbUser || 'my'}-changes`, 'Create', 'Branch name'); if (!name) return;
    if (st.kind === 'm') { try { await machineGit(st.aid, 'checkout', { repo: st.name, branch: name, new: true }); Object.assign(st, await loadBranch()); paintRepo(); toast(`On new branch ${name}. Your changes came with you.`); } catch (err) { toast(err.message, 6000); } return; }
    try {
      await H().newBranch(st, name);
      const carry = st.changes; const { kind, owner, name: repo } = st; st.branch = name; store.set(keyOf(), carry);
      toast(`Branch ${name} made. Your changes moved with you.`); st = null; go(routeOf(kind, owner, repo, name));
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
      const moved = H().changed ? await H().changed(st, old, nx.head).catch(() => null) : null;
      let clash = 0;
      for (const [p, c] of Object.entries(st.changes)) {
        const now = shaOf.get(p) || null;
        if (moved) { // the host names files by commit: only files changed upstream can clash
          if (moved.has(p)) { c.conflict = now || 'gone'; clash++; } else if (c.base) c.base = now;
        } else if ((c.base || null) !== now) { c.conflict = now || 'gone'; clash++; }
      }
      const n = await H().count(st, old, nx.head);
      Object.assign(st, nx); saveChanges();
      if (st.open && !st.changes[st.open] && !shaOf.has(st.open)) st.open = null;
      paintRepo();
      toast(`Pulled ${n != null ? `${n} new commit${n === 1 ? '' : 's'}` : 'the latest'}${clash ? `. ${clash} of your changed files also changed on ${hostName()}: choose which version to keep.` : '.'}`, clash ? 8000 : 4000);
      return clash;
    } catch (err) { toast(err.message, 6000); return -1; }
    finally { const b2 = $('gPull'); if (b2) { b2.disabled = false; b2.querySelector('span').textContent = 'Pull'; } }
  }
  async function push() {
    const files = changed(); if (!files.length) return;
    if (st.kind !== 'm' && files.some((p) => st.changes[p] && st.changes[p].conflict)) { toast(`Some files changed on ${hostName()} too. Choose Keep mine or Take theirs on each first.`, 6000); return; }
    const def = files.length === 1 ? `Update ${files[0].split('/').pop()}` : `Update ${files.length} files`;
    const msg = await ask('Commit and push', def, 'Commit & push', 'Message'); if (!msg) return;
    const b = $('gPush'); b.disabled = true; b.querySelector('span').textContent = 'Pushing…';
    if (st.kind === 'm') {
      try { await machineGit(st.aid, 'commit', { repo: st.name, message: msg, push: true }); Object.assign(st, await loadBranch()); paintRepo(); toast(`Committed and pushed ${files.length} file${files.length === 1 ? '' : 's'} from ${st.owner}.`); }
      catch (err) { toast(err.message, 8000); Object.assign(st, await loadBranch().catch(() => ({}))); paintRepo(); }
      return;
    }
    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        try { await H().commit(st, Object.fromEntries(files.map((p) => [p, st.changes[p]])), msg); }
        catch (err) {
          if (err.status === 422 && attempt === 0) { const clash = await pull(true); if (clash) return; continue; } // someone pushed first: pull, then try again
          throw err;
        }
        st.changes = {}; saveChanges();
        Object.assign(st, await loadBranch()); paintRepo();
        toast(`Pushed ${files.length} file${files.length === 1 ? '' : 's'} to ${st.branch}.`);
        return;
      }
    } catch (err) { toast(err.message, 6000); refreshBar(); const b2 = $('gPush'); if (b2) b2.querySelector('span').textContent = `Commit & push (${changed().length})`; }
  }

  // ---------- AI rules (nxHuman by Prajjwal Datir) ----------
  const hasFile = (p) => st.files.some((f) => f.path === p) || !!(st.changes[p] && !st.changes[p].deleted);
  async function writeText(path, text) { // the same three ways the board saves
    if (st.kind === 'l') { const f = localFiles(st.id); f[path] = text; saveLocal(st.id, f); if (!st.files.some((x) => x.path === path)) st.files.push({ path, sha: path }); return; }
    if (st.kind === 'm') { await machineGit(st.aid, 'write', { repo: st.name, path, content: text }); const r = await loadBranch(); st.files = r.files; st.mchanged = r.mchanged; refreshBar(); return; }
    const f = st.files.find((x) => x.path === path);
    st.changes[path] = { ...(st.changes[path] || {}), content: text, base: f ? f.sha : null, deleted: false }; saveChanges(); refreshBar();
  }
  const by = () => (prefs.liveName ? ` (by ${prefs.liveName})` : '');
  async function addRules(stack) {
    const ms = machines().filter((m) => m.online !== false);
    if (st.kind === 'm') {
      toast(`Running nxHuman on ${st.owner}…`, 3000);
      try { await machineGit(st.aid, 'nxhuman', { repo: st.name, stack }); Object.assign(st, await loadBranch()); paintRepo(); toast('Added .rules and .nxlogs. Commit & push to share them.', 6000); return true; }
      catch (err) { toast(err.message, 8000); return false; }
    }
    if (!ms.length) { toast('nxHuman runs with Node.js on one of your machines. Add a machine, or start simple rules here instead.', 7000); return false; }
    const m = ms.find((x) => (x.langs || []).includes('node')) || ms[0];
    toast(`Running nxHuman on ${m.host}…`, 3000);
    try {
      const r = await machineGit(m.aid, 'nxhuman', { stack });
      for (const [p, t] of Object.entries(r.files)) {
        if (hasFile(p) && p === '.rules' && !(await confirmDlg('Replace .rules?', 'This repository already has a .rules file. Replace it with the one from nxHuman?', 'Replace'))) continue;
        if (p === '.nxlogs' && hasFile(p)) continue; // keep the decisions already logged
        await writeText(p, t);
      }
      paintRepo(); toast(st.kind === 'l' ? 'Added .rules and .nxlogs.' : 'Added .rules and .nxlogs as changes. Commit & push to share them.', 6000); return true;
    } catch (err) { toast(err.message, 8000); return false; }
  }
  // The AI rules panel: settle open decisions, log new ones, and see what was decided.
  async function openRules() {
    const rules = hasFile('.rules') ? await fileText('.rules') : '';
    const logs = hasFile('.nxlogs') ? await fileText('.nxlogs') : '';
    const info = parseRules(rules); const log = parseLogs(logs).filter((e) => !['INIT', 'CONTEXT'].includes(e.cat)).slice(-8).reverse();
    const intro = `<p class="hint">These files tell AI helpers, pocnote's own AI included, how to work in <b>${esc(st.name)}</b>: <code>.rules</code> holds the principles and open decisions, <code>.nxlogs</code> remembers what was decided. Made with <a href="https://github.com/PrajjwalDatir/nxhuman" target="_blank" rel="noopener">nxHuman</a> by Prajjwal Datir.</p>`;
    if (!rules) {
      openSheet(`<h2>AI rules</h2>${intro}
        <div class="set"><span>Kind of project</span><span class="seg" role="group" id="rStack">${[['python', 'Python'], ['nextjs', 'Next.js'], ['web', 'Web'], ['other', 'Other']].map(([v, n], i) => `<button data-v="${v}" aria-pressed="${i === 0}">${n}</button>`).join('')}</span></div>
        <button class="btn primary wide" id="rNx">Add nxHuman rules (runs on your machine)</button>
        <button class="btn wide" id="rStart">Start simple rules here</button>
        <p class="hint">nxHuman writes the full rules and needs Node.js on one of your machines. The simple rules use the same format, so you can switch later.</p>`, (p) => {
        let stack = 'python';
        p.querySelectorAll('#rStack [data-v]').forEach((b) => b.onclick = () => { stack = b.dataset.v; p.querySelectorAll('#rStack [data-v]').forEach((x) => x.setAttribute('aria-pressed', x === b)); });
        p.querySelector('#rNx').onclick = async () => { closeSheet(); if (await addRules(['python', 'nextjs'].includes(stack) ? stack : undefined)) openRules(); };
        p.querySelector('#rStart').onclick = async () => {
          try { await writeText('.rules', starterRules(st.name, stack)); if (!hasFile('.nxlogs')) await writeText('.nxlogs', appendLog('', logLine('INIT', `rules started in pocnote (${stack})`))); paintRepo(); openRules(); toast(st.kind === 'l' || st.kind === 'm' ? 'Added .rules and .nxlogs.' : 'Added .rules and .nxlogs as changes. Commit & push to share them.', 5000); }
          catch (err) { toast(err.message, 6000); }
        };
      });
      return;
    }
    openSheet(`<h2>AI rules</h2>${intro}
      <h3>Open decisions ${info.open.length ? `<small class="soft">${info.open.length}</small>` : ''}</h3>
      ${info.open.length ? info.open.map((u, i) => `<div class="rdec"><b>${esc(u.label)}</b><div class="rchips">${u.options.map((o) => `<button class="chipbtn" data-u="${i}" data-o="${esc(o)}">${esc(o)}</button>`).join('')}<button class="chipbtn" data-u="${i}" data-other>Other…</button></div></div>`).join('')
        : `<p class="hint">${info.hasSection ? 'Everything is decided. 🎉' : 'This .rules file has no UNKNOWNS section.'}</p>`}
      ${info.decided.length ? `<h3>Decided</h3><ul class="list rdone">${info.decided.map((d, i) => `<li><span class="grow"><b>${esc(d.label)}</b>: ${esc(d.value)} <small class="soft">${esc(d.on)}</small></span><button class="linkbtn" data-reopen="${i}">Change</button></li>`).join('')}</ul>` : ''}
      <h3>Log a decision</h3>
      <div class="rlog"><input id="rCat" list="rCats" placeholder="Topic, e.g. Database" maxlength="40"><datalist id="rCats">${[...info.open, ...info.decided].map((x) => `<option value="${esc(x.label)}">`).join('')}<option value="Architecture"><option value="Testing"><option value="Style"></datalist>
        <input id="rWhat" placeholder="What was decided" maxlength="160"><input id="rWhy" placeholder="Why (optional)" maxlength="200"><button class="btn" id="rAdd">Log it</button></div>
      <h3>Recent decisions</h3>${log.length ? `<ul class="list rlist">${log.map((e) => `<li><small class="soft">${esc(e.at.slice(0, 10))} · ${esc(e.cat)}</small><span>${esc(e.text)}</span></li>`).join('')}</ul>` : '<p class="hint">Nothing logged yet.</p>'}
      <div class="prow"><button class="btn" id="rOpen">Open .rules</button><button class="btn" id="rOpenLog">Open .nxlogs</button></div>`, (p) => {
      const settle = async (u, choice) => {
        try {
          await writeText('.rules', resolveUnknown(await fileText('.rules'), u.label, choice));
          await writeText('.nxlogs', appendLog(hasFile('.nxlogs') ? await fileText('.nxlogs') : '', logLine(u.label, `${choice} -> selected`, `(pocnote${by()})`)));
          toast(`${u.label}: ${choice}. Logged in .nxlogs.`); openRules();
        } catch (err) { toast(err.message, 6000); }
      };
      p.querySelectorAll('[data-u]').forEach((b) => b.onclick = async () => {
        const u = info.open[Number(b.dataset.u)];
        const choice = b.hasAttribute('data-other') ? await ask(u.label, '', 'Decide', 'Your choice') : b.dataset.o;
        if (choice) settle(u, choice); else openRules();
      });
      p.querySelectorAll('[data-reopen]').forEach((b) => b.onclick = async () => {
        const d = info.decided[Number(b.dataset.reopen)];
        try { await writeText('.rules', reopen(await fileText('.rules'), d.label, [d.value])); await writeText('.nxlogs', appendLog(await fileText('.nxlogs'), logLine(d.label, `${d.value} -> reopened`, `(pocnote${by()})`))); openRules(); } catch (err) { toast(err.message, 6000); }
      });
      p.querySelector('#rAdd').onclick = async () => {
        const cat = p.querySelector('#rCat').value.trim(); const what = p.querySelector('#rWhat').value.trim();
        if (!cat || !what) { toast('Write a topic and what was decided.'); return; }
        try { await writeText('.nxlogs', appendLog(hasFile('.nxlogs') ? await fileText('.nxlogs') : '', logLine(cat, what, p.querySelector('#rWhy').value.trim() + by()))); toast('Logged in .nxlogs.'); openRules(); } catch (err) { toast(err.message, 6000); }
      };
      p.querySelector('#rOpen').onclick = () => { closeSheet(); st.view = 'files'; st.open = '.rules'; paintRepo(); };
      p.querySelector('#rOpenLog').onclick = () => { closeSheet(); st.view = 'files'; st.open = '.nxlogs'; paintRepo(); };
    });
  }
  // The project's AI rules, for pocnote's own AI: .rules (nxHuman), AGENTS.md, CLAUDE.md or .cursorrules.
  async function rulesFor(link) {
    const names = ['.rules', 'AGENTS.md', 'CLAUDE.md', '.cursorrules'];
    try {
      const withLogs = async (n, text, readLogs) => (n === '.rules' ? { name: n, text: promptRules(text, await readLogs().catch(() => ''), 4000) } : { name: n, text });
      if (link.local) { const f = localFiles(link.local); const n = names.find((x) => f[x]); return n ? withLogs(n, f[n], async () => f['.nxlogs'] || '') : null; }
      if (link.aid) { for (const n of names) { try { const r = await machineGit(link.aid, 'read', { repo: link.name, path: n }); if (r.text) return withLogs(n, r.text, async () => (await machineGit(link.aid, 'read', { repo: link.name, path: '.nxlogs' })).text || ''); } catch { /* not there */ } } return null; }
      if (st && st.owner === link.owner && st.name === link.name && BROWSER.has(st.kind)) {
        for (const n of names) { if (hasFile(n)) return withLogs(n, await fileText(n), async () => (hasFile('.nxlogs') ? fileText('.nxlogs') : '')); }
      }
    } catch { /* no rules */ }
    return null;
  }

  // ---------- pull requests and merges (GitHub), tests and history (machines) ----------
  const gh = (path, opts) => hostOf('gh').call(path, opts);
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
    try { names = st.kind === 'm' ? (await machineGit(st.aid, 'branches', { repo: st.name })).branches : await H().branches(st); }
    catch (err) { toast(err.message, 6000); return; }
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
    try { const r = await gh(`/repos/${st.owner}/${st.name}/merges`, { method: 'POST', body: JSON.stringify({ base: st.branch, head, commit_message: `Merge ${head} into ${st.branch}` }) }); return r === null ? 'nothing' : 'merged'; }
    catch (err) { if (err.status === 409) throw new Error(`${head} and ${st.branch} change the same lines. Merge them on a machine (Repos > On your machines) or on GitHub.`); throw err; }
  }
  async function runTests() {
    if (st.kind !== 'm') { // Python tests in this browser: unittest finds test_*.py files
      const runner = 'import sys, unittest\nr = unittest.TextTestRunner(stream=sys.stdout, verbosity=2).run(unittest.defaultTestLoader.discover(".", pattern="test*.py"))\nprint()\nprint("All tests passed." if r.wasSuccessful() else f"{len(r.failures) + len(r.errors)} test(s) failed.")\nsys.exit(0 if r.wasSuccessful() else 1)\n';
      const box = $('gOut'); box.hidden = false; $('gOutF').hidden = true; $('gOutP').hidden = false; $('gOutI').innerHTML = ''; $('gOutT').textContent = 'Tests: running…'; const pre = $('gOutP'); pre.textContent = '';
      const files = { '__pocnote_tests__.py': runner };
      const want = [...new Set([...st.files.map((f) => f.path), ...changed()])].filter((p) => /\.(py|txt|csv|json)$/i.test(p) && !(st.changes[p] && st.changes[p].deleted)).slice(0, 150);
      await Promise.all(want.map(async (p) => { try { files[p] = await fileText(p); } catch { /* skip */ } }));
      let r; try { r = await runFile({ path: '__pocnote_tests__.py', text: runner, ext: 'py', args: [], files, machine: null, out: (o) => { pre.textContent += o.text || ''; pre.scrollTop = pre.scrollHeight; } }); } catch (err) { pre.textContent += err.message; r = { ok: false }; }
      $('gOutT').textContent = `Tests in this browser: ${r.ok ? 'passed' : 'failed'}`; box.dataset.ok = r.ok ? '1' : '0';
      return;
    }
    const box = $('gOut'); box.hidden = false; $('gOutF').hidden = true; $('gOutP').hidden = false; $('gOutI').innerHTML = ''; $('gOutT').textContent = `Tests on ${st.owner}: running…`; const pre = $('gOutP'); pre.textContent = '';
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

  // a notebook opened from a project or repo saves back into it
  async function saveFromNotebook(link, content) {
    if (link.aid) { await machineGit(link.aid, 'write', { repo: link.name, path: link.path, content }); if (st && st.kind === 'm' && st.aid === link.aid) st.text.delete(link.path); return; }
    if (link.local) { const f = localFiles(link.local); f[link.path] = content; saveLocal(link.local, f); return; }
    const kind = link.kind && BROWSER.has(link.kind) ? link.kind : 'gh';
    const key = `pnb.git.${kind === 'gh' ? '' : `${kind}:`}${link.owner}/${link.name}@${link.branch}`;
    const ch = store.get(key, {});
    let base = (ch[link.path] && ch[link.path].base) || null;
    if (!base) {
      if (st && st.kind === kind && st.owner === link.owner && st.name === link.name && st.branch === link.branch) base = (st.files.find((x) => x.path === link.path) || {}).sha || null;
      else if (kind === 'gh') { try { const f = await gh(`/repos/${link.owner}/${link.name}/contents/${encodeURIComponent(link.path).replace(/%2F/g, '/')}?ref=${encodeURIComponent(link.branch)}`); base = f.sha; } catch { base = null; } }
    }
    ch[link.path] = { ...(ch[link.path] || {}), content, base, deleted: false }; store.set(key, ch);
    if (st && st.kind === kind && st.owner === link.owner && st.name === link.name && st.branch === link.branch) st.changes = ch;
  }
  const linkRoute = (link) => (link.aid ? `mrepo/${link.aid}/${link.name}` : link.local ? `local/${link.local}` : routeOf(link.kind && BROWSER.has(link.kind) ? link.kind : 'gh', link.owner, link.name, link.branch));
  return { renderRepos, renderRepo, saveFromNotebook, rulesFor, linkRoute, newLocal, connected: () => !!prefs.ghToken, refreshMachines: () => { if ($('mRepos')) paintMachineRepos(); } };
}
