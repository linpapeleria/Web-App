// Bajar tus letras: fuente .otf (para el Cuaderno, el Teclado o cualquier programa), SVG sueltos y copia.
import { formasAD, cajaFormas, copiarFormas, moverFormas, BASE, MAYUS, MINUS, leerD, agruparEnFormas, retrazar, nuevoId } from "./vector.js";
import { letrasDe, tiene, glifo, nombreArchivo } from "./datos.js";

/** Ancho y corrimiento de cada letra según su dibujo y el espaciado. */
export function medidas(f, ch) {
  const g = f.glifos[ch]; const k = g && cajaFormas(g.formas);
  if (!k) return null;
  const izq = f.espaciado + (g.izq || 0), der = f.espaciado + (g.der || 0);
  return { mover: izq - k.x0, ancho: Math.max(10, Math.round(k.x1 - k.x0 + izq + der)), caja: k };
}

export async function armarOTF(f) {
  const ot = await import("../vendor/opentype.min.mjs");
  const glifos = [new ot.Glyph({ name: ".notdef", advanceWidth: 500, path: new ot.Path() }), new ot.Glyph({ name: "space", unicode: 32, advanceWidth: f.espacio, path: new ot.Path() })];
  for (const ch of letrasDe(f)) {
    if (!tiene(f, ch)) continue;
    const m = medidas(f, ch), p = new ot.Path();
    const X = (x) => Math.round(x + m.mover), Y = (y) => Math.round(BASE - y);
    for (const forma of f.glifos[ch].formas) for (const c of forma.contornos) {
      p.moveTo(X(c[0].x), Y(c[0].y));
      for (let i = 0; i < c.length; i++) {
        const a = c[i], b = c[(i + 1) % c.length];
        if (a.ox === a.x && a.oy === a.y && b.ix === b.x && b.iy === b.y) p.lineTo(X(b.x), Y(b.y));
        else p.curveTo(X(a.ox), Y(a.oy), X(b.ix), Y(b.iy), X(b.x), Y(b.y));
      }
      p.close();
    }
    const cp = ch.codePointAt(0);
    glifos.push(new ot.Glyph({ name: "uni" + cp.toString(16).toUpperCase().padStart(4, "0"), unicode: cp, advanceWidth: m.ancho, path: p }));
  }
  const nombre = (f.nombre || "Mi letra").replace(/[^\p{L}\p{N} ]/gu, "").trim() || "Mi letra";
  const font = new ot.Font({ familyName: nombre, styleName: "Regular", unitsPerEm: 1000, ascender: 800, descender: -200, designer: "Letras Todo en Uno", glyphs: glifos });
  return font.toArrayBuffer();
}

export function svgLetra(f, ch, conAncho = false) {
  const g = f.glifos[ch]; const d = g ? formasAD(g.formas) : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" width="1000" height="1000" data-letras="1" data-letra="${ch.replace(/[&"<>]/g, (s) => "&#" + s.charCodeAt(0) + ";")}"${conAncho ? ` data-izq="${g?.izq || 0}" data-der="${g?.der || 0}"` : ""}><path fill="#000" fill-rule="nonzero" d="${d}"/></svg>`;
}

/** Lee un SVG. Si salió de esta app, conserva los puntos tal cual; si no, lo dibuja y lo vuelve a trazar. */
export async function leerSVG(texto) {
  const doc = new DOMParser().parseFromString(texto, "image/svg+xml");
  const svg = doc.querySelector("svg"); if (!svg) throw new Error("No es un SVG");
  if (svg.getAttribute("data-letras")) {
    const cont = [...svg.querySelectorAll("path")].flatMap((p) => leerD(p.getAttribute("d") || ""));
    return agruparEnFormas(cont);
  }
  // cualquier otro SVG: se dibuja en el cuadro y se traza
  const vb = (svg.getAttribute("viewBox") || "").split(/[\s,]+/).map(Number);
  let w = vb.length === 4 ? vb[2] : parseFloat(svg.getAttribute("width")) || 1000, h = vb.length === 4 ? vb[3] : parseFloat(svg.getAttribute("height")) || 1000;
  if (!svg.getAttribute("width") || /%/.test(svg.getAttribute("width"))) { svg.setAttribute("width", w); svg.setAttribute("height", h); }
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" }));
  try {
    const img = await new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => mal(new Error("No se pudo leer el SVG")); i.src = url; });
    const R = 2, cv = document.createElement("canvas"); cv.width = 1000 * R; cv.height = 1000 * R;
    const ctx = cv.getContext("2d");
    // entra entre la línea de base y la altura de mayúsculas, centrado
    const alto = BASE - MAYUS, k = Math.min(alto / h, 900 / w);
    ctx.setTransform(R, 0, 0, R, 0, 0);
    ctx.drawImage(img, 500 - w * k / 2, BASE - h * k, w * k, h * k);
    const { trazar, binarioDeLienzo } = await import("./vector.js");
    // lo que tenga tinta (alfa) y no sea blanco
    const d = ctx.getImageData(0, 0, cv.width, cv.height).data, bin = new Uint8Array(cv.width * cv.height);
    for (let i = 0; i < bin.length; i++) { const a = d[i * 4 + 3], l = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11; bin[i] = a > 128 && l < 200 ? 1 : 0; }
    return agruparEnFormas(trazar(bin, cv.width, cv.height, { escala: 1 / R, tolerancia: 1.3, areaMin: 40 }));
  } finally { URL.revokeObjectURL(url); }
}

/* ---------- zip sin compresión (como la copia del Cuaderno) ---------- */
const TABLA = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = TABLA[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
export function zip(archivos) {
  const enc = new TextEncoder(), partes = [], centro = []; let pos = 0;
  for (const { nombre, datos } of archivos) {
    const n = enc.encode(nombre), d = typeof datos === "string" ? enc.encode(datos) : new Uint8Array(datos), crc = crc32(d);
    const loc = new DataView(new ArrayBuffer(30));
    loc.setUint32(0, 0x04034b50, true); loc.setUint16(4, 20, true); loc.setUint16(6, 0x0800, true); loc.setUint32(14, crc, true); loc.setUint32(18, d.length, true); loc.setUint32(22, d.length, true); loc.setUint16(26, n.length, true);
    partes.push(new Uint8Array(loc.buffer), n, d);
    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true); cen.setUint16(8, 0x0800, true); cen.setUint32(16, crc, true); cen.setUint32(20, d.length, true); cen.setUint32(24, d.length, true); cen.setUint16(28, n.length, true); cen.setUint32(42, pos, true);
    centro.push(new Uint8Array(cen.buffer), n);
    pos += 30 + n.length + d.length;
  }
  const tam = centro.reduce((s, p) => s + p.length, 0), fin = new DataView(new ArrayBuffer(22));
  fin.setUint32(0, 0x06054b50, true); fin.setUint16(8, archivos.length, true); fin.setUint16(10, archivos.length, true); fin.setUint32(12, tam, true); fin.setUint32(16, pos, true);
  return new Blob([...partes, ...centro, new Uint8Array(fin.buffer)], { type: "application/zip" });
}
export function zipSVG(f) {
  return zip(letrasDe(f).filter((ch) => tiene(f, ch)).map((ch) => ({ nombre: nombreArchivo(ch) + ".svg", datos: svgLetra(f, ch, true) })));
}

/* ---------- letras con tilde armadas con la letra y la tilde ---------- */
const ARMADO = { "Á": ["A", "´"], "É": ["E", "´"], "Í": ["I", "´"], "Ó": ["O", "´"], "Ú": ["U", "´"], "Ü": ["U", "¨"], "á": ["a", "´"], "é": ["e", "´"], "í": ["i", "´"], "ó": ["o", "´"], "ú": ["u", "´"], "ü": ["u", "¨"], "Ñ": ["N", "~"], "ñ": ["n", "~"] };
/** Arma las letras con tilde que faltan. Devuelve cuántas armó. */
export function armarTildes(f, pisar = false) {
  let n = 0;
  for (const [ch, [base, marca]] of Object.entries(ARMADO)) {
    if (!letrasDe(f).includes(ch) || (!pisar && tiene(f, ch)) || !tiene(f, base) || !tiene(f, marca)) continue;
    let b = copiarFormas(f.glifos[base].formas);
    // la i sin su punto
    if (base === "i" && b.length > 1) { const sin = b.filter((fm) => cajaFormas([fm]).y1 > MINUS + 40); if (sin.length) b = sin; }
    const m = copiarFormas(f.glifos[marca].formas).map((fm) => ({ ...fm, id: nuevoId() }));
    const kb = cajaFormas(b), km = cajaFormas(m);
    const mayus = ch !== ch.toLowerCase();
    // en mayúscula la tilde sube lo que va de la altura de minúsculas a la de mayúsculas
    let dy = mayus ? -(MINUS - MAYUS) : 0;
    // que no se pise con la letra
    if (km.y1 + dy > kb.y0 - 25) dy = kb.y0 - 25 - km.y1;
    moverFormas(m, (kb.x0 + kb.x1) / 2 - (km.x0 + km.x1) / 2, dy);
    const g = glifo(f, ch); g.formas = b.concat(m); g.izq = f.glifos[base].izq || 0; g.der = f.glifos[base].der || 0;
    n++;
  }
  return n;
}

export function copiaJSON(f) { return JSON.stringify({ app: "letras-todo-en-uno", version: 1, fuente: f }); }
export function leerCopia(texto) {
  const j = JSON.parse(texto);
  if (j?.app !== "letras-todo-en-uno" || !j.fuente?.glifos) throw new Error("Este archivo no es una copia de Letras Todo en Uno");
  return j.fuente;
}
export { retrazar };
