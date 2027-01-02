# Apps de Android

Las apps de Android que envuelven lo que ya está publicado en la web:

- **cuaderno/**: Cuaderno Todo en Uno (la carpeta `lector/`).
- **editor/**: Editor Todo en Uno (la carpeta `editor/`). Además recibe links y archivos desde "Compartir" (por ejemplo un producto de MercadoLibre).
- **letras/**: Letras Todo en Uno (la carpeta `letras/`), para armar tus tipografías.
- **dibujo/**: Dibujo Todo en Uno (la carpeta `dibujo/`), para aprender a dibujar mirando.
- **campos/**: PDF Todo en Uno (la carpeta `campos/`), para poner campos, casillas, fotos y links en los PDF.
- **calcar/**: Calcar Todo en Uno (la carpeta `calcar/`), para calcar dibujos con la cámara. Recibe imágenes y links desde "Compartir" (por ejemplo desde Pinterest).
- **agenda/**: App web Todo en Uno (el `index.html` de la raíz, con el Cuaderno adentro para que "Ir a la agenda" funcione sin internet).
- **teclado/**: Teclado Todo en Uno, un teclado de Android propio (código nativo, no usa la web). Su .apk lo arma "Armar el teclado" en Actions.

No hace falta tocar nada acá cuando cambia la web: cada vez que se sube un cambio a `lector/`, `editor/`, `letras/`, `dibujo/`, `campos/`, `index.html` o `icons/`, GitHub arma los `.apk` solos (pestaña **Actions** > "Armar los .apk" > la última ejecución > **Artifacts**).

`preparar.mjs` copia la web a la carpeta `www` de cada app y le hace tres ajustes al Cuaderno para Android: guardar y compartir con el menú de Android, sin "Imprimir" y sin modo sin internet del navegador (la app ya trae todo adentro).

Son versiones de prueba (debug): sirven para instalar a mano en el celular, no para subir a Play Store.

Guiones Todo en Uno (`apps-android/guiones`, appId com.linpapeleria.guiones) queda con link directo: https://github.com/linpapeleria/Web-App/releases/download/guiones-apk/Guiones-Todo-en-Uno.apk
