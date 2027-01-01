// Cuaderno Todo en Uno · lector y editor de PDF de Lin Papelería Digital.
// Motor de PDF: PDF.js (Mozilla, Apache-2.0). Operaciones de páginas: pdf-lib (MIT).
import { ESTRELLA_D, ESTRELLA_CX, ESTRELLA_CY, ESTRELLA_H } from "./estrella.js";
import { LITE, LITE_OFF, pro } from "./edition.js";
/* cómo se llaman las cosas: en la completa son cuadernos; en la Lite, agendas (las de Lin) o documentos */
const AGENDA_MARKS = ["salud", "dopamina", "water tracker", "meal tracker", "games tracker", "book tracker", "movie tracker", "mi playlist", "impulse box", "modelo accre", "mi energia"];
const isAgenda = d => !!d?.secciones?.some?.(t => AGENDA_MARKS.includes(t));
let LIB_ALL = [];
const wordOf = d => !LITE ? "cuaderno" : isAgenda(d) ? "agenda" : "documento";
const thisOf = d => (wordOf(d) === "agenda" ? "esta " : "este ") + wordOf(d);
const yourOf = d => "tu " + wordOf(d);
/** "tus cuadernos" en la completa; en la Lite "tu agenda", "tus agendas" o "tus documentos" */
function libWord() {
  if (!LITE) return "tus cuadernos";
  if (LIB_ALL.some(d => !isAgenda(d))) return "tus documentos";
  return LIB_ALL.length > 1 ? "tus agendas" : "tu agenda";
}
const libPlural = () => libWord().startsWith("tus");
const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
import * as pdfjsLib from "../vendor/pdfjs/pdf.min.mjs";
import { createBackup, restoreBackup } from "./backup.js";
import { editPhoto, shapePath } from "./photo.js";
import { makeCurl, snapPage, drawInnerCover, avgColor, rasterize } from "./curl.js";
import { FlipBook, flipbookHtml } from "./flipbook.js";
import { scanSheet } from "./escanear.js";
import { openLiquid } from "./liquido.js";
import { imageSearchSheet } from "./buscar-imagenes.js";
import { shapesSheet, textSheet, stickersSheet, tapeSheet, lineFile, FONTS, allStickers, shrinkToDataUrl, rasterIfSvg, myShapesSheet } from "./decorar.js";
import { cutoutSticker } from "./recorte.js";
import { qrCanvas, readQr, scanQrCamera } from "./enlaces.js";
import { FRAMES, frameCanvas, frameFile, readFrameMark, frameSlot } from "./marcos.js";
import { applyAccent, colorDialog, colorWheel, wheelButton, pickColor, normHex, ACCENT_PRESETS } from "./theme.js";
import * as store from "./store.js";
import { loadMyFonts, addMyFont, removeMyFont, restoreMyFont, myFonts, myFontFamily, typeFonts, typeFont, typeFontBytes } from "./letras.js";
import * as sync from "./sync.js";
import { outlineTitles, hasSection, findSectionPage } from "./secciones.js";

globalThis.pdfjsLib = pdfjsLib;
const V = await import("../vendor/pdfjs/pdf_viewer.mjs");
const { AnnotationEditorType: ED, AnnotationEditorParamsType: EP, AnnotationMode } = pdfjsLib;

const BASE = new URL("../", import.meta.url).href;
pdfjsLib.GlobalWorkerOptions.workerSrc = BASE + "vendor/pdfjs/pdf.worker.min.mjs";
const DOC_OPTS = {
  cMapUrl: BASE + "vendor/pdfjs/cmaps/",
  cMapPacked: true,
  standardFontDataUrl: BASE + "vendor/pdfjs/standard_fonts/",
  wasmUrl: BASE + "vendor/pdfjs/wasm/",
  isEvalSupported: false,
  enableXfa: false,
};

const $ = s => document.querySelector(s);
const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") n.className = v;
    else if (k === "text") n.textContent = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) n.setAttribute(k, v === true ? "" : v);
  }
  for (const k of kids.flat()) if (k != null) n.append(k.nodeType ? k : document.createTextNode(k));
  return n;
};
const icon = id => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.innerHTML = `<use href="#${id}"/>`; return s; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------------- avisos, ocupado, hojas ---------------- */
let toastTimer;
function toast(msg, ms = 2600) {
  if (!msg) return;
  const t = $("#toast");
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, ms);
}
function busy(on, text = "Un momento…") {
  $("#busyText").textContent = text; $("#busy").hidden = !on;
}
let sheetOnClose = null;
/* las hojas que se abren desde otra se apilan: la flecha de arriba vuelve a la anterior */
const sheetStack = [];
let pendingBack = null, pendingBackT = 0;   // el menú desde el que se tocó una opción, por si esa opción abre otra hoja
/** Cierra el menú y hace lo elegido; si eso abre otra hoja, esa trae la flecha para volver al menú. */
function menuGo(fn) {
  const snap = !$("#sheet").hidden ? snapSheet() : null;
  closeSheet();
  if (snap) { pendingBack = snap; clearTimeout(pendingBackT); pendingBackT = setTimeout(() => { pendingBack = null; }, 2500); }
  return fn();
}
const snapSheet = () => ({ title: $("#sheetTitle").textContent, kids: [...$("#sheetBody").childNodes], onClose: sheetOnClose, top: $("#sheetBody").scrollTop });
function openSheet(title, body, onClose) {
  const b = $("#sheetBody"), was = !$("#sheet").hidden, prevTitle = $("#sheetTitle").textContent;
  if (was && prevTitle && prevTitle !== title) sheetStack.push({ title: prevTitle, kids: [...b.childNodes], onClose: sheetOnClose, top: b.scrollTop });
  else if (!was) { sheetStack.length = 0; if (pendingBack && pendingBack.title !== title) sheetStack.push({ ...pendingBack, onClose: null }); }
  pendingBack = null;
  $("#sheetTitle").textContent = title;
  b.replaceChildren(...[].concat(body).filter(x => x != null)); b.scrollTop = 0;
  $("#sheet").hidden = false; $("#sheetBack").hidden = false;
  $("#sheetPrev").hidden = !sheetStack.length;
  sheetOnClose = onClose || null;
}
function closeSheet() {
  sheetStack.length = 0; pendingBack = null;
  $("#sheet").hidden = true; $("#sheetBack").hidden = true;
  const f = sheetOnClose; sheetOnClose = null; f?.();
}
/** Vuelve a la hoja de antes, si la hay. */
function sheetGoBack() {
  const prev = sheetStack.pop(); if (!prev) return false;
  const f = sheetOnClose; sheetOnClose = null; f?.();
  if ($("#sheet").hidden) return true;   // lo de esta hoja la cerró del todo
  $("#sheetTitle").textContent = prev.title;
  const b = $("#sheetBody"); b.replaceChildren(...prev.kids); b.scrollTop = prev.top || 0;
  sheetOnClose = prev.onClose; $("#sheetPrev").hidden = !sheetStack.length;
  return true;
}
$("#sheetPrev").onclick = () => sheetGoBack();
$("#sheetClose").onclick = closeSheet;
$("#sheetBack").onclick = closeSheet;
/** Botón que cuenta un solo toque mientras trabaja (en el celu un segundo toque llegaba
    cuando ya se había abierto otra hoja, y la cerraba o repetía la acción). */
function oneTap(fn) {
  let running = false;
  return async e => {
    if (running) return;
    running = true; const b = e?.currentTarget; if (b) b.disabled = true;
    try { await fn(e); } finally { running = false; if (b) b.disabled = false; }
  };
}
const menuItem = (ic, label, onclick, opts = {}) => LITE && LITE_OFF.has(label) ? null :
  el("button", { class: "menu-item" + (opts.on ? " on" : "") + (opts.danger ? " danger" : ""), onclick: () => opts.keep ? onclick() : menuGo(onclick) },
    icon(ic), el("span", {}, label, opts.sub ? el("small", { text: opts.sub }) : null));
const group = (title, ...items) => { const k = items.flat().filter(Boolean); return k.length ? el("div", { class: "menu-group" }, el("h3", { text: title }), ...k) : null; };

function ask(title, { label, value = "", type = "text", ok = "Aceptar", min, max, inputmode = null } = {}) {
  return new Promise(resolve => {
    const input = el("input", { type, value, min, max, inputmode: inputmode || (type === "number" ? "numeric" : null), autocomplete: type === "password" ? "off" : null });
    let done = false;
    const finish = v => { if (done) return; done = true; resolve(v); closeSheet(); };
    const form = el("form", { onsubmit: e => { e.preventDefault(); finish(input.value); } },
      el("label", { class: "field" }, label, input),
      el("div", { class: "row end", style: "margin-top:14px" },
        el("button", { type: "button", class: "btn ghost small", onclick: () => finish(null) }, "Cancelar"),
        el("button", { type: "submit", class: "btn small" }, ok)));
    openSheet(title, form, () => { if (!done) { done = true; resolve(null); } });
    setTimeout(() => { input.focus(); input.select?.(); }, 60);
  });
}
function confirmBox(title, text, ok = "Sí", danger = false) {
  return new Promise(resolve => {
    let done = false;
    const finish = v => { if (done) return; done = true; resolve(v); closeSheet(); };
    openSheet(title, [el("p", { text }), el("div", { class: "row end" },
      el("button", { class: "btn ghost small", onclick: () => finish(false) }, "Cancelar"),
      el("button", { class: "btn small" + (danger ? " danger" : ""), onclick: () => finish(true) }, ok))],
      () => { if (!done) { done = true; resolve(false); } });
  });
}

/* ---------------- worker de páginas ---------------- */
let pagesWorker, reqId = 0;
const pending = new Map();
function pageOp(op, ...args) {
  pagesWorker ||= Object.assign(new Worker(new URL("./pages-worker.js", import.meta.url), { type: "module" }), {
    onmessage: ({ data }) => { const p = pending.get(data.id); pending.delete(data.id); data.ok ? p.resolve(data) : p.reject(new Error(data.error)); },
    onerror: e => { for (const p of pending.values()) p.reject(new Error(e.message || "Error en el proceso de páginas")); pending.clear(); },
  });
  const id = ++reqId;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    const transfer = args.filter(a => a instanceof Uint8Array).map(a => a.buffer);
    pagesWorker.postMessage({ id, op, args }, transfer);
  });
}

/* ---------------- miniaturas ---------------- */
async function renderThumb(pdfPage, width, type = "image/jpeg") {
  const vp1 = pdfPage.getViewport({ scale: 1 });
  const vp = pdfPage.getViewport({ scale: width / vp1.width });
  const c = document.createElement("canvas");
  c.width = Math.round(vp.width); c.height = Math.round(vp.height);
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
  await pdfPage.render({ canvasContext: ctx, canvas: c, viewport: vp, annotationMode: AnnotationMode.ENABLE }).promise;
  return c.toDataURL(type, 0.8);
}

/* =========================================================
   BIBLIOTECA
   ========================================================= */
/* estanterías: grupos de cuadernos con nombre, guardados en las preferencias
   (cada cuaderno guarda en d.shelf el id de su estantería) */
const getShelves = () => store.getPref("shelves", []).then(x => Array.isArray(x) ? x : []);
/* etiquetas de colores para los cuadernos */
const TAG_COLORS = ["#e57373", "#ffb74d", "#f2d35b", "#81c784", "#4db6ac", "#64b5f6", "#9575cd", "#f06292", "#a1887f", "#90a4ae"];
const getTags = () => store.getPref("tags", []).then(x => Array.isArray(x) ? x : []);
const setTags = list => store.setPref("tags", list);
let tagFilter = null; // id de la etiqueta elegida para filtrar, o null
async function tagsSheet(d = null) {
  const draw = async () => {
    const tags = await getTags(), mine = new Set(d?.tags || []);
    // desde Opciones (sin cuaderno) se crean y se borran; desde un cuaderno, se ponen y se sacan
    const row = t => !d ? el("div", { class: "tag-row" },
      el("span", { class: "tag-pick" }, el("i", { class: "tag-dot", style: `background:${t.color}` }), el("span", { text: t.name })),
      el("button", { class: "icon-btn", "aria-label": "Borrar la etiqueta " + t.name, onclick: async () => {
        if (!await confirmBox(`¿Borrar "${t.name}"?`, "Se quita de todos los cuadernos. No se borra ningún cuaderno.", "Borrar")) return draw();
        await setTags((await getTags()).filter(x => x.id !== t.id));
        for (const x of await store.listDocs()) if (x.tags?.includes(t.id)) { x.tags = x.tags.filter(y => y !== t.id); if (!x.tags.length) delete x.tags; await store.putDoc(x); }
        if (tagFilter === t.id) tagFilter = null;
        renderLibrary(); tagsSheet();
      } }, icon("i-trash")))
    : el("div", { class: "tag-row" },
      el("button", { class: "tag-pick" + (mine.has(t.id) ? " on" : ""), "aria-pressed": String(mine.has(t.id)), onclick: async () => {
        mine.has(t.id) ? mine.delete(t.id) : mine.add(t.id);
        d.tags = [...mine]; if (!d.tags.length) delete d.tags;
        await store.putDoc(d); renderLibrary(); draw();
      } }, el("i", { class: "tag-dot", style: `background:${t.color}` }), el("span", { text: t.name }), mine.has(t.id) ? icon("i-check") : null));
    let color = TAG_COLORS[tags.length % TAG_COLORS.length];
    const name = el("input", { type: "text", placeholder: "Nueva etiqueta", "aria-label": "Nombre de la nueva etiqueta", maxlength: "24" });
    const dots = el("div", { class: "tag-colors" }, ...TAG_COLORS.map(c => el("button", { class: "tag-color" + (c === color ? " on" : ""), style: `background:${c}`, "aria-label": "Color " + c, onclick: e => {
      color = c; dots.querySelectorAll(".tag-color").forEach(b => b.classList.toggle("on", b === e.currentTarget)); } })));
    const add = async () => {
      const n = name.value.trim(); if (!n) return name.focus();
      const list = await getTags(), t = { id: store.newId(), name: n, color };
      list.push(t); await setTags(list);
      if (d) { d.tags = [...(d.tags || []), t.id]; await store.putDoc(d); }
      renderLibrary(); draw();
    };
    name.addEventListener("keydown", e => { if (e.key === "Enter") add(); });
    openSheet("Etiquetas", [
      tags.length ? el("div", { class: "tag-list" }, ...tags.map(row)) : el("p", { class: "muted small-hint", text: "Todavía no hay etiquetas." }),
      d && tags.length ? el("p", { class: "muted small-hint", text: "Para borrar una etiqueta: ⋯ de la biblioteca, Etiquetas." }) : null,
      el("div", { class: "tag-new" }, name, dots, el("button", { class: "btn", onclick: add }, "Agregar")),
    ]);
  };
  draw();
}
const setShelves = list => store.setPref("shelves", list);
async function newShelf() {
  const n = await ask("Nueva estantería", { label: "Nombre (por ejemplo: Agendas, Libros, Facultad)", ok: "Crear" });
  if (!n || !n.trim()) return null;
  const list = await getShelves(), sh = { id: store.newId(), name: n.trim() };
  list.push(sh); await setShelves(list);
  return sh;
}
let TAGS_NOW = [];
/* "+ Crear" va primero en la grilla, como en Kilonotes */
function createCard() {
  return el("div", { class: "nb nb-create" },
    LITE ? el("button", { class: "nb-cover", id: "newNbBtn", "aria-label": "Abrir un PDF", onclick: () => $("#importInput").click() }, icon("i-plus"), el("span", { text: "Abrir PDF" }))
      : el("button", { class: "nb-cover", id: "newNbBtn", "aria-label": "Crear un cuaderno nuevo", onclick: () => newNotebookSheet() }, icon("i-plus"), el("span", { text: "Crear" })));
}
/* la tira de cuero del candado toma el color que más se ve en la tapa */
const leatherCache = new Map();
function leatherClasp(d) {
  const c = el("span", { class: "nb-clasp", "aria-hidden": "true" }, el("i", { class: "strap" }), el("span", { class: "lockie" }, padlockSvg()));
  const key = d.id + ":" + (d.updated || ""), set = col => { if (col) c.style.setProperty("--leather", col); };
  if (leatherCache.has(key)) set(leatherCache.get(key));
  else if (d.thumb) dominantColor(d.thumb).catch(() => null).then(col => { col = col || docAccentOf(d); leatherCache.set(key, col); set(col); });
  else set(docAccentOf(d));
  return c;
}
/* en la estantería cada cuaderno tiene su forma (vertical o apaisado) y un tamaño según su hoja:
   un A4 ocupa todo el lugar y uno A5 se ve más chico; quedan parados sobre la misma línea */
function nbShape(d) {
  const pt = d.pagePt; if (!pt?.[0] || !pt?.[1]) return {};
  const [w, h] = pt, wide = w > h * 1.05, long = Math.max(w, h);
  const k = Math.min(1, Math.max(0.72, long / 842));
  // apaisado: el ancho manda; vertical: el alto (como libros parados)
  const width = wide ? 100 * k : 100 * k * Math.min(1, (w / h) / 0.72);
  return { wide, style: `--nb-ar:${(w / h).toFixed(3)};--nb-w:${width.toFixed(1)}%` };
}
function nbCard(d) {
  const shp = nbShape(d);
  return el("div", { class: "nb" + (d.lock ? " locked" : "") + (shp.wide ? " wide" : "") + (shp.style ? " sized" : ""), style: shp.style || null },
    el("div", { class: "nb-face" },
    el("button", { class: "nb-cover", "aria-label": "Abrir " + d.name + (d.lock ? " (con candado)" : ""), onclick: () => openDoc(d.id) },
      d.thumb ? el("img", { src: d.thumb, alt: "", onload: e => { const i = e.target; if (!d.pagePt && i.naturalWidth > i.naturalHeight * 1.05) i.closest(".nb")?.classList.add("wide"); } }) : null),
    // candadito en el borde, como los diarios de verdad: una tira que cruza la tapa y el candado en la punta
    d.lock && !unlocked.has(d.id) ? leatherClasp(d) : null,
    el("button", { class: "nb-menu", "aria-label": "Opciones de " + d.name, onclick: () => docMenu(d) }, icon("i-dots"))),
    el("b", {}, d.lock ? el("span", { class: "name-lock", title: "Con candado" }, icon("i-lock")) : null, d.name),
    el("small", { text: `${d.pages === 1 ? "1 página" : `${d.pages || "?"} páginas`} · ${fmtDate(d.updated)}` }),
    d.tags?.length && TAGS_NOW.length ? el("div", { class: "nb-tags" }, ...TAGS_NOW.filter(t => d.tags.includes(t.id)).map(t => el("i", { class: "tag-dot", style: `background:${t.color}`, title: t.name }))) : null);
}
function shelfMenu(sh, count) {
  openSheet(sh.name, [
    menuItem("i-note", "Cambiar nombre", async () => {
      const n = await ask("Cambiar nombre", { label: "Nombre de la estantería", value: sh.name });
      if (!n || !n.trim()) return;
      const list = await getShelves(); const x = list.find(y => y.id === sh.id); if (x) x.name = n.trim();
      await setShelves(list); renderLibrary();
    }),
    menuItem("i-up", "Subir", () => moveShelf(sh.id, -1), { sub: "Cambiar el orden de las estanterías" }),
    menuItem("i-down", "Bajar", () => moveShelf(sh.id, 1)),
    menuItem("i-trash", "Quitar estantería", async () => {
      const msg = count ? `Los ${count === 1 ? "cuaderno que tiene vuelve" : count + " cuadernos que tiene vuelven"} a "Sin estantería". No se borra ningún cuaderno.` : "Está vacía.";
      if (!await confirmBox(`¿Quitar "${sh.name}"?`, msg, "Quitar")) return;
      await setShelves((await getShelves()).filter(y => y.id !== sh.id));
      for (const d of await store.listDocs()) if (d.shelf === sh.id) { delete d.shelf; await store.putDoc(d); }
      renderLibrary();
    }, { danger: true }),
  ]);
}
async function moveShelf(id, delta) {
  const list = await getShelves(), i = list.findIndex(y => y.id === id), j = i + delta;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  await setShelves(list); renderLibrary();
}
async function moveToShelf(d) {
  const list = await getShelves();
  const put = async id => { if (id) d.shelf = id; else delete d.shelf; await store.putDoc(d); renderLibrary(); toast(id ? "Listo, está en la estantería" : "Listo"); };
  openSheet("Mover a estantería", [
    ...list.map(sh => menuItem("i-book", sh.name, () => put(sh.id), { on: d.shelf === sh.id })),
    menuItem("i-file", "Sin estantería", () => put(null), { on: !list.some(sh => sh.id === d.shelf) }),
    menuItem("i-plus", "Nueva estantería…", async () => { const sh = await newShelf(); if (sh) put(sh.id); }),
  ]);
}
let HAD_DOCS = null;
const fold = t => (t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
async function renderLibrary() {
  const all = await store.listDocs(), shelves = await getShelves();
  LIB_ALL = all;
  const q = fold($("#libSearch")?.value.trim());
  $("#libSearchWrap").hidden = all.length < 2;
  TAGS_NOW = await getTags();
  if (tagFilter && !TAGS_NOW.some(t => t.id === tagFilter)) tagFilter = null;
  $("#tagFilter").hidden = !TAGS_NOW.length;
  $("#tagFilter").replaceChildren(...TAGS_NOW.map(t => el("button", { class: "chip tag-chip" + (tagFilter === t.id ? " on" : ""), "aria-pressed": String(tagFilter === t.id),
    onclick: () => { tagFilter = tagFilter === t.id ? null : t.id; renderLibrary(); } }, el("i", { class: "tag-dot", style: `background:${t.color}` }), t.name)));
  const docs = all.filter(d => (!q || fold(d.name).includes(q)) && (!tagFilter || d.tags?.includes(tagFilter)));
  $("#noResults").hidden = !(q || tagFilter) || docs.length > 0;
  if (q) $("#noResults").textContent = LITE ? `No encontré nada con "${$("#libSearch").value.trim()}".` : `No encontré cuadernos con "${$("#libSearch").value.trim()}".`;
  else if (tagFilter) $("#noResults").textContent = "Ningún cuaderno tiene esa etiqueta.";
  $("#deepSearchBtn").hidden = !q;
  if (q) $("#deepSearchBtn span").textContent = `Buscar "${$("#libSearch").value.trim()}" dentro de las hojas`;
  if (!q || q !== deepQ) { $("#deepResults").hidden = true; $("#deepResults").replaceChildren(); deepQ = ""; }
  const shelf = $("#shelf"), wrap = $("#shelves");
  shelf.replaceChildren(); wrap.replaceChildren();
  $("#emptyShelf").hidden = all.length > 0 || shelves.length > 0;
  // el aviso para pedir la agenda: solo hasta que se importa o se crea el primer cuaderno
  if (all.length && !HAD_DOCS) { HAD_DOCS = true; store.setPref("hadDocs", true); }
  if (HAD_DOCS == null) HAD_DOCS = await store.getPref("hadDocs", false);
  const want = $("#wantAgenda"); if (want) want.hidden = all.length > 0 || !!HAD_DOCS;
  const ids = new Set(shelves.map(s => s.id));
  for (const sh of shelves) {
    const mine = docs.filter(d => d.shelf === sh.id);
    if (q && !mine.length) continue;
    wrap.append(el("section", { class: "shelf-sec", "aria-label": sh.name },
      el("div", { class: "shelf-head" },
        el("h2", { text: sh.name }),
        el("small", { text: mine.length === 1 ? "1 cuaderno" : `${mine.length} cuadernos` }),
        el("button", { class: "icon-btn", "aria-label": "Opciones de la estantería " + sh.name, onclick: () => shelfMenu(sh, mine.length) }, icon("i-dots"))),
      mine.length
        ? el("div", { class: "shelf" }, ...mine.map(nbCard))
        : el("p", { class: "shelf-empty", text: "Vacía. Toca ⋯ en un cuaderno y elige \"Mover a estantería\"." }),
      el("div", { class: "plank", "aria-hidden": "true" })));
  }
  const rest = docs.filter(d => !ids.has(d.shelf));
  $("#shelfRestTitle").hidden = !shelves.length || !rest.length;
  shelf.classList.toggle("with-plank", shelves.length > 0 && rest.length > 0);
  for (const d of rest) shelf.append(nbCard(d));
  // la tarjeta para crear va primera, en la primera grilla que se ve (o sola, si no hay cuadernos)
  if (!q && !tagFilter) { const first = wrap.querySelector(".shelf") || shelf; first.prepend(createCard()); }
  const est = await store.storageEstimate();
  if (sync.connected()) {
    $("#storageInfo").textContent = `${cap(libWord())} se guarda${libPlural() ? "n" : ""} en este dispositivo y en tu Google Drive${sync.status.email ? ` (${sync.status.email})` : ""}, en la carpeta "Cuaderno Todo en Uno".`;
    return;
  }
  $("#storageInfo").textContent = est
    ? `${cap(libWord())} se guarda${libPlural() ? "n" : ""} solo en este dispositivo (${(est.usage / 1048576).toFixed(0)} MB usados). ` + "Inicia sesión en Google Drive para sincronizar o haz una copia de seguridad con frecuencia."
    : `${cap(libWord())} se guarda${libPlural() ? "n" : ""} solo en este dispositivo. ` + "Inicia sesión en Google Drive para sincronizar o haz una copia de seguridad con frecuencia.";
}
function fmtDate(t) {
  if (!t) return "";
  const d = new Date(t), now = new Date();
  if (d.toDateString() === now.toDateString()) return "hoy " + d.toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" });
  return d.toLocaleDateString("es", { day: "numeric", month: "short" });
}

function docMenu(d) {
  openSheet(d.name, [
    menuItem("i-book", "Abrir", () => openDoc(d.id)),
    menuItem("i-up", "Mover a estantería", () => moveToShelf(d), { sub: "Agrupa tus agendas, libros y cuadernos" }),
    menuItem("i-tag", "Etiquetas", () => tagsSheet(d), { sub: "Marca tus cuadernos con colores" }),
    d.lock ? menuItem("i-lock", "Quitar candado", () => removeLock(d), { sub: "Te pide el PIN" })
      : menuItem("i-lock", "Poner candado", () => setLock(d), { sub: "Pide un PIN para abrirlo en esta app" }),
    menuItem("i-palette", "Portada y hojas", async () => {
      // desde la biblioteca se edita sin abrir el cuaderno (si tiene candado, primero se abre para pedir la clave)
      if (d.lock && !unlocked.has(d.id)) { await openDoc(d.id); if (R.viewer) coverAndPagesSheet(); }
      else coverAndPagesSheet(d.id);
    }, { sub: "Cambiar la portada, sumar hojas y cómo se abre" }),
    menuItem("i-v-girar", "Pantalla", () => orientSheet(d), { sub: ORIENTS.find(x => x[0] === (d.orient || ""))[1] }),
    menuItem("i-palette", "Color de la interfaz", () => docColorSheet(d), { sub: !d.accent ? "Igual que la app" : d.accent === "auto" ? "Automático" : "Color propio" }),
    menuItem("i-v-fijar", "Abrir siempre en…", () => openViewSheet(d), { sub: d.openView ? OPEN_VIEWS.find(x => x[0] === d.openView)[1] : "La última vista que usaste en este cuaderno" }),
    menuItem("i-type", "Letra al tipear", async () => { await openDoc(d.id); if (R.viewer) typeFontSheet(); }, { sub: typeFont(d.typeFont)?.name || "La del PDF" }),
    menuItem("i-note", "Cambiar nombre", async () => {
      const n = await ask("Cambiar nombre", { label: LITE ? "Nombre" : "Nombre del cuaderno", value: d.name });
      if (n && n.trim()) { d.name = n.trim(); await store.putDoc(d); renderLibrary(); }
    }),
    menuItem("i-file", "Duplicar", async () => {
      if (d.lock && !await checkPin(d)) return;
      busy(true, "Duplicando…");
      const blob = await store.getFile(d.id);
      const copy = { ...d, id: store.newId(), name: d.name + " (copia)", created: Date.now(), updated: Date.now(), opened: Date.now() };
      await store.putFile(copy.id, blob); await store.putDoc(copy);
      busy(false); renderLibrary();
    }),
    menuItem("i-down", "Descargar PDF", async () => {
      if (d.lock && !await checkPin(d)) return;
      const blob = await store.getFile(d.id);
      downloadBlob(blob, safeName(d.name));
    }),
    menuItem("i-trash", "Eliminar", async () => {
      const where = sync.connected() && d.sync
        ? `Se borrará "${d.name}" de este dispositivo y de tus otros dispositivos. En tu Google Drive queda 30 días en la papelera, por si te arrepientes.`
        : `Se borrará "${d.name}" de este dispositivo, con todo lo que escribiste. No se puede deshacer.`;
      if (await confirmBox(`¿Eliminar ${thisOf(d)}?`, where, "Eliminar", true)) {
        for (const a of d.audios || []) await store.deleteFile("audio:" + a.id).catch(() => {});
        for (const v of d.videos || []) await store.deleteFile("video:" + v.id).catch(() => {});
        await store.deleteDoc(d.id); await sync.forget(d); renderLibrary(); toast(cap(wordOf(d)) + (wordOf(d) === "agenda" ? " eliminada" : " eliminado"));
      }
    }, { danger: true }),
  ]);
}

function safeName(name) { return (name.replace(/[\\/:*?"<>|\s]+/g, " ").trim() || "cuaderno") + ".pdf"; }
// en la app de Android un enlace de descarga no hace nada: el archivo se guarda en el celu
// (videos e imágenes en la galería, lo demás en Descargas, en una carpeta Cuaderno)
const nativeSave = () => (globalThis.Capacitor?.isNativePlatform?.() && globalThis.Capacitor.Plugins?.Guardar && globalThis.Capacitor.Plugins?.Filesystem) || null;
const b64 = blob => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(",")[1] || ""); fr.onerror = rej; fr.readAsDataURL(blob); });
async function saveOnPhone(blob, name) {
  const { Filesystem, Guardar } = globalThis.Capacitor.Plugins;
  const path = "guardar/" + Date.now() + "-" + name.replace(/[\\/:*?"<>|]/g, "_");
  const big = blob.size > 4e6;
  if (big) busy(true, "Guardando…");
  try {
    await Filesystem.mkdir({ path: "guardar", directory: "CACHE", recursive: true }).catch(() => {});
    const CH = 3 * 1024 * 1024;
    for (let off = 0; off < Math.max(1, blob.size); off += CH) {
      const data = await b64(blob.slice(off, off + CH));
      if (off === 0) await Filesystem.writeFile({ path, data, directory: "CACHE" });
      else await Filesystem.appendFile({ path, data, directory: "CACHE" });
    }
    const mime = blob.type || (/\.mp4$/i.test(name) ? "video/mp4" : /\.pdf$/i.test(name) ? "application/pdf" : "application/octet-stream");
    const r = await Guardar.guardar({ path, name, mime });
    if (big) busy(false);
    toast(r.lugar === "galeria" ? `Guardado en la galería (${/video/.test(mime) ? "Películas" : "Imágenes"} › Cuaderno)` : "Guardado en Descargas › Cuaderno", 3500);
    return true;
  } catch (e) {
    if (big) busy(false);
    Filesystem.deleteFile({ path, directory: "CACHE" }).catch(() => {});
    console.warn("guardar en el celu", e);
    const f = blob instanceof File ? blob : new File([blob], name, { type: blob.type });
    if (navigator.canShare?.({ files: [f] })) navigator.share({ files: [f], title: name }).catch(() => {});
    else toast("No se pudo guardar: " + (e.message || e), 4000);
    return false;
  }
}
async function shareOnPhone(blob, name) {
  const { Filesystem, Share } = globalThis.Capacitor.Plugins;
  const saved = await Filesystem.writeFile({ path: name, data: await b64(blob), directory: "CACHE" });
  try { await Share.share({ title: name, files: [saved.uri], dialogTitle: "Guardar o enviar tu archivo" }); }
  catch (e) { if (!/cancel/i.test(String(e && e.message))) throw e; }
}
function downloadBlob(blob, name) {
  if (nativeSave()) { saveOnPhone(blob, name); return; }
  if (globalThis.Capacitor?.isNativePlatform?.() && globalThis.Capacitor.Plugins?.Share) { shareOnPhone(blob, name).catch(e => toast("No se pudo guardar: " + e.message, 4000)); return; }
  const a = el("a", { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

async function importFiles(files) {
  let last = null;
  // las imágenes que se eligen juntas forman un solo PDF, una por hoja, en el orden elegido
  const imgs = files.filter(f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|heic|svg)$/i.test(f.name));
  if (imgs.length) {
    files = files.filter(f => !imgs.includes(f));
    try {
      const items = [];
      for (const [i, f] of imgs.entries()) { busy(true, `Preparando la imagen ${i + 1} de ${imgs.length}…`); const it = await pageImage(f); if (it) items.push(it); }
      if (items.length) {
        const { bytes } = await pageOp("imagesToPages", items, null);
        const nm = imgs.length === 1 ? imgs[0].name.replace(/\.[^.]+$/, "").replace(/_/g, " ") : "Fotos " + new Date().toLocaleDateString("es-AR");
        last = (await createDoc(nm, bytes)).id;
      } else toast("No pude abrir esas imágenes");
    } catch (e) { console.error(e); toast("No pude armar el PDF con las imágenes: " + e.message, 4000); }
  }
  for (const f of files) {
    const texto = /\.(docx|txt|text|md)$/i.test(f.name) || /wordprocessingml|^text\/plain/.test(f.type);
    if (/\.(doc|odt|rtf)$/i.test(f.name)) { toast(`"${f.name}": guárdalo como .docx o PDF para abrirlo`, 4500); continue; }
    if (!texto && !/pdf$/i.test(f.type) && !/\.pdf$/i.test(f.name)) { toast(`"${f.name}" no es un PDF`); continue; }
    busy(true, `Importando ${f.name}…`);
    try {
      const bytes = texto ? await (await import("./textopdf.js")).fileToPdf(f) : new Uint8Array(await f.arrayBuffer());
      const meta = await createDoc(f.name.replace(/\.(pdf|docx|txt|text|md)$/i, "").replace(/_/g, " "), bytes);
      last = meta.id;
    } catch (e) {
      console.error(e);
      toast(`No pude abrir "${f.name}". ¿Está dañado o tiene contraseña?`, 4000);
    }
  }
  busy(false);
  await renderLibrary();
  if (last && files.length <= 1) { R.askOpenView = last; openDoc(last); }
}

/* un PDF que llega de afuera: si ya está en la biblioteca (mismo nombre y mismo archivo) se abre ese,
   así abrirlo varias veces desde el celu no llena la biblioteca de copias */
async function openExternal(files) {
  if (R.viewer) await closeReader();
  const docs = await store.listDocs(), news = [];
  for (const f of files) {
    const name = f.name.replace(/\.pdf$/i, "").replace(/_/g, " ");
    const same = docs.find(d => d.name === name && d.srcSize === f.size);
    if (same && files.length === 1) { openDoc(same.id); return; }
    if (!same) news.push(f);
  }
  if (news.length) importFiles(news);
}
let nativeOpening = false;
async function checkNativeOpen() {
  if (nativeOpening) return;
  nativeOpening = true;
  try {
    const { Filesystem } = window.Capacitor.Plugins;
    let info;
    try { info = JSON.parse((await Filesystem.readFile({ path: "abrir/pendiente.json", directory: "CACHE", encoding: "utf8" })).data); }
    catch { return; }
    await Filesystem.deleteFile({ path: "abrir/pendiente.json", directory: "CACHE" }).catch(() => {});
    let buf;
    try {
      const { uri } = await Filesystem.getUri({ path: info.path, directory: "CACHE" });
      buf = await (await fetch(window.Capacitor.convertFileSrc(uri))).arrayBuffer();
    } catch {
      const r = await Filesystem.readFile({ path: info.path, directory: "CACHE" });
      buf = Uint8Array.from(atob(r.data), c => c.charCodeAt(0)).buffer;
    }
    Filesystem.deleteFile({ path: info.path, directory: "CACHE" }).catch(() => {});
    await openExternal([new File([buf], info.name || "documento.pdf", { type: "application/pdf" })]);
  } catch (e) { toast("No pude abrir el PDF: " + e.message, 4000); }
  finally { nativeOpening = false; }
  // por si llegó otro mientras se abría este
  setTimeout(() => checkNativeOpen(), 300);
}
async function createDoc(name, bytes) {
  const task = pdfjsLib.getDocument({ ...DOC_OPTS, data: bytes.slice() });
  const pdf = await task.promise;
  const first = await pdf.getPage(1);
  const thumb = await renderThumb(first, 300);
  const meta = { id: store.newId(), name, pages: pdf.numPages, thumb, created: Date.now(), updated: Date.now(), opened: Date.now(), lastPage: 1, bookmarks: [], srcSize: bytes.length };
  meta.secciones = await outlineTitles(pdf);
  await task.destroy();
  await store.putFile(meta.id, bytes);
  await store.putDoc(meta);
  store.askPersistence();
  return meta;
}

/* los íconos de arriba: la primera vez que se tocan dicen para qué son (el resto de las herramientas,
   como comprimir o las marcas de agua, está en ⋯) */
const TOP_HINTS = { scanBtn: "Escanear: saca fotos de papeles y los guarda como PDF", importBtn: "Importar: suma un PDF, imágenes o un documento a tu biblioteca",
  newShelfBtn: "Estantería: una lista para agrupar tus cuadernos", libMenuBtn: "Más opciones: comprimir, marcas de agua, etiquetas, copia de seguridad y más" };
for (const id of Object.keys(TOP_HINTS)) document.getElementById(id)?.addEventListener("click", async () => {
  const seen = await store.getPref("topHints", {});
  if (seen[id]) return;
  await store.setPref("topHints", { ...seen, [id]: 1 });
  toast(TOP_HINTS[id], 3800);
});
/* PDF y documentos por un lado, imágenes por otro: en Android, si el selector acepta imágenes abre solo la galería y no deja elegir un PDF */
function importChoice() {
  if (LITE) { $("#importInput").click(); return; }
  openSheet("Importar", [
    menuItem("i-import", "Documento", () => { closeSheet(); $("#importInput").click(); }, { sub: "PDF, Word o texto", keep: true }),
    menuItem("i-image", "Imágenes", () => { closeSheet(); $("#importImgInput").click(); }, { sub: "Se juntan en un PDF", keep: true }),
  ]);
}
$("#importBtn").onclick = () => importChoice();
$("#importImgInput").onchange = e => { const fs = [...e.target.files]; e.target.value = ""; if (fs.length) importFiles(fs); };
$("#scanBtn").onclick = () => openScan();
/* Firmar un PDF: eliges el PDF, se abre y la barra queda solo con Firma, Texto y Logo */
$("#signPdfBtn").onclick = () => {
  const i = el("input", { type: "file", accept: "application/pdf,.pdf", hidden: true });
  i.onchange = async () => {
    const f = i.files?.[0]; i.remove(); if (!f) return;
    busy(true, "Abriendo el PDF…");
    try {
      const meta = await createDoc(f.name.replace(/\.pdf$/i, ""), new Uint8Array(await f.arrayBuffer()));
      busy(false); R.signNext = true; await renderLibrary(); await openDoc(meta.id);
    } catch (e) { busy(false); R.signNext = false; toast("No se pudo abrir: " + e.message, 4000); }
  };
  document.body.append(i); i.click();
};
$("#liquidBtn").onclick = () => { if (!R.pdf || !R.viewer) return;
  openLiquid({ pdf: R.pdf, startPage: R.viewer.currentPageNumber, ui: { el, store, toast },
    onClose: p => { if (R.viewer && p) R.viewer.currentPageNumber = p; } }); };
function openScan(start = null) {
  scanSheet({ el, openSheet, closeSheet, toast, busy, pageOp,
    save: async (bytes, name) => {
      busy(true, "Guardando…");
      try { const meta = await createDoc(name, bytes); busy(false); await renderLibrary(); openDoc(meta.id); }
      catch (e) { busy(false); toast("No se pudo guardar: " + e.message, 4000); }
    },
    download: (bytes, name) => { const n = safeName(name); downloadBlob(new File([bytes], n, { type: "application/pdf" }), n); toast("PDF descargado"); },
  }, start);
}
$("#importInput").onchange = e => { const fs = [...e.target.files]; e.target.value = ""; if (fs.length) importFiles(fs); };
$("#importBtn2").onclick = () => importChoice();
{ let t = 0; $("#libSearch").addEventListener("input", () => { clearTimeout(t); t = setTimeout(renderLibrary, 150); }); }
/* buscar dentro de las hojas de todos los cuadernos: el texto del PDF, lo tipeado y las notas */
let deepQ = "";
const deepCache = new Map(); // id → { updated, pages: [texto de cada hoja] }
async function docPagesText(d) {
  const c = deepCache.get(d.id);
  if (c && c.updated === d.updated) return c.pages;
  const blob = await store.getFile(d.id); if (!blob) return [];
  const task = pdfjsLib.getDocument({ ...DOC_OPTS, data: new Uint8Array(await blob.arrayBuffer()) });
  const pdf = await task.promise, pages = [];
  try {
    for (let i = 1; i <= pdf.numPages; i++) {
      const p = await pdf.getPage(i);
      const tc = await p.getTextContent().catch(() => ({ items: [] }));
      let text = tc.items.map(it => it.str || "").join(" ");
      const anns = await p.getAnnotations().catch(() => []);
      for (const a of anns) {
        if (typeof a.fieldValue === "string" && a.fieldValue) text += " " + a.fieldValue;
        if (a.contentsObj?.str) text += " " + a.contentsObj.str;
      }
      pages.push(text.replace(/\s+/g, " ").trim());
    }
  } finally { task.destroy(); }
  deepCache.set(d.id, { updated: d.updated, pages });
  return pages;
}
$("#deepSearchBtn").onclick = async () => {
  const raw = $("#libSearch").value.trim(), q = fold(raw); if (!q) return;
  deepQ = q;
  const btn = $("#deepSearchBtn"), box = $("#deepResults");
  box.hidden = false; box.replaceChildren(el("p", { class: "muted small-hint", text: "Buscando…" }));
  btn.disabled = true;
  const out = [];
  try {
    const docs = (await store.listDocs()).filter(d => !d.lock || unlocked.has(d.id));
    for (let k = 0; k < docs.length && deepQ === q; k++) {
      const d = docs[k];
      box.firstChild.textContent = `Buscando… (${k + 1} de ${docs.length})`;
      const pages = await docPagesText(d).catch(() => []);
      pages.forEach((t, i) => {
        const at = fold(t).indexOf(q); if (at < 0) return;
        out.push({ d, n: i + 1, snip: (at > 30 ? "…" : "") + t.slice(Math.max(0, at - 30), at + q.length + 50) + "…" });
      });
    }
  } finally { btn.disabled = false; }
  if (deepQ !== q) return;
  box.replaceChildren(...(out.length ? out.slice(0, 60).map(r => el("button", { class: "deep-item", onclick: async () => {
    await openDoc(r.d.id);
    for (let i = 0; i < 60 && !(R.viewer?.pagesCount >= r.n); i++) await sleep(50);
    if (R.viewer) R.viewer.currentPageNumber = r.n;
  } }, el("b", { text: `${r.d.name} · hoja ${r.n}` }), el("span", { text: r.snip }))) :
    [el("p", { class: "muted small-hint", text: `No encontré "${raw}" dentro de las hojas.` })]),
    ...(out.length > 60 ? [el("p", { class: "muted small-hint", text: `Hay ${out.length} resultados; muestro los primeros 60.` })] : []));
};

/* ---------- cuaderno nuevo: nombre, portada y hojas ---------- */
const COVER_COLORS = [
  { name: "Violeta", bg: "#6B4D84", ink: "#FAF6F2" }, { name: "Lila", bg: "#9A72B5", ink: "#FAF6F2" },
  { name: "Rosa", bg: "#F3D9DF", ink: "#6B4D84" }, { name: "Salvia", bg: "#DCE8DA", ink: "#4A3A57" },
  { name: "Celeste", bg: "#D8E7F0", ink: "#4A3A57" }, { name: "Durazno", bg: "#F7E2CC", ink: "#6B4D84" },
];
/** Color del texto que se lee bien sobre un fondo. */
function inkFor(hex) {
  const n = parseInt(hex.slice(1), 16), r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) < 150 ? "#FAF6F2" : "#4A3A57";
}
const COVER_STYLES = ["Liso", "Rayas", "Lunares", "Estrellas", "Marco"];
// tamaños de hoja para un cuaderno nuevo (en puntos de PDF)
const PAPER_SIZES = [["a3", "A3", [841.89, 1190.55]], ["a4", "A4", [595.28, 841.89]], ["a5", "A5", [419.53, 595.28]], ["carta", "Carta", [612, 792]], ["cuadrado", "Cuadrado", [595.28, 595.28]]];
const DECO_KINDS = COVER_STYLES.filter(d => d !== "Liso");
let PAPER_MODE = "lapiz"; store.getPref("paperMode", "lapiz").then(v => { PAPER_MODE = v; });
const ORG_KEYS = ["semanal", "mensual", "habitos", "pendientes", "rutina", "alastair", "eisenhower", "dia", "anual"];
const STUDY_KEYS = ["horario", "cornell", "mapa", "esquema", "comparativa", "cajas", "linea", "feynman", "sketchnote", "busqueda", "ingles", "palabras", "pentagrama"];
const ALBUM_KEYS = ["album1", "album2", "albumv", "album4", "polaroid", "formas"];
const TEMPLATE_KEYS = [...ORG_KEYS, ...STUDY_KEYS, ...ALBUM_KEYS];
const HAND_ONLY = new Set(["ingles", "pentagrama", "anual"]); // solo a lápiz: tipear en ellas no tiene sentido
const PAPER_NAME = { lisa: "liso", rayada: "rayado", punteada: "punteado", cuadriculada: "cuadriculado",
  tipeable: "para tipear", "tipeable-punteada": "punteado para tipear", "tipeable-cuadriculada": "cuadriculado para tipear",
  semanal: "semanal", mensual: "mensual", habitos: "de hábitos", pendientes: "de pendientes", rutina: "de rutina", alastair: "Alastair", ninguna: "con mis PDF",
  eisenhower: "Eisenhower", horario: "de horario de clases", cornell: "Cornell", mapa: "de mapa mental", esquema: "de esquema", comparativa: "de tabla comparativa", cajas: "de cajas",
  linea: "de línea de tiempo", tarjetas: "de tarjetas", feynman: "Feynman", sketchnote: "de sketchnote", busqueda: "de buscador", ingles: "de caligrafía", palabras: "de libro de palabras", pentagrama: "de pentagrama", dia: "de plan del día", anual: "de mi año", album1: "de álbum, una foto", album2: "de álbum, dos fotos", albumv: "de álbum, fotos verticales", album4: "de álbum, cuatro fotos", polaroid: "de polaroids", formas: "de álbum con corazón" };
for (const k of [...TEMPLATE_KEYS, "tarjetas"]) PAPER_NAME[k + "-lapiz"] = PAPER_NAME[k];
const PAPERS = ["lisa", "rayada", "punteada", "cuadriculada", "tipeable", "tipeable-punteada", "tipeable-cuadriculada",
  ...TEMPLATE_KEYS.flatMap(k => HAND_ONLY.has(k) ? [k + "-lapiz"] : [k, k + "-lapiz"])];
const PAPER_LABEL = { lisa: "Lisa", rayada: "Rayada", punteada: "Punteada", cuadriculada: "Cuadrícula",
  tipeable: "Rayas para tipear", "tipeable-punteada": "Puntos para tipear", "tipeable-cuadriculada": "Cuadros para tipear",
  semanal: "Semanal", mensual: "Mensual", habitos: "Hábitos", pendientes: "Pendientes", rutina: "Rutina", alastair: "Método Alastair", ninguna: "Ninguna",
  eisenhower: "Eisenhower", horario: "Horario de clases", cornell: "Cornell", mapa: "Mapa mental", esquema: "Esquema", comparativa: "Comparativa", cajas: "Cajas",
  linea: "Línea de tiempo", tarjetas: "Tarjetas", feynman: "Feynman", sketchnote: "Sketchnote", busqueda: "Buscador", ingles: "Caligrafía", palabras: "Libro de palabras", pentagrama: "Pentagrama", dia: "Plan del día", anual: "Mi año", album1: "Una foto", album2: "Dos fotos", albumv: "Fotos verticales", album4: "Cuatro fotos", polaroid: "Polaroids", formas: "Corazón y círculos" };
for (const k of [...TEMPLATE_KEYS, "tarjetas"]) PAPER_LABEL[k + "-lapiz"] = PAPER_LABEL[k] + " · lápiz";
// Diseños propios de Lin: imágenes en la carpeta portadas/ listadas en portadas/portadas.json
let linCovers = null;
async function loadLinCovers() {
  if (linCovers) return linCovers;
  try {
    const r = await fetch("portadas/portadas.json", { cache: "no-cache" });
    const list = r.ok ? await r.json() : [];
    linCovers = list.filter(x => x && x.archivo).map(x => ({ name: x.nombre || "Diseño", url: "portadas/" + x.archivo }));
  } catch { linCovers = []; }
  return linCovers;
}

/* ---------- editor de portada (cuaderno nuevo y "Portada y hojas" de uno que ya existe) ----------
   Fondo de color, un diseño de Lin o una imagen propia (que se edita con el editor de fotos).
   Los adornos van encima de cualquiera de las tres, con su propio color. La rueda y los colores
   cambian solo lo elegido en "Color de": el fondo o los adornos. */
async function coverPicker({ initial = null, initialOwn = null, title, reopen, aspect = null }) {
  // proporción de la tapa (ancho / alto): vertical por defecto; en un cuaderno apaisado, más ancha que alta
  const asp = () => (typeof aspect === "function" ? aspect() : aspect) || 1240 / 1754;
  const dims = (long = 476) => { const a = asp(); return a < 1 ? [Math.round(long * a), long] : [long, Math.round(long / a)]; };
  const designs = await loadLinCovers();
  const st = { kind: "color", color: COVER_COLORS[0], title: true, ...(initial || {}) };
  if (st.title === undefined) st.title = true;
  st.decos = decoList(st);
  st.stickers = (st.stickers || []).map(s => ({ ...s }));
  delete st.deco; delete st.decoColor;
  if (st.kind === "lin" && !designs[st.i]) Object.assign(st, { kind: "color" });
  let target = "bg";   // qué cambia de color: "bg" (fondo) o el nombre de un adorno puesto
  let own = initialOwn; // { file: imagen ya editada, orig: imagen original }
  const ownInput = el("input", { type: "file", accept: "image/png,image/jpeg,image/webp,image/svg+xml,.svg,application/pdf,.pdf", hidden: true });
  const preview = el("div", { class: "cover-preview", role: "button", tabindex: "0", "aria-label": "Vista previa de la portada" });
  const editBtn = el("button", { class: "btn ghost small", hidden: true, onclick: () => editCoverImage() }, icon("i-image"), "Editar imagen");
  // sacar la imagen o el diseño: vuelve al color liso (con Deshacer la recuperas)
  const dropImgBtn = el("button", { class: "btn ghost small danger", hidden: true, onclick: () => {
    if (st.kind !== "own" && st.kind !== "lin") return;
    Object.assign(st, { kind: "color" }); delete st.design; delete st.i; delete st.baked; delete st.photo; own = null;
    toast("Imagen quitada · con Deshacer la recuperas", 2600); paint();
  } }, icon("i-close"), "Quitar imagen");
  const swatch = (k, attrs, ...kids) => el("button", { class: "cv", "data-k": k, ...attrs }, ...kids);
  const targets = el("div", { class: "chips" });
  const titleChk = el("input", { type: "checkbox" });
  const titleRow = el("label", { class: "check-row", hidden: true }, titleChk, el("span", { text: "Poner el nombre del cuaderno sobre la imagen" }));
  titleChk.onchange = () => { st.title = titleChk.checked; paint(); };
  const decoOf = k => st.decos.find(d => d.k === k);
  let customWheel = null;
  const customPanel = el("div", { class: "cw-inline", hidden: true });
  const applyColor = (hex, name) => {
    if (target === "box") { st.box = hex; paint(); return; }
    if (target === "star") { st.starColor = hex; paint(); return; }
    if (target === "title") { st.titleColor = hex; paint(); return; }
    if (target === "margin") { st.marginColor = hex; paint(); return; }
    // con imagen o diseño, "Fondo" es el recuadro del nombre: cambia su color sin sacar la imagen
    if (target === "bg") Object.assign(st, (st.kind === "own" || st.kind === "lin") ? { color: { name, bg: hex, ink: inkFor(hex) } } : { kind: "color", color: { name, bg: hex, ink: inkFor(hex) } });
    else { const d = decoOf(target); if (d) d.color = hex; }
    paint();
  };
  const colors = el("div", { class: "covers" },
    ...COVER_COLORS.map(c => swatch("c:" + c.bg.toLowerCase(), { "aria-label": "Color " + c.name, style: `background:${c.bg}`,
      onclick: () => { customPanel.hidden = true; applyColor(c.bg, c.name); } })),
    swatch("c:#ffffff", { "aria-label": "Color blanco", style: "background:#FFFFFF", onclick: () => { customPanel.hidden = true; applyColor("#FFFFFF", "Blanco"); } }),
    swatch("c:wheel", { class: "cv sw-wheel", "aria-label": "Otro color: rueda y código", onclick: () => {
      customPanel.hidden = !customPanel.hidden;
      const cur = target === "margin" ? (st.marginColor || "#FFFFFF") : target === "bg" ? st.color.bg : target === "star" ? (st.starColor || st.color.ink) : target === "title" ? (st.titleColor || st.color.ink) : target === "box" ? (st.box || "#FAF6F2") : (decoOf(target)?.color || "#FAF6F2");
      if (!customWheel) {
        customWheel = colorWheel(el, { value: cur, presets: COVER_COLORS.map(c => [c.name, c.bg]),
          onChange: hex => { colors.querySelector('[data-k="c:wheel"]')?.style.setProperty("--picked", hex); applyColor(hex, "Tu color"); } });
        customPanel.append(customWheel.node);
      } else if (!customPanel.hidden) customWheel.set?.(cur);
    } }),
    swatch("c:drop", { class: "cv sw-drop", "aria-label": "Cuentagotas: tomar un color de la portada", onclick: () => startDrop(hex => applyColor(hex, "Tu color")) }, icon("i-drop")));
  // cuentagotas: el próximo toque en la vista previa toma el color de ese punto
  let dropping = null;
  const startDrop = fn => { dropping = fn; preview.classList.add("dropping"); toast("Toca la portada donde está el color que quieres", 2600); };
  const dropAt = (e, host) => {
    const cv = host.querySelector("canvas"); if (!cv) return null;
    const r = cv.getBoundingClientRect(), x = Math.round((e.clientX - r.left) / r.width * cv.width), y = Math.round((e.clientY - r.top) / r.height * cv.height);
    try { const [R_, G, B] = cv.getContext("2d").getImageData(Math.max(0, Math.min(cv.width - 1, x)), Math.max(0, Math.min(cv.height - 1, y)), 1, 1).data; return "#" + [R_, G, B].map(v => v.toString(16).padStart(2, "0")).join("").toUpperCase(); }
    catch { return null; }
  };
  // adornos: se pueden poner varios; tocar uno lo suma (y lo elige para el color), la ✕ lo quita
  const decos = el("div", { class: "chips deco-chips" }, ...DECO_KINDS.map(d => el("button", { class: "chip", "data-k": "d:" + d,
    onclick: e => {
      if (e.target.closest(".chip-x")) { st.decos = st.decos.filter(x => x.k !== d); if (target === d) target = "bg"; paint(); return; }
      if (!decoOf(d)) st.decos.push({ k: d, color: null });
      target = d; paint();
    } }, el("span", { text: d }), el("span", { class: "chip-x", role: "button", "aria-label": "Quitar " + d, text: "✕" }))));
  const others = el("div", { class: "covers" },
    ...designs.map((d, i) => swatch("l:" + i, { class: "cv cv-design", "aria-label": "Diseño " + d.name, style: `background-image:url("${d.url}")`,
      onclick: () => { Object.assign(st, { kind: "lin", design: d, i }); paint(); } })),
    swatch("own", { class: "cv cv-img", "aria-label": "Subir una imagen o un PDF mío", onclick: () => ownInput.click() }, icon("i-image")),
    swatch("none", { class: "cv cv-none", "aria-label": "Sin portada", onclick: () => { st.kind = "none"; paint(); } }, icon("i-close")));
  const starOff = () => st.back ? !st.starOn : !!st.noStar;
  const setStar = on => { if (st.back) { if (on) st.starOn = true; else delete st.starOn; } else if (on) delete st.noStar; else st.noStar = true; };
  // transparencia de lo elegido en "Color de" (recuadro del nombre o un adorno)
  const fadeInput = el("input", { type: "range", min: "0", max: "1", step: "0.05", value: "0", "aria-label": "Transparencia" });
  const fadeRow = el("label", { class: "size-row cover-fade", hidden: true }, "Transparencia", fadeInput);
  const fadeTarget = () => {
    const onImg = st.kind === "own" || st.kind === "lin";
    if (target === "box" || (target === "bg" && onImg)) return "box";
    if (target === "star") return starOff() ? null : "star";
    return decoOf(target) ? target : null;
  };
  fadeInput.oninput = () => {
    const v = +fadeInput.value, t = fadeTarget();
    if (t === "box") { if (v) st.boxFade = v; else delete st.boxFade; }
    else if (t === "star") { if (v) st.starFade = v; else delete st.starFade; }
    else if (t) { const d = decoOf(t); if (v) d.fade = v; else delete d.fade; }
    paint();
  };
  // stickers sobre la portada: se tocan para sumarlos, se arrastran en la vista previa
  const stickerOf = k => /^s:\d+$/.test(k) ? st.stickers[+k.slice(2)] : null;
  const stickerPick = el("div", { class: "cover-stickers" });
  // la tira empieza con "subir": un sticker tuyo de la galería, que además queda guardado entre tus stickers
  const upInput = el("input", { type: "file", accept: "image/png,image/webp,image/jpeg,image/gif,image/svg+xml,.svg", multiple: true, hidden: true });
  let stickerList = [];
  const addSticker = src => { st.stickers.push({ src, x: 0.5, y: 0.74, w: 0.28, rot: 0 }); target = "s:" + (st.stickers.length - 1); paint(); };
  const fillTray = tray => tray.replaceChildren(
    el("button", { class: "cs-item cs-up", "aria-label": "Subir un sticker tuyo", onclick: () => upInput.click() }, icon("i-plus")),
    ...stickerList.map(src => el("button", { class: "cs-item", "aria-label": "Poner este sticker", onclick: () => addSticker(src) }, el("img", { src, alt: "" }))));
  const loadTray = () => allStickers(store).then(list => { stickerList = list; fillTray(stickerPick); if (zoom) fillTray(zoom.tray); }).catch(() => {});
  // texto extra: va como un sticker más (se mueve, se agranda, se gira, se deshace), con la letra de la portada
  // el texto se dibuja como imagen con su letra y su color; se puede volver a dibujar al cambiarlos
  const textInk = () => st.titleColor || (st.kind === "color" ? st.color?.ink : "#FFFFFF") || "#2F2A36";
  async function renderText(t, fontName, color) {
    const f = FONTS.find(x => x.name === fontName) || FONTS.find(x => x.name === st.font) || FONTS[0];
    const css = f.css.replace("{s}", 140);
    try { await document.fonts.load(css); } catch {}
    const c = document.createElement("canvas"), g = c.getContext("2d"); g.font = css;
    const lines = t.split(/\n/).map(l => l.trim()), wMax = Math.max(...lines.map(l => g.measureText(l).width));
    c.width = Math.ceil(wMax + 40); c.height = Math.ceil(lines.length * 170 + 30);
    g.font = css; g.fillStyle = color || textInk(); g.textAlign = "center"; g.textBaseline = "middle";
    lines.forEach((l, i) => g.fillText(l, c.width / 2, 15 + 85 + i * 170));
    return { src: c.toDataURL("image/png"), wNat: c.width };
  }
  const tStyle = { font: null, color: null }; // letra y color del próximo texto (o del texto elegido)
  let textWheel = null;
  const textWheelPanel = el("div", { class: "cw-inline", hidden: true });
  // con "Título" elegido, la letra y el color van al título en el momento (antes esperaban a tocar un texto)
  const tPick = f => { if (target === "title") { st.font = f.name; tStyle.font = null; markText(); paint(); return; } tStyle.font = f.name; markText(); restyleText(); };
  const tColor = c => { if (target === "title") { st.titleColor = c || undefined; markText(); paint(); return; } tStyle.color = c; markText(); restyleText(); };
  const tMk = f => el("button", { class: "chip", "data-k": f.name, text: f.name, style: `font:${f.css.replace("{s}", "15")}`, onclick: () => tPick(f) });
  const tFonts = el("div", { class: "chips" }, ...FONTS.map(tMk), upFontChip(tMk, tPick));
  const tColors = el("div", { class: "ct-sw" }, ...[null, "#FFFFFF", "#2F2A36", "#6B4D84", "#E06C5A", "#E3C157"].map(c => el("button", {
    class: "cv", "data-c": c || "", "aria-label": c ? "Color " + c : "Como el título", style: c ? `background:${c}` : "background:linear-gradient(135deg,#fff 50%,#2F2A36 50%)",
    onclick: () => { textWheelPanel.hidden = true; tColor(c); } })),
    el("button", { class: "cv sw-wheel", "data-c": "wheel", "aria-label": "Otro color: rueda y código", onclick: () => {
      textWheelPanel.hidden = !textWheelPanel.hidden;
      if (!textWheel) {
        textWheel = colorWheel(el, { value: tStyle.color || textInk(), presets: COVER_COLORS.map(c => [c.name, c.bg]),
          onChange: hex => tColor(hex) });
        textWheelPanel.append(textWheel.node);
      } else textWheel.set?.(tStyle.color || textInk());
    } }),
    el("button", { class: "cv sw-drop", "data-c": "drop", "aria-label": "Cuentagotas: tomar un color de la portada", onclick: () => startDrop(hex => tColor(hex)) }, icon("i-drop")));
  const markText = () => {
    const onTitle = target === "title", tc = onTitle ? (st.titleColor || "") : (tStyle.color || "");
    for (const b of tFonts.children) b.setAttribute("aria-pressed", String(b.dataset.k === ((onTitle ? null : tStyle.font) || st.font || FONTS[0].name)));
    const known = [...tColors.children].some(b => b.dataset.c === tc);
    for (const b of tColors.children) b.setAttribute("aria-pressed", String(b.dataset.c === "wheel" ? !known : b.dataset.c === tc));
  };
  // con un texto elegido, cambiar la letra o el color lo vuelve a dibujar en el mismo lugar
  let restyling = 0;
  async function restyleText() {
    const s = stickerOf(target); if (!s?.text) return;
    const my = ++restyling, r = await renderText(s.text, tStyle.font, tStyle.color);
    if (my !== restyling || stickerOf(target) !== s) return;
    const k = s.wNat ? r.wNat / s.wNat : 1;
    Object.assign(s, { src: r.src, font: tStyle.font, color: tStyle.color, wNat: r.wNat, w: Math.min(0.95, s.w * k) });
    paint();
  }
  const textCtl = el("div", { class: "cover-sub ct-style" }, "Letra del texto", tFonts, el("div", { class: "cover-sub" }, "Color del texto"), tColors, textWheelPanel);
  const textRow = () => {
    // puede tener varias líneas: Enter baja a la siguiente y cada línea queda centrada
    const inp = el("textarea", { rows: "2", class: "ct-text", placeholder: st.back ? "Ej.: Este cuaderno es de…" : "Ej.: 2027\nMateria · tu nombre", "aria-label": "Texto extra" });
    const add = async () => {
      const t = inp.value.trim(); if (!t) { inp.focus(); return; }
      const r = await renderText(t, tStyle.font, tStyle.color);
      const w = Math.min(0.8, Math.max(0.2, r.wNat / 1240 * 0.9));
      const nText = st.stickers.filter(x => x.text).length; // cada texto nuevo va un poco más abajo, para que no se encimen
      st.stickers.push({ src: r.src, x: 0.5, y: Math.min(0.94, (st.back ? 0.45 : 0.76) + nText * 0.08), w, rot: 0, text: t, font: tStyle.font, color: tStyle.color, wNat: r.wNat });
      target = "s:" + (st.stickers.length - 1); inp.value = ""; paint();
    };
    markText();
    return el("div", { class: "cover-text" }, el("div", { class: "cover-sub" }, "Texto extra"),
      el("div", { class: "row" }, inp, el("button", { class: "btn small", onclick: add }, "Agregar")), textCtl);
  };
  loadTray();
  upInput.onchange = async () => {
    const files = [...upInput.files]; upInput.value = "";
    let mine = await store.getPref("stickers", []), names = await store.getPref("stickerNames", []), first = null;
    while (names.length < mine.length) names.push("");
    for (const f of files) {
      const url = await shrinkToDataUrl(f, 512);
      if (url) { mine.unshift(url); names.unshift(f.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ")); first = first || url; }
    }
    await store.setPref("stickers", mine.slice(0, 60)); await store.setPref("stickerNames", names.slice(0, 60));
    await loadTray();
    if (first) addSticker(first);
  };
  const stSize = el("input", { type: "range", min: "0.06", max: "0.9", step: "0.01", "aria-label": "Tamaño del sticker" });
  const stRot = el("input", { type: "range", min: "-180", max: "180", step: "1", "aria-label": "Girar el sticker" });
  stSize.oninput = () => { const s = stickerOf(target); if (s) { s.w = +stSize.value; fastPaint(); } };
  stRot.oninput = () => { const s = stickerOf(target); if (s) { s.rot = +stRot.value; fastPaint(); } };
  stSize.onchange = stRot.onchange = () => paint();
  for (const z of [stSize, stRot]) z.addEventListener("pointerdown", () => { const pv = preview.querySelector("canvas"); if (pv) prepBase(pv.width, pv.height); });
  const stDel = el("button", { class: "btn ghost small danger", onclick: () => { const s = stickerOf(target); if (!s) return; st.stickers.splice(+target.slice(2), 1); target = "bg"; paint(); } }, "Borrar");
  // espejar y dar vuelta el sticker elegido
  const stFlipH = el("button", { class: "btn ghost small", onclick: () => { const s = stickerOf(target); if (!s) return; s.fh = !s.fh; if (!s.fh) delete s.fh; paint(); } }, "⇋ Espejar");
  const stFlipV = el("button", { class: "btn ghost small", onclick: () => { const s = stickerOf(target); if (!s) return; s.fv = !s.fv; if (!s.fv) delete s.fv; paint(); } }, "⇅ Dar vuelta");
  // fondo blanco del sticker: se quita (y se vuelve a poner) cuando quieras
  const stWhite = el("button", { class: "btn ghost small", onclick: async () => {
    const s = stickerOf(target); if (!s || s.text) return;
    if (s.orig) { s.src = s.orig; delete s.orig; paint(); return; }
    const out = await stripWhite(s.src);
    if (!out) { toast("Este sticker no tiene fondo blanco para quitar"); return; }
    s.orig = s.src; s.src = out; paint();
  } }, "Quitar fondo blanco");
  // recortar un sticker de una foto, subir un SVG y dibujar sobre la tapa
  const cutIn = el("input", { type: "file", accept: "image/*", hidden: true });
  const svgIn = el("input", { type: "file", accept: "image/svg+xml,.svg", hidden: true });
  cutIn.onchange = async () => {
    const f = cutIn.files?.[0]; cutIn.value = ""; if (!f) return;
    await cutoutSticker({ ...DECO_CTX, addImage: async file => { const url = await shrinkToDataUrl(file, 900); if (url) { await loadTray(); addSticker(url); } } }, f);
  };
  svgIn.onchange = async () => {
    const f = svgIn.files?.[0]; svgIn.value = ""; if (!f) return;
    const url = await shrinkToDataUrl(f, 1200);
    if (url) addSticker(url); else toast("No pude abrir ese SVG");
  };
  const drawMode = { on: false, color: "#2F2A36", size: 6 };
  const toolsRow = () => el("div", { class: "row cover-tools" },
    el("button", { class: "btn ghost small", onclick: () => cutIn.click() }, icon("i-scissors"), "Recortar"),
    el("button", { class: "btn ghost small", onclick: () => svgIn.click() }, icon("i-image"), "SVG"),
    el("button", { class: "btn ghost small", onclick: () => { drawMode.on = true; if (zoom) zoom.setDraw(true); else openZoom(); } }, icon("i-pen"), "Dibujar"));
  const stickerCtl = el("div", { class: "cover-sub", hidden: true },
    el("label", { class: "size-row" }, "Tamaño", stSize), el("label", { class: "size-row" }, "Girar", stRot), el("div", { class: "row" }, stFlipH, stFlipV), stWhite, stDel,
    el("p", { class: "muted small-hint", text: "Toca la portada para verla en grande y acomodar los stickers." }));
  // deshacer y rehacer: se guarda cómo estaba la portada antes de cada cambio
  const hist = { undo: [], redo: [], last: null, t: 0, busy: false };
  const snap = () => ({ s: JSON.stringify(st), own, target });
  const undoBtn = el("button", { class: "btn ghost small cp-undo", "aria-label": "Deshacer", disabled: true, onclick: () => step(true) }, icon("i-undo"), el("span", { text: "Deshacer" }));
  const redoBtn = el("button", { class: "btn ghost small cp-undo", "aria-label": "Rehacer", disabled: true, onclick: () => step(false) }, icon("i-redo"), el("span", { text: "Rehacer" }));
  const histRow = el("div", { class: "cp-hist" }, undoBtn, redoBtn);
  const updHist = () => { undoBtn.disabled = !hist.undo.length; redoBtn.disabled = !hist.redo.length; };
  function record() {
    if (hist.busy) return;
    const now = snap();
    if (!hist.last) { hist.last = now; return; }
    if (now.s === hist.last.s && now.own === hist.last.own) return;
    // los cambios seguidos de una misma barra (tamaño, girar, arrastrar) cuentan como uno solo
    const t = Date.now();
    if (!(t - hist.t < 500 && hist.undo.length && hist.lastTarget === target)) { hist.undo.push(hist.last); if (hist.undo.length > 60) hist.undo.shift(); }
    hist.redo = []; hist.t = t; hist.lastTarget = target; hist.last = now; updHist();
  }
  function step(isUndo) {
    const from = isUndo ? hist.undo : hist.redo, to = isUndo ? hist.redo : hist.undo;
    const e = from.pop(); if (!e) return;
    to.push(hist.last);
    for (const k of Object.keys(st)) delete st[k];
    Object.assign(st, JSON.parse(e.s)); own = e.own; target = e.target;
    hist.last = e; hist.t = 0; hist.busy = true; paint(); hist.busy = false; updHist();
  }
  const hint = el("p", { class: "muted small-hint" });
  // tipografía del nombre
  const fMk = f => el("button", { class: "chip", "data-k": f.name, text: f.name, style: `font:${f.css.replace("{s}", "15")}`, onclick: () => { st.font = f.name; paint(); } });
  const fontChips = el("div", { class: "chips" }, ...FONTS.map(fMk), upFontChip(fMk, f => { st.font = f.name; paint(); }));
  // tamaño del nombre
  const tSize = el("input", { type: "range", min: "0.5", max: "1.8", step: "0.05", "aria-label": "Tamaño del título" });
  tSize.oninput = () => { st.titleScale = +tSize.value; paint(); };
  const fontRow = el("div", { class: "cover-sub" }, "Letra del nombre", fontChips, el("label", { class: "size-row" }, "Tamaño", tSize));
  // margen: un marco alrededor de la tapa (de 0 a 12 % del lado corto)
  const mSize = el("input", { type: "range", min: "0", max: "0.12", step: "0.005", "aria-label": "Margen" });
  mSize.oninput = () => { const v = +mSize.value; if (v) st.margin = v; else { delete st.margin; if (target === "margin") target = "bg"; } paint(); };
  const marginRow = el("label", { class: "size-row cover-margin" }, "Margen", mSize);

  let painting = 0;
  /* al arrastrar o girar un sticker no se vuelve a dibujar toda la portada en cada movimiento:
     se guarda la portada sin stickers y encima se dibujan los stickers, una vez por cuadro */
  const loadedImgs = new Map();
  const bases = new Map();
  const baseKey = (W, H) => JSON.stringify({ ...st, stickers: undefined }) + "|" + (own?.file ? own.file.size + own.file.name : "") + "|" + title() + "|" + W + "x" + H;
  async function prepBase(W, H) {
    const key = baseKey(W, H);
    if (bases.get(W + "x" + H)?.key === key) return;
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    await drawCover(c.getContext("2d"), W, H, { ...st, stickers: [] }, own, title()).catch(() => {});
    for (const s of st.stickers) { try { loadedImgs.set(s.src, await stickerImg(s.src)); } catch {} }
    if (baseKey(W, H) === key) bases.set(W + "x" + H, { key, c });
  }
  function drawFast(cv) {
    const W = cv.width, H = cv.height, b = bases.get(W + "x" + H);
    if (!b || b.key !== baseKey(W, H)) return false;
    const g = cv.getContext("2d"); g.clearRect(0, 0, W, H); g.drawImage(b.c, 0, 0);
    for (const s of st.stickers) {
      const img = loadedImgs.get(s.src); if (!img) return false;
      const w = s.w * W, h = w * img.height / img.width;
      g.save(); g.translate(s.x * W, s.y * H); g.rotate((s.rot || 0) * Math.PI / 180); if (s.fh || s.fv) g.scale(s.fh ? -1 : 1, s.fv ? -1 : 1); g.drawImage(img, -w / 2, -h / 2, w, h); g.restore();
    }
    return true;
  }
  let frame = 0;
  const fastPaint = () => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const pv = preview.querySelector("canvas");
      const okP = pv && drawFast(pv);
      const okZ = !zoom || zoom.fast();
      if (!okP || !okZ) paint();
    });
  };
  async function paint() {
    record();
    const key = st.kind === "lin" ? "l:" + st.i : st.kind;
    for (const b of others.children) b.setAttribute("aria-pressed", String(b.dataset.k === key));
    const onImg = st.kind === "own" || st.kind === "lin";
    if (target === "box" && onImg) target = "bg";
    // en la portada la estrella va debajo del nombre; en la contratapa es opcional (empieza sin)
    const hasStar = st.back || !onImg || st.title !== false;
    if (target === "star" && (!hasStar || starOff())) target = "bg";
    if (target === "title" && (!hasStar || st.back)) target = "bg";
    if (target === "margin" && !st.margin) target = "bg";
    if (target !== "bg" && target !== "box" && target !== "star" && target !== "title" && target !== "margin" && !decoOf(target) && !stickerOf(target)) target = "bg";
    titleRow.hidden = !onImg || !!st.back; titleChk.checked = st.title !== false;
    const titleOff = st.title === false, boxOff = !!st.noBox;
    if ((target === "box" || (target === "bg" && onImg)) && boxOff && !st.back) target = onImg ? "bg" : "bg";
    if (target === "title" && titleOff) target = "bg";
    const tlist = [["bg", onImg && !st.back ? (boxOff ? "+ Recuadro del nombre" : "Recuadro del nombre") : "Fondo"], ...(onImg || st.back ? [] : [["box", boxOff ? "+ Recuadro del nombre" : "Recuadro del nombre"]]),
      ...(hasStar ? [...(st.back ? [] : [["title", titleOff ? "+ Título" : "Título"]]), ["star", starOff() ? "+ Estrella" : "Estrella"]] : []), ...(st.margin ? [["margin", "Margen"]] : []), ...st.decos.map(d => [d.k, d.k]),
      ...st.stickers.map((s, i) => ["s:" + i, s.text ? "Texto " + (st.stickers.slice(0, i + 1).filter(x => x.text).length) : "Sticker " + (st.stickers.slice(0, i + 1).filter(x => !x.text).length)])];
    // el título, su recuadro y la estrella vienen puestos, pero se pueden quitar con la ✕ (y volver a poner tocándolos)
    const withX = k => (k === "box" && !boxOff) || (k === "bg" && onImg && !st.back && !boxOff) || (k === "title" && !titleOff) || (k === "star" && !starOff()) || !!stickerOf(k);
    targets.replaceChildren(...tlist.map(([k, t]) => el("button", { class: "chip", "data-k": k, "aria-pressed": String(k === target),
      onclick: e => {
        if ((k === "box" || (k === "bg" && onImg)) && e.target.closest(".chip-x")) { delete st.box; st.noBox = true; target = "bg"; paint(); return; }
        if (k === "title" && e.target.closest(".chip-x")) { st.title = false; target = "bg"; paint(); return; }
        if ((k === "box" || (k === "bg" && onImg)) && boxOff) delete st.noBox;
        if (k === "title" && titleOff) st.title = true;
        if (k === "star" && e.target.closest(".chip-x")) { setStar(false); target = "bg"; paint(); return; }
        if (stickerOf(k) && e.target.closest(".chip-x")) { st.stickers.splice(+k.slice(2), 1); target = "bg"; paint(); return; }
        if (k === "star" && starOff()) setStar(true);
        target = k; paint();
      } }, el("span", { text: t }), ...(withX(k) ? [el("span", { class: "chip-x", role: "button", "aria-label": k === "star" ? "Quitar estrella" : k === "title" ? "Quitar título" : stickerOf(k) ? "Quitar sticker" : "Quitar recuadro", text: "✕" })] : []))));
    for (const b of fontChips.children) b.setAttribute("aria-pressed", String(b.dataset.k === (st.font || FONTS[0].name)));
    { const s = stickerOf(target);
      stickerCtl.hidden = !s; colors.hidden = !!s; if (s) customPanel.hidden = true;
      preview.classList.toggle("cp-big", !!s);
      if (s) { stSize.value = s.w; stRot.value = s.rot || 0; }
      if (s?.text && hist.selText !== s) { hist.selText = s; tStyle.font = s.font || null; tStyle.color = s.color || null; markText(); }
      if (!s?.text) hist.selText = null;
      markText();
      stDel.textContent = s?.text ? "Borrar este texto" : "Borrar este sticker";
      stWhite.hidden = !s || !!s.text; if (s) stWhite.textContent = s.orig ? "Volver a poner el fondo blanco" : "Quitar fondo blanco"; }
    { const t = st.kind === "none" ? null : fadeTarget();
      const shown = t === "box" ? (onImg ? st.title !== false : (!!st.box || st.decos.length > 0)) : !!t;
      fadeRow.hidden = !shown;
      if (shown && document.activeElement !== fadeInput) fadeInput.value = String(t === "box" ? (st.boxFade || 0) : t === "star" ? (st.starFade || 0) : (decoOf(t)?.fade || 0)); }
    fontRow.hidden = st.kind === "none" || (onImg && st.title === false) || !!st.back;
    if (document.activeElement !== tSize) tSize.value = String(st.titleScale || 1);
    if (document.activeElement !== mSize) mSize.value = String(st.margin || 0);
    marginRow.hidden = st.kind === "none";
    const sel = target === "margin" ? (st.marginColor || "#FFFFFF") : target === "bg" ? (st.color?.bg || "") : target === "star" ? (st.starColor || "") : target === "title" ? (st.titleColor || "") : target === "box" ? (st.box || "") : (decoOf(target)?.color || "");
    for (const b of colors.children) b.setAttribute("aria-pressed", String(b.dataset.k === "c:" + sel.toLowerCase() || (b.dataset.k === "c:wheel" && !!sel && !colors.querySelector(`[data-k="c:${sel.toLowerCase()}"]`))));
    for (const b of decos.children) { const on = !!decoOf(b.dataset.k.slice(2)); b.setAttribute("aria-pressed", String(on)); b.classList.toggle("is-target", on && "d:" + target === b.dataset.k); }
    const none = st.kind === "none";
    decos.classList.toggle("dim", none); targets.classList.toggle("dim", none);
    editBtn.hidden = dropImgBtn.hidden = !(st.kind === "own" || st.kind === "lin");
    hint.textContent = none ? "Tu cuaderno empieza directo en la primera hoja."
      : st.kind === "own" && own?.baked ? "Esta portada ya trae el nombre y los adornos. Para cambiarlos, sube la imagen original."
      : st.kind === "color" ? "Puedes poner varios adornos; con la ✕ quitas uno. En \"Color de\" eliges qué pintas: el fondo, el título, su recuadro, la estrella o un adorno."
      : "Toca dos veces la vista previa (o Editar imagen) para recortarla, darle forma o ponerle filtros. Puedes poner varios adornos encima; con la ✕ quitas uno.";
    const my = ++painting;
    if (zoom) { if (none) closeZoom(); else zoom.redraw(); }
    const [pw, ph] = dims(), c = document.createElement("canvas"); c.width = pw; c.height = ph;
    preview.style.aspectRatio = String(asp());
    if (none) { preview.replaceChildren(el("span", { class: "cp-none", text: "Sin portada" })); return; }
    await drawCover(c.getContext("2d"), pw, ph, st, own, title()).catch(e => console.warn(e));
    if (my === painting) preview.replaceChildren(c);
  }
  let editing = false;
  async function editCoverImage(file) {
    if (editing) return;
    editing = true;
    try { await editCoverImageNow(file); } finally { editing = false; }
  }
  async function editCoverImageNow(file) {
    // se edita la foto original con los ajustes que ya tenía (si los hay), así un filtro no se suma a otro
    const fromOrig = !file && !!(own?.state && own?.orig);
    let src = file || (fromOrig ? own.orig : own?.file);
    const baked = !file && !!own?.baked;
    if (!src && st.kind === "lin") src = await (await fetch(st.design.url)).blob();
    if (!src) return;
    if (/pdf/i.test(src.type || "") || /\.pdf$/i.test(src.name || "")) { // un PDF: se usa su primera página como imagen
      const cv = document.createElement("canvas"); cv.width = 1240; cv.height = Math.round(1240 / asp());
      await drawOwn(cv.getContext("2d"), cv.width, cv.height, { file: src, isPdf: true });
      src = new File([await new Promise(r => cv.toBlob(r, "image/png"))], "portada.png", { type: "image/png" });
    }
    // encima de la foto se ve la portada como va quedando (nombre y adornos), pero los cambios son solo de la foto
    const overlay = document.createElement("canvas"); overlay.width = 620; overlay.height = Math.round(620 / asp());
    await drawCoverTop(overlay.getContext("2d"), overlay.width, overlay.height, { ...st, kind: "own" }, title()).catch(() => {});
    const out = await editPhoto(src, PHOTO_UI, { aspect: asp(), outW: 1240, title: "Imagen de portada", zoomOut: true,
      initial: fromOrig ? own.state : null, overlay });
    reopen();
    if (!out) { paint(); return; }
    own = { file: out, orig: src, state: out.peState || null, ...(baked ? { baked: true } : {}) };
    st.kind = "own";
    if (target === "bg" && st.decos.length) target = st.decos[st.decos.length - 1].k;
    paint();
  }
  ownInput.onchange = async () => { const f0 = ownInput.files?.[0]; ownInput.value = ""; const f = await rasterIfSvg(f0, 2000); if (f) editCoverImage(f); else if (f0) toast("No pude abrir esa imagen"); };
  // doble toque o doble clic sobre la vista previa: editar la imagen
  let lastTap = 0;
  // arrastrar el sticker elegido sobre la vista previa
  let stDrag = null;
  // guías inteligentes: el sticker se alinea solo con el centro de la portada y con los otros stickers
  const coverSnap = (s, host) => {
    const r = host.getBoundingClientRect(), tx = 7 / (r.width || 1), ty = 7 / (r.height || 1);
    const xs = [0.5], ys = [0.5];
    for (const o of st.stickers) if (o !== s) { xs.push(o.x); ys.push(o.y); }
    const near = (v, c, t) => c.reduce((b, k) => Math.abs(k - v) < t && (b == null || Math.abs(k - v) < Math.abs(b - v)) ? k : b, null);
    const gx = near(s.x, xs, tx), gy = near(s.y, ys, ty);
    if (gx != null) s.x = gx; if (gy != null) s.y = gy;
    if (getComputedStyle(host).position === "static") host.style.position = "relative";
    host.querySelectorAll(":scope > .smart-guide").forEach(n => n.remove());
    if (gx != null) host.append(el("div", { class: "smart-guide", "data-ax": "x", style: `left:${gx * 100}%` }));
    if (gy != null) host.append(el("div", { class: "smart-guide", "data-ax": "y", style: `top:${gy * 100}%` }));
  };
  const clearSnap = host => host?.querySelectorAll(":scope > .smart-guide").forEach(n => n.remove());
  const stMove = e => {
    const s = stickerOf(target); if (!s) return;
    const r = preview.getBoundingClientRect();
    s.x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); s.y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    coverSnap(s, preview);
    fastPaint();
  };
  let down = null, tapTimer = 0;
  preview.addEventListener("pointerdown", e => {
    if (!dropping) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const hex = dropAt(e, preview), fn = dropping; dropping = null; preview.classList.remove("dropping");
    if (hex) { fn(hex); toast("Color tomado: " + hex, 1800); } else toast("No pude tomar ese color");
    // el mismo toque no abre la portada en grande
    const eat = ev => { ev.preventDefault(); ev.stopImmediatePropagation(); };
    for (const t of ["pointerup", "click"]) preview.addEventListener(t, eat, { capture: true, once: true });
    setTimeout(() => { for (const t of ["pointerup", "click"]) preview.removeEventListener(t, eat, true); }, 700);
  }, true);
  preview.addEventListener("pointerdown", e => {
    down = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
    { const pv = preview.querySelector("canvas"); if (pv && stickerOf(target)) prepBase(pv.width, pv.height); }
    if (stickerOf(target)) { try { preview.setPointerCapture(e.pointerId); } catch {} e.preventDefault(); }
  });
  preview.addEventListener("pointermove", e => {
    if (!down || down.id !== e.pointerId) return;
    if (!down.moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6 && stickerOf(target)) { down.moved = true; stDrag = e.pointerId; }
    if (stDrag === e.pointerId) stMove(e);
  });
  preview.addEventListener("pointercancel", () => { stDrag = null; down = null; clearSnap(preview); });
  preview.addEventListener("pointerup", e => {
    clearSnap(preview);
    const moved = down?.moved; down = null;
    if (stDrag !== null || moved) { stDrag = null; lastTap = 0; paint(); return; }
    const now = Date.now(), img = st.kind === "own" || st.kind === "lin";
    clearTimeout(tapTimer);
    // dos toques: editar la imagen; uno: la portada en grande
    if (img && now - lastTap < 350) { lastTap = 0; editCoverImage(); return; }
    lastTap = now;
    if (img) tapTimer = setTimeout(openZoom, 330); else openZoom();
  });
  /* portada en grande: se elige un sticker tocándolo, se mueve con un dedo y con dos se agranda,
     se achica y se gira; abajo, la tira de stickers (con "subir") y los mismos controles */
  let zoom = null;
  function openZoom() {
    if (zoom || st.kind === "none") return;
    const cv = document.createElement("canvas"), sel = document.createElement("canvas");
    const stage = el("div", { class: "cz-stage" }, cv, sel);
    const tray = el("div", { class: "cover-stickers cz-tray" });
    const zSize = el("input", { type: "range", min: "0.06", max: "0.9", step: "0.01", "aria-label": "Tamaño del sticker" });
    const zRot = el("input", { type: "range", min: "-180", max: "180", step: "1", "aria-label": "Girar el sticker" });
    zSize.oninput = () => { const s = stickerOf(target); if (s) { s.w = +zSize.value; fastPaint(); } };
    zRot.oninput = () => { const s = stickerOf(target); if (s) { s.rot = +zRot.value; fastPaint(); } };
    zSize.onchange = zRot.onchange = () => paint();
    for (const z of [zSize, zRot]) z.addEventListener("pointerdown", () => { prepBase(cv.width, cv.height); const pv = preview.querySelector("canvas"); if (pv) prepBase(pv.width, pv.height); });
    const zWhite = el("button", { class: "btn ghost small", onclick: () => stWhite.click() }, "Quitar fondo blanco");
    const zDel = el("button", { class: "btn ghost small danger", onclick: () => stDel.click() }, "Borrar");
    const ctl = el("div", { class: "cz-ctl", hidden: true }, el("label", { class: "size-row" }, "Tamaño", zSize), el("label", { class: "size-row" }, "Girar", zRot),
      el("div", { class: "row" }, el("button", { class: "btn ghost small", onclick: () => stFlipH.click() }, "⇋ Espejar"), el("button", { class: "btn ghost small", onclick: () => stFlipV.click() }, "⇅ Dar vuelta"), zWhite, zDel));
    // dibujar sobre la tapa: cada trazo queda como un sticker más (se mueve, se agranda, se borra, se deshace)
    const ink = document.createElement("canvas"); ink.className = "cz-ink";
    const drawColors = [...COVER_COLORS.map(c => c.bg), "#FFFFFF", "#2F2A36"];
    const dSize = el("input", { type: "range", min: "1", max: "40", step: "1", value: String(drawMode.size), "aria-label": "Grosor del trazo" });
    dSize.oninput = () => { drawMode.size = +dSize.value; };
    let dWheel = null;
    const dWheelPanel = el("div", { class: "cw-inline", hidden: true });
    const dSw = el("div", { class: "ct-sw" }, ...drawColors.map(c => el("button", { class: "cv", "data-c": c, "aria-label": "Color " + c, style: `background:${c}`,
      onclick: () => { dWheelPanel.hidden = true; drawMode.color = c; markDraw(); } })),
      el("button", { class: "cv sw-wheel", "data-c": "wheel", "aria-label": "Otro color: rueda y código", onclick: () => {
        dWheelPanel.hidden = !dWheelPanel.hidden;
        if (!dWheel) { dWheel = colorWheel(el, { value: drawMode.color, presets: COVER_COLORS.map(c => [c.name, c.bg]), onChange: hex => { drawMode.color = hex; markDraw(); } }); dWheelPanel.append(dWheel.node); }
        else dWheel.set?.(drawMode.color);
      } }),
      el("button", { class: "cv sw-drop", "data-c": "drop", "aria-label": "Cuentagotas: tomar un color de la tapa", onclick: () => { zDrop = true; toast("Toca la tapa donde está el color que quieres", 2600); } }, icon("i-drop")));
    let zDrop = false;
    const markDraw = () => { const known = drawColors.includes(drawMode.color); for (const b of dSw.children) b.setAttribute("aria-pressed", String(b.dataset.c === "wheel" ? !known : b.dataset.c === drawMode.color)); };
    const drawBar = el("div", { class: "cz-draw", hidden: true }, el("div", { class: "cover-sub" }, "Color del trazo"), dSw, dWheelPanel,
      el("label", { class: "size-row" }, "Grosor", dSize),
      el("button", { class: "btn small", onclick: () => setDraw(false) }, "Terminar de dibujar"));
    const setDraw = on => {
      drawMode.on = on; drawBar.hidden = !on; stage.classList.toggle("drawing", on);
      if (on && stickerOf(target)) target = "bg";
      markDraw(); paint();
    };
    const zUndo = el("button", { class: "icon-btn cp-undo", "aria-label": "Deshacer", onclick: () => step(true) }, icon("i-undo"));
    const zRedo = el("button", { class: "icon-btn cp-undo", "aria-label": "Rehacer", onclick: () => step(false) }, icon("i-redo"));
    const hintZ = el("p", { class: "muted small-hint cz-hint" });
    const ov = el("div", { class: "cz-overlay", role: "dialog", "aria-label": st.back ? "Contratapa en grande" : "Portada en grande" },
      el("div", { class: "cz-top" }, el("div", { class: "cp-hist" }, zUndo, zRedo), el("b", { text: st.back ? "Contratapa" : "Portada" }),
        el("button", { class: "btn small", onclick: () => closeZoom() }, "Listo")),
      stage, hintZ, drawBar, ctl, el("div", { class: "cover-sub" }, "Stickers", tray), toolsRow(), textRow());
    stage.append(ink);
    document.body.append(ov);
    // tamaño: lo más grande que entra dejando lugar abajo para los controles
    const fit = () => {
      const maxW = Math.min(innerWidth - 28, 520), maxH = innerHeight * 0.58;
      const w = Math.min(maxW, maxH * asp()), h = w / asp(), dpr = Math.min(2, devicePixelRatio || 1);
      Object.assign(stage.style, { width: w + "px", height: h + "px" });
      for (const c of [cv, sel, ink]) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    };
    fit();
    const aspects = new Map();
    let drawing = 0;
    async function redraw() {
      const my = ++drawing, W = cv.width, H = cv.height;
      const off = document.createElement("canvas"); off.width = W; off.height = H;
      await drawCover(off.getContext("2d"), W, H, st, own, title()).catch(e => console.warn(e));
      for (const s of st.stickers) { try { const i = await stickerImg(s.src); aspects.set(s.src, i.height / i.width); } catch {} }
      if (my !== drawing || !zoom) return;
      const g = cv.getContext("2d"); g.clearRect(0, 0, W, H); g.drawImage(off, 0, 0);
      drawSel();
      const s = stickerOf(target);
      ctl.hidden = !s || drawMode.on;
      zWhite.hidden = !s || !!s.text; if (s) zWhite.textContent = stWhite.textContent;
      if (s) { if (document.activeElement !== zSize) zSize.value = s.w; if (document.activeElement !== zRot) zRot.value = s.rot || 0; }
      zUndo.disabled = !hist.undo.length; zRedo.disabled = !hist.redo.length;
      hintZ.textContent = drawMode.on ? "Dibuja con el dedo o el lápiz. Cada trazo queda como un sticker: después lo puedes mover o borrar." : (st.stickers.length ? "Toca un sticker para elegirlo. Arrástralo con un dedo; con dos dedos lo agrandas, achicas y giras." : "Toca un sticker de abajo para ponerlo en la portada.") + (st.back || !titleBoxes.get(st) ? "" : " Arrastra el nombre para moverlo.");
    }
    function fast() {
      if (!drawFast(cv)) return false;
      drawSel();
      const s = stickerOf(target);
      if (s) { if (document.activeElement !== zSize) zSize.value = s.w; if (document.activeElement !== zRot) zRot.value = s.rot || 0; }
      return true;
    }
    function drawSel() {
      const g = sel.getContext("2d"), W = sel.width, H = sel.height; g.clearRect(0, 0, W, H);
      const mm = coverMargin(st, W, H);
      if (mm) { g.save(); g.setLineDash([5, 5]); g.lineWidth = 1; g.strokeStyle = "rgba(107,77,132,.55)"; g.strokeRect(mm + 0.5, mm + 0.5, W - 2 * mm - 1, H - 2 * mm - 1); g.restore(); }
      const s = stickerOf(target); if (!s) return;
      const w = s.w * W, h = w * (aspects.get(s.src) || 1), dpr = W / parseFloat(stage.style.width);
      g.save(); g.translate(s.x * W, s.y * H); g.rotate((s.rot || 0) * Math.PI / 180);
      // borde blanco con trazos oscuros encima: se ve sobre cualquier portada
      const rr = [-w / 2 - 4 * dpr, -h / 2 - 4 * dpr, w + 8 * dpr, h + 8 * dpr];
      g.lineWidth = 3 * dpr; g.strokeStyle = "rgba(255,255,255,.9)"; g.strokeRect(...rr);
      g.setLineDash([6 * dpr, 4 * dpr]); g.lineWidth = 1.5 * dpr; g.strokeStyle = "#2F2A36"; g.strokeRect(...rr); g.restore();
    }
    const at = e => { const r = stage.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, r]; };
    const hit = (px, py, r) => {
      for (let i = st.stickers.length - 1; i >= 0; i--) {
        const s = st.stickers[i], w = s.w * r.width, h = w * (aspects.get(s.src) || 1), a = -(s.rot || 0) * Math.PI / 180;
        const dx = (px - s.x) * r.width, dy = (py - s.y) * r.height;
        const lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
        if (Math.abs(lx) <= w / 2 + 10 && Math.abs(ly) <= h / 2 + 10) return i;
      }
      return -1;
    };
    const pts = new Map();
    let gest = null;
    const startGest = () => {
      const s = stickerOf(target); if (!s || !pts.size) { gest = null; return; }
      const [a, b] = [...pts.values()];
      if (b) gest = { two: true, d: Math.hypot(b.x - a.x, b.y - a.y), ang: Math.atan2(b.y - a.y, b.x - a.x), w: s.w, rot: s.rot || 0 };
      else { const r = stage.getBoundingClientRect(); gest = { two: false, ox: s.x - (a.x - r.left) / r.width, oy: s.y - (a.y - r.top) / r.height }; }
    };
    let stroke = null;
    const inkAt = e => { const r = stage.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * ink.width, (e.clientY - r.top) / r.height * ink.height]; };
    const inkDraw = () => {
      const g = ink.getContext("2d"); g.clearRect(0, 0, ink.width, ink.height);
      if (!stroke || !stroke.pts.length) return;
      g.save(); g.strokeStyle = stroke.color; g.fillStyle = stroke.color; g.lineWidth = stroke.lw; g.lineCap = g.lineJoin = "round";
      g.beginPath(); const [p0, ...rest] = stroke.pts; g.moveTo(...p0);
      if (!rest.length) { g.arc(p0[0], p0[1], stroke.lw / 2, 0, Math.PI * 2); g.fill(); }
      else { for (let i = 0; i < rest.length - 1; i++) { const m = [(rest[i][0] + rest[i + 1][0]) / 2, (rest[i][1] + rest[i + 1][1]) / 2]; g.quadraticCurveTo(rest[i][0], rest[i][1], m[0], m[1]); } g.lineTo(...rest[rest.length - 1]); g.stroke(); }
      g.restore();
    };
    const inkFinish = async () => {
      const sk = stroke; stroke = null; if (!sk || !sk.pts.length) { inkDraw(); return; }
      const W = ink.width, H = ink.height, pad = sk.lw;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const [x, y] of sk.pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
      x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
      // se guarda al doble de la vista, para que se vea nítido al imprimir
      const k = 2, out = document.createElement("canvas"); out.width = Math.max(1, Math.ceil((x1 - x0) * k)); out.height = Math.max(1, Math.ceil((y1 - y0) * k));
      const og = out.getContext("2d"); og.scale(k, k); og.translate(-x0, -y0); og.drawImage(ink, 0, 0);
      st.stickers.push({ src: out.toDataURL("image/png"), x: (x0 + x1) / 2 / W, y: (y0 + y1) / 2 / H, w: (x1 - x0) / W, rot: 0, drawn: true });
      await paint();
      ink.getContext("2d").clearRect(0, 0, W, H);
    };
    stage.addEventListener("pointerdown", e => {
      if (zDrop) {
        e.preventDefault(); zDrop = false;
        const hex = dropAt(e, stage); if (hex) { drawMode.color = hex; markDraw(); toast("Color tomado: " + hex, 1800); }
        return;
      }
      if (drawMode.on) {
        e.preventDefault(); try { stage.setPointerCapture(e.pointerId); } catch {}
        if (stroke) return; // un solo dedo dibuja
        const dpr = ink.width / stage.getBoundingClientRect().width;
        stroke = { id: e.pointerId, color: drawMode.color, lw: drawMode.size * dpr, pts: [inkAt(e)] }; inkDraw();
        return;
      }
      e.preventDefault(); try { stage.setPointerCapture(e.pointerId); } catch {}
      prepBase(cv.width, cv.height); { const pv = preview.querySelector("canvas"); if (pv) prepBase(pv.width, pv.height); }
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 1) {
        const [px, py, r] = at(e), i = hit(px, py, r), tb = titleBoxes.get(st);
        if (i >= 0) { if (target !== "s:" + i) { target = "s:" + i; paint(); } }
        else if (tb && !st.back && px >= tb.x0 && px <= tb.x1 && py >= tb.y0 && py <= tb.y1) {
          // el nombre con su recuadro (y la estrella) se arrastra a otro lugar de la tapa
          tdrag = { id: e.pointerId, ox: (st.tx ?? 0.5) - px, oy: (st.ty ?? 0.42) - py };
          if (stickerOf(target)) { target = "bg"; paint(); }
          return;
        }
        else if (stickerOf(target)) { target = "bg"; paint(); }
      }
      startGest();
    });
    let tdrag = null, tRaf = 0;
    stage.addEventListener("pointermove", e => {
      if (stroke && e.pointerId === stroke.id) {
        for (const ev of e.getCoalescedEvents?.() || [e]) stroke.pts.push(inkAt(ev));
        inkDraw(); return;
      }
      if (tdrag && tdrag.id === e.pointerId) {
        // que el nombre no se salga de la tapa
        const tb = titleBoxes.get(st), hw = tb ? Math.min(0.5, (tb.x1 - tb.x0) / 2) : 0.05, up_ = tb ? (st.ty ?? 0.42) - tb.y0 : 0.05, dn = tb ? tb.y1 - (st.ty ?? 0.42) : 0.05;
        const [px, py] = at(e), o = { x: Math.min(1 - hw, Math.max(hw, px + tdrag.ox)), y: Math.min(1 - Math.max(0.02, dn), Math.max(Math.max(0.02, up_), py + tdrag.oy)) };
        coverSnap(o, stage); st.tx = o.x; st.ty = o.y;
        if (!tRaf) tRaf = requestAnimationFrame(() => { tRaf = 0; redraw(); });
        return;
      }
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const s = stickerOf(target); if (!s || !gest) return;
      if (gest.two && pts.size >= 2) {
        const [a, b] = [...pts.values()], d = Math.hypot(b.x - a.x, b.y - a.y), ang = Math.atan2(b.y - a.y, b.x - a.x);
        s.w = Math.min(0.9, Math.max(0.06, gest.w * d / (gest.d || 1)));
        let rot = gest.rot + (ang - gest.ang) * 180 / Math.PI; rot = ((rot + 540) % 360) - 180;
        s.rot = Math.round(rot);
      } else if (!gest.two) {
        const r = stage.getBoundingClientRect();
        s.x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width + gest.ox));
        s.y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height + gest.oy));
        coverSnap(s, stage);
      }
      fastPaint();
    });
    const up = e => {
      if (stroke && e.pointerId === stroke.id) { inkFinish(); return; }
      if (tdrag && tdrag.id === e.pointerId) { tdrag = null; pts.delete(e.pointerId); clearSnap(stage); paint(); return; }
      if (drawMode.on) return;
      pts.delete(e.pointerId); startGest(); if (!pts.size) { clearSnap(stage); paint(); }
    };
    stage.addEventListener("pointerup", up); stage.addEventListener("pointercancel", up);
    const onResize = () => { fit(); redraw(); };
    addEventListener("resize", onResize);
    zoom = { ov, tray, redraw, onResize, fast, setDraw };
    fillTray(tray);
    if (drawMode.on) setDraw(true); else redraw();
  }
  function closeZoom() {
    if (!zoom) return;
    removeEventListener("resize", zoom.onResize); zoom.ov.remove(); zoom = null; drawMode.on = false; paint();
  }
  preview.addEventListener("keydown", e => { if (e.key === "Enter" && (st.kind === "own" || st.kind === "lin")) editCoverImage(); });
  const node = el("div", { class: "field" }, st.back ? "Contratapa" : "Portada",
    el("div", { class: "cover-row" }, el("div", { class: "cover-left" }, preview, histRow, editBtn, dropImgBtn),
      el("div", { class: "cover-opts" }, others, el("div", { class: "cover-sub" }, "Color de", targets), colors, customPanel, fadeRow, marginRow, decos,
        el("div", { class: "cover-sub" }, "Stickers", stickerPick), toolsRow(), stickerCtl, textRow())),
    titleRow, fontRow, hint, ownInput, upInput, cutIn, svgIn);
  paint();
  return { node, paint, state: () => {
    const cover = { ...st };
    if (cover.kind === "own" && own?.baked) cover.baked = true; else delete cover.baked;
    if (cover.kind === "own" && own?.state) cover.photo = own.state; else delete cover.photo;
    return { cover, own };
  } };
}
/* La imagen propia de la portada se guarda aparte, así al editar la portada sigue puesta. */
async function saveCoverImage(id, cover, own) {
  if (cover?.kind === "own" && own?.file) {
    await store.putFile("cover:" + id, own.file);
    await store.putFile("cover-orig:" + id, own.orig || own.file);
  }
}
/** Una hoja del cuaderno abierto como imagen (para usarla de fondo de portada). */
async function firstPageImage(n, pdf = R.pdf) {
  if (!pdf) return null;
  const p = await pdf.getPage(n);
  const vp1 = p.getViewport({ scale: 1 }), vp = p.getViewport({ scale: 1240 / vp1.width });
  const c = document.createElement("canvas"); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
  const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  await p.render({ canvasContext: g, canvas: c, viewport: vp, annotationMode: AnnotationMode.ENABLE }).promise;
  const blob = await new Promise(r => c.toBlob(r, "image/jpeg", 0.92));
  return blob ? new File([blob], "hoja-portada.jpg", { type: "image/jpeg" }) : null;
}
async function loadCoverImage(id) {
  const file = await store.getFile("cover:" + id).catch(() => null);
  if (!file) return null;
  return { file, orig: (await store.getFile("cover-orig:" + id).catch(() => null)) || file };
}
const coverMeta = c => ({ kind: c.kind, ...(c.kind === "color" ? { color: c.color } : c.kind === "lin" ? { i: c.i, color: c.color } : { color: c.color }), decos: decoList(c).map(d => ({ ...d })), title: c.title !== false,
  ...(c.font ? { font: c.font } : {}), ...(c.kind === "color" && c.box ? { box: c.box } : {}), ...(c.boxFade ? { boxFade: c.boxFade } : {}),
  ...(c.starColor ? { starColor: c.starColor } : {}), ...(c.starFade ? { starFade: c.starFade } : {}), ...(c.noStar ? { noStar: true } : {}), ...(c.starOn ? { starOn: true } : {}), ...(c.titleColor ? { titleColor: c.titleColor } : {}), ...(c.baked ? { baked: true } : {}), ...(c.kind === "own" && c.photo ? { photo: c.photo } : {}),
  ...(c.titleScale && c.titleScale !== 1 ? { titleScale: c.titleScale } : {}), ...(c.tx != null ? { tx: c.tx, ty: c.ty } : {}), ...(c.noBox ? { noBox: true } : {}), ...(c.margin ? { margin: c.margin, ...(c.marginColor ? { marginColor: c.marginColor } : {}) } : {}),
  ...(c.stickers?.length ? { stickers: c.stickers.map(s => ({ ...s })) } : {}) });
/** Adornos de una portada, también de las guardadas antes (un solo adorno en "deco"). */
function decoList(c) {
  if (Array.isArray(c?.decos)) return c.decos.filter(d => d && DECO_KINDS.includes(d.k)).map(d => ({ k: d.k, color: d.color || null, ...(d.fade ? { fade: d.fade } : {}) }));
  return c?.deco && c.deco !== "Liso" ? [{ k: c.deco, color: c.decoColor || null }] : [];
}

async function newNotebookSheet() {
  // como en Agregar hojas: se tocan varias y van en ese orden, cada una con su cantidad
  // ninguna hoja viene elegida: se tocan las que se quieren
  let picks = [];
  const styleOf = () => picks[0]?.s || "rayada";
  const name = el("textarea", { rows: "2", maxlength: "60", class: "name-area", placeholder: "Por ejemplo: Diario de ideas", autocomplete: "off" });
  const count = el("input", { type: "number", value: "60", min: "1", max: "500", inputmode: "numeric", hidden: true }); // lo usa la parte de los PDF
  const pickList = el("div", { class: "pick-list" });
  const countLabel = el("div", { class: "field" }, "¿Cuántas de cada una?", pickList);
  const title = () => name.value.trim() || "Cuaderno " + (PAPER_NAME[styleOf()] || "");
  const pickName = s => s === "ninguna" ? "Con mis PDF" : s.startsWith("mine:") ? (MY_TPL.find(t => "mine:" + t.id === s)?.name || "Mi plantilla") : PAPER_LABEL[s] || s;
  const drawPicks = () => pickList.replaceChildren(...picks.map((p, i) => {
    const inp = el("input", { type: "number", value: String(p.n), min: "1", max: "500", inputmode: "numeric", "aria-label": "Cuántas hojas" });
    inp.oninput = () => { p.n = Math.max(1, Math.min(500, parseInt(inp.value) || 1)); };
    return el("div", { class: "pick-row" }, el("b", { class: "paper-order", text: String(i + 1) }), el("span", { text: pickName(p.s) }), inp, el("small", { text: "hojas" }),
      el("button", { class: "icon-btn", "aria-label": "Quitar", onclick: () => { picks.splice(i, 1); papers.repaint(); paintMine(); drawPicks(); picker.paint(); } }, icon("i-close")));
  }));
  const togglePick = s => {
    const i = picks.findIndex(p => p.s === s);
    if (i >= 0) picks.splice(i, 1);
    else if (s === "ninguna") picks = [{ s, n: picks.reduce((a, p) => a + p.n, 0) || 1 }]; // "con mis PDF" va sola
    else { picks = picks.filter(p => p.s !== "ninguna"); picks.push({ s, n: 1 }); }
    drawPicks(); paintMine(); picker.paint(); syncPdfOpts();
  };
  const mine = el("div", { class: "papers" });
  const paintMine = () => mine.replaceChildren(...MY_TPL.map(t => {
    const s = "mine:" + t.id, pos = picks.findIndex(p => p.s === s);
    return el("button", { class: "paper", "aria-pressed": String(pos >= 0), style: `background-image:url(${t.thumb})`, onclick: () => { togglePick(s); papers.repaint(); } },
      el("span", { text: t.name }), pos >= 0 ? el("b", { class: "paper-order", text: String(pos + 1) }) : null);
  }));
  let body, step1, step2, step = 1;
  // en dos pasos, como en Kilonotes: primero el nombre y la portada, después las hojas
  const reopen = () => step === 1 ? openSheet("Cuaderno nuevo", step1) : openSheet("Las hojas", step2);
  // formato: tamaño y orientación (vertical o apaisado, como un fichero o un álbum de fotos)
  let paperSize = "a4", landscape = false;
  const pageSize = () => { const b = PAPER_SIZES.find(x => x[0] === paperSize)[2]; return landscape && b[0] !== b[1] ? [b[1], b[0]] : b; };
  const pageAspect = () => { const [w, h] = pageSize(); return w / h; };
  const picker = await coverPicker({ title, reopen, aspect: pageAspect });
  let t; name.oninput = () => { clearTimeout(t); t = setTimeout(picker.paint, 150); };
  const papers = paperChips(styleOf, () => {}, { withNone: true, multi: {
    list: () => picks.map(p => p.s),
    toggle: s => togglePick(s),
    convert: f => { picks = picks.map(p => ({ ...p, s: p.s === "ninguna" || p.s.startsWith("mine:") ? p.s : f(p.s) })).filter((p, i, a) => a.findIndex(q => q.s === p.s) === i); drawPicks(); picker.paint(); },
  } });
  drawPicks(); paintMine();
  // hojas de otros PDF que se suman al cuaderno nuevo
  const pdf = pdfSources({ papers, count, countLabel, getStyle: styleOf, fewer: true,
    hintCycle: "Las hojas se arman con tus PDF, uno detrás del otro y volviendo a empezar, hasta llegar a la cantidad.",
    hintAppend: "Primero van las hojas en blanco que elegiste y al final las de tus PDF." });
  const { pdfs, onlyPdf, fillHint } = pdf; function syncPdfOpts() { pdf.sync(); }
  let openView = "";
  const viewRow = el("div", { class: "field" }, "Se abre en", openViewChips(() => openView, k => { openView = k; }));
  // tamaño y orientación de las hojas: van en el primer paso porque cambian la forma de la tapa
  const repaintCovers = () => { picker.paint(); backPicker?.paint(); };
  const sizeChips = el("div", { class: "chips" }, ...PAPER_SIZES.map(([k, label]) => el("button", { class: "chip", type: "button", "data-k": k,
    "aria-pressed": String(k === paperSize), onclick: e => { paperSize = k; sizeChips.querySelectorAll(".chip").forEach(c => c.setAttribute("aria-pressed", String(c === e.currentTarget))); orientRow.hidden = k === "cuadrado"; repaintCovers(); } }, label)));
  const orientChips = el("div", { class: "chips" }, ...[[false, "Vertical"], [true, "Apaisado"]].map(([v, label]) => el("button", { class: "chip", type: "button", "aria-pressed": String(v === landscape),
    onclick: e => { landscape = v; orientChips.querySelectorAll(".chip").forEach(c => c.setAttribute("aria-pressed", String(c === e.currentTarget))); repaintCovers(); } }, label)));
  const orientRow = el("div", { class: "field" }, "Orientación", orientChips);
  const sizeRow = el("div", { class: "field" }, "Tamaño", sizeChips);
  // estantería donde queda guardado
  let shelfId = "";
  const shelfChips = el("div", { class: "chips" });
  const paintShelves = async () => {
    const list = await getShelves();
    const chip = (id, text) => el("button", { class: "chip", type: "button", "data-k": id || "none", "aria-pressed": String(shelfId === id),
      onclick: () => { shelfId = id; paintShelves(); } }, text);
    shelfChips.replaceChildren(chip("", "Sin estantería"), ...list.map(sh => chip(sh.id, sh.name)),
      el("button", { class: "chip", type: "button", "data-k": "new", onclick: async () => {
        const sh = await newShelf(); step = 2; reopen();
        if (sh) shelfId = sh.id;
        await paintShelves();
      } }, "+ Nueva"));
  };
  await paintShelves();
  const shelfRow = el("div", { class: "field" }, "Estantería", shelfChips);
  // contratapa: arranca igual que la portada, sin el nombre ni los stickers, y se cambia aparte
  const backChk = el("input", { type: "checkbox" });
  const backBox = el("div", { class: "cover-big", hidden: true });
  let backPicker = null;
  backChk.onchange = async () => {
    backBox.hidden = !backChk.checked;
    if (!backChk.checked) { backPicker = null; backBox.replaceChildren(); return; }
    const { cover: fc, own: fo } = picker.state();
    backPicker = await coverPicker({ initial: { ...(fc.kind === "none" ? {} : fc), back: true, title: false, stickers: [] }, initialOwn: fo, title: () => "", reopen, aspect: pageAspect });
    backBox.replaceChildren(backPicker.node);
  };
  step1 = [
    el("label", { class: "field" }, "Nombre", name, el("small", { class: "muted", text: "Con Enter pasas a otro renglón en la portada" })),
    sizeRow, orientRow,
    el("div", { class: "cover-big" }, picker.node),
    el("label", { class: "check-row" }, backChk, el("span", { text: "Agregar contratapa" })),
    backBox,
    el("div", { class: "row end" }, el("button", { class: "btn small", onclick: () => { step = 2; reopen(); } }, "Siguiente")),
  ];
  const nbCols = paperColorsField();
  body = step2 = [
    el("div", { class: "field" }, "Hojas (toca varias para que vayan en ese orden)", papers),
    nbCols.node,
    MY_TPL.length ? el("div", { class: "field" }, "Mis plantillas", mine) : null,
    countLabel,
    pdf.node,
    count,
    fillHint,
    viewRow,
    shelfRow,
    el("div", { class: "row end" }, el("button", { class: "btn ghost small", onclick: () => { step = 1; reopen(); } }, "Atrás"), el("button", { class: "btn small", onclick: oneTap(async () => {
      const label = title();
      const usePdfsOnly = pdfs.length && onlyPdf.checked, cycle = pdfs.length && !usePdfsOnly && styleOf() === "ninguna";
      if (!usePdfsOnly && !picks.length && !pdfs.length) { toast("Elige al menos un tipo de hoja"); return; }
      const want = cycle ? picks[0].n : 0;
      const blank = usePdfsOnly || cycle ? [] : picks.filter(p => p.s !== "ninguna");
      if (!usePdfsOnly && !cycle && !blank.length && !pdfs.length) { toast("Elige al menos un tipo de hoja"); return; }
      const first = blank[0] && !blank[0].s.startsWith("mine:") ? blank[0] : null;
      const n = first ? first.n : 0;
      const style = styleOf();
      const { cover, own } = picker.state();
      closeSheet();
      busy(true, "Creando tu cuaderno…");
      try {
        let jpg = null;
        const size = pageSize();
        if (cover.kind !== "none") jpg = await coverJpg(cover, own, label, size);
        const colors = nbCols.get();
        let { bytes } = await pageOp("newNotebook", first ? first.s : "lisa", n, jpg, label, size, colors);
        let total = n + (jpg ? 1 : 0);
        for (const p of blank.slice(first ? 1 : 0)) { // las demás hojas, en el orden en que se tocaron
          $("#busyText").textContent = `Sumando hojas ${pickName(p.s)}…`;
          if (p.s.startsWith("mine:")) {
            const tpl = new Uint8Array(await (await store.getFile("tpl:" + p.s.slice(5))).arrayBuffer());
            for (let j = 0; j < p.n; j++) { const res = await pageOp("insertPdf", bytes, tpl.slice(), total - 1); bytes = res.bytes; total += res.count || 0; }
          } else { const res = await pageOp("insertBlank", bytes, total - 1, p.s, p.n, colors); bytes = res.bytes; total += res.count || 0; }
        }
        if (cycle) {
          $("#busyText").textContent = `Armando ${want} hojas con tus PDF…`;
          const list = await Promise.all(pdfs.map(async f => new Uint8Array(await f.arrayBuffer())));
          const res = await pageOp("fillWithPdfs", bytes, list, want, total);
          bytes = res.bytes; total = res.count;
        } else for (const f of pdfs) {
          $("#busyText").textContent = `Sumando las hojas de "${f.name}"…`;
          const res = await pageOp("insertPdf", bytes, new Uint8Array(await f.arrayBuffer()), total - 1);
          bytes = res.bytes; total += res.count || 0;
        }
        await keepPdfsAsTemplates(pdfs);
        // contratapa, como última hoja
        let back = null;
        if (backChk.checked && backPicker) {
          const { cover: bc, own: bo } = backPicker.state();
          if (bc.kind !== "none") {
            $("#busyText").textContent = "Poniendo la contratapa…";
            const bj = await coverJpg({ ...bc, back: true }, bo, "", size);
            bytes = (await pageOp("setBackCover", bytes, bj, false)).bytes;
            back = { bc, bo };
          }
        }
        const meta = await createDoc(label, bytes);
        if (back) {
          meta.backMade = true; meta.backDesign = { ...coverMeta(back.bc), title: false, back: true };
          if (back.bc.kind === "own" && back.bo?.file) { await store.putFile("back:" + meta.id, back.bo.file); await store.putFile("back-orig:" + meta.id, back.bo.orig || back.bo.file); }
        }
        Object.assign(meta, { coverMade: !!jpg, coverDesign: jpg ? coverMeta(cover) : null, paper: style.startsWith("mine:") ? "lisa" : style, openView: openView || undefined });
        if (shelfId && (await getShelves()).some(sh => sh.id === shelfId)) meta.shelf = shelfId;
        if (jpg) await saveCoverImage(meta.id, cover, own);
        await store.putDoc(meta);
        busy(false); await renderLibrary(); openDoc(meta.id);
      } catch (e) { console.error(e); busy(false); toast("No pude crear el cuaderno: " + e.message, 4000); }
    }) }, "Crear")),
  ];
  reopen();
}
/* Elegir PDF para sumar como hojas (cuaderno nuevo y "Portada y hojas"): lista con ✕,
   "Usar solo las páginas de los PDF subidos" (bloquea la cantidad) y la opción "Ninguna" en las hojas,
   que arma las hojas repitiendo los PDF en orden hasta la cantidad. */
function pdfSources({ papers, count, countLabel, getStyle, hintCycle, hintAppend, fewer = false }) {
  const pdfs = [];
  const pdfInput = el("input", { type: "file", accept: "application/pdf,.pdf", multiple: true, hidden: true });
  const pdfList = el("div", { class: "pdf-list" });
  const pdfBtn = el("button", { class: "btn ghost small", onclick: () => pdfInput.click() }, icon("i-file"), "Agregar un PDF");
  const onlyPdf = el("input", { type: "checkbox" });
  const onlyRow = el("label", { class: "check-row", hidden: true }, onlyPdf, el("span", { text: "Usar solo las páginas de los PDF subidos" }));
  const fillHint = el("p", { class: "muted small-hint", hidden: true });
  const minCount = count.min;
  function sync() {
    const has = pdfs.length > 0;
    onlyRow.hidden = !has; papers.showNone(has);
    if (!has) onlyPdf.checked = false;
    count.disabled = onlyPdf.checked;
    countLabel.classList.toggle("dim", onlyPdf.checked);
    fillHint.hidden = !has || onlyPdf.checked;
    fillHint.textContent = getStyle() === "ninguna" ? hintCycle : hintAppend;
  }
  onlyPdf.onchange = sync;
  const render = () => {
    pdfList.replaceChildren(...pdfs.map((f, i) => el("div", { class: "pdf-item" }, icon("i-file"), el("span", { text: f.name }),
      el("button", { class: "x", "aria-label": "Quitar " + f.name, onclick: () => { pdfs.splice(i, 1); render(); } }, "✕"))));
    if (fewer) count.min = pdfs.length ? "0" : minCount;
    pdfBtn.lastChild.textContent = pdfs.length ? "Agregar otro PDF" : "Agregar un PDF";
    sync();
  };
  pdfInput.onchange = () => { for (const f of pdfInput.files) pdfs.push(f); pdfInput.value = ""; render(); };
  const node = el("div", { class: "field" }, "Hojas de otro PDF", pdfList, pdfBtn, pdfInput, onlyRow, keepTplRow());
  return { node, pdfs, onlyPdf, fillHint, sync, bytesList: () => Promise.all(pdfs.map(async f => new Uint8Array(await f.arrayBuffer()))) };
}
const paperClass = s => "paper " + s.replace(/-lapiz$/, "") + (s.endsWith("-lapiz") ? " lapiz" : "");
/* vista con la que se abre siempre un cuaderno ("" = la última que usaste) */
const OPEN_VIEWS = [
  ["", "La última que usé", null],
  ["continua", "Continua", { scroll: 0, spread: 0 }],
  ["pagina", "Página por página", { scroll: 3, spread: 0, scale: "page-fit" }],
  ["revista", "Revista o libro", { scroll: 3, spread: 2, scale: "page-fit" }],
  ["doble", "Doble página", { scroll: 0, spread: 1, scale: "page-fit" }],
];
const openViewOf = k => OPEN_VIEWS.find(v => v[0] === k)?.[2] || null;
const viewKeyOf = v => (OPEN_VIEWS.find(([k, , m]) => m && m.scroll === v.scroll && m.spread === v.spread) || [""])[0];
function openViewChips(get, set) {
  const row = el("div", { class: "chips" }, ...OPEN_VIEWS.map(([k, label]) =>
    el("button", { class: "chip", type: "button", "data-k": k, "aria-pressed": String(k === get()), onclick: e => {
      set(k); row.querySelectorAll(".chip").forEach(c => c.setAttribute("aria-pressed", String(c === e.currentTarget)));
    } }, label)));
  return row;
}
/* hoja para elegir la vista con la que se abre este cuaderno; la cambia también ahora */
function openViewSheet(meta, { firstTime = false } = {}) {
  let pick = meta.openView || "";
  openSheet(firstTime ? "¿En qué vista se abre siempre?" : "Abrir siempre en", [
    firstTime ? el("p", { class: "muted", text: "Lo puedes cambiar desde ⋯." }) : null,
    openViewChips(() => pick, k => { pick = k; }),
    el("div", { class: "row end" },
      firstTime ? el("button", { class: "btn ghost small", onclick: () => closeSheet() }, "Ahora no") : null,
      el("button", { class: "btn small", onclick: oneTap(async () => {
        meta.openView = pick || undefined; await store.putDoc(meta);
        closeSheet();
        const v = openViewOf(pick);
        if (v && R.meta?.id === meta.id) { await setView(v); if (pick === "revista") checkBleed(); }
        toast(pick ? `Este cuaderno se abre siempre en "${OPEN_VIEWS.find(x => x[0] === pick)[1]}"` : "Se abre con la última vista que usaste en él");
      }) }, "Guardar")),
  ]);
}
/* Elegir hoja: un interruptor "Para tipear / A lápiz" y debajo solo las hojas de ese modo,
   en tres grupos (básicas, organización y estudio). */
const TYPE_TWIN = { lisa: "tipeable", rayada: "tipeable", punteada: "tipeable-punteada", cuadriculada: "tipeable-cuadriculada" };
const isTypingPaper = s => s.startsWith("tipeable") || TEMPLATE_KEYS.includes(s);
function paperTwin(s, mode) {
  if (s === "ninguna") return s;
  if (mode === "tipear") return isTypingPaper(s) ? s : s.endsWith("-lapiz") && !HAND_ONLY.has(s.replace(/-lapiz$/, "")) ? s.replace(/-lapiz$/, "") : TYPE_TWIN[s] || "tipeable";
  if (!isTypingPaper(s)) return s;
  if (TEMPLATE_KEYS.includes(s)) return s + "-lapiz";
  return { tipeable: "rayada", "tipeable-punteada": "punteada", "tipeable-cuadriculada": "cuadriculada" }[s] || "rayada";
}
const svgThumb = body => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 80' fill='none' stroke='%23C9BCD3' stroke-width='1'>${body}</svg>`).replace(/%2523/g, "%23")}")`;
const L = (x1, y1, x2, y2) => `<path d='M${x1} ${y1}H${x2}'/>`.replace(`H${x2}`, y1 === y2 ? `H${x2}` : `L${x2} ${y2}`);
const rowsSvg = (x, w, y0, y1, g = 5) => { let o = ""; for (let y = y0; y <= y1; y += g) o += `<path d='M${x} ${y}h${w}'/>`; return o; };
const TPL_THUMBS = {
  horario: `<rect x='6' y='12' width='48' height='7' fill='%23F1E9F5'/>${[0,1,2,3,4,5,6,7].map(r => `<rect x='6' y='${19 + r * 7}' width='9' height='7' fill='%23F1E9F5'/>`).join("")}${[15, 22.5, 30, 37.5, 45, 54].map(x => `<path d='M${x} 12v56'/>`).join("")}${[19, 26, 33, 40, 47, 54, 61, 68].map(y => `<path d='M6 ${y}h48'/>`).join("")}<path d='M6 12h48v56H6z'/>`,
  eisenhower: `<rect x='6' y='10' width='23' height='31' fill='%23F7E1E3'/><rect x='31' y='10' width='23' height='31' fill='%23EDF2EA'/><rect x='6' y='43' width='23' height='31' fill='%23FBEFDD'/><rect x='31' y='43' width='23' height='31' fill='%23ECEEF6'/>`,
  cornell: `<path d='M22 12v48' stroke='%239A72B5'/>${rowsSvg(6, 14, 16, 58)}${rowsSvg(25, 29, 16, 58)}<rect x='6' y='62' width='48' height='12' fill='%23F1E9F5'/>`,
  mapa: `<path d='M30 42L13 18M30 42L13 42M30 42L13 66M30 42L47 18M30 42L47 42M30 42L47 66' stroke='%23B79CCB'/><ellipse cx='30' cy='42' rx='10' ry='6' fill='%23F1E9F5' stroke='%239A72B5'/>${["8 14","8 38","8 62","42 14","42 38","42 62"].map(p => `<rect x='${p.split(" ")[0]}' y='${p.split(" ")[1]}' width='11' height='8' fill='white'/>`).join("")}`,
  esquema: `${rowsSvg(6, 48, 14, 74)}<path d='M12 12v62M18 12v62' stroke='%23B8AEBF' stroke-dasharray='1.5 2'/>`,
  comparativa: `<rect x='6' y='10' width='48' height='7' fill='%23F1E9F5'/>${rowsSvg(6, 48, 17, 74, 7)}<path d='M17 10v63M29 10v63M41 10v63'/>`,
  cajas: `${[[6,10],[31,10],[6,32],[31,32],[6,54],[31,54]].map(([x,y]) => `<rect x='${x}' y='${y}' width='23' height='20'/><rect x='${x}' y='${y}' width='23' height='5' fill='%23F1E9F5'/>`).join("")}`,
  linea: `<path d='M18 12v62' stroke='%239A72B5' stroke-width='1.6'/>${[16,28,40,52,64].map(y => `<circle cx='18' cy='${y}' r='2' fill='white' stroke='%239A72B5'/><path d='M23 ${y}h30M6 ${y}h8'/>`).join("")}`,
  tarjetas: `${[10,24,38,52,66].map(y => `<rect x='6' y='${y}' width='48' height='11'/><path d='M30 ${y}v11' stroke='%239A72B5' stroke-dasharray='1.5 1.5'/>`).join("")}`,
  feynman: `<rect x='6' y='10' width='48' height='8' fill='%23F1E9F5'/><rect x='6' y='21' width='48' height='22'/><rect x='6' y='46' width='48' height='12'/><rect x='6' y='61' width='48' height='14'/>`,
  busqueda: `<rect x='9' y='7' width='42' height='8' rx='4' fill='white' stroke='%239A72B5'/><circle cx='14' cy='11' r='1.8' stroke='%239A72B5'/>${[[6,19],[32,19],[6,38],[32,38],[6,57],[32,57]].map(([x,y]) => `<rect x='${x}' y='${y}' width='22' height='17' fill='white'/><rect x='${x}' y='${y}' width='22' height='4' fill='%23F1E9F5'/>`).join("")}`,
  ingles: `${[12,28,44,60].map(y => `<path d='M6 ${y}h48'/><path d='M6 ${y+4}h48' stroke='%23B8AEBF' stroke-dasharray='1.5 1.5'/><path d='M6 ${y+8}h48' stroke='%23C9A9D6'/><path d='M6 ${y+12}h48'/>`).join("")}`,
  palabras: `<rect x='6' y='10' width='48' height='7' fill='%23F1E9F5'/>${rowsSvg(6, 48, 17, 74, 6)}<path d='M19 10v64M37 10v64'/>`,
  pentagrama: `${[12,30,48,66].map(y => [0,2,4,6,8].map(k => `<path d='M6 ${y+k}h48' stroke='%239A86A8'/>`).join("")).join("")}`,
  dia: `${rowsSvg(12, 20, 12, 74, 5)}<path d='M11 10v64' stroke='%239A72B5'/><rect x='36' y='10' width='18' height='4' fill='%23F1E9F5'/>${rowsSvg(36, 18, 18, 30, 4)}<rect x='36' y='34' width='18' height='4' fill='%23F1E9F5'/>${rowsSvg(36, 18, 42, 74, 4)}`,
  anual: `${Array.from({length: 12}, (_, i) => `<rect x='${6 + (i % 3) * 17}' y='${10 + Math.floor(i / 3) * 16}' width='14' height='13'/><rect x='${6 + (i % 3) * 17}' y='${10 + Math.floor(i / 3) * 16}' width='14' height='3' fill='%23F1E9F5'/>`).join("")}`,
  album1: `<rect x='6' y='8' width='48' height='44' rx='4' fill='%23F1E9F5' stroke-dasharray='2 1.5'/>${rowsSvg(6, 48, 58, 74, 5)}`,
  album2: `<rect x='6' y='8' width='48' height='26' fill='%23F1E9F5' stroke-dasharray='2 1.5'/><path d='M6 38h48'/><rect x='6' y='44' width='48' height='26' fill='%23F1E9F5' stroke-dasharray='2 1.5'/><path d='M6 74h48'/>`,
  albumv: `<rect x='6' y='8' width='22' height='34' fill='%23F1E9F5' stroke-dasharray='2 1.5'/><rect x='32' y='8' width='22' height='34' fill='%23F1E9F5' stroke-dasharray='2 1.5'/><path d='M6 47h22M32 47h22M6 52h22M32 52h22'/>${rowsSvg(6, 48, 60, 74, 5)}`,
  album4: `${[[6,8],[31,8],[6,42],[31,42]].map(([x,y]) => `<rect x='${x}' y='${y}' width='23' height='27' fill='%23F1E9F5' stroke-dasharray='2 1.5'/><path d='M${x} ${y+31}h23'/>`).join("")}`,
  polaroid: `${[[7,10],[32,10],[7,45],[32,45]].map(([x,y]) => `<rect x='${x}' y='${y}' width='21' height='26' fill='white'/><rect x='${x+2}' y='${y+2}' width='17' height='17' fill='%23F1E9F5' stroke-dasharray='2 1.5'/>`).join("")}`,
  formas: `<path d='M30 46C20 39 13 33 13 24c0-5 4-9 9-9 4 0 7 2 8 5 1-3 4-5 8-5 5 0 9 4 9 9 0 9-7 15-17 22z' fill='%23F1E9F5' stroke-dasharray='2 1.5'/><circle cx='17' cy='58' r='8' fill='%23F1E9F5' stroke-dasharray='2 1.5'/><circle cx='43' cy='58' r='8' fill='%23F1E9F5' stroke-dasharray='2 1.5'/>${rowsSvg(6, 48, 70, 76, 4)}`,
  sketchnote: `<rect x='10' y='8' width='40' height='9' fill='%23F1E9F5' stroke='%239A72B5'/><path d='M14 30c6-8 14 4 20-3M16 48c4 4 10 4 14 0' stroke='%23B79CCB'/><circle cx='24' cy='40' r='5' stroke='%23B79CCB'/>${rowsSvg(42, 12, 24, 52, 5)}<rect x='41' y='58' width='13' height='16' fill='%23F1E9F5'/>`,
};
function paperChips(get, set, { withNone = false, multi = null } = {}) {
  // multi: { list(), toggle(s), convert(mode) } para elegir varias hojas en orden (Agregar hojas)
  let mode = isTypingPaper(get()) && get() !== "ninguna" ? "tipear" : "lapiz";
  const wrap = el("div", { class: "paper-pick" });
  const label = s => s === "tipeable" ? "Rayas" : s === "tipeable-punteada" ? "Puntos" : s === "tipeable-cuadriculada" ? "Cuadros" : PAPER_LABEL[s.replace(/-lapiz$/, "")];
  const btn = s => {
    const pos = multi ? multi.list().indexOf(s) : -1;
    const base = s.replace(/-lapiz$/, ""), b = el("button", { class: paperClass(s), "data-k": s, "aria-pressed": String(multi ? pos >= 0 : s === get()),
      onclick: () => { if (multi) multi.toggle(s); else set(s); paint(); } },
      el("span", { text: label(s) }), pos >= 0 ? el("b", { class: "paper-order", text: String(pos + 1) }) : null);
    if (TPL_THUMBS[base]) b.style.backgroundImage = svgThumb(TPL_THUMBS[base]);
    return b;
  };
  const sw = el("div", { class: "seg paper-mode", role: "group", "aria-label": "Tipo de hoja" },
    ...[["tipear", "Para tipear"], ["lapiz", "A lápiz"]].map(([k, t]) => el("button", { "data-k": k, text: t, onclick: () => {
      if (mode === k) return; mode = k; PAPER_MODE = k; store.setPref("paperMode", k);
      // con varias elegidas se pueden mezclar: cambiar de modo no toca las que ya marcaste
      if (!multi) set(paperTwin(get(), k));
      paint();
    } })));
  let showNone = false;
  function paint() {
    sw.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.k === mode)));
    const basic = mode === "tipear" ? ["tipeable", "tipeable-punteada", "tipeable-cuadriculada"] : ["lisa", "rayada", "punteada", "cuadriculada"];
    const suf = mode === "tipear" ? "" : "-lapiz";
    const grid = list => el("div", { class: "papers" }, ...list.filter(k => suf || !HAND_ONLY.has(k)).map(btn));
    wrap.replaceChildren(sw,
      el("small", { class: "paper-group", text: "Hojas" }), grid([...(withNone && showNone ? ["ninguna"] : []), ...basic]),
      ...(LITE ? [] : [
      el("small", { class: "paper-group", text: "Organización" }), grid(ORG_KEYS.map(k => k + suf)),
      el("small", { class: "paper-group", text: "Estudio" }), grid(STUDY_KEYS.map(k => k + suf)),
      el("small", { class: "paper-group", text: "Álbum de fotos" }), grid(ALBUM_KEYS.map(k => k + suf))]));
  }
  paint();
  wrap.repaint = paint;
  // "Ninguna" solo tiene sentido si hay PDF subidos para armar las hojas
  wrap.showNone = on => {
    showNone = !!on;
    if (!on && get() === "ninguna") set(mode === "tipear" ? "tipeable" : "rayada");
    paint();
  };
  return wrap;
}

/* Contratapa: el mismo editor de la portada, sin el nombre; va como última hoja */
async function backCoverSheet() {
  if (!R.viewer || !R.meta) { toast("Abre el cuaderno para ponerle contratapa"); return; }
  const m = R.meta;
  let body;
  const reopen = () => openSheet("Contratapa", body);
  const initial = m.backDesign ? { ...m.backDesign, ...(m.backDesign.kind === "lin" ? { design: (await loadLinCovers())[m.backDesign.i] } : {}) }
    : m.coverDesign ? { ...m.coverDesign, title: false, stickers: [], ...(m.coverDesign.kind === "lin" ? { design: (await loadLinCovers())[m.coverDesign.i] } : {}) } : null;
  let own = null;
  if (initial?.kind === "own") {
    const f = await store.getFile("back:" + m.id).catch(() => null) || (!m.backDesign ? await store.getFile("cover-orig:" + m.id).catch(() => null) : null);
    if (f) own = { file: f, orig: (await store.getFile("back-orig:" + m.id).catch(() => null)) || f };
  }
  let bAsp = null;
  try { const vp = (await R.pdf.getPage(R.pdf.numPages)).getViewport({ scale: 1 }); bAsp = vp.width / vp.height; } catch {}
  const picker = await coverPicker({ initial: { ...(initial || {}), back: true, title: false }, initialOwn: own, title: () => "", reopen, aspect: bAsp });
  body = [
    el("p", { class: "muted small-hint", text: m.backMade ? "Cambia la contratapa del cuaderno. Va siempre como última hoja." : "Arranca igual que tu portada, sin el nombre. Va como última hoja." }),
    picker.node,
    el("div", { class: "row end" },
      m.backMade ? el("button", { class: "btn ghost small", onclick: oneTap(async () => {
        if (!await confirmBox("¿Quitar la contratapa?", "Se borra la última hoja.", "Quitar", true)) return reopen();
        await runPageOp("deletePage", [], Math.max(1, R.viewer.pagesCount - 1), "Contratapa quitada", R.viewer.pagesCount - 1);
        delete m.backMade; delete m.backDesign; await store.putDoc(m);
      }) }, "Quitar contratapa") : null,
      el("button", { class: "btn small", onclick: oneTap(async () => {
        const { cover, own: o } = picker.state();
        if (cover.kind === "none") { closeSheet(); return; }
        closeSheet();
        let size = null;
        try { const vp = (await R.pdf.getPage(R.pdf.numPages)).getViewport({ scale: 1 }); size = [vp.width, vp.height]; } catch {}
        const jpg = await coverJpg({ ...cover, back: true }, o, "", size);
        const replace = !!m.backMade, total = R.viewer.pagesCount;
        await runPageOp("setBackCover", [jpg, replace], total + (replace ? 0 : 1), replace ? "Contratapa cambiada" : "Contratapa lista");
        m.backMade = true; m.backDesign = { ...coverMeta(cover), title: false, back: true };
        if (cover.kind === "own" && o?.file) { await store.putFile("back:" + m.id, o.file); await store.putFile("back-orig:" + m.id, o.orig || o.file); }
        await store.putDoc(m);
      }) }, m.backMade ? "Guardar" : "Poner contratapa")),
  ];
  reopen();
}

/* "Portada y hojas" de un cuaderno que ya existe: cambiar o quitar la portada y la cantidad de hojas */
async function coverAndPagesSheet(libId = null) {
  // libId: se abre desde la biblioteca, sin abrir el cuaderno
  let m, total, libPdf = null, libTask = null;
  if (libId) {
    m = await store.getDoc(libId);
    const file = m && await store.getFile(libId).catch(() => null);
    if (!file) { toast("No encontré ese cuaderno"); return; }
    busy(true, "Abriendo la portada…");
    try {
      libTask = pdfjsLib.getDocument({ ...DOC_OPTS, data: new Uint8Array(await file.arrayBuffer()) });
      libPdf = await libTask.promise;
    } catch (e) { busy(false); toast("No se pudo abrir: " + e.message, 4000); return; }
    busy(false);
    total = libPdf.numPages;
  } else {
    if (!R.viewer || !R.meta) return;
    m = R.meta; total = R.pdf?.numPages || R.viewer.pagesCount;
  }
  let style = m.paper || "rayada";
  let body;
  const phCols = paperColorsField();
  const reopen = () => openSheet("Portada y hojas", body);
  const initial = m.coverDesign ? { ...m.coverDesign, ...(m.coverDesign.kind === "lin" ? { design: (await loadLinCovers())[m.coverDesign.i] } : {}) } : null;
  let savedOwn = initial?.kind === "own" ? await loadCoverImage(m.id) : null;
  // sin imagen guardada (portadas de antes o un PDF importado): se usa la primera hoja tal como está,
  // así la vista previa muestra la portada de siempre y no un color liso
  // una imagen sacada de la hoja ya trae el nombre y los adornos dibujados: no se vuelven a poner encima
  let fromPage = !!savedOwn && (initial?.baked || /^(hoja-)?portada\.jpg$/.test(savedOwn.orig?.name || ""));
  if (!savedOwn && (!initial || initial.kind === "own")) {
    const file = await firstPageImage(1, libPdf || R.pdf).catch(() => null);
    if (file) { savedOwn = { file, orig: file }; fromPage = true; }
  }
  if (fromPage) savedOwn.baked = true;
  else if (savedOwn && initial?.photo) savedOwn.state = initial.photo;
  const init = savedOwn ? { ...(initial || {}), kind: "own", ...(fromPage ? { title: false, decos: [] } : {}) } : initial;
  let pAsp = null;
  try { const vp = (await (libPdf || R.pdf).getPage(1)).getViewport({ scale: 1 }); pAsp = vp.width / vp.height; } catch {}
  const picker = await coverPicker({ initial: init, initialOwn: savedOwn, title: () => m.name, reopen, aspect: pAsp });
  const keep = el("input", { type: "checkbox" }); keep.checked = true;
  const replace = el("input", { type: "checkbox" }); replace.checked = !!m.coverMade;
  // hojas para sumar al final: como al crear, se tocan varias y van en ese orden, cada una con su cantidad
  let picks = [];
  const pickList = el("div", { class: "pick-list" });
  const pickName = s => s.startsWith("mine:") ? (MY_TPL.find(t => "mine:" + t.id === s)?.name || "Mi plantilla") : PAPER_LABEL[s] || s;
  const drawPicks = () => {
    pickList.replaceChildren(...picks.map((p, i) => {
      const inp = el("input", { type: "number", value: String(p.n), min: "1", max: "500", inputmode: "numeric", "aria-label": "Cuántas hojas" });
      inp.oninput = () => { p.n = Math.max(1, Math.min(500, parseInt(inp.value) || 1)); };
      return el("div", { class: "pick-row" }, el("b", { class: "paper-order", text: String(i + 1) }), el("span", { text: pickName(p.s) }), inp, el("small", { text: "hojas" }),
        el("button", { class: "icon-btn", "aria-label": "Quitar", onclick: () => { picks.splice(i, 1); papers.repaint(); paintMine(); drawPicks(); } }, icon("i-close")));
    }));
    pickField.hidden = !picks.length;
  };
  const togglePick = s => { const i = picks.findIndex(p => p.s === s); if (i >= 0) picks.splice(i, 1); else picks.push({ s, n: 1 }); drawPicks(); paintMine(); };
  const papers = paperChips(() => picks[0]?.s || style, () => {}, { multi: {
    list: () => picks.map(p => p.s),
    toggle: s => togglePick(s),
    convert: f => { picks = picks.map(p => ({ ...p, s: p.s.startsWith("mine:") ? p.s : f(p.s) })).filter((p, i, a) => a.findIndex(q => q.s === p.s) === i); drawPicks(); },
  } });
  const mine = el("div", { class: "papers" });
  const paintMine = () => mine.replaceChildren(...MY_TPL.map(t => {
    const s = "mine:" + t.id, pos = picks.findIndex(p => p.s === s);
    return el("button", { class: "paper", "aria-pressed": String(pos >= 0), style: `background-image:url(${t.thumb})`, onclick: () => { togglePick(s); papers.repaint(); } },
      el("span", { text: t.name }), pos >= 0 ? el("b", { class: "paper-order", text: String(pos + 1) }) : null);
  }));
  paintMine();
  const pickField = el("div", { class: "field", hidden: true }, "¿Cuántas de cada una?", pickList);
  const count = el("input", { type: "number", value: "0", hidden: true }), countLabel = el("span", { hidden: true });
  let openView = m.openView || "";
  const pdf = pdfSources({ papers, count, countLabel, getStyle: () => picks[0]?.s || style,
    hintCycle: "", hintAppend: "Primero se suman las hojas que elegiste y al final las de tus PDF." });
  body = [
    el("label", { class: "check-row" }, keep, el("span", { text: "Dejar la portada como está" })),
    picker.node,
    el("label", { class: "check-row" }, replace, el("span", { text: m.coverMade ? "Reemplazar la portada actual" : "Reemplazar la primera hoja (si ya es una portada)" })),
    el("p", { class: "muted small-hint", text: "Si no reemplazas, la portada nueva se agrega como primera hoja." }),
    el("button", { class: "btn ghost small", style: "margin:4px 0 10px", onclick: async () => {
      // desde la biblioteca el cuaderno no está abierto: se abre y sigue en la contratapa
      if (libId || R.meta?.id !== m.id) { closeSheet(); await openDoc(m.id); }
      backCoverSheet();
    } }, m.backMade ? "Cambiar o quitar la contratapa" : "Agregar contratapa"),
    el("div", { class: "field" }, `Sumar hojas al final (ahora tiene ${total}). Toca varias y se suman en ese orden`, papers),
    phCols.node,
    MY_TPL.length ? el("div", { class: "field" }, "Mis plantillas", mine) : null,
    pickField,
    pdf.node,
    el("div", { class: "field" }, "Se abre siempre en", openViewChips(() => openView, k => { openView = k; })),
    pdf.fillHint,
    el("div", { class: "row end" }, el("button", { class: "btn small", onclick: oneTap(() => applyCoverAndPages()) }, "Guardar")),
  ];
  const sync = () => { picker.node.classList.toggle("dim", keep.checked); replace.closest("label").classList.toggle("dim", keep.checked); };
  keep.onchange = sync; picker.node.addEventListener("click", () => { if (keep.checked) { keep.checked = false; sync(); } }, true);
  sync();
  reopen();

  async function applyCoverAndPages() {
    const { cover, own } = picker.state();
    const changeCover = !keep.checked;
    const onlyPdfs = pdf.pdfs.length > 0 && pdf.onlyPdf.checked;
    if (!changeCover && !picks.length && !pdf.pdfs.length) {
      // solo cambió la vista con la que se abre
      if ((m.openView || "") !== openView) {
        m.openView = openView || undefined; await store.putDoc(m); closeSheet(); libTask?.destroy();
        const v = openViewOf(openView); if (v && !libId && R.meta?.id === m.id) await setView(v);
        toast(openView ? `Se abre siempre en "${OPEN_VIEWS.find(x => x[0] === openView)[1]}"` : "Se abre con la última vista que usaste");
      } else { toast("No hay nada para cambiar"); reopen(); }
      return;
    }
    closeSheet();
    busy(true, "Acomodando tu cuaderno…");
    try {
      if (!libId) R.dirty = true;
      let bytes = libId ? new Uint8Array(await (await store.getFile(m.id)).arrayBuffer()) : await currentBytes();
      let allowed = 0; // hojas que se pueden ir: la portada que se reemplaza
      if (changeCover) {
        if (replace.checked) allowed += 1;
        if (cover.kind === "none") { if (replace.checked && total > 1) bytes = (await pageOp("deletePage", bytes, 0)).bytes; }
        else {
          let size = null;
          try { const vp = (await (libPdf || R.pdf).getPage(1)).getViewport({ scale: 1 }); size = [vp.width, vp.height]; } catch {}
          const jpg = await coverJpg(cover, own, m.name, size);
          bytes = (await pageOp("setCover", bytes, jpg, replace.checked)).bytes;
        }
      }
      const pc = await pageOp("pageCount", bytes); // los bytes viajan al proceso de páginas y vuelven
      bytes = pc.bytes; let have = pc.count;
      if (!onlyPdfs) for (const p of picks) {
        if (p.s.startsWith("mine:")) { // una de mis plantillas, tantas veces como se pidió
          const tpl = new Uint8Array(await (await store.getFile("tpl:" + p.s.slice(5))).arrayBuffer());
          for (let j = 0; j < p.n; j++) { const res = await pageOp("insertPdf", bytes, tpl.slice(), have - 1); bytes = res.bytes; have += res.count || 0; }
          continue;
        }
        $("#busyText").textContent = `Sumando ${p.n} hoja${p.n === 1 ? "" : "s"} ${PAPER_NAME[p.s] || ""}…`;
        for (let left = p.n; left > 0; left -= Math.min(200, left)) {
          const res = await pageOp("insertBlank", bytes, have - 1, p.s, Math.min(200, left), phCols.get()); bytes = res.bytes; have += res.count || Math.min(200, left);
        }
      }
      for (const f of pdf.pdfs) {
        $("#busyText").textContent = `Sumando las hojas de "${f.name}"…`;
        const res = await pageOp("insertPdf", bytes, new Uint8Array(await f.arrayBuffer()), have - 1);
        bytes = res.bytes; have += res.count || 0;
      }
      await keepPdfsAsTemplates(pdf.pdfs);
      // red de seguridad: si quedaron menos hojas de las que tienen que quedar, no se guarda nada
      const check = await pageOp("pageCount", bytes); bytes = check.bytes;
      if (check.count < total - allowed) throw new Error(`iban a quedar ${check.count} de ${total} hojas, así que no guardé nada`);
      await store.putFile(m.id, bytes);
      if (changeCover) { Object.assign(m, { coverMade: cover.kind !== "none", coverDesign: cover.kind === "none" ? null : coverMeta(cover) }); await saveCoverImage(m.id, cover, own); }
      if (picks[0] && !picks[0].s.startsWith("mine:")) m.paper = picks[0].s;
      m.openView = openView || undefined;
      m.updated = Date.now();
      if (libId) {
        // se queda en la biblioteca: solo se actualiza la tarjeta
        const t = pdfjsLib.getDocument({ ...DOC_OPTS, data: bytes.slice() });
        const pdfNew = await t.promise;
        m.pages = pdfNew.numPages;
        m.thumb = await renderThumb(await pdfNew.getPage(1), 300);
        await t.destroy(); libTask?.destroy();
        await refreshAutoAccent(m);
        await store.putDoc(m);
        busy(false); await renderLibrary(); toast("Listo");
        return;
      }
      await store.putDoc(m);
      await loadPdf(new Uint8Array(await (await store.getFile(m.id)).arrayBuffer()), 1);
      busy(false); toast("Listo");
    } catch (e) { console.error(e); busy(false); toast("No se pudo: " + e.message, 4000); }
  }
}

/** Portada completa: fondo (color, diseño de Lin o imagen propia), adornos y, en las de color, el nombre. */
async function drawCover(g, W, H, cover, own, text) {
  // margen: un marco del color elegido alrededor; la imagen, el color y los adornos quedan adentro
  const m = coverMargin(cover, W, H);
  if (m) { g.fillStyle = cover.marginColor || "#FFFFFF"; g.fillRect(0, 0, W, H); g.save(); g.translate(m, m); }
  const iw = W - 2 * m, ih = H - 2 * m;
  if (cover.kind === "own" && own) await drawOwn(g, iw, ih, { file: own.file, isPdf: false });
  else if (cover.kind === "lin") {
    const blob = await (await fetch(cover.design.url)).blob();
    await drawOwn(g, iw, ih, { file: blob, isPdf: /pdf/i.test(blob.type) || /\.pdf$/i.test(cover.design.url) });
  } else { g.fillStyle = cover.color.bg; g.fillRect(0, 0, iw, ih); }
  if (m) g.restore();
  await drawCoverTop(g, W, H, cover, text);
}
// el margen se mide sobre el lado corto, así queda parejo en tapas verticales y apaisadas
const coverMargin = (cover, W, H) => cover?.margin ? Math.round(Math.min(W, H) * cover.margin) : 0;
/** Lo que va encima del fondo de la portada: adornos, recuadro, nombre y estrella. */
async function drawCoverTop(g, W, H, cover, text) {
  const onColor = cover.kind === "color", list = decoList(cover);
  { const m = coverMargin(cover, W, H);
    g.save(); if (m) { g.beginPath(); g.rect(m, m, W - 2 * m, H - 2 * m); g.clip(); }
    for (const d of list) drawDeco(g, W, H, d.k, d.color || (onColor ? cover.color.ink : "#FFFFFF"), d.color ? 0.9 : onColor ? 0.16 : 0.85, d.fade);
    g.restore(); }
  const font = cover.font;
  const sk = { starColor: cover.starColor, starFade: cover.starFade, noStar: cover.noStar, titleColor: cover.titleColor, titleScale: cover.titleScale || 1,
    tx: cover.tx, ty: cover.ty, noBox: !!cover.noBox };
  titleBoxes.delete(cover);
  if (cover.back) { // contratapa: sin nombre; la estrella solo si se eligió
    if (cover.starOn) {
      g.save(); g.globalAlpha = 1 - (cover.starFade || 0);
      g.fillStyle = cover.starColor || (onColor ? cover.color.ink : "#FFFFFF");
      star(g, W / 2, H * 0.62, 46 * W / 1240); g.restore();
    }
    await drawCoverStickers(g, W, H, cover.stickers); return;
  }
  if (onColor) {
    // con un color elegido para el recuadro se dibuja siempre; si no, solo cuando hay adornos (para que se lea)
    const fade = cover.boxFade || 0;
    const tx = cover.title === false ? "" : text; // sin título: queda la estrella sola (si está)
    const tb = cover.box ? await drawCoverTitle(g, W, H, { bg: cover.box, ink: inkFor(cover.box), solid: true, starInk: cover.color.ink, fade, ...sk }, "con", tx, font)
      : await drawCoverTitle(g, W, H, { ...cover.color, fade, ...sk }, list.length ? "con" : "Liso", tx, font);
    if (tb) titleBoxes.set(cover, tb);
  } else if (cover.title !== false && text) { // sobre imagen: con recuadro para que se lea (se puede quitar)
    const tb = await drawCoverTitle(g, W, H, { ...(cover.color || COVER_COLORS[0]), fade: cover.boxFade || 0, ...sk }, "con", text, font);
    if (tb) titleBoxes.set(cover, tb);
  }
  await drawCoverStickers(g, W, H, cover.stickers);
}
/* stickers de la portada: { src, x, y (centro, de 0 a 1), w (ancho, de 0 a 1), rot (grados) } */
const stickerImgs = new Map();
/* quita el fondo o el borde blanco de un sticker: lo blanco que toca el borde de la imagen o lo
   transparente se vuelve transparente, con el canto suavizado. Devuelve null si no había blanco. */
async function stripWhite(src) {
  let img; try { img = await stickerImg(src); } catch { return null; }
  const W = img.naturalWidth || img.width, H = img.naturalHeight || img.height;
  if (!W || !H) return null;
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(img, 0, 0);
  const id = g.getImageData(0, 0, W, H), d = id.data, N = W * H;
  const white = i => d[i * 4 + 3] > 10 && Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) > 226;
  const clear = i => d[i * 4 + 3] <= 10;
  const seen = new Uint8Array(N), q = new Int32Array(N); let h = 0, t = 0;
  const push = i => { if (!seen[i] && white(i)) { seen[i] = 1; q[t++] = i; } };
  for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); }
  for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
  // también lo blanco pegado a lo transparente (el borde de los stickers ya recortados)
  for (let i = 0; i < N; i++) if (clear(i)) { const x = i % W; if (x > 0) push(i - 1); if (x < W - 1) push(i + 1); if (i >= W) push(i - W); if (i < N - W) push(i + W); }
  if (!t) return null;
  while (h < t) {
    const i = q[h++], x = i % W;
    if (x > 0) push(i - 1); if (x < W - 1) push(i + 1); if (i >= W) push(i - W); if (i < N - W) push(i + W);
  }
  if (t < N * 0.005) return null;
  for (let k = 0; k < t; k++) d[q[k] * 4 + 3] = 0;
  // canto suave: lo casi blanco que quedó al lado de lo quitado se aclara un poco
  for (let i = 0; i < N; i++) {
    if (seen[i] || clear(i)) continue;
    const x = i % W, nb = (x > 0 && seen[i - 1]) || (x < W - 1 && seen[i + 1]) || (i >= W && seen[i - W]) || (i < N - W && seen[i + W]);
    if (!nb) continue;
    const m = Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
    if (m > 180) d[i * 4 + 3] = Math.round(d[i * 4 + 3] * Math.max(0.25, (255 - m) / 75));
  }
  g.putImageData(id, 0, 0);
  // se recorta a lo que quedó
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return null;
  const o = document.createElement("canvas"); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1;
  o.getContext("2d").drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
  return o.toDataURL("image/png");
}
function stickerImg(src) {
  if (!stickerImgs.has(src)) stickerImgs.set(src, new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; }));
  return stickerImgs.get(src);
}
async function drawCoverStickers(g, W, H, list) {
  for (const s of list || []) {
    let img; try { img = await stickerImg(s.src); } catch { continue; }
    const w = s.w * W, h = w * img.height / img.width;
    g.save(); g.translate(s.x * W, s.y * H); g.rotate((s.rot || 0) * Math.PI / 180); if (s.fh || s.fv) g.scale(s.fh ? -1 : 1, s.fv ? -1 : 1);
    g.drawImage(img, -w / 2, -h / 2, w, h); g.restore();
  }
}
function drawDeco(g, W, H, deco, color, alpha, fade = 0) {
  const u = W / 1240; // escala respecto de la hoja grande
  const keep = 1 - Math.min(Math.max(fade || 0, 0), 1); // transparencia elegida (0 = como viene)
  g.save(); g.globalAlpha = alpha * keep; g.fillStyle = color; g.strokeStyle = color;
  if (deco === "Rayas") {
    g.globalAlpha = Math.min(alpha, 0.6) * keep;
    g.lineWidth = 34 * u;
    for (let x = -H; x < W + H; x += 110 * u) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + H, H); g.stroke(); }
  } else if (deco === "Lunares") {
    const s = 120 * u;
    for (let y = s / 2, row = 0; y < H + s; y += s, row++)
      for (let x = (row % 2 ? s : s / 2); x < W + s; x += s) { g.beginPath(); g.arc(x, y, 16 * u, 0, Math.PI * 2); g.fill(); }
  } else if (deco === "Estrellas") {
    let seed = 7; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
    for (let i = 0; i < 46; i++) star(g, rnd() * W, rnd() * H, (14 + rnd() * 30) * u);
  } else if (deco === "Marco") {
    g.globalAlpha = Math.max(alpha, 0.55) * keep; g.lineWidth = 6 * u; const m = 70 * u;
    g.strokeRect(m, m, W - 2 * m, H - 2 * m); g.lineWidth = 2 * u; g.strokeRect(m + 22 * u, m + 22 * u, W - 2 * m - 44 * u, H - 2 * m - 44 * u);
  }
  g.restore();
}
async function drawCoverTitle(g, W, H, color, deco, text, fontName) {
  const u = W / 1240;
  const f = FONTS.find(x => x.name === fontName) || FONTS[0], css = sz => f.css.replace("{s}", sz);
  await document.fonts.load(css(96)).catch(() => {});
  g.fillStyle = color.titleColor || color.ink; g.textAlign = "center"; g.textBaseline = "middle";
  const ts = color.titleScale || 1;
  let size = 112 * u * ts; g.font = css(size);
  let lines = wrapText(g, text, W - 260 * u);
  while ((lines.length > 4 || Math.max(...lines.map(l => g.measureText(l).width)) > W - 200 * u) && size > 60 * u * Math.min(1, ts)) { size -= 8 * u; g.font = css(size); lines = wrapText(g, text, W - 260 * u); }
  if (!text) lines = [];
  // el nombre (con su recuadro y la estrella) se puede mover: tx, ty es su centro en la tapa
  const cx = W * (color.tx ?? 0.5), cy = H * (color.ty ?? 0.42);
  const lh = size * 1.18, y0 = cy - (Math.max(1, lines.length) - 1) * lh / 2;
  const tw = (lines.length ? Math.max(...lines.map(l => g.measureText(l).width)) : 0) + 90 * u, th = lines.length * lh + 50 * u;
  if (deco !== "Liso" && !color.noBox && lines.length) { // fondo suave detrás del nombre para que se lea
    g.save(); g.globalAlpha = (color.solid ? 1 : 0.9) * (1 - (color.fade || 0)); g.fillStyle = color.bg; roundRect(g, cx - tw / 2, y0 - lh / 2 - 25 * u, tw, th, 28 * u); g.fill(); g.restore();
  }
  lines.forEach((l, i) => g.fillText(l, cx, y0 + i * lh));
  const sy = lines.length ? y0 + lines.length * lh + 70 * u : cy;
  // dónde quedó, para poder tocarlo y arrastrarlo en la portada en grande
  const box = { x0: (cx - Math.max(tw, 120 * u) / 2) / W, x1: (cx + Math.max(tw, 120 * u) / 2) / W, y0: (y0 - lh / 2 - 25 * u) / H, y1: (color.noStar ? y0 - lh / 2 - 25 * u + th : sy + 50 * u) / H };
  if (color.noStar) return box;
  g.save(); g.globalAlpha = 1 - (color.starFade || 0);
  g.fillStyle = color.starColor || color.starInk || color.ink; // la estrella va sobre el fondo, no sobre el recuadro
  star(g, cx, sy, 46 * u);
  g.restore();
  return box;
}
// dónde quedó el nombre en cada portada dibujada (para tocarlo y moverlo en la portada en grande)
const titleBoxes = new WeakMap();
/* destello de cuatro puntas: más alto que ancho y con los lados curvos hacia adentro, para que no se vea aplastado */
let starPath = null;
/** La estrella del logo, exacta (la misma del ícono): r es la mitad del alto. */
function star(g, cx, cy, r) {
  starPath ??= new Path2D(ESTRELLA_D);
  const k = 2.2 * r / ESTRELLA_H;
  g.save(); g.translate(cx, cy); g.scale(k, k); g.translate(-ESTRELLA_CX, -ESTRELLA_CY); g.fill(starPath); g.restore();
}
function roundRect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
/** Imagen o primera página de un PDF, llenando la hoja (recorta lo que sobra). */
async function drawOwn(g, W, H, own) {
  g.fillStyle = "#fff"; g.fillRect(0, 0, W, H);
  let src, sw, sh, task;
  if (own.isPdf) {
    task = pdfjsLib.getDocument({ ...DOC_OPTS, data: new Uint8Array(await own.file.arrayBuffer()) });
    const pdf = await task.promise, page = await pdf.getPage(1);
    const vp1 = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: Math.max(W / vp1.width, H / vp1.height) });
    src = document.createElement("canvas"); src.width = Math.ceil(vp.width); src.height = Math.ceil(vp.height);
    const sg = src.getContext("2d"); sg.fillStyle = "#fff"; sg.fillRect(0, 0, src.width, src.height);
    await page.render({ canvasContext: sg, canvas: src, viewport: vp }).promise;
    sw = src.width; sh = src.height;
  } else {
    src = await createImageBitmap(own.file); sw = src.width; sh = src.height;
  }
  const s = Math.max(W / sw, H / sh), w = sw * s, h = sh * s;
  g.drawImage(src, (W - w) / 2, (H - h) / 2, w, h);
  src.close?.(); task?.destroy();
}
/** Dibuja la portada final (A4, 1240×1754 px) y la devuelve como JPG. */
async function coverJpg(cover, own, text, size = null) {
  const W = 1240, H = size ? Math.round(W * size[1] / size[0]) : 1754;
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d");
  await drawCover(g, W, H, cover, own, text);
  const blob = await new Promise(r => c.toBlob(r, "image/jpeg", 0.9));
  return new Uint8Array(await blob.arrayBuffer());
}
function wrapText(g, text, max) {
  // con Enter en el nombre, cada renglón va aparte (y si no entra, se parte igual)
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
$("#newShelfBtn").onclick = async () => { const sh = await newShelf(); if (sh) { await renderLibrary(); toast(`Lista "${sh.name}". Toca ⋯ en un cuaderno para guardarlo ahí`, 3600); } };
/* la compra de la agenda va al formulario de personalización; solo en la web y en la app de Windows */
const showShop = !globalThis.Capacitor?.isNativePlatform?.() && !LITE;
if (LITE) { const h = document.querySelector(".lib-hero h1"); if (h) h.textContent = "Cuaderno Lite";
  $("#backBtn")?.setAttribute("aria-label", "Volver al inicio"); $("#searchInput")?.setAttribute("placeholder", "Buscar en el PDF");
  const eh = document.querySelector("#emptyShelf h2"); if (eh) eh.textContent = "Todavía no abriste tu agenda"; $("#insertBtn")?.setAttribute("aria-label", "Agregar hojas o un sticker"); }
if (!showShop) $("#wantAgenda")?.remove();
$("#libMenuBtn").onclick = () => openSheet("Opciones", [
  group("Apariencia",
    menuItem("i-star", "Tema automático", () => setTheme(null), { on: !document.documentElement.dataset.theme }),
    menuItem("i-star", "Tema claro", () => setTheme("light"), { on: document.documentElement.dataset.theme === "light" }),
    menuItem("i-star", "Tema oscuro", () => setTheme("dark"), { on: document.documentElement.dataset.theme === "dark" }),
    menuItem("i-palette", "Color de la interfaz", () => openColorDialog(), { sub: LITE ? "El de la app. Cada uno puede tener el suyo" : "El de la app. Cada cuaderno puede tener el suyo" }),
    menuItem("i-type", "Mis letras", () => myFontsSheet(), { sub: "Las tipografías que subiste: verlas y borrarlas" })),
  group("Pantalla",
    nativeOrient() ? menuItem("i-v-girar", "Biblioteca siempre en vertical", async () => {
      R.libVertical = !R.libVertical; await store.setPref("libVertical", R.libVertical); curOrient = null; applyOrientation(null);
      toast(R.libVertical ? "Al salir de un cuaderno, la app vuelve a vertical" : "La biblioteca gira con el celu");
    }, { on: R.libVertical, sub: R.libVertical ? "Prendida: al salir de un cuaderno vuelve a vertical" : "Apagada" }) : null,
    menuItem("i-v-revista", "Girar a horizontal en Revista o libro", async () => {
      R.girarRevista = !R.girarRevista; await store.setPref("girarRevista", R.girarRevista);
      toast(R.girarRevista ? "Revista o libro se pone horizontal sola" : "Revista o libro ya no gira sola");
    }, { on: R.girarRevista, sub: R.girarRevista ? "Prendida: en esa vista la pantalla se acuesta sola" : "Apagada" })),
  syncMenu(),
  group("Herramientas",
    menuItem("i-tag", "Etiquetas", () => tagsSheet(), { sub: "Crea o borra las etiquetas de colores" }),
    menuItem("i-file", "Mis marcas de agua", () => marksSheet(), { sub: "Escribe tu marca o sube tu logo" }),
    menuItem("i-file", "Marca de agua a un PDF", () => watermarkTool(), { sub: "Eliges un PDF, le pones tu marca y lo descargas. No se suma a tu biblioteca" }),
    menuItem("i-scan", "Escanear documentos", () => { closeSheet(); openScan(); }, { sub: "Fotos de papeles que se guardan como PDF" }),
    menuItem("i-qr", "Código QR", () => qrMenu(), { sub: "Crear uno o leerlo con la cámara o de una foto" }),
    menuItem("i-down", "Comprimir un PDF", () => compressTool(), { sub: "Eliges un PDF y lo descargas más liviano. No se suma a tu biblioteca" }),
    menuItem("i-book", "Unir PDFs", () => mergeTool(), { sub: "Eliges varios PDF y los descargas en uno solo. No se suma a tu biblioteca" })),
  group("Copia de seguridad",
    menuItem("i-down", "Hacer una copia", () => makeBackup(), { sub: `${cap(LITE ? (libPlural() ? libWord() : "tu agenda") : "todos tus cuadernos")} en un archivo, para guardarlo en Drive` }),
    menuItem("i-up", "Recuperar una copia", () => { closeSheet(); $("#backupInput").click(); }, { sub: LITE ? "Suma lo que tenga un archivo de copia" : "Suma los cuadernos de un archivo de copia" })),
  group("Sobre la app",
    el("p", { class: "muted", text: (LITE ? "Cuaderno Lite, hecho por Lin · Papelería Digital. Funciona sin internet y guarda todo en tu dispositivo." : "Cuaderno Todo en Uno, hecho por Lin · Papelería Digital. Funciona sin internet y guarda todo en tu dispositivo (y en tu Google Drive, si lo conectas).") + " Usa PDF.js (Mozilla) y pdf-lib, de código abierto." }),
    el("p", { class: "muted" },
      el("a", { href: "https://linpapeleria.github.io/Web-App/privacidad.html", target: "_blank", rel: "noopener" }, "Política de privacidad"), " · ",
      el("a", { href: "https://linpapeleria.github.io/Web-App/condiciones.html", target: "_blank", rel: "noopener" }, "Condiciones del servicio")),
    window.APP_BUILD ? el("p", { class: "muted small-hint app-build", text: "Versión de la app: " + window.APP_BUILD }) : null),
]);
/* ---------- Google Drive ---------- */
function syncMenu() {
  if (!sync.available()) return group("Google Drive",
    el("p", { class: "muted", text: `Por ahora la sincronización funciona en la versión web: abre linpapeleria.github.io/Web-App/lector/${LITE ? "?lite" : ""} en tu navegador.` }));
  if (!sync.connected()) return group("Google Drive",
    menuItem("i-cloud", "Usar en todos mis dispositivos", () => syncIntro(), { sub: `Guarda ${libWord()} en tu Google Drive` }));
  const last = sync.status.last ? ` · última vez ${fmtDate(sync.status.last)}` : "";
  return group("Google Drive",
    menuItem("i-cloud", "Sincronizar ahora", () => syncNow(), { sub: (sync.status.email || "Conectada") + last }),
    menuItem("i-close", "Dejar de sincronizar", async () => {
      if (await confirmBox("¿Dejar de sincronizar?", `${cap(libWord())} sigue${libPlural() ? "n" : ""} en este dispositivo y en tu Google Drive. Solo deja${libPlural() ? "n" : ""} de actualizarse entre dispositivos.`, "Dejar de sincronizar")) {
        await sync.disconnect(); renderLibrary(); toast("Listo, ya no se sincroniza");
      }
    }, { sub: LITE ? "No se borra nada" : "Tus cuadernos no se borran" }));
}
function syncIntro() {
  openSheet("Tu agenda en todos tus dispositivos", [
    el("p", { text: `Entra con tu cuenta de Google y ${libWord()} se guarda${libPlural() ? "n" : ""} en TU Google Drive, en una carpeta llamada "Cuaderno Todo en Uno". Después entras con la misma cuenta en el celular, la tablet o la compu y ${libPlural() ? "los" : "la"} encuentras ahí.` }),
    el("p", { class: "muted", text: "Lin no ve lo que escribes: va directo de tu dispositivo a tu Drive. La app solo puede ver los archivos que ella misma crea, nada más de tu Drive." }),
    el("p", { class: "muted", text: "Si escribes en dos dispositivos sin internet, al volver la conexión te pregunto cuál versión quieres conservar." }),
    el("div", { class: "row end", style: "margin-top:14px" }, el("button", { class: "btn", onclick: () => { closeSheet(); syncConnect(); } }, icon("i-cloud"), "Entrar con Google")),
  ]);
}
async function syncConnect() {
  try {
    await sync.connect();
    renderLibrary();
    if (sync.status.state === "idle") toast(`¡Listo! ${cap(libWord())} ya está${libPlural() ? "n" : ""} en tu Google Drive ✓`, 3500);
  } catch (e) { console.error(e); toast("No se pudo conectar: " + e.message, 4500); }
}
function syncNow() {
  const st = sync.status.state;
  if (st === "auth") return syncConnect();
  if (st === "error") toast("La última vez falló: " + sync.status.text, 4000);
  sync.syncAll();
}
const SYNC_LABEL = { idle: "Al día", syncing: "Sincronizando…", auth: "Toca para sincronizar", offline: "Sin internet", error: "No se pudo sincronizar" };
function showSyncState(st) {
  const pill = $("#syncPill");
  pill.hidden = st.state === "off";
  pill.className = "sync-pill " + ({ idle: "ok", syncing: "syncing", auth: "warn", error: "warn" }[st.state] || "");
  $("#syncText").textContent = st.state === "syncing" && st.text ? st.text : SYNC_LABEL[st.state] || "";
  pill.title = st.state === "idle" && st.last ? "Última sincronización: " + fmtDate(st.last) : (st.text || "");
  if (!$("#busy").hidden && st.state === "syncing" && st.text) $("#busyText").textContent = st.text;
}
$("#syncPill").onclick = () => syncNow();
function askConflict(d, remote) {
  const f = t => new Date(t).toLocaleString("es", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const wasBusy = !$("#busy").hidden; busy(false);
  return new Promise(resolve => {
    let done = false;
    const pick = v => { if (done) return; done = true; closeSheet(); if (wasBusy) busy(true); resolve(v); };
    openSheet("Este cuaderno cambió en dos lugares", el("div", { class: "conflict" },
      el("p", { text: `"${d.name}" tiene cambios en este dispositivo (${f(d.updated)}) y también en otro dispositivo, guardados en tu Drive (${f(remote.updated)}).` }),
      el("p", { class: "muted", text: "Elige qué hago. Si no estás segura, guarda las dos: no se pierde nada." }),
      el("div", { class: "opts" },
        el("button", { class: "btn", onclick: () => pick("both") }, "Guardar las dos"),
        el("button", { class: "btn ghost", onclick: () => pick("local") }, "Quedarme con la de este dispositivo"),
        el("button", { class: "btn ghost", onclick: () => pick("drive") }, "Quedarme con la de Drive"))),
      () => pick("later"));
  });
}
sync.init({
  onState: showSyncState,
  onChange: () => { if (!$("#library").hidden) renderLibrary(); },
  openId: () => R.meta?.id || null,
  onSyncInfo: (id, s, patch = {}) => {
    if (R.meta?.id !== id) return;
    Object.assign(R.meta, patch);
    if (s) R.meta.sync = s; else delete R.meta.sync;
  },
  askConflict,
});
window.addEventListener("online", () => sync.syncAll());
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && !$("#library").hidden) sync.syncAll(); });
// mientras escribe: cada 5 minutos sube lo guardado del cuaderno abierto
setInterval(() => { if (R.meta && sync.connected() && !R.dirty) sync.syncAll(R.meta.id); }, 5 * 60 * 1000);

async function makeBackup() {
  closeSheet();
  busy(true, "Armando tu copia…");
  try {
    const { blob, count } = await createBackup((i, n) => { $("#busyText").textContent = `Copiando cuaderno ${i} de ${n}…`; });
    busy(false);
    if (!count) { toast(LITE ? "Todavía no hay nada para copiar" : "Todavía no hay cuadernos para copiar"); return; }
    const d = new Date(), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    downloadBlob(blob, `Copia Cuaderno Todo en Uno ${day}.zip`);
    await store.setPref("lastBackup", Date.now());
    toast(LITE ? "Copia lista. Guárdala en tu Drive." : count === 1 ? "Copia lista con 1 cuaderno. Guárdala en tu Drive." : `Copia lista con ${count} cuadernos. Guárdala en tu Drive.`, 4000);
  } catch (e) { busy(false); toast("No se pudo hacer la copia: " + e.message, 4000); }
}
$("#backupInput").onchange = async e => {
  const f = e.target.files?.[0]; e.target.value = "";
  if (!f) return;
  busy(true, "Recuperando tu copia…");
  try {
    const { added, skipped, fontsAdded } = await restoreBackup(f, (i, n) => { $("#busyText").textContent = `Recuperando cuaderno ${i} de ${n}…`; });
    if (fontsAdded) await loadMyFonts().catch(() => {});
    busy(false); await renderLibrary();
    toast(LITE ? (added ? `Listo: se sumaron ${added === 1 ? "1 archivo" : added + " archivos"}${skipped ? ` (${skipped} ya estaban)` : ""}.` : "Eso ya estaba en este dispositivo.") : added ? `Listo: ${added === 1 ? "se sumó 1 cuaderno" : `se sumaron ${added} cuadernos`}${skipped ? ` (${skipped} ya estaban)` : ""}.` : "Esos cuadernos ya estaban en este dispositivo.", 4000);
  } catch (err) { busy(false); toast("No pude recuperar la copia: " + err.message, 4500); }
};
async function openColorDialog() {
  const back = () => { if (R.meta && !$("#reader").hidden) applyDocAccent(R.meta); };
  colorDialog({ openSheet, closeSheet, el, toast }, await store.getPref("accent", null), async c => { await store.setPref("accent", c); back(); }, async () => { applyAccent(await globalAccent()); back(); });
}

/* ---------- color de la interfaz por cuaderno ----------
   Cada cuaderno puede usar el color de la app, uno propio o "Automático": el color que más se ve en su portada. */
const globalAccent = () => store.getPref("accent", null);
const docAccentOf = m => !m?.accent ? null : m.accent === "auto" ? (m.autoAccent || null) : m.accent;
async function applyDocAccent(m) { applyAccent(docAccentOf(m) || await globalAccent()); }
/** Color que más se ve en una imagen (sin blancos, negros ni grises). null si no hay uno claro. */
async function dominantColor(src) {
  const img = new Image(); img.src = src; await img.decode();
  const W = 64, H = Math.max(1, Math.round(img.height * W / img.width));
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(img, 0, 0, W, H);
  const d = g.getImageData(0, 0, W, H).data;
  const bins = Array.from({ length: 36 }, () => ({ w: 0, r: 0, g: 0, b: 0 }));
  let total = 0;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], gg = d[i + 1], b = d[i + 2];
    const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), l = (mx + mn) / 510;
    if (mx === mn) continue;
    const s = (mx - mn) / 255 / (1 - Math.abs(2 * l - 1));
    if (s < .2 || l < .12 || l > .93) continue;
    let h = mx === r ? ((gg - b) / (mx - mn)) % 6 : mx === gg ? (b - r) / (mx - mn) + 2 : (r - gg) / (mx - mn) + 4;
    h = (h * 60 + 360) % 360;
    const w = s * (1 - Math.abs(l - .5));
    const bin = bins[Math.floor(h / 10) % 36];
    bin.w += w; bin.r += r * w; bin.g += gg * w; bin.b += b * w; total += w;
  }
  // el tono ganador junto a sus vecinos, para que no se parta un mismo color en dos
  let best = -1, bw = 0;
  bins.forEach((x, i) => { const v = x.w + .5 * (bins[(i + 35) % 36].w + bins[(i + 1) % 36].w); if (v > bw) { bw = v; best = i; } });
  if (best < 0 || total < W * H * .012) return null;
  const x = bins[best];
  if (!x.w) return null;
  return "#" + [x.r, x.g, x.b].map(v => Math.round(v / x.w).toString(16).padStart(2, "0")).join("").toUpperCase();
}
async function refreshAutoAccent(m) {
  if (m?.accent !== "auto") return;
  let src = m.thumb;
  if (!src && R.meta?.id === m.id && R.pdf) src = await renderThumb(await R.pdf.getPage(1), 300).catch(() => null);
  m.autoAccent = src ? await dominantColor(src).catch(() => null) : null;
}
function docColorSheet(m = R.meta) {
  if (!m) return;
  const open = () => R.meta?.id === m.id && !$("#reader").hidden;
  let mode = !m.accent ? "" : m.accent === "auto" ? "auto" : "propio", saved = false;
  const cw = colorWheel(el, { value: m.accent && m.accent !== "auto" ? m.accent : (m.autoAccent || "#9A72B5"), presets: ACCENT_PRESETS, minBright: .15, onChange: c => applyAccent(c) });
  const wheelBox = el("div", { hidden: mode !== "propio" }, cw.node);
  const note = el("p", { class: "muted small-hint" });
  const swatch = el("span", { class: "auto-swatch" });
  const autoRow = el("div", { class: "row auto-row", hidden: mode !== "auto" }, swatch, note);
  let auto = m.autoAccent || null;
  const paintAuto = () => {
    swatch.style.background = auto || "transparent"; swatch.hidden = !auto;
    note.textContent = auto ? "Sale del color que más se ve en la portada." : "No encontré un color fuerte en la portada: se usa el de la app.";
  };
  const chips = el("div", { class: "chips" });
  const pick = async k => {
    mode = k;
    chips.querySelectorAll(".chip").forEach(c => c.setAttribute("aria-pressed", String(c.dataset.k === k)));
    wheelBox.hidden = k !== "propio"; autoRow.hidden = k !== "auto";
    if (k === "auto") {
      const tmp = { ...m, accent: "auto" }; await refreshAutoAccent(tmp); auto = tmp.autoAccent; paintAuto();
      applyAccent(auto || await globalAccent());
    } else if (k === "propio") applyAccent(cw.get());
    else applyAccent(await globalAccent());
  };
  chips.append(...[["", "Igual que la app"], ["auto", "Automático"], ["propio", "Elegir color"]].map(([k, t]) =>
    el("button", { class: "chip", "data-k": k, text: t, "aria-pressed": String(k === mode), onclick: () => pick(k) })));
  paintAuto();
  openSheet("Color de la interfaz", [
    el("p", { class: "muted", text: "Para " + thisOf(m) + "." }),
    chips, autoRow, wheelBox,
    el("div", { class: "row end" },
      el("button", { class: "btn ghost small", onclick: () => { closeSheet(); setTimeout(openColorDialog, 250); } }, "Color de la app"),
      el("button", { class: "btn small", onclick: async () => {
        saved = true; closeSheet();
        m.accent = mode === "propio" ? cw.get() : mode || undefined;
        m.autoAccent = mode === "auto" ? auto : undefined;
        await store.putDoc(m);
        if (R.meta?.id === m.id) { R.meta.accent = m.accent; R.meta.autoAccent = m.autoAccent; }
        if (open()) applyDocAccent(m); else applyAccent(await globalAccent());
        toast("Color guardado");
      } }, "Guardar")),
  ], async () => { if (!saved) { if (open()) applyDocAccent(R.meta); else applyAccent(await globalAccent()); } });
}
async function setTheme(t) {
  if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
  await store.setPref("theme", t);
}
// arrastrar y soltar en computadora
document.addEventListener("dragover", e => { if (!$("#library").hidden) e.preventDefault(); });
document.addEventListener("drop", e => {
  if ($("#library").hidden) return;
  e.preventDefault(); const fs = [...(e.dataTransfer?.files || [])]; if (fs.length) importFiles(fs);
});

/* =========================================================
   LECTOR
   ========================================================= */
const R = {
  meta: null, pdf: null, viewer: null, bus: null, link: null, find: null, ui: null,
  abort: null, dirty: false, saving: null, saveTimer: null, tool: "type",
  view: { scroll: 0, spread: 0, scale: "auto", night: false, warm: false, rot: 0, showFields: false },
  toolPrefs: {
    pen: { color: "#2F2A36", size: 2 },
    marker: { color: "#FFF176", size: 14 },
    text: { color: "#2F2A36", size: 14 },
    graffiti: { color: "#D9768F", size: 16, style: "corazon" },
  },
};

const PAPER_BGS = [["", "Blanco"], ["#FBF4E6", "Crema"], ["#FFF8DC", "Amarillo"], ["#FBE9EE", "Rosa"], ["#F1EAF7", "Lila"], ["#E8F2FA", "Celeste"], ["#EAF4E6", "Verde"], ["#2F2A36", "Negro"]];
const LINE_COLS = [["", "Como vienen"], ["#9972B4", "Lila"], ["#E0559A", "Rosa"], ["#5B9BD5", "Celeste"], ["#7FB77E", "Verde"], ["#E8A25C", "Durazno"], ["#8A8A8A", "Gris"], ["#2F2A36", "Negro"], ["#FFFFFF", "Blanco"]];
const ACCENT_COLS = [["", "Como vienen"], ["#6B4D84", "Violeta"], ["#C43A6A", "Frambuesa"], ["#2F6FA8", "Azul"], ["#4D8A4C", "Verde"], ["#C9762B", "Naranja"], ["#2F2A36", "Negro"]];
/** Colores de las hojas nuevas: papel, renglones y detalles de las plantillas. Se recuerdan para la próxima. */
function paperColorsField() {
  const cur = { bg: R.paperBg || "", line: R.paperLine || "", accent: R.paperAccent || "" };
  const row = (key, list, label) => {
    const box = el("div", { class: "tag-colors paper-bgs" });
    const own = el("input", { type: "color", class: "pc-own", "aria-label": label + ": otro color", value: cur[key] && !list.some(([c]) => c === cur[key]) ? cur[key] : "#9972B4" });
    const mark = () => box.querySelectorAll(".tag-color").forEach(b => b.classList.toggle("on", b.dataset.c === cur[key] || (b.dataset.c === "own" && !!cur[key] && !list.some(([c]) => c === cur[key]))));
    const set = v => { cur[key] = v; R["paper" + key[0].toUpperCase() + key.slice(1)] = v; store.setPref("paperColors", { bg: cur.bg, line: cur.line, accent: cur.accent }); mark(); };
    own.oninput = () => set(own.value);
    box.append(...list.map(([c, name]) => el("button", { class: "tag-color" + (c ? "" : " pc-none"), "data-c": c, type: "button",
      style: c ? `background:${c}` : "", "aria-label": label + ": " + name, title: name, onclick: () => set(c) })),
      el("label", { class: "tag-color pc-wheel", "data-c": "own", title: "Otro color", "aria-label": label + ": otro color" }, own));
    mark();
    return el("div", { class: "pc-row" }, el("small", { text: label }), box);
  };
  const node = el("div", { class: "field" }, "Colores de las hojas",
    row("bg", PAPER_BGS, "Papel"), row("line", LINE_COLS, "Renglones y cuadros"), row("accent", ACCENT_COLS, "Títulos de las plantillas"));
  return { node, get: () => (cur.bg || cur.line || cur.accent) ? { ...cur } : null };
}
store.getPref("paperColors", null).then(v => { if (v) { R.paperBg = v.bg || ""; R.paperLine = v.line || ""; R.paperAccent = v.accent || ""; } });
const PEN_COLORS = ["#2F2A36", "#6B4D84", "#9A72B5", "#D9768F", "#C0504D", "#E39A57", "#6E9E6A", "#4F8DBF"];
const MARK_COLORS = ["#FFF176", "#E3D0F0", "#F8C8D4", "#CDEBC5", "#C6E2F5", "#F7D9B5"];

const CHECKS_FIX = 3;
/* ---------- candado con PIN (solo dentro de la app: el archivo no queda cifrado) ---------- */
const unlocked = new Set();
async function pinHash(pin, salt) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(salt + ":" + pin));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
}
/* teclado de caja fuerte: puntitos, un sonido por tecla y el candado que se abre */
let padAudio = null;
function padSound(kind) {
  try {
    padAudio ||= new (window.AudioContext || window.webkitAudioContext)();
    const a = padAudio, t = a.currentTime;
    const tone = (f, start, dur, type = "square", vol = 0.06, f2 = null) => {
      const o = a.createOscillator(), g = a.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t + start); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + start + dur);
      g.gain.setValueAtTime(0.0001, t + start); g.gain.exponentialRampToValueAtTime(vol, t + start + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + start + dur);
      o.connect(g).connect(a.destination); o.start(t + start); o.stop(t + start + dur + 0.02);
    };
    if (kind === "key") tone(2100, 0, 0.07, "square", 0.045);
    else if (kind === "del") tone(1300, 0, 0.06, "square", 0.04);
    else if (kind === "ok") { tone(1600, 0, 0.06); tone(2200, 0.08, 0.08); tone(220, 0.2, 0.22, "triangle", 0.18, 70); tone(900, 0.2, 0.03, "square", 0.08); }
    else if (kind === "bad") { tone(240, 0, 0.14, "square", 0.07); tone(200, 0.18, 0.2, "square", 0.07); }
  } catch {}
}
function padlockSvg() {
  const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24"); svg.classList.add("padlock");
  svg.innerHTML = '<path class="shackle" d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><rect x="5" y="11" width="14" height="10" rx="2.5" fill="currentColor"/><circle cx="12" cy="16" r="1.6" fill="var(--card, #fff)"/>';
  return svg;
}
/* pide un PIN con el teclado. check(pin) dice si sirve; len, si se sabe, lo envía solo al completarlo */
function pinPad({ title, sub, len = 0, check, tries = 5 }) {
  return new Promise(resolve => {
    let pin = "", left = tries, done = false, busyNow = false;
    const lock = padlockSvg();
    const dots = el("div", { class: "pp-dots" });
    const msg = el("div", { class: "pp-sub", text: sub || "" });
    const paint = () => dots.replaceChildren(...Array.from({ length: Math.max(len || 4, pin.length) }, (_, i) => el("i", { class: i < pin.length ? "on" : "" })));
    const finish = v => { if (done) return; done = true; removeEventListener("keydown", onKey); ov.classList.add("out"); setTimeout(() => ov.remove(), 220); resolve(v); };
    const submit = async () => {
      if (busyNow || done) return;
      if (pin.length < 4) { msg.textContent = "Son de 4 a 8 números"; padSound("bad"); box.classList.remove("shake"); void box.offsetWidth; box.classList.add("shake"); return; }
      busyNow = true;
      const ok = await check(pin);
      busyNow = false;
      if (ok) {
        padSound("ok"); navigator.vibrate?.([20, 40, 30]); box.classList.add("open");
        setTimeout(() => finish(pin), 520);
      } else {
        left--; padSound("bad"); navigator.vibrate?.([60, 40, 60]);
        box.classList.remove("shake"); void box.offsetWidth; box.classList.add("shake");
        pin = ""; paint();
        if (left <= 0) { msg.textContent = "Demasiados intentos. Espera un poco y prueba de nuevo."; setTimeout(() => finish(null), 1400); }
        else msg.textContent = typeof ok === "string" ? ok : "Ese PIN no es. Prueba otra vez";
      }
    };
    const press = k => {
      if (done || busyNow) return;
      if (k === "del") { if (pin) { pin = pin.slice(0, -1); padSound("del"); paint(); } return; }
      if (k === "ok") { submit(); return; }
      if (pin.length >= 8) return;
      pin += k; padSound("key"); navigator.vibrate?.(8); paint();
      if (len && pin.length === len) setTimeout(submit, 120);
    };
    const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "del", "0", "ok"].map(k => el("button", {
      class: "pp-key" + (k === "ok" ? " pp-ok" : k === "del" ? " pp-del" : ""), "aria-label": k === "del" ? "Borrar" : k === "ok" ? "Listo" : k,
      onclick: () => press(k) }, k === "del" ? "⌫" : k === "ok" ? icon("i-check") : k));
    const onKey = e => { if (/^\d$/.test(e.key)) press(e.key); else if (e.key === "Backspace") press("del"); else if (e.key === "Enter") press("ok"); else if (e.key === "Escape") finish(null); };
    const box = el("div", { class: "pp-box", role: "dialog", "aria-label": title },
      el("div", { class: "pp-lock" }, lock), el("div", { class: "pp-title", text: title }), msg, dots,
      el("div", { class: "pp-keys" }, ...keys),
      el("button", { class: "btn ghost small pp-cancel", text: "Cancelar", onclick: () => finish(null) }));
    const ov = el("div", { class: "pp-overlay", onclick: e => { if (e.target === ov) finish(null); } }, box);
    paint(); document.body.append(ov); addEventListener("keydown", onKey);
  });
}
async function checkPin(d, title = "Cuaderno con candado") {
  const pin = await pinPad({ title, sub: `Escribe el PIN de "${d.name}"`, len: d.lock.len || 0,
    check: async p => await pinHash(p, d.lock.salt) === d.lock.hash });
  return pin !== null;
}
async function setLock(d) {
  let first = null;
  const a = await pinPad({ title: "Poner candado", sub: "Elige un PIN de 4 a 8 números", check: async p => { first = p; return true; } });
  if (a === null) return;
  const b = await pinPad({ title: "Poner candado", sub: "Escríbelo otra vez", len: first.length,
    check: async p => p === first || "No coincide. Escríbelo otra vez" });
  if (b === null) return;
  const salt = store.newId();
  d.lock = { salt, hash: await pinHash(first, salt), len: first.length };
  await store.putDoc(d); unlocked.delete(d.id); renderLibrary();
  toast("Listo. Este cuaderno pide el PIN para abrirse. Si te olvidas el PIN, no hay forma de recuperarlo.", 5000);
}
async function removeLock(d) {
  if (!await checkPin(d, "Quitar candado")) return;
  delete d.lock; await store.putDoc(d); renderLibrary(); toast("Candado quitado");
}

/* Seguro: si la app se trabó o se cerró mientras abría un cuaderno, la próxima vez se abre en vista continua. */
const OPENING_KEY = "cuaderno-abriendo";
const openingNow = () => { try { return JSON.parse(localStorage.getItem(OPENING_KEY) || "null"); } catch { return null; } };
const markOpening = id => { try { id ? localStorage.setItem(OPENING_KEY, JSON.stringify({ id, t: Date.now() })) : localStorage.removeItem(OPENING_KEY); } catch {} };
async function openDoc(id) {
  const signing = !!R.signNext; R.signNext = false;
  $("#reader").classList.toggle("sign-mode", signing);
  document.querySelector('.tool[data-tool="text"] span')?.replaceChildren(signing ? "Texto" : "Nota");
  document.querySelector('.tool[data-tool="image"] span')?.replaceChildren(signing ? "Logo" : "Imagen");
  const pre = await store.getDoc(id);
  const hung = openingNow()?.id === id;
  if (hung && pre) {
    pre.lastView = "continua"; if (pre.openView && pre.openView !== "continua") pre.openView = "continua";
    await store.putDoc(pre);
    await store.setPref("view", { ...(await store.getPref("view", {})), scroll: 0, spread: 0 });
  }
  if (pre?.lock && !unlocked.has(id)) {
    if (!await checkPin(pre)) return;
    unlocked.add(id);
  }
  // lo antes posible: el navegador lo pide junto al toque
  { const v = { ...R.view, ...(await store.getPref("view", {})), ...(openViewOf(pre?.openView || pre?.lastView) || {}) };
    applyOrientation(pre, v, true); }
  if (pre) applyDocAccent(pre);
  busy(true, `Abriendo ${yourOf(pre)}…`);
  try {
    // antes de abrir, trae la versión más nueva de Drive (si hay internet)
    if (sync.connected() && navigator.onLine) {
      $("#busyText").textContent = "Buscando cambios en tu Drive…";
      await sync.syncAll(id);
      $("#busyText").textContent = `Abriendo ${yourOf(pre)}…`;
    }
    const meta = await store.getDoc(id);
    const blob = await store.getFile(id);
    if (!meta || !blob) throw new Error("No encontré el archivo");
    meta.opened = Date.now();
    await store.putDoc(meta);
    R.meta = meta;
    // regla, guías y márgenes: se prenden en cada cuaderno (los de antes siguen como estaban)
    RULER.on = meta.ruler ?? RULER.globalOn ?? false;
    R.view = { ...R.view, ...(await store.getPref("view", {})), ...(openViewOf(meta.openView || meta.lastView) || {}) };
    if (LITE) { R.view.spread = 0; R.view.warm = false; }
    R.toolPrefs = { ...R.toolPrefs, ...(await store.getPref("tools", {})) };
    // en la lite no están estas opciones del lápiz: quedan apagadas
    if (LITE && R.toolPrefs.pen) Object.assign(R.toolPrefs.pen, { shapes: false, stab: 0, tex: "liso", taper: 0 });
    R.lectura = await store.getPref("lectura", false);
    // opción: Revista o libro abre en modo lectura
    R.bookReads = await store.getPref("bookReads", false);
    if (R.bookReads && R.view.scroll === 3 && R.view.spread === 2) R.lectura = true;
    $("#library").hidden = true; $("#reader").hidden = false;
    $("#docTitle").textContent = meta.name.replace(/\s+/g, " ");
    document.title = meta.name + (LITE ? " · Cuaderno Lite" : " · Cuaderno Todo en Uno");
    if (history.state?.reader !== id) history.pushState({ reader: id }, "");
    let bytes = new Uint8Array(await blob.arrayBuffer());
    if ((meta.checksFixed || 0) < CHECKS_FIX) {
      // una sola vez por cuaderno: las casillas de la agenda toman la forma de su dibujo
      $("#busyText").textContent = "Ajustando las casillas de tu agenda…";
      try {
        const res = await pageOp("repairAgendaChecks", bytes);
        bytes = res.bytes;
        // las casillas de las plantillas, sin el cuadrado blanco encima del color
        const r2 = await pageOp("clearTemplateChecks", bytes);
        bytes = r2.bytes;
        if (res.count || r2.count) { await store.putFile(id, bytes); meta.updated = Date.now(); }
      } catch (e) { console.warn(e); bytes = new Uint8Array(await blob.arrayBuffer()); }
      meta.checksFixed = CHECKS_FIX; await store.putDoc(meta);
    }
    markOpening(id);
    await loadPdf(bytes, meta.lastPage || 1);
    // se borra cuando la app sigue respondiendo un rato después de abrir
    { const t0 = Date.now(); const ok = () => { if (R.meta?.id !== id) return; if (Date.now() - t0 < 4000) requestAnimationFrame(ok); else markOpening(null); }; requestAnimationFrame(ok); }
    if (hung) setTimeout(() => toast("La última vez se trabó al abrirse, así que lo abrí en vista continua", 5000), 800);
    if (meta.accent === "auto" && !meta.autoAccent) { await refreshAutoAccent(meta); applyDocAccent(meta); saveMetaSoon(); }
    if (!meta.secciones) { meta.secciones = await outlineTitles(R.pdf); saveMetaSoon(); }
    // tamaño real de la hoja, para mostrar el cuaderno en la estantería con su tamaño y su forma
    try {
      const v = (await R.pdf.getPage(1)).getViewport({ scale: 1 }), pt = [Math.round(v.width), Math.round(v.height)];
      if (meta.pagePt?.[0] !== pt[0] || meta.pagePt?.[1] !== pt[1]) { meta.pagePt = pt; saveMetaSoon(); }
    } catch {}
    if (R.pendingSeccion) await jumpToSection(R.pendingSeccion);
    // recién importado: se pregunta una vez con qué vista se abre siempre
    pcHint();
    if (R.askOpenView === id) { R.askOpenView = null; setTimeout(() => { if (R.meta?.id === id && $("#sheet").hidden) openViewSheet(meta, { firstTime: true }); }, 600); }
  } catch (e) {
    console.error(e); toast(`No pude abrir ${LITE ? "el archivo" : "el cuaderno"}: ` + e.message, 4000);
    showLibrary();
  } finally { busy(false); }
}

async function loadPdf(bytes, page = 1) {
  teardownViewer();
  frontEds = new Set(); R.canvasFronts = (R.meta?.fronts || []).map(f => ({ ...f }));
  R.abort = new AbortController();
  const container = $("#viewerContainer");
  const viewerDiv = $("#viewer");
  viewerDiv.replaceChildren();
  histReset();
  const bus = new V.EventBus();
  // los botones de la agenda llevan a otra hoja sin cambiar el tamaño elegido (borde a borde, recorte o zoom)
  const link = new V.PDFLinkService({ eventBus: bus, externalLinkTarget: V.LinkTarget.BLANK, ignoreDestinationZoom: true });
  const find = new V.PDFFindController({ eventBus: bus, linkService: link });
  const viewer = new V.PDFViewer({
    container, viewer: viewerDiv, eventBus: bus, linkService: link, findController: find,
    annotationMode: AnnotationMode.ENABLE_FORMS,
    annotationEditorMode: ED.NONE,
    annotationEditorHighlightColors: "amarillo=#FFF176,lila=#E3D0F0,rosa=#F8C8D4,verde=#CDEBC5,celeste=#C6E2F5",
    imageResourcesPath: BASE + "vendor/pdfjs/images/",
    maxCanvasPixels: 2 ** 24,
    enableHighlightFloatingButton: false,
    supportsPinchToZoom: true,
    abortSignal: R.abort.signal,
  });
  link.setViewer(viewer);
  Object.assign(R, { bus, link, find, viewer, ui: null, dirty: false });

  bus.on("annotationeditoruimanager", ({ uiManager }) => {
    R.ui = uiManager;
    // cada acción de lápiz, nota, imagen, firma o resaltado entra al historial común
    const add = uiManager.addCommands.bind(uiManager);
    uiManager.addCommands = params => { add(params); if (!H.busy) pushHist({ k: "ed" }); };
  });
  bus.on("editingstateschanged", ({ details }) => {
    $("#delSelBtn").hidden = true;
    markDirty();
  });
  bus.on("annotationlayerrendered", ({ source }) => { addPhotoSlots(source).catch(e => console.warn(e)); fixFieldLines(source); });
  bus.on("pagerendered", ({ source }) => { try { noteInnerColor(source); } catch {} drawRuler(source.div); drawLayout(source.div); drawFrontCrops(source).catch(e => console.warn(e)); addPhotoSlots(source).catch(e => console.warn(e)); renderAudioChips(source.div, source.id); renderCards(source.div, source.id); renderVideos(source.div, source.id); });
  bus.on("pagesinit", () => {
    applyView();
    viewer.currentPageNumber = Math.min(R.jumpPage || page, viewer.pagesCount);
    R.jumpPage = null;
  });
  for (const ev of ["pagesloaded", "scalechanging", "pagechanging", "rotationchanging", "scrollmodechanged", "spreadmodechanged"])
    bus.on(ev, () => requestAnimationFrame(() => requestAnimationFrame(fitPad)));
  for (const ev of ["pagesinit", "pagesloaded", "scrollmodechanged", "spreadmodechanged"]) bus.on(ev, () => markInnerBack());
  for (const ev of ["pagerendered", "pagechanging", "scalechanging"]) bus.on(ev, () => { if (ZB.on) requestAnimationFrame(zbDraw); });
  // cerrado por detrás: cualquier otro cambio de hoja o de vista lo vuelve a abrir
  for (const ev of ["pagechanging", "scalechanging", "rotationchanging", "scrollmodechanged", "spreadmodechanged"])
    bus.on(ev, () => { if (R.closedBack && !flipping) hideClosedBack(); });
  bus.on("pagechanging", ({ pageNumber }) => {
    $("#pageNum").textContent = pageNumber;
    tourPage(pageNumber);
    // si pasás de hoja mientras lee, sigue leyendo desde esa hoja
    if (reading && !reading.autoTurn && reading.page !== pageNumber && !(bookMode() && spreadOf(pageNumber, R.viewer.pagesCount).includes(reading.page))) reading.jumpToPage?.(pageNumber);
    updateBookmarkBtn();
    highlightThumb(pageNumber);
    if (R.meta) { R.meta.lastPage = pageNumber; saveMetaSoon(); }
  });
  bus.on("updatefindmatchescount", ({ matchesCount }) => showFindCount(matchesCount));
  bus.on("updatefindcontrolstate", ({ state, matchesCount }) => {
    showFindCount(matchesCount);
    if (state === 1) $("#searchCount").textContent = "Sin resultados";
  });

  R.task = pdfjsLib.getDocument({ ...DOC_OPTS, data: bytes });
  const pdf = await R.task.promise;
  R.pdf = pdf;
  R.wideDoc = await isWideDoc(pdf);
  pdf.annotationStorage.onSetModified = () => markDirty();
  viewer.setDocument(pdf);
  link.setDocument(pdf);
  $("#pageCount").textContent = pdf.numPages;
  $("#pageNum").textContent = page;
  if (R.meta.pages !== pdf.numPages) { R.meta.pages = pdf.numPages; saveMetaSoon(); }
  buildSidebar();
  setTool("type");
  applyMode(false);
  setSaveState("Guardado");
}

function teardownViewer() {
  try { R.abort?.abort(); } catch {}
  try { R.viewer?.setDocument(null); } catch {}
  try { R.link?.setDocument(null); } catch {}
  if (R.task) { R.task.destroy(); R.task = null; }
  R.pdf = null; R.wideDoc = false;
  R.viewer = R.ui = null;
  thumbObserver?.disconnect();
}

/* ---------- guardado ---------- */
function setSaveState(t, saving = false) { const s = $("#saveState"); s.textContent = t; s.classList.toggle("saving", saving); }
function markDirty() {
  if (!R.pdf) return;
  R.dirty = true; setSaveState("Sin guardar…", true);
  clearTimeout(R.saveTimer); R.saveTimer = setTimeout(() => saveNow(), 2500);
}
async function saveNow() {
  clearTimeout(R.saveTimer);
  if (R.saving) { await R.saving; }
  if (!R.pdf || !R.dirty) return;
  const pdf = R.pdf, meta = R.meta;
  R.saving = (async () => {
    R.dirty = false; setSaveState("Guardando…", true);
    try {
      R.ui?.commitOrRemove?.();
      const data = await pdf.saveDocument();
      pdf.annotationStorage.resetModified();
      if (R.pdf === pdf) { const fr = allFronts(); if (fr.length || meta.fronts?.length) meta.fronts = fr; }
      await store.putFile(meta.id, data);
      meta.updated = Date.now();
      await store.putDoc(meta);
      if (R.pdf === pdf) setSaveState("Guardado ✓");
    } catch (e) {
      console.error(e); R.dirty = true; setSaveState("No se pudo guardar", true);
      toast("No se pudo guardar: " + e.message, 4000);
    }
  })();
  await R.saving; R.saving = null;
}
let metaTimer;
function saveMetaSoon() { clearTimeout(metaTimer); metaTimer = setTimeout(() => R.meta && store.putDoc(R.meta), 800); }
const container = $("#viewerContainer");
for (const ev of ["input", "change"]) container.addEventListener(ev, () => markDirty(), true);
container.addEventListener("pointerup", () => { if (R.tool !== "type") markDirty(); }, true);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") saveNow(); });
window.addEventListener("pagehide", () => saveNow());

async function closeReader() {
  if (ZB.on) zoomBoxToggle(false);
  hideClosedBack();
  stopReading(); unlocked.clear(); markOpening(null);
  applyOrientation(null);
  await saveNow();
  // portada actualizada
  try {
    if (R.pdf) { const p = await R.pdf.getPage(1); R.meta.thumb = await renderThumb(p, 300); await refreshAutoAccent(R.meta); await store.putDoc(R.meta); }
  } catch {}
  teardownViewer();
  showLibrary();
  sync.syncAll();
}
function showLibrary() {
  closeSearch();
  if ($("#reader").classList.contains("sign-mode")) {
    $("#reader").classList.remove("sign-mode");
    document.querySelector('.tool[data-tool="text"] span')?.replaceChildren("Nota");
    document.querySelector('.tool[data-tool="image"] span')?.replaceChildren("Imagen");
  }
  globalAccent().then(applyAccent);
  $("#reader").hidden = true; $("#library").hidden = false;
  document.title = LITE ? "Cuaderno Lite" : "Cuaderno Todo en Uno";
  R.meta = null;
  renderLibrary();
}
$("#backBtn").onclick = () => { if (history.state?.reader) history.back(); else closeReader(); };
window.addEventListener("popstate", () => {
  if (!$("#sheet").hidden) { if (!sheetGoBack()) closeSheet(); if (R.meta) history.pushState({ reader: R.meta.id }, ""); return; }
  if (typeof reading !== "undefined" && reading) { stopReading(); if (R.meta) history.pushState({ reader: R.meta.id }, ""); return; }
  if (!$("#reader").hidden) closeReader();
});
/* Botón de volver del celu en la app de Android: cierra lo que esté abierto, y si hay un
   cuaderno abierto vuelve a la biblioteca. En la biblioteca deja la app en segundo plano. */
function handleBack() {
  if (!$("#sheet").hidden) { if (!sheetGoBack()) closeSheet(); return true; }
  if (typeof MS !== "undefined" && MS.on) { stopMultiSelect(); return true; }
  if (typeof reading !== "undefined" && reading) { stopReading(); return true; }
  if (!$("#searchBar").hidden) { closeSearch(); return true; }
  if (!$("#reader").hidden) { closeReader(); return true; }
  return false;
}
const CapApp = globalThis.Capacitor?.isNativePlatform?.() ? globalThis.Capacitor.Plugins?.App : null;
if (CapApp?.addListener) CapApp.addListener("backButton", () => { if (!handleBack()) (CapApp.minimizeApp || CapApp.exitApp).call(CapApp); });

/* ---------- modo lectura / modo edición ----------
   Lectura: solo la hoja, sin barras ni herramientas; los links y el deslizar siguen andando.
   Tocar la hoja muestra la barra de arriba un rato, para volver o cambiar de modo. */
let barsTimer = null;
function applyMode(announce = true) {
  const on = !!R.lectura, r = $("#reader");
  r.classList.toggle("lectura", on);
  r.classList.remove("barras");
  const b = $("#modeBtn");
  b.querySelector("use").setAttribute("href", on ? "#i-pen" : "#i-read");
  b.setAttribute("aria-label", on ? "Pasar a modo edición" : "Pasar a modo lectura");
  b.title = on ? "Modo edición" : "Modo lectura";
  if (on) { if (R.tool !== "type") setTool("type"); $("#toolOpts").hidden = true; }
  if (announce) toast(on ? "Modo lectura: toca la hoja para ver la barra" : "Modo edición", 2600);
  requestAnimationFrame(() => { if (R.viewer) applyFitScale(); fitPad(); });
}
/* hoja centrada también en modo edición: se centra en toda la pantalla y solo se deja
   espacio abajo cuando la barra de herramientas taparía la hoja */
function fitPad() {
  const vEl = $("#viewer"); if (!vEl || !R.viewer) return;
  if (R.lectura) { vEl.style.paddingBottom = "0px"; return; }
  let h = 0;
  for (const ch of vEl.children) {
    if (ch.offsetParent === null && getComputedStyle(ch).display === "none") continue;
    const cs = getComputedStyle(ch);
    h += ch.offsetHeight + parseFloat(cs.marginTop) + parseFloat(cs.marginBottom);
  }
  const cr = container.getBoundingClientRect(), dw = $(".dock-wrap")?.getBoundingClientRect();
  const dock = dw && dw.height ? Math.max(0, cr.bottom - dw.top) + 8 : 110;
  const free = container.clientHeight - h;
  const pb = free >= 2 * dock ? 0 : free > dock ? 2 * dock - free : dock;
  vEl.style.paddingBottom = Math.round(pb) + "px";
}
/* al abrir el teclado del celu solo cambia el alto de la pantalla: si se reajusta la hoja, PDF.js
   la vuelve a dibujar, el campo donde se escribe se pierde y el teclado se baja */
let lastW = innerWidth;
const typing = () => { const a = document.activeElement; return !!a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)); };
const keyboardResize = () => { const same = innerWidth === lastW; lastW = innerWidth; return same && typing(); };
addEventListener("resize", () => { if (!typing()) requestAnimationFrame(fitPad); });
$("#zoomInBtn").onclick = () => { zoomBy(1.2); showBars(); };
$("#zoomOutBtn").onclick = () => { zoomBy(1 / 1.2); showBars(); };
$("#modeBtn").onclick = async () => {
  R.lectura = !R.lectura; applyMode();
  await store.setPref("lectura", R.lectura);
};
function showBars() {
  const r = $("#reader"); if (!r.classList.contains("lectura")) return;
  r.classList.add("barras");
  clearTimeout(barsTimer); barsTimer = setTimeout(() => r.classList.remove("barras"), 3500);
}
{ // un toque corto sobre la hoja (no un deslizar ni un link) muestra u oculta la barra
  let t0 = null;
  container.addEventListener("pointerdown", e => { t0 = R.lectura ? { x: e.clientX, y: e.clientY, t: Date.now() } : null; }, true);
  container.addEventListener("pointerup", e => {
    const s = t0; t0 = null;
    if (!s || !R.lectura || Date.now() - s.t > 350 || Math.hypot(e.clientX - s.x, e.clientY - s.y) > 10) return;
    if (e.target.closest?.("a, button, .linkAnnotation, input, textarea, select")) return;
    // en modo lectura los campos no se tocan: si tocas uno, se sale del modo lectura para que puedas escribir
    const pg = e.target.closest?.(".page");
    const w = pg && [...pg.querySelectorAll(".annotationLayer :is(.textWidgetAnnotation,.choiceWidgetAnnotation,.buttonWidgetAnnotation:not(.pushButton))")].find(x => {
      const r = x.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    });
    if (w) {
      R.lectura = false; applyMode(); store.setPref("lectura", false);
      toast("Saliste del modo lectura para escribir", 2500);
      const inp = w.querySelector("input, textarea, select");
      if (inp) setTimeout(() => { if (inp.type === "checkbox" || inp.type === "radio") inp.click(); else inp.focus(); }, 60);
      return;
    }
    const r = $("#reader");
    if (r.classList.contains("barras")) { r.classList.remove("barras"); clearTimeout(barsTimer); } else showBars();
  }, true);
}

/* ---------- pasar hojas como en un libro (vista página por página) ----------
   La hoja se curva desde la esquina y sigue el dedo, como en Play Libros (ver curl.js). */
let flipping = false;
R.flat = LITE; if (!LITE) store.getPref("flatPages", false).then(v => { R.flat = !!v; });
/* cómo pasa la hoja en Revista o libro: se arquea desde el lomo (como una tapa blanda), se enrolla
   desde el borde o se dobla desde la esquina */
// todas las hojas, también la portada y la contratapa, se doblan desde la esquina
const curlOpts = (cover = false) => ({ curve: !!cover, arc: false });
const curlMode = () => !R.flat && R.view.scroll === 3 && (spreadEff() === 0 || spreadEff() === 2) && !matchMedia("(prefers-reduced-motion: reduce)").matches;
/* modo revista o libro: página por página a doble página, con la portada y la contraportada solas
   (en PDF.js, spread 2 deja la primera hoja sola y después 2-3, 4-5…) */
const bookMode = () => R.view.scroll === 3 && spreadEff() === 2;
function spreadOf(p, N) {
  if (p <= 1) return [1];
  const a = p % 2 === 0 ? p : p - 1;
  return a + 1 <= N ? [a, a + 1] : [a];
}
const slide = (node, from, to, ms = 280) => node.animate(
  [{ transform: `translateX(${from}px)` }, { transform: `translateX(${to}px)` }],
  { duration: ms, easing: "cubic-bezier(.45,.05,.55,.95)", fill: "forwards" }).finished.catch(() => {});
/* la hoja derecha pasa hacia la izquierda (o vuelve). Con la portada la revista se abre:
   primero se corre a la derecha y después se da vuelta; con la contraportada se cierra. */
/* Cerrar el cuaderno: con contratapa a la derecha de la última vista, una vuelta más la pasa
   sobre la hoja de al lado y queda el cuaderno cerrado mostrando la contratapa de afuera
   (las dos caras de la contratapa tienen el mismo diseño, así su texto se lee bien). */
/* se cierra en cualquier cuaderno, tenga contratapa o no: en Revista o libro desde la última vista
   (la última hoja a la derecha, o sola a la izquierda si son pares) y en página por página desde la última hoja */
const canCloseBack = () => {
  const v = R.viewer; if (!v || zoomedIn()) return false;
  const N = v.pagesCount; if (N < 3) return false;
  if (bookMode()) return spreadOf(v.currentPageNumber, N).includes(N);
  return curlMode() && v.currentPageNumber === N;
};
function showClosedBack(rect, evenEnd = false) {
  hideClosedBack(true);
  const N = R.viewer.pagesCount, src = pageEl(N); if (!src) return;
  const pv = el("div", { class: "pdfViewer closed-pv" });
  for (const k of ["campos-ocultos", "noche", "calido", "letra-propia"]) if ($("#viewer").classList.contains(k)) pv.classList.add(k);
  pv.append(snapPage(src));
  const box = el("div", { class: "closed-back", style: `left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px` }, pv);
  $("#reader").append(box);
  $("#viewer").style.visibility = "hidden";
  R.closedBack = { box, rect, single: !bookMode(), evenEnd };
}
function hideClosedBack(keepHidden = false) {
  if (!R.closedBack) return;
  R.closedBack.box.remove(); R.closedBack = null;
  if (!keepHidden) $("#viewer").style.visibility = "";
}
async function beginCloseCurl(dir, corner) {
  const v = R.viewer, N = v.pagesCount;
  const back = pageEl(N);
  if (!back) return null;
  // con las hojas pares la última queda sola a la izquierda: la tapa de atrás pasa desde la derecha
  const evenEnd = dir > 0 ? spreadOf(v.currentPageNumber, N).length === 1 : !!R.closedBack?.evenEnd;
  const left = evenEnd ? back : pageEl(N - 1);
  if (!left) return null;
  let W, H, top, spine;
  if (dir > 0) {
    const r1 = back.getBoundingClientRect();
    W = r1.width; H = r1.height; top = r1.top;
    spine = evenEnd ? r1.left + W / 2 : (left.getBoundingClientRect().right + r1.left) / 2;
  } else {
    const r = R.closedBack.rect; W = r.width; H = r.height; top = r.top; spine = r.left + W / 2;
  }
  if (!W) return null;
  flipping = true;
  const right = { left: spine, top, width: W, height: H, right: spine + W, bottom: top + H };
  if (dir < 0) $("#viewer").style.visibility = ""; // al reabrir: con el visor oculto, la copia salía en blanco
  const c = makeCurl({ front: snapFace(back, N), backPage: snapPage(back), under: null, underLeft: evenEnd ? snapFace(left, N) : snapPage(left),
    rect: right, corner, host: $("#reader"), bounds: container.getBoundingClientRect(), spread: true, ...curlOpts(false) });
  const viewer = $("#viewer");
  if (dir < 0) { c.set(c.open); hideClosedBack(true); await slide(c.root, W / 2, 0); }
  else if (evenEnd) await slide(c.root, W / 2, 0); // la última hoja se corre a la izquierda del lomo
  viewer.style.visibility = "hidden";
  const closed = { left: spine - W / 2, top, width: W, height: H };
  return { c, dir, n: v.currentPageNumber, target: v.currentPageNumber, pages: [],
    post: dir > 0 ? () => slide(c.root, 0, W / 2) : evenEnd ? () => slide(c.root, 0, W / 2) : null,
    unslide: dir < 0 || evenEnd ? () => slide(c.root, 0, W / 2) : null,
    closeBack: dir > 0 ? closed : null, reopen: dir < 0, closedRect: closed, evenEnd,
    restore: () => { viewer.style.visibility = ""; } };
}
/* página por página: se cierra como en Revista o libro. La última hoja gira sobre su borde
   izquierdo (por dentro blanca, por fuera la contratapa), cae a la izquierda y el cuaderno
   cerrado vuelve al centro mostrando la contratapa */
async function beginCloseSingle(dir, corner) {
  const v = R.viewer, N = v.pagesCount, back = pageEl(N);
  if (!back) return null;
  const r = dir > 0 ? back.getBoundingClientRect() : R.closedBack.rect;
  if (!r?.width) return null;
  flipping = true;
  const W = r.width;
  const rect = { left: r.left, top: r.top, width: W, height: r.height, right: r.left + W, bottom: r.top + r.height };
  const host = $("#reader"), bounds = container.getBoundingClientRect();
  if (dir < 0) $("#viewer").style.visibility = ""; // al reabrir: con el visor oculto, la copia salía en blanco
  const c = makeCurl({ front: snapFace(back, N), backPage: snapPage(back), under: null, underLeft: null,
    rect, corner, host, bounds, spread: true, ...curlOpts(false) });
  const viewer = $("#viewer");
  viewer.style.visibility = "hidden";
  if (dir < 0) { c.set(c.open); hideClosedBack(true); await slide(c.root, W, 0); }
  const closed = { left: rect.left, top: rect.top, width: W, height: rect.height };
  return { c, dir, n: N, target: N, pages: [], closeBack: dir > 0 ? closed : null, reopen: dir < 0, closedRect: closed,
    post: dir > 0 ? () => slide(c.root, 0, W) : null,
    unslide: dir < 0 ? () => slide(c.root, 0, W) : null,
    restore: () => { viewer.style.visibility = ""; } };
}
async function beginSpreadCurl(dir, corner) {
  const v = R.viewer, N = v.pagesCount, cur = v.currentPageNumber;
  if (R.closedBack) return dir < 0 && !R.closedBack.single ? beginCloseCurl(-1, corner) : null;
  if (dir > 0 && canCloseBack()) return beginCloseCurl(1, corner);
  const now = spreadOf(cur, N);
  const start = dir > 0 ? now[now.length - 1] + 1 : now[0] - 1;
  if (start < 1 || start > N) return null;
  const tgt = spreadOf(start, N);
  const els = now.map(pageEl);
  if (els.some(e => !e)) return null;
  const rs = els.map(e => e.getBoundingClientRect());
  const W = rs[0].width, H = rs[0].height, top = rs[0].top;
  if (!W) return null;
  const spine = rs.length === 2 ? (rs[0].right + rs[1].left) / 2 : rs[0].left + W / 2;
  const right = { left: spine, top, width: W, height: H, right: spine + W, bottom: top + H };
  // cada vista tiene hoja izquierda y derecha; la portada no tiene izquierda y la contraportada no tiene derecha
  const sides = list => list.length === 2 ? [list[0], list[1]] : list[0] === 1 ? [null, 1] : [list[0], null];
  const [curL, curR] = sides(now), [tgtL, tgtR] = sides(tgt);
  const leaf = dir > 0 ? curR : tgtR, backP = dir > 0 ? tgtL : curL;
  if (!leaf || !backP) return null;
  flipping = true;
  for (const p of tgt) if (!(await waitRendered(p, 1500))) { flipping = false; return null; }
  if (v.currentPageNumber !== cur) { flipping = false; return null; }
  const snap = p => p ? snapFace(now.includes(p) ? pageEl(p) : v.getPageView(p - 1).div, p) : null;
  const c = makeCurl({ front: snap(leaf), backPage: snap(backP),
    under: snap(dir > 0 ? tgtR : curR), underLeft: snap(dir > 0 ? curL : tgtL),
    rect: right, corner, host: $("#reader"), bounds: container.getBoundingClientRect(), spread: true,
    ...curlOpts(false) });
  if (dir < 0) c.set(c.open);
  const viewer = $("#viewer");
  viewer.style.visibility = "hidden";
  // una sola hoja a la vista (portada o contraportada): está centrada; se corre a su lado del lomo
  const off0 = now.length === 1 ? (curR ? -W / 2 : W / 2) : 0;
  const off1 = tgt.length === 1 ? (tgtR ? -W / 2 : W / 2) : 0;
  if (off0) await slide(c.root, off0, 0);
  return { c, dir, n: cur, target: tgt[0], pages: tgt,
    post: off1 ? () => slide(c.root, 0, off1) : null,
    unslide: off0 ? () => slide(c.root, 0, off0) : null,
    restore: () => { viewer.style.visibility = ""; } };
}
const zoomedIn = () => container.classList.contains("recorte")
  ? R.viewer?.currentScale > R.fitScale * 1.02
  : container.scrollWidth > container.clientWidth + 4;
const pageEl = n => container.querySelector(`.page[data-page-number="${n}"]`);
/* contratapa, como en un cuaderno de verdad: por dentro es lisa y blanca y no se puede dibujar ni
   escribir; su diseño se ve recién con el cuaderno cerrado. En la vista de corrido (que no se cierra)
   se ve el diseño, pero tampoco se edita. */
const innerBackOn = () => !!R.meta?.backMade && (R.viewer?.pagesCount || 0) >= 3;
// la cara de adentro, dibujada una vez por color y forma de hoja
const innerUrlCache = {};
function innerFaceUrl() {
  const col = R.meta?.innerCol || null, pg = R.meta?.pagePt || [595, 842];
  const key = col + ":" + Math.round(pg[0]) + "x" + Math.round(pg[1]);
  if (!innerUrlCache[key]) {
    const c = document.createElement("canvas"), k = 700 / Math.max(pg[0], pg[1]);
    c.width = Math.round(pg[0] * k); c.height = Math.round(pg[1] * k);
    drawInnerCover(c.getContext("2d"), c.width, c.height, col);
    innerUrlCache[key] = c.toDataURL("image/png");
  }
  return innerUrlCache[key];
}
function markInnerBack() {
  let css = "";
  if (innerBackOn()) {
    const N = R.viewer.pagesCount, white = R.view?.scroll === 3;
    css = `#viewer .page[data-page-number="${N}"]::after{content:"";display:block;position:absolute;inset:0;z-index:90;background:${white ? `#fff url(${innerFaceUrl()}) center/100% 100% no-repeat` : "transparent"};cursor:default}`;
  }
  let st = document.getElementById("innerBackCss");
  if (!st) { st = el("style", { id: "innerBackCss" }); document.head.append(st); }
  if (st.textContent !== css) st.textContent = css;
}
// copia de la contratapa vista por dentro: blanca
function innerSnap(div) {
  const s = snapPage(div);
  s._white = true; s._innerCol = R.meta?.innerCol || null;
  s.append(el("div", { style: `position:absolute;inset:0;background:#fff url(${innerFaceUrl()}) center/100% 100% no-repeat;z-index:90` }));
  return s;
}
// el color de adentro sale del diseño de la contratapa, cuando su hoja se dibuja
function noteInnerColor(pv) {
  if (!innerBackOn() || pv.id !== R.viewer.pagesCount) return;
  const cv = pv.div.querySelector("canvas"); if (!cv) return;
  const col = avgColor(cv);
  if (col && col !== R.meta.innerCol) { R.meta.innerCol = col; store.putDoc(R.meta); markInnerBack(); }
}
// por dentro la contratapa no se dibuja ni se escribe: ninguna herramienta la toma
document.addEventListener("pointerdown", e => {
  if (!R.viewer || !R.tool || R.tool === "type" || !innerBackOn()) return;
  const pg = e.target.closest?.("#viewer .page[data-page-number]");
  if (!pg || +pg.dataset.pageNumber !== R.viewer.pagesCount) return;
  e.preventDefault(); e.stopImmediatePropagation();
  toast("La contratapa por dentro queda lisa, como en un cuaderno de verdad", 2600);
}, true);
const snapFace = (div, n) => innerBackOn() && n === R.viewer.pagesCount ? innerSnap(div) : snapPage(div);
/* espera a que una hoja esté dibujada; si no lo está, la manda a dibujar aunque no esté a la vista
   (en página por página el visor tiene las demás hojas fuera de la pantalla) */
function waitRendered(n, ms = 1500) {
  return new Promise(res => {
    const pv = R.viewer?.getPageView?.(n - 1);
    if (!pv) return res(false);
    if (pv.renderingState === 3 && pv.div.querySelector("canvas")) return res(true);
    let t = 0;
    const on = e => { if (e.pageNumber === n) { R.bus.off("pagerendered", on); clearTimeout(t); requestAnimationFrame(() => res(true)); } };
    t = setTimeout(() => { R.bus.off("pagerendered", on); res(false); }, ms);
    R.bus.on("pagerendered", on);
    try { R.viewer.renderingQueue.renderView(pv); } catch {}
  });
}
/* arma el doblez sin cambiar de hoja todavía (si el visor cambia la hoja mientras el dedo
   está apoyado, deja de recibir el deslizamiento): hacia adelante la hoja actual se levanta
   sobre una copia de la siguiente; hacia atrás la anterior vuelve desde el lomo, encima */
async function beginCurl(dir, corner) {
  if (bookMode()) return beginSpreadCurl(dir, corner);
  if (R.closedBack) return dir < 0 && R.closedBack.single ? beginCloseSingle(-1, corner) : null;
  if (dir > 0 && canCloseBack()) return beginCloseSingle(1, corner);
  const v = R.viewer, n = v.currentPageNumber, target = n + dir;
  if (target < 1 || target > v.pagesCount) return null;
  const pd = pageEl(n), r = pd?.getBoundingClientRect();
  if (!r?.width) return null;
  flipping = true;
  const ok = await waitRendered(target, 900);
  const td = v.getPageView(target - 1)?.div;
  if (!ok || !td || v.currentPageNumber !== n) { flipping = false; return null; }
  const host = $("#reader"), bounds = container.getBoundingClientRect();
  const c = dir > 0
    ? makeCurl({ front: snapFace(pd, n), under: snapFace(td, target), rect: r, corner, host, bounds, ...curlOpts(false) })
    : makeCurl({ front: snapFace(td, target), under: null, rect: r, corner, host, bounds, ...curlOpts(false) });
  if (dir < 0) c.set(c.open);
  return { c, dir, n, target };
}
function endCurl(st, complete, auto) {
  const { c, dir, target } = st;
  if (complete) pageSound();
  const to = (dir > 0) === complete ? c.open : c.C;
  const d = Math.hypot(to[0] - c.F[0], to[1] - c.F[1]);
  // de forma automática, la esquina se levanta en curva (si no, sería un doblez recto)
  const via = auto ? [c.W * 0.25, c.C[1] === 0 ? c.H * 0.32 : c.H * 0.68] : null;
  const ms = auto ? 640 : Math.max(170, Math.min(480, d * 0.8));
  let finished = false;
  const cleanup = () => {
    if (finished) return; finished = true; clearTimeout(guard);
    if (st.closeBack && complete) showClosedBack(st.closeBack, st.evenEnd);
    else if (st.reopen && !complete) showClosedBack(st.closedRect, st.evenEnd);
    else try { st.restore?.(); } catch {}
    requestAnimationFrame(() => requestAnimationFrame(() => { c.remove(); flipping = false; }));
  };
  // si el celu pausa la animación o algo se traba, la hoja no queda a mitad de camino
  const guard = setTimeout(() => {
    if (finished) return;
    if (complete && R.viewer && R.viewer.currentPageNumber !== target && !st.closeBack) R.viewer.currentPageNumber = target;
    cleanup();
  }, ms + 2600);
  c.animate(to, ms, async () => {
    try {
      if (complete && st.post) await st.post();
      if (!complete && st.unslide) await st.unslide();
      if (complete && !st.closeBack && !st.reopen) {
        R.viewer.currentPageNumber = target;
        for (const p of st.pages || [target]) await waitRendered(p, 800);
      }
    } catch (e) { console.error(e); }
    cleanup();
  }, via);
}
/* en la PC, la primera vez: cómo se pasa de hoja y cómo se acerca */
async function pcHint() {
  if (!matchMedia("(hover: hover) and (pointer: fine)").matches || await store.getPref("pcHint", false)) return;
  await store.setPref("pcHint", true);
  setTimeout(() => toast("En la PC: con las flechas del teclado pasas las hojas, y con Ctrl + la ruedita del mouse acercas o alejas.", 7000), 1800);
}
async function turnPage(dir) {
  const v = R.viewer; if (!v || flipping) return;
  if (R.closedBack && dir > 0) return; // cerrado: hacia adelante no hay más
  const n = v.currentPageNumber, target = n + dir;
  const closing = !zoomedIn() && ((dir > 0 && canCloseBack()) || (dir < 0 && R.closedBack));
  if (!closing && (target < 1 || target > v.pagesCount)) return;
  if (bookMode() && !zoomedIn()) {
    const st = await beginSpreadCurl(dir, "bottom");
    if (!st) { flipping = false; dir > 0 ? v.nextPage() : v.previousPage(); return; }
    endCurl(st, true, true); return;
  }
  const go = () => (dir > 0 ? v.nextPage() : v.previousPage());
  if (!curlMode() || zoomedIn()) { go(); return; }
  const st = await beginCurl(dir, "bottom");
  if (!st) { flipping = false; go(); return; }
  endCurl(st, true, true);
}

/* ---------- sonido de hoja: se arma con ruido, como una hoja real que se da vuelta una sola vez ----------
   1) el roce al levantarla (un soplido que sube y baja), 2) crujidos sueltos del papel en el medio
   y 3) un golpecito suave y grave cuando la hoja cae del otro lado. */
R.sound = !LITE;
if (!LITE) store.getPref("sound", true).then(v => { R.sound = v !== false; });
let audioCtx = null;
function pageTurnBuffer(a) {
  const sr = a.sampleRate, len = 0.62, n = Math.round(sr * len);
  const buf = a.createBuffer(1, n, sr), d = buf.getChannelData(0);
  let seed = (Math.random() * 1e6) | 0; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1;
  // 1) roce: ruido suavizado (más grave) con una curva que sube rápido y se apaga despacio
  let lp = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const env = t < 0.09 ? Math.pow(t / 0.09, 1.6) : Math.exp(-(t - 0.09) * 5.2);
    const k = 0.18 + 0.5 * Math.min(1, t / 0.3); // se vuelve más brillante mientras la hoja sube
    lp += k * (rnd() - lp);
    d[i] = lp * env * 0.55;
  }
  // 2) crujidos: chasquidos cortos y agudos, más seguidos en la mitad del giro
  for (let c = 0; c < 26; c++) {
    const at = 0.04 + Math.pow(Math.random(), 0.8) * 0.36, start = Math.round(at * sr);
    const dur = Math.round(sr * (0.002 + Math.random() * 0.006)), amp = 0.12 + Math.random() * 0.22;
    let prev = 0;
    for (let j = 0; j < dur && start + j < n; j++) {
      const v = rnd(), hp = v - prev; prev = v; // solo lo agudo
      d[start + j] += hp * amp * Math.exp(-j / (dur / 3));
    }
  }
  // 3) caída: golpecito grave y corto al final
  const land = Math.round(0.47 * sr); let lp2 = 0;
  for (let j = 0; j < Math.round(0.09 * sr) && land + j < n; j++) {
    lp2 += 0.08 * (rnd() - lp2);
    d[land + j] += lp2 * 2.6 * Math.exp(-j / (0.022 * sr));
  }
  // fundido final y sin picos
  let peak = 0; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(d[i]));
  for (let i = 0; i < n; i++) { const t = i / n; d[i] = d[i] / (peak || 1) * 0.9 * (t > 0.92 ? (1 - t) / 0.08 : 1); }
  return buf;
}
/* Sonido grabado de una hoja real (sonidos/pasar-hoja.mp3). Se carga una vez; mientras no está,
   o si no se puede abrir, suena el que se arma con ruido. */
let pageClip = null, pageClipLoading = null, audioWatch = null;
function loadPageClip(a) {
  pageClipLoading ||= fetch("sonidos/pasar-hoja.mp3").then(r => r.ok ? r.arrayBuffer() : Promise.reject())
    .then(b => new Promise((ok, no) => a.decodeAudioData(b, ok, no))).then(buf => { pageClip = buf; }).catch(() => {});
  return pageClipLoading;
}
// El sonido se prepara con el primer toque, así la primera hoja ya suena con la grabación.
// Android pausa el audio cuando la app pasa a segundo plano o la pantalla se apaga, y solo deja
// reanudarlo durante un toque: por eso se reanuda en cada toque, y no solo al pasar la hoja.
function wakeAudio() {
  if (!R.sound) return;
  try {
    // después de un trabajo pesado (un cuaderno con muchas hojas) Android a veces deja el audio
    // "andando" pero mudo: el reloj del sonido no avanza. Si pasa eso, se arma uno nuevo.
    if (audioCtx && audioCtx.state === "running") {
      const now = performance.now(), ct = audioCtx.currentTime;
      if (audioWatch && now - audioWatch.t > 800 && ct === audioWatch.ct) { audioCtx.close().catch(() => {}); audioCtx = null; }
      audioWatch = { t: now, ct };
    }
    if (!audioCtx || audioCtx.state === "closed") { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); pageClipLoading = null; pageClip = null; audioWatch = null; }
    if (audioCtx.state !== "running") audioCtx.resume().catch(() => {});
    loadPageClip(audioCtx);
  } catch {}
}
for (const ev of ["pointerdown", "touchend", "keydown"]) addEventListener(ev, wakeAudio, { capture: true, passive: true });
function pageSound() {
  if (!R.sound) return;
  try {
    if (!audioCtx || audioCtx.state === "closed") wakeAudio();
    if (audioCtx.state !== "running") {
      // si estaba pausado, se reanuda y la hoja suena apenas se pueda (sin quedar en silencio para siempre)
      audioCtx.resume().then(() => { if (audioCtx.state === "running") pageSound(); }).catch(() => {});
      return;
    }
    loadPageClip(audioCtx);
    if (pageClip) {
      const src = audioCtx.createBufferSource(); src.buffer = pageClip;
      const g = audioCtx.createGain(); g.gain.value = 0.8;
      src.connect(g).connect(audioCtx.destination); src.start();
      return;
    }
    const a = audioCtx, src = a.createBufferSource(); src.buffer = pageTurnBuffer(a);
    const hp = a.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 140; // sin retumbe
    const g = a.createGain(); g.gain.value = 0.32;
    src.connect(hp).connect(g).connect(a.destination); src.start();
  } catch {}
}
async function toggleSound() {
  R.sound = !R.sound; await store.setPref("sound", R.sound);
  if (R.sound) pageSound();
  toast(R.sound ? "Suena al pasar de hoja" : "Sin sonido al pasar de hoja");
}

/* ---------- leer en voz alta ----------
   En la app de Android se usa la voz del propio Android (el navegador interno no trae voz);
   en el navegador, la voz del sistema. Lee de a frases cortas, así se puede pausar y seguir. */
let reading = null;
const nativeTTS = () => (globalThis.Capacitor?.isNativePlatform?.() && globalThis.Capacitor.Plugins?.TextToSpeech) || null;
function webVoices() {
  return new Promise(res => {
    const v = speechSynthesis.getVoices();
    if (v.length) return res(v);
    const t = setTimeout(() => res(speechSynthesis.getVoices()), 1200);
    speechSynthesis.addEventListener("voiceschanged", () => { clearTimeout(t); res(speechSynthesis.getVoices()); }, { once: true });
  });
}
async function pageTextFor(n) {
  const page = await R.pdf.getPage(n);
  const tc = await page.getTextContent();
  let text = "", lastY = null;
  for (const it of tc.items) {
    if (!("str" in it)) continue;
    const y = it.transform?.[5];
    if (lastY !== null && y !== undefined && Math.abs(y - lastY) > 2) text += ". ";
    text += it.str + (it.hasEOL ? ". " : "");
    if (y !== undefined) lastY = y;
  }
  // también lo tipeado en las casillas de esta hoja
  const typed = [...document.querySelectorAll(`.page[data-page-number="${n}"] .annotationLayer input[type=text], .page[data-page-number="${n}"] .annotationLayer textarea`)].map(i => i.value.trim()).filter(Boolean);
  return [text, ...typed].join(". ").replace(/\s+/g, " ").replace(/(\.\s*){2,}/g, ". ").trim();
}
/* traducir: lo que marcaste, o el texto de la hoja, se abre en el traductor de Google */
/** Lo que tipeaste en una hoja: los campos y los textos que agregaste (no el texto de la plantilla). */
function typedTextFor(n) {
  const pg = `.page[data-page-number="${n}"]`;
  const fields = [...document.querySelectorAll(`${pg} .annotationLayer input[type=text], ${pg} .annotationLayer textarea`)].map(i => i.value.trim());
  const notes = [...document.querySelectorAll(`${pg} .annotationEditorLayer .freeTextEditor .internal, ${pg} .annotationLayer .freeTextAnnotation`)].map(d => d.innerText.trim());
  return [...fields, ...notes].filter(Boolean).join(". ").replace(/\s+/g, " ").trim();
}
async function translatePage() {
  let text = (window.getSelection?.()?.toString() || "").trim();
  if (!text && R.viewer) {
    // en las hojas de la app solo se traduce lo que escribiste; en un PDF de afuera sin nada tipeado, su texto
    const n = R.viewer.currentPageNumber;
    text = typedTextFor(n);
    if (!text) {
      if (R.meta?.coverMade || R.meta?.paper) { toast("No escribiste nada en esta hoja todavía"); return; }
      text = (await pageTextFor(n)).trim();
    }
  }
  if (!text.replace(/[.\s]/g, "")) { toast("Esta hoja no tiene texto para traducir. Si es una imagen o un escaneo, no hay letras."); return; }
  text = text.replace(/\s+/g, " ").slice(0, 4500);
  window.open("https://translate.google.com/?sl=auto&tl=es&op=translate&text=" + encodeURIComponent(text), "_blank", "noopener");
}
/* frases de una hoja, sacadas del PDF en el orden de la capa de texto (así se puede marcar
   la frase que se va leyendo). Los cortes de renglón no cortan la frase. */
async function pageSentences(n) {
  const page = await R.pdf.getPage(n), tc = await page.getTextContent();
  let text = "", prev = null;
  const ranges = [];
  tc.items.forEach((it, k) => {
    if (!("str" in it)) return;
    const [a, b, , , x, y] = it.transform || [10, 0, 0, 10, 0, 0];
    const size = Math.hypot(a, b) || 10;
    if (!it.str) { if (it.hasEOL) prev && (prev.eol = true); return; }
    if (prev) {
      const gap = prev.y - y, newLine = prev.eol || Math.abs(gap) > Math.max(size, prev.size) * 0.5;
      if (newLine && (gap > Math.max(size, prev.size) * 1.9 || Math.abs(size - prev.size) > prev.size * 0.25 || gap < -size)) text += "\n";
      else if (newLine) { if (/[-‐]$/.test(text) && /^[a-záéíóúñü]/.test(it.str)) text = text.slice(0, -1); else if (!/\s$/.test(text)) text += " "; }
      else if (!/\s$/.test(text) && !/^\s/.test(it.str) && x - prev.x1 > size * 0.15) text += " ";
    }
    const start = text.length; text += it.str;
    ranges.push({ k, start, end: text.length });
    prev = { y, size, x1: x + (it.width || 0), eol: it.hasEOL };
  });
  const out = [];
  const re = /[^.!?…\n]+(?:[.!?…]+["»”)]*)?/g;
  let m;
  while ((m = re.exec(text))) {
    let t = m[0], s0 = m.index;
    const lead = t.length - t.trimStart().length; t = t.trim(); s0 += lead;
    if (!t.replace(/[\s.,;:!?…·•\-–—*]/g, "")) continue;
    // las frases muy largas se parten en comas (algunas voces se cortan solas)
    const parts = t.length > 220 ? t.split(/(?<=[,;:])\s+/) : [t];
    let off = s0;
    for (const p of parts) {
      const ps = text.indexOf(p, off), pe = ps + p.length; off = pe;
      out.push({ text: p, items: ranges.filter(r => r.end > ps && r.start < pe).map(r => ({ k: r.k, a: Math.max(ps, r.start) - r.start, b: Math.min(pe, r.end) - r.start })) });
    }
  }
  // también lo tipeado en las casillas de esta hoja
  const fields = [...document.querySelectorAll(`.page[data-page-number="${n}"] .annotationLayer input[type=text], .page[data-page-number="${n}"] .annotationLayer textarea`)];
  for (const f of fields) if (f.value.trim()) out.push({ text: f.value.trim(), field: f });
  return out;
}
const READ_RATES = [0.75, 1, 1.25, 1.5, 2];
function readMark(st, sen) {
  document.querySelectorAll(".tts-on").forEach(e => e.classList.remove("tts-on"));
  document.querySelectorAll(".tts-hl").forEach(e => e.remove());
  if (!sen) return;
  if (sen.field) { sen.field.classList.add("tts-on"); return; }
  const layer = document.querySelector(`.page[data-page-number="${st.page}"] .textLayer`);
  if (!layer) return;
  // en la capa de texto, cada pedacito del PDF es un span, en el mismo orden
  if (!st.spans || st.spans.layer !== layer) {
    const spans = [...layer.querySelectorAll("span[role=presentation]")].filter(sp => sp.textContent !== "");
    st.spans = { layer, list: spans, map: null };
  }
  if (!st.spans.map) {
    const map = new Map(); let j = 0;
    for (const k of st.itemOrder) { if (j < st.spans.list.length) map.set(k, st.spans.list[j++]); }
    st.spans.map = map;
  }
  // se marca justo la frase (no el renglón entero): rectángulos sobre las letras, sin tocar la capa de texto
  const pageDiv = layer.closest(".page"), pr = pageDiv.getBoundingClientRect();
  const hl = el("div", { class: "tts-hl" });
  for (const { k, a, b } of sen.items) {
    const sp = st.spans.map.get(k), tn = sp?.firstChild;
    if (!tn || tn.nodeType !== 3) continue;
    const rg = document.createRange();
    try { rg.setStart(tn, Math.min(a, tn.length)); rg.setEnd(tn, Math.min(b, tn.length)); } catch { continue; }
    for (const r of rg.getClientRects()) {
      if (r.width < 1) continue;
      hl.append(el("i", { style: `left:${r.left - pr.left}px;top:${r.top - pr.top}px;width:${r.width}px;height:${r.height}px` }));
    }
  }
  pageDiv.append(hl);
}
async function readAloud(startPage) {
  const native = nativeTTS();
  if (!native && !("speechSynthesis" in window)) { toast("Este navegador no puede leer en voz alta"); return; }
  stopReading();
  // en el navegador, una frase vacía dentro del toque deja habilitada la voz (Chrome la pide)
  if (!native) { try { speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance(" ")); } catch {} }
  let voice = null, lang = "es-AR";
  if (!native) {
    const voices = await webVoices();
    voice = voices.find(v => /^es[-_](AR|419|US|MX)/i.test(v.lang)) || voices.find(v => /^es/i.test(v.lang)) || null;
    lang = voice?.lang || "es-ES";
  }
  const N = R.viewer.pagesCount;
  const rate0 = await store.getPref("readRate", 1);
  const st = { page: startPage || R.viewer.currentPageNumber, idx: 0, sens: [], paused: false, stopped: false, gen: 0, rate: READ_RATES.includes(rate0) ? rate0 : 1, autoTurn: false, spoke: false };
  // barra de abajo, como en Acrobat
  const bar = el("input", { type: "range", min: "0", max: "1000", value: "0", class: "rd-prog", "aria-label": "Avance de la lectura" });
  const playB = el("button", { class: "rd-btn rd-play", "aria-label": "Pausar" }, "❚❚");
  const rateB = el("button", { class: "rd-rate", "aria-label": "Velocidad" }, st.rate.toFixed(st.rate % 1 ? 2 : 1).replace(/0$/, "") + "x");
  const status = el("div", { class: "rd-status" });
  const box = el("div", { class: "read-bar", role: "group", "aria-label": "Lectura en voz alta" },
    bar,
    el("div", { class: "rd-ctl" },
      el("button", { class: "rd-btn rd-x", "aria-label": "Dejar de leer", onclick: () => stopReading() }, "✕", el("small", { text: "Salir" })),
      el("div", { class: "rd-mid" },
        el("button", { class: "rd-btn", "aria-label": "Frase anterior", onclick: () => jump(-1) }, "⟲"),
        playB,
        el("button", { class: "rd-btn", "aria-label": "Frase siguiente", onclick: () => jump(1) }, "⟳")),
      rateB),
    status);
  $("#reader").append(box);
  st.box = box;
  reading = st;
  const showStatus = () => {
    status.textContent = st.paused ? `En pausa · hoja ${st.page} de ${N}` : `Leyendo la hoja ${st.page} de ${N}`;
    const f = st.sens.length ? st.idx / st.sens.length : 0;
    bar.value = String(Math.round(((st.page - 1 + f) / N) * 1000));
  };
  const speakOne = c => native
    ? native.speak({ text: c, lang: "es-AR", rate: st.rate, queueStrategy: 0 }).catch(() => native.speak({ text: c, lang: "es-ES", rate: st.rate, queueStrategy: 0 })).catch(() => {})
    : new Promise(res => {
        const u = new SpeechSynthesisUtterance(c);
        u.lang = lang; if (voice) u.voice = voice; u.rate = st.rate;
        u.onend = u.onerror = () => res();
        speechSynthesis.speak(u);
        setTimeout(res, 2500 + c.length * 130 / st.rate);   // por si el navegador se queda callado sin avisar
      });
  const hush = () => { try { native ? native.stop().catch(() => {}) : speechSynthesis.cancel(); } catch {} };
  async function loadPage(p) {
    st.page = p; st.idx = 0; st.spans = null;
    st.sens = await pageSentences(p).catch(() => []);
    const tc = await (await R.pdf.getPage(p)).getTextContent();
    st.itemOrder = tc.items.map((it, k) => ("str" in it && it.str ? k : -1)).filter(k => k >= 0);
  }
  async function goPage(p) {
    if (R.viewer.currentPageNumber !== p && !(bookMode() && spreadOf(R.viewer.currentPageNumber, N).includes(p))) {
      st.autoTurn = true; R.viewer.currentPageNumber = p;
      await waitRendered(p, 1500); setTimeout(() => { st.autoTurn = false; }, 400);
    }
  }
  async function run() {
    const g = ++st.gen;
    while (!st.stopped && !st.paused && reading === st && g === st.gen) {
      if (st.idx >= st.sens.length) {
        // la hoja terminó: sigue en la siguiente que tenga texto
        let p = st.page + 1;
        while (p <= N) { await loadPage(p); if (g !== st.gen) return; if (st.sens.length) break; p++; }
        if (p > N) { if (!st.spoke && !native) toast("Tu navegador no tiene una voz en español disponible. Prueba desde la app de Android o con otro navegador.", 5000); stopReading(); return; }
        await goPage(p); if (g !== st.gen) return;
      }
      const sen = st.sens[st.idx];
      readMark(st, sen); showStatus();
      const t0 = Date.now();
      await speakOne(sen.text);
      if (g !== st.gen || st.paused || st.stopped || reading !== st) return;
      if (Date.now() - t0 > 250) st.spoke = true;
      st.idx++;
    }
  }
  const restart = () => { st.gen++; hush(); if (!st.paused) setTimeout(run, 60); else { readMark(st, st.sens[st.idx]); showStatus(); } };
  async function jump(d) {
    let i = st.idx + d;
    if (i < 0 && st.page > 1) {
      let p = st.page - 1;
      while (p >= 1) { await loadPage(p); if (st.sens.length) break; p--; }
      if (p < 1) { await loadPage(1); i = 0; } else { i = st.sens.length - 1; await goPage(p); }
    } else if (i >= st.sens.length) { st.idx = st.sens.length; restart(); return; }
    st.idx = Math.max(0, i); restart();
  }
  st.jumpToPage = async p => { await loadPage(p); restart(); };
  playB.onclick = () => {
    if (!st.paused) { st.paused = true; playB.textContent = "▶"; playB.setAttribute("aria-label", "Seguir"); st.gen++; hush(); showStatus(); }
    else { st.paused = false; playB.textContent = "❚❚"; playB.setAttribute("aria-label", "Pausar"); run(); }
  };
  rateB.onclick = () => {
    st.rate = READ_RATES[(READ_RATES.indexOf(st.rate) + 1) % READ_RATES.length];
    rateB.textContent = (st.rate % 1 ? String(st.rate) : st.rate.toFixed(1)) + "x";
    store.setPref("readRate", st.rate);
    if (!st.paused) restart();    // la frase de ahora vuelve a empezar con la velocidad nueva
  };
  bar.onchange = async () => {
    const v = Number(bar.value) / 1000 * N, p = Math.min(N, Math.floor(v) + 1);
    if (p !== st.page) { await loadPage(p); await goPage(p); }
    st.idx = Math.min(Math.max(0, st.sens.length - 1), Math.floor((v - (p - 1)) * st.sens.length));
    restart();
  };
  rateB.textContent = (st.rate % 1 ? String(st.rate) : st.rate.toFixed(1)) + "x";
  await loadPage(st.page);
  if (!st.sens.length) {
    // si esta hoja no tiene texto, busca la siguiente que tenga
    let p = st.page + 1;
    while (p <= N) { await loadPage(p); if (st.sens.length) break; p++; }
    if (p > N) { stopReading(); toast("Esta hoja no tiene texto para leer. Si es una imagen o un escaneo, no hay letras para leer."); return; }
    await goPage(p);
  }
  run();
}
function stopReading() {
  if (reading) { reading.stopped = true; reading.gen++; reading.box?.remove(); }
  reading = null;
  document.querySelectorAll(".tts-on").forEach(e => e.classList.remove("tts-on"));
  document.querySelectorAll(".tts-hl").forEach(e => e.remove());
  const native = nativeTTS();
  try { native ? native.stop().catch(() => {}) : window.speechSynthesis?.cancel(); } catch {}
}

/* ---------- vista ---------- */
/* Revistas o libros exportados en pliegos: la portada es una hoja sola y las demás ya vienen de a dos
   (el doble de ancho y la misma altura). Ahí, en Revista o Doble página, se muestra un pliego por vez.
   Un cuaderno apaisado u otro documento hoja por hoja sigue en doble página como siempre. */
async function isWideDoc(pdf) {
  const n = pdf.numPages; if (n < 2) return false;
  const idx = [...new Set([...Array(Math.min(n, 13)).keys()].map(i => i + 1).concat(n))];
  const sz = [];
  for (const i of idx) { try { const vp = (await pdf.getPage(i)).getViewport({ scale: 1 }); sz.push({ i, w: vp.width, h: vp.height }); } catch {} }
  const singles = sz.filter(p => p.h > p.w * 1.05);
  if (!singles.length) return false;
  const mid = a => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
  const w0 = mid(singles.map(p => p.w)), h0 = mid(singles.map(p => p.h));
  const rest = sz.filter(p => p.i !== 1 && p.i !== n);
  if (!rest.length) return false;
  const pliegos = rest.filter(p => Math.abs(p.w - 2 * w0) < 0.12 * 2 * w0 && Math.abs(p.h - h0) < 0.08 * h0).length;
  return pliegos / rest.length >= 0.6;
}
const spreadEff = () => (R.view.spread && R.wideDoc) ? 0 : R.view.spread;
function applyView() {
  const v = R.viewer; if (!v) return;
  hideClosedBack();
  v.scrollMode = R.view.scroll;
  v.spreadMode = spreadEff();
  if (v.pagesRotation !== (R.view.rot || 0)) v.pagesRotation = R.view.rot || 0;
  // en compu (pantalla más ancha que alta) arranca con la hoja entera a la vista
  if (!applyFitScale()) {
    $("#viewer").classList.remove("recorte"); container.classList.remove("recorte"); R.fitScale = 0;
    v.currentScaleValue = R.view.scale === "auto" && innerWidth > innerHeight ? "page-fit" : R.view.scale;
  }
  $("#viewer").classList.toggle("noche", !!R.view.night);
  $("#viewer").classList.toggle("calido", !!R.view.warm && !R.view.night);
  $("#viewer").classList.toggle("campos-ocultos", !R.view.showFields);
  applyTypeFontCss();
}
function applyTypeFontCss() {
  const f = typeFont(R.meta?.typeFont), v = $("#viewer");
  v.classList.toggle("letra-propia", !!f);
  if (f) { v.style.setProperty("--type-font", `"${f.family}"`); v.style.setProperty("--type-weight", f.weight || 400); }
}
/* En el celu parado, una hoja sola ocupa todo el ancho de borde a borde (PDF.js deja un margen
   de 20 px a cada lado). Con "Recortar márgenes" además se esconde el blanco de los costados de la
   hoja y se agranda lo escrito para que llene el ancho; el PDF no cambia. */
function applyFitScale() {
  const v = R.viewer;
  const fitting = R.view.scale === "auto" || R.view.scale === "page-fit";
  const cols = spreadEff() ? 2 : 1;
  // una hoja sola en compu queda como antes (entera a la vista); a doble página se ajusta siempre
  if (!v || !fitting || (cols === 1 && innerWidth > innerHeight)) return false;
  const pv = v.getPageView((v.currentPageNumber || 1) - 1);
  if (!pv?.pdfPage || !pv.div) return false;
  const vp = pv.pdfPage.getViewport({ scale: 1, rotation: v.pagesRotation || 0 });
  const W = container.clientWidth, H = container.clientHeight;
  if (!W || !H) return false;
  const crop = R.view.crop ? (R.meta?.cropFrac ?? 0) : 0;
  const CSS = 96 / 72, unit = vp.width * CSS;
  // lo que ocupan bordes y márgenes alrededor de cada hoja de la doble página (no cambia con el zoom)
  let perPage = 0, around = 6;
  // se miden los márgenes de PDF.js, sin el corrimiento del recorte anterior
  $("#viewer").classList.remove("recorte");
  if (cols === 2) {
    const cs = getComputedStyle(pv.div), sp = pv.div.parentElement;
    perPage = ["borderLeftWidth", "borderRightWidth", "marginLeft", "marginRight"].reduce((t, k) => t + (parseFloat(cs[k]) || 0), 0);
    if (sp?.classList.contains("spread")) { const ss = getComputedStyle(sp); around += (parseFloat(ss.marginLeft) || 0) + (parseFloat(ss.marginRight) || 0); }
  }
  // al recortar se esconde el blanco de los costados de afuera: los dos de una hoja sola, o el
  // izquierdo de la hoja izquierda y el derecho de la derecha en la doble página
  const content = cols * unit - 2 * crop * unit;
  const sW = (W - around - cols * perPage) / content, sH = (H - (R.lectura ? 0 : 24)) / (vp.height * CSS);
  const sc = Math.min(sW, sH);
  v.currentScale = sc; R.fitScale = sc;
  const fullW = cols * (unit * sc + perPage);
  const on = crop > 0 && fullW > W;
  $("#viewer").classList.toggle("recorte", on); container.classList.toggle("recorte", on);
  $("#viewer").style.setProperty("--crop-ml", Math.round((W - fullW) / 2) + "px");
  return true;
}
let fitTimer = 0;
addEventListener("resize", () => {
  if (keyboardResize()) return;
  clearTimeout(fitTimer); fitTimer = setTimeout(() => { if (R.viewer && applyFitScale()) requestAnimationFrame(fitPad); }, 150);
});
/* cuánto blanco tiene la hoja a los costados: se mira lo dibujado de la hoja actual */
function measureCrop() {
  const pv = R.viewer?.getPageView(R.viewer.currentPageNumber - 1);
  const cv = pv?.div?.querySelector(".canvasWrapper canvas");
  if (!cv || !cv.width) return null;
  const w = 240, h = Math.round(cv.height * w / cv.width);
  const t = document.createElement("canvas"); t.width = w; t.height = h;
  const g = t.getContext("2d", { willReadFrequently: true });
  g.drawImage(cv, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data;
  const ink = x => { for (let y = 0; y < h; y += 2) { const i = (y * w + x) * 4; if (d[i] + d[i + 1] + d[i + 2] < 735) return true; } return false; };
  let L = 0; while (L < w / 2 && !ink(L)) L++;
  let Rr = 0; while (Rr < w / 2 && !ink(w - 1 - Rr)) Rr++;
  // se deja un poquito de aire y nunca se recorta más de un 18 % por lado
  return Math.max(0, Math.min(0.18, Math.min(L, Rr) / w - 0.015));
}
async function toggleCrop() {
  if (!R.view.crop) {
    const f = measureCrop();
    if (f === null) { toast("Espera a que la hoja termine de cargar"); return; }
    if (f < 0.01) { toast("Esta hoja casi no tiene márgenes blancos para recortar"); return; }
    R.meta.cropFrac = f; await store.putDoc(R.meta);
  }
  await setView({ crop: !R.view.crop, scale: R.view.scale === "page-width" ? "page-fit" : R.view.scale });
  toast(R.view.crop ? "Márgenes recortados" : "Márgenes como en el PDF");
}
async function setView(patch) {
  if (LITE && patch.spread) patch = { ...patch, spread: 0 };
  const page = R.viewer?.currentPageNumber;
  const wasBook = R.view.scroll === 3 && R.view.spread === 2;
  Object.assign(R.view, patch); applyView();
  if ("spread" in patch) applyOrientation();
  if (R.bookReads && !wasBook && R.view.scroll === 3 && R.view.spread === 2 && !R.lectura) { R.lectura = true; applyMode(false); }
  if (page) R.viewer.currentPageNumber = page;
  await store.setPref("view", R.view);
  const k = viewKeyOf(R.view);
  if (R.meta && k && ("scroll" in patch || "spread" in patch) && R.meta.lastView !== k) { R.meta.lastView = k; await store.putDoc(R.meta); }
}
function zoomBy(f) {
  if (!R.viewer) return;
  R.viewer.updateScale({ scaleFactor: f, drawingDelay: 200 });
  setTimeout(showZoomPill, 60);
}
/* controles de zoom sobre la hoja: los botones del menú cierran el menú (si no, en el celu
   el menú tapaba la hoja y parecía que no hacían nada) y muestran esta barrita un rato */
let zoomPillTimer = null;
function showZoomPill() {
  if (!R.viewer) return;
  let p = $("#zoomPill");
  if (!p) {
    p = el("div", { id: "zoomPill", class: "zoom-pill", role: "group", "aria-label": "Zoom" },
      el("button", { "aria-label": "Alejar", onclick: () => zoomBy(1 / 1.2), text: "−" }),
      el("button", { "aria-label": "Acercar", onclick: () => zoomBy(1.2), text: "+" }),
      el("button", { class: "zp-fit", onclick: () => { setView({ scale: "page-fit" }); setTimeout(showZoomPill, 80); }, text: "Hoja entera" }));
    $("#reader").append(p);
  }
  p.hidden = false;
  clearTimeout(zoomPillTimer); zoomPillTimer = setTimeout(() => { p.hidden = true; }, 4000);
}
const zoomBtns = () => el("div", { class: "row", style: "padding:6px 10px;flex-wrap:wrap" },
  el("button", { class: "btn ghost small", onclick: () => { closeSheet(); zoomBy(1 / 1.2); } }, "− Zoom"),
  el("button", { class: "btn ghost small", onclick: () => { closeSheet(); zoomBy(1.2); } }, "+ Zoom"));

/* pellizcar para hacer zoom (dos dedos) */
let pinch = null;
container.addEventListener("touchstart", e => {
  if (e.touches.length === 2) {
    const [a, b] = e.touches;
    pinch = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) };
  }
}, { passive: true });
container.addEventListener("touchmove", e => {
  if (!pinch || e.touches.length !== 2 || !R.viewer) return;
  e.preventDefault();
  const [a, b] = e.touches;
  const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  const f = d / pinch.d;
  if (Math.abs(f - 1) < 0.02) return;
  pinch.d = d;
  R.viewer.updateScale({ scaleFactor: f, drawingDelay: 350, origin: [(a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2] });
}, { passive: false });
container.addEventListener("touchend", e => { if (e.touches.length < 2) pinch = null; }, { passive: true });
container.addEventListener("wheel", e => {
  if (!e.ctrlKey && !e.metaKey) return;
  e.preventDefault();
  R.viewer?.updateScale({ scaleFactor: Math.exp(-e.deltaY / 300), drawingDelay: 200, origin: [e.clientX, e.clientY] });
}, { passive: false });
/* deslizar a los costados para pasar de página (con eventos táctiles: el navegador
   cancela los de puntero cuando empieza a desplazar, por eso antes no respondía) */
let swipe = null;
const SWIPE_SKIP = ".annotationEditorLayer .editor, .annotationEditorLayer [id^='pdfjs_internal_editor_']";
/* si llega otro dedo (o la palma) con un doblez empezado, el doblez vuelve atrás:
   antes quedaba esperando un final que nunca llegaba y la hoja se trababa a mitad de camino */
function abortSwipe(s) {
  if (!s) return;
  if (s.st) { s.done = true; endCurl(s.st, false); }
  else if (s.wait) { s.done = true; s.abort = true; }
}
container.addEventListener("touchstart", e => {
  if (swipe && e.touches.length > 1) { abortSwipe(swipe); swipe = null; return; }
  const drawing = R.tool === "pen" || R.tool === "marker" || R.tool === "eraser" || R.tool === "graffiti";
  if (!(R.viewer && e.touches.length === 1 && !drawing && !flipping && !e.target.closest?.(SWIPE_SKIP))) { swipe = null; return; }
  const x = e.touches[0].clientX, y = e.touches[0].clientY;
  const cur = R.viewer.currentPageNumber, pr = pageEl(cur)?.getBoundingClientRect();
  if (curlMode()) for (const k of bookMode() ? [cur - 2, cur - 1, cur + 1, cur + 2, cur + 3] : [cur + 1, cur - 1]) {
    const pv = k >= 1 && k <= R.viewer.pagesCount && R.viewer.getPageView(k - 1);
    if (pv && pv.renderingState !== 3) try { R.viewer.renderingQueue.renderView(pv); } catch {}
  }
  swipe = { x, y, t: Date.now(), sl: container.scrollLeft, lx: x, lt: Date.now(), vx: 0,
    // en página por página la hoja se curva siguiendo el dedo
    curl: curlMode() && !zoomedIn() && !!pr, corner: pr && y < pr.top + pr.height / 2 ? "top" : "bottom", st: null, wait: null };
}, { passive: true });
function curlFollow(s, x, y) {
  const c = s.st?.c; if (!c) return;
  const dx = x - s.x, dy = y - s.y;
  const fy = Math.max(-c.H * 0.04, Math.min(c.H * 1.04, c.C[1] + dy));
  c.set(s.st.dir > 0 ? [c.C[0] + dx, fy] : [c.open[0] + dx * 2, fy]);
}
container.addEventListener("touchmove", e => {
  const s = swipe; if (!s) return;
  if (e.touches.length > 1 || container.classList.contains("img-dragging")) {
    abortSwipe(s); // si el doblez todavía se está armando, vuelve atrás apenas esté
    swipe = null; return;
  }
  const x = e.touches[0].clientX, y = e.touches[0].clientY, now = Date.now();
  if (now > s.lt) { s.vx = (x - s.lx) / (now - s.lt); s.lx = x; s.lt = now; }
  if (s.curl && !s.wait) {
    const dx = x - s.x, dy = y - s.y;
    if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      s.wait = beginCurl(dx < 0 ? 1 : -1, s.corner).then(st => {
        if (!st) { s.curl = false; flipping = false; return; }
        s.st = st;
        if (s.abort) endCurl(st, false);
        else if (s.done) finishCurl(s); else curlFollow(s, s.lx, y);
      }).catch(e => { console.error(e); s.curl = false; flipping = false; });
    }
  }
  if (s.wait) { e.preventDefault(); curlFollow(s, x, y); }
}, { passive: false });
function finishCurl(s) {
  const c = s.st.c, dir = s.st.dir;
  const prog = dir > 0 ? (c.C[0] - c.F[0]) / (2 * c.W) : (c.F[0] - c.open[0]) / (2 * c.W);
  const flick = dir > 0 ? s.vx < -0.35 : s.vx > 0.35;
  const back = dir > 0 ? s.vx > 0.35 : s.vx < -0.35;
  endCurl(s.st, !back && (prog > 0.22 || flick), false);
}
container.addEventListener("touchend", e => {
  const s = swipe;
  if (!s || !R.viewer || e.touches.length) return;
  swipe = null;
  if (s.wait) { s.done = true; if (s.st) finishCurl(s); return; }
  const t = e.changedTouches[0], dx = t.clientX - s.x, dy = t.clientY - s.y;
  // si la hoja está ampliada y se desplazó a los costados, era para mirar, no para pasar de hoja
  const panned = Math.abs(container.scrollLeft - s.sl) > 4;
  if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5 && Date.now() - s.t < 800 && !panned) {
    turnPage(dx < 0 ? 1 : -1);
  }
}, { passive: true });
document.addEventListener("visibilitychange", () => {
  if (document.hidden && swipe?.wait) { const s = swipe; swipe = null; s.done = true; s.vx = 0; if (s.st) finishCurl(s); else s.abort = true; }
});
container.addEventListener("touchcancel", () => {
  const s = swipe; swipe = null;
  if (s?.wait) { s.done = true; s.vx = 0; if (s.st) { s.st.c.set(s.st.dir > 0 ? s.st.c.C : s.st.c.open); finishCurl(s); } }
}, { passive: true });
/* casillas más fáciles de tildar: un toque cerca de una casilla (sin acertarle justo) la marca */
container.addEventListener("click", e => {
  if (!R.viewer || (R.tool && R.tool !== "type")) return;
  if (e.target.closest?.("input, textarea, select, button, a, .editor, [id^='pdfjs_internal_editor_']")) return;
  const page = e.target.closest?.(".page"); if (!page) return;
  let best = null, bd = Infinity;
  for (const inp of page.querySelectorAll(".buttonWidgetAnnotation.checkBox input")) {
    const r = inp.getBoundingClientRect(); if (!r.width) continue;
    const dx = Math.max(r.left - e.clientX, 0, e.clientX - r.right), dy = Math.max(r.top - e.clientY, 0, e.clientY - r.bottom);
    const d = Math.hypot(dx, dy);
    if (d < bd) { bd = d; best = inp; }
  }
  // hasta unos 18 px de distancia (lo que mide la yema del dedo alrededor de un cuadrito chico)
  if (best && bd <= 18) { e.preventDefault(); best.click(); }
});
/* hojas para tipear: con Enter pasas al renglón de abajo */
container.addEventListener("keydown", e => {
  if (e.key !== "Enter" || e.shiftKey || e.isComposing) return;
  const inp = e.target.closest?.(".textWidgetAnnotation input");
  if (!inp || !/^linea_/.test(inp.name || "")) return;
  const page = inp.closest(".page"); if (!page) return;
  const all = [...page.querySelectorAll(".textWidgetAnnotation input")].filter(x => /^linea_/.test(x.name || ""));
  const next = all[all.indexOf(inp) + 1];
  if (next) { e.preventDefault(); next.focus(); }
}, true);
document.addEventListener("keydown", e => {
  if ($("#reader").hidden || !R.viewer) return;
  const typing = e.target.closest?.("input,textarea,select,[contenteditable]");
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") { e.preventDefault(); openSearch(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); markDirty(); saveNow(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "p") { e.preventDefault(); printDialog(); return; }
  if (typing) return;
  if ((e.ctrlKey || e.metaKey) && (e.key === "+" || e.key === "=")) { e.preventDefault(); zoomBy(1.15); }
  else if ((e.ctrlKey || e.metaKey) && e.key === "-") { e.preventDefault(); zoomBy(1 / 1.15); }
  else if (e.key === "PageDown" || e.key === "ArrowRight") { e.preventDefault(); turnPage(1); }
  else if (e.key === "PageUp" || e.key === "ArrowLeft") { e.preventDefault(); turnPage(-1); }
});

/* ---------- ir a página ---------- */
$("#pageBtn").onclick = async () => {
  if (!R.viewer) return;
  const v = await ask("Ir a la página", { label: `Página (1 a ${R.viewer.pagesCount})`, type: "number", value: R.viewer.currentPageNumber, min: 1, max: R.viewer.pagesCount, ok: "Ir" });
  const n = parseInt(v);
  if (n >= 1 && n <= R.viewer.pagesCount) R.viewer.currentPageNumber = n;
};

/* ---------- búsqueda ---------- */
function openSearch() { $("#searchBar").hidden = false; $("#searchInput").focus(); $("#searchInput").select(); }
function closeSearch() {
  $("#searchBar").hidden = true; $("#searchCount").textContent = "";
  R.bus?.dispatch("findbarclose", { source: null });
}
function doFind(type = "", prev = false) {
  const q = $("#searchInput").value.trim();
  if (!R.bus) return;
  if (!q) { $("#searchCount").textContent = ""; return; }
  R.bus.dispatch("find", { source: null, type, query: q, caseSensitive: false, entireWord: false, highlightAll: true, findPrevious: prev, matchDiacritics: false });
}
function showFindCount(mc) {
  if (!mc) return;
  $("#searchCount").textContent = mc.total ? `${mc.current} de ${mc.total}` : "";
}
let findTimer;
$("#searchBtn").onclick = () => $("#searchBar").hidden ? openSearch() : closeSearch();
$("#searchClose").onclick = closeSearch;
$("#searchInput").addEventListener("input", () => { clearTimeout(findTimer); findTimer = setTimeout(() => doFind(""), 300); });
$("#searchInput").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); doFind("again", e.shiftKey); } if (e.key === "Escape") closeSearch(); });
$("#searchNext").onclick = () => doFind("again", false);
$("#searchPrev").onclick = () => doFind("again", true);

/* ---------- barra lateral: páginas, índice, marcadores ---------- */
let thumbObserver, thumbQueue = [], thumbBusy = 0;
// con la barra lateral abierta encima del cuaderno (celu), tocar el cuaderno solo la cierra
document.querySelector(".stage").addEventListener("pointerdown", e => {
  const side = $("#sidebar");
  if (side.hidden || !window.matchMedia("(max-width:820px)").matches) return;
  if ($("#tab-thumbs").classList.contains("reordering")) return;
  e.preventDefault(); e.stopPropagation();
  closeSidebarIfOverlay();
}, true);
$("#sideBtn").onclick = () => {
  const s = $("#sidebar"); s.hidden = !s.hidden;
  if (!s.hidden && document.activeElement?.closest?.(".pdfViewer")) document.activeElement.blur();
  $("#sideBtn").setAttribute("aria-pressed", String(!s.hidden));
  if (!s.hidden) { highlightThumb(R.viewer?.currentPageNumber || 1, true); renderMarks(); }
};
document.querySelectorAll(".tabs button").forEach(b => b.onclick = () => {
  document.querySelectorAll(".tabs button").forEach(x => x.setAttribute("aria-selected", String(x === b)));
  for (const t of ["thumbs", "outline", "marks"]) $("#tab-" + t).hidden = t !== b.dataset.tab;
  if (b.dataset.tab === "marks") renderMarks();
});
function closeSidebarIfOverlay() {
  if ($("#tab-thumbs").classList.contains("reordering")) stopThumbReorder(false);
  if (window.matchMedia("(max-width:820px)").matches) { $("#sidebar").hidden = true; $("#sideBtn").setAttribute("aria-pressed", "false"); }
}
function goTo(n) { if (R.viewer) { R.viewer.currentPageNumber = n; closeSidebarIfOverlay(); } }

async function buildSidebar() {
  const pdf = R.pdf;
  // miniaturas (perezosas)
  const box = $("#tab-thumbs");
  box.replaceChildren(el("button", { class: "btn ghost small add-pages", onclick: () => { closeSidebarIfOverlay(); addPagesSheet(); } }, icon("i-addpage"), "Agregar hojas"));
  thumbObserver?.disconnect(); thumbQueue = [];
  thumbObserver = new IntersectionObserver(entries => {
    for (const en of entries) if (en.isIntersecting) { thumbObserver.unobserve(en.target); thumbQueue.push(en.target); }
    pumpThumbs();
  }, { root: box, rootMargin: "300px" });
  for (let i = 1; i <= pdf.numPages; i++) {
    const b = el("button", { class: "thumb", "data-page": i, onclick: e => {
      if (box.classList.contains("reordering")) { if (!box.dataset.justDragged) toggleThumbPick(b); return; }
      if (e.target.closest(".th-menu")) { e.stopPropagation(); pageMenu(+b.querySelector(".n").textContent); return; }
      goTo(i);
    } }, el("div", { class: "ph" }), el("span", { class: "n", text: String(i) }), el("span", { class: "th-menu", role: "button", "aria-label": "Opciones de la hoja " + i }, icon("i-dots")));
    box.append(b); thumbObserver.observe(b);
  }
  // ordenar desde acá: mantener apretada una hoja y arrastrarla; Guardar o Deshacer
  if (!box.dataset.sortable) {
    box.dataset.sortable = "1";
    sortable(box, ".thumb", () => box, { hold: 380, mouseHold: 450,
      onStart: card => { const was = box.classList.contains("reordering"); startThumbReorder(); if (!was && card) toggleThumbPick(card, true); },
      onEnd: () => { box.dataset.justDragged = "1"; setTimeout(() => delete box.dataset.justDragged, 350); },
      onMove: () => [...box.querySelectorAll(".thumb")].forEach((t, i) => { t.querySelector(".n").textContent = String(i + 1); }) });
  }
  // índice del PDF
  const ol = $("#tab-outline"); ol.replaceChildren();
  const outline = await pdf.getOutline().catch(() => null);
  if (pdf !== R.pdf) return;
  const walk = items => el("div", {}, ...items.map(it => el("div", {},
    el("button", { class: "ol-item", onclick: () => { R.link.goToDestination(it.dest).catch(() => {}); closeSidebarIfOverlay(); } }, it.title),
    it.items?.length ? el("div", { class: "ol-kids" }, walk(it.items)) : null)));
  ol.append(outline?.length ? walk(outline) : el("p", { class: "side-empty", text: "Este PDF no trae índice. Usa los botones de la agenda o tus marcadores." }));
  renderMarks();
}
function startThumbReorder() {
  const box = $("#tab-thumbs");
  if (box.classList.contains("reordering")) return;
  box.classList.add("reordering");
  const bar = el("div", { class: "reorder-bar" },
    el("span", { class: "rb-msg", text: "Arrastra las hojas o tócalas para elegirlas" }),
    el("div", { class: "row" },
      el("button", { class: "btn ghost small danger rb-del", hidden: true, onclick: () => deletePickedThumbs() }, "Borrar"),
      el("button", { class: "btn ghost small", onclick: () => stopThumbReorder(false) }, "Deshacer"),
      el("button", { class: "btn small", onclick: () => stopThumbReorder(true) }, "Guardar")));
  box.prepend(bar);
}
// en el modo de ordenar, tocar una hoja la elige: así se pueden borrar varias juntas
function toggleThumbPick(card, on) {
  const box = $("#tab-thumbs");
  card.classList.toggle("picked", on ?? !card.classList.contains("picked"));
  const n = box.querySelectorAll(".thumb.picked").length, del = box.querySelector(".rb-del");
  if (del) { del.hidden = !n; del.textContent = n > 1 ? `Borrar ${n}` : "Borrar"; }
}
async function deletePickedThumbs() {
  const box = $("#tab-thumbs");
  const picked = [...box.querySelectorAll(".thumb.picked")].map(t => +t.dataset.page - 1);
  if (!picked.length) return;
  const total = R.viewer.pagesCount;
  if (picked.length >= total) { toast("Tiene que quedar al menos una hoja"); return; }
  const n = picked.length;
  if (!await confirmBox(n > 1 ? `¿Borrar ${n} hojas?` : "¿Borrar esta hoja?", "Se quitan del cuaderno con lo que tengan escrito.", "Borrar", true)) return;
  // si además se movieron hojas, primero se guarda ese orden
  const thumbs = [...box.querySelectorAll(".thumb")], order = thumbs.map(t => +t.dataset.page - 1);
  const moved = !order.every((v, i) => v === i);
  box.querySelector(".reorder-bar")?.remove(); box.classList.remove("reordering");
  thumbs.forEach(t => t.classList.remove("picked"));
  if (moved) await runPageOp("reorderPages", [order], 1, null);
  const idx = moved ? picked.map(p => order.indexOf(p)) : picked;
  const cur = R.viewer.currentPageNumber - 1, left = cur - idx.filter(i => i < cur).length;
  runPageOp("deletePages", [idx], Math.max(1, Math.min(total - n, left + 1)), n > 1 ? `${n} hojas borradas` : "Hoja borrada");
}
async function stopThumbReorder(save) {
  const box = $("#tab-thumbs");
  const thumbs = [...box.querySelectorAll(".thumb")];
  const order = thumbs.map(t => +t.dataset.page - 1);
  box.querySelector(".reorder-bar")?.remove();
  box.classList.remove("reordering");
  const changed = !order.every((v, i) => v === i);
  if (!save || !changed) {
    // vuelve todo a como estaba
    thumbs.sort((a, b) => a.dataset.page - b.dataset.page).forEach(t => { box.append(t); t.querySelector(".n").textContent = t.dataset.page; });
    if (save) toast("No cambió el orden");
    return;
  }
  const cur = R.viewer.currentPageNumber - 1;
  runPageOp("reorderPages", [order], order.indexOf(cur) + 1, "Hojas ordenadas");
}
async function pumpThumbs() {
  while (thumbBusy < 2 && thumbQueue.length) {
    const b = thumbQueue.shift(); thumbBusy++;
    const pdf = R.pdf;
    (async () => {
      try {
        const p = await pdf.getPage(+b.dataset.page);
        const url = await renderThumb(p, 140);
        if (pdf === R.pdf) b.querySelector(".ph").replaceChildren(el("img", { src: url, alt: "" }));
      } catch {}
      thumbBusy--; pumpThumbs();
    })();
  }
}
function highlightThumb(n, scroll = false) {
  const box = $("#tab-thumbs");
  box.querySelector(".thumb.current")?.classList.remove("current");
  const b = box.querySelector(`.thumb[data-page="${n}"]`);
  if (b) { b.classList.add("current"); if (scroll || !$("#sidebar").hidden) b.scrollIntoView({ block: "nearest" }); }
}
function renderMarks() {
  const box = $("#tab-marks"); if (!R.meta) return;
  const marks = (R.meta.bookmarks || []).slice().sort((a, b) => a.page - b.page);
  box.replaceChildren(...(marks.length ? marks.map(m => el("div", { class: "mark" },
    el("button", { class: "ol-item", onclick: () => goTo(m.page) }, el("i", { class: "tag-dot", style: `background:${m.color || "var(--acc)"}` }), " ", m.label || `Página ${m.page}`, " ", el("small", { text: `p. ${m.page}` })),
    el("button", { class: "icon-btn", "aria-label": "Quitar pestaña", onclick: async () => { R.meta.bookmarks = R.meta.bookmarks.filter(x => x !== m); await store.putDoc(R.meta); updateBookmarkBtn(); renderMarks(); } }, icon("i-close"))))
    : [el("p", { class: "side-empty", text: "Toca la estrella de arriba para ponerle una pestaña a la página donde estás." })]));
}
function updateBookmarkBtn() {
  const n = R.viewer?.currentPageNumber;
  const on = !!R.meta?.bookmarks?.some(m => m.page === n);
  $("#bookmarkBtn").classList.toggle("on", on);
  $("#bookmarkBtn").setAttribute("aria-label", on ? "Editar la pestaña de esta página" : "Poner una pestaña en esta página");
  renderTabStrip();
}
/* pestañas de colores al costado: son los marcadores, con color */
function renderTabStrip() {
  const box = $("#tabStrip"); if (!box) return;
  const marks = (R.meta?.bookmarks || []).slice().sort((a, b) => a.page - b.page), n = R.viewer?.currentPageNumber;
  box.hidden = !marks.length || R.meta?.hideTabs;
  box.replaceChildren(...marks.map((m, i) => el("button", { class: "side-tab" + (m.page === n ? " on" : ""),
    style: `background:${m.color || TAG_COLORS[i % TAG_COLORS.length]}`, "aria-label": `Ir a ${m.label || "la página " + m.page}`, title: m.label || `Página ${m.page}`,
    onclick: () => goTo(m.page) }, el("span", { text: m.label || String(m.page) }))));
}
async function toggleBookmark(page) {
  const m = R.meta; m.bookmarks ||= [];
  const cur = m.bookmarks.find(b => b.page === page);
  let color = cur?.color || TAG_COLORS[m.bookmarks.length % TAG_COLORS.length];
  const name = el("input", { type: "text", value: cur?.label || `Página ${page}`, maxlength: "30", "aria-label": "Nombre de la pestaña" });
  const dots = el("div", { class: "tag-colors" }, ...TAG_COLORS.map(c => el("button", { class: "tag-color" + (c === color ? " on" : ""), style: `background:${c}`, "aria-label": "Color " + c, onclick: e => {
    color = c; dots.querySelectorAll(".tag-color").forEach(b => b.classList.toggle("on", b === e.currentTarget)); } })));
  const done = async msg => { await store.putDoc(m); updateBookmarkBtn(); renderMarks(); closeSheet(); toast(msg); };
  const save = () => {
    const label = name.value.trim() || `Página ${page}`;
    if (cur) Object.assign(cur, { label, color }); else m.bookmarks.push({ page, label, color });
    done(cur ? "Pestaña cambiada" : "Pestaña puesta");
  };
  name.addEventListener("keydown", e => { if (e.key === "Enter") save(); });
  openSheet(cur ? "Pestaña de esta página" : "Nueva pestaña", [
    el("div", { class: "tag-new" }, name, dots, el("button", { class: "btn", onclick: save }, "Guardar"),
      cur ? el("button", { class: "btn ghost", onclick: () => { m.bookmarks.splice(m.bookmarks.indexOf(cur), 1); done("Pestaña quitada"); } }, "Quitar pestaña") : null),
  ]);
  setTimeout(() => name.select(), 50);
}
$("#bookmarkBtn").onclick = () => R.viewer && toggleBookmark(R.viewer.currentPageNumber);

/* ---------- herramientas ---------- */
const TOOL_MODE = { type: ED.NONE, graffiti: ED.NONE, pen: ED.INK, marker: ED.HIGHLIGHT, text: ED.FREETEXT, image: ED.STAMP, sign: ED.STAMP, eraser: ED.INK };
document.querySelectorAll(".tool[data-tool]").forEach(b => b.onclick = async () => {
  const t = b.dataset.tool;
  if (MS.on) await stopMultiSelect();
  // no hay botón Tipear: tocar otra vez la herramienta elegida la suelta y no queda nada elegido
  // (así se tipea en los campos y se toca la hoja sin dibujar ni seleccionar nada)
  if (t === R.tool && t !== "type") { $("#toolOpts").hidden = true; setTool("type"); return; }
  if (t === "image") { imageMenu(); return; }
  if (t === "sign") { signatureDialog(); return; }
  if (t === R.tool && (t === "pen" || t === "marker" || t === "text")) { $("#toolOpts").hidden = !$("#toolOpts").hidden; return; }
  if (t === R.tool && t === "type" && R.viewer) { const b = $("#toolOpts"); if (b.hidden) showToolOpts(true); else b.hidden = true; return; }
  setTool(t);
});

async function setMode(mode) {
  const v = R.viewer; if (!v) return;
  for (let i = 0; i < 80 && !R.ui; i++) await sleep(50);
  if (!R.ui || v !== R.viewer) return;
  if (v.annotationEditorMode === mode) return;
  v.annotationEditorMode = { mode };
  for (let i = 0; i < 40 && R.ui?.getMode?.() !== mode; i++) await sleep(25);
}
function dispatchParam(type, value) { R.bus?.dispatch("switchannotationeditorparams", { source: null, type, value }); }

async function setTool(t) {
  if (R.tool !== t) endInkSessions();
  R.tool = t;
  if (ZB.on && t !== "pen") zoomBoxToggle(false);
  document.querySelectorAll(".tool[data-tool]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.tool === t)));
  container.classList.toggle("drawing", t === "pen" || t === "eraser" || t === "graffiti" || t === "marker");
  container.classList.toggle("erasing", t === "eraser");
  container.classList.toggle("slots-on", t === "type");
  $("#delSelBtn").hidden = true;
  await setMode(TOOL_MODE[t]);
  applyToolParams(false);
  showToolOpts();
}
let paramsBusy = null;
async function applyToolParams(fresh = true) {
  const t = R.tool, p = R.toolPrefs[t];
  if (!p) return;
  // el color y el grosor nuevos van solo a lo que dibujes después, no a lo ya hecho:
  // se cierra el dibujo en curso (salir y volver a entrar al modo) antes de cambiarlos
  if (fresh && (t === "pen" || t === "marker" || t === "text") && R.ui) {
    if (!paramsBusy) paramsBusy = (async () => { const m = TOOL_MODE[t]; await setMode(ED.NONE); if (R.tool === t) await setMode(m); })().finally(() => { paramsBusy = null; });
    await paramsBusy;
    if (R.tool !== t) return;
  }
  if (t === "pen") { dispatchParam(EP.INK_COLOR, p.color); dispatchParam(EP.INK_THICKNESS, p.size); dispatchParam(EP.INK_OPACITY, 1); }
  if (t === "marker") { dispatchParam(EP.HIGHLIGHT_COLOR, p.color); dispatchParam(EP.HIGHLIGHT_THICKNESS, p.size); }
  if (t === "text") { dispatchParam(EP.FREETEXT_COLOR, p.color); dispatchParam(EP.FREETEXT_SIZE, p.size); }
}
/* Panel de colores (como el de Kilonotes): los de la herramienta, los usados hace poco y paletas con nombre */
const PALETTES = [
  ["Pastel", ["#F8C8D4", "#F7D9B5", "#FFF1A8", "#CDEBC5", "#C6E2F5", "#E3D0F0"]],
  ["Morandi", ["#B5A397", "#A3A79A", "#8E9AA6", "#C4A49B", "#9C8BA3", "#D2C4B5"]],
  ["Cálidos", ["#C0504D", "#E06C5A", "#E39A57", "#E3C157", "#A86B4C", "#D9768F"]],
  ["Fríos", ["#4F8DBF", "#3E9C9A", "#6E9E6A", "#5B6FB5", "#7FB3D5", "#2F4858"]],
  ["Lin", ["#2F2A36", "#6B4D84", "#9A72B5", "#E3D0F0", "#FAF6F2", "#D9768F"]],
];
// paletas propias: con nombre y colores en código HEX, guardadas en el dispositivo
let MY_PALS = []; store.getPref("myPalettes", []).then(v => { MY_PALS = Array.isArray(v) ? v : []; });
const savePals = () => store.setPref("myPalettes", MY_PALS);
const isHex = v => /^#?[0-9a-f]{6}$/i.test(String(v || "").trim());
function colorPanel(t) {
  const p = R.toolPrefs[t]; if (!p) return;
  const list = t === "marker" ? MARK_COLORS : PEN_COLORS;
  const pick = c => { p.color = c; R.recentColors = [c, ...(R.recentColors || []).filter(x => x.toLowerCase() !== c.toLowerCase())].slice(0, 8);
    store.setPref("recentColors", R.recentColors); applyToolParams(); store.setPref("tools", R.toolPrefs); closeSheet(); showToolOpts(); };
  const row = (title, cols) => cols.length ? el("div", { class: "pal-row" }, el("h3", { text: title }), el("div", { class: "swatches pal" },
    ...cols.map(c => el("button", { class: "sw", style: `background:${c}`, "aria-label": "Color " + c, "aria-pressed": String(c.toLowerCase() === p.color.toLowerCase()), onclick: () => pick(c) })))) : null;
  const myRow = (pal, i) => el("div", { class: "pal-row" },
    el("h3", {}, pal.name, el("button", { class: "pal-x", "aria-label": "Borrar la paleta " + pal.name, onclick: async () => {
      if (!await confirmBox(`¿Borrar la paleta "${pal.name}"?`, "Solo se borra la paleta, no los colores que ya usaste.", "Borrar", true)) return colorPanel(t);
      MY_PALS.splice(i, 1); savePals(); colorPanel(t); } }, "✕")),
    el("div", { class: "swatches pal" },
      ...pal.colors.map((c, j) => el("button", { class: "sw", style: `background:${c}`, "aria-label": "Color " + c, title: c, "aria-pressed": String(c.toLowerCase() === p.color.toLowerCase()),
        onclick: () => pick(c), oncontextmenu: ev => { ev.preventDefault(); pal.colors.splice(j, 1); savePals(); colorPanel(t); } })),
      el("button", { class: "sw sw-add", "aria-label": "Sumar un color a " + pal.name, onclick: async () => {
        const v = await ask("Sumar un color", { label: "Código HEX (por ejemplo #9A72B5)", value: p.color, ok: "Sumar" });
        if (v == null) return colorPanel(t);
        if (!isHex(v)) { toast("Ese código no es un color HEX"); return colorPanel(t); }
        pal.colors.push(normHex(v)); pal.colors = pal.colors.slice(0, 24); savePals(); colorPanel(t); } }, "+")));
  openSheet(t === "marker" ? "Color del resaltador" : t === "text" ? "Color de la nota" : t === "graffiti" ? "Color del grafiti" : "Color del lápiz", [
    row("Los de siempre", list),
    row("Usados hace poco", R.recentColors || []),
    ...MY_PALS.map(myRow),
    el("button", { class: "btn ghost small", onclick: async () => {
      const name = await ask("Nueva paleta", { label: "Nombre de la paleta", value: "Mi paleta " + (MY_PALS.length + 1), ok: "Crear" });
      if (!name) return colorPanel(t);
      MY_PALS.push({ name: name.trim().slice(0, 30), colors: [p.color.toUpperCase()] }); savePals(); colorPanel(t);
    } }, icon("i-plus"), "Nueva paleta"),
    ...(t === "marker" ? [] : PALETTES.map(([n, cols]) => row(n, cols))),
    el("div", { class: "row" },
      el("button", { class: "btn ghost small", onclick: async () => {
        const c = await pickColor(PHOTO_UI, { title: "Otro color", current: p.color, presets: list.map(x => [x, x]) });
        if (c) pick(c); } }, icon("i-palette"), "Otro color"),
      el("button", { class: "btn ghost small", onclick: () => { closeSheet(); $("#toolOpts").hidden = true; R.picking = t; container.classList.add("picking"); toast("Toca la hoja donde está el color que quieres", 3000); } }, icon("i-drop"), "Tomar de la hoja")),
  ]);
}
function showToolOpts(force = false) {
  const t = R.tool, box = $("#toolOpts"), p = R.toolPrefs[t];
  $("#typeOpts").hidden = t !== "type"; $("#sizePresets").hidden = true; $("#graffitiStyles").hidden = true;
  if (t === "type") {
    // Tipear: la letra y las casillas (solo al tocar Tipear otra vez)
    if (!force) { box.hidden = true; return; }
    box.hidden = false;
    $("#optHint").textContent = ""; $("#optsName").textContent = "Tipear";
    $("#swatches").hidden = true; $("#sizeRange").parentElement.hidden = true; $("#fancyTextBtn").hidden = true; $("#whiteoutBtn").hidden = true;
    $("#typeFontBtn span").textContent = "Letra: " + (typeFont(R.meta?.typeFont)?.name || "la del PDF");
    return;
  }
  const hints = {
    pen: "Dibuja con el dedo o el lápiz. Con dos dedos haces zoom.",
    marker: "Pasa por encima del texto o dibuja libre para resaltar.",
    text: "Toca la página donde quieras escribir una nota.",
    graffiti: "Dibuja una línea y se llena de corazones, estrellas o tus stickers.",
    eraser: "Toca un trazo, nota, imagen o resaltado para borrarlo. Con Partes, pasa el dedo y borra solo ese pedazo.",
  };
  if (!p && t !== "eraser") { box.hidden = true; return; }
  box.hidden = false;
  $("#optsName").textContent = { pen: "Lápiz", marker: "Resaltar", text: "Nota", eraser: "Borrar", graffiti: "Grafiti" }[t] || "";
  $("#optHint").textContent = "";
  if (hints[t] && !R.hintsSeen?.[t]) { R.hintsSeen = { ...(R.hintsSeen || {}), [t]: 1 }; store.setPref("hintsSeen", R.hintsSeen); toast(hints[t], 3200); }
  $("#fancyTextBtn").hidden = t !== "text"; $("#sizePresets").hidden = true; $("#graffitiStyles").hidden = true;
  $("#whiteoutBtn").hidden = t !== "eraser";
  if (t === "eraser") {
    const gs = $("#graffitiStyles"); gs.hidden = false;
    const save = () => { store.setPref("erase", R.erase); showToolOpts(); };
    gs.replaceChildren(
      el("button", { class: "chip", text: "Entero", "aria-pressed": String(!R.erase.part && !R.erase.only), onclick: () => { R.erase.part = false; R.erase.only = false; save(); toast("Toca un trazo y se borra completo", 2600); } }),
      el("button", { class: "chip", text: "Partes", "aria-pressed": String(R.erase.part), onclick: () => { R.erase.part = true; R.erase.only = false; save(); toast("Pasa el dedo y se borra solo esa parte", 3000); } }),
      el("button", { class: "chip", text: "Solo resaltado", "aria-pressed": String(!!R.erase.only && !R.erase.part), onclick: () => { R.erase.part = false; R.erase.only = true; save(); toast("Toca un resaltado: se borra y lo escrito debajo queda", 3000); } }),
      ...(R.erase.part ? ERASE_SIZES.map(([l, v]) => el("button", { class: "chip erase-size", "aria-label": l, title: l, "aria-pressed": String(R.erase.size === v),
        onclick: () => { R.erase.size = v; save(); } }, el("i", { style: `width:${6 + v * 0.8}px;height:${6 + v * 0.8}px` }))) : []));
  }
  const sw = $("#swatches"); sw.replaceChildren(); sw.hidden = !p;
  $("#sizeRange").parentElement.hidden = !p;
  if (!p) return;
  const list = t === "marker" ? MARK_COLORS : PEN_COLORS;
  // en la barra: un botón con el color de ahora que abre todos los colores
  sw.append(el("button", { class: "sw sw-now", style: `background:${p.color}`, "aria-label": "Color: " + p.color, onclick: () => colorPanel(t) }));
  for (const c of list) {
    sw.append(el("button", { class: "sw", style: `background:${c}`, "aria-label": "Color " + c, "aria-pressed": String(c.toLowerCase() === p.color.toLowerCase()),
      onclick: () => { p.color = c; applyToolParams(); showToolOpts(); store.setPref("tools", R.toolPrefs); } }));
  }
  const custom = !list.some(c => c.toLowerCase() === p.color.toLowerCase());
  sw.append(wheelButton(el, { label: "Más colores: rueda y código", pressed: custom, color: custom ? p.color : null, onclick: async () => {
    const c = await pickColor(PHOTO_UI, { title: t === "marker" ? "Color del resaltador" : t === "text" ? "Color de la nota" : "Color del lápiz",
      current: p.color, presets: list.map(x => [x, x]) });
    if (!c) return;
    p.color = c; applyToolParams(); showToolOpts(); store.setPref("tools", R.toolPrefs);
  } }));
  sw.append(el("button", { class: "sw sw-drop", "aria-label": "Cuentagotas: tomar un color de la hoja", title: "Cuentagotas",
    onclick: () => { box.hidden = true; R.picking = t; container.classList.add("picking"); toast("Toca la hoja donde está el color que quieres", 3000); } }, icon("i-drop")));
  const gs = $("#graffitiStyles"); gs.hidden = t !== "graffiti" && t !== "pen" && t !== "marker";
  if (t === "marker") gs.replaceChildren(el("button", { class: "chip", text: "Línea recta", "aria-pressed": String(!!p.straight),
    onclick: () => { p.straight = !p.straight; store.setPref("tools", R.toolPrefs); showToolOpts(); if (p.straight) toast("Arrastra de un punto a otro y el resaltado queda recto", 3000); } }),
    el("button", { class: "chip", text: "Libre", "aria-pressed": String(!!p.free),
      onclick: () => { p.free = !p.free; store.setPref("tools", R.toolPrefs); showToolOpts(); if (p.free) toast("El resaltado va donde pasas el dedo, sin pegarse al texto", 3000); } }));
  if (t === "pen") gs.replaceChildren(...[el("button", { class: "chip", text: "Línea recta", "aria-pressed": String(!!p.straight),
    onclick: () => { p.straight = !p.straight; store.setPref("tools", R.toolPrefs); showToolOpts(); if (p.straight) toast("Arrastra de un punto a otro y queda una línea recta", 3000); } }),
    el("button", { class: "chip", text: "Presión", "aria-pressed": String(p.pressure !== false),
      onclick: () => { p.pressure = p.pressure === false; store.setPref("tools", R.toolPrefs); showToolOpts(); if (p.pressure) toast("Con un lápiz óptico o una tableta, el trazo cambia según cuánto aprietes", 3200); } }),
    pro(el("button", { class: "chip", text: "Forma perfecta", "aria-pressed": String(p.shapes !== false),
      onclick: () => { p.shapes = p.shapes === false; store.setPref("tools", R.toolPrefs); showToolOpts(); if (p.shapes) toast("Dibuja una forma y deja el dedo quieto: se endereza sola", 3200); } })),
    pro(el("button", { class: "chip", text: "Estabilizar", "aria-pressed": String((p.stab || 0) > 0),
      onclick: () => { p.stab = (p.stab || 0) > 0 ? 0 : (p.stabLast || 45); store.setPref("tools", R.toolPrefs); showToolOpts(); if (p.stab) toast("El trazo se suaviza mientras escribes: la letra sale más prolija", 3200); } })),
    pro(el("button", { class: "chip", text: "Lupa", "aria-pressed": String(ZB.on),
      onclick: () => { zoomBoxToggle(); showToolOpts(); } })),
    pro(el("button", { class: "chip", text: "Pincel: " + brushName(p.tex) + ((p.taper || 0) > 0 ? " · puntas finas" : ""), "aria-pressed": String((!!p.tex && p.tex !== "liso") || (p.taper || 0) > 0),
      onclick: () => brushSheet() })),
    !LITE && (p.stab || 0) > 0 ? el("label", { class: "stab-row" }, el("small", { text: "Suave" }),
      (() => { const r = el("input", { type: "range", min: "10", max: "90", step: "5", value: String(p.stab), "aria-label": "Cuánto se estabiliza el trazo" });
        r.onchange = () => { p.stab = p.stabLast = +r.value; store.setPref("tools", R.toolPrefs); }; return r; })(), el("small", { text: "Más" })) : ""].filter(Boolean));
  if (t === "graffiti") gs.replaceChildren(...GRAFFITI.map(([k, l]) => el("button", { class: "chip", text: l, "aria-label": k, "aria-pressed": String(p.style === k),
    onclick: async () => {
      if (k === "sticker") { const url = await pickStickerFor(); if (!url) return; p.sticker = url; }
      p.style = k; store.setPref("tools", R.toolPrefs); showToolOpts(); } })));
  const sp = $("#sizePresets"); sp.hidden = t !== "text";
  if (t === "text") sp.replaceChildren(...[["Título", 30], ["Subtítulo", 20], ["Texto", 13]].map(([l, v]) => el("button", { class: "chip", text: l, "aria-pressed": String(+p.size === v),
    onclick: () => { p.size = v; applyToolParams(); store.setPref("tools", R.toolPrefs); showToolOpts(); } })));
  const r = $("#sizeRange");
  const ranges = { pen: [1, 12], marker: [6, 30], text: [8, 40], graffiti: [8, 40] };
  [r.min, r.max] = ranges[t]; r.value = p.size;
  $("#sizeLabel").textContent = t === "text" ? "Tamaño" : "Grosor";
}
{ // la hoja no queda debajo de la barra de herramientas
  let last = -1;
  const fit = () => {
    const d = document.querySelector(".dock-wrap"); if (!d || $("#reader").hidden) return;
    const h = $("#reader").classList.contains("lectura") ? 0 : Math.max(0, Math.round(innerHeight - d.getBoundingClientRect().top + 6));
    if (h === last) return; last = h;
    $("#reader").style.setProperty("--dock-h", h + "px");
    if (R.viewer) requestAnimationFrame(() => { const s = R.viewer.currentScaleValue; if (typeof s === "string" && /page|auto/.test(s)) R.viewer.currentScaleValue = s; });
  };
  new ResizeObserver(fit).observe(document.querySelector(".dock-wrap"));
  addEventListener("resize", fit);
  new MutationObserver(fit).observe($("#reader"), { attributes: true, attributeFilter: ["class", "hidden"] });
}
/* ---------- notas de voz ----------
   Se graban con el micrófono y quedan como un botoncito sobre la hoja (fuera del PDF): se tocan
   para escuchar, se arrastran para moverlas y con ⋯ se renombran o borran. El audio se guarda
   en este dispositivo, junto al cuaderno. */
async function recordSheet() {
  if (!R.viewer) return;
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { toast("Este navegador no deja grabar audio"); return; }
  const page = R.viewer.currentPageNumber;
  let rec = null, chunks = [], t0 = 0, timer = 0, stream = null, blob = null;
  const time = el("div", { class: "rec-time", text: "0:00" });
  const btn = el("button", { class: "rec-btn", "aria-label": "Grabar" }, el("span"));
  const save = el("div", { class: "rec-save", hidden: true });
  const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  const stopAll = () => { clearInterval(timer); stream?.getTracks().forEach(t => t.stop()); stream = null; };
  btn.onclick = async () => {
    if (rec?.state === "recording") { rec.stop(); return; }
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch { toast("No me dejaron usar el micrófono. Revisa el permiso de la app.", 4000); return; }
    chunks = []; rec = new MediaRecorder(stream);
    rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      stopAll(); btn.classList.remove("on");
      blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
      const dur = (Date.now() - t0) / 1000, n = (R.meta.audios || []).length + 1;
      const name = el("input", { type: "text", value: `Audio ${n}`, maxlength: "40", "aria-label": "Nombre del audio" });
      const player = el("audio", { controls: true, src: URL.createObjectURL(blob) });
      save.replaceChildren(player, el("label", { class: "field" }, "Nombre", name),
        el("div", { class: "row end" },
          el("button", { class: "btn ghost small", onclick: () => { save.hidden = true; blob = null; time.textContent = "0:00"; } }, "Grabar de nuevo"),
          el("button", { class: "btn small", onclick: async () => {
            const a = { id: store.newId(), page, name: name.value.trim() || `Audio ${n}`, dur: Math.round(dur), x: 0.72, y: 0.04 + ((R.meta.audios || []).filter(x => x.page === page).length % 8) * 0.06 };
            await store.putFile("audio:" + a.id, blob);
            (R.meta.audios ||= []).push(a); await store.putDoc(R.meta);
            closeSheet(); refreshAudioChips(); toast("Audio guardado en la hoja " + page);
          } }, "Guardar en la hoja")));
      save.hidden = false;
    };
    rec.start(); t0 = Date.now(); btn.classList.add("on"); save.hidden = true;
    timer = setInterval(() => { time.textContent = fmt((Date.now() - t0) / 1000); }, 250);
  };
  openSheet("Nota de voz", [
    el("p", { class: "muted small-hint", text: `Se guarda en la hoja ${page}. Toca el círculo para empezar y otra vez para terminar.` }),
    el("div", { class: "rec-box" }, btn, time), save,
  ], () => { if (rec?.state === "recording") { rec.onstop = null; rec.stop(); } stopAll(); });
}
let audioNow = null; // { id, el: HTMLAudioElement, chip }
function refreshAudioChips() { document.querySelectorAll("#viewer .page").forEach(p => renderAudioChips(p, +p.dataset.pageNumber)); }
function renderAudioChips(div, n) {
  if (!div || !R.meta) return;
  div.querySelector(".audio-layer")?.remove();
  const list = (R.meta.audios || []).filter(a => a.page === n);
  if (!list.length) return;
  const layer = el("div", { class: "audio-layer" });
  for (const a of list) {
    const chip = el("div", { class: "audio-chip" + (audioNow?.id === a.id ? " playing" : ""), style: `left:${a.x * 100}%;top:${a.y * 100}%` },
      el("button", { class: "ac-play", "aria-label": "Escuchar " + a.name }, icon(audioNow?.id === a.id ? "i-pause" : "i-play")),
      el("span", { class: "ac-name", text: a.name }),
      el("button", { class: "ac-more", "aria-label": "Opciones de " + a.name, onclick: e => { e.stopPropagation(); audioMenu(a); } }, icon("i-dots")));
    chip.querySelector(".ac-play").onclick = () => playAudio(a);
    // arrastrar para moverlo (el toque corto escucha)
    chip.addEventListener("pointerdown", e => {
      if (e.target.closest(".ac-more")) return;
      e.stopPropagation();
      const b = div.getBoundingClientRect();
      const d = { sx: e.clientX, sy: e.clientY, x: a.x, y: a.y, w: b.width, h: b.height, moved: false };
      const move = ev => {
        const dx = ev.clientX - d.sx, dy = ev.clientY - d.sy;
        if (!d.moved && Math.hypot(dx, dy) < 8) return;
        d.moved = true; ev.preventDefault();
        a.x = Math.min(0.85, Math.max(0.12, d.x + dx / d.w)); a.y = Math.min(0.97, Math.max(0, d.y + dy / d.h));
        chip.style.left = a.x * 100 + "%"; chip.style.top = a.y * 100 + "%";
      };
      const up = () => {
        removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up);
        if (d.moved) { store.putDoc(R.meta); const p = chip.querySelector(".ac-play"); p.dataset.skip = "1"; setTimeout(() => delete p.dataset.skip, 60); }
      };
      addEventListener("pointermove", move, { passive: false }); addEventListener("pointerup", up); addEventListener("pointercancel", up);
    });
    chip.querySelector(".ac-play").addEventListener("click", e => { if (e.currentTarget.dataset.skip) e.stopImmediatePropagation(); }, true);
    layer.append(chip);
  }
  div.append(layer);
}
async function playAudio(a) {
  if (audioNow?.id === a.id) { audioNow.el.pause(); audioNow = null; refreshAudioChips(); return; }
  audioNow?.el.pause();
  const blob = await store.getFile("audio:" + a.id);
  if (!blob) { toast("No encontré ese audio en este dispositivo"); return; }
  const au = new Audio(URL.createObjectURL(blob));
  audioNow = { id: a.id, el: au };
  au.onended = () => { if (audioNow?.id === a.id) { audioNow = null; refreshAudioChips(); } };
  au.play().catch(() => toast("No se pudo reproducir"));
  refreshAudioChips();
}
function audioMenu(a) {
  openSheet(a.name, [
    menuItem("i-play", audioNow?.id === a.id ? "Pausar" : "Escuchar", () => playAudio(a), { sub: a.dur ? `Dura ${Math.floor(a.dur / 60)}:${String(a.dur % 60).padStart(2, "0")}` : null }),
    menuItem("i-note", "Cambiar nombre", async () => {
      const n = await ask("Cambiar nombre", { label: "Nombre del audio", value: a.name });
      if (n && n.trim()) { a.name = n.trim(); await store.putDoc(R.meta); refreshAudioChips(); }
    }),
    menuItem("i-download", "Descargar", async () => {
      const blob = await store.getFile("audio:" + a.id); if (!blob) return;
      downloadBlob(blob, safeName(a.name).replace(/\.pdf$/i, "") + (blob.type.includes("mp4") ? ".m4a" : blob.type.includes("ogg") ? ".ogg" : ".webm"));
    }),
    menuItem("i-trash", "Borrar", async () => {
      if (!await confirmBox(`¿Borrar "${a.name}"?`, "Se borra la grabación.", "Borrar", true)) return;
      if (audioNow?.id === a.id) { audioNow.el.pause(); audioNow = null; }
      R.meta.audios = R.meta.audios.filter(x => x !== a); await store.putDoc(R.meta);
      await store.deleteFile("audio:" + a.id); refreshAudioChips();
    }, { danger: true }),
  ]);
}

/* ---------- videos en las hojas ----------
   Se guardan en este dispositivo, junto al cuaderno (no son un link). En la hoja queda un recuadro
   con la primera imagen: se toca para verlo, se arrastra para moverlo y se agranda desde la esquina.
   Al exportar el PDF va la imagen del recuadro, porque casi ningún lector de PDF reproduce videos. */
const VIDEO_MAX_S = 180, VIDEO_MAX_MB = 120;
function pickVideo() {
  if (!R.viewer) return;
  const inp = el("input", { type: "file", accept: "video/*", hidden: true });
  inp.onchange = () => { const f = inp.files[0]; inp.remove(); if (f) addVideo(f); };
  document.body.append(inp); inp.click();
}
function videoInfo(file) {
  return new Promise((resolve, reject) => {
    const v = document.createElement("video"), url = URL.createObjectURL(file);
    v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = url;
    const fail = () => { URL.revokeObjectURL(url); reject(new Error("no se pudo leer el video")); };
    v.onerror = fail;
    v.onloadedmetadata = () => { v.currentTime = Math.min(0.3, (v.duration || 1) / 2); };
    v.onseeked = () => {
      const w = v.videoWidth || 640, h = v.videoHeight || 360, k = Math.min(1, 640 / Math.max(w, h));
      const c = document.createElement("canvas"); c.width = Math.round(w * k); c.height = Math.round(h * k);
      c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
      const poster = c.toDataURL("image/jpeg", 0.82);
      URL.revokeObjectURL(url);
      resolve({ dur: v.duration, ar: h / w, poster });
    };
    setTimeout(fail, 20000);
  });
}
async function addVideo(file, at = null) {
  if (file.size > VIDEO_MAX_MB * 1024 * 1024) { toast(`Ese video pesa mucho (más de ${VIDEO_MAX_MB} MB). Recórtalo en la galería y vuelve a probar.`, 5000); return; }
  busy(true, "Preparando el video…");
  try {
    const info = await videoInfo(file);
    if (info.dur > VIDEO_MAX_S + 1) { busy(false); toast("Ese video dura más de 3 minutos. Recórtalo en la galería y vuelve a probar.", 5000); return; }
    const page = R.viewer.currentPageNumber, n = (R.meta.videos || []).length + 1;
    const w = 0.5, pv = R.viewer.getPageView(page - 1), pr = pv ? pv.viewport.height / pv.viewport.width : 1.414;
    const hFrac = Math.min(0.6, w * info.ar / pr);
    const vd = { id: store.newId(), page, name: (file.name || "").replace(/\.[^.]+$/, "").slice(0, 40) || `Video ${n}`, dur: Math.round(info.dur),
      ar: info.ar, poster: info.poster, x: 0.25, y: Math.max(0.04, 0.4 - hFrac / 2), w: hFrac < w * info.ar / pr ? hFrac * pr / info.ar : w };
    if (at) { Object.assign(vd, { page: at.page, x: at.x, y: at.y, w: at.w, frame: at.frame }); vd.framePoster = await framedPoster(vd); }
    await store.putFile("video:" + vd.id, file);
    (R.meta.videos ||= []).push(vd); await store.putDoc(R.meta);
    store.askPersistence?.();
    busy(false); refreshVideos(); toast(at ? "Video en el marco. Tócalo para verlo." : "Video guardado en la hoja " + page + ". Tócalo para verlo.");
    return vd;
  } catch (e) { busy(false); console.error(e); toast("No pude usar ese video: " + e.message, 4000); }
}
function refreshVideos() { document.querySelectorAll("#viewer .page").forEach(p => renderVideos(p, +p.dataset.pageNumber)); }
function renderVideos(div, n) {
  if (!div || !R.meta) return;
  div.querySelector(".video-layer")?.remove();
  const list = (R.meta.videos || []).filter(v => v.page === n);
  if (!list.length) return;
  const layer = el("div", { class: "video-layer" });
  for (const v of list) {
    const framed = !!(v.frame && v.framePoster);
    const card = el("div", { class: "video-card" + (framed ? " framed" : ""), style: `left:${v.x * 100}%;top:${v.y * 100}%;width:${v.w * 100}%;aspect-ratio:${framed ? v.frameAr : 1 / (v.ar || 0.5625)};transform:rotate(${v.rot || 0}deg)` },
      el("img", { src: framed ? v.framePoster : v.poster, alt: "" }),
      el("span", { class: "vc-play", "aria-hidden": "true" }, icon("i-play")),
      el("span", { class: "vc-name", text: v.name }),
      el("button", { class: "vc-more", "aria-label": "Opciones de " + v.name, onclick: e => { e.stopPropagation(); videoMenu(v); } }, icon("i-dots")),
      el("span", { class: "vc-size", "aria-label": "Agrandar o achicar" }));
    // arrastrar mueve; desde la esquina, cambia el tamaño; un toque corto lo reproduce
    card.addEventListener("pointerdown", e => {
      if (e.target.closest(".vc-more")) return;
      e.stopPropagation(); e.preventDefault();
      const b = div.getBoundingClientRect(), resize = !!e.target.closest(".vc-size");
      const d = { sx: e.clientX, sy: e.clientY, x: v.x, y: v.y, w: v.w, moved: false };
      const move = ev => {
        const dx = ev.clientX - d.sx, dy = ev.clientY - d.sy;
        if (!d.moved && Math.hypot(dx, dy) < 8) return;
        d.moved = true; ev.preventDefault();
        if (resize) { v.w = Math.min(0.95 - v.x, Math.max(0.18, d.w + dx / b.width)); card.style.width = v.w * 100 + "%"; }
        else { v.x = Math.min(1 - v.w, Math.max(0, d.x + dx / b.width)); v.y = Math.min(0.97, Math.max(0, d.y + dy / b.height)); card.style.left = v.x * 100 + "%"; card.style.top = v.y * 100 + "%"; }
      };
      const up = () => {
        removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up);
        if (d.moved) store.putDoc(R.meta); else if (!resize) playVideo(v);
      };
      addEventListener("pointermove", move, { passive: false }); addEventListener("pointerup", up); addEventListener("pointercancel", up);
    });
    layer.append(card);
  }
  div.append(layer);
}
async function playVideo(v) {
  const blob = await store.getFile("video:" + v.id);
  if (!blob) { toast("No encontré ese video en este dispositivo"); return; }
  const url = URL.createObjectURL(blob);
  const vid = el("video", { src: url, controls: true, autoplay: true, playsinline: true });
  const close = () => { vid.pause(); URL.revokeObjectURL(url); ov.remove(); removeEventListener("keydown", esc); };
  const esc = e => { if (e.key === "Escape") close(); };
  const ov = el("div", { class: "video-viewer", onclick: e => { if (e.target === ov) close(); } },
    el("button", { class: "icon-btn vv-close", "aria-label": "Cerrar", onclick: close }, icon("i-close")),
    el("div", { class: "vv-name", text: v.name }), vid);
  document.body.append(ov); addEventListener("keydown", esc);
  vid.play?.().catch(() => {});
}
function videoMenu(v) {
  const fmt = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  openSheet(v.name, [
    menuItem("i-play", "Ver", () => { closeSheet(); playVideo(v); }, { sub: v.dur ? `Dura ${fmt(v.dur)}` : null, keep: true }),
    menuItem("i-redo", "Tamaño y giro", () => { closeSheet(); videoTurnPill(v); }, { keep: true, sub: "Agrandarlo, achicarlo o girarlo" }),
    menuItem("i-image", v.frame ? "Cambiar el marco" : "Poner en un marco", () => videoFrameSheet(v), { keep: true, sub: "Polaroid, círculo, corazón y más" }),
    menuItem("i-note", "Cambiar nombre", async () => {
      const n = await ask("Cambiar nombre", { label: "Nombre del video", value: v.name });
      if (n && n.trim()) { v.name = n.trim().slice(0, 40); await store.putDoc(R.meta); refreshVideos(); }
    }),
    menuItem("i-download", "Descargar", async () => {
      const blob = await store.getFile("video:" + v.id); if (!blob) return;
      downloadBlob(blob, safeName(v.name).replace(/\.pdf$/i, "") + (blob.type.includes("webm") ? ".webm" : blob.type.includes("quicktime") ? ".mov" : ".mp4"));
    }),
    menuItem("i-trash", "Borrar", async () => {
      if (!await confirmBox(`¿Borrar "${v.name}"?`, "Se borra el video de la hoja y de este dispositivo.", "Borrar", true)) return;
      R.meta.videos = R.meta.videos.filter(x => x !== v); await store.putDoc(R.meta);
      await store.deleteFile("video:" + v.id).catch(() => {}); refreshVideos();
    }, { danger: true }),
  ]);
}
/* el video dentro de un marco: la imagen del video recortada a la forma, con el marco y la sombra */
async function framedPoster(v) {
  if (!v.frame) { delete v.frameAr; return null; }
  const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = v.poster; });
  const sl = frameSlot(v.frame), W = 600, H = Math.round(W / sl.aspect);
  const ph = document.createElement("canvas"); ph.width = W; ph.height = H;
  const g = ph.getContext("2d");
  shapePath(g, sl.shape, W, H); g.clip();
  const k = Math.max(W / img.width, H / img.height);
  g.drawImage(img, (W - img.width * k) / 2, (H - img.height * k) / 2, img.width * k, img.height * k);
  const cv = frameCanvas(v.frame, ph, 600);
  v.frameAr = cv.width / cv.height;
  return cv.toDataURL("image/png");
}
function videoFrameSheet(v) {
  const pick = async id => {
    closeSheet();
    v.frame = id || undefined;
    v.framePoster = id ? await framedPoster(v) : undefined;
    if (!id) delete v.frameAr;
    await store.putDoc(R.meta); refreshVideos();
  };
  openSheet("Marco del video", [
    el("div", { class: "frames-grid" }, ...FRAMES.map(([id, name]) => {
      const cv = frameCanvas(id, null, 160); cv.className = "frame-thumb";
      return el("button", { class: "frame-pick", "aria-label": name, "aria-pressed": String(v.frame === id), onclick: () => pick(id) }, cv, el("span", { text: name }));
    })),
    v.frame ? el("div", { class: "row end" }, el("button", { class: "btn ghost small", onclick: () => pick(null) }, "Sin marco")) : null,
  ]);
}
/* tamaño y giro del video, con vista en vivo */
function videoTurnPill(v) {
  hideTurnPill();
  const card = [...document.querySelectorAll(`#viewer .page[data-page-number="${v.page}"] .video-card`)].find(c => c.querySelector("img")?.getAttribute("src") === (v.frame && v.framePoster ? v.framePoster : v.poster));
  if (!card) return;
  const was = { w: v.w, rot: v.rot || 0 };
  const show = () => { card.style.width = v.w * 100 + "%"; card.style.transform = `rotate(${v.rot || 0}deg)`; val.textContent = (v.rot || 0) + "°"; };
  const size = el("input", { type: "range", min: "0.12", max: "0.95", step: "0.01", value: String(v.w), "aria-label": "Tamaño" });
  const turn = el("input", { type: "range", min: "-180", max: "180", step: "1", value: String(v.rot || 0), "aria-label": "Girar" });
  size.oninput = () => { v.w = +size.value; show(); };
  turn.oninput = () => { v.rot = +turn.value; show(); };
  const val = el("span", { class: "turn-val" });
  const done = async keep => { if (!keep) { v.w = was.w; v.rot = was.rot; show(); } else await store.putDoc(R.meta); pill.remove(); turnPill = null; };
  const pill = el("div", { class: "turn-pill turn-pill-2", role: "toolbar", "aria-label": "Tamaño y giro del video" },
    el("label", { class: "tp-row" }, el("small", { text: "Tamaño" }), size),
    el("label", { class: "tp-row" }, el("small", { text: "Girar" }), turn, val),
    el("div", { class: "tp-row" }, el("button", { class: "btn ghost small", onclick: () => done(false) }, "Cancelar"), el("button", { class: "btn small", onclick: () => done(true) }, "Listo")));
  turnPill = { pill, node: null, onScroll: () => {} };
  document.body.append(pill); show();
  Object.assign(pill.style, { left: "50%", bottom: "96px", transform: "translateX(-50%)" });
}
/* al exportar: la imagen de cada video en su lugar */
async function withVideoPosters(bytes, first = 1, last = Infinity) {
  const list = (R.meta?.videos || []).filter(v => v.page >= first && v.page <= last && v.poster);
  if (!list.length) return bytes;
  const items = [];
  for (const v of list) {
    const pv = R.viewer?.getPageView(v.page - 1), pr = pv ? pv.viewport.height / pv.viewport.width : 1.414;
    const framed = !!(v.frame && v.framePoster), ar = framed ? 1 / v.frameAr : (v.ar || 0.5625);
    const h = v.w * ar / pr;
    if (!framed && !v.rot) {
      const jpg = Uint8Array.from(atob(v.poster.split(",")[1]), c => c.charCodeAt(0));
      items.push({ page: v.page - first, x: v.x, y: v.y, w: v.w, h, jpg });
      continue;
    }
    // con marco o girado: se dibuja tal cual se ve y va como PNG (con transparencia)
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = framed ? v.framePoster : v.poster; });
    const a = (v.rot || 0) * Math.PI / 180, c = Math.abs(Math.cos(a)), sn = Math.abs(Math.sin(a));
    const bw = img.width, bh = img.width * ar, W = Math.ceil(bw * c + bh * sn), H = Math.ceil(bw * sn + bh * c);
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const g = cv.getContext("2d"); g.translate(W / 2, H / 2); g.rotate(a); g.drawImage(img, -bw / 2, -bh / 2, bw, bh);
    const png = new Uint8Array(await (await new Promise(r => cv.toBlob(r, "image/png"))).arrayBuffer());
    const nw = v.w * W / bw, nh = h * H / bh;
    items.push({ page: v.page - first, x: v.x + (v.w - nw) / 2, y: v.y + (h - nh) / 2, w: nw, h: nh, png });
  }
  return (await pageOp("placeImages", bytes, items)).bytes;
}

/* ---------- tarjetas de estudio: pregunta de un lado, respuesta del otro ----------
   Van sobre la hoja (se tocan para darlas vuelta y se arrastran) y se repasan todas juntas desde ⋯. */
function refreshCards() { document.querySelectorAll("#viewer .page").forEach(p => renderCards(p, +p.dataset.pageNumber)); }
function renderCards(div, n) {
  if (!div || !R.meta) return;
  div.querySelector(".fc-layer")?.remove();
  const list = (R.meta.cards || []).filter(c => c.page === n);
  if (!list.length) return;
  const layer = el("div", { class: "fc-layer" });
  for (const c of list) {
    const card = el("div", { class: "fcard", style: `left:${c.x * 100}%;top:${c.y * 100}%;--fc:${c.color}` },
      el("div", { class: "fc-inner" },
        el("div", { class: "fc-face fc-front" }, el("small", { text: "Pregunta" }), el("p", { text: c.front })),
        el("div", { class: "fc-face fc-back" }, el("small", { text: "Respuesta" }), el("p", { text: c.back }))),
      el("button", { class: "fc-more", "aria-label": "Opciones de la tarjeta", onclick: e => { e.stopPropagation(); cardMenu(c); } }, icon("i-dots")));
    card.addEventListener("pointerdown", e => {
      if (e.target.closest(".fc-more")) return;
      e.stopPropagation();
      const b = div.getBoundingClientRect();
      const d = { sx: e.clientX, sy: e.clientY, x: c.x, y: c.y, w: b.width, h: b.height, moved: false };
      const move = ev => {
        const dx = ev.clientX - d.sx, dy = ev.clientY - d.sy;
        if (!d.moved && Math.hypot(dx, dy) < 8) return;
        d.moved = true; ev.preventDefault();
        c.x = Math.min(0.8, Math.max(0.2, d.x + dx / d.w)); c.y = Math.min(0.9, Math.max(0, d.y + dy / d.h));
        card.style.left = c.x * 100 + "%"; card.style.top = c.y * 100 + "%";
      };
      const up = () => {
        removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up);
        if (d.moved) store.putDoc(R.meta); else card.classList.toggle("flipped");
      };
      addEventListener("pointermove", move, { passive: false }); addEventListener("pointerup", up); addEventListener("pointercancel", up);
    });
    layer.append(card);
  }
  div.append(layer);
}
function cardEditor(c = null) {
  if (!R.viewer) return;
  const front = el("textarea", { rows: "3", maxlength: "300", placeholder: "Ej: ¿Qué es la Bauhaus?" }); front.value = c?.front || "";
  const back = el("textarea", { rows: "4", maxlength: "600", placeholder: "La respuesta" }); back.value = c?.back || "";
  let color = c?.color || TAG_COLORS[5];
  const dots = el("div", { class: "tag-colors" }, ...TAG_COLORS.map(k => el("button", { class: "tag-color" + (k === color ? " on" : ""), style: `background:${k}`, "aria-label": "Color " + k, onclick: e => {
    color = k; dots.querySelectorAll(".tag-color").forEach(b => b.classList.toggle("on", b === e.currentTarget)); } })));
  openSheet(c ? "Editar tarjeta" : "Tarjeta de estudio", [
    el("label", { class: "field" }, "Frente: la pregunta", front),
    el("label", { class: "field" }, "Dorso: la respuesta", back),
    dots,
    el("div", { class: "row end" }, el("button", { class: "btn small", onclick: oneTap(async () => {
      if (!front.value.trim() || !back.value.trim()) { toast("Escribe la pregunta y la respuesta"); return; }
      R.meta.cards ||= [];
      if (c) Object.assign(c, { front: front.value.trim(), back: back.value.trim(), color });
      else {
        const n = R.viewer.currentPageNumber, same = R.meta.cards.filter(x => x.page === n).length;
        R.meta.cards.push({ id: "c" + Date.now().toString(36), page: n, front: front.value.trim(), back: back.value.trim(), color, x: 0.5, y: Math.min(0.78, 0.06 + same * 0.2) });
      }
      await store.putDoc(R.meta); closeSheet(); refreshCards();
      toast(c ? "Tarjeta cambiada" : "Tarjeta lista. Tócala para darla vuelta");
    }) }, c ? "Guardar" : "Agregar")),
  ]);
  setTimeout(() => front.focus(), 200);
}
function cardMenu(c) {
  openSheet("Tarjeta", [
    menuItem("i-note", "Editar", () => cardEditor(c)),
    menuItem("i-card", "Repasar las de este cuaderno", () => reviewCards()),
    menuItem("i-trash", "Borrar", async () => {
      if (!await confirmBox("¿Borrar la tarjeta?", c.front, "Borrar", true)) return;
      R.meta.cards = R.meta.cards.filter(x => x !== c); await store.putDoc(R.meta); refreshCards();
    }, { danger: true }),
  ]);
}
/* Repaso: una por una, mezcladas; las que no sabías vuelven al final */
function reviewCards(only = null) {
  const all = only || (R.meta?.cards || []);
  if (!all.length) { toast("Este cuaderno no tiene tarjetas"); return; }
  const deck = [...all].sort(() => Math.random() - 0.5), total = deck.length, missed = [];
  let i = 0, knew = 0;
  const ov = el("div", { class: "fc-review", role: "dialog", "aria-label": "Repasar tarjetas" });
  const count = el("div", { class: "fcr-count" });
  const big = el("div", { class: "fcard big" });
  const actions = el("div", { class: "fcr-actions" });
  const close = () => ov.remove();
  const show = () => {
    if (i >= deck.length) return end();
    const c = deck[i];
    count.textContent = `${i + 1} de ${deck.length}`;
    big.className = "fcard big"; big.style.setProperty("--fc", c.color);
    big.replaceChildren(el("div", { class: "fc-inner" },
      el("div", { class: "fc-face fc-front" }, el("small", { text: "Pregunta" }), el("p", { text: c.front })),
      el("div", { class: "fc-face fc-back" }, el("small", { text: "Respuesta" }), el("p", { text: c.back }))));
    actions.replaceChildren(el("button", { class: "btn", onclick: () => big.classList.add("flipped") }, "Ver respuesta"));
    big.onclick = () => { big.classList.toggle("flipped"); if (big.classList.contains("flipped")) answerBtns(); };
  };
  const answerBtns = () => actions.replaceChildren(
    el("button", { class: "btn ghost", onclick: () => { missed.push(deck[i]); i++; show(); } }, "Otra vez"),
    el("button", { class: "btn", onclick: () => { knew++; i++; show(); } }, "La sabía"));
  actions.addEventListener("click", e => { if (e.target.textContent === "Ver respuesta") answerBtns(); });
  const end = () => {
    big.className = "fcard big done"; big.onclick = null;
    big.replaceChildren(el("div", { class: "fcr-end" }, el("p", { class: "fcr-score", text: `${knew} de ${total}` }), el("p", { text: missed.length ? "Te quedaron algunas para repasar." : "¡Las sabías todas!" })));
    count.textContent = "Terminaste";
    actions.replaceChildren(...[
      missed.length ? el("button", { class: "btn", onclick: () => { close(); reviewCards(missed); } }, "Repasar las que faltaron") : null,
      el("button", { class: "btn ghost", onclick: close }, "Cerrar")].filter(Boolean));
  };
  ov.append(el("div", { class: "fcr-top" }, count, el("button", { class: "icon-btn", "aria-label": "Cerrar", onclick: close }, icon("i-close"))), big, actions);
  document.body.append(ov);
  show();
}

/* ---------- pluma de grafiti: a lo largo del trazo se ponen corazones, estrellas, puntos, flores o un sticker.
   Cada trazo queda como una sola imagen en la hoja (se mueve, se deshace y sale en el PDF). */
const GRAFFITI = [["corazon", "♥"], ["estrella", "★"], ["punto", "●"], ["flor", "✿"], ["sticker", "Sticker"]];
function drawGraffitiMark(g, kind, x, y, s, color, img, rot) {
  g.save(); g.translate(x, y); g.rotate(rot); g.fillStyle = color;
  if (kind === "sticker" && img) { const k = s / Math.max(img.width, img.height); g.drawImage(img, -img.width * k / 2, -img.height * k / 2, img.width * k, img.height * k); }
  else if (kind === "corazon") { const r = s / 2; g.beginPath(); g.moveTo(0, r * 0.8); g.bezierCurveTo(-r * 1.3, -r * 0.1, -r * 0.6, -r * 1.05, 0, -r * 0.35); g.bezierCurveTo(r * 0.6, -r * 1.05, r * 1.3, -r * 0.1, 0, r * 0.8); g.fill(); }
  else if (kind === "estrella") { const R1 = s / 2, R2 = R1 * 0.45; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? R2 : R1; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath(); g.fill(); }
  else if (kind === "flor") { const r = s * 0.22; for (let i = 0; i < 5; i++) { const a = i * 2 * Math.PI / 5; g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r, r * 1.05, 0, 7); g.fill(); } g.fillStyle = "#FFF1A8"; g.beginPath(); g.arc(0, 0, r * 0.8, 0, 7); g.fill(); }
  else { g.beginPath(); g.arc(0, 0, s * 0.32, 0, 7); g.fill(); }
  g.restore();
}
async function pickStickerFor() {
  const urls = await allStickers(store);
  return new Promise(res => {
    let done = false; const fin = v => { if (!done) { done = true; res(v); } };
    openSheet("Sticker para el grafiti", [
      el("div", { class: "stickers" }, ...urls.map(u => el("button", { class: "stk", onclick: () => { fin(u); closeSheet(); } }, el("img", { src: u, alt: "", loading: "lazy" })))),
    ], () => fin(null));
  });
}
const loadImg = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
{
  let st = null, saving = Promise.resolve(), gfImg = {};
  container.addEventListener("pointerdown", async e => {
    if (R.tool !== "graffiti" || !R.viewer || (e.pointerType === "mouse" && e.button !== 0)) return;
    if (st) { st.cancel(); return; } // segundo dedo: zoom, no grafiti
    const pg = e.target.closest?.(".page"); if (!pg) return;
    e.preventDefault(); e.stopPropagation();
    try { R.ui?.unselectAll?.(); } catch {}
    const p = R.toolPrefs.graffiti, b = pg.getBoundingClientRect(), dpr = Math.min(3, devicePixelRatio || 1);
    const cv = el("canvas", { class: "graffiti-live" }); cv.width = Math.round(b.width * dpr); cv.height = Math.round(b.height * dpr);
    pg.append(cv);
    const g = cv.getContext("2d"); g.scale(dpr, dpr);
    const s = p.size / 595 * b.width, gap = s * 1.15;
    // el sticker queda guardado: antes se cargaba de nuevo en cada trazo y el grafiti tardaba en aparecer
    let img = null; if (p.style === "sticker" && p.sticker) { if (gfImg.src !== p.sticker) gfImg = { src: p.sticker, img: loadImg(p.sticker).catch(() => null) }; img = await gfImg.img; }
    const marks = []; let last = null, acc = 0;
    const put = (x, y) => { const rot = p.style === "punto" || p.style === "corazon" ? 0 : (Math.random() - 0.5) * 0.6; marks.push([x, y, rot]); drawGraffitiMark(g, p.style, x, y, s, p.color, img, rot); };
    const at = ev => [ev.clientX - b.left, ev.clientY - b.top];
    const first = at(e); put(...first); last = first;
    const move = ev => {
      if (ev.pointerId !== e.pointerId) return;
      ev.preventDefault();
      const [x, y] = at(ev); let dx = x - last[0], dy = y - last[1], d = Math.hypot(dx, dy);
      while (acc + d >= gap) { const k = (gap - acc) / d; const nx = last[0] + dx * k, ny = last[1] + dy * k; put(nx, ny); last = [nx, ny]; dx = x - nx; dy = y - ny; d = Math.hypot(dx, dy); acc = 0; }
      acc += d; last = [x, y];
    };
    // el dibujo en vivo se queda en la hoja hasta que el grafiti guardado ya se ve: así no desaparece unos segundos
    const stop = keep => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); if (!keep) cv.remove(); st = null; };
    const up = async ev => {
      if (ev.pointerId !== e.pointerId) return;
      if (ev.type === "pointercancel" && marks.length < 3) { stop(); return; }
      stop(true);
      // un trazo por vez: el siguiente espera a que este quede guardado
      let done; const prev = saving; saving = new Promise(r => done = r);
      await prev;
      try {
      // recorte justo alrededor del trazo, en buena resolución
      const pad = s * 0.7;
      const xs = marks.map(m => m[0]), ys = marks.map(m => m[1]);
      const L = Math.max(0, Math.min(...xs) - pad), T = Math.max(0, Math.min(...ys) - pad), Rr = Math.min(b.width, Math.max(...xs) + pad), B = Math.min(b.height, Math.max(...ys) + pad);
      const k = Math.max(2, dpr), out = document.createElement("canvas"); out.width = Math.ceil((Rr - L) * k); out.height = Math.ceil((B - T) * k);
      const og = out.getContext("2d"); og.scale(k, k); og.translate(-L, -T);
      for (const [x, y, rot] of marks) drawGraffitiMark(og, p.style, x, y, s, p.color, img, rot);
      const file = new File([await new Promise(r => out.toBlob(r, "image/png"))], "grafiti.png", { type: "image/png" });
      const ed = await addStampAt(file, +pg.dataset.pageNumber - 1, L / b.width, T / b.height, (Rr - L) / b.width, (B - T) / b.height);
      R.ui?.unselectAll?.();
      await stampShown(ed);
      if (R.tool === "graffiti") await setMode(ED.NONE);
      markDirty();
      } finally { done(); requestAnimationFrame(() => requestAnimationFrame(() => cv.remove())); }
    };
    st = { cancel: () => stop() };
    addEventListener("pointermove", move, { passive: false }); addEventListener("pointerup", up); addEventListener("pointercancel", up);
  }, true);
}

/* ---------- trazo estabilizado: suaviza el temblor de la mano en tiempo real ----------
   El trazo sigue al dedo con un poco de retraso (como un pincel atado con un hilo): las vueltas
   chiquitas del pulso se borran y la letra sale más prolija. Funciona con el lápiz de siempre:
   se toman los movimientos del dedo y se le pasan al lápiz ya suavizados. */
{
  // ST.s es la punta del trazo (suavizada) y ST.t donde está el dedo; un bucle por cuadro acerca la punta al dedo,
  // así el trazo sigue avanzando aunque el dedo se quede quieto y termina justo donde lo levantas
  const ST = { id: null, s: null, t: null, src: null, raf: 0 };
  const amount = () => Math.min(0.9, (R.toolPrefs.pen?.stab || 0) / 100);
  const fire = (type, src, x, y) => {
    const tgt = src.target?.isConnected ? src.target : document.elementFromPoint(x, y) || container;
    const ev = new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y,
      screenX: src.screenX + (x - src.clientX), screenY: src.screenY + (y - src.clientY), pointerId: src.pointerId, pointerType: src.pointerType,
      isPrimary: src.isPrimary, pressure: src.pressure, buttons: src.buttons, button: src.button, width: src.width, height: src.height, tiltX: src.tiltX, tiltY: src.tiltY });
    // el lápiz de PDF.js usa offsetX/offsetY: algunos navegadores del celu los calculan mal en un toque armado
    // (el trazo salía corrido del dedo), así que se sacan del toque de verdad
    if (tgt === src.target) {
      const r = tgt.getBoundingClientRect(), kx = r.width ? (tgt.offsetWidth || r.width) / r.width : 1, ky = r.height ? (tgt.offsetHeight || r.height) / r.height : 1;
      try { Object.defineProperties(ev, { offsetX: { value: src.offsetX + (x - src.clientX) * kx }, offsetY: { value: src.offsetY + (y - src.clientY) * ky } }); } catch {}
    }
    tgt.dispatchEvent(ev);
  };
  const stopLoop = () => { cancelAnimationFrame(ST.raf); ST.raf = 0; };
  const loop = () => {
    ST.raf = 0;
    if (ST.id == null || !ST.s || !ST.src) return;
    const f = 1 - amount(), dx = ST.t[0] - ST.s[0], dy = ST.t[1] - ST.s[1];
    if (Math.hypot(dx, dy) > 0.4) { ST.s = [ST.s[0] + dx * f, ST.s[1] + dy * f]; fire("pointermove", ST.src, ST.s[0], ST.s[1]); }
    ST.raf = requestAnimationFrame(loop);
  };
  const down = new Set();
  window.addEventListener("pointerdown", e => { if (e.isTrusted) down.add(e.pointerId); }, true);
  for (const t of ["pointerup", "pointercancel"]) window.addEventListener(t, e => { if (e.isTrusted) setTimeout(() => down.delete(e.pointerId), 0); }, true);
  window.addEventListener("pointerdown", e => {
    if (!e.isTrusted || R.tool !== "pen" || !(amount() > 0) || R.toolPrefs.pen?.straight || !e.target.closest?.("#viewer .page")) return;
    // segundo dedo de verdad (zoom): no se estabiliza. Si quedó colgado un trazo viejo, se empieza de cero
    if (ST.id != null && down.has(ST.id) && ST.id !== e.pointerId) { stopLoop(); ST.id = null; ST.s = null; return; }
    stopLoop();
    ST.id = e.pointerId; ST.s = [e.clientX, e.clientY]; ST.t = [e.clientX, e.clientY]; ST.src = e;
    ST.raf = requestAnimationFrame(loop);
  }, true);
  window.addEventListener("pointermove", e => {
    if (!e.isTrusted || ST.id !== e.pointerId || !ST.s) return;
    e.stopImmediatePropagation(); e.preventDefault();
    ST.t = [e.clientX, e.clientY]; ST.src = e;
  }, true);
  const end = e => {
    if (!e.isTrusted || ST.id !== e.pointerId) return;
    stopLoop();
    const s = ST.s; ST.id = null; ST.s = null; ST.src = null;
    if (!s || e.type === "pointercancel") return;
    // la punta llega hasta donde levantaste el dedo y después pasa el levantar real: la herramienta cierra el trazo
    const x = e.clientX, y = e.clientY, n = Math.min(8, Math.ceil(Math.hypot(x - s[0], y - s[1]) / 3));
    for (let i = 1; i <= n; i++) fire("pointermove", e, s[0] + (x - s[0]) * i / n, s[1] + (y - s[1]) * i / n);
  };
  window.addEventListener("pointerup", end, true); window.addEventListener("pointercancel", end, true);
}

/* ---------- lápiz con presión: con un lápiz óptico o una tableta gráfica, el trazo es más fino o más grueso
   según cuánto aprietes. Los trazos seguidos de la misma hoja quedan juntos como una sola imagen
   (un "deshacer" los quita a todos), así la hoja no se llena de pedacitos. */
const PRESS = { ses: null, chain: Promise.resolve() };
/* texturas del lápiz: grafito, crayón y rayado. La textura se arma con un patrón que crece con la hoja,
   así se ve igual mientras dibujas y en lo guardado (y siempre la misma para ese trazo) */
const PEN_TEX = [["liso", "Liso"], ["lapiz", "Grafito"], ["crayon", "Crayón"], ["rayado", "Rayado"]];
/* ---------- pinceles propios: una punta en imagen (PNG, JPG, WebP o SVG) que se estampa a lo largo del trazo.
   Lo oscuro (o lo que no es transparente) de la imagen es la tinta; se pinta del color elegido. */
const BRUSHES = { list: [], img: new Map(), tint: new Map() };
store.getPref("brushes", []).then(v => { BRUSHES.list = Array.isArray(v) ? v : []; for (const b of BRUSHES.list) loadBrushImg(b); });
function loadBrushImg(b) { const i = new Image(); i.onload = () => { BRUSHES.tint.clear(); }; i.src = b.src; BRUSHES.img.set(b.id, i); }
const brushName = tex => !tex || tex === "liso" ? "Liso" : tex.startsWith("b:") ? (BRUSHES.list.find(b => "b:" + b.id === tex)?.name || "Propio") : (PEN_TEX.find(x => x[0] === tex)?.[1] || "Liso");
function brushTip(tex, color) {
  const id = tex.slice(2), key = id + "|" + color;
  if (BRUSHES.tint.has(key)) return BRUSHES.tint.get(key);
  const img = BRUSHES.img.get(id); if (!img?.complete || !img.naturalWidth) return null;
  const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight;
  const g = c.getContext("2d"); g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = "destination-in"; g.drawImage(img, 0, 0);
  BRUSHES.tint.set(key, c); return c;
}
/** Convierte la imagen subida en una punta: lo oscuro queda como tinta, lo blanco como transparente. */
async function makeBrushTip(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImg(url), N = 160, sc = N / Math.max(img.naturalWidth || img.width || N, img.naturalHeight || img.height || N);
    const w = Math.max(8, Math.round((img.naturalWidth || N) * sc)), h = Math.max(8, Math.round((img.naturalHeight || N) * sc));
    const c = document.createElement("canvas"); c.width = c.height = N; const g = c.getContext("2d");
    g.drawImage(img, (N - w) / 2, (N - h) / 2, w, h);
    const d = g.getImageData(0, 0, N, N), a = d.data;
    let opaque = 0; for (let i = 3; i < a.length; i += 4) if (a[i] > 250) opaque++;
    const hasAlpha = opaque < (a.length / 4) * 0.97; // con transparencia se usa tal cual; si no, lo oscuro es la tinta
    for (let i = 0; i < a.length; i += 4) {
      const lum = (a[i] * 0.299 + a[i + 1] * 0.587 + a[i + 2] * 0.114) / 255;
      const al = hasAlpha ? a[i + 3] / 255 : 1 - lum;
      a[i] = a[i + 1] = a[i + 2] = 0; a[i + 3] = Math.round(Math.max(0, Math.min(1, al)) * 255);
    }
    g.putImageData(d, 0, 0);
    return c.toDataURL("image/png");
  } finally { URL.revokeObjectURL(url); }
}
function brushSheet() {
  const p = R.toolPrefs.pen;
  const pick = async v => { p.tex = v; await store.setPref("tools", R.toolPrefs); showToolOpts(); brushSheet(); };
  const up = el("input", { type: "file", accept: "image/png,image/jpeg,image/webp,image/svg+xml,.png,.jpg,.jpeg,.webp,.svg", hidden: true, multiple: true });
  up.onchange = async () => {
    for (const f of up.files || []) {
      try {
        const src = await makeBrushTip(f), b = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: (f.name || "Pincel").replace(/\.[a-z0-9]+$/i, "").slice(0, 24) || "Pincel", src };
        BRUSHES.list.push(b); loadBrushImg(b); p.tex = "b:" + b.id;
      } catch (e) { console.warn(e); toast("No pude usar esa imagen como pincel"); }
    }
    await store.setPref("brushes", BRUSHES.list); await store.setPref("tools", R.toolPrefs); showToolOpts(); brushSheet();
  };
  const cur = p.tex || "liso";
  const row = (v, label, extra) => el("button", { class: "chip" + (extra ? " has-x" : ""), "aria-pressed": String(cur === v), onclick: e => {
    if (extra && e.target.closest(".chip-x")) { extra(); return; } pick(v); } },
    v.startsWith("b:") ? el("img", { class: "brush-ico", src: BRUSHES.list.find(b => "b:" + b.id === v)?.src || "", alt: "" }) : "", el("span", { text: label }),
    extra ? el("span", { class: "chip-x", role: "button", "aria-label": "Quitar pincel", text: "✕" }) : "");
  const taper = el("input", { type: "range", min: "0", max: "100", step: "5", value: String(p.taper || 0), "aria-label": "Puntas del trazo" });
  taper.oninput = () => { p.taper = +taper.value; store.setPref("tools", R.toolPrefs); };
  taper.onchange = () => showToolOpts();
  openSheet("Pincel", [
    el("div", { class: "chips" }, ...PEN_TEX.map(([v, l]) => row(v, l)),
      ...BRUSHES.list.map(b => row("b:" + b.id, b.name, async () => {
        const i = BRUSHES.list.indexOf(b); BRUSHES.list.splice(i, 1); lastBrush = { b, i };
        if (p.tex === "b:" + b.id) p.tex = "liso";
        await store.setPref("brushes", BRUSHES.list); await store.setPref("tools", R.toolPrefs); showToolOpts(); brushSheet();
      }))),
    lastBrush ? el("button", { class: "btn ghost small", onclick: async () => { const { b, i } = lastBrush; lastBrush = null; BRUSHES.list.splice(Math.min(i, BRUSHES.list.length), 0, b); loadBrushImg(b);
      await store.setPref("brushes", BRUSHES.list); brushSheet(); } }, "Volver a poner " + lastBrush.b.name) : "",
    el("button", { class: "btn ghost", onclick: () => up.click() }, icon("i-plus"), "Subir pincel"), up,
    el("p", { class: "muted small-hint", text: "Sube la punta como imagen PNG, JPG, WebP o SVG. Lo oscuro de la imagen es la tinta; si tiene fondo transparente se usa tal cual." }),
    el("div", { class: "cover-sub" }, "Puntas del trazo"),
    el("label", { class: "stab-row" }, el("small", { text: "Parejas" }), taper, el("small", { text: "Finas" })),
    el("p", { class: "muted small-hint", text: "Con puntas finas el trazo empieza y termina más delgado, como con un pincel de verdad." }),
  ]);
}
let lastBrush = null;
function texTile(kind, color, seed) {
  const N = 96, c = document.createElement("canvas"); c.width = c.height = N;
  const g = c.getContext("2d");
  let r = seed >>> 0 || 1; const rnd = () => (r = (r * 1664525 + 1013904223) >>> 0) / 4294967296;
  if (kind === "rayado") {
    g.strokeStyle = color; g.lineWidth = 9; g.lineCap = "square";
    for (let i = -N; i < N * 2; i += 24) { g.beginPath(); g.moveTo(i, N); g.lineTo(i + N, 0); g.stroke(); }
    return c;
  }
  if (kind === "crayon") { // tinta pareja con huequitos, como la cera sobre el papel
    g.fillStyle = color; g.fillRect(0, 0, N, N);
    g.globalCompositeOperation = "destination-out";
    for (let i = 0; i < 420; i++) { g.globalAlpha = 0.35 + rnd() * 0.6; g.fillRect(rnd() * N, rnd() * N, 1 + rnd() * 3, 1 + rnd() * 2.2); }
    return c;
  }
  // grafito: muchos puntitos de distinta intensidad
  g.fillStyle = color;
  for (let i = 0; i < 1500; i++) { g.globalAlpha = 0.18 + rnd() * 0.55; g.fillRect(rnd() * N, rnd() * N, 1.3, 1.3); }
  return c;
}
/** Cuánto se afina el trazo en cada punto: 1 en el medio, menos hacia las puntas (si se eligió "puntas finas"). */
function taperOf(st, W, H) {
  const pts = st.pts, n = pts.length; if (!(st.taper > 0) || n < 2) return null;
  const d = [0]; for (let i = 1; i < n; i++) d.push(d[i - 1] + Math.hypot((pts[i][0] - pts[i - 1][0]) * W, (pts[i][1] - pts[i - 1][1]) * H));
  const L = d[n - 1], T = Math.max(1e-6, L * 0.5 * st.taper);
  return d.map(v => Math.max(0.12, Math.sqrt(Math.min(1, v / T, (L - v) / T))));
}
function pressPaint(g, st, W, H, k = 1) {
  const pts = st.pts; if (!pts.length) return;
  const tf = taperOf(st, W, H), tq = i => tf ? tf[i] : 1;
  if (st.tex?.startsWith?.("b:")) { // pincel propio: su punta se estampa a lo largo del trazo, del color elegido
    const tip = brushTip(st.tex, st.color); if (!tip) return;
    const size = (q, i) => Math.max(1.5 * k, st.base * (0.35 + 1.5 * q) * W * k * 1.6 * tq(i));
    const put = (x, y, sz, ang) => { g.save(); g.translate(x, y); g.rotate(ang); g.drawImage(tip, -sz / 2, -sz / 2, sz, sz); g.restore(); };
    let carry = 0;
    if (pts.length === 1) { put(pts[0][0] * W * k, pts[0][1] * H * k, size(pts[0][2], 0), 0); return; }
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0, q0] = pts[i - 1], [x1, y1, q1] = pts[i];
      const ax = x0 * W * k, ay = y0 * H * k, bx = x1 * W * k, by = y1 * H * k, seg = Math.hypot(bx - ax, by - ay), ang = Math.atan2(by - ay, bx - ax);
      let t = carry;
      while (t <= seg) {
        const u = seg ? t / seg : 0, sz = size(q0 + (q1 - q0) * u, u < 0.5 ? i - 1 : i);
        put(ax + (bx - ax) * u, ay + (by - ay) * u, sz, ang);
        t += Math.max(1, sz * 0.22);
      }
      carry = t - seg;
    }
    return;
  }
  if (st.tex && st.tex !== "liso") {
    // el trazo entero en su propio lienzo (así los huequitos no tocan otros trazos), pintado con la textura
    const cw = g.canvas.width, ch = g.canvas.height, tmp = document.createElement("canvas"); tmp.width = cw; tmp.height = ch;
    const tg = tmp.getContext("2d"); tg.setTransform(g.getTransform());
    const tile = st._tile ||= texTile(st.tex, st.color, st.seed);
    const pat = tg.createPattern(tile, "repeat"), sc = W * k * (st.tex === "rayado" ? 0.02 : 0.012) / tile.width;
    try { pat.setTransform(new DOMMatrix().scale(sc)); } catch {}
    tg.strokeStyle = tg.fillStyle = pat; tg.lineCap = tg.lineJoin = "round";
    const wid = (q, i) => Math.max(0.8 * k, st.base * (0.35 + 1.3 * q) * W * k * (st.tex === "lapiz" ? 0.8 : 1.15) * (i == null ? 1 : tq(i)));
    if (pts.length === 1) { tg.beginPath(); tg.arc(pts[0][0] * W * k, pts[0][1] * H * k, wid(pts[0][2]) / 2, 0, 7); tg.fill(); }
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0, q0] = pts[i - 1], [x1, y1, q1] = pts[i];
      tg.lineWidth = wid((q0 + q1) / 2, i); tg.beginPath(); tg.moveTo(x0 * W * k, y0 * H * k); tg.lineTo(x1 * W * k, y1 * H * k); tg.stroke();
    }
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(tmp, 0, 0); g.restore();
    return;
  }
  g.strokeStyle = g.fillStyle = st.color; g.lineCap = g.lineJoin = "round";
  const wid = (q, i) => Math.max(0.6 * k, st.base * (0.2 + 1.6 * q) * W * k * (i == null ? 1 : tq(i)));
  if (pts.length === 1) { g.beginPath(); g.arc(pts[0][0] * W * k, pts[0][1] * H * k, wid(pts[0][2]) / 2, 0, 7); g.fill(); return; }
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0, q0] = pts[i - 1], [x1, y1, q1] = pts[i];
    g.lineWidth = wid((q0 + q1) / 2, i); g.beginPath(); g.moveTo(x0 * W * k, y0 * H * k); g.lineTo(x1 * W * k, y1 * H * k); g.stroke();
  }
}
{
  container.addEventListener("pointerdown", e => {
    const p = R.toolPrefs.pen, tex = p?.tex && p.tex !== "liso" ? p.tex : null;
    if (R.tool !== "pen" || p?.straight || !R.viewer) return;
    if (!tex && !((p?.taper || 0) > 0) && (e.pointerType !== "pen" || p?.pressure === false)) return;
    if (PRESS.live) { PRESS.live.cancel(); return; } // segundo dedo: zoom, no trazo
    const pg = e.target.closest?.(".page[data-page-number]"); if (!pg) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const pageIndex = +pg.dataset.pageNumber - 1, b = pg.getBoundingClientRect();
    const ptsW = R.viewer.getPageView(pageIndex)?.pdfPage?.view?.[2] || 595;
    const st = { color: p.color, base: p.size / ptsW, pts: [], tex, seed: (Math.random() * 4e9) | 0, taper: (p.taper || 0) / 100 };
    const dpr = Math.min(3, devicePixelRatio || 1);
    const cv = el("canvas", { class: "graffiti-live" }); cv.width = Math.round(b.width * dpr); cv.height = Math.round(b.height * dpr); pg.append(cv);
    const g = cv.getContext("2d");
    const add = ev => {
      const q = ev.pointerType === "pen" && p.pressure !== false && ev.pressure > 0 ? ev.pressure : 0.5;
      st.pts.push([(ev.clientX - b.left) / b.width, (ev.clientY - b.top) / b.height, q]);
    };
    const redraw = () => { g.clearRect(0, 0, cv.width, cv.height); pressPaint(g, st.shapePts ? { ...st, pts: st.shapePts } : st, b.width, b.height, dpr); };
    add(e); redraw();
    // forma perfecta también con el lápiz óptico: dejas el lápiz quieto y la forma se endereza
    let still = 0, lastP = [e.clientX, e.clientY];
    const armShape = () => {
      clearTimeout(still); if (p.shapes === false) return;
      still = setTimeout(() => {
        const scr = st.pts.map(([x, y]) => [x * b.width, y * b.height]);
        const sh = scr.length >= 6 && perfectShape(scr); if (!sh) return;
        // la forma con puntos seguidos y la presión pareja del trazo
        const q = st.pts.reduce((a, t) => a + t[2], 0) / st.pts.length, dense = [];
        for (let j = 0; j < sh.pts.length; j++) {
          const [x1, y1] = sh.pts[j]; if (!j) { dense.push([x1 / b.width, y1 / b.height, q]); continue; }
          const [x0, y0] = sh.pts[j - 1], n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 2));
          for (let t = 1; t <= n; t++) dense.push([(x0 + (x1 - x0) * t / n) / b.width, (y0 + (y1 - y0) * t / n) / b.height, q]);
        }
        st.shapePts = dense; st.shapeKind = sh.kind; redraw(); navigator.vibrate?.(15);
      }, 550);
    };
    armShape();
    try { pg.setPointerCapture?.(e.pointerId); } catch {}
    const move = ev => {
      if (ev.pointerId !== e.pointerId) return; ev.preventDefault(); ev.stopImmediatePropagation();
      const list = ev.getCoalescedEvents?.();
      for (const c of list?.length ? list : [ev]) add(c);
      if (Math.hypot(ev.clientX - lastP[0], ev.clientY - lastP[1]) > 5) { lastP = [ev.clientX, ev.clientY]; if (st.shapePts) { st.shapePts = null; st.shapeKind = null; } armShape(); }
      redraw();
    };
    const unlisten = () => { clearTimeout(still); removeEventListener("pointermove", move, true); removeEventListener("pointerup", up, true); removeEventListener("pointercancel", up, true); PRESS.live = null; };
    const up = ev => {
      if (ev.pointerId !== e.pointerId) return; ev.stopImmediatePropagation();
      unlisten();
      if (ev.type === "pointercancel" && st.pts.length < 3) { cv.remove(); return; }
      if (st.shapePts) { st.pts = st.shapePts; const k = st.shapeKind; delete st.shapePts; delete st.shapeKind; toast(k[0].toUpperCase() + k.slice(1), 1200); }
      PRESS.chain = PRESS.chain.then(() => pressCommit(pageIndex, st, b.width / b.height)).catch(err => console.warn(err)).finally(() => cv.remove());
    };
    PRESS.live = { cancel: () => { unlisten(); cv.remove(); } };
    addEventListener("pointermove", move, { capture: true, passive: false }); addEventListener("pointerup", up, true); addEventListener("pointercancel", up, true);
  }, true);
}
async function pressCommit(pageIndex, st, aspect) {
  const now = Date.now();
  let ses = PRESS.ses;
  if (!ses || ses.page !== pageIndex || now - ses.t > 2500 || !ses.ed?.div?.isConnected) ses = PRESS.ses = { page: pageIndex, strokes: [], ed: null, hist: H.undo.length };
  ses.strokes.push(st); ses.t = now;
  // caja de todos los trazos juntos, en fracciones de la hoja
  let L = 1, T = 1, Rr = 0, B = 0;
  for (const s of ses.strokes) { const pad = s.base * 1.9; for (const [x, y] of s.pts) { L = Math.min(L, x - pad); Rr = Math.max(Rr, x + pad); T = Math.min(T, y - pad * aspect); B = Math.max(B, y + pad * aspect); } }
  L = Math.max(0, L); T = Math.max(0, T); Rr = Math.min(1, Rr); B = Math.min(1, B);
  const PW = 1800, PH = PW / aspect; // la hoja entera a buena resolución
  const out = document.createElement("canvas"); out.width = Math.max(1, Math.ceil((Rr - L) * PW)); out.height = Math.max(1, Math.ceil((B - T) * PH));
  const og = out.getContext("2d"); og.translate(-L * PW, -T * PH);
  for (const s of ses.strokes) pressPaint(og, s, PW, PH);
  const file = new File([await new Promise(r => out.toBlob(r, "image/png"))], "trazo.png", { type: "image/png" });
  // primero se pone la imagen nueva y recién cuando se ve se saca la anterior: así los trazos de antes no desaparecen un rato
  const old = ses.ed;
  ses.ed = await addStampAt(file, pageIndex, L, T, Rr - L, B - T);
  await stampShown(ses.ed);
  if (old) { try { R.ui.unselectAll?.(); R.ui.setSelected(old); await sleep(40); R.ui.delete(); } catch (err) { console.warn(err); } }
  try { let ed, n = 0; while (R.ui?.hasSelection && (ed = R.ui.firstSelectedEditor) && n++ < 500) R.ui.unselect(ed); } catch {}
  // la tanda entera cuenta como un solo "deshacer"
  const added = H.undo.splice(ses.hist);
  const n = added.reduce((a, e) => a + (e.k === "ed" ? e.n || 1 : 0), 0);
  if (n) pushHist({ k: "ed", n });
  ses.hist = H.undo.length - 1;
  if (R.tool === "pen") { await setMode(ED.INK); applyToolParams(false); }
  markDirty();
}

/* ---------- lupa de escritura (zoom box): un recuadro grande abajo donde escribes con letra chica ----------
   Muestra ampliado un pedazo de la hoja (el marco violeta). Lo que escribes ahí va a ese pedazo,
   más chico y prolijo. Cuando llegas al borde derecho, el marco avanza solo; al final del renglón baja. */
const ZB = { on: false, page: 0, x: 0.08, y: 0.1, w: 0.3, lineX: 0.08, strokes: [], box: null, frame: null, snap: null, snapBusy: false, pos: null };
const ZB_TOUCH = matchMedia("(pointer: coarse)").matches;
function zoomBoxToggle(on = !ZB.on) {
  ZB.on = on;
  if (!on) { ZB.box?.remove(); ZB.frame?.remove(); ZB.box = ZB.frame = null; ZB.snap = null; $("#reader").classList.remove("zb-on"); return; }
  if (!R.viewer) return;
  ZB.page = R.viewer.currentPageNumber - 1; ZB.strokes = [];
  const cv = el("canvas", { class: "zb-cv" });
  const btn = (t, l, fn) => el("button", { class: "icon-btn zb-b", "aria-label": l, title: l, onclick: e => { e.preventDefault(); fn(); } }, t);
  // recuadro cuadrado: se arrastra de la barra de arriba y se agranda desde el borde
  const grip = el("div", { class: "zb-grip", "aria-label": "Mover la lupa" }, el("span", { class: "zb-handle" }));
  const corner = el("div", { class: "zb-size", "aria-label": "Cambiar el tamaño de la lupa" });
  ZB.box = el("div", { class: "zbox", role: "region", "aria-label": "Lupa de escritura" }, grip, cv,
    el("div", { class: "zb-bar" },
      btn("↵", "Renglón nuevo", () => zbNewLine()),
      btn("−", "Ver más hoja", () => zbZoom(1.25)), btn("+", "Ver más grande", () => zbZoom(0.8)),
      btn("✕", "Cerrar la lupa", () => zoomBoxToggle(false))), corner);
  $("#reader").append(ZB.box); $("#reader").classList.add("zb-on");
  if (!ZB.pos) { const s = Math.round(Math.min(380, innerWidth * 0.86, innerHeight * 0.42)); ZB.pos = { s, l: Math.round((innerWidth - s) / 2), t: Math.round(innerHeight - s - 150) }; }
  zbPlace();
  zbDrag(grip, (dx, dy, p0) => { ZB.pos.l = p0.l + dx; ZB.pos.t = p0.t + dy; zbPlace(); });
  zbDrag(corner, (dx, dy, p0) => { ZB.pos.s = Math.max(180, Math.min(innerWidth - 16, innerHeight - 120, p0.s + Math.max(dx, dy))); zbPlace(); zbClamp(); zbDraw(); });
  zbFrameDrag();
  zbSnap(); zbDraw(); zbInput(cv);
  toast(ZB_TOUCH ? "Escribe en la lupa. Con dos dedos la mueves por la hoja; desde la barra de arriba la llevas a otro lugar y desde la esquina la agrandas."
    : "Escribe en la lupa. Con las flechas del teclado la mueves por la hoja; desde la barra de arriba la llevas a otro lugar y desde la esquina la agrandas.", 6500);
}
function zbPlace() {
  const p = ZB.pos; if (!p || !ZB.box) return;
  p.s = Math.max(180, Math.min(p.s, innerWidth - 16, innerHeight - 120));
  p.l = Math.max(8, Math.min(innerWidth - p.s - 8, p.l)); p.t = Math.max(8, Math.min(innerHeight - p.s - 50, p.t));
  Object.assign(ZB.box.style, { left: p.l + "px", top: p.t + "px", width: p.s + "px", height: p.s + 44 + "px", right: "auto", bottom: "auto" });
}
function zbDrag(node, fn) {
  node.addEventListener("pointerdown", e => {
    e.preventDefault(); e.stopPropagation(); node.setPointerCapture(e.pointerId);
    const x0 = e.clientX, y0 = e.clientY, p0 = { ...ZB.pos };
    const mv = ev => fn(ev.clientX - x0, ev.clientY - y0, p0);
    const up = () => { node.removeEventListener("pointermove", mv); node.removeEventListener("pointerup", up); node.removeEventListener("pointercancel", up); };
    node.addEventListener("pointermove", mv); node.addEventListener("pointerup", up); node.addEventListener("pointercancel", up);
  });
}
// el marco violeta de la hoja también se arrastra para elegir qué parte se ve
function zbFrameDrag() {
  if (ZB.frameWired) return; ZB.frameWired = true;
  document.addEventListener("pointerdown", e => {
    if (!ZB.on || !e.target.closest?.(".zb-frame")) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const g = zbGeom(); if (!g) return;
    const x0 = e.clientX, y0 = e.clientY, zx = ZB.x, zy = ZB.y;
    const mv = ev => { ev.preventDefault(); ev.stopImmediatePropagation(); ZB.x = zx + (ev.clientX - x0) / g.pr.width; ZB.y = zy + (ev.clientY - y0) / g.pr.height; ZB.lineX = ZB.x; zbClamp(); zbDraw(); };
    const up = ev => { ev.stopImmediatePropagation(); removeEventListener("pointermove", mv, true); removeEventListener("pointerup", up, true); removeEventListener("pointercancel", up, true); };
    addEventListener("pointermove", mv, true); addEventListener("pointerup", up, true); addEventListener("pointercancel", up, true);
  }, true);
}
// en la compu, las flechas del teclado mueven la lupa (y no pasan de hoja)
addEventListener("keydown", e => {
  if (!ZB.on || typing() || !/^Arrow/.test(e.key)) return;
  e.preventDefault(); e.stopImmediatePropagation();
  const st = e.shiftKey ? 0.5 : 0.12;
  zbMove(e.key === "ArrowLeft" ? -st : e.key === "ArrowRight" ? st : 0, e.key === "ArrowUp" ? -st : e.key === "ArrowDown" ? st : 0);
}, true);
addEventListener("resize", () => { if (ZB.on) { zbPlace(); zbSnap(); zbDraw(); } });
/* copia de la hoja entera (con lo dibujado, las imágenes y lo escrito) en buena resolución:
   la lupa la amplía, así se ve todo de verdad y no un recuadro blanco */
function zbSnap() {
  if (!ZB.on) return;
  const pg = pageEl(ZB.page + 1); if (!pg) return;
  const pr = pg.getBoundingClientRect(); if (!pr.width) return;
  const k = Math.min(5, Math.max(2, 1.6 / ZB.w * Math.min(3, devicePixelRatio || 1) * 0.5));
  const r = rasterize(pg, pr.width, pr.height, k);
  const my = ZB.snapSeq = (ZB.snapSeq || 0) + 1;
  // mientras se termina de copiar, se muestra lo que ya está (los dibujos llegan un instante después)
  ZB.snap = { canvas: r.canvas, page: ZB.page, k };
  r.ready.then(() => { if (ZB.snapSeq === my) requestAnimationFrame(zbDraw); });
}
function zbGeom() {
  const pg = pageEl(ZB.page + 1), cv = ZB.box?.querySelector(".zb-cv");
  if (!pg || !cv) return null;
  const pr = pg.getBoundingClientRect(), cr = cv.getBoundingClientRect();
  if (!pr.width || !cr.width) return null;
  const h = ZB.w * (cr.height / cr.width) * (pr.width / pr.height);
  return { pg, pr, cr, h };
}
function zbClamp() { const g = zbGeom(); const h = g?.h || 0.1; ZB.x = Math.max(0, Math.min(1 - ZB.w, ZB.x)); ZB.y = Math.max(0, Math.min(1 - h, ZB.y)); }
function zbMove(dx, dy) { const g = zbGeom(); ZB.x += dx * ZB.w; ZB.y += dy * (g?.h || 0.1); zbClamp(); zbDraw(); }
function zbNewLine() { const g = zbGeom(); ZB.x = ZB.lineX; ZB.y += (g?.h || 0.1) * 0.85; zbClamp(); zbDraw(); }
function zbZoom(f) { const cx = ZB.x + ZB.w / 2; ZB.w = Math.max(0.08, Math.min(0.8, ZB.w * f)); ZB.x = cx - ZB.w / 2; zbClamp(); zbSnap(); zbDraw(); }
function zbDraw() {
  if (!ZB.on) return;
  if (R.viewer && R.viewer.currentPageNumber - 1 !== ZB.page) { ZB.page = R.viewer.currentPageNumber - 1; ZB.strokes = []; zbSnap(); }
  const g = zbGeom(); if (!g) return;
  const { pg, pr, cr, h } = g, cv = ZB.box.querySelector(".zb-cv"), dpr = Math.min(3, devicePixelRatio || 1);
  cv.width = Math.round(cr.width * dpr); cv.height = Math.round(cr.height * dpr);
  const x = cv.getContext("2d");
  x.fillStyle = "#fff"; x.fillRect(0, 0, cv.width, cv.height);
  // la hoja con todo lo que tiene, ampliada
  const sn = ZB.snap?.page === ZB.page ? ZB.snap.canvas : null;
  if (sn) {
    x.imageSmoothingQuality = "high";
    x.drawImage(sn, ZB.x * sn.width, ZB.y * sn.height, ZB.w * sn.width, h * sn.height, 0, 0, cv.width, cv.height);
  } else {
    const base = pg.querySelector(".canvasWrapper canvas");
    if (base) { const r = base.getBoundingClientRect(), kx = cv.width / (ZB.w * pr.width), ky = cv.height / (h * pr.height);
      try { x.drawImage(base, (r.left - pr.left - ZB.x * pr.width) * kx, (r.top - pr.top - ZB.y * pr.height) * ky, r.width * kx, r.height * ky); } catch {} }
  }
  // los trazos hechos con la lupa
  x.save(); x.translate(-ZB.x / ZB.w * cv.width, -ZB.y / h * cv.height);
  for (const st of ZB.strokes) pressPaint(x, st, cv.width / ZB.w, cv.height / h);
  x.restore();
  // guía del renglón
  x.strokeStyle = "rgba(154,114,181,.35)"; x.setLineDash([6 * dpr, 6 * dpr]); x.lineWidth = dpr;
  x.beginPath(); x.moveTo(cv.width * 0.78, 0); x.lineTo(cv.width * 0.78, cv.height); x.stroke();
  // el marco sobre la hoja
  if (!ZB.frame || ZB.frame.parentElement !== pg) { ZB.frame?.remove(); ZB.frame = el("div", { class: "zb-frame", "aria-label": "Lo que se ve en la lupa. Arrástralo para moverlo." }); pg.append(ZB.frame); }
  Object.assign(ZB.frame.style, { left: ZB.x * 100 + "%", top: ZB.y * 100 + "%", width: ZB.w * 100 + "%", height: h * 100 + "%" });
}
function zbInput(cv) {
  let st = null, sm = null;
  const fingers = new Map(); let pan = null;
  const mid = () => { const v = [...fingers.values()]; return [(v[0][0] + v[1][0]) / 2, (v[0][1] + v[1][1]) / 2, Math.hypot(v[0][0] - v[1][0], v[0][1] - v[1][1])]; };
  const toPage = (ev, g) => [ZB.x + (ev.clientX - g.cr.left) / g.cr.width * ZB.w, ZB.y + (ev.clientY - g.cr.top) / g.cr.height * g.h];
  cv.addEventListener("pointerdown", e => {
    if (e.pointerType !== "mouse") fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size === 2) {
      // segundo dedo: lo que se empezó a escribir no cuenta y se pasa a mover la lupa
      if (st) { const i = ZB.strokes.indexOf(st); if (i >= 0) ZB.strokes.splice(i, 1); st = null; }
      const [mx, my, d] = mid(); pan = { mx, my, d, x: ZB.x, y: ZB.y, w: ZB.w };
      try { cv.setPointerCapture(e.pointerId); } catch {}
      zbDraw(); return;
    }
    if (pan) return;
    if (st) { st = null; zbDraw(); return; }
    const g = zbGeom(); if (!g) return;
    e.preventDefault(); cv.setPointerCapture(e.pointerId);
    const p = R.toolPrefs.pen, ptsW = R.viewer.getPageView(ZB.page)?.pdfPage?.view?.[2] || 595;
    st = { color: p.color, base: p.size / ptsW, pts: [], tex: p.tex && p.tex !== "liso" ? p.tex : null, seed: (Math.random() * 4e9) | 0, id: e.pointerId, taper: (p.taper || 0) / 100 };
    const [fx, fy] = toPage(e, g); sm = [fx, fy];
    st.pts.push([fx, fy, e.pointerType === "pen" && e.pressure > 0 ? e.pressure : 0.5]);
    ZB.strokes.push(st); zbDraw();
  });
  cv.addEventListener("pointermove", e => {
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pan && fingers.size === 2) {
      e.preventDefault();
      const g = zbGeom(); if (!g) return;
      const [mx, my, d] = mid(), f = pan.d && d ? pan.d / d : 1;
      ZB.w = Math.max(0.08, Math.min(0.8, pan.w * f));
      ZB.x = pan.x - (mx - pan.mx) / g.cr.width * ZB.w; ZB.y = pan.y - (my - pan.my) / g.cr.height * g.h;
      ZB.lineX = ZB.x; zbClamp(); zbDraw(); return;
    }
    if (!st || e.pointerId !== st.id) return;
    e.preventDefault();
    const g = zbGeom(); if (!g) return;
    const a = Math.min(0.9, (R.toolPrefs.pen?.stab || 0) / 100);
    for (const c of e.getCoalescedEvents?.()?.length ? e.getCoalescedEvents() : [e]) {
      const [fx, fy] = toPage(c, g); sm = [sm[0] + (fx - sm[0]) * (1 - a), sm[1] + (fy - sm[1]) * (1 - a)];
      st.pts.push([sm[0], sm[1], c.pointerType === "pen" && c.pressure > 0 ? c.pressure : 0.5]);
    }
    zbDraw();
  });
  const up = e => {
    fingers.delete(e.pointerId);
    if (pan) { if (fingers.size === 0) { pan = null; zbSnap(); } return; }
    if (!st || e.pointerId !== st.id) return;
    const done = st; st = null;
    if (done.pts.length < 2 && e.type === "pointercancel") { ZB.strokes.pop(); zbDraw(); return; }
    const g = zbGeom(), aspect = g ? g.pr.width / g.pr.height : 0.707, page = ZB.page;
    const copy = { ...done, pts: done.pts.slice() };
    PRESS.chain = PRESS.chain.then(() => pressCommit(page, copy, aspect)).catch(err => console.warn(err))
      .finally(() => { const i = ZB.strokes.indexOf(done); if (i >= 0) ZB.strokes.splice(i, 1); setTimeout(() => { zbSnap(); zbDraw(); }, 120); });
    // al llegar al borde derecho del recuadro, el marco avanza solo
    const lastX = (done.pts[done.pts.length - 1][0] - ZB.x) / ZB.w;
    if (lastX > 0.78) setTimeout(() => {
      if (ZB.x + ZB.w >= 0.995) zbNewLine(); else { ZB.x = Math.min(1 - ZB.w, ZB.x + ZB.w * 0.6); zbDraw(); }
    }, 350);
  };
  cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
}

/* ---------- línea recta con el lápiz (como en Kilonotes): se arrastra de un punto a otro ----------
   La línea queda como una imagen fina del color y grosor del lápiz. */
{
  let st = null;
  container.addEventListener("pointerdown", e => {
    const tool = R.tool, p = R.toolPrefs[tool], hl = tool === "marker";
    if (STRAIGHT_SYNTH) return; // los toques que arma el resaltado recto pasan derecho al resaltador
    if ((tool !== "pen" && tool !== "marker") || !p?.straight || !R.viewer || (e.pointerType === "mouse" && e.button !== 0)) return;
    if (st) { st.stop(); return; }
    const pg = e.target.closest?.(".page"); if (!pg) return;
    e.preventDefault(); e.stopPropagation();
    const b = pg.getBoundingClientRect(), n = +pg.dataset.pageNumber;
    const ptsW = R.viewer.getPageView(n - 1)?.pdfPage?.view?.[2] || 595;
    const lw = Math.max(1, p.size * b.width / ptsW), dpr = Math.min(3, devicePixelRatio || 1);
    const cv = el("canvas", { class: "graffiti-live" }); cv.width = Math.round(b.width * dpr); cv.height = Math.round(b.height * dpr); pg.append(cv);
    const g = cv.getContext("2d"); g.scale(dpr, dpr);
    const a = [e.clientX - b.left, e.clientY - b.top]; let z = a;
    const draw = (gg, x0, y0, x1, y1) => { gg.save(); if (hl) gg.globalAlpha = 0.42; gg.strokeStyle = p.color; gg.lineWidth = lw; gg.lineCap = hl ? "butt" : "round"; gg.beginPath(); gg.moveTo(x0, y0); gg.lineTo(x1, y1); gg.stroke(); gg.restore(); };
    const move = ev => {
      if (ev.pointerId !== e.pointerId) return; ev.preventDefault();
      z = [ev.clientX - b.left, ev.clientY - b.top];
      // cerca de horizontal o vertical, se endereza
      const dx = z[0] - a[0], dy = z[1] - a[1];
      if (Math.abs(dy) < Math.abs(dx) * 0.06) z = [z[0], a[1]]; else if (Math.abs(dx) < Math.abs(dy) * 0.06) z = [a[0], z[1]];
      g.clearRect(0, 0, b.width, b.height); draw(g, a[0], a[1], z[0], z[1]);
    };
    const stop = keep => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); if (!keep) cv.remove(); st = null; };
    const up = async ev => {
      if (ev.pointerId !== e.pointerId) return;
      if (Math.hypot(z[0] - a[0], z[1] - a[1]) < 4) { stop(); return; }
      // la línea dibujada se queda a la vista hasta que la guardada ya se ve: antes desaparecía unos segundos
      stop(true);
      try {
      // el resaltado recto se hace con el resaltador de verdad: queda debajo de la tinta, sin taparla
      if (hl && await straightHighlight(pg, b, a, z, e.pointerType)) { markDirty(); return; }
      const pad = Math.max(lw, 8), L = Math.max(0, Math.min(a[0], z[0]) - pad), T = Math.max(0, Math.min(a[1], z[1]) - pad);
      const Rr = Math.min(b.width, Math.max(a[0], z[0]) + pad), B = Math.min(b.height, Math.max(a[1], z[1]) + pad);
      const k = Math.max(3, dpr), out = document.createElement("canvas"); out.width = Math.max(1, Math.ceil((Rr - L) * k)); out.height = Math.max(1, Math.ceil((B - T) * k));
      const og = out.getContext("2d"); og.scale(k, k); og.translate(-L, -T); draw(og, a[0], a[1], z[0], z[1]);
      const file = new File([await new Promise(r => out.toBlob(r, "image/png"))], "linea.png", { type: "image/png" });
      const ed = await addStampAt(file, n - 1, L / b.width, T / b.height, (Rr - L) / b.width, (B - T) / b.height);
      R.ui?.unselectAll?.();
      await stampShown(ed);
      if (R.tool === tool) { await setMode(TOOL_MODE[tool]); applyToolParams(false); }
      markDirty();
      } finally { requestAnimationFrame(() => requestAnimationFrame(() => cv.remove())); }
    };
    st = { stop };
    addEventListener("pointermove", move, { passive: false }); addEventListener("pointerup", up); addEventListener("pointercancel", up);
  }, true);
}

/* ---------- resaltado libre: el resaltador pinta donde pasas el dedo, sin pegarse al texto ----------
   Con "Libre" siempre; sin él, también al empezar sobre una nota, un dibujo o una imagen
   (antes se pegaba al texto del PDF que estaba debajo). PDF.js dibuja libre cuando el toque
   cae sobre la capa de texto y no sobre una letra: se le pasa el mismo toque ahí. */
let FREE_SYNTH = false;
container.addEventListener("pointerdown", e => {
  if (FREE_SYNTH || STRAIGHT_SYNTH || R.tool !== "marker") return;
  const p = R.toolPrefs.marker || {};
  if (p.straight || (e.pointerType === "mouse" && e.button !== 0)) return;
  const layer = e.target.closest?.(".textLayer");
  if (!layer || e.target === layer) return;
  const pg = layer.closest(".page"); if (!pg) return;
  const over = [...pg.querySelectorAll(".annotationEditorLayer > div:not(.highlightEditor)")].some(d => {
    const r = d.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  });
  if (!p.free && !over) return;
  e.preventDefault(); e.stopPropagation();
  FREE_SYNTH = true;
  try {
    layer.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true, composed: true, clientX: e.clientX, clientY: e.clientY,
      screenX: e.screenX, screenY: e.screenY, pointerId: e.pointerId, pointerType: e.pointerType, isPrimary: e.isPrimary, button: 0, buttons: 1,
      pressure: e.pressure || 0.5, width: e.width, height: e.height }));
  } finally { FREE_SYNTH = false; }
}, true);

let STRAIGHT_SYNTH = false;
async function straightHighlight(pg, b, a, z, ptype) {
  // el resaltador libre de PDF.js empieza cuando se apoya sobre la capa de texto (no sobre una letra)
  const layer = pg.querySelector(".textLayer"), n = +pg.dataset.pageNumber - 1;
  if (!layer || !R.ui) return false;
  const count = () => [...(R.ui.getEditors(n) || [])].filter(x => x.constructor?._type === "highlight").length;
  const before = count(), id = 7000 + Math.floor(Math.random() * 1000);
  const ev = (type, x, y) => new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, clientX: b.left + x, clientY: b.top + y,
    pointerId: id, pointerType: ptype || "mouse", isPrimary: true, button: 0, buttons: type === "pointerup" ? 0 : 1, pressure: type === "pointerup" ? 0 : 0.5 });
  STRAIGHT_SYNTH = true;
  try {
    layer.dispatchEvent(ev("pointerdown", a[0], a[1]));
    const steps = Math.max(6, Math.round(Math.hypot(z[0] - a[0], z[1] - a[1]) / 6));
    for (let i = 1; i <= steps; i++) { const t = i / steps; layer.dispatchEvent(ev("pointermove", a[0] + (z[0] - a[0]) * t, a[1] + (z[1] - a[1]) * t)); await sleep(4); }
    layer.dispatchEvent(ev("pointerup", z[0], z[1]));
  } catch (err) { console.warn(err); return false; } finally { STRAIGHT_SYNTH = false; }
  for (let i = 0; i < 20; i++) { if (count() > before) { R.ui.unselectAll?.(); return true; } await sleep(25); }
  return false;
}
/* ---------- forma perfecta: dibujas una forma con el lápiz, dejas el dedo quieto y se endereza ----------
   Reconoce línea, círculo, óvalo, triángulo, rectángulo y estrella. Queda como un trazo de lápiz más. */
function rdp(pts, eps) {
  if (pts.length < 3) return pts.slice();
  const [ax, ay] = pts[0], [bx, by] = pts[pts.length - 1];
  let idx = 0, best = -1; const L = Math.hypot(bx - ax, by - ay);
  for (let i = 1; i < pts.length - 1; i++) {
    const [x, y] = pts[i];
    const d = L > 1e-6 ? Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / L : Math.hypot(x - ax, y - ay);
    if (d > best) { best = d; idx = i; }
  }
  if (best <= eps) return [pts[0], pts[pts.length - 1]];
  return [...rdp(pts.slice(0, idx + 1), eps).slice(0, -1), ...rdp(pts.slice(idx), eps)];
}
function resample(pts, n) {
  const d = [0]; for (let i = 1; i < pts.length; i++) d.push(d[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = d[d.length - 1], out = []; let j = 0;
  for (let k = 0; k < n; k++) { const t = L * k / n; while (j < d.length - 2 && d[j + 1] < t) j++; const f = (t - d[j]) / ((d[j + 1] - d[j]) || 1); out.push([pts[j][0] + (pts[j + 1][0] - pts[j][0]) * f, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * f]); }
  return out;
}
function shapeCorners(pts, diag) {
  const r = resample([...pts, pts[0]], 96);
  const cx = r.reduce((a, p) => a + p[0], 0) / r.length, cy = r.reduce((a, p) => a + p[1], 0) / r.length;
  let far = 0, fi = 0; r.forEach(([x, y], i) => { const d = Math.hypot(x - cx, y - cy); if (d > far) { far = d; fi = i; } });
  const rot = [...r.slice(fi), ...r.slice(0, fi)]; rot.push(rot[0]);
  let v = rdp(rot, diag * 0.07).slice(0, -1);
  // quita vértices casi rectos (sin esquina) y los que quedan muy juntos
  for (let changed = true; changed && v.length > 2;) {
    changed = false;
    for (let i = 0; i < v.length; i++) {
      const a = v[(i - 1 + v.length) % v.length], b = v[i], c = v[(i + 1) % v.length];
      const a1 = Math.atan2(b[1] - a[1], b[0] - a[0]), a2 = Math.atan2(c[1] - b[1], c[0] - b[0]);
      let turn = Math.abs(a2 - a1); if (turn > Math.PI) turn = 2 * Math.PI - turn;
      if (turn < 0.45 || Math.hypot(c[0] - b[0], c[1] - b[1]) < diag * 0.1) { v.splice(turn < 0.45 ? i : (i + 1) % v.length, 1); changed = true; break; }
    }
  }
  return v;
}

function perfectShape(pts) {
  if (pts.length < 6) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, len = 0;
  pts.forEach(([x, y], i) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); if (i) len += Math.hypot(x - pts[i - 1][0], y - pts[i - 1][1]); });
  const w = x1 - x0, h = y1 - y0, diag = Math.hypot(w, h);
  if (diag < 12) return null;
  const [sx, sy] = pts[0], [ex, ey] = pts[pts.length - 1];
  const gap = Math.hypot(ex - sx, ey - sy);
  if (gap > diag * 0.3) { // abierta: si va bastante derecha, es una línea
    const straight = Math.hypot(ex - sx, ey - sy) / len;
    if (straight < 0.85) return null;
    let [ax, ay, bx, by] = [sx, sy, ex, ey];
    const dx = bx - ax, dy = by - ay;
    if (Math.abs(dy) < Math.abs(dx) * 0.08) by = ay; else if (Math.abs(dx) < Math.abs(dy) * 0.08) bx = ax;
    return { kind: "línea", pts: [[ax, ay], [bx, by]] };
  }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const v = shapeCorners(pts, diag), corners = v.length, poly = [...v, v[0]];
  const ring = (n, r, rot, r2) => { const out = []; for (let i = 0; i <= n; i++) { const a = rot + i * 2 * Math.PI / n, rr = r2 && i % 2 ? r2 : r; out.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]); } return out; };
  // estrella: 10 esquinas que alternan lejos y cerca del centro
  if (corners >= 9 && corners <= 11) {
    const ds = poly.slice(0, -1).map(([x, y]) => Math.hypot(x - cx, y - cy));
    const far = Math.max(...ds), near = Math.min(...ds);
    if (near < far * 0.7) {
      const outerIdx = ds.indexOf(far), [ox, oy] = poly[outerIdx];
      const rot = Math.atan2(oy - cy, ox - cx), ro = (w + h) / 4, ri = ro * 0.45;
      const out = []; for (let i = 0; i <= 10; i++) { const a = rot + i * Math.PI / 5; const rr = i % 2 ? ri : ro; out.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]); }
      return { kind: "estrella", pts: out };
    }
  }
  // rectángulo a mano: casi todo el trazo va pegado al borde de su caja y pasa cerca de las cuatro esquinas.
  // Así se reconoce aunque las esquinas salgan redondeadas o el final se pase un poco del principio.
  if (w > diag * 0.12 && h > diag * 0.12) {
    const edge = ([x, y]) => Math.min(x - x0, x1 - x, y - y0, y1 - y);
    const near = pts.filter(q => edge(q) < diag * 0.05).length / pts.length;
    const box = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    const hits = box.every(([bx, by]) => pts.some(([x, y]) => Math.hypot(x - bx, y - by) < diag * 0.1));
    if (near >= 0.85 && hits) return { kind: "rectángulo", pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]] };
  }
  if (corners === 3) {
    const v = poly.slice(0, 3);
    return { kind: "triángulo", pts: [...v, v[0]] };
  }
  if (corners === 4) {
    // casi derecho: rectángulo alineado; si no, el cuadrilátero tal cual
    const v = poly.slice(0, 4);
    const angles = v.map(([x, y], i) => { const [nx, ny] = v[(i + 1) % 4]; return Math.abs(Math.atan2(ny - y, nx - x)) % (Math.PI / 2); });
    const aligned = angles.every(a => a < 0.2 || a > Math.PI / 2 - 0.2);
    if (aligned) return { kind: "rectángulo", pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]] };
    return { kind: "rectángulo", pts: [...v, v[0]] };
  }
  // redonda: círculo si es casi tan ancha como alta, si no un óvalo
  const ds = pts.map(([x, y]) => Math.hypot((x - cx) / (w / 2 || 1), (y - cy) / (h / 2 || 1)));
  const avg = ds.reduce((a, b) => a + b, 0) / ds.length, dev = Math.sqrt(ds.reduce((a, b) => a + (b - avg) ** 2, 0) / ds.length);
  if (dev > 0.25) return null;
  const round = Math.abs(w - h) < Math.max(w, h) * 0.18;
  const rx = round ? (w + h) / 4 : w / 2, ry = round ? (w + h) / 4 : h / 2, out = [];
  for (let i = 0; i <= 72; i++) { const a = i * Math.PI / 36; out.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]); }
  return { kind: round ? "círculo" : "óvalo", pts: out };
}
{
  container.addEventListener("pointerdown", e => {
    const p = R.toolPrefs.pen;
    if (R.tool !== "pen" || p?.straight || p?.shapes === false || !R.viewer || (e.pointerType === "mouse" && e.button !== 0)) return;
    const pgEl = e.target.closest?.(".page[data-page-number]"); if (!pgEl) return;
    const pageIndex = +pgEl.dataset.pageNumber - 1, vp = R.viewer.getPageView(pageIndex)?.viewport; if (!vp) return;
    const box = pgEl.getBoundingClientRect(), k = box.width / vp.width;
    const scr = [[e.clientX - box.left, e.clientY - box.top]];
    let last = { x: e.clientX, y: e.clientY, t: performance.now() }, shape = null, cv = null, timer = 0;
    const clearPreview = () => { cv?.remove(); cv = null; shape = null; };
    const check = () => {
      timer = 0;
      if (scr.length < 6) return;
      const sh = perfectShape(scr); if (!sh) return;
      shape = sh;
      const dpr = Math.min(3, devicePixelRatio || 1);
      cv = el("canvas", { class: "graffiti-live" }); cv.width = Math.round(box.width * dpr); cv.height = Math.round(box.height * dpr); pgEl.append(cv);
      const g = cv.getContext("2d"); g.scale(dpr, dpr);
      g.strokeStyle = p.color; g.globalAlpha = .9; g.lineWidth = Math.max(1, p.size * vp.scale * k); g.lineJoin = g.lineCap = "round";
      g.beginPath(); sh.pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke();
      navigator.vibrate?.(15);
    };
    const arm = () => { clearTimeout(timer); timer = setTimeout(check, 550); };
    arm();
    const move = ev => {
      if (ev.pointerId !== e.pointerId) return;
      scr.push([ev.clientX - box.left, ev.clientY - box.top]);
      if (Math.hypot(ev.clientX - last.x, ev.clientY - last.y) > 5) { last = { x: ev.clientX, y: ev.clientY }; if (shape) clearPreview(); arm(); }
    };
    const up = async ev => {
      if (ev.pointerId !== e.pointerId) return;
      clearTimeout(timer);
      removeEventListener("pointermove", move, true); removeEventListener("pointerup", up, true); removeEventListener("pointercancel", up, true);
      if (!shape || ev.type === "pointercancel") { clearPreview(); return; }
      const sh = shape;
      const toPdf = ([x, y]) => vp.convertToPdfPoint(x / k, y / k);
      await new Promise(r => setTimeout(r, 120)); // que pdf.js termine de guardar el trazo
      const ok = await replaceLastStroke(pageIndex, toPdf(scr[0]), toPdf(scr[scr.length - 1]), sh.pts.map(toPdf));
      clearPreview();
      if (ok) toast(sh.kind[0].toUpperCase() + sh.kind.slice(1), 1200);
    };
    addEventListener("pointermove", move, true); addEventListener("pointerup", up, true); addEventListener("pointercancel", up, true);
  }, true);
}
async function replaceLastStroke(pageIndex, a, z, shapePts) {
  // el lápiz junta los trazos en una "sesión" que todavía no es un trazo editable: la cerramos
  try { (R.ui.getLayer?.(pageIndex) || R.ui.currentLayer)?.endDrawingSession?.(); } catch (err) { console.warn(err); }
  const near = (x, y, q) => Math.hypot(x - q[0], y - q[1]) < 8;
  for (const ed of [...R.ui.getEditors(pageIndex)].reverse()) {
    if (ed.constructor?._type !== "ink") continue;
    let data; try { data = ed.serialize(true); } catch { continue; }
    const pts = data?.paths?.points; if (!pts?.length) continue;
    for (let i = pts.length - 1; i >= 0; i--) {
      const arr = pts[i]; if (arr.length < 4) continue;
      if (!near(arr[0], arr[1], a) || !near(arr[arr.length - 2], arr[arr.length - 1], z)) continue;
      // puntos seguidos en cada lado, para que las esquinas queden en punta y los lados derechos
      const dense = [shapePts[0]];
      for (let j = 1; j < shapePts.length; j++) {
        const [x0, y0] = shapePts[j - 1], [x1, y1] = shapePts[j], n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 1.5));
        for (let t = 1; t <= n; t++) dense.push([x0 + (x1 - x0) * t / n, y0 + (y1 - y0) * t / n]);
      }
      const flat = Float32Array.from(dense.flat());
      const points = pts.map((q, j) => j === i ? flat : Float32Array.from(q));
      return swapInk(pageIndex, [{ ed, data: { ...data, id: undefined, isCopy: false, annotationElementId: undefined, paths: { lines: null, points } } }]);
    }
  }
  return false;
}

/* corrector: se marca un rectángulo en la hoja y se tapa con el color del fondo de esa zona
   (va como una imagen más: se mueve, se deshace y sale en el PDF exportado) */
$("#whiteoutBtn").onclick = () => {
  $("#toolOpts").hidden = true;
  const cr = container.getBoundingClientRect();
  const ov = el("div", { class: "msel-overlay wo-overlay", style: `left:${cr.left}px;top:${cr.top}px;width:${cr.width}px;height:${cr.height}px` });
  const band = el("div", { class: "wo-band", hidden: true }); ov.append(band);
  const pill = el("div", { class: "zoom-pill msel-pill" }, el("span", { class: "wo-hint", text: "Marca con el dedo lo que quieres tapar" }),
    el("button", { class: "zp-fit", text: "Listo", onclick: () => end() }));
  document.body.append(ov, pill);
  let a = null;
  const end = () => { ov.remove(); pill.remove(); };
  ov.addEventListener("pointerdown", e => { a = { x: e.clientX, y: e.clientY }; ov.setPointerCapture(e.pointerId); band.hidden = false; });
  ov.addEventListener("pointermove", e => {
    if (!a) return;
    const l = Math.min(a.x, e.clientX), t = Math.min(a.y, e.clientY);
    Object.assign(band.style, { left: l - cr.left + "px", top: t - cr.top + "px", width: Math.abs(e.clientX - a.x) + "px", height: Math.abs(e.clientY - a.y) + "px" });
  });
  ov.addEventListener("pointerup", async e => {
    if (!a) return;
    const r = { left: Math.min(a.x, e.clientX), top: Math.min(a.y, e.clientY), right: Math.max(a.x, e.clientX), bottom: Math.max(a.y, e.clientY) };
    a = null; band.hidden = true;
    if (r.right - r.left < 6 || r.bottom - r.top < 4) return;
    const cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2;
    const pg = [...document.querySelectorAll("#viewer .page")].find(p => { const b = p.getBoundingClientRect(); return cx >= b.left && cx <= b.right && cy >= b.top && cy <= b.bottom; });
    if (!pg) { toast("Marca dentro de la hoja"); return; }
    const b = pg.getBoundingClientRect();
    const L = Math.max(r.left, b.left), T = Math.max(r.top, b.top), Rr = Math.min(r.right, b.right), B = Math.min(r.bottom, b.bottom);
    const color = sampleEdgeColor(pg, { left: L, top: T, right: Rr, bottom: B });
    const c = document.createElement("canvas"); c.width = c.height = 8;
    const g = c.getContext("2d"); g.fillStyle = color; g.fillRect(0, 0, 8, 8);
    const file = new File([await new Promise(res => c.toBlob(res, "image/png"))], "corrector.png", { type: "image/png" });
    ov.style.pointerEvents = "none";
    await addStampAt(file, +pg.dataset.pageNumber - 1, (L - b.left) / b.width, (T - b.top) / b.height, (Rr - L) / b.width, (B - T) / b.height);
    R.ui?.unselectAll?.();
    ov.style.pointerEvents = "";
    markDirty();
  });
};
/* el color más repetido en el borde del rectángulo (el fondo que rodea lo que se tapa) */
function sampleEdgeColor(pg, r) {
  const cv = pg.querySelector(".canvasWrapper canvas"); if (!cv) return "#ffffff";
  const cb = cv.getBoundingClientRect(), kx = cv.width / cb.width, ky = cv.height / cb.height;
  const g = cv.getContext("2d", { willReadFrequently: true }), count = new Map();
  const pick = (x, y) => {
    const px = Math.round((x - cb.left) * kx), py = Math.round((y - cb.top) * ky);
    if (px < 0 || py < 0 || px >= cv.width || py >= cv.height) return;
    const d = g.getImageData(px, py, 1, 1).data, key = [d[0], d[1], d[2]].map(v => Math.min(255, Math.round(v / 6) * 6)).join(",");
    count.set(key, (count.get(key) || 0) + 1);
  };
  try {
    for (let x = r.left; x <= r.right; x += 3) { pick(x, r.top + 1); pick(x, r.bottom - 1); }
    for (let y = r.top; y <= r.bottom; y += 3) { pick(r.left + 1, y); pick(r.right - 1, y); }
  } catch { return "#ffffff"; }
  const best = [...count.entries()].sort((p, q) => q[1] - p[1])[0];
  return best ? "rgb(" + best[0] + ")" : "#ffffff";
}
$("#typeFontBtn").onclick = () => { $("#toolOpts").hidden = true; typeFontSheet(); };
$("#fieldSize").addEventListener("pointerdown", e => { if (!R.lastField?.isConnected) { e.preventDefault(); toast("Toca primero el campo donde escribes y después cambia el tamaño", 3000); } });
$("#fieldSize").oninput = e => previewFieldSize(+e.target.value);
$("#fieldSize").onchange = e => { if (R.lastField?.isConnected) commitFieldSize(+e.target.value); };
// en Nota: texto con las letras lindas (va como imagen, con el color de la nota)
$("#fancyTextBtn").onclick = () => { $("#toolOpts").hidden = true; textSheet(DECO_CTX, { color: R.toolPrefs.text?.color }); };
$("#sizeRange").oninput = e => {
  const p = R.toolPrefs[R.tool]; if (!p) return;
  p.size = +e.target.value; applyToolParams(); store.setPref("tools", R.toolPrefs);
};
// cerrar opciones al tocar la página
/* como en Kilonotes: al elegir una herramienta, la barra de abajo pasa a mostrar sus opciones; la ✕ vuelve a las herramientas */
$("#optsBack").onclick = () => { $("#toolOpts").hidden = true; if (R.tool !== "type") setTool("type"); };
new MutationObserver(() => $(".dock-wrap").classList.toggle("opts", !$("#toolOpts").hidden)).observe($("#toolOpts"), { attributes: true, attributeFilter: ["hidden"] });
// cuentagotas: el próximo toque en la hoja toma el color de ese punto
window.addEventListener("pointerdown", e => {
  const t = R.picking; if (!t || !container.contains(e.target)) return;
  e.preventDefault(); e.stopImmediatePropagation();
  R.picking = null; container.classList.remove("picking");
  // primero lo que está encima (una foto o un sticker pegado), después la hoja
  const under = document.elementsFromPoint(e.clientX, e.clientY).filter(n => (n.tagName === "CANVAS" || n.tagName === "IMG") && n.closest("#viewer .page") && !n.classList.contains("graffiti-live"));
  const cv = [...document.querySelectorAll(".page .canvasWrapper canvas")].find(c => { const r = c.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; });
  if (!cv && !under.length) { toast("Toca dentro de la hoja"); return; }
  const sample = n => {
    const r = n.getBoundingClientRect(), w = n.width || n.naturalWidth, h = n.height || n.naturalHeight;
    const px = Math.floor((e.clientX - r.left) * (n.naturalWidth || n.width) / r.width), py = Math.floor((e.clientY - r.top) * (n.naturalHeight || n.height) / r.height);
    let g;
    if (n.tagName === "CANVAS") g = n.getContext("2d", { willReadFrequently: true });
    else { const c = document.createElement("canvas"); c.width = n.naturalWidth; c.height = n.naturalHeight; g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(n, 0, 0); }
    if (!g || !w || !h) return null;
    const d = g.getImageData(Math.max(0, px), Math.max(0, py), 1, 1).data;
    if (d[3] < 40) return null; // transparente: se mira lo de abajo
    return "#" + [d[0], d[1], d[2]].map(v => v.toString(16).padStart(2, "0")).join("").toUpperCase();
  };
  let hex = null;
  for (const n of [...under.filter(n => !n.closest(".canvasWrapper")), cv].filter(Boolean)) {
    try { hex = sample(n); } catch (err) { console.warn(err); }
    if (hex) break;
  }
  if (!hex) { toast("No pude tomar ese color"); return; }
  const p = R.toolPrefs[t]; if (!p) return;
  p.color = hex; store.setPref("tools", R.toolPrefs);
  if (R.tool !== t) setTool(t); else { applyToolParams(); showToolOpts(); }
  toast("Color tomado: " + hex);
}, true);

// Borrador: toca un elemento agregado para eliminarlo (no dibuja)
// o, en "Partes", pasa el dedo y borra solo ese pedazo de los trazos del lápiz
const ERASE_SIZES = [["Chico", 4], ["Mediano", 9], ["Grande", 18]];
R.erase = { part: true, size: 9 };
store.getPref("erase", null).then(v => { if (v) R.erase = { ...R.erase, ...v }; });
function erasePieces(pageIndex, path, rad) {
  const d2seg = (px, py, ax, ay, bx, by) => {
    const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
    let t = L ? ((px - ax) * dx + (py - ay) * dy) / L : 0; t = Math.max(0, Math.min(1, t));
    const qx = ax + t * dx - px, qy = ay + t * dy - py; return qx * qx + qy * qy;
  };
  const near = (x, y, r) => {
    const r2 = r * r;
    if (path.length === 1) return (x - path[0][0]) ** 2 + (y - path[0][1]) ** 2 <= r2;
    for (let i = 1; i < path.length; i++) if (d2seg(x, y, path[i - 1][0], path[i - 1][1], path[i][0], path[i][1]) <= r2) return true;
    return false;
  };
  const out = [];
  for (const ed of [...R.ui.getEditors(pageIndex)]) {
    if (ed.constructor?._type !== "ink" || ed.isEmpty?.()) continue;
    let data; try { data = ed.serialize(true); } catch { continue; }
    const pts = data?.paths?.points; if (!pts?.length) continue;
    const r = rad + (data.thickness || 1) / 2, step = Math.max(0.8, rad / 3);
    let changed = false; const runs = [];
    for (const arr of pts) {
      let run = [];
      const flush = () => { if (run.length >= 4) runs.push(run); run = []; };
      const add = (x, y) => { if (near(x, y, r)) { changed = true; flush(); } else run.push(x, y); };
      for (let i = 0; i + 1 < arr.length; i += 2) {
        const x = arr[i], y = arr[i + 1];
        if (i >= 2) { // completa los tramos largos para no saltear el borrador
          const px = arr[i - 2], py = arr[i - 1], n = Math.floor(Math.hypot(x - px, y - py) / step);
          for (let k = 1; k < n; k++) add(px + (x - px) * k / n, py + (y - py) * k / n);
        }
        add(x, y);
      }
      flush();
    }
    if (!changed) continue;
    out.push({ ed, data: runs.length ? { ...data, id: undefined, isCopy: false, annotationElementId: undefined, paths: { lines: null, points: runs.map(a => Float32Array.from(a)) } } : null });
  }
  return out;
}
function endInkSessions() {
  try { for (const pg of document.querySelectorAll("#viewer .page")) R.ui?.getLayer?.(+pg.dataset.pageNumber - 1)?.endDrawingSession?.(); } catch (err) { console.warn(err); }
  try { R.ui?.currentLayer?.endDrawingSession?.(); } catch {}
  // al cerrarse, PDF.js deja el trazo elegido (con su recuadro azul): no hace falta
  const calm = () => { try { R.ui?.unselectAll?.(); } catch {} };
  calm(); requestAnimationFrame(calm); setTimeout(calm, 60);
}
async function applyErase(pageIndex, path, rad) {
  const pieces = erasePieces(pageIndex, path, rad); if (!pieces.length) return false;
  return swapInk(pageIndex, pieces);
}
/* cambia trazos del lápiz por otros (borrar partes, forma perfecta) como un solo paso de deshacer */
async function swapInk(pageIndex, pieces) {
  const layer = R.ui.getLayer?.(pageIndex); if (!layer) return false;
  const olds = pieces.map(p => p.ed), news = [];
  for (const p of pieces) if (p.data) { try { const n = await layer.deserialize(p.data); if (n) news.push(n); } catch (err) { console.warn(err); } }
  // pdf.js anota cada trazo nuevo como un paso más: todo junto cuenta como un solo "deshacer"
  H.busy = true;
  try {
    R.ui.addCommands({
      cmd: () => { for (const o of olds) o.remove(); for (const n of news) layer.addOrRebuild(n); },
      undo: () => { for (const n of news) n.remove(); for (const o of olds) layer.addOrRebuild(o); },
      mustExec: true,
    });
  } finally { H.busy = false; }
  pushHist({ k: "ed", n: 1 + news.length });
  const calm = () => { R.ui.unselectAll?.(); if (document.activeElement?.closest?.(".annotationEditorLayer")) document.activeElement.blur(); };
  calm(); requestAnimationFrame(calm);
  markDirty(); return true;
}
container.addEventListener("pointerdown", e => {
  if (R.tool !== "eraser" || !R.ui || !R.erase.part) return;
  const pageDiv = e.target.closest?.(".page[data-page-number]"); if (!pageDiv) return;
  e.stopPropagation(); e.preventDefault();
  const pageIndex = +pageDiv.dataset.pageNumber - 1, pv = R.viewer.getPageView(pageIndex);
  const vp = pv?.viewport; if (!vp) return;
  // lo recién dibujado todavía no es un trazo hecho (PDF.js lo junta en una "sesión"): se cierra para poder borrarlo ya
  endInkSessions();
  const box = pageDiv.getBoundingClientRect(), k = box.width / vp.width;
  const rad = R.erase.size, radPx = rad * vp.scale * k;
  // se ve borrado al instante: el rastro se pinta con la hoja limpia de abajo (sin los trazos ni las imágenes)
  const dpr = Math.min(3, devicePixelRatio || 1);
  const cv = el("canvas", { class: "erase-trail" }); cv.width = Math.round(box.width * dpr); cv.height = Math.round(box.height * dpr);
  pageDiv.append(cv); const g = cv.getContext("2d"); g.scale(dpr, dpr);
  const base = pageDiv.querySelector(".canvasWrapper canvas");
  let paint = "rgba(255,255,255,1)";
  try { if (base?.width) { const pat = g.createPattern(base, "no-repeat"); pat.setTransform(new DOMMatrix().scale(box.width / base.width, box.height / base.height)); paint = pat; } } catch {}
  g.strokeStyle = g.fillStyle = paint; g.lineCap = g.lineJoin = "round"; g.lineWidth = radPx * 2;
  const path = [], screen = [];
  const at = ev => { const x = ev.clientX - box.left, y = ev.clientY - box.top; screen.push([x, y]); path.push(vp.convertToPdfPoint(x / k, y / k));
    g.beginPath(); if (screen.length === 1) { g.arc(x, y, radPx, 0, 7); g.fill(); } else { const [a, b] = screen[screen.length - 2]; g.moveTo(a, b); g.lineTo(x, y); g.stroke(); } };
  at(e);
  try { pageDiv.setPointerCapture?.(e.pointerId); } catch {}
  const move = ev => { if (ev.pointerId !== e.pointerId) return; ev.stopPropagation(); at(ev); };
  const eat = ev => { ev.stopPropagation(); ev.preventDefault(); };
  const up = async ev => {
    if (ev.pointerId !== e.pointerId) return;
    ev.stopPropagation(); // que el trazo de abajo no quede seleccionado
    addEventListener("click", eat, { capture: true, once: true }); setTimeout(() => removeEventListener("click", eat, true), 400);
    removeEventListener("pointermove", move, true); removeEventListener("pointerup", up, true); removeEventListener("pointercancel", up, true);
    // lo borrado se sigue viendo borrado mientras se guarda; después se saca el rastro
    let ok = false, ok2 = false;
    try { ok = await applyErase(pageIndex, path, rad); } catch (err) { console.warn(err); }
    try { ok2 = await eraseStampParts(pageIndex, pageDiv, screen, radPx); } catch (err) { console.warn(err); }
    requestAnimationFrame(() => cv.remove());
    if (ok || ok2) return;
    // un toque sobre una nota, imagen o resaltado lo borra entero, como siempre
    const [x0, y0] = screen[0], [x1, y1] = screen[screen.length - 1];
    if (Math.hypot(x1 - x0, y1 - y0) < 10 && eraseWholeAt(e.clientX, e.clientY)) return;
    toast("Ahí no había nada para borrar", 1800);
  };
  addEventListener("pointermove", move, true); addEventListener("pointerup", up, true); addEventListener("pointercancel", up, true);
}, true);
/* borrar partes también de imágenes, stickers, grafitis y cintas: se borra ese pedazo de la imagen */
async function eraseStampParts(pageIndex, pageDiv, screen, radPx) {
  const pb = pageDiv.getBoundingClientRect();
  const pts = screen.map(([x, y]) => [x + pb.left, y + pb.top]);
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const L = Math.min(...xs) - radPx, T = Math.min(...ys) - radPx, Rr = Math.max(...xs) + radPx, B = Math.max(...ys) + radPx;
  const eds = [...(R.ui?.getEditors?.(pageIndex) || [])].filter(ed => ed.constructor?._type === "stamp" && ed.div?.isConnected);
  const hits = eds.filter(ed => { const r = ed.div.getBoundingClientRect(); return r.width && r.left < Rr && r.right > L && r.top < B && r.bottom > T; });
  if (!hits.length) return false;
  const start = H.undo.length; let any = false;
  for (const ed of hits) {
    try {
      const r = ed.div.getBoundingClientRect();
      const bmp = await createImageBitmap(await (await fetch(ed.serialize(true)?.bitmapUrl)).blob());
      const sx = bmp.width / r.width, sy = bmp.height / r.height;
      const cv = document.createElement("canvas"); cv.width = bmp.width; cv.height = bmp.height;
      const g = cv.getContext("2d"); g.drawImage(bmp, 0, 0);
      const before = g.getImageData(0, 0, cv.width, cv.height).data; let aBefore = 0; for (let i = 3; i < before.length; i += 4) aBefore += before[i];
      g.globalCompositeOperation = "destination-out"; g.lineCap = g.lineJoin = "round";
      g.save(); g.scale(sx, sy); g.lineWidth = radPx * 2; g.beginPath();
      pts.forEach(([x, y], i) => { const px = x - r.left, py = y - r.top; i ? g.lineTo(px, py) : g.moveTo(px, py); });
      if (pts.length === 1) { g.arc(pts[0][0] - r.left, pts[0][1] - r.top, radPx, 0, 7); g.fill(); } else g.stroke();
      g.restore();
      const after = g.getImageData(0, 0, cv.width, cv.height).data; let aAfter = 0; for (let i = 3; i < after.length; i += 4) aAfter += after[i];
      if (aAfter >= aBefore) continue; // no tocó nada visible
      any = true;
      const { x, y, width: w, height: h } = ed;
      await setMode(ED.STAMP);
      try { R.ui.setSelected(ed); } catch {}
      await sleep(40); R.ui.delete();
      if (aAfter > aBefore * 0.01) {
        const layer = R.ui.getLayer?.(pageIndex);
        const file = new File([await new Promise(res => cv.toBlob(res, "image/png"))], "imagen.png", { type: "image/png" });
        const ids = new Set([...R.ui.getEditors(pageIndex)].map(e => e.id));
        layer?.addNewEditor({ bitmapFile: file });
        const ned = await waitNewEditor(pageIndex, ids);
        if (ned) placeEditor(ned, x, y, w, h);
      }
    } catch (err) { console.warn(err); }
  }
  if (!any) return false;
  R.ui.unselectAll?.();
  // todo junto cuenta como un solo "deshacer"
  const added = H.undo.splice(start); if (added.length) pushHist({ k: "ed", n: added.reduce((n, e) => n + (e.k === "ed" ? e.n || 1 : 0), 0) || 1 });
  if (R.tool === "eraser") await setMode(ED.INK);
  markDirty(); return true;
}
function eraseWholeAt(x, y) {
  // "Solo resaltado": borra el resaltado y deja lo escrito debajo
  const sel = R.erase.only ? ".annotationEditorLayer .highlightEditor" : ".annotationEditorLayer .editor, .annotationEditorLayer [id^='pdfjs_internal_editor_']";
  const target = document.elementsFromPoint(x, y).find(n => n.closest?.(sel));
  const node = target?.closest(".annotationEditorLayer [id^='pdfjs_internal_editor_']");
  const ed = node && R.ui.getEditor(node.id);
  if (ed) { R.ui.setSelected(ed); R.ui.delete(); toast("Borrado · puedes deshacerlo"); markDirty(); }
  return !!ed;
}
container.addEventListener("pointerdown", e => {
  if (R.tool !== "eraser" || !R.ui || R.erase.part) return;
  e.stopPropagation(); e.preventDefault();
  eraseWholeAt(e.clientX, e.clientY);
}, true);
$("#delSelBtn").onclick = () => { R.ui?.delete(); $("#delSelBtn").hidden = true; markDirty(); };
$("#undoBtn").onclick = () => histStep(true);
$("#redoBtn").onclick = () => histStep(false);

// Imagen sobre la página
$("#imageInput").onchange = async e => {
  const f0 = e.target.files[0]; e.target.value = "";
  if (f0) await placeImageFile(f0);
};
const PHOTO_UI = { openSheet, closeSheet, el, toast };
async function placeImageFile(f0) {
  const f = await rasterIfSvg(f0, 2000); if (!f) { toast("No pude abrir esa imagen"); return; }
  const out = await editPhoto(f, PHOTO_UI);
  if (out) await addStamp(out);
}
/* imagen: de los archivos, buscada en internet o pegada (la que copiaste de otra página) */
async function pasteImage() {
  // primero se intenta leer directo; en el celu casi nunca se puede, así que se abre un recuadro para pegar
  try {
    if (navigator.clipboard?.read) for (const it of await navigator.clipboard.read()) {
      const type = it.types.find(t => t.startsWith("image/"));
      if (type) { const b = await it.getType(type); await placeImageFile(new File([b], "pegada." + (type.split("/")[1] || "png"), { type })); return; }
    }
  } catch {}
  pasteBox();
}
/* recuadro para pegar: se mantiene apretado y se elige Pegar (en la compu, Ctrl + V) */
function pasteBox() {
  const box = el("div", { class: "paste-box", contenteditable: "true", inputmode: "none", "aria-label": "Pega la imagen aquí" });
  const take = async f => { closeSheet(); await placeImageFile(f); };
  const fromUrl = async src => {
    try {
      const b = await (await fetch(src)).blob();
      if (b.type.startsWith("image/")) return take(new File([b], "pegada." + (b.type.split("/")[1] || "png"), { type: b.type }));
    } catch {}
    toast("No pude traer esa imagen. Prueba guardándola y subiéndola desde tus archivos.", 4500);
  };
  box.addEventListener("paste", e => {
    e.preventDefault(); e.stopPropagation();
    const dt = e.clipboardData;
    const f = [...(dt?.files || [])].find(x => x.type.startsWith("image/"))
      || [...(dt?.items || [])].filter(i => i.kind === "file" && i.type.startsWith("image/")).map(i => i.getAsFile()).find(Boolean);
    if (f) return take(f);
    const html = dt?.getData("text/html") || "", m = html.match(/<img[^>]+src=["']([^"']+)["']/i);
    const txt = (dt?.getData("text/plain") || "").trim();
    const src = m?.[1] || (/^(https?:|data:image\/)/.test(txt) ? txt : "");
    if (src) return fromUrl(src);
    toast("Lo copiado no es una imagen", 3000);
  });
  // si el teclado mete la imagen como contenido, también se toma
  box.addEventListener("input", () => { const img = box.querySelector("img"); box.textContent = ""; if (img?.src) fromUrl(img.src); });
  openSheet("Pegar imagen", [
    el("p", { class: "muted", text: matchMedia("(hover: hover)").matches ? "Toca el recuadro y aprieta Ctrl + V." : "Mantén apretado el recuadro y toca Pegar." }),
    box,
  ]);
  setTimeout(() => box.focus(), 120);
}
function imageMenu() {
  openSheet("Imagen", [
    menuItem("i-image", "De mis archivos", () => $("#imageInput").click(), { sub: "Una foto o imagen de tu dispositivo" }),
    $("#reader").classList.contains("sign-mode") ? null : menuItem("i-search", "Buscar en internet", () => imageSearchSheet({ el, openSheet, closeSheet, toast, busy, pick: placeImageFile }), { sub: "Tocas una y va a la hoja, sin descargarla" }),
    menuItem("i-image", "Pegar imagen copiada", () => pasteImage(), { sub: "La que copiaste de otra página o app" }),
  ]);
}
/* Ctrl + V con una imagen copiada la pone en la hoja abierta */
document.addEventListener("paste", e => {
  if (!R.viewer || $("#reader")?.hidden) return;
  const t = e.target; if (t?.closest?.("input, textarea, [contenteditable=''], [contenteditable='true']")) return;
  const f = [...(e.clipboardData?.files || [])].find(x => x.type.startsWith("image/"));
  if (!f) return;
  e.preventDefault(); placeImageFile(f);
});

/* ---------- campos para fotos en el PDF ----------
   Un botón de formulario cuyo nombre empieza con "foto" (o un campo de imagen de Acrobat)
   se vuelve un lugar para fotos. La forma sale del nombre: foto_circulo, foto_corazon,
   foto_redondeada, foto_arco; si no dice nada, es recta. */
const SLOT_SHAPES = [["circulo", "circulo"], ["círculo", "circulo"], ["circle", "circulo"], ["corazon", "corazon"], ["corazón", "corazon"], ["heart", "corazon"],
  ["redondeada", "redondeada"], ["rounded", "redondeada"], ["arco", "arco"], ["arch", "arco"]];
function slotInfo(a) {
  if (a.subtype !== "Widget" || a.fieldType !== "Btn" || !a.pushButton || !a.rect) return null;
  const name = String(a.fieldName || "").toLowerCase();
  const isNamed = /(^|[._\s-])(foto|imagen|photo|image)/.test(name);
  const isAcrobatImage = /buttonImportIcon/.test(JSON.stringify(a.actions || {}));
  if (!isNamed && !isAcrobatImage) return null;
  return { id: a.id, shape: SLOT_SHAPES.find(([k]) => name.includes(k))?.[1] || "recta", rect: a.rect };
}
async function addPhotoSlots(pv) {
  const host = pv?.div, page = pv?.pdfPage;
  if (!host || !page || (pv.viewport?.rotation || 0) % 360 !== 0) return;
  if (host.querySelector(":scope > .photo-slots")) { muteSlotWidgets(host); return; }
  const annots = await page.getAnnotations({ intent: "display" });
  if (host.querySelector(":scope > .photo-slots")) return;
  const layer = el("div", { class: "photo-slots" });
  const [vx0, vy0, vx1, vy1] = page.view, W = vx1 - vx0, H = vy1 - vy0;
  for (const a of annots) {
    const s = slotInfo(a); if (!s) continue;
    const x1 = Math.min(s.rect[0], s.rect[2]), x2 = Math.max(s.rect[0], s.rect[2]);
    const y1 = Math.min(s.rect[1], s.rect[3]), y2 = Math.max(s.rect[1], s.rect[3]);
    const g = { left: (x1 - vx0) / W, top: (vy1 - y2) / H, w: (x2 - x1) / W, h: (y2 - y1) / H, ptW: x2 - x1, ptH: y2 - y1 };
    if (layer.querySelector(`[data-slot="${s.id}"]`)) continue;
    const near = r => Math.abs(Math.min(r[0], r[2]) - x1) < 3 && Math.abs(Math.max(r[1], r[3]) - y2) < 3 && Math.abs(Math.abs(r[2] - r[0]) - (x2 - x1)) < 3;
    const filled = annots.some(o => o.subtype === "Stamp" && o.rect && near(o.rect));
    layer.append(el("button", { class: "photo-slot" + (filled ? " filled" : ""), "data-slot": s.id, "aria-label": filled ? "Cambiar esta foto" : "Agregar una foto aquí",
      style: `left:${g.left * 100}%;top:${g.top * 100}%;width:${g.w * 100}%;height:${g.h * 100}%`,
      onclick: e => { e.preventDefault(); e.stopPropagation(); fillSlot(pv.id - 1, s, g, e.currentTarget); } }));
  }
  if (layer.childElementCount) { host.append(layer); muteSlotWidgets(host); }
}
// el botón original del PDF queda debajo y se "comía" el toque: lo dejamos pasar al lugar para fotos
function muteSlotWidgets(host) {
  for (const b of host.querySelectorAll(":scope > .photo-slots [data-slot]")) {
    const w = host.querySelector(`.annotationLayer [data-annotation-id="${b.dataset.slot}"]`);
    if (w) w.style.pointerEvents = "none";
  }
}
async function waitNewEditor(pageIndex, before) {
  let ed = null;
  for (let i = 0; i < 120; i++) {
    ed = [...R.ui.getEditors(pageIndex)].find(e => !before.has(e.id));
    if (ed?.width && ed.div && !ed.div.hidden) return ed;
    await sleep(50);
  }
  return ed?.width ? ed : null;
}
/** Espera a que la imagen recién puesta ya se vea en la hoja (como mucho 2 segundos). */
async function stampShown(ed) {
  for (let i = 0; ed && i < 40; i++) {
    const c = ed.div?.querySelector("canvas, img");
    if (c && (c.width || c.naturalWidth) && c.getBoundingClientRect().width > 0) return;
    await sleep(50);
  }
}
function placeEditor(ed, x, y, w, h) {
  Object.assign(ed, { x, y, width: w, height: h });
  ed.setDims(); ed.fixAndSetPosition(); ed.onScaleChanging?.();
}
function pickImageFile() {
  return new Promise(resolve => {
    const input = el("input", { type: "file", accept: "image/png,image/jpeg,image/webp,image/gif,image/heic,image/svg+xml,.svg,image/*" });
    input.addEventListener("change", async () => { const f = input.files?.[0]; if (!f) return resolve(null); const r = await rasterIfSvg(f, 2000); if (!r) toast("No pude abrir esa imagen"); resolve(r); }, { once: true });
    input.addEventListener("cancel", () => resolve(null), { once: true });
    input.click();
  });
}
async function fillSlot(pageIndex, slot, g, btn) {
  if (!R.viewer) return;
  const file = await pickImageFile(); if (!file) return;
  const out = await editPhoto(file, PHOTO_UI, { aspect: g.ptW / g.ptH, shape: slot.shape, outW: Math.min(1600, Math.round(g.ptW * 3)), title: "Foto para este lugar", zoomOut: true });
  if (!out) return;
  await setTool("image");
  const layer = R.ui?.getLayer?.(pageIndex);
  if (!layer) { toast("Toca la página y vuelve a intentar"); return; }
  // si ya había una foto en este lugar, se reemplaza
  await sleep(100);
  const close = (a, b) => Math.abs(a - b) < 0.012;
  let replaced = false;
  for (const e of [...R.ui.getEditors(pageIndex)]) {
    if (e.constructor?._type !== "stamp") continue;
    if (close(e.x, g.left) && close(e.y, g.top) && close(e.width, g.w) && close(e.height, g.h)) { e.remove(); replaced = true; }
  }
  const before = new Set([...R.ui.getEditors(pageIndex)].map(e => e.id));
  layer.addNewEditor({ bitmapFile: out });
  const ed = await waitNewEditor(pageIndex, before);
  if (ed && !ed.parentRotation) placeEditor(ed, g.left, g.top, g.w, g.h);
  btn?.classList.add("filled"); btn?.setAttribute("aria-label", "Cambiar esta foto");
  R.ui.unselectAll?.();
  markDirty();
  await setTool("type");
  toast(replaced ? "Foto cambiada" : "Foto lista. Para cambiarla, tócala de nuevo.", 3200);
}
/* ---------- agregar: foto, stickers, formas y texto con tipografía ---------- */
$("#selectBtn").onclick = () => {
  if (!R.viewer) return;
  if (VX.skipClick) { VX.skipClick = false; return; }
  if (VX.on) { stopVertexEdit(); return; }
  MS.on ? stopMultiSelect() : startMultiSelect();
};
/* mantener apretado Seleccionar: aparece "Selección de vértices" */
{
  let t = 0;
  const b = $("#selectBtn");
  if (!LITE) b.addEventListener("pointerdown", () => { clearTimeout(t); t = setTimeout(() => { VX.skipClick = true; vertexMenu(b); }, 500); });
  for (const ev of ["pointerup", "pointerleave", "pointercancel"]) b.addEventListener(ev, () => clearTimeout(t));
  b.addEventListener("contextmenu", e => e.preventDefault());
}
function vertexMenu(btn) {
  document.querySelector(".vx-pop")?.remove();
  const r = btn.getBoundingClientRect();
  const pop = el("div", { class: "vx-pop", style: `left:${Math.max(8, r.left + r.width / 2 - 110)}px;bottom:${innerHeight - r.top + 8}px` },
    el("button", { onclick: () => { pop.remove(); if (VX.on) stopVertexEdit(); startMultiSelect(); } }, icon("i-select"), el("span", { text: "Seleccionar" })),
    el("button", { onclick: () => { pop.remove(); startVertexEdit(); } }, icon("i-pen"), el("span", { text: "Selección de vértices" })));
  document.body.append(pop);
  setTimeout(() => addEventListener("pointerdown", function off(e) { if (!pop.contains(e.target)) { pop.remove(); removeEventListener("pointerdown", off, true); } }, true), 0);
}
/* ---------- selección de vértices (como en Illustrator): tocas un trazo, aparecen sus puntos
   y los arrastras; los puntos de al lado acompañan suave, así la línea no se quiebra ---------- */
const VX = { on: false, skipClick: false, overlay: null, pill: null, cur: null, drag: null };
async function startVertexEdit() {
  if (!R.viewer) return;
  if (MS.on) await stopMultiSelect();
  await setTool("type"); await setMode(ED.INK); await setMode(ED.STAMP); await setMode(ED.INK);
  VX.on = true;
  document.querySelectorAll(".tool[data-tool]").forEach(b => b.setAttribute("aria-pressed", "false"));
  $("#selectBtn").setAttribute("aria-pressed", "true");
  const cr = container.getBoundingClientRect();
  VX.overlay = el("div", { class: "msel-overlay vx-overlay", style: `left:${cr.left}px;top:${cr.top}px;width:${cr.width}px;height:${cr.height}px` });
  // grosor del trazo elegido
  VX.thick = el("input", { type: "range", min: "0.5", max: "40", step: "0.5", "aria-label": "Grosor del trazo" });
  VX.thick.oninput = () => { const c = VX.cur; if (!c) return; c.width = +VX.thick.value * c.g.vp.scale * c.g.k; vxShow(); };
  VX.thick.onchange = () => vxSetThickness(+VX.thick.value);
  VX.thickRow = el("label", { class: "vx-thick", hidden: true }, el("small", { text: "Grosor" }), VX.thick);
  VX.pill = el("div", { class: "zoom-pill msel-pill", role: "group", "aria-label": "Vértices" },
    el("span", { class: "wo-hint", text: "Toca un trazo y arrastra sus puntos" }), VX.thickRow,
    el("button", { class: "zp-fit msel-done", onclick: stopVertexEdit, text: "Listo" }));
  $("#reader").append(VX.overlay, VX.pill);
  VX.overlay.addEventListener("pointerdown", vxDown);
  VX.overlay.addEventListener("pointermove", vxMove);
  VX.overlay.addEventListener("pointerup", vxUp);
  VX.overlay.addEventListener("pointercancel", vxUp);
  VX.overlay.addEventListener("wheel", e => { container.scrollTop += e.deltaY; vxShow(); }, { passive: true });
}
async function stopVertexEdit() {
  if (!VX.on) return;
  VX.on = false; vxClear();
  VX.overlay?.remove(); VX.pill?.remove(); VX.overlay = VX.pill = null;
  $("#selectBtn").setAttribute("aria-pressed", "false");
  await setTool("type");
}
function vxClear() { if (VX.cur?.ed?.div) VX.cur.ed.div.style.visibility = ""; VX.cur = null; VX.overlay?.querySelector(".vx-svg")?.remove(); if (VX.thickRow) VX.thickRow.hidden = true; }
async function vxSetThickness(v) {
  const c = VX.cur; if (!c) return;
  const { vp, k, data, pageIndex } = c.g;
  const points = c.lines.map(line => Float32Array.from(line.flatMap(([x, y]) => vp.convertToPdfPoint(x / k, y / k))));
  const ok = await swapInk(pageIndex, [{ ed: c.ed, data: { ...data, thickness: v, id: undefined, isCopy: false, annotationElementId: undefined, paths: { lines: null, points } } }]);
  if (!ok) { toast("No se pudo cambiar el grosor"); return; }
  const eds = [...(R.ui.getEditors(pageIndex) || [])].filter(x => x.constructor?._type === "ink"), ed = eds[eds.length - 1];
  if (VX.cur?.ed?.div) VX.cur.ed.div.style.visibility = "";
  const g = ed && vxGeom(ed, pageIndex);
  if (g) { VX.cur = { ...c, ed, g, lines: g.lines.map(l => l.map(p => p.slice())), width: (g.data.thickness || v) * g.vp.scale * g.k }; ed.div.style.visibility = "hidden"; vxShow(); }
  else vxClear();
}
// trazos en pantalla: cada línea del trazo como lista de puntos [x, y] relativos a la hoja
function vxGeom(ed, pageIndex) {
  const pv = R.viewer.getPageView(pageIndex), vp = pv?.viewport, pg = pv?.div; if (!vp || !pg) return null;
  let data; try { data = ed.serialize(true); } catch { return null; }
  const pts = data?.paths?.points; if (!pts?.length) return null;
  const box = pg.getBoundingClientRect(), k = box.width / vp.width;
  const lines = pts.map(arr => { const out = []; for (let i = 0; i + 1 < arr.length; i += 2) { const [x, y] = vp.convertToViewportPoint(arr[i], arr[i + 1]); out.push([x * k, y * k]); } return out; });
  return { data, lines, box, k, vp, pageIndex };
}
function vxFind(x, y) {
  for (const pg of document.querySelectorAll("#viewer .page")) {
    const b = pg.getBoundingClientRect(); if (x < b.left || x > b.right || y < b.top || y > b.bottom) continue;
    const i = +pg.dataset.pageNumber - 1;
    let best = null;
    for (const ed of R.ui?.getEditors?.(i) || []) {
      if (ed.constructor?._type !== "ink" || !ed.div?.isConnected) continue;
      const g = vxGeom(ed, i); if (!g) continue;
      for (const [li, line] of g.lines.entries()) for (const [px, py] of line) {
        const d = Math.hypot(px + b.left - x, py + b.top - y);
        if (d < 22 && (!best || d < best.d)) best = { d, ed, g, li };
      }
    }
    return best;
  }
  return null;
}
// puntos para agarrar: uno cada tanto a lo largo del trazo, y siempre las puntas y las esquinas
function vxHandles(line) {
  const out = [0]; let acc = 0;
  for (let i = 1; i < line.length; i++) {
    acc += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
    const corner = i < line.length - 1 && (() => {
      const a1 = Math.atan2(line[i][1] - line[i - 1][1], line[i][0] - line[i - 1][0]), a2 = Math.atan2(line[i + 1][1] - line[i][1], line[i + 1][0] - line[i][0]);
      let t = Math.abs(a2 - a1); if (t > Math.PI) t = 2 * Math.PI - t; return t > 0.9; })();
    if (acc > 26 || corner) { out.push(i); acc = 0; }
  }
  if (out[out.length - 1] !== line.length - 1) out.push(line.length - 1);
  return out;
}
function vxShow() {
  const c = VX.cur; if (!c) return;
  VX.overlay.querySelector(".vx-svg")?.remove();
  const o = VX.overlay.getBoundingClientRect(), b = c.ed.parent?.div?.closest(".page")?.getBoundingClientRect() || c.g.box;
  const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg");
  svg.setAttribute("class", "vx-svg"); Object.assign(svg.style, { left: b.left - o.left + "px", top: b.top - o.top + "px", width: b.width + "px", height: b.height + "px" });
  const s = b.width / c.g.box.width;
  for (const line of c.lines) {
    const pth = document.createElementNS(ns, "polyline");
    pth.setAttribute("points", line.map(([x, y]) => `${x * s},${y * s}`).join(" "));
    pth.setAttribute("class", "vx-path"); pth.style.strokeWidth = Math.max(1, c.width * s) + "px"; pth.style.stroke = c.color;
    svg.append(pth);
  }
  c.lines.forEach((line, li) => vxDup(c, li) ? null : vxHandles(line).forEach(i => {
    const h = document.createElementNS(ns, "rect"), [x, y] = line[i];
    h.setAttribute("x", x * s - 5); h.setAttribute("y", y * s - 5); h.setAttribute("width", 10); h.setAttribute("height", 10);
    h.setAttribute("class", "vx-h" + (VX.drag && VX.drag.li === li && VX.drag.i === i ? " on" : ""));
    svg.append(h);
  }));
  VX.overlay.append(svg);
}
// PDF.js a veces guarda la misma línea dos veces: se muestra una sola y se mueven juntas
function vxDup(c, li) {
  const a = c.g.lines[li];
  return c.g.lines.slice(0, li).some(b => Math.hypot(a[0][0] - b[0][0], a[0][1] - b[0][1]) < 1 && Math.hypot(a[a.length - 1][0] - b[b.length - 1][0], a[a.length - 1][1] - b[b.length - 1][1]) < 1);
}
function vxDown(e) {
  VX.overlay.setPointerCapture(e.pointerId);
  const c = VX.cur;
  if (c) {
    // ¿un punto del trazo elegido?
    const b = c.ed.parent?.div?.closest(".page")?.getBoundingClientRect() || c.g.box, s = b.width / c.g.box.width;
    let hit = null;
    c.lines.forEach((line, li) => vxDup(c, li) ? null : vxHandles(line).forEach(i => { const d = Math.hypot(line[i][0] * s + b.left - e.clientX, line[i][1] * s + b.top - e.clientY); if (d < 18 && (!hit || d < hit.d)) hit = { d, li, i }; }));
    if (hit) { VX.drag = { ...hit, x: e.clientX, y: e.clientY, s, orig: c.lines.map(l => l.map(p => p.slice())) }; vxShow(); return; }
  }
  const f = vxFind(e.clientX, e.clientY);
  vxClear();
  if (!f) return;
  const p0 = R.toolPrefs.pen;
  VX.cur = { ed: f.ed, g: f.g, lines: f.g.lines.map(l => l.map(p => p.slice())), color: f.g.data.color ? `rgb(${f.g.data.color.join(",")})` : p0.color,
    width: (f.g.data.thickness || p0.size) * f.g.vp.scale * f.g.k };
  f.ed.div.style.visibility = "hidden";
  if (VX.thickRow) { VX.thickRow.hidden = false; VX.thick.value = String(f.g.data.thickness || p0.size); }
  vxShow();
}
function vxMove(e) {
  const d = VX.drag, c = VX.cur; if (!d || !c) return;
  const dx = (e.clientX - d.x) / d.s, dy = (e.clientY - d.y) / d.s;
  // los puntos cercanos acompañan con menos fuerza (como arrastrar un ancla con sus manejadores)
  const line = d.orig[d.li], R0 = 34;
  let acc = 0; const dist = line.map(() => 0);
  for (let i = d.i + 1; i < line.length; i++) { acc += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]); dist[i] = acc; }
  acc = 0; for (let i = d.i - 1; i >= 0; i--) { acc += Math.hypot(line[i][0] - line[i + 1][0], line[i][1] - line[i + 1][1]); dist[i] = acc; }
  const wOf = i => dist[i] < R0 ? (1 + Math.cos(Math.PI * dist[i] / R0)) / 2 : 0;
  c.lines[d.li] = line.map(([x, y], i) => { const w = wOf(i); return [x + dx * w, y + dy * w]; });
  // las copias de la misma línea acompañan: cada punto toma el peso del punto más cercano
  const same = (a, b) => Math.hypot(a[0][0] - b[0][0], a[0][1] - b[0][1]) < 1 && Math.hypot(a[a.length - 1][0] - b[b.length - 1][0], a[a.length - 1][1] - b[b.length - 1][1]) < 1;
  d.orig.forEach((other, li) => {
    if (li === d.li || !same(line, other)) return;
    c.lines[li] = other.map(([x, y]) => { let bi = 0, bd = Infinity; line.forEach(([px, py], i) => { const q = (px - x) ** 2 + (py - y) ** 2; if (q < bd) { bd = q; bi = i; } }); const w = wOf(bi); return [x + dx * w, y + dy * w]; });
  });
  vxShow();
}
async function vxUp() {
  const d = VX.drag, c = VX.cur; VX.drag = null;
  if (!d || !c) return;
  const moved = c.lines[d.li].some((p, i) => Math.abs(p[0] - d.orig[d.li][i][0]) + Math.abs(p[1] - d.orig[d.li][i][1]) > 0.5);
  if (!moved) { vxShow(); return; }
  const { vp, k, data, pageIndex } = c.g;
  const points = c.lines.map(line => Float32Array.from(line.flatMap(([x, y]) => vp.convertToPdfPoint(x / k, y / k))));
  const ok = await swapInk(pageIndex, [{ ed: c.ed, data: { ...data, id: undefined, isCopy: false, annotationElementId: undefined, paths: { lines: null, points } } }]);
  if (!ok) { toast("No se pudo mover ese punto"); return; }
  // el trazo nuevo queda elegido para seguir moviendo puntos
  const eds = [...(R.ui.getEditors(pageIndex) || [])].filter(x => x.constructor?._type === "ink");
  const ed = eds[eds.length - 1];
  if (VX.cur?.ed?.div) VX.cur.ed.div.style.visibility = "";
  if (ed) { const g = vxGeom(ed, pageIndex); if (g) { VX.cur = { ...c, ed, g, lines: g.lines.map(l => l.map(p => p.slice())) }; ed.div.style.visibility = "hidden"; vxShow(); return; } }
  vxClear();
}
$("#insertBtn").onclick = () => { if (R.viewer) { if (MS.on) stopMultiSelect(); addMenu(); } };
/** Elige un archivo .ttf/.otf/.woff, lo suma a las letras y devuelve la letra nueva (o null). */
function pickMyFont() {
  const i = el("input", { type: "file", accept: ".ttf,.otf,.woff,font/ttf,font/otf,font/woff" });
  return new Promise(res => {
    i.onchange = async () => {
      const file = i.files?.[0]; if (!file) return res(null);
      try { await addMyFont(file); toast("Letra agregada"); res(FONTS[FONTS.length - 1]); }
      catch (e) { toast("No se pudo: " + e.message, 4000); res(null); }
    };
    i.click();
  });
}
/** Chip "+ Subir letra" al final de una fila de letras: suma la letra a la fila y la elige. */
function upFontChip(mk, pick) {
  const b = el("button", { class: "chip chip-up", type: "button", onclick: async () => {
    const f = await pickMyFont(); if (!f) return;
    row.before(mk(f)); pick?.(f);
  } }, "+ Subir letra");
  // "Mis letras": para borrar las que subiste (la fila se rearma al cerrar)
  const row = el("span", { class: "chip-up-wrap", style: "display:contents" }, b,
    el("button", { class: "chip chip-up", type: "button", onclick: () => myFontsSheet({ onChange: (kind, f) => {
      const parent = row.parentElement; if (!parent) return;
      if (kind === "gone") { for (const c of [...parent.children]) if (c !== row && (c.dataset?.k === f.name || c.textContent === f.name)) c.remove(); }
      else { const ff = FONTS.find(x => x.name === f.name && x.mine); if (ff) row.before(mk(ff)); }
    } }) }, "Mis letras"));
  return row;
}
/** Las letras que subiste: se ven con su forma, se borran con la ✕ y se vuelven a poner. */
function myFontsSheet({ onChange, back } = {}) {
  const list = myFonts();
  const body = list.length ? list.map((f, i) => el("div", { class: "tpl-row font-row" },
    el("span", { class: "font-sample", style: `font-family:"${myFontFamily(f.id)}";font-size:20px`, text: f.name }),
    el("button", { class: "icon-btn", "aria-label": "Borrar " + f.name, onclick: async () => {
      const gone = await removeMyFont(f.id); if (gone) lastFont = { f: gone, i };
      if (gone) onChange?.("gone", gone); myFontsSheet({ onChange, back });
    } }, icon("i-trash"))))
    : [el("p", { class: "muted", text: "Todavía no subiste letras." })];
  openSheet("Mis letras", [...body,
    lastFont ? el("button", { class: "btn ghost small", onclick: async () => { const { f, i } = lastFont; lastFont = null; await restoreMyFont(f, i); onChange?.("back", f); myFontsSheet({ onChange, back }); } }, "Volver a poner " + lastFont.f.name) : null,
    el("p", { class: "muted small-hint", text: "Lo que ya escribiste con una letra borrada queda como está en el PDF. En la portada, el título pasa a la letra de siempre." }),
    back ? el("div", { class: "row end" }, el("button", { class: "btn ghost small", text: "Volver", onclick: back })) : null]);
}
let lastFont = null;
const DECO_CTX = { openSheet, closeSheet, el, toast, colorWheel, store, downloadBlob, icon: n => icon(n), upFontChip,
  addImage: (f, o) => f && addStamp(f, `Muévelo o agrándalo. ${DONE_HINT}. Después: mantenlo apretado para moverlo.`, o?.width),
  searchImages: LITE ? null : q => imageSearchSheet({ el, openSheet, closeSheet, toast, busy, pick: f => DECO_CTX.addImage(f) }, q, "sinfondo"),
  cutout: f => cutoutSticker(DECO_CTX, f), onlyMine: LITE };
function addMenu() {
  openSheet("Insertar", [
    menuItem("i-addpage", "Agregar hojas", () => addPagesSheet(), { sub: LITE ? "Lisas, rayadas, punteadas, cuadriculadas o de otro PDF" : "Lisas, rayadas, plantillas, de otro PDF o una imagen" }),
    menuItem("i-sticker", "Sticker", () => stickersSheet(DECO_CTX), { sub: LITE ? "Tus stickers: súbelos o recórtalos de una foto" : "Los de Lin y los tuyos, tal cual, sin editar" }),
    menuItem("i-search", "Imagen de internet", () => imageSearchSheet({ el, openSheet, closeSheet, toast, busy, pick: placeImageFile }), { sub: "Buscas, tocas una y va a la hoja" }),
    menuItem("i-image", "Marcos", () => framesSheet(), { sub: "Para poner fotos adentro: polaroid, círculo, corazón y más" }),
    menuItem("i-scissors", "Recortar sticker", async () => cutoutSticker(DECO_CTX, await pickImageFile()), { sub: "De una foto: rodeas lo que quieres o quitas el fondo" }),
    menuItem("i-mic", "Audio", () => recordSheet(), { sub: "Graba una nota de voz en esta hoja" }),
    menuItem("i-video", "Video", () => pickVideo(), { sub: "De la galería o la cámara, hasta 3 minutos. Queda guardado en la app" }),
    menuItem("i-card", "Tarjeta de estudio", () => cardEditor(), { sub: "Pregunta de un lado, respuesta del otro" }),
    menuItem("i-palette", "Forma", () => shapesSheet(DECO_CTX), { sub: "Líneas, flechas, rectángulos, círculos, corazones" }),
    menuItem("i-pen", "Mis formas", () => myShapesSheet(DECO_CTX), { sub: "Dibuja tu forma, rellénala, guárdala o bájala. También sube SVG" }),
    menuItem("i-book", "Bloques", () => blocksSheet(), { sub: "Un mapa mental, una lista con casillas y más, sacados de las plantillas" }),
    menuItem("i-sticker", "Cinta", () => tapeSheet(DECO_CTX), { sub: "Washi tape con rayas, lunares, cuadrillé o tu diseño" }),
    menuItem("i-qr", "Código QR", () => qrMenu(), { sub: "Crea uno para pegar en la hoja o lee uno" }),
  ]);
}
/* ---------- links: tocar un sticker, una imagen o un texto y que abra una página web u otra hoja ---------- */
async function linkForHit(hit) {
  const ed = await editorForHit(hit);
  if (!ed) { await backToType(); return; }
  const rect = [ed.x, ed.y, ed.width, ed.height], page = hit.page;
  R.ui.unselectAll?.();
  await backToType();
  linkSheet(page, rect);
}
function linkSheet(pageIndex, rect) {
  const N = R.viewer.pagesCount;
  let kind = "web";
  const url = el("input", { type: "url", placeholder: "https://…", autocomplete: "off", inputmode: "url" });
  const pg = el("input", { type: "number", min: "1", max: String(N), placeholder: `De 1 a ${N}`, inputmode: "numeric" });
  const webBox = el("label", { class: "field" }, "Página web", url), pageBox = el("label", { class: "field", hidden: true }, "Número de hoja", pg);
  const seg = el("div", { class: "seg" }, ...[["web", "A una página web"], ["hoja", "A otra hoja"]].map(([k, t]) => el("button", { "data-k": k, text: t, "aria-pressed": String(k === kind), onclick: () => {
    kind = k; seg.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.k === kind)));
    webBox.hidden = kind !== "web"; pageBox.hidden = kind !== "hoja"; (kind === "web" ? url : pg).focus(); } })));
  openSheet("Link", [
    el("p", { class: "muted small-hint", text: "Al tocarlo se abre. Si después lo mueves, vuelve a ponerle el link." }),
    seg, webBox, pageBox,
    el("div", { class: "row end", style: "flex-wrap:wrap" },
      el("button", { class: "btn ghost small danger", onclick: () => { closeSheet(); runPageOp("removeLinks", [rect], pageIndex + 1, res => res.count ? "Link quitado" : "No tenía link", pageIndex); } }, "Quitar link"),
      el("button", { class: "btn small", onclick: () => {
        let target;
        if (kind === "web") {
          let u = url.value.trim(); if (!u) { toast("Escribe la página web"); return; }
          if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = "https://" + u;
          if (!/^(https?|mailto|tel):/i.test(u)) { toast("Esa dirección no se puede usar"); return; }
          target = { url: u };
        } else {
          const n = parseInt(pg.value, 10); if (!(n >= 1 && n <= N)) { toast(`Elige una hoja de 1 a ${N}`); return; }
          target = { page: n };
        }
        closeSheet();
        runPageOp("addLink", [rect, target], pageIndex + 1, target.url ? "Listo: al tocarlo se abre la página" : `Listo: al tocarlo va a la hoja ${target.page}`, pageIndex);
      } }, "Guardar")),
  ]);
  setTimeout(() => url.focus(), 200);
}
/* ---------- códigos QR ---------- */
function qrMenu() {
  openSheet("Código QR", [
    menuItem("i-qr", "Crear un QR", () => qrCreateSheet(), { sub: "De un link o un texto, para pegarlo en la hoja" }),
    menuItem("i-scan", "Leer con la cámara", () => qrRead("camara"), { keep: true }),
    menuItem("i-image", "Leer de una foto", () => qrRead("foto"), { keep: true }),
    R.viewer ? menuItem("i-file", "Leer de esta hoja", () => qrRead("hoja"), { keep: true, sub: "Si la hoja tiene un QR impreso" }) : null,
  ]);
}
function qrCreateSheet(text = "") {
  const inp = el("input", { type: "text", value: text, placeholder: "https://… o un texto", autocomplete: "off" });
  let color = "#2F2A36";
  const prev = el("div", { class: "qr-prev" });
  const show = async () => { const t = inp.value.trim(); if (!t) { prev.replaceChildren(); return; } try { const c = await qrCanvas(t, { color, px: 5 }); c.className = "qr-cv"; prev.replaceChildren(c); } catch { prev.replaceChildren(el("p", { class: "muted small-hint", text: "Es demasiado largo para un QR" })); } };
  inp.oninput = show;
  const colors = el("div", { class: "swatches" }, ...["#2F2A36", "#6B4D84", "#9A72B5", "#E06C5A", "#4F8DBF", "#6E9E6A"].map(c => el("button", { class: "sw", "data-c": c, style: `background:${c}`, "aria-label": "Color " + c, "aria-pressed": String(c === color),
    onclick: () => { color = c; colors.querySelectorAll(".sw").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.c === c))); show(); } })));
  openSheet("Crear un QR", [
    el("label", { class: "field" }, "Link o texto", inp), colors, prev,
    el("div", { class: "row end" }, el("button", { class: "btn small", onclick: async () => {
      const t = inp.value.trim(); if (!t) { toast("Escribe el link o el texto"); return; }
      let c; try { c = await qrCanvas(t, { color, px: 12 }); } catch { toast("Es demasiado largo para un QR"); return; }
      const file = new File([await new Promise(r => c.toBlob(r, "image/png"))], "qr.png", { type: "image/png" });
      closeSheet();
      if (!R.viewer) { downloadBlob(file, "codigo-qr.png"); return; }
      await addStamp(file, "Muévelo o agrándalo. Para que también se pueda tocar, mantenlo apretado y elige Link.", 0.25);
    } }, R.viewer ? "Ponerlo en la hoja" : "Descargar")),
  ]);
  show(); setTimeout(() => inp.focus(), 200);
}
async function qrRead(from) {
  let text = null;
  if (from === "camara") {
    const r = await scanQrCamera({ el, icon });
    if (!r) return;
    if (r.err) { toast(r.err === "denied" ? "La app no tiene permiso para usar la cámara" : "No encontré una cámara. Prueba con una foto", 4000); return; }
    text = r.text;
  } else if (from === "foto") {
    const f = await pickImageFile(); if (!f) return;
    busy(true, "Buscando el QR…");
    try { const bmp = await createImageBitmap(f); text = await readQr(bmp); } catch (e) { console.warn(e); } finally { busy(false); }
  } else {
    const n = R.viewer.currentPageNumber, cv = pageEl(n)?.querySelector(".canvasWrapper canvas");
    busy(true, "Buscando el QR…");
    try {
      const pd = await R.pdf.getPage(n), vp = pd.getViewport({ scale: 2.5 });
      const c = document.createElement("canvas"); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
      const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
      await pd.render({ canvasContext: g, canvas: c, viewport: vp }).promise;
      text = await readQr(c) || (cv ? await readQr(cv) : null);
    } catch (e) { console.warn(e); } finally { busy(false); }
  }
  if (!text) { toast("No encontré ningún código QR", 3200); return; }
  const isUrl = /^https?:\/\//i.test(text);
  openSheet("Código QR", [
    el("p", { class: "qr-text", text }),
    el("div", { class: "row end", style: "flex-wrap:wrap" },
      el("button", { class: "btn ghost small", onclick: async () => { try { await navigator.clipboard.writeText(text); toast("Copiado"); } catch { toast("No se pudo copiar"); } } }, "Copiar"),
      isUrl ? el("a", { class: "btn small", href: text, target: "_blank", rel: "noopener" }, "Abrir") : null),
  ]);
}
/* ---------- marcos para fotos ---------- */
function framesSheet() {
  const grid = el("div", { class: "frames-grid" }, ...FRAMES.map(([id, name]) => {
    const cv = frameCanvas(id, null, 160); cv.className = "frame-thumb";
    return el("button", { class: "frame-pick", "aria-label": name, onclick: async () => {
      closeSheet();
      await addStamp(await frameFile(id), "Ubícalo y agrándalo. Para poner la foto, tócalo dos veces.", 0.45);
    } }, cv, el("span", { text: name }));
  }));
  openSheet("Marcos", [el("p", { class: "muted", text: "Pon el marco donde quieras. Para poner la foto, tócalo dos veces." }), grid]);
}
async function fillFrame(mark) {
  const file = await pickImageFile(); if (!file) return null;
  const sl = frameSlot(mark.id);
  const out = await editPhoto(file, PHOTO_UI, { aspect: sl.aspect, shape: sl.shape, outW: sl.outW, title: "Foto para el marco", zoomOut: true });
  if (!out) return null;
  const bmp = await createImageBitmap(out);
  return frameFile(mark.id, bmp);
}
/* ---------- mis plantillas: una hoja tuya guardada para volver a agregarla ----------
   Se guarda tal cual (con lo dibujado y escrito) y aparece en Agregar hojas. */
let MY_TPL = []; store.getPref("myTemplates", []).then(v => { MY_TPL = Array.isArray(v) ? v : []; });
// los PDF que insertas pueden quedar también como plantillas (se recuerda la elección)
let KEEP_TPL = false; store.getPref("keepPdfTpl", false).then(v => { KEEP_TPL = !!v; });
function keepTplRow() {
  const i = el("input", { type: "checkbox" }); i.checked = KEEP_TPL;
  i.onchange = () => { KEEP_TPL = i.checked; store.setPref("keepPdfTpl", KEEP_TPL); };
  return el("label", { class: "check-row" }, i, el("span", { text: "Guardar los PDF que inserte en Mis plantillas" }));
}
/** Guarda un PDF entero como plantilla (todas sus hojas se agregan juntas). */
async function addTemplateFromPdf(bytes, name) {
  if (MY_TPL.some(t => t.src === name && t.size === bytes.length)) return; // ya estaba
  const id = store.newId();
  await store.putFile("tpl:" + id, bytes.slice());
  const t = pdfjsLib.getDocument({ ...DOC_OPTS, data: bytes.slice() });
  let thumb = "", pages = 1;
  try { const doc = await t.promise; pages = doc.numPages; thumb = await renderThumb(await doc.getPage(1), 220); } finally { t.destroy(); }
  MY_TPL = [...MY_TPL, { id, name: (name || "Mi plantilla").replace(/\.pdf$/i, "").slice(0, 40), thumb, src: name, size: bytes.length, ...(pages > 1 ? { pages } : {}) }];
  await store.setPref("myTemplates", MY_TPL);
}
async function keepPdfsAsTemplates(files) {
  if (!KEEP_TPL || !files?.length) return;
  for (const f of files) { try { await addTemplateFromPdf(new Uint8Array(await f.arrayBuffer()), f.name); } catch (e) { console.warn(e); } }
}
async function saveAsTemplate(n) {
  const name = await ask("Guardar como plantilla", { label: "Nombre de la plantilla", value: "Mi plantilla " + (MY_TPL.length + 1), ok: "Guardar" });
  if (!name) return;
  busy(true, "Guardando la plantilla…");
  try {
    const { bytes } = await pageOp("extractPages", await currentBytes(), n - 1, n - 1);
    const id = store.newId();
    await store.putFile("tpl:" + id, bytes);
    const t = pdfjsLib.getDocument({ ...DOC_OPTS, data: bytes.slice() });
    const thumb = await renderThumb(await (await t.promise).getPage(1), 220); t.destroy();
    MY_TPL = [...MY_TPL, { id, name: name.trim().slice(0, 40) || "Mi plantilla", thumb }];
    await store.setPref("myTemplates", MY_TPL);
    toast("Guardada. La encuentras en Agregar hojas.");
  } catch (e) { console.error(e); toast("No se pudo: " + e.message, 4000); }
  finally { busy(false); }
}
function myTemplatesSheet(back) {
  const body = () => MY_TPL.length ? MY_TPL.map(t => el("div", { class: "tpl-row" },
    el("img", { src: t.thumb, alt: "" }), el("span", { text: t.name }),
    el("button", { class: "icon-btn", "aria-label": "Cambiar nombre", onclick: async () => {
      const v = await ask("Cambiar nombre", { label: "Nombre de la plantilla", value: t.name }); if (!v) { myTemplatesSheet(back); return; }
      t.name = v.trim().slice(0, 40) || t.name; await store.setPref("myTemplates", MY_TPL); myTemplatesSheet(back); } }, icon("i-note")),
    el("button", { class: "icon-btn", "aria-label": "Borrar", onclick: async () => {
      if (!await confirmBox(`¿Borrar "${t.name}"?`, "Las hojas que ya agregaste con ella quedan.", "Borrar", true)) { myTemplatesSheet(back); return; }
      MY_TPL = MY_TPL.filter(x => x.id !== t.id); await store.setPref("myTemplates", MY_TPL); await store.deleteFile("tpl:" + t.id).catch(() => {});
      myTemplatesSheet(back); } }, icon("i-trash"))))
    : [el("p", { class: "muted", text: "Todavía no guardaste plantillas. En una hoja, toca ⋯ y Guardar como plantilla, o sube un PDF." })];
  const up = el("input", { type: "file", accept: "application/pdf,.pdf", multiple: true, hidden: true });
  up.onchange = async () => {
    const files = [...up.files]; if (!files.length) return;
    busy(true, "Guardando la plantilla…");
    try { for (const f of files) await addTemplateFromPdf(new Uint8Array(await f.arrayBuffer()), f.name); toast(files.length === 1 ? "Plantilla guardada" : files.length + " plantillas guardadas"); }
    catch (e) { console.error(e); toast("No se pudo: " + e.message, 4000); }
    finally { busy(false); myTemplatesSheet(back); }
  };
  openSheet("Mis plantillas", [...body(), el("button", { class: "btn ghost small", onclick: () => up.click() }, icon("i-file"), "Subir un PDF como plantilla"), up,
    back ? el("div", { class: "row end" }, el("button", { class: "btn ghost small", text: "Volver", onclick: back })) : null]);
}

/* ---------- bloques: el dibujo de una plantilla para sumar a cualquier hoja ----------
   Va como imagen: se mueve, se agranda y se elige el color. */
async function blockImage(style, color) {
  const { bytes } = await pageOp("blockPdf", style);
  const task = pdfjsLib.getDocument({ ...DOC_OPTS, data: bytes });
  try {
    const page = await (await task.promise).getPage(1), vp = page.getViewport({ scale: 2.4 });
    const cv = document.createElement("canvas"); cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
    const g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height);
    await page.render({ canvasContext: g, viewport: vp }).promise;
    // sin el encabezado de la plantilla (título y fecha): queda solo el dibujo
    g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, Math.round(86 * vp.scale));
    const img = g.getImageData(0, 0, cv.width, cv.height), d = img.data;
    const tint = color && /^#[0-9a-f]{6}$/i.test(color) ? [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16)) : null;
    let x0 = cv.width, y0 = cv.height, x1 = 0, y1 = 0;
    for (let i = 0; i < d.length; i += 4) {
      // el blanco se vuelve transparente; el resto conserva su color (o toma el elegido)
      const r = d[i], gg = d[i + 1], b = d[i + 2], a = 1 - Math.min(r, gg, b) / 255;
      if (a < 0.03) { d[i + 3] = 0; continue; }
      if (tint) { d[i] = tint[0]; d[i + 1] = tint[1]; d[i + 2] = tint[2]; d[i + 3] = Math.min(255, Math.round(a * 255 * 2.2)); }
      else { d[i] = Math.round((r - 255 * (1 - a)) / a); d[i + 1] = Math.round((gg - 255 * (1 - a)) / a); d[i + 2] = Math.round((b - 255 * (1 - a)) / a); d[i + 3] = Math.round(a * 255); }
      const p = i / 4, x = p % cv.width, y = (p / cv.width) | 0;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    if (x1 <= x0) return null;
    g.putImageData(img, 0, 0);
    const pad = 8; x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(cv.width - 1, x1 + pad); y1 = Math.min(cv.height - 1, y1 + pad);
    const out = document.createElement("canvas"); out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
    out.getContext("2d").drawImage(cv, -x0, -y0);
    return new File([await new Promise(r => out.toBlob(r, "image/png"))], "bloque.png", { type: "image/png" });
  } finally { task.destroy(); }
}
function blocksSheet() {
  let pick = null, color = "";
  const grid = el("div", { class: "papers" }, ...TEMPLATE_KEYS.map(k => {
    const b = el("button", { class: paperClass(k + "-lapiz"), "data-k": k, "aria-pressed": "false", onclick: () => { pick = k; grid.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", String(x.dataset.k === k))); } },
      el("span", { text: PAPER_LABEL[k] }));
    if (TPL_THUMBS[k]) b.style.backgroundImage = svgThumb(TPL_THUMBS[k]);
    return b;
  }));
  const cols = el("div", { class: "tag-colors" }, ...[["", "Sus colores"], ...PEN_COLORS.map(c => [c, c])].map(([c, name]) => el("button", {
    class: "tag-color" + (c === color ? " on" : ""), "aria-label": name, title: name, style: c ? `background:${c}` : "background:conic-gradient(#F3D9DF,#DCE8DA,#D8E7F0,#F7E2CC,#F3D9DF)",
    onclick: e => { color = c; cols.querySelectorAll(".tag-color").forEach(x => x.classList.toggle("on", x === e.currentTarget)); } })));
  openSheet("Bloques", [
    el("p", { class: "muted", text: "El dibujo de una plantilla, para sumarlo a esta hoja. Después lo mueves y lo agrandas como una imagen." }),
    el("div", { class: "field" }, "Elige uno", grid),
    el("div", { class: "field" }, "Color", cols),
    el("div", { class: "row end" }, el("button", { class: "btn small", text: "Agregar", onclick: async () => {
      if (!pick) { toast("Elige un bloque"); return; }
      closeSheet(); busy(true, "Preparando el bloque…");
      try { const f = await blockImage(pick, color); busy(false); if (f) await addStamp(f, `Muévelo o agrándalo. ${DONE_HINT}.`, 0.6); }
      catch (e) { busy(false); console.error(e); toast("No se pudo: " + e.message, 4000); }
    } })),
  ]);
}
const DONE_HINT = "Para terminar, toca Imagen otra vez";
async function addStamp(file, msg, width = 0.5) {
  if (!R.viewer) return;
  await setTool("image");
  const layer = R.ui?.currentLayer || R.ui?.getLayer?.(R.viewer.currentPageNumber - 1);
  if (!layer) { toast("Toca la página y vuelve a intentar"); return; }
  const before = new Set([...R.ui.getEditors(layer.pageIndex)].map(e => e.id));
  layer.addNewEditor({ bitmapFile: file });
  const ed = await waitNewEditor(layer.pageIndex, before);
  if (ed && !ed.parentRotation && (ed.width > width || width !== 0.5)) { // que entre a la mitad del ancho (o el ancho pedido), centrada
    const k = width / ed.width, w = ed.width * k, h = ed.height * k;
    placeEditor(ed, ed.x + (ed.width - w) / 2, ed.y + (ed.height - h) / 2, w, h);
  }
  markDirty();
  toast(msg || `Mueve o agranda la imagen. ${DONE_HINT}. Después: tócala para girarla, cambiarle el tamaño o borrarla, y mantenla apretada para moverla.`, 5000);
}
/* pone una imagen en un lugar exacto de la hoja (x, y, ancho y alto, de 0 a 1) */
async function addStampAt(file, pageIndex, x, y, w, h) {
  await setMode(ED.STAMP);
  const layer = R.ui?.getLayer?.(pageIndex);
  if (!layer) return null;
  const before = new Set([...R.ui.getEditors(pageIndex)].map(e => e.id));
  layer.addNewEditor({ bitmapFile: file });
  const ed = await waitNewEditor(pageIndex, before);
  if (ed) placeEditor(ed, x, y, w, h);
  return ed;
}

/* ---------- subrayar y tachar texto del PDF ----------
   En Tipear, al seleccionar texto aparece una barrita: la línea se agrega como una imagen fina
   del color del lápiz, una por renglón. */
let selPill = null;
function textSelectionRects() {
  const sel = getSelection();
  if (!sel || sel.isCollapsed || !sel.rangeCount) return [];
  const lines = new Map();
  for (const r of sel.getRangeAt(0).getClientRects()) {
    if (r.width < 2 || r.height < 2) continue;
    const pg = [...document.querySelectorAll("#viewer .page")].find(p => { const b = p.getBoundingClientRect(); return r.top + r.height / 2 >= b.top && r.top + r.height / 2 <= b.bottom && r.left + 1 >= b.left && r.left <= b.right; });
    if (!pg) continue;
    const key = pg.dataset.pageNumber + ":" + Math.round((r.top + r.bottom) / 2 / 4);
    const L = lines.get(key);
    if (L) { L.left = Math.min(L.left, r.left); L.right = Math.max(L.right, r.right); L.top = Math.min(L.top, r.top); L.bottom = Math.max(L.bottom, r.bottom); }
    else lines.set(key, { pg, left: r.left, right: r.right, top: r.top, bottom: r.bottom });
  }
  return [...lines.values()];
}
async function markSelection(kind) {
  const rects = textSelectionRects();
  hideSelPill();
  if (!rects.length) return;
  getSelection()?.removeAllRanges();
  const color = R.toolPrefs?.pen?.color || "#2F2A36";
  busy(true, kind === "under" ? "Subrayando…" : "Tachando…");
  try {
    for (const r of rects) {
      const b = r.pg.getBoundingClientRect(), hgt = r.bottom - r.top;
      const th = Math.max(1.2, hgt * 0.08);
      // la imagen tiene la línea en el cuarto del medio y el recuadro del editor come 2px por lado
      const mid = kind === "under" ? r.bottom + th * 1.2 : r.top + hgt * 0.53, boxH = th * 4 + 4;
      await addStampAt(await lineFile(color), +r.pg.dataset.pageNumber - 1,
        (r.left - 2 - b.left) / b.width, (mid - boxH / 2 - b.top) / b.height, (r.right - r.left + 4) / b.width, boxH / b.height);
    }
    markDirty();
  } finally { busy(false); await setTool("type"); }
}
function hideSelPill() { if (selPill) selPill.hidden = true; }
document.addEventListener("selectionchange", () => {
  if (!R.viewer || R.tool !== "type" || $("#reader").hidden || R.lectura) return hideSelPill();
  const sel = getSelection();
  const node = sel?.anchorNode?.nodeType === 3 ? sel.anchorNode.parentElement : sel?.anchorNode;
  if (!sel || sel.isCollapsed || !node?.closest?.("#viewer .textLayer")) return hideSelPill();
  if (!selPill) {
    selPill = el("div", { class: "zoom-pill sel-pill", role: "group", "aria-label": "Texto seleccionado" },
      el("button", { class: "zp-fit", onmousedown: e => e.preventDefault(), onclick: () => markSelection("under"), text: "Subrayar" }),
      el("button", { class: "zp-fit", onmousedown: e => e.preventDefault(), onclick: () => markSelection("strike"), text: "Tachar" }));
    $("#reader").append(selPill);
  }
  selPill.hidden = false;
});

/* ---------- seleccionar varias cosas: mover juntas, copiar, pegar, borrar ---------- */
const MS = { on: false, overlay: null, pill: null, items: [], clip: null, band: null, drag: null };
async function startMultiSelect() {
  if (!R.viewer || MS.on) return;
  await setTool("type");
  await setMode(ED.STAMP); // en modo edición PDF.js trae como editables todos los agregados de la hoja
  MS.on = true; MS.items = [];
  document.querySelectorAll(".tool[data-tool]").forEach(b => b.setAttribute("aria-pressed", "false"));
  $("#selectBtn").setAttribute("aria-pressed", "true");
  document.body.classList.add("msel-on");
  const cr = container.getBoundingClientRect();
  MS.overlay = el("div", { class: "msel-overlay", style: `left:${cr.left}px;top:${cr.top}px;width:${cr.width}px;height:${cr.height}px` });
  MS.pill = el("div", { class: "zoom-pill msel-pill", role: "group", "aria-label": "Selección" },
    el("button", { class: "zp-fit", onclick: msCopy, text: "Copiar" }),
    el("button", { class: "zp-fit", onclick: msPaste, text: "Pegar" }),
    el("button", { class: "zp-fit", onclick: msDelete, text: "Borrar" }),
    el("button", { class: "zp-fit", onclick: msSticker, text: "Sticker" }),
    el("button", { class: "zp-fit msel-done", onclick: stopMultiSelect, text: "Listo" }));
  $("#reader").append(MS.overlay, MS.pill);
  MS.overlay.addEventListener("pointerdown", msDown);
  MS.overlay.addEventListener("pointermove", msMove);
  MS.overlay.addEventListener("pointerup", msUp);
  MS.overlay.addEventListener("pointercancel", msUp);
  MS.overlay.addEventListener("wheel", e => { container.scrollTop += e.deltaY; }, { passive: true });
  toast("Arrastra el dedo para rodear lo que quieras. Después arrástralo para moverlo todo junto.", 4200);
}
function msEditors() {
  const out = [];
  for (const pg of document.querySelectorAll("#viewer .page")) {
    const i = +pg.dataset.pageNumber - 1;
    for (const ed of R.ui?.getEditors?.(i) || []) if (ed.div?.isConnected) out.push(ed);
  }
  return out;
}
const msBox = () => {
  let b = null;
  for (const ed of MS.items) { const r = ed.div.getBoundingClientRect(); b = b ? { l: Math.min(b.l, r.left), t: Math.min(b.t, r.top), r: Math.max(b.r, r.right), b: Math.max(b.b, r.bottom) } : { l: r.left, t: r.top, r: r.right, b: r.bottom }; }
  return b;
};
function msMark() { for (const ed of msEditors()) ed.div.classList.toggle("msel-on", MS.items.includes(ed)); }
function msDown(e) {
  MS.overlay.setPointerCapture(e.pointerId);
  const b = msBox();
  if (b && e.clientX >= b.l - 10 && e.clientX <= b.r + 10 && e.clientY >= b.t - 10 && e.clientY <= b.b + 10) {
    MS.drag = { x: e.clientX, y: e.clientY, list: MS.items.map(ed => { const pr = ed.parent?.div?.getBoundingClientRect(); return { ed, x0: ed.x, y0: ed.y, pw: pr?.width || 1, ph: pr?.height || 1 }; }) };
    for (const d of MS.drag.list) try { d.ed.drag(0, 0); } catch {}
    return;
  }
  MS.band = { x: e.clientX, y: e.clientY, node: el("div", { class: "msel-band" }) };
  MS.overlay.append(MS.band.node);
  msMove(e);
}
function msMove(e) {
  if (MS.drag) {
    for (const d of MS.drag.list) {
      const nx = Math.min(1 - d.ed.width, Math.max(0, d.x0 + (e.clientX - MS.drag.x) / d.pw));
      const ny = Math.min(1 - d.ed.height, Math.max(0, d.y0 + (e.clientY - MS.drag.y) / d.ph));
      moveEditor(d.ed, nx, ny);
    }
    return;
  }
  if (!MS.band) return;
  const o = MS.overlay.getBoundingClientRect(), x = Math.min(MS.band.x, e.clientX), y = Math.min(MS.band.y, e.clientY);
  Object.assign(MS.band.node.style, { left: x - o.left + "px", top: y - o.top + "px", width: Math.abs(e.clientX - MS.band.x) + "px", height: Math.abs(e.clientY - MS.band.y) + "px" });
}
function msUp(e) {
  if (MS.drag) {
    const list = MS.drag.list; MS.drag = null;
    const moved = list.filter(d => Math.abs(d.ed.x - d.x0) + Math.abs(d.ed.y - d.y0) > 0.001).map(d => ({ ...d, x1: d.ed.x, y1: d.ed.y }));
    for (const d of moved) d.ed.translationDone?.();
    if (moved.length) {
      R.ui.addCommands({ cmd: () => moved.forEach(d => moveEditor(d.ed, d.x1, d.y1, true)), undo: () => moved.forEach(d => moveEditor(d.ed, d.x0, d.y0, true)), mustExec: false });
      markDirty();
    }
    return;
  }
  if (!MS.band) return;
  const r = MS.band.node.getBoundingClientRect(); MS.band.node.remove(); MS.band = null;
  const tap = r.width < 6 && r.height < 6;
  MS.items = msEditors().filter(ed => {
    const b = ed.div.getBoundingClientRect();
    return tap ? (e.clientX >= b.left && e.clientX <= b.right && e.clientY >= b.top && e.clientY <= b.bottom)
      : b.right > r.left && b.left < r.right && b.bottom > r.top && b.top < r.bottom;
  });
  msMark();
  if (!MS.items.length && !tap) toast("No quedó nada adentro. Prueba rodeando un poco más grande.");
}
/* lo rodeado se guarda como sticker; los trazos de lápiz y resaltador quedan como trazado (SVG) */
const blobToDataUrl = b => new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(b); });
async function msToSvg() {
  const items = MS.items.filter(ed => ed.div?.isConnected);
  if (!items.length) return null;
  const pageEl = items[0].div.closest(".page");
  const draws = [...(pageEl?.querySelectorAll("svg.draw") || [])];
  const parts = []; let L = Infinity, T = Infinity, Rr = -Infinity, B = -Infinity, skipped = 0, vector = 0, k = 0;
  for (const ed of items) {
    if (ed.div.closest(".page") !== pageEl) { skipped++; continue; }
    const r = ed.div.getBoundingClientRect();
    if (ed.constructor?._type === "stamp") {
      const url = await blobToDataUrl(await (await fetch(ed.serialize(true)?.bitmapUrl)).blob());
      parts.push({ r, svg: (x, y) => `<image href="${url}" x="${x}" y="${y}" width="${r.width}" height="${r.height}" preserveAspectRatio="none"/>` });
    } else {
      // el trazo vive en la capa de dibujo de PDF.js: se busca el que coincide con el recuadro del editor
      const ov = d => { const q = d.getBoundingClientRect(); const ix = Math.max(0, Math.min(q.right, r.right) - Math.max(q.left, r.left)), iy = Math.max(0, Math.min(q.bottom, r.bottom) - Math.max(q.top, r.top)); return ix * iy / Math.max(1, Math.max(q.width * q.height, r.width * r.height)); };
      const d = draws.filter(x => !x.classList.contains("highlightOutline") && !x.dataset.used).sort((a, b) => ov(b) - ov(a))[0];
      if (!d || ov(d) < 0.5) { skipped++; continue; }
      d.dataset.used = "1"; const q = d.getBoundingClientRect(); const n = ++k;
      const attrs = [...d.attributes].filter(a => !/^(class|style|aria-hidden|x|y|width|height)$/.test(a.name)).map(a => `${a.name}="${a.value}"`).join(" ");
      const inner = d.innerHTML.replace(/\bid="([^"]+)"/g, `id="$1_${n}"`).replace(/href="#([^"]+)"/g, `href="#$1_${n}"`).replace(/<(\/?)svg:/g, "<$1");
      parts.push({ r: q, svg: (x, y) => `<svg x="${x}" y="${y}" width="${q.width}" height="${q.height}" ${attrs}>${inner}</svg>` });
      vector++;
    }
    const pr = parts[parts.length - 1].r;
    L = Math.min(L, pr.left); T = Math.min(T, pr.top); Rr = Math.max(Rr, pr.right); B = Math.max(B, pr.bottom);
  }
  draws.forEach(d => delete d.dataset.used);
  if (!parts.length) return null;
  const pad = 6, W = Rr - L + 2 * pad, H = B - T + 2 * pad;
  const body = parts.map(p => p.svg((p.r.left - L + pad).toFixed(2), (p.r.top - T + pad).toFixed(2))).join("");
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W.toFixed(1)} ${H.toFixed(1)}" width="${Math.round(W)}" height="${Math.round(H)}">${body}</svg>`, skipped, vector };
}
async function msSticker() {
  if (!MS.items.length) { toast("Primero rodea lo que quieras guardar"); return; }
  busy(true, "Guardando el sticker…");
  let res = null, png = null;
  try {
    res = await msToSvg();
    if (res) png = await rasterIfSvg(new File([res.svg], "sticker.svg", { type: "image/svg+xml" }), 1024);
  } catch (e) { console.warn(e); } finally { busy(false); }
  if (!res || !png) { toast("No pude guardar eso como sticker"); return; }
  const url = await shrinkToDataUrl(png, 512);
  let mine = await store.getPref("stickers", []), names = await store.getPref("stickerNames", []);
  while (names.length < mine.length) names.push("");
  mine.unshift(url); names.unshift("mi dibujo");
  await store.setPref("stickers", mine.slice(0, 60)); await store.setPref("stickerNames", names.slice(0, 60));
  const name = "mi-dibujo-" + new Date().toISOString().slice(0, 10);
  openSheet("Guardado como sticker", [
    el("div", { class: "deco-stage" }, el("img", { class: "deco-preview", src: "data:image/svg+xml;charset=utf-8," + encodeURIComponent(res.svg), alt: "" })),
    el("p", { class: "muted", text: (res.skipped ? "Las notas de texto no entran en el sticker. " : "") + (res.vector ? "Los trazos quedan como trazado: puedes bajarlo en SVG." : "Está en Stickers, con los tuyos.") }),
    el("div", { class: "row" },
      el("button", { class: "btn ghost small", onclick: () => downloadBlob(new Blob([res.svg], { type: "image/svg+xml" }), name + ".svg") }, "Bajar SVG"),
      el("button", { class: "btn ghost small", onclick: () => downloadBlob(png, name + ".png") }, "Bajar PNG"),
      el("button", { class: "btn small", onclick: () => closeSheet() }, "Listo")),
  ]);
}
function msSelectInUi() {
  R.ui.unselectAll?.();
  for (const ed of MS.items) R.ui.toggleSelected?.(ed);
}
function msCopy() {
  if (!MS.items.length) { toast("Primero rodea lo que quieras copiar"); return; }
  msSelectInUi();
  const dt = new DataTransfer();
  R.ui.copy(new ClipboardEvent("copy", { clipboardData: dt }));
  MS.clip = dt.getData("application/pdfjs") || null;
  R.ui.unselectAll?.();
  toast(MS.clip ? `Copiado (${MS.items.length}). Ve a otra hoja y toca Pegar.` : "No pude copiar esto");
}
async function msPaste() {
  if (!MS.clip) { toast("Primero copia algo"); return; }
  const page = R.viewer.currentPageNumber - 1, before = new Set([...R.ui.getEditors(page)].map(e => e.id));
  const dt = new DataTransfer(); dt.setData("application/pdfjs", MS.clip);
  await R.ui.paste(new ClipboardEvent("paste", { clipboardData: dt }));
  await sleep(120);
  const added = [...R.ui.getEditors(page)].filter(e => !before.has(e.id));
  // si cae justo encima de lo copiado, se corre un poquito para que se vea
  for (const ed of added) try { moveEditor(ed, Math.min(1 - ed.width, ed.x + 0.03), Math.min(1 - ed.height, ed.y + 0.03), true); } catch {}
  R.ui.unselectAll?.();
  MS.items = added; msMark(); markDirty();
  toast(added.length ? "Pegado. Arrástralo para acomodarlo." : "No pude pegar acá");
}
function msDelete() {
  if (!MS.items.length) { toast("Primero rodea lo que quieras borrar"); return; }
  msSelectInUi();
  R.ui.delete();
  MS.items = []; msMark(); markDirty();
}
async function stopMultiSelect() {
  if (!MS.on) return;
  $("#selectBtn").setAttribute("aria-pressed", "false");
  document.body.classList.remove("msel-on");
  MS.on = false; MS.items = []; msMark();
  MS.overlay?.remove(); MS.pill?.remove(); MS.overlay = MS.pill = null;
  R.ui?.unselectAll?.();
  await setTool("type");
}

/* ---------- mover lo agregado y editar imágenes ----------
   Mantener apretado (dedo o clic) sobre una imagen, firma, nota, trazo o resaltado libre y
   arrastrar: se mueve. Dos toques (o doble clic) sobre una imagen: se abre el editor de fotos. */
const IMG = { press: null, drag: null, lastTap: null };
// qué se puede mover: clase en la capa de anotaciones / del editor → tipo y modo de PDF.js
const MOVABLE = [
  { ann: "stampAnnotation", ed: "stampEditor", type: "stamp", mode: ED.STAMP },
  { ann: "inkAnnotation", ed: "inkEditor", type: "ink", mode: ED.INK },
  { ann: "freeTextAnnotation", ed: "freeTextEditor", type: "freetext", mode: ED.FREETEXT },
  { ann: "highlightAnnotation", ed: "highlightEditor", type: "highlight", mode: ED.HIGHLIGHT },
];
const MOVABLE_SEL = MOVABLE.map(m => `.annotationLayer section.${m.ann}, .annotationEditorLayer .${m.ed}`).join(", ");
function imageHit(x, y) {
  if (R.tool !== "type" || !R.viewer) return null;
  const pages = document.querySelectorAll("#viewer .page");
  for (const pg of pages) {
    const pr = pg.getBoundingClientRect();
    if (y < pr.top || y > pr.bottom || x < pr.left || x > pr.right) continue;
    const els = pg.querySelectorAll(MOVABLE_SEL);
    for (const n of [...els].reverse()) {
      if (n.hidden || n.closest("[hidden]")) continue;
      const r = n.getBoundingClientRect();
      if (r.width && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) {
        const kind = MOVABLE.find(m => n.classList.contains(m.ann) || n.classList.contains(m.ed));
        return { page: +pg.dataset.pageNumber - 1, pageEl: pg, kind, annotId: n.dataset.annotationId || null, edId: n.id?.startsWith("pdfjs_internal_editor_") ? n.id : null };
      }
    }
  }
  return null;
}
async function editorForHit(hit) {
  const kind = hit.kind || MOVABLE[0];
  await setMode(kind.mode);
  for (let i = 0; i < 40; i++) {
    const eds = [...(R.ui?.getEditors(hit.page) || [])].filter(e => e.constructor?._type === kind.type);
    const ed = eds.find(e => (hit.edId && e.id === hit.edId) || (hit.annotId && e.annotationElementId === hit.annotId));
    if (ed?.div) { if (hit.annotId && kind.type === "stamp") adoptCanvasFront(ed, hit.page + 1); return ed; }
    await sleep(25);
  }
  return null;
}
async function backToType() { await setTool("type"); }
container.addEventListener("pointerdown", e => {
  if (e.button > 0 || IMG.drag) return;
  if (e.target.closest?.(".photo-slot, select, a")) return;
  const hit = imageHit(e.clientX, e.clientY);
  if (!hit) return;
  const now = Date.now(), lt = IMG.lastTap;
  if (hit.kind?.type === "stamp" && lt && now - lt.t < 350 && Math.hypot(e.clientX - lt.x, e.clientY - lt.y) < 30) {
    IMG.lastTap = null; clearTimeout(IMG.press?.timer); IMG.press = null; clearTimeout(IMG.single);
    e.preventDefault(); editImage(hit);
    return;
  }
  IMG.lastTap = { t: now, x: e.clientX, y: e.clientY };
  clearTimeout(IMG.single);
  if (hit.kind?.type === "stamp" || !e.target.closest?.("input, textarea, [contenteditable]")) IMG.tap = { hit, t: now, x: e.clientX, y: e.clientY, id: e.pointerId };
  const press = { hit, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, id: e.pointerId };
  press.timer = setTimeout(() => startImageDrag(press), 450);
  IMG.press = press;
}, true);
container.addEventListener("pointermove", e => {
  const pr = IMG.press;
  if (pr && pr.id === e.pointerId) {
    pr.lx = e.clientX; pr.ly = e.clientY;
    if (!IMG.drag && Math.hypot(e.clientX - pr.x, e.clientY - pr.y) > 8) { clearTimeout(pr.timer); IMG.press = null; }
  }
  const d = IMG.drag;
  if (d?.ed && d.id === e.pointerId) { e.preventDefault(); moveDrag(e.clientX, e.clientY); }
}, true);
container.addEventListener("touchmove", e => { if (IMG.drag) e.preventDefault(); }, { passive: false, capture: true });
container.addEventListener("contextmenu", e => { if (IMG.drag || imageHit(e.clientX, e.clientY)) e.preventDefault(); }, true);
const endPress = e => {
  // un toque corto en una imagen (sin otro enseguida): aparece la barrita para girarla
  const tp = IMG.tap; IMG.tap = null;
  if (tp && tp.id === e.pointerId && e.type === "pointerup" && !IMG.drag && Date.now() - tp.t < 350 && Math.hypot(e.clientX - tp.x, e.clientY - tp.y) < 10)
    IMG.single = setTimeout(() => { if (IMG.lastTap?.t === tp.t) showTurnPill(tp.hit); }, 360);
  const pr = IMG.press; if (pr && pr.id === e.pointerId) { clearTimeout(pr.timer); IMG.press = null; }
  const d = IMG.drag; if (d && d.id === e.pointerId) finishDrag();
};
container.addEventListener("pointerup", endPress, true);
container.addEventListener("pointercancel", endPress, true);
async function startImageDrag(pr) {
  if (IMG.press !== pr) return;
  IMG.lastTap = null;
  const d = IMG.drag = { id: pr.id, x: pr.x, y: pr.y, ed: null, done: false };
  navigator.vibrate?.(15);
  try { container.setPointerCapture(pr.id); } catch { }
  container.classList.add("img-dragging");
  const ed = await editorForHit(pr.hit);
  // un resaltado sobre el texto no se mueve (quedaría corrido de la frase); uno dibujado libre sí
  const fixed = ed && pr.hit.kind?.type === "highlight" && !ed._isDraggable;
  if (!ed || ed.parentRotation || fixed) { IMG.drag = null; container.classList.remove("img-dragging"); await backToType(); return; }
  const r = pr.hit.pageEl.getBoundingClientRect();
  Object.assign(d, { ed, x0: ed.x, y0: ed.y, pw: r.width, ph: r.height });
  try { ed.drag(0, 0); } catch { } // PDF.js anota la posición inicial: así sabe que la imagen se movió
  ed.div.classList.add("img-moving");
  if (d.done) { moveDrag(pr.lx, pr.ly); finishDrag(); } else moveDrag(pr.lx, pr.ly);
}
// mueve con el mismo arrastre de PDF.js: en trazos y resaltados el dibujo vive en otra capa
// y solo se corre (y se guarda bien) si se avisa del movimiento
function moveEditor(ed, x, y, done = false) {
  if (ed.constructor?._type === "stamp") { placeEditor(ed, x, y, ed.width, ed.height); return; }
  const [pw, ph] = ed.parentDimensions || [0, 0];
  if (pw && ph) ed.drag((x - ed.x) * pw, (y - ed.y) * ph);
  if (done) ed.translationDone?.();
}
function moveDrag(cx, cy) {
  const d = IMG.drag; if (!d?.ed) return;
  let nx = Math.min(1 - d.ed.width, Math.max(0, d.x0 + (cx - d.x) / d.pw));
  let ny = Math.min(1 - d.ed.height, Math.max(0, d.y0 + (cy - d.y) / d.ph));
  [nx, ny] = smartSnap(d, nx, ny);
  moveEditor(d.ed, nx, ny);
}
/* guías inteligentes, como en Canva: al mover algo se alinea solo con el centro de la hoja,
   con los bordes y centros de lo demás que hay en la hoja y con las guías de la regla */
function smartSnap(d, nx, ny) {
  const ed = d.ed, w = ed.width, h = ed.height, tolX = 6 / d.pw, tolY = 6 / d.ph;
  if (R.meta?.smart === false) { drawSmartGuides(null); return [nx, ny]; }
  const cX = [0, 0.5, 1], cY = [0, 0.5, 1];
  const lay = layoutLines(ed.pageIndex); if (lay) { cX.push(...lay.xs); cY.push(...lay.ys); }
  for (const o of R.ui?.getEditors?.(ed.pageIndex) || []) {
    if (o === ed || !o.width || o.isEmpty?.()) continue;
    cX.push(o.x, o.x + o.width / 2, o.x + o.width); cY.push(o.y, o.y + o.height / 2, o.y + o.height);
  }
  if (RULER.on) for (const g of R.meta?.guides || []) (g.axis === "x" ? cX : cY).push(g.pos);
  const best = (pos, size, cands, tol) => {
    let hit = null;
    for (const [k, off] of [[0, 0], [1, size / 2], [2, size]]) for (const c of cands) {
      const dd = c - (pos + off); if (Math.abs(dd) < tol && (!hit || Math.abs(dd) < Math.abs(hit.dd))) hit = { dd, line: c };
    }
    return hit;
  };
  const hx = best(nx, w, cX, tolX), hy = best(ny, h, cY, tolY);
  if (hx) nx += hx.dd; if (hy) ny += hy.dd;
  drawSmartGuides(ed.div?.closest(".page"), hx?.line, hy?.line);
  return [nx, ny];
}
function drawSmartGuides(pageEl, x, y) {
  document.querySelectorAll(".smart-guide").forEach(n => { if (n.parentElement !== pageEl || (n.dataset.ax === "x" ? x == null : y == null)) n.remove(); });
  if (!pageEl) return;
  for (const [ax, v] of [["x", x], ["y", y]]) {
    if (v == null) continue;
    let ln = pageEl.querySelector(`:scope > .smart-guide[data-ax="${ax}"]`);
    if (!ln) { ln = el("div", { class: "smart-guide", "data-ax": ax }); pageEl.append(ln); }
    ln.style[ax === "x" ? "left" : "top"] = v * 100 + "%";
  }
}
async function finishDrag() {
  const d = IMG.drag; if (!d) return;
  if (!d.ed) { d.done = true; return; } // todavía se está preparando
  IMG.drag = null;
  container.classList.remove("img-dragging");
  drawSmartGuides(null);
  const { ed, x0, y0 } = d, x1 = ed.x, y1 = ed.y, w = ed.width, h = ed.height;
  ed.div?.classList.remove("img-moving");
  if (Math.abs(x1 - x0) + Math.abs(y1 - y0) > 0.001) {
    ed.translationDone?.();
    R.ui.addCommands({ cmd: () => moveEditor(ed, x1, y1, true), undo: () => moveEditor(ed, x0, y0, true), mustExec: false });
    markDirty();
  }
  R.ui.unselectAll?.();
  await backToType();
}
/* girar una imagen (sticker, cinta, recorte, foto) sin abrir el editor: se ve girar en vivo y al
   terminar se guarda la imagen girada, del mismo tamaño y en el mismo lugar */
let turnPill = null;
function hideTurnPill(keep = false) {
  if (!turnPill) return;
  const t = turnPill; turnPill = null;
  if (!keep && t.node) { t.node.style.transform = t.old || ""; t.node.style.opacity = ""; t.node.style.transformOrigin = ""; }
  t.pill.remove(); t.box?.remove(); removeEventListener("scroll", t.onScroll, true);
}
/* ---------- imágenes delante o detrás de lo que se tipea ----------
   Por defecto las imágenes quedan detrás de los campos para tipear (lo escrito se ve encima).
   Las que se piden delante se anotan en el cuaderno (meta.fronts) y, al exportar, quedan arriba en el PDF. */
let frontEds = new Set();
const rectNear = (a, b) => !!(a && b) && a.every((v, i) => Math.abs(v - b[i]) < 2.5);
const normRect = r => r && r.length === 4 ? [Math.min(r[0], r[2]), Math.min(r[1], r[3]), Math.max(r[0], r[2]), Math.max(r[1], r[3])] : null;
function edRect(ed) { try { return normRect(ed.serialize(true)?.rect); } catch { return null; } }
function markFront(ed, on) {
  ed.linFront = on; ed.div?.classList.toggle("lin-front", on);
  if (on) frontEds.add(ed); else frontEds.delete(ed);
}
function liveFronts() {
  return [...frontEds].filter(ed => ed.div?.isConnected).map(ed => ({ page: ed.pageIndex + 1, rect: edRect(ed) })).filter(f => f.rect);
}
const allFronts = () => [...(R.canvasFronts || []), ...liveFronts()];
function adoptCanvasFront(ed, page) {
  const r = edRect(ed), i = (R.canvasFronts || []).findIndex(f => f.page === page && rectNear(f.rect, r));
  if (i < 0) return;
  R.canvasFronts.splice(i, 1); markFront(ed, true);
  document.querySelectorAll(`.page[data-page-number="${page}"] .front-crop`).forEach(c => { if (rectNear(JSON.parse(c.dataset.rect), r)) c.remove(); });
}
async function hitIsFront(hit) {
  if (hit.edId) return !!document.getElementById(hit.edId)?.classList.contains("lin-front");
  const a = (await (await R.pdf.getPage(hit.page + 1)).getAnnotations()).find(x => x.id === hit.annotId);
  return (R.canvasFronts || []).some(f => f.page === hit.page + 1 && rectNear(f.rect, normRect(a?.rect)));
}
async function setTextLayer(hit, front) {
  const ed = await editorForHit(hit);
  if (!ed) { await backToType(); return; }
  markFront(ed, front); markDirty();
  toast(front ? "Ahora tapa lo que escribas" : "Ahora lo que escribas se ve encima");
  await backToType();
}
/* las imágenes de delante ya guardadas se dibujan en la hoja: se copia ese pedacito arriba de los campos */
async function drawFrontCrops(pv) {
  const div = pv.div; div.querySelectorAll(".front-crop").forEach(c => c.remove());
  const mine = (R.canvasFronts || []).filter(f => f.page === pv.id);
  if (!mine.length || !pv.canvas) return;
  const anns = (await pv.pdfPage.getAnnotations()).filter(a => a.subtype === "Stamp").map(a => normRect(a.rect));
  const cv = pv.canvas, cr = cv.getBoundingClientRect(), dr = div.getBoundingClientRect();
  if (!cr.width || !cr.height) return;
  const kx = cv.width / cr.width, ky = cv.height / cr.height;
  for (const f of mine) {
    if (!anns.some(r => rectNear(r, f.rect))) continue;
    const [x1, y1] = pv.viewport.convertToViewportPoint(f.rect[0], f.rect[1]), [x2, y2] = pv.viewport.convertToViewportPoint(f.rect[2], f.rect[3]);
    const L = Math.min(x1, x2), T = Math.min(y1, y2), W = Math.abs(x2 - x1), H = Math.abs(y2 - y1);
    const c = el("canvas", { class: "front-crop", "data-rect": JSON.stringify(f.rect), style: `left:${L + cr.left - dr.left}px;top:${T + cr.top - dr.top}px;width:${W}px;height:${H}px` });
    c.width = Math.max(1, Math.round(W * kx)); c.height = Math.max(1, Math.round(H * ky));
    c.getContext("2d").drawImage(cv, Math.round(L * kx), Math.round(T * ky), c.width, c.height, 0, 0, c.width, c.height);
    div.append(c);
  }
}
function showTurnPill(hit) {
  hideTurnPill();
  const node = hit.edId ? document.getElementById(hit.edId) : hit.pageEl.querySelector(`.annotationLayer [data-annotation-id="${hit.annotId}"]`);
  if (!node) return;
  if (hit.kind?.type !== "stamp") {
    // un trazo, una nota o un resaltado: solo se puede borrar (se mueve manteniéndolo apretado)
    const pill = el("div", { class: "turn-pill", role: "toolbar", "aria-label": "Lo que tocaste" },
      el("button", { class: "btn ghost small danger", onclick: async () => { hideTurnPill(); await deleteHit(hit); } }, "Borrar"),
      el("button", { class: "icon-btn", "aria-label": "Cerrar", onclick: () => hideTurnPill() }, icon("i-close")));
    const t = { pill, node, old: node.style.transform, onScroll: () => hideTurnPill() };
    turnPill = t; document.body.append(pill);
    const r = node.getBoundingClientRect(), pr = pill.getBoundingClientRect();
    Object.assign(pill.style, { top: Math.max(64, r.top - pr.height - 10) + "px", left: Math.max(8, Math.min(innerWidth - pr.width - 8, r.left + r.width / 2 - pr.width / 2)) + "px" });
    addEventListener("scroll", t.onScroll, true);
    return;
  }
  // se ve en vivo (girar, agrandar, achicar o estirar) y al tocar Listo se guarda de verdad
  const v = { a: 0, k: 1, sx: 1, sy: 1, o: 0 };
  const r0 = node.getBoundingClientRect(), cx0 = r0.left + r0.width / 2, cy0 = r0.top + r0.height / 2;
  // recuadro con manijas, como en Canva: la de arriba gira y la de la esquina agranda o achica
  const box = el("div", { class: "tp-box" }, el("div", { class: "tp-rot", "aria-label": "Girar" }, "⟳"), el("div", { class: "tp-scale", "aria-label": "Agrandar o achicar" }));
  const placeBox = () => {
    const w = r0.width * v.k * v.sx, h = r0.height * v.k * v.sy;
    Object.assign(box.style, { left: cx0 - w / 2 + "px", top: cy0 - h / 2 + "px", width: w + "px", height: h + "px", transform: `rotate(${v.a}deg)` });
  };
  const show = () => { node.style.transformOrigin = "50% 50%"; node.style.transform = (t.old ? t.old + " " : "") + `rotate(${v.a}deg) scale(${(v.k * v.sx).toFixed(3)}, ${(v.k * v.sy).toFixed(3)})`; node.style.opacity = v.o ? String(1 - v.o) : ""; val.textContent = v.a + "°"; placeBox(); };
  const range = (min, max, step, get, set, label) => { const r = el("input", { type: "range", min, max, step, value: String(get()), "aria-label": label }); r.oninput = () => { set(+r.value); show(); }; return r; };
  const slider = range(-180, 180, 1, () => v.a, x => { v.a = x; }, "Girar");
  const turn = a => { v.a = ((Math.round(a) + 540) % 360) - 180; slider.value = String(v.a); show(); };
  const val = el("span", { class: "turn-val", text: "0°" });
  const sizeR = range(0.3, 3, 0.01, () => v.k, x => { v.k = x; }, "Tamaño");
  const row = (label, ...kids) => el("label", { class: "tp-row" }, el("small", { text: label }), ...kids);
  const handle = (h, onMove) => h.addEventListener("pointerdown", e => {
    e.preventDefault(); e.stopPropagation();
    try { h.setPointerCapture(e.pointerId); } catch {}
    const st = { a: v.a, k: v.k, ang: Math.atan2(e.clientY - cy0, e.clientX - cx0), d: Math.max(8, Math.hypot(e.clientX - cx0, e.clientY - cy0)) };
    const mv = ev => { ev.preventDefault(); onMove(ev, st); };
    const up = () => { h.removeEventListener("pointermove", mv); h.removeEventListener("pointerup", up); h.removeEventListener("pointercancel", up); };
    h.addEventListener("pointermove", mv); h.addEventListener("pointerup", up); h.addEventListener("pointercancel", up);
  });
  handle(box.querySelector(".tp-rot"), (ev, st) => {
    let a = st.a + (Math.atan2(ev.clientY - cy0, ev.clientX - cx0) - st.ang) * 180 / Math.PI;
    a = ((Math.round(a) + 540) % 360) - 180;
    for (const snap of [-180, -90, 0, 90, 180]) if (Math.abs(a - snap) < 4) a = snap === 180 ? -180 : snap; // se queda derecho al pasar cerca
    turn(a);
  });
  handle(box.querySelector(".tp-scale"), (ev, st) => {
    v.k = Math.max(0.3, Math.min(3, st.k * Math.hypot(ev.clientX - cx0, ev.clientY - cy0) / st.d));
    sizeR.value = String(v.k); show();
  });
  const stretch = el("div", { class: "tp-stretch", hidden: true },
    row("Ancho", range(0.4, 2.5, 0.01, () => v.sx, x => { v.sx = x; }, "Ancho")),
    row("Alto", range(0.4, 2.5, 0.01, () => v.sy, x => { v.sy = x; }, "Alto")));
  const pill = el("div", { class: "turn-pill turn-pill-2", role: "toolbar", "aria-label": "Acomodar imagen" },
    row("Girar", el("button", { class: "icon-btn", "aria-label": "Girar a la izquierda", onclick: e => { e.preventDefault(); turn(v.a - 15); } }, "↺"), slider, val,
      el("button", { class: "icon-btn", "aria-label": "Girar a la derecha", onclick: e => { e.preventDefault(); turn(v.a + 15); } }, "↻")),
    row("Tamaño", sizeR,
      el("button", { class: "btn ghost small", onclick: e => { e.preventDefault(); stretch.hidden = !stretch.hidden; } }, "Estirar")),
    stretch,
    row("Transparencia", range(0, 0.9, 0.05, () => v.o, x => { v.o = x; }, "Transparencia")),
    hit.pageEl?.querySelector(".annotationLayer .textWidgetAnnotation") ? (() => {
      const behindB = el("button", { class: "chip", "aria-pressed": "true", onclick: async () => { hideTurnPill(); await setTextLayer(hit, false); } }, "Detrás del texto");
      const frontB = el("button", { class: "chip", "aria-pressed": "false", onclick: async () => { hideTurnPill(); await setTextLayer(hit, true); } }, "Delante del texto");
      hitIsFront(hit).then(f => { behindB.setAttribute("aria-pressed", String(!f)); frontB.setAttribute("aria-pressed", String(f)); }).catch(() => {});
      return el("div", { class: "tp-row" }, el("small", { text: "Con lo escrito" }), el("div", { class: "chips" }, behindB, frontB));
    })() : null,
    el("div", { class: "turn-layers" },
      el("button", { class: "btn ghost small", onclick: async () => { hideTurnPill(); await restack(hit, true); } }, "Al frente"),
      el("button", { class: "btn ghost small", onclick: async () => { hideTurnPill(); await restack(hit, false); } }, "Atrás"),
      el("button", { class: "btn ghost small", onclick: async () => { hideTurnPill(); await linkForHit(hit); } }, icon("i-link"), "Link"),
      el("button", { class: "btn ghost small danger", onclick: async () => { hideTurnPill(); await deleteHit(hit); } }, "Borrar")),
    el("div", { class: "row end" },
      el("button", { class: "btn ghost small", onclick: () => hideTurnPill() }, "Cancelar"),
      el("button", { class: "btn small", onclick: async () => { const o = { ...v }; hideTurnPill(true); await commitEdit(hit, o, node); } }, "Listo")));
  const t = { pill, box, node, old: node.style.transform, onScroll: () => hideTurnPill() };
  turnPill = t;
  document.body.append(box, pill); placeBox();
  const r = node.getBoundingClientRect(), pr = pill.getBoundingClientRect();
  const top = r.top - pr.height - 12 > 64 ? r.top - pr.height - 12 : Math.min(innerHeight - pr.height - 90, r.bottom + 12);
  Object.assign(pill.style, { top: Math.max(64, top) + "px", left: Math.max(8, Math.min(innerWidth - pr.width - 8, r.left + r.width / 2 - pr.width / 2)) + "px" });
  addEventListener("scroll", t.onScroll, true);
}
async function deleteHit(hit) {
  const ed = await editorForHit(hit);
  if (!ed) { await backToType(); return; }
  try { R.ui.setSelected(ed); R.ui.delete(); markDirty(); } catch (e) { console.warn(e); toast("No pude borrarlo"); }
  R.ui.unselectAll?.();
  await backToType();
}
// guarda lo que se hizo en la barrita: tamaño y estirado en el mismo recuadro; si gira, la imagen se rehace girada
async function commitEdit(hit, v, node) {
  const sx = v.k * v.sx, sy = v.k * v.sy;
  const sizeChanged = Math.abs(sx - 1) > 0.005 || Math.abs(sy - 1) > 0.005, stretched = Math.abs(v.sx - v.sy) > 0.005;
  if (node) node.style.opacity = "";
  if (!v.a && !sizeChanged && !v.o) { if (node) { node.style.transform = ""; node.style.transformOrigin = ""; } return; }
  if (!v.a && !stretched && !v.o) {
    const ed = await editorForHit(hit);
    if (node) { node.style.transform = ""; node.style.transformOrigin = ""; }
    if (!ed) { await backToType(); return; }
    const { x, y, width: w, height: h } = ed, nw = Math.min(1, w * sx), nh = Math.min(1, h * sy);
    const nx = Math.max(0, Math.min(1 - nw, x + (w - nw) / 2)), ny = Math.max(0, Math.min(1 - nh, y + (h - nh) / 2));
    placeEditor(ed, nx, ny, nw, nh);
    R.ui.addCommands({ cmd: () => placeEditor(ed, nx, ny, nw, nh), undo: () => placeEditor(ed, x, y, w, h), mustExec: false });
    R.ui.unselectAll?.(); markDirty(); await backToType(); return;
  }
  const ed = await editorForHit(hit);
  if (node) { node.style.transform = ""; node.style.transformOrigin = ""; }
  if (!ed) { await backToType(); return; }
  try {
    const bmp = await createImageBitmap(await (await fetch(ed.serialize(true)?.bitmapUrl)).blob());
    const { x, y, width: w, height: h } = ed, page = hit.page;
    // primero se estira la imagen como se pidió, después se gira
    const m = Math.max(v.sx, v.sy), bw = Math.max(1, Math.round(bmp.width * v.sx / m)), bh = Math.max(1, Math.round(bmp.height * v.sy / m));
    const a = v.a * Math.PI / 180, c = Math.abs(Math.cos(a)), sn = Math.abs(Math.sin(a));
    const W = Math.ceil(bw * c + bh * sn), H = Math.ceil(bw * sn + bh * c);
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const g = cv.getContext("2d"); g.globalAlpha = 1 - (v.o || 0); g.translate(W / 2, H / 2); g.rotate(a); g.drawImage(bmp, -bw / 2, -bh / 2, bw, bh);
    const out = new File([await new Promise(r => cv.toBlob(r, "image/png"))], "imagen.png", { type: "image/png" });
    const layer = R.ui?.getLayer?.(page);
    if (!layer) { await backToType(); return; }
    try { R.ui.setSelected(ed); } catch (e) { console.warn(e); }
    R.ui.delete();
    const before = new Set([...R.ui.getEditors(page)].map(e => e.id));
    layer.addNewEditor({ bitmapFile: out });
    const ned = await waitNewEditor(page, before);
    if (ned && ed?.linFront) markFront(ned, true);
    if (ned && !ned.parentRotation && ned.width > 0) {
      const bx = w * sx, by = h * sy; // el recuadro sin girar, en la hoja
      const nw = Math.min(1, bx * c + by * sn), nh0 = bx * sn + by * c;
      // se respeta la proporción del editor nuevo (la hoja no es cuadrada)
      const k = nw / ned.width, nh = Math.min(1, ned.height * k);
      placeEditor(ned, Math.max(0, Math.min(1 - nw, x + (w - nw) / 2)), Math.max(0, Math.min(1 - nh, y + (h - nh) / 2)), nw, nh);
      void nh0;
    }
    R.ui.unselectAll?.();
    markDirty();
  } catch (e) { console.warn(e); toast("No pude guardar el cambio"); }
  await backToType();
}
/* capas: traer al frente o mandar atrás una imagen, sticker, grafiti, marco o forma.
   PDF.js apila por orden de creación, así que se vuelve a poner lo que tiene que quedar arriba. */
async function recreateStamp(page, ed) {
  const blob = await (await fetch(ed.serialize(true)?.bitmapUrl)).blob();
  const file = new File([blob], "imagen.png", { type: blob.type || "image/png" });
  const { x, y, width: w, height: h } = ed;
  try { R.ui.setSelected(ed); } catch {}
  await sleep(40); R.ui.delete();
  const layer = R.ui.getLayer?.(page); if (!layer) return null;
  const ids = new Set([...R.ui.getEditors(page)].map(e => e.id));
  layer.addNewEditor({ bitmapFile: file });
  const ned = await waitNewEditor(page, ids);
  if (ned) placeEditor(ned, x, y, w, h);
  if (ned && ed.linFront) markFront(ned, true);
  return ned;
}
async function restack(hit, toFront) {
  const ed = await editorForHit(hit);
  if (!ed || ed.constructor?._type !== "stamp") { toast("Eso no se puede mover de capa"); await backToType(); return; }
  const page = hit.page;
  const all = [...(R.ui.getEditors(page) || [])].filter(e => e.constructor?._type === "stamp");
  const over = e => e !== ed && e.x < ed.x + ed.width && e.x + e.width > ed.x && e.y < ed.y + ed.height && e.y + e.height > ed.y;
  const idx = all.indexOf(ed);
  const list = toFront ? [ed] : all.filter((e, i) => over(e) && i < idx);
  if (!toFront && !list.length) { toast("Ya está atrás de todo"); await backToType(); return; }
  if (toFront && !all.some((e, i) => i > idx && over(e))) { toast("Ya está adelante"); await backToType(); return; }
  const start = H.undo.length;
  await setMode(ED.STAMP);
  try { for (const e of list) await recreateStamp(page, e); } catch (err) { console.warn(err); toast("No pude cambiarlo de capa"); }
  const added = H.undo.splice(start); const n = added.reduce((a, e) => a + (e.k === "ed" ? e.n || 1 : 0), 0);
  if (n) pushHist({ k: "ed", n });
  try { R.ui.unselectAll?.(); } catch {}
  markDirty(); toast(toFront ? "Ahora está adelante" : "Ahora está atrás");
  await backToType();
}
async function commitTurn(hit, angle, node) {
  if (!angle) { if (node) { node.style.transform = ""; node.style.transformOrigin = ""; } return; }
  const ed = await editorForHit(hit);
  if (node) { node.style.transform = ""; node.style.transformOrigin = ""; }
  if (!ed) { await backToType(); return; }
  try {
    const url = ed.serialize(true)?.bitmapUrl;
    const bmp = await createImageBitmap(await (await fetch(url)).blob());
    const a = angle * Math.PI / 180, c = Math.abs(Math.cos(a)), sn = Math.abs(Math.sin(a));
    const W = Math.ceil(bmp.width * c + bmp.height * sn), H = Math.ceil(bmp.width * sn + bmp.height * c);
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const g = cv.getContext("2d"); g.translate(W / 2, H / 2); g.rotate(a); g.drawImage(bmp, -bmp.width / 2, -bmp.height / 2);
    const out = new File([await new Promise(r => cv.toBlob(r, "image/png"))], "imagen.png", { type: "image/png" });
    const { x, y, width: w, height: h0 } = ed, page = hit.page, k0 = W / bmp.width;
    const layer = R.ui?.getLayer?.(page);
    if (!layer) { await backToType(); return; }
    try { R.ui.setSelected(ed); } catch (e) { console.warn(e); }
    R.ui.delete();
    const before = new Set([...R.ui.getEditors(page)].map(e => e.id));
    layer.addNewEditor({ bitmapFile: out });
    const ned = await waitNewEditor(page, before);
    if (ned && ed?.linFront) markFront(ned, true);
    if (ned && !ned.parentRotation && ned.width > 0) {
      const nw = w * k0, k = nw / ned.width, nh = ned.height * k;
      placeEditor(ned, x + (w - nw) / 2, y + (h0 - nh) / 2, nw, nh);
    }
    R.ui.unselectAll?.();
    markDirty();
  } catch (e) { console.warn(e); toast("No pude girar esta imagen"); }
  await backToType();
}
async function editImage(hit) {
  hideTurnPill();
  const ed = await editorForHit(hit);
  if (!ed) { await backToType(); return; }
  let file;
  try {
    const url = ed.serialize(true)?.bitmapUrl;
    file = new File([await (await fetch(url)).blob()], "imagen.png", { type: "image/png" });
  } catch (e) { console.warn(e); }
  if (!file) { toast("No pude abrir esta imagen para editarla"); await backToType(); return; }
  const { x, y, width: w, height: h0 } = ed, page = hit.page;
  const mark = await readFrameMark(file);
  let out, emptied = false;
  if (mark && !mark.filled) {
    const what = await new Promise(res => openSheet("Marco", [
      menuItem("i-image", "Poner una foto", () => { res("foto"); closeSheet(); }, { keep: true }),
      menuItem("i-video", "Poner un video", () => { res("video"); closeSheet(); }, { keep: true, sub: "Se ve la imagen del video y al tocarlo se reproduce" }),
    ], () => res(null)));
    if (what === "video") {
      const f = await new Promise(res => { const inp = el("input", { type: "file", accept: "video/*", hidden: true }); inp.onchange = () => { res(inp.files[0] || null); inp.remove(); }; inp.addEventListener("cancel", () => { res(null); inp.remove(); }); document.body.append(inp); inp.click(); });
      if (f) {
        const vd = await addVideo(f, { page: page + 1, x, y, w, frame: mark.id });
        if (vd) { await setMode(ED.STAMP); try { R.ui.setSelected(ed); R.ui.delete(); } catch (e) { console.warn(e); } markDirty(); }
      }
      await backToType(); return;
    }
    out = what === "foto" ? await fillFrame(mark) : null;
  }
  else if (mark) {
    const what = await new Promise(res => openSheet("Marco", [
      menuItem("i-image", "Cambiar la foto", () => { res("foto"); closeSheet(); }, { keep: true }),
      menuItem("i-palette", "Editar como imagen", () => { res("img"); closeSheet(); }, { keep: true, sub: "Recortar, filtros o borde a todo el marco" }),
      menuItem("i-trash", "Quitar la foto", () => { res("vaciar"); closeSheet(); }, { keep: true, sub: "El marco queda vacío" }),
    ], () => res(null)));
    out = what === "foto" ? await fillFrame(mark) : what === "img" ? await editPhoto(file, PHOTO_UI, { title: "Editar imagen" }) : what === "vaciar" ? await frameFile(mark.id, null) : null;
    if (what === "vaciar") emptied = true;
  } else out = await editPhoto(file, PHOTO_UI, { title: "Editar imagen" });
  if (!out) { await backToType(); return; }
  await setMode(ED.STAMP);
  const layer = R.ui?.getLayer?.(page);
  if (!layer) { await backToType(); return; }
  try { R.ui.setSelected(ed); } catch (e) { console.warn(e); }
  R.ui.delete();
  const before = new Set([...R.ui.getEditors(page)].map(e => e.id));
  layer.addNewEditor({ bitmapFile: out });
  const ned = await waitNewEditor(page, before);
  if (ned && ed?.linFront) markFront(ned, true);
  if (ned && !ned.parentRotation && ned.width > 0) {
    // si se giró, el recuadro crece: se mantiene el tamaño del dibujo y el centro
    const nw = w * (out.sizeK || 1), k = nw / ned.width, nh = ned.height * k;
    placeEditor(ned, x + (w - nw) / 2, y + (h0 - nh) / 2, nw, nh);
  }
  R.ui.unselectAll?.();
  markDirty();
  await backToType();
  toast(emptied ? "El marco quedó vacío" : mark && out ? "Foto lista. Para cambiarla, tócala dos veces." : "Imagen editada");
}

/* ---------- firma ---------- */
async function signatureDialog() {
  const saved = await store.getPref("signatures", []);
  let mode = "draw";
  const pad = el("canvas", { class: "sig-pad" });
  const typed = el("input", { class: "sig-typed", placeholder: "Escribe tu nombre", hidden: true });
  const tabs = el("div", { class: "sig-tabs" },
    el("button", { "aria-pressed": "true", onclick: e => switchTab("draw", e) }, "Dibujar"),
    el("button", { "aria-pressed": "false", onclick: e => switchTab("type", e) }, "Escribir"));
  function switchTab(m, e) {
    mode = m; tabs.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b === e.currentTarget)));
    pad.hidden = m !== "draw"; typed.hidden = m !== "type"; if (m === "type") typed.focus();
  }
  const keep = el("input", { type: "checkbox", checked: true });
  const list = el("div", { class: "sig-list" });
  const renderList = () => list.replaceChildren(...saved.map((s, i) => el("div", { class: "sig-item" },
    el("button", { style: "border:0;background:none;padding:0", "aria-label": "Usar esta firma", onclick: () => { closeSheet(); placeSignature(s); } }, el("img", { src: s, alt: "Firma guardada" })),
    el("button", { class: "x", "aria-label": "Borrar firma", onclick: async () => { saved.splice(i, 1); await store.setPref("signatures", saved); renderList(); } }, "✕"))));
  renderList();
  openSheet("Firma", [
    saved.length ? el("div", { class: "field" }, "Tus firmas guardadas", list) : null,
    tabs, pad, typed,
    el("label", { class: "row muted" }, keep, "Guardar esta firma para la próxima"),
    el("div", { class: "row end" },
      el("button", { class: "btn ghost small", onclick: () => clearPad() }, "Borrar"),
      el("button", { class: "btn small", onclick: oneTap(async () => {
        if ($("#sheet").hidden) return;
        const url = mode === "draw" ? trimCanvas(pad) : await typedSignature(typed.value);
        if (!url) { toast(mode === "draw" ? "Dibuja tu firma primero" : "Escribe tu nombre primero"); return; }
        if (keep.checked) { saved.unshift(url); await store.setPref("signatures", saved.slice(0, 6)); }
        closeSheet(); placeSignature(url);
      }) }, "Poner firma")),
  ].filter(Boolean));
  // lienzo
  const dpr = window.devicePixelRatio || 1;
  const rect = pad.getBoundingClientRect();
  pad.width = rect.width * dpr; pad.height = rect.height * dpr;
  const ctx = pad.getContext("2d");
  ctx.scale(dpr, dpr); ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#2F2A36"; ctx.lineWidth = 2.6;
  let drawing = false, last = null, inked = false;
  const pt = e => { const r = pad.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  pad.onpointerdown = e => { drawing = true; last = pt(e); pad.setPointerCapture(e.pointerId); };
  pad.onpointermove = e => {
    if (!drawing) return;
    const p = pt(e); ctx.beginPath(); ctx.moveTo(...last); ctx.lineTo(...p); ctx.stroke(); last = p; inked = true;
  };
  pad.onpointerup = () => { drawing = false; };
  function clearPad() { ctx.clearRect(0, 0, pad.width, pad.height); inked = false; typed.value = ""; }
  function trimCanvas(c) {
    if (!inked) return null;
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 10) {
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    if (x1 <= x0) return null;
    const pad8 = 8 * dpr, o = document.createElement("canvas");
    o.width = x1 - x0 + pad8 * 2; o.height = y1 - y0 + pad8 * 2;
    o.getContext("2d").drawImage(c, x0 - pad8, y0 - pad8, o.width, o.height, 0, 0, o.width, o.height);
    return o.toDataURL("image/png");
  }
}
async function typedSignature(text) {
  text = text.trim(); if (!text) return null;
  try { await document.fonts.load('700 96px "Caveat"'); } catch {}
  const c = document.createElement("canvas"), ctx = c.getContext("2d");
  const font = '700 96px "Caveat", cursive';
  ctx.font = font;
  c.width = Math.ceil(ctx.measureText(text).width) + 40; c.height = 140;
  ctx.font = font; ctx.fillStyle = "#2F2A36"; ctx.textBaseline = "middle";
  ctx.fillText(text, 20, 72);
  return c.toDataURL("image/png");
}
async function placeSignature(dataUrl) {
  const blob = await (await fetch(dataUrl)).blob();
  await addStamp(new File([blob], "firma.png", { type: "image/png" }));
}

/* ---------- orientación y tamaño ---------- */
function viewSheet() {
  const v = R.view, rot = v.rot || 0;
  const turn = d => setView({ rot: ((rot + d) % 360 + 360) % 360 });
  openSheet("Orientación y tamaño", [
    el("p", { class: "muted", text: `Solo cambia cómo lo ves en esta pantalla: ${LITE ? "el PDF" : "el cuaderno"} no se modifica.` }),
    group("Orientación",
      el("div", { class: "row", style: "padding:6px 10px;flex-wrap:wrap" },
        el("button", { class: "btn ghost small", onclick: () => { turn(-90); viewSheet(); } }, "↺ Girar a la izquierda"),
        el("button", { class: "btn ghost small", onclick: () => { turn(90); viewSheet(); } }, "↻ Girar a la derecha")),
      menuItem("i-book", "Vertical (normal)", () => setView({ rot: 0 }), { on: rot === 0 }),
      menuItem("i-book", "Horizontal", () => setView({ rot: 90, scale: "page-width" }), { on: rot === 90 || rot === 270, sub: "La hoja acostada, ocupa todo el ancho de la pantalla" })),
    group("Tamaño",
      menuItem("i-book", "Hoja entera", () => setView({ scale: "page-fit" }), { on: v.scale === "page-fit" || (v.scale === "auto" && innerWidth > innerHeight), sub: "Ves toda la página de una vez" }),
      menuItem("i-book", "Al ancho", () => setView({ scale: "page-width" }), { on: v.scale === "page-width", sub: "La hoja ocupa todo el ancho; deslizas para ver abajo" }),
      menuItem("i-v-recorte", "Recortar márgenes", () => toggleCrop(), { on: !!v.crop, sub: "Esconde el blanco de los costados y agranda la hoja (el PDF no cambia)" }),
      menuItem("i-v-doble", "Doble página", () => setView({ scroll: 0, spread: 1, scale: "page-fit" }), { on: v.spread === 1, sub: "Dos hojas una al lado de la otra, como un cuaderno abierto" }),
      zoomBtns()),
  ]);
}
$("#viewBtn").onclick = () => viewSheet();

/* ---------- menú "más" ---------- */
/* ⋯ del cuaderno, corto como en Kilonotes: accesos rápidos arriba y cada tema abre su propia lista */
$("#moreBtn").onclick = () => {
  const n = R.viewer?.currentPageNumber || 1, marked = !!R.meta?.bookmarks?.some(b => b.page === n);
  const quick = (ic, label, fn, on = false) => el("button", { class: "quick" + (on ? " on" : ""), onclick: () => menuGo(fn) }, icon(ic), el("span", { text: label }));
  openSheet("Opciones", [
    el("div", { class: "quick-row" },
      quick("i-search", "Buscar", () => $("#searchBtn").click()),
      quick("i-star", marked ? "Pestaña" : "Pestaña", () => $("#bookmarkBtn").click(), marked),
      quick("i-rotate", "Vista", () => viewMenu()),
      quick("i-file", "Esta hoja", () => pageMenu(n))),
    menuItem("i-rotate", "Vista", () => viewMenu(), { sub: LITE ? "Continua o página por página y zoom" : "Revista o libro, hojas en 3D, sonido y cómo se abre" }),
    menuItem("i-export", "Exportar", () => exportSheet(), { sub: LITE ? "PDF, compartir o imprimir" : "PDF, compartir, imprimir o como imagen" }),
    menuItem("i-side", "Hojas", () => sheetsMenu(), { sub: LITE ? "Ordenar y ver todas las hojas" : "Ordenar, separar, unir, portada y sangrado" }),
    menuItem("i-palette", "Apariencia", () => looksMenu(), { sub: LITE ? "Modo noche y casillas para tipear" : "Color, modo noche, papel y casillas para tipear" }),
    menuItem("i-sign", "Firma", () => signatureDialog(), { sub: "Dibújala o escríbela y ponla en la hoja" }),
    menuItem("i-side", "Reglas, guías y márgenes", () => guidesSheet(), { sub: guidesSub() }),
    menuItem("i-type", "Leer en voz alta", () => readAloud(), { sub: "Lee desde esta hoja y sigue con las demás" }),
    (R.meta.cards || []).length ? menuItem("i-card", "Repasar tarjetas", () => reviewCards(), { sub: `${R.meta.cards.length} tarjeta${R.meta.cards.length === 1 ? "" : "s"} en este cuaderno` }) : null,
    menuItem("i-search", "Traducir", () => translatePage(), { sub: "Lo que marcaste o lo que escribiste en esta hoja" }),
    menuItem("i-note", "Cambiar nombre", async () => {
      const nm = await ask("Cambiar nombre", { label: "Nombre del cuaderno", value: R.meta.name });
      if (nm && nm.trim()) { R.meta.name = nm.trim(); $("#docTitle").textContent = R.meta.name; await store.putDoc(R.meta); }
    }),
  ]);
};
function viewMenu() {
  const v = R.view;
  openSheet("Vista", [
    menuItem("i-rotate", "Orientación y tamaño", () => viewSheet()),
    menuItem("i-v-continua", "Continua (deslizar hacia abajo)", () => setView({ scroll: 0, spread: 0 }), { on: v.scroll === 0 && v.spread === 0 }),
    menuItem("i-v-pagina", "Página por página", () => setView({ scroll: 3, spread: 0, scale: "page-fit" }), { on: v.scroll === 3 && v.spread === 0, sub: "Desliza a los costados para pasar de hoja" }),
    menuItem("i-v-revista", "Revista o libro", async () => { await setView({ scroll: 3, spread: 2, scale: "page-fit" }); checkBleed(); }, { on: v.scroll === 3 && v.spread === 2, sub: "A doble página, la hoja pasa como en una revista" }),
    menuItem("i-v-doble", "Doble página", () => setView({ scroll: 0, spread: 1, scale: "page-fit" }), { on: v.scroll === 0 && v.spread === 1 }),
 menuItem("i-read", "Revista o libro en modo lectura", async () => {
      R.bookReads = !R.bookReads; await store.setPref("bookReads", R.bookReads);
      if (R.bookReads && v.scroll === 3 && v.spread === 2 && !R.lectura) { R.lectura = true; applyMode(false); }
      toast(R.bookReads ? "Revista o libro se abre en modo lectura" : "Revista o libro se abre como lo dejaste");
    }, { on: !!R.bookReads, sub: "Al abrir en Revista o libro se ve solo la hoja" }),
    pro(menuItem("i-sound", R.sound ? "Sin sonido al pasar hoja" : "Sonido al pasar hoja", () => toggleSound(), { sub: "En Página por página y Revista o libro" })),
    pro(menuItem("i-v-pagina", R.flat ? "Hojas que se doblan (3D)" : "Hojas planas, sin 3D", async () => {
      R.flat = !R.flat; await store.setPref("flatPages", R.flat);
      toast(R.flat ? "Las hojas pasan sin doblarse. Va más liviano." : "Las hojas se doblan al pasar");
    }, { sub: R.flat ? "Vuelve a doblar la hoja al pasarla" : "Pasa de hoja sin la animación: más liviano para el celu" })),
    menuItem("i-v-girar", "Pantalla", () => orientSheet(), { sub: ORIENTS.find(x => x[0] === (R.meta?.orient || ""))[1] + (R.girarRevista ? " · horizontal en Revista" : "") }),
    menuItem("i-v-fijar", "Abrir siempre en…", () => openViewSheet(R.meta), { sub: R.meta?.openView ? OPEN_VIEWS.find(x => x[0] === R.meta.openView)[1] : "La última vista que usaste en este cuaderno" }),
    menuItem("i-v-recorte", "Recortar márgenes", () => toggleCrop(), { on: !!v.crop, sub: "Agranda la hoja escondiendo el blanco de los costados" }),
    el("div", { class: "row", style: "padding:6px 10px;flex-wrap:wrap" },
      el("button", { class: "btn ghost small", onclick: () => { closeSheet(); zoomBy(1 / 1.2); } }, "− Zoom"),
      el("button", { class: "btn ghost small", onclick: () => { closeSheet(); zoomBy(1.2); } }, "+ Zoom"),
      el("button", { class: "btn ghost small", onclick: () => { closeSheet(); setView({ scale: "page-width" }); } }, "Al ancho"),
      el("button", { class: "btn ghost small", onclick: () => { closeSheet(); setView({ scale: "page-fit" }); } }, "Hoja entera")),
  ]);
}
function looksMenu() {
  const v = R.view;
  openSheet("Apariencia", [
    menuItem("i-palette", "Color de la interfaz", () => docColorSheet(R.meta), { sub: !R.meta.accent ? "Igual que la app" : R.meta.accent === "auto" ? "Automático" : "Color propio" }),
    menuItem("i-star", v.night ? "Páginas normales" : "Páginas en modo noche", () => setView({ night: !v.night })),
    pro(menuItem("i-palette", v.warm ? "Papel blanco" : "Papel cálido", () => setView({ warm: !v.warm }), { sub: v.warm ? "Vuelve al blanco de siempre" : "Un tono crema que cansa menos la vista" })),
    menuItem("i-type", v.showFields ? "Ocultar las casillas para tipear" : "Mostrar las casillas para tipear", () => setView({ showFields: !v.showFields }),
      { sub: v.showFields ? "La agenda se ve más limpia" : "Marca en lila dónde puedes escribir" }),
    menuItem("i-side", "Reglas, guías y márgenes", () => guidesSheet(), { sub: guidesSub() }),
  ]);
}
/* ---------- regla y guías ----------
   Una regla arriba y otra al costado de cada hoja, en la medida elegida. Arrastrando desde la
   regla sale una guía; se mueve desde su marquita en la regla y se borra llevándola afuera.
   Las guías son del cuaderno (valen para todas las hojas) y lo que se mueve se pega a ellas. */
const RULER_UNITS = [["cm", "Centímetros", 72 / 2.54, 1, 10], ["mm", "Milímetros", 72 / 25.4, 10, 5], ["in", "Pulgadas", 72, 1, 8], ["px", "Píxeles", 72 / 96, 100, 10]];
const RULER = { on: false, unit: "cm", globalOn: null };
store.getPref("ruler", null).then(v => { if (v) { RULER.unit = v.unit || "cm"; RULER.globalOn = !!v.on; } });
async function setRulers(on) {
  RULER.on = on;
  if (R.meta) { R.meta.ruler = on; await store.putDoc(R.meta); }
  await store.setPref("ruler", { unit: RULER.unit, on: RULER.globalOn ?? false });
  drawAllRulers();
}
function rulerUnitSheet() {
  openSheet("Medida de la regla", RULER_UNITS.map(([k, t]) => menuItem("i-side", t, async () => {
    RULER.unit = k; closeSheet(); await setRulers(true);
  }, { on: RULER.unit === k })));
}
function drawAllRulers() {
  document.querySelectorAll("#viewer .page[data-page-number]").forEach(p => { drawRuler(p); drawLayout(p); });
}
/* ---------- márgenes, columnas y filas de la hoja (como en InDesign) ----------
   Se guardan en puntos en cada cuaderno y se ven como líneas de color que no salen al exportar.
   Las hojas de la derecha tienen el margen interior a la izquierda (del lado del lomo). */
const CM = 72 / 2.54, LAYOUT0 = { on: false, top: 1.5 * CM, bottom: 1.5 * CM, inside: 1.5 * CM, outside: 1.5 * CM, cols: 1, colGap: 0.5 * CM, rows: 1, rowGap: 0.5 * CM };
const layoutOf = () => ({ ...LAYOUT0, ...(R.meta?.layout || {}) });
function layoutLines(pageIndex) {
  const L = layoutOf(); if (!L.on || !R.viewer) return null;
  const view = R.viewer.getPageView(pageIndex)?.pdfPage?.view; if (!view) return null;
  const W = view[2] - view[0], H = view[3] - view[1], right = (pageIndex + 1) % 2 === 1;
  const l = (right ? L.inside : L.outside) / W, r = 1 - (right ? L.outside : L.inside) / W, t = L.top / H, b = 1 - L.bottom / H;
  const xs = [l, r], ys = [t, b], cols = [], rows = [];
  const cg = L.colGap / W, rg = L.rowGap / H, cw = (r - l - cg * (L.cols - 1)) / L.cols, rh = (b - t - rg * (L.rows - 1)) / L.rows;
  for (let i = 0; i < L.cols; i++) { const x0 = l + i * (cw + cg); cols.push([x0, x0 + cw]); if (i) xs.push(x0); if (i < L.cols - 1) xs.push(x0 + cw); }
  for (let i = 0; i < L.rows; i++) { const y0 = t + i * (rh + rg); rows.push([y0, y0 + rh]); if (i) ys.push(y0); if (i < L.rows - 1) ys.push(y0 + rh); }
  return { l, r, t, b, xs, ys, cols, rows };
}
function drawLayout(pageDiv) {
  pageDiv.querySelector(":scope > .layout-grid")?.remove();
  const g = layoutLines(+pageDiv.dataset.pageNumber - 1); if (!g) return;
  const NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "layout-grid"); svg.setAttribute("viewBox", "0 0 1 1"); svg.setAttribute("preserveAspectRatio", "none");
  const ln = (x1, y1, x2, y2, cls) => { const e = document.createElementNS(NS, "line"); Object.entries({ x1, y1, x2, y2 }).forEach(([k, v]) => e.setAttribute(k, v)); e.setAttribute("class", cls); svg.append(e); };
  for (const [x0, x1] of g.cols) if (g.cols.length > 1) { ln(x0, g.t, x0, g.b, "lg-col"); ln(x1, g.t, x1, g.b, "lg-col"); }
  for (const [y0, y1] of g.rows) if (g.rows.length > 1) { ln(g.l, y0, g.r, y0, "lg-row"); ln(g.l, y1, g.r, y1, "lg-row"); }
  ln(g.l, g.t, g.r, g.t, "lg-m"); ln(g.l, g.b, g.r, g.b, "lg-m"); ln(g.l, g.t, g.l, g.b, "lg-m"); ln(g.r, g.t, g.r, g.b, "lg-m");
  pageDiv.append(svg);
}
const guidesSub = () => [RULER.on ? "Regla en " + RULER_UNITS.find(u => u[0] === RULER.unit)[1].toLowerCase() : "Sin regla",
  layoutOf().on ? "con márgenes" : null, R.meta?.smart === false ? "sin guías inteligentes" : null].filter(Boolean).join(", ");
/** Hoja de reglas, guías y márgenes de este cuaderno. */
function guidesSheet() {
  const L = layoutOf(), [, unitName, ptPer] = RULER_UNITS.find(u => u[0] === RULER.unit);
  const toU = pt => Math.round(pt / ptPer * 100) / 100, toPt = v => Math.max(0, +v || 0) * ptPer;
  const num = (v, step = "0.1") => el("input", { type: "number", min: "0", step, value: String(v), inputmode: "decimal" });
  const chk = (on, txt) => { const i = el("input", { type: "checkbox" }); i.checked = on; return [i, el("label", { class: "check-row" }, i, el("span", { text: txt }))]; };
  const [rulerI, rulerRow] = chk(RULER.on, "Ver la regla arriba y al costado");
  const [smartI, smartRow] = chk(R.meta?.smart !== false, "Guías inteligentes al mover o insertar algo");
  const [layI, layRow] = chk(L.on, "Márgenes, columnas y filas en las hojas");
  const unitChips = el("div", { class: "chips" }, ...RULER_UNITS.map(([k, t]) => el("button", { class: "chip", "aria-pressed": String(k === RULER.unit), text: t,
    onclick: async () => { RULER.unit = k; await store.setPref("ruler", { unit: k, on: RULER.globalOn ?? false }); save(); guidesSheet(); } })));
  const f = { top: num(toU(L.top)), bottom: num(toU(L.bottom)), inside: num(toU(L.inside)), outside: num(toU(L.outside)),
    cols: num(L.cols, "1"), colGap: num(toU(L.colGap)), rows: num(L.rows, "1"), rowGap: num(toU(L.rowGap)) };
  const cell = (label, inp) => el("label", { class: "lg-cell" }, el("span", { text: label }), inp);
  const grid = el("div", { class: "lg-form" },
    el("div", { class: "cover-sub" }, "Márgenes (" + unitName.toLowerCase() + ")"),
    el("div", { class: "lg-row4" }, cell("Arriba", f.top), cell("Abajo", f.bottom), cell("Interior", f.inside), cell("Exterior", f.outside)),
    el("div", { class: "cover-sub" }, "Columnas"),
    el("div", { class: "lg-row4" }, cell("Cantidad", f.cols), cell("Medianil", f.colGap)),
    el("div", { class: "cover-sub" }, "Filas"),
    el("div", { class: "lg-row4" }, cell("Cantidad", f.rows), cell("Medianil", f.rowGap)));
  const save = async () => {
    if (!R.meta) return;
    R.meta.layout = { on: layI.checked, top: toPt(f.top.value), bottom: toPt(f.bottom.value), inside: toPt(f.inside.value), outside: toPt(f.outside.value),
      cols: Math.max(1, Math.min(24, Math.round(+f.cols.value || 1))), colGap: toPt(f.colGap.value), rows: Math.max(1, Math.min(24, Math.round(+f.rows.value || 1))), rowGap: toPt(f.rowGap.value) };
    R.meta.smart = smartI.checked;
    grid.classList.toggle("off", !layI.checked);
    RULER.on = rulerI.checked; R.meta.ruler = RULER.on;
    await store.putDoc(R.meta); drawAllRulers();
  };
  for (const i of [rulerI, smartI, layI, ...Object.values(f)]) i.addEventListener("input", save);
  grid.classList.toggle("off", !L.on);
  openSheet("Reglas, guías y márgenes", [rulerRow, el("div", { class: "cover-sub" }, "Medida"), unitChips, smartRow, layRow, grid,
    el("p", { class: "muted small-hint", text: "Arrastra desde la regla para sacar una guía; para borrarla, llévala de vuelta a la regla. Las líneas no salen al exportar ni al imprimir." }),
    (R.meta?.guides || []).length ? el("button", { class: "btn ghost small", onclick: async () => { clearedGuides = R.meta.guides; R.meta.guides = []; await store.putDoc(R.meta); drawAllRulers(); guidesSheet(); } }, "Borrar las guías")
      : clearedGuides?.length ? el("button", { class: "btn ghost small", onclick: async () => { R.meta.guides = clearedGuides; clearedGuides = null; await store.putDoc(R.meta); drawAllRulers(); guidesSheet(); } }, "Volver a poner las guías") : null]);
}
let clearedGuides = null;
function drawRuler(pageDiv) {
  pageDiv.querySelectorAll(":scope > .ruler, :scope > .ruler-guide").forEach(n => n.remove());
  if (!RULER.on || !R.viewer) return;
  const pv = R.viewer.getPageView(+pageDiv.dataset.pageNumber - 1), view = pv?.pdfPage?.view;
  if (!view) return;
  const ptW = view[2] - view[0], ptH = view[3] - view[1], W = pageDiv.clientWidth, H = pageDiv.clientHeight;
  if (!W || !H) return;
  const [, , ptPer, labelEvery0, sub0] = RULER_UNITS.find(u => u[0] === RULER.unit);
  const T = 18, dpr = devicePixelRatio || 1;
  const make = (horiz) => {
    const len = horiz ? W : H, ptLen = horiz ? ptW : ptH, k = len / ptLen; // px de pantalla por punto
    const c = el("canvas", { class: "ruler " + (horiz ? "ruler-top" : "ruler-left") });
    c.width = Math.round((horiz ? len : T) * dpr); c.height = Math.round((horiz ? T : len) * dpr);
    c.style.width = (horiz ? len : T) + "px"; c.style.height = (horiz ? T : len) + "px";
    const g = c.getContext("2d"); g.scale(dpr, dpr);
    g.fillStyle = "rgba(255,255,255,.92)"; g.fillRect(0, 0, horiz ? len : T, horiz ? T : len);
    g.strokeStyle = "rgba(90,60,110,.75)"; g.fillStyle = "rgba(70,45,90,.9)"; g.lineWidth = 1; g.font = "9px DM Sans, sans-serif";
    c._rulerDown = e => dragGuide(pageDiv, horiz ? "y" : "x", null, e);
    // con la hoja chica se dibujan menos rayitas y menos números, para que se lean
    let labelEvery = labelEvery0, sub = sub0;
    while (ptPer * k * labelEvery < 26) labelEvery *= labelEvery % 5 === 0 || labelEvery === 1 ? 2 : 2.5;
    while (sub > 1 && ptPer * k * labelEvery / sub < 4) sub = sub === 10 ? 5 : sub === 8 ? 4 : sub === 5 ? 1 : sub / 2;
    const unitPx = ptPer * k * labelEvery; // px entre números
    const step = unitPx / sub;
    for (let i = 0, pos = 0; pos <= len + 0.5; i++, pos = i * step) {
      const major = i % sub === 0, half = sub % 2 === 0 && i % (sub / 2) === 0;
      const tl = major ? T * 0.6 : half ? T * 0.4 : T * 0.25;
      g.beginPath();
      if (horiz) { g.moveTo(pos + 0.5, T); g.lineTo(pos + 0.5, T - tl); } else { g.moveTo(T, pos + 0.5); g.lineTo(T - tl, pos + 0.5); }
      g.stroke();
      if (major && i) {
        const txt = String(Math.round((i / sub) * labelEvery * 10) / 10);
        if (horiz) g.fillText(txt, pos + 2, 9); else { g.save(); g.translate(9, pos - 2); g.rotate(-Math.PI / 2); g.fillText(txt, 0, 0); g.restore(); }
      }
    }
    return c;
  };
  pageDiv.append(make(true), make(false));
  for (const gd of R.meta?.guides || []) {
    const ln = el("div", { class: "ruler-guide", "data-ax": gd.axis, style: gd.axis === "x" ? `left:${gd.pos * 100}%` : `top:${gd.pos * 100}%` });
    const knob = el("div", { class: "ruler-knob" });
    knob._rulerDown = e => dragGuide(pageDiv, gd.axis, gd, e);
    ln.append(knob); pageDiv.append(ln);
  }
}
// se atiende antes que las herramientas de la hoja (que se quedan con el toque)
addEventListener("pointerdown", e => {
  const t = e.target?.closest?.(".ruler, .ruler-knob");
  if (!t?._rulerDown) return;
  e.preventDefault(); e.stopPropagation(); t._rulerDown(e);
}, true);
function dragGuide(pageDiv, axis, guide, e) {
  if (!R.meta) return;
  R.meta.guides = R.meta.guides || [];
  const gd = guide || { axis, pos: 0 };
  if (!guide) R.meta.guides.push(gd);
  const r = pageDiv.getBoundingClientRect();
  const posOf = ev => axis === "x" ? (ev.clientX - r.left) / r.width : (ev.clientY - r.top) / r.height;
  let ln = [...pageDiv.querySelectorAll(":scope > .ruler-guide")][R.meta.guides.indexOf(gd)];
  if (!ln) { ln = el("div", { class: "ruler-guide", "data-ax": axis }, el("div", { class: "ruler-knob" })); pageDiv.append(ln); }
  ln.classList.add("moving");
  const mv = ev => { ev.preventDefault(); gd.pos = posOf(ev); ln.style[axis === "x" ? "left" : "top"] = gd.pos * 100 + "%"; };
  mv(e);
  const up = async ev => {
    removeEventListener("pointermove", mv, true); removeEventListener("pointerup", up, true); removeEventListener("pointercancel", up, true);
    const p = posOf(ev), edge = 18 / (axis === "x" ? r.width : r.height);
    if (p < edge || p > 1) { R.meta.guides = R.meta.guides.filter(x => x !== gd); toast("Guía borrada", 1500); }
    else gd.pos = Math.round(p * 10000) / 10000;
    await store.putDoc(R.meta); drawAllRulers();
  };
  addEventListener("pointermove", mv, true); addEventListener("pointerup", up, true); addEventListener("pointercancel", up, true);
}
/* todas las hojas en cuadrícula, con filtros: las que tienen pestaña (de un color), notas, audios, videos o tarjetas */
async function pagesGridSheet() {
  if (!R.viewer) return;
  const pdf = R.pdf, total = R.viewer.pagesCount, m = R.meta;
  const by = key => new Set((m[key] || []).map(x => x.page));
  const marks = by("bookmarks"), audios = by("audios"), videos = by("videos"), cards = by("cards");
  const notes = new Set();
  const colors = [...new Set((m.bookmarks || []).map(b => b.color).filter(Boolean))];
  let filter = "todas";
  const grid = el("div", { class: "sort-grid pg-grid" });
  const cardsEls = [];
  for (let i = 1; i <= total; i++) {
    const c = el("button", { class: "sort-card pg-card", "data-p": String(i), onclick: () => { closeSheet(); R.viewer.currentPageNumber = i; } },
      el("div", { class: "ph" }), el("span", { text: String(i) }));
    cardsEls.push(c); grid.append(c);
  }
  const FILTERS = [["todas", "Todas"], ["pestana", "Con pestaña"], ["notas", "Con notas"], ["audio", "Con audio"], ["video", "Con video"], ["tarjeta", "Con tarjetas"]];
  const pass = p => filter === "todas" ? true : filter === "pestana" ? marks.has(p) : filter === "notas" ? notes.has(p) : filter === "audio" ? audios.has(p)
    : filter === "video" ? videos.has(p) : filter === "tarjeta" ? cards.has(p) : filter.startsWith("color:") ? (m.bookmarks || []).some(b => b.page === p && b.color === filter.slice(6)) : true;
  const empty = el("p", { class: "muted small-hint", hidden: true, text: "Ninguna hoja con eso." });
  const apply = () => {
    let n = 0;
    for (const c of cardsEls) { const ok = pass(+c.dataset.p); c.hidden = !ok; if (ok) n++; }
    empty.hidden = n > 0;
    chips.querySelectorAll(".chip").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.k === filter)));
  };
  const chips = el("div", { class: "chips" },
    ...FILTERS.map(([k, t]) => el("button", { class: "chip", "data-k": k, text: t, onclick: () => { filter = k; apply(); } })),
    ...colors.map(c => el("button", { class: "chip", "data-k": "color:" + c, "aria-label": "Pestañas de este color", onclick: () => { filter = "color:" + c; apply(); } }, el("i", { class: "tag-dot", style: `background:${c}` }))));
  openSheet("Todas las hojas", [chips, empty, grid]);
  apply();
  // notas y comentarios guardados en las hojas (se buscan de a poco)
  (async () => {
    for (let i = 1; i <= total; i++) {
      if (pdf !== R.pdf || !grid.isConnected) return;
      try { const an = await (await pdf.getPage(i)).getAnnotations(); if (an.some(a => a.subtype === "FreeText" || a.subtype === "Text")) notes.add(i); } catch {}
    }
    if (filter === "notas") apply();
  })();
  for (const c of cardsEls) {
    if (pdf !== R.pdf || !grid.isConnected) break;
    try { const pg = await pdf.getPage(+c.dataset.p); c.querySelector(".ph").replaceChildren(el("img", { src: await renderThumb(pg, 110), alt: "" })); } catch {}
  }
}
function sheetsMenu() {
  openSheet("Hojas", [
    menuItem("i-palette", "Portada y hojas", () => coverAndPagesSheet(), { sub: "Cambiar la portada, sumar hojas y cómo se abre" }),
    menuItem("i-v-fijar", "Abrir siempre en…", () => openViewSheet(R.meta), { sub: R.meta?.openView ? OPEN_VIEWS.find(x => x[0] === R.meta.openView)[1] : "La última vista que usaste en este cuaderno" }),
    menuItem("i-book", "Contratapa", () => backCoverSheet(), { sub: R.meta?.backMade ? "Cambiarla o quitarla" : "Una tapa de atrás, como la portada pero sin el nombre" }),
    menuItem("i-side", "Ordenar hojas", () => sortSheet(), { sub: "Mantén apretada una hoja y arrástrala a su lugar" }),
    menuItem("i-v-doble", "Ver todas las hojas", () => pagesGridSheet(), { sub: LITE ? "En cuadrícula. Filtra las que tienen pestaña o notas" : "En cuadrícula. Filtra las que tienen pestaña, notas, audios o tarjetas" }),
    menuItem("i-book", LITE ? "Unir con otro PDF" : "Unir con otro cuaderno", () => joinSheet(), { sub: "Sus hojas se suman al final de este" }),
    menuItem("i-file", "Separar en un cuaderno nuevo", () => splitSheet(), { sub: "Copia las hojas que elijas a un cuaderno aparte" }),
    R.meta?.bleedTrimmed
      ? menuItem("i-side", "Volver a mostrar el sangrado", () => runPageOp("restoreBleed", [], R.viewer.currentPageNumber, () => { R.meta.bleedTrimmed = false; store.putDoc(R.meta); return "Volvió el sangrado"; }), { sub: "Los bordes de más para la imprenta" })
      : menuItem("i-side", "Recortar el sangrado", () => bleedSheet(), { sub: "Si en doble página el centro no encaja" }),
  ]);
}
/* lo que se puede hacer con una hoja (desde ⋯ o desde la grilla de hojas) */
function pageMenu(n) {
  if (!R.viewer) return;
  openSheet(`Hoja ${n}`, [
    menuItem("i-addpage", "Añadir hoja después", () => { goTo(n); addPagesSheet("after"); }),
    menuItem("i-file", "Copiar la hoja", () => copyTimes(n, "duplicateFull"), { sub: "Una copia igual, con lo escrito" }),
    menuItem("i-file", "Copiar en blanco", () => copyTimes(n, "duplicateBlank"), { sub: "La misma hoja, vacía" }),
    menuItem("i-eraser", "Limpiar la hoja", async () => {
      if (!await confirmBox(`¿Limpiar la hoja ${n}?`, "Se borra lo que escribiste, dibujaste o pegaste. La hoja queda.", "Limpiar", true)) return;
      await runPageOp("duplicateBlank", [], n + 1, "Limpiando…", n - 1);
      await runPageOp("deletePage", [], n, "Hoja limpia", n - 1);
    }, { sub: "Queda la hoja, sin lo que le agregaste" }),
    menuItem("i-redo", "Girar", () => runPageOp("rotatePage", [90], n, "Hoja girada")),
    menuItem("i-up", "Mover a otra posición", async () => {
      const to = parseInt(await ask("Mover hoja", { label: `Nueva posición (1 a ${R.viewer.pagesCount})`, type: "number", value: n, ok: "Mover" }));
      if (to >= 1 && to <= R.viewer.pagesCount && to !== n) runPageOp("movePage", [to - 1], to, "Hoja movida");
    }),
    pro(menuItem("i-image", "Guardar como imagen", () => pageAsImage(n), { sub: "Para compartirla en redes o por WhatsApp" })),
    menuItem("i-book", "Guardar como plantilla", () => saveAsTemplate(n), { sub: "Para agregarla después desde Agregar hojas" }),
    menuItem("i-trash", "Borrar la hoja", async () => {
      if (await confirmBox("¿Borrar la hoja " + n + "?", "Se quita del cuaderno con lo que tenga escrito.", "Borrar", true)) runPageOp("deletePage", [], Math.max(1, n - 1), "Hoja borrada");
    }, { danger: true }),
  ]);
}
/* Copiar una hoja varias veces seguidas */
async function copyTimes(n, op) {
  const v = await ask(op === "duplicateFull" ? "Copiar la hoja" : "Copiar en blanco", { label: "Cantidad de copias", type: "number", value: "1", min: "1", max: "200", ok: "Copiar" });
  const k = Math.max(1, Math.min(200, parseInt(v) || 0));
  if (!v || !k) return;
  runPageOp(op, [k], n + 1, k === 1 ? "Copia lista" : `${k} copias listas`, n - 1);
}
/* Exportar: nombre, rango de hojas y cómo */
async function exportSheet(keep = {}) {
  if (!R.viewer) return;
  const total = R.viewer.pagesCount, cur = R.viewer.currentPageNumber;
  let range = keep.range || "todo";
  const name = el("input", { type: "text", value: keep.name ?? R.meta.name, maxlength: "80" });
  const from = el("input", { type: "number", value: keep.from || "1", min: "1", max: String(total), inputmode: "numeric" });
  const to = el("input", { type: "number", value: keep.to || String(total), min: "1", max: String(total), inputmode: "numeric" });
  const fromTo = el("div", { class: "row", hidden: range !== "rango" }, el("label", { class: "field" }, "Desde", from), el("label", { class: "field" }, "Hasta", to));
  const chips = el("div", { class: "chips" }, ...[["todo", "Todo"], ["esta", `Esta hoja (${cur})`], ["rango", "Elegir hojas"]].map(([k, t]) =>
    el("button", { class: "chip", "data-k": k, "aria-pressed": String(k === range), text: t, onclick: () => {
      range = k; fromTo.hidden = k !== "rango"; chips.querySelectorAll(".chip").forEach(c => c.setAttribute("aria-pressed", String(c.dataset.k === k))); } })));
  const pages = () => range === "todo" ? [1, total] : range === "esta" ? [cur, cur]
    : [Math.max(1, Math.min(total, parseInt(from.value) || 1)), Math.max(1, Math.min(total, parseInt(to.value) || total))].sort((a, b) => a - b);
  // marca de agua: se guarda como preferencia para la próxima vez
  const marks = await getMarks(), savedWm = (await store.getPref("watermark", null)) || {};
  const wm = { on: !!savedWm.on, id: marks.some(m => m.id === savedWm.id) ? savedWm.id : marks[0]?.id };
  if (keep.wm) Object.assign(wm, keep.wm);
  if (!marks.some(m => m.id === wm.id)) wm.id = marks[0]?.id;
  R.wm = wm;
  const wmOn = el("input", { type: "checkbox" }); wmOn.checked = wm.on;
  const back = made => exportSheet({ name: name.value, range, from: from.value, to: to.value, wm: { on: true, id: made?.id || wm.id } });
  const wmBox = el("div", { class: "wm-box", hidden: !wm.on }, await markChooser(wm.id, v => { wm.id = v; }, back));
  wmOn.onchange = () => { wm.on = wmOn.checked; wmBox.hidden = !wm.on; };
  const comp = el("input", { type: "checkbox" }); comp.checked = !!(await store.getPref("compressPdf", false));
  const flat = el("input", { type: "checkbox" }); flat.checked = !!(await store.getPref("flattenPdf", false));
  const cmyk = el("input", { type: "checkbox" }); cmyk.checked = !!(await store.getPref("cmykPdf", false));
  if (LITE) { wm.on = false; flat.checked = cmyk.checked = false; }
  const remember = () => { store.setPref("watermark", { ...wm }); store.setPref("compressPdf", comp.checked); store.setPref("flattenPdf", flat.checked); store.setPref("cmykPdf", cmyk.checked); };
  const go = how => { remember(); closeSheet(); exportPdf(how, { name: name.value.trim() || R.meta.name, pages: pages(), compress: comp.checked, flatten: flat.checked, cmyk: cmyk.checked }); };
  openSheet("Exportar", [
    el("label", { class: "field" }, "Nombre del archivo", name),
    el("div", { class: "field" }, "Hojas", chips), fromTo,
    pro(el("label", { class: "check-row" }, wmOn, el("span", { text: "Agregar marca de agua" }))), pro(wmBox),
    el("label", { class: "check-row" }, comp, el("span", { text: "Comprimir (las fotos pesan menos)" })),
    pro(el("label", { class: "check-row" }, flat, el("span", { text: "Aplanado: dibujos, textos y stickers quedan fijos en la hoja" }))),
    pro(el("label", { class: "check-row" }, cmyk, el("span", { text: "Colores en CMYK (para imprenta)" }))),
    menuItem("i-download", "Descargar PDF", () => go("download"), { keep: true }),
    navigator.canShare ? menuItem("i-export", "Compartir", () => go("share"), { keep: true }) : null,
    menuItem("i-file", "Imprimir", () => { closeSheet(); printDialog(); }, { keep: true }),
    menuItem("i-book", "Cuadernillo para imprimir", () => { const [a, b] = pages(); remember(); closeSheet(); exportForPrint("cuadernillo", a, b, name.value.trim() || R.meta.name, 3, cmyk.checked); }, { keep: true, sub: "Dos hojas por carilla: imprimes doble faz, doblas al medio y abrochas" }),
    menuItem("i-v-recorte", "Para imprenta", async () => {
      const [a, b] = pages(), nm = name.value.trim() || R.meta.name; remember();
      const prev = await store.getPref("bleedMm", 3);
      const v = await ask("Para imprenta", { label: "Milímetros de sangrado (lo común es 3)", value: String(prev), type: "number", min: "0", max: "15", inputmode: "decimal", ok: "Exportar" });
      if (v == null) return;
      const mm = Math.max(0, Math.min(15, parseFloat(String(v).replace(",", ".")) || 0));
      await store.setPref("bleedMm", mm);
      exportForPrint("imprenta", a, b, nm, mm, cmyk.checked);
    }, { keep: true, sub: "Con sangrado y marcas de corte. Eliges los milímetros" }),
    menuItem("i-image", "Esta hoja como imagen", () => { closeSheet(); pageAsImage(cur); }, { keep: true }),
    menuItem("i-v-revista", "Flipbook", () => { const [a, b] = pages(); remember(); const nm = name.value.trim() || R.meta.name; menuGo(() => flipbookSheet(a, b, nm)); },
      { keep: true, sub: "Un archivo que se abre en el navegador, con la hoja curva y flechas" }),
    menuItem("i-play", "Video pasando las hojas", () => { const [a, b] = pages(); remember(); const nm = name.value.trim() || R.meta.name; menuGo(() => videoSheet({ from: a, to: b, name: nm })); },
      { keep: true, sub: "Para reels o para mostrar tu cuaderno" }),
    menuItem("i-play", "Grabar recorrido", () => { remember(); closeSheet(); startTour(name.value.trim() || R.meta.name); },
      { keep: true, sub: "Usas el cuaderno tocando sus botones y la app arma el video" }),
  ]);
}

/* ---------- flipbook y video: las hojas como imágenes ---------- */
async function exportPageImages(a, b, maxW, onStep) {
  R.dirty = true;
  let bytes = await currentBytes();
  const total = R.viewer?.pagesCount || 0, partial = !(a === 1 && b === total);
  if (partial) bytes = (await pageOp("extractPages", bytes, a - 1, b - 1)).bytes;
  bytes = await withVideoPosters(bytes, partial ? a : 1, partial ? b : Infinity);
  bytes = await withWatermark(bytes);
  const task = pdfjsLib.getDocument({ ...DOC_OPTS, data: bytes });
  try {
    const pd = await task.promise, out = [];
    for (let i = 1; i <= pd.numPages; i++) {
      onStep?.(i, pd.numPages);
      const p = await pd.getPage(i), vp1 = p.getViewport({ scale: 1 }), vp = p.getViewport({ scale: maxW / vp1.width });
      const c = document.createElement("canvas"); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
      const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
      await p.render({ canvasContext: g, canvas: c, viewport: vp, annotationMode: AnnotationMode.ENABLE_STORAGE, intent: "print" }).promise;
      out.push(c);
    }
    return out;
  } finally { task.destroy(); }
}
/* las grabaciones van directo al Editor Todo en Uno: en el celu por Compartir (el editor aparece
   ahí), en la web se dejan esperando en la misma página y se abre el editor */
async function sendToEditor(file) {
  if (globalThis.Capacitor?.isNativePlatform?.()) {
    if (!globalThis.Capacitor.Plugins?.Share) { toast("Guárdalo en el celu y ábrelo desde el Editor", 4000); return; }
    await shareOnPhone(file, file.name).catch(e => toast("No se pudo enviar: " + e.message, 4000));
    return;
  }
  try { await (await import("../../editor/js/al-editor.js")).mandarAlEditor([file]); }
  catch (e) { console.warn(e); toast("No pude abrir el Editor. Descarga el video y súbelo ahí.", 4500); }
}
async function shareOrDownload(file, title) {
  const video = /^video\//.test(file.type);
  const webShare = !!navigator.canShare?.({ files: [file] });
  const nativeShare = !!(globalThis.Capacitor?.isNativePlatform?.() && globalThis.Capacitor.Plugins?.Share);
  if (webShare || nativeShare || video) {
    openSheet(title, [
      el("p", { class: "muted", text: file.name }),
      // el cartel queda abierto: se puede descargar y también mandar al Editor; se cierra con OK
      el("div", { class: "row end", style: "flex-wrap:wrap" },
        el("button", { class: "btn ghost small", onclick: () => { downloadBlob(file, file.name); if (!nativeSave()) toast("Descargado: " + file.name); } }, nativeSave() ? "Guardar en el celu" : "Descargar"),
        webShare || nativeShare ? el("button", { class: "btn ghost small", onclick: () => {
          if (webShare) navigator.share({ files: [file], title: R.meta?.name || file.name }).catch(() => {});
          else shareOnPhone(file, file.name).catch(e => toast("No se pudo compartir: " + e.message, 4000)); } }, "Compartir") : null,
        video ? el("button", { class: "btn ghost small", onclick: () => sendToEditor(file) }, "Mandar al Editor") : null,
        el("button", { class: "btn small", onclick: () => closeSheet() }, "OK")),
    ]);
  } else { downloadBlob(file, file.name); if (!nativeSave()) toast("Descargado: " + file.name); }
}
// en las exportaciones con hojas que pasan: como revista o libro (a doble hoja) o de a una
const bookCheck = on => {
  const c = el("input", { type: "checkbox" }); c.checked = on !== false;
  return [c, el("label", { class: "check-row" }, c, el("span", { text: "Como revista o libro (recomendado)" }))];
};
// la contratapa por dentro es blanca: solo cuando entra en lo exportado y se ve a doble hoja
const innerBackOf = (b, book) => !!R.meta?.backMade && book !== false && b === R.viewer?.pagesCount;
async function flipbookSheet(a, b, nm) {
  const pref = (await store.getPref("videoOpts", null)) || {};
  const [book, bookRow] = bookCheck(pref.book);
  openSheet("Flipbook", [
    bookRow,
    el("p", { class: "muted small-hint", text: "A doble hoja se ve mejor, aunque tu cuaderno esté en otra vista." }),
    el("div", { class: "row end" }, el("button", { class: "btn small", onclick: () => {
      store.setPref("videoOpts", { ...pref, book: book.checked }); closeSheet(); exportFlipbook(a, b, nm, book.checked);
    } }, "Armar flipbook")),
  ]);
}
async function exportFlipbook(a, b, nm, book = true) {
  busy(true, "Preparando el flipbook…");
  try {
    const cvs = await exportPageImages(a, b, 1000, (i, n) => busy(true, `Preparando el flipbook… hoja ${i} de ${n}`));
    const urls = cvs.map(c => c.toDataURL("image/jpeg", 0.82));
    let sound = "";
    try { const r = await fetch("sonidos/pasar-hoja.mp3"); if (r.ok) sound = await blobToDataUrl(await r.blob()); } catch {}
    const html = flipbookHtml(nm, urls, sound, "#EFEAF0", false, { single: !book, innerBack: innerBackOf(b, book) });
    const fname = safeName(nm).replace(/\.pdf$/i, "") + "-flipbook.html";
    busy(false);
    await shareOrDownload(new File([html], fname, { type: "text/html" }), "Flipbook listo");
  } catch (e) { busy(false); toast("No se pudo armar el flipbook: " + e.message, 4000); }
}

/* ---------- video: las hojas pasando, o el recorrido que se grabó ---------- */
const VIDEO_SIZES = [["cuaderno", "Solo el cuaderno", 0, 0], ["vertical", "Vertical (reels)", 1080, 1920], ["cuadrado", "Cuadrado", 1080, 1080], ["horizontal", "Horizontal", 1920, 1080]];
// "Solo el cuaderno": el cuadro mide lo mismo que el cuaderno abierto, en alta resolución y sin fondo de color
const VIDEO_PAGE_W = 1100;
function videoDims(size, cvs, scale = 1, single = false) {
  const v = VIDEO_SIZES.find(x => x[0] === size) || VIDEO_SIZES[1];
  if (v[0] !== "cuaderno") return { VW: v[2], VH: v[3], bg: "#EFEAF0", margin: 0.05, pageW: Math.min(1400, Math.round(Math.min(v[2] * 0.45 * (single ? 2 : 1), v[3] * 0.9 / 1.3) * 2)) };
  const p = cvs?.[0], a = p ? p.height / p.width : 1.414, pw = VIDEO_PAGE_W * scale, m = 0.025;
  const even = x => Math.round(x / 2) * 2;
  const VW = even((single ? 1 : 2) * pw / (1 - 2 * m)), VH = even(pw * a + 2 * m * VW);
  return { VW, VH, bg: "#FFFFFF", margin: m, pageW: VIDEO_PAGE_W };
}
async function videoSheet({ from, to, name, tour = null }) {
  const pref = (await store.getPref("videoOpts", null)) || {};
  let size = VIDEO_SIZES.some(x => x[0] === pref.size) ? pref.size : "cuaderno";
  const snd = el("input", { type: "checkbox" }); snd.checked = pref.sound !== false;
  const transp = el("input", { type: "checkbox" }); transp.checked = !!pref.transp;
  const chips = el("div", { class: "chips" }, ...VIDEO_SIZES.map(([k, t]) => el("button", { class: "chip", "data-k": k, "aria-pressed": String(k === size), text: t, onclick: () => {
    size = k; chips.querySelectorAll(".chip").forEach(c => c.setAttribute("aria-pressed", String(c.dataset.k === k))); } })));
  let speed = VIDEO_PACE[pref.speed] ? pref.speed : "normal";
  const speeds = el("div", { class: "chips" }, ...VIDEO_SPEEDS.map(([k, t]) => el("button", { class: "chip", "data-k": k, "aria-pressed": String(k === speed), text: t, onclick: () => {
    speed = k; holdR.value = String(VIDEO_PACE[k].hold / 1000); holdOut.textContent = holdTxt();
    speeds.querySelectorAll(".chip").forEach(c => c.setAttribute("aria-pressed", String(c.dataset.k === k))); } })));
  const holdR = el("input", { type: "range", min: "0.2", max: "5", step: "0.1", value: String(pref.hold ?? VIDEO_PACE[speed].hold / 1000), "aria-label": "Pausa en cada hoja" });
  const holdTxt = () => `${(+holdR.value).toLocaleString("es-AR")} s`;
  const holdOut = el("small", { text: holdTxt() }); holdR.oninput = () => { holdOut.textContent = holdTxt(); };
  const vary = el("input", { type: "checkbox" }); vary.checked = !!pref.vary;
  const [book, bookRow] = bookCheck(pref.book);
  const paceOf = () => ({ turn: VIDEO_PACE[speed].turn, hold: Math.round(+holdR.value * 1000), vary: vary.checked });
  openSheet(tour ? "Video del recorrido" : "Video pasando las hojas", [
    el("div", { class: "field" }, "Formato", chips),
    bookRow,
    el("div", { class: "field" }, "Velocidad al pasar la hoja", speeds),
    tour ? null : el("div", { class: "field" }, "Pausa en cada hoja", el("div", { class: "fid-row" }, holdR, holdOut)),
    tour ? null : el("label", { class: "check-row" }, vary, el("span", { text: "Ritmo variado, como hojeando a mano" })),
    el("label", { class: "check-row" }, snd, el("span", { text: "Con sonido de hoja" })),
    el("label", { class: "check-row" }, transp, el("span", { text: "Sin fondo (para mockups)" })),
    el("p", { class: "muted small-hint", text: "Deja la app abierta hasta que termine." }),
    el("div", { class: "row end" }, el("button", { class: "btn small", onclick: () => {
      store.setPref("videoOpts", { size, sound: snd.checked, transp: transp.checked, speed, hold: +holdR.value, vary: vary.checked, book: book.checked }); closeSheet();
      recordVideo({ from, to, name, size, sound: snd.checked, tour, transp: transp.checked, pace: paceOf(), book: book.checked });
    } }, "Grabar video")),
  ]);
}
// el video se arma cuadro por cuadro (no en vivo): sale igual en cualquier celu, sin cortes y con el sonido justo al pasar la hoja
async function recordVideo(o) {
  if (window.VideoEncoder && window.VideoFrame) {
    try { if (await (o.transp ? buildVideoTransparent(o) : buildVideoOffline(o))) return; }
    catch (e) { console.warn("video cuadro por cuadro", e); busy(false); }
  }
  if (o.transp) { toast("Este navegador no puede armar video sin fondo", 4000); return; }
  return recordVideoLive(o);
}
// ritmo del paso de hojas: cuánto tarda en pasar cada una y cuánto se queda quieta
const VIDEO_PACE = { lenta: { turn: 1400, hold: 1600 }, normal: { turn: 900, hold: 900 }, rapida: { turn: 600, hold: 450 } };
const VIDEO_SPEEDS = [["lenta", "Lenta"], ["normal", "Normal"], ["rapida", "Rápida"]];
// "variado": cada hoja tarda distinto, como cuando se hojea a mano (siempre igual para el mismo video)
const paceVary = (i, on) => on ? 0.7 + 0.65 * ((Math.sin(i * 12.9898 + 4.1) * 43758.5453) % 1 + 1) % 1 : 1;
function videoTimeline(fb, tour, first, count, pace = VIDEO_PACE.normal) {
  const seg = [], k = pace.turn / 900;
  seg.push({ hold: 1000 });
  if (tour) {
    let cur = 0;
    for (const ev of tour) {
      const page = ev.page - first;
      if (page < 0 || page >= count) continue;
      if (ev.type === "tap") seg.push({ tap: [page, ev.fx, ev.fy], hold: 450 });
      else if (ev.type === "page") {
        const t = fb.spreadOfPage(page);
        if (t !== cur) { seg.push({ turn: [cur, t], ms: Math.round((Math.abs(t - cur) > 1 ? 1000 : 850) * k) }); cur = t; }
        seg.push({ hold: Math.max(700, Math.min(6000, ev.gap || 1200)) });
      }
    }
  } else {
    for (let i = 1; i < fb.spreads.length; i++) {
      seg.push({ turn: [i - 1, i], ms: Math.round(pace.turn * paceVary(i, pace.vary)) });
      seg.push({ hold: Math.round(pace.hold * paceVary(i + 31, pace.vary)) });
    }
  }
  seg.push({ hold: 1200 });
  return seg;
}
/* video sin fondo (para mockups): WebM VP9 con transparencia. Se arman dos videos a la vez,
   uno con los colores y otro con la transparencia en grises, y se guardan juntos como en los WebM con alfa. */
async function videoSoundTrack(seg, total, codecs) {
  const SR = 48000;
  const ctx = new OfflineAudioContext(2, Math.ceil(total / 1000 * SR) + SR, SR);
  const buf = await ctx.decodeAudioData(await (await fetch("sonidos/pasar-hoja.mp3")).arrayBuffer());
  let t = 0;
  for (const x of seg) {
    if (x.turn) { const src = ctx.createBufferSource(); src.buffer = buf; const g = ctx.createGain(); g.gain.value = 0.7; src.connect(g).connect(ctx.destination); src.start(t / 1000); }
    t += (x.hold || 0) + (x.ms || 0);
  }
  const audio = await ctx.startRendering();
  for (const codec of codecs) {
    const c = { codec, sampleRate: SR, numberOfChannels: 2, bitrate: 128000 };
    try { if (window.AudioEncoder && (await AudioEncoder.isConfigSupported(c)).supported) return { audio, acfg: c, SR }; } catch {}
  }
  return null;
}
async function encodeSoundTrack(snd, frames, FPS, add) {
  const { audio, acfg, SR } = snd;
  let err = null;
  const aenc = new AudioEncoder({ output: add, error: e => { err = e; } });
  aenc.configure(acfg);
  const len = Math.min(audio.length, Math.ceil(frames / FPS * SR)), L = audio.getChannelData(0), Rt = audio.getChannelData(1), N = 1024;
  for (let off = 0; off < len; off += N) {
    const n = Math.min(N, len - off), data = new Float32Array(n * 2);
    data.set(L.subarray(off, off + n), 0); data.set(Rt.subarray(off, off + n), n);
    const ad = new AudioData({ format: "f32-planar", sampleRate: SR, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(off / SR * 1e6), data });
    aenc.encode(ad); ad.close();
    if (aenc.encodeQueueSize > 20) await new Promise(r => setTimeout(r, 2));
  }
  await aenc.flush(); aenc.close();
  if (err) throw err;
}
async function buildVideoTransparent({ from, to, name, size, sound, tour, pace = VIDEO_PACE.normal, book = true }) {
  const single = !book, fbx = { single, innerBack: innerBackOf(to, book), count: to - from + 1 };
  const findCfg = async (w, h) => {
    for (const codec of ["vp09.00.50.08", "vp09.00.41.08", "vp09.00.40.08", "vp8"]) {
      const c = { codec, width: w, height: h, bitrate: Math.round(Math.min(16e6, w * h * 30 * 0.15)), framerate: 30 };
      try { if ((await VideoEncoder.isConfigSupported(c)).supported) return c; } catch {}
    }
    return null;
  };
  const { Muxer, ArrayBufferTarget } = await import("../vendor/webm-muxer.mjs");
  busy(true, "Preparando las hojas…");
  const cvs = await exportPageImages(from, to, videoDims(size, null, 1, single).pageW, (i, n) => busy(true, `Preparando las hojas… ${i} de ${n}`));
  let dims = null, vcfg = null;
  for (const sc of [1, 0.85, 0.7, 0.55]) {
    dims = videoDims(size, cvs, sc, single); vcfg = await findCfg(dims.VW, dims.VH);
    if (vcfg || size !== "cuaderno") break;
  }
  if (!vcfg) { busy(false); return false; }
  const { VW, VH } = dims;
  const canvas = document.createElement("canvas");
  canvas.getContext("2d", { willReadFrequently: true }); // se lee cada cuadro para sacar la transparencia
  let clock = 0;
  const fb = FlipBook(canvas, cvs, { bg: null, margin: dims.margin, clock: () => clock, arc: false, ...fbx });
  fb.resize(VW, VH, 1);
  // colores (sobre un tono oscuro como la sombra, así la sombra no se aclara) y la transparencia
  // directo como luminancia (Y de 0 a 255), sin pasar por la conversión de color que la achica
  const col = document.createElement("canvas");
  col.width = VW; col.height = VH;
  const cg = col.getContext("2d");
  const rc = canvas.getContext("2d");
  const ySize = VW * VH, cSize = (VW / 2) * (VH / 2), yuv = new Uint8Array(ySize + 2 * cSize);
  yuv.fill(128, ySize);
  const seg = videoTimeline(fb, tour, from, cvs.length, pace);
  const total = seg.reduce((t, x) => t + (x.hold || 0) + (x.ms || 0), 0);
  let snd = null;
  if (sound) { try { snd = await videoSoundTrack(seg, total, ["opus"]); } catch (e) { console.warn("sonido del video", e); } }
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({ target, firstTimestampBehavior: "offset",
    video: { codec: vcfg.codec === "vp8" ? "V_VP8" : "V_VP9", width: VW, height: VH, frameRate: 30, alpha: true },
    audio: snd ? { codec: "A_OPUS", numberOfChannels: 2, sampleRate: snd.SR } : undefined });
  let err = null;
  const colChunks = [], alpChunks = [];
  const venc = new VideoEncoder({ output: (c, m) => colChunks.push([c, m]), error: e => { err = e; } });
  const aenc = new VideoEncoder({ output: c => { const d = new Uint8Array(c.byteLength); c.copyTo(d); alpChunks.push(d); }, error: e => { err = e; } });
  venc.configure(vcfg); aenc.configure(vcfg);
  const FPS = 30, fd = 1e6 / FPS;
  let fi = 0;
  const frame = async () => {
    if (err) throw err;
    cg.globalCompositeOperation = "copy"; cg.fillStyle = "#281e32"; cg.fillRect(0, 0, VW, VH);
    cg.globalCompositeOperation = "source-over"; cg.drawImage(canvas, 0, 0);
    const px = rc.getImageData(0, 0, VW, VH).data;
    for (let i = 0, j = 3; i < ySize; i++, j += 4) yuv[i] = px[j];
    const o = { timestamp: Math.round(fi * fd), duration: Math.round(fd) }, key = { keyFrame: fi % 60 === 0 };
    const f1 = new VideoFrame(col, o), f2 = new VideoFrame(yuv, { ...o, format: "I420", codedWidth: VW, codedHeight: VH });
    venc.encode(f1, key); aenc.encode(f2, key); f1.close(); f2.close(); fi++;
    clock = fi * 1000 / FPS;
    while (venc.encodeQueueSize > 4 || aenc.encodeQueueSize > 4) await new Promise(r => setTimeout(r, 4));
    if (fi % 15 === 0) busy(true, `Armando el video… ${Math.min(99, Math.round(clock / total * 100))}%`);
  };
  for (const x of seg) {
    if (x.tap) { const pt = fb.pointOf(...x.tap); if (pt) fb.tap(pt[0], pt[1]); }
    if (x.turn) {
      const [a, b] = x.turn, nf = Math.max(1, Math.round(x.ms / 1000 * FPS));
      for (let k = 1; k <= nf; k++) { fb.frameTurn(a, b, k / nf); await frame(); }
      fb.endTurn(b);
    }
    const nh = Math.round((x.hold || 0) / 1000 * FPS);
    for (let k = 0; k < nh; k++) { fb.draw(); await frame(); }
  }
  await venc.flush(); await aenc.flush(); venc.close(); aenc.close();
  if (err) throw err;
  if (colChunks.length !== alpChunks.length) throw new Error("la transparencia no coincide");
  colChunks.forEach(([c, m], i) => muxer.addVideoChunk(c, { ...(m || {}), alphaSideData: alpChunks[i] }));
  if (snd) await encodeSoundTrack(snd, fi, FPS, (c, m) => muxer.addAudioChunk(c, m));
  muxer.finalize();
  const fname = safeName(name).replace(/\.pdf$/i, "") + (tour ? "-recorrido" : "-hojas") + "-sin-fondo.webm";
  busy(false);
  await shareOrDownload(new File([target.buffer], fname, { type: "video/webm" }), "Video sin fondo listo");
  return true;
}
async function buildVideoOffline({ from, to, name, size, sound, tour, pace = VIDEO_PACE.normal, book = true }) {
  const single = !book, fbx = { single, innerBack: innerBackOf(to, book), count: to - from + 1 };
  const vcodecs = ["avc1.640033", "avc1.4d0033", "avc1.420033", "avc1.640028", "avc1.4d0028", "avc1.420028", "avc1.42e01f"];
  const findCfg = async (w, h) => {
    for (const codec of vcodecs) {
      const c = { codec, width: w, height: h, bitrate: Math.round(Math.min(20e6, w * h * 30 * 0.2)), framerate: 30 };
      try { if ((await VideoEncoder.isConfigSupported(c)).supported) return c; } catch {}
    }
    return null;
  };
  if (size !== "cuaderno") { const d = videoDims(size, null, 1, single); if (!(await findCfg(d.VW, d.VH))) return false; }
  const { Muxer, ArrayBufferTarget } = await import("../vendor/mp4-muxer.mjs");
  busy(true, "Preparando las hojas…");
  const cvs = await exportPageImages(from, to, videoDims(size, null, 1, single).pageW, (i, n) => busy(true, `Preparando las hojas… ${i} de ${n}`));
  // si el celu no puede codificar tan grande, se achica hasta que entre
  let dims = null, vcfg = null;
  for (const sc of [1, 0.85, 0.7, 0.55]) {
    dims = videoDims(size, cvs, sc, single); vcfg = await findCfg(dims.VW, dims.VH);
    if (vcfg || size !== "cuaderno") break;
  }
  if (!vcfg) { busy(false); return false; }
  const { VW, VH } = dims;
  const canvas = document.createElement("canvas");
  let clock = 0;
  const fb = FlipBook(canvas, cvs, { bg: dims.bg, margin: dims.margin, clock: () => clock, arc: false, ...fbx });
  fb.resize(VW, VH, 1);
  const seg = videoTimeline(fb, tour, from, cvs.length, pace);
  const total = seg.reduce((t, x) => t + (x.hold || 0) + (x.ms || 0), 0);
  // sonido: cada vuelta de hoja suena justo cuando empieza
  const SR = 48000;
  let audio = null, acfg = null;
  if (sound) {
    try {
      const ctx = new OfflineAudioContext(2, Math.ceil(total / 1000 * SR) + SR, SR);
      const buf = await ctx.decodeAudioData(await (await fetch("sonidos/pasar-hoja.mp3")).arrayBuffer());
      let t = 0;
      for (const x of seg) {
        if (x.turn) { const src = ctx.createBufferSource(); src.buffer = buf; const g = ctx.createGain(); g.gain.value = 0.7; src.connect(g).connect(ctx.destination); src.start(t / 1000); }
        t += (x.hold || 0) + (x.ms || 0);
      }
      audio = await ctx.startRendering();
      for (const codec of ["mp4a.40.2", "opus"]) {
        const c = { codec, sampleRate: SR, numberOfChannels: 2, bitrate: 128000 };
        try { if (window.AudioEncoder && (await AudioEncoder.isConfigSupported(c)).supported) { acfg = c; break; } } catch {}
      }
      if (!acfg) audio = null;
    } catch (e) { console.warn("sonido del video", e); audio = null; }
  }
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({ target, fastStart: "in-memory", firstTimestampBehavior: "offset",
    video: { codec: "avc", width: VW, height: VH },
    audio: audio ? { codec: acfg.codec === "opus" ? "opus" : "aac", numberOfChannels: 2, sampleRate: SR } : undefined });
  let err = null;
  const venc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: e => { err = e; } });
  venc.configure(vcfg);
  const FPS = 30, fd = 1e6 / FPS;
  let fi = 0;
  const frame = async () => {
    if (err) throw err;
    const vf = new VideoFrame(canvas, { timestamp: Math.round(fi * fd), duration: Math.round(fd) });
    venc.encode(vf, { keyFrame: fi % 60 === 0 }); vf.close(); fi++;
    clock = fi * 1000 / FPS;
    while (venc.encodeQueueSize > 6) await new Promise(r => setTimeout(r, 4));
    if (fi % 15 === 0) busy(true, `Armando el video… ${Math.min(99, Math.round(clock / total * 100))}%`);
  };
  for (const x of seg) {
    if (x.tap) { const pt = fb.pointOf(...x.tap); if (pt) fb.tap(pt[0], pt[1]); }
    if (x.turn) {
      const [a, b] = x.turn, nf = Math.max(1, Math.round(x.ms / 1000 * FPS));
      for (let k = 1; k <= nf; k++) { fb.frameTurn(a, b, k / nf); await frame(); }
      fb.endTurn(b);
    }
    const nh = Math.round((x.hold || 0) / 1000 * FPS);
    for (let k = 0; k < nh; k++) { fb.draw(); await frame(); }
  }
  await venc.flush(); venc.close();
  if (audio) {
    const aenc = new AudioEncoder({ output: (c, m) => muxer.addAudioChunk(c, m), error: e => { err = e; } });
    aenc.configure(acfg);
    const len = Math.min(audio.length, Math.ceil(fi / FPS * SR)), L = audio.getChannelData(0), Rt = audio.getChannelData(1), N = 1024;
    for (let off = 0; off < len; off += N) {
      const n = Math.min(N, len - off), data = new Float32Array(n * 2);
      data.set(L.subarray(off, off + n), 0); data.set(Rt.subarray(off, off + n), n);
      const ad = new AudioData({ format: "f32-planar", sampleRate: SR, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(off / SR * 1e6), data });
      aenc.encode(ad); ad.close();
      if (aenc.encodeQueueSize > 20) await new Promise(r => setTimeout(r, 2));
    }
    await aenc.flush(); aenc.close();
  }
  if (err) throw err;
  muxer.finalize();
  const fname = safeName(name).replace(/\.pdf$/i, "") + (tour ? "-recorrido" : "-hojas") + ".mp4";
  busy(false);
  await shareOrDownload(new File([target.buffer], fname, { type: "video/mp4" }), "Video listo");
  return true;
}
async function recordVideoLive({ from, to, name, size, sound, tour, pace = VIDEO_PACE.normal, book = true }) {
  const single = !book, fbx = { single, innerBack: innerBackOf(to, book), count: to - from + 1 };
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) { toast("Este navegador no puede grabar video", 4000); return; }
  busy(true, "Preparando las hojas…");
  let cvs;
  try { cvs = await exportPageImages(from, to, Math.min(1000, videoDims(size, null, 1, single).pageW), (i, n) => busy(true, `Preparando las hojas… ${i} de ${n}`)); }
  catch (e) { busy(false); toast("No se pudo: " + e.message, 4000); return; }
  const dims = videoDims(size, cvs, size === "cuaderno" ? 0.8 : 1, single), { VW, VH } = dims;
  const canvas = el("canvas", { class: "rec-canvas" });
  document.body.append(canvas);
  let ac = null, buf = null, dest = null;
  if (sound) {
    try {
      ac = new AudioContext(); dest = ac.createMediaStreamDestination();
      const r = await fetch("sonidos/pasar-hoja.mp3"); buf = await ac.decodeAudioData(await r.arrayBuffer());
    } catch { buf = null; }
  }
  const ding = () => { if (!buf) return; const src = ac.createBufferSource(); src.buffer = buf; const g = ac.createGain(); g.gain.value = 0.7; src.connect(g).connect(dest); src.start(); };
  const fb = FlipBook(canvas, cvs, { bg: dims.bg, margin: dims.margin, onTurn: ding, arc: false, ...fbx });
  fb.resize(VW, VH, 1);
  const stream = canvas.captureStream(30);
  if (dest) for (const t of dest.stream.getAudioTracks()) stream.addTrack(t);
  const mime = ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"].find(t => MediaRecorder.isTypeSupported(t)) || "";
  const rec = new MediaRecorder(stream, { mimeType: mime || undefined, videoBitsPerSecond: 8e6 });
  const chunks = []; rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
  const stopped = new Promise(r => { rec.onstop = r; });
  let live = true;
  const loop = () => { if (!live) return; fb.draw(); requestAnimationFrame(loop); };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  rec.start(); loop();
  try {
    await wait(1000);
    if (tour) {
      const first = from;
      for (const ev of tour) {
        const page = ev.page - first;
        if (page < 0 || page >= cvs.length) continue;
        busy(true, "Grabando el recorrido…");
        if (ev.type === "tap") {
          const pt = fb.pointOf(page, ev.fx, ev.fy);
          if (pt) { fb.tap(pt[0], pt[1]); await wait(450); }
        } else if (ev.type === "page") {
          const t = fb.spreadOfPage(page);
          if (t !== fb.spread) { await fb.goTo(t, Math.round((Math.abs(t - fb.spread) > 1 ? 1000 : 850) * pace.turn / 900)); }
          await wait(Math.max(700, Math.min(2500, ev.gap || 1200)));
        }
      }
    } else {
      const n = fb.spreads.length;
      for (let i = 1; i < n; i++) {
        busy(true, `Grabando el video… ${i} de ${n - 1}`);
        await fb.goTo(i, Math.round(pace.turn * paceVary(i, pace.vary))); await wait(Math.round(pace.hold * paceVary(i + 31, pace.vary)));
      }
    }
    await wait(1200);
  } finally {
    live = false; rec.stop(); await stopped;
    canvas.remove(); ac?.close().catch(() => {});
  }
  const type = rec.mimeType || mime || "video/webm";
  const ext = type.includes("mp4") ? ".mp4" : ".webm";
  const fname = safeName(name).replace(/\.pdf$/i, "") + (tour ? "-recorrido" : "-hojas") + ext;
  busy(false);
  await shareOrDownload(new File([new Blob(chunks, { type })], fname, { type: type.split(";")[0] }), "Video listo");
  if (ext === ".webm") toast("Tu celu lo guardó en formato webm. Si Instagram no lo toma, pásalo a mp4 con CapCut.", 6000);
}

/* ---------- grabar recorrido: se anotan los toques y las hojas, y después se arma el video ---------- */
let TOUR = null;
document.addEventListener("pointerdown", e => tourDown(e), true);
document.addEventListener("pointerup", e => tourUp(e), true);
function startTour(name) {
  if (!R.viewer) return;
  const n = R.viewer.currentPageNumber;
  TOUR = { name, t: performance.now(), ev: [{ type: "page", page: n, gap: 1000 }], down: null };
  const pill = el("div", { class: "tour-pill" },
    el("span", { class: "tour-dot" }), el("span", { text: "Grabando recorrido" }),
    el("button", { class: "btn small", onclick: () => stopTour() }, "Detener"));
  document.body.append(pill); TOUR.pill = pill;
  // se puede arrastrar a cualquier lado, así no tapa los botones que hagan falta
  let dr = null;
  pill.addEventListener("pointerdown", e => {
    if (e.target.closest("button")) return;
    const r = pill.getBoundingClientRect();
    dr = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top };
    pill.setPointerCapture(e.pointerId); pill.classList.add("dragging"); e.preventDefault();
  });
  pill.addEventListener("pointermove", e => {
    if (!dr || dr.id !== e.pointerId) return;
    const r = pill.getBoundingClientRect();
    const x = Math.max(4, Math.min(innerWidth - r.width - 4, e.clientX - dr.dx)), y = Math.max(4, Math.min(innerHeight - r.height - 4, e.clientY - dr.dy));
    Object.assign(pill.style, { left: x + "px", top: y + "px", bottom: "auto", transform: "none" });
  });
  const stopDr = () => { dr = null; pill.classList.remove("dragging"); };
  pill.addEventListener("pointerup", stopDr); pill.addEventListener("pointercancel", stopDr);
  toast("Usa el cuaderno como siempre. Cuando termines, toca Detener.", 3500);
}
function tourPage(n) {
  if (!TOUR) return;
  const last = TOUR.ev.filter(e => e.type === "page").pop();
  if (last?.page === n) return;
  const now = performance.now();
  if (last) last.gap = now - (last.at || TOUR.t);
  TOUR.ev.push({ type: "page", page: n, at: now });
}
function tourDown(e) { if (TOUR && !e.target.closest(".tour-pill")) TOUR.down = { x: e.clientX, y: e.clientY }; }
function tourUp(e) {
  if (!TOUR || !TOUR.down) return;
  const d = TOUR.down; TOUR.down = null;
  if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10) return;
  const pg = [...container.querySelectorAll(".page")].find(p => { const r = p.getBoundingClientRect(); return d.x >= r.left && d.x <= r.right && d.y >= r.top && d.y <= r.bottom; });
  if (!pg) return;
  const r = pg.getBoundingClientRect();
  TOUR.ev.push({ type: "tap", page: +pg.dataset.pageNumber, fx: (d.x - r.left) / r.width, fy: (d.y - r.top) / r.height });
}
function stopTour() {
  if (!TOUR) return;
  const t = TOUR; TOUR = null; t.pill.remove();
  const last = t.ev.filter(e => e.type === "page").pop(); if (last && !last.gap) last.gap = 1500;
  if (t.ev.length < 2) { toast("No se grabó nada: toca botones o pasa hojas mientras graba"); return; }
  // solo las hojas que se usaron (desde una impar, así quedan de a dos como en el cuaderno)
  const ps = t.ev.map(e => e.page), lo = Math.min(...ps), hi = Math.max(...ps);
  videoSheet({ from: lo % 2 ? lo : lo - 1, to: Math.min(R.viewer.pagesCount, hi + 1), name: t.name, tour: t.ev });
}

/* ---------- agregar hojas ---------- */
let insertAfter = null; // índice (0 = después de la página 1, -1 = al principio) para PDF e imagen
function insertIndex(where) {
  const n = R.viewer.currentPageNumber, total = R.viewer.pagesCount;
  // "al final" va antes de la contratapa, si tiene
  return where === "before" ? n - 2 : where === "end" ? total - 1 - (R.meta?.backMade && total > 1 ? 1 : 0) : n - 1;
}
function addPagesSheet(where = "after") {
  if (!R.viewer) return;
  const n = R.viewer.currentPageNumber;
  // se pueden elegir varias: se agregan en el orden en que se tocaron, cada una con su cantidad
  let picks = []; // ninguna viene elegida
  const list = el("div", { class: "pick-list" });
  const drawList = () => list.replaceChildren(...picks.map((p, i) => {
    const inp = el("input", { type: "number", value: String(p.n), min: "1", max: "200", inputmode: "numeric", "aria-label": "Cuántas hojas" });
    inp.oninput = () => { p.n = Math.max(1, Math.min(200, parseInt(inp.value) || 1)); };
    return el("div", { class: "pick-row" }, el("b", { class: "paper-order", text: String(i + 1) }),
      el("span", { text: p.s.startsWith("mine:") ? (MY_TPL.find(t => "mine:" + t.id === p.s)?.name || "Mi plantilla") : PAPER_LABEL[p.s] || p.s }), inp, el("small", { text: "hojas" }),
      el("button", { class: "icon-btn", "aria-label": "Quitar", onclick: () => { picks.splice(i, 1); papers.repaint(); paintMine?.(); drawList(); } }, icon("i-close")));
  }));
  const papers = paperChips(() => picks[0]?.s || "rayada", () => {}, { multi: {
    list: () => picks.map(p => p.s),
    toggle: s => { const i = picks.findIndex(p => p.s === s); if (i >= 0) picks.splice(i, 1); else picks.push({ s, n: 1 }); drawList(); paintMine(); },
    convert: f => { picks = picks.map(p => ({ ...p, s: f(p.s) })).filter((p, i, a) => a.findIndex(q => q.s === p.s) === i); drawList(); },
  } });
  drawList();
  const mine = el("div", { class: "papers" });
  const paintMine = () => mine.replaceChildren(...MY_TPL.map(t => {
    const s = "mine:" + t.id, pos = picks.findIndex(p => p.s === s);
    const b = el("button", { class: "paper", "aria-pressed": String(pos >= 0), style: `background-image:url(${t.thumb})`,
      onclick: () => { if (pos >= 0) picks.splice(pos, 1); else picks.push({ s, n: 1 }); paintMine(); papers.repaint(); drawList(); } },
      el("span", { text: t.name }), pos >= 0 ? el("b", { class: "paper-order", text: String(pos + 1) }) : null);
    return b;
  }));
  paintMine();
  const places = [["after", `Después de la página ${n}`], ["before", `Antes de la página ${n}`], ["end", "Al final"], ["replace", `En lugar de la página ${n}`]];
  // colores del papel, de los renglones y de las plantillas
  const cols = paperColorsField();
  const chips = el("div", { class: "chips" }, ...places.map(([k, t]) => el("button", { class: "chip", "data-k": k, "aria-pressed": String(k === where), text: t,
    onclick: () => { where = k; chips.querySelectorAll(".chip").forEach(c => c.setAttribute("aria-pressed", String(c.dataset.k === k))); } })));
  const other = (ic, label, sub, fn) => menuItem(ic, label, () => { insertAfter = insertIndex(where === "replace" ? "after" : where); fn(); }, { sub });
  openSheet("Agregar hojas", [
    el("div", { class: "field" }, "¿Dónde?", chips),
    pro(cols.node),
    el("div", { class: "field" }, "Hojas (toca varias para agregarlas en ese orden)", papers),
    MY_TPL.length ? el("div", { class: "field" }, el("span", { class: "row between" }, "Mis plantillas",
      el("button", { class: "btn ghost small", text: "Editar", onclick: () => myTemplatesSheet(() => addPagesSheet(where)) })), mine) : null,
    el("div", { class: "field" }, "¿Cuántas de cada una?", list),
    el("div", { class: "row end" }, el("button", { class: "btn small", onclick: () => {
      if (!picks.length) { toast("Elige al menos un tipo de hoja"); return; }
      const at = where === "replace" ? n - 1 : insertIndex(where);
      closeSheet();
      addPagesInOrder(picks, at, LITE ? "" : cols.get(), where === "replace" ? n - 1 : null);
    } }, "Agregar")),
    group("También puedes agregar",
      other("i-file", "Páginas de otro PDF", "Por ejemplo hojas extra de tu agenda", () => $("#insertPdfInput").click()),
      pro(keepTplRow()),
      pro(other("i-image", "Imágenes como hojas", "Una o varias a la vez. Si es una, la puedes recortar", () => $("#imagePageInput").click())),
      menuItem("i-file", `Duplicar la página ${n}`, () => copyTimes(n, "duplicateFull"), { sub: "Una copia igual, con lo escrito" }),
      menuItem("i-book", `Copia en blanco de la página ${n}`, () => copyTimes(n, "duplicateBlank"), { sub: "Para seguir escribiendo en la misma plantilla" }),
      menuItem("i-book", `Guardar la página ${n} como plantilla`, () => saveAsTemplate(n), { sub: "Queda en Mis plantillas para agregarla cuando quieras" })),
  ]);
}
$("#addPagesBtn").onclick = () => addPagesSheet();
async function addPagesInOrder(picks, at, bg = "", replace = null) {
  if (replace != null && !await confirmBox(`¿Reemplazar la página ${replace + 1}?`, "Se borra con lo que tenga escrito y en su lugar van las hojas nuevas.", "Reemplazar", true)) return;
  busy(true, "Agregando hojas…");
  try {
    R.dirty = true;
    let bytes = await currentBytes(), idx = at, total = 0;
    for (const p of picks) {
      if (p.s.startsWith("mine:")) { // una de mis plantillas, tantas veces como se pidió
        const tpl = new Uint8Array(await (await store.getFile("tpl:" + p.s.slice(5))).arrayBuffer());
        for (let j = 0; j < p.n; j++) { const res = await pageOp("insertPdf", bytes, tpl.slice(), idx); bytes = res.bytes; idx += res.count; total += res.count; }
        continue;
      }
      const res = await pageOp("insertBlank", bytes, idx, p.s, p.n, bg || null); bytes = res.bytes; idx += res.count; total += res.count;
    }
    if (replace != null) bytes = (await pageOp("deletePage", bytes, replace)).bytes;
    await store.putFile(R.meta.id, bytes);
    R.meta.updated = Date.now(); await store.putDoc(R.meta);
    const first = replace != null ? replace + 1 : at + 2;
    await loadPdf(new Uint8Array(await (await store.getFile(R.meta.id)).arrayBuffer()), first);
    toast(replace != null ? (total === 1 ? `Página ${first} reemplazada` : `Página ${first} reemplazada por ${total} hojas`)
      : total === 1 ? `Hoja agregada en la página ${at + 2}` : `${total} hojas agregadas desde la página ${at + 2}`);
  } catch (e) { console.error(e); toast("No se pudo: " + e.message, 4000); }
  finally { busy(false); }
}

async function currentBytes() {
  await saveNow();
  const blob = await store.getFile(R.meta.id);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  // las imágenes quedan detrás o delante de lo escrito, también en el PDF que sale de la app
  try { return (await pageOp("stampLayers", bytes.slice(), R.meta.fronts || [])).bytes; } catch (e) { console.warn(e); return bytes; }
}
/* cómo cambia cada número de hoja con una operación (null: la hoja se borró) */
function pageMapFor(op, extra, index, before, res) {
  const added = op === "insertBlank" ? (res.count || extra[1] || 1) : op === "insertPdf" ? (res.count || 0)
    : op === "duplicateFull" || op === "duplicateBlank" ? (extra[0] || 1) : 0;
  if (added) return p => p > index + 1 ? p + added : p;
  if (op === "deletePage") return p => p === index + 1 ? null : p > index + 1 ? p - 1 : p;
  if (op === "deletePages") { const idx = extra[0]; return p => idx.includes(p - 1) ? null : p - idx.filter(i => i < p - 1).length; }
  if (op === "movePage") {
    const from = index, to = Math.max(0, Math.min(extra[0], before - 1));
    return p => { const i = p - 1; if (i === from) return to + 1; if (from < to && i > from && i <= to) return p - 1; if (from > to && i >= to && i < from) return p + 1; return p; };
  }
  if (op === "reorderPages") { const order = extra[0]; return p => order.indexOf(p - 1) + 1 || null; }
  return null;
}
function remapPageData(map) {
  if (!map || !R.meta) return;
  for (const key of ["bookmarks", "audios", "videos", "cards"]) {
    const list = R.meta[key]; if (!Array.isArray(list) || !list.length) continue;
    R.meta[key] = list.map(x => ({ ...x, page: map(x.page) })).filter(x => x.page != null);
  }
}
async function runPageOp(op, extra, gotoPage, okMsg, at = null) {
  if (!R.viewer) return;
  const index = at ?? R.viewer.currentPageNumber - 1;
  busy(true, "Acomodando las páginas…");
  try {
    R.dirty = true;
    const bytes = await currentBytes();
    const args = op === "insertPdf" ? [bytes, extra[0], index]
      : op === "insertBlank" ? [bytes, index, extra[0], extra[1] || 1]
      : op === "rotatePage" ? [bytes, index, extra[0]]
      : op === "movePage" ? [bytes, index, extra[0]]
      : op === "reorderPages" || op === "deletePages" ? [bytes, extra[0]]
      : op === "trimBleed" ? [bytes, extra[0]]
      : op === "restoreBleed" ? [bytes]
      : op === "setFieldFont" ? [bytes, extra[0], extra[1]]
      : op === "setFieldSize" ? [bytes, extra[0], extra[1]]
      : op === "setBackCover" ? [bytes, extra[0], extra[1]]
      : op === "duplicateFull" || op === "duplicateBlank" ? [bytes, index, extra[0] || 1]
      : op === "addLink" ? [bytes, index, extra[0], extra[1]]
      : op === "removeLinks" ? [bytes, index, extra[0] || null]
      : [bytes, index];
    const before = R.viewer.pagesCount;
    const res = await pageOp(op, ...args);
    // pestañas, audios, videos y tarjetas siguen en su hoja aunque se agreguen, borren o muevan hojas
    remapPageData(pageMapFor(op, extra, index, before, res));
    await store.putFile(R.meta.id, res.bytes);
    R.meta.updated = Date.now();
    await store.putDoc(R.meta);
    await loadPdf(new Uint8Array(await (await store.getFile(R.meta.id)).arrayBuffer()), gotoPage);
    toast(typeof okMsg === "function" ? okMsg(res) : okMsg);
  } catch (e) {
    console.error(e); toast("No se pudo: " + e.message, 4000);
  } finally { busy(false); }
}
$("#insertPdfInput").onchange = async e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f || !R.viewer) return;
  const other = new Uint8Array(await f.arrayBuffer());
  const at = insertAfter ?? R.viewer.currentPageNumber - 1; insertAfter = null;
  runPageOp("insertPdf", [other], at + 2, res => `${res.count} página${res.count === 1 ? "" : "s"} insertada${res.count === 1 ? "" : "s"}` + (KEEP_TPL ? ". También quedó en Mis plantillas" : ""), at);
  keepPdfsAsTemplates([f]);
};
/* una imagen se pasa a PNG o JPG (lo que entiende el PDF); las grandes se achican a 2480 px */
async function pageImage(f0) {
  const f = await rasterIfSvg(f0, 2480); if (!f) return null;
  const bmp = await createImageBitmap(f).catch(() => null); if (!bmp) return null;
  const k = Math.min(1, 2480 / Math.max(bmp.width, bmp.height));
  if (k === 1 && /^image\/(png|jpeg)$/.test(f.type)) return { bytes: new Uint8Array(await f.arrayBuffer()), type: f.type };
  const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
  const b = await new Promise(r => c.toBlob(r, "image/jpeg", 0.9));
  return { bytes: new Uint8Array(await b.arrayBuffer()), type: "image/jpeg" };
}
// varias imágenes a la vez, cada una en su hoja; si es una sola, primero se puede recortar
$("#imagePageInput").onchange = async e => {
  const files = [...e.target.files]; e.target.value = ""; if (!files.length || !R.viewer) return;
  const at = insertAfter ?? R.viewer.currentPageNumber - 1; insertAfter = null;
  const pv = R.viewer.getPageView(Math.max(0, R.viewer.currentPageNumber - 1)), view = pv?.pdfPage?.view;
  const size = view ? [view[2] - view[0], view[3] - view[1]] : null;
  let list = files;
  if (files.length === 1) {
    const f = await rasterIfSvg(files[0], 2480); if (!f) { toast("No pude abrir esa imagen"); return; }
    const out = await editPhoto(f, PHOTO_UI, { title: "Imagen como hoja", outW: 2000 });
    if (!out) return;
    list = [out];
  }
  busy(true, list.length > 1 ? `Preparando ${list.length} imágenes…` : "Preparando la imagen…");
  try {
    const items = [];
    for (const [i, f] of list.entries()) { busy(true, `Preparando la imagen ${i + 1} de ${list.length}…`); const it = await pageImage(f); if (it) items.push(it); }
    if (!items.length) { busy(false); toast("No pude abrir esas imágenes"); return; }
    const { bytes } = await pageOp("imagesToPages", items, size);
    busy(false);
    runPageOp("insertPdf", [bytes], at + 2, items.length > 1 ? `${items.length} imágenes agregadas como hojas` : "Imagen agregada como hoja", at);
  } catch (err) { busy(false); toast("No pude usar esas imágenes: " + err.message, 4000); }
};

/* ---------- sangrado: si el PDF trae bordes de más, en doble página el centro no encaja ---------- */
async function checkBleed() {
  if (!R.viewer || !R.meta || R.meta.bleedAsked || R.meta.bleedTrimmed) return;
  try {
    const { count } = await pageOp("bleedInfo", await currentBytes());
    R.meta.bleedAsked = true; await store.putDoc(R.meta);
    if (count <= 0) return;
    if (await confirmBox("¿Recorto el sangrado de tu revista?", "Tu PDF trae sangrado: los bordes de más que se dejan para la imprenta. En doble página se ven repetidos en el centro y las imágenes no encajan. Lo que escribiste no se mueve, y lo puedes volver a mostrar desde ⋯.", "Recortar"))
      doTrimBleed(null);
  } catch (e) { console.warn(e); }
}
function doTrimBleed(mm) {
  runPageOp("trimBleed", [mm], R.viewer.currentPageNumber, res => { R.meta.bleedTrimmed = true; store.putDoc(R.meta); return `Listo, recorté el sangrado de ${res.count} hoja${res.count === 1 ? "" : "s"}`; });
}
async function bleedSheet() {
  if (!R.viewer) return;
  let info = 0;
  try { info = (await pageOp("bleedInfo", await currentBytes())).count; } catch {}
  const mm = el("input", { type: "number", value: "3", min: "1", max: "15", step: "0.5", inputmode: "decimal" });
  openSheet("Recortar el sangrado", [
    el("p", { class: "muted", text: "El sangrado son los bordes de más que se dejan para la imprenta. Si en doble página el centro no encaja, recortarlo lo arregla. Lo que escribiste no se mueve." }),
    info > 0
      ? el("p", { text: `Tu PDF trae marcado dónde termina la hoja en ${info} hoja${info === 1 ? "" : "s"}, así que recorto justo ahí.` })
      : el("label", { class: "field" }, "Tu PDF no trae marcado el sangrado. ¿Cuántos milímetros recorto de cada borde? (lo común es 3)", mm),
    el("div", { class: "row end" }, el("button", { class: "btn small", onclick: oneTap(() => {
      closeSheet();
      doTrimBleed(info > 0 ? null : Math.max(0.5, Math.min(15, parseFloat(mm.value) || 3)));
    }) }, "Recortar")),
  ]);
}

/* ---------- unir, separar, ordenar y hoja como imagen ---------- */
async function joinSheet() {
  const docs = (await store.listDocs()).filter(d => d.id !== R.meta.id);
  const fromFile = el("input", { type: "file", accept: "application/pdf,.pdf", hidden: true });
  fromFile.onchange = async () => {
    const f = fromFile.files?.[0]; fromFile.value = ""; if (!f) return;
    closeSheet();
    const total = R.viewer.pagesCount;
    runPageOp("insertPdf", [new Uint8Array(await f.arrayBuffer())], total + 1, res => `Se sumaron ${res.count} hoja${res.count === 1 ? "" : "s"} de "${f.name}"`, total - 1);
  };
  openSheet(LITE ? "Unir con otro PDF" : "Unir con otro cuaderno", [
    el("p", { class: "muted", text: `Sus hojas se copian al final de "${R.meta.name}" y el otro queda igual.` }),
    fromFile,
    menuItem("i-file", "Un PDF del dispositivo", () => fromFile.click(), { sub: "Lo eliges de tus archivos", keep: true }),
    ...docs.map(d => menuItem("i-book", d.name, async () => {
      const other = new Uint8Array(await (await store.getFile(d.id)).arrayBuffer());
      const total = R.viewer.pagesCount;
      runPageOp("insertPdf", [other], total + 1, res => `Se sumaron ${res.count} hoja${res.count === 1 ? "" : "s"} de "${d.name}"`, total - 1);
    }, { sub: `${d.pages || "?"} páginas` })),
  ]);
}
function splitSheet() {
  if (!R.viewer) return;
  const n = R.viewer.currentPageNumber, total = R.viewer.pagesCount;
  const from = el("input", { type: "number", value: n, min: 1, max: total, inputmode: "numeric" });
  const to = el("input", { type: "number", value: total, min: 1, max: total, inputmode: "numeric" });
  const name = el("input", { type: "text", value: R.meta.name + " (parte)" });
  openSheet("Separar en un cuaderno nuevo", [
    el("p", { class: "muted", text: "Las hojas que elijas se copian a un cuaderno nuevo, con lo que tengan escrito. Este cuaderno queda igual." }),
    el("div", { class: "row" }, el("label", { class: "field", style: "flex:1" }, "Desde la hoja", from), el("label", { class: "field", style: "flex:1" }, "Hasta la hoja", to)),
    el("label", { class: "field" }, "Nombre del cuaderno nuevo", name),
    el("div", { class: "row end" }, el("button", { class: "btn small", onclick: async () => {
      const a = Math.max(1, Math.min(total, parseInt(from.value) || 1)), b = Math.max(a, Math.min(total, parseInt(to.value) || a));
      const nm = name.value.trim() || R.meta.name + " (parte)";
      closeSheet(); busy(true, "Separando las hojas…");
      try {
        R.dirty = true;
        const res = await pageOp("extractPages", await currentBytes(), a - 1, b - 1);
        const meta = await createDoc(nm, res.bytes);
        if (R.meta.shelf) { meta.shelf = R.meta.shelf; await store.putDoc(meta); }
        busy(false); toast(`Listo: "${nm}" ya está en tu biblioteca con ${b - a + 1} hoja${b === a ? "" : "s"}`, 4000);
      } catch (e) { busy(false); toast("No se pudo separar: " + e.message, 4000); }
    } }, "Separar")),
  ]);
}
async function pageAsImage(n) {
  busy(true, "Preparando la imagen…");
  let task;
  try {
    R.dirty = true;
    const bytes = await currentBytes();
    task = pdfjsLib.getDocument({ ...DOC_OPTS, data: bytes });
    const pd = await task.promise, p = await pd.getPage(n);
    const vp1 = p.getViewport({ scale: 1 }), vp = p.getViewport({ scale: Math.min(3, 1440 / vp1.width) });
    const c = document.createElement("canvas"); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    const ctx = c.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
    await p.render({ canvasContext: ctx, canvas: c, viewport: vp, annotationMode: AnnotationMode.ENABLE_STORAGE, intent: "print" }).promise;
    const blob = await new Promise(r => c.toBlob(r, "image/png"));
    const fname = safeName(R.meta.name).replace(/\.pdf$/i, "") + `-hoja-${n}.png`;
    const file = new File([blob], fname, { type: "image/png" });
    busy(false);
    if (navigator.canShare?.({ files: [file] })) {
      openSheet("Hoja " + n + " como imagen", [
        el("img", { src: URL.createObjectURL(blob), alt: "Vista de la hoja", class: "page-img-prev" }),
        el("div", { class: "row end" },
          el("button", { class: "btn ghost small", onclick: () => { closeSheet(); downloadBlob(file, fname); } }, nativeSave() ? "Guardar en el celu" : "Descargar"),
          el("button", { class: "btn small", onclick: () => { closeSheet(); navigator.share({ files: [file], title: R.meta.name }).catch(() => {}); } }, "Compartir")),
      ]);
    } else { downloadBlob(file, fname); toast("Imagen descargada"); }
  } catch (e) { busy(false); toast("No se pudo: " + e.message, 4000); }
  finally { task?.destroy(); }
}
/* ordenar hojas: grilla de miniaturas; se arrastra con el mouse o manteniendo apretado con el dedo */
/* Arrastrar para ordenar (hoja "Ordenar hojas" y barra lateral): con el dedo se mantiene apretado
   y se arrastra; con el mouse se arrastra directo. onStart puede devolver false para no empezar. */
function sortable(grid, sel, scroller, { onStart, onMove, onEnd, hold = 280, mouseHold = 0 } = {}) {
  let drag = null, timer = 0, t0 = null;
  const cardAt = (x, y) => document.elementFromPoint(x, y)?.closest?.(sel);
  const start = (card, x, y) => {
    if (onStart && onStart(card) === false) return;
    const r = card.getBoundingClientRect();
    drag = { card, dx: x - r.left, dy: y - r.top, ghost: card.cloneNode(true) };
    Object.assign(drag.ghost.style, { position: "fixed", left: r.left + "px", top: r.top + "px", width: r.width + "px", pointerEvents: "none", zIndex: 99 });
    drag.ghost.classList.add("sort-ghost"); document.body.append(drag.ghost);
    card.classList.add("sort-hole");
    navigator.vibrate?.(15);
  };
  const move = (x, y) => {
    if (!drag) return;
    Object.assign(drag.ghost.style, { left: x - drag.dx + "px", top: y - drag.dy + "px" });
    const over = cardAt(x, y);
    if (over && over !== drag.card && grid.contains(over)) {
      // por el orden en la lista, no por la mitad de la tarjeta: así anda en columnas y en grillas
      if (drag.card.compareDocumentPosition(over) & Node.DOCUMENT_POSITION_FOLLOWING) over.after(drag.card); else over.before(drag.card);
      onMove?.();
    }
    const box = scroller(), br = box.getBoundingClientRect();
    if (y < br.top + 50) box.scrollTop -= 12; else if (y > br.bottom - 50) box.scrollTop += 12;
  };
  const end = () => { clearTimeout(timer); t0 = null; if (!drag) return; drag.ghost.remove(); drag.card.classList.remove("sort-hole"); drag = null; grid.dataset.justDragged = "1"; setTimeout(() => delete grid.dataset.justDragged, 350); onEnd?.(); };
  grid.addEventListener("pointerdown", e => {
    const card = e.target.closest(sel); if (!card || e.pointerType !== "mouse" || e.button !== 0) return;
    const go = () => { start(card, e.clientX, e.clientY);
      const mm = ev => move(ev.clientX, ev.clientY), up = () => { end(); removeEventListener("pointermove", mm); removeEventListener("pointerup", up); };
      addEventListener("pointermove", mm); addEventListener("pointerup", up); };
    if (!mouseHold) { e.preventDefault(); go(); return; }
    const x0 = e.clientX, y0 = e.clientY;
    const cancel = ev => { if (!ev || ev.type === "pointerup" || Math.hypot(ev.clientX - x0, ev.clientY - y0) > 6) { clearTimeout(timer); removeEventListener("pointermove", cancel); removeEventListener("pointerup", cancel); } };
    timer = setTimeout(() => { cancel(); go(); }, mouseHold);
    addEventListener("pointermove", cancel); addEventListener("pointerup", cancel);
  });
  grid.addEventListener("touchstart", e => {
    const card = e.target.closest(sel); if (!card || e.touches.length > 1) return;
    const t = e.touches[0]; t0 = { x: t.clientX, y: t.clientY };
    timer = setTimeout(() => start(card, t0.x, t0.y), hold);
  }, { passive: true });
  grid.addEventListener("touchmove", e => {
    const t = e.touches[0];
    if (drag) { e.preventDefault(); move(t.clientX, t.clientY); }
    else if (t0 && Math.hypot(t.clientX - t0.x, t.clientY - t0.y) > 8) clearTimeout(timer);
  }, { passive: false });
  grid.addEventListener("touchend", end); grid.addEventListener("touchcancel", end);
  grid.addEventListener("contextmenu", e => { if (e.target.closest(sel)) e.preventDefault(); });
  grid.addEventListener("click", e => { if (grid.dataset.justDragged && e.target.closest(sel)) { e.preventDefault(); e.stopPropagation(); } }, true);
}
async function sortSheet() {
  if (!R.viewer) return;
  const total = R.viewer.pagesCount, pdf = R.pdf;
  const grid = el("div", { class: "sort-grid" });
  for (let i = 1; i <= total; i++) grid.append(el("div", { class: "sort-card", "data-old": String(i - 1) }, el("div", { class: "ph" }), el("span", { text: String(i) })));
  const renumber = () => [...grid.children].forEach((c, i) => { c.querySelector("span").textContent = String(i + 1); });
  sortable(grid, ".sort-card", () => $("#sheetBody"), { onMove: renumber });
  openSheet("Ordenar hojas", [
    el("p", { class: "muted", text: "Mantén apretada una hoja y arrástrala a donde quieras. En la compu, arrástrala con el mouse." }),
    grid,
    el("div", { class: "row end sort-actions" },
      el("button", { class: "btn ghost small", onclick: () => closeSheet() }, "Cancelar"),
      el("button", { class: "btn small", onclick: async () => {
        const order = [...grid.children].map(c => +c.dataset.old);
        closeSheet();
        if (order.every((v, i) => v === i)) return;
        const cur = R.viewer.currentPageNumber - 1;
        runPageOp("reorderPages", [order], order.indexOf(cur) + 1, "Hojas ordenadas");
      } }, "Guardar orden")),
  ]);
  // miniaturas de a poco
  for (const card of grid.children) {
    if (pdf !== R.pdf || !card.isConnected) break;
    try { const pg = await pdf.getPage(+card.dataset.old + 1); card.querySelector(".ph").replaceChildren(el("img", { src: await renderThumb(pg, 110), alt: "" })); } catch {}
  }
}

async function exportPdf(how, { name: nm = null, pages = null, compress = false, flatten = false, cmyk = false } = {}) {
  busy(true, "Preparando tu PDF…");
  try {
    R.dirty = true;
    let bytes = await currentBytes();
    const total = R.viewer?.pagesCount || 0;
    const partial = pages && !(pages[0] === 1 && pages[1] === total);
    if (partial) bytes = (await pageOp("extractPages", bytes, pages[0] - 1, pages[1] - 1)).bytes;
    bytes = await withVideoPosters(bytes, partial ? pages[0] : 1, partial ? pages[1] : Infinity);
    bytes = await withWatermark(bytes);
    if (flatten) {
      busy(true, "Dejando todo fijo en la hoja…");
      try { bytes = (await pageOp("flattenPdf", bytes)).bytes; } catch (e) { toast("No se pudo aplanar: " + e.message, 4000); }
    }
    if (compress) {
      busy(true, "Comprimiendo…");
      const before = bytes.length;
      try { bytes = (await pageOp("compressPdf", bytes)).bytes; } catch (e) { toast("No se pudo comprimir: " + e.message, 4000); }
      setTimeout(() => toast(sizeMsg(before, bytes.length), 4500), 300);
    }
    if (cmyk) bytes = await withCmyk(bytes);
    const name = safeName(nm || R.meta.name);
    const file = new File([bytes], name, { type: "application/pdf" });
    busy(false);
    if (how === "share" && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: R.meta.name }).catch(() => {});
    } else downloadBlob(file, name);
  } catch (e) { busy(false); toast("No se pudo exportar: " + e.message, 4000); }
}

/* controles de la marca de agua (en Exportar y en la herramienta de la biblioteca) */
/* ---------- marcas de agua propias: se crean, se editan y se eligen al exportar ---------- */
const WM_COLORS = ["#2F2A36", "#6B4D84", "#9A72B5", "#E06C5A", "#E3C157", "#6E9E6A", "#4F8DBF", "#a1887f", "#90a4ae", "#FFFFFF"];
const MARK_PLACES = [["centro", "Centro"], ["arriba", "Arriba"], ["abajo", "Abajo"], ["esquina", "Esquina"], ["mosaico", "Repetida"]];
const newMark = (o = {}) => ({ id: "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: "", kind: "texto", text: "", font: FONTS[0].name,
  color: "#6B4D84", img: null, angle: -35, size: 0.6, place: "centro", opacity: 0.18, ...o });
async function getMarks() {
  let marks = await store.getPref("wmMarks", null);
  if (!marks) { // pasa la marca que se usaba antes a la lista nueva
    const old = await store.getPref("watermark", null);
    marks = [];
    if (old && (old.text?.trim() || old.img)) {
      const m = newMark({ kind: old.kind === "imagen" ? "logo" : "texto", text: old.text || "", img: old.img ? await toPngBytes(old.img, old.imgType) : null,
        angle: old.kind === "imagen" || old.place !== "centro" ? 0 : -35, size: old.place === "centro" ? (old.kind === "imagen" ? 0.5 : 0.7) : 0.25,
        place: old.place === "abajo" ? "abajo" : "centro", opacity: old.opacity ?? 0.18 });
      marks.push(m);
      await store.setPref("watermark", { on: !!old.on, id: m.id });
    }
    await store.setPref("wmMarks", marks);
  }
  return marks;
}
const saveMarks = marks => store.setPref("wmMarks", marks);
const markName = m => m.name?.trim() || (m.kind === "logo" ? "Logo" : m.text.trim() || "Sin texto");
const markReady = m => m && (m.kind === "logo" ? !!m.img : !!m.text.trim());
async function toPngBytes(bytes, type) {
  if (type !== "jpg") return bytes;
  const bmp = await createImageBitmap(new Blob([bytes])), c = document.createElement("canvas");
  c.width = bmp.width; c.height = bmp.height; c.getContext("2d").drawImage(bmp, 0, 0);
  return new Uint8Array(await (await new Promise(r => c.toBlob(r, "image/png"))).arrayBuffer());
}
/** La marca dibujada (texto con su letra y color, o el logo), ya girada y recortada. */
const markImgCache = new Map();
async function markCanvas(m) {
  const key = JSON.stringify([m.kind, m.text, m.font, m.color, m.angle, m.img?.length, m.img?.[100], m.img?.[m.img.length - 9]]);
  if (markImgCache.has(key)) return markImgCache.get(key);
  let src;
  if (m.kind === "logo") {
    if (!m.img) return null;
    const bmp = await createImageBitmap(new Blob([m.img]));
    const k = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
    src = document.createElement("canvas"); src.width = Math.round(bmp.width * k); src.height = Math.round(bmp.height * k);
    src.getContext("2d").drawImage(bmp, 0, 0, src.width, src.height);
  } else {
    const t = m.text.trim(); if (!t) return null;
    const f = FONTS.find(x => x.name === m.font) || FONTS[0], css = f.css.replace("{s}", 200);
    await document.fonts.load(css, t).catch(() => {});
    src = document.createElement("canvas"); let g = src.getContext("2d"); g.font = css;
    const met = g.measureText(t), asc = met.actualBoundingBoxAscent || 160, desc = met.actualBoundingBoxDescent || 50;
    src.width = Math.ceil(met.width + 40); src.height = Math.ceil(asc + desc + 40);
    g = src.getContext("2d"); g.font = css; g.fillStyle = m.color; g.textBaseline = "alphabetic"; g.fillText(t, 20, 20 + asc);
  }
  const a = (m.angle || 0) * Math.PI / 180, cw = src.width, ch = src.height;
  const W = Math.ceil(Math.abs(cw * Math.cos(a)) + Math.abs(ch * Math.sin(a))), H = Math.ceil(Math.abs(cw * Math.sin(a)) + Math.abs(ch * Math.cos(a)));
  const out = document.createElement("canvas"); out.width = W; out.height = H;
  const g = out.getContext("2d"); g.translate(W / 2, H / 2); g.rotate(a); g.drawImage(src, -cw / 2, -ch / 2);
  markImgCache.set(key, out);
  return out;
}
/** Dónde va la marca en una hoja de w×h (con y hacia abajo); para el dibujo de muestra y para el PDF. */
function markRects(m, w, h, mw, mh) {
  const iw = w * m.size, ih = iw * mh / mw, pad = w * 0.04;
  if (m.place === "mosaico") {
    const out = [], sx = iw * 1.5, sy = Math.max(ih * 1.8, iw * 0.6);
    for (let y = -ih / 2, r = 0; y < h; y += sy, r++)
      for (let x = (r % 2 ? sx / 2 : 0) - iw / 2; x < w; x += sx) out.push([x, y, iw, ih]);
    return out;
  }
  const x = m.place === "esquina" ? w - iw - pad : (w - iw) / 2;
  const y = m.place === "arriba" ? pad : m.place === "centro" ? (h - ih) / 2 : h - ih - pad;
  return [[x, y, iw, ih]];
}
async function drawMarkPreview(cv, m) {
  const g = cv.getContext("2d"), w = cv.width, h = cv.height;
  g.clearRect(0, 0, w, h); g.fillStyle = "#fff"; g.fillRect(0, 0, w, h);
  g.fillStyle = "#e6e2ea"; for (let y = h * 0.12; y < h * 0.92; y += h * 0.045) g.fillRect(w * 0.1, y, w * 0.8, Math.max(1, h * 0.004));
  const img = await markCanvas(m); if (!img) return;
  g.globalAlpha = m.opacity;
  for (const [x, y, iw, ih] of markRects(m, w, h, img.width, img.height)) g.drawImage(img, x, y, iw, ih);
  g.globalAlpha = 1;
}
/** Crear o editar una marca. Al guardar vuelve a `back`. */
async function markEditor(mark, back) {
  const marks = await getMarks();
  const isNew = !marks.some(x => x.id === mark.id);
  const m = { ...mark };
  const cv = el("canvas", { class: "mark-preview", width: "420", height: "594" });
  const paint = () => { drawMarkPreview(cv, m); textBox.hidden = m.kind !== "texto"; logoBox.hidden = m.kind !== "logo"; };
  const seg = (k, opts) => el("div", { class: "seg" }, ...opts.map(([v, t]) => el("button", { "data-k": v, text: t, "aria-pressed": String(m[k] === v), onclick: e => {
    m[k] = v; e.currentTarget.parentElement.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.k === v))); paint(); } })));
  const chipsOf = (k, opts) => el("div", { class: "chips" }, ...opts.map(([v, t]) => el("button", { class: "chip", "data-k": v, text: t, "aria-pressed": String(m[k] === v), onclick: e => {
    m[k] = v; e.currentTarget.parentElement.querySelectorAll(".chip").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.k === v))); paint(); } })));
  const text = el("input", { type: "text", value: m.text, placeholder: "Tu nombre o tu marca", maxlength: "60" });
  text.oninput = () => { m.text = text.value; paint(); };
  const wmPick = f => { m.font = f.name; fonts.querySelectorAll(".chip").forEach(c => c.setAttribute("aria-pressed", String(c.dataset.k === f.name))); paint(); };
  const wmMk = f => el("button", { class: "chip", "data-k": f.name, "aria-pressed": String(f.name === m.font),
    style: `font:${f.css.replace("{s}", 17)}`, text: f.name, onclick: () => wmPick(f) });
  const fonts = el("div", { class: "chips font-chips" }, ...FONTS.map(wmMk), upFontChip(wmMk, wmPick));
  const dots = el("div", { class: "tag-colors" }, ...WM_COLORS.map(c => el("button", { class: "tag-color" + (c === m.color ? " on" : ""), style: `background:${c}`, "aria-label": "Color " + c, onclick: e => {
    m.color = c; dots.querySelectorAll(".tag-color").forEach(b => b.classList.toggle("on", b === e.currentTarget)); paint(); } })));
  const textBox = el("div", { class: "wm-box" }, text, fonts, dots);
  const logoBtn = el("button", { class: "btn ghost small", text: m.img ? "Cambiar logo" : "Subir logo (mejor PNG con fondo transparente)" });
  logoBtn.onclick = async () => {
    const f = await pickImageFile(); if (!f) return;
    const bmp = await createImageBitmap(f), c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height;
    c.getContext("2d").drawImage(bmp, 0, 0);
    m.img = new Uint8Array(await (await new Promise(r => c.toBlob(r, "image/png"))).arrayBuffer());
    logoBtn.textContent = "Cambiar logo"; paint();
  };
  const logoBox = el("div", { class: "wm-box" }, logoBtn);
  const slider = (label, k, min, max, step) => { const r = el("input", { type: "range", min, max, step, value: String(m[k]), "aria-label": label });
    r.oninput = () => { m[k] = +r.value; paint(); }; return el("label", { class: "size-row" }, label, r); };
  const name = el("input", { type: "text", value: m.name || "", placeholder: "Nombre (opcional)", maxlength: "40" });
  paint();
  openSheet(isNew ? "Nueva marca de agua" : "Editar marca de agua", [
    el("div", { class: "mark-stage" }, cv),
    seg("kind", [["texto", "Texto"], ["logo", "Logo"]]),
    textBox, logoBox,
    el("div", { class: "field" }, "Posición", chipsOf("place", MARK_PLACES)),
    slider("Tamaño", "size", "0.1", "0.95", "0.01"),
    slider("Giro", "angle", "-90", "90", "1"),
    slider("Intensidad", "opacity", "0.05", "0.8", "0.01"),
    el("label", { class: "field" }, "Nombre", name),
    el("div", { class: "row end" },
      isNew ? null : el("button", { class: "btn ghost small danger", onclick: oneTap(async () => {
        if (!await confirmBox(`¿Borrar "${markName(m)}"?`, "", "Borrar", true)) return markEditor(m, back);
        const list = (await getMarks()).filter(x => x.id !== m.id); await saveMarks(list); toast("Marca borrada"); back?.();
      }) }, "Borrar"),
      el("button", { class: "btn small", onclick: oneTap(async () => {
        if (!markReady(m)) { toast(m.kind === "logo" ? "Sube el logo" : "Escribe el texto"); return; }
        m.name = name.value.trim();
        const list = await getMarks(), k = list.findIndex(x => x.id === m.id);
        if (k >= 0) list[k] = m; else list.push(m);
        await saveMarks(list); toast("Marca guardada"); back?.(m);
      }) }, "Guardar")),
  ], null);
}
/** Las marcas guardadas como tarjetas para elegir una; `pick` = la elegida. */
async function markChooser(pickedId, onPick, reopen) {
  const marks = await getMarks();
  const box = el("div", { class: "mark-list" });
  for (const m of marks) {
    const cv = el("canvas", { width: "120", height: "170" }); drawMarkPreview(cv, m);
    box.append(el("div", { class: "mark-card" + (m.id === pickedId ? " on" : "") },
      el("button", { class: "mark-pick", "aria-label": "Usar " + markName(m), onclick: e => {
        box.querySelectorAll(".mark-card").forEach(c => c.classList.toggle("on", c === e.currentTarget.parentElement)); onPick(m.id); } }, cv, el("span", { text: markName(m) })),
      el("button", { class: "mark-edit", text: "Editar", onclick: () => markEditor(m, reopen) })));
  }
  box.append(el("button", { class: "mark-card mark-new", onclick: () => markEditor(newMark(), reopen) }, icon("i-plus"), el("span", { text: "Nueva marca" })));
  return box;
}
/* Mis marcas de agua (desde la biblioteca) */
async function marksSheet() {
  const list = await markChooser(null, () => {}, () => marksSheet());
  list.querySelectorAll(".mark-pick").forEach(b => { const ed = b.parentElement.querySelector(".mark-edit"); b.onclick = () => ed.click(); });
  openSheet("Mis marcas de agua", [
    el("p", { class: "muted", text: "Escribe tu marca o sube tu logo. Después la eliges al exportar." }),
    list,
    menuItem("i-file", "Ponerle una marca a un PDF", () => watermarkTool(), { sub: "Se descarga con la marca, sin sumarse a tu biblioteca" }),
  ]);
}
async function withWatermark(bytes, wm = R.wm) {
  if (!wm?.on) return bytes;
  const m = (await getMarks()).find(x => x.id === wm.id);
  if (!markReady(m)) return bytes;
  const cv = await markCanvas(m);
  const png = new Uint8Array(await (await new Promise(r => cv.toBlob(r, "image/png"))).arrayBuffer());
  return (await pageOp("addWatermark", bytes, { img: png, imgType: "png", opacity: m.opacity, place: m.place, scale: m.size })).bytes;
}
/* herramienta de la biblioteca: marca de agua a cualquier PDF, sin guardarlo en la app */
const mb = n => n < 1e6 ? Math.max(1, Math.round(n / 1024)) + " KB" : (n / 1048576).toFixed(1).replace(".", ",") + " MB";
const sizeMsg = (a, b) => b < a * 0.97 ? `Pasó de ${mb(a)} a ${mb(b)}` : `Ya estaba liviano: pesa ${mb(b)}`;
async function compressTool() {
  const f = await new Promise(res => {
    const i = el("input", { type: "file", accept: "application/pdf,.pdf" });
    i.addEventListener("change", () => res(i.files?.[0] || null), { once: true });
    i.addEventListener("cancel", () => res(null), { once: true });
    i.click();
  });
  if (!f) return;
  closeSheet(); busy(true, "Comprimiendo…");
  try {
    const src = new Uint8Array(await f.arrayBuffer()), before = src.length;
    const out = (await pageOp("compressPdf", src)).bytes;
    const name = f.name.replace(/\.pdf$/i, "") + " - liviano.pdf";
    busy(false); downloadBlob(new File([out], name, { type: "application/pdf" }), name);
    toast(sizeMsg(before, out.length), 4500);
  } catch (e) { busy(false); toast("No se pudo comprimir: " + e.message, 4000); }
}
/* Unir PDFs: eliges varios, los ordenas y se descargan en un solo PDF */
async function mergeTool(list = []) {
  const files = list.slice();
  const pick = () => new Promise(res => {
    const i = el("input", { type: "file", accept: "application/pdf,.pdf", multiple: true });
    i.addEventListener("change", () => res([...(i.files || [])]), { once: true });
    i.addEventListener("cancel", () => res([]), { once: true });
    i.click();
  });
  const box = el("div", { class: "pick-list" });
  const draw = () => box.replaceChildren(...files.map((f, k) => el("div", { class: "pick-row" },
    el("b", { class: "paper-order", text: String(k + 1) }), el("span", { text: f.name, style: "flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" }),
    el("button", { class: "icon-btn", "aria-label": "Subir", disabled: k === 0, onclick: () => { [files[k - 1], files[k]] = [files[k], files[k - 1]]; draw(); } }, icon("i-up")),
    el("button", { class: "icon-btn", "aria-label": "Quitar", onclick: () => { files.splice(k, 1); draw(); } }, icon("i-close")))));
  if (!files.length) { const got = await pick(); if (!got.length) return; files.push(...got); }
  draw();
  openSheet("Unir PDFs", [
    el("p", { class: "muted", text: "Se unen en este orden." }), box,
    el("div", { class: "row between" },
      el("button", { class: "btn ghost small", onclick: async () => { const more = await pick(); if (more.length) { files.push(...more); draw(); } } }, "Sumar otro PDF"),
      el("button", { class: "btn small", onclick: oneTap(async () => {
        if (files.length < 2) { toast("Elige al menos dos PDF"); return; }
        closeSheet(); busy(true, "Uniendo los PDF…");
        try {
          let acc = new Uint8Array(await files[0].arrayBuffer());
          let pages = (await pdfjsLib.getDocument({ ...DOC_OPTS, data: acc.slice() }).promise).numPages;
          for (const f of files.slice(1)) {
            const r = await pageOp("insertPdf", acc, new Uint8Array(await f.arrayBuffer()), pages - 1);
            acc = r.bytes; pages += r.count;
          }
          const name = files[0].name.replace(/\.pdf$/i, "") + " - unido.pdf";
          busy(false); downloadBlob(new File([acc], name, { type: "application/pdf" }), name);
          toast(`Listo: ${files.length} PDF en uno, ${pages} páginas`, 4000);
        } catch (e) { busy(false); toast("No se pudieron unir: " + e.message, 4000); }
      }) }, "Unir y descargar")),
  ]);
}
async function watermarkTool(file = null) {
  const f = file || await new Promise(res => {
    const i = el("input", { type: "file", accept: "application/pdf,.pdf" });
    i.addEventListener("change", () => res(i.files?.[0] || null), { once: true });
    i.addEventListener("cancel", () => res(null), { once: true });
    i.click();
  });
  if (!f) return;
  const saved = (await store.getPref("watermark", null)) || {};
  const marks = await getMarks();
  let id = marks.some(m => m.id === saved.id) ? saved.id : marks[0]?.id;
  const list = await markChooser(id, v => { id = v; }, () => watermarkTool(f));
  openSheet("Marca de agua", [
    el("p", { class: "muted small-hint", text: f.name }),
    list,
    el("div", { class: "row end" }, el("button", { class: "btn small", onclick: oneTap(async () => {
      if (!id) { toast("Crea una marca primero"); return; }
      closeSheet(); busy(true, "Poniendo la marca de agua…");
      try {
        await store.setPref("watermark", { on: !!saved.on, id });
        const out = await withWatermark(new Uint8Array(await f.arrayBuffer()), { on: true, id });
        const name = f.name.replace(/\.pdf$/i, "") + " - con marca.pdf";
        busy(false); downloadBlob(new File([out], name, { type: "application/pdf" }), name); toast("Listo, descargado");
      } catch (e) { busy(false); toast("No se pudo: " + e.message, 4000); }
    }) }, "Descargar con marca")),
  ]);
}
/* Exportar para imprimir: cada hoja se dibuja con todo lo escrito (a 220 ppp) y se arma el PDF:
   cuadernillo (dos por carilla, en orden de doblado) o imprenta (sangrado y marcas de corte). */
/* firma al pie de cada hoja impresa: la estrella y "Lin Papelería Digital", chiquita y centrada */
let brandStar = null;
/* la firma va solo en las hojas hechas en la app: los PDF de afuera y sus hojas no la llevan.
   Los cuadernos de antes no tienen la marca en las hojas: ahí la llevan todas si el cuaderno se armó en la app. */
async function linPages(bytes) {
  const info = (await pageOp("pageBoxes", bytes.slice())).info;
  const any = info.some(b => b.lin), legacy = !any && !!(R.meta?.coverMade || R.meta?.paper);
  return { info, has: i => any ? !!info[i - 1]?.lin : legacy };
}
async function brandFooter(g, W, H, s) {
  if (!brandStar) { brandStar = new Image(); brandStar.src = "icons/estrella_lin.svg"; }
  await brandStar.decode().catch(() => {});
  await document.fonts.load(`600 ${Math.round(9 * s)}px Fraunces`).catch(() => {});
  const txt = "Lin Papelería Digital", fs = 9 * s, star = 11 * s, gap = 3 * s, base = H - 13 * s;
  g.save();
  g.font = `600 ${fs}px Fraunces, Georgia, serif`;
  const tw = g.measureText(txt).width, x0 = (W - (star + gap + tw)) / 2;
  g.globalAlpha = 0.85;
  if (brandStar.naturalWidth) g.drawImage(brandStar, x0, base - star + 1.2 * s, star, star);
  g.fillStyle = "#8a7393"; g.textBaseline = "alphabetic";
  g.fillText(txt, x0 + star + gap, base);
  g.restore();
}
async function withCmyk(bytes) {
  busy(true, "Pasando a CMYK…");
  try { const { toCmyk } = await import("./cmyk.js"); return await toCmyk(bytes, t => { $("#busyText").textContent = t; }); }
  catch (e) { toast("No se pudo pasar a CMYK: " + e.message, 4000); return bytes; }
}
async function exportForPrint(mode, a, b, nm, bleedMm = 3, cmyk = false) {
  const DPI = 220, s = DPI / 72, BLEED = bleedMm * 72 / 25.4;
  busy(true, "Preparando para imprimir…");
  let task;
  try {
    R.dirty = true;
    const bytes = await currentBytes();
    const lp = await linPages(bytes), boxes = lp.info;
    task = pdfjsLib.getDocument({ ...DOC_OPTS, data: bytes });
    const pd = await task.promise, images = [];
    let size = null;
    for (let i = a; i <= b; i++) {
      $("#busyText").textContent = `Preparando la hoja ${i} de ${b}…`;
      const p = await pd.getPage(i), vp = p.getViewport({ scale: s });
      const c = document.createElement("canvas"); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
      const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
      await p.render({ canvasContext: g, canvas: c, viewport: vp, annotationMode: AnnotationMode.ENABLE_STORAGE, intent: "print" }).promise;
      const box = boxes[i - 1], [cx, cy, cw, ch] = box.crop;
      // la firma va al pie de la hoja (si trae sangrado, al pie del corte)
      if (!lp.has(i)) {}
      else if (mode === "imprenta" && box.trim) { const [tx, ty, tw] = box.trim; g.save(); g.translate((tx - cx) * s + (tw * s - c.width) / 2, 0); await brandFooter(g, c.width, (cy + ch - ty) * s, s); g.restore(); }
      else await brandFooter(g, c.width, c.height, s);
      let out = c, w = cw, h = ch, bl = 0;
      if (mode === "imprenta") {
        if (box.trim) { // el PDF trae sangrado: se corta en el TrimBox y se deja hasta el sangrado elegido
          const [tx, ty, tw, th] = box.trim;
          bl = Math.max(0, Math.min(BLEED, tx - cx, ty - cy, cx + cw - tx - tw, cy + ch - ty - th));
          w = tw; h = th;
          out = document.createElement("canvas"); out.width = Math.round((tw + 2 * bl) * s); out.height = Math.round((th + 2 * bl) * s);
          out.getContext("2d").drawImage(c, -(tx - bl - cx) * s, -(cy + ch - (ty + th + bl)) * s);
        } else { // sin sangrado: la hoja se agranda apenas para cubrir el sangrado elegido
          bl = BLEED;
          out = document.createElement("canvas"); out.width = Math.round((cw + 2 * bl) * s); out.height = Math.round((ch + 2 * bl) * s);
          const k = Math.max(out.width / c.width, out.height / c.height), og = out.getContext("2d");
          og.drawImage(c, (out.width - c.width * k) / 2, (out.height - c.height * k) / 2, c.width * k, c.height * k);
        }
      } else if (size && (Math.abs(size[0] - w) > 2 || Math.abs(size[1] - h) > 2)) {
        // cuadernillo: todas las hojas del tamaño de la primera
        out = document.createElement("canvas"); out.width = Math.round(size[0] * s); out.height = Math.round(size[1] * s);
        const og = out.getContext("2d"); og.fillStyle = "#fff"; og.fillRect(0, 0, out.width, out.height);
        const k = Math.min(out.width / c.width, out.height / c.height);
        og.drawImage(c, (out.width - c.width * k) / 2, (out.height - c.height * k) / 2, c.width * k, c.height * k);
        [w, h] = size;
      }
      if (!size) size = [w, h];
      const blob = await new Promise(r => out.toBlob(r, "image/jpeg", 0.92));
      images.push({ jpg: new Uint8Array(await blob.arrayBuffer()), w, h, b: bl });
    }
    $("#busyText").textContent = "Armando el PDF…";
    const res = mode === "cuadernillo" ? await pageOp("imposeBooklet", images, !!R.meta?.backMade && b === R.viewer.pagesCount) : await pageOp("imposePrinter", images);
    const fname = safeName(nm + (mode === "cuadernillo" ? " - cuadernillo" : " - imprenta"));
    const outBytes = cmyk ? await withCmyk(res.bytes) : res.bytes;
    busy(false);
    downloadBlob(new File([outBytes], fname, { type: "application/pdf" }), fname);
    toast(mode === "cuadernillo" ? `Listo: ${res.count} hoja${res.count === 1 ? "" : "s"} para imprimir doble faz (girando por el lado corto)` : "Listo, con sangrado y marcas de corte", 5000);
  } catch (e) { busy(false); console.error(e); toast("No se pudo: " + e.message, 4000); }
  finally { task?.destroy(); }
}

/* ---------- pantalla vertical u horizontal ----------
   Cada cuaderno puede trabar la pantalla (sirve sobre todo para Revista o libro, que se lee mejor
   acostado). En la app del celu lo hace Android; en el navegador, solo si deja (Chrome pide
   pantalla completa para trabar). */
const ORIENTS = [["", "Girar sola"], ["portrait", "Vertical"], ["landscape", "Horizontal"]];
const nativeOrient = () => (globalThis.Capacitor?.isNativePlatform?.() && globalThis.Capacitor.Plugins?.ScreenOrientation) || null;
let fsForOrient = false, curOrient = "";
/* qué orientación toca: horizontal en Revista o libro si está prendida esa opción; si no, la del cuaderno */
// la biblioteca va siempre parada en la app del celu (en una tablet o en el navegador, como esté)
const libraryOrient = () => R.libVertical && nativeOrient() ? "portrait" : "";
function applyOrientation(meta = R.meta, view = R.view, quiet = false) {
  const want = !meta ? libraryOrient() : (R.girarRevista && view?.spread === 2) ? "landscape" : (meta.orient || "");
  if (want === curOrient) return;
  curOrient = want;
  lockOrientation(want, quiet);
}
async function lockOrientation(o, quiet = false) {
  const n = nativeOrient();
  try {
    if (n) { if (o) await n.lock({ orientation: o }); else await n.unlock(); return true; }
    if (!o) {
      try { screen.orientation?.unlock?.(); } catch {}
      if (fsForOrient && document.fullscreenElement) await document.exitFullscreen().catch(() => {});
      fsForOrient = false; return true;
    }
    if (!screen.orientation?.lock) throw 0;
    try { await screen.orientation.lock(o); }
    catch {
      if (document.fullscreenElement || !document.documentElement.requestFullscreen) throw 0;
      await document.documentElement.requestFullscreen({ navigationUI: "hide" }); fsForOrient = true;
      await screen.orientation.lock(o);
    }
    return true;
  } catch {
    if (matchMedia("(pointer:coarse)").matches && !quiet) toast(o === "landscape" ? "Gira el celu para leerlo acostado" : "Gira el celu para leerlo parado", 3500);
    return false;
  }
}
function orientSheet(meta = R.meta) {
  if (!meta) return;
  const cur = meta.orient || "";
  const chk = el("input", { type: "checkbox" }); chk.checked = !!R.girarRevista;
  chk.onchange = async () => { R.girarRevista = chk.checked; await store.setPref("girarRevista", chk.checked); applyOrientation(); };
  openSheet("Pantalla", [
    el("p", { class: "muted", text: "Cómo se ve este cuaderno." }),
    el("div", { class: "chips" }, ...ORIENTS.map(([k, t]) => el("button", { class: "chip", "data-k": k, text: t, "aria-pressed": String(k === cur),
      onclick: async () => {
        closeSheet();
        meta.orient = k || undefined; await store.putDoc(meta);
        if (R.meta?.id === meta.id) { R.meta.orient = meta.orient; applyOrientation(); }
      } }))),
    el("label", { class: "check-row" }, chk, el("span", { text: "Girar a horizontal en Revista o libro" })),
  ]);
}

/* ---------- letra al tipear ----------
   La letra elegida se mete en el PDF del cuaderno: lo que se tipea en sus campos sale con esa letra
   en la app, al descargarlo y en otros lectores. */
function typeFontSheet() {
  if (!R.viewer) return;
  const fileIn = el("input", { type: "file", accept: ".ttf,.otf,.woff,font/ttf,font/otf,font/woff", hidden: true });
  const chips = el("div", { class: "chips font-chips" });
  const paint = () => {
    const cur = R.meta.typeFont || "";
    chips.replaceChildren(...typeFonts().map(f => el("button", { class: "chip", "data-k": f.key, "aria-pressed": String(f.key === cur),
      style: f.family ? `font-family:"${f.family}";font-weight:${f.weight || 400};font-size:17px` : "",
      onclick: e => {
        if (f.mine && e.target.closest(".chip-x")) { forgetFont(f); return; }
        if (f.key !== cur) chooseTypeFont(f.key);
      } }, el("span", { text: f.name }), ...(f.mine ? [el("span", { class: "chip-x", role: "button", "aria-label": "Quitar " + f.name, text: "✕" })] : []))));
  };
  async function forgetFont(f) {
    if (!await confirmBox(`¿Borrar la letra "${f.name}"?`, "Lo que ya escribiste con ella queda como está. La puedes volver a poner desde Mis letras.", "Borrar", true)) { typeFontSheet(); return; }
    const i = myFonts().findIndex(x => x.id === f.id), gone = await removeMyFont(f.id); if (gone) lastFont = { f: gone, i };
    typeFontSheet();
  }
  fileIn.onchange = async () => {
    const file = fileIn.files?.[0]; fileIn.value = ""; if (!file) return;
    try { const key = await addMyFont(file); paint(); chooseTypeFont(key); }
    catch (e) { toast("No se pudo: " + e.message, 4000); }
  };
  paint();
  openSheet("Letra al tipear", [
    el("p", { class: "muted", text: "Lo que escribas en los campos de este cuaderno sale con esta letra." }),
    chips,
    el("div", { class: "row" }, el("button", { class: "btn ghost small", onclick: () => fileIn.click() }, icon("i-plus"), "Subir una letra tuya"),
      el("button", { class: "btn ghost small", onclick: () => myFontsSheet({ back: typeFontSheet }) }, "Mis letras")),
    el("p", { class: "muted small-hint", text: "Archivos .ttf, .otf o .woff." }),
    fileIn,
  ]);
}
async function chooseTypeFont(key) {
  closeSheet();
  busy(true, "Poniendo la letra…");
  let bytes = null;
  try { bytes = key ? await typeFontBytes(key) : null; }
  catch (e) { busy(false); toast("No se pudo leer la letra: " + e.message, 4000); return; }
  busy(false);
  R.meta.typeFont = key || undefined;
  await runPageOp("setFieldFont", [bytes, key || ""], R.viewer.currentPageNumber,
    res => res.count ? (key ? "Listo: se tipea con " + typeFont(key).name : "Volvió la letra del PDF") : "Este cuaderno no tiene campos para tipear");
  applyTypeFontCss();
  await redrawTypedText();
}
/* lo que ya estaba escrito se vuelve a dibujar en el PDF con la letra nueva (PDF.js solo dibuja de
   nuevo los campos que cambiaron: se marcan todos los que tienen algo escrito) */
async function redrawTypedText() {
  const pdf = R.pdf; if (!pdf) return;
  let n = 0;
  for (let i = 1; i <= pdf.numPages; i++) {
    const anns = await (await pdf.getPage(i)).getAnnotations().catch(() => []);
    for (const a of anns) if (a.fieldType === "Tx" && typeof a.fieldValue === "string" && a.fieldValue) {
      const cur = pdf.annotationStorage.getRawValue(a.id);
      pdf.annotationStorage.setValue(a.id, { value: cur?.value ?? a.fieldValue, rotation: a.rotation || 0 }); n++;
    }
  }
  if (n && pdf === R.pdf) { R.dirty = true; await saveNow(); }
}

/* ---------- imprimir ---------- */
function printDialog() {
  if (!R.viewer) return;
  const n = R.viewer.currentPageNumber, total = R.viewer.pagesCount;
  const from = el("input", { type: "number", value: n, min: 1, max: total, inputmode: "numeric" });
  const to = el("input", { type: "number", value: n, min: 1, max: total, inputmode: "numeric" });
  openSheet("Imprimir", [
    el("p", { class: "muted", text: "Elige qué páginas imprimir (hasta 60 por vez). Se imprime con todo lo que escribiste." }),
    el("div", { class: "row" }, el("label", { class: "field", style: "flex:1" }, "Desde", from), el("label", { class: "field", style: "flex:1" }, "Hasta", to)),
    el("div", { class: "row end" }, el("button", { class: "btn small", onclick: () => {
      let a = Math.max(1, Math.min(total, parseInt(from.value) || n)), b = Math.max(a, Math.min(total, parseInt(to.value) || a));
      if (b - a >= 60) b = a + 59;
      closeSheet(); doPrint(a, b);
    } }, "Imprimir")),
  ]);
}
async function doPrint(a, b) {
  busy(true, "Preparando la impresión…");
  const area = $("#printArea"); area.replaceChildren();
  let pd, task;
  try {
    R.dirty = true;
    const bytes = await currentBytes();
    const lp = await linPages(bytes);
    task = pdfjsLib.getDocument({ ...DOC_OPTS, data: bytes });
    pd = await task.promise;
    for (let i = a; i <= b; i++) {
      $("#busyText").textContent = `Preparando página ${i} de ${b}…`;
      const p = await pd.getPage(i);
      const vp = p.getViewport({ scale: 150 / 72 });
      const c = document.createElement("canvas"); c.width = vp.width; c.height = vp.height;
      const ctx = c.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
      await p.render({ canvasContext: ctx, canvas: c, viewport: vp, annotationMode: AnnotationMode.ENABLE_STORAGE, intent: "print" }).promise;
      if (lp.has(i)) await brandFooter(ctx, c.width, c.height, 150 / 72);
      const blob = await new Promise(r => c.toBlob(r, "image/jpeg", 0.92));
      area.append(el("img", { src: URL.createObjectURL(blob), alt: "" }));
    }
    busy(false);
    await Promise.all([...area.querySelectorAll("img")].map(i => i.decode().catch(() => {})));
    window.print();
  } catch (e) { busy(false); toast("No se pudo imprimir: " + e.message, 4000); }
  finally {
    task?.destroy();
    setTimeout(() => { area.querySelectorAll("img").forEach(i => URL.revokeObjectURL(i.src)); area.replaceChildren(); }, 60000);
  }
}

/* =========================================================
   INICIO
   ========================================================= */
(async () => {
  const theme = await store.getPref("theme", null);
  if (theme) document.documentElement.dataset.theme = theme;
  applyAccent(await store.getPref("accent", null));
  R.recentColors = await store.getPref("recentColors", []);
  R.hintsSeen = await store.getPref("hintsSeen", {});
  R.girarRevista = !!(await store.getPref("girarRevista", false));
  R.libVertical = !!(await store.getPref("libVertical", false));
  await loadMyFonts().catch(e => console.warn(e));
  await renderLibrary();
  applyOrientation(null);
  // PDF abiertos desde Windows (doble clic o "Abrir con" cuando el Cuaderno está instalado)
  if ("launchQueue" in window) {
    window.launchQueue.setConsumer(async params => {
      if (!params.files?.length) return;
      const files = await Promise.all(params.files.map(h => h.getFile()));
      openExternal(files);
    });
  }
  // PDF abiertos con doble clic en la app de Windows
  if (window.cuadernoPC) {
    window.cuadernoPC.alAbrirPdf(f => openExternal([new File([f.data], f.name, { type: "application/pdf" })]));
    window.cuadernoPC.listo();
  }
  // PDF abiertos desde otra app del celu ("Abrir con" o "Compartir"), en la app de Android
  if (window.Capacitor?.isNativePlatform?.()) { addEventListener("abrirpdf", () => checkNativeOpen()); checkNativeOpen(); }
  // en la app de Android los links se abren en una pestaña adentro de la app (como en Acrobat)
  const inApp = window.Capacitor?.isNativePlatform?.() && window.Capacitor.Plugins?.Browser;
  if (inApp) {
    const openIn = url => window.Capacitor.Plugins.Browser.open({ url, toolbarColor: "#FAF6F2" });
    const ext = u => /^https?:/i.test(u) && !u.startsWith(location.origin);
    document.addEventListener("click", e => {
      const a = e.target.closest?.("a[href]"); if (!a || !ext(a.href)) return;
      e.preventDefault(); e.stopPropagation(); openIn(a.href);
    }, true);
    const wopen = window.open.bind(window);
    window.open = (u, ...rest) => { const url = String(u || ""); if (ext(url)) { openIn(url); return null; } return wopen(u, ...rest); };
  }
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
  const params = new URLSearchParams(location.search);
  const seccion = params.get("seccion");
  if (seccion) {
    // se usa una sola vez: si recarga la página no vuelve a saltar
    params.delete("seccion");
    history.replaceState(history.state, "", location.pathname + (params.toString() ? "?" + params : "") + location.hash);
    return goToSection(seccion);
  }
  // Pruebas: ?abrir=<id>
  const q = params.get("abrir");
  if (q) openDoc(q);
})();

/* =========================================================
   IR A UNA SECCIÓN (enlace desde la app web: ?seccion=Mi Energía)
   ========================================================= */
async function goToSection(name) {
  R.pendingSeccion = name;
  const docs = await store.listDocs();
  if (!docs.length) {
    openSheet("Primero carga tu agenda", [
      el("p", { text: `La app quiere abrirte «${name}», pero todavía no cargaste tu agenda en el Cuaderno.` }),
      el("p", { class: "muted", text: "Elige el PDF de tu agenda (el que te llegó por Drive) y te llevo directo a esa sección." }),
      el("div", { class: "row end" },
        el("button", { class: "btn ghost small", onclick: () => { R.pendingSeccion = null; closeSheet(); } }, "Ahora no"),
        el("button", { class: "btn small", onclick: () => { closeSheet(); $("#importInput").click(); } }, "Cargar mi agenda")),
    ], () => {});
    return;
  }
  // el cuaderno abierto más recientemente que tenga esa sección
  const match = docs.find(d => hasSection(d.secciones, name));
  if (match) return openDoc(match.id);
  const unknown = docs.filter(d => !d.secciones);
  if (docs.length === 1 && unknown.length === 1) return openDoc(docs[0].id);
  let chosen = false;
  openSheet("¿Dónde está tu agenda?", [
    el("p", { text: `Elige el cuaderno donde quieres abrir «${name}».` }),
    ...docs.map(d => menuItem("i-book", d.name, () => { chosen = true; openDoc(d.id); }, { sub: `${d.pages || "?"} páginas` })),
    menuItem("i-addpage", "Cargar mi agenda", () => { chosen = true; $("#importInput").click(); }, { sub: "Si todavía no está en el Cuaderno" }),
  ], () => { if (!chosen) R.pendingSeccion = null; });
}

async function jumpToSection(name) {
  R.pendingSeccion = null;
  const n = await findSectionPage(R.pdf, name);
  if (!n) { toast(`Este cuaderno no tiene «${name}». Puede que esa sección venga en otra versión de la agenda.`, 5000); return; }
  if (R.viewer?.pagesCount) R.viewer.currentPageNumber = n; else R.jumpPage = n;
  toast(`Abrí «${name}» en tu agenda`);
}

// para pruebas y depuración
window.__cuaderno = { R, store, importFiles, openDoc, closeReader, saveNow, runPageOp, setTool, pageOp, exportPdf, pagesGridSheet, qrRead, zoomBoxToggle, turnPage, linkSheet, shareOrDownload };


/* ---------- deshacer y rehacer (campos, casillas, lápiz, notas, imágenes) ---------- */
const H = { undo: [], redo: [], busy: false };
function histReset() { H.undo = []; H.redo = []; updHist(); }
function updHist() { $("#undoBtn").disabled = !H.undo.length; $("#redoBtn").disabled = !H.redo.length; }
function pushHist(e) { H.undo.push(e); if (H.undo.length > 300) H.undo.shift(); H.redo = []; updHist(); }
const FIELD_SEL = ".annotationLayer :is(input,textarea,select)[data-element-id]";
container.addEventListener("focusin", e => {
  const t = e.target;
  if (t.matches?.(FIELD_SEL) && t.type !== "checkbox" && t.type !== "radio") { t._antes = t.value; if (t.name) { R.lastField = t; syncFieldSize(); } }
}, true);
/* ---------- tamaño de letra del campo en el que escribes ---------- */
const RULED = t => /^(hoja_|renglones_)/.test(t?.name || "");
function fieldPx(t) {
  const m = (t.style.fontSize || "").match(/calc\(\s*([\d.]+)px/) || [null, parseFloat(getComputedStyle(t).fontSize) / (R.viewer?.currentScale || 1) / (96 / 72)];
  return Math.round(+m[1] * 10) / 10 || 11;
}
function fieldLineHeight(t, px) {
  // en las hojas con renglones el texto va siempre sobre las líneas: si la letra es grande, salta de a dos renglones
  if (!RULED(t)) return;
  const k = Math.max(1, Math.ceil(px * 1.3 / 18 - 0.05)), lh = 18 * k;
  t.style.setProperty("line-height", `calc(${lh}px * var(--total-scale-factor))`, "important");
  // que la letra apoye sobre la línea de abajo de su renglón, como con el tamaño normal
  const pad = Math.max(0, lh / 2 - 0.3 * px - 5);
  t.style.setProperty("padding-top", `calc(${pad.toFixed(1)}px * var(--total-scale-factor))`, "important");
}
function syncFieldSize() {
  const t = R.lastField, r = $("#fieldSize"); if (!r || !t?.isConnected) return;
  r.value = String(fieldPx(t)); $("#fieldSizeVal").textContent = Math.round(fieldPx(t)) + "";
}
function fieldMax(t) {
  // un campo de una sola línea no puede tener letra más alta que el renglón
  if (t.tagName !== "INPUT") return 36;
  const k = (R.viewer?.currentScale || 1) * 96 / 72;
  return Math.max(6, Math.floor((t.clientHeight / k - 2) / 1.35));
}
function previewFieldSize(px) {
  const t = R.lastField; if (!t?.isConnected) { toast("Primero toca el campo donde escribes"); return false; }
  const mx = fieldMax(t);
  if (px > mx) { px = mx; $("#fieldSize").value = String(mx); toast("En este renglón entra hasta " + mx, 2000); }
  t.style.fontSize = `calc(${px}px * var(--total-scale-factor))`; fieldLineHeight(t, px);
  $("#fieldSizeVal").textContent = Math.round(px) + ""; return true;
}
async function commitFieldSize(px) {
  const t = R.lastField; if (!t?.isConnected || !t.name) return;
  px = Math.min(px, fieldMax(t));
  const name = t.name, page = +t.closest(".page")?.dataset.pageNumber || R.viewer.currentPageNumber;
  R.meta.fieldLH = { ...(R.meta.fieldLH || {}), [name]: px };
  await runPageOp("setFieldSize", [[name], px], page, res => res.count ? "Listo, la letra de ese campo quedó en " + Math.round(px) : "No pude cambiar ese campo");
  R.lastField = container.querySelector(`.annotationLayer [name="${CSS.escape(name)}"]`) || null;
}
/* al dibujar los campos, los que tienen letra grande en hojas con renglones saltan de a dos renglones */
function fixFieldLines(pv) {
  const sizes = R.meta?.fieldLH; if (!sizes) return;
  for (const t of pv?.div?.querySelectorAll(".annotationLayer textarea[name]") || []) if (sizes[t.name]) fieldLineHeight(t, sizes[t.name]);
}
/* si lo que escribes no entra en un renglón de una sola línea, la palabra pasa al campo de abajo */
container.addEventListener("input", e => {
  const t = e.target;
  if (!t.matches?.(FIELD_SEL) || t.tagName !== "INPUT" || t.type !== "text" || H.busy) return;
  if (t.scrollWidth <= t.clientWidth + 1 || !/\s\S+$/.test(t.value)) return;
  const pg = t.closest(".page"), r = t.getBoundingClientRect();
  const below = [...pg.querySelectorAll(".annotationLayer input[type=text][data-element-id]")].map(n => [n, n.getBoundingClientRect()])
    .filter(([n, q]) => n !== t && q.top > r.top + r.height * 0.5 && q.top < r.bottom + r.height * 2.5 && q.left < r.right && q.right > r.left)
    .sort((a, b) => a[1].top - b[1].top || Math.abs(a[1].left - r.left) - Math.abs(b[1].left - r.left))[0];
  if (!below || below[0].value) return;
  const m = t.value.match(/^(.*\S)\s+(\S+)$/); if (!m) return;
  const next = below[0];
  t.value = m[1]; t.dispatchEvent(new Event("input", { bubbles: false }));
  next.value = m[2]; next.dispatchEvent(new Event("input", { bubbles: false }));
  next.focus(); next.setSelectionRange(next.value.length, next.value.length);
}, true);
function commitText(t) {
  if (H.busy || t._antes === undefined || t.value === t._antes) return;
  pushHist({ k: "f", id: t.dataset.elementId, page: R.viewer?.currentPageNumber, before: t._antes, after: t.value });
  t._antes = t.value;
}
container.addEventListener("focusout", e => { if (e.target.matches?.(FIELD_SEL)) commitText(e.target); }, true);
container.addEventListener("change", e => {
  const t = e.target;
  if (!t.matches?.(FIELD_SEL) || H.busy) return;
  if (t.type === "checkbox") pushHist({ k: "f", id: t.dataset.elementId, page: R.viewer?.currentPageNumber, before: !t.checked, after: t.checked, check: true });
  else commitText(t);
}, true);
function setField(entry, v) {
  R.pdf?.annotationStorage.setValue(entry.id, { value: v });
  const el = container.querySelector(`[data-element-id="${entry.id}"]`);
  if (el) {
    if (entry.check) { el.checked = v; el.dispatchEvent(new Event("change", { bubbles: true })); }
    else { el.value = v; el._antes = v; el.dispatchEvent(new Event("input", { bubbles: true })); }
  } else if (entry.page && R.viewer) R.viewer.currentPageNumber = entry.page;
}
function histStep(isUndo) {
  const a = document.activeElement;
  if (a?.matches?.(FIELD_SEL)) commitText(a);
  const from = isUndo ? H.undo : H.redo, to = isUndo ? H.redo : H.undo;
  const e = from.pop(); if (!e) return;
  H.busy = true;
  try {
    if (e.k === "ed") { for (let i = 0; i < (e.n || 1); i++) isUndo ? R.ui?.undo() : R.ui?.redo(); if (R.tool !== "type") try { R.ui?.unselectAll?.(); } catch {} }
    else setField(e, isUndo ? e.before : e.after);
  } finally { H.busy = false; }
  to.push(e); updHist(); markDirty();
}
window.addEventListener("keydown", e => {
  if ($("#reader").hidden || !(e.ctrlKey || e.metaKey) || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k !== "z" && k !== "y") return;
  if (e.target.matches?.(FIELD_SEL)) commitText(e.target);
  else if (e.target.closest?.("input,textarea,[contenteditable]")) return;
  e.preventDefault(); e.stopPropagation();
  histStep(k === "z" && !e.shiftKey);
}, true);
