/* Flipbook: un libro abierto dibujado en un lienzo, con la hoja que se curva como un cilindro.
   FlipBook no usa nada de afuera: el mismo código va adentro del archivo que se exporta
   (se copia con FlipBook.toString()) y se usa para grabar el video. */
export function FlipBook(canvas, pages, opts) {
  opts = opts || {};
  const ctx = canvas.getContext("2d");
  const blank = src => {
    const w = (src && (src.naturalWidth || src.width)) || 10, h = (src && (src.naturalHeight || src.height)) || 14;
    const c = typeof document !== "undefined" ? document.createElement("canvas") : new OffscreenCanvas(w, h);
    c.width = w; c.height = h; const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); return c;
  };
  pages = pages.slice();
  /* contratapa: por dentro es lisa y blanca, y su diseño se ve recién con el cuaderno cerrado.
     Si la contratapa cae a la izquierda, antes va una hoja en blanco (el dorso de la última hoja). */
  const inner = !!opts.innerBack && !opts.single && pages.length >= 3;
  if (inner && pages.length % 2 === 0) pages.splice(pages.length - 1, 0, blank(pages[0]));
  const n = pages.length;
  // por dentro: del color de la contratapa, con el borde doblado y la bisagra (como una tapa de verdad)
  const innerOf = src => {
    const c = blank(src), g = c.getContext("2d"), w = c.width, h = c.height, u = Math.min(w, h);
    let col = null;
    try { const t = typeof document !== "undefined" ? document.createElement("canvas") : new OffscreenCanvas(8, 8); t.width = t.height = 8;
      const tg = t.getContext("2d"); tg.drawImage(src, 0, 0, 8, 8); const d = tg.getImageData(0, 0, 8, 8).data; let r = 0, gg = 0, bb = 0;
      for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; bb += d[i + 2]; } const k = d.length / 4;
      col = `rgb(${Math.round(r / k)},${Math.round(gg / k)},${Math.round(bb / k)})`; } catch (e) {}
    if (!col) return c;
    g.fillStyle = col; g.fillRect(0, 0, w, h);
    let gr = g.createLinearGradient(0, 0, w * 0.035, 0); gr.addColorStop(0, "rgba(0,0,0,.22)"); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.fillRect(0, 0, w * 0.035, h);
    const hx = w * 0.055, hw = w * 0.03;
    gr = g.createLinearGradient(hx - hw / 2, 0, hx + hw / 2, 0);
    gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(0.42, "rgba(0,0,0,.16)"); gr.addColorStop(0.55, "rgba(255,255,255,.10)"); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.fillRect(hx - hw / 2, 0, hw, h);
    const t = u * 0.05, lw = Math.max(1, u * 0.004); g.lineWidth = lw;
    g.strokeStyle = "rgba(0,0,0,.18)"; g.strokeRect(t, t, w - 2 * t, h - 2 * t);
    g.strokeStyle = "rgba(255,255,255,.12)"; g.strokeRect(t + lw, t + lw, w - 2 * t - 2 * lw, h - 2 * t - 2 * lw);
    g.fillStyle = "rgba(255,255,255,.035)"; g.fillRect(t + lw, t + lw, w - 2 * t - 2 * lw, h - 2 * t - 2 * lw);
    return c;
  };
  const WHITE = inner ? innerOf(pages[n - 1]) : null;
  // el dorso de una hoja sin hoja de atrás tiene el mismo color de papel (se toma de una esquina)
  const paperCache = new Map();
  const paperOf = src => {
    if (!src) return "#fbfaf7";
    if (paperCache.has(src)) return paperCache.get(src);
    let col = "#fbfaf7";
    try { const w = src.naturalWidth || src.width, h = src.naturalHeight || src.height;
      const t = typeof document !== "undefined" ? document.createElement("canvas") : new OffscreenCanvas(1, 1); t.width = t.height = 1;
      const tg = t.getContext("2d"); tg.drawImage(src, Math.max(1, w * 0.012), Math.max(1, h * 0.008), 2, 2, 0, 0, 1, 1);
      const d = tg.getImageData(0, 0, 1, 1).data; if (d[3] > 200) col = `rgb(${d[0]},${d[1]},${d[2]})`; } catch (e) {}
    paperCache.set(src, col); return col;
  };
  // vistas: la portada sola a la derecha, después de a dos, y la última sola si sobra
  // (página por página: una hoja por vista)
  const spreads = opts.single ? pages.map((_, i) => [null, i]) : [[null, 0]];
  if (!opts.single) for (let i = 1; i < n; i += 2) spreads.push([i, i + 1 < n ? i + 1 : null]);
  // al final el libro se cierra: la contratapa da la vuelta y queda sola, como al cerrarlo de verdad
  const closes = !opts.single && n >= 3 && spreads[spreads.length - 1][1] != null;
  if (closes) spreads.push([n - 1, null]);
  // la cara que se ve de cada hoja: la de adentro de la contratapa es blanca; la de afuera, solo cerrado
  const face = (i, outside) => i == null ? null : inner && i === n - 1 && !outside ? WHITE : pages[i];
  let s = 0, turn = null, cssW = 1, cssH = 1, dpr = 1, W = 1, H = 1, cx = 0, top = 0;
  const marks = [];
  const aspect = () => { const p = pages[0]; return p ? (p.naturalHeight || p.height) / (p.naturalWidth || p.width) : 1.414; };
  function resize(w, h, ratio) {
    cssW = w; cssH = h; dpr = ratio || 1;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    const m = opts.margin == null ? 0.06 : opts.margin, a = aspect();
    const availW = w * (1 - 2 * m) / (opts.single ? 1 : 2), availH = h * (1 - 2 * m) - (opts.bottomSpace || 0);
    W = Math.min(availW, availH / a); H = W * a;
    cx = w / 2; top = (h - (opts.bottomSpace || 0) - H) / 2;
    draw();
  }
  const offOf = sp => !sp ? 0 : sp[0] == null ? -W / 2 : sp[1] == null ? W / 2 : 0;
  const ease = t => t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
  function pageAt(i, x, y, outside = false) {
    const im = face(i, outside); if (!im) return;
    ctx.drawImage(im, x, y, W, H);
  }
  const isClosed = k => closes && k === spreads.length - 1;
  function bookShadow(x0, x1) {
    if (x1 <= x0) return;
    ctx.save();
    ctx.shadowColor = "rgba(40,30,50,.22)"; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8;
    ctx.fillStyle = "#fff"; ctx.fillRect(x0, top, x1 - x0, H);
    ctx.restore();
  }
  function gutter(sp) {
    // sombra suave del lomo
    const g = ctx.createLinearGradient(sp - 22, 0, sp + 22, 0);
    g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(0.5, "rgba(40,30,30,.12)"); g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g; ctx.fillRect(sp - 22, top, 44, H);
  }
  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingQuality = "high";
    if (opts.bg) { ctx.fillStyle = opts.bg; ctx.fillRect(0, 0, cssW, cssH); }
    if (!turn) {
      const sp = spreads[s], spine = cx + offOf(sp);
      bookShadow(sp[0] != null ? spine - W : spine, sp[1] != null ? spine + W : spine);
      pageAt(sp[0], spine - W, top, isClosed(s)); pageAt(sp[1], spine, top);
      if (sp[0] != null && sp[1] != null) gutter(spine);
    } else drawTurn();
    drawMarks();
  }
  function drawTurn() {
    const { a, b, p } = turn;              // a: vista con la hoja a la derecha, b: la de después
    const A = spreads[a], B = spreads[b], e = ease(p);
    const spine = cx + offOf(A) * (1 - e) + offOf(B) * e;
    const front = A[1], back = B[0], underR = B[1], underL = A[0];
    const leftX = spine - W;
    // contorno del libro: lo que haya a cada lado mientras pasa la hoja (al cerrar no queda nada
    // debajo de la contratapa: no se pinta una hoja blanca)
    bookShadow(underL != null ? leftX : spine, underR != null ? spine + W : spine);
    pageAt(underL, leftX, top);
    pageAt(underR, spine, top);
    if (underL != null && underR != null) gutter(spine);
    const fi = face(front, false), bi = back != null ? face(back, isClosed(b)) : null;
    const fadeBack = opts.single ? Math.max(0, Math.min(1, (1 - p) * 3)) : 1;
    if (!fi) return;
    if (opts.arc) { drawArc(spine, fi, bi, p, underL, underR); return; }
    const xf = W * (1 - p), R = Math.max(0.5, W * 0.21 * Math.pow(1 - p, 0.8)), aMax = W - xf, FZ = W * 4, STEP = Math.max(1, W / 260);
    const fw = fi.naturalWidth || fi.width, fh = fi.naturalHeight || fi.height, kx = fw / W;
    if (xf > 0.5) ctx.drawImage(fi, 0, 0, xf * kx, fh, spine, top, xf, H);
    if (xf > 1) {
      const g = ctx.createLinearGradient(spine + xf - 18, 0, spine + xf, 0);
      g.addColorStop(0, "rgba(40,30,20,0)"); g.addColorStop(1, "rgba(40,30,20,.12)");
      ctx.fillStyle = g; ctx.fillRect(spine + Math.max(0, xf - 18), top, Math.min(18, xf), H);
    }
    const X = q => { const t = q / R; return t <= Math.PI ? xf + R * Math.sin(t) : xf - (q - Math.PI * R); };
    const Z = q => { const t = q / R; return t <= Math.PI ? R * (1 - Math.cos(t)) : 2 * R; };
    const xr = aMax / R > Math.PI / 2 ? xf + R : xf + R * Math.sin(aMax / R);
    if (xr < W && underR != null) {
      const sw = 10 + R * 0.9, g = ctx.createLinearGradient(spine + xr, 0, spine + xr + sw, 0);
      g.addColorStop(0, `rgba(0,0,0,${(0.3 * (1 - p * 0.5)).toFixed(3)})`); g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g; ctx.fillRect(spine + xr, top, Math.min(sw, W - xr), H);
    }
    const strips = [];
    for (let q = 0; q < aMax; q += STEP) {
      const q2 = Math.min(aMax, q + STEP), t = (q + q2) / 2 / R;
      strips.push({ q, q2, t, x1: X(q), x2: X(q2), s: FZ / (FZ - Z((q + q2) / 2)), backSide: t > Math.PI / 2 });
    }
    const paint = st => {
      const dx = Math.min(st.x1, st.x2), dw = Math.abs(st.x2 - st.x1) + 0.7, hh = H * st.s, dy = top + H / 2 - hh / 2;
      if (!st.backSide) {
        ctx.drawImage(fi, (xf + st.q) * kx, 0, (st.q2 - st.q) * kx, fh, spine + dx, dy, dw, hh);
        const dk = 0.3 * (1 - Math.cos(Math.min(st.t, Math.PI / 2)));
        if (dk > 0.005) { ctx.fillStyle = `rgba(30,22,16,${dk.toFixed(3)})`; ctx.fillRect(spine + dx, dy, dw, hh); }
      } else {
        ctx.save(); ctx.globalAlpha = fadeBack;
        if (bi) {
          const bw = bi.naturalWidth || bi.width, bh = bi.naturalHeight || bi.height, kb = bw / W;
          ctx.drawImage(bi, Math.max(0, W - (xf + st.q2)) * kb, 0, (st.q2 - st.q) * kb, bh, spine + dx, dy, dw, hh);
        } else { ctx.fillStyle = paperOf(fi); ctx.fillRect(spine + dx, dy, dw, hh); }
        const dk = st.t <= Math.PI ? 0.32 * Math.sin(st.t) : 0;
        const hi = st.t <= Math.PI ? 0.18 * Math.max(0, Math.sin((st.t - Math.PI / 2) * 2)) : 0;
        if (dk > 0.005) { ctx.fillStyle = `rgba(30,22,16,${dk.toFixed(3)})`; ctx.fillRect(spine + dx, dy, dw, hh); }
        if (hi > 0.005) { ctx.fillStyle = `rgba(255,255,255,${hi.toFixed(3)})`; ctx.fillRect(spine + dx, dy, dw, hh); }
        ctx.restore();
      }
    };
    for (const st of strips) if (!st.backSide) paint(st);
    const edge = aMax > Math.PI * R ? xf - (aMax - Math.PI * R) : null;
    if (edge !== null && underL != null) {
      const sw = 8 + R * 0.6, g = ctx.createLinearGradient(spine + edge - sw, 0, spine + edge, 0);
      g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, `rgba(0,0,0,${(0.22 * (1 - p)).toFixed(3)})`);
      ctx.fillStyle = g; ctx.fillRect(spine + edge - sw, top, sw, H);
    }
    for (const st of strips) if (st.backSide) paint(st);
  }
  // la hoja se arquea desde el lomo (como una tapa blanda que se abre) y el resto queda derecho
  function drawArc(spine, fi, bi, p, underL, underR) {
    const FZ = W * 4, STEP = Math.max(1, W / 260);
    const phi = Math.PI * ease(p), Lb = W * 0.42 * Math.sin(phi), kap = Lb > 0.5 ? phi / Lb : 0;
    const pos = sv => {
      if (!kap || sv >= Lb) {
        const xb = kap ? Math.sin(phi) / kap : 0, zb = kap ? (1 - Math.cos(phi)) / kap : 0, r = sv - (kap ? Lb : 0);
        return [xb + r * Math.cos(phi), zb + r * Math.sin(phi), phi];
      }
      const q = kap * sv; return [Math.sin(q) / kap, (1 - Math.cos(q)) / kap, q];
    };
    const fw = fi.naturalWidth || fi.width, fh = fi.naturalHeight || fi.height, kx = fw / W;
    const tip = pos(W), lift = Math.sin(phi);
    if (tip[0] > 0 && underR != null && lift > 0.02) {
      const xr = Math.min(W, tip[0]), sw = (14 + 50 * lift) * W / 400, g = ctx.createLinearGradient(spine + xr, 0, spine + xr + sw, 0);
      g.addColorStop(0, `rgba(0,0,0,${(0.28 * lift).toFixed(3)})`); g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g; ctx.fillRect(spine + xr, top, Math.min(sw, W - xr), H);
    }
    if (tip[0] < 0 && underL != null && lift > 0.02) {
      const xl = Math.max(-W, tip[0]), sw = (14 + 50 * lift) * W / 400, g = ctx.createLinearGradient(spine + xl - sw, 0, spine + xl, 0);
      g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, `rgba(0,0,0,${(0.24 * lift).toFixed(3)})`);
      ctx.fillStyle = g; ctx.fillRect(spine + xl - sw, top, sw, H);
    }
    let prev = pos(0);
    for (let sv = 0; sv < W; sv += STEP) {
      const s2 = Math.min(W, sv + STEP), nx = pos(s2);
      const zm = (prev[1] + nx[1]) / 2, am = (prev[2] + nx[2]) / 2, sc = FZ / (FZ - zm);
      const x1 = prev[0] * sc, x2 = nx[0] * sc, dx = Math.min(x1, x2), dw = Math.abs(x2 - x1) + 0.7;
      const hh = H * sc, dy = top + H / 2 - hh / 2;
      if (dw > 0.05) {
        if (am <= Math.PI / 2) {
          ctx.drawImage(fi, sv * kx, 0, (s2 - sv) * kx, fh, spine + dx, dy, dw, hh);
          const dk = 0.34 * (1 - Math.cos(am));
          if (dk > 0.005) { ctx.fillStyle = `rgba(30,22,16,${dk.toFixed(3)})`; ctx.fillRect(spine + dx, dy, dw, hh); }
        } else {
          if (bi) {
            const bw = bi.naturalWidth || bi.width, bh = bi.naturalHeight || bi.height, kb = bw / W;
            ctx.drawImage(bi, Math.max(0, W - s2) * kb, 0, (s2 - sv) * kb, bh, spine + dx, dy, dw, hh);
          } else { ctx.fillStyle = paperOf(fi); ctx.fillRect(spine + dx, dy, dw, hh); }
          const dk = 0.3 * Math.sin(am), hi = 0.12 * Math.max(0, Math.sin((am - Math.PI / 2) * 2));
          if (dk > 0.005) { ctx.fillStyle = `rgba(30,22,16,${dk.toFixed(3)})`; ctx.fillRect(spine + dx, dy, dw, hh); }
          if (hi > 0.005) { ctx.fillStyle = `rgba(255,255,255,${hi.toFixed(3)})`; ctx.fillRect(spine + dx, dy, dw, hh); }
        }
      }
      prev = nx;
    }
  }
  // círculos que marcan dónde se tocó (para el video del recorrido)
  function drawMarks() {
    const now = opts.clock ? opts.clock() : performance.now();
    for (let i = marks.length - 1; i >= 0; i--) {
      const m = marks[i], t = (now - m.t0) / 900;
      if (t >= 1) { marks.splice(i, 1); continue; }
      const u = W / 300, f = 1 - t;
      // el dedo: un punto que se apoya y una onda que se abre
      ctx.beginPath(); ctx.arc(m.x, m.y, 13 * u, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(107,77,132,${(0.55 * (t < 0.35 ? 1 : f / 0.65)).toFixed(3)})`; ctx.fill();
      ctx.beginPath(); ctx.arc(m.x, m.y, (16 + 34 * t) * u, 0, Math.PI * 2);
      ctx.lineWidth = 4 * u; ctx.strokeStyle = `rgba(107,77,132,${(0.85 * f).toFixed(3)})`; ctx.stroke();
    }
  }
  // posición en pantalla de un punto de una hoja (fx, fy de 0 a 1)
  function pointOf(page, fx, fy) {
    const sp = spreads[s], spine = cx + offOf(sp);
    if (sp[0] === page) return [spine - W + fx * W, top + fy * H];
    if (sp[1] === page) return [spine + fx * W, top + fy * H];
    return null;
  }
  function tap(x, y) { marks.push({ x, y, t0: opts.clock ? opts.clock() : performance.now() }); draw(); }
  const spreadOfPage = i => Math.max(0, Math.min(spreads.length - 1, opts.single ? i : Math.floor((i + 1) / 2)));
  let raf = 0;
  function animate(from, to, ms) {
    cancelAnimationFrame(raf);
    return new Promise(res => {
      const t0 = performance.now();
      const step = now => {
        const t = Math.min(1, (now - t0) / ms);
        turn.p = from + (to - from) * ease(t);
        draw();
        if (t < 1) raf = requestAnimationFrame(step); else res();
      };
      raf = requestAnimationFrame(step);
    });
  }
  // pasa a la vista "target" (puede saltar varias hojas de una vez, como al tocar un link)
  async function goTo(target, ms) {
    target = Math.max(0, Math.min(spreads.length - 1, target));
    if (target === s || turn) return false;
    ms = ms || 800;
    opts.onTurn && opts.onTurn();
    if (target > s) { turn = { a: s, b: target, p: 0 }; await animate(0, 1, ms); }
    else { turn = { a: target, b: s, p: 1 }; await animate(1, 0, ms); }
    s = target; turn = null; draw();
    return true;
  }
  // arrastrar con el dedo o el mouse
  let drag = null;
  function dragStart(x, y) {
    if (turn) return false;
    const sp = spreads[s], spine = cx + offOf(sp);
    if (y < top || y > top + H) return false;
    if (x > spine && sp[1] != null && s < spreads.length - 1) { drag = { dir: 1, x0: x }; turn = { a: s, b: s + 1, p: 0 }; return true; }
    if (x < spine && sp[0] != null && s > 0) { drag = { dir: -1, x0: x }; turn = { a: s - 1, b: s, p: 1 }; return true; }
    return false;
  }
  function dragMove(x) {
    if (!drag) return;
    const d = (x - drag.x0) / (2 * W);
    turn.p = Math.max(0, Math.min(1, drag.dir > 0 ? -d : 1 - d));
    if (!drag.sounded && Math.abs(x - drag.x0) > 20) { drag.sounded = true; opts.onTurn && opts.onTurn(); }
    draw();
  }
  async function dragEnd(x) {
    if (!drag) return;
    const moved = Math.abs((x ?? drag.x0) - drag.x0), dir = drag.dir; drag = null;
    let done;
    if (moved < 8) done = true;                    // un toque pasa la hoja
    else done = dir > 0 ? turn.p > 0.25 : turn.p < 0.75;
    if (moved < 8) opts.onTurn && opts.onTurn();
    const to = (dir > 0) === done ? 1 : 0;
    await animate(turn.p, to, 380);
    if (done) s = dir > 0 ? turn.b : turn.a;
    turn = null; draw();
  }
  return {
    resize, draw, goTo, tap, pointOf, dragStart, dragMove, dragEnd,
    next: () => goTo(s + 1), prev: () => goTo(s - 1),
    get spread() { return s; }, set spread(v) { s = Math.max(0, Math.min(spreads.length - 1, v)); draw(); },
    spreads, spreadOfPage,
    // número de hoja del cuaderno (la hoja en blanco agregada no cuenta)
    pageNum(i) { if (i == null) return null; const added = inner && opts.count != null && n !== opts.count; if (added && i === n - 2) return null; return added && i === n - 1 ? n - 1 : i + 1; },
    get busy() { return !!turn; },
    // para el video armado cuadro por cuadro: la hoja a mitad de camino, sin reloj
    frameTurn(from, to, t) {
      if (to > from) turn = { a: from, b: to, p: ease(t) }; else turn = { a: to, b: from, p: 1 - ease(t) };
      draw();
    },
    endTurn(to) { s = Math.max(0, Math.min(spreads.length - 1, to)); turn = null; draw(); },
  };
}

/* lo que hace andar el archivo exportado: carga las hojas, flechas, teclado, dedo y sonido */
export function flipbookBoot(PAGES, SOUND, ARC, OPTS) {
  OPTS = OPTS || {};
  const cv = document.getElementById("c");
  const imgs = PAGES.map(src => { const i = new Image(); i.src = src; return i; });
  let audio = null;
  const sound = () => { if (!SOUND) return; try { audio = audio || new Audio(SOUND); const a = audio.cloneNode(); a.volume = 0.6; a.play().catch(() => {}); } catch (e) {} };
  Promise.all(imgs.map(i => i.decode ? i.decode().catch(() => {}) : null)).then(() => {
    document.body.classList.add("ready");
    const fb = FlipBook(cv, imgs, { onTurn: sound, bottomSpace: 44, arc: !!ARC, single: !!OPTS.single, innerBack: !!OPTS.innerBack, count: imgs.length });
    const fit = () => { fb.resize(innerWidth, innerHeight, Math.min(2, devicePixelRatio || 1)); num(); };
    const num = () => {
      const sp = fb.spreads[fb.spread], t = sp.map(x => fb.pageNum(x)).filter(x => x != null);
      document.getElementById("num").textContent = t.join("–") + " / " + imgs.length;
      document.getElementById("prev").disabled = fb.spread === 0;
      document.getElementById("next").disabled = fb.spread === fb.spreads.length - 1;
    };
    addEventListener("resize", fit); fit();
    const go = async d => { await (d > 0 ? fb.next() : fb.prev()); num(); };
    document.getElementById("prev").onclick = () => go(-1);
    document.getElementById("next").onclick = () => go(1);
    addEventListener("keydown", e => {
      if (e.key === "ArrowRight" || e.key === "PageDown" || e.key === " ") { e.preventDefault(); go(1); }
      if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); go(-1); }
    });
    let active = false;
    cv.addEventListener("pointerdown", e => { if (fb.dragStart(e.clientX, e.clientY)) { active = true; cv.setPointerCapture(e.pointerId); } });
    cv.addEventListener("pointermove", e => { if (active) fb.dragMove(e.clientX); });
    const up = async e => { if (!active) return; active = false; await fb.dragEnd(e.clientX); num(); };
    cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
  });
}

export function flipbookHtml(title, pageUrls, soundUrl, bg, arc = false, opts = {}) {
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title>
<style>
html,body{margin:0;height:100%;overflow:hidden;background:${bg};font-family:system-ui,sans-serif;color:#4A3A57;touch-action:none;user-select:none}
#c{position:fixed;inset:0;width:100%;height:100%;display:block}
.nav{position:fixed;top:50%;transform:translateY(-50%);width:52px;height:52px;border-radius:50%;border:0;background:rgba(255,255,255,.88);color:#4A3A57;font-size:30px;line-height:1;cursor:pointer;box-shadow:0 3px 12px rgba(47,42,54,.18);display:none}
.nav:disabled{opacity:.3;cursor:default}
#prev{left:14px}#next{right:14px}
@media (hover:hover) and (pointer:fine){.nav{display:block}}
#num{position:fixed;left:0;right:0;bottom:12px;text-align:center;font-size:14px;opacity:.75}
#load{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;font-size:15px;opacity:.7}
.ready #load{display:none}
</style></head><body>
<canvas id="c"></canvas>
<button class="nav" id="prev" aria-label="Hoja anterior">‹</button>
<button class="nav" id="next" aria-label="Hoja siguiente">›</button>
<div id="num"></div><div id="load">Cargando…</div>
<script>
${FlipBook.toString()}
${flipbookBoot.toString()}
flipbookBoot(${JSON.stringify(pageUrls)}, ${JSON.stringify(soundUrl || "")}, ${arc ? "true" : "false"}, ${JSON.stringify({ single: !!opts.single, innerBack: !!opts.innerBack })});
</script></body></html>`;
}
