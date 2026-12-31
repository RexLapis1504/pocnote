// pocnote accounts: one unique @handle per member.
// Sign in with a passkey (face, fingerprint or device PIN), a recovery key, a code from a device that
// is already signed in, or GitHub / Google when their keys are set (GITHUB_CLIENT_ID/SECRET,
// GOOGLE_CLIENT_ID/SECRET). Everything lives in one Durable Object. Session tokens and recovery keys
// are kept only as SHA-256 hashes. Members can keep Learn and challenge progress here and, if they
// choose, appear on the challenge leaderboard.
import { generateRegistrationOptions, verifyRegistrationResponse, generateAuthenticationOptions, verifyAuthenticationResponse } from '@simplewebauthn/server';

const HANDLE_RE = /^[a-z][a-z0-9_]{2,19}$/;
const RESERVED = new Set(['admin', 'administrator', 'pocnote', 'root', 'support', 'help', 'system', 'anthropic', 'claude', 'null', 'undefined', 'api', 'www', 'mod', 'staff', 'team', 'guest']);
const COLORS = ['#e8590c', '#2f9e44', '#1c7ed6', '#ae3ec9', '#f08c00', '#0c8599', '#e03131', '#5c7cfa'];
const DAY = 86400000;
const SESSION_DAYS = 90;
const DATA_NAMES = new Set(['learn', 'challenges', 'prefs']);
const MAX_DATA = 200 * 1024;

const b64u = (u8) => btoa(String.fromCharCode(...u8)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const rand = (n) => b64u(crypto.getRandomValues(new Uint8Array(n)));
const code = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((x) => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[x % 31]).join('');
const sha = async (s) => b64u(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))));
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json' } });
const bad = (msg, status = 400) => json({ error: msg }, status);
const rpOf = (origin) => { const h = new URL(origin).hostname; return h.endsWith('.pocnote.pages.dev') ? 'pocnote.pages.dev' : h; };
const pub = (u) => u && ({ id: u.id, handle: u.handle, name: u.name, color: u.color, created: u.created, github: !!u.github, google: !!u.google, passkeys: (u.creds || []).length, board: !!u.board });

export class Accounts {
  constructor(state, env) { this.s = state.storage; this.env = env; }

  async fetch(request) {
    const url = new URL(request.url); const p = url.pathname; const m = request.method;
    const origin = request.headers.get('X-App-Origin') || '';
    try {
      if (p === '/internal/whoami') return json({ user: pub(await this.auth(request)) });
      if (p === '/auth/providers') return json({ passkey: true, github: !!(this.env.GITHUB_CLIENT_ID && this.env.GITHUB_CLIENT_SECRET), google: !!(this.env.GOOGLE_CLIENT_ID && this.env.GOOGLE_CLIENT_SECRET) });
      if (p === '/auth/handle' && m === 'POST') { const { handle } = await request.json(); return json(await this.handleFree(handle)); }
      if (p === '/auth/passkey/register/start' && m === 'POST') return this.regStart(origin, await request.json(), null);
      if (p === '/auth/passkey/register/finish' && m === 'POST') return this.regFinish(origin, await request.json());
      if (p === '/auth/passkey/add/start' && m === 'POST') { const u = await this.must(request); return this.regStart(origin, { handle: u.handle, name: u.name }, u); }
      if (p === '/auth/passkey/login/start' && m === 'POST') return this.loginStart(origin);
      if (p === '/auth/passkey/login/finish' && m === 'POST') return this.loginFinish(origin, await request.json());
      if (p === '/auth/recovery' && m === 'POST') return this.recovery(await request.json());
      if (p === '/auth/recovery/new' && m === 'POST') { const u = await this.must(request); const key = await this.newRecovery(u); return json({ recovery: key }); }
      if (p === '/auth/device/start' && m === 'POST') { const u = await this.must(request); const c = code(8); await this.s.put(`dev:${c}`, { uid: u.id, exp: Date.now() + 10 * 60000 }); return json({ code: c, minutes: 10 }); }
      if (p === '/auth/device/claim' && m === 'POST') return this.deviceClaim(await request.json());
      if (p === '/auth/ticket' && m === 'POST') return this.ticket(await request.json());
      if (p === '/auth/wsticket' && m === 'POST') { const u = await this.must(request); const t = rand(18); await this.s.put(`wst:${t}`, { uid: u.id, exp: Date.now() + 60000 }); return json({ ticket: t }); }
      if (p === '/internal/wsticket') { const k = `wst:${url.searchParams.get('t') || ''}`; const t = await this.s.get(k); await this.s.delete(k); const u = t && t.exp > Date.now() && (await this.s.get(`user:${t.uid}`)); return json({ user: u ? { handle: u.handle, name: u.name, color: u.color } : null }); }
      if (p === '/auth/logout' && m === 'POST') { const t = this.token(request); if (t) await this.s.delete(`sess:${await sha(t)}`); return json({ ok: true }); }
      if ((p === '/auth/github/start' || p === '/auth/google/start') && m === 'GET') return this.oauthStart(p.split('/')[2], url);
      if ((p === '/auth/github/callback' || p === '/auth/google/callback') && m === 'GET') return this.oauthBack(p.split('/')[2], url);
      if (p === '/me' && m === 'GET') return json({ user: pub(await this.must(request)) });
      if (p === '/me' && m === 'PATCH') return this.patchMe(await this.must(request), await request.json());
      if (p.startsWith('/me/data/')) return this.data(await this.must(request), p.slice(9), request);
      if (p === '/me/stats' && m === 'PUT') return this.stats(await this.must(request), await request.json());
      if (p === '/leaderboard' && m === 'GET') return this.leaderboard();
      return bad('Not found.', 404);
    } catch (err) {
      if (err instanceof Response) return err;
      return bad(err.message || 'Something went wrong.', 500);
    }
  }

  // ---------- sessions ----------
  token(request) { const a = request.headers.get('Authorization') || ''; return a.startsWith('Bearer ') ? a.slice(7).trim() : ''; }
  async auth(request) {
    const t = this.token(request); if (!t) return null;
    const s = await this.s.get(`sess:${await sha(t)}`); if (!s || s.exp < Date.now()) return null;
    return (await this.s.get(`user:${s.uid}`)) || null;
  }
  async must(request) { const u = await this.auth(request); if (!u) throw bad('Sign in first.', 401); return u; }
  async session(u) {
    const t = rand(32); await this.s.put(`sess:${await sha(t)}`, { uid: u.id, exp: Date.now() + SESSION_DAYS * DAY });
    return { token: t, user: pub(u) };
  }
  async newRecovery(u) {
    const key = `${code(5)}-${code(5)}-${code(5)}-${code(5)}`;
    u.recovery = await sha(key.replace(/-/g, '')); await this.s.put(`user:${u.id}`, u); return key;
  }

  // ---------- handles and users ----------
  async handleFree(h) {
    h = String(h || '').trim().toLowerCase();
    if (!HANDLE_RE.test(h)) return { ok: false, why: 'Use 3 to 20 letters, digits or _, starting with a letter.' };
    if (RESERVED.has(h)) return { ok: false, why: 'That name is reserved.' };
    if (await this.s.get(`handle:${h}`)) return { ok: false, why: 'That name is taken.' };
    return { ok: true, handle: h };
  }
  async create(handle, name, extra = {}, id = rand(9)) {
    const u = { id, handle, name: String(name || handle).trim().slice(0, 40) || handle, color: COLORS[Math.floor(Math.random() * COLORS.length)], created: Date.now(), creds: [], board: false, ...extra };
    await this.s.put(`user:${id}`, u); await this.s.put(`handle:${handle}`, id);
    return u;
  }
  async freeHandleLike(base) {
    let h = String(base || 'member').toLowerCase().replace(/[^a-z0-9_]/g, '').replace(/^[^a-z]+/, '').slice(0, 16);
    if (h.length < 3) h = `member${h}`;
    for (let i = 0; i < 50; i++) { const c = i ? `${h.slice(0, 16)}${i + 1}` : h; if ((await this.handleFree(c)).ok) return c; }
    return `member${code(6).toLowerCase()}`;
  }
  async patchMe(u, b) {
    if (b.name != null) u.name = String(b.name).trim().slice(0, 40) || u.name;
    if (b.color && COLORS.includes(b.color)) u.color = b.color;
    if (b.board != null) { u.board = !!b.board; if (!u.board) await this.s.delete(`lb:${u.id}`); }
    if (b.handle && b.handle !== u.handle) {
      const f = await this.handleFree(b.handle); if (!f.ok) return bad(f.why);
      await this.s.delete(`handle:${u.handle}`); u.handle = f.handle; await this.s.put(`handle:${u.handle}`, u.id);
    }
    await this.s.put(`user:${u.id}`, u); return json({ user: pub(u) });
  }

  // ---------- passkeys ----------
  async regStart(origin, b, existing) {
    if (!origin) return bad('Unknown site.');
    let handle = existing ? existing.handle : null;
    if (!existing) { const f = await this.handleFree(b.handle); if (!f.ok) return bad(f.why); handle = f.handle; }
    const uid = existing ? existing.id : rand(9);
    const opts = await generateRegistrationOptions({ rpName: 'pocnote', rpID: rpOf(origin), userName: handle, userDisplayName: String(b.name || handle).slice(0, 40), userID: new TextEncoder().encode(uid),
      attestationType: 'none', authenticatorSelection: { residentKey: 'required', userVerification: 'preferred' }, excludeCredentials: existing ? existing.creds.map((id) => ({ id })) : [] });
    const tmp = rand(12);
    await this.s.put(`chal:${tmp}`, { challenge: opts.challenge, handle, name: b.name, uid, add: !!existing, exp: Date.now() + 5 * 60000 });
    return json({ tmp, options: opts });
  }
  async regFinish(origin, b) {
    const c = await this.s.get(`chal:${b.tmp}`); await this.s.delete(`chal:${b.tmp}`);
    if (!c || c.exp < Date.now()) return bad('That took too long. Try again.');
    const v = await verifyRegistrationResponse({ response: b.response, expectedChallenge: c.challenge, expectedOrigin: origin, expectedRPID: rpOf(origin), requireUserVerification: false });
    if (!v.verified) return bad('The passkey could not be checked.');
    const cred = v.registrationInfo.credential;
    let u;
    if (c.add) { u = await this.s.get(`user:${c.uid}`); if (!u) return bad('Account not found.', 404); }
    else {
      const f = await this.handleFree(c.handle); if (!f.ok) return bad(f.why);
      u = await this.create(c.handle, c.name, {}, c.uid);
    }
    u.creds = [...new Set([...(u.creds || []), cred.id])];
    await this.s.put(`cred:${cred.id}`, { uid: u.id, publicKey: b64u(cred.publicKey), counter: cred.counter, transports: cred.transports || [] });
    const recovery = c.add ? null : await this.newRecovery(u);
    await this.s.put(`user:${u.id}`, u);
    return json({ ...(await this.session(u)), recovery });
  }
  async loginStart(origin) {
    if (!origin) return bad('Unknown site.');
    const opts = await generateAuthenticationOptions({ rpID: rpOf(origin), userVerification: 'preferred', allowCredentials: [] });
    const tmp = rand(12); await this.s.put(`chal:${tmp}`, { challenge: opts.challenge, exp: Date.now() + 5 * 60000 });
    return json({ tmp, options: opts });
  }
  async loginFinish(origin, b) {
    const c = await this.s.get(`chal:${b.tmp}`); await this.s.delete(`chal:${b.tmp}`);
    if (!c || c.exp < Date.now()) return bad('That took too long. Try again.');
    const cr = await this.s.get(`cred:${b.response && b.response.id}`);
    if (!cr) return bad('This passkey is not known here. Create an account, or sign in another way.', 404);
    const v = await verifyAuthenticationResponse({ response: b.response, expectedChallenge: c.challenge, expectedOrigin: origin, expectedRPID: rpOf(origin), requireUserVerification: false,
      credential: { id: b.response.id, publicKey: unb64u(cr.publicKey), counter: cr.counter, transports: cr.transports } });
    if (!v.verified) return bad('The passkey could not be checked.');
    cr.counter = v.authenticationInfo.newCounter; await this.s.put(`cred:${b.response.id}`, cr);
    const u = await this.s.get(`user:${cr.uid}`); if (!u) return bad('Account not found.', 404);
    return json(await this.session(u));
  }

  // ---------- other ways in ----------
  async recovery(b) {
    const id = await this.s.get(`handle:${String(b.handle || '').trim().toLowerCase().replace(/^@/, '')}`);
    const u = id && (await this.s.get(`user:${id}`));
    if (!u || !u.recovery || u.recovery !== (await sha(String(b.key || '').toUpperCase().replace(/[^A-Z0-9]/g, '')))) return bad('That handle and recovery key do not match.', 401);
    return json(await this.session(u));
  }
  async deviceClaim(b) {
    const k = `dev:${String(b.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '')}`;
    const d = await this.s.get(k); await this.s.delete(k);
    if (!d || d.exp < Date.now()) return bad('That code is wrong or has expired. Make a new one on your signed-in device.', 401);
    const u = await this.s.get(`user:${d.uid}`); if (!u) return bad('Account not found.', 404);
    return json(await this.session(u));
  }
  async ticket(b) {
    const k = `tick:${String(b.ticket || '')}`; const t = await this.s.get(k); await this.s.delete(k);
    if (!t || t.exp < Date.now()) return bad('That sign-in link has expired. Try again.', 401);
    const u = await this.s.get(`user:${t.uid}`); if (!u) return bad('Account not found.', 404);
    return json(await this.session(u));
  }

  // ---------- GitHub and Google ----------
  cfg(p) {
    const e = this.env;
    // The *_URL overrides exist only so tests can stand in for GitHub and Google.
    return p === 'github' ? { id: e.GITHUB_CLIENT_ID, secret: e.GITHUB_CLIENT_SECRET, scope: 'read:user', auth: e.GITHUB_AUTH_URL || 'https://github.com/login/oauth/authorize', token: e.GITHUB_TOKEN_URL || 'https://github.com/login/oauth/access_token', user: e.GITHUB_USER_URL || 'https://api.github.com/user' }
      : { id: e.GOOGLE_CLIENT_ID, secret: e.GOOGLE_CLIENT_SECRET, scope: 'openid profile email', auth: e.GOOGLE_AUTH_URL || 'https://accounts.google.com/o/oauth2/v2/auth', token: e.GOOGLE_TOKEN_URL || 'https://oauth2.googleapis.com/token' };
  }
  async oauthStart(p, url) {
    const c = this.cfg(p); if (!c.id || !c.secret) return bad(`Sign in with ${p === 'github' ? 'GitHub' : 'Google'} is not set up yet.`, 501);
    const back = url.searchParams.get('origin') || '';
    const link = url.searchParams.get('link'); let uid = null;
    if (link) { const t = await this.s.get(`wst:${link}`); await this.s.delete(`wst:${link}`); if (t && t.exp > Date.now()) uid = t.uid; }
    const state = rand(18);
    await this.s.put(`oauth:${state}`, { p, back, path: url.searchParams.get('path') || '/app', uid, exp: Date.now() + 10 * 60000 });
    const redirect = `${url.origin}/auth/${p}/callback`;
    const q = new URLSearchParams({ client_id: c.id, redirect_uri: redirect, scope: c.scope, state, ...(p === 'google' ? { response_type: 'code', prompt: 'select_account' } : {}) });
    return Response.redirect(`${c.auth}?${q}`, 302);
  }
  async oauthBack(p, url) {
    const st = await this.s.get(`oauth:${url.searchParams.get('state')}`); await this.s.delete(`oauth:${url.searchParams.get('state')}`);
    if (!st || st.exp < Date.now() || st.p !== p) return bad('That sign-in took too long. Go back to pocnote and try again.');
    const c = this.cfg(p); const redirect = `${url.origin}/auth/${p}/callback`; const cd = url.searchParams.get('code');
    if (!cd) return Response.redirect(`${st.back}${st.path}#signin=cancelled`, 302);
    let ext, login, name;
    if (p === 'github') {
      const t = await (await fetch(c.token, { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify({ client_id: c.id, client_secret: c.secret, code: cd, redirect_uri: redirect }) })).json();
      if (!t.access_token) return bad('GitHub did not sign you in.');
      const gu = await (await fetch(c.user, { headers: { Authorization: `Bearer ${t.access_token}`, 'User-Agent': 'pocnote', Accept: 'application/vnd.github+json' } })).json();
      ext = String(gu.id); login = gu.login; name = gu.name || gu.login;
    } else {
      const t = await (await fetch(c.token, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: c.id, client_secret: c.secret, code: cd, redirect_uri: redirect, grant_type: 'authorization_code' }) })).json();
      if (!t.id_token) return bad('Google did not sign you in.');
      const claims = JSON.parse(new TextDecoder().decode(unb64u(t.id_token.split('.')[1]))); // straight from Google over TLS
      ext = String(claims.sub); login = (claims.email || 'member').split('@')[0]; name = claims.name || login;
    }
    const key = `${p === 'github' ? 'gh' : 'gg'}:${ext}`;
    let uid = await this.s.get(key);
    if (st.uid) { // linking to an account that is signed in
      if (uid && uid !== st.uid) return Response.redirect(`${st.back}${st.path}#signin=taken`, 302);
      uid = st.uid; await this.s.put(key, uid); const u = await this.s.get(`user:${uid}`); u[p] = ext; await this.s.put(`user:${uid}`, u);
    }
    if (!uid) { const u = await this.create(await this.freeHandleLike(login), name, { [p]: ext }); uid = u.id; await this.s.put(key, uid); }
    const ticket = rand(18); await this.s.put(`tick:${ticket}`, { uid, exp: Date.now() + 2 * 60000 });
    return Response.redirect(`${st.back}${st.path}#signin=${ticket}`, 302);
  }

  // ---------- synced progress and the leaderboard ----------
  async data(u, name, request) {
    if (!DATA_NAMES.has(name)) return bad('Unknown data.', 404);
    const k = `data:${u.id}:${name}`;
    if (request.method === 'GET') return json((await this.s.get(k)) || { data: null, updated: 0 });
    if (request.method !== 'PUT') return bad('Use GET or PUT.', 405);
    const text = await request.text(); if (text.length > MAX_DATA) return bad('That is too much data to keep.', 413);
    let data; try { data = JSON.parse(text); } catch { return bad('Not JSON.'); }
    const rec = { data, updated: Date.now() }; await this.s.put(k, rec); return json({ ok: true, updated: rec.updated });
  }
  async stats(u, b) {
    if (!u.board) return json({ ok: true, listed: false });
    await this.s.put(`lb:${u.id}`, { uid: u.id, handle: u.handle, name: u.name, color: u.color, solved: Math.max(0, Math.min(10000, Number(b.solved) || 0)), xp: Math.max(0, Math.min(1e7, Number(b.xp) || 0)), streak: Math.max(0, Math.min(3650, Number(b.streak) || 0)), at: Date.now() });
    return json({ ok: true, listed: true });
  }
  async leaderboard() {
    const all = [...(await this.s.list({ prefix: 'lb:' })).values()];
    for (const r of all) { const u = await this.s.get(`user:${r.uid}`); if (u) { r.handle = u.handle; r.name = u.name; r.color = u.color; } }
    all.sort((a, b) => b.solved - a.solved || b.xp - a.xp || a.at - b.at);
    return json({ rows: all.slice(0, 50).map(({ handle, name, color, solved, xp, streak }) => ({ handle, name, color, solved, xp, streak })) });
  }
}
