// Color de la interfaz: rueda de color + código hexadecimal. Se guarda en el dispositivo.
export const DEFAULT_ACCENT = "#9A72B5";
export const ACCENT_PRESETS = [
  ["Lila (original)", "#9A72B5"], ["Rosa", "#D9768F"], ["Durazno", "#E39A57"], ["Salvia", "#6E9E6A"],
  ["Celeste", "#4F8DBF"], ["Turquesa", "#3E9C9A"], ["Coral", "#E06C5A"], ["Grafito", "#5E5866"],
];

/* ---------- conversiones ---------- */
export function normHex(s) {
  let h = String(s || "").trim().replace(/^#/, "").toLowerCase();
  if (/^[0-9a-f]{3}$/.test(h)) h = h.split("").map(c => c + c).join("");
  return /^[0-9a-f]{6}$/.test(h) ? "#" + h.toUpperCase() : null;
}
const hexToRgb = hex => { const n = parseInt(hex.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
const rgbToHex = (r, g, b) => "#" + [r, g, b].map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("").toUpperCase();
function rgbToHsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, max ? d / max : 0, max];
}
function hsvToRgb(h, s, v) {
  const f = n => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return [f(5) * 255, f(3) * 255, f(1) * 255];
}
function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  let h = 0, s = 0;
  if (d) {
    s = d / (1 - Math.abs(2 * l - 1));
    h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  }
  return [(h * 60 + 360) % 360, s * 100, l * 100];
}
const hsl = (h, s, l) => `hsl(${h.toFixed(1)} ${Math.max(0, Math.min(100, s)).toFixed(1)}% ${Math.max(0, Math.min(100, l)).toFixed(1)}%)`;
function hslToHex(h, s, l) {
  s = clamp(s, 0, 100) / 100; l = clamp(l, 0, 100) / 100;
  const a = s * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12; return (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255; };
  return rgbToHex(f(0), f(8), f(4));
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ---------- aplicar ---------- */
/** Arma la paleta de la interfaz (modo claro y oscuro) a partir de un color. */
export function applyAccent(hex) {
  let tag = document.getElementById("accentStyle");
  hex = normHex(hex);
  if (!hex || hex === DEFAULT_ACCENT) { tag?.remove(); setThemeColor("#6B4D84"); return; }
  const [h, s, l] = rgbToHsl(...hexToRgb(hex));
  const sv = Math.min(s, 70); // los fondos llevan un toque del color, nunca chillones
  const light = `--acc:${hsl(h, s, clamp(l, 38, 62))};--deep:${hsl(h, s * .75, clamp(l - 22, 18, 32))};--soft:${hsl(h, sv * .55, 94)};` +
    `--bg:${hsl(h, sv * .35, 97.2)};--line:${hsl(h, sv * .25, 88)};--stage:${hsl(h, sv * .22, 92)};`;
  const dark = `--acc:${hsl(h, s * .8, clamp(l + 14, 62, 78))};--deep:${hsl(h, s * .65, 84)};--soft:${hsl(h, sv * .3, 21)};` +
    `--bg:${hsl(h, sv * .18, 11.5)};--card:${hsl(h, sv * .16, 17)};--line:${hsl(h, sv * .16, 25)};--stage:${hsl(h, sv * .2, 7.5)};`;
  if (!tag) { tag = document.createElement("style"); tag.id = "accentStyle"; document.head.append(tag); }
  tag.textContent = `:root{${light}}` +
    `@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){${dark}}}` +
    `:root[data-theme="dark"]{${dark}}`;
  setThemeColor(hslToHex(h, s * .75, clamp(l - 22, 18, 32)));
}
function setThemeColor(c) { document.querySelector('meta[name="theme-color"]')?.setAttribute("content", c); }

/* ---------- diálogo con rueda ---------- */
/**
 * Abre la hoja "Color de la interfaz". ui = { openSheet, closeSheet, el, toast }.
 * current = color guardado; onSave(hex) guarda la elección.
 */
export function colorDialog(ui, current, onSave) {
  const { openSheet, closeSheet, el } = ui;
  const start = normHex(current) || DEFAULT_ACCENT;
  let [hh, ss, vv] = rgbToHsv(...hexToRgb(start));
  let saved = false;

  const SIZE = 220;
  const wheel = el("canvas", { class: "cw-wheel", width: SIZE * 2, height: SIZE * 2, "aria-label": "Rueda de color" });
  const knob = el("div", { class: "cw-knob" });
  const wrap = el("div", { class: "cw-wrap" }, wheel, knob);
  const bright = el("input", { type: "range", min: "15", max: "100", class: "cw-bright", "aria-label": "Brillo" });
  const hexIn = el("input", { type: "text", class: "cw-hex", maxlength: "7", spellcheck: "false", autocomplete: "off", autocapitalize: "characters", "aria-label": "Código hexadecimal" });
  const chip = el("span", { class: "cw-chip" });
  const presets = el("div", { class: "cw-presets" }, ...ACCENT_PRESETS.map(([n, c]) =>
    el("button", { class: "cw-sw", "data-hex": c, style: `background:${c}`, title: n, "aria-label": n, onclick: () => setHex(c) })));

  // dibujar la rueda (tono alrededor, saturación hacia afuera)
  const drawWheel = () => {
    const g = wheel.getContext("2d"), N = SIZE * 2, R = N / 2;
    const img = g.createImageData(N, N), d = img.data;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const dx = x - R + .5, dy = y - R + .5, r = Math.hypot(dx, dy);
      if (r > R) continue;
      const [cr, cg, cb] = hsvToRgb((Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360, r / R, vv);
      const i = (y * N + x) * 4;
      d[i] = cr; d[i + 1] = cg; d[i + 2] = cb; d[i + 3] = r > R - 1 ? (R - r) * 255 : 255;
    }
    g.putImageData(img, 0, 0);
  };
  const hex = () => rgbToHex(...hsvToRgb(hh, ss, vv));
  const paint = (fromHex = false) => {
    const c = hex();
    const a = hh * Math.PI / 180;
    knob.style.left = 50 + Math.cos(a) * ss * 50 + "%";
    knob.style.top = 50 + Math.sin(a) * ss * 50 + "%";
    knob.style.background = c;
    bright.value = Math.round(vv * 100);
    bright.style.setProperty("--top", rgbToHex(...hsvToRgb(hh, ss, 1)));
    chip.style.background = c;
    if (!fromHex) hexIn.value = c;
    hexIn.classList.remove("bad");
    for (const b of presets.children) b.setAttribute("aria-pressed", String(b.dataset.hex === c));
    applyAccent(c); // vista previa en vivo
  };
  function setHex(c, fromHex = false) {
    const n = normHex(c); if (!n) return false;
    [hh, ss, vv] = rgbToHsv(...hexToRgb(n));
    if (vv < .15) vv = .15;
    drawWheel(); paint(fromHex); return true;
  }

  const pick = e => {
    const r = wheel.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    hh = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360;
    ss = Math.min(1, Math.hypot(dx, dy) / (r.width / 2));
    paint();
  };
  wrap.addEventListener("pointerdown", e => { wrap.setPointerCapture(e.pointerId); pick(e); e.preventDefault(); });
  wrap.addEventListener("pointermove", e => { if (wrap.hasPointerCapture(e.pointerId)) pick(e); });
  bright.oninput = () => { vv = bright.value / 100; drawWheel(); paint(); };
  hexIn.oninput = () => { if (!setHex(hexIn.value, true)) hexIn.classList.toggle("bad", hexIn.value.replace("#", "").length >= 6); };
  hexIn.onblur = () => { hexIn.value = hex(); hexIn.classList.remove("bad"); };

  openSheet("Color de la interfaz", [
    el("div", { class: "cw" },
      wrap,
      el("div", { class: "cw-side" },
        el("label", { class: "field" }, "Brillo", bright),
        el("label", { class: "field" }, "Código hexadecimal", el("div", { class: "cw-hexrow" }, chip, hexIn)),
        el("div", { class: "field" }, "Colores rápidos", presets))),
    el("p", { class: "muted small-hint", text: "Toca o arrastra en la rueda. El color se ve en vivo y se usa también en modo oscuro." }),
    el("div", { class: "row end" },
      el("button", { class: "btn ghost small", onclick: () => setHex(DEFAULT_ACCENT) }, "Volver al lila"),
      el("button", { class: "btn small", onclick: async () => { saved = true; closeSheet(); await onSave(hex()); ui.toast("Color guardado"); } }, "Guardar")),
  ], () => { if (!saved) applyAccent(start); });
  drawWheel(); paint();
}
