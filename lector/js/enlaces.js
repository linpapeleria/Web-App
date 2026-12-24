// Códigos QR: crearlos (para pegarlos en la hoja) y leerlos con la cámara, de una foto o de la hoja.
// Sin IA y sin internet: el generador y el lector vienen con la app (vendor/qrcode.mjs y vendor/jsQR.js).

let gen = null;
async function generator() {
  if (gen) return gen;
  const m = await import("../vendor/qrcode.mjs");
  gen = m.default;
  // con tildes y eñes: el texto va en UTF-8
  gen.stringToBytes = s => Array.from(new TextEncoder().encode(s));
  return gen;
}

/** Un QR como lienzo: módulos del color pedido sobre blanco, con el margen de rigor. */
export async function qrCanvas(text, { color = "#2F2A36", px = 12 } = {}) {
  const qrcode = await generator();
  const qr = qrcode(0, "M");
  qr.addData(text); qr.make();
  const n = qr.getModuleCount(), q = 4, size = (n + q * 2) * px;
  const c = document.createElement("canvas"); c.width = c.height = size;
  const g = c.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, size, size);
  g.fillStyle = color;
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (qr.isDark(r, k)) g.fillRect((k + q) * px, (r + q) * px, px, px);
  return c;
}

let jsqr = null;
async function decoder() {
  if (jsqr) return jsqr;
  await import("../vendor/jsQR.js");
  jsqr = self.jsQR;
  return jsqr;
}
/** Busca un QR en una imagen, un lienzo o un cuadro de video. Devuelve el texto o null. */
export async function readQr(src) {
  if ("BarcodeDetector" in self) {
    try {
      const det = new BarcodeDetector({ formats: ["qr_code"] });
      const found = await det.detect(src);
      if (found?.[0]?.rawValue) return found[0].rawValue;
    } catch {}
  }
  const w = src.videoWidth || src.naturalWidth || src.width, h = src.videoHeight || src.naturalHeight || src.height;
  if (!w || !h) return null;
  const k = Math.min(1, 1400 / Math.max(w, h));
  const c = document.createElement("canvas"); c.width = Math.round(w * k); c.height = Math.round(h * k);
  const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(src, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, c.height);
  const fn = await decoder();
  const r = fn(d.data, c.width, c.height, { inversionAttempts: "attemptBoth" });
  return r?.data || null;
}

/** Cámara en vivo hasta que aparece un QR. ui: { el, icon }. Devuelve el texto, o null si se cierra. */
export async function scanQrCamera(ui) {
  const { el } = ui;
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } }, audio: false });
  } catch (e) { return { err: e?.name === "NotAllowedError" ? "denied" : "nocam" }; }
  return new Promise(res => {
    const video = el("video", { class: "cam-video", playsinline: "", muted: "" });
    video.srcObject = stream; video.muted = true;
    let done = false, busy = false;
    const end = val => { if (done) return; done = true; stream.getTracks().forEach(t => t.stop()); wrap.remove(); res(val); };
    const wrap = el("div", { class: "cam-wrap qr-cam", role: "dialog", "aria-label": "Leer un código QR" },
      video,
      el("div", { class: "qr-aim", "aria-hidden": "true" }),
      el("p", { class: "cam-msg", text: "Apunta al código QR" }),
      el("div", { class: "cam-bar" }, el("button", { class: "btn ghost small", onclick: () => end(null) }, "Cancelar")));
    document.body.append(wrap);
    video.play().catch(() => {});
    const tick = async () => {
      if (done) return;
      if (!busy && video.readyState >= 2) {
        busy = true;
        try { const t = await readQr(video); if (t) { end({ text: t }); return; } } catch {}
        busy = false;
      }
      setTimeout(tick, 250);
    };
    tick();
    addEventListener("keydown", function k(e) { if (e.key === "Escape") { removeEventListener("keydown", k); end(null); } });
  });
}
