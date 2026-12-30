const CACHE = "bayna-public-3f62a670b23c";
const ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./manifest.webmanifest",
  "./icon.svg",
  "./data/bundle.json", "./i18n/ar.json", "./i18n/locales.json", "./maps/ancient-north-africa.svg", "./maps/islamic-west-emirates.svg", "./maps/saadian-morocco.svg", "./maps/morocco-19c-pressures.svg", "./maps/morocco-resistance-1912-1956.svg"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(fetch(e.request).then((res) => {
    if (res.ok) {
      const clone = res.clone();
      e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, clone)));
    }
    return res;
  }).catch(() => caches.match(e.request)));
});
