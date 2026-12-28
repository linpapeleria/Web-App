// Operaciones de páginas con pdf-lib: hojas nuevas, insertar otro PDF, duplicar, borrar, girar.
import {
  PDFDocument, PDFName, PDFArray, PDFDict, PDFRef, PDFString, PDFPage, PDFRawStream, decodePDFRawStream, degrees, rgb, StandardFonts, PDFTextField
} from "../vendor/pdf-lib.esm.min.js";

// colores de las hojas: se pueden cambiar en cada tanda (papel, renglones y detalles de las plantillas)
const LINE0 = rgb(0.86, 0.83, 0.87), DOT0 = rgb(0.72, 0.68, 0.75);
let LINE = LINE0, DOT = DOT0;
const hexRgb = hex => /^#[0-9a-f]{6}$/i.test(hex || "") ? [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255) : null;
const mixRgb = (c, t, k) => rgb(...c.map((v, i) => v + (t[i] - v) * k));
let uniq = 0;
const tag = () => `${Date.now().toString(36)}${(uniq++).toString(36)}`;

// las hojas hechas en la app llevan esta marca: solo esas llevan la firma de Lin al imprimir
const LIN = PDFName.of("LinPapeleria");
const markLin = page => { try { page.node.set(LIN, PDFName.of("Si")); } catch {} return page; };

async function load(bytes) {
  return PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false, throwOnInvalidObject: false });
}

async function save(doc) {
  return doc.save({ useObjectStreams: true, addDefaultPage: false, updateFieldAppearances: false });
}

// hojas para tipear: un solo cuadro de texto por hoja, con renglones cada TYPE_GAP puntos
// (lo que se escribe cae sobre los renglones). TYPE_FONT * 1.35 = TYPE_GAP: así el PDF guardado
// también deja cada línea sobre su renglón.
export const TYPE_GAP = 18, TYPE_FONT = TYPE_GAP / 1.35;
const TYPING = { tipeable: "rayada", "tipeable-punteada": "punteada", "tipeable-cuadriculada": "cuadriculada" };

/** colors: el color del papel (texto "#rrggbb") o { bg, line, accent } */
export async function drawPaper(page, style, doc = null, colors = null) {
  const c = typeof colors === "string" ? { bg: colors } : colors || {};
  const ln = hexRgb(c.line), ac = hexRgb(c.accent);
  LINE = ln ? rgb(...ln) : LINE0; DOT = ln ? mixRgb(ln, [0, 0, 0], 0.18) : DOT0;
  PLUM_C = ac ? rgb(...ac) : PLUM0; SOFT = ac ? mixRgb(ac, [1, 1, 1], 0.9) : SOFT0;
  try { await drawPaperInner(page, style, doc, c.bg); }
  finally { LINE = LINE0; DOT = DOT0; PLUM_C = PLUM0; SOFT = SOFT0; }
}
async function drawPaperInner(page, style, doc, bg) {
  markLin(page);
  const { width: w, height: h } = page.getSize();
  const m = 36;
  // color del papel (lo que viene después se dibuja encima)
  if (hexRgb(bg)) page.drawRectangle({ x: 0, y: 0, width: w, height: h, color: rgb(...hexRgb(bg)) });
  if (TYPING[style]) { typingPage(page, TYPING[style], doc, w, h, m); return; }
  // plantilla para tipear, o su versión "-lapiz": el mismo dibujo sin cuadros para tipear
  const base = style.replace(/-lapiz$/, "");
  if (TEMPLATES[base]) {
    if (!doc) return;
    HAND = base !== style;
    try { await TEMPLATES[base](page, doc, w, h, m); } finally { HAND = false; }
    return;
  }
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

/** Hoja para tipear (rayada, punteada o cuadriculada): los renglones caen cada TYPE_GAP y
    un único cuadro de texto ocupa toda la hoja, sin fondo ni borde. */
function typingPage(page, kind, doc, w, h, m) {
  const g = TYPE_GAP, top = h - 72;
  const rows = [];
  for (let y = top; y > m + 4; y -= g) rows.push(y);
  const last = rows[rows.length - 1];
  if (kind === "rayada") {
    for (const y of rows) page.drawLine({ start: { x: m, y }, end: { x: w - m, y }, thickness: 0.6, color: LINE });
  } else {
    // la grilla va desde el borde izquierdo y por los mismos renglones (un renglón más arriba)
    const ys = [top + g, ...rows];
    const xs = []; for (let x = m; x <= w - m + 0.1; x += g) xs.push(x);
    if (kind === "cuadriculada") {
      for (const x of xs) page.drawLine({ start: { x, y: last }, end: { x, y: top + g }, thickness: 0.4, color: LINE });
      for (const y of ys) page.drawLine({ start: { x: xs[0], y }, end: { x: xs[xs.length - 1], y }, thickness: 0.4, color: LINE });
    } else {
      for (const x of xs) for (const y of ys) page.drawCircle({ x, y, size: 0.9, color: DOT });
    }
  }
  if (!doc) return;
  const form = doc.getForm();
  const f = form.createTextField(`hoja_${tag()}`);
  f.enableMultiline();
  // la primera línea escrita apoya en el primer renglón; el cuadro termina bajo el último
  const yTop = top + g - 5, yBot = last - 6;
  f.addToPage(page, { x: m, y: yBot, width: w - 2 * m, height: yTop - yBot, borderWidth: 0,
    backgroundColor: undefined, borderColor: undefined, textColor: rgb(0.18, 0.16, 0.21) });
  f.setFontSize(TYPE_FONT);
}

/* ---------- plantillas para tipear: semanal, mensual, hábitos y pendientes ---------- */
const PLUM0 = rgb(0.42, 0.30, 0.52), INK = rgb(0.18, 0.16, 0.21), SOFT0 = rgb(0.96, 0.94, 0.97);
let PLUM_C = PLUM0, SOFT = SOFT0;
const fontCache = new WeakMap();
async function labelFont(doc) {
  if (!fontCache.has(doc)) fontCache.set(doc, { reg: await doc.embedFont(StandardFonts.Helvetica), bold: await doc.embedFont(StandardFonts.HelveticaBold) });
  return fontCache.get(doc);
}
let HAND = false; // versión para lápiz: se dibuja todo, pero sin cuadros para tipear ni casillas
function field(doc, page, x, y, w, h, { multi = false, size = 11, name = "campo" } = {}) {
  if (HAND) return null;
  const f = doc.getForm().createTextField(`${name}_${tag()}`);
  if (multi) f.enableMultiline();
  f.addToPage(page, { x, y, width: w, height: h, borderWidth: 0, backgroundColor: undefined, borderColor: undefined, textColor: INK });
  f.setFontSize(size);
  return f;
}
/* Un renglón para tipear: el cuadro se acomoda para que la letra apoye sobre la línea (lineY),
   no flotando arriba de ella. */
function lineField(doc, page, x, lineY, w, size, name) {
  const fh = size * 1.5, center = lineY + 2.5 + size * 0.35;
  return field(doc, page, x, center - fh / 2, w, fh, { size, name });
}
/* Varios renglones (cada "gap" puntos, del primero al último): mismo truco que las hojas para
   tipear, con la letra en proporción al renglón para que cada línea escrita caiga sobre una línea. */
function linedField(doc, page, x, w, firstLine, lastLine, gap, name) {
  const yTop = firstLine + gap - 1.5, yBot = lastLine - 2.5;
  // el nombre empieza con "renglones_" para que la app use el alto de renglón justo (ver app.css)
  const f = field(doc, page, x, yBot, w, yTop - yBot, { multi: true, size: gap / 1.35, name: "renglones_" + name });
  return f;
}
function check(doc, page, x, y, s) {
  // el cuadrito va dibujado en la hoja; la casilla no lleva borde propio, así no se ven dos cuadros encimados
  page.drawRectangle({ x, y, width: s, height: s, borderWidth: 1, borderColor: PLUM_C });
  if (HAND) return null;
  const c = doc.getForm().createCheckBox(`tilde_${tag()}`);
  c.addToPage(page, { x: x + 2.5, y: y + 2.5, width: s - 5, height: s - 5, borderWidth: 0, textColor: PLUM_C });
  // dibujo propio y transparente: así la casilla toma el color del recuadro donde está (sin cuadrado blanco)
  for (const wd of c.acroField.getWidgets()) clearCheckWidget(doc.context, wd.dict, s - 5, s - 5);
  return c;
}
/* la casilla sin fondo ni borde: apagada no dibuja nada; tildada, una tilde violeta */
function clearCheckWidget(ctx, dict, w, h) {
  const ap = dict.lookup(PDFName.of("AP")), n = ap instanceof PDFDict ? ap.lookup(PDFName.of("N")) : null;
  const onKey = (n instanceof PDFDict ? n.keys().map(k => k.decodeText()).find(k => k !== "Off") : null) || "Yes";
  const f = v => (Math.round(v * 100) / 100).toString();
  const on = ctx.stream(`%cuaderno\nq 0.42 0.30 0.52 RG ${f(Math.max(1, w * 0.14))} w 1 J 1 j ${f(w * 0.18)} ${f(h * 0.52)} m ${f(w * 0.42)} ${f(h * 0.26)} l ${f(w * 0.84)} ${f(h * 0.78)} l S Q`, { Type: "XObject", Subtype: "Form", BBox: [0, 0, w, h] });
  const off = ctx.stream("%cuaderno\nq\nQ", { Type: "XObject", Subtype: "Form", BBox: [0, 0, w, h] });
  const nd = ctx.obj({}); nd.set(PDFName.of(onKey), ctx.register(on)); nd.set(PDFName.of("Off"), ctx.register(off));
  dict.set(PDFName.of("AP"), ctx.obj({ N: nd }));
  const mk = dict.lookup(PDFName.of("MK"));
  if (mk instanceof PDFDict) { mk.delete(PDFName.of("BG")); mk.delete(PDFName.of("BC")); }
  dict.delete(PDFName.of("BS"));
}
/* arregla las casillas de las plantillas hechas antes (tenían un cuadrado blanco encima del color) */
export async function clearTemplateChecks(bytes) {
  const doc = await load(bytes), ctx = doc.context;
  let count = 0;
  for (const page of doc.getPages()) {
    for (const ref of annotRefs(page.node)) {
      const a = ctx.lookup(ref);
      if (!(a instanceof PDFDict)) continue;
      const parent = a.lookup(PDFName.of("Parent")), tObj = a.lookup(PDFName.of("T")) || (parent instanceof PDFDict ? parent.lookup(PDFName.of("T")) : null);
      const t = tObj?.decodeText ? tObj.decodeText() : "";
      if (!/^tilde_/.test(t)) continue;
      const ap = a.lookup(PDFName.of("AP")), n = ap instanceof PDFDict ? ap.lookup(PDFName.of("N")) : null;
      if (n instanceof PDFDict && n.keys().map(k => streamText(n.lookup(k))).join(" ").includes("%cuaderno")) continue;
      const r = a.lookup(PDFName.of("Rect")).asArray().map(x => x.asNumber());
      clearCheckWidget(ctx, a, Math.abs(r[2] - r[0]), Math.abs(r[3] - r[1]));
      count++;
    }
  }
  if (!count) return { bytes, count: 0 };
  return { bytes: await save(doc), count };
}
/* Lugar para una foto (plantillas de álbum): un marco punteado con una camarita, que se ve impreso,
   y encima un botón invisible llamado "foto_<forma>" que la app convierte en lugar para fotos:
   se toca, se elige la foto y se abre el editor (recorte, filtro y borde) con esa forma. */
/* dibuja la forma de un lugar para foto (o su sombra) */
function slotShape(page, shape, x, y, w, h, o) {
  if (shape === "circulo") page.drawEllipse({ x: x + w / 2, y: y + h / 2, xScale: w / 2, yScale: h / 2, ...o });
  else if (shape === "corazon") {
    const sx = w / 100, sy = h / 92, P = (X, Y) => `${(X * sx).toFixed(2)} ${(Y * sy).toFixed(2)}`;
    page.drawSvgPath(`M${P(50, 92)} C${P(37, 79)} ${P(3, 58)} ${P(3, 29)} C${P(3, 10)} ${P(17, 0)} ${P(29, 0)} C${P(41, 0)} ${P(48, 7)} ${P(50, 17)} C${P(52, 7)} ${P(59, 0)} ${P(71, 0)} C${P(83, 0)} ${P(97, 10)} ${P(97, 29)} C${P(97, 58)} ${P(63, 79)} ${P(50, 92)} Z`, { x, y: y + h, ...o });
  }
  else if (shape === "redondeada") {
    const r = Math.min(w, h) * 0.1;
    page.drawSvgPath(`M ${r} 0 H ${w - r} Q ${w} 0 ${w} ${r} V ${h - r} Q ${w} ${h} ${w - r} ${h} H ${r} Q 0 ${h} 0 ${h - r} V ${r} Q 0 0 ${r} 0 Z`, { x, y: y + h, ...o });
  } else page.drawRectangle({ x, y, width: w, height: h, ...o });
}
/* sombra suave abajo a la derecha, como algo pegado sobre el papel */
function softShadow(page, shape, x, y, w, h) {
  const k = Math.max(2.5, Math.min(w, h) * 0.018);
  for (let i = 4; i >= 1; i--) {
    const d = k * i / 2.2, g = k * (i - 1) * 0.25;
    slotShape(page, shape, x + d - g, y - d - g, w + 2 * g, h + 2 * g, { color: rgb(0.27, 0.2, 0.3), opacity: 0.045 });
  }
}
function photoSlot(doc, page, x, y, w, h, shape = "recta", shadow = true) {
  if (shadow) softShadow(page, shape, x, y, w, h);
  slotShape(page, shape, x, y, w, h, { color: rgb(1, 1, 1) });
  slotShape(page, shape, x, y, w, h, { borderColor: PLUM_C, borderWidth: 1, borderDashArray: [4, 3], borderOpacity: 0.55, color: SOFT, opacity: 0.6 });
  // camarita en el centro
  const c = Math.min(w, h) * 0.16, cx = x + w / 2, cy = y + h / 2;
  page.drawRectangle({ x: cx - c / 2, y: cy - c * 0.36, width: c, height: c * 0.72, borderColor: PLUM_C, borderWidth: 1.1, borderOpacity: 0.5 });
  page.drawRectangle({ x: cx - c * 0.18, y: cy + c * 0.36, width: c * 0.36, height: c * 0.12, borderColor: PLUM_C, borderWidth: 1.1, borderOpacity: 0.5 });
  page.drawCircle({ x: cx, y: cy, size: c * 0.2, borderColor: PLUM_C, borderWidth: 1.1, borderOpacity: 0.5 });
  const b = doc.getForm().createButton(`foto_${shape}_${tag()}`);
  b.addToPage("", page, { x, y, width: w, height: h, borderWidth: 0 });
  // sin dibujo propio: el marco ya está en la hoja y la foto la pone la app encima
  for (const wd of b.acroField.getWidgets()) { wd.dict.delete(PDFName.of("AP")); wd.dict.delete(PDFName.of("MK")); }
  return b;
}
async function heading(page, doc, text, x, y, size = 22) {
  const F = await labelFont(doc);
  page.drawText(text, { x, y, size, font: F.bold, color: PLUM_C });
}
const box = (page, x, y, w, h, fill = false) => page.drawRectangle({ x, y, width: w, height: h, borderWidth: 0.8, borderColor: LINE, color: fill ? SOFT : undefined });
/* renglones de x a x+w desde "top" hacia abajo, cada "gap"; devuelve el último */
function rules(page, x, w, top, bottom, gap = 18, thick = 0.5) {
  let last = top;
  for (let y = top; y > bottom + 2; y -= gap) { page.drawLine({ start: { x, y }, end: { x: x + w, y }, thickness: thick, color: LINE }); last = y; }
  return last;
}
/* renglones con su cuadro para tipear */
function ruledBox(doc, page, x, w, top, bottom, name, gap = 18) {
  const last = rules(page, x, w, top, bottom, gap);
  if (last < top) linedField(doc, page, x, w, top, last, gap, name);
}
/* encabezado de plantilla con un renglón a la derecha (fecha o tema) */
async function titled(page, doc, w, h, m, title, right = "Fecha", rw = 136) {
  const F = await labelFont(doc);
  // en hojas chicas el renglón se achica y el título baja de tamaño para no pisar la etiqueta
  rw = Math.min(rw, (w - 2 * m) * 0.3);
  const lw = F.reg.widthOfTextAtSize(right, 11);
  const avail = w - 2 * m - rw - lw - 8 - 16;
  let size = 22; while (size > 12 && F.bold.widthOfTextAtSize(title, size) > avail) size -= 1;
  await heading(page, doc, title, m, h - 70, size);
  page.drawText(right, { x: w - m - rw - lw - 8, y: h - 66, size: 11, font: F.reg, color: PLUM_C });
  page.drawLine({ start: { x: w - m - rw, y: h - 68 }, end: { x: w - m, y: h - 68 }, thickness: 0.6, color: LINE });
  lineField(doc, page, w - m - rw + 2, h - 68, rw - 2, 11, "dato");
  return F;
}
function label(page, F, text, x, y, size = 10, maxW = 0) {
  // con un ancho máximo, la etiqueta se achica para entrar (sin pisar lo de al lado)
  if (maxW) while (size > 6.5 && F.bold.widthOfTextAtSize(text, size) > maxW) size -= 0.5;
  page.drawText(text, { x, y, size, font: F.bold, color: PLUM_C });
}
/* recuadro con banda de título; devuelve el alto útil debajo de la banda */
function band(page, F, text, x, y, w, h, bh = 22) {
  box(page, x, y, w, h);
  page.drawRectangle({ x, y: y + h - bh, width: w, height: bh, color: SOFT });
  label(page, F, text, x + 9, y + h - bh + 7, 10);
  return h - bh;
}
const TEMPLATES = {
  async semanal(page, doc, w, h, m) {
    const F = await labelFont(doc);
    await heading(page, doc, "Mi semana", m, h - 70);
    page.drawText("Del", { x: w - m - 190, y: h - 66, size: 11, font: F.reg, color: PLUM_C });
    page.drawLine({ start: { x: w - m - 168, y: h - 68 }, end: { x: w - m, y: h - 68 }, thickness: 0.6, color: LINE });
    lineField(doc, page, w - m - 166, h - 68, 166, 11, "semana");
    const days = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo", "Notas"];
    const top = h - 92, gap = 10, cw = (w - 2 * m - gap) / 2, ch = (top - m - 3 * gap) / 4;
    days.forEach((d, i) => {
      const x = m + (i % 2) * (cw + gap), y = top - (Math.floor(i / 2) + 1) * ch - Math.floor(i / 2) * gap;
      box(page, x, y, cw, ch);
      page.drawRectangle({ x, y: y + ch - 22, width: cw, height: 22, color: SOFT });
      page.drawText(d, { x: x + 10, y: y + ch - 16, size: 11, font: F.bold, color: PLUM_C });
      let last = 0;
      for (let ly = y + ch - 22 - 18; ly > y + 6; ly -= 18) { page.drawLine({ start: { x: x + 8, y: ly }, end: { x: x + cw - 8, y: ly }, thickness: 0.4, color: LINE }); last = ly; }
      linedField(doc, page, x + 8, cw - 16, y + ch - 22 - 18, last, 18, "dia");
    });
  },
  async mensual(page, doc, w, h, m) {
    const F = await labelFont(doc);
    await heading(page, doc, "Mes:", m, h - 70);
    page.drawLine({ start: { x: m + 62, y: h - 72 }, end: { x: m + 300, y: h - 72 }, thickness: 0.6, color: LINE });
    lineField(doc, page, m + 64, h - 72, 236, 16, "mes");
    const names = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
    const top = h - 96, cw = (w - 2 * m) / 7, head = 20, ch = (top - head - m - 110) / 6;
    names.forEach((n, i) => {
      page.drawRectangle({ x: m + i * cw, y: top - head, width: cw, height: head, color: SOFT });
      page.drawText(n, { x: m + i * cw + cw / 2 - F.bold.widthOfTextAtSize(n, 10) / 2, y: top - 14, size: 10, font: F.bold, color: PLUM_C });
    });
    for (let r = 0; r < 6; r++) for (let c = 0; c < 7; c++) {
      const x = m + c * cw, y = top - head - (r + 1) * ch;
      box(page, x, y, cw, ch);
      field(doc, page, x + 2, y + 2, cw - 4, ch - 4, { multi: true, size: 8, name: "celda" });
    }
    const ny = m + 96;
    page.drawText("Objetivos y notas del mes", { x: m, y: ny, size: 11, font: F.bold, color: PLUM_C });
    let lastN = 0;
    for (let ly = ny - 20; ly > m; ly -= 18) { page.drawLine({ start: { x: m, y: ly }, end: { x: w - m, y: ly }, thickness: 0.5, color: LINE }); lastN = ly; }
    linedField(doc, page, m, w - 2 * m, ny - 20, lastN, 18, "notas");
  },
  async habitos(page, doc, w, h, m) {
    const F = await labelFont(doc);
    await heading(page, doc, "Hábitos de la semana", m, h - 70);
    const days = ["L", "M", "M", "J", "V", "S", "D"];
    const top = h - 100, rows = Math.max(6, Math.min(16, Math.floor((top - m - 60) / 22) - 1)), rh = (top - m - 60) / (rows + 1), col = 30, nameW = w - 2 * m - days.length * col;
    page.drawRectangle({ x: m, y: top - rh, width: w - 2 * m, height: rh, color: SOFT });
    page.drawText("Hábito", { x: m + 8, y: top - rh + rh / 2 - 4, size: 11, font: F.bold, color: PLUM_C });
    days.forEach((d, i) => page.drawText(d, { x: m + nameW + i * col + col / 2 - 3.5, y: top - rh + rh / 2 - 4, size: 11, font: F.bold, color: PLUM_C }));
    for (let r = 1; r <= rows; r++) {
      const y = top - (r + 1) * rh;
      page.drawLine({ start: { x: m, y }, end: { x: w - m, y }, thickness: 0.5, color: LINE });
      lineField(doc, page, m + 4, y, nameW - 10, 11, "habito");
      days.forEach((_, i) => check(doc, page, m + nameW + i * col + (col - 14) / 2, y + (rh - 14) / 2, 14));
    }
    page.drawText("Cómo me fue", { x: m, y: m + 44, size: 11, font: F.bold, color: PLUM_C });
    page.drawLine({ start: { x: m, y: m + 20 }, end: { x: w - m, y: m + 20 }, thickness: 0.5, color: LINE });
    page.drawLine({ start: { x: m, y: m + 2 }, end: { x: w - m, y: m + 2 }, thickness: 0.5, color: LINE });
    linedField(doc, page, m, w - 2 * m, m + 20, m + 2, 18, "resumen");
  },
  async rutina(page, doc, w, h, m) {
    const F = await titled(page, doc, w, h, m, "Mi rutina", "Fecha", 136);
    // renglones más bajos si la hoja es apaisada, así las tres partes y las notas entran
    const parts = ["Mañana", "Tarde", "Noche"], head = 24, gap = 14, avail = h - 96 - m - 70 - 3 * (head + gap);
    const rows = Math.max(2, Math.min(6, Math.floor(avail / (3 * 18))));
    const rh = Math.min(24, avail / (3 * rows));
    let y = h - 96;
    for (const name of parts) {
      page.drawRectangle({ x: m, y: y - head, width: w - 2 * m, height: head, color: SOFT });
      page.drawText(name, { x: m + 10, y: y - 16, size: 12, font: F.bold, color: PLUM_C });
      y -= head;
      for (let r = 0; r < rows; r++) {
        y -= rh;
        const cs = Math.min(14, rh - 6);
        check(doc, page, m + 4, y + 4 + (14 - cs) / 2 * (rh < 24 ? 0 : 1), cs);
        page.drawLine({ start: { x: m + 28, y: y + 2 }, end: { x: w - m, y: y + 2 }, thickness: 0.5, color: LINE });
        lineField(doc, page, m + 30, y + 2, w - 2 * m - 32, Math.min(12, rh * 0.5), "rutina");
      }
      y -= gap;
    }
    page.drawText("Notas", { x: m, y: y - 14, size: 11, font: F.bold, color: PLUM_C });
    let lastR = 0;
    for (let ly = y - 34; ly > m; ly -= 18) { page.drawLine({ start: { x: m, y: ly }, end: { x: w - m, y: ly }, thickness: 0.5, color: LINE }); lastR = ly; }
    linedField(doc, page, m, w - 2 * m, y - 34, lastR, 18, "notas");
  },
  /* Método Alastair: a la izquierda una columna por día, a la derecha la tarea.
     Se marca el día en que se planea hacer cada tarea y se tilda al terminarla. */
  async alastair(page, doc, w, h, m) {
    const F = await titled(page, doc, w, h, m, "Método Alastair", "Semana del", 136);
    const days = ["L", "M", "M", "J", "V", "S", "D"], col = 22, top = h - 96, legendH = 46;
    const rows = Math.max(8, Math.min(24, Math.floor((top - m - legendH - 24) / 18))), rh = (top - m - legendH - 24) / rows, taskX = m + days.length * col + 8;
    page.drawRectangle({ x: m, y: top - 24, width: w - 2 * m, height: 24, color: SOFT });
    days.forEach((d, i) => page.drawText(d, { x: m + i * col + col / 2 - F.bold.widthOfTextAtSize(d, 10) / 2, y: top - 16, size: 10, font: F.bold, color: PLUM_C }));
    page.drawText("Tarea", { x: taskX + 4, y: top - 16, size: 10, font: F.bold, color: PLUM_C });
    for (let i = 0; i <= days.length; i++) page.drawLine({ start: { x: m + i * col, y: top - 24 - rows * rh }, end: { x: m + i * col, y: top }, thickness: 0.4, color: LINE });
    for (let r = 1; r <= rows; r++) {
      const y = top - 24 - r * rh;
      page.drawLine({ start: { x: m, y }, end: { x: w - m, y }, thickness: 0.5, color: LINE });
      days.forEach((_, i) => check(doc, page, m + i * col + (col - 11) / 2, y + (rh - 11) / 2, 11));
      lineField(doc, page, taskX + 2, y, w - m - taskX - 4, Math.min(11, rh * 0.55), "tarea");
    }
    const ly = m + legendH - 12;
    page.drawText("Cómo se usa:", { x: m, y: ly, size: 9, font: F.bold, color: PLUM_C });
    page.drawText("Anota la tarea a la derecha y marca el día en que piensas hacerla. Si la terminas, déjala tildada.", { x: m, y: ly - 13, size: 9, font: F.reg, color: INK });
    page.drawText("Si la pasas a otro día, marca el día nuevo. Así ves de un vistazo cómo viene tu semana.", { x: m, y: ly - 25, size: 9, font: F.reg, color: INK });
  },
  /* ---------- plantillas de estudio ---------- */
  /* Cornell: preguntas a la izquierda, apuntes a la derecha y un resumen abajo */
  async cornell(page, doc, w, h, m) {
    const F = await titled(page, doc, w, h, m, "Apuntes Cornell", "Tema", 160);
    const top = h - 92, sumH = 132, colW = (w - 2 * m) * 0.3, gap = 10;
    const bodyB = m + sumH + gap, rightX = m + colW + gap, rightW = w - m - rightX;
    // en hojas chicas la etiqueta larga no entra: va una más corta, sin achicar tanto la letra
    label(page, F, F.bold.widthOfTextAtSize("Preguntas y palabras clave", 8.5) <= colW - 2 ? "Preguntas y palabras clave" : "Preguntas y claves", m, top - 14, 10, colW - 2);
    label(page, F, "Apuntes", rightX, top - 14, 10, rightW);
    page.drawLine({ start: { x: m + colW + gap / 2, y: bodyB }, end: { x: m + colW + gap / 2, y: top - 2 }, thickness: 1, color: PLUM_C, opacity: 0.35 });
    ruledBox(doc, page, m, colW, top - 38, bodyB, "claves");
    ruledBox(doc, page, rightX, rightW, top - 38, bodyB, "apuntes");
    const sh = band(page, F, "Resumen con mis palabras", m, m, w - 2 * m, sumH);
    ruledBox(doc, page, m + 8, w - 2 * m - 16, m + sh - 18, m + 4, "resumen");
  },
  /* Mapa mental: el tema en el centro y seis ramas */
  async mapa(page, doc, w, h, m) {
    const F = await titled(page, doc, w, h, m, "Mapa mental");
    const cx = w / 2, cy = (h - 92 + m) / 2, rx = 96, ry = 44;
    // arriba y abajo, cuadros anchos; en el medio, más angostos y pegados a los bordes,
    // así no se meten debajo del óvalo del tema
    const bw = (w - 2 * m - 20) / 2 - 40, bwMid = (w - 2 * m - 2 * rx) / 2 - 16, bh = Math.min(120, (h - 110 - m - 24) / 3), pos = [];
    for (const side of [-1, 1]) for (const k of [0, 1, 2]) {
      const bwk = k === 1 ? bwMid : bw;
      const x = side < 0 ? m : w - m - bwk, y = (h - 110) - k * ((h - 110 - m - bh) / 2) - bh;
      pos.push([x, y, bwk]);
    }
    for (const [x, y, bw] of pos) {
      const tx = x + bw / 2, ty = y + bh / 2;
      page.drawLine({ start: { x: cx, y: cy }, end: { x: tx, y: ty }, thickness: 1.4, color: PLUM_C, opacity: 0.4 });
    }
    for (const [x, y, bw] of pos) {
      page.drawRectangle({ x, y, width: bw, height: bh, color: rgb(1, 1, 1), borderWidth: 0.8, borderColor: LINE });
      page.drawRectangle({ x, y: y + bh - 24, width: bw, height: 24, color: SOFT });
      lineField(doc, page, x + 6, y + bh - 19, bw - 12, 10, "rama");
      ruledBox(doc, page, x + 6, bw - 12, y + bh - 42, y + 4, "idea", 16);
    }
    page.drawEllipse({ x: cx, y: cy, xScale: rx, yScale: ry, color: SOFT, borderColor: PLUM_C, borderWidth: 1.4 });
    label(page, F, "Tema", cx - F.bold.widthOfTextAtSize("Tema", 9) / 2, cy + 18, 9);
    field(doc, page, cx - rx + 18, cy - 22, 2 * rx - 36, 36, { multi: true, size: 13, name: "tema" });
  },
  /* Esquema: renglones con guías de sangría para ir de lo general a lo particular */
  async esquema(page, doc, w, h, m) {
    const F = await titled(page, doc, w, h, m, "Esquema", "Tema", 160);
    const top = h - 100, steps = [0, 22, 44];
    ["I.", "a.", "•"].forEach((t, i) => label(page, F, t, m + steps[i], top + 6, 9));
    for (const s of steps.slice(1)) for (let y = top - 2; y > m + 4; y -= 6) page.drawLine({ start: { x: m + s - 4, y }, end: { x: m + s - 4, y: y - 2.5 }, thickness: 0.5, color: DOT });
    // para tipear: cada renglón tiene su campo, que empieza en la sangría de su nivel
    // (I, a, •, •, a, •, • y vuelve a empezar), así lo que escribes ya queda en su lugar
    const last = rules(page, m, w - 2 * m, top - 12, m, 18);
    if (!HAND) {
      const pattern = [0, 1, 2, 2, 1, 2, 2];
      let i = 0;
      for (let y = top - 12 - 18; y >= last - 0.5; y -= 18, i++) {
        const lv = pattern[i % pattern.length], x0 = m + (lv ? steps[lv] - 2 : 0);
        lineField(doc, page, x0, y, w - m - x0, 11, "esquema" + lv);
      }
    }
    // cómo se usa, abajo, fuera de los renglones
    const how = "Cómo se usa:  I. la idea principal,  a. lo que depende de ella,  • los detalles. Cada nivel empieza en su línea punteada; al tipear, cada renglón ya arranca en su nivel.";
    const hs = Math.min(8, 8 * (w - 2 * m) / F.reg.widthOfTextAtSize(how, 8));
    page.drawText(how, { x: m, y: Math.max(8, m - 22), size: hs, font: F.reg, color: PLUM_C, opacity: 0.8 });
  },
  /* Tabla comparativa: criterios en filas y lo que se compara en columnas */
  async comparativa(page, doc, w, h, m) {
    const F = await titled(page, doc, w, h, m, "Tabla comparativa", "Tema", 160);
    const top = h - 96, cols = 4, critW = (w - 2 * m) * 0.22, cw = (w - 2 * m - critW) / (cols - 1), head = 30, rows = 9;
    const rh = (top - head - m) / rows;
    page.drawRectangle({ x: m, y: top - head, width: w - 2 * m, height: head, color: SOFT });
    label(page, F, "Criterio", m + 8, top - 19);
    for (let c = 0; c < cols - 1; c++) lineField(doc, page, m + critW + c * cw + 6, top - 22, cw - 12, 11, "columna");
    for (let r = 0; r <= rows; r++) page.drawLine({ start: { x: m, y: top - head - r * rh }, end: { x: w - m, y: top - head - r * rh }, thickness: 0.5, color: LINE });
    for (let c = 0; c <= cols; c++) {
      const x = c === 0 ? m : m + critW + (c - 1) * cw;
      page.drawLine({ start: { x, y: top }, end: { x, y: top - head - rows * rh }, thickness: c === 1 ? 1 : 0.5, color: c === 1 ? PLUM_C : LINE, opacity: c === 1 ? 0.4 : 1 });
    }
    for (let r = 0; r < rows; r++) {
      const y = top - head - (r + 1) * rh;
      field(doc, page, m + 3, y + 3, critW - 6, rh - 6, { multi: true, size: 10, name: "criterio" });
      for (let c = 0; c < cols - 1; c++) field(doc, page, m + critW + c * cw + 3, y + 3, cw - 6, rh - 6, { multi: true, size: 9, name: "celda" });
    }
  },
  /* Método de cajas: cada tema en su recuadro */
  async cajas(page, doc, w, h, m) {
    const F = await titled(page, doc, w, h, m, "Método de cajas", "Tema", 160);
    const top = h - 92, gap = 12, cw = (w - 2 * m - gap) / 2, ch = (top - m - 2 * gap) / 3;
    for (let i = 0; i < 6; i++) {
      const x = m + (i % 2) * (cw + gap), y = top - (Math.floor(i / 2) + 1) * ch - Math.floor(i / 2) * gap;
      box(page, x, y, cw, ch);
      page.drawRectangle({ x, y: y + ch - 26, width: cw, height: 26, color: SOFT });
      if (HAND) label(page, F, "Tema", x + 9, y + ch - 17, 9);
      lineField(doc, page, x + 8, y + ch - 21, cw - 16, 11, "titulo");
      ruledBox(doc, page, x + 8, cw - 16, y + ch - 26 - 18, y + 4, "caja");
    }
  },
  /* Línea de tiempo: fechas a la izquierda, lo que pasó a la derecha */
  async linea(page, doc, w, h, m) {
    const F = await titled(page, doc, w, h, m, "Línea de tiempo", "Tema", 160);
    const top = h - 100, n = 9, step = (top - m) / n, lx = m + 92;
    page.drawLine({ start: { x: lx, y: top }, end: { x: lx, y: m + 6 }, thickness: 2, color: PLUM_C, opacity: 0.45 });
    label(page, F, "Fecha", m, top + 8, 9); label(page, F, "Qué pasó", lx + 18, top + 8, 9);
    for (let i = 0; i < n; i++) {
      const y = top - i * step - 14;
      page.drawCircle({ x: lx, y, size: 5, color: rgb(1, 1, 1), borderColor: PLUM_C, borderWidth: 1.5 });
      page.drawLine({ start: { x: m, y: y - 4 }, end: { x: lx - 14, y: y - 4 }, thickness: 0.5, color: LINE });
      lineField(doc, page, m, y - 4, lx - 16, 10, "fecha");
      ruledBox(doc, page, lx + 18, w - m - lx - 18, y - 4, y - step + 12, "hecho", 16);
    }
  },
  /* Tarjetas: pregunta a la izquierda, respuesta a la derecha (se dobla por la línea) */
  async tarjetas(page, doc, w, h, m) {
    const F = await titled(page, doc, w, h, m, "Tarjetas de estudio", "Tema", 160);
    const top = h - 92, n = 5, gap = 10, ch = (top - m - (n - 1) * gap) / n, half = (w - 2 * m) / 2;
    for (let i = 0; i < n; i++) {
      const y = top - (i + 1) * ch - i * gap;
      page.drawRectangle({ x: m, y, width: w - 2 * m, height: ch, borderWidth: 0.8, borderColor: LINE });
      for (let yy = y + 4; yy < y + ch - 4; yy += 7) page.drawLine({ start: { x: m + half, y: yy }, end: { x: m + half, y: yy + 3.5 }, thickness: 0.8, color: PLUM_C, opacity: 0.4 });
      label(page, F, "Pregunta", m + 9, y + ch - 15, 9); label(page, F, "Respuesta", m + half + 9, y + ch - 15, 9);
      field(doc, page, m + 6, y + 6, half - 12, ch - 26, { multi: true, size: 11, name: "pregunta" });
      field(doc, page, m + half + 6, y + 6, half - 12, ch - 26, { multi: true, size: 11, name: "respuesta" });
    }
  },
  /* Técnica Feynman en cuatro pasos */
  async feynman(page, doc, w, h, m) {
    const F = await titled(page, doc, w, h, m, "Técnica Feynman");
    const steps = [["1  ·  Tema", 0.12], ["2  ·  Lo explico simple, como para un chico", 0.36], ["3  ·  Dónde me trabé", 0.22], ["4  ·  Lo explico de nuevo, mejor", 0.30]];
    const top = h - 92, gap = 10, total = top - m - gap * (steps.length - 1);
    let y = top;
    for (const [t, k] of steps) {
      const bh = total * k; y -= bh;
      const inner = band(page, F, t, m, y, w - 2 * m, bh, 24);
      ruledBox(doc, page, m + 8, w - 2 * m - 16, y + inner - 18, y + 4, "paso");
      y -= gap;
    }
  },
  /* Matriz de Eisenhower: urgente e importante */
  /* Horario de clases: los días arriba, la hora a la izquierda y en cada casilla la materia y el aula */
  async horario(page, doc, w, h, m) {
    const F = await titled(page, doc, w, h, m, "Horario de clases", "Período");
    const days = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
    const top = h - 104, head = 24, timeW = 58, rows = 10;
    const cw = (w - 2 * m - timeW) / days.length, rh = (top - head - m) / rows;
    page.drawRectangle({ x: m, y: top - head, width: w - 2 * m, height: head, color: SOFT });
    label(page, F, "Hora", m + 8, top - head + 8, 9);
    days.forEach((d, i) => {
      const x = m + timeW + i * cw, tw = F.bold.widthOfTextAtSize(d, 9);
      label(page, F, d, x + cw / 2 - tw / 2, top - head + 8, 9);
    });
    for (let r = 0; r < rows; r++) {
      const y = top - head - (r + 1) * rh;
      // hora: desde y hasta, en dos renglones
      box(page, m, y, timeW, rh, true);
      page.drawLine({ start: { x: m + 6, y: y + rh / 2 }, end: { x: m + timeW - 6, y: y + rh / 2 }, thickness: 0.3, color: LINE, dashArray: [2, 2] });
      lineField(doc, page, m + 4, y + rh / 2 + 3, timeW - 8, 9, "hora_desde");
      lineField(doc, page, m + 4, y + 4, timeW - 8, 9, "hora_hasta");
      for (let c = 0; c < days.length; c++) {
        const x = m + timeW + c * cw;
        box(page, x, y, cw, rh);
        // arriba la materia; abajo, más chico, el aula
        const ah = Math.min(15, rh * 0.36);
        page.drawLine({ start: { x: x + 4, y: y + ah }, end: { x: x + cw - 4, y: y + ah }, thickness: 0.3, color: LINE, dashArray: [2, 2] });
        page.drawText("Aula", { x: x + 4, y: y + 4, size: 6, font: F.reg, color: PLUM_C, opacity: 0.6 });
        field(doc, page, x + 2, y + ah + 1, cw - 4, rh - ah - 3, { multi: true, size: 9, name: "materia" });
        field(doc, page, x + 22, y + 1, cw - 25, ah - 2, { size: 7.5, name: "aula" });
      }
    }
  },
  async eisenhower(page, doc, w, h, m) {
    const F = await titled(page, doc, w, h, m, "Matriz de Eisenhower");
    const top = h - 112, side = 22, gap = 10, cw = (w - 2 * m - side - gap) / 2, ch = (top - m - gap) / 2;
    label(page, F, "Urgente", m + side + cw / 2 - 18, top + 8, 9); label(page, F, "No urgente", m + side + cw + gap + cw / 2 - 24, top + 8, 9);
    page.drawText("Importante", { x: m + 12, y: top - ch / 2 - 26, size: 9, font: F.bold, color: PLUM_C, rotate: degrees(90) });
    page.drawText("No importante", { x: m + 12, y: m + ch / 2 - 32, size: 9, font: F.bold, color: PLUM_C, rotate: degrees(90) });
    const q = [["Hacer ahora", rgb(0.98, 0.89, 0.89)], ["Planear", rgb(0.93, 0.95, 0.91)], ["Pedir ayuda o delegar", rgb(0.99, 0.94, 0.87)], ["Soltar", rgb(0.93, 0.94, 0.97)]];
    q.forEach(([t, c], i) => {
      const x = m + side + (i % 2) * (cw + gap), y = top - (Math.floor(i / 2) + 1) * ch - Math.floor(i / 2) * gap;
      page.drawRectangle({ x, y, width: cw, height: ch, color: c, borderWidth: 0.8, borderColor: LINE });
      label(page, F, t, x + 10, y + ch - 18, 11);
      for (let yy = y + ch - 44; yy > y + 8; yy -= 24) {
        check(doc, page, x + 9, yy + 2, 12);
        page.drawLine({ start: { x: x + 28, y: yy }, end: { x: x + cw - 9, y: yy }, thickness: 0.5, color: LINE });
        lineField(doc, page, x + 30, yy, cw - 41, 10, "tarea");
      }
    });
  },
  /* Sketchnote: un título, mucho espacio con puntos para dibujar y palabras clave al costado */
  async sketchnote(page, doc, w, h, m) {
    const F = await labelFont(doc);
    const top = h - m - 6, bh = 54;
    page.drawRectangle({ x: m + 30, y: top - bh, width: w - 2 * m - 60, height: bh, color: SOFT, borderWidth: 1.2, borderColor: PLUM_C });
    field(doc, page, m + 40, top - bh + 10, w - 2 * m - 80, bh - 20, { size: 20, name: "titulo" });
    if (HAND) label(page, F, "Título", m + 40, top - 14, 8);
    const kwW = 128, areaR = w - m - kwW - 12, areaT = top - bh - 16;
    for (let x = m; x <= areaR; x += 16) for (let y = m; y <= areaT; y += 16) page.drawCircle({ x, y, size: 0.8, color: DOT });
    const kx = w - m - kwW;
    label(page, F, "Palabras clave", kx, areaT - 4);
    ruledBox(doc, page, kx, kwW, areaT - 26, m + 150, "clave");
    const ih = 130;
    band(page, F, "La idea más importante", kx, m, kwW, ih);
    field(doc, page, kx + 5, m + 5, kwW - 10, ih - 32, { multi: true, size: 11, name: "idea" });
  },
  /* Búsqueda (idea de Lin): arriba una barra de búsqueda con el tema y abajo ventanitas,
     cada una con su barra de título (–, □, ×), un nombre y renglones, en dos columnas */
  async busqueda(page, doc, w, h, m) {
    const F = await labelFont(doc);
    const bx = m + 24, bw = w - 2 * m - 48, bh = 34, by = h - m - 34 - bh, r = bh / 2;
    page.drawSvgPath(`M ${r} 0 H ${bw - r} A ${r} ${r} 0 0 1 ${bw - r} ${bh} H ${r} A ${r} ${r} 0 0 1 ${r} 0 Z`,
      { x: bx, y: by + bh, color: rgb(1, 1, 1), borderColor: PLUM_C, borderWidth: 1.3 });
    page.drawCircle({ x: bx + 20, y: by + bh / 2 + 2, size: 6, borderColor: PLUM_C, borderWidth: 1.4 });
    page.drawLine({ start: { x: bx + 24.5, y: by + bh / 2 - 2.5 }, end: { x: bx + 30, y: by + bh / 2 - 8 }, thickness: 1.6, color: PLUM_C });
    field(doc, page, bx + 36, by + 5, bw - 52, bh - 10, { size: 15, name: "busqueda" });
    const gap = 18, cw = (w - 2 * m - gap) / 2, top = by - 22;
    const wh = (top - m - 2 * gap) / 3;
    const win = (x, yTop, ww, hh) => {
      const tb = 16, y = yTop - hh;
      page.drawRectangle({ x, y, width: ww, height: hh, color: rgb(1, 1, 1), borderColor: PLUM_C, borderWidth: 1.1 });
      page.drawRectangle({ x: x + 0.6, y: yTop - tb, width: ww - 1.2, height: tb - 0.6, color: SOFT });
      page.drawLine({ start: { x, y: yTop - tb }, end: { x: x + ww, y: yTop - tb }, thickness: 0.9, color: PLUM_C });
      const c = yTop - tb / 2, k = { thickness: 1, color: PLUM_C };
      page.drawLine({ start: { x: x + 7, y: c + 2 }, end: { x: x + 10, y: c - 1.5 }, ...k });
      page.drawLine({ start: { x: x + 10, y: c - 1.5 }, end: { x: x + 13, y: c + 2 }, ...k });
      const rx = x + ww - 12;
      page.drawLine({ start: { x: rx - 3.5, y: c - 3.5 }, end: { x: rx + 3.5, y: c + 3.5 }, ...k });
      page.drawLine({ start: { x: rx - 3.5, y: c + 3.5 }, end: { x: rx + 3.5, y: c - 3.5 }, ...k });
      page.drawRectangle({ x: rx - 17.5, y: c - 3.5, width: 7, height: 7, borderColor: PLUM_C, borderWidth: 1 });
      page.drawLine({ start: { x: rx - 31.5, y: c - 2.5 }, end: { x: rx - 24.5, y: c - 2.5 }, ...k });
      const th = 26, ty = yTop - tb - th;
      page.drawLine({ start: { x, y: ty }, end: { x: x + ww, y: ty }, thickness: 0.8, color: PLUM_C });
      lineField(doc, page, x + 8, ty + 4, ww - 16, 13, "ventana");
      ruledBox(doc, page, x + 8, ww - 16, ty - 18, y + 6, "nota", 18);
    };
    // seis ventanitas iguales, en dos columnas y tres filas
    for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) win(m + c * (cw + gap), top - r * (wh + gap), cw, wh);
  },
  /* Papel de inglés (caligrafía): grupos de cuatro renglones, el del medio punteado */
  async ingles(page, doc, w, h, m) {
    const x = 10, gap = 14, top = h - m - 20;
    for (let y = top; y - 3 * x > m; y -= 3 * x + gap) {
      page.drawLine({ start: { x: m, y }, end: { x: w - m, y }, thickness: 0.5, color: LINE });
      page.drawLine({ start: { x: m, y: y - x }, end: { x: w - m, y: y - x }, thickness: 0.5, color: DOT, dashArray: [3, 3] });
      page.drawLine({ start: { x: m, y: y - 2 * x }, end: { x: w - m, y: y - 2 * x }, thickness: 0.9, color: rgb(0.78, 0.66, 0.84) });
      page.drawLine({ start: { x: m, y: y - 3 * x }, end: { x: w - m, y: y - 3 * x }, thickness: 0.5, color: LINE });
      if (!HAND) field(doc, page, m, y - 2 * x - 6, w - 2 * m, 2 * x + 8, { size: 24, name: "letra" });
    }
  },
  /* Plan del día: horario a la izquierda; prioridades, pendientes y notas a la derecha */
  async dia(page, doc, w, h, m) {
    const F = await titled(page, doc, w, h, m, "Plan del día");
    const top = h - 96, hw = (w - 2 * m) * 0.52, rx = m + hw + 16, rw = w - m - rx;
    const hours = []; for (let k = 6; k <= 22; k++) hours.push(k);
    const rh = (top - m) / hours.length;
    hours.forEach((k, i) => {
      const y = top - (i + 1) * rh;
      page.drawText(`${k}:00`, { x: m, y: y + rh / 2 - 3, size: 9, font: F.bold, color: PLUM_C });
      page.drawLine({ start: { x: m + 34, y }, end: { x: m + hw, y }, thickness: 0.5, color: LINE });
      lineField(doc, page, m + 36, y, hw - 38, 11, "hora");
    });
    page.drawLine({ start: { x: m + 30, y: m }, end: { x: m + 30, y: top }, thickness: 0.5, color: LINE });
    const sec = (title, y0, n, withCheck) => {
      page.drawRectangle({ x: rx, y: y0 - 22, width: rw, height: 22, color: SOFT });
      label(page, F, title, rx + 8, y0 - 15);
      let y = y0 - 22;
      for (let i = 0; i < n; i++) {
        y -= 24;
        if (withCheck) check(doc, page, rx + 2, y + 5, 12);
        const lx = rx + (withCheck ? 20 : 2);
        page.drawLine({ start: { x: lx, y: y + 2 }, end: { x: rx + rw, y: y + 2 }, thickness: 0.5, color: LINE });
        lineField(doc, page, lx + 2, y + 2, rx + rw - lx - 2, 11, title.toLowerCase());
      }
      return y - 16;
    };
    let y = sec("Prioridades", top, 3, true);
    y = sec("Pendientes", y, 6, true);
    page.drawRectangle({ x: rx, y: y - 22, width: rw, height: 22, color: SOFT });
    label(page, F, "Notas", rx + 8, y - 15);
    ruledBox(doc, page, rx, rw, y - 40, m, "notas");
  },
  /* Libro de palabras: palabra, significado y ejemplo */
  async palabras(page, doc, w, h, m) {
    const F = await titled(page, doc, w, h, m, "Libro de palabras", "Tema", 160);
    const top = h - 96, cols = [0.26, 0.37, 0.37], head = 24, rh = 28, W = w - 2 * m;
    page.drawRectangle({ x: m, y: top - head, width: W, height: head, color: SOFT });
    let cx = m;
    ["Palabra", "Significado", "Ejemplo"].forEach((t, i) => { label(page, F, t, cx + 8, top - 16); cx += cols[i] * W; });
    let y = top - head;
    while (y - rh >= m) {
      y -= rh;
      page.drawLine({ start: { x: m, y }, end: { x: w - m, y }, thickness: 0.5, color: LINE });
      let x = m;
      cols.forEach((c, i) => { lineField(doc, page, x + 4, y + 3, c * W - 8, i ? 10 : 11, ["palabra", "significado", "ejemplo"][i]); x += c * W; });
    }
    let x = m;
    for (const c of cols.slice(0, -1)) { x += c * W; page.drawLine({ start: { x, y }, end: { x, y: top }, thickness: 0.5, color: LINE }); }
  },
  /* Pentagrama: pentagramas de cinco líneas, con lugar para el título */
  async pentagrama(page, doc, w, h, m) {
    const F = await titled(page, doc, w, h, m, "Pentagrama", "Título", 220);
    const sp = 7, gap = 30, top = h - 110;
    for (let y = top; y - 4 * sp > m; y -= 4 * sp + gap)
      for (let k = 0; k < 5; k++) page.drawLine({ start: { x: m, y: y - k * sp }, end: { x: w - m, y: y - k * sp }, thickness: 0.6, color: rgb(0.62, 0.55, 0.68) });
  },
  /* Año: los 12 meses, cada uno con su grilla para escribir los números de los días */
  async anual(page, doc, w, h, m) {
    const F = await titled(page, doc, w, h, m, "Mi año", "Año", 120);
    const months = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
    const days = ["L", "M", "M", "J", "V", "S", "D"];
    const top = h - 96, gx = 14, gy = 12, mw = (w - 2 * m - 2 * gx) / 3, mh = (top - m - 3 * gy) / 4;
    months.forEach((name, i) => {
      const x = m + (i % 3) * (mw + gx), yTop = top - Math.floor(i / 3) * (mh + gy);
      page.drawRectangle({ x, y: yTop - 18, width: mw, height: 18, color: SOFT });
      label(page, F, name, x + mw / 2 - F.bold.widthOfTextAtSize(name, 10) / 2, yTop - 13);
      const cw = mw / 7, dh = 12, ch = (mh - 18 - dh) / 6;
      days.forEach((d, k) => page.drawText(d, { x: x + k * cw + cw / 2 - F.bold.widthOfTextAtSize(d, 7) / 2, y: yTop - 18 - 9, size: 7, font: F.bold, color: PLUM_C }));
      for (let r = 0; r < 6; r++) for (let c = 0; c < 7; c++) {
        const cx = x + c * cw, cy = yTop - 18 - dh - (r + 1) * ch;
        page.drawRectangle({ x: cx, y: cy, width: cw, height: ch, borderWidth: 0.4, borderColor: LINE });
        field(doc, page, cx + 1, cy + 1, cw - 2, ch - 2, { size: 8, name: "dia" });
      }
    });
  },
  /* ---------- álbum de fotos: lugares para fotos y renglones para contar ---------- */
  async album1(page, doc, w, h, m) {
    const ph = (h - 2 * m) * (w > h ? 0.74 : 0.7), top = h - m;
    photoSlot(doc, page, m, top - ph, w - 2 * m, ph, "redondeada");
    ruledBox(doc, page, m, w - 2 * m, top - ph - 26, m, "epigrafe", 20);
  },
  async album2(page, doc, w, h, m) {
    const wide = w > h, gap = 18;
    if (wide) { // apaisado: una al lado de la otra
      const pw = (w - 2 * m - gap) / 2, ph = (h - 2 * m) * 0.68;
      for (let i = 0; i < 2; i++) {
        const x = m + i * (pw + gap);
        photoSlot(doc, page, x, h - m - ph, pw, ph);
        ruledBox(doc, page, x, pw, h - m - ph - 24, m, "epigrafe", 20);
      }
    } else { // vertical: una arriba de la otra
      const ch = 2 * 20 + 10, ph = (h - 2 * m - gap - 2 * ch) / 2;
      for (let i = 0; i < 2; i++) {
        const yTop = h - m - i * (ph + ch + gap);
        photoSlot(doc, page, m, yTop - ph, w - 2 * m, ph);
        ruledBox(doc, page, m, w - 2 * m, yTop - ph - 22, yTop - ph - ch, "epigrafe", 20);
      }
    }
  },
  async albumv(page, doc, w, h, m) {
    // fotos verticales una al lado de la otra (tres si la hoja es apaisada), con renglones abajo
    const cols = w > h ? 3 : 2, gap = 18, pw = (w - 2 * m - gap * (cols - 1)) / cols;
    const ph = Math.min(pw * 1.4, (h - 2 * m) * (w > h ? 0.72 : 0.55)), top = h - m;
    for (let i = 0; i < cols; i++) {
      const x = m + i * (pw + gap);
      photoSlot(doc, page, x, top - ph, pw, ph);
      ruledBox(doc, page, x, pw, top - ph - 24, Math.max(m, top - ph - 24 - 3 * 20), "epigrafe", 20);
    }
    const yNotes = top - ph - 24 - 4 * 20;
    if (yNotes - m > 60) ruledBox(doc, page, m, w - 2 * m, yNotes, m, "notas", 20);
  },
  async album4(page, doc, w, h, m) {
    const gap = 16, cw = (w - 2 * m - gap) / 2, rh = (h - 2 * m - gap) / 2, cap = 24;
    for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) {
      const x = m + c * (cw + gap), yTop = h - m - r * (rh + gap);
      photoSlot(doc, page, x, yTop - rh + cap, cw, rh - cap);
      page.drawLine({ start: { x, y: yTop - rh + 4 }, end: { x: x + cw, y: yTop - rh + 4 }, thickness: 0.5, color: LINE });
      lineField(doc, page, x + 2, yTop - rh + 4, cw - 4, 11, "epigrafe");
    }
  },
  async polaroid(page, doc, w, h, m) {
    // cuatro polaroids: marco blanco con el borde de abajo más ancho para escribir
    const cols = w > h ? 4 : 2, rows = w > h ? 1 : 2, gap = 22, fw = Math.min((w - 2 * m - gap) / cols, ((h - 2 * m - gap) / rows) / 1.2), fh = fw * 1.2;
    const x0 = (w - (cols * fw + gap)) / 2, y0 = h - (h - (rows * fh + gap)) / 2, pad = fw * 0.07;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x = x0 + c * (fw + gap), yTop = y0 - r * (fh + gap);
      softShadow(page, "recta", x, yTop - fh, fw, fh);
      page.drawRectangle({ x, y: yTop - fh, width: fw, height: fh, color: rgb(1, 1, 1), borderColor: LINE, borderWidth: 0.6 });
      const ps = fw - 2 * pad;
      photoSlot(doc, page, x + pad, yTop - pad - ps, ps, ps, "recta", false);
      const ly = yTop - fh + (fh - ps - pad) / 2 - 4;
      page.drawLine({ start: { x: x + pad, y: ly }, end: { x: x + fw - pad, y: ly }, thickness: 0.5, color: LINE });
      lineField(doc, page, x + pad + 2, ly, ps - 4, 12, "epigrafe");
    }
  },
  async formas(page, doc, w, h, m) {
    // un corazón grande y dos círculos, con renglones abajo
    const wide = w > h;
    const hs = Math.min(w - 2 * m, (h - 2 * m) * (wide ? 0.62 : 0.5)), hx = wide ? m + 10 : (w - hs) / 2, hTop = h - m;
    photoSlot(doc, page, hx, hTop - hs * 0.92, hs, hs * 0.92, "corazon");
    const cs = wide ? Math.min((w - hs - 3 * m) / 2 - 10, hs * 0.6) : (w - 2 * m - 30) / 2 * 0.8;
    if (wide) {
      const cx0 = hx + hs + 30;
      photoSlot(doc, page, cx0, hTop - cs, cs, cs, "circulo");
      photoSlot(doc, page, cx0 + cs + 20, hTop - cs * 0.6 - cs, cs, cs, "circulo");
      ruledBox(doc, page, cx0, w - m - cx0, hTop - cs * 1.6 - 40, m, "notas", 20);
    } else {
      const cy = hTop - hs * 0.92 - 24 - cs;
      photoSlot(doc, page, m + 10, cy, cs, cs, "circulo");
      photoSlot(doc, page, w - m - 10 - cs, cy, cs, cs, "circulo");
      ruledBox(doc, page, m, w - 2 * m, cy - 26, m, "notas", 20);
    }
  },
  async pendientes(page, doc, w, h, m) {
    const F = await labelFont(doc);
    await heading(page, doc, "Pendientes", m, h - 70);
    page.drawText("Fecha", { x: w - m - 170, y: h - 66, size: 11, font: F.reg, color: PLUM_C });
    page.drawLine({ start: { x: w - m - 136, y: h - 68 }, end: { x: w - m, y: h - 68 }, thickness: 0.6, color: LINE });
    lineField(doc, page, w - m - 134, h - 68, 134, 11, "fecha");
    const top = h - 96, rh = 28;
    for (let y = top - rh; y > m; y -= rh) {
      check(doc, page, m + 2, y + 7, 14);
      page.drawLine({ start: { x: m + 26, y: y + 4 }, end: { x: w - m, y: y + 4 }, thickness: 0.5, color: LINE });
      lineField(doc, page, m + 28, y + 4, w - 2 * m - 30, 12, "pendiente");
    }
  },
};

/** Cuaderno nuevo con N hojas del estilo elegido. */
/* Muchas hojas con casillas (hábitos, rutina…): pdf-lib revisa que cada campo nuevo no repita
   el nombre de todos los anteriores, y con miles de campos eso tarda minutos. Los nombres ya son
   únicos, así que cada hoja se arma con la lista de campos vacía y al final se juntan todas. */
async function drawPages(doc, n, draw) {
  doc.getForm();
  const af = doc.catalog.lookup(PDFName.of("AcroForm"));
  const keep = af.lookup(PDFName.of("Fields"));
  const all = keep instanceof PDFArray ? keep.asArray().slice() : [];
  for (let i = 0; i < n; i++) {
    af.set(PDFName.of("Fields"), doc.context.obj([]));
    await draw(i);
    all.push(...af.lookup(PDFName.of("Fields")).asArray());
  }
  af.set(PDFName.of("Fields"), doc.context.obj(all));
}

export async function newNotebook(style, count, cover = null, name = "Cuaderno", size = [595.28, 841.89], colors = null) {
  const doc = await PDFDocument.create();
  doc.setTitle(name || "Cuaderno");
  doc.setProducer("Cuaderno Todo en Uno · Lin Papelería Digital");
  if (cover) { // portada: imagen JPG a página completa
    const img = await doc.embedJpg(cover);
    markLin(doc.addPage(size)).drawImage(img, { x: 0, y: 0, width: size[0], height: size[1] });
  }
  await drawPages(doc, count, () => drawPaper(doc.addPage(size), style, doc, colors));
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
export async function duplicateBlank(bytes, index, times = 1) { return duplicatePage(bytes, index, false, times); }
/** Copia con todo lo que tiene: lo tipeado, tildes, dibujos, notas, imágenes y firmas.
    Los campos de la copia son independientes (cambiar uno no cambia el otro). */
export async function duplicateFull(bytes, index, times = 1) { return duplicatePage(bytes, index, true, times); }
/** `times` copias seguidas de la hoja `index`, cada una con sus propios campos. */
async function duplicatePage(bytes, index, keep, times = 1) {
  const doc = await load(bytes);
  const n = Math.max(1, Math.min(200, times | 0 || 1));
  for (let i = 0; i < n; i++) copyPage(doc, index, keep, index + 1 + i, i);
  return save(doc);
}
function copyPage(doc, index, keep, at, i) {
  const ctx = doc.context;
  const src = doc.getPage(index).node;
  const clone = src.clone(ctx);
  const newRef = ctx.register(clone);
  const suffix = "_copia" + tag() + (i ? "_" + i : "");
  const fields = acroFields(doc);
  const newAnnots = [];
  for (const ref of annotRefs(src)) {
    const a = ctx.lookup(ref);
    if (!(a instanceof PDFDict)) continue;
    const sub = decodeName(a, "Subtype");
    if (sub === "/Popup") continue; // las ventanitas de las notas se arman solas
    if (!keep && sub !== "/Link" && sub !== "/Widget") continue; // en blanco: sin tinta, notas ni imágenes
    const c = a.clone(ctx);
    c.set(PDFName.of("P"), newRef);
    c.delete(PDFName.of("Popup"));
    if (sub === "/Widget") {
      // El campo puede estar en el mismo widget o en un "padre" (así los arma pdf-lib en las plantillas).
      // En los dos casos la copia lleva un campo propio con otro nombre, para que no quede ligada al original.
      const parent = c.lookup(PDFName.of("Parent"));
      const field = parent instanceof PDFDict ? parent.clone(ctx) : c;
      if (parent instanceof PDFDict && parent.has(PDFName.of("Parent"))) continue; // campos anidados más hondo: se omiten
      const t = field.lookup(PDFName.of("T"));
      const name = t ? t.decodeText() : "campo";
      field.set(PDFName.of("T"), PDFString.of(name + suffix));
      const ft = decodeName(field, "FT") || decodeName(c, "FT");
      if (!keep) {
        field.delete(PDFName.of("V"));
        if (ft === "/Btn") { field.set(PDFName.of("V"), PDFName.of("Off")); c.set(PDFName.of("AS"), PDFName.of("Off")); }
        else c.delete(PDFName.of("AP"));
      }
      const cr = ctx.register(c);
      if (field !== c) {
        const fr = ctx.register(field);
        field.set(PDFName.of("Kids"), ctx.obj([cr]));
        c.set(PDFName.of("Parent"), fr);
        fields.push(fr);
      } else fields.push(cr);
      newAnnots.push(cr);
    } else {
      newAnnots.push(ctx.register(c));
    }
  }
  clone.set(PDFName.of("Annots"), ctx.obj(newAnnots));
  doc.insertPage(at, PDFPage.of(clone, newRef, doc));
}

/** `count` hojas nuevas (lisas, rayadas, punteadas o cuadriculadas) después de `index` (-1 = al principio). */
export async function insertBlank(bytes, index, style, count = 1, bg = null) {
  const doc = await load(bytes);
  const ref = doc.getPage(Math.max(0, Math.min(index, doc.getPageCount() - 1)));
  const { width, height } = ref.getSize();
  const rot = ref.getRotation().angle % 180 !== 0;
  const n = Math.max(1, Math.min(200, count | 0 || 1));
  await drawPages(doc, n, i => drawPaper(doc.insertPage(index + 1 + i, rot ? [height, width] : [width, height]), style, doc, bg));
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

/** Borra varias hojas de una vez (índices), con sus campos. */
export async function deletePages(bytes, indices) {
  const doc = await load(bytes);
  const set = [...new Set(indices)].filter(i => i >= 0 && i < doc.getPageCount()).sort((a, b) => b - a);
  if (set.length >= doc.getPageCount()) throw new Error("Tiene que quedar al menos una hoja.");
  const gone = new Set();
  for (const i of set) { for (const r of annotRefs(doc.getPage(i).node)) gone.add(r.toString()); doc.removePage(i); }
  const fields = acroFields(doc);
  for (let i = fields.size() - 1; i >= 0; i--) if (gone.has(fields.get(i).toString())) fields.remove(i);
  return save(doc);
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

/** Portada nueva (JPG a hoja completa) al principio; replace: en lugar de la primera hoja. */
export async function setCover(bytes, jpg, replace = false) {
  const doc = await load(bytes);
  const { width, height } = doc.getPageCount() ? doc.getPage(0).getSize() : { width: 595.28, height: 841.89 };
  if (replace && doc.getPageCount() > 0) {
    const gone = new Set(annotRefs(doc.getPage(0).node).map(r => r.toString()));
    doc.removePage(0);
    const fields = acroFields(doc);
    for (let i = fields.size() - 1; i >= 0; i--) if (gone.has(fields.get(i).toString())) fields.remove(i);
  }
  const img = await doc.embedJpg(jpg);
  markLin(doc.insertPage(0, [width, height])).drawImage(img, { x: 0, y: 0, width, height });
  return save(doc);
}

/** Contratapa: una imagen como última hoja (reemplaza la anterior si replace). */
export async function setBackCover(bytes, jpg, replace = false) {
  const doc = await load(bytes);
  const n = doc.getPageCount();
  const { width, height } = n ? doc.getPage(n - 1).getSize() : { width: 595.28, height: 841.89 };
  if (replace && n > 1) {
    const gone = new Set(annotRefs(doc.getPage(n - 1).node).map(r => r.toString()));
    doc.removePage(n - 1);
    const fields = acroFields(doc);
    for (let i = fields.size() - 1; i >= 0; i--) if (gone.has(fields.get(i).toString())) fields.remove(i);
  }
  const img = await doc.embedJpg(jpg);
  markLin(doc.addPage([width, height])).drawImage(img, { x: 0, y: 0, width, height });
  return save(doc);
}

/** Cuántas hojas tiene (devuelve los mismos bytes). */
export async function pageCount(bytes) {
  const doc = await load(bytes);
  return { bytes, count: doc.getPageCount() };
}

/** Completa el cuaderno con los PDF subidos, uno detrás del otro y volviendo a empezar, hasta
    tener `target` hojas además de las `base` que ya hay (la portada). Cada copia lleva sus
    propios campos (insertPdf les cambia el nombre), así lo que se tipea en una no aparece en otra. */
export async function fillWithPdfs(bytes, others, target, base = 0) {
  let total = base, i = 0, guard = 0;
  while (total < base + target && guard++ < 2000) {
    const r = await insertPdf(bytes, others[i % others.length], total - 1);
    bytes = r.bytes; total += r.count || 0; i++;
    if (!r.count) break;
  }
  if (total > base + target) { bytes = await removeFrom(bytes, base + target); total = base + target; }
  return { bytes, count: total };
}

/** Quita las hojas desde "from" (índice) hasta el final, con sus campos. */
export async function removeFrom(bytes, from) {
  const doc = await load(bytes);
  const n = doc.getPageCount();
  if (from < 1) throw new Error("El cuaderno tiene que tener al menos una hoja.");
  const gone = new Set();
  for (let i = n - 1; i >= from; i--) {
    for (const r of annotRefs(doc.getPage(i).node)) gone.add(r.toString());
    doc.removePage(i);
  }
  const fields = acroFields(doc);
  for (let i = fields.size() - 1; i >= 0; i--) if (gone.has(fields.get(i).toString())) fields.remove(i);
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

/** Pone las hojas en un orden nuevo (order: índices viejos en el orden que quedan). */
export async function reorderPages(bytes, order) {
  const doc = await load(bytes);
  const pages = doc.getPages();
  if (order.length !== pages.length || new Set(order).size !== pages.length) throw new Error("El orden no coincide con las hojas.");
  for (let i = pages.length - 1; i >= 0; i--) doc.removePage(i);
  for (const i of order) doc.addPage(pages[i]);
  return save(doc);
}

/** Deja solo las hojas desde "from" hasta "to" (índices), para un cuaderno nuevo. */
export async function extractPages(bytes, from, to) {
  const doc = await load(bytes);
  const n = doc.getPageCount();
  const gone = new Set();
  for (let i = n - 1; i >= 0; i--) {
    if (i >= from && i <= to) continue;
    for (const r of annotRefs(doc.getPage(i).node)) gone.add(r.toString());
    doc.removePage(i);
  }
  const fields = acroFields(doc);
  for (let i = fields.size() - 1; i >= 0; i--) if (gone.has(fields.get(i).toString())) fields.remove(i);
  return save(doc);
}

/* ---------- sangrado (bleed): los bordes de más que se dejan para la imprenta ----------
   Si el PDF los trae, en doble página se ven repetidos en el lomo. Se recorta cambiando el
   CropBox (lo que se ve) y se guarda el original en /LinCropOrig para poder volver atrás.
   Las anotaciones no se mueven: sus coordenadas no dependen del CropBox. */
const box4 = b => [b.x, b.y, b.width, b.height];
function trimOf(page) {
  if (!page.node.get(PDFName.of("TrimBox"))) return null;
  const t = page.getTrimBox(), c = page.getCropBox();
  const smaller = t.width < c.width - 1 || t.height < c.height - 1;
  return smaller ? t : null;
}
/** Cuántas hojas traen un TrimBox más chico que lo que se ve (count), y si ya está recortado. */
export async function bleedInfo(bytes) {
  const doc = await load(bytes);
  let n = 0, trimmed = 0;
  for (const p of doc.getPages()) { if (trimOf(p)) n++; if (p.node.get(PDFName.of("LinCropOrig"))) trimmed++; }
  return { bytes, count: trimmed ? -trimmed : n };
}
/** Recorta el sangrado: al TrimBox del PDF, o mm milímetros de cada borde si no lo trae. */
export async function trimBleed(bytes, mm = null) {
  const doc = await load(bytes);
  let done = 0;
  for (const p of doc.getPages()) {
    const c = p.getCropBox();
    let t = mm == null ? trimOf(p) : null;
    if (!t && mm != null) { const d = mm * 72 / 25.4; if (c.width > 4 * d && c.height > 4 * d) t = { x: c.x + d, y: c.y + d, width: c.width - 2 * d, height: c.height - 2 * d }; }
    if (!t) continue;
    if (!p.node.get(PDFName.of("LinCropOrig"))) p.node.set(PDFName.of("LinCropOrig"), doc.context.obj(box4(c)));
    p.setCropBox(t.x, t.y, t.width, t.height);
    done++;
  }
  if (!done) throw new Error(mm == null ? "Este PDF no trae marcado el sangrado." : "Las hojas son muy chicas para recortar eso.");
  return { bytes: await save(doc), count: done };
}
/** Vuelve a mostrar el sangrado que se había recortado. */
export async function restoreBleed(bytes) {
  const doc = await load(bytes);
  let done = 0;
  for (const p of doc.getPages()) {
    const o = p.node.lookup(PDFName.of("LinCropOrig"));
    if (!(o instanceof PDFArray)) continue;
    const [x, y, w, h] = o.asArray().map(n => n.asNumber());
    p.setCropBox(x, y, w, h); p.node.delete(PDFName.of("LinCropOrig")); done++;
  }
  return { bytes: await save(doc), count: done };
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


/* Casillas de la Agenda Todo en Uno: si otra app les cambió el dibujo (tilde negro con recuadro),
   se les devuelve su forma original rellena (tilde, círculo, estrella o rombo) en ciruela. */
const AGENDA_SHAPES = {"4": {"s": 8.5, "p": "5.150313 6.370265 m 6.013336 7.42507 l 6.396901 7.851253 7.259923 8.064345 7.835272 8.064345 c 7.909854 7.893872 l 6.918976 6.721866 l 4.70282 3.791852 l 3.168558 1.415877 l 2.795648 .776602 l 2.742375 .670056 2.678447 .542201 2.571901 .478273 c 2.433391 .414345 2.113753 .414345 1.964589 .414345 c 1.623642 .414345 1.54906 .414345 1.474478 .467618 c 1.367932 .542201 1.314659 .691365 1.240077 .840529 c 1.005675 1.330641 .590146 2.3961 .590146 2.92883 c .590146 3.109958 .696692 3.195195 .835202 3.291086 c 1.058948 3.450905 1.378586 3.632033 1.655606 3.632033 c 1.868698 3.632033 1.890007 3.450905 1.953935 3.280432 c 2.167026 2.779666 l 2.19899 2.694429 2.294882 2.3961 2.412082 2.3961 c 2.518628 2.3961 2.646483 2.641156 2.689102 2.715738 c 5.150313 6.370265 l h f"}, "l": {"s": 12.0, "p": ".6 6.007479 m .6 8.999169 3.038227 11.37756 6.014958 11.37756 c 8.976731 11.37756 11.4 8.969252 11.4 6.007479 c 11.4 3.045706 8.976731 .622438 6.014958 .622438 c 3.038227 .622438 .6 3.015789 .6 6.007479 c h f"}, "N": {"s": 14.0, "p": "7.008434 13.06386 m 8.442169 8.526506 l 13.3 8.526506 l 9.386747 5.591566 l 10.90482 .936145 l 7.008434 3.803614 l 3.112048 .936145 l 4.646988 5.591566 l .7 8.526506 l 5.540964 8.526506 l 7.008434 13.06386 l h f"}, "u": {"s": 10.0, "p": "8.292072 5.006259 m 7.390821 3.917246 l 5 .5 l 3.785814 2.340056 l 2.534075 4.004868 l 1.707928 5.006259 l 2.659249 6.182893 l 5 9.5 l 5.951321 7.910292 7.077886 6.420723 8.292072 5.006259 c h f"}};
// Formas propias de la agenda: el relleno copia el dibujo que hay debajo de la casilla.
const PLUM = ".410667 .304 .482667";
const f5 = n => (+n.toFixed(4)).toString();
function curvePath(cx, cy, s, pts) {
  // pts: [x0,y0, then grupos de 6] en múltiplos de s, relativos al centro
  const P = (i) => `${f5(cx + pts[i] * s)} ${f5(cy + pts[i + 1] * s)}`;
  let out = `${P(0)} m\n`;
  for (let i = 2; i < pts.length; i += 6) out += `${P(i)} ${P(i + 2)} ${P(i + 4)} c\n`;
  return out + "h";
}
const HEART = [0, -.38, -.12, -.28, -.46, -.05, -.46, .14, -.46, .34, -.3, .42, -.2, .42, -.1, .42, -.02, .36, 0, .26,
  .02, .36, .1, .42, .2, .42, .3, .42, .46, .34, .46, .14, .46, -.05, .12, -.28, 0, -.38];
const DROP = [0, .46, .08, .3, .34, .05, .34, -.14, .34, -.34, .18, -.46, 0, -.46, -.18, -.46, -.34, -.34, -.34, -.14,
  -.34, .05, -.08, .3, 0, .46];
function shapeFor(tu, ca, w, h, hasZaDb) {
  if (/^Motivaci/i.test(tu)) return `q ${PLUM} rg\n${curvePath(w / 2, h / 2, w * 13 / 12, HEART)} f\nQ`;
  if (/^Vaso \d/i.test(tu)) return `q ${PLUM} rg\n${curvePath(w / 2, h / 2, w * 13 / 12, DROP)} f\nQ`;
  if (/^Me sent/i.test(tu)) {
    const r = w / 2 - 0.9, k = 0.5523 * r, c = w / 2;
    return `q ${PLUM} RG 1.8 w\n${f5(c + r)} ${f5(c)} m ${f5(c + r)} ${f5(c + k)} ${f5(c + k)} ${f5(c + r)} ${f5(c)} ${f5(c + r)} c ` +
      `${f5(c - k)} ${f5(c + r)} ${f5(c - r)} ${f5(c + k)} ${f5(c - r)} ${f5(c)} c ${f5(c - r)} ${f5(c - k)} ${f5(c - k)} ${f5(c - r)} ${f5(c)} ${f5(c - r)} c ` +
      `${f5(c + k)} ${f5(c - r)} ${f5(c + r)} ${f5(c - k)} ${f5(c + r)} ${f5(c)} c S\nQ`;
  }
  const shape = AGENDA_SHAPES[ca];
  if (hasZaDb && shape) return `q ${PLUM} rg ${f5(w / shape.s)} 0 0 ${f5(h / shape.s)} 0 0 cm\n${shape.p}\nQ`;
  return null;
}
const streamText = (st) => {
  try {
    const bytes = st instanceof PDFRawStream ? decodePDFRawStream(st).decode() : st.getContents ? st.getContents() : new Uint8Array();
    return new TextDecoder("latin1").decode(bytes);
  } catch { return ""; }
};

export async function repairAgendaChecks(bytes) {
  const doc = await load(bytes);
  if (!/Agenda Todo en Uno/i.test(doc.getTitle() || "")) return { bytes, count: 0 };
  const ctx = doc.context;
  let count = 0;
  for (const page of doc.getPages()) {
    for (const ref of annotRefs(page.node)) {
      const a = ctx.lookup(ref);
      if (!(a instanceof PDFDict) || decodeName(a, "FT") !== "/Btn") continue;
      const mk = a.lookup(PDFName.of("MK"));
      const caObj = mk instanceof PDFDict ? mk.lookup(PDFName.of("CA")) : null;
      const ca = caObj ? caObj.decodeText() : "";
      const tuObj = a.lookup(PDFName.of("TU"));
      const tu = tuObj && tuObj.decodeText ? tuObj.decodeText() : "";
      const ap = a.lookup(PDFName.of("AP"));
      const n = ap instanceof PDFDict ? ap.lookup(PDFName.of("N")) : null;
      if (!(n instanceof PDFDict)) continue;
      const keys = n.keys().map(k => k.decodeText());
      const onKey = keys.find(k => k !== "Off") || "Yes";
      const raw = keys.map(k => streamText(n.lookup(PDFName.of(k)))).join(" ");
      if (raw.includes("%cuaderno")) continue; // ya arreglada
      const r = a.lookup(PDFName.of("Rect")).asArray().map(x => x.asNumber());
      const w = Math.abs(r[2] - r[0]), h = Math.abs(r[3] - r[1]);
      const body = shapeFor(tu, ca, w, h, /ZaDb/.test(raw));
      if (!body) continue;
      const on = ctx.stream(`%cuaderno\n${body}`, { Type: "XObject", Subtype: "Form", BBox: [0, 0, w, h] });
      const off = ctx.stream("%cuaderno\nq\nQ", { Type: "XObject", Subtype: "Form", BBox: [0, 0, w, h] });
      const nd = ctx.obj({}); nd.set(PDFName.of(onKey), ctx.register(on)); nd.set(PDFName.of("Off"), ctx.register(off));
      a.set(PDFName.of("AP"), ctx.obj({ N: nd }));
      a.delete(PDFName.of("BS")); // otra app le había puesto un borde negro
      count++;
    }
  }
  if (!count) return { bytes, count: 0 };
  return { bytes: await save(doc), count };
}

/* ---------- letra al tipear ----------
   Pone una letra (archivo .ttf, .otf, .woff o .woff2) dentro del PDF y hace que todos los campos para
   tipear la usen: así lo escrito sale con esa letra en la app, al descargar y en otros lectores.
   Sin letra (null) vuelve a la que traía cada campo. */
const KEEP_CHARS = (() => {
  let s = "";
  for (let c = 32; c < 127; c++) s += String.fromCharCode(c);
  for (let c = 160; c < 256; c++) s += String.fromCharCode(c);
  return s + "–—‘’“”•…€¿¡ñÑ";
})();
export async function setFieldFont(bytes, fontBytes, key = "") {
  const doc = await load(bytes);
  const form = doc.getForm(), af = form.acroForm.dict, ctx = doc.context;
  const N = PDFName.of;
  let dr = af.lookup(N("DR"));
  if (!(dr instanceof PDFDict)) { dr = ctx.obj({}); af.set(N("DR"), dr); }
  let fonts = dr.lookup(N("Font"));
  if (!(fonts instanceof PDFDict)) { fonts = ctx.obj({}); dr.set(N("Font"), fonts); }
  // cada letra queda con su propio nombre y no se borra: lo que ya se dibujó con ella la sigue usando
  let h = 0; for (const ch of key || "x") h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const name = "LinF" + h.toString(36);
  if (fontBytes && !fonts.has(N(name))) {
    const { default: fontkit } = await import("../vendor/fontkit.esm.js");
    doc.registerFontkit(fontkit);
    const font = await doc.embedFont(fontBytes, { subset: true });
    // pdf-lib solo anota el ancho y el código de las letras usadas: se usan todas las comunes de una vez
    font.encodeText(KEEP_CHARS.split("").filter(ch => { try { font.encodeText(ch); return true; } catch { return false; } }).join(""));
    fonts.set(N(name), font.ref);
  }
  const DA = N("DA"), ORIG = N("LinDA");
  let n = 0;
  for (const f of form.getFields()) {
    if (!(f instanceof PDFTextField)) continue;
    const dicts = [f.acroField.dict, ...f.acroField.getWidgets().map(w => w.dict)];
    for (const d of dicts) {
      const cur = d.lookup(DA); if (!cur) continue;
      const curText = cur.decodeText ? cur.decodeText() : String(cur.value ?? cur);
      if (!d.has(ORIG)) d.set(ORIG, PDFString.of(curText));
      const orig = d.lookup(ORIG).decodeText();
      if (fontBytes) {
        const m = orig.match(/\/[^\s/]+\s+([\d.]+)\s+Tf/);
        d.set(DA, PDFString.of(m ? orig.replace(m[0], `/${name} ${m[1]} Tf`) : `/${name} 0 Tf ${orig}`));
      } else { d.set(DA, PDFString.of(orig)); d.delete(ORIG); }
      n++;
    }
  }
  return { bytes: await save(doc), count: n };
}

/* ---------- tamaño de la letra de un campo para tipear ----------
   Cambia el tamaño en el propio PDF (DA), así se ve igual en la app, al bajarlo y en otros lectores. */
export async function setFieldSize(bytes, names, size) {
  const doc = await load(bytes);
  const form = doc.getForm(), want = new Set(names);
  const DA = PDFName.of("DA"), ORIG = PDFName.of("LinDA");
  const fix = (d, key) => {
    const cur = d.lookup(key); if (!cur) return false;
    const t = cur.decodeText ? cur.decodeText() : String(cur.value ?? cur);
    const m = t.match(/(\/[^\s/]+\s+)([\d.]+)(\s+Tf)/);
    d.set(key, PDFString.of(m ? t.replace(m[0], `${m[1]}${size}${m[3]}`) : `/Helv ${size} Tf ${t}`));
    return true;
  };
  let n = 0;
  for (const f of form.getFields()) {
    if (!(f instanceof PDFTextField) || !want.has(f.getName())) continue;
    for (const d of [f.acroField.dict, ...f.acroField.getWidgets().map(w => w.dict)]) { if (fix(d, DA)) n++; fix(d, ORIG); }
  }
  return { bytes: await save(doc), count: n };
}

/* ---------- exportar para imprimir ---------- */
/** Tamaño visible (CropBox) y corte (TrimBox, si trae sangrado) de cada hoja. */
export async function pageBoxes(bytes) {
  const doc = await load(bytes);
  const info = doc.getPages().map(p => {
    const c = p.getCropBox(), t = trimOf(p);
    return { crop: [c.x, c.y, c.width, c.height], trim: t ? [t.x, t.y, t.width, t.height] : null, lin: !!p.node.get(LIN) };
  });
  return { bytes, info };
}
/** Cuadernillo: dos hojas por carilla en el orden para imprimir doble faz, doblar y abrochar.
    images: [{ jpg, w, h }] en puntos, todas del mismo tamaño. */
export async function imposeBooklet(images, keepLast = false) {
  const doc = await PDFDocument.create();
  const w = images[0].w, h = images[0].h, n = images.length, N = Math.ceil(n / 4) * 4;
  const emb = [];
  for (const im of images) emb.push(await doc.embedJpg(im.jpg));
  // si faltan hojas para completar de a 4, van en blanco al final; con contratapa, antes de ella
  // (así la contratapa queda afuera, atrás del cuadernillo)
  const order = [...emb];
  if (keepLast && n > 1 && N > n) order.splice(n - 1, 0, ...Array(N - n).fill(null));
  const put = (page, i, x) => { if (order[i]) page.drawImage(order[i], { x, y: 0, width: w, height: h }); };
  for (let k = 0; k < N / 4; k++) {
    const front = doc.addPage([2 * w, h]), back = doc.addPage([2 * w, h]);
    put(front, N - 1 - 2 * k, 0); put(front, 2 * k, w);
    put(back, 2 * k + 1, 0); put(back, N - 2 - 2 * k, w);
  }
  return { bytes: await save(doc), count: N / 4 };
}
/** Imprenta: cada hoja con sangrado y marcas de corte. images: [{ jpg, w, h, b }]: w y h son el
    corte, b el sangrado (la imagen ya trae el sangrado alrededor). */
export async function imposePrinter(images) {
  const doc = await PDFDocument.create();
  const slug = 22, K = rgb(0, 0, 0);
  for (const im of images) {
    const b = im.b, W = im.w + 2 * (b + slug), H = im.h + 2 * (b + slug);
    const p = doc.addPage([W, H]);
    p.drawImage(await doc.embedJpg(im.jpg), { x: slug, y: slug, width: im.w + 2 * b, height: im.h + 2 * b });
    const x0 = slug + b, y0 = slug + b, x1 = x0 + im.w, y1 = y0 + im.h, gap = b + 3, len = 14, t = 0.3;
    for (const x of [x0, x1]) for (const [y, d] of [[y0, -1], [y1, 1]]) p.drawLine({ start: { x, y: y + d * gap }, end: { x, y: y + d * (gap + len) }, thickness: t, color: K });
    for (const y of [y0, y1]) for (const [x, d] of [[x0, -1], [x1, 1]]) p.drawLine({ start: { x: x + d * gap, y }, end: { x: x + d * (gap + len), y }, thickness: t, color: K });
    // las cajas para la imprenta: corte y sangrado
    p.setTrimBox(x0, y0, im.w, im.h);
    p.setBleedBox(slug, slug, im.w + 2 * b, im.h + 2 * b);
  }
  return { bytes: await save(doc), count: images.length };
}

/** Marca de agua en todas las hojas: un texto o una imagen, en diagonal al centro o abajo. */
export async function addWatermark(bytes, { text = "", img = null, imgType = "png", opacity = 0.18, place = "centro", color = [0.42, 0.30, 0.52], scale = null } = {}) {
  const doc = await load(bytes);
  const font = text ? await doc.embedFont(StandardFonts.HelveticaBold) : null;
  const pic = img ? (imgType === "jpg" ? await doc.embedJpg(img) : await doc.embedPng(img)) : null;
  const ink = rgb(...color);
  for (const p of doc.getPages()) {
    const { x: cx, y: cy, width: w, height: h } = p.getCropBox();
    if (pic && scale) {
      // misma cuenta que la muestra de la app (y hacia abajo), pasada a coordenadas del PDF
      const iw = w * scale, ih = iw * pic.height / pic.width, pad = w * 0.04, rects = [];
      if (place === "mosaico") {
        const sx = iw * 1.5, sy = Math.max(ih * 1.8, iw * 0.6);
        for (let y = -ih / 2, r = 0; y < h; y += sy, r++) for (let x = (r % 2 ? sx / 2 : 0) - iw / 2; x < w; x += sx) rects.push([x, y]);
      } else rects.push([place === "esquina" ? w - iw - pad : (w - iw) / 2, place === "arriba" ? pad : place === "centro" ? (h - ih) / 2 : h - ih - pad]);
      for (const [x, y] of rects) p.drawImage(pic, { x: cx + x, y: cy + h - y - ih, width: iw, height: ih, opacity });
    } else if (pic) {
      const k = (place === "centro" ? 0.5 : 0.22) * w / pic.width, iw = pic.width * k, ih = pic.height * k;
      const x = cx + (w - iw) / 2, y = place === "centro" ? cy + (h - ih) / 2 : cy + 18;
      p.drawImage(pic, { x, y, width: iw, height: ih, opacity });
    } else if (text) {
      if (place === "centro") {
        const diag = Math.hypot(w, h) * 0.7;
        const size = Math.min(72, diag / Math.max(1, font.widthOfTextAtSize(text, 1)));
        const tw = font.widthOfTextAtSize(text, size), a = Math.atan2(h, w);
        p.drawText(text, { x: cx + w / 2 - Math.cos(a) * tw / 2 + Math.sin(a) * size * 0.35, y: cy + h / 2 - Math.sin(a) * tw / 2 - Math.cos(a) * size * 0.35,
          size, font, color: ink, opacity, rotate: degrees(a * 180 / Math.PI) });
      } else {
        const size = 9, tw = font.widthOfTextAtSize(text, size);
        p.drawText(text, { x: cx + (w - tw) / 2, y: cy + 14, size, font, color: ink, opacity: Math.min(1, opacity * 3) });
      }
    }
  }
  return save(doc);
}

/** Un "bloque": el dibujo de una plantilla solo, en una hoja aparte, para ponerlo como imagen. */
export async function blockPdf(style) {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]);
  await drawPaper(page, style.endsWith("-lapiz") ? style : style + "-lapiz", doc);
  return save(doc);
}

/** Pone imágenes JPG sobre las hojas (x, y, ancho y alto de 0 a 1, desde arriba a la izquierda). */
export async function placeImages(bytes, items) {
  const doc = await load(bytes);
  for (const it of items) {
    const page = doc.getPage(it.page); if (!page) continue;
    const c = page.getCropBox(), pic = it.png ? await doc.embedPng(it.png) : await doc.embedJpg(it.jpg);
    page.drawImage(pic, { x: c.x + it.x * c.width, y: c.y + c.height - (it.y + it.h) * c.height, width: it.w * c.width, height: it.h * c.height });
  }
  return save(doc);
}

/* ---------- comprimir: las fotos grandes del PDF se achican y se pasan a JPEG ----------
   El texto, los campos y lo dibujado quedan como están (no se pasa la hoja a imagen). */
export async function compressPdf(bytes, { maxDim = 1600, quality = 0.72 } = {}) {
  if (typeof OffscreenCanvas === "undefined" || typeof createImageBitmap === "undefined") throw new Error("este navegador no puede comprimir");
  const doc = await load(bytes);
  const ctx = doc.context, N = s => PDFName.of(s);
  const val = o => (o instanceof PDFRef ? ctx.lookup(o) : o);
  const num = o => { const v = val(o); return v ? Number(v.asNumber ? v.asNumber() : v.toString()) : 0; };
  let changed = 0;
  for (const [ref, obj] of ctx.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    const d = obj.dict;
    if (String(d.get(N("Subtype"))) !== "/Image" || d.get(N("ImageMask")) || d.get(N("Decode"))) continue;
    if (obj.contents.length < 60000 || num(d.get(N("BitsPerComponent"))) !== 8) continue;
    const w = num(d.get(N("Width"))), h = num(d.get(N("Height")));
    if (!w || !h) continue;
    let filter = val(d.get(N("Filter")));
    if (filter instanceof PDFArray) filter = filter.size() === 1 ? val(filter.get(0)) : null;
    const f = String(filter || "");
    if (f !== "/DCTDecode" && f !== "/FlateDecode") continue;
    if (f === "/FlateDecode" && d.get(N("DecodeParms"))) continue;
    // espacio de color: solo RGB o gris (los demás se dejan como están)
    let cs = val(d.get(N("ColorSpace"))), comps = 0;
    if (String(cs) === "/DeviceRGB") comps = 3;
    else if (String(cs) === "/DeviceGray") comps = 1;
    else if (cs instanceof PDFArray && String(val(cs.get(0))) === "/ICCBased") { const icc = val(cs.get(1)); comps = icc?.dict ? num(icc.dict.get(N("N"))) : 0; }
    if (comps !== 3 && comps !== 1) continue;
    try {
      let bmp;
      if (f === "/DCTDecode") bmp = await createImageBitmap(new Blob([obj.contents], { type: "image/jpeg" }));
      else {
        const raw = decodePDFRawStream(obj).decode();
        if (raw.length < w * h * comps) continue;
        const rgba = new Uint8ClampedArray(w * h * 4);
        for (let i = 0, j = 0; i < w * h; i++, j += comps) {
          rgba[i * 4] = raw[j]; rgba[i * 4 + 1] = raw[comps === 3 ? j + 1 : j]; rgba[i * 4 + 2] = raw[comps === 3 ? j + 2 : j]; rgba[i * 4 + 3] = 255;
        }
        bmp = await createImageBitmap(new ImageData(rgba, w, h));
      }
      const k = Math.min(1, maxDim / Math.max(w, h)), nw = Math.max(1, Math.round(w * k)), nh = Math.max(1, Math.round(h * k));
      const oc = new OffscreenCanvas(nw, nh), g = oc.getContext("2d");
      g.fillStyle = "#fff"; g.fillRect(0, 0, nw, nh); g.drawImage(bmp, 0, 0, nw, nh); bmp.close?.();
      const jpg = new Uint8Array(await (await oc.convertToBlob({ type: "image/jpeg", quality })).arrayBuffer());
      if (jpg.length > obj.contents.length * 0.85) continue;
      const nd = d.clone(ctx);
      nd.set(N("Filter"), N("DCTDecode")); nd.delete(N("DecodeParms"));
      nd.set(N("Width"), ctx.obj(nw)); nd.set(N("Height"), ctx.obj(nh));
      nd.set(N("ColorSpace"), N("DeviceRGB")); nd.set(N("BitsPerComponent"), ctx.obj(8));
      nd.set(N("Length"), ctx.obj(jpg.length));
      ctx.assign(ref, PDFRawStream.of(nd, jpg));
      changed++;
    } catch { /* si una imagen no se puede leer, queda como estaba */ }
  }
  const out = await doc.save({ useObjectStreams: true });
  return { bytes: out.length < bytes.length ? out : bytes, count: changed };
}

/* ---------- PDF desde fotos (escaneos): una foto por hoja ---------- */
/* imágenes como hojas: cada imagen en su hoja, entera y centrada. size = [ancho, alto] de las hojas
   del cuaderno, o null para una hoja A4 vertical u horizontal según la imagen */
export async function imagesToPages(items, size = null) {
  const doc = await PDFDocument.create();
  for (const it of items) {
    const buf = it.bytes instanceof Uint8Array ? it.bytes : new Uint8Array(it.bytes);
    const img = /png/i.test(it.type) ? await doc.embedPng(buf) : await doc.embedJpg(buf);
    const land = img.width > img.height;
    const [pw, ph] = size || (land ? [841.89, 595.28] : [595.28, 841.89]);
    const page = doc.addPage([pw, ph]);
    const k = Math.min(pw / img.width, ph / img.height), w = img.width * k, h = img.height * k;
    page.drawImage(img, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
  }
  return save(doc);
}
export async function imagesToPdf(jpegs, size = "a4") {
  const doc = await PDFDocument.create();
  for (const j of jpegs) {
    const img = await doc.embedJpg(j);
    const { width: iw, height: ih } = img;
    let pw, ph;
    if (size === "foto") { pw = 595.28; ph = pw * ih / iw; }
    else { const land = iw > ih; pw = land ? 841.89 : 595.28; ph = land ? 595.28 : 841.89; }
    const page = doc.addPage([pw, ph]);
    const k = Math.min(pw / iw, ph / ih), w = iw * k, h = ih * k;
    page.drawImage(img, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
  }
  return doc.save();
}

/** Imágenes y texto escrito: las imágenes van detrás de los campos para tipear, salvo las que se
    pidieron delante (fronts: [{ page, rect }], en puntos). Así se ven igual en la app y en otros lectores. */
export async function stampLayers(bytes, fronts = []) {
  const doc = await load(bytes);
  const near = (a, b) => a && b && a.every((v, i) => Math.abs(v - b[i]) < 2.5);
  let changed = 0;
  doc.getPages().forEach((page, pi) => {
    const annots = page.node.lookup(PDFName.of("Annots"));
    if (!(annots instanceof PDFArray) || annots.size() < 2) return;
    const mine = fronts.filter(f => f.page === pi + 1).map(f => f.rect);
    const behind = [], other = [], front = [];
    let widgets = 0;
    for (let i = 0; i < annots.size(); i++) {
      const ref = annots.get(i), d = annots.lookup(i);
      const sub = d instanceof PDFDict ? d.get(PDFName.of("Subtype"))?.toString() : "";
      if (sub === "/Widget") widgets++;
      if (sub !== "/Stamp") { other.push(ref); continue; }
      const r = d.lookup(PDFName.of("Rect"));
      const rect = r instanceof PDFArray ? [0, 1, 2, 3].map(k => r.lookup(k)?.asNumber?.() ?? 0) : null;
      const box = rect && [Math.min(rect[0], rect[2]), Math.min(rect[1], rect[3]), Math.max(rect[0], rect[2]), Math.max(rect[1], rect[3])];
      (mine.some(m => near(m, box)) ? front : behind).push(ref);
    }
    if (!widgets) return;
    const order = [...behind, ...other, ...front];
    let same = true;
    for (let i = 0; i < order.length; i++) if (annots.get(i) !== order[i]) { same = false; break; }
    if (same) return;
    page.node.set(PDFName.of("Annots"), doc.context.obj(order));
    changed++;
  });
  return changed ? save(doc) : bytes;
}

/* ---------- links puestos en la app: sobre un sticker, una imagen o un texto ----------
   Son links de PDF de verdad (se ven en cualquier lector y en lo exportado). rect: fracciones
   de la hoja desde arriba a la izquierda [x, y, ancho, alto]. target: { url } o { page } (desde 1). */
const LINLINK = PDFName.of("LinLink");
function pageBox(page) {
  const { x, y, width, height } = page.getCropBox ? page.getCropBox() : { x: 0, y: 0, ...page.getSize() };
  return { x, y, width, height, rot: page.getRotation().angle % 360 };
}
function rectToPdf(page, [fx, fy, fw, fh]) {
  const b = pageBox(page);
  // la hoja girada: las fracciones son de lo que se ve, se pasan al sistema sin girar
  let [L, T, W, H] = [fx, fy, fw, fh];
  if (b.rot === 90) [L, T, W, H] = [fy, 1 - fx - fw, fh, fw];
  else if (b.rot === 180) [L, T, W, H] = [1 - fx - fw, 1 - fy - fh, fw, fh];
  else if (b.rot === 270) [L, T, W, H] = [1 - fy - fh, fx, fh, fw];
  const x0 = b.x + L * b.width, x1 = b.x + (L + W) * b.width, y1 = b.y + (1 - T) * b.height, y0 = b.y + (1 - T - H) * b.height;
  return [x0, y0, x1, y1];
}
function overlap(a, b) {
  const w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
  if (w <= 0 || h <= 0) return 0;
  return (w * h) / Math.min((a[2] - a[0]) * (a[3] - a[1]) || 1, (b[2] - b[0]) * (b[3] - b[1]) || 1);
}
function dropLinLinks(doc, page, rect) {
  const node = page.node, arr = node.lookup(PDFName.of("Annots"));
  if (!(arr instanceof PDFArray)) return 0;
  let n = 0;
  for (let i = arr.size() - 1; i >= 0; i--) {
    const a = doc.context.lookup(arr.get(i));
    if (!(a instanceof PDFDict) || !a.has(LINLINK)) continue;
    const r = a.lookup(PDFName.of("Rect"));
    const ra = r instanceof PDFArray ? r.asArray().map(v => v.asNumber?.() ?? +v.toString()) : null;
    if (!rect || (ra && overlap(ra, rect) > 0.5)) { arr.remove(i); n++; }
  }
  return n;
}
export async function addLink(bytes, pageIndex, rect, target) {
  const doc = await load(bytes);
  const page = doc.getPage(pageIndex), r = rectToPdf(page, rect);
  dropLinLinks(doc, page, r);
  const ctx = doc.context;
  const dict = { Type: "Annot", Subtype: "Link", Rect: r, Border: [0, 0, 0], F: 4 };
  if (target.url) dict.A = { Type: "Action", S: "URI", URI: PDFString.of(target.url) };
  else {
    const p = Math.max(1, Math.min(doc.getPageCount(), target.page | 0));
    dict.Dest = [doc.getPage(p - 1).ref, PDFName.of("Fit")];
  }
  const annot = ctx.obj(dict);
  annot.set(LINLINK, PDFName.of("Si"));
  const ref = ctx.register(annot);
  const arr = page.node.lookup(PDFName.of("Annots"));
  if (arr instanceof PDFArray) arr.push(ref); else page.node.set(PDFName.of("Annots"), ctx.obj([ref]));
  return { bytes: await save(doc), count: 1 };
}
export async function removeLinks(bytes, pageIndex, rect = null) {
  const doc = await load(bytes);
  const page = doc.getPage(pageIndex);
  const n = dropLinLinks(doc, page, rect ? rectToPdf(page, rect) : null);
  return { bytes: await save(doc), count: n };
}

/* ---------- aplanar: los dibujos, textos, stickers y lo tipeado pasan a ser parte de la hoja ----------
   Nadie los puede mover ni borrar. Los links siguen andando. Cada anotación se dibuja con su propia
   apariencia (/AP /N) en el lugar de su Rect, como manda la norma del PDF, y después se quita. */
export async function flattenPdf(bytes) {
  const doc = await load(bytes);
  const ctx = doc.context;
  // lo tipeado y las casillas primero (pdf-lib sabe aplanar el formulario)
  try { doc.getForm().flatten({ updateFieldAppearances: false }); } catch (e) { /* formulario raro: se sigue con lo demás */ }
  let n = 0;
  for (const page of doc.getPages()) {
    const node = page.node, arr = node.lookup(PDFName.of("Annots"));
    if (!(arr instanceof PDFArray)) continue;
    const keep = [], ops = [];
    for (const ref of arr.asArray()) {
      const a = ctx.lookup(ref);
      if (!(a instanceof PDFDict)) continue;
      const sub = decodeName(a, "Subtype");
      if (sub === "/Link") { keep.push(ref); continue; }
      if (sub === "/Popup") continue;
      const flags = a.lookup(PDFName.of("F"));
      const fl = flags ? +flags.toString() : 0;
      if (fl & 2 || fl & 32) continue; // oculta o que no se ve
      const ap = a.lookup(PDFName.of("AP"));
      let normal = ap instanceof PDFDict ? ap.get(PDFName.of("N")) : null;
      let nd = normal ? ctx.lookup(normal) : null;
      // apariencias con estados (casillas): la que corresponde al estado actual
      if (nd instanceof PDFDict && !(nd.has?.(PDFName.of("BBox")))) {
        const as = a.lookup(PDFName.of("AS"));
        normal = as ? nd.get(as) : null; nd = normal ? ctx.lookup(normal) : null;
      }
      if (normal && !(normal instanceof PDFRef) && nd?.dict) normal = ctx.register(nd);
      const dict = nd?.dict || nd;
      const rect = a.lookup(PDFName.of("Rect"));
      if (!normal || !(normal instanceof PDFRef) || !dict || !(rect instanceof PDFArray)) { if (sub === "/Widget") continue; keep.push(ref); continue; }
      const num = v => v ? (v.asNumber?.() ?? +v.toString()) : 0;
      const R = rect.asArray().map(num), bb = dict.lookup(PDFName.of("BBox"));
      const B = bb instanceof PDFArray ? bb.asArray().map(num) : [0, 0, R[2] - R[0], R[3] - R[1]];
      const mx = dict.lookup(PDFName.of("Matrix"));
      const M = mx instanceof PDFArray ? mx.asArray().map(num) : [1, 0, 0, 1, 0, 0];
      const pts = [[B[0], B[1]], [B[2], B[1]], [B[0], B[3]], [B[2], B[3]]].map(([x, y]) => [M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5]]);
      const tx0 = Math.min(...pts.map(p => p[0])), tx1 = Math.max(...pts.map(p => p[0])), ty0 = Math.min(...pts.map(p => p[1])), ty1 = Math.max(...pts.map(p => p[1]));
      const rx0 = Math.min(R[0], R[2]), rx1 = Math.max(R[0], R[2]), ry0 = Math.min(R[1], R[3]), ry1 = Math.max(R[1], R[3]);
      if (tx1 - tx0 < 1e-6 || ty1 - ty0 < 1e-6) continue;
      const sx = (rx1 - rx0) / (tx1 - tx0), sy = (ry1 - ry0) / (ty1 - ty0);
      const name = page.node.newXObject("LinAp", normal);
      const f = v => (Math.round(v * 10000) / 10000).toString();
      ops.push(`q ${f(sx)} 0 0 ${f(sy)} ${f(rx0 - tx0 * sx)} ${f(ry0 - ty0 * sy)} cm ${name.toString()} Do Q`);
      n++;
    }
    if (ops.length) {
      const pre = ctx.register(ctx.stream("q\n")), post = ctx.register(ctx.stream("Q\n" + ops.join("\n") + "\n"));
      node.wrapContentStreams(pre, post);
    }
    if (keep.length) node.set(PDFName.of("Annots"), ctx.obj(keep)); else node.delete(PDFName.of("Annots"));
  }
  // sin formulario: ya no queda nada para tipear
  try { doc.catalog.delete(PDFName.of("AcroForm")); } catch {}
  return { bytes: await save(doc), count: n };
}
