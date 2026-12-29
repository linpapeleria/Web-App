// Dibujo Todo en Uno · aprender a dibujar mirando, no copiando.
import { ETAPAS, EJERCICIOS, ejercicio, etapa, deEtapa, CHECKS_LIBRE, PLANES, etapasDe, verVideo } from "./ejercicios.js";
import * as datos from "./datos.js";
import { Hoja } from "./lienzo.js";
import { consignaNueva, textoConsigna, dibujarForma } from "./girar.js";
import { JUEGOS, GRUPOS_JUEGOS, RONDAS, Partida } from "./ojo.js";
import { PLANTILLAS, CONSEJOS, vistaSVG, armarPDF } from "./cortar.js";
import { coloresConLuz, paletaDe, esferaSVG } from "./color.js";
import { NATIVO, guardarArchivo } from "./nativo.js";
import { POSES, dibujarManiqui, espejar, ARTICULACIONES, copiarPose } from "./maniqui.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const app = $("#app");
const estado = { pendiente: null, borradores: {}, memoria: null, cronoFotos: [], valores: null, girar: null, navegado: false };
let alSalir = [];
const alSalirDe = (fn) => alSalir.push(fn);
const urlDe = (blob) => { const u = URL.createObjectURL(blob); alSalirDe(() => URL.revokeObjectURL(u)); return u; };
const fecha = (t) => new Date(t).toLocaleDateString("es-AR", { day: "numeric", month: "short", year: new Date(t).getFullYear() !== new Date().getFullYear() ? "numeric" : undefined });

const HERRAMIENTAS = [
  { id: "cronometro", nombre: "Cronómetro de poses", ico: "⏱" },
  { id: "maniqui", nombre: "Maniquí 3D", ico: "♟" },
  { id: "girar", nombre: "Girar formas", ico: "◇" },
  { id: "ojo", nombre: "Juegos de precisión", ico: "◎" },
  { id: "cortar", nombre: "Plantillas para cortar", ico: "✂" },
  { id: "memoria", nombre: "Mirar y ocultar", ico: "◐" },
  { id: "valores", nombre: "Ver en valores", ico: "▦" },
  { id: "luz", nombre: "Rueda de la luz", ico: "☀" },
  { id: "paleta", nombre: "Paleta de un color", ico: "●" },
  { id: "libre", nombre: "Lienzo libre", ico: "✎" },
];
const herr = (id) => HERRAMIENTAS.find((h) => h.id === id);

/* ---------- avisos y ventanas ---------- */
let tAviso;
function aviso(t) { const a = $("#aviso"); a.textContent = t; a.classList.remove("oculto"); clearTimeout(tAviso); tAviso = setTimeout(() => a.classList.add("oculto"), 2600); }
function ventana(html) { $("#ventana").innerHTML = html; $("#velo").classList.remove("oculto"); return $("#ventana"); }
function cerrarVentana() { $("#velo").classList.add("oculto"); $("#ventana").innerHTML = ""; }
$("#velo").addEventListener("click", (e) => { if (e.target.id === "velo") cerrarVentana(); });

function elegirImagen({ camara = false, varias = false } = {}) {
  return new Promise((ok) => {
    const i = document.createElement("input"); i.type = "file"; i.accept = "image/*"; i.multiple = varias;
    if (camara) i.capture = "environment";
    i.onchange = () => ok([...i.files]); i.click();
  });
}

/* ---------- navegación ---------- */
const ir = (h) => { location.hash = h; };
const reemplazar = (h) => { location.replace(location.pathname + location.search + h); };
function atras(padre) { if (estado.navegado && history.length > 1) history.back(); else reemplazar(padre); }
const barra = (titulo, padre, extra = "") => `<header class="barra"><button class="ico" data-atras="${padre}" title="Atrás">‹</button><div class="titulo">${titulo}</div>${extra}</header>`;
app.addEventListener("click", (e) => { const b = e.target.closest("[data-atras]"); if (b) atras(b.dataset.atras); const l = e.target.closest("[data-ir]"); if (l) ir(l.dataset.ir); });

window.addEventListener("hashchange", () => { estado.navegado = true; mostrar(); });
async function mostrar() {
  for (const fn of alSalir.splice(0)) try { fn(); } catch {}
  cerrarVentana();
  const [ruta, qs] = location.hash.replace(/^#/, "").split("?");
  const p = ruta.split("/").filter(Boolean), q = new URLSearchParams(qs || "");
  window.scrollTo(0, 0);
  try {
    if (!p.length) await pInicio();
    else if (p[0] === "etapa") await pEtapa(p[1]);
    else if (p[0] === "ej") await pEjercicio(p[1]);
    else if (p[0] === "lienzo") pLienzo(p[1] || "libre", q);
    else if (p[0] === "guardar") await pGuardar();
    else if (p[0] === "dibujos") await pDibujos();
    else if (p[0] === "comparar") await pComparar(p[1], q);
    else if (p[0] === "h") await (HERR_PANTALLAS[p[1]] || pInicio)(q, p[2]);
    else await pInicio();
  } catch (err) { console.error(err); aviso(err.message || "Algo salió mal"); }
}

/* ---------- inicio ---------- */
async function pInicio() {
  const c = await datos.cuentas(), total = Object.values(c).reduce((a, b) => a + b, 0);
  const propios = EJERCICIOS.filter((e) => !etapa(e.etapa).plan);
  const sig = propios.find((e) => !c[e.id]) || [...propios].sort((a, b) => (c[a.id] || 0) - (c[b.id] || 0))[0];
  const grilla = (plan) => `<div class="etapas">${etapasDe(plan).map((et, i) => { const ej = deEtapa(et.id), hechos = ej.filter((e) => c[e.id]).length; return `<button class="etapa ${et.color}" data-ir="#/etapa/${et.id}"><span class="num">${i + 1}</span><b>${et.nombre}</b><small>${et.sub}</small><em>${et.semanas}</em><div class="prog"><i style="width:${(hechos / ej.length) * 100}%"></i></div><small>${hechos} de ${ej.length}</small></button>`; }).join("")}</div>`;
  const jl = PLANES.find((p) => p.id === "linares");
  app.innerHTML = `<section class="pantalla inicio">
    <header class="inicio-cab"><img src="icons/icono-192.png" alt=""><div><h1>Dibujo Todo en Uno</h1><div class="mano">Lin Papelería Digital</div></div></header>
    <button class="seguir ${etapa(sig.etapa).color}" data-ir="#/ej/${sig.id}"><small>Seguí con</small><b>${esc(sig.titulo)}</b><span>${etapa(sig.etapa).nombre}${sig.minutos ? ` · ${sig.minutos} min` : ""}</span><i>›</i></button>
    <h2>Tu recorrido</h2>
    ${grilla("propio")}
    <p class="nota">Unos minutos por día. Los ejercicios de antes sirven de calentamiento.</p>
    <h2>${jl.nombre}</h2>
    <p class="pista">${jl.sub}. Cada ejercicio te lleva a su parte del video. <a href="${jl.lista}" target="_blank" rel="noopener">Ver la lista</a></p>
    ${grilla("linares")}
    <h2>Herramientas</h2>
    <div class="herr-grid">${HERRAMIENTAS.map((h) => `<button class="herr" data-ir="${h.id === "libre" ? "#/lienzo/libre" : "#/h/" + h.id}"><span>${h.ico}</span>${h.nombre}</button>`).join("")}</div>
    <h2>Tus dibujos</h2>
    <div class="fila"><button class="btn principal" data-ir="#/dibujos">Ver ${total === 1 ? "tu dibujo" : `tus ${total} dibujos`}</button><button class="btn" id="copiaG">Guardar copia</button><button class="btn" id="copiaA">Abrir copia</button></div>
    <div class="pie"></div>
  </section>`;
  $("#copiaG").onclick = async () => { const b = await datos.armarCopia(); await guardarArchivo(b, `dibujos-${new Date().toISOString().slice(0, 10)}.dibujo.json`); };
  $("#copiaA").onclick = () => { const i = document.createElement("input"); i.type = "file"; i.accept = ".json,application/json"; i.onchange = async () => { try { const n = await datos.abrirCopia(i.files[0]); aviso(`${n} dibujos`); mostrar(); } catch (e) { aviso(e.message); } }; i.click(); };
}

/* ---------- etapa ---------- */
async function pEtapa(id) {
  const et = etapa(id); if (!et) return reemplazar("#/");
  const c = await datos.cuentas(), lista = etapasDe(et.plan || "propio"), i = lista.indexOf(et);
  app.innerHTML = `<section class="pantalla">${barra(`${i + 1} · ${et.nombre}`, "#/")}
    <div class="contenido"><p class="sub ${et.color}">${et.sub} · ${et.semanas}</p>
    <div class="lista-ej">${deEtapa(id).map((e) => `<button class="fila-ej" data-ir="#/ej/${e.id}"><span class="check ${c[e.id] ? "si" : ""}">${c[e.id] ? "✓" : ""}</span><div><b>${esc(e.titulo)}</b><small>${e.minutos ? e.minutos + " min" : ""}${e.herramienta ? `${e.minutos ? " · " : ""}${herr(e.herramienta).nombre}` : ""}</small></div>${c[e.id] ? `<em>${c[e.id]}</em>` : ""}<i>›</i></button>`).join("")}</div>
    ${i < lista.length - 1 ? `<button class="btn ancho" data-ir="#/etapa/${lista[i + 1].id}">Etapa ${i + 2}: ${lista[i + 1].nombre} ›</button>` : ""}</div></section>`;
}

/* ---------- ejercicio ---------- */
async function pEjercicio(id) {
  const e = ejercicio(id); if (!e) return reemplazar("#/");
  const et = etapa(e.etapa), mios = await datos.deEjercicio(id);
  const crono = e.cronometro ? (typeof e.cronometro === "object" ? e.cronometro : { tiempo: e.minutos * 60, cantidad: 1 }) : null;
  const min = (t) => (t < 60 ? t + " s" : t / 60 + " min");
  const enCrono = crono && (crono.serie ? `s=${crono.serie.join(",")}` : `t=${crono.tiempo}&n=${crono.cantidad}`);
  const textoCrono = crono && (crono.serie ? `⏱ Cronómetro ${crono.serie.map((t) => t / 60).join(" · ")} min` : `⏱ Cronómetro ${crono.cantidad > 1 ? `${crono.cantidad} × ${min(crono.tiempo)}` : min(crono.tiempo)}`);
  const juego = e.herramienta === "ojo", memoria = e.herramienta === "memoria";
  app.innerHTML = `<section class="pantalla">${barra(esc(e.titulo), "#/etapa/" + e.etapa)}
    <div class="contenido ej">
      <div class="ejemplo ${et.color}">${e.ejemplo()}</div>
      <div class="fila chips-info"><span class="chip">${et.nombre}</span>${e.minutos ? `<span class="chip">${e.minutos} min</span>` : ""}</div>
      <ol class="pasos">${e.pasos.map((t) => `<li>${esc(t)}</li>`).join("")}</ol>
      ${e.tip ? `<p class="tip">${esc(e.tip)}</p>` : ""}
      <div class="acciones">
        ${e.video ? `<a class="btn ancho" href="${verVideo(e.video)}" target="_blank" rel="noopener">▶ Ver esta parte del video</a>` : ""}
        ${e.herramienta ? `<button class="btn principal ancho" data-ir="#/h/${e.herramienta}?ej=${id}${crono ? `&${enCrono}` : ""}">${herr(e.herramienta).ico} ${herr(e.herramienta).nombre}</button>` : ""}
        ${crono && e.herramienta !== "cronometro" ? `<button class="btn ancho" data-ir="#/h/cronometro?ej=${id}&${enCrono}">${textoCrono}</button>` : ""}
        ${juego || memoria ? "" : e.soltar ? `<div class="dos"><button class="btn" data-ir="#/lienzo/${id}">✎ Dibujar acá</button><button class="btn" id="sinFoto">Listo, lo solté</button></div>`
          : `<div class="dos"><button class="btn" data-ir="#/lienzo/${id}">✎ Dibujar acá</button><button class="btn" id="subir">📷 Subir mi dibujo</button></div><button class="link" id="sinFoto">Lo hice en papel, sin foto</button>`}
      </div>
      ${juego ? "" : `<h2>Tus dibujos</h2>
      ${mios.length ? `<div class="miniaturas">${mios.map((d) => `<button class="mini" data-id="${d.id}">${d.img ? `<img src="${urlDe(d.img)}" alt="">` : `<span class="sin">✓</span>`}<small>${fecha(d.fecha)}</small></button>`).join("")}</div>
      ${mios.filter((d) => d.img).length > 1 ? `<button class="btn ancho" data-ir="#/comparar/${id}">Comparar el primero y el último</button>` : ""}` : `<p class="vacio">Cuando guardes un dibujo, aparece acá para comparar tu avance.</p>`}`}
    </div></section>`;
  $("#subir")?.addEventListener("click", async () => {
    const [f] = await elegirImagen(); if (!f) return;
    estado.pendiente = { ej: id, blob: await datos.achicar(f) }; ir("#/guardar");
  });
  $("#sinFoto")?.addEventListener("click", () => { estado.pendiente = { ej: id, blob: null }; ir("#/guardar"); });
  $$(".mini").forEach((b) => b.onclick = () => visor(mios.find((d) => d.id === b.dataset.id), mios));
}

/* ---------- guardar un dibujo ---------- */
async function pGuardar() {
  const pe = estado.pendiente; if (!pe) return reemplazar("#/");
  const e = ejercicio(pe.ej), checks = e ? e.checks : CHECKS_LIBRE;
  const destino = e ? "#/ej/" + e.id : "#/dibujos";
  app.innerHTML = `<section class="pantalla">${barra("Guardar", destino)}
    <div class="contenido">
      <p class="sub">${e ? esc(e.titulo) : "Lienzo libre"}</p>
      ${pe.ref ? `<div class="par"><figure><img src="${urlDe(pe.ref)}" alt=""><figcaption>Lo que miraste</figcaption></figure><figure>${pe.blob ? `<img src="${urlDe(pe.blob)}" alt="">` : `<div class="sin-img">Sin foto</div>`}<figcaption>Tu dibujo</figcaption></figure></div>`
      : pe.blob ? `<img class="vista" src="${urlDe(pe.blob)}" alt="">` : `<div class="sin-img">En papel, sin foto</div>`}
      ${checks.length ? `<h2>¿Cómo te fue?</h2><div class="checks">${checks.map((t, i) => `<label class="chk"><input type="checkbox" value="${i}"><span>${esc(t)}</span></label>`).join("")}</div>` : ""}
      <textarea id="nota" rows="2" placeholder="Una nota para vos (opcional)"></textarea>
      <div class="dos"><button class="btn" id="descartar">Descartar</button><button class="btn principal" id="guardar">Guardar</button></div>
    </div></section>`;
  $("#descartar").onclick = () => { estado.pendiente = null; reemplazar(destino); };
  $("#guardar").onclick = async () => {
    const marcados = $$(".chk input:checked").map((i) => +i.value);
    await datos.guardar({ id: datos.nuevoId(), ej: pe.ej, fecha: Date.now(), img: pe.blob, ref: pe.ref || null, checks: marcados, nota: $("#nota").value.trim() });
    delete estado.borradores[pe.ej]; estado.pendiente = null;
    aviso("Guardado"); reemplazar(destino);
  };
}

/* ---------- ver un dibujo ---------- */
function visor(d, delMismo = []) {
  const e = ejercicio(d.ej), checks = e ? e.checks : CHECKS_LIBRE;
  const u = d.img ? URL.createObjectURL(d.img) : null, ur = d.ref ? URL.createObjectURL(d.ref) : null;
  const v = ventana(`<div class="visor">
    ${ur ? `<div class="par"><figure><img src="${ur}" alt=""><figcaption>Lo que miraste</figcaption></figure><figure>${u ? `<img src="${u}" alt="">` : ""}<figcaption>Tu dibujo</figcaption></figure></div>` : u ? `<img src="${u}" alt="">` : `<div class="sin-img">En papel, sin foto</div>`}
    <p class="sub">${e ? esc(e.titulo) : "Lienzo libre"} · ${fecha(d.fecha)}</p>
    ${checks.length ? `<ul class="hecho">${checks.map((t, i) => `<li class="${d.checks?.includes(i) ? "si" : ""}">${d.checks?.includes(i) ? "✓" : "·"} ${esc(t)}</li>`).join("")}</ul>` : ""}
    ${d.nota ? `<p class="nota-dibujo">${esc(d.nota)}</p>` : ""}
    <div class="fila">${u ? `<button class="btn" id="vBajar">Guardar imagen</button>` : ""}${delMismo.filter((x) => x.img).length > 1 && d.img ? `<button class="btn" id="vComparar">Comparar</button>` : ""}<button class="btn" id="vBorrar">Borrar</button><span class="espacio"></span><button class="btn principal" id="vCerrar">Cerrar</button></div>
  </div>`);
  const limpiar = () => { if (u) URL.revokeObjectURL(u); if (ur) URL.revokeObjectURL(ur); };
  $("#vCerrar", v).onclick = () => { cerrarVentana(); limpiar(); };
  $("#vBajar", v)?.addEventListener("click", () => guardarArchivo(d.img, `${d.ej}-${new Date(d.fecha).toISOString().slice(0, 10)}.${d.img.type.includes("png") ? "png" : "jpg"}`));
  $("#vComparar", v)?.addEventListener("click", () => { cerrarVentana(); limpiar(); ir(`#/comparar/${d.ej}?b=${d.id}`); });
  const b = $("#vBorrar", v);
  b.onclick = async () => {
    if (!b.dataset.seguro) { b.dataset.seguro = 1; b.textContent = "¿Borrar? Tocá otra vez"; return; }
    await datos.borrar(d.id); cerrarVentana(); limpiar(); aviso("Borrado"); mostrar();
  };
}

/* ---------- todos los dibujos ---------- */
async function pDibujos() {
  const todos = await datos.listar();
  const grupos = [...EJERCICIOS.map((e) => ({ id: e.id, titulo: e.titulo })), { id: "libre", titulo: "Lienzo libre" }, ...[...new Set(todos.map((d) => d.ej))].filter((id) => !ejercicio(id) && id !== "libre").map((id) => ({ id, titulo: id }))]
    .map((g) => ({ ...g, ds: todos.filter((d) => d.ej === g.id) })).filter((g) => g.ds.length);
  app.innerHTML = `<section class="pantalla">${barra("Tus dibujos", "#/")}
    <div class="contenido">${grupos.length ? grupos.map((g) => `<div class="grupo-cab"><h2>${esc(g.titulo)}</h2>${g.ds.filter((d) => d.img).length > 1 ? `<button class="chico" data-ir="#/comparar/${g.id}">Comparar</button>` : ""}</div>
      <div class="miniaturas">${g.ds.map((d) => `<button class="mini" data-id="${d.id}">${d.img ? `<img src="${urlDe(d.img)}" alt="">` : `<span class="sin">✓</span>`}<small>${fecha(d.fecha)}</small></button>`).join("")}</div>`).join("")
      : `<p class="vacio">Todavía no hay dibujos. Elegí un ejercicio del recorrido y guardá el primero.</p>`}</div></section>`;
  $$(".mini").forEach((b) => b.onclick = () => { const d = todos.find((x) => x.id === b.dataset.id); visor(d, todos.filter((x) => x.ej === d.ej)); });
}

/* ---------- comparar antes y después ---------- */
async function pComparar(id, q) {
  const ds = (await datos.deEjercicio(id)).filter((d) => d.img);
  if (ds.length < 2) return reemplazar(ejercicio(id) ? "#/ej/" + id : "#/dibujos");
  let a = ds.find((d) => d.id === q.get("a")) || ds[0], b = ds.find((d) => d.id === q.get("b")) || ds[ds.length - 1];
  if (a === b) a = ds[0] === b ? ds[1] : ds[0];
  const urls = new Map(ds.map((d) => [d.id, urlDe(d.img)]));
  const e = ejercicio(id), checks = e ? e.checks : CHECKS_LIBRE;
  const pintar = () => {
    app.innerHTML = `<section class="pantalla">${barra("Comparar", e ? "#/ej/" + id : "#/dibujos")}
      <div class="contenido"><p class="sub">${e ? esc(e.titulo) : "Lienzo libre"}</p>
      <div class="par">${[["Antes", a], ["Después", b]].map(([t, d]) => `<figure><img src="${urls.get(d.id)}" alt=""><figcaption><b>${t}</b> · ${fecha(d.fecha)}${checks.length ? ` · ${d.checks?.length || 0} de ${checks.length} ✓` : ""}</figcaption></figure>`).join("")}</div>
      ${[["Antes", "a", a], ["Después", "b", b]].map(([t, k, sel]) => `<h2>${t}</h2><div class="miniaturas chicas">${ds.map((d) => `<button class="mini ${d === sel ? "elegido" : ""}" data-k="${k}" data-id="${d.id}"><img src="${urls.get(d.id)}" alt=""><small>${fecha(d.fecha)}</small></button>`).join("")}</div>`).join("")}
      </div></section>`;
    $$(".mini").forEach((m) => m.onclick = () => { const d = ds.find((x) => x.id === m.dataset.id); if (m.dataset.k === "a") a = d; else b = d; pintar(); });
  };
  pintar();
}

/* ---------- lienzo ---------- */
const GRISES = ["#2F2A36", "#6E6573", "#A9A1AE", "#D9D4DC"];
function pLienzo(id, q) {
  const e = ejercicio(id), conColor = e?.etapa === "color" || id === "libre" || q.get("paleta");
  const paleta = (q.get("paleta") || "").split(",").filter((c) => /^#?[0-9a-f]{6}$/i.test(c)).map((c) => (c[0] === "#" ? c : "#" + c));
  const colores = [...new Set([...paleta, ...GRISES])];
  const clave = id + (q.get("paleta") || "");
  const ajustes = JSON.parse(localStorage.getItem("lienzo-ajustes") || '{"grosor":0.006,"presion":true,"curva":1,"conDedo":true}');
  app.innerHTML = `<section class="pantalla lienzo">
    <header class="barra"><button class="ico" data-atras="${e ? "#/ej/" + id : "#/"}" title="Atrás">‹</button><div class="titulo">${e ? esc(e.titulo) : "Lienzo libre"}</div>
      <button class="ico" id="lDes" title="Deshacer">↶</button><button class="ico" id="lReh" title="Rehacer">↷</button><button class="ico" id="lBorrar" title="Empezar de nuevo">⟲</button>
      ${e?.tapar ? `<button class="chico" id="lTapar">Tapar</button>` : ""}<button class="btn principal chico-btn" id="lListo">Listo</button></header>
    <div class="hoja-cont"><canvas id="hoja"></canvas><div class="tapa oculto" id="tapa">Mirá el objeto, no la pantalla</div></div>
    <nav class="herr-lienzo">
      <button class="hl activo" data-h="lapiz">✎<small>Lápiz</small></button><button class="hl" data-h="goma">⌫<small>Goma</small></button>
      <label class="grosor">Grosor<input type="range" id="lGrosor" min="0.0015" max="0.04" step="0.0005"></label>
      <div class="colores">${colores.map((c, i) => `<button class="color ${i === colores.indexOf(GRISES[0]) ? "activo" : ""}" data-c="${c}" style="background:${c}"></button>`).join("")}${conColor ? `<label class="color mas" title="Otro color">+<input type="color" id="lOtro" value="#9A72B5"></label>` : ""}</div>
      <button class="hl" id="lMas">⋯<small>Lápiz</small></button>
    </nav></section>`;
  const hoja = new Hoja($("#hoja"), {
    alTipo: (t) => { $("#lMas small").textContent = t === "pen" ? "Lápiz ✓" : t === "touch" ? "Dedo" : "Mouse"; },
  });
  Object.assign(hoja, ajustes);
  const b = estado.borradores[clave]; if (b) { hoja.trazos = b.trazos; hoja.proporcion = b.proporcion; }
  hoja.medir();
  alSalirDe(() => { if (!hoja.vacia) estado.borradores[clave] = { trazos: hoja.trazos, proporcion: hoja.proporcion }; else delete estado.borradores[clave]; hoja.cerrar(); localStorage.setItem("lienzo-ajustes", JSON.stringify({ grosor: hoja.grosor, presion: hoja.presion, curva: hoja.curva, conDedo: hoja.conDedo })); });
  const g = $("#lGrosor"); g.value = hoja.grosor; g.oninput = () => hoja.grosor = +g.value;
  $$(".hl[data-h]").forEach((x) => x.onclick = () => { $$(".hl[data-h]").forEach((y) => y.classList.toggle("activo", y === x)); hoja.goma = x.dataset.h === "goma"; });
  const elegirColor = (c, el) => { hoja.color = c; hoja.goma = false; $$(".hl[data-h]").forEach((y) => y.classList.toggle("activo", y.dataset.h === "lapiz")); $$(".color").forEach((y) => y.classList.toggle("activo", y === el)); };
  $$(".color[data-c]").forEach((x) => x.onclick = () => elegirColor(x.dataset.c, x));
  $("#lOtro")?.addEventListener("input", (ev) => { const l = ev.target.parentElement; l.style.background = ev.target.value; elegirColor(ev.target.value, l); });
  $("#lDes").onclick = () => hoja.deshacer(); $("#lReh").onclick = () => hoja.rehacer();
  $("#lBorrar").onclick = () => hoja.limpiar();
  $("#lTapar")?.addEventListener("click", (ev) => { const t = $("#tapa").classList.toggle("oculto"); ev.target.textContent = t ? "Tapar" : "Ver"; });
  $("#lMas").onclick = () => {
    const v = ventana(`<h3>Lápiz</h3>
      <label class="chk"><input type="checkbox" id="oPres" ${hoja.presion ? "checked" : ""}><span>Usar la presión del lápiz</span></label>
      <label class="rango">Sensibilidad<input type="range" id="oCurva" min="0.3" max="2.5" step="0.1" value="${hoja.curva}"><small>suave · firme</small></label>
      <label class="chk"><input type="checkbox" id="oDedo" ${hoja.conDedo ? "checked" : ""}><span>Dibujar también con el dedo</span></label>
      <p class="pista">Con lápiz, la palma no dibuja. En Windows, la presión de la tableta depende de que el driver use Windows Ink.</p>
      <div class="fila"><span class="espacio"></span><button class="btn principal" id="oOk">Listo</button></div>`);
    $("#oPres", v).onchange = (ev) => hoja.presion = ev.target.checked;
    $("#oCurva", v).oninput = (ev) => hoja.curva = +ev.target.value;
    $("#oDedo", v).onchange = (ev) => hoja.conDedo = ev.target.checked;
    $("#oOk", v).onclick = cerrarVentana;
  };
  $("#lListo").onclick = async () => {
    if (hoja.vacia) return aviso("Todavía no dibujaste nada");
    const blob = await hoja.imagen();
    estado.pendiente = { ej: e ? id : "libre", blob, ref: id === "memoria" ? estado.memoria?.ref : null };
    estado.borradores[clave] = null; delete estado.borradores[clave]; hoja.trazos = [];
    ir("#/guardar");
  };
}

/* ---------- herramientas ---------- */
const volverDe = (q, def = "#/") => (q.get("ej") ? "#/ej/" + q.get("ej") : def);

// Cronómetro de poses
async function hCronometro(q) {
  const serie = (q.get("s") || "").split(",").map(Number).filter((t) => t > 0);
  let tiempo = serie[0] || +q.get("t") || 60, cantidad = serie.length || +q.get("n") || 10, sonido = localStorage.getItem("crono-sonido") !== "no";
  let mirar = localStorage.getItem("crono-mirar") || "real", soloMias = localStorage.getItem("crono-mias") === "si";
  const ej = q.get("ej"), e = ejercicio(ej);
  const TIEMPOS = [30, 60, 120, 180, 300, 600, 1200], CANT = [1, 5, 10, 20];
  if (!TIEMPOS.includes(tiempo)) TIEMPOS.push(tiempo), TIEMPOS.sort((a, b) => a - b);
  const etq = (s) => (s < 60 ? s + " s" : s / 60 + " min");
  const config = () => {
    app.innerHTML = `<section class="pantalla">${barra("Cronómetro", volverDe(q))}
      <div class="contenido">${e ? `<p class="sub">${esc(e.titulo)}</p>` : ""}
        ${serie.length ? `<h2>Vueltas</h2><p class="pista">${serie.map(etq).join(", ")}. El tiempo baja en cada vuelta.</p>` : `<h2>Tiempo por pose</h2><div class="fila">${TIEMPOS.map((t) => `<button class="chico ${t === tiempo ? "activo" : ""}" data-t="${t}">${etq(t)}</button>`).join("")}</div>
        <h2>Cantidad</h2><div class="fila">${CANT.map((n) => `<button class="chico ${n === cantidad ? "activo" : ""}" data-n="${n}">${n}</button>`).join("")}</div>`}
        <h2>Qué mirar</h2>
        <div class="fila">${[["real", "Algo real"], ["fotos", "Mis fotos"], ["maniqui", "Maniquí 3D"]].map(([k, t]) => `<button class="chico ${mirar === k ? "activo" : ""}" data-m="${k}">${t}</button>`).join("")}</div>
        ${mirar === "fotos" ? `<p class="pista">Va mostrando una foto tuya por pose.</p>
        <div class="fila"><button class="btn" id="cFotos">${estado.cronoFotos.length ? `${estado.cronoFotos.length} fotos · cambiar` : "Elegir fotos"}</button>${estado.cronoFotos.length ? `<button class="chico" id="cQuitar">Quitar</button>` : ""}</div>`
        : mirar === "maniqui" ? `<p class="pista">Una pose distinta en cada vuelta, desde un ángulo al azar. Arrastrá para girarlo.</p>
        ${posesMias().length ? `<label class="chk"><input type="checkbox" id="cMias" ${soloMias ? "checked" : ""}><span>Solo mis poses (${posesMias().length})</span></label>` : ""}
        <button class="chico" data-ir="#/h/maniqui">Ver y posar el maniquí</button>`
        : `<p class="pista">Mirá algo real y cambiá de objeto o de ángulo en cada pose.</p>`}
        <details class="mas-refs"><summary>Buscar referencias</summary><h2>Bases de poses</h2><div class="lista-ej">${listaLinks(BASES_POSES)}</div><h2>Bancos de fotos</h2><div class="lista-ej">${listaLinks(BANCOS_FOTOS)}</div></details>
        <label class="chk"><input type="checkbox" id="cSon" ${sonido ? "checked" : ""}><span>Sonido al cambiar</span></label>
        <button class="btn principal ancho grande" id="cEmpezar">Empezar</button>
      </div></section>`;
    $$("[data-t]").forEach((b) => b.onclick = () => { tiempo = +b.dataset.t; config(); });
    $$("[data-n]").forEach((b) => b.onclick = () => { cantidad = +b.dataset.n; config(); });
    $("#cMias")?.addEventListener("change", (ev) => { soloMias = ev.target.checked; localStorage.setItem("crono-mias", soloMias ? "si" : "no"); });
    $$("[data-m]").forEach((b) => b.onclick = () => { mirar = b.dataset.m; localStorage.setItem("crono-mirar", mirar); config(); });
    $("#cFotos")?.addEventListener("click", async () => { const fs = await elegirImagen({ varias: true }); if (!fs.length) return; estado.cronoFotos.forEach((u) => URL.revokeObjectURL(u)); estado.cronoFotos = fs.map((f) => URL.createObjectURL(f)); config(); });
    $("#cQuitar")?.addEventListener("click", () => { estado.cronoFotos.forEach((u) => URL.revokeObjectURL(u)); estado.cronoFotos = []; config(); });
    $("#cSon").onchange = (ev) => { sonido = ev.target.checked; localStorage.setItem("crono-sonido", sonido ? "si" : "no"); };
    $("#cEmpezar").onclick = correr;
  };
  let audio;
  const pip = (f = 880, d = 0.18) => { if (!sonido) return; try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0.18, audio.currentTime); g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + d); o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + d); } catch {} };
  const correr = async () => {
    let pose = 0, fin = 0, resto = tiempo * 1000, pausa = false, lock = null;
    const fotos = mirar === "fotos" ? [...estado.cronoFotos].sort(() => Math.random() - 0.5) : [];
    const poses = (soloMias && posesMias().length ? posesMias() : todasLasPoses()).sort(() => Math.random() - 0.5);
    let giro = 0, alto = 8, cv = null, poseAct = null;
    const pintar = () => cv && dibujarManiqui(cv, poseAct, giro, alto);
    try { lock = await navigator.wakeLock?.request("screen"); } catch {}
    app.innerHTML = `<section class="pantalla crono">
      <div class="crono-ref" id="cRef"></div>
      <div class="crono-pie"><svg viewBox="0 0 100 100" class="anillo"><circle cx="50" cy="50" r="44" class="fondo"/><circle cx="50" cy="50" r="44" class="avance" id="cAn" pathLength="100"/></svg><div class="crono-num"><b id="cT"></b><small id="cP"></small></div>
      <div class="crono-bot"><button class="ico grande" id="cPau">❚❚</button><button class="ico grande" id="cSig">⏭</button><button class="ico grande" id="cFin">✕</button></div></div></section>`;
    const ref = $("#cRef");
    const mostrarPose = () => {
      if (mirar === "maniqui") {
        const base = poses[pose % poses.length];
        poseAct = Math.random() < 0.5 ? espejar(base) : base;
        giro = Math.round(Math.random() * 360); alto = 4 + Math.round(Math.random() * 22);
        ref.innerHTML = `<canvas class="maniqui" id="cMan" aria-label="${esc(base.nombre)}"></canvas>`;
        cv = $("#cMan"); requestAnimationFrame(pintar);
        let x0 = null, y0 = 0;
        cv.onpointerdown = (ev) => { x0 = ev.clientX; y0 = ev.clientY; cv.setPointerCapture(ev.pointerId); };
        cv.onpointermove = (ev) => { if (x0 === null) return; giro += (ev.clientX - x0) * 0.6; alto = Math.max(-30, Math.min(60, alto + (ev.clientY - y0) * 0.3)); x0 = ev.clientX; y0 = ev.clientY; pintar(); };
        cv.onpointerup = cv.onpointercancel = () => { x0 = null; };
      } else ref.innerHTML = fotos.length ? `<img src="${fotos[pose % fotos.length]}" alt="">` : serie.length ? `<div class="crono-grande">Vuelta ${pose + 1}</div><p>${pose ? "El mismo objeto, más rápido" : "Mirá algo real"}</p>` : `<div class="crono-grande">Pose ${pose + 1}</div><p>${pose ? "Cambiá de objeto o de ángulo" : "Mirá algo real"}</p>`;
      if (serie.length) tiempo = serie[pose];
      $("#cP").textContent = `${pose + 1} de ${cantidad}`; resto = tiempo * 1000; fin = performance.now() + resto;
    };
    const terminar = () => {
      clearInterval(iv); lock?.release?.().catch(() => {});
      app.innerHTML = `<section class="pantalla">${barra("Cronómetro", volverDe(q))}<div class="contenido centrado"><div class="listo">✓</div><h2>Listo: ${pose} ${serie.length ? (pose === 1 ? "vuelta" : "vueltas") : pose === 1 ? "pose" : "poses"}</h2>
        ${ej ? `<button class="btn principal ancho" data-ir="#/ej/${ej}">Subir mis dibujos</button>` : ""}<button class="btn ancho" id="cOtra">Otra vez</button></div></section>`;
      $("#cOtra").onclick = config;
    };
    const siguiente = () => { pose++; if (pose >= cantidad) { pip(660, 0.5); terminar(); return; } pip(); mostrarPose(); };
    const tic = () => {
      if (pausa) return;
      const r = Math.max(0, fin - performance.now()), s = Math.ceil(r / 1000);
      $("#cT").textContent = s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : String(s);
      $("#cAn").style.strokeDashoffset = String(100 - (r / (tiempo * 1000)) * 100);
      if (r <= 0) siguiente();
    };
    $("#cPau").onclick = (ev) => { pausa = !pausa; if (pausa) resto = fin - performance.now(); else fin = performance.now() + resto; ev.target.textContent = pausa ? "▶" : "❚❚"; };
    $("#cSig").onclick = siguiente;
    $("#cFin").onclick = () => { pose = Math.max(pose, 0); terminar(); };
    mostrarPose(); const iv = setInterval(tic, 100); tic();
    const alCambiar = () => pintar(); window.addEventListener("resize", alCambiar);
    alSalirDe(() => { clearInterval(iv); lock?.release?.().catch(() => {}); window.removeEventListener("resize", alCambiar); });
  };
  config();
}

// Girar formas
// Maniquí 3D: ver, posar y guardar poses
const MIAS = "maniqui-mias";
const posesMias = () => { try { return JSON.parse(localStorage.getItem(MIAS) || "[]"); } catch { return []; } };
const guardarMias = (l) => localStorage.setItem(MIAS, JSON.stringify(l));
const todasLasPoses = () => [...POSES, ...posesMias().map((p) => ({ ...p, mia: true }))];
const BASES_POSES = [
  ["Line of Action", "https://line-of-action.com/", "Fotos de poses con cronómetro"],
  ["PoseMyArt", "https://posemy.art/", "Maniquí 3D para posar en el navegador"],
  ["Posemaniacs", "https://www.posemaniacs.com/tools/thirtyseconds", "Poses 3D de 30 segundos"],
  ["SketchDaily", "https://www.sketchdaily.net/", "Poses, manos y caras con tiempo"],
];
const BANCOS_FOTOS = [
  ["Unsplash", "https://unsplash.com/", "Fotos gratis de todo tipo"],
  ["Pexels", "https://www.pexels.com/", "Fotos y videos gratis"],
  ["Pixabay", "https://pixabay.com/", "Fotos gratis"],
  ["Wikimedia Commons", "https://commons.wikimedia.org/", "Fotos y obras de dominio público"],
];
const listaLinks = (l) => l.map(([n, u, d]) => `<a class="fila-ej" href="${u}" target="_blank" rel="noopener"><div><b>${esc(n)}</b><small>${esc(d)}</small></div><i>↗</i></a>`).join("");

function hManiqui(q) {
  let lista = todasLasPoses(), i = Math.min(+q.get("p") || 0, lista.length - 1), giro = 30, alto = 8, espejo = false;
  let posando = false, sel = "hombroD", edit = null, pasos = [], rehacer = [], borrada = null, pant = {};
  const actual = () => (edit || (espejo ? espejar(lista[i]) : lista[i]));
  app.innerHTML = `<section class="pantalla">${barra("Maniquí 3D", volverDe(q))}
    <div class="contenido maniqui-pant"><p class="sub" id="mNom"></p>
      <canvas class="maniqui" id="mCv" aria-label="Maniquí"></canvas>
      <p class="pista" id="mPista"></p>
      <div id="mCtl"></div>
      <details class="mas-refs"><summary>Más referencias</summary>
        <h2>Bases de poses</h2><div class="lista-ej">${listaLinks(BASES_POSES)}</div>
        <h2>Bancos de fotos</h2><div class="lista-ej">${listaLinks(BANCOS_FOTOS)}</div>
        <p class="pista">Se abren en el navegador. Usalas para mirar, no para calcar.</p>
      </details>
    </div></section>`;
  const cv = $("#mCv");
  const pintar = () => { pant = dibujarManiqui(cv, actual(), giro, alto, {}, posando ? sel : null) || {}; };
  const nombre = () => { const p = lista[i]; $("#mNom").textContent = posando ? (edit.nombre ? "Posando · " + edit.nombre : "Pose nueva") : `${i + 1} de ${lista.length} · ${p.nombre}${p.mia ? " · tuya" : ""}`; };
  const slider = (id, txt, v, min, max) => `<label class="desliz"><span>${txt}</span><input type="range" id="${id}" min="${min}" max="${max}" value="${Math.round(v)}"><b id="${id}v">${Math.round(v)}°</b></label>`;
  const ctlVer = () => {
    const p = lista[i];
    $("#mPista").textContent = "Arrastrá para girarlo. Dibujalo desde un ángulo, después girá y dibujalo otra vez.";
    $("#mCtl").innerHTML = `<div class="fila centrada"><button class="ico" id="mAnt" aria-label="Pose anterior">◀</button><button class="chico" id="mAzar">Otra al azar</button><button class="chico ${espejo ? "activo" : ""}" id="mEsp">Del otro lado</button><button class="ico" id="mSig" aria-label="Pose siguiente">▶</button></div>
      <div class="fila centrada"><button class="btn" id="mPosar">${p.mia ? "✎ Cambiar esta pose" : "✎ Posar desde esta"}</button><button class="btn" id="mNueva">+ Pose nueva</button>${p.mia ? `<button class="chico peligro" id="mBorrar">Borrar</button>` : ""}</div>
      ${borrada ? `<div class="aviso-linea">Borraste "${esc(borrada.pose.nombre)}". <button class="chico" id="mDesBorrar">Deshacer</button></div>` : ""}`;
    $("#mAnt").onclick = () => { i = (i - 1 + lista.length) % lista.length; borrada = null; mostrar(); };
    $("#mSig").onclick = () => { i = (i + 1) % lista.length; borrada = null; mostrar(); };
    $("#mAzar").onclick = () => { let n; do n = Math.floor(Math.random() * lista.length); while (n === i && lista.length > 1); i = n; giro = Math.round(Math.random() * 360); alto = 4 + Math.round(Math.random() * 22); borrada = null; mostrar(); };
    $("#mEsp").onclick = () => { espejo = !espejo; mostrar(); };
    $("#mPosar").onclick = () => empezarPose(copiarPose(actual()), p.mia ? p.id : null);
    $("#mNueva").onclick = () => empezarPose({ nombre: "" }, null);
    $("#mBorrar")?.addEventListener("click", () => { const mias = posesMias(), k = mias.findIndex((m) => m.id === p.id); if (k < 0) return; borrada = { pose: mias[k], k }; mias.splice(k, 1); guardarMias(mias); lista = todasLasPoses(); i = Math.min(i, lista.length - 1); mostrar(); });
    $("#mDesBorrar")?.addEventListener("click", () => { const mias = posesMias(); mias.splice(borrada.k, 0, borrada.pose); guardarMias(mias); lista = todasLasPoses(); i = lista.findIndex((x) => x.id === borrada.pose.id); borrada = null; mostrar(); });
  };
  let idEdit = null;
  const empezarPose = (p, id) => { edit = p; idEdit = id; delete edit.mia; posando = true; pasos = []; rehacer = []; borrada = null; mostrar(); };
  const ctlPosar = () => {
    const r = edit[sel] || [0, 0, 0], nom = ARTICULACIONES.find((a) => a[0] === sel)[1];
    $("#mPista").textContent = "Tocá una articulación del maniquí o elegila abajo. Arrastrá en vacío para girarlo.";
    $("#mCtl").innerHTML = `<div class="fila partes">${ARTICULACIONES.map(([k, t]) => `<button class="chico ${k === sel ? "activo" : ""}" data-art="${k}">${t}</button>`).join("")}</div>
      <h2>${esc(nom)}</h2>
      ${slider("mX", "Adelante · atrás", r[0], -180, 180)}${slider("mY", "Girar", r[1], -180, 180)}${slider("mZ", "De costado", r[2], -180, 180)}
      ${sel === "cadera" ? `<label class="desliz"><span>Subir · bajar</span><input type="range" id="mAlt" min="-80" max="40" value="${Math.round((edit.altura || 0) * 100)}"><b></b></label>` : ""}
      <div class="fila"><button class="chico" id="mDes" ${pasos.length ? "" : "disabled"}>↶ Deshacer</button><button class="chico" id="mReh" ${rehacer.length ? "" : "disabled"}>↷ Rehacer</button><button class="chico" id="mCero">Enderezar ${esc(nom.toLowerCase())}</button></div>
      <label class="campo"><span>Nombre</span><input id="mNomb" maxlength="40" value="${esc(edit.nombre || "")}" placeholder="Mi pose"></label>
      <div class="fila"><button class="btn principal" id="mGuardar">${idEdit ? "Guardar cambios" : "Guardar pose"}</button>${idEdit ? `<button class="btn" id="mComoNueva">Guardar como nueva</button>` : ""}<button class="btn" id="mCancelar">Salir sin guardar</button></div>`;
    $$("[data-art]").forEach((b) => b.onclick = () => { sel = b.dataset.art; mostrar(); });
    let antes = null;
    const mover = (k, ev) => { if (!antes) antes = copiarPose(edit); const v = [...(edit[sel] || [0, 0, 0])]; v[k] = +ev.target.value; edit[sel] = v; $("#" + ev.target.id + "v").textContent = v[k] + "°"; pintar(); };
    const soltar = () => { if (antes) { pasos.push(antes); rehacer = []; antes = null; $("#mDes").disabled = false; $("#mReh").disabled = true; } };
    ["mX", "mY", "mZ"].forEach((id, k) => { const el = $("#" + id); el.oninput = (ev) => mover(k, ev); el.onchange = soltar; });
    $("#mAlt")?.addEventListener("input", (ev) => { if (!antes) antes = copiarPose(edit); edit.altura = +ev.target.value / 100; pintar(); });
    $("#mAlt")?.addEventListener("change", soltar);
    $("#mDes").onclick = () => { rehacer.push(copiarPose(edit)); edit = pasos.pop(); mostrar(); };
    $("#mReh").onclick = () => { pasos.push(copiarPose(edit)); edit = rehacer.pop(); mostrar(); };
    $("#mCero").onclick = () => { pasos.push(copiarPose(edit)); rehacer = []; delete edit[sel]; if (sel === "cadera") delete edit.altura; mostrar(); };
    $("#mNomb").oninput = (ev) => { edit.nombre = ev.target.value; nombre(); };
    const guardar = (comoNueva) => {
      const mias = posesMias(), n = (edit.nombre || "").trim() || `Mi pose ${mias.length + 1}`;
      const p = { ...copiarPose(edit), nombre: n };
      if (idEdit && !comoNueva) { p.id = idEdit; const k = mias.findIndex((m) => m.id === idEdit); if (k >= 0) mias[k] = p; else mias.push(p); }
      else { p.id = "m" + Date.now().toString(36); mias.push(p); }
      guardarMias(mias); lista = todasLasPoses(); i = lista.findIndex((x) => x.id === p.id); posando = false; edit = null; espejo = false; mostrar();
    };
    $("#mGuardar").onclick = () => guardar(false);
    $("#mComoNueva")?.addEventListener("click", () => guardar(true));
    $("#mCancelar").onclick = () => { posando = false; edit = null; mostrar(); };
  };
  const mostrar = () => { nombre(); (posando ? ctlPosar : ctlVer)(); pintar(); };
  let x0 = null, y0 = 0, movio = false;
  cv.onpointerdown = (ev) => { x0 = ev.clientX; y0 = ev.clientY; movio = false; cv.setPointerCapture(ev.pointerId); };
  cv.onpointermove = (ev) => { if (x0 === null) return; if (Math.abs(ev.clientX - x0) + Math.abs(ev.clientY - y0) > 2) movio = true; if (!movio) return; giro += (ev.clientX - x0) * 0.6; alto = Math.max(-30, Math.min(60, alto + (ev.clientY - y0) * 0.3)); x0 = ev.clientX; y0 = ev.clientY; pintar(); };
  cv.onpointerup = (ev) => {
    if (posando && !movio) { // tocar una articulación la elige
      const b = cv.getBoundingClientRect(), x = ev.clientX - b.left, y = ev.clientY - b.top;
      let mejor = null, dm = 28;
      for (const [k] of ARTICULACIONES) { const c = pant[k]; if (!c) continue; const d = Math.hypot(c.x - x, c.y - y); if (d < dm) { dm = d; mejor = k; } }
      if (mejor && mejor !== sel) { sel = mejor; mostrar(); }
    }
    x0 = null;
  };
  cv.onpointercancel = () => { x0 = null; };
  const alCambiar = () => pintar(); window.addEventListener("resize", alCambiar);
  alSalirDe(() => window.removeEventListener("resize", alCambiar));
  mostrar();
}

async function hGirar(q) {
  estado.girar ||= consignaNueva();
  let visto = false, gx = 0, gy = 0;
  const pintar = () => {
    const c = estado.girar;
    app.innerHTML = `<section class="pantalla">${barra("Girar formas", volverDe(q, "#/"))}
      <div class="contenido"><div class="consigna">${textoConsigna(c)}</div>
      ${visto ? `<div class="forma-cont"><canvas id="gCv"></canvas></div><p class="pista">Arrastrá para girarla. Lo punteado es lo que no se ve.</p>`
        : `<p class="pista">Dibujala en papel o en el lienzo, sin mirar ningún modelo. Después compará.</p><button class="btn ancho" data-ir="#/lienzo/girar">✎ Dibujar acá</button>`}
      <div class="dos"><button class="btn ${visto ? "" : "principal"}" id="gVer">${visto ? "Ocultar" : "Ver cómo es"}</button><button class="btn" id="gOtra">Otra forma</button></div>
      ${visto ? `<ul class="hecho">${ejercicio("girar").checks.map((t) => `<li>· ${esc(t)}</li>`).join("")}</ul><div class="dos"><button class="btn" data-ir="#/lienzo/girar">✎ Otra vez en el lienzo</button><button class="btn" data-ir="#/ej/girar">Guardar mi dibujo</button></div>` : ""}
      </div></section>`;
    $("#gVer").onclick = () => { visto = !visto; gx = gy = 0; pintar(); };
    $("#gOtra").onclick = () => { estado.girar = consignaNueva(estado.girar); visto = false; delete estado.borradores.girar; pintar(); };
    const cv = $("#gCv");
    if (cv) {
      const medir = () => { const r = cv.getBoundingClientRect(), d = window.devicePixelRatio || 1; cv.width = r.width * d; cv.height = r.height * d; dibujarForma(cv, c, gx, gy); };
      requestAnimationFrame(medir);
      let ini = null;
      cv.onpointerdown = (e) => { ini = [e.clientX, e.clientY, gx, gy]; cv.setPointerCapture(e.pointerId); };
      cv.onpointermove = (e) => { if (!ini) return; gx = ini[2] + (e.clientX - ini[0]) * 0.5; gy = ini[3] + (e.clientY - ini[1]) * 0.4; dibujarForma(cv, c, gx, gy); };
      cv.onpointerup = () => ini = null;
    }
  };
  pintar();
}

// Entrená el ojo
async function hOjo(q, juego) {
  if (!juego || !JUEGOS[juego]) {
    const fila = (id, j) => { const p = datos.puntajes(id), u = p.length ? p[p.length - 1].err : null, mejor = p.length ? Math.min(...p.map((x) => x.err)) : null, un = j.unidad ? " " + j.unidad : "";
      return `<button class="fila-ej" data-ir="#/h/ojo/${id}"><div><b>${j.nombre}</b><small>${u == null ? "Sin jugar" : `Última: ${u.toFixed(1)}${un} · mejor: ${mejor.toFixed(1)}${un}`}</small></div>${p.length > 1 ? `<span class="barritas">${p.slice(-8).map((x) => `<i style="height:${Math.max(8, 100 - Math.min(92, (x.err / (mejor || 1)) * 30))}%"></i>`).join("")}</span>` : ""}<i>›</i></button>`; };
    app.innerHTML = `<section class="pantalla">${barra("Juegos de precisión", volverDe(q, "#/"))}
      <div class="contenido"><p class="pista">${RONDAS} rondas por juego. El número es cuánto te alejaste: más bajo, mejor.</p>
      ${GRUPOS_JUEGOS.map(([g, t]) => `<h2>${t}</h2><div class="lista-ej">${Object.entries(JUEGOS).filter(([, j]) => j.grupo === g).map(([id, j]) => fila(id, j)).join("")}</div>`).join("")}
      <button class="btn ancho" data-ir="#/h/cortar">✂ Plantillas para cortar</button></div></section>`;
    return;
  }
  const j = JUEGOS[juego];
  app.innerHTML = `<section class="pantalla">${barra(j.nombre, "#/h/ojo")}
    <div class="ojo"><p class="consigna chica" id="oCon">${j.consigna}</p><div class="ojo-cont"><canvas id="oCv"></canvas></div>
    ${juego === "color" ? `<div class="barras-color">${[["h", "Tono", 360, 1], ["s", "Saturación", 100, 1], ["l", "Luz", 100, 1]].map(([k, t, mx]) => `<label class="rango">${t}<input type="range" id="oc${k}" min="0" max="${mx}" step="0.5"></label>`).join("")}</div>` : ""}
    <div class="ojo-pie"><span id="oRonda"></span><b id="oRes"></b><span class="espacio"></span>${j.listo ? `<button class="btn" id="oListo">Listo</button>` : ""}<button class="btn principal oculto" id="oSig">Siguiente</button></div></div></section>`;
  if (juego === "espaciado") { try { await document.fonts.load("600 100px Fraunces"); } catch {} }
  await new Promise(requestAnimationFrame);
  const partida = new Partida($("#oCv"), juego, {
    alRonda: (n) => { $("#oRonda").textContent = `${n} de ${RONDAS}`; $("#oRes").textContent = ""; $("#oSig").classList.add("oculto"); $("#oListo")?.classList.remove("oculto"); },
    alColor: (hsl) => { if (!$("#och")) return; $("#och").value = hsl[0]; $("#ocs").value = hsl[1] * 100; $("#ocl").value = hsl[2] * 100; },
    alResultado: (err) => { $("#oRes").textContent = juego === "color" ? `Diferencia: ${err.toFixed(1)}${err < 2.5 ? " · casi idéntico" : err < 6 ? " · muy cerca" : ""}` : `Te alejaste ${err.toFixed(1)} ${j.unidad}`; $("#oSig").classList.remove("oculto"); $("#oListo")?.classList.add("oculto"); },
    alTerminar: (prom) => {
      const antes = datos.puntajes(juego); datos.sumarPuntaje(juego, prom);
      const ult = antes[antes.length - 1];
      app.innerHTML = `<section class="pantalla">${barra(j.nombre, "#/h/ojo")}<div class="contenido centrado"><div class="listo">${prom.toFixed(1)}<small>${j.unidad || "de diferencia"}</small></div>
        <h2>Promedio de las ${RONDAS} rondas</h2>${ult ? `<p class="pista">La vez anterior: ${ult.err.toFixed(1)}${j.unidad ? " " + j.unidad : ""}${prom < ult.err ? " · ¡mejoraste!" : ""}</p>` : ""}
        <button class="btn principal ancho" id="oOtra">Otra vez</button><button class="btn ancho" data-ir="#/h/ojo">Otros juegos</button></div></section>`;
      $("#oOtra").onclick = () => mostrar();
    },
  });
  $("#oSig").onclick = () => partida.siguiente();
  if (juego === "color") { const leer = () => partida.setColor([+$("#och").value, +$("#ocs").value / 100, +$("#ocl").value / 100]); for (const k of "hsl") $("#oc" + k).oninput = leer; partida.op.alColor(partida.tuyo); }
  $("#oListo")?.addEventListener("click", () => partida.listo());
  alSalirDe(() => partida.cerrar());
}

// Mirar y ocultar
async function hMemoria(q) {
  const m = estado.memoria;
  const elegir = async (camara) => { const [f] = await elegirImagen({ camara }); if (!f) return; const blob = await datos.achicar(f, 1400); estado.memoria = { ref: blob, segundos: m?.segundos || 60 }; hMemoria(q); };
  if (!m) {
    app.innerHTML = `<section class="pantalla">${barra("Mirar y ocultar", volverDe(q, "#/"))}<div class="contenido">
      <p class="pista">Elegí una foto tuya o sacá una de algo de tu casa. La vas a mirar un rato y después se oculta.</p>
      <div class="dos"><button class="btn principal" id="mFoto">📷 Sacar foto</button><button class="btn" id="mSubir">Elegir de la galería</button></div></div></section>`;
    $("#mFoto").onclick = () => elegir(true); $("#mSubir").onclick = () => elegir(false);
    return;
  }
  const u = urlDe(m.ref);
  app.innerHTML = `<section class="pantalla">${barra("Mirar y ocultar", volverDe(q, "#/"))}<div class="contenido">
    <img class="vista" src="${u}" alt="" id="mVista">
    <h2>¿Cuánto mirás?</h2><div class="fila">${[30, 60, 120, 300].map((s) => `<button class="chico ${s === m.segundos ? "activo" : ""}" data-s="${s}">${s < 60 ? s + " s" : s / 60 + " min"}</button>`).join("")}</div>
    <p class="pista">Fijate en la forma general, las proporciones y dónde está la luz.</p>
    <button class="btn principal ancho grande" id="mEmpezar">Empezar a mirar</button><button class="link" id="mOtra">Usar otra foto</button></div></section>`;
  $$("[data-s]").forEach((b) => b.onclick = () => { m.segundos = +b.dataset.s; hMemoria(q); });
  $("#mOtra").onclick = () => { estado.memoria = null; hMemoria(q); };
  $("#mEmpezar").onclick = () => {
    app.innerHTML = `<section class="pantalla crono"><div class="crono-ref"><img src="${u}" alt=""></div><div class="crono-pie solo"><div class="crono-num"><b id="mT"></b><small>mirá con atención</small></div><button class="btn" id="mYa">Ya está</button></div></section>`;
    const fin = performance.now() + m.segundos * 1000;
    const ocultar = () => {
      clearInterval(iv);
      app.innerHTML = `<section class="pantalla">${barra("Mirar y ocultar", volverDe(q, "#/"))}<div class="contenido centrado"><div class="listo">◐</div><h2>Ahora dibujalo de memoria</h2>
        <p class="pista">Cuando termines, lo ves al lado de la foto.</p>
        <button class="btn principal ancho" data-ir="#/lienzo/memoria">✎ Dibujar acá</button><button class="btn ancho" id="mPapel">📷 Lo dibujé en papel: subir foto</button></div></section>`;
      $("#mPapel").onclick = async () => { const [f] = await elegirImagen(); if (!f) return; estado.pendiente = { ej: "memoria", blob: await datos.achicar(f), ref: m.ref }; ir("#/guardar"); };
    };
    const iv = setInterval(() => { const s = Math.ceil((fin - performance.now()) / 1000); if (s <= 0) return ocultar(); $("#mT").textContent = s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : s; }, 200);
    $("#mT").textContent = m.segundos >= 60 ? `${m.segundos / 60}:00` : m.segundos;
    $("#mYa").onclick = ocultar;
    alSalirDe(() => clearInterval(iv));
  };
}

// Ver en valores
async function hValores(q) {
  let modo = "3", desenfoque = 2;
  if (!estado.valores) {
    app.innerHTML = `<section class="pantalla">${barra("Ver en valores", volverDe(q, "#/"))}<div class="contenido">
      <p class="pista">Subí una foto tuya de algo con buena luz. La app la muestra en pocos valores, como si entrecerraras los ojos.</p>
      <div class="dos"><button class="btn principal" id="vFoto">📷 Sacar foto</button><button class="btn" id="vSubir">Elegir de la galería</button></div></div></section>`;
    const elegir = async (camara) => { const [f] = await elegirImagen({ camara }); if (!f) return; estado.valores = await datos.achicar(f, 1400); hValores(q); };
    $("#vFoto").onclick = () => elegir(true); $("#vSubir").onclick = () => elegir(false);
    return;
  }
  const img = await datos.cargarImagen(estado.valores); alSalirDe(() => URL.revokeObjectURL(img.src));
  app.innerHTML = `<section class="pantalla">${barra("Ver en valores", volverDe(q, "#/"))}<div class="contenido">
    <canvas id="vCv" class="vista"></canvas>
    <div class="fila">${[["orig", "Original"], ["gris", "Gris"], ["2", "2 valores"], ["3", "3 valores"], ["5", "5 valores"]].map(([k, t]) => `<button class="chico ${k === modo ? "activo" : ""}" data-m="${k}">${t}</button>`).join("")}</div>
    <label class="rango">Entrecerrar los ojos<input type="range" id="vBlur" min="0" max="12" step="1" value="${desenfoque}"></label>
    <p class="pista">Mirá dónde están las masas grandes de luz y de sombra. Después dibujalo en esos valores mirando el objeto o la foto.</p>
    <div class="dos"><button class="btn" data-ir="#/lienzo/valores">✎ Dibujar acá</button><button class="btn" data-ir="#/ej/valores">Guardar mi dibujo</button></div>
    <button class="link" id="vOtra">Usar otra foto</button></div></section>`;
  const cv = $("#vCv"), x = cv.getContext("2d", { willReadFrequently: true });
  const k = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight));
  cv.width = Math.round(img.naturalWidth * k); cv.height = Math.round(img.naturalHeight * k);
  const TONOS = { 2: [70, 238], 3: [62, 150, 240], 5: [47, 100, 158, 210, 248] };
  const procesar = () => {
    x.filter = desenfoque && modo !== "orig" ? `blur(${desenfoque * cv.width / 600}px)` : "none";
    x.drawImage(img, 0, 0, cv.width, cv.height); x.filter = "none";
    if (modo === "orig") return;
    const d = x.getImageData(0, 0, cv.width, cv.height), p = d.data, n = +modo;
    for (let i = 0; i < p.length; i += 4) {
      const l = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2];
      const v = modo === "gris" ? l : TONOS[n][Math.min(n - 1, Math.floor((l / 256) * n))];
      p[i] = p[i + 1] = p[i + 2] = v;
    }
    x.putImageData(d, 0, 0);
  };
  $$("[data-m]").forEach((b) => b.onclick = () => { modo = b.dataset.m; $$("[data-m]").forEach((y) => y.classList.toggle("activo", y === b)); procesar(); });
  $("#vBlur").oninput = (e) => { desenfoque = +e.target.value; procesar(); };
  $("#vOtra").onclick = () => { estado.valores = null; hValores(q); };
  procesar();
}

// Rueda de la luz
async function hLuz(q) {
  const LUCES = [["#FFB347", "Sol de la tarde"], ["#FFD9A0", "Lámpara cálida"], ["#DDE6F0", "Día nublado"], ["#9FB4F0", "Luz de luna"]];
  const OBJ = [["#C8362E", "Manzana"], ["#E8C930", "Limón"], ["#4E8A3E", "Planta"], ["#6FA8D6", "Taza celeste"]];
  let luz = localStorage.getItem("luz-luz") || LUCES[0][0], obj = localStorage.getItem("luz-obj") || OBJ[0][0];
  const pintar = () => {
    localStorage.setItem("luz-luz", luz); localStorage.setItem("luz-obj", obj);
    const c = coloresConLuz(luz, obj);
    const sw = (col, t) => `<div class="muestra-color"><i style="background:${col}"></i><b>${t}</b><small>${col}</small></div>`;
    app.innerHTML = `<section class="pantalla">${barra("Rueda de la luz", volverDe(q, "#/"))}<div class="contenido">
      <h2>Color de la luz</h2><div class="fila">${LUCES.map(([h, t]) => `<button class="chico punto ${h === luz ? "activo" : ""}" data-l="${h}"><i style="background:${h}"></i>${t}</button>`).join("")}<label class="chico punto">Otra<input type="color" id="lzL" value="${luz}"></label></div>
      <h2>Color del objeto</h2><div class="fila">${OBJ.map(([h, t]) => `<button class="chico punto ${h === obj ? "activo" : ""}" data-o="${h}"><i style="background:${h}"></i>${t}</button>`).join("")}<label class="chico punto">Otro<input type="color" id="lzO" value="${obj}"></label></div>
      <div class="par esferas"><figure>${esferaSVG(c, "a")}<figcaption><b>Sin negro</b></figcaption></figure><figure>${esferaSVG(c, "b", true)}<figcaption>Con negro</figcaption></figure></div>
      <p class="consigna chica">Con esta luz, la sombra va hacia el <b>${c.nombreComp}</b>.</p>
      <div class="muestras">${sw(c.complementario, "Complementario de la luz")}${sw(c.iluminado, "Luz")}${sw(c.medio, "Medio tono")}${sw(c.sombra, "Sombra")}${sw(c.reflejo, "Luz reflejada")}${sw(c.proyectada, "Sombra proyectada")}</div>
      <button class="btn ancho" data-ir="#/lienzo/luz-color?paleta=${[c.iluminado, c.medio, c.sombra, c.reflejo, c.proyectada].map((x) => x.slice(1)).join(",")}">✎ Probar estos colores</button></div></section>`;
    $$("[data-l]").forEach((b) => b.onclick = () => { luz = b.dataset.l; pintar(); });
    $$("[data-o]").forEach((b) => b.onclick = () => { obj = b.dataset.o; pintar(); });
    $("#lzL").onchange = (e) => { luz = e.target.value; pintar(); };
    $("#lzO").onchange = (e) => { obj = e.target.value; pintar(); };
  };
  pintar();
}

// Paleta de un color
async function hPaleta(q) {
  const BASES = ["#9A72B5", "#E07A5F", "#81B29A", "#3D5A80", "#E0A030"];
  let base = localStorage.getItem("paleta-base") || BASES[0];
  const pintar = () => {
    localStorage.setItem("paleta-base", base);
    const p = paletaDe(base), todos = [...p.claros, p.base, ...p.oscuros];
    const fila = (t, cs) => `<h2>${t}</h2><div class="muestras fila-col">${cs.map((c) => `<button class="pastilla" data-c="${c}" style="background:${c}"><small>${c}</small></button>`).join("")}</div>`;
    app.innerHTML = `<section class="pantalla">${barra("Paleta de un color", volverDe(q, "#/"))}<div class="contenido">
      <div class="fila">${BASES.map((h) => `<button class="color grande-c ${h === base ? "activo" : ""}" data-b="${h}" style="background:${h}"></button>`).join("")}<label class="color grande-c mas">+<input type="color" id="pOtro" value="${base}"></label></div>
      ${fila("Más claros", p.claros)}${fila("El color", [p.base])}${fila("Más oscuros", p.oscuros)}${fila("Apagados", p.apagados)}
      <p class="pista">Tocá un color para copiar su código.</p>
      <button class="btn principal ancho" data-ir="#/lienzo/paleta?paleta=${[...todos, ...p.apagados].map((x) => x.slice(1)).join(",")}">✎ Dibujar con esta paleta</button></div></section>`;
    $$("[data-b]").forEach((b) => b.onclick = () => { base = b.dataset.b; pintar(); });
    $("#pOtro").onchange = (e) => { base = e.target.value; pintar(); };
    $$(".pastilla").forEach((b) => b.onclick = async () => { try { await navigator.clipboard.writeText(b.dataset.c); aviso(`Copiado ${b.dataset.c}`); } catch { aviso(b.dataset.c); } });
  };
  pintar();
}

// Plantillas para cortar
async function hCortar(q) {
  let tipo = q.get("tipo") || (q.get("ej") === "cuter" ? "cuter" : localStorage.getItem("cortar-tipo") || "tijera");
  let nivel = +(localStorage.getItem("cortar-nivel-" + tipo) || 1);
  const pintar = () => {
    localStorage.setItem("cortar-tipo", tipo);
    const ps = PLANTILLAS[tipo], p = ps.find((x) => x.nivel === nivel) || ps[0];
    app.innerHTML = `<section class="pantalla">${barra("Plantillas para cortar", volverDe(q, "#/"))}<div class="contenido">
      <div class="dos pestanas"><button class="btn ${tipo === "tijera" ? "principal" : ""}" data-tipo="tijera">✂ Tijera</button><button class="btn ${tipo === "cuter" ? "principal" : ""}" data-tipo="cuter">▱ Cúter</button></div>
      <div class="niveles">${ps.map((x) => `<button class="nivel ${x.nivel === nivel ? "activo" : ""}" data-n="${x.nivel}">${vistaSVG(tipo, x, false)}<b>Nivel ${x.nivel}</b><small>${x.titulo}</small></button>`).join("")}</div>
      <p class="sub"><b>Nivel ${p.nivel} · ${p.titulo}.</b> ${p.nota}</p>
      <label class="chk"><input type="checkbox" id="cCmyk" ${localStorage.getItem("cortar-cmyk") === "1" ? "checked" : ""}><span>Colores en CMYK (para imprenta)</span></label>
      <div class="dos"><button class="btn principal" id="cPdf">Bajar PDF del nivel ${p.nivel}</button><button class="btn" id="cTodos">Bajar los 4 niveles</button></div>
      <p class="pista">Imprimilo en A4, al tamaño real (100 %).</p>
      <h2>${tipo === "tijera" ? "Postura" : "Seguridad y postura"}</h2>
      <ul class="consejos">${CONSEJOS[tipo].map((c) => `<li>${esc(c)}</li>`).join("")}</ul>
      <button class="btn ancho" data-ir="#/ej/${tipo}">Guardar cómo me fue</button></div></section>`;
    $$("[data-tipo]").forEach((b) => b.onclick = () => { tipo = b.dataset.tipo; nivel = +(localStorage.getItem("cortar-nivel-" + tipo) || 1); pintar(); });
    $$("[data-n]").forEach((b) => b.onclick = () => { nivel = +b.dataset.n; localStorage.setItem("cortar-nivel-" + tipo, nivel); pintar(); });
    const bajar = async (niveles, nombre, btn) => { btn.disabled = true; try { await guardarArchivo(await armarPDF(tipo, niveles, { cmyk: $("#cCmyk").checked }), nombre); } catch (e) { aviso(e.message || "No pude armar el PDF"); } btn.disabled = false; };
    $("#cCmyk").onchange = (e) => localStorage.setItem("cortar-cmyk", e.target.checked ? "1" : "0");
    $("#cPdf").onclick = (e) => bajar([p.nivel], `cortar-${tipo}-nivel-${p.nivel}.pdf`, e.target);
    $("#cTodos").onclick = (e) => bajar([1, 2, 3, 4], `cortar-${tipo}-niveles-1-a-4.pdf`, e.target);
  };
  pintar();
}

const HERR_PANTALLAS = { cortar: hCortar, cronometro: hCronometro, maniqui: hManiqui, girar: hGirar, ojo: hOjo, memoria: hMemoria, valores: hValores, luz: hLuz, paleta: hPaleta };

/* ---------- arranque ---------- */
if (!NATIVO && "serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
if (window.APP_BUILD) document.documentElement.dataset.build = window.APP_BUILD;
mostrar();
