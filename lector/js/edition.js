// Dos versiones con el mismo código: la completa y la lite (para las clientas de la agenda).
// La lite se abre con ?lite en la dirección (o la app del celu la marca con CUADERNO_LITE).
// En la lite, lo avanzado directamente no aparece: nada bloqueado ni avisos.
// En la web publicada se abre siempre la Lite; la completa va en sus apps (y en la web solo con ?completa, para las pruebas de Lin).
export const ON_WEB = (() => { try { return /(^|\.)github\.io$/.test(location.hostname); } catch { return false; } })();
export const LITE = (() => {
  try {
    if (globalThis.CUADERNO_LITE) return true;
    const q = new URLSearchParams(location.search);
    if (q.has("lite")) return true;
    return ON_WEB && !q.has("completa");
  } catch { return false; }
})();
if (LITE) document.documentElement.classList.add("lite");
/** Lo que no va en la lite, por el texto del ítem del menú. */
export const LITE_OFF = new Set([
  // biblioteca
  "Mover a estantería", "Etiquetas", "Quitar candado", "Poner candado", "Portada y hojas", "Pantalla",
  "Abrir siempre en…", "Letra al tipear", "Sin estantería", "Nueva estantería…", "Quitar estantería",
  // ajustes
  "Mis letras", "Biblioteca siempre en vertical", "Girar a horizontal en Revista o libro", "Mis marcas de agua", "Marca de agua a un PDF",
  "Escanear documentos", "Código QR",
  // insertar
  "Buscar en internet", "Imagen de internet", "Marcos", "Audio", "Video", "Tarjeta de estudio", "Forma", "Mis formas",
  "Bloques", "Cinta", "Poner un video", "Editar como imagen",
  // menú del cuaderno
  // vistas: solo Continua y Página por página
  "Revista o libro", "Doble página", "Revista o libro en modo lectura",
  "Reglas, guías y márgenes", "Leer en voz alta", "Repasar tarjetas", "Traducir", "Orientación y tamaño", "Recortar márgenes",
  // hojas
  "Contratapa", "Separar en un cuaderno nuevo", "Volver a mostrar el sangrado", "Recortar el sangrado",
  // exportar
  "Cuadernillo para imprimir", "Para imprenta", "Esta hoja como imagen", "Flipbook", "Video pasando las hojas", "Grabar recorrido",
  "Ponerle una marca a un PDF",
]);
/** En la lite devuelve null (no se muestra). */
export const pro = x => LITE ? null : x;
