// Aplica a las hojas lo cambiado en Diseño: mover, agrandar, borrar, cambiar textos y poner lo subido.
import { PDFName, PDFDict, PDFArray, StandardFonts } from "../vendor/pdf-lib.esm.min.js";
import { analizar, contenidoDe, sinElementos, redibujar, recursosDe, latin1, deLatin1, mul, ID, cajaMatriz } from "./contenido.js";

const N = (s) => PDFName.of(s);
const f = (n) => (+(+n).toFixed(4)).toString();
export const LETRAS_TEXTO = [
  ["orig", "Como estaba"],
  ["sans", "Sin serifa"],
  ["serif", "Con serifa"],
  ["mono", "Máquina"],
];
const ESTANDAR = { sans: StandardFonts.Helvetica, serif: StandardFonts.TimesRoman, mono: StandardFonts.Courier };

/** Matriz que lleva la caja original a la nueva. */
export function matrizCaja(a, b) {
  const sx = (b[2] - b[0]) / Math.max(1e-6, a[2] - a[0]), sy = (b[3] - b[1]) / Math.max(1e-6, a[3] - a[1]);
  return [sx, 0, 0, sy, b[0] - sx * a[0], b[1] - sy * a[1]];
}
const hayCambios = (d) => d && ((d.c && Object.keys(d.c).length) || (d.a && d.a.length));
export { hayCambios };

/** Códigos del texto en la letra original, o null si le falta alguna letra. */
export function codificarOriginal(info, texto) {
  if (!info?.uni) return null;
  const inversa = new Map();
  for (const [code, u] of info.uni) if (u && !inversa.has(u)) inversa.set(u, code);
  const out = [], faltan = new Set();
  for (const ch of texto) {
    const c = inversa.get(ch);
    if (c == null) { if (ch !== "\n") faltan.add(ch); continue; }
    out.push(c);
  }
  if (faltan.size) return { faltan: [...faltan] };
  const hex = out.map((c) => c.toString(16).padStart(info.dos ? 4 : 2, "0")).join("").toUpperCase();
  return { hex: `<${hex}>`, codes: out };
}
export function faltanEnOriginal(info, texto) {
  const r = codificarOriginal(info, texto.replace(/\n/g, ""));
  return r?.faltan || (r ? [] : null);
}

let fontkit;
async function letraPDF(doc, cache, cual, recursos) {
  if (cache.has(cual)) return cache.get(cual);
  let font;
  if (ESTANDAR[cual]) font = await doc.embedFont(ESTANDAR[cual]);
  else if (cual?.startsWith("sub:")) {
    const r = recursos[cual.slice(4)];
    if (r?.tipo === "letra") {
      if (!fontkit) fontkit = (await import("../vendor/fontkit.esm.js")).default;
      doc.registerFontkit(fontkit);
      font = await doc.embedFont(b64aBytes(r.datos), { subset: true });
    }
  }
  if (!font) font = await doc.embedFont(StandardFonts.Helvetica);
  cache.set(cual, font);
  return font;
}
export const b64aBytes = (b) => { const s = atob(b); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
const limpioWin = (t) => [...t].filter((c) => c === "\n" || (c.charCodeAt(0) >= 32 && c.charCodeAt(0) < 0x2000) || "–—‘’“”•…€™".includes(c)).join("");

/** Elige la letra que se usa al escribir de nuevo un texto. */
export function letraParaTexto(e, cambio) {
  const pedida = cambio.letra || "orig";
  if (pedida !== "orig") return pedida;
  const r = codificarOriginal(e.info, cambio.t.replace(/\n/g, ""));
  if (r?.hex) return "orig";
  const b = (e.base || "").toLowerCase();
  return /courier|mono|consol/.test(b) ? "mono" : /times|serif(?!.*sans)|georgia|garamond|fraunces|playfair|lora|merri/.test(b) && !/sans/.test(b) ? "serif" : "sans";
}

/** Aplica el diseño a una hoja (doc de pdf-lib). */
async function aplicarHoja(doc, page, d, recursos, cache) {
  const { contenido, elementos } = analizar(page);
  const quitar = new Set(Object.keys(d.c || {}).map(Number).filter((n) => elementos[n]));
  const base = quitar.size ? sinElementos(contenido, elementos, quitar) : contenido;
  let extra = "";
  // pdf-lib necesita los recursos propios de la hoja
  page.node.normalize();
  for (const n of quitar) {
    const c = d.c[n], e = elementos[n];
    if (c.borrar) continue;
    const M = c.caja ? matrizCaja(e.caja, c.caja) : ID;
    let cambio = null;
    if (c.color || (e.tipo === "texto" && c.texto)) {
      cambio = {};
      if (c.color) { const [r, g, b] = rgb(c.color); cambio.color = `${f(r)} ${f(g)} ${f(b)} rg ${f(r)} ${f(g)} ${f(b)} RG`; }
    }
    if (e.tipo === "texto" && c.texto) {
      const tamTexto = e.estado.tam || 12;
      const escalaVista = e.tamVisto / tamTexto || 1;
      const tam = c.texto.tam ? c.texto.tam / escalaVista : tamTexto;
      const cual = letraParaTexto(e, c.texto);
      const lineas = c.texto.t.split("\n");
      if (cual === "orig") {
        cambio.tf = `/${e.estado.letra} ${f(tam)} Tf`;
        cambio.lineas = lineas.map((l) => codificarOriginal(e.info, l)?.hex || "<>");
      } else {
        const font = await letraPDF(doc, cache.letras, cual, recursos);
        const clave = cache.claves.get(page.ref.toString() + cual) || page.node.newFontDictionary("CTU", font.ref);
        cache.claves.set(page.ref.toString() + cual, clave);
        cambio.tf = `/${clave.decodeText ? clave.decodeText() : String(clave).replace(/^\//, "")} ${f(tam)} Tf`;
        cambio.lineas = lineas.map((l) => { try { return font.encodeText(ESTANDAR[cual] ? limpioWin(l) : l).toString(); } catch { return "<>"; } });
        cambio.tw = 0;
      }
      cambio.interlineado = tam * 1.25;
    }
    extra += redibujar(e, contenido, M, cambio);
  }
  for (const a of d.a || []) {
    const r = recursos[a.rec]; if (!r) continue;
    const nombre = await xobjeto(doc, page, r, a.rec, cache);
    if (!nombre) continue;
    const [x0, y0, x1, y1] = a.caja;
    extra += `q ${f(x1 - x0)} 0 0 ${f(y1 - y0)} ${f(x0)} ${f(y0)} cm /${nombre} Do Q\n`;
  }
  const todo = "q\n" + base + "\nQ\n" + extra;
  const st = doc.context.flateStream(deLatin1(todo));
  page.node.set(N("Contents"), doc.context.register(st));
}

/** Lo subido se guarda una vez en el PDF y se dibuja en un cuadrado de 1×1. */
async function xobjeto(doc, page, r, id, cache) {
  let ref = cache.xo.get(id);
  if (!ref) {
    if (r.tipo === "vector") {
      const ctx = doc.context;
      const gs = {};
      (r.gs || []).forEach((v, i) => { const [ca, CA] = Array.isArray(v) ? v : [v, v]; gs["A" + i] = ctx.obj({ Type: "ExtGState", ca, CA }); });
      const ops = `1 0 0 -1 0 1 cm ${f(1 / r.w)} 0 0 ${f(1 / r.h)} 0 0 cm\n` + r.ops;
      const st = ctx.flateStream(deLatin1(ops), { Type: "XObject", Subtype: "Form", BBox: [0, 0, 1, 1], Resources: ctx.obj({ ExtGState: ctx.obj(gs) }) });
      ref = ctx.register(st);
    } else if (r.tipo === "png" || r.tipo === "jpg") {
      const img = r.tipo === "png" ? await doc.embedPng(b64aBytes(r.datos)) : await doc.embedJpg(b64aBytes(r.datos));
      ref = img.ref;
    } else return null;
    cache.xo.set(id, ref);
  }
  const k = page.node.newXObject("Sub", ref);
  return k.decodeText ? k.decodeText() : String(k).replace(/^\//, "");
}
const rgb = (hex) => { const h = (hex || "#000").replace("#", ""); const n = parseInt(h.length === 3 ? h.replace(/./g, "$&$&") : h, 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };

/** Pone todo el diseño en el doc. */
export async function aplicarDiseno(doc, diseno, recursos = {}) {
  if (!diseno) return;
  const cache = { letras: new Map(), claves: new Map(), xo: new Map() };
  const pages = doc.getPages();
  for (const [k, d] of Object.entries(diseno)) {
    if (!hayCambios(d) || !pages[+k]) continue;
    await aplicarHoja(doc, pages[+k], d, recursos, cache);
  }
}
/** Arma un PDF de una sola hoja con su diseño, para verla mientras se edita. */
export async function vistaHoja(PDFDocument, docBase, i, d, recursos) {
  const mini = await PDFDocument.create({ updateMetadata: false });
  const [p] = await mini.copyPages(docBase, [i]);
  p.node.delete(N("Annots"));
  mini.addPage(p);
  await aplicarHoja(mini, p, d, recursos, { letras: new Map(), claves: new Map(), xo: new Map() });
  return mini.save({ useObjectStreams: false });
}

/** Caja aproximada de un texto escrito de nuevo (para el recuadro en pantalla). */
export function cajaTextoNuevo(e, c, fontMedida) {
  const tamTexto = e.estado.tam || 12, esc = e.tamVisto / tamTexto || 1;
  const tam = c.tam || e.tamVisto;
  const lineas = c.t.split("\n");
  const w = Math.max(...lineas.map((l) => fontMedida(l) * tam)) || tam;
  const ang = e.giro || 0, cos = Math.cos(ang), sin = Math.sin(ang);
  const trm = mul(e.seg[0].tm, e.estado.ctm);
  const x = trm[4], y = trm[5];
  const alto = tam * (1.25 * (lineas.length - 1)) ;
  const pts = [[0, -0.22 * tam - alto], [w, -0.22 * tam - alto], [0, 0.8 * tam], [w, 0.8 * tam]].map(([a, b]) => [x + a * cos - b * sin, y + a * sin + b * cos]);
  return [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
}
export { analizar };
