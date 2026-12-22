/* Abrir documentos de Word (.docx) y de texto (.txt): se pasan a un PDF con sus títulos,
   negritas, cursivas, listas, tablas e imágenes, y desde ahí se usan como cualquier cuaderno. */
import { PDFDocument, StandardFonts, rgb } from "../vendor/pdf-lib.esm.min.js";

/* ---------- leer un .zip (un .docx es un .zip) sin librerías ---------- */
async function unzip(buf) {
  const u8 = new Uint8Array(buf), dv = new DataView(buf);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error("no es un .docx");
  const n = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const files = new Map(), dec = new TextDecoder();
  for (let k = 0; k < n; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
    const nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true);
    const off = dv.getUint32(p + 42, true);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nl));
    files.set(name, { method, csize, off });
    p += 46 + nl + xl + cl;
  }
  const read = async name => {
    const f = files.get(name); if (!f) return null;
    const lnl = dv.getUint16(f.off + 26, true), lxl = dv.getUint16(f.off + 28, true);
    const data = u8.slice(f.off + 30 + lnl + lxl, f.off + 30 + lnl + lxl + f.csize);
    if (f.method === 0) return data;
    const ds = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(ds).arrayBuffer());
  };
  return { read, names: [...files.keys()] };
}

/* ---------- .docx a bloques ---------- */
const on = el => el && !["0", "false", "off"].includes(el.getAttribute("w:val") || "");
const kid = (el, name) => { for (const c of el?.children || []) if (c.nodeName === name) return c; return null; };

export async function docxBlocks(buf) {
  const z = await unzip(buf), dec = new TextDecoder();
  const xml = async n => { const b = await z.read(n); return b ? new DOMParser().parseFromString(dec.decode(b), "application/xml") : null; };
  const doc = await xml("word/document.xml");
  if (!doc) throw new Error("no es un .docx");
  const rels = new Map();
  const rx = await xml("word/_rels/document.xml.rels");
  for (const r of rx?.getElementsByTagName("Relationship") || []) rels.set(r.getAttribute("Id"), r.getAttribute("Target"));
  // listas numeradas o con viñetas
  const nums = new Map(), abs = new Map();
  const nx = await xml("word/numbering.xml");
  if (nx) {
    for (const a of nx.getElementsByTagName("w:abstractNum")) {
      const lv = {};
      for (const l of a.getElementsByTagName("w:lvl")) lv[l.getAttribute("w:ilvl")] = kid(l, "w:numFmt")?.getAttribute("w:val") || "bullet";
      abs.set(a.getAttribute("w:abstractNumId"), lv);
    }
    for (const n of nx.getElementsByTagName("w:num")) nums.set(n.getAttribute("w:numId"), abs.get(kid(n, "w:abstractNumId")?.getAttribute("w:val")) || {});
  }
  // estilos con nombre de título
  const styleName = new Map();
  const sx = await xml("word/styles.xml");
  const styleNum = new Map();
  for (const s of sx?.getElementsByTagName("w:style") || []) {
    styleName.set(s.getAttribute("w:styleId"), (kid(s, "w:name")?.getAttribute("w:val") || "").toLowerCase());
    const np = kid(kid(s, "w:pPr"), "w:numPr");
    if (np) styleNum.set(s.getAttribute("w:styleId"), { numId: kid(np, "w:numId")?.getAttribute("w:val"), il: +(kid(np, "w:ilvl")?.getAttribute("w:val") || 0) });
  }
  const counters = new Map();
  const images = new Map();
  const image = async id => {
    const t = rels.get(id); if (!t) return null;
    const path = t.startsWith("/") ? t.slice(1) : "word/" + t.replace(/^\.\//, "");
    if (!images.has(path)) images.set(path, z.read(path));
    const bytes = await images.get(path); if (!bytes) return null;
    const ext = path.split(".").pop().toLowerCase();
    return { bytes, ext };
  };

  const runsOf = async (p, blocks) => {
    const runs = [];
    for (const r of p.getElementsByTagName("w:r")) {
      let inBox = false; for (let a = r.parentNode; a && a !== p; a = a.parentNode) if (a.nodeName === "w:txbxContent") { inBox = true; break; }
      if (inBox) continue;
      const pr = kid(r, "w:rPr");
      const st = { b: on(kid(pr, "w:b")), i: on(kid(pr, "w:i")), u: !!kid(pr, "w:u") && kid(pr, "w:u").getAttribute("w:val") !== "none" };
      for (const c of r.children) {
        if (c.nodeName === "w:t") runs.push({ t: c.textContent, ...st });
        else if (c.nodeName === "w:tab") runs.push({ t: "    ", ...st });
        else if (c.nodeName === "w:br" || c.nodeName === "w:cr") runs.push({ br: true });
        else if (c.nodeName === "w:drawing" || c.nodeName === "w:pict") {
          const blip = c.getElementsByTagName("a:blip")[0] || c.getElementsByTagName("v:imagedata")[0];
          const id = blip?.getAttribute("r:embed") || blip?.getAttribute("r:id");
          const ext = c.getElementsByTagName("wp:extent")[0];
          const img = id && await image(id);
          if (img) blocks.push({ type: "img", ...img, w: ext ? +ext.getAttribute("cx") / 12700 : 0, h: ext ? +ext.getAttribute("cy") / 12700 : 0 });
        }
      }
    }
    return runs;
  };
  const para = async (p, out) => {
    const pr = kid(p, "w:pPr");
    const sid = kid(pr, "w:pStyle")?.getAttribute("w:val") || "";
    const sname = styleName.get(sid) || sid.toLowerCase();
    const align = kid(pr, "w:jc")?.getAttribute("w:val") || "left";
    const imgs = [];
    const runs = await runsOf(p, imgs);
    let type = "p", level = 0, marker = "";
    const hm = sname.match(/heading\s*(\d)|título\s*(\d)|titulo\s*(\d)/);
    if (sname === "title" || sname === "título" || sname === "titulo") type = "h1";
    else if (sname === "subtitle" || sname === "subtítulo") type = "h3";
    else if (hm) type = "h" + Math.min(3, +(hm[1] || hm[2] || hm[3]));
    const np = kid(pr, "w:numPr"), sn = styleNum.get(sid);
    if ((np || sn || /^list (bullet|number)/.test(sname)) && type === "p") {
      let numId = kid(np, "w:numId")?.getAttribute("w:val") || sn?.numId, il = np ? +(kid(np, "w:ilvl")?.getAttribute("w:val") || 0) : sn?.il || 0;
      if (!numId) numId = sname.startsWith("list number") ? "__num" : "__bul";
      if (numId === "__num") nums.set("__num", { [il]: "decimal" });
      if (numId && numId !== "0") {
        type = "li"; level = il;
        const fmt = (nums.get(numId) || {})[il] || "bullet";
        const key = numId + ":" + il;
        for (const k of counters.keys()) if (k.startsWith(numId + ":") && +k.split(":")[1] > il) counters.delete(k);
        const n = (counters.get(key) || 0) + 1; counters.set(key, n);
        marker = fmt === "decimal" ? n + "." : fmt === "lowerLetter" ? String.fromCharCode(96 + ((n - 1) % 26 + 1)) + ")" : fmt === "upperLetter" ? String.fromCharCode(64 + ((n - 1) % 26 + 1)) + ")" : fmt === "lowerRoman" || fmt === "upperRoman" ? roman(n, fmt === "upperRoman") + "." : "•";
      }
    }
    out.push({ type, runs, align, level, marker });
    for (const im of imgs) out.push(im);
  };
  const blocks = [];
  const walk = async parent => {
    for (const c of parent.children) {
      if (c.nodeName === "w:p") await para(c, blocks);
      else if (c.nodeName === "w:tbl") {
        const rows = [];
        for (const tr of c.children) {
          if (tr.nodeName !== "w:tr") continue;
          const cells = [];
          for (const tc of tr.children) {
            if (tc.nodeName !== "w:tc") continue;
            const inner = [];
            for (const p of tc.getElementsByTagName("w:p")) await para(p, inner);
            cells.push(inner.filter(b => b.type !== "img").map(b => b.runs.map(r => r.br ? "\n" : r.t).join("")).join("\n"));
          }
          rows.push(cells);
        }
        if (rows.length) blocks.push({ type: "table", rows });
      } else if (c.nodeName === "w:sdt") { const sc = kid(c, "w:sdtContent"); if (sc) await walk(sc); }
    }
  };
  const body = doc.getElementsByTagName("w:body")[0];
  if (body) await walk(body);
  return blocks;
}
function roman(n, up) {
  const v = [[1000, "m"], [900, "cm"], [500, "d"], [400, "cd"], [100, "c"], [90, "xc"], [50, "l"], [40, "xl"], [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"]];
  let s = ""; for (const [k, r] of v) while (n >= k) { s += r; n -= k; }
  return up ? s.toUpperCase() : s;
}

/* ---------- .txt a bloques ---------- */
export function txtBlocks(buf) {
  let text;
  try { text = new TextDecoder("utf-8", { fatal: true }).decode(buf); } catch { text = new TextDecoder("windows-1252").decode(buf); }
  return text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split("\n").map(l => ({ type: "p", runs: [{ t: l.replace(/\t/g, "    ") }], align: "left" }));
}

/* ---------- bloques a PDF ---------- */
export async function blocksToPdf(blocks, size = [595.28, 841.89]) {
  const pdf = await PDFDocument.create();
  const F = {
    r: await pdf.embedFont(StandardFonts.Helvetica), b: await pdf.embedFont(StandardFonts.HelveticaBold),
    i: await pdf.embedFont(StandardFonts.HelveticaOblique), bi: await pdf.embedFont(StandardFonts.HelveticaBoldOblique),
  };
  const [W, H] = size, M = 62, CW = W - 2 * M;
  const ok = new Map();
  const clean = s => {
    let o = "";
    for (const ch of s.replace(/[\u00A0\u2007\u202F]/g, " ").replace(/[\u2010\u2011]/g, "-")) {
      if (!ok.has(ch)) { try { F.r.encodeText(ch); ok.set(ch, true); } catch { ok.set(ch, false); } }
      o += ok.get(ch) ? ch : "";
    }
    return o;
  };
  const fontOf = (st, bold) => (st.b || bold) && st.i ? F.bi : (st.b || bold) ? F.b : st.i ? F.i : F.r;
  let page = null, y = 0;
  const newPage = () => { page = pdf.addPage([W, H]); y = H - M; };
  newPage();
  const need = h => { if (y - h < M) newPage(); };
  const ink = rgb(0.16, 0.14, 0.2);

  const paragraph = (blk) => {
    const sizes = { h1: 21, h2: 16.5, h3: 13.5, p: 11, li: 11 };
    const sz = sizes[blk.type] || 11, bold = /^h/.test(blk.type), lh = sz * 1.42;
    const indent = blk.type === "li" ? 16 + blk.level * 16 : 0;
    const width = CW - indent;
    // palabras con su estilo, partidas en renglones
    const lines = [[]]; let lw = 0;
    const words = [];
    for (const r of blk.runs) {
      if (r.br) { words.push({ br: true }); continue; }
      for (const part of clean(r.t).split(/(\s+)/)) if (part) words.push({ t: part, st: r });
    }
    for (const w of words) {
      if (w.br) { lines.push([]); lw = 0; continue; }
      const f = fontOf(w.st, bold), ww = f.widthOfTextAtSize(w.t, sz);
      const space = /^\s+$/.test(w.t);
      if (lw + ww > width && !space && lines[lines.length - 1].length) { lines.push([]); lw = 0; }
      if (space && !lines[lines.length - 1].length) continue;
      if (ww > width && !space) { // una palabra larguísima: se corta
        let s = "";
        for (const ch of w.t) { if (f.widthOfTextAtSize(s + ch, sz) > width) { lines[lines.length - 1].push({ t: s, st: w.st, w: f.widthOfTextAtSize(s, sz), f }); lines.push([]); s = ""; } s += ch; }
        const sw = f.widthOfTextAtSize(s, sz); lines[lines.length - 1].push({ t: s, st: w.st, w: sw, f }); lw = sw; continue;
      }
      lines[lines.length - 1].push({ t: w.t, st: w.st, w: ww, f }); lw += ww;
    }
    if (bold) y -= sz * 0.5;
    const empty = lines.every(l => !l.length);
    if (empty) { y -= lh * 0.75; return; }
    lines.forEach((ln, li) => {
      while (ln.length && /^\s+$/.test(ln[ln.length - 1].t)) ln.pop();
      need(lh);
      // lo que tiene el mismo estilo se escribe junto: los espacios sueltos quedaban angostos
      for (let k = ln.length - 1; k > 0; k--) if (ln[k].f === ln[k - 1].f && ln[k].st.u === ln[k - 1].st.u) { ln[k - 1] = { ...ln[k - 1], t: ln[k - 1].t + ln[k].t, w: ln[k - 1].w + ln[k].w }; ln.splice(k, 1); }
      for (const s of ln) s.w = s.f.widthOfTextAtSize(s.t, sz);
      const tw = ln.reduce((a, s) => a + s.w, 0);
      let x = M + indent + (blk.align === "center" ? (width - tw) / 2 : blk.align === "right" || blk.align === "end" ? width - tw : 0);
      const base = y - sz;
      if (li === 0 && blk.marker) page.drawText(clean(blk.marker), { x: M + indent - 14 - (blk.marker.length > 2 ? 8 : 0), y: base, size: sz, font: F.r, color: ink });
      for (const s of ln) {
        page.drawText(s.t, { x, y: base, size: sz, font: s.f, color: ink });
        if (s.st.u && !/^\s+$/.test(s.t)) page.drawLine({ start: { x, y: base - 1.5 }, end: { x: x + s.w, y: base - 1.5 }, thickness: 0.6, color: ink });
        x += s.w;
      }
      y -= lh;
    });
    y -= bold ? sz * 0.35 : 5;
  };

  const picture = async (blk) => {
    let img = null;
    try {
      if (blk.ext === "png") img = await pdf.embedPng(blk.bytes);
      else if (blk.ext === "jpg" || blk.ext === "jpeg") img = await pdf.embedJpg(blk.bytes);
      else if (["gif", "webp", "bmp"].includes(blk.ext)) {
        const bmp = await createImageBitmap(new Blob([blk.bytes]));
        const c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height; c.getContext("2d").drawImage(bmp, 0, 0);
        img = await pdf.embedPng(new Uint8Array(await (await new Promise(r => c.toBlob(r, "image/png"))).arrayBuffer()));
      }
    } catch { img = null; }
    if (!img) return;
    let w = blk.w || img.width * 0.75, h = blk.h || img.height * 0.75;
    const k = Math.min(1, CW / w, (H - 2 * M) / h); w *= k; h *= k;
    need(h + 6);
    page.drawImage(img, { x: M + (CW - w) / 2, y: y - h, width: w, height: h });
    y -= h + 8;
  };

  const table = (blk) => {
    const cols = Math.max(...blk.rows.map(r => r.length)), cw = CW / cols, sz = 10, lh = sz * 1.35, pad = 5;
    const wrap = (text, width) => {
      const out = [];
      for (const para of clean(text).split("\n")) {
        let cur = "";
        for (const w of para.split(/(\s+)/)) {
          if (!w) continue;
          if (F.r.widthOfTextAtSize(cur + w, sz) > width && cur.trim()) { out.push(cur.trimEnd()); cur = /^\s+$/.test(w) ? "" : w; }
          else cur += w;
        }
        out.push(cur.trimEnd());
      }
      return out;
    };
    y -= 4;
    blk.rows.forEach((row, ri) => {
      const cells = Array.from({ length: cols }, (_, i) => wrap(row[i] || "", cw - 2 * pad));
      const rh = Math.max(...cells.map(c => c.length)) * lh + 2 * pad;
      need(rh);
      cells.forEach((lines, ci) => {
        const x = M + ci * cw;
        page.drawRectangle({ x, y: y - rh, width: cw, height: rh, borderColor: rgb(0.72, 0.68, 0.76), borderWidth: 0.6, color: ri === 0 ? rgb(0.96, 0.94, 0.97) : undefined });
        lines.forEach((t, li) => { if (t) page.drawText(t, { x: x + pad, y: y - pad - (li + 1) * lh + 3, size: sz, font: ri === 0 ? F.b : F.r, color: ink }); });
      });
      y -= rh;
    });
    y -= 10;
  };

  for (const blk of blocks) {
    if (blk.type === "img") await picture(blk);
    else if (blk.type === "table") table(blk);
    else paragraph(blk);
  }
  return await pdf.save();
}

export async function fileToPdf(file) {
  const buf = await file.arrayBuffer();
  const blocks = /\.docx$/i.test(file.name) || /wordprocessingml/.test(file.type) ? await docxBlocks(buf) : txtBlocks(buf);
  return await blocksToPdf(blocks);
}
