// Arma el MP4 cuadro por cuadro, en el mismo dispositivo.
import * as M from "./medios.js";
import * as R from "./render.js";
import * as MV from "./movimiento.js";
import * as LT from "./lottie.js";
import { mezclar } from "./audio.js";
import { duracionTotal, clipsPlanos } from "./proyecto.js";

const CALIDAD = { alta: 0.22, media: 0.12, liviana: 0.06 }; // bits por pixel por cuadro

async function elegirVideo(w, h, fps, bitrate) {
  const lista = [
    ["avc", "avc1.640033"], ["avc", "avc1.640028"], ["avc", "avc1.4d0033"], ["avc", "avc1.4d0028"], ["avc", "avc1.420033"], ["avc", "avc1.42e01f"],
    ["vp9", "vp09.00.40.08"], ["vp9", "vp09.00.31.08"], ["av1", "av01.0.08M.08"],
  ];
  for (const [tipo, codec] of lista) {
    const c = { codec, width: w, height: h, bitrate, framerate: fps };
    if (tipo === "avc") c.avc = { format: "avc" };
    try { if ((await VideoEncoder.isConfigSupported(c)).supported) return { tipo, cfg: c }; } catch {}
  }
  return null;
}
async function elegirAudio(sr) {
  for (const [tipo, codec] of [["aac", "mp4a.40.2"], ["opus", "opus"]]) {
    const c = { codec, sampleRate: sr, numberOfChannels: 2, bitrate: 160000 };
    try { if ((await AudioEncoder.isConfigSupported(c)).supported) return { tipo, cfg: c }; } catch {}
  }
  return null;
}

function buscar(v, t) {
  return new Promise((ok) => {
    if (Math.abs(v.currentTime - t) < 0.001 && v.readyState >= 2) return ok();
    const listo = () => { v.removeEventListener("seeked", listo); clearTimeout(to); ok(); };
    const to = setTimeout(listo, 3000);
    v.addEventListener("seeked", listo);
    v.currentTime = t;
  });
}

/**
 * Exporta el proyecto. Devuelve un File MP4.
 * opciones: { calidad, desde, hasta, progreso(texto, 0..1), cancelado() }
 */
export async function exportar(proyecto, opciones = {}) {
  if (!window.VideoEncoder) throw new Error("Este navegador no puede armar videos. Probá con Chrome actualizado.");
  if (JSON.stringify(proyecto.pistas).includes('"tipo":"lottie"')) await LT.cargar();
  const { Muxer, ArrayBufferTarget } = await import("../vendor/mp4-muxer.mjs");
  const prog = opciones.progreso || (() => {});
  const W = proyecto.ancho - proyecto.ancho % 2, H = proyecto.alto - proyecto.alto % 2, FPS = proyecto.fps || 30;
  const desde = opciones.desde || 0;
  const hasta = opciones.hasta ?? duracionTotal(proyecto);
  const dur = Math.max(0.1, hasta - desde);
  const bitrate = Math.round(W * H * FPS * (CALIDAD[opciones.calidad] || CALIDAD.alta));
  const vid = await elegirVideo(W, H, FPS, bitrate);
  if (!vid) throw new Error("Este dispositivo no puede armar video de ese tamaño.");
  const SR = 48000;
  let sonido = null, aud = null;
  if (window.AudioEncoder) {
    const todo = await mezclar(proyecto, hasta, SR, (t) => prog(t, 0));
    if (todo) { aud = await elegirAudio(SR); sonido = aud ? todo : null; }
  }
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target, fastStart: "in-memory", firstTimestampBehavior: "offset",
    video: { codec: vid.tipo, width: W, height: H, frameRate: FPS },
    audio: sonido ? { codec: aud.tipo, numberOfChannels: 2, sampleRate: SR } : undefined,
  });
  let error = null;
  const venc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: e => { error = e; } });
  venc.configure(vid.cfg);

  const lienzo = document.createElement("canvas"); lienzo.width = W; lienzo.height = H;
  const ctx = lienzo.getContext("2d", { alpha: false });
  // reproductores propios para exportar, para no tocar los de la vista previa
  const propios = new Map();
  const videoExport = (clip) => {
    let v = propios.get(clip.id);
    if (!v) { v = document.createElement("video"); v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = M.urlDe(clip.medioId); propios.set(clip.id, v); }
    return v;
  };
  const total = Math.ceil(dur * FPS), fd = 1e6 / FPS;
  try {
    for (let i = 0; i < total; i++) {
      if (opciones.cancelado?.()) throw new Error("cancelado");
      if (error) throw error;
      const t = desde + i / FPS;
      // llevar cada video al cuadro justo
      const esperas = [];
      const quietos = new Map(MV.congeladosEn(proyecto, t).map(x => [x.c.id, x.lt]));
      const enUso = (c) => c.tipo === "video" && ((t >= c.ini && t < c.ini + c.dur) || quietos.has(c.id));
      const planos = clipsPlanos(proyecto).filter(x => x.pi.tipo === "visual" && !x.pi.oculta).map(x => x.c);
      for (const c of planos) {
        if (!enUso(c)) continue;
        const v = videoExport(c);
        if (v.readyState < 1) esperas.push(new Promise(ok => v.addEventListener("loadedmetadata", ok, { once: true })));
      }
      await Promise.all(esperas);
      const buscando = [];
      for (const c of planos) {
        if (!enUso(c)) continue;
        const v = videoExport(c);
        const lt = t >= c.ini && t < c.ini + c.dur ? t - c.ini : quietos.get(c.id);
        const ts = Math.min(v.duration - 0.001, MV.tiempoFuente(c, lt));
        buscando.push(buscar(v, ts));
      }
      await Promise.all(buscando);
      R.dibujarCuadro(ctx, proyecto, t, (c, lt) => {
        if (c.tipo === "lottie") return LT.fuente(c, lt);
        if (c.tipo === "imagen") { const img = M.imagen(c.medioId); return img ? { fuente: img, w: img.naturalWidth, h: img.naturalHeight } : null; }
        const v = propios.get(c.id); return v ? { fuente: v, w: v.videoWidth, h: v.videoHeight } : null;
      });
      const vf = new VideoFrame(lienzo, { timestamp: Math.round(i * fd), duration: Math.round(fd) });
      venc.encode(vf, { keyFrame: i % (FPS * 2) === 0 }); vf.close();
      while (venc.encodeQueueSize > 4) await new Promise(r => setTimeout(r, 2));
      if (i % 5 === 0) prog(`Armando el video… ${Math.round(i / total * 100)}%`, i / total);
    }
    await venc.flush(); venc.close();
    if (sonido) {
      prog("Sumando el sonido…", 0.99);
      const aenc = new AudioEncoder({ output: (c, m) => muxer.addAudioChunk(c, m), error: e => { error = e; } });
      aenc.configure(aud.cfg);
      const a0 = Math.floor(desde * SR), len = Math.min(sonido.length - a0, Math.ceil(dur * SR));
      const L = sonido.getChannelData(0), Rr = sonido.numberOfChannels > 1 ? sonido.getChannelData(1) : L, N = 1024;
      for (let off = 0; off < len; off += N) {
        const n = Math.min(N, len - off), d = new Float32Array(n * 2);
        d.set(L.subarray(a0 + off, a0 + off + n), 0); d.set(Rr.subarray(a0 + off, a0 + off + n), n);
        const ad = new AudioData({ format: "f32-planar", sampleRate: SR, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(off / SR * 1e6), data: d });
        aenc.encode(ad); ad.close();
        if (aenc.encodeQueueSize > 20) await new Promise(r => setTimeout(r, 1));
      }
      await aenc.flush(); aenc.close();
    }
    if (error) throw error;
    muxer.finalize();
  } finally {
    for (const v of propios.values()) { v.removeAttribute("src"); v.load(); }
    try { if (venc.state !== "closed") venc.close(); } catch {}
  }
  const nombre = (proyecto.nombre || "video").replace(/[\\/:*?"<>|]+/g, " ").trim() + ".mp4";
  return new File([target.buffer], nombre, { type: "video/mp4" });
}

/** Guarda un cuadro como imagen (para portadas). */
export async function cuadroPng(proyecto, t) {
  const c = document.createElement("canvas"); c.width = proyecto.ancho; c.height = proyecto.alto;
  R.dibujarCuadro(c.getContext("2d"), proyecto, t, R.fuenteVista);
  return new Promise(ok => c.toBlob(b => ok(new File([b], (proyecto.nombre || "cuadro") + ".png", { type: "image/png" })), "image/png"));
}
