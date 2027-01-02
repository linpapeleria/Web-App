// Guiones Todo en Uno · datos guardados en este dispositivo (sin cuenta, sin internet).
const CLAVE = "guiones-todo-en-uno-v1";

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

function vacio() {
  return { guiones: [], checklists: [], ajustes: { ppm: 160 } };
}

export function cargar() {
  try {
    const d = JSON.parse(localStorage.getItem(CLAVE) || "null");
    if (!d || !Array.isArray(d.guiones)) return vacio();
    d.checklists ||= []; d.ajustes ||= { ppm: 160 };
    return d;
  } catch { return vacio(); }
}

export function guardar(d) {
  try { localStorage.setItem(CLAVE, JSON.stringify(d)); return true; }
  catch { return false; }
}

// Pedirle al navegador que no borre los datos si falta espacio.
export function pedirQueDure() { navigator.storage?.persist?.().catch(() => {}); }

export function nuevoGuion() {
  const t = Date.now();
  return { id: uid(), titulo: "", etiqueta: "", texto: "", items: [], creado: t, editado: t };
}

export function palabras(texto) { return (texto.match(/\S+/g) || []).length; }

export function duracion(texto, ppm) {
  const s = Math.round(palabras(texto) / (ppm / 60));
  if (!s) return "";
  if (s < 60) return `≈ ${s} s`;
  const m = Math.floor(s / 60), r = s % 60;
  return r ? `≈ ${m} min ${r} s` : `≈ ${m} min`;
}

export function avance(items) {
  const pts = items.filter((i) => !i.titulo);
  return { hechos: pts.filter((i) => i.hecho).length, total: pts.length };
}

/* ---------- checklist desde texto ----------
   Acepta listas con -, *, •, [ ], [x], ☐, ☑, números. Los renglones con # o que terminan en ":" son títulos. */
export function checklistDeTexto(texto) {
  const items = [];
  for (let l of String(texto).replace(/^\uFEFF/, "").replace(/\r/g, "").split("\n")) {
    l = l.trim(); if (!l) continue;
    const hecho = /^(?:[-*•]\s*)?\[[xX✓✔]\]|^[✓✔☑✅]/.test(l);
    const limpio = l.replace(/^(?:[-*•]\s*)?\[[ xX✓✔]?\]\s*/, "").replace(/^[-*•☐☑✓✔✅□■▪◦]\s*/, "").replace(/^\d+[.)]\s+/, "").trim();
    if (!limpio) continue;
    if (/^#+\s/.test(l) || (/:$/.test(limpio) && limpio.length < 60)) items.push({ id: uid(), titulo: true, t: limpio.replace(/^#+\s*/, "").replace(/:$/, "") });
    else items.push({ id: uid(), t: limpio.slice(0, 300), hecho });
  }
  return items;
}

/* ---------- checklist desde una página HTML (Notion, Google Docs, guardada del navegador) ---------- */
export function checklistDeHtml(htmlTexto) {
  const doc = new DOMParser().parseFromString(htmlTexto, "text/html");
  const nombre = (doc.querySelector("title")?.textContent || "").trim();
  doc.querySelectorAll("script,style,noscript,head").forEach((n) => n.remove());
  const items = [];
  const limpio = (t) => t.replace(/\s+/g, " ").trim();
  const hecho = (n) => !!(n.querySelector("input[type=checkbox]:checked, input[type=checkbox][checked], .checkbox-on, [aria-checked=true]") || n.matches?.(".checked, .done, .completed"));
  const vistos = new Set();
  for (const n of doc.body.querySelectorAll("h1,h2,h3,h4,h5,h6,li,label,tr,p")) {
    if ([...vistos].some((v) => v.contains(n))) continue;
    if (n.tagName === "P" && (n.closest("li,label,td") || !n.querySelector("input[type=checkbox]"))) continue;
    if (n.tagName === "LABEL" && (n.closest("li") || (!n.querySelector("input[type=checkbox]") && !n.htmlFor))) continue;
    if (n.tagName === "TR" && !n.querySelector("input[type=checkbox]")) continue;
    const copia = n.cloneNode(true); copia.querySelectorAll("ul,ol").forEach((x) => x.remove());
    const t = limpio(copia.textContent).replace(/^[☐☑✓✔□■▪◦•\-*]\s*/, "");
    if (!t) continue;
    if (/^H\d$/.test(n.tagName)) { if (t !== nombre || items.length) items.push({ id: uid(), titulo: true, t: t.slice(0, 120) }); }
    else items.push({ id: uid(), t: t.slice(0, 300), hecho: hecho(copia) || /^[☑✓✔]/.test(limpio(n.textContent)) });
    if (n.tagName !== "LI") vistos.add(n);
  }
  if (!items.some((i) => !i.titulo)) return { nombre, items: checklistDeTexto(doc.body.textContent || "") };
  return { nombre, items };
}

export function pareceHtml(t) {
  return /^\uFEFF?\s*(<!--[\s\S]*?-->\s*)?(<!doctype|<html|<head|<meta|<body|<ul|<ol|<div|<table|<h\d)/i.test(t);
}

/* ---------- leer archivos: .txt, .md, .html, .docx ---------- */
async function inflar(bytes) {
  const r = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(r).arrayBuffer());
}
async function sacarDeZip(buf, nombre) {
  const v = new DataView(buf), u8 = new Uint8Array(buf);
  let fin = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 70000); i--) if (v.getUint32(i, true) === 0x06054b50) { fin = i; break; }
  if (fin < 0) throw new Error("No pude abrir el .docx");
  const n = v.getUint16(fin + 10, true); let p = v.getUint32(fin + 16, true);
  const dec = new TextDecoder();
  for (let k = 0; k < n; k++) {
    const metodo = v.getUint16(p + 10, true), comp = v.getUint32(p + 20, true);
    const ln = v.getUint16(p + 28, true), le = v.getUint16(p + 30, true), lc = v.getUint16(p + 32, true), local = v.getUint32(p + 42, true);
    const nom = dec.decode(u8.subarray(p + 46, p + 46 + ln));
    if (nom === nombre) {
      const lnl = v.getUint16(local + 26, true), lel = v.getUint16(local + 28, true);
      const datos = u8.subarray(local + 30 + lnl + lel, local + 30 + lnl + lel + comp);
      return dec.decode(metodo === 0 ? datos : await inflar(datos));
    }
    p += 46 + ln + le + lc;
  }
  throw new Error("No encontré texto en el .docx");
}

/** Devuelve { texto, html } del archivo. */
export async function leerArchivo(file) {
  if (/\.docx$/i.test(file.name) || /wordprocessingml/.test(file.type)) {
    const xml = await sacarDeZip(await file.arrayBuffer(), "word/document.xml");
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
    const lineas = [...doc.getElementsByTagNameNS(W, "p")].map((p) => {
      const t = [...p.getElementsByTagNameNS(W, "t")].map((x) => x.textContent).join("");
      const lista = p.getElementsByTagNameNS(W, "numPr").length > 0;
      return lista && t ? "- " + t : t;
    });
    return { texto: lineas.join("\n").replace(/\n{3,}/g, "\n\n").trim(), html: false };
  }
  const texto = (await file.text()).replace(/^\uFEFF/, "");
  return { texto, html: /\.html?$/i.test(file.name) || file.type === "text/html" || pareceHtml(texto) };
}

/** Un Google Doc compartido con "cualquier persona con el link". */
export async function leerGoogleDoc(link) {
  const id = link.match(/\/document\/d\/([\w-]+)/)?.[1];
  if (!id) throw new Error("Ese no es un link de Google Docs");
  const r = await fetch(`https://docs.google.com/document/d/${id}/export?format=txt`).catch(() => null);
  if (!r || !r.ok) throw new Error("No pude abrirlo. Revisá que esté compartido con cualquier persona con el link");
  const t = await r.text();
  if (/<html/i.test(t.slice(0, 200))) throw new Error("Tiene que estar compartido con cualquier persona con el link");
  return t.replace(/^\uFEFF/, "").trim();
}

/** Texto para copiar o bajar. */
export function comoTexto(g, conChecklist) {
  let s = (g.titulo ? g.titulo + "\n\n" : "") + g.texto.trim();
  if (conChecklist && g.items.length) {
    s += "\n\nChecklist\n" + g.items.map((i) => i.titulo ? `\n${i.t}:` : `${i.hecho ? "[x]" : "[ ]"} ${i.t}`).join("\n");
  }
  return s.trim() + "\n";
}
