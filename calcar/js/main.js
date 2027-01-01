// Calcar Todo en Uno · la cámara muestra el papel y la imagen se ve encima para seguirla con el lápiz.
import * as db from "./db.js";
import { contorno } from "./contorno.js";
import { buscar, bajar, linkPinterest } from "./buscar.js";
import { I } from "./iconos.js";

const NATIVO = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
const app = document.getElementById("app");
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const html = (s) => { const t = document.createElement("template"); t.innerHTML = s.trim(); return t.content.firstElementChild; };

// ---------- avisos y ventanas ----------
const aviso = document.getElementById("aviso");
let tAviso, pendiente = null;
function avisar(texto, accion) {
  clearTimeout(tAviso);
  const p = pendiente; pendiente = null; p?.();
  aviso.innerHTML = "";
  aviso.append(document.createTextNode(texto));
  if (accion) {
    const b = html(`<button class="aviso-btn">${esc(accion.texto)}</button>`);
    b.onclick = () => { clearTimeout(tAviso); pendiente = null; aviso.classList.add("oculto"); accion.hacer(); };
    aviso.append(b);
    if (accion.alCerrar) pendiente = accion.alCerrar;
  }
  aviso.classList.remove("oculto");
  tAviso = setTimeout(() => { aviso.classList.add("oculto"); const p = pendiente; pendiente = null; p?.(); }, accion ? 6000 : 2600);
}
const velo = document.getElementById("velo"), ventana = document.getElementById("ventana");
function abrirVentana(contenido) {
  ventana.innerHTML = ""; ventana.append(contenido); velo.classList.remove("oculto");
}
function cerrarVentana() { velo.classList.add("oculto"); ventana.innerHTML = ""; }
velo.addEventListener("click", (e) => { if (e.target === velo) cerrarVentana(); });

function ayuda() {
  const v = html(`<div>
    <h2>Cómo se usa</h2>
    <ol class="pasos">
      <li>Apoyá el celu en un soporte o sobre un vaso, a unos 30 cm del papel.</li>
      <li>Acomodá la imagen: un dedo la mueve, dos la agrandan y la giran.</li>
      <li>Tocá el candado y seguí las líneas mirando la pantalla.</li>
    </ol>
    <button class="btn principal ancho grande">Entendido</button>
  </div>`);
  v.querySelector("button").onclick = cerrarVentana;
  abrirVentana(v);
}

// ---------- navegación (el botón Atrás del celu vuelve a la pantalla anterior) ----------
const pila = [{ n: "inicio" }];
let limpiar = null;
function mostrar(p) {
  limpiar?.(); limpiar = null; cerrarVentana();
  if (p.n === "inicio") pantallaInicio();
  else if (p.n === "buscar") pantallaBuscar();
  else if (p.n === "calcar") pantallaCalcar(p.reg);
}
function ir(p) { pila.push(p); history.pushState({ n: pila.length }, ""); mostrar(p); }
function volver() { if (pila.length > 1) history.back(); else mostrar(pila[0]); }
window.addEventListener("popstate", (e) => {
  const n = Math.max(1, e.state?.n || 1);
  pila.length = Math.min(pila.length, n);
  mostrar(pila[pila.length - 1]);
});
history.replaceState({ n: 1 }, "");

// ---------- imágenes nuevas ----------
async function achicar(blob) {
  const img = await db.cargarImagen(blob);
  const max = 2400, k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  if (k === 1 && blob.size < 6e6) return blob;
  const c = document.createElement("canvas");
  c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  const b = await new Promise((ok) => c.toBlob(ok, "image/webp", 0.92));
  return b || await new Promise((ok) => c.toBlob(ok, "image/png"));
}
async function agregar(blob, info = null) {
  try {
    const grande = await achicar(blob);
    const reg = { id: Date.now() + "-" + Math.random().toString(36).slice(2, 7), blob: grande, mini: await db.miniatura(grande), usada: Date.now(), info, estado: null };
    await db.guardar(reg);
    ir({ n: "calcar", reg });
  } catch { avisar("No pude abrir esa imagen"); }
}
function elegirDeGaleria() {
  const i = document.createElement("input");
  i.type = "file"; i.accept = "image/*";
  i.onchange = () => { const f = i.files?.[0]; if (f) agregar(f); };
  i.click();
}
async function pegar() {
  try {
    const items = await navigator.clipboard.read();
    for (const it of items) {
      const tipo = it.types.find((t) => t.startsWith("image/"));
      if (tipo) return agregar(await it.getType(tipo));
    }
    avisar("Copiá una imagen primero");
  } catch { avisar("Copiá una imagen primero"); }
}
// pegar con Ctrl+V en la compu
document.addEventListener("paste", (e) => {
  if (pila[pila.length - 1].n === "calcar") return;
  if (e.target instanceof HTMLInputElement) return;
  const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith("image/"));
  if (f) { e.preventDefault(); agregar(f); }
});

// ---------- inicio ----------
async function pantallaInicio() {
  const v = html(`<div class="inicio">
    <header class="inicio-cab">
      <img src="icons/icono.svg" alt="">
      <div><h1>Calcar</h1><span class="mano">con la cámara</span></div>
      <span class="espacio"></span>
      <button class="ico" data-a="ayuda" aria-label="Cómo se usa">${I.ayuda}</button>
    </header>
    <button class="btn principal ancho grande" data-a="galeria">${I.galeria} Elegir de la galería</button>
    <div class="dos">
      <button class="btn" data-a="buscar">${I.buscar} Buscar imágenes</button>
      <button class="btn" data-a="pegar">${I.pegar} Pegar imagen</button>
    </div>
    <h2>Tus imágenes</h2>
    <div class="tus"></div>
  </div>`);
  v.querySelector('[data-a="ayuda"]').onclick = ayuda;
  v.querySelector('[data-a="galeria"]').onclick = elegirDeGaleria;
  v.querySelector('[data-a="buscar"]').onclick = () => ir({ n: "buscar" });
  v.querySelector('[data-a="pegar"]').onclick = pegar;
  app.replaceChildren(v);
  const tus = v.querySelector(".tus");
  const lista = await db.todas();
  if (!v.isConnected) return;
  const urls = [];
  limpiar = () => urls.forEach((u) => URL.revokeObjectURL(u));
  if (!lista.length) { tus.replaceWith(html(`<p class="vacio">Las imágenes que calques quedan acá.</p>`)); return; }
  for (const reg of lista) {
    const u = URL.createObjectURL(reg.mini || reg.blob); urls.push(u);
    const f = html(`<div class="tu"><button class="tu-img" aria-label="Calcar"><img src="${u}" alt=""></button><button class="tu-x" aria-label="Quitar">${I.x}</button></div>`);
    f.querySelector(".tu-img").onclick = async () => { reg.usada = Date.now(); await db.guardar(reg); ir({ n: "calcar", reg }); };
    f.querySelector(".tu-x").onclick = () => {
      f.classList.add("oculto");
      let deshecho = false;
      avisar("Imagen quitada", {
        texto: "Deshacer",
        hacer: () => { deshecho = true; f.classList.remove("oculto"); },
        alCerrar: () => { if (!deshecho) db.borrar(reg.id); },
      });
    };
    tus.append(f);
  }
}

// ---------- buscar ----------
const busq = { q: "", pagina: 1, dibujos: false, lista: [], hayMas: false, cargando: false };
function pantallaBuscar() {
  const v = html(`<div class="pantalla buscar">
    <div class="barra fila">
      <button class="ico" data-a="atras" aria-label="Volver">${I.atras}</button>
      <form class="caja"><input type="search" enterkeyhint="search" placeholder="Flor, gato, mandala…" aria-label="Buscar"><button class="ico" aria-label="Buscar">${I.buscar}</button></form>
    </div>
    <div class="contenido">
      <div class="fila">
        <button class="chico" data-a="dibujos">Solo dibujos</button>
        <span class="espacio"></span>
        <a class="chico pin" target="_blank" rel="noopener">Pinterest ${I.externo}</a>
      </div>
      <p class="pista pin-pista">${NATIVO ? "En Pinterest tocá <b>Compartir</b> y elegí <b>Calcar</b>." : "En Pinterest copiá la imagen y volvé a tocar <b>Pegar</b>."}</p>
      <div class="fila"><button class="btn ancho" data-a="pegar">${I.pegar} Pegar imagen</button></div>
      <div class="resultados"></div>
      <div class="mas"></div>
      <p class="nota">Imágenes libres de Openverse y Wikimedia Commons.</p>
    </div>
  </div>`);
  const inp = v.querySelector("input"), res = v.querySelector(".resultados"), mas = v.querySelector(".mas");
  const pin = v.querySelector(".pin"), chip = v.querySelector('[data-a="dibujos"]');
  inp.value = busq.q;
  const actPin = () => { pin.href = linkPinterest(inp.value.trim()); };
  actPin(); inp.addEventListener("input", actPin);
  if (NATIVO) pin.onclick = (ev) => { ev.preventDefault(); location.href = pin.href; };
  chip.classList.toggle("activo", busq.dibujos);
  chip.onclick = () => { busq.dibujos = !busq.dibujos; chip.classList.toggle("activo", busq.dibujos); if (inp.value.trim()) nueva(); };
  v.querySelector('[data-a="atras"]').onclick = volver;
  v.querySelector('[data-a="pegar"]').onclick = pegar;

  function pintar() {
    res.innerHTML = "";
    if (busq.cargando && !busq.lista.length) res.append(html(`<p class="vacio">Buscando…</p>`));
    else if (busq.q && !busq.lista.length) res.append(html(`<p class="vacio">No encontré imágenes. Probá en inglés, por ejemplo "flower".</p>`));
    const grid = html(`<div class="grid"></div>`);
    for (const r of busq.lista) {
      const b = html(`<button class="res" aria-label="${esc(r.titulo)}"><img loading="lazy" referrerpolicy="no-referrer" alt=""></button>`);
      const im = b.querySelector("img"); im.src = r.mini;
      im.onerror = () => b.remove();
      b.onclick = () => vistaPrevia(r);
      grid.append(b);
    }
    if (busq.lista.length) res.append(grid);
    mas.innerHTML = "";
    if (busq.hayMas) {
      const b = html(`<button class="btn ancho">${busq.cargando ? "Buscando…" : "Ver más"}</button>`);
      b.disabled = busq.cargando;
      b.onclick = () => traer(busq.pagina + 1);
      mas.append(b);
    }
  }
  async function traer(pagina) {
    if (!busq.q) return;
    busq.cargando = true; pintar();
    try {
      const { lista, hayMas } = await buscar(busq.q, pagina, busq.dibujos);
      const ya = new Set(busq.lista.map((x) => x.id));
      busq.lista = pagina === 1 ? lista : busq.lista.concat(lista.filter((x) => !ya.has(x.id)));
      busq.pagina = pagina; busq.hayMas = hayMas;
    } catch { avisar("No hay conexión. Probá de nuevo."); }
    busq.cargando = false;
    if (v.isConnected) pintar();
  }
  function nueva() { busq.q = inp.value.trim(); busq.lista = []; busq.hayMas = false; inp.blur(); traer(1); }
  v.querySelector("form").onsubmit = (e) => { e.preventDefault(); if (inp.value.trim()) nueva(); };
  app.replaceChildren(v);
  pintar();
  if (!busq.q) inp.focus();
}
function vistaPrevia(r) {
  const v = html(`<div class="previa">
    <img referrerpolicy="no-referrer" alt="">
    <p class="cred"></p>
    <button class="btn principal ancho grande">Calcar esta</button>
  </div>`);
  v.querySelector("img").src = r.mini;
  const cred = v.querySelector(".cred");
  cred.textContent = [r.autor, r.fuente, r.licencia].filter(Boolean).join(" · ");
  if (r.link) { const a = html(`<a target="_blank" rel="noopener">Ver origen</a>`); a.href = r.link; cred.append(" · ", a); }
  const b = v.querySelector("button");
  b.onclick = async () => {
    b.disabled = true; b.textContent = "Bajando…";
    try {
      const blob = await bajar(r);
      cerrarVentana();
      agregar(blob, { fuente: r.fuente, autor: r.autor, licencia: r.licencia, link: r.link });
    } catch { b.disabled = false; b.textContent = "Calcar esta"; avisar("No pude bajar esa imagen. Probá con otra."); }
  };
  abrirVentana(v);
}

// ---------- calcar ----------
const BASE = { x: 0, y: 0, s: 1, r: 0, espejo: false, oculta: false, contorno: false, detalle: 50, grosor: 2, grilla: false, opacidad: 0.5 };
function pantallaCalcar(reg) {
  const e = Object.assign({}, BASE, reg.estado || {});
  let bloqueada = false, zoom = 1, luz = false, sinCamara = false;
  let stream = null, track = null, caps = {}, wake = null;
  const urlOriginal = URL.createObjectURL(reg.blob);
  let urlContorno = null, tContorno, tGuardar, base = null;
  const deshacer = [];

  const v = html(`<div class="calcar">
    <video playsinline muted autoplay></video>
    <div class="escenario">
      <div class="capa"><img alt="" draggable="false"><div class="grilla-img"></div></div>
    </div>
    <div class="sin-cam oculto"><p>No pude abrir la cámara.</p><div class="fila"><button class="btn" data-a="reintentar">Reintentar</button><button class="btn" data-a="hoja">Usar sin cámara</button></div></div>
    <div class="arriba">
      <button class="ico oscuro" data-a="salir" aria-label="Salir">${I.x}</button>
      <span class="espacio"></span>
      <button class="ico oscuro" data-a="ayuda" aria-label="Cómo se usa">${I.ayuda}</button>
      <button class="ico oscuro" data-a="deshacer" aria-label="Deshacer" disabled>${I.deshacer}</button>
    </div>
    <div class="abajo">
      <div class="fila sobre">
        <button class="candado" data-a="candado" aria-label="Bloquear la imagen">${I.abierto}</button>
        <span class="espacio"></span>
        <div class="zoom"><button data-z="1" class="activo">1×</button><button data-z="2">2×</button></div>
      </div>
      <div class="panel">
        <label class="deslizar">${I.opacidad}<input type="range" min="5" max="100" data-a="opacidad" aria-label="Opacidad"><b class="pct"></b></label>
        <label class="deslizar detalle oculto">${I.contorno}<input type="range" min="0" max="100" data-a="detalle" aria-label="Detalle"><b>Detalle</b></label>
        <label class="deslizar detalle oculto">${I.grosor}<input type="range" min="1" max="5" step="1" data-a="grosor" aria-label="Grosor"><b>Grosor</b></label>
        <div class="herr">
          <button data-a="espejo">${I.espejo}<span>Espejar</span></button>
          <button data-a="luz">${I.linterna}<span>Linterna</span></button>
          <button data-a="ocultar">${I.ojo}<span>Ocultar</span></button>
          <button data-a="contorno">${I.contorno}<span>Contorno</span></button>
          <button data-a="grilla">${I.grilla}<span>Grilla</span></button>
          <button data-a="centrar">${I.centrar}<span>Centrar</span></button>
          <button data-a="camara">${I.hoja}<span>Sin cámara</span></button>
        </div>
      </div>
    </div>
  </div>`);
  const q = (s) => v.querySelector(s), qa = (a) => v.querySelector(`[data-a="${a}"]`);
  const video = q("video"), esc_ = q(".escenario"), capa = q(".capa"), img = q(".capa img");
  const rOpac = qa("opacidad"), rDet = qa("detalle"), rGro = qa("grosor"), pct = q(".pct");

  // tamaño de la imagen: entra en el 80% de la pantalla
  let bw = 300, bh = 300;
  img.onload = () => {
    if (img.dataset.medida) return aplicar();
    img.dataset.medida = "1";
    const W = innerWidth, H = innerHeight, k = Math.min((W * 0.82) / img.naturalWidth, (H * 0.62) / img.naturalHeight);
    bw = img.naturalWidth * k; bh = img.naturalHeight * k;
    if (e.bw) { bw = e.bw; bh = e.bh; } else { e.bw = bw; e.bh = bh; }
    aplicar();
  };
  img.src = urlOriginal;

  function aplicar() {
    capa.style.width = bw + "px"; capa.style.height = bh + "px";
    capa.style.transform = `translate(-50%, -50%) translate(${e.x}px, ${e.y}px) rotate(${e.r}deg) scale(${e.s}) scaleX(${e.espejo ? -1 : 1})`;
    capa.style.opacity = e.oculta ? 0 : e.opacidad;
    q(".grilla-img").classList.toggle("oculto", !e.grilla);
    rOpac.value = Math.round(e.opacidad * 100); pct.textContent = Math.round(e.opacidad * 100) + "%";
    rDet.value = e.detalle; rGro.value = e.grosor;
    v.querySelectorAll(".detalle").forEach((x) => x.classList.toggle("oculto", !e.contorno));
    qa("espejo").classList.toggle("activo", e.espejo);
    qa("ocultar").classList.toggle("activo", e.oculta);
    qa("ocultar").innerHTML = (e.oculta ? I.tachado : I.ojo) + `<span>${e.oculta ? "Mostrar" : "Ocultar"}</span>`;
    qa("contorno").classList.toggle("activo", e.contorno);
    qa("grilla").classList.toggle("activo", e.grilla);
    qa("luz").classList.toggle("activo", luz);
    qa("camara").classList.toggle("activo", sinCamara);
    qa("camara").innerHTML = (sinCamara ? I.camara : I.hoja) + `<span>${sinCamara ? "Cámara" : "Sin cámara"}</span>`;
    qa("candado").classList.toggle("activo", bloqueada);
    qa("candado").innerHTML = bloqueada ? I.candado : I.abierto;
    qa("candado").setAttribute("aria-label", bloqueada ? "Desbloquear la imagen" : "Bloquear la imagen");
    qa("deshacer").disabled = !deshacer.length;
    v.classList.toggle("blanco", sinCamara);
    v.querySelectorAll(".zoom button").forEach((b) => b.classList.toggle("activo", Number(b.dataset.z) === zoom));
  }
  const foto = () => ({ x: e.x, y: e.y, s: e.s, r: e.r, espejo: e.espejo, oculta: e.oculta, contorno: e.contorno, detalle: e.detalle, grosor: e.grosor, grilla: e.grilla, opacidad: e.opacidad });
  function recordar(antes = foto()) { deshacer.push(antes); if (deshacer.length > 80) deshacer.shift(); }
  function guardarLuego() {
    clearTimeout(tGuardar);
    tGuardar = setTimeout(() => { reg.estado = { ...foto(), bw: e.bw, bh: e.bh }; db.guardar(reg); }, 500);
  }
  function cambiar(fn) { recordar(); fn(); aplicar(); guardarLuego(); }

  // contorno
  async function armarContorno() {
    if (!e.contorno) { img.src = urlOriginal; return; }
    try {
      base = base || await db.cargarImagen(reg.blob);
      const c = contorno(base, e.detalle, e.grosor);
      const b = await new Promise((ok) => c.toBlob(ok, "image/png"));
      if (urlContorno) URL.revokeObjectURL(urlContorno);
      urlContorno = URL.createObjectURL(b);
      if (e.contorno) img.src = urlContorno;
    } catch { avisar("No pude armar el contorno"); }
  }

  // cámara
  async function iniciarCamara() {
    q(".sin-cam").classList.add("oculto");
    if (sinCamara) return;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
      if (!v.isConnected) { pararCamara(); return; }
      video.srcObject = stream;
      await video.play().catch(() => {});
      track = stream.getVideoTracks()[0];
      caps = track.getCapabilities?.() || {};
      qa("luz").disabled = !caps.torch;
      track.addEventListener("ended", () => { if (v.isConnected && !sinCamara && document.visibilityState === "visible") iniciarCamara(); });
      ponerZoom(zoom);
    } catch {
      q(".sin-cam").classList.remove("oculto");
    }
  }
  function pararCamara() {
    stream?.getTracks().forEach((t) => t.stop()); stream = null; track = null; luz = false;
    qa("luz").disabled = true;
    video.srcObject = null;
  }
  async function ponerZoom(z) {
    zoom = z;
    const zc = caps.zoom;
    if (track && zc && zc.max >= z) {
      video.style.transform = "";
      try { await track.applyConstraints({ advanced: [{ zoom: Math.max(zc.min, Math.min(zc.max, z)) }] }); } catch { video.style.transform = `scale(${z})`; }
    } else video.style.transform = z === 1 ? "" : `scale(${z})`;
    aplicar();
  }
  async function linterna() {
    if (!track || !caps.torch) { avisar("Tu celu no deja usar la linterna acá"); return; }
    try { await track.applyConstraints({ advanced: [{ torch: !luz }] }); luz = !luz; } catch { avisar("No pude prender la linterna"); }
    aplicar();
  }

  // pantalla siempre prendida y a pantalla completa
  async function mantenerPrendida() {
    try { if ("wakeLock" in navigator && document.visibilityState === "visible") wake = await navigator.wakeLock.request("screen"); } catch {}
  }
  const alVolver = () => {
    if (document.visibilityState !== "visible") return;
    mantenerPrendida();
    if (!sinCamara && (!track || track.readyState === "ended")) iniciarCamara();
  };
  document.addEventListener("visibilitychange", alVolver);
  if (!NATIVO && document.fullscreenEnabled && !document.fullscreenElement) document.documentElement.requestFullscreen?.({ navigationUI: "hide" }).catch(() => {});

  // gestos: un dedo mueve, dos agrandan y giran
  const dedos = new Map();
  let ini = null, antesGesto = null, tBloq = 0;
  const rel = (p) => ({ x: p.x - innerWidth / 2, y: p.y - innerHeight / 2 });
  function empezar() {
    const ps = [...dedos.values()];
    ini = { x: e.x, y: e.y, s: e.s, r: e.r, ps: ps.map((p) => ({ ...p })) };
  }
  esc_.addEventListener("pointerdown", (ev) => {
    if (bloqueada) {
      if (Date.now() - tBloq > 2500) { tBloq = Date.now(); avisar("La imagen está bloqueada"); }
      return;
    }
    esc_.setPointerCapture(ev.pointerId);
    if (!dedos.size) antesGesto = foto();
    dedos.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    empezar();
  });
  esc_.addEventListener("pointermove", (ev) => {
    if (!dedos.has(ev.pointerId) || !ini) return;
    dedos.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    const ps = [...dedos.values()];
    if (ps.length === 1 || ini.ps.length === 1) {
      e.x = ini.x + ps[0].x - ini.ps[0].x; e.y = ini.y + ps[0].y - ini.ps[0].y;
    } else {
      const [a0, b0] = ini.ps, [a1, b1] = ps;
      const c0 = rel({ x: (a0.x + b0.x) / 2, y: (a0.y + b0.y) / 2 }), c1 = rel({ x: (a1.x + b1.x) / 2, y: (a1.y + b1.y) / 2 });
      const d0 = Math.hypot(b0.x - a0.x, b0.y - a0.y) || 1, d1 = Math.hypot(b1.x - a1.x, b1.y - a1.y) || 1;
      const g = Math.atan2(b1.y - a1.y, b1.x - a1.x) - Math.atan2(b0.y - a0.y, b0.x - a0.x);
      const k = Math.max(0.1 / ini.s, Math.min(12 / ini.s, d1 / d0));
      const px = ini.x - c0.x, py = ini.y - c0.y, co = Math.cos(g), si = Math.sin(g);
      e.s = ini.s * k; e.r = ini.r + (g * 180) / Math.PI;
      e.x = c1.x + k * (px * co - py * si); e.y = c1.y + k * (px * si + py * co);
    }
    aplicar();
  });
  const soltar = (ev) => {
    if (!dedos.has(ev.pointerId)) return;
    dedos.delete(ev.pointerId);
    if (dedos.size) { empezar(); return; }
    ini = null;
    if (antesGesto && (antesGesto.x !== e.x || antesGesto.y !== e.y || antesGesto.s !== e.s || antesGesto.r !== e.r)) { recordar(antesGesto); aplicar(); guardarLuego(); }
    antesGesto = null;
  };
  esc_.addEventListener("pointerup", soltar); esc_.addEventListener("pointercancel", soltar);
  // rueda del mouse en la compu
  let tRueda, antesRueda = null;
  esc_.addEventListener("wheel", (ev) => {
    if (bloqueada) return;
    ev.preventDefault();
    if (!antesRueda) antesRueda = foto();
    const k = Math.exp(-ev.deltaY * 0.0015), c = rel({ x: ev.clientX, y: ev.clientY });
    const ns = Math.max(0.1, Math.min(12, e.s * k)), kk = ns / e.s;
    e.x = c.x + (e.x - c.x) * kk; e.y = c.y + (e.y - c.y) * kk; e.s = ns;
    aplicar();
    clearTimeout(tRueda);
    tRueda = setTimeout(() => { recordar(antesRueda); antesRueda = null; aplicar(); guardarLuego(); }, 350);
  }, { passive: false });

  // botones
  qa("salir").onclick = volver;
  qa("ayuda").onclick = ayuda;
  qa("deshacer").onclick = () => {
    const a = deshacer.pop(); if (!a) return;
    const antes = [e.contorno, e.detalle, e.grosor];
    Object.assign(e, a); aplicar(); guardarLuego();
    if (antes[0] !== e.contorno || (e.contorno && (antes[1] !== e.detalle || antes[2] !== e.grosor))) armarContorno();
  };
  qa("candado").onclick = () => { bloqueada = !bloqueada; aplicar(); avisar(bloqueada ? "Imagen bloqueada" : "Imagen desbloqueada"); };
  v.querySelectorAll(".zoom button").forEach((b) => (b.onclick = () => ponerZoom(Number(b.dataset.z))));
  let antesDeslizar = null;
  rOpac.addEventListener("pointerdown", () => { antesDeslizar = foto(); });
  rOpac.addEventListener("input", () => { if (!antesDeslizar) antesDeslizar = foto(); e.opacidad = rOpac.value / 100; if (e.oculta) e.oculta = false; aplicar(); });
  rOpac.addEventListener("change", () => { if (antesDeslizar) recordar(antesDeslizar); antesDeslizar = null; aplicar(); guardarLuego(); });
  rDet.addEventListener("pointerdown", () => { antesDeslizar = foto(); });
  rDet.addEventListener("input", () => {
    if (!antesDeslizar) antesDeslizar = foto();
    e.detalle = Number(rDet.value);
    clearTimeout(tContorno); tContorno = setTimeout(armarContorno, 220);
  });
  rDet.addEventListener("change", () => { if (antesDeslizar) recordar(antesDeslizar); antesDeslizar = null; aplicar(); guardarLuego(); });
  rGro.addEventListener("pointerdown", () => { antesDeslizar = foto(); });
  rGro.addEventListener("input", () => {
    if (!antesDeslizar) antesDeslizar = foto();
    e.grosor = Number(rGro.value);
    clearTimeout(tContorno); tContorno = setTimeout(armarContorno, 80);
  });
  rGro.addEventListener("change", () => { if (antesDeslizar) recordar(antesDeslizar); antesDeslizar = null; aplicar(); guardarLuego(); });
  qa("espejo").onclick = () => cambiar(() => { e.espejo = !e.espejo; });
  qa("ocultar").onclick = () => cambiar(() => { e.oculta = !e.oculta; });
  qa("grilla").onclick = () => cambiar(() => { e.grilla = !e.grilla; });
  qa("contorno").onclick = () => { cambiar(() => { e.contorno = !e.contorno; }); armarContorno(); };
  qa("centrar").onclick = () => cambiar(() => { e.x = 0; e.y = 0; e.s = 1; e.r = 0; });
  qa("luz").onclick = linterna;
  qa("camara").onclick = () => {
    sinCamara = !sinCamara;
    if (sinCamara) { pararCamara(); avisar("Subí el brillo y apoyá la hoja sobre la pantalla"); }
    else iniciarCamara();
    aplicar();
  };
  qa("reintentar").onclick = iniciarCamara;
  qa("hoja").onclick = () => { sinCamara = true; q(".sin-cam").classList.add("oculto"); aplicar(); };

  app.replaceChildren(v);
  aplicar();
  iniciarCamara();
  mantenerPrendida();
  if (e.contorno) armarContorno();
  if (!localStorage.getItem("calcar-ayuda")) { localStorage.setItem("calcar-ayuda", "1"); ayuda(); }

  limpiar = () => {
    clearTimeout(tGuardar); reg.estado = { ...foto(), bw: e.bw, bh: e.bh }; db.guardar(reg);
    pararCamara();
    document.removeEventListener("visibilitychange", alVolver);
    try { wake?.release(); } catch {}
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    URL.revokeObjectURL(urlOriginal); if (urlContorno) URL.revokeObjectURL(urlContorno);
  };
}

// ---------- en el .apk: imágenes y links que llegan por "Compartir" (Pinterest, galería...) ----------
const NAVEGADOR = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";
function deBase64(b64, tipo) {
  const bin = atob(b64), u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return new Blob([u], { type: tipo || "image/jpeg" });
}
async function pedir(url, tipo) {
  const H = window.Capacitor?.Plugins?.CapacitorHttp;
  if (!H) throw new Error("sin http");
  const r = await H.get({ url, responseType: tipo, headers: { "User-Agent": NAVEGADOR } });
  if (r.status >= 400) throw new Error("http " + r.status);
  const cabeza = Object.fromEntries(Object.entries(r.headers || {}).map(([k, v]) => [k.toLowerCase(), String(v)]));
  return { datos: r.data, tipo: (cabeza["content-type"] || "").split(";")[0].trim() };
}
async function imagenDeLink(texto) {
  const url = (String(texto).match(/https?:\/\/[^\s"'<>]+/) || [])[0];
  if (!url) throw new Error("sin link");
  let r = await pedir(url, "text");
  let img = url;
  if (!r.tipo.startsWith("image/")) {
    const html = String(r.datos || "");
    const m = html.match(/<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)["'][^>]*content=["']([^"']+)["']/i)
      || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["'](?:og:image|twitter:image)["']/i);
    if (!m) throw new Error("sin imagen");
    img = new URL(m[1].replace(/&amp;/g, "&"), url).href;
  }
  const b = await pedir(img, "blob");
  if (typeof b.datos !== "string" || !b.datos) throw new Error("vacía");
  return deBase64(b.datos, b.tipo.startsWith("image/") ? b.tipo : "image/jpeg");
}
let revisando = false;
async function revisarCompartido() {
  const P = window.Capacitor?.Plugins?.Compartido;
  if (!NATIVO || !P || revisando) return;
  revisando = true;
  try {
    const { valor } = await P.tomar();
    if (!valor) return;
    if (valor.startsWith("data:")) {
      const [cab, b64] = valor.split(",", 2);
      await agregar(deBase64(b64, cab.slice(5).split(";")[0]));
    } else if (valor.startsWith("texto:")) {
      avisar("Trayendo la imagen…");
      try { await agregar(await imagenDeLink(valor.slice(6))); }
      catch { avisar("No pude traer esa imagen. Guardala en la galería y elegila desde ahí."); }
    }
  } catch {} finally { revisando = false; }
}
window.revisarCompartido = revisarCompartido;
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") revisarCompartido(); });

mostrar(pila[0]);
revisarCompartido();
if (!NATIVO && "serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
