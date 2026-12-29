// Abrir proyectos de Adobe: After Effects (.aep), Premiere (.prproj y XML de Final Cut) y animaciones Lottie (.json).
// Los formatos de Adobe son cerrados: se lee lo que se puede y se avisa lo que no se pudo traer.
// La lectura de .aep sigue el formato publicado por lectores abiertos (aep-reader, aftereffects-aep-parser).

export function tipoAdobe(file) {
  const n = file.name.toLowerCase();
  if (n.endsWith(".aep")) return "aep";
  if (n.endsWith(".aepx")) return "aepx";
  if (n.endsWith(".prproj")) return "prproj";
  if (n.endsWith(".xml") || n.endsWith(".fcpxml")) return "xml";
  if (n.endsWith(".json") || n.endsWith(".lottie")) return "lottie";
  return null;
}
const base = (p) => String(p || "").split(/[\\/]/).pop();

/* =========================================================
   After Effects (.aep): contenedor RIFX (big endian)
   ========================================================= */
const td = new TextDecoder("utf-8");
const txt = (u8) => { let e = u8.indexOf(0); if (e < 0) e = u8.length; return td.decode(u8.subarray(0, e)); };
function leerRifx(buf) {
  const b = new Uint8Array(buf), dv = new DataView(buf);
  const id = (o) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);
  if (id(0) !== "RIFX" || id(8) !== "Egg!") throw new Error("Ese archivo no parece un proyecto de After Effects (.aep).");
  let cuenta = 0;
  const chunk = (o, fin, prof) => {
    if (++cuenta > 2e6 || prof > 64) throw new Error("El proyecto es demasiado grande o está dañado.");
    const cid = id(o), size = dv.getUint32(o + 4), ini = o + 8, end = ini + size;
    if (end > fin) throw new Error("El proyecto está incompleto o dañado.");
    const c = { id: cid, form: null, data: b.subarray(ini, end), children: [], o };
    if (cid === "LIST" || cid === "RIFX") {
      c.form = id(ini); c.data = b.subarray(ini + 4, end);
      if (c.form !== "btds" && c.form !== "btdk") { let p = ini + 4; while (p + 8 <= end) { const [h, n] = chunk(p, end, prof + 1); c.children.push(h); p = n; } }
    }
    return [c, end + (size % 2)];
  };
  return chunk(0, b.length, 0)[0];
}
const hijo = (c, id) => c.children.find(x => x.id === id);
const lista = (c, form) => c.children.find(x => x.form === form);
const buscar = (c, id) => { if (c.id === id) return c; for (const h of c.children) { const r = buscar(h, id); if (r) return r; } return null; };
const buscarLista = (c, form) => { if (c.form === form) return c; for (const h of c.children) { const r = buscarLista(h, form); if (r) return r; } return null; };
const u16 = (d, o) => o + 2 <= d.length ? (d[o] << 8) | d[o + 1] : null;
const u32 = (d, o) => o + 4 <= d.length ? ((d[o] << 24) >>> 0) + (d[o + 1] << 16) + (d[o + 2] << 8) + d[o + 3] : null;
const i32 = (d, o) => { const v = u32(d, o); return v === null ? null : v | 0; };
const f64 = (d, o) => o + 8 <= d.length ? new DataView(d.buffer, d.byteOffset + o, 8).getFloat64(0, false) : null;
const ratio = (d, o, signo) => { const n = signo ? i32(d, o) : u32(d, o), q = u32(d, o + 4); return n === null || !q ? null : n / q; };
const nombre = (c) => { const n = hijo(c, "Utf8"); return n ? txt(n.data) : ""; };

/** Propiedades: pares tdmn (nombre interno) + contenido. */
function nodos(c, ticks) {
  const out = [], ch = c.children;
  for (let i = 0; i < ch.length; i++) {
    if (ch[i].id !== "tdmn") continue;
    const mn = txt(ch[i].data);
    if (mn === "ADBE Group End") break;
    let j = i + 1;
    if (mn === "ADBE Mask Atom" && ch[j]?.id === "mkif") j++;
    const pay = ch[j]; if (!pay || pay.id === "tdmn") continue;
    i = j;
    const n = { mn };
    if (pay.form === "tdbs") n.prop = propNumerica(pay, ticks);
    else if (pay.form === "btds" || pay.form === "btdk") n.texto = pay;
    else if (pay.form) n.hijos = envueltos(pay, ticks);
    out.push(n);
  }
  return out;
}
function envueltos(c, ticks) {
  if (c.children.some(n => n.id === "tdmn")) return nodos(c, ticks);
  const out = [];
  for (const h of c.children) if (h.form && h.form !== "parT") out.push(...envueltos(h, ticks));
  return out;
}
function propNumerica(c, ticks) {
  const desc = hijo(c, "tdb4") || hijo(c, "Tdb4");
  const code = desc?.data[3];
  const dims = { 1: 1, 2: 2, 3: 3, 7: 3, 4: 4 }[code] || null;
  const p = { dims, claves: [], valor: null, expresion: !!hijo(c, "Utf8") };
  const l = lista(c, "list");
  if (l && dims) {
    const hdr = hijo(l, "lhd3")?.data, dat = hijo(l, "ldat")?.data;
    const n = hdr && u32(hdr, 8), paso = hdr && u32(hdr, 16);
    if (dat && n && paso >= 8 && n * paso <= dat.length) {
      for (let k = 0; k < n; k++) {
        const blk = dat.subarray(k * paso, (k + 1) * paso);
        const estilo = blk[7] || 0;
        const espacial = [7, 15, 31].includes(estilo) || (estilo === 1 && dims >= 2);
        const off = espacial ? 0x38 : 8, v = [];
        for (let q = 0; q < dims; q++) { const x = f64(blk, off + q * 8); if (x === null) break; v.push(x); }
        p.claves.push({ t: u32(blk, 0) / ticks, v: v.length === dims ? v : null, entra: blk[4], sale: blk[5] });
      }
    }
  } else if (dims) {
    const cd = hijo(c, "cdat");
    if (cd) { const v = []; for (let q = 0; q < dims; q++) { const x = f64(cd.data, q * 8); if (x !== null) v.push(x); } if (v.length === dims) p.valor = v; }
  }
  return p;
}
const buscarNodo = (ns, mn) => { for (const n of ns || []) { if (n.mn === mn) return n; const r = buscarNodo(n.hijos, mn); if (r) return r; } return null; };

/* texto: diccionario estilo PostScript con claves numéricas */
function leerDiccionarioPS(u8) {
  let i = 0;
  const esp = () => { while (i < u8.length && (u8[i] <= 32 || u8[i] === 37)) { if (u8[i] === 37) { while (i < u8.length && u8[i] !== 10) i++; } else i++; } };
  const valor = (prof) => {
    if (prof > 60) throw 0;
    esp();
    const c = u8[i];
    if (c === 60 && u8[i + 1] === 60) { i += 2; const d = []; for (;;) { esp(); if (u8[i] === 62 && u8[i + 1] === 62) { i += 2; return { d }; } if (u8[i] !== 47) throw 0; i++; const s = i; while (i < u8.length && u8[i] > 32 && ![47, 40, 60, 91, 93, 62].includes(u8[i])) i++; const k = td.decode(u8.subarray(s, i)); d.push([k, valor(prof + 1)]); } }
    if (c === 91) { i++; const a = []; for (;;) { esp(); if (u8[i] === 93) { i++; return { a }; } if (i >= u8.length) throw 0; a.push(valor(prof + 1)); } }
    if (c === 40) { i++; const out = []; let n = 1; while (i < u8.length) { let x = u8[i++]; if (x === 92) { x = u8[i++]; const map = { 110: 10, 114: 13, 116: 9, 98: 8, 102: 12 }; out.push(map[x] ?? x); continue; } if (x === 40) n++; if (x === 41 && --n === 0) break; out.push(x); } return { s: new Uint8Array(out) }; }
    if (c === 47) { i++; const s = i; while (i < u8.length && u8[i] > 32 && ![47, 40, 60, 91, 93, 62].includes(u8[i])) i++; return { at: td.decode(u8.subarray(s, i)) }; }
    const s = i; while (i < u8.length && u8[i] > 32 && ![47, 40, 60, 91, 93, 62].includes(u8[i])) i++;
    const t = td.decode(u8.subarray(s, i)); if (s === i) { i++; return {}; }
    return isNaN(+t) ? { at: t } : { n: +t };
  };
  esp(); if (u8[i] === 60 && u8[i + 1] === 60) return valor(0);
  const d = []; for (;;) { esp(); if (i >= u8.length || u8[i] !== 47) break; i++; const s = i; while (i < u8.length && u8[i] > 32 && ![47, 40, 60, 91, 93, 62].includes(u8[i])) i++; d.push([td.decode(u8.subarray(s, i)), valor(1)]); }
  return { d };
}
const camino = (v, p) => { for (const s of p.split("/").filter(Boolean)) { if (v?.d) v = v.d.find(([k]) => k === s)?.[1]; else if (v?.a) v = v.a[+s]; else return null; } return v; };
function cadenaPS(s) {
  if (!s) return "";
  if (s[0] === 0xfe && s[1] === 0xff) { let r = ""; for (let k = 2; k + 1 < s.length; k += 2) r += String.fromCharCode((s[k] << 8) | s[k + 1]); return r; }
  return td.decode(s);
}
function textoAE(btds) {
  try {
    const raw = btds.data;
    let off = 0, cuerpo = null;
    while (off + 12 <= raw.length) {
      const size = u32(raw, off + 4), fin = off + 8 + size;
      if (String.fromCharCode(...raw.subarray(off + 8, off + 12)) === "btdk") { cuerpo = raw.subarray(off + 12, Math.min(fin, raw.length)); break; }
      off = fin + (size % 2);
    }
    if (!cuerpo) return null;
    const raiz = leerDiccionarioPS(cuerpo);
    const texto = cadenaPS(camino(raiz, "/1/1/0/0/0")?.s).replace(/\r/g, "\n").replace(/\n$/, "");
    const fuentes = (camino(raiz, "/0/1/0")?.a || []).map(e => cadenaPS(camino(e, "/0/0/0")?.s));
    return { texto, fuente: fuentes[0] || "" };
  } catch { return null; }
}

/** Lee un .aep. Devuelve composiciones, capas, archivos usados y avisos. */
export function leerAep(buf) {
  const raiz = leerRifx(buf);
  const comps = [], archivos = new Map(), carpetas = [];
  const items = (cont) => {
    for (const c of cont.children.filter(x => x.form === "Item")) {
      const d = hijo(c, "idta")?.data || new Uint8Array();
      const tipo = u16(d, 0), id = u32(d, 16);
      if (tipo === 1) { carpetas.push(nombre(c)); const sub = lista(c, "Sfdr"); if (sub) items(sub); }
      else if (tipo === 7) archivos.set(id, footage(c, id));
      else if (tipo === 4) comps.push(composicion(c, id));
    }
  };
  const fold = lista(raiz, "Fold"); if (fold) items(fold);
  return { comps, archivos };
}
function footage(c, id) {
  const pin = lista(c, "Pin ") || c;
  const d = hijo(pin, "sspc")?.data || new Uint8Array(), opt = hijo(pin, "opti")?.data || new Uint8Array();
  const tag = String.fromCharCode(...opt.subarray(0, 4));
  const f = { id, nombre: nombre(c), ruta: "", ancho: u16(d, d.length >= 38 ? 0x20 : 0), alto: u16(d, d.length >= 38 ? 0x24 : 2), solido: tag === "Soli", provisorio: tag === "Plac", color: null };
  if (f.solido && opt.length >= 0x1a) { const dv = new DataView(opt.buffer, opt.byteOffset); f.color = [dv.getFloat32(0xe), dv.getFloat32(0x12), dv.getFloat32(0x16)]; }
  const cp = hijo(pin, "Cpth"); if (cp) f.ruta = txt(cp.data);
  const al = buscar(c, "alas"); if (al) { try { f.ruta = JSON.parse(txt(al.data)).fullpath || f.ruta; } catch {} }
  if (!f.nombre) f.nombre = base(f.ruta);
  return f;
}
function composicion(c, id) {
  const d = hijo(c, "cdta")?.data || new Uint8Array();
  const ticks = u32(d, 8) || 8000;
  const fps = (u32(d, 0x9c) || 0) / 65536 || 30;
  const comp = { id, nombre: nombre(c), ancho: u16(d, 0x8c) || 1920, alto: u16(d, 0x8e) || 1080, fps, dur: ratio(d, 0x2c, false) || 10, fondo: d.length >= 0x37 ? [d[0x34], d[0x35], d[0x36]] : [0, 0, 0], capas: [] };
  c.children.filter(x => x.form === "Layr").forEach((l, i) => comp.capas.push(capa(l, i, ticks)));
  return comp;
}
function capa(c, index, ticks) {
  const d = hijo(c, "ldta")?.data || new Uint8Array();
  const sw = d.length >= 0x28 ? [d[0x25], d[0x26], d[0x27]] : [0, 0, 1];
  let tipo = { 1: "luz", 2: "camara", 5: "3d" }[d[0x83]] || "av";
  if (tipo === "av" && sw[1] & 2) tipo = "ajuste";
  else if (tipo === "av" && ((sw[1] & 128) || u32(d, 0x28) === 0)) tipo = "nula";
  const props = [];
  for (const g of c.children.filter(n => n.form === "tdgp")) props.push(...nodos(g, ticks));
  const btds = buscarLista(c, "btds");
  let texto = null;
  if (btds) { tipo = "texto"; texto = textoAE(btds); }
  if (buscarNodo(props, "ADBE Root Vectors Group")) tipo = "forma";
  const estiramiento = (() => { const n = i32(d, 8), q = u32(d, 0x6c); return n !== null && q ? n / q : 1; })();
  return {
    id: u32(d, 0) || 0, index, nombre: nombre(c), tipo, fuente: u32(d, 0x28), padre: u32(d, 0x84) || 0,
    inicio: ratio(d, 0xc, true) || 0, entra: ratio(d, 0x14, true) || 0, sale: ratio(d, 0x1c, true), estiramiento,
    visible: !!(sw[2] & 1), solo: !!(sw[1] & 8), fusion: d[0x63] || 0, mate: d[0x6b] || 0,
    props, texto, efectos: (buscarNodo(props, "ADBE Effect Parade")?.hijos || []).map(e => e.mn),
    mascaras: (buscarNodo(props, "ADBE Mask Parade")?.hijos || []).length,
  };
}
/** Valores de transformación de una capa: [{prop, valor estático | claves}]. */
export function transformacion(l) {
  const g = buscarNodo(l.props, "ADBE Transform Group");
  const p = (mn) => buscarNodo(g?.hijos, mn)?.prop || null;
  const pos = p("ADBE Position"), px = p("ADBE Position_0"), py = p("ADBE Position_1");
  return { ancla: p("ADBE Anchor Point"), pos, px, py, escala: p("ADBE Scale"), rot: p("ADBE Rotate Z"), opac: p("ADBE Opacity") };
}
/** Valor de una propiedad en el segundo t (de la capa), interpolando lineal o con salto. */
export function valorEn(prop, t, def) {
  if (!prop) return def;
  if (!prop.claves.length) return prop.valor || def;
  const ks = prop.claves.filter(k => k.v);
  if (!ks.length) return def;
  if (t <= ks[0].t) return ks[0].v;
  const u = ks[ks.length - 1]; if (t >= u.t) return u.v;
  let i = 0; while (ks[i + 1].t < t) i++;
  const a = ks[i], b = ks[i + 1];
  if (a.sale === 3) return a.v; // mantener
  const k = (t - a.t) / Math.max(1e-6, b.t - a.t);
  return a.v.map((x, q) => x + (b.v[q] - x) * k);
}

/* =========================================================
   Premiere (.prproj = XML comprimido) y XML de Final Cut
   ========================================================= */
const TICKS = 254016000000;
async function desgzip(buf) {
  const u8 = new Uint8Array(buf);
  if (u8[0] !== 0x1f || u8[1] !== 0x8b) return td.decode(u8);
  const s = new Blob([u8]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(s).text();
}
const t1 = (el, sel) => el?.querySelector(sel)?.textContent?.trim() ?? "";
const kids = (el, name) => el ? [...el.children].filter(c => c.localName === name) : [];
const kid = (el, name) => kids(el, name)[0] || null;
/** Lee un .prproj. Devuelve secuencias con sus pistas y clips. */
export async function leerPrproj(buf) {
  const xml = await desgzip(buf);
  const doc = new DOMParser().parseFromString(xml, "text/xml");
  if (doc.querySelector("parsererror")) throw new Error("No pude leer ese proyecto de Premiere.");
  const porId = new Map(), porUid = new Map();
  for (const e of doc.getElementsByTagName("*")) { const a = e.getAttribute("ObjectID"), u = e.getAttribute("ObjectUID"); if (a && e.children.length) porId.set(a, e); if (u && e.children.length) porUid.set(u, e); }
  const ref = (el) => { if (!el) return null; const a = el.getAttribute("ObjectRef"), u = el.getAttribute("ObjectURef"); return (a && porId.get(a)) || (u && porUid.get(u)) || null; };
  const secs = [];
  for (const s of doc.getElementsByTagName("Sequence")) {
    if (!s.getAttribute("ObjectUID") || !s.children.length) continue;
    const sec = { nombre: t1(s, ":scope > Name") || "Secuencia", ancho: 1920, alto: 1080, fps: 30, pistas: [], avisos: [] };
    const grupos = s.querySelectorAll(":scope > TrackGroups > TrackGroup > Second");
    for (const g of grupos) {
      const tg = ref(g); if (!tg) continue;
      const esVideo = tg.localName === "VideoTrackGroup";
      const fr = t1(tg, "FrameRect").split(",").map(Number);
      if (esVideo && fr.length === 4 && fr[2] > 0) { sec.ancho = fr[2]; sec.alto = fr[3]; }
      const tpf = +t1(tg, ":scope > TrackGroup > FrameRate");
      if (esVideo && tpf > 0) sec.fps = Math.round(TICKS / tpf * 100) / 100;
      for (const tr of tg.querySelectorAll(":scope > TrackGroup > Tracks > Track")) {
        const pista = ref(tr); if (!pista) continue;
        const p = { tipo: esVideo ? "video" : "audio", clips: [] };
        for (const ti of pista.querySelectorAll("ClipTrack > ClipItems > TrackItems > TrackItem")) {
          const item = ref(ti); if (!item) continue;
          const ct = kid(item, "ClipTrackItem"), tri = kid(ct, "TrackItem");
          const ini = +t1(tri, ":scope > Start") / TICKS, fin = +t1(tri, ":scope > End") / TICKS;
          const sub = ref(kid(ct, "SubClip")), clip = ref(kid(sub, "Clip"));
          const cc = kid(clip, "Clip");
          const entrada = (+t1(cc, ":scope > InPoint") || 0) / TICKS;
          const vel = +t1(cc, ":scope > PlaybackSpeed") || 1;
          const fuente = ref(kid(cc, "Source")), media = ref(kid(kid(fuente, "MediaSource"), "Media"));
          const ruta = t1(media, ":scope > ActualMediaFilePath") || t1(media, ":scope > FilePath");
          const nombre = t1(sub, ":scope > Name") || t1(media, ":scope > Title") || base(ruta);
          if (!(fin > ini)) continue;
          if (!ruta) { sec.avisos.push(`"${nombre}" no es un archivo (texto o gráfico de Premiere): no se trae.`); continue; }
          p.clips.push({ nombre, ruta, archivo: base(ruta), ini, dur: fin - ini, entrada, vel: vel > 0 ? vel : 1 });
        }
        if (p.clips.length) sec.pistas.push(p);
      }
    }
    if (sec.pistas.length) secs.push(sec);
  }
  return secs;
}
/** XML de Final Cut 7 (Premiere: Archivo › Exportar › Final Cut Pro XML). */
export function leerFcpXml(texto) {
  const doc = new DOMParser().parseFromString(texto, "text/xml");
  if (doc.querySelector("parsererror")) throw new Error("No pude leer ese XML.");
  const archivos = new Map();
  for (const f of doc.getElementsByTagName("file")) { const id = f.getAttribute("id"); const ruta = decodeURIComponent((t1(f, ":scope > pathurl") || "").replace(/^file:\/\/(localhost)?/, "")); const n = t1(f, ":scope > name"); if (id && (ruta || n)) archivos.set(id, { ruta, nombre: n || base(ruta) }); }
  const secs = [];
  for (const s of doc.getElementsByTagName("sequence")) {
    const tb = +t1(s, ":scope > rate > timebase") || 30, ntsc = t1(s, ":scope > rate > ntsc") === "TRUE";
    const fps = ntsc ? tb * 1000 / 1001 : tb;
    const sc = s.querySelector(":scope > media > video > format > samplecharacteristics");
    const sec = { nombre: t1(s, ":scope > name") || "Secuencia", ancho: +t1(sc, "width") || 1920, alto: +t1(sc, "height") || 1080, fps, pistas: [], avisos: [] };
    for (const [tipo, sel] of [["video", ":scope > media > video > track"], ["audio", ":scope > media > audio > track"]]) {
      for (const tr of s.querySelectorAll(sel)) {
        const p = { tipo, clips: [] };
        for (const ci of kids(tr, "clipitem")) {
          const st = +t1(ci, ":scope > start"), en = +t1(ci, ":scope > end"), inn = +t1(ci, ":scope > in");
          const fel = kid(ci, "file"), f = fel && (archivos.get(fel.getAttribute("id")) || { ruta: decodeURIComponent(t1(fel, "pathurl")), nombre: t1(fel, "name") });
          const nombre = t1(ci, ":scope > name");
          if (!(en > st) || st < 0) continue;
          if (!f?.ruta && !f?.nombre) { sec.avisos.push(`"${nombre}" no es un archivo: no se trae.`); continue; }
          const velEl = [...ci.querySelectorAll("effect")].find(e => t1(e, "effectid") === "timeremap" || t1(e, "name") === "Time Remap");
          p.clips.push({ nombre, ruta: f.ruta, archivo: f.nombre || base(f.ruta), ini: st / fps, dur: (en - st) / fps, entrada: inn / fps, vel: 1, velIgnorada: !!velEl });
        }
        if (p.clips.length) sec.pistas.push(p);
      }
    }
    if (sec.pistas.length) secs.push(sec);
  }
  return secs;
}

/* =========================================================
   Lottie: capas para separar
   ========================================================= */
export function leerLottie(texto) {
  const j = JSON.parse(texto);
  if (!j || !Array.isArray(j.layers) || !(j.w > 0) || !(j.fr > 0)) throw new Error("Ese .json no es una animación Lottie (Bodymovin).");
  return j;
}
