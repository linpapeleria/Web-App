// Convierte una foto en líneas oscuras sobre fondo transparente, para calcar solo los bordes.
// Es un filtro común (bordes de Sobel), sin IA.

/** Devuelve un canvas con las líneas. detalle va de 0 (pocas líneas) a 100 (muchas). */
export function contorno(img, detalle = 50) {
  const lado = 1400, k = Math.min(1, lado / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
  const w = Math.max(2, Math.round((img.naturalWidth || img.width) * k)), h = Math.max(2, Math.round((img.naturalHeight || img.height) * k));
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(img, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h), p = d.data;

  // gris, tomando lo transparente como blanco
  const g = new Float32Array(w * h);
  for (let i = 0, j = 0; j < g.length; i += 4, j++) {
    const a = p[i + 3] / 255;
    g[j] = (0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2]) * a + 255 * (1 - a);
  }
  // suavizado leve para no marcar el grano
  const s = new Float32Array(w * h);
  for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
    let t = 0, n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const X = xx + dx, Y = yy + dy;
      if (X >= 0 && Y >= 0 && X < w && Y < h) { t += g[Y * w + X]; n++; }
    }
    s[yy * w + xx] = t / n;
  }
  // bordes
  const umbral = 150 - detalle * 1.3; // más detalle, umbral más bajo
  const out = x.createImageData(w, h), o = out.data;
  for (let yy = 1; yy < h - 1; yy++) for (let xx = 1; xx < w - 1; xx++) {
    const i = yy * w + xx;
    const gx = -s[i - w - 1] - 2 * s[i - 1] - s[i + w - 1] + s[i - w + 1] + 2 * s[i + 1] + s[i + w + 1];
    const gy = -s[i - w - 1] - 2 * s[i - w] - s[i - w + 1] + s[i + w - 1] + 2 * s[i + w] + s[i + w + 1];
    const m = Math.sqrt(gx * gx + gy * gy) / 4;
    if (m > umbral) {
      const q = i * 4, a = Math.min(255, (m - umbral) * 6 + 90);
      o[q] = 29; o[q + 1] = 26; o[q + 2] = 34; o[q + 3] = a;
    }
  }
  x.putImageData(out, 0, 0);
  return c;
}
