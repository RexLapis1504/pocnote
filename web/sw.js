// Offline support: app files network-first, CDN files (CodeMirror, Pyodide, fonts) cache-first.
const CACHE = 'pnb-v15';
const SHELL = ['./', 'index.html', 'app.html', 'app.js', 'suggest.js', 'pyworker.js', 'ai.js', 'git.js', 'fun.js', 'shell.js', 'hosts.js', 'live.js', 'learn.js', 'learn-content.js', 'board.js', 'templates.js', 'account.js', 'langs.js', 'examples.js', 'challenges.js', 'challenge-content.js', 'rules.js', 'manifest.webmanifest', 'icon.svg'];
const CDN = /^https:\/\/(cdn\.jsdelivr\.net\/pyodide|cdnjs\.cloudflare\.com|fonts\.(googleapis|gstatic)\.com)\//;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.pathname.endsWith('/pocnote.py')) return; // always the newest version for computers
  if (CDN.test(req.url)) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    })));
  } else if (url.origin === location.origin) {
    e.respondWith(fetch(req).then((res) => {
      const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); return res;
    }).catch(() => caches.match(req)));
  }
});
