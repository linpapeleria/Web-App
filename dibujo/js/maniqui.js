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
const aplicar = (v, cadena) => cadena.reduceRight((p, r) => rotar(p, r), v);

// [nombre, padre, desplazamiento en el marco del padre]. I = lado derecho del maniquí (izquierda al mirarlo de frente).
const HUESOS = [
  ["cadera", null, [0, 0.96, 0]],
  ["columna", "cadera", [0, 0.11, 0]],
  ["pecho", "columna", [0, 0.17, 0]],
  ["cuello", "pecho", [0, 0.235, -0.01]],
  ["cabeza", "cuello", [0, 0.135, 0.015]],
  ["claviculaI", "pecho", [-0.03, 0.2, 0]], ["hombroI", "claviculaI", [-0.15, -0.02, 0]], ["codoI", "hombroI", [0, -0.28, 0]], ["manoI", "codoI", [0, -0.25, 0]],
  ["claviculaD", "pecho", [0.03, 0.2, 0]], ["hombroD", "claviculaD", [0.15, -0.02, 0]], ["codoD", "hombroD", [0, -0.28, 0]], ["manoD", "codoD", [0, -0.25, 0]],
  ["piernaI", "cadera", [-0.095, -0.05, 0]], ["rodillaI", "piernaI", [0, -0.43, 0]], ["pieI", "rodillaI", [0, -0.42, 0]],
  ["piernaD", "cadera", [0.095, -0.05, 0]], ["rodillaD", "piernaD", [0, -0.43, 0]], ["pieD", "rodillaD", [0, -0.42, 0]],
];

// Reposo: lo que hace que nada quede duro. Se suma a cada pose.
const REPOSO = {
  columna: [-3, 0, 0], pecho: [4, 0, 0], cuello: [12, 0, 0], cabeza: [-10, 0, 0],
  hombroI: [-3, 0, -5], hombroD: [-3, 0, 5], codoI: [-14, 0, 0], codoD: [-14, 0, 0], manoI: [-6, 0, 4], manoD: [-6, 0, -4],
  piernaI: [0, 0, -2], piernaD: [0, 0, 2], rodillaI: [5, 0, 0], rodillaD: [5, 0, 0], pieI: [-5, 0, 0], pieD: [-5, 0, 0],
};
const rot = (pose, n) => { const a = REPOSO[n] || [0, 0, 0], b = pose[n] || [0, 0, 0]; return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; };

/** Posiciones 3D de cada articulación para una pose. */
export function posicionar(pose) {
  const pos = {}, cad = {};
  for (const [n, p, off] of HUESOS) {
    const r = rot(pose, n);
    if (!p) { pos[n] = suma(off, [0, pose.altura || 0, 0]); cad[n] = [r]; continue; }
    pos[n] = suma(pos[p], aplicar(off, cad[p]));
    cad[n] = [...cad[p], r];
  }
  const punta = (n, v) => suma(pos[n], aplicar(v, cad[n]));
  pos.dedosI = punta("manoI", [0, -0.11, 0.01]); pos.dedosD = punta("manoD", [0, -0.11, 0.01]);
  pos.puntaI = punta("pieI", [0, -0.06, 0.17]); pos.puntaD = punta("pieD", [0, -0.06, 0.17]);
  pos.talonI = punta("pieI", [0, -0.06, -0.03]); pos.talonD = punta("pieD", [0, -0.06, -0.03]);
  pos.coronilla = punta("cabeza", [0, 0.14, 0.01]); pos.menton = punta("cabeza", [0, -0.075, 0.035]);
  pos.cara = punta("cabeza", [0, 0.03, 0.1]);
  pos.torsoSup = punta("pecho", [0, 0.125, 0]); pos.cintura = punta("columna", [0, 0.07, 0]);
  return pos;
}

// Partes: [desde, hasta, radio inicial, radio final]
const PARTES = [
  ["piernaI", "piernaD", 0.1, 0.1], ["cadera", "cintura", 0.12, 0.085], ["cintura", "pecho", 0.085, 0.11],
  ["pecho", "torsoSup", 0.115, 0.12],
  ["cuello", "cabeza", 0.04, 0.036],
  ["claviculaI", "hombroI", 0.045, 0.05], ["claviculaD", "hombroD", 0.045, 0.05],
  ["hombroI", "codoI", 0.05, 0.038], ["codoI", "manoI", 0.04, 0.028], ["manoI", "dedosI", 0.034, 0.024],
  ["hombroD", "codoD", 0.05, 0.038], ["codoD", "manoD", 0.04, 0.028], ["manoD", "dedosD", 0.034, 0.024],
  ["piernaI", "rodillaI", 0.078, 0.048], ["rodillaI", "pieI", 0.05, 0.032], ["talonI", "puntaI", 0.038, 0.03],
  ["piernaD", "rodillaD", 0.078, 0.048], ["rodillaD", "pieD", 0.05, 0.032], ["talonD", "puntaD", 0.038, 0.03],
];
const BOLAS = [["hombroI", 0.052], ["hombroD", 0.052], ["codoI", 0.039], ["codoD", 0.039], ["manoI", 0.03], ["manoD", 0.03],
  ["rodillaI", 0.05], ["rodillaD", 0.05], ["pieI", 0.034], ["pieD", 0.034]];

/** Dibuja el maniquí en un canvas. giro y alto en grados. Devuelve dónde quedó cada articulación en pantalla. */
export function dibujarManiqui(cv, pose, giro = 0, alto = 8, colores = {}, sel = null) {
  const dpr = window.devicePixelRatio || 1, W = cv.clientWidth || 300, H = cv.clientHeight || 300;
  if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  const pos = posicionar(pose);
  const ys = Object.values(pos).map((p) => p[1]), yMin = Math.min(...ys, 0), yMax = Math.max(...ys);
  const cy = (yMin + yMax) / 2, esc = Math.min(W, H) / Math.max(1.9, (yMax - yMin) * 1.25);
  const D = 6;
  const cam = (p) => { let q = rotar([p[0], p[1] - cy, p[2]], [0, giro, 0]); q = rotar(q, [alto, 0, 0]); const f = D / (D - q[2]); return { x: W / 2 + q[0] * esc * f, y: H / 2 - q[1] * esc * f, z: q[2], f }; };
  const piso = cam([0, yMin, 0]);
  g.fillStyle = "rgba(107,77,132,.12)"; g.beginPath(); g.ellipse(piso.x, piso.y, esc * 0.45, esc * 0.45 * Math.sin(rad(Math.max(alto, 4))) + 3, 0, 0, Math.PI * 2); g.fill();
  const piezas = [];
  for (const [a, b, r1, r2] of PARTES) { const A = cam(pos[a]), B = cam(pos[b]); piezas.push({ z: (A.z + B.z) / 2, tipo: "tubo", A, B, r1: r1 * esc * A.f, r2: r2 * esc * B.f }); }
  for (const [n, r] of BOLAS) { const C = cam(pos[n]); piezas.push({ z: C.z + 0.001, tipo: "bola", C, r: r * esc * C.f }); }
  // cabeza: un huevo entre el mentón y la coronilla
  { const A = cam(pos.menton), B = cam(pos.coronilla), C = cam(pos.cabeza), F = cam(pos.cara); piezas.push({ z: C.z + 0.02, tipo: "cabeza", A, B, C, F, r: 0.088 * esc * C.f }); }
  piezas.sort((p, q) => p.z - q.z);
  const claro = colores.claro || "#F3E6DA", oscuro = colores.oscuro || "#C9AE98", linea = colores.linea || "#6B4D84";
  g.lineWidth = 1.6; g.strokeStyle = linea; g.lineJoin = "round";
  const relleno = (x, y, r) => { const gr = g.createRadialGradient(x - r * .35, y - r * .4, r * .1, x, y, r * 1.1); gr.addColorStop(0, claro); gr.addColorStop(1, oscuro); return gr; };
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
    } else if (p.tipo === "bola") {
      g.fillStyle = relleno(p.C.x, p.C.y, p.r); g.beginPath(); g.arc(p.C.x, p.C.y, p.r, 0, Math.PI * 2); g.fill(); g.stroke();
    } else {
      const mx = (p.A.x + p.B.x) / 2, my = (p.A.y + p.B.y) / 2, largo = Math.hypot(p.B.x - p.A.x, p.B.y - p.A.y) / 2;
      const ang = Math.atan2(p.B.y - p.A.y, p.B.x - p.A.x);
      g.fillStyle = relleno(mx, my, Math.max(largo, p.r)); g.beginPath(); g.ellipse(mx, my, Math.max(largo, p.r), p.r, ang, 0, Math.PI * 2); g.fill(); g.stroke();
      if (p.F.z > p.C.z + 0.05) { // línea del medio de la cara, cuando mira hacia acá
        const fx = mx + (p.F.x - p.C.x) * 0.8, fy = my + (p.F.y - p.C.y) * 0.8, ux = Math.cos(ang), uy = Math.sin(ang), k = Math.max(largo, p.r) * 0.55;
        g.save(); g.strokeStyle = "rgba(107,77,132,.5)"; g.beginPath(); g.moveTo(fx - ux * k, fy - uy * k); g.lineTo(fx + ux * k, fy + uy * k); g.stroke(); g.restore();
      }
    }
  }
  const pantalla = {};
  for (const [n] of HUESOS) { const c = cam(pos[n]); pantalla[n] = { x: c.x, y: c.y }; }
  if (sel && pantalla[sel]) { const c = pantalla[sel]; g.save(); g.strokeStyle = "#E07A5F"; g.lineWidth = 3; g.beginPath(); g.arc(c.x, c.y, Math.max(10, esc * 0.07), 0, Math.PI * 2); g.stroke(); g.restore(); }
  return pantalla;
}

/** Partes que se pueden mover, con su nombre para mostrar. */
export const ARTICULACIONES = [
  ["cabeza", "Cabeza"], ["cuello", "Cuello"], ["pecho", "Pecho"], ["columna", "Cintura"], ["cadera", "Cadera"],
  ["claviculaD", "Hombro izq."], ["hombroD", "Brazo izq."], ["codoD", "Codo izq."], ["manoD", "Mano izq."],
  ["claviculaI", "Hombro der."], ["hombroI", "Brazo der."], ["codoI", "Codo der."], ["manoI", "Mano der."],
  ["piernaD", "Pierna izq."], ["rodillaD", "Rodilla izq."], ["pieD", "Pie izq."],
  ["piernaI", "Pierna der."], ["rodillaI", "Rodilla der."], ["pieI", "Pie der."],
];
/** Copia de una pose, para editarla sin tocar la original. */
export const copiarPose = (p) => JSON.parse(JSON.stringify(p));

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

/* ---------- poses ----------
   Ejes: x a un costado, y arriba, z hacia quien mira. Grados [x, y, z], sumados al reposo.
   x negativo: adelante (pierna, brazo, codo). x positivo: rodilla doblada, columna hacia adelante.
   Brazo y pierna: z negativo abre el lado I, z positivo abre el lado D. Cadera z: inclina la pelvis.
   Peso en una pierna (contrapposto): la cadera sube del lado que apoya, el pecho se inclina al revés. */
export const POSES = [
  { nombre: "Parada, peso en una pierna", cadera: [0, -8, 7], columna: [0, 4, -5], pecho: [0, 6, -6], cuello: [0, 0, 4], cabeza: [0, 14, 5],
    claviculaD: [0, 0, -4], hombroI: [0, 0, -4], hombroD: [6, 0, 10], codoD: [-20, 0, 0],
    piernaI: [0, 6, -6], rodillaI: [-4, 0, 0], piernaD: [-10, 8, 6], rodillaD: [24, 0, 0], pieD: [12, -10, 0] },
  { nombre: "Caminando", cadera: [0, 8, 0], columna: [4, -4, 0], pecho: [2, -8, 0], hombroI: [-28, 0, -4], codoI: [-28, 0, 0], hombroD: [24, 0, 4], codoD: [-8, 0, 0],
    piernaI: [22, 0, 0], rodillaI: [20, 0, 0], pieI: [-25, 0, 0], piernaD: [-28, 0, 0], rodillaD: [6, 0, 0], pieD: [10, 0, 0] },
  { nombre: "Corriendo", altura: 0.04, cadera: [8, 12, 0], columna: [10, -6, 0], pecho: [6, -14, 0], cabeza: [-10, 6, 0],
    hombroI: [-55, 0, -8], codoI: [-80, 0, 0], hombroD: [50, 0, 10], codoD: [-75, 0, 0],
    piernaI: [40, 0, 0], rodillaI: [100, 0, 0], pieI: [10, 0, 0], piernaD: [-62, 0, 0], rodillaD: [38, 0, 0] },
  { nombre: "Saltando", altura: 0.3, columna: [-12, 0, 0], pecho: [-10, 0, 0], cuello: [-12, 0, 0], cabeza: [-15, 0, 0],
    claviculaI: [0, 0, -18], claviculaD: [0, 0, 18], hombroI: [-10, 0, -145], hombroD: [-10, 0, 150], codoI: [0, 0, -15], codoD: [0, 0, 15],
    piernaI: [-30, 0, -10], rodillaI: [85, 0, 0], piernaD: [-8, 0, 12], rodillaD: [100, 0, 0], pieI: [30, 0, 0], pieD: [35, 0, 0] },
  { nombre: "Estirándose hacia arriba", altura: 0.03, cadera: [0, 0, 4], columna: [-8, 0, -4], pecho: [-8, 0, -6], cuello: [-14, 0, 0], cabeza: [-18, 0, -6],
    claviculaI: [0, 0, -20], claviculaD: [0, 0, 20], hombroI: [0, 0, -165], hombroD: [0, 0, 170], codoI: [0, 0, -12], codoD: [0, 0, 18], manoI: [0, 0, 20], manoD: [0, 0, -20],
    piernaI: [0, 0, -4], piernaD: [0, 0, 4], pieI: [35, 0, 0], pieD: [35, 0, 0] },
  { nombre: "Agachada", altura: -0.42, cadera: [20, 0, 0], columna: [20, 0, 0], pecho: [10, 0, 0], cuello: [-15, 0, 0], cabeza: [-20, 0, 0],
    hombroI: [-55, 0, -10], codoI: [-55, 0, 0], hombroD: [-45, 0, 15], codoD: [-60, 0, 0],
    piernaI: [-105, 0, -16], rodillaI: [140, 0, 0], piernaD: [-95, 0, 16], rodillaD: [140, 0, 0], pieI: [-30, 0, 0], pieD: [-30, 0, 0] },
  { nombre: "Arrodillada en una pierna", altura: -0.4, columna: [6, 0, 0], pecho: [4, 10, 0], cabeza: [0, -10, 0],
    hombroI: [-30, 0, -6], codoI: [-60, 0, 0], hombroD: [-15, 0, 12], codoD: [-30, 0, 0],
    piernaI: [-85, 0, 0], rodillaI: [90, 0, 0], piernaD: [5, 0, 0], rodillaD: [90, 0, 0], pieD: [-40, 0, 0] },
  { nombre: "Sentada en el piso", altura: -0.62, cadera: [-15, 0, 0], columna: [-6, 0, 0], pecho: [10, 0, 0], cuello: [6, 0, 0],
    hombroI: [35, 0, -22], codoI: [-5, 0, 0], hombroD: [35, 0, 22], codoD: [-5, 0, 0], manoI: [40, 0, 0], manoD: [40, 0, 0],
    piernaI: [-75, 12, -12], rodillaI: [75, 0, 0], piernaD: [-88, -6, 8], rodillaD: [12, 0, 0], pieD: [20, 0, 0] },
  { nombre: "Manos en la cintura", cadera: [0, 6, -6], columna: [0, 0, 4], pecho: [-4, -6, 4], cuello: [0, 0, -4], cabeza: [0, -18, -6],
    claviculaI: [0, 6, -6], claviculaD: [0, 6, 6], hombroI: [10, 0, -42], codoI: [-25, 0, 90], hombroD: [10, 0, 42], codoD: [-25, 0, -90], manoI: [0, 0, 30], manoD: [0, 0, -30],
    piernaI: [-6, 0, -8], rodillaI: [14, 0, 0], piernaD: [0, -10, 8] },
  { nombre: "Señalando", cadera: [0, 10, 5], columna: [0, 8, -3], pecho: [-4, 18, -5], cuello: [0, 10, 0], cabeza: [-6, 12, 6],
    claviculaI: [0, 10, -8], hombroI: [-80, -10, -14], codoI: [8, 0, 0], manoI: [8, 0, 0],
    hombroD: [10, 0, 12], codoD: [-30, 0, 0],
    piernaI: [-12, 0, -6], rodillaI: [8, 0, 0], piernaD: [6, 10, 8], rodillaD: [18, 0, 0], pieD: [8, 0, 0] },
  { nombre: "Inclinada a juntar algo", columna: [35, 0, 0], pecho: [25, 0, 0], cuello: [-15, 0, 0], cabeza: [-30, 0, 0],
    hombroI: [-55, 0, 0], codoI: [-10, 0, 0], hombroD: [-25, 0, 15], codoD: [-40, 0, 0],
    piernaI: [-15, 0, 0], rodillaI: [35, 0, 0], piernaD: [12, 0, 0], rodillaD: [20, 0, 0] },
  { nombre: "Estocada", altura: -0.2, cadera: [0, 10, 0], columna: [-6, -6, 0], pecho: [-6, -10, 0],
    hombroI: [-80, 0, -10], codoI: [-5, 0, 0], hombroD: [45, 0, 12], codoD: [-10, 0, 0],
    piernaI: [-70, 0, 0], rodillaI: [82, 0, 0], piernaD: [35, 0, 0], rodillaD: [15, 0, 0], pieI: [-10, 0, 0], pieD: [40, 0, 0] },
  { nombre: "Patada", cadera: [-10, -10, 0], columna: [-14, 0, 0], pecho: [-6, 18, 0], cabeza: [10, -10, 0],
    hombroI: [-45, 0, -40], codoI: [-60, 0, 0], hombroD: [20, 0, 50], codoD: [-20, 0, 0],
    piernaI: [-95, 0, 0], rodillaI: [12, 0, 0], pieI: [30, 0, 0], piernaD: [5, 0, 0], rodillaD: [14, 0, 0] },
  { nombre: "Mirando para atrás", cadera: [0, -6, 5], columna: [0, 15, -3], pecho: [0, 30, -4], cuello: [0, 22, 0], cabeza: [-5, 28, 5],
    claviculaD: [0, -12, 0], hombroI: [10, 0, -6], hombroD: [-20, 0, 10], codoD: [-50, 0, 0],
    piernaI: [-6, 0, -4], piernaD: [12, 0, 4], rodillaD: [16, 0, 0] },
  { nombre: "Bailando", cadera: [0, -18, 12], columna: [0, 6, -12], pecho: [0, 20, -12], cuello: [0, 0, 6], cabeza: [0, 0, 18],
    claviculaI: [0, 0, -15], hombroI: [0, 0, -120], codoI: [0, 0, -55], hombroD: [-30, 0, 70], codoD: [-75, 0, 0],
    piernaI: [0, 0, -12], rodillaI: [6, 0, 0], piernaD: [-40, 0, 25], rodillaD: [65, 0, 0], pieD: [35, 0, 0] },
  { nombre: "Abrazándose", columna: [10, 0, 0], pecho: [8, 0, 0], cuello: [10, 0, 0], cabeza: [10, 8, 4],
    claviculaI: [0, 15, 0], claviculaD: [0, -15, 0], hombroI: [-75, 0, 12], codoI: [0, 0, 105], hombroD: [-85, 0, -12], codoD: [0, 0, -105],
    piernaI: [0, 0, 4], piernaD: [0, 0, -4], rodillaI: [10, 0, 0] },
  { nombre: "Tirando de algo", altura: -0.08, columna: [-18, 0, 0], pecho: [-6, 0, 0], cuello: [10, 0, 0],
    claviculaI: [0, 15, 0], claviculaD: [0, 15, 0], hombroI: [-62, 0, -4], codoI: [-12, 0, 0], hombroD: [-62, 0, 4], codoD: [-12, 0, 0],
    piernaI: [-45, 0, 0], rodillaI: [32, 0, 0], piernaD: [20, 0, 0], rodillaD: [10, 0, 0] },
  { nombre: "Equilibrio en un pie", cadera: [0, 0, -6], columna: [22, 0, 4], pecho: [6, 0, 0], cuello: [-14, 0, 0], cabeza: [-15, 0, 0],
    hombroI: [0, 0, -82], hombroD: [0, 0, 82], manoI: [0, 0, 15], manoD: [0, 0, -15],
    piernaI: [-2, 0, 0], rodillaI: [6, 0, 0], piernaD: [70, 0, 10], rodillaD: [12, 0, 0], pieD: [40, 0, 0] },
  { nombre: "Pensando", cadera: [0, 0, 6], columna: [4, 0, -4], pecho: [8, 0, -5], cuello: [8, 0, 0], cabeza: [10, 0, 12],
    hombroI: [-20, 0, 18], codoI: [-110, 0, 0], hombroD: [-35, 0, -10], codoD: [-125, 0, 0], manoD: [20, 0, 0],
    piernaI: [0, 0, -5], piernaD: [-12, 10, 6], rodillaD: [18, 0, 0], pieD: [10, 0, 0] },
  { nombre: "Lanzando", cadera: [0, -14, 0], columna: [4, -16, 0], pecho: [-6, -28, 0], cabeza: [0, 30, 0],
    claviculaD: [0, -15, 10], hombroD: [-20, 0, 120], codoD: [-90, 0, 0], hombroI: [-70, 0, -30], codoI: [-20, 0, 0],
    piernaI: [-35, 0, 0], rodillaI: [22, 0, 0], piernaD: [25, 0, 0], rodillaD: [22, 0, 0] },
];
