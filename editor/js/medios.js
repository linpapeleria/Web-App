// Archivos del proyecto en uso: sus direcciones, miniaturas y reproductores.
import * as P from "./proyecto.js";

const cache = new Map();   // medioId -> { meta, url, img }
const videos = new Map();  // clipId -> <video>
const audios = new Map();  // clipId -> <audio>
const sonidos = new Map(); // medioId -> AudioBuffer (para exportar y sincronizar)

export function tipoDe(file) {
  const t = file.type || "";
  if (t.startsWith("video/") || /\.(mp4|mov|webm|m4v|mkv)$/i.test(file.name)) return "video";
  if (t.startsWith("image/") || /\.(jpe?g|png|webp|gif|avif|svg)$/i.test(file.name)) return "imagen";
  if (t.startsWith("audio/") || /\.(mp3|wav|m4a|aac|ogg|opus|flac)$/i.test(file.name)) return "audio";
  return null;
}

function esperar(el, ev) { return new Promise((ok, mal) => { el.addEventListener(ev, ok, { once: true }); el.addEventListener("error", () => mal(new Error("No se pudo abrir el archivo")), { once: true }); }); }

async function miniatura(fuente, w, h) {
  const c = document.createElement("canvas");
  const lado = 160; const k = Math.min(lado / w, lado / h);
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  c.getContext("2d").drawImage(fuente, 0, 0, c.width, c.height);
  return new Promise(ok => c.toBlob(ok, "image/jpeg", 0.7));
}

const esSvg = (f) => f.type === "image/svg+xml" || /\.svg$/i.test(f.name);

/** Pasa un SVG a PNG grande y nítido (lado largo 2048 px), con fondo transparente. */
async function svgAPng(file) {
  const texto = await file.text();
  const doc = new DOMParser().parseFromString(texto, "image/svg+xml");
  const svg = doc.documentElement;
  if (!svg || svg.nodeName.toLowerCase() !== "svg") throw new Error(`${file.name}: el SVG está dañado`);
  const num = (v) => { const n = parseFloat(v); return /%$/.test(v || "") || !(n > 0) ? 0 : n; };
  const vb = (svg.getAttribute("viewBox") || "").trim().split(/[\s,]+/).map(Number);
  let w = num(svg.getAttribute("width")), h = num(svg.getAttribute("height"));
  if (vb.length === 4 && vb[2] > 0 && vb[3] > 0) { if (!w && !h) { w = vb[2]; h = vb[3]; } else if (!w) w = h * vb[2] / vb[3]; else if (!h) h = w * vb[3] / vb[2]; }
  if (!w || !h) { w = w || h || 1024; h = h || w; }
  if (!svg.getAttribute("viewBox")) svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  const k = 2048 / Math.max(w, h);
  const W = Math.round(w * k), H = Math.round(h * k);
  svg.setAttribute("width", W); svg.setAttribute("height", H);
  if (!svg.getAttribute("xmlns")) svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" }));
  try {
    const img = new Image(); img.src = url; await img.decode();
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    c.getContext("2d").drawImage(img, 0, 0, W, H);
    const png = await new Promise(ok => c.toBlob(ok, "image/png"));
    return new File([png], file.name.replace(/\.svg$/i, "") + ".png", { type: "image/png" });
  } finally { URL.revokeObjectURL(url); }
}

/** Suma un archivo a la biblioteca. Devuelve su ficha. */
export async function importar(file) {
  const nombreOriginal = file.name;
  if (esSvg(file)) file = await svgAPng(file);
  const tipo = tipoDe(file);
  if (!tipo) throw new Error(`${file.name}: ese tipo de archivo no se puede usar`);
  const url = URL.createObjectURL(file);
  const m = { id: P.uid(), nombre: nombreOriginal, tipo, dur: 0, ancho: 0, alto: 0, blob: file, mini: null, creado: Date.now() };
  if (tipo === "video") {
    const v = document.createElement("video"); v.muted = true; v.preload = "auto"; v.playsInline = true; v.src = url;
    await esperar(v, "loadeddata");
    m.dur = v.duration; m.ancho = v.videoWidth; m.alto = v.videoHeight;
    v.currentTime = Math.min(0.5, m.dur / 3); await esperar(v, "seeked");
    m.mini = await miniatura(v, m.ancho, m.alto);
  } else if (tipo === "imagen") {
    const img = new Image(); img.src = url; await img.decode();
    m.ancho = img.naturalWidth; m.alto = img.naturalHeight; m.dur = 5;
    m.mini = await miniatura(img, m.ancho, m.alto);
  } else {
    const a = document.createElement("audio"); a.preload = "metadata"; a.src = url;
    await esperar(a, "loadedmetadata");
    m.dur = a.duration;
  }
  await P.guardarMedio(m);
  cache.set(m.id, { meta: m, url, img: null });
  return m;
}

export async function cargar(id) {
  if (cache.has(id)) return cache.get(id);
  const m = await P.leerMedio(id);
  if (!m) return null;
  const e = { meta: m, url: URL.createObjectURL(m.blob), img: null };
  if (m.tipo === "lottie") { try { e.json = JSON.parse(await m.blob.text()); } catch { e.json = null; } }
  cache.set(id, e);
  return e;
}
/** Suma a la biblioteca un medio armado a mano (por ejemplo, una animación Lottie). */
export async function registrar(m, json) {
  await P.guardarMedio(m);
  cache.set(m.id, { meta: m, url: URL.createObjectURL(m.blob), img: null, json });
  return m;
}
export const lottieDe = (id) => cache.get(id)?.json || null;
export { miniatura };
export const ficha = (id) => cache.get(id)?.meta || null;
export const urlDe = (id) => cache.get(id)?.url || null;
export function miniUrl(m) { if (!m.mini) return null; if (!m._mini) m._mini = URL.createObjectURL(m.mini); return m._mini; }

export async function cargarTodos(proyecto) {
  const ids = new Set();
  proyecto.pistas.forEach(pi => pi.clips.forEach(c => { if (c.medioId) ids.add(c.medioId); (c.capas || []).forEach(k => k.clips.forEach(h => h.medioId && ids.add(h.medioId))); }));
  await Promise.all([...ids].map(id => cargar(id).catch(() => null)));
}

/** La imagen ya decodificada, lista para dibujar. */
export function imagen(id) {
  const e = cache.get(id); if (!e) return null;
  if (!e.img) { e.img = new Image(); e.img.src = e.url; e.img.decode().catch(() => {}); }
  return e.img.complete && e.img.naturalWidth ? e.img : null;
}

/** Un reproductor propio para cada clip (así el mismo video puede estar dos veces). */
export function videoDe(clip) {
  let v = videos.get(clip.id);
  const url = urlDe(clip.medioId);
  if (!url) return null;
  if (!v || v._url !== url) {
    v = document.createElement("video"); v.playsInline = true; v.preload = "auto"; v.src = url; v._url = url;
    v.preservesPitch = true; v.crossOrigin = "anonymous";
    videos.set(clip.id, v);
  }
  return v;
}
export function audioDe(clip) {
  let a = audios.get(clip.id);
  const url = urlDe(clip.medioId);
  if (!url) return null;
  if (!a || a._url !== url) { a = new Audio(url); a.preload = "auto"; a._url = url; a.preservesPitch = true; audios.set(clip.id, a); }
  return a;
}
export function todosLosReproductores() { return [...videos.entries(), ...audios.entries()]; }
export function soltar(clipId) {
  for (const mapa of [videos, audios]) { const el = mapa.get(clipId); if (el) { el.pause(); el.removeAttribute("src"); el.load(); mapa.delete(clipId); } }
}

/** El sonido decodificado de un archivo (video o audio). */
export async function sonido(id, ctx) {
  if (sonidos.has(id)) return sonidos.get(id);
  const e = await cargar(id);
  if (!e) return null;
  const ac = ctx || new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(2, 48000, 48000);
  let buf = null;
  try { buf = await ac.decodeAudioData(await e.meta.blob.arrayBuffer()); } catch { buf = null; }
  sonidos.set(id, buf);
  return buf;
}

/** Borra un archivo de la biblioteca y del dispositivo. */
export async function borrar(id) {
  const e = cache.get(id);
  if (e) { URL.revokeObjectURL(e.url); cache.delete(id); }
  sonidos.delete(id);
  await P.borrarMedio(id);
}
