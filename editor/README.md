# Editor Todo en Uno · Lin Papelería Digital

Editor de video para celu y compu. Funciona en el navegador y guarda todo en el dispositivo (IndexedDB).
También se arma como app de Android (`apps-android/editor/`), que además trae fotos y videos de un link de MercadoLibre
y recibe links y archivos desde "Compartir".

- `js/main.js`: pantallas y controles. `js/linea.js`: línea de tiempo. `js/render.js`: dibuja cada cuadro (filtros, textos, subtítulos).
- `js/subs.js`: subtítulos acomodados según las pausas de la voz (sin IA). `js/audio.js`: mezcla y velocidad sin cambiar el tono.
- `js/exportar.js`: arma el MP4 en el mismo dispositivo (WebCodecs). `js/traer.js` + `js/nativo.js`: lo propio de la app de Android.

De terceros: [mp4-muxer](https://github.com/Vanilagy/mp4-muxer) (MIT), [mux.js](https://github.com/videojs/mux.js) (Apache-2.0) y letras con licencia SIL OFL en `vendor/fonts/`.

## Plantillas y tanda
- En **Más → Guardar como plantilla** guardás un proyecto armado (textos, música, estilo de subtítulos).
- En el inicio, **Armar muchos videos de una vez**: pegás los guiones separados por `---`, la primera línea es el título (y el precio después de `|`), subís las voces en orden y las fotos de cada video. Arma un proyecto por guion, con los subtítulos acomodados a cada voz, y **Exportar todos** los guarda juntos.
- En los textos de la plantilla podés usar `{titulo}`, `{precio}` y `{n}`.
