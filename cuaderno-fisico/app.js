// Arma tu cuaderno: pedido de un cuaderno anillado impreso.
// Las hojas salen de las mismas plantillas del Cuaderno Todo en Uno (../lector/js/pages.js).
import { drawPaper } from "../lector/js/pages.js";
import { PDFDocument, rgb, StandardFonts } from "../lector/vendor/pdf-lib.esm.min.js";
import * as pdfjsLib from "../lector/vendor/pdfjs/pdf.min.mjs";

const A = window.AJUSTES;
const PDFJS = new URL("../lector/vendor/pdfjs/", import.meta.url).href;
pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + "pdf.worker.min.mjs";
const DOC_OPTS = { standardFontDataUrl: PDFJS + "standard_fonts/", cMapUrl: PDFJS + "cmaps/", cMapPacked: true };
const LECTOR = new URL("../lector/", import.meta.url).href;

const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const MM = 72 / 25.4;
const uid = () => Math.random().toString(36).slice(2, 9);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const cm = mm => (mm / 10).toLocaleString("es-AR", { maximumFractionDigits: 1 });
const money = n => "$" + Math.round(n).toLocaleString("es-AR");

/* ---------- lo mismo que ofrece el Cuaderno ---------- */
const COVER_COLORS = [["Violeta", "#6B4D84"], ["Lila", "#9A72B5"], ["Rosa", "#F3D9DF"], ["Salvia", "#DCE8DA"], ["Celeste", "#D8E7F0"], ["Durazno", "#F7E2CC"], ["Crema", "#FBF4E6"], ["Negro", "#2F2A36"]];
const PAPER_BGS = [["Blanco", ""], ["Crema", "#FBF4E6"], ["Amarillo", "#FFF8DC"], ["Rosa", "#FBE9EE"], ["Lila", "#F1EAF7"], ["Celeste", "#E8F2FA"], ["Verde", "#EAF4E6"]];
const INKS = [["Blanco", "#FFFFFF"], ["Crema", "#FAF6F2"], ["Violeta", "#6B4D84"], ["Ciruela", "#4A3A57"], ["Rosa", "#CF8499"], ["Negro", "#2F2A36"]];
const FONTS = [
  ["Fraunces", '600 {s}px "Fraunces", Georgia, serif'], ["Playfair", '700 {s}px "Playfair Display", Georgia, serif'],
  ["DM Sans", '500 {s}px "DM Sans", system-ui, sans-serif'], ["Caveat", '700 {s}px "Caveat", cursive'],
  ["Patrick Hand", '400 {s}px "Patrick Hand", cursive'], ["Dancing", '700 {s}px "Dancing Script", cursive'],
  ["Pacifico", '400 {s}px "Pacifico", cursive'], ["Amatic", '700 {s}px "Amatic SC", cursive'],
  ["Nunito", '600 {s}px "Nunito", system-ui, sans-serif'], ["EB Garamond", '500 {s}px "EB Garamond", serif'],
  ["Montserrat", '500 {s}px "Montserrat", sans-serif'], ["Poppins", '500 {s}px "Poppins", sans-serif'], ["Jost", '500 {s}px "Jost", sans-serif']];
const DECOS = ["Liso", "Rayas", "Lunares", "Estrellas", "Marco"];
const TYPE_GROUPS = [
  ["Básicas", [["lisa", "Lisa"], ["rayada", "Rayada"], ["punteada", "Punteada"], ["cuadriculada", "Cuadrícula"]]],
  ["Organización", [["semanal", "Semanal"], ["mensual", "Mensual"], ["habitos", "Hábitos"], ["pendientes", "Pendientes"], ["rutina", "Rutina"], ["alastair", "Método Alastair"], ["eisenhower", "Eisenhower"], ["dia", "Plan del día"], ["anual", "Mi año"]]],
  ["Estudio", [["horario", "Horario de clases"], ["cornell", "Cornell"], ["mapa", "Mapa mental"], ["esquema", "Esquema"], ["comparativa", "Comparativa"], ["cajas", "Cajas"], ["linea", "Línea de tiempo"], ["feynman", "Feynman"], ["sketchnote", "Sketchnote"], ["busqueda", "Buscador"], ["ingles", "Caligrafía"], ["palabras", "Libro de palabras"], ["pentagrama", "Pentagrama"]]],
  ["Álbum", [["album1", "Una foto"], ["album2", "Dos fotos"], ["albumv", "Fotos verticales"], ["album4", "Cuatro fotos"], ["polaroid", "Polaroids"], ["formas", "Corazón y círculos"]]]];
const TYPES = TYPE_GROUPS.flatMap(g => g[1]);
const TYPE_NAME = Object.fromEntries(TYPES);
const BASIC = new Set(["lisa", "rayada", "punteada", "cuadriculada"]);
const styleKey = k => BASIC.has(k) ? k : k + "-lapiz"; // en papel se escribe a mano: sin cuadros para tipear

const sizeOf = id => A.tamanos.find(t => t.id === id) || A.tamanos[0];
const ringOf = id => A.anillados.find(t => t.id === id) || A.anillados[0];
const tapaOf = id => A.tapas.find(t => t.id === id) || A.tapas[0];
const nameOf = (list, hex) => (list.find(([, h]) => (h || "").toLowerCase() === (hex || "").toLowerCase()) || ["a medida"])[0];
const LIST_COLORS = [...COVER_COLORS, ...PAPER_BGS, ...INKS, ...A.coloresAnillado];

function inkFor(hex) {
  const n = parseInt((hex || "#9A72B5").slice(1), 16), r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) < 150 ? "#FAF6F2" : "#4A3A57";
}

/* ---------- estado, deshacer y rehacer ---------- */
function fresh() {
  return {
    v: 1, size: A.tamanos.some(t => t.id === "a5") ? "a5" : A.tamanos[0].id, orient: "v",
    ring: { type: A.anillados[0].id, color: A.coloresAnillado[0][1], side: "costado" },
    tapa: A.tapas[0].id,
    cover: {
      kind: "color", color: "#9A72B5", design: null, img: null, fx: { z: 1, x: 0, y: 0, flip: false, rot: 0 },
      deco: "Liso", decoColor: null,
      title: { on: true, text: "Mi cuaderno", font: "Fraunces", color: null, scale: 1, x: 0.5, y: 0.42 },
      box: { on: false, color: null }, star: { on: true, color: null }, stickers: []
    },
    back: { color: null },
    paper: { color: "", print: "doble" },
    secs: [{ id: uid(), type: "rayada", hojas: 80, name: "" }],
    seps: false,
    client: { name: "", note: "" }
  };
}
const IMG = {}; // imágenes subidas: id -> dataURL (fuera del historial para que no pese)
let S = fresh(), last = JSON.stringify(S), hist = [], fut = [], soonT = 0;
let sel = null, curSec = 0, openPicker = null, view = "tapa", fromLink = false;

function save() {
  try { localStorage.setItem("cf-estado", last); } catch {}
  try { localStorage.setItem("cf-imagenes", JSON.stringify(IMG)); } catch {}
}
function commit() {
  clearTimeout(soonT);
  const j = JSON.stringify(S);
  if (j === last) return;
  hist.push(last); if (hist.length > 100) hist.shift();
  fut = []; last = j; save(); syncHist();
}
const commitSoon = () => { clearTimeout(soonT); soonT = setTimeout(commit, 600); };
function restore(j) { S = JSON.parse(j); last = j; sel = null; curSec = Math.min(curSec, S.secs.length - 1); openPicker = null; save(); refresh(); syncHist(); }
function undo() { commit(); if (!hist.length) return; fut.push(last); restore(hist.pop()); }
function redo() { if (!fut.length) return; hist.push(last); restore(fut.pop()); }
function syncHist() { $("undo").disabled = !hist.length; $("redo").disabled = !fut.length; }
/** Cambia algo del pedido y lo guarda en el historial. */
function change(fn, { soon = false, form = true } = {}) {
  fn(S);
  soon ? commitSoon() : commit();
  form ? refresh() : paint();
}

/* ---------- avisos ---------- */
let toastT = 0;
function toast(text, undoable = false) {
  document.querySelector(".toast")?.remove(); clearTimeout(toastT);
  const t = document.createElement("div"); t.className = "toast"; t.setAttribute("role", "status");
  t.append(text);
  if (undoable) { const b = document.createElement("button"); b.type = "button"; b.textContent = "Deshacer"; b.onclick = () => { undo(); t.remove(); }; t.append(b); }
  document.body.append(t); toastT = setTimeout(() => t.remove(), 4500);
}

/* ---------- imágenes ---------- */
const imgCache = new Map();
function srcOf(s) { return s?.startsWith("img:") ? IMG[s.slice(4)] : s; }
function imgOf(s) {
  const src = srcOf(s); if (!src) return Promise.reject(new Error("sin imagen"));
  if (!imgCache.has(src)) imgCache.set(src, new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; }));
  return imgCache.get(src);
}
async function readImage(file, max, type) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const g = c.getContext("2d");
  if (type === "image/jpeg") { g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); }
  g.drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.();
  return c.toDataURL(type, 0.86);
}

/* ---------- medidas ---------- */
function dims() { // milímetros de la hoja ya girada
  const [a, b] = sizeOf(S.size).mm;
  return S.orient === "h" ? [b, a] : [a, b];
}
const totalHojas = () => S.secs.reduce((n, s) => n + (s.hojas || 0), 0);
const sepCount = () => S.seps && S.secs.length > 1 ? S.secs.length : 0;
const coverBase = () => S.cover.kind === "color" ? S.cover.color : "#9A72B5";
const backColor = () => S.back.color || coverBase();

/* ---------- dibujo de la portada ---------- */
const STAR = LECTOR + "icons/estrella_lin.svg";
function drawStar(g, cx, cy, size, color) { // la misma estrella del logo, del color pedido
  return imgOf(STAR).then(img => {
    const s = Math.max(2, Math.round(size)), c = document.createElement("canvas"); c.width = c.height = s;
    const t = c.getContext("2d"); t.drawImage(img, 0, 0, s, s);
    t.globalCompositeOperation = "source-in"; t.fillStyle = color; t.fillRect(0, 0, s, s);
    g.drawImage(c, cx - s / 2, cy - s / 2);
  }).catch(() => {});
}
function roundRect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function wrapText(g, text, max) {
  const out = [];
  for (const para of String(text).split(/\n+/)) {
    let line = "";
    for (const w of para.trim().split(/\s+/).filter(Boolean)) {
      const t = line ? line + " " + w : w;
      if (g.measureText(t).width > max && line) { out.push(line); line = w; } else line = t;
    }
    if (line) out.push(line);
  }
  return out;
}
function drawDeco(g, W, H, deco, color, alpha) {
  const u = W / 1240;
  g.save(); g.globalAlpha = alpha; g.fillStyle = color; g.strokeStyle = color;
  if (deco === "Rayas") {
    g.globalAlpha = Math.min(alpha, 0.6); g.lineWidth = 34 * u;
    for (let x = -H; x < W + H; x += 110 * u) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + H, H); g.stroke(); }
  } else if (deco === "Lunares") {
    const s = 120 * u;
    for (let y = s / 2, row = 0; y < H + s; y += s, row++)
      for (let x = (row % 2 ? s : s / 2); x < W + s; x += s) { g.beginPath(); g.arc(x, y, 16 * u, 0, Math.PI * 2); g.fill(); }
  } else if (deco === "Estrellas") {
    let seed = 7; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
    const n = Math.round(46 * (H / W) / 1.414);
    for (let i = 0; i < n; i++) { const r = (14 + rnd() * 30) * u; sparkle(g, rnd() * W, rnd() * H, r); }
  } else if (deco === "Marco") {
    g.globalAlpha = Math.max(alpha, 0.55); g.lineWidth = 6 * u; const m = 70 * u;
    g.strokeRect(m, m, W - 2 * m, H - 2 * m); g.lineWidth = 2 * u; g.strokeRect(m + 22 * u, m + 22 * u, W - 2 * m - 44 * u, H - 2 * m - 44 * u);
  }
  g.restore();
}
function sparkle(g, cx, cy, r) { // destellos del adorno (como en el Cuaderno)
  const v = r * 1.12, hz = r * 0.72, k = r * 0.09;
  g.beginPath(); g.moveTo(cx, cy - v);
  g.quadraticCurveTo(cx + k, cy - k, cx + hz, cy); g.quadraticCurveTo(cx + k, cy + k, cx, cy + v);
  g.quadraticCurveTo(cx - k, cy + k, cx - hz, cy); g.quadraticCurveTo(cx - k, cy - k, cx, cy - v);
  g.closePath(); g.fill();
}
async function drawImageFx(g, W, H, src, fx) {
  let img; try { img = await imgOf(src); } catch { return false; }
  const rot = ((fx.rot || 0) % 360 + 360) % 360, side = rot % 180 !== 0;
  const iw = side ? img.height : img.width, ih = side ? img.width : img.height;
  const s = Math.max(W / iw, H / ih) * (fx.z || 1), w = iw * s, h = ih * s;
  const cx = W / 2 + (fx.x || 0) * W, cy = H / 2 + (fx.y || 0) * H;
  g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip();
  g.translate(cx, cy); g.rotate(rot * Math.PI / 180); if (fx.flip) g.scale(-1, 1);
  const dw = side ? h : w, dh = side ? w : h;
  g.drawImage(img, -dw / 2, -dh / 2, dw, dh);
  g.restore(); return true;
}
let hit = { title: null, stickers: [] }; // dónde quedó cada cosa (en px de la portada), para tocar y arrastrar
async function drawCover(g, W, H, { back = false, preview = false } = {}) {
  const c = S.cover, u = W / 1240;
  if (back) {
    g.fillStyle = backColor(); g.fillRect(0, 0, W, H);
    if (c.kind === "color" && !S.back.color) drawDeco(g, W, H, c.deco, c.decoColor || inkFor(c.color), c.decoColor ? 0.9 : 0.16);
    return;
  }
  g.fillStyle = c.kind === "color" ? c.color : "#EDE6F0"; g.fillRect(0, 0, W, H);
  if (c.kind === "img" || c.kind === "lin") {
    const src = c.kind === "img" ? (c.img ? "img:" + c.img : null) : c.design;
    const ok = src && await drawImageFx(g, W, H, src, c.kind === "img" ? c.fx : { z: 1 });
    if (!ok && preview) {
      g.fillStyle = "#77707D"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `500 ${48 * u}px "DM Sans", sans-serif`;
      g.fillText(c.kind === "img" ? (c.img ? "La imagen llega aparte" : "Sube tu imagen") : "Elige un diseño", W / 2, H * 0.78);
    }
  }
  const onColor = c.kind === "color";
  if (c.deco !== "Liso") drawDeco(g, W, H, c.deco, c.decoColor || (onColor ? inkFor(c.color) : "#FFFFFF"), c.decoColor ? 0.9 : onColor ? 0.16 : 0.85);
  const ink = c.title.color || (onColor ? (c.box.on ? inkFor(c.box.color || "#FFFFFF") : inkFor(c.color)) : "#4A3A57");
  const boxOn = c.box.on || (!onColor && c.title.on); // sobre una imagen el título lleva recuadro para que se lea
  hit.title = null;
  if (c.title.on && c.title.text.trim()) {
    const f = FONTS.find(x => x[0] === c.title.font) || FONTS[0], css = sz => f[1].replace("{s}", sz);
    await document.fonts.load(css(96)).catch(() => {});
    let size = 112 * u * (c.title.scale || 1); g.font = css(size);
    let lines = wrapText(g, c.title.text, W - 220 * u);
    while ((lines.length > 4 || Math.max(...lines.map(l => g.measureText(l).width)) > W - 160 * u) && size > 30 * u) { size -= 6 * u; g.font = css(size); lines = wrapText(g, c.title.text, W - 220 * u); }
    const lh = size * 1.18, cx = c.title.x * W, cy = c.title.y * H;
    const tw = Math.max(...lines.map(l => g.measureText(l).width)), th = lines.length * lh;
    const bw = tw + 90 * u, bh = th + 50 * u;
    if (boxOn) {
      g.save(); g.globalAlpha = 0.94; g.fillStyle = c.box.color || (onColor ? "#FFFFFF" : "#FAF6F2");
      roundRect(g, cx - bw / 2, cy - bh / 2, bw, bh, 28 * u); g.fill(); g.restore();
    }
    g.fillStyle = ink; g.textAlign = "center"; g.textBaseline = "middle";
    lines.forEach((l, i) => g.fillText(l, cx, cy - th / 2 + lh / 2 + i * lh));
    hit.title = { x: cx - bw / 2, y: cy - bh / 2, w: bw, h: bh };
    if (c.star.on) {
      const sy = cy + bh / 2 + 70 * u, color = c.star.color || (onColor ? inkFor(c.color) : "#FFFFFF");
      await drawStar(g, cx, sy, 96 * u * Math.min(1.4, c.title.scale || 1), color);
      hit.title.h += 130 * u;
    }
  } else if (c.star.on) {
    await drawStar(g, c.title.x * W, c.title.y * H, 110 * u, c.star.color || (onColor ? inkFor(c.color) : "#FFFFFF"));
  }
  hit.stickers = [];
  for (const s of c.stickers) {
    let img; try { img = await imgOf(s.src); } catch { hit.stickers.push(null); continue; }
    const w = s.w * W, h = w * img.height / img.width;
    g.save(); g.translate(s.x * W, s.y * H); g.rotate((s.rot || 0) * Math.PI / 180); if (s.flip) g.scale(-1, 1);
    g.drawImage(img, -w / 2, -h / 2, w, h); g.restore();
    hit.stickers.push({ x: s.x * W - w / 2, y: s.y * H - h / 2, w, h });
  }
}

/* ---------- anillado en la vista previa ---------- */
function drawRings(g, x0, y0, len, horizontal, pxmm, at, mirror = false) {
  // at: dónde está el borde del papel; los anillos salen hacia afuera (gutter)
  const type = S.ring.type, color = S.ring.color, pitch = (type === "doble" ? 8.47 : 6.35) * pxmm;
  const n = Math.max(2, Math.floor((len - 10 * pxmm) / pitch)), start = (len - (n - 1) * pitch) / 2;
  const inset = 5 * pxmm, out = 6 * pxmm, dir = mirror ? 1 : -1;
  g.save(); g.lineCap = "round";
  for (let i = 0; i < n; i++) {
    const p = start + i * pitch;
    // agujero
    g.fillStyle = "rgba(40,30,50,.55)";
    const hx = horizontal ? x0 + p : at - dir * inset, hy = horizontal ? at - dir * inset : y0 + p;
    if (type === "doble") { const a = 1.6 * pxmm, b = 2.6 * pxmm; horizontal ? g.fillRect(hx - a / 2, hy - b / 2, a, b) : g.fillRect(hx - b / 2, hy - a / 2, b, a); }
    else { g.beginPath(); g.arc(hx, hy, 1.6 * pxmm, 0, Math.PI * 2); g.fill(); }
    // alambre o espiral: un arco que sale del agujero y da la vuelta por el borde
    const wires = type === "doble" ? [-0.55, 0.55] : [0];
    for (const off of wires) {
      const o = off * pxmm, slant = type === "doble" ? 0 : pitch * 0.35;
      g.beginPath();
      if (horizontal) {
        g.moveTo(hx + o, hy);
        g.bezierCurveTo(hx + o, at + dir * out, hx + o + slant, at + dir * out, hx + o + slant, at + dir * 0.5 * pxmm);
      } else {
        g.moveTo(hx, hy + o);
        g.bezierCurveTo(at + dir * out, hy + o, at + dir * out, hy + o + slant, at + dir * 0.5 * pxmm, hy + o + slant);
      }
      g.strokeStyle = "rgba(30,25,35,.35)"; g.lineWidth = (type === "espiral" ? 1.5 : 0.9) * pxmm + 1.2; g.stroke();
      g.strokeStyle = color; g.lineWidth = (type === "espiral" ? 1.5 : 0.9) * pxmm; g.stroke();
    }
  }
  g.restore();
}

/* ---------- vista previa ---------- */
const cv = $("cv"), pg = $("pg");
let geo = { gut: 0, side: "costado", W: 0, H: 0, ox: 0, oy: 0 };
let painting = false, again = false;
async function paint() {
  if (painting) { again = true; return; }
  painting = true;
  try { do { again = false; await paintOnce(); } while (again); }
  finally { painting = false; }
  paintSummary();
}
async function paintOnce() {
  const [wmm, hmm] = dims(), W = 900, H = Math.round(W * hmm / wmm), pxmm = W / wmm;
  const side = S.ring.side, gut = Math.round(9 * pxmm), back = view === "contra";
  const cw = side === "costado" ? W + gut : W, ch = side === "arriba" ? H + gut : H;
  const ox = side === "costado" && !back ? gut : 0, oy = side === "arriba" ? gut : 0;
  const off = document.createElement("canvas"); off.width = cw; off.height = ch;
  const g = off.getContext("2d");
  g.save(); g.translate(ox, oy); g.beginPath(); g.rect(0, 0, W, H); g.clip();
  await drawCover(g, W, H, { back, preview: true });
  g.restore();
  if (side === "costado") drawRings(g, 0, oy, H, false, pxmm, back ? W : gut, back);
  else drawRings(g, ox, 0, W, true, pxmm, gut, false);
  if (!back && sel) drawSelection(g, ox, oy);
  if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
  cv.getContext("2d").clearRect(0, 0, cw, ch);
  cv.getContext("2d").drawImage(off, 0, 0);
  geo = { gut, side, W, H, ox, oy };
}
function selBox() {
  if (!sel) return null;
  if (sel.k === "title") return hit.title;
  return hit.stickers[sel.i] || null;
}
function drawSelection(g, ox, oy) {
  const b = selBox(); if (!b) return;
  const r = 22;
  g.save(); g.translate(ox, oy);
  g.setLineDash([10, 8]); g.lineWidth = 3; g.strokeStyle = "#9A72B5"; g.strokeRect(b.x, b.y, b.w, b.h); g.setLineDash([]);
  // quitar (arriba a la derecha) y agrandar (abajo a la derecha)
  g.fillStyle = "#fff"; g.strokeStyle = "#9B3B5A"; g.lineWidth = 3;
  g.beginPath(); g.arc(b.x + b.w, b.y, r, 0, Math.PI * 2); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(b.x + b.w - 8, b.y - 8); g.lineTo(b.x + b.w + 8, b.y + 8); g.moveTo(b.x + b.w + 8, b.y - 8); g.lineTo(b.x + b.w - 8, b.y + 8); g.stroke();
  g.strokeStyle = "#694E7B"; g.beginPath(); g.arc(b.x + b.w, b.y + b.h, r, 0, Math.PI * 2); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(b.x + b.w - 8, b.y + b.h + 8); g.lineTo(b.x + b.w + 8, b.y + b.h - 8); g.moveTo(b.x + b.w + 1, b.y + b.h - 8); g.lineTo(b.x + b.w + 8, b.y + b.h - 8); g.lineTo(b.x + b.w + 8, b.y + b.h - 1); g.stroke();
  g.restore();
}

/* ---------- tocar y arrastrar sobre la portada ---------- */
function toCover(e) {
  const r = cv.getBoundingClientRect();
  return { x: (e.clientX - r.left) * cv.width / r.width - geo.ox, y: (e.clientY - r.top) * cv.height / r.height - geo.oy };
}
const inside = (p, b, pad = 0) => b && p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad;
const near = (p, x, y, r = 34) => Math.hypot(p.x - x, p.y - y) <= r;
function hitTest(p) {
  if (view !== "tapa") return null;
  const b = selBox();
  if (b && near(p, b.x + b.w, b.y)) return { act: "remove" };
  if (b && near(p, b.x + b.w, b.y + b.h)) return { act: "resize" };
  for (let i = hit.stickers.length - 1; i >= 0; i--) if (inside(p, hit.stickers[i])) return { act: "move", k: "sticker", i };
  if (inside(p, hit.title, 6)) return { act: "move", k: "title" };
  if (S.cover.kind === "img" && S.cover.img) return { act: "pan" };
  return null;
}
let drag = null;
cv.addEventListener("touchstart", e => { if (e.touches.length === 1) { const p = toCover(e.touches[0]); if (hitTest(p)) e.preventDefault(); } }, { passive: false });
cv.addEventListener("pointerdown", e => {
  const p = toCover(e), h = hitTest(p);
  if (!h) { if (sel) { sel = null; refreshSel(); paint(); } return; }
  e.preventDefault();
  if (h.act === "remove") { removeSel(); return; }
  if (h.act === "move") { sel = { k: h.k, i: h.i }; refreshSel(); }
  const W = geo.W, H = geo.H, b = selBox();
  drag = { h, p0: p, W, H, startT: { ...S.cover.title }, startS: sel?.k === "sticker" ? { ...S.cover.stickers[sel.i] } : null, startFx: { ...S.cover.fx }, b: b && { ...b } };
  cv.setPointerCapture(e.pointerId);
  paint();
});
cv.addEventListener("pointermove", e => {
  if (!drag) { const h = hitTest(toCover(e)); cv.style.cursor = !h ? "default" : h.act === "remove" ? "pointer" : h.act === "resize" ? "nwse-resize" : "move"; return; }
  const p = toCover(e), dx = (p.x - drag.p0.x) / drag.W, dy = (p.y - drag.p0.y) / drag.H, h = drag.h;
  if (h.act === "pan") { S.cover.fx.x = clamp(drag.startFx.x + dx, -1, 1); S.cover.fx.y = clamp(drag.startFx.y + dy, -1, 1); }
  else if (h.act === "move" && sel?.k === "title") { S.cover.title.x = clamp(drag.startT.x + dx, 0.05, 0.95); S.cover.title.y = clamp(drag.startT.y + dy, 0.05, 0.95); }
  else if (h.act === "move" && sel?.k === "sticker") { const s = S.cover.stickers[sel.i]; s.x = clamp(drag.startS.x + dx, 0, 1); s.y = clamp(drag.startS.y + dy, 0, 1); }
  else if (h.act === "resize" && drag.b) {
    const k = clamp((drag.b.w + (p.x - drag.p0.x)) / drag.b.w, 0.2, 5);
    if (sel.k === "title") S.cover.title.scale = clamp(drag.startT.scale * k, 0.4, 2.5);
    else S.cover.stickers[sel.i].w = clamp(drag.startS.w * k, 0.04, 1);
  }
  paint();
});
const endDrag = () => { if (!drag) return; drag = null; commit(); refreshSel(); syncForm(); };
cv.addEventListener("pointerup", endDrag);
cv.addEventListener("pointercancel", endDrag);
function removeSel() {
  if (!sel) return;
  change(st => { if (sel.k === "title") st.cover.title.on = false; else st.cover.stickers.splice(sel.i, 1); });
  const what = sel.k === "title" ? "Título quitado" : "Sticker quitado";
  sel = null; refresh(); toast(what, true);
}

/* ---------- barra de lo elegido (debajo de la vista previa) ---------- */
function refreshSel() {
  const bar = $("selbar"), c = S.cover;
  if (view !== "tapa") { bar.hidden = true; return; }
  if (sel?.k === "sticker" && c.stickers[sel.i]) {
    const s = c.stickers[sel.i];
    bar.innerHTML = `<div class="row"><b>Sticker</b></div>
      <label class="lab">Tamaño<input type="range" id="sW" min="0.04" max="1" step="0.01" value="${s.w}"></label>
      <label class="lab">Girar<input type="range" id="sR" min="-180" max="180" step="1" value="${s.rot || 0}"></label>
      <div class="row"><button class="ib" type="button" id="sF">Espejar</button><button class="ib" type="button" id="sUp">Al frente</button><button class="ib" type="button" id="sDn">Atrás</button><button class="ib x" type="button" id="sX">Quitar</button></div>`;
    $("sW").oninput = e => { s.w = +e.target.value; commitSoon(); paint(); };
    $("sR").oninput = e => { s.rot = +e.target.value; commitSoon(); paint(); };
    $("sF").onclick = () => change(() => { s.flip = !s.flip; });
    $("sUp").onclick = () => change(st => { const [x] = st.cover.stickers.splice(sel.i, 1); st.cover.stickers.push(x); sel.i = st.cover.stickers.length - 1; });
    $("sDn").onclick = () => change(st => { const [x] = st.cover.stickers.splice(sel.i, 1); st.cover.stickers.unshift(x); sel.i = 0; });
    $("sX").onclick = removeSel;
    bar.hidden = false; return;
  }
  if (sel?.k === "title" && c.title.on) {
    bar.innerHTML = `<div class="row"><b>Título</b></div>
      <label class="lab">Tamaño<input type="range" id="tW" min="0.4" max="2.5" step="0.05" value="${c.title.scale}"></label>
      <div class="row"><button class="ib" type="button" id="tC">Centrar</button><button class="ib x" type="button" id="tX2">Quitar</button></div>`;
    $("tW").oninput = e => { c.title.scale = +e.target.value; commitSoon(); paint(); $("tSize").value = c.title.scale; };
    $("tC").onclick = () => change(st => { st.cover.title.x = 0.5; });
    $("tX2").onclick = removeSel;
    bar.hidden = false; return;
  }
  if (c.kind === "img" && c.img) {
    bar.innerHTML = `<div class="row"><b>Imagen</b></div>
      <label class="lab">Acercar<input type="range" id="iZ" min="1" max="4" step="0.05" value="${c.fx.z}"></label>
      <div class="row"><button class="ib" type="button" id="iF">Espejar</button><button class="ib" type="button" id="iR">Girar</button><button class="ib" type="button" id="iC">Centrar</button><button class="ib x" type="button" id="iX">Quitar imagen</button></div>`;
    $("iZ").oninput = e => { c.fx.z = +e.target.value; commitSoon(); paint(); };
    $("iF").onclick = () => change(st => { st.cover.fx.flip = !st.cover.fx.flip; });
    $("iR").onclick = () => change(st => { st.cover.fx.rot = ((st.cover.fx.rot || 0) + 90) % 360; });
    $("iC").onclick = () => change(st => { st.cover.fx.x = 0; st.cover.fx.y = 0; st.cover.fx.z = 1; });
    $("iX").onclick = () => { change(st => { st.cover.img = null; }); toast("Imagen quitada", true); };
    bar.hidden = false; return;
  }
  bar.hidden = true;
}

/* ---------- hojas: miniaturas y vista grande ---------- */
const THUMB = {}; let thumbKey = "", thumbJob = null;
async function pdfRender(bytes, pages, width) {
  const task = pdfjsLib.getDocument({ ...DOC_OPTS, data: bytes });
  const pdf = await task.promise, out = [];
  try {
    for (const n of pages) {
      const page = await pdf.getPage(n), vp1 = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: width / vp1.width });
      const c = document.createElement("canvas"); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
      const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: g, canvas: c, viewport: vp }).promise;
      out.push(c);
    }
  } finally { task.destroy(); }
  return out;
}
function thumbs() {
  const [wmm, hmm] = dims(), key = `${wmm}x${hmm}|${S.paper.color}`;
  if (key === thumbKey && thumbJob) return thumbJob;
  thumbKey = key;
  thumbJob = (async () => {
    const doc = await PDFDocument.create();
    for (const [k] of TYPES) await drawPaper(doc.addPage([wmm * MM, hmm * MM]), styleKey(k), doc, S.paper.color || null);
    const cs = await pdfRender(await doc.save(), TYPES.map((_, i) => i + 1), 150);
    TYPES.forEach(([k], i) => { THUMB[key + k] = cs[i].toDataURL("image/png"); });
    return key;
  })().catch(err => { console.error(err); thumbJob = null; thumbKey = ""; });
  return thumbJob;
}
let pageJob = 0;
async function paintPage() {
  const job = ++pageJob, sec = S.secs[curSec] || S.secs[0];
  const bytes = await printPdf({ only: sec.type });
  if (job !== pageJob) return;
  const [c] = await pdfRender(bytes, [1], 900);
  if (job !== pageJob) return;
  const [wmm] = dims(), pxmm = c.width / wmm, side = S.ring.side;
  const gut = Math.round(9 * pxmm);
  pg.width = side === "costado" ? c.width + gut : c.width; pg.height = side === "arriba" ? c.height + gut : c.height;
  const g = pg.getContext("2d"); g.clearRect(0, 0, pg.width, pg.height);
  const ox = side === "costado" ? gut : 0, oy = side === "arriba" ? gut : 0;
  g.drawImage(c, ox, oy);
  if (side === "costado") drawRings(g, 0, oy, c.height, false, pxmm, gut, false);
  else drawRings(g, ox, 0, c.width, true, pxmm, gut, false);
  $("cap").textContent = `${sec.name ? sec.name + " · " : ""}${TYPE_NAME[sec.type]} · ${sec.hojas} hojas`;
}

/* ---------- archivo para imprimir ---------- */
function safeText(font, s) {
  let out = "";
  for (const ch of String(s)) { try { font.encodeText(ch); out += ch; } catch {} }
  return out.trim();
}
const hexRgb = hex => rgb(...[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255));
async function coverJpg(back) {
  const [wmm, hmm] = dims(), W = Math.round(wmm / 25.4 * 220), H = Math.round(hmm / 25.4 * 220);
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  await drawCover(c.getContext("2d"), W, H, { back });
  const blob = await new Promise(r => c.toBlob(r, "image/jpeg", 0.9));
  return new Uint8Array(await blob.arrayBuffer());
}
/** El cuaderno entero listo para imprenta (o una sola hoja con `only`, para la vista previa). */
async function printPdf({ only = null } = {}) {
  const [wmm, hmm] = dims(), w = wmm * MM, h = hmm * MM, bm = A.margenAnillado * MM, side = S.ring.side;
  const cw = side === "costado" ? w - bm : w, ch = side === "arriba" ? h - bm : h;
  const doc = await PDFDocument.create();
  doc.setTitle(`Cuaderno ${S.client.name || ""}`.trim()); doc.setProducer("Arma tu cuaderno · Lin Papelería");
  const src = await PDFDocument.create(), made = new Map();
  const types = only ? [only] : [...new Set(S.secs.map(s => s.type))];
  for (const t of types) { const p = src.addPage([cw, ch]); await drawPaper(p, styleKey(t), src, S.paper.color || null); made.set(t, p); }
  const emb = await doc.embedPages(types.map(t => made.get(t)));
  const E = new Map(types.map((t, i) => [t, emb[i]]));
  const bg = S.paper.color ? hexRgb(S.paper.color) : null;
  const sheet = (t, backSide) => {
    const p = doc.addPage([w, h]);
    if (bg) p.drawRectangle({ x: 0, y: 0, width: w, height: h, color: bg });
    const x = side === "costado" && !backSide ? bm : 0, y = side === "arriba" && backSide ? bm : 0;
    p.drawPage(E.get(t), { x, y, width: cw, height: ch });
  };
  if (only) { sheet(only, false); return doc.save(); }
  const two = S.paper.print === "doble";
  doc.addPage([w, h]).drawImage(await doc.embedJpg(await coverJpg(false)), { x: 0, y: 0, width: w, height: h });
  const F = await doc.embedFont(StandardFonts.HelveticaBold), sepBg = coverBase();
  for (const s of S.secs) {
    if (sepCount()) {
      const p = doc.addPage([w, h]); p.drawRectangle({ x: 0, y: 0, width: w, height: h, color: hexRgb(sepBg) });
      const text = safeText(F, s.name || TYPE_NAME[s.type]), size = Math.min(34, w / 12), tw = F.widthOfTextAtSize(text, size);
      if (text) p.drawText(text, { x: (w - tw) / 2 + (side === "costado" ? bm / 2 : 0), y: h / 2, size, font: F, color: hexRgb(inkFor(sepBg)) });
      if (two) doc.addPage([w, h]);
    }
    for (let i = 0; i < s.hojas; i++) { sheet(s.type, false); if (two) sheet(s.type, true); }
  }
  doc.addPage([w, h]).drawImage(await doc.embedJpg(await coverJpg(true)), { x: 0, y: 0, width: w, height: h });
  return doc.save();
}
async function downloadPdf(btn) {
  const was = btn.textContent; btn.disabled = true; btn.textContent = "Armando el archivo…";
  try {
    const bytes = await printPdf();
    const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
    const a = document.createElement("a"); a.href = url;
    a.download = `Cuaderno ${sizeOf(S.size).nombre}${S.client.name ? " - " + S.client.name : ""}.pdf`;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (err) { console.error(err); toast("No se pudo armar el archivo. Prueba de nuevo."); }
  finally { btn.disabled = false; btn.textContent = was; }
}

/* ---------- pedido, precio y link ---------- */
function price() {
  const P = A.precios, t = P.tamanos?.[S.size] || { base: 0, hoja: 0 }, H = totalHojas();
  let tot = (t.base || 0) + (t.hoja || 0) * H;
  if (S.paper.print === "doble") tot += (P.dobleFaz || 0) * H;
  if (S.paper.color) tot += (P.papelColor || 0) * H;
  tot += P.anillados?.[S.ring.type] || 0;
  tot += P.tapas?.[S.tapa] || 0;
  tot += (P.separador || 0) * sepCount();
  if (S.cover.kind === "img") tot += P.imagenPropia || 0;
  return tot;
}
function lines() {
  const [wmm, hmm] = dims(), z = sizeOf(S.size), r = ringOf(S.ring.type), t = tapaOf(S.tapa), c = S.cover, H = totalHojas();
  const cover = c.kind === "color" ? `color ${nameOf(COVER_COLORS, c.color).toLowerCase()} (${c.color})` : c.kind === "lin" ? `diseño de Lin "${(DESIGNS.find(d => d.url === c.design) || {}).nombre || "elegido"}"` : "con mi imagen";
  const bits = [];
  if (c.deco !== "Liso") bits.push("adorno " + c.deco.toLowerCase());
  if (c.title.on && c.title.text.trim()) bits.push(`título "${c.title.text.trim().replace(/\n+/g, " ")}" en ${c.title.font}${c.box.on ? " con recuadro" : ""}`);
  else bits.push("sin título");
  if (c.star.on) bits.push("estrella");
  if (c.stickers.length) bits.push(c.stickers.length === 1 ? "1 sticker" : c.stickers.length + " stickers");
  const out = [
    ["Tamaño", `${z.nombre} (${cm(wmm)} × ${cm(hmm)} cm), ${S.orient === "h" ? "apaisado" : "vertical"}`],
    ["Anillado", `${r.nombre} ${r.detalle}, ${nameOf(A.coloresAnillado, S.ring.color).toLowerCase()}, ${S.ring.side === "arriba" ? "arriba" : "al costado"}`],
    ["Tapas", `${t.nombre.toLowerCase()} (${t.detalle})`],
    ["Portada", `${cover}; ${bits.join(", ")}`],
    ["Contratapa", S.back.color ? `color ${nameOf(LIST_COLORS, S.back.color).toLowerCase()} (${S.back.color})` : "igual a la tapa"],
    ["Hojas", `${H} ${S.paper.print === "doble" ? "doble faz" : "simple faz"}, papel ${nameOf(PAPER_BGS, S.paper.color).toLowerCase()}`]
  ];
  return { out, secs: S.secs.map(s => `${s.name ? s.name + ": " : ""}${TYPE_NAME[s.type]} · ${s.hojas} hojas`) };
}
function hojasOk() { const H = totalHojas(); return H >= A.hojasMin && H <= A.hojasMax; }
async function code() { // el pedido entero en el link (sin las imágenes subidas)
  const json = JSON.stringify(S);
  try {
    const cs = new Blob([json]).stream().pipeThrough(new CompressionStream("deflate-raw"));
    const buf = new Uint8Array(await new Response(cs).arrayBuffer());
    let bin = ""; buf.forEach(b => { bin += String.fromCharCode(b); });
    return "z" + btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  } catch { return "j" + btoa(unescape(encodeURIComponent(json))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
}
async function decode(s) {
  const b64 = s.slice(1).replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "===".slice((b64.length + 3) % 4));
  if (s[0] === "j") return JSON.parse(decodeURIComponent(escape(bin)));
  const bytes = Uint8Array.from(bin, ch => ch.charCodeAt(0));
  const ds = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return JSON.parse(await new Response(ds).text());
}
let linkJob = 0;
async function paintSummary() {
  const { out, secs } = lines(), H = totalHojas(), tot = price(), ok = hojasOk();
  $("order").innerHTML = `<ul>${out.map(([k, v]) => `<li><b>${esc(k)}:</b> ${esc(v)}</li>`).join("")}</ul>
    <ul>${secs.map(s => `<li>${esc(s)}</li>`).join("")}</ul>
    ${sepCount() ? `<p>Con ${sepCount()} separadores de color.</p>` : ""}
    ${ok ? "" : `<p class="warn">El cuaderno lleva de ${A.hojasMin} a ${A.hojasMax} hojas. Ahora tiene ${H}.</p>`}
    <p><b>Total:</b> ${tot > 0 ? money(tot) : "te paso el precio por WhatsApp"}</p>`;
  $("tot").textContent = tot > 0 ? money(tot) : "A confirmar";
  $("hojasSum").innerHTML = `${H} hojas${S.paper.print === "doble" ? ` (${H * 2} páginas)` : ""}${ok ? "" : ` <span class="warn">· de ${A.hojasMin} a ${A.hojasMax}</span>`}`;
  const job = ++linkJob, link = location.origin + location.pathname + "#p=" + await code();
  if (job !== linkJob) return;
  const imgs = [S.cover.kind === "img" && S.cover.img ? "la imagen de la portada" : "", S.cover.stickers.some(s => s.src.startsWith("img:")) ? "mis stickers" : ""].filter(Boolean);
  const msg = ["¡Hola Lin! Quiero este cuaderno:", "", ...out.map(([k, v]) => `• ${k}: ${v}`), ...secs.map(s => `   – ${s}`),
    ...(sepCount() ? [`• Separadores: ${sepCount()}`] : []),
    ...(tot > 0 ? [`• Total: ${money(tot)}`] : []),
    ...(S.client.name.trim() ? ["", `Nombre: ${S.client.name.trim()}`] : []),
    ...(S.client.note.trim() ? [`Nota: ${S.client.note.trim()}`] : []),
    ...(imgs.length ? ["", `Te mando por acá ${imgs.join(" y ")}.`] : []),
    "", `Mi diseño: ${link}`].join("\n");
  const href = `https://wa.me/${A.whatsapp}?text=${encodeURIComponent(msg)}`;
  for (const id of ["send", "send2"]) {
    const a = $(id); a.href = ok ? href : "#"; a.setAttribute("aria-disabled", String(!ok));
    a.onclick = ok ? null : e => { e.preventDefault(); toast(`El cuaderno lleva de ${A.hojasMin} a ${A.hojasMax} hojas`); };
    a.style.opacity = ok ? "" : ".5";
  }
}

/* ---------- formulario ---------- */
function opts(box, items, get, set) {
  box.innerHTML = items.map(([v, label, small]) => `<button class="opt" type="button" data-v="${esc(v)}">${esc(label)}${small ? `<small>${esc(small)}</small>` : ""}</button>`).join("");
  box.onclick = e => { const b = e.target.closest("button[data-v]"); if (b) set(b.dataset.v); };
  box._sync = () => box.querySelectorAll("button[data-v]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.v === String(get()))));
  syncers.push(box._sync);
}
function swatches(box, list, get, set, { auto = null } = {}) {
  const items = [...(auto ? [["", auto]] : []), ...list];
  box.innerHTML = items.map(([name, hex]) => hex || !auto ? `<button class="sw" type="button" data-h="${esc(hex)}" aria-label="${esc(name)}" title="${esc(name)}" style="background:${hex || "#fff"}"></button>`
    : `<button class="sw" type="button" data-h="" aria-label="${esc(name)}" title="${esc(name)}" style="background:repeating-linear-gradient(45deg,#fff 0 5px,#E6DDE4 5px 10px)"></button>`).join("") +
    `<label class="pick" title="Otro color"><input type="color" aria-label="Otro color"></label>`;
  box.onclick = e => { const b = e.target.closest("button[data-h]"); if (b) set(b.dataset.h || null); };
  const inp = box.querySelector("input");
  inp.oninput = () => { set(inp.value.toUpperCase(), true); };
  inp.onchange = () => commit();
  box._sync = () => {
    const cur = (get() || "").toLowerCase(); let found = false;
    box.querySelectorAll("button[data-h]").forEach(b => { const on = b.dataset.h.toLowerCase() === cur; found ||= on; b.setAttribute("aria-pressed", String(on)); });
    box.querySelector(".pick").style.boxShadow = !found && cur ? "0 0 0 3px #9A72B5" : "";
    if (cur && /^#[0-9a-f]{6}$/.test(cur)) inp.value = cur;
  };
  syncers.push(box._sync);
}
const syncers = [];
let DESIGNS = [], STICKERS = [];
function buildForm() {
  opts($("sizes"), A.tamanos.map(t => [t.id, t.nombre, `${cm(t.mm[0])} × ${cm(t.mm[1])} cm`]), () => S.size, v => change(st => { st.size = v; }));
  opts($("orient"), [["v", "Vertical"], ["h", "Apaisado"]], () => S.orient, v => change(st => { st.orient = v; }));
  opts($("rings"), A.anillados.map(r => [r.id, r.nombre, r.detalle]), () => S.ring.type, v => change(st => { st.ring.type = v; }));
  swatches($("ringColors"), A.coloresAnillado, () => S.ring.color, (h, live) => change(st => { st.ring.color = h || A.coloresAnillado[0][1]; }, { soon: live, form: !live }));
  opts($("ringSide"), [["costado", "Al costado"], ["arriba", "Arriba"]], () => S.ring.side, v => change(st => { st.ring.side = v; }));
  opts($("tapas"), A.tapas.map(t => [t.id, t.nombre, t.detalle]), () => S.tapa, v => change(st => { st.tapa = v; }));
  opts($("coverKind"), [["color", "Color"], ...(DESIGNS.length ? [["lin", "Diseños de Lin"]] : []), ["img", "Mi imagen"]], () => S.cover.kind, v => change(st => {
    st.cover.kind = v; if (v === "lin" && !st.cover.design && DESIGNS[0]) st.cover.design = DESIGNS[0].url;
  }));
  swatches($("coverColors"), COVER_COLORS, () => S.cover.color, (h, live) => change(st => { st.cover.color = h || "#9A72B5"; }, { soon: live, form: !live }));
  $("designs").innerHTML = DESIGNS.map(d => `<button type="button" data-u="${esc(d.url)}" aria-label="${esc(d.nombre)}" title="${esc(d.nombre)}"><img src="${esc(d.url)}" alt="" loading="lazy"></button>`).join("");
  $("designs").onclick = e => { const b = e.target.closest("button[data-u]"); if (b) change(st => { st.cover.design = b.dataset.u; }); };
  syncers.push(() => $("designs").querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.u === S.cover.design))));
  opts($("decos"), DECOS.map(d => [d, d]), () => S.cover.deco, v => change(st => { st.cover.deco = v; }));
  swatches($("decoColors"), [...INKS, ...COVER_COLORS], () => S.cover.decoColor, (h, live) => change(st => { st.cover.decoColor = h; }, { soon: live, form: !live }), { auto: "Automático" });
  $("font").innerHTML = FONTS.map(([n, css]) => `<option value="${esc(n)}" style="font:${css.replace("{s}", 18)}">${esc(n)}</option>`).join("");
  $("font").onchange = e => change(st => { st.cover.title.font = e.target.value; });
  $("title").oninput = e => change(st => { st.cover.title.text = e.target.value; }, { soon: true, form: false });
  $("title").onblur = commit;
  $("titleX").onclick = () => { change(st => { st.cover.title.on = false; }); if (sel?.k === "title") sel = null; refresh(); toast("Título quitado", true); };
  $("titleBack").onclick = () => { change(st => { st.cover.title.on = true; if (!st.cover.title.text.trim()) st.cover.title.text = "Mi cuaderno"; }); $("title").focus(); };
  swatches($("inkColors"), [...INKS, ...COVER_COLORS], () => S.cover.title.color, (h, live) => change(st => { st.cover.title.color = h; }, { soon: live, form: !live }), { auto: "Automático" });
  $("tSize").oninput = e => change(st => { st.cover.title.scale = +e.target.value; }, { soon: true, form: false });
  $("boxOn").onchange = e => change(st => { st.cover.box.on = e.target.checked; });
  swatches($("boxColors"), [["Blanco", "#FFFFFF"], ...COVER_COLORS], () => S.cover.box.color, (h, live) => change(st => { st.cover.box.color = h; st.cover.box.on = true; }, { soon: live, form: !live }), { auto: "Automático" });
  $("starOn").onchange = e => change(st => { st.cover.star.on = e.target.checked; });
  $("stickers").innerHTML = STICKERS.map(s => `<button type="button" data-s="${esc(s.url)}" aria-label="Sticker ${esc(s.nombre)}" title="${esc(s.nombre)}"><img src="${esc(s.url)}" alt="" loading="lazy"></button>`).join("");
  $("stickers").onclick = e => { const b = e.target.closest("button[data-s]"); if (b) addSticker(b.dataset.s); };
  swatches($("backColors"), [...COVER_COLORS, ["Blanco", "#FFFFFF"]], () => S.back.color, (h, live) => change(st => { st.back.color = h; }, { soon: live, form: !live }), { auto: "Igual a la tapa" });
  opts($("print"), [["doble", "Doble faz", "de los dos lados"], ["simple", "Simple faz", "de un lado"]], () => S.paper.print, v => change(st => { st.paper.print = v; }));
  swatches($("paperColors"), PAPER_BGS.filter(([, h]) => h), () => S.paper.color, (h, live) => change(st => { st.paper.color = h || ""; }, { soon: live, form: !live }), { auto: "Blanco" });
  $("seps").onchange = e => change(st => { st.seps = e.target.checked; });
  $("addSec").onclick = () => { change(st => { st.secs.push({ id: uid(), type: "punteada", hojas: 20, name: "" }); }); curSec = S.secs.length - 1; openPicker = S.secs[curSec].id; buildSecs(); showView("hoja"); };
  $("cName").oninput = e => change(st => { st.client.name = e.target.value; }, { soon: true, form: false });
  $("cNote").oninput = e => change(st => { st.client.note = e.target.value; }, { soon: true, form: false });
  $("cName").onblur = $("cNote").onblur = commit;
  $("imgFile").onchange = async e => {
    const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
    try { const id = uid(); IMG[id] = await readImage(f, 1800, "image/jpeg"); change(st => { st.cover.kind = "img"; st.cover.img = id; st.cover.fx = { z: 1, x: 0, y: 0, flip: false, rot: 0 }; }); showView("tapa"); }
    catch { toast("No pude abrir esa imagen."); }
  };
  $("stkFile").onchange = async e => {
    const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
    try { const id = uid(); IMG[id] = await readImage(f, 700, "image/png"); addSticker("img:" + id); }
    catch { toast("No pude abrir esa imagen."); }
  };
}
function addSticker(src) {
  change(st => { st.cover.stickers.push({ src, x: 0.5, y: 0.75, w: 0.2, rot: 0, flip: false }); });
  sel = { k: "sticker", i: S.cover.stickers.length - 1 };
  showView("tapa"); refreshSel(); paint();
}
function syncForm() {
  syncers.forEach(f => f());
  const c = S.cover;
  $("qColor").hidden = c.kind !== "color"; $("qLin").hidden = c.kind !== "lin"; $("qImg").hidden = c.kind !== "img";
  if (document.activeElement !== $("title")) $("title").value = c.title.text;
  $("titleField").hidden = !c.title.on; $("titleBack").hidden = c.title.on; $("titleOpts").hidden = !c.title.on;
  $("font").value = c.title.font; $("tSize").value = c.title.scale;
  $("boxOn").checked = c.box.on; $("boxColors").hidden = !c.box.on; $("starOn").checked = c.star.on;
  $("seps").checked = S.seps; $("seps").closest("label").hidden = S.secs.length < 2;
  if (document.activeElement !== $("cName")) $("cName").value = S.client.name;
  if (document.activeElement !== $("cNote")) $("cNote").value = S.client.note;
}
function buildSecs() {
  const box = $("secs");
  box.innerHTML = S.secs.map((s, i) => `
    <div class="sec${i === curSec ? " on" : ""}" data-i="${i}">
      <div class="top">
        <b>${esc(TYPE_NAME[s.type])}</b>
        <button class="ib" type="button" data-a="pick" aria-expanded="${openPicker === s.id}">${openPicker === s.id ? "Listo" : "Cambiar hoja"}</button>
        ${S.secs.length > 1 ? `<button class="ib" type="button" data-a="up" aria-label="Subir sección" ${i ? "" : "disabled"}>↑</button><button class="ib" type="button" data-a="down" aria-label="Bajar sección" ${i < S.secs.length - 1 ? "" : "disabled"}>↓</button><button class="ib x" type="button" data-a="del" aria-label="Quitar sección">×</button>` : ""}
      </div>
      <div class="grid2">
        <div class="cnt"><button type="button" data-a="minus" aria-label="Menos hojas">−</button><input type="number" inputmode="numeric" min="1" max="${A.hojasMax}" value="${s.hojas}" data-a="hojas" aria-label="Hojas de esta sección"><span class="lab">hojas</span><button type="button" data-a="plus" aria-label="Más hojas">+</button></div>
        <input type="text" maxlength="30" value="${esc(s.name)}" placeholder="Nombre (opcional)" data-a="name" aria-label="Nombre de la sección">
      </div>
      ${openPicker === s.id ? `<div class="types" role="group" aria-label="Tipo de hoja">${TYPE_GROUPS.map(([gname, list]) => `<div class="group">${esc(gname)}</div>` + list.map(([k, n]) => `<button type="button" data-t="${k}" aria-pressed="${k === s.type}"><img alt="" data-th="${k}" style="width:100%;aspect-ratio:${dims()[0]}/${dims()[1]};background:${S.paper.color || "#fff"};border-radius:3px;box-shadow:0 0 0 1px var(--line)">${esc(n)}</button>`).join("")).join("")}</div>` : ""}
    </div>`).join("");
  if (openPicker) fillThumbs();
}
async function fillThumbs() {
  const key = await thumbs(); if (!key) return;
  $("secs").querySelectorAll("img[data-th]").forEach(im => { const u = THUMB[key + im.dataset.th]; if (u && im.src !== u) im.src = u; });
}
$("secs").addEventListener("click", e => {
  const secEl = e.target.closest(".sec"); if (!secEl) return;
  const i = +secEl.dataset.i, s = S.secs[i], a = e.target.closest("[data-a]")?.dataset.a, t = e.target.closest("[data-t]")?.dataset.t;
  if (curSec !== i) { curSec = i; secEl.parentElement.querySelectorAll(".sec").forEach(x => x.classList.toggle("on", x === secEl)); if (view === "hoja") paintPage(); }
  if (t) { change(st => { st.secs[i].type = t; }); buildSecs(); showView("hoja"); return; }
  if (a === "pick") { openPicker = openPicker === s.id ? null : s.id; buildSecs(); if (openPicker) showView("hoja"); }
  else if (a === "up" || a === "down") { const j = a === "up" ? i - 1 : i + 1; change(st => { [st.secs[i], st.secs[j]] = [st.secs[j], st.secs[i]]; }); curSec = j; buildSecs(); }
  else if (a === "del") { change(st => { st.secs.splice(i, 1); }); curSec = Math.min(curSec, S.secs.length - 1); buildSecs(); toast("Sección quitada", true); }
  else if (a === "minus" || a === "plus") { const step = s.hojas >= 20 || a === "plus" ? 10 : 1; change(st => { st.secs[i].hojas = clamp(s.hojas + (a === "plus" ? step : -step), 1, A.hojasMax); }, { form: false }); secEl.querySelector("[data-a=hojas]").value = S.secs[i].hojas; if (view === "hoja") paintPage(); }
});
$("secs").addEventListener("input", e => {
  const secEl = e.target.closest(".sec"); if (!secEl) return;
  const i = +secEl.dataset.i, a = e.target.dataset.a;
  if (a === "hojas") { const n = parseInt(e.target.value, 10); if (n > 0) change(st => { st.secs[i].hojas = clamp(n, 1, A.hojasMax); }, { soon: true, form: false }); }
  if (a === "name") change(st => { st.secs[i].name = e.target.value; }, { soon: true, form: false });
  if (view === "hoja") paintPage();
});
$("secs").addEventListener("focusout", e => { if (e.target.dataset.a === "hojas") e.target.value = S.secs[+e.target.closest(".sec").dataset.i]?.hojas ?? e.target.value; commit(); });

/* ---------- pestañas de la vista previa ---------- */
function showView(v) {
  view = v;
  document.querySelectorAll(".tab").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.view === v)));
  cv.hidden = v === "hoja"; pg.hidden = v !== "hoja";
  if (v === "hoja") paintPage();
  else { $("cap").textContent = v === "tapa" ? "Arrastra el título o los stickers para moverlos." : "Contratapa"; paint(); }
  refreshSel();
}
document.querySelectorAll(".tab").forEach(b => { b.onclick = () => showView(b.dataset.view); });

/* ---------- todo junto ---------- */
let lastSecsJson = "";
function refresh() {
  syncForm();
  const sj = JSON.stringify(S.secs) + S.paper.color + S.size + S.orient;
  if (sj !== lastSecsJson) { lastSecsJson = sj; buildSecs(); }
  refreshSel(); paint();
  if (view === "hoja") paintPage();
}
$("undo").onclick = undo;
$("redo").onclick = redo;
$("reset").onclick = () => { const keep = S.client; S = fresh(); S.client = keep; commit(); sel = null; curSec = 0; openPicker = null; refresh(); toast("Empezaste de nuevo", true); };
document.addEventListener("keydown", e => {
  const t = e.target, typing = t.matches?.("input[type=text],textarea,input[type=number]");
  if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "z" && !typing) { e.preventDefault(); e.shiftKey ? redo() : undo(); }
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y" && !typing) { e.preventDefault(); redo(); }
  else if ((e.key === "Delete" || e.key === "Backspace") && sel && !typing) { e.preventDefault(); removeSel(); }
});
$("pdf").onclick = e => downloadPdf(e.currentTarget);
$("pdfTop").onclick = e => downloadPdf(e.currentTarget);

async function start() {
  const [d, s] = await Promise.all([
    fetch(LECTOR + "portadas/portadas.json", { cache: "no-cache" }).then(r => r.ok ? r.json() : []).catch(() => []),
    fetch(LECTOR + "stickers/stickers.json", { cache: "no-cache" }).then(r => r.ok ? r.json() : []).catch(() => [])]);
  DESIGNS = (Array.isArray(d) ? d : []).filter(x => x?.archivo).map(x => ({ nombre: x.nombre || "Diseño", url: LECTOR + "portadas/" + x.archivo }));
  STICKERS = (Array.isArray(s) ? s : []).filter(x => x?.archivo).map(x => ({ nombre: x.nombre || "", url: LECTOR + "stickers/" + x.archivo }));
  try { Object.assign(IMG, JSON.parse(localStorage.getItem("cf-imagenes") || "{}")); } catch {}
  const m = location.hash.match(/#p=([^&]+)/);
  let loaded = null;
  if (m) { try { loaded = await decode(m[1]); fromLink = true; } catch { toast("No pude abrir ese pedido."); } }
  if (!loaded) { try { loaded = JSON.parse(localStorage.getItem("cf-estado") || "null"); } catch {} }
  if (loaded?.v === 1) {
    const base = fresh();
    S = { ...base, ...loaded, ring: { ...base.ring, ...loaded.ring }, cover: { ...base.cover, ...loaded.cover }, back: { ...base.back, ...loaded.back }, paper: { ...base.paper, ...loaded.paper }, client: { ...base.client, ...loaded.client } };
    if (!sizeOf(S.size) || !A.tamanos.some(t => t.id === S.size)) S.size = base.size;
    if (!Array.isArray(S.secs) || !S.secs.length) S.secs = base.secs;
    S.secs = S.secs.filter(x => TYPE_NAME[x.type]).map(x => ({ id: x.id || uid(), type: x.type, hojas: clamp(+x.hojas || 1, 1, A.hojasMax), name: x.name || "" }));
    if (!S.secs.length) S.secs = base.secs;
    last = JSON.stringify(S);
  }
  $("fromLink").hidden = !fromLink;
  if (fromLink) history.replaceState(null, "", location.pathname);
  buildForm(); syncHist(); refresh();
  document.fonts?.ready?.then(() => paint());
}
start();
