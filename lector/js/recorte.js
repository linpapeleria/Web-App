// Recortar stickers de una foto, sin IA: se rodea con el dedo lo que se quiere, o se quita un fondo liso
// tocándolo (todo lo del mismo color que esté pegado). Se guarda en "Mis stickers" y se pega en la hoja.
// ctx: { el, toast, store, addImage(file), icon }

const MAX = 1400;

export async function cutoutSticker(ctx, file) {
  const { el, toast, store } = ctx;
  if (!file) return;
  let bmp;
  try { bmp = await createImageBitmap(file); } catch { toast("No pude abrir esa imagen"); return; }
  const k = Math.min(1, MAX / Math.max(bmp.width, bmp.height));
  // la imagen de trabajo: la foto con transparencia (lo que se quita queda transparente)
  const work = document.createElement("canvas");
  work.width = Math.round(bmp.width * k); work.height = Math.round(bmp.height * k);
  const wg = work.getContext("2d", { willReadFrequently: true });
  wg.drawImage(bmp, 0, 0, work.width, work.height); bmp.close?.();
  const history = [wg.getImageData(0, 0, work.width, work.height)];
  const snap = () => { history.push(wg.getImageData(0, 0, work.width, work.height)); if (history.length > 15) history.shift(); };

  let mode = "rodear", tol = 40, outline = true, path = null;
  const view = el("canvas", { class: "co-view" });
  const vg = view.getContext("2d");
  const stage = el("div", { class: "co-stage" }, view);
  const fit = () => {
    const r = stage.getBoundingClientRect();
    const s = Math.min((r.width - 16) / work.width, (r.height - 16) / work.height);
    view.style.width = Math.round(work.width * s) + "px"; view.style.height = Math.round(work.height * s) + "px";
    view.width = work.width; view.height = work.height;
    paint();
  };
  const paint = () => {
    vg.clearRect(0, 0, view.width, view.height);
    vg.drawImage(work, 0, 0);
    if (path && path.length > 1) {
      vg.save();
      vg.fillStyle = "rgba(47,42,54,.45)";
      vg.beginPath(); vg.rect(0, 0, view.width, view.height);
      vg.moveTo(path[0][0], path[0][1]); for (const [x, y] of path) vg.lineTo(x, y); vg.closePath();
      vg.fill("evenodd");
      vg.setLineDash([12, 8]); vg.lineWidth = Math.max(3, view.width / 260); vg.strokeStyle = "#fff";
      vg.beginPath(); vg.moveTo(path[0][0], path[0][1]); for (const [x, y] of path) vg.lineTo(x, y); vg.closePath(); vg.stroke();
      vg.restore();
    }
  };
  const toImg = e => { const r = view.getBoundingClientRect(); return [(e.clientX - r.left) * view.width / r.width, (e.clientY - r.top) * view.height / r.height]; };

  view.addEventListener("pointerdown", e => {
    e.preventDefault(); view.setPointerCapture(e.pointerId);
    if (mode === "fondo") { removeBackground(...toImg(e)); return; }
    path = [toImg(e)]; paint();
  });
  view.addEventListener("pointermove", e => { if (mode !== "rodear" || !path || !view.hasPointerCapture(e.pointerId)) return; path.push(toImg(e)); paint(); });
  view.addEventListener("pointerup", () => {
    if (mode !== "rodear" || !path) return;
    if (path.length < 8) { path = null; paint(); return; }
    // lo de afuera del dibujo queda transparente
    snap();
    wg.save(); wg.globalCompositeOperation = "destination-in";
    wg.beginPath(); wg.moveTo(path[0][0], path[0][1]); for (const [x, y] of path) wg.lineTo(x, y); wg.closePath(); wg.fill();
    wg.restore();
    path = null; paint();
  });

  // quitar un fondo liso: se borra lo del mismo color que esté conectado al punto tocado
  function removeBackground(x, y) {
    x = Math.floor(x); y = Math.floor(y);
    const W = work.width, H = work.height;
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    snap();
    const img = wg.getImageData(0, 0, W, H), d = img.data;
    const i0 = (y * W + x) * 4, r0 = d[i0], g0 = d[i0 + 1], b0 = d[i0 + 2];
    if (d[i0 + 3] === 0) { history.pop(); return; }
    const t2 = tol * tol * 3, seen = new Uint8Array(W * H), stack = [y * W + x];
    while (stack.length) {
      const p = stack.pop(); if (seen[p]) continue; seen[p] = 1;
      const i = p * 4;
      if (d[i + 3] === 0) continue;
      const dr = d[i] - r0, dg = d[i + 1] - g0, db = d[i + 2] - b0;
      if (dr * dr + dg * dg + db * db > t2) continue;
      d[i + 3] = 0;
      const px = p % W;
      if (px > 0) stack.push(p - 1); if (px < W - 1) stack.push(p + 1);
      if (p >= W) stack.push(p - W); if (p < W * (H - 1)) stack.push(p + W);
    }
    wg.putImageData(img, 0, 0); paint();
  }

  const tolRange = el("input", { type: "range", min: "8", max: "110", value: String(tol), "aria-label": "Cuánto se parece el color" });
  tolRange.oninput = () => { tol = +tolRange.value; };
  const tolRow = el("label", { class: "size-row co-tol", hidden: true }, "Parecido", tolRange);
  const hint = el("p", { class: "co-hint" });
  const modes = el("div", { class: "seg" }, ...[["rodear", "Rodear con el dedo"], ["fondo", "Quitar fondo liso"]].map(([k, t]) =>
    el("button", { "data-k": k, text: t, "aria-pressed": String(k === mode), onclick: () => { mode = k; path = null; mark(); paint(); } })));
  const mark = () => {
    modes.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.k === mode)));
    tolRow.hidden = mode !== "fondo";
    hint.textContent = mode === "rodear" ? "Rodea con el dedo lo que quieres dejar." : "Toca el fondo para quitarlo. Puedes tocar varias veces.";
  };
  const outlineChk = el("input", { type: "checkbox" }); outlineChk.checked = outline;
  outlineChk.onchange = () => { outline = outlineChk.checked; };
  const tool = (icon, label, fn) => el("button", { class: "co-tool", "aria-label": label, onclick: fn }, ctx.icon(icon), el("span", { text: label }));
  const undo = () => { if (history.length > 1) { history.pop(); wg.putImageData(history[history.length - 1], 0, 0); } else wg.putImageData(history[0], 0, 0); paint(); };
  const rotate = () => {
    snap();
    const c = document.createElement("canvas"); c.width = work.height; c.height = work.width;
    const g = c.getContext("2d"); g.translate(c.width, 0); g.rotate(Math.PI / 2); g.drawImage(work, 0, 0);
    work.width = c.width; work.height = c.height; wg.drawImage(c, 0, 0); history.length = 0; history.push(wg.getImageData(0, 0, work.width, work.height)); fit();
  };
  const mirror = () => {
    snap();
    const c = document.createElement("canvas"); c.width = work.width; c.height = work.height;
    const g = c.getContext("2d"); g.translate(c.width, 0); g.scale(-1, 1); g.drawImage(work, 0, 0);
    wg.clearRect(0, 0, work.width, work.height); wg.drawImage(c, 0, 0); paint();
  };

  const close = () => { ov.remove(); removeEventListener("resize", fit); };
  const save = async () => {
    const out = finish(work, outline);
    if (!out) { toast("No quedó nada: rodea lo que quieres dejar"); return; }
    close();
    const blob = await new Promise(r => out.toBlob(r, "image/png"));
    // a "Mis stickers", para usarlo cuando quieras
    try {
      const small = shrink(out, 512).toDataURL("image/png");
      const mine = await store.getPref("stickers", []), names = await store.getPref("stickerNames", []);
      while (names.length < mine.length) names.push("");
      mine.unshift(small); names.unshift("recorte");
      await store.setPref("stickers", mine.slice(0, 60)); await store.setPref("stickerNames", names.slice(0, 60));
    } catch {}
    await ctx.addImage(new File([blob], "sticker.png", { type: "image/png" }));
    toast("Listo. También quedó guardado en tus stickers", 3500);
  };

  const ov = el("div", { class: "co-overlay", role: "dialog", "aria-label": "Recortar sticker" },
    el("div", { class: "co-top" },
      el("button", { class: "icon-btn", "aria-label": "Cerrar", onclick: close }, ctx.icon("i-close")),
      el("h2", { text: "Recortar sticker" }),
      el("button", { class: "btn small", onclick: save }, "Guardar")),
    modes, hint, tolRow, stage,
    el("div", { class: "co-bottom" },
      tool("i-undo", "Deshacer", undo), tool("i-redo", "Girar", rotate), tool("i-swap", "Espejo", mirror),
      el("label", { class: "check-row co-outline" }, outlineChk, el("span", { text: "Borde blanco" }))));
  document.body.append(ov);
  mark();
  requestAnimationFrame(fit);
  addEventListener("resize", fit);
}

/* recorta a lo que quedó y le pone un borde blanco de sticker */
function finish(work, outline) {
  const W = work.width, H = work.height, d = work.getContext("2d").getImageData(0, 0, W, H).data;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return null;
  const pad = outline ? Math.max(6, Math.round(Math.max(x1 - x0, y1 - y0) * 0.035)) : 0;
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  const out = document.createElement("canvas"); out.width = w + pad * 2; out.height = h + pad * 2;
  const g = out.getContext("2d");
  if (outline) {
    // la silueta en blanco, corrida en varias direcciones, hace el borde
    const sil = document.createElement("canvas"); sil.width = w; sil.height = h;
    const sg = sil.getContext("2d"); sg.drawImage(work, x0, y0, w, h, 0, 0, w, h);
    sg.globalCompositeOperation = "source-in"; sg.fillStyle = "#fff"; sg.fillRect(0, 0, w, h);
    for (let a = 0; a < 24; a++) { const t = a / 24 * Math.PI * 2; g.drawImage(sil, pad + Math.cos(t) * pad, pad + Math.sin(t) * pad); }
  }
  g.drawImage(work, x0, y0, w, h, pad, pad, w, h);
  return out;
}
function shrink(c, max) {
  const s = Math.min(1, max / Math.max(c.width, c.height));
  if (s === 1) return c;
  const o = document.createElement("canvas"); o.width = Math.round(c.width * s); o.height = Math.round(c.height * s);
  o.getContext("2d").drawImage(c, 0, 0, o.width, o.height); return o;
}
