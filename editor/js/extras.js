// Estilos de subtítulos, marcas de ritmo y efectos guardados (propios y en paquetes).
export const ESTILOS_SUBS = {
  clasico: { nombre: "Clásico", fuente: "DM Sans", tam: 76, color: "#ffffff", resalte: "#ffd23f", caja: true, cajaColor: "#000000", cajaOpac: 0.55, borde: 0, mayus: false, anim: "pop", porPalabra: true, cajaPalabra: false, palabraGrande: false, sombra: false },
  karaoke: { nombre: "Karaoke", tam: 84, color: "#ffffff", resalte: "#ffd23f", caja: false, borde: 2.2, bordeColor: "#000000", mayus: true, anim: "pop", porPalabra: true, cajaPalabra: false, palabraGrande: true, sombra: false },
  lin: { nombre: "Lin lavanda", tam: 78, color: "#ffffff", resalte: "#9A72B5", colorSobreCaja: "#ffffff", caja: false, borde: 1.2, bordeColor: "#2F2A36", mayus: false, anim: "pop", porPalabra: true, cajaPalabra: true, palabraGrande: false, sombra: true },
  impacto: { nombre: "Impacto", tam: 96, color: "#ffffff", resalte: "#00e5ff", caja: false, borde: 3, bordeColor: "#000000", mayus: true, anim: "pop", porPalabra: true, cajaPalabra: false, palabraGrande: true, sombra: true },
  caja: { nombre: "Palabra en caja", tam: 80, color: "#ffffff", resalte: "#ff4f8b", colorSobreCaja: "#ffffff", caja: false, borde: 0, mayus: false, anim: "subir", porPalabra: true, cajaPalabra: true, palabraGrande: false, sombra: true },
  minimal: { nombre: "Minimal", tam: 64, color: "#ffffff", resalte: "#ffffff", caja: false, borde: 0, mayus: false, anim: "", porPalabra: false, cajaPalabra: false, palabraGrande: false, sombra: true },
  pastel: { nombre: "Pastel", tam: 76, color: "#2F2A36", resalte: "#6B4D84", caja: true, cajaColor: "#F3D9DF", cajaOpac: 0.95, borde: 0, mayus: false, anim: "pop", porPalabra: true, cajaPalabra: false, palabraGrande: false, sombra: false },
};

/** Busca golpes (ritmo) en un sonido. Devuelve segundos. */
export function detectarRitmo(buf, desde = 0, hasta = buf.duration) {
  const sr = buf.sampleRate, d = buf.getChannelData(0), hop = Math.round(sr * 0.01), win = hop * 2;
  const i0 = Math.floor(desde * sr), i1 = Math.min(d.length, Math.floor(hasta * sr));
  const en = [];
  for (let i = i0; i + win < i1; i += hop) { let s = 0; for (let j = i; j < i + win; j += 2) s += d[j] * d[j]; en.push(Math.sqrt(s / (win / 2))); }
  // subida de energía comparada con el promedio cercano
  const flujo = en.map((v, i) => Math.max(0, v - (en[i - 1] ?? v)));
  const out = []; let ultimo = -1;
  for (let i = 0; i < flujo.length; i++) {
    let m = 0, n = 0; for (let j = Math.max(0, i - 40); j < Math.min(flujo.length, i + 40); j++) { m += flujo[j]; n++; }
    const umbral = (m / n) * 2.2 + 1e-4;
    const pico = flujo[i] > umbral && flujo[i] >= (flujo[i - 1] ?? 0) && flujo[i] >= (flujo[i + 1] ?? 0);
    const t = desde + i * hop / sr;
    if (pico && (ultimo < 0 || t - ultimo > 0.25)) { out.push(+t.toFixed(3)); ultimo = t; }
  }
  return out;
}

/* ---------- efectos guardados ---------- */
export const CAMPOS_EFECTO = ["animEntrada", "durEntrada", "animSalida", "durSalida", "animBucle", "bucleVel", "claves", "filtro", "mascara", "brillo", "zoomLento", "trans", "rampa", "croma", "grade"];
export function sacarEfecto(c, nombre) {
  const e = { nombre, version: 1 };
  for (const k of CAMPOS_EFECTO) if (c[k] !== undefined && c[k] !== "" && c[k] !== null) e[k] = JSON.parse(JSON.stringify(c[k]));
  // fotogramas clave relativos a la duración, así sirven en clips de otro largo
  if (e.claves?.length) e.claves = e.claves.map(k => ({ ...k, t: k.t / Math.max(0.01, c.dur) })), e.clavesRelativas = true;
  return e;
}
export function ponerEfecto(c, e) {
  for (const k of CAMPOS_EFECTO) if (e[k] !== undefined) c[k] = JSON.parse(JSON.stringify(e[k]));
  if (e.claves && e.clavesRelativas) c.claves = e.claves.map(k => ({ ...k, t: +(k.t * c.dur).toFixed(3) }));
  if (c.claves?.length) {
    // las posiciones del efecto se suman a donde ya estaba el clip
    const base = { x: c.x, y: c.y, escala: c.escala, rot: c.rot || 0, opac: c.opac };
    if (e.relativo) c.claves = c.claves.map(k => ({ ...k, x: base.x + (k.x - 0.5), y: base.y + (k.y - 0.5), escala: base.escala * k.escala, rot: base.rot + k.rot, opac: base.opac * k.opac }));
  }
}
const K = (t, x, y, escala, rot, opac, curva = "suave") => ({ t, x, y, escala, rot, opac, curva });
export const EFECTOS_INCLUIDOS = [
  { nombre: "Logo: rebote", relativo: true, clavesRelativas: true, claves: [K(0, .5, .5, .01, -20, 0, "rebote"), K(.18, .5, .5, 1, 0, 1), K(.85, .5, .5, 1, 0, 1, "entrar"), K(1, .5, .5, 1.4, 0, 0)] },
  { nombre: "Logo: giro y brillo", relativo: true, clavesRelativas: true, brillo: 0.45, claves: [K(0, .5, .5, .3, -360, 0, "salir"), K(.3, .5, .5, 1, 0, 1), K(1, .5, .5, 1.05, 0, 1)] },
  { nombre: "Logo: zoom suave", relativo: true, clavesRelativas: true, claves: [K(0, .5, .5, .85, 0, 0, "salir"), K(.25, .5, .5, 1, 0, 1, "lineal"), K(1, .5, .5, 1.12, 0, 1)] },
  { nombre: "Logo: latido", relativo: true, animEntrada: "pop", animBucle: "latido", bucleVel: 1.2, brillo: 0.25 },
  { nombre: "Entra desde abajo y flota", relativo: true, clavesRelativas: true, animBucle: "flotar", claves: [K(0, .5, 1.1, 1, 0, 0, "salir"), K(.2, .5, .5, 1, 0, 1)] },
  { nombre: "Ken Burns", relativo: true, clavesRelativas: true, claves: [K(0, .46, .5, 1, 0, 1, "lineal"), K(1, .54, .48, 1.18, 0, 1)] },
  { nombre: "Sacudón", relativo: true, animEntrada: "flash", animBucle: "temblor", bucleVel: 1.5 },
  { nombre: "Recuerdo (vintage)", filtro: { preset: "vintage", brillo: 0, contraste: 0, saturacion: 0, temperatura: 0, tono: 0, desenfoque: 0, vineta: 0, grano: 0 }, animEntrada: "desenfocar", durEntrada: 0.8 },
];
