// Packs: subir un .zip (o varios archivos) con videos, fotos, sonidos, letras y efectos; y armar packs propios.
import * as P from "./proyecto.js";
import * as M from "./medios.js";
import * as L from "./letras.js";
import * as C from "./color.js";

async function inflar(bytes) {
  const r = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(r).arrayBuffer());
}
/** Lee todos los archivos de un .zip. */
export async function leerZip(file) {
  const buf = await file.arrayBuffer(), v = new DataView(buf), u8 = new Uint8Array(buf);
  let fin = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 70000); i--) if (v.getUint32(i, true) === 0x06054b50) { fin = i; break; }
  if (fin < 0) throw new Error(`${file.name}: no es un .zip`);
  const n = v.getUint16(fin + 10, true); let p = v.getUint32(fin + 16, true);
  const dec = new TextDecoder(), out = [];
  for (let k = 0; k < n; k++) {
    const metodo = v.getUint16(p + 10, true), comp = v.getUint32(p + 20, true);
    const ln = v.getUint16(p + 28, true), le = v.getUint16(p + 30, true), lc = v.getUint16(p + 32, true), local = v.getUint32(p + 42, true);
    const nom = dec.decode(u8.subarray(p + 46, p + 46 + ln));
    p += 46 + ln + le + lc;
    if (nom.endsWith("/") || /(^|\/)(__MACOSX|\.)/.test(nom)) continue;
    const lnl = v.getUint16(local + 26, true), lel = v.getUint16(local + 28, true);
    const datos = u8.subarray(local + 30 + lnl + lel, local + 30 + lnl + lel + comp);
    if (metodo !== 0 && metodo !== 8) continue;
    out.push({ ruta: nom, datos: metodo === 0 ? datos.slice() : await inflar(datos) });
  }
  return out;
}
const MIME = { mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm", m4v: "video/mp4", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif", svg: "image/svg+xml", mp3: "audio/mpeg", wav: "audio/wav", m4a: "audio/mp4", ogg: "audio/ogg", aac: "audio/aac" };
/** Adivina para qué sirve un recurso por su carpeta o nombre. */
export function categoriaDe(ruta, tipo) {
  const r = ruta.toLowerCase();
  if (/transi/.test(r)) return "transicion";
  if (tipo === "audio") return /sfx|efecto|whoosh|swoosh|pop|click|sonido/.test(r) ? "sonido" : "musica";
  if (/overlay|light|leak|luz|polvo|dust|grain|grano|particul|bokeh|fire|fuego|humo|smoke|glitch|film|marco|frame|textur/.test(r)) return "encima";
  if (/sticker|emoji|png/.test(r) && tipo === "imagen") return "sticker";
  return tipo === "video" ? "clip" : tipo === "imagen" ? "foto" : "otro";
}
export const CATEGORIAS = { transicion: "Transiciones", encima: "Para poner encima", sticker: "Stickers", sonido: "Sonidos", musica: "Música", clip: "Clips", foto: "Fotos", otro: "Otros" };

/** Suma un pack: .zip o archivos sueltos. Devuelve un resumen. */
export async function subirPack(archivos, nombrePack, avance = () => {}) {
  const r = { medios: 0, letras: 0, efectos: 0, luts: 0, fallas: 0 };
  const entradas = [];
  for (const f of archivos) {
    if (/\.zip$/i.test(f.name)) { avance(`Abriendo ${f.name}…`); for (const e of await leerZip(f)) entradas.push({ ruta: e.ruta, file: new File([e.datos], e.ruta.split("/").pop(), { type: MIME[e.ruta.split(".").pop().toLowerCase()] || "" }) }); }
    else entradas.push({ ruta: f.webkitRelativePath || f.name, file: f });
  }
  entradas.sort((a, b) => (/\.json$/i.test(b.file.name) ? 1 : 0) - (/\.json$/i.test(a.file.name) ? 1 : 0));
  const efectos = [];
  let i = 0;
  for (const { ruta, file } of entradas) {
    avance(`Sumando ${++i} de ${entradas.length}…`);
    try {
      if (/\.(ttf|otf|woff2?)$/i.test(file.name)) { await L.subirLetra(file); r.letras++; continue; }
      if (/\.cube$/i.test(file.name)) { await C.subirCube(file); r.luts++; continue; }
      if (/\.json$/i.test(file.name)) {
        const d = JSON.parse(await file.text());
        if (d.ajustesRecursos) { entradas.ajustes = d.ajustesRecursos; continue; }
        const l = (Array.isArray(d) ? d : d.efectos || [d]).filter(x => x && x.nombre); efectos.push(...l); r.efectos += l.length; continue;
      }
      if (!M.tipoDe(file)) continue;
      const m = await M.importar(file);
      m.pack = nombrePack; m.categoria = categoriaDe(ruta, m.tipo);
      const aj = entradas.ajustes?.[file.name]; if (aj) { m.ajustes = aj.ajustes; m.categoria = aj.categoria || m.categoria; }
      await P.guardarMedio(m); r.medios++;
    } catch { r.fallas++; }
  }
  // ajustes que llegaron después de los archivos
  if (entradas.ajustes) for (const m of await P.listarMedios()) { const aj = m.pack === nombrePack && entradas.ajustes[m.nombre]; if (aj && !m.ajustes) { m.ajustes = aj.ajustes; m.categoria = aj.categoria || m.categoria; await P.guardarMedio(m); } }
  if (efectos.length) { const mios = await P.leerPref("misEfectos", []); mios.unshift(...efectos); await P.guardarPref("misEfectos", mios); }
  return r;
}

/* ---------- .zip propio (sin comprimir, lo más compatible) ---------- */
const TABLA = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(u8) { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = TABLA[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
export async function armarZip(archivos) {
  const enc = new TextEncoder(), partes = [], centrales = []; let off = 0;
  for (const { nombre, blob } of archivos) {
    const datos = new Uint8Array(await blob.arrayBuffer()), nom = enc.encode(nombre), crc = crc32(datos);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
    h.setUint32(14, crc, true); h.setUint32(18, datos.length, true); h.setUint32(22, datos.length, true); h.setUint16(26, nom.length, true);
    partes.push(h.buffer, nom, datos);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
    c.setUint32(16, crc, true); c.setUint32(20, datos.length, true); c.setUint32(24, datos.length, true); c.setUint16(28, nom.length, true); c.setUint32(42, off, true);
    centrales.push(c.buffer, nom);
    off += 30 + nom.length + datos.length;
  }
  const tamCentral = centrales.reduce((s, b) => s + b.byteLength, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, archivos.length, true); e.setUint16(10, archivos.length, true); e.setUint32(12, tamCentral, true); e.setUint32(16, off, true);
  return new Blob([...partes, ...centrales, e.buffer], { type: "application/zip" });
}
/** Arma el .zip de un pack, con sus ajustes, para guardarlo o pasarlo. */
export async function bajarPack(nombrePack) {
  const ms = (await P.listarMedios()).filter(m => (m.pack || "Mis subidas") === nombrePack);
  const ajustes = {}, arch = [];
  const usados = new Set();
  for (const m of ms) {
    let n = m.nombre;
    if (!/\.[a-z0-9]{2,5}$/i.test(n)) { const ext = Object.entries(MIME).find(([, t]) => t === m.blob.type)?.[0] || (m.tipo === "video" ? "mp4" : m.tipo === "audio" ? "mp3" : "png"); n += "." + ext; }
    while (usados.has(n)) n = "_" + n; usados.add(n);
    arch.push({ nombre: `${m.categoria || "otro"}/${n}`, blob: m.blob });
    ajustes[n] = { categoria: m.categoria, ajustes: m.ajustes || null };
  }
  const efectos = await P.leerPref("misEfectos", []);
  arch.push({ nombre: "pack.json", blob: new Blob([JSON.stringify({ pack: nombrePack, ajustesRecursos: ajustes })], { type: "application/json" }) });
  if (efectos.length) arch.push({ nombre: "efectos.json", blob: new Blob([JSON.stringify({ efectos })], { type: "application/json" }) });
  return armarZip(arch);
}
