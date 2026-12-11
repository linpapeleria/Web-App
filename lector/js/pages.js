// Operaciones de páginas con pdf-lib: hojas nuevas, insertar otro PDF, duplicar, borrar, girar.
import {
  PDFDocument, PDFName, PDFArray, PDFDict, PDFRef, PDFString, PDFPage, degrees, rgb
} from "../vendor/pdf-lib.esm.min.js";

const LINE = rgb(0.86, 0.83, 0.87);
const DOT = rgb(0.72, 0.68, 0.75);
let uniq = 0;
const tag = () => `${Date.now().toString(36)}${(uniq++).toString(36)}`;

async function load(bytes) {
  return PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false, throwOnInvalidObject: false });
}

async function save(doc) {
  return doc.save({ useObjectStreams: true, addDefaultPage: false, updateFieldAppearances: false });
}

export function drawPaper(page, style) {
  const { width: w, height: h } = page.getSize();
  const m = 36;
  if (style === "rayada") {
    for (let y = h - 72; y > m; y -= 24) page.drawLine({ start: { x: m, y }, end: { x: w - m, y }, thickness: 0.6, color: LINE });
  } else if (style === "cuadriculada") {
    const s = 18;
    for (let x = m; x <= w - m + 0.1; x += s) page.drawLine({ start: { x, y: m }, end: { x, y: h - m }, thickness: 0.4, color: LINE });
    for (let y = m; y <= h - m + 0.1; y += s) page.drawLine({ start: { x: m, y }, end: { x: w - m, y }, thickness: 0.4, color: LINE });
  } else if (style === "punteada") {
    const s = 18;
    for (let x = m; x <= w - m + 0.1; x += s)
      for (let y = m; y <= h - m + 0.1; y += s) page.drawCircle({ x, y, size: 0.9, color: DOT });
  }
}

/** Cuaderno nuevo con N hojas del estilo elegido. */
export async function newNotebook(style, count, cover = null, name = "Cuaderno", size = [595.28, 841.89]) {
  const doc = await PDFDocument.create();
  doc.setTitle(name || "Cuaderno");
  doc.setProducer("Cuaderno Todo en Uno · Lin Papelería Digital");
  if (cover) { // portada: imagen JPG a página completa
    const img = await doc.embedJpg(cover);
    doc.addPage(size).drawImage(img, { x: 0, y: 0, width: size[0], height: size[1] });
  }
  for (let i = 0; i < count; i++) drawPaper(doc.addPage(size), style);
  return save(doc);
}

function acroFields(doc) {
  const cat = doc.catalog;
  let af = cat.lookup(PDFName.of("AcroForm"));
  if (!(af instanceof PDFDict)) {
    af = doc.context.obj({ Fields: [] });
    cat.set(PDFName.of("AcroForm"), doc.context.register(af));
  }
  let fields = af.lookup(PDFName.of("Fields"));
  if (!(fields instanceof PDFArray)) {
    fields = doc.context.obj([]);
    af.set(PDFName.of("Fields"), fields);
  }
  return fields;
}

function annotRefs(pageNode) {
  const a = pageNode.lookup(PDFName.of("Annots"));
  return a instanceof PDFArray ? a.asArray() : [];
}

function decodeName(d, key) {
  const v = d.lookup(PDFName.of(key));
  return v ? v.toString() : null;
}

/** Copia "en blanco" de una página: mismos fondos y links, campos nuevos vacíos, sin dibujos. */
export async function duplicateBlank(bytes, index) {
  const doc = await load(bytes);
  const ctx = doc.context;
  const src = doc.getPage(index).node;
  const clone = src.clone(ctx);
  const newRef = ctx.register(clone);
  const suffix = "_copia" + tag();
  const fields = acroFields(doc);
  const newAnnots = [];
  for (const ref of annotRefs(src)) {
    const a = ctx.lookup(ref);
    if (!(a instanceof PDFDict)) continue;
    const sub = decodeName(a, "Subtype");
    if (sub !== "/Link" && sub !== "/Widget") continue; // sin tinta, notas ni imágenes
    const c = a.clone(ctx);
    c.set(PDFName.of("P"), newRef);
    if (sub === "/Widget") {
      if (c.has(PDFName.of("Parent"))) continue; // campos con padre: se omiten por seguridad
      const t = c.lookup(PDFName.of("T"));
      const name = t ? t.decodeText() : "campo";
      c.set(PDFName.of("T"), PDFString.of(name + suffix));
      const ft = decodeName(c, "FT");
      if (ft === "/Btn") {
        c.set(PDFName.of("V"), PDFName.of("Off"));
        c.set(PDFName.of("AS"), PDFName.of("Off"));
      } else {
        c.delete(PDFName.of("V"));
        c.delete(PDFName.of("AP"));
      }
      const cr = ctx.register(c);
      fields.push(cr);
      newAnnots.push(cr);
    } else {
      newAnnots.push(ctx.register(c));
    }
  }
  clone.set(PDFName.of("Annots"), ctx.obj(newAnnots));
  doc.insertPage(index + 1, PDFPage.of(clone, newRef, doc));
  return save(doc);
}

/** `count` hojas nuevas (lisas, rayadas, punteadas o cuadriculadas) después de `index` (-1 = al principio). */
export async function insertBlank(bytes, index, style, count = 1) {
  const doc = await load(bytes);
  const ref = doc.getPage(Math.max(0, Math.min(index, doc.getPageCount() - 1)));
  const { width, height } = ref.getSize();
  const rot = ref.getRotation().angle % 180 !== 0;
  const n = Math.max(1, Math.min(200, count | 0 || 1));
  for (let i = 0; i < n; i++) drawPaper(doc.insertPage(index + 1 + i, rot ? [height, width] : [width, height]), style);
  return { bytes: await save(doc), count: n };
}

/** Inserta todas las páginas de otro PDF después de `index`, con sus campos y links internos. */
export async function insertPdf(bytes, otherBytes, index) {
  const doc = await load(bytes);
  const other = await load(otherBytes);
  const ctx = other.context;
  const srcPages = other.getPages();
  const refIndex = new Map(srcPages.map((p, i) => [p.ref.toString(), i]));
  const linkFix = []; // [pageIdx, annotIdxInPage, destPageIdx, container key]
  srcPages.forEach((p, pi) => {
    annotRefs(p.node).forEach((r, ai) => {
      const a = ctx.lookup(r);
      if (!(a instanceof PDFDict)) return;
      a.delete(PDFName.of("P"));
      const check = (holder, key) => {
        const d = holder.lookup(PDFName.of(key));
        if (d instanceof PDFArray && d.size() && d.get(0) instanceof PDFRef) {
          const target = refIndex.get(d.get(0).toString());
          d.set(0, ctx.obj(null));
          if (target !== undefined) linkFix.push([pi, ai, target, key]);
        }
      };
      check(a, "Dest");
      const act = a.lookup(PDFName.of("A"));
      if (act instanceof PDFDict) check(act, "D");
    });
  });
  const copied = await doc.copyPages(other, srcPages.map((_, i) => i));
  copied.forEach((p, i) => doc.insertPage(index + 1 + i, p));
  // Links internos apuntando a las páginas nuevas
  for (const [pi, ai, target, key] of linkFix) {
    const a = doc.context.lookup(annotRefs(copied[pi].node)[ai]);
    const holder = key === "D" ? a.lookup(PDFName.of("A")) : a;
    const arr = holder.lookup(PDFName.of(key));
    arr.set(0, copied[target].ref);
  }
  // Campos: nombres únicos y registrados en el formulario
  const fields = acroFields(doc);
  const suffix = "_ins" + tag();
  const roots = new Set();
  copied.forEach(p => {
    for (const r of annotRefs(p.node)) {
      const a = doc.context.lookup(r);
      if (!(a instanceof PDFDict) || decodeName(a, "Subtype") !== "/Widget") continue;
      a.set(PDFName.of("P"), p.ref);
      let rootRef = r, root = a;
      while (root.get(PDFName.of("Parent")) instanceof PDFRef) {
        rootRef = root.get(PDFName.of("Parent"));
        root = doc.context.lookup(rootRef);
      }
      if (roots.has(rootRef.toString())) continue;
      roots.add(rootRef.toString());
      const t = root.lookup(PDFName.of("T"));
      if (t) root.set(PDFName.of("T"), PDFString.of(t.decodeText() + suffix));
      fields.push(rootRef);
    }
  });
  return { bytes: await save(doc), count: copied.length };
}

export async function deletePage(bytes, index) {
  const doc = await load(bytes);
  if (doc.getPageCount() <= 1) throw new Error("No se puede borrar la única página.");
  const node = doc.getPage(index).node;
  const gone = new Set(annotRefs(node).map(r => r.toString()));
  doc.removePage(index);
  const fields = acroFields(doc);
  for (let i = fields.size() - 1; i >= 0; i--) {
    if (gone.has(fields.get(i).toString())) fields.remove(i);
  }
  return save(doc);
}

export async function rotatePage(bytes, index, delta = 90) {
  const doc = await load(bytes);
  const p = doc.getPage(index);
  p.setRotation(degrees((p.getRotation().angle + delta + 360) % 360));
  return save(doc);
}

export async function movePage(bytes, from, to) {
  const doc = await load(bytes);
  const page = doc.getPage(from);
  doc.removePage(from);
  doc.insertPage(Math.max(0, Math.min(to, doc.getPageCount())), page);
  return save(doc);
}

/** Convierte una imagen (png/jpg) en un PDF de una página, para insertarla como hoja. */
export async function imageToPdf(file) {
  const doc = await PDFDocument.create();
  const buf = new Uint8Array(await file.arrayBuffer());
  const img = /png$/i.test(file.type) ? await doc.embedPng(buf) : await doc.embedJpg(buf);
  const page = doc.addPage([595.28, 841.89]);
  const s = Math.min(523 / img.width, 770 / img.height, 1);
  page.drawImage(img, { x: (595.28 - img.width * s) / 2, y: (841.89 - img.height * s) / 2, width: img.width * s, height: img.height * s });
  return save(doc);
}
