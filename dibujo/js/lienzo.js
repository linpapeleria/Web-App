// Hoja para dibujar con lápiz (presión), mouse o dedo. Nunca muestra una referencia debajo: no se calca.

export class Hoja {
  constructor(cv, op = {}) {
    this.cv = cv; this.ctx = cv.getContext("2d"); this.op = op;
    this.trazos = []; this.deshechos = [];
    this.color = "#2F2A36"; this.grosor = 0.006; this.goma = false; this.presion = true; this.curva = 1; this.conDedo = true;
    this.vioLapiz = false; this.actual = null;
    for (const ev of ["pointerdown", "pointermove", "pointerup", "pointercancel"]) cv.addEventListener(ev, (e) => this[ev](e));
    cv.addEventListener("contextmenu", (e) => e.preventDefault());
    this.ro = new ResizeObserver(() => this.medir()); this.ro.observe(cv.parentElement);
  }
  cerrar() { this.ro.disconnect(); }

  /** La hoja toma el tamaño de su lugar; los trazos se guardan en proporción, así no se deforman. */
  medir() {
    const r = this.cv.parentElement.getBoundingClientRect();
    if (!this.proporcion) this.proporcion = Math.max(0.5, Math.min(2, (r.width - 16) / Math.max(1, r.height - 16)));
    let w = r.width - 16, h = w / this.proporcion;
    if (h > r.height - 16) { h = r.height - 16; w = h * this.proporcion; }
    w = Math.max(60, w); h = Math.max(60, h);
    const dpr = window.devicePixelRatio || 1, k = Math.min(dpr, 2600 / Math.max(w, h));
    this.cv.style.width = w + "px"; this.cv.style.height = h + "px";
    this.cv.width = Math.round(w * k); this.cv.height = Math.round(h * k);
    this.redibujar();
  }
  get lado() { return Math.min(this.cv.width, this.cv.height); }

  /* ---------- presión ---------- */
  aPunto(e) {
    const r = this.cv.getBoundingClientRect();
    let p = 0.5;
    const pr = typeof e.pressure === "number" ? e.pressure : 0;
    if (e.pointerType === "pen") p = pr || 0.5;
    else if (e.pointerType === "mouse" && pr > 0 && Math.abs(pr - 0.5) > 0.001) { p = pr; this.actual && (this.actual.conPresion = true); } // tableta que llega como mouse
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, p];
  }
  ancho(t, p) {
    const base = t.g * this.lado;
    if (!t.pr) return base;
    return base * (0.12 + 0.88 * Math.pow(Math.min(1, Math.max(0.01, p)), t.cu || 1)) * 1.6;
  }

  pointerdown(e) {
    if (e.pointerType === "pen") this.vioLapiz = true;
    if (e.pointerType === "touch" && (this.vioLapiz || !this.conDedo)) return; // la palma no dibuja si hay lápiz
    if (e.button > 0 && e.pointerType === "mouse") return;
    e.preventDefault(); this.cv.setPointerCapture(e.pointerId);
    const goma = this.goma || (e.pointerType === "pen" && (e.button === 5 || (e.buttons & 32) === 32));
    this.actual = { id: e.pointerId, c: goma ? "#FFFFFF" : this.color, g: goma ? this.grosor * 3 : this.grosor, pr: this.presion && !goma, cu: this.curva, pts: [] };
    this.sumar(e); this.op.alTipo?.(e.pointerType);
  }
  pointermove(e) {
    if (!this.actual || e.pointerId !== this.actual.id) return;
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ev of evs.length ? evs : [e]) this.sumar(ev);
  }
  pointerup(e) {
    if (!this.actual || e.pointerId !== this.actual.id) return;
    const t = this.actual; this.actual = null;
    if (t.pts.length === 1) { const [x, y, p] = t.pts[0]; t.pts.push([x + 0.0001, y, p]); this.pintar(t, 0); }
    this.trazos.push(t); this.deshechos = []; this.op.alCambiar?.();
  }
  pointercancel(e) { this.pointerup(e); }

  sumar(e) {
    const t = this.actual, q = this.aPunto(e);
    const u = t.pts[t.pts.length - 1];
    if (u && Math.hypot((q[0] - u[0]) * this.cv.width, (q[1] - u[1]) * this.cv.height) < 1.2) return;
    t.pts.push(q);
    if (t.pts.length > 1) this.pintar(t, t.pts.length - 2);
    this.op.alPresion?.(e.pointerType, q[2]);
  }

  /** Pinta el tramo i → i+1 de un trazo, suavizado. */
  pintar(t, i) {
    const x = this.ctx, W = this.cv.width, H = this.cv.height, P = t.pts;
    const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1];
    const m1 = [(a[0] + b[0]) / 2 * W, (a[1] + b[1]) / 2 * H], m2 = [(b[0] + c[0]) / 2 * W, (b[1] + c[1]) / 2 * H];
    x.strokeStyle = t.c; x.lineCap = "round"; x.lineJoin = "round";
    x.lineWidth = this.ancho(t, (b[2] + c[2]) / 2);
    x.beginPath();
    if (i === 0) { x.moveTo(b[0] * W, b[1] * H); x.lineTo(m2[0], m2[1]); }
    else { x.moveTo(m1[0], m1[1]); x.quadraticCurveTo(b[0] * W, b[1] * H, m2[0], m2[1]); }
    if (i === P.length - 2) x.lineTo(c[0] * W, c[1] * H);
    x.stroke();
  }
  redibujar() {
    const x = this.ctx;
    x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = "#FFFFFF"; x.fillRect(0, 0, this.cv.width, this.cv.height);
    for (const t of this.trazos) for (let i = 0; i < t.pts.length - 1; i++) this.pintar(t, i);
  }

  deshacer() { if (this.trazos.length) { this.deshechos.push(this.trazos.pop()); this.redibujar(); this.op.alCambiar?.(); } }
  rehacer() { if (this.deshechos.length) { this.trazos.push(this.deshechos.pop()); this.redibujar(); this.op.alCambiar?.(); } }
  limpiar() { if (!this.trazos.length) return; this.deshechos = [...this.trazos].reverse(); this.trazos = []; this.redibujar(); this.op.alCambiar?.(); }
  get vacia() { return !this.trazos.length; }

  /** La imagen final, con fondo blanco. */
  imagen() { return new Promise((ok) => this.cv.toBlob(ok, "image/png")); }
}
