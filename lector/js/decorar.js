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

/* ---------- mis formas: dibujas una forma a mano o uniendo puntos, la rellenas,
   la guardas en "Mis formas", la bajas como SVG o PNG, o subes un SVG para usarlo y rellenarlo ---------- */
const SH_BOX = 1000;
const shEsc = s => String(s).replace(/[<>&"]/g, c => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]));
function shPathD(p) {
  const pts = p.pts; if (!pts.length) return "";
  if (pts.length === 1) { const [x, y] = pts[0]; return `M${x} ${y}h0.1`; }
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  if (p.smooth && pts.length > 2) {
    for (let i = 1; i < pts.length - 1; i++) {
      const [x, y] = pts[i], [nx, ny] = pts[i + 1];
      d += `Q${x.toFixed(1)} ${y.toFixed(1)} ${((x + nx) / 2).toFixed(1)} ${((y + ny) / 2).toFixed(1)}`;
    }
    const l = pts[pts.length - 1]; d += `L${l[0].toFixed(1)} ${l[1].toFixed(1)}`;
  } else for (let i = 1; i < pts.length; i++) d += `L${pts[i][0].toFixed(1)} ${pts[i][1].toFixed(1)}`;
  return d + (p.closed ? "Z" : "");
}
function shSimplify(pts, eps = 3) {
  if (pts.length < 3) return pts;
  const d2 = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy; let t = L ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L : 0; t = Math.max(0, Math.min(1, t)); return (a[0] + t * dx - p[0]) ** 2 + (a[1] + t * dy - p[1]) ** 2; };
  let idx = 0, max = 0;
  for (let i = 1; i < pts.length - 1; i++) { const v = d2(pts[i], pts[0], pts[pts.length - 1]); if (v > max) { max = v; idx = i; } }
  if (max <= eps * eps) return [pts[0], pts[pts.length - 1]];
  return [...shSimplify(pts.slice(0, idx + 1), eps).slice(0, -1), ...shSimplify(pts.slice(idx), eps)];
}
/* recolorea un SVG subido: el relleno y el borde nuevos van a todas sus figuras */
function shRecolor(svgText, fill, stroke) {
  if (!fill && !stroke) return svgText;
  const doc = new DOMParser().parseFromString(svgText, "image/svg+xml");
  for (const n of doc.querySelectorAll("path,rect,circle,ellipse,polygon,polyline,line,text")) {
    const st = n.getAttribute("style") || "";
    const curFill = (n.getAttribute("fill") || (st.match(/fill\s*:\s*([^;]+)/) || [])[1] || "").trim();
    const curStroke = (n.getAttribute("stroke") || (st.match(/stroke\s*:\s*([^;]+)/) || [])[1] || "").trim();
    if (fill && curFill !== "none" && !/^(line|polyline)$/i.test(n.nodeName)) { n.setAttribute("fill", fill); n.setAttribute("style", st.replace(/fill\s*:[^;]+;?/g, "")); }
    if (stroke && curStroke && curStroke !== "none") { n.setAttribute("stroke", stroke); n.setAttribute("style", (n.getAttribute("style") || "").replace(/stroke\s*:[^;]+;?/g, "")); }
  }
  return new XMLSerializer().serializeToString(doc.documentElement);
}
function shInner(svgText) {
  // el SVG subido, como imagen anidada que ocupa la caja de dibujo
  const doc = new DOMParser().parseFromString(svgText, "image/svg+xml").documentElement;
  if (!doc || doc.nodeName.toLowerCase() !== "svg") return "";
  doc.removeAttribute("width"); doc.removeAttribute("height");
  if (!doc.getAttribute("viewBox")) doc.setAttribute("viewBox", "0 0 512 512");
  doc.setAttribute("x", "0"); doc.setAttribute("y", "0"); doc.setAttribute("width", SH_BOX); doc.setAttribute("height", SH_BOX);
  for (const s of doc.querySelectorAll("script,foreignObject")) s.remove();
  return new XMLSerializer().serializeToString(doc);
}
export function shapeSvg(st, { forStage = false } = {}) {
  const w = st.width || 0, pad = w / 2 + 14;
  let L = Infinity, T = Infinity, Rr = -Infinity, B = -Infinity;
  for (const p of st.paths) { const e = p.brush && !p.inside ? (p.w || 20) / 2 - w / 2 : 0; for (const [x, y] of p.pts) { L = Math.min(L, x - e); T = Math.min(T, y - e); Rr = Math.max(Rr, x + e); B = Math.max(B, y + e); } }
  if (st.svg) { L = Math.min(L, 0); T = Math.min(T, 0); Rr = Math.max(Rr, SH_BOX); B = Math.max(B, SH_BOX); }
  if (forStage || !isFinite(L)) { L = 0; T = 0; Rr = SH_BOX; B = SH_BOX; }
  else { L -= pad; T -= pad; Rr += pad; B += pad; }
  const fill = st.fill || "none", stroke = w > 0 ? st.stroke : "none";
  const shapes = st.paths.filter(p => !p.brush), brush = st.paths.filter(p => p.brush);
  const closed = shapes.filter(p => p.closed && p.pts.length > 2);
  // primero el relleno, encima lo pintado con el pincel (adentro de la forma si se pidió) y arriba de todo el borde
  const fills = closed.map(p => `<path d="${shPathD(p)}" fill="${shEsc(fill)}" stroke="none" fill-rule="nonzero"/>`).join("");
  const lines = shapes.map(p => `<path d="${shPathD(p)}" fill="none" stroke="${shEsc(stroke)}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`).join("");
  const bpath = p => `<path d="${shPathD(p)}" fill="none" stroke="${shEsc(p.color || "#2F2A36")}" stroke-width="${p.w || 20}" stroke-linecap="round" stroke-linejoin="round" ${p.alpha ? `stroke-opacity="${p.alpha}"` : ""}/>`;
  const clip = closed.length ? `<clipPath id="shclip">${closed.map(p => `<path d="${shPathD(p)}"/>`).join("")}</clipPath>` : "";
  const inside = brush.filter(p => p.inside && clip), free = brush.filter(p => !(p.inside && clip));
  const brushes = (inside.length ? `<g clip-path="url(#shclip)">${inside.map(bpath).join("")}</g>` : "") + free.map(bpath).join("");
  const inner = st.svg ? shInner(shRecolor(st.svg, st.svgFill, st.svgStroke)) : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${L.toFixed(1)} ${T.toFixed(1)} ${(Rr - L).toFixed(1)} ${(B - T).toFixed(1)}" width="${Math.round(Rr - L)}" height="${Math.round(B - T)}">${clip ? `<defs>${clip}</defs>` : ""}${inner}${fills}${brushes}${lines}</svg>`;
}
const shDataUrl = svg => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
async function shPng(svg, max = 1400) {
  return rasterIfSvg(new File([svg], "forma.svg", { type: "image/svg+xml" }), max);
}
async function myShapes(ctx) { const v = await ctx.store.getPref("myShapes", []); return Array.isArray(v) ? v : []; }

export async function myShapesSheet(ctx) {
  const { el } = ctx;
  const list = await myShapes(ctx);
  const svgIn = el("input", { type: "file", accept: ".svg,image/svg+xml", hidden: true });
  svgIn.onchange = async () => {
    const f = svgIn.files?.[0]; svgIn.value = ""; if (!f) return;
    const text = await f.text();
    if (!/<svg[\s>]/i.test(text)) { ctx.toast("Ese archivo no es un SVG"); return; }
    drawShapeSheet(ctx, { paths: [], fill: null, stroke: "#2F2A36", width: 0, svg: text, name: f.name.replace(/\.svg$/i, "") });
  };
  const grid = el("div", { class: "frames-grid" }, ...list.map(s => el("button", { class: "frame-pick", "aria-label": s.name, onclick: () => shapeMenu(ctx, s) },
    el("img", { class: "frame-thumb", src: shDataUrl(s.svg), alt: "" }), el("span", { text: s.name }))));
  ctx.openSheet("Mis formas", [
    el("div", { class: "row" },
      el("button", { class: "btn small", onclick: () => drawShapeSheet(ctx) }, "Dibujar una forma"),
      el("button", { class: "btn ghost small", onclick: () => svgIn.click() }, "Subir SVG"), svgIn),
    list.length ? grid : el("p", { class: "muted", text: "Las formas que dibujes o subas quedan acá." }),
  ]);
}
function shapeMenu(ctx, s) {
  const { el } = ctx;
  const item = (t, fn) => el("button", { class: "btn ghost", style: "width:100%;margin-bottom:6px", onclick: fn }, t);
  ctx.openSheet(s.name, [
    el("div", { class: "deco-stage" }, el("img", { class: "deco-preview", src: shDataUrl(s.svg), alt: "" })),
    item("Poner en la hoja", async () => { ctx.closeSheet(); ctx.addImage(await shPng(s.svg), { width: 0.35 }); }),
    item("Editar", () => drawShapeSheet(ctx, { ...s.data, id: s.id, name: s.name })),
    item("Bajar SVG", () => ctx.downloadBlob(new Blob([s.svg], { type: "image/svg+xml" }), s.name + ".svg")),
    item("Bajar PNG", async () => { const f = await shPng(s.svg, 2000); if (f) ctx.downloadBlob(f, s.name + ".png"); }),
    item("Borrar", async () => {
      const list = (await myShapes(ctx)).filter(x => x.id !== s.id);
      await ctx.store.setPref("myShapes", list); ctx.toast("Forma borrada"); myShapesSheet(ctx);
    }),
  ]);
}
export function drawShapeSheet(ctx, init = null) {
  const { el } = ctx;
  const st = { mode: "mano", paths: [], fill: "#E3A6B8", stroke: "#2F2A36", width: 6, close: true, svg: null, svgFill: null, svgStroke: null,
    brushColor: "#9A72B5", brushW: 24, brushAlpha: 1, inside: true, ...(init || {}) };
  st.paths = (st.paths || []).map(p => ({ ...p, pts: p.pts.map(q => [...q]) }));
  let open = null; // trazo en curso con puntos
  const NS = "http://www.w3.org/2000/svg";
  const stage = document.createElementNS(NS, "svg");
  stage.setAttribute("viewBox", `0 0 ${SH_BOX} ${SH_BOX}`); stage.setAttribute("class", "shape-stage");
  const paint = () => {
    const inner = shapeSvg({ ...st, paths: open ? [...st.paths, open] : st.paths }, { forStage: true });
    stage.innerHTML = new DOMParser().parseFromString(inner, "image/svg+xml").documentElement.innerHTML;
    if (st.mode === "puntos" && open) for (const [i, [x, y]] of open.pts.entries()) {
      const c = document.createElementNS(NS, "circle"); c.setAttribute("cx", x); c.setAttribute("cy", y); c.setAttribute("r", i === 0 ? 16 : 10);
      c.setAttribute("fill", i === 0 ? "#9A72B5" : "#fff"); c.setAttribute("stroke", "#6B4D84"); c.setAttribute("stroke-width", "4"); stage.append(c);
    }
  };
  const toBox = e => { const r = stage.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * SH_BOX, (e.clientY - r.top) / r.height * SH_BOX]; };
  let drawing = null;
  stage.addEventListener("pointerdown", e => {
    e.preventDefault(); stage.setPointerCapture(e.pointerId);
    const p = toBox(e);
    if (st.mode === "mano") { drawing = { pts: [p], closed: false, smooth: true }; open = drawing; paint(); return; }
    if (st.mode === "pincel") { drawing = { pts: [p], closed: false, smooth: true, brush: true, color: st.brushColor, w: st.brushW, alpha: st.brushAlpha < 1 ? st.brushAlpha : 0, inside: st.inside }; open = drawing; paint(); return; }
    if (!open) open = { pts: [], closed: false, smooth: false };
    const f = open.pts[0];
    if (f && open.pts.length >= 3 && Math.hypot(p[0] - f[0], p[1] - f[1]) < 40) { open.closed = true; st.paths.push(open); open = null; }
    else open.pts.push(p);
    paint();
  });
  stage.addEventListener("pointermove", e => {
    if (!drawing) return;
    const p = toBox(e), l = drawing.pts[drawing.pts.length - 1];
    if (Math.hypot(p[0] - l[0], p[1] - l[1]) > 4) { drawing.pts.push(p); paint(); }
  });
  const end = () => {
    if (!drawing) return;
    drawing.pts = shSimplify(drawing.pts, 2.5);
    if (drawing.brush) { st.paths.push(drawing); drawing = null; open = null; paint(); return; }
    const a = drawing.pts[0], z = drawing.pts[drawing.pts.length - 1];
    drawing.closed = st.close && drawing.pts.length > 2 && (Math.hypot(a[0] - z[0], a[1] - z[1]) < 120 || st.close);
    st.paths.push(drawing); drawing = null; open = null; paint();
  };
  stage.addEventListener("pointerup", end); stage.addEventListener("pointercancel", end);
  const modeChips = el("div", { class: "chips" },
    ...[["mano", "A mano"], ["puntos", "Uniendo puntos"], ["pincel", "Pincel"]].map(([k, t]) => el("button", { class: "chip", "data-k": k, text: t, onclick: () => {
      if (open && st.mode === "puntos" && open.pts.length > 1) st.paths.push(open);
      open = null; st.mode = k; markMode(); paint(); brushBox.hidden = k !== "pincel";
      if (k === "pincel") ctx.toast("Pinta encima del relleno o agrega detalles", 2600);
      if (k === "puntos") ctx.toast("Toca para poner puntos. Toca el primero para cerrar la forma.", 3200);
    } })));
  const markMode = () => { for (const b of modeChips.children) b.setAttribute("aria-pressed", String(b.dataset.k === st.mode)); };
  const width = el("input", { type: "range", min: "0", max: "40", step: "1", value: String(st.width), "aria-label": "Grosor del borde" });
  width.oninput = () => { st.width = +width.value; paint(); };
  const noFill = el("input", { type: "checkbox" }); noFill.checked = !st.fill;
  const fillRow = colorRow(ctx, () => st.fill || "#E3A6B8", c => { st.fill = c; noFill.checked = false; if (st.svg) st.svgFill = c; paint(); });
  noFill.onchange = () => { st.fill = noFill.checked ? null : "#E3A6B8"; if (st.svg && noFill.checked) st.svgFill = null; paint(); };
  const bw = el("input", { type: "range", min: "2", max: "120", step: "1", value: String(st.brushW), "aria-label": "Grosor del pincel" });
  bw.oninput = () => { st.brushW = +bw.value; };
  const ba = el("input", { type: "range", min: "0.15", max: "1", step: "0.05", value: String(st.brushAlpha), "aria-label": "Transparencia del pincel" });
  ba.oninput = () => { st.brushAlpha = +ba.value; };
  const inChk = el("input", { type: "checkbox" }); inChk.checked = st.inside; inChk.onchange = () => { st.inside = inChk.checked; };
  const brushBox = el("div", { class: "field", hidden: st.mode !== "pincel" }, "Pincel",
    colorRow(ctx, () => st.brushColor, c => { st.brushColor = c; }),
    el("label", { class: "size-row" }, "Grosor", bw),
    el("label", { class: "size-row" }, "Transparencia", ba),
    el("label", { class: "check-row" }, inChk, el("span", { text: "Pintar solo adentro de la forma" })));
  const closeChk = el("input", { type: "checkbox" }); closeChk.checked = st.close; closeChk.onchange = () => { st.close = closeChk.checked; };
  const name = el("input", { type: "text", value: st.name || "Mi forma", "aria-label": "Nombre" });
  const finish = () => { if (open && open.pts.length > 1) { st.paths.push(open); } open = null; };
  const empty = () => !st.paths.length && !st.svg;
  const data = () => ({ paths: st.paths, fill: st.fill, stroke: st.stroke, width: st.width, close: st.close, svg: st.svg, svgFill: st.svgFill, svgStroke: st.svgStroke,
    brushColor: st.brushColor, brushW: st.brushW, brushAlpha: st.brushAlpha, inside: st.inside });
  const save = async () => {
    finish(); if (empty()) { ctx.toast("Dibuja algo primero"); return null; }
    const list = await myShapes(ctx);
    const item = { id: st.id || "f" + Date.now().toString(36), name: name.value.trim() || "Mi forma", svg: shapeSvg(st), data: data() };
    const i = list.findIndex(x => x.id === item.id); if (i >= 0) list[i] = item; else list.unshift(item);
    await ctx.store.setPref("myShapes", list); st.id = item.id;
    return item;
  };
  markMode(); paint();
  ctx.openSheet(st.svg ? "Forma subida" : "Dibujar una forma", [
    el("div", { class: "shape-wrap" }, stage),
    st.svg ? el("p", { class: "muted", text: "Puedes dibujar encima. El relleno y el borde cambian los colores del SVG." }) : modeChips,
    st.svg ? modeChips : null,
    el("div", { class: "row" },
      el("button", { class: "btn ghost small", onclick: () => { if (open?.pts.length) open.pts.pop(); else st.paths.pop(); paint(); } }, "Deshacer"),
      el("button", { class: "btn ghost small", onclick: () => { st.paths = []; open = null; paint(); } }, "Borrar todo")),
    brushBox,
    el("label", { class: "check-row" }, closeChk, el("span", { text: "Cerrar la forma al soltar" })),
    el("div", { class: "field" }, "Relleno", fillRow, el("label", { class: "check-row" }, noFill, el("span", { text: "Sin relleno" }))),
    el("div", { class: "field" }, "Borde", colorRow(ctx, () => st.stroke, c => { st.stroke = c; if (st.svg) st.svgStroke = c; paint(); })),
    el("label", { class: "field" }, "Grosor del borde", width),
    el("label", { class: "field" }, "Nombre", name),
    el("div", { class: "row end" },
      el("button", { class: "btn ghost small", onclick: async () => { const it = await save(); if (it) { ctx.toast("Guardada en Mis formas"); myShapesSheet(ctx); } } }, "Guardar"),
      el("button", { class: "btn small", onclick: async () => { const it = await save(); if (!it) return; ctx.closeSheet(); ctx.addImage(await shPng(it.svg), { width: 0.35 }); } }, "Poner en la hoja")),
  ].filter(Boolean));
}
