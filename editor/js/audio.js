// Mezcla el sonido de todo el proyecto para exportar.
import * as M from "./medios.js";
import { clipsPlanos } from "./proyecto.js";

/** Cambia la duración de un sonido sin cambiar el tono (WSOLA). */
export function estirar(datos, factor) {
  if (Math.abs(factor - 1) < 0.01) return datos;
  const N = 2048, Hs = N / 2, Ha = Hs * factor, BUSCA = 256;
  const largo = Math.floor(datos.length / factor);
  const out = new Float32Array(largo + N), peso = new Float32Array(largo + N);
  const ventana = new Float32Array(N); for (let i = 0; i < N; i++) ventana[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);
  let prevFin = 0; // donde terminó el último pedazo copiado (para buscar continuidad)
  for (let k = 0, o = 0; o < largo; k++, o += Hs) {
    const ideal = Math.round(k * Ha);
    let mejor = ideal;
    if (k > 0) {
      const ref = prevFin; let max = -Infinity;
      for (let d = -BUSCA; d <= BUSCA; d += 2) {
        const p = ideal + d; if (p < 0 || p + N >= datos.length) continue;
        let s = 0; for (let j = 0; j < Hs; j += 4) s += datos[p + j] * (datos[ref + j] || 0);
        if (s > max) { max = s; mejor = p; }
      }
    }
    if (mejor + N > datos.length) mejor = Math.max(0, datos.length - N);
    for (let j = 0; j < N; j++) { const v = datos[mejor + j] || 0; out[o + j] += v * ventana[j]; peso[o + j] += ventana[j]; }
    prevFin = mejor + Hs;
  }
  for (let i = 0; i < largo; i++) if (peso[i] > 1e-3) out[i] /= peso[i];
  return out.subarray(0, largo);
}

function suenaClip(c) {
  return (c.tipo === "audio" || c.tipo === "video") && c.medioId && c.vol > 0 && !c.rampa && !c.invertir;
}

const VOZ_HZ = 50;
/** Cuánta voz hay en cada momento (0..1, suavizado), 50 veces por segundo. */
export function actividadVoz(clips, bufs, dur) {
  const n = Math.ceil(dur * VOZ_HZ) + 2, rms = new Float32Array(n);
  for (const c of clips) {
    const buf = bufs.get(c); if (!buf) continue;
    const d = buf.getChannelData(0), sr = buf.sampleRate, win = Math.round(sr / VOZ_HZ);
    const f0 = Math.max(0, Math.floor(c.ini * VOZ_HZ)), f1 = Math.min(n, Math.ceil((c.ini + c.dur) * VOZ_HZ));
    for (let f = f0; f < f1; f++) {
      const s0 = Math.floor(((c.entrada || 0) + (f / VOZ_HZ - c.ini) * (c.vel || 1)) * sr);
      if (s0 < 0 || s0 >= d.length) continue;
      let s = 0, m = 0; for (let j = s0; j < Math.min(d.length, s0 + win); j += 4) { s += d[j] * d[j]; m++; }
      rms[f] = Math.max(rms[f], Math.sqrt(s / Math.max(1, m)) * (c.vol ?? 1));
    }
  }
  const out = new Float32Array(n); let e = 0;
  // mirar un poco adelante para que baje justo antes de que empiece la voz
  const adelanto = Math.round(0.1 * VOZ_HZ);
  for (let f = 0; f < n; f++) {
    let hay = 0; for (let k = f; k < Math.min(n, f + adelanto); k++) if (rms[k] > 0.02) { hay = 1; break; }
    e += (hay - e) * (hay > e ? 1 / (0.12 * VOZ_HZ) : 1 / (0.5 * VOZ_HZ));
    out[f] = e;
  }
  return out;
}

/** Devuelve un AudioBuffer con todo mezclado, o null si no hay sonido. */
export async function mezclar(proyecto, dur, sr = 48000, progreso = () => {}) {
  const clips = [];
  for (const { c, pi } of clipsPlanos(proyecto)) if (!pi.muda && suenaClip(c)) clips.push(c);
  if (!clips.length) return null;
  const ctx = new OfflineAudioContext(2, Math.max(1, Math.ceil(dur * sr)), sr);
  let i = 0;
  const bufs = new Map();
  for (const c of clips) { progreso(`Preparando el sonido… ${++i} de ${clips.length}`); bufs.set(c, await M.sonido(c.medioId, ctx)); }
  const voz = clips.some(c => c.bajarConVoz > 0) ? actividadVoz(clips.filter(c => !(c.bajarConVoz > 0)), bufs, dur) : null;
  for (const c of clips) {
    const buf = bufs.get(c);
    if (!buf) continue;
    const a = Math.floor(c.entrada * buf.sampleRate), n = Math.floor(c.dur * c.vel * buf.sampleRate);
    const canales = Math.min(2, buf.numberOfChannels);
    let largo = 0; const partes = [];
    for (let ch = 0; ch < canales; ch++) {
      let d = buf.getChannelData(ch).subarray(a, Math.min(buf.length, a + n));
      if (c.vel !== 1) d = estirar(d, c.vel);
      partes.push(d); largo = Math.max(largo, d.length);
    }
    if (!largo) continue;
    const pedazo = ctx.createBuffer(canales, largo, buf.sampleRate);
    partes.forEach((d, ch) => pedazo.copyToChannel(d, ch));
    const src = ctx.createBufferSource(); src.buffer = pedazo;
    const g = ctx.createGain();
    const t0 = c.ini, t1 = c.ini + Math.min(c.dur, largo / buf.sampleRate);
    g.gain.setValueAtTime(c.fadeIn ? 0 : c.vol, t0);
    if (c.fadeIn) g.gain.linearRampToValueAtTime(c.vol, t0 + c.fadeIn);
    if (c.fadeOut) { g.gain.setValueAtTime(c.vol, Math.max(t0, t1 - c.fadeOut)); g.gain.linearRampToValueAtTime(0, t1); }
    let ultimo = src;
    if (c.limpieza) {
      const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 85;
      const pres = ctx.createBiquadFilter(); pres.type = "peaking"; pres.frequency.value = 3000; pres.gain.value = 3; pres.Q.value = 0.8;
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 12000;
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -26; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.2; comp.knee.value = 6;
      const mk = ctx.createGain(); mk.gain.value = 1.6;
      ultimo.connect(hp); hp.connect(pres); pres.connect(lp); lp.connect(comp); comp.connect(mk); ultimo = mk;
    }
    if (voz && c.bajarConVoz > 0) {
      // bajar la música cuando hay voz (ducking)
      const gd = ctx.createGain(), f0 = Math.floor(t0 * VOZ_HZ), f1 = Math.max(f0 + 2, Math.ceil(t1 * VOZ_HZ));
      const curva = new Float32Array(f1 - f0);
      for (let k = 0; k < curva.length; k++) curva[k] = 1 - c.bajarConVoz * (voz[f0 + k] || 0);
      gd.gain.setValueCurveAtTime(curva, f0 / VOZ_HZ, Math.max(0.05, (f1 - f0) / VOZ_HZ));
      ultimo.connect(gd); ultimo = gd;
    }
    ultimo.connect(g); g.connect(ctx.destination);
    src.start(t0, 0, t1 - t0);
  }
  progreso("Mezclando el sonido…");
  const res = await ctx.startRendering();
  // que no sature
  let pico = 0; for (let ch = 0; ch < res.numberOfChannels; ch++) { const d = res.getChannelData(ch); for (let k = 0; k < d.length; k += 7) pico = Math.max(pico, Math.abs(d[k])); }
  if (pico > 0.99) for (let ch = 0; ch < res.numberOfChannels; ch++) { const d = res.getChannelData(ch); const f = 0.98 / pico; for (let k = 0; k < d.length; k++) d[k] *= f; }
  return res;
}
