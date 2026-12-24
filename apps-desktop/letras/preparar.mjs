// Copia la web de Letras (carpeta letras/) adentro de la app de Windows.
// Uso: node apps-desktop/letras/preparar.mjs
import { cpSync, rmSync, readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const www = join(here, "www");
rmSync(www, { recursive: true, force: true });
cpSync(join(here, "..", "..", "letras"), www, { recursive: true });
const run = process.env.GITHUB_RUN_NUMBER || "local";
const idx = join(www, "index.html");
writeFileSync(idx, readFileSync(idx, "utf8").replace('<meta charset="utf-8">', `<meta charset="utf-8"><script>window.APP_BUILD = ${JSON.stringify("PC 1." + run)};</script>`));
console.log("www de Letras para Windows lista");
