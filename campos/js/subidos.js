// Subidos: tus SVG, imágenes y letras, guardados en el aparato para usarlos en cualquier PDF.
let _db;
function db() {
  return _db ||= new Promise((ok, mal) => {
    const r = indexedDB.open("pdf-todo-en-uno-subidos", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("subidos", { keyPath: "id" });
    r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error);
  });
}
async function tx(modo, fn) {
  const d = await db();
  return new Promise((ok, mal) => { const t = d.transaction("subidos", modo); const r = fn(t.objectStore("subidos")); t.oncomplete = () => ok(r?.result); t.onerror = () => mal(t.error); });
}
export const lista = async () => ((await tx("readonly", (s) => s.getAll())) || []).sort((a, b) => b.fecha - a.fecha);
export const traer = (id) => tx("readonly", (s) => s.get(id));
export const guardar = (x) => tx("readwrite", (s) => s.put(x));
export const borrar = (id) => tx("readwrite", (s) => s.delete(id));

const aB64 = (u8) => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const id = () => "s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const ACEPTA = ".svg,image/svg+xml,image/png,image/jpeg,image/webp,image/gif,.ttf,.otf";
export const esSubible = (f) => /\.(svg|png|jpe?g|webp|gif|ttf|otf|woff2?)$/i.test(f.name) || /^image\//.test(f.type);
const esperar = (p, ms) => Promise.race([p, new Promise((_, mal) => setTimeout(() => mal(new Error("tardó")), ms))]);

/** Lee un archivo y lo deja listo para usar en el PDF. */
export async function leerArchivo(file) {
  const nombre = file.name.replace(/\.[^.]+$/, "");
  const base = { id: id(), nombre, fecha: Date.now() };
  if (/\.(woff2?)$/i.test(file.name)) throw new Error("Las letras tienen que ser TTF u OTF");
  if (/\.(ttf|otf)$/i.test(file.name)) {
    const u8 = new Uint8Array(await file.arrayBuffer());
    const familia = await nombreLetra(u8, nombre);
    await esperar(probarLetra(u8), 8000).catch(() => { throw new Error("Esa letra no se puede usar en un PDF"); });
    return { ...base, tipo: "letra", datos: aB64(u8), nombre: familia };
  }
  if (/\.svg$/i.test(file.name) || file.type === "image/svg+xml") {
    const texto = await file.text();
    const ver = "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(texto)));
    try { return { ...base, ...convertirSVG(texto), ver }; }
    catch (e) { console.warn("SVG como imagen:", e.message); return { ...base, ...(await aImagen(ver, true)), ver }; }
  }
  const url = URL.createObjectURL(file);
  try {
    const r = await aImagen(url, file.type === "image/png" || file.type === "image/gif" || file.type === "image/webp", file.type === "image/jpeg" ? file : null);
    return { ...base, ...r, ver: r.ver };
  } finally { URL.revokeObjectURL(url); }
}

async function cargarImagen(src) {
  const img = new Image(); img.decoding = "async"; img.src = src;
  await img.decode();
  return img;
}
/** Imagen a PNG o JPG (máximo 2400 px de lado). */
async function aImagen(src, transparente, original = null) {
  const img = await cargarImagen(src);
  let w = img.naturalWidth || 600, h = img.naturalHeight || 600;
  const esSvg = src.startsWith("data:image/svg");
  const max = 2400, k = esSvg ? Math.min(4, max / Math.max(w, h)) : Math.min(1, max / Math.max(w, h));
  const W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k));
  const ver = miniatura(img, w, h);
  if (original && k === 1) return { tipo: "jpg", datos: aB64(new Uint8Array(await original.arrayBuffer())), w, h, ver };
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d");
  if (!transparente) { g.fillStyle = "#fff"; g.fillRect(0, 0, W, H); }
  g.drawImage(img, 0, 0, W, H);
  const tipo = transparente ? "png" : "jpg";
  const url = c.toDataURL(tipo === "png" ? "image/png" : "image/jpeg", 0.92);
  return { tipo, datos: url.split(",")[1], w, h, ver };
}
function miniatura(img, w, h) {
  const k = Math.min(1, 240 / Math.max(w, h));
  const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/png");
}
async function nombreLetra(u8, porDefecto) {
  try {
    const { default: fontkit } = await import("../vendor/fontkit.esm.js");
    const f = fontkit.create(u8);
    return [f.familyName, f.subfamilyName && !/regular/i.test(f.subfamilyName) ? f.subfamilyName : ""].filter(Boolean).join(" ") || porDefecto;
  } catch { return porDefecto; }
}
/** Prueba que la letra se pueda poner en un PDF. */
async function probarLetra(u8) {
  const { PDFDocument } = await import("../vendor/pdf-lib.esm.min.js");
  const { default: fontkit } = await import("../vendor/fontkit.esm.js");
  const doc = await PDFDocument.create(); doc.registerFontkit(fontkit);
  const f = await doc.embedFont(u8, { subset: true });
  doc.addPage().drawText("Aá Ññ 123", { font: f, size: 12 });
  await doc.save();
}
const fuentesCargadas = new Set();
/** Para ver la letra en la app. */
export async function cargarLetra(s) {
  const fam = "sub-" + s.id;
  if (fuentesCargadas.has(fam)) return fam;
  try {
    const bin = atob(s.datos), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const ff = new FontFace(fam, u8); await ff.load(); document.fonts.add(ff); fuentesCargadas.add(fam);
  } catch {}
  return fam;
}

/* ---------- SVG a dibujo del PDF (queda vectorial) ---------- */
const f = (n) => (+(+n).toFixed(3)).toString();
export function convertirSVG(texto) {
  const parsed = new DOMParser().parseFromString(texto, "image/svg+xml");
  const raiz = parsed.documentElement;
  if (!raiz || raiz.nodeName.toLowerCase() !== "svg" || parsed.querySelector("parsererror")) throw new Error("no es un SVG");
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-10000px;top:0;width:10px;height:10px;overflow:hidden;opacity:0;pointer-events:none";
  const svg = document.importNode(raiz, true);
  host.append(svg); document.body.append(host);
  try {
    const vb = svg.viewBox?.baseVal;
    let w, h, M0 = [1, 0, 0, 1, 0, 0];
    if (vb && vb.width > 0 && vb.height > 0) { w = vb.width; h = vb.height; M0 = [1, 0, 0, 1, -vb.x, -vb.y]; }
    else { w = svg.width.baseVal.value || 0; h = svg.height.baseVal.value || 0; }
    if (!(w > 0 && h > 0)) { const b = svg.getBBox(); w = b.width + b.x || 100; h = b.height + b.y || 100; }
    const est = { ops: [], gs: [], cuenta: 0 };
    recorrer(svg, M0, est, svg, 1);
    if (!est.cuenta) throw new Error("vacío");
    return { tipo: "vector", ops: est.ops.join("\n"), gs: est.gs, w, h };
  } finally { host.remove(); }
}
const NO_SOPORTA = new Set(["text", "image", "foreignObject", "textPath", "pattern", "switch"]);
function recorrer(el, M, est, svg, opPadre) {
  for (const n of el.children) {
    const tag = n.localName;
    if (["defs", "title", "desc", "metadata", "style", "script", "clipPath", "mask", "linearGradient", "radialGradient", "symbol", "marker", "filter"].includes(tag)) continue;
    if (NO_SOPORTA.has(tag)) throw new Error("tiene " + tag);
    const cs = getComputedStyle(n);
    if (cs.display === "none") continue;
    if ((n.getAttribute("clip-path") || cs.clipPath !== "none" && cs.clipPath) || (cs.mask && cs.mask !== "none") || (cs.filter && cs.filter !== "none")) throw new Error("tiene recortes o filtros");
    let Mn = M;
    const tr = n.transform?.baseVal?.consolidate?.();
    if (tr) { const m = tr.matrix; Mn = mul([m.a, m.b, m.c, m.d, m.e, m.f], M); }
    const op = opPadre * numero(cs.opacity, 1);
    if (tag === "g" || tag === "a") { recorrer(n, Mn, est, svg, op); continue; }
    if (tag === "svg") { const x = n.x.baseVal.value, y = n.y.baseVal.value; recorrer(n, mul([1, 0, 0, 1, x, y], Mn), est, svg, op); continue; }
    if (tag === "use") {
      const href = n.getAttribute("href") || n.getAttribute("xlink:href") || "";
      const t = href.startsWith("#") ? svg.querySelector(`[id="${CSS.escape(href.slice(1))}"]`) : null;
      if (!t) continue;
      const x = n.x.baseVal.value, y = n.y.baseVal.value;
      const tmp = t.cloneNode(true); tmp.removeAttribute("id");
      const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
      for (const a of ["fill", "stroke", "stroke-width", "opacity", "color", "class", "style"]) if (n.getAttribute(a)) g.setAttribute(a, n.getAttribute(a));
      if (t.localName === "symbol") { for (const c of [...tmp.children]) g.append(c); } else g.append(tmp);
      n.after(g);
      try { recorrer({ children: [g] }, mul([1, 0, 0, 1, x, y], Mn), est, svg, op); } finally { g.remove(); }
      continue;
    }
    const d = caminoDe(n, tag);
    if (!d) continue;
    const relleno = color(cs.fill, "relleno"), trazo = color(cs.stroke, "trazo");
    if (!relleno && !trazo) continue;
    const ca = relleno ? op * numero(cs.fillOpacity, 1) * relleno.a : 1;
    const CA = trazo ? op * numero(cs.strokeOpacity, 1) * trazo.a : 1;
    let o = `q ${Mn.map(f).join(" ")} cm\n`;
    if (ca < 0.999 || CA < 0.999) { const k = est.gs.length; est.gs.push([+ca.toFixed(3), +CA.toFixed(3)]); o += `/A${k} gs\n`; }
    if (relleno) o += `${f(relleno.r)} ${f(relleno.g)} ${f(relleno.b)} rg\n`;
    if (trazo) {
      o += `${f(trazo.r)} ${f(trazo.g)} ${f(trazo.b)} RG ${f(parseFloat(cs.strokeWidth) || 1)} w ${{ round: 1, square: 2 }[cs.strokeLinecap] || 0} J ${{ round: 1, bevel: 2 }[cs.strokeLinejoin] || 0} j ${f(parseFloat(cs.strokeMiterlimit) || 4)} M\n`;
      if (cs.strokeDasharray && cs.strokeDasharray !== "none") o += `[${cs.strokeDasharray.split(/[\s,]+/).map((x) => f(parseFloat(x) || 0)).join(" ")}] ${f(parseFloat(cs.strokeDashoffset) || 0)} d\n`;
    }
    const par = cs.fillRule === "evenodd" ? "*" : "";
    o += d + "\n" + (relleno && trazo ? "B" + par : relleno ? "f" + par : "S") + "\nQ";
    est.ops.push(o); est.cuenta++;
  }
}
const numero = (v, d) => { const n = parseFloat(v); return Number.isFinite(n) ? n : d; };
let _ctx;
function color(v, que) {
  if (!v || v === "none" || v === "transparent") return null;
  if (v.startsWith("url(")) throw new Error("tiene degradés");
  const m = v.match(/rgba?\(([^)]+)\)/);
  if (!m) { _ctx ||= document.createElement("canvas").getContext("2d"); _ctx.fillStyle = "#000"; _ctx.fillStyle = v; return color(_ctx.fillStyle.startsWith("#") ? hexRgb(_ctx.fillStyle) : _ctx.fillStyle, que); }
  const p = m[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat);
  const a = p.length > 3 ? p[3] : 1;
  if (a <= 0) return null;
  return { r: p[0] / 255, g: p[1] / 255, b: p[2] / 255, a };
}
const hexRgb = (h) => { const n = parseInt(h.slice(1), 16); return `rgb(${n >> 16 & 255}, ${n >> 8 & 255}, ${n & 255})`; };
const mul = (a, b) => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]];

const K = 0.5523;
function caminoDe(n, tag) {
  const v = (a) => n[a]?.baseVal?.value ?? 0;
  if (tag === "path") return pathAPdf(n.getAttribute("d") || "");
  if (tag === "rect") {
    const x = v("x"), y = v("y"), w = v("width"), h = v("height");
    if (w <= 0 || h <= 0) return "";
    let rx = n.getAttribute("rx") != null ? v("rx") : n.getAttribute("ry") != null ? v("ry") : 0, ry = n.getAttribute("ry") != null ? v("ry") : rx;
    rx = Math.min(rx, w / 2); ry = Math.min(ry, h / 2);
    if (!rx || !ry) return `${f(x)} ${f(y)} ${f(w)} ${f(h)} re`;
    return elipseRect(x, y, w, h, rx, ry);
  }
  if (tag === "circle") { const r = v("r"); return r > 0 ? elipse(v("cx"), v("cy"), r, r) : ""; }
  if (tag === "ellipse") { const rx = v("rx"), ry = v("ry"); return rx > 0 && ry > 0 ? elipse(v("cx"), v("cy"), rx, ry) : ""; }
  if (tag === "line") return `${f(v("x1"))} ${f(v("y1"))} m ${f(v("x2"))} ${f(v("y2"))} l`;
  if (tag === "polyline" || tag === "polygon") {
    const pts = (n.getAttribute("points") || "").trim().split(/[\s,]+/).map(Number);
    if (pts.length < 4) return "";
    let o = `${f(pts[0])} ${f(pts[1])} m`;
    for (let i = 2; i + 1 < pts.length; i += 2) o += ` ${f(pts[i])} ${f(pts[i + 1])} l`;
    return o + (tag === "polygon" ? " h" : "");
  }
  return "";
}
function elipse(cx, cy, rx, ry) {
  const kx = rx * K, ky = ry * K;
  return `${f(cx + rx)} ${f(cy)} m ${f(cx + rx)} ${f(cy + ky)} ${f(cx + kx)} ${f(cy + ry)} ${f(cx)} ${f(cy + ry)} c ${f(cx - kx)} ${f(cy + ry)} ${f(cx - rx)} ${f(cy + ky)} ${f(cx - rx)} ${f(cy)} c ${f(cx - rx)} ${f(cy - ky)} ${f(cx - kx)} ${f(cy - ry)} ${f(cx)} ${f(cy - ry)} c ${f(cx + kx)} ${f(cy - ry)} ${f(cx + rx)} ${f(cy - ky)} ${f(cx + rx)} ${f(cy)} c h`;
}
function elipseRect(x, y, w, h, rx, ry) {
  const kx = rx * K, ky = ry * K, X = x + w, Y = y + h;
  return `${f(x + rx)} ${f(y)} m ${f(X - rx)} ${f(y)} l ${f(X - rx + kx)} ${f(y)} ${f(X)} ${f(y + ry - ky)} ${f(X)} ${f(y + ry)} c ${f(X)} ${f(Y - ry)} l ${f(X)} ${f(Y - ry + ky)} ${f(X - rx + kx)} ${f(Y)} ${f(X - rx)} ${f(Y)} c ${f(x + rx)} ${f(Y)} l ${f(x + rx - kx)} ${f(Y)} ${f(x)} ${f(Y - ry + ky)} ${f(x)} ${f(Y - ry)} c ${f(x)} ${f(y + ry)} l ${f(x)} ${f(y + ry - ky)} ${f(x + rx - kx)} ${f(y)} ${f(x + rx)} ${f(y)} c h`;
}

/** El "d" de un path de SVG a instrucciones del PDF. */
export function pathAPdf(d) {
  const toks = d.match(/[a-df-zA-DF-Z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g) || [];
  let i = 0, cmd = "", x = 0, y = 0, sx = 0, sy = 0, cx = 0, cy = 0, qx = 0, qy = 0, prev = "";
  const o = [];
  const num = () => parseFloat(toks[i++]);
  const hayNum = () => i < toks.length && !/[a-zA-Z]/.test(toks[i]);
  const flag = () => { // los flags de los arcos pueden venir pegados ("011")
    const t = toks[i];
    if (/^[01]{2,}/.test(t)) { toks[i] = t.slice(1); if (toks[i] === "") i++; return +t[0]; }
    return +toks[i++];
  };
  while (i < toks.length) {
    if (/[a-zA-Z]/.test(toks[i])) cmd = toks[i++];
    else if (!cmd) { i++; continue; }
    const rel = cmd === cmd.toLowerCase() && cmd !== "z", C = cmd.toUpperCase();
    const bx = rel ? x : 0, by = rel ? y : 0;
    if (C === "Z") { o.push("h"); x = sx; y = sy; prev = "Z"; continue; }
    if (!hayNum()) { i++; continue; }
    if (C === "M") { x = bx + num(); y = by + num(); sx = x; sy = y; o.push(`${f(x)} ${f(y)} m`); cmd = rel ? "l" : "L"; prev = "M"; continue; }
    if (C === "L") { x = bx + num(); y = by + num(); o.push(`${f(x)} ${f(y)} l`); prev = "L"; continue; }
    if (C === "H") { x = bx + num(); o.push(`${f(x)} ${f(y)} l`); prev = "L"; continue; }
    if (C === "V") { y = (rel ? y : 0) + num(); o.push(`${f(x)} ${f(y)} l`); prev = "L"; continue; }
    if (C === "C") { const x1 = bx + num(), y1 = by + num(), x2 = bx + num(), y2 = by + num(); x = bx + num(); y = by + num(); o.push(`${f(x1)} ${f(y1)} ${f(x2)} ${f(y2)} ${f(x)} ${f(y)} c`); cx = x2; cy = y2; prev = "C"; continue; }
    if (C === "S") { const x1 = prev === "C" ? 2 * x - cx : x, y1 = prev === "C" ? 2 * y - cy : y; const x2 = bx + num(), y2 = by + num(); x = bx + num(); y = by + num(); o.push(`${f(x1)} ${f(y1)} ${f(x2)} ${f(y2)} ${f(x)} ${f(y)} c`); cx = x2; cy = y2; prev = "C"; continue; }
    if (C === "Q" || C === "T") {
      let x1, y1;
      if (C === "Q") { x1 = bx + num(); y1 = by + num(); } else { x1 = prev === "Q" ? 2 * x - qx : x; y1 = prev === "Q" ? 2 * y - qy : y; }
      const nx = bx + num(), ny = by + num();
      o.push(`${f(x + (2 / 3) * (x1 - x))} ${f(y + (2 / 3) * (y1 - y))} ${f(nx + (2 / 3) * (x1 - nx))} ${f(ny + (2 / 3) * (y1 - ny))} ${f(nx)} ${f(ny)} c`);
      qx = x1; qy = y1; x = nx; y = ny; prev = "Q"; continue;
    }
    if (C === "A") {
      const rx = Math.abs(num()), ry = Math.abs(num()), rot = num(), fa = flag(), fs = flag();
      const nx = bx + num(), ny = by + num();
      o.push(...arco(x, y, rx, ry, rot, fa, fs, nx, ny));
      x = nx; y = ny; prev = "A"; continue;
    }
    i++;
  }
  return o.join(" ");
}
function arco(x1, y1, rx, ry, rotG, fa, fs, x2, y2) {
  if (!rx || !ry || (x1 === x2 && y1 === y2)) return [`${f(x2)} ${f(y2)} l`];
  const phi = (rotG * Math.PI) / 180, cos = Math.cos(phi), sin = Math.sin(phi);
  const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
  const x1p = cos * dx + sin * dy, y1p = -sin * dx + cos * dy;
  const l = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
  if (l > 1) { rx *= Math.sqrt(l); ry *= Math.sqrt(l); }
  const s = (fa === fs ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p) / (rx * rx * y1p * y1p + ry * ry * x1p * x1p)));
  const cxp = (s * rx * y1p) / ry, cyp = (-s * ry * x1p) / rx;
  const cx = cos * cxp - sin * cyp + (x1 + x2) / 2, cy = sin * cxp + cos * cyp + (y1 + y2) / 2;
  const ang = (ux, uy, vx, vy) => { const a = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy); return a; };
  let t1 = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
  let dt = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
  if (!fs && dt > 0) dt -= 2 * Math.PI; else if (fs && dt < 0) dt += 2 * Math.PI;
  const n = Math.ceil(Math.abs(dt) / (Math.PI / 2)), paso = dt / n, out = [];
  const pt = (t) => [cx + rx * Math.cos(t) * cos - ry * Math.sin(t) * sin, cy + rx * Math.cos(t) * sin + ry * Math.sin(t) * cos];
  const der = (t) => [-rx * Math.sin(t) * cos - ry * Math.cos(t) * sin, -rx * Math.sin(t) * sin + ry * Math.cos(t) * cos];
  for (let k = 0; k < n; k++) {
    const a = t1 + k * paso, b = a + paso, al = (4 / 3) * Math.tan(paso / 4);
    const p0 = pt(a), p3 = pt(b), d0 = der(a), d3 = der(b);
    out.push(`${f(p0[0] + al * d0[0])} ${f(p0[1] + al * d0[1])} ${f(p3[0] - al * d3[0])} ${f(p3[1] - al * d3[1])} ${f(p3[0])} ${f(p3[1])} c`);
  }
  return out;
}
