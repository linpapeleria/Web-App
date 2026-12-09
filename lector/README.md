# Cuaderno Todo en Uno · Lin Papelería Digital

Lector y editor de PDF gratuito, pensado como cuaderno digital para la Agenda Todo en Uno.
Es una PWA: funciona sin internet y guarda todo en el dispositivo (IndexedDB).

- Motor de PDF: [PDF.js](https://mozilla.github.io/pdf.js/) 6.5 (Apache-2.0), en `vendor/pdfjs/`.
- Operaciones de páginas: [pdf-lib](https://pdf-lib.js.org/) 1.17 (MIT), en `vendor/`.
- Fuentes: Fraunces, DM Sans y Caveat (SIL OFL), en `vendor/fonts/`.

Archivos propios: `index.html`, `css/app.css`, `js/app.js` (interfaz), `js/store.js` (guardado),
`js/pages.js` + `js/pages-worker.js` (insertar, duplicar, girar, mover y borrar páginas), `sw.js` (modo sin internet).

Para publicar en Play Store más adelante: empaquetar esta carpeta con Capacitor o como TWA (Bubblewrap).
