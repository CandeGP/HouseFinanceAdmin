// Permite abrir la app sin conexión: con red siempre manda lo más nuevo y, sin red, se usa lo ya visitado.
// Solo toca peticiones GET del mismo origen; Supabase (otro origen) nunca pasa por aquí.
const CACHE = "shell-v1";

// Pantallas principales: sin red se abren aunque no se hayan visitado antes en este dispositivo.
const PRECACHE = ["/", "/gasto", "/gastos", "/efectivo", "/meses", "/tarjetas", "/cuenta", "/metas"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => Promise.allSettled(PRECACHE.map((path) => cache.add(path))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  // Nada del inicio de sesión (código de Google en la URL) se guarda.
  if (url.searchParams.has("code") || url.pathname.startsWith("/auth")) return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(async () => (await caches.match(request)) ?? (request.mode === "navigate" ? await caches.match("/") : undefined) ?? Response.error()),
  );
});
