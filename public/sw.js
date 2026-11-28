const CACHE_PREFIX = 'dataprep-';
const SHELL_CACHE = `${CACHE_PREFIX}shell-v2`;
const ASSET_CACHE = `${CACHE_PREFIX}assets-v2`;
const MAX_CACHE_AGE = 7 * 24 * 60 * 60 * 1000;
const MAX_ASSETS = 60;

function isPrivatePath(pathname) {
  return /^\/(admin|login|register|forgot-password|reset-password|profile|notifications|bookmarks)(\/|$)/.test(pathname)
    || /^\/practice\/history(\/|$)/.test(pathname);
}

function isBackendRequest(url) {
  return url.pathname.startsWith('/rest/')
    || url.pathname.startsWith('/auth/')
    || url.pathname.startsWith('/storage/')
    || url.pathname.startsWith('/functions/')
    || url.pathname.startsWith('/api/');
}

async function cacheWithTimestamp(cache, request, response) {
  if (!response || !response.ok || response.type === 'opaque') return;
  const headers = new Headers(response.headers);
  headers.set('x-dataprep-cached-at', String(Date.now()));
  await cache.put(request, new Response(await response.clone().arrayBuffer(), {
    status: response.status,
    statusText: response.statusText,
    headers,
  }));
}

async function readFresh(cache, request) {
  const response = await cache.match(request);
  if (!response) return null;
  const savedAt = Number(response.headers.get('x-dataprep-cached-at'));
  if (!savedAt || Date.now() - savedAt > MAX_CACHE_AGE) {
    await cache.delete(request);
    return null;
  }
  return response;
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    await cache.addAll([
      '/',
      '/offline.html',
      '/manifest.webmanifest',
      '/icons/dataprep.svg',
      '/icons/dataprep-192.png',
      '/icons/dataprep-512.png',
      '/icons/apple-touch-icon.png',
    ]);
    const root = await cache.match('/');
    await cacheWithTimestamp(cache, '/', root);
    if (root) {
      const source = await root.clone().text();
      const assets = [...source.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)]
        .map((match) => match[1])
        .filter((path) => path.startsWith('/'));
      const assetCache = await caches.open(ASSET_CACHE);
      await Promise.all(assets.map(async (path) => {
        const request = new Request(path);
        try {
          const response = await fetch(request);
          await cacheWithTimestamp(assetCache, request, response);
        } catch (error) {
          console.error('Unable to precache a DataPrep asset:', path, error);
        }
      }));
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((name) => name.startsWith(CACHE_PREFIX) && ![SHELL_CACHE, ASSET_CACHE].includes(name))
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || isBackendRequest(url) || url.pathname.startsWith('/__offline_materials/')) return;
  if (isPrivatePath(url.pathname)) {
    event.respondWith(fetch(request).catch(async () => (
      await caches.match('/offline.html') ?? Response.error()
    )));
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        const shell = await caches.open(SHELL_CACHE);
        await cacheWithTimestamp(shell, '/', response);
        return response;
      } catch {
        const shell = await caches.open(SHELL_CACHE);
        return await readFresh(shell, '/') ?? await caches.match('/offline.html');
      }
    })());
    return;
  }

  if (['script', 'style', 'font', 'image'].includes(request.destination)) {
    event.respondWith((async () => {
      const cache = await caches.open(ASSET_CACHE);
      const cached = await readFresh(cache, request);
      if (cached) return cached;
      try {
        const response = await fetch(request);
        await cacheWithTimestamp(cache, request, response);
        const keys = await cache.keys();
        if (keys.length > MAX_ASSETS) await cache.delete(keys[0]);
        return response;
      } catch {
        return await readFresh(cache, request) ?? Response.error();
      }
    })());
  }
});

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data?.json() ?? {};
  } catch {
    payload = { title: 'DataPrep', body: event.data?.text() ?? 'You have a new update.' };
  }
  const title = payload.title || 'DataPrep';
  event.waitUntil(self.registration.showNotification(title, {
    body: payload.body || '',
    icon: '/icons/dataprep.svg',
    badge: '/icons/dataprep.svg',
    data: payload.data || { url: '/notifications' },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const requested = event.notification.data?.url || '/notifications';
  const target = new URL(requested, self.location.origin);
  if (target.origin !== self.location.origin) return;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
    const existing = clients.find((client) => new URL(client.url).origin === self.location.origin);
    if (existing) {
      void existing.navigate(target.href);
      return existing.focus();
    }
    return self.clients.openWindow(target.href);
  }));
});
