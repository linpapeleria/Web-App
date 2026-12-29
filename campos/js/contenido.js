// Lee lo que está dibujado en una hoja (textos, formas, imágenes e íconos) para poder moverlo, borrarlo o cambiarlo.
// Cada cosa dibujada es un "elemento" con su caja en la hoja y lo necesario para volver a dibujarla en otro lugar.
import { PDFName, PDFDict, PDFArray, PDFRef, PDFNumber, PDFRawStream, PDFStream, PDFString, PDFHexString, decodePDFRawStream } from "../vendor/pdf-lib.esm.min.js";

const N = (s) => PDFName.of(s);
const latin1 = (u8) => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return s; };
const deLatin1 = (s) => { const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255; return u; };
export { latin1, deLatin1 };

function bytesDe(ctx, v) {
  const st = v instanceof PDFRef ? ctx.lookup(v) : v;
  try {
    if (st instanceof PDFRawStream) return decodePDFRawStream(st).decode();
    if (st instanceof PDFStream && st.getContents) return st.getContents();
  } catch {}
  return new Uint8Array();
}
/** Contenido de la hoja como texto (todas sus partes juntas). */
export function contenidoDe(page) {
  const ctx = page.doc.context;
  const c = page.node.get(N("Contents"));
  const v = c instanceof PDFRef ? ctx.lookup(c) : c;
  if (v instanceof PDFArray) return v.asArray().map((r) => latin1(bytesDe(ctx, r))).join("\n");
  if (v) return latin1(bytesDe(ctx, c));
  return "";
}
export function recursosDe(page) {
  let n = page.node, i = 0;
  while (n && i++ < 30) {
    const r = n.lookup(N("Resources"));
    if (r instanceof PDFDict) return r;
    n = n.lookup(N("Parent"));
  }
  return null;
}

/* ---------- lectura de las instrucciones ---------- */
const DELIM = new Set([40, 41, 60, 62, 91, 93, 123, 125, 47, 37]);
const BLANCO = new Set([0, 9, 10, 12, 13, 32]);
function* tokens(s) {
  let i = 0;
  const n = s.length;
  while (i < n) {
    const c = s.charCodeAt(i);
    if (BLANCO.has(c)) { i++; continue; }
    if (c === 37) { while (i < n && s[i] !== "\n" && s[i] !== "\r") i++; continue; }
    const ini = i;
    if (c === 40) { // (texto)
      let prof = 1; i++;
      while (i < n && prof) { const d = s[i]; if (d === "\\") i += 2; else { if (d === "(") prof++; else if (d === ")") prof--; i++; } }
      yield { t: "str", ini, fin: i }; continue;
    }
    if (c === 60) {
      if (s[i + 1] === "<") { yield { t: "<<", ini, fin: i + 2 }; i += 2; continue; }
      i++; while (i < n && s[i] !== ">") i++; i++;
      yield { t: "hex", ini, fin: i }; continue;
    }
    if (c === 62 && s[i + 1] === ">") { yield { t: ">>", ini, fin: i + 2 }; i += 2; continue; }
    if (c === 91 || c === 93) { yield { t: s[i], ini, fin: i + 1 }; i++; continue; }
    if (c === 47) { i++; while (i < n && !BLANCO.has(s.charCodeAt(i)) && !DELIM.has(s.charCodeAt(i))) i++; yield { t: "name", v: s.slice(ini + 1, i), ini, fin: i }; continue; }
    while (i < n && !BLANCO.has(s.charCodeAt(i)) && !DELIM.has(s.charCodeAt(i))) i++;
    if (i === ini) { i++; continue; }
    const w = s.slice(ini, i);
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(w)) { yield { t: "num", v: +w, ini, fin: i }; continue; }
    if (w === "BI") { // imagen dentro del contenido: hasta EI
      const m = /\sID[\s]/g; m.lastIndex = i; const r = m.exec(s);
      let j = r ? r.index + r[0].length : i;
      const e = /\sEI(\s|$)/g; e.lastIndex = j; const re = e.exec(s);
      i = re ? re.index + 3 : n;
      yield { t: "op", v: "BI", ini, fin: i }; continue;
    }
    yield { t: "op", v: w, ini, fin: i };
  }
}

/* ---------- matrices ---------- */
const mul = (a, b) => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]];
const ap = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const ID = [1, 0, 0, 1, 0, 0];
function inv(m) { const d = m[0] * m[3] - m[1] * m[2] || 1e-9; return [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d, (m[2] * m[5] - m[3] * m[4]) / d, (m[1] * m[4] - m[0] * m[5]) / d]; }
export { mul, ap, ID, cajaMatriz };
function cajaDe(pts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  return x0 === Infinity ? null : [x0, y0, x1, y1];
}
const cajaMatriz = (m, x0, y0, x1, y1) => cajaDe([ap(m, x0, y0), ap(m, x1, y0), ap(m, x0, y1), ap(m, x1, y1)]);

/* ---------- letras: anchos y texto legible ---------- */
function leerToUnicode(ctx, f) {
  const tu = f.get(N("ToUnicode"));
  if (!tu) return null;
  const s = latin1(bytesDe(ctx, tu)), mapa = new Map();
  const hex = (h) => parseInt(h, 16);
  const uni = (h) => { let o = ""; for (let i = 0; i + 3 < h.length + 1; i += 4) o += String.fromCharCode(parseInt(h.slice(i, i + 4).padEnd(4, "0"), 16)); return o; };
  for (const b of s.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) for (const m of b[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]*)>/g)) mapa.set(hex(m[1]), uni(m[2]));
  for (const b of s.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    for (const m of b[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(<([0-9a-fA-F]*)>|\[([^\]]*)\])/g)) {
      const a = hex(m[1]), z = hex(m[2]);
      if (m[4] !== undefined) { const base = parseInt(m[4].slice(-4) || "0", 16), pre = uni(m[4].slice(0, -4)); for (let c = a; c <= z && c - a < 4096; c++) mapa.set(c, pre + String.fromCharCode(base + c - a)); }
      else { const lista = [...m[5].matchAll(/<([0-9a-fA-F]*)>/g)].map((x) => uni(x[1])); for (let c = a; c <= z; c++) mapa.set(c, lista[c - a] || ""); }
    }
  }
  return mapa;
}
export function infoLetra(ctx, recursos, nombre, cache) {
  if (cache.has(nombre)) return cache.get(nombre);
  const fonts = recursos?.lookup(N("Font"));
  const f = fonts instanceof PDFDict ? fonts.lookup(N(nombre)) : null;
  const info = { dos: false, anchos: new Map(), defecto: 500, uni: null, base: "" };
  if (f instanceof PDFDict) {
    const st = f.lookup(N("Subtype"));
    info.base = (f.lookup(N("BaseFont")) || "").toString().replace(/^\//, "");
    if (st && st.toString() === "/Type0") {
      info.dos = true;
      const ds = f.lookup(N("DescendantFonts"));
      const d = ds instanceof PDFArray ? ctx.lookup(ds.get(0)) : null;
      if (d instanceof PDFDict) {
        const dw = d.lookup(N("DW")); if (dw instanceof PDFNumber) info.defecto = dw.asNumber(); else info.defecto = 1000;
        const w = d.lookup(N("W"));
        if (w instanceof PDFArray) {
          const a = w.asArray().map((x) => (x instanceof PDFRef ? ctx.lookup(x) : x));
          for (let i = 0; i < a.length;) {
            const c = a[i]?.asNumber?.();
            if (a[i + 1] instanceof PDFArray) { a[i + 1].asArray().forEach((x, k) => info.anchos.set(c + k, (x instanceof PDFRef ? ctx.lookup(x) : x).asNumber())); i += 2; }
            else { const c2 = a[i + 1]?.asNumber?.(), ww = a[i + 2]?.asNumber?.(); for (let k = c; k <= c2 && k - c < 65536; k++) info.anchos.set(k, ww); i += 3; }
          }
        }
      }
    } else {
      const fc = f.lookup(N("FirstChar")), w = f.lookup(N("Widths"));
      if (fc instanceof PDFNumber && w instanceof PDFArray) w.asArray().forEach((x, k) => { const v = x instanceof PDFRef ? ctx.lookup(x) : x; info.anchos.set(fc.asNumber() + k, v?.asNumber?.() ?? 0); });
      else info.defecto = /courier/i.test(info.base) ? 600 : 500;
    }
    info.uni = leerToUnicode(ctx, f);
  }
  cache.set(nombre, info);
  return info;
}
function bytesDeTexto(s, tok) {
  const t = s.slice(tok.ini, tok.fin);
  if (tok.t === "hex") { const h = t.slice(1, -1).replace(/\s/g, ""); const o = []; for (let i = 0; i < h.length; i += 2) o.push(parseInt((h.slice(i, i + 2) + "0").slice(0, 2), 16)); return o; }
  const o = [], b = t.slice(1, -1);
  for (let i = 0; i < b.length; i++) {
    const c = b[i];
    if (c !== "\\") { o.push(c.charCodeAt(0) & 255); continue; }
    const d = b[++i];
    if (d === "n") o.push(10); else if (d === "r") o.push(13); else if (d === "t") o.push(9); else if (d === "b") o.push(8); else if (d === "f") o.push(12);
    else if (/[0-7]/.test(d)) { let k = d; while (k.length < 3 && /[0-7]/.test(b[i + 1])) k += b[++i]; o.push(parseInt(k, 8) & 255); }
    else if (d === "\r") { if (b[i + 1] === "\n") i++; }
    else if (d === "\n") {}
    else if (d !== undefined) o.push(d.charCodeAt(0) & 255);
  }
  return o;
}
export function medir(info, bytes, ts) {
  let w = 0, txt = "";
  const paso = info.dos ? 2 : 1;
  for (let i = 0; i < bytes.length; i += paso) {
    const code = info.dos ? (bytes[i] << 8) | (bytes[i + 1] ?? 0) : bytes[i];
    const gw = info.anchos.has(code) ? info.anchos.get(code) : info.defecto;
    w += (gw / 1000) * ts.tam + ts.tc + (!info.dos && code === 32 ? ts.tw : 0);
    txt += info.uni?.get(code) ?? (info.dos ? "" : String.fromCharCode(code));
  }
  return { w: w * (ts.tz / 100), txt };
}

/** Lee la hoja y devuelve la lista de elementos dibujados. */
export function analizar(page) {
  const ctx = page.doc.context, s = contenidoDe(page), recursos = recursosDe(page);
  const xo = recursos?.lookup(N("XObject"));
  const letras = new Map();
  const els = [];
  let ops = [], pila = [];
  let g = { clips: [], ctm: ID, fillCS: "", fill: "", strokeCS: "", stroke: "", lw: "", cap: "", join: "", ml: "", dash: "", ri: "", gs: [], letra: null, tam: 0, tc: 0, tw: 0, tz: 100, tl: 0, ts: 0, tr: 0 };
  let tm = ID, tlm = ID, enTexto = false, camino = [], iniCamino = -1, recorte = false;
  const crudo = (o) => s.slice(o.iniOp, o.fin);
  const copia = () => ({ ...g, gs: [...g.gs], clips: [...g.clips] });
  const nums = (os) => os.map((x) => x.v);
  for (const tk of tokens(s)) {
    if (tk.t !== "op") { ops.push(tk); continue; }
    const os = ops; ops = [];
    const o = { ...tk, iniOp: os.length ? os[0].ini : tk.ini };
    const v = tk.v;
    switch (v) {
      case "q": pila.push(copia()); break;
      case "Q": if (pila.length) g = pila.pop(); break;
      case "cm": if (os.length >= 6) g.ctm = mul(nums(os.slice(-6)), g.ctm); break;
      case "w": g.lw = crudo(o); g.lwv = os[0]?.v ?? 1; break;
      case "J": g.cap = crudo(o); break; case "j": g.join = crudo(o); break; case "M": g.ml = crudo(o); break;
      case "d": g.dash = crudo(o); break; case "ri": g.ri = crudo(o); break;
      case "gs": g.gs.push(crudo(o)); break;
      case "CS": g.strokeCS = crudo(o); g.stroke = ""; break; case "cs": g.fillCS = crudo(o); g.fill = ""; break;
      case "SC": case "SCN": g.stroke = crudo(o); break; case "sc": case "scn": g.fill = crudo(o); break;
      case "G": case "RG": case "K": g.stroke = crudo(o); g.strokeCS = ""; break;
      case "g": case "rg": case "k": g.fill = crudo(o); g.fillCS = ""; break;
      case "m": case "l": case "c": case "v": case "y": case "re": case "h": {
        if (iniCamino < 0) iniCamino = o.iniOp;
        const n = nums(os);
        if (v === "re") { const [x, y, w, h] = n; camino.push(ap(g.ctm, x, y), ap(g.ctm, x + w, y), ap(g.ctm, x, y + h), ap(g.ctm, x + w, y + h)); }
        else for (let i = 0; i + 1 < n.length; i += 2) camino.push(ap(g.ctm, n[i], n[i + 1]));
        break;
      }
      case "W": case "W*": recorte = true; break;
      case "S": case "s": case "f": case "F": case "f*": case "B": case "B*": case "b": case "b*": case "n": {
        if (recorte && iniCamino >= 0) g.clips.push({ ctm: g.ctm, ops: s.slice(iniCamino, o.fin) });
        if (v !== "n" && iniCamino >= 0 && camino.length) {
          let caja = cajaDe(camino);
          if (/[SsBb]/.test(v[0])) { const e = ((g.lwv ?? 1) * Math.hypot(g.ctm[0], g.ctm[1])) / 2; caja = [caja[0] - e, caja[1] - e, caja[2] + e, caja[3] + e]; }
          els.push({ tipo: "forma", rangos: [[iniCamino, o.fin]], caja, estado: copia(), recorte });
        }
        camino = []; iniCamino = -1; recorte = false;
        break;
      }
      case "BT": enTexto = true; tm = ID; tlm = ID; break;
      case "ET": enTexto = false; break;
      case "Tf": if (os.length >= 2) { g.letra = os[0].v; g.tam = os[1].v; g.tfCrudo = crudo(o); } break;
      case "Tc": g.tc = os[0]?.v ?? 0; break; case "Tw": g.tw = os[0]?.v ?? 0; break; case "Tz": g.tz = os[0]?.v ?? 100; break;
      case "TL": g.tl = os[0]?.v ?? 0; break; case "Ts": g.ts = os[0]?.v ?? 0; break; case "Tr": g.tr = os[0]?.v ?? 0; break;
      case "Td": case "TD": { const [x, y] = nums(os); if (v === "TD") g.tl = -y; tlm = mul([1, 0, 0, 1, x, y], tlm); tm = tlm; break; }
      case "Tm": if (os.length >= 6) { tlm = nums(os.slice(-6)); tm = tlm; } break;
      case "T*": tlm = mul([1, 0, 0, 1, 0, -g.tl], tlm); tm = tlm; break;
      case "Tj": case "'": case '"': case "TJ": {
        if (v === "'" || v === '"') { tlm = mul([1, 0, 0, 1, 0, -g.tl], tlm); tm = tlm; }
        if (v === '"') { g.tw = os[0]?.v ?? g.tw; g.tc = os[1]?.v ?? g.tc; }
        const info = infoLetra(ctx, recursos, g.letra, letras);
        let w = 0, txt = "", partes;
        const tsx = { tam: g.tam, tc: g.tc, tw: g.tw, tz: g.tz };
        if (v === "TJ") {
          partes = [];
          let enArr = false;
          for (const x of os) {
            if (x.t === "[") enArr = true; else if (x.t === "]") enArr = false;
            else if (x.t === "num") w -= (x.v / 1000) * g.tam * (g.tz / 100);
            else if (x.t === "str" || x.t === "hex") { const r = medir(info, bytesDeTexto(s, x), tsx); w += r.w; txt += r.txt; }
          }
          partes = s.slice(o.iniOp, tk.ini);
        } else {
          const str = os.filter((x) => x.t === "str" || x.t === "hex").pop();
          if (str) { const r = medir(info, bytesDeTexto(s, str), tsx); w = r.w; txt = r.txt; partes = s.slice(str.ini, str.fin); }
        }
        if (partes != null) {
          const trm = mul(tm, g.ctm), sube = g.ts;
          const caja = cajaMatriz(trm, Math.min(0, w), sube - 0.22 * g.tam, Math.max(0, w), sube + 0.8 * g.tam);
          const escala = Math.hypot(trm[2], trm[3]) * 1;
          els.push({ tipo: "texto", info, rangos: [[o.iniOp, o.fin]], caja, estado: copia(), seg: [{ tm: [...tm], op: v === "TJ" ? "TJ" : "Tj", arg: partes, trPrev: g.tr }], texto: txt, tamVisto: g.tam * escala, base: info.base, giro: Math.atan2(trm[1], trm[0]) });
        }
        tm = mul([1, 0, 0, 1, w, 0], tm);
        break;
      }
      case "Do": {
        const nombre = os[0]?.v;
        const x = xo instanceof PDFDict ? xo.lookup(N(nombre)) : null;
        if (x instanceof PDFStream) {
          const st = x.dict.lookup(N("Subtype"))?.toString();
          let caja;
          if (st === "/Form") {
            const bb = x.dict.lookup(N("BBox")), mx = x.dict.lookup(N("Matrix"));
            const b = bb instanceof PDFArray ? bb.asArray().map((n) => n.asNumber?.() ?? 0) : [0, 0, 1, 1];
            const M = mx instanceof PDFArray ? mx.asArray().map((n) => n.asNumber?.() ?? 0) : ID;
            caja = cajaMatriz(mul(M, g.ctm), Math.min(b[0], b[2]), Math.min(b[1], b[3]), Math.max(b[0], b[2]), Math.max(b[1], b[3]));
          } else caja = cajaMatriz(g.ctm, 0, 0, 1, 1);
          els.push({ tipo: st === "/Image" ? "imagen" : "grupo", rangos: [[o.iniOp, o.fin]], caja, estado: copia() });
        }
        break;
      }
      case "BI": els.push({ tipo: "imagen", rangos: [[o.ini, o.fin]], caja: cajaMatriz(g.ctm, 0, 0, 1, 1), estado: copia() }); break;
      default: break;
    }
  }
  // textos seguidos en la misma línea, con la misma letra, forman una sola línea
  const out = [];
  for (const e of els) {
    const p = out[out.length - 1];
    if (e.tipo === "texto" && p && p.tipo === "texto" && p.estado.letra === e.estado.letra && Math.abs(p.estado.tam - e.estado.tam) < 0.01 &&
      Math.abs(p.caja[1] - e.caja[1]) < Math.max(1, (p.caja[3] - p.caja[1]) * 0.25) && e.caja[0] - p.caja[2] < (p.caja[3] - p.caja[1]) * 1.2 && e.caja[0] > p.caja[0] - 1 &&
      p.estado.fill === e.estado.fill && p.estado.ctm.join() === e.estado.ctm.join()) {
      p.rangos.push(...e.rangos); p.seg.push(...e.seg); p.texto += e.texto;
      p.caja = [Math.min(p.caja[0], e.caja[0]), Math.min(p.caja[1], e.caja[1]), Math.max(p.caja[2], e.caja[2]), Math.max(p.caja[3], e.caja[3])];
      continue;
    }
    out.push(e);
  }
  out.forEach((e, i) => { e.n = i; });
  return { contenido: s, elementos: out };
}

/** Instrucciones para volver a dibujar un elemento corrido (dx, dy). */
export function redibujar(e, contenido, M = ID, cambio = null) {
  const g = e.estado;
  let o = `q ${M.map(f).join(" ")} cm\n`;
  for (const c of g.clips) o += `${c.ctm.map(f).join(" ")} cm\n${c.ops.replace(/\bW\*?\s*[nSsfFBb]\*?\s*$/, "").replace(/\s+$/, "")} W n\n${inv(c.ctm).map(f).join(" ")} cm\n`;
  o += g.ctm.map(f).join(" ") + " cm\n";
  for (const k of ["fillCS", "fill", "strokeCS", "stroke", "lw", "cap", "join", "ml", "dash", "ri"]) if (g[k]) o += g[k] + "\n";
  for (const x of g.gs) o += x + "\n";
  if (cambio?.color) o += cambio.color + "\n";
  if (e.tipo === "texto" && cambio?.lineas) {
    // texto nuevo: misma posición que el primer pedazo
    o += `BT\n${cambio.tf}\n${g.tc} Tc ${cambio.tw ?? g.tw} Tw ${g.tz} Tz ${f(cambio.interlineado)} TL ${g.ts} Ts ${cambio.color ? 0 : g.tr} Tr\n${e.seg[0].tm.map(f).join(" ")} Tm\n`;
    o += cambio.lineas.map((l, i) => (i ? "T* " : "") + l + " Tj").join("\n") + "\nET\n";
  } else if (e.tipo === "texto") {
    o += "BT\n" + (g.tfCrudo || "") + `\n${g.tc} Tc ${g.tw} Tw ${g.tz} Tz ${g.tl} TL ${g.ts} Ts ${cambio?.color ? 0 : g.tr} Tr\n`;
    for (const sg of e.seg) o += sg.tm.map(f).join(" ") + " Tm\n" + sg.arg + " " + sg.op + "\n";
    o += "ET\n";
  } else for (const [a, b] of e.rangos) o += contenido.slice(a, b) + "\n";
  return o + "Q\n";
}
const f = (n) => (+(+n).toFixed(4)).toString();

/** Contenido sin los elementos indicados (los textos quedan invisibles para no correr lo que sigue). */
export function sinElementos(contenido, elementos, quitar) {
  const cambios = [];
  for (const e of elementos) {
    if (!quitar.has(e.n)) continue;
    e.rangos.forEach(([a, b], i) => {
      if (e.tipo === "texto") cambios.push([a, b, `3 Tr ${contenido.slice(a, b)} ${e.seg[i]?.trPrev ?? 0} Tr`]);
      else cambios.push([a, b, ""]);
    });
  }
  cambios.sort((x, y) => y[0] - x[0]);
  let s = contenido;
  for (const [a, b, t] of cambios) s = s.slice(0, a) + t + s.slice(b);
  return s;
}
