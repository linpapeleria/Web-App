// Lo que estás armando queda guardado en el aparato (sin internet), para seguir después.
let _db;
function db() {
  return _db ||= new Promise((ok, mal) => {
    const r = indexedDB.open("campos-todo-en-uno", 1);
    r.onupgradeneeded = () => { r.result.createObjectStore("trabajos", { keyPath: "id" }); r.result.createObjectStore("pdfs"); };
    r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error);
  });
}
async function tx(store, modo, fn) {
  const d = await db();
  return new Promise((ok, mal) => {
    const t = d.transaction(store, modo), s = t.objectStore(store);
    const r = fn(s);
    t.oncomplete = () => ok(r?.result); t.onerror = () => mal(t.error);
  });
}
const MAX = 8;
export async function lista() {
  const todos = (await tx("trabajos", "readonly", (s) => s.getAll())) || [];
  return todos.map(({ id, nombre, cambiado, hojas, campos }) => ({ id, nombre, cambiado, hojas, campos })).sort((a, b) => b.cambiado - a.cambiado);
}
export async function traer(id) {
  const t = await tx("trabajos", "readonly", (s) => s.get(id));
  if (!t) return null;
  t.bytes = await tx("pdfs", "readonly", (s) => s.get(id));
  return t.bytes ? t : null;
}
export async function borrar(id) {
  await tx("trabajos", "readwrite", (s) => s.delete(id));
  await tx("pdfs", "readwrite", (s) => s.delete(id));
}
export const guardarPDF = (id, bytes) => tx("pdfs", "readwrite", (s) => s.put(bytes, id));
export async function guardar(t) {
  await tx("trabajos", "readwrite", (s) => s.put(t));
  const todos = await lista();
  for (const v of todos.slice(MAX)) await borrar(v.id);
}
