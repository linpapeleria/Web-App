// Guardado local en IndexedDB: metadatos de cada cuaderno + sus bytes PDF (como Blob).
import { LITE, ON_WEB } from "./edition.js";
// en la web la Lite usa el mismo lugar que siempre (así nadie pierde lo que tenía); fuera de la web, la lite va aparte
const DB_NAME = LITE && !ON_WEB ? "cuaderno-lin-lite" : "cuaderno-lin";
const DB_VERSION = 1;
let dbPromise = null;

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("docs")) db.createObjectStore("docs", { keyPath: "id" });
      if (!db.objectStoreNames.contains("files")) db.createObjectStore("files");
      if (!db.objectStoreNames.contains("prefs")) db.createObjectStore("prefs");
    };
    req.onsuccess = () => { resolve(req.result); if (ON_WEB) bringLiteTests(req.result); };
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

/* una sola vez: lo que se usó con la Lite de prueba (?lite) pasa al lugar de siempre */
function bringLiteTests(db) {
  try {
    const flag = db.transaction("prefs").objectStore("prefs").get("liteMoved");
    flag.onsuccess = () => {
      if (flag.result) return;
      const r = indexedDB.open("cuaderno-lin-lite");
      r.onupgradeneeded = () => { r.transaction.abort(); };
      r.onerror = () => {};
      r.onsuccess = () => {
        const old = r.result;
        if (!old.objectStoreNames.contains("docs")) { old.close(); return; }
        const t = old.transaction(["docs", "files"]);
        const docs = t.objectStore("docs").getAll(), keys = t.objectStore("files").getAllKeys(), vals = t.objectStore("files").getAll();
        t.oncomplete = () => {
          old.close();
          const w = db.transaction(["docs", "files", "prefs"], "readwrite");
          const ds = w.objectStore("docs"), fs = w.objectStore("files");
          for (const d of docs.result || []) ds.add(d).onerror = e => { e.preventDefault(); e.stopPropagation(); };
          (keys.result || []).forEach((k, i) => { fs.add(vals.result[i], k).onerror = e => { e.preventDefault(); e.stopPropagation(); }; });
          w.objectStore("prefs").put(true, "liteMoved");
        };
      };
    };
  } catch {}
}

function tx(store, mode, fn) {
  return openDB().then(db => new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    let out;
    Promise.resolve(fn(s)).then(r => { out = r; });
    t.oncomplete = () => resolve(out && out.result !== undefined && out instanceof IDBRequest ? out.result : out);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error("Transacción cancelada"));
  }));
}

function reqP(r) {
  return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}

export async function listDocs() {
  const db = await openDB();
  const s = db.transaction("docs").objectStore("docs");
  const all = await reqP(s.getAll());
  return all.sort((a, b) => (b.opened || b.updated || 0) - (a.opened || a.updated || 0));
}

export async function getDoc(id) {
  const db = await openDB();
  return reqP(db.transaction("docs").objectStore("docs").get(id));
}

export async function putDoc(meta) {
  return tx("docs", "readwrite", s => { s.put(meta); });
}

export async function getFile(id) {
  const db = await openDB();
  const blob = await reqP(db.transaction("files").objectStore("files").get(id));
  return blob || null;
}

export async function putFile(id, bytes) {
  const blob = bytes instanceof Blob ? bytes : new Blob([bytes], { type: "application/pdf" });
  return tx("files", "readwrite", s => { s.put(blob, id); });
}

export async function deleteFile(id) {
  return tx("files", "readwrite", s => { s.delete(id); });
}

export async function deleteDoc(id) {
  const db = await openDB();
  await new Promise((resolve, reject) => {
    const t = db.transaction(["docs", "files"], "readwrite");
    t.objectStore("docs").delete(id);
    t.objectStore("files").delete(id);
    t.objectStore("files").delete("cover:" + id); t.objectStore("files").delete("cover-orig:" + id);
    t.oncomplete = resolve;
    t.onerror = () => reject(t.error);
  });
}

export async function getPref(key, fallback = null) {
  const db = await openDB();
  const v = await reqP(db.transaction("prefs").objectStore("prefs").get(key));
  return v === undefined ? fallback : v;
}

export async function setPref(key, value) {
  return tx("prefs", "readwrite", s => { s.put(value, key); });
}

export function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export async function askPersistence() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) {
      return await navigator.storage.persist();
    }
    return true;
  } catch { return false; }
}

export async function storageEstimate() {
  try { return await navigator.storage.estimate(); } catch { return null; }
}
