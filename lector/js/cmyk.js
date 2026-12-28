// CMYK para imprenta (igual que en Arma tu cuaderno): conversión simple, sin perfil de color.
// Los colores dibujados en las hojas (renglones, tinta, textos, formas) pasan de RGB a CMYK en el PDF,
// y las imágenes JPG y las PNG sin transparencia rara se vuelven a guardar en CMYK.
import { PDFDocument, PDFName, PDFRawStream, PDFNumber, decodePDFRawStream } from "../vendor/pdf-lib.esm.min.js";

export function rgbToCmyk(r, g, b) {
  const k = 1 - Math.max(r, g, b);
  if (k >= 0.999) return [0, 0, 0, 1];
  return [(1 - r - k) / (1 - k), (1 - g - k) / (1 - k), (1 - b - k) / (1 - k), k];
}
const n4 = v => (Math.round(v * 10000) / 10000).toString();
export function cmykContent(text) {
  return text.replace(/(^|[\s\]])(-?\d*\.?\d+)\s+(-?\d*\.?\d+)\s+(-?\d*\.?\d+)\s+(rg|RG)(?=[\s\/\[(]|$)/g, (m, pre, r, g, b, op) =>
    pre + rgbToCmyk(+r, +g, +b).map(n4).join(" ") + (op === "rg" ? " k" : " K"));
}
const latin1 = u8 => { let s = ""; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return s; };
const fromLatin1 = s => { const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255; return u; };
async function deflate(u8) {
  const cs = new Blob([u8]).stream().pipeThrough(new CompressionStream("deflate"));
  return new Uint8Array(await new Response(cs).arrayBuffer());
}
const pxToCmyk = (d, stride, w, h) => {
  const out = new Uint8Array(w * h * 4);
  for (let i = 0, j = 0; j < out.length; i += stride, j += 4) {
    const [C, M, Y, K] = rgbToCmyk(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255);
    out[j] = C * 255 + 0.5; out[j + 1] = M * 255 + 0.5; out[j + 2] = Y * 255 + 0.5; out[j + 3] = K * 255 + 0.5;
  }
  return out;
};
async function jpegToCmyk(bytes) {
  const bmp = await createImageBitmap(new Blob([bytes], { type: "image/jpeg" }));
  const c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height;
  const g = c.getContext("2d"); g.drawImage(bmp, 0, 0); bmp.close?.();
  return { w: c.width, h: c.height, data: pxToCmyk(g.getImageData(0, 0, c.width, c.height).data, 4, c.width, c.height) };
}
/** Pasa un PDF a CMYK. onStep(texto) va contando por dónde va. */
export async function toCmyk(bytes, onStep = () => {}) {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false, ignoreEncryption: true });
  const N = n => PDFName.of(n), contents = new Set();
  for (const p of doc.getPages()) {
    const c = p.node.get(N("Contents"));
    if (!c) continue;
    const v = c.asArray ? c : doc.context.lookup(c);
    for (const r of v?.asArray ? v.asArray() : [c]) contents.add(r.toString());
  }
  let n = 0;
  for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    const d = obj.dict, sub = d.get(N("Subtype"));
    if (sub === N("Image")) {
      if (d.get(N("ColorSpace")) !== N("DeviceRGB")) continue;
      const filter = d.get(N("Filter")), w = d.get(N("Width"))?.asNumber?.(), h = d.get(N("Height"))?.asNumber?.();
      let px = null;
      try {
        if (filter === N("DCTDecode")) px = await jpegToCmyk(obj.contents);
        else if (filter === N("FlateDecode") && !d.get(N("DecodeParms")) && d.get(N("BitsPerComponent"))?.asNumber?.() === 8 && w && h) {
          const raw = decodePDFRawStream(obj).decode();
          if (raw.length >= w * h * 3) px = { w, h, data: pxToCmyk(raw, 3, w, h) };
        }
      } catch { px = null; }
      if (!px) continue;
      if (++n % 4 === 0) onStep(`Pasando las imágenes a CMYK (${n})…`);
      const keep = {}; for (const k of ["SMask", "Mask", "Interpolate", "Decode"]) { const v = d.get(N(k)); if (v && k !== "Decode") keep[k] = v; }
      const ns = PDFRawStream.of(doc.context.obj({ Type: "XObject", Subtype: "Image", Width: px.w, Height: px.h, ColorSpace: "DeviceCMYK", BitsPerComponent: 8, Filter: "FlateDecode", ...keep }), await deflate(px.data));
      ns.dict.set(N("Length"), PDFNumber.of(ns.contents.length));
      doc.context.assign(ref, ns);
      continue;
    }
    if (sub !== N("Form") && !contents.has(ref.toString())) continue; // contenidos de páginas y de dibujos (trazos, sellos, campos)
    let text; try { text = latin1(decodePDFRawStream(obj).decode()); } catch { continue; }
    if (!/\b(rg|RG)\b/.test(text)) continue;
    const out = await deflate(fromLatin1(cmykContent(text)));
    for (const k of ["Filter", "DecodeParms", "Length"]) d.delete(N(k));
    const ns = PDFRawStream.of(d, out);
    d.set(N("Filter"), N("FlateDecode")); d.set(N("Length"), PDFNumber.of(out.length));
    doc.context.assign(ref, ns);
  }
  return doc.save({ useObjectStreams: true });
}
