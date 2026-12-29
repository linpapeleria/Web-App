# PDF Todo en Uno

Para poner campos interactivos en tus PDF, arreglar los que no andan y editar links. Sin internet y sin IA.

- **Campos**: texto (con letra, tamaño, color, varias líneas, cuadritos), casillas, opciones en grupo, listas y lugares para fotos.
- **Casillas con forma**: se rellenan con tilde, corazón, estrella, flor y más, o con un símbolo de ZapfDingbats (la tecla de cada uno, como en la agenda: 4 tilde, l círculo, N estrella, u rombo). Se puede mostrar el contorno.
- **Fotos**: botón `foto_<forma>_…` que el Cuaderno rellena con una foto (recto, redondeado, círculo, corazón, arco).
- **Revisar**: busca campos que no se ven, sin nombre, repetidos, ocultos, bloqueados, fuera de la hoja, formularios XFA y links rotos, y los arregla.
- **Links**: a una web, a otra hoja o a un mail.
- **Diseño**: tocar cualquier cosa dibujada en la hoja (texto, forma, imagen, ícono) para moverla, agrandarla, borrarla, cambiarle el color o reemplazarla por algo subido. Arrastrar en un lugar vacío elige varias cosas juntas, como un botón, y los campos y links de encima se mueven con ellas. Los textos se editan con su letra si tiene todas las letras; si no, con otra o con una letra subida.
- **Subidos**: SVG (quedan vectoriales), PNG, JPG y letras TTF u OTF, guardados en el aparato para usar en cualquier PDF.
- **Links a otra hoja**: se elige viendo las hojas en miniatura.
- **Probar**: escribir, marcar y tocar links sin cambiar el PDF.
- Todo se puede deshacer. Lo que estás armando queda guardado en el aparato.

Al guardar, el formulario se arma de nuevo; los campos que no se tocaron conservan su dibujo original.

Librerías incluidas: pdf.js (Apache 2.0), pdf-lib (MIT) y fontkit (MIT), en `vendor/`.
