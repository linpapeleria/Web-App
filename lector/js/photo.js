import { colorWheel } from "./theme.js";

/* Editor de fotos: recortar, dar forma, filtros con la paleta y borde.
   editPhoto(file, opts) devuelve un File PNG listo, o null si se cancela. */

export const SHAPES = [
  ["recta", "Recta"], ["redondeada", "Redondeada"], ["circulo", "Círculo"], ["corazon", "Corazón"], ["arco", "Arco"],
];
const RATIOS = [["orig", "Original", null], ["1:1", "Cuadrada", 1], ["3:4", "Vertical", 3 / 4], ["4:3", "Horizontal", 4 / 3]];
const SQUARE_SHAPES = new Set(["circulo", "corazon"]);
const BORDERS = [["none", "Sin borde", null], ["blanco", "Blanco", "#FFFFFF"], ["violeta", "Violeta", "#6B4D84"], ["rosa", "Rosa", "#E7B9C6"]];

const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const duo = (dark, light) => { const d = hex(dark), l = hex(light); return (r, g, b) => { const t = (0.299 * r + 0.587 * g + 0.114 * b) / 255; return [d[0] + (l[0] - d[0]) * t, d[1] + (l[1] - d[1]) * t, d[2] + (l[2] - d[2]) * t]; }; };
export const FILTERS = [
  ["original", "Original", null],
  ["byn", "B y N", (r, g, b) => { let l = 0.299 * r + 0.587 * g + 0.114 * b; l = (l - 128) * 1.08 + 128; return [l, l, l]; }],
  ["sepia", "Sepia", (r, g, b) => [0.393 * r + 0.769 * g + 0.189 * b, 0.349 * r + 0.686 * g + 0.168 * b, 0.272 * r + 0.534 * g + 0.131 * b]],
  ["suave", "Suave", (r, g, b) => { const l = 0.299 * r + 0.587 * g + 0.114 * b, s = 0.7; const f = c => (l + (c - l) * s) * 0.82 + 255 * 0.18; return [f(r), f(g), f(b)]; }],
  ["calido", "Cálido", (r, g, b) => [r * 1.06 + 8, g * 1.0 + 4, b * 0.88]],
  ["lila", "Lila", duo("#4A3560", "#F4ECF9")],
  ["rosa", "Rosa", duo("#7A4B5A", "#FDF1F4")],
  ["salvia", "Salvia", duo("#3F5844", "#F0F6EE")],
  ["celeste", "Celeste", duo("#3A566B", "#EEF5FA")],
];
const FILTER_MAP = Object.fromEntries(FILTERS.map(f => [f[0], f[2]]));

export function shapePath(g, shape, W, H) {
  g.beginPath();
  if (shape === "redondeada") {
    const r = Math.min(W, H) * 0.1;
    g.moveTo(r, 0); g.arcTo(W, 0, W, H, r); g.arcTo(W, H, 0, H, r); g.arcTo(0, H, 0, 0, r); g.arcTo(0, 0, W, 0, r);
  } else if (shape === "circulo") {
    g.ellipse(W / 2, H / 2, W / 2, H / 2, 0, 0, Math.PI * 2);
  } else if (shape === "corazon") {
    const p = (x, y) => [x * W, y * H];
    // corazón más estilizado: lóbulos redondos y los costados que bajan finos hasta la punta
    g.moveTo(...p(0.5, 1));
    g.bezierCurveTo(...p(0.37, 0.86), ...p(0.03, 0.63), ...p(0.03, 0.32));
    g.bezierCurveTo(...p(0.03, 0.11), ...p(0.17, 0), ...p(0.29, 0));
    g.bezierCurveTo(...p(0.41, 0), ...p(0.48, 0.08), ...p(0.5, 0.18));
    g.bezierCurveTo(...p(0.52, 0.08), ...p(0.59, 0), ...p(0.71, 0));
    g.bezierCurveTo(...p(0.83, 0), ...p(0.97, 0.11), ...p(0.97, 0.32));
    g.bezierCurveTo(...p(0.97, 0.63), ...p(0.63, 0.86), ...p(0.5, 1));
  } else if (shape === "arco") {
    const r = Math.min(W / 2, H);
    g.moveTo(0, H); g.lineTo(0, r); g.arc(W / 2, r, W / 2, Math.PI, 0); g.lineTo(W, H);
  } else {
    g.rect(0, 0, W, H);
  }
  g.closePath();
}

function applyFilter(g, W, H, name, amount) {
  const fn = FILTER_MAP[name];
  if (!fn || amount <= 0) return;
  const img = g.getImageData(0, 0, W, H), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const r = d[i], gg = d[i + 1], b = d[i + 2], o = fn(r, gg, b);
    d[i] = r + (o[0] - r) * amount; d[i + 1] = gg + (o[1] - gg) * amount; d[i + 2] = b + (o[2] - b) * amount;
  }
  g.putImageData(img, 0, 0);
}

/** Dibuja el recorte en un canvas de W×H. st = { img, cx, cy, zoom, shape, filter, amount, border } */
export function drawPhoto(canvas, st, W, H) {
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext("2d", { willReadFrequently: true });
  g.clearRect(0, 0, W, H);
  const { img } = st, a = W / H;
  let cw, ch;
  if (img.width / img.height > a) { ch = img.height; cw = ch * a; } else { cw = img.width; ch = cw / a; }
  const fw = cw, fh = ch; // lo que se ve con la foto justo llenando el recuadro
  cw /= st.zoom; ch /= st.zoom;
  // alejada (zoom < 1) la foto entra entera y puede moverse dentro del recuadro
  const clamp = (v, a, b) => Math.min(Math.max(v, Math.min(a, b)), Math.max(a, b));
  st.cx = clamp(st.cx, cw / 2, img.width - cw / 2);
  st.cy = clamp(st.cy, ch / 2, img.height - ch / 2);
  g.save();
  shapePath(g, st.shape, W, H); g.clip();
  g.imageSmoothingQuality = "high";
  if (st.zoom < 1) {
    // fondo de lo que queda libre: la misma foto difuminada o un color
    if (!st.bg || st.bg === "blur") {
      g.filter = `blur(${Math.round(Math.max(W, H) * 0.03)}px)`;
      g.drawImage(img, img.width / 2 - fw / 2, img.height / 2 - fh / 2, fw, fh, -W * 0.05, -H * 0.05, W * 1.1, H * 1.1);
      g.filter = "none";
    } else { g.fillStyle = st.bg; g.fillRect(0, 0, W, H); }
    const k = W / cw;
    g.drawImage(img, 0, 0, img.width, img.height, (cw / 2 - st.cx) * k, (ch / 2 - st.cy) * k, img.width * k, img.height * k);
  } else g.drawImage(img, st.cx - cw / 2, st.cy - ch / 2, cw, ch, 0, 0, W, H);
  g.restore();
  applyFilter(g, W, H, st.filter, st.amount);
  if (st.border) {
    const lw = Math.max(2, Math.min(W, H) * 0.035);
    g.save(); shapePath(g, st.shape, W, H); g.clip();
    g.lineWidth = lw * 2; g.strokeStyle = st.border; shapePath(g, st.shape, W, H); g.stroke();
    g.restore();
  }
  return { cw, ch };
}

async function loadImage(file) {
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: "from-image" }); }
  catch {
    const url = URL.createObjectURL(file);
    try { bmp = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; }); }
    finally { setTimeout(() => URL.revokeObjectURL(url), 2000); }
  }
  const max = 2400, w = bmp.width, h = bmp.height, k = Math.min(1, max / Math.max(w, h));
  if (k === 1) return bmp;
  const c = document.createElement("canvas"); c.width = Math.round(w * k); c.height = Math.round(h * k);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  return c;
}

/**
 * ui: { openSheet, closeSheet, el, toast }
 * opts: { aspect?: number (fija la proporción), shape?: string (fija la forma), outW?: number, title?: string,
 *         initial?: ajustes de una edición anterior (encuadre, filtro, borde), overlay?: canvas que se dibuja encima
 *         de la vista previa (por ejemplo el nombre y los adornos de la portada) y no forma parte de la foto }
 */
export async function editPhoto(file, ui, opts = {}) {
  const { openSheet, closeSheet, el } = ui;
  let img;
  try { img = await loadImage(file); } catch { ui.toast?.("No pude abrir esa imagen"); return null; }
  const locked = opts.aspect != null;
  const base = img; // la foto sin girar
  // girar: la foto se dibuja girada en un lienzo más grande (con lo de afuera transparente)
  // girar y espejar: la foto se dibuja girada (o dada vuelta) en un lienzo más grande, con lo de afuera transparente
  const rotatedFull = deg => {
    const a = ((deg % 360) + 360) % 360, fh = !!st?.fh, fv = !!st?.fv;
    if (!a && !fh && !fv) return base;
    const r = a * Math.PI / 180, cs = Math.abs(Math.cos(r)), sn = Math.abs(Math.sin(r));
    const c = document.createElement("canvas");
    c.width = Math.round(base.width * cs + base.height * sn); c.height = Math.round(base.width * sn + base.height * cs);
    const g = c.getContext("2d"); g.translate(c.width / 2, c.height / 2); g.rotate(r); g.scale(fh ? -1 : 1, fv ? -1 : 1);
    g.imageSmoothingQuality = "high"; g.drawImage(base, -base.width / 2, -base.height / 2);
    return c;
  };
  // recorte: un rectángulo (x, y, ancho, alto, de 0 a 1) sobre la foto ya girada
  const rotated = deg => {
    const r = rotatedFull(deg), k = st?.crop;
    if (!k) return r;
    const x = Math.round(k[0] * r.width), y = Math.round(k[1] * r.height);
    const w = Math.max(1, Math.round(k[2] * r.width)), h = Math.max(1, Math.round(k[3] * r.height));
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    c.getContext("2d").drawImage(r, x, y, w, h, 0, 0, w, h);
    return c;
  };
  let st = null;
  st = {
    img, angle: 0, fh: false, fv: false, cx: img.width / 2, cy: img.height / 2, zoom: 1,
    shape: opts.shape || "recta", filter: "original", amount: 1, border: null,
    ratio: locked ? null : "orig", crop: null,
  };
  if (opts.initial) for (const k of ["angle", "fh", "fv", "cx", "cy", "zoom", "shape", "filter", "amount", "border", "ratio", "bg", "crop"]) if (opts.initial[k] !== undefined) st[k] = opts.initial[k];
  if (locked) st.angle = 0;
  if (st.angle || st.fh || st.fv || st.crop) st.img = rotated(st.angle);
  const aspect = () => {
    if (locked) return opts.aspect;
    if (st.shape === "corazon") return 0.9; // un poco más alto que ancho
    if (SQUARE_SHAPES.has(st.shape)) return 1;
    const r = RATIOS.find(x => x[0] === st.ratio)?.[2];
    return r || st.img.width / st.img.height;
  };

  return new Promise(resolve => {
    let done = false;
    const finish = v => { if (done) return; done = true; resolve(v); };
    const view = el("canvas", { class: "pe-canvas", "aria-label": "Vista previa. Arrastra para mover la foto." });
    const stage = el("div", { class: "pe-stage" }, view);
    // en la portada también se puede alejar: la foto entra entera y lo que sobra lleva un fondo
    const minZ = opts.zoomOut ? 0.4 : 1;
    const zoom = el("input", { type: "range", min: String(minZ), max: "4", step: "0.01", value: "1", "aria-label": opts.zoomOut ? "Acercar o alejar" : "Acercar" });
    const BGS = [["blur", "Difuminado", null], ["#FFFFFF", "Blanco", "#FFFFFF"], ["#FAF6F2", "Crema", "#FAF6F2"], ["#2F2A36", "Negro", "#2F2A36"], ["#E9DDF2", "Lila", "#E9DDF2"], ["#F3D9DF", "Rosa", "#F3D9DF"]];
    let bgWheel = null;
    const bgPanel = el("div", { class: "cw-inline", hidden: true });
    const bgDot = el("i", { class: "pe-dot pe-dot-wheel" });
    const bgs = el("div", { class: "chips" }, ...BGS.map(([k, label, c]) => el("button", { class: "chip", "data-k": k,
      onclick: () => { bgPanel.hidden = true; st.bg = k; mark(bgs, k); paint(); } }, c ? el("i", { class: "pe-dot", style: `background:${c}` }) : null, label)),
      // cualquier color: con la rueda o escribiendo el código (#RRGGBB)
      el("button", { class: "chip", "data-k": "otro", onclick: () => {
        bgPanel.hidden = !bgPanel.hidden; mark(bgs, "otro");
        if (!bgWheel) {
          bgWheel = colorWheel(el, { value: /^#/.test(st.bg || "") ? st.bg : "#E9DDF2", presets: BGS.filter(b => b[2]).map(b => [b[1], b[2]]),
            onChange: hex => { st.bg = hex; bgDot.style.background = hex; mark(bgs, "otro"); paint(); } });
          bgPanel.append(bgWheel.node);
        } else { st.bg = bgWheel.get(); paint(); }
      } }, bgDot, "Otro color"));
    const bgRow = opts.zoomOut ? el("div", { class: "field", hidden: st.zoom >= 1 }, "Fondo al alejar", bgs, bgPanel) : null;
    const syncBg = () => { if (bgRow) bgRow.hidden = st.zoom >= 1; };
    const amount = el("input", { type: "range", min: "0", max: "1", step: "0.05", value: "1", "aria-label": "Intensidad del filtro" });

    // deshacer, rehacer y volver a como estaba al abrir
    const KEYS = ["angle", "fh", "fv", "cx", "cy", "zoom", "shape", "filter", "amount", "border", "ratio", "bg", "crop"];
    const snapSt = () => JSON.stringify(KEYS.map(k => st[k] ?? null));
    const first = snapSt(), hist = { undo: [], redo: [], last: first, t: 0 };
    const undoB = el("button", { class: "btn ghost small", "aria-label": "Deshacer", disabled: true, onclick: () => histGo(true) }, "↶ Deshacer");
    const redoB = el("button", { class: "btn ghost small", "aria-label": "Rehacer", disabled: true, onclick: () => histGo(false) }, "↷ Rehacer");
    const resetB = el("button", { class: "btn ghost small", onclick: () => applySnap(first, true) }, "Volver a la original");
    const fitB = el("button", { class: "btn ghost small", onclick: () => { st.zoom = 1; st.cx = st.img.width / 2; st.cy = st.img.height / 2; zoom.value = 1; syncBg(); paint(); } }, "Ajustar al cuadro");
    const updHist = () => { undoB.disabled = !hist.undo.length; redoB.disabled = !hist.redo.length; };
    let applying = false;
    const record = () => {
      if (applying) return;
      const now = snapSt(); if (now === hist.last) return;
      const t = Date.now();
      // lo que se hace seguido con una misma barra o arrastrando cuenta como un solo paso
      if (!(t - hist.t < 600 && hist.undo.length)) hist.undo.push(hist.last);
      hist.redo = []; hist.t = t; hist.last = now; updHist();
    };
    const applySnap = (sn, asStep = false) => {
      if (asStep) { if (sn === hist.last) return; hist.undo.push(hist.last); hist.redo = []; hist.t = 0; }
      const vals = JSON.parse(sn), oldAngle = st.angle, oldF = "" + st.fh + st.fv, oldC = JSON.stringify(st.crop || null);
      KEYS.forEach((k, i) => { st[k] = vals[i] === null ? (k === "bg" ? undefined : k === "border" || k === "crop" ? null : st[k]) : vals[i]; });
      if (st.angle !== oldAngle || "" + st.fh + st.fv !== oldF || JSON.stringify(st.crop || null) !== oldC) { const keep = [st.cx, st.cy]; st.img = rotated(st.angle); [st.cx, st.cy] = keep; }
      hist.last = snapSt();
      applying = true;
      zoom.value = st.zoom; turn.value = st.angle; amount.value = st.amount; amountRow.hidden = st.filter === "original"; syncBg();
      mark(shapes, st.shape); mark(ratios, st.ratio); mark(filters, st.filter); mark(bgs, BGS.some(b => b[0] === (st.bg || "blur")) ? (st.bg || "blur") : "otro");
      mark(borders, st.border ? (BORDERS.find(b => b[2] === st.border)?.[0] || "otro") : "none");
      paint(); applying = false; updHist();
    };
    const histGo = isUndo => {
      const from = isUndo ? hist.undo : hist.redo, to = isUndo ? hist.redo : hist.undo;
      const sn = from.pop(); if (sn == null) return;
      to.push(hist.last); hist.t = 0; applySnap(sn);
    };
    let raf = 0;
    const paint = () => { record(); cancelAnimationFrame(raf); raf = requestAnimationFrame(() => {
      const a = aspect(), box = Math.min(320, (stage.clientWidth || 320) - 16), dpr = Math.min(2, window.devicePixelRatio || 1);
      let w = box, h = box / a; if (h > 300) { h = 300; w = h * a; }
      drawPhoto(view, st, Math.round(w * dpr), Math.round(h * dpr));
      if (opts.overlay) view.getContext("2d").drawImage(opts.overlay, 0, 0, view.width, view.height);
      view.style.width = w + "px"; view.style.height = h + "px";
    }); };

    const mark = (row, key) => row.querySelectorAll("[data-k]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.k === key)));
    const shapes = el("div", { class: "chips" }, ...SHAPES.map(([k, label]) => el("button", { class: "chip", "data-k": k, text: label,
      onclick: () => { st.shape = k; mark(shapes, k); ratios.classList.toggle("dim", SQUARE_SHAPES.has(k)); paint(); } })));
    const ratios = el("div", { class: "chips" }, ...RATIOS.map(([k, label]) => el("button", { class: "chip", "data-k": k, text: label,
      onclick: () => { st.ratio = k; if (SQUARE_SHAPES.has(st.shape)) { st.shape = "recta"; mark(shapes, "recta"); ratios.classList.remove("dim"); } mark(ratios, k); paint(); } })));
    let borderWheel = null;
    const borderPanel = el("div", { class: "cw-inline", hidden: true });
    const otherDot = el("i", { class: "pe-dot pe-dot-wheel" });
    const borders = el("div", { class: "chips" }, ...BORDERS.map(([k, label, c]) => el("button", { class: "chip", "data-k": k,
      onclick: () => { borderPanel.hidden = true; st.border = c; mark(borders, k); paint(); } }, c ? el("i", { class: "pe-dot", style: `background:${c}` }) : null, label)),
      el("button", { class: "chip", "data-k": "otro", onclick: () => {
        borderPanel.hidden = !borderPanel.hidden; mark(borders, "otro");
        if (!borderWheel) {
          borderWheel = colorWheel(el, { value: st.border || "#9A72B5", presets: BORDERS.filter(b => b[2]).map(b => [b[1], b[2]]),
            onChange: hex => { st.border = hex; otherDot.style.background = hex; mark(borders, "otro"); paint(); } });
          borderPanel.append(borderWheel.node);
        } else { st.border = borderWheel.get(); paint(); }
      } }, otherDot, "Otro color"));

    // miniaturas de filtros
    const thumbSt = { ...st, zoom: 1, cx: img.width / 2, cy: img.height / 2, shape: "redondeada", border: null };
    const filters = el("div", { class: "pe-filters" }, ...FILTERS.map(([k, label]) => {
      const c = el("canvas"); drawPhoto(c, { ...thumbSt, filter: k, amount: 1 }, 112, 112);
      return el("button", { class: "pe-filter", "data-k": k, onclick: () => { st.filter = k; mark(filters, k); amountRow.hidden = k === "original"; paint(); } }, c, el("span", { text: label }));
    }));
    const amountRow = el("label", { class: "size-row pe-amount", hidden: true }, "Intensidad", amount);

    zoom.oninput = () => { st.zoom = +zoom.value; syncBg(); paint(); };
    // girar (no en la portada: la hoja tiene que quedar llena)
    const turn = el("input", { type: "range", min: "-180", max: "180", step: "1", value: String(st.angle), "aria-label": "Girar" });
    const setAngle = deg => {
      st.angle = Math.max(-180, Math.min(180, deg)); turn.value = st.angle; st.crop = null;
      st.img = rotated(st.angle); st.cx = st.img.width / 2; st.cy = st.img.height / 2; paint();
    };
    turn.oninput = () => setAngle(+turn.value);
    const turnRow = locked ? null : el("div", { class: "field" }, "Girar",
      el("div", { class: "size-row" },
        el("button", { class: "btn ghost small", "aria-label": "Girar a la izquierda", onclick: () => setAngle(st.angle - 90 < -180 ? st.angle + 270 : st.angle - 90) }, "↺"),
        turn,
        el("button", { class: "btn ghost small", "aria-label": "Girar a la derecha", onclick: () => setAngle(st.angle + 90 > 180 ? st.angle - 270 : st.angle + 90) }, "↻")),
      el("div", { class: "row pe-flip" },
        el("button", { class: "btn ghost small", onclick: () => { st.fh = !st.fh; st.crop = null; st.img = rotated(st.angle); st.cx = st.img.width / 2; st.cy = st.img.height / 2; paint(); } }, "⇋ Espejar"),
        el("button", { class: "btn ghost small", onclick: () => { st.fv = !st.fv; st.crop = null; st.img = rotated(st.angle); st.cx = st.img.width / 2; st.cy = st.img.height / 2; paint(); } }, "⇅ Dar vuelta")));
    amount.oninput = () => { st.amount = +amount.value; paint(); };

    // arrastrar para mover, pellizcar o rueda para acercar
    const pts = new Map(); let pinch0 = null;
    const scaleImgPerPx = () => { const a = aspect(), img = st.img; let cw = img.width / img.height > a ? img.height * a : img.width; cw /= st.zoom; return cw / view.clientWidth; };
    view.addEventListener("pointerdown", e => { view.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) { const [p, q] = [...pts.values()]; pinch0 = { d: Math.hypot(p[0] - q[0], p[1] - q[1]), z: st.zoom }; } });
    view.addEventListener("pointermove", e => {
      if (!pts.has(e.pointerId)) return;
      const prev = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2 && pinch0) {
        const [p, q] = [...pts.values()];
        st.zoom = Math.min(4, Math.max(minZ, pinch0.z * Math.hypot(p[0] - q[0], p[1] - q[1]) / (pinch0.d || 1))); zoom.value = st.zoom; syncBg();
      } else if (pts.size === 1) {
        const k = scaleImgPerPx(); st.cx -= (e.clientX - prev[0]) * k; st.cy -= (e.clientY - prev[1]) * k;
      }
      paint();
    });
    const up = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch0 = null; };
    view.addEventListener("pointerup", up); view.addEventListener("pointercancel", up);
    view.addEventListener("wheel", e => { e.preventDefault(); st.zoom = Math.min(4, Math.max(minZ, st.zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08))); zoom.value = st.zoom; syncBg(); paint(); }, { passive: false });

    // un solo toque cuenta: en celus lentos armar la imagen tarda, y un segundo toque
    // cerraba la hoja que se abre después (por ejemplo las opciones del cuaderno)
    let working = false;
    const ok = async () => {
      if (working || done) return;
      working = true;
      okBtn.disabled = true; cancelBtn.disabled = true; okBtn.textContent = "Un momento…";
      await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
      const a = aspect(), L = opts.outW ? Math.max(opts.outW, opts.outW / a) : 1400;
      let W = a >= 1 ? L : Math.round(L * a), H = a >= 1 ? Math.round(L / a) : L;
      if (opts.outW) { W = Math.round(opts.outW); H = Math.round(opts.outW / a); }
      const c = document.createElement("canvas");
      drawPhoto(c, { ...st }, W, H);
      // portada (proporción fija y sin forma recortada): JPG, mucho más rápido que PNG en el celu
      const jpg = locked && st.shape === "recta";
      const blob = await new Promise(r => c.toBlob(r, jpg ? "image/jpeg" : "image/png", 0.92));
      if (done) return;
      const out = blob ? new File([blob], jpg ? "foto.jpg" : "foto.png", { type: jpg ? "image/jpeg" : "image/png" }) : null;
      if (out) { const { img: _i, ...keep } = st; out.peState = keep; out.sizeK = st.img.width / base.width; } // para volver a editar desde la foto original
      finish(out);
      closeSheet();
    };
    const okBtn = el("button", { class: "btn small pe-ok", onclick: ok }, "Listo");
    const cancelBtn = el("button", { class: "btn ghost small", onclick: () => { if (working || done) return; finish(null); closeSheet(); } }, "Cancelar");

    // recortar: se ve la foto entera y se arrastra el rectángulo (las esquinas lo agrandan o achican)
    const cropView = el("canvas", { class: "pe-canvas pe-crop", hidden: true, "aria-label": "Arrastra las esquinas para recortar" });
    stage.append(cropView);
    let cr = null;
    const cropPaint = () => {
      const f = cr.full, dpr = Math.min(2, window.devicePixelRatio || 1);
      const box = Math.min(320, (stage.clientWidth || 320) - 16), k = Math.min(box / f.width, 300 / f.height);
      const w = Math.max(1, Math.round(f.width * k)), h = Math.max(1, Math.round(f.height * k));
      cropView.width = Math.round(w * dpr); cropView.height = Math.round(h * dpr); cropView.style.width = w + "px"; cropView.style.height = h + "px";
      const g = cropView.getContext("2d"); g.scale(dpr, dpr); g.drawImage(f, 0, 0, w, h);
      const [x, y, rw, rh] = cr.r.map((v, i) => v * (i % 2 ? h : w));
      g.fillStyle = "rgba(20,16,26,.55)";
      g.fillRect(0, 0, w, y); g.fillRect(0, y + rh, w, h - y - rh); g.fillRect(0, y, x, rh); g.fillRect(x + rw, y, w - x - rw, rh);
      g.strokeStyle = "#fff"; g.lineWidth = 2; g.strokeRect(x, y, rw, rh);
      g.strokeStyle = "rgba(255,255,255,.5)"; g.lineWidth = 1; g.beginPath();
      for (const t of [1 / 3, 2 / 3]) { g.moveTo(x + rw * t, y); g.lineTo(x + rw * t, y + rh); g.moveTo(x, y + rh * t); g.lineTo(x + rw, y + rh * t); }
      g.stroke(); g.fillStyle = "#fff";
      for (const [cx, cy] of [[x, y], [x + rw, y], [x, y + rh], [x + rw, y + rh]]) g.fillRect(cx - 6, cy - 6, 12, 12);
    };
    const cropPt = e => { const b = cropView.getBoundingClientRect(); return [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height, b]; };
    cropView.addEventListener("pointerdown", e => {
      if (!cr) return; e.preventDefault(); cropView.setPointerCapture(e.pointerId);
      const [px, py, b] = cropPt(e), [x, y, w, h] = cr.r, tolX = 24 / b.width, tolY = 24 / b.height;
      const corners = [[x, y], [x + w, y], [x, y + h], [x + w, y + h]];
      const ci = corners.findIndex(([cx, cy]) => Math.abs(px - cx) < tolX && Math.abs(py - cy) < tolY);
      if (ci >= 0) cr.drag = { kind: "corner", fixed: corners[3 - ci] };
      else if (px > x && px < x + w && py > y && py < y + h) cr.drag = { kind: "move", dx: px - x, dy: py - y };
      else cr.drag = { kind: "corner", fixed: [px, py] };
    });
    cropView.addEventListener("pointermove", e => {
      if (!cr?.drag) return;
      const [px0, py0] = cropPt(e), px = Math.min(1, Math.max(0, px0)), py = Math.min(1, Math.max(0, py0)), d = cr.drag, MIN = 0.04;
      if (d.kind === "move") {
        const [, , w, h] = cr.r;
        cr.r = [Math.min(1 - w, Math.max(0, px - d.dx)), Math.min(1 - h, Math.max(0, py - d.dy)), w, h];
      } else {
        const [fx, fy] = d.fixed;
        const x = Math.min(fx, px), y = Math.min(fy, py);
        cr.r = [x, y, Math.max(MIN, Math.abs(px - fx)), Math.max(MIN, Math.abs(py - fy))];
        if (cr.r[0] + cr.r[2] > 1) cr.r[0] = 1 - cr.r[2];
        if (cr.r[1] + cr.r[3] > 1) cr.r[1] = 1 - cr.r[3];
      }
      cropPaint();
    });
    const cropEnd = () => { if (cr) cr.drag = null; };
    cropView.addEventListener("pointerup", cropEnd); cropView.addEventListener("pointercancel", cropEnd);
    const cropRow = el("div", { class: "row pe-crop-row", hidden: true, style: "flex-wrap:wrap;gap:6px;justify-content:center" });
    const cropMode = on => {
      view.hidden = on; cropView.hidden = !on; cropRow.hidden = !on; cropB.hidden = on;
      if (on) { cr = { full: rotatedFull(st.angle), r: st.crop ? st.crop.slice() : [0, 0, 1, 1] }; cropPaint(); }
      else cr = null;
    };
    const applyCrop = r => {
      const full = r && r[0] < 0.002 && r[1] < 0.002 && r[2] > 0.996 && r[3] > 0.996;
      st.crop = !r || full ? null : r.map(v => Math.round(v * 10000) / 10000);
      st.img = rotated(st.angle); st.cx = st.img.width / 2; st.cy = st.img.height / 2; st.zoom = 1; zoom.value = 1;
      if (!locked && st.ratio !== "orig") { st.ratio = "orig"; mark(ratios, "orig"); }
      syncBg(); cropMode(false); paint();
    };
    cropRow.append(
      el("button", { class: "btn ghost small", onclick: () => cropMode(false) }, "Cancelar"),
      el("button", { class: "btn ghost small", onclick: () => applyCrop(null) }, "Quitar recorte"),
      el("button", { class: "btn small", onclick: () => applyCrop(cr.r) }, "Aplicar recorte"));
    const cropB = el("button", { class: "btn ghost small", onclick: () => cropMode(true) }, "✂ Recortar");

    const body = [
      el("div", { class: "row pe-hist", style: "flex-wrap:wrap;gap:6px" }, undoB, redoB, cropB, fitB, resetB),
      stage,
      cropRow,
      el("label", { class: "size-row" }, opts.zoomOut ? "Acercar o alejar" : "Acercar", zoom),
      bgRow,
      turnRow,
      locked ? null : el("div", { class: "field" }, "Forma", shapes),
      locked ? null : el("div", { class: "field" }, "Recorte", ratios),
      el("div", { class: "field" }, "Filtro", filters, amountRow),
      el("div", { class: "field" }, "Borde", borders, borderPanel),
      el("p", { class: "muted small-hint", text: opts.zoomOut ? "Arrastra la foto para elegir qué parte se ve. Con dos dedos la acercas o la alejas." : "Arrastra la foto para elegir qué parte se ve. Con dos dedos la acercas." }),
      el("div", { class: "row end" },
        cancelBtn, okBtn),
    ].filter(Boolean);
    openSheet(opts.title || "Tu foto", body, () => { if (!working) finish(null); });
    mark(shapes, st.shape); mark(ratios, st.ratio); mark(filters, st.filter); mark(bgs, BGS.some(b => b[0] === (st.bg || "blur")) ? (st.bg || "blur") : "otro");
    if (st.bg && !BGS.some(b => b[0] === st.bg)) bgDot.style.background = st.bg;
    mark(borders, st.border ? (BORDERS.find(b => b[2] === st.border)?.[0] || "otro") : "none");
    if (st.border && !BORDERS.some(b => b[2] === st.border)) otherDot.style.background = st.border;
    zoom.value = st.zoom; amount.value = st.amount; amountRow.hidden = st.filter === "original";
    ratios.classList.toggle("dim", SQUARE_SHAPES.has(st.shape));
    requestAnimationFrame(paint);
  });
}
