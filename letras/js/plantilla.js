// Plantilla para imprimir (A4): cuadros con guías y cuatro marcas en las esquinas para leerla después.
import { GRUPOS } from "./datos.js";

// todo en milímetros, desde arriba a la izquierda
export const HOJA = { ancho: 210, alto: 297 };
export const MARCA = 7;                         // lado de cada marca negra
export const MARCAS = [[15.5, 15.5], [194.5, 15.5], [194.5, 281.5], [15.5, 281.5]]; // centros: arriba izq, arriba der, abajo der, abajo izq
// dos tamaños de cuadro; todos los cuadros de una hoja miden exactamente lo mismo
export const TAMANOS = {
  normal: { cols: 6, filas: 7, cuadro: 28, hueco: 2 },   // 42 por hoja
  grande: { cols: 4, filas: 5, cuadro: 40, hueco: 4 },   // 20 por hoja
};
const ETIQ = 4, Y0 = 28;
export const opcionesDe = (f) => ({ tam: "normal", grilla: "cuadricula", muestra: "imprenta", juego: "todo", ...(f.plantilla || {}) });
// qué letras lleva cada plantilla
export const JUEGOS = {
  todo: { nombre: "Todo", grupos: null },
  letras: { nombre: "Letras y números", grupos: ["mayus", "minus", "num"] },
  especiales: { nombre: "Caracteres especiales", grupos: ["signos", "mas", "acentos"] },
};
export const letrasDelJuego = (f, juego = "todo") => GRUPOS.filter((g) => f.grupos.includes(g.id) && (!JUEGOS[juego]?.grupos || JUEGOS[juego].grupos.includes(g.id))).flatMap((g) => g.letras);

/** Hojas de la plantilla: [{ n, cuadros: [{ ch, x, y, lado }] }] */
export function hojas(fuente, tam = opcionesDe(fuente).tam, juego = opcionesDe(fuente).juego) {
  const T = TAMANOS[tam] || TAMANOS.normal, por = T.cols * T.filas;
  const X0 = (210 - (T.cols * T.cuadro + (T.cols - 1) * T.hueco)) / 2;
  const letras = letrasDelJuego(fuente, juego), out = [];
  for (let i = 0; i < letras.length; i += por) {
    const cuadros = letras.slice(i, i + por).map((ch, k) => ({
      ch, lado: T.cuadro,
      x: X0 + (k % T.cols) * (T.cuadro + T.hueco),
      y: Y0 + Math.floor(k / T.cols) * (T.cuadro + T.hueco + ETIQ) + ETIQ,
    }));
    out.push({ n: out.length + 1, cuadros });
  }
  return out;
}

// guías dentro del cuadro, como fracción del lado (igual que en la app: 1000 unidades)
export const GUIAS = [{ y: 0.1, tipo: "mayus" }, { y: 0.3, tipo: "minus" }, { y: 0.8, tipo: "base" }];

/** Pasa un color de pantalla a CMYK, sin perfil (el negro queda solo en K). */
export function rgbACmyk(r, g, b) {
  const k = 1 - Math.max(r, g, b);
  if (k >= 0.999) return [0, 0, 0, 1];
  return [(1 - r - k) / (1 - k), (1 - g - k) / (1 - k), (1 - b - k) / (1 - k), k];
}
/** Devuelve la función de color de pdf-lib: en RGB o, para imprenta, en CMYK. */
export function colorPDF(lib, enCmyk) {
  return (r, g, b) => enCmyk ? lib.cmyk(...rgbACmyk(r, g, b)) : lib.rgb(r, g, b);
}

export async function pdfPlantilla(fuente, opciones = {}) {
  const op = { ...opcionesDe(fuente), ...opciones };
  const lib = await import("../vendor/pdf-lib.esm.min.js"), { PDFDocument, StandardFonts } = lib, rgb = colorPDF(lib, op.cmyk);
  const doc = await PDFDocument.create();
  doc.setTitle(`Plantilla · ${fuente.nombre}`); doc.setCreator("Letras Todo en Uno");
  const helv = await doc.embedFont(StandardFonts.Helvetica), negrita = await doc.embedFont(StandardFonts.HelveticaBold);
  // letra de muestra: altura de mayúscula de cada fuente, para que llegue justo a la guía
  const muestra = op.muestra === "serif" ? { f: await doc.embedFont(StandardFonts.TimesRoman), cap: 0.662 } : op.muestra === "imprenta" ? { f: helv, cap: 0.718 } : null;
  const mm = 72 / 25.4, H = HOJA.alto * mm;
  const P = (x, y) => ({ x: x * mm, y: H - y * mm });
  // colores claros: se ven al dibujar pero no se leen al escanear
  const lila = rgb(0xB8 / 255, 0xC6 / 255, 0xE0 / 255), fina = rgb(0xDD / 255, 0xE4 / 255, 0xF0 / 255), borde = rgb(0xC9 / 255, 0xBF / 255, 0xD0 / 255), gris = rgb(0.52, 0.49, 0.55), gm = rgb(0.86, 0.85, 0.88);
  const lista = hojas(fuente, op.tam, op.juego);
  const seguro = (f, t) => { try { f.encodeText(t); return t; } catch { return ""; } };
  for (const h of lista) {
    const pg = doc.addPage([HOJA.ancho * mm, H]);
    for (const [cx, cy] of MARCAS) { const p = P(cx - MARCA / 2, cy + MARCA / 2); pg.drawRectangle({ x: p.x, y: p.y, width: MARCA * mm, height: MARCA * mm, color: rgb(0, 0, 0) }); }
    const que = [op.juego !== "todo" ? JUEGOS[op.juego].nombre : "", { imprenta: "sans", serif: "serif" }[op.muestra] || ""].filter(Boolean).join(" ");
    const cola = `${que ? que + "  ·  " : ""}hoja ${h.n} de ${lista.length}`;
    const tt = seguro(negrita, `${fuente.nombre}  ·  ${cola}`) || cola, tw = negrita.widthOfTextAtSize(tt, 11);
    pg.drawText(tt, { ...P(105 - tw / mm / 2, 19.5), size: 11, font: negrita, color: rgb(0.42, 0.3, 0.52) });
    const sub = "Letras Todo en Uno  ·  dibujá con lapicera o fibra negra dentro de cada cuadro";
    pg.drawText(sub, { ...P(105 - helv.widthOfTextAtSize(sub, 7.5) / mm / 2, 24), size: 7.5, font: helv, color: gris });
    for (const c of h.cuadros) {
      const L = c.lado;
      pg.drawText(seguro(helv, c.ch) || "?", { ...P(c.x + 0.6, c.y - 1), size: L > 30 ? 9 : 8, font: helv, color: gris });
      if (op.grilla === "cuadricula") {
        for (let i = 1; i < 10; i++) {
          const t = L * i / 10;
          pg.drawLine({ start: P(c.x + t, c.y), end: P(c.x + t, c.y + L), thickness: i === 5 ? 0.45 : 0.3, color: fina });
          pg.drawLine({ start: P(c.x, c.y + t), end: P(c.x + L, c.y + t), thickness: 0.3, color: fina });
        }
      }
      if (muestra) {
        const t = seguro(muestra.f, c.ch);
        if (t) { let tam = (L * 0.7 / muestra.cap) * mm, w = muestra.f.widthOfTextAtSize(t, tam); if (w > L * 0.92 * mm) { tam *= L * 0.92 * mm / w; w = L * 0.92 * mm; } pg.drawText(t, { ...P(c.x + L / 2 - w / mm / 2, c.y + L * 0.8), size: tam, font: muestra.f, color: gm }); }
      }
      for (const g of GUIAS) {
        const a = P(c.x, c.y + L * g.y), b = P(c.x + L, c.y + L * g.y);
        pg.drawLine({ start: a, end: b, thickness: g.tipo === "base" ? 0.8 : 0.5, color: lila, dashArray: g.tipo === "base" ? undefined : [2, 2] });
      }
      const o = P(c.x, c.y + L);
      pg.drawRectangle({ x: o.x, y: o.y, width: L * mm, height: L * mm, borderColor: borde, borderWidth: 0.6 });
    }
  }
  return new Blob([await doc.save()], { type: "application/pdf" });
}
