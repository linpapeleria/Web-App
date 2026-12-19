// Traer fotos y videos de un link (pensado para MercadoLibre). Funciona en la app de Android.
import { NATIVO, traerTexto, traerArchivo } from "./nativo.js";

const desescapar = (s) => s.replace(/\\u002F/gi, "/").replace(/\\\//g, "/").replace(/&amp;/g, "&");

/** Saca de una página: título, precio, fotos (las del producto primero) y videos. */
export function extraer(html, base = "") {
  const doc = new DOMParser().parseFromString(html, "text/html");
  let titulo = "", precio = "", moneda = "";
  const delProducto = [];
  doc.querySelectorAll('script[type="application/ld+json"]').forEach(s => {
    try {
      [].concat(JSON.parse(s.textContent)).flatMap(d => d["@graph"] || [d]).forEach(d => {
        if (!/Product/i.test(d["@type"])) return;
        titulo = titulo || d.name || "";
        [].concat(d.image || []).forEach(i => delProducto.push(typeof i === "string" ? i : i?.url));
        const o = [].concat(d.offers || [])[0];
        if (o) { precio = precio || o.price || o.lowPrice || ""; moneda = moneda || o.priceCurrency || ""; }
      });
    } catch {}
  });
  titulo = titulo || doc.querySelector('meta[property="og:title"]')?.content || doc.querySelector("h1")?.textContent?.trim() || doc.title || "";
  const og = doc.querySelector('meta[property="og:image"]')?.content;
  if (og) delProducto.push(og);
  const texto = desescapar(html);
  const fotos = new Map(); // clave -> {url, producto}
  const sumar = (u, producto) => {
    if (!u) return;
    try { u = new URL(desescapar(u), base || undefined).href; } catch { return; }
    const m = u.match(/^(https?:\/\/[^/]*mlstatic\.com\/)D_[A-Za-z0-9_]*?(\d{3,}-ML[A-Z]{1,2}\d+_\d+)-[A-Z]\.(webp|jpg|jpeg|png)/i);
    const clave = m ? m[2] : u.split("?")[0];
    const url = m ? `${m[1]}D_NQ_NP_2X_${m[2]}-F.${m[3]}` : u;
    const prev = fotos.get(clave);
    if (!prev) fotos.set(clave, { url, producto, original: u }); else if (producto) prev.producto = true;
  };
  delProducto.forEach(u => sumar(u, true));
  for (const m of texto.matchAll(/https?:\/\/http2\.mlstatic\.com\/D_[A-Za-z0-9_]*?\d{3,}-ML[A-Z]{1,2}\d+_\d+-[A-Z]\.(?:webp|jpg|jpeg|png)/gi)) sumar(m[0], false);
  // en páginas que no son de MercadoLibre, las imágenes comunes
  if (!/mlstatic/.test(texto)) doc.querySelectorAll("img[src]").forEach(i => sumar(i.getAttribute("src"), false));
  const videos = new Map();
  for (const m of texto.matchAll(/https?:\/\/[^"'\s<>()]+?\.(mp4|m3u8)(\?[^"'\s<>()]*)?/gi)) {
    const u = m[0]; if (!videos.has(u)) videos.set(u, { url: u, tipo: /m3u8/i.test(m[1]) ? "hls" : "video" });
  }
  const lista = [...fotos.values()].sort((a, b) => (b.producto ? 1 : 0) - (a.producto ? 1 : 0)).slice(0, 80);
  return {
    titulo: titulo.trim(),
    precio: precio ? `${moneda === "ARS" ? "$" : (moneda ? moneda + " " : "")}${Number(precio).toLocaleString("es-AR")}` : "",
    fotos: lista, videos: [...videos.values()].slice(0, 20),
  };
}

export async function leerPagina(url) {
  if (!NATIVO) throw new Error("En la compu usá el Bajador de multimedia. En la app del celu funciona pegando el link acá.");
  const html = await traerTexto(url);
  return extraer(html, url);
}

let muxCargado = null;
function cargarMux() {
  if (window.muxjs) return Promise.resolve();
  if (!muxCargado) muxCargado = new Promise((ok, mal) => { const s = document.createElement("script"); s.src = "vendor/mux.min.js"; s.onload = ok; s.onerror = mal; document.head.append(s); });
  return muxCargado;
}

/** Baja un video. Si viene por partes (HLS) lo arma en un MP4. */
export async function bajarVideo(v, progreso = () => {}) {
  if (v.tipo !== "hls") return traerArchivo(v.url, "video/mp4");
  const texto = async (u) => new TextDecoder().decode(await (await traerArchivo(u, "text/plain")).arrayBuffer());
  let lista = await texto(v.url), base = v.url;
  if (lista.includes("#EXT-X-STREAM-INF")) {
    const vars = []; let bw = 0;
    lista.split(/\r?\n/).forEach(l => { l = l.trim(); if (l.startsWith("#EXT-X-STREAM-INF")) bw = +(l.match(/BANDWIDTH=(\d+)/)?.[1] || 0); else if (l && !l.startsWith("#")) vars.push({ url: new URL(l, base).href, bw }); });
    vars.sort((a, b) => b.bw - a.bw); base = vars[0].url; lista = await texto(base);
  }
  if (/#EXT-X-KEY:METHOD=(?!NONE)/.test(lista)) throw new Error("Ese video está protegido");
  const partes = lista.split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith("#")).map(l => new URL(l, base).href);
  const mapa = lista.match(/#EXT-X-MAP:URI="([^"]+)"/);
  const trozos = [];
  if (mapa) trozos.push(new Uint8Array(await (await traerArchivo(new URL(mapa[1], base).href)).arrayBuffer()));
  for (let i = 0; i < partes.length; i++) { progreso(`Bajando video… ${i + 1} de ${partes.length}`); trozos.push(new Uint8Array(await (await traerArchivo(partes[i])).arrayBuffer())); }
  if (mapa) return new Blob(trozos, { type: "video/mp4" });
  await cargarMux();
  const tx = new window.muxjs.mp4.Transmuxer({ keepOriginalTimestamps: false });
  const salida = [];
  tx.on("data", seg => { if (!salida.length) salida.push(seg.initSegment); salida.push(seg.data); });
  trozos.forEach(t => tx.push(t)); tx.flush();
  if (!salida.length) throw new Error("No se pudo armar el video");
  return new Blob(salida, { type: "video/mp4" });
}

export async function bajarFoto(f) {
  try { return await traerArchivo(f.url, "image/jpeg"); }
  catch { return traerArchivo(f.original, "image/jpeg"); }
}
