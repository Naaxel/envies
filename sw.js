// Le réseau d'abord, la copie locale si on est hors ligne.
const CACHE = 'envies-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || !(u.origin === location.origin || u.href.startsWith('https://www.gstatic.com/firebasejs/'))) return;
  const cle = u.origin === location.origin ? u.origin + u.pathname : u.href;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(cle, c)); } return r; }).catch(() => caches.match(cle).then(r => r || Response.error())));
});
