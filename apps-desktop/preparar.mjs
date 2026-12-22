// Arma la carpeta www de la app de Windows a partir de lo que se publica en la web.
// Uso: node apps-desktop/preparar.mjs
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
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
const tag = `<script>window.APP_BUILD = ${JSON.stringify("PC 1." + run + " · " + fecha)};</script>`;
h = h.includes("<head>") ? h.replace("<head>", "<head>" + tag) : h.replace('<meta charset="utf-8">', '<meta charset="utf-8">' + tag);
writeFileSync(idx, h);
console.log("www de la app de Windows lista");
