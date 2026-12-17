// Decorar: stickers, formas y texto con tipografías. Todo se agrega a la hoja como imagen
// (se mueve con pulsación larga y se agranda como cualquier imagen).

export const DECO_COLORS = ["#6B4D84", "#9A72B5", "#E06C5A", "#E3C157", "#6E9E6A", "#4F8DBF", "#2F2A36", "#FFFFFF"];
export const FONTS = [
  { name: "Fraunces", css: '600 {s}px "Fraunces", Georgia, serif' },
  { name: "Playfair", css: '700 {s}px "Playfair Display", Georgia, serif' },
  { name: "DM Sans", css: '500 {s}px "DM Sans", system-ui, sans-serif' },
  { name: "Caveat", css: '700 {s}px "Caveat", cursive' },
  { name: "Patrick Hand", css: '400 {s}px "Patrick Hand", cursive' },
  { name: "Dancing", css: '700 {s}px "Dancing Script", cursive' },
  { name: "Pacifico", css: '400 {s}px "Pacifico", cursive' },
  { name: "Amatic", css: '700 {s}px "Amatic SC", cursive' },
  { name: "Nunito", css: '600 {s}px "Nunito", system-ui, sans-serif' },
  { name: "Arimo (tipo Arial)", css: '400 {s}px "Arimo", Arial, sans-serif' },
  { name: "Tinos (tipo Times)", css: '400 {s}px "Tinos", "Times New Roman", serif' },
  { name: "EB Garamond", css: '500 {s}px "EB Garamond", serif' },
  { name: "Lato", css: '400 {s}px "Lato", sans-serif' },
  { name: "Montserrat", css: '500 {s}px "Montserrat", sans-serif' },
  { name: "Poppins", css: '500 {s}px "Poppins", sans-serif' },
  { name: "Roboto", css: '400 {s}px "Roboto", sans-serif' },
  { name: "Jost (tipo Futura)", css: '500 {s}px "Jost", sans-serif' },
];
export const SHAPES = [
  ["linea", "Línea"], ["flecha", "Flecha"], ["rect", "Rectángulo"], ["redondeado", "Redondeado"],
  ["circulo", "Círculo"], ["estrella", "Estrella"], ["corazon", "Corazón"], ["burbuja", "Globo de diálogo"],
];

const toFile = (canvas, name) => new Promise(r => canvas.toBlob(b => r(b ? new File([b], name, { type: "image/png" }) : null), "image/png"));

/* ---------- formas ---------- */
export function drawShape(canvas, { shape, color, stroke = 8, fill = false, fillColor = null, fillFade = 0 }) {
  const line = shape === "linea" || shape === "flecha";
  const W = line ? 900 : 600, H = line ? 120 : (shape === "burbuja" ? 480 : shape === "corazon" ? 560 : 600);
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext("2d");
  g.clearRect(0, 0, W, H);
  g.strokeStyle = color; g.fillStyle = fillColor || color;
  g.lineWidth = stroke; g.lineCap = "round"; g.lineJoin = "round";
  const p = stroke / 2 + 6;
  const doFill = () => { g.save(); g.globalAlpha = 1 - (fillFade || 0); g.fill(); g.restore(); };
  const done = () => { if (fill && !line) doFill(); g.stroke(); };
  g.beginPath();
  if (shape === "linea") { g.moveTo(p, H / 2); g.lineTo(W - p, H / 2); g.stroke(); return canvas; }
  if (shape === "flecha") {
    const head = Math.max(34, stroke * 3.4);
    g.moveTo(p, H / 2); g.lineTo(W - p - 2, H / 2); g.stroke();
    g.beginPath(); g.moveTo(W - p - head, H / 2 - head * 0.7); g.lineTo(W - p, H / 2); g.lineTo(W - p - head, H / 2 + head * 0.7); g.stroke();
    return canvas;
  }
  if (shape === "rect") g.rect(p, p, W - 2 * p, H - 2 * p);
  else if (shape === "redondeado") rr(g, p, p, W - 2 * p, H - 2 * p, 70);
  else if (shape === "circulo") g.ellipse(W / 2, H / 2, W / 2 - p, H / 2 - p, 0, 0, Math.PI * 2);
  else if (shape === "estrella") {
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? (W / 2 - p) * 0.42 : W / 2 - p;
      g.lineTo(W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r * 0.98 + 18);
    }
    g.closePath();
  } else if (shape === "corazon") {
    // corazón clásico (curva de corazón), con las proporciones de siempre: ni estirado ni aplastado
    const pts = [];
    for (let i = 0; i <= 240; i++) {
      const a = (i / 240) * Math.PI * 2;
      pts.push([16 * Math.sin(a) ** 3, -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))]);
    }
    const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const k = Math.min((W - 2 * p) / (maxX - minX), (H - 2 * p) / (maxY - minY));
    const ox = W / 2 - (minX + maxX) / 2 * k, oy = H / 2 - (minY + maxY) / 2 * k;
    pts.forEach(([qx, qy], i) => i ? g.lineTo(ox + qx * k, oy + qy * k) : g.moveTo(ox + qx * k, oy + qy * k));
    g.closePath();
  } else if (shape === "burbuja") {
    rr(g, p, p, W - 2 * p, H - 2 * p - 90, 60);
    if (fill) doFill(); g.stroke();
    g.beginPath(); g.moveTo(W * 0.28, H - 90 - p); g.lineTo(W * 0.22, H - p); g.lineTo(W * 0.42, H - 90 - p);
    if (fill) { doFill(); g.beginPath(); g.moveTo(W * 0.28, H - 90 - p); g.lineTo(W * 0.22, H - p); g.lineTo(W * 0.42, H - 90 - p); }
    g.stroke(); return canvas;
  }
  done();
  return canvas;
}
function rr(g, x, y, w, h, r) {
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

/* ---------- texto con tipografía ---------- */
export async function drawText(canvas, { text, font, color, align = "center", bold = false, under = false, strike = false }) {
  const f = FONTS.find(x => x.name === font) || FONTS[0];
  const size = 120, css = f.css.replace("{s}", size);
  await document.fonts.load(css).catch(() => {});
  const g = canvas.getContext("2d");
  g.font = css;
  const lines = (text || "Tu texto").split("\n");
  const widths = lines.map(l => g.measureText(l || " ").width);
  const lh = size * 1.25, pad = 30;
  const W = Math.ceil(Math.max(...widths) + pad * 2), H = Math.ceil(lines.length * lh + pad * 2);
  canvas.width = Math.min(W, 4000); canvas.height = Math.min(H, 4000);
  g.font = css; g.fillStyle = color; g.strokeStyle = color; g.textBaseline = "middle";
  g.textAlign = align;
  const x = align === "left" ? pad : align === "right" ? canvas.width - pad : canvas.width / 2;
  lines.forEach((l, i) => {
    const y = pad + lh * i + lh / 2;
    g.fillText(l, x, y);
    if (bold) { g.lineWidth = size * 0.05; g.lineJoin = "round"; g.strokeText(l, x, y); }
    const w = widths[i], x0 = align === "left" ? pad : align === "right" ? canvas.width - pad - w : (canvas.width - w) / 2, t = size * 0.06;
    if (under && l.trim()) g.fillRect(x0, y + size * 0.42, w, t);
    if (strike && l.trim()) g.fillRect(x0, y - t / 2, w, t);
  });
  return canvas;
}

/* línea fina de un color, para subrayar o tachar texto del PDF */
export function lineFile(color) {
  const c = document.createElement("canvas"); c.width = 64; c.height = 32;
  const g = c.getContext("2d"); g.fillStyle = color; g.fillRect(0, 12, 64, 8);
  return toFile(c, "linea.png");
}

/* ---------- hojas para elegir ---------- */
// ctx: { openSheet, closeSheet, el, toast, colorWheel, addImage(file), store, icon }
function colorRow(ctx, get, set) {
  const { el } = ctx;
  let wheel = null;
  const panel = el("div", { class: "cw-inline", hidden: true });
  const row = el("div", { class: "covers" },
    ...DECO_COLORS.map(c => el("button", { class: "cv", "data-c": c, "aria-label": "Color " + c, style: `background:${c}`,
      onclick: () => { panel.hidden = true; set(c); mark(); } })),
    el("button", { class: "cv sw-wheel", "aria-label": "Otro color: rueda y código", onclick: () => {
      panel.hidden = !panel.hidden;
      if (!wheel) { wheel = ctx.colorWheel(el, { value: get(), presets: DECO_COLORS.map(c => [c, c]), onChange: hex => { set(hex); mark(); } }); panel.append(wheel.node); }
    } }));
  const mark = () => { for (const b of row.children) b.setAttribute("aria-pressed", String(!!b.dataset.c && b.dataset.c.toLowerCase() === get().toLowerCase())); };
  mark();
  return el("div", {}, row, panel);
}

export function shapesSheet(ctx) {
  const { el } = ctx;
  const st = { shape: "rect", color: DECO_COLORS[0], stroke: 10, fill: false, fillColor: DECO_COLORS[1] };
  const cv = el("canvas", { class: "deco-preview" });
  const paint = () => drawShape(cv, st);
  const chips = el("div", { class: "chips" }, ...SHAPES.map(([k, t]) => el("button", { class: "chip", "data-k": k, text: t, onclick: () => { st.shape = k; mark(); paint(); } })));
  const mark = () => { for (const b of chips.children) b.setAttribute("aria-pressed", String(b.dataset.k === st.shape)); };
  const stroke = el("input", { type: "range", min: "2", max: "40", step: "1", value: String(st.stroke), "aria-label": "Grosor" });
  stroke.oninput = () => { st.stroke = +stroke.value; paint(); };
  const fillFade = el("input", { type: "range", min: "0", max: "1", step: "0.05", value: "0", "aria-label": "Transparencia del relleno" });
  fillFade.oninput = () => { st.fillFade = +fillFade.value; paint(); };
  const fillColors = el("div", { class: "field", hidden: true }, "Color del relleno", colorRow(ctx, () => st.fillColor, c => { st.fillColor = c; paint(); }),
    el("label", { class: "size-row" }, "Transparencia", fillFade));
  const fill = el("input", { type: "checkbox" }); fill.onchange = () => { st.fill = fill.checked; fillColors.hidden = !st.fill; paint(); };
  mark(); paint();
  ctx.openSheet("Formas", [
    el("div", { class: "deco-stage" }, cv),
    chips,
    el("div", { class: "field" }, "Color del trazo", colorRow(ctx, () => st.color, c => { st.color = c; paint(); })),
    el("label", { class: "field" }, "Grosor", stroke),
    el("label", { class: "check-row" }, fill, el("span", { text: "Rellena" })),
    fillColors,
    el("div", { class: "row end" }, el("button", { class: "btn small", onclick: async () => {
      ctx.closeSheet(); ctx.addImage(await toFile(drawShape(document.createElement("canvas"), st), "forma.png"));
    } }, "Agregar a la hoja")),
  ]);
}

/* ---------- cinta (washi tape) ---------- */
export const TAPES = [["liso", "Lisa"], ["rayas", "Rayas"], ["lunares", "Lunares"], ["cuadros", "Cuadrillé"], ["estrellas", "Estrellas"], ["corazones", "Corazones"], ["propio", "Tu diseño"]];
export async function drawTape(canvas, { pattern = "rayas", color = "#E3A6B8", color2 = "#FFFFFF", alpha = 0.85, img = null }) {
  const W = 900, H = 150; canvas.width = W; canvas.height = H;
  const g = canvas.getContext("2d"); g.clearRect(0, 0, W, H);
  // bordes cortados en zigzag, como cinta rasgada
  const path = () => {
    g.beginPath(); const z = 10;
    g.moveTo(z, 0); g.lineTo(W - z, 0);
    for (let y = 0, i = 0; y <= H; y += H / 8, i++) g.lineTo(W - (i % 2 ? 0 : z), y);
    g.lineTo(z, H);
    for (let y = H, i = 0; y >= 0; y -= H / 8, i++) g.lineTo(i % 2 ? 0 : z, y);
    g.closePath();
  };
  g.save(); path(); g.clip(); g.globalAlpha = alpha;
  g.fillStyle = color; g.fillRect(0, 0, W, H);
  g.fillStyle = g.strokeStyle = color2;
  if (pattern === "rayas") { g.lineWidth = 18; for (let x = -H; x < W + H; x += 48) { g.beginPath(); g.moveTo(x, H); g.lineTo(x + H, 0); g.stroke(); } }
  else if (pattern === "lunares") { for (let y = 20, r = 0; y < H + 20; y += 38, r++) for (let x = r % 2 ? 40 : 20; x < W; x += 40) { g.beginPath(); g.arc(x, y, 7, 0, Math.PI * 2); g.fill(); } }
  else if (pattern === "cuadros") { g.globalAlpha = alpha * 0.55; for (let x = 0; x < W; x += 40) g.fillRect(x, 0, 20, H); for (let y = 0; y < H; y += 40) g.fillRect(0, y, W, 20); }
  else if (pattern === "estrellas" || pattern === "corazones") {
    for (let y = 30, r = 0; y < H; y += 48, r++) for (let x = r % 2 ? 60 : 25; x < W; x += 70) {
      g.save(); g.translate(x, y);
      g.beginPath();
      if (pattern === "estrellas") for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 6 : 15; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      else { g.moveTo(0, 12); g.bezierCurveTo(-18, 0, -12, -14, 0, -6); g.bezierCurveTo(12, -14, 18, 0, 0, 12); }
      g.closePath(); g.fill(); g.restore();
    }
  } else if (pattern === "propio" && img) {
    const h = H, w = h * img.width / img.height;
    for (let x = 0; x < W; x += w) g.drawImage(img, x, 0, w, h);
  }
  g.restore();
  return canvas;
}
export function tapeSheet(ctx) {
  const { el } = ctx;
  const st = { pattern: "rayas", color: "#E3A6B8", color2: "#FFFFFF", alpha: 0.85, img: null };
  const cv = el("canvas", { class: "deco-preview" });
  const paint = () => drawTape(cv, st);
  const file = el("input", { type: "file", accept: "image/*,.svg", hidden: true });
  file.onchange = async () => {
    const f = await rasterIfSvg(file.files?.[0]); file.value = ""; if (!f) return;
    try { st.img = await createImageBitmap(f); st.pattern = "propio"; mark(); paint(); } catch { ctx.toast("No pude abrir esa imagen"); }
  };
  const chips = el("div", { class: "chips" }, ...TAPES.map(([k, t]) => el("button", { class: "chip", "data-k": k, text: t, onclick: () => {
    if (k === "propio" && !st.img) { file.click(); return; }
    st.pattern = k; mark(); paint();
  } })));
  const mark = () => { for (const b of chips.children) b.setAttribute("aria-pressed", String(b.dataset.k === st.pattern)); color2Row.hidden = st.pattern === "liso" || st.pattern === "propio"; };
  const alpha = el("input", { type: "range", min: "0.3", max: "1", step: "0.05", value: String(st.alpha), "aria-label": "Transparencia de la cinta" });
  alpha.oninput = () => { st.alpha = +alpha.value; paint(); };
  const color2Row = el("div", { class: "field" }, "Color del dibujo", colorRow(ctx, () => st.color2, c => { st.color2 = c; paint(); }));
  mark(); paint();
  ctx.openSheet("Cinta", [
    el("div", { class: "deco-stage" }, cv),
    chips,
    el("div", { class: "field" }, "Color de la cinta", colorRow(ctx, () => st.color, c => { st.color = c; paint(); })),
    color2Row,
    el("label", { class: "size-row" }, "Intensidad", alpha),
    el("p", { class: "muted small-hint", text: "Se agrega como imagen: la mueves, la agrandas y con doble toque la giras." }),
    file,
    el("div", { class: "row end" }, el("button", { class: "btn small", onclick: async () => {
      ctx.closeSheet(); ctx.addImage(await toFile(await drawTape(document.createElement("canvas"), st), "cinta.png"));
    } }, "Agregar a la hoja")),
  ]);
}

const TEXT_SIZES = [["titulo", "Título", 30], ["sub", "Subtítulo", 20], ["texto", "Texto", 13]];
export function textSheet(ctx, opts = {}) {
  const { el } = ctx;
  const st = { text: "", font: "Caveat", color: opts.color || DECO_COLORS[0], align: "center", size: "sub", bold: false, under: false, strike: false };
  const cv = el("canvas", { class: "deco-preview" });
  let t = 0;
  const paint = () => { clearTimeout(t); t = setTimeout(() => drawText(cv, st), 80); };
  const ta = el("textarea", { rows: "3", placeholder: "Escribe algo lindo…", class: "deco-text" });
  ta.oninput = () => { st.text = ta.value; paint(); };
  const fonts = el("div", { class: "chips" }, ...FONTS.map(f => el("button", { class: "chip", "data-k": f.name, text: f.name,
    style: `font:${f.css.replace("{s}", "15")}`, onclick: () => { st.font = f.name; mark(); paint(); } })));
  const aligns = el("div", { class: "chips" }, ...[["left", "Izquierda"], ["center", "Centro"], ["right", "Derecha"]].map(([k, l]) =>
    el("button", { class: "chip", "data-a": k, text: l, onclick: () => { st.align = k; mark(); paint(); } })));
  const sizes = el("div", { class: "chips" }, ...TEXT_SIZES.map(([k, l]) =>
    el("button", { class: "chip", "data-s": k, text: l, onclick: () => { st.size = k; mark(); } })));
  const styles = el("div", { class: "chips" }, ...[["bold", "Negrita", "font-weight:800"], ["under", "Subrayado", "text-decoration:underline"], ["strike", "Tachado", "text-decoration:line-through"]].map(([k, l, css]) =>
    el("button", { class: "chip", "data-t": k, text: l, style: css, onclick: () => { st[k] = !st[k]; mark(); paint(); } })));
  const mark = () => {
    for (const b of fonts.children) b.setAttribute("aria-pressed", String(b.dataset.k === st.font));
    for (const b of aligns.children) b.setAttribute("aria-pressed", String(b.dataset.a === st.align));
    for (const b of sizes.children) b.setAttribute("aria-pressed", String(b.dataset.s === st.size));
    for (const b of styles.children) b.setAttribute("aria-pressed", String(!!st[b.dataset.t]));
  };
  mark(); paint();
  ctx.openSheet("Letras lindas", [
    el("div", { class: "deco-stage" }, cv),
    el("label", { class: "field" }, "Texto", ta),
    el("div", { class: "field" }, "Tipografía", fonts),
    el("div", { class: "field" }, "Color", colorRow(ctx, () => st.color, c => { st.color = c; paint(); })),
    el("div", { class: "field" }, "Tamaño", sizes),
    el("div", { class: "field" }, "Estilo", styles),
    el("div", { class: "field" }, "Alineación", aligns),
    el("p", { class: "muted small-hint", text: "Se agrega como imagen: la mueves y la agrandas como las fotos." }),
    el("div", { class: "row end" }, el("button", { class: "btn small", onclick: async () => {
      if (!st.text.trim()) { ctx.toast("Escribe el texto primero"); return; }
      ctx.closeSheet();
      const c = await drawText(document.createElement("canvas"), st);
      // ancho en la hoja según el tamaño: la letra dibujada mide 120 px y la hoja A4 595 pt
      const pt = TEXT_SIZES.find(s => s[0] === st.size)[2];
      ctx.addImage(await toFile(c, "texto.png"), { width: Math.min(0.95, c.width * pt / 120 / 595) });
    } }, "Agregar a la hoja")),
  ]);
}

// Stickers: los de Lin (carpeta stickers/, listados en stickers.json) y los que sube cada persona
let linStickers = null;
/** Todos los stickers (los de Lin y los tuyos), para usarlos fuera de la hoja, por ejemplo en la portada. */
export async function allStickers(store) {
  const lin = await loadLinStickers();
  const mine = await store.getPref("stickers", []);
  return [...lin.map(s => s.url), ...mine];
}
async function loadLinStickers() {
  if (linStickers) return linStickers;
  try {
    const r = await fetch("stickers/stickers.json", { cache: "no-cache" });
    const list = r.ok ? await r.json() : [];
    linStickers = list.filter(x => x && x.archivo).map(x => ({ name: x.nombre || "Sticker", url: "stickers/" + x.archivo }));
  } catch { linStickers = []; }
  return linStickers;
}
export async function stickersSheet(ctx) {
  const { el, store } = ctx;
  const lin = await loadLinStickers();
  let mine = await store.getPref("stickers", []);
  let names = await store.getPref("stickerNames", []); // nombre de cada sticker tuyo (sale del archivo), para buscarlo
  while (names.length < mine.length) names.push("");
  const input = el("input", { type: "file", accept: "image/png,image/webp,image/jpeg,image/gif,image/svg+xml,.svg", multiple: true, hidden: true });
  const use = async url => { ctx.closeSheet(); const b = await (await fetch(url)).blob(); ctx.addImage(new File([b], "sticker.png", { type: b.type || "image/png" })); };
  const norm = t => (t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const search = el("input", { type: "search", placeholder: "Buscar sticker", class: "stk-search", autocomplete: "off" });
  const grid = el("div", { class: "stickers" });
  const render = () => {
    const q = norm(search.value.trim());
    const ok = n => !q || norm(n).includes(q);
    const linShown = lin.filter(s => ok(s.name));
    const mineShown = mine.map((u, i) => [u, i]).filter(([, i]) => ok(names[i] || "mio"));
    grid.replaceChildren(
      ...linShown.map(s => el("button", { class: "stk", "aria-label": "Sticker " + s.name, title: s.name, onclick: () => use(s.url) }, el("img", { src: s.url, alt: "" }))),
      ...mineShown.map(([u, i]) => el("div", { class: "stk-wrap" },
        el("button", { class: "stk", "aria-label": "Mi sticker " + (names[i] || i + 1), title: names[i] || "", onclick: () => use(u) }, el("img", { src: u, alt: "" })),
        el("button", { class: "x", "aria-label": "Quitar este sticker", onclick: async () => { mine.splice(i, 1); names.splice(i, 1); await store.setPref("stickers", mine); await store.setPref("stickerNames", names); render(); } }, "✕"))),
      ...(q ? [] : [el("button", { class: "stk stk-add", "aria-label": "Agregar mis stickers", onclick: () => input.click() }, ctx.icon("i-plus"))]),
      ...(q && !linShown.length && !mineShown.length ? [el("p", { class: "muted small-hint", text: "No hay stickers con ese nombre." })] : []));
  };
  search.oninput = render;
  input.onchange = async () => {
    for (const f of input.files) {
      const url = await shrinkToDataUrl(f, 512);
      if (url) { mine.unshift(url); names.unshift(f.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ")); }
    }
    input.value = ""; mine = mine.slice(0, 60); names = names.slice(0, 60);
    await store.setPref("stickers", mine); await store.setPref("stickerNames", names); render();
  };
  render();
  ctx.openSheet("Stickers", [
    search,
    el("p", { class: "muted small-hint", text: lin.length ? "Toca un sticker para pegarlo en la hoja. Con + sumas los tuyos (mejor en PNG con fondo transparente)." : "Toca + para sumar tus stickers (mejor en PNG con fondo transparente). Quedan guardados para usarlos cuando quieras." }),
    grid, input,
  ]);
}
/* Un SVG se pasa a PNG antes de usarlo (stickers, fotos, portada, hojas): el resto de la app
   trabaja con imágenes comunes. Se dibuja como imagen, así que no corre nada de lo que traiga adentro. */
const isSvg = f => !!f && (/svg/i.test(f.type || "") || /\.svg$/i.test(f.name || ""));
export async function rasterIfSvg(file, max = 1600) {
  if (!isSvg(file)) return file;
  const svg = new DOMParser().parseFromString(await file.text(), "image/svg+xml").documentElement;
  if (!svg || svg.nodeName.toLowerCase() !== "svg") return null;
  const num = v => /^\s*[\d.]+\s*(px)?\s*$/.test(v || "") ? parseFloat(v) : 0;
  let w = num(svg.getAttribute("width")), h = num(svg.getAttribute("height"));
  const vb = (svg.getAttribute("viewBox") || "").trim().split(/[\s,]+/).map(Number);
  if (!(w > 0 && h > 0) && vb.length === 4 && vb[2] > 0 && vb[3] > 0) { w = vb[2]; h = vb[3]; }
  if (!(w > 0 && h > 0)) w = h = 512;
  if (!svg.getAttribute("viewBox")) svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  const k = max / Math.max(w, h), W = Math.round(w * k), H = Math.round(h * k);
  svg.setAttribute("width", W); svg.setAttribute("height", H);
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" }));
  try {
    const img = new Image(); img.src = url; await img.decode();
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    c.getContext("2d").drawImage(img, 0, 0, W, H);
    const blob = await new Promise(r => c.toBlob(r, "image/png"));
    return new File([blob], (file.name || "imagen").replace(/\.svg$/i, "") + ".png", { type: "image/png" });
  } catch { return null; } finally { URL.revokeObjectURL(url); }
}
export async function shrinkToDataUrl(file, max) {
  try {
    file = await rasterIfSvg(file, Math.max(max, 1024)); if (!file) return null;
    const bmp = await createImageBitmap(file);
    const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas"); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.();
    return c.toDataURL("image/png");
  } catch { return null; }
}
