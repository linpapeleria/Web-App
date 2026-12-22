// Lo que cambia cuando el editor corre como app instalada en Android (Capacitor).
export const NATIVO = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
const plug = (n) => window.Capacitor?.Plugins?.[n];

function aBase64(blob) {
  return new Promise((ok, mal) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1] || ""); r.onerror = () => mal(r.error); r.readAsDataURL(blob); });
}
function deBase64(b64, tipo) {
  const bin = atob(b64), u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return new Blob([u], { type: tipo || "application/octet-stream" });
}

/** Guarda o comparte un archivo. En la compu lo baja; en la app abre "Compartir". */
export async function guardarArchivo(blob, nombre) {
  if (!NATIVO) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = nombre;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    return;
  }
  const { Filesystem, Share } = window.Capacitor.Plugins;
  // de a pedazos, así un video largo no llena la memoria
  const PEDAZO = 3 * 1024 * 1024;
  for (let i = 0; i < blob.size; i += PEDAZO) {
    const data = await aBase64(blob.slice(i, i + PEDAZO));
    if (i === 0) await Filesystem.writeFile({ path: nombre, data, directory: "CACHE" });
    else await Filesystem.appendFile({ path: nombre, data, directory: "CACHE" });
  }
  const { uri } = await Filesystem.getUri({ path: nombre, directory: "CACHE" });
  try { await Share.share({ title: nombre, files: [uri], dialogTitle: "Guardar o enviar" }); }
  catch (e) { if (!/cancel/i.test(String(e?.message))) throw e; }
}

const UA = "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

/** Trae una página como texto. Solo funciona en la app (en el navegador lo frena la seguridad). */
export async function traerTexto(url) {
  const http = plug("CapacitorHttp");
  if (!NATIVO || !http) throw new Error("solo en la app");
  const r = await http.request({ url, method: "GET", headers: { "User-Agent": UA, "Accept-Language": "es-AR,es;q=0.9" }, responseType: "text" });
  if (r.status >= 400) throw new Error("La página respondió " + r.status);
  return typeof r.data === "string" ? r.data : JSON.stringify(r.data);
}
/** Trae un archivo (foto o video) como Blob. */
export async function traerArchivo(url, tipo) {
  const http = plug("CapacitorHttp");
  if (NATIVO && http) {
    const r = await http.request({ url, method: "GET", headers: { "User-Agent": UA }, responseType: "blob" });
    if (r.status >= 400) throw new Error("No se pudo bajar (" + r.status + ")");
    return deBase64(r.data, tipo || r.headers?.["Content-Type"] || r.headers?.["content-type"]);
  }
  const r = await fetch(url); if (!r.ok) throw new Error("No se pudo bajar"); return r.blob();
}

/** Lo que otra app compartió con el editor (un link o archivos). */
export async function leerCompartido() {
  if (!NATIVO) return null;
  const { Filesystem } = window.Capacitor.Plugins;
  try {
    const r = await Filesystem.readFile({ path: "compartido/pendiente.json", directory: "CACHE", encoding: "utf8" });
    await Filesystem.deleteFile({ path: "compartido/pendiente.json", directory: "CACHE" }).catch(() => {});
    const j = JSON.parse(r.data);
    const archivos = [];
    for (const a of j.archivos || []) {
      const f = await Filesystem.readFile({ path: a.path, directory: "CACHE" });
      archivos.push(new File([deBase64(f.data, a.tipo)], a.nombre, { type: a.tipo }));
      Filesystem.deleteFile({ path: a.path, directory: "CACHE" }).catch(() => {});
    }
    return { texto: j.texto || "", archivos };
  } catch { return null; }
}

/** Guarda varios archivos de una vez. En la app abre "Compartir" con todos juntos. */
export async function guardarVarios(archivos, alAvanzar = () => {}) {
  if (!NATIVO) {
    for (let i = 0; i < archivos.length; i++) { alAvanzar(i + 1); await guardarArchivo(archivos[i], archivos[i].name); await new Promise(r => setTimeout(r, 700)); }
    return;
  }
  const { Filesystem, Share } = window.Capacitor.Plugins;
  const uris = [];
  for (let i = 0; i < archivos.length; i++) {
    alAvanzar(i + 1);
    const f = archivos[i], PEDAZO = 3 * 1024 * 1024;
    for (let k = 0; k < f.size; k += PEDAZO) {
      const data = await aBase64(f.slice(k, k + PEDAZO));
      if (k === 0) await Filesystem.writeFile({ path: f.name, data, directory: "CACHE" }); else await Filesystem.appendFile({ path: f.name, data, directory: "CACHE" });
    }
    uris.push((await Filesystem.getUri({ path: f.name, directory: "CACHE" })).uri);
  }
  try { await Share.share({ title: "Tus videos", files: uris, dialogTitle: "Guardar o enviar los videos" }); }
  catch (e) { if (!/cancel/i.test(String(e?.message))) throw e; }
}
