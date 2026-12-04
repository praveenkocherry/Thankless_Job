/* Vaachak service worker: offline app shell + cached libraries.
   Also adds cross-origin isolation headers so the voice engine can use several CPU threads. */
const VERSION = '2.4.0';
const SHELL = 'vaachak-shell-' + VERSION;
const LIB = 'vaachak-lib-v2'; // bump only when files inside lib/, voices/ or fonts/ change
const SHELL_FILES = ['./', './index.html', './app.js', './tts-worker.js', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png',
  './fonts/atkinson-hyperlegible-latin-400-normal.woff2',
  './fonts/atkinson-hyperlegible-latin-700-normal.woff2',
  './fonts/great-vibes-latin-400-normal.woff2'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(SHELL);
    await Promise.all(SHELL_FILES.map(async u => { try { await c.add(new Request(u, { cache: 'reload' })); } catch (_) {} }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== SHELL && k !== LIB && k !== 'vaachak-ph' && !k.startsWith('phonon-tts')) await caches.delete(k); // also removes the old voice engine files
    await self.clients.claim();
  })());
});

function iso(resp) {
  if (!resp || resp.status === 0 || resp.type === 'opaque' || resp.type === 'opaqueredirect') return resp;
  const h = new Headers(resp.headers);
  h.set('Cross-Origin-Embedder-Policy', 'credentialless');
  h.set('Cross-Origin-Opener-Policy', 'same-origin');
  return new Response(resp.body, { status: resp.status, statusText: resp.statusText, headers: h });
}

async function cacheFirst(req, name) {
  const c = await caches.open(name);
  const hit = await c.match(req, { ignoreSearch: true });
  if (hit) return iso(hit);
  const resp = await fetch(req);
  if (resp.ok) { try { await c.put(req, resp.clone()); } catch (_) {} }
  return iso(resp);
}

async function networkFirst(req) {
  const c = await caches.open(SHELL);
  try {
    const resp = await Promise.race([
      fetch(req),
      new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), 5000))
    ]);
    if (resp.ok) { try { await c.put(req, resp.clone()); } catch (_) {} }
    return iso(resp);
  } catch (err) {
    const hit = (await c.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? await c.match('./index.html') : null);
    if (hit) return iso(hit);
    throw err;
  }
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // model downloads etc. go straight to the network
  const p = url.pathname;
  if (p.includes('/lib/') || p.includes('/fonts/') || p.includes('/voices/')) e.respondWith(cacheFirst(req, LIB));
  else e.respondWith(networkFirst(req));
});

self.addEventListener('message', e => { if (e.data === 'skipWaiting') self.skipWaiting(); });
