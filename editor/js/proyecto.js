// Proyectos y archivos: todo queda guardado en el dispositivo (IndexedDB).
const DB_NOMBRE = "editor-todo-en-uno";
let dbp = null;
function db() {
  if (dbp) return dbp;
  dbp = new Promise((ok, mal) => {
    const r = indexedDB.open(DB_NOMBRE, 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      d.createObjectStore("proyectos", { keyPath: "id" });
      d.createObjectStore("medios", { keyPath: "id" });
      d.createObjectStore("prefs");
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => mal(r.error);
  });
  return dbp;
}
async function tx(store, modo, fn) {
  const d = await db();
  return new Promise((ok, mal) => {
    const t = d.transaction(store, modo);
    const s = t.objectStore(store);
    let res;
    Promise.resolve(fn(s)).then(v => { res = v; });
    t.oncomplete = () => ok(res);
    t.onerror = () => mal(t.error);
  });
}
const pedir = (req) => new Promise((ok, mal) => { req.onsuccess = () => ok(req.result); req.onerror = () => mal(req.error); });

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export const FORMATOS = [
  { id: "vertical", nombre: "Vertical 9:16", ancho: 1080, alto: 1920, uso: "Reels, TikTok, Shorts, historias" },
  { id: "horizontal", nombre: "Horizontal 16:9", ancho: 1920, alto: 1080, uso: "YouTube" },
  { id: "cuadrado", nombre: "Cuadrado 1:1", ancho: 1080, alto: 1080, uso: "Post" },
  { id: "retrato", nombre: "Retrato 4:5", ancho: 1080, alto: 1350, uso: "Post de Instagram" },
];

/** Carruseles, posts e historias: cada página dura PAG segundos en la línea de tiempo. */
export const PAG = 3;
export const IMAGENES = [
  { id: "carrusel", nombre: "Carrusel 4:5", ancho: 1080, alto: 1350, uso: "Varias páginas para deslizar", paginas: 3 },
  { id: "carrusel1", nombre: "Carrusel 1:1", ancho: 1080, alto: 1080, uso: "Varias páginas cuadradas", paginas: 3 },
  { id: "post", nombre: "Post", ancho: 1080, alto: 1350, uso: "Una imagen 4:5", paginas: 1 },
  { id: "historia", nombre: "Historia", ancho: 1080, alto: 1920, uso: "Una imagen 9:16", paginas: 1 },
];

export function proyectoNuevo(formato = FORMATOS[0], nombre = "Video sin nombre") {
  return {
    id: uid(), nombre, ancho: formato.ancho, alto: formato.alto, fps: 30, fondo: "#000000",
    pistas: [
      { id: uid(), tipo: "visual", nombre: "Video", clips: [] },
      { id: uid(), tipo: "visual", nombre: "Encima", clips: [] },
      { id: uid(), tipo: "visual", nombre: "Textos", clips: [] },
      { id: uid(), tipo: "audio", nombre: "Voz", clips: [] },
      { id: uid(), tipo: "audio", nombre: "Música", clips: [] },
    ],
    subs: {
      items: [], guion: "", vozClip: null, palabras: 5,
      estilo: { fuente: "DM Sans", tam: 76, color: "#ffffff", resalte: "#ffd23f", caja: true, cajaColor: "#000000", cajaOpac: 0.55, borde: 0, y: 0.72, mayus: false, anim: "pop", porPalabra: true },
    },
    creado: Date.now(), editado: Date.now(),
  };
}

export function clipBase(tipo, extra = {}) {
  return {
    id: uid(), tipo, medioId: null, ini: 0, dur: 5, entrada: 0, vel: 1, vol: 1,
    espejoH: false, espejoV: false, x: 0.5, y: 0.5, escala: 1, rot: 0, opac: 1, ajuste: "llenar",
    filtro: { preset: "", brillo: 0, contraste: 0, saturacion: 0, temperatura: 0, tono: 0, desenfoque: 0, vineta: 0, grano: 0 },
    animEntrada: "", animSalida: "", zoomLento: 0, fadeIn: 0, fadeOut: 0, limpieza: false,
    ...extra,
  };
}

export function clipTexto(extra = {}) {
  return clipBase("texto", {
    texto: "Tu texto", fuente: "DM Sans", tam: 90, color: "#ffffff", borde: 0, bordeColor: "#000000",
    caja: false, cajaColor: "#000000", cajaOpac: 0.6, alinear: "center", y: 0.3, dur: 3, ...extra,
  });
}

/* ---------- guardar ---------- */
export const listarProyectos = () => tx("proyectos", "readonly", s => pedir(s.getAll()))
  .then(l => l.sort((a, b) => b.editado - a.editado));
export const leerProyecto = (id) => tx("proyectos", "readonly", s => pedir(s.get(id)));
export const guardarProyecto = (p) => { p.editado = Date.now(); return tx("proyectos", "readwrite", s => s.put(JSON.parse(JSON.stringify(p)))); };
export const borrarProyecto = (id) => tx("proyectos", "readwrite", s => s.delete(id));

export const guardarMedio = (m) => tx("medios", "readwrite", s => s.put(m));
export const leerMedio = (id) => tx("medios", "readonly", s => pedir(s.get(id)));
export const listarMedios = () => tx("medios", "readonly", s => pedir(s.getAll()));
export const borrarMedio = (id) => tx("medios", "readwrite", s => s.delete(id));

export const leerPref = (k, def) => tx("prefs", "readonly", s => pedir(s.get(k))).then(v => v === undefined ? def : v);
export const guardarPref = (k, v) => tx("prefs", "readwrite", s => s.put(v, k));

/* ---------- utilidades de la línea de tiempo ---------- */
export function duracionTotal(p) {
  let fin = 0;
  for (const pi of p.pistas) for (const c of pi.clips) fin = Math.max(fin, c.ini + c.dur);
  for (const s of p.subs.items) fin = Math.max(fin, s.fin);
  if (p.imagenes) fin = Math.max(fin, (p.paginas || 1) * PAG);
  return fin;
}
/** Todos los clips con su pista; los de adentro de un grupo, con su tiempo real en el video. */
export function clipsPlanos(p) {
  const out = [];
  for (const pi of p.pistas) for (const c of pi.clips) {
    if (c.tipo !== "grupo") { out.push({ c, pi }); continue; }
    for (const capa of c.capas || []) for (const h of capa.clips) {
      if (h.ini >= c.dur || h.ini + h.dur <= 0) continue;
      const antes = Math.max(0, -h.ini); // la parte que quedó antes del inicio del grupo (después de cortar)
      out.push({ c: { ...h, ini: c.ini + h.ini + antes, entrada: (h.entrada || 0) + antes * (h.vel || 1), dur: Math.min(h.dur - antes, c.dur - h.ini - antes), _grupo: c.id }, pi: { tipo: pi.tipo, oculta: pi.oculta, muda: pi.muda, nombre: pi.nombre }, grupo: c });
    }
  }
  return out;
}
export function buscarClip(p, id) {
  for (const pi of p.pistas) { const c = pi.clips.find(x => x.id === id); if (c) return { clip: c, pista: pi }; }
  return null;
}

export function clipAjuste(extra = {}) {
  return clipBase("ajuste", { dur: 5, ...extra });
}
export function clipCensura(extra = {}) {
  return clipBase("censura", { ancho: 0.45, alto: 0.12, forma: "rect", modo: "blur", fuerza: 0.6, color: "#000000", dur: 3, ...extra });
}
