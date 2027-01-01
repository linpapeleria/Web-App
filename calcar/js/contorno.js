// Convierte una foto en líneas para calcar. Es un filtro clásico de bordes (Canny), sin IA:
// suaviza, busca los cambios de luz, afina cada borde a una sola línea, une los tramos
// y borra las manchitas sueltas.

/**
 * Bordes de una imagen RGBA. detalle va de 0 (solo lo principal) a 100 (mucho detalle).
 * Devuelve una máscara con 1 donde hay línea.
 */
export function bordes(rgba, w, h, detalle = 50) {
  const d = Math.max(0, Math.min(100, detalle)) / 100;
  const n = w * h;

  // 1. gris, con lo transparente como blanco
  const g = new Float32Array(n);
  for (let i = 0, j = 0; j < n; i += 4, j++) {
    const a = rgba[i + 3] / 255;
    g[j] = (0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]) * a + 255 * (1 - a);
  }

  // 2. suavizado gaussiano: con menos detalle, más suave (se ignoran texturas chicas)
  const sigma = 2.6 - d * 1.8;
  const s = desenfocar(g, w, h, sigma);

  // 3. cambios de luz (Sobel)
  const mag = new Float32Array(n), dir = new Uint8Array(n);
  let max = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    const gx = -s[i - w - 1] - 2 * s[i - 1] - s[i + w - 1] + s[i - w + 1] + 2 * s[i + 1] + s[i + w + 1];
    const gy = -s[i - w - 1] - 2 * s[i - w] - s[i - w + 1] + s[i + w - 1] + 2 * s[i + w] + s[i + w + 1];
    const m = Math.hypot(gx, gy);
    mag[i] = m; if (m > max) max = m;
    // dirección en 4 grupos: 0 horizontal, 1 diagonal, 2 vertical, 3 la otra diagonal
    let a = Math.atan2(gy, gx) * 180 / Math.PI; if (a < 0) a += 180;
    dir[i] = a < 22.5 || a >= 157.5 ? 0 : a < 67.5 ? 1 : a < 112.5 ? 2 : 3;
  }
  if (max === 0) return new Uint8Array(n);

  // 4. afinar: queda solo el punto más fuerte de cada borde
  const fino = new Float32Array(n);
  const vec = [[1, 0], [1, 1], [0, 1], [-1, 1]];
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, m = mag[i];
    if (m < max * 0.02) continue;
    const [dx, dy] = vec[dir[i]];
    if (m >= mag[i + dy * w + dx] && m > mag[i - dy * w - dx]) fino[i] = m;
  }

  // 5. umbrales automáticos según la imagen: el fuerte sale de un percentil de los bordes encontrados
  const hist = new Uint32Array(1024);
  let cuenta = 0;
  for (let i = 0; i < n; i++) if (fino[i] > 0) { hist[Math.min(1023, (fino[i] / max * 1023) | 0)]++; cuenta++; }
  const parte = 0.15 + d * 0.65; // qué parte de los bordes candidatos arranca como línea segura
  let acum = 0, k = 1023;
  for (; k > 0; k--) { acum += hist[k]; if (acum >= cuenta * parte) break; }
  // y un cambio de luz claro (en niveles de gris) siempre cuenta, aunque haya bordes mucho más fuertes
  const saltoMinimo = 70 - d * 55, porSalto = (8 * saltoMinimo) / (2.5066 * sigma);
  const alto = Math.max(Math.min(k / 1023 * max, porSalto), max * 0.03), bajo = alto * 0.4;

  // 6. unir: los bordes débiles quedan solo si tocan uno fuerte (líneas continuas, sin ruido)
  const m = new Uint8Array(n), pila = new Int32Array(n);
  let p = 0;
  for (let i = 0; i < n; i++) if (fino[i] >= alto) { m[i] = 1; pila[p++] = i; }
  while (p) {
    const i = pila[--p], x = i % w;
    for (let dy = -w; dy <= w; dy += w) for (let dx = -1; dx <= 1; dx++) {
      if ((x === 0 && dx < 0) || (x === w - 1 && dx > 0)) continue;
      const j = i + dy + dx;
      if (j < 0 || j >= n || m[j] || fino[j] < bajo) continue;
      m[j] = 1; pila[p++] = j;
    }
  }

  // 7. trazos oscuros (como las líneas de un dibujo): se dibujan una sola vez, por el medio,
  // y no como dos bordes a cada lado
  const escala = Math.max(w, h) / 1200;
  const oscuro = trazosOscuros(g, w, h, Math.max(9, Math.round(16 * escala)), 55 - d * 30);
  // solo los trazos finos: lo que sobrevive a achicarse es una mancha grande y se deja como borde
  const ancho = Math.max(5, Math.round(7 * escala));
  const zonaGruesa = dilatar(achicar(oscuro, w, h, ancho), w, h, ancho + 1);
  const fino2 = new Uint8Array(n), marca = new Uint8Array(n), grupo = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    if (!oscuro[i] || marca[i]) continue;
    let t = 0, grueso = 0; p = 0; pila[p++] = i; marca[i] = 1;
    while (p) {
      const a = pila[--p], x = a % w; grupo[t++] = a; if (zonaGruesa[a]) grueso++;
      for (let dy = -w; dy <= w; dy += w) for (let dx = -1; dx <= 1; dx++) {
        if ((x === 0 && dx < 0) || (x === w - 1 && dx > 0)) continue;
        const j = a + dy + dx;
        if (j < 0 || j >= n || !oscuro[j] || marca[j]) continue;
        marca[j] = 1; pila[p++] = j;
      }
    }
    // casi todo fino (una línea de dibujo): se dibuja por el medio, esquinas incluidas
    if (grueso / t < 0.3) for (let q = 0; q < t; q++) fino2[grupo[q]] = 1;
  }
  const cerca = dilatar(fino2, w, h, Math.max(3, Math.round(3 * escala)));
  const medio = afinar(fino2, w, h);
  for (let i = 0; i < n; i++) if (cerca[i]) m[i] = medio[i];

  // 8. borrar manchitas: tramos más cortos que esto no se dibujan
  const minimo = Math.max(4, Math.round(escala * (30 - d * 24)));
  const visto = new Uint8Array(n), tramo = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    if (!m[i] || visto[i]) continue;
    let t = 0; p = 0; pila[p++] = i; visto[i] = 1;
    while (p) {
      const a = pila[--p], x = a % w; tramo[t++] = a;
      for (let dy = -w; dy <= w; dy += w) for (let dx = -1; dx <= 1; dx++) {
        if ((x === 0 && dx < 0) || (x === w - 1 && dx > 0)) continue;
        const j = a + dy + dx;
        if (j < 0 || j >= n || !m[j] || visto[j]) continue;
        visto[j] = 1; pila[p++] = j;
      }
    }
    if (t < minimo) for (let q = 0; q < t; q++) m[tramo[q]] = 0;
  }
  return m;
}

// Píxeles bastante más oscuros que lo que tienen alrededor.
function trazosOscuros(g, w, h, r, umbral) {
  const s = desenfocar(g, w, h, 1);
  const I = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let fila = 0;
    for (let x = 0; x < w; x++) { fila += s[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + fila; }
  }
  const m = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const media = (I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0]) / ((y1 - y0) * (x1 - x0));
      if (media - s[y * w + x] > umbral) m[y * w + x] = 1;
    }
  }
  return m;
}

function dilatar(m, w, h, r) {
  const a = new Uint8Array(w * h), b = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) { let ult = -1e9; for (let x = 0; x < w; x++) { if (m[y * w + x]) ult = x; if (x - ult <= r) a[y * w + x] = 1; } ult = 1e9; for (let x = w - 1; x >= 0; x--) { if (m[y * w + x]) ult = x; if (ult - x <= r) a[y * w + x] = 1; } }
  for (let x = 0; x < w; x++) { let ult = -1e9; for (let y = 0; y < h; y++) { if (a[y * w + x]) ult = y; if (y - ult <= r) b[y * w + x] = 1; } ult = 1e9; for (let y = h - 1; y >= 0; y--) { if (a[y * w + x]) ult = y; if (ult - y <= r) b[y * w + x] = 1; } }
  return b;
}

function achicar(m, w, h, r) {
  const inv = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) inv[i] = m[i] ? 0 : 1;
  const d = dilatar(inv, w, h, r);
  for (let i = 0; i < w * h; i++) d[i] = d[i] ? 0 : 1;
  return d;
}

// Adelgaza una mancha hasta dejar su línea central (Zhang-Suen).
function afinar(src, w, h) {
  const m = Uint8Array.from(src), borrar = [];
  let cambio = true;
  for (let vuelta = 0; cambio && vuelta < 60; vuelta++) {
    cambio = false;
    for (let paso = 0; paso < 2; paso++) {
      borrar.length = 0;
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
        const i = y * w + x; if (!m[i]) continue;
        const p2 = m[i - w], p3 = m[i - w + 1], p4 = m[i + 1], p5 = m[i + w + 1], p6 = m[i + w], p7 = m[i + w - 1], p8 = m[i - 1], p9 = m[i - w - 1];
        const b = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;
        if (b < 2 || b > 6) continue;
        const a = (!p2 && p3) + (!p3 && p4) + (!p4 && p5) + (!p5 && p6) + (!p6 && p7) + (!p7 && p8) + (!p8 && p9) + (!p9 && p2);
        if (a !== 1) continue;
        if (paso === 0 ? (p2 * p4 * p6 || p4 * p6 * p8) : (p2 * p4 * p8 || p2 * p6 * p8)) continue;
        borrar.push(i);
      }
      for (const i of borrar) m[i] = 0;
      if (borrar.length) cambio = true;
    }
  }
  return m;
}

function desenfocar(src, w, h, sigma) {
  const r = Math.max(1, Math.ceil(sigma * 2.5)), k = new Float32Array(r * 2 + 1);
  let suma = 0;
  for (let i = -r; i <= r; i++) { k[i + r] = Math.exp(-(i * i) / (2 * sigma * sigma)); suma += k[i + r]; }
  for (let i = 0; i < k.length; i++) k[i] /= suma;
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let t = 0;
    for (let i = -r; i <= r; i++) t += src[y * w + Math.min(w - 1, Math.max(0, x + i))] * k[i + r];
    tmp[y * w + x] = t;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let t = 0;
    for (let i = -r; i <= r; i++) t += tmp[Math.min(h - 1, Math.max(0, y + i)) * w + x] * k[i + r];
    out[y * w + x] = t;
  }
  return out;
}

/** Pinta la máscara como líneas oscuras de cierto grosor (1 a 5) sobre fondo transparente. */
export function pintar(m, w, h, grosor = 2, rgba = new Uint8ClampedArray(w * h * 4)) {
  const r = Math.max(1, Math.min(5, grosor)) / 2; // radio en px
  const R = Math.ceil(r + 0.5), offs = [];
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    const a = Math.max(0, Math.min(1, r + 0.5 - Math.hypot(dx, dy)));
    if (a > 0) offs.push([dx, dy, a]);
  }
  const alfa = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!m[y * w + x]) continue;
    for (const [dx, dy, a] of offs) {
      const X = x + dx, Y = y + dy;
      if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
      const j = Y * w + X; if (a > alfa[j]) alfa[j] = a;
    }
  }
  for (let j = 0, q = 0; j < w * h; j++, q += 4) {
    if (!alfa[j]) continue;
    rgba[q] = 29; rgba[q + 1] = 26; rgba[q + 2] = 34; rgba[q + 3] = Math.round(alfa[j] * 255);
  }
  return rgba;
}

let guardado = null; // último resultado, para cambiar el grosor sin recalcular los bordes

/** Devuelve un canvas con las líneas de la imagen. */
export function contorno(img, detalle = 50, grosor = 2) {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  const k = Math.min(1, 1200 / Math.max(iw, ih));
  const w = Math.max(3, Math.round(iw * k)), h = Math.max(3, Math.round(ih * k));
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d", { willReadFrequently: true });
  let m;
  if (guardado && guardado.img === img && guardado.detalle === detalle) m = guardado.m;
  else {
    x.drawImage(img, 0, 0, w, h);
    m = bordes(x.getImageData(0, 0, w, h).data, w, h, detalle);
    guardado = { img, detalle, m };
    x.clearRect(0, 0, w, h);
  }
  const out = x.createImageData(w, h);
  pintar(m, w, h, grosor, out.data);
  x.putImageData(out, 0, 0);
  return c;
}
