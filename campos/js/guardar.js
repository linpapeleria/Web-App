// Arma el PDF nuevo: vuelve a armar el formulario con los campos de la pantalla y deja los links al día.
// Los campos que no se tocaron conservan su dibujo original y sus claves (ayuda, acciones, etc.).
import { PDFName, PDFDict, PDFArray, PDFRef, PDFNumber, PDFHexString, PDFString, StandardFonts } from "../vendor/pdf-lib.esm.min.js";
import { abrirPDF, N, numDe, heredado } from "./leer.js";
import { aplicarDiseno } from "./diseno.js";
import { dibujoCasilla, rgbPDF, simboloDe, SIMBOLOS } from "./formas.js";

const SOLO_WIDGET = new Set(["Type", "Subtype", "Rect", "P", "F", "AP", "AS", "MK", "BS", "Border", "H", "StructParent", "NM", "M", "C", "OC", "A", "Contents"]);
const DEL_CAMPO = new Set(["Kids", "Parent", "T", "FT", "Ff", "V", "DV", "DA", "Q", "Opt", "MaxLen"]);
const LETRAS = { Helv: StandardFonts.Helvetica, TiRo: StandardFonts.TimesRoman, Cour: StandardFonts.Courier, ZaDb: StandardFonts.ZapfDingbats };
const f = (n) => (+(+n).toFixed(3)).toString();
const refDe = (t) => { const [o, g] = String(t).split(" ").map(Number); return PDFRef.of(o, g); };

export function normalizarURL(u) {
  const s = String(u || "").trim();
  if (!s) return "";
  if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return s;
  if (/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(s)) return "mailto:" + s;
  return "https://" + s.replace(/^\/+/, "");
}

/** Texto con solo los caracteres que la letra puede dibujar. */
function limpio(fuente, txt) {
  let o = "";
  for (const ch of String(txt || "")) { if (ch === "\n" || ch === "\r") { o += ch; continue; } try { fuente.encodeText(ch); o += ch; } catch {} }
  return o;
}
function partirLineas(fuente, tam, txt, ancho) {
  const out = [];
  for (const parrafo of String(txt).split(/\r\n|\r|\n/)) {
    let linea = "";
    for (const palabra of parrafo.split(/(\s+)/)) {
      const prueba = linea + palabra;
      if (fuente.widthOfTextAtSize(prueba, tam) <= ancho || !linea.trim()) linea = prueba;
      else { out.push(linea.trimEnd()); linea = palabra.trimStart(); }
    }
    out.push(linea);
  }
  return out;
}
/** Dibujo de un campo de texto (o de una lista) con lo que tiene escrito. */
function dibujoTexto(it, w, h, fuente, clave) {
  const color = rgbPDF(it.color || "#2F2A36");
  const txt = limpio(fuente, it.valor);
  let o = "/Tx BMC\nq\n1 1 " + f(Math.max(0, w - 2)) + " " + f(Math.max(0, h - 2)) + " re W n\n";
  if (!txt) return o + "Q\nEMC";
  const pad = 2;
  let tam = it.tam || 0;
  o += "BT\n";
  if (it.tipo === "texto" && it.peine && it.max > 0) {
    tam = tam || Math.max(4, Math.min(h * 0.7, 24));
    const celda = w / it.max;
    o += `/${clave} ${f(tam)} Tf ${color}\n`;
    [...txt].slice(0, it.max).forEach((ch, i) => {
      const cw = fuente.widthOfTextAtSize(ch, tam);
      o += `1 0 0 1 ${f(i * celda + (celda - cw) / 2)} ${f((h - tam * 0.72) / 2)} Tm ${fuente.encodeText(ch).toString()} Tj\n`;
    });
  } else if (it.tipo === "texto" && it.varias) {
    tam = tam || 12;
    const lineas = partirLineas(fuente, tam, txt, w - pad * 2);
    o += `/${clave} ${f(tam)} Tf ${color}\n`;
    let y = h - pad - tam * 0.86;
    for (const l of lineas) {
      const lw = fuente.widthOfTextAtSize(l, tam);
      const x = it.alinear === 1 ? (w - lw) / 2 : it.alinear === 2 ? w - pad - lw : pad;
      o += `1 0 0 1 ${f(x)} ${f(y)} Tm ${fuente.encodeText(l).toString()} Tj\n`;
      y -= tam * 1.16;
    }
  } else {
    if (!tam) {
      tam = Math.max(4, Math.min(h * 0.7, 24));
      const a1 = fuente.widthOfTextAtSize(txt, 1);
      if (a1 * tam > w - pad * 2) tam = Math.max(4, (w - pad * 2) / a1);
    }
    const lw = fuente.widthOfTextAtSize(txt, tam);
    const x = it.alinear === 1 ? (w - lw) / 2 : it.alinear === 2 ? w - pad - lw : pad;
    o += `/${clave} ${f(tam)} Tf ${color}\n1 0 0 1 ${f(x)} ${f((h - tam * 0.72) / 2)} Tm ${fuente.encodeText(txt).toString()} Tj\n`;
  }
  return o + "ET\nQ\nEMC";
}

function matrizGiro(rot, w, h) {
  if (rot === 90) return [0, 1, -1, 0, w, 0];
  if (rot === 180) return [-1, 0, 0, -1, w, h];
  if (rot === 270) return [0, -1, 1, 0, 0, h];
  return null;
}

export async function guardarPDF(m, { marcarTodo = false } = {}) {
  const doc = await abrirPDF(m.bytes);
  await aplicarDiseno(doc, m.diseno, m.recursos);
  const ctx = doc.context, pages = doc.getPages();
  const fuentes = {};
  for (const [k, v] of Object.entries(LETRAS)) fuentes[k] = doc.embedStandardFont(v);
  const recursos = (clave) => ctx.obj({ Font: ctx.obj({ [clave]: fuentes[clave].ref }) });
  const lookup = (t) => (t ? ctx.lookup(refDe(t)) : null);

  // formulario
  let af = doc.catalog.lookup(N("AcroForm"));
  if (!(af instanceof PDFDict)) { af = ctx.obj({}); doc.catalog.set(N("AcroForm"), ctx.register(af)); }
  if (m.info.quitarXfa) af.delete(N("XFA"));
  af.delete(N("NeedAppearances"));
  const fields = ctx.obj([]);
  af.set(N("Fields"), fields);
  let dr = af.lookup(N("DR"));
  if (!(dr instanceof PDFDict)) { dr = ctx.obj({}); af.set(N("DR"), dr); }
  let drFont = dr.lookup(N("Font"));
  if (!(drFont instanceof PDFDict)) { drFont = ctx.obj({}); dr.set(N("Font"), drFont); }
  for (const k of Object.keys(LETRAS)) if (!drFont.get(N(k))) drFont.set(N(k), fuentes[k].ref);
  if (!af.get(N("DA"))) af.set(N("DA"), PDFString.of("/Helv 0 Tf 0 g"));

  // sacar de las hojas los campos y links viejos
  const otrasAnnots = pages.map((p) => {
    const a = p.node.lookup(N("Annots"));
    const queda = [];
    if (a instanceof PDFArray) for (const r of a.asArray()) {
      const d = r instanceof PDFRef ? ctx.lookup(r) : r;
      const st = d instanceof PDFDict ? d.lookup(N("Subtype")) : null;
      const s = st instanceof PDFName ? st.decodeText() : "";
      if (s !== "Widget" && s !== "Link") queda.push(r);
    }
    return queda;
  });
  const nuevasAnnots = pages.map(() => []);

  // nombres finales: sin vacíos, sin choques de tipo y sin que un nombre sea "carpeta" de otro
  const tipoDe = new Map(), usados = new Set();
  const grupos = new Map();
  let n = 1;
  for (const it of m.items) {
    let nombre = String(it.nombre || "").trim().replace(/\.+$/, "") || `campo_${n++}`;
    const clave = it.tipo === "foto" ? "foto:" + nombre : it.tipo;
    while ((tipoDe.has(nombre) && tipoDe.get(nombre) !== clave) || (it.tipo === "otro" && grupos.has(nombre) && grupos.get(nombre)[0].orig?.c !== it.orig?.c)) nombre += "_2";
    tipoDe.set(nombre, clave); usados.add(nombre);
    if (!grupos.has(nombre)) grupos.set(nombre, []);
    grupos.get(nombre).push(it);
  }
  for (const nombre of [...grupos.keys()]) {
    const partes = nombre.split(".");
    for (let i = 1; i < partes.length; i++) {
      const pre = partes.slice(0, i).join(".");
      if (grupos.has(pre)) { const g = grupos.get(pre); grupos.delete(pre); let nn = pre + "_campo"; while (grupos.has(nn)) nn += "_2"; grupos.set(nn, g); }
    }
  }
  // carpetas (nombres con punto)
  const carpetas = new Map();
  const carpeta = (ruta) => {
    if (!ruta) return null;
    if (carpetas.has(ruta)) return carpetas.get(ruta);
    const partes = ruta.split("."), padre = carpeta(partes.slice(0, -1).join("."));
    const d = ctx.obj({ T: PDFHexString.fromText(partes.at(-1)), Kids: ctx.obj([]) });
    const r = ctx.register(d);
    if (padre) { d.set(N("Parent"), padre); ctx.lookup(padre).lookup(N("Kids")).push(r); } else fields.push(r);
    carpetas.set(ruta, r);
    return r;
  };

  const nuevoDeViejo = new Map(), reusados = new Set(), cacheDibujos = new Map();
  const copiar = (desde, hacia, filtro) => { if (desde instanceof PDFDict) for (const [k, v] of desde.entries()) if (filtro(k.decodeText())) hacia.set(k, v); };

  for (const [nombre, its] of grupos) {
    const base = its[0], tipo = base.tipo;
    const viejoC = lookup(base.orig?.c), viejoW0 = lookup(base.orig?.w);
    const F = ctx.obj({});
    // claves del campo original que no maneja la app (ayuda, acciones, formatos…)
    if (viejoC) copiar(viejoC, F, (k) => !DEL_CAMPO.has(k) && !SOLO_WIDGET.has(k));
    if (tipo === "otro" && viejoW0) {
      for (const k of ["FT", "Ff", "V", "DV", "DA", "Q", "Opt", "MaxLen"]) { const v = heredado(ctx, viejoW0, k); if (v !== undefined) F.set(N(k), v); }
    }
    const partes = nombre.split(".");
    F.set(N("T"), PDFHexString.fromText(partes.at(-1)));
    const ffViejo = viejoW0 ? numDe(heredado(ctx, viejoW0, "Ff")) : 0;
    let ff = ffViejo;
    const bit = (b, on) => { ff = on ? ff | (1 << b) : ff & ~(1 << b); };
    const daDe = (it) => {
      const clave = it.letra === "orig" && it.fuenteOrig ? it.fuenteOrig : it.letra || "Helv";
      return PDFString.of(`/${clave} ${f(it.tam || 0)} Tf ${rgbPDF(it.color || "#2F2A36")}`);
    };
    if (tipo !== "otro") bit(0, !!base.bloqueado);
    if (tipo === "texto") {
      F.set(N("FT"), N("Tx")); bit(12, !!base.varias); bit(24, !!(base.peine && base.max > 0)); bit(15, false); bit(16, false);
      F.set(N("DA"), daDe(base)); F.set(N("Q"), PDFNumber.of(base.alinear || 0));
      if (base.max > 0) F.set(N("MaxLen"), PDFNumber.of(base.max));
      if (base.valor) F.set(N("V"), PDFHexString.fromText(base.valor));
    } else if (tipo === "lista") {
      F.set(N("FT"), N("Ch")); bit(17, true); bit(18, !!base.editable);
      F.set(N("DA"), daDe(base));
      F.set(N("Opt"), ctx.obj((base.opciones || []).map((o) => PDFHexString.fromText(o))));
      if (base.valor) F.set(N("V"), PDFHexString.fromText(base.valor));
    } else if (tipo === "casilla" || tipo === "opcion") {
      F.set(N("FT"), N("Btn")); bit(16, false); bit(15, tipo === "opcion"); if (tipo === "opcion") bit(14, true);
    } else if (tipo === "foto") {
      F.set(N("FT"), N("Btn")); bit(16, true); bit(15, false);
    }
    if (tipo !== "otro" || ff) F.set(N("Ff"), PDFNumber.of(ff));

    // grupo de opciones intacto: conserva los nombres de estado y el /Opt original
    const intacto = (tipo === "opcion" || tipo === "casilla") && !!base.orig?.c && its.every((it) => it.aspecto === "orig" && it.orig?.c === base.orig.c && it.valorOn === it.valorOnOrig && !it.problemas?.sinDibujo);
    if (tipo === "opcion" && intacto && viejoW0) { const opt = heredado(ctx, viejoW0, "Opt"); if (opt) F.set(N("Opt"), opt); }
    let elegida = null;
    if (tipo === "opcion") {
      elegida = marcarTodo ? its[0] : its.find((it) => it.marcada) || null;
    }

    const widgets = its.map((it, idx) => {
      const viejoW = lookup(it.orig?.w);
      const W = ctx.obj({});
      if (viejoW) copiar(viejoW, W, (k) => SOLO_WIDGET.has(k) && !["AP", "AS", "MK", "Rect", "P", "F", "Type", "Subtype", "Parent"].includes(k));
      if (tipo === "otro" && viejoW) copiar(viejoW, W, (k) => ["AP", "AS", "MK"].includes(k));
      const hoja = m.hojas[it.pagina], page = pages[it.pagina];
      const [x0, y0, x1, y1] = it.rect, w = x1 - x0, h = y1 - y0;
      W.set(N("Type"), N("Annot")); W.set(N("Subtype"), N("Widget"));
      W.set(N("Rect"), ctx.obj([x0, y0, x1, y1].map((v) => PDFNumber.of(+v.toFixed(3)))));
      W.set(N("P"), page.ref);
      const fViejo = viejoW ? numDe(viejoW.lookup(N("F")), 4) : 4;
      W.set(N("F"), PDFNumber.of((fViejo & ~(2 | 32)) | 4 | (it.oculto ? 2 : 0)));
      if (tipo === "otro") return W;

      const rot = hoja.rot || 0;
      const dw = rot % 180 ? h : w, dh = rot % 180 ? w : h;
      const stream = (contenido, clave) => {
        const dict = { Type: "XObject", Subtype: "Form", BBox: [0, 0, dw, dh] };
        const mz = matrizGiro(rot, w, h); if (mz) dict.Matrix = mz;
        if (clave) dict.Resources = recursos(clave);
        return ctx.register(ctx.stream(contenido, dict));
      };
      const apViejo = viejoW ? viejoW.get(N("AP")) : undefined;
      const mkViejo = viejoW ? viejoW.get(N("MK")) : undefined;
      const usarViejo = it.aspecto === "orig" && apViejo && !it.problemas?.sinDibujo && !it.problemas?.dibujoViejo;
      const mk = ctx.obj({}); if (rot) mk.set(N("R"), PDFNumber.of(rot));

      if (tipo === "texto" || tipo === "lista") {
        const t = { ...it, tipo, valor: marcarTodo && !it.valor ? "Aa" : it.valor };
        if (usarViejo && !(marcarTodo && !it.valor)) { W.set(N("AP"), apViejo); if (mkViejo) W.set(N("MK"), mkViejo); }
        else {
          const clave = it.letra && it.letra !== "orig" ? it.letra : "Helv";
          W.set(N("AP"), ctx.obj({ N: stream(dibujoTexto(t, dw, dh, fuentes[clave], clave), clave) }));
          W.set(N("MK"), mkViejo && it.aspecto === "orig" ? mkViejo : mk);
        }
      } else if (tipo === "foto") {
        mk.set(N("TP"), PDFNumber.of(1));
        W.set(N("MK"), mk);
        W.set(N("AP"), ctx.obj({ N: stream("") }));
        if (!W.get(N("A"))) W.set(N("A"), ctx.obj({ S: "JavaScript", JS: PDFString.of("event.target.buttonImportIcon();") }));
      } else {
        // casilla u opción
        let onName = intacto && it.estadoOrig ? it.estadoOrig : (it.valorOn || "Si").trim() || "Si";
        if (onName === "Off") onName = "Off_";
        if (tipo === "opcion" && !intacto) {
          const iguales = its.filter((o, j) => j < idx && ((o.valorOn || "Si").trim() || "Si") === onName).length;
          if (iguales) onName += "_" + (iguales + 1);
        }
        it._onName = onName;
        const reusar = usarViejo && (it.forma?.tipo === "orig" || intacto);
        if (reusar) { W.set(N("AP"), apViejo); if (mkViejo) W.set(N("MK"), mkViejo); }
        else {
          const fo = it.forma?.tipo === "orig" ? { tipo: "vector", id: "tilde" } : it.forma;
          const d = { ...it, forma: fo, redondo: tipo === "opcion" };
          const clave = fo.tipo === "simbolo" ? "ZaDb" : null;
          const nd = ctx.obj({});
          // las casillas iguales comparten el mismo dibujo (el PDF pesa menos)
          const k = JSON.stringify([fo, d.colorForma, !!d.contorno, d.redondo, +dw.toFixed(2), +dh.toFixed(2), rot, +w.toFixed(2), +h.toFixed(2)]);
          if (!cacheDibujos.has(k)) cacheDibujos.set(k, [stream(dibujoCasilla(d, dw, dh, true, { zadb: fuentes.ZaDb }), clave), stream(dibujoCasilla(d, dw, dh, false, { zadb: fuentes.ZaDb }), clave)]);
          const [sOn, sOff] = cacheDibujos.get(k);
          nd.set(N(onName), sOn);
          nd.set(N("Off"), sOff);
          W.set(N("AP"), ctx.obj({ N: nd }));
          const ca = fo.tipo === "simbolo" ? fo.ch : ({ tilde: "4", cruz: "8", circulo: "l", cuadrado: "n", rombo: "u", estrella: "H", corazon: "\u00aa" })[fo.id] || "4";
          mk.set(N("CA"), PDFString.of(ca));
          W.set(N("MK"), mk);
        }
        const on = tipo === "opcion" ? elegida === it : (marcarTodo || it.marcada);
        W.set(N("AS"), N(on ? onName : "Off"));
      }
      return W;
    });
    if (tipo === "casilla") F.set(N("V"), N(marcarTodo || base.marcada ? base._onName || "Si" : "Off"));
    if (tipo === "opcion") F.set(N("V"), N(elegida ? elegida._onName : "Off"));

    // un solo widget: campo y widget juntos (lo leen todas las apps)
    let refCampo;
    if (widgets.length === 1) {
      for (const [k, v] of widgets[0].entries()) F.set(k, v);
      refCampo = ctx.register(F);
      nuevasAnnots[its[0].pagina].push(refCampo);
    } else {
      refCampo = ctx.register(F);
      const kids = ctx.obj([]);
      widgets.forEach((W, i) => { W.set(N("Parent"), refCampo); const r = ctx.register(W); kids.push(r); nuevasAnnots[its[i].pagina].push(r); });
      F.set(N("Kids"), kids);
    }
    const padre = carpeta(partes.slice(0, -1).join("."));
    if (padre) { F.set(N("Parent"), padre); ctx.lookup(padre).lookup(N("Kids")).push(refCampo); } else fields.push(refCampo);
    for (const it of its) if (it.orig?.c) nuevoDeViejo.set(it.orig.c, refCampo);
    // las piezas de dibujo que se reusan no se borran
    for (const it of its) { const vw = lookup(it.orig?.w); const ap = vw?.get(N("AP")); if (ap instanceof PDFRef) reusados.add(`${ap.objectNumber} ${ap.generationNumber}`); }
  }

  // orden de cálculo (si había)
  const co = af.lookup(N("CO"));
  if (co instanceof PDFArray) {
    const nuevo = co.asArray().map((r) => (r instanceof PDFRef ? nuevoDeViejo.get(`${r.objectNumber} ${r.generationNumber}`) : null)).filter(Boolean);
    if (nuevo.length) af.set(N("CO"), ctx.obj(nuevo)); else af.delete(N("CO"));
  }

  // links
  const linksVistos = new Set();
  const linksDe = pages.map(() => []);
  for (const l of m.links) {
    const viejo = l.orig ? ctx.lookup(refDe(l.orig)) : null;
    let d, ref;
    if (viejo instanceof PDFDict) { d = viejo; ref = refDe(l.orig); linksVistos.add(l.orig); }
    else { d = ctx.obj({ Type: "Annot", Subtype: "Link", Border: [0, 0, 0] }); ref = ctx.register(d); }
    d.set(N("Rect"), ctx.obj(l.rect.map((v) => PDFNumber.of(+v.toFixed(3)))));
    if (!viejo || l.cambiado) {
      d.delete(N("A")); d.delete(N("Dest"));
      if (l.tipo === "web" || l.tipo === "mail") {
        const u = l.tipo === "mail" ? "mailto:" + String(l.url || "").trim().replace(/^mailto:/i, "") : normalizarURL(l.url);
        if (u) d.set(N("A"), ctx.obj({ S: "URI", URI: PDFString.of(u) }));
      } else if (l.tipo === "pagina" && l.irA != null && pages[l.irA]) {
        d.set(N("Dest"), ctx.obj([pages[l.irA].ref, N("Fit")]));
      }
      if (!viejo) d.set(N("Border"), ctx.obj([0, 0, 0]));
    }
    d.set(N("P"), pages[l.pagina].ref);
    linksDe[l.pagina].push(ref);
  }
  pages.forEach((p, i) => {
    const todas = [...otrasAnnots[i], ...linksDe[i], ...nuevasAnnots[i]];
    if (todas.length) p.node.set(N("Annots"), ctx.obj(todas));
    else p.node.delete(N("Annots"));
  });

  // borrar lo viejo que ya no se usa (campos, carpetas y links borrados)
  const viejos = new Set([...(m.info.nodos || []), ...(m.info.widgets || []), ...(m.info.linksOrig || [])]);
  for (const t of viejos) if (!reusados.has(t) && !linksVistos.has(t)) { try { ctx.delete(refDe(t)); } catch {} }
  return doc.save({ updateFieldAppearances: false });
}

export { SIMBOLOS, simboloDe };
