// Maniquí 3D propio (dibujado acá, sin modelos de terceros) con poses para el cronómetro.
// Esqueleto simple: cada articulación gira en grados [x, y, z] respecto de su padre.

const rad = (g) => (g * Math.PI) / 180;
function rotar([x, y, z], [ax, ay, az]) { // orden X, luego Y, luego Z
  let c = Math.cos(rad(ax)), s = Math.sin(rad(ax)); [y, z] = [y * c - z * s, y * s + z * c];
  c = Math.cos(rad(ay)); s = Math.sin(rad(ay)); [x, z] = [x * c + z * s, -x * s + z * c];
  c = Math.cos(rad(az)); s = Math.sin(rad(az)); [x, y] = [x * c - y * s, x * s + y * c];
  return [x, y, z];
}
const suma = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
// matrices como lista de rotaciones aplicadas de la hija al padre
const aplicar = (v, cadena) => cadena.reduceRight((p, r) => rotar(p, r), v);

// [nombre, padre, desplazamiento en el marco del padre]
const HUESOS = [
  ["cadera", null, [0, 0.98, 0]],
  ["columna", "cadera", [0, 0.1, 0]],
  ["pecho", "columna", [0, 0.2, 0]],
  ["cuello", "pecho", [0, 0.24, 0]],
  ["cabeza", "cuello", [0, 0.08, 0]],
  ["hombroI", "pecho", [-0.19, 0.19, 0]], ["codoI", "hombroI", [0, -0.28, 0]], ["manoI", "codoI", [0, -0.25, 0]],
  ["hombroD", "pecho", [0.19, 0.19, 0]], ["codoD", "hombroD", [0, -0.28, 0]], ["manoD", "codoD", [0, -0.25, 0]],
  ["piernaI", "cadera", [-0.1, -0.04, 0]], ["rodillaI", "piernaI", [0, -0.43, 0]], ["pieI", "rodillaI", [0, -0.42, 0]],
  ["piernaD", "cadera", [0.1, -0.04, 0]], ["rodillaD", "piernaD", [0, -0.43, 0]], ["pieD", "rodillaD", [0, -0.42, 0]],
];

/** Posiciones 3D de cada articulación para una pose. */
export function posicionar(pose) {
  const pos = {}, cad = {};
  for (const [n, p, off] of HUESOS) {
    const r = pose[n] || [0, 0, 0];
    if (!p) { pos[n] = suma(off, [0, pose.altura || 0, 0]); cad[n] = [r]; continue; }
    pos[n] = suma(pos[p], aplicar(off, cad[p]));
    cad[n] = [...cad[p], r];
  }
  // puntas: mano, pie y cabeza
  pos.dedosI = suma(pos.manoI, aplicar([0, -0.1, 0], cad.manoI)); pos.dedosD = suma(pos.manoD, aplicar([0, -0.1, 0], cad.manoD));
  pos.puntaI = suma(pos.pieI, aplicar([0, -0.05, 0.15], cad.pieI)); pos.puntaD = suma(pos.pieD, aplicar([0, -0.05, 0.15], cad.pieD));
  pos.coronilla = suma(pos.cabeza, aplicar([0, 0.13, 0.01], cad.cabeza));
  return pos;
}

// Partes: [desde, hasta, radio inicial, radio final]
const PARTES = [
  ["piernaI", "piernaD", 0.085, 0.085], ["hombroI", "hombroD", 0.055, 0.055],
  ["cadera", "columna", 0.12, 0.11], ["columna", "pecho", 0.11, 0.13], ["pecho", "cuello", 0.15, 0.13],
  ["cuello", "cabeza", 0.045, 0.045],
  ["hombroI", "codoI", 0.05, 0.042], ["codoI", "manoI", 0.042, 0.032], ["manoI", "dedosI", 0.035, 0.028],
  ["hombroD", "codoD", 0.05, 0.042], ["codoD", "manoD", 0.042, 0.032], ["manoD", "dedosD", 0.035, 0.028],
  ["piernaI", "rodillaI", 0.075, 0.055], ["rodillaI", "pieI", 0.055, 0.038], ["pieI", "puntaI", 0.04, 0.03],
  ["piernaD", "rodillaD", 0.075, 0.055], ["rodillaD", "pieD", 0.055, 0.038], ["pieD", "puntaD", 0.04, 0.03],
];
const BOLAS = [["cabeza", 0.11, "coronilla"], ["hombroI", 0.055], ["hombroD", 0.055], ["codoI", 0.042], ["codoD", 0.042], ["manoI", 0.034], ["manoD", 0.034],
  ["piernaI", 0.075], ["piernaD", 0.075], ["rodillaI", 0.056], ["rodillaD", 0.056], ["pieI", 0.04], ["pieD", 0.04]];

/** Dibuja el maniquí en un canvas. giro y alto en grados. */
export function dibujarManiqui(cv, pose, giro = 0, alto = 8, colores = {}, sel = null) {
  const dpr = window.devicePixelRatio || 1, W = cv.clientWidth || 300, H = cv.clientHeight || 300;
  if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  const pos = posicionar(pose);
  // centro del cuerpo para encuadrar
  const ys = Object.values(pos).map((p) => p[1]), yMin = Math.min(...ys, 0), yMax = Math.max(...ys);
  const cy = (yMin + yMax) / 2, esc = Math.min(W, H) / Math.max(1.9, (yMax - yMin) * 1.25);
  const D = 6;
  const cam = (p) => { let q = rotar([p[0], p[1] - cy, p[2]], [0, giro, 0]); q = rotar(q, [alto, 0, 0]); const f = D / (D - q[2]); return { x: W / 2 + q[0] * esc * f, y: H / 2 - q[1] * esc * f, z: q[2], f }; };
  // piso
  const piso = cam([0, yMin, 0]);
  g.fillStyle = "rgba(107,77,132,.12)"; g.beginPath(); g.ellipse(piso.x, piso.y, esc * 0.45, esc * 0.45 * Math.sin(rad(Math.max(alto, 4))) + 3, 0, 0, Math.PI * 2); g.fill();
  const piezas = [];
  for (const [a, b, r1, r2] of PARTES) { const A = cam(pos[a]), B = cam(pos[b]); piezas.push({ z: (A.z + B.z) / 2, tipo: "tubo", A, B, r1: r1 * esc * A.f, r2: r2 * esc * B.f }); }
  for (const [n, r, hacia] of BOLAS) { const C = cam(pos[n]); piezas.push({ z: C.z + (n === "cabeza" ? 0.12 : 0.001), tipo: "bola", C, r: r * esc * C.f, hacia: hacia && cam(pos[hacia]) }); }
  piezas.sort((p, q) => p.z - q.z);
  const claro = colores.claro || "#F3E6DA", oscuro = colores.oscuro || "#C9AE98", linea = colores.linea || "#6B4D84";
  g.lineWidth = 1.6; g.strokeStyle = linea; g.lineJoin = "round";
  for (const p of piezas) {
    if (p.tipo === "tubo") {
      const dx = p.B.x - p.A.x, dy = p.B.y - p.A.y, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
      const gr = g.createLinearGradient(p.A.x + nx * p.r1, p.A.y + ny * p.r1, p.A.x - nx * p.r1, p.A.y - ny * p.r1);
      gr.addColorStop(0, claro); gr.addColorStop(1, oscuro);
      g.fillStyle = gr; g.beginPath();
      const ang = Math.atan2(dy, dx);
      g.arc(p.A.x, p.A.y, p.r1, ang + Math.PI / 2, ang - Math.PI / 2);
      g.arc(p.B.x, p.B.y, p.r2, ang - Math.PI / 2, ang + Math.PI / 2);
      g.closePath(); g.fill(); g.stroke();
    } else {
      const gr = g.createRadialGradient(p.C.x - p.r * .35, p.C.y - p.r * .35, p.r * .1, p.C.x, p.C.y, p.r);
      gr.addColorStop(0, claro); gr.addColorStop(1, oscuro);
      g.fillStyle = gr; g.beginPath(); g.arc(p.C.x, p.C.y, p.r, 0, Math.PI * 2); g.fill(); g.stroke();
      if (p.hacia) { // línea de la cara: hacia dónde mira la cabeza
        const cara = cam(suma(pos.cabeza, aplicar([0, 0, 0.11], cadenaDe(pose, "cabeza"))));
        if (cara.z > p.C.z) { g.save(); g.strokeStyle = "rgba(107,77,132,.55)"; g.beginPath(); g.moveTo(p.C.x + (cara.x - p.C.x) * .9, p.C.y + (cara.y - p.C.y) * .9 - p.r * .45); g.lineTo(p.C.x + (cara.x - p.C.x) * .9, p.C.y + (cara.y - p.C.y) * .9 + p.r * .45); g.stroke(); g.restore(); }
      }
    }
  }
  // posiciones en pantalla de cada articulación, para tocarlas
  const pantalla = {};
  for (const [n] of HUESOS) { const c = cam(pos[n]); pantalla[n] = { x: c.x, y: c.y }; }
  if (sel && pantalla[sel]) { const c = pantalla[sel]; g.save(); g.strokeStyle = "#E07A5F"; g.lineWidth = 3; g.beginPath(); g.arc(c.x, c.y, Math.max(10, esc * 0.07), 0, Math.PI * 2); g.stroke(); g.restore(); }
  return pantalla;
}

/** Partes que se pueden mover, con su nombre para mostrar. */
export const ARTICULACIONES = [
  ["cabeza", "Cabeza"], ["cuello", "Cuello"], ["pecho", "Pecho"], ["columna", "Cintura"], ["cadera", "Cadera"],
  ["hombroD", "Brazo izq."], ["codoD", "Codo izq."], ["manoD", "Mano izq."],
  ["hombroI", "Brazo der."], ["codoI", "Codo der."], ["manoI", "Mano der."],
  ["piernaD", "Pierna izq."], ["rodillaD", "Rodilla izq."], ["pieD", "Pie izq."],
  ["piernaI", "Pierna der."], ["rodillaI", "Rodilla der."], ["pieI", "Pie der."],
];
/** Copia de una pose, para editarla sin tocar la original. */
export const copiarPose = (p) => JSON.parse(JSON.stringify(p));
function cadenaDe(pose, nombre) {
  const out = []; let n = nombre;
  while (n) { const h = HUESOS.find((x) => x[0] === n); out.unshift(pose[n] || [0, 0, 0]); n = h[1]; }
  return out;
}

/* ---------- poses ----------
   Ejes: x a un costado, y arriba, z hacia quien mira. Grados [x, y, z].
   Brazo: z negativo en el izquierdo (I) lo abre hacia afuera; positivo en el derecho (D).
   Pierna: x negativo la lleva adelante. Rodilla: x positivo la dobla. Codo: x negativo. */
export const POSES = [
  { nombre: "Parada, peso en una pierna", cadera: [0, 0, 4], columna: [0, 0, -3], pecho: [0, 0, -4], cabeza: [0, 10, 3], hombroI: [0, 0, -8], hombroD: [0, 0, 10], codoD: [-15, 0, 0], piernaI: [0, 0, -5], piernaD: [-6, 0, 3], rodillaD: [14, 0, 0] },
  { nombre: "Caminando", columna: [4, 0, 0], hombroI: [-25, 0, -5], codoI: [-25, 0, 0], hombroD: [25, 0, 5], codoD: [-10, 0, 0], piernaI: [20, 0, 0], rodillaI: [15, 0, 0], piernaD: [-25, 0, 0], rodillaD: [10, 0, 0], pieI: [-20, 0, 0] },
  { nombre: "Corriendo", altura: 0.05, columna: [14, 0, 0], pecho: [6, 8, 0], hombroI: [-55, 0, -8], codoI: [-85, 0, 0], hombroD: [45, 0, 8], codoD: [-80, 0, 0], piernaI: [35, 0, 0], rodillaI: [95, 0, 0], piernaD: [-60, 0, 0], rodillaD: [35, 0, 0] },
  { nombre: "Saltando", altura: 0.3, columna: [-10, 0, 0], hombroI: [0, 0, -150], hombroD: [0, 0, 150], codoI: [0, 0, -10], codoD: [0, 0, 10], piernaI: [-30, 0, -10], rodillaI: [80, 0, 0], piernaD: [-10, 0, 12], rodillaD: [100, 0, 0] },
  { nombre: "Estirándose hacia arriba", columna: [-6, 0, 0], pecho: [-6, 0, 0], cabeza: [-20, 0, 0], hombroI: [0, 0, -170], hombroD: [0, 0, 172], piernaI: [0, 0, -4], piernaD: [0, 0, 4], pieI: [30, 0, 0], pieD: [30, 0, 0], altura: 0.02 },
  { nombre: "Agachada", altura: -0.4, columna: [30, 0, 0], pecho: [15, 0, 0], cabeza: [-30, 0, 0], hombroI: [-60, 0, -10], codoI: [-50, 0, 0], hombroD: [-50, 0, 15], codoD: [-60, 0, 0], piernaI: [-95, 0, -15], rodillaI: [140, 0, 0], piernaD: [-85, 0, 15], rodillaD: [140, 0, 0], pieI: [-40, 0, 0], pieD: [-40, 0, 0] },
  { nombre: "Arrodillada en una pierna", altura: -0.4, columna: [5, 0, 0], hombroI: [-30, 0, -5], codoI: [-60, 0, 0], hombroD: [-10, 0, 10], piernaI: [-85, 0, 0], rodillaI: [90, 0, 0], piernaD: [5, 0, 0], rodillaD: [90, 0, 0], pieD: [-40, 0, 0] },
  { nombre: "Sentada en el piso", altura: -0.62, columna: [-10, 0, 0], pecho: [6, 0, 0], hombroI: [30, 0, -20], codoI: [-10, 0, 0], hombroD: [30, 0, 20], piernaI: [-80, 10, -10], rodillaI: [70, 0, 0], piernaD: [-90, -5, 8], rodillaD: [10, 0, 0] },
  { nombre: "Manos en la cintura", cadera: [0, 0, -4], pecho: [0, 0, 3], cabeza: [0, -15, 0], hombroI: [10, 0, -45], codoI: [-20, 0, 95], hombroD: [10, 0, 45], codoD: [-20, 0, -95], piernaI: [0, 0, -8], piernaD: [0, 0, 6] },
  { nombre: "Señalando", pecho: [0, 25, 0], cabeza: [0, 25, 0], hombroD: [-90, 0, 10], codoD: [-5, 0, 0], hombroI: [10, 0, -10], piernaI: [-10, 0, -6], piernaD: [5, 0, 8] },
  { nombre: "Inclinada a juntar algo", columna: [40, 0, 0], pecho: [25, 0, 0], cabeza: [-35, 0, 0], hombroI: [-60, 0, 0], hombroD: [-30, 0, 15], codoD: [-30, 0, 0], piernaI: [-10, 0, 0], rodillaI: [25, 0, 0], piernaD: [10, 0, 0], rodillaD: [15, 0, 0] },
  { nombre: "Estocada", altura: -0.2, columna: [-5, 0, 0], hombroI: [-80, 0, -10], hombroD: [40, 0, 10], piernaI: [-70, 0, 0], rodillaI: [80, 0, 0], piernaD: [35, 0, 0], rodillaD: [15, 0, 0], pieI: [-10, 0, 0], pieD: [40, 0, 0] },
  { nombre: "Patada", columna: [-15, 0, 0], pecho: [-5, 15, 0], hombroI: [-40, 0, -40], codoI: [-60, 0, 0], hombroD: [20, 0, 50], piernaI: [-95, 0, 0], rodillaI: [10, 0, 0], piernaD: [5, 0, 0], rodillaD: [10, 0, 0] },
  { nombre: "Mirando para atrás", pecho: [0, 35, 0], cuello: [0, 25, 0], cabeza: [0, 30, 0], hombroI: [10, 0, -6], hombroD: [-20, 0, 10], codoD: [-50, 0, 0], piernaI: [-8, 0, 0], piernaD: [10, 0, 0], rodillaD: [10, 0, 0] },
  { nombre: "Bailando", cadera: [0, -15, 10], columna: [0, 0, -10], pecho: [0, 20, -10], cabeza: [0, 0, 15], hombroI: [0, 0, -120], codoI: [0, 0, -50], hombroD: [-30, 0, 70], codoD: [-70, 0, 0], piernaI: [0, 0, -10], piernaD: [-40, 0, 25], rodillaD: [60, 0, 0] },
  { nombre: "Abrazándose", columna: [10, 0, 0], cabeza: [15, 0, 0], hombroI: [-75, 0, 12], codoI: [0, 0, 105], hombroD: [-85, 0, -12], codoD: [0, 0, -105], piernaI: [0, 0, 5], piernaD: [0, 0, -5] },
  { nombre: "Tirando de algo", altura: -0.08, columna: [-20, 0, 0], pecho: [-5, 0, 0], hombroI: [-62, 0, -5], codoI: [-10, 0, 0], hombroD: [-62, 0, 5], codoD: [-10, 0, 0], piernaI: [-45, 0, 0], rodillaI: [30, 0, 0], piernaD: [20, 0, 0], rodillaD: [10, 0, 0] },
  { nombre: "Equilibrio en un pie", hombroI: [0, 0, -85], hombroD: [0, 0, 85], columna: [20, 0, 0], piernaI: [0, 0, 0], piernaD: [70, 0, 10], rodillaD: [10, 0, 0], cabeza: [-15, 0, 0] },
  { nombre: "Pensando", cadera: [0, 0, 5], pecho: [5, 0, -5], cabeza: [10, 0, 10], hombroI: [-20, 0, 20], codoI: [-110, 0, 0], hombroD: [-40, 0, -10], codoD: [-130, 0, 0], piernaI: [0, 0, -4], piernaD: [-10, 0, 6], rodillaD: [12, 0, 0] },
  { nombre: "Lanzando", columna: [5, -20, 0], pecho: [0, -30, 0], hombroD: [-20, 0, 120], codoD: [-90, 0, 0], hombroI: [-70, 0, -30], piernaI: [-35, 0, 0], rodillaI: [20, 0, 0], piernaD: [25, 0, 0], rodillaD: [20, 0, 0] },
];

/** La misma pose del otro lado (espejo): cambia izquierda por derecha. */
export function espejar(pose) {
  const out = { nombre: pose.nombre, altura: pose.altura };
  for (const [k, v] of Object.entries(pose)) {
    if (!Array.isArray(v)) continue;
    const otro = k.endsWith("I") ? k.slice(0, -1) + "D" : k.endsWith("D") ? k.slice(0, -1) + "I" : k;
    out[otro] = [v[0], -v[1], -v[2]];
  }
  return out;
}
