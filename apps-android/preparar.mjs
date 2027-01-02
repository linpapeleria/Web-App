// Arma la carpeta www de cada app de Android a partir de lo que se publica en la web.
// Uso: node apps-android/preparar.mjs cuaderno | cuaderno-lite | agenda | editor | letras | dibujo | campos | calcar | guiones
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const app = process.argv[2];
const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "..");
const www = join(here, app, "www");
if (!["cuaderno", "cuaderno-lite", "agenda", "editor", "letras", "dibujo", "campos", "calcar", "guiones"].includes(app)) { console.error("Uso: node preparar.mjs cuaderno|agenda|editor|letras|dibujo|campos|calcar|guiones"); process.exit(1); }

// El editor de video, Letras, Dibujo, Campos, Calcar y Guiones ya saben cuándo corren como app, así que se copian tal cual.
if (app === "editor" || app === "letras" || app === "dibujo" || app === "campos" || app === "calcar" || app === "guiones") {
  rmSync(www, { recursive: true, force: true });
  cpSync(join(repo, app), www, { recursive: true });
  const run = process.env.GITHUB_RUN_NUMBER || "local";
  const idx = join(www, "index.html");
  writeFileSync(idx, readFileSync(idx, "utf8").replace('<meta charset="utf-8">', `<meta charset="utf-8"><script>window.APP_BUILD = ${JSON.stringify("1." + run)};</script>`));
  console.log(`www de ${app} lista`);
  process.exit(0);
}

// El Cuaderno Lite es la misma app de Android que el Cuaderno, con otro nombre y otro paquete, así se instalan las dos.
if (app === "cuaderno-lite") {
  const base = join(here, "cuaderno"), dest = join(here, app);
  rmSync(dest, { recursive: true, force: true });
  const fuera = ["node_modules", "www", join("android", "build"), join("android", ".gradle"), join("android", "app", "build"), join("android", "app", "src", "main", "assets", "public")].map(x => join(base, x));
  cpSync(base, dest, { recursive: true, filter: src => !fuera.some(x => src === x || src.startsWith(x + "/") || src.startsWith(x + "\\")) });
  const cambiar = (file, pares) => { let t = readFileSync(file, "utf8"); for (const [a, b] of pares) { if (!t.includes(a)) { console.error("No encontré en " + file + ": " + a); process.exit(1); } t = t.split(a).join(b); } writeFileSync(file, t); };
  cambiar(join(dest, "capacitor.config.json"), [['"com.linpapeleria.cuaderno"', '"com.linpapeleria.cuadernolite"'], ['"Cuaderno Todo en Uno"', '"Cuaderno Lite"']]);
  cambiar(join(dest, "android", "app", "build.gradle"), [['applicationId "com.linpapeleria.cuaderno"', 'applicationId "com.linpapeleria.cuadernolite"']]);
  cpSync(join(here, "cuaderno-lite-icono"), join(dest, "android", "app", "src", "main", "res"), { recursive: true }); // su propio ícono
  cambiar(join(dest, "android", "app", "src", "main", "res", "values", "strings.xml"), [[">Cuaderno Todo en Uno<", ">Cuaderno Lite<"], [">com.linpapeleria.cuaderno<", ">com.linpapeleria.cuadernolite<"]]);
}

rmSync(www, { recursive: true, force: true });
mkdirSync(www, { recursive: true });
let lector;
if (app === "cuaderno" || app === "cuaderno-lite") {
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
    const marca = tag + (app === "cuaderno-lite" ? "<script>window.CUADERNO_LITE = true;</script>" : "");
    if (!h.includes("APP_BUILD")) h = h.includes("<head>") ? h.replace("<head>", "<head>" + marca) : h.replace('<meta charset="utf-8">', '<meta charset="utf-8">' + marca);
    writeFileSync(idx, h);
  } catch {}
}
console.log(`www de ${app} lista`);
