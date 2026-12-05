/* Сервис-воркер приложения «Слайдер»: быстрый запуск и работа страниц при плохом интернете.
 * Страницы — сначала из сети (всегда свежие), при ошибке — из кэша. Скрипты, стили, иконки — из кэша с обновлением в фоне.
 * Запросы к Supabase, Telegram, hCaptcha и другим сайтам не кэшируются. */
const CACHE = 'slider-v5';
const CORE = ['./', './index.html', './prompts.html', './account.html', './rules.html', './css/site.css', './js/config.js', './js/i18n-dict.js', './js/i18n.js', './js/auth.js', './js/site.js', './js/anim.js', './js/wizard-data.js', './js/wizard.js', './js/account.js', './js/game.js', './js/vendor/supabase-2.45.4.min.js', './icons/icon-192.png', './img/tg-qr.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;          // чужие сайты — без кэша
  if (url.pathname.endsWith('/admin.html')) return;      // админку не кэшируем
  if (req.mode === 'navigate' || req.destination === 'document') {
    e.respondWith(fetch(req).then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); return res; })
      .catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('./index.html'))));
    return;
  }
  e.respondWith(caches.match(req).then(cached => {
    const net = fetch(req).then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return res; }).catch(() => cached);
    return cached || net;
  }));
});
