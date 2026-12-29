// Lee un PDF y arma la lista de campos y links que se editan en la pantalla.
import { PDFDocument, PDFName, PDFDict, PDFArray, PDFRef, PDFNumber, PDFString, PDFHexString, PDFRawStream, PDFStream, PDFBool, decodePDFRawStream } from "../vendor/pdf-lib.esm.min.js";
import { formaFotoDeNombre, SIMBOLOS } from "./formas.js";

export const N = (s) => PDFName.of(s);
export const nombreDe = (v) => (v instanceof PDFName ? v.decodeText() : null);
export const textoDe = (v) => (v instanceof PDFString || v instanceof PDFHexString ? v.decodeText() : v instanceof PDFName ? v.decodeText() : null);
export const numDe = (v, d = 0) => (v instanceof PDFNumber ? v.asNumber() : d);
export const refTxt = (r) => (r instanceof PDFRef ? `${r.objectNumber} ${r.generationNumber}` : null);

export async function abrirPDF(bytes) {
  return PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false, throwOnInvalidObject: false });
}

export function textoStream(ctx, v) {
  const st = v instanceof PDFRef ? ctx.lookup(v) : v;
  try {
    if (st instanceof PDFRawStream) return new TextDecoder("latin1").decode(decodePDFRawStream(st).decode());
    if (st instanceof PDFStream && st.getContents) return new TextDecoder("latin1").decode(st.getContents());
  } catch { return null; }
  return null;
}

/** Valor heredado por la cadena de padres (FT, Ff, V, DA, Q, Opt, MaxLen). */
export function heredado(ctx, d, clave) {
  let n = d, i = 0;
  while (n instanceof PDFDict && i++ < 40) {
    const v = n.get(N(clave));
    if (v !== undefined) return v instanceof PDFRef ? ctx.lookup(v) : v;
    n = n.lookup(N("Parent"));
  }
  return undefined;
}
function nombreCompleto(d) {
  const partes = []; let n = d, i = 0;
  while (n instanceof PDFDict && i++ < 40) {
    const t = n.lookup(N("T"));
    const s = textoDe(t);
    if (s != null && s !== "") partes.unshift(s);
    n = n.lookup(N("Parent"));
  }
  return partes.join(".");
}
const rectDe = (d) => {
  const r = d.lookup(N("Rect"));
  if (!(r instanceof PDFArray) || r.size() < 4) return null;
  const a = r.asArray().map((x) => numDe(x instanceof PDFRef ? null : x));
  return [Math.min(a[0], a[2]), Math.min(a[1], a[3]), Math.max(a[0], a[2]), Math.max(a[1], a[3])];
};
function hex(r, g, b) { return "#" + [r, g, b].map((x) => Math.round(Math.max(0, Math.min(1, x)) * 255).toString(16).padStart(2, "0")).join(""); }
/** Lee "/Helv 12 Tf 0 0 1 rg" */
export function leerDA(da) {
  const o = { fuente: null, tam: 0, color: "#2F2A36" };
  if (!da) return o;
  const tf = da.match(/\/([^\s/]+)\s+([\d.]+)\s+Tf/);
  if (tf) { o.fuente = tf[1]; o.tam = +tf[2]; }
  let m;
  if ((m = da.match(/([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+rg/))) o.color = hex(+m[1], +m[2], +m[3]);
  else if ((m = da.match(/([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+k/))) { const k = +m[4]; o.color = hex((1 - m[1]) * (1 - k), (1 - m[2]) * (1 - k), (1 - m[3]) * (1 - k)); }
  else if ((m = da.match(/([\d.]+)\s+g(\s|$)/))) o.color = hex(+m[1], +m[1], +m[1]);
  return o;
}
export function letraDe(fuente) {
  if (!fuente) return "Helv";
  const f = fuente.toLowerCase();
  if (/zadb|zapf|dingbat/.test(f)) return "ZaDb";
  if (/^cour|courier/.test(f)) return "Cour";
  if (/^tiro|times/.test(f)) return "TiRo";
  if (/^helv|helvetica|arial/.test(f)) return "Helv";
  return "orig";
}

/** Busca la página de un destino (array, nombre o texto). */
function paginaDeDestino(doc, dest, paginaDeRef) {
  const ctx = doc.context;
  let d = dest instanceof PDFRef ? ctx.lookup(dest) : dest;
  if (d instanceof PDFName || d instanceof PDFString || d instanceof PDFHexString) {
    const nombre = textoDe(d);
    d = buscarNombre(doc, nombre);
    if (d instanceof PDFRef) d = ctx.lookup(d);
  }
  if (d instanceof PDFDict) d = d.lookup(N("D"));
  if (d instanceof PDFArray && d.size()) {
    const p = d.get(0);
    if (p instanceof PDFRef) return paginaDeRef.get(refTxt(p)) ?? null;
    if (p instanceof PDFNumber) return p.asNumber();
  }
  return null;
}
function buscarNombre(doc, nombre) {
  const cat = doc.catalog, ctx = doc.context;
  const dests = cat.lookup(N("Dests"));
  if (dests instanceof PDFDict) { const v = dests.get(N(nombre)); if (v) return v; }
  const names = cat.lookup(N("Names"));
  const arbol = names instanceof PDFDict ? names.lookup(N("Dests")) : null;
  const buscar = (nodo, prof = 0) => {
    if (!(nodo instanceof PDFDict) || prof > 30) return null;
    const ns = nodo.lookup(N("Names"));
    if (ns instanceof PDFArray) for (let i = 0; i + 1 < ns.size(); i += 2) if (textoDe(ctx.lookup(ns.get(i)) || ns.get(i)) === nombre) return ns.get(i + 1);
    const kids = nodo.lookup(N("Kids"));
    if (kids instanceof PDFArray) for (const k of kids.asArray()) { const r = buscar(ctx.lookup(k), prof + 1); if (r) return r; }
    return null;
  };
  return buscar(arbol);
}

/** Detecta la forma de una casilla mirando su dibujo encendido. */
function formaDeAP(texto, ca) {
  const mc = texto && texto.match(/%campos (v|s):(\S+)/);
  if (mc) return mc[1] === "v" ? { tipo: "vector", id: mc[2] } : { tipo: "simbolo", ch: String.fromCharCode(+mc[2]) };
  if (texto && /\/ZaDb|ZapfDingbats/i.test(texto)) {
    const m = texto.match(/\((\\?.)\)\s*Tj/) || texto.match(/<([0-9a-fA-F]{2})>\s*Tj/);
    if (m) {
      let ch = m[1].length === 2 && /^[0-9a-f]{2}$/i.test(m[1]) && !texto.includes(`(${m[1]})`) ? String.fromCharCode(parseInt(m[1], 16)) : m[1].replace(/^\\/, "");
      if (SIMBOLOS.some((s) => s[0] === ch)) return { tipo: "simbolo", ch };
    }
  }
  if (!texto && ca && SIMBOLOS.some((s) => s[0] === ca)) return { tipo: "simbolo", ch: ca };
  return { tipo: "orig" };
}
const colorDeAP = (texto) => {
  if (!texto) return null;
  const m = texto.match(/([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+(rg|RG)/);
  if (m) return hex(+m[1], +m[2], +m[3]);
  const g = texto.match(/(^|\s)([\d.]+)\s+(g|G)\s/);
  return g ? hex(+g[2], +g[2], +g[2]) : null;
};

let siguienteId = 1;
export const nuevoId = () => "c" + (siguienteId++).toString(36) + Math.random().toString(36).slice(2, 5);

/** Arma el modelo: hojas, campos (items) y links. */
export async function leerModelo(bytes, nombreArchivo) {
  const doc = await abrirPDF(bytes);
  const ctx = doc.context;
  if (doc.isEncrypted) throw new Error("Este PDF está protegido. Sacale la contraseña y volvé a abrirlo.");
  const pages = doc.getPages();
  const paginaDeRef = new Map(pages.map((p, i) => [refTxt(p.ref), i]));
  const hojas = pages.map((p) => {
    const cb = p.getCropBox(), mb = p.getMediaBox();
    const x0 = Math.max(cb.x, mb.x), y0 = Math.max(cb.y, mb.y);
    const x1 = Math.min(cb.x + cb.width, mb.x + mb.width), y1 = Math.min(cb.y + cb.height, mb.y + mb.height);
    return { caja: [x0, y0, x1, y1], rot: ((p.getRotation().angle % 360) + 360) % 360 };
  });
  const af = doc.catalog.lookup(N("AcroForm"));
  const enArbol = new Set(), nodosArbol = [];
  const recorrer = (arr, prof = 0) => {
    if (!(arr instanceof PDFArray) || prof > 30) return;
    for (const r of arr.asArray()) {
      if (!(r instanceof PDFRef) || enArbol.has(refTxt(r))) continue;
      enArbol.add(refTxt(r)); nodosArbol.push(refTxt(r));
      const d = ctx.lookup(r);
      if (d instanceof PDFDict) recorrer(d.lookup(N("Kids")), prof + 1);
    }
  };
  if (af instanceof PDFDict) recorrer(af.lookup(N("Fields")));
  const info = {
    xfa: af instanceof PDFDict && !!af.get(N("XFA")),
    necesitaDibujos: af instanceof PDFDict && af.lookup(N("NeedAppearances")) instanceof PDFBool && af.lookup(N("NeedAppearances")).asBoolean(),
    fuentesDR: [],
    nodos: nodosArbol,
  };
  const dr = af instanceof PDFDict ? af.lookup(N("DR")) : null;
  const drFont = dr instanceof PDFDict ? dr.lookup(N("Font")) : null;
  if (drFont instanceof PDFDict) info.fuentesDR = drFont.keys().map((k) => k.decodeText());

  const items = [], links = [];
  const vistos = new Set();
  const leerWidget = (wref, w, pagina, enHoja) => {
    if (vistos.has(refTxt(wref))) return;
    vistos.add(refTxt(wref));
    const rect = rectDe(w);
    if (!rect) return;
    const campo = w.get(N("T")) !== undefined || !(w.lookup(N("Parent")) instanceof PDFDict) ? w : w.lookup(N("Parent"));
    const campoRef = campo === w ? wref : w.get(N("Parent"));
    const nombre = nombreCompleto(campo);
    const ft = nombreDe(heredado(ctx, w, "FT"));
    const ff = numDe(heredado(ctx, w, "Ff"));
    const flags = numDe(w.lookup(N("F")), 4);
    const ap = w.lookup(N("AP"));
    const apN = ap instanceof PDFDict ? ap.lookup(N("N")) : null;
    const mk = w.lookup(N("MK"));
    const ca = mk instanceof PDFDict ? textoDe(mk.lookup(N("CA"))) : null;
    const it = {
      id: nuevoId(), pagina, rect, nombre, tipo: "texto",
      oculto: !!(flags & 2) || !!(flags & 32), bloqueado: !!(ff & 1),
      orig: { w: refTxt(wref), c: refTxt(campoRef) || refTxt(wref), unido: campo === w },
      aspecto: "orig", problemas: {},
    };
    if (!enHoja) it.problemas.suelto = true;
    if (!enArbol.has(refTxt(campoRef) || refTxt(wref)) && !enArbol.has(refTxt(wref))) it.problemas.fueraDelFormulario = true;
    if (!nombre) it.problemas.sinNombre = true;
    if (!apN) it.problemas.sinDibujo = true;
    const tu = textoDe(campo.lookup(N("TU")));
    if (tu) it.ayuda = tu;

    let tipo = ft;
    if (!ft) {
      it.problemas.sinTipo = true;
      tipo = apN instanceof PDFDict && apN.keys().length > 1 ? "Btn" : "Tx";
    }
    if (tipo === "Tx") {
      const da = leerDA(textoDe(heredado(ctx, w, "DA")) || textoDe(af instanceof PDFDict ? af.lookup(N("DA")) : null));
      Object.assign(it, {
        tipo: "texto", tam: da.tam, color: da.color, letra: letraDe(da.fuente), fuenteOrig: da.fuente,
        alinear: numDe(heredado(ctx, w, "Q")), varias: !!(ff & (1 << 12)), peine: !!(ff & (1 << 24)),
        max: numDe(heredado(ctx, w, "MaxLen")) || 0, valor: textoDe(heredado(ctx, w, "V")) || "",
      });
      it.valorOrig = it.valor;
      if (!da.fuente) it.problemas.sinLetra = true;
      else if (it.letra === "orig" && !info.fuentesDR.includes(da.fuente)) it.problemas.sinLetra = true;
      if (apN instanceof PDFStream || apN instanceof PDFRef) {
        const t = textoStream(ctx, ap.get(N("N")));
        if (t == null) it.problemas.sinDibujo = true;
        else if (it.valor && !/Tj|TJ|'/.test(t)) it.problemas.dibujoViejo = true;
      } else if (apN) it.problemas.sinDibujo = true;
      if (info.necesitaDibujos && it.valor) it.problemas.dibujoViejo = true;
    } else if (tipo === "Btn") {
      if (ff & (1 << 16)) {
        if (/^foto/i.test(nombre)) Object.assign(it, { tipo: "foto", formaFoto: formaFotoDeNombre(nombre) });
        else it.tipo = "otro";
      } else {
        const estados = apN instanceof PDFDict ? apN.keys().map((k) => k.decodeText()) : [];
        const on = estados.find((k) => k !== "Off") || "Si";
        const txt = apN instanceof PDFDict && estados.includes(on) ? textoStream(ctx, apN.get(N(on))) : null;
        const as = nombreDe(w.lookup(N("AS")));
        const radio = !!(ff & (1 << 15));
        const opt = heredado(ctx, w, "Opt");
        let valor = on;
        if (radio && opt instanceof PDFArray && /^\d+$/.test(on) && +on < opt.size()) valor = textoDe(ctx.lookup(opt.get(+on)) || opt.get(+on)) || on;
        Object.assign(it, {
          tipo: radio ? "opcion" : "casilla", valorOn: valor, marcada: !!as && as !== "Off",
          forma: formaDeAP(txt, ca), colorForma: colorDeAP(txt) || "#6B4D84", contorno: /%campos \S+ c:1/.test(txt || ""), redondo: radio,
          estadoOrig: on, valorOnOrig: valor,
        });
        if (!(apN instanceof PDFDict) || !estados.includes("Off") || !estados.some((k) => k !== "Off")) it.problemas.sinDibujo = true;
        if (as && as !== "Off" && !estados.includes(as)) it.problemas.estadoRaro = true;
      }
    } else if (tipo === "Ch") {
      const opt = heredado(ctx, w, "Opt");
      const opciones = opt instanceof PDFArray ? opt.asArray().map((o) => { const v = o instanceof PDFRef ? ctx.lookup(o) : o; return v instanceof PDFArray ? textoDe(v.get(1)) || textoDe(v.get(0)) : textoDe(v); }).filter((x) => x != null) : [];
      const da = leerDA(textoDe(heredado(ctx, w, "DA")));
      const v = heredado(ctx, w, "V");
      Object.assign(it, { tipo: "lista", opciones, editable: !!(ff & (1 << 18)), valor: textoDe(v instanceof PDFArray ? v.get(0) : v) || "", tam: da.tam, color: da.color, letra: letraDe(da.fuente), fuenteOrig: da.fuente });
    } else it.tipo = "otro";
    items.push(it);
  };

  pages.forEach((p, pi) => {
    const annots = p.node.lookup(N("Annots"));
    if (!(annots instanceof PDFArray)) return;
    for (const r of annots.asArray()) {
      const a = r instanceof PDFRef ? ctx.lookup(r) : r;
      if (!(a instanceof PDFDict)) continue;
      const st = nombreDe(a.lookup(N("Subtype")));
      if (st === "Widget" && r instanceof PDFRef) leerWidget(r, a, pi, true);
      else if (st === "Link") {
        const rect = rectDe(a); if (!rect) continue;
        const l = { id: nuevoId(), pagina: pi, rect, tipo: "otro", url: "", irA: null, orig: refTxt(r), problemas: {} };
        const act = a.lookup(N("A"));
        const dest = a.get(N("Dest"));
        if (act instanceof PDFDict) {
          const s = nombreDe(act.lookup(N("S")));
          if (s === "URI") { const u = textoDe(act.lookup(N("URI"))) || ""; l.url = u; l.tipo = /^mailto:/i.test(u) ? "mail" : "web"; if (l.tipo === "mail") l.url = u.replace(/^mailto:/i, ""); }
          else if (s === "GoTo") { l.tipo = "pagina"; l.irA = paginaDeDestino(doc, act.get(N("D")), paginaDeRef); if (l.irA == null) l.problemas.sinDestino = true; }
          else l.accion = s || "?";
        } else if (dest) { l.tipo = "pagina"; l.irA = paginaDeDestino(doc, dest, paginaDeRef); if (l.irA == null) l.problemas.sinDestino = true; }
        else l.problemas.sinDestino = true;
        if (l.tipo === "web") {
          if (!l.url.trim()) l.problemas.sinDestino = true;
          else if (!/^[a-z][a-z0-9+.-]*:/i.test(l.url.trim())) l.problemas.sinHttps = true;
        }
        if (l.tipo === "pagina" && l.irA != null && (l.irA < 0 || l.irA >= pages.length)) l.problemas.sinDestino = true;
        links.push(l);
      }
    }
  });
  // widgets anotados en el formulario pero no puestos en ninguna hoja
  for (const t of nodosArbol) {
    const [o, g] = t.split(" ").map(Number);
    const d = ctx.lookup(PDFRef.of(o, g));
    if (!(d instanceof PDFDict) || d.get(N("Kids")) || !d.get(N("Rect")) || vistos.has(t)) continue;
    const pref = d.get(N("P"));
    const pi = pref instanceof PDFRef ? paginaDeRef.get(refTxt(pref)) : undefined;
    if (pi !== undefined) leerWidget(PDFRef.of(o, g), d, pi, false);
  }
  info.widgets = [...vistos];
  info.linksOrig = links.map((l) => l.orig);
  for (const it of items) if (it.orig?.c && !info.widgets.includes(it.orig.c)) info.widgets.push(it.orig.c);
  return {
    diseno: {}, recursos: {},
    nombre: nombreArchivo || "documento.pdf",
    bytes, hojas, items, links, info,
    titulo: doc.getTitle() || "",
  };
}
