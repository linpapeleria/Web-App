// Guarda en el celu las imágenes que se usaron, para volver a abrirlas sin buscarlas otra vez.
const NOMBRE = "calcar", VERSION = 1, TABLA = "imagenes", MAXIMO = 40;

let abierta;
function abrir() {
  if (abierta) return abierta;
  abierta = new Promise((ok, mal) => {
    const r = indexedDB.open(NOMBRE, VERSION);
    r.onupgradeneeded = () => r.result.createObjectStore(TABLA, { keyPath: "id" });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => mal(r.error);
  });
  return abierta;
}
async function tabla(modo) { return (await abrir()).transaction(TABLA, modo).objectStore(TABLA); }
const esperar = (r) => new Promise((ok, mal) => { r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); });

export async function todas() {
  try {
    const lista = await esperar((await tabla("readonly")).getAll());
    return lista.sort((a, b) => b.usada - a.usada);
  } catch { return []; }
}
export async function leer(id) { try { return await esperar((await tabla("readonly")).get(id)); } catch { return null; } }
export async function guardar(reg) {
  try {
    await esperar((await tabla("readwrite")).put(reg));
    const lista = await todas();
    for (const viejo of lista.slice(MAXIMO)) await borrar(viejo.id);
  } catch {}
}
export async function borrar(id) { try { await esperar((await tabla("readwrite")).delete(id)); } catch {} }

/** Miniatura chica para la lista de inicio. */
export async function miniatura(blob) {
  const bmp = await cargarImagen(blob);
  const lado = 320, k = Math.min(1, lado / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  return await new Promise((ok) => c.toBlob((b) => ok(b), "image/jpeg", 0.8));
}

export function cargarImagen(blob) {
  return new Promise((ok, mal) => {
    const url = URL.createObjectURL(blob), img = new Image();
    img.onload = () => { ok(img); setTimeout(() => URL.revokeObjectURL(url), 1000); };
    img.onerror = () => { URL.revokeObjectURL(url); mal(new Error("imagen")); };
    img.src = url;
  });
}
