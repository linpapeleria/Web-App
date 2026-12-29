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

## Carruseles, posts e historias
- En el inicio, **Carruseles, posts e historias**. Cada página es una imagen: pasás de página con ‹ ›, sumás una nueva o copiás la actual con su diseño.
- **Exportar → Guardar las imágenes** saca un PNG por página. "Armar MP4" lo saca como video.

## Checklists de contenido
- Subí un .txt, .docx o .html (por ejemplo exportado de Notion), pegá la lista o traela de un Google Doc. En HTML se respetan los títulos y lo que ya estaba tildado. Las líneas que terminan en ":" o empiezan con # son títulos. Se marcan tocando y quedan a mano en **Más** mientras editás.

## SVG
- Los SVG se suben como cualquier foto: se pasan a una imagen grande y nítida con fondo transparente, y van a la pista Encima.

## Recibir archivos de otras apps
- **Android:** el editor aparece en "Compartir" para fotos, videos y audios (el Cuaderno puede compartir sus grabaciones directo).
- **Web (misma página):** `import { mandarAlEditor } from "../editor/js/al-editor.js"; await mandarAlEditor([archivo]);` deja el archivo esperando y abre el editor, que lo suma a Archivos (y al video si hay uno abierto).

## Movimiento y efectos (estilo CapCut / Premiere / After Effects)
- **Fotogramas clave:** en Editar → Fotogramas clave, "◆ Agregar acá"; después mové el cursor y cambiá posición, tamaño, giro u opacidad (en la vista o con los deslizadores) y se guarda otro solo. Cada tramo puede ser Suave, Lineal, Acelera, Frena, Rebote o Salto. Sirve también para que una zona tapada siga algo que se mueve.
- **Animaciones:** más entradas y salidas (rebote, caer, estirar, vuelta, desenfoque, destello…), con duración, y animaciones en bucle (latido, flotar, balanceo, temblor, pulso…).
- **Curva de velocidad:** Héroe, Bala, Montaje, Saltar, Entra/Sale rápido, Acelerar, Frenar.
- **Transiciones** entre clips seguidos: fundido, por negro, destello, deslizar, empujar, zoom, barrido, círculo, persianas, desenfoque, giro.
- **Máscaras:** rectángulo, círculo, estrella, corazón, lineal o franja, con borde suave y adentro/afuera.
- **Resplandor** y **Congelar este cuadro**.
- **Fondo borroso** en Encuadre, para videos o fotos que no llenan el cuadro.
- **Estilos de subtítulos** listos (Karaoke, Lin lavanda, Impacto, Palabra en caja, Minimal, Pastel) y guardar los tuyos. La palabra que se dice puede ir en color, en caja o más grande.
- **Ritmo:** en un audio, "Marcar el ritmo" pone marcas en cada golpe; los clips se pegan a ellas y "Fotos al ritmo" cambia de foto en cada golpe.
- **Efectos guardados:** guardá las animaciones, fotogramas clave, filtro, máscara y transición de un clip como efecto, y subí o bajá paquetes .json. Trae efectos de logo listos.
- **Logo animado:** en el inicio, subí tu logo y se arma un video 1:1 con el efecto que elijas.
- **Capa de ajuste** (en Textos): cambia el color y los efectos de todo lo que está abajo; con máscara, solo una zona.
- **Al revés** para videos (el MP4 sale fluido; la vista previa va a saltos).

## Packs y recursos propios
- **Subir pack (.zip o varios)** en Archivos: suma videos, fotos, stickers, sonidos, letras y efectos de un pack. Los ordena por carpeta o nombre en Transiciones, Para poner encima, Stickers, Sonidos y Música.
- Tocar una **transición** del pack la pone en el corte más cercano al cursor; lo que va **encima** (luces, polvo) se pone con fusión Pantalla para sacar el negro.
- **Fusión** en cada video o foto: Pantalla, Multiplicar, Superponer, Luz suave y más.
- **Crear los tuyos:** en un video o foto, "Guardar como recurso" (Mi transición o Para poner encima) guarda el archivo con sus ajustes en Mis recursos. "Bajar este pack" arma un .zip con todo para guardarlo o pasarlo.
- **Letras:** en Textos se pueden subir varias juntas o un .zip.

## Color profesional (como Lumetri)
- `js/color.js`: looks incluidos y LUTs `.cube` (3D o 1D, se guardan en prefs `luts`; también entran en packs), curvas (Todo, Rojo, Verde, Azul), ruedas de sombras, medios y luces, y medidores (histograma, forma de onda, vectorscopio). Se aplica con WebGL; sin WebGL, con la CPU. Orden: LUT → curvas → ruedas. Va en `clip.grade` (también en capas de ajuste y grupos).

## Movimiento, texto y edición fina
- Sacudida suave (`clip.sacudida`), desenfoque de movimiento (`clip.desenfoqueMov`, promedia tomas), profundidad (`clip.profundidad`) con cámara 2.5D del proyecto (`proyecto.camara`).
- Animación de letras (`clip.animTexto`: de a letra, palabra o renglón; al entrar, al salir y en bucle) y texto que recorta el video (`clip.recorte`: mostrar o agujero).
- Seguir movimiento: busca la zona del clip en el video de abajo y guarda fotogramas clave (15 por segundo).
- Borrar y juntar (ripple), Bajar con la voz (`clip.bajarConVoz`, ducking al exportar y en la vista previa) y grupos (`tipo: "grupo"` con `capas`, como una secuencia anidada).

## Abrir proyectos de Adobe y Lottie
- `js/adobe.js`: After Effects `.aep` (contenedor RIFX: composiciones, capas, tiempos, archivos usados, sólidos, textos, precomposiciones como grupos y fotogramas de posición, ancla, tamaño, giro y opacidad), Premiere `.prproj` (XML comprimido) y XML de Final Cut (xmeml). Formas, efectos, máscaras, expresiones, padres, cámaras y luces no se traen: la app lo dice al abrir. La lectura de `.aep` sigue el formato de lectores abiertos (aep-reader, aftereffects-aep-parser) y falta probarla con más archivos reales.
- `js/lottie.js` + `vendor/lottie_canvas.min.js` (lottie-web 5.13, MIT): animaciones Lottie (Bodymovin) como clip, enteras o separadas en capas (`clip.soloCapas`).
- Los archivos que usa el proyecto se buscan por nombre en la biblioteca; los que faltan se pueden subir en el momento.
