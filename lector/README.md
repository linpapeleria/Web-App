# Cuaderno Todo en Uno · Lin Papelería Digital

Lector y editor de PDF gratuito, pensado como cuaderno digital para la Agenda Todo en Uno.
Es una PWA: funciona sin internet y guarda todo en el dispositivo (IndexedDB).

- Motor de PDF: [PDF.js](https://mozilla.github.io/pdf.js/) 6.5 (Apache-2.0), en `vendor/pdfjs/`.
- Operaciones de páginas: [pdf-lib](https://pdf-lib.js.org/) 1.17 (MIT), en `vendor/`.
- Fuentes: Fraunces, DM Sans y Caveat (SIL OFL), en `vendor/fonts/`.

Archivos propios: `index.html`, `css/app.css`, `js/app.js` (interfaz), `js/store.js` (guardado),
`js/sync.js` + `js/sync-config.js` (sincronizar con el Google Drive de cada persona),
`js/pages.js` + `js/pages-worker.js` (insertar, duplicar, girar, mover y borrar páginas), `sw.js` (modo sin internet).

Para publicar en Play Store más adelante: empaquetar esta carpeta con Capacitor o como TWA (Bubblewrap).

## Sincronizar con Google Drive

Cada persona entra con su cuenta de Google y sus cuadernos se guardan en **su** Drive, en la carpeta
"Cuaderno Todo en Uno" (permiso `drive.file`: la app solo ve los archivos que ella misma crea).
No hay servidor propio: el navegador habla directo con Google.

- Por cada cuaderno quedan dos archivos: el PDF y una ficha `.json` (nombre, marcadores, portada, revisión).
- Si cambió solo un lado, se sube o se baja. Si cambiaron los dos, la app pregunta: guardar las dos, la de este dispositivo o la de Drive.
- Los PDF se suben con subida reanudable (de a 8 MB), así una agenda de 20 MB aguanta cortes de conexión.
- Borrar un cuaderno lo manda a la papelera de Drive (30 días) y desaparece de los otros dispositivos.
- El ID de cliente va en `js/sync-config.js`. Mientras esté vacío, el menú muestra "muy pronto".
  En Google Cloud, el origen autorizado del cliente debe ser `https://linpapeleria.github.io`.
