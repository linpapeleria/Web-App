// Letras Todo en Uno: pantallas y botones.
import { GRUPOS, fuenteNueva, letrasDe, tiene, listar, leer, guardar, guardarLuego, guardarYa, borrar, nombreArchivo, ponerAlDia } from "./datos.js";
import { formasAD, cajaFormas, BASE, MAYUS, MINUS, nuevoId } from "./vector.js";
import { Lienzo } from "./lienzo.js";
import { hojas, pdfPlantilla, opcionesDe, TAMANOS, JUEGOS, colorPDF } from "./plantilla.js";
import { cargarImagen, buscarMarcas, leerCuadros } from "./escaneo.js";
import { armarOTF, svgLetra, leerSVG, zipSVG, armarTildes, copiaJSON, leerCopia, medidas } from "./fuente.js";
import { NATIVO, guardarArchivo } from "./nativo.js";

const $ = (s) => document.querySelector(s);
const el = (tag, attrs = {}, ...hijos) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (k === "class") e.className = v; else if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else if (v !== false && v != null) e.setAttribute(k, v); } for (const h of hijos.flat()) if (h != null) e.append(h.nodeType ? h : document.createTextNode(h)); return e; };
const esc = (t) => String(t).replace(/[&<>"]/g, (s) => "&#" + s.charCodeAt(0) + ";");

let F = null;      // tipografía abierta
let CH = null;     // letra abierta
let lienzo = null;

/* ---------- avisos y ventanitas ---------- */
let _av;
function avisar(t, ms = 2600) { const a = $("#aviso"); a.textContent = t; a.classList.remove("oculto"); clearTimeout(_av); _av = setTimeout(() => a.classList.add("oculto"), ms); }
function abrirVentana(contenido, ancha = false) {
  const v = $("#ventana"); v.className = "ventana" + (ancha ? " ancha" : ""); v.replaceChildren(...[contenido].flat());
  $("#velo").classList.remove("oculto");
}
function cerrarVentana() { $("#velo").classList.add("oculto"); $("#ventana").replaceChildren(); alCerrar?.(); alCerrar = null; }
let alCerrar = null;
$("#velo").addEventListener("pointerdown", (e) => { if (e.target.id === "velo") cerrarVentana(); });
function menu(titulo, items) {
  abrirVentana([el("h3", {}, titulo), el("div", { class: "menu-lista" }, items.filter(Boolean).map(([t, fn, extra = {}]) => el("button", { class: extra.peligro ? "peligro" : "", onclick: () => { cerrarVentana(); fn(); } }, t, extra.sub ? el("small", {}, extra.sub) : null)))]);
}
function preguntar(titulo, texto, si = "Sí") {
  return new Promise((ok) => { alCerrar = () => ok(false); abrirVentana([el("h3", {}, titulo), texto ? el("p", {}, texto) : null, el("div", { class: "pie" }, el("button", { class: "btn", onclick: () => cerrarVentana() }, "Cancelar"), el("button", { class: "btn principal", onclick: () => { alCerrar = null; cerrarVentana(); ok(true); } }, si))]); });
}
function pedirTexto(titulo, valor = "") {
  return new Promise((ok) => {
    const inp = el("input", { type: "text", value: valor, style: "width:100%" });
    alCerrar = () => ok(null);
    const listo = () => { alCerrar = null; cerrarVentana(); ok(inp.value.trim()); };
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter") listo(); });
    abrirVentana([el("h3", {}, titulo), inp, el("div", { class: "pie" }, el("button", { class: "btn", onclick: () => cerrarVentana() }, "Cancelar"), el("button", { class: "btn principal", onclick: listo }, "Listo"))]);
    setTimeout(() => inp.focus(), 50);
  });
}

/* ---------- pantallas (con el botón atrás del celu) ---------- */
function mostrar(id) { for (const p of document.querySelectorAll(".pantalla")) p.classList.toggle("oculto", p.id !== id); document.querySelector('meta[name="theme-color"]').content = "#FAF6F2"; }
function ir(id, datos = {}, reemplazar = false) {
  const st = { id, ...datos };
  if (reemplazar) history.replaceState(st, ""); else history.pushState(st, "");
  return abrirEstado(st);
}
async function abrirEstado(st) {
  if (!$("#velo").classList.contains("oculto")) cerrarVentana();
  if (st.id === "fuente" || st.id === "letra") {
    if (!F || F.id !== st.fuente) { await guardarYa(); F = await leer(st.fuente); if (!F) return ir("inicio", {}, true); ponerAlDia(F); recuperar(F); }
  }
  if (st.id === "inicio") { await guardarYa(); F = null; await pintarInicio(); }
  if (st.id === "fuente") { pintarFuente(); pintarTerminar(); }
  if (st.id === "letra") abrirLetra(st.ch);
  mostrar(st.id);
  if (st.id === "letra") lienzo.medir();
}
addEventListener("popstate", (e) => abrirEstado(e.state || { id: "inicio" }));

/* ---------- vista chica de una letra ---------- */
const MUESTRA = { imprenta: "Arial, Helvetica, sans-serif", serif: "'Times New Roman', Times, serif" };
function svgCelda(f, ch, o = {}) {
  const op = o.op || opcionesDe(f);
  const g = o.vacia ? null : f.glifos[ch], d = g ? formasAD(g.formas) : "";
  // si la letra se sale del cuadro (por ejemplo la tilde de una mayúscula), se ve entera
  const k = g?.formas?.length && cajaFormas(g.formas);
  let vb = "0 0 1000 1000";
  if (k && (k.x0 < 0 || k.y0 < 0 || k.x1 > 1000 || k.y1 > 1000)) { const x0 = Math.min(0, k.x0 - 20), y0 = Math.min(0, k.y0 - 20), lado = Math.max(Math.max(1000, k.x1 + 20) - x0, Math.max(1000, k.y1 + 20) - y0); vb = `${x0} ${y0} ${lado} ${lado}`; }
  let fondo = "";
  if (op.grilla === "cuadricula") for (let i = 100; i < 1000; i += 100) fondo += `<line x1="${i}" x2="${i}" y1="0" y2="1000" stroke="#E3E9F3" stroke-width="${i === 500 ? 5 : 3}"/><line y1="${i}" y2="${i}" x1="0" x2="1000" stroke="#E3E9F3" stroke-width="3"/>`;
  if (!d && op.muestra !== "no") fondo += `<text x="500" y="${BASE}" text-anchor="middle" font-family="${MUESTRA[op.muestra] || MUESTRA.imprenta}" font-size="${op.muestra === "serif" ? 1057 : 975}" ${/[WM@%]/.test(ch) ? 'textLength="920" lengthAdjust="spacingAndGlyphs"' : ""} fill="#E4E0E8">${esc(ch)}</text>`;
  fondo += `<line x1="0" x2="1000" y1="${MAYUS}" y2="${MAYUS}" stroke="#C8D3E8" stroke-width="5" stroke-dasharray="18 14"/><line x1="0" x2="1000" y1="${MINUS}" y2="${MINUS}" stroke="#C8D3E8" stroke-width="5" stroke-dasharray="18 14"/><line x1="0" x2="1000" y1="${BASE}" y2="${BASE}" stroke="#A9B8D6" stroke-width="6"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}">${fondo}<path d="${d}" fill="#2F2A36"/></svg>`;
}
function svgMuestra(f, ch) {
  const m = medidas(f, ch); if (!m) return "";
  return `<svg viewBox="${-m.mover} 0 ${m.ancho} 1000"><path d="${formasAD(f.glifos[ch].formas)}" fill="#2F2A36"/></svg>`;
}

/* ---------- inicio ---------- */
async function pintarInicio() {
  const lista = await listar(), cont = $("#lista");
  cont.replaceChildren();
  if (!lista.length) { cont.append(el("div", { class: "vacio" }, "Todavía no armaste ninguna. Tocá “Nueva tipografía”.")); return; }
  for (const f of lista) {
    const hechas = letrasDe(f).filter((ch) => tiene(f, ch));
    const muestra = el("div", { class: "muestra" });
    const ver = ["A", "a", "b", "c"].filter((c) => tiene(f, c)).concat(hechas).filter((c, i, a) => a.indexOf(c) === i).slice(0, 4);
    muestra.innerHTML = ver.map((c) => svgMuestra(f, c)).join("") || '<span style="color:#77707D;font-size:13px">Sin letras todavía</span>';
    const t = el("div", { class: "tarjeta", onclick: () => ir("fuente", { fuente: f.id }) }, muestra, el("b", {}, f.nombre), el("small", {}, `${hechas.length} de ${letrasDe(f).length} letras`, f.terminada ? el("span", { class: "lista-ok" }, "✓") : null));
    t.append(el("button", { class: "ico menu", title: "Opciones", onclick: (e) => { e.stopPropagation(); menuTarjeta(f); } }, "⋯"));
    cont.append(t);
  }
}
function menuTarjeta(f) {
  menu(f.nombre, [
    ["Cambiar nombre", async () => { const n = await pedirTexto("Nombre", f.nombre); if (n) { f.nombre = n; await guardar(f); pintarInicio(); } }],
    ["Hacer una copia", async () => { const c = JSON.parse(JSON.stringify(f)); c.id = nuevoId(); c.nombre = f.nombre + " (copia)"; c.creada = Date.now(); await guardar(c); pintarInicio(); }],
    ["Guardar copia en un archivo", () => guardarArchivo(new Blob([copiaJSON(f)], { type: "application/json" }), `${f.nombre}.letras.json`), { sub: "Para pasarla a otro aparato o tenerla de respaldo" }],
    ["Borrar", async () => { if (await preguntar("¿Borrar " + f.nombre + "?", "No se puede deshacer.", "Borrar")) { await borrar(f.id); pintarInicio(); } }, { peligro: true }],
  ]);
}
$("#nueva").onclick = async () => {
  const n = await pedirTexto("Nombre de la tipografía", "Mi letra"); if (n == null) return;
  const f = fuenteNueva(n || "Mi letra"); await guardar(f); ir("fuente", { fuente: f.id });
};
$("#abrirCopia").onclick = () => $("#archivoCopia").click();
$("#archivoCopia").onchange = async (e) => {
  const file = e.target.files[0]; e.target.value = ""; if (!file) return;
  try {
    const f = leerCopia(await file.text());
    const ya = await leer(f.id);
    if (ya) { f.id = nuevoId(); f.nombre += " (copia)"; }
    await guardar(f); await pintarInicio(); avisar("Listo: " + f.nombre);
  } catch (err) { avisar(err.message || "No se pudo abrir"); }
};

/* ---------- una tipografía ---------- */
$("#volverInicio").onclick = () => history.back();
$("#nombreFuente").addEventListener("input", (e) => { F.nombre = e.target.value || "Mi letra"; guardarLuego(F); });
function pintarFuente() {
  $("#nombreFuente").value = F.nombre;
  const cont = $("#grilla"); cont.replaceChildren();
  for (const g of GRUPOS) {
    const lleva = F.grupos.includes(g.id);
    const hechas = g.letras.filter((ch) => tiene(F, ch)).length;
    const cab = el("div", { class: "grupo-cab" }, el("h2", {}, g.nombre), el("small", {}, lleva ? `${hechas}/${g.letras.length}` : "no va"), el("span", { class: "espacio" }));
    if (g.id === "acentos" && lleva) cab.append(el("button", { class: "chico", onclick: tildes }, "Armar con la tilde"));
    cab.append(el("button", { class: "chico" + (lleva ? " activo" : ""), title: "Si va en la plantilla y en la fuente", onclick: () => { F.grupos = lleva ? F.grupos.filter((x) => x !== g.id) : GRUPOS.map((x) => x.id).filter((x) => x === g.id || F.grupos.includes(x)); guardarLuego(F); pintarFuente(); } }, lleva ? "Va ✓" : "No va"));
    const grilla = el("div", { class: "grilla" });
    for (const ch of g.letras) {
      const c = el("button", { class: "celda" + (tiene(F, ch) ? " hecha" : ""), onclick: () => ir("letra", { fuente: F.id, ch }) }, el("div", { class: "et" }, ch));
      c.insertAdjacentHTML("beforeend", svgCelda(F, ch));
      grilla.append(c);
    }
    cont.append(el("div", { class: "grupo" + (lleva ? "" : " apagado") }, cab, grilla));
  }
}
async function tildes() {
  const faltan = !["´", "¨", "~"].some((m) => tiene(F, m));
  if (faltan) { avisar("Primero dibujá la tilde ´ (y si querés ¨ y ~) en Signos", 3600); return; }
  const pisar = GRUPOS.find((g) => g.id === "acentos").letras.some((ch) => tiene(F, ch)) && await preguntar("¿Rehacer también las que ya tenés?", null, "Rehacer todas");
  const n = armarTildes(F, pisar);
  guardarLuego(F); pintarFuente();
  avisar(n ? `Listas: ${n} letras con tilde` : "No había letras para armar");
}

/* ---------- plantilla ---------- */
function elegir(titulo, opciones, valor, alCambiar) {
  const fila = el("div", { class: "fila" });
  const pintar = () => fila.replaceChildren(...opciones.map(([v, t]) => el("button", { class: "chico" + (v === valor ? " activo" : ""), onclick: () => { valor = v; alCambiar(v); pintar(); } }, t)));
  pintar();
  return el("div", { class: "campo" }, titulo, fila);
}
$("#bPlantilla").onclick = () => {
  const op = opcionesDe(F);
  const cuenta = el("p", {});
  const vista = el("div", { class: "vista-plantilla" });
  const actualizar = () => {
    F.plantilla = { ...op }; guardarLuego(F);
    const n = hojas(F, op.tam, op.juego).length, por = TAMANOS[op.tam].cols * TAMANOS[op.tam].filas;
    cuenta.textContent = `${n} ${n === 1 ? "hoja" : "hojas"} A4, ${por} cuadros iguales por hoja. Imprimila, dibujá y después usá Escanear.`;
    vista.innerHTML = (op.juego === "especiales" ? ["¿", "&", "Á"] : op.juego === "letras" ? ["A", "g", "7"] : ["A", "g", "&"]).map((ch) => svgCelda(F, ch, { vacia: true, op })).join("");
  };
  abrirVentana([
    el("h3", {}, "Plantilla para imprimir"),
    cuenta,
    vista,
    elegir("Plantilla", [["letras", "Letras y números"], ["especiales", "Caracteres especiales"], ["todo", "Todo junto"]], op.juego, (v) => { op.juego = v; actualizar(); }),
    elegir("Cuadros", [["normal", "Normales"], ["grande", "Grandes"]], op.tam, (v) => { op.tam = v; actualizar(); }),
    elegir("Grilla", [["cuadricula", "Cuadriculada"], ["guias", "Solo guías"]], op.grilla, (v) => { op.grilla = v; actualizar(); }),
    elegir("Letra de muestra en gris", [["imprenta", "Sans"], ["serif", "Serif"], ["no", "Sin muestra"]], op.muestra, (v) => { op.muestra = v; actualizar(); }),
    el("label", { class: "casilla" }, el("input", { type: "checkbox", ...(op.cmyk ? { checked: "" } : {}), onchange: (e) => { op.cmyk = e.target.checked; actualizar(); } }), "Colores en CMYK (para imprenta)"),
    el("div", { class: "pie" }, el("button", { class: "btn", onclick: cerrarVentana }, "Cerrar"), el("button", { class: "btn principal", onclick: async (e) => {
      e.target.disabled = true; e.target.textContent = "Armando…";
      try { const pdf = await pdfPlantilla(F, op); const que = [op.juego !== "todo" ? JUEGOS[op.juego].nombre.toLowerCase() : "", { imprenta: "sans", serif: "serif" }[op.muestra] || ""].filter(Boolean).join(" "); await guardarArchivo(pdf, `Plantilla ${F.nombre}${que ? " " + que : ""}.pdf`); cerrarVentana(); pintarFuente(); }
      catch (err) { console.error(err); avisar("No se pudo armar la plantilla"); e.target.disabled = false; e.target.textContent = "Bajar PDF"; }
    } }, "Bajar PDF")),
  ]);
  actualizar();
};

/* ---------- escanear ---------- */
$("#bEscanear").onclick = () => {
  const inp = el("input", { type: "file", accept: "image/*", hidden: true });
  inp.onchange = () => inp.files[0] && escanear(inp.files[0]);
  abrirVentana([
    el("h3", {}, "Escanear la plantilla"),
    el("p", {}, "Una foto derecha y con buena luz, o un escaneo. Se tienen que ver las cuatro marcas negras."),
    inp,
    el("div", { class: "pie" }, el("button", { class: "btn", onclick: cerrarVentana }, "Cerrar"), el("button", { class: "btn principal", onclick: () => inp.click() }, "Elegir foto o escaneo")),
  ]);
};
let hojaSiguiente = 0;
async function escanear(file) {
  abrirVentana(el("div", { class: "cargando" }, "Abriendo…"), true);
  let cv;
  try { cv = await cargarImagen(file); } catch (e) { avisar(e.message); cerrarVentana(); return; }
  let tam = opcionesDe(F).tam, juego = opcionesDe(F).juego, lista = hojas(F, tam, juego);
  const { puntos, todas } = buscarMarcas(cv);
  const caja = el("div", { class: "escaneo" });
  const vista = document.createElement("canvas"); vista.width = cv.width; vista.height = cv.height; vista.getContext("2d").drawImage(cv, 0, 0);
  caja.append(vista);
  const esquinas = puntos.map((p, i) => {
    const d = el("div", { class: "esquina" }); caja.append(d);
    d.addEventListener("pointerdown", (e) => {
      d.setPointerCapture(e.pointerId);
      const mover = (ev) => { const r = vista.getBoundingClientRect(); puntos[i] = [Math.max(0, Math.min(cv.width, (ev.clientX - r.left) / r.width * cv.width)), Math.max(0, Math.min(cv.height, (ev.clientY - r.top) / r.height * cv.height))]; ubicar(); };
      const fin = () => { d.removeEventListener("pointermove", mover); d.removeEventListener("pointerup", fin); };
      d.addEventListener("pointermove", mover); d.addEventListener("pointerup", fin);
    });
    return d;
  });
  const ubicar = () => esquinas.forEach((d, i) => { d.style.left = (puntos[i][0] / cv.width * 100) + "%"; d.style.top = (puntos[i][1] / cv.height * 100) + "%"; });
  ubicar();
  const sel = el("select", {});
  const opcionesHoja = () => { sel.replaceChildren(...lista.map((h) => el("option", { value: h.n - 1 }, `Hoja ${h.n} de ${lista.length}`))); sel.value = String(Math.min(hojaSiguiente, lista.length - 1)); };
  opcionesHoja();
  const selTam = el("select", {}, el("option", { value: "normal" }, "con cuadros normales"), el("option", { value: "grande" }, "con cuadros grandes"));
  selTam.value = tam; selTam.onchange = () => { tam = selTam.value; lista = hojas(F, tam, juego); opcionesHoja(); };
  const selJuego = el("select", {}, Object.entries(JUEGOS).map(([k, j]) => el("option", { value: k }, k === "todo" ? "de la plantilla con todo" : `de ${j.nombre.toLowerCase()}`)));
  selJuego.value = juego; selJuego.onchange = () => { juego = selJuego.value; lista = hojas(F, tam, juego); hojaSiguiente = 0; opcionesHoja(); };
  abrirVentana([
    el("h3", {}, "Marcas en las esquinas"),
    el("p", {}, todas ? "Revisá que cada círculo esté sobre una marca negra." : "No encontré las cuatro marcas. Arrastrá cada círculo arriba de una marca negra."),
    caja,
    el("div", { class: "fila" }, el("span", {}, "Es la"), sel, selJuego, selTam),
    el("div", { class: "pie" }, el("button", { class: "btn", onclick: cerrarVentana }, "Cancelar"), el("button", { class: "btn principal", onclick: () => {
      const h = lista[+sel.value];
      abrirVentana(el("div", { class: "cargando" }, "Leyendo letras…"), true);
      setTimeout(() => { try { mostrarLeidas(leerCuadros(cv, puntos, h), +sel.value); } catch (e) { console.error(e); avisar("No se pudo leer la hoja"); cerrarVentana(); } }, 30);
    } }, "Leer letras")),
  ], true);
}
function mostrarLeidas(res, n) {
  if (!res.length) { abrirVentana([el("h3", {}, "No encontré letras"), el("p", {}, "Probá con más luz o acomodá las marcas."), el("div", { class: "pie" }, el("button", { class: "btn principal", onclick: cerrarVentana }, "Cerrar"))]); return; }
  const elegidas = new Set(res.map((r) => r.ch));
  const grid = el("div", { class: "resultados" });
  for (const r of res) {
    const d = el("div", { class: "res", title: r.ch });
    d.innerHTML = `<span>${esc(r.ch)}</span><svg viewBox="0 0 1000 1000"><line x1="0" x2="1000" y1="${BASE}" y2="${BASE}" stroke="#C8D3E8" stroke-width="6"/><path d="${formasAD(r.formas)}" fill="#2F2A36"/></svg>`;
    d.onclick = () => { if (elegidas.has(r.ch)) elegidas.delete(r.ch); else elegidas.add(r.ch); d.classList.toggle("no", !elegidas.has(r.ch)); };
    grid.append(d);
  }
  const ya = res.filter((r) => tiene(F, r.ch)).length;
  abrirVentana([
    el("h3", {}, `Encontré ${res.length} letras`),
    el("p", {}, ya ? `Tocá las que no quieras. ${ya} ya estaban dibujadas y se van a reemplazar.` : "Tocá las que no quieras."),
    grid,
    el("div", { class: "pie" }, el("button", { class: "btn", onclick: cerrarVentana }, "Cancelar"), el("button", { class: "btn principal", onclick: () => {
      let k = 0; for (const r of res) if (elegidas.has(r.ch)) { const g = (F.glifos[r.ch] ||= { formas: [], izq: 0, der: 0 }); g.formas = r.formas; k++; }
      hojaSiguiente = n + 1; guardarLuego(F); pintarFuente(); cerrarVentana(); avisar(`Listo: ${k} letras`);
    } }, "Ponerlas en mi letra")),
  ], true);
}

/* ---------- probar ---------- */
let urlFuentePrueba = null, nPrueba = 0;
async function cargarFuentePrueba() {
  const buf = await armarOTF(F);
  const nombre = "letras-prueba-" + (++nPrueba);
  const ff = new FontFace(nombre, buf); await ff.load(); document.fonts.add(ff);
  return nombre;
}
$("#bProbar").onclick = async () => {
  const caja = el("div", { class: "prueba" });
  const ta = el("textarea", { spellcheck: "false" }); ta.value = localStorage.getItem("letras-texto-prueba") || "Hola, ¿cómo estás? Así se ve mi letra.\nABCDEFGHIJKLMNÑOPQRSTUVWXYZ\nabcdefghijklmnñopqrstuvwxyz 0123456789";
  ta.oninput = () => localStorage.setItem("letras-texto-prueba", ta.value);
  caja.append(ta);
  const tam = el("input", { type: "range", min: 14, max: 90, value: 36 });
  const esp = el("input", { type: "range", min: -40, max: 220, value: F.espaciado });
  const blanco = el("input", { type: "range", min: 80, max: 700, value: F.espacio });
  const poner = async () => { const n = await cargarFuentePrueba(); ta.style.fontFamily = `"${n}", "DM Sans"`; };
  ta.style.fontSize = "36px";
  tam.oninput = () => (ta.style.fontSize = tam.value + "px");
  let t; const cambio = () => { F.espaciado = +esp.value; F.espacio = +blanco.value; guardarLuego(F); clearTimeout(t); t = setTimeout(poner, 150); };
  esp.oninput = cambio; blanco.oninput = cambio;
  abrirVentana([
    el("h3", {}, "Probar tu letra"),
    caja,
    el("label", { class: "campo-fila" }, el("span", { style: "width:120px" }, "Tamaño"), tam),
    el("label", { class: "campo-fila" }, el("span", { style: "width:120px" }, "Entre letras"), esp),
    el("label", { class: "campo-fila" }, el("span", { style: "width:120px" }, "Espacio"), blanco),
    el("div", { class: "pie" }, el("button", { class: "btn", onclick: cerrarVentana }, "Cerrar"), el("button", { class: "btn principal", onclick: bajarOTF }, "Bajar fuente")),
  ], true);
  try { await poner(); } catch (e) { console.error(e); avisar("No se pudo armar la fuente"); }
};
async function bajarOTF() {
  if (!letrasDe(F).some((ch) => tiene(F, ch))) { avisar("Todavía no hay letras dibujadas"); return; }
  try { const buf = await armarOTF(F); await guardarArchivo(new Blob([buf], { type: "font/otf" }), `${F.nombre}.otf`); }
  catch (e) { console.error(e); avisar("No se pudo armar la fuente"); }
}

/* ---------- terminar ---------- */
const pintarTerminar = () => $("#terminar").classList.toggle("hecha", !!F?.terminada);
$("#terminar").onclick = async () => {
  F.terminada = new Date().toISOString(); await guardar(F); pintarTerminar();
  const todas = letrasDe(F), hechas = todas.filter((ch) => tiene(F, ch)), faltan = todas.filter((ch) => !tiene(F, ch));
  if (!hechas.length) { F.terminada = null; await guardar(F); pintarTerminar(); return avisar("Todavía no hay letras dibujadas"); }
  const ok = (fn) => async () => { cerrarVentana(); await fn(); };
  abrirVentana([
    el("h3", {}, `✓ ${F.nombre} terminada`),
    el("p", {}, `${hechas.length} de ${todas.length} letras.`),
    faltan.length ? el("p", { class: "faltan" }, "Sin dibujar: " + faltan.slice(0, 30).join(" ") + (faltan.length > 30 ? ` y ${faltan.length - 30} más` : "")) : null,
    el("div", { class: "pila" },
      el("button", { class: "btn principal", onclick: ok(bajarOTF) }, "Bajar fuente (.otf)"),
      el("button", { class: "btn", onclick: ok(async () => guardarArchivo(zipSVG(F), `${F.nombre} SVG.zip`)) }, "Bajar letras en SVG"),
      el("button", { class: "btn", onclick: cerrarVentana }, "Seguir editando")),
  ]);
};

/* ---------- bajar ---------- */
$("#bBajar").onclick = () => menu("Bajar", [
  ["Fuente (.otf)", bajarOTF, { sub: "Para el Cuaderno, el Teclado, Canva, Word o la compu" }],
  ["Todas las letras en SVG", async () => { if (!letrasDe(F).some((ch) => tiene(F, ch))) return avisar("Todavía no hay letras dibujadas"); await guardarArchivo(zipSVG(F), `${F.nombre} SVG.zip`); }, { sub: "Un archivo por letra, en un .zip" }],
  ["Colores en CMYK (para imprenta)", () => { const op = opcionesDe(F); op.cmyk = !op.cmyk; F.plantilla = op; guardarLuego(F); avisar(op.cmyk ? "Los PDF salen en CMYK" : "Los PDF salen en RGB"); }, { sub: opcionesDe(F).cmyk ? "Sí, para los PDF" : "No" }],
  ["Plantilla con tus letras", async () => { const pdf = await pdfConLetras(); await guardarArchivo(pdf, `${F.nombre} muestra.pdf`); }, { sub: "Una hoja para ver todo junto" }],
  ["Copia para guardar", () => guardarArchivo(new Blob([copiaJSON(F)], { type: "application/json" }), `${F.nombre}.letras.json`), { sub: "Se abre con “Abrir copia”" }],
]);
async function pdfConLetras() {
  const lib = await import("../vendor/pdf-lib.esm.min.js"), { PDFDocument, StandardFonts } = lib, rgb = colorPDF(lib, opcionesDe(F).cmyk);
  const doc = await PDFDocument.create(), helv = await doc.embedFont(StandardFonts.Helvetica);
  const mm = 72 / 25.4, tinta = rgb(0.18, 0.16, 0.21);
  let titulo = F.nombre; try { helv.encodeText(titulo); } catch { titulo = "Mis letras"; }
  // tus dibujos (vectores) en la grilla de la plantilla
  for (const h of hojas(F)) {
    const pg = doc.addPage([210 * mm, 297 * mm]);
    pg.drawText(titulo, { x: 16 * mm, y: 280 * mm, size: 14, font: helv, color: rgb(0.42, 0.3, 0.52) });
    for (const c of h.cuadros) {
      const g = F.glifos[c.ch]; if (!g?.formas?.length) continue;
      pg.drawSvgPath(formasAD(g.formas), { x: c.x * mm, y: (297 - c.y) * mm, scale: c.lado / 1000 * mm, color: tinta });
    }
  }
  return new Blob([await doc.save()], { type: "application/pdf" });
}

/* ---------- una letra ---------- */
const sustituir = (ch) => letrasDe(F).includes(ch) ? letrasDe(F) : GRUPOS.flatMap((g) => g.letras);
const historias = new Map(); // lo que se puede deshacer, por letra
function abrirLetra(ch) {
  CH = ch;
  if (!lienzo) crearLienzo();
  const op = opcionesDe(F);
  lienzo.cuadricula = op.grilla === "cuadricula"; lienzo.muestra = op.muestra;
  const clave = F.id + "|" + ch; if (!historias.has(clave)) historias.set(clave, { atras: [], adelante: [] });
  lienzo.abrir(F, ch, (c) => medidas(F, c), historias.get(clave));
  lienzo.fondo = null;
  // en una letra vacía no hay nada para mover: vuelve al lápiz
  if (!F.glifos[ch]?.formas?.length && (lienzo.herr === "mover" || lienzo.herr === "puntos")) lienzo.usar("lapiz");
  const g = GRUPOS.find((x) => x.letras.includes(ch));
  $("#cualLetra").innerHTML = `${esc(ch)}<small>${g ? g.nombre.toLowerCase() : ""}</small>`;
}
function irA(paso) {
  const l = sustituir(CH), i = l.indexOf(CH), ch = l[(i + paso + l.length) % l.length];
  guardarLuego(F);
  history.replaceState({ id: "letra", fuente: F.id, ch }, ""); abrirLetra(ch);
}
$("#volverFuente").onclick = () => { guardarLuego(F); history.back(); };
/* ---------- que no se pierda lo que estás dibujando ---------- */
// copia rápida de la letra abierta: se escribe al instante, aunque la app se cierre de golpe
function respaldar() {
  if (!F || !CH) return;
  try { localStorage.setItem("letras-respaldo", JSON.stringify({ id: F.id, ch: CH, g: F.glifos[CH], t: Date.now() })); } catch {}
}
function recuperar(f) {
  try {
    const r = JSON.parse(localStorage.getItem("letras-respaldo") || "null");
    if (r && r.id === f.id && r.g && r.t > (f.cambiada || 0)) { f.glifos[r.ch] = r.g; guardarLuego(f); }
  } catch {}
}
let _vis = null;
addEventListener("letras-guardado", () => { const g = $("#guardado"); if (!g) return; g.innerHTML = '✓<span class="txt"> Guardado</span>'; g.classList.add("ver"); clearTimeout(_vis); _vis = setTimeout(() => g.classList.remove("ver"), 1600); });
navigator.storage?.persist?.().catch(() => {});

/* ---------- copiar y pegar entre letras ---------- */
let copia = null;
try { copia = JSON.parse(localStorage.getItem("letras-copia") || "null"); } catch {}
function copiar() {
  const fs = lienzo.copiar(); if (!fs) return avisar("No hay nada para copiar");
  copia = { de: CH, formas: fs, parte: lienzo.sel.length > 0 && lienzo.sel.length < (F.glifos[CH]?.formas.length || 0) };
  localStorage.setItem("letras-copia", JSON.stringify(copia));
  avisar(copia.parte ? "Parte copiada" : `${CH} copiada`); lienzo.avisar();
}
function cortar() {
  if (!lienzo.copiar()) return avisar("No hay nada para cortar");
  copiar(); if (lienzo.sel.length) lienzo.borrarSeleccion(); else lienzo.borrarTodo(); avisar("Cortado");
}
function pegar() { if (!copia) return avisar("Primero copiá algo"); lienzo.pegar(copia.formas); avisar("Pegado"); }
const textoPegar = () => copia ? (copia.parte ? `Pegar parte de ${copia.de}` : `Pegar ${copia.de}`) : "Pegar";
async function traerDeOtra() {
  const v = await pedirTexto("¿De qué letra?", CH.toLowerCase() !== CH ? CH.toLowerCase() : "n");
  const c = v && [...v][0]; if (!c) return;
  const fs = F.glifos[c]?.formas; if (!fs?.length) return avisar(`${c} todavía no está dibujada`);
  lienzo.pegar(fs); avisar("Pegado");
}

$("#anterior").onclick = () => irA(-1);
$("#siguiente").onclick = () => irA(1);
$("#deshacer").onclick = () => lienzo.deshacer();
$("#rehacer").onclick = () => lienzo.rehacer();
addEventListener("keydown", (e) => {
  if ($("#letra").classList.contains("oculto") || e.target.matches("input, textarea")) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); e.shiftKey ? lienzo.rehacer() : lienzo.deshacer(); }
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") { e.preventDefault(); lienzo.rehacer(); }
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "c") { e.preventDefault(); copiar(); }
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "v") { e.preventDefault(); pegar(); }
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "x") { e.preventDefault(); cortar(); }
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") { e.preventDefault(); lienzo.duplicar(); }
  else if (e.key === "Enter" && lienzo.herr === "pluma") { e.preventDefault(); lienzo.cerrarPluma(); }
  else if (e.key === "Escape") { if (lienzo.pluma) lienzo.cancelarPluma(); else { lienzo.sel = []; lienzo.dibujar(); lienzo.avisar(); } }
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") { e.preventDefault(); lienzo.seleccionarTodo(); }
  else if (e.key === "Delete" || e.key === "Backspace") { if (lienzo.pluma?.pts.length) lienzo.deshacer(); else if (lienzo.nodo) lienzo.quitarPunto(); else lienzo.borrarSeleccion(); }
});
document.querySelectorAll(".herramientas button").forEach((b) => b.onclick = () => lienzo.usar(b.dataset.h));

const pref = JSON.parse(localStorage.getItem("letras-pref") || "{}");
const guardarPref = () => localStorage.setItem("letras-pref", JSON.stringify({ grosor: lienzo.grosor, presion: lienzo.presion, suavizado: lienzo.suavizado, conDedo: lienzo.conDedo, curva: lienzo.curva }));
function crearLienzo() {
  lienzo = new Lienzo($("#lienzo"), {
    alCambiar: () => { respaldar(); guardarLuego(F); },
    alSeleccion: pintarOpciones,
    alPresion: medidorPresion,
  });
  Object.assign(lienzo, { grosor: pref.grosor ?? 60, presion: pref.presion ?? true, suavizado: pref.suavizado ?? 0.45, conDedo: pref.conDedo ?? true, curva: pref.curva ?? 1 });
}
// muestra qué llega mientras dibujás: lápiz o mouse, y cuánto aprieta
const medidor = el("span", { class: "medidor", title: "Lo que llega del lápiz" }, el("span", { class: "medidor-tipo" }, ""), el("span", { class: "medidor-barra" }, el("i")));
let _med = 0;
function medidorPresion(tipo, pr, usa) {
  cancelAnimationFrame(_med);
  _med = requestAnimationFrame(() => {
    medidor.querySelector(".medidor-tipo").textContent = tipo === "pen" ? "Lápiz" : tipo === "touch" ? "Dedo" : usa ? "Lápiz" : "Mouse";
    medidor.querySelector("i").style.width = (usa ? Math.round((pr ?? 0) * 100) : 0) + "%";
    medidor.classList.toggle("con", !!usa);
  });
}
function pintarOpciones(st) {
  document.querySelectorAll(".herramientas button").forEach((b) => b.classList.toggle("activo", b.dataset.h === st.herr));
  $("#deshacer").disabled = !st.puedeAtras; $("#rehacer").disabled = !st.puedeAdelante;
  const o = $("#opciones"); o.replaceChildren();
  if (st.herr === "lapiz" || st.herr === "borrador") {
    const r = el("input", { type: "range", min: 6, max: 220, value: lienzo.grosor });
    r.oninput = () => { lienzo.grosor = +r.value; guardarPref(); };
    o.append(el("label", {}, "Grosor", r));
    if (st.herr === "lapiz") {
      o.append(el("button", { class: "chico" + (lienzo.presion ? " activo" : ""), title: "Con lápiz de tableta", onclick: () => { lienzo.presion = !lienzo.presion; guardarPref(); pintarOpciones(st); } }, "Presión"));
      if (lienzo.presion) {
        // curva: a la izquierda hace falta apretar más para que engrose, a la derecha menos
        const c = el("input", { type: "range", min: 30, max: 250, value: Math.round(250 + 30 - lienzo.curva * 100) });
        c.oninput = () => { lienzo.curva = (250 + 30 - +c.value) / 100; guardarPref(); };
        o.append(el("label", {}, "Sensibilidad", c));
      }
      o.append(medidor);
      const s = el("input", { type: "range", min: 0, max: 85, value: Math.round(lienzo.suavizado * 100) });
      s.oninput = () => { lienzo.suavizado = +s.value / 100; guardarPref(); };
      o.append(el("label", {}, "Suave", s));
    }
  } else if (st.herr === "mover") {
    const b = (txt, fn, extra = "") => el("button", { class: "chico" + extra, onclick: fn }, txt);
    o.append(b("Varias", () => { lienzo.varias = !lienzo.varias; lienzo.avisar(); }, lienzo.varias ? " activo" : ""), b("Todo", () => lienzo.seleccionarTodo()));
    if (st.sel) {
      o.append(b("Copiar", copiar), b("Cortar", cortar), b("Duplicar", () => lienzo.duplicar()));
      if (st.sel > 1) o.append(b("Unir", () => lienzo.unir()), b("Restar", () => lienzo.restar()));
      o.append(b("↔", () => lienzo.voltear(true), " peq"), b("↕", () => lienzo.voltear(false), " peq"), b("↻ 90°", () => lienzo.girar90(), " peq"),
        b("Menos puntos", () => lienzo.menosPuntos()), b("Borrar", () => lienzo.borrarSeleccion()));
    }
    if (copia) o.append(b(textoPegar(), pegar));
    if (!st.sel) o.append(el("span", { class: "pista" }, "Tocá una parte o arrastrá para elegir"));
    else if (st.sel > 1) o.append(el("span", { class: "pista" }, "Restar: la última elegida recorta"));
  } else if (st.herr === "pluma") {
    if (st.pluma >= 3) o.append(el("button", { class: "chico", onclick: () => lienzo.cerrarPluma() }, "Cerrar forma"));
    if (st.pluma) o.append(el("button", { class: "chico", onclick: () => lienzo.cancelarPluma() }, "Cancelar"));
    o.append(el("span", { class: "pista" }, st.pluma ? "Tocá el primer punto para cerrar" : "Tocá para poner puntos, arrastrá para curvas"));
  } else if (st.herr === "formas") {
    for (const [t, n] of [["rect", "Rectángulo"], ["elipse", "Círculo"], ["triangulo", "Triángulo"], ["linea", "Línea"]]) {
      o.append(el("button", { class: "chico" + (lienzo.tipoForma === t ? " activo" : ""), onclick: () => { lienzo.tipoForma = t; pintarOpciones(st); } }, n));
    }
    if (lienzo.tipoForma === "linea") { const r = el("input", { type: "range", min: 6, max: 220, value: lienzo.grosor }); r.oninput = () => { lienzo.grosor = +r.value; guardarPref(); }; o.append(el("label", {}, "Grosor", r)); }
  } else if (st.herr === "puntos") {
    if (st.nodo) {
      o.append(el("button", { class: "chico", onclick: () => lienzo.alternarPunta() }, st.nodo.punta ? "Hacer curva" : "Hacer punta"), el("button", { class: "chico", onclick: () => lienzo.quitarPunto() }, "Quitar punto"));
    } else if (st.sel) {
      o.append(el("button", { class: "chico", onclick: () => lienzo.menosPuntos() }, "Menos puntos"), el("span", { class: "pista" }, "Doble toque en la línea: punto nuevo"));
    } else o.append(el("span", { class: "pista" }, "Tocá una parte para ver sus puntos"));
  }
}

$("#masLetra").onclick = () => {
  const g = F.glifos[CH] ||= { formas: [], izq: 0, der: 0 };
  menu(`Letra ${CH}`, [
    ["Ver otra letra de fondo", async () => {
      const v = await pedirTexto("¿Qué letra querés ver de fondo?", lienzo.fondo || (CH === CH.toLowerCase() ? "n" : "H"));
      if (v == null) return; lienzo.fondo = [...v][0] || null;
    }, { sub: lienzo.fondo ? `Ahora: ${lienzo.fondo}` : "Para que te queden parejas" }],
    lienzo.fondo ? ["Sacar la letra de fondo", () => (lienzo.fondo = null)] : null,
    ["Cuadrícula", () => { const op = opcionesDe(F); op.grilla = op.grilla === "cuadricula" ? "guias" : "cuadricula"; F.plantilla = op; guardarLuego(F); lienzo.cuadricula = op.grilla === "cuadricula"; lienzo.invalidar(); }, { sub: opcionesDe(F).grilla === "cuadricula" ? "Se ve" : "No se ve" }],
    ["Letra de muestra en gris", () => { const op = opcionesDe(F); op.muestra = op.muestra === "no" ? "imprenta" : op.muestra === "imprenta" ? "serif" : "no"; F.plantilla = op; guardarLuego(F); lienzo.muestra = op.muestra; lienzo.invalidar(); }, { sub: { imprenta: "Sans", serif: "Serif", no: "Sin muestra" }[opcionesDe(F).muestra] }],
    g.formas.length ? ["Copiar esta letra", copiar, { sub: "Para pegarla en otra" }] : null,
    copia ? [textoPegar(), pegar, { sub: "Queda en el mismo lugar" }] : null,
    ["Traer de otra letra", traerDeOtra, { sub: "Por ejemplo, la u para armar la ü" }],
    ["Espacio a los lados", espacioLados, { sub: "Si queda muy pegada o muy separada" }],
    ["Traer un SVG", () => $("#archivoSVG").click(), { sub: "Reemplaza lo que hay en esta letra" }],
    tiene(F, CH) ? ["Bajar esta letra en SVG", () => guardarArchivo(new Blob([svgLetra(F, CH)], { type: "image/svg+xml" }), nombreArchivo(CH) + ".svg")] : null,
    ["Dibujar también con el dedo", () => { lienzo.conDedo = !lienzo.conDedo; lienzo.vioLapiz = false; guardarPref(); avisar(lienzo.conDedo ? "El dedo dibuja si no usás lápiz" : "Solo dibuja el lápiz"); }, { sub: lienzo.conDedo ? "Sí (si aparece un lápiz, el dedo no dibuja)" : "No, solo el lápiz" }],
    g.formas.length ? ["Borrar toda la letra", () => lienzo.borrarTodo(), { peligro: true }] : null,
  ]);
};
function espacioLados() {
  const g = F.glifos[CH] ||= { formas: [], izq: 0, der: 0 };
  const iz = el("input", { type: "range", min: -150, max: 250, value: g.izq || 0 }), de = el("input", { type: "range", min: -150, max: 250, value: g.der || 0 });
  const upd = () => { g.izq = +iz.value; g.der = +de.value; lienzo.dibujar(); respaldar(); guardarLuego(F); };
  iz.oninput = upd; de.oninput = upd;
  abrirVentana([el("h3", {}, `Espacio a los lados de ${CH}`), el("p", {}, "Las líneas punteadas muestran dónde empieza y termina la letra."),
    el("label", { class: "campo-fila" }, el("span", { style: "width:90px" }, "Izquierda"), iz),
    el("label", { class: "campo-fila" }, el("span", { style: "width:90px" }, "Derecha"), de),
    el("div", { class: "pie" }, el("button", { class: "btn", onclick: () => { iz.value = 0; de.value = 0; upd(); } }, "Como estaba"), el("button", { class: "btn principal", onclick: cerrarVentana }, "Listo"))]);
}
$("#archivoSVG").onchange = async (e) => {
  const file = e.target.files[0]; e.target.value = ""; if (!file) return;
  try { const fs = await leerSVG(await file.text()); if (!fs.length) throw new Error("El SVG no tiene nada para usar"); lienzo.ponerFormas(fs); avisar("Listo"); }
  catch (err) { avisar(err.message || "No se pudo leer el SVG"); }
};

/* ---------- arranque ---------- */
addEventListener("visibilitychange", () => { if (document.hidden) { lienzo?.terminarTrazo(); respaldar(); guardarYa(); } });
addEventListener("pagehide", () => { lienzo?.terminarTrazo(); respaldar(); guardarYa(); });
if (!NATIVO && "serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
(async () => {
  const st = history.state;
  if (st?.id) await abrirEstado(st); else await ir("inicio", {}, true);
})();
