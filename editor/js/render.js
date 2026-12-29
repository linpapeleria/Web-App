// Dibuja un cuadro del video en un momento dado: clips, textos y subtítulos.
import * as M from "./medios.js";
import * as L from "./letras.js";
import * as MV from "./movimiento.js";
import * as C from "./color.js";
import * as LT from "./lottie.js";
import { duracionTotal as duracionDe } from "./proyecto.js";

export const PRESETS = {
  "": { nombre: "Ninguno" },
  calido: { nombre: "Cálido", temperatura: 0.45, saturacion: 0.1, brillo: 0.03 },
  frio: { nombre: "Frío", temperatura: -0.45, saturacion: -0.05 },
  vintage: { nombre: "Vintage", sepia: 0.35, contraste: -0.1, saturacion: -0.2, vineta: 0.5, grano: 0.25 },
  bn: { nombre: "Blanco y negro", saturacion: -1, contraste: 0.15 },
  contraste: { nombre: "Intenso", contraste: 0.3, saturacion: 0.25 },
  suave: { nombre: "Suave", contraste: -0.15, brillo: 0.06, saturacion: -0.1 },
  pastel: { nombre: "Pastel", brillo: 0.1, contraste: -0.2, saturacion: -0.25, temperatura: 0.1 },
  cine: { nombre: "Cine", contraste: 0.2, saturacion: -0.1, temperatura: 0.15, vineta: 0.45 },
  noche: { nombre: "Noche", brillo: -0.12, temperatura: -0.35, saturacion: -0.2, vineta: 0.4 },
  retro: { nombre: "Retro", sepia: 0.2, temperatura: 0.25, contraste: 0.1, grano: 0.35, vineta: 0.3 },
  vivo: { nombre: "Vivo", saturacion: 0.5, contraste: 0.1, brillo: 0.03 },
};
export const FUSIONES = { "": ["Normal", "source-over"], pantalla: ["Pantalla (saca el negro)", "screen"], sumar: ["Sumar luz", "lighter"], multiplicar: ["Multiplicar (saca el blanco)", "multiply"], superponer: ["Superponer", "overlay"], luzSuave: ["Luz suave", "soft-light"], aclarar: ["Aclarar", "lighten"], oscurecer: ["Oscurecer", "darken"], sobreexponer: ["Sobreexponer", "color-dodge"], diferencia: ["Diferencia", "difference"], color: ["Color", "color"] };
export const ANIM_TEXTO = { "": "Ninguna", aparecer: "Aparecer", subir: "Subir", bajar: "Bajar", pop: "Pop", rebote: "Rebote", caer: "Caer", girar: "Girar", zoomGrande: "Desde grande", desenfocar: "Desenfoque", estirar: "Estirar", escribir: "Máquina con cursor" };
export const BUCLE_TEXTO = { "": "Ninguno", onda: "Onda", saltar: "Saltitos", temblor: "Temblor", latido: "Latido", balanceo: "Balanceo", arcoiris: "Arcoíris" };
export const ANIMACIONES = { "": "Ninguna", aparecer: "Aparecer", zoom: "Zoom", zoomGrande: "Zoom desde grande", subir: "Subir", bajar: "Bajar", izquierda: "Desde la izquierda", derecha: "Desde la derecha", pop: "Pop", rebote: "Rebote", caer: "Caer", estirar: "Estirar", girar: "Girar", vuelta: "Vuelta entera", desenfocar: "Desenfoque", flash: "Destello", maquina: "Máquina de escribir" };

function valoresFiltro(f) {
  const p = PRESETS[f.preset] || {};
  const v = (k) => (p[k] || 0) + (f[k] || 0);
  return { brillo: v("brillo"), contraste: v("contraste"), saturacion: v("saturacion"), temperatura: v("temperatura"), tono: v("tono"), desenfoque: f.desenfoque || 0, vineta: v("vineta"), grano: v("grano"), sepia: p.sepia || 0 };
}
function cssFiltro(f, escalaPx) {
  const parts = [];
  if (f.brillo) parts.push(`brightness(${1 + f.brillo})`);
  if (f.contraste) parts.push(`contrast(${Math.max(0, 1 + f.contraste)})`);
  if (f.saturacion) parts.push(`saturate(${Math.max(0, 1 + f.saturacion)})`);
  if (f.sepia) parts.push(`sepia(${f.sepia})`);
  if (f.tono) parts.push(`hue-rotate(${f.tono * 180}deg)`);
  if (f.desenfoque) parts.push(`blur(${f.desenfoque * 20 * escalaPx}px)`);
  return parts.join(" ") || "none";
}

const easeOut = (x) => 1 - Math.pow(1 - x, 3);
const easeBack = (x) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const DUR_ANIM = 0.45;
function animar(tipo, k, salida) {
  // k: 0 = recién empieza la animación, 1 = terminada
  const r = { opac: 1, esc: 1, dx: 0, dy: 0, rot: 0, letras: 1, blur: 0, flash: 0, escX: 1 };
  if (!tipo || k >= 1) return r;
  const e = easeOut(k);
  switch (tipo) {
    case "aparecer": r.opac = e; break;
    case "zoom": r.esc = 0.75 + 0.25 * e; r.opac = e; break;
    case "subir": r.dy = (salida ? -1 : 1) * 0.08 * (1 - e); r.opac = e; break;
    case "bajar": r.dy = (salida ? 1 : -1) * 0.08 * (1 - e); r.opac = e; break;
    case "izquierda": r.dx = -0.25 * (1 - e) * (salida ? -1 : 1); r.opac = e; break;
    case "derecha": r.dx = 0.25 * (1 - e) * (salida ? -1 : 1); r.opac = e; break;
    case "pop": r.esc = Math.max(0.01, salida ? e : easeBack(k)); r.opac = Math.min(1, k * 3); break;
    case "girar": r.rot = (1 - e) * (salida ? 1 : -1) * 0.6; r.esc = 0.6 + 0.4 * e; r.opac = e; break;
    case "maquina": r.letras = k; break;
    case "zoomGrande": r.esc = 1.6 - 0.6 * e; r.opac = e; break;
    case "rebote": { const b = salida ? e : 1 - Math.abs(Math.cos(k * Math.PI * 2.5)) * (1 - k); r.esc = Math.max(0.01, b); r.opac = Math.min(1, k * 4); break; }
    case "caer": r.dy = (salida ? 1 : -1) * 0.5 * (1 - easeBack(k)); r.opac = Math.min(1, k * 3); break;
    case "estirar": r.escX = 0.2 + 0.8 * easeBack(k); r.opac = e; break;
    case "vuelta": r.rot = (1 - e) * (salida ? 1 : -1) * Math.PI * 2; r.opac = e; break;
    case "desenfocar": r.blur = 1 - e; r.opac = e; break;
    case "flash": r.flash = 1 - e; break;
  }
  return r;
}
export function estadoAnim(clip, lt) {
  const dEnt = clip.durEntrada || DUR_ANIM, dSal = clip.durSalida || DUR_ANIM;
  let a = animar(clip.animEntrada, lt / dEnt, false);
  const resta = clip.dur - lt;
  const junta = (a, b) => ({ opac: a.opac * b.opac, esc: a.esc * b.esc, dx: a.dx + b.dx, dy: a.dy + b.dy, rot: a.rot + b.rot, letras: Math.min(a.letras ?? 1, b.letras ?? 1), blur: Math.max(a.blur || 0, b.blur || 0), flash: Math.max(a.flash || 0, b.flash || 0), escX: (a.escX ?? 1) * (b.escX ?? 1) });
  if (clip.animSalida && resta < dSal) a = junta(a, animar(clip.animSalida, resta / dSal, true));
  if (clip.animBucle) a = junta(a, MV.bucle(clip.animBucle, lt, clip.bucleVel || 1));
  if (clip.sacudida?.fuerza) a = junta(a, MV.sacudida(clip.sacudida, lt));
  return a;
}

let capa = null, ruido = null;
function lienzoCapa(w, h) {
  if (!capa) capa = document.createElement("canvas");
  if (capa.width !== w || capa.height !== h) { capa.width = w; capa.height = h; }
  const g = capa.getContext("2d"); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; g.filter = "none"; g.clearRect(0, 0, w, h);
  return [capa, g];
}
function texturaGrano() {
  if (ruido) return ruido;
  ruido = document.createElement("canvas"); ruido.width = ruido.height = 256;
  const g = ruido.getContext("2d"), d = g.createImageData(256, 256);
  for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  g.putImageData(d, 0, 0); return ruido;
}

let capaMasc = null;
function lienzoMascara(w, h) {
  if (!capaMasc) capaMasc = document.createElement("canvas");
  if (capaMasc.width !== w || capaMasc.height !== h) { capaMasc.width = w; capaMasc.height = h; }
  return [capaMasc, capaMasc.getContext("2d")];
}
let capaCroma = null;
function hexRgb(h) { const n = parseInt((h || "#00ff00").slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
/** Saca el fondo de un color (chroma key). Devuelve un lienzo con transparencia. */
function quitarFondo(fuente, sw, sh, cr, max) {
  const k = Math.min(1, max / Math.max(sw, sh));
  const w = Math.max(1, Math.round(sw * k)), h = Math.max(1, Math.round(sh * k));
  if (!capaCroma) capaCroma = document.createElement("canvas");
  if (capaCroma.width !== w || capaCroma.height !== h) { capaCroma.width = w; capaCroma.height = h; }
  const g = capaCroma.getContext("2d", { willReadFrequently: true });
  g.clearRect(0, 0, w, h); g.drawImage(fuente, 0, 0, w, h);
  const img = g.getImageData(0, 0, w, h), d = img.data;
  const [kr, kg, kb] = hexRgb(cr.color);
  const kcb = -0.169 * kr - 0.331 * kg + 0.5 * kb, kcr = 0.5 * kr - 0.419 * kg - 0.081 * kb;
  const tol = (cr.tol ?? 0.3) * 120, suave = Math.max(1, (cr.suave ?? 0.1) * 120);
  const verde = kg > kr && kg > kb, azul = kb > kr && kb > kg;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], gg = d[i + 1], b = d[i + 2];
    const cb = -0.169 * r - 0.331 * gg + 0.5 * b, crr = 0.5 * r - 0.419 * gg - 0.081 * b;
    const dist = Math.hypot(cb - kcb, crr - kcr);
    const a = Math.max(0, Math.min(1, (dist - tol) / suave));
    d[i + 3] = d[i + 3] * a;
    // quitar el reflejo del color en los bordes
    if (a < 1) { if (verde && gg > Math.max(r, b)) d[i + 1] = Math.max(r, b); if (azul && b > Math.max(r, gg)) d[i + 2] = Math.max(r, gg); }
  }
  g.putImageData(img, 0, 0);
  return capaCroma;
}

/** Dibuja la fuente (video o imagen) de un clip con sus filtros. */
function dibujarVisual(ctx, W, H, clip, fuente, sw, sh, lt) {
  if (!fuente || !sw || !sh) return;
  if (clip.croma?.activo) fuente = quitarFondo(fuente, sw, sh, clip.croma, Math.max(W, H));
  const a = estadoAnim(clip, lt);
  const cubrir = clip.ajuste !== "ajustar";
  const k0 = cubrir ? Math.max(W / sw, H / sh) : Math.min(W / sw, H / sh);
  const lento = clip.zoomLento ? 1 + clip.zoomLento * 0.25 * Math.min(1, lt / Math.max(0.1, clip.dur)) : 1;
  const k = k0 * clip.escala * a.esc * lento;
  const dw = sw * k, dh = sh * k;
  const f = valoresFiltro(clip.filtro || {});
  if (a.blur) f.desenfoque = Math.max(f.desenfoque, a.blur * 0.8);
  const masc = clip.mascara?.forma ? clip.mascara : null;
  if (clip.fondoBorroso && clip.ajuste === "ajustar") {
    // fondo: el mismo cuadro, agrandado y borroso (como CapCut)
    const kb = Math.max(W / sw, H / sh) * 1.08, bw = sw * kb, bh = sh * kb;
    ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, clip.opac * a.opac));
    ctx.filter = `blur(${28 * W / 1080}px) brightness(0.85)`;
    ctx.drawImage(fuente, (W - bw) / 2, (H - bh) / 2, bw, bh); ctx.restore();
  }
  const grade = C.activo(clip.grade) ? clip.grade : null;
  const conCapa = f.temperatura || f.vineta || f.grano || masc || a.flash || clip.brillo || grade;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, clip.opac * a.opac));
  if (clip.fusion && FUSIONES[clip.fusion]) ctx.globalCompositeOperation = FUSIONES[clip.fusion][1];
  ctx.translate((clip.x + a.dx) * W, (clip.y + a.dy) * H);
  ctx.rotate((clip.rot || 0) * Math.PI / 180 + a.rot);
  ctx.scale((clip.espejoH ? -1 : 1) * (a.escX ?? 1), clip.espejoV ? -1 : 1);
  if (!conCapa) {
    ctx.filter = cssFiltro(f, W / 1080);
    ctx.drawImage(fuente, -dw / 2, -dh / 2, dw, dh);
  } else {
    const cw = Math.min(Math.ceil(dw), W * 2), ch = Math.min(Math.ceil(dh), H * 2);
    const [cv, g] = lienzoCapa(cw, ch);
    g.filter = cssFiltro(f, W / 1080);
    g.drawImage(fuente, 0, 0, cw, ch);
    g.filter = "none";
    if (grade) { const res = C.aplicar(cv, cw, ch, grade); if (res !== cv) { g.globalCompositeOperation = "copy"; g.drawImage(res, 0, 0, cw, ch); g.globalCompositeOperation = "source-over"; } }
    if (f.temperatura) {
      g.globalCompositeOperation = "soft-light";
      g.globalAlpha = Math.min(1, Math.abs(f.temperatura) * 0.9);
      g.fillStyle = f.temperatura > 0 ? "#ff8a2b" : "#2b8aff"; g.fillRect(0, 0, cw, ch);
      g.globalCompositeOperation = "destination-in"; g.globalAlpha = 1; g.drawImage(fuente, 0, 0, cw, ch);
      g.globalCompositeOperation = "source-over";
    }
    if (f.grano) {
      g.globalCompositeOperation = "overlay"; g.globalAlpha = Math.min(0.6, f.grano * 0.5);
      const pat = g.createPattern(texturaGrano(), "repeat");
      g.save(); g.translate(Math.random() * 256, Math.random() * 256); g.fillStyle = pat; g.fillRect(-256, -256, cw + 512, ch + 512); g.restore();
      g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
    }
    if (f.vineta) {
      const r = Math.hypot(cw, ch) / 2;
      const grd = g.createRadialGradient(cw / 2, ch / 2, r * 0.35, cw / 2, ch / 2, r);
      grd.addColorStop(0, "rgba(0,0,0,0)"); grd.addColorStop(1, `rgba(0,0,0,${Math.min(0.95, f.vineta)})`);
      g.globalCompositeOperation = "source-atop"; g.fillStyle = grd; g.fillRect(0, 0, cw, ch); g.globalCompositeOperation = "source-over";
    }
    if (a.flash) { g.globalCompositeOperation = "source-atop"; g.globalAlpha = a.flash; g.fillStyle = "#fff"; g.fillRect(0, 0, cw, ch); g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; }
    if (masc) {
      const [mc, mg] = lienzoMascara(cw, ch);
      mg.clearRect(0, 0, cw, ch);
      const suave = (masc.suave || 0) * Math.min(cw, ch) * 0.25;
      mg.filter = suave > 0.5 ? `blur(${suave}px)` : "none";
      if (masc.invertir) { mg.fillStyle = "#fff"; mg.fillRect(0, 0, cw, ch); mg.globalCompositeOperation = "destination-out"; }
      MV.formaMascara(mg, cw, ch, masc);
      mg.globalCompositeOperation = "source-over"; mg.filter = "none";
      g.globalCompositeOperation = "destination-in"; g.drawImage(mc, 0, 0); g.globalCompositeOperation = "source-over";
    }
    ctx.drawImage(cv, -dw / 2, -dh / 2, dw, dh);
    if (clip.brillo) { ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha *= Math.min(1, clip.brillo); ctx.filter = `blur(${12 * W / 1080}px)`; ctx.drawImage(cv, -dw / 2, -dh / 2, dw, dh); ctx.filter = "none"; ctx.globalCompositeOperation = "source-over"; }
  }
  ctx.restore();
}

/** Corta un texto en renglones que entren en el ancho. */
export function renglones(ctx, texto, ancho) {
  const out = [];
  for (const parrafo of String(texto).split("\n")) {
    let linea = "";
    for (const p of parrafo.split(/\s+/).filter(Boolean)) {
      const prueba = linea ? linea + " " + p : p;
      if (ctx.measureText(prueba).width > ancho && linea) { out.push(linea); linea = p; } else linea = prueba;
    }
    out.push(linea);
  }
  return out;
}

function cajaRedondeada(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); ctx.fill();
}
function colorOpac(hex, a) {
  const n = parseInt((hex || "#000000").slice(1), 16);
  return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`;
}

function dibujarTexto(ctx, W, H, clip, lt) {
  const a = estadoAnim(clip, lt);
  const px = clip.tam * (W / 1080);
  ctx.save();
  ctx.font = L.css(clip.fuente, px);
  const ancho = W * 0.86;
  let texto = clip.texto || "";
  if (a.letras < 1) texto = texto.slice(0, Math.floor(texto.length * a.letras));
  const lineas = renglones(ctx, clip.texto || "", ancho).map(() => "");
  // con máquina de escribir, mantener el corte de renglones del texto completo
  let resto = texto;
  const completas = renglones(ctx, clip.texto || "", ancho);
  completas.forEach((l, i) => { lineas[i] = resto.slice(0, l.length); resto = resto.slice(l.length).replace(/^\s/, ""); });
  const alto = px * 1.18;
  const total = alto * completas.length;
  ctx.globalAlpha = Math.max(0, Math.min(1, clip.opac * a.opac));
  ctx.translate((clip.x + a.dx) * W, (clip.y + a.dy) * H);
  ctx.rotate((clip.rot || 0) * Math.PI / 180 + a.rot);
  ctx.scale(clip.escala * a.esc * (clip.espejoH ? -1 : 1), clip.escala * a.esc * (clip.espejoV ? -1 : 1));
  ctx.textBaseline = "middle";
  ctx.textAlign = clip.alinear || "center";
  const ax = clip.alinear === "left" ? -ancho / 2 : clip.alinear === "right" ? ancho / 2 : 0;
  const at = clip.animTexto;
  const porPartes = at && (at.tipo || at.bucle);
  const unidades = porPartes ? partesTexto(ctx, completas, at.unidad || "letra") : null;
  completas.forEach((l, i) => {
    const y = -total / 2 + alto * (i + 0.5);
    const w = ctx.measureText(l).width;
    if (clip.caja && l) {
      ctx.fillStyle = colorOpac(clip.cajaColor, clip.cajaOpac ?? 0.6);
      const x0 = clip.alinear === "left" ? ax : clip.alinear === "right" ? ax - w : -w / 2;
      cajaRedondeada(ctx, x0 - px * 0.3, y - alto / 2, w + px * 0.6, alto, px * 0.22);
    }
    if (porPartes) return;
    const t = lineas[i];
    if (clip.borde) { ctx.lineWidth = clip.borde * px * 0.12; ctx.strokeStyle = clip.bordeColor; ctx.lineJoin = "round"; ctx.strokeText(t, ax, y); }
    ctx.fillStyle = clip.color; ctx.fillText(t, ax, y);
  });
  if (porPartes) dibujarPartes(ctx, clip, lt, unidades, completas, total, alto, ancho, ax, px, W, H);
  ctx.restore();
}
/** Corta los renglones en letras, palabras o renglones, con su posición. */
function partesTexto(ctx, completas, unidad) {
  const out = [];
  completas.forEach((l, li) => {
    if (unidad === "renglon") { out.push({ li, ini: 0, txt: l }); return; }
    if (unidad === "palabra") { const re = /\S+/g; let m; while ((m = re.exec(l))) out.push({ li, ini: m.index, txt: m[0] }); return; }
    [...l].forEach((ch, k) => { if (ch.trim()) out.push({ li, ini: [...l].slice(0, k).join("").length, txt: ch }); });
  });
  return out;
}
function dibujarPartes(ctx, clip, lt, unidades, completas, total, alto, ancho, ax, px, W, H) {
  const at = clip.animTexto, n = Math.max(1, unidades.length);
  const dur = Math.max(0.2, at.dur || 1.2), paso = n > 1 ? dur * 0.65 / (n - 1) : 0, durU = Math.max(0.12, dur - paso * (n - 1));
  const resta = clip.dur - lt;
  const anchoDe = completas.map(l => ctx.measureText(l).width);
  ctx.textAlign = "left";
  unidades.forEach((u, i) => {
    const l = completas[u.li], wl = anchoDe[u.li];
    const x0 = clip.alinear === "left" ? ax : clip.alinear === "right" ? ax - wl : -wl / 2;
    const x = x0 + ctx.measureText(l.slice(0, u.ini)).width, w = ctx.measureText(u.txt).width;
    const y = -total / 2 + alto * (u.li + 0.5);
    let a = { opac: 1, esc: 1, dx: 0, dy: 0, rot: 0, blur: 0, escX: 1 };
    let mostrar = 1, cursor = false;
    if (at.tipo === "escribir") { mostrar = lt >= i * paso ? 1 : 0; cursor = lt >= i * paso && lt < (i + 1) * paso; }
    else if (at.tipo) {
      a = animar(at.tipo, (lt - i * paso) / durU, false);
      if (at.salida) { const j = n - 1 - i, k2 = (resta - j * paso) / durU; if (k2 < 1) { const b = animar(at.tipo, k2, true); a = { ...a, opac: a.opac * b.opac, esc: a.esc * b.esc, dx: a.dx + b.dx, dy: a.dy + b.dy, rot: a.rot + b.rot, blur: Math.max(a.blur || 0, b.blur || 0), escX: (a.escX ?? 1) * (b.escX ?? 1) }; } }
    }
    if (!mostrar || a.opac <= 0.001) return;
    let dy = a.dy * H * 0.6, dx = a.dx * W * 0.3, rot = a.rot, esc = a.esc, color = clip.color;
    const f = lt * (at.bucleVel || 1);
    switch (at.bucle) {
      case "onda": dy += Math.sin(f * 5 - i * 0.55) * px * 0.14; break;
      case "saltar": dy -= Math.abs(Math.sin(f * 4 - i * 0.45)) * px * 0.22; break;
      case "temblor": { const s = Math.floor(lt * 24) * 31 + i * 7; dx += (Math.sin(s * 12.9898) % 1) * px * 0.05; dy += (Math.sin(s * 78.233) % 1) * px * 0.05; break; }
      case "latido": esc *= 1 + 0.12 * Math.max(0, Math.sin(f * 6 - i * 0.5)); break;
      case "balanceo": rot += Math.sin(f * 3 - i * 0.6) * 0.18; break;
      case "arcoiris": color = `hsl(${(f * 120 + i * 25) % 360} 85% 62%)`; break;
    }
    ctx.save();
    ctx.globalAlpha *= Math.max(0, Math.min(1, a.opac));
    ctx.translate(x + w / 2 + dx, y + dy); ctx.rotate(rot); ctx.scale(esc * (a.escX ?? 1), esc);
    if (a.blur) ctx.filter = `blur(${a.blur * px * 0.25}px)`;
    if (clip.borde) { ctx.lineWidth = clip.borde * px * 0.12; ctx.strokeStyle = clip.bordeColor; ctx.lineJoin = "round"; ctx.strokeText(u.txt, -w / 2, 0); }
    ctx.fillStyle = color; ctx.fillText(u.txt, -w / 2, 0);
    if (cursor) ctx.fillRect(w / 2 + px * 0.05, -px * 0.45, px * 0.07, px * 0.9);
    ctx.restore();
  });
}
/** Grupo (como una secuencia anidada): se arma aparte y se dibuja como una foto, con sus ajustes. */
let nivelGrupo = 0;
function dibujarGrupo(ctx, W, H, g0, lt, cam, obtenerFuente) {
  if (nivelGrupo > 2) return;
  nivelGrupo++;
  const [cv, g] = capaCuadro("grupo" + nivelGrupo, W, H);
  const sub = { pistas: (g0.capas || []).map(c => ({ tipo: "visual", clips: c.clips })), fondo: "rgba(0,0,0,0)", subs: { oculto: true, items: [] }, fps: 30 };
  dibujarCuadro(g, sub, lt, obtenerFuente, true);
  nivelGrupo--;
  const c = MV.conCamara(MV.enMomento(g0, lt), cam);
  dibujarVisual(ctx, W, H, { ...c, ajuste: "llenar" }, cv, W, H, lt);
}

/** Subtítulo del momento, con la palabra que se está diciendo resaltada. */
function dibujarSubtitulo(ctx, W, H, subs, t) {
  const it = subs.items.find(s => t >= s.ini && t < s.fin);
  if (!it || !it.texto) return;
  const e = subs.estilo;
  const px = e.tam * (W / 1080);
  const texto = e.mayus ? it.texto.toUpperCase() : it.texto;
  ctx.save();
  ctx.font = L.css(e.fuente, px);
  const lineas = renglones(ctx, texto, W * 0.84);
  const alto = px * 1.2;
  const lt = t - it.ini;
  let esc = 1;
  if (e.anim === "pop") esc = lt < 0.18 ? 0.85 + 0.15 * easeBack(lt / 0.18) : 1;
  if (e.anim === "subir" && lt < 0.2) ctx.translate(0, (1 - easeOut(lt / 0.2)) * px * 0.4);
  ctx.translate(W / 2, e.y * H); ctx.scale(esc, esc);
  ctx.textBaseline = "middle"; ctx.textAlign = "left";
  // palabra actual según el avance (las palabras largas duran más)
  const palabras = texto.split(/\s+/).filter(Boolean);
  const pesos = palabras.map(p => p.length + 2);
  const sum = pesos.reduce((a, b) => a + b, 0);
  const avance = (t - it.ini) / Math.max(0.01, it.fin - it.ini) * sum;
  let acc = 0, actual = palabras.length - 1;
  for (let i = 0; i < pesos.length; i++) { acc += pesos[i]; if (avance < acc) { actual = i; break; } }
  let idx = 0;
  const total = alto * lineas.length;
  lineas.forEach((l, li) => {
    const y = -total / 2 + alto * (li + 0.5);
    const w = ctx.measureText(l).width;
    if (e.caja) { ctx.fillStyle = colorOpac(e.cajaColor, e.cajaOpac ?? 0.55); cajaRedondeada(ctx, -w / 2 - px * 0.3, y - alto / 2, w + px * 0.6, alto, px * 0.2); }
    let x = -w / 2;
    for (const p of l.split(" ").filter(Boolean)) {
      const pw = ctx.measureText(p).width;
      const esta = e.porPalabra && idx === actual;
      ctx.save();
      if (esta && e.palabraGrande) { ctx.translate(x + pw / 2, y); ctx.scale(1.08, 1.08); ctx.translate(-(x + pw / 2), -y); }
      if (esta && e.cajaPalabra) { ctx.fillStyle = e.resalte; cajaRedondeada(ctx, x - px * 0.12, y - alto * 0.48, pw + px * 0.24, alto * 0.96, px * 0.18); }
      if (e.sombra) { ctx.shadowColor = "rgba(0,0,0,.75)"; ctx.shadowBlur = px * 0.25; ctx.shadowOffsetY = px * 0.06; }
      if (e.borde) { ctx.lineWidth = e.borde * px * 0.12; ctx.strokeStyle = e.bordeColor || "#000"; ctx.lineJoin = "round"; ctx.strokeText(p, x, y); ctx.shadowColor = "transparent"; }
      ctx.fillStyle = esta ? (e.cajaPalabra ? (e.colorSobreCaja || e.color) : e.resalte) : e.color;
      ctx.fillText(p, x, y);
      ctx.restore();
      x += pw + ctx.measureText(" ").width; idx++;
    }
  });
  ctx.restore();
}

let capaCensura = null;
/** Tapa una zona del cuadro: borrosa, pixelada o en negro. */
function dibujarCensura(ctx, W, H, c) {
  const w = Math.max(4, c.ancho * W * c.escala), h = Math.max(4, c.alto * H * c.escala);
  const x = c.x * W - w / 2, y = c.y * H - h / 2;
  const fuerza = c.fuerza ?? 0.6;
  ctx.save();
  ctx.translate(c.x * W, c.y * H); ctx.rotate((c.rot || 0) * Math.PI / 180); ctx.translate(-c.x * W, -c.y * H);
  ctx.beginPath();
  if (c.forma === "ovalo") ctx.ellipse(c.x * W, c.y * H, w / 2, h / 2, 0, 0, Math.PI * 2); else ctx.roundRect ? ctx.roundRect(x, y, w, h, Math.min(w, h) * 0.08) : ctx.rect(x, y, w, h);
  ctx.clip();
  if (c.modo === "negro") { ctx.fillStyle = c.color || "#000"; ctx.fill(); ctx.restore(); return; }
  const pad = Math.ceil(Math.max(w, h) * 0.3);
  const sx = Math.max(0, x - pad), sy = Math.max(0, y - pad), ex = Math.min(W, x + w + pad), ey = Math.min(H, y + h + pad);
  const sw = Math.max(1, ex - sx), sh = Math.max(1, ey - sy);
  if (!capaCensura) capaCensura = document.createElement("canvas");
  const g = capaCensura.getContext("2d");
  if (c.modo === "pixel") {
    const bloque = Math.max(4, Math.round((W / 1080) * (6 + fuerza * 40)));
    capaCensura.width = Math.max(1, Math.ceil(sw / bloque)); capaCensura.height = Math.max(1, Math.ceil(sh / bloque));
    g.imageSmoothingEnabled = true; g.drawImage(ctx.canvas, sx, sy, sw, sh, 0, 0, capaCensura.width, capaCensura.height);
    ctx.imageSmoothingEnabled = false; ctx.drawImage(capaCensura, 0, 0, capaCensura.width, capaCensura.height, sx, sy, sw, sh); ctx.imageSmoothingEnabled = true;
  } else {
    capaCensura.width = sw; capaCensura.height = sh;
    g.filter = `blur(${Math.round((W / 1080) * (8 + fuerza * 50))}px)`;
    g.drawImage(ctx.canvas, sx, sy, sw, sh, 0, 0, sw, sh); g.drawImage(ctx.canvas, sx, sy, sw, sh, 0, 0, sw, sh);
    g.filter = "none";
    ctx.drawImage(capaCensura, sx, sy);
  }
  ctx.restore();
}

/** Dibuja el cuadro del momento t. obtenerFuente(clip) devuelve {fuente, w, h}. */
/* capas de trabajo del tamaño del cuadro */
const capasCuadro = {};
function capaCuadro(nombre, W, H) {
  let c = capasCuadro[nombre];
  if (!c) c = capasCuadro[nombre] = document.createElement("canvas");
  if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  const g = c.getContext("2d"); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; g.filter = "none"; g.clearRect(0, 0, W, H);
  return [c, g];
}
/** Un clip (texto o visual) en el momento lt, ya con fotogramas clave y cámara. */
function dibujarUno(g, W, H, c0, lt, cam, obtenerFuente) {
  const c = MV.conCamara(MV.enMomento(c0, lt), cam);
  if (c.tipo === "texto") dibujarTexto(g, W, H, c, lt);
  else { const s = obtenerFuente(c0, Math.max(0, Math.min(c0.dur, lt))); if (s) dibujarVisual(g, W, H, c, s.fuente, s.w, s.h, lt); }
}
/** Firma de la posición del clip, para saber si se movió. */
function firma(c0, lt, cam) {
  const c = MV.conCamara(MV.enMomento(c0, lt), cam), a = estadoAnim(c, lt);
  return [c.x + a.dx, c.y + a.dy, c.escala * a.esc * (a.escX ?? 1), (c.rot || 0) + a.rot * 57.3, c.opac * a.opac].map(v => v.toFixed(4)).join();
}
/** Desenfoque de movimiento: varias tomas entre el cuadro anterior y este, promediadas. */
function conDesenfoqueMov(ctx, W, H, c0, lt, t, dur, proyecto, obtenerFuente) {
  const fps = proyecto.fps || 30, ventana = (c0.desenfoqueMov || 0) * 1.5 / fps, N = Math.round(4 + c0.desenfoqueMov * 6);
  const camEn = (tt) => MV.camara(proyecto.camara, tt, dur);
  if (firma(c0, lt, camEn(t)) === firma(c0, Math.max(0, lt - ventana), camEn(t - ventana))) return false;
  const [acc, ga] = capaCuadro("movAcc", W, H);
  for (let i = 0; i < N; i++) {
    const d = ventana * (1 - i / (N - 1));
    const [tmp, gt] = capaCuadro("movTmp", W, H);
    dibujarUno(gt, W, H, c0, Math.max(0, lt - d), camEn(t - d), obtenerFuente);
    ga.globalAlpha = 1 / (i + 1); ga.drawImage(tmp, 0, 0);
  }
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(acc, 0, 0); ctx.restore();
  return true;
}
/** Texto que recorta: el video se ve solo adentro de las letras (o las letras hacen un agujero). */
function dibujarRecorte(ctx, W, H, c, lt, fondo) {
  const [cap, gc] = capaCuadro("mateCap", W, H);
  gc.drawImage(ctx.canvas, 0, 0, W, H);
  const [mask, gm] = capaCuadro("mateMask", W, H);
  dibujarTexto(gm, W, H, { ...c, color: "#ffffff", caja: false, sombra: false, bordeColor: "#ffffff" }, lt);
  gc.globalCompositeOperation = c.recorte === "agujero" ? "destination-out" : "destination-in";
  gc.drawImage(mask, 0, 0); gc.globalCompositeOperation = "source-over";
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1; ctx.fillStyle = c.recorteFondo || fondo || "#000"; ctx.fillRect(0, 0, W, H);
  ctx.drawImage(cap, 0, 0); ctx.restore();
}

export function dibujarCuadro(ctx, proyecto, t, obtenerFuente, transparente) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  ctx.save();
  if (!transparente) { ctx.fillStyle = proyecto.fondo || "#000"; ctx.fillRect(0, 0, W, H); }
  const dur = proyecto.camara?.tipo ? duracionDe(proyecto) : 1;
  const cam = MV.camara(proyecto.camara, t, dur);
  for (const pi of proyecto.pistas) {
    if (pi.tipo !== "visual" || pi.oculta) continue;
    const trs = MV.transiciones(pi).filter(tr => t >= tr.ini && t < tr.fin);
    for (const c0 of pi.clips) {
      if (t < c0.ini || t >= c0.ini + c0.dur) continue;
      if (trs.some(tr => tr.p === c0 || tr.c === c0)) continue;
      const lt = t - c0.ini;
      if (c0.tipo === "grupo") { dibujarGrupo(ctx, W, H, c0, lt, cam, obtenerFuente); continue; }
      const c = c0.tipo === "censura" || c0.tipo === "ajuste" ? MV.enMomento(c0, lt) : MV.conCamara(MV.enMomento(c0, lt), cam);
      if (c.tipo === "texto" && c.recorte) dibujarRecorte(ctx, W, H, c, lt, proyecto.fondo);
      else if (c.tipo === "censura") dibujarCensura(ctx, W, H, c);
      else if (c.tipo === "ajuste") dibujarAjuste(ctx, W, H, c, lt);
      else if (c0.desenfoqueMov > 0 && conDesenfoqueMov(ctx, W, H, c0, lt, t, dur, proyecto, obtenerFuente)) continue;
      else if (c.tipo === "texto") dibujarTexto(ctx, W, H, c, lt);
      else { const s = obtenerFuente(c0, lt); if (s) dibujarVisual(ctx, W, H, c, s.fuente, s.w, s.h, lt); }
    }
    for (const tr of trs) dibujarTransicion(ctx, W, H, tr, t, obtenerFuente);
  }
  if (!proyecto.subs?.oculto) dibujarSubtitulo(ctx, W, H, proyecto.subs, t);
  ctx.restore();
}

/** Capa de ajuste: aplica filtro, color y efectos a todo lo que tiene abajo. */
let capaAj = null;
function dibujarAjuste(ctx, W, H, c, lt) {
  if (!capaAj) capaAj = document.createElement("canvas");
  if (capaAj.width !== W || capaAj.height !== H) { capaAj.width = W; capaAj.height = H; }
  const g = capaAj.getContext("2d"); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.filter = "none"; g.clearRect(0, 0, W, H);
  g.drawImage(ctx.canvas, 0, 0);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  const a = estadoAnim(c, lt);
  ctx.globalAlpha = Math.max(0, Math.min(1, (c.opac ?? 1) * a.opac));
  // se dibuja como una foto que cubre todo el cuadro, con sus filtros y efectos (temblor, zoom, máscara…)
  dibujarVisual(ctx, W, H, { ...c, x: 0.5 + (c.x - 0.5), y: 0.5 + (c.y - 0.5), ajuste: "llenar", opac: 1, croma: null, fondoBorroso: false }, capaAj, W, H, lt);
  ctx.restore();
}
let capasTr = null;
function capaTr(i, W, H) {
  capasTr = capasTr || [document.createElement("canvas"), document.createElement("canvas")];
  const c = capasTr[i]; if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  const g = c.getContext("2d"); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.filter = "none"; g.clearRect(0, 0, W, H);
  return [c, g];
}
function dibujarTransicion(ctx, W, H, tr, t, obtenerFuente) {
  const k = Math.max(0, Math.min(1, (t - tr.ini) / Math.max(1e-6, tr.fin - tr.ini)));
  const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
  const capa = (i, c0, lt) => {
    const [cv, g] = capaTr(i, W, H); const c = MV.enMomento(c0, lt);
    const s = obtenerFuente(c0, lt); if (s) dibujarVisual(g, W, H, c, s.fuente, s.w, s.h, lt);
    return cv;
  };
  const A = capa(0, tr.p, Math.min(tr.p.dur - 0.001, t - tr.p.ini)), B = capa(1, tr.c, Math.max(0, t - tr.c.ini));
  const dib = (cv, alfa = 1, f) => { ctx.save(); ctx.globalAlpha = alfa; if (f) f(); ctx.drawImage(cv, 0, 0); ctx.restore(); };
  const escalar = (s, r = 0) => () => { ctx.translate(W / 2, H / 2); ctx.rotate(r); ctx.scale(s, s); ctx.translate(-W / 2, -H / 2); };
  switch (tr.tipo) {
    case "negro": case "blanco": {
      ctx.save(); ctx.fillStyle = tr.tipo === "negro" ? "#000" : "#fff";
      if (k < 0.5) { dib(A); ctx.globalAlpha = k * 2; ctx.fillRect(0, 0, W, H); }
      else { dib(B); ctx.globalAlpha = (1 - k) * 2; ctx.fillRect(0, 0, W, H); }
      ctx.restore(); break;
    }
    case "deslizarIzq": dib(A); dib(B, 1, () => ctx.translate(W * (1 - e), 0)); break;
    case "deslizarArriba": dib(A); dib(B, 1, () => ctx.translate(0, H * (1 - e))); break;
    case "empujar": dib(A, 1, () => ctx.translate(-W * e, 0)); dib(B, 1, () => ctx.translate(W * (1 - e), 0)); break;
    case "zoom": dib(A, 1 - e, escalar(1 + e * 0.6)); dib(B, e, escalar(1.4 - 0.4 * e)); break;
    case "zoomAfuera": dib(A, 1 - e, escalar(1 - e * 0.4)); dib(B, e, escalar(0.7 + 0.3 * e)); break;
    case "barrido": dib(A); dib(B, 1, () => { ctx.beginPath(); ctx.rect(0, 0, W * e, H); ctx.clip(); }); break;
    case "circulo": dib(A); dib(B, 1, () => { ctx.beginPath(); ctx.arc(W / 2, H / 2, Math.hypot(W, H) / 2 * e, 0, Math.PI * 2); ctx.clip(); }); break;
    case "persiana": dib(A); dib(B, 1, () => { ctx.beginPath(); const n = 8, h = H / n; for (let i = 0; i < n; i++) ctx.rect(0, i * h, W, h * e); ctx.clip(); }); break;
    case "desenfoque": { const b = (k < 0.5 ? k : 1 - k) * 2 * 30 * W / 1080; dib(k < 0.5 ? A : B, 1, () => { ctx.filter = `blur(${b}px)`; }); break; }
    case "girar": dib(A, 1 - e, escalar(1 - 0.5 * e, e * Math.PI / 2)); dib(B, e, escalar(0.5 + 0.5 * e, -(1 - e) * Math.PI / 2)); break;
    default: dib(A); dib(B, e); // fundido
  }
}

/** Fuente para la vista previa: el reproductor del clip o la imagen. */
export function fuenteVista(clip, lt = 0) {
  if (clip.tipo === "lottie") return LT.fuente(clip, lt);
  if (clip.tipo === "imagen") { const img = M.imagen(clip.medioId); return img ? { fuente: img, w: img.naturalWidth, h: img.naturalHeight } : null; }
  if (clip.tipo === "video") { const v = M.videoDe(clip); return v && v.readyState >= 2 ? { fuente: v, w: v.videoWidth, h: v.videoHeight } : null; }
  return null;
}

/** Caja que ocupa un clip en el cuadro, para tocarlo y moverlo. */
export function cajaDe(ctx, proyecto, clip) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  if (clip.tipo === "texto") {
    const px = clip.tam * (W / 1080);
    ctx.save(); ctx.font = L.css(clip.fuente, px);
    const ls = renglones(ctx, clip.texto || "", W * 0.86);
    const w = Math.max(...ls.map(l => ctx.measureText(l).width), px) + px * 0.6;
    ctx.restore();
    const h = px * 1.18 * ls.length;
    return { cx: clip.x * W, cy: clip.y * H, w: w * clip.escala, h: h * clip.escala };
  }
  if (clip.tipo === "censura") return { cx: clip.x * W, cy: clip.y * H, w: clip.ancho * W * clip.escala, h: clip.alto * H * clip.escala };
  const m = M.ficha(clip.medioId);
  const sw = m?.ancho || W, sh = m?.alto || H;
  const k0 = clip.ajuste !== "ajustar" ? Math.max(W / sw, H / sh) : Math.min(W / sw, H / sh);
  return { cx: clip.x * W, cy: clip.y * H, w: sw * k0 * clip.escala, h: sh * k0 * clip.escala };
}
