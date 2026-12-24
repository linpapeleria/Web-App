// puente chiquito entre Windows y el editor: videos que se abren con "Abrir con" o doble clic
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("editorPC", {
  alAbrir: cb => ipcRenderer.on("abrir-archivo", (_e, f) => cb(f)),
  listo: () => ipcRenderer.send("listo"),
});
