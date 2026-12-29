// Animaciones Lottie (Bodymovin, exportadas de After Effects) como clips.
// Usa lottie-web (MIT, vendor/lottie_canvas.min.js) para dibujar cada cuadro.
import * as M from "./medios.js";
import * as MV from "./movimiento.js";

let carga = null;
export function cargar() {
  if (window.lottie) return Promise.resolve(window.lottie);
  if (!carga) carga = new Promise((ok, mal) => {
    const s = document.createElement("script");
    s.src = new URL("../vendor/lottie_canvas.min.js", import.meta.url).href;
    s.onload = () => ok(window.lottie); s.onerror = () => { carga = null; mal(new Error("No pude cargar el lector de animaciones")); };
    document.head.append(s);
  });
  return carga;
}
/** Copia de la animación donde solo se ven ciertas capas (las demás quedan invisibles, pero siguen sirviendo de padre). */
export function soloCapas(json, inds) {
  const j = JSON.parse(JSON.stringify(json));
  const quieren = new Set(inds);
  for (const l of j.layers) if (!quieren.has(l.ind)) { l.ks = l.ks || {}; l.ks.o = { a: 0, k: 0 }; }
  return j;
}
/** Las capas que se pueden separar: cada una con su recorte (mate) si lo tiene. */
export function capasSeparables(json) {
  const out = [];
  json.layers.forEach((l, i) => {
    if (l.td) return; // la usa la de abajo como recorte
    const inds = [l.ind];
    if (l.tt && json.layers[i - 1]?.td) inds.push(json.layers[i - 1].ind);
    out.push({ ind: l.ind, inds, nombre: l.nm || `Capa ${l.ind}`, ip: Math.max(l.ip ?? json.ip, json.ip), op: Math.min(l.op ?? json.op, json.op), oculta: !!l.hd, tipo: l.ty });
  });
  return out;
}
const instancias = new Map(); // clipId -> { anim, lienzo, clave }
/** Fuente para dibujar el clip en el momento lt, o null si todavía no está lista. */
export function fuente(clip, lt) {
  if (!window.lottie) { cargar().catch(() => {}); return null; }
  const json = M.lottieDe(clip.medioId); if (!json) return null;
  const clave = clip.medioId + "|" + (clip.soloCapas || []).join(",");
  let e = instancias.get(clip.id);
  if (!e || e.clave !== clave) {
    if (e) e.anim.destroy();
    const lienzo = document.createElement("canvas"); lienzo.width = json.w; lienzo.height = json.h;
    const datos = clip.soloCapas?.length ? soloCapas(json, clip.soloCapas) : JSON.parse(JSON.stringify(json));
    const anim = window.lottie.loadAnimation({ renderer: "canvas", loop: false, autoplay: false, animationData: datos, rendererSettings: { context: lienzo.getContext("2d"), clearCanvas: true, preserveAspectRatio: "xMidYMid meet" } });
    e = { anim, lienzo, clave, ultimo: -1 };
    instancias.set(clip.id, e);
  }
  const fr = json.fr || 30;
  const f = Math.max(0, Math.min((json.op - json.ip) - 0.001, MV.tiempoFuente(clip, lt) * fr));
  if (Math.abs(f - e.ultimo) > 1e-4) { e.anim.goToAndStop(f, true); e.ultimo = f; }
  return { fuente: e.lienzo, w: json.w, h: json.h };
}
export function soltar(clipId) { const e = instancias.get(clipId); if (e) { e.anim.destroy(); instancias.delete(clipId); } }
