// Grabar con la cámara o solo la voz, con el guion corriendo en la pantalla (teleprompter).
import { NATIVO, traerTexto } from "./nativo.js";

/* ---------- leer el guion de un archivo ---------- */
async function inflar(bytes) {
  const ds = new DecompressionStream("deflate-raw");
  const r = new Blob([bytes]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(r).arrayBuffer());
}
/** Saca un archivo de adentro de un .zip (los .docx son zip). */
async function sacarDeZip(buf, nombre) {
  const v = new DataView(buf), u8 = new Uint8Array(buf);
  let fin = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 70000); i--) if (v.getUint32(i, true) === 0x06054b50) { fin = i; break; }
  if (fin < 0) throw new Error("El archivo no es un .docx");
  const n = v.getUint16(fin + 10, true); let p = v.getUint32(fin + 16, true);
  const dec = new TextDecoder();
  for (let k = 0; k < n; k++) {
    const metodo = v.getUint16(p + 10, true), comp = v.getUint32(p + 20, true);
    const ln = v.getUint16(p + 28, true), le = v.getUint16(p + 30, true), lc = v.getUint16(p + 32, true), local = v.getUint32(p + 42, true);
    const nom = dec.decode(u8.subarray(p + 46, p + 46 + ln));
    if (nom === nombre) {
      const lnl = v.getUint16(local + 26, true), lel = v.getUint16(local + 28, true);
      const datos = u8.subarray(local + 30 + lnl + lel, local + 30 + lnl + lel + comp);
      return dec.decode(metodo === 0 ? datos : await inflar(datos));
    }
    p += 46 + ln + le + lc;
  }
  throw new Error("No encontré el texto en el .docx");
}
export async function leerGuion(file) {
  if (/\.docx$/i.test(file.name) || /wordprocessingml/.test(file.type)) {
    const xml = await sacarDeZip(await file.arrayBuffer(), "word/document.xml");
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
    return [...doc.getElementsByTagNameNS(W, "p")].map(p => [...p.getElementsByTagNameNS(W, "t")].map(t => t.textContent).join("")).join("\n").replace(/\n{3,}/g, "\n\n").trim();
  }
  return (await file.text()).trim();
}
/** Un Google Doc compartido con "cualquier persona con el link". */
export async function leerGoogleDoc(link) {
  const id = link.match(/\/document\/d\/([\w-]+)/)?.[1];
  if (!id) throw new Error("Ese no es un link de Google Docs");
  const url = `https://docs.google.com/document/d/${id}/export?format=txt`;
  let txt;
  if (NATIVO) txt = await traerTexto(url);
  else { const r = await fetch(url); if (!r.ok) throw new Error("No pude abrirlo"); txt = await r.text(); }
  if (/<html/i.test(txt.slice(0, 200))) throw new Error("El documento tiene que estar compartido con cualquier persona con el link");
  return txt.replace(/^\uFEFF/, "").trim();
}

/* ---------- pantalla de grabación ---------- */
export function abrirGrabacion({ guion = "", soloVoz = false, alTerminar, aviso }) {
  const capa = document.createElement("div"); capa.className = "grabacion";
  capa.innerHTML = `
    <video class="cam" playsinline muted></video>
    <div class="prompter"><div class="texto"></div></div>
    <div class="cuenta oculto"></div>
    <div class="controles">
      <div class="fila">
        <label class="mini">Velocidad <input type="range" class="vel" min="0.2" max="4" step="0.1" value="1.2"></label>
        <label class="mini">Letra <input type="range" class="tam" min="20" max="80" step="1" value="40"></label>
      </div>
      <div class="fila">
        <button class="chico btnCam">↺ Cámara</button>
        <button class="chico btnEsp">⇋ Espejar texto</button>
        <button class="chico btnArriba">⇡ Volver arriba</button>
        <button class="chico btnPausa">❚❚ Texto</button>
      </div>
      <div class="fila fin">
        <button class="btn btnCerrar">Cerrar</button>
        <button class="btn principal btnGrabar">● Grabar</button>
      </div>
    </div>`;
  document.body.append(capa);
  const $ = (s) => capa.querySelector(s);
  const video = $(".cam"), caja = $(".prompter"), texto = $(".texto");
  texto.textContent = guion || "Pegá o subí el guion para verlo acá mientras grabás.";
  if (soloVoz) { video.classList.add("oculto"); capa.classList.add("solo-voz"); $(".btnCam").classList.add("oculto"); }
  let stream = null, rec = null, partes = [], frente = true, corriendo = false, pos = 0, ultimo = 0, raf = 0;
  const tam = () => { texto.style.fontSize = $(".tam").value + "px"; };
  $(".tam").oninput = tam; tam();
  const mover = (ts) => {
    if (corriendo) { const dt = ultimo ? (ts - ultimo) / 1000 : 0; pos += dt * +$(".vel").value * 30; caja.scrollTop = pos; if (caja.scrollTop + caja.clientHeight >= caja.scrollHeight - 2) corriendo = false; }
    ultimo = ts; raf = requestAnimationFrame(mover);
  };
  raf = requestAnimationFrame(mover);
  caja.addEventListener("scroll", () => { if (!corriendo) pos = caja.scrollTop; });
  $(".btnEsp").onclick = () => texto.classList.toggle("espejo");
  $(".btnArriba").onclick = () => { pos = 0; caja.scrollTop = 0; };
  $(".btnPausa").onclick = () => { corriendo = !corriendo; $(".btnPausa").textContent = corriendo ? "❚❚ Texto" : "▶ Texto"; };

  async function prender() {
    stream?.getTracks().forEach(t => t.stop());
    try {
      stream = await navigator.mediaDevices.getUserMedia(soloVoz ? { audio: { echoCancellation: true, noiseSuppression: true } }
        : { audio: { echoCancellation: true, noiseSuppression: true }, video: { facingMode: frente ? "user" : "environment", width: { ideal: 1920 }, height: { ideal: 1080 } } });
      if (!soloVoz) { video.srcObject = stream; video.classList.toggle("espejo", frente); await video.play().catch(() => {}); }
    } catch (e) { aviso("No pude abrir la " + (soloVoz ? "grabación de voz" : "cámara") + ": " + e.message, 5000); }
  }
  $(".btnCam").onclick = () => { if (rec) return; frente = !frente; prender(); };
  prender();

  const tipos = soloVoz ? ["audio/mp4", "audio/webm;codecs=opus", "audio/webm"] : ["video/mp4;codecs=avc1,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"];
  const tipo = tipos.find(t => window.MediaRecorder?.isTypeSupported?.(t)) || "";
  $(".btnGrabar").onclick = async () => {
    if (!stream) return aviso("Primero dale permiso a la cámara");
    if (rec) { rec.stop(); return; }
    const cuenta = $(".cuenta"); cuenta.classList.remove("oculto");
    for (const n of [3, 2, 1]) { cuenta.textContent = n; await new Promise(r => setTimeout(r, 700)); }
    cuenta.classList.add("oculto");
    partes = [];
    rec = new MediaRecorder(stream, tipo ? { mimeType: tipo, videoBitsPerSecond: 8e6 } : {});
    rec.ondataavailable = (e) => e.data.size && partes.push(e.data);
    rec.onstop = () => {
      const mime = rec.mimeType || tipo || (soloVoz ? "audio/webm" : "video/webm");
      const ext = /mp4/.test(mime) ? (soloVoz ? "m4a" : "mp4") : "webm";
      const f = new File(partes, `${soloVoz ? "voz" : "grabacion"}-${new Date().toLocaleTimeString("es-AR").replace(/:/g, "-")}.${ext}`, { type: mime.split(";")[0] });
      rec = null; corriendo = false; capa.classList.remove("grabando"); $(".btnGrabar").textContent = "● Grabar";
      alTerminar?.(f);
    };
    rec.start(1000);
    capa.classList.add("grabando"); $(".btnGrabar").textContent = "■ Parar";
    corriendo = true; $(".btnPausa").textContent = "❚❚ Texto";
  };
  $(".btnCerrar").onclick = () => {
    if (rec && !confirm("¿Parar y descartar la grabación?")) return;
    if (rec) { rec.onstop = null; rec.stop(); }
    cancelAnimationFrame(raf); stream?.getTracks().forEach(t => t.stop()); capa.remove();
  };
}
