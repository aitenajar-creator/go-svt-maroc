// Go SVT Maroc - release-scoped PWA caches.
// CI replaces RELEASE with a hash of the built application shell.
const RELEASE = 'review-fixes-20261125';
const SHELL_CACHE = 'gosvt-shell-' + RELEASE;
const RUNTIME_CACHE = 'gosvt-runtime-' + RELEASE;
const OFFLINE_CACHE = 'gosvt-offline';
const KEEP_CACHES = [SHELL_CACHE, RUNTIME_CACHE, OFFLINE_CACHE];
const MAX_RUNTIME_ENTRIES = 80;

const APP_SHELL = [
  '/',
  '/index.html',
  '/offline.html',
  '/manifest.webmanifest',
  '/styles.css',
  '/enhancements.css',
  '/visual-refresh.css',
  '/real-svg-icons.css',
  '/file-cards.css',
  '/student-space-layout.css',
  '/3d-lab.css',
  '/script.js',
  '/features.js',
  '/study.js',
  '/learn.js',
  '/pathways.js',
  '/student-space-3d.js',
  '/student-space.js',
  '/student-space-integration.js',
  '/supabase-config.js',
  '/student-account.js',
  '/teacher-classroom.js',
  '/real-svg-icons.js',
  '/student-space-academic.js',
  '/student-space-continue.js',
  '/student-space-analytics.js',
  '/founder-profile.js',
  '/private-student-lessons.js',
  '/android-chrome-192x192.png',
  '/android-chrome-512x512.png',
  '/apple-touch-icon.png',
  '/favicon.ico',
  '/gosvt-microscope.svg'
];

const isSameOrigin = url => url.origin === self.location.origin;
const sitePath = path => self.location.origin + path;
const pathKeyFor = request => {
  const url = new URL(request.url);
  return url.origin + url.pathname;
};
const cacheKeyFor = request => {
  const url = new URL(request.url);
  return url.origin + url.pathname + url.search;
};
const isVersionedAsset = url =>
  url.searchParams.has('v') || url.pathname.startsWith('/assets/student-platform/');

const trimRuntimeCache = async cache => {
  if (!cache || typeof cache.keys !== 'function' || typeof cache.delete !== 'function') return;
  const keys = await cache.keys();
  const excess = keys.length - MAX_RUNTIME_ENTRIES;
  for (let index = 0; index < excess; index += 1) await cache.delete(keys[index]);
};

const rememberResponse = async (request, response) => {
  if (!response || !response.ok) return;
  try {
    const cache = await caches.open(RUNTIME_CACHE);
    await cache.put(cacheKeyFor(request), response.clone());
    await trimRuntimeCache(cache);
  } catch (_) { /* A full cache must not replace a successful network response. */ }
};

const matchCached = async (request, { exact = true, path = true, shell = true } = {}) => {
  const runtime = await caches.open(RUNTIME_CACHE);
  if (exact) {
    const hit = await runtime.match(cacheKeyFor(request));
    if (hit) return hit;
  }
  if (!path) return undefined;
  const key = pathKeyFor(request);
  const runtimeHit = await runtime.match(key);
  if (runtimeHit) return runtimeHit;
  if (!shell) return undefined;
  const shellCache = await caches.open(SHELL_CACHE);
  return shellCache.match(key);
};

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then(cache => cache.addAll(APP_SHELL.map(url => new Request(new URL(url, self.location.origin), { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => key.startsWith('gosvt-') && !KEEP_CACHES.includes(key))
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('push', event => {
  event.waitUntil((async () => {
    let data = {};
    try {
      data = event.data ? event.data.json() : {};
    } catch (_) {
      data = { body: event.data ? event.data.text() : '' };
    }
    const title = typeof data.title === 'string' && data.title.trim()
      ? data.title.slice(0, 120)
      : 'تنبيه من GO SVT Maroc';
    const body = typeof data.body === 'string' ? data.body.slice(0, 240) : '';
    const url = typeof data.url === 'string' ? data.url : '/mobile-app.html';
    await self.registration.showNotification(title, {
      body,
      icon: '/android-chrome-192x192.png',
      badge: '/favicon.ico',
      tag: typeof data.tag === 'string' ? data.tag.slice(0, 100) : 'gosvt-notification',
      data: { url }
    });
  })());
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    let target = new URL('/mobile-app.html', self.location.origin);
    try {
      const requested = new URL(event.notification.data?.url || '/mobile-app.html', self.location.origin);
      if (requested.origin === self.location.origin) target = requested;
    } catch (_) { /* Keep the safe in-app fallback. */ }

    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if ('focus' in client) {
        if ('navigate' in client && client.url !== target.href) {
          await client.navigate(target.href);
        }
        return client.focus();
      }
    }
    return self.clients.openWindow(target.href);
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (!isSameOrigin(url)) return;

  // PDFs are available offline only after the learner explicitly saves them.
  if (/\.pdf$/i.test(url.pathname)) {
    event.respondWith((async () => {
      const saved = await caches.open(OFFLINE_CACHE);
      const cached = await saved.match(request, { ignoreSearch: true, ignoreVary: true });
      if (cached) return cached;
      try {
        return await fetch(request);
      } catch (_) {
        return new Response('هذا الملف غير محفوظ للقراءة دون اتصال. اتصل بالإنترنت واحفظه أولاً من «مراجعتي».', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
      }
    })());
    return;
  }

  const isNavigation = request.mode === 'navigate';
  const isAppAsset = url.pathname === '/' ||
    url.pathname === '/index.html' ||
    /\.(html|css|js|json|webmanifest|png|svg|ico|webp|woff2)$/i.test(url.pathname);

  if (!isNavigation && !isAppAsset) return;

  const offlineResponse = () => new Response(
    'المحتوى غير متاح دون اتصال. افتح الدروس التي حفظتها مسبقاً أو أعد الاتصال بالإنترنت.',
    { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }
  );

  event.respondWith((async () => {
    if (isNavigation) {
      try {
        const response = await fetch(request);
        await rememberResponse(request, response);
        return response;
      } catch (_) {
        const cached = await matchCached(request);
        if (cached) return cached;
        const shell = await caches.open(SHELL_CACHE);
        const offline = await shell.match(sitePath('/offline.html'));
        if (offline) return offline;
        const home = await shell.match(sitePath('/'));
        if (home) return home;
        return offlineResponse();
      }
    }

    // Versioned assets are immutable per URL, so serve the exact cached copy first.
    if (isVersionedAsset(url)) {
      const cached = await matchCached(request, { exact: true, path: false, shell: false });
      if (cached) return cached;
      try {
        const response = await fetch(request);
        await rememberResponse(request, response);
        return response;
      } catch (_) {
        const fallback = await matchCached(request);
        if (fallback) return fallback;
        return offlineResponse();
      }
    }

    try {
      const response = await fetch(request);
      await rememberResponse(request, response);
      return response;
    } catch (_) {
      const cached = await matchCached(request);
      if (cached) return cached;
      return offlineResponse();
    }
  })());
});
