# Cuaderno Todo en Uno para Windows

Es la misma app de la web (`lector/`), guardada adentro de un programa de Windows con Electron.

- `node apps-desktop/preparar.mjs` copia `lector/`, `editor/` e `icons/` a `apps-desktop/cuaderno/www`.
- El instalador lo arma GitHub solo (Actions > "Armar el instalador de Windows") cada vez que cambia la app.
  Se baja desde la última ejecución > Artifacts > `Cuaderno-Todo-en-Uno-Windows`.
- Al instalarlo queda en "Abrir con" para los PDF; con doble clic en un PDF se abre en el Cuaderno.
- El instalador no está firmado: Windows puede mostrar "Windows protegió tu PC". Se sigue con "Más información" > "Ejecutar de todas formas".

# Letras Todo en Uno para Windows

La misma app de la web (`letras/`), adentro de un programa de Windows con Electron (`apps-desktop/letras`).

- `node apps-desktop/letras/preparar.mjs` copia `letras/` a `apps-desktop/letras/www`.
- El instalador lo arma GitHub solo (Actions > "Armar el instalador de Windows de Letras") cada vez que cambia la app.
  Se baja desde la última ejecución > Artifacts > `Letras-Todo-en-Uno-Windows`.
- El lápiz de la tableta con presión llega por Windows Ink, igual que en Chrome.

# Editor Todo en Uno para Windows

- `node apps-desktop/preparar-editor.mjs` copia `editor/` e `icons/` a `apps-desktop/editor/www`.
- El instalador lo arma GitHub (Actions > "Armar el instalador de Windows del Editor") cada vez que cambia el editor. Se baja desde la última ejecución > Artifacts > `Editor-Todo-en-Uno-Windows`.
- Queda en "Abrir con" para videos; también se le pueden arrastrar fotos, audios y packs .zip abriéndolos con el programa.
- Los botones de Gemini, Adobe Podcast, Reddit y el navegador abren el navegador de la PC.

# Dibujo Todo en Uno para Windows

La misma app de la web (`dibujo/`), en `apps-desktop/dibujo`. GitHub arma el instalador solo
(Actions > "Armar el instalador de Windows de Dibujo") cada vez que cambia la app.
Se baja desde la última ejecución > Artifacts > `Dibujo-Todo-en-Uno-Windows`.

# PDF Todo en Uno para Windows

La misma app de la web (`campos/`), en `apps-desktop/campos`. GitHub arma el instalador solo
(Actions > "Armar el instalador de Windows de PDF Todo en Uno") cada vez que cambia la app.
Se baja desde la última ejecución > Artifacts > `PDF-Todo-en-Uno-Windows`.

# Guiones Todo en Uno para Windows

La misma app de la web (`guiones/`), en `apps-desktop/guiones`. GitHub arma el instalador a pedido
(Actions > "Armar el instalador de Windows de Guiones Todo en Uno") y lo deja con link directo:
https://github.com/linpapeleria/Web-App/releases/download/guiones-windows/Guiones-Todo-en-Uno-Instalador.exe
