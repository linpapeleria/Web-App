// Color profesional (como Lumetri): LUTs y looks, curvas, ruedas de sombras/medios/luces y medidores.
// Se aplica con WebGL (rápido); si el dispositivo no tiene WebGL, se hace con la CPU.
import * as P from "./proyecto.js";

export const gradeVacio = () => ({ curvas: { rgb: [[0, 0], [1, 1]], r: [[0, 0], [1, 1]], g: [[0, 0], [1, 1]], b: [[0, 0], [1, 1]] }, sombras: { x: 0, y: 0, l: 0 }, medios: { x: 0, y: 0, l: 0 }, luces: { x: 0, y: 0, l: 0 }, lut: { id: "", fuerza: 1 } });

const recta = (pts) => !pts || (pts.length === 2 && pts[0][0] === 0 && pts[0][1] === 0 && pts[1][0] === 1 && pts[1][1] === 1);
const rueda0 = (w) => !w || (!w.x && !w.y && !w.l);
export function activo(gr) {
  if (!gr) return false;
  const c = gr.curvas || {};
  return !!(gr.lut?.id && (gr.lut.fuerza ?? 1) > 0) || !recta(c.rgb) || !recta(c.r) || !recta(c.g) || !recta(c.b) || !rueda0(gr.sombras) || !rueda0(gr.medios) || !rueda0(gr.luces);
}

/* ---------- curvas (cúbica monótona, como Premiere) ---------- */
export function tablaCurva(pts) {
  const t = new Float32Array(256);
  const p = (pts && pts.length >= 2 ? pts : [[0, 0], [1, 1]]).slice().sort((a, b) => a[0] - b[0]);
  const n = p.length, xs = p.map(q => q[0]), ys = p.map(q => q[1]);
  const d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / Math.max(1e-6, xs[i + 1] - xs[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(d[i]) < 1e-9) { m[i] = m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const k = 3 / Math.sqrt(s); m[i] = k * a * d[i]; m[i + 1] = k * b * d[i]; }
  }
  for (let k = 0; k < 256; k++) {
    const x = k / 255;
    let y;
    if (x <= xs[0]) y = ys[0];
    else if (x >= xs[n - 1]) y = ys[n - 1];
    else {
      let i = 0; while (xs[i + 1] < x) i++;
      const h = xs[i + 1] - xs[i], u = (x - xs[i]) / h, u2 = u * u, u3 = u2 * u;
      y = (2 * u3 - 3 * u2 + 1) * ys[i] + (u3 - 2 * u2 + u) * h * m[i] + (-2 * u3 + 3 * u2) * ys[i + 1] + (u3 - u2) * h * m[i + 1];
    }
    t[k] = Math.max(0, Math.min(1, y));
  }
  return t;
}
function tablasRGB(c) {
  const a = tablaCurva(c?.rgb), r = tablaCurva(c?.r), g = tablaCurva(c?.g), b = tablaCurva(c?.b);
  const pick = (tab, v) => { const x = v * 255, i = Math.min(254, Math.floor(x)); return tab[i] + (tab[i + 1] - tab[i]) * (x - i); };
  const out = new Uint8Array(256 * 4);
  for (let k = 0; k < 256; k++) { const v = a[k]; out[k * 4] = Math.round(pick(r, v) * 255); out[k * 4 + 1] = Math.round(pick(g, v) * 255); out[k * 4 + 2] = Math.round(pick(b, v) * 255); out[k * 4 + 3] = 255; }
  return out;
}

/* ---------- ruedas ---------- */
/** Color de una rueda (x, y en el círculo) como desplazamiento RGB que no cambia la luz. */
export function offsetRueda(x, y) {
  const r = Math.min(1, Math.hypot(x, y)), h = Math.atan2(y, x);
  return [Math.cos(h), Math.cos(h - 2 * Math.PI / 3), Math.cos(h + 2 * Math.PI / 3)].map(v => v * r * 0.5);
}
function vectores(gr) {
  const v = (w, kc, kl) => { const o = offsetRueda(w?.x || 0, w?.y || 0); return o.map(c => c * kc + (w?.l || 0) * kl); };
  return { lift: v(gr.sombras, 0.35, 0.25), gamma: v(gr.medios, 0.8, 0.6), gain: v(gr.luces, 0.6, 0.5) };
}

/* ---------- LUTs y looks ---------- */
const luts = new Map(); // id -> { nombre, n, tex (Uint8Array RGBA n*n x n), propio }
const MAXN = 33;
function empacar(n, f) {
  const tex = new Uint8Array(n * n * n * 4);
  for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++) {
    const o = f(r / (n - 1), g / (n - 1), b / (n - 1)), i = ((g * n * n) + b * n + r) * 4;
    tex[i] = Math.round(Math.max(0, Math.min(1, o[0])) * 255); tex[i + 1] = Math.round(Math.max(0, Math.min(1, o[1])) * 255); tex[i + 2] = Math.round(Math.max(0, Math.min(1, o[2])) * 255); tex[i + 3] = 255;
  }
  return tex;
}
const luma = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const sat = (c, s) => { const l = luma(...c); return c.map(v => l + (v - l) * s); };
const curvaS = (v, k) => { const x = v - 0.5; return 0.5 + x * (1 + k) - 4 * k * x * x * x; };
const LOOKS_F = {
  teal: ["Teal y naranja", (r, g, b) => { const l = luma(r, g, b), d = l - 0.5; return sat([r + d * 0.22 + 0.02, g + d * 0.04, b - d * 0.24], 1.12).map(v => curvaS(v, 0.15)); }],
  desteñida: ["Película desteñida", (r, g, b) => sat([r, g, b], 0.82).map((v, i) => 0.07 + v * 0.86 + (i === 0 ? 0.015 : i === 2 ? -0.01 : 0))],
  verano: ["Verano", (r, g, b) => sat([r * 1.05 + 0.03, g * 1.01 + 0.015, b * 0.92], 1.18).map(v => 0.03 + v * 0.97)],
  melancolico: ["Melancólico", (r, g, b) => sat([r * 0.95, g * 0.98, b * 1.06 + 0.02], 0.62).map(v => curvaS(v, 0.2))],
  blanqueado: ["Blanqueado", (r, g, b) => { const l = luma(r, g, b); return [r, g, b].map(v => curvaS(v * 0.55 + l * 0.45, 0.35)); }],
  rosa: ["Rosa pastel", (r, g, b) => { const l = luma(r, g, b); return sat([r + l * 0.07 + 0.04, g * 0.97 + 0.03, b + l * 0.05 + 0.04], 0.78).map(v => 0.06 + v * 0.92); }],
  noir: ["Cine negro", (r, g, b) => { const l = curvaS(luma(r, g, b), 0.45); return [l, l, l]; }],
  vintageVerde: ["Vintage verde", (r, g, b) => { const l = luma(r, g, b), d = l - 0.5; return sat([r + d * 0.08 + 0.02, g + 0.035 - d * 0.02, b - d * 0.16 - 0.01], 0.85).map(v => 0.05 + v * 0.9); }],
  lavanda: ["Lavanda", (r, g, b) => { const l = luma(r, g, b); return sat([r + 0.03 + l * 0.03, g * 0.96 + 0.01, b + 0.06 + l * 0.04], 0.88).map(v => 0.04 + v * 0.94); }],
  noche: ["Noche azul", (r, g, b) => sat([r * 0.82, g * 0.9, b * 1.08 + 0.03], 0.75).map(v => curvaS(v * 0.92, 0.12))],
};
export const LOOKS = Object.entries(LOOKS_F).map(([k, [nombre]]) => ({ id: "look:" + k, nombre }));
function lutDe(id) {
  if (!id) return null;
  if (luts.has(id)) return luts.get(id);
  if (id.startsWith("look:") && LOOKS_F[id.slice(5)]) { const [nombre, f] = LOOKS_F[id.slice(5)]; const l = { nombre, n: 17, tex: empacar(17, f) }; luts.set(id, l); return l; }
  return null;
}
export const listaLuts = () => [...LOOKS, ...[...luts.entries()].filter(([, v]) => v.propio).map(([id, v]) => ({ id, nombre: v.nombre, propio: true }))];
export const nombreLut = (id) => lutDe(id)?.nombre || "";

/** Lee un archivo .cube (3D o 1D). Devuelve { nombre, n, f(r,g,b) }. */
export function leerCube(texto, nombre = "LUT") {
  let n3 = 0, n1 = 0, min = [0, 0, 0], max = [1, 1, 1], titulo = "";
  const datos = [];
  for (const l0 of texto.split(/\r?\n/)) {
    const l = l0.trim(); if (!l || l.startsWith("#")) continue;
    const p = l.split(/\s+/);
    const k = p[0].toUpperCase();
    if (k === "TITLE") titulo = l.slice(5).trim().replace(/^"|"$/g, "");
    else if (k === "LUT_3D_SIZE") n3 = +p[1];
    else if (k === "LUT_1D_SIZE") n1 = +p[1];
    else if (k === "DOMAIN_MIN") min = p.slice(1, 4).map(Number);
    else if (k === "DOMAIN_MAX") max = p.slice(1, 4).map(Number);
    else if (/^[-+.\deE]/.test(p[0]) && p.length >= 3) datos.push(+p[0], +p[1], +p[2]);
  }
  const norm = (v, i) => (v - min[i]) / Math.max(1e-6, max[i] - min[i]);
  if (n3 >= 2 && datos.length >= n3 * n3 * n3 * 3) {
    const at = (r, g, b, ch) => datos[((b * n3 + g) * n3 + r) * 3 + ch];
    const f = (r, g, b) => {
      const x = [r, g, b].map((v, i) => Math.max(0, Math.min(1, norm(v, i))) * (n3 - 1));
      const i0 = x.map(v => Math.min(n3 - 2, Math.floor(v))), fr = x.map((v, i) => v - i0[i]);
      const out = [0, 0, 0];
      for (let ch = 0; ch < 3; ch++) {
        let s = 0;
        for (let dz = 0; dz < 2; dz++) for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++)
          s += at(i0[0] + dx, i0[1] + dy, i0[2] + dz, ch) * (dx ? fr[0] : 1 - fr[0]) * (dy ? fr[1] : 1 - fr[1]) * (dz ? fr[2] : 1 - fr[2]);
        out[ch] = s;
      }
      return out;
    };
    return { nombre: titulo || nombre, n: Math.min(MAXN, n3), f };
  }
  if (n1 >= 2 && datos.length >= n1 * 3) {
    const f = (r, g, b) => [r, g, b].map((v, ch) => { const x = Math.max(0, Math.min(1, norm(v, ch))) * (n1 - 1), i = Math.min(n1 - 2, Math.floor(x)); return datos[i * 3 + ch] + (datos[(i + 1) * 3 + ch] - datos[i * 3 + ch]) * (x - i); });
    return { nombre: titulo || nombre, n: 17, f };
  }
  throw new Error("Ese archivo no parece un LUT .cube.");
}
/** Guarda un LUT .cube del usuario. Devuelve su id. */
export async function subirCube(file) {
  const c = leerCube(await file.text(), file.name.replace(/\.cube$/i, ""));
  const id = "lut:" + P.uid();
  const tex = empacar(c.n, c.f);
  luts.set(id, { nombre: c.nombre, n: c.n, tex, propio: true });
  const lista = await P.leerPref("luts", []);
  lista.push({ id, nombre: c.nombre, n: c.n, tex });
  await P.guardarPref("luts", lista);
  return id;
}
export async function borrarLut(id) {
  luts.delete(id); texturas.delete(id);
  await P.guardarPref("luts", (await P.leerPref("luts", [])).filter(l => l.id !== id));
}
export async function cargarLuts() {
  for (const l of await P.leerPref("luts", [])) luts.set(l.id, { nombre: l.nombre, n: l.n, tex: l.tex instanceof Uint8Array ? l.tex : new Uint8Array(l.tex), propio: true });
}

/* ---------- WebGL ---------- */
let gl = null, glc = null, prog = null, sinGL = false;
const texturas = new Map();
let texImg = null, texCurva = null, texLutVacia = null;
const VS = "attribute vec2 p; varying vec2 uv; void main(){ uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }";
const FS = `precision highp float;
uniform sampler2D img; uniform sampler2D curva; uniform sampler2D lut;
uniform float lutN; uniform float lutF; uniform vec3 lift; uniform vec3 gam; uniform vec3 gain;
varying vec2 uv;
vec3 enLut(vec3 c){
  float N = lutN; float bz = c.b * (N - 1.0); float b0 = floor(bz); float b1 = min(b0 + 1.0, N - 1.0);
  float x = c.r * (N - 1.0) + 0.5; float y = (c.g * (N - 1.0) + 0.5) / N;
  vec3 a = texture2D(lut, vec2((x + b0 * N) / (N * N), y)).rgb;
  vec3 b = texture2D(lut, vec2((x + b1 * N) / (N * N), y)).rgb;
  return mix(a, b, bz - b0);
}
float cv(float v, int ch){ vec4 t = texture2D(curva, vec2(v * 255.0 / 256.0 + 0.5 / 256.0, 0.5)); return ch == 0 ? t.r : ch == 1 ? t.g : t.b; }
void main(){
  vec4 s = texture2D(img, uv);
  vec3 c = clamp(s.rgb, 0.0, 1.0);
  if (lutF > 0.0) c = mix(c, enLut(c), lutF);
  c = vec3(cv(c.r, 0), cv(c.g, 1), cv(c.b, 2));
  c = c + lift * (1.0 - c);
  c = pow(max(c, vec3(0.0)), 1.0 / max(vec3(0.15), vec3(1.0) + gam));
  c = c * (vec3(1.0) + gain);
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), s.a);
}`;
function iniciarGL() {
  if (gl || sinGL) return gl;
  try {
    glc = document.createElement("canvas");
    gl = glc.getContext("webgl", { premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: false });
    if (!gl) throw 0;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error("link");
    gl.useProgram(prog);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const nueva = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
    texImg = nueva(); texCurva = nueva(); texLutVacia = nueva();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    iniciarGL.nueva = nueva;
    gl.uniform1i(gl.getUniformLocation(prog, "img"), 0); gl.uniform1i(gl.getUniformLocation(prog, "curva"), 1); gl.uniform1i(gl.getUniformLocation(prog, "lut"), 2);
  } catch (e) { console.warn("Color sin WebGL:", e); gl = null; sinGL = true; }
  return gl;
}
function texLut(id) {
  const l = lutDe(id); if (!l) return null;
  if (texturas.has(id)) return [texturas.get(id), l.n];
  const t = iniciarGL.nueva();
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, l.n * l.n, l.n, 0, gl.RGBA, gl.UNSIGNED_BYTE, l.tex);
  texturas.set(id, t); return [t, l.n];
}
const cacheCurvas = new WeakMap();
function curvasDe(gr) {
  const k = JSON.stringify(gr.curvas || null);
  const c = cacheCurvas.get(gr);
  if (c && c.k === k) return c.t;
  const t = tablasRGB(gr.curvas); cacheCurvas.set(gr, { k, t }); return t;
}

/** Aplica el color a un lienzo (w x h). Devuelve un lienzo con el resultado. */
export function aplicar(src, w, h, gr) {
  if (!activo(gr)) return src;
  const curva = curvasDe(gr), { lift, gamma, gain } = vectores(gr);
  const lutId = gr.lut?.id && (gr.lut.fuerza ?? 1) > 0 ? gr.lut.id : "";
  if (iniciarGL() && w * h <= 4096 * 4096) {
    if (glc.width !== w || glc.height !== h) { glc.width = w; glc.height = h; }
    gl.viewport(0, 0, w, h);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texImg);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texCurva);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, curva);
    gl.activeTexture(gl.TEXTURE2);
    const tl = lutId ? texLut(lutId) : null;
    gl.bindTexture(gl.TEXTURE_2D, tl ? tl[0] : texLutVacia);
    gl.uniform1f(gl.getUniformLocation(prog, "lutN"), tl ? tl[1] : 2);
    gl.uniform1f(gl.getUniformLocation(prog, "lutF"), tl ? Math.max(0, Math.min(1, gr.lut.fuerza ?? 1)) : 0);
    gl.uniform3fv(gl.getUniformLocation(prog, "lift"), lift);
    gl.uniform3fv(gl.getUniformLocation(prog, "gam"), gamma);
    gl.uniform3fv(gl.getUniformLocation(prog, "gain"), gain);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return glc;
  }
  // sin WebGL: con la CPU
  const out = document.createElement("canvas"); out.width = w; out.height = h;
  const g = out.getContext("2d", { willReadFrequently: true }); g.drawImage(src, 0, 0, w, h);
  const img = g.getImageData(0, 0, w, h), d = img.data;
  const l = lutId ? lutDe(lutId) : null, f = l ? Math.max(0, Math.min(1, gr.lut.fuerza ?? 1)) : 0, n = l?.n || 2;
  const c = [0, 0, 0];
  for (let i = 0; i < d.length; i += 4) {
    c[0] = d[i] / 255; c[1] = d[i + 1] / 255; c[2] = d[i + 2] / 255;
    if (l) { const r = Math.round(c[0] * (n - 1)), gg = Math.round(c[1] * (n - 1)), b = Math.round(c[2] * (n - 1)), j = ((gg * n * n) + b * n + r) * 4; for (let k = 0; k < 3; k++) c[k] += (l.tex[j + k] / 255 - c[k]) * f; }
    for (let k = 0; k < 3; k++) {
      let v = curva[Math.round(Math.max(0, Math.min(1, c[k])) * 255) * 4 + k] / 255;
      v = v + lift[k] * (1 - v); v = Math.pow(Math.max(0, v), 1 / Math.max(0.15, 1 + gamma[k])); v = v * (1 + gain[k]);
      d[i + k] = Math.max(0, Math.min(255, v * 255));
    }
  }
  g.putImageData(img, 0, 0);
  return out;
}

/* ---------- medidores (scopes) ---------- */
let chico = null;
/** Dibuja un medidor del cuadro (fuente: lienzo) en el lienzo destino. tipo: histograma | onda | vector */
export function medir(fuente, destino, tipo) {
  const W = destino.width, H = destino.height, g = destino.getContext("2d");
  const sw = 160, sh = Math.max(1, Math.round(sw * fuente.height / Math.max(1, fuente.width)));
  chico = chico || document.createElement("canvas");
  chico.width = sw; chico.height = sh;
  const cg = chico.getContext("2d", { willReadFrequently: true }); cg.drawImage(fuente, 0, 0, sw, sh);
  const d = cg.getImageData(0, 0, sw, sh).data;
  g.save(); g.globalCompositeOperation = "source-over"; g.fillStyle = "#15121a"; g.fillRect(0, 0, W, H);
  g.strokeStyle = "rgba(255,255,255,0.12)"; g.lineWidth = 1;
  if (tipo === "histograma") {
    const bins = [new Float32Array(256), new Float32Array(256), new Float32Array(256)];
    for (let i = 0; i < d.length; i += 4) { bins[0][d[i]]++; bins[1][d[i + 1]]++; bins[2][d[i + 2]]++; }
    let max = 1; for (const b of bins) for (let k = 2; k < 254; k++) max = Math.max(max, b[k]);
    for (let q = 1; q < 4; q++) { g.beginPath(); g.moveTo(W * q / 4, 0); g.lineTo(W * q / 4, H); g.stroke(); }
    g.globalCompositeOperation = "lighter";
    ["rgba(255,70,70,0.75)", "rgba(70,255,110,0.75)", "rgba(80,140,255,0.75)"].forEach((col, ch) => {
      g.fillStyle = col; g.beginPath(); g.moveTo(0, H);
      for (let k = 0; k < 256; k++) g.lineTo(k / 255 * W, H - Math.min(1, bins[ch][k] / max) * (H - 4));
      g.lineTo(W, H); g.closePath(); g.fill();
    });
  } else if (tipo === "onda") {
    const out = g.createImageData(W, H), od = out.data, acc = new Float32Array(W * H);
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
      const i = (y * sw + x) * 4, l = luma(d[i], d[i + 1], d[i + 2]) / 255;
      const px = Math.floor(x / sw * W), py = Math.min(H - 1, Math.round((1 - l) * (H - 1)));
      acc[py * W + px] += 1;
    }
    for (let k = 0; k < acc.length; k++) { const v = Math.min(255, acc[k] * 70); od[k * 4] = v * 0.75; od[k * 4 + 1] = v; od[k * 4 + 2] = v * 0.8; od[k * 4 + 3] = acc[k] ? 255 : 0; }
    g.putImageData(out, 0, 0);
    for (const q of [0.25, 0.5, 0.75]) { g.beginPath(); g.moveTo(0, H * q); g.lineTo(W, H * q); g.stroke(); }
  } else {
    const R = Math.min(W, H) / 2 - 4, cx = W / 2, cy = H / 2;
    g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(cx - R, cy); g.lineTo(cx + R, cy); g.moveTo(cx, cy - R); g.lineTo(cx, cy + R); g.stroke();
    // línea del tono de piel
    g.strokeStyle = "rgba(255,200,150,0.35)"; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(-2.15) * R, cy + Math.sin(-2.15) * R); g.stroke();
    const out = g.getImageData(0, 0, W, H), od = out.data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], gg = d[i + 1], b = d[i + 2];
      const cb = (-0.169 * r - 0.331 * gg + 0.5 * b) / 128, cr = (0.5 * r - 0.419 * gg - 0.081 * b) / 128;
      const px = Math.round(cx + cb * R * 1.6), py = Math.round(cy - cr * R * 1.6);
      if (px < 0 || py < 0 || px >= W || py >= H) continue;
      const k = (py * W + px) * 4; od[k] = Math.min(255, od[k] + r * 0.4 + 30); od[k + 1] = Math.min(255, od[k + 1] + gg * 0.4 + 30); od[k + 2] = Math.min(255, od[k + 2] + b * 0.4 + 30); od[k + 3] = 255;
    }
    g.putImageData(out, 0, 0);
  }
  g.restore();
}
