/* Farm Tracker service worker: caches the app shell, the CDN libraries and the icon font.
   App files: network first (cache when offline). CDN files: cache first. Falls back to index.html when offline.
   Farm RECORDS are never cached here. They live in IndexedDB (js/localdb.js). */
const CACHE = 'farm-tracker-v1.0.4';
const SHELL = ['./', 'index.html', 'manifest.json', 'assets/icon.svg', 'css/style.css', 'css/motion.css',
  'js/config.js', 'js/helpers.js', 'js/classify.js', 'js/localdb.js', 'js/sync.js', 'js/data.js', 'js/analytics.js', 'js/views.js', 'js/breeding.js', 'js/manager.js', 'js/app.js'];
const CDN = [
  'https://cdn.jsdelivr.net/npm/bootstrap-icons@1.10.5/font/bootstrap-icons.css',
  'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js',
  'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js',
  'https://cdn.jsdelivr.net/npm/html2pdf.js@0.10.1/dist/html2pdf.bundle.min.js',
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.2/dist/umd/supabase.js',
  'https://cdn.jsdelivr.net/npm/dexie@3.2.7/dist/dexie.min.js'
];
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all([...SHELL, ...CDN].map(u => c.add(u).catch(() => { })));     // one failure must not break install
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => { for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k); await self.clients.claim(); })());
});
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.hostname.endsWith('supabase.co') || u.hostname.endsWith('supabase.in')) return;   // API and storage are never cached here
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    if (u.origin === location.origin) {            // the app's own files: network first, so a new deployment or an edited config.js is used at once; cache when offline
      try {
        const res = await Promise.race([fetch(r), new Promise((_, no) => setTimeout(() => no(new Error('slow')), 4000))]);
        if (res && res.ok) c.put(r, res.clone()); return res;
      } catch (err) {
        const hit = await c.match(r); if (hit) return hit;
        if (r.mode === 'navigate') return (await c.match('index.html')) || (await c.match('./'));
        return new Response('', { status: 504, statusText: 'Offline' });
      }
    }
    const hit = await c.match(r);                  // CDN libraries and icon font: cache first, refresh in the background
    const net = fetch(r).then(res => { if (res && (res.ok || res.type === 'opaque')) c.put(r, res.clone()); return res; }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    return (await net) || new Response('', { status: 504, statusText: 'Offline' });
  })());
});
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window' }).then(l => l[0] ? l[0].focus() : self.clients.openWindow('./'))); });
