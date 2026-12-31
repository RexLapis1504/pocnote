// Git hosts that pocnote talks to straight from the browser, with the person's own token:
// GitHub, GitLab and Bitbucket. Each host gives the same small set of calls, so the repository
// view (git.js) works the same on all three. Tokens stay in this browser and go only to their host.
export const HOSTS = {
  gh: { name: 'GitHub', site: 'https://github.com', tokenUrl: 'https://github.com/settings/personal-access-tokens/new', ph: 'github_pat_…',
    how: 'Choose the repositories, then under <b>Repository permissions</b> set <b>Contents</b> to <b>Read and write</b> (and <b>Pull requests</b> for pull requests).' },
  gl: { name: 'GitLab', site: 'https://gitlab.com', tokenUrl: 'https://gitlab.com/-/user_settings/personal_access_tokens', ph: 'glpat-…',
    how: 'Add a token with the <b>api</b> scope (or <b>read_repository</b> and <b>write_repository</b>).' },
  bb: { name: 'Bitbucket', site: 'https://bitbucket.org', tokenUrl: 'https://id.atlassian.com/manage-profile/security/api-tokens', ph: 'API token',
    how: 'Make an API token with Bitbucket scopes for repositories (read and write). Type your Atlassian email too.' },
};

const b64dec = (b) => new TextDecoder().decode(Uint8Array.from(atob(String(b).replace(/\s/g, '')), (c) => c.charCodeAt(0)));
const binary = (t) => /[\x00-\x08\x0E-\x1F]/.test(t.slice(0, 8000));

export function makeHost(kind, { store, prefs }) {
  const base = {
    gh: (store.get('pnb.ghApi', '') || 'https://api.github.com'),
    gl: (store.get('pnb.glApi', '') || `${(prefs.glHost || 'https://gitlab.com').replace(/\/+$/, '')}/api/v4`),
    bb: (store.get('pnb.bbApi', '') || 'https://api.bitbucket.org/2.0'),
  }[kind].replace(/\/+$/, '');
  const name = HOSTS[kind].name;
  const auth = () => (kind === 'bb' && prefs.bbEmail ? `Basic ${btoa(`${prefs.bbEmail}:${prefs.bbToken}`)}` : `Bearer ${kind === 'gh' ? prefs.ghToken : kind === 'gl' ? prefs.glToken : prefs.bbToken}`);

  async function call(path, opts = {}, as = 'json') {
    let r;
    const headers = { Authorization: auth(), ...(kind === 'gh' ? { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' } : {}), ...(opts.body && typeof opts.body === 'string' ? { 'Content-Type': 'application/json' } : {}) };
    try { r = await fetch(path.startsWith('http') ? path : base + path, { ...opts, headers }); }
    catch { throw new Error(`Cannot reach ${name}. Check your connection.`); }
    if (r.status === 204) return null;
    if (r.ok && as === 'text') return r.text();
    if (r.ok && as === 'raw') return r;
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const m = j.message || (j.error && (j.error.message || j.error)) || '';
      const msg = r.status === 401 ? `${name} did not accept the token. Make a new one and connect again.`
        : r.status === 403 && /rate limit/i.test(m) ? `${name}’s request limit is reached. Wait a few minutes.`
          : r.status === 403 || (r.status === 404 && opts.method && opts.method !== 'GET') ? `The token is not allowed to do that. Give it read and write access to this repository's contents.`
            : r.status === 404 ? `Not found on ${name}. Check the name, or that the token can see this repository.`
              : r.status === 409 && kind === 'gh' ? 'This repository is empty. Add a first file on GitHub, then open it here.'
                : `${name} answered ${r.status}${m ? `: ${typeof m === 'string' ? m : JSON.stringify(m)}` : ''}.`;
      const e = new Error(msg); e.status = r.status; throw e;
    }
    return j;
  }
  const behind = () => { const e = new Error('not a fast forward'); e.status = 422; return e; };

  if (kind === 'gh') {
    return {
      kind, name, call,
      web: (s) => `https://github.com/${s.owner}/${s.name}/tree/${s.branch}`,
      async me() { const u = await call('/user'); return u.login; },
      async repos() {
        const l = await call('/user/repos?sort=pushed&per_page=60');
        return l.map((r) => ({ id: r.full_name, owner: r.owner.login, name: r.name, branch: r.default_branch, when: r.pushed_at, priv: r.private, desc: r.description, lang: r.language }));
      },
      async defaultBranch(s) { return (await call(`/repos/${s.owner}/${s.name}`)).default_branch; },
      async branch(s) {
        const b = await call(`/repos/${s.owner}/${s.name}/branches/${encodeURIComponent(s.branch)}`);
        const t = await call(`/repos/${s.owner}/${s.name}/git/trees/${b.commit.commit.tree.sha}?recursive=1`);
        return { head: b.commit.sha, treeSha: b.commit.commit.tree.sha, files: t.tree.filter((x) => x.type === 'blob').map((x) => ({ path: x.path, sha: x.sha, size: x.size })), truncated: t.truncated, when: b.commit.commit.committer.date, msg: b.commit.commit.message };
      },
      async text(s, f) {
        if (f.size > 1.5e6) throw new Error('This file is too large to edit here.');
        const b = await call(`/repos/${s.owner}/${s.name}/git/blobs/${f.sha}`);
        if (binary(atob(b.content.replace(/\s/g, '')))) throw new Error('This looks like a binary file, so it cannot be edited here.');
        return b64dec(b.content);
      },
      async branches(s) { return (await call(`/repos/${s.owner}/${s.name}/branches?per_page=100`)).map((b) => b.name); },
      async newBranch(s, name2) { await call(`/repos/${s.owner}/${s.name}/git/refs`, { method: 'POST', body: JSON.stringify({ ref: `refs/heads/${name2}`, sha: s.head }) }); },
      async count(s, from, to) { const c = await call(`/repos/${s.owner}/${s.name}/compare/${from}...${to}`).catch(() => null); return c ? c.ahead_by : null; },
      async commit(s, changes, msg) {
        const R = `/repos/${s.owner}/${s.name}`; const tree = [];
        for (const [p, c] of Object.entries(changes)) {
          if (c.deleted) { if (c.base) tree.push({ path: p, mode: '100644', type: 'blob', sha: null }); continue; }
          const blob = await call(`${R}/git/blobs`, { method: 'POST', body: JSON.stringify({ content: c.content, encoding: 'utf-8' }) });
          tree.push({ path: p, mode: '100644', type: 'blob', sha: blob.sha });
        }
        const t = await call(`${R}/git/trees`, { method: 'POST', body: JSON.stringify({ base_tree: s.treeSha, tree }) });
        const cm = await call(`${R}/git/commits`, { method: 'POST', body: JSON.stringify({ message: msg, tree: t.sha, parents: [s.head] }) });
        await call(`${R}/git/refs/heads/${encodeURIComponent(s.branch)}`, { method: 'PATCH', body: JSON.stringify({ sha: cm.sha }) });
      },
    };
  }

  if (kind === 'gl') {
    const P = (s) => `/projects/${encodeURIComponent(`${s.owner}/${s.name}`)}`;
    return {
      kind, name, call,
      web: (s) => `${(prefs.glHost || 'https://gitlab.com').replace(/\/+$/, '')}/${s.owner}/${s.name}/-/tree/${s.branch}`,
      async me() { const u = await call('/user'); return u.username; },
      async repos() {
        const l = await call('/projects?membership=true&order_by=last_activity_at&per_page=60&simple=true');
        return l.map((r) => { const parts = r.path_with_namespace.split('/'); return { id: r.path_with_namespace, owner: parts.slice(0, -1).join('/'), name: parts[parts.length - 1], branch: r.default_branch || 'main', when: r.last_activity_at, priv: r.visibility !== 'public', desc: r.description, lang: '' }; });
      },
      async defaultBranch(s) { return (await call(P(s))).default_branch || 'main'; },
      async branch(s) {
        const b = await call(`${P(s)}/repository/branches/${encodeURIComponent(s.branch)}`);
        const files = []; let page = 1;
        for (; page && page <= 50;) {
          const r = await call(`${P(s)}/repository/tree?ref=${b.commit.id}&recursive=true&per_page=100&page=${page}`, {}, 'raw');
          const l = await r.json(); files.push(...l.filter((x) => x.type === 'blob').map((x) => ({ path: x.path, sha: x.id })));
          page = Number(r.headers.get('X-Next-Page')) || 0;
        }
        return { head: b.commit.id, files, truncated: page > 50, when: b.commit.committed_date, msg: b.commit.message || b.commit.title };
      },
      async text(s, f) {
        const t = await call(`${P(s)}/repository/blobs/${f.sha}/raw`, {}, 'text');
        if (binary(t)) throw new Error('This looks like a binary file, so it cannot be edited here.');
        return t;
      },
      async branches(s) { return (await call(`${P(s)}/repository/branches?per_page=100`)).map((b) => b.name); },
      async newBranch(s, name2) { await call(`${P(s)}/repository/branches?branch=${encodeURIComponent(name2)}&ref=${s.head}`, { method: 'POST' }); },
      async count(s, from, to) { const c = await call(`${P(s)}/repository/compare?from=${from}&to=${to}`).catch(() => null); return c ? (c.commits || []).length : null; },
      async commit(s, changes, msg) {
        const now = await call(`${P(s)}/repository/branches/${encodeURIComponent(s.branch)}`);
        if (now.commit.id !== s.head) throw behind();
        const actions = [];
        for (const [p, c] of Object.entries(changes)) {
          if (c.deleted) { if (c.base) actions.push({ action: 'delete', file_path: p }); continue; }
          actions.push({ action: c.base ? 'update' : 'create', file_path: p, content: c.content });
        }
        await call(`${P(s)}/repository/commits`, { method: 'POST', body: JSON.stringify({ branch: s.branch, commit_message: msg, actions }) });
      },
    };
  }

  // Bitbucket Cloud
  const R = (s) => `/repositories/${s.owner}/${s.name}`;
  return {
    kind, name, call,
    web: (s) => `https://bitbucket.org/${s.owner}/${s.name}/src/${s.branch}/`,
    async me() { const u = await call('/user'); return u.username || u.nickname || u.display_name; },
    async repos() {
      const l = await call('/repositories?role=member&sort=-updated_on&pagelen=60');
      return (l.values || []).map((r) => { const [ws, slug] = r.full_name.split('/'); return { id: r.full_name, owner: ws, name: slug, branch: (r.mainbranch && r.mainbranch.name) || 'main', when: r.updated_on, priv: r.is_private, desc: r.description, lang: r.language }; });
    },
    async defaultBranch(s) { const r = await call(R(s)); return (r.mainbranch && r.mainbranch.name) || 'main'; },
    async branch(s) {
      const b = await call(`${R(s)}/refs/branches/${encodeURIComponent(s.branch)}`);
      const hash = b.target.hash; const files = []; let next = `${R(s)}/src/${hash}/?max_depth=30&pagelen=100`; let pages = 0;
      while (next && pages < 50) {
        const l = await call(next); pages++;
        for (const v of l.values || []) if (v.type === 'commit_file') files.push({ path: v.path, sha: `${hash}:${v.path}`, size: v.size });
        next = l.next || '';
      }
      return { head: hash, files, truncated: !!next, when: b.target.date, msg: b.target.message };
    },
    async text(s, f) {
      if (f.size > 1.5e6) throw new Error('This file is too large to edit here.');
      const t = await call(`${R(s)}/src/${f.sha.split(':')[0]}/${f.path.split('/').map(encodeURIComponent).join('/')}`, {}, 'text');
      if (binary(t)) throw new Error('This looks like a binary file, so it cannot be edited here.');
      return t;
    },
    async branches(s) { return ((await call(`${R(s)}/refs/branches?pagelen=100`)).values || []).map((b) => b.name); },
    async newBranch(s, name2) { await call(`${R(s)}/refs/branches`, { method: 'POST', body: JSON.stringify({ name: name2, target: { hash: s.head } }) }); },
    async count() { return null; },
    // Bitbucket names files by commit, so a pull asks which files changed between the two commits.
    async changed(s, from, to) {
      const out = new Set(); let next = `${R(s)}/diffstat/${to}..${from}?pagelen=100`; let n = 0;
      while (next && n++ < 20) { const l = await call(next); for (const v of l.values || []) { if (v.old) out.add(v.old.path); if (v.new) out.add(v.new.path); } next = l.next || ''; }
      return out;
    },
    async commit(s, changes, msg) {
      const now = await call(`${R(s)}/refs/branches/${encodeURIComponent(s.branch)}`);
      if (now.target.hash !== s.head) throw behind();
      const fd = new FormData(); fd.append('message', msg); fd.append('branch', s.branch); fd.append('parents', s.head);
      for (const [p, c] of Object.entries(changes)) {
        if (c.deleted) { if (c.base) fd.append('files', p); continue; }
        fd.append(p, new Blob([c.content], { type: 'text/plain' }), p.split('/').pop());
      }
      await call(`${R(s)}/src`, { method: 'POST', body: fd });
    },
  };
}
