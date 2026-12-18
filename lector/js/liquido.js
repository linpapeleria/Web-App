/* Texto adaptado: el texto de las hojas, sacado del PDF y acomodado al ancho de la pantalla,
   como en un libro electrónico. Sin IA: los títulos se reconocen por el tamaño de la letra. */

/* arma párrafos y títulos a partir de los pedacitos de texto de una hoja */
export function pageBlocks(items, pageW) {
  const its = items.filter(it => it.str && it.str.trim() || it.hasEOL).map(it => {
    const [a, b, , , x, y] = it.transform;
    const size = Math.hypot(a, b) || 10;
    return { s: it.str, x, y, size, w: it.width || it.str.length * size * 0.5, eol: it.hasEOL };
  }).filter(it => it.s.trim());
  if (!its.length) return [];
  // dos columnas: casi nada cruza el medio de la hoja y las dos mitades tienen texto
  const mid = pageW / 2;
  const crossing = its.filter(it => it.x < mid - 4 && it.x + it.w > mid + 4).length;
  const left = its.filter(it => it.x + it.w <= mid + 4), right = its.filter(it => it.x >= mid - 4);
  const cols = crossing < its.length * 0.04 && left.length > its.length * 0.2 && right.length > its.length * 0.2 ? [left, right] : [its];
  const sizes = its.map(i => i.size).sort((a, b) => a - b), body = sizes[Math.floor(sizes.length / 2)] || 10;
  const blocks = [];
  for (const col of cols) {
    // renglones: los pedacitos a la misma altura
    const sorted = col.slice().sort((p, q) => q.y - p.y || p.x - q.x);
    const lines = [];
    for (const it of sorted) {
      const ln = lines[lines.length - 1];
      if (ln && Math.abs(ln.y - it.y) < Math.max(ln.size, it.size) * 0.45) { ln.items.push(it); ln.size = Math.max(ln.size, it.size); }
      else lines.push({ y: it.y, size: it.size, items: [it] });
    }
    const colRight = Math.max(...col.map(i => i.x + i.w)), colLeft = Math.min(...col.map(i => i.x));
    let cur = null, prev = null;
    const flush = () => { if (cur && cur.text.trim()) blocks.push(cur); cur = null; };
    for (const ln of lines) {
      ln.items.sort((p, q) => p.x - q.x);
      let text = "";
      for (let i = 0; i < ln.items.length; i++) {
        const it = ln.items[i], pv = ln.items[i - 1];
        if (pv && it.x - (pv.x + pv.w) > it.size * 0.15 && !/\s$/.test(text) && !/^\s/.test(it.s)) text += " ";
        text += it.s;
      }
      text = text.replace(/\s+/g, " ").trim();
      if (!text) continue;
      const x0 = ln.items[0].x, x1 = ln.items[ln.items.length - 1].x + ln.items[ln.items.length - 1].w;
      const big = ln.size >= body * 1.22;
      const kind = big ? (ln.size >= body * 1.7 ? "h1" : "h2") : "p";
      let brk = !cur || cur.kind !== kind;
      if (!brk && prev) {
        const gap = prev.y - ln.y, lh = Math.max(prev.size, ln.size);
        if (gap > lh * 1.75) brk = true;                                          // espacio entre párrafos
        else if (kind === "p" && prev.x1 < colRight - body * 4 && !/[-‐]$/.test(prev.text)) brk = true; // el renglón anterior terminó corto
        else if (kind === "p" && x0 - colLeft > body * 1.2 && prev.x0 - colLeft < body * 0.6) brk = true; // sangría
      }
      if (/^[•·▪◦●○■□✓✔\-–—]\s/.test(text) || /^\d+[.)]\s/.test(text)) brk = true;  // puntos de una lista
      if (brk) { flush(); cur = { kind, text }; }
      else if (/[-‐]$/.test(cur.text) && /^[a-záéíóúñü]/.test(text)) cur.text = cur.text.replace(/[-‐]$/, "") + text; // pala- bra
      else cur.text += " " + text;
      prev = { y: ln.y, size: ln.size, x0, x1, text };
    }
    flush();
  }
  return blocks;
}

const THEMES = [["claro", "Claro"], ["sepia", "Sepia"], ["oscuro", "Oscuro"]];

/* abre la lectura de texto adaptado. ui: { el, store, toast } ; pdf: documento de PDF.js */
export async function openLiquid({ pdf, startPage, ui, onClose }) {
  const { el, store } = ui;
  const pref = Object.assign({ size: 19, lh: 1.6, theme: "claro" }, await store.getPref("liquid", {}) || {});
  const root = el("div", { class: "liquid liquid-" + pref.theme });
  const body = el("div", { class: "liquid-body" });
  const sizeVal = el("span", { class: "liquid-val" });
  const apply = () => {
    root.className = "liquid liquid-" + pref.theme;
    body.style.fontSize = pref.size + "px"; body.style.lineHeight = String(pref.lh);
    sizeVal.textContent = String(pref.size);
    store.setPref("liquid", pref);
  };
  const themeBtns = THEMES.map(([k, t]) => el("button", { class: "liquid-th liquid-th-" + k, "aria-label": "Fondo " + t, title: t, onclick: () => { pref.theme = k; apply(); } }));
  const panel = el("div", { class: "liquid-panel", hidden: true },
    el("div", { class: "liquid-row" }, el("span", { text: "Letra" }),
      el("button", { class: "btn ghost small", "aria-label": "Letra más chica", onclick: () => { pref.size = Math.max(12, pref.size - 1); apply(); } }, "A−"), sizeVal,
      el("button", { class: "btn ghost small", "aria-label": "Letra más grande", onclick: () => { pref.size = Math.min(40, pref.size + 1); apply(); } }, "A+")),
    el("div", { class: "liquid-row" }, el("span", { text: "Renglones" }),
      ...[[1.35, "Juntos"], [1.6, "Normal"], [1.95, "Separados"]].map(([v, t]) => el("button", { class: "chip", onclick: e => { pref.lh = v; apply(); } }, t))),
    el("div", { class: "liquid-row" }, el("span", { text: "Fondo" }), ...themeBtns));
  const pageLbl = el("span", { class: "liquid-page" });
  let current = startPage;
  const close = () => { obs.disconnect(); root.remove(); removeEventListener("keydown", onKey); onClose?.(current); };
  const onKey = e => { if (e.key === "Escape") close(); };
  addEventListener("keydown", onKey);
  const top = el("div", { class: "liquid-top" },
    el("button", { class: "btn ghost small", onclick: close }, "Volver a la hoja"), pageLbl,
    el("button", { class: "btn ghost small", "aria-label": "Letra y fondo", onclick: () => { panel.hidden = !panel.hidden; } }, "Aa"));
  root.append(top, panel, body);
  document.body.append(root);
  apply();

  // una sección por hoja; se llenan de a poco, empezando por la que se estaba viendo
  const n = pdf.numPages, secs = [];
  for (let i = 1; i <= n; i++) {
    const s = el("section", { class: "liquid-sec", "data-p": String(i) }, el("div", { class: "liquid-sep", text: "Hoja " + i }));
    s.style.minHeight = "40vh"; secs.push(s); body.append(s);
  }
  const obs = new IntersectionObserver(es => {
    for (const e of es) if (e.isIntersecting) { current = +e.target.dataset.p; pageLbl.textContent = `Hoja ${current} de ${n}`; }
  }, { root: body, rootMargin: "-40% 0px -55% 0px" });
  secs.forEach(s => obs.observe(s));
  pageLbl.textContent = `Hoja ${startPage} de ${n}`;
  const fill = async i => {
    const s = secs[i - 1]; if (s.dataset.done) return; s.dataset.done = "1";
    try {
      const pg = await pdf.getPage(i), vp = pg.getViewport({ scale: 1 }), tc = await pg.getTextContent();
      const blocks = pageBlocks(tc.items, vp.width);
      const keep = body.scrollTop, before = s.offsetTop < body.scrollTop ? s.offsetHeight : 0;
      if (!blocks.length) s.append(el("p", { class: "liquid-empty", text: "Esta hoja no tiene texto para adaptar (puede ser una imagen o un escaneo)." }));
      for (const b of blocks) s.append(el(b.kind === "p" ? "p" : b.kind === "h1" ? "h2" : "h3", { text: b.text }));
      s.style.minHeight = "";
      // si la hoja está más arriba de lo que se lee, se mantiene la posición
      if (before) body.scrollTop = keep + (s.offsetHeight - before);
    } catch (e) { s.append(el("p", { class: "liquid-empty", text: "No pude leer esta hoja." })); }
  };
  await fill(startPage);
  body.scrollTop = secs[startPage - 1].offsetTop - 8;
  // las demás: primero las siguientes, después las anteriores
  (async () => {
    for (let d = 1; d < n; d++) {
      if (!root.isConnected) return;
      if (startPage + d <= n) await fill(startPage + d);
      if (startPage - d >= 1) await fill(startPage - d);
    }
  })();
  return { close };
}
