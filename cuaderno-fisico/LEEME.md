# Arma tu cuaderno

Web para que tus clientas armen su cuaderno anillado impreso: tamaño, anillado, tapas, portada y hojas.
Al final te mandan el pedido por WhatsApp, con un link que abre su diseño tal cual.

Link: https://linpapeleria.github.io/Web-App/cuaderno-fisico/

## Precios, tamaños, anillados y colores

Abrí `ajustes.js`. Ahí están el número de WhatsApp, los precios (mientras estén en 0 no se muestra precio),
los tamaños, los anillados, los colores del anillado, las tapas y el mínimo y máximo de hojas.

## Cuando te llega un pedido

Abrí el link "Mi diseño" del mensaje: se carga lo que eligió la clienta. Tocá **Descargar para imprimir**
y bajás un PDF con la tapa, las hojas (con margen del lado del anillado), los separadores y la contratapa.
Cada página mide el tamaño elegido; con "Con sangrado" suma 3 mm por lado (el corte va marcado como TrimBox).
Las tapas salen a 300 dpi. En doble faz, el dorso de cada hoja lleva el margen del otro lado, para que coincidan al anillar.
Si subió una imagen o stickers propios, te los manda aparte por WhatsApp: los podés subir vos en la misma web.

Las hojas salen de las mismas plantillas del Cuaderno Todo en Uno (`lector/js/pages.js`), y los stickers
y diseños de portada son los de `lector/stickers` y `lector/portadas`.
