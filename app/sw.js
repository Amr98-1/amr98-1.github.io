// 6 Levels web app: keeps the app on the phone so it opens fast (iPhone Safari / home screen).
// BUILD is replaced with a new stamp on every web build (see CLAUDE.md), so a new
// version is downloaded in the background and used from the next opening.
const BUILD = '202612042207';
const APP = 'app-' + BUILD;      // this version's files
const CDN = 'cdn-v1';            // CanvasKit + fonts (their URLs never change)
const VOICE = 'voice-v1';        // recorded sentences (/v/<hash>.mp3|json, never change)
const VOICE_MAX = 1500;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(APP).then(c => c.addAll(['./', 'main.dart.js', 'flutter_bootstrap.js', 'manifest.json', 'icons/Icon-192.png'])).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('app-') && k !== APP) await caches.delete(k);
    await self.clients.claim();
  })());
});

async function cacheFirst(req, name, trim) {
  const c = await caches.open(name);
  const hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') {
    c.put(req, res.clone()).then(async () => {
      if (!trim) return;
      const keys = await c.keys();
      for (let i = 0; i < keys.length - trim; i++) await c.delete(keys[i]);
    }).catch(() => {});
  }
  return res;
}

async function networkFirst(req) {
  const c = await caches.open(APP);
  try {
    const res = await Promise.race([fetch(req), new Promise((_, no) => setTimeout(no, 4000))]);
    if (res.ok) c.put(req, res.clone()).catch(() => {});
    return res;
  } catch (_) {
    return (await c.match(req, { ignoreSearch: true })) || (await c.match('./')) || Response.error();
  }
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const u = new URL(req.url);
  if (u.hostname === 'www.gstatic.com' || u.hostname === 'fonts.gstatic.com' || u.hostname === 'fonts.googleapis.com') {
    e.respondWith(cacheFirst(req, CDN));
  } else if (u.origin === location.origin && u.pathname.startsWith('/v/')) {
    e.respondWith(cacheFirst(req, VOICE, VOICE_MAX));
  } else if (u.origin === location.origin && u.pathname.startsWith('/app/')) {
    const p = u.pathname;
    if (req.mode === 'navigate' || p.endsWith('/') || p.endsWith('.html') || p.endsWith('version.json') || p.endsWith('sw.js')) e.respondWith(networkFirst(req));
    else e.respondWith(cacheFirst(req, APP));
  }
  // everything else (server, sign-in, live voice) goes straight to the network
});
