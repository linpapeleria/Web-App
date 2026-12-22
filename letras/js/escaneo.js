// Leer una plantilla impresa y dibujada: foto o escaneo → una forma vectorial por cuadro.
import { MARCAS, MARCA, HOJA } from "./plantilla.js";
import { trazar, agruparEnFormas } from "./vector.js";

export async function cargarImagen(file, max = 2600) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => mal(new Error("No se pudo abrir la imagen")); i.src = url; });
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const cv = document.createElement("canvas"); cv.width = Math.round(img.naturalWidth * k); cv.height = Math.round(img.naturalHeight * k);
    const ctx = cv.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, cv.width, cv.height); ctx.drawImage(img, 0, 0, cv.width, cv.height);
    return cv;
  } finally { URL.revokeObjectURL(url); }
}

function grises(cv) {
  const { width: w, height: h } = cv, d = cv.getContext("2d").getImageData(0, 0, w, h).data, g = new Uint8ClampedArray(w * h);
  for (let i = 0; i < w * h; i++) g[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11;
  return g;
}
function otsu(g) {
  const hist = new Array(256).fill(0); for (const v of g) hist[v]++;
  const N = g.length; let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sB = 0, wB = 0, best = 0, thr = 128;
  for (let t = 0; t < 256; t++) { wB += hist[t]; if (!wB) continue; const wF = N - wB; if (!wF) break; sB += t * hist[t]; const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) ** 2; if (v > best) { best = v; thr = t; } }
  return thr;
}

/** Busca las cuatro marcas negras. Devuelve 4 puntos en píxeles de la imagen (o una suposición). */
export function buscarMarcas(cv) {
  const k = Math.min(1, 900 / Math.max(cv.width, cv.height));
  const w = Math.round(cv.width * k), h = Math.round(cv.height * k);
  const c2 = document.createElement("canvas"); c2.width = w; c2.height = h; c2.getContext("2d").drawImage(cv, 0, 0, w, h);
  const g = grises(c2), t = Math.min(otsu(g), 110);
  const lab = new Int32Array(w * h).fill(-1), cands = [];
  const cola = new Int32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (g[i] > t || lab[i] !== -1) continue;
    let n = 0, ini = 0, fin = 0, x0 = w, y0 = h, x1 = 0, y1 = 0, sx = 0, sy = 0;
    cola[fin++] = i; lab[i] = cands.length;
    while (ini < fin) {
      const p = cola[ini++], x = p % w, y = (p / w) | 0; n++; sx += x; sy += y;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (const q of [p - 1, p + 1, p - w, p + w]) { if (q < 0 || q >= w * h) continue; if ((q % w === 0 && p % w === w - 1) || (p % w === 0 && q % w === w - 1)) continue; if (lab[q] === -1 && g[q] <= t) { lab[q] = cands.length; cola[fin++] = q; } }
    }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1, area = w * h;
    const ok = bw / bh > 0.6 && bw / bh < 1.65 && n / (bw * bh) > 0.72 && n > area * 0.00012 && n < area * 0.01;
    cands.push(ok ? { x: sx / n / k, y: sy / n / k, n } : null);
  }
  const buenos = cands.filter(Boolean);
  const esq = [[0, 0], [cv.width, 0], [cv.width, cv.height], [0, cv.height]];
  const usados = new Set(), out = [];
  let hallados = 0;
  for (const [ex, ey] of esq) {
    let mejor = null, md = Infinity;
    for (const c of buenos) { if (usados.has(c)) continue; const d = Math.hypot(c.x - ex, c.y - ey); if (d < md) { md = d; mejor = c; } }
    if (mejor && md < Math.hypot(cv.width, cv.height) * 0.35) { usados.add(mejor); out.push([mejor.x, mejor.y]); hallados++; }
    else out.push([ex + (ex ? -1 : 1) * cv.width * 0.08, ey + (ey ? -1 : 1) * cv.height * 0.06]);
  }
  return { puntos: out, todas: hallados === 4 };
}

/** Homografía de 4 puntos (de → a). */
function homografia(de, a) {
  const A = [], b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = de[i], [u, v] = a[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  // Gauss
  for (let c = 0; c < 8; c++) {
    let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
    for (let r = 0; r < 8; r++) { if (r === c) continue; const f = A[r][c] / A[c][c]; for (let k = c; k < 8; k++) A[r][k] -= f * A[c][k]; b[r] -= f * b[c]; }
  }
  const h = b.map((v, i) => v / A[i][i]);
  return (x, y) => { const z = h[6] * x + h[7] * y + 1; return [(h[0] * x + h[1] * y + h[2]) / z, (h[3] * x + h[4] * y + h[5]) / z]; };
}

/**
 * Lee los cuadros de una hoja. puntos = centros de las marcas en la imagen.
 * Devuelve [{ ch, formas, vista (lienzo chico) }] solo de los cuadros con algo dibujado.
 */
export function leerCuadros(cv, puntos, hoja, N = 420) {
  const H = homografia(MARCAS, puntos);
  const { width: W, height: Hh } = cv, g = grises(cv);
  const muestra = (x, y) => {
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    if (x0 < 0 || y0 < 0 || x0 >= W - 1 || y0 >= Hh - 1) return 255;
    const i = y0 * W + x0;
    return (g[i] * (1 - fx) + g[i + 1] * fx) * (1 - fy) + (g[i + W] * (1 - fx) + g[i + W + 1] * fx) * fy;
  };
  const res = [];
  for (const c of hoja.cuadros) {
    const val = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const [x, y] = H(c.x + (i + 0.5) / N * c.lado, c.y + (j + 0.5) / N * c.lado);
      val[j * N + i] = muestra(x, y);
    }
    // fondo del papel: el gris claro más común del cuadro
    const orden = Float32Array.from(val).sort();
    const fondo = orden[Math.floor(orden.length * 0.8)];
    const umbral = fondo * 0.58;
    const m = Math.round(N * 0.035); // se ignora el borde del cuadro
    const bin = new Uint8Array(N * N); let tinta = 0;
    for (let j = m; j < N - m; j++) for (let i = m; i < N - m; i++) if (val[j * N + i] < umbral) { bin[j * N + i] = 1; tinta++; }
    if (tinta < N * N * 0.0015) continue;
    const esc = 1000 / N;
    const formas = agruparEnFormas(trazar(bin, N, N, { escala: esc, tolerancia: 0.9, areaMin: N * N * 0.00025 }));
    if (!formas.length) continue;
    res.push({ ch: c.ch, formas });
  }
  return res;
}
export { HOJA, MARCA };
