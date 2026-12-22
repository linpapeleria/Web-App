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

export const ejercicio = (id) => EJERCICIOS.find((e) => e.id === id);
export const etapa = (id) => ETAPAS.find((e) => e.id === id);
export const deEtapa = (id) => EJERCICIOS.filter((e) => e.etapa === id);

/** Lo que se pregunta al guardar un dibujo del lienzo libre. */
export const CHECKS_LIBRE = ["Lo dibujé mirando algo real o de memoria", "Empecé por lo grande", "Probé algo nuevo"];
