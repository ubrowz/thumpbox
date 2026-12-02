// Keeps Thumpbox working when nothing serves it: installed as an app from the local server, it opens without that server
// (and without internet). When the server runs, every request goes to it first, so a new version arrives on the next
// load; the copy is kept. Otherwise the kept copy is used.
const CACHE = "thumpbox-v1";
const FILES = ["./", "index.html", "manifest.webmanifest",
               "icons/favicon.svg", "icons/favicon-32.png", "icons/icon-180.png", "icons/icon-192.png",
               "icons/icon-512.png", "icons/icon-maskable-512.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith("thumpbox-") && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req).then(res => {
      if (res.ok){ const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(hit => hit || caches.match("index.html")))
  );
});
