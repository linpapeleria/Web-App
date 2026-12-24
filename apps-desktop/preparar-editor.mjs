// Arma la carpeta www del Editor para Windows a partir de lo que se publica en la web.
// Uso: node apps-desktop/preparar-editor.mjs
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "..");
const www = join(here, "editor", "www");
rmSync(www, { recursive: true, force: true });
mkdirSync(www, { recursive: true });
for (const d of ["editor", "icons"]) cpSync(join(repo, d), join(www, d), { recursive: true });
const run = process.env.GITHUB_RUN_NUMBER || "local";
const idx = join(www, "editor", "index.html");
let h = readFileSync(idx, "utf8");
const tag = `<script>window.APP_BUILD = ${JSON.stringify("PC 1." + run)};</script>`;
h = h.includes("<head>") ? h.replace("<head>", "<head>" + tag) : h.replace(/<meta charset="utf-8">/i, m => m + tag);
writeFileSync(idx, h);
console.log("www del Editor para Windows lista");
