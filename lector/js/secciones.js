// Ir directo a una sección de la agenda desde un enlace: ?seccion=Mi%20Energía
// Busca la sección por su nombre en el índice (marcadores) del PDF, así sirve para
// Pro, Plus y Ultra (cada una tiene la sección en otra página) y aunque la clienta
// haya agregado hojas. Los nombres que usa la app web se traducen acá a los del índice.

const ALIAS = {
  "games journal": ["Games Tracker"],
  "book journal": ["Book Tracker"],
  "movie journal": ["Movie Tracker"],
  "playlist": ["Mi Playlist"],
  "music journal": ["Mi Playlist"],
  "impulsos": ["Impulsos por Tipo", "Impulse Box"],
  "impulsos financieros": ["Financieros", "Impulsos por Tipo", "Impulse Box"],
  "impulsos ideas repentinas": ["Ideas Repentinas", "Impulsos por Tipo", "Impulse Box"],
  "impulsos en caliente": ["En Caliente", "Impulsos por Tipo", "Impulse Box"],
  "accre": ["Modelo ACCRE"],
};

export const norm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "")
  .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Nombres del índice que valen para lo pedido, en orden de preferencia. */
export function candidates(name) {
  const n = norm(name);
  return [...(ALIAS[n] || []).map(norm), n];
}

/** Todos los títulos del índice, normalizados (para saber sin abrirlo qué cuaderno tiene qué). */
export async function outlineTitles(pdf) {
  const out = new Set();
  const walk = items => { for (const it of items || []) { out.add(norm(it.title)); walk(it.items); } };
  walk(await pdf.getOutline().catch(() => null));
  return [...out];
}

/** ¿Este cuaderno (por sus títulos guardados) tiene la sección? */
export function hasSection(titles, name) {
  if (!titles?.length) return false;
  const set = new Set(titles);
  return candidates(name).some(c => set.has(c));
}

/** Número de página (desde 1) de la sección, o null si este PDF no la tiene. */
export async function findSectionPage(pdf, name) {
  const outline = await pdf.getOutline().catch(() => null);
  if (!outline?.length) return null;
  const flat = [];
  const walk = items => { for (const it of items || []) { flat.push(it); walk(it.items); } };
  walk(outline);
  for (const c of candidates(name)) {
    const it = flat.find(x => norm(x.title) === c);
    if (!it?.dest) continue;
    try {
      const dest = typeof it.dest === "string" ? await pdf.getDestination(it.dest) : it.dest;
      if (!dest) continue;
      const ref = dest[0];
      const idx = typeof ref === "number" ? ref : await pdf.getPageIndex(ref);
      return idx + 1;
    } catch { /* sigue con el próximo nombre */ }
  }
  return null;
}
