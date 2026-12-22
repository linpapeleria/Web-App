// Cuentas de color: complementario de la luz, sombras sin negro y paletas de un color.

export function hexRgb(h) { h = h.replace("#", ""); if (h.length === 3) h = [...h].map((c) => c + c).join(""); const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
export const rgbHex = (r, g, b) => "#" + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("").toUpperCase();
export function rgbHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
export function hslRgb(h, s, l) {
  h = ((h % 360) + 360) % 360;
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => 255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)));
  return [f(0), f(8), f(4)];
}
export const hexHsl = (h) => rgbHsl(...hexRgb(h));
export const hslHex = (h, s, l) => rgbHex(...hslRgb(h, Math.max(0, Math.min(1, s)), Math.max(0, Math.min(1, l))));
export function mezclar(a, b, t) { const A = hexRgb(a), B = hexRgb(b); return rgbHex(...A.map((v, i) => v + (B[i] - v) * t)); }

const NOMBRES = [[15, "rojo"], [40, "naranja"], [65, "amarillo"], [90, "amarillo verdoso"], [150, "verde"], [190, "verde azulado"], [215, "celeste"], [250, "azul"], [280, "azul violáceo"], [315, "violeta"], [345, "magenta"], [360, "rojo"]];
export function nombreColor(hex) {
  const [h, s, l] = hexHsl(hex);
  if (s < 0.12) return l > 0.8 ? "blanco" : l < 0.2 ? "negro" : "gris";
  return NOMBRES.find(([lim]) => h < lim)[1];
}

/** Gira un tono hacia otro, por el camino más corto. */
function hacia(h, meta, grados) {
  let d = ((meta - h + 540) % 360) - 180;
  return h + Math.sign(d) * Math.min(Math.abs(d), grados);
}

/** Los colores de un objeto con una luz: luz, medio tono, sombra, reflejo y sombra proyectada. */
export function coloresConLuz(luz, objeto) {
  const [hl, sl] = hexHsl(luz), [ho, so, lo] = hexHsl(objeto);
  const neutra = sl < 0.12;
  const comp = neutra ? 230 : (hl + 180) % 360;
  const complementario = neutra ? "#7C8CC4" : hslHex(comp, Math.max(0.45, sl), 0.5);
  const iluminado = hslHex(hacia(ho, hl, neutra ? 0 : 12), so * 0.95, Math.min(0.9, lo + 0.18));
  const brillo = mezclar(iluminado, luz, 0.55);
  const sombra = hslHex(hacia(ho, comp, 28), so * 0.8 + 0.08, Math.max(0.12, lo * 0.5));
  const proyectada = hslHex(hacia(ho, comp, 40), so * 0.6 + 0.1, Math.max(0.08, lo * 0.34));
  const reflejo = mezclar(sombra, objeto, 0.4);
  const conNegro = mezclar(objeto, "#000000", 0.6);
  return { complementario, nombreComp: neutra ? "azul (luz neutra)" : nombreColor(complementario), brillo, iluminado, medio: objeto.toUpperCase(), sombra, reflejo, proyectada, conNegro };
}

/** Una paleta de un solo color: más claros, el color, más oscuros y apagados. */
export function paletaDe(hex) {
  const [h, s, l] = hexHsl(hex);
  return {
    claros: [0.8, 0.6, 0.4].map((t) => mezclar(hex, "#FFFFFF", t)),
    base: hex.toUpperCase(),
    oscuros: [0.25, 0.45, 0.62].map((t) => hslHex(hacia(h, 260, 10 * t), s * (1 - t * 0.2), l * (1 - t))),
    apagados: [0.35, 0.6, 0.8].map((t) => hslHex(h, s * (1 - t), l + (0.5 - l) * t * 0.3)),
  };
}

/** Esfera de ejemplo pintada con esos colores (SVG). */
export function esferaSVG(c, id, negra = false) {
  const stops = negra
    ? [[0, c.brillo], [0.4, c.medio], [1, c.conNegro]]
    : [[0, c.brillo], [0.22, c.iluminado], [0.46, c.medio], [0.78, c.sombra], [0.9, c.sombra], [1, c.reflejo]];
  return `<svg viewBox="0 0 200 180" xmlns="http://www.w3.org/2000/svg"><defs><radialGradient id="e${id}" cx=".36" cy=".32" r=".78">${stops.map(([o, col]) => `<stop offset="${o}" stop-color="${col}"/>`).join("")}</radialGradient>
    <radialGradient id="s${id}" cx=".28" cy=".5" r=".72"><stop offset="0" stop-color="${negra ? "#000" : c.proyectada}" stop-opacity=".85"/><stop offset="1" stop-color="${negra ? "#000" : c.proyectada}" stop-opacity="0"/></radialGradient></defs>
    <ellipse cx="118" cy="150" rx="70" ry="15" fill="url(#s${id})"/><circle cx="90" cy="86" r="62" fill="url(#e${id})"/></svg>`;
}
