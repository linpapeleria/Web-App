// Tus dibujos guardados en el aparato (sin internet): foto o lienzo, con su checklist.

let _db;
function db() {
  return _db ||= new Promise((ok, mal) => {
    const r = indexedDB.open("dibujo-todo-en-uno", 1);
    r.onupgradeneeded = () => { const s = r.result.createObjectStore("dibujos", { keyPath: "id" }); s.createIndex("ej", "ej"); };
    r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error);
  });
}
async function tx(modo, fn) {
  const d = await db();
  return new Promise((ok, mal) => { const t = d.transaction("dibujos", modo); const r = fn(t.objectStore("dibujos")); t.oncomplete = () => ok(r?.result); t.onerror = () => mal(t.error); });
}
export const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
/** Todos, del más viejo al más nuevo. */
export const listar = async () => ((await tx("readonly", (s) => s.getAll())) || []).sort((a, b) => a.fecha - b.fecha);
export const deEjercicio = async (ej) => ((await tx("readonly", (s) => s.index("ej").getAll(ej))) || []).sort((a, b) => a.fecha - b.fecha);
export const leer = (id) => tx("readonly", (s) => s.get(id));
export const guardar = (d) => tx("readwrite", (s) => s.put(d));
export const borrar = (id) => tx("readwrite", (s) => s.delete(id));

/** Cuántos dibujos hay de cada ejercicio. */
export async function cuentas() {
  const c = {};
  for (const d of await listar()) c[d.ej] = (c[d.ej] || 0) + 1;
  return c;
}

/* ---------- imágenes ---------- */
/** Achica una imagen (foto del celu) para que no ocupe tanto. */
export async function achicar(archivo, lado = 1600, calidad = 0.86) {
  const img = await cargarImagen(archivo);
  const k = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement("canvas");
  c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
  URL.revokeObjectURL(img.src);
  return new Promise((ok) => c.toBlob(ok, "image/jpeg", calidad));
}
export function cargarImagen(blob) {
  return new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => mal(new Error("No pude abrir la imagen")); i.src = URL.createObjectURL(blob); });
}

/* ---------- copia de seguridad ---------- */
const aDataURL = (b) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); });
const deDataURL = async (u) => (await fetch(u)).blob();
export async function armarCopia() {
  const out = [];
  for (const d of await listar()) out.push({ ...d, img: d.img ? await aDataURL(d.img) : null, ref: d.ref ? await aDataURL(d.ref) : null });
  return new Blob([JSON.stringify({ app: "dibujo-todo-en-uno", v: 1, dibujos: out })], { type: "application/json" });
}
export async function abrirCopia(archivo) {
  const j = JSON.parse(await archivo.text());
  if (j.app !== "dibujo-todo-en-uno" || !Array.isArray(j.dibujos)) throw new Error("Ese archivo no es una copia de Dibujo");
  let n = 0;
  for (const d of j.dibujos) {
    if (!d.id || !d.ej) continue;
    await guardar({ ...d, img: d.img ? await deDataURL(d.img) : null, ref: d.ref ? await deDataURL(d.ref) : null }); n++;
  }
  return n;
}

/* ---------- puntajes de Entrená el ojo ---------- */
export function puntajes(juego) { try { return JSON.parse(localStorage.getItem("ojo-" + juego) || "[]"); } catch { return []; } }
export function sumarPuntaje(juego, err) { const p = puntajes(juego); p.push({ fecha: Date.now(), err }); localStorage.setItem("ojo-" + juego, JSON.stringify(p.slice(-30))); }
