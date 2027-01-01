// Sincronización con el Google Drive de cada persona (permiso drive.file: la app solo ve lo que ella misma crea).
// En Drive queda una carpeta "Cuaderno Todo en Uno" con dos archivos por cuaderno:
//   - el PDF (con todo lo escrito), appProperties { cid, kind: "pdf" }
//   - una ficha .json chiquita (nombre, marcadores, portada), appProperties { cid, kind: "meta", rev, pdfRev, pdfId }
// "rev" cambia cada vez que un dispositivo sube algo. Cada cuaderno local guarda en meta.sync la última rev que vio:
// si cambió solo Drive se baja, si cambió solo el dispositivo se sube, y si cambiaron los dos se pregunta.
import * as store from "./store.js";
import { GOOGLE_CLIENT_ID } from "./sync-config.js";

const SCOPE = "https://www.googleapis.com/auth/drive.file";
const API = "https://www.googleapis.com/drive/v3";
const UP = "https://www.googleapis.com/upload/drive/v3";
const FOLDER_NAME = "Cuaderno Todo en Uno";
const CHUNK = 8 * 1024 * 1024; // múltiplo de 256 KB, como pide Drive

let hooks = {};
let token = null, tokenExp = 0;
let running = null, again = false;
export const status = { on: false, state: "off", text: "", email: "", last: 0 };

class AuthError extends Error { constructor() { super("Hay que volver a entrar con Google"); this.auth = true; } }

// Dentro de una app instalada Google no deja usar la ventana de la web. El .apk del Cuaderno trae su propio
// inicio de sesión (plugin "Drive") y el .exe también (cuadernoPC.drive); en las demás apps instaladas no hay sincronización.
const nativeApp = () => !!globalThis.Capacitor?.isNativePlatform?.();
const nativeDrive = () => globalThis.cuadernoPC?.drive || (nativeApp() && globalThis.Capacitor.Plugins?.Drive) || null;
export const available = () => !!nativeDrive() || (!!GOOGLE_CLIENT_ID && !nativeApp() && /^https?:$/.test(location.protocol));
export const connected = () => status.on;

function setState(state, text = "") {
  status.state = state; status.text = text;
  hooks.onState?.(status);
}

/* ---------------- inicio de sesión (Google Identity Services) ---------------- */
let gisPromise = null;
function loadGis() {
  if (globalThis.google?.accounts?.oauth2) return Promise.resolve();
  gisPromise ||= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client"; s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { gisPromise = null; reject(new Error("No pude conectar con Google. ¿Hay internet?")); };
    document.head.append(s);
  });
  return gisPromise;
}

function keepToken(value, seconds) {
  token = value;
  tokenExp = Date.now() + (seconds - 120) * 1000;
  try { sessionStorage.setItem("cuaderno-drive-token", JSON.stringify({ token, tokenExp })); } catch {}
}
async function nativeToken(interactive) {
  let r;
  try { r = await nativeDrive().token({ interactive }); }
  catch (e) { if (e.code === "AUTH") throw new AuthError(); throw e; }
  if (r.code === "AUTH") throw new AuthError();
  if (r.error) throw new Error(r.error);
  keepToken(r.token, r.expiresIn || 3000);
}
// en el .apk se puede renovar el permiso sin que la persona toque nada
async function renewToken() {
  if (haveToken()) return true;
  if (!nativeDrive()) return false;
  try { await nativeToken(false); return true; } catch { return false; }
}

function requestToken(prompt) {
  if (nativeDrive()) return nativeToken(true);
  return new Promise((resolve, reject) => {
    const client = google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: SCOPE,
      callback: resp => {
        if (resp.error) { reject(new Error(resp.error_description || resp.error)); return; }
        if (!google.accounts.oauth2.hasGrantedAllScopes(resp, SCOPE)) {
          reject(new Error("Falta tildar el permiso de Google Drive. Sin ese permiso no puedo guardar tus cuadernos."));
          return;
        }
        keepToken(resp.access_token, Number(resp.expires_in || 3600));
        resolve();
      },
      error_callback: err => reject(new Error(err?.type === "popup_closed" ? "Se cerró la ventana de Google antes de terminar." : "Google no dejó abrir la ventana para entrar.")),
    });
    client.requestAccessToken({ prompt, login_hint: status.email || undefined });
  });
}
function haveToken() {
  if (token && Date.now() < tokenExp) return true;
  try {
    const s = JSON.parse(sessionStorage.getItem("cuaderno-drive-token") || "null");
    if (s && Date.now() < s.tokenExp) { token = s.token; tokenExp = s.tokenExp; return true; }
  } catch {}
  token = null; return false;
}
function dropToken() { if (token) nativeDrive()?.olvidar({ token }).catch(() => {}); token = null; tokenExp = 0; try { sessionStorage.removeItem("cuaderno-drive-token"); } catch {} }

export async function init(h) {
  hooks = h;
  if (!available()) return;
  status.on = !!(await store.getPref("syncOn", false));
  status.email = (await store.getPref("syncEmail", "")) || "";
  status.last = (await store.getPref("syncLast", 0)) || 0;
  if (!status.on) { setState("off"); return; }
  if (!nativeDrive()) loadGis().catch(() => {}); // así el toque en "Sincronizar" abre la ventana de Google al instante
  const ready = await renewToken();
  setState(ready ? "idle" : "auth");
  if (ready) syncAll();
}

/** Primera vez (o reconectar): debe llamarse desde un toque, porque abre la ventana de Google. */
export async function connect() {
  if (!nativeDrive()) await loadGis();
  await requestToken(status.on ? "" : "consent");
  const about = await (await api("/about?fields=user(emailAddress,displayName)")).json();
  status.email = about.user?.emailAddress || "";
  status.on = true;
  await store.setPref("syncOn", true);
  await store.setPref("syncEmail", status.email);
  setState("idle");
  return syncAll();
}

export async function disconnect() {
  try {
    if (token && nativeDrive()) await fetch("https://oauth2.googleapis.com/revoke?token=" + encodeURIComponent(token), { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" } });
    else if (token && globalThis.google?.accounts?.oauth2) google.accounts.oauth2.revoke(token, () => {});
  } catch {}
  if (nativeDrive()) await nativeDrive().olvidar({ todo: true }).catch(() => {});
  dropToken();
  status.on = false; status.email = ""; status.last = 0;
  for (const k of ["syncOn", "syncEmail", "syncFolder", "syncLast", "syncTrash"]) await store.setPref(k, null);
  // olvidamos lo que sabíamos de Drive: si vuelve a conectar (con la misma u otra cuenta) se compara de nuevo
  for (const d of await store.listDocs()) if (d.sync) { delete d.sync; await store.putDoc(d); hooks.onSyncInfo?.(d.id, undefined); }
  setState("off");
}

/* ---------------- Drive ---------------- */
async function api(path, opts = {}, base = API) {
  if (!haveToken()) throw new AuthError();
  let r;
  try {
    r = await fetch(base + path, { ...opts, headers: { Authorization: `Bearer ${token}`, ...(opts.headers || {}) } });
  } catch { throw Object.assign(new Error("Sin conexión"), { offline: true }); }
  if (r.status === 401) { dropToken(); throw new AuthError(); }
  if (!r.ok && r.status !== 308) {
    let msg = `Drive respondió ${r.status}`;
    try { const j = await r.json(); const reason = j.error?.errors?.[0]?.reason || ""; msg = /storageQuota/i.test(reason + j.error?.message) ? "Tu Google Drive está lleno" : (j.error?.message || msg); } catch {}
    throw new Error(msg);
  }
  return r;
}
const q = s => encodeURIComponent(s);

async function folderId() {
  const saved = await store.getPref("syncFolder", null);
  if (saved) {
    try {
      const f = await (await api(`/files/${saved}?fields=id,trashed`)).json();
      if (!f.trashed) return saved;
    } catch (e) { if (e.auth || e.offline) throw e; }
  }
  const found = await (await api(`/files?q=${q(`mimeType='application/vnd.google-apps.folder' and name='${FOLDER_NAME}' and trashed=false`)}&fields=files(id)&spaces=drive`)).json();
  let id = found.files?.[0]?.id;
  if (!id) {
    const f = await (await api("/files?fields=id", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: FOLDER_NAME, mimeType: "application/vnd.google-apps.folder" }),
    })).json();
    id = f.id;
  }
  await store.setPref("syncFolder", id);
  return id;
}

async function listRemote(folder) {
  const out = new Map();
  let page = "";
  do {
    const r = await (await api(`/files?q=${q(`'${folder}' in parents`)}&spaces=drive&pageSize=1000&fields=${q("nextPageToken,files(id,name,trashed,size,mimeType,appProperties)")}${page ? "&pageToken=" + q(page) : ""}`)).json();
    for (const f of r.files || []) {
      const p = f.appProperties || {};
      if (!p.cid || !p.kind) continue;
      const e = out.get(p.cid) || {};
      // si hay dos (uno en la papelera y otro no), gana el que no está en la papelera
      if (!e[p.kind] || (e[p.kind].trashed && !f.trashed)) e[p.kind] = f;
      out.set(p.cid, e);
    }
    page = r.nextPageToken;
  } while (page);
  for (const [cid, e] of out) if (!e.meta) out.delete(cid);
  return out;
}

async function uploadPdf(blob, name, existingId, appProperties, folder, onPct, mime = "application/pdf") {
  const meta = existingId ? { name, appProperties } : { name, mimeType: mime, parents: [folder], appProperties };
  const init = await api(existingId ? `/files/${existingId}?uploadType=resumable&fields=id` : "/files?uploadType=resumable&fields=id", {
    method: existingId ? "PATCH" : "POST",
    headers: { "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": mime, "X-Upload-Content-Length": String(blob.size) },
    body: JSON.stringify(meta),
  }, UP);
  const loc = init.headers.get("Location");
  if (!loc) throw new Error("Drive no aceptó la subida");
  let start = 0, tries = 0;
  while (true) {
    const end = Math.min(start + CHUNK, blob.size);
    let r;
    try {
      r = await fetch(loc, { method: "PUT", headers: { "Content-Range": `bytes ${start}-${end - 1}/${blob.size}` }, body: blob.slice(start, end) });
    } catch {
      // se cortó: preguntamos hasta dónde llegó y seguimos desde ahí
      if (++tries > 4) throw Object.assign(new Error("Sin conexión"), { offline: true });
      await new Promise(res => setTimeout(res, 1500 * tries));
      try {
        r = await fetch(loc, { method: "PUT", headers: { "Content-Range": `bytes */${blob.size}` } });
      } catch { continue; }
    }
    if (r.status === 200 || r.status === 201) { onPct?.(100); return r.json(); }
    if (r.status === 308) {
      const range = r.headers.get("Range");
      start = range ? Number(range.split("-")[1]) + 1 : 0;
      onPct?.(Math.round(start / blob.size * 100));
      continue;
    }
    if (r.status === 401) { dropToken(); throw new AuthError(); }
    if (r.status >= 500 && ++tries <= 4) { await new Promise(res => setTimeout(res, 1500 * tries)); continue; }
    throw new Error(`Drive respondió ${r.status} al subir`);
  }
}

async function writeJson(content, existingId, appProperties, folder, name) {
  const boundary = "cuaderno" + Math.random().toString(36).slice(2);
  const meta = existingId ? { appProperties } : { name, mimeType: "application/json", parents: [folder], appProperties };
  const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n` +
    `--${boundary}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(content)}\r\n--${boundary}--`;
  const r = await api(existingId ? `/files/${existingId}?uploadType=multipart&fields=id` : "/files?uploadType=multipart&fields=id", {
    method: existingId ? "PATCH" : "POST", headers: { "Content-Type": `multipart/related; boundary=${boundary}` }, body,
  }, UP);
  return r.json();
}

async function download(id, size, onPct) {
  const r = await api(`/files/${id}?alt=media`);
  if (!r.body || !size) return new Uint8Array(await r.arrayBuffer());
  const reader = r.body.getReader(), parts = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); got += value.length;
    onPct?.(Math.min(99, Math.round(got / size * 100)));
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}

async function trash(id) {
  await api(`/files/${id}?fields=id`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ trashed: true }) });
}

/* ---------------- sincronizar ---------------- */
/* además del nombre y los marcadores, viajan los ajustes de cada cuaderno (letra al tipear, alto de
   los renglones, imágenes delante del texto, portada, guías…), así se ve igual en todos los
   dispositivos y en las dos versiones. Quedan en cada dispositivo: por dónde ibas y la vista de la
   última vez. Los audios y videos de las hojas se suben aparte, cada uno en su archivo. */
const BASIC = new Set(["id", "name", "bookmarks", "pages", "created", "updated", "thumb"]);
const LOCAL_ONLY = new Set(["sync", "opened", "lastPage", "lastView", "checksFixed"]);
// se calculan solos al abrir: viajan, pero no cuentan como un cambio para subir
const HASH_SKIP = new Set(["secciones", "pagePt", "autoAccent"]);
const extraOf = d => Object.fromEntries(Object.entries(d).filter(([k, v]) => !BASIC.has(k) && !LOCAL_ONLY.has(k) && v !== undefined));
const oldHash = d => JSON.stringify([d.name, d.bookmarks || []]);
const metaHash = d => JSON.stringify([d.name, d.bookmarks || [], Object.entries(extraOf(d)).filter(([k]) => !HASH_SKIP.has(k)).sort(([a], [b]) => a < b ? -1 : 1)]);
// la versión anterior del hash no contaba los audios y videos
const hash2 = d => JSON.stringify([d.name, d.bookmarks || [], Object.entries(extraOf(d)).filter(([k]) => !HASH_SKIP.has(k) && k !== "audios" && k !== "videos").sort(([a], [b]) => a < b ? -1 : 1)]);
const localChanged = d => !d.sync || d.updated !== d.sync.localUpd || (d.sync.mh3 ? metaHash(d) : d.sync.mh2 ? hash2(d) : oldHash(d)) !== d.sync.metaHash
  || mediaKeys(d).some(k => !d.sync.media?.[k]); // audios o videos que todavía no se subieron
const safeName = n => (n.replace(/[\\/:*?"<>|]+/g, " ").trim() || "cuaderno") + ".pdf";
async function newRev() {
  let dev = await store.getPref("deviceId", null);
  if (!dev) { dev = store.newId(); await store.setPref("deviceId", dev); }
  return Date.now().toString(36) + "-" + dev;
}

async function saveSync(id, sync, patch = {}) {
  const d = await store.getDoc(id);
  if (!d) return;
  Object.assign(d, patch);
  if (sync) d.sync = sync; else delete d.sync;
  await store.putDoc(d);
  hooks.onSyncInfo?.(id, sync, patch);
}

async function upload(d, remote, folder) {
  const s = d.sync, blob = await store.getFile(d.id);
  if (!blob) return;
  const snapUpd = d.updated, hash = metaHash(d), rev = await newRev();
  const pdfOk = remote?.pdf && !remote.pdf.trashed;
  let pdfId = pdfOk ? remote.pdf.id : null, pdfRev = s?.pdfRev;
  if (!pdfId || !s || s.localUpd !== snapUpd) {
    setState("syncing", `Subiendo «${d.name}»…`);
    const res = await uploadPdf(blob, safeName(d.name), pdfId, { cid: d.id, kind: "pdf" }, folder,
      p => setState("syncing", `Subiendo «${d.name}» ${p}%`));
    pdfId = res.id; pdfRev = rev;
  }
  const media = await uploadMedia(d, remote, folder);
  const content = { format: "cuaderno-lin-meta", v: 1, id: d.id, name: d.name, bookmarks: d.bookmarks || [], pages: d.pages, created: d.created, updated: snapUpd, thumb: d.thumb || null, extra: extraOf(d) };
  const metaOk = remote?.meta && !remote.meta.trashed;
  const m = await writeJson(content, metaOk ? remote.meta.id : null, { cid: d.id, kind: "meta", rev, pdfRev, pdfId }, folder, d.id + ".json");
  await saveSync(d.id, { pdfId, metaId: m.id, rev, pdfRev, localUpd: snapUpd, metaHash: hash, mh3: true, media });
}

/* audios y videos de las hojas: cada uno es un archivo en Drive (no cambia nunca: si se borra
   de la hoja, su archivo va a la papelera de Drive) */
const mediaKeys = d => [...(d.audios || []).map(a => "audio:" + a?.id), ...(d.videos || []).map(v => "video:" + v?.id)].filter(k => !/:undefined$/.test(k));
async function uploadMedia(d, remote, folder) {
  const want = new Set(mediaKeys(d)), out = {};
  for (const key of want) {
    const r = remote?.["m:" + key];
    if (r && !r.trashed) { out[key] = r.id; continue; }
    const blob = await store.getFile(key).catch(() => null);
    if (!blob) { out[key] = "none"; continue; } // el archivo no está en este dispositivo
    setState("syncing", `Subiendo ${key.startsWith("audio") ? "un audio" : "un video"} de «${d.name}»…`);
    const res = await uploadPdf(blob, `${d.id}-${key.replace(":", "-")}`, null, { cid: d.id, kind: "m:" + key }, folder,
      p => setState("syncing", `Subiendo ${key.startsWith("audio") ? "un audio" : "un video"} de «${d.name}» ${p}%`), blob.type || "application/octet-stream");
    out[key] = res.id;
  }
  // los que ya no están en ninguna hoja
  for (const [k, f] of Object.entries(remote || {})) {
    if (!k.startsWith("m:") || f.trashed || want.has(k.slice(2))) continue;
    try { await trash(f.id); } catch (e) { if (e.auth || e.offline) throw e; }
  }
  return out;
}
async function downloadMedia(doc, remote) {
  for (const key of mediaKeys(doc)) {
    if (await store.getFile(key).catch(() => null)) continue;
    const f = remote?.["m:" + key];
    if (!f || f.trashed) continue;
    setState("syncing", `Bajando ${key.startsWith("audio") ? "un audio" : "un video"} de «${doc.name}»…`);
    const bytes = await download(f.id, Number(f.size || 0));
    await store.putFile(key, new Blob([bytes], { type: f.mimeType || "" }));
  }
  // los que no llegaron (los subió una versión anterior, que no mandaba los archivos) no se muestran rotos
  const have = async k => !!(await store.getFile(k).catch(() => null));
  if (doc.audios) { const keep = []; for (const a of doc.audios) if (await have("audio:" + a?.id)) keep.push(a); doc.audios = keep; }
  if (doc.videos) { const keep = []; for (const v of doc.videos) if (await have("video:" + v?.id)) keep.push(v); doc.videos = keep; }
}

async function fetchContent(remote) {
  return (await api(`/files/${remote.meta.id}?alt=media`)).json();
}

async function downloadInto(id, remote, local, content) {
  content ||= await fetchContent(remote);
  const p = remote.meta.appProperties;
  let pdfRev = local?.sync?.pdfRev;
  if (!local || p.pdfRev !== pdfRev || !(await store.getFile(id))) {
    const pdf = remote.pdf && !remote.pdf.trashed ? remote.pdf : null;
    if (!pdf) throw new Error("falta el PDF en Drive");
    setState("syncing", `Bajando «${content.name}»…`);
    const bytes = await download(pdf.id, Number(pdf.size || 0), pct => setState("syncing", `Bajando «${content.name}» ${pct}%`));
    await store.putFile(id, bytes);
    pdfRev = p.pdfRev;
  }
  const base = { ...(local || { id, opened: 0, lastPage: 1 }) };
  // si el otro dispositivo mandó sus ajustes, son los que valen (también los que sacó);
  // un dispositivo con la versión anterior no los manda, y entonces quedan los de acá
  const extra = content.extra && typeof content.extra === "object" ? content.extra : null;
  if (extra) for (const k of Object.keys(extraOf(base))) if (!(k in extra)) delete base[k];
  const doc = { ...base, ...(extra ? extraOf(extra) : {}), id, name: content.name, bookmarks: content.bookmarks || [], pages: content.pages, created: content.created, updated: content.updated, thumb: content.thumb || base.thumb };
  await downloadMedia(doc, remote);
  doc.sync = { pdfId: remote.pdf?.id || local?.sync?.pdfId, metaId: remote.meta.id, rev: p.rev, pdfRev, localUpd: doc.updated, metaHash: metaHash(doc), mh3: true, media: Object.fromEntries(mediaKeys(doc).map(k => [k, remote["m:" + k]?.id]).filter(([, v]) => v)) };
  await store.putDoc(doc);
  hooks.onSyncInfo?.(id, doc.sync, { name: doc.name, bookmarks: doc.bookmarks, pages: doc.pages, updated: doc.updated, thumb: doc.thumb, ...(extra ? extraOf(extra) : {}), audios: doc.audios, videos: doc.videos });
}

/** Un cuaderno: decide si subir, bajar, preguntar o nada. */
async function syncDoc(d, remote, folder) {
  const r = remote && !remote.meta.trashed ? remote : null;
  if (!r) {
    if (remote?.meta.trashed && d.sync && !localChanged(d)) {
      // lo borraron en otro dispositivo y acá no se tocó desde entonces
      await store.deleteDoc(d.id); hooks.onDeleted?.(d.id); return;
    }
    return upload({ ...d, sync: null }, null, folder);
  }
  const rev = r.meta.appProperties.rev;
  if (!d.sync) {
    // mismo cuaderno en los dos lados pero sin historia (por ejemplo, después de reconectar)
    const content = await fetchContent(r);
    if (content.updated === d.updated) {
      return saveSync(d.id, { pdfId: r.pdf?.id, metaId: r.meta.id, rev, pdfRev: r.meta.appProperties.pdfRev, localUpd: d.updated, metaHash: metaHash(d), mh3: true });
    }
    return resolveConflict(d, r, folder, content);
  }
  const remoteChanged = rev !== d.sync.rev, mine = localChanged(d);
  if (remoteChanged && mine) return resolveConflict(d, r, folder);
  if (remoteChanged) return downloadInto(d.id, r, d);
  if (mine) return upload(d, r, folder);
}

async function resolveConflict(d, r, folder, content) {
  content ||= await fetchContent(r);
  const choice = await hooks.askConflict(d, content);
  if (choice === "local") return upload(d, r, folder);
  if (choice === "drive") return downloadInto(d.id, r, d, content);
  if (choice === "both") {
    // la de este dispositivo pasa a ser un cuaderno aparte, y en su lugar se baja la de Drive
    const blob = await store.getFile(d.id);
    const copy = { ...d, id: store.newId(), name: d.name + " (este dispositivo)" };
    delete copy.sync;
    await store.putFile(copy.id, blob); await store.putDoc(copy);
    await downloadInto(d.id, r, d, content);
    return upload(copy, null, folder);
  }
  // "después": no se toca nada hasta la próxima vez
}

async function runSync(onlyId) {
  if (!status.on) return;
  if (!(await renewToken())) { setState("auth"); return; }
  if (!navigator.onLine) { setState("offline"); return; }
  setState("syncing", "Sincronizando…");
  try {
    const folder = await folderId();
    // cuadernos borrados en este dispositivo: a la papelera de Drive
    const pendingTrash = (await store.getPref("syncTrash", null)) || [];
    for (const id of pendingTrash.splice(0)) { try { await trash(id); } catch (e) { if (e.auth || e.offline) { pendingTrash.push(id); throw e; } } }
    await store.setPref("syncTrash", pendingTrash.length ? pendingTrash : null);

    const remote = await listRemote(folder);
    const locals = await store.listDocs();
    const openId = hooks.openId?.();
    for (const d of locals) {
      if (onlyId ? d.id !== onlyId : d.id === openId) continue; // el cuaderno abierto se sincroniza al abrirlo y al cerrarlo
      await syncDoc(d, remote.get(d.id), folder);
      remote.delete(d.id);
    }
    if (!onlyId) {
      for (const [cid, r] of remote) if (!r.meta.trashed && r.pdf && !r.pdf.trashed && cid !== openId) await downloadInto(cid, r, null);
    }
    status.last = Date.now(); await store.setPref("syncLast", status.last);
    setState("idle");
  } catch (e) {
    console.error(e);
    if (e.auth) setState("auth");
    else if (e.offline) setState("offline");
    else setState("error", e.message);
  }
  hooks.onChange?.();
}

/** Sincroniza todo (o un solo cuaderno). Si ya hay una en curso, espera y repite una vez. */
export function syncAll(onlyId = null) {
  if (!status.on) return Promise.resolve();
  if (running) {
    if (onlyId) return running.then(() => syncAll(onlyId));
    again = true; return running;
  }
  running = runSync(onlyId).finally(() => {
    running = null;
    if (again) { again = false; syncAll(); }
  });
  return running;
}

/** Al eliminar un cuaderno: va a la papelera de Drive (ahí queda 30 días). */
export async function forget(meta) {
  if (!status.on || !meta.sync) return;
  const list = (await store.getPref("syncTrash", null)) || [];
  list.push(...[meta.sync.metaId, meta.sync.pdfId, ...Object.values(meta.sync.media || {})].filter(v => v && v !== "none"));
  await store.setPref("syncTrash", list);
  syncAll();
}
