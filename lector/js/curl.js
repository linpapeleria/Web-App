/* Hoja que se curva desde la esquina, como en un libro (vista página por página).
   La parte doblada es un reflejo exacto de la hoja sobre la línea del doblez, así que
   la imagen nunca se estira ni se deforma: solo se dobla. */

// recorta el rectángulo de la hoja con un semiplano (Sutherland–Hodgman con una sola recta)
function clipRect(W, H, M, n, keepPositive) {
  const pts = [[0, 0], [W, 0], [W, H], [0, H]];
  const side = p => ((p[0] - M[0]) * n[0] + (p[1] - M[1]) * n[1]) * (keepPositive ? 1 : -1);
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], sa = side(a), sb = side(b);
    if (sa >= 0) out.push(a);
    if ((sa >= 0) !== (sb >= 0)) {
      const t = sa / (sa - sb);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}
const poly = pts => pts.length < 3 ? "polygon(0 0,0 0,0 0)" : "polygon(" + pts.map(p => `${p[0].toFixed(1)}px ${p[1].toFixed(1)}px`).join(",") + ")";
const mk = (cls, parent) => { const d = document.createElement("div"); d.className = cls; parent?.append(d); return d; };

/* front: copia de la hoja que se dobla; under: copia de la hoja de abajo (o null si abajo
   ya está la hoja real); rect: dónde está la hoja en pantalla; corner: "top" o "bottom" */
/* spread: revista a doble página. rect es la hoja derecha; la parte doblada pasa por encima
   de la izquierda y, al terminar, es la nueva hoja izquierda (backPage: su contenido).
   underLeft: lo que queda debajo en la mitad izquierda. */
export function makeCurl({ front, under, rect, corner = "bottom", host = document.body, bounds = null,
  spread = false, backPage = null, underLeft = null, curve = false, arc = false }) {
  const W = rect.width, H = rect.height;
  const root = mk("curl" + (spread ? " curl-spread" : ""));
  // la parte doblada puede asomar por arriba o por abajo de la hoja, pero no tapa las barras
  const top = bounds ? Math.min(rect.top, bounds.top) : rect.top - H;
  const bottom = bounds ? Math.max(rect.bottom, bounds.bottom) : rect.bottom + H;
  const left0 = spread ? rect.left - W : rect.left;
  Object.assign(root.style, { left: left0 + "px", top: top + "px", width: (spread ? 2 * W : W) + "px", height: bottom - top + "px" });
  const box = mk("curl-box", root);
  box.style.height = H + "px"; box.style.top = rect.top - top + "px";
  if (spread) { box.style.left = W + "px"; box.style.width = W + "px"; }
  // la copia lleva los mismos ajustes que el visor (casillas ocultas, modo noche, papel cálido,
  // letra al tipear): sin ellos, en la hoja que se dobla se veían los campos y las casillas
  const viewer = document.getElementById("viewer");
  const pv = el => {
    const w = mk("pdfViewer curl-pv");
    for (const k of ["campos-ocultos", "noche", "calido", "letra-propia"]) if (viewer?.classList.contains(k)) w.classList.add(k);
    for (const v of ["--type-font", "--type-weight"]) { const x = viewer?.style.getPropertyValue(v); if (x) w.style.setProperty(v, x); }
    w.append(el); return w;
  };
  if (underLeft) { const u = mk("curl-under curl-under-left", box); u.style.left = -W + "px"; u.append(pv(underLeft)); }
  if (under) { const u = mk("curl-under", box); u.append(pv(under)); }
  const fr = mk("curl-front", box); fr.append(pv(front));
  const castBox = mk("curl-castbox", box);
  const cast = mk("curl-cast", castBox);
  const flap = mk("curl-flap", box);
  const back = mk("curl-back", flap);
  // el dorso sin hoja de atrás es papel del mismo color que la hoja (si se eligió un color, no queda blanco)
  const paper = paperColorOf(front);
  if (paper && !backPage) back.style.background = paper;
  if (backPage) {
    // el dorso es la hoja siguiente: se espeja de antemano para que, doblada, se lea derecha
    const bp = mk("curl-backpage", back); bp.append(pv(backPage));
  }
  const fshade = mk("curl-fshade", back);
  host.append(root);
  if (curve) return makeCylinder({ root, box, fr, flap, castBox, front, backPage, W, H, rect, top, spread, corner, arc, paper });

  const C = [W, corner === "top" ? 0 : H];             // esquina que se levanta
  const S1 = [0, C[1]], S2 = [0, H - C[1]];            // lomo: la hoja no se puede "despegar"
  const D = Math.hypot(W, H), L = D * 3;
  let F = C.slice();

  function constrain(p) {
    let [x, y] = p;
    let dx = x - S1[0], dy = y - S1[1], d = Math.hypot(dx, dy);
    if (d > W) { x = S1[0] + dx * W / d; y = S1[1] + dy * W / d; }
    dx = x - S2[0]; dy = y - S2[1]; d = Math.hypot(dx, dy);
    if (d > D) { x = S2[0] + dx * D / d; y = S2[1] + dy * D / d; }
    return [x, y];
  }
  function set(p) {
    F = constrain(p);
    const vx = C[0] - F[0], vy = C[1] - F[1], len = Math.hypot(vx, vy);
    // muy cerca de la esquina ya no se dibuja el doblez: así, al terminar de volver una hoja,
    // no queda un pedacito de la otra hoja asomando en el borde
    if (len < Math.max(0.5, W * 0.1)) {   // sin doblez
      fr.style.clipPath = "none"; fr.style.opacity = "1"; flap.style.display = "none"; cast.style.display = "none"; return;
    }
    const n = [vx / len, vy / len], M = [(C[0] + F[0]) / 2, (C[1] + F[1]) / 2];
    const u = [-n[1], n[0]];
    const rest = clipRect(W, H, M, n, false);
    fr.style.clipPath = poly(rest);
    // lo que queda sin doblar junto al lomo se desvanece cuando ya es una franja finita: si no,
    // al terminar de pasar la hoja se veía un segundo un pedazo de la anterior (la portada) en el borde
    const restW = rest.reduce((mx, q) => Math.max(mx, q[0]), 0);
    fr.style.opacity = Math.max(0, Math.min(1, (restW - W * 0.04) / (W * 0.14))).toFixed(3);
    const folded = clipRect(W, H, M, n, true);
    flap.style.display = cast.style.display = "";
    // reflejo sobre la recta del doblez: no estira la imagen
    const k = 2 * (M[0] * n[0] + M[1] * n[1]);
    const a = 1 - 2 * n[0] * n[0], b = -2 * n[0] * n[1], d = 1 - 2 * n[1] * n[1];
    flap.style.transform = `matrix(${a},${b},${b},${d},${k * n[0]},${k * n[1]})`;
    back.style.clipPath = poly(folded);
    // al terminar de pasar (hacia cualquier lado) el doblez se desvanece antes de llegar al borde,
    // así no queda una franja de la otra hoja pegada al costado
    // solo cuando la hoja vuelve a su lugar: al empezar a levantarla se ve entera, no transparente
    const nearEnd = toC ? Math.min(1, (len - W * 0.1) / (W * 0.15)) : 1;
    if (!spread) flap.style.opacity = (Math.max(0, Math.min(1, (F[0] + W) / (W * 0.6))) * nearEnd).toFixed(3);
    else flap.style.opacity = nearEnd.toFixed(3);
    cast.style.opacity = nearEnd.toFixed(3);
    // sombra en el dorso, junto al doblez
    const wf = Math.max(14, Math.min(len * 0.45, 120));
    Object.assign(fshade.style, { width: L + "px", height: wf + "px",
      transform: `matrix(${u[0]},${u[1]},${n[0]},${n[1]},${M[0] - u[0] * L / 2},${M[1] - u[1] * L / 2})` });
    // sombra que la hoja proyecta sobre la de abajo
    const wc = Math.max(10, Math.min(len * 0.25, 46));
    Object.assign(cast.style, { width: L + "px", height: wc + "px",
      transform: `matrix(${u[0]},${u[1]},${n[0]},${n[1]},${M[0] - u[0] * L / 2},${M[1] - u[1] * L / 2})` });
  }
  let toC = false; // la hoja va camino a su lugar (al terminar de volverla hacia atrás o al soltarla)
  set(F);
  let raf = 0;
  // va hasta "to" por una curva que pasa cerca de "via" (si se da), para que la esquina se levante
  function animate(to, ms, done, via) {
    cancelAnimationFrame(raf);
    toC = Math.hypot(to[0] - C[0], to[1] - C[1]) < 1;
    const P0 = F.slice(), P1 = via || [(P0[0] + to[0]) / 2, (P0[1] + to[1]) / 2], t0 = performance.now();
    const step = now => {
      const t = Math.min(1, (now - t0) / ms), e = t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2, m = 1 - e;
      set([m * m * P0[0] + 2 * m * e * P1[0] + e * e * to[0], m * m * P0[1] + 2 * m * e * P1[1] + e * e * to[1]]);
      if (t < 1) raf = requestAnimationFrame(step); else done?.();
    };
    raf = requestAnimationFrame(step);
  }
  return {
    W, H, C, root,
    get F() { return F; },
    set,
    open: [-W, C[1]],                                  // hoja ya dada vuelta (fuera de la vista)
    animate,
    remove() { cancelAnimationFrame(raf); root.remove(); },
  };
}

/* copia lo que no viaja con cloneNode: lo dibujado en los lienzos y lo escrito en los
   cuadros de texto (sin esto, el texto tipeado desaparecía al doblar la hoja) */
function copyState(from, to) {
  const src = from.querySelectorAll("canvas"), dst = to.querySelectorAll("canvas");
  src.forEach((c, i) => { try { dst[i].getContext("2d").drawImage(c, 0, 0); } catch {} });
  const fi = from.querySelectorAll("input, textarea, select"), ti = to.querySelectorAll("input, textarea, select");
  fi.forEach((f, i) => {
    const t = ti[i]; if (!t) return;
    if (f.type === "checkbox" || f.type === "radio") t.checked = f.checked;
    else { t.value = f.value; if (t.tagName === "TEXTAREA") t.textContent = f.value; else t.setAttribute("value", f.value); }
    t.scrollTop = f.scrollTop;
    t.tabIndex = -1; t.setAttribute("aria-hidden", "true");
  });
}
/* copia de una hoja del visor, con lo que tiene dibujado y escrito */
/* contratapa por dentro, como una tapa de verdad: del color de la contratapa, con el borde donde
   la tela se dobla hacia adentro y la bisagra junto al lomo (a la izquierda) */
export function drawInnerCover(g, w, h, col) {
  const u = Math.min(w, h);
  g.fillStyle = col || "#fff"; g.fillRect(0, 0, w, h);
  if (!col) return;
  // sombra del lomo
  let gr = g.createLinearGradient(0, 0, w * 0.035, 0);
  gr.addColorStop(0, "rgba(0,0,0,.22)"); gr.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = gr; g.fillRect(0, 0, w * 0.035, h);
  // bisagra: una canaleta que baja junto al lomo
  const hx = w * 0.055, hw = w * 0.03;
  gr = g.createLinearGradient(hx - hw / 2, 0, hx + hw / 2, 0);
  gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(0.42, "rgba(0,0,0,.16)"); gr.addColorStop(0.55, "rgba(255,255,255,.10)"); gr.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = gr; g.fillRect(hx - hw / 2, 0, hw, h);
  // borde de la tela doblada hacia adentro
  const t = u * 0.05, lw = Math.max(1, u * 0.004);
  g.lineWidth = lw;
  g.strokeStyle = "rgba(0,0,0,.18)"; g.strokeRect(t, t, w - 2 * t, h - 2 * t);
  g.strokeStyle = "rgba(255,255,255,.12)"; g.strokeRect(t + lw, t + lw, w - 2 * t - 2 * lw, h - 2 * t - 2 * lw);
  // la parte de adentro, apenas más clara
  g.fillStyle = "rgba(255,255,255,.035)"; g.fillRect(t + lw, t + lw, w - 2 * t - 2 * lw, h - 2 * t - 2 * lw);
}
// color promedio de una hoja (para pintar la contratapa por dentro)
/** Color del papel de una hoja: se toma de una esquina del dibujo (donde no hay renglones ni tinta). */
export function paperColorOf(el) {
  const cv = el?.tagName === "CANVAS" ? el : el?.querySelector?.("canvas");
  if (!cv?.width) return null;
  try {
    const c = document.createElement("canvas"); c.width = c.height = 1;
    const g = c.getContext("2d", { willReadFrequently: true });
    const sx = Math.max(1, Math.round(cv.width * 0.012)), sy = Math.max(1, Math.round(cv.height * 0.008));
    g.drawImage(cv, sx, sy, 2, 2, 0, 0, 1, 1);
    const [r, gg, b, a] = g.getImageData(0, 0, 1, 1).data;
    if (a < 200) return null;
    const hx = v => v.toString(16).padStart(2, "0");
    return "#" + hx(r) + hx(gg) + hx(b);
  } catch { return null; }
}
export function avgColor(src) {
  try {
    const c = document.createElement("canvas"); c.width = c.height = 8;
    const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(src, 0, 0, 8, 8);
    const d = g.getImageData(0, 0, 8, 8).data; let r = 0, gg = 0, b = 0;
    for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; }
    const n = d.length / 4, hx = v => Math.round(v / n).toString(16).padStart(2, "0");
    return "#" + hx(r) + hx(gg) + hx(b);
  } catch { return null; }
}

export function snapPage(pageDiv) {
  const snap = pageDiv.cloneNode(true);
  snap._src = pageDiv;
  snap.querySelectorAll("[id]").forEach(x => x.removeAttribute("id"));
  copyState(pageDiv, snap);
  // las medidas de PDF.js (--total-scale-factor y compañía) se heredan del visor: la copia
  // las necesita para que el texto quede del mismo tamaño y sobre los mismos renglones
  // en "Página por página" la hoja siguiente no está dentro del visor (PDF.js la saca), y sin
  // el visor su escala vuelve a 1: el texto salía más grande. Se toman las medidas de una hoja
  // que sí está a la vista y después las propias de la hoja.
  const src = pageDiv.isConnected ? pageDiv : (document.querySelector("#viewer .page") || document.querySelector("#viewer") || pageDiv);
  const cs = getComputedStyle(src);
  for (const name of cs) if (name.startsWith("--")) snap.style.setProperty(name, cs.getPropertyValue(name));
  for (const name of pageDiv.style) if (name.startsWith("--")) snap.style.setProperty(name, pageDiv.style.getPropertyValue(name));
  for (const [k, val] of Object.entries({ position: "absolute", left: "0", top: "0", margin: "0", width: "100%", height: "100%", border: "0" }))
    snap.style.setProperty(k, val, "important");
  return snap;
}

/* ---------- hoja que se curva como un cilindro (como en Google Play Libros) ----------
   La hoja se pasa a un lienzo una sola vez y en cada cuadro se dibuja en franjas finas:
   la parte plana, la parte enrollada (con sombra según el ángulo) y el dorso que vuelve
   plano del otro lado. Arriba y abajo se ve curva porque lo levantado queda más cerca. */
export function rasterize(el, W, H, k) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(W * k)); c.height = Math.max(1, Math.round(H * k));
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
  if (el._white) { drawInnerCover(ctx, c.width, c.height, el._innerCol); return { canvas: c, ready: Promise.resolve() }; } // la contratapa por dentro
  const real = el._src && el._src.isConnected && el._src.getBoundingClientRect().width > 0 ? el._src : el;
  const pr = real.getBoundingClientRect();
  if (!pr.width) return { canvas: c, ready: Promise.resolve() };
  const sx = W / pr.width, sy = H / pr.height;
  const at = r => [(r.left - pr.left) * sx * k, (r.top - pr.top) * sy * k, r.width * sx * k, r.height * sy * k];
  const jobs = [];
  const items = real.querySelectorAll("canvas, svg.draw, .annotationLayer input, .annotationLayer textarea");
  for (const n of items) {
    if (n.closest(".resizers, .editToolbar, .photo-slots, .ruler, .layout-grid")) continue; // las reglas y guías no son parte de la hoja
    const r = n.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue;
    const cs = getComputedStyle(n); if (cs.visibility === "hidden" || cs.display === "none") continue;
    const [x, y, w, h] = at(r);
    if (n.tagName === "CANVAS") { try { ctx.drawImage(n, x, y, w, h); } catch {} continue; }
    if (n.localName === "svg" || n.tagName.toLowerCase().endsWith("svg")) { // PDF.js lo crea como <svg:svg>
      // lo dibujado con el lápiz: se copia con sus estilos y se pinta cuando termina de cargar
      const cl = n.cloneNode(true);
      const a = [n, ...n.querySelectorAll("*")], b = [cl, ...cl.querySelectorAll("*")];
      a.forEach((e, i) => {
        const st = getComputedStyle(e), t = b[i]; if (!t?.style) return;
        for (const pName of ["fill", "fill-opacity", "stroke", "stroke-width", "stroke-opacity", "stroke-linecap", "stroke-linejoin", "opacity", "fill-rule"]) t.style.setProperty(pName, st.getPropertyValue(pName));
      });
      cl.setAttribute("width", r.width); cl.setAttribute("height", r.height);
      cl.style.position = "static"; cl.style.inset = "auto"; cl.style.transform = "none";
      if (!cl.getAttribute("xmlns")) cl.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      const blend = cs.mixBlendMode, op = parseFloat(cs.opacity) || 1;
      const img = new Image();
      jobs.push(new Promise(res => {
        img.onload = () => { ctx.save(); ctx.globalAlpha = op; if (blend === "multiply") ctx.globalCompositeOperation = "multiply"; try { ctx.drawImage(img, x, y, w, h); } catch {} ctx.restore(); res(); };
        img.onerror = res;
      }));
      // PDF.js arma sus dibujos como <svg:svg>: así serializado, lo de adentro quedaba sin el espacio de SVG
      // y la imagen salía vacía (en la lupa y en la hoja que se curva no se veían los trazos)
      let xml = new XMLSerializer().serializeToString(cl);
      xml = xml.replace(/^<svg:svg\b/, "<svg").replace(/<\/svg:svg>$/, "</svg>").replace(/\sxmlns:svg="[^"]*"/, "");
      if (!/^<svg[^>]*\sxmlns="/.test(xml)) xml = xml.replace(/^<svg\b/, '<svg xmlns="http://www.w3.org/2000/svg"');
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(xml);
      continue;
    }
    // lo tipeado en los campos
    const val = n.value; if (!val || n.type === "checkbox" || n.type === "radio") continue;
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    const fs = parseFloat(cs.fontSize) || 12;
    ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${fs * sy * k}px ${cs.fontFamily}`;
    ctx.fillStyle = cs.color; ctx.textBaseline = "alphabetic";
    const pl = (parseFloat(cs.paddingLeft) || 0) * sx * k, pt = (parseFloat(cs.paddingTop) || 0) * sy * k;
    const lh = (parseFloat(cs.lineHeight) || fs * 1.2) * sy * k;
    if (n.tagName === "TEXTAREA") {
      const maxW = w - pl * 2, lines = [];
      for (const par of val.split("\n")) {
        let line = "";
        for (const word of par.split(" ")) {
          const t = line ? line + " " + word : word;
          if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = word; } else line = t;
        }
        lines.push(line);
      }
      lines.forEach((ln, i) => ctx.fillText(ln, x + pl, y + pt + lh * i + (lh + fs * sy * k * 0.7) / 2));
    } else {
      const align = cs.textAlign;
      const tx = align === "center" ? x + w / 2 : align === "right" ? x + w - pl : x + pl;
      ctx.textAlign = align === "center" ? "center" : align === "right" ? "right" : "left";
      ctx.fillText(val, tx, y + h / 2 + fs * sy * k * 0.35);
    }
    ctx.restore();
  }
  return { canvas: c, ready: Promise.all(jobs) };
}

function makeCylinder({ root, box, fr, flap, castBox, front, backPage, W, H, rect, top, spread, corner, arc, paper = null }) {
  const k = Math.min(2, window.devicePixelRatio || 1);
  const cw = root.clientWidth || (spread ? 2 * W : W), ch = root.clientHeight || H;
  const cv = document.createElement("canvas");
  cv.className = "curl-cyl";
  cv.width = Math.round(cw * k); cv.height = Math.round(ch * k);
  Object.assign(cv.style, { position: "absolute", left: "0", top: "0", width: cw + "px", height: ch + "px", zIndex: 5 });
  root.append(cv);
  const ctx = cv.getContext("2d");
  const fA = rasterize(front, W, H, k);
  let backImg;
  if (backPage) backImg = rasterize(backPage, W, H, k);
  else {
    // sin hoja de atrás: papel liso (sin la hoja de adelante transparentada, que se veía como una mancha al levantarla)
    const b = document.createElement("canvas"); b.width = fA.canvas.width; b.height = fA.canvas.height;
    const bc = b.getContext("2d"); bc.fillStyle = paper || "#fbfaf7"; bc.fillRect(0, 0, b.width, b.height);
    backImg = { canvas: b, ready: fA.ready };
  }
  // las copias de la hoja quedan debajo, sin verse: lo que se ve es el lienzo
  fr.style.visibility = "hidden"; flap.style.display = "none"; castBox.style.display = "none";
  const ox = spread ? W : 0, oy = rect.top - top;
  const C = [W, corner === "top" ? 0 : H];
  const open = [-W, C[1]];
  let F = C.slice();
  const FZ = W * 4, R0 = W * 0.21, STEP = 1.5;
  /* hoja que se arquea desde el lomo, como una tapa blanda que se abre: junto al lomo se curva
     y el resto queda derecho, girando. A mitad de camino el arco es más grande; al llegar al
     otro lado vuelve a quedar plana. */
  function drawArc(p) {
    const fs = fA.canvas, bs = backImg.canvas, kx = fs.width / W, kb = bs.width / W;
    const phi = Math.PI * (p < .5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2);
    const Lb = W * 0.42 * Math.sin(phi), kap = Lb > 0.5 ? phi / Lb : 0;
    const pos = sv => {
      if (!kap || sv >= Lb) {
        const xb = kap ? Math.sin(phi) / kap : 0, zb = kap ? (1 - Math.cos(phi)) / kap : 0, r = sv - (kap ? Lb : 0);
        return [xb + r * Math.cos(phi), zb + r * Math.sin(phi), phi];
      }
      const a = kap * sv; return [Math.sin(a) / kap, (1 - Math.cos(a)) / kap, a];
    };
    // sombra de la hoja levantada sobre la de abajo (a la derecha mientras va subiendo)
    const tip = pos(W);
    const lift = Math.sin(phi);
    if (tip[0] > 0 && lift > 0.02) {
      const xr = Math.min(W, Math.max(0, tip[0])), sw = 14 + 50 * lift;
      const g = ctx.createLinearGradient(ox + xr, 0, ox + xr + sw, 0);
      g.addColorStop(0, `rgba(0,0,0,${(0.28 * lift).toFixed(3)})`); g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g; ctx.fillRect(ox + xr, oy, Math.min(sw, W - xr), H);
    }
    if (tip[0] < 0 && spread && lift > 0.02) {
      const xl = Math.max(-W, tip[0]), sw = 14 + 50 * lift;
      const g = ctx.createLinearGradient(ox + xl - sw, 0, ox + xl, 0);
      g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, `rgba(0,0,0,${(0.24 * lift).toFixed(3)})`);
      ctx.fillStyle = g; ctx.fillRect(ox + xl - sw, oy, sw, H);
    }
    // franjas desde el lomo hacia afuera: las más lejanas del lomo quedan más arriba, se pintan después
    let prev = pos(0);
    for (let sv = 0; sv < W; sv += STEP) {
      const s2 = Math.min(W, sv + STEP), nx = pos(s2);
      const zm = (prev[1] + nx[1]) / 2, am = (prev[2] + nx[2]) / 2, sc = FZ / (FZ - zm);
      const x1 = prev[0] * sc, x2 = nx[0] * sc, dx = Math.min(x1, x2), dw = Math.abs(x2 - x1) + 0.7;
      const hh = H * sc, dy = oy + H / 2 - hh / 2;
      if (dw > 0.05) {
        if (am <= Math.PI / 2) {
          ctx.drawImage(fs, sv * kx, 0, (s2 - sv) * kx, fs.height, ox + dx, dy, dw, hh);
          const dk = 0.34 * (1 - Math.cos(am));
          if (dk > 0.005) { ctx.fillStyle = `rgba(30,22,16,${dk.toFixed(3)})`; ctx.fillRect(ox + dx, dy, dw, hh); }
        } else {
          ctx.drawImage(bs, Math.max(0, W - s2) * kb, 0, (s2 - sv) * kb, bs.height, ox + dx, dy, dw, hh);
          const dk = 0.3 * Math.sin(am), hi = 0.12 * Math.max(0, Math.sin((am - Math.PI / 2) * 2));
          if (dk > 0.005) { ctx.fillStyle = `rgba(30,22,16,${dk.toFixed(3)})`; ctx.fillRect(ox + dx, dy, dw, hh); }
          if (hi > 0.005) { ctx.fillStyle = `rgba(255,255,255,${hi.toFixed(3)})`; ctx.fillRect(ox + dx, dy, dw, hh); }
        }
      }
      prev = nx;
    }
  }
  function draw() {
    const p = Math.max(0, Math.min(1, (W - F[0]) / (2 * W)));
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    if (p < 0.002) { ctx.drawImage(fA.canvas, ox, oy, W, H); return; }
    if (arc) { drawArc(p); return; }
    const xf = W * (1 - p), R = Math.max(0.5, R0 * Math.pow(1 - p, 0.8)), aMax = W - xf;
    const fs = fA.canvas, bs = backImg.canvas, kx = fs.width / W;
    // parte plana
    if (xf > 0.5) ctx.drawImage(fs, 0, 0, xf * kx, fs.height, ox, oy, xf, H);
    // sombra suave en la parte plana, junto al doblez
    if (xf > 1) {
      const g = ctx.createLinearGradient(ox + xf - 18, 0, ox + xf, 0);
      g.addColorStop(0, "rgba(40,30,20,0)"); g.addColorStop(1, "rgba(40,30,20,.12)");
      ctx.fillStyle = g; ctx.fillRect(ox + Math.max(0, xf - 18), oy, Math.min(18, xf), H);
    }
    const X = a => { const t = a / R; return t <= Math.PI ? xf + R * Math.sin(t) : xf - (a - Math.PI * R); };
    const Z = a => { const t = a / R; return t <= Math.PI ? R * (1 - Math.cos(t)) : 2 * R; };
    // sombra que la parte levantada proyecta sobre la hoja de abajo (a la derecha del rollo)
    const xr = aMax / R > Math.PI / 2 ? xf + R : xf + R * Math.sin(aMax / R);
    if (xr < W) {
      const sw = 10 + R * 0.9;
      const g = ctx.createLinearGradient(ox + xr, 0, ox + xr + sw, 0);
      g.addColorStop(0, `rgba(0,0,0,${(0.3 * (1 - p * 0.5)).toFixed(3)})`); g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g; ctx.fillRect(ox + xr, oy, Math.min(sw, W - xr), H);
    }
    const strips = [];
    for (let a = 0; a < aMax; a += STEP) {
      const a2 = Math.min(aMax, a + STEP), am = (a + a2) / 2, t = am / R;
      const x1 = X(a), x2 = X(a2), s = FZ / (FZ - Z(am));
      strips.push({ a, a2, t, x1, x2, s, backSide: t > Math.PI / 2 });
    }
    const paint = st => {
      const dx = Math.min(st.x1, st.x2), dw = Math.abs(st.x2 - st.x1) + 0.7;
      const hh = H * st.s, dy = oy + H / 2 - hh / 2;
      if (!st.backSide) {
        ctx.drawImage(fs, (xf + st.a) * kx, 0, (st.a2 - st.a) * kx, fs.height, ox + dx, dy, dw, hh);
        const dk = 0.3 * (1 - Math.cos(Math.min(st.t, Math.PI / 2)));
        if (dk > 0.005) { ctx.fillStyle = `rgba(30,22,16,${dk.toFixed(3)})`; ctx.fillRect(ox + dx, dy, dw, hh); }
      } else {
        const u1 = W - (xf + st.a2), kb = bs.width / W;
        ctx.drawImage(bs, Math.max(0, u1) * kb, 0, (st.a2 - st.a) * kb, bs.height, ox + dx, dy, dw, hh);
        const dk = st.t <= Math.PI ? 0.32 * Math.sin(st.t) : 0;
        const hi = st.t <= Math.PI ? 0.18 * Math.max(0, Math.sin((st.t - Math.PI / 2) * 2)) : 0;
        if (dk > 0.005) { ctx.fillStyle = `rgba(30,22,16,${dk.toFixed(3)})`; ctx.fillRect(ox + dx, dy, dw, hh); }
        if (hi > 0.005) { ctx.fillStyle = `rgba(255,255,255,${hi.toFixed(3)})`; ctx.fillRect(ox + dx, dy, dw, hh); }
      }
    };
    for (const st of strips) if (!st.backSide) paint(st);
    // del dorso que ya volvió plano, sombra sobre lo que queda debajo (la hoja izquierda)
    const edge = aMax > Math.PI * R ? xf - (aMax - Math.PI * R) : null;
    if (edge !== null && spread) {
      const sw = 8 + R * 0.6, ex = edge;
      const g = ctx.createLinearGradient(ox + ex - sw, 0, ox + ex, 0);
      g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, `rgba(0,0,0,${(0.22 * (1 - p)).toFixed(3)})`);
      ctx.fillStyle = g; ctx.fillRect(ox + ex - sw, oy, sw, H);
    }
    for (const st of strips) if (st.backSide) paint(st);
  }
  function constrain(pt) { return [Math.max(open[0], Math.min(C[0], pt[0])), Math.max(-H, Math.min(2 * H, pt[1]))]; }
  function set(pt) { F = constrain(pt); draw(); }
  set(F);
  Promise.all([fA.ready, backImg.ready]).then(() => draw());
  let raf = 0;
  function animate(to, ms, done) {
    cancelAnimationFrame(raf);
    const P0 = F.slice(), t0 = performance.now();
    const step = now => {
      const t = Math.min(1, (now - t0) / ms), e = t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      set([P0[0] + (to[0] - P0[0]) * e, P0[1] + (to[1] - P0[1]) * e]);
      if (t < 1) raf = requestAnimationFrame(step); else done?.();
    };
    raf = requestAnimationFrame(step);
  }
  return {
    W, H, C, root,
    get F() { return F; },
    set, open, animate,
    remove() { cancelAnimationFrame(raf); root.remove(); },
  };
}
