/* ============================================================
   Service worker CodePad: установка как приложение (PWA) и работа без сети.
   - Файлы самого CodePad (index.html, css/, js/, значки): сначала сеть,
     без сети — сохранённая копия. Обновления видны сразу, кэш нужен только
     для работы офлайн.
   - Библиотеки с CDN jsDelivr (Monaco, marked и др.): адреса с версией
     не меняются — берутся из кэша, при первом обращении скачиваются.
   - Запросы к ИИ-сервисам, GitHub и всем остальным адресам не трогаются.
   Версию держите равной APP_VERSION (npm run check сверяет).
   ============================================================ */
const SW_VERSION = '2.7';
const SHELL_CACHE = 'codepad-shell-' + SW_VERSION;
const CDN_CACHE = 'codepad-cdn-v1';
const CDN_HOST = 'cdn.jsdelivr.net';

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    const core = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/icon.svg'];
    await Promise.allSettled(core.map(u => cache.add(u)));
    // стили и скрипты — по списку из index.html, чтобы его не дублировать
    try {
      const html = await (await fetch('./index.html', { cache: 'no-cache' })).text();
      const local = [...html.matchAll(/(?:href|src)="((?:css|js)\/[^"]+)"/g)].map(m => './' + m[1]);
      await Promise.allSettled(local.map(u => cache.add(u)));
    } catch (e) { /* без сети при установке — кэш наполнится при работе */ }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('codepad-shell-') && k !== SHELL_CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    if (!url.pathname.startsWith(new URL(self.registration.scope).pathname)) return;
    event.respondWith(networkFirst(req));
  } else if (url.hostname === CDN_HOST) {
    event.respondWith(cacheFirst(req));
  }
});

async function networkFirst(req) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const res = await fetch(req);
    if (res && res.ok) cache.put(req, res.clone());
    return res;
  } catch (e) {
    const hit = await cache.match(req, { ignoreSearch: req.mode === 'navigate' });
    if (hit) return hit;
    if (req.mode === 'navigate') {
      const page = await cache.match('./index.html') || await cache.match('./');
      if (page) return page;
    }
    throw e;
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(CDN_CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
  return res;
}
