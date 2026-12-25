// Campos Todo en Uno · campos para tipear, casillas, fotos y links en tus PDF. Sin IA.
import * as pdfjsLib from "../vendor/pdfjs/pdf.min.mjs";
import { leerModelo, nuevoId } from "./leer.js";
import { guardarPDF, normalizarURL } from "./guardar.js";
import { revisar, nombreLibre, base as baseNombre } from "./revisar.js";
import { FORMAS, SIMBOLOS, FORMAS_FOTO, svgCasilla, svgFoto, simboloDe, teclaDe } from "./formas.js";
import * as datos from "./datos.js";
import { NATIVO, guardarArchivo } from "./nativo.js";

const BASE = new URL("../", import.meta.url).href;
pdfjsLib.GlobalWorkerOptions.workerSrc = BASE + "vendor/pdfjs/pdf.worker.min.mjs";
const OPC_PDF = { cMapUrl: BASE + "vendor/pdfjs/cmaps/", cMapPacked: true, standardFontDataUrl: BASE + "vendor/pdfjs/standard_fonts/", wasmUrl: BASE + "vendor/pdfjs/wasm/", isEvalSupported: false, enableXfa: false };

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const app = $("#app");
const MM = 72 / 25.4;
const ancho = (r) => r[2] - r[0], alto = (r) => r[3] - r[1];

const HERRAMIENTAS = [
  { id: "elegir", nombre: "Elegir", ico: '<path d="M6 3l12 9-5.5 1L16 20l-2.5 1-2.6-6.6L6 18z"/>' },
  { id: "texto", nombre: "Texto", ico: '<rect x="3" y="7" width="18" height="10" rx="2"/><path d="M7 10v4M6 10h2"/>' },
  { id: "casilla", nombre: "Casilla", ico: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 12.5l2.5 2.5L16 9"/>' },
  { id: "opcion", nombre: "Opción", ico: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5" fill="currentColor"/>' },
  { id: "lista", nombre: "Lista", ico: '<rect x="3" y="7" width="18" height="10" rx="2"/><path d="M15 11l2 2 2-2"/>' },
  { id: "foto", nombre: "Foto", ico: '<rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-8 8"/>' },
  { id: "link", nombre: "Link", ico: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>' },
];
const svgIco = (p, cls = "") => `<svg viewBox="0 0 24 24" class="${cls}" aria-hidden="true">${p}</svg>`;
const NOMBRE_TIPO = { texto: "Texto", casilla: "Casilla", opcion: "Opción", lista: "Lista", foto: "Foto", link: "Link", otro: "Otro campo" };
const TAM_NUEVO = { texto: [150, 20], casilla: [14, 14], opcion: [14, 14], lista: [120, 20], foto: [100, 100], link: [120, 20] };
const COLORES = ["#2F2A36", "#6B4D84", "#9A72B5", "#D9768F", "#E8A33D", "#5E8C61", "#4F86A8", "#B5473A", "#FFFFFF"];

const E = {
  m: null, id: null, pdf: null, escala: 1, zoom: 1, herr: "elegir", sel: null, deshacer: [], rehacer: [], ultimo: null,
  probar: false, prueba: {}, fotos: {}, verRevision: null, simbolosAbiertos: false,
};

/* ---------- avisos y ventanas ---------- */
let tAviso;
function aviso(t, accion) {
  const a = $("#aviso");
  a.innerHTML = esc(t) + (accion ? ` <button class="aviso-b">${esc(accion.texto)}</button>` : "");
  if (accion) a.querySelector("button").onclick = () => { a.classList.add("oculto"); accion.fn(); };
  a.classList.remove("oculto"); clearTimeout(tAviso); tAviso = setTimeout(() => a.classList.add("oculto"), accion ? 5000 : 2600);
}
function ventana(html, clase = "") { const v = $("#ventana"); v.className = "ventana " + clase; v.innerHTML = html; $("#velo").classList.remove("oculto"); return v; }
function cerrarVentana() { $("#velo").classList.add("oculto"); $("#ventana").innerHTML = ""; }
$("#velo").addEventListener("click", (e) => { if (e.target.id === "velo") cerrarVentana(); });

/* ---------- navegación ---------- */
window.addEventListener("hashchange", mostrar);
async function mostrar() {
  cerrarVentana();
  const p = location.hash.replace(/^#\/?/, "").split("/");
  try {
    if (p[0] === "editar" && p[1]) {
      if (E.id !== p[1] || !E.m) await abrirTrabajo(p[1]);
      if (E.m) pEditor(); else location.replace("#/");
    } else { await soltarPDF(); await pInicio(); }
  } catch (err) { console.error(err); aviso(err.message || "Algo salió mal"); }
}

/* ---------- inicio ---------- */
async function pInicio() {
  const recientes = await datos.lista().catch(() => []);
  app.innerHTML = `<section class="pantalla inicio">
    <header class="inicio-cab"><img src="icons/icono-192.png" alt=""><div><h1>Campos Todo en Uno</h1><div class="mano">Lin Papelería Digital</div></div></header>
    <button class="abrir" id="abrir"><span>${svgIco('<path d="M12 4v12M6 10l6-6 6 6"/><path d="M4 20h16"/>')}</span><b>Abrir un PDF</b><small>O soltalo acá</small></button>
    <div class="que">
      <div class="que-i rosa">${svgIco('<rect x="3" y="7" width="18" height="10" rx="2"/><path d="M7 10v4"/>')}<b>Poner campos</b><small>Texto, casillas, listas y fotos</small></div>
      <div class="que-i salvia">${svgIco('<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L4 17l3 3 5.3-5.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.5-.5-.5-2.5z"/>')}<b>Arreglar</b><small>Los campos que no andan</small></div>
      <div class="que-i celeste">${svgIco('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>')}<b>Links</b><small>A una web o a otra hoja</small></div>
    </div>
    ${recientes.length ? `<h2>Seguir con</h2><div class="recientes">${recientes.map((r) => `<div class="reciente"><button class="reciente-b" data-id="${r.id}"><b>${esc(r.nombre)}</b><small>${r.hojas} ${r.hojas === 1 ? "hoja" : "hojas"} · ${r.campos} ${r.campos === 1 ? "campo" : "campos"} · ${cuando(r.cambiado)}</small></button><button class="ico" data-borrar="${r.id}" title="Sacar de la lista">✕</button></div>`).join("")}</div>` : ""}
    <p class="nota">Todo queda en tu aparato. El PDF original no se toca: al guardar se baja uno nuevo.</p>
    <button class="link-ayuda" id="ayuda">¿Cómo se usa?</button>
  </section>`;
  $("#abrir").onclick = elegirPDF;
  $("#ayuda").onclick = ayuda;
  $$("[data-id]").forEach((b) => (b.onclick = () => { location.hash = "#/editar/" + b.dataset.id; }));
  $$("[data-borrar]").forEach((b) => (b.onclick = async () => {
    const id = b.dataset.borrar, t = await datos.traer(id);
    await datos.borrar(id); pInicio();
    if (t) aviso("Sacado de la lista", { texto: "Deshacer", fn: async () => { await datos.guardarPDF(id, t.bytes); delete t.bytes; await datos.guardar(t); pInicio(); } });
  }));
}
function ayuda() {
  const paso = (ico, t, d) => `<div class="paso">${svgIco(ico)}<div><b>${t}</b><small>${d}</small></div></div>`;
  const v = ventana(`<div class="ventana-cab"><b>¿Cómo se usa?</b><button class="ico" id="cx">✕</button></div>
    ${paso(HERRAMIENTAS[2].ico, "Elegí qué poner", "Abajo: texto, casilla, opción, lista, foto o link.")}
    ${paso('<path d="M5 5h6v6H5z"/><path d="M13 13l6 6M19 13v6h-6"/>', "Tocá o arrastrá en la hoja", "Tocar pone uno de tamaño común. Arrastrar lo dibuja.")}
    ${paso('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>', "Tocalo para cambiarlo", "Forma, color, letra, nombre. Repetir arma una checklist.")}
    ${paso('<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L4 17l3 3 5.3-5.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.5-.5-.5-2.5z"/>', "Revisar", "Encuentra y arregla los campos y links que no andan.")}
    ${paso('<path d="M8 5l11 7-11 7z"/>', "Probar", "Escribí y marcá como en un lector, sin cambiar nada.")}
    ${paso('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>', "Deshacer", "Todo se puede deshacer o borrar.")}`);
  $("#cx").onclick = cerrarVentana;
}
const cuando = (t) => {
  const d = (Date.now() - t) / 60000;
  if (d < 2) return "recién"; if (d < 60) return `hace ${Math.round(d)} min`; if (d < 1440) return `hace ${Math.round(d / 60)} h`;
  return new Date(t).toLocaleDateString("es-AR", { day: "numeric", month: "short" });
};
function elegirPDF() {
  const i = document.createElement("input"); i.type = "file"; i.accept = "application/pdf,.pdf";
  i.onchange = () => i.files[0] && abrirArchivo(i.files[0]); i.click();
}
document.addEventListener("dragover", (e) => { if ([...(e.dataTransfer?.items || [])].some((x) => x.kind === "file")) { e.preventDefault(); document.body.classList.add("soltando"); } });
document.addEventListener("dragleave", (e) => { if (!e.relatedTarget) document.body.classList.remove("soltando"); });
document.addEventListener("drop", (e) => {
  document.body.classList.remove("soltando");
  const f = [...(e.dataTransfer?.files || [])].find((x) => /pdf$/i.test(x.name) || x.type === "application/pdf");
  if (f) { e.preventDefault(); abrirArchivo(f); }
});

async function abrirArchivo(file) {
  aviso("Abriendo…");
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const m = await leerModelo(bytes, file.name);
    const id = nuevoId();
    await datos.guardarPDF(id, bytes);
    E.m = m; E.id = id; E.deshacer = []; E.rehacer = []; E.sel = null; E.prueba = {}; E.fotos = {};
    await guardarTrabajo();
    location.hash = "#/editar/" + id;
  } catch (err) { console.error(err); aviso(err.message?.includes("contraseña") ? err.message : "No se pudo abrir ese PDF"); }
}
async function abrirTrabajo(id) {
  const t = await datos.traer(id);
  if (!t) { E.m = null; return; }
  const m = await leerModelo(t.bytes, t.nombre);
  // lo editado se pone encima de lo leído
  Object.assign(m, { items: t.modelo.items, links: t.modelo.links });
  Object.assign(m.info, t.modelo.info || {});
  E.m = m; E.id = id; E.deshacer = []; E.rehacer = []; E.sel = null; E.prueba = {}; E.fotos = {};
}
let tGuardar;
function guardarTrabajo() {
  clearTimeout(tGuardar);
  return new Promise((ok) => {
    tGuardar = setTimeout(async () => {
      const m = E.m; if (!m) return ok();
      await datos.guardar({ id: E.id, nombre: m.nombre, cambiado: Date.now(), hojas: m.hojas.length, campos: m.items.length, modelo: { items: m.items, links: m.links, info: { quitarXfa: !!m.info.quitarXfa } } }).catch(() => {});
      ok();
    }, 400);
  });
}
async function soltarPDF() { if (E.pdf) { try { await E.pdf.destroy(); } catch {} E.pdf = null; } E.m = null; E.id = null; }

/* ---------- deshacer ---------- */
const foto = () => JSON.stringify({ items: E.m.items, links: E.m.links, x: !!E.m.info.quitarXfa });
function restaurar(s) { const o = JSON.parse(s); E.m.items = o.items; E.m.links = o.links; E.m.info.quitarXfa = o.x; if (E.sel && !buscar(E.sel)) E.sel = null; }
/** Todo cambio pasa por acá: guarda cómo estaba para poder deshacer. */
function cambiar(fn, { grupo = null, redibujar = true } = {}) {
  const ahora = Date.now();
  if (!(grupo && E.ultimo && E.ultimo.g === grupo && ahora - E.ultimo.t < 1500)) {
    E.deshacer.push(foto()); if (E.deshacer.length > 30) E.deshacer.shift();
    E.rehacer = [];
  }
  E.ultimo = { g: grupo, t: ahora };
  fn();
  guardarTrabajo();
  if (redibujar) refrescar();
  else actualizarBarra();
}
function deshacer() { if (!E.deshacer.length) return; E.rehacer.push(foto()); restaurar(E.deshacer.pop()); E.ultimo = null; guardarTrabajo(); refrescar(true); aviso("Deshecho"); }
function rehacer() { if (!E.rehacer.length) return; E.deshacer.push(foto()); restaurar(E.rehacer.pop()); E.ultimo = null; guardarTrabajo(); refrescar(true); aviso("Rehecho"); }

const buscar = (id) => E.m.items.find((i) => i.id === id) || E.m.links.find((l) => l.id === id);
const esLink = (o) => o && E.m.links.includes(o);
const tipoDe = (o) => (esLink(o) ? "link" : o.tipo);

/* ---------- editor ---------- */
function pEditor() {
  const m = E.m;
  app.innerHTML = `<section class="pantalla editor ${E.probar ? "probando" : ""}">
    <header class="barra">
      <button class="ico" id="volver" title="Volver">‹</button>
      <div class="titulo" title="${esc(m.nombre)}">${esc(m.nombre.replace(/\.pdf$/i, ""))}</div>
      <button class="ico" id="desh" title="Deshacer (Ctrl+Z)">${svgIco('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>')}</button>
      <button class="ico" id="reh" title="Rehacer (Ctrl+Y)">${svgIco('<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>')}</button>
      <button class="chico" id="probar" title="Probar los campos">${E.probar ? "Editar" : "Probar"}</button>
      <button class="chico revisar" id="revisar">Revisar<i id="cuenta"></i></button>
      <button class="btn principal" id="guardar">Guardar PDF</button>
    </header>
    <div class="cuerpo">
      <div class="hojas" id="hojas"></div>
      <aside class="panel" id="panel"></aside>
    </div>
    <div class="zoom"><button class="ico" id="menos" title="Alejar">−</button><button class="ico" id="mas" title="Acercar">+</button></div>
    <div class="pista oculto" id="pista"></div>
    <div class="selbar oculto" id="selbar"></div>
    <nav class="herramientas" id="herramientas">${HERRAMIENTAS.map((h) => `<button class="herr ${E.herr === h.id ? "activa" : ""}" data-herr="${h.id}">${svgIco(h.ico)}<span>${h.nombre}</span></button>`).join("")}</nav>
  </section>`;
  $("#volver").onclick = () => { location.hash = "#/"; };
  $("#desh").onclick = deshacer; $("#reh").onclick = rehacer;
  $("#guardar").onclick = guardar;
  $("#revisar").onclick = () => pRevisar();
  $("#probar").onclick = () => { E.probar = !E.probar; E.herr = "elegir"; E.sel = null; pEditor(); aviso(E.probar ? "Probá escribir y marcar. No se guarda." : "Listo para editar"); };
  $("#menos").onclick = () => hacerZoom(1 / 1.25); $("#mas").onclick = () => hacerZoom(1.25);
  $$("[data-herr]").forEach((b) => (b.onclick = () => elegirHerramienta(b.dataset.herr)));
  armarHojas().then(() => $("#aviso").classList.add("oculto"));
  actualizarBarra(); dibujarPanel(); dibujarPista();
}
function elegirHerramienta(h) {
  E.herr = E.herr === h ? "elegir" : h;
  $$("[data-herr]").forEach((b) => b.classList.toggle("activa", b.dataset.herr === E.herr));
  $$(".capa").forEach((c) => c.classList.toggle("agregando", E.herr !== "elegir"));
  dibujarPista();
}
function dibujarPista() {
  const p = $("#pista"); if (!p) return;
  if (E.herr === "elegir" || E.probar) { p.classList.add("oculto"); return; }
  const h = HERRAMIENTAS.find((x) => x.id === E.herr);
  const sel = buscar(E.sel);
  const grupo = E.herr === "opcion" && sel && sel.tipo === "opcion" ? `<span class="pista-g">Grupo: ${esc(sel.nombre)}</span><button class="chico" id="grupoNuevo">Grupo nuevo</button>` : "";
  p.innerHTML = `<span>Tocá o arrastrá en la hoja · ${h.nombre}</span>${grupo}<button class="chico activo" id="pistaListo">Listo</button>`;
  p.classList.remove("oculto");
  $("#pistaListo").onclick = () => elegirHerramienta("elegir");
  const gn = $("#grupoNuevo"); if (gn) gn.onclick = () => { E.sel = null; refrescar(); };
}
function actualizarBarra() {
  if (!$("#desh")) return;
  $("#desh").disabled = !E.deshacer.length; $("#reh").disabled = !E.rehacer.length;
  const n = revisar(E.m).filter((d) => d.auto || d.id === "sinDestino").reduce((a, d) => a + d.cuantos, 0);
  const c = $("#cuenta"); c.textContent = n ? n : ""; c.classList.toggle("hay", !!n);
}

/* ---------- hojas ---------- */
let observador;
const renderizadas = new Map();
async function armarHojas() {
  const cont = $("#hojas"), m = E.m;
  if (!E.pdf) {
    cont.innerHTML = `<div class="vacio">Abriendo…</div>`;
    E.pdf = await pdfjsLib.getDocument({ ...OPC_PDF, data: m.bytes.slice() }).promise;
    if (!$("#hojas")) return;
  }
  calcularEscala();
  cont.innerHTML = m.hojas.map((h, i) => { const [w, hh] = tamHoja(h); return `<div class="hoja" data-pag="${i}" style="width:${w * E.escala}px;height:${hh * E.escala}px"><div class="num">${i + 1}</div><canvas></canvas><div class="capa ${E.herr !== "elegir" ? "agregando" : ""}" data-pag="${i}"></div></div>`; }).join("");
  renderizadas.clear();
  observador?.disconnect();
  observador = new IntersectionObserver((ents) => {
    for (const e of ents) { const i = +e.target.dataset.pag; if (e.isIntersecting) verHoja(i); else ocultarHoja(i); }
  }, { root: cont, rootMargin: "800px 0px" });
  $$(".hoja", cont).forEach((h) => observador.observe(h));
  cont.onpointerdown = alApretar;
}
function tamHoja(h) { const w = h.caja[2] - h.caja[0], hh = h.caja[3] - h.caja[1]; return h.rot % 180 ? [hh, w] : [w, hh]; }
function calcularEscala() {
  const cont = $("#hojas");
  const maxW = Math.max(...E.m.hojas.map((h) => tamHoja(h)[0]));
  const disp = Math.max(260, cont.clientWidth - 28);
  E.escala = Math.min(2.4, disp / maxW) * E.zoom;
}
function hacerZoom(k) {
  const cont = $("#hojas"), y = cont.scrollTop / Math.max(1, cont.scrollHeight);
  E.zoom = Math.min(4, Math.max(0.4, E.zoom * k));
  armarHojas().then(() => { cont.scrollTop = y * cont.scrollHeight; });
}
let tRedim;
window.addEventListener("resize", () => { clearTimeout(tRedim); tRedim = setTimeout(() => { if (E.m && $("#hojas")) armarHojas(); }, 250); });

async function verHoja(i) {
  const div = $(`.hoja[data-pag="${i}"]`); if (!div || renderizadas.has(i)) return;
  renderizadas.set(i, true);
  dibujarCapa(i);
  try {
    const page = await E.pdf.getPage(i + 1);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const vp = page.getViewport({ scale: E.escala * dpr });
    const c = div.querySelector("canvas");
    if (!renderizadas.has(i)) return;
    c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
    await page.render({ canvasContext: c.getContext("2d"), canvas: c, viewport: vp, annotationMode: pdfjsLib.AnnotationMode.DISABLE }).promise;
  } catch (e) { if (!/cancel/i.test(e?.message)) console.warn(e); }
}
function ocultarHoja(i) {
  if (renderizadas.size < 12) return;
  const div = $(`.hoja[data-pag="${i}"]`); if (!div) return;
  renderizadas.delete(i);
  const c = div.querySelector("canvas"); c.width = 0; c.height = 0;
  div.querySelector(".capa").innerHTML = "";
}

/* ---------- coordenadas: PDF (puntos, y hacia arriba) ↔ pantalla ---------- */
function aPantalla(h, x, y) {
  const [cx0, cy0, cx1, cy1] = h.caja, W = cx1 - cx0, H = cy1 - cy0;
  const ux = x - cx0, uy = cy1 - y;
  let p;
  if (h.rot === 90) p = [H - uy, ux]; else if (h.rot === 180) p = [W - ux, H - uy]; else if (h.rot === 270) p = [uy, W - ux]; else p = [ux, uy];
  return [p[0] * E.escala, p[1] * E.escala];
}
function aPDF(h, px, py) {
  const [cx0, cy0, cx1, cy1] = h.caja, W = cx1 - cx0, H = cy1 - cy0;
  const a = px / E.escala, b = py / E.escala;
  let ux, uy;
  if (h.rot === 90) { ux = b; uy = H - a; } else if (h.rot === 180) { ux = W - a; uy = H - b; } else if (h.rot === 270) { ux = W - b; uy = a; } else { ux = a; uy = b; }
  return [ux + cx0, cy1 - uy];
}
function cajaPantalla(h, r) {
  const a = aPantalla(h, r[0], r[1]), b = aPantalla(h, r[2], r[3]);
  return { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(a[0] - b[0]), h: Math.abs(a[1] - b[1]) };
}

/* ---------- campos dibujados encima de la hoja ---------- */
function dibujarCapa(i) {
  const capa = $(`.capa[data-pag="${i}"]`); if (!capa) return;
  const h = E.m.hojas[i];
  const its = E.m.items.filter((it) => it.pagina === i), ls = E.m.links.filter((l) => l.pagina === i);
  capa.innerHTML = [...ls, ...its].map((o) => htmlCampo(o, h)).join("");
  if (E.probar) prepararPrueba(capa);
}
function htmlCampo(o, h) {
  const b = cajaPantalla(h, o.rect), t = tipoDe(o), sel = E.sel === o.id && !E.probar;
  const st = `left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px`;
  let dentro = "";
  if (t === "texto" || t === "lista") {
    const val = E.probar ? E.prueba[o.id] ?? o.valor : o.valor;
    const tam = Math.max(6, Math.min((o.tam || Math.min(alto(o.rect) * 0.7, 14)) * E.escala, b.h * 0.85));
    const fam = { TiRo: "Georgia, 'Times New Roman', serif", Cour: "'Courier New', monospace" }[o.letra] || "inherit";
    dentro = val ? `<span class="valor" style="font-size:${tam}px;color:${o.color || "#2F2A36"};font-family:${fam};text-align:${["left", "center", "right"][o.alinear || 0]}">${esc(val)}</span>` : E.probar ? "" : `<span class="rotulo">${esc(o.nombre || "sin nombre")}</span>`;
    if (t === "lista") dentro += `<i class="flecha">▾</i>`;
  } else if (t === "casilla" || t === "opcion") {
    const on = E.probar ? !!(E.prueba[o.id] ?? o.marcada) : true;
    dentro = svgCasilla({ ...o, redondo: t === "opcion" }, on);
  } else if (t === "foto") {
    const img = E.fotos[o.id];
    dentro = img && E.probar ? `<img src="${img}" class="foto-img forma-${o.formaFoto}" alt="">` : `<svg viewBox="0 0 100 100" preserveAspectRatio="none">${svgFoto(o.formaFoto)}</svg><i class="cam">${svgIco('<rect x="3" y="6" width="18" height="13" rx="3"/><circle cx="12" cy="12.5" r="3.5"/>')}</i>`;
  } else if (t === "link") {
    dentro = `<i class="cadena">${svgIco(HERRAMIENTAS[6].ico)}</i>`;
  } else dentro = `<span class="rotulo">?</span>`;
  const marcas = sel ? ["x0y0", "x1y0", "x0y1", "x1y1"].map((k) => { const p = aPantalla(h, o.rect[k[1] === "0" ? 0 : 2], o.rect[k[3] === "0" ? 1 : 3]); return `<i class="tirador" data-esq="${k}" style="left:${p[0] - b.x}px;top:${p[1] - b.y}px"></i>`; }).join("") : "";
  const etiqueta = sel ? `<span class="etiqueta">${esc(t === "link" ? textoLink(o) : o.nombre || NOMBRE_TIPO[t])}</span>` : "";
  const prob = !E.probar && tieneProblema(o) ? " con-problema" : "";
  return `<div class="campo t-${t}${sel ? " sel" : ""}${o.oculto ? " oculto-pdf" : ""}${prob}" data-id="${o.id}" style="${st}">${dentro}${marcas}${etiqueta}</div>`;
}
const tieneProblema = (o) => o.problemas && Object.keys(o.problemas).some((k) => ["sinDibujo", "dibujoViejo", "sinTipo", "sinDestino", "estadoRaro"].includes(k)) && (esLink(o) || o.aspecto === "orig");
const textoLink = (l) => (l.tipo === "pagina" ? (l.irA != null ? `Hoja ${l.irA + 1}` : "Sin destino") : l.url || "Sin destino");
function refrescar(todo = false) {
  if (!E.m || !$("#hojas")) return;
  for (const i of renderizadas.keys()) dibujarCapa(i);
  actualizarBarra(); dibujarPanel(); dibujarPista();
  if (todo) for (const [i] of renderizadas) dibujarCapa(i);
}
function refrescarUno(o) {
  const viejo = $(`.campo[data-id="${o.id}"]`);
  if (viejo) { const t = document.createElement("div"); t.innerHTML = htmlCampo(o, E.m.hojas[o.pagina]); viejo.replaceWith(t.firstChild); }
}

/* ---------- tocar, mover, agrandar y agregar ---------- */
function puntoEn(capa, e) { const r = capa.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
function alApretar(e) {
  if (E.probar || e.button > 0) return;
  const capa = e.target.closest(".capa"); if (!capa) return;
  const pag = +capa.dataset.pag, h = E.m.hojas[pag];
  const campoEl = e.target.closest(".campo"), tir = e.target.closest(".tirador");
  const p0 = puntoEn(capa, e), q0 = aPDF(h, ...p0);
  if (campoEl) {
    const o = buscar(campoEl.dataset.id); if (!o) return;
    e.preventDefault();
    const eraSel = E.sel === o.id;
    if (!eraSel) { E.sel = o.id; refrescar(); }
    const r0 = [...o.rect];
    let movido = false;
    capa.setPointerCapture(e.pointerId);
    const mover = (ev) => {
      const q = aPDF(h, ...puntoEn(capa, ev));
      if (!movido && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 4) return;
      if (!movido) { movido = true; E.deshacer.push(foto()); if (E.deshacer.length > 30) E.deshacer.shift(); E.rehacer = []; E.ultimo = null; }
      if (tir) {
        const k = tir.dataset.esq, r = [...r0];
        r[k[1] === "0" ? 0 : 2] = q[0]; r[k[3] === "0" ? 1 : 3] = q[1];
        const nr = [Math.min(r[0], r[2]), Math.min(r[1], r[3]), Math.max(r[0], r[2]), Math.max(r[1], r[3])];
        if (nr[2] - nr[0] < 4) nr[2] = nr[0] + 4; if (nr[3] - nr[1] < 4) nr[3] = nr[1] + 4;
        o.rect = nr; if (!esLink(o)) o.aspecto = "nuevo";
      } else {
        let dx = q[0] - q0[0], dy = q[1] - q0[1];
        [dx, dy] = imantar(o, r0, dx, dy, pag);
        o.rect = [r0[0] + dx, r0[1] + dy, r0[2] + dx, r0[3] + dy];
      }
      refrescarUno(o);
    };
    const soltar = () => {
      capa.removeEventListener("pointermove", mover); capa.removeEventListener("pointerup", soltar); capa.removeEventListener("pointercancel", soltar);
      quitarGuias(capa);
      if (movido) { guardarTrabajo(); refrescar(); }
      else if (eraSel && !tir && window.innerWidth < 900) abrirAjustes();
    };
    capa.addEventListener("pointermove", mover); capa.addEventListener("pointerup", soltar); capa.addEventListener("pointercancel", soltar);
    return;
  }
  if (E.herr === "elegir") { if (E.sel) { E.sel = null; refrescar(); } return; }
  // agregar: tocar pone uno de tamaño común; arrastrar lo dibuja
  e.preventDefault();
  capa.setPointerCapture(e.pointerId);
  const fantasma = document.createElement("div"); fantasma.className = "fantasma"; capa.append(fantasma);
  let p1 = p0;
  const mover = (ev) => {
    p1 = puntoEn(capa, ev);
    Object.assign(fantasma.style, { left: Math.min(p0[0], p1[0]) + "px", top: Math.min(p0[1], p1[1]) + "px", width: Math.abs(p1[0] - p0[0]) + "px", height: Math.abs(p1[1] - p0[1]) + "px" });
  };
  const soltar = () => {
    capa.removeEventListener("pointermove", mover); capa.removeEventListener("pointerup", soltar); capa.removeEventListener("pointercancel", soltar);
    fantasma.remove();
    const q1 = aPDF(h, ...p1);
    let r;
    if (Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) < 8) {
      const [w, hh] = TAM_NUEVO[E.herr];
      r = [q0[0] - w / 2, q0[1] - hh / 2, q0[0] + w / 2, q0[1] + hh / 2];
      if (E.herr === "texto" || E.herr === "lista" || E.herr === "link") r = [q0[0] - 6, q0[1] - hh / 2, q0[0] - 6 + w, q0[1] + hh / 2];
    } else r = [Math.min(q0[0], q1[0]), Math.min(q0[1], q1[1]), Math.max(q0[0], q1[0]), Math.max(q0[1], q1[1])];
    if (E.herr === "casilla" || E.herr === "opcion") { if (Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) >= 8) { const s = Math.min(ancho(r), alto(r)); r = [r[0], r[3] - s, r[0] + s, r[3]]; } }
    agregar(E.herr, pag, r);
  };
  capa.addEventListener("pointermove", mover); capa.addEventListener("pointerup", soltar); capa.addEventListener("pointercancel", soltar);
}

/** Imán: al mover, se alinea con los bordes y centros de los otros campos de la hoja. */
function imantar(o, r0, dx, dy, pag) {
  const tol = 5 / E.escala, otros = [...E.m.items, ...E.m.links].filter((x) => x.pagina === pag && x.id !== o.id);
  const xs = [r0[0] + dx, (r0[0] + r0[2]) / 2 + dx, r0[2] + dx], ys = [r0[1] + dy, (r0[1] + r0[3]) / 2 + dy, r0[3] + dy];
  let bx = null, by = null;
  for (const x of otros) {
    const ox = [x.rect[0], (x.rect[0] + x.rect[2]) / 2, x.rect[2]], oy = [x.rect[1], (x.rect[1] + x.rect[3]) / 2, x.rect[3]];
    for (let i = 0; i < 3; i++) for (const v of ox) { const d = v - xs[i]; if (Math.abs(d) < tol && (!bx || Math.abs(d) < Math.abs(bx.d))) bx = { d, v }; }
    for (let i = 0; i < 3; i++) for (const v of oy) { const d = v - ys[i]; if (Math.abs(d) < tol && (!by || Math.abs(d) < Math.abs(by.d))) by = { d, v }; }
  }
  const capa = $(`.capa[data-pag="${pag}"]`); quitarGuias(capa);
  const h = E.m.hojas[pag];
  if (bx) { dx += bx.d; guia(capa, h, [bx.v, h.caja[1], bx.v, h.caja[3]]); }
  if (by) { dy += by.d; guia(capa, h, [h.caja[0], by.v, h.caja[2], by.v]); }
  return [dx, dy];
}
function guia(capa, h, r) { const b = cajaPantalla(h, r); const g = document.createElement("i"); g.className = "guia"; Object.assign(g.style, { left: b.x + "px", top: b.y + "px", width: Math.max(1, b.w) + "px", height: Math.max(1, b.h) + "px" }); capa.append(g); }
function quitarGuias(capa) { capa?.querySelectorAll(".guia").forEach((g) => g.remove()); }

function nuevoItem(tipo, pag, r, extra = {}) {
  const base = { id: nuevoId(), pagina: pag, rect: r, aspecto: "nuevo", problemas: {}, oculto: false, bloqueado: false };
  if (tipo === "link") return { ...base, tipo: "web", url: "", irA: null, orig: null, cambiado: true, ...extra };
  const it = { ...base, tipo, orig: null };
  if (tipo === "texto") Object.assign(it, { tam: 0, color: "#2F2A36", letra: "Helv", alinear: 0, varias: alto(r) > 34, peine: false, max: 0, valor: "" });
  if (tipo === "lista") Object.assign(it, { opciones: ["Opción 1", "Opción 2"], editable: false, valor: "", tam: 0, color: "#2F2A36", letra: "Helv" });
  if (tipo === "casilla" || tipo === "opcion") Object.assign(it, { forma: { tipo: "vector", id: tipo === "opcion" ? "circulo" : "tilde" }, colorForma: "#6B4D84", contorno: false, marcada: false, valorOn: "Si" });
  if (tipo === "foto") it.formaFoto = "recto";
  Object.assign(it, extra);
  if (!it.nombre) it.nombre = nombreLibre(E.m, baseNombre(it));
  return it;
}
function agregar(tipo, pag, r) {
  let o;
  cambiar(() => {
    const sel = buscar(E.sel);
    if (tipo === "link") { o = nuevoItem("link", pag, r); E.m.links.push(o); }
    else if (tipo === "opcion" && sel && sel.tipo === "opcion") {
      const vals = E.m.items.filter((i) => i.tipo === "opcion" && i.nombre === sel.nombre).map((i) => i.valorOn);
      let k = vals.length + 1; while (vals.includes(String(k))) k++;
      o = nuevoItem("opcion", pag, r, { nombre: sel.nombre, valorOn: String(k), forma: { ...sel.forma }, colorForma: sel.colorForma, contorno: sel.contorno });
      E.m.items.push(o);
    } else {
      const ult = [...E.m.items].reverse().find((i) => i.tipo === tipo && i.aspecto === "nuevo");
      const heredar = ult && (tipo === "casilla" || tipo === "opcion") ? { forma: { ...ult.forma }, colorForma: ult.colorForma, contorno: ult.contorno } : ult && tipo === "texto" ? { letra: ult.letra, tam: ult.tam, color: ult.color, alinear: ult.alinear } : {};
      if (tipo === "opcion") heredar.valorOn = "1";
      o = nuevoItem(tipo, pag, r, heredar); E.m.items.push(o);
    }
    E.sel = o.id;
  });
}

/* ---------- panel de ajustes ---------- */
const chips = (k, opciones, actual) => `<div class="chips">${opciones.map(([v, t]) => `<button class="chico ${String(actual) === String(v) ? "activo" : ""}" data-set="${k}" data-v="${esc(v)}">${t}</button>`).join("")}</div>`;
const interruptor = (k, txt, on, extra = "") => `<label class="chk"><input type="checkbox" data-k="${k}" ${on ? "checked" : ""} ${extra}><span>${txt}</span></label>`;
const colores = (k, actual) => `<div class="colores">${COLORES.map((c) => `<button class="color ${String(actual).toLowerCase() === c.toLowerCase() ? "activo" : ""}" style="--c:${c}" data-set="${k}" data-v="${c}" title="${c}"></button>`).join("")}<label class="color mas" title="Otro color"><input type="color" data-k="${k}" value="${actual || "#000000"}"><span>+</span></label></div>`;

function htmlAjustes(o) {
  const t = tipoDe(o), m = E.m;
  let h = `<div class="aj-cab"><span class="chip">${NOMBRE_TIPO[t]}</span>${o.tipo === "otro" ? "" : ""}</div>`;
  if (t === "link") {
    h += `<div class="campo-aj"><span>Va a</span>${chips("tipoLink", [["web", "Una web"], ["pagina", "Otra hoja"], ["mail", "Un mail"]], o.tipo)}</div>`;
    if (o.tipo === "web") h += `<div class="campo-aj"><span>Dirección</span><input type="url" data-k="url" value="${esc(o.url)}" placeholder="www.ejemplo.com" inputmode="url"></div>${o.url ? `<button class="link-b" id="abrirLink">Probar el link ↗</button>` : ""}`;
    else if (o.tipo === "mail") h += `<div class="campo-aj"><span>Mail</span><input type="email" data-k="url" value="${esc(o.url)}" placeholder="nombre@mail.com"></div>`;
    else if (o.tipo === "pagina") h += `<div class="campo-aj"><span>Hoja</span><div class="fila"><input type="number" min="1" max="${m.hojas.length}" data-k="irA" value="${o.irA != null ? o.irA + 1 : ""}" placeholder="Nº"><span class="pista-t">de ${m.hojas.length}</span>${o.irA != null ? `<button class="chico" id="irHoja">Ir a esa hoja</button>` : ""}</div></div>`;
    else h += `<p class="pista-t">Este link hace otra cosa (${esc(o.accion || "?")}). Si elegís adónde va, se reemplaza.</p>`;
  } else if (t === "otro") {
    h += `<p class="pista-t">Esta app no edita este campo. Se puede mover o borrar.</p>`;
  } else {
    if (t === "foto") {
      h += `<div class="campo-aj"><span>Forma</span><div class="formas-foto">${FORMAS_FOTO.map((f) => `<button class="forma-b ${o.formaFoto === f.id ? "activo" : ""}" data-set="formaFoto" data-v="${f.id}" title="${f.nombre}"><svg viewBox="0 0 100 100">${svgFoto(f.id)}</svg><small>${f.nombre}</small></button>`).join("")}</div></div>`;
      h += `<div class="campo-aj"><span>Nombre</span><div class="fila nombre-foto"><b>foto_${o.formaFoto}_</b><input type="text" data-k="sufijo" value="${esc(String(o.nombre).replace(/^foto_?[a-z]*_?/i, ""))}"></div></div>`;
      h += `<p class="pista-t">En el Cuaderno se toca y se elige la foto.</p>`;
    } else h += `<div class="campo-aj"><span>${t === "opcion" ? "Grupo" : "Nombre"}</span><input type="text" data-k="nombre" value="${esc(o.nombre)}"></div>`;

    if (t === "texto" || t === "lista") {
      const letras = [["Helv", "Helvetica"], ["TiRo", "Times"], ["Cour", "Courier"], ["ZaDb", "Símbolos"]];
      if (o.fuenteOrig && o.letra === "orig" || o.letra === "orig") letras.push(["orig", "La del PDF"]);
      h += `<div class="campo-aj"><span>Letra</span>${chips("letra", letras, o.letra)}</div>`;
      h += `<div class="campo-aj"><span>Tamaño</span><div class="fila">${chips("tam", [[0, "Auto"], [8, "8"], [10, "10"], [12, "12"], [14, "14"], [18, "18"], [24, "24"]], o.tam)}<input type="number" class="corto" min="0" max="200" data-k="tam" value="${o.tam || ""}" placeholder="—"></div></div>`;
      h += `<div class="campo-aj"><span>Color</span>${colores("color", o.color)}</div>`;
    }
    if (t === "texto") {
      h += `<div class="campo-aj"><span>Alinear</span>${chips("alinear", [[0, "⇤ Izq."], [1, "↔ Centro"], [2, "Der. ⇥"]], o.alinear || 0)}</div>`;
      h += interruptor("varias", "Varias líneas", o.varias);
      h += `<div class="campo-aj"><span>Máximo de letras</span><div class="fila"><input type="number" class="corto" min="0" max="999" data-k="max" value="${o.max || ""}" placeholder="Sin límite">${interruptor("peine", "En cuadritos", o.peine, o.max ? "" : "disabled")}</div></div>`;
      h += `<div class="campo-aj"><span>Ya escrito</span><input type="text" data-k="valor" value="${esc(o.valor)}" placeholder="Vacío"></div>`;
    }
    if (t === "lista") {
      h += `<div class="campo-aj"><span>Opciones (una por renglón)</span><textarea rows="4" data-k="opciones">${esc((o.opciones || []).join("\n"))}</textarea></div>`;
      h += interruptor("editable", "Se puede escribir otra", o.editable);
      h += `<div class="campo-aj"><span>Elegida al abrir</span><select data-k="valor"><option value="">Ninguna</option>${(o.opciones || []).map((x) => `<option ${x === o.valor ? "selected" : ""}>${esc(x)}</option>`).join("")}</select></div>`;
    }
    if (t === "casilla" || t === "opcion") {
      const fo = o.forma || {};
      h += `<div class="campo-aj"><span>Se rellena con</span><div class="formas">${fo.tipo === "orig" ? `<button class="forma-b activo" title="La que tenía">${svgCasilla({ ...o }, true)}<small>La que tenía</small></button>` : ""}${FORMAS.map((f) => `<button class="forma-b ${fo.tipo === "vector" && fo.id === f.id ? "activo" : ""}" data-forma="${f.id}" title="${f.nombre}">${svgCasilla({ forma: { tipo: "vector", id: f.id }, colorForma: o.colorForma, contorno: o.contorno, redondo: t === "opcion" }, true)}<small>${f.nombre}</small></button>`).join("")}</div>
        <button class="desplegar" id="verSimbolos">${E.simbolosAbiertos || fo.tipo === "simbolo" ? "▾" : "▸"} Símbolos${fo.tipo === "simbolo" ? `: ${simboloDe(fo.ch)}${teclaDe(fo.ch) ? ` (tecla ${esc(teclaDe(fo.ch))})` : ""}` : ""}</button>
        <div class="simbolos ${E.simbolosAbiertos || fo.tipo === "simbolo" ? "" : "oculto"}">${SIMBOLOS.map(([ch, u]) => `<button class="sim ${fo.tipo === "simbolo" && fo.ch === ch ? "activo" : ""}" data-sim="${esc(ch)}" title="${teclaDe(ch) ? "Tecla " + esc(teclaDe(ch)) : ""}" style="color:${o.colorForma}">${u}<small>${esc(teclaDe(ch))}</small></button>`).join("")}</div></div>`;
      h += `<div class="campo-aj"><span>Color</span>${colores("colorForma", o.colorForma)}</div>`;
      h += interruptor("contorno", "Mostrar el contorno", o.contorno);
      h += interruptor("marcada", "Marcada al abrir", o.marcada);
      if (t === "opcion") h += `<div class="campo-aj"><span>Valor de esta opción</span><input type="text" data-k="valorOn" value="${esc(o.valorOn)}"></div><button class="btn ancho" id="otraOpcion">＋ Otra opción del grupo</button>`;
      h += `<div class="dos"><button class="btn" data-igual="hoja">Igual en toda la hoja</button><button class="btn" data-igual="todo">Igual en todo el PDF</button></div>`;
    }
    if (t === "texto") h += `<div class="dos"><button class="btn" data-igual="hoja">Esta letra en la hoja</button><button class="btn" data-igual="todo">Esta letra en todo el PDF</button></div>`;
    h += `<div class="sep"></div>` + interruptor("bloqueado", "Bloqueado (no se puede usar)", o.bloqueado) + interruptor("oculto", "Oculto", o.oculto);
  }
  h += `<div class="campo-aj"><span>Tamaño (mm)</span><div class="fila"><label class="mini">Ancho <input type="number" step="0.5" min="1" class="corto" data-k="anchoMM" value="${(ancho(o.rect) / MM).toFixed(1)}"></label><label class="mini">Alto <input type="number" step="0.5" min="1" class="corto" data-k="altoMM" value="${(alto(o.rect) / MM).toFixed(1)}"></label></div></div>`;
  h += `<div class="acciones-aj">
    <button class="btn" id="duplicar">Duplicar</button><button class="btn" id="repetir">Repetir…</button>
    ${E.m.hojas.length > 1 ? `<button class="btn" id="otrasHojas">A otras hojas…</button>` : ""}
    <button class="btn peligro" id="borrar">Borrar</button></div>`;
  return h;
}
function dibujarPanel() {
  const panel = $("#panel"), bar = $("#selbar"); if (!panel) return;
  const o = buscar(E.sel);
  if (E.probar) {
    panel.innerHTML = `<div class="panel-vacio"><b>Probando</b><p>Escribí, marcá y tocá los links como en un lector. Nada de esto se guarda.</p><button class="btn" id="limpiarPrueba">Borrar la prueba</button></div>`;
    $("#limpiarPrueba").onclick = () => { E.prueba = {}; E.fotos = {}; refrescar(); };
    bar.classList.add("oculto"); return;
  }
  if (!o) {
    const m = E.m, cuenta = (t) => m.items.filter((i) => i.tipo === t).length;
    const res = [["texto", "textos"], ["casilla", "casillas"], ["opcion", "opciones"], ["lista", "listas"], ["foto", "fotos"]].filter(([t]) => cuenta(t)).map(([t, n]) => `<li><b>${cuenta(t)}</b> ${n}</li>`).join("");
    panel.innerHTML = `<div class="panel-vacio"><b>${m.items.length + m.links.length ? "Tocá un campo para cambiarlo" : "Elegí qué agregar abajo"}</b><p>Después tocá o arrastrá en la hoja.</p>${res || m.links.length ? `<ul class="resumen">${res}${m.links.length ? `<li><b>${m.links.length}</b> links</li>` : ""}</ul>` : ""}</div>`;
    bar.classList.add("oculto"); return;
  }
  panel.innerHTML = htmlAjustes(o);
  conectarAjustes(panel, o);
  const t = tipoDe(o);
  bar.innerHTML = `<span class="chip">${NOMBRE_TIPO[t]}</span><b class="selnom">${esc(t === "link" ? textoLink(o) : o.nombre || "")}</b><button class="chico" id="sbAjustes">Ajustes</button><button class="ico" id="sbDup" title="Duplicar">${svgIco('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>')}</button><button class="ico" id="sbBorrar" title="Borrar">${svgIco('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>')}</button>`;
  bar.classList.remove("oculto");
  $("#sbAjustes").onclick = abrirAjustes; $("#sbDup").onclick = () => duplicar(o); $("#sbBorrar").onclick = () => borrar(o);
}
function abrirAjustes() {
  const o = buscar(E.sel); if (!o) return;
  const v = ventana(`<div class="ventana-cab"><b>Ajustes</b><button class="ico" id="cerrarAj">✕</button></div><div id="ajustesV">${htmlAjustes(o)}</div>`);
  $("#cerrarAj").onclick = cerrarVentana;
  conectarAjustes($("#ajustesV"), o, true);
}

const ASPECTO = new Set(["letra", "tam", "color", "alinear", "varias", "peine", "max", "valor", "forma", "colorForma", "contorno", "formaFoto", "opciones", "valorOn", "anchoMM", "altoMM"]);
function conectarAjustes(raiz, o, enVentana = false) {
  const volver = () => { if (enVentana) { const nuevo = buscar(o.id); if (!nuevo) return cerrarVentana(); $("#ajustesV").innerHTML = htmlAjustes(nuevo); conectarAjustes($("#ajustesV"), nuevo, true); } };
  const poner = (k, v, grupo) => cambiar(() => {
    if (k === "tipoLink") { o.tipo = v; o.cambiado = true; if (v === "pagina") o.url = ""; return; }
    if (k === "url") { o.url = v; o.cambiado = true; delete o.problemas.sinDestino; delete o.problemas.sinHttps; return; }
    if (k === "irA") { const n = parseInt(v, 10); o.irA = n >= 1 && n <= E.m.hojas.length ? n - 1 : null; o.cambiado = true; delete o.problemas.sinDestino; return; }
    if (k === "nombre" && o.tipo === "opcion") { const viejo = o.nombre; for (const x of E.m.items) if (x.tipo === "opcion" && x.nombre === viejo) x.nombre = v; return; }
    if (k === "sufijo") { o.nombre = `foto_${o.formaFoto}_${v.replace(/[^\w-]/g, "") || "1"}`; return; }
    if (k === "formaFoto") { const suf = String(o.nombre).replace(/^foto_?[a-z]*_?/i, ""); o.formaFoto = v; o.nombre = `foto_${v}_${suf || "1"}`; if (E.m.items.some((x) => x !== o && x.nombre === o.nombre)) o.nombre = nombreLibre(E.m, `foto_${v}`); return; }
    if (k === "anchoMM" || k === "altoMM") { const n = Math.max(1, parseFloat(v) || 0) * MM; if (k === "anchoMM") o.rect = [o.rect[0], o.rect[1], o.rect[0] + n, o.rect[3]]; else o.rect = [o.rect[0], o.rect[3] - n, o.rect[2], o.rect[3]]; o.aspecto = "nuevo"; return; }
    if (k === "opciones") { o.opciones = v.split("\n").map((x) => x.trim()).filter(Boolean); if (o.valor && !o.opciones.includes(o.valor)) o.valor = ""; }
    else if (k === "tam" || k === "alinear" || k === "max") o[k] = Math.max(0, parseInt(v, 10) || 0);
    else if (k === "marcada" && o.tipo === "opcion" && v) { for (const x of E.m.items) if (x.tipo === "opcion" && x.nombre === o.nombre) x.marcada = false; o.marcada = true; }
    else o[k] = v;
    if (k === "max" && !o.max) o.peine = false;
    if (ASPECTO.has(k) && !esLink(o)) o.aspecto = "nuevo";
  }, { grupo: grupo ? o.id + k : null, redibujar: false });
  const tras = () => { refrescarUno(o); dibujarPanelSiNoEscribe(); volver(); actualizarBarra(); };
  raiz.querySelectorAll("[data-set]").forEach((b) => (b.onclick = () => { poner(b.dataset.set, b.dataset.v); tras(); }));
  raiz.querySelectorAll("[data-k]").forEach((inp) => {
    const k = inp.dataset.k;
    const val = () => (inp.type === "checkbox" ? inp.checked : inp.value);
    if (inp.type === "checkbox" || inp.tagName === "SELECT" || inp.type === "color") inp.onchange = () => { poner(k, val()); tras(); };
    else {
      inp.oninput = () => { if (["nombre", "url", "valor", "sufijo"].includes(k)) { poner(k, val(), true); refrescarUno(o); actualizarSelbar(o); } };
      inp.onchange = () => { poner(k, val(), true); tras(); };
    }
  });
  raiz.querySelectorAll("[data-forma]").forEach((b) => (b.onclick = () => { poner("forma", { tipo: "vector", id: b.dataset.forma }); tras(); }));
  raiz.querySelectorAll("[data-sim]").forEach((b) => (b.onclick = () => { poner("forma", { tipo: "simbolo", ch: b.dataset.sim }); tras(); }));
  const vs = raiz.querySelector("#verSimbolos"); if (vs) vs.onclick = () => { E.simbolosAbiertos = !E.simbolosAbiertos; vs.nextElementSibling.classList.toggle("oculto"); vs.textContent = vs.textContent.replace(/^[▸▾]/, E.simbolosAbiertos ? "▾" : "▸"); };
  raiz.querySelectorAll("[data-igual]").forEach((b) => (b.onclick = () => igualEnTodas(o, b.dataset.igual)));
  const q = (s) => raiz.querySelector(s);
  if (q("#duplicar")) q("#duplicar").onclick = () => duplicar(o);
  if (q("#repetir")) q("#repetir").onclick = () => pRepetir(o);
  if (q("#otrasHojas")) q("#otrasHojas").onclick = () => pOtrasHojas(o);
  if (q("#borrar")) q("#borrar").onclick = () => borrar(o);
  if (q("#otraOpcion")) q("#otraOpcion").onclick = () => otraOpcion(o);
  if (q("#abrirLink")) q("#abrirLink").onclick = () => window.open(normalizarURL(o.url), "_blank", "noopener");
  if (q("#irHoja")) q("#irHoja").onclick = () => { cerrarVentana(); irAHoja(o.irA); };
}
function dibujarPanelSiNoEscribe() { const a = document.activeElement; if (!a || !$("#panel")?.contains(a) || a.type === "checkbox" || a.tagName === "BUTTON") dibujarPanel(); }
function actualizarSelbar(o) { const n = $("#selbar .selnom"); if (n) n.textContent = esLink(o) ? textoLink(o) : o.nombre || ""; }

/* ---------- acciones ---------- */
function copiaDe(o, extra = {}) {
  const c = JSON.parse(JSON.stringify(o));
  Object.assign(c, { id: nuevoId(), orig: null, aspecto: "nuevo", problemas: {}, ...extra });
  if (esLink(o)) c.cambiado = true;
  return c;
}
function siguienteNombre(o) {
  if (o.tipo === "opcion") return o.nombre;
  return nombreLibre(E.m, o.tipo === "foto" ? `foto_${o.formaFoto}` : o.nombre || baseNombre(o));
}
function siguienteValor(o) {
  const vals = E.m.items.filter((i) => i.tipo === "opcion" && i.nombre === o.nombre).map((i) => i.valorOn);
  let k = vals.length + 1; while (vals.includes(String(k))) k++;
  return String(k);
}
function duplicar(o) {
  cambiar(() => {
    const d = 4;
    const c = copiaDe(o, { rect: [o.rect[0] + d, o.rect[1] - alto(o.rect) - d, o.rect[2] + d, o.rect[3] - alto(o.rect) - d] });
    if (esLink(o)) E.m.links.push(c);
    else { c.nombre = siguienteNombre(o); if (o.tipo === "opcion") { c.valorOn = siguienteValor(o); c.marcada = false; } E.m.items.push(c); }
    E.sel = c.id;
  });
  aviso("Duplicado");
}
function otraOpcion(o) {
  cambiar(() => {
    const c = copiaDe(o, { rect: [o.rect[0], o.rect[1] - alto(o.rect) * 1.8, o.rect[2], o.rect[3] - alto(o.rect) * 1.8], valorOn: siguienteValor(o), marcada: false });
    E.m.items.push(c); E.sel = c.id;
  });
  cerrarVentana();
}
function borrar(o) {
  const nombre = esLink(o) ? "Link" : NOMBRE_TIPO[o.tipo];
  cambiar(() => {
    if (esLink(o)) E.m.links = E.m.links.filter((l) => l !== o); else E.m.items = E.m.items.filter((i) => i !== o);
    E.sel = null;
  });
  cerrarVentana();
  aviso(`${nombre} borrado`, { texto: "Deshacer", fn: deshacer });
}
function igualEnTodas(o, donde) {
  const claves = o.tipo === "texto" ? ["letra", "tam", "color", "alinear"] : ["forma", "colorForma", "contorno"];
  const tipos = o.tipo === "texto" ? ["texto"] : ["casilla", "opcion"];
  let n = 0;
  cambiar(() => {
    for (const x of E.m.items) {
      if (x === o || !tipos.includes(x.tipo) || (donde === "hoja" && x.pagina !== o.pagina)) continue;
      for (const k of claves) x[k] = JSON.parse(JSON.stringify(o[k]));
      x.aspecto = "nuevo"; n++;
    }
  });
  cerrarVentana();
  aviso(n ? `Cambiados: ${n}` : "No hay otros", n ? { texto: "Deshacer", fn: deshacer } : null);
}
function pRepetir(o) {
  const v = ventana(`<div class="ventana-cab"><b>Repetir</b><button class="ico" id="cx">✕</button></div>
    <p class="pista-t">Copias en fila, con la misma separación. Ideal para una checklist.</p>
    <div class="campo-aj"><span>¿Cuántas copias más?</span><input type="number" id="rCant" min="1" max="200" value="5"></div>
    <div class="campo-aj"><span>Hacia</span><div class="chips" id="rDir"><button class="chico activo" data-d="abajo">↓ Abajo</button><button class="chico" data-d="derecha">→ Derecha</button><button class="chico" data-d="arriba">↑ Arriba</button><button class="chico" data-d="izquierda">← Izquierda</button></div></div>
    <div class="campo-aj"><span>Separación (mm)</span><input type="number" id="rSep" min="0" step="0.5" value="2"></div>
    <button class="btn principal ancho grande" id="rOk">Repetir</button>`);
  let dir = "abajo";
  v.querySelectorAll("[data-d]").forEach((b) => (b.onclick = () => { dir = b.dataset.d; v.querySelectorAll("[data-d]").forEach((x) => x.classList.toggle("activo", x === b)); }));
  $("#cx").onclick = cerrarVentana;
  $("#rOk").onclick = () => {
    const n = Math.min(200, Math.max(1, parseInt($("#rCant").value, 10) || 1)), sep = Math.max(0, parseFloat($("#rSep").value) || 0) * MM;
    const h = E.m.hojas[o.pagina];
    // la dirección es como se ve la hoja (si está girada, también)
    const [ax, ay] = aPantalla(h, o.rect[0], o.rect[1]), b = cajaPantalla(h, o.rect);
    const paso = { abajo: [0, b.h + sep * E.escala], arriba: [0, -(b.h + sep * E.escala)], derecha: [b.w + sep * E.escala, 0], izquierda: [-(b.w + sep * E.escala), 0] }[dir];
    cambiar(() => {
      let ult = o;
      for (let i = 1; i <= n; i++) {
        const p = aPDF(h, ax + paso[0] * i, ay + paso[1] * i), dx = p[0] - o.rect[0], dy = p[1] - o.rect[1];
        const c = copiaDe(o, { rect: [o.rect[0] + dx, o.rect[1] + dy, o.rect[2] + dx, o.rect[3] + dy] });
        if (esLink(o)) E.m.links.push(c);
        else { c.nombre = siguienteNombre(o); if (o.tipo === "opcion") { c.valorOn = siguienteValor(o); c.marcada = false; } E.m.items.push(c); }
        ult = c;
      }
      E.sel = ult.id;
    });
    cerrarVentana();
    aviso(`${n} copias`, { texto: "Deshacer", fn: deshacer });
  };
}
function pOtrasHojas(o) {
  const total = E.m.hojas.length;
  const v = ventana(`<div class="ventana-cab"><b>Copiar a otras hojas</b><button class="ico" id="cx">✕</button></div>
    <p class="pista-t">Va al mismo lugar en cada hoja.</p>
    <div class="campo-aj"><span>Hojas</span><div class="fila"><label class="mini">Desde <input type="number" id="hDe" min="1" max="${total}" value="${o.pagina + 2 > total ? 1 : o.pagina + 2}"></label><label class="mini">Hasta <input type="number" id="hA" min="1" max="${total}" value="${total}"></label></div></div>
    ${esLink(o) ? "" : interruptor("mismo", "Mismo nombre en todas (lo que se escribe en una aparece en todas)", false).replace('data-k="mismo"', 'id="hMismo"')}
    <button class="btn principal ancho grande" id="hOk">Copiar</button>`);
  $("#cx").onclick = cerrarVentana;
  $("#hOk").onclick = () => {
    const de = Math.max(1, Math.min(total, +$("#hDe").value || 1)) - 1, a = Math.max(1, Math.min(total, +$("#hA").value || total)) - 1;
    const mismo = !!$("#hMismo")?.checked;
    let n = 0;
    cambiar(() => {
      for (let p = Math.min(de, a); p <= Math.max(de, a); p++) {
        if (p === o.pagina) continue;
        const h0 = E.m.hojas[o.pagina], h1 = E.m.hojas[p];
        const dx = h1.caja[0] - h0.caja[0], dy = h1.caja[3] - h0.caja[3];
        const c = copiaDe(o, { pagina: p, rect: [o.rect[0] + dx, o.rect[1] + dy, o.rect[2] + dx, o.rect[3] + dy] });
        if (esLink(o)) E.m.links.push(c);
        else {
          if (!mismo) {
            if (o.tipo === "opcion") c.nombre = `${o.nombre}_h${p + 1}`;
            else if (o.tipo === "foto") c.nombre = nombreLibre(E.m, `foto_${o.formaFoto}`);
            else c.nombre = `${String(o.nombre).replace(/_h\d+$/, "")}_h${p + 1}`;
            if (E.m.items.some((x) => x.nombre === c.nombre && x.tipo !== "opcion")) c.nombre = nombreLibre(E.m, c.nombre);
          }
          E.m.items.push(c);
        }
        n++;
      }
    });
    cerrarVentana();
    aviso(`Copiado en ${n} ${n === 1 ? "hoja" : "hojas"}`, { texto: "Deshacer", fn: deshacer });
  };
}
function irAHoja(i) { const d = $(`.hoja[data-pag="${i}"]`); if (d) d.scrollIntoView({ behavior: "smooth", block: "start" }); }
function irACampo(o) {
  E.sel = o.id; refrescar();
  const d = $(`.hoja[data-pag="${o.pagina}"]`), cont = $("#hojas"); if (!d) return;
  const b = cajaPantalla(E.m.hojas[o.pagina], o.rect);
  cont.scrollTo({ top: d.offsetTop + b.y - cont.clientHeight / 3, left: Math.max(0, d.offsetLeft + b.x - cont.clientWidth / 3), behavior: "smooth" });
  setTimeout(() => { verHoja(o.pagina); refrescar(); }, 350);
}

/* ---------- revisar y arreglar ---------- */
function pRevisar() {
  const lista = revisar(E.m);
  const autos = lista.filter((d) => d.auto);
  const v = ventana(`<div class="ventana-cab"><b>Revisar</b><button class="ico" id="cx">✕</button></div>
    ${lista.length ? "" : `<div class="todo-bien">${svgIco('<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.5 2.5L16 9"/>')}<b>Todo en orden</b><p>Los campos y links están bien armados.</p></div>`}
    ${autos.length ? `<button class="btn principal ancho grande" id="arreglarTodo">Arreglar todo (${autos.reduce((a, d) => a + d.cuantos, 0)})</button>` : ""}
    <div class="diags">${lista.map((d) => `<div class="diag ${d.auto ? "" : "manual"}"><div><b>${esc(d.titulo)}</b><small>${esc(d.detalle)}</small></div><span class="cuantos">${d.cuantos}</span><div class="diag-b">${(d.items || d.links) ? `<button class="chico" data-ver="${d.id}">Ver</button>` : ""}${d.arreglar ? `<button class="chico activo" data-arr="${d.id}">${esc(d.boton || "Arreglar")}</button>` : ""}</div></div>`).join("")}</div>
    <p class="nota">Todo se puede deshacer.</p>`);
  $("#cx").onclick = cerrarVentana;
  const tras = (n) => { cerrarVentana(); aviso(n, { texto: "Deshacer", fn: deshacer }); };
  const at = $("#arreglarTodo"); if (at) at.onclick = () => { cambiar(() => { for (const d of autos) d.arreglar(); }); tras("Arreglado"); };
  v.querySelectorAll("[data-arr]").forEach((b) => (b.onclick = () => { const d = lista.find((x) => x.id === b.dataset.arr); cambiar(() => d.arreglar()); tras("Listo"); }));
  v.querySelectorAll("[data-ver]").forEach((b) => (b.onclick = () => {
    const d = lista.find((x) => x.id === b.dataset.ver), objs = d.items || d.links;
    E.verRevision = { objs: objs.map((x) => x.id), i: 0, titulo: d.titulo };
    cerrarVentana(); mostrarRecorrido();
  }));
}
function mostrarRecorrido() {
  const r = E.verRevision; if (!r) return;
  const o = buscar(r.objs[r.i]); if (!o) { E.verRevision = null; return; }
  irACampo(o);
  const p = $("#pista");
  p.innerHTML = `<span>${esc(r.titulo)} · ${r.i + 1} de ${r.objs.length}</span><button class="chico" id="recAnt" ${r.i ? "" : "disabled"}>‹</button><button class="chico" id="recSig" ${r.i < r.objs.length - 1 ? "" : "disabled"}>›</button><button class="chico activo" id="recListo">Listo</button>`;
  p.classList.remove("oculto");
  $("#recAnt").onclick = () => { r.i--; mostrarRecorrido(); };
  $("#recSig").onclick = () => { r.i++; mostrarRecorrido(); };
  $("#recListo").onclick = () => { E.verRevision = null; dibujarPista(); };
}

/* ---------- probar ---------- */
function prepararPrueba(capa) {
  capa.querySelectorAll(".campo").forEach((el) => {
    el.onclick = (e) => {
      const o = buscar(el.dataset.id); if (!o) return;
      const t = tipoDe(o);
      if (o.bloqueado) return aviso("Está bloqueado");
      if (t === "casilla") { E.prueba[o.id] = !(E.prueba[o.id] ?? o.marcada); refrescarUno(o); prepararPrueba(capa); }
      else if (t === "opcion") { for (const x of E.m.items) if (x.tipo === "opcion" && x.nombre === o.nombre) E.prueba[x.id] = false; E.prueba[o.id] = true; for (const i of renderizadas.keys()) dibujarCapa(i); }
      else if (t === "texto") escribirPrueba(el, o);
      else if (t === "lista") {
        const v = ventana(`<div class="ventana-cab"><b>${esc(o.nombre)}</b><button class="ico" id="cx">✕</button></div><div class="opciones-prueba">${(o.opciones || []).map((x) => `<button class="btn ancho" data-o="${esc(x)}">${esc(x)}</button>`).join("")}</div>`);
        $("#cx").onclick = cerrarVentana;
        v.querySelectorAll("[data-o]").forEach((b) => (b.onclick = () => { E.prueba[o.id] = b.dataset.o; cerrarVentana(); refrescarUno(o); prepararPrueba(capa); }));
      } else if (t === "foto") {
        const i = document.createElement("input"); i.type = "file"; i.accept = "image/*";
        i.onchange = () => { if (!i.files[0]) return; E.fotos[o.id] = URL.createObjectURL(i.files[0]); refrescarUno(o); prepararPrueba(capa); }; i.click();
      } else if (t === "link") {
        if (o.tipo === "pagina" && o.irA != null) irAHoja(o.irA);
        else if (o.tipo === "web" && o.url) window.open(normalizarURL(o.url), "_blank", "noopener");
        else if (o.tipo === "mail" && o.url) location.href = "mailto:" + o.url;
        else aviso("Este link no va a ningún lado");
      }
    };
  });
}
function escribirPrueba(el, o) {
  if (el.querySelector("textarea,input")) return;
  const tag = o.varias ? "textarea" : "input";
  const inp = document.createElement(tag);
  inp.className = "escribir"; inp.value = E.prueba[o.id] ?? o.valor ?? "";
  if (o.max) inp.maxLength = o.max;
  inp.style.fontSize = Math.max(10, Math.min((o.tam || alto(o.rect) * 0.7) * E.escala, el.clientHeight * 0.85)) + "px";
  inp.style.color = o.color || "#2F2A36";
  el.innerHTML = ""; el.append(inp); inp.focus();
  inp.onblur = () => { E.prueba[o.id] = inp.value; refrescarUno(o); prepararPrueba(el.parentElement || $(`.capa[data-pag="${o.pagina}"]`)); };
  inp.onkeydown = (e) => { if (e.key === "Enter" && tag === "input") inp.blur(); };
}

/* ---------- guardar ---------- */
async function guardar() {
  const b = $("#guardar"); b.disabled = true; b.textContent = "Guardando…";
  try {
    const bytes = await guardarPDF(E.m);
    const nombre = E.m.nombre.toLowerCase().endsWith(".pdf") ? E.m.nombre : E.m.nombre + ".pdf";
    await guardarArchivo(new Blob([bytes], { type: "application/pdf" }), nombre);
    aviso(NATIVO ? "Listo" : "PDF guardado en Descargas");
  } catch (err) { console.error(err); aviso("No se pudo guardar: " + (err.message || "error")); }
  finally { b.disabled = false; b.textContent = "Guardar PDF"; }
}

/* ---------- teclado ---------- */
document.addEventListener("keydown", (e) => {
  if (!E.m || !$("#hojas")) return;
  const escribiendo = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "");
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key.toLowerCase() === "z" && !escribiendo) { e.preventDefault(); e.shiftKey ? rehacer() : deshacer(); return; }
  if (mod && e.key.toLowerCase() === "y" && !escribiendo) { e.preventDefault(); rehacer(); return; }
  if (mod && e.key.toLowerCase() === "s") { e.preventDefault(); guardar(); return; }
  if (escribiendo) return;
  if (e.key === "Escape") { if (!$("#velo").classList.contains("oculto")) cerrarVentana(); else if (E.herr !== "elegir") elegirHerramienta("elegir"); else if (E.sel) { E.sel = null; refrescar(); } return; }
  const o = buscar(E.sel); if (!o) return;
  if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); borrar(o); }
  else if (mod && e.key.toLowerCase() === "d") { e.preventDefault(); duplicar(o); }
  else if (e.key.startsWith("Arrow")) {
    e.preventDefault();
    const h = E.m.hojas[o.pagina], paso = (e.shiftKey ? 10 : 1) * E.escala;
    const [ax, ay] = aPantalla(h, o.rect[0], o.rect[1]);
    const d = { ArrowLeft: [-paso, 0], ArrowRight: [paso, 0], ArrowUp: [0, -paso], ArrowDown: [0, paso] }[e.key];
    const p = aPDF(h, ax + d[0], ay + d[1]), dx = p[0] - o.rect[0], dy = p[1] - o.rect[1];
    cambiar(() => { o.rect = [o.rect[0] + dx, o.rect[1] + dy, o.rect[2] + dx, o.rect[3] + dy]; }, { grupo: o.id + "mover", redibujar: false });
    refrescarUno(o);
  }
});

/* ---------- modo sin internet ---------- */
if (!NATIVO && "serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});

// abrir con doble clic (app instalada en la compu)
if ("launchQueue" in window) window.launchQueue.setConsumer(async (p) => { const h = p.files?.[0]; if (h) abrirArchivo(await h.getFile()); });

mostrar();
