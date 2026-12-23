/* Taichung Travel Concierge v8.1 — Offline PWA Service Worker (Modular JS/CSS + Self-Healing) */
const CACHE_NAME = "rmq-travel-os-v81";
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./js/core.js",
  "./js/radar.js",
  "./js/studio.js",
  "./js/trends.js",
  "./js/atlas_journal.js",
  "./js/boot.js",
  "./atlas_data.json",
  "./travel_curation.json",
  "./travelogues.json",
  "./trends_data.json",
  "./promos.json",
  "./dashboard_data.json",
  "./price_ledger.json",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => Promise.allSettled(CORE_ASSETS.map(u => cache.add(u))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (url.hostname.includes("open-meteo.com")) {
    event.respondWith(
      fetch(req).catch(() => new Response("{}", { headers: { "Content-Type": "application/json" } }))
    );
    return;
  }

  const isSameOrigin = url.origin === self.location.origin;
  const isDataJson = isSameOrigin && url.pathname.endsWith(".json") && !url.pathname.endsWith("manifest.json");
  const isNav = req.mode === "navigate" || (isSameOrigin && (url.pathname.endsWith("/") || url.pathname.endsWith(".html")));

  if (isNav || isDataJson) {
    event.respondWith(
      fetch(req)
        .then(res => {
          if (res && res.ok) {
            const copy = res.clone();
            const cacheKey = isDataJson ? new Request(url.origin + url.pathname) : req;
            caches.open(CACHE_NAME).then(c => c.put(cacheKey, copy)).catch(() => {});
          }
          return res;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          if (isDataJson) {
            const hit = await cache.match(url.origin + url.pathname);
            if (hit) return hit;
          }
          const hit = await cache.match(req) || await cache.match("./index.html") || await cache.match("./");
          if (hit) return hit;
          return new Response("Offline", { status: 503 });
        })
    );
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME).then(async cache => {
      const cached = await cache.match(req);
      const netFetch = fetch(req).then(res => {
        if (res && (res.ok || res.type === "opaque")) {
          cache.put(req, res.clone()).catch(() => {});
        }
        return res;
      }).catch(() => cached);
      return cached || netFetch;
    })
  );
});
