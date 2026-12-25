// Formas de las casillas, símbolos y lugares para fotos.
// Cada forma vive en un cuadro de -0.5 a 0.5, con y hacia arriba (como en el PDF).

const f = (n) => (+n.toFixed(3)).toString();

function circulo(cx, cy, r) {
  const k = 0.5523 * r;
  return { m: [cx + r, cy], s: [
    ["c", cx + r, cy + k, cx + k, cy + r, cx, cy + r], ["c", cx - k, cy + r, cx - r, cy + k, cx - r, cy],
    ["c", cx - r, cy - k, cx - k, cy - r, cx, cy - r], ["c", cx + k, cy - r, cx + r, cy - k, cx + r, cy]] };
}
function poligono(pts) { return { m: pts[0], s: pts.slice(1).map((p) => ["l", ...p]) }; }
function estrella(puntas, rOut, rIn, gy = 0.03) {
  const pts = [];
  for (let i = 0; i < puntas * 2; i++) {
    const r = i % 2 ? rIn : rOut, a = Math.PI / 2 + (i * Math.PI) / puntas;
    pts.push([Math.cos(a) * r, Math.sin(a) * r - gy]);
  }
  return poligono(pts);
}
const corazon = { m: [0, -0.42], s: [
  ["c", -0.13, -0.31, -0.5, -0.06, -0.5, 0.15], ["c", -0.5, 0.37, -0.33, 0.46, -0.22, 0.46],
  ["c", -0.11, 0.46, -0.02, 0.4, 0, 0.29], ["c", 0.02, 0.4, 0.11, 0.46, 0.22, 0.46],
  ["c", 0.33, 0.46, 0.5, 0.37, 0.5, 0.15], ["c", 0.5, -0.06, 0.13, -0.31, 0, -0.42]] };
const gota = { m: [0, 0.5], s: [
  ["c", 0.09, 0.33, 0.37, 0.06, 0.37, -0.15], ["c", 0.37, -0.37, 0.2, -0.5, 0, -0.5],
  ["c", -0.2, -0.5, -0.37, -0.37, -0.37, -0.15], ["c", -0.37, 0.06, -0.09, 0.33, 0, 0.5]] };
const destello = { m: [0, 0.5], s: [
  ["c", 0.04, 0.1, 0.1, 0.04, 0.5, 0], ["c", 0.1, -0.04, 0.04, -0.1, 0, -0.5],
  ["c", -0.04, -0.1, -0.1, -0.04, -0.5, 0], ["c", -0.1, 0.04, -0.04, 0.1, 0, 0.5]] };
const luna = { m: [0.12, 0.48], s: [
  ["c", -0.16, 0.44, -0.4, 0.22, -0.4, -0.04], ["c", -0.4, -0.3, -0.18, -0.5, 0.08, -0.5],
  ["c", 0.24, -0.5, 0.36, -0.43, 0.44, -0.32], ["c", 0.1, -0.36, -0.12, -0.14, -0.12, 0.08],
  ["c", -0.12, 0.27, -0.02, 0.41, 0.12, 0.48]] };
const flor = [0, 1, 2, 3, 4].map((i) => { const a = Math.PI / 2 + (i * 2 * Math.PI) / 5; return circulo(Math.cos(a) * 0.27, Math.sin(a) * 0.27 - 0.01, 0.2); });
flor.push(circulo(0, -0.01, 0.14));

// trazo: se dibuja con línea gruesa (tilde y cruz); relleno: se pinta adentro
export const FORMAS = [
  { id: "tilde", nombre: "Tilde", trazo: [[[-0.36, 0.02], [-0.1, -0.26], [0.4, 0.32]]], ancho: 0.15 },
  { id: "cruz", nombre: "Cruz", trazo: [[[-0.32, -0.32], [0.32, 0.32]], [[-0.32, 0.32], [0.32, -0.32]]], ancho: 0.14 },
  { id: "circulo", nombre: "Círculo", partes: [circulo(0, 0, 0.46)] },
  { id: "cuadrado", nombre: "Cuadrado", partes: [poligono([[-0.42, -0.42], [0.42, -0.42], [0.42, 0.42], [-0.42, 0.42]])] },
  { id: "rombo", nombre: "Rombo", partes: [poligono([[0, 0.5], [0.38, 0], [0, -0.5], [-0.38, 0]])] },
  { id: "estrella", nombre: "Estrella", partes: [estrella(5, 0.52, 0.22, 0.04)] },
  { id: "corazon", nombre: "Corazón", partes: [corazon] },
  { id: "gota", nombre: "Gota", partes: [gota] },
  { id: "flor", nombre: "Flor", partes: flor },
  { id: "destello", nombre: "Destello", partes: [destello] },
  { id: "luna", nombre: "Luna", partes: [luna] },
];
export const forma = (id) => FORMAS.find((x) => x.id === id) || FORMAS[0];

// Símbolos de la letra ZapfDingbats: la tecla que se usa en el PDF y cómo se ve.
export const SIMBOLOS = [
  ["4", "✔"], ["3", "✓"], ["8", "✘"], ["7", "✗"], ["6", "✖"], ["l", "●"], ["m", "❍"], ["n", "■"], ["o", "❏"], ["u", "◆"],
  ["v", "❖"], ["s", "▲"], ["t", "▼"], ["H", "★"], ["I", "✩"], ["N", "✮"], ["J", "✪"], ["F", "✦"], ["G", "✧"], ["R", "✲"],
  ["S", "✳"], ["X", "✸"], ["Z", "✺"], ["_", "✿"], ["`", "❀"], ["a", "❁"], ["d", "❄"], ["e", "❅"], ["k", "❋"], ["\u00a4", "❤"],
  ["\u00aa", "♥"], ["\u00a5", "❥"], ["\u00a6", "❦"], ["\u00a8", "♣"], ["\u00a9", "♦"], ["\u00ab", "♠"], ["*", "☛"], ["+", "☞"],
  [",", "✌"], ["(", "✈"], [")", "✉"], ["%", "☎"], ["!", "✁"], ["/", "✏"], ["-", "✍"], ["\u00e0", "➔"], ["\u00e8", "➜"],
  ["\u00ac", "①"], ["\u00ad", "②"], ["\u00ae", "③"],
];
export const simboloDe = (ch) => (SIMBOLOS.find((s) => s[0] === ch) || [ch, ch])[1];
export const teclaDe = (ch) => (ch.charCodeAt(0) > 126 ? "" : ch);

/* ---------- dibujo en el PDF ---------- */
function rutaPDF(p, cx, cy, s) {
  const X = (x) => f(cx + x * s), Y = (y) => f(cy + y * s);
  let o = `${X(p.m[0])} ${Y(p.m[1])} m\n`;
  for (const g of p.s) o += g[0] === "l" ? `${X(g[1])} ${Y(g[2])} l\n` : `${X(g[1])} ${Y(g[2])} ${X(g[3])} ${Y(g[4])} ${X(g[5])} ${Y(g[6])} c\n`;
  return o + "h\n";
}
export function rgbPDF(hex, op = "rg") {
  const n = parseInt(String(hex || "#000000").replace("#", "").padEnd(6, "0").slice(0, 6), 16);
  return `${f(((n >> 16) & 255) / 255)} ${f(((n >> 8) & 255) / 255)} ${f((n & 255) / 255)} ${op}`;
}
const caja = (w, h, lw, redondo) => {
  const s = Math.min(w, h) - lw, cx = w / 2, cy = h / 2;
  if (redondo) return rutaPDF(circulo(0, 0, 0.5), cx, cy, s);
  return `${f(cx - s / 2)} ${f(cy - s / 2)} ${f(s)} ${f(s)} re\n`;
};

/** Dibujo de una casilla: encendida u apagada. it: { forma:{tipo,id|ch}, colorForma, contorno }, redondo para opciones. */
export function dibujoCasilla(it, w, h, encendida, { zadb } = {}) {
  const color = it.colorForma || "#6B4D84";
  const s0 = Math.min(w, h), lw = Math.max(0.6, s0 * 0.07), cx = w / 2, cy = h / 2;
  const fo = it.forma || { tipo: "vector", id: "tilde" };
  const deCaja = fo.tipo === "simbolo" || (fo.tipo === "vector" && forma(fo.id).trazo);
  // marca para reconocer la forma al volver a abrir el PDF
  let o = `%cuaderno\n%campos ${fo.tipo === "simbolo" ? "s:" + fo.ch.charCodeAt(0) : "v:" + fo.id} c:${it.contorno ? 1 : 0}\nq\n`;
  if (it.contorno) {
    if (deCaja || fo.tipo !== "vector") o += `${rgbPDF(color, "RG")} ${f(lw)} w\n${caja(w, h, lw, it.redondo)}S\n`;
    else { const s = s0 - lw; o += `${rgbPDF(color, "RG")} ${f(lw)} w 1 j\n` + forma(fo.id).partes.map((p) => rutaPDF(p, cx, cy, s)).join("") + "S\n"; }
  }
  if (encendida) {
    if (fo.tipo === "simbolo" && zadb) {
      const pad = it.contorno && deCaja ? lw * 2.4 : 0;
      const t = (s0 - pad) * 0.86, ww = zadb.widthOfTextAtSize(simboloDe(fo.ch), t);
      o += `BT ${rgbPDF(color)} /ZaDb ${f(t)} Tf ${f(cx - ww / 2)} ${f(cy - t * 0.35)} Td ${zadb.encodeText(simboloDe(fo.ch)).toString()} Tj ET\n`;
    } else if (fo.tipo === "vector") {
      const fm = forma(fo.id);
      const s = it.contorno ? (deCaja ? s0 - lw * 4 : s0 - lw) : s0 * 0.96;
      if (fm.trazo) {
        o += `${rgbPDF(color, "RG")} ${f(fm.ancho * s)} w 1 J 1 j\n`;
        for (const t of fm.trazo) o += t.map((p, i) => `${f(cx + p[0] * s)} ${f(cy + p[1] * s)} ${i ? "l" : "m"}`).join(" ") + " S\n";
      } else o += `${rgbPDF(color)}\n` + fm.partes.map((p) => rutaPDF(p, cx, cy, s)).join("") + "f\n";
    }
  }
  return o + "Q";
}

/* ---------- vistas en la pantalla (SVG) ---------- */
function rutaSVG(p, s) {
  const X = (x) => f(50 + x * s), Y = (y) => f(50 - y * s);
  let o = `M${X(p.m[0])} ${Y(p.m[1])}`;
  for (const g of p.s) o += g[0] === "l" ? `L${X(g[1])} ${Y(g[2])}` : `C${X(g[1])} ${Y(g[2])} ${X(g[3])} ${Y(g[4])} ${X(g[5])} ${Y(g[6])}`;
  return o + "Z";
}
/** SVG cuadrado de 100×100 con la forma (encendida o no). */
export function svgCasilla(it, encendida = true) {
  const color = it.colorForma || "#6B4D84", fo = it.forma || { tipo: "vector", id: "tilde" };
  const lw = 7, deCaja = fo.tipo !== "vector" || !!forma(fo.id).trazo;
  let o = "";
  if (it.contorno) {
    if (deCaja) o += it.redondo ? `<circle cx="50" cy="50" r="${50 - lw / 2}" fill="none" stroke="${color}" stroke-width="${lw}"/>` : `<rect x="${lw / 2}" y="${lw / 2}" width="${100 - lw}" height="${100 - lw}" fill="none" stroke="${color}" stroke-width="${lw}"/>`;
    else o += `<path d="${forma(fo.id).partes.map((p) => rutaSVG(p, 100 - lw)).join("")}" fill="none" stroke="${color}" stroke-width="${lw}" stroke-linejoin="round"/>`;
  }
  if (encendida) {
    if (fo.tipo === "simbolo") o += `<text x="50" y="52" font-size="${it.contorno ? 60 : 84}" text-anchor="middle" dominant-baseline="central" fill="${color}">${simboloDe(fo.ch)}</text>`;
    else if (fo.tipo === "orig") o += `<text x="50" y="52" font-size="80" text-anchor="middle" dominant-baseline="central" fill="${color}" opacity=".55">✓</text>`;
    else {
      const fm = forma(fo.id), s = it.contorno ? (deCaja ? 100 - lw * 4 : 100 - lw) : 96;
      if (fm.trazo) o += fm.trazo.map((t) => `<polyline points="${t.map((p) => `${f(50 + p[0] * s)},${f(50 - p[1] * s)}`).join(" ")}" fill="none" stroke="${color}" stroke-width="${f(fm.ancho * s)}" stroke-linecap="round" stroke-linejoin="round"/>`).join("");
      else o += `<path d="${fm.partes.map((p) => rutaSVG(p, s)).join("")}" fill="${color}"/>`;
    }
  }
  return `<svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${o}</svg>`;
}

/* ---------- lugares para fotos (los lee el Cuaderno por el nombre) ---------- */
export const FORMAS_FOTO = [
  { id: "recto", nombre: "Recto" },
  { id: "redondeada", nombre: "Redondeado" },
  { id: "circulo", nombre: "Círculo" },
  { id: "corazon", nombre: "Corazón" },
  { id: "arco", nombre: "Arco" },
];
export function svgFoto(id) {
  const c = 'fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="5 4" vector-effect="non-scaling-stroke"';
  if (id === "redondeada") return `<rect x="6" y="6" width="88" height="88" rx="20" ${c}/>`;
  if (id === "circulo") return `<circle cx="50" cy="50" r="44" ${c}/>`;
  if (id === "corazon") return `<path d="${rutaSVG(corazon, 92)}" ${c}/>`;
  if (id === "arco") return `<path d="M6 94 V50 A44 44 0 0 1 94 50 V94 Z" ${c}/>`;
  return `<rect x="6" y="6" width="88" height="88" ${c}/>`;
}
export function formaFotoDeNombre(nombre) {
  const n = String(nombre || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (/circ/.test(n)) return "circulo";
  if (/coraz|heart/.test(n)) return "corazon";
  if (/redond|round/.test(n)) return "redondeada";
  if (/arco|arch/.test(n)) return "arco";
  return "recto";
}
