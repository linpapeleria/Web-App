// Lo que cambia cuando Campos corre como app instalada en Android (Capacitor).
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

