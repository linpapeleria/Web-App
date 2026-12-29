// El recorrido: etapas y ejercicios. Todo se dibuja mirando algo real (o de memoria), nunca calcando.

/* ---------- ayudas para los dibujos de ejemplo ---------- */
const T = "#2F2A36", L = "#9A72B5", M = "#6B4D84", G = "#B9B2BE", G2 = "#E6DDE4";
const sv = (inner, w = 320, h = 190) => `<svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" class="ejemplo-svg">${inner}</svg>`;
const tx = (x, y, t, o = {}) => `<text x="${x}" y="${y}" font-family="Caveat, cursive" font-weight="700" font-size="${o.s || 17}" fill="${o.c || M}" text-anchor="${o.a || "middle"}">${t}</text>`;
const ln = (x1, y1, x2, y2, o = {}) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${o.c || T}" stroke-width="${o.w || 2}" stroke-linecap="round"${o.d ? ` stroke-dasharray="${o.d}"` : ""}/>`;
const pa = (d, o = {}) => `<path d="${d}" fill="${o.f || "none"}" stroke="${o.c || T}" stroke-width="${o.w ?? 2}" stroke-linecap="round" stroke-linejoin="round"${o.d ? ` stroke-dasharray="${o.d}"` : ""}${o.o ? ` opacity="${o.o}"` : ""}/>`;
const el = (cx, cy, rx, ry, o = {}) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${o.f || "none"}" stroke="${o.c || T}" stroke-width="${o.w ?? 2}"${o.d ? ` stroke-dasharray="${o.d}"` : ""}${o.r ? ` transform="rotate(${o.r} ${cx} ${cy})"` : ""}/>`;

function azar(seed) { return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** Curva suave que pasa por todos los puntos. */
function curva(p, cerrada = false) {
  if (p.length < 2) return "";
  const P = cerrada ? [p[p.length - 1], ...p, p[0], p[1]] : [p[0], ...p, p[p.length - 1]];
  let d = `M${P[1][0].toFixed(1)} ${P[1][1].toFixed(1)}`;
  for (let i = 1; i < P.length - 2; i++) {
    const [a, b, c, e] = [P[i - 1], P[i], P[i + 1], P[i + 2]];
    d += ` C${(b[0] + (c[0] - a[0]) / 6).toFixed(1)} ${(b[1] + (c[1] - a[1]) / 6).toFixed(1)} ${(c[0] - (e[0] - b[0]) / 6).toFixed(1)} ${(c[1] - (e[1] - b[1]) / 6).toFixed(1)} ${c[0].toFixed(1)} ${c[1].toFixed(1)}`;
  }
  return d;
}
/** Le agrega temblor a una línea (como la de un dibujo hecho sin mirar). */
function temblor(p, amp, seed, pasos = 3) {
  const r = azar(seed), out = [];
  for (let i = 0; i < p.length - 1; i++) for (let k = 0; k < pasos; k++) {
    const t = k / pasos; out.push([p[i][0] + (p[i + 1][0] - p[i][0]) * t + (r() - 0.5) * amp, p[i][1] + (p[i + 1][1] - p[i][1]) * t + (r() - 0.5) * amp]);
  }
  out.push(p[p.length - 1]); return out;
}
function hslHex(h, s, l) {
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)))).toString(16).padStart(2, "0");
  return "#" + f(0) + f(8) + f(4);
}
const mover = (p, dx, dy, s = 1) => p.map(([x, y]) => [x * s + dx, y * s + dy]);
const OJO = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-14 0 Q0 -11 14 0 Q0 11 -14 0Z" fill="#fff" stroke="${M}" stroke-width="2"/><circle r="4.5" fill="${M}"/></g>`;
const LAMPARA = (x, y) => `<g transform="translate(${x} ${y})"><path d="M-10 -6 L10 -6 L6 6 L-6 6Z" fill="#F7E2CC" stroke="${M}" stroke-width="1.8"/>${[[-12, 12], [0, 15], [12, 12]].map(([a, b]) => ln(a * .7, 9, a * 1.3, b + 4, { c: "#E9B872", w: 1.6 })).join("")}</g>`;

const TIJERA = (x, y, r = 0) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(1.5)"><circle cx="-14" cy="-8" r="7" fill="none" stroke="${M}" stroke-width="3"/><circle cx="-14" cy="8" r="7" fill="none" stroke="${M}" stroke-width="3"/><path d="M-8 -4 L22 4 M-8 4 L22 -4" stroke="${T}" stroke-width="3" stroke-linecap="round"/></g>`;
const CUTER = (x, y, r = 0) => `<g transform="translate(${x} ${y}) rotate(${r})"><rect x="-34" y="-6" width="40" height="12" rx="3" fill="#F7E2CC" stroke="${M}" stroke-width="2"/><path d="M6 -4 L22 -4 L16 4 L6 4Z" fill="#E6DDE4" stroke="${T}" stroke-width="1.6"/></g>`;

// taza: contorno de una sola línea (para el contorno ciego)
const TAZA = [[45, 60], [60, 67], [80, 70], [100, 67], [115, 60], [116, 75], [132, 74], [142, 85], [140, 104], [128, 112], [114, 111], [113, 130], [100, 137], [80, 140], [60, 137], [47, 130], [45, 95], [45, 60], [60, 53], [80, 50], [100, 53], [115, 60]];
const tazaLimpia = (dx, dy, s = 1) => {
  const q = (x, y) => `${x * s + dx} ${y * s + dy}`;
  return `<path d="M${q(45, 60)} L${q(47, 130)} Q${q(80, 146)} ${q(113, 130)} L${q(115, 60)} Z" fill="#EFE7F4" stroke="${G}" stroke-width="2"/>` +
    `<ellipse cx="${80 * s + dx}" cy="${60 * s + dy}" rx="${35 * s}" ry="${10 * s}" fill="#fff" stroke="${G}" stroke-width="2"/>` +
    `<path d="M${q(115, 76)} C${q(146, 70)} ${q(148, 112)} ${q(114, 112)}" fill="none" stroke="${G}" stroke-width="${7 * s}" stroke-linecap="round"/>`;
};

/* ---------- etapas ---------- */
export const ETAPAS = [
  { id: "mirar", nombre: "Mirar", sub: "Línea y gesto", semanas: "Semanas 1 a 3", color: "rosa" },
  { id: "formas", nombre: "Formas", sub: "Construcción y volumen", semanas: "Semanas 4 a 7", color: "salvia" },
  { id: "medir", nombre: "Medir", sub: "Proporción a ojo", semanas: "Semanas 8 a 11", color: "celeste" },
  { id: "recordar", nombre: "Recordar", sub: "Dibujo de memoria", semanas: "Semanas 12 a 14", color: "durazno" },
  { id: "luz", nombre: "Luz", sub: "Valores, luz y sombra", semanas: "Semanas 15 a 18", color: "lila" },
  { id: "linea", nombre: "Línea", sub: "Línea modulada", semanas: "Semanas 19 a 21", color: "rosa" },
  { id: "color", nombre: "Color", sub: "Sombras de color y paletas", semanas: "Semanas 22 a 26", color: "salvia" },
  { id: "mano", nombre: "Precisión", sub: "Tijera, cúter y ojo de diseñadora", semanas: "Todas las semanas, un rato", color: "durazno" },
];

/* ---------- ejercicios ---------- */
export const EJERCICIOS = [
  // MIRAR
  {
    id: "ciego", etapa: "mirar", titulo: "Contorno ciego", minutos: 3, cronometro: true, tapar: true,
    pasos: ["Elegí algo real: tu mano, una taza, una planta.", "Mirá solo el objeto. Nunca la hoja.", "Seguí el borde con los ojos y el lápiz a la vez, despacio.", "No levantes el lápiz."],
    tip: "Que quede raro está bien: entrenás el ojo, no el dibujo.",
    checks: ["No miré la hoja", "Fui despacio, curva por curva", "Hice una sola línea"],
    ejemplo: () => sv(tazaLimpia(10, 10) + OJO(90, 40, .9) + tx(92, 182, "mirás esto") + pa(curva(mover(temblor(TAZA, 7, 7), 165, 15, 1.02)), { w: 2.2 }) + tx(245, 182, "dibujás sin mirar")),
  },
  {
    id: "semiciego", etapa: "mirar", titulo: "Contorno semiciego", minutos: 5, cronometro: true,
    pasos: ["Mismo objeto, una sola línea.", "Mirás el objeto casi todo el tiempo.", "A la hoja solo cuando cambiás de borde, un segundo."],
    checks: ["Miré más el objeto que la hoja", "Seguí bordes de adentro también (pliegues, cortes)", "La línea es tranquila"],
    ejemplo: () => sv(tazaLimpia(10, 10) + pa(curva(mover(temblor(TAZA, 2.5, 3), 165, 15)), { w: 2.2 }) + [[210, 65], [295, 75], [245, 146]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4" fill="${L}"/>`).join("") + tx(92, 182, "mirás esto") + tx(245, 182, "• = miraste la hoja", { s: 15 })),
  },
  {
    id: "gesto", etapa: "mirar", titulo: "Gesto rápido", minutos: 1, cronometro: { tiempo: 60, cantidad: 10 }, herramienta: "cronometro",
    pasos: ["Buscá la línea de acción: la curva que atraviesa toda la pose.", "Primero esa línea, después las masas grandes.", "Nada de detalles. Se termina el tiempo, pasás a otra."],
    tip: "Sirve tu mascota, gente en casa o tus propias fotos.",
    checks: ["Empecé por la línea de acción", "No me frené en detalles", "Se siente movimiento"],
    ejemplo: () => sv(
      pa("M38 34 C70 70 22 112 58 160", { c: L, w: 4 }) + tx(48, 182, "1 · acción") +
      pa("M138 34 C170 70 122 112 158 160", { c: "#D8C8E4", w: 4 }) + el(143, 30, 11, 12, { c: G }) + el(150, 72, 13, 24, { c: G, r: -18 }) + el(146, 118, 16, 12, { c: G, r: 10 }) + tx(152, 182, "2 · masas") +
      pa("M243 22 C232 30 236 44 248 42 C258 38 254 24 243 22", { w: 2 }) + pa("M246 44 C262 66 250 96 248 112 C246 124 238 136 232 160", { w: 2.2 }) + pa("M248 112 C258 128 266 140 264 162", { w: 2.2 }) + pa("M252 58 C270 60 284 50 292 36", { w: 2 }) + pa("M250 62 C236 74 230 86 226 96", { w: 2 }) + tx(255, 182, "3 · gesto")),
  },
  {
    id: "trazos", etapa: "mirar", titulo: "Trazos seguros", minutos: 5, cronometro: true,
    pasos: ["Marcá dos puntos y unilos de un solo trazo.", "Mové el brazo desde el hombro, no solo la muñeca.", "Hacé filas de rectas, curvas y elipses."],
    tip: "Es el calentamiento antes de cualquier ejercicio.",
    checks: ["No repasé las líneas", "Las rectas llegan al punto", "Las elipses salen parejas"],
    ejemplo: () => sv([0, 1, 2].map((i) => `<circle cx="30" cy="${34 + i * 26}" r="3" fill="${L}"/><circle cx="140" cy="${28 + i * 30}" r="3" fill="${L}"/>` + ln(30, 34 + i * 26, 140, 28 + i * 30, { w: 2 })).join("") +
      [0, 1, 2].map((i) => pa(`M30 ${130 + i * 18} Q85 ${108 + i * 18} 140 ${130 + i * 18}`, { w: 2 })).join("") +
      [0, 1, 2, 3].map((i) => el(205 + (i % 2) * 62, 52 + Math.floor(i / 2) * 58, 26, 13 + (i % 2) * 5, { w: 2 }) + el(205 + (i % 2) * 62, 52 + Math.floor(i / 2) * 58, 26, 13 + (i % 2) * 5, { w: 1.2, c: G, r: 2 })).join("") +
      tx(236, 178, "sin repasar")),
  },

  // FORMAS
  {
    id: "formas", etapa: "formas", titulo: "Encontrá las formas", minutos: 10, cronometro: true,
    pasos: ["Mirá un objeto de tu casa.", "Buscá qué formas lo arman: cubo, cilindro, esfera, cono.", "Dibujá solo esas formas, transparentes, con sus líneas de atrás."],
    checks: ["Encontré al menos dos formas", "Dibujé también lo que no se ve", "Las formas se apoyan bien entre sí"],
    ejemplo: () => sv(
      el(70, 50, 34, 10, { c: G, d: "4 4" }) + el(70, 130, 34, 10, { c: G, d: "4 4" }) + ln(36, 50, 36, 130, { c: G }) + ln(104, 50, 104, 130, { c: G }) + el(118, 90, 14, 24, { c: L, w: 2 }) + tx(75, 175, "taza: cilindro + aro", { s: 15 }) +
      pa("M210 30 L180 92 L262 92 L232 30 Z", { c: G, d: "4 4" }) + el(221, 92, 41, 8, { c: G }) + ln(221, 100, 221, 140, { c: G, w: 4 }) + el(221, 146, 26, 7, { c: L, w: 2 }) + tx(232, 175, "lámpara: cono + cilindro", { s: 15 })),
  },
  {
    id: "girar", etapa: "formas", titulo: "Girar en la cabeza", minutos: 10, herramienta: "girar",
    pasos: ["La app te dice una forma y cómo está girada.", "Dibujala sin ver ningún modelo.", "Tocá Ver cómo es y compará."],
    checks: ["Las líneas paralelas se acercan hacia el mismo lado", "Las elipses de un mismo cilindro son parecidas", "La forma no se ve chata"],
    ejemplo: () => sv(`<g transform="translate(60 0)">` +
      pa("M120 60 L170 40 L230 62 L180 86 Z", { w: 2 }) + pa("M120 60 L122 130 L180 156 L180 86", { w: 2 }) + pa("M180 156 L228 132 L230 62", { w: 2 }) + pa("M122 130 L172 112 L228 132", { c: L, d: "5 5", w: 1.6 }) + ln(172, 112, 170, 40, { c: L, d: "5 5", w: 1.6 }) + `</g>` +
      tx(10, 40, "un cubo girado 30°,", { s: 16, a: "start" }) + tx(10, 60, "visto desde arriba", { s: 16, a: "start" }) + tx(10, 150, "lo de atrás,", { s: 15, a: "start", c: L }) + tx(10, 168, "punteado", { s: 15, a: "start", c: L })),
  },
  {
    id: "construir", etapa: "formas", titulo: "Construir un objeto", minutos: 15, cronometro: true,
    pasos: ["Elegí un objeto de tu casa (botella, lámpara, zapatilla).", "Primero las formas básicas, suaves y transparentes.", "Después ajustá el contorno real encima.", "Borrá apenas lo que sobra."],
    checks: ["Empecé por las formas grandes", "Las partes tienen el tamaño correcto entre sí", "El contorno final sigue las formas"],
    ejemplo: () => sv(
      el(90, 150, 32, 9, { c: G }) + el(90, 80, 32, 9, { c: G, d: "4 4" }) + ln(58, 80, 58, 150, { c: G }) + ln(122, 80, 122, 150, { c: G }) + pa("M58 80 L80 46 M122 80 L100 46", { c: G, d: "4 4" }) + el(90, 46, 10, 3, { c: G }) + ln(80, 46, 80, 24, { c: G }) + ln(100, 46, 100, 24, { c: G }) + el(90, 24, 10, 3, { c: G }) +
      tx(90, 180, "1 · formas") +
      pa("M222 24 L222 46 C222 60 190 66 190 86 L190 146 C190 160 254 160 254 146 L254 86 C254 66 222 60 222 46 L222 24 M242 24 L242 46", { w: 0 }) +
      pa("M212 24 L212 44 C212 58 188 66 188 84 L188 148 C188 160 256 160 256 148 L256 84 C256 66 232 58 232 44 L232 24 Z", { w: 2.4 }) + el(222, 24, 10, 3, { w: 2 }) + tx(222, 180, "2 · contorno")),
  },
  {
    id: "elipses", etapa: "formas", titulo: "Elipses y altura de los ojos", minutos: 10, cronometro: true,
    pasos: ["Poné tres vasos a distintas alturas: arriba de un mueble, a la altura de tus ojos y en el piso.", "Mirá cómo cambia la boca de cada uno.", "Dibujalos y marcá la línea de tus ojos."],
    tip: "Más lejos de tus ojos (arriba o abajo), más redonda la elipse.",
    checks: ["Marqué la línea de los ojos", "La elipse del piso es la más abierta", "La base es más redonda que la boca"],
    ejemplo: () => sv(
      ln(10, 92, 310, 92, { c: L, d: "6 5", w: 1.6 }) + tx(268, 86, "tus ojos", { s: 15 }) +
      el(70, 22, 20, 5) + el(70, 62, 20, 8) + ln(50, 22, 50, 62) + ln(90, 22, 90, 62) +
      ln(140, 92, 180, 92, { w: 2.4 }) + ln(140, 92, 142, 132) + ln(180, 92, 178, 132) + pa("M142 132 Q160 137 178 132") +
      el(240, 128, 22, 10) + el(240, 166, 20, 13) + ln(218, 128, 220, 166) + ln(262, 128, 260, 166)),
  },

  // MEDIR
  {
    id: "lapiz", etapa: "medir", titulo: "Medir con el lápiz", minutos: 15, cronometro: true,
    pasos: ["Brazo estirado del todo, un ojo cerrado.", "Tomá una parte como unidad (por ejemplo, el ancho de la botella).", "Contá cuántas unidades entran en el alto.", "Pasá esas proporciones a la hoja."],
    checks: ["Medí siempre con el brazo estirado", "Usé una sola unidad para todo", "Las proporciones del dibujo coinciden con las medidas"],
    ejemplo: () => sv(
      `<rect x="70" y="40" width="40" height="120" rx="8" fill="#EFE7F4" stroke="${G}" stroke-width="2"/>` + `<rect x="82" y="20" width="16" height="20" rx="3" fill="#EFE7F4" stroke="${G}" stroke-width="2"/>` +
      [0, 1, 2].map((i) => ln(124, 40 + i * 40, 134, 40 + i * 40, { c: L }) + tx(146, 66 + i * 40, String(i + 1), { s: 17 })).join("") + ln(124, 160, 134, 160, { c: L }) + ln(129, 40, 129, 160, { c: L, w: 1.4 }) +
      ln(70, 172, 110, 172, { c: L }) + tx(90, 188, "1 unidad", { s: 15 }) +
      `<rect x="226" y="14" width="10" height="130" rx="3" fill="#F7E2CC" stroke="${M}" stroke-width="1.8"/>` + pa("M226 144 L231 160 L236 144", { c: M, w: 1.8, f: "#F7E2CC" }) + el(231, 70, 15, 9, { c: M, w: 2, f: "#F3D9DF" }) + tx(252, 75, "el pulgar", { s: 16, a: "start" }) + tx(252, 93, "marca", { s: 16, a: "start" })),
  },
  {
    id: "negativo", etapa: "medir", titulo: "Espacios negativos", minutos: 15, cronometro: true,
    pasos: ["Elegí algo con huecos: una silla, una planta, tu mano abierta.", "No dibujes el objeto: dibujá las formas de los huecos.", "Si los huecos están bien, el objeto aparece solo."],
    checks: ["Dibujé los huecos, no las patas", "Cada hueco tiene su forma propia", "El objeto quedó en proporción"],
    ejemplo: () => sv(
      `<path d="M110 20 L190 20 L190 90 L110 90 Z" fill="none" stroke="${G}" stroke-width="2"/><path d="M104 90 L196 90 L196 102 L104 102 Z" fill="${G2}" stroke="${G}" stroke-width="2"/>` +
      `<path d="M118 28 L182 28 L182 82 L118 82 Z" fill="${L}" opacity=".35"/>` + `<path d="M114 102 L186 102 L186 168 L178 168 L178 120 L122 120 L122 168 L114 168Z" fill="none" stroke="${G}" stroke-width="2"/>` +
      `<path d="M122 120 L178 120 L178 168 L122 168 Z" fill="${L}" opacity=".35"/>` + tx(250, 70, "dibujá esto,", { s: 17 }) + tx(250, 90, "lo lila", { s: 17 }) + ln(222, 96, 186, 110, { c: L, w: 1.4 })),
  },
  {
    id: "plomada", etapa: "medir", titulo: "Ángulos y plomada", minutos: 10, cronometro: true,
    pasos: ["Sostené el lápiz bien vertical frente a un objeto.", "Compará cada borde inclinado con esa vertical (o con una horizontal).", "Pasá a la hoja el mismo ángulo."],
    checks: ["Comparé cada ángulo con la vertical o la horizontal", "Revisé qué puntos quedan alineados", "Los ángulos del dibujo se parecen a los reales"],
    ejemplo: () => sv(
      pa("M60 140 L110 60 L230 60 L280 140 Z", { c: G, w: 2 }) + ln(110, 30, 110, 170, { c: L, d: "6 5", w: 1.6 }) + ln(30, 140, 300, 140, { c: L, d: "6 5", w: 1.6 }) +
      pa("M110 92 A32 32 0 0 0 93 87", { c: M, w: 2 }) + tx(175, 112, "¿cuánto se inclina?", { s: 15 }) + tx(250, 40, "techo de una casa,", { s: 15 }) + tx(250, 56, "borde de una mesa", { s: 15 })),
  },
  {
    id: "ojo", etapa: "medir", titulo: "Entrená el ojo", minutos: 5, herramienta: "ojo",
    pasos: ["Juegos cortos para medir a ojo: la mitad de una línea, un ángulo de memoria, la proporción de un rectángulo.", "Cada ronda te dice cuánto te alejaste."],
    tip: "Mirá cómo baja tu error con los días.",
    checks: [],
    ejemplo: () => sv(ln(40, 70, 280, 110, { w: 3 }) + `<circle cx="160" cy="90" r="6" fill="${L}"/>` + ln(160, 74, 160, 106, { c: L, w: 1.4, d: "3 3" }) + tx(160, 140, "tocá la mitad") + tx(160, 162, "error: 2 %", { s: 15, c: T })),
  },

  // RECORDAR
  {
    id: "memoria", etapa: "recordar", titulo: "Mirar y ocultar", minutos: 10, herramienta: "memoria",
    pasos: ["Elegí una foto tuya o sacá una de algo de tu casa.", "Mirala un rato con atención.", "Se oculta y la dibujás de memoria.", "Al final se ven las dos juntas."],
    checks: ["Antes de que se oculte, me fijé en la forma general", "Me acordé de las proporciones", "Anoté qué me olvidé"],
    ejemplo: () => sv(OJO(60, 80, 1.6) + tx(60, 130, "mirás 1 minuto") + pa("M110 80 L140 80 M132 72 L140 80 L132 88", { c: G }) +
      `<g transform="translate(160 62)"><path d="M0 18 Q22 6 44 18" fill="none" stroke="${M}" stroke-width="3" stroke-linecap="round"/></g>` + tx(182, 130, "se oculta") + pa("M215 80 L245 80 M237 72 L245 80 L237 88", { c: G }) +
      `<g transform="translate(270 50) rotate(35)"><rect x="-5" y="0" width="10" height="52" rx="3" fill="#F7E2CC" stroke="${M}" stroke-width="2"/><path d="M-5 52 L0 64 L5 52" fill="#F7E2CC" stroke="${M}" stroke-width="2"/></g>` + tx(265, 130, "dibujás")),
  },
  {
    id: "de-memoria", etapa: "recordar", titulo: "Primero de memoria, después mirando", minutos: 15, cronometro: true,
    pasos: ["Dibujá un objeto que usás todos los días sin mirarlo (tu taza, tus zapatillas).", "Después buscalo y miralo bien.", "Anotá lo que te olvidaste o cambiaste.", "Dibujalo otra vez de memoria."],
    checks: ["Lo dibujé primero sin mirarlo", "Anoté al menos tres diferencias", "El segundo dibujo de memoria salió mejor"],
    ejemplo: () => sv(pa("M50 60 L52 130 Q80 140 108 130 L110 60", { w: 2.2 }) + el(80, 60, 30, 8, { w: 2.2 }) + pa("M110 78 C130 80 130 108 108 112", { w: 2.2 }) + tx(80, 170, "de memoria") +
      tazaLimpia(160, 15) + tx(242, 170, "mirando") + tx(160, 38, "¿y el borde?", { s: 15, c: L })),
  },
  {
    id: "intencion", etapa: "recordar", titulo: "Mirar con intención", minutos: 10, cronometro: true,
    pasos: ["Mirá un objeto un minuto.", "Decí en voz alta cinco cosas: forma general, proporción, dónde está la luz, qué está adelante, un detalle.", "Dejá de mirarlo y dibujalo."],
    checks: ["Nombré las cinco cosas", "Las cinco aparecen en el dibujo"],
    ejemplo: () => sv(OJO(60, 90, 1.8) + ["forma general", "proporción", "dónde está la luz", "qué está adelante", "un detalle"].map((t, i) => `<circle cx="140" cy="${38 + i * 26}" r="9" fill="#EFE7F4"/>` + tx(140, 44 + i * 26, String(i + 1), { s: 15 }) + tx(158, 44 + i * 26, t, { s: 17, a: "start", c: T })).join("")),
  },

  // LUZ
  {
    id: "escala", etapa: "luz", titulo: "Escala de 5 valores", minutos: 10, cronometro: true,
    pasos: ["Dibujá 5 cuadrados en fila.", "El primero queda blanco (el papel). El último, lo más oscuro que puedas.", "Completá los del medio en pasos parejos.", "Probá con un lápiz blando (2B o 4B)."],
    checks: ["Los pasos se ven parejos", "El blanco es el papel limpio", "El más oscuro es bien oscuro"],
    ejemplo: () => sv(["#FFFFFF", "#D9D4DC", "#A9A1AE", "#6E6573", "#2F2A36"].map((c, i) => `<rect x="${30 + i * 54}" y="50" width="50" height="60" fill="${c}" stroke="${G}" stroke-width="1.5"/>` + tx(55 + i * 54, 134, String(i + 1), { s: 18 })).join("") + tx(55, 160, "papel", { s: 15 }) + tx(271, 160, "lo más oscuro", { s: 15 })),
  },
  {
    id: "esfera", etapa: "luz", titulo: "La esfera y la luz", minutos: 20, cronometro: true,
    pasos: ["Poné una pelota o una naranja junto a una lámpara, en un cuarto oscuro.", "Buscá: la luz, el medio tono, la sombra propia, la luz reflejada y la sombra proyectada.", "Dibujala con esos 5 valores."],
    tip: "La sombra proyectada es más oscura pegada al objeto.",
    checks: ["Se ve el borde donde empieza la sombra", "La luz reflejada es más oscura que la luz", "La sombra proyectada se oscurece cerca del objeto"],
    ejemplo: () => sv(`<g transform="translate(22 0)"><defs><radialGradient id="ge" cx=".35" cy=".33" r=".75"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".35" stop-color="#D9D4DC"/><stop offset=".7" stop-color="#6E6573"/><stop offset=".86" stop-color="#4A4350"/><stop offset="1" stop-color="#857C8B"/></radialGradient><radialGradient id="gs" cx=".3" cy=".5" r=".7"><stop offset="0" stop-color="#2F2A36" stop-opacity=".75"/><stop offset="1" stop-color="#2F2A36" stop-opacity="0"/></radialGradient></defs>` +
      `<ellipse cx="185" cy="152" rx="70" ry="14" fill="url(#gs)"/><circle cx="135" cy="100" r="54" fill="url(#ge)"/>` + LAMPARA(48, 28) +
      ln(115, 80, 76, 72, { c: L, w: 1.2 }) + tx(70, 76, "luz", { s: 15, a: "end" }) + ln(148, 120, 230, 70, { c: L, w: 1.2 }) + tx(234, 68, "sombra propia", { s: 15, a: "start" }) +
      ln(176, 128, 240, 104, { c: L, w: 1.2 }) + tx(244, 104, "luz reflejada", { s: 15, a: "start" }) + ln(215, 156, 248, 140, { c: L, w: 1.2 }) + tx(252, 140, "sombra proyectada", { s: 15, a: "start" }) + ln(112, 112, 64, 128, { c: L, w: 1.2 }) + tx(60, 134, "medio tono", { s: 15, a: "end" }) + `</g>`, 380),
  },
  {
    id: "cubo-luz", etapa: "luz", titulo: "Caja y vaso con una lámpara", minutos: 20, cronometro: true,
    pasos: ["Usá objetos claros y lisos: una caja, un vaso de papel.", "Una sola lámpara de costado.", "En la caja, cada cara tiene un valor. En el vaso, la sombra va de a poco."],
    checks: ["Cada cara de la caja tiene un valor distinto", "El vaso pasa de claro a oscuro de a poco", "La sombra proyectada sale para el lado contrario a la luz"],
    ejemplo: () => sv(LAMPARA(30, 30) + `<path d="M150 150 L230 168 L290 150 L215 138Z" fill="#2F2A36" opacity=".35"/>` + `<path d="M70 70 L120 52 L175 70 L125 90Z" fill="#FFFFFF" stroke="${G}" stroke-width="1.5"/><path d="M70 70 L125 90 L125 160 L70 140Z" fill="#D9D4DC" stroke="${G}" stroke-width="1.5"/><path d="M125 90 L175 70 L175 140 L125 160Z" fill="#6E6573" stroke="${G}" stroke-width="1.5"/>` + tx(98, 182, "3 caras, 3 valores", { s: 15 }) +
      `<defs><linearGradient id="gv" x1="0" x2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".5" stop-color="#C9C2CE"/><stop offset=".85" stop-color="#5E5664"/><stop offset="1" stop-color="#857C8B"/></linearGradient></defs><path d="M215 64 L270 64 L262 146 Q242 152 222 146Z" fill="url(#gv)" stroke="${G}" stroke-width="1.5"/>` + el(242, 64, 27.5, 7, { c: G, w: 1.5, f: "#EFEBF1" }) + tx(244, 182, "de a poco", { s: 15 })),
  },
  {
    id: "valores", etapa: "luz", titulo: "Ver en valores", minutos: 15, herramienta: "valores",
    pasos: ["Subí una foto tuya de algo con buena luz.", "La app la muestra en 3 o 5 valores, como si entrecerraras los ojos.", "Mirá dónde están las masas grandes de luz y de sombra.", "Dibujalo en esos valores, mirando el objeto o la foto."],
    checks: ["Separé las masas grandes antes de los detalles", "Usé solo 3 (o 5) valores", "Las zonas más oscuras están donde corresponde"],
    ejemplo: () => sv(`<rect x="30" y="40" width="110" height="110" rx="10" fill="#EFE7F4" stroke="${G}" stroke-width="1.5"/><circle cx="85" cy="95" r="34" fill="#C9B6D6"/><circle cx="75" cy="85" r="14" fill="#F7EFFA"/>` + pa("M150 95 L176 95 M168 87 L176 95 L168 103", { c: G }) +
      `<rect x="186" y="40" width="110" height="110" rx="10" fill="#D9D4DC"/><path d="M186 120 L296 120 L296 140 Q296 150 286 150 L196 150 Q186 150 186 140Z" fill="#A9A1AE"/><circle cx="241" cy="95" r="34" fill="#6E6573"/><path d="M241 61 A34 34 0 0 0 214 112 Q232 90 262 70 A34 34 0 0 0 241 61Z" fill="#FFFFFF"/>` + tx(85, 175, "tu foto", { s: 15 }) + tx(241, 175, "en 3 valores", { s: 15 })),
  },

  // LÍNEA
  {
    id: "presion", etapa: "linea", titulo: "De fino a grueso", minutos: 5, cronometro: true,
    pasos: ["Hacé líneas que empiezan finas, engordan en el medio y terminan finas.", "Cambiá la presión, no el lápiz.", "Probá rectas, curvas y espirales."],
    tip: "En el lienzo de la app, la tableta y el lápiz del celu marcan la presión.",
    checks: ["Las puntas quedan finas", "El cambio de grosor es suave", "Controlo dónde engorda la línea"],
    ejemplo: () => sv([0, 1, 2].map((i) => `<path d="M30 ${40 + i * 45} Q160 ${22 + i * 45 + (i === 1 ? 16 : 0)} 290 ${40 + i * 45} Q160 ${34 + i * 45 + (i === 1 ? 16 : 0)} 30 ${40 + i * 45}Z" fill="${T}"/>`).join("")),
  },
  {
    id: "linea-luz", etapa: "linea", titulo: "La línea según la luz", minutos: 15, cronometro: true,
    pasos: ["Dibujá un objeto con la luz de un costado.", "Del lado de la luz, línea fina (hasta puede cortarse).", "Del lado de la sombra y donde apoya, línea más gruesa."],
    checks: ["Del lado de la luz la línea es fina", "Del lado de la sombra es más gruesa", "Donde apoya, la línea pesa más"],
    ejemplo: () => sv(LAMPARA(60, 34) + `<path d="M160 40 A56 56 0 1 1 159 40 Z" fill="none" stroke="${T}" stroke-width="1"/><path d="M182 45 A56 56 0 0 1 176 147 A60 60 0 0 0 186 46Z" fill="${T}"/><path d="M128 146 Q160 160 192 146 Q160 164 128 146Z" fill="${T}"/>` + tx(84, 120, "fina", { s: 17 }) + tx(262, 110, "gruesa", { s: 17 })),
  },
  {
    id: "adelante", etapa: "linea", titulo: "Lo de adelante, más fuerte", minutos: 15, cronometro: true,
    pasos: ["Poné dos o tres objetos uno delante del otro.", "Lo que está adelante: línea más gruesa y oscura.", "Lo de atrás: más fina y clara, y se corta donde lo tapa lo de adelante."],
    checks: ["La línea de adelante es la más fuerte", "Las líneas de atrás se cortan bien", "Se entiende qué está adelante"],
    ejemplo: () => sv(pa("M190 40 L270 40 L270 150 L190 150", { w: 1.2, c: "#857C8B" }) + `<path d="M190 40 L190 70" stroke="#857C8B" stroke-width="1.2"/>` + `<circle cx="160" cy="110" r="52" fill="#fff" stroke="${T}" stroke-width="4"/>` + tx(160, 180, "adelante: gruesa", { s: 15 }) + tx(282, 30, "atrás: fina", { s: 15 })),
  },

  // COLOR
  {
    id: "sin-negro", etapa: "color", titulo: "Sombras sin negro", minutos: 20, cronometro: true,
    pasos: ["Pintá un objeto de un color (una fruta) con luz cálida.", "Para la sombra no uses negro: usá el mismo color más oscuro, corrido hacia el complementario de la luz.", "Luz cálida, sombra fría. Luz fría, sombra cálida."],
    checks: ["No usé negro", "La sombra sigue siendo del color del objeto", "La sombra va hacia el complementario de la luz"],
    ejemplo: () => sv(`<defs><radialGradient id="cn" cx=".35" cy=".33" r=".75"><stop offset="0" stop-color="#F08A7A"/><stop offset=".45" stop-color="#C9423A"/><stop offset="1" stop-color="#2A1414"/></radialGradient><radialGradient id="cs" cx=".35" cy=".33" r=".75"><stop offset="0" stop-color="#FFC6A0"/><stop offset=".42" stop-color="#D2453A"/><stop offset=".8" stop-color="#6E2A5E"/><stop offset="1" stop-color="#8A3F6E"/></radialGradient></defs>` +
      `<circle cx="85" cy="85" r="50" fill="url(#cn)"/>` + tx(85, 162, "con negro", { s: 16 }) + tx(85, 180, "se ensucia", { s: 14, c: T }) +
      `<circle cx="235" cy="85" r="50" fill="url(#cs)"/>` + tx(235, 162, "sin negro", { s: 16 }) + tx(235, 180, "sombra violácea", { s: 14, c: T })),
  },
  {
    id: "luz-color", etapa: "color", titulo: "Rueda de la luz", minutos: 10, herramienta: "luz",
    pasos: ["Elegí el color de la luz y el del objeto.", "La app te muestra el complementario de la luz y cómo queda la sombra.", "Probá esas mezclas en papel o en el lienzo."],
    checks: ["Entendí qué color lleva la sombra con esta luz", "Lo probé mezclando yo"],
    ejemplo: () => sv(Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2 - Math.PI / 2, b = ((i + 1) / 12) * Math.PI * 2 - Math.PI / 2; const r1 = 70, r2 = 40, cx = 120, cy = 95; return `<path d="M${cx + r2 * Math.cos(a)} ${cy + r2 * Math.sin(a)} L${cx + r1 * Math.cos(a)} ${cy + r1 * Math.sin(a)} A${r1} ${r1} 0 0 1 ${cx + r1 * Math.cos(b)} ${cy + r1 * Math.sin(b)} L${cx + r2 * Math.cos(b)} ${cy + r2 * Math.sin(b)} A${r2} ${r2} 0 0 0 ${cx + r2 * Math.cos(a)} ${cy + r2 * Math.sin(a)}Z" fill="${hslHex(i * 30, .7, .62)}"/>`; }).join("") +
      pa("M155 50 L85 140", { c: T, w: 2 }) + `<circle cx="155" cy="50" r="7" fill="#fff" stroke="${T}" stroke-width="2"/><circle cx="85" cy="140" r="7" fill="#fff" stroke="${T}" stroke-width="2"/>` + tx(250, 70, "luz naranja", { s: 16 }) + tx(250, 90, "sombra hacia", { s: 16 }) + tx(250, 110, "el azul violáceo", { s: 16 })),
  },
  {
    id: "paleta", etapa: "color", titulo: "Paleta de un color", minutos: 20, herramienta: "paleta",
    pasos: ["Elegí un solo color.", "La app arma sus tonos: más claros, más oscuros y más apagados.", "Pintá un objeto solo con esa paleta."],
    checks: ["Usé solo los tonos de un color", "Hay luz, medio tono y sombra", "Se entiende el volumen sin otros colores"],
    ejemplo: () => sv(["#F3EAF8", "#DCC7EA", "#BE9DD6", "#9A72B5", "#7A5594", "#573B6C", "#3A2748"].map((c, i) => `<rect x="${22 + i * 40}" y="60" width="36" height="60" rx="8" fill="${c}"/>`).join("") + tx(160, 150, "un color, siete tonos")),
  },
  {
    id: "tres-colores", etapa: "color", titulo: "Estudio de tres colores", minutos: 25, cronometro: true,
    pasos: ["Un objeto junto a la ventana.", "Elegí tres colores: el de la luz, el del objeto y el de la sombra.", "Pintalo solo con esos tres y sus mezclas."],
    checks: ["Usé solo tres colores y sus mezclas", "La luz y la sombra tienen temperaturas distintas", "No usé negro"],
    ejemplo: () => sv(`<defs><radialGradient id="c3" cx=".35" cy=".33" r=".8"><stop offset="0" stop-color="#FFE3A6"/><stop offset=".45" stop-color="#7FB069"/><stop offset="1" stop-color="#3D4F8C"/></radialGradient></defs><circle cx="100" cy="92" r="55" fill="url(#c3)"/>` +
      [["#FFE3A6", "luz"], ["#7FB069", "objeto"], ["#3D4F8C", "sombra"]].map(([c, t], i) => `<rect x="190" y="${40 + i * 40}" width="30" height="30" rx="7" fill="${c}"/>` + tx(230, `${61 + i * 40}`, t, { s: 17, a: "start", c: T })).join("")),
  },

  // PRECISIÓN
  {
    id: "tijera", etapa: "mano", titulo: "Cortes con tijera", minutos: 10, herramienta: "cortar",
    pasos: ["Imprimí la plantilla del nivel que te toca.", "Cortá despacio sobre la línea (o dentro del camino gris).", "Marcá en la hoja cómo te fue y sacale una foto.", "Cuando un nivel te sale limpio, pasá al siguiente."],
    tip: "La mano que gira es la del papel.",
    checks: ["Corté sobre la línea", "Bordes lisos, sin escalones", "Giré el papel, no la tijera"],
    ejemplo: () => sv(pa("M20 60 C80 20 120 110 180 60 S270 30 300 70", { c: "#D9D4DC", w: 10 }) + pa("M20 60 C80 20 120 110 180 60 S270 30 300 70", { w: 1.4, d: "5 4" }) + TIJERA(104, 72, 25) + tx(160, 130, "cortá dentro del camino") +
      `<path d="M40 150 L120 150 L120 175 L40 175Z" fill="#F3D9DF" stroke="${T}" stroke-width="1.6"/>` + `<path d="M190 150 L280 150 L280 175 L190 175Z" fill="#DCE8DA" stroke="${T}" stroke-width="1.6"/>` + tx(80, 168, "nivel 1", { s: 15 }) + tx(235, 168, "nivel 4", { s: 15 })),
  },
  {
    id: "cuter", etapa: "mano", titulo: "Cortes con cúter", minutos: 10, herramienta: "cortar",
    pasos: ["Base de corte, regla de metal y hoja nueva.", "Imprimí la plantilla del nivel que te toca.", "Rectas con regla, curvas girando el papel, varias pasadas suaves.", "Marcá cómo te fue y sacale una foto."],
    tip: "Siempre cortá hacia afuera, lejos de la otra mano.",
    checks: ["Usé la regla en las rectas", "Esquinas limpias", "Corté con pasadas suaves"],
    ejemplo: () => sv(`<rect x="30" y="30" width="260" height="130" rx="10" fill="#DCE8DA"/>` + [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ln(50 + i * 30, 30, 50 + i * 30, 160, { c: "#C5D6C2", w: 1 })).join("") + `<rect x="70" y="60" width="180" height="16" rx="2" fill="#E6DDE4" stroke="${G}" stroke-width="1.5"/>` + ln(70, 80, 250, 80, { w: 1.6, d: "5 4" }) + CUTER(180, 87, 0) + pa("M150 120 L230 120", { c: L, w: 2 }) + pa("M222 113 L230 120 L222 127", { c: L, w: 2 }) + tx(190, 148, "hacia afuera, lejos de la otra mano", { s: 15 })),
  },
  {
    id: "juegos-diseno", etapa: "mano", titulo: "Juegos de ojo de diseñadora", minutos: 5, herramienta: "ojo",
    pasos: ["Curvas Bézier: manejá las manijas como en un programa de diseño.", "Espaciado: dejá las letras parejas, a ojo.", "Igualar el color: tono, saturación y luz.", "Un juego por día alcanza."],
    checks: [],
    ejemplo: () => sv(pa("M30 140 C80 30 160 40 190 120", { c: L, w: 10, o: .35 }) + pa("M30 140 C70 50 170 50 190 120", { w: 2.6 }) + ln(30, 140, 70, 50, { c: G, w: 1.4 }) + ln(190, 120, 170, 50, { c: G, w: 1.4 }) + `<circle cx="70" cy="50" r="7" fill="#fff" stroke="${L}" stroke-width="3"/><circle cx="170" cy="50" r="7" fill="#fff" stroke="${L}" stroke-width="3"/>` +
      `<rect x="220" y="40" width="40" height="40" rx="6" fill="#C97B63"/><rect x="264" y="40" width="40" height="40" rx="6" fill="#C98463"/>` + tx(262, 104, "¿iguales?", { s: 16 }) + `<text x="215" y="160" font-family="Georgia, serif" font-size="34" font-weight="700" fill="${T}" letter-spacing="2">AV A</text>`),
  },
];

/* ---------- Plan de JS Linares ----------
   Segundo recorrido, aparte del de arriba: sigue la serie "Aprende a dibujar de una maldita vez" de JS Linares.
   Los ejercicios están contados con nuestras palabras; cada uno lleva a su parte del video. */
export const PLANES = [
  { id: "propio", nombre: "Tu recorrido" },
  { id: "linares", nombre: "Plan de JS Linares", sub: "Aprende a dibujar de una maldita vez", lista: "https://www.youtube.com/playlist?list=PL6aKLFnzsFwo5awWauzWgcy5V53jy1eXg" },
];
ETAPAS.push(
  { id: "jl-espacio", plan: "linares", nombre: "Espacio", sub: "Planos y volúmenes", semanas: "Episodio 1", color: "celeste" },
  { id: "jl-objetos", plan: "linares", nombre: "Objetos", sub: "Analizar, ubicar y la luz", semanas: "Episodio 2", color: "salvia" },
  { id: "jl-rutina", plan: "linares", nombre: "Rutina", sub: "Tres horas por día", semanas: "Episodio 3", color: "durazno" },
  { id: "jl-figura", plan: "linares", nombre: "Figura", sub: "Del boceto al acabado", semanas: "Episodio 4", color: "lila" },
);
const EP = { 1: "ubUoEuWdyuE", 2: "EKRUcVqP7X8", 3: "8Nlc2sCseH8", 4: "5RRK5LFT7PI" };

// ayudas de dibujo para estos ejemplos
const P = (pts) => "M" + pts.map((p) => p.join(" ")).join(" L") + "Z";
const mitad = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const hoja = (q, o = {}) => pa(P(q), { f: o.f || G2, w: 2.2 }) + ln(...mitad(q[0], q[1]), ...mitad(q[3], q[2]), { c: L, w: 1.6, d: "5 4" }) + ln(...mitad(q[0], q[3]), ...mitad(q[1], q[2]), { c: L, w: 1.6, d: "5 4" });
const esfera = (cx, cy, r, ry = .35, rot = 0) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#fff" stroke="${T}" stroke-width="2.2"/>` +
  `<g transform="rotate(${rot} ${cx} ${cy})">${pa(`M${cx - r} ${cy} A${r} ${r * ry} 0 0 0 ${cx + r} ${cy}`, { c: L, w: 1.8 })}${pa(`M${cx} ${cy - r} A${r * ry} ${r} 0 0 1 ${cx} ${cy + r}`, { c: L, w: 1.8 })}</g>`;
const caja = (x, y, w, h, d, o = {}) => { // caja en perspectiva simple
  const a = [x, y], b = [x + w, y], c = [x + w, y + h], e = [x, y + h], f = [x + d, y - d * .6], g = [x + w + d, y - d * .6], k = [x + w + d, y + h - d * .6];
  return pa(P([a, f, g, b]), { f: o.top || "#fff", w: 2.2 }) + pa(P([b, g, k, c]), { f: o.lado || G2, w: 2.2 }) + pa(P([a, b, c, e]), { f: o.frente || "#fff", w: 2.2 });
};
const bloques = (i) => [0, 1, 2].map((k) => `<rect x="${24 + k * 96}" y="64" width="84" height="62" rx="12" fill="${k === i ? L : G2}" opacity="${k === i ? .9 : 1}"/>` +
  tx(66 + k * 96, 92, `${k + 1}ª hora`, { s: 18, c: k === i ? "#fff" : M }) + tx(66 + k * 96, 114, ["analizar", "tiempo", "soltar"][k], { s: 16, c: k === i ? "#fff" : M })).join("");

EJERCICIOS.push(
  // EPISODIO 1 · ESPACIO
  {
    id: "jl-plano", etapa: "jl-espacio", titulo: "Hojas en el espacio", minutos: 10, cronometro: true, video: [EP[1], 376],
    pasos: ["Trazá dos líneas y uní sus puntas: es una hoja flotando.", "Buscá la mitad de cada lado y uní las mitades.", "Hacé muchas, cada una inclinada distinto.", "Si dudás, sostené una hoja real y girala."],
    tip: "No buscás un dibujo lindo: entrenás la cabeza para ver en 3D.",
    checks: ["Marqué las mitades en todas", "Probé inclinaciones distintas", "Se lee qué lado está más lejos"],
    ejemplo: () => sv(hoja([[30, 70], [120, 50], [130, 120], [40, 150]]) + hoja([[160, 40], [290, 30], [250, 80], [150, 95]]) + hoja([[170, 120], [230, 110], [300, 170], [190, 178]]) + tx(80, 182, "una hoja que fuga", { s: 15 })),
  },
  {
    id: "jl-oculto", etapa: "jl-espacio", titulo: "Las dos caras", minutos: 10, cronometro: true, video: [EP[1], 866],
    pasos: ["Hacé una hoja que se curva y muestra su cara de abajo.", "Borrá las líneas que la hoja tapa.", "Marcá las mitades también en la parte curva.", "Si cuesta, pintá una hoja real de un lado, doblala y mirala."],
    checks: ["Se ven las dos caras", "Borré lo que queda tapado", "Las mitades siguen la curva"],
    ejemplo: () => sv(pa("M60 160 L150 130 L150 70 C150 40 180 30 210 40 L120 70 C95 78 70 90 60 110 Z", { f: G2, w: 2.2 }) + pa("M120 70 L210 40 C240 30 260 50 250 80 L160 110 C175 85 160 68 120 70 Z", { f: "#D9C8E8", w: 2.2 }) +
      pa("M105 145 L105 90 C110 70 130 60 165 55", { c: L, w: 1.6, d: "5 4" }) + pa("M165 55 C200 45 215 65 205 95", { c: L, w: 1.6, d: "5 4" }) + tx(85, 182, "cara A", { s: 16 }) + tx(255, 120, "cara B", { s: 16 })),
  },
  {
    id: "jl-espacios", etapa: "jl-espacio", titulo: "Dos hojas, un volumen", minutos: 15, cronometro: true, video: [EP[1], 1250],
    pasos: ["Dibujá dos hojas en el espacio, una arriba y otra abajo.", "Uní cada esquina con la de enfrente: queda un volumen cerrado.", "Borrá lo que no se ve y marcá las mitades de las caras nuevas.", "Uní las mismas hojas de otra forma: sale otro volumen."],
    tip: "Cuando las rectas salgan seguras, probá con lados curvos.",
    checks: ["El volumen se lee cerrado", "Probé dos formas de unirlas", "Marqué mitades en las caras nuevas"],
    ejemplo: () => { const a = [[60, 45], [150, 30], [175, 70], [80, 85]], b = [[45, 140], [135, 120], [165, 165], [70, 178]];
      return sv(hoja(a, { f: "#fff" }) + pa(P(b), { f: "none", w: 1.6, d: "5 4", c: G }) + ln(...a[0], ...b[0], { w: 2.2 }) + ln(...a[1], ...b[1], { w: 1.6, d: "5 4", c: G }) + ln(...a[2], ...b[2], { w: 2.2 }) + ln(...a[3], ...b[3], { w: 2.2 }) +
        pa(P([a[3], a[2], b[2], b[3]]), { f: G2, w: 2.2 }) + pa(P([a[0], a[3], b[3], b[0]]), { f: "#EFE7F4", w: 2.2 }) + ln(...b[0], ...b[3], { w: 2.2 }) + ln(...b[3], ...b[2], { w: 2.2 }) +
        tx(250, 80, "uní las esquinas", { s: 16 }) + pa("M210 90 Q190 110 175 115", { c: L, w: 1.8 }) + tx(250, 160, "atrás, punteado", { s: 15, c: G })); },
  },
  {
    id: "jl-guias", etapa: "jl-espacio", titulo: "Líneas guía", minutos: 10, cronometro: true, video: [EP[1], 1998],
    pasos: ["Tomá un volumen de antes.", "Trazá líneas paralelas a los bordes, recorriendo cada cara.", "Que sigan la curva cuando la cara se curva.", "Pocas alcanzan: pará cuando se entiende la forma."],
    checks: ["Las guías siguen cada cara", "Se entiende dónde se curva", "No llené de más"],
    ejemplo: () => sv(pa("M50 150 L50 80 C50 50 90 40 150 50 C210 60 250 50 270 40 L270 110 C250 120 210 130 150 120 C90 110 50 120 50 150 Z", { f: "#fff", w: 2.4 }) +
      [0.25, 0.5, 0.75].map((t) => pa(`M50 ${150 - 70 * t} C50 ${150 - 70 * t - 30 * t} 90 ${120 - 70 * t} 150 ${120 - 70 * t} C210 ${130 - 70 * t} 250 ${120 - 70 * t} 270 ${110 - 70 * t}`, { c: L, w: 1.6 })).join("") +
      [90, 150, 210].map((x, i) => pa(`M${x} ${[115, 120, 127][i]} L${x} ${[48, 50, 57][i]}`, { c: L, w: 1.6 })).join("") + tx(160, 178, "pocas, siguiendo cada cara", { s: 16 })),
  },
  {
    id: "jl-esferas", etapa: "jl-espacio", titulo: "Círculos que se vuelven esferas", minutos: 10, cronometro: true, video: [EP[1], 2262],
    pasos: ["Llená la hoja de círculos de varios tamaños, algunos encimados.", "Decidí cuál va adelante y borrá lo que tapa.", "Con dos guías curvas, una de lado a lado y otra de arriba abajo, volvelos esferas.", "Girá las guías en cada una."],
    checks: ["Se entiende cuál está adelante", "Las guías se ven curvas", "Cada esfera mira a otro lado"],
    ejemplo: () => sv(esfera(80, 95, 52, .35, -15) + esfera(150, 120, 38, .45, 20) + esfera(245, 80, 45, .3, 35) + esfera(255, 155, 22, .5, -30)),
  },
  {
    id: "jl-cortes", etapa: "jl-espacio", titulo: "Cortar esferas", minutos: 10, cronometro: true, video: [EP[1], 2613],
    pasos: ["Partí de una esfera con sus guías.", "Imaginá un corte recto y marcá dónde entra y dónde sale.", "Dibujá la cara plana que deja el corte.", "Hacé varios cortes, en direcciones distintas."],
    checks: ["La cara cortada se ve plana", "El corte sigue las guías", "Probé varias direcciones"],
    ejemplo: () => sv(pa("M70 60 A62 62 0 1 0 172 70", { f: "#fff", w: 2.2 }) + pa("M70 60 L172 70 Z", { w: 2.2 }) + el(121, 65, 52, 16, { f: G2, r: 6 }) +
      pa("M50 110 A62 20 0 0 0 175 110", { c: L, w: 1.6 }) + esfera(250, 125, 40, .35, 10) + pa("M222 97 Q250 85 284 100", { c: M, w: 2.4, d: "6 4" }) + tx(250, 182, "el corte", { s: 16 })),
  },
  {
    id: "jl-unir", etapa: "jl-espacio", titulo: "Unir dos esferas", minutos: 10, cronometro: true, video: [EP[1], 3098],
    pasos: ["Dibujá dos esferas cerca, con sus guías.", "Uní sus bordes de afuera con curvas.", "Borrá lo de adentro: queda un volumen nuevo.", "Pasale guías nuevas."],
    checks: ["Uní los bordes de afuera", "Borré lo de adentro", "Las guías recorren la forma nueva"],
    ejemplo: () => sv(`<circle cx="100" cy="95" r="50" fill="none" stroke="${G}" stroke-width="1.6" stroke-dasharray="5 4"/><circle cx="220" cy="100" r="40" fill="none" stroke="${G}" stroke-width="1.6" stroke-dasharray="5 4"/>` +
      pa("M100 45 C150 50 180 62 220 60 A40 40 0 0 1 220 140 C180 138 150 150 100 145 A50 50 0 0 1 100 45 Z", { f: "#EFE7F4", w: 2.4 }) + pa("M52 100 C110 125 180 120 258 108", { c: L, w: 1.8 }) + pa("M160 57 C150 90 150 120 160 146", { c: L, w: 1.8 })),
  },
  {
    id: "jl-esfera-caja", etapa: "jl-espacio", titulo: "Esfera y caja juntas", minutos: 10, cronometro: true, video: [EP[1], 3430],
    pasos: ["Dibujá una esfera y una caja.", "Unilas por sus bordes de afuera.", "Las guías van curvas cerca de la esfera y rectas cerca de la caja.", "Probá con las dos más cerca y más lejos."],
    checks: ["Las guías pasan de curvas a rectas", "La forma se lee como una sola", "Probé distintas distancias"],
    ejemplo: () => sv(pa("M70 50 A50 50 0 0 0 70 150 L230 150 L270 125 L270 45 L230 70 Z", { f: "#fff", w: 2.4 }) + pa("M230 70 L230 150", { w: 2.2 }) + pa("M70 50 L230 70 L270 45 L110 30 Z", { f: G2, w: 2.2 }) +
      [80, 110].map((y) => pa(`M22 ${y + 5} C60 ${y + 25} 140 ${y + 18} 230 ${y + 20}`, { c: L, w: 1.6 })).join("") + tx(70, 182, "curva", { s: 16 }) + tx(230, 182, "recta", { s: 16 })),
  },
  {
    id: "jl-choque", etapa: "jl-espacio", titulo: "Choque de formas", minutos: 10, cronometro: true, video: [EP[1], 3674],
    pasos: ["Dibujá una esfera y una caja.", "Imaginá que la esfera choca la caja: deja un hueco redondo.", "Después al revés: la caja le saca un pedazo recto a la esfera.", "Usá guías para que el hueco se vea hundido."],
    checks: ["El hueco se ve hundido", "Probé los dos choques", "Usé guías en el hueco"],
    ejemplo: () => sv(caja(40, 75, 120, 80, 40) + el(100, 115, 34, 24, { f: G2 }) + pa("M68 108 A34 24 0 0 1 132 108", { c: T, w: 2.4 }) + pa("M78 125 C90 133 112 133 124 125", { c: L, w: 1.6 }) +
      pa("M230 60 A50 50 0 1 1 210 140 L210 75 Z", { f: "#fff", w: 2.2 }) + pa("M210 75 L240 64 L240 128 L210 140 Z", { f: G2, w: 2.2 }) + tx(100, 182, "hueco redondo", { s: 15 }) + tx(250, 182, "corte recto", { s: 15 })),
  },
  {
    id: "jl-hacedor", etapa: "jl-espacio", titulo: "Armá tus espacios", minutos: 20, cronometro: true, video: [EP[1], 4082],
    pasos: ["Empezá con una hoja curva.", "Sumale volúmenes como bloques: esferas, cajas, cortes y huecos.", "Pasá por todos los ejercicios de esta etapa.", "Si te sugiere algo (una casa, un bicho), seguilo."],
    tip: "Acá jugás con todo lo que entrenaste.",
    checks: ["Usé varios ejercicios de la etapa", "Todo se lee en 3D", "Me divertí probando"],
    ejemplo: () => sv(pa(P([[25, 150], [215, 172], [300, 118], [110, 100]]), { f: G2, w: 2.2 }) + caja(140, 105, 64, 40, 24) + esfera(236, 62, 28, .4, 20) + esfera(80, 128, 20, .4, -20) + pa("M228 89 L210 100", { w: 2 })),
  },

  // EPISODIO 2 · OBJETOS
  {
    id: "jl-analizar", etapa: "jl-objetos", titulo: "Analizar un objeto", minutos: 20, cronometro: true, video: [EP[2], 173],
    pasos: ["Juntá tres objetos: uno fácil (caja, botella), uno medio (taza) y uno difícil (anteojos).", "Tené el fácil en la mano y giralo: buscá sus planos y su eje.", "Dibujá su estructura: eje, elipses y mitades, no solo el borde.", "Cuando salga bien, pasá al medio y después al difícil."],
    tip: "Haberlo visto mil veces no es lo mismo que entenderlo.",
    checks: ["Marqué el eje y las mitades", "Dibujé los planos, no solo el borde", "Lo giré antes de dibujar"],
    ejemplo: () => sv(ln(110, 14, 110, 180, { c: L, w: 1.6, d: "5 4" }) + pa("M95 20 L95 60 C95 80 70 85 70 105 L70 168 A40 10 0 0 0 150 168 L150 105 C150 85 125 80 125 60 L125 20", { f: "#fff", w: 2.2 }) +
      el(110, 20, 15, 4) + el(110, 60, 15, 4, { d: "4 3", c: L }) + el(110, 105, 40, 10, { d: "4 3", c: L }) + el(110, 168, 40, 10, { c: L, w: 1.6 }) +
      tx(235, 60, "eje", { s: 17 }) + pa("M215 58 L120 58", { c: G, w: 1.2 }) + tx(235, 110, "elipses", { s: 17 }) + pa("M205 108 L155 106", { c: G, w: 1.2 }) + tx(235, 160, "planos", { s: 17 })),
  },
  {
    id: "jl-situar", etapa: "jl-objetos", titulo: "Ubicar sobre un plano", minutos: 20, cronometro: true, video: [EP[2], 1675],
    pasos: ["Poné una hoja grande en la mesa, dividida en 4 con números.", "Ubicá los tres objetos sobre la hoja.", "Dibujá primero la hoja en perspectiva, con sus 4 partes.", "Marcá dónde apoya cada objeto y desde ahí levantalo."],
    tip: "Todo apoya en algo: dibujá ese piso primero.",
    checks: ["Empecé por la hoja", "Marqué dónde apoya cada uno", "Los objetos no flotan"],
    ejemplo: () => { const q = [[40, 150], [280, 150], [230, 80], [90, 80]];
      return sv(pa(P(q), { f: G2, w: 2.2 }) + ln(...mitad(q[0], q[1]), ...mitad(q[3], q[2]), { c: L, w: 1.6 }) + ln(...mitad(q[0], q[3]), ...mitad(q[1], q[2]), { c: L, w: 1.6 }) +
        [[95, 132, "1"], [210, 132, "2"], [125, 96, "3"], [195, 96, "4"]].map(([x, y, n]) => tx(x, y, n, { s: 15, c: G })).join("") +
        el(110, 122, 18, 6, { c: M, w: 1.8, d: "4 3" }) + pa("M92 122 L92 70 L128 70 L128 122", { f: "#fff", w: 2.2 }) + el(110, 70, 18, 6, { f: "#fff" }) +
        pa("M185 96 L215 90 L240 98 L210 105 Z", { c: M, w: 1.8, d: "4 3" }) + caja(185, 70, 30, 30, 20) + tx(160, 182, "primero el piso, después levantás", { s: 15 })); },
  },
  {
    id: "jl-rotar", etapa: "jl-objetos", titulo: "Girar el bodegón", minutos: 20, cronometro: true, video: [EP[2], 2531],
    pasos: ["Girá la hoja sin mover los objetos de su parte.", "Dibujá la hoja girada, con sus 4 partes.", "Usá los números para ubicar cada huella.", "Levantá los objetos otra vez. Lo que no ves, intuilo y borralo después."],
    checks: ["Cada objeto quedó en su parte", "Dibujé la hoja girada primero", "Intuí lo que no se ve"],
    ejemplo: () => { const a = [[20, 150], [140, 150], [115, 100], [45, 100]], b = [[200, 140], [270, 160], [300, 105], [235, 90]];
      const parte = (q) => pa(P(q), { f: G2, w: 2 }) + ln(...mitad(q[0], q[1]), ...mitad(q[3], q[2]), { c: L, w: 1.4 }) + ln(...mitad(q[0], q[3]), ...mitad(q[1], q[2]), { c: L, w: 1.4 });
      return sv(parte(a) + tx(52, 140, "1", { s: 14, c: G }) + tx(110, 140, "2", { s: 14, c: G }) + parte(b) + tx(225, 145, "1", { s: 14, c: G }) + tx(270, 140, "2", { s: 14, c: G }) +
        pa("M150 80 C175 55 205 55 225 75", { c: L, w: 2 }) + pa("M216 66 L225 75 L213 79", { c: L, w: 2 }) + tx(160, 182, "mismo bodegón, hoja girada", { s: 15 })); },
  },
  {
    id: "jl-sombras", etapa: "jl-objetos", titulo: "La sombra también es un plano", minutos: 20, cronometro: true, video: [EP[2], 3150],
    pasos: ["Prendé una sola luz fuerte y acercala (la linterna del celu sirve).", "Mirá la sombra que tira cada objeto en la hoja.", "Dibujá la sombra como una forma plana más, sobre el piso.", "Después oscurecé las caras que no ven la luz."],
    checks: ["Usé una sola luz", "La sombra apoya en el piso", "Las caras sin luz están más oscuras"],
    ejemplo: () => sv(pa("M30 160 L290 160 L250 110 L70 110 Z", { f: G2, w: 1.6, c: G }) + pa("M150 140 L270 150 L290 128 L180 118 Z", { f: "#9C93A3", w: 0 }) + caja(110, 90, 70, 50, 30, { lado: "#7D748A" }) + LAMPARA(55, 40) + pa("M70 55 L120 80", { c: "#E9B872", w: 1.6, d: "4 4" }) + tx(200, 184, "la sombra, una forma más", { s: 15 })),
  },
  {
    id: "jl-memoria", etapa: "jl-objetos", titulo: "Mirar, tapar y dibujar", minutos: 15, herramienta: "memoria", video: [EP[2], 3601],
    pasos: ["Mirá el bodegón un rato largo, buscando sus planos.", "Tapalo con un trapo, o usá Mirar y ocultar con una foto tuya.", "Dibujalo de memoria.", "Destapalo y compará: ¿qué te olvidaste?"],
    tip: "La referencia sirve para entender. Después, soltala.",
    checks: ["Lo miré buscando planos", "Lo dibujé sin espiar", "Anoté qué me olvidé"],
    ejemplo: () => sv(caja(30, 90, 50, 40, 22) + pa("M100 70 L100 130 A16 5 0 0 0 132 130 L132 70", { f: "#fff", w: 2.2 }) + el(116, 70, 16, 5, { f: "#fff" }) + OJO(85, 35) +
      pa("M160 140 C170 70 230 60 250 80 C270 100 280 120 290 140 Z", { f: "#D9C8E8", w: 2 }) + tx(225, 120, "tapado", { s: 16 }) + tx(85, 175, "mirás", { s: 16 }) + tx(225, 175, "y dibujás", { s: 16 })),
  },

  // EPISODIO 3 · RUTINA
  {
    id: "jl-hora1", etapa: "jl-rutina", titulo: "Hora 1: analizar", minutos: 60, cronometro: true, video: [EP[3], 449],
    pasos: ["Elegí un objeto. Si no tenés ganas, aunque sea un ladrillo.", "Hacé el análisis de la etapa Objetos: eje, planos y mitades.", "Cada día, un objeto un poco más difícil.", "Se puede hacer en cualquier lado, hasta en el colectivo."],
    tip: "La rutina te saca de depender de las ganas.",
    checks: ["Le dediqué la hora", "Busqué los planos", "Elegí algo un poco más difícil que ayer"],
    ejemplo: () => sv(bloques(0) + tx(160, 160, "tres bloques de una hora, mejor separados", { s: 15 })),
  },
  {
    id: "jl-hora2", etapa: "jl-rutina", titulo: "Hora 2: tiempo que baja", minutos: 60, cronometro: { serie: [1200, 600, 300, 180] }, video: [EP[3], 566],
    pasos: ["Elegí un objeto real o una foto tuya.", "Dibujalo en 20 minutos, lo mejor que puedas.", "Otra vez en 10, en 5 y en 3.", "Con los 20 que sobran: de memoria, o desde otro ángulo que imagines."],
    tip: "Con menos tiempo vas a lo esencial.",
    checks: ["Hice las cuatro vueltas", "Cada vez fui más a lo esencial", "Hice la vuelta de memoria o de otro ángulo"],
    ejemplo: () => sv([[20, 1], [110, .7], [180, .5], [235, .35]].map(([x, s], i) => `<g transform="translate(${x} ${40 + (1 - s) * 60}) scale(${s})">${tazaLimpia(-40, -40)}</g>` + tx(x + 40 * s, 175, ["20", "10", "5", "3"][i] + " min", { s: 16 })).join("")),
  },
  {
    id: "jl-hora3", etapa: "jl-rutina", titulo: "Hora 3: dibujar y soltar", minutos: 60, cronometro: true, soltar: true, video: [EP[3], 744],
    pasos: ["Dibujá lo que tengas ganas, durante una hora.", "Al terminar, tiralo o borralo, salga como salga.", "Si querés seguir, empezá otro dibujo."],
    tip: "Lo valioso es poder hacerlo de nuevo, no ese dibujo.",
    checks: ["Le dediqué una hora", "Lo solté sin guardarlo"],
    ejemplo: () => sv(`<rect x="60" y="30" width="90" height="120" rx="4" fill="#fff" stroke="${T}" stroke-width="2"/>` + pa("M80 110 C90 60 120 60 130 100", { c: M, w: 2 }) + pa("M150 30 L140 60 L152 90 L141 120 L150 150", { c: T, w: 2 }) +
      `<g transform="rotate(14 230 85)"><rect x="190" y="25" width="80" height="115" rx="4" fill="#fff" stroke="${T}" stroke-width="2"/></g>` + tx(160, 184, "una hora, y lo soltás", { s: 16 })),
  },

  // EPISODIO 4 · FIGURA
  {
    id: "jl-estructura", etapa: "jl-figura", titulo: "Estructura con volúmenes", minutos: 30, cronometro: true, video: [EP[4], 170],
    pasos: ["Pensá una pose, o mirate en el espejo.", "Cabeza: esfera más el mentón. Torso y cadera: cajas flexibles.", "Brazo: un cilindro. Antebrazo: un cono que se afina hacia la mano.", "Muslo: un cilindro con el corte de arriba en diagonal, hacia la cadera."],
    tip: "Al principio marcá bien los volúmenes. Con práctica, alcanza un garabato.",
    checks: ["Cada parte es un volumen", "Se ve hacia dónde apunta cada parte", "No quedó plana"],
    ejemplo: () => sv(esfera(160, 28, 16, .4, 0) + pa("M150 40 L160 50 L170 40", { w: 2 }) + pa("M132 56 L188 56 L182 100 L138 100 Z", { f: G2, w: 2.2 }) + pa("M140 104 L180 104 L186 126 L134 126 Z", { f: "#EFE7F4", w: 2.2 }) +
      pa("M132 60 L112 98", { w: 12, c: "#D9C8E8" }) + pa("M112 100 L104 136", { w: 9, c: "#D9C8E8" }) + pa("M188 60 L208 98", { w: 12, c: "#D9C8E8" }) + pa("M208 100 L216 136", { w: 9, c: "#D9C8E8" }) +
      pa("M146 126 L140 178", { w: 14, c: "#D9C8E8" }) + pa("M174 126 L180 178", { w: 14, c: "#D9C8E8" }) + tx(255, 70, "cilindros", { s: 16 }) + tx(65, 120, "cono", { s: 16 })),
  },
  {
    id: "jl-proporcion", etapa: "jl-figura", titulo: "Cambiar la proporción", minutos: 15, cronometro: true, video: [EP[4], 1185],
    pasos: ["Dibujá la misma estructura dos veces.", "En una, la cabeza más chica: la figura parece más grande.", "En la otra, la cabeza más grande: parece más chica.", "Probá también alargar el torso."],
    checks: ["Cambié solo la cabeza", "Se nota la diferencia de tamaño", "Probé alargar el torso"],
    ejemplo: () => { const fig = (x, r, s) => `<circle cx="${x}" cy="${30 + r}" r="${r}" fill="#fff" stroke="${T}" stroke-width="2.2"/>` + pa(`M${x - 22 * s} ${32 + 2 * r} L${x + 22 * s} ${32 + 2 * r} L${x + 16 * s} 120 L${x - 16 * s} 120 Z`, { f: G2, w: 2 }) + pa(`M${x - 10} 120 L${x - 12} 172 M${x + 10} 120 L${x + 12} 172`, { w: 9, c: "#D9C8E8" });
      return sv(fig(90, 11, 1.2) + fig(230, 24, .9) + tx(90, 176, "cabeza chica", { s: 15 }) + tx(90, 189, "se ve más grande", { s: 13, c: G }) + tx(230, 176, "cabeza grande", { s: 15 }) + tx(230, 189, "se ve más chica", { s: 13, c: G })); },
  },
  {
    id: "jl-musculos", etapa: "jl-figura", titulo: "Músculos y ropa", minutos: 30, cronometro: true, video: [EP[4], 1486],
    pasos: ["Sobre la estructura, sumá volúmenes blandos: los músculos.", "Dales guías y dirección, como a todo volumen.", "La ropa: planos que caen desde donde se apoyan.", "Mirá ropa real colgada para ver cómo cae."],
    checks: ["Los músculos siguen la estructura", "Les di dirección", "La ropa cae desde un apoyo"],
    ejemplo: () => sv(pa("M40 60 L140 70 L140 100 L40 110 Z", { f: "#fff", c: G, w: 1.6, d: "5 4" }) + pa("M40 58 C70 40 110 50 140 68 C150 80 150 92 140 102 C110 115 70 122 40 112", { f: "#EFE7F4", w: 2.4 }) + pa("M70 52 C80 75 80 95 72 116", { c: L, w: 1.6 }) +
      pa("M190 40 L290 40", { w: 3 }) + pa("M200 40 C205 90 195 130 210 170 L280 170 C290 130 280 90 280 40", { f: G2, w: 2.2 }) + pa("M230 40 C232 100 225 140 235 170 M255 40 C255 90 262 130 258 170", { c: L, w: 1.6 }) + tx(90, 160, "músculo blando", { s: 15 }) + tx(240, 186, "tela que cae", { s: 15 })),
  },
  {
    id: "jl-negros", etapa: "jl-figura", titulo: "Los negros máximos", minutos: 20, cronometro: true, video: [EP[4], 2010],
    pasos: ["Decidí de dónde viene la luz.", "En una capa nueva, marcá solo lo más oscuro: pliegues, nudos y debajo de las cosas.", "Quedate corta: mejor poco que de más.", "Esos negros son el tope: nada va a ser más oscuro."],
    checks: ["Decidí la luz antes", "Marqué solo lo más oscuro", "Me quedé corta, no de más"],
    ejemplo: () => sv(LAMPARA(40, 30) + `<circle cx="150" cy="100" r="55" fill="#fff" stroke="${T}" stroke-width="2.2"/>` + pa("M111 139 A55 55 0 0 0 205 100 C195 132 160 150 111 139 Z", { f: T, w: 0 }) + pa("M110 168 C150 176 210 172 250 160 C210 165 170 162 140 158 Z", { f: T, w: 0 }) + caja(225, 85, 50, 45, 18) + pa("M225 130 L275 130 L275 126 L229 126 Z", { f: T, w: 0 }) + tx(230, 186, "solo lo más oscuro", { s: 15 })),
  },
  {
    id: "jl-trama", etapa: "jl-figura", titulo: "Valores medios con trama", minutos: 20, cronometro: true, video: [EP[4], 2795],
    pasos: ["Con un lápiz medio, sumá sombra con líneas paralelas.", "Sin cruzar las líneas, para que se lea limpio.", "Más carga del lado contrario a la luz.", "En una cara, dale más peso a ojos y cejas."],
    checks: ["Las líneas van paralelas", "No las crucé", "Hay más carga lejos de la luz"],
    ejemplo: () => sv(LAMPARA(40, 30) + `<defs><clipPath id="ctr"><circle cx="170" cy="100" r="62"/></clipPath></defs><circle cx="170" cy="100" r="62" fill="#fff" stroke="${T}" stroke-width="2.2"/>` +
      `<g clip-path="url(#ctr)">${Array.from({ length: 12 }, (_, i) => ln(150 + i * 9, 170, 200 + i * 9, 40, { w: 1.5, c: i > 5 ? T : G })).join("")}</g>` + tx(240, 186, "paralelas, sin cruzar", { s: 14 })),
  },
  {
    id: "jl-linea", etapa: "jl-figura", titulo: "La línea final", minutos: 15, cronometro: true, video: [EP[4], 3105],
    pasos: ["Repasá el dibujo con una línea con carácter.", "Más gruesa donde hay peso o sombra.", "Si se juntan tres líneas en un punto, corré una un poco.", "Así se lee qué va adelante y qué atrás."],
    checks: ["La línea cambia de grosor", "No se juntan tres líneas en un punto", "Se lee qué va adelante"],
    ejemplo: () => sv(ln(30, 60, 110, 120) + ln(110, 120, 150, 50) + ln(110, 120, 90, 170) + `<circle cx="110" cy="120" r="9" fill="none" stroke="#C97B63" stroke-width="2"/>` + tx(95, 186, "se confunde", { s: 15 }) +
      ln(180, 60, 260, 120, { w: 3.5 }) + ln(268, 112, 300, 50, { w: 2 }) + ln(255, 128, 240, 172, { w: 2 }) + tx(250, 186, "se lee", { s: 15 })),
  },
);

/* Los otros tres videos de la lista: personajes, cuerpo y ropa. */
ETAPAS.push(
  { id: "jl-personajes", plan: "linares", nombre: "Personajes", sub: "Rostros con manchas", semanas: "Video 5", color: "rosa" },
  { id: "jl-cuerpo", plan: "linares", nombre: "Cuerpo", sub: "Un modelo simple", semanas: "Video 6", color: "celeste" },
  { id: "jl-ropa", plan: "linares", nombre: "Ropa", sub: "Tensión, gravedad y material", semanas: "Video 7", color: "salvia" },
);
EP[5] = "n4E35sQ1whQ"; EP[6] = "5ynHOtFWsKU"; EP[7] = "T9Z1YeObF90";
const MANCHA = (cx, cy, s = 1, f = "#D9C8E8") => pa(`M${cx - 30 * s} ${cy + 5 * s} C${cx - 34 * s} ${cy - 30 * s} ${cx + 28 * s} ${cy - 38 * s} ${cx + 32 * s} ${cy - 2 * s} C${cx + 36 * s} ${cy + 30 * s} ${cx + 10 * s} ${cy + 42 * s} ${cx - 6 * s} ${cy + 40 * s} C${cx - 22 * s} ${cy + 38 * s} ${cx - 28 * s} ${cy + 24 * s} ${cx - 30 * s} ${cy + 5 * s} Z`, { f, w: 0 });
const TELA = (d, o = {}) => pa(d, { f: o.f || G2, w: 2.2 });
const pin = (x, y) => `<circle cx="${x}" cy="${y}" r="4.5" fill="${M}"/>`;

EJERCICIOS.push(
  // VIDEO 5 · PERSONAJES
  {
    id: "jl-manchas", etapa: "jl-personajes", titulo: "La cabeza con una mancha", minutos: 10, cronometro: true, video: [EP[5], 52],
    pasos: ["Hacé la forma de la cabeza con una sola mancha, sin pensar mucho.", "Con dos guías, dale volumen.", "Hacé varias, bien distintas entre sí.", "No busques detalles: solo la forma grande."],
    tip: "Rápido y suelto. Los errores acá no importan.",
    checks: ["Fueron manchas simples", "Cada una tiene volumen", "Hice varias distintas"],
    ejemplo: () => sv(MANCHA(70, 95, 1.1) + MANCHA(165, 90, .9) + MANCHA(255, 98, 1.2) + pa("M42 100 C60 116 90 116 104 96", { c: L, w: 1.8 }) + pa("M72 58 C62 80 64 112 74 136", { c: L, w: 1.8 }) + tx(160, 180, "manchas simples, después guías", { s: 15 })),
  },
  {
    id: "jl-modulos", etapa: "jl-personajes", titulo: "Armar la cara por partes", minutos: 15, cronometro: true, video: [EP[5], 113],
    pasos: ["Sobre la mancha, marcá los huecos: cuencas de los ojos y boca, en un tono medio.", "Rellenalos con un tono muy claro: ojos y dientes, como un bloque.", "Sumá nariz y orejas con un tono más fuerte.", "Al final el look: pelo como volúmenes grandes, cejas, gorros."],
    tip: "En el lienzo, cambiá de color en cada parte para ver los módulos.",
    checks: ["Hice los huecos primero", "Ojos y dientes como bloque", "El pelo es un volumen, no hilos"],
    ejemplo: () => sv(MANCHA(160, 100, 1.9) + el(140, 88, 14, 9, { f: "#B9A3CF", w: 0 }) + el(185, 88, 14, 9, { f: "#B9A3CF", w: 0 }) + el(162, 135, 18, 7, { f: "#B9A3CF", w: 0 }) +
      el(140, 89, 8, 5, { f: "#fff", w: 0 }) + el(185, 89, 8, 5, { f: "#fff", w: 0 }) + el(162, 134, 12, 3, { f: "#fff", w: 0 }) + el(163, 110, 7, 11, { f: M, w: 0 }) + el(104, 102, 7, 13, { f: M, w: 0 }) +
      pa("M100 70 C110 25 200 15 224 60 C200 45 160 42 130 58 Z", { f: "#6B4D84", w: 0 }) + tx(62, 175, "huecos", { s: 15 }) + tx(258, 175, "pelo en bloque", { s: 15 })),
  },
  {
    id: "jl-de-mancha", etapa: "jl-personajes", titulo: "De la mancha al dibujo", minutos: 20, cronometro: true, video: [EP[5], 623],
    pasos: ["Usá tus manchas como base y pasá la línea por encima, suave.", "Poné solo las líneas que entendés. Si dudás, no la pongas.", "Si no queda, dejala clarita y hacé otra pasada encima.", "Con la goma podés tallar formas hacia adentro: le da movimiento."],
    tip: "Mejor quedarse corta que poner de más.",
    checks: ["Cada línea tiene un porqué", "Hice más de una pasada", "Probé tallar con la goma"],
    ejemplo: () => sv(MANCHA(90, 100, 1.5, "#EFE7F4") + MANCHA(230, 100, 1.5, "#EFE7F4") + pa("M190 105 C186 60 230 45 266 70 C280 95 270 140 238 158 C210 160 192 140 190 105", { w: 2.4 }) + pa("M212 98 C218 94 224 94 228 98 M244 96 C250 92 256 92 260 96 M226 130 C236 136 248 134 254 126", { w: 2 }) +
      pa("M150 95 L172 95", { c: L, w: 2 }) + pa("M165 88 L172 95 L165 102", { c: L, w: 2 }) + tx(90, 180, "manchas", { s: 16 }) + tx(230, 180, "línea encima", { s: 16 })),
  },
  {
    id: "jl-variantes", etapa: "jl-personajes", titulo: "Variantes de un personaje", minutos: 15, cronometro: true, video: [EP[5], 590],
    pasos: ["Tomá un personaje que ya armaste.", "Cambiá un solo módulo: el pelo, la nariz o las orejas.", "Probalo de chico, de grande y de viejo.", "Mirá cuánto cambia con poco."],
    checks: ["Cambié un módulo por vez", "Se nota que es el mismo personaje", "Hice al menos tres versiones"],
    ejemplo: () => sv([60, 160, 260].map((x, i) => MANCHA(x, 100, [1, 1.1, 1.05][i]) + el(x + 4, 104, 6, [8, 12, 16][i], { f: M, w: 0 }) + [pa(`M${x - 30} 80 C${x - 20} 50 ${x + 25} 50 ${x + 32} 78`, { f: M, w: 0 }), pa(`M${x - 34} 82 C${x - 30} 40 ${x + 30} 40 ${x + 34} 82 L${x + 30} 120 L${x + 24} 84 Z`, { f: M, w: 0 }), pa(`M${x - 28} 76 C${x - 26} 60 ${x - 10} 58 ${x - 4} 66`, { c: G, w: 4 })][i]).join("") + tx(160, 180, "mismo personaje, otro módulo", { s: 15 })),
  },

  // VIDEO 6 · CUERPO
  {
    id: "jl-cabeza", etapa: "jl-cuerpo", titulo: "Cabeza y máscara", minutos: 10, cronometro: true, video: [EP[6], 409],
    pasos: ["Hacé tres esferas: una chata, una redonda y una larga.", "Marcá una L adelante: la mitad de la cara.", "Pegale una máscara adelante, como de carnaval, y unila al cráneo.", "Hundí un poco donde van los ojos."],
    checks: ["Probé cráneos distintos", "La máscara sigue la mitad", "Marqué el hueco de los ojos"],
    ejemplo: () => sv([70, 165, 260].map((x, i) => { const rx = [40, 34, 30][i], ry = [32, 36, 42][i];
      return el(x, 90, rx, ry, { f: "#fff", w: 2.2 }) + pa(`M${x - rx * .55} ${90 - ry * .05} L${x + rx * .95} ${90 - ry * .05} L${x + rx * .55} ${90 + ry * 1.2} L${x - rx * .35} ${90 + ry * .75} Z`, { f: G2, w: 2 }) + pa(`M${x + rx * .25} ${90 - ry * .6} L${x + rx * .25} ${90 + ry * 1.05}`, { c: L, w: 1.8 }) + el(x - rx * .05, 90 + ry * .2, 7, 5, { f: "#B9A3CF", w: 0 }) + el(x + rx * .6, 90 + ry * .2, 6, 5, { f: "#B9A3CF", w: 0 }); }).join("") + tx(160, 186, "cráneo + máscara", { s: 15 })),
  },
  {
    id: "jl-torax", etapa: "jl-cuerpo", titulo: "Caja torácica y pecho", minutos: 15, cronometro: true, video: [EP[6], 600],
    pasos: ["Hacé un huevo para las costillas y sacale un pedazo abajo, en el medio.", "Arriba, un hueco para el cuello. De ahí salen las clavículas hasta los hombros.", "Desde las clavículas, el pectoral va hacia adelante, como un peto.", "Si hay pecho, proyectalo más hacia adelante. El volumen es el mismo."],
    checks: ["Le saqué el pedazo de abajo", "Las clavículas llegan a los hombros", "El peto se lee en 3D"],
    ejemplo: () => sv(el(110, 95, 52, 66, { f: "#fff", w: 2.2 }) + pa("M96 158 L110 138 L124 158", { f: "#F6EFF4", w: 2 }) + el(110, 32, 12, 5, { f: G2 }) + pa("M98 34 L60 48 M122 34 L160 48", { w: 2.4 }) + pa("M60 48 C58 80 80 100 110 98 C140 100 162 80 160 48", { f: G2, w: 2 }) +
      el(240, 95, 46, 62, { f: "#fff", w: 2.2 }) + pa("M212 50 C200 90 220 115 240 108 C262 115 282 90 270 50", { f: "#D9C8E8", w: 2 }) + tx(110, 186, "más plano", { s: 15 }) + tx(240, 186, "más adelante", { s: 15 })),
  },
  {
    id: "jl-brazos", etapa: "jl-cuerpo", titulo: "Brazos y manos de tres", minutos: 15, cronometro: true, video: [EP[6], 1165],
    pasos: ["Brazo: un cilindro. Ubicalo en el espacio, con la dirección clara.", "Antebrazo: un cono que se afina hacia la mano.", "Mano de tres planos: palma, primera parte de los dedos y la punta.", "El pulgar también en tres, saliendo de la palma."],
    tip: "Un cilindro bien ubicado vale más que mil músculos.",
    checks: ["El brazo tiene dirección", "El antebrazo se afina", "La mano tiene sus tres planos"],
    ejemplo: () => sv(pa("M30 70 L120 60 L122 92 L32 104 Z", { f: "#fff", w: 2.2 }) + el(31, 87, 7, 17, { f: G2 }) + pa("M122 62 L200 74 L198 94 L122 92", { f: G2, w: 2.2 }) + el(122, 77, 6, 16, { c: L, w: 1.6 }) +
      pa("M200 72 L236 70 L238 100 L198 96 Z", { f: "#fff", w: 2 }) + pa("M236 70 L262 76 L262 100 L238 100 Z", { f: G2, w: 2 }) + pa("M262 76 L282 84 L280 100 L262 100 Z", { f: "#D9C8E8", w: 2 }) +
      tx(219, 125, "1", { s: 17 }) + tx(250, 125, "2", { s: 17 }) + tx(273, 125, "3", { s: 17 }) + tx(75, 135, "cilindro", { s: 15 }) + tx(160, 125, "cono", { s: 15 })),
  },
  {
    id: "jl-cadera", etapa: "jl-cuerpo", titulo: "Cadera y piernas", minutos: 20, cronometro: true, video: [EP[6], 1586],
    pasos: ["La cadera: un triángulo con la punta abajo, como un bikini.", "A los costados quedan los huecos de donde salen las piernas.", "Muslo: un cilindro más ancho arriba y en la rodilla.", "Rodilla como un disco, más angulosa adelante. El pie: una cuña, más el talón y los dedos."],
    checks: ["La cadera es un triángulo", "Las piernas salen de los huecos", "El pie tiene sus tres partes"],
    ejemplo: () => sv(pa("M70 40 L170 40 L120 100 Z", { f: G2, w: 2.2 }) + el(78, 70, 14, 22, { f: "#fff", r: -15 }) + el(162, 70, 14, 22, { f: "#fff", r: 15 }) +
      pa("M80 88 C76 110 88 128 92 140 L110 140 C114 125 112 100 104 90 Z", { f: "#fff", w: 2 }) + el(101, 142, 11, 7, { f: G2 }) + pa("M92 146 L96 176 L108 176 L110 146", { f: "#fff", w: 2 }) +
      pa("M210 150 L270 150 L290 170 L215 172 Z", { f: G2, w: 2 }) + pa("M210 150 C200 150 198 170 215 172", { w: 2 }) + pa("M270 150 L278 140 L300 150 L290 170", { f: "#D9C8E8", w: 2 }) + tx(255, 130, "cuña de queso", { s: 15 })),
  },
  {
    id: "jl-cuerpo-foto", etapa: "jl-cuerpo", titulo: "Del modelo a una foto real", minutos: 30, cronometro: true, video: [EP[6], 2438],
    pasos: ["Buscá una foto tuya o de alguien con una pose abierta: sin brazos ni piernas cruzados.", "Construí encima de lo que ves con el modelo simple, parte por parte.", "Empezá por la cabeza y bajá: tórax, brazos, cadera, piernas.", "Exagerá el gesto. No copies el contorno: interpretalo."],
    tip: "Copiar tal cual es calcar a distancia. Acá entendés la pose.",
    checks: ["Elegí una pose abierta", "Usé el modelo simple", "Exageré el gesto"],
    ejemplo: () => sv(`<rect x="30" y="20" width="110" height="150" rx="8" fill="#EFE7F4"/>` + tx(85, 100, "tu foto", { s: 16 }) + pa("M150 95 L172 95", { c: L, w: 2 }) + pa("M165 88 L172 95 L165 102", { c: L, w: 2 }) +
      `<circle cx="240" cy="38" r="13" fill="#fff" stroke="${T}" stroke-width="2"/>` + pa("M222 56 L262 52 L256 92 L226 94 Z", { f: G2, w: 2 }) + pa("M228 98 L256 96 L244 116 Z", { f: "#EFE7F4", w: 2 }) +
      pa("M222 58 L196 40 M262 54 L290 74", { w: 8, c: "#D9C8E8" }) + pa("M234 112 L218 168 M248 110 L276 160", { w: 10, c: "#D9C8E8" }) + tx(245, 186, "tu interpretación", { s: 15 })),
  },

  // VIDEO 7 · ROPA
  {
    id: "jl-tension", etapa: "jl-ropa", titulo: "Puntos de tensión", minutos: 15, cronometro: true, video: [EP[7], 95],
    pasos: ["Tela de un punto: cae en triángulo hacia abajo.", "De dos puntos sueltos: entre ellos se forma un hueco.", "De dos puntos estirados: arrugas tensas y cae menos.", "Con tres puntos: las arrugas arman triángulos entre ellos."],
    tip: "Las arrugas no van al azar: salen de los puntos de tensión.",
    checks: ["Marqué los puntos primero", "Las arrugas salen de los puntos", "El borde de abajo no es una recta"],
    ejemplo: () => sv(pin(50, 30) + TELA("M50 30 L22 160 C35 150 45 165 55 155 C65 165 72 150 80 160 Z") + ln(50, 30, 40, 150, { c: L, w: 1.4 }) + ln(50, 30, 62, 150, { c: L, w: 1.4 }) +
      pin(120, 40) + pin(190, 40) + TELA("M120 40 C140 80 170 80 190 40 L200 160 C185 150 170 165 155 155 C140 165 125 150 110 160 Z") + pa("M120 40 C140 70 170 70 190 40", { c: L, w: 1.4 }) +
      pin(230, 40) + pin(305, 40) + TELA("M230 40 L305 40 L300 115 C285 108 270 118 258 110 C245 118 235 108 232 115 Z") + ln(230, 40, 268, 60, { c: L, w: 1.4 }) + ln(305, 40, 268, 60, { c: L, w: 1.4 }) +
      tx(50, 186, "un punto", { s: 15 }) + tx(155, 186, "dos sueltos", { s: 15 }) + tx(268, 140, "estirados", { s: 15 })),
  },
  {
    id: "jl-viento", etapa: "jl-ropa", titulo: "Gravedad y viento", minutos: 10, cronometro: true, video: [EP[7], 690],
    pasos: ["Dibujá una tela colgada de uno o dos puntos.", "Repetila con una brisa suave que viene de un lado.", "Y otra vez con viento fuerte.", "Los puntos no se mueven: se mueve lo que cuelga suelto."],
    tip: "Si cuesta, dibujá el viento como una forma y después borralo.",
    checks: ["Los puntos quedaron quietos", "Se nota de dónde viene el viento", "Probé suave y fuerte"],
    ejemplo: () => sv([[60, 0], [160, 20], [250, 38]].map(([x, v]) => pin(x, 30) + TELA(`M${x} 30 L${x - 28 + v} 160 C${x - 15 + v} 150 ${x - 5 + v} 165 ${x + 5 + v} 155 C${x + 15 + v} 165 ${x + 22 + v} 150 ${x + 30 + v * 1.2} 158 Z`)).join("") +
      pa("M120 100 C140 95 150 105 170 98 M220 80 C245 72 260 90 290 80 M215 110 C240 102 260 118 295 108", { c: L, w: 2, d: "6 4" }) + tx(60, 186, "quieta", { s: 15 }) + tx(170, 186, "brisa", { s: 15 }) + tx(270, 186, "viento", { s: 15 })),
  },
  {
    id: "jl-material", etapa: "jl-ropa", titulo: "El material", minutos: 15, cronometro: true, video: [EP[7], 1000],
    pasos: ["Poné tres pelotas o bolitas y una tela encima de cada una.", "Tela fina, como seda: cae casi recta, con ondas chicas.", "Tela media: cae más abierta.", "Tela gruesa, como pana: casi no cae, con ondas anchas."],
    checks: ["Las tres se ven de materiales distintos", "La fina cae más recta", "La gruesa tiene ondas anchas"],
    ejemplo: () => sv([[60, 8, 6], [160, 22, 10], [260, 40, 18]].map(([x, a, o]) => `<circle cx="${x}" cy="55" r="18" fill="#fff" stroke="${G}" stroke-width="1.6"/>` + TELA(`M${x - 18} 50 C${x - 15} 30 ${x + 15} 30 ${x + 18} 50 L${x + 18 + a} 150 ` + Array.from({ length: 4 }, (_, i) => `C${x + 18 + a - (i * 2 + 1) * (36 + 2 * a) / 8} ${150 + o} ${x + 18 + a - (i * 2 + 1) * (36 + 2 * a) / 8} ${150 - o / 2} ${x + 18 + a - (i + 1) * (36 + 2 * a) / 4} 150`).join(" ") + " Z")).join("") +
      tx(60, 186, "fina", { s: 15 }) + tx(160, 186, "media", { s: 15 }) + tx(260, 186, "gruesa", { s: 15 })),
  },
  {
    id: "jl-sobre-objeto", etapa: "jl-ropa", titulo: "Tela sobre un objeto", minutos: 20, cronometro: true, video: [EP[7], 1260],
    pasos: ["Poné un objeto en una mesa (una copa, un frasco) y una tela encima.", "Donde la tela apoya en el objeto se forman puntos de tensión.", "Desde ahí cae por gravedad hasta la mesa.", "Dibujá primero la mesa y el objeto, después la tela."],
    tip: "Mirá una tela real así: es el mejor modelo.",
    checks: ["Dibujé la mesa y el objeto antes", "Encontré dónde apoya la tela", "La tela llega hasta la mesa"],
    ejemplo: () => sv(pa("M20 165 L300 165 L270 135 L50 135 Z", { f: "#EFE7F4", w: 1.6, c: G }) + pa("M140 60 C140 100 180 100 180 60 M160 98 L160 140", { c: G, w: 2, d: "5 4" }) +
      TELA("M132 58 C140 45 180 45 188 58 C200 90 215 120 235 150 C215 145 200 156 185 148 C172 156 160 144 150 150 C135 144 118 154 100 148 C118 120 125 90 132 58 Z") + pin(138, 60) + pin(182, 60) + ln(138, 60, 125, 140, { c: L, w: 1.4 }) + ln(182, 60, 200, 140, { c: L, w: 1.4 }) + tx(160, 186, "apoya, y cae hasta la mesa", { s: 15 })),
  },
  {
    id: "jl-mover-tela", etapa: "jl-ropa", titulo: "Mover la tela con los dedos", minutos: 15, cronometro: true, video: [EP[7], 1760],
    pasos: ["Dibujá un pañuelo extendido sobre la mesa.", "Imaginá que levantás una esquina con los dedos: es un punto de tensión nuevo.", "Redibujalo con esa esquina arriba. Todo se acerca hacia ese punto.", "Si cuesta imaginarlo, hacelo con un pañuelo o una hoja real y mirá."],
    checks: ["Moví un solo punto por vez", "Todo se acerca al punto nuevo", "Lo comparé con una tela real"],
    ejemplo: () => sv(pa(P([[30, 140], [120, 150], [140, 110], [55, 102]]), { f: G2, w: 2.2 }) + pa("M150 115 L178 115", { c: L, w: 2 }) + pa("M171 108 L178 115 L171 122", { c: L, w: 2 }) +
      TELA("M200 150 L250 160 C262 130 268 90 272 52 C255 80 235 110 218 120 Z") + pa("M272 52 L290 140 L250 160", { f: "#D9C8E8", w: 2.2 }) + pin(272, 52) + ln(272, 52, 236, 140, { c: L, w: 1.4 }) + ln(272, 52, 262, 150, { c: L, w: 1.4 }) + tx(85, 186, "extendido", { s: 15 }) + tx(250, 186, "una esquina arriba", { s: 15 })),
  },
);

export const etapasDe = (plan) => ETAPAS.filter((e) => (e.plan || "propio") === plan);
export const verVideo = (v) => `https://www.youtube.com/watch?v=${v[0]}&t=${v[1]}s`;

export const ejercicio = (id) => EJERCICIOS.find((e) => e.id === id);
export const etapa = (id) => ETAPAS.find((e) => e.id === id);
export const deEtapa = (id) => EJERCICIOS.filter((e) => e.etapa === id);

/** Lo que se pregunta al guardar un dibujo del lienzo libre. */
export const CHECKS_LIBRE = ["Lo dibujé mirando algo real o de memoria", "Empecé por lo grande", "Probé algo nuevo"];
