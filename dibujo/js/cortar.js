// Plantillas para imprimir y cortar con tijera o cúter, de fácil a difícil (A4, medidas en mm).

const A4 = [210, 297];
const f = (n) => +n.toFixed(2);
const linea = (pts) => "M" + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join(" L");
const cerrada = (pts) => linea(pts) + " Z";
const circulo = (cx, cy, r) => `M${f(cx - r)} ${f(cy)} A${r} ${r} 0 1 0 ${f(cx + r)} ${f(cy)} A${r} ${r} 0 1 0 ${f(cx - r)} ${f(cy)} Z`;
const rect = (x, y, w, h) => cerrada([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
const redondeado = (x, y, w, h, r) => `M${x + r} ${y} L${x + w - r} ${y} A${r} ${r} 0 0 1 ${x + w} ${y + r} L${x + w} ${y + h - r} A${r} ${r} 0 0 1 ${x + w - r} ${y + h} L${x + r} ${y + h} A${r} ${r} 0 0 1 ${x} ${y + h - r} L${x} ${y + r} A${r} ${r} 0 0 1 ${x + r} ${y} Z`;
const onda = (x0, x1, y, amp, per) => { const p = []; for (let x = x0; x <= x1 + 0.01; x += 1) p.push([x, y + amp * Math.sin(((x - x0) / per) * Math.PI * 2)]); return linea(p); };
const zigzag = (x0, x1, y, amp, per) => { const p = []; for (let x = x0, i = 0; x <= x1 + 0.01; x += per / 2, i++) p.push([x, y + (i % 2 ? amp : -amp)]); return linea(p); };
const estrella = (cx, cy, r1, r2, n = 5) => cerrada(Array.from({ length: n * 2 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / n, r = i % 2 ? r2 : r1; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; }));
const poligono = (cx, cy, r, n, rot = -Math.PI / 2) => cerrada(Array.from({ length: n }, (_, i) => [cx + r * Math.cos(rot + (i * 2 * Math.PI) / n), cy + r * Math.sin(rot + (i * 2 * Math.PI) / n)]));
const corazon = (cx, cy, s) => `M${cx} ${cy + s * 0.9} C${cx - s * 1.3} ${cy + s * 0.1} ${cx - s * 0.9} ${cy - s * 0.9} ${cx} ${cy - s * 0.35} C${cx + s * 0.9} ${cy - s * 0.9} ${cx + s * 1.3} ${cy + s * 0.1} ${cx} ${cy + s * 0.9} Z`;
const espiral = (cx, cy, vueltas, sep) => { const p = []; for (let a = 0; a <= vueltas * Math.PI * 2; a += 0.08) { const r = 3 + (sep * a) / (Math.PI * 2); p.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } return linea(p); };
const nube = (cx, cy) => `M${cx - 40} ${cy + 15} A15 15 0 0 1 ${cx - 30} ${cy - 12} A20 20 0 0 1 ${cx + 5} ${cy - 22} A18 18 0 0 1 ${cx + 35} ${cy - 8} A14 14 0 0 1 ${cx + 40} ${cy + 15} Z`;

// grosor: carril ancho gris (cortás dentro) o línea sola
const CARRIL = (mm) => ({ carril: mm, linea: 0.35 });
const LINEA = (mm) => ({ linea: mm });

export const PLANTILLAS = {
  tijera: [
    { nivel: 1, titulo: "Rectas y zigzag ancho", nota: "Cortá dentro del camino gris.", trazo: CARRIL(6),
      formas: () => [...[0, 1, 2, 3].map((i) => linea([[20, 45 + i * 22], [190, 45 + i * 22]])), zigzag(20, 190, 150, 10, 40), zigzag(20, 190, 190, 10, 30), linea([[20, 225], [105, 245], [190, 225]])] },
    { nivel: 2, titulo: "Ondas y círculos grandes", nota: "Girá el papel, no la tijera.", trazo: CARRIL(3),
      formas: () => [onda(20, 190, 50, 10, 56), onda(20, 190, 90, 12, 42), circulo(60, 170, 35), circulo(150, 170, 30), onda(20, 190, 235, 8, 34)] },
    { nivel: 3, titulo: "Formas", nota: "Entrá por un costado y seguí el borde sin cerrar la tijera del todo.", trazo: LINEA(0.6),
      formas: () => [estrella(55, 70, 32, 14), corazon(150, 72, 30), redondeado(25, 125, 60, 45, 10), poligono(150, 148, 30, 6), circulo(55, 222, 24), nube(150, 225)] },
    { nivel: 4, titulo: "Espirales y detalles", nota: "Cortes cortos y despacio en las curvas cerradas.", trazo: LINEA(0.35),
      formas: () => [espiral(60, 85, 4, 7.5), estrella(150, 80, 30, 9, 8), zigzag(20, 190, 155, 6, 10), ...[0, 1, 2, 3, 4, 5].map((i) => circulo(30 + i * 30, 195, 9)), ...[0, 1, 2, 3, 4].map((i) => estrella(36 + i * 34, 238, 12, 5, 6))] },
  ],
  cuter: [
    { nivel: 1, titulo: "Rectas con regla", nota: "Regla de metal y base de corte. Cortá dentro del camino gris.", trazo: CARRIL(3),
      formas: () => [rect(20, 35, 80, 55), rect(110, 35, 80, 55), rect(20, 105, 170, 30), ...[0, 1, 2].map((i) => linea([[20, 160 + i * 14], [190, 160 + i * 14]])), rect(20, 210, 50, 40), rect(80, 210, 50, 40), rect(140, 210, 50, 40)] },
    { nivel: 2, titulo: "Ventanas", nota: "Primero las ventanas de adentro, después el borde de afuera.", trazo: LINEA(0.6),
      formas: () => [rect(20, 35, 170, 100), ...[0, 1, 2].flatMap((c) => [0, 1].map((r) => rect(32 + c * 54, 47 + r * 44, 38, 32))), rect(20, 150, 80, 100), rect(35, 165, 50, 70), rect(110, 150, 80, 100), ...[0, 1, 2, 3].map((i) => rect(122 + (i % 2) * 30, 162 + Math.floor(i / 2) * 40, 26, 34))] },
    { nivel: 3, titulo: "Ángulos y triángulos", nota: "Pará en cada esquina y empezá el corte nuevo desde ahí.", trazo: LINEA(0.5),
      formas: () => [poligono(60, 75, 40, 3), poligono(150, 78, 38, 5), estrella(60, 175, 40, 18, 6), cerrada([[110, 140], [190, 140], [150, 210]]), cerrada([[118, 148], [182, 148], [150, 198]]), zigzag(20, 190, 240, 8, 20)] },
    { nivel: 4, titulo: "Curvas y detalles chicos", nota: "Varias pasadas suaves. Girá el papel en las curvas.", trazo: LINEA(0.35),
      formas: () => [circulo(55, 70, 35), circulo(55, 70, 22), redondeado(110, 35, 80, 70, 18), redondeado(125, 50, 50, 40, 10), onda(20, 190, 140, 8, 40), ...Array.from({ length: 12 }, (_, i) => rect(24 + (i % 6) * 28, 165 + Math.floor(i / 6) * 22, 14, 12)), ...[0, 1, 2, 3].map((i) => circulo(40 + i * 43, 238, 12))] },
  ],
};

export const CHECKS = {
  tijera: ["Corté sobre la línea", "Bordes lisos, sin escalones", "Giré el papel, no la tijera"],
  cuter: ["Usé la regla en las rectas", "Esquinas limpias", "Corté con pasadas suaves"],
};

export const CONSEJOS = {
  tijera: ["Sentate derecha, con el papel cerca del cuerpo.", "La mano de la tijera casi quieta: la que gira es la del papel.", "Abrí bien y cortá con el fondo de la hoja, sin cerrar la tijera del todo.", "En las formas, primero recortá un cuadrado alrededor y después afiná."],
  cuter: ["Siempre sobre una base de corte.", "Hoja nueva: cuando no corta limpio, partí un segmento.", "Para las rectas, regla de metal, con los dedos bien adentro de la regla.", "Cortá hacia afuera del cuerpo y nunca en dirección a la otra mano.", "Dos o tres pasadas suaves en vez de una fuerte.", "Cuando lo soltás, guardá la hoja."],
};

/** Vista previa de una plantilla (SVG). */
export function vistaSVG(tipo, p, conCabeza = true) {
  const t = p.trazo, d = p.formas();
  const capas = (t.carril ? d.map((x) => `<path d="${x}" fill="none" stroke="#D9D4DC" stroke-width="${t.carril}" stroke-linecap="round" stroke-linejoin="round"/>`).join("") : "") +
    d.map((x) => `<path d="${x}" fill="none" stroke="#2F2A36" stroke-width="${t.linea}" stroke-linecap="round" stroke-linejoin="round"/>`).join("");
  const cabeza = conCabeza ? `<text x="15" y="20" font-family="DM Sans, sans-serif" font-size="7" font-weight="700" fill="#6B4D84">${tipo === "tijera" ? "Tijera" : "Cúter"} · Nivel ${p.nivel} · ${p.titulo}</text>` : "";
  return `<svg viewBox="0 0 ${A4[0]} ${A4[1]}" xmlns="http://www.w3.org/2000/svg"><rect width="${A4[0]}" height="${A4[1]}" fill="#fff"/>${cabeza}${capas}</svg>`;
}

/** RGB (0 a 1) a CMYK, sin perfil de color. */
export function rgbACmyk(r, g, b) {
  const k = 1 - Math.max(r, g, b);
  if (k >= 0.999) return [0, 0, 0, 1];
  return [(1 - r - k) / (1 - k), (1 - g - k) / (1 - k), (1 - b - k) / (1 - k), k];
}

/** El PDF para imprimir: un nivel o todos. */
export async function armarPDF(tipo, niveles, { cmyk = false } = {}) {
  const pdf = await import("../vendor/pdf-lib.esm.min.js");
  const { PDFDocument, StandardFonts, LineCapStyle } = pdf;
  // En CMYK, los colores van como tinta de imprenta (misma conversión que Arma tu cuaderno).
  const rgb = cmyk ? (r, g, b) => pdf.cmyk(...rgbACmyk(r, g, b)) : pdf.rgb;
  const MM = 72 / 25.4;
  const doc = await PDFDocument.create();
  doc.setTitle(`Plantillas para cortar · ${tipo === "tijera" ? "Tijera" : "Cúter"}`); doc.setCreator("Dibujo Todo en Uno");
  const fuente = await doc.embedFont(StandardFonts.Helvetica), negrita = await doc.embedFont(StandardFonts.HelveticaBold);
  const morado = rgb(0x6B / 255, 0x4D / 255, 0x84 / 255), tinta = rgb(0x2F / 255, 0x2A / 255, 0x36 / 255), gris = rgb(0xD9 / 255, 0xD4 / 255, 0xDC / 255), suave = rgb(0x77 / 255, 0x70 / 255, 0x7D / 255);
  const H = A4[1] * MM;
  const texto = (pag, t, x, y, tam, f = fuente, color = tinta) => pag.drawText(t, { x: x * MM, y: H - y * MM, size: tam, font: f, color });
  for (const p of PLANTILLAS[tipo].filter((q) => niveles.includes(q.nivel))) {
    const pag = doc.addPage([A4[0] * MM, H]);
    texto(pag, "Dibujo Todo en Uno · Plantilla para cortar", 15, 13, 7, fuente, suave);
    texto(pag, `${tipo === "tijera" ? "Tijera" : "Cúter"} · Nivel ${p.nivel} · ${p.titulo}`, 15, 21, 12, negrita, morado);
    texto(pag, p.nota, 15, 27, 8, fuente, suave);
    const d = p.formas();
    const trazar = (x, ancho, color) => pag.drawSvgPath(x, { x: 0, y: H, scale: MM, borderColor: color, borderWidth: ancho, borderLineCap: LineCapStyle?.Round ?? 1 });
    if (p.trazo.carril) d.forEach((x) => trazar(x, p.trazo.carril, gris));
    d.forEach((x) => trazar(x, p.trazo.linea, tinta));
    // checklist para anotar en papel
    const y0 = 266;
    pag.drawLine({ start: { x: 15 * MM, y: H - (y0 - 6) * MM }, end: { x: 195 * MM, y: H - (y0 - 6) * MM }, thickness: 0.5, color: gris });
    CHECKS[tipo].forEach((c, i) => {
      const x = 15 + i * 60;
      pag.drawRectangle({ x: x * MM, y: H - (y0 + 3.2) * MM, width: 4 * MM, height: 4 * MM, borderColor: morado, borderWidth: 0.8 });
      texto(pag, c, x + 6, y0 + 2.5, 8);
    });
    texto(pag, "Fecha: ____________      Me costó: ________________________________", 15, y0 + 13, 8, fuente, suave);
    texto(pag, "Sacale una foto a tus cortes y guardala en la app para ver tu avance.", 15, y0 + 20, 7, fuente, suave);
  }
  return new Blob([await doc.save()], { type: "application/pdf" });
}
