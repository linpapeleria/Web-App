# Cuaderno Todo en Uno para Windows

Es la misma app de la web (`lector/`), guardada adentro de un programa de Windows con Electron.

- `node apps-desktop/preparar.mjs` copia `lector/`, `editor/` e `icons/` a `apps-desktop/cuaderno/www`.
- El instalador lo arma GitHub solo (Actions > "Armar el instalador de Windows") cada vez que cambia la app.
  Se baja desde la última ejecución > Artifacts > `Cuaderno-Todo-en-Uno-Windows`.
- Al instalarlo queda en "Abrir con" para los PDF; con doble clic en un PDF se abre en el Cuaderno.
- El instalador no está firmado: Windows puede mostrar "Windows protegió tu PC". Se sigue con "Más información" > "Ejecutar de todas formas".
