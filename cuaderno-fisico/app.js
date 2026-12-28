// Arma tu cuaderno: pedido de un cuaderno anillado impreso.
// Las hojas salen de las mismas plantillas del Cuaderno Todo en Uno (../lector/js/pages.js),
// y la portada tiene las mismas herramientas: varios adornos, transparencias, margen, textos,
// stickers (con o sin fondo blanco), guías, cuentagotas y el editor de imagen del Cuaderno.
import { drawPaper } from "../lector/js/pages.js";
import { editPhoto } from "../lector/js/photo.js";
import { colorWheel } from "../lector/js/theme.js";
import { PDFDocument, rgb, StandardFonts, PDFName, PDFRawStream, PDFNumber, decodePDFRawStream } from "../lector/vendor/pdf-lib.esm.min.js";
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
const el = (tag, attrs = {}, ...kids) => { // igual que en el Cuaderno (lo usa el editor de imagen)
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === "class") n.className = v;
    else if (k === "text") n.textContent = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) n.setAttribute(k, v === true ? "" : v);
  }
  for (const k of kids.flat()) if (k != null) n.append(k.nodeType ? k : document.createTextNode(k));
  return n;
};

/* ---------- lo mismo que ofrece el Cuaderno ---------- */
const COVER_COLORS = [["Violeta", "#6B4D84"], ["Lila", "#9A72B5"], ["Rosa", "#F3D9DF"], ["Salvia", "#DCE8DA"], ["Celeste", "#D8E7F0"], ["Durazno", "#F7E2CC"], ["Crema", "#FBF4E6"], ["Negro", "#2F2A36"]];
const PAPER_BGS = [["Blanco", ""], ["Crema", "#FBF4E6"], ["Amarillo", "#FFF8DC"], ["Rosa", "#FBE9EE"], ["Lila", "#F1EAF7"], ["Celeste", "#E8F2FA"], ["Verde", "#EAF4E6"]];
const INKS = [["Blanco", "#FFFFFF"], ["Crema", "#FAF6F2"], ["Violeta", "#6B4D84"], ["Ciruela", "#4A3A57"], ["Rosa", "#CF8499"], ["Coral", "#E06C5A"], ["Mostaza", "#E3C157"], ["Negro", "#2F2A36"]];
const FONTS = [
  ["Fraunces", '600 {s}px "Fraunces", Georgia, serif'], ["Playfair", '700 {s}px "Playfair Display", Georgia, serif'],
  ["DM Sans", '500 {s}px "DM Sans", system-ui, sans-serif'], ["Caveat", '700 {s}px "Caveat", cursive'],
  ["Patrick Hand", '400 {s}px "Patrick Hand", cursive'], ["Dancing", '700 {s}px "Dancing Script", cursive'],
  ["Pacifico", '400 {s}px "Pacifico", cursive'], ["Amatic", '700 {s}px "Amatic SC", cursive'],
  ["Nunito", '600 {s}px "Nunito", system-ui, sans-serif'], ["EB Garamond", '500 {s}px "EB Garamond", serif'],
  ["Montserrat", '500 {s}px "Montserrat", sans-serif'], ["Poppins", '500 {s}px "Poppins", sans-serif'], ["Jost", '500 {s}px "Jost", sans-serif']];
const fontCss = (name, px) => (FONTS.find(f => f[0] === name) || FONTS[0])[1].replace("{s}", px);
const DECOS = ["Rayas", "Lunares", "Estrellas", "Marco"];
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
const LIST_COLORS = [...COVER_COLORS, ...PAPER_BGS, ...INKS, ...A.coloresAnillado];
const nameOf = (list, hex) => (list.find(([, h]) => (h || "").toLowerCase() === (hex || "").toLowerCase()) || ["a medida"])[0];

function inkFor(hex) {
  const n = parseInt((hex || "#9A72B5").slice(1), 16), r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) < 150 ? "#FAF6F2" : "#4A3A57";
}

/* ---------- estado, deshacer y rehacer ---------- */
function freshCover(back = false) {
  return {
    kind: "color", color: "#9A72B5", design: null, img: null, imgOrig: null, pe: null, fx: { z: 1, x: 0, y: 0, flip: false, rot: 0 },
    decos: [], margin: { size: 0, color: "#FFFFFF" },
    title: { on: !back, text: back ? "" : "Mi cuaderno", font: "Fraunces", color: null, scale: 1, x: 0.5, y: 0.42 },
    box: { on: false, color: null, fade: 0 }, star: { on: !back, color: null, fade: 0 }, stickers: [],
    ...(back ? { linked: true } : {})
  };
}
function fresh() {
  return {
    v: 2, size: A.tamanos.some(t => t.id === "a5") ? "a5" : A.tamanos[0].id, orient: "v",
    ring: { type: A.anillados[0].id, color: A.coloresAnillado[0][1], side: "costado" },
    tapa: A.tapas[0].id,
    cover: freshCover(false), back: freshCover(true),
    paper: { color: "", print: "doble" },
    secs: [{ id: uid(), type: "rayada", hojas: 80, name: "" }],
    seps: false, bleed: true, cmyk: false,
    client: { name: "", note: "" }
  };
}
const IMG = {}; // imágenes subidas: id -> dataURL (fuera del historial para que no pese)
let S = fresh(), last = JSON.stringify(S), hist = [], fut = [], soonT = 0;
let sel = null, curSec = 0, openPicker = null, view = "tapa", fromLink = false, dropFn = null, guides = null;
const editingBack = () => view === "contra";
const C = () => editingBack() ? S.back : S.cover; // la tapa que se está editando
/** La contratapa "igual a la tapa" usa el fondo, el margen y los adornos de la tapa, sin título ni stickers. */
function backView() {
  const b = S.back;
  if (!b.linked) return b;
  const f = S.cover;
  return { ...b, kind: f.kind, color: f.color, design: f.design, img: f.img, fx: f.fx, decos: f.decos, margin: f.margin };
}
/** Al tocar algo de la contratapa deja de copiar la tapa (y arranca desde como se veía). */
function unlinkBack(st) {
  if (!st.back.linked) return;
  const f = st.cover;
  Object.assign(st.back, { kind: f.kind, color: f.color, design: f.design, img: f.img, imgOrig: f.imgOrig, pe: f.pe, fx: { ...f.fx }, decos: f.decos.map(d => ({ ...d })), margin: { ...f.margin } });
  st.back.linked = false;
}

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
/** Cambia algo de la tapa que se está editando (si es la contratapa, deja de copiar la tapa). */
function changeC(fn, o = {}) {
  change(st => { if (editingBack()) { unlinkBack(st); fn(st.back); } else fn(st.cover); }, o);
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

/* ---------- hoja flotante (la usa el editor de imagen del Cuaderno) ---------- */
let sheetClose = null;
function openSheet(title, body, onClose) {
  closeSheet(true);
  const back = el("div", { class: "sheet-back", onclick: () => closeSheet() });
  const box = el("div", { class: "sheet", role: "dialog", "aria-modal": "true", "aria-label": title },
    el("div", { class: "sheet-head" }, el("h2", { text: title }), el("button", { class: "ib", type: "button", "aria-label": "Cerrar", onclick: () => closeSheet() }, "×")),
    el("div", { class: "sheet-body" }, ...[].concat(body).filter(x => x != null)));
  document.body.append(back, box);
  sheetClose = onClose || null;
}
function closeSheet(silent = false) {
  document.querySelectorAll(".sheet-back,.sheet").forEach(n => n.remove());
  const f = sheetClose; sheetClose = null; if (!silent) f?.();
}
const PHOTO_UI = { openSheet, closeSheet: () => closeSheet(true), el, toast };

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
  return c.toDataURL(type, 0.9);
}
const fileToDataUrl = f => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(f); });
/* quita el fondo o el borde blanco de un sticker (igual que el Cuaderno): lo blanco que toca el borde
   de la imagen o lo transparente se vuelve transparente, con el canto suavizado. */
const whiteCache = new Map();
function noWhite(src) {
  if (!whiteCache.has(src)) whiteCache.set(src, (async () => {
    const img = await imgOf(src);
    const W = img.naturalWidth || img.width, H = img.naturalHeight || img.height;
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(img, 0, 0);
    const id = g.getImageData(0, 0, W, H), d = id.data, N = W * H;
    const white = i => d[i * 4 + 3] > 10 && Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) > 226;
    const clear = i => d[i * 4 + 3] <= 10;
    const seen = new Uint8Array(N), q = new Int32Array(N); let h = 0, t = 0;
    const push = i => { if (!seen[i] && white(i)) { seen[i] = 1; q[t++] = i; } };
    for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); }
    for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
    for (let i = 0; i < N; i++) if (clear(i)) { const x = i % W; if (x > 0) push(i - 1); if (x < W - 1) push(i + 1); if (i >= W) push(i - W); if (i < N - W) push(i + W); }
    if (!t) return img;
    while (h < t) { const i = q[h++], x = i % W; if (x > 0) push(i - 1); if (x < W - 1) push(i + 1); if (i >= W) push(i - W); if (i < N - W) push(i + W); }
    for (let k = 0; k < t; k++) d[q[k] * 4 + 3] = 0;
    for (let i = 0; i < N; i++) {
      if (seen[i] || clear(i)) continue;
      const x = i % W, nb = (x > 0 && seen[i - 1]) || (x < W - 1 && seen[i + 1]) || (i >= W && seen[i - W]) || (i < N - W && seen[i + W]);
      if (!nb) continue;
      const m = Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
      if (m > 180) d[i * 4 + 3] = Math.round(d[i * 4 + 3] * Math.max(0.25, (255 - m) / 75));
    }
    g.putImageData(id, 0, 0);
    return c;
  })());
  return whiteCache.get(src);
}

/* ---------- medidas ---------- */
function dims() { // milímetros de la hoja ya girada
  const [a, b] = sizeOf(S.size).mm;
  return S.orient === "h" ? [b, a] : [a, b];
}
const totalHojas = () => S.secs.reduce((n, s) => n + (s.hojas || 0), 0);
const sepCount = () => S.seps && S.secs.length > 1 ? S.secs.length : 0;
const coverBase = () => S.cover.kind === "color" ? S.cover.color : "#9A72B5";

/* ---------- dibujo de la portada ---------- */
const STAR = LECTOR + "icons/estrella_lin.svg";
async function drawStar(g, cx, cy, size, color, alpha = 1) { // la misma estrella del logo, del color pedido
  let img; try { img = await imgOf(STAR); } catch { return; }
  const s = Math.max(2, Math.round(size)), c = document.createElement("canvas"); c.width = c.height = s;
  const t = c.getContext("2d"); t.drawImage(img, 0, 0, s, s);
  t.globalCompositeOperation = "source-in"; t.fillStyle = color; t.fillRect(0, 0, s, s);
  g.save(); g.globalAlpha = alpha; g.drawImage(c, cx - s / 2, cy - s / 2); g.restore();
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
function drawDeco(g, W, H, deco, color, alpha, fade = 0) {
  const u = Math.min(W, H * 0.707) / 1240, keep = 1 - clamp(fade || 0, 0, 1);
  g.save(); g.globalAlpha = alpha * keep; g.fillStyle = color; g.strokeStyle = color;
  if (deco === "Rayas") {
    g.globalAlpha = Math.min(alpha, 0.6) * keep; g.lineWidth = 34 * u;
    for (let x = -H; x < W + H; x += 110 * u) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + H, H); g.stroke(); }
  } else if (deco === "Lunares") {
    const s = 120 * u;
    for (let y = s / 2, row = 0; y < H + s; y += s, row++)
      for (let x = (row % 2 ? s : s / 2); x < W + s; x += s) { g.beginPath(); g.arc(x, y, 16 * u, 0, Math.PI * 2); g.fill(); }
  } else if (deco === "Estrellas") {
    let seed = 7; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
    const n = Math.round(46 * (W * H) / (1240 * 1754 * u * u));
    for (let i = 0; i < n; i++) sparkle(g, rnd() * W, rnd() * H, (14 + rnd() * 30) * u);
  } else if (deco === "Marco") {
    g.globalAlpha = Math.max(alpha, 0.55) * keep; g.lineWidth = 6 * u; const m = 70 * u;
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
/** Medidas de un texto extra: tamaño de letra para que el renglón más largo ocupe s.w del ancho. */
function textLayout(g, s, W) {
  g.font = fontCss(s.font || S.cover.title.font, 100);
  const lines = String(s.text).split(/\n/).map(l => l.trim()).filter(Boolean);
  const wMax = Math.max(1, ...lines.map(l => g.measureText(l).width));
  const px = 100 * (s.w * W) / wMax;
  return { lines, px, w: s.w * W, h: lines.length * px * 1.2 };
}
let hit = { title: null, stickers: [] }; // dónde quedó cada cosa (en px de la portada), para tocar y arrastrar
/** Dibuja una tapa: la de adelante, o la contratapa con `back`. Con `bleed` (px) se agranda para el sangrado. */
async function drawCover(g, W, H, { back = false, preview = false, bleed = 0 } = {}) {
  const c = back ? backView() : S.cover, u = W / 1240;
  if (bleed) { // el fondo y los adornos llegan hasta el borde del sangrado; lo demás se ubica en el corte
    g.save(); g.translate(-bleed, -bleed);
    await drawBg(g, W + 2 * bleed, H + 2 * bleed, c, preview, bleed);
    g.restore();
  } else await drawBg(g, W, H, c, preview, 0);
  const onColor = c.kind === "color";
  const ink = c.title.color || (onColor ? (c.box.on ? inkFor(c.box.color || "#FFFFFF") : inkFor(c.color)) : "#4A3A57");
  const boxOn = c.box.on || (!onColor && c.title.on && !back);
  const record = preview && back === editingBack();
  const hits = { title: null, stickers: [] };
  if (c.title.on && c.title.text.trim()) {
    await document.fonts.load(fontCss(c.title.font, 96)).catch(() => {});
    let size = 112 * u * (c.title.scale || 1); g.font = fontCss(c.title.font, size);
    let lines = wrapText(g, c.title.text, W - 220 * u);
    while ((lines.length > 4 || Math.max(...lines.map(l => g.measureText(l).width)) > W - 160 * u) && size > 30 * u) { size -= 6 * u; g.font = fontCss(c.title.font, size); lines = wrapText(g, c.title.text, W - 220 * u); }
    const lh = size * 1.18, cx = c.title.x * W, cy = c.title.y * H;
    const tw = Math.max(...lines.map(l => g.measureText(l).width)), th = lines.length * lh;
    const bw = tw + 90 * u, bh = th + 50 * u;
    if (boxOn) {
      g.save(); g.globalAlpha = 0.94 * (1 - (c.box.fade || 0)); g.fillStyle = c.box.color || (onColor ? "#FFFFFF" : "#FAF6F2");
      roundRect(g, cx - bw / 2, cy - bh / 2, bw, bh, 28 * u); g.fill(); g.restore();
    }
    g.fillStyle = ink; g.textAlign = "center"; g.textBaseline = "middle";
    lines.forEach((l, i) => g.fillText(l, cx, cy - th / 2 + lh / 2 + i * lh));
    hits.title = { x: cx - bw / 2, y: cy - bh / 2, w: bw, h: bh };
    if (c.star.on) {
      await drawStar(g, cx, cy + bh / 2 + 70 * u, 96 * u * Math.min(1.4, c.title.scale || 1), c.star.color || (onColor ? inkFor(c.color) : "#FFFFFF"), 1 - (c.star.fade || 0));
      hits.title.h += 130 * u;
    }
  } else if (c.star.on) {
    await drawStar(g, c.title.x * W, c.title.y * H, 110 * u, c.star.color || (onColor ? inkFor(c.color) : "#FFFFFF"), 1 - (c.star.fade || 0));
    hits.title = { x: c.title.x * W - 60 * u, y: c.title.y * H - 60 * u, w: 120 * u, h: 120 * u, star: true };
  }
  for (const s of c.stickers) {
    g.save(); g.translate(s.x * W, s.y * H); g.rotate((s.rot || 0) * Math.PI / 180); if (s.flip) g.scale(-1, 1);
    if (s.text) {
      await document.fonts.load(fontCss(s.font || c.title.font, 100)).catch(() => {});
      const L = textLayout(g, s, W);
      g.font = fontCss(s.font || c.title.font, L.px); g.fillStyle = s.color || ink; g.textAlign = "center"; g.textBaseline = "middle";
      L.lines.forEach((l, i) => g.fillText(l, 0, -L.h / 2 + L.px * 0.6 + i * L.px * 1.2));
      g.restore(); hits.stickers.push({ x: s.x * W - L.w / 2, y: s.y * H - L.h / 2, w: L.w, h: L.h }); continue;
    }
    let img; try { img = s.nowhite ? await noWhite(s.src) : await imgOf(s.src); } catch { g.restore(); hits.stickers.push(null); continue; }
    const w = s.w * W, h = w * img.height / img.width;
    g.drawImage(img, -w / 2, -h / 2, w, h); g.restore();
    hits.stickers.push({ x: s.x * W - w / 2, y: s.y * H - h / 2, w, h });
  }
  if (record) hit = hits;
}
async function drawBg(g, W, H, c, preview, bleed) {
  const m = c.margin?.size ? Math.round(Math.min(W - 2 * bleed, H - 2 * bleed) * c.margin.size) + bleed : 0;
  g.fillStyle = m ? (c.margin.color || "#FFFFFF") : "#FFFFFF"; g.fillRect(0, 0, W, H);
  g.save(); if (m) { g.translate(m, m); }
  const iw = W - 2 * m, ih = H - 2 * m;
  g.beginPath(); g.rect(0, 0, iw, ih); g.clip();
  g.fillStyle = c.kind === "color" ? c.color : "#EDE6F0"; g.fillRect(0, 0, iw, ih);
  if (c.kind === "img" || c.kind === "lin") {
    const src = c.kind === "img" ? (c.img ? "img:" + c.img : null) : c.design;
    const ok = src && await drawImageFx(g, iw, ih, src, c.kind === "img" ? c.fx : { z: 1 });
    if (!ok && preview) {
      g.fillStyle = "#77707D"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `500 ${48 * iw / 1240}px "DM Sans", sans-serif`;
      g.fillText(c.kind === "img" ? (c.img ? "La imagen llega aparte" : "Sube tu imagen") : "Elige un diseño", iw / 2, ih * 0.78);
    }
  }
  const onColor = c.kind === "color";
  for (const d of c.decos || []) drawDeco(g, iw, ih, d.k, d.color || (onColor ? inkFor(c.color) : "#FFFFFF"), d.color ? 0.9 : onColor ? 0.16 : 0.85, d.fade);
  g.restore();
}


/* ---------- anillado en la vista previa ---------- */
function drawRings(g, x0, y0, len, horizontal, pxmm, at, mirror = false) {
  // at: dónde está el borde del papel; los anillos salen hacia afuera (gutter)
  const type = S.ring.type, color = S.ring.color;
  if (type === "inteligente") return drawDiscs(g, x0, y0, len, horizontal, pxmm, at, color);
  const pitch = (type === "doble" ? 8.47 : 6.35) * pxmm;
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

/* anillado inteligente: discos sobre el borde del papel, que dejan sacar y poner hojas */
function drawDiscs(g, x0, y0, len, horizontal, pxmm, at, color) {
  const pitch = 20 * pxmm, r = 7 * pxmm, n = Math.max(2, Math.floor((len - 12 * pxmm) / pitch) + 1);
  const start = (len - (n - 1) * pitch) / 2;
  g.save();
  for (let i = 0; i < n; i++) {
    const p = start + i * pitch, cx = horizontal ? x0 + p : at, cy = horizontal ? at : y0 + p;
    g.fillStyle = "rgba(30,25,35,.22)"; g.beginPath(); g.arc(cx + 0.6 * pxmm, cy + 0.8 * pxmm, r, 0, Math.PI * 2); g.fill();
    g.fillStyle = color; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "rgba(30,25,35,.35)"; g.lineWidth = Math.max(1, 0.35 * pxmm); g.stroke();
    g.strokeStyle = "rgba(255,255,255,.45)"; g.lineWidth = 0.9 * pxmm; g.beginPath(); g.arc(cx, cy, r * 0.62, 0, Math.PI * 2); g.stroke();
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
  catch (err) { console.error(err); }
  finally { painting = false; }
  paintSummary();
}
async function paintOnce() {
  const [wmm, hmm] = dims(), W = 900, H = Math.round(W * hmm / wmm), pxmm = W / wmm;
  const side = S.ring.side, gut = Math.round(9 * pxmm), back = editingBack();
  const cw = side === "costado" ? W + gut : W, ch = side === "arriba" ? H + gut : H;
  const ox = side === "costado" && !back ? gut : 0, oy = side === "arriba" ? gut : 0;
  const off = document.createElement("canvas"); off.width = cw; off.height = ch;
  const g = off.getContext("2d");
  g.save(); g.translate(ox, oy); g.beginPath(); g.rect(0, 0, W, H); g.clip();
  await drawCover(g, W, H, { back, preview: true });
  if (guides) { // guías inteligentes mientras se arrastra
    g.strokeStyle = "#E0559A"; g.lineWidth = 2; g.setLineDash([8, 6]);
    if (guides.x != null) { g.beginPath(); g.moveTo(guides.x * W, 0); g.lineTo(guides.x * W, H); g.stroke(); }
    if (guides.y != null) { g.beginPath(); g.moveTo(0, guides.y * H); g.lineTo(W, guides.y * H); g.stroke(); }
    g.setLineDash([]);
  }
  g.restore();
  if (side === "costado") drawRings(g, 0, oy, H, false, pxmm, back ? W : gut, back);
  else drawRings(g, ox, 0, W, true, pxmm, gut, false);
  if (sel && !dropFn) drawSelection(g, ox, oy);
  if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
  const cg = cv.getContext("2d"); cg.clearRect(0, 0, cw, ch); cg.drawImage(off, 0, 0);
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
  if (view === "hoja") return null;
  if (dropFn) return { act: "drop" };
  const b = selBox(), c = editingBack() ? backView() : S.cover;
  if (b && near(p, b.x + b.w, b.y)) return { act: "remove" };
  if (b && near(p, b.x + b.w, b.y + b.h)) return { act: "resize" };
  for (let i = hit.stickers.length - 1; i >= 0; i--) if (inside(p, hit.stickers[i])) return { act: "move", k: "sticker", i };
  if (inside(p, hit.title, 6)) return { act: "move", k: "title" };
  if (c.kind === "img" && c.img) return { act: "pan" };
  return null;
}
/* guías inteligentes: lo que se arrastra se alinea solo con el centro de la tapa y con los otros stickers */
function snap(obj, list) {
  const tx = 7 / (cv.getBoundingClientRect().width || 600), ty = tx * geo.W / geo.H;
  const xs = [0.5], ys = [0.5];
  for (const o of list) if (o !== obj) { xs.push(o.x); ys.push(o.y); }
  const best = (v, cs, t) => cs.reduce((b, k) => Math.abs(k - v) < t && (b == null || Math.abs(k - v) < Math.abs(b - v)) ? k : b, null);
  const gx = best(obj.x, xs, tx), gy = best(obj.y, ys, ty);
  if (gx != null) obj.x = gx; if (gy != null) obj.y = gy;
  guides = gx != null || gy != null ? { x: gx, y: gy } : null;
}
let drag = null;
cv.addEventListener("touchstart", e => { if (e.touches.length === 1) { const p = toCover(e.touches[0]); if (hitTest(p)) e.preventDefault(); } }, { passive: false });
cv.addEventListener("pointerdown", e => {
  const p = toCover(e), h = hitTest(p);
  if (!h) { if (sel) { sel = null; refreshSel(); paint(); } return; }
  e.preventDefault();
  if (h.act === "drop") { // cuentagotas: toma el color de donde se tocó
    const r = cv.getBoundingClientRect(), x = Math.round((e.clientX - r.left) * cv.width / r.width), y = Math.round((e.clientY - r.top) * cv.height / r.height);
    let hex = null;
    try { const [R, G, B] = cv.getContext("2d").getImageData(clamp(x, 0, cv.width - 1), clamp(y, 0, cv.height - 1), 1, 1).data; hex = "#" + [R, G, B].map(v => v.toString(16).padStart(2, "0")).join("").toUpperCase(); } catch {}
    const fn = dropFn; dropFn = null; cv.style.cursor = "";
    if (hex) { fn(hex); toast("Color tomado: " + hex); } else { toast("No pude tomar ese color"); paint(); }
    return;
  }
  if (h.act === "remove") { removeSel(); return; }
  if (h.act === "move") { sel = { k: h.k, i: h.i }; refreshSel(); }
  if (editingBack() && S.back.linked && h.act === "pan") return; // la imagen de la contratapa copiada se mueve desde la tapa
  const c = C();
  drag = { h, p0: p, W: geo.W, H: geo.H, startT: { ...c.title }, startS: sel?.k === "sticker" ? { ...c.stickers[sel.i] } : null, startFx: { ...c.fx }, b: selBox() && { ...selBox() } };
  cv.setPointerCapture(e.pointerId);
  paint();
});
cv.addEventListener("pointermove", e => {
  if (!drag) { const h = hitTest(toCover(e)); cv.style.cursor = !h ? "default" : h.act === "drop" ? "crosshair" : h.act === "remove" ? "pointer" : h.act === "resize" ? "nwse-resize" : "move"; return; }
  const p = toCover(e), dx = (p.x - drag.p0.x) / drag.W, dy = (p.y - drag.p0.y) / drag.H, h = drag.h, c = C();
  if (h.act === "pan") { c.fx.x = clamp(drag.startFx.x + dx, -1, 1); c.fx.y = clamp(drag.startFx.y + dy, -1, 1); }
  else if (h.act === "move" && sel?.k === "title") { c.title.x = clamp(drag.startT.x + dx, 0.05, 0.95); c.title.y = clamp(drag.startT.y + dy, 0.05, 0.95); snap(c.title, c.stickers); }
  else if (h.act === "move" && sel?.k === "sticker") { const s = c.stickers[sel.i]; s.x = clamp(drag.startS.x + dx, 0, 1); s.y = clamp(drag.startS.y + dy, 0, 1); snap(s, [...c.stickers, c.title]); }
  else if (h.act === "resize" && drag.b) {
    const k = clamp((drag.b.w + (p.x - drag.p0.x)) / drag.b.w, 0.2, 5);
    if (sel.k === "title") c.title.scale = clamp(drag.startT.scale * k, 0.4, 2.5);
    else c.stickers[sel.i].w = clamp(drag.startS.w * k, 0.03, 1);
  }
  paint();
});
const endDrag = () => { if (!drag) return; drag = null; guides = null; commit(); refreshSel(); syncForm(); paint(); };
cv.addEventListener("pointerup", endDrag);
cv.addEventListener("pointercancel", endDrag);
cv.addEventListener("dblclick", e => { if (hitTest(toCover(e))?.act === "pan") editCoverImage(); });
function removeSel() {
  if (!sel) return;
  const s = sel;
  changeC(c => { if (s.k === "title") { if (c.title.on && c.title.text.trim()) c.title.on = false; else c.star.on = false; } else c.stickers.splice(s.i, 1); });
  const what = s.k === "title" ? "Título quitado" : C().stickers[s.i]?.text ? "Texto quitado" : "Sticker quitado";
  sel = null; refresh(); toast(what, true);
}

/* ---------- barra de lo elegido (debajo de la vista previa) ---------- */
function refreshSel() {
  const bar = $("selbar"), c = C();
  if (view === "hoja") { bar.hidden = true; return; }
  const s = sel?.k === "sticker" ? c.stickers[sel.i] : null;
  if (s) {
    bar.innerHTML = `<div class="row"><b>${s.text ? "Texto" : "Sticker"}</b></div>
      ${s.text ? `<textarea id="sTxt" rows="2" aria-label="Texto">${esc(s.text)}</textarea><select id="sFont" aria-label="Letra">${FONTS.map(([n]) => `<option${n === (s.font || c.title.font) ? " selected" : ""}>${esc(n)}</option>`).join("")}</select><div class="swl" id="sColors"></div>` : ""}
      <label class="lab">Tamaño<input type="range" id="sW" min="0.03" max="1" step="0.01" value="${s.w}"></label>
      <label class="lab">Girar<input type="range" id="sR" min="-180" max="180" step="1" value="${s.rot || 0}"></label>
      <div class="row"><button class="ib" type="button" id="sF">Espejar</button>${s.text ? "" : `<button class="ib" type="button" id="sWh">${s.nowhite ? "Volver a poner el fondo blanco" : "Quitar fondo blanco"}</button>`}<button class="ib" type="button" id="sUp">Al frente</button><button class="ib" type="button" id="sDn">Atrás</button><button class="ib x" type="button" id="sX">Quitar</button></div>`;
    $("sW").oninput = e => { s.w = +e.target.value; commitSoon(); paint(); };
    $("sR").oninput = e => { s.rot = +e.target.value; commitSoon(); paint(); };
    $("sF").onclick = () => changeC(() => { s.flip = !s.flip; });
    if ($("sWh")) $("sWh").onclick = () => changeC(() => { s.nowhite = !s.nowhite; });
    $("sUp").onclick = () => changeC(cc => { const [x] = cc.stickers.splice(sel.i, 1); cc.stickers.push(x); sel.i = cc.stickers.length - 1; });
    $("sDn").onclick = () => changeC(cc => { const [x] = cc.stickers.splice(sel.i, 1); cc.stickers.unshift(x); sel.i = 0; });
    $("sX").onclick = removeSel;
    if (s.text) {
      $("sTxt").oninput = e => { if (e.target.value.trim()) { s.text = e.target.value; commitSoon(); paint(); } };
      $("sFont").onchange = e => changeC(() => { s.font = e.target.value; });
      swatches($("sColors"), INKS, () => s.color, (h, live) => changeC(() => { s.color = h; }, { soon: live, form: !live }), { auto: "Como el título" });
    }
    bar.hidden = false; return;
  }
  if (sel?.k === "title" && (c.title.on || c.star.on)) {
    bar.innerHTML = `<div class="row"><b>${c.title.on ? "Título" : "Estrella"}</b></div>
      <label class="lab">Tamaño<input type="range" id="tW" min="0.4" max="2.5" step="0.05" value="${c.title.scale}"></label>
      <div class="row"><button class="ib" type="button" id="tC">Centrar</button><button class="ib x" type="button" id="tX2">Quitar</button></div>`;
    $("tW").oninput = e => { c.title.scale = +e.target.value; commitSoon(); paint(); $("tSize").value = c.title.scale; };
    $("tC").onclick = () => changeC(cc => { cc.title.x = 0.5; });
    $("tX2").onclick = removeSel;
    bar.hidden = false; return;
  }
  const v = editingBack() ? backView() : c;
  if (v.kind === "img" && v.img) {
    bar.innerHTML = `<div class="row"><b>Imagen</b></div>
      <label class="lab">Acercar<input type="range" id="iZ" min="1" max="4" step="0.05" value="${v.fx.z}"></label>
      <div class="row"><button class="ib" type="button" id="iE">Editar imagen</button><button class="ib" type="button" id="iF">Espejar</button><button class="ib" type="button" id="iR">Girar</button><button class="ib" type="button" id="iC">Centrar</button><button class="ib x" type="button" id="iX">Quitar imagen</button></div>`;
    $("iZ").oninput = e => { if (editingBack()) unlinkBack(S); C().fx.z = +e.target.value; commitSoon(); paint(); };
    $("iE").onclick = () => editCoverImage();
    $("iF").onclick = () => changeC(cc => { cc.fx.flip = !cc.fx.flip; });
    $("iR").onclick = () => changeC(cc => { cc.fx.rot = ((cc.fx.rot || 0) + 90) % 360; });
    $("iC").onclick = () => changeC(cc => { cc.fx.x = 0; cc.fx.y = 0; cc.fx.z = 1; });
    $("iX").onclick = () => { changeC(cc => { cc.img = null; cc.imgOrig = null; cc.pe = null; }); toast("Imagen quitada", true); };
    bar.hidden = false; return;
  }
  bar.hidden = true;
}
/** El editor de imagen del Cuaderno: recortar, filtros, borde, alejar con fondo. Siempre desde la foto original. */
async function editCoverImage() {
  const c = editingBack() ? backView() : S.cover;
  let src = c.kind === "img" ? srcOf("img:" + (c.imgOrig || c.img)) : c.kind === "lin" ? c.design : null;
  if (!src) { $("imgFile").click(); return; }
  const blob = await (await fetch(src)).blob();
  const [wmm, hmm] = dims();
  const out = await editPhoto(new File([blob], "portada", { type: blob.type || "image/jpeg" }), PHOTO_UI,
    { aspect: wmm / hmm, outW: 1800, title: "Imagen de la tapa", zoomOut: true, initial: c.kind === "img" && c.imgOrig ? c.pe : null });
  if (!out) return;
  const origId = c.kind === "img" ? (c.imgOrig || c.img) : uid();
  if (!IMG[origId]) IMG[origId] = await fileToDataUrl(blob);
  const id = uid(); IMG[id] = await fileToDataUrl(out);
  changeC(cc => { cc.kind = "img"; cc.img = id; cc.imgOrig = origId; cc.pe = out.peState || null; cc.fx = { z: 1, x: 0, y: 0, flip: false, rot: 0 }; });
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
const DPI = 300;
async function coverJpg(back, bleedMm) {
  const [wmm, hmm] = dims(), px = DPI / 25.4, W = Math.round(wmm * px), H = Math.round(hmm * px), b = Math.round(bleedMm * px);
  const c = document.createElement("canvas"); c.width = W + 2 * b; c.height = H + 2 * b;
  const g = c.getContext("2d"); g.translate(b, b);
  await drawCover(g, W, H, { back, bleed: b });
  const blob = await new Promise(r => c.toBlob(r, "image/jpeg", 0.92));
  return new Uint8Array(await blob.arrayBuffer());
}
/** El cuaderno entero listo para imprenta (o una sola hoja con `only`, para la vista previa).
    Cada página mide lo elegido; con sangrado suma 3 mm por lado (marcados como TrimBox y BleedBox). */
async function printPdf({ only = null } = {}) {
  const [wmm, hmm] = dims(), w = wmm * MM, h = hmm * MM, bm = A.margenAnillado * MM, side = S.ring.side;
  const bmm = !only && S.bleed ? (A.sangrado ?? 3) : 0, b = bmm * MM;
  const cw = side === "costado" ? w - bm : w, ch = side === "arriba" ? h - bm : h;
  const doc = await PDFDocument.create();
  doc.setTitle(`Cuaderno ${S.client.name || ""}`.trim()); doc.setProducer("Arma tu cuaderno · Lin Papelería");
  const src = await PDFDocument.create(), made = new Map();
  const types = only ? [only] : [...new Set(S.secs.map(s => s.type))];
  for (const t of types) { const p = src.addPage([cw, ch]); await drawPaper(p, styleKey(t), src, S.paper.color || null); made.set(t, p); }
  const emb = await doc.embedPages(types.map(t => made.get(t)));
  const E = new Map(types.map((t, i) => [t, emb[i]]));
  const bg = S.paper.color ? hexRgb(S.paper.color) : null;
  const page = () => {
    const p = doc.addPage([w + 2 * b, h + 2 * b]);
    if (b) { p.setTrimBox(b, b, w, h); p.setBleedBox(0, 0, w + 2 * b, h + 2 * b); }
    return p;
  };
  // frente: el margen del anillado va del lado del anillado; dorso (doble faz): del otro lado, para que coincidan
  const sheet = (t, backSide) => {
    const p = page();
    if (bg) p.drawRectangle({ x: 0, y: 0, width: w + 2 * b, height: h + 2 * b, color: bg });
    const x = side === "costado" ? (backSide ? 0 : bm) : 0, y = side === "arriba" ? (backSide ? bm : 0) : 0;
    p.drawPage(E.get(t), { x: b + x, y: b + y, width: cw, height: ch });
  };
  if (only) { sheet(only, false); return doc.save(); }
  const two = S.paper.print === "doble", full = jpg => { const p = page(); p.drawImage(jpg, { x: 0, y: 0, width: w + 2 * b, height: h + 2 * b }); return p; };
  full(await doc.embedJpg(await coverJpg(false, bmm)));
  if (two) page(); // dorso de la tapa, en blanco
  const F = await doc.embedFont(StandardFonts.HelveticaBold), sepBg = coverBase();
  for (const s of S.secs) {
    if (sepCount()) {
      const p = page(); p.drawRectangle({ x: 0, y: 0, width: w + 2 * b, height: h + 2 * b, color: hexRgb(sepBg) });
      const text = safeText(F, s.name || TYPE_NAME[s.type]), size = Math.min(34, w / 12), tw = F.widthOfTextAtSize(text, size);
      if (text) p.drawText(text, { x: b + (w - tw) / 2 + (side === "costado" ? bm / 2 : 0), y: b + h / 2, size, font: F, color: hexRgb(inkFor(sepBg)) });
      if (two) page();
    }
    for (let i = 0; i < s.hojas; i++) { sheet(s.type, false); if (two) sheet(s.type, true); }
  }
  if (two) page(); // dorso de la contratapa, en blanco
  full(await doc.embedJpg(await coverJpg(true, bmm)));
  return doc.save();
}
/* ---------- CMYK para imprenta ----------
   Conversión simple (sin perfil de color): los colores de las hojas pasan de RGB a CMYK en el PDF,
   y las imágenes de las tapas se vuelven a guardar en CMYK. */
export function rgbToCmyk(r, g, b) {
  const k = 1 - Math.max(r, g, b);
  if (k >= 0.999) return [0, 0, 0, 1];
  return [(1 - r - k) / (1 - k), (1 - g - k) / (1 - k), (1 - b - k) / (1 - k), k];
}
const n4 = v => (Math.round(v * 10000) / 10000).toString();
export function cmykContent(text) {
  return text.replace(/(^|[\s\]])(-?\d*\.?\d+)\s+(-?\d*\.?\d+)\s+(-?\d*\.?\d+)\s+(rg|RG)(?=[\s\/\[(]|$)/g, (m, pre, r, g, b, op) =>
    pre + rgbToCmyk(+r, +g, +b).map(n4).join(" ") + (op === "rg" ? " k" : " K"));
}
const latin1 = u8 => { let s = ""; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return s; };
const fromLatin1 = s => { const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255; return u; };
async function deflate(u8) {
  const cs = new Blob([u8]).stream().pipeThrough(new CompressionStream("deflate"));
  return new Uint8Array(await new Response(cs).arrayBuffer());
}
async function jpegToCmyk(bytes) { // devuelve los píxeles CMYK (8 bits) de un JPG
  const bmp = await createImageBitmap(new Blob([bytes], { type: "image/jpeg" }));
  const c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height;
  const g = c.getContext("2d"); g.drawImage(bmp, 0, 0); bmp.close?.();
  const d = g.getImageData(0, 0, c.width, c.height).data, out = new Uint8Array(c.width * c.height * 4);
  for (let i = 0, j = 0; i < d.length; i += 4, j += 4) {
    const [C, M, Y, K] = rgbToCmyk(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255);
    out[j] = C * 255 + 0.5; out[j + 1] = M * 255 + 0.5; out[j + 2] = Y * 255 + 0.5; out[j + 3] = K * 255 + 0.5;
  }
  return { w: c.width, h: c.height, data: out };
}
export async function toCmyk(bytes, toPixels = jpegToCmyk) {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const N = n => PDFName.of(n), contents = new Set();
  for (const p of doc.getPages()) { // los contenidos de cada página (uno o varios)
    const c = p.node.get(N("Contents"));
    if (!c) continue;
    const v = c.asArray ? c : doc.context.lookup(c);
    for (const r of v?.asArray ? v.asArray() : [c]) contents.add(r.toString());
  }
  for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    const d = obj.dict, sub = d.get(N("Subtype"));
    if (sub === N("Image")) {
      if (d.get(N("Filter")) !== N("DCTDecode") || d.get(N("ColorSpace")) !== N("DeviceRGB")) continue;
      const px = await toPixels(obj.contents);
      const ns = PDFRawStream.of(doc.context.obj({ Type: "XObject", Subtype: "Image", Width: px.w, Height: px.h, ColorSpace: "DeviceCMYK", BitsPerComponent: 8, Filter: "FlateDecode" }), await deflate(px.data));
      ns.dict.set(N("Length"), PDFNumber.of(ns.contents.length));
      doc.context.assign(ref, ns);
      continue;
    }
    if (sub !== N("Form") && !contents.has(ref.toString())) continue; // solo contenidos de páginas y formularios
    let text; try { text = latin1(decodePDFRawStream(obj).decode()); } catch { continue; }
    if (!/\b(rg|RG)\b/.test(text)) continue;
    const out = await deflate(fromLatin1(cmykContent(text)));
    for (const k of ["Filter", "DecodeParms", "Length"]) d.delete(N(k));
    const ns = PDFRawStream.of(d, out);
    d.set(N("Filter"), N("FlateDecode")); d.set(N("Length"), PDFNumber.of(out.length));
    doc.context.assign(ref, ns);
  }
  return doc.save({ useObjectStreams: true });
}
async function downloadPdf(btn) {
  const was = btn.textContent; btn.disabled = true; btn.textContent = "Armando el archivo…";
  try {
    let bytes = await printPdf();
    if (S.cmyk) { btn.textContent = "Pasando a CMYK…"; bytes = await toCmyk(bytes); }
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
  if (S.cover.kind === "img" || (!S.back.linked && S.back.kind === "img")) tot += P.imagenPropia || 0;
  return tot;
}
function describe(c, back) {
  const base = c.kind === "color" ? `color ${nameOf(COVER_COLORS, c.color).toLowerCase()} (${c.color})` : c.kind === "lin" ? `diseño de Lin "${(DESIGNS.find(d => d.url === c.design) || {}).nombre || "elegido"}"` : "con mi imagen";
  const bits = [];
  if (c.margin?.size) bits.push("margen " + nameOf(LIST_COLORS, c.margin.color).toLowerCase());
  if (c.decos.length) bits.push("adornos: " + c.decos.map(d => d.k.toLowerCase()).join(", "));
  if (c.title.on && c.title.text.trim()) bits.push(`título "${c.title.text.trim().replace(/\n+/g, " ")}" en ${c.title.font}${c.box.on ? " con recuadro" : ""}`);
  else if (!back) bits.push("sin título");
  if (c.star.on) bits.push("estrella");
  const texts = c.stickers.filter(s => s.text), stk = c.stickers.length - texts.length;
  if (texts.length) bits.push("texto: " + texts.map(s => `"${s.text.replace(/\n+/g, " ")}"`).join(", "));
  if (stk) bits.push(stk === 1 ? "1 sticker" : stk + " stickers");
  return `${base}${bits.length ? "; " + bits.join(", ") : ""}`;
}
function lines() {
  const [wmm, hmm] = dims(), z = sizeOf(S.size), r = ringOf(S.ring.type), t = tapaOf(S.tapa), H = totalHojas();
  const out = [
    ["Tamaño", `${z.nombre} (${cm(wmm)} × ${cm(hmm)} cm), ${S.orient === "h" ? "apaisado" : "vertical"}`],
    ["Anillado", `${r.nombre}${r.detalle ? ` (${r.detalle})` : ""}, ${nameOf(A.coloresAnillado, S.ring.color).toLowerCase()}, ${S.ring.side === "arriba" ? "arriba" : "al costado"}`],
    ["Tapas", `${t.nombre.toLowerCase()} (${t.detalle})`],
    ["Portada", describe(S.cover, false)],
    ["Contratapa", S.back.linked ? "igual a la tapa, sin título" : describe(S.back, true)],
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
  const backOwn = !S.back.linked;
  const imgs = [(S.cover.kind === "img" && S.cover.img) || (backOwn && S.back.kind === "img" && S.back.img) ? "mis imágenes de tapa" : "",
    [...S.cover.stickers, ...(backOwn ? S.back.stickers : [])].some(s => s.src?.startsWith("img:")) ? "mis stickers" : ""].filter(Boolean);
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
const syncers = [];
function opts(box, items, get, set) {
  box.innerHTML = items.map(([v, label, small]) => `<button class="opt" type="button" data-v="${esc(v)}">${esc(label)}${small ? `<small>${esc(small)}</small>` : ""}</button>`).join("");
  box.onclick = e => { const b = e.target.closest("button[data-v]"); if (b) set(b.dataset.v); };
  const sync = () => box.querySelectorAll("button[data-v]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.v === String(get()))));
  syncers.push(sync);
}
/** Fila de colores como en el Cuaderno: rápidos, rueda con código y cuentagotas. */
function swatches(box, list, get, set, { auto = null, track = true } = {}) {
  const items = [...(auto ? [["", auto]] : []), ...list];
  box.innerHTML = items.map(([name, hex]) => hex || !auto ? `<button class="sw" type="button" data-h="${esc(hex)}" aria-label="${esc(name)}" title="${esc(name)}" style="background:${hex || "#fff"}"></button>`
    : `<button class="sw" type="button" data-h="" aria-label="${esc(name)}" title="${esc(name)}" style="background:repeating-linear-gradient(45deg,#fff 0 5px,#E6DDE4 5px 10px)"></button>`).join("") +
    `<button class="sw pick" type="button" data-w="1" aria-label="Otro color: rueda y código" title="Otro color"></button>` +
    `<button class="sw drop" type="button" data-d="1" aria-label="Cuentagotas: tomar un color de la tapa" title="Cuentagotas"><svg viewBox="0 0 24 24"><path d="m14 4 6 6M4 20l2-5 8-8 3 3-8 8z"/></svg></button>`;
  const panel = el("div", { class: "cw-inline", hidden: true }); box.after(panel);
  let wheel = null;
  box.onclick = e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.w) {
      panel.hidden = !panel.hidden;
      if (!panel.hidden) {
        if (!wheel) { wheel = colorWheel(el, { value: get() || "#9A72B5", presets: COVER_COLORS, onChange: hex => set(hex, true) }); panel.append(wheel.node); panel.addEventListener("pointerup", () => commit()); panel.addEventListener("change", () => commit()); }
        else wheel.set?.(get() || "#9A72B5");
      }
      return;
    }
    if (b.dataset.d) {
      if (view === "hoja") showView(editingBack() ? "contra" : "tapa");
      dropFn = hex => { set(hex); }; cv.style.cursor = "crosshair"; paint();
      toast("Toca la tapa donde está el color que quieres");
      return;
    }
    panel.hidden = true; set(b.dataset.h || null);
  };
  const sync = () => {
    const cur = (get() || "").toLowerCase(); let found = false;
    box.querySelectorAll("button[data-h]").forEach(b => { const on = b.dataset.h.toLowerCase() === cur; found ||= on; b.setAttribute("aria-pressed", String(on)); });
    const pk = box.querySelector(".pick"); pk.setAttribute("aria-pressed", String(!found && !!cur)); if (!found && cur) pk.style.background = cur; else pk.style.background = "";
  };
  if (track) syncers.push(sync); else sync();
  return sync;
}
let DESIGNS = [], STICKERS = [];
const xStyle = { font: null, color: null }; // letra y color del próximo texto
function buildForm() {
  opts($("sizes"), A.tamanos.map(t => [t.id, t.nombre, `${cm(t.mm[0])} × ${cm(t.mm[1])} cm`]), () => S.size, v => change(st => { st.size = v; }));
  opts($("orient"), [["v", "Vertical"], ["h", "Apaisado"]], () => S.orient, v => change(st => { st.orient = v; }));
  opts($("rings"), A.anillados.map(r => [r.id, r.nombre, r.detalle]), () => S.ring.type, v => change(st => { st.ring.type = v; }));
  swatches($("ringColors"), A.coloresAnillado, () => S.ring.color, (h, live) => change(st => { st.ring.color = h || A.coloresAnillado[0][1]; }, { soon: live, form: !live }));
  opts($("ringSide"), [["costado", "Al costado"], ["arriba", "Arriba"]], () => S.ring.side, v => change(st => { st.ring.side = v; }));
  opts($("tapas"), A.tapas.map(t => [t.id, t.nombre, t.detalle]), () => S.tapa, v => change(st => { st.tapa = v; }));
  opts($("editWhich"), [["tapa", "Tapa"], ["contra", "Contratapa"]], () => editingBack() ? "contra" : "tapa", v => { sel = null; showView(v); syncForm(); });
  $("linked").onchange = e => change(st => { if (e.target.checked) { st.back.linked = true; } else unlinkBack(st); });
  opts($("coverKind"), [["color", "Color"], ...(DESIGNS.length ? [["lin", "Diseños de Lin"]] : []), ["img", "Mi imagen"]], () => (editingBack() ? backView() : S.cover).kind, v => changeC(c => {
    c.kind = v; if (v === "lin" && !c.design && DESIGNS[0]) c.design = DESIGNS[0].url;
    if (v === "img" && !c.img) setTimeout(() => $("imgFile").click(), 0);
  }));
  swatches($("coverColors"), COVER_COLORS, () => (editingBack() ? backView() : S.cover).color, (h, live) => changeC(c => { c.color = h || "#9A72B5"; c.kind = "color"; }, { soon: live, form: !live }));
  $("designs").innerHTML = DESIGNS.map(d => `<button type="button" data-u="${esc(d.url)}" aria-label="${esc(d.nombre)}" title="${esc(d.nombre)}"><img src="${esc(d.url)}" alt="" loading="lazy"></button>`).join("");
  $("designs").onclick = e => { const b = e.target.closest("button[data-u]"); if (b) changeC(c => { c.design = b.dataset.u; }); };
  syncers.push(() => $("designs").querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.u === (editingBack() ? backView() : S.cover).design))));
  $("imgEdit").onclick = () => editCoverImage();
  // margen alrededor de la tapa
  $("mSize").oninput = e => changeC(c => { c.margin.size = +e.target.value; }, { soon: true, form: false });
  swatches($("mColors"), [["Blanco", "#FFFFFF"], ...COVER_COLORS], () => (editingBack() ? backView() : S.cover).margin.color, (h, live) => changeC(c => { c.margin.color = h || "#FFFFFF"; if (!c.margin.size) c.margin.size = 0.04; }, { soon: live, form: !live }));
  // adornos: se pueden poner varios; tocar uno lo suma, la ✕ lo quita; cada uno con su color y transparencia
  $("decos").innerHTML = DECOS.map(d => `<button class="opt" type="button" data-k="${d}">${d}</button>`).join("");
  $("decos").onclick = e => { const b = e.target.closest("button[data-k]"); if (!b) return; const k = b.dataset.k;
    if ((editingBack() ? backView() : S.cover).decos.some(d => d.k === k)) { changeC(c => { c.decos = c.decos.filter(d => d.k !== k); }); toast(k + " quitado", true); }
    else changeC(c => { c.decos.push({ k, color: null, fade: 0 }); }); };
  syncers.push(() => { const ds = (editingBack() ? backView() : S.cover).decos; $("decos").querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(ds.some(d => d.k === b.dataset.k)))); });
  // título
  $("font").innerHTML = FONTS.map(([n, css]) => `<option value="${esc(n)}" style="font:${css.replace("{s}", 18).replace(/"/g, "'")}">${esc(n)}</option>`).join("");
  $("font").onchange = e => changeC(c => { c.title.font = e.target.value; });
  $("title").oninput = e => changeC(c => { c.title.text = e.target.value; }, { soon: true, form: false });
  $("title").onblur = commit;
  $("titleX").onclick = () => { changeC(c => { c.title.on = false; }); if (sel?.k === "title") sel = null; refresh(); toast("Título quitado", true); };
  $("titleBack").onclick = () => { changeC(c => { c.title.on = true; if (!c.title.text.trim()) c.title.text = "Mi cuaderno"; }); $("title").focus(); };
  swatches($("inkColors"), INKS, () => C().title.color, (h, live) => changeC(c => { c.title.color = h; }, { soon: live, form: !live }), { auto: "Automático" });
  $("tSize").oninput = e => changeC(c => { c.title.scale = +e.target.value; }, { soon: true, form: false });
  $("boxOn").onchange = e => changeC(c => { c.box.on = e.target.checked; });
  swatches($("boxColors"), [["Blanco", "#FFFFFF"], ...COVER_COLORS], () => C().box.color, (h, live) => changeC(c => { c.box.color = h; c.box.on = true; }, { soon: live, form: !live }), { auto: "Automático" });
  $("boxFade").oninput = e => changeC(c => { c.box.fade = +e.target.value; }, { soon: true, form: false });
  // estrella
  $("starOn").onchange = e => changeC(c => { c.star.on = e.target.checked; });
  swatches($("starColors"), INKS, () => C().star.color, (h, live) => changeC(c => { c.star.color = h; c.star.on = true; }, { soon: live, form: !live }), { auto: "Automático" });
  $("starFade").oninput = e => changeC(c => { c.star.fade = +e.target.value; }, { soon: true, form: false });
  // texto extra: puede tener varias líneas
  $("xFont").innerHTML = `<option value="">Como el título</option>` + FONTS.map(([n]) => `<option>${esc(n)}</option>`).join("");
  $("xFont").onchange = e => { xStyle.font = e.target.value || null; };
  swatches($("xColors"), INKS, () => xStyle.color, h => { xStyle.color = h; syncForm(); }, { auto: "Como el título" });
  $("xAdd").onclick = () => {
    const t = $("xText").value.trim(); if (!t) { $("xText").focus(); return; }
    const c = C(), n = c.stickers.filter(s => s.text).length; // cada texto nuevo va un poco más abajo, para que no se encimen
    changeC(cc => { cc.stickers.push({ text: t, font: xStyle.font, color: xStyle.color, x: 0.5, y: Math.min(0.94, (editingBack() ? 0.45 : 0.76) + n * 0.08), w: Math.min(0.8, 0.12 + t.split("\n").reduce((m, l) => Math.max(m, l.length), 0) * 0.035), rot: 0 }); });
    sel = { k: "sticker", i: C().stickers.length - 1 }; $("xText").value = ""; if (view === "hoja") showView("tapa"); refreshSel(); paint();
  };
  // stickers
  $("stickers").innerHTML = STICKERS.map(s => `<button type="button" data-s="${esc(s.url)}" aria-label="Sticker ${esc(s.nombre)}" title="${esc(s.nombre)}"><img src="${esc(s.url)}" alt="" loading="lazy"></button>`).join("");
  $("stickers").onclick = e => { const b = e.target.closest("button[data-s]"); if (b) addSticker(b.dataset.s); };
  // hojas
  opts($("print"), [["doble", "Doble faz", "de los dos lados"], ["simple", "Simple faz", "de un lado"]], () => S.paper.print, v => change(st => { st.paper.print = v; }));
  swatches($("paperColors"), PAPER_BGS.filter(([, h]) => h), () => S.paper.color, (h, live) => change(st => { st.paper.color = h || ""; }, { soon: live, form: !live }), { auto: "Blanco" });
  $("seps").onchange = e => change(st => { st.seps = e.target.checked; });
  $("bleed").onchange = e => change(st => { st.bleed = e.target.checked; });
  $("cmyk").onchange = e => change(st => { st.cmyk = e.target.checked; });
  $("addSec").onclick = () => { change(st => { st.secs.push({ id: uid(), type: "punteada", hojas: 20, name: "" }); }); curSec = S.secs.length - 1; openPicker = S.secs[curSec].id; buildSecs(); showView("hoja"); };
  $("cName").oninput = e => change(st => { st.client.name = e.target.value; }, { soon: true, form: false });
  $("cNote").oninput = e => change(st => { st.client.note = e.target.value; }, { soon: true, form: false });
  $("cName").onblur = $("cNote").onblur = commit;
  $("imgFile").onchange = async e => {
    const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
    try { const id = uid(); IMG[id] = await readImage(f, 2400, "image/jpeg"); changeC(c => { c.kind = "img"; c.img = id; c.imgOrig = null; c.pe = null; c.fx = { z: 1, x: 0, y: 0, flip: false, rot: 0 }; }); if (view === "hoja") showView("tapa"); }
    catch { toast("No pude abrir esa imagen."); }
  };
  $("stkFile").onchange = async e => {
    const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
    try { const id = uid(); IMG[id] = await readImage(f, 900, "image/png"); addSticker("img:" + id); }
    catch { toast("No pude abrir esa imagen."); }
  };
}
function addSticker(src) {
  changeC(c => { c.stickers.push({ src, x: 0.5, y: 0.75, w: 0.2, rot: 0, flip: false }); });
  sel = { k: "sticker", i: C().stickers.length - 1 };
  if (view === "hoja") showView("tapa"); refreshSel(); paint();
}
let lastDecoKey = "";
function buildDecoRows() {
  const c = editingBack() ? backView() : S.cover, key = (editingBack() ? "b" : "f") + c.decos.map(d => d.k).join();
  if (key === lastDecoKey) return; lastDecoKey = key;
  const box = $("decoRows"); box.innerHTML = "";
  c.decos.forEach((d, i) => {
    const row = el("div", { class: "deco-row" },
      el("div", { class: "row" }, el("b", { text: d.k }), el("button", { class: "ib x", type: "button", "aria-label": "Quitar " + d.k, onclick: () => { changeC(cc => { cc.decos.splice(i, 1); }); toast(d.k + " quitado", true); } }, "×")));
    const sw = el("div", { class: "swl" }); row.append(sw);
    const fade = el("input", { type: "range", min: "0", max: "1", step: "0.05", value: String(d.fade || 0), "aria-label": "Transparencia de " + d.k });
    fade.oninput = () => changeC(cc => { cc.decos[i].fade = +fade.value; }, { soon: true, form: false });
    row.append(el("label", { class: "lab" }, "Transparencia", fade));
    box.append(row);
    const swSync = swatches(sw, [...INKS, ...COVER_COLORS], () => (editingBack() ? backView() : S.cover).decos[i]?.color, (h, live) => changeC(cc => { cc.decos[i].color = h; }, { soon: live, form: !live }), { auto: "Automático", track: false });
    row._sync = () => { swSync(); const dd = (editingBack() ? backView() : S.cover).decos[i]; if (dd && document.activeElement !== fade) fade.value = dd.fade || 0; };
  });
}
function syncForm() {
  buildDecoRows();
  syncers.forEach(f => f());
  const back = editingBack(), c = back ? backView() : S.cover;
  $("linkRow").hidden = !back; $("linked").checked = !!S.back.linked;
  $("qColor").hidden = c.kind !== "color"; $("qLin").hidden = c.kind !== "lin"; $("qImg").hidden = c.kind !== "img";
  $("imgEdit").hidden = !(c.kind === "img" && c.img) && c.kind !== "lin";
  if (document.activeElement !== $("mSize")) $("mSize").value = c.margin.size || 0;
  $("mColors").hidden = !c.margin.size;
  $("qTitle").hidden = back;
  if (document.activeElement !== $("title")) $("title").value = c.title.text;
  $("titleField").hidden = !c.title.on; $("titleBack").hidden = c.title.on; $("titleOpts").hidden = !c.title.on;
  $("font").value = c.title.font; if (document.activeElement !== $("tSize")) $("tSize").value = c.title.scale;
  $("boxOn").checked = c.box.on; $("boxColors").hidden = $("boxFadeRow").hidden = !c.box.on;
  if (document.activeElement !== $("boxFade")) $("boxFade").value = c.box.fade || 0;
  $("starOn").checked = c.star.on; $("starColors").hidden = $("starFadeRow").hidden = !c.star.on;
  if (document.activeElement !== $("starFade")) $("starFade").value = c.star.fade || 0;
  $("decoRows").querySelectorAll(".deco-row").forEach(r => r._sync?.());
  $("seps").checked = S.seps; $("seps").closest("label").hidden = S.secs.length < 2;
  $("bleed").checked = S.bleed !== false;
  $("cmyk").checked = !!S.cmyk;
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
  if (v !== view) sel = null;
  view = v;
  document.querySelectorAll(".tab").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.view === v)));
  cv.hidden = v === "hoja"; pg.hidden = v !== "hoja";
  if (v === "hoja") paintPage();
  else { $("cap").textContent = v === "tapa" ? "Arrastra el título, los textos o los stickers para moverlos." : S.back.linked ? "Contratapa: igual a la tapa, sin título." : "Contratapa"; paint(); }
  $("editTarget").textContent = v === "contra" ? "Estás editando la contratapa." : "Estás editando la tapa.";
  syncForm(); refreshSel();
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
  const t = e.target, typing = t.matches?.("input[type=text],textarea,input[type=number],select");
  if (e.key === "Escape" && document.querySelector(".sheet")) { closeSheet(); return; }
  if (e.key === "Escape" && dropFn) { dropFn = null; cv.style.cursor = ""; paint(); return; }
  if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "z" && !typing) { e.preventDefault(); e.shiftKey ? redo() : undo(); }
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y" && !typing) { e.preventDefault(); redo(); }
  else if ((e.key === "Delete" || e.key === "Backspace") && sel && !typing) { e.preventDefault(); removeSel(); }
});
$("pdf").onclick = e => downloadPdf(e.currentTarget);
$("pdfTop").onclick = e => downloadPdf(e.currentTarget);

/** Pedidos guardados o links de la primera versión: adorno único y contratapa de un color. */
function upgrade(o) {
  const base = fresh();
  const cov = (c, back) => {
    const f = freshCover(back), x = { ...f, ...(c || {}) };
    x.title = { ...f.title, ...(c?.title || {}) }; x.box = { ...f.box, ...(c?.box || {}) }; x.star = { ...f.star, ...(c?.star || {}) };
    x.fx = { ...f.fx, ...(c?.fx || {}) }; x.margin = { ...f.margin, ...(c?.margin || {}) };
    if (!Array.isArray(x.decos)) x.decos = c?.deco && c.deco !== "Liso" ? [{ k: c.deco, color: c.decoColor || null, fade: 0 }] : [];
    x.decos = x.decos.filter(d => DECOS.includes(d?.k)).map(d => ({ k: d.k, color: d.color || null, fade: +d.fade || 0 }));
    x.stickers = (Array.isArray(x.stickers) ? x.stickers : []).filter(s => s && (s.src || s.text));
    delete x.deco; delete x.decoColor;
    return x;
  };
  const out = { ...base, ...o, v: 2 };
  out.ring = { ...base.ring, ...(o.ring || {}) }; out.paper = { ...base.paper, ...(o.paper || {}) }; out.client = { ...base.client, ...(o.client || {}) };
  out.cover = cov(o.cover, false);
  if (o.v === 1) { out.back = freshCover(true); if (o.back?.color) { out.back.linked = false; out.back.color = o.back.color; } }
  else out.back = cov(o.back, true);
  if (!A.tamanos.some(t => t.id === out.size)) out.size = base.size;
  if (!A.anillados.some(r => r.id === out.ring.type)) out.ring.type = base.ring.type;
  out.secs = (Array.isArray(o.secs) ? o.secs : []).filter(x => TYPE_NAME[x?.type]).map(x => ({ id: x.id || uid(), type: x.type, hojas: clamp(+x.hojas || 1, 1, A.hojasMax), name: x.name || "" }));
  if (!out.secs.length) out.secs = base.secs;
  return out;
}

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
  if (loaded && (loaded.v === 1 || loaded.v === 2)) { try { S = upgrade(loaded); } catch (err) { console.error(err); S = fresh(); } last = JSON.stringify(S); }
  $("fromLink").hidden = !fromLink;
  if (fromLink) history.replaceState(null, "", location.pathname);
  buildForm(); syncHist(); showView("tapa"); refresh();
  document.fonts?.ready?.then(() => paint());
}
start();
