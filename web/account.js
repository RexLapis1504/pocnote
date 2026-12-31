// pocnote member accounts. One unique @handle per person. Sign in with a passkey (face, fingerprint
// or device PIN), GitHub or Google, a code from a signed-in device, or a recovery key.
// The relay keeps your handle, name and colour, your Learn and challenge progress if you choose,
// and nothing else. Notebooks and code never leave your device for this.

const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const COLORS = ['#e8590c', '#2f9e44', '#1c7ed6', '#ae3ec9', '#f08c00', '#0c8599', '#e03131', '#5c7cfa'];
const SYNCED = ['learn', 'challenges'];

// WebAuthn options arrive as JSON; the browser wants ArrayBuffers.
function creationOptions(o) {
  if (window.PublicKeyCredential && PublicKeyCredential.parseCreationOptionsFromJSON) return PublicKeyCredential.parseCreationOptionsFromJSON(o);
  return { ...o, challenge: unb64u(o.challenge), user: { ...o.user, id: unb64u(o.user.id) }, excludeCredentials: (o.excludeCredentials || []).map((c) => ({ ...c, id: unb64u(c.id) })) };
}
function requestOptions(o) {
  if (window.PublicKeyCredential && PublicKeyCredential.parseRequestOptionsFromJSON) return PublicKeyCredential.parseRequestOptionsFromJSON(o);
  return { ...o, challenge: unb64u(o.challenge), allowCredentials: (o.allowCredentials || []).map((c) => ({ ...c, id: unb64u(c.id) })) };
}
function credJSON(c) {
  try { if (c.toJSON) return c.toJSON(); } catch { /* older browsers */ }
  const r = c.response; const out = { id: c.id, rawId: b64u(c.rawId), type: c.type, clientExtensionResults: c.getClientExtensionResults ? c.getClientExtensionResults() : {}, authenticatorAttachment: c.authenticatorAttachment || undefined, response: { clientDataJSON: b64u(r.clientDataJSON) } };
  if (r.attestationObject) { out.response.attestationObject = b64u(r.attestationObject); out.response.transports = r.getTransports ? r.getTransports() : []; }
  if (r.authenticatorData) { out.response.authenticatorData = b64u(r.authenticatorData); out.response.signature = b64u(r.signature); if (r.userHandle) out.response.userHandle = b64u(r.userHandle); }
  return out;
}

// Merge Learn progress from two devices: keep everything either one finished.
export function mergeLearn(a = {}, b = {}) {
  const uniq = (x, y) => [...new Set([...(x || []), ...(y || [])])];
  const tries = { ...(b.tries || {}) }; for (const [k, v] of Object.entries(a.tries || {})) tries[k] = Math.max(v, tries[k] || 0);
  return { ...b, ...a, done: { ...(b.done || {}), ...(a.done || {}) }, xp: Math.max(a.xp || 0, b.xp || 0), days: uniq(a.days, b.days).sort(), badges: uniq(a.badges, b.badges),
    firstTry: Math.max(a.firstTry || 0, b.firstTry || 0), tries, code: { ...(b.code || {}), ...(a.code || {}) } };
}
// Merge challenge progress: a problem stays solved; keep the best run and every submission (up to 30 a problem).
export function mergeChallenges(a = {}, b = {}) {
  const out = { solved: { ...(b.solved || {}), ...(a.solved || {}) }, code: { ...(b.code || {}), ...(a.code || {}) }, subs: {}, daily: { ...(b.daily || {}), ...(a.daily || {}) } };
  for (const id of new Set([...Object.keys(a.subs || {}), ...Object.keys(b.subs || {})])) {
    const seen = new Set(); out.subs[id] = [...((a.subs || {})[id] || []), ...((b.subs || {})[id] || [])].filter((s) => (seen.has(s.at) ? false : seen.add(s.at))).sort((x, y) => y.at - x.at).slice(0, 30);
  }
  return out;
}

export function makeAccount(ui) {
  const { RELAY, store, toast, esc, openSheet, closeSheet, confirmDlg, onChange } = ui;
  let acct = store.get('pnb.acct', null); // { token, user }
  let providers = null;
  const shell = window.pnbShell || {};
  const inShell = !!(shell.rn || shell.tauri);
  const passkeysOk = () => !inShell && !!window.PublicKeyCredential && window.isSecureContext;
  const set = (a) => { acct = a; store.set('pnb.acct', a); paintButton(); onChange && onChange(a && a.user); };

  async function api(path, opts = {}) {
    const headers = { ...(opts.body != null ? { 'Content-Type': 'application/json' } : {}), ...(acct && acct.token ? { Authorization: `Bearer ${acct.token}` } : {}) };
    let r; try { r = await fetch(`${RELAY}${path}`, { method: opts.method || (opts.body != null ? 'POST' : 'GET'), headers, body: opts.body != null ? JSON.stringify(opts.body) : undefined }); }
    catch { throw new Error('Cannot reach the pocnote relay. Check your connection.'); }
    const j = await r.json().catch(() => ({}));
    if (r.status === 401 && acct && path.startsWith('/me')) { set(null); throw new Error('You were signed out. Sign in again.'); }
    if (!r.ok) throw new Error(j.error || `Sign-in service error ${r.status}.`);
    return j;
  }
  const getProviders = async () => { if (!providers) providers = await api('/auth/providers').catch(() => ({ passkey: true, github: false, google: false })); return providers; };

  // ---------- signing in ----------
  async function signedIn(res, note) {
    set({ token: res.token, user: res.user });
    await syncAll().catch(() => {});
    if (res.recovery) showRecovery(res.recovery, true); else { closeSheet(); toast(note || `Signed in as @${res.user.handle}.`); }
  }
  async function createWithPasskey(handle, name) {
    const s = await api('/auth/passkey/register/start', { body: { handle, name } });
    let cred; try { cred = await navigator.credentials.create({ publicKey: creationOptions(s.options) }); }
    catch (e) { throw new Error(e && e.name === 'NotAllowedError' ? 'The passkey was cancelled.' : `Your device could not make a passkey: ${e.message || e}`); }
    await signedIn(await api('/auth/passkey/register/finish', { body: { tmp: s.tmp, response: credJSON(cred) } }));
  }
  async function signInWithPasskey() {
    const s = await api('/auth/passkey/login/start', { body: {} });
    let cred; try { cred = await navigator.credentials.get({ publicKey: requestOptions(s.options) }); }
    catch (e) { throw new Error(e && e.name === 'NotAllowedError' ? 'The passkey was cancelled.' : `Your device could not use a passkey: ${e.message || e}`); }
    await signedIn(await api('/auth/passkey/login/finish', { body: { tmp: s.tmp, response: credJSON(cred) } }));
  }
  async function addPasskey() {
    const s = await api('/auth/passkey/add/start', { body: {} });
    let cred; try { cred = await navigator.credentials.create({ publicKey: creationOptions(s.options) }); }
    catch (e) { throw new Error(e && e.name === 'NotAllowedError' ? 'The passkey was cancelled.' : e.name === 'InvalidStateError' ? 'This device already has a passkey for your account.' : `${e.message || e}`); }
    const r = await api('/auth/passkey/register/finish', { body: { tmp: s.tmp, response: credJSON(cred) } }); set({ token: acct.token, user: r.user });
  }
  async function oauth(p, link) {
    let q = `origin=${encodeURIComponent(location.origin)}&path=${encodeURIComponent(location.pathname)}`;
    if (link) q += `&link=${encodeURIComponent((await api('/auth/wsticket', { body: {} })).ticket)}`;
    location.href = `${RELAY}/auth/${p}/start?${q}`;
  }
  // Called with the address hash when the app opens: finish a GitHub or Google sign-in.
  function handleHash(hash) {
    const m = /^#signin=([A-Za-z0-9_-]+)$/.exec(hash || ''); if (!m) return false;
    history.replaceState(null, '', location.pathname);
    if (m[1] === 'cancelled') toast('Sign-in cancelled.');
    else if (m[1] === 'taken') toast('That account is already linked to another pocnote member.', 5000);
    else api('/auth/ticket', { body: { ticket: m[1] } }).then((r) => signedIn(r)).catch((e) => toast(e.message, 5000));
    return true;
  }

  // ---------- progress sync ----------
  const MERGE = { learn: mergeLearn, challenges: mergeChallenges };
  const KEY = { learn: 'pnb.learn', challenges: 'pnb.chal' };
  let pushTimer = {};
  async function syncAll() {
    if (!acct) return;
    for (const name of SYNCED) {
      const remote = await api(`/me/data/${name}`);
      const local = store.get(KEY[name], {});
      const merged = remote.data ? MERGE[name](local, remote.data) : local;
      store.set(KEY[name], merged);
      if (JSON.stringify(merged) !== JSON.stringify(remote.data)) await api(`/me/data/${name}`, { method: 'PUT', body: merged });
    }
  }
  // Modules call this after they save; uploads are batched.
  function changed(name) {
    if (!acct || !KEY[name]) return;
    clearTimeout(pushTimer[name]);
    pushTimer[name] = setTimeout(() => api(`/me/data/${name}`, { method: 'PUT', body: store.get(KEY[name], {}) }).catch(() => {}), 1500);
  }
  const pushStats = (s) => { if (acct && acct.user.board) api('/me/stats', { method: 'PUT', body: s }).catch(() => {}); };
  const leaderboard = () => api('/leaderboard');
  const wsTicket = async () => (acct ? (await api('/auth/wsticket', { body: {} }).catch(() => ({}))).ticket : null);

  // ---------- UI ----------
  const avatar = (u, size = 30) => (u ? `<span class="avatar" style="--av:${esc(u.color)};width:${size}px;height:${size}px;font-size:${Math.round(size * 0.46)}px">${esc((u.name || u.handle)[0].toUpperCase())}</span>`
    : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c1.2-3.6 4.2-5.5 7.5-5.5s6.3 1.9 7.5 5.5"/></svg>`);
  function paintButton() {
    const b = document.getElementById('acctBtn'); if (!b) return;
    b.innerHTML = avatar(acct && acct.user, 26);
    b.setAttribute('aria-label', acct ? `Account: @${acct.user.handle}` : 'Sign in'); b.title = acct ? `@${acct.user.handle}` : 'Sign in';
  }
  const busy = async (btn, fn, err) => { const t = btn.textContent; btn.disabled = true; btn.textContent = 'Working…'; try { await fn(); } catch (e) { (err || toast)(e.message, 5000); } finally { if (btn.isConnected) { btn.disabled = false; btn.textContent = t; } } };

  async function open() {
    if (acct) { await api('/me').then((r) => set({ token: acct.token, user: r.user })).catch(() => {}); if (acct) return openProfile(); }
    const pv = await getProviders();
    const pk = passkeysOk();
    openSheet(`<h2>Your pocnote account</h2>
      <p class="hint">One name everywhere. It shows in live sessions and on the challenge leaderboard, and keeps your Learn and challenge progress on all your devices. Your notebooks stay on your device.</p>
      ${pk ? `<button class="btn primary wide" id="aIn">Sign in with a passkey</button>` : `<p class="hint acctnote">${inShell ? 'Passkeys work in the browser. To sign in here, open pocnote in your browser, go to Account, choose <b>Sign in another device</b>, then type the code below.' : 'This browser cannot use passkeys. Use another way below.'}</p>`}
      ${pv.github ? `<button class="btn wide oauth" id="aGh"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-3.2 19.5c.5.1.7-.2.7-.5v-1.7c-2.8.6-3.4-1.3-3.4-1.3-.5-1.2-1.1-1.5-1.1-1.5-.9-.6.1-.6.1-.6 1 .1 1.6 1 1.6 1 .9 1.6 2.4 1.1 2.9.8.1-.7.4-1.1.7-1.3-2.2-.3-4.6-1.1-4.6-5 0-1.1.4-2 1-2.7-.1-.3-.4-1.3.1-2.7 0 0 .8-.3 2.8 1a9.6 9.6 0 0 1 5 0c1.9-1.3 2.8-1 2.8-1 .5 1.4.2 2.4.1 2.7.6.7 1 1.6 1 2.7 0 3.9-2.3 4.7-4.6 5 .4.3.7.9.7 1.9v2.8c0 .3.2.6.7.5A10 10 0 0 0 12 2z"/></svg>Continue with GitHub</button>` : ''}
      ${pv.google ? `<button class="btn wide oauth" id="aGo"><svg viewBox="0 0 24 24"><path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3z"/><path fill="#34A853" d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22z"/><path fill="#FBBC05" d="M6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3.1a10 10 0 0 0 0 9.2z"/><path fill="#EA4335" d="M12 5.9c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.4L6.4 10c.8-2.3 3-4.1 5.6-4.1z"/></svg>Continue with Google</button>` : ''}
      ${pk ? `<h3>New here? Pick your name</h3>
      <label class="field"><span>Handle (unique, you can change it later)</span><div class="handlebox"><b>@</b><input id="aHandle" autocomplete="username webauthn" autocapitalize="none" spellcheck="false" maxlength="20" placeholder="ada_codes"></div></label>
      <p class="hint" id="aHandleHint">3 to 20 letters, digits or _, starting with a letter.</p>
      <label class="field"><span>Display name</span><input id="aName" maxlength="40" placeholder="Ada"></label>
      <button class="btn primary wide" id="aCreate" disabled>Create account with a passkey</button>` : ''}
      <details class="acctmore" ${pk ? '' : 'open'}><summary>Other ways in</summary>
        <label class="field"><span>Code from a signed-in device</span><input id="aCode" maxlength="9" autocapitalize="characters" spellcheck="false" placeholder="8 letters"></label>
        <button class="btn wide" id="aCodeGo">Sign in with code</button>
        <label class="field"><span>Handle</span><input id="aRHandle" autocapitalize="none" spellcheck="false" placeholder="@ada_codes"></label>
        <label class="field"><span>Recovery key</span><input id="aRKey" autocapitalize="characters" spellcheck="false" placeholder="XXXXX-XXXXX-XXXXX-XXXXX"></label>
        <button class="btn wide" id="aRGo">Sign in with recovery key</button>
      </details>
      <p class="err" id="aErr" hidden></p>`, (p) => {
      const q = (s) => p.querySelector(s);
      const err = (m) => { const e = q('#aErr'); e.textContent = m; e.hidden = false; };
      q('#aIn')?.addEventListener('click', (e) => busy(e.currentTarget, signInWithPasskey, err));
      q('#aGh')?.addEventListener('click', () => oauth('github'));
      q('#aGo')?.addEventListener('click', () => oauth('google'));
      const h = q('#aHandle');
      if (h) {
        let t; let ok = false;
        const check = async () => {
          const v = h.value.trim().toLowerCase().replace(/^@/, ''); const hint = q('#aHandleHint');
          if (!v) { hint.textContent = '3 to 20 letters, digits or _, starting with a letter.'; hint.className = 'hint'; ok = false; }
          else { const r = await api('/auth/handle', { body: { handle: v } }).catch((e) => ({ ok: false, why: e.message })); if (h.value.trim().toLowerCase().replace(/^@/, '') !== v) return; ok = r.ok; hint.textContent = r.ok ? `@${v} is free.` : r.why; hint.className = `hint ${r.ok ? 'good' : 'bad'}`; }
          q('#aCreate').disabled = !ok;
        };
        h.addEventListener('input', () => { q('#aCreate').disabled = true; clearTimeout(t); t = setTimeout(check, 300); });
        q('#aCreate').addEventListener('click', (e) => busy(e.currentTarget, () => createWithPasskey(h.value.trim().toLowerCase().replace(/^@/, ''), q('#aName').value.trim()), err));
      }
      q('#aCodeGo').addEventListener('click', (e) => busy(e.currentTarget, async () => signedIn(await api('/auth/device/claim', { body: { code: q('#aCode').value } })), err));
      q('#aRGo').addEventListener('click', (e) => busy(e.currentTarget, async () => signedIn(await api('/auth/recovery', { body: { handle: q('#aRHandle').value, key: q('#aRKey').value } })), err));
    });
  }

  function showRecovery(key, fresh) {
    openSheet(`<h2>${fresh ? 'Welcome to pocnote' : 'Your new recovery key'}</h2>
      <p>Save this recovery key somewhere safe, like a password manager. It is the only way back into <b>@${esc(acct.user.handle)}</b> if you lose your passkey. It is shown only once.</p>
      <div class="reckey" id="rKey">${esc(key)}</div>
      <div class="prow"><button class="btn" id="rCopy">Copy</button><button class="btn primary" id="rDone">I saved it</button></div>`, (p) => {
      p.querySelector('#rCopy').onclick = () => navigator.clipboard.writeText(key).then(() => toast('Recovery key copied.'), () => toast('Select the key and copy it.'));
      p.querySelector('#rDone').onclick = () => { closeSheet(); toast(`Signed in as @${acct.user.handle}.`); };
    });
  }

  async function openProfile() {
    const u = acct.user; const pv = await getProviders();
    openSheet(`<div class="acctHead">${avatar(u, 56)}<div><h2>${esc(u.name)}</h2><p class="hint">@${esc(u.handle)} · ${u.passkeys} passkey${u.passkeys === 1 ? '' : 's'}${u.github ? ' · GitHub' : ''}${u.google ? ' · Google' : ''}</p></div></div>
      <label class="field"><span>Display name</span><input id="pName" maxlength="40" value="${esc(u.name)}"></label>
      <label class="field"><span>Handle</span><div class="handlebox"><b>@</b><input id="pHandle" maxlength="20" autocapitalize="none" spellcheck="false" value="${esc(u.handle)}"></div></label>
      <div class="swatches" role="radiogroup" aria-label="Colour">${COLORS.map((c) => `<button role="radio" aria-checked="${c === u.color}" data-c="${c}" style="--av:${c}" aria-label="Colour ${c}"></button>`).join('')}</div>
      <button class="btn primary wide" id="pSave">Save</button>
      <button class="switchrow" id="pBoard" role="switch" aria-checked="${!!u.board}"><span><b>Show me on the challenge leaderboard</b><br><small>Others see your handle, name and how many problems you solved.</small></span><i></i></button>
      <h3>Devices</h3>
      <button class="btn wide" id="pDev">Sign in another device</button>
      <div class="reckey" id="pDevCode" hidden></div>
      ${passkeysOk() ? '<button class="btn wide" id="pKey">Add a passkey on this device</button>' : ''}
      ${pv.github && !u.github ? '<button class="btn wide" id="pGh">Link GitHub</button>' : ''}${pv.google && !u.google ? '<button class="btn wide" id="pGo">Link Google</button>' : ''}
      <button class="btn wide" id="pRec">Make a new recovery key</button>
      <button class="btn wide danger" id="pOut">Sign out on this device</button>`, (p) => {
      const q = (s) => p.querySelector(s); let color = u.color;
      p.querySelectorAll('.swatches button').forEach((b) => b.onclick = () => { color = b.dataset.c; p.querySelectorAll('.swatches button').forEach((x) => x.setAttribute('aria-checked', x === b)); });
      q('#pSave').onclick = (e) => busy(e.currentTarget, async () => { const r = await api('/me', { method: 'PATCH', body: { name: q('#pName').value, handle: q('#pHandle').value.trim().toLowerCase().replace(/^@/, ''), color } }); set({ token: acct.token, user: r.user }); toast('Saved.'); openProfile(); });
      q('#pBoard').onclick = async () => { const b = q('#pBoard'); b.disabled = true; try { const r = await api('/me', { method: 'PATCH', body: { board: !acct.user.board } }); set({ token: acct.token, user: r.user }); ui.statsNow && ui.statsNow(); b.setAttribute('aria-checked', !!r.user.board); } catch (e) { toast(e.message); } b.disabled = false; };
      q('#pDev').onclick = (e) => busy(e.currentTarget, async () => { const r = await api('/auth/device/start', { body: {} }); const d = q('#pDevCode'); d.hidden = false; d.innerHTML = `${esc(r.code.slice(0, 4))}-${esc(r.code.slice(4))}<small>On the other device, open Account › Other ways in, and type this code. It works once, for ${r.minutes} minutes.</small>`; });
      q('#pKey')?.addEventListener('click', (e) => busy(e.currentTarget, async () => { await addPasskey(); toast('Passkey added.'); openProfile(); }));
      q('#pGh')?.addEventListener('click', () => oauth('github', true));
      q('#pGo')?.addEventListener('click', () => oauth('google', true));
      q('#pRec').onclick = async () => { if (await confirmDlg('Make a new recovery key?', 'Your old recovery key stops working.', 'Make new key')) { try { showRecovery((await api('/auth/recovery/new', { body: {} })).recovery, false); } catch (e) { toast(e.message); } } };
      q('#pOut').onclick = async () => { await api('/auth/logout', { body: {} }).catch(() => {}); set(null); closeSheet(); toast('Signed out. Your progress stays on this device.'); };
    });
  }

  paintButton();
  return { user: () => acct && acct.user, signedIn: () => !!acct, open, handleHash, api, changed, pushStats, leaderboard, wsTicket, avatar, syncAll, paintButton };
}
