// Letras: las de la app y las que subís vos (.ttf, .otf, .woff, .woff2).
import * as P from "./proyecto.js";

const F = "vendor/fonts/";
export const LETRAS_APP = [
  { nombre: "DM Sans", familia: "DM Sans", peso: 700, archivo: F + "dm-sans-latin-700-normal.woff2" },
  { nombre: "DM Sans fina", familia: "DM Sans M", peso: 500, archivo: F + "dm-sans-latin-500-normal.woff2" },
  { nombre: "Poppins", familia: "Poppins", peso: 500, archivo: F + "poppins-latin-500-normal.woff2" },
  { nombre: "Montserrat", familia: "Montserrat", peso: 500, archivo: F + "montserrat-latin-500-normal.woff2" },
  { nombre: "Jost", familia: "Jost", peso: 500, archivo: F + "jost-latin-500-normal.woff2" },
  { nombre: "Nunito", familia: "Nunito", peso: 600, archivo: F + "nunito-latin-600-normal.woff2" },
  { nombre: "Roboto", familia: "Roboto", peso: 400, archivo: F + "roboto-latin-400-normal.woff2" },
  { nombre: "Lato", familia: "Lato", peso: 400, archivo: F + "lato-latin-400-normal.woff2" },
  { nombre: "Fraunces", familia: "Fraunces", peso: 600, archivo: F + "fraunces-latin-600-normal.woff2" },
  { nombre: "Playfair", familia: "Playfair Display", peso: 700, archivo: F + "playfair-display-latin-700-normal.woff2" },
  { nombre: "EB Garamond", familia: "EB Garamond", peso: 500, archivo: F + "eb-garamond-latin-500-normal.woff2" },
  { nombre: "Caveat", familia: "Caveat", peso: 700, archivo: F + "caveat-latin-700-normal.woff2" },
  { nombre: "Patrick Hand", familia: "Patrick Hand", peso: 400, archivo: F + "patrick-hand-latin-400-normal.woff2" },
  { nombre: "Dancing", familia: "Dancing Script", peso: 700, archivo: F + "dancing-script-latin-700-normal.woff2" },
  { nombre: "Pacifico", familia: "Pacifico", peso: 400, archivo: F + "pacifico-latin-400-normal.woff2" },
  { nombre: "Amatic", familia: "Amatic SC", peso: 700, archivo: F + "amatic-sc-latin-700-normal.woff2" },
];
let mias = []; // [{ id, nombre, blob }]

export async function cargarLetras() {
  await Promise.all(LETRAS_APP.map(async l => {
    try { const f = new FontFace(l.familia, `url(${l.archivo})`, { weight: String(l.peso) }); await f.load(); document.fonts.add(f); } catch {}
  }));
  mias = (await P.leerPref("misLetras", [])) || [];
  for (const m of mias) await registrar(m).catch(() => {});
}
async function registrar(m) {
  const f = new FontFace("Mia-" + m.id, await m.blob.arrayBuffer());
  await f.load(); document.fonts.add(f);
}
export async function subirLetra(file) {
  if (!/\.(ttf|otf|woff2?)$/i.test(file.name)) throw new Error("Tiene que ser .ttf, .otf o .woff");
  const m = { id: P.uid(), nombre: file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").slice(0, 30), blob: file };
  try { await registrar(m); } catch { throw new Error("Ese archivo no es una letra"); }
  mias.push(m); await P.guardarPref("misLetras", mias);
  return m.nombre;
}
export async function borrarLetra(nombre) {
  mias = mias.filter(m => m.nombre !== nombre); await P.guardarPref("misLetras", mias);
}
export function todas() {
  return [...mias.map(m => ({ nombre: m.nombre, familia: "Mia-" + m.id, peso: 400, mia: true })), ...LETRAS_APP];
}
/** El texto CSS de la letra para el canvas. */
export function css(nombre, px) {
  const l = todas().find(x => x.nombre === nombre) || LETRAS_APP[0];
  return `${l.peso} ${Math.round(px)}px "${l.familia}", sans-serif`;
}
