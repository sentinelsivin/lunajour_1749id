/* Сначала сеть, поэтому обновления видны сразу. Без интернета отдаём последнюю копию.
   no-cache сверяет файлы с сервером: иначе браузер смешает новую страницу со старыми скриптами. */
const CACHE = 'lunajour-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

/* «Поделиться» из галереи телефона (share_target в manifest): файлы приходят POST-запросом на ./share.
   Кладём их в отдельный кэш и открываем приложение; оно заберёт файлы и удалит их оттуда. */
const SHARE = 'lunajour-share';
async function takeShare(request) {
  try {
    const data = await request.formData();
    const files = data.getAll('media').filter((f) => f && typeof f !== 'string' && f.size);
    const cache = await caches.open(SHARE);
    for (const k of await cache.keys()) await cache.delete(k);
    await Promise.all(files.map((f, i) => cache.put(new URL(`shared/${i}`, self.registration.scope).href,
      new Response(f, { headers: { 'Content-Type': f.type || 'application/octet-stream', 'X-Name': encodeURIComponent(f.name || `shared-${i}`) } }))));
    return Response.redirect(new URL(`./?shared=${files.length}`, self.registration.scope).href, 303);
  } catch {
    return Response.redirect(new URL('./', self.registration.scope).href, 303);
  }
}

self.addEventListener('fetch', (e) => {
  if (e.request.method === 'POST' && new URL(e.request.url).pathname.endsWith('/share')) {
    e.respondWith(takeShare(e.request));
    return;
  }
  if (e.request.method !== 'GET') return;
  /* чужие сайты (библиотека и модель субтитров) кэширует сама библиотека: второй копии не нужно */
  if (new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request))
  );
});
