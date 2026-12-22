// Plantilla para imprimir (A4): cuadros con guías y cuatro marcas en las esquinas para leerla después.
import { letrasDe } from "./datos.js";

// todo en milímetros, desde arriba a la izquierda
export const HOJA = { ancho: 210, alto: 297 };
export const MARCA = 7;                         // lado de cada marca negra
export const MARCAS = [[15.5, 15.5], [194.5, 15.5], [194.5, 281.5], [15.5, 281.5]]; // centros: arriba izq, arriba der, abajo der, abajo izq
const COLS = 6, FILAS = 7, CUADRO = 28, HUECO = 2, ETIQ = 4, X0 = (210 - (COLS * CUADRO + (COLS - 1) * HUECO)) / 2, Y0 = 28;
export const POR_HOJA = COLS * FILAS;

/** Hojas de la plantilla: [{ n, cuadros: [{ ch, x, y, lado }] }] */
export function hojas(fuente) {
  const letras = letrasDe(fuente), out = [];
  for (let i = 0; i < letras.length; i += POR_HOJA) {
    const cuadros = letras.slice(i, i + POR_HOJA).map((ch, k) => ({
      ch, lado: CUADRO,
      x: X0 + (k % COLS) * (CUADRO + HUECO),
      y: Y0 + Math.floor(k / COLS) * (CUADRO + HUECO + ETIQ) + ETIQ,
    }));
    out.push({ n: out.length + 1, cuadros });
  }
  return out;
}

// guías dentro del cuadro, como fracción del lado (igual que en la app: 1000 unidades)
export const GUIAS = [{ y: 0.1, tipo: "mayus" }, { y: 0.3, tipo: "minus" }, { y: 0.8, tipo: "base" }];

export async function pdfPlantilla(fuente, op = {}) {
  const { PDFDocument, StandardFonts, rgb } = await import("../vendor/pdf-lib.esm.min.js");
  const doc = await PDFDocument.create();
  doc.setTitle(`Plantilla · ${fuente.nombre}`); doc.setCreator("Letras Todo en Uno");
  const helv = await doc.embedFont(StandardFonts.Helvetica), negrita = await doc.embedFont(StandardFonts.HelveticaBold);
  const mm = 72 / 25.4, H = HOJA.alto * mm;
  const P = (x, y) => ({ x: x * mm, y: H - y * mm });
  const lila = rgb(0xB8 / 255, 0xC6 / 255, 0xE0 / 255), borde = rgb(0xC9 / 255, 0xBF / 255, 0xD0 / 255), gris = rgb(0.52, 0.49, 0.55), guia = rgb(0.91, 0.89, 0.93);
  const lista = hojas(fuente);
  const seguro = (t) => { try { helv.encodeText(t); return t; } catch { return "?"; } };
  for (const h of lista) {
    const pg = doc.addPage([HOJA.ancho * mm, H]);
    for (const [cx, cy] of MARCAS) { const p = P(cx - MARCA / 2, cy + MARCA / 2); pg.drawRectangle({ x: p.x, y: p.y, width: MARCA * mm, height: MARCA * mm, color: rgb(0, 0, 0) }); }
    const tit = `${fuente.nombre}  ·  hoja ${h.n} de ${lista.length}`;
    const tt = seguro(tit), tw = negrita.widthOfTextAtSize(tt, 11);
    pg.drawText(tt, { ...P(105 - tw / mm / 2, 19.5), size: 11, font: negrita, color: rgb(0.42, 0.3, 0.52) });
    const sub = "Letras Todo en Uno  ·  dibujá con lapicera o fibra negra dentro de cada cuadro";
    pg.drawText(sub, { ...P(105 - helv.widthOfTextAtSize(sub, 7.5) / mm / 2, 24), size: 7.5, font: helv, color: gris });
    for (const c of h.cuadros) {
      const L = c.lado;
      pg.drawText(seguro(c.ch), { ...P(c.x + 0.6, c.y - 1), size: 8, font: helv, color: gris });
      if (op.guia) {
        const tam = (L * 0.7 / 0.718) * mm, w = helv.widthOfTextAtSize(seguro(c.ch), tam);
        pg.drawText(seguro(c.ch), { ...P(c.x + L / 2 - w / mm / 2, c.y + L * 0.8), size: tam, font: helv, color: guia });
      }
      for (const g of GUIAS) {
        const a = P(c.x, c.y + L * g.y), b = P(c.x + L, c.y + L * g.y);
        pg.drawLine({ start: a, end: b, thickness: g.tipo === "base" ? 0.7 : 0.45, color: lila, dashArray: g.tipo === "base" ? undefined : [2, 2] });
      }
      const o = P(c.x, c.y + L);
      pg.drawRectangle({ x: o.x, y: o.y, width: L * mm, height: L * mm, borderColor: borde, borderWidth: 0.6 });
    }
  }
  return new Blob([await doc.save()], { type: "application/pdf" });
}
