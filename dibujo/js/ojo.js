// Entrená el ojo: juegos cortos para medir a ojo. Cada ronda dice cuánto te alejaste.

export const JUEGOS = {
  mitad: { grupo: "medir", nombre: "La mitad", consigna: "Tocá la mitad de la línea.", unidad: "%" },
  tercio: { grupo: "medir", nombre: "Un tercio", consigna: "Tocá un tercio desde el punto.", unidad: "%" },
  largo: { grupo: "medir", nombre: "Mismo largo", consigna: "Arrastrá la punta lila hasta que las dos líneas midan lo mismo.", unidad: "%", listo: true },
  angulo: { grupo: "medir", nombre: "Ángulo de memoria", consigna: "Mirá el ángulo. Cuando se oculte, arrastrá desde el centro para repetirlo.", unidad: "°" },
  proporcion: { grupo: "medir", nombre: "Proporción", consigna: "Arrastrá el borde de abajo hasta que el rectángulo de la derecha tenga la misma forma.", unidad: "%", listo: true },
  centro: { grupo: "medir", nombre: "El centro", consigna: "Llevá el punto al centro exacto del rectángulo.", unidad: "%", listo: true },
  bezier: { grupo: "diseno", nombre: "Curvas Bézier", consigna: "Mové las dos manijas hasta que tu curva quede sobre la lila.", unidad: "%", listo: true },
  espaciado: { grupo: "diseno", nombre: "Espaciado de letras", consigna: "Mové las letras del medio hasta que los espacios se vean parejos.", unidad: "%", listo: true },
  color: { grupo: "diseno", nombre: "Igualar el color", consigna: "Mové las barras hasta que tu color sea igual al de la izquierda.", unidad: "", listo: true },
};
export const GRUPOS_JUEGOS = [["medir", "Medir a ojo"], ["diseno", "Ojo de diseñadora"]];
const PALABRAS = ["DISEÑO", "TRAZO", "PAPEL", "FORMA", "LETRA", "TINTA", "VOLAR", "MIRAR", "ARCO", "LÁPIZ", "AVENA", "TAZA", "VUELTA", "TALLER", "AVIVA", "SALVIA"];
export const RONDAS = 5;

const al = (a, b) => a + Math.random() * (b - a);

/** Juega una partida en un canvas. Llama a alTerminar(errorPromedio). */
export class Partida {
  constructor(cv, juego, op) {
    this.cv = cv; this.x = cv.getContext("2d"); this.juego = juego; this.op = op;
    this.ronda = 0; this.errores = []; this.estado = "jugando";
    this.on = {
      down: (e) => this.down(e), move: (e) => this.move(e), up: (e) => this.up(e),
    };
    cv.addEventListener("pointerdown", this.on.down); cv.addEventListener("pointermove", this.on.move); cv.addEventListener("pointerup", this.on.up);
    this.medir(); this.nueva();
  }
  cerrar() { clearTimeout(this.t); for (const [k, ev] of [["down", "pointerdown"], ["move", "pointermove"], ["up", "pointerup"]]) this.cv.removeEventListener(ev, this.on[k]); }
  medir() {
    const r = this.cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    this.cv.width = Math.round(r.width * dpr); this.cv.height = Math.round(r.height * dpr); this.dpr = dpr;
    this.W = this.cv.width; this.H = this.cv.height;
  }
  pos(e) { const r = this.cv.getBoundingClientRect(); return [(e.clientX - r.left) * this.dpr, (e.clientY - r.top) * this.dpr]; }

  nueva() {
    this.estado = "jugando"; this.resp = null; this.op.alRonda?.(this.ronda + 1);
    const { W, H } = this, m = Math.min(W, H);
    if (this.juego === "mitad" || this.juego === "tercio") {
      const largo = al(0.45, 0.85) * Math.min(W, H * 1.4), ang = al(-0.6, 0.6) + (Math.random() < 0.3 ? Math.PI / 2 : 0);
      const cx = W / 2 + al(-0.08, 0.08) * W, cy = H / 2 + al(-0.08, 0.08) * H;
      const dx = Math.cos(ang) * largo / 2, dy = Math.sin(ang) * largo / 2;
      this.a = [cx - dx, cy - dy]; this.b = [cx + dx, cy + dy];
      if (Math.random() < 0.5) [this.a, this.b] = [this.b, this.a];
    } else if (this.juego === "angulo") {
      let g; do g = al(5, 175); while (Math.abs(g - 90) < 6 || Math.abs(g - 45) < 4 || Math.abs(g - 135) < 4);
      this.ang = (g * Math.PI) / 180; this.c = [W / 2, H * 0.62]; this.r = m * 0.36; this.oculto = false;
      clearTimeout(this.t); this.t = setTimeout(() => { this.oculto = true; this.dibujar(); }, 2200);
    } else if (this.juego === "largo") {
      const L1 = m * al(0.25, 0.4), a1 = al(0, Math.PI);
      this.l1 = L1; this.A = [W * 0.25 - Math.cos(a1) * L1 / 2, H * 0.32 + Math.sin(a1) * L1 / 2]; this.A2 = [this.A[0] + Math.cos(a1) * L1, this.A[1] - Math.sin(a1) * L1];
      let a2; do a2 = al(0, Math.PI * 2); while (Math.abs(Math.sin(a2 - a1)) < 0.35);
      this.dir = [Math.cos(a2), -Math.sin(a2)]; this.B = [W * 0.68 - this.dir[0] * L1 * 0.5, H * 0.62 - this.dir[1] * L1 * 0.5]; this.l2 = L1 * al(0.35, 1.7);
    } else if (this.juego === "centro") {
      const w = W * al(0.35, 0.8), h = H * al(0.3, 0.75);
      this.rc = { x: (W - w) / 2 + al(-0.08, 0.08) * W, y: (H - h) / 2 + al(-0.05, 0.05) * H, w, h };
      this.p = [this.rc.x + w * al(0.1, 0.3), this.rc.y + h * al(0.7, 0.9)];
    } else if (this.juego === "bezier") {
      const x0 = W * 0.12, x3 = W * 0.88, y = () => H * al(0.25, 0.75);
      this.P0 = [x0, y()]; this.P3 = [x3, y()];
      const ry = () => H * al(0.08, 0.92), rx = (a, b) => W * al(a, b);
      this.T1 = [rx(0.15, 0.6), ry()]; this.T2 = [rx(0.4, 0.85), ry()];
      this.U1 = [x0 + (x3 - x0) / 3, this.P0[1] + (this.P3[1] - this.P0[1]) / 3]; this.U2 = [x0 + (x3 - x0) * 2 / 3, this.P0[1] + (this.P3[1] - this.P0[1]) * 2 / 3];
    } else if (this.juego === "espaciado") {
      this.prepararPalabra();
    } else if (this.juego === "color") {
      this.meta = [al(0, 360), al(0.25, 0.85), al(0.3, 0.72)];
      this.tuyo = [al(0, 360), al(0.1, 0.9), al(0.25, 0.8)];
      this.op.alColor?.(this.tuyo);
    } else {
      const k = al(0.4, 2.2); this.k = k;
      const ancho = Math.min(W * 0.36, H * 0.6 / Math.max(1, 1 / k));
      this.r1 = { x: W * 0.06, y: H * 0.12, w: ancho * al(0.6, 1), h: 0 }; this.r1.h = this.r1.w / k;
      if (this.r1.h > H * 0.76) { this.r1.h = H * 0.76; this.r1.w = this.r1.h * k; }
      this.r2 = { x: W * 0.52, y: H * 0.1, w: W * al(0.22, 0.4), h: H * 0.3 };
    }
    this.dibujar();
  }

  dibujar() {
    const x = this.x, { W, H } = this, d = this.dpr;
    x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = "#fff"; x.fillRect(0, 0, W, H);
    x.lineCap = "round"; x.strokeStyle = "#2F2A36"; x.lineWidth = 3 * d;
    const punto = (p, col, r = 7) => { x.fillStyle = col; x.beginPath(); x.arc(p[0], p[1], r * d, 0, Math.PI * 2); x.fill(); };
    if (this.juego === "mitad" || this.juego === "tercio") {
      x.beginPath(); x.moveTo(...this.a); x.lineTo(...this.b); x.stroke();
      if (this.juego === "tercio") punto(this.a, "#2F2A36", 6);
      if (this.resp) {
        const t = this.juego === "mitad" ? 0.5 : 1 / 3, ok = [this.a[0] + (this.b[0] - this.a[0]) * t, this.a[1] + (this.b[1] - this.a[1]) * t];
        punto(ok, "#5E9E6E", 8); punto(this.resp.p, "#9A72B5", 7);
      }
    } else if (this.juego === "angulo") {
      const { c, r } = this;
      x.strokeStyle = "#D9CFDD"; x.lineWidth = 2 * d; x.beginPath(); x.moveTo(c[0] - r * 1.1, c[1]); x.lineTo(c[0] + r * 1.1, c[1]); x.stroke();
      x.strokeStyle = "#2F2A36"; x.lineWidth = 3 * d; x.beginPath(); x.moveTo(c[0], c[1]); x.lineTo(c[0] + r, c[1]); x.stroke();
      const rayo = (a, col) => { x.strokeStyle = col; x.lineWidth = 3 * d; x.beginPath(); x.moveTo(c[0], c[1]); x.lineTo(c[0] + Math.cos(a) * r, c[1] - Math.sin(a) * r); x.stroke(); };
      if (!this.oculto || this.resp?.listo) rayo(this.ang, this.resp?.listo ? "#5E9E6E" : "#2F2A36");
      if (this.resp) rayo(this.resp.a, "#9A72B5");
      punto(c, "#2F2A36", 5);
    } else if (this.juego === "largo") {
      x.beginPath(); x.moveTo(...this.A); x.lineTo(...this.A2); x.stroke();
      const fin = [this.B[0] + this.dir[0] * this.l2, this.B[1] + this.dir[1] * this.l2];
      if (this.resp?.listo) { x.strokeStyle = "#5E9E6E"; x.lineWidth = 7 * d; x.globalAlpha = 0.45; x.beginPath(); x.moveTo(...this.B); x.lineTo(this.B[0] + this.dir[0] * this.l1, this.B[1] + this.dir[1] * this.l1); x.stroke(); x.globalAlpha = 1; }
      x.strokeStyle = "#2F2A36"; x.lineWidth = 3 * d; x.beginPath(); x.moveTo(...this.B); x.lineTo(...fin); x.stroke();
      punto(this.B, "#2F2A36", 4); punto(fin, "#9A72B5", 9);
    } else if (this.juego === "centro") {
      const r = this.rc; x.strokeRect(r.x, r.y, r.w, r.h);
      if (this.resp?.listo) { const c = [r.x + r.w / 2, r.y + r.h / 2]; x.strokeStyle = "#5E9E6E"; x.lineWidth = 2 * d; x.beginPath(); x.moveTo(c[0] - 14 * d, c[1]); x.lineTo(c[0] + 14 * d, c[1]); x.moveTo(c[0], c[1] - 14 * d); x.lineTo(c[0], c[1] + 14 * d); x.stroke(); }
      punto(this.p, "#9A72B5", 8);
    } else if (this.juego === "bezier") {
      const curva = (a, b, c, e, col, ancho, alfa = 1) => { x.globalAlpha = alfa; x.strokeStyle = col; x.lineWidth = ancho; x.beginPath(); x.moveTo(...a); x.bezierCurveTo(...b, ...c, ...e); x.stroke(); x.globalAlpha = 1; };
      curva(this.P0, this.T1, this.T2, this.P3, this.resp?.listo ? "#5E9E6E" : "#9A72B5", 12 * d, 0.35);
      x.strokeStyle = "#C9B3DA"; x.lineWidth = 1.5 * d; x.beginPath(); x.moveTo(...this.P0); x.lineTo(...this.U1); x.moveTo(...this.P3); x.lineTo(...this.U2); x.stroke();
      curva(this.P0, this.U1, this.U2, this.P3, "#2F2A36", 3 * d);
      for (const p of [this.P0, this.P3]) { x.fillStyle = "#2F2A36"; x.fillRect(p[0] - 6 * d, p[1] - 6 * d, 12 * d, 12 * d); }
      for (const p of [this.U1, this.U2]) { x.fillStyle = "#fff"; x.strokeStyle = "#9A72B5"; x.lineWidth = 3 * d; x.beginPath(); x.arc(p[0], p[1], 9 * d, 0, Math.PI * 2); x.fill(); x.stroke(); }
    } else if (this.juego === "espaciado") {
      const pw = this.pal;
      x.fillStyle = "#2F2A36"; x.font = pw.fuente; x.textBaseline = "alphabetic";
      pw.letras.forEach((l, i) => { x.fillStyle = i === 0 || i === pw.letras.length - 1 ? "#2F2A36" : (this.arr === i ? "#9A72B5" : "#4A4350"); x.fillText(l.ch, pw.x0 + this.xs[i], pw.base); });
      if (this.resp?.listo) { x.fillStyle = "#5E9E6E"; pw.letras.forEach((l, i) => x.fillText(l.ch, pw.x0 + pw.sol[i], pw.base2)); x.font = `${14 * d}px DM Sans, sans-serif`; x.fillText("parejo", pw.x0, pw.base2 + 22 * d); }
    } else if (this.juego === "color") {
      const hsl = ([h, s, l]) => `hsl(${h.toFixed(1)}, ${(s * 100).toFixed(1)}%, ${(l * 100).toFixed(1)}%)`;
      const lado = Math.min(W * 0.42, H * 0.8), y = (H - lado) / 2;
      x.fillStyle = hsl(this.meta); x.fillRect(W / 2 - lado - 8 * d, y, lado, lado);
      x.fillStyle = hsl(this.tuyo); x.fillRect(W / 2 + 8 * d, y, lado, lado);
    } else {
      const { r1, r2 } = this;
      x.fillStyle = "#EFE7F4"; x.fillRect(r1.x, r1.y, r1.w, r1.h); x.strokeRect(r1.x, r1.y, r1.w, r1.h);
      x.fillStyle = "#F3D9DF"; x.fillRect(r2.x, r2.y, r2.w, r2.h); x.strokeRect(r2.x, r2.y, r2.w, r2.h);
      x.fillStyle = "#9A72B5"; x.fillRect(r2.x + r2.w / 2 - 22 * d, r2.y + r2.h - 4 * d, 44 * d, 8 * d);
      if (this.resp?.listo) { x.setLineDash([8 * d, 6 * d]); x.strokeStyle = "#5E9E6E"; x.strokeRect(r2.x, r2.y, r2.w, r2.w / this.k); x.setLineDash([]); }
    }
  }

  down(e) {
    if (this.estado !== "jugando") return;
    const p = this.pos(e);
    if (this.juego === "mitad" || this.juego === "tercio") {
      const ab = [this.b[0] - this.a[0], this.b[1] - this.a[1]], L2 = ab[0] ** 2 + ab[1] ** 2;
      const t = Math.max(0, Math.min(1, ((p[0] - this.a[0]) * ab[0] + (p[1] - this.a[1]) * ab[1]) / L2));
      const pp = [this.a[0] + ab[0] * t, this.a[1] + ab[1] * t];
      this.resp = { p: pp }; this.fin(Math.abs(t - (this.juego === "mitad" ? 0.5 : 1 / 3)) * 100);
    } else if (this.juego === "angulo") {
      if (!this.oculto) return;
      this.arrastre = true; this.cv.setPointerCapture(e.pointerId); this.move(e);
    } else if (this.juego === "color") {
      return;
    } else if (this.juego === "largo") {
      this.arrastre = true; this.cv.setPointerCapture(e.pointerId); this.move(e);
    } else if (this.juego === "bezier") {
      const dist = (q) => Math.hypot(q[0] - p[0], q[1] - p[1]);
      this.manija = dist(this.U1) <= dist(this.U2) ? "U1" : "U2"; this.desde = [p[0] - this[this.manija][0], p[1] - this[this.manija][1]];
      this.arrastre = true; this.cv.setPointerCapture(e.pointerId);
    } else if (this.juego === "espaciado") {
      const pw = this.pal; let mejor = null, md = Infinity;
      for (let i = 1; i < pw.letras.length - 1; i++) { const c = pw.x0 + this.xs[i] + pw.letras[i].ancho / 2, dd = Math.abs(c - p[0]); if (dd < md) { md = dd; mejor = i; } }
      this.arr = mejor; this.desde = p[0] - this.xs[mejor]; this.arrastre = true; this.cv.setPointerCapture(e.pointerId); this.dibujar();
    } else if (this.juego === "centro") {
      this.desde = [p[0] - this.p[0], p[1] - this.p[1]]; this.arrastre = true; this.cv.setPointerCapture(e.pointerId);
    } else {
      this.arrastre = true; this.cv.setPointerCapture(e.pointerId); this.move(e);
    }
  }
  move(e) {
    if (!this.arrastre) return;
    const p = this.pos(e);
    if (this.juego === "angulo") { this.resp = { a: Math.atan2(this.c[1] - p[1], p[0] - this.c[0]) }; }
    else if (this.juego === "largo") { this.l2 = Math.max(8 * this.dpr, (p[0] - this.B[0]) * this.dir[0] + (p[1] - this.B[1]) * this.dir[1]); }
    else if (this.juego === "centro") { this.p = [p[0] - this.desde[0], p[1] - this.desde[1]]; }
    else if (this.juego === "bezier") { this[this.manija] = [Math.max(0, Math.min(this.W, p[0] - this.desde[0])), Math.max(0, Math.min(this.H, p[1] - this.desde[1]))]; }
    else if (this.juego === "espaciado") { const i = this.arr, pw = this.pal; const min = this.xs[i - 1] + pw.letras[i - 1].ancho * 0.4, max = this.xs[i + 1] - pw.letras[i].ancho * 0.4; this.xs[i] = Math.max(min, Math.min(max, p[0] - this.desde)); }
    else { this.r2.h = Math.max(10 * this.dpr, Math.min(this.H * 0.86, p[1] - this.r2.y)); this.resp = {}; }
    this.dibujar();
  }
  up() {
    if (!this.arrastre) return; this.arrastre = false;
    if (this.juego === "espaciado") { this.arr = null; this.dibujar(); }
    if (this.juego === "angulo" && this.resp) {
      let dif = Math.abs(this.resp.a - this.ang) * 180 / Math.PI; if (dif > 180) dif = 360 - dif;
      this.resp.listo = true; this.fin(dif);
    }
  }
  /** Para Proporción: el botón Listo. */
  listo() {
    if (!JUEGOS[this.juego].listo || this.estado !== "jugando") return;
    this.resp = { listo: true };
    if (this.juego === "proporcion") { const k2 = this.r2.w / this.r2.h; return this.fin(Math.abs(k2 - this.k) / this.k * 100); }
    if (this.juego === "largo") return this.fin(Math.abs(this.l2 - this.l1) / this.l1 * 100);
    if (this.juego === "centro") { const r = this.rc; return this.fin(Math.hypot(this.p[0] - r.x - r.w / 2, this.p[1] - r.y - r.h / 2) / Math.hypot(r.w, r.h) * 100); }
    if (this.juego === "bezier") return this.fin(distanciaCurvas([this.P0, this.U1, this.U2, this.P3], [this.P0, this.T1, this.T2, this.P3]) / (this.P3[0] - this.P0[0]) * 100);
    if (this.juego === "espaciado") { const a = this.areas(this.xs); return this.fin(desvio(a)); }
    if (this.juego === "color") return this.fin(deltaE(this.meta, this.tuyo));
  }
  /** Para Igualar el color: las barras. */
  setColor(hsl) { this.tuyo = hsl; this.dibujar(); }

  /* ---------- espaciado ---------- */
  prepararPalabra() {
    const d = this.dpr, { W, H } = this;
    const pal = PALABRAS[Math.floor(Math.random() * PALABRAS.length)];
    const fs = Math.min(H * 0.34, W / (pal.length * 0.78));
    const fuente = `600 ${fs}px Fraunces, Georgia, serif`;
    const c = document.createElement("canvas"); c.width = Math.ceil(fs * 1.6); c.height = Math.ceil(fs * 1.5);
    const x = c.getContext("2d", { willReadFrequently: true }); x.font = fuente; x.textBaseline = "alphabetic";
    const base = Math.round(fs * 1.15), cap = x.measureText("H").actualBoundingBoxAscent || fs * 0.7, ox = Math.round(fs * 0.3);
    const y0 = Math.round(base - cap), paso = Math.max(1, Math.round(fs / 60));
    const filas = []; for (let y = y0; y < base; y += paso) filas.push(y);
    const letras = [...pal].map((ch) => {
      x.clearRect(0, 0, c.width, c.height); x.fillStyle = "#000"; x.fillText(ch, ox, base);
      const img = x.getImageData(0, 0, c.width, c.height).data, izq = [], der = [];
      for (const y of filas) {
        let a = -1, b = -1;
        for (let xx = 0; xx < c.width; xx++) if (img[(y * c.width + xx) * 4 + 3] > 100) { if (a < 0) a = xx; b = xx; }
        izq.push(a < 0 ? null : a - ox); der.push(b < 0 ? null : b - ox);
      }
      return { ch, ancho: x.measureText(ch).width, izq, der };
    });
    const natural = []; let acc = 0; for (const l of letras) { natural.push(acc); acc += l.ancho + fs * 0.04; }
    const total = acc - fs * 0.04;
    this.pal = { letras, fuente, fs, tope: fs * 0.22, x0: (W - total) / 2, base: H * 0.46, base2: H * 0.46 + fs * 1.15, sol: null };
    this.pal.sol = this.igualar(natural.slice());
    const sol = this.pal.sol;
    for (let intento = 0; intento < 30; intento++) {
      this.xs = sol.map((v, i) => (i === 0 || i === sol.length - 1 ? v : v + al(-1, 1) * fs * 0.1));
      for (let i = 1; i < this.xs.length - 1; i++) this.xs[i] = Math.max(this.xs[i - 1] + letras[i - 1].ancho * 0.5, Math.min(this.xs[i], this.xs[i + 1] - letras[i].ancho * 0.5));
      if (desvio(this.areas(this.xs)) > 10) break;
    }
  }
  areas(pos) {
    const { letras, tope } = this.pal, out = [];
    for (let i = 0; i < letras.length - 1; i++) {
      const A = letras[i], B = letras[i + 1], raw = A.der.map((r, k) => (r == null || B.izq[k] == null ? null : pos[i + 1] + B.izq[k] - (pos[i] + r)));
      const vals = raw.filter((v) => v != null), mn = vals.length ? Math.min(...vals) : 0;
      out.push(raw.reduce((s, v) => s + (v == null ? mn + tope : Math.min(v, mn + tope)), 0));
    }
    return out;
  }
  igualar(pos) {
    const n = this.pal.letras[0].izq.length;
    for (let it = 0; it < 40; it++) {
      const a = this.areas(pos), m = a.reduce((s, v) => s + v, 0) / a.length;
      let mov = 0; const nuevo = pos.slice();
      for (let i = 0; i < a.length; i++) { mov += (m - a[i]) / n * 0.7; nuevo[i + 1] = pos[i + 1] + mov; }
      const fin = nuevo[nuevo.length - 1] - pos[pos.length - 1];
      pos = nuevo.map((v, i) => v - fin * (i / (nuevo.length - 1)));
    }
    return pos;
  }
  fin(err) {
    this.estado = "viendo"; this.errores.push(err); this.dibujar();
    this.op.alResultado?.(err);
  }
  siguiente() {
    this.ronda++;
    if (this.ronda >= RONDAS) { this.estado = "fin"; const prom = this.errores.reduce((a, b) => a + b, 0) / this.errores.length; this.op.alTerminar?.(prom); return; }
    this.nueva();
  }
}

/* ---------- cuentas ---------- */
function puntoBezier([a, b, c, d], t) { const u = 1 - t; return [0, 1].map((k) => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]); }
/** Distancia promedio entre dos curvas (en los dos sentidos). */
export function distanciaCurvas(c1, c2) {
  const N = 80, p1 = Array.from({ length: N + 1 }, (_, i) => puntoBezier(c1, i / N)), p2 = Array.from({ length: N + 1 }, (_, i) => puntoBezier(c2, i / N));
  const lado = (A, B) => A.reduce((s, p) => s + Math.min(...B.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1]))), 0) / A.length;
  return (lado(p1, p2) + lado(p2, p1)) / 2;
}
export function desvio(a) { const m = a.reduce((s, v) => s + v, 0) / a.length; return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / a.length) / m * 100; }
function hslRgb(h, s, l) { const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return [0, 8, 4].map((n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))); }
function lab([r, g, b]) {
  const lin = (c) => (c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92);
  [r, g, b] = [r, g, b].map(lin);
  const X = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047, Y = r * 0.2126 + g * 0.7152 + b * 0.0722, Z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}
/** Diferencia entre dos colores HSL (ΔE). Menos de 2 casi no se nota. */
export function deltaE(a, b) { const A = lab(hslRgb(...a)), B = lab(hslRgb(...b)); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); }
