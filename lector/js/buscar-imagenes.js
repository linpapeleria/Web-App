/* Buscador de imágenes libres (Openverse: Wikimedia, Flickr y otros con licencia que deja usarlas).
   Tocas una y va directo a la hoja, sin descargarla. */
const API = "https://api.openverse.org/v1/images/";
const KINDS = [["todo", "Todo"], ["sinfondo", "Sin fondo"], ["dibujos", "Dibujos"], ["fotos", "Fotos"]];

function params(q, kind, page) {
  const p = new URLSearchParams({ q, page_size: "20", page: String(page), mature: "false" });
  if (kind === "sinfondo") p.set("extension", "png");
  if (kind === "dibujos") p.set("category", "illustration,digitized_artwork");
  if (kind === "fotos") p.set("category", "photograph");
  return p;
}

async function blobOk(url) {
  const r = await fetch(url, { mode: "cors" });
  if (!r.ok) throw new Error(String(r.status));
  const b = await r.blob();
  if (!b.type.startsWith("image/") || b.size < 200) throw new Error("no es imagen");
  return b;
}

/* la imagen grande: primero por Openverse (que deja leerla), si no la original, y si no la miniatura */
async function fullImage(item) {
  const tries = item.commons ? [item.url, item.thumbnail] : [`${API}${item.id}/thumb/?full_size=true&compressed=false`, item.url, item.thumbnail || `${API}${item.id}/thumb/`];
  for (const u of tries) {
    if (!u) continue;
    try { return await blobOk(u); } catch {}
  }
  throw new Error("No se pudo traer esa imagen");
}

/* si Openverse no anda, se busca en Wikimedia Commons (también libre) */
async function commonsSearch(q, kind, page) {
  const extra = kind === "sinfondo" ? " filetype:png" : kind === "dibujos" ? " filetype:svg|png" : kind === "fotos" ? " filetype:jpg" : "";
  const p = new URLSearchParams({ action: "query", format: "json", origin: "*", generator: "search", gsrnamespace: "6", gsrlimit: "20",
    gsroffset: String((page - 1) * 20), gsrsearch: q + extra, prop: "imageinfo", iiprop: "url|mime", iiurlwidth: "400" });
  const r = await fetch("https://commons.wikimedia.org/w/api.php?" + p);
  if (!r.ok) throw new Error("El buscador no respondió. Prueba de nuevo.");
  const d = await r.json();
  const pages = Object.values(d.query?.pages || {}).sort((a, b) => (a.index || 0) - (b.index || 0));
  const results = pages.map(pg => { const ii = pg.imageinfo?.[0]; return ii && /^image\//.test(ii.mime) ? { id: "c" + pg.pageid, title: (pg.title || "").replace(/^File:|\.[a-z]+$/gi, ""), url: ii.thumburl || ii.url, thumbnail: ii.thumburl || ii.url, commons: true } : null; }).filter(Boolean);
  return { results, page_count: d.continue ? page + 1 : page };
}

/* ui: { el, openSheet, closeSheet, toast, busy, pick(file) }; startKind: todo, sinfondo, dibujos o fotos */
export function imageSearchSheet(ui, startQ = "", startKind = "todo") {
  const { el } = ui;
  let kind = startKind, page = 1, q = "", loading = false, more = false, useCommons = false;
  const input = el("input", { type: "search", placeholder: "Buscar imágenes", value: startQ, enterkeyhint: "search", autocomplete: "off" });
  const grid = el("div", { class: "is-grid" });
  const msg = el("p", { class: "muted small-hint is-msg" });
  const moreBtn = el("button", { class: "btn ghost small", hidden: true, onclick: () => run(false) }, "Ver más");
  const chips = el("div", { class: "chips" });
  for (const [k, t] of KINDS) chips.append(el("button", { class: "chip", "data-k": k, "aria-pressed": String(k === kind), text: t, onclick: () => {
    kind = k; chips.querySelectorAll(".chip").forEach(c => c.setAttribute("aria-pressed", String(c.dataset.k === kind)));
    if (q) run(true);
  } }));

  async function choose(item) {
    ui.busy(true, "Trayendo la imagen…");
    try {
      const b = await fullImage(item);
      const ext = (b.type.split("/")[1] || "png").replace("jpeg", "jpg").replace(/\+.*/, "");
      const name = ((item.title || "imagen").replace(/[^\p{L}\p{N} _-]+/gu, "").trim().slice(0, 40) || "imagen") + "." + ext;
      ui.busy(false);
      ui.closeSheet();
      await ui.pick(new File([b], name, { type: b.type }));
    } catch (e) { ui.busy(false); ui.toast(e.message, 4000); }
  }

  async function run(fresh) {
    const term = input.value.trim(); if (!term || loading) return;
    if (fresh || term !== q) { page = 1; grid.replaceChildren(); useCommons = false; }
    q = term; loading = true; moreBtn.hidden = true;
    msg.textContent = "Buscando…"; msg.hidden = false;
    try {
      let d = null;
      if (!useCommons) {
        try {
          const r = await fetch(`${API}?${params(q, kind, page)}`, { headers: { Accept: "application/json" } });
          if (r.ok) d = await r.json();
        } catch {}
        if (!d && page === 1) useCommons = true; // Openverse no respondió: se sigue con Wikimedia
      }
      if (!d) d = await commonsSearch(q, kind, page);
      const items = (d.results || []).filter(it => it.id);
      for (const it of items) {
        const img = el("img", { src: it.thumbnail || `${API}${it.id}/thumb/`, alt: it.title || "", loading: "lazy", referrerpolicy: "no-referrer" });
        img.onerror = () => img.closest(".is-item")?.remove();
        grid.append(el("button", { class: "is-item", type: "button", title: it.title || "", onclick: () => choose(it) }, img));
      }
      more = page < (d.page_count || 1) && items.length > 0;
      page++;
      msg.textContent = grid.childElementCount ? "" : "No encontré imágenes. Prueba con otra palabra.";
      msg.hidden = !msg.textContent;
      moreBtn.hidden = !more;
    } catch (e) {
      msg.textContent = /fetch|network|Failed/i.test(e.message) ? "No hay conexión con el buscador. Revisa tu internet." : e.message;
      msg.hidden = false;
    } finally { loading = false; }
  }

  input.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); run(true); } });
  ui.openSheet("Buscar imágenes", [
    el("div", { class: "is-search" }, input, el("button", { class: "btn small", onclick: () => run(true) }, "Buscar")),
    chips,
    msg, grid, moreBtn,
    el("p", { class: "muted small-hint", text: "Imágenes con licencia libre (Openverse y Wikimedia). Toca una para ponerla en la hoja." }),
  ]);
  msg.hidden = true;
  setTimeout(() => { input.focus(); if (startQ) run(true); }, 60);
}
