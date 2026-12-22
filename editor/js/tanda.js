// Plantillas y armado en tanda: muchos videos iguales con distinto guion, voz y fotos.
import * as P from "./proyecto.js";
import * as M from "./medios.js";
import * as S from "./subs.js";

/** Guarda un proyecto como plantilla (con sus archivos fijos, como la música o el logo). */
export async function guardarPlantilla(proyecto, nombre) {
  const t = JSON.parse(JSON.stringify(proyecto));
  t.id = P.uid(); t.nombre = nombre; t.esPlantilla = true; t.subs.items = []; t.subs.guion = ""; t.creado = Date.now();
  const lista = await P.leerPref("plantillas", []);
  lista.push(t); await P.guardarPref("plantillas", lista);
  return t;
}
export async function plantillas() {
  return [...(await P.leerPref("plantillas", [])), ...INCLUIDAS];
}
export async function borrarPlantilla(id) {
  const lista = (await P.leerPref("plantillas", [])).filter(t => t.id !== id);
  await P.guardarPref("plantillas", lista);
}

// dos plantillas para empezar; se pueden copiar y cambiar
function base(nombre, extra) {
  const p = P.proyectoNuevo(P.FORMATOS[0], nombre);
  p.id = "incluida-" + nombre; p.esPlantilla = true; p.incluida = true;
  extra(p); return p;
}
const INCLUIDAS = [
  base("Reel de producto", (p) => {
    p.pistas[2].clips.push(P.clipTexto({ texto: "{titulo}", ini: 0, dur: 3, y: 0.16, tam: 84, caja: true, cajaColor: "#ffffff", color: "#2F2A36", animEntrada: "pop" }));
    p.pistas[2].clips.push(P.clipTexto({ texto: "{precio}", ini: 3, dur: 3, alFinal: true, y: 0.86, tam: 96, caja: true, cajaColor: "#9A72B5", color: "#ffffff", animEntrada: "subir" }));
    p.subs.estilo = { ...p.subs.estilo, anim: "pop", y: 0.7, mayus: false };
    p.relleno = { zoomLento: 0.4, animEntrada: "aparecer" };
  }),
  base("Historia con voz", (p) => {
    p.subs.estilo = { ...p.subs.estilo, caja: true, y: 0.66, porPalabra: true };
    p.relleno = { zoomLento: 0.25, ajuste: "ajustar" };
  }),
];

/** Corta un texto con muchos guiones: separados por una línea con --- (o por títulos "1.", "2."...). */
export function separarGuiones(texto) {
  const partes = texto.split(/\n\s*-{3,}\s*\n/).map(x => x.trim()).filter(Boolean);
  return partes.map((g, i) => {
    const lineas = g.split("\n");
    // si la primera línea es corta y no termina en punto, es el título
    let titulo = "", guion = g, precio = "";
    if (lineas.length > 1 && lineas[0].length < 90 && !/[.!?]$/.test(lineas[0].trim())) { titulo = lineas[0].replace(/^#+\s*|^\d+[.)]\s*/, "").trim(); guion = lineas.slice(1).join("\n").trim(); }
    if (titulo.includes("|")) { [titulo, precio] = titulo.split("|").map(x => x.trim()); }
    return { titulo: titulo || `Video ${i + 1}`, guion, precio, voz: null, medios: [] };
  });
}

/**
 * Arma un proyecto a partir de una plantilla y un video de la tanda.
 * item: { titulo, precio, guion, voz: File|null, medios: File[] }
 */
export async function armarUno(plantilla, item, n, progreso = () => {}) {
  const p = JSON.parse(JSON.stringify(plantilla));
  p.id = P.uid(); p.nombre = item.titulo || `${plantilla.nombre} ${n}`; p.esPlantilla = false; p.incluida = false; p.creado = p.editado = Date.now();
  const principal = p.pistas.find(x => x.tipo === "visual");
  const pVoz = p.pistas.find(x => x.tipo === "audio" && x.nombre === "Voz") || p.pistas.find(x => x.tipo === "audio");
  // voz
  let largo = 0, vozClip = null;
  if (item.voz) {
    progreso("Subiendo la voz…");
    const m = await M.importar(item.voz);
    const vieja = pVoz.clips[0];
    vozClip = P.clipBase("audio", { medioId: m.id, ini: 0, dur: m.dur, vel: vieja?.vel || 1, limpieza: vieja?.limpieza || false, vol: vieja?.vol ?? 1 });
    vozClip.dur = m.dur / vozClip.vel;
    pVoz.clips = [vozClip];
    largo = vozClip.dur;
  }
  // fotos y videos en la pista principal, repartidos en lo que dura la voz
  if (item.medios?.length) {
    const fichas = [];
    for (const f of item.medios) { progreso(`Subiendo ${fichas.length + 1} de ${item.medios.length}…`); fichas.push(await M.importar(f)); }
    const molde = principal.clips[0] || {};
    const relleno = p.relleno || {};
    const total = largo || fichas.reduce((s, m) => s + (m.tipo === "video" ? m.dur : 3), 0);
    const fotos = fichas.filter(m => m.tipo === "imagen").length, vids = fichas.filter(m => m.tipo === "video");
    const durVids = vids.reduce((s, m) => s + m.dur, 0);
    const porFoto = fotos ? Math.max(2, (total - Math.min(durVids, total * 0.6)) / fotos) : 0;
    let t = 0;
    principal.clips = [];
    for (const m of fichas) {
      if (m.tipo === "audio") continue;
      let dur = m.tipo === "video" ? Math.min(m.dur, Math.max(1, total - t)) : porFoto;
      if (largo) dur = Math.min(dur, largo - t);
      const c = P.clipBase(m.tipo, { medioId: m.id, ini: t, dur, filtro: JSON.parse(JSON.stringify(molde.filtro || P.clipBase("imagen").filtro)),
        ajuste: molde.ajuste || relleno.ajuste || "llenar", zoomLento: (m.tipo === "imagen" ? (molde.zoomLento ?? relleno.zoomLento ?? 0.3) : 0) * (principal.clips.length % 2 ? -1 : 1),
        animEntrada: molde.animEntrada || relleno.animEntrada || "", vol: m.tipo === "video" && item.voz ? 0 : 1 });
      principal.clips.push(c); t += dur;
      if (largo && t >= largo) break;
    }
    // si sobra voz, repetir las fotos hasta cubrirla
    if (largo && t < largo - 0.2 && principal.clips.length) {
      let i = 0;
      while (t < largo - 0.2 && i < 200) { const b = JSON.parse(JSON.stringify(principal.clips[i % principal.clips.length])); b.id = P.uid(); b.ini = t; b.dur = Math.min(b.dur, largo - t); principal.clips.push(b); t += b.dur; i++; }
    }
    if (!largo) largo = t;
  }
  if (!largo) largo = Math.max(3, ...p.pistas.flatMap(pi => pi.clips.map(c => c.ini + c.dur)));
  // textos con {titulo}, {precio} y {n}; lo fijo se estira a todo el video si era así en la plantilla
  const fin0 = Math.max(0.1, ...plantilla.pistas.flatMap(pi => pi.clips.map(c => c.ini + c.dur)));
  for (const pi of p.pistas) for (const c of pi.clips) {
    if (pi === principal || pi === pVoz) continue;
    if (c.tipo === "texto") c.texto = c.texto.replace(/\{titulo\}/gi, item.titulo || "").replace(/\{precio\}/gi, item.precio || "").replace(/\{n\}/gi, String(n));
    if (c.alFinal || c.tipo === "audio" || (!plantilla.incluida && Math.abs(c.ini + c.dur - fin0) < 0.05)) c.dur = Math.max(0.3, largo - c.ini); // música y lo que llegaba al final
    if (c.ini >= largo) c.ini = Math.max(0, largo - c.dur);
    if (c.ini + c.dur > largo) c.dur = Math.max(0.3, largo - c.ini);
  }
  // subtítulos sincronizados con la voz
  p.subs.guion = item.guion || "";
  p.subs.items = [];
  if (item.guion?.trim()) {
    if (vozClip) {
      progreso("Acomodando los subtítulos…");
      const buf = await M.sonido(vozClip.medioId);
      if (buf) {
        const canal = buf.getChannelData(0);
        const its = S.sincronizar(item.guion, canal, buf.sampleRate, buf.duration, p.subs.palabras || 5);
        p.subs.items = its.map(s => ({ texto: s.texto, ini: s.ini / vozClip.vel, fin: s.fin / vozClip.vel }));
        p.subs.vozClip = vozClip.id;
      }
    } else p.subs.items = S.repartir(item.guion, largo, p.subs.palabras || 5);
  }
  delete p.relleno;
  await P.guardarProyecto(p);
  return p;
}
