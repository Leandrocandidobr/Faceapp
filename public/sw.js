/* Service worker do FacePlan Pro: abre offline e guarda o motor facial em cache. */
const VERSION = "fp-v1";
// pasta onde o app está publicado (vazia na raiz, "/Faceapp" no GitHub Pages)
const BASE = new URL(self.registration.scope).pathname.replace(/\/$/, "");
const SHELL = [BASE + "/", BASE + "/login/", BASE + "/manifest.webmanifest", BASE + "/icons/icon-192.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // páginas: rede primeiro, cache se estiver offline
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || caches.match(BASE + "/"))),
    );
    return;
  }

  // arquivos estáticos e modelo facial: cache primeiro
  if (["/_next/static/", "/mediapipe/", "/icons/", "/demo/"].some((p) => url.pathname.startsWith(BASE + p))) {
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(VERSION).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
  }
});
