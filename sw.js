/* ============================================================
   Service worker CodePad: установка как приложение (PWA), быстрый
   запуск и работа без сети.
   - Файлы самого CodePad (index.html, css/, js/, значки): из кэша своей
     версии — запуск не ждёт сеть. Кэш ставится целиком: либо все файлы
     новой версии, либо остаётся прежняя. На localhost — сначала сеть,
     чтобы при разработке правки были видны сразу.
   - Новая версия ждёт: страница предлагает обновиться (js/ui/pwa.js)
     и присылает сообщение «skip».
   - Библиотеки с CDN jsDelivr (Monaco, marked и др.): адреса с версией
     не меняются — берутся из кэша, при первом обращении скачиваются.
   - Запросы к ИИ-сервисам, GitHub и всем остальным адресам не трогаются.
   Версию держите равной APP_VERSION (npm run check сверяет). SW_BUILD
   при публикации заменяется на номер коммита (.github/workflows).
   ============================================================ */
const SW_VERSION = '3.4';
const SW_BUILD = '__BUILD__';
const SHELL_CACHE = 'codepad-shell-' + SW_VERSION + '-' + SW_BUILD;
const CDN_CACHE = 'codepad-cdn-v1';
const CDN_HOST = 'cdn.jsdelivr.net';
const SW_DEV = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(self.location.hostname);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    const fresh = u => new Request(u, { cache: 'no-cache' }); // мимо HTTP-кэша: файлы одной версии не смешиваются
    const page = await fetch(fresh('./index.html'));
    if (!page.ok) throw new Error('index.html: ' + page.status);
    // стили и скрипты — по списку из index.html, чтобы его не дублировать
    const html = await page.clone().text();
    const local = [...html.matchAll(/(?:href|src)="((?:css|js)\/[^"]+)"/g)].map(m => './' + m[1]);
    await cache.addAll([...local, './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/icon.svg'].map(fresh));
    await cache.put('./index.html', page.clone());
    await cache.put('./', page);
  })());
});

self.addEventListener('message', event => {
  if (event.data === 'skip') self.skipWaiting();
  else if (event.data === 'version' && event.ports[0]) event.ports[0].postMessage(SW_VERSION);
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const old = (await caches.keys()).filter(k => k.startsWith('codepad-shell-') && k !== SHELL_CACHE);
    for (const k of old) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    if (!url.pathname.startsWith(new URL(self.registration.scope).pathname)) return;
    event.respondWith(SW_DEV ? networkFirst(req) : shellFirst(req));
  } else if (url.hostname === CDN_HOST) {
    event.respondWith(cacheFirst(req));
  }
});

async function shellFirst(req) {
  const cache = await caches.open(SHELL_CACHE);
  const hit = await cache.match(req, { ignoreSearch: req.mode === 'navigate' });
  if (hit) return hit;
  return networkFirst(req);
}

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
  if (hit && hit.type !== 'opaque') return hit;
  // запрос с CORS: виден код ответа, и сбой сервера не останется в кэше навсегда
  try {
    const res = await fetch(new Request(req.url, { mode: 'cors', credentials: 'omit' }));
    if (res.ok) { cache.put(req, res.clone()); return res; }
    return hit || res;
  } catch (e) { if (hit) return hit; throw e; }
}
