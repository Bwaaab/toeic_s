// 경량 PWA 서비스 워커 (안드로이드 원탭 설치 지원, 항상 최신 네트워크 우선)
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  event.respondWith(fetch(event.request));
});
