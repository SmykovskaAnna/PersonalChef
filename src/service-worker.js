const scope = self.registration.scope;
const cachePrefix = `personal-chef:${scope}:`;
const cacheName = `${cachePrefix}${buildVersion}`;
const appShell = new URL('index.html', scope).href;
const staticUrls = assetsToPrecache.map((asset) => new URL(asset, scope).href);
const staticUrlSet = new Set(staticUrls);

async function precacheApp() {
  const cache = await caches.open(cacheName);
  const requests = staticUrls.map((url) => new Request(url, { cache: 'reload' }));
  await cache.addAll(requests);
}

async function activateCache() {
  const names = await caches.keys();
  const oldNames = names.filter((name) => name.startsWith(cachePrefix) && name !== cacheName);
  const deletions = oldNames.map((name) => caches.delete(name));
  await Promise.all(deletions);
  await self.clients.claim();
}

async function loadAppPage(request) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);

  try {
    const response = await fetch(request, { signal: controller.signal });
    if (response.status < 500) {
      return response;
    }
  } catch {
    // A disconnected or slow network falls back to the installed shell
  } finally {
    clearTimeout(timeout);
  }

  const cache = await caches.open(cacheName);
  const fallback = await cache.match(appShell);
  return fallback ?? Response.error();
}

async function loadStaticAsset(request) {
  // These assets belong to this installed build, so serve the cached copies first
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  return cached ?? fetch(request);
}

function handleFetch(event) {
  const request = event.request;
  if (request.method !== 'GET') {
    return;
  }

  const url = new URL(request.url);
  url.search = '';
  url.hash = '';
  const isAppPage = url.href === scope || url.href === appShell;
  if (request.mode === 'navigate' && isAppPage) {
    event.respondWith(loadAppPage(request));
  } else if (staticUrlSet.has(request.url)) {
    event.respondWith(loadStaticAsset(request));
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(precacheApp());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(activateCache());
});

self.addEventListener('fetch', handleFetch);
