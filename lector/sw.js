// Funciona sin internet: guarda la app en el dispositivo la primera vez que se abre.
const VERSION = "cuaderno-v216";
const CORE = [
  "./", "index.html", "css/app.css", "js/app.js", "js/estrella.js", "js/cmyk.js", "js/store.js", "js/backup.js", "js/photo.js", "js/curl.js", "js/decorar.js", "js/theme.js", "js/secciones.js", "js/sync.js", "js/sync-config.js", "js/pages.js", "js/pages-worker.js", "js/letras.js", "js/recorte.js", "js/marcos.js", "js/flipbook.js", "vendor/mp4-muxer.mjs", "vendor/webm-muxer.mjs", "js/escanear.js", "js/buscar-imagenes.js", "js/liquido.js", "js/textopdf.js", "vendor/fontkit.esm.js", "js/enlaces.js", "vendor/qrcode.mjs", "vendor/jsQR.js",
  "manifest.webmanifest", "manifest-lite.webmanifest", "js/edition.js", "icons/estrella_lin.svg", "icons/logo_cuaderno.svg", "icons/icon-192.png", "icons/logo_lite.svg", "icons/lite-icon-192.png", "icons/icon-512.png", "icons/pdf-file-256.png", "icons/pdf-file-48.png",
  "vendor/pdfjs/pdf.min.mjs", "vendor/pdfjs/pdf.worker.min.mjs", "vendor/pdfjs/pdf_viewer.mjs", "vendor/pdfjs/pdf_viewer.css",
  "vendor/pdf-lib.esm.min.js",
  "vendor/fonts/fraunces-latin-500-normal.woff2", "vendor/fonts/fraunces-latin-600-normal.woff2", "vendor/fonts/fraunces-latin-700-normal.woff2",
  "vendor/fonts/dm-sans-latin-400-normal.woff2", "vendor/fonts/dm-sans-latin-500-normal.woff2", "vendor/fonts/dm-sans-latin-700-normal.woff2",
  "vendor/fonts/caveat-latin-500-normal.woff2", "vendor/fonts/caveat-latin-700-normal.woff2",
  "vendor/fonts/pacifico-latin-400-normal.woff2", "vendor/fonts/patrick-hand-latin-400-normal.woff2", "vendor/fonts/amatic-sc-latin-700-normal.woff2", "vendor/fonts/playfair-display-latin-700-normal.woff2", "vendor/fonts/dancing-script-latin-700-normal.woff2", "vendor/fonts/nunito-latin-600-normal.woff2", "vendor/fonts/arimo-latin-400-normal.woff2", "vendor/fonts/tinos-latin-400-normal.woff2", "vendor/fonts/eb-garamond-latin-500-normal.woff2", "vendor/fonts/lato-latin-400-normal.woff2", "vendor/fonts/montserrat-latin-500-normal.woff2", "vendor/fonts/poppins-latin-500-normal.woff2", "vendor/fonts/roboto-latin-400-normal.woff2", "vendor/fonts/jost-latin-500-normal.woff2", "stickers/stickers.json", "sonidos/pasar-hoja.mp3", "stickers/estrella.png", "stickers/corazon.png", "stickers/hecho.png", "stickers/importante.png", "stickers/nota.png", "stickers/cinta.png", "stickers/flor.png", "stickers/flecha.png", "stickers/bien.png", "stickers/ojo.png",
];
self.addEventListener("install", e => {
  // cache: "reload" baja cada archivo de nuevo: sin eso podía quedar mezclada una versión vieja con una nueva
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  // la página y sus archivos salen siempre de la misma versión guardada: antes la página llegaba nueva
  // de internet y los archivos viejos del celu, y a veces solo se veía el título hasta recargar.
  // Las versiones nuevas llegan con este archivo (sw.js) y la página se recarga sola una vez.
  if (e.request.mode === "navigate") {
    e.respondWith(caches.open(VERSION).then(c => c.match("index.html", { ignoreSearch: true }).then(hit => hit || c.match("./", { ignoreSearch: true })))
      .then(hit => hit || fetch(e.request)));
    return;
  }
  e.respondWith(caches.open(VERSION).then(c => c.match(e.request, { ignoreSearch: true })).then(hit => hit || fetch(e.request).then(r => {
    if (r.ok) { const cp = r.clone(); caches.open(VERSION).then(c => c.put(e.request, cp)); }
    return r;
  })));
});
