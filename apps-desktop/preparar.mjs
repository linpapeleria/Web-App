// Arma la carpeta www de la app de Windows a partir de lo que se publica en la web.
// Uso: node apps-desktop/preparar.mjs            (Cuaderno Todo en Uno)
//      node apps-desktop/preparar.mjs lite       (Cuaderno Lite)
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const lite = process.argv[2] === "lite";
const repo = join(here, "..");
const www = join(here, "cuaderno", "www");
rmSync(www, { recursive: true, force: true });
mkdirSync(www, { recursive: true });
// el editor va al lado, como en la web, para "Mandar al Editor"
for (const d of ["lector", "editor", "icons"]) cpSync(join(repo, d), join(www, d), { recursive: true });
const run = process.env.GITHUB_RUN_NUMBER || "local";
const fecha = new Date().toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const idx = join(www, "lector", "index.html");
let h = readFileSync(idx, "utf8");
const tag = `<script>window.APP_BUILD = ${JSON.stringify("PC 1." + run + " · " + fecha)};</script>` + (lite ? "<script>window.CUADERNO_LITE = true;</script>" : "");
h = h.includes("<head>") ? h.replace("<head>", "<head>" + tag) : h.replace('<meta charset="utf-8">', '<meta charset="utf-8">' + tag);
writeFileSync(idx, h);
if (lite) {
  // otro nombre y otro programa, así se instala al lado del Cuaderno Todo en Uno sin pisarlo
  const pj = join(here, "cuaderno", "package.json");
  const pk = JSON.parse(readFileSync(pj, "utf8"));
  pk.name = "cuaderno-lite"; pk.productName = "Cuaderno Lite"; pk.description = "Cuaderno Lite, de Lin Papelería Digital";
  Object.assign(pk.build, { appId: "com.linpapeleria.cuadernolite", productName: "Cuaderno Lite" });
  pk.build.win.artifactName = "Cuaderno-Lite-Instalador.${ext}";
  pk.build.nsis.shortcutName = "Cuaderno Lite";
  writeFileSync(pj, JSON.stringify(pk, null, 2) + "\n");
  for (const f of ["icon.ico", "icon.png"]) cpSync(join(here, "cuaderno-lite-icono", f), join(here, "cuaderno", "build", f)); // su propio ícono
  const mj = join(here, "cuaderno", "main.js");
  writeFileSync(mj, readFileSync(mj, "utf8").split('title: "Cuaderno Todo en Uno"').join('title: "Cuaderno Lite"'));
}
console.log(lite ? "www del Cuaderno Lite para Windows lista" : "www de la app de Windows lista");
