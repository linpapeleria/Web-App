// Línea de tiempo: pistas, clips, subtítulos y cursor.
import * as M from "./medios.js";

const OFF = 64;          // espacio para el nombre de la pista
const IMAN = 10;         // px para pegar a bordes
const picos = new Map(); // medioId -> Float32Array con el volumen a lo largo del archivo

export function crearLinea(opc) {
  const { cont, estado, cambio, seleccionar, irA, alterno } = opc;
  let pps = 60;
  const contenido = document.createElement("div"); contenido.className = "contenido";
  cont.append(contenido);
  const cursor = document.createElement("div"); cursor.className = "cursor";

  const x2t = (x) => Math.max(0, (x - OFF) / pps);
  const t2x = (t) => OFF + t * pps;
  const fmt = (s) => { const m = Math.floor(s / 60), x = Math.floor(s % 60); return m ? `${m}:${String(x).padStart(2, "0")}` : `${x}s`; };

  function ordenPistas() {
    const p = estado.proyecto;
    const vis = p.pistas.filter(x => x.tipo === "visual").slice().reverse();
    const aud = p.pistas.filter(x => x.tipo === "audio");
    return [...vis, "subs", ...aud];
  }

  function dibujar() {
    const p = estado.proyecto;
    if (!p) return;
    let fin = 10;
    p.pistas.forEach(pi => pi.clips.forEach(c => { fin = Math.max(fin, c.ini + c.dur); }));
    p.subs.items.forEach(s => { fin = Math.max(fin, s.fin); });
    const ancho = Math.max(cont.clientWidth, t2x(fin + 8));
    contenido.innerHTML = ""; contenido.style.width = ancho + "px";
    // regla
    const regla = document.createElement("div"); regla.className = "regla"; regla.style.width = ancho + "px";
    const paso = [0.5, 1, 2, 5, 10, 15, 30, 60, 120].find(s => s * pps >= 60) || 300;
    for (let t = 0; t2x(t) < ancho; t += paso) {
      const s = document.createElement("span"); s.style.left = t2x(t) + "px"; s.textContent = fmt(t); regla.append(s);
      const i = document.createElement("i"); i.style.left = t2x(t) + "px"; regla.append(i);
    }
    for (const m of p.marcas || []) { const r = document.createElement("b"); r.className = "marca-ritmo"; r.style.left = t2x(m) + "px"; regla.append(r); }
    regla.addEventListener("pointerdown", (e) => arrastrarCursor(e));
    contenido.append(regla);
    for (const pi of ordenPistas()) {
      const carril = document.createElement("div");
      if (pi === "subs") {
        carril.className = "carril subs";
        carril.innerHTML = `<span class="nombre-pista">Subtítulos <button class="${p.subs.oculto ? "off" : ""}" data-a="ojo">👁</button></span>`;
        carril.querySelector("[data-a=ojo]").onclick = () => cambio(() => { p.subs.oculto = !p.subs.oculto; });
        p.subs.items.forEach((s, i) => carril.append(bloqueSub(s, i)));
      } else {
        carril.className = "carril " + pi.tipo; carril.dataset.pista = pi.id;
        const nom = document.createElement("span"); nom.className = "nombre-pista";
        nom.innerHTML = `${pi.nombre} <button data-a="ver" class="${(pi.tipo === "visual" ? pi.oculta : pi.muda) ? "off" : ""}">${pi.tipo === "visual" ? "👁" : "🔊"}</button>`;
        nom.querySelector("button").onclick = () => cambio(() => { if (pi.tipo === "visual") pi.oculta = !pi.oculta; else pi.muda = !pi.muda; });
        carril.append(nom);
        pi.clips.forEach(c => carril.append(bloqueClip(c, pi)));
      }
      carril.addEventListener("pointerdown", (e) => { if (e.target === carril) tocarVacio(e); });
      contenido.append(carril);
    }
    contenido.append(cursor);
    moverCursor();
  }

  function etiqueta(c) {
    if (c.tipo === "censura") return "▒ Zona tapada";
    if (c.tipo === "ajuste") return "◐ Capa de ajuste";
    if (c.tipo === "grupo") return `▣ Grupo · ${(c.capas || []).reduce((n, k) => n + k.clips.length, 0)} clips`;
    if (c.tipo === "texto") return "T  " + (c.texto || "").replace(/\n/g, " ");
    const m = M.ficha(c.medioId);
    return (c.invertir ? "⟲ " : "") + (c.rampa ? "⤳ " : c.vel !== 1 ? `${c.vel}× ` : "") + (m?.nombre || c.tipo);
  }

  function bloqueClip(c, pi) {
    const d = document.createElement("div");
    d.className = `clip ${c.tipo}` + (estado.sel === c.id ? " sel" : "");
    d.style.left = t2x(c.ini) + "px"; d.style.width = Math.max(6, c.dur * pps) + "px";
    const m = M.ficha(c.medioId);
    if (m && (c.tipo === "video" || c.tipo === "imagen" || c.tipo === "lottie")) { const u = M.miniUrl(m); if (u) d.style.backgroundImage = `url(${u})`; }
    d.innerHTML = `<span class="etq"></span><i class="borde izq"></i><i class="borde der"></i>`;
    d.querySelector(".etq").textContent = etiqueta(c);
    if (c.tipo === "audio") ondas(d, c);
    for (const k of c.claves || []) { const r = document.createElement("i"); r.className = "rombo"; r.style.left = (k.t * pps) + "px"; d.append(r); }
    if (c.trans?.tipo) { const r = document.createElement("i"); r.className = "trans-marca"; r.title = "Transición"; d.append(r); }
    d.addEventListener("pointerdown", (e) => tocarClip(e, c, pi, d));
    return d;
  }

  async function ondas(d, c) {
    if (!c.medioId) return;
    let pk = picos.get(c.medioId);
    if (!pk) {
      const buf = await M.sonido(c.medioId); if (!buf) return;
      const datos = buf.getChannelData(0), n = Math.min(4000, Math.ceil(buf.duration * 50));
      pk = new Float32Array(n); const tam = Math.floor(datos.length / n);
      for (let i = 0; i < n; i++) { let mx = 0; for (let j = i * tam; j < (i + 1) * tam; j += 8) mx = Math.max(mx, Math.abs(datos[j])); pk[i] = mx; }
      pk.dur = buf.duration; picos.set(c.medioId, pk);
    }
    const cv = document.createElement("canvas"); cv.className = "onda";
    const w = Math.max(6, Math.round(c.dur * pps)), h = 34; cv.width = w; cv.height = h;
    const g = cv.getContext("2d"); g.fillStyle = "#fff";
    for (let x = 0; x < w; x++) {
      const ts = c.entrada + (x / pps) * c.vel; const i = Math.floor(ts / pk.dur * pk.length);
      const v = pk[i] || 0; const a = Math.max(1, v * h * c.vol);
      g.fillRect(x, (h - a) / 2, 1, a);
    }
    d.prepend(cv);
  }

  function bloqueSub(s, i) {
    const d = document.createElement("div");
    d.className = "clip sub" + (estado.sel === "sub:" + i ? " sel" : "");
    d.style.left = t2x(s.ini) + "px"; d.style.width = Math.max(6, (s.fin - s.ini) * pps) + "px";
    d.innerHTML = `<span class="etq"></span><i class="borde izq"></i><i class="borde der"></i>`;
    d.querySelector(".etq").textContent = s.texto;
    d.addEventListener("pointerdown", (e) => tocarSub(e, i, d));
    return d;
  }

  /* ---------- cursor ---------- */
  function moverCursor() {
    cursor.style.left = t2x(estado.t) + "px";
    if (estado.reproduciendo) {
      const x = t2x(estado.t) - cont.scrollLeft;
      if (x > cont.clientWidth * 0.8 || x < OFF) cont.scrollLeft = t2x(estado.t) - cont.clientWidth * 0.3;
    }
  }
  function arrastrarCursor(e) {
    const r = contenido.getBoundingClientRect();
    const mover = (ev) => irA(x2t(ev.clientX - r.left));
    mover(e);
    const arriba = () => { window.removeEventListener("pointermove", mover); window.removeEventListener("pointerup", arriba); };
    window.addEventListener("pointermove", mover); window.addEventListener("pointerup", arriba);
  }
  function tocarVacio(e) {
    // en el celu el gesto en lo vacío desplaza; un toque sin mover lleva el cursor ahí
    const x0 = e.clientX, y0 = e.clientY, sl = cont.scrollLeft;
    const arriba = (ev) => {
      window.removeEventListener("pointerup", arriba);
      if (Math.abs(ev.clientX - x0) < 6 && Math.abs(ev.clientY - y0) < 6 && Math.abs(cont.scrollLeft - sl) < 4) {
        const r = contenido.getBoundingClientRect(); irA(x2t(ev.clientX - r.left)); seleccionar(null);
      }
    };
    window.addEventListener("pointerup", arriba);
  }

  /* ---------- imán ---------- */
  function bordes(excepto) {
    const l = [0, estado.t, ...(estado.proyecto.marcas || [])];
    estado.proyecto.pistas.forEach(pi => pi.clips.forEach(c => { if (c.id !== excepto) l.push(c.ini, c.ini + c.dur); }));
    return l;
  }
  function pegar(t, lista) {
    let mejor = t, dist = IMAN / pps;
    for (const b of lista) { const d = Math.abs(b - t); if (d < dist) { dist = d; mejor = b; } }
    return mejor;
  }

  /* ---------- mover y recortar clips ---------- */
  function tocarClip(e, c, pi, el) {
    e.stopPropagation();
    const yaSel = estado.sel === c.id;
    const borde = e.target.classList.contains("izq") ? "izq" : e.target.classList.contains("der") ? "der" : null;
    if (!yaSel) {
      // primer toque: seleccionar (el gesto sigue desplazando la línea en el celu)
      const x0 = e.clientX;
      const arriba = (ev) => { window.removeEventListener("pointerup", arriba); if (Math.abs(ev.clientX - x0) < 8) seleccionar(c.id); };
      window.addEventListener("pointerup", arriba);
      if (e.pointerType === "mouse") { seleccionar(c.id); }
      return;
    }
    e.preventDefault();
    el.setPointerCapture?.(e.pointerId);
    const x0 = e.clientX, orig = { ini: c.ini, dur: c.dur, entrada: c.entrada };
    const m = M.ficha(c.medioId);
    const maxFuente = (c.tipo === "video" || c.tipo === "audio" || c.tipo === "lottie") && m ? m.dur : Infinity;
    const lista = bordes(c.id);
    let movio = false, guardado = false;
    const mover = (ev) => {
      const dx = ev.clientX - x0;
      if (!movio && Math.abs(dx) < 4) return;
      if (!guardado) { estado.historial(); guardado = true; }
      movio = true;
      const dt = dx / pps;
      if (borde === "izq") {
        let ini = pegar(orig.ini + dt, lista);
        ini = Math.max(0, Math.min(ini, orig.ini + orig.dur - 0.1));
        if (maxFuente !== Infinity) ini = Math.max(ini, orig.ini - orig.entrada / c.vel);
        c.ini = ini; c.dur = orig.dur - (ini - orig.ini); c.entrada = Math.max(0, orig.entrada + (ini - orig.ini) * c.vel);
      } else if (borde === "der") {
        let fin = pegar(orig.ini + orig.dur + dt, lista);
        fin = Math.max(c.ini + 0.1, fin);
        if (maxFuente !== Infinity) fin = Math.min(fin, c.ini + (maxFuente - c.entrada) / c.vel);
        c.dur = fin - c.ini;
      } else {
        let ini = Math.max(0, orig.ini + dt);
        const a = pegar(ini, lista), b = pegar(ini + c.dur, lista) - c.dur;
        ini = Math.abs(a - ini) <= Math.abs(b - ini) ? a : b;
        c.ini = Math.max(0, ini);
        // cambiar de pista si se arrastra a otra del mismo tipo
        const debajo = document.elementFromPoint(ev.clientX, ev.clientY)?.closest(".carril");
        const destino = debajo && estado.proyecto.pistas.find(x => x.id === debajo.dataset.pista);
        const tipoOk = destino && (destino.tipo === "audio") === (c.tipo === "audio");
        if (destino && destino !== pi && tipoOk) {
          pi.clips.splice(pi.clips.indexOf(c), 1); destino.clips.push(c); pi = destino;
          debajo.append(el);
        }
      }
      el.style.left = t2x(c.ini) + "px"; el.style.width = Math.max(6, c.dur * pps) + "px";
      alterno?.();
    };
    const arriba = () => {
      window.removeEventListener("pointermove", mover); window.removeEventListener("pointerup", arriba);
      if (movio) cambio(null); // guardar y redibujar
    };
    window.addEventListener("pointermove", mover); window.addEventListener("pointerup", arriba);
  }

  function tocarSub(e, i, el) {
    e.stopPropagation();
    const items = estado.proyecto.subs.items, s = items[i];
    const id = "sub:" + i;
    if (estado.sel !== id) {
      const x0 = e.clientX;
      const arriba = (ev) => { window.removeEventListener("pointerup", arriba); if (Math.abs(ev.clientX - x0) < 8) { seleccionar(id); irA(s.ini); } };
      window.addEventListener("pointerup", arriba);
      if (e.pointerType === "mouse") { seleccionar(id); irA(s.ini); }
      return;
    }
    e.preventDefault();
    const borde = e.target.classList.contains("izq") ? "izq" : e.target.classList.contains("der") ? "der" : null;
    const x0 = e.clientX, orig = { ini: s.ini, fin: s.fin };
    const prev = items[i - 1], next = items[i + 1];
    const pegadoPrev = prev && Math.abs(prev.fin - s.ini) < 0.02, pegadoNext = next && Math.abs(next.ini - s.fin) < 0.02;
    let movio = false, guardado = false;
    const mover = (ev) => {
      const dx = ev.clientX - x0; if (!movio && Math.abs(dx) < 4) return;
      if (!guardado) { estado.historial(); guardado = true; } movio = true;
      const dt = dx / pps;
      if (borde === "izq") {
        s.ini = Math.max(prev ? prev.ini + 0.1 : 0, Math.min(orig.ini + dt, s.fin - 0.1));
        if (pegadoPrev) prev.fin = s.ini; else if (prev && prev.fin > s.ini) prev.fin = s.ini;
      } else if (borde === "der") {
        s.fin = Math.max(s.ini + 0.1, Math.min(orig.fin + dt, next ? next.fin - 0.1 : Infinity));
        if (pegadoNext) next.ini = s.fin; else if (next && next.ini < s.fin) next.ini = s.fin;
      } else {
        const largo = orig.fin - orig.ini;
        let ini = Math.max(prev ? prev.fin : 0, orig.ini + dt);
        if (next) ini = Math.min(ini, next.ini - largo);
        s.ini = ini; s.fin = ini + largo;
      }
      irA(s.ini, true);
      dibujar();
    };
    const arriba = () => { window.removeEventListener("pointermove", mover); window.removeEventListener("pointerup", arriba); if (movio) cambio(null); };
    window.addEventListener("pointermove", mover); window.addEventListener("pointerup", arriba);
  }

  // zoom con la rueda (ctrl) o pellizco
  cont.addEventListener("wheel", (e) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoom(pps * (e.deltaY < 0 ? 1.15 : 0.87)); } }, { passive: false });
  const dedos = new Map(); let d0 = 0, pps0 = 0;
  cont.addEventListener("pointerdown", (e) => { if (e.pointerType === "touch") { dedos.set(e.pointerId, e.clientX); if (dedos.size === 2) { const [a, b] = [...dedos.values()]; d0 = Math.abs(a - b); pps0 = pps; } } });
  cont.addEventListener("pointermove", (e) => { if (dedos.has(e.pointerId)) { dedos.set(e.pointerId, e.clientX); if (dedos.size === 2 && d0 > 20) { const [a, b] = [...dedos.values()]; zoom(pps0 * Math.abs(a - b) / d0); } } });
  const soltar = (e) => dedos.delete(e.pointerId);
  cont.addEventListener("pointerup", soltar); cont.addEventListener("pointercancel", soltar);

  function zoom(v) {
    const centro = (cont.scrollLeft + cont.clientWidth / 2 - OFF) / pps;
    pps = Math.max(8, Math.min(400, v));
    opc.alZoom?.(pps);
    dibujar();
    cont.scrollLeft = OFF + centro * pps - cont.clientWidth / 2;
  }

  return { dibujar, moverCursor, zoom, get pps() { return pps; } };
}
