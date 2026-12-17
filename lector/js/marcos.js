import { shapePath } from "./photo.js";

/* Marcos para fotos: se ponen vacíos en cualquier hoja, se mueven y se agrandan como una imagen,
   y al tocarlos dos veces se elige la foto. Van con una sombra suave, como pegados al papel.
   Cada marco lleva una marca de tres píxeles casi blancos para reconocerlo después. */
export const FRAMES = [
  // id, nombre, forma, ancho/alto de la foto, polaroid
  ["polaroid", "Polaroid", "recta", 1, true],
  ["cuadrado", "Cuadrado", "recta", 1],
  ["horizontal", "Horizontal", "recta", 4 / 3],
  ["vertical", "Vertical", "recta", 3 / 4],
  ["redondeado", "Redondeado", "redondeada", 1],
  ["circulo", "Círculo", "circulo", 1],
  ["corazon", "Corazón", "corazon", 1],
  ["arco", "Arco", "arco", 3 / 4],
];
const byId = id => FRAMES.find(f => f[0] === id);

/* medidas: caja del marco (cw × ch), margen para la sombra (b) y lugar de la foto */
function layout(f, cw) {
  const [, , , ar, pola] = f;
  if (pola) {
    const pad = cw * 0.07, ps = cw - 2 * pad, ch = ps + pad + cw * 0.24;
    return { cw, ch, b: Math.round(cw * 0.06), photo: { x: pad, y: pad, w: ps, h: ps } };
  }
  const ch = cw / ar;
  return { cw, ch, b: Math.round(cw * 0.06), photo: { x: 0, y: 0, w: cw, h: ch } };
}
function camera(g, cx, cy, c, color) {
  g.save(); g.strokeStyle = color; g.lineWidth = Math.max(1.5, c * 0.07);
  g.strokeRect(cx - c / 2, cy - c * 0.32, c, c * 0.68);
  g.strokeRect(cx - c * 0.18, cy - c * 0.44, c * 0.36, c * 0.12);
  g.beginPath(); g.arc(cx, cy + c * 0.02, c * 0.2, 0, Math.PI * 2); g.stroke();
  g.restore();
}
/* dibuja el marco, vacío o con la foto (una imagen ya recortada a la forma) */
export function frameCanvas(id, photo = null, cw = 1100) {
  const f = byId(id) || FRAMES[0], [, , shape, , pola] = f, L = layout(f, cw);
  const cv = document.createElement("canvas");
  cv.width = Math.round(L.cw + 2 * L.b); cv.height = Math.round(L.ch + 2 * L.b);
  const g = cv.getContext("2d");
  g.translate(L.b, L.b);
  // sombra suave abajo a la derecha
  g.save();
  g.shadowColor = "rgba(60, 40, 75, 0.30)"; g.shadowBlur = cw * 0.035; g.shadowOffsetX = cw * 0.012; g.shadowOffsetY = cw * 0.018;
  g.fillStyle = "#fff";
  if (pola) g.fillRect(0, 0, L.cw, L.ch); else { shapePath(g, shape, L.cw, L.ch); g.fill(); }
  g.restore();
  const P = L.photo;
  if (pola) { g.strokeStyle = "rgba(0,0,0,0.08)"; g.lineWidth = Math.max(1, cw * 0.002); g.strokeRect(0, 0, L.cw, L.ch); }
  if (photo) g.drawImage(photo, P.x, P.y, P.w, P.h);
  else {
    g.save(); g.translate(P.x, P.y);
    const ps = pola ? "recta" : shape;
    shapePath(g, ps, P.w, P.h); g.fillStyle = "rgba(242, 235, 246, 0.85)"; g.fill();
    g.setLineDash([cw * 0.022, cw * 0.016]); g.lineWidth = Math.max(1.5, cw * 0.004); g.strokeStyle = "rgba(107, 77, 132, 0.55)";
    shapePath(g, ps, P.w, P.h); g.stroke();
    g.restore();
    camera(g, P.x + P.w / 2, P.y + P.h / 2, Math.min(P.w, P.h) * 0.16, "rgba(107, 77, 132, 0.6)");
  }
  // la marca: tres píxeles casi blancos arriba a la izquierda
  g.setTransform(1, 0, 0, 1, 0, 0);
  const k = FRAMES.indexOf(f), mark = g.createImageData(3, 1), d = mark.data;
  [[251, 252, 253], [253, 251, 252], [240 + k, photo ? 250 : 248, 249]].forEach((c, i) => { d.set([...c, 255], i * 4); });
  g.putImageData(mark, L.b + 2, L.b + 2);
  return cv;
}
export async function frameFile(id, photo = null) {
  const cv = frameCanvas(id, photo);
  return new File([await new Promise(r => cv.toBlob(r, "image/png"))], "marco.png", { type: "image/png" });
}
/* si la imagen es un marco, devuelve { id, filled } */
export async function readFrameMark(file) {
  try {
    const bmp = await createImageBitmap(file);
    for (const f of FRAMES) {
      const L = layout(f, 1100), W = Math.round(L.cw + 2 * L.b), H = Math.round(L.ch + 2 * L.b);
      if (Math.abs(bmp.width - W) > 1 || Math.abs(bmp.height - H) > 1) continue;
      const cv = document.createElement("canvas"); cv.width = bmp.width; cv.height = bmp.height;
      const g = cv.getContext("2d"); g.drawImage(bmp, 0, 0);
      const p = g.getImageData(L.b + 2, L.b + 2, 3, 1).data;
      const eq = (i, c) => Math.abs(p[i * 4] - c[0]) <= 1 && Math.abs(p[i * 4 + 1] - c[1]) <= 1 && Math.abs(p[i * 4 + 2] - c[2]) <= 1;
      if (!eq(0, [251, 252, 253]) || !eq(1, [253, 251, 252])) continue;
      const fr = FRAMES[p[8] - 240];
      if (fr) return { id: fr[0], filled: p[9] >= 250 };
    }
    return guessFrame(bmp);
  } catch (e) { console.warn(e); }
  return null;
}
/* Al volver a abrir el cuaderno la imagen llega más chica y la marca se pierde:
   se reconoce el marco por su forma (proporción, esquinas transparentes y el relleno lila si está vacío). */
function guessFrame(bmp) {
  const A = bmp.width / bmp.height;
  const cands = FRAMES.filter(f => { const L = layout(f, 1100); return Math.abs((L.cw + 2 * L.b) / (L.ch + 2 * L.b) - A) < 0.02; });
  if (!cands.length) return null;
  const S = 240, cv = document.createElement("canvas"); cv.width = S; cv.height = Math.round(S / A);
  const g = cv.getContext("2d"); g.drawImage(bmp, 0, 0, cv.width, cv.height);
  const d = g.getImageData(0, 0, cv.width, cv.height).data;
  const L0 = layout(cands[0], 1100), k = cv.width / (L0.cw + 2 * L0.b);
  const px = (x, y) => { const i = (Math.round(y) * cv.width + Math.round(x)) * 4; return [d[i], d[i + 1], d[i + 2], d[i + 3]]; };
  // en el marco: fracciones de la caja (sin la sombra)
  const at = (L, fx, fy) => px((L.b + fx * L.cw) * k, (L.b + fy * L.ch) * k);
  if (px(L0.b * k * 0.3, L0.b * k * 0.3)[3] > 25) return null; // arriba a la izquierda tiene que haber aire
  const clear = (L, fx, fy) => at(L, fx, fy)[3] < 90;
  let f;
  if (cands.length === 1) f = cands[0];
  else if (cands.some(c => c[0] === "arco")) f = byId(clear(L0, 0.04, 0.04) ? "arco" : "vertical");
  else f = byId(clear(L0, 0.5, 0.05) ? "corazon" : clear(L0, 0.08, 0.08) ? "circulo" : clear(L0, 0.012, 0.012) ? "redondeado" : "cuadrado");
  if (!f) return null;
  const L = layout(f, 1100), P = L.photo;
  const lila = (fx, fy) => { const c = px((L.b + P.x + fx * P.w) * k, (L.b + P.y + fy * P.h) * k); return c[3] > 240 && Math.abs(c[0] - 244) < 9 && Math.abs(c[1] - 237) < 9 && Math.abs(c[2] - 247) < 9; };
  return { id: f[0], filled: !(lila(0.3, 0.72) && lila(0.7, 0.3)) };
}
/* datos para el editor de fotos: proporción y forma del lugar de la foto */
export function frameSlot(id) {
  const f = byId(id) || FRAMES[0], L = layout(f, 1100);
  return { aspect: L.photo.w / L.photo.h, shape: f[4] ? "recta" : f[2], outW: Math.round(L.photo.w), name: f[1] };
}
