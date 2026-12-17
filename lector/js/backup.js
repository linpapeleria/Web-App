// Copia de seguridad: todos los cuadernos en un solo archivo .zip (sin compresión, los PDF ya vienen comprimidos).
// Adentro: cuadernos.json (nombres, marcadores, etc.) y una carpeta pdf/ con cada cuaderno.
import * as store from "./store.js";

const FORMAT = "cuaderno-lin-copia";
const enc = new TextEncoder(), dec = new TextDecoder();

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crc32(bytes) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function dosTime(d) {
  return { time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
           date: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate() };
}

function makeZip(entries) {
  const parts = [], central = [];
  let offset = 0;
  const { time, date } = dosTime(new Date());
  for (const { name, data } of entries) {
    const nm = enc.encode(name), crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
    h.setUint16(10, time, true); h.setUint16(12, date, true); h.setUint32(14, crc, true);
    h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nm.length, true); h.setUint16(28, 0, true);
    parts.push(h.buffer, nm, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
    c.setUint16(12, time, true); c.setUint16(14, date, true); c.setUint32(16, crc, true);
    c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, nm.length, true);
    c.setUint32(42, offset, true);
    central.push(c.buffer, nm);
    offset += 30 + nm.length + data.length;
  }
  const cdSize = central.reduce((s, p) => s + p.byteLength, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, entries.length, true); e.setUint16(10, entries.length, true);
  e.setUint32(12, cdSize, true); e.setUint32(16, offset, true);
  return new Blob([...parts, ...central, e.buffer], { type: "application/zip" });
}

function readZip(buf) {
  const v = new DataView(buf), u8 = new Uint8Array(buf), out = new Map();
  let p = buf.byteLength - 22;
  while (p >= 0 && v.getUint32(p, true) !== 0x06054b50) p--;
  if (p < 0) throw new Error("no es un archivo de copia válido");
  const count = v.getUint16(p + 10, true);
  let c = v.getUint32(p + 16, true);
  for (let i = 0; i < count; i++) {
    if (v.getUint32(c, true) !== 0x02014b50) throw new Error("archivo dañado");
    const method = v.getUint16(c + 10, true), size = v.getUint32(c + 20, true);
    const nl = v.getUint16(c + 28, true), xl = v.getUint16(c + 30, true), cl = v.getUint16(c + 32, true);
    const local = v.getUint32(c + 42, true);
    const name = dec.decode(u8.subarray(c + 46, c + 46 + nl));
    if (method !== 0) throw new Error("este archivo no lo hizo el Cuaderno");
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    out.set(name, u8.slice(start, start + size));
    c += 46 + nl + xl + cl;
  }
  return out;
}

/** Arma la copia con todos los cuadernos. Devuelve { blob, count }. */
export async function createBackup(onProgress) {
  const docs = await store.listDocs();
  const entries = [], list = [], media = [];
  for (let i = 0; i < docs.length; i++) {
    onProgress?.(i + 1, docs.length);
    const blob = await store.getFile(docs[i].id);
    if (!blob) continue;
    entries.push({ name: `pdf/${docs[i].id}.pdf`, data: new Uint8Array(await blob.arrayBuffer()) });
    list.push(docs[i]);
    // las notas de voz y los videos de cada hoja
    for (const key of [...(docs[i].audios || []).map(a => "audio:" + a.id), ...(docs[i].videos || []).map(v => "video:" + v.id)]) {
      const m = await store.getFile(key).catch(() => null); if (!m) continue;
      const nm = `media/${key.replace(":", "_")}`;
      entries.push({ name: nm, data: new Uint8Array(await m.arrayBuffer()) });
      media.push({ key, name: nm, type: m.type || "" });
    }
  }
  // las letras que subió cada persona también viajan en la copia
  const fonts = [];
  for (const f of (await store.getPref("myFonts", [])) || []) {
    if (!f?.blob) continue;
    entries.push({ name: `letras/${f.id}`, data: new Uint8Array(await f.blob.arrayBuffer()) });
    fonts.push({ id: f.id, name: f.name, type: f.blob.type || "" });
  }
  const manifest = { format: FORMAT, version: 1, created: new Date().toISOString(), docs: list, fonts, media };
  entries.unshift({ name: "cuadernos.json", data: enc.encode(JSON.stringify(manifest)) });
  return { blob: makeZip(entries), count: list.length };
}

/** Recupera una copia. No borra nada: suma los cuadernos que falten. Devuelve { added, skipped }. */
export async function restoreBackup(file, onProgress) {
  const files = readZip(await file.arrayBuffer());
  const raw = files.get("cuadernos.json");
  if (!raw) throw new Error("no es una copia del Cuaderno Todo en Uno");
  const manifest = JSON.parse(dec.decode(raw));
  if (manifest.format !== FORMAT) throw new Error("no es una copia del Cuaderno Todo en Uno");
  const current = new Map((await store.listDocs()).map(d => [d.id, d]));
  let added = 0, skipped = 0;
  for (let i = 0; i < manifest.docs.length; i++) {
    onProgress?.(i + 1, manifest.docs.length);
    const meta = manifest.docs[i], bytes = files.get(`pdf/${meta.id}.pdf`);
    if (!bytes) { skipped++; continue; }
    const mine = current.get(meta.id);
    if (mine && (mine.updated || 0) === (meta.updated || 0)) { skipped++; continue; } // ya está igual
    const doc = mine ? { ...meta, id: store.newId(), name: meta.name + " (de la copia)" } : { ...meta };
    await store.putFile(doc.id, bytes);
    await store.putDoc(doc);
    added++;
  }
  for (const m of manifest.media || []) {
    const data = files.get(m.name);
    if (!data || await store.getFile(m.key).catch(() => null)) continue;
    await store.putFile(m.key, new Blob([data], { type: m.type || "" }));
  }
  const have = (await store.getPref("myFonts", [])) || [];
  let fontsAdded = 0;
  for (const f of manifest.fonts || []) {
    const data = files.get(`letras/${f.id}`);
    if (!data || have.some(h => h.id === f.id)) continue;
    have.push({ id: f.id, name: f.name, blob: new Blob([data], { type: f.type || "" }) }); fontsAdded++;
  }
  if (fontsAdded) await store.setPref("myFonts", have);
  return { added, skipped, fontsAdded };
}
