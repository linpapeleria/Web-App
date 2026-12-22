// Formas en 3D para comparar después de dibujarlas: cubo, caja, cilindro y cono, en perspectiva.

const FORMAS = {
  cubo: { nombre: "un cubo", tam: [1.6, 1.6, 1.6] },
  caja: { nombre: "una caja alargada", fem: true, tam: [2.2, 1, 1.2] },
  cilindro: { nombre: "un cilindro", tam: [1.5, 2, 1.5] },
  cono: { nombre: "un cono", tam: [1.6, 2, 1.6] },
};

/** Una consigna nueva al azar. */
export function consignaNueva(antes) {
  const tipos = Object.keys(FORMAS);
  let forma; do forma = tipos[Math.floor(Math.random() * tipos.length)]; while (antes && forma === antes.forma && Math.random() < 0.7);
  const giro = [15, 30, 45, 60][Math.floor(Math.random() * 4)] * (Math.random() < 0.5 ? -1 : 1);
  const alto = [-25, 15, 25, 40][Math.floor(Math.random() * 4)];
  const acostado = forma !== "cubo" && Math.random() < 0.3;
  return { forma, giro, alto, acostado };
}
export function textoConsigna(c) {
  const f = FORMAS[c.forma];
  const v = f.fem ? "vista" : "visto", vista = c.alto < 0 ? `${v} desde abajo` : c.alto <= 15 ? `${v} un poco desde arriba` : c.alto <= 25 ? `${v} desde arriba` : `${v} bien desde arriba`;
  const o = f.fem ? "a" : "o", hacia = `${Math.abs(c.giro)}° hacia la ${c.giro > 0 ? "derecha" : "izquierda"}`;
  const giro = c.forma === "cilindro" || c.forma === "cono" ? (c.acostado ? `acostado y girado ${hacia}` : "parado") : `girad${o} ${hacia}`;
  return `${f.nombre[0].toUpperCase() + f.nombre.slice(1)} ${giro}, ${vista}.`;
}

/* ---------- geometría ---------- */
const rotY = ([x, y, z], a) => [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)];
const rotX = ([x, y, z], a) => [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
const rotZ = ([x, y, z], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const D = 7; // distancia de la cámara

/** Arma las líneas de la forma: cada una con sus puntos en pantalla y si se ve. */
export function lineasForma(c, giroExtra = 0, altoExtra = 0) {
  const f = FORMAS[c.forma];
  const yaw = (c.giro + giroExtra) * Math.PI / 180, pitch = Math.max(-80, Math.min(80, c.alto + altoExtra)) * Math.PI / 180;
  const tr = (p) => { if (c.acostado) p = rotZ(p, Math.PI / 2); return rotX(rotY(p, yaw), pitch); };
  const trN = tr; // las normales giran igual
  const cam = [0, 0, D];
  const ve = (punto, normal) => dot(trN(normal), sub(cam, tr(punto))) > 1e-9;
  const L = []; // { pts: [[x,y,z]...], ve }
  const [sx, sy, sz] = f.tam.map((v) => v / 2);

  if (c.forma === "cubo" || c.forma === "caja") {
    const V = []; for (const x of [-sx, sx]) for (const y of [-sy, sy]) for (const z of [-sz, sz]) V.push([x, y, z]);
    const caras = [
      { n: [1, 0, 0], v: (p) => p[0] > 0 }, { n: [-1, 0, 0], v: (p) => p[0] < 0 }, { n: [0, 1, 0], v: (p) => p[1] > 0 },
      { n: [0, -1, 0], v: (p) => p[1] < 0 }, { n: [0, 0, 1], v: (p) => p[2] > 0 }, { n: [0, 0, -1], v: (p) => p[2] < 0 },
    ].map((k) => ({ ...k, ve: ve(V.find(k.v), k.n) }));
    for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) {
      const a = V[i], b = V[j], dif = [0, 1, 2].filter((k) => a[k] !== b[k]);
      if (dif.length !== 1) continue;
      const suyas = caras.filter((k) => k.v(a) && k.v(b));
      L.push({ pts: [tr(a), tr(b)], ve: suyas.some((k) => k.ve) });
    }
  } else {
    const N = 72, r = sx, h = sy;
    const ang = (i) => (i / N) * Math.PI * 2;
    const arriba = (i) => [r * Math.cos(ang(i)), h, r * Math.sin(ang(i))];
    const abajo = (i) => [r * Math.cos(ang(i)), -h, r * Math.sin(ang(i))];
    const lado = (i) => { // normal del costado en el medio del tramo i
      const a = ang(i + 0.5);
      if (c.forma === "cilindro") return { p: [r * Math.cos(a), 0, r * Math.sin(a)], n: [Math.cos(a), 0, Math.sin(a)] };
      return { p: [r / 2 * Math.cos(a), 0, r / 2 * Math.sin(a)], n: [2 * h * Math.cos(a), r, 2 * h * Math.sin(a)] };
    };
    const veLado = Array.from({ length: N }, (_, i) => { const k = lado(i); return ve(k.p, k.n); });
    const veArriba = c.forma === "cilindro" && ve([0, h, 0], [0, 1, 0]), veAbajo = ve([0, -h, 0], [0, -1, 0]);
    for (let i = 0; i < N; i++) {
      if (c.forma === "cilindro") L.push({ pts: [tr(arriba(i)), tr(arriba(i + 1))], ve: veArriba || veLado[i], curva: true });
      L.push({ pts: [tr(abajo(i)), tr(abajo(i + 1))], ve: veAbajo || veLado[i], curva: true });
      const sig = (i + 1) % N;
      if (veLado[i] !== veLado[sig]) { // borde de la silueta
        const pie = abajo(i + 1), tope = c.forma === "cilindro" ? arriba(i + 1) : [0, h, 0];
        L.push({ pts: [tr(pie), tr(tope)], ve: true });
      }
    }
    // ejes de ayuda
    L.push({ pts: [tr([0, -h, 0]), tr([0, h, 0])], ve: false, ayuda: true });
  }
  return L;
}

/** Dibuja la forma en un canvas. */
export function dibujarForma(cv, c, giroExtra = 0, altoExtra = 0) {
  const x = cv.getContext("2d"), W = cv.width, H = cv.height, dpr = W / cv.getBoundingClientRect().width || 1;
  x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = "#fff"; x.fillRect(0, 0, W, H);
  const L = lineasForma(c, giroExtra, altoExtra);
  const fz = Math.min(W, H) * 1.45;
  const pr = ([px, py, pz]) => [W / 2 + fz * px / (D - pz), H / 2 - fz * py / (D - pz)];
  x.lineCap = "round"; x.lineJoin = "round";
  for (const pase of ["oculto", "visible"]) for (const l of L) {
    if ((pase === "visible") !== l.ve) continue;
    const [a, b] = l.pts.map(pr);
    x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]);
    if (l.ve) { x.setLineDash([]); x.strokeStyle = "#2F2A36"; x.lineWidth = 2.6 * dpr; }
    else { x.setLineDash(l.curva ? [] : [7 * dpr, 6 * dpr]); x.strokeStyle = l.ayuda ? "#D9CFDD" : "#B79BCB"; x.lineWidth = (l.curva ? 1.4 : 1.6) * dpr; if (l.curva) x.setLineDash([2 * dpr, 3.5 * dpr]); }
    x.stroke();
  }
  x.setLineDash([]);
}
