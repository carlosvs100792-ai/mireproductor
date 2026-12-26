/**
 * Service Worker: guarda la app en el iPhone para que abra sin conexión.
 * La música no pasa por aquí: vive en IndexedDB.
 *
 * AL MODIFICAR CUALQUIER ARCHIVO, cambia VERSION. Es lo que avisa al iPhone de que
 * hay una versión nueva. Si añades un archivo, inclúyelo también en la lista.
 */
const VERSION = "2026-12-25.1";
const CACHE = "mireproductor-" + VERSION;
const ARCHIVOS = [
  "index.html", "manifest.webmanifest", "css/estilos.css",
  "js/app.js", "js/bd.js", "js/biblioteca.js", "js/caratulas.js", "js/catalogo.js", "js/cola.js",
  "js/metadatos.js", "js/pantalla-reproductor.js", "js/playlists.js", "js/reproductor.js",
  "js/ui.js", "js/util.js", "js/vistas.js", "js/zip.js",
  "iconos/icono-192.png", "iconos/icono-512.png", "iconos/apple-touch-icon.png",
];

// Todo o nada: si falta un archivo, la versión nueva no se instala y sigue la anterior.
self.addEventListener("install", evento => {
  evento.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS.map(a => new Request(a, { cache: "reload" })))));
});

self.addEventListener("activate", evento => {
  evento.waitUntil((async () => {
    for (const nombre of await caches.keys()) {
      if (nombre.startsWith("mireproductor-") && nombre !== CACHE) await caches.delete(nombre);
    }
    await self.clients.claim();
  })());
});

// La versión nueva espera a que el usuario toque "Actualizar", para no cortar la música.
self.addEventListener("message", evento => { if (evento.data === "activar") self.skipWaiting(); });

self.addEventListener("fetch", evento => {
  const { request } = evento;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  evento.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const guardado = await cache.match(request.mode === "navigate" ? "index.html" : request, { ignoreSearch: true });
    return guardado ?? fetch(request);
  })());
});
