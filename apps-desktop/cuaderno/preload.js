// puente chiquito entre Windows y la app: solo para los PDF que se abren con doble clic
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("cuadernoPC", {
  alAbrirPdf: cb => ipcRenderer.on("abrir-pdf", (_e, f) => cb(f)),
  listo: () => ipcRenderer.send("listo"),
});
