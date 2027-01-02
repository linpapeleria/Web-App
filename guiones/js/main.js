// Guiones Todo en Uno · escribí los guiones de tus videos, guardalos y sumales su checklist.
import * as D from "./datos.js";
import { I } from "./iconos.js";

const app = document.getElementById("app");
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const html = (s) => { const t = document.createElement("template"); t.innerHTML = s.trim(); return t.content.firstElementChild; };
const sinTildes = (t) => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const DIAS_PAPELERA = 30;

let datos = D.cargar();
D.pedirQueDure();
// Lo que pasó hace más de 30 días en la papelera se va solo.
// Y un guion que quedó vacío (se cerró la app recién creado) no se guarda.
datos.guiones = datos.guiones.filter((g) => (!g.borrado || Date.now() - g.borrado < DIAS_PAPELERA * 864e5) && (g.titulo.trim() || g.texto.trim() || g.etiqueta.trim() || g.items.length));

/* ---------- guardar ---------- */
let tGuardar;
function guardarYa() {
  clearTimeout(tGuardar);
  if (!D.guardar(datos)) avisar("No queda lugar para guardar. Bajá una copia desde el menú.");
}
function guardarLuego() { clearTimeout(tGuardar); tGuardar = setTimeout(guardarYa, 300); }
addEventListener("pagehide", guardarYa);
document.addEventListener("visibilitychange", () => { if (document.hidden) guardarYa(); });

/* ---------- deshacer ---------- */
const historial = [];
function foto() { guardarYa(); return JSON.stringify(datos); }
function recordar(f) { historial.push(f); if (historial.length > 50) historial.shift(); }
/** Cambio que se puede deshacer: guarda cómo estaba, aplica, guarda y vuelve a dibujar. */
function cambio(texto, fn) {
  recordar(foto());
  fn();
  guardarYa();
  redibujar();
  if (texto) avisar(texto, { texto: "Deshacer", hacer: deshacer });
}
function deshacer() {
  const f = historial.pop();
  if (!f) return avisar("No hay nada para deshacer");
  datos = JSON.parse(f);
  guardarYa();
  redibujar();
  avisar("Deshecho");
}
document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "z") {
    const t = e.target;
    if (t.matches?.("textarea, input:not([type=checkbox])")) return; // el texto usa el deshacer propio
    e.preventDefault(); deshacer();
  }
});

/* ---------- avisos y ventanas ---------- */
const aviso = document.getElementById("aviso");
let tAviso;
function avisar(texto, accion) {
  clearTimeout(tAviso);
  aviso.innerHTML = "";
  aviso.append(document.createTextNode(texto));
  if (accion) {
    const b = html(`<button class="aviso-btn">${esc(accion.texto)}</button>`);
    b.onclick = () => { clearTimeout(tAviso); aviso.classList.add("oculto"); accion.hacer(); };
    aviso.append(b);
  }
  aviso.classList.remove("oculto");
  tAviso = setTimeout(() => aviso.classList.add("oculto"), accion ? 6000 : 2600);
}
const velo = document.getElementById("velo"), ventana = document.getElementById("ventana");
function abrirVentana(contenido) { ventana.innerHTML = ""; ventana.append(contenido); velo.classList.remove("oculto"); }
function cerrarVentana() { velo.classList.add("oculto"); ventana.innerHTML = ""; }
velo.addEventListener("click", (e) => { if (e.target === velo) cerrarVentana(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !velo.classList.contains("oculto")) cerrarVentana(); });

/** Menú de opciones: [{ icono, texto, hacer, peligro }] */
function menu(titulo, opciones) {
  const v = html(`<div><h2>${esc(titulo)}</h2><div class="opciones"></div></div>`);
  const box = v.querySelector(".opciones");
  for (const o of opciones.filter(Boolean)) {
    const b = html(`<button class="opcion${o.peligro ? " peligro" : ""}">${I[o.icono] || ""}<span>${esc(o.texto)}</span>${o.extra ? `<small>${esc(o.extra)}</small>` : ""}</button>`);
    b.onclick = () => { cerrarVentana(); o.hacer(); };
    box.append(b);
  }
  abrirVentana(v);
}

async function copiar(texto, listo = "Copiado") {
  try { await navigator.clipboard.writeText(texto); avisar(listo); }
  catch {
    const ta = html("<textarea></textarea>"); ta.value = texto; document.body.append(ta); ta.select();
    const ok = document.execCommand("copy"); ta.remove();
    avisar(ok ? listo : "No se pudo copiar");
  }
}
// En la app del celu (Capacitor) los archivos se guardan o se mandan con "Compartir".
const NATIVO = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
const plug = (n) => window.Capacitor?.Plugins?.[n];
async function bajarArchivo(texto, nombre, tipo = "text/plain") {
  if (NATIVO && plug("Filesystem") && plug("Share")) {
    try {
      await plug("Filesystem").writeFile({ path: nombre, data: texto, directory: "CACHE", encoding: "utf8" });
      const { uri } = await plug("Filesystem").getUri({ path: nombre, directory: "CACHE" });
      await plug("Share").share({ title: nombre, files: [uri], dialogTitle: "Guardar o enviar" });
      return true;
    } catch (e) { if (/cancel/i.test(String(e?.message))) return false; avisar("No se pudo guardar"); return false; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([texto], { type: tipo + ";charset=utf-8" }));
  a.download = nombre; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return true;
}
const puedeCompartir = () => (NATIVO && plug("Share")) || navigator.share;
function compartir(titulo, texto) {
  if (NATIVO && plug("Share")) return plug("Share").share({ title: titulo, text: texto, dialogTitle: "Compartir" }).catch(() => {});
  return navigator.share({ title: titulo, text: texto }).catch(() => {});
}
const nombreArchivo = (t) => (t || "guion").replace(/[\\/:*?"<>|]+/g, "").trim().slice(0, 60) || "guion";

function hace(t) {
  const d = new Date(t), hoy = new Date();
  const mismoDia = (a, b) => a.toDateString() === b.toDateString();
  if (mismoDia(d, hoy)) return d.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });
  const ayer = new Date(hoy); ayer.setDate(hoy.getDate() - 1);
  if (mismoDia(d, ayer)) return "ayer";
  return d.toLocaleDateString("es-AR", { day: "numeric", month: "short", ...(d.getFullYear() !== hoy.getFullYear() ? { year: "numeric" } : {}) });
}

/* ---------- navegación (el botón Atrás del celu vuelve a la pantalla anterior) ---------- */
const pila = [{ n: "inicio" }];
let alSalir = null;
function mostrar(p, redibujo = false) {
  alSalir?.(redibujo); alSalir = null; cerrarVentana();
  const vistas = { inicio: pantallaInicio, guion: pantallaGuion, checklists: pantallaChecklists, checklist: pantallaChecklist, papelera: pantallaPapelera };
  (vistas[p.n] || pantallaInicio)(p);
}
function ir(p) { pila.push(p); history.pushState({ n: pila.length }, ""); mostrar(p); }
function volver() { if (pila.length > 1) history.back(); else mostrar(pila[0]); }
addEventListener("popstate", () => {
  if (!velo.classList.contains("oculto")) { cerrarVentana(); history.pushState({ n: pila.length }, ""); return; }
  if (pila.length > 1) pila.pop();
  mostrar(pila[pila.length - 1]);
});
function redibujar() {
  const p = pila[pila.length - 1];
  const y = scrollY;
  mostrar(p, true);
  scrollTo(0, y);
}

/* ---------- etiquetas ---------- */
const vivos = () => datos.guiones.filter((g) => !g.borrado);
function etiquetas() {
  const m = new Map();
  for (const g of vivos()) { const e = g.etiqueta.trim(); if (e) m.set(sinTildes(e), m.get(sinTildes(e)) || e); }
  return [...m.values()].sort((a, b) => a.localeCompare(b, "es"));
}

/* =====================================================================
   INICIO
   ===================================================================== */
let filtro = { texto: "", etiqueta: "" };
function pantallaInicio() {
  const tags = etiquetas();
  if (filtro.etiqueta && !tags.some((t) => sinTildes(t) === sinTildes(filtro.etiqueta))) filtro.etiqueta = "";
  const v = html(`<div class="pant inicio">
    <header class="cab">
      <img src="icons/icono.svg" alt="">
      <h1>Guiones</h1>
      <span class="espacio"></span>
      <button class="ico" data-a="deshacer" title="Deshacer" ${historial.length ? "" : "disabled"}>${I.deshacer}</button>
      <button class="ico" data-a="menu" title="Más">${I.menu}</button>
    </header>
    <label class="caja">${I.buscar}<input type="search" placeholder="Buscar" value="${esc(filtro.texto)}"></label>
    ${tags.length ? `<div class="chips"><button class="chico ${filtro.etiqueta ? "" : "activo"}" data-e="">Todos</button>${tags.map((t) => `<button class="chico ${sinTildes(t) === sinTildes(filtro.etiqueta) ? "activo" : ""}" data-e="${esc(t)}">${esc(t)}</button>`).join("")}</div>` : ""}
    <div class="lista"></div>
    <button class="btn principal flotante" data-a="nuevo">${I.mas}Guion nuevo</button>
  </div>`);
  const lista = v.querySelector(".lista");
  const pintar = () => {
    const q = sinTildes(filtro.texto.trim());
    const gs = vivos()
      .filter((g) => !filtro.etiqueta || sinTildes(g.etiqueta.trim()) === sinTildes(filtro.etiqueta))
      .filter((g) => !q || sinTildes([g.titulo, g.etiqueta, g.texto, ...g.items.map((i) => i.t)].join(" ")).includes(q))
      .sort((a, b) => b.editado - a.editado);
    lista.innerHTML = "";
    if (!vivos().length) { lista.append(html(`<div class="vacio"><b>Todavía no hay guiones</b><span>Tocá Guion nuevo para empezar.</span></div>`)); return; }
    if (!gs.length) { lista.append(html(`<div class="vacio">No encontré nada.</div>`)); return; }
    for (const g of gs) lista.append(tarjeta(g));
  };
  v.querySelector("input[type=search]").oninput = (e) => { filtro.texto = e.target.value; pintar(); };
  v.querySelectorAll("[data-e]").forEach((b) => b.onclick = () => { filtro.etiqueta = b.dataset.e; redibujar(); });
  v.querySelector("[data-a=nuevo]").onclick = () => {
    const g = D.nuevoGuion();
    if (filtro.etiqueta) g.etiqueta = filtro.etiqueta;
    datos.guiones.push(g); guardarYa();
    ir({ n: "guion", id: g.id, nuevo: true });
  };
  v.querySelector("[data-a=deshacer]").onclick = deshacer;
  v.querySelector("[data-a=menu]").onclick = menuInicio;
  app.replaceChildren(v);
  pintar();
}

function tarjeta(g) {
  const { hechos, total } = D.avance(g.items);
  const primera = g.texto.trim().split("\n").find((l) => l.trim()) || "";
  const dur = D.duracion(g.texto, datos.ajustes.ppm);
  const t = html(`<button class="tarjeta">
    <b>${esc(g.titulo || "Sin título")}</b>
    ${primera ? `<span class="resumen">${esc(primera.slice(0, 160))}</span>` : ""}
    <span class="meta">
      ${g.etiqueta ? `<span class="etq">${esc(g.etiqueta)}</span>` : ""}
      ${total ? `<span class="${hechos === total ? "listo" : ""}">${I.check}${hechos}/${total}</span>` : ""}
      ${dur ? `<span>${I.reloj}${dur}</span>` : ""}
      <span class="espacio"></span><span>${hace(g.editado)}</span>
    </span>
  </button>`);
  t.onclick = () => ir({ n: "guion", id: g.id });
  return t;
}

function menuInicio() {
  const enPapelera = datos.guiones.filter((g) => g.borrado).length;
  const vel = { 130: "Lenta", 160: "Normal", 190: "Rápida" }[datos.ajustes.ppm] || "Normal";
  menu("Más", [
    { icono: "lista", texto: "Mis checklists", extra: String(datos.checklists.length || ""), hacer: () => ir({ n: "checklists" }) },
    { icono: "reloj", texto: "Velocidad de lectura", extra: vel, hacer: elegirVelocidad },
    { icono: "bajar", texto: "Guardar una copia", hacer: bajarCopia },
    { icono: "subir", texto: "Abrir una copia", hacer: abrirCopia },
    { icono: "papelera", texto: "Papelera", extra: enPapelera ? String(enPapelera) : "", hacer: () => ir({ n: "papelera" }) },
  ]);
}
function elegirVelocidad() {
  const op = (ppm, texto, sub) => ({ texto, extra: datos.ajustes.ppm === ppm ? "✓" : sub, hacer: () => { datos.ajustes.ppm = ppm; guardarYa(); redibujar(); } });
  menu("Velocidad de lectura", [op(130, "Lenta", "130 palabras por min"), op(160, "Normal", "160 palabras por min"), op(190, "Rápida", "190 palabras por min")]);
}
async function bajarCopia() {
  const f = new Date().toISOString().slice(0, 10);
  if (await bajarArchivo(JSON.stringify({ app: "guiones-todo-en-uno", version: 1, ...datos }, null, 1), `guiones-${f}.json`, "application/json") && !NATIVO) avisar("Copia guardada");
}
function abrirCopia() {
  const inp = html(`<input type="file" accept=".json,application/json" hidden>`);
  inp.onchange = async () => {
    const f = inp.files[0]; inp.remove(); if (!f) return;
    let c;
    try { c = JSON.parse(await f.text()); } catch { return avisar("Ese archivo no es una copia de Guiones"); }
    if (!c || !Array.isArray(c.guiones)) return avisar("Ese archivo no es una copia de Guiones");
    let nuevos = 0;
    cambio(null, () => {
      for (const g of c.guiones) {
        if (!g || !g.id) continue;
        const i = datos.guiones.findIndex((x) => x.id === g.id);
        const limpio = { ...D.nuevoGuion(), ...g, items: Array.isArray(g.items) ? g.items : [] };
        if (i < 0) { datos.guiones.push(limpio); nuevos++; }
        else if ((g.editado || 0) > datos.guiones[i].editado) { datos.guiones[i] = limpio; nuevos++; }
      }
      for (const k of c.checklists || []) if (k?.id && !datos.checklists.some((x) => x.id === k.id)) { datos.checklists.push({ ...k, items: k.items || [] }); nuevos++; }
    });
    avisar(nuevos ? `Listo: ${nuevos} cosas nuevas` : "Ya tenías todo lo de esa copia", nuevos ? { texto: "Deshacer", hacer: deshacer } : null);
  };
  document.body.append(inp); inp.click();
}

/* =====================================================================
   GUION
   ===================================================================== */
function pantallaGuion(p) {
  const g = datos.guiones.find((x) => x.id === p.id && !x.borrado);
  if (!g) { pila.length = 1; return pantallaInicio(); }
  const tocar = () => { g.editado = Date.now(); guardarLuego(); };
  const v = html(`<div class="pant guion">
    <div class="barra">
      <button class="ico" data-a="atras" title="Volver">${I.atras}</button>
      <span class="espacio"></span>
      <button class="ico" data-a="deshacer" title="Deshacer" ${historial.length ? "" : "disabled"}>${I.deshacer}</button>
      <button class="ico" data-a="copiar" title="Copiar el guion">${I.copiar}</button>
      <button class="ico" data-a="menu" title="Más">${I.menu}</button>
    </div>
    <textarea class="titulo" rows="1" placeholder="Título" maxlength="140"></textarea>
    <input class="etiqueta" list="etqs" placeholder="Etiqueta" maxlength="40">
    <datalist id="etqs">${etiquetas().map((t) => `<option value="${esc(t)}">`).join("")}</datalist>
    <textarea class="texto" placeholder="Escribí tu guion…"></textarea>
    <div class="cuenta"></div>
    <section class="ck-zona"></section>
  </div>`);
  const titulo = v.querySelector(".titulo"), etq = v.querySelector(".etiqueta"), texto = v.querySelector(".texto"), cuenta = v.querySelector(".cuenta");
  titulo.value = g.titulo; etq.value = g.etiqueta; texto.value = g.texto;
  const crecer = (ta) => { ta.style.height = "auto"; ta.style.height = ta.scrollHeight + "px"; };
  const contar = () => {
    const n = D.palabras(g.texto);
    cuenta.textContent = n ? `${n} ${n === 1 ? "palabra" : "palabras"} · ${D.duracion(g.texto, datos.ajustes.ppm)}` : "";
  };
  titulo.oninput = () => { titulo.value = titulo.value.replace(/\n/g, " "); g.titulo = titulo.value; crecer(titulo); tocar(); };
  titulo.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); texto.focus(); } };
  etq.oninput = () => { g.etiqueta = etq.value; tocar(); };
  texto.oninput = () => { g.texto = texto.value; crecer(texto); contar(); tocar(); };
  v.querySelector("[data-a=atras]").onclick = volver;
  v.querySelector("[data-a=deshacer]").onclick = deshacer;
  v.querySelector("[data-a=copiar]").onclick = () => g.texto.trim() ? copiar(g.texto.trim(), "Guion copiado") : avisar("El guion está vacío");
  v.querySelector("[data-a=menu]").onclick = () => menuGuion(g);
  v.querySelector(".ck-zona").append(checklist(g, { conTilde: true, alCambiar: tocar }));
  app.replaceChildren(v);
  crecer(titulo); crecer(texto); contar();
  if (p.nuevo && !g.titulo && !g.texto) { p.nuevo = false; titulo.focus(); }
  // Un guion nuevo que quedó vacío no se guarda.
  alSalir = (redibujo) => {
    guardarYa();
    if (redibujo) return;
    if (!g.titulo.trim() && !g.texto.trim() && !g.etiqueta.trim() && !g.items.length) {
      datos.guiones = datos.guiones.filter((x) => x.id !== g.id); guardarYa();
    }
  };
}

function menuGuion(g) {
  menu(g.titulo || "Guion", [
    { icono: "copiar", texto: "Copiar el guion", hacer: () => g.texto.trim() ? copiar(g.texto.trim(), "Guion copiado") : avisar("El guion está vacío") },
    g.items.length ? { icono: "copiar", texto: "Copiar con la checklist", hacer: () => copiar(D.comoTexto(g, true)) } : null,
    puedeCompartir() ? { icono: "compartir", texto: "Compartir", hacer: () => compartir(g.titulo || "Guion", D.comoTexto(g, false)) } : null,
    { icono: "bajar", texto: "Bajar como .txt", hacer: async () => { if (await bajarArchivo(D.comoTexto(g, true), nombreArchivo(g.titulo) + ".txt") && !NATIVO) avisar("Listo"); } },
    { icono: "duplicar", texto: "Duplicar", hacer: () => {
      const c = { ...structuredClone(g), id: D.uid(), titulo: g.titulo ? g.titulo + " (copia)" : "", creado: Date.now(), editado: Date.now() };
      c.items = c.items.map((i) => ({ ...i, id: D.uid() }));
      cambio("Guion duplicado", () => datos.guiones.push(c));
      pila[pila.length - 1] = { n: "guion", id: c.id }; redibujar();
    } },
    { icono: "papelera", texto: "Borrar", peligro: true, hacer: () => {
      recordar(foto());
      g.borrado = Date.now(); guardarYa();
      volver();
      avisar("Guion en la papelera", { texto: "Deshacer", hacer: deshacer });
    } },
  ]);
}

/* =====================================================================
   CHECKLIST (la misma pieza sirve en un guion y en Mis checklists)
   ===================================================================== */
function checklist(obj, { conTilde, alCambiar }) {
  const zona = html(`<div class="ck">
    <div class="ck-cab">
      <h2>Checklist</h2>
      <span class="ck-cuenta"></span>
      <span class="espacio"></span>
      <button class="chico" data-a="insertar">${I.mas}Insertar</button>
      <button class="ico" data-a="menu" title="Más">${I.menu}</button>
    </div>
    ${conTilde ? `<div class="ck-barra"><i></i></div>` : ""}
    <ul class="ck-lista"></ul>
    <div class="ck-sumar"><input placeholder="Agregar un punto" maxlength="300" enterkeyhint="enter"><button class="ico" title="Agregar">${I.mas}</button></div>
  </div>`);
  const lista = zona.querySelector(".ck-lista");
  const nuevo = zona.querySelector(".ck-sumar input");
  const progreso = () => {
    const { hechos, total } = D.avance(obj.items);
    zona.querySelector(".ck-cuenta").textContent = !total ? "" : conTilde ? `${hechos} de ${total}` : `${total} ${total === 1 ? "punto" : "puntos"}`;
    const barra = zona.querySelector(".ck-barra");
    if (barra) { barra.classList.toggle("oculto", !total); barra.firstElementChild.style.width = (total ? (hechos / total) * 100 : 0) + "%"; }
  };

  const fila = (it) => {
    const li = html(`<li class="${it.titulo ? "ck-titulo" : "ck-item"}${it.hecho ? " hecho" : ""}" data-id="${it.id}">
      <span class="asa" title="Arrastrá para mover">${I.asa}</span>
      ${!it.titulo && conTilde ? `<input type="checkbox" ${it.hecho ? "checked" : ""} aria-label="Hecho">` : ""}
      ${!it.titulo && !conTilde ? `<span class="punto"></span>` : ""}
      <input class="ck-t" value="${esc(it.t)}" maxlength="300" enterkeyhint="enter">
      <button class="x" title="Quitar">${I.x}</button>
    </li>`);
    const chk = li.querySelector("input[type=checkbox]"), txt = li.querySelector(".ck-t");
    if (chk) chk.onchange = () => { it.hecho = chk.checked; li.classList.toggle("hecho", it.hecho); progreso(); alCambiar(); };
    txt.oninput = () => { it.t = txt.value; alCambiar(); };
    txt.onblur = () => {
      if (!txt.value.trim() && obj.items.includes(it)) {
        obj.items.splice(obj.items.indexOf(it), 1); alCambiar(); guardarYa(); li.remove(); progreso();
      }
    };
    txt.onkeydown = (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        const otro = { id: D.uid(), t: "", hecho: false };
        obj.items.splice(obj.items.indexOf(it) + 1, 0, otro);
        const nli = fila(otro); li.after(nli); nli.querySelector(".ck-t").focus(); progreso();
      } else if (e.key === "Backspace" && !txt.value) {
        e.preventDefault();
        const antes = li.previousElementSibling?.querySelector(".ck-t");
        (antes || nuevo).focus();
      }
    };
    li.querySelector(".x").onclick = () => cambio(it.t.trim() ? "Punto quitado" : null, () => { obj.items.splice(obj.items.indexOf(it), 1); alCambiar(); });
    arrastrar(li, li.querySelector(".asa"));
    return li;
  };

  // Mover con el dedo o el mouse desde el asa.
  const arrastrar = (li, asa) => {
    asa.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      const antes = foto(), ordenAntes = obj.items.map((i) => i.id).join();
      asa.setPointerCapture(e.pointerId);
      li.classList.add("moviendo");
      const mover = (ev) => {
        const y = ev.clientY;
        const otros = [...lista.children].filter((x) => x !== li);
        let ref = null;
        for (const o of otros) { const r = o.getBoundingClientRect(); if (y < r.top + r.height / 2) { ref = o; break; } }
        if (ref !== li.nextElementSibling) lista.insertBefore(li, ref);
        if (y < 60) scrollBy(0, -12); else if (y > innerHeight - 60) scrollBy(0, 12);
      };
      const soltar = () => {
        asa.removeEventListener("pointermove", mover); asa.removeEventListener("pointerup", soltar); asa.removeEventListener("pointercancel", soltar);
        li.classList.remove("moviendo");
        const orden = [...lista.children].map((x) => x.dataset.id);
        if (orden.join() !== ordenAntes) {
          recordar(antes);
          obj.items.sort((a, b) => orden.indexOf(a.id) - orden.indexOf(b.id));
          alCambiar(); guardarYa();
          actualizarDeshacer();
        }
      };
      asa.addEventListener("pointermove", mover); asa.addEventListener("pointerup", soltar); asa.addEventListener("pointercancel", soltar);
    });
  };

  const sumar = () => {
    const t = nuevo.value.trim(); if (!t) return;
    const it = /^#\s/.test(t) ? { id: D.uid(), titulo: true, t: t.replace(/^#\s*/, "") } : { id: D.uid(), t, hecho: false };
    obj.items.push(it); alCambiar(); guardarYa();
    lista.append(fila(it)); nuevo.value = ""; progreso();
  };
  nuevo.onkeydown = (e) => {
    if (e.key === "Enter") { e.preventDefault(); sumar(); }
    else if (e.key === "Backspace" && !nuevo.value) { const u = lista.lastElementChild?.querySelector(".ck-t"); if (u) { e.preventDefault(); u.focus(); } }
  };
  zona.querySelector(".ck-sumar button").onclick = () => { sumar(); nuevo.focus(); };
  zona.querySelector("[data-a=insertar]").onclick = () => ventanaInsertar((items) => cambio("Checklist insertada", () => { obj.items.push(...items); alCambiar(); }), obj);
  zona.querySelector("[data-a=menu]").onclick = () => menu("Checklist", [
    conTilde && obj.items.some((i) => i.hecho) ? { icono: "desmarcar", texto: "Desmarcar todo", hacer: () => cambio("Todo desmarcado", () => { obj.items.forEach((i) => (i.hecho = false)); alCambiar(); }) } : null,
    { icono: "titulo", texto: "Agregar un título", hacer: () => { const it = { id: D.uid(), titulo: true, t: "" }; obj.items.push(it); const li = fila(it); lista.append(li); li.querySelector(".ck-t").focus(); } },
    conTilde && obj.items.length ? { icono: "guardar", texto: "Guardar en Mis checklists", hacer: () => guardarComoChecklist(obj) } : null,
    obj.items.length ? { icono: "copiar", texto: "Copiar la checklist", hacer: () => copiar(obj.items.map((i) => i.titulo ? `\n${i.t}:` : `${conTilde && i.hecho ? "[x]" : "[ ]"} ${i.t}`).join("\n").trim()) } : null,
    obj.items.length ? { icono: "papelera", texto: "Quitar todos los puntos", peligro: true, hacer: () => cambio("Puntos quitados", () => { obj.items.length = 0; alCambiar(); }) } : null,
  ]);

  obj.items.forEach((it) => lista.append(fila(it)));
  progreso();
  return zona;
}

function actualizarDeshacer() {
  document.querySelectorAll("[data-a=deshacer]").forEach((b) => (b.disabled = !historial.length));
}

function guardarComoChecklist(g) {
  const nombre = prompt("Nombre de la checklist", g.titulo ? `Checklist de ${g.titulo}` : "Mi checklist");
  if (nombre === null) return;
  const k = { id: D.uid(), nombre: nombre.trim().slice(0, 60) || "Mi checklist", items: g.items.map((i) => ({ id: D.uid(), t: i.t, ...(i.titulo ? { titulo: true } : {}) })), creado: Date.now() };
  cambio(null, () => datos.checklists.unshift(k));
  avisar("Guardada en Mis checklists", { texto: "Deshacer", hacer: deshacer });
}

/** Ventana para sumar puntos: desde Mis checklists, pegando, de un archivo o de Google Docs. */
function ventanaInsertar(alElegir, destino) {
  const copiaLimpia = (items) => items.map((i) => ({ id: D.uid(), t: i.t, ...(i.titulo ? { titulo: true } : { hecho: false }) }));
  const mias = datos.checklists.filter((k) => k !== destino);
  const v = html(`<div>
    <h2>Insertar una checklist</h2>
    ${mias.length ? `<div class="titulito">Mis checklists</div><div class="opciones mias"></div>` : ""}
    <div class="titulito">${mias.length ? "O traela de otro lado" : "Traela de"}</div>
    <div class="opciones">
      <button class="opcion" data-a="pegar">${I.pegar}<span>Pegar una lista</span></button>
      <label class="opcion">${I.archivo}<span>Subir un archivo</span><small>.txt .docx .html</small><input type="file" hidden accept=".txt,.md,.html,.htm,.docx,text/plain,text/html,application/vnd.openxmlformats-officedocument.wordprocessingml.document"></label>
      <button class="opcion" data-a="docs">${I.docs}<span>Google Docs</span></button>
    </div>
  </div>`);
  const box = v.querySelector(".mias");
  for (const k of mias) {
    const b = html(`<button class="opcion">${I.lista}<span>${esc(k.nombre)}</span><small>${D.avance(k.items).total}</small></button>`);
    b.onclick = () => { cerrarVentana(); alElegir(copiaLimpia(k.items)); };
    box.append(b);
  }
  const usar = (items) => {
    if (!items.some((i) => !i.titulo)) return avisar("No encontré puntos ahí");
    cerrarVentana(); alElegir(items.map((i) => ({ ...i, id: D.uid() })));
  };
  v.querySelector("[data-a=pegar]").onclick = () => {
    const p = html(`<div>
      <h2>Pegar una lista</h2>
      <textarea class="pegado" rows="8" placeholder="Un punto por renglón"></textarea>
      <p class="pista">Sirven listas con guiones, viñetas o [ ]. Los renglones que terminan en dos puntos quedan como títulos.</p>
      <div class="dos"><button class="btn" data-a="no">Cancelar</button><button class="btn principal" data-a="si">Insertar</button></div>
    </div>`);
    const ta = p.querySelector("textarea");
    p.querySelector("[data-a=no]").onclick = cerrarVentana;
    p.querySelector("[data-a=si]").onclick = () => usar(D.pareceHtml(ta.value) ? D.checklistDeHtml(ta.value).items : D.checklistDeTexto(ta.value));
    abrirVentana(p);
    navigator.clipboard?.readText?.().then((t) => { if (t && !ta.value) ta.value = t; }).catch(() => {});
    ta.focus();
  };
  v.querySelector("input[type=file]").onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { const r = await D.leerArchivo(f); usar(r.html ? D.checklistDeHtml(r.texto).items : D.checklistDeTexto(r.texto)); }
    catch (err) { avisar(err.message || "No pude abrir el archivo"); }
  };
  v.querySelector("[data-a=docs]").onclick = () => {
    const p = html(`<div>
      <h2>Desde Google Docs</h2>
      <input class="campo" type="url" placeholder="Link del documento">
      <p class="pista">El documento tiene que estar compartido con cualquier persona con el link.</p>
      <div class="dos"><button class="btn" data-a="no">Cancelar</button><button class="btn principal" data-a="si">Traer</button></div>
    </div>`);
    p.querySelector("[data-a=no]").onclick = cerrarVentana;
    p.querySelector("[data-a=si]").onclick = async () => {
      try { avisar("Abriendo…"); usar(D.checklistDeTexto(await D.leerGoogleDoc(p.querySelector("input").value.trim()))); }
      catch (err) { avisar(err.message); }
    };
    abrirVentana(p); p.querySelector("input").focus();
  };
  abrirVentana(v);
}

/* =====================================================================
   MIS CHECKLISTS
   ===================================================================== */
function pantallaChecklists() {
  const v = html(`<div class="pant">
    <div class="barra">
      <button class="ico" data-a="atras" title="Volver">${I.atras}</button>
      <h1 class="barra-t">Mis checklists</h1>
      <span class="espacio"></span>
      <button class="ico" data-a="deshacer" title="Deshacer" ${historial.length ? "" : "disabled"}>${I.deshacer}</button>
    </div>
    <p class="pista">Guardá acá las checklists que usás seguido y después insertalas en cualquier guion.</p>
    <div class="lista"></div>
    <div class="dos"><button class="btn" data-a="traer">${I.subir}Traer una</button><button class="btn principal" data-a="nueva">${I.mas}Nueva</button></div>
  </div>`);
  const lista = v.querySelector(".lista");
  if (!datos.checklists.length) lista.append(html(`<div class="vacio">Todavía no hay checklists.</div>`));
  for (const k of datos.checklists) {
    const t = html(`<button class="tarjeta"><b>${esc(k.nombre)}</b><span class="meta"><span>${I.lista}${D.avance(k.items).total} puntos</span></span></button>`);
    t.onclick = () => ir({ n: "checklist", id: k.id });
    lista.append(t);
  }
  v.querySelector("[data-a=atras]").onclick = volver;
  v.querySelector("[data-a=deshacer]").onclick = deshacer;
  v.querySelector("[data-a=nueva]").onclick = () => {
    const k = { id: D.uid(), nombre: "Nueva checklist", items: [], creado: Date.now() };
    cambio(null, () => datos.checklists.unshift(k));
    ir({ n: "checklist", id: k.id, nueva: true });
  };
  v.querySelector("[data-a=traer]").onclick = () => ventanaInsertar((items) => {
    const k = { id: D.uid(), nombre: "Checklist traída", items: items.map((i) => ({ id: i.id, t: i.t, ...(i.titulo ? { titulo: true } : {}) })), creado: Date.now() };
    cambio(null, () => datos.checklists.unshift(k));
    ir({ n: "checklist", id: k.id, nueva: true });
  }, null);
  app.replaceChildren(v);
}

function pantallaChecklist(p) {
  const k = datos.checklists.find((x) => x.id === p.id);
  if (!k) { pila.pop(); return mostrar(pila[pila.length - 1]); }
  const v = html(`<div class="pant">
    <div class="barra">
      <button class="ico" data-a="atras" title="Volver">${I.atras}</button>
      <span class="espacio"></span>
      <button class="ico" data-a="deshacer" title="Deshacer" ${historial.length ? "" : "disabled"}>${I.deshacer}</button>
      <button class="ico" data-a="menu" title="Más">${I.menu}</button>
    </div>
    <textarea class="titulo" rows="1" maxlength="60" placeholder="Nombre"></textarea>
    <section class="ck-zona"></section>
  </div>`);
  const nom = v.querySelector(".titulo");
  nom.value = k.nombre;
  nom.oninput = () => { nom.value = nom.value.replace(/\n/g, " "); k.nombre = nom.value; guardarLuego(); };
  nom.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); v.querySelector(".ck-sumar input").focus(); } };
  v.querySelector("[data-a=atras]").onclick = volver;
  v.querySelector("[data-a=deshacer]").onclick = deshacer;
  v.querySelector("[data-a=menu]").onclick = () => menu(k.nombre || "Checklist", [
    { icono: "duplicar", texto: "Duplicar", hacer: () => { const c = { ...structuredClone(k), id: D.uid(), nombre: k.nombre + " (copia)", creado: Date.now() }; c.items = c.items.map((i) => ({ ...i, id: D.uid() })); cambio("Duplicada", () => datos.checklists.unshift(c)); } },
    { icono: "papelera", texto: "Borrar", peligro: true, hacer: () => { recordar(foto()); datos.checklists = datos.checklists.filter((x) => x !== k); guardarYa(); volver(); avisar("Checklist borrada", { texto: "Deshacer", hacer: deshacer }); } },
  ]);
  v.querySelector(".ck-zona").append(checklist(k, { conTilde: false, alCambiar: guardarLuego }));
  app.replaceChildren(v);
  if (p.nueva) { p.nueva = false; nom.focus(); nom.select(); }
  alSalir = (redibujo) => { if (!redibujo && !k.nombre.trim()) k.nombre = "Checklist"; guardarYa(); };
}

/* =====================================================================
   PAPELERA
   ===================================================================== */
function pantallaPapelera() {
  const borrados = datos.guiones.filter((g) => g.borrado).sort((a, b) => b.borrado - a.borrado);
  const v = html(`<div class="pant">
    <div class="barra">
      <button class="ico" data-a="atras" title="Volver">${I.atras}</button>
      <h1 class="barra-t">Papelera</h1>
      <span class="espacio"></span>
      <button class="ico" data-a="deshacer" title="Deshacer" ${historial.length ? "" : "disabled"}>${I.deshacer}</button>
    </div>
    <p class="pista">Los guiones borrados quedan acá ${DIAS_PAPELERA} días.</p>
    <div class="lista"></div>
    ${borrados.length ? `<button class="btn ancho peligro" data-a="vaciar">Vaciar la papelera</button>` : ""}
  </div>`);
  const lista = v.querySelector(".lista");
  if (!borrados.length) lista.append(html(`<div class="vacio">La papelera está vacía.</div>`));
  for (const g of borrados) {
    const t = html(`<div class="tarjeta fija">
      <b>${esc(g.titulo || "Sin título")}</b>
      <span class="meta"><span>Borrado ${hace(g.borrado)}</span><span class="espacio"></span>
        <button class="chico" data-a="recuperar">${I.recuperar}Recuperar</button>
        <button class="ico" data-a="borrar" title="Borrar para siempre">${I.papelera}</button></span>
    </div>`);
    t.querySelector("[data-a=recuperar]").onclick = () => cambio("Guion recuperado", () => { delete g.borrado; g.editado = Date.now(); });
    t.querySelector("[data-a=borrar]").onclick = () => cambio("Borrado para siempre", () => { datos.guiones = datos.guiones.filter((x) => x !== g); });
    lista.append(t);
  }
  v.querySelector("[data-a=atras]").onclick = volver;
  v.querySelector("[data-a=deshacer]").onclick = deshacer;
  v.querySelector("[data-a=vaciar]")?.addEventListener("click", () => cambio("Papelera vacía", () => { datos.guiones = datos.guiones.filter((x) => !x.borrado); }));
  app.replaceChildren(v);
}

/* ---------- arranque ---------- */
history.replaceState({ n: 1 }, "");
mostrar(pila[0]);
if (!NATIVO && "serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
