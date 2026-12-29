// Fotogramas clave, animaciones en bucle, curvas de velocidad y transiciones.
export const PROPS = ["x", "y", "escala", "rot", "opac"];

export const CURVAS_CLAVE = { suave: "Suave", lineal: "Lineal", entrar: "Acelera", salir: "Frena", rebote: "Rebote", salto: "Salto" };
function suavizar(tipo, u) {
  switch (tipo) {
    case "lineal": return u;
    case "entrar": return u * u * u;
    case "salir": return 1 - Math.pow(1 - u, 3);
    case "rebote": { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2); }
    case "salto": return u < 1 ? 0 : 1;
    default: return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; // suave
  }
}
/** Valores de x, y, escala, giro y opacidad en el momento lt del clip. */
export function valoresClave(c, lt) {
  const ks = c.claves;
  if (!ks?.length) return null;
  if (lt <= ks[0].t) return ks[0];
  const u = ks[ks.length - 1];
  if (lt >= u.t) return u;
  let i = 0; while (ks[i + 1].t < lt) i++;
  const a = ks[i], b = ks[i + 1];
  const k = suavizar(a.curva, (lt - a.t) / Math.max(1e-6, b.t - a.t));
  const r = {};
  for (const p of PROPS) r[p] = a[p] + (b[p] - a[p]) * k;
  return r;
}
/** El clip con sus fotogramas clave aplicados (o el mismo clip si no tiene). */
export function enMomento(c, lt) {
  const v = valoresClave(c, lt);
  return v ? { ...c, x: v.x, y: v.y, escala: v.escala, rot: v.rot, opac: v.opac } : c;
}
/** Pone (o actualiza) un fotograma clave en lt con los valores actuales del clip. */
export function fijarClave(c, lt, curva) {
  lt = Math.max(0, Math.min(c.dur, +lt.toFixed(3)));
  c.claves = c.claves || [];
  let k = c.claves.find(x => Math.abs(x.t - lt) < 1 / 60);
  if (!k) { k = { t: lt, curva: curva || "suave" }; c.claves.push(k); c.claves.sort((a, b) => a.t - b.t); }
  for (const p of PROPS) k[p] = c[p] ?? (p === "opac" || p === "escala" ? 1 : 0);
  if (curva) k.curva = curva;
  return k;
}
export const claveEn = (c, lt) => c.claves?.find(x => Math.abs(x.t - lt) < 1 / 60) || null;

/* ---------- animaciones en bucle (CapCut: "Combo") ---------- */
export const BUCLES = { "": "Ninguna", latido: "Latido", flotar: "Flotar", balanceo: "Balanceo", temblor: "Temblor", girar: "Girar sin parar", parpadeo: "Parpadeo", pulso: "Pulso de zoom", saltito: "Saltitos" };
function ruido(n) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }
export function bucle(tipo, lt, vel = 1) {
  const r = { esc: 1, dx: 0, dy: 0, rot: 0, opac: 1 };
  if (!tipo) return r;
  const f = lt * vel, P2 = Math.PI * 2;
  switch (tipo) {
    case "latido": { const u = f % 1; r.esc = 1 + 0.08 * Math.max(0, Math.sin(u * P2 * 2)) * (u < 0.5 ? 1 : 0); break; }
    case "flotar": r.dy = Math.sin(f * P2 * 0.5) * 0.015; break;
    case "balanceo": r.rot = Math.sin(f * P2 * 0.7) * 0.09; break;
    case "temblor": { const n = Math.floor(lt * 30); r.dx = (ruido(n) - 0.5) * 0.012 * vel; r.dy = (ruido(n + 99) - 0.5) * 0.012 * vel; break; }
    case "girar": r.rot = f * P2 * 0.25; break;
    case "parpadeo": r.opac = 0.35 + 0.65 * (0.5 + 0.5 * Math.cos(f * P2)); break;
    case "pulso": r.esc = 1 + 0.06 * (0.5 - 0.5 * Math.cos(f * P2)); break;
    case "saltito": r.dy = -Math.abs(Math.sin(f * Math.PI * 1.5)) * 0.02; break;
  }
  return r;
}

/* ---------- sacudida suave (After: wiggle) ---------- */
function ruidoSuave(t, semilla) {
  const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f);
  return ruido(i + semilla) * (1 - u) + ruido(i + 1 + semilla) * u;
}
/** s: { fuerza 0..1, vel (veces por segundo), giro, zoom }. */
export function sacudida(s, lt) {
  const r = { esc: 1, dx: 0, dy: 0, rot: 0, opac: 1 };
  if (!s?.fuerza) return r;
  const t = lt * (s.vel || 3), k = s.fuerza;
  r.dx = (ruidoSuave(t, 11) - 0.5) * 0.08 * k;
  r.dy = (ruidoSuave(t, 57) - 0.5) * 0.08 * k;
  if (s.giro) r.rot = (ruidoSuave(t, 93) - 0.5) * 0.16 * k;
  if (s.zoom) r.esc = 1 + ruidoSuave(t, 131) * 0.12 * k;
  return r;
}

/* ---------- cámara 2.5D (parallax) ---------- */
export const CAMARAS = { "": "Quieta", acercar: "Acercarse", alejar: "Alejarse", izquierda: "Ir a la izquierda", derecha: "Ir a la derecha", subir: "Subir", bajar: "Bajar", flotar: "Flotar", orbita: "Rodear" };
/** Movimiento de la cámara en el momento t (u = t / duración). */
export function camara(cam, t, dur) {
  const r = { dx: 0, dy: 0, esc: 0 };
  if (!cam?.tipo) return r;
  const u = Math.max(0, Math.min(1, t / Math.max(0.1, dur))), k = cam.fuerza ?? 0.5, e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
  switch (cam.tipo) {
    case "acercar": r.esc = 0.18 * k * e; break;
    case "alejar": r.esc = 0.18 * k * (1 - e); break;
    case "izquierda": r.dx = 0.08 * k * (0.5 - e); r.esc = 0.06 * k; break;
    case "derecha": r.dx = -0.08 * k * (0.5 - e); r.esc = 0.06 * k; break;
    case "subir": r.dy = 0.08 * k * (0.5 - e); r.esc = 0.06 * k; break;
    case "bajar": r.dy = -0.08 * k * (0.5 - e); r.esc = 0.06 * k; break;
    case "flotar": r.dx = Math.sin(t * 0.7) * 0.025 * k; r.dy = Math.cos(t * 0.55) * 0.018 * k; r.esc = 0.05 * k; break;
    case "orbita": r.dx = Math.sin(t * 0.9) * 0.05 * k; r.esc = 0.07 * k + Math.cos(t * 0.9) * 0.03 * k; break;
  }
  return r;
}
/** El clip movido por la cámara, según su profundidad (-1 fondo … 1 frente). */
export function conCamara(c, cam) {
  if (!cam || (!cam.dx && !cam.dy && !cam.esc)) return c;
  const k = 1 + (c.profundidad || 0), z = 1 + cam.esc * k;
  return { ...c, x: 0.5 + (c.x - 0.5) * z + cam.dx * k, y: 0.5 + (c.y - 0.5) * z + cam.dy * k, escala: (c.escala ?? 1) * z };
}

/* ---------- curvas de velocidad (rampas) ---------- */
export const RAMPAS = {
  "": { nombre: "Constante", p: [1, 1] },
  heroe: { nombre: "Héroe", p: [1.6, 1.6, 0.25, 0.25, 1.6, 1.6] },
  bala: { nombre: "Bala", p: [2.2, 0.2, 0.2, 2.2] },
  montaje: { nombre: "Montaje", p: [1, 2.5, 0.5, 2.5, 1] },
  saltar: { nombre: "Saltar", p: [0.6, 0.6, 3, 3, 0.6, 0.6] },
  flashEntra: { nombre: "Entra rápido", p: [3, 2, 1, 0.8, 0.8] },
  flashSale: { nombre: "Sale rápido", p: [0.8, 0.8, 1, 2, 3] },
  acelerar: { nombre: "Acelerar", p: [0.4, 1, 2.5] },
  frenar: { nombre: "Frenar", p: [2.5, 1, 0.4] },
};
const cacheRampa = new Map();
function tablaRampa(id) {
  if (cacheRampa.has(id)) return cacheRampa.get(id);
  const pts = (RAMPAS[id] || RAMPAS[""]).p, N = 200, acum = new Float64Array(N + 1);
  const vel = (u) => { const x = u * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(x)); return pts[i] + (pts[i + 1] - pts[i]) * (x - i); };
  for (let i = 1; i <= N; i++) acum[i] = acum[i - 1] + (vel((i - 0.5) / N)) / N;
  const tot = acum[N]; for (let i = 0; i <= N; i++) acum[i] /= tot;
  const t = { acum, vel: (u) => vel(u) / tot };
  cacheRampa.set(id, t); return t;
}
/** Segundo del archivo que se ve en el momento lt del clip. */
export function tiempoFuente(c, lt) {
  lt = Math.max(0, Math.min(c.dur, lt));
  if (c.invertir) lt = Math.max(0, c.dur - lt - 1 / 60); // al revés
  if (!c.rampa) return (c.entrada || 0) + lt * (c.vel || 1);
  const { acum } = tablaRampa(c.rampa), N = acum.length - 1, x = lt / Math.max(1e-6, c.dur) * N, i = Math.min(N - 1, Math.floor(x));
  const g = acum[i] + (acum[i + 1] - acum[i]) * (x - i);
  return (c.entrada || 0) + g * c.dur * (c.vel || 1);
}
/** Velocidad del archivo en el momento lt (para la vista previa). */
export function velEn(c, lt) {
  if (!c.rampa) return c.vel || 1;
  return (c.vel || 1) * tablaRampa(c.rampa).vel(Math.max(0, Math.min(1, lt / Math.max(1e-6, c.dur))));
}

/* ---------- transiciones ---------- */
export const TRANSICIONES = { "": "Ninguna", fundido: "Fundido", negro: "Por negro", blanco: "Destello blanco", deslizarIzq: "Deslizar ←", deslizarArriba: "Deslizar ↑", empujar: "Empujar", zoom: "Zoom", zoomAfuera: "Zoom afuera", barrido: "Barrido", circulo: "Círculo", desenfoque: "Desenfoque", girar: "Giro", persiana: "Persianas" };
/** Las transiciones activas de una pista: [{ a, b, p, c, ini, fin }]. */
export function transiciones(pista) {
  const out = [];
  if (pista.tipo !== "visual") return out;
  const cs = pista.clips.filter(c => c.tipo === "video" || c.tipo === "imagen");
  for (const c of cs) {
    if (!c.trans?.tipo) continue;
    const p = cs.find(x => x !== c && Math.abs(x.ini + x.dur - c.ini) < 0.05);
    if (!p) continue;
    const d = Math.min(c.trans.dur || 0.5, p.dur, c.dur);
    out.push({ p, c, tipo: c.trans.tipo, ini: c.ini - d / 2, fin: c.ini + d / 2 });
  }
  return out;
}
/** Para la vista previa y exportar: clips que se ven en t aunque estén quietos por una transición. Devuelve [{c, lt}]. */
export function congeladosEn(proyecto, t) {
  const out = [];
  for (const pi of proyecto.pistas) for (const tr of transiciones(pi)) {
    if (t < tr.ini || t >= tr.fin) continue;
    if (t < tr.c.ini) out.push({ c: tr.c, lt: 0 });
    else out.push({ c: tr.p, lt: tr.p.dur - 0.001 });
  }
  return out;
}

/* ---------- máscaras ---------- */
export const MASCARAS = { "": "Ninguna", rect: "Rectángulo", ovalo: "Círculo", estrella: "Estrella", corazon: "Corazón", lineal: "Lineal", espejo: "Franja" };
/** Dibuja la forma de la máscara (en blanco) en un lienzo de w×h. */
export function formaMascara(g, w, h, m) {
  const cx = (0.5 + (m.x || 0)) * w, cy = (0.5 + (m.y || 0)) * h, mw = (m.ancho ?? 0.7) * w, mh = (m.alto ?? 0.7) * h;
  g.save(); g.translate(cx, cy); g.rotate((m.rot || 0) * Math.PI / 180); g.fillStyle = "#fff"; g.beginPath();
  switch (m.forma) {
    case "ovalo": g.ellipse(0, 0, mw / 2, mh / 2, 0, 0, Math.PI * 2); break;
    case "estrella": for (let i = 0; i < 10; i++) { const r = (i % 2 ? 0.42 : 1) * Math.min(mw, mh) / 2, a = -Math.PI / 2 + i * Math.PI / 5; g[i ? "lineTo" : "moveTo"](Math.cos(a) * r * mw / Math.min(mw, mh), Math.sin(a) * r * mh / Math.min(mw, mh)); } g.closePath(); break;
    case "corazon": g.scale(mw / 2, mh / 2); g.moveTo(0, 0.85); g.bezierCurveTo(-1.4, -0.1, -0.6, -1.1, 0, -0.45); g.bezierCurveTo(0.6, -1.1, 1.4, -0.1, 0, 0.85); break;
    case "lineal": g.rect(-w * 2, -h * 2, w * 4, h * 2); break; // la mitad de arriba de la línea
    case "espejo": g.rect(-w * 2, -mh / 2, w * 4, mh); break;
    default: g.rect(-mw / 2, -mh / 2, mw, mh);
  }
  g.fill(); g.restore();
}
