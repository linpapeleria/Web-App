// Arma la carpeta www de cada app de Android a partir de lo que se publica en la web.
// Uso: node apps-android/preparar.mjs cuaderno | agenda | editor | letras | dibujo | campos | calcar
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const app = process.argv[2];
const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "..");
const www = join(here, app, "www");
if (!["cuaderno", "agenda", "editor", "letras", "dibujo", "campos", "calcar"].includes(app)) { console.error("Uso: node preparar.mjs cuaderno|agenda|editor|letras|dibujo|campos|calcar"); process.exit(1); }

// El editor de video, Letras, Dibujo, Campos y Calcar ya saben cuándo corren como app, así que se copian tal cual.
if (app === "editor" || app === "letras" || app === "dibujo" || app === "campos" || app === "calcar") {
  rmSync(www, { recursive: true, force: true });
  cpSync(join(repo, app), www, { recursive: true });
  const run = process.env.GITHUB_RUN_NUMBER || "local";
  const idx = join(www, "index.html");
  writeFileSync(idx, readFileSync(idx, "utf8").replace('<meta charset="utf-8">', `<meta charset="utf-8"><script>window.APP_BUILD = ${JSON.stringify("1." + run)};</script>`));
  console.log(`www de ${app} lista`);
  process.exit(0);
}

rmSync(www, { recursive: true, force: true });
mkdirSync(www, { recursive: true });
let lector;
if (app === "cuaderno") {
  cpSync(join(repo, "lector"), www, { recursive: true });
  lector = www;
} else {
  cpSync(join(repo, "index.html"), join(www, "index.html"));
  cpSync(join(repo, "icons"), join(www, "icons"), { recursive: true });
  cpSync(join(repo, "lector"), join(www, "lector"), { recursive: true });
  lector = join(www, "lector");
}

// Ajustes del Cuaderno para Android: guardar con "Compartir", sin Imprimir y sin service worker.
const f = join(lector, "js", "app.js");
let s = readFileSync(f, "utf8");
// El código del Cuaderno ya trae estos ajustes (const NATIVE): si están, no se toca nada.
const yaNativo = s.includes("const NATIVE =") || s.includes("NATIVE=");
const swap = (from, to, what) => {
  if (yaNativo) return;
  if (!s.includes(from)) { console.error("No encontré en lector/js/app.js: " + what); process.exit(1); }
  s = s.replace(from, to);
};
// El Cuaderno ya guarda solo en la app (galería o Descargas, o "Compartir" si no se puede): acá solo se marca que es la app.
swap("function downloadBlob(blob, name) {\n", `const NATIVE = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
function downloadBlob(blob, name) {
`, "la función downloadBlob");
swap('menuItem("i-file", "Imprimir", () => { closeSheet(); printDialog(); }, { keep: true }),', 'NATIVE ? null : menuItem("i-file", "Imprimir", () => { closeSheet(); printDialog(); }, { keep: true }),', "el botón Imprimir");
swap('if ("serviceWorker" in navigator && location.protocol === "https:") {', 'if (!NATIVE && "serviceWorker" in navigator && location.protocol === "https:") {', "el registro del service worker");
writeFileSync(f, s);
// número de versión visible en la app (Opciones), para saber qué .apk está instalado
const run = process.env.GITHUB_RUN_NUMBER || "local";
const fecha = new Date().toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
for (const idx of [join(www, "index.html"), join(lector, "index.html")]) {
  try {
    let h = readFileSync(idx, "utf8");
    const tag = `<script>window.APP_BUILD = ${JSON.stringify("1." + run + " · " + fecha)};</script>`;
    if (!h.includes("APP_BUILD")) h = h.includes("<head>") ? h.replace("<head>", "<head>" + tag) : h.replace('<meta charset="utf-8">', '<meta charset="utf-8">' + tag);
    writeFileSync(idx, h);
  } catch {}
}
console.log(`www de ${app} lista`);
