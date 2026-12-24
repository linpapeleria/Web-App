/* Escanear documentos: fotos de papeles que se enderezan (cuatro esquinas), se limpian
   (filtro documento o blanco y negro) y se guardan como PDF, una foto por hoja. */

const MAX_SRC = 2400;

async function loadShot(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => createImageBitmap(file));
  const k = Math.min(1, MAX_SRC / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.();
  return { src: c, corners: detectCorners(c) };
}

/* busca la hoja: la zona clara más grande, y sus cuatro puntas */
export function detectCorners(src) {
  const def = [[0.03, 0.03], [0.97, 0.03], [0.97, 0.97], [0.03, 0.97]];
  const S = 220, k = S / Math.max(src.width, src.height);
  const w = Math.max(8, Math.round(src.width * k)), h = Math.max(8, Math.round(src.height * k));
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(src, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data, L = new Uint8Array(w * h), hist = new Array(256).fill(0);
  for (let i = 0; i < w * h; i++) {
    const r = d[i * 4], gg = d[i * 4 + 1], b = d[i * 4 + 2];
    const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
    // el papel es claro y casi sin color
    const v = Math.max(0, Math.round((r * 0.3 + gg * 0.59 + b * 0.11) - (mx - mn) * 0.6));
    L[i] = v; hist[v]++;
  }
  // umbral de Otsu
  let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sb = 0, wb = 0, best = 0, t = 128;
  for (let i = 0; i < 256; i++) {
    wb += hist[i]; if (!wb) continue; const wf = w * h - wb; if (!wf) break;
    sb += i * hist[i]; const mb = sb / wb, mf = (sum - sb) / wf, between = wb * wf * (mb - mf) ** 2;
    if (between > best) { best = between; t = i; }
  }
  const seen = new Uint8Array(w * h); let bestComp = null;
  const stack = new Int32Array(w * h);
  for (let s0 = 0; s0 < w * h; s0++) {
    if (seen[s0] || L[s0] <= t) continue;
    let sp = 0, n = 0; stack[sp++] = s0; seen[s0] = 1;
    let tl = [1e9, 0, 0], br = [-1e9, 0, 0], tr = [-1e9, 0, 0], bl = [1e9, 0, 0];
    while (sp) {
      const p = stack[--sp], x = p % w, y = (p / w) | 0; n++;
      if (x + y < tl[0]) tl = [x + y, x, y]; if (x + y > br[0]) br = [x + y, x, y];
      if (x - y > tr[0]) tr = [x - y, x, y]; if (x - y < bl[0]) bl = [x - y, x, y];
      for (const q of [p - 1, p + 1, p - w, p + w]) {
        if (q < 0 || q >= w * h || seen[q] || L[q] <= t) continue;
        if ((q === p - 1 && x === 0) || (q === p + 1 && x === w - 1)) continue;
        seen[q] = 1; stack[sp++] = q;
      }
    }
    if (!bestComp || n > bestComp.n) bestComp = { n, tl, tr, br, bl };
  }
  if (!bestComp) return def;
  const r = bestComp.n / (w * h);
  if (r < 0.15 || r > 0.97) return def;
  const nrm = p => [Math.min(1, Math.max(0, p[1] / (w - 1))), Math.min(1, Math.max(0, p[2] / (h - 1)))];
  const q = [nrm(bestComp.tl), nrm(bestComp.tr), nrm(bestComp.br), nrm(bestComp.bl)];
  // un poquito hacia adentro, para que no quede un filo de la mesa en el borde
  const cx = q.reduce((s, p) => s + p[0], 0) / 4, cy = q.reduce((s, p) => s + p[1], 0) / 4;
  return q.map(([x, y]) => [x + (cx - x) * 0.015, y + (cy - y) * 0.015]);
}

/* endereza la hoja: lleva el cuadrilátero de las esquinas a un rectángulo */
export function warp(src, corners, maxOut = 2200) {
  const W = src.width, H = src.height;
  const P = corners.map(([x, y]) => [x * W, y * H]);
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  let ow = Math.max(dist(P[0], P[1]), dist(P[3], P[2])), oh = Math.max(dist(P[0], P[3]), dist(P[1], P[2]));
  const k = Math.min(1, maxOut / Math.max(ow, oh)); ow = Math.max(1, Math.round(ow * k)); oh = Math.max(1, Math.round(oh * k));
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = P;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  let g = 0, h = 0;
  if (Math.abs(dx3) > 1e-6 || Math.abs(dy3) > 1e-6) {
    const det = dx1 * dy2 - dx2 * dy1 || 1e-9;
    g = (dx3 * dy2 - dx2 * dy3) / det; h = (dx1 * dy3 - dx3 * dy1) / det;
  }
  const a = x1 - x0 + g * x1, b = x3 - x0 + h * x3, c = x0, d = y1 - y0 + g * y1, e = y3 - y0 + h * y3, f = y0;
  const sd = src.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, W, H).data;
  const out = document.createElement("canvas"); out.width = ow; out.height = oh;
  const og = out.getContext("2d"), id = og.createImageData(ow, oh), od = id.data;
  for (let y = 0; y < oh; y++) {
    const v = (y + 0.5) / oh;
    for (let x = 0; x < ow; x++) {
      const u = (x + 0.5) / ow, z = g * u + h * v + 1;
      let sx = (a * u + b * v + c) / z - 0.5, sy = (d * u + e * v + f) / z - 0.5;
      sx = Math.max(0, Math.min(W - 1.001, sx)); sy = Math.max(0, Math.min(H - 1.001, sy));
      const ix = sx | 0, iy = sy | 0, fx = sx - ix, fy = sy - iy;
      const i00 = (iy * W + ix) * 4, i10 = i00 + 4, i01 = i00 + W * 4, i11 = i01 + 4, o = (y * ow + x) * 4;
      for (let ch = 0; ch < 3; ch++) {
        const top = sd[i00 + ch] + (sd[i10 + ch] - sd[i00 + ch]) * fx, bot = sd[i01 + ch] + (sd[i11 + ch] - sd[i01 + ch]) * fx;
        od[o + ch] = top + (bot - top) * fy;
      }
      od[o + 3] = 255;
    }
  }
  og.putImageData(id, 0, 0);
  return out;
}

/* filtros: "doc" deja el fondo blanco parejo (saca sombras), "bn" lo pasa a blanco y negro */
export function applyFilter(cv, kind) {
  if (kind === "orig") return cv;
  const W = cv.width, H = cv.height, g = cv.getContext("2d", { willReadFrequently: true });
  // fondo: la hoja muy achicada y vuelta a agrandar (la letra desaparece, queda la luz)
  const sw = Math.max(4, Math.round(W / 28)), sh = Math.max(4, Math.round(H / 28));
  const sm = document.createElement("canvas"); sm.width = sw; sm.height = sh;
  const smg = sm.getContext("2d"); smg.imageSmoothingQuality = "high"; smg.drawImage(cv, 0, 0, sw, sh);
  // se queda con lo más claro de cada zona, para que la letra no oscurezca el fondo
  const sdat = smg.getImageData(0, 0, sw, sh), s = sdat.data, cp = new Uint8ClampedArray(s);
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) for (let ch = 0; ch < 3; ch++) {
    let m = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const xx = Math.min(sw - 1, Math.max(0, x + i)), yy = Math.min(sh - 1, Math.max(0, y + j));
      m = Math.max(m, cp[(yy * sw + xx) * 4 + ch]);
    }
    s[(y * sw + x) * 4 + ch] = m;
  }
  smg.putImageData(sdat, 0, 0);
  const bg = document.createElement("canvas"); bg.width = W; bg.height = H;
  const bgg = bg.getContext("2d", { willReadFrequently: true }); bgg.imageSmoothingQuality = "high"; bgg.drawImage(sm, 0, 0, W, H);
  const bd = bgg.getImageData(0, 0, W, H).data, id = g.getImageData(0, 0, W, H), d = id.data;
  for (let i = 0; i < d.length; i += 4) {
    let r = Math.min(255, d[i] / Math.max(24, bd[i]) * 255), gg = Math.min(255, d[i + 1] / Math.max(24, bd[i + 1]) * 255), b = Math.min(255, d[i + 2] / Math.max(24, bd[i + 2]) * 255);
    if (kind === "bn") {
      const l = r * 0.3 + gg * 0.59 + b * 0.11, v = Math.max(0, Math.min(255, (l - 110) * 255 / 95));
      r = gg = b = v;
    } else {
      // más contraste: lo casi blanco pasa a blanco y la letra se oscurece
      const lv = x => Math.max(0, Math.min(255, (x - 40) * 255 / (235 - 40)));
      r = lv(r); gg = lv(gg); b = lv(b);
    }
    d[i] = r; d[i + 1] = gg; d[i + 2] = b;
  }
  g.putImageData(id, 0, 0);
  return cv;
}

const rotateCanvas = src => {
  const c = document.createElement("canvas"); c.width = src.height; c.height = src.width;
  const g = c.getContext("2d"); g.translate(c.width, 0); g.rotate(Math.PI / 2); g.drawImage(src, 0, 0); return c;
};

/* pantalla para mover las cuatro esquinas */
function cornerEditor(shot, el) {
  return new Promise(resolve => {
    let corners = shot.corners.map(p => p.slice());
    const ov = el("div", { class: "scan-edit" });
    const stage = el("div", { class: "scan-stage" });
    const cv = el("canvas", { class: "scan-cv" });
    const handles = [0, 1, 2, 3].map(i => el("div", { class: "scan-h", "data-i": String(i) }));
    stage.append(cv, ...handles);
    const bar = el("div", { class: "scan-bar" },
      el("button", { class: "btn ghost small", onclick: () => { shot.src = rotateCanvas(shot.src); corners = corners.map(([x, y]) => [1 - y, x]); corners = [corners[3], corners[0], corners[1], corners[2]]; layout(); } }, "Girar"),
      el("button", { class: "btn ghost small", onclick: () => { corners = [[0, 0], [1, 0], [1, 1], [0, 1]]; layout(); } }, "Toda la foto"),
      el("button", { class: "btn ghost small", onclick: () => { corners = detectCorners(shot.src); layout(); } }, "Buscar la hoja"),
      el("button", { class: "btn small", onclick: () => { shot.corners = corners; ov.remove(); resolve(true); } }, "Listo"));
    ov.append(el("p", { class: "scan-tip", text: "Lleva cada punto a una esquina de la hoja" }), stage, bar);
    document.body.append(ov);
    let box = null;
    function layout() {
      const r = stage.getBoundingClientRect(), s = shot.src, k = Math.min(r.width / s.width, r.height / s.height);
      const w = s.width * k, h = s.height * k, l = (r.width - w) / 2, t = (r.height - h) / 2;
      box = { l, t, w, h };
      Object.assign(cv.style, { left: l + "px", top: t + "px", width: w + "px", height: h + "px" });
      const dpr = Math.min(2, devicePixelRatio || 1);
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      draw();
    }
    function draw() {
      const g = cv.getContext("2d"), W = cv.width, H = cv.height;
      g.drawImage(shot.src, 0, 0, W, H);
      g.fillStyle = "rgba(20,10,30,.35)"; g.beginPath(); g.rect(0, 0, W, H);
      corners.forEach(([x, y], i) => i ? g.lineTo(x * W, y * H) : g.moveTo(x * W, y * H)); g.closePath(); g.fill("evenodd");
      g.strokeStyle = "#9A72B5"; g.lineWidth = 3 * (W / box.w); g.beginPath();
      corners.forEach(([x, y], i) => i ? g.lineTo(x * W, y * H) : g.moveTo(x * W, y * H)); g.closePath(); g.stroke();
      handles.forEach((hd, i) => { hd.style.left = box.l + corners[i][0] * box.w + "px"; hd.style.top = box.t + corners[i][1] * box.h + "px"; });
    }
    handles.forEach((hd, i) => {
      hd.addEventListener("pointerdown", e => {
        e.preventDefault(); hd.setPointerCapture(e.pointerId);
        const sr = stage.getBoundingClientRect();
        const mv = ev => {
          corners[i] = [Math.min(1, Math.max(0, (ev.clientX - sr.left - box.l) / box.w)), Math.min(1, Math.max(0, (ev.clientY - sr.top - box.t) / box.h))];
          draw();
        };
        const up = () => { hd.removeEventListener("pointermove", mv); hd.removeEventListener("pointerup", up); hd.removeEventListener("pointercancel", up); };
        hd.addEventListener("pointermove", mv); hd.addEventListener("pointerup", up); hd.addEventListener("pointercancel", up);
      });
    });
    requestAnimationFrame(layout);
  });
}

function pickFiles(camera) {
  return new Promise(res => {
    const i = document.createElement("input"); i.type = "file"; i.accept = "image/*";
    if (camera) i.capture = "environment"; else i.multiple = true;
    i.addEventListener("change", () => res([...(i.files || [])]), { once: true });
    i.addEventListener("cancel", () => res([]), { once: true });
    i.click();
  });
}

/* en la compu el input con capture abre el explorador, así que la cámara se abre en la página */
const isPhone = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && matchMedia("(pointer: coarse)").matches);

function camOverlay(el, ...kids) {
  const wrap = el("div", { class: "cam-wrap", role: "dialog", "aria-modal": "true" }, el("div", { class: "cam-box" }, ...kids));
  document.body.append(wrap);
  return wrap;
}

/* res: { files } con las fotos, { files: [] } si se cancela, o { err: "nocam" | "denied" | "other" } */
async function webcam(el) {
  const md = navigator.mediaDevices;
  if (!md?.getUserMedia) return { err: "nocam" };
  try {
    const devs = await md.enumerateDevices();
    if (devs.length && !devs.some(d => d.kind === "videoinput")) return { err: "nocam" };
  } catch {}
  let stream;
  try { stream = await md.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false }); }
  catch (e) {
    const n = e?.name || "";
    if (n === "NotFoundError" || n === "OverconstrainedError" || n === "DevicesNotFoundError") return { err: "nocam" };
    if (n === "NotAllowedError" || n === "SecurityError" || n === "PermissionDeniedError") return { err: "denied" };
    return { err: "other" };
  }
  return new Promise(res => {
    const files = [];
    const video = el("video", { class: "cam-video", autoplay: "", playsinline: "", muted: "" });
    video.muted = true; video.srcObject = stream;
    const count = el("span", { class: "cam-count", hidden: true });
    const end = () => { stream.getTracks().forEach(t => t.stop()); wrap.remove(); removeEventListener("keydown", key); res({ files }); };
    const snap = async () => {
      const w = video.videoWidth, h = video.videoHeight; if (!w || !h) return;
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      c.getContext("2d").drawImage(video, 0, 0, w, h);
      const blob = await new Promise(r => c.toBlob(r, "image/jpeg", 0.92));
      files.push(new File([blob], `foto-${files.length + 1}.jpg`, { type: "image/jpeg" }));
      count.hidden = false; count.textContent = files.length === 1 ? "1 foto" : `${files.length} fotos`;
      wrap.classList.add("flash"); setTimeout(() => wrap.classList.remove("flash"), 150);
    };
    const key = e => { if (e.key === "Escape") end(); else if (e.key === " " || e.key === "Enter") { e.preventDefault(); snap(); } };
    addEventListener("keydown", key);
    const wrap = camOverlay(el, video,
      el("div", { class: "cam-bar" },
        el("button", { class: "btn ghost small", onclick: () => { files.length = 0; end(); } }, "Cancelar"),
        el("button", { class: "cam-shot", "aria-label": "Sacar foto", onclick: snap }),
        el("div", { class: "cam-done" }, count, el("button", { class: "btn small", onclick: end }, "Listo"))));
  });
}

function noCamCard(el, kind, pick) {
  const msg = kind === "denied"
    ? "No tengo permiso para usar la cámara. Actívalo desde el candado de la barra de direcciones, o sube imágenes desde el explorador."
    : kind === "nocam"
      ? "No encontramos una cámara en este dispositivo. Puedes subir imágenes desde el explorador."
      : "No se pudo abrir la cámara. Puedes subir imágenes desde el explorador.";
  const wrap = camOverlay(el,
    el("p", { class: "cam-err", text: msg }),
    el("div", { class: "row end" },
      el("button", { class: "btn ghost small", onclick: () => wrap.remove() }, "Cerrar"),
      el("button", { class: "btn small", onclick: () => { wrap.remove(); pick(); } }, "Elegir imágenes")));
  wrap.classList.add("cam-msg");
}

/* ui: { el, openSheet, closeSheet, toast, busy, pageOp, save(bytes, name), download(bytes, name) } */
export function scanSheet(ui, start = null) {
  const { el } = ui;
  const shots = [];
  let filter = "doc", size = "a4";
  const today = new Date();
  const name = el("input", { type: "text", value: `Escaneo ${today.getDate()}-${today.getMonth() + 1}-${today.getFullYear()}`, maxlength: "80" });
  const list = el("div", { class: "scan-list" });
  const chipsOf = (opts, get, set) => {
    const box = el("div", { class: "chips" });
    const paint = () => box.querySelectorAll(".chip").forEach(c => c.setAttribute("aria-pressed", String(c.dataset.k === get())));
    for (const [k, t] of opts) box.append(el("button", { class: "chip", "data-k": k, text: t, onclick: () => { set(k); paint(); renderList(); } }));
    paint(); return box;
  };
  const thumb = shot => {
    const c = warp(shot.src, shot.corners, 260);
    return applyFilter(c, filter);
  };
  function renderList() {
    list.replaceChildren(...shots.map((s, i) => {
      const t = thumb(s); t.className = "scan-thumb";
      return el("div", { class: "scan-item" },
        el("button", { class: "scan-open", "aria-label": `Ajustar la foto ${i + 1}`, onclick: async () => { await cornerEditor(s, el); renderList(); } }, t),
        el("span", { class: "scan-n", text: String(i + 1) }),
        el("div", { class: "scan-act" },
          i > 0 ? el("button", { class: "x", "aria-label": "Antes", onclick: () => { shots.splice(i - 1, 0, shots.splice(i, 1)[0]); renderList(); } }, "‹") : null,
          i < shots.length - 1 ? el("button", { class: "x", "aria-label": "Después", onclick: () => { shots.splice(i + 1, 0, shots.splice(i, 1)[0]); renderList(); } }, "›") : null,
          el("button", { class: "x", "aria-label": "Quitar", onclick: () => { shots.splice(i, 1); renderList(); } }, "✕")));
    }));
    actions.hidden = !shots.length;
    hint.hidden = !shots.length;
  }
  async function add(camera) {
    let fs;
    if (camera && !isPhone()) {
      const r = await webcam(el);
      if (r.err) { noCamCard(el, r.err, () => add(false)); return; }
      fs = r.files;
    } else fs = await pickFiles(camera);
    if (!fs.length) return;
    ui.busy(true, "Buscando la hoja…");
    try {
      for (const f of fs) {
        const s = await loadShot(f); shots.push(s);
        // con una sola foto se ajustan las esquinas enseguida, como en las apps de escanear
        if (fs.length === 1) { ui.busy(false); await cornerEditor(s, el); }
      }
    } catch (e) { ui.toast("No pude leer la foto: " + e.message, 4000); }
    ui.busy(false); renderList();
  }
  async function build() {
    if (!shots.length) return null;
    ui.busy(true, "Armando el PDF…");
    try {
      const jpegs = [];
      for (const s of shots) {
        const c = applyFilter(warp(s.src, s.corners), filter);
        jpegs.push(new Uint8Array(await (await new Promise(r => c.toBlob(r, "image/jpeg", 0.82))).arrayBuffer()));
      }
      const res = await ui.pageOp("imagesToPdf", jpegs, size);
      return res.bytes;
    } catch (e) { ui.busy(false); ui.toast("No se pudo armar el PDF: " + e.message, 4000); return null; }
  }
  const hint = el("p", { class: "muted small-hint", text: "Toca una foto para ajustar las esquinas", hidden: true });
  const actions = el("div", { class: "row end", hidden: true },
    el("button", { class: "btn ghost small", onclick: async () => { const b = await build(); ui.busy(false); if (b) ui.download(b, name.value.trim() || "Escaneo"); } }, "Descargar PDF"),
    el("button", { class: "btn small", onclick: async () => { const b = await build(); ui.busy(false); if (b) { ui.closeSheet(); ui.save(b, name.value.trim() || "Escaneo"); } } }, "Guardar en el Cuaderno"));
  ui.openSheet("Escanear", [
    el("div", { class: "row" },
      el("button", { class: "btn small", onclick: () => add(true) }, "Sacar foto"),
      el("button", { class: "btn ghost small", onclick: () => add(false) }, "Elegir fotos")),
    list, hint,
    el("div", { class: "field" }, "Filtro", chipsOf([["doc", "Documento"], ["bn", "Blanco y negro"], ["orig", "Original"]], () => filter, v => { filter = v; })),
    el("div", { class: "field" }, "Hoja", chipsOf([["a4", "A4"], ["foto", "Como la foto"]], () => size, v => { size = v; })),
    el("label", { class: "field" }, "Nombre", name),
    actions,
  ]);
  if (start) add(start === "camera");
}
