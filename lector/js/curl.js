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
  spread = false, backPage = null, underLeft = null }) {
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
  if (backPage) {
    // el dorso es la hoja siguiente: se espeja de antemano para que, doblada, se lea derecha
    const bp = mk("curl-backpage", back); bp.append(pv(backPage));
  } else {
    const ghost = front.cloneNode(true);
    copyState(front, ghost);
    const gh = mk("curl-ghost", back); gh.append(pv(ghost));
  }
  const fshade = mk("curl-fshade", back);
  host.append(root);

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
    const nearEnd = Math.min(1, (len - W * 0.1) / (W * 0.15));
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
  set(F);
  let raf = 0;
  // va hasta "to" por una curva que pasa cerca de "via" (si se da), para que la esquina se levante
  function animate(to, ms, done, via) {
    cancelAnimationFrame(raf);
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
export function snapPage(pageDiv) {
  const snap = pageDiv.cloneNode(true);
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
