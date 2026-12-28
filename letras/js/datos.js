// Tus tipografías: qué letras tiene cada una y dónde se guardan (en el aparato, sin internet).
import { nuevoId } from "./vector.js";

export const GRUPOS = [
  { id: "mayus", nombre: "Mayúsculas", letras: [..."ABCDEFGHIJKLMNÑOPQRSTUVWXYZ"] },
  { id: "minus", nombre: "Minúsculas", letras: [..."abcdefghijklmnñopqrstuvwxyz"] },
  { id: "num", nombre: "Números", letras: [..."0123456789"] },
  { id: "signos", nombre: "Signos", letras: [".", ",", ";", ":", "¡", "!", "¿", "?", "'", "\"", "(", ")", "-", "_", "/", "&", "@", "#", "$", "%", "+", "=", "*", "°", "€", "´", "¨", "~"] },
  { id: "mas", nombre: "Más signos", letras: ["[", "]", "{", "}", "<", ">", "\\", "|", "^", "`", "«", "»", "…", "•", "·", "¢", "£", "¥", "©", "®", "™", "§", "¶", "±", "×", "÷", "ª", "º", "¬", "‰"] },
  { id: "acentos", nombre: "Con tilde", letras: [..."ÁÉÍÓÚÜáéíóúü"] },
];
export const TODAS = GRUPOS.flatMap((g) => g.letras);
export const grupoDe = (ch) => GRUPOS.find((g) => g.letras.includes(ch));

const NOMBRES = { ".": "punto", ",": "coma", ";": "punto-y-coma", ":": "dos-puntos", "¡": "abre-exclamacion", "!": "exclamacion", "¿": "abre-pregunta", "?": "pregunta", "'": "apostrofo", "\"": "comillas", "(": "abre-parentesis", ")": "parentesis", "-": "guion", "_": "guion-bajo", "/": "barra", "&": "y", "@": "arroba", "#": "numeral", "$": "pesos", "%": "porcentaje", "+": "mas", "=": "igual", "*": "asterisco", "°": "grado", "€": "euro", "´": "tilde", "¨": "dieresis", "~": "virgulilla", "[": "abre-corchete", "]": "corchete", "{": "abre-llave", "}": "llave", "<": "menor", ">": "mayor", "\\": "barra-invertida", "|": "barra-vertical", "^": "circunflejo", "`": "acento-grave", "«": "abre-comillas-latinas", "»": "comillas-latinas", "…": "puntos-suspensivos", "•": "vineta", "·": "punto-medio", "¢": "centavo", "£": "libra", "¥": "yen", "©": "copyright", "®": "registrado", "™": "marca", "§": "parrafo", "¶": "calderon", "±": "mas-menos", "×": "por", "÷": "dividido", "ª": "ordinal-a", "º": "ordinal-o", "¬": "negacion", "‰": "por-mil" };
/** Nombre de archivo que no se pisa en Windows (A y a son distintos). */
export function nombreArchivo(ch) {
  if (/[A-ZÑÁÉÍÓÚÜ]/.test(ch)) return ch + "-mayuscula";
  if (/[a-zñáéíóúü]/.test(ch)) return ch + "-minuscula";
  if (/[0-9]/.test(ch)) return "numero-" + ch;
  return "signo-" + (NOMBRES[ch] || "u" + ch.codePointAt(0).toString(16));
}

export function fuenteNueva(nombre) {
  return { id: nuevoId(), nombre: nombre || "Mi letra", creada: Date.now(), cambiada: Date.now(), grupos: GRUPOS.map((g) => g.id), v2: true, espaciado: 50, espacio: 280, glifos: {} };
}
export const letrasDe = (f) => GRUPOS.filter((g) => f.grupos.includes(g.id)).flatMap((g) => g.letras);
/** Tipografías hechas antes de que existiera "Más signos" lo suman. */
export function ponerAlDia(f) { if (!f.v2) { if (!f.grupos.includes("mas")) f.grupos = GRUPOS.map((g) => g.id).filter((id) => id === "mas" || f.grupos.includes(id)); f.v2 = true; } return f; }
export const glifo = (f, ch) => (f.glifos[ch] ||= { formas: [], izq: 0, der: 0 });
export const tiene = (f, ch) => !!f.glifos[ch]?.formas?.length;

/* ---------- guardado (IndexedDB) ---------- */
let _db;
function db() {
  return _db ||= new Promise((ok, mal) => {
    const r = indexedDB.open("letras-todo-en-uno", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("fuentes", { keyPath: "id" });
    r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error);
  });
}
async function tx(modo, fn) {
  const d = await db();
  return new Promise((ok, mal) => { const t = d.transaction("fuentes", modo); const s = t.objectStore("fuentes"); const r = fn(s); t.oncomplete = () => ok(r?.result); t.onerror = () => mal(t.error); });
}
export const listar = async () => ((await tx("readonly", (s) => s.getAll())) || []).sort((a, b) => b.cambiada - a.cambiada);
export const leer = (id) => tx("readonly", (s) => s.get(id));
export const guardar = async (f) => { f.cambiada = Date.now(); const r = await tx("readwrite", (s) => s.put(f)); dispatchEvent(new CustomEvent("letras-guardado")); return r; };
export const borrar = (id) => tx("readwrite", (s) => s.delete(id));

let _t = null, _pend = null;
/** Guarda un ratito después del último cambio. */
export function guardarLuego(f) {
  _pend = f; clearTimeout(_t);
  _t = setTimeout(() => { const g = _pend; _pend = null; if (g) guardar(g); }, 200);
}
export async function guardarYa() { clearTimeout(_t); if (_pend) { const g = _pend; _pend = null; await guardar(g); } }
