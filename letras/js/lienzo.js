// La hoja donde se dibuja cada letra: lápiz con presión, borrador, mover y editar puntos.
import { CAJA, BASE, MAYUS, MINUS, formasAD, cajaFormas, copiarFormas, moverFormas, pintarTrazo, trazoAFormas, borrarConTrazo, tramoCercano, partirTramo, retrazar, girarFormas, voltearFormas, formaBase, formaDeContorno, unirFormas, restarFormas } from "./vector.js";

const M = 110; // margen alrededor del cuadro, en unidades
const COL = { papel: "#FFFFFF", fuera: "#F4EFF3", guia: "#B8C6E0", base: "#8FA3C8", tinta: "#2F2A36", fantasma: "rgba(154,114,181,.18)", sel: "#9A72B5", ancho: "rgba(154,114,181,.45)" };

export class Lienzo {
  constructor(cv, op = {}) {
    this.cv = cv; this.ctx = cv.getContext("2d");
    this.op = op;
    this.herr = "lapiz"; this.grosor = 60; this.presion = true; this.curva = 1; this.suavizado = 0.45; this.conDedo = true;
    this.vioLapiz = false; this.tipoForma = "rect"; this.pluma = null; this.varias = false;
    this.sel = []; this.nodo = null;
    this.trazo = null; this.accion = null;
    this.atras = []; this.adelante = [];
    this.cache = null;
    for (const ev of ["pointerdown", "pointermove", "pointerup", "pointercancel"]) cv.addEventListener(ev, (e) => this[ev](e));
    cv.addEventListener("contextmenu", (e) => e.preventDefault());
    new ResizeObserver(() => this.medir()).observe(cv.parentElement);
  }

  abrir(fuente, ch, medidas, hist) {
    this.fuente = fuente; this.ch = ch; this.g = fuente.glifos[ch] ||= { formas: [], izq: 0, der: 0 };
    this.medidas = medidas;
    // lo que se puede deshacer queda guardado por letra mientras la app esté abierta
    this.sel = []; this.nodo = null; this.pluma = null; this.atras = hist?.atras || []; this.adelante = hist?.adelante || [];
    this.invalidar(); this.avisar();
  }
  set fondo(ch) { this._fondo = ch; this.invalidar(); }
  get fondo() { return this._fondo; }

  medir() {
    const pe = this.cv.parentElement, cs = getComputedStyle(pe), caja = pe.getBoundingClientRect();
    const w = caja.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), h = caja.height - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const lado = Math.max(120, Math.floor(Math.min(w, h)));
    const dpr = window.devicePixelRatio || 1;
    this.cv.style.width = this.cv.style.height = lado + "px";
    this.cv.width = this.cv.height = Math.round(lado * dpr);
    this.s = this.cv.width / (CAJA + 2 * M); this.dpr = dpr;
    this.invalidar();
  }
  aUnid(e) { const r = this.cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * this.dpr / this.s - M, y: (e.clientY - r.top) * this.dpr / this.s - M }; }
  tx(ctx = this.ctx) { ctx.setTransform(this.s, 0, 0, this.s, M * this.s, M * this.s); }

  /* ---------- dibujo ---------- */
  invalidar() { this.cache = null; this.dibujar(); }
  pintarBase() {
    const c = document.createElement("canvas"); c.width = this.cv.width; c.height = this.cv.height;
    const x = c.getContext("2d");
    x.fillStyle = COL.fuera; x.fillRect(0, 0, c.width, c.height);
    this.tx(x);
    x.fillStyle = COL.papel; x.fillRect(0, 0, CAJA, CAJA);
    const lw = 1 / this.s * this.dpr;
    if (this.cuadricula) {
      x.strokeStyle = "#E3E9F3"; x.lineWidth = lw;
      for (let i = 100; i < CAJA; i += 100) { x.lineWidth = i === 500 ? lw * 1.8 : lw; x.beginPath(); x.moveTo(i, 0); x.lineTo(i, CAJA); x.moveTo(0, i); x.lineTo(CAJA, i); x.stroke(); }
    }
    if (this.muestra && this.muestra !== "no" && this.ch) {
      // letra de muestra en gris: su altura de mayúscula llega justo a la guía
      const fam = this.muestra === "serif" ? "'Times New Roman', Times, serif" : "Arial, Helvetica, sans-serif";
      x.font = `1000px ${fam}`;
      const cap = x.measureText("H").actualBoundingBoxAscent || 716;
      let tam = 1000 * (BASE - MAYUS) / cap; x.font = `${tam}px ${fam}`;
      const w = x.measureText(this.ch).width; if (w > CAJA * 0.92) { tam *= CAJA * 0.92 / w; x.font = `${tam}px ${fam}`; }
      x.fillStyle = "#E7E3EB"; x.textAlign = "center"; x.textBaseline = "alphabetic";
      x.fillText(this.ch, CAJA / 2, BASE);
    }
    x.lineWidth = lw * 1.2;
    for (const [y, tipo] of [[MAYUS, "g"], [MINUS, "g"], [BASE, "b"]]) {
      x.strokeStyle = tipo === "b" ? COL.base : COL.guia; x.setLineDash(tipo === "b" ? [] : [8, 8]);
      x.beginPath(); x.moveTo(-M, y); x.lineTo(CAJA + M, y); x.stroke();
    }
    x.setLineDash([]); x.strokeStyle = "#D9CFDD"; x.lineWidth = lw; x.strokeRect(0, 0, CAJA, CAJA);
    if (this._fondo && this.fuente.glifos[this._fondo]?.formas?.length) {
      x.fillStyle = COL.fantasma; x.fill(new Path2D(formasAD(this.fuente.glifos[this._fondo].formas)), "nonzero");
    }
    this.cache = c;
  }
  dibujar() {
    if (!this.g || !this.s) return;
    if (!this.cache) this.pintarBase();
    const x = this.ctx;
    x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(this.cache, 0, 0);
    this.tx();
    const px = 1 / this.s * this.dpr;
    // ancho de la letra (lo que ocupa con su espacio a los lados)
    const m = this.medidas?.(this.ch);
    if (m && this.g.formas.length) {
      x.strokeStyle = COL.ancho; x.lineWidth = px; x.setLineDash([3 * px, 4 * px]);
      const izq = m.caja.x0 - (this.fuente.espaciado + (this.g.izq || 0)), der = izq + m.ancho;
      for (const xx of [izq, der]) { x.beginPath(); x.moveTo(xx, -M); x.lineTo(xx, CAJA + M); x.stroke(); }
      x.setLineDash([]);
    }
    x.fillStyle = COL.tinta;
    if (this.g.formas.length) x.fill(new Path2D(formasAD(this.g.formas)), "nonzero");
    if (this.trazo) { x.fillStyle = this.trazo.modo === "borrador" ? "rgba(255,255,255,.85)" : COL.tinta; pintarTrazo(x, this.trazo.pts); }
    if (this.vista) { x.fillStyle = "rgba(47,42,54,.55)"; x.fill(new Path2D(formasAD([this.vista])), "nonzero"); }
    if (this.marco) {
      const m = this.marco; x.strokeStyle = COL.sel; x.lineWidth = px; x.setLineDash([4 * px, 4 * px]); x.fillStyle = "rgba(154,114,181,.08)";
      x.fillRect(Math.min(m.a.x, m.b.x), Math.min(m.a.y, m.b.y), Math.abs(m.b.x - m.a.x), Math.abs(m.b.y - m.a.y));
      x.strokeRect(Math.min(m.a.x, m.b.x), Math.min(m.a.y, m.b.y), Math.abs(m.b.x - m.a.x), Math.abs(m.b.y - m.a.y)); x.setLineDash([]);
    }
    if (this.herr === "mover" && this.sel.length) {
      const k = cajaFormas(this.sel); if (k) {
        x.strokeStyle = COL.sel; x.lineWidth = 1.5 * px; x.setLineDash([6 * px, 5 * px]); x.strokeRect(k.x0, k.y0, k.x1 - k.x0, k.y1 - k.y0); x.setLineDash([]);
        const h = 9 * px; x.fillStyle = "#fff"; x.lineWidth = 2 * px; x.beginPath(); x.rect(k.x1 - h, k.y1 - h, 2 * h, 2 * h); x.fill(); x.stroke();
        // manija para girar, arriba al medio
        const g = this.manijaGiro(k); x.beginPath(); x.moveTo(g.x, k.y0); x.lineTo(g.x, g.y); x.stroke();
        x.beginPath(); x.arc(g.x, g.y, 8 * px, 0, Math.PI * 2); x.fill(); x.stroke();
      }
    }
    if (this.herr === "pluma" && this.pluma?.pts.length) {
      const c = this.pluma.pts;
      x.strokeStyle = COL.sel; x.lineWidth = 2 * px;
      if (c.length > 1) {
        let d = `M${c[0].x} ${c[0].y}`;
        for (let i = 1; i < c.length; i++) d += `C${c[i - 1].ox} ${c[i - 1].oy} ${c[i].ix} ${c[i].iy} ${c[i].x} ${c[i].y}`;
        x.stroke(new Path2D(d));
      }
      c.forEach((n, i) => {
        if (!n.punta) { x.lineWidth = px; x.beginPath(); x.moveTo(n.ix, n.iy); x.lineTo(n.ox, n.oy); x.stroke(); }
        x.fillStyle = i === 0 ? COL.sel : "#fff"; x.lineWidth = 1.5 * px; const r = (i === 0 ? 7 : 5) * px;
        x.beginPath(); x.rect(n.x - r, n.y - r, 2 * r, 2 * r); x.fill(); x.stroke();
      });
    }
    if (this.herr === "puntos" && this.sel[0]) {
      const f = this.sel[0];
      x.strokeStyle = COL.sel; x.lineWidth = 1.5 * px; x.stroke(new Path2D(formasAD([f])));
      f.contornos.forEach((c, ci) => c.forEach((p, i) => {
        const es = this.nodo && this.nodo.ci === ci && this.nodo.i === i;
        if (es) {
          x.strokeStyle = COL.sel; x.lineWidth = px;
          for (const [hx, hy] of [[p.ix, p.iy], [p.ox, p.oy]]) { if (hx === p.x && hy === p.y) continue; x.beginPath(); x.moveTo(p.x, p.y); x.lineTo(hx, hy); x.stroke(); x.fillStyle = COL.sel; x.beginPath(); x.arc(hx, hy, 4.5 * px, 0, Math.PI * 2); x.fill(); }
        }
        x.fillStyle = es ? COL.sel : "#fff"; x.strokeStyle = COL.sel; x.lineWidth = 1.5 * px;
        const r = (es ? 6 : 4.5) * px;
        x.beginPath(); if (p.punta) x.rect(p.x - r, p.y - r, 2 * r, 2 * r); else x.arc(p.x, p.y, r, 0, Math.PI * 2); x.fill(); x.stroke();
      }));
    }
  }

  /* ---------- deshacer ---------- */
  guardarPaso() { this.atras.push(JSON.stringify(this.g.formas)); if (this.atras.length > 80) this.atras.shift(); this.adelante.length = 0; }
  deshacer() {
    if (this.pluma?.pts.length) { this.pluma.pts.pop(); this.dibujar(); this.avisar(); return; }
    if (!this.atras.length) return; this.adelante.push(JSON.stringify(this.g.formas)); this.g.formas = JSON.parse(this.atras.pop()); this.sel = []; this.nodo = null; this.cambio(); }
  rehacer() { if (!this.adelante.length) return; this.atras.push(JSON.stringify(this.g.formas)); this.g.formas = JSON.parse(this.adelante.pop()); this.sel = []; this.nodo = null; this.cambio(); }
  cambio() { this.dibujar(); this.op.alCambiar?.(); this.avisar(); }
  avisar() { this.op.alSeleccion?.({ herr: this.herr, sel: this.sel.length, nodo: this.nodo && this.sel[0]?.contornos[this.nodo.ci]?.[this.nodo.i], pluma: this.pluma?.pts.length || 0, puedeAtras: this.atras.length > 0 || this.pluma?.pts.length > 0, puedeAdelante: this.adelante.length > 0 }); }

  usar(h) { if (this.herr === "pluma" && h !== "pluma") this.cerrarPluma(); this.herr = h; this.vista = null; this.marco = null; if (h !== "puntos") this.nodo = null; if (h === "puntos" && this.sel.length > 1) this.sel = [this.sel[0]]; if (h === "lapiz" || h === "borrador") this.sel = []; this.dibujar(); this.avisar(); }

  /* ---------- puntero ---------- */
  pointerdown(e) {
    if (e.pointerType === "pen") this.vioLapiz = true;
    // la goma del lápiz (en las tabletas que la tienen) borra sin cambiar de herramienta
    const goma = e.pointerType === "pen" && (e.button === 5 || (e.buttons & 32) === 32);
    if (e.button > 0 && !goma) return;
    const dibuja = goma || this.herr === "lapiz" || this.herr === "borrador";
    if (dibuja && e.pointerType === "touch" && (this.vioLapiz || !this.conDedo)) return; // la palma no dibuja si hay lápiz
    if (this.accion || this.trazo) return;
    e.preventDefault(); try { this.cv.setPointerCapture(e.pointerId); } catch {}
    const p = this.aUnid(e);
    this.radioToque = (e.pointerType === "touch" ? 26 : 13) * this.dpr / this.s;
    if (dibuja) { this.trazo = { id: e.pointerId, pts: [], ult: null, pen: e.pointerType === "pen", conPresion: false, modo: goma ? "borrador" : this.herr === "borrador" ? "borrador" : "lapiz" }; this.sumar(e); this.dibujar(); return; }
    if (this.herr === "mover") return this.bajarMover(p, e);
    if (this.herr === "puntos") return this.bajarPuntos(p, e);
    if (this.herr === "pluma") return this.bajarPluma(p, e);
    if (this.herr === "formas") return this.bajarFormas(p, e);
  }
  pointermove(e) {
    if (this.trazo && e.pointerId === this.trazo.id) { const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e]; for (const ev of (evs.length ? evs : [e])) this.sumar(ev); this.dibujar(); return; }
    if (this.accion && e.pointerId === this.accion.id) { this.accion.mover(this.aUnid(e)); this.dibujar(); }
  }
  pointerup(e) {
    if (this.trazo && e.pointerId === this.trazo.id) {
      const t = this.trazo; this.trazo = null;
      if (t.pts.length) {
        this.guardarPaso();
        if (t.modo === "lapiz") this.g.formas.push(...trazoAFormas(t.pts));
        else this.g.formas = borrarConTrazo(this.g.formas, t.pts);
        this.cambio();
      } else this.dibujar();
      return;
    }
    if (this.accion && e.pointerId === this.accion.id) { const a = this.accion; this.accion = null; a.soltar?.(); if (a.movio) { this.op.alCambiar?.(); } this.dibujar(); this.avisar(); }
  }
  pointercancel(e) { if (this.trazo?.id === e.pointerId) { this.trazo = null; this.dibujar(); } if (this.accion?.id === e.pointerId) { this.accion = null; this.vista = null; this.marco = null; this.dibujar(); } }
  /** Si la app se cierra a mitad de un trazo, lo que ya dibujaste queda. */
  terminarTrazo() {
    if (this.pluma?.pts.length >= 3) this.cerrarPluma();
    const t = this.trazo; if (!t) return; this.trazo = null;
    if (t.pts.length) { this.guardarPaso(); if (t.modo === "lapiz") this.g.formas.push(...trazoAFormas(t.pts)); else this.g.formas = borrarConTrazo(this.g.formas, t.pts); this.cambio(); }
  }

  /** Radio del trazo según la presión. Con lápiz (o con una tableta que llega como mouse pero manda presión) cambia; si no, es parejo. */
  radio(t, pr) {
    if (!this.presion || !(t.pen || t.conPresion) || pr == null) return Math.max(1.5, this.grosor / 2);
    const k = 0.1 + 0.9 * Math.pow(Math.min(1, Math.max(0.01, pr)), this.curva || 1);
    return Math.max(1.5, this.grosor / 2 * k);
  }
  sumar(e) {
    const t = this.trazo, p = this.aUnid(e);
    const pr = typeof e.pressure === "number" ? e.pressure : null;
    // algunas tabletas en la compu llegan como mouse: si la presión varía, se usa igual
    if (!t.pen && !t.conPresion && pr != null && pr > 0 && pr !== 0.5 && pr !== 1) {
      t.conPresion = true;
      let r0 = null; for (const q of t.pts) { const r = this.radio(t, q.pr); q.r = r0 == null ? r : r0 + (r - r0) * 0.5; r0 = q.r; } if (t.ult) t.ult.r = r0 ?? t.ult.r;
    }
    this.op.alPresion?.(e.pointerType, pr, t.pen || t.conPresion);
    const r = this.radio(t, pr);
    if (!t.ult) { t.ult = { x: p.x, y: p.y, r, pr }; t.pts.push({ ...t.ult }); return; }
    const k = this.suavizado;
    const n = { x: t.ult.x + (p.x - t.ult.x) * (1 - k), y: t.ult.y + (p.y - t.ult.y) * (1 - k), r: t.ult.r + (r - t.ult.r) * 0.5, pr };
    if (Math.hypot(n.x - t.ult.x, n.y - t.ult.y) < 1.2) { t.ult.r = n.r; return; }
    t.ult = n; t.pts.push({ ...n });
  }

  formaEn(p) {
    const x = this.ctx;
    for (let i = this.g.formas.length - 1; i >= 0; i--) {
      const f = this.g.formas[i];
      x.save(); x.setTransform(1, 0, 0, 1, 0, 0);
      const den = x.isPointInPath(new Path2D(formasAD([f])), p.x, p.y, "nonzero");
      x.restore();
      if (den) return f;
      // tocar cerca del borde también vale
      const tc = tramoCercano(f, p.x, p.y); if (tc && tc.dist < this.radioToque) return f;
    }
    return null;
  }

  manijaGiro(k) { return { x: (k.x0 + k.x1) / 2, y: k.y0 - 34 / this.s * this.dpr }; }
  bajarMover(p, e) {
    const k = this.sel.length && cajaFormas(this.sel);
    if (k) {
      const g = this.manijaGiro(k);
      if (Math.hypot(p.x - g.x, p.y - g.y) < this.radioToque * 1.3) {
        const antes = copiarFormas(this.sel), cx = (k.x0 + k.x1) / 2, cy = (k.y0 + k.y1) / 2, a0 = Math.atan2(p.y - cy, p.x - cx);
        let paso = false;
        this.accion = { id: e.pointerId, mover: (q) => {
          if (!paso) { this.guardarPaso(); paso = true; }
          let a = Math.atan2(q.y - cy, q.x - cx) - a0;
          if (e.shiftKey) a = Math.round(a / (Math.PI / 12)) * (Math.PI / 12); // de a 15°
          const nuevo = copiarFormas(antes); girarFormas(nuevo, a, cx, cy);
          this.sel.forEach((fm, i) => { fm.contornos = nuevo[i].contornos; });
          this.accion.movio = true;
        } };
        return;
      }
    }
    if (k && Math.hypot(p.x - k.x1, p.y - k.y1) < this.radioToque * 1.3) {
      const antes = copiarFormas(this.sel), d0 = Math.hypot(k.x1 - k.x0, k.y1 - k.y0) || 1;
      let paso = false;
      this.accion = { id: e.pointerId, mover: (q) => {
        if (!paso) { this.guardarPaso(); paso = true; }
        const d = Math.hypot(q.x - k.x0, q.y - k.y0), f = Math.max(0.05, d / d0);
        const nuevo = copiarFormas(antes); moverFormas(nuevo, 0, 0, f, k.x0, k.y0);
        this.sel.forEach((fm, i) => { fm.contornos = nuevo[i].contornos; });
        this.accion.movio = true;
      } };
      return;
    }
    const f = this.formaEn(p), sumar = e.shiftKey || this.varias;
    if (!f) {
      // arrastrar sobre lo vacío elige todo lo que toca el recuadro
      if (!sumar) this.sel = [];
      const previas = [...this.sel];
      this.marco = { a: p, b: p };
      this.accion = { id: e.pointerId, mover: (q) => { this.marco.b = q; }, soltar: () => {
        const m = this.marco; this.marco = null;
        const x0 = Math.min(m.a.x, m.b.x), x1 = Math.max(m.a.x, m.b.x), y0 = Math.min(m.a.y, m.b.y), y1 = Math.max(m.a.y, m.b.y);
        if (x1 - x0 < 4 && y1 - y0 < 4) return;
        const dentro = this.g.formas.filter((fm) => { const c = cajaFormas([fm]); return c && !(c.x1 < x0 || c.x0 > x1 || c.y1 < y0 || c.y0 > y1); });
        this.sel = [...new Set(previas.concat(dentro))];
      } };
      this.dibujar(); this.avisar(); return;
    }
    if (sumar) {
      if (this.sel.includes(f)) { this.sel = this.sel.filter((x) => x !== f); this.dibujar(); this.avisar(); return; }
      this.sel = this.sel.concat(f);
    } else if (!this.sel.includes(f)) this.sel = [f];
    let ult = p, paso = false;
    this.accion = { id: e.pointerId, mover: (q) => {
      if (!paso) { this.guardarPaso(); paso = true; }
      moverFormas(this.sel, q.x - ult.x, q.y - ult.y); ult = q; this.accion.movio = true;
    } };
    this.dibujar(); this.avisar();
  }

  bajarPuntos(p, e) {
    const f = this.sel[0], R = this.radioToque;
    if (f) {
      // manijas del punto elegido
      if (this.nodo) {
        const n = f.contornos[this.nodo.ci]?.[this.nodo.i];
        if (n) for (const parte of ["i", "o"]) {
          const hx = n[parte + "x"], hy = n[parte + "y"];
          if ((hx !== n.x || hy !== n.y) && Math.hypot(p.x - hx, p.y - hy) < R) return this.arrastrarNodo(e, f, this.nodo.ci, this.nodo.i, parte);
        }
      }
      // puntos
      let mejor = null, md = R;
      f.contornos.forEach((c, ci) => c.forEach((n, i) => { const d = Math.hypot(p.x - n.x, p.y - n.y); if (d < md) { md = d; mejor = { ci, i }; } }));
      if (mejor) { this.nodo = mejor; return this.arrastrarNodo(e, f, mejor.ci, mejor.i, "p"); }
      // doble toque sobre la línea: punto nuevo
      const tc = tramoCercano(f, p.x, p.y);
      const ahora = performance.now();
      if (tc && tc.dist < R) {
        if (this._toque && ahora - this._toque < 400) {
          this.guardarPaso(); const i = partirTramo(f.contornos[tc.ci], tc.i, tc.t); this.nodo = { ci: tc.ci, i };
          this.cambio(); this._toque = 0; return;
        }
        this._toque = ahora; this.nodo = null; this.dibujar(); this.avisar(); return;
      }
    }
    const otra = this.formaEn(p);
    this.sel = otra ? [otra] : []; this.nodo = null; this.dibujar(); this.avisar();
  }
  arrastrarNodo(e, f, ci, i, parte) {
    const n = f.contornos[ci][i]; let paso = false;
    this.accion = { id: e.pointerId, mover: (q) => {
      if (!paso) { this.guardarPaso(); paso = true; }
      if (parte === "p") { const dx = q.x - n.x, dy = q.y - n.y; n.x += dx; n.y += dy; n.ix += dx; n.iy += dy; n.ox += dx; n.oy += dy; }
      else {
        const otra = parte === "i" ? "o" : "i";
        n[parte + "x"] = q.x; n[parte + "y"] = q.y;
        if (!n.punta) { // la otra manija sigue en línea, con su largo
          const L = Math.hypot(n[otra + "x"] - n.x, n[otra + "y"] - n.y), dx = n.x - q.x, dy = n.y - q.y, l = Math.hypot(dx, dy) || 1;
          if (L > 0.01) { n[otra + "x"] = n.x + dx / l * L; n[otra + "y"] = n.y + dy / l * L; }
        }
      }
      this.accion.movio = true;
    } };
    this.dibujar(); this.avisar();
  }

  /* ---------- botones ---------- */
  borrarSeleccion() { if (!this.sel.length) return; this.guardarPaso(); this.g.formas = this.g.formas.filter((f) => !this.sel.includes(f)); this.sel = []; this.nodo = null; this.cambio(); }
  seleccionarTodo() { if (this.herr !== "mover") this.usar("mover"); this.sel = [...this.g.formas]; this.dibujar(); this.avisar(); }
  quitarPunto() {
    const f = this.sel[0]; if (!f || !this.nodo) return; const c = f.contornos[this.nodo.ci];
    this.guardarPaso();
    if (c.length <= 3) f.contornos.splice(this.nodo.ci, 1); else c.splice(this.nodo.i, 1);
    if (!f.contornos.length) { this.g.formas = this.g.formas.filter((x) => x !== f); this.sel = []; }
    this.nodo = null; this.cambio();
  }
  alternarPunta() {
    const f = this.sel[0]; if (!f || !this.nodo) return; const c = f.contornos[this.nodo.ci], n = c[this.nodo.i];
    this.guardarPaso();
    const a = c[(this.nodo.i - 1 + c.length) % c.length], b = c[(this.nodo.i + 1) % c.length];
    if (n.punta) { // curva: manijas en línea
      let tx = b.x - a.x, ty = b.y - a.y; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
      const l1 = Math.hypot(n.x - a.x, n.y - a.y) / 3, l2 = Math.hypot(b.x - n.x, b.y - n.y) / 3;
      Object.assign(n, { ix: n.x - tx * l1, iy: n.y - ty * l1, ox: n.x + tx * l2, oy: n.y + ty * l2, punta: false });
    } else Object.assign(n, { ix: n.x, iy: n.y, ox: n.x, oy: n.y, punta: true });
    this.cambio();
  }
  /** Rehace la forma elegida (o toda la letra) con menos puntos. */
  menosPuntos() {
    const fs = this.sel.length ? this.sel : this.g.formas; if (!fs.length) return;
    this.guardarPaso();
    const nuevas = retrazar(fs, 1, 2.6);
    this.g.formas = this.g.formas.filter((f) => !fs.includes(f)).concat(nuevas);
    this.sel = this.herr === "puntos" && nuevas[0] ? [nuevas[0]] : (this.herr === "mover" ? nuevas : []); this.nodo = null; this.cambio();
  }
  /** Copia lo elegido (o la letra entera, si no hay nada elegido). */
  copiar() { const fs = this.sel.length ? this.sel : this.g.formas; return fs.length ? copiarFormas(fs) : null; }
  /** Pega en el mismo lugar y deja lo pegado elegido para moverlo. */
  pegar(fs) {
    if (!fs?.length) return; this.guardarPaso();
    const nuevas = copiarFormas(fs); this.g.formas = this.g.formas.concat(nuevas);
    this.herr = "mover"; this.sel = nuevas; this.nodo = null; this.cambio();
  }
  /* ---------- pluma: tocá para poner puntos, arrastrá para hacer curva ---------- */
  bajarPluma(p, e) {
    const pl = this.pluma ||= { pts: [] };
    const R = this.radioToque;
    if (pl.pts.length >= 3 && Math.hypot(p.x - pl.pts[0].x, p.y - pl.pts[0].y) < R) { this.cerrarPluma(); return; }
    const n = { x: p.x, y: p.y, ix: p.x, iy: p.y, ox: p.x, oy: p.y, punta: true };
    pl.pts.push(n);
    this.accion = { id: e.pointerId, mover: (q) => {
      if (Math.hypot(q.x - n.x, q.y - n.y) < R * 0.4) { Object.assign(n, { ix: n.x, iy: n.y, ox: n.x, oy: n.y, punta: true }); return; }
      Object.assign(n, { ox: q.x, oy: q.y, ix: 2 * n.x - q.x, iy: 2 * n.y - q.y, punta: false });
    } };
    this.dibujar(); this.avisar();
  }
  cerrarPluma() {
    const pl = this.pluma; this.pluma = null;
    if (!pl || pl.pts.length < 3) { this.dibujar(); this.avisar(); return; }
    this.guardarPaso(); const f = formaDeContorno(pl.pts); this.g.formas.push(f); this.cambio();
  }
  cancelarPluma() { this.pluma = null; this.dibujar(); this.avisar(); }

  /* ---------- formas base ---------- */
  bajarFormas(p, e) {
    const a = p; let fin = null;
    this.accion = { id: e.pointerId, mover: (q) => {
      let b = q;
      if (e.shiftKey && this.tipoForma !== "linea") { const l = Math.max(Math.abs(q.x - a.x), Math.abs(q.y - a.y)); b = { x: a.x + Math.sign(q.x - a.x || 1) * l, y: a.y + Math.sign(q.y - a.y || 1) * l }; }
      this.vista = formaBase(this.tipoForma, a, b, this.grosor); fin = b;
    }, soltar: () => {
      const f = this.vista, b = fin; this.vista = null;
      if (!f || !b || Math.hypot(b.x - a.x, b.y - a.y) < 8) return;
      this.guardarPaso(); this.g.formas.push(f); this.cambio();
    } };
  }

  /* ---------- con lo elegido ---------- */
  cortar() { const c = this.copiar(); if (c) { if (this.sel.length) this.borrarSeleccion(); else this.borrarTodo(); } return c; }
  duplicar() {
    if (!this.sel.length) return; this.guardarPaso();
    const nuevas = copiarFormas(this.sel); moverFormas(nuevas, 40, 40);
    this.g.formas = this.g.formas.concat(nuevas); this.sel = nuevas; this.cambio();
  }
  voltear(horizontal) { if (!this.sel.length) return; this.guardarPaso(); voltearFormas(this.sel, horizontal); this.cambio(); }
  girar90() { const k = cajaFormas(this.sel); if (!k) return; this.guardarPaso(); girarFormas(this.sel, Math.PI / 2, (k.x0 + k.x1) / 2, (k.y0 + k.y1) / 2); this.cambio(); }
  unir() {
    if (this.sel.length < 2) return; this.guardarPaso();
    const nuevas = unirFormas(this.sel);
    this.g.formas = this.g.formas.filter((f) => !this.sel.includes(f)).concat(nuevas); this.sel = nuevas; this.cambio();
  }
  /** La última parte elegida recorta a las otras. */
  restar() {
    if (this.sel.length < 2) return; this.guardarPaso();
    const corte = this.sel[this.sel.length - 1], base = this.sel.slice(0, -1);
    const nuevas = restarFormas(base, [corte]);
    this.g.formas = this.g.formas.filter((f) => !this.sel.includes(f)).concat(nuevas); this.sel = nuevas; this.cambio();
  }
  borrarTodo() { if (!this.g.formas.length) return; this.guardarPaso(); this.g.formas = []; this.sel = []; this.nodo = null; this.cambio(); }
  ponerFormas(fs, reemplazar = true) { this.guardarPaso(); this.g.formas = reemplazar ? fs : this.g.formas.concat(fs); this.sel = []; this.nodo = null; this.cambio(); }
}
