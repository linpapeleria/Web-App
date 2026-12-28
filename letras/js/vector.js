// Formas vectoriales de cada letra: contornos con curvas (bezier), pasar de imagen a vector y de vector a imagen.
// Unidades: cada letra vive en un cuadro de 1000 × 1000 (y hacia abajo). Línea de base en y = 800.

export const CAJA = 1000;
export const BASE = 800;           // línea de base
export const MAYUS = 100;          // altura de mayúsculas (800 − 700)
export const MINUS = 300;          // altura de minúsculas (800 − 500)

let _id = 0;
export const nuevoId = () => Date.now().toString(36) + (++_id).toString(36) + Math.random().toString(36).slice(2, 5);

/* ---------- contornos ----------
   contorno = [{x, y, ix, iy, ox, oy, punta}]  (cerrado; i = manija de entrada, o = de salida) */

const r2 = (n) => Math.round(n * 100) / 100;

export function contornoAD(c) {
  if (!c.length) return "";
  let d = `M${r2(c[0].x)} ${r2(c[0].y)}`;
  for (let i = 0; i < c.length; i++) {
    const a = c[i], b = c[(i + 1) % c.length];
    if (a.ox === a.x && a.oy === a.y && b.ix === b.x && b.iy === b.y) d += `L${r2(b.x)} ${r2(b.y)}`;
    else d += `C${r2(a.ox)} ${r2(a.oy)} ${r2(b.ix)} ${r2(b.iy)} ${r2(b.x)} ${r2(b.y)}`;
  }
  return d + "Z";
}
export const formaAD = (f) => f.contornos.map(contornoAD).join("");
export const formasAD = (fs) => fs.map(formaAD).join("");

/** Lee un trazado SVG (M L H V C S Q T Z, absolutos y relativos) y lo pasa a contornos. */
export function leerD(d) {
  const t = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g) || [];
  const out = []; let c = null, i = 0, cmd = "", x = 0, y = 0, sx = 0, sy = 0, lc = null;
  const num = () => parseFloat(t[i++]);
  const cerrar = () => { if (c && c.length > 1) { const a = c[0], z = c[c.length - 1]; if (Math.abs(a.x - z.x) < 0.01 && Math.abs(a.y - z.y) < 0.01) { a.ix = z.ix; a.iy = z.iy; c.pop(); } out.push(c); } c = null; };
  const punto = (px, py) => ({ x: px, y: py, ix: px, iy: py, ox: px, oy: py, punta: true });
  while (i < t.length) {
    if (/[a-zA-Z]/.test(t[i])) cmd = t[i++];
    const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase();
    const ax = rel ? x : 0, ay = rel ? y : 0;
    if (C === "Z") { cerrar(); x = sx; y = sy; lc = null; continue; }
    if (C === "M") { cerrar(); x = ax + num(); y = ay + num(); sx = x; sy = y; c = [punto(x, y)]; cmd = rel ? "l" : "L"; lc = null; continue; }
    if (!c) c = [punto(x, y)];
    const ult = c[c.length - 1];
    if (C === "L" || C === "H" || C === "V") {
      if (C === "L") { x = ax + num(); y = ay + num(); } else if (C === "H") x = ax + num(); else y = ay + num();
      c.push(punto(x, y)); lc = null;
    } else if (C === "C" || C === "S") {
      let x1, y1;
      if (C === "C") { x1 = ax + num(); y1 = ay + num(); } else { x1 = lc ? 2 * x - lc[0] : x; y1 = lc ? 2 * y - lc[1] : y; }
      const x2 = ax + num(), y2 = ay + num(); x = ax + num(); y = ay + num();
      ult.ox = x1; ult.oy = y1; const p = punto(x, y); p.ix = x2; p.iy = y2; c.push(p); lc = [x2, y2];
    } else if (C === "Q" || C === "T") {
      let qx, qy;
      if (C === "Q") { qx = ax + num(); qy = ay + num(); } else { qx = lc ? 2 * x - lc[0] : x; qy = lc ? 2 * y - lc[1] : y; }
      const nx = ax + num(), ny = ay + num();
      ult.ox = x + 2 / 3 * (qx - x); ult.oy = y + 2 / 3 * (qy - y);
      const p = punto(nx, ny); p.ix = nx + 2 / 3 * (qx - nx); p.iy = ny + 2 / 3 * (qy - ny); c.push(p);
      x = nx; y = ny; lc = [qx, qy];
    } else { i++; }
  }
  cerrar();
  for (const k of out) for (const p of k) p.punta = !esSuave(p);
  return out;
}
function esSuave(p) {
  const a = Math.atan2(p.y - p.iy, p.x - p.ix), b = Math.atan2(p.oy - p.y, p.ox - p.x);
  if ((p.ix === p.x && p.iy === p.y) || (p.ox === p.x && p.oy === p.y)) return false;
  let d = Math.abs(a - b); if (d > Math.PI) d = 2 * Math.PI - d;
  return d < 0.15;
}

export function copiarFormas(fs) { return JSON.parse(JSON.stringify(fs)); }

export function moverFormas(fs, dx, dy, k = 1, cx = 0, cy = 0) {
  for (const f of fs) for (const c of f.contornos) for (const p of c) {
    for (const [a, b] of [["x", "y"], ["ix", "iy"], ["ox", "oy"]]) { p[a] = cx + (p[a] - cx) * k + dx; p[b] = cy + (p[b] - cy) * k + dy; }
  }
}

function bez(p0, p1, p2, p3, t) { const u = 1 - t; return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3; }
export function puntosContorno(c, pasos = 10) {
  const out = [];
  for (let i = 0; i < c.length; i++) {
    const a = c[i], b = c[(i + 1) % c.length];
    for (let s = 0; s < pasos; s++) { const t = s / pasos; out.push([bez(a.x, a.ox, b.ix, b.x, t), bez(a.y, a.oy, b.iy, b.y, t)]); }
  }
  return out;
}
export function cajaFormas(fs) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const f of fs) for (const c of f.contornos) for (const [x, y] of puntosContorno(c, 8)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x0 === Infinity ? null : { x0, y0, x1, y1 };
}
export function areaContorno(c) {
  const p = puntosContorno(c, 6); let a = 0;
  for (let i = 0; i < p.length; i++) { const [x0, y0] = p[i], [x1, y1] = p[(i + 1) % p.length]; a += x0 * y1 - x1 * y0; }
  return a / 2;
}

/** Parte un tramo (entre el punto i y el siguiente) en t, y agrega un punto nuevo. */
export function partirTramo(c, i, t) {
  const a = c[i], b = c[(i + 1) % c.length];
  const L = (p, q) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  const p0 = [a.x, a.y], p1 = [a.ox, a.oy], p2 = [b.ix, b.iy], p3 = [b.x, b.y];
  const q0 = L(p0, p1), q1 = L(p1, p2), q2 = L(p2, p3), r0 = L(q0, q1), r1 = L(q1, q2), s = L(r0, r1);
  a.ox = q0[0]; a.oy = q0[1]; b.ix = q2[0]; b.iy = q2[1];
  const recto = p1[0] === p0[0] && p1[1] === p0[1] && p2[0] === p3[0] && p2[1] === p3[1];
  const nuevo = recto ? { x: s[0], y: s[1], ix: s[0], iy: s[1], ox: s[0], oy: s[1], punta: true } : { x: s[0], y: s[1], ix: r0[0], iy: r0[1], ox: r1[0], oy: r1[1], punta: false };
  if (recto) { a.ox = a.x; a.oy = a.y; b.ix = b.x; b.iy = b.y; }
  c.splice(i + 1, 0, nuevo);
  return i + 1;
}
/** Busca el tramo más cercano a (x, y). Devuelve {ci, i, t, dist}. */
export function tramoCercano(forma, x, y) {
  let mejor = null;
  forma.contornos.forEach((c, ci) => {
    for (let i = 0; i < c.length; i++) {
      const a = c[i], b = c[(i + 1) % c.length];
      for (let s = 0; s <= 30; s++) {
        const t = s / 30, px = bez(a.x, a.ox, b.ix, b.x, t), py = bez(a.y, a.oy, b.iy, b.y, t);
        const d = Math.hypot(px - x, py - y);
        if (!mejor || d < mejor.dist) mejor = { ci, i, t, dist: d };
      }
    }
  });
  return mejor;
}

/* ---------- de vector a imagen ---------- */

/** Pinta las formas en un lienzo. Región en unidades {x0,y0,x1,y1}, R = píxeles por unidad. */
export function rasterizar(fs, reg, R = 1) {
  const w = Math.max(1, Math.ceil((reg.x1 - reg.x0) * R)), h = Math.max(1, Math.ceil((reg.y1 - reg.y0) * R));
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const ctx = cv.getContext("2d");
  ctx.setTransform(R, 0, 0, R, -reg.x0 * R, -reg.y0 * R);
  ctx.fillStyle = "#000";
  if (fs.length) ctx.fill(new Path2D(formasAD(fs)), "nonzero");
  return cv;
}

/** Del alfa (o del gris) de un lienzo a una grilla de 0/1. */
export function binarioDeLienzo(cv, porAlfa = true, umbral = 128) {
  const { width: w, height: h } = cv;
  const d = cv.getContext("2d").getImageData(0, 0, w, h).data;
  const b = new Uint8Array(w * h);
  if (porAlfa) for (let i = 0; i < w * h; i++) b[i] = d[i * 4 + 3] >= umbral ? 1 : 0;
  else for (let i = 0; i < w * h; i++) b[i] = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) < umbral ? 1 : 0;
  return b;
}

/* ---------- de imagen a vector (sin IA: sigue el borde de los píxeles) ---------- */

/**
 * Sigue el borde de lo pintado y devuelve contornos suaves.
 * bin: Uint8Array w*h (1 = tinta). opciones: { escala, dx, dy, tolerancia, areaMin }
 */
export function trazar(bin, w, h, op = {}) {
  const escala = op.escala ?? 1, dx = op.dx ?? 0, dy = op.dy ?? 0;
  const tol = op.tolerancia ?? 1.1, areaMin = op.areaMin ?? 12;
  const W = w + 1;
  const tinta = (x, y) => x >= 0 && y >= 0 && x < w && y < h && bin[y * w + x] === 1;
  // bordes con la tinta a la derecha: 0 →, 1 ↓, 2 ←, 3 ↑
  const sx = [], sy = [], sd = [];
  const salida = new Map(); // vértice → lista de bordes
  const agregar = (x, y, d) => { const k = sx.length; sx.push(x); sy.push(y); sd.push(d); const v = y * W + x; const l = salida.get(v); if (l) l.push(k); else salida.set(v, [k]); };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (bin[y * w + x] !== 1) continue;
    if (!tinta(x, y - 1)) agregar(x, y, 0);
    if (!tinta(x + 1, y)) agregar(x + 1, y, 1);
    if (!tinta(x, y + 1)) agregar(x + 1, y + 1, 2);
    if (!tinta(x - 1, y)) agregar(x, y + 1, 3);
  }
  const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
  const usado = new Uint8Array(sx.length);
  const contornos = [];
  for (let k0 = 0; k0 < sx.length; k0++) {
    if (usado[k0]) continue;
    const pts = [];
    let k = k0;
    while (!usado[k]) {
      usado[k] = 1;
      const ex = sx[k] + DX[sd[k]], ey = sy[k] + DY[sd[k]];
      pts.push([sx[k] + DX[sd[k]] / 2, sy[k] + DY[sd[k]] / 2]); // punto medio del borde
      const l = salida.get(ey * W + ex);
      if (!l) break;
      let sig = -1;
      if (l.length === 1) sig = l[0];
      else { const der = (sd[k] + 1) % 4; for (const q of l) if (!usado[q] && sd[q] === der) sig = q; if (sig < 0) for (const q of l) if (!usado[q]) sig = q; }
      if (sig < 0) break;
      k = sig;
    }
    if (pts.length < 6) continue;
    // área (en píxeles) para descartar manchitas
    let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; }
    if (Math.abs(a / 2) < areaMin) continue;
    let s = suavizar(pts, 2);
    s = simplificarCerrado(s, tol);
    if (s.length < 3) continue;
    const c = curvas(s).map((p) => ({ x: p.x * escala + dx, y: p.y * escala + dy, ix: p.ix * escala + dx, iy: p.iy * escala + dy, ox: p.ox * escala + dx, oy: p.oy * escala + dy, punta: p.punta }));
    contornos.push(c);
  }
  return contornos;
}

function suavizar(p, veces) {
  for (let v = 0; v < veces; v++) {
    const n = p.length, q = new Array(n);
    for (let i = 0; i < n; i++) { const a = p[(i - 1 + n) % n], b = p[i], c = p[(i + 1) % n]; q[i] = [(a[0] + 2 * b[0] + c[0]) / 4, (a[1] + 2 * b[1] + c[1]) / 4]; }
    p = q;
  }
  return p;
}
function rdp(p, a, b, tol, keep) {
  let max = 0, idx = -1;
  const [x1, y1] = p[a], [x2, y2] = p[b], L = Math.hypot(x2 - x1, y2 - y1) || 1e-9;
  for (let i = a + 1; i < b; i++) {
    const d = Math.abs((y2 - y1) * p[i][0] - (x2 - x1) * p[i][1] + x2 * y1 - y2 * x1) / L;
    if (d > max) { max = d; idx = i; }
  }
  if (max > tol) { keep[idx] = 1; rdp(p, a, idx, tol, keep); rdp(p, idx, b, tol, keep); }
}
function simplificarCerrado(p, tol) {
  const n = p.length;
  // empezar en el punto más lejano del primero, para que el corte no deforme
  let far = 0, fd = 0; for (let i = 1; i < n; i++) { const d = Math.hypot(p[i][0] - p[0][0], p[i][1] - p[0][1]); if (d > fd) { fd = d; far = i; } }
  const keep = new Uint8Array(n); keep[0] = 1; keep[far] = 1;
  rdp(p, 0, far, tol, keep);
  const q = p.slice(far).concat([p[0]]); const k2 = new Uint8Array(q.length); k2[0] = 1; k2[q.length - 1] = 1;
  rdp(q, 0, q.length - 1, tol, k2);
  for (let i = 0; i < q.length; i++) if (k2[i]) keep[(far + i) % n] = 1;
  return p.filter((_, i) => keep[i]);
}
/** De una lista de puntos a puntos con manijas: suave donde dobla poco, punta donde dobla mucho. */
function curvas(p) {
  const n = p.length, out = [];
  for (let i = 0; i < n; i++) {
    const a = p[(i - 1 + n) % n], b = p[i], c = p[(i + 1) % n];
    const v1 = [b[0] - a[0], b[1] - a[1]], v2 = [c[0] - b[0], c[1] - b[1]];
    const l1 = Math.hypot(...v1) || 1e-9, l2 = Math.hypot(...v2) || 1e-9;
    const cos = (v1[0] * v2[0] + v1[1] * v2[1]) / (l1 * l2);
    const punta = cos < 0.45; // dobla más de ~63°
    if (punta) {
      out.push({ x: b[0], y: b[1], ix: b[0] - v1[0] / 3, iy: b[1] - v1[1] / 3, ox: b[0] + v2[0] / 3, oy: b[1] + v2[1] / 3, punta: true });
    } else {
      let tx = c[0] - a[0], ty = c[1] - a[1]; const tl = Math.hypot(tx, ty) || 1e-9; tx /= tl; ty /= tl;
      out.push({ x: b[0], y: b[1], ix: b[0] - tx * l1 / 3, iy: b[1] - ty * l1 / 3, ox: b[0] + tx * l2 / 3, oy: b[1] + ty * l2 / 3, punta: false });
    }
  }
  return out;
}

/** Junta contornos en formas: cada borde de afuera con sus huecos adentro. */
export function agruparEnFormas(contornos) {
  const info = contornos.map((c) => ({ c, a: areaContorno(c), caja: cajaFormas([{ contornos: [c] }]) }));
  // con y hacia abajo, los bordes de afuera dan área positiva (sentido horario en pantalla)
  const afuera = info.filter((i) => i.a > 0).sort((p, q) => Math.abs(p.a) - Math.abs(q.a));
  const huecos = info.filter((i) => i.a <= 0);
  const formas = afuera.map((i) => ({ id: nuevoId(), contornos: [i.c], _i: i }));
  const ctx = document.createElement("canvas").getContext("2d");
  for (const h of huecos) {
    const p = h.c[0];
    const duena = formas.find((f) => { const k = f._i.caja; if (p.x < k.x0 || p.x > k.x1 || p.y < k.y0 || p.y > k.y1) return false; return ctx.isPointInPath(new Path2D(contornoAD(f._i.c)), p.x, p.y); });
    if (duena) duena.contornos.push(h.c);
  }
  for (const f of formas) delete f._i;
  return formas;
}

/** Pasa contornos sueltos (de un SVG o de una forma dibujada) por imagen y los vuelve a trazar limpios. */
export function retrazar(fs, R = 2, tolerancia = 1.1) {
  const k = cajaFormas(fs); if (!k) return [];
  const pad = 4;
  const reg = { x0: Math.floor(k.x0) - pad, y0: Math.floor(k.y0) - pad, x1: Math.ceil(k.x1) + pad, y1: Math.ceil(k.y1) + pad };
  const cv = rasterizar(fs, reg, R);
  const bin = binarioDeLienzo(cv);
  return agruparEnFormas(trazar(bin, cv.width, cv.height, { escala: 1 / R, dx: reg.x0, dy: reg.y0, tolerancia: tolerancia * R / 1.6, areaMin: 10 * R * R }));
}

/* ---------- trazos a mano con presión ---------- */

/** Dibuja un trazo de ancho variable. pts = [{x, y, r}] en las unidades del contexto. */
export function pintarTrazo(ctx, pts) {
  if (!pts.length) return;
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    ctx.moveTo(p.x + p.r, p.y); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    if (i > 0) {
      const q = pts[i - 1], dx = p.x - q.x, dy = p.y - q.y, L = Math.hypot(dx, dy);
      if (L > 0.01) {
        const nx = -dy / L, ny = dx / L;
        // mismo sentido que los círculos, así no se hacen huecos donde se pisan
        ctx.moveTo(q.x - nx * q.r, q.y - ny * q.r); ctx.lineTo(p.x - nx * p.r, p.y - ny * p.r);
        ctx.lineTo(p.x + nx * p.r, p.y + ny * p.r); ctx.lineTo(q.x + nx * q.r, q.y + ny * q.r); ctx.closePath();
      }
    }
  }
  ctx.fill("nonzero");
}
export function cajaTrazo(pts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pts) { x0 = Math.min(x0, p.x - p.r); y0 = Math.min(y0, p.y - p.r); x1 = Math.max(x1, p.x + p.r); y1 = Math.max(y1, p.y + p.r); }
  return { x0, y0, x1, y1 };
}
/** Un trazo a mano pasa a forma vectorial. */
export function trazoAFormas(pts, R = 2) {
  const k = cajaTrazo(pts), pad = 3;
  const reg = { x0: Math.floor(k.x0) - pad, y0: Math.floor(k.y0) - pad, x1: Math.ceil(k.x1) + pad, y1: Math.ceil(k.y1) + pad };
  const w = Math.ceil((reg.x1 - reg.x0) * R), h = Math.ceil((reg.y1 - reg.y0) * R);
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const ctx = cv.getContext("2d"); ctx.setTransform(R, 0, 0, R, -reg.x0 * R, -reg.y0 * R); ctx.fillStyle = "#000";
  pintarTrazo(ctx, pts);
  return agruparEnFormas(trazar(binarioDeLienzo(cv), w, h, { escala: 1 / R, dx: reg.x0, dy: reg.y0, tolerancia: 0.7 * R, areaMin: 6 * R * R }));
}
/** Borra con un trazo: las formas que toca se rehacen sin la parte borrada. */
export function borrarConTrazo(fs, pts, R = 2) {
  const kt = cajaTrazo(pts);
  const toca = [], quedan = [];
  for (const f of fs) { const k = cajaFormas([f]); if (k && !(k.x1 < kt.x0 || k.x0 > kt.x1 || k.y1 < kt.y0 || k.y0 > kt.y1)) toca.push(f); else quedan.push(f); }
  if (!toca.length) return fs;
  const k = cajaFormas(toca), pad = 4;
  const reg = { x0: Math.floor(k.x0) - pad, y0: Math.floor(k.y0) - pad, x1: Math.ceil(k.x1) + pad, y1: Math.ceil(k.y1) + pad };
  const cv = rasterizar(toca, reg, R);
  const ctx = cv.getContext("2d"); ctx.globalCompositeOperation = "destination-out"; pintarTrazo(ctx, pts);
  const nuevas = agruparEnFormas(trazar(binarioDeLienzo(cv), cv.width, cv.height, { escala: 1 / R, dx: reg.x0, dy: reg.y0, tolerancia: 0.7 * R, areaMin: 6 * R * R }));
  return quedan.concat(nuevas);
}

/* ---------- construcción de vectores ---------- */

/** Aplica fn(x, y) → [x, y] a cada punto y manija. */
export function transformarFormas(fs, fn) {
  for (const f of fs) for (const c of f.contornos) for (const p of c) {
    for (const [a, b] of [["x", "y"], ["ix", "iy"], ["ox", "oy"]]) { const [nx, ny] = fn(p[a], p[b]); p[a] = nx; p[b] = ny; }
  }
}
/** Da vuelta el sentido de un contorno (así un espejo no se vuelve hueco). */
export function invertirContorno(c) {
  c.reverse();
  for (const p of c) { [p.ix, p.ox] = [p.ox, p.ix]; [p.iy, p.oy] = [p.oy, p.iy]; }
  return c;
}
export function girarFormas(fs, ang, cx, cy) {
  const co = Math.cos(ang), si = Math.sin(ang);
  transformarFormas(fs, (x, y) => [cx + (x - cx) * co - (y - cy) * si, cy + (x - cx) * si + (y - cy) * co]);
}
export function voltearFormas(fs, horizontal) {
  const k = cajaFormas(fs); if (!k) return;
  const cx = (k.x0 + k.x1) / 2, cy = (k.y0 + k.y1) / 2;
  transformarFormas(fs, (x, y) => horizontal ? [2 * cx - x, y] : [x, 2 * cy - y]);
  for (const f of fs) for (const c of f.contornos) invertirContorno(c);
}
const nodo = (x, y) => ({ x, y, ix: x, iy: y, ox: x, oy: y, punta: true });
/** Forma nueva de un solo contorno, con el sentido de un borde de afuera. */
export function formaDeContorno(c) {
  if (areaContorno(c) < 0) invertirContorno(c);
  return { id: nuevoId(), contornos: [c] };
}
/** Formas base: rect, elipse, triangulo o linea (con grosor g), de a → b. */
export function formaBase(tipo, a, b, g = 60) {
  const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
  if (tipo === "rect") return formaDeContorno([nodo(x0, y0), nodo(x1, y0), nodo(x1, y1), nodo(x0, y1)]);
  if (tipo === "triangulo") return formaDeContorno([nodo((x0 + x1) / 2, y0), nodo(x1, y1), nodo(x0, y1)]);
  if (tipo === "elipse") {
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = (x1 - x0) / 2, ry = (y1 - y0) / 2, k = 0.5523;
    const p = (x, y, hx, hy) => ({ x, y, ix: x - hx, iy: y - hy, ox: x + hx, oy: y + hy, punta: false });
    return formaDeContorno([p(cx, cy - ry, rx * k, 0), p(cx + rx, cy, 0, ry * k), p(cx, cy + ry, -rx * k, 0), p(cx - rx, cy, 0, -ry * k)]);
  }
  // línea: un rectángulo largo con el grosor del lápiz
  const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1, nx = -dy / L * g / 2, ny = dx / L * g / 2;
  return formaDeContorno([nodo(a.x + nx, a.y + ny), nodo(b.x + nx, b.y + ny), nodo(b.x - nx, b.y - ny), nodo(a.x - nx, a.y - ny)]);
}
function rehacerConImagen(fs, pintar, R = 2) {
  const k = cajaFormas(fs); if (!k) return [];
  const pad = 4, reg = { x0: Math.floor(k.x0) - pad, y0: Math.floor(k.y0) - pad, x1: Math.ceil(k.x1) + pad, y1: Math.ceil(k.y1) + pad };
  const cv = rasterizar(fs, reg, R);
  if (pintar) { const ctx = cv.getContext("2d"); pintar(ctx); }
  return agruparEnFormas(trazar(binarioDeLienzo(cv), cv.width, cv.height, { escala: 1 / R, dx: reg.x0, dy: reg.y0, tolerancia: 0.7 * R, areaMin: 6 * R * R }));
}
/** Une varias partes en una sola (donde se pisan, quedan pegadas). */
export const unirFormas = (fs) => rehacerConImagen(fs);
/** Le saca a las partes base la forma de corte. */
export function restarFormas(base, corte) {
  return rehacerConImagen(base, (ctx) => { ctx.globalCompositeOperation = "destination-out"; ctx.fill(new Path2D(formasAD(corte)), "nonzero"); });
}
