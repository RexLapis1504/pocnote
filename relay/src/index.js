// pocnote relay: one small Cloudflare Worker that every pocnote user shares.
//
// 1. /link   WebSocket rooms. A user's machines (pocnote.py) and their pocnote apps meet in a
//            room named by a workspace code. Each code is its own Durable Object, so users
//            never see each other's traffic. Nothing is stored except the room's key.
// 2. /kaggle Passes a few Kaggle API calls through with the user's own Kaggle token.
// 3. /colab  Passes Colab API calls through with the user's own Google sign-in.
// 4. /auth, /me, /leaderboard  Member accounts (see accounts.js): unique @handles, passkeys,
//            GitHub and Google sign-in, synced progress and the challenge leaderboard.
// Kaggle and Colab tokens travel in each request and are never stored or logged.
import { Accounts } from './accounts.js';
export { Accounts };

const KAGGLE_CALLS = new Set([
  'kernels.KernelsApiService/SaveKernel',
  'kernels.KernelsApiService/GetKernelSessionStatus',
  'kernels.KernelsApiService/ListKernelSessionOutput',
  'security.OAuthService/IntrospectToken',
]);
const CODE_RE = /^[A-HJ-NP-Z2-9]{10}$/; // 10 characters, no 0/O/1/I/L lookalikes
const MAX_FRAME = 8 * 1024 * 1024;

function allowedOrigin(origin, env) {
  if (!origin) return false;
  const list = (env.APP_ORIGINS || 'https://pocnote.pages.dev').split(',').map((s) => s.trim());
  if (list.includes(origin)) return true;
  if (origin === 'tauri://localhost' || origin === 'http://tauri.localhost' || origin === 'https://tauri.localhost') return true; // the desktop app
  try {
    const u = new URL(origin);
    if (u.hostname.endsWith('.pocnote.pages.dev') && u.protocol === 'https:') return true; // preview builds
    if (env.ALLOW_LOCALHOST === '1' && (u.hostname === '127.0.0.1' || u.hostname === 'localhost')) return true;
  } catch { /* not a URL */ }
  return false;
}
const cors = (origin) => ({
  'Access-Control-Allow-Origin': origin,
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Goog-User-Project, Accept',
  'Access-Control-Max-Age': '86400',
  Vary: 'Origin',
});
const corsAll = (origin) => ({ ...cors(origin), 'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, OPTIONS' });
const ACCOUNT_ROUTES = /^\/(auth\/(providers|handle|passkey\/(register|add|login)\/(start|finish)|recovery|recovery\/new|device\/(start|claim)|ticket|wsticket|logout)|me|me\/data\/[a-z]+|me\/stats|leaderboard)$/;
const accounts = (env) => env.ACCOUNTS.get(env.ACCOUNTS.idFromName('all'));
const json = (obj, status, headers = {}) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json', ...headers } });

async function pass(request, upstream, origin, extraHeaders) {
  const auth = request.headers.get('Authorization') || '';
  if (!/^(Bearer|Basic) \S{8,}$/.test(auth)) return json({ error: 'Sign in first.' }, 401, cors(origin));
  const headers = { Authorization: auth, 'Content-Type': 'application/json', Accept: request.headers.get('Accept') || 'application/json', ...extraHeaders };
  const body = await request.text();
  if (body.length > MAX_FRAME) return json({ error: 'That request is too large.' }, 413, cors(origin));
  const res = await fetch(upstream, { method: 'POST', headers, body });
  const out = new Headers(cors(origin));
  out.set('Content-Type', res.headers.get('Content-Type') || 'application/json');
  return new Response(res.body, { status: res.status, headers: out });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '';

    if (url.pathname === '/link') {
      if (request.headers.get('Upgrade') !== 'websocket') return new Response('pocnote relay. Expected a WebSocket.', { status: 426 });
      const role = url.searchParams.get('role');
      const code = (url.searchParams.get('code') || '').toUpperCase();
      if (!CODE_RE.test(code) || (role !== 'agent' && role !== 'app' && role !== 'peer')) return new Response('Bad pairing code.', { status: 400 });
      if ((role === 'app' || role === 'peer') && !allowedOrigin(origin, env)) return new Response('Not allowed from this site.', { status: 403 });
      const id = env.ROOMS.idFromName(code);
      const headers = new Headers(request.headers); headers.delete('X-Pocnote-Member');
      const mt = url.searchParams.get('mt');
      if (role === 'peer' && mt && env.ACCOUNTS) { // a signed-in member: the relay vouches for their name
        const r = await (await accounts(env).fetch(`https://accounts/internal/wsticket?t=${encodeURIComponent(mt)}`)).json();
        if (r.user) headers.set('X-Pocnote-Member', JSON.stringify(r.user));
      }
      return env.ROOMS.get(id).fetch(new Request(request, { headers }));
    }

    // GitHub and Google send the browser here, so these two have no Origin header.
    const oauth = url.pathname.match(/^\/auth\/(github|google)\/(start|callback)$/);
    if (oauth && request.method === 'GET' && env.ACCOUNTS) {
      if (oauth[2] === 'start' && !allowedOrigin(url.searchParams.get('origin') || '', env)) return json({ error: 'Not allowed from this site.' }, 403);
      return accounts(env).fetch(request);
    }
    if (ACCOUNT_ROUTES.test(url.pathname) && env.ACCOUNTS) {
      if (!allowedOrigin(origin, env)) return json({ error: 'Not allowed from this site.' }, 403);
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsAll(origin) });
      const headers = new Headers(request.headers); headers.set('X-App-Origin', origin);
      const res = await accounts(env).fetch(new Request(request, { headers }));
      const out = new Response(res.body, res); for (const [k, v] of Object.entries(corsAll(origin))) out.headers.set(k, v);
      return out;
    }

    if (url.pathname === '/' || url.pathname === '/health') return json({ ok: true, service: 'pocnote-relay' }, 200);

    if (!allowedOrigin(origin, env)) return json({ error: 'Not allowed from this site.' }, 403);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
    if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405, cors(origin));

    if (url.pathname.startsWith('/kaggle/')) {
      const call = url.pathname.slice('/kaggle/'.length);
      if (!KAGGLE_CALLS.has(call)) return json({ error: 'That Kaggle call is not allowed.' }, 404, cors(origin));
      return pass(request, `${env.KAGGLE_API || 'https://api.kaggle.com'}/v1/${call}`, origin, {});
    }
    if (url.pathname === '/colab') {
      const extra = {};
      const proj = request.headers.get('X-Goog-User-Project');
      if (proj && /^[a-z][a-z0-9-]{4,61}[a-z0-9]$/.test(proj)) extra['X-Goog-User-Project'] = proj;
      return pass(request, env.COLAB_MCP || 'https://colaboratory.googleapis.com/mcp', origin, extra);
    }
    return json({ error: 'Not found.' }, 404, cors(origin));
  },
};

// One room per workspace code: any number of machines ("agents") that share the workspace key,
// and up to 8 of the user's apps. Each machine has its own id, so apps can pick where code runs.
// A live session uses its own code: up to 16 "peers" (people editing one notebook together) who
// share the session key. Their edits pass between them; the relay keeps none of them.
const AID_RE = /^[a-z0-9]{4,16}$/;
export class Room {
  constructor(state) { this.state = state; }

  sockets(role) { return this.state.getWebSockets(role); }
  agentIds() { return [...new Set(this.sockets('agent').map((s) => (s.deserializeAttachment() || {}).aid).filter(Boolean))]; }

  async fetch(request) {
    const url = new URL(request.url);
    const role = url.searchParams.get('role');
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    if (role === 'agent') {
      // The first machine sets the workspace key; every machine that knows the key may join.
      const key = url.searchParams.get('key') || '';
      const aid = (url.searchParams.get('aid') || 'main').toLowerCase();
      if (key.length < 20) return new Response('Missing key.', { status: 400 });
      if (!AID_RE.test(aid)) return new Response('Bad machine id.', { status: 400 });
      const saved = await this.state.storage.get('key');
      if (saved && saved !== key) return new Response('This pairing code belongs to another computer.', { status: 409 });
      if (!saved) await this.state.storage.put('key', key);
      // the same machine reconnecting replaces its old link
      for (const old of this.state.getWebSockets(`agent:${aid}`)) { try { old.close(4000, 'replaced'); } catch { /* gone */ } }
      if (this.agentIds().filter((a) => a !== aid).length >= 32) return new Response('Too many machines in this workspace.', { status: 429 });
      this.state.acceptWebSocket(server, ['agent', `agent:${aid}`]);
      server.serializeAttachment({ role: 'agent', aid });
      for (const app of this.sockets('app')) this.send(app, { t: 'agent', on: true, aid });
    } else if (role === 'peer') {
      const key = url.searchParams.get('key') || '';
      if (key.length < 20) return new Response('Missing key.', { status: 400 });
      const saved = await this.state.storage.get('key');
      if (saved && saved !== key) return new Response('This live session has a different key.', { status: 409 });
      if (!saved) await this.state.storage.put('key', key);
      if (this.sockets('peer').length >= 16) return new Response('This live session is full (16 people).', { status: 429 });
      const pid = crypto.randomUUID().slice(0, 8);
      let member = null; try { member = JSON.parse(request.headers.get('X-Pocnote-Member') || 'null'); } catch { member = null; }
      const others = this.sockets('peer').map((s) => s.deserializeAttachment() || {}).filter((a) => a.id);
      const peers = others.map((a) => a.id); const members = Object.fromEntries(others.filter((a) => a.member).map((a) => [a.id, a.member]));
      this.state.acceptWebSocket(server, ['peer', `peer:${pid}`]);
      server.serializeAttachment({ role: 'peer', id: pid, member });
      queueMicrotask(() => this.send(server, { t: 'welcome', you: pid, peers, members, member }));
      for (const p of this.sockets('peer')) if (p !== server) this.send(p, { t: 'peer', on: true, id: pid, member });
    } else {
      if (this.sockets('app').length >= 8) return new Response('Too many devices on this code.', { status: 429 });
      const appId = crypto.randomUUID().slice(0, 8);
      this.state.acceptWebSocket(server, ['app', `app:${appId}`]);
      server.serializeAttachment({ role: 'app', id: appId });
      const agents = this.agentIds();
      queueMicrotask(() => this.send(server, { t: 'welcome', you: appId, agent: agents.length > 0, agents }));
      for (const a of this.sockets('agent')) this.send(a, { t: 'app', on: true, from: appId, ua: (request.headers.get('User-Agent') || '').slice(0, 160) });
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  send(ws, obj) { try { ws.send(typeof obj === 'string' ? obj : JSON.stringify(obj)); } catch { /* closed */ } }

  async webSocketMessage(ws, message) {
    if (typeof message !== 'string' || message.length > MAX_FRAME) return;
    const me = ws.deserializeAttachment() || {};
    if (message === 'ping') { this.send(ws, 'pong'); return; }
    let m; try { m = JSON.parse(message); } catch { return; }
    if (me.role === 'peer') {
      m.from = me.id;
      const to = m.to; delete m.to;
      const targets = to ? this.state.getWebSockets(`peer:${String(to)}`) : this.sockets('peer').filter((s) => s !== ws);
      for (const t of targets) this.send(t, m);
    } else if (me.role === 'app') {
      m.from = me.id;
      const to = m.to; delete m.to;
      let targets;
      if (to) targets = this.state.getWebSockets(`agent:${String(to).toLowerCase()}`);
      else if (m.t === 'hello') targets = this.sockets('agent');
      else targets = this.sockets('agent').slice(0, 1);
      if (!targets.length) { this.send(ws, { t: 'error', id: m.id, aid: to || null, text: to ? 'That machine is offline. Start pocnote on it again.' : 'Your computer is offline. Start pocnote on it again.' }); return; }
      for (const a of targets) this.send(a, m);
    } else if (me.role === 'agent') {
      const to = m.to; delete m.to;
      m.aid = me.aid;
      const targets = to ? this.state.getWebSockets(`app:${to}`) : this.sockets('app');
      for (const t of targets) this.send(t, m);
    }
  }

  async webSocketClose(ws) {
    const me = ws.deserializeAttachment() || {};
    if (me.role === 'agent') {
      if (!this.state.getWebSockets(`agent:${me.aid}`).some((s) => s !== ws)) for (const app of this.sockets('app')) this.send(app, { t: 'agent', on: false, aid: me.aid });
    } else if (me.role === 'app') for (const a of this.sockets('agent')) this.send(a, { t: 'app', on: false, from: me.id });
    else if (me.role === 'peer') for (const p of this.sockets('peer')) if (p !== ws) this.send(p, { t: 'peer', on: false, id: me.id });
  }

  async webSocketError(ws) { await this.webSocketClose(ws); }
}
