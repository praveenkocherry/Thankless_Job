/* Vaachak service worker: offline app shell + cached libraries. */
const VERSION = '3.2.0';
const SHELL = 'vaachak-shell-' + VERSION;
const LIB = 'vaachak-lib-v2'; // bump only when files inside lib/ or fonts/ change
const SHELL_FILES = ['./', './index.html', './app.js', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png',
  './fonts/atkinson-hyperlegible-latin-400-normal.woff2',
  './fonts/atkinson-hyperlegible-latin-700-normal.woff2',
  './fonts/great-vibes-latin-400-normal.woff2'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(SHELL);
    await c.addAll(SHELL_FILES.map(u => new Request(u, { cache: 'reload' }))); // all or nothing, so a half-saved app never takes over
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== SHELL && k !== LIB && k !== 'vaachak-ph' && !k.startsWith('phonon-tts')) await caches.delete(k); // also removes the old voice engine files
    try { // remove the old voice engine files that earlier versions saved
      const lib = await caches.open(LIB);
      for (const r of await lib.keys()) if (/\/(lib\/(phonon|ort|piper)|voices)\//.test(new URL(r.url).pathname)) await lib.delete(r);
    } catch (_) {}
    await self.clients.claim();
  })());
});

async function cacheFirst(req, name) {
  const c = await caches.open(name);
  const hit = await c.match(req, { ignoreSearch: true });
  if (hit) return hit;
  let resp;
  try { resp = await fetch(req); }
  catch (err) { const any = await caches.match(req, { ignoreSearch: true }); if (any) return any; throw err; }
  if (resp.ok) { try { await c.put(req, resp.clone()); } catch (_) {} }
  return resp;
}

/* The app opens straight from the saved copy, with no waiting for the network.
   When there is internet, a fresh copy is fetched quietly in the background. */
async function shell(req, e) {
  const c = await caches.open(SHELL);
  let hit = await c.match(req, { ignoreSearch: true });
  if (!hit && req.mode === 'navigate') hit = (await c.match('./index.html')) || (await c.match('./'));
  const fresh = fetch(req).then(r => { if (r.ok) { try { c.put(req, r.clone()); } catch (_) {} } return r; });
  if (hit) { e.waitUntil(fresh.catch(() => {})); return hit; }
  try { return await fresh; }
  catch (_) { return new Response('Vaachak is not saved on this phone yet. Open it once with internet.', { status: 503, headers: { 'content-type': 'text/plain' } }); }
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // model downloads etc. go straight to the network
  const p = url.pathname;
  if (p.includes('/lib/') || p.includes('/fonts/')) e.respondWith(cacheFirst(req, LIB));
  else e.respondWith(shell(req, e));
});

self.addEventListener('message', e => { if (e.data === 'skipWaiting') self.skipWaiting(); });
