// Editor Todo en Uno: pantalla principal.
import * as P from "./proyecto.js";
import * as M from "./medios.js";
import * as R from "./render.js";
import * as L from "./letras.js";
import * as S from "./subs.js";
import { crearLinea } from "./linea.js";
import { exportar, cuadroPng } from "./exportar.js";
import { NATIVO, guardarArchivo, guardarVarios, leerCompartido } from "./nativo.js";
import * as T from "./traer.js";
import * as G from "./grabar.js";
import * as TD from "./tanda.js";
import * as MV from "./movimiento.js";
import * as X from "./extras.js";
import * as PK from "./packs.js";
import { tomarPendientes } from "./al-editor.js";
import * as C from "./color.js";
import * as AD from "./adobe.js";
import * as LT from "./lottie.js";

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...hijos) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") e.className = v; else if (k === "html") e.innerHTML = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else if (v !== undefined && v !== null && v !== false) e.setAttribute(k, v === true ? "" : v);
  }
  for (const h of hijos.flat()) if (h !== null && h !== undefined && h !== false) e.append(h.nodeType ? h : document.createTextNode(h));
  return e;
};
const esCelu = () => !matchMedia("(min-width: 900px)").matches;
const fmt = (s) => { s = Math.max(0, s); const m = Math.floor(s / 60); return `${m}:${(s % 60).toFixed(1).padStart(4, "0")}`; };

function aviso(t, ms = 2600) { const a = $("aviso"); a.textContent = t; a.classList.remove("oculto"); clearTimeout(a._t); if (ms) a._t = setTimeout(() => a.classList.add("oculto"), ms); }

const estado = {
  proyecto: null, sel: null, t: 0, reproduciendo: false,
  deshacer: [], rehacer: [],
  historial() { this.deshacer.push(JSON.stringify(this.proyecto)); if (this.deshacer.length > 80) this.deshacer.shift(); this.rehacer = []; },
};
let linea = null;

/* ===================== Inicio ===================== */
function dibujarFormatos() {
  const c = $("formatos"); c.innerHTML = "";
  for (const f of P.FORMATOS) {
    const k = 48 / Math.max(f.ancho, f.alto);
    c.append(el("button", { class: "formato", onclick: () => crear(f) },
      el("div", { class: "forma", style: `width:${f.ancho * k}px;height:${f.alto * k}px` }),
      el("b", {}, f.nombre), el("small", {}, f.uso)));
  }
}
function dibujarFormatosImg() {
  const c = $("formatosImg"); c.innerHTML = "";
  const logo = el("input", { type: "file", accept: "image/*,.svg", hidden: true, onchange: (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) crearLogo(f); } });
  c.append(el("label", { class: "formato" }, logo, el("div", { class: "forma", style: "width:40px;height:40px;border-radius:50%" }), el("b", {}, "Logo animado"), el("small", {}, "Subí tu logo y elegí cómo se mueve")));
  for (const f of P.IMAGENES) {
    const k = 48 / Math.max(f.ancho, f.alto);
    c.append(el("button", { class: "formato" + (f.paginas > 1 ? " img" : ""), onclick: () => crearImagenes(f) },
      el("div", { class: "forma", style: `width:${f.ancho * k * (f.paginas > 1 ? 1.6 : 1)}px;height:${f.alto * k}px` }),
      el("b", {}, f.nombre), el("small", {}, f.uso)));
  }
}
async function crearLogo(file) {
  const p = P.proyectoNuevo({ ancho: 1080, alto: 1080 }, "Logo animado"); p.fondo = "#ffffff";
  await P.guardarProyecto(p); await abrir(p.id);
  const m = await M.importar(file);
  cambio(() => {
    const c = P.clipBase("imagen", { medioId: m.id, ini: 0, dur: 3, ajuste: "ajustar", escala: 0.6 });
    estado.proyecto.pistas[0].clips.push(c); X.ponerEfecto(c, X.EFECTOS_INCLUIDOS[0]); estado.sel = c.id;
  });
  dibujarBiblioteca(); abrirInspector();
  setTimeout(() => { const d = $("secEfectos"); if (d) { d.open = true; d.scrollIntoView({ block: "start" }); } }, 300);
  aviso("Probá los efectos de logo en Efectos guardados", 4000);
}
async function crearImagenes(f) {
  const p = P.proyectoNuevo(f, f.paginas > 1 ? "Carrusel sin nombre" : f.nombre + " sin nombre");
  p.imagenes = true; p.paginas = f.paginas; p.fondo = "#ffffff";
  await P.guardarProyecto(p);
  abrir(p.id);
}
async function dibujarProyectos() {
  const c = $("proyectos"); c.innerHTML = "";
  const l = await P.listarProyectos();
  if (!l.length) c.append(el("div", { class: "vacio" }, "Todavía no hay proyectos."));
  for (const p of l) {
    const d = el("div", { class: "proyecto", onclick: () => abrir(p.id) },
      el("b", {}, p.nombre), el("small", {}, `${p.imagenes ? (p.paginas > 1 ? p.paginas + " páginas · " : "Imagen · ") : ""}${p.ancho}×${p.alto} · ${new Date(p.editado).toLocaleDateString("es-AR")}`),
      el("button", { class: "ico mas", title: "Más", onclick: (e) => { e.stopPropagation(); menuProyecto(p); } }, "⋯"));
    c.append(d);
  }
}
async function menuProyecto(p) {
  const r = prompt(`"${p.nombre}"\n1 = Duplicar\n2 = Borrar`, "");
  if (r === "1") { const n = JSON.parse(JSON.stringify(p)); n.id = P.uid(); n.nombre = p.nombre + " (copia)"; n.creado = Date.now(); await P.guardarProyecto(n); dibujarProyectos(); }
  if (r === "2" && confirm(`¿Borrar "${p.nombre}"?`)) { await P.borrarProyecto(p.id); dibujarProyectos(); }
}
async function crear(f) {
  const p = P.proyectoNuevo(f);
  await P.guardarProyecto(p);
  abrir(p.id);
}
$("crearOtro").onclick = () => {
  const a = Math.max(64, Math.min(3840, +$("anchoNuevo").value || 1080)), h = Math.max(64, Math.min(3840, +$("altoNuevo").value || 1920));
  crear({ ancho: a - a % 2, alto: h - h % 2 });
};

/* ===================== Abrir proyecto ===================== */
async function abrir(id) {
  const p = await P.leerProyecto(id);
  if (!p) return aviso("No encontré ese proyecto");
  estado.proyecto = p; estado.sel = null; estado.t = 0; estado.deshacer = []; estado.rehacer = [];
  await M.cargarTodos(p);
  if (JSON.stringify(p.pistas).includes('"tipo":"lottie"')) await LT.cargar().catch(() => aviso("No pude cargar el lector de animaciones"));
  $("inicio").classList.add("oculto"); $("editor").classList.remove("oculto");
  $("nombreProyecto").value = p.nombre;
  history.pushState({ editor: true }, "");
  if (!linea) linea = crearLinea({
    cont: $("pistas"), estado,
    cambio: (fn) => cambio(fn),
    seleccionar: (id) => seleccionar(id),
    irA: (t) => irA(t),
    alterno: () => { dibujarVista(); },
    alZoom: (v) => { $("zoom").value = v; },
  });
  if (!esCelu()) abrirPanel("archivos"); else cerrarPaneles();
  $("transporte").classList.toggle("oculto", !!p.imagenes); $("paginador").classList.toggle("oculto", !p.imagenes);
  if (p.imagenes) estado.t = P.PAG / 2;
  ajustarMarco(); todo(); dibujarPaginador();
  dibujarBiblioteca();
}
function volver() {
  pausar();
  guardarYa();
  $("editor").classList.add("oculto"); $("inicio").classList.remove("oculto");
  estado.proyecto = null;
  dibujarProyectos(); dibujarPlantillas();
}
$("volver").onclick = () => history.back();
window.addEventListener("popstate", () => { if (estado.proyecto) volver(); });

/* ===================== Cambios, guardado, deshacer ===================== */
let tGuardar = 0;
function guardar() { clearTimeout(tGuardar); tGuardar = setTimeout(guardarYa, 700); }
function guardarYa() { clearTimeout(tGuardar); if (estado.proyecto) P.guardarProyecto(estado.proyecto).catch(e => aviso("No se pudo guardar: " + e.message)); }
/* fotogramas clave: los valores del clip siguen al cursor, y al cambiarlos se guarda un fotograma */
function syncClave(c) {
  if (!c?.claves?.length) return;
  const lt = estado.t - c.ini; if (lt < 0 || lt > c.dur) return;
  const v = MV.valoresClave(c, lt); for (const p of MV.PROPS) c[p] = v[p];
}
function autoClave(c) {
  if (!c?.claves?.length) return false;
  const lt = estado.t - c.ini; if (lt < 0 || lt > c.dur) return false;
  const v = MV.valoresClave(c, lt);
  if (MV.PROPS.some(p => Math.abs((c[p] ?? 0) - v[p]) > 1e-4)) { MV.fijarClave(c, lt); return true; }
  return false;
}
function cambio(fn) {
  if (fn) {
    estado.historial();
    const c0 = clipSel(), antes = c0 && MV.PROPS.map(k => c0[k]);
    fn();
    // si el cambio movió, agrandó o giró el clip, se guarda en el fotograma clave de este momento
    const c1 = clipSel(); if (c1 && c1 === c0 && MV.PROPS.some((k, i) => c1[k] !== antes[i])) autoClave(c1);
  }
  guardar(); todo();
}
function todo() {
  if (!estado.proyecto) return;
  linea.dibujar(); dibujarInspector(); dibujarVista(); actualizarTiempos();
  if (!$("p-subtitulos").classList.contains("oculto")) dibujarSubs();
}
function deshacer() {
  if (!estado.deshacer.length) return aviso("Nada para deshacer");
  estado.rehacer.push(JSON.stringify(estado.proyecto));
  estado.proyecto = JSON.parse(estado.deshacer.pop()); guardar(); todo();
}
function rehacer() {
  if (!estado.rehacer.length) return;
  estado.deshacer.push(JSON.stringify(estado.proyecto));
  estado.proyecto = JSON.parse(estado.rehacer.pop()); guardar(); todo();
}
$("deshacer").onclick = deshacer; $("rehacer").onclick = rehacer;
$("nombreProyecto").onchange = (e) => cambio(() => { estado.proyecto.nombre = e.target.value.trim() || "Video sin nombre"; });

/* ===================== Vista previa ===================== */
const vista = $("vista"), ctx = vista.getContext("2d");
function ajustarMarco() {
  const p = estado.proyecto; if (!p) return;
  const esc = $("escenario"), aw = esc.clientWidth - 20, ah = esc.clientHeight - 20;
  if (aw <= 0 || ah <= 0) return;
  const k = Math.min(aw / p.ancho, ah / p.alto);
  const w = Math.max(40, Math.floor(p.ancho * k)), h = Math.max(40, Math.floor(p.alto * k));
  $("marco").style.width = w + "px"; $("marco").style.height = h + "px";
  const dpr = Math.min(2, devicePixelRatio || 1);
  vista.width = Math.min(p.ancho, Math.round(w * dpr)); vista.height = Math.round(vista.width * p.alto / p.ancho);
  dibujarVista();
}
new ResizeObserver(() => ajustarMarco()).observe($("escenario"));

function dibujarVista() {
  const p = estado.proyecto; if (!p) return;
  R.dibujarCuadro(ctx, p, estado.t, R.fuenteVista);
  marcarSeleccion();
  pedirMedidor();
}
/* medidores de color: se actualizan con la vista, como mucho 8 veces por segundo */
let medidor = null, tMedidor = 0, medidorPend = false;
function pedirMedidor() {
  if (!medidor || !medidor.lienzo.isConnected) return;
  const ahora = performance.now();
  if (ahora - tMedidor < 120) { if (!medidorPend) { medidorPend = true; setTimeout(() => { medidorPend = false; pedirMedidor(); }, 130); } return; }
  tMedidor = ahora; C.medir(vista, medidor.lienzo, medidor.tipo);
}
function actualizarTiempos() {
  $("tiempo").textContent = fmt(estado.t);
  $("duracion").textContent = fmt(P.duracionTotal(estado.proyecto));
  $("play").textContent = estado.reproduciendo ? "❚❚" : "▶";
  linea?.moverCursor();
}

function clipsActivos(t) {
  const out = [];
  for (const pi of estado.proyecto.pistas) for (const c of pi.clips) if (t >= c.ini && t < c.ini + c.dur) out.push({ c, pi });
  return out;
}
/* bajar la música cuando hay voz: se calcula una vez y se usa en la vista previa */
let vozPrev = null, vozClave = "", vozCalc = false;
async function actualizarVozPrev() {
  const p = estado.proyecto; if (!p) return;
  const planos = P.clipsPlanos(p).filter(x => !x.pi.muda && (x.c.tipo === "audio" || x.c.tipo === "video") && x.c.medioId && x.c.vol > 0).map(x => x.c);
  if (!planos.some(c => c.bajarConVoz > 0)) { vozPrev = null; vozClave = ""; return; }
  const voces = planos.filter(c => !(c.bajarConVoz > 0));
  const clave = JSON.stringify(voces.map(c => [c.medioId, c.ini, c.dur, c.entrada, c.vel, c.vol]));
  if (clave === vozClave || vozCalc) return;
  vozCalc = true;
  try {
    const bufs = new Map(); for (const c of voces) bufs.set(c, await M.sonido(c.medioId));
    const { actividadVoz } = await import("./audio.js");
    vozPrev = actividadVoz(voces, bufs, P.duracionTotal(p) + 1); vozClave = clave;
  } finally { vozCalc = false; }
}
/** Lleva cada reproductor al lugar justo. */
function sincronizarMedios(forzar = false) {
  const p = estado.proyecto, t = estado.t;
  const activos = new Set();
  const quietos = new Map(MV.congeladosEn(p, t).map(x => [x.c.id, x.lt]));
  for (const { c, pi } of P.clipsPlanos(p)) {
    if (c.tipo !== "video" && c.tipo !== "audio") continue;
    const el = c.tipo === "video" ? M.videoDe(c) : M.audioDe(c);
    if (!el) continue;
    if (quietos.has(c.id) && (t < c.ini || t >= c.ini + c.dur)) {
      // quieto en una transición: primer o último cuadro
      if (!el.paused) el.pause();
      const fq = MV.tiempoFuente(c, quietos.get(c.id));
      if (Math.abs(el.currentTime - fq) > 0.04) { el.currentTime = fq; el.addEventListener("seeked", dibujarVista, { once: true }); }
      continue;
    }
    const activo = t >= c.ini && t < c.ini + c.dur && !(pi.tipo === "visual" && pi.oculta && c.tipo === "video" && c.vol === 0);
    if (!activo) { if (!el.paused) el.pause(); continue; }
    activos.add(c.id);
    const fuente = MV.tiempoFuente(c, t - c.ini);
    const mudo = pi.muda || c.vol === 0 || !!c.rampa || !!c.invertir;
    if (c.invertir) { if (!el.paused) el.pause(); if (Math.abs(el.currentTime - fuente) > (estado.reproduciendo ? 0.12 : 0.04)) { el.currentTime = fuente; el.addEventListener("seeked", dibujarVista, { once: true }); } continue; }
    el.muted = mudo; el.volume = Math.max(0, Math.min(1, c.vol * (c.bajarConVoz > 0 && vozPrev ? 1 - c.bajarConVoz * (vozPrev[Math.floor(t * 50)] || 0) : 1)));
    const vel = Math.max(0.0625, Math.min(16, MV.velEn(c, t - c.ini)));
    if (Math.abs(el.playbackRate - vel) > 0.01) el.playbackRate = vel;
    if (estado.reproduciendo) {
      if (el.paused) { el.currentTime = fuente; el.play().catch(() => {}); }
      else if (Math.abs(el.currentTime - fuente) > 0.3) el.currentTime = fuente;
    } else {
      if (!el.paused) el.pause();
      if (forzar || Math.abs(el.currentTime - fuente) > 0.04) {
        el.currentTime = fuente;
        if (c.tipo === "video") el.addEventListener("seeked", dibujarVista, { once: true });
      }
    }
  }
}
let ultimo = 0, raf = 0;
function bucle(ts) {
  if (!estado.reproduciendo) return;
  const dt = ultimo ? (ts - ultimo) / 1000 : 0; ultimo = ts;
  estado.t += dt;
  const fin = P.duracionTotal(estado.proyecto);
  if (estado.t >= fin) { estado.t = fin; pausar(); }
  sincronizarMedios();
  dibujarVista(); actualizarTiempos();
  if (marcando) marcando.tick();
  raf = requestAnimationFrame(bucle);
}
function reproducir() {
  actualizarVozPrev().catch(() => {});
  const fin = P.duracionTotal(estado.proyecto);
  if (fin <= 0) return aviso("Sumá algo al video primero");
  if (estado.t >= fin - 0.05) estado.t = 0;
  estado.reproduciendo = true; ultimo = 0; sincronizarMedios(); raf = requestAnimationFrame(bucle); actualizarTiempos();
}
function pausar() {
  estado.reproduciendo = false; cancelAnimationFrame(raf);
  for (const [, e] of M.todosLosReproductores()) e.pause();
  if (estado.proyecto) actualizarTiempos();
}
$("play").onclick = () => estado.reproduciendo ? pausar() : reproducir();
function irA(t, sinRedibujar) {
  estado.t = Math.max(0, t);
  if (!estado.reproduciendo) sincronizarMedios();
  dibujarVista(); actualizarTiempos();
  if (marcarSubActual) marcarSubActual();
  if (estado.proyecto?.imagenes) dibujarPaginador();
  const sc = $("secClaves"), cs = clipSel(); if (sc && cs && !estado.reproduciendo) sc.replaceWith(seccionClaves(cs));
}

/* ===================== Tocar y mover en la vista ===================== */
function clipEnPunto(x, y) {
  const lista = [];
  for (const pi of estado.proyecto.pistas) if (pi.tipo === "visual" && !pi.oculta) for (const c of pi.clips) if (estado.t >= c.ini && estado.t < c.ini + c.dur) lista.push(c);
  for (let i = lista.length - 1; i >= 0; i--) {
    const c = lista[i], b = R.cajaDe(ctx, estado.proyecto, MV.enMomento(c, estado.t - c.ini));
    const a = -(c.rot || 0) * Math.PI / 180, dx = x - b.cx, dy = y - b.cy;
    const rx = dx * Math.cos(a) - dy * Math.sin(a), ry = dx * Math.sin(a) + dy * Math.cos(a);
    if (Math.abs(rx) <= b.w / 2 && Math.abs(ry) <= b.h / 2) return c;
  }
  return null;
}
function clipSel() { const r = estado.sel && !String(estado.sel).startsWith("sub:") ? P.buscarClip(estado.proyecto, estado.sel) : null; return r?.clip || null; }
function marcarSeleccion() {
  const c = clipSel(), s = $("seleccion");
  if (!c || c.tipo === "audio" || estado.t < c.ini || estado.t >= c.ini + c.dur) return s.classList.add("oculto");
  if (!tocando && !estado.arrastrando) syncClave(c);
  const b = R.cajaDe(ctx, estado.proyecto, MV.enMomento(c, estado.t - c.ini)), k = $("marco").clientWidth / vista.width;
  s.classList.remove("oculto");
  s.style.width = b.w * k + "px"; s.style.height = b.h * k + "px";
  s.style.left = (b.cx - b.w / 2) * k + "px"; s.style.top = (b.cy - b.h / 2) * k + "px";
  s.style.transform = `rotate(${c.rot || 0}deg)`;
}
(function gestosVista() {
  const marco = $("marco"), dedos = new Map();
  let inicio = null;
  const punto = (e) => { const r = vista.getBoundingClientRect(); return [(e.clientX - r.left) * vista.width / r.width, (e.clientY - r.top) * vista.height / r.height]; };
  marco.addEventListener("pointerdown", (e) => {
    if (!estado.proyecto) return;
    marco.setPointerCapture(e.pointerId);
    dedos.set(e.pointerId, punto(e));
    const modo = e.target.classList.contains("esc") ? "esc" : e.target.classList.contains("rot") ? "rot" : "mover";
    let c = clipSel();
    if (modo === "mover" && dedos.size === 1) {
      const [x, y] = punto(e); const t = clipEnPunto(x, y);
      if (t && t !== c) { seleccionar(t.id); c = t; }
      if (!t) { seleccionar(null); inicio = null; return; }
    }
    if (!c) return;
    const b = R.cajaDe(ctx, estado.proyecto, c);
    estado.arrastrando = true;
    inicio = { modo, c, p: punto(e), x: c.x, y: c.y, escala: c.escala, rot: c.rot || 0, cx: b.cx, cy: b.cy, guardado: false, d0: 0 };
    if (dedos.size === 2) { const [a, bb] = [...dedos.values()]; inicio.modo = "pellizco"; inicio.d0 = Math.hypot(a[0] - bb[0], a[1] - bb[1]); inicio.ang0 = Math.atan2(bb[1] - a[1], bb[0] - a[0]); }
  });
  marco.addEventListener("pointermove", (e) => {
    if (!dedos.has(e.pointerId)) return;
    dedos.set(e.pointerId, punto(e));
    if (!inicio) return;
    const c = inicio.c, [x, y] = punto(e), W = vista.width, H = vista.height;
    if (!inicio.guardado) { estado.historial(); inicio.guardado = true; }
    if (inicio.modo === "mover" && dedos.size === 1) {
      let nx = inicio.x + (x - inicio.p[0]) / W, ny = inicio.y + (y - inicio.p[1]) / H;
      if (Math.abs(nx - 0.5) < 0.015) nx = 0.5; if (Math.abs(ny - 0.5) < 0.012) ny = 0.5; // imán al centro
      c.x = nx; c.y = ny;
    } else if (inicio.modo === "esc") {
      const d0 = Math.hypot(inicio.p[0] - inicio.cx, inicio.p[1] - inicio.cy), d1 = Math.hypot(x - inicio.cx, y - inicio.cy);
      c.escala = Math.max(0.05, inicio.escala * d1 / Math.max(1, d0));
    } else if (inicio.modo === "rot") {
      let a = Math.atan2(y - inicio.cy, x - inicio.cx) * 180 / Math.PI + 90;
      for (const s of [0, 90, 180, -90, -180]) if (Math.abs(a - s) < 4) a = s;
      c.rot = Math.round(a);
    } else if (inicio.modo === "pellizco" && dedos.size === 2) {
      const [a, b] = [...dedos.values()];
      c.escala = Math.max(0.05, inicio.escala * Math.hypot(a[0] - b[0], a[1] - b[1]) / Math.max(1, inicio.d0));
      c.rot = Math.round(inicio.rot + (Math.atan2(b[1] - a[1], b[0] - a[0]) - inicio.ang0) * 180 / Math.PI);
    }
    autoClave(c);
    dibujarVista();
  });
  const fin = (e) => { dedos.delete(e.pointerId); if (dedos.size === 0) estado.arrastrando = false; if (inicio && dedos.size === 0) { if (inicio.guardado) { guardar(); dibujarInspector(); linea.dibujar(); } inicio = null; } };
  marco.addEventListener("pointerup", fin); marco.addEventListener("pointercancel", fin);
  marco.addEventListener("dblclick", () => { if (clipSel()) abrirInspector(); });
  marco.addEventListener("wheel", (e) => { const c = clipSel(); if (!c) return; e.preventDefault(); estado.historial(); c.escala = Math.max(0.05, c.escala * (e.deltaY < 0 ? 1.06 : 0.94)); autoClave(c); dibujarVista(); guardar(); }, { passive: false });
})();

/* ===================== Selección ===================== */
function seleccionar(id) {
  estado.sel = id;
  linea.dibujar(); dibujarInspector(); marcarSeleccion();
  if (!id) cerrarInspector();
}
function abrirInspector() { $("inspector").classList.add("abierto"); cerrarPaneles(); }
function cerrarInspector() { $("inspector").classList.remove("abierto"); }
$("cerrarInsp").onclick = cerrarInspector;
$("espejarSel").onclick = () => {
  const c = clipSel();
  if (!c || !["video", "imagen", "texto"].includes(c.tipo)) return aviso("Tocá un video, foto o texto primero");
  cambio(() => { c.espejoH = !c.espejoH; });
};
$("editarSel").onclick = () => { if (!estado.sel) return aviso("Tocá un clip primero"); abrirInspector(); };

/* ===================== Paneles ===================== */
function abrirPanel(nombre) {
  document.querySelectorAll("#pestanas button").forEach(b => b.classList.toggle("activa", b.dataset.panel === nombre));
  document.querySelectorAll(".paneles .panel").forEach(p => p.classList.toggle("oculto", p.id !== "p-" + nombre));
  if (nombre === "subtitulos") dibujarSubs();
  if (nombre === "herramientas") dibujarHerramientas();
  if (nombre === "textos") dibujarTextos();
  if (nombre === "grabar") dibujarGrabar();
  if (esCelu()) cerrarInspector();
}
function cerrarPaneles() {
  document.querySelectorAll(".paneles .panel").forEach(p => p.classList.add("oculto"));
  document.querySelectorAll("#pestanas button").forEach(b => b.classList.remove("activa"));
}
document.querySelectorAll("#pestanas button").forEach(b => b.onclick = () => {
  const abierto = !$("p-" + b.dataset.panel).classList.contains("oculto");
  if (abierto && esCelu()) cerrarPaneles(); else abrirPanel(b.dataset.panel);
});
// en el celu, tocar la vista o la línea cierra la hoja abierta
["escenario", "linea"].forEach(id => $(id).addEventListener("pointerdown", () => { if (esCelu()) cerrarPaneles(); }));

/* ===================== Archivos ===================== */
let eligiendo = null; // Set de ids cuando se eligen archivos para borrar
let filtroBiblio = "";
async function dibujarBiblioteca() {
  const c = $("biblioteca"); c.innerHTML = "";
  const todos = (await P.listarMedios()).sort((a, b) => b.creado - a.creado);
  const packs = [...new Set(todos.map(m => m.pack).filter(Boolean))];
  const cats = [...new Set(todos.map(m => m.categoria).filter(Boolean))];
  const f = $("filtroBiblio"); f.innerHTML = "";
  if (packs.length || cats.length) {
    const op = [["", "Todo"], ["subidas", "Mis subidas"], ...cats.map(k => ["cat:" + k, PK.CATEGORIAS[k] || k]), ...packs.map(k => ["pack:" + k, "📦 " + k])];
    if (!op.some(([k]) => k === filtroBiblio)) filtroBiblio = "";
    f.append(...op.map(([k, n]) => el("button", { class: filtroBiblio === k ? "activo" : "", onclick: () => { filtroBiblio = k; eligiendo = null; dibujarBiblioteca(); } }, n)));
    if (filtroBiblio.startsWith("pack:")) f.append(el("button", { onclick: async () => { const n = filtroBiblio.slice(5); aviso("Armando el pack…", 0); bajar(await PK.bajarPack(n), n + ".zip"); aviso("Listo"); } }, "⬇ Bajar este pack"));
  }
  const lista = todos.filter(m => !filtroBiblio || (filtroBiblio === "subidas" ? !m.pack : filtroBiblio.startsWith("cat:") ? m.categoria === filtroBiblio.slice(4) : m.pack === filtroBiblio.slice(5)));
  const barra = el("div", { class: "fila", style: "grid-column:1/-1;justify-content:space-between" });
  if (lista.length) {
    if (!eligiendo) barra.append(el("span", { class: "aviso-chico" }, `${lista.length} archivos`), el("button", { class: "chico", onclick: () => { eligiendo = new Set(); dibujarBiblioteca(); } }, "Elegir para borrar"));
    else barra.append(
      el("button", { class: "chico", onclick: () => { eligiendo = eligiendo.size === lista.length ? new Set() : new Set(lista.map(m => m.id)); dibujarBiblioteca(); } }, eligiendo.size === lista.length ? "Ninguno" : "Todos"),
      el("button", { class: "chico", onclick: () => { eligiendo = null; dibujarBiblioteca(); } }, "Cancelar"),
      el("button", { class: "chico peligro", onclick: () => borrarElegidos(lista) }, `Borrar ${eligiendo.size || ""}`.trim()));
    c.append(barra);
  }
  if (!lista.length) c.append(el("div", { class: "vacio", style: "grid-column:1/-1" }, "Todavía no subiste nada."));
  for (const m of lista) {
    const u = M.miniUrl(m);
    const elegido = eligiendo?.has(m.id);
    const d = el("div", { class: "medio" + (elegido ? " sel" : "") + (m.categoria === "transicion" ? " transicion" : ""), style: u ? `background-image:url(${u})` : "", onclick: () => {
        if (eligiendo) { elegido ? eligiendo.delete(m.id) : eligiendo.add(m.id); dibujarBiblioteca(); } else usarRecurso(m);
      } },
      m.categoria && m.pack ? el("span", { class: "cat" }, (PK.CATEGORIAS[m.categoria] || "").split(" ")[0]) : null,
      el("span", { class: "tipo" }, m.tipo === "video" ? "🎬" : m.tipo === "imagen" ? "🖼" : "🎵"),
      m.tipo !== "imagen" ? el("small", {}, fmt(m.dur)) : null,
      m.tipo === "audio" ? el("span", { class: "nom" }, m.nombre) : null,
      eligiendo ? el("span", { class: "tilde" }, elegido ? "✓" : "") :
      m.tipo !== "audio" ? el("button", { class: "enc", onclick: (e) => { e.stopPropagation(); sumarMedio(m, true); } }, "Encima") : null);
    c.append(d);
  }
}
/** Tocar un archivo: los recursos de packs van a su lugar (transición en el corte, encima, sonido). */
async function usarRecurso(m) {
  if (m.categoria === "transicion" && m.tipo !== "audio") return ponerTransicion(m);
  const encima = (m.categoria === "encima" || m.categoria === "sticker") && m.tipo !== "audio";
  await sumarMedio(m, encima);
  const c = clipSel();
  if (c && c.medioId === m.id) cambio(() => { aplicarAjustes(c, m); if (encima && !m.ajustes && m.tipo === "video") { c.fusion = "pantalla"; c.ajuste = "llenar"; c.escala = 1; } });
}
const CAMPOS_RECURSO = ["fusion", "croma", "escala", "x", "y", "rot", "opac", "ajuste", "filtro", "mascara", "brillo", "animEntrada", "durEntrada", "animSalida", "durSalida", "animBucle", "bucleVel", "vel", "vol", "claves"];
function aplicarAjustes(c, m) {
  if (!m.ajustes) return;
  for (const k of CAMPOS_RECURSO) if (m.ajustes[k] !== undefined) c[k] = JSON.parse(JSON.stringify(m.ajustes[k]));
  if (m.ajustes.claves?.length && m.ajustes.durOriginal) c.claves = m.ajustes.claves.map(k => ({ ...k, t: +(k.t / m.ajustes.durOriginal * c.dur).toFixed(3) }));
}
/** Pone un video o imagen de transición en el corte más cercano al cursor. */
async function ponerTransicion(m) {
  const p = estado.proyecto; if (!p) return;
  const principal = p.pistas.find(x => x.tipo === "visual");
  const cortes = principal.clips.flatMap(c => [c.ini, c.ini + c.dur]).filter((t, i, a) => principal.clips.some(c => Math.abs(c.ini - t) < 0.05) && principal.clips.some(c => Math.abs(c.ini + c.dur - t) < 0.05));
  const corte = cortes.length ? cortes.reduce((a, b) => Math.abs(b - estado.t) < Math.abs(a - estado.t) ? b : a) : estado.t;
  await M.cargar(m.id);
  const dur = m.tipo === "video" ? m.dur : 1;
  cambio(() => {
    const c = P.clipBase(m.tipo, { medioId: m.id, ini: Math.max(0, corte - dur / 2), dur, ajuste: "llenar", vol: m.tipo === "video" ? 0.8 : 1 });
    if (!m.ajustes && m.tipo === "video") c.fusion = "pantalla";
    aplicarAjustes(c, m);
    const pi = pistaLibre("visual", c.ini, c.dur, pistaPor("Encima", "visual"));
    pi.clips.push(c); estado.sel = c.id;
  });
  aviso(cortes.length ? "Transición puesta en el corte" : "No hay cortes: la puse en el cursor", 3000);
}
async function guardarComoRecurso(c, categoria) {
  const m = await P.leerMedio(c.medioId); if (!m) return;
  const aj = {}; for (const k of CAMPOS_RECURSO) if (c[k] !== undefined) aj[k] = JSON.parse(JSON.stringify(c[k]));
  if (aj.claves?.length) aj.durOriginal = c.dur;
  const n = prompt("Nombre", m.nombre.replace(/\.[^.]+$/, "")); if (!n) return;
  const ext = m.nombre.match(/\.[a-z0-9]{2,5}$/i)?.[0] || "";
  const copia = { ...m, id: P.uid(), nombre: n.slice(0, 40) + ext, pack: "Mis recursos", categoria, ajustes: aj, creado: Date.now() };
  delete copia._mini;
  await P.guardarMedio(copia); await M.cargar(copia.id);
  aviso(categoria === "transicion" ? "Guardada en Mis recursos › Transiciones" : "Guardado en Mis recursos", 3500); dibujarBiblioteca();
}
$("subirPack").onchange = async (e) => {
  const fs = [...e.target.files]; e.target.value = ""; if (!fs.length) return;
  const sug = fs.length === 1 ? fs[0].name.replace(/\.[^.]+$/, "") : "Mi pack";
  const n = (prompt("Nombre del pack", sug) || sug).slice(0, 40);
  try {
    const r = await PK.subirPack(fs, n, (t) => aviso(t, 0));
    aviso([r.medios && `${r.medios} ${r.medios === 1 ? "recurso" : "recursos"}`, r.letras && `${r.letras} ${r.letras === 1 ? "letra" : "letras"}`, r.efectos && `${r.efectos} ${r.efectos === 1 ? "efecto" : "efectos"}`, r.luts && `${r.luts} LUT`].filter(Boolean).join(", ") + (r.fallas ? ` · ${r.fallas} no se pudieron` : "") || "No encontré nada para usar", 5000);
    filtroBiblio = "pack:" + n; dibujarBiblioteca(); dibujarTextos();
  } catch (er) { aviso(er.message, 5000); }
};
async function borrarElegidos(lista) {
  if (!eligiendo?.size) return aviso("Elegí qué borrar");
  const ids = [...eligiendo];
  const usados = estado.proyecto ? ids.filter(id => estado.proyecto.pistas.some(pi => pi.clips.some(c => c.medioId === id))) : [];
  const txt = `¿Borrar ${ids.length} ${ids.length === 1 ? "archivo" : "archivos"}?` + " Si los usaste en algún video, también salen de ahí.";
  if (!confirm(txt)) return;
  if (usados.length) cambio(() => { for (const pi of estado.proyecto.pistas) pi.clips = pi.clips.filter(c => !ids.includes(c.medioId)); });
  // también de los otros proyectos, así no quedan huecos
  for (const q of await P.listarProyectos()) {
    if (q.id === estado.proyecto?.id) continue;
    let cambiado = false;
    for (const pi of q.pistas) { const antes = pi.clips.length; pi.clips = pi.clips.filter(c => !ids.includes(c.medioId)); if (pi.clips.length !== antes) cambiado = true; }
    if (cambiado) await P.guardarProyecto(q);
  }
  for (const id of ids) await M.borrar(id);
  eligiendo = null; aviso("Borrados"); dibujarBiblioteca();
}
$("subir").onchange = async (e) => {
  const files = [...e.target.files]; e.target.value = "";
  let n = 0;
  for (const f of files) {
    aviso(`Subiendo ${++n} de ${files.length}…`, 0);
    try { const m = await M.importar(f); if (estado.proyecto && files.length <= 30) await sumarMedio(m, false, true); }
    catch (err) { aviso(err.message, 4000); }
  }
  aviso("Listo"); dibujarBiblioteca();
};
function pistaPor(nombre, tipo) { return estado.proyecto.pistas.find(p => p.nombre === nombre && p.tipo === tipo) || estado.proyecto.pistas.find(p => p.tipo === tipo); }
function finDe(pi) { return pi.clips.reduce((f, c) => Math.max(f, c.ini + c.dur), 0); }
function libre(pi, ini, dur) { return !pi.clips.some(c => c.ini < ini + dur - 0.01 && c.ini + c.dur > ini + 0.01); }
/** Pista visual libre en ese rato, empezando por la preferida; si no hay, suma una. */
function pistaLibre(tipo, ini, dur, preferida) {
  const ps = estado.proyecto.pistas.filter(p => p.tipo === tipo);
  const orden = preferida ? [preferida, ...ps.filter(p => p !== preferida)] : ps;
  for (const p of orden) if (libre(p, ini, dur) && (tipo === "audio" || p !== ps[0] || preferida === ps[0])) return p;
  const n = { id: P.uid(), tipo, nombre: tipo === "visual" ? `Capa ${ps.length + 1}` : `Audio ${ps.length + 1}`, clips: [] };
  if (tipo === "visual") estado.proyecto.pistas.splice(estado.proyecto.pistas.lastIndexOf(ps[ps.length - 1]) + 1, 0, n); else estado.proyecto.pistas.push(n);
  return n;
}
/* ===================== Efectos guardados y ritmo ===================== */
function seccionEfectos(c) {
  const box = el("details", { class: "mas-ajustes", id: "secEfectos" }, el("summary", {}, "Efectos guardados"));
  P.leerPref("misEfectos", []).then(mios => {
    const chip = (e, mio, i) => el("button", { title: mio ? "Mantené apretado para borrarlo" : "", onclick: () => { cambio(() => X.ponerEfecto(c, e)); aviso(e.nombre); },
      oncontextmenu: mio ? async (ev) => { ev.preventDefault(); if (!confirm(`¿Borrar el efecto "${e.nombre}"?`)) return; mios.splice(i, 1); await P.guardarPref("misEfectos", mios); dibujarInspector(); } : null }, (mio ? "★ " : "") + e.nombre);
    box.append(
      el("div", { class: "chips" }, ...mios.map((e, i) => chip(e, true, i)), ...X.EFECTOS_INCLUIDOS.map(e => chip(e, false))),
      el("div", { class: "fila", style: "margin-top:8px" },
        el("button", { class: "chico activo", onclick: async () => { const n = prompt("Nombre del efecto", "Mi efecto"); if (!n) return; mios.unshift(X.sacarEfecto(c, n.slice(0, 40))); await P.guardarPref("misEfectos", mios); aviso("Efecto guardado"); dibujarInspector(); } }, "Guardar este como efecto"),
        el("label", { class: "chico" }, "Subir paquete", el("input", { type: "file", accept: ".json,application/json", hidden: true, onchange: async (ev) => {
          try { const d = JSON.parse(await ev.target.files[0].text()); const lista = (Array.isArray(d) ? d : d.efectos || [d]).filter(x => x && x.nombre); if (!lista.length) throw new Error("No encontré efectos"); mios.unshift(...lista); await P.guardarPref("misEfectos", mios); aviso(`Sumé ${lista.length} efectos`); dibujarInspector(); } catch (er) { aviso("Ese paquete no se pudo leer: " + er.message, 5000); }
        } })),
        mios.length ? el("button", { class: "chico", onclick: () => bajar(new Blob([JSON.stringify({ paquete: "Mis efectos", efectos: mios }, null, 1)], { type: "application/json" }), "mis-efectos.json") }, "Bajar mis efectos") : null),
      el("div", { class: "aviso-chico" }, "Un efecto guarda animaciones, fotogramas clave, filtro, máscara y transición. Los paquetes son archivos .json para compartir o sumar."));
  });
  return box;
}
function seccionRitmo(c) {
  const p = estado.proyecto, n = (p.marcas || []).length;
  return el("details", { class: "mas-ajustes" }, el("summary", {}, `Ritmo${n ? " · " + n + " marcas" : ""}`),
    el("div", { class: "fila" },
      el("button", { class: "chico activo", onclick: () => marcarRitmo(c) }, "Marcar el ritmo"),
      el("button", { class: "chico", onclick: () => cambio(() => { p.marcas = [...new Set([...(p.marcas || []), +estado.t.toFixed(3)])].sort((a, b) => a - b); }) }, "＋ Marca acá"),
      n ? el("button", { class: "chico", onclick: () => acomodarAlRitmo() }, "Fotos al ritmo") : null,
      n ? el("button", { class: "chico", onclick: () => cambio(() => { p.marcas = []; }) }, "Borrar marcas") : null),
    el("div", { class: "aviso-chico" }, "Las marcas salen en la regla y los clips se pegan a ellas. \"Fotos al ritmo\" cambia de foto en cada golpe."));
}
async function marcarRitmo(c) {
  aviso("Escuchando el ritmo…", 0);
  const buf = await M.sonido(c.medioId); if (!buf) return aviso("No pude leer el sonido");
  const desde = c.entrada || 0, hasta = Math.min(buf.duration, desde + c.dur * (c.vel || 1));
  const golpes = X.detectarRitmo(buf, desde, hasta).map(s => +(c.ini + (s - desde) / (c.vel || 1)).toFixed(3));
  if (!golpes.length) return aviso("No encontré golpes claros. Podés marcar a mano con ＋ Marca acá", 5000);
  cambio(() => { estado.proyecto.marcas = [...new Set([...(estado.proyecto.marcas || []), ...golpes])].sort((a, b) => a - b); });
  aviso(`${golpes.length} marcas de ritmo`);
}
function acomodarAlRitmo() {
  const p = estado.proyecto, principal = p.pistas.find(x => x.tipo === "visual");
  const cs = principal.clips.filter(c => c.tipo === "imagen" || c.tipo === "video").sort((a, b) => a.ini - b.ini);
  if (!cs.length) return aviso("Sumá fotos a la pista Video primero");
  const ms = (p.marcas || []).filter(m => m > cs[0].ini + 0.2);
  // golpes con al menos 0,4 s entre sí
  const usar = []; let ult = cs[0].ini; for (const m of ms) if (m - ult >= 0.4) { usar.push(m); ult = m; }
  cambio(() => {
    let t = cs[0].ini;
    cs.forEach((c, i) => {
      const fin = usar[i] ?? (t + (c.tipo === "video" ? c.dur : 1));
      c.ini = t; const d = Math.max(0.3, fin - t);
      if (c.tipo === "video") c.dur = Math.min(d, c.dur); else c.dur = d;
      t = c.ini + c.dur;
    });
  });
  aviso(usar.length < cs.length - 1 ? `Hay más fotos que golpes: ${usar.length} siguen el ritmo` : "Fotos acomodadas al ritmo", 4000);
}

/* ===================== Fotogramas clave y congelar ===================== */
function seccionClaves(c) {
  const lt = estado.t - c.ini, dentro = lt >= 0 && lt <= c.dur, ahora = () => estado.t - c.ini;
  const ks = c.claves || [], aca = MV.claveEn(c, lt);
  const prev = [...ks].reverse().find(k => k.t < lt - 1 / 60), sig2 = ks.find(k => k.t > lt + 1 / 60);
  const ir = (k) => irA(c.ini + k.t + 0.0005);
  const box = el("details", { class: "mas-ajustes", id: "secClaves", open: true }, el("summary", {}, `Fotogramas clave${ks.length ? " · " + ks.length : ""}`),
    el("div", { class: "fila" },
      el("button", { class: "chico", disabled: !prev, onclick: () => prev && ir(prev) }, "‹"),
      aca ? el("button", { class: "chico peligro", onclick: () => cambio(() => { c.claves = ks.filter(k => k !== aca); }) }, "◆ Quitar")
        : el("button", { class: "chico activo", disabled: !dentro, onclick: () => cambio(() => { MV.fijarClave(c, ahora()); }) }, "◆ Agregar acá"),
      el("button", { class: "chico", disabled: !sig2, onclick: () => sig2 && ir(sig2) }, "›"),
      ks.length ? el("button", { class: "chico", onclick: () => cambio(() => { c.claves = []; }) }, "Quitar todos") : null),
    el("div", { class: "aviso-chico" }, ks.length ? "Mové el cursor y cambiá posición, tamaño, giro u opacidad: se guarda otro fotograma solo." : "Agregá uno, mové el cursor y cambiá el clip: se anima entre los dos."));
  const tramo = aca || prev;
  if (tramo && ks.indexOf(tramo) < ks.length - 1) box.append(grupo("Movimiento hasta el próximo", segmentos(Object.entries(MV.CURVAS_CLAVE), tramo.curva || "suave", v => tramo.curva = v)));
  return box;
}
let movAbierto = false, letrasAbierto = false;
function seccionMovimiento(c) {
  const s = c.sacudida || { fuerza: 0, vel: 3, giro: false, zoom: false };
  const cam = estado.proyecto.camara || { tipo: "", fuerza: 0.5 };
  const usado = s.fuerza || c.desenfoqueMov || c.profundidad || cam.tipo;
  const box = el("details", { class: "mas-ajustes", open: movAbierto }, el("summary", {}, "Movimiento y profundidad" + (usado ? " · en uso" : "")));
  box.addEventListener("toggle", () => { movAbierto = box.open; });
  box.append(...[
    deslizador("Sacudida", s.fuerza, 0, 1, 0.01, v => v ? pct(v) : "No", v => { s.fuerza = v; c.sacudida = s; }),
    s.fuerza ? deslizador("Ritmo de la sacudida", s.vel, 0.5, 12, 0.5, v => v + " por s", v => s.vel = v) : null,
    s.fuerza ? grupo("", el("div", { class: "fila" },
      el("button", { class: "chico" + (s.giro ? " activo" : ""), onclick: () => cambio(() => { s.giro = !s.giro; c.sacudida = s; }) }, "También gira"),
      el("button", { class: "chico" + (s.zoom ? " activo" : ""), onclick: () => cambio(() => { s.zoom = !s.zoom; c.sacudida = s; }) }, "También acerca"))) : null,
    deslizador("Desenfoque de movimiento", c.desenfoqueMov || 0, 0, 1, 0.05, v => v ? pct(v) : "No", v => c.desenfoqueMov = v),
    el("div", { class: "aviso-chico" }, "Se nota cuando el clip se mueve rápido (animaciones, fotogramas clave, sacudida)."),
    deslizador("Profundidad", c.profundidad || 0, -1, 1, 0.05, v => v < -0.05 ? "Fondo " + pct(-v) : v > 0.05 ? "Frente " + pct(v) : "En el medio", v => c.profundidad = v),
    grupo("Cámara 2.5D (todo el video)", selector(Object.entries(MV.CAMARAS), cam.tipo, v => { estado.proyecto.camara = { ...cam, tipo: v }; })),
    cam.tipo ? deslizador("Fuerza de la cámara", cam.fuerza ?? 0.5, 0.1, 1, 0.05, pct, v => { estado.proyecto.camara = { ...cam, fuerza: v }; }) : null,
    el("div", { class: "aviso-chico" }, "Con cámara, lo que está al frente se mueve más que el fondo. Recortá a la persona o al producto (máscara o chroma) y ponelo al frente.")].filter(Boolean));
  return box;
}
function seccionLetras(c) {
  const at = c.animTexto || { tipo: "", unidad: "letra", dur: 1.2, bucle: "", salida: false, bucleVel: 1 };
  const usa = (fn) => (v) => { fn(v); c.animTexto = at; };
  const box = el("details", { class: "mas-ajustes", open: letrasAbierto || !!(at.tipo || at.bucle) }, el("summary", {}, "Animación de letras" + (at.tipo || at.bucle ? " · en uso" : "")));
  box.addEventListener("toggle", () => { letrasAbierto = box.open; });
  box.append(...[
    grupo("De a", segmentos([["letra", "Letra"], ["palabra", "Palabra"], ["renglon", "Renglón"]], at.unidad || "letra", usa(v => at.unidad = v))),
    grupo("Al entrar", selector(Object.entries(R.ANIM_TEXTO), at.tipo || "", usa(v => at.tipo = v))),
    at.tipo ? deslizador("Dura", at.dur || 1.2, 0.2, 4, 0.1, v => v.toFixed(1) + " s", usa(v => at.dur = v)) : null,
    at.tipo && at.tipo !== "escribir" ? grupo("", segmentos([[false, "Solo al entrar"], [true, "También al salir"]], !!at.salida, usa(v => at.salida = v))) : null,
    grupo("En bucle", selector(Object.entries(R.BUCLE_TEXTO), at.bucle || "", usa(v => at.bucle = v))),
    at.bucle ? deslizador("Ritmo", at.bucleVel || 1, 0.25, 3, 0.05, v => v.toFixed(2) + "×", usa(v => at.bucleVel = v)) : null,
    grupo("Recortar el video con el texto", segmentos([["", "No"], ["mostrar", "Video en las letras"], ["agujero", "Letras caladas"]], c.recorte || "", v => c.recorte = v)),
    c.recorte ? grupo("Color de afuera", el("div", { class: "fila" }, color(c.recorteFondo || estado.proyecto.fondo || "#000000", v => c.recorteFondo = v))) : null,
    c.recorte ? el("div", { class: "aviso-chico" }, "Recorta todo lo que está abajo de este texto. Usá letras gruesas y grandes.") : null].filter(Boolean));
  return box;
}
let colorAbierto = false, canalCurva = "rgb";
const CANALES = [["rgb", "Todo"], ["r", "Rojo"], ["g", "Verde"], ["b", "Azul"]];
const COLOR_CANAL = { rgb: "#ffffff", r: "#ff5a5a", g: "#5adc78", b: "#5a8cff" };
function seccionColor(c) {
  const gr = c.grade || C.gradeVacio();
  const usar = () => { if (!c.grade) c.grade = gr; };
  const box = el("details", { class: "mas-ajustes color-pro", open: colorAbierto }, el("summary", {}, "Color profesional" + (C.activo(c.grade) ? " · en uso" : "")));
  box.addEventListener("toggle", () => { colorAbierto = box.open; if (box.open) pedirMedidor(); });
  // looks y LUTs
  const lista = C.listaLuts();
  box.append(grupo("Look o LUT", el("div", { class: "chips" },
    el("button", { class: !gr.lut?.id ? "activo" : "", onclick: () => cambio(() => { usar(); gr.lut = { id: "", fuerza: gr.lut?.fuerza ?? 1 }; }) }, "Ninguno"),
    ...lista.map(l => el("button", { class: gr.lut?.id === l.id ? "activo" : "", onclick: () => cambio(() => { usar(); gr.lut = { id: l.id, fuerza: gr.lut?.fuerza ?? 1 }; }) }, l.nombre)),
    el("button", { class: "chico", onclick: () => $("subirLut").click() }, "＋ Subir LUT (.cube)"))));
  if (gr.lut?.id) {
    box.append(deslizador("Fuerza del look", gr.lut.fuerza ?? 1, 0, 1, 0.01, pct, v => { usar(); gr.lut.fuerza = v; }));
    if (gr.lut.id.startsWith("lut:")) box.append(grupo("", el("button", { class: "chico peligro", onclick: async () => { const id = gr.lut.id; if (!confirm(`¿Borrar el LUT "${C.nombreLut(id)}"? Se saca de todos los clips.`)) return; await C.borrarLut(id); cambio(() => { for (const pi of estado.proyecto.pistas) for (const x of pi.clips) if (x.grade?.lut?.id === id) x.grade.lut.id = ""; }); } }, "Borrar este LUT")));
  }
  // curvas
  const curvaBox = el("div", { class: "curva-box" });
  const lienzo = el("canvas", { class: "curva", width: 260, height: 260 });
  const pintar = () => {
    const g = lienzo.getContext("2d"), W = lienzo.width, H = lienzo.height;
    g.clearRect(0, 0, W, H); g.fillStyle = "#15121a"; g.fillRect(0, 0, W, H);
    g.strokeStyle = "rgba(255,255,255,0.1)"; g.lineWidth = 1;
    for (let q = 1; q < 4; q++) { g.beginPath(); g.moveTo(W * q / 4, 0); g.lineTo(W * q / 4, H); g.moveTo(0, H * q / 4); g.lineTo(W, H * q / 4); g.stroke(); }
    g.beginPath(); g.moveTo(0, H); g.lineTo(W, 0); g.stroke();
    for (const [k] of CANALES) {
      if (k === canalCurva) continue;
      const pts = gr.curvas[k]; if (pts.length === 2 && !pts[0][1] && pts[1][1] === 1) continue;
      const t = C.tablaCurva(pts); g.strokeStyle = COLOR_CANAL[k] + "55"; g.beginPath(); for (let i = 0; i < 256; i++) g[i ? "lineTo" : "moveTo"](i / 255 * W, H - t[i] * H); g.stroke();
    }
    const pts = gr.curvas[canalCurva], t = C.tablaCurva(pts);
    g.strokeStyle = COLOR_CANAL[canalCurva]; g.lineWidth = 2; g.beginPath();
    for (let i = 0; i < 256; i++) g[i ? "lineTo" : "moveTo"](i / 255 * W, H - t[i] * H);
    g.stroke();
    g.fillStyle = "#fff";
    for (const [x, y] of pts) { g.beginPath(); g.arc(x * W, H - y * H, 6, 0, Math.PI * 2); g.fill(); }
  };
  let arrastre = -1;
  const punto = (e) => { const r = lienzo.getBoundingClientRect(); return [Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height))]; };
  lienzo.addEventListener("pointerdown", (e) => {
    e.preventDefault(); lienzo.setPointerCapture(e.pointerId);
    estado.historial(); usar();
    const pts = gr.curvas[canalCurva], [x, y] = punto(e), r = lienzo.getBoundingClientRect(), tol = 16 / r.width;
    arrastre = pts.findIndex(q => Math.hypot(q[0] - x, q[1] - y) < tol * 1.4);
    if (arrastre < 0) { pts.push([x, y]); pts.sort((a, b) => a[0] - b[0]); arrastre = pts.findIndex(q => q[0] === x && q[1] === y); }
    pintar(); dibujarVista();
  });
  lienzo.addEventListener("pointermove", (e) => {
    if (arrastre < 0) return;
    const pts = gr.curvas[canalCurva], [x, y] = punto(e), n = pts.length;
    const minX = arrastre === 0 ? 0 : pts[arrastre - 1][0] + 0.01, maxX = arrastre === n - 1 ? 1 : pts[arrastre + 1][0] - 0.01;
    pts[arrastre] = [arrastre === 0 ? 0 : arrastre === n - 1 ? 1 : Math.max(minX, Math.min(maxX, x)), y];
    pintar(); dibujarVista();
  });
  const soltar = () => { if (arrastre < 0) return; arrastre = -1; guardar(); };
  lienzo.addEventListener("pointerup", soltar); lienzo.addEventListener("pointercancel", soltar);
  lienzo.addEventListener("dblclick", (e) => {
    const pts = gr.curvas[canalCurva], [x, y] = punto(e), r = lienzo.getBoundingClientRect(), tol = 16 / r.width;
    const i = pts.findIndex(q => Math.hypot(q[0] - x, q[1] - y) < tol * 1.4);
    if (i > 0 && i < pts.length - 1) cambio(() => { pts.splice(i, 1); });
  });
  curvaBox.append(segmentos(CANALES, canalCurva, v => { canalCurva = v; }), lienzo,
    el("div", { class: "fila" }, el("button", { class: "chico", onclick: () => cambio(() => { usar(); gr.curvas[canalCurva] = [[0, 0], [1, 1]]; }) }, "Enderezar esta curva"),
      el("button", { class: "chico", onclick: () => cambio(() => { usar(); gr.curvas.rgb = [[0, 0], [0.25, 0.2], [0.75, 0.82], [1, 1]]; }) }, "Curva S")),
    el("div", { class: "aviso-chico" }, "Tocá para sumar un punto y arrastralo. Doble toque lo saca."));
  box.append(grupo("Curvas", curvaBox));
  setTimeout(pintar);
  // ruedas
  const ruedas = el("div", { class: "ruedas" });
  for (const [k, nombre] of [["sombras", "Sombras"], ["medios", "Medios"], ["luces", "Luces"]]) {
    const w = gr[k] || (gr[k] = { x: 0, y: 0, l: 0 });
    const cv = el("canvas", { class: "rueda", width: 120, height: 120 });
    const pintarRueda = () => {
      const g = cv.getContext("2d"), N = cv.width, R0 = N / 2 - 2, img = g.createImageData(N, N);
      for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
        const x = (px - N / 2) / R0, y = (N / 2 - py) / R0, d = Math.hypot(x, y), i = (py * N + px) * 4;
        if (d > 1) continue;
        const o = C.offsetRueda(x, y); img.data[i] = 128 + o[0] * 230; img.data[i + 1] = 128 + o[1] * 230; img.data[i + 2] = 128 + o[2] * 230; img.data[i + 3] = 255;
      }
      g.putImageData(img, 0, 0);
      g.strokeStyle = "rgba(0,0,0,0.35)"; g.beginPath(); g.moveTo(N / 2, 4); g.lineTo(N / 2, N - 4); g.moveTo(4, N / 2); g.lineTo(N - 4, N / 2); g.stroke();
      const dx = N / 2 + w.x * R0, dy = N / 2 - w.y * R0;
      g.lineWidth = 3; g.strokeStyle = "#fff"; g.beginPath(); g.arc(dx, dy, 7, 0, Math.PI * 2); g.stroke(); g.lineWidth = 1.5; g.strokeStyle = "#000"; g.stroke();
    };
    let mov = false;
    const leer = (e) => { const r = cv.getBoundingClientRect(); let x = ((e.clientX - r.left) / r.width - 0.5) * 2.04, y = (0.5 - (e.clientY - r.top) / r.height) * 2.04; const d = Math.hypot(x, y); if (d > 1) { x /= d; y /= d; } w.x = +x.toFixed(3); w.y = +y.toFixed(3); pintarRueda(); dibujarVista(); };
    cv.addEventListener("pointerdown", (e) => { e.preventDefault(); cv.setPointerCapture(e.pointerId); estado.historial(); usar(); mov = true; leer(e); });
    cv.addEventListener("pointermove", (e) => { if (mov) leer(e); });
    const fin = () => { if (mov) { mov = false; guardar(); box.querySelector("summary").textContent = "Color profesional · en uso"; } };
    cv.addEventListener("pointerup", fin); cv.addEventListener("pointercancel", fin);
    cv.addEventListener("dblclick", () => cambio(() => { w.x = 0; w.y = 0; }));
    const luz = el("input", { type: "range", min: -1, max: 1, step: 0.01, value: w.l || 0 });
    luz.addEventListener("input", () => { if (!tocando) { estado.historial(); tocando = true; } usar(); w.l = +luz.value; dibujarVista(); });
    luz.addEventListener("change", () => { tocando = false; guardar(); });
    ruedas.append(el("div", { class: "rueda-box" }, el("span", {}, nombre), cv, luz));
    setTimeout(pintarRueda);
  }
  box.append(grupo("Ruedas de color", ruedas, el("div", { class: "aviso-chico" }, "Arrastrá el punto hacia un color; la barra de abajo da más o menos luz. Doble toque vuelve al centro.")));
  // medidores
  const med = el("canvas", { class: "medidor", width: 260, height: 150 });
  const tipoMed = medidor?.tipo || "histograma";
  medidor = { lienzo: med, tipo: tipoMed };
  box.append(grupo("Medidores", el("div", { class: "segmentos" }, ...[["histograma", "Histograma"], ["onda", "Forma de onda"], ["vector", "Vectorscopio"]].map(([k, t]) => el("button", { class: tipoMed === k ? "activo" : "", onclick: (e) => { medidor.tipo = k; e.target.parentNode.querySelectorAll("button").forEach(b => b.classList.toggle("activo", b === e.target)); tMedidor = 0; pedirMedidor(); } }, t))), med,
    el("div", { class: "aviso-chico" }, "Miden el cuadro que se ve ahora. En el vectorscopio, la línea naranja es el tono de piel.")));
  box.append(el("button", { class: "chico", onclick: () => cambio(() => { delete c.grade; }) }, "Volver a cero el color"));
  setTimeout(() => { tMedidor = 0; pedirMedidor(); });
  return box;
}
async function congelarCuadro(c) {
  const t = estado.t;
  if (t <= c.ini + 0.05 || t >= c.ini + c.dur - 0.05) return aviso("Poné el cursor en el medio del video");
  pausar();
  const v = M.videoDe(c); if (!v || v.readyState < 2) return aviso("Esperá a que cargue el video");
  const cv = document.createElement("canvas"); cv.width = v.videoWidth; cv.height = v.videoHeight;
  cv.getContext("2d").drawImage(v, 0, 0);
  const b = await new Promise(ok => cv.toBlob(ok, "image/png"));
  const m = await M.importar(new File([b], `Cuadro ${fmt(t)}.png`, { type: "image/png" }));
  const DUR = 2;
  cambio(() => {
    const { pista } = P.buscarClip(estado.proyecto, c.id);
    const corte = t - c.ini;
    const resto = JSON.parse(JSON.stringify(c)); resto.id = P.uid();
    resto.ini = t + DUR; resto.dur = c.dur - corte; resto.entrada = MV.tiempoFuente(c, corte); resto.animEntrada = ""; resto.fadeIn = 0; resto.claves = []; resto.rampa = "";
    for (const x of pista.clips) if (x !== c && x.ini >= c.ini + c.dur - 0.01) x.ini += DUR;
    c.dur = corte; c.animSalida = ""; c.fadeOut = 0; c.rampa = "";
    const quieto = P.clipBase("imagen", { medioId: m.id, ini: t, dur: DUR, x: c.x, y: c.y, escala: c.escala, rot: c.rot, ajuste: c.ajuste, espejoH: c.espejoH, espejoV: c.espejoV, filtro: JSON.parse(JSON.stringify(c.filtro)) });
    pista.clips.push(quieto, resto); estado.sel = quieto.id;
  });
  dibujarBiblioteca(); aviso("Cuadro congelado por 2 s");
}

/* ===================== Páginas (carruseles, posts, historias) ===================== */
const PAG = P.PAG;
const paginaActual = () => Math.max(0, Math.min((estado.proyecto.paginas || 1) - 1, Math.floor(estado.t / PAG)));
function enPagina(c) {
  if (!estado.proyecto?.imagenes) return c;
  c.ini = paginaActual() * PAG; c.dur = PAG; c.zoomLento = 0; c.animSalida = "";
  return c;
}
function irPagina(i) {
  const p = estado.proyecto; i = Math.max(0, Math.min(p.paginas - 1, i));
  pausar(); irA(i * PAG + PAG / 2); dibujarPaginador();
}
function dibujarPaginador() {
  const p = estado.proyecto; if (!p?.imagenes) return;
  $("pagTexto").textContent = `${paginaActual() + 1} / ${p.paginas}`;
  $("pagAnt").disabled = paginaActual() === 0; $("pagSig").disabled = paginaActual() >= p.paginas - 1;
  $("pagBorrar").disabled = p.paginas <= 1;
}
function clipsDePagina(i) {
  const a = i * PAG, b = a + PAG, r = [];
  for (const pi of estado.proyecto.pistas) for (const c of pi.clips) if (c.ini < b - 0.01 && c.ini + c.dur > a + 0.01) r.push({ pi, c });
  return r;
}
function nuevaPagina(copiar) {
  const i = paginaActual();
  cambio(() => {
    const p = estado.proyecto, desde = (i + 1) * PAG;
    // correr lo que viene después
    for (const pi of p.pistas) for (const c of pi.clips) if (c.ini >= desde - 0.01) c.ini += PAG;
    if (copiar) for (const { pi, c } of clipsDePagina(i)) { const n = JSON.parse(JSON.stringify(c)); n.id = P.uid(); n.ini = desde; n.dur = PAG; pi.clips.push(n); }
    p.paginas++;
  });
  irPagina(i + 1);
}
function borrarPagina() {
  const p = estado.proyecto; if (p.paginas <= 1) return;
  const i = paginaActual();
  if (clipsDePagina(i).length && !confirm(`¿Borrar la página ${i + 1}?`)) return;
  cambio(() => {
    const a = i * PAG, b = a + PAG;
    for (const pi of p.pistas) pi.clips = pi.clips.filter(c => !(c.ini >= a - 0.01 && c.ini + c.dur <= b + 0.01));
    for (const pi of p.pistas) for (const c of pi.clips) if (c.ini >= b - 0.01) c.ini -= PAG;
    p.paginas--;
  });
  irPagina(Math.min(i, p.paginas - 1));
}
$("pagAnt").onclick = () => irPagina(paginaActual() - 1);
$("pagSig").onclick = () => irPagina(paginaActual() + 1);
$("pagNueva").onclick = () => nuevaPagina(false);
$("pagCopiar").onclick = () => nuevaPagina(true);
$("pagBorrar").onclick = borrarPagina;

async function sumarMedio(m, encima = false, enTanda = false) {
  if (!estado.proyecto) return;
  if (/\.svg$/i.test(m.nombre)) encima = true; // logos y dibujos van encima del video
  await M.cargar(m.id);
  const p = estado.proyecto;
  const run = () => {
    let c;
    if (m.tipo === "audio") {
      const voz = pistaPor("Voz", "audio");
      const pi = voz.clips.length === 0 ? voz : pistaLibre("audio", estado.t, m.dur, pistaPor("Música", "audio"));
      c = P.clipBase("audio", { medioId: m.id, ini: pi === voz && !voz.clips.length ? 0 : estado.t, dur: m.dur });
      pi.clips.push(c);
    } else {
      const principal = p.pistas.find(x => x.tipo === "visual");
      const dur = m.tipo === "imagen" ? 4 : m.dur;
      c = P.clipBase(m.tipo, { medioId: m.id, dur });
      if (p.imagenes) { enPagina(c); const pi = pistaLibre("visual", c.ini, c.dur, encima ? pistaPor("Encima", "visual") : principal); if (encima || pi !== principal) { c.ajuste = "ajustar"; c.escala = 0.8; } pi.clips.push(c); }
      else if (encima) { const pi = pistaLibre("visual", estado.t, dur, pistaPor("Encima", "visual")); c.ini = estado.t; c.ajuste = "ajustar"; c.escala = 0.8; pi.clips.push(c); }
      else { c.ini = finDe(principal); principal.clips.push(c); }
    }
    if (!enTanda) estado.sel = c.id;
  };
  cambio(run);
  if (!enTanda && esCelu()) cerrarPaneles();
}

/* ===================== Traer de un link (MercadoLibre) ===================== */
let traido = null;
function dibujarTraer(link = "") {
  const box = $("traerBox"); box.innerHTML = "";
  if (!NATIVO) {
    box.append(el("b", {}, "Fotos y videos de MercadoLibre"),
      el("div", { class: "aviso-chico" }, "En la compu bajalos con el Bajador de multimedia y subilos acá. En la app del celu pegás el link y los trae solos."));
    return;
  }
  const inp = el("input", { type: "text", placeholder: "Pegá el link del producto", value: link });
  const ir = async () => {
    const u = inp.value.trim().match(/https?:\/\/\S+/)?.[0];
    if (!u) return aviso("Pegá un link");
    aviso("Buscando fotos y videos…", 0);
    try { traido = await T.leerPagina(u); traido.sel = new Set(traido.fotos.filter(f => f.producto).map(f => f.url)); pintarTraido(box); aviso(`${traido.fotos.length} fotos y ${traido.videos.length} videos`); }
    catch (e) { aviso("No se pudo: " + e.message, 5000); }
  };
  box.append(el("b", {}, "Traer de un link"),
    el("div", { class: "fila", style: "margin-top:8px" }, inp,
      el("button", { class: "chico", onclick: async () => { try { inp.value = await navigator.clipboard.readText(); } catch { aviso("Mantené apretado el cuadro y pegá"); } } }, "Pegar"),
      el("button", { class: "chico activo", onclick: ir }, "Traer")),
    el("div", { class: "fila", style: "margin-top:6px" }, el("button", { class: "chico", onclick: () => window.Capacitor?.Plugins?.Browser ? window.Capacitor.Plugins.Browser.open({ url: "https://www.mercadolibre.com.ar" }) : window.open("https://www.mercadolibre.com.ar", "_blank") }, "Abrir MercadoLibre"),
      el("span", { class: "aviso-chico" }, "O compartí el producto con el editor desde la app de MercadoLibre.")));
  if (link) ir();
  if (traido && !link) pintarTraido(box);
}
function pintarTraido(box) {
  box.querySelector(".resultado")?.remove();
  const r = el("div", { class: "resultado" });
  r.append(el("div", { class: "tit" }, traido.titulo || "Sin título"), traido.precio ? el("div", { class: "precio" }, traido.precio) : null);
  const g = el("div", { class: "res" });
  traido.fotos.forEach(f => {
    const d = el("div", { class: "medio" + (traido.sel.has(f.url) ? " sel" : ""), style: `background-image:url('${f.url}')`, onclick: () => { traido.sel.has(f.url) ? traido.sel.delete(f.url) : traido.sel.add(f.url); d.classList.toggle("sel"); } });
    g.append(d);
  });
  traido.videos.forEach(v => {
    const d = el("div", { class: "medio" + (traido.sel.has(v.url) ? " sel" : ""), onclick: () => { traido.sel.has(v.url) ? traido.sel.delete(v.url) : traido.sel.add(v.url); d.classList.toggle("sel"); } }, el("span", { class: "tipo" }, "🎬"), el("small", {}, v.tipo === "hls" ? "video por partes" : "video"));
    g.append(d);
  });
  r.append(g, el("div", { class: "fila", style: "margin-top:8px" },
    el("button", { class: "chico", onclick: () => { const todas = [...traido.fotos.map(f => f.url), ...traido.videos.map(v => v.url)]; const llenas = todas.every(u => traido.sel.has(u)); traido.sel = new Set(llenas ? [] : todas); pintarTraido(box); } }, "Todo"),
    el("button", { class: "btn principal", onclick: () => guardarTraido(false) }, "Guardar"),
    el("button", { class: "btn", onclick: () => guardarTraido(true) }, "Guardar y sumar al video")));
  box.append(r);
}
async function guardarTraido(sumar) {
  const fotos = traido.fotos.filter(f => traido.sel.has(f.url)), vids = traido.videos.filter(v => traido.sel.has(v.url));
  if (!fotos.length && !vids.length) return aviso("Elegí qué traer");
  const base = (traido.titulo || "producto").replace(/[\\/:*?"<>|]+/g, " ").slice(0, 40).trim();
  let n = 0, fallas = 0; const total = fotos.length + vids.length;
  for (const f of fotos) {
    aviso(`Guardando ${++n} de ${total}…`, 0);
    try { const b = await T.bajarFoto(f); const m = await M.importar(new File([b], `${base} ${n}.${(b.type.split("/")[1] || "jpg").replace("jpeg", "jpg")}`, { type: b.type || "image/jpeg" })); if (sumar && estado.proyecto) await sumarMedio(m, false, true); } catch { fallas++; }
  }
  for (const v of vids) {
    aviso(`Guardando ${++n} de ${total}…`, 0);
    try { const b = await T.bajarVideo(v, t => aviso(t, 0)); const m = await M.importar(new File([b], `${base} video ${n}.mp4`, { type: "video/mp4" })); if (sumar && estado.proyecto) await sumarMedio(m, false, true); } catch { fallas++; }
  }
  if (traido.titulo) { try { await navigator.clipboard.writeText(`${traido.titulo}\n${traido.precio}`); } catch {} }
  aviso(fallas ? `Listo. ${fallas} no se pudieron traer.` : "Listo", 3500);
  dibujarBiblioteca();
}
/** Grabaciones que manda el Cuaderno desde la misma página web. */
async function recibirDeOtraApp() {
  let fs = []; try { fs = await tomarPendientes(); } catch { return; }
  if (!fs.length) return;
  let n = 0;
  for (const f of fs) { aviso(`Sumando ${++n} de ${fs.length}…`, 0); try { const m = await M.importar(f); if (estado.proyecto) await sumarMedio(m, false, true); } catch (e) { aviso(e.message, 4000); } }
  aviso(estado.proyecto ? "Listo: está en tu video y en Archivos" : "Listo: está en Archivos de cualquier proyecto", 4000); dibujarBiblioteca();
}
async function recibirCompartido() {
  const c = await leerCompartido(); if (!c) return;
  if (c.archivos.length) {
    let n = 0;
    for (const f of c.archivos) { aviso(`Sumando ${++n} de ${c.archivos.length}…`, 0); try { const m = await M.importar(f); if (estado.proyecto) await sumarMedio(m, false, true); } catch (e) { aviso(e.message, 4000); } }
    aviso("Listo"); dibujarBiblioteca();
  }
  const link = c.texto.match(/https?:\/\/\S+/)?.[0];
  if (link) { if (estado.proyecto) abrirPanel("archivos"); dibujarTraer(link); }
}

/* ===================== Textos ===================== */
const ESTILOS_TEXTO = [
  { nombre: "Título", muestra: "Título", t: { tam: 120, fuente: "DM Sans", borde: 0 } },
  { nombre: "Con caja", muestra: "Con caja", t: { tam: 80, caja: true, cajaColor: "#ffffff", color: "#111111", fuente: "DM Sans" } },
  { nombre: "Contorno", muestra: "Contorno", t: { tam: 100, borde: 1, bordeColor: "#000000", fuente: "Poppins" } },
  { nombre: "A mano", muestra: "A mano", t: { tam: 110, fuente: "Caveat", color: "#ffd23f" } },
  { nombre: "Elegante", muestra: "Elegante", t: { tam: 100, fuente: "Playfair" } },
  { nombre: "Etiqueta", muestra: "OFERTA", t: { tam: 70, caja: true, cajaColor: "#ff6a4d", color: "#ffffff", fuente: "DM Sans", texto: "OFERTA" } },
];
function dibujarTextos() {
  const c = $("estilosTexto"); c.innerHTML = "";
  for (const e of ESTILOS_TEXTO) {
    const b = el("button", { class: "estilo-texto", onclick: () => sumarTexto(e.t) }, e.muestra);
    b.style.font = L.css(e.t.fuente, 18); if (e.t.caja) { b.style.background = e.t.cajaColor; b.style.color = e.t.color; } else if (e.t.color) b.style.color = e.t.color;
    if (e.t.borde) b.style.webkitTextStroke = "1px #000";
    c.append(b);
  }
  c.append(el("button", { class: "estilo-texto censura", onclick: sumarCensura }, "▒ Censurar una zona"));
  c.append(el("button", { class: "estilo-texto ajuste", onclick: sumarAjuste }, "◐ Capa de ajuste"));
  const mias = L.todas().filter(l => l.mia);
  $("misLetras").textContent = mias.length ? "Tus letras: " + mias.map(l => l.nombre).join(", ") : "";
}
function sumarTexto(extra) {
  cambio(() => {
    const c = enPagina(P.clipTexto({ ...extra, ini: estado.t }));
    const pi = pistaLibre("visual", c.ini, c.dur, pistaPor("Textos", "visual"));
    pi.clips.push(c); estado.sel = c.id;
  });
  if (esCelu()) { cerrarPaneles(); abrirInspector(); }
}
function sumarAjuste() {
  cambio(() => {
    const c = enPagina(P.clipAjuste({ ini: estado.t }));
    const pi = pistaLibre("visual", c.ini, c.dur, pistaPor("Encima", "visual"));
    pi.clips.push(c); estado.sel = c.id;
  });
  if (esCelu()) { cerrarPaneles(); abrirInspector(); }
  aviso("Cambia el color y los efectos de todo lo que está abajo");
}
function sumarCensura() {
  cambio(() => {
    const c = enPagina(P.clipCensura({ ini: estado.t }));
    const pi = pistaLibre("visual", c.ini, c.dur, pistaPor("Encima", "visual"));
    pi.clips.push(c); estado.sel = c.id;
  });
  if (esCelu()) { cerrarPaneles(); abrirInspector(); }
  aviso("Movela arriba de lo que querés tapar");
}
function separarSonido(c) {
  cambio(() => {
    const a = P.clipBase("audio", { medioId: c.medioId, ini: c.ini, dur: c.dur, entrada: c.entrada, vel: c.vel, vol: c.vol || 1, fadeIn: c.fadeIn, fadeOut: c.fadeOut, limpieza: c.limpieza });
    const pi = pistaLibre("audio", a.ini, a.dur, pistaPor("Música", "audio"));
    pi.clips.push(a); c.vol = 0;
  });
  aviso("Listo: ahora el video y su sonido tienen velocidad propia");
}
$("subirLut").onchange = async (e) => {
  const fs = [...e.target.files]; e.target.value = ""; if (!fs.length) return;
  let ultimo = "", mal = 0;
  for (const f of fs) { try { ultimo = await C.subirCube(f); } catch { mal++; } }
  const c = clipSel();
  if (ultimo && c && ["video", "imagen", "ajuste", "lottie", "grupo"].includes(c.tipo)) cambio(() => { c.grade = c.grade || C.gradeVacio(); c.grade.lut = { id: ultimo, fuerza: 1 }; });
  else dibujarInspector();
  aviso(ultimo ? (mal ? `Listo · ${mal} no se pudieron leer` : "LUT listo") : "No pude leer ese .cube", 4000);
};
$("subirLetra").onchange = async (e) => {
  const fs = [...e.target.files]; e.target.value = ""; if (!fs.length) return;
  let ok = 0, mal = 0;
  for (const f of fs) {
    try {
      if (/\.zip$/i.test(f.name)) { for (const x of await PK.leerZip(f)) if (/\.(ttf|otf|woff2?)$/i.test(x.ruta)) { try { await L.subirLetra(new File([x.datos], x.ruta.split("/").pop())); ok++; } catch { mal++; } } }
      else { await L.subirLetra(f); ok++; }
    } catch { mal++; }
  }
  aviso(ok ? `${ok} ${ok === 1 ? "letra lista" : "letras listas"}${mal ? ` · ${mal} no se pudieron` : ""}` : "No encontré letras .ttf, .otf o .woff", 4000);
  dibujarTextos(); dibujarInspector();
};

/* ===================== Controles del inspector ===================== */
let tocando = false;
function deslizador(nombre, valor, min, max, paso, mostrar, alCambiar) {
  const out = el("output", {}, mostrar(valor));
  const r = el("input", { type: "range", min, max, step: paso, value: valor });
  r.addEventListener("input", () => { if (!tocando) { estado.historial(); tocando = true; } const v = +r.value; alCambiar(v); autoClave(clipSel()); out.textContent = mostrar(v); dibujarVista(); });
  r.addEventListener("change", () => { tocando = false; guardar(); linea.dibujar(); actualizarTiempos(); });
  r.addEventListener("dblclick", () => { const d = +r.defaultValue; });
  return el("label", { class: "deslizador" }, el("span", {}, nombre), r, out);
}
function segmentos(opciones, actual, alCambiar) {
  const d = el("div", { class: "segmentos" });
  for (const [v, txt] of opciones) d.append(el("button", { class: v === actual ? "activo" : "", onclick: () => cambio(() => alCambiar(v)) }, txt));
  return d;
}
function selector(opciones, actual, alCambiar) {
  const s = el("select", { onchange: () => cambio(() => alCambiar(s.value)) });
  for (const [v, txt] of opciones) s.append(el("option", { value: v, selected: v === actual }, txt));
  return s;
}
function color(valor, alCambiar) {
  const i = el("input", { type: "color", value: valor });
  i.addEventListener("input", () => { if (!tocando) { estado.historial(); tocando = true; } alCambiar(i.value); dibujarVista(); });
  i.addEventListener("change", () => { tocando = false; guardar(); });
  return i;
}
function grupo(titulo, ...hijos) { return el("div", { class: "grupo" }, titulo ? el("span", {}, titulo) : null, ...hijos); }
const pct = (v) => Math.round(v * 100) + "%";
const sig = (v) => (v > 0 ? "+" : "") + Math.round(v * 100);

function dibujarInspector() {
  const cuerpo = $("inspCuerpo"); cuerpo.innerHTML = "";
  if (!estado.proyecto) return;
  if (String(estado.sel).startsWith("sub:")) return inspectorSub(cuerpo, +estado.sel.slice(4));
  const c = clipSel();
  if (!c) { $("inspTitulo").textContent = "Ajustes"; cuerpo.append(el("div", { class: "vacio" }, "Tocá un clip para editarlo.")); return; }
  $("inspTitulo").textContent = { video: "Video", imagen: "Foto", audio: "Audio", texto: "Texto", censura: "Zona tapada", ajuste: "Capa de ajuste", grupo: "Grupo", lottie: "Animación" }[c.tipo];
  const visual = c.tipo !== "audio" && c.tipo !== "censura";
  if (c.tipo === "censura") {
    cuerpo.append(
      grupo("Cómo se tapa", segmentos([["blur", "Borroso"], ["pixel", "Pixelado"], ["negro", "Color"]], c.modo, v => c.modo = v)),
      c.modo === "negro" ? grupo("Color", color(c.color || "#000000", v => c.color = v)) : deslizador("Fuerza", c.fuerza, 0, 1, 0.01, pct, v => c.fuerza = v),
      grupo("Forma", segmentos([["rect", "Rectángulo"], ["ovalo", "Óvalo"]], c.forma, v => c.forma = v)),
      deslizador("Ancho", c.ancho, 0.03, 1, 0.01, pct, v => c.ancho = v),
      deslizador("Alto", c.alto, 0.02, 1, 0.01, pct, v => c.alto = v),
      deslizador("Girar", c.rot || 0, -180, 180, 1, v => v + "°", v => c.rot = v),
      deslizador("Duración", c.dur, 0.3, 60, 0.1, v => v.toFixed(1) + " s", v => c.dur = v),
      el("div", { class: "aviso-chico" }, "Arrastrala en la vista para ponerla arriba de lo que querés tapar."));
  }
  if (c.tipo === "texto") {
    const ta = el("textarea", { rows: 3 }); ta.value = c.texto;
    ta.addEventListener("input", () => { if (!tocando) { estado.historial(); tocando = true; } c.texto = ta.value; dibujarVista(); });
    ta.addEventListener("change", () => { tocando = false; guardar(); linea.dibujar(); });
    cuerpo.append(grupo("Texto", ta));
    cuerpo.append(grupo("Letra", selector(L.todas().map(l => [l.nombre, l.nombre]), c.fuente, v => c.fuente = v)));
    cuerpo.append(deslizador("Tamaño", c.tam, 20, 300, 1, v => v, v => c.tam = v));
    cuerpo.append(grupo("Colores", el("div", { class: "fila" }, "Letra", color(c.color, v => c.color = v), "Borde", color(c.bordeColor, v => c.bordeColor = v), "Caja", color(c.cajaColor, v => c.cajaColor = v))));
    cuerpo.append(deslizador("Borde", c.borde, 0, 3, 0.1, v => v.toFixed(1), v => c.borde = v));
    cuerpo.append(grupo("Caja", segmentos([[false, "Sin caja"], [true, "Con caja"]], !!c.caja, v => c.caja = v)));
    if (c.caja) cuerpo.append(deslizador("Opacidad caja", c.cajaOpac ?? 0.6, 0, 1, 0.05, pct, v => c.cajaOpac = v));
    cuerpo.append(grupo("Alinear", segmentos([["left", "Izquierda"], ["center", "Centro"], ["right", "Derecha"]], c.alinear, v => c.alinear = v)));
  }
  if (c.tipo === "video" || c.tipo === "audio") {
    cuerpo.append(grupo("Velocidad", el("div", { class: "chips" }, ...[0.5, 1, 1.25, 1.5, 2, 3].map(v => el("button", { class: c.vel === v ? "activo" : "", onclick: () => cambio(() => cambiarVel(c, v)) }, v + "×")))));
    cuerpo.append(deslizador("Velocidad", c.vel, 0.25, 4, 0.05, v => v.toFixed(2) + "×", v => cambiarVel(c, v)));
    cuerpo.append(deslizador("Volumen", c.vol, 0, 2, 0.05, pct, v => c.vol = v));
    cuerpo.append(deslizador("Aparece", c.fadeIn, 0, 3, 0.1, v => v.toFixed(1) + " s", v => c.fadeIn = v));
    cuerpo.append(deslizador("Se va", c.fadeOut, 0, 3, 0.1, v => v.toFixed(1) + " s", v => c.fadeOut = v));
    cuerpo.append(grupo("Limpieza básica de voz", segmentos([[false, "No"], [true, "Sí"]], !!c.limpieza, v => c.limpieza = v), el("div", { class: "aviso-chico" }, "Saca zumbidos graves y empareja el volumen. Se nota al exportar.")));
    if (c.tipo === "video") cuerpo.append(grupo("", el("button", { class: "btn ancho", onclick: () => separarSonido(c) }, "Separar el sonido"), el("div", { class: "aviso-chico" }, "Así podés acelerar el video sin acelerar su sonido, o al revés.")));
    cuerpo.append(grupo("", el("button", { class: "btn ancho", onclick: () => usarParaSubs(c) }, "Usar esta voz para los subtítulos")));
  }
  if (c.tipo === "grupo") cuerpo.append(grupo("Grupo", el("div", { class: "aviso-chico" }, `${(c.capas || []).reduce((n, k) => n + k.clips.length, 0)} clips adentro. Se mueve, se anima y se colorea como uno solo.`),
    el("button", { class: "btn ancho", onclick: () => desagrupar(c) }, "Desagrupar")));
  if (["imagen", "texto", "ajuste", "grupo", "lottie"].includes(c.tipo)) cuerpo.append(deslizador("Duración", c.dur, 0.3, 30, 0.1, v => v.toFixed(1) + " s", v => c.dur = v));
  if (visual) {
    if (c.tipo !== "texto" && c.tipo !== "ajuste" && c.tipo !== "grupo") cuerpo.append(grupo("Encuadre", segmentos([["llenar", "Llenar"], ["ajustar", "Entero"], ["borroso", "Fondo borroso"]], c.ajuste === "ajustar" && c.fondoBorroso ? "borroso" : c.ajuste, v => { c.ajuste = v === "llenar" ? "llenar" : "ajustar"; c.fondoBorroso = v === "borroso"; })));
    cuerpo.append(grupo("Espejar", el("div", { class: "fila" },
      el("button", { class: "chico" + (c.espejoH ? " activo" : ""), onclick: () => cambio(() => { c.espejoH = !c.espejoH; }) }, "⇋ Horizontal"),
      el("button", { class: "chico" + (c.espejoV ? " activo" : ""), onclick: () => cambio(() => { c.espejoV = !c.espejoV; }) }, "⇵ Vertical"),
      el("button", { class: "chico", onclick: () => cambio(() => { c.x = 0.5; c.y = c.tipo === "texto" ? c.y : 0.5; c.escala = 1; c.rot = 0; }) }, "Centrar"))));
    cuerpo.append(deslizador("Tamaño", c.escala, 0.05, 4, 0.01, pct, v => c.escala = v));
    cuerpo.append(deslizador("Girar", c.rot || 0, -180, 180, 1, v => v + "°", v => c.rot = v));
    cuerpo.append(deslizador("Opacidad", c.opac, 0, 1, 0.01, pct, v => c.opac = v));
    const anims = Object.entries(R.ANIMACIONES).filter(([k]) => k !== "maquina" || c.tipo === "texto");
    cuerpo.append(grupo("Animación al entrar", selector(anims, c.animEntrada, v => c.animEntrada = v)));
    cuerpo.append(grupo("Animación al salir", selector(anims.filter(([k]) => k !== "maquina"), c.animSalida, v => c.animSalida = v)));
    if (c.animEntrada) cuerpo.append(deslizador("Dura al entrar", c.durEntrada || 0.45, 0.15, 3, 0.05, v => v.toFixed(2) + " s", v => c.durEntrada = v));
    if (c.animSalida) cuerpo.append(deslizador("Dura al salir", c.durSalida || 0.45, 0.15, 3, 0.05, v => v.toFixed(2) + " s", v => c.durSalida = v));
    cuerpo.append(grupo("Animación en bucle", selector(Object.entries(MV.BUCLES), c.animBucle || "", v => c.animBucle = v)));
    if (c.animBucle) cuerpo.append(deslizador("Ritmo", c.bucleVel || 1, 0.25, 4, 0.05, v => v.toFixed(2) + "×", v => c.bucleVel = v));
    if (c.tipo !== "texto") cuerpo.append(deslizador("Zoom lento", c.zoomLento, -1, 1, 0.05, sig, v => c.zoomLento = v));
    if (c.tipo !== "texto") cuerpo.append(deslizador("Resplandor", c.brillo || 0, 0, 1, 0.01, pct, v => c.brillo = v));
    if (c.tipo === "video" || c.tipo === "imagen") {
      cuerpo.append(grupo("Fusión", selector(Object.entries(R.FUSIONES).map(([k, v]) => [k, v[0]]), c.fusion || "", v => c.fusion = v),
        el("div", { class: "aviso-chico" }, "Para luces, polvo o transiciones de packs con fondo negro, usá Pantalla.")));
      cuerpo.append(grupo("Guardar como recurso", el("div", { class: "fila" },
        el("button", { class: "chico", onclick: () => guardarComoRecurso(c, "transicion") }, "Mi transición"),
        el("button", { class: "chico", onclick: () => guardarComoRecurso(c, c.tipo === "imagen" ? "sticker" : "encima") }, "Para poner encima")),
        el("div", { class: "aviso-chico" }, "Se guarda con sus ajustes (fusión, chroma, tamaño, animación). Lo encontrás en Archivos › Mis recursos y lo podés bajar como pack.")));
    }
  }
  if (c.tipo === "texto") cuerpo.append(seccionLetras(c));
  if (visual && c.tipo !== "ajuste") cuerpo.append(seccionMovimiento(c));
  if (visual || c.tipo === "censura") cuerpo.append(seccionClaves(c));
  if (c.tipo === "censura" || c.tipo === "imagen" || c.tipo === "texto" || (c.tipo === "video" && !esPrincipal(c))) cuerpo.append(grupo("Seguir algo que se mueve", el("button", { class: "btn ancho", onclick: () => seguirMovimiento(c) }, "Seguir movimiento desde acá"),
    el("div", { class: "aviso-chico" }, c.tipo === "censura" ? "Poné la zona arriba de lo que querés tapar y tocá el botón: te sigue sola por el video de abajo." : "Poné esto arriba de lo que querés seguir (una cara, un producto) y tocá el botón: se pega y lo sigue.")));
  if (visual) cuerpo.append(seccionEfectos(c));
  if (c.tipo === "audio" || c.tipo === "video") cuerpo.append(seccionRitmo(c));
  if (c.tipo === "audio" || c.tipo === "video") cuerpo.append(deslizador("Bajar con la voz", c.bajarConVoz || 0, 0, 0.95, 0.05, v => v ? "−" + pct(v) : "No", v => { c.bajarConVoz = v; vozClave = ""; }),
    el("div", { class: "aviso-chico" }, "Para la música: baja sola cuando hablás (en los otros audios y videos)."));
  if (c.tipo === "video") {
    cuerpo.append(grupo("Curva de velocidad", el("div", { class: "chips" }, ...Object.entries(MV.RAMPAS).map(([k, v]) => el("button", { class: (c.rampa || "") === k ? "activo" : "", onclick: () => cambio(() => { c.rampa = k; }) }, v.nombre))),
      c.rampa ? el("div", { class: "aviso-chico" }, "Con curva, el sonido de este clip se silencia. Si lo querés, tocá Separar el sonido antes.") : null));
    cuerpo.append(grupo("Al revés", segmentos([[false, "Normal"], [true, "Al revés"]], !!c.invertir, v => c.invertir = v),
      c.invertir ? el("div", { class: "aviso-chico" }, "En la vista previa se ve a saltos; el MP4 sale fluido. El sonido de este clip se silencia.") : null));
    cuerpo.append(grupo("", el("button", { class: "btn ancho", onclick: () => congelarCuadro(c) }, "Congelar este cuadro")));
  }
  if (["video", "imagen", "ajuste", "grupo", "lottie"].includes(c.tipo)) {
    const { pista } = P.buscarClip(estado.proyecto, c.id);
    const previo = c.tipo !== "ajuste" && pista.clips.find(x => x !== c && (x.tipo === "video" || x.tipo === "imagen") && Math.abs(x.ini + x.dur - c.ini) < 0.05);
    if (previo) {
      c.trans = c.trans || { tipo: "", dur: 0.6 };
      cuerpo.append(grupo("Transición con el clip anterior", selector(Object.entries(MV.TRANSICIONES), c.trans.tipo, v => c.trans.tipo = v)));
      if (c.trans.tipo) cuerpo.append(deslizador("Dura", c.trans.dur, 0.2, 2, 0.05, v => v.toFixed(2) + " s", v => c.trans.dur = v));
    }
    const m = c.mascara || { forma: "", ancho: 0.7, alto: 0.7, x: 0, y: 0, rot: 0, suave: 0.05, invertir: false };
    const masc = el("details", { class: "mas-ajustes", open: !!m.forma }, el("summary", {}, "Máscara"),
      grupo("", el("div", { class: "chips" }, ...Object.entries(MV.MASCARAS).map(([k, v]) => el("button", { class: (m.forma || "") === k ? "activo" : "", onclick: () => cambio(() => { c.mascara = { ...m, forma: k }; }) }, v)))));
    if (m.forma) masc.append(
      deslizador("Ancho", m.ancho, 0.05, 1.5, 0.01, pct, v => m.ancho = v),
      deslizador("Alto", m.alto, 0.05, 1.5, 0.01, pct, v => m.alto = v),
      deslizador("Mover ←→", m.x, -0.6, 0.6, 0.01, sig, v => m.x = v),
      deslizador("Mover ↑↓", m.y, -0.6, 0.6, 0.01, sig, v => m.y = v),
      deslizador("Girar", m.rot, -180, 180, 1, v => v + "°", v => m.rot = v),
      deslizador("Borde suave", m.suave, 0, 1, 0.01, pct, v => m.suave = v),
      grupo("", segmentos([[false, "Adentro"], [true, "Afuera"]], !!m.invertir, v => m.invertir = v)));
    cuerpo.append(masc);
  }
  if (["video", "imagen", "ajuste", "grupo", "lottie"].includes(c.tipo)) {
    if (!c.croma) c.croma = { activo: false, color: "#00b140", tol: 0.3, suave: 0.1 };
    const cr = c.croma;
    const croma = el("details", { class: "mas-ajustes", open: cr.activo }, el("summary", {}, "Chroma (sacar fondo verde o azul)"),
      grupo("", segmentos([[false, "Apagado"], [true, "Prendido"]], !!cr.activo, v => cr.activo = v)),
      grupo("Color del fondo", el("div", { class: "fila" }, color(cr.color, v => cr.color = v),
        el("button", { class: "chico", onclick: () => cambio(() => { cr.color = "#00b140"; cr.activo = true; }) }, "Verde"),
        el("button", { class: "chico", onclick: () => cambio(() => { cr.color = "#0047bb"; cr.activo = true; }) }, "Azul"))),
      deslizador("Tolerancia", cr.tol, 0, 1, 0.01, pct, v => cr.tol = v),
      deslizador("Suavidad", cr.suave, 0, 1, 0.01, pct, v => cr.suave = v));
    if (c.tipo !== "ajuste" && c.tipo !== "grupo") cuerpo.append(croma);
    const f = c.filtro;
    cuerpo.append(grupo("Filtros", el("div", { class: "chips" }, ...Object.entries(R.PRESETS).map(([k, v]) => el("button", { class: f.preset === k ? "activo" : "", onclick: () => cambio(() => { f.preset = k; }) }, v.nombre)))));
    const ajustes = el("details", { class: "mas-ajustes", open: true }, el("summary", {}, "Ajustes de color"),
      deslizador("Brillo", f.brillo, -1, 1, 0.01, sig, v => f.brillo = v),
      deslizador("Contraste", f.contraste, -1, 1, 0.01, sig, v => f.contraste = v),
      deslizador("Saturación", f.saturacion, -1, 1, 0.01, sig, v => f.saturacion = v),
      deslizador("Temperatura", f.temperatura, -1, 1, 0.01, sig, v => f.temperatura = v),
      deslizador("Tono", f.tono, -1, 1, 0.01, sig, v => f.tono = v),
      deslizador("Desenfoque", f.desenfoque, 0, 1, 0.01, pct, v => f.desenfoque = v),
      deslizador("Viñeta", f.vineta, 0, 1, 0.01, pct, v => f.vineta = v),
      deslizador("Grano", f.grano, 0, 1, 0.01, pct, v => f.grano = v),
      el("button", { class: "chico", onclick: () => cambio(() => { Object.assign(f, { brillo: 0, contraste: 0, saturacion: 0, temperatura: 0, tono: 0, desenfoque: 0, vineta: 0, grano: 0 }); }) }, "Volver a cero"));
    cuerpo.append(ajustes);
    cuerpo.append(seccionColor(c));
  }
  cuerpo.append(grupo("", el("div", { class: "fila" },
    el("button", { class: "chico", onclick: cortarSel }, "✂ Cortar"), el("button", { class: "chico", onclick: duplicarSel }, "⧉ Duplicar"),
    visual ? el("button", { class: "chico", onclick: () => moverCapa(c, 1) }, "▲ Adelante") : null,
    visual ? el("button", { class: "chico", onclick: () => moverCapa(c, -1) }, "▼ Atrás") : null,
    el("button", { class: "chico", onclick: borrarSel }, "🗑 Borrar"),
    el("button", { class: "chico", onclick: borrarYJuntar, title: "Borra y corre lo que viene después para que no quede hueco" }, "🗑 Borrar y juntar"),
    visual || c.tipo === "censura" ? el("button", { class: "chico", onclick: () => abrirAgrupar(c) }, "▣ Agrupar…") : null)));
}
function cambiarVel(c, v) {
  // mantener el mismo pedazo del archivo: más rápido = más corto
  const fuente = c.dur * c.vel;
  c.vel = Math.round(v * 100) / 100; c.dur = Math.max(0.1, fuente / c.vel);
}
function moverCapa(c, dir) {
  const ps = estado.proyecto.pistas.filter(p => p.tipo === "visual");
  const actual = ps.find(p => p.clips.includes(c)); const i = ps.indexOf(actual) + dir;
  if (i < 0) return aviso("Ya está atrás de todo");
  cambio(() => {
    let destino = ps[i];
    if (!destino) destino = pistaLibre("visual", c.ini, c.dur, null);
    actual.clips.splice(actual.clips.indexOf(c), 1); destino.clips.push(c);
  });
}

/* ===================== Cortar, duplicar, borrar ===================== */
function clipParaAccion() {
  const c = clipSel(); if (c) return c;
  const act = clipsActivos(estado.t).find(x => x.pi === estado.proyecto.pistas[0]);
  return act?.c || null;
}
function cortarSel() {
  const c = clipParaAccion(); if (!c) return aviso("Tocá un clip o poné el cursor encima");
  const t = estado.t;
  if (t <= c.ini + 0.05 || t >= c.ini + c.dur - 0.05) return aviso("Poné el cursor en el medio del clip");
  cambio(() => {
    const { pista } = P.buscarClip(estado.proyecto, c.id);
    const b = JSON.parse(JSON.stringify(c)); b.id = P.uid(); nuevosIdsHijos(b);
    const corte = t - c.ini;
    if (b.tipo === "grupo") for (const k of b.capas) k.clips = k.clips.filter(h => h.ini + h.dur > corte).map(h => ({ ...h, ini: h.ini - corte }));
    c.dur = corte; c.animSalida = ""; c.fadeOut = 0;
    b.ini = t; b.dur -= corte; b.animEntrada = ""; b.fadeIn = 0;
    if (b.tipo === "video" || b.tipo === "audio" || b.tipo === "lottie") { b.entrada = MV.tiempoFuente(c, corte); if (c.rampa) { c.rampa = ""; b.rampa = ""; } }
    if (c.claves?.length) {
      const enCorte = MV.valoresClave(c, corte);
      b.claves = [{ ...enCorte, t: 0, curva: "suave" }, ...c.claves.filter(k => k.t > corte).map(k => ({ ...k, t: k.t - corte }))];
      c.claves = [...c.claves.filter(k => k.t < corte), { ...enCorte, t: corte, curva: "suave" }];
    }
    pista.clips.push(b); estado.sel = b.id;
  });
}
function duplicarSel() {
  const c = clipSel(); if (!c) return aviso("Tocá un clip primero");
  cambio(() => {
    const { pista } = P.buscarClip(estado.proyecto, c.id);
    const b = JSON.parse(JSON.stringify(c)); b.id = P.uid(); b.ini = c.ini + c.dur; nuevosIdsHijos(b);
    if (pista === estado.proyecto.pistas[0]) pista.clips.forEach(x => { if (x !== c && x.ini >= c.ini + c.dur - 0.01) x.ini += c.dur; });
    else if (!libre(pista, b.ini, b.dur)) { const p2 = pistaLibre(pista.tipo, b.ini, b.dur, pista); p2.clips.push(b); estado.sel = b.id; return; }
    pista.clips.push(b); estado.sel = b.id;
  });
}
function nuevosIdsHijos(g) { for (const k of g.capas || []) for (const h of k.clips) h.id = P.uid(); }
const esPrincipal = (c) => P.buscarClip(estado.proyecto, c.id)?.pista === estado.proyecto.pistas.find(p => p.tipo === "visual");
/** Borra el clip y corre lo que viene después en su pista, sin dejar hueco (ripple). */
function borrarYJuntar() {
  const c = clipSel(); if (!c) return aviso("Tocá un clip primero");
  cambio(() => {
    const { pista } = P.buscarClip(estado.proyecto, c.id);
    pista.clips.splice(pista.clips.indexOf(c), 1);
    pista.clips.forEach(x => { if (x.ini >= c.ini + c.dur - 0.01) x.ini = Math.max(0, x.ini - c.dur); });
    M.soltar(c.id); estado.sel = null;
  });
  cerrarInspector(); aviso("Borrado y juntado");
}
/* ---------- grupos (como una secuencia anidada) ---------- */
function abrirAgrupar(c) {
  const p = estado.proyecto;
  const lista = [];
  p.pistas.forEach((pi, ip) => { if (pi.tipo === "visual") pi.clips.forEach(x => { if (x.tipo !== "grupo") lista.push({ x, pi, ip }); }); });
  const solapa = (x) => x.ini < c.ini + c.dur - 0.01 && x.ini + x.dur > c.ini + 0.01;
  const marcados = new Set(lista.filter(({ x }) => x === c || solapa(x)).map(({ x }) => x.id));
  const nombre = (x) => ({ texto: "T " + (x.texto || "").slice(0, 24), censura: "Zona tapada", ajuste: "Capa de ajuste" }[x.tipo] || (M.ficha(x.medioId)?.nombre || x.tipo));
  const dlg = el("dialog", { class: "dialogo" }, el("h3", {}, "Agrupar clips"), el("div", { class: "aviso-chico" }, "Elegí qué va junto. El grupo se mueve, se anima y se colorea como un solo clip."));
  const box = el("div", { class: "ck-lista" });
  for (const { x, pi } of lista.sort((a, b) => a.x.ini - b.x.ini)) {
    const cb = el("input", { type: "checkbox", checked: marcados.has(x.id) });
    cb.onchange = () => { if (cb.checked) marcados.add(x.id); else marcados.delete(x.id); };
    box.append(el("label", { class: "ck-item" }, cb, el("span", {}, `${nombre(x)} · ${pi.nombre} · ${fmt(x.ini)}`)));
  }
  dlg.append(box, el("div", { class: "fila fin" }, el("button", { class: "chico", onclick: () => { dlg.close(); dlg.remove(); } }, "Cancelar"),
    el("button", { class: "btn", onclick: () => { if (marcados.size < 1) return; dlg.close(); dlg.remove(); agrupar([...marcados]); } }, "Agrupar")));
  document.body.append(dlg); dlg.showModal();
}
function agrupar(ids) {
  cambio(() => {
    const p = estado.proyecto, elegidos = [];
    p.pistas.forEach((pi, ip) => pi.clips.forEach(x => { if (ids.includes(x.id)) elegidos.push({ x, pi, ip }); }));
    if (!elegidos.length) return;
    const ini = Math.min(...elegidos.map(e => e.x.ini)), fin = Math.max(...elegidos.map(e => e.x.ini + e.x.dur));
    const capas = [];
    for (const pi of p.pistas) {
      const de = elegidos.filter(e => e.pi === pi); if (!de.length) continue;
      capas.push({ nombre: pi.nombre, clips: de.map(e => ({ ...e.x, ini: +(e.x.ini - ini).toFixed(3) })) });
      pi.clips = pi.clips.filter(x => !ids.includes(x.id));
    }
    const g = P.clipBase("grupo", { ini, dur: +(fin - ini).toFixed(3), capas });
    const destino = elegidos.sort((a, b) => a.ip - b.ip)[0].pi;
    (libre(destino, ini, g.dur) ? destino : pistaLibre("visual", ini, g.dur, destino)).clips.push(g);
    estado.sel = g.id;
  });
  aviso("Agrupado. Tocá Desagrupar para separarlo.", 3500);
}
function desagrupar(g) {
  cambio(() => {
    const p = estado.proyecto, { pista } = P.buscarClip(p, g.id);
    pista.clips.splice(pista.clips.indexOf(g), 1);
    for (const k of g.capas || []) for (const h of k.clips) {
      if (h.ini >= g.dur) continue;
      const x = { ...h, ini: +(g.ini + Math.max(0, h.ini)).toFixed(3), dur: Math.min(h.dur - Math.max(0, -h.ini), g.dur - Math.max(0, h.ini)) };
      if (h.ini < 0 && (x.tipo === "video" || x.tipo === "audio")) x.entrada = MV.tiempoFuente(h, -h.ini);
      const pi = p.pistas.find(q => q.nombre === k.nombre && q.tipo === "visual") || p.pistas.find(q => q.tipo === "visual");
      (libre(pi, x.ini, x.dur) ? pi : pistaLibre("visual", x.ini, x.dur, pi)).clips.push(x);
    }
    estado.sel = null;
  });
}
/* ---------- seguir movimiento (tracking) ---------- */
async function seguirMovimiento(c) {
  const p = estado.proyecto, t0 = Math.max(estado.t, c.ini);
  const planos = P.clipsPlanos(p).filter(x => x.pi.tipo === "visual" && !x.pi.oculta && x.c.tipo === "video" && x.c.id !== c.id && t0 >= x.c.ini && t0 < x.c.ini + x.c.dur);
  const iSel = p.pistas.findIndex(pi => pi.clips.includes(c));
  const v0 = planos.filter(x => p.pistas.indexOf(p.pistas.find(pi => pi.clips.some(y => y.id === (x.c._grupo || x.c.id)))) <= iSel).pop() || planos[0];
  if (!v0) return aviso("No hay un video abajo en este momento para seguir.", 3500);
  const V = v0.c;
  const fin = Math.min(c.ini + c.dur, V.ini + V.dur);
  if (fin - t0 < 0.2) return aviso("Queda muy poco video desde acá. Poné el cursor antes.", 3500);
  // se mira el video como sale en el cuadro (con su encuadre), en chico
  const SW = 240, SH = Math.round(SW * p.alto / p.ancho);
  const lienzo = document.createElement("canvas"); lienzo.width = SW; lienzo.height = SH;
  const g = lienzo.getContext("2d", { willReadFrequently: true });
  const vid = document.createElement("video"); vid.muted = true; vid.playsInline = true; vid.preload = "auto"; vid.src = M.urlDe(V.medioId);
  await new Promise((ok, mal) => { vid.onloadeddata = ok; vid.onerror = () => mal(new Error("No pude abrir el video")); setTimeout(ok, 8000); });
  const ir = (s) => new Promise(ok => { const to = setTimeout(ok, 3000); vid.addEventListener("seeked", () => { clearTimeout(to); ok(); }, { once: true }); vid.currentTime = s; });
  const solo = { ...p, pistas: [{ tipo: "visual", clips: [{ ...V, claves: V.claves }] }], subs: { oculto: true, items: [] }, camara: null };
  const gris = async (t) => {
    await ir(Math.min(vid.duration - 0.01, MV.tiempoFuente(V, t - V.ini)));
    R.dibujarCuadro(g, solo, t, () => ({ fuente: vid, w: vid.videoWidth, h: vid.videoHeight }));
    const d = g.getImageData(0, 0, SW, SH).data, out = new Float32Array(SW * SH);
    for (let i = 0; i < out.length; i++) out[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11;
    return out;
  };
  // zona a seguir: la de la zona tapada, o un cuadrado alrededor del clip
  const ltc = t0 - c.ini, cc = MV.enMomento(c, ltc);
  let bw = c.tipo === "censura" ? c.ancho * cc.escala * SW : SW * 0.16, bh = c.tipo === "censura" ? c.alto * cc.escala * SH : SW * 0.16;
  bw = Math.max(10, Math.min(SW * 0.5, Math.round(bw))); bh = Math.max(10, Math.min(SH * 0.5, Math.round(bh)));
  let cx = cc.x * SW, cy = cc.y * SH;
  estado.historial();
  const paso = 1 / 15, busca = Math.round(SW * 0.08);
  const puntos = [{ t: t0, x: cc.x, y: cc.y }];
  aviso("Siguiendo… 0%", 0);
  let ant = await gris(t0);
  const tomar = (img, x, y) => { const T = new Float32Array(bw * bh); const x0 = Math.round(x - bw / 2), y0 = Math.round(y - bh / 2); for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) { const xx = Math.max(0, Math.min(SW - 1, x0 + i)), yy = Math.max(0, Math.min(SH - 1, y0 + j)); T[j * bw + i] = img[yy * SW + xx]; } return T; };
  let plantilla = tomar(ant, cx, cy);
  const original = plantilla.slice();
  seguirCancelado = false;
  for (let t = t0 + paso; t < fin - 0.01; t += paso) {
    if (seguirCancelado) break;
    const img = await gris(t);
    let mejor = Infinity, mx = cx, my = cy;
    const st = bw * bh > 900 ? 2 : 1;
    for (let dy = -busca; dy <= busca; dy += 2) for (let dx = -busca; dx <= busca; dx += 2) {
      const x0 = Math.round(cx + dx - bw / 2), y0 = Math.round(cy + dy - bh / 2);
      if (x0 < 0 || y0 < 0 || x0 + bw > SW || y0 + bh > SH) continue;
      let s = 0;
      for (let j = 0; j < bh; j += st) { const fila = (y0 + j) * SW + x0, pf = j * bw; for (let i = 0; i < bw; i += st) s += Math.abs(img[fila + i] - plantilla[pf + i]); if (s >= mejor) break; }
      if (s < mejor) { mejor = s; mx = cx + dx; my = cy + dy; }
    }
    // afinar de a un pixel
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x0 = Math.round(mx + dx - bw / 2), y0 = Math.round(my + dy - bh / 2);
      if (x0 < 0 || y0 < 0 || x0 + bw > SW || y0 + bh > SH) continue;
      let s = 0; for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) s += Math.abs(img[(y0 + j) * SW + x0 + i] - plantilla[j * bw + i]);
      if (s * (st * st) < mejor) { mejor = s * st * st; mx += dx; my += dy; }
    }
    cx = mx; cy = my;
    const nueva = tomar(img, cx, cy);
    for (let k = 0; k < plantilla.length; k++) plantilla[k] = original[k] * 0.5 + (plantilla[k] * 0.6 + nueva[k] * 0.4) * 0.5;
    puntos.push({ t, x: cx / SW, y: cy / SH });
    aviso(`Siguiendo… ${Math.round((t - t0) / (fin - t0) * 100)}%  (tocá acá para parar)`, 0);
  }
  vid.removeAttribute("src"); vid.load();
  // fotogramas clave en el clip (se reemplazan los que había en ese tramo)
  const dx0 = c.x - cc.x, dy0 = c.y - cc.y;
  c.claves = (c.claves || []).filter(k => k.t < ltc - 0.01 || k.t > puntos[puntos.length - 1].t - c.ini + 0.01);
  const base = { escala: cc.escala, rot: cc.rot || 0, opac: cc.opac ?? 1 };
  for (const q of puntos) c.claves.push({ t: +(q.t - c.ini).toFixed(3), curva: "lineal", x: q.x + dx0, y: q.y + dy0, ...base });
  c.claves.sort((a, b) => a.t - b.t);
  guardar(); todo();
  aviso(seguirCancelado ? "Paré el seguimiento. Lo que siguió quedó guardado." : `Listo: lo sigue ${(puntos[puntos.length - 1].t - t0).toFixed(1)} s. Si se corre, mové el cursor, acomodalo y seguí desde ahí.`, 5000);
}
let seguirCancelado = false;
$("aviso").addEventListener("click", () => { seguirCancelado = true; });
function borrarSel() {
  if (String(estado.sel).startsWith("sub:")) { const i = +estado.sel.slice(4); cambio(() => { estado.proyecto.subs.items.splice(i, 1); estado.sel = null; }); return; }
  const c = clipSel(); if (!c) return aviso("Tocá un clip primero");
  cambio(() => {
    const { pista } = P.buscarClip(estado.proyecto, c.id);
    pista.clips.splice(pista.clips.indexOf(c), 1);
    // en la pista principal no quedan huecos
    if (pista === estado.proyecto.pistas[0]) pista.clips.forEach(x => { if (x.ini >= c.ini + c.dur - 0.01) x.ini -= c.dur; });
    M.soltar(c.id); estado.sel = null;
  });
  cerrarInspector();
}
$("cortar").onclick = cortarSel; $("duplicar").onclick = duplicarSel; $("borrar").onclick = borrarSel;
$("zoom").oninput = (e) => linea.zoom(+e.target.value);

/* ===================== Subtítulos ===================== */
let marcarSubActual = null;
function usarParaSubs(c) { cambio(() => { estado.proyecto.subs.vozClip = c.id; }); abrirPanel("subtitulos"); if (esCelu()) cerrarInspector(); }
function clipsConVoz() {
  const out = [];
  for (const pi of estado.proyecto.pistas) for (const c of pi.clips) if (c.tipo === "audio" || c.tipo === "video") out.push(c);
  return out;
}
async function sincronizarSubs() {
  const s = estado.proyecto.subs;
  if (!s.guion.trim()) return aviso("Pegá el guion primero");
  const c = clipsConVoz().find(x => x.id === s.vozClip) || clipsConVoz().find(x => x.tipo === "audio");
  if (!c) return aviso("Sumá la voz al video o elegí cuál usar");
  aviso("Escuchando las pausas de la voz…", 0);
  const buf = await M.sonido(c.medioId);
  if (!buf) return aviso("No pude leer el sonido de ese archivo", 4000);
  // tomar solo el pedazo que se usa, ya acelerado si corresponde
  const sr = buf.sampleRate, a = Math.floor(c.entrada * sr), n = Math.floor(c.dur * c.vel * sr);
  const canal = buf.getChannelData(0).subarray(a, Math.min(buf.length, a + n));
  const items = S.sincronizar(s.guion, canal, sr, canal.length / sr, s.palabras);
  cambio(() => { s.vozClip = c.id; s.items = items.map(it => ({ texto: it.texto, ini: c.ini + it.ini / c.vel, fin: c.ini + it.fin / c.vel })); });
  aviso(`Listo: ${items.length} subtítulos. Revisalos con ▶.`, 3500);
}
function dibujarSubs() {
  const panel = $("p-subtitulos"); const s = estado.proyecto?.subs; if (!s) return;
  const yaFoco = document.activeElement && panel.contains(document.activeElement) && document.activeElement.tagName === "TEXTAREA";
  if (yaFoco) return;
  panel.innerHTML = "";
  const ta = el("textarea", { rows: 4, placeholder: "Pegá acá el guion" }); ta.value = s.guion;
  ta.oninput = () => { s.guion = ta.value; guardar(); };
  const voces = clipsConVoz();
  if (!voces.some(c => c.id === s.vozClip)) s.vozClip = (voces.find(c => c.tipo === "audio") || voces[0])?.id || null;
  const selVoz = el("select", { onchange: () => cambio(() => { s.vozClip = selVoz.value; }) },
    voces.length ? voces.map(c => el("option", { value: c.id, selected: c.id === s.vozClip }, (M.ficha(c.medioId)?.nombre || c.tipo) + ` (${fmt(c.ini)})`)) : el("option", {}, "Sumá la voz primero"));
  panel.append(
    grupo("Guion", ta),
    grupo("Voz", selVoz),
    deslizador("Palabras", s.palabras, 1, 10, 1, v => v, v => { s.palabras = v; }),
    el("div", { class: "fila" },
      el("button", { class: "btn principal", onclick: () => { s.guion = ta.value; sincronizarSubs(); } }, "Sincronizar con la voz"),
      el("button", { class: "btn", onclick: () => empezarMarcar() }, "Marcar tocando")),
    el("div", { class: "aviso-chico" }, "Marcar tocando: das play y tocás cada vez que empieza el subtítulo siguiente."),
  );
  // estilo
  const e = s.estilo;
  const estilos = el("div", { class: "chips" });
  P.leerPref("estilosSubs", []).then(mios => {
    estilos.append(...[...mios.map(x => ["★ " + x.nombre, x]), ...Object.values(X.ESTILOS_SUBS).map(x => [x.nombre, x])].map(([n, x]) =>
      el("button", { onclick: () => cambio(() => { const { nombre, ...r } = x; Object.assign(s.estilo, r); }) }, n)),
      el("button", { class: "activo", onclick: async () => { const n = prompt("Nombre del estilo", "Mi estilo"); if (!n) return; mios.unshift({ ...JSON.parse(JSON.stringify(s.estilo)), nombre: n.slice(0, 30) }); await P.guardarPref("estilosSubs", mios); aviso("Estilo guardado"); dibujarSubs(); } }, "＋ Guardar el mío"));
  });
  panel.append(grupo("Estilos", estilos));
  const est = el("details", { class: "mas-ajustes" }, el("summary", {}, "Estilo"),
    grupo("Letra", selector(L.todas().map(l => [l.nombre, l.nombre]), e.fuente, v => e.fuente = v)),
    deslizador("Tamaño", e.tam, 24, 160, 1, v => v, v => e.tam = v),
    deslizador("Altura", e.y, 0.08, 0.95, 0.01, pct, v => e.y = v),
    grupo("Colores", el("div", { class: "fila" }, "Letra", color(e.color, v => e.color = v), "Palabra", color(e.resalte, v => e.resalte = v), "Caja", color(e.cajaColor, v => e.cajaColor = v))),
    grupo("Resaltar la palabra que se dice", segmentos([[true, "Sí"], [false, "No"]], e.porPalabra, v => e.porPalabra = v)),
    grupo("Caja", segmentos([[true, "Con caja"], [false, "Sin caja"]], e.caja, v => e.caja = v)),
    deslizador("Borde", e.borde, 0, 3, 0.1, v => v.toFixed(1), v => e.borde = v),
    grupo("Mayúsculas", segmentos([[false, "Normal"], [true, "MAYÚSCULAS"]], e.mayus, v => e.mayus = v)),
    grupo("Palabra que se dice", segmentos([["color", "Color"], ["caja", "En caja"], ["grande", "Más grande"]], e.cajaPalabra ? "caja" : e.palabraGrande ? "grande" : "color", v => { e.cajaPalabra = v === "caja"; e.palabraGrande = v === "grande"; })),
    grupo("Borde y sombra", el("div", { class: "fila" }, "Borde", color(e.bordeColor || "#000000", v => e.bordeColor = v), segmentos([[false, "Sin sombra"], [true, "Sombra"]], !!e.sombra, v => e.sombra = v))),
    grupo("Al aparecer", segmentos([["", "Nada"], ["pop", "Pop"], ["subir", "Subir"]], e.anim, v => e.anim = v)));
  panel.append(est);
  // lista
  const lista = el("div", { class: "subs-lista" });
  s.items.forEach((it, i) => {
    const inp = el("input", { type: "text", value: it.texto });
    inp.onchange = () => cambio(() => { it.texto = inp.value; });
    const corrida = (d) => cambio(() => { it.ini = Math.max(0, it.ini + d); const prev = s.items[i - 1]; if (prev && Math.abs(prev.fin - (it.ini - d)) < 0.02) prev.fin = it.ini; if (it.fin < it.ini + 0.1) it.fin = it.ini + 0.1; });
    lista.append(el("div", { class: "sub-item", "data-i": i },
      el("span", { class: "t", onclick: () => { irA(it.ini); estado.sel = "sub:" + i; linea.dibujar(); } }, fmt(it.ini)), inp,
      el("span", { class: "aj" }, el("button", { title: "Antes", onclick: () => corrida(-0.1) }, "−"), el("button", { title: "Después", onclick: () => corrida(0.1) }, "+"))));
  });
  if (s.items.length) panel.append(grupo(`${s.items.length} subtítulos`, lista));
  panel.append(el("div", { class: "fila" },
    el("button", { class: "chico", onclick: () => bajar(new Blob([S.aSrt(s.items)], { type: "text/plain" }), (estado.proyecto.nombre || "subtitulos") + ".srt") }, "Bajar .srt"),
    el("label", { class: "chico" }, "Subir .srt", el("input", { type: "file", accept: ".srt", hidden: true, onchange: async (ev) => { const f = ev.target.files[0]; if (!f) return; const items = S.deSrt(await f.text()); cambio(() => { s.items = items; }); } })),
    el("button", { class: "chico", onclick: () => { if (confirm("¿Borrar todos los subtítulos?")) cambio(() => { s.items = []; }); } }, "Borrar todos")));
  marcarSubActual = () => { const i = s.items.findIndex(x => estado.t >= x.ini && estado.t < x.fin); panel.querySelectorAll(".sub-item").forEach(d => d.classList.toggle("ahora", +d.dataset.i === i)); };
  marcarSubActual();
}
function inspectorSub(cuerpo, i) {
  const s = estado.proyecto.subs, it = s.items[i]; if (!it) return;
  $("inspTitulo").textContent = "Subtítulo";
  const inp = el("textarea", { rows: 2 }); inp.value = it.texto;
  inp.onchange = () => cambio(() => { it.texto = inp.value; });
  cuerpo.append(grupo("Texto", inp),
    deslizador("Empieza", it.ini, 0, Math.max(it.fin, P.duracionTotal(estado.proyecto)), 0.01, v => v.toFixed(2) + " s", v => { it.ini = Math.min(v, it.fin - 0.1); }),
    deslizador("Termina", it.fin, 0, P.duracionTotal(estado.proyecto) + 5, 0.01, v => v.toFixed(2) + " s", v => { it.fin = Math.max(v, it.ini + 0.1); }),
    el("div", { class: "fila" },
      el("button", { class: "chico", onclick: () => cambio(() => { const prev = s.items[i - 1]; it.ini = estado.t; if (prev) prev.fin = Math.min(prev.fin, estado.t); }) }, "Empieza en el cursor"),
      el("button", { class: "chico", onclick: () => cambio(() => { const pal = it.texto.split(" "); if (pal.length < 2) return; const mitad = Math.ceil(pal.length / 2), medio = it.ini + (it.fin - it.ini) * mitad / pal.length; s.items.splice(i + 1, 0, { texto: pal.slice(mitad).join(" "), ini: medio, fin: it.fin }); it.texto = pal.slice(0, mitad).join(" "); it.fin = medio; }) }, "Partir en dos"),
      el("button", { class: "chico", onclick: () => { const n = s.items[i + 1]; if (!n) return; cambio(() => { it.texto += " " + n.texto; it.fin = n.fin; s.items.splice(i + 1, 1); }); } }, "Unir con el siguiente"),
      el("button", { class: "chico", onclick: borrarSel }, "🗑 Borrar")));
}

/* marcar tocando: cada toque fija dónde empieza el subtítulo siguiente */
let marcando = null;
function empezarMarcar() {
  const s = estado.proyecto.subs;
  if (!s.items.length) {
    if (!s.guion.trim()) return aviso("Pegá el guion primero");
    s.items = S.trozos(s.guion.replace(/\s+/g, " ").trim(), s.palabras).map(t => ({ texto: t.texto, ini: 0, fin: 0 }));
  }
  estado.historial();
  if (esCelu()) cerrarPaneles();
  const caja = el("div", { class: "marcar" });
  let k = 0;
  const prox = el("div", { class: "prox" });
  const pintar = () => { prox.textContent = k < s.items.length ? s.items[k].texto : "¡Listo!"; };
  const tocar = () => {
    if (k >= s.items.length) return terminar();
    if (k > 0) s.items[k - 1].fin = estado.t;
    s.items[k].ini = estado.t; s.items[k].fin = estado.t + 1.5; k++;
    if (k >= s.items.length) { s.items[k - 1].fin = Math.min(P.duracionTotal(estado.proyecto) || estado.t + 2, estado.t + 2.5); }
    pintar(); linea.dibujar();
  };
  const terminar = () => { document.removeEventListener("keydown", tecla, true); caja.remove(); marcando = null; pausar(); guardar(); todo(); };
  const tecla = (e) => { if (e.code === "Space" || e.code === "Enter") { e.preventDefault(); e.stopPropagation(); tocar(); } if (e.code === "Escape") terminar(); };
  document.addEventListener("keydown", tecla, true);
  caja.append(el("div", { class: "aviso-chico" }, "Tocá cuando empiece:"), prox,
    el("button", { class: "btn principal ahora", onpointerdown: (e) => { e.preventDefault(); tocar(); } }, "Ahora"),
    el("div", { class: "fila fin" }, el("button", { class: "btn", onclick: terminar }, "Terminar")));
  document.body.append(caja); pintar();
  irA(0); marcando = { tick() {} }; reproducir();
}

/* ===================== Grabar con teleprompter ===================== */
function dibujarGrabar() {
  const p = $("p-grabar"); p.innerHTML = "";
  const s = estado.proyecto.subs;
  if (s.prompter === undefined) s.prompter = s.guion || "";
  const ta = el("textarea", { rows: 6, placeholder: "Pegá el guion acá" }); ta.value = s.prompter;
  ta.oninput = () => { s.prompter = ta.value; guardar(); };
  const link = el("input", { type: "text", placeholder: "Link de Google Docs" });
  const poner = (t) => { s.prompter = t; ta.value = t; guardar(); aviso("Guion listo"); };
  const terminar = async (f) => {
    aviso("Guardando la grabación…", 0);
    try { const m = await M.importar(f); await sumarMedio(m, false, true); aviso("Listo: está en tu video y en Archivos"); dibujarBiblioteca(); }
    catch (e) { aviso("No se pudo guardar: " + e.message, 5000); }
  };
  p.append(
    grupo("Guion", ta),
    el("div", { class: "fila" },
      el("label", { class: "chico" }, "Subir .docx o .txt", el("input", { type: "file", hidden: true, accept: ".docx,.txt,.md,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document", onchange: async (e) => { const f = e.target.files[0]; e.target.value = ""; if (!f) return; try { poner(await G.leerGuion(f)); } catch (err) { aviso(err.message, 4000); } } })),
      el("button", { class: "chico", onclick: () => { if (!s.guion) return aviso("No hay guion en Subtítulos"); poner(s.guion); } }, "Usar el de Subtítulos")),
    el("div", { class: "fila", style: "margin-top:8px" }, link, el("button", { class: "chico", onclick: async () => { try { poner(await G.leerGoogleDoc(link.value.trim())); } catch (e) { aviso(e.message, 5000); } } }, "Traer")),
    el("div", { class: "aviso-chico" }, "Desde Google Docs: compartí el documento con cualquier persona con el link y pegalo acá, o bajalo como .docx y subilo."),
    el("div", { class: "fila", style: "margin-top:12px" },
      el("button", { class: "btn principal", onclick: () => { if (esCelu()) cerrarPaneles(); G.abrirGrabacion({ guion: ta.value, alTerminar: terminar, aviso }); } }, "🎥 Grabar video"),
      el("button", { class: "btn", onclick: () => { if (esCelu()) cerrarPaneles(); G.abrirGrabacion({ guion: ta.value, soloVoz: true, alTerminar: terminar, aviso }); } }, "🎙 Grabar solo voz")),
    el("div", { class: "aviso-chico" }, "Al terminar, la grabación se suma al video y queda en Archivos."));
}

/* ===================== Más herramientas ===================== */
function abrirWeb(url) {
  if (!/^https?:\/\//i.test(url)) url = /\s/.test(url) || !/\./.test(url) ? "https://www.google.com/search?q=" + encodeURIComponent(url) : "https://" + url;
  const B = window.Capacitor?.Plugins?.Browser;
  if (NATIVO && B) B.open({ url }); else window.open(url, "_blank", "noopener");
}
async function dibujarHerramientas() {
  const p = $("p-herramientas"); p.innerHTML = "";
  const enlace = (ic, titulo, sub, url) => el("button", { class: "herramienta", onclick: () => abrirWeb(url) }, el("span", { class: "ic" }, ic), el("div", {}, el("b", {}, titulo), el("small", {}, sub)));
  const favs = await P.leerPref("favoritos", []);
  const dir = el("input", { type: "text", placeholder: "Dirección o búsqueda", enterkeyhint: "go" });
  const ir = () => { const v = dir.value.trim(); if (v) abrirWeb(v); };
  dir.addEventListener("keydown", (e) => { if (e.key === "Enter") ir(); });
  const guardarFav = async () => {
    let v = dir.value.trim(); if (!v) return aviso("Escribí una dirección");
    if (!/^https?:\/\//i.test(v)) v = "https://" + v;
    const n = prompt("Nombre del botón", new URL(v).hostname.replace(/^www\./, "")); if (!n) return;
    favs.push({ nombre: n.slice(0, 30), url: v }); await P.guardarPref("favoritos", favs); dibujarHerramientas();
  };
  p.append(...[
    el("div", { class: "titulito" }, "Navegador"),
    el("div", { class: "fila" }, dir, el("button", { class: "chico activo", onclick: ir }, "Ir"), el("button", { class: "chico", onclick: guardarFav }, "＋ Botón")),
    favs.length ? el("div", { class: "chips", style: "margin:8px 0 4px" }, ...favs.map((f, i) => el("button", { onclick: () => abrirWeb(f.url), oncontextmenu: async (e) => { e.preventDefault(); if (confirm(`¿Sacar "${f.nombre}"?`)) { favs.splice(i, 1); await P.guardarPref("favoritos", favs); dibujarHerramientas(); } } }, f.nombre))) : null,
    favs.length ? el("div", { class: "aviso-chico" }, "Mantené apretado un botón para sacarlo.") : null,
    el("div", { class: "titulito", style: "margin-top:14px" }, "Afuera del editor"),
    enlace("🎙", "Voces de Gemini", "Generá la voz y subila acá", "https://aistudio.google.com/generate-speech"),
    enlace("🎬", "Google AI Studio", "Para generar videos con Veo", "https://aistudio.google.com/"),
    enlace("🌀", "Google Flow", "Escenas y clips con Veo", "https://flow.google/"),
    enlace("✨", "Limpiar voz en Adobe Podcast", "Subí la voz, bajala limpia y subila acá", "https://podcast.adobe.com/enhance"),
    enlace("👽", "Reddit", "Ideas, historias y tendencias", "https://www.reddit.com/"),
    el("div", { class: "herramienta" }, el("span", { class: "ic" }, "⬇"), el("div", {}, el("b", {}, "Fotos y videos de MercadoLibre"), el("small", {}, NATIVO ? "En Archivos, pegá el link del producto." : "En la PC, con el Bajador de multimedia. En la app del celu, pegando el link en Archivos."))),
    ...(await (async () => { const cks = await P.leerPref("checklists", []); return cks.length ? [el("div", { class: "titulito", style: "margin-top:14px" }, "Checklists"), el("div", { class: "chips" }, ...cks.map(k => el("button", { onclick: () => abrirChecklist(k.id) }, `${k.nombre} · ${k.items.filter(i => !i.titulo && i.hecho).length}/${k.items.filter(i => !i.titulo).length}`)))] : []; })()),
    el("div", { class: "titulito", style: "margin-top:16px" }, estado.proyecto.imagenes ? "Esta imagen" : "Este video"),
    grupo("Tamaño", el("div", { class: "chips" }, ...P.FORMATOS.map(f => el("button", { class: estado.proyecto.ancho === f.ancho && estado.proyecto.alto === f.alto ? "activo" : "", onclick: () => cambiarTam(f.ancho, f.alto) }, f.nombre)))),
    (() => {
      const a = el("input", { type: "number", value: estado.proyecto.ancho, min: 64, max: 3840 }), h = el("input", { type: "number", value: estado.proyecto.alto, min: 64, max: 3840 });
      return grupo("Tamaño a medida", el("div", { class: "fila" }, a, "×", h, el("button", { class: "chico", onclick: () => cambiarTam(+a.value, +h.value) }, "Usar")));
    })(),
    grupo("Color de fondo", color(estado.proyecto.fondo, v => estado.proyecto.fondo = v)),
    grupo("Plantilla", el("button", { class: "btn ancho", onclick: guardarComoPlantilla }, "Guardar como plantilla"),
      el("div", { class: "aviso-chico" }, "Lo que pongas en la pista Video se cambia por las fotos de cada video, y la Voz por cada voz. En los textos podés usar {titulo}, {precio} y {n}.")),
    grupo("", el("button", { class: "btn ancho", onclick: async () => bajar(await cuadroPng(estado.proyecto, estado.t), (estado.proyecto.nombre || "portada") + ".png") }, "Guardar este cuadro como imagen")),
  ].filter(Boolean));
}
function cambiarTam(a, h) {
  a = Math.max(64, Math.min(3840, a | 0)); h = Math.max(64, Math.min(3840, h | 0));
  cambio(() => { estado.proyecto.ancho = a - a % 2; estado.proyecto.alto = h - h % 2; });
  ajustarMarco(); dibujarHerramientas();
}

/* ===================== Exportar ===================== */
let ultimoArchivo = null, cancelar = false;
function bajar(blob, nombre) {
  guardarArchivo(blob, nombre).catch(e => aviso("No se pudo guardar: " + e.message, 4000));
}
$("abrirExportar").onclick = () => {
  pausar();
  const p = estado.proyecto, d = P.duracionTotal(p);
  if (d <= 0) return aviso("Sumá algo al video primero");
  $("expInfo").textContent = `${p.ancho}×${p.alto} · ${fmt(d)}`;
  $("expProgreso").classList.add("oculto"); $("expListo").classList.add("oculto"); $("expIr").classList.remove("oculto");
  $("expImgs").classList.toggle("oculto", !p.imagenes);
  if (p.imagenes) $("expInfo").textContent = `${p.ancho}×${p.alto} · ${p.paginas} ${p.paginas > 1 ? "páginas" : "página"}`;
  $("dlgExportar").showModal();
};
let calidad = "alta";
$("expCalidad").querySelectorAll("button").forEach(b => b.onclick = () => { calidad = b.dataset.v; $("expCalidad").querySelectorAll("button").forEach(x => x.classList.toggle("activo", x === b)); });
$("expCancelar").onclick = () => { cancelar = true; $("dlgExportar").close(); };
$("expIr").onclick = async () => {
  cancelar = false;
  $("expIr").classList.add("oculto"); $("expProgreso").classList.remove("oculto"); $("expListo").classList.add("oculto");
  const t0 = performance.now();
  try {
    guardarYa();
    const f = await exportar(estado.proyecto, { calidad, progreso: (t, k) => { $("expTexto").textContent = t; $("expBarra").style.width = Math.round((k || 0) * 100) + "%"; }, cancelado: () => cancelar });
    ultimoArchivo = f;
    $("expProgreso").classList.add("oculto"); $("expListo").classList.remove("oculto");
    const u = URL.createObjectURL(f); $("expVideo").src = u; $("expBajar").href = u; $("expBajar").download = f.name;
    $("expCompartir").classList.toggle("oculto", !(navigator.canShare && navigator.canShare({ files: [f] })));
    $("expSrt").classList.toggle("oculto", !estado.proyecto.subs.items.length);
    aviso(`Listo en ${Math.round((performance.now() - t0) / 1000)} s`);
  } catch (e) {
    $("expProgreso").classList.add("oculto"); $("expIr").classList.remove("oculto");
    if (e.message !== "cancelado") aviso("No se pudo: " + e.message, 6000);
  }
};
$("expBajar").addEventListener("click", (e) => { if (NATIVO && ultimoArchivo) { e.preventDefault(); bajar(ultimoArchivo, ultimoArchivo.name); } });
$("expCompartir").onclick = () => ultimoArchivo && navigator.share({ files: [ultimoArchivo] }).catch(() => {});
$("expSrt").onclick = () => bajar(new Blob([S.aSrt(estado.proyecto.subs.items)], { type: "text/plain" }), (estado.proyecto.nombre || "subtitulos") + ".srt");
$("expPortada").onclick = async () => bajar(await cuadroPng(estado.proyecto, estado.t), (estado.proyecto.nombre || "portada") + ".png");

$("expImagenes").onclick = async () => {
  const p = estado.proyecto; guardarYa();
  $("expImagenes").disabled = true;
  try {
    const fs = [];
    for (let i = 0; i < p.paginas; i++) {
      aviso(`Imagen ${i + 1} de ${p.paginas}…`, 0);
      const f = await cuadroPng(p, i * PAG + PAG / 2);
      fs.push(new File([f], `${p.nombre || "imagen"}${p.paginas > 1 ? " " + (i + 1) : ""}.png`, { type: "image/png" }));
    }
    await guardarVarios(fs, (k) => aviso(`Guardando ${k} de ${fs.length}…`, 0));
    aviso(`Listas ${fs.length} ${fs.length > 1 ? "imágenes" : "imagen"}`);
  } catch (e) { aviso("No se pudo: " + e.message, 6000); }
  $("expImagenes").disabled = false;
};

/* ===================== Checklists de contenido ===================== */
function leerChecklist(texto, nombre) {
  const items = [];
  for (let l of texto.replace(/\r/g, "").split("\n")) {
    l = l.trim(); if (!l) continue;
    const hecho = /^(?:[-*•]\s*)?\[[xX✓]\]|^[✓✔☑]/.test(l);
    const limpio = l.replace(/^(?:[-*•]\s*)?\[[ xX✓]?\]\s*/, "").replace(/^[-*•☐☑✓✔□■▪◦]\s*/, "").replace(/^\d+[.)]\s+/, "").trim();
    if (!limpio) continue;
    if (/^#+\s/.test(l) || (/:$/.test(limpio) && limpio.length < 60)) items.push({ titulo: true, t: limpio.replace(/^#+\s*/, "").replace(/:$/, "") });
    else items.push({ t: limpio, hecho });
  }
  return { id: P.uid(), nombre: (nombre || "Checklist").slice(0, 60), items, creado: Date.now() };
}
/** Checklist desde una página HTML (Notion, Google Docs, guardada del navegador…). */
function checklistDeHtml(html, nombre) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const titulo = (doc.querySelector("title")?.textContent || "").trim();
  doc.querySelectorAll("script,style,noscript,head").forEach(n => n.remove());
  const items = [];
  const limpio = (t) => t.replace(/\s+/g, " ").trim();
  const hecho = (n) => !!(n.querySelector("input[type=checkbox]:checked, input[type=checkbox][checked], .checkbox-on, [aria-checked=true]") || n.matches?.(".checked, .done, .completed"));
  const vistos = new Set();
  for (const n of doc.body.querySelectorAll("h1,h2,h3,h4,h5,h6,li,label,tr,p")) {
    if ([...vistos].some(v => v.contains(n))) continue;
    // si adentro tiene una lista, la lista manda
    if (n.tagName === "P" && (n.closest("li,label,td") || !n.querySelector("input[type=checkbox]"))) continue;
    if (n.tagName === "LABEL" && (n.closest("li") || !n.querySelector("input[type=checkbox]") && !n.htmlFor)) continue;
    if (n.tagName === "TR" && !n.querySelector("input[type=checkbox]")) continue;
    const copia = n.cloneNode(true); copia.querySelectorAll("ul,ol").forEach(x => x.remove());
    const t = limpio(copia.textContent).replace(/^[☐☑✓✔□■▪◦•\-*]\s*/, "");
    if (!t) continue;
    if (/^H\d$/.test(n.tagName)) { if (t !== titulo || items.length) items.push({ titulo: true, t: t.slice(0, 120) }); }
    else items.push({ t: t.slice(0, 300), hecho: hecho(copia) || /^[☑✓✔]/.test(limpio(n.textContent)) });
    if (n.tagName !== "LI") vistos.add(n);
  }
  if (!items.some(i => !i.titulo)) return leerChecklist(doc.body.innerText || doc.body.textContent || "", titulo || nombre);
  return { id: P.uid(), nombre: (titulo || nombre || "Checklist").slice(0, 60), items, creado: Date.now() };
}
async function dibujarChecklists() {
  const c = $("checklists"); c.innerHTML = "";
  const lista = await P.leerPref("checklists", []);
  if (!lista.length) c.append(el("div", { class: "vacio" }, "Subí un .txt, .docx o pegá tu lista."));
  for (const k of lista) {
    const tot = k.items.filter(i => !i.titulo).length, hechos = k.items.filter(i => !i.titulo && i.hecho).length;
    c.append(el("div", { class: "ck-card", onclick: () => abrirChecklist(k.id) },
      el("b", {}, k.nombre), el("small", {}, `${hechos} de ${tot}`),
      el("div", { class: "barrita" }, el("i", { style: `width:${tot ? hechos / tot * 100 : 0}%` }))));
  }
}
let ckAbierta = null;
async function guardarChecklists(lista) { await P.guardarPref("checklists", lista); dibujarChecklists(); }
async function abrirChecklist(id) {
  ckAbierta = id; await pintarChecklist(); if (!$("dlgChecklist").open) $("dlgChecklist").showModal();
}
async function pintarChecklist() {
  const lista = await P.leerPref("checklists", []); const k = lista.find(x => x.id === ckAbierta); if (!k) return $("dlgChecklist").close();
  const guardarK = () => guardarChecklists(lista).then(pintarChecklist);
  $("ckNombre").value = k.nombre; $("ckNombre").onchange = (e) => { k.nombre = e.target.value.trim() || k.nombre; guardarK(); };
  const tot = k.items.filter(i => !i.titulo).length, hechos = k.items.filter(i => !i.titulo && i.hecho).length;
  $("ckCuenta").textContent = `${hechos} de ${tot}`; $("ckBarra").style.width = (tot ? hechos / tot * 100 : 0) + "%";
  const box = $("ckLista"); box.innerHTML = "";
  k.items.forEach((it, i) => {
    if (it.titulo) return box.append(el("div", { class: "ck-titulo" }, it.t));
    const chk = el("input", { type: "checkbox" }); chk.checked = !!it.hecho;
    box.append(el("label", { class: "ck-item" + (it.hecho ? " hecho" : "") }, chk, el("span", {}, it.t),
      el("button", { class: "x", title: "Sacar", onclick: (e) => { e.preventDefault(); k.items.splice(i, 1); guardarK(); } }, "✕")));
    chk.onchange = () => { it.hecho = chk.checked; guardarK(); };
  });
  const sumar = () => { const v = $("ckNuevo").value.trim(); if (!v) return; k.items.push({ t: v }); $("ckNuevo").value = ""; guardarK(); };
  $("ckSumar").onclick = sumar; $("ckNuevo").onkeydown = (e) => { if (e.key === "Enter") sumar(); };
  $("ckDesmarcar").onclick = () => { k.items.forEach(x => x.hecho = false); guardarK(); };
  $("ckBorrar").onclick = async () => { if (!confirm(`¿Borrar "${k.nombre}"?`)) return; await guardarChecklists(lista.filter(x => x.id !== k.id)); $("dlgChecklist").close(); };
}
async function sumarChecklist(texto, nombre, esHtml) {
  const k = esHtml || /^\uFEFF?\s*(<!--[\s\S]*?-->\s*)?(<!doctype|<html|<head|<meta|<body|<ul|<ol|<div|<table|<h\d)/i.test(texto) ? checklistDeHtml(texto, nombre) : leerChecklist(texto, nombre);
  if (!k.items.length) return aviso("No encontré puntos en ese texto");
  const lista = await P.leerPref("checklists", []); lista.unshift(k); await guardarChecklists(lista);
  abrirChecklist(k.id);
}
$("ckCerrar").onclick = () => { $("dlgChecklist").close(); if (estado.proyecto && !$("p-herramientas").classList.contains("oculto")) dibujarHerramientas(); };
$("subirChecklist").onchange = async (e) => {
  for (const f of e.target.files) { try { const html = /\.html?$/i.test(f.name) || f.type === "text/html"; await sumarChecklist(html ? await f.text() : await G.leerGuion(f), f.name.replace(/\.[^.]+$/, ""), html); } catch (er) { aviso(f.name + ": " + er.message, 4000); } }
  e.target.value = "";
};
$("nuevaChecklist").onclick = () => {
  const n = prompt("Nombre de la checklist", "Checklist de contenido"); if (!n) return;
  sumarChecklist("Primer punto", n).then(async () => {
    const lista = await P.leerPref("checklists", []); lista[0].items = []; await guardarChecklists(lista); pintarChecklist(); $("ckNuevo").focus();
  });
};
$("checklistDoc").onclick = async () => {
  const link = prompt("Pegá el link del Google Doc (compartido con cualquier persona con el link)"); if (!link) return;
  try { aviso("Abriendo…", 0); await sumarChecklist(await G.leerGoogleDoc(link), "Checklist de Docs"); aviso("Lista"); } catch (er) { aviso(er.message, 5000); }
};

/* ===================== Plantillas y tanda ===================== */
async function guardarComoPlantilla() {
  const n = prompt("Nombre de la plantilla", estado.proyecto.nombre || "Mi plantilla"); if (!n) return;
  guardarYa(); await TD.guardarPlantilla(estado.proyecto, n.slice(0, 40)); aviso("Plantilla guardada");
}
async function dibujarPlantillas() {
  const c = $("plantillas"); c.innerHTML = "";
  for (const t of await TD.plantillas()) {
    c.append(el("div", { class: "plantilla" },
      el("b", {}, t.nombre), el("small", {}, `${t.ancho}×${t.alto}${t.incluida ? " · incluida" : ""}`),
      el("div", { class: "fila", style: "margin-top:8px" },
        el("button", { class: "chico", onclick: () => usarPlantilla(t) }, "Usar"),
        el("button", { class: "chico", onclick: () => abrirTanda(t.id) }, "Tanda"),
        t.incluida ? null : el("button", { class: "chico", onclick: async () => { if (confirm(`¿Borrar la plantilla "${t.nombre}"?`)) { await TD.borrarPlantilla(t.id); dibujarPlantillas(); } } }, "Borrar"))));
  }
}
async function usarPlantilla(t) {
  const p = JSON.parse(JSON.stringify(t));
  p.id = P.uid(); p.nombre = t.nombre; p.esPlantilla = false; p.incluida = false; p.creado = p.editado = Date.now(); delete p.relleno;
  await P.guardarProyecto(p); abrir(p.id);
}
const tanda = { items: [], hechos: [], armando: false };
async function abrirTanda(idPlantilla) {
  const sel = $("tdPlantilla"); sel.innerHTML = "";
  for (const t of await TD.plantillas()) sel.append(el("option", { value: t.id }, t.nombre));
  if (idPlantilla) sel.value = idPlantilla;
  tanda.hechos = []; $("tdExportar").classList.add("oculto"); $("tdArmar").classList.remove("oculto"); $("tdProgreso").textContent = "";
  pintarTanda();
  $("dlgTanda").showModal();
}
function leerTanda() {
  const nuevos = TD.separarGuiones($("tdGuiones").value);
  // conservar voces y fotos ya elegidas
  nuevos.forEach((it, i) => { const v = tanda.items[i]; if (v) { it.voz = v.voz; it.medios = v.medios; } });
  tanda.items = nuevos; tanda.hechos = []; $("tdExportar").classList.add("oculto"); pintarTanda();
}
function pintarTanda() {
  const c = $("tdLista"); c.innerHTML = "";
  if (!tanda.items.length) { c.append(el("div", { class: "aviso-chico" }, "Pegá los guiones y tocá Ver los videos.")); return; }
  tanda.items.forEach((it, i) => {
    const titulo = el("input", { type: "text", value: it.titulo, oninput: (e) => it.titulo = e.target.value });
    const precio = el("input", { type: "text", value: it.precio, placeholder: "Precio", style: "width:90px", oninput: (e) => it.precio = e.target.value });
    const fotos = el("input", { type: "file", multiple: true, accept: "image/*,video/*,.svg", hidden: true, onchange: (e) => { it.medios = [...e.target.files]; pintarTanda(); } });
    const voz = el("input", { type: "file", accept: "audio/*,video/*", hidden: true, onchange: (e) => { it.voz = e.target.files[0] || null; pintarTanda(); } });
    const hecho = tanda.hechos[i];
    c.append(el("div", { class: "td-item" },
      el("div", {}, el("div", { class: "fila" }, el("b", {}, `${i + 1}.`), titulo, precio),
        el("small", {}, `${it.guion.split(/\s+/).filter(Boolean).length} palabras · `,
          el("span", { class: it.voz ? "ok" : "" }, it.voz ? "🎙 " + it.voz.name : "sin voz"), " · ",
          el("span", { class: it.medios.length ? "ok" : "" }, it.medios.length ? `🖼 ${it.medios.length}` : "sin fotos"),
          hecho ? el("span", { class: "ok" }, " · ✓ armado") : "")),
      el("div", { class: "fila" },
        el("label", { class: "chico" }, "Voz", voz),
        el("label", { class: "chico" }, "Fotos", fotos),
        hecho ? el("button", { class: "chico", onclick: () => { $("dlgTanda").close(); abrir(hecho.id); } }, "Abrir") : null)));
  });
}
$("abrirTanda").onclick = () => abrirTanda();
$("tdLeer").onclick = leerTanda;
$("tdCerrar").onclick = () => { if (!tanda.armando) $("dlgTanda").close(); };
$("tdVoces").onchange = (e) => {
  if (!tanda.items.length) leerTanda();
  const vs = [...e.target.files].sort((a, b) => a.name.localeCompare(b.name, "es", { numeric: true }));
  vs.forEach((f, i) => { if (tanda.items[i]) tanda.items[i].voz = f; });
  if (vs.length !== tanda.items.length) aviso(`Subiste ${vs.length} voces para ${tanda.items.length} videos`, 4000);
  e.target.value = ""; pintarTanda();
};
$("tdArmar").onclick = async () => {
  if (!tanda.items.length) leerTanda();
  if (!tanda.items.length) return aviso("Pegá al menos un guion");
  const t = (await TD.plantillas()).find(x => x.id === $("tdPlantilla").value);
  tanda.armando = true; $("tdArmar").disabled = true; tanda.hechos = [];
  try {
    for (let i = 0; i < tanda.items.length; i++) {
      const p = await TD.armarUno(t, tanda.items[i], i + 1, (m) => $("tdProgreso").textContent = `Video ${i + 1} de ${tanda.items.length}: ${m}`);
      tanda.hechos[i] = p; pintarTanda();
    }
    $("tdProgreso").textContent = `Listos ${tanda.hechos.length} proyectos. Podés abrir cada uno para retocarlo o exportarlos todos.`;
    $("tdArmar").classList.add("oculto"); $("tdExportar").classList.remove("oculto");
  } catch (e) { aviso("No se pudo: " + e.message, 6000); }
  tanda.armando = false; $("tdArmar").disabled = false; dibujarProyectos();
};
$("tdExportar").onclick = async () => {
  tanda.armando = true; $("tdExportar").disabled = true;
  const archivos = [];
  try {
    for (let i = 0; i < tanda.hechos.length; i++) {
      const p = await P.leerProyecto(tanda.hechos[i].id);
      await M.cargarTodos(p);
      const f = await exportar(p, { calidad, progreso: (txt, k) => $("tdProgreso").textContent = `Exportando ${i + 1} de ${tanda.hechos.length}: ${Math.round((k || 0) * 100)}%`, cancelado: () => false });
      archivos.push(f);
    }
    $("tdProgreso").textContent = "Guardando…";
    await guardarVarios(archivos, (k) => $("tdProgreso").textContent = `Guardando ${k} de ${archivos.length}…`);
    $("tdProgreso").textContent = `Listos ${archivos.length} videos.`;
  } catch (e) { aviso("No se pudo: " + e.message, 6000); }
  tanda.armando = false; $("tdExportar").disabled = false;
};

/* ===================== Teclado (compu) ===================== */
document.addEventListener("keydown", (e) => {
  if (!estado.proyecto || marcando) return;
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
  const k = e.key.toLowerCase();
  if (e.code === "Space") { e.preventDefault(); estado.reproduciendo ? pausar() : reproducir(); }
  else if ((e.ctrlKey || e.metaKey) && k === "z") { e.preventDefault(); e.shiftKey ? rehacer() : deshacer(); }
  else if ((e.ctrlKey || e.metaKey) && k === "y") { e.preventDefault(); rehacer(); }
  else if ((e.ctrlKey || e.metaKey) && k === "d") { e.preventDefault(); duplicarSel(); }
  else if (k === "delete" || k === "backspace") borrarSel();
  else if (k === "s" || k === "c") cortarSel();
  else if (k === "arrowright") irA(estado.t + (e.shiftKey ? 1 : 1 / 30));
  else if (k === "arrowleft") irA(estado.t - (e.shiftKey ? 1 : 1 / 30));
  else if (k === "home") irA(0);
});

/* ===================== Proyectos de Adobe y Lottie ===================== */
function dialogo(titulo, ...hijos) {
  const d = el("dialog", { class: "dialogo" }, el("h3", {}, titulo), ...hijos.filter(Boolean));
  d.addEventListener("close", () => d.remove());
  document.body.append(d); d.showModal(); return d;
}
const elegir = (titulo, opciones) => new Promise(ok => {
  const d = dialogo(titulo, el("div", { class: "ck-lista" }, ...opciones.map((o, i) => el("button", { class: "ck-item", onclick: () => { d.close(); ok(i); } }, el("span", {}, o)))),
    el("div", { class: "fila fin" }, el("button", { class: "chico", onclick: () => { d.close(); ok(-1); } }, "Cancelar")));
});
const sinExt = (n) => String(n || "").toLowerCase().replace(/\.[^.]+$/, "");
/** Busca en la biblioteca los archivos que usa el proyecto; deja subir los que faltan. */
async function enlazarArchivos(nombres) {
  const unicos = [...new Set(nombres.filter(Boolean))];
  if (!unicos.length) return new Map();
  for (;;) {
    const medios = await P.listarMedios();
    const mapa = new Map();
    for (const n of unicos) { const m = medios.find(x => x.nombre.toLowerCase() === n.toLowerCase()) || medios.find(x => sinExt(x.nombre) === sinExt(n)); if (m) mapa.set(n, m); }
    const faltan = unicos.filter(n => !mapa.has(n));
    if (!faltan.length) return mapa;
    const r = await new Promise(ok => {
      const inp = el("input", { type: "file", multiple: true, hidden: true, accept: "video/*,image/*,audio/*,.svg", onchange: async () => { const fs = [...inp.files]; d.close(); for (const f of fs) { try { aviso(`Subiendo ${f.name}…`, 0); await M.importar(f); } catch {} } aviso("Listo", 1200); ok("otra"); } });
      const d = dialogo("Faltan archivos", el("div", { class: "aviso-chico" }, `El proyecto usa ${unicos.length} ${unicos.length === 1 ? "archivo" : "archivos"}. Tenés ${mapa.size}. Subí los que faltan (con el mismo nombre) o seguí sin ellos.`),
        el("div", { class: "ck-lista" }, ...unicos.map(n => el("div", { class: "ck-item" }, el("span", {}, (mapa.has(n) ? "✓ " : "✗ ") + n)))),
        inp, el("div", { class: "fila fin" }, el("button", { class: "chico", onclick: () => { d.close(); ok("seguir"); } }, "Seguir sin ellos"), el("button", { class: "btn", onclick: () => inp.click() }, "Subir los que faltan")));
      d.addEventListener("cancel", () => ok("seguir"));
    });
    if (r === "seguir") return mapa;
  }
}
function pistaNueva(p, tipo, nombre) {
  const n = { id: P.uid(), tipo, nombre: String(nombre || (tipo === "visual" ? "Capa" : "Audio")).slice(0, 28), clips: [] };
  if (tipo === "visual") { const ult = p.pistas.map(x => x.tipo).lastIndexOf("visual"); p.pistas.splice(ult + 1, 0, n); } else p.pistas.push(n);
  return n;
}
function tipoClip(m) { return m.tipo === "video" ? "video" : m.tipo === "imagen" ? "imagen" : m.tipo === "audio" ? "audio" : null; }
function mostrarInforme(titulo, traido, faltante) {
  dialogo(titulo, el("div", { class: "aviso-chico" }, traido),
    faltante.length ? el("div", {}, el("b", {}, "No se pudo traer:"), el("div", { class: "ck-lista" }, ...[...new Set(faltante)].slice(0, 40).map(t => el("div", { class: "ck-item" }, el("span", {}, t))))) : null,
    el("div", { class: "fila fin" }, el("button", { class: "btn", onclick: (e) => e.target.closest("dialog").close() }, "Entendido")));
}
$("abrirAdobe").onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  const tipo = AD.tipoAdobe(f);
  try {
    if (tipo === "lottie") return await abrirLottie(f);
    if (tipo === "aep") return await abrirAep(f);
    if (tipo === "prproj" || tipo === "xml") return await abrirPremiere(f, tipo);
    if (tipo === "aepx") return aviso("Guardalo como .aep (Archivo › Guardar como › Guardar una copia) y abrilo acá.", 5000);
    aviso("Ese archivo no es un proyecto de Adobe ni una animación Lottie.", 4000);
  } catch (err) { console.error(err); aviso(err.message || "No pude abrir ese proyecto", 5000); }
};
async function medioLottie(f, json) {
  await LT.cargar();
  const blob = new Blob([JSON.stringify(json)], { type: "application/json" });
  const m = { id: P.uid(), nombre: f.name, tipo: "lottie", dur: (json.op - json.ip) / json.fr, ancho: json.w, alto: json.h, blob, mini: null, creado: Date.now() };
  // miniatura: un cuadro del medio
  try {
    const cv = document.createElement("canvas"); cv.width = json.w; cv.height = json.h;
    const a = window.lottie.loadAnimation({ renderer: "canvas", loop: false, autoplay: false, animationData: JSON.parse(JSON.stringify(json)), rendererSettings: { context: cv.getContext("2d"), clearCanvas: true } });
    a.goToAndStop(Math.floor((json.op - json.ip) / 2), true); m.mini = await M.miniatura(cv, json.w, json.h); a.destroy();
  } catch {}
  return M.registrar(m, json);
}
async function abrirLottie(f) {
  const json = AD.leerLottie(await f.text());
  const modo = await elegir("¿Cómo la querés?", ["Como una sola animación (se ve igual)", "Separada en capas (para mover, recolorear o cambiar el tiempo de cada una)"]);
  if (modo < 0) return;
  const m = await medioLottie(f, json);
  const p = P.proyectoNuevo({ ancho: Math.round(json.w), alto: Math.round(json.h) }, json.nm || f.name.replace(/\.[^.]+$/, ""));
  p.fps = Math.round(json.fr) || 30; p.fondo = "#000000";
  const dur = (json.op - json.ip) / json.fr, faltan = [];
  const base = { medioId: m.id, ajuste: "ajustar", entrada: 0 };
  if (modo === 0) p.pistas[0].clips.push(P.clipBase("lottie", { ...base, ini: 0, dur }));
  else {
    p.pistas = p.pistas.filter(x => x.tipo === "audio");
    const capas = LT.capasSeparables(json).reverse();
    for (const c of capas) {
      const pi = pistaNueva(p, "visual", c.nombre); pi.oculta = c.oculta;
      const ini = (c.ip - json.ip) / json.fr, d = (c.op - c.ip) / json.fr;
      if (d > 0) pi.clips.push(P.clipBase("lottie", { ...base, ini, dur: d, entrada: ini, soloCapas: c.inds }));
    }
  }
  const sinImg = (json.assets || []).filter(a => a.p && !a.e && !String(a.p).startsWith("data:")).map(a => `Imagen "${a.p}": no viene adentro del .json. Exportala con "Incluir en JSON" (Bodymovin › Assets).`);
  faltan.push(...sinImg);
  await P.guardarProyecto(p); await abrir(p.id);
  if (faltan.length) mostrarInforme("Animación abierta", "Se ve como en After. Lo que dice abajo no se pudo traer.", faltan);
  else aviso(modo === 0 ? "Animación lista" : "Animación lista, separada en capas", 3000);
}
async function abrirPremiere(f, tipo) {
  aviso("Leyendo el proyecto…", 0);
  const secs = tipo === "prproj" ? await AD.leerPrproj(await f.arrayBuffer()) : AD.leerFcpXml(await f.text());
  if (!secs.length) return aviso("No encontré secuencias con clips en ese archivo.", 4000);
  let i = 0;
  if (secs.length > 1) { i = await elegir("¿Qué secuencia abro?", secs.map(s => `${s.nombre} · ${s.pistas.reduce((n, p) => n + p.clips.length, 0)} clips`)); if (i < 0) return; }
  const s = secs[i];
  const mapa = await enlazarArchivos(s.pistas.flatMap(p => p.clips.map(c => c.archivo)));
  const p = P.proyectoNuevo({ ancho: s.ancho, alto: s.alto }, s.nombre); p.fps = Math.round(s.fps) || 30;
  p.pistas = [];
  const faltan = [...s.avisos]; let n = 0, nv = 0, na = 0;
  for (const pi0 of s.pistas) {
    const pi = pistaNueva(p, pi0.tipo === "video" ? "visual" : "audio", pi0.tipo === "video" ? `Video ${++nv}` : `Audio ${++na}`);
    for (const c of pi0.clips) {
      const m = mapa.get(c.archivo); if (!m) { faltan.push(`${c.archivo}: falta el archivo`); continue; }
      const t = tipoClip(m); if (!t) continue;
      if (pi.tipo === "audio" && t !== "audio" && t !== "video") continue;
      const clip = P.clipBase(pi.tipo === "audio" ? "audio" : t, { medioId: m.id, ini: +c.ini.toFixed(3), dur: +c.dur.toFixed(3), entrada: +c.entrada.toFixed(3), vel: c.vel || 1 });
      if (pi.tipo === "visual" && t === "video") clip.vol = 0; // el sonido viene en su propia pista
      if (c.velIgnorada) faltan.push(`${c.nombre}: el cambio de velocidad no se trae`);
      pi.clips.push(clip); n++;
    }
  }
  if (!p.pistas.some(x => x.tipo === "visual")) p.pistas.unshift({ id: P.uid(), tipo: "visual", nombre: "Video", clips: [] });
  faltan.push("Efectos, transiciones, títulos y color de Premiere no se traen.");
  await P.guardarProyecto(p); await abrir(p.id);
  mostrarInforme("Proyecto de Premiere abierto", `Traje ${n} ${n === 1 ? "clip" : "clips"} con sus tiempos y cortes.`, faltan);
}
/* ---- After Effects ---- */
async function abrirAep(f) {
  aviso("Leyendo el proyecto de After…", 0);
  const aep = AD.leerAep(await f.arrayBuffer());
  const comps = aep.comps.filter(c => c.capas.length);
  if (!comps.length) return aviso("No encontré composiciones con capas en ese proyecto.", 4000);
  const usadas = new Set(comps.flatMap(c => c.capas.map(l => l.fuente)));
  const orden = comps.slice().sort((a, b) => (usadas.has(a.id) ? 1 : 0) - (usadas.has(b.id) ? 1 : 0) || b.capas.length - a.capas.length);
  let i = 0;
  if (orden.length > 1) { i = await elegir("¿Qué composición abro?", orden.map(c => `${c.nombre} · ${c.ancho}×${c.alto} · ${c.dur.toFixed(1)} s · ${c.capas.length} capas`)); if (i < 0) return; }
  const comp = orden[i], porId = new Map(aep.comps.map(c => [c.id, c]));
  // archivos que se usan (también adentro de precomposiciones)
  const nombres = [], visto = new Set();
  const juntar = (c) => { if (visto.has(c.id)) return; visto.add(c.id); for (const l of c.capas) { const ft = aep.archivos.get(l.fuente); if (ft && !ft.solido && !ft.provisorio) nombres.push(base0(ft.ruta) || ft.nombre); const sub = porId.get(l.fuente); if (sub) juntar(sub); } };
  juntar(comp);
  const mapa = await enlazarArchivos(nombres);
  const p = P.proyectoNuevo({ ancho: comp.ancho, alto: comp.alto }, comp.nombre); p.fps = Math.round(comp.fps) || 30;
  p.fondo = "#" + comp.fondo.map(v => v.toString(16).padStart(2, "0")).join("");
  p.pistas = p.pistas.filter(x => x.tipo === "audio");
  const faltan = [], cuenta = { n: 0 };
  const capas = await capasAep(comp, aep, porId, mapa, faltan, cuenta, 0);
  for (const { clip, nombre, oculta, audio } of capas) { const pi = pistaNueva(p, audio ? "audio" : "visual", nombre); pi.oculta = oculta; pi.clips.push(clip); }
  if (!p.pistas.some(x => x.tipo === "visual")) p.pistas.unshift({ id: P.uid(), tipo: "visual", nombre: "Video", clips: [] });
  faltan.push("Para que se vea igual que en After (formas, efectos, máscaras), exportala con Bodymovin como Lottie (.json) y abrila acá.");
  await P.guardarProyecto(p); await abrir(p.id);
  mostrarInforme("Proyecto de After abierto", `Traje ${cuenta.n} ${cuenta.n === 1 ? "capa" : "capas"} de "${comp.nombre}" con sus tiempos y su movimiento (posición, tamaño, giro y opacidad).`, faltan);
}
const base0 = (r) => String(r || "").split(/[\\/]/).pop();
async function solidoPng(ft) {
  const w = Math.max(2, Math.min(4096, ft.ancho || 100)), h = Math.max(2, Math.min(4096, ft.alto || 100));
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const g = cv.getContext("2d"); const [r, gg, b] = (ft.color || [1, 1, 1]).map(v => Math.round(Math.max(0, Math.min(1, v)) * 255));
  g.fillStyle = `rgb(${r},${gg},${b})`; g.fillRect(0, 0, w, h);
  const blob = await new Promise(ok => cv.toBlob(ok, "image/png"));
  return M.importar(new File([blob], (ft.nombre || "Sólido") + ".png", { type: "image/png" }));
}
/** Convierte las capas de una composición en clips del editor (de abajo hacia arriba). */
async function capasAep(comp, aep, porId, mapa, faltan, cuenta, nivel) {
  const out = [], W = comp.ancho, H = comp.alto;
  for (const l of comp.capas.slice().reverse()) {
    const etiqueta = `"${l.nombre || "capa"}"`;
    if (["camara", "luz", "3d"].includes(l.tipo)) { faltan.push(`${etiqueta}: cámaras, luces y 3D no se traen`); continue; }
    if (l.tipo === "nula") continue;
    if (l.tipo === "forma") { faltan.push(`${etiqueta}: capa de formas (usá Lottie para traerla igual)`); continue; }
    const ini0 = l.inicio + l.entra * l.estiramiento, fin0 = l.inicio + (l.sale ?? comp.dur) * l.estiramiento;
    const ini = Math.max(0, ini0), fin = Math.min(comp.dur, fin0);
    if (!(fin > ini)) continue;
    const ft = aep.archivos.get(l.fuente), sub = porId.get(l.fuente);
    let clip = null, fw = W, fh = H, audio = false;
    const comun = { ini: +ini.toFixed(3), dur: +(fin - ini).toFixed(3) };
    if (l.tipo === "texto") {
      clip = P.clipTexto({ ...comun, texto: l.texto?.texto || l.nombre || "Texto", tam: 90 });
      if (l.texto?.fuente && L.todas().some(x => x.nombre === l.texto.fuente)) clip.fuente = l.texto.fuente;
      else if (l.texto?.fuente) faltan.push(`${etiqueta}: la letra "${l.texto.fuente}" no está en el editor (podés subirla)`);
      faltan.push(`${etiqueta}: el tamaño y la animación del texto de After no se traen`);
    } else if (l.tipo === "ajuste") {
      clip = P.clipAjuste(comun);
      if (l.efectos.length) faltan.push(`${etiqueta}: capa de ajuste sin sus efectos (${l.efectos.join(", ")})`);
    } else if (sub && nivel < 2) {
      const hijos = await capasAep(sub, aep, porId, mapa, faltan, cuenta, nivel + 1);
      const capas = hijos.filter(h => !h.audio).map(h => ({ nombre: h.nombre, clips: [{ ...h.clip, ini: +(h.clip.ini - (ini - ini0)).toFixed(3) }] }));
      clip = P.clipBase("grupo", { ...comun, capas });
      fw = sub.ancho; fh = sub.alto;
      if (sub.ancho !== W || sub.alto !== H) faltan.push(`${etiqueta}: precomposición de otro tamaño (${sub.ancho}×${sub.alto}); revisá su lugar`);
    } else if (ft?.solido) {
      const m = await solidoPng(ft); clip = P.clipBase("imagen", { ...comun, medioId: m.id }); fw = m.ancho; fh = m.alto;
    } else if (ft) {
      const m = mapa.get(base0(ft.ruta) || ft.nombre);
      if (!m) { faltan.push(`${etiqueta}: falta el archivo ${base0(ft.ruta) || ft.nombre}`); continue; }
      const t = tipoClip(m); if (!t) continue;
      clip = P.clipBase(t, { ...comun, medioId: m.id, entrada: +Math.max(0, (ini - l.inicio) / l.estiramiento).toFixed(3), vel: +(1 / (l.estiramiento || 1)).toFixed(4) });
      fw = m.ancho || W; fh = m.alto || H; audio = t === "audio";
    } else { faltan.push(`${etiqueta}: no encontré qué muestra`); continue; }
    if (!audio && clip.tipo !== "ajuste") aplicarTransformacion(clip, l, { W, H, fw, fh, ini0: l.inicio, estir: l.estiramiento || 1, ini }, faltan, etiqueta);
    if (l.padre) faltan.push(`${etiqueta}: sigue a otra capa (padre); se trae sin seguirla`);
    if (l.efectos.length && clip.tipo !== "ajuste") faltan.push(`${etiqueta}: efectos (${l.efectos.join(", ")})`);
    if (l.mascaras) faltan.push(`${etiqueta}: máscaras de After`);
    if (l.mate) faltan.push(`${etiqueta}: recorte con otra capa (mate)`);
    if (l.fusion) clip.fusion = { 4: "multiplicar", 6: "pantalla", 9: "superponer", 10: "luzSuave", 3: "oscurecer", 7: "aclarar", 5: "sumar", 16: "diferencia" }[l.fusion] || "";
    out.push({ clip, nombre: l.nombre, oculta: !l.visible, audio }); cuenta.n++;
  }
  return out;
}
/** Posición, tamaño, giro y opacidad de After pasados a valores y fotogramas clave del editor. */
function aplicarTransformacion(clip, l, { W, H, fw, fh, ini0, estir, ini }, faltan, etiqueta) {
  const tr = AD.transformacion(l);
  const esTexto = clip.tipo === "texto";
  const valores = (tau) => {
    const pos = tr.pos ? AD.valorEn(tr.pos, tau, [W / 2, H / 2]) : [AD.valorEn(tr.px, tau, [W / 2])[0], AD.valorEn(tr.py, tau, [H / 2])[0]];
    const an = esTexto ? [0, 0] : AD.valorEn(tr.ancla, tau, [fw / 2, fh / 2]);
    const es = AD.valorEn(tr.escala, tau, [100, 100]).map(v => v / 100);
    const rot = AD.valorEn(tr.rot, tau, [0])[0], op = AD.valorEn(tr.opac, tau, [100])[0] / 100;
    const th = rot * Math.PI / 180, dx = esTexto ? 0 : (fw / 2 - an[0]) * es[0], dy = esTexto ? 0 : (fh / 2 - an[1]) * es[1];
    const cx = pos[0] + dx * Math.cos(th) - dy * Math.sin(th), cy = pos[1] + dx * Math.sin(th) + dy * Math.cos(th);
    const k0 = Math.min(W / fw, H / fh);
    const s = (Math.abs(es[0]) + Math.abs(es[1])) / 2;
    return { x: cx / W, y: cy / H, escala: esTexto || clip.tipo === "grupo" ? s : s / k0, rot, opac: Math.max(0, Math.min(1, op)), espejoH: es[0] < 0, espejoV: es[1] < 0 };
  };
  if (!esTexto && clip.tipo !== "grupo") clip.ajuste = "ajustar";
  // el segundo de la capa en el que empieza el clip
  const tau0 = (ini - ini0) / estir;
  const v0 = valores(tau0);
  Object.assign(clip, { x: v0.x, y: v0.y, escala: v0.escala, rot: v0.rot, opac: v0.opac, espejoH: v0.espejoH, espejoV: v0.espejoV });
  const props = [tr.pos, tr.px, tr.py, tr.ancla, tr.escala, tr.rot, tr.opac].filter(Boolean);
  if (props.some(p => p.expresion)) faltan.push(`${etiqueta}: expresiones (no se ejecutan)`);
  const tiempos = new Map();
  for (const p of props) for (const k of p.claves) if (k.v) { const lt = (k.t - tau0) * estir; if (lt >= -0.001 && lt <= clip.dur + 0.001) { const q = +lt.toFixed(3); const prev = tiempos.get(q); tiempos.set(q, prev === "salto" || k.sale === 3 ? "salto" : prev === "suave" || k.sale === 2 ? "suave" : "lineal"); } }
  if (!tiempos.size) return;
  // que arranque y termine como en After, aunque las claves estén antes o después del clip
  if (!tiempos.has(0)) tiempos.set(0, "lineal");
  const ult = Math.max(...tiempos.keys());
  if (ult < clip.dur - 0.01 && props.some(p => p.claves.some(k => (k.t - tau0) * estir > clip.dur))) tiempos.set(+clip.dur.toFixed(3), "lineal");
  clip.claves = [...tiempos.entries()].sort((a, b) => a[0] - b[0]).map(([t, curva]) => { const v = valores(tau0 + t / estir); return { t: Math.max(0, Math.min(clip.dur, t)), curva, x: v.x, y: v.y, escala: v.escala, rot: v.rot, opac: v.opac }; });
}

/* ===================== Arranque ===================== */
(async () => {
  dibujarFormatos(); dibujarFormatosImg(); dibujarChecklists();
  await L.cargarLetras();
  await C.cargarLuts().catch(() => {});
  dibujarProyectos();
  dibujarPlantillas();
  dibujarTraer();
  recibirCompartido();
  window.addEventListener("compartido", recibirCompartido);
  recibirDeOtraApp();
  // versión de Windows: videos o fotos abiertos con "Abrir con" o doble clic
  if (window.editorPC) {
    window.editorPC.alAbrir(async (f) => {
      const file = new File([f.data], f.name);
      try {
        if (/\.zip$/i.test(f.name)) { const r = await PK.subirPack([file], f.name.replace(/\.zip$/i, ""), (t) => aviso(t, 0)); aviso(`${r.medios} recursos sumados`); }
        else { const m = await M.importar(file); if (estado.proyecto) await sumarMedio(m, false, true); aviso(estado.proyecto ? "Listo: está en tu video y en Archivos" : "Listo: está en Archivos", 3500); }
        dibujarBiblioteca();
      } catch (e) { aviso(e.message, 4000); }
    });
    window.editorPC.listo();
  }
  try { new BroadcastChannel("editor-recibir").onmessage = () => recibirDeOtraApp(); } catch {}
  document.addEventListener("visibilitychange", () => { if (!document.hidden) recibirDeOtraApp(); });
  if (!NATIVO && "serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
})();
window.__editor = { estado, abrir, sumarMedio, M, P, irA, seleccionar, TD, tanda, irPagina, nuevaPagina, sumarChecklist, X, MV, marcarRitmo, acomodarAlRitmo, crearLogo };
