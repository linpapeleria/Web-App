// Busca problemas en los campos y links, y los arregla en la pantalla (todo se puede deshacer).
import { normalizarURL } from "./guardar.js";

const MIN = 8;
export function revisar(m) {
  const lista = [];
  const add = (o) => { if (o.cuantos) lista.push(o); };
  const con = (k) => m.items.filter((it) => it.problemas?.[k]);

  add({ id: "xfa", titulo: "Formulario viejo que tapa los campos", detalle: "Algunos lectores muestran ese y no tus campos.", cuantos: m.info.xfa && !m.info.quitarXfa ? 1 : 0, auto: true,
    arreglar: () => { m.info.quitarXfa = true; } });

  const dibujo = m.items.filter((it) => it.tipo !== "otro" && (it.problemas?.sinDibujo || it.problemas?.dibujoViejo) && it.aspecto === "orig");
  add({ id: "dibujo", titulo: "Campos que no se ven o no muestran lo escrito", detalle: "Se les arma el dibujo de nuevo.", cuantos: dibujo.length, items: dibujo, auto: true,
    arreglar: () => dibujo.forEach((it) => { it.aspecto = "nuevo"; if (it.forma?.tipo === "orig") it.forma = { tipo: "vector", id: "tilde" }; delete it.problemas.sinDibujo; delete it.problemas.dibujoViejo; }) });

  const estado = con("estadoRaro");
  add({ id: "estado", titulo: "Casillas marcadas con un valor que no existe", detalle: "Quedan sin marcar.", cuantos: estado.length, items: estado, auto: true,
    arreglar: () => estado.forEach((it) => { it.marcada = false; delete it.problemas.estadoRaro; }) });

  const sinTipo = con("sinTipo");
  add({ id: "sinTipo", titulo: "Campos sin tipo", detalle: "Ningún lector los usa. Quedan como texto o casilla.", cuantos: sinTipo.length, items: sinTipo, auto: true,
    arreglar: () => sinTipo.forEach((it) => { delete it.problemas.sinTipo; it.aspecto = "nuevo"; }) });

  const sinNombre = m.items.filter((it) => !String(it.nombre || "").trim());
  add({ id: "sinNombre", titulo: "Campos sin nombre", detalle: "Se les pone uno.", cuantos: sinNombre.length, items: sinNombre, auto: true,
    arreglar: () => sinNombre.forEach((it) => { it.nombre = nombreLibre(m, base(it)); delete it.problemas.sinNombre; }) });

  // mismo nombre con distinto tipo: se pisan entre sí
  const porNombre = new Map();
  for (const it of m.items) { const n = String(it.nombre || "").trim(); if (!n) continue; if (!porNombre.has(n)) porNombre.set(n, []); porNombre.get(n).push(it); }
  const choque = [];
  for (const [, its] of porNombre) { const t = new Set(its.map((i) => i.tipo)); if (t.size > 1) choque.push(...its.filter((i) => i.tipo !== its[0].tipo)); }
  add({ id: "choque", titulo: "Campos distintos con el mismo nombre", detalle: "Se pisan entre sí. Se les cambia el nombre.", cuantos: choque.length, items: choque, auto: true,
    arreglar: () => choque.forEach((it) => { it.nombre = nombreLibre(m, it.nombre); }) });

  const letra = con("sinLetra").filter((it) => it.letra === "orig" || !it.tam && it.problemas.sinLetra);
  add({ id: "letra", titulo: "Campos sin letra", detalle: "Quedan con Helvetica.", cuantos: letra.length, items: letra, auto: true,
    arreglar: () => letra.forEach((it) => { it.letra = "Helv"; it.aspecto = "nuevo"; delete it.problemas.sinLetra; }) });

  const sueltos = m.items.filter((it) => it.problemas?.suelto || it.problemas?.fueraDelFormulario);
  add({ id: "sueltos", titulo: "Campos que no estaban bien anotados", detalle: "Al guardar quedan en su hoja y en el formulario.", cuantos: sueltos.length, items: sueltos, auto: true,
    arreglar: () => sueltos.forEach((it) => { delete it.problemas.suelto; delete it.problemas.fueraDelFormulario; }) });

  const fuera = m.items.filter((it) => fueraDeHoja(m, it) || tamaño(it) < 2);
  add({ id: "fuera", titulo: "Campos fuera de la hoja o sin tamaño", detalle: "Se acomodan adentro.", cuantos: fuera.length, items: fuera, auto: true,
    arreglar: () => fuera.forEach((it) => acomodar(m, it)) });

  const sinHttps = m.links.filter((l) => l.tipo === "web" && l.problemas?.sinHttps);
  add({ id: "https", titulo: "Links sin https://", detalle: "Algunos lectores no los abren.", cuantos: sinHttps.length, links: sinHttps, auto: true,
    arreglar: () => sinHttps.forEach((l) => { l.url = normalizarURL(l.url); l.cambiado = true; delete l.problemas.sinHttps; }) });

  const sinDestino = m.links.filter((l) => l.problemas?.sinDestino || (l.tipo === "pagina" && (l.irA == null || l.irA >= m.hojas.length)));
  add({ id: "sinDestino", titulo: "Links que no van a ningún lado", detalle: "Tocá Ver para elegir adónde van.", cuantos: sinDestino.length, links: sinDestino, auto: false });

  // los que pueden ser a propósito
  const repetidos = [];
  for (const [, its] of porNombre) if (its.length > 1 && its.every((i) => i.tipo === its[0].tipo) && ["texto", "casilla", "lista"].includes(its[0].tipo)) repetidos.push(...its.slice(1));
  add({ id: "repetidos", titulo: "Campos que se copian entre sí", detalle: "Lo que escribís en uno aparece en los otros. Puede ser a propósito.", cuantos: repetidos.length, items: repetidos, auto: false, boton: "Separarlos",
    arreglar: () => repetidos.forEach((it) => { it.nombre = nombreLibre(m, it.nombre); }) });

  const ocultos = m.items.filter((it) => it.oculto);
  add({ id: "ocultos", titulo: "Campos ocultos", detalle: "No se ven en ningún lector.", cuantos: ocultos.length, items: ocultos, auto: false, boton: "Mostrarlos",
    arreglar: () => ocultos.forEach((it) => { it.oculto = false; }) });

  const bloq = m.items.filter((it) => it.bloqueado && it.tipo !== "otro");
  add({ id: "bloqueados", titulo: "Campos bloqueados", detalle: "No se puede escribir ni marcar.", cuantos: bloq.length, items: bloq, auto: false, boton: "Desbloquearlos",
    arreglar: () => bloq.forEach((it) => { it.bloqueado = false; }) });

  const escritos = m.items.filter((it) => (it.tipo === "texto" || it.tipo === "lista") && it.valor || (it.tipo === "casilla" || it.tipo === "opcion") && it.marcada);
  add({ id: "escritos", titulo: "Campos que ya traen algo escrito o marcado", detalle: "Para dejar la plantilla en blanco.", cuantos: escritos.length, items: escritos, auto: false, boton: "Vaciarlos",
    arreglar: () => escritos.forEach((it) => { if (it.tipo === "texto" || it.tipo === "lista") { it.valor = ""; it.aspecto = "nuevo"; } else it.marcada = false; }) });
  return lista;
}

export const base = (it) => ({ texto: "texto", casilla: "casilla", opcion: "grupo", lista: "lista", foto: "foto_" + (it.formaFoto || "recto"), otro: "campo" })[it.tipo] || "campo";
export function nombreLibre(m, pre) {
  const usados = new Set(m.items.map((i) => String(i.nombre || "")));
  const raiz = String(pre || "campo").replace(/_\d+$/, "");
  for (let i = 1; ; i++) { const n = `${raiz}_${i}`; if (!usados.has(n)) return n; }
}
const tamaño = (it) => Math.min(it.rect[2] - it.rect[0], it.rect[3] - it.rect[1]);
function fueraDeHoja(m, it) {
  const c = m.hojas[it.pagina]?.caja; if (!c) return false;
  return it.rect[2] < c[0] + 1 || it.rect[0] > c[2] - 1 || it.rect[3] < c[1] + 1 || it.rect[1] > c[3] - 1;
}
function acomodar(m, it) {
  const c = m.hojas[it.pagina].caja;
  let [x0, y0, x1, y1] = it.rect;
  if (x1 - x0 < MIN) x1 = x0 + Math.max(MIN, 14);
  if (y1 - y0 < MIN) y1 = y0 + Math.max(MIN, 14);
  const w = Math.min(x1 - x0, c[2] - c[0]), h = Math.min(y1 - y0, c[3] - c[1]);
  x0 = Math.min(Math.max(x0, c[0]), c[2] - w); y0 = Math.min(Math.max(y0, c[1]), c[3] - h);
  it.rect = [x0, y0, x0 + w, y0 + h];
  it.aspecto = "nuevo";
}
