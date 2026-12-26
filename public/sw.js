// Round 8 service worker: repeat visits reuse the exact same assets.
// Cache name carries the scene version — bump with SCENE_V/index.html so an
// update can never serve a stale room. Code: stale-while-revalidate (fresh
// copy fetched in background). Immutable external room assets + images:
// cache-first. HTML: network-first. Videos: never cached (large, streamed).
const CACHE = "ayush-room-20261226r8b";
self.addEventListener("install", (e) => { self.skipWaiting(); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) =>
    Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
  ).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (/\.mp4$/i.test(url.pathname)) return;
  const external = url.hostname.endsWith("berlin-monitor-scene.pages.dev");
  const code = /\.(js|css|svg|html)$/i.test(url.pathname);
  if (req.mode === "navigate") {
    e.respondWith(fetch(req).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(req, copy));
      return res;
    }).catch(() => caches.match(req)));
    return;
  }
  if (external || (!code && url.origin === self.location.origin)) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok || res.type === "opaque") {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
      }
      return res;
    })));
    return;
  }
  if (code && url.origin === self.location.origin) {
    e.respondWith(caches.match(req).then((hit) => {
      const net = fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      }).catch(() => hit);
      return hit || net;
    }));
  }
});
