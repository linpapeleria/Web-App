// Letras para tipear: las de la app y las que sube cada persona (.ttf, .otf, .woff).
import * as store from "./store.js";
import { FONTS } from "./decorar.js";

const W = "vendor/fonts/woff/";
// cada una con su archivo .woff, que es el que se mete en el PDF (el .woff2 no se puede recortar)
export const TYPE_FONTS = [
  { key: "DM Sans", name: "DM Sans", family: "DM Sans", weight: 500, file: W + "dm-sans-latin-500-normal.woff" },
  { key: "Fraunces", name: "Fraunces", family: "Fraunces", weight: 600, file: W + "fraunces-latin-600-normal.woff" },
  { key: "Playfair", name: "Playfair", family: "Playfair Display", weight: 700, file: W + "playfair-display-latin-700-normal.woff" },
  { key: "Caveat", name: "Caveat", family: "Caveat", weight: 700, file: W + "caveat-latin-700-normal.woff" },
  { key: "Patrick Hand", name: "Patrick Hand", family: "Patrick Hand", weight: 400, file: W + "patrick-hand-latin-400-normal.woff" },
  { key: "Dancing", name: "Dancing", family: "Dancing Script", weight: 700, file: W + "dancing-script-latin-700-normal.woff" },
  { key: "Pacifico", name: "Pacifico", family: "Pacifico", weight: 400, file: W + "pacifico-latin-400-normal.woff" },
  { key: "Amatic", name: "Amatic", family: "Amatic SC", weight: 700, file: W + "amatic-sc-latin-700-normal.woff" },
  { key: "Nunito", name: "Nunito", family: "Nunito", weight: 600, file: W + "nunito-latin-600-normal.woff" },
  { key: "Arimo", name: "Arimo (tipo Arial)", family: "Arimo", weight: 400, file: W + "arimo-latin-400-normal.woff" },
  { key: "Tinos", name: "Tinos (tipo Times)", family: "Tinos", weight: 400, file: W + "tinos-latin-400-normal.woff" },
  { key: "EB Garamond", name: "EB Garamond", family: "EB Garamond", weight: 500, file: W + "eb-garamond-latin-500-normal.woff" },
  { key: "Lato", name: "Lato", family: "Lato", weight: 400, file: W + "lato-latin-400-normal.woff" },
  { key: "Montserrat", name: "Montserrat", family: "Montserrat", weight: 500, file: W + "montserrat-latin-500-normal.woff" },
  { key: "Poppins", name: "Poppins", family: "Poppins", weight: 500, file: W + "poppins-latin-500-normal.woff" },
  { key: "Roboto", name: "Roboto", family: "Roboto", weight: 400, file: W + "roboto-latin-400-normal.woff" },
  { key: "Jost", name: "Jost (tipo Futura)", family: "Jost", weight: 500, file: W + "jost-latin-500-normal.woff" },
];
let mine = [];   // [{ id, name, blob }]
const famOf = id => "LinU-" + id;

/** Carga las letras subidas y las suma a la lista de Insertar > Texto y de la portada. */
export async function loadMyFonts() {
  mine = (await store.getPref("myFonts", [])) || [];
  for (const f of mine) await register(f).catch(() => {});
  syncDecoFonts();
  return mine;
}
async function register(f) {
  const face = new FontFace(famOf(f.id), await f.blob.arrayBuffer());
  await face.load(); document.fonts.add(face);
}
function syncDecoFonts() {
  for (let i = FONTS.length - 1; i >= 0; i--) if (FONTS[i].mine) FONTS.splice(i, 1);
  for (const f of mine) FONTS.push({ name: f.name, css: `400 {s}px "${famOf(f.id)}", sans-serif`, mine: true });
}
/** Suma una letra subida. Devuelve su clave, o tira un error si el archivo no es una letra. */
export async function addMyFont(file) {
  if (!/\.(ttf|otf|woff)$/i.test(file.name || "")) throw new Error("tiene que ser un archivo .ttf, .otf o .woff");
  const f = { id: Date.now().toString(36), name: (file.name || "Mi letra").replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").slice(0, 30), blob: file };
  try { await register(f); } catch { throw new Error("ese archivo no es una letra que se pueda usar"); }
  mine.push(f);
  await store.setPref("myFonts", mine);
  syncDecoFonts();
  return "mine:" + f.id;
}
/** Quita una letra subida y la devuelve, para poder volver a ponerla. */
export async function removeMyFont(id) {
  const f = mine.find(x => x.id === id);
  mine = mine.filter(x => x.id !== id);
  await store.setPref("myFonts", mine);
  syncDecoFonts();
  return f || null;
}
/** Vuelve a poner una letra quitada, en el mismo lugar y con la misma clave. */
export async function restoreMyFont(f, at = mine.length) {
  if (!f || mine.some(x => x.id === f.id)) return;
  await register(f).catch(() => {});
  mine.splice(Math.min(at, mine.length), 0, f);
  await store.setPref("myFonts", mine);
  syncDecoFonts();
}
export const myFonts = () => mine.slice();
export const myFontFamily = id => famOf(id);
/** Todas las letras para tipear: la del PDF, las de la app y las subidas. */
export function typeFonts() {
  return [{ key: "", name: "La del PDF" }, ...TYPE_FONTS,
    ...mine.map(f => ({ key: "mine:" + f.id, name: f.name, family: famOf(f.id), weight: 400, mine: true, id: f.id }))];
}
export const typeFont = key => key ? typeFonts().find(f => f.key === key) || null : null;
/** El archivo de la letra, para meterlo en el PDF. */
export async function typeFontBytes(key) {
  const f = typeFont(key);
  if (!f) return null;
  if (f.mine) return await mine.find(m => m.id === f.id).blob.arrayBuffer();
  return await (await fetch(f.file)).arrayBuffer();
}
