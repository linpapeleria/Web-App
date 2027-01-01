// Búsqueda de imágenes en bancos abiertos, sin cuentas ni claves: Openverse y Wikimedia Commons.

const POR_PAGINA = 24;

async function openverse(q, pagina, soloDibujos) {
  const u = new URL("https://api.openverse.org/v1/images/");
  u.searchParams.set("q", q); u.searchParams.set("page", String(pagina)); u.searchParams.set("page_size", String(POR_PAGINA));
  if (soloDibujos) u.searchParams.set("category", "illustration,digitized_artwork");
  const r = await fetch(u);
  if (!r.ok) throw new Error("openverse " + r.status);
  const d = await r.json();
  return (d.results || []).map((x) => ({
    id: "ov-" + x.id,
    fuente: "Openverse" + (x.source ? " · " + x.source : ""),
    titulo: x.title || "",
    autor: x.creator || "",
    licencia: [x.license ? "CC " + String(x.license).toUpperCase() : "", x.license_version || ""].join(" ").trim(),
    link: x.foreign_landing_url || "",
    mini: x.thumbnail || x.url,
    grandes: [x.thumbnail ? x.thumbnail + "?full_size=true" : null, x.url, x.thumbnail].filter(Boolean),
  }));
}

async function commons(q, pagina, soloDibujos) {
  const u = new URL("https://commons.wikimedia.org/w/api.php");
  const p = {
    action: "query", format: "json", origin: "*", generator: "search", gsrnamespace: "6",
    gsrsearch: q + (soloDibujos ? " drawing" : "") + " filetype:bitmap|drawing",
    gsrlimit: String(POR_PAGINA), gsroffset: String((pagina - 1) * POR_PAGINA),
    prop: "imageinfo", iiprop: "url|size|extmetadata", iiurlwidth: "400",
  };
  for (const [k, v] of Object.entries(p)) u.searchParams.set(k, v);
  const r = await fetch(u);
  if (!r.ok) throw new Error("commons " + r.status);
  const d = await r.json();
  const paginas = Object.values(d.query?.pages || {}).sort((a, b) => (a.index || 0) - (b.index || 0));
  const limpio = (s) => String(s || "").replace(/<[^>]*>/g, "").trim();
  return paginas.filter((x) => x.imageinfo?.[0]).map((x) => {
    const ii = x.imageinfo[0], m = ii.extmetadata || {};
    const grande = ii.thumburl && ii.width > 1600 ? ii.thumburl.replace(/\/\d+px-/, "/1600px-") : ii.url;
    return {
      id: "wc-" + x.pageid,
      fuente: "Wikimedia Commons",
      titulo: x.title.replace(/^File:|^Archivo:/, "").replace(/\.[a-z0-9]+$/i, ""),
      autor: limpio(m.Artist?.value),
      licencia: limpio(m.LicenseShortName?.value),
      link: ii.descriptionurl || "",
      mini: ii.thumburl || ii.url,
      grandes: [grande, ii.url, ii.thumburl].filter(Boolean),
    };
  });
}

/** Busca en los dos bancos a la vez y mezcla los resultados. Si uno falla, sigue con el otro. */
export async function buscar(q, pagina = 1, soloDibujos = false) {
  const [a, b] = await Promise.allSettled([openverse(q, pagina, soloDibujos), commons(q, pagina, soloDibujos)]);
  const la = a.status === "fulfilled" ? a.value : [], lb = b.status === "fulfilled" ? b.value : [];
  if (a.status === "rejected" && b.status === "rejected") throw new Error("sin conexión");
  const todo = [];
  for (let i = 0; i < Math.max(la.length, lb.length); i++) { if (la[i]) todo.push(la[i]); if (lb[i]) todo.push(lb[i]); }
  return { lista: todo, hayMas: la.length === POR_PAGINA || lb.length === POR_PAGINA };
}

/** Baja la imagen en buen tamaño. Prueba de la más grande a la más chica. */
export async function bajar(res) {
  for (const url of res.grandes) {
    try {
      const r = await fetch(url, { mode: "cors" });
      if (!r.ok) continue;
      const b = await r.blob();
      if (b.type.startsWith("image/") && b.size > 0) return b;
    } catch {}
  }
  throw new Error("no se pudo bajar");
}

export function linkPinterest(q) { return "https://ar.pinterest.com/search/pins/?q=" + encodeURIComponent(q || "dibujo para calcar"); }
