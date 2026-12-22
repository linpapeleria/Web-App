// Entrená el ojo: juegos cortos para medir a ojo. Cada ronda dice cuánto te alejaste.

export const JUEGOS = {
  mitad: { nombre: "La mitad", consigna: "Tocá la mitad de la línea.", unidad: "%" },
  tercio: { nombre: "Un tercio", consigna: "Tocá un tercio desde el punto.", unidad: "%" },
  angulo: { nombre: "Ángulo de memoria", consigna: "Mirá el ángulo. Cuando se oculte, arrastrá desde el centro para repetirlo.", unidad: "°" },
  proporcion: { nombre: "Proporción", consigna: "Arrastrá el borde de abajo hasta que el rectángulo de la derecha tenga la misma forma.", unidad: "%" },
};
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
    } else {
      this.arrastre = true; this.cv.setPointerCapture(e.pointerId); this.move(e);
    }
  }
  move(e) {
    if (!this.arrastre) return;
    const p = this.pos(e);
    if (this.juego === "angulo") { this.resp = { a: Math.atan2(this.c[1] - p[1], p[0] - this.c[0]) }; }
    else { this.r2.h = Math.max(10 * this.dpr, Math.min(this.H * 0.86, p[1] - this.r2.y)); this.resp = {}; }
    this.dibujar();
  }
  up() {
    if (!this.arrastre) return; this.arrastre = false;
    if (this.juego === "angulo" && this.resp) {
      let dif = Math.abs(this.resp.a - this.ang) * 180 / Math.PI; if (dif > 180) dif = 360 - dif;
      this.resp.listo = true; this.fin(dif);
    }
  }
  /** Para Proporción: el botón Listo. */
  listo() {
    if (this.juego !== "proporcion" || this.estado !== "jugando") return;
    const k2 = this.r2.w / this.r2.h; this.resp = { listo: true };
    this.fin(Math.abs(k2 - this.k) / this.k * 100);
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
