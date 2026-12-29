const CACHE = 'ascend-v12';
const ASSETS = ['./', './index.html', './manifest.json', './icon.svg', './quran.json'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
  ));
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  if(e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request).then(cached => cached || fetch(e.request).then(res => {
      const clone = res.clone();
      caches.open(CACHE).then(c => c.put(e.request, clone));
      return res;
    }).catch(() => caches.match('./index.html')))
  );
});

self.addEventListener('push', e => {
  let data = {};
  try { data = e.data ? e.data.json() : {}; }
  catch { data = { title: 'নামাজের সময়', body: e.data?.text() || '' }; }
  const title = data.title || '🕌 নামাজের সময় হয়েছে';

  e.waitUntil((async () => {
    // Tell open app tabs to play Azan audio
    const clientsList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    clientsList.forEach(c => c.postMessage({
      type: 'PLAY_AZAN',
      prayer: data.prayer || null
    }));

    await self.registration.showNotification(title, {
      body: data.body || '',
      icon: data.icon || './icon.svg',
      badge: './icon.svg',
      tag: data.tag || 'prayer',
      data: data.data || {},
      requireInteraction: true
    });
  })());
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for(const c of list) if('focus' in c) return c.focus();
    if(clients.openWindow) return clients.openWindow('./');
  }));
});
