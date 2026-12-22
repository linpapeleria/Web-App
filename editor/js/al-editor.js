// Mandar archivos al Editor Todo en Uno desde otra app de la misma página (linpapeleria.github.io/Web-App).
// Uso desde el Cuaderno:  import { mandarAlEditor } from "../editor/js/al-editor.js";
//                         await mandarAlEditor([archivoMp4]);   // abre el editor y lo suma a Archivos
// En las apps de Android no hace falta: el editor aparece en "Compartir" para fotos, videos y audios.
const BASE = "editor-recibir", STORE = "archivos";
function abrirDb() {
  return new Promise((ok, mal) => {
    const r = indexedDB.open(BASE, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "id" });
    r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error);
  });
}
/** Deja los archivos esperando y abre el editor (en otra pestaña si se puede). */
export async function mandarAlEditor(archivos, { abrir = true } = {}) {
  const db = await abrirDb();
  await new Promise((ok, mal) => {
    const tx = db.transaction(STORE, "readwrite"), s = tx.objectStore(STORE);
    for (const f of archivos) s.put({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), nombre: f.name || "grabacion", tipo: f.type || "", blob: f, creado: Date.now() });
    tx.oncomplete = ok; tx.onerror = () => mal(tx.error);
  });
  db.close();
  try { new BroadcastChannel(BASE).postMessage("nuevo"); } catch {}
  if (abrir) {
    const url = new URL("../?recibir=1", import.meta.url).href; // .../Web-App/editor/?recibir=1
    if (!window.open(url, "_blank")) location.href = url;
  }
}
/** Lo usa el editor: saca los archivos que esperan y los borra de la espera. */
export async function tomarPendientes() {
  if (!window.indexedDB) return [];
  const db = await abrirDb();
  const filas = await new Promise((ok, mal) => {
    const tx = db.transaction(STORE, "readwrite"), s = tx.objectStore(STORE), r = s.getAll();
    r.onsuccess = () => { s.clear(); ok(r.result || []); }; r.onerror = () => mal(r.error);
  });
  db.close();
  return filas.sort((a, b) => a.creado - b.creado).map(f => f.blob instanceof File ? f.blob : new File([f.blob], f.nombre, { type: f.tipo || f.blob.type }));
}
